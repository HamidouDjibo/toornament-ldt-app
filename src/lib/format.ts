import type { PublicPlayer, Slot } from '../../shared/types.ts';
import { BYE } from '../../shared/types.ts';

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', opts);
}

export function formatTime(hhmm: string) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':');
  return `${h.padStart(2, '0')}h${m ?? '00'}`;
}

export function startDate(date: string, time: string): Date | null {
  if (!date) return null;
  const d = new Date(`${date}T${time || '00:00'}:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Sépare le dernier mot du nom (affiché en grand, en or). */
export function splitTitle(name: string): [string, string] {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return ['', name];
  return [parts.slice(0, -1).join(' '), parts[parts.length - 1]];
}

const TONES = ['gold', 'blue', 'orange', 'red', 'sky', 'ember'] as const;
export type Tone = (typeof TONES)[number];

export function toneOf(id: string): Tone {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

export function initials(pseudo: string) {
  const clean = pseudo.replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function slotName(slot: Slot, players: Map<string, PublicPlayer>, pending = 'À déterminer') {
  if (slot === BYE) return 'Exempt';
  if (!slot) return pending;
  return players.get(slot)?.pseudo ?? 'Gamer retiré';
}

export function ago(ts?: number) {
  if (!ts) return '';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'à l’instant';
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  return `il y a ${h} h`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
