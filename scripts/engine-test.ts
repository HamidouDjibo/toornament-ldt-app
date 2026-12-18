// Tests du moteur : node scripts/engine-test.ts
import assert from 'node:assert/strict';
import {
  advanceKnockout,
  allQualifiers,
  clearResult,
  drawGroups,
  EngineError,
  groupSizes,
  groupQualifiers,
  isPlayer,
  newTournament,
  nextKnockoutStep,
  playerState,
  setResult,
  standings,
  undoKnockoutStep,
} from '../shared/engine.ts';
import type { Match, Mode, Tournament } from '../shared/types.ts';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log('  ok', name);
};

const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

function make(mode: Mode, n: number, settings: Partial<Tournament['settings']> = {}): Tournament {
  const t = newTournament({ mode, playerIds: players(n) });
  Object.assign(t.settings, settings);
  drawGroups(t);
  return t;
}

/** Joue tous les matchs jouables (vainqueur aléatoire) jusqu'à ce qu'il n'y en ait plus. */
function playAll(t: Tournament, stages: Match['stage'][], allowDraws = false) {
  for (let guard = 0; guard < 1000; guard++) {
    const m = t.matches.find((x) => stages.includes(x.stage) && !x.done && isPlayer(x.p1) && isPlayer(x.p2));
    if (!m) return;
    const a = Math.floor(Math.random() * 4);
    let b = Math.floor(Math.random() * 4);
    if (!allowDraws && a === b) b = a + 1;
    setResult(t, m.id, { score1: a, score2: b });
  }
  throw new Error('boucle infinie');
}

function runToChampion(t: Tournament) {
  playAll(t, ['rr', 'wb', 'lb'], t.mode === 'groups');
  for (let guard = 0; guard < 10 && t.status !== 'finished'; guard++) {
    const step = nextKnockoutStep(t);
    if (step.ready) advanceKnockout(t);
    playAll(t, ['playin', 'ko', 'third']);
  }
  assert.equal(t.status, 'finished');
  assert.ok(isPlayer(t.championId));
}

console.log('Répartition des poules');
test('21 joueurs / 4 → 5,4,4,4,4', () => assert.deepEqual(groupSizes(21, 4), [5, 4, 4, 4, 4]));
test('32 / 4 → 8 poules de 4', () => assert.deepEqual(groupSizes(32, 4), Array(8).fill(4)));
test('22 / 5 → 6,6,5,5', () => assert.deepEqual(groupSizes(22, 5), [6, 6, 5, 5]));
test('22 / 4 → 4,4,4,4,3,3', () => assert.deepEqual(groupSizes(22, 4), [4, 4, 4, 4, 3, 3]));
test('23 / 4 → 4,4,4,4,4,3', () => assert.deepEqual(groupSizes(23, 4), [4, 4, 4, 4, 4, 3]));
test('7 / 4 → 4,3', () => assert.deepEqual(groupSizes(7, 4), [4, 3]));
test('3 / 4 → une poule', () => assert.deepEqual(groupSizes(3, 4), [3]));

