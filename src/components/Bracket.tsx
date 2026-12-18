import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Crown, Dices, RotateCcw, Shuffle } from 'lucide-react';
import type { Match, PublicPlayer, Tournament } from '../../shared/types.ts';
import { allQualifiers, groupOf, groupQualifiers, isPlayer } from '../../shared/engine.ts';
import { MatchCard, type Reveal } from './MatchCard.tsx';
import { Avatar, Empty, SectionTitle } from './ui.tsx';
import { EdoCallout, EdoTeaser, edoPending, type EdoData } from './EdoTensei.tsx';

const SEEN_KEY = 'arene:draw-seen';

/** Un tirage récent jamais vu sur cet appareil se joue en animation. */
function useDrawReveal(drawAt: number | undefined, paused = false) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!drawAt) return;
    const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as number[];
    if (seen.includes(drawAt)) return;
    if (Date.now() - drawAt < 30 * 60_000) setPlaying(true);
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen.slice(-20), drawAt]));
  }, [drawAt]);
  useEffect(() => {
    if (!playing || paused) return;
    const t = setTimeout(() => setPlaying(false), 6000);
    return () => clearTimeout(t);
  }, [playing, paused]);
  const replay = () => {
    setPlaying(false);
    setTimeout(() => setPlaying(true), 30);
  };
  // Pendant l'Edo Tensei, le tirage du tableau attend la fin de la scène.
  return { playing: playing && !paused, replay };
}

