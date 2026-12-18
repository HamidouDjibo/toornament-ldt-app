import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

try {
  process.loadEnvFile('.env');
} catch {
  /* pas de fichier .env : variables d'environnement du système */
}

const {
  EngineError,
  advanceKnockout,
  clearResult,
  drawGroups,
  editBlockReason,
  previewDraw,
  validSeeds,
  newTournament,
  resetGroups,
  setLive,
  setResult,
  uid,
  undoKnockoutStep,
} = await import('../shared/engine.ts');
const { db, save, saveUpload, readUpload } = await import('./store.ts');
const auth = await import('./auth.ts');

import type { Player, PublicPlayer, Settings, Tournament } from '../shared/types.ts';

const PORT = Number(process.env.PORT ?? 3000);
// Mode répétition (npm run demo) : active la simulation des scores.
const DEMO = process.env.DEMO_MODE === '1';
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));

auth.bootstrapAdmin();

// Tournoi de l'affiche, créé au premier lancement.
const SLOGAN = 'Ils entrent tous. Un seul repart couronné.';
const RULES = [
  'Temps de jeu : 10 min',
  'Niveau : Superstar',
  'Terrain : eFootball',
  'Mode : Notes uniformisées',
  'Smart assist (commandes intelligentes) : Interdit',
  'Des détails additionnels du tournoi seront précisés le jour J.',
].join('\n');
if (!db.tournaments.length) {
  db.tournaments.push(
    newTournament({
      name: 'L’Arène des Titans',
      subtitle: 'Tournoi eFootball PS5',
      slogan: SLOGAN,
      date: '2026-12-19',
      time: '09:00',
      venue: 'Robert’s Hotel — Abidjan 2 Plateaux',
      entryFee: '5 000 FCFA',
      prize: '+200 000 FCFA',
      contacts: '0767408193 · 0708267920 · 0143276139',
      poster: '/affiche-arene-des-titans.jpg',
      rules: RULES,
      featured: true,
    }),
  );
  save();
}
// L'ancien slogan annonçait 32 joueurs : on le remplace s'il n'a pas été modifié.
for (const t of db.tournaments) {
  if (t.slogan === '32 guerriers. Une seule couronne.') {
    t.slogan = SLOGAN;
    save();
  }
  // Champ ajouté après coup : le tournoi de l'affiche reçoit son règlement.
  if (typeof t.rules !== 'string') {
    t.rules = t.featured || /titans/i.test(t.name) ? RULES : '';
    save();
  }
  if (!Array.isArray(t.seedIds)) {
    t.seedIds = [];
    save();
  }
}

// ------------------------------------------------------------------ temps réel (SSE)

const clients = new Set<Response>();

function broadcast(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(payload);
}

setInterval(() => {
  for (const res of clients) res.write(': ping\n\n');
}, 25_000).unref();

app.get('/api/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  clients.add(res);
  req.on('close', () => clients.delete(res));
});

// ------------------------------------------------------------------ vues publiques

const publicPlayer = ({ phone: _phone, ...p }: Player): PublicPlayer => p;

function publicView(t: Tournament) {
  const ids = new Set(t.playerIds);
  return { tournament: t, players: db.players.filter((p) => ids.has(p.id)).map(publicPlayer) };
}

function summary(t: Tournament) {
  const { matches, groups, phases, ...rest } = t;
  return {
    ...rest,
    playerCount: t.playerIds.length,
    liveCount: matches.filter((m) => m.live).length,
    championPseudo: t.championId ? db.players.find((p) => p.id === t.championId)?.pseudo ?? null : null,
  };
}

function touch(t: Tournament): void {
  t.updatedAt = Date.now();
  save();
  broadcast('tournament', publicView(t));
  broadcast('list', { at: t.updatedAt });
}

const findTournament = (id: string): Tournament => {
  const t = db.tournaments.find((x) => x.id === id);
  if (!t) throw new HttpError(404, 'Tournoi introuvable.');
  return t;
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

app.get('/api/tournaments', (_req, res) => {
  const list = db.tournaments
    .slice()
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt - a.createdAt)
    .map(summary);
  res.json({ tournaments: list });
});