console.log('Double élimination');
test('poule de 4 = format GSL (5 matchs)', () => {
  const t = make('double_elim', 4);
  assert.equal(t.matches.filter((m) => !m.isBye).length, 5);
});
test('32 joueurs → 8 poules, 16 qualifiés, barrage, top 8, champion', () => {
  const t = make('double_elim', 32);
  playAll(t, ['wb', 'lb']);
  assert.equal(allQualifiers(t).length, 16);
  const step = nextKnockoutStep(t);
  assert.equal(step.kind, 'playin');
  advanceKnockout(t);
  assert.equal(t.matches.filter((m) => m.stage === 'playin').length, 8);
  playAll(t, ['playin']);
  const s2 = nextKnockoutStep(t);
  assert.equal(s2.kind, 'bracket');
  assert.equal(s2.lucky, 0);
  advanceKnockout(t);
  assert.equal(t.matches.filter((m) => m.stage === 'ko' && m.round === 1).length, 4);
  playAll(t, ['ko']);
  assert.equal(t.status, 'finished');
});
test('le perdant de la finale des gagnants peut encore se qualifier', () => {
  const t = make('double_elim', 4);
  const g = t.groups[0];
  const wbFinal = t.matches.find((m) => m.qualifyW === 1)!;
  playAll(t, ['wb']);
  const lbFinal = t.matches.find((m) => m.qualifyW === 2)!;
  assert.ok([lbFinal.p1, lbFinal.p2].includes(wbFinal.loser));
  assert.ok(g.playerIds.includes(wbFinal.winner as string));
});
for (const n of [4, 5, 6, 7, 9, 13, 21, 23]) {
  test(`${n} joueurs (exemptions) → jusqu'au champion`, () => runToChampion(make('double_elim', n)));
}
test('un joueur sans défaite ne peut être éliminé ; deux défaites = éliminé', () => {
  const t = make('double_elim', 8);
  playAll(t, ['wb', 'lb']);
  for (const id of t.playerIds) {
    const losses = t.matches.filter((m) => m.done && !m.isBye && m.loser === id).length;
    const st = playerState(t, id);
    if (losses >= 2) assert.equal(st, 'eliminated');
    if (losses === 0) assert.equal(st, 'qualified');
  }
});

console.log('Poules (championnat)');
test('21 joueurs, 1 qualifié/poule → 5 qualifiés → top 8 direct avec exemptions', () => {
  const t = make('groups', 21, { groupSize: 4, qualifiersPerGroup: 1 });
  playAll(t, ['rr'], true);
  assert.equal(allQualifiers(t).length, 5);
  assert.equal(nextKnockoutStep(t).kind, 'bracket');
  advanceKnockout(t);
  playAll(t, ['ko']);
  assert.equal(t.status, 'finished');
});
test('12 qualifiés → 6 barrages + 2 repêchés au hasard = top 8', () => {
  const t = make('groups', 24, { groupSize: 4, qualifiersPerGroup: 2 });
  playAll(t, ['rr'], true);
  assert.equal(allQualifiers(t).length, 12);
  advanceKnockout(t);
  const playin = t.matches.filter((m) => m.stage === 'playin');
  assert.equal(playin.length, 6);
  playAll(t, ['playin']);
  const step = nextKnockoutStep(t);
  assert.equal(step.lucky, 2);
  const phase = advanceKnockout(t);
  assert.equal(phase.entrants.length, 8);
  assert.equal(phase.luckyLosers.length, 2);
  const losers = playin.map((m) => m.loser);
  for (const l of phase.luckyLosers) assert.ok(losers.includes(l));
  playAll(t, ['ko']);
  assert.equal(t.status, 'finished');
});
test('22 joueurs, poules de 5 → 6,6,5,5 ; 4 qualifiés par poule de 6, 3 par poule de 5 → 14 → 7 barrages + 1 Edo Tensei', () => {
  const t = make('groups', 22, { groupSize: 5, qualifiersBySize: { '6': 4, '5': 3 } });
  assert.deepEqual(t.groups.map((g) => g.playerIds.length), [6, 6, 5, 5]);
  playAll(t, ['rr'], true);
  assert.deepEqual(t.groups.map((g) => groupQualifiers(t, g).length), [4, 4, 3, 3]);
  assert.equal(allQualifiers(t).length, 14);
  advanceKnockout(t);
  assert.equal(t.matches.filter((m) => m.stage === 'playin').length, 7);
  playAll(t, ['playin']);
  assert.equal(nextKnockoutStep(t).lucky, 1);
  const phase = advanceKnockout(t);
  assert.equal(phase.entrants.length, 8);
  assert.equal(phase.luckyLosers.length, 1);
  playAll(t, ['ko']);
  assert.equal(t.status, 'finished');
});
test('têtes de série : une par poule, jamais deux ensemble, tous les joueurs placés une fois', () => {
  for (let run = 0; run < 200; run++) {
    const t = newTournament({ mode: 'groups', playerIds: players(22) });
    Object.assign(t.settings, { groupSize: 5 });
    t.seedIds = [t.playerIds[3], t.playerIds[9], t.playerIds[14], t.playerIds[20]];
    drawGroups(t);
    assert.deepEqual(t.groups.map((g) => g.playerIds.length), [6, 6, 5, 5]);
    for (const g of t.groups) assert.equal(g.playerIds.filter((id) => t.seedIds.includes(id)).length, 1);
    assert.deepEqual(t.groups.flatMap((g) => g.playerIds).sort(), t.playerIds.slice().sort());
  }
});
test('têtes de série en surnombre ou non inscrites ignorées', () => {
  const t = newTournament({ mode: 'double_elim', playerIds: players(8) });
  t.seedIds = ['inconnu', ...t.playerIds.slice(0, 5)];
  drawGroups(t);
  assert.equal(t.groups.length, 2);
  assert.equal(t.seedIds.length, 2);
  for (const g of t.groups) assert.equal(g.playerIds.filter((id) => t.seedIds.includes(id)).length, 1);
  assert.equal(t.groups.flatMap((g) => g.playerIds).length, 8);
});
test('match nul autorisé en poule, classement aux points', () => {
  const t = make('groups', 4, { groupSize: 4, qualifiersPerGroup: 2 });
  const m = t.matches[0];
  setResult(t, m.id, { score1: 1, score2: 1 });
  const rows = standings(t, t.groups[0]);
  assert.equal(rows.find((r) => r.playerId === m.p1)!.pts, 1);
});
test('aller-retour double le nombre de matchs', () => {
  const t = make('groups', 4, { doubleRoundRobin: true });
  assert.equal(t.matches.length, 12);
});
for (const n of [9, 17, 33, 40]) {
  test(`${n} joueurs en poules de 4, 2 qualifiés → champion`, () => runToChampion(make('groups', n, { qualifiersPerGroup: 2 })));
}
test('petite finale', () => {
  const t = make('groups', 16, { qualifiersPerGroup: 2, thirdPlace: true });
  playAll(t, ['rr'], true);
  advanceKnockout(t);
  playAll(t, ['ko', 'third']);
  const third = t.matches.find((m) => m.stage === 'third')!;
  assert.ok(third.done && isPlayer(third.winner));
});

