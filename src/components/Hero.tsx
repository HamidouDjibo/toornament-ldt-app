import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarDays, Clock3, MapPin, Phone, Ticket, Trophy } from 'lucide-react';
import type { PublicPlayer, Tournament } from '../../shared/types.ts';
import { qualifiersForGroup } from '../../shared/engine.ts';
import { formatDate, formatTime, splitTitle, startDate } from '../lib/format.ts';
import { Avatar } from './ui.tsx';

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function Countdown({ target }: { target: Date }) {
  const now = useNow();
  const diff = target.getTime() - now;
  if (diff <= 0) return null;
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  const parts: [number, string][] = [
    ...(d > 0 ? ([[d, d > 1 ? 'jours' : 'jour']] as [number, string][]) : []),
    [h, 'h'],
    [m, 'min'],
    [s, 's'],
  ];
  return (
    <div className="countdown" aria-label="Compte à rebours avant le coup d’envoi">
      <span className="countdown__label">Coup d’envoi dans</span>
      <div className="countdown__units">
        {parts.map(([v, u]) => (
          <span key={u} className="countdown__unit">
            <b>{String(v).padStart(2, '0')}</b>
            <small>{u}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

export function Hero({ t, compact }: { t: Tournament; compact: boolean }) {
  const [top, big] = splitTitle(t.name);
  const start = startDate(t.date, t.time);
  return (
    <section className={`hero ${compact ? 'hero--compact' : ''}`}>
      <div className="hero__glow hero__glow--l" aria-hidden />
      <div className="hero__glow hero__glow--r" aria-hidden />
      <div className="container hero__inner">
        <div className="hero__copy">
          <motion.p className="ribbon ribbon--white" initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
            <span className="slashes slashes--dark" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            {t.subtitle || 'Tournoi eFootball PS5'}
          </motion.p>
          <h1 className="hero__title">
            {top && (
              <motion.span className="hero__title-top" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}>
                {top}
              </motion.span>
            )}
            <motion.span
              className="hero__title-big"
              initial={{ scale: 1.25, opacity: 0, filter: 'blur(10px)' }}
              animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
              transition={{ delay: 0.18, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            >
              {big}
            </motion.span>
          </h1>
          {t.slogan && (
            <motion.p className="ribbon ribbon--red" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.4, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
              {t.slogan}
            </motion.p>
          )}

          {!compact && (
            <>
              <ul className="facts">
                {t.date && (
                  <li>
                    <CalendarDays aria-hidden />
                    <span>{formatDate(t.date)}</span>
                  </li>
                )}
                {t.time && (
                  <li>
                    <Clock3 aria-hidden />
                    <span>{formatTime(t.time)}</span>
                  </li>
                )}
                {t.venue && (
                  <li>
                    <MapPin aria-hidden />
                    <span>{t.venue}</span>
                  </li>
                )}
              </ul>
              <div className="hero__deal">
                {t.prize && (
                  <div className="prize">
                    <Trophy aria-hidden />
                    <div>
                      <b>{t.prize}</b>
                      <small>Cash prize</small>
                    </div>
                  </div>
                )}
                {t.entryFee && (
                  <div className="fee">
                    <Ticket aria-hidden />
                    <span>
                      Inscription : <b>{t.entryFee}</b>
                    </span>
                  </div>
                )}
              </div>
              {start && t.status === 'draft' && <Countdown target={start} />}
              {t.contacts && (
                <p className="contacts">
                  <Phone size={16} aria-hidden />
                  {t.contacts.split(/\s*[·,\-–]\s*/).filter(Boolean).map((c) => (
                    <a key={c} href={`tel:${c.replace(/\s/g, '')}`}>
                      {c}
                    </a>
                  ))}
                </p>
              )}
            </>
          )}
        </div>
        {t.poster && !compact && (
          <motion.a
            href={t.poster}
            target="_blank"
            rel="noreferrer"
            className="poster"
            initial={{ rotate: 6, y: 40, opacity: 0 }}
            animate={{ rotate: 2.5, y: 0, opacity: 1 }}
            whileHover={{ rotate: 0, scale: 1.02 }}
            transition={{ type: 'spring', stiffness: 120, damping: 18, delay: 0.2 }}
            aria-label="Voir l’affiche officielle en grand"
          >
            <img src={t.poster} alt={`Affiche officielle : ${t.name}`} width={1024} height={1280} />
          </motion.a>
        )}
      </div>
    </section>
  );
}

export function PhaseTracker({ t }: { t: Tournament }) {
  const ko = t.matches.filter((m) => m.stage === 'ko');
  const steps: { key: string; label: string; state: 'done' | 'now' | 'next' }[] = [];
  const groupsDone = t.status === 'knockout' || t.status === 'finished';
  steps.push({ key: 'g', label: 'Poules', state: t.status === 'groups' ? 'now' : groupsDone ? 'done' : 'next' });
  // Pendant les poules, on annonce déjà le barrage s'il y aura plus de 8 qualifiés.
  const expectedQualifiers = t.groups.reduce((n, g) => n + qualifiersForGroup(t.mode ?? 'groups', g.playerIds.length, t.settings), 0);
  const hasPlayin = t.phases.some((p) => p.kind === 'playin') || (t.status === 'groups' && expectedQualifiers > 8);
  if (hasPlayin) {
    const bracketDrawn = t.phases.some((p) => p.kind === 'bracket');
    steps.push({ key: 'b', label: 'Barrages', state: bracketDrawn ? 'done' : t.status === 'knockout' ? 'now' : 'next' });
  }
  const rounds = [...new Set(ko.map((m) => m.round))].sort((a, b) => a - b);
  const names = (count: number) => (count === 1 ? 'Finale' : count === 2 ? 'Demies' : count === 4 ? 'Quarts' : count === 8 ? 'Huitièmes' : 'Tour');
  if (rounds.length) {
    for (const r of rounds) {
      const ms = ko.filter((m) => m.round === r);
      const done = ms.every((m) => m.done);
      const started = ms.some((m) => m.done || m.live || (isReady(m.p1) && isReady(m.p2)));
      steps.push({ key: `k${r}`, label: names(ms.length), state: done ? 'done' : started ? 'now' : 'next' });
    }
  } else {
    for (const l of ['Quarts', 'Demies', 'Finale']) steps.push({ key: l, label: l, state: 'next' });
  }
  // Une seule étape « en cours » : la première non terminée.
  let seenNow = false;
  for (const s of steps) {
    if (s.state === 'now') {
      if (seenNow) s.state = 'next';
      seenNow = true;
    }
  }
  return (
    <ol className="tracker" aria-label="Avancement du tournoi">
      {steps.map((s) => (
        <li key={s.key} className={`tracker__step is-${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}>
          <span>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

const isReady = (s: string | null) => !!s;

export function ChampionHero({ t, players }: { t: Tournament; players: Map<string, PublicPlayer> }) {
  const champ = t.championId ? players.get(t.championId) : null;
  const final = t.matches.find((m) => m.stage === 'ko' && Math.max(...t.matches.filter((x) => x.stage === 'ko').map((x) => x.round)) === m.round);
  const runnerUp = final?.loser ? players.get(final.loser) : null;
  useEffect(() => {
    if (!champ || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let cancelled = false;
    import('canvas-confetti').then(({ default: confetti }) => {
      if (cancelled) return;
      const colors = ['#ffc31f', '#ff6a13', '#e5202e', '#ffffff', '#2f6bff'];
      const end = Date.now() + 2200;
      const frame = () => {
        confetti({ particleCount: 4, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors });
        confetti({ particleCount: 4, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors });
        if (Date.now() < end && !cancelled) requestAnimationFrame(frame);
      };
      frame();
    });
    return () => {
      cancelled = true;
    };
  }, [champ]);
  if (!champ) return null;
  return (
    <motion.section className="champion" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
      <div className="champion__rays" aria-hidden />
      <motion.div className="champion__crown" initial={{ y: -40, rotate: -20, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 200, damping: 12 }}>
        <svg viewBox="0 0 64 44" aria-hidden>
          <path d="M4 40 L8 10 L22 24 L32 4 L42 24 L56 10 L60 40 Z" />
        </svg>
      </motion.div>
      <p className="champion__kicker">Champion de {t.name}</p>
      <div className="champion__who">
        <Avatar player={champ} size={72} />
        <strong>{champ.pseudo}</strong>
      </div>
      {final && final.score1 !== null && (
        <p className="champion__final">
          Finale : {players.get(final.p1 as string)?.pseudo} {final.score1} – {final.score2} {players.get(final.p2 as string)?.pseudo}
          {final.pens1 !== null && ` (${final.pens1}–${final.pens2} tab)`}
        </p>
      )}
      {runnerUp && <p className="muted">Finaliste : {runnerUp.pseudo}</p>}
    </motion.section>
  );
}
