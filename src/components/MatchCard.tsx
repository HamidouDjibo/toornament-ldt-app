import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Match, PublicPlayer, Slot } from '../../shared/types.ts';
import { BYE } from '../../shared/types.ts';
import { isPlayer } from '../../shared/engine.ts';
import { slotName } from '../lib/format.ts';
import { Avatar, LiveBadge, PopNumber } from './ui.tsx';

export interface Reveal {
  delay: number;
  pool: string[];
}

/** Nom qui défile comme une machine à sous avant de se fixer (tirage au sort). */
function RollingName({ final, reveal }: { final: string; reveal: Reveal }) {
  const [text, setText] = useState(reveal.pool[0] ?? final);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let i = 0;
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      interval = setInterval(() => {
        i++;
        setText(reveal.pool[Math.floor(Math.random() * reveal.pool.length)] ?? final);
      }, 60);
    }, Math.max(0, reveal.delay - 900));
    const stop = setTimeout(() => {
      clearInterval(interval);
      setText(final);
      setDone(true);
    }, reveal.delay);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
      clearInterval(interval);
    };
  }, [final, reveal]);
  return <span className={`rolling ${done ? 'is-locked' : 'is-rolling'}`}>{text}</span>;
}

function Row({
  slot,
  score,
  pens,
  match,
  players,
  highlight,
  reveal,
}: {
  slot: Slot;
  score: number | null;
  pens: number | null;
  match: Match;
  players: Map<string, PublicPlayer>;
  highlight?: string | null;
  reveal?: Reveal;
}) {
  const player = isPlayer(slot) ? players.get(slot) : null;
  const won = match.done && match.winner !== null && match.winner === slot;
  const lost = match.done && match.winner !== null && match.winner !== slot;
  const cls = [
    'match__row',
    won && 'is-winner',
    lost && 'is-loser',
    !isPlayer(slot) && 'is-empty',
    slot === BYE && 'is-bye',
    highlight && slot === highlight && 'is-me',
  ]
    .filter(Boolean)
    .join(' ');
  const name = slotName(slot, players);
  return (
    <div className={cls}>
      <Avatar player={player} size={26} />
      <span className="match__name">{reveal && player ? <RollingName final={name} reveal={reveal} /> : name}</span>
      {pens !== null && <span className="match__pens">({pens})</span>}
      <span className="match__score">{match.done && !match.isBye ? <PopNumber value={score} /> : ''}</span>
    </div>
  );
}

export function MatchCard({
  match,
  players,
  highlight,
  showLabel = true,
  context,
  reveal,
  className = '',
}: {
  match: Match;
  players: Map<string, PublicPlayer>;
  highlight?: string | null;
  showLabel?: boolean;
  context?: string;
  reveal?: Reveal;
  className?: string;
}) {
  const cls = ['match', match.live && 'is-live', match.done && 'is-done', match.isBye && 'is-bye', className]
    .filter(Boolean)
    .join(' ');
  return (
    <motion.article
      className={cls}
      layout="position"
      initial={reveal ? { opacity: 0, y: 18, rotateX: -35 } : false}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={reveal ? { delay: Math.max(0, reveal.delay - 1100) / 1000, duration: 0.45, ease: [0.16, 1, 0.3, 1] } : undefined}
    >
      {(showLabel || match.live || context) && (
        <header className="match__meta">
          <span className="match__label">
            {context && <b>{context}</b>}
            {showLabel && match.label}
          </span>
          {match.live && <LiveBadge />}
          {match.done && match.pens1 !== null && <span className="match__tab">tab</span>}
        </header>
      )}
      <Row slot={match.p1} score={match.score1} pens={match.pens1} match={match} players={players} highlight={highlight} reveal={reveal} />
      <Row slot={match.p2} score={match.score2} pens={match.pens2} match={match} players={players} highlight={highlight} reveal={reveal && { ...reveal, delay: reveal.delay + 180 }} />
    </motion.article>
  );
}
