import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { uid } from '../shared/engine.ts';
import { db, save, type User } from './store.ts';

const COOKIE = 'arene_session';
const SESSION_DAYS = 30;

export function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verify(user: User, password: string): boolean {
  const { hash } = hashPassword(password, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'));
}

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export function createUser(username: string, password: string): User {
  const name = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(name)) throw new Error('Identifiant : 3 à 32 caractères (lettres, chiffres, . _ -).');
  if (password.length < 8) throw new Error('Mot de passe : 8 caractères minimum.');
  if (db.users.some((u) => u.username === name)) throw new Error('Cet identifiant existe déjà.');
  const user: User = { id: uid('u'), username: name, ...hashPassword(password), createdAt: Date.now() };
  db.users.push(user);
  save();
  return user;
}

export function setPassword(user: User, password: string): void {
  if (password.length < 8) throw new Error('Mot de passe : 8 caractères minimum.');
  Object.assign(user, hashPassword(password));
  db.sessions = db.sessions.filter((s) => s.userId !== user.id);
  save();
}

/** Crée le premier compte organisateur depuis ADMIN_USER / ADMIN_PASSWORD. */
export function bootstrapAdmin(): void {
  if (db.users.length) return;
  const user = process.env.ADMIN_USER;
  const pass = process.env.ADMIN_PASSWORD;
  if (!user || !pass) {
    console.warn('⚠ Aucun organisateur : définissez ADMIN_USER et ADMIN_PASSWORD (fichier .env) puis relancez.');
    return;
  }
  createUser(user, pass);
  console.log(`Compte organisateur « ${user} » créé.`);
}

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function currentUser(req: Request): User | null {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  const h = sha(token);
  const now = Date.now();
  const session = db.sessions.find((s) => s.tokenHash === h && s.expires > now);
  if (!session) return null;
  return db.users.find((u) => u.id === session.userId) ?? null;
}

// Limitation simple des tentatives de connexion par adresse IP.
const attempts = new Map<string, { count: number; until: number }>();

export function login(req: Request, res: Response): void {
  const ip = req.ip ?? 'inconnu';
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.count >= 8 && a.until > now) {
    res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
    return;
  }
  const { username, password } = req.body ?? {};
  const user = db.users.find((u) => u.username === String(username ?? '').trim().toLowerCase());
  if (!user || typeof password !== 'string' || !verify(user, password)) {
    const next = a && a.until > now ? a.count + 1 : 1;
    attempts.set(ip, { count: next, until: now + 5 * 60_000 });
    res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
    return;
  }
  attempts.delete(ip);
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions = db.sessions.filter((s) => s.expires > now);
  db.sessions.push({ tokenHash: sha(token), userId: user.id, expires: now + SESSION_DAYS * 86_400_000 });
  save();
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: SESSION_DAYS * 86_400_000,
    path: '/',
  });
  res.json({ user: { id: user.id, username: user.username } });
}

export function logout(req: Request, res: Response): void {
  const token = readCookie(req, COOKIE);
  if (token) {
    const h = sha(token);
    db.sessions = db.sessions.filter((s) => s.tokenHash !== h);
    save();
  }
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ error: 'Connexion organisateur requise.' });
    return;
  }
  res.locals.user = user;
  next();
}
