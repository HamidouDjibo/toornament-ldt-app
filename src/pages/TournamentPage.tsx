import { useEffect, useMemo, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Ban, Gauge, GitBranch, LandPlot, LayoutGrid, Radio, ScrollText, Search, SlidersHorizontal, Star, Swords, Timer, Users } from 'lucide-react';
import type { PublicPlayer, Tournament } from '../../shared/types.ts';
import { describeQualifiers, describeSizes, groupOf, groupSizes, isPlayer, playerMatches, playerState, STATE_LABEL } from '../../shared/engine.ts';
import { usePlayerMap, useTournament, useTournamentList } from '../lib/api.ts';
import { ago, plural } from '../lib/format.ts';
import { ChampionHero, Hero, PhaseTracker } from '../components/Hero.tsx';
import { GroupCard } from '../components/Groups.tsx';
import { KnockoutView } from '../components/Bracket.tsx';
import { MatchCard } from '../components/MatchCard.tsx';
import { EdoTeaser, EdoTenseiOverlay, edoPending, useEdoTensei } from '../components/EdoTensei.tsx';
import { Avatar, Badge, Empty, KenteBand, PageLoader, SectionTitle } from '../components/ui.tsx';

const TABS = [
  { key: '', label: 'Direct', icon: Radio },
  { key: 'poules', label: 'Poules', icon: LayoutGrid },
  { key: 'finale', label: 'Phase finale', icon: GitBranch },
  { key: 'gamers', label: 'Gamers', icon: Users },
  { key: 'reglement', label: 'Règlement', icon: ScrollText },
] as const;

const ME_KEY = 'arene:me';

function useMyPlayer() {
  const [me, setMeState] = useState<string | null>(() => localStorage.getItem(ME_KEY));
  const setMe = (id: string | null) => {
    if (id) localStorage.setItem(ME_KEY, id);
    else localStorage.removeItem(ME_KEY);
    setMeState(id);
  };
  return [me, setMe] as const;
}

export function FeaturedPage() {
  const { list, error } = useTournamentList();
  if (error) return <div className="container"><Empty title="Impossible de charger le tournoi">{error}</Empty></div>;
  if (!list) return <PageLoader />;
  const featured = list.find((t) => t.featured) ?? list[0];
  if (!featured) return <div className="container"><Empty title="Aucun tournoi pour le moment" /></div>;
  return <TournamentView id={featured.id} base="" />;
}

export function TournamentRoute() {
  const { id } = useParams();
  return <TournamentView id={id as string} base={`/t/${id}`} />;
}