console.log('Garde-fous');
test('égalité en élimination directe sans tirs au but refusée', () => {
  const t = make('double_elim', 4);
  const m = t.matches.find((x) => isPlayer(x.p1) && isPlayer(x.p2))!;
  assert.throws(() => setResult(t, m.id, { score1: 2, score2: 2 }), EngineError);
  setResult(t, m.id, { score1: 2, score2: 2, pens1: 4, pens2: 3 });
  assert.equal(m.winner, m.p1);
});
test('modifier un match dont la suite est jouée est bloqué', () => {
  const t = make('double_elim', 4);
  playAll(t, ['wb']);
  const opening = t.matches.find((m) => m.stage === 'wb' && m.round === 1)!;
  assert.throws(() => clearResult(t, opening.id), EngineError);
  const final = t.matches.find((m) => m.stage === 'wb' && m.round === 2)!;
  clearResult(t, final.id);
  clearResult(t, opening.id);
  assert.equal(final.p1 === null || final.p2 === null, true);
});
test('retirage impossible après un match joué', () => {
  const t = make('groups', 8);
  setResult(t, t.matches[0].id, { score1: 1, score2: 0 });
  assert.throws(() => drawGroups(t), EngineError);
});
test('annuler un tirage de phase finale', () => {
  const t = make('groups', 16, { qualifiersPerGroup: 2 });
  playAll(t, ['rr'], true);
  advanceKnockout(t);
  undoKnockoutStep(t);
  assert.equal(t.status, 'groups');
  assert.equal(t.matches.filter((m) => m.stage === 'ko').length, 0);
});

console.log(`\n${passed} tests OK`);
