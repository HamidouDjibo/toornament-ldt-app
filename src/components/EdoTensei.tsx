import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GitBranch, RotateCcw, X } from 'lucide-react';
import type { PublicPlayer, Tournament } from '../../shared/types.ts';
import { isPlayer } from '../../shared/engine.ts';
import { Avatar } from './ui.tsx';

/*
 * Edo Tensei : quand le barrage laisse moins de 8 vainqueurs, des perdants
 * tirés au sort « reviennent d'entre les morts » pour compléter le top 8.
 * Le tirage est fait par le serveur ; ici on le met en scène.
 */

const TOP = 8;
const SEEN_KEY = 'arene:edo-seen';

export interface EdoData {
  drawAt: number;
  /** Perdants du dernier barrage : les cercueils. */
  fallen: string[];
  /** Ramenés à la vie, dans l'ordre de l'invocation. */
  chosen: string[];
  /** Places déjà prises dans le top 8 (vainqueurs et exemptés du barrage). */
  standing: number;
}

export function edoData(t: Tournament): EdoData | null {
  const idx = t.phases.findIndex((p) => p.kind === 'bracket');
  if (idx < 1) return null;
  const phase = t.phases[idx];
  if (!phase.luckyLosers.length) return null;
  const losers = t.matches
    .filter((m) => m.stage === 'playin' && m.round === idx && !m.isBye && isPlayer(m.loser))
    .sort((a, b) => a.order - b.order)
    .map((m) => m.loser as string);
  const fallen = [...new Set([...losers, ...phase.luckyLosers])];
  return { drawAt: phase.drawAt, fallen, chosen: phase.luckyLosers, standing: phase.entrants.length - phase.luckyLosers.length };
}

/** Barrage en cours qui finira par un Edo Tensei : combien de places, parmi combien de matchs. */
export function edoPending(t: Tournament): { places: number; matches: number } | null {
  const last = t.phases[t.phases.length - 1];
  if (t.status !== 'knockout' || !last || last.kind !== 'playin') return null;
  const ms = t.matches.filter((m) => m.stage === 'playin' && m.round === t.phases.length);
  const winners = ms.length + last.byes.length;
  if (winners >= TOP) return null;
  return { places: Math.min(TOP - winners, ms.length), matches: ms.length };
}

/** Joue l'Edo Tensei une fois par appareil quand il vient d'avoir lieu, et permet de le revoir. */
export function useEdoTensei(t: Tournament | undefined) {
  const data = useMemo(() => (t ? edoData(t) : null), [t]);
  const [open, setOpen] = useState(false);
  const [run, setRun] = useState(0);
  const drawAt = data?.drawAt;
  useEffect(() => {
    if (!drawAt) {
      setOpen(false);
      return;
    }
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as number[];
    if (seen.includes(drawAt)) return;
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen.slice(-20), drawAt]));
    if (Date.now() - drawAt < 30 * 60_000) {
      setRun((r) => r + 1);
      setOpen(true);
    }
  }, [drawAt]);
  return {
    data,
    open: open && !!data,
    run,
    play: () => {
      setRun((r) => r + 1);
      setOpen(true);
    },
    close: () => setOpen(false),
  };
}

type Stage = 'intro' | 'count' | 'summon' | 'done';

/** Saut de la lueur d'un cercueil à l'autre, qui ralentit avant de se poser sur l'élu. */
function hopPath(candidates: number[], target: number, length: number): number[] {
  if (candidates.length < 2) return [target, target, target];
  const path: number[] = [];
  let prev = -1;
  for (let i = 0; i < length - 1; i++) {
    const options = candidates.filter((c) => c !== prev && (i < length - 2 || c !== target));
    prev = options[Math.floor(Math.random() * options.length)];
    path.push(prev);
  }
  path.push(target);
  return path;
}