function TournamentView({ id, base }: { id: string; base: string }) {
  const { tab = '' } = useParams();
  const { view, error } = useTournament(id);
  const players = usePlayerMap(view?.players);
  const [me, setMe] = useMyPlayer();
  const edo = useEdoTensei(view?.tournament);
  const navigate = useNavigate();

  useEffect(() => {
    if (view) document.title = `${view.tournament.name} · ${TABS.find((t) => t.key === tab)?.label ?? 'Direct'}`;
  }, [view, tab]);

  if (error && !view) return <div className="container"><Empty title="Tournoi introuvable">{error}</Empty></div>;
  if (!view) return <PageLoader />;
  const t = view.tournament;
  const myId = me && t.playerIds.includes(me) ? me : null;

  return (
    <>
      <Hero t={t} compact={tab !== '' || t.status !== 'draft'} />
      <nav className="tabs" aria-label="Sections du tournoi">
        <div className="container tabs__inner">
          {TABS.map(({ key, label, icon: Icon }) => (
            <NavLink key={key} to={`${base}/${key}`.replace(/\/$/, '') || '/'} end className="tab">
              <Icon aria-hidden />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
      <KenteBand className="kente--thin" />
      <AnimatePresence mode="wait">
        <motion.main
          key={tab}
          className="container page"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {tab === '' && <DirectTab t={t} players={players} me={myId} />}
          {tab === 'poules' && <GroupsTab t={t} players={players} me={myId} />}
          {tab === 'finale' && <KnockoutView t={t} players={players} highlight={myId} edo={edo.data} edoOpen={edo.open} onEdo={edo.play} />}
          {tab === 'gamers' && <GamersTab t={t} players={players} me={myId} setMe={setMe} />}
          {tab === 'reglement' && <RulesTab t={t} />}
        </motion.main>
      </AnimatePresence>
      <AnimatePresence>
        {edo.open && edo.data && (
          <EdoTenseiOverlay
            key={edo.run}
            data={edo.data}
            players={players}
            onClose={edo.close}
            onSeeBracket={() => {
              edo.close();
              navigate(`${base}/finale`);
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

// ------------------------------------------------------------------ Direct

function DirectTab({ t, players, me }: { t: Tournament; players: Map<string, PublicPlayer>; me: string | null }) {
  const live = t.matches.filter((m) => m.live);
  const upcoming = t.matches.filter((m) => !m.done && !m.live && isPlayer(m.p1) && isPlayer(m.p2)).slice(0, 6);
  const results = t.matches
    .filter((m) => m.done && !m.isBye)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .slice(0, 8);
  const groupName = (gid?: string) => (gid ? `Poule ${t.groups.find((g) => g.id === gid)?.name} · ` : '');
  const pending = edoPending(t);

  if (t.status === 'draft') return <DraftDirect t={t} players={players} />;

  return (
    <div className="stack">
      {t.status === 'finished' && <ChampionHero t={t} players={players} />}
      <PhaseTracker t={t} />
      {pending && <EdoTeaser {...pending} />}
      <section>
        <SectionTitle>En direct</SectionTitle>
        {live.length ? (
          <div className="match-grid match-grid--live">
            <AnimatePresence>
              {live.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }}>
                  <MatchCard match={m} players={players} highlight={me} context={groupName(m.groupId)} className="match--big" />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <p className="muted">{t.status === 'finished' ? 'Le tournoi est terminé.' : 'Aucun match lancé pour l’instant. Les prochaines affiches sont juste en dessous.'}</p>
        )}
      </section>
      {upcoming.length > 0 && (
        <section>
          <SectionTitle>À suivre</SectionTitle>
          <div className="match-grid">
            {upcoming.map((m) => (
              <MatchCard key={m.id} match={m} players={players} highlight={me} context={groupName(m.groupId)} />
            ))}
          </div>
        </section>
      )}
      {results.length > 0 && (
        <section>
          <SectionTitle>Derniers résultats</SectionTitle>
          <div className="match-grid">
            {results.map((m) => (
              <div key={m.id} className="result">
                <MatchCard match={m} players={players} highlight={me} context={groupName(m.groupId)} />
                <span className="result__when">{ago(m.updatedAt)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function FormatExplainer({ t }: { t: Tournament }) {
  if (!t.mode) return null;
  // Poules réelles si le tirage est fait, sinon celles prévues avec les inscrits.
  const sizes = t.groups.length ? t.groups.map((g) => g.playerIds.length) : groupSizes(t.playerIds.length, t.settings.groupSize);
  const sizeText = sizes.length ? describeSizes(sizes, ' et ') : `Poules de ${t.settings.groupSize}`;
  return (
    <section className="format">
      <SectionTitle>Le format</SectionTitle>
      <ol className="format__steps">
        {t.mode === 'double_elim' ? (
          <li>
            <b>Poules à double élimination</b>
            <span>
              {sizeText}. Une défaite t’envoie au tableau perdants, une deuxième t’élimine. Deux
              qualifiés par poule : l’invaincu et le rescapé du tableau perdants.
            </span>
          </li>
        ) : (
          <li>
            <b>Poules en championnat</b>
            <span>
              {sizeText}, tirées au sort. Chacun affronte tous les autres{t.settings.doubleRoundRobin ? ' en aller-retour' : ''}.
              Victoire 3 pts, nul 1 pt. {sizes.length ? describeQualifiers('groups', sizes, t.settings) : `${plural(t.settings.qualifiersPerGroup, 'qualifié')} par poule`}.
            </span>
          </li>
        )}
        <li>
          <b>Croisement au hasard</b>
          <span>Les qualifiés sont tirés au sort. S’ils sont plus de 8, un barrage à élimination directe désigne le top 8.</span>
        </li>
        <li className="format__edo">
          <b>L’Edo Tensei</b>
          <span>
            Si le barrage laisse moins de 8 vainqueurs, des perdants du barrage sont ramenés à la vie, tirés au sort sous vos yeux,
            jusqu’à compléter le top 8. Perdre n’est pas forcément la fin.
          </span>
        </li>
        <li>
          <b>Top 8 jusqu’à la finale</b>
          <span>Élimination directe, tirs au but en cas d’égalité{t.settings.thirdPlace ? ', petite finale pour la 3e place' : ''}.</span>
        </li>
      </ol>
    </section>
  );
}

function DraftDirect({ t, players }: { t: Tournament; players: Map<string, PublicPlayer> }) {
  const list = t.playerIds.map((id) => players.get(id)).filter(Boolean) as PublicPlayer[];
  return (
    <div className="stack">
      <FormatExplainer t={t} />
      <section>
        <SectionTitle>
          {list.length ? `${plural(list.length, 'gamer inscrit', 'gamers inscrits')}` : 'Inscriptions'}
        </SectionTitle>
        {list.length ? (
          <ul className="roster">
            {list.map((p, i) => (
              <motion.li key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.025, 0.6) }}>
                <Avatar player={p} size={30} />
                <span>{p.pseudo}</span>
              </motion.li>
            ))}
          </ul>
        ) : (
          <p className="muted">Les inscriptions sont ouvertes. La liste des guerriers apparaîtra ici.</p>
        )}
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ Poules

function GroupsTab({ t, players, me }: { t: Tournament; players: Map<string, PublicPlayer>; me: string | null }) {
  if (!t.groups.length)
    return (
      <Empty icon={<LayoutGrid size={36} />} title="Tirage des poules à venir">
        <p>Dès que les organisateurs lancent le tirage, les poules s’affichent ici en direct.</p>
      </Empty>
    );
  const myGroup = me ? groupOf(t, me) : undefined;
  return (
    <div className="stack">
      <nav className="chips" aria-label="Aller à une poule">
        {t.groups.map((g) => (
          <a key={g.id} href={`#poule-${g.name}`} className={`chip ${myGroup?.id === g.id ? 'is-me' : ''}`}>
            {g.name}
          </a>
        ))}
      </nav>
      <div className={`groups-grid ${t.mode === 'double_elim' ? 'groups-grid--de' : ''}`}>
        {t.groups.map((g) => (
          <GroupCard key={g.id} t={t} group={g} players={players} highlight={me} />
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Gamers

function GamersTab({
  t,
  players,
  me,
  setMe,
}: {
  t: Tournament;
  players: Map<string, PublicPlayer>;
  me: string | null;
  setMe: (id: string | null) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(me);
  const order = { champion: 0, finalist: 1, qualified: 2, alive: 3, waiting: 4, eliminated: 5 };
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return t.playerIds
      .map((id) => players.get(id))
      .filter((p): p is PublicPlayer => !!p && (!needle || p.pseudo.toLowerCase().includes(needle) || (p.team ?? '').toLowerCase().includes(needle)))
      .map((p) => ({ p, state: playerState(t, p.id), group: groupOf(t, p.id) }))
      .sort((a, b) => order[a.state] - order[b.state] || a.p.pseudo.localeCompare(b.p.pseudo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, players, q]);
  const counts = t.playerIds.reduce(
    (acc, id) => {
      const s = playerState(t, id);
      if (s === 'eliminated') acc.out++;
      else acc.in++;
      return acc;
    },
    { in: 0, out: 0 },
  );

  return (
    <div className="stack">
      <div className="gamers-head">
        <label className="search">
          <Search aria-hidden />
          <input type="search" placeholder="Trouve ton gamer…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un gamer" />
        </label>
        {t.status !== 'draft' && (
          <p className="muted small">
            {counts.in} encore en course · {counts.out} éliminé{counts.out > 1 ? 's' : ''}
          </p>
        )}
      </div>
      {!list.length ? (
        <Empty icon={<Users size={32} />} title={q ? `Aucun gamer ne correspond à « ${q} »` : 'Aucun gamer inscrit pour le moment'} />
      ) : (
        <ul className="gamers">
          {list.map(({ p, state, group }) => {
            const expanded = open === p.id;
            const ms = expanded ? playerMatches(t, p.id) : [];
            return (
              <motion.li key={p.id} layout="position" className={`gamer is-${state} ${p.id === me ? 'is-me' : ''}`}>
                <button type="button" className="gamer__head" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : p.id)}>
                  <Avatar player={p} size={36} />
                  <span className="gamer__id">
                    <strong>{p.pseudo}</strong>
                    <small>
                      {group ? `Poule ${group.name}` : 'Inscrit'}
                      {p.team ? ` · ${p.team}` : ''}
                    </small>
                  </span>
                  <Badge tone={state === 'eliminated' ? 'out' : state === 'champion' || state === 'qualified' ? 'gold' : state === 'alive' ? 'blue' : 'muted'}>
                    {STATE_LABEL[state]}
                  </Badge>
                </button>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      className="gamer__body"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <div className="gamer__inner">
                        <button type="button" className={`btn btn--sm ${p.id === me ? 'btn--gold' : 'btn--ghost'}`} onClick={() => setMe(p.id === me ? null : p.id)}>
                          <Star size={14} aria-hidden /> {p.id === me ? 'Suivi sur cet appareil' : 'C’est moi / je le suis'}
                        </button>
                        {ms.length ? (
                          <div className="match-list">
                            {ms.map((m) => (
                              <MatchCard key={m.id} match={m} players={players} highlight={p.id} />
                            ))}
                          </div>
                        ) : (
                          <p className="muted small">
                            <Swords size={14} aria-hidden /> Pas encore de match programmé.
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Règlement

const RULE_ICONS: [RegExp, typeof Timer][] = [
  [/temps|durée|minute/i, Timer],
  [/niveau|difficult/i, Gauge],
  [/terrain|stade/i, LandPlot],
  [/mode|notes?/i, SlidersHorizontal],
];

function parseRules(text: string) {
  const items: { label: string; value: string }[] = [];
  const notes: string[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[-•*]\s*/, '');
    if (!line) continue;
    const at = line.indexOf(':');
    if (at > 0 && at <= 60 && line.slice(at + 1).trim()) items.push({ label: line.slice(0, at).trim(), value: line.slice(at + 1).trim() });
    else notes.push(line);
  }
  return { items, notes };
}

function RulesTab({ t }: { t: Tournament }) {
  const { items, notes } = parseRules(t.rules ?? '');
  return (
    <div className="stack">
      <section>
        <SectionTitle>Règlement</SectionTitle>
        {items.length || notes.length ? (
          <>
            {items.length > 0 && (
              <ul className="rules">
                {items.map(({ label, value }, i) => {
                  const banned = /interdit|non autoris|désactiv/i.test(value);
                  const Icon = banned ? Ban : (RULE_ICONS.find(([re]) => re.test(label))?.[1] ?? ScrollText);
                  return (
                    <motion.li
                      key={`${label}-${i}`}
                      className={`rule ${banned ? 'rule--ban' : ''}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.06, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <Icon className="rule__icon" aria-hidden />
                      <span className="rule__label">{label}</span>
                      <strong className="rule__value">{value}</strong>
                    </motion.li>
                  );
                })}
              </ul>
            )}
            {notes.map((n, i) => (
              <p key={i} className="rules-note">
                {n}
              </p>
            ))}
          </>
        ) : (
          <p className="muted">Le règlement de ce tournoi sera publié ici par les organisateurs.</p>
        )}
      </section>
      <FormatExplainer t={t} />
    </div>
  );
}

// ------------------------------------------------------------------ Liste des tournois

export function TournamentsPage() {
  const { list } = useTournamentList();
  if (!list) return <PageLoader />;
  const label = { draft: 'À venir', groups: 'Poules en cours', knockout: 'Phase finale', finished: 'Terminé' };
  return (
    <main className="container page stack">
      <SectionTitle>Tournois</SectionTitle>
      <ul className="t-list">
        {list.map((t) => (
          <li key={t.id}>
            <NavLink to={t.featured ? '/' : `/t/${t.id}`} className="t-card">
              {t.poster ? <img src={t.poster} alt="" loading="lazy" /> : <span className="t-card__ph" aria-hidden />}
              <span className="t-card__body">
                <strong>{t.name}</strong>
                <small>
                  {label[t.status]} · {plural(t.playerCount, 'gamer')}
                  {t.championPseudo ? ` · Champion : ${t.championPseudo}` : ''}
                </small>
              </span>
              {t.liveCount > 0 && <Badge tone="live">{t.liveCount} en direct</Badge>}
            </NavLink>
          </li>
        ))}
      </ul>
    </main>
  );
}
