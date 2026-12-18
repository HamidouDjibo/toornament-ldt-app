// Stockage. Deux modes :
//  - DATABASE_URL défini (Render gratuit) : tout l'état est un document JSON dans Postgres,
//    les affiches dans une table à part. Rien ne se perd quand le serveur redémarre.
//  - sinon : un fichier JSON écrit de façon atomique (dossier DATA_DIR, « data » par défaut).
import fs from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import type { Player, Tournament } from '../shared/types.ts';

export interface User {
  id: string;
  username: string;
  salt: string;
  hash: string;
  createdAt: number;
}

export interface Session {
  tokenHash: string;
  userId: string;
  expires: number;
}

export interface Db {
  players: Player[];
  tournaments: Tournament[];
  users: User[];
  sessions: Session[];
}

const empty = (): Db => ({ players: [], tournaments: [], users: [], sessions: [] });

const DATABASE_URL = process.env.DATABASE_URL;
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'data');
const FILE = path.join(DATA_DIR, process.env.DATA_FILE ?? 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

let pool: Pool | null = null;

async function loadPostgres(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const external = /sslmode=require|\.render\.com/.test(url);
  pool = new pg.Pool({ connectionString: url, max: 4, ssl: external ? { rejectUnauthorized: false } : undefined });
  await pool.query('create table if not exists app_state (id int primary key, data jsonb not null, updated_at timestamptz not null default now())');
  await pool.query('create table if not exists uploads (name text primary key, mime text not null, data bytea not null)');
  const r = await pool.query<{ data: Partial<Db> }>('select data from app_state where id = 1');
  console.log('Données : base Postgres');
  return { ...empty(), ...(r.rows[0]?.data ?? {}) };
}

function loadFile(): Db {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  console.log(`Données : ${FILE}`);
  if (!fs.existsSync(FILE)) return empty();
  try {
    return { ...empty(), ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  } catch (err) {
    const backup = `${FILE}.corrompu-${Date.now()}`;
    fs.copyFileSync(FILE, backup);
    console.error(`Fichier de données illisible, copie conservée dans ${backup}`, err);
    return empty();
  }
}

export const db: Db = DATABASE_URL ? await loadPostgres(DATABASE_URL) : loadFile();

// ------------------------------------------------------------------ écriture

let timer: NodeJS.Timeout | null = null;
let writing: Promise<void> = Promise.resolve();

/** Écriture regroupée : plusieurs mutations rapprochées → une seule écriture. */
export function save(): void {
  if (timer) return;
  timer = setTimeout(() => void flush(), 50);
}

export function flush(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  const json = JSON.stringify(db);
  if (pool) {
    const p = pool;
    // Écritures en file : la dernière gagne toujours.
    writing = writing
      .then(() =>
        p.query(
          'insert into app_state (id, data, updated_at) values (1, $1::jsonb, now()) on conflict (id) do update set data = excluded.data, updated_at = now()',
          [json],
        ),
      )
      .then(() => undefined)
      .catch((err) => console.error('Échec de sauvegarde Postgres', err));
    return writing;
  }
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, json);
  fs.renameSync(tmp, FILE);
  return Promise.resolve();
}

// ------------------------------------------------------------------ affiches

export async function saveUpload(name: string, mime: string, data: Buffer): Promise<void> {
  if (pool) {
    await pool.query('insert into uploads (name, mime, data) values ($1, $2, $3) on conflict (name) do nothing', [name, mime, data]);
    return;
  }
  fs.writeFileSync(path.join(UPLOAD_DIR, name), data);
}

export async function readUpload(name: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^[a-f0-9]{16}\.(png|jpg|webp)$/.test(name)) return null;
  if (pool) {
    const r = await pool.query<{ mime: string; data: Buffer }>('select mime, data from uploads where name = $1', [name]);
    return r.rows[0] ?? null;
  }
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) return null;
  const ext = name.split('.').pop();
  return { mime: ext === 'jpg' ? 'image/jpeg' : `image/${ext}`, data: fs.readFileSync(file) };
}

// ------------------------------------------------------------------ arrêt propre

async function shutdown() {
  await flush();
  await pool?.end().catch(() => null);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