app.get('/api/tournaments/:id', (req, res) => {
  res.json(publicView(findTournament(req.params.id)));
});

// ------------------------------------------------------------------ authentification

app.post('/api/auth/login', auth.login);
app.post('/api/auth/logout', auth.logout);
app.get('/api/auth/me', (req, res) => {
  const user = auth.currentUser(req);
  res.json({ user: user ? { id: user.id, username: user.username } : null, setupNeeded: db.users.length === 0, demo: DEMO });
});

const admin = express.Router();
admin.use(auth.requireAuth);
app.use('/api/admin', admin);

// ------------------------------------------------------------------ gamers

const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function addPlayer(input: Record<string, unknown>): Player {
  const pseudo = str(input.pseudo, 32);
  if (!pseudo) throw new HttpError(400, 'Le pseudo est obligatoire.');
  if (db.players.some((p) => p.pseudo.toLowerCase() === pseudo.toLowerCase()))
    throw new HttpError(409, `Le pseudo « ${pseudo} » existe déjà.`);
  const p: Player = {
    id: uid('p'),
    pseudo,
    name: str(input.name) || undefined,
    team: str(input.team, 40) || undefined,
    phone: str(input.phone, 30) || undefined,
    createdAt: Date.now(),
  };
  db.players.push(p);
  return p;
}

admin.get('/players', (_req, res) => {
  res.json({ players: db.players });
});

admin.post('/players', (req, res) => {
  // Ajout simple ({pseudo,…}) ou en lot ({pseudos: [...]}).
  if (Array.isArray(req.body?.pseudos)) {
    const added: Player[] = [];
    const skipped: string[] = [];
    for (const raw of req.body.pseudos as unknown[]) {
      const pseudo = str(raw, 32);
      if (!pseudo) continue;
      try {
        added.push(addPlayer({ pseudo }));
      } catch {
        skipped.push(pseudo);
      }
    }
    save();
    res.json({ added, skipped });
    return;
  }
  const p = addPlayer(req.body ?? {});
  save();
  res.json({ player: p });
});

admin.patch('/players/:id', (req, res) => {
  const p = db.players.find((x) => x.id === req.params.id);
  if (!p) throw new HttpError(404, 'Gamer introuvable.');
  const b = req.body ?? {};
  if (b.pseudo !== undefined) {
    const pseudo = str(b.pseudo, 32);
    if (!pseudo) throw new HttpError(400, 'Le pseudo est obligatoire.');
    if (db.players.some((x) => x.id !== p.id && x.pseudo.toLowerCase() === pseudo.toLowerCase()))
      throw new HttpError(409, `Le pseudo « ${pseudo} » existe déjà.`);
    p.pseudo = pseudo;
  }
  for (const k of ['name', 'team', 'phone'] as const) if (b[k] !== undefined) p[k] = str(b[k]) || undefined;
  save();
  for (const t of db.tournaments) if (t.playerIds.includes(p.id)) touch(t);
  res.json({ player: p });
});

admin.delete('/players/:id', (req, res) => {
  const id = req.params.id;
  const busy = db.tournaments.find((t) => t.status !== 'draft' && t.playerIds.includes(id));
  if (busy) throw new HttpError(409, `Ce gamer joue dans « ${busy.name} » : impossible de le supprimer.`);
  db.players = db.players.filter((p) => p.id !== id);
  for (const t of db.tournaments) {
    if (t.playerIds.includes(id)) {
      t.playerIds = t.playerIds.filter((x) => x !== id);
      touch(t);
    }
  }
  save();
  res.json({ ok: true });
});

// ------------------------------------------------------------------ tournois

admin.post('/tournaments', (req, res) => {
  const t = newTournament({ name: str(req.body?.name) || 'Nouveau tournoi' });
  db.tournaments.push(t);
  touch(t);
  res.json(publicView(t));
});

