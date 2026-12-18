// Moteur du tournoi : fonctions pures, utilisées par le serveur (écriture)
// et par le client (calculs d'affichage : classements, parcours, statuts).

import { BYE } from './types.ts';
import type {
  Group,
  KnockoutPhase,
  Match,
  Mode,
  PlayerState,
  Settings,
  Slot,
  Stage,
  StandingRow,
  Tournament,
} from './types.ts';

export class EngineError extends Error {}

const fail = (msg: string): never => {
  throw new EngineError(msg);
};

// ---------------------------------------------------------------- utilitaires

export function uid(prefix = ''): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function randInt(max: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

export function shuffle<T>(input: readonly T[]): T[] {
  const a = input.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** Ordre standard des têtes de série dans un tableau (1,8,4,5,2,7,3,6 pour 8). */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

export const isPlayer = (s: Slot): s is string => !!s && s !== BYE;

export const groupLetter = (i: number): string =>
  i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(65 + Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26));

export const DEFAULT_SETTINGS: Settings = {
  groupSize: 4,
  qualifiersPerGroup: 2,
  doubleRoundRobin: false,
  thirdPlace: false,
  avoidSameGroup: true,
};

function newMatch(stage: Stage, round: number, order: number, extra: Partial<Match> = {}): Match {
  return {
    id: uid('m'),
    stage,
    round,
    order,
    p1: null,
    p2: null,
    score1: null,
    score2: null,
    pens1: null,
    pens2: null,
    winner: null,
    loser: null,
    done: false,
    live: false,
    isBye: false,
    ...extra,
  };
}

// ---------------------------------------------------------------- répartition des poules

/**
 * Tailles des poules, équilibrées : le nombre de poules est celui qui se rapproche
 * le plus de la taille visée, puis les joueurs sont répartis à une unité près
 * (22 joueurs, poules de 5 → 6,6,5,5 ; 21 joueurs, poules de 4 → 4,4,4,4,5).
 * Les poules les plus grandes viennent en premier.
 */
export function groupSizes(total: number, size: number): number[] {
  size = Math.max(2, Math.floor(size));
  if (total <= 0) return [];
  if (total <= size) return [total];
  const k = Math.max(1, Math.min(Math.round(total / size), Math.floor(total / 2)));
  const base = Math.floor(total / k);
  const extra = total % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Tailles distinctes, de la plus grande à la plus petite, avec leur nombre de poules. */
export function sizeBreakdown(sizes: number[]): { size: number; count: number }[] {
  const map = new Map<number, number>();
  for (const s of sizes) map.set(s, (map.get(s) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => b[0] - a[0]).map(([size, count]) => ({ size, count }));
}

export function qualifiersForGroup(mode: Mode, groupPlayers: number, settings: Settings): number {
  if (groupPlayers < 2) return groupPlayers;
  if (mode === 'double_elim') return 2;
  const wanted = settings.qualifiersBySize?.[String(groupPlayers)] ?? settings.qualifiersPerGroup;
  return Math.max(1, Math.min(wanted, groupPlayers));
}

/** « 2 poules de 6 · 2 poules de 5 » */
export function describeSizes(sizes: number[], sep = ' · '): string {
  return sizeBreakdown(sizes)
    .map(({ size, count }) => `${count} poule${count > 1 ? 's' : ''} de ${size}`)
    .join(sep);
}

/** « 4 qualifiés par poule de 6, 3 par poule de 5 » ou « 2 qualifiés par poule ». */
export function describeQualifiers(mode: Mode, sizes: number[], settings: Settings): string {
  const parts = sizeBreakdown(sizes).map(({ size }) => ({ size, q: qualifiersForGroup(mode, size, settings) }));
  if (!parts.length) return '';
  const label = (q: number) => `${q} qualifié${q > 1 ? 's' : ''}`;
  if (parts.every((p) => p.q === parts[0].q)) return `${label(parts[0].q)} par poule`;
  return parts.map((p, i) => (i === 0 ? `${label(p.q)} par poule de ${p.size}` : `${p.q} par poule de ${p.size}`)).join(', ');
}

export interface DrawPreview {
  sizes: number[];
  qualifiers: number;
  warnings: string[];
}

export function previewDraw(mode: Mode, playerCount: number, settings: Settings): DrawPreview {
  const sizes = groupSizes(playerCount, settings.groupSize);
  const qualifiers = sizes.reduce((sum, s) => sum + qualifiersForGroup(mode, s, settings), 0);
  const warnings: string[] = [];
  const min = mode === 'double_elim' ? 4 : 3;
  if (playerCount < min) warnings.push(`Il faut au moins ${min} joueurs pour ce mode.`);
  if (mode === 'groups' && sizes.some((s) => s >= 2 && qualifiersForGroup(mode, s, settings) >= s))
    warnings.push('Une poule qualifie autant de joueurs qu’elle en compte : tout le monde y passe.');
  if (sizes.some((s) => s === 2)) warnings.push('Une poule de 2 joueurs sera créée.');
  return { sizes, qualifiers, warnings };
}

// ---------------------------------------------------------------- génération des matchs de poule

function roundRobin(group: Group, doubleLeg: boolean): Match[] {
  const ids: Slot[] = group.playerIds.slice();
  if (ids.length % 2 === 1) ids.push(null);
  const n = ids.length;
  const rounds = n - 1;
  const matches: Match[] = [];
  let rot = ids.slice(1);
  for (let r = 0; r < rounds; r++) {
    const line = [ids[0], ...rot];
    let order = 0;
    for (let i = 0; i < n / 2; i++) {
      const a = line[i];
      const b = line[n - 1 - i];
      if (!a || !b) continue;
      const [p1, p2] = r % 2 === 0 ? [a, b] : [b, a];
      matches.push(newMatch('rr', r + 1, order++, { groupId: group.id, p1, p2, label: `Journée ${r + 1}` }));
    }
    rot = [rot[rot.length - 1], ...rot.slice(0, -1)];
  }
  if (doubleLeg) {
    const back = matches.map((m) =>
      newMatch('rr', m.round + rounds, m.order, {
        groupId: group.id,
        p1: m.p2,
        p2: m.p1,
        label: `Journée ${m.round + rounds}`,
      }),
    );
    matches.push(...back);
  }
  return matches;
}

/**
 * Double élimination dans une poule : 2 qualifiés.
 * 1er = vainqueur du tableau gagnants, 2e = vainqueur du tableau perdants.
 * Les exemptions (BYE) sont placées selon l'ordre standard des têtes de série.
 */
export function doubleElimination(group: Group): Match[] {
  const n = group.playerIds.length;
  const S = nextPow2(Math.max(2, n));
  const k = Math.log2(S);
  const gsl = S === 4;
  const order = seedOrder(S);
  const bySeed = (seed: number): Slot => (seed <= n ? group.playerIds[seed - 1] : BYE);
  const wb: Match[][] = [];
  const all: Match[] = [];
  const g = { groupId: group.id };

  for (let r = 1; r <= k; r++) {
    const count = S / 2 ** r;
    const round: Match[] = [];
    for (let i = 0; i < count; i++) {
      const isFinal = r === k;
      const label = gsl
        ? r === 1
          ? 'Match d’ouverture'
          : 'Match des vainqueurs'
        : isFinal
          ? 'Finale des gagnants'
          : `Gagnants · tour ${r}`;
      const m =
        r === 1
          ? newMatch('wb', r, i, { ...g, label, p1: bySeed(order[2 * i]), p2: bySeed(order[2 * i + 1]) })
          : newMatch('wb', r, i, {
              ...g,
              label,
              src1: { match: wb[r - 2][2 * i].id, take: 'W' },
              src2: { match: wb[r - 2][2 * i + 1].id, take: 'W' },
            });
      if (isFinal) {
        m.qualifyW = 1;
        if (k === 1) m.qualifyL = 2;
      }
      round.push(m);
    }
    wb.push(round);
    all.push(...round);
  }

  if (k >= 2) {
    const lbRounds = 2 * (k - 1);
    let prev: Match[] = [];
    for (let j = 1; j <= lbRounds; j++) {
      const round: Match[] = [];
      const isFinal = j === lbRounds;
      const label = gsl
        ? j === 1
          ? 'Match des perdants'
          : 'Match décisif'
        : isFinal
          ? 'Finale des perdants'
          : `Perdants · tour ${j}`;
      if (j === 1) {
        const src = wb[0];
        for (let i = 0; i < src.length / 2; i++)
          round.push(
            newMatch('lb', j, i, {
              ...g,
              label,
              src1: { match: src[2 * i].id, take: 'L' },
              src2: { match: src[2 * i + 1].id, take: 'L' },
            }),
          );
      } else if (j % 2 === 0) {
        // Les perdants du tableau gagnants descendent (ordre inversé pour éviter les revanches immédiates).
        const drop = wb[j / 2];
        for (let i = 0; i < prev.length; i++)
          round.push(
            newMatch('lb', j, i, {
              ...g,
              label,
              src1: { match: prev[i].id, take: 'W' },
              src2: { match: drop[drop.length - 1 - i].id, take: 'L' },
            }),
          );
      } else {
        for (let i = 0; i < prev.length / 2; i++)
          round.push(
            newMatch('lb', j, i, {
              ...g,
              label,
              src1: { match: prev[2 * i].id, take: 'W' },
              src2: { match: prev[2 * i + 1].id, take: 'W' },
            }),
          );
      }
      if (isFinal) round[0].qualifyW = 2;
      all.push(...round);
      prev = round;
    }
  }
  return all;
}

// ---------------------------------------------------------------- résolution des tableaux

/** Recalcule toutes les cases alimentées par d'autres matchs et résout les exemptions. */
export function resolve(t: Tournament): void {
  const byId = new Map(t.matches.map((m) => [m.id, m]));
  const pick = (src: Match['src1']): Slot => {
    if (!src) return null;
    const s = byId.get(src.match);
    if (!s || !s.done) return null;
    return src.take === 'W' ? s.winner : s.loser;
  };
  for (const m of t.matches) {
    if (m.src1 || m.src2) {
      const p1 = m.src1 ? pick(m.src1) : m.p1;
      const p2 = m.src2 ? pick(m.src2) : m.p2;
      if (p1 !== m.p1 || p2 !== m.p2) {
        m.p1 = p1;
        m.p2 = p2;
        clearOutcome(m);
      }
    }
    const byeSide = m.p1 === BYE || m.p2 === BYE;
    if (m.p1 !== null && m.p2 !== null && byeSide) {
      m.isBye = true;
      m.done = true;
      m.live = false;
      m.score1 = m.score2 = m.pens1 = m.pens2 = null;
      m.winner = m.p1 === BYE ? m.p2 : m.p1;
      m.loser = BYE;
    } else if (m.isBye) {
      clearOutcome(m);
    }
  }
}

function clearOutcome(m: Match): void {
  m.isBye = false;
  m.done = false;
  m.winner = null;
  m.loser = null;
  m.score1 = m.score2 = m.pens1 = m.pens2 = null;
}

function dependents(t: Tournament, id: string): Match[] {
  return t.matches.filter((m) => m.src1?.match === id || m.src2?.match === id);
}

/** Un match joué en aval (directement ou via des exemptions) empêche de modifier celui-ci. */
function blockingDependent(t: Tournament, id: string): Match | null {
  for (const d of dependents(t, id)) {
    if (d.done && !d.isBye) return d;
    if (d.isBye) {
      const deeper = blockingDependent(t, d.id);
      if (deeper) return deeper;
    }
  }
  return null;
}

export function editBlockReason(t: Tournament, m: Match): string | null {
  if (m.isBye) return 'Exemption automatique.';
  if (!isPlayer(m.p1) || !isPlayer(m.p2)) return 'Les deux joueurs ne sont pas encore connus.';
  if (m.stage === 'rr' || m.stage === 'wb' || m.stage === 'lb') {
    if (t.status !== 'groups') return 'La phase de poules est clôturée.';
  } else if (m.stage === 'playin') {
    const last = t.phases.length;
    if (m.round !== last) return 'Le tirage suivant a déjà eu lieu.';
  }
  const dep = blockingDependent(t, m.id);
  if (dep) return `Le match suivant (${dep.label ?? 'tour suivant'}) est déjà joué : effacez-le d’abord.`;
  return null;
}

// ---------------------------------------------------------------- saisie des résultats

export interface ResultInput {
  score1: number;
  score2: number;
  pens1?: number | null;
  pens2?: number | null;
}

const validScore = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99;

export function setResult(t: Tournament, matchId: string, input: ResultInput): Match {
  const m = t.matches.find((x) => x.id === matchId) ?? fail('Match introuvable.');
  const reason = editBlockReason(t, m);
  if (reason) fail(reason);
  const { score1, score2 } = input;
  if (!validScore(score1) || !validScore(score2)) fail('Score invalide.');
  let pens1: number | null = null;
  let pens2: number | null = null;
  let winner: Slot = null;
  if (score1 !== score2) {
    winner = score1 > score2 ? m.p1 : m.p2;
  } else if (m.stage !== 'rr') {
    if (!validScore(input.pens1) || !validScore(input.pens2) || input.pens1 === input.pens2)
      fail('Égalité : saisissez les tirs au but pour désigner le vainqueur.');
    pens1 = input.pens1 as number;
    pens2 = input.pens2 as number;
    winner = pens1 > pens2 ? m.p1 : m.p2;
  }
  Object.assign(m, {
    score1,
    score2,
    pens1,
    pens2,
    winner,
    loser: winner === null ? null : winner === m.p1 ? m.p2 : m.p1,
    done: true,
    live: false,
    updatedAt: Date.now(),
  });
  resolve(t);
  refreshStatus(t);
  return m;
}

export function clearResult(t: Tournament, matchId: string): void {
  const m = t.matches.find((x) => x.id === matchId) ?? fail('Match introuvable.');
  const reason = editBlockReason(t, m);
  if (reason) fail(reason);
  clearOutcome(m);
  m.updatedAt = Date.now();
  resolve(t);
  refreshStatus(t);
}

export function setLive(t: Tournament, matchId: string, live: boolean): void {
  const m = t.matches.find((x) => x.id === matchId) ?? fail('Match introuvable.');
  if (live && (m.done || !isPlayer(m.p1) || !isPlayer(m.p2))) fail('Ce match ne peut pas être lancé.');
  m.live = live;
  m.updatedAt = Date.now();
}

function refreshStatus(t: Tournament): void {
  const final = t.matches.find((m) => m.stage === 'ko' && isFinalMatch(t, m));
  if (final?.done && isPlayer(final.winner)) {
    t.championId = final.winner;
    t.status = 'finished';
  } else if (t.status === 'finished') {
    t.championId = null;
    t.status = 'knockout';
  }
}

export function isFinalMatch(t: Tournament, m: Match): boolean {
  if (m.stage !== 'ko') return false;
  const maxRound = Math.max(...t.matches.filter((x) => x.stage === 'ko').map((x) => x.round));
  return m.round === maxRound;
}

// ---------------------------------------------------------------- phase de poules

export function drawGroups(t: Tournament): void {
  if (!t.mode) fail('Choisissez d’abord le mode du tournoi.');
  if (t.status !== 'draft' && t.status !== 'groups') fail('La phase finale a déjà commencé.');
  if (t.matches.some((m) => m.done && !m.isBye)) fail('Des matchs ont déjà été joués : impossible de refaire le tirage.');
  const preview = previewDraw(t.mode as Mode, t.playerIds.length, t.settings);
  if (t.playerIds.length < (t.mode === 'double_elim' ? 4 : 3)) fail(preview.warnings[0]);
  // Têtes de série : une par poule au plus, chacune dans une poule tirée au sort.
  const seeds = shuffle(validSeeds(t)).slice(0, preview.sizes.length);
  t.seedIds = t.seedIds.filter((id) => seeds.includes(id)); // seules celles réellement placées restent marquées
  const others = shuffle(t.playerIds.filter((id) => !seeds.includes(id)));
  const members: string[][] = preview.sizes.map(() => []);
  shuffle(preview.sizes.map((_, i) => i)).forEach((gi, k) => {
    if (seeds[k]) members[gi].push(seeds[k]);
  });
  let cursor = 0;
  t.groups = preview.sizes.map((size, i) => {
    const need = size - members[i].length;
    // Ordre mélangé dans la poule : la tête de série n'a aucun avantage au départage ni aux exemptions.
    const ids = shuffle([...members[i], ...others.slice(cursor, cursor + need)]);
    cursor += need;
    return { id: uid('g'), name: groupLetter(i), playerIds: ids } satisfies Group;
  });
  t.matches = t.groups.flatMap((g) =>
    t.mode === 'double_elim' ? doubleElimination(g) : roundRobin(g, t.settings.doubleRoundRobin),
  );
  t.phases = [];
  t.championId = null;
  t.groupsDrawAt = Date.now();
  t.status = 'groups';
  resolve(t);
}

/** Têtes de série encore valides (inscrites au tournoi). */
export function validSeeds(t: Tournament): string[] {
  const inT = new Set(t.playerIds);
  return [...new Set(t.seedIds ?? [])].filter((id) => inT.has(id));
}

/** Retour au brouillon (avant tout match joué). */
export function resetGroups(t: Tournament): void {
  if (t.status !== 'groups') fail('Seule une phase de poules non démarrée peut être annulée.');
  if (t.matches.some((m) => m.done && !m.isBye)) fail('Des matchs ont déjà été joués.');
  t.groups = [];
  t.matches = [];
  t.groupsDrawAt = null;
  t.status = 'draft';
}

export function standings(t: Tournament, group: Group): StandingRow[] {
  const rows = new Map<string, StandingRow>(
    group.playerIds.map((id) => [id, { playerId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0 }]),
  );
  const ms = t.matches.filter((m) => m.groupId === group.id && m.done && !m.isBye && m.score1 !== null);
  for (const m of ms) {
    const a = rows.get(m.p1 as string);
    const b = rows.get(m.p2 as string);
    if (!a || !b) continue;
    const s1 = m.score1 as number;
    const s2 = m.score2 as number;
    a.played++;
    b.played++;
    a.gf += s1;
    a.ga += s2;
    b.gf += s2;
    b.ga += s1;
    if (m.winner === null) {
      a.drawn++;
      b.drawn++;
      a.pts += 1;
      b.pts += 1;
    } else if (m.winner === a.playerId) {
      a.won++;
      b.lost++;
      a.pts += 3;
    } else {
      b.won++;
      a.lost++;
      b.pts += 3;
    }
  }
  for (const r of rows.values()) r.gd = r.gf - r.ga;
  const h2h = (x: string, y: string): number => {
    let px = 0;
    let py = 0;
    for (const m of ms) {
      if (!((m.p1 === x && m.p2 === y) || (m.p1 === y && m.p2 === x))) continue;
      if (m.winner === x) px += 3;
      else if (m.winner === y) py += 3;
      else {
        px++;
        py++;
      }
    }
    return py - px;
  };
  const seedIndex = (id: string) => group.playerIds.indexOf(id);
  return [...rows.values()].sort(
    (a, b) =>
      b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || h2h(a.playerId, b.playerId) || seedIndex(a.playerId) - seedIndex(b.playerId),
  );
}

export function groupMatches(t: Tournament, groupId: string): Match[] {
  return t.matches.filter((m) => m.groupId === groupId);
}

export function groupComplete(t: Tournament, groupId: string): boolean {
  return groupMatches(t, groupId).every((m) => m.done);
}

/** Qualifiés d'une poule, dans l'ordre (null tant que non déterminé). */
export function groupQualifiers(t: Tournament, group: Group): Slot[] {
  if (t.mode === 'double_elim') {
    const out: Slot[] = [null, null];
    for (const m of groupMatches(t, group.id)) {
      if (m.qualifyW && m.done && isPlayer(m.winner)) out[m.qualifyW - 1] = m.winner;
      if (m.qualifyL && m.done && isPlayer(m.loser)) out[m.qualifyL - 1] = m.loser;
    }
    return group.playerIds.length < 2 ? group.playerIds.slice() : out;
  }
  const q = qualifiersForGroup('groups', group.playerIds.length, t.settings);
  if (!groupComplete(t, group.id)) return Array<Slot>(q).fill(null);
  return standings(t, group).slice(0, q).map((r) => r.playerId);
}

export function allQualifiers(t: Tournament): string[] {
  return t.groups.flatMap((g) => groupQualifiers(t, g)).filter(isPlayer);
}

export function groupOf(t: Tournament, playerId: string): Group | undefined {
  return t.groups.find((g) => g.playerIds.includes(playerId));
}

// ---------------------------------------------------------------- phase finale

const TOP = 8;

function pairAvoidingGroups(t: Tournament, players: string[], avoid: boolean): string[][] {
  let best: string[] = shuffle(players);
  if (avoid) {
    let bestClash = Infinity;
    for (let attempt = 0; attempt < 400 && bestClash > 0; attempt++) {
      const cand = attempt === 0 ? best : shuffle(players);
      let clash = 0;
      for (let i = 0; i + 1 < cand.length; i += 2) if (groupOf(t, cand[i])?.id === groupOf(t, cand[i + 1])?.id) clash++;
      if (clash < bestClash) {
        bestClash = clash;
        best = cand;
      }
    }
  }
  const pairs: string[][] = [];
  for (let i = 0; i < best.length; i += 2) pairs.push(best.slice(i, i + 2));
  return pairs;
}

function createPlayin(t: Tournament, entrants: string[], luckyLosers: string[]): void {
  const round = t.phases.length + 1;
  const pairs = pairAvoidingGroups(t, entrants, t.settings.avoidSameGroup && round === 1);
  const byes: string[] = [];
  let order = 0;
  for (const pair of pairs) {
    if (pair.length === 1) {
      byes.push(pair[0]);
      continue;
    }
    t.matches.push(newMatch('playin', round, order++, { p1: pair[0], p2: pair[1], label: `Barrage ${order}` }));
  }
  t.phases.push({ kind: 'playin', entrants, byes, luckyLosers, drawAt: Date.now() });
}

function roundName(matchesInRound: number): string {
  if (matchesInRound === 1) return 'Finale';
  if (matchesInRound === 2) return 'Demi-finale';
  if (matchesInRound === 4) return 'Quart de finale';
  if (matchesInRound === 8) return 'Huitième de finale';
  return `1/${matchesInRound}e de finale`;
}

function createBracket(t: Tournament, entrants: string[], luckyLosers: string[]): void {
  const S = Math.max(2, nextPow2(entrants.length));
  const k = Math.log2(S);
  const drawn = shuffle(entrants);
  const order = seedOrder(S);
  const bySeed = (seed: number): Slot => (seed <= drawn.length ? drawn[seed - 1] : BYE);
  let prev: Match[] = [];
  const created: Match[] = [];
  for (let r = 1; r <= k; r++) {
    const count = S / 2 ** r;
    const round: Match[] = [];
    for (let i = 0; i < count; i++) {
      const name = roundName(count);
      const label = count === 1 ? name : `${name} ${i + 1}`;
      round.push(
        r === 1
          ? newMatch('ko', r, i, { label, p1: bySeed(order[2 * i]), p2: bySeed(order[2 * i + 1]) })
          : newMatch('ko', r, i, {
              label,
              src1: { match: prev[2 * i].id, take: 'W' },
              src2: { match: prev[2 * i + 1].id, take: 'W' },
            }),
      );
    }
    created.push(...round);
    if (r === k && t.settings.thirdPlace && prev.length === 2) {
      created.push(
        newMatch('third', 1, 0, {
          label: 'Petite finale',
          src1: { match: prev[0].id, take: 'L' },
          src2: { match: prev[1].id, take: 'L' },
        }),
      );
    }
    prev = round;
  }
  t.matches.push(...created);
  t.phases.push({ kind: 'bracket', entrants: drawn, byes: [], luckyLosers, drawAt: Date.now(), size: S });
}

/** Ce que déclenchera le prochain tirage de phase finale. */
export function nextKnockoutStep(t: Tournament): { ready: boolean; reason?: string; kind?: 'playin' | 'bracket'; entrants?: number; lucky?: number } {
  if (t.status === 'groups') {
    const pending = t.groups.filter((g) => !groupComplete(t, g.id)).map((g) => g.name);
    if (pending.length) return { ready: false, reason: `Poule${pending.length > 1 ? 's' : ''} ${pending.join(', ')} en cours.` };
    const q = allQualifiers(t).length;
    if (q < 2) return { ready: false, reason: 'Pas assez de qualifiés.' };
    return { ready: true, kind: q > TOP ? 'playin' : 'bracket', entrants: q, lucky: 0 };
  }
  if (t.status !== 'knockout') return { ready: false, reason: 'Aucun tirage en attente.' };
  const last = t.phases[t.phases.length - 1];
  if (!last || last.kind === 'bracket') return { ready: false, reason: 'Le tableau final est en cours.' };
  const ms = t.matches.filter((m) => m.stage === 'playin' && m.round === t.phases.length);
  if (ms.some((m) => !m.done)) return { ready: false, reason: 'Des barrages sont encore en cours.' };
  const winners = ms.length + last.byes.length;
  if (winners > TOP) return { ready: true, kind: 'playin', entrants: winners, lucky: 0 };
  return { ready: true, kind: 'bracket', entrants: TOP, lucky: Math.min(TOP - winners, ms.length) };
}

/** Lance le prochain tirage : barrage ou tableau final (avec repêchés au hasard). */
export function advanceKnockout(t: Tournament): KnockoutPhase {
  const step = nextKnockoutStep(t);
  if (!step.ready) fail(step.reason ?? 'Tirage impossible.');
  if (t.status === 'groups') {
    const q = allQualifiers(t);
    t.status = 'knockout';
    if (q.length > TOP) createPlayin(t, q, []);
    else createBracket(t, q, []);
  } else {
    const last = t.phases[t.phases.length - 1];
    const ms = t.matches.filter((m) => m.stage === 'playin' && m.round === t.phases.length);
    const winners = [...ms.map((m) => m.winner as string), ...last.byes];
    if (winners.length > TOP) createPlayin(t, winners, []);
    else {
      const losers = shuffle(ms.map((m) => m.loser as string));
      const lucky = losers.slice(0, Math.max(0, TOP - winners.length));
      createBracket(t, [...winners, ...lucky], lucky);
    }
  }
  resolve(t);
  return t.phases[t.phases.length - 1];
}

/** Annule le dernier tirage de phase finale si aucun de ses matchs n'a été joué. */
export function undoKnockoutStep(t: Tournament): void {
  if (t.status !== 'knockout') fail('Rien à annuler.');
  const last = t.phases[t.phases.length - 1] ?? fail('Rien à annuler.');
  const stages: Stage[] = last.kind === 'bracket' ? ['ko', 'third'] : ['playin'];
  const own = (m: Match) => stages.includes(m.stage) && (last.kind === 'bracket' || m.round === t.phases.length);
  if (t.matches.some((m) => own(m) && m.done && !m.isBye)) fail('Des matchs de ce tirage ont déjà été joués.');
  t.matches = t.matches.filter((m) => !own(m));
  t.phases.pop();
  if (!t.phases.length) t.status = 'groups';
}

// ---------------------------------------------------------------- parcours et statuts

export function playerMatches(t: Tournament, playerId: string): Match[] {
  return t.matches.filter((m) => !m.isBye && (m.p1 === playerId || m.p2 === playerId));
}

export function playerState(t: Tournament, playerId: string): PlayerState {
  if (t.status === 'draft' || !t.groups.length) return 'waiting';
  if (t.championId === playerId) return 'champion';
  const finalMatch = t.matches.find((m) => isFinalMatch(t, m));
  if (finalMatch?.done && finalMatch.loser === playerId) return 'finalist';
  const mine = t.matches.filter((m) => m.p1 === playerId || m.p2 === playerId);
  // Encore un match à jouer ?
  if (mine.some((m) => !m.done)) return 'alive';
  if (t.status === 'groups') {
    const g = groupOf(t, playerId);
    if (!g) return 'eliminated';
    if (groupQualifiers(t, g).includes(playerId)) return 'qualified';
    if (t.mode === 'double_elim') return 'eliminated';
    return groupComplete(t, g.id) ? 'eliminated' : 'alive';
  }
  // Phase finale : toujours en lice s'il figure dans la dernière phase sans avoir perdu.
  const last = t.phases[t.phases.length - 1];
  if (!last) return allQualifiers(t).includes(playerId) ? 'qualified' : 'eliminated';
  if (last.kind === 'playin') {
    if (last.byes.includes(playerId)) return 'qualified';
    const m = t.matches.find((x) => x.stage === 'playin' && x.round === t.phases.length && (x.p1 === playerId || x.p2 === playerId));
    if (m && m.done && m.loser === playerId) return 'alive'; // repêchage encore possible
    return m ? 'qualified' : 'eliminated';
  }
  return 'eliminated';
}

export const STATE_LABEL: Record<PlayerState, string> = {
  champion: 'Champion',
  finalist: 'Finaliste',
  alive: 'En lice',
  qualified: 'Qualifié',
  eliminated: 'Éliminé',
  waiting: 'Inscrit',
};

export const STAGE_LABEL: Record<Stage, string> = {
  rr: 'Poule',
  wb: 'Tableau gagnants',
  lb: 'Tableau perdants',
  playin: 'Barrage',
  ko: 'Phase finale',
  third: 'Petite finale',
};

export function newTournament(partial: Partial<Tournament> = {}): Tournament {
  const now = Date.now();
  return {
    id: uid('t'),
    name: 'Nouveau tournoi',
    subtitle: 'Tournoi eFootball PS5',
    date: '',
    time: '',
    venue: '',
    entryFee: '',
    prize: '',
    contacts: '',
    slogan: '',
    poster: '',
    rules: '',
    mode: null,
    settings: { ...DEFAULT_SETTINGS },
    status: 'draft',
    playerIds: [],
    seedIds: [],
    groups: [],
    matches: [],
    phases: [],
    groupsDrawAt: null,
    championId: null,
    featured: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}