function KnockoutTree({
  matches,
  players,
  highlight,
  reveal,
  champion,
}: {
  matches: Match[];
  players: Map<string, PublicPlayer>;
  highlight?: string | null;
  reveal: ((m: Match, slotIndex: number) => Reveal | undefined) | null;
  champion: string | null;
}) {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const championPlayer = champion ? players.get(champion) : null;
  return (
    <div className="tree-scroll">
      <div className="tree" style={{ ['--rounds' as string]: rounds.length }}>
        {rounds.map((r) => {
          const ms = matches.filter((m) => m.round === r).sort((a, b) => a.order - b.order);
          const title = ms.length === 1 ? 'Finale' : ms.length === 2 ? 'Demi-finales' : ms.length === 4 ? 'Quarts' : ms.length === 8 ? 'Huitièmes' : `Tour ${r}`;
          return (
            <div key={r} className={`tree__col ${ms.length === 1 ? 'is-final' : ''}`}>
              <p className="tree__title">{title}</p>
              <div className="tree__matches">
                {ms.map((m, i) => (
                  <div key={m.id} className="tree__cell">
                    {m.isBye ? (
                      <div className="tree__bye">
                        <Avatar player={isPlayer(m.winner) ? players.get(m.winner) : null} size={22} />
                        <span>{isPlayer(m.winner) ? players.get(m.winner)?.pseudo : '—'}</span>
                        <small>qualifié d’office</small>
                      </div>
                    ) : (
                      <MatchCard match={m} players={players} highlight={highlight} showLabel={false} reveal={reveal?.(m, i)} />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        <div className="tree__col tree__col--champ">
          <p className="tree__title">Champion</p>
          <div className="tree__matches">
            <div className={`champ-slot ${championPlayer ? 'is-crowned' : ''}`}>
              <Crown size={28} aria-hidden />
              {championPlayer ? (
                <>
                  <Avatar player={championPlayer} size={44} />
                  <strong>{championPlayer.pseudo}</strong>
                </>
              ) : (
                <span>Une seule couronne</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function KnockoutView({
  t,
  players,
  highlight,
  edo,
  edoOpen = false,
  onEdo,
}: {
  t: Tournament;
  players: Map<string, PublicPlayer>;
  highlight?: string | null;
  edo?: EdoData | null;
  edoOpen?: boolean;
  onEdo?: () => void;
}) {
  const bracketPhase = t.phases.find((p) => p.kind === 'bracket');
  const playinPhases = t.phases.map((p, i) => ({ p, round: i + 1 })).filter((x) => x.p.kind === 'playin');
  const ko = t.matches.filter((m) => m.stage === 'ko');
  const third = t.matches.find((m) => m.stage === 'third');
  const lastPhase = t.phases[t.phases.length - 1];
  const { playing, replay } = useDrawReveal(lastPhase?.drawAt, edoOpen);
  const pending = edoPending(t);

  const pool = useMemo(() => (lastPhase?.entrants ?? []).map((id) => players.get(id)?.pseudo ?? '').filter(Boolean), [lastPhase, players]);

  const revealFor = (stage: 'ko' | 'playin', round: number) =>
    playing && lastPhase && ((stage === 'ko' && lastPhase.kind === 'bracket') || (stage === 'playin' && lastPhase.kind === 'playin' && round === t.phases.length))
      ? (m: Match, i: number): Reveal | undefined => (m.round === 1 || stage === 'playin' ? { delay: 1200 + i * 520, pool } : undefined)
      : null;

  if (!t.phases.length) {
    const qualifiers = t.groups.flatMap((g) => groupQualifiers(t, g).map((q, i) => ({ q, g, i })));
    const known = allQualifiers(t).length;
    return (
      <div className="stack">
        <Empty icon={<Dices size={36} />} title="Tirage de la phase finale à venir">
          <p>
            Les qualifiés seront croisés au hasard.
            {qualifiers.length > 8 && ' Au-delà de 8, un barrage désigne le top 8, complété au besoin par l’Edo Tensei.'}
          </p>
        </Empty>
        {qualifiers.length > 0 && (
          <section>
            <SectionTitle>
              Qualifiés · {known}/{qualifiers.length}
            </SectionTitle>
            <ul className="qual-grid">
              {qualifiers.map(({ q, g, i }) => {
                const p = isPlayer(q) ? players.get(q) : null;
                return (
                  <li key={`${g.id}-${i}`} className={p ? 'is-set' : ''}>
                    <span className="qual-grid__group">
                      {g.name}
                      {i + 1}
                    </span>
                    <Avatar player={p} size={24} />
                    <span>{p?.pseudo ?? 'à venir'}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="stack">
      {pending && <EdoTeaser {...pending} />}
      <AnimatePresence>
        {playing && (
          <motion.div
            className="draw-banner"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            role="status"
          >
            <Shuffle size={20} aria-hidden />
            <span>Tirage au sort en cours…</span>
          </motion.div>
        )}
      </AnimatePresence>

      {bracketPhase && (
        <section>
          <SectionTitle
            action={
              <button type="button" className="btn btn--ghost btn--sm" onClick={replay}>
                <RotateCcw size={14} aria-hidden /> Revoir le tirage
              </button>
            }
          >
            {bracketPhase.size === 8 ? 'Top 8' : 'Tableau final'}
          </SectionTitle>
          {edo && <EdoCallout data={edo} players={players} onReplay={onEdo} />}
          <KnockoutTree matches={ko} players={players} highlight={highlight} reveal={revealFor('ko', 0)} champion={t.championId} />
          {third && (
            <div className="third">
              <MatchCard match={third} players={players} highlight={highlight} />
            </div>
          )}
        </section>
      )}

      {playinPhases
        .slice()
        .reverse()
        .map(({ p, round }) => {
          const ms = t.matches.filter((m) => m.stage === 'playin' && m.round === round);
          const reveal = revealFor('playin', round);
          return (
            <section key={round}>
              <SectionTitle>{playinPhases.length > 1 ? `Barrage · tour ${round}` : 'Barrage'}</SectionTitle>
              <p className="muted small">
                {ms.length} match{ms.length > 1 ? 's' : ''} à élimination directe. Les vainqueurs filent au tour suivant
                {lastPhase.kind === 'playin' && round === t.phases.length && ms.length + p.byes.length < 8
                  ? ` ; l’Edo Tensei ramènera ensuite ${pending?.places ?? 8 - ms.length - p.byes.length} perdant${(pending?.places ?? 0) > 1 ? 's' : ''} pour compléter le top 8.`
                  : '.'}
              </p>
              {p.byes.length > 0 && (
                <p className="lucky-note">
                  Exempté{p.byes.length > 1 ? 's' : ''} : {p.byes.map((id) => players.get(id)?.pseudo).join(', ')}
                </p>
              )}
              <div className="match-grid">
                {ms.map((m, i) => {
                  const g1 = isPlayer(m.p1) ? groupOf(t, m.p1)?.name : '';
                  const g2 = isPlayer(m.p2) ? groupOf(t, m.p2)?.name : '';
                  return (
                    <MatchCard
                      key={m.id}
                      match={m}
                      players={players}
                      highlight={highlight}
                      context={round === 1 && g1 && g2 ? `${g1} × ${g2} · ` : undefined}
                      reveal={reveal?.(m, i)}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
    </div>
  );
}