admin.patch('/tournaments/:id', (req, res) => {
  const t = findTournament(req.params.id);
  const b = req.body ?? {};
  const textFields = ['name', 'subtitle', 'date', 'time', 'venue', 'entryFee', 'prize', 'contacts', 'slogan', 'poster'] as const;
  for (const k of textFields) if (b[k] !== undefined) t[k] = str(b[k], k === 'poster' ? 300 : 120);
  if (b.rules !== undefined) t.rules = str(b.rules, 4000).replace(/\r\n?/g, '\n');
  if (b.featured !== undefined) {
    if (b.featured) for (const o of db.tournaments) o.featured = false;
    t.featured = !!b.featured;
  }
  const structural = b.mode !== undefined || b.settings !== undefined || b.playerIds !== undefined || b.seedIds !== undefined;
  if (structural && t.status !== 'draft')
    throw new HttpError(409, 'Mode, réglages et joueurs se modifient avant le tirage des poules (annulez le tirage si besoin).');
  if (b.mode !== undefined) {
    if (b.mode !== 'double_elim' && b.mode !== 'groups' && b.mode !== null) throw new HttpError(400, 'Mode inconnu.');
    t.mode = b.mode;
  }
  if (b.settings) {
    const s = b.settings as Partial<Settings>;
    const int = (v: unknown, min: number, max: number, def: number) =>
      Number.isInteger(v) ? Math.min(max, Math.max(min, v as number)) : def;
    const bySize = (v: unknown): Record<string, number> | undefined => {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
      const out: Record<string, number> = {};
      for (const [k, q] of Object.entries(v)) {
        const size = Number(k);
        if (Number.isInteger(size) && size >= 2 && size <= 40 && Number.isInteger(q)) out[String(size)] = Math.min(size, Math.max(1, q as number));
      }
      return out;
    };
    t.settings = {
      groupSize: int(s.groupSize, 2, 16, t.settings.groupSize),
      qualifiersPerGroup: int(s.qualifiersPerGroup, 1, 8, t.settings.qualifiersPerGroup),
      qualifiersBySize: bySize(s.qualifiersBySize) ?? t.settings.qualifiersBySize,
      doubleRoundRobin: s.doubleRoundRobin ?? t.settings.doubleRoundRobin,
      thirdPlace: s.thirdPlace ?? t.settings.thirdPlace,
      avoidSameGroup: s.avoidSameGroup ?? t.settings.avoidSameGroup,
    };
  }
  if (Array.isArray(b.playerIds)) {
    const known = new Set(db.players.map((p) => p.id));
    t.playerIds = [...new Set((b.playerIds as unknown[]).filter((x): x is string => typeof x === 'string' && known.has(x)))];
  }
  if (Array.isArray(b.seedIds)) t.seedIds = (b.seedIds as unknown[]).filter((x): x is string => typeof x === 'string');
  if (b.seedIds !== undefined || b.playerIds !== undefined) {
    // Une tête de série doit être inscrite, et il n'y en a jamais plus que de poules.
    const max = t.mode ? previewDraw(t.mode, t.playerIds.length, t.settings).sizes.length : t.playerIds.length;
    t.seedIds = validSeeds(t).slice(0, Math.max(0, max));
  }
  touch(t);
  res.json(publicView(t));
});

admin.delete('/tournaments/:id', (req, res) => {
  findTournament(req.params.id);
  db.tournaments = db.tournaments.filter((t) => t.id !== req.params.id);
  save();
  broadcast('list', { at: Date.now() });
  res.json({ ok: true });
});

type Action = (t: Tournament, req: Request) => void;
const action = (route: string, fn: Action) =>
  admin.post(`/tournaments/:id/${route}`, (req, res) => {
    const t = findTournament(req.params.id as string);
    fn(t, req);
    touch(t);
    res.json(publicView(t));
  });

