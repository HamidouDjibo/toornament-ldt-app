import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Player, PublicPlayer, Tournament } from '../../shared/types.ts';

export interface TournamentView {
  tournament: Tournament;
  players: PublicPlayer[];
}

export interface TournamentSummary extends Omit<Tournament, 'matches' | 'groups' | 'phases'> {
  playerCount: number;
  liveCount: number;
  championPseudo: string | null;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'Connexion impossible. Vérifiez le réseau puis réessayez.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Erreur ${res.status}`);
  return data as T;
}

// ------------------------------------------------------------------ flux temps réel partagé

type Listener = (event: string, data: unknown) => void;
const listeners = new Set<Listener>();
let source: EventSource | null = null;
let online = false;
const statusSubs = new Set<() => void>();

function setOnline(v: boolean) {
  if (online === v) return;
  online = v;
  statusSubs.forEach((f) => f());
}

function ensureSource() {
  if (source || typeof EventSource === 'undefined') return;
  source = new EventSource('/api/stream');
  source.onopen = () => setOnline(true);
  source.onerror = () => setOnline(false);
  for (const ev of ['tournament', 'list']) {
    source.addEventListener(ev, (e) => {
      const data = JSON.parse((e as MessageEvent).data);
      listeners.forEach((l) => l(ev, data));
    });
  }
}

export function subscribe(l: Listener): () => void {
  ensureSource();
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      ensureSource();
      statusSubs.add(cb);
      return () => statusSubs.delete(cb);
    },
    () => online,
  );
}

// ------------------------------------------------------------------ hooks

export function useTournament(id: string | undefined) {
  const [view, setView] = useState<TournamentView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!id) return;
    api<TournamentView>(`/api/tournaments/${id}`)
      .then((v) => {
        setView(v);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    setView(null);
    reload();
  }, [reload]);

  useEffect(
    () =>
      subscribe((ev, data) => {
        if (ev === 'tournament' && (data as TournamentView).tournament.id === id) setView(data as TournamentView);
      }),
    [id],
  );

  // Après une coupure réseau, on resynchronise.
  const isOnline = useOnline();
  useEffect(() => {
    if (isOnline) reload();
  }, [isOnline, reload]);

  return { view, setView, error, reload };
}

export function useTournamentList() {
  const [list, setList] = useState<TournamentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    api<{ tournaments: TournamentSummary[] }>('/api/tournaments')
      .then((r) => {
        setList(r.tournaments);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    reload();
    return subscribe((ev) => ev === 'list' && reload());
  }, [reload]);
  return { list, error, reload };
}

export function usePlayerMap(players: (PublicPlayer | Player)[] | undefined) {
  return useMemo(() => new Map((players ?? []).map((p) => [p.id, p])), [players]);
}

// ------------------------------------------------------------------ session organisateur

export interface Me {
  id: string;
  username: string;
}

let meCache: Me | null | undefined;
const meSubs = new Set<() => void>();
const setMe = (m: Me | null) => {
  meCache = m;
  meSubs.forEach((f) => f());
};

export function useMe(): { me: Me | null | undefined; setMe: (m: Me | null) => void } {
  const me = useSyncExternalStore(
    (cb) => {
      meSubs.add(cb);
      return () => meSubs.delete(cb);
    },
    () => meCache,
  );
  useEffect(() => {
    if (meCache !== undefined) return;
    api<{ user: Me | null }>('/api/auth/me')
      .then((r) => setMe(r.user))
      .catch(() => setMe(null));
  }, []);
  return { me, setMe };
}

// Mode répétition (npm run demo) : le serveur l'annonce dans /api/auth/me.
let demoFlag: Promise<boolean> | null = null;
export function useDemoMode(): boolean {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    demoFlag ??= api<{ demo?: boolean }>('/api/auth/me')
      .then((r) => !!r.demo)
      .catch(() => false);
    let alive = true;
    demoFlag.then((v) => alive && setDemo(v));
    return () => {
      alive = false;
    };
  }, []);
  return demo;
}

export async function logout() {
  await api('/api/auth/logout', { body: {} }).catch(() => null);
  setMe(null);
}
