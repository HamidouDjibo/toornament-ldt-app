import { motion } from 'motion/react';
import { Crown, Star } from 'lucide-react';
import type { Group, Match, PublicPlayer, Tournament } from '../../shared/types.ts';
import {
  groupComplete,
  groupMatches,
  groupQualifiers,
  isPlayer,
  qualifiersForGroup,
  standings,
} from '../../shared/engine.ts';
import { MatchCard } from './MatchCard.tsx';
import { Avatar, Badge, LiveBadge } from './ui.tsx';

export function Standings({
  t,
  group,
  players,
  highlight,
}: {
  t: Tournament;
  group: Group;
  players: Map<string, PublicPlayer>;
  highlight?: string | null;
}) {
  const rows = standings(t, group);
  const q = qualifiersForGroup('groups', group.playerIds.length, t.settings);
  const complete = groupComplete(t, group.id);
  return (
    <table className="standings">
      <thead>
        <tr>
          <th className="c-pos" scope="col">
            #
          </th>
          <th className="c-name" scope="col">
            Gamer
          </th>
          <th scope="col" title="Joués">
            J
          </th>
          <th className="c-wide" scope="col" title="Gagnés">
            G
          </th>
          <th className="c-wide" scope="col" title="Nuls">
            N
          </th>
          <th className="c-wide" scope="col" title="Perdus">
            P
          </th>
          <th scope="col" title="Différence de buts">
            +/-
          </th>
          <th className="c-pts" scope="col">
            Pts
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const p = players.get(r.playerId);
          const inZone = i < q;
          return (
            <motion.tr
              key={r.playerId}
              layout
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className={[inZone && 'is-zone', inZone && complete && 'is-qualified', r.playerId === highlight && 'is-me']
                .filter(Boolean)
                .join(' ')}
            >
              <td className="c-pos">
                <span className="pos">{i + 1}</span>
              </td>
              <td className="c-name">
                <span className="who">
                  <Avatar player={p} size={24} />
                  <span className="who__name">{p?.pseudo ?? '—'}</span>
                  {t.seedIds?.includes(r.playerId) && <Star size={13} className="seed-mark" aria-label="Tête de série" />}
                  {inZone && complete && <span className="q-tag">Q</span>}
                </span>
              </td>
              <td>{r.played}</td>
              <td className="c-wide">{r.won}</td>
              <td className="c-wide">{r.drawn}</td>
              <td className="c-wide">{r.lost}</td>
              <td className={r.gd > 0 ? 'pos-gd' : r.gd < 0 ? 'neg-gd' : ''}>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
              <td className="c-pts">
                <strong>{r.pts}</strong>
              </td>
            </motion.tr>
          );
        })}
      </tbody>
    </table>
  );
}

function RoundRobinMatches({ matches, players, highlight }: { matches: Match[]; players: Map<string, PublicPlayer>; highlight?: string | null }) {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const played = matches.filter((m) => m.done).length;
  return (
    <details className="rr-matches" open={matches.some((m) => m.live)}>
      <summary>
        Matchs de la poule <span className="muted">· {played}/{matches.length} joués</span>
      </summary>
      {rounds.map((r) => (
        <div key={r} className="rr-round">
          <p className="rr-round__label">Journée {r}</p>
          <div className="match-list">
            {matches
              .filter((m) => m.round === r)
              .map((m) => (
                <MatchCard key={m.id} match={m} players={players} highlight={highlight} showLabel={false} />
              ))}
          </div>
        </div>
      ))}
    </details>
  );
}

/** Poule à double élimination : couloir gagnants + couloir perdants. */
function DoubleElimLanes({ matches, players, highlight }: { matches: Match[]; players: Map<string, PublicPlayer>; highlight?: string | null }) {
  const lanes: { key: 'wb' | 'lb'; title: string }[] = [
    { key: 'wb', title: 'Tableau gagnants' },
    { key: 'lb', title: 'Tableau perdants' },
  ];
  return (
    <div className="de">
      {lanes.map((lane) => {
        const ms = matches.filter((m) => m.stage === lane.key);
        if (!ms.length) return null;
        const rounds = [...new Set(ms.map((m) => m.round))].sort((a, b) => a - b);
        return (
          <div key={lane.key} className={`de__lane de__lane--${lane.key}`}>
            <p className="de__title">{lane.title}</p>
            <div className="de__rounds">
              {rounds.map((r) => {
                const visible = ms.filter((m) => m.round === r && !(m.isBye && !isPlayer(m.winner)));
                return (
                  <div key={r} className="de__round">
                    {visible.map((m) =>
                      m.isBye ? (
                        <div key={m.id} className="de__bye">
                          Exempté · {players.get(m.winner as string)?.pseudo}
                        </div>
                      ) : (
                        <MatchCard key={m.id} match={m} players={players} highlight={highlight} />
                      ),
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function GroupCard({
  t,
  group,
  players,
  highlight,
}: {
  t: Tournament;
  group: Group;
  players: Map<string, PublicPlayer>;
  highlight?: string | null;
}) {
  const ms = groupMatches(t, group.id);
  const complete = groupComplete(t, group.id);
  const live = ms.some((m) => m.live);
  const qualifiers = groupQualifiers(t, group);
  const seed = group.playerIds.find((id) => t.seedIds?.includes(id));
  return (
    <section className="group-card" id={`poule-${group.name}`}>
      <header className="group-card__head">
        <h3 className="group-name">
          <span>Poule</span> {group.name}
        </h3>
        {live ? <LiveBadge /> : complete ? <Badge tone="gold">Terminée</Badge> : <Badge>En cours</Badge>}
      </header>
      {seed && (
        <p className="group-card__seed">
          <Star size={14} className="seed-mark" aria-hidden /> Tête de série : <b>{players.get(seed)?.pseudo ?? '—'}</b>
        </p>
      )}

      {t.mode === 'groups' ? (
        <>
          <Standings t={t} group={group} players={players} highlight={highlight} />
          <RoundRobinMatches matches={ms} players={players} highlight={highlight} />
        </>
      ) : (
        <DoubleElimLanes matches={ms} players={players} highlight={highlight} />
      )}

      <footer className="qualifiers">
        <span className="qualifiers__label">Qualifiés</span>
        <ol>
          {qualifiers.map((q, i) => {
            const p = isPlayer(q) ? players.get(q) : null;
            return (
              <motion.li key={q ?? `x${i}`} className={p ? 'is-set' : ''} initial={p ? { scale: 0.8, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }}>
                {i === 0 && p && t.mode === 'double_elim' && <Crown size={14} aria-hidden />}
                <Avatar player={p} size={20} />
                <span>{p?.pseudo ?? `${i + 1}${i === 0 ? 'er' : 'e'} · à venir`}</span>
              </motion.li>
            );
          })}
        </ol>
      </footer>
    </section>
  );
}