action('draw-groups', (t) => drawGroups(t));
action('reset-groups', (t) => resetGroups(t));
action('knockout/advance', (t) => void advanceKnockout(t));
action('knockout/undo', (t) => undoKnockoutStep(t));
action('matches/:mid/result', (t, req) => {
  const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
  const b = req.body ?? {};
  setResult(t, req.params.mid as string, { score1: n(b.score1) as number, score2: n(b.score2) as number, pens1: n(b.pens1), pens2: n(b.pens2) });
});
action('matches/:mid/clear', (t, req) => clearResult(t, req.params.mid as string));
action('matches/:mid/live', (t, req) => setLive(t, req.params.mid as string, !!req.body?.live));

// Répétition uniquement : joue au hasard tous les matchs jouables de la phase en cours.
// Les tirages (barrages, top 8) restent à lancer à la main.
if (DEMO) {
  const goals = () => [0, 0, 1, 1, 1, 2, 2, 3, 4][crypto.randomInt(9)];
  action('simulate', (t) => {
    if (t.status !== 'groups' && t.status !== 'knockout') throw new HttpError(409, 'Aucune phase en cours à simuler.');
    for (let guard = 0; guard < 1000; guard++) {
      const m = t.matches.find((x) => !x.done && !x.isBye && editBlockReason(t, x) === null);
      if (!m) break;
      const score1 = goals();
      const score2 = goals();
      const tie = score1 === score2 && m.stage !== 'rr';
      const firstWins = crypto.randomInt(2) === 0;
      setResult(t, m.id, tie ? { score1, score2, pens1: firstWins ? 5 : 4, pens2: firstWins ? 4 : 5 } : { score1, score2 });
    }
  });
}

// Affiche : image envoyée en data URL.
admin.post('/upload', async (req, res) => {
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(String(req.body?.dataUrl ?? ''));
  if (!m) throw new HttpError(400, 'Image PNG, JPG ou WebP attendue.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 8 * 1024 * 1024) throw new HttpError(413, 'Image trop lourde (8 Mo maximum).');
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const name = `${crypto.randomBytes(8).toString('hex')}.${ext}`;
  await saveUpload(name, ext === 'jpg' ? 'image/jpeg' : `image/${ext}`, buf);
  res.json({ url: `/uploads/${name}` });
});

// ------------------------------------------------------------------ organisateurs

admin.get('/users', (_req, res) => {
  res.json({ users: db.users.map(({ id, username, createdAt }) => ({ id, username, createdAt })) });
});
admin.post('/users', (req, res) => {
  try {
    const u = auth.createUser(String(req.body?.username ?? ''), String(req.body?.password ?? ''));
    res.json({ user: { id: u.id, username: u.username, createdAt: u.createdAt } });
  } catch (err) {
    throw new HttpError(400, (err as Error).message);
  }
});
admin.delete('/users/:id', (req, res) => {
  if (req.params.id === res.locals.user.id) throw new HttpError(400, 'Vous ne pouvez pas supprimer votre propre compte.');
  db.users = db.users.filter((u) => u.id !== req.params.id);
  db.sessions = db.sessions.filter((s) => s.userId !== req.params.id);
  save();
  res.json({ ok: true });
});
admin.post('/me/password', (req, res) => {
  try {
    auth.setPassword(res.locals.user, String(req.body?.password ?? ''));
  } catch (err) {
    throw new HttpError(400, (err as Error).message);
  }
  res.json({ ok: true });
});

// ------------------------------------------------------------------ fichiers statiques

app.get('/uploads/:name', async (req, res) => {
  const file = await readUpload(req.params.name);
  if (!file) return void res.status(404).end();
  res.set({ 'Content-Type': file.mime, 'Cache-Control': 'public, max-age=2592000, immutable' });
  res.send(file.data);
});
const dist = path.resolve('dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
} else {
  app.use(express.static(path.resolve('public')));
}

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Route inconnue.' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof EngineError) return void res.status(400).json({ error: err.message });
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
});

app.listen(PORT, () => {
  console.log(`L’Arène des Titans → http://localhost:${PORT}`);
});