export function EdoTenseiOverlay({
  data,
  players,
  onClose,
  onSeeBracket,
}: {
  data: EdoData;
  players: Map<string, PublicPlayer>;
  onClose: () => void;
  onSeeBracket?: () => void;
}) {
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<Stage>(reduce ? 'done' : 'intro');
  const [revived, setRevived] = useState(reduce ? data.chosen.length : 0);
  const [cursor, setCursor] = useState(-1);
  const closeRef = useRef<HTMLButtonElement>(null);
  const skipped = useRef(false);
  const places = data.chosen.length;
  const name = (id: string) => players.get(id)?.pseudo ?? 'Gamer';

  useEffect(() => {
    if (reduce) return;
    let alive = true;
    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<boolean>((res) => timers.push(window.setTimeout(() => res(alive && !skipped.current), ms)));
    (async () => {
      if (!(await wait(2700))) return;
      setStage('count');
      if (!(await wait(2900))) return;
      setStage('summon');
      if (!(await wait(900))) return;
      for (let k = 0; k < data.chosen.length; k++) {
        const target = data.fallen.indexOf(data.chosen[k]);
        const taken = new Set(data.chosen.slice(0, k));
        const candidates = data.fallen.map((id, i) => (taken.has(id) ? -1 : i)).filter((i) => i >= 0);
        const path = hopPath(candidates, target, k === 0 ? 17 : 12);
        for (let h = 0; h < path.length; h++) {
          setCursor(path[h]);
          const p = h / Math.max(1, path.length - 1);
          if (!(await wait(70 + 430 * p ** 2.4))) return;
        }
        setCursor(-1);
        setRevived(k + 1);
        if (!(await wait(1600))) return;
      }
      setStage('done');
    })();
    return () => {
      alive = false;
      timers.forEach((id) => clearTimeout(id));
    };
  }, [data, reduce]);

  useEffect(() => {
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const skip = () => {
    skipped.current = true;
    setCursor(-1);
    setRevived(places);
    setStage('done');
  };

  const risen = new Set(data.chosen.slice(0, revived));
  const announce =
    stage === 'done'
      ? `Edo Tensei terminé. Ramené${places > 1 ? 's' : ''} : ${data.chosen.map(name).join(', ')}.`
      : revived > 0
        ? `${name(data.chosen[revived - 1])} revient d’entre les morts.`
        : '';

  return (
    <motion.div
      className={`edo is-${stage}`}
      role="dialog"
      aria-modal="true"
      aria-label="Edo Tensei : le repêchage du top 8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35 } }}
    >
      <Seal />
      <div className="edo__top">
        <span className="edo__mark" lang="ja">
          穢土転生
        </span>
        <button ref={closeRef} type="button" className="edo__skip" onClick={stage === 'done' ? onClose : skip}>
          {stage === 'done' ? (
            <>
              <X size={16} aria-hidden /> Fermer
            </>
          ) : (
            'Passer'
          )}
        </button>
      </div>

      <div className="edo__stage">
        <AnimatePresence mode="popLayout">
          {stage === 'intro' ? (
            <motion.div key="intro" className="edo__intro" exit={{ opacity: 0, scale: 0.9, filter: 'blur(8px)', transition: { duration: 0.45 } }}>
              <motion.span
                className="edo__kanji"
                lang="ja"
                aria-hidden
                initial={{ opacity: 0, y: 30, filter: 'blur(14px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
              >
                穢土転生
              </motion.span>
              <motion.h2
                className="edo__title"
                initial={{ opacity: 0, scale: 1.8, filter: 'blur(10px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                transition={{ delay: 0.75, duration: 0.5, ease: [0.2, 1.4, 0.4, 1] }}
              >
                Edo Tensei
              </motion.h2>
              <motion.p className="edo__tag" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.35, duration: 0.5 }}>
                Le barrage a fait des victimes. Certaines vont revenir.
              </motion.p>
            </motion.div>
          ) : (
            <motion.div key="head" className="edo__head" initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <h2 className="edo__title edo__title--sm">Edo Tensei</h2>
              <p className="edo__sub">
                {stage === 'count' && 'Places libres dans le top 8'}
                {stage === 'summon' && (revived < places ? `Invocation ${Math.min(revived + 1, places)} / ${places}` : 'Le top 8 est complet')}
                {stage === 'done' && 'Le top 8 est complet'}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {stage !== 'intro' && (
          <motion.ol className="edo__slots" aria-label="Le top 8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>
            {Array.from({ length: TOP }, (_, i) => {
              const k = i - data.standing;
              const who = k >= 0 && k < revived ? players.get(data.chosen[k]) : undefined;
              const state = i < data.standing ? 'is-taken' : who ? 'is-risen' : 'is-open';
              return (
                <motion.li
                  key={i}
                  className={`edo-slot ${state}`}
                  initial={{ opacity: 0, y: 14, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.2 + i * 0.07, type: 'spring', stiffness: 380, damping: 22 }}
                >
                  {state === 'is-taken' && <span aria-label="Qualifié">✓</span>}
                  {state === 'is-open' && <span aria-label="Place libre">?</span>}
                  {who && <Avatar player={who} size={28} />}
                </motion.li>
              );
            })}
          </motion.ol>
        )}

        {stage === 'count' && (
          <motion.div className="edo__count" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.strong
              key={places}
              initial={{ scale: 3.2, opacity: 0, filter: 'blur(10px)' }}
              animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
              transition={{ delay: 1, type: 'spring', stiffness: 260, damping: 14 }}
            >
              {places}
            </motion.strong>
            <motion.span initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.4 }}>
              place{places > 1 ? 's' : ''} à ressusciter parmi {data.fallen.length} tombé{data.fallen.length > 1 ? 's' : ''} du barrage
            </motion.span>
          </motion.div>
        )}

        {(stage === 'summon' || stage === 'done') && (
          <motion.ul
            className="edo__coffins"
            style={{ ['--cols' as string]: data.fallen.length <= 4 ? data.fallen.length : data.fallen.length <= 6 ? 3 : 4 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {data.fallen.map((id, i) => {
              const up = risen.has(id);
              const state = up ? 'is-risen' : cursor === i ? 'is-target' : stage === 'done' ? 'is-rest' : '';
              return (
                <motion.li
                  key={id}
                  className={`coffin ${state}`}
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="coffin__box">
                    <div className="coffin__inner">
                      <Avatar player={players.get(id)} size={40} />
                    </div>
                    <motion.div
                      className="coffin__lid"
                      animate={up ? { y: '-115%', rotate: -9, opacity: 0 } : { y: 0, rotate: 0, opacity: 1 }}
                      transition={{ duration: 0.7, ease: [0.5, 0, 0.2, 1] }}
                    >
                      <span className="coffin__talisman" lang="ja" aria-hidden>
                        封
                      </span>
                    </motion.div>
                    {up && <span className="coffin__burst" aria-hidden />}
                  </div>
                  <span className="coffin__name">{name(id)}</span>
                  <span className="coffin__tag">{up ? 'Ressuscité' : stage === 'done' ? 'Reste au tombeau' : ' '}</span>
                </motion.li>
              );
            })}
          </motion.ul>
        )}

        {stage === 'done' && (
          <motion.div className="edo__end" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
            <p>
              <b>{data.chosen.map(name).join(' · ')}</b> {places > 1 ? 'reviennent' : 'revient'} d’entre les morts et {places > 1 ? 'rejoignent' : 'rejoint'} le top 8.
            </p>
            <div className="row-gap">
              {onSeeBracket && (
                <button type="button" className="btn btn--gold" onClick={onSeeBracket}>
                  <GitBranch size={16} aria-hidden /> Voir le tableau
                </button>
              )}
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Fermer
              </button>
            </div>
          </motion.div>
        )}
      </div>
      {!reduce && revived > 0 && (
        <motion.span key={`flash-${revived}`} className="edo__flash" aria-hidden initial={{ opacity: 0.55 }} animate={{ opacity: 0 }} transition={{ duration: 0.7 }} />
      )}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </motion.div>
  );
}

/** Sceau d'invocation qui tourne en fond (dessin original, cercles et runes géométriques). */
function Seal() {
  const ticks = Array.from({ length: 48 }, (_, i) => i * 7.5);
  return (
    <svg className="edo__seal" viewBox="-100 -100 200 200" aria-hidden>
      <g className="edo__seal-spin">
        <circle r="96" />
        <circle r="88" strokeDasharray="2 5" />
        {ticks.map((a) => (
          <line key={a} x1="0" y1="-88" x2="0" y2={a % 30 === 0 ? -76 : -82} transform={`rotate(${a})`} />
        ))}
        <rect x="-52" y="-52" width="104" height="104" />
        <rect x="-52" y="-52" width="104" height="104" transform="rotate(45)" />
      </g>
      <g className="edo__seal-spin edo__seal-spin--rev">
        <circle r="40" />
        <circle r="30" strokeDasharray="10 4" />
        <path d="M0 -40 L34.6 20 L-34.6 20 Z" />
        <path d="M0 40 L34.6 -20 L-34.6 -20 Z" />
      </g>
    </svg>
  );
}

/** Encart de la phase finale : rappelle qui a été ramené, avec de quoi revoir la scène. */
export function EdoCallout({ data, players, onReplay }: { data: EdoData; players: Map<string, PublicPlayer>; onReplay?: () => void }) {
  return (
    <div className="edo-card">
      <span className="edo-card__kanji" lang="ja" aria-hidden>
        穢土転生
      </span>
      <div className="edo-card__body">
        <p className="edo-card__title">Edo Tensei</p>
        <p className="edo-card__text">
          {data.chosen.length > 1 ? 'Ramenés' : 'Ramené'} d’entre les tombés du barrage :{' '}
          {data.chosen.map((id) => (
            <b key={id}>{players.get(id)?.pseudo ?? 'Gamer'}</b>
          ))}
        </p>
      </div>
      {onReplay && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={onReplay}>
          <RotateCcw size={14} aria-hidden /> Revoir l’Edo Tensei
        </button>
      )}
    </div>
  );
}

/** Teaser pendant le barrage : l'Edo Tensei approche. */
export function EdoTeaser({ places, matches }: { places: number; matches: number }) {
  return (
    <div className="edo-card edo-card--teaser">
      <span className="edo-card__kanji" lang="ja" aria-hidden>
        穢土転生
      </span>
      <div className="edo-card__body">
        <p className="edo-card__title">Edo Tensei à venir</p>
        <p className="edo-card__text">
          Le barrage ne remplira pas tout le top 8. À la fin des {matches} matchs, l’Edo Tensei ramènera{' '}
          <b>
            {places} perdant{places > 1 ? 's' : ''}
          </b>{' '}
          tiré{places > 1 ? 's' : ''} au sort. Perdre n’est pas forcément la fin.
        </p>
      </div>
    </div>
  );
}
