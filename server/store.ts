// Stockage : un fichier JSON écrit de façon atomique. Suffisant pour un événement
// (quelques dizaines de joueurs) et sans base de données à installer.
import fs from 'node:fs';
import path from 'node:path';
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

const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'data');
const FILE = path.join(DATA_DIR, process.env.DATA_FILE ?? 'db.json');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function load(): Db {
  const empty: Db = { players: [], tournaments: [], users: [], sessions: [] };
  if (!fs.existsSync(FILE)) return empty;
  try {
    return { ...empty, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  } catch (err) {
    const backup = `${FILE}.corrompu-${Date.now()}`;
    fs.copyFileSync(FILE, backup);
    console.error(`Fichier de données illisible, copie conservée dans ${backup}`, err);
    return empty;
  }
}

export const db: Db = load();

let timer: NodeJS.Timeout | null = null;

export function save(): void {
  // Écriture regroupée : plusieurs mutations rapprochées → une seule écriture.
  if (timer) return;
  timer = setTimeout(flush, 50);
}

export function flush(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}

process.on('SIGINT', () => {
  flush();
  process.exit(0);
});
process.on('SIGTERM', () => {
  flush();
  process.exit(0);
});

console.log(`Données : ${FILE}`);
