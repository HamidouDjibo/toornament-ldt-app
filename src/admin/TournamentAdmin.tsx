import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Dices,
  Eraser,
  ExternalLink,
  GitBranch,
  ImageUp,
  LayoutGrid,
  Minus,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Shuffle,
  Square,
  Star,
  Trash2,
  X,
  Undo2,
} from 'lucide-react';
import type { Match, Mode, Player, PublicPlayer, Settings, Tournament } from '../../shared/types.ts';
import { describeQualifiers, describeSizes, editBlockReason, isPlayer, validSeeds, nextKnockoutStep, previewDraw, qualifiersForGroup, sizeBreakdown, STAGE_LABEL } from '../../shared/engine.ts';
import { api, useDemoMode, usePlayerMap, useTournament, type TournamentView } from '../lib/api.ts';
import { plural, slotName } from '../lib/format.ts';
import { PhaseTracker } from '../components/Hero.tsx';
import { EdoTenseiOverlay, useEdoTensei } from '../components/EdoTensei.tsx';
import { Avatar, Badge, ConfirmButton, Empty, PageLoader, SectionTitle } from '../components/ui.tsx';
import { QuickAdd, usePlayersAdmin } from './Gamers.tsx';

type Act = (path: string, body?: unknown, method?: string) => Promise<boolean>;

export function TournamentAdmin() {
  const { id } = useParams();
  const { view, setView, error } = useTournament(id);
  const [flash, setFlash] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const act: Act = async (path, body = {}, method) => {
    setBusy(true);
    try {
      const v = await api<TournamentView>(`/api/admin/tournaments/${id}${path}`, { method: method ?? 'POST', body });
      setView(v);
      setFlash(null);
      return true;
    } catch (err) {
      setFlash({ tone: 'err', text: (err as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (error && !view) return <div className="container page"><Empty title="Tournoi introuvable">{error}</Empty></div>;
  if (!view) return <PageLoader />;
  const t = view.tournament;

  return (
    <main className="container page stack">
      <div className="admin-head">
        <Link to="/admin" className="btn btn--ghost btn--sm">
          <ArrowLeft size={14} aria-hidden /> Tournois
        </Link>
        <h1 className="display-md">{t.name}</h1>
        <Link to={t.featured ? '/' : `/t/${t.id}`} target="_blank" className="btn btn--ghost btn--sm">
          <ExternalLink size={14} aria-hidden /> Page publique
        </Link>
      </div>
      <AnimatePresence>
        {flash && (
          <motion.p
            className={`flash ${flash.tone === 'ok' ? 'form-ok' : 'form-error'}`}
            role="alert"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={() => setFlash(null)}
          >
            {flash.text}
          </motion.p>
        )}
      </AnimatePresence>
      <InfoPanel t={t} act={act} />
      {t.status === 'draft' ? <Setup t={t} act={act} busy={busy} /> : <ControlRoom t={t} players={view.players} act={act} busy={busy} />}
    </main>
  );
}

// ------------------------------------------------------------------ infos & affiche

function InfoPanel({ t, act }: { t: Tournament; act: Act }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => pickInfo(t));
  const [saved, setSaved] = useState(false);
  const fields: { k: Exclude<keyof ReturnType<typeof pickInfo>, 'rules'>; label: string; type?: string; wide?: boolean }[] = [
    { k: 'name', label: 'Nom du tournoi', wide: true },
    { k: 'subtitle', label: 'Sous-titre' },
    { k: 'slogan', label: 'Slogan' },
    { k: 'date', label: 'Date', type: 'date' },
    { k: 'time', label: 'Heure', type: 'time' },
    { k: 'venue', label: 'Lieu', wide: true },
    { k: 'prize', label: 'Cash prize' },
    { k: 'entryFee', label: 'Inscription' },
    { k: 'contacts', label: 'Contacts (séparés par ·)', wide: true },
  ];
  const upload = async (file: File) => {
    const dataUrl = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    const { url } = await api<{ url: string }>('/api/admin/upload', { body: { dataUrl } });
    setForm((f) => ({ ...f, poster: url }));
    await act('', { poster: url }, 'PATCH');
  };
  return (
    <details className="panel info-panel">
      <summary>
        <span className="display-sm">Infos & affiche</span>
        <span className="muted small">Visibles par le public, modifiables à tout moment</span>
      </summary>
      <form
        className="info-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act('', form, 'PATCH')) {
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
          }
        }}
      >
        <div className="info-grid">
          {fields.map((f) => (
            <label key={f.k} className={`field ${f.wide ? 'field--wide' : ''}`}>
              <span>{f.label}</span>
              <input className="input" type={f.type ?? 'text'} value={form[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} />
            </label>
          ))}
        </div>
        <label className="field field--wide rules-field">
          <span>Règlement</span>
          <textarea
            className="input textarea"
            rows={7}
            value={form.rules}
            placeholder={'Temps de jeu : 10 min\nNiveau : Superstar\nDes détails seront précisés le jour J.'}
            onChange={(e) => setForm({ ...form, rules: e.target.value })}
          />
          <small className="muted">Une règle par ligne. « Intitulé : valeur » s’affiche en carte, une phrase sans « : » s’affiche en remarque.</small>
        </label>
        <div className="poster-edit">
          {form.poster ? <img src={form.poster} alt="Affiche actuelle" /> : <span className="t-card__ph" aria-hidden />}
          <label className="btn btn--ghost btn--sm">
            <ImageUp size={14} aria-hidden /> Changer l’affiche
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          <label className="switch">
            <input type="checkbox" checked={t.featured} onChange={(e) => act('', { featured: e.target.checked }, 'PATCH')} />
            <span>Afficher sur la page d’accueil</span>
          </label>
        </div>
        <div className="info-actions">
          <button className="btn btn--gold">{saved ? <><Check size={16} aria-hidden /> Enregistré</> : 'Enregistrer les infos'}</button>
          <ConfirmButton
            className="btn btn--danger btn--sm"
            confirmLabel="Supprimer définitivement ?"
            onConfirm={async () => {
              await api(`/api/admin/tournaments/${t.id}`, { method: 'DELETE' });
              navigate('/admin');
            }}
          >
            <Trash2 size={14} aria-hidden /> Supprimer le tournoi
          </ConfirmButton>
        </div>
      </form>
    </details>
  );
}

const pickInfo = (t: Tournament) => ({
  name: t.name,
  subtitle: t.subtitle,
  slogan: t.slogan,
  date: t.date,
  time: t.time,
  venue: t.venue,
  prize: t.prize,
  entryFee: t.entryFee,
  contacts: t.contacts,
  poster: t.poster,
  rules: t.rules ?? '',
});

// ------------------------------------------------------------------ préparation (mode → format → gamers → tirage)

const STEPS = ['Mode', 'Format', 'Gamers', 'Tirage'] as const;

function Setup({ t, act, busy }: { t: Tournament; act: Act; busy: boolean }) {
  const [step, setStep] = useState(t.mode ? (t.playerIds.length ? 3 : 2) : 0);
  const canGo = (i: number) => i === 0 || !!t.mode;
  return (
    <section className="setup">
      <ol className="stepper" aria-label="Étapes de préparation">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" className={`stepper__btn ${i === step ? 'is-current' : ''} ${i < step ? 'is-done' : ''}`} disabled={!canGo(i)} onClick={() => setStep(i)}>
              <b>{i + 1}</b>
              <span>{s}</span>
            </button>
          </li>
        ))}
      </ol>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
          {step === 0 && <ModeStep t={t} act={act} next={() => setStep(1)} />}
          {step === 1 && <FormatStep t={t} act={act} next={() => setStep(2)} />}
          {step === 2 && <PlayersStep t={t} act={act} next={() => setStep(3)} />}
          {step === 3 && <DrawStep t={t} act={act} busy={busy} goTo={setStep} />}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

function ModeStep({ t, act, next }: { t: Tournament; act: Act; next: () => void }) {
  const choose = async (mode: Mode) => {
    const settings: Partial<Settings> = mode === 'double_elim' ? { groupSize: 4 } : {};
    if (await act('', { mode, settings }, 'PATCH')) next();
  };
  const modes: { mode: Mode; title: string; text: ReactNode; art: ReactNode }[] = [
    {
      mode: 'double_elim',
      title: 'Double élimination par poule',
      text: (
        <>
          Dans chaque poule, une défaite envoie au <b>tableau perdants</b>, une deuxième élimine. <b>2 qualifiés par poule</b> : le vainqueur du tableau gagnants et celui du tableau perdants.
        </>
      ),
      art: <DEArt />,
    },
    {
      mode: 'groups',
      title: 'Poules (championnat)',
      text: (
        <>
          Répartition <b>aléatoire</b> en poules, chacun joue contre tous. Vous choisissez la <b>taille des poules</b> et le <b>nombre de qualifiés</b> par poule.
        </>
      ),
      art: <RRArt />,
    },
  ];
  return (
    <div className="stack-sm">
      <h2 className="display-sm">Choisissez le mode du tournoi</h2>
      <div className="mode-grid">
        {modes.map((m) => (
          <button key={m.mode} type="button" className={`mode-card ${t.mode === m.mode ? 'is-selected' : ''}`} onClick={() => choose(m.mode)} aria-pressed={t.mode === m.mode}>
            <span className="mode-card__art">{m.art}</span>
            <strong>{m.title}</strong>
            <span className="mode-card__text">{m.text}</span>
            {t.mode === m.mode && (
              <span className="mode-card__check">
                <Check size={16} aria-hidden /> Sélectionné
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="muted small">Dans les deux cas, les qualifiés sont ensuite croisés au hasard : au-delà de 8, un barrage désigne le top 8 (complété au besoin par l’Edo Tensei, qui ramène des perdants tirés au sort), puis tirage du tableau jusqu’à la finale.</p>
    </div>
  );
}

function DEArt() {
  return (
    <svg viewBox="0 0 160 70" aria-hidden>
      <g className="art-w">
        <path d="M6 10h30v12H6zM6 28h30v12H6zM58 19h30v12H58zM110 19h40v12h-40z" />
        <path className="art-line" d="M36 16h11v19H36M47 25h11M88 25h22" />
      </g>
      <g className="art-l">
        <path d="M58 50h30v12H58zM110 50h40v12h-40z" />
        <path className="art-line" d="M36 34 l10 22h12M88 56h22M73 31v19" />
      </g>
    </svg>
  );
}
function RRArt() {
  return (
    <svg viewBox="0 0 160 70" aria-hidden>
      {[0, 1, 2, 3].map((r) => (
        <g key={r} className={r < 2 ? 'art-w' : 'art-l'}>
          <path d={`M20 ${8 + r * 15}h120v11H20z`} opacity={r < 2 ? 1 : 0.45} />
        </g>
      ))}
    </svg>
  );
}

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="num-stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`${label} : moins`}>
        <Minus size={16} />
      </button>
      <output>{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} : plus`}>
        <Plus size={16} />
      </button>
    </div>
  );
}

export function knockoutPlan(q: number): string[] {
  const out: string[] = [];
  let n = q;
  let r = 1;
  while (n > 8) {
    const matches = Math.floor(n / 2);
    const bye = n % 2;
    const w = matches + bye;
    const lucky = w < 8 ? 8 - w : 0;
    out.push(`Barrage${r > 1 ? ` tour ${r}` : ''} : ${plural(matches, 'match', 'matchs')}${bye ? ' + 1 exempté' : ''}${lucky ? ` → ${w} vainqueurs + ${lucky} ramené${lucky > 1 ? 's' : ''} par l’Edo Tensei` : ` → ${w} vainqueurs`}`);
    n = w < 8 ? 8 : w;
    r++;
  }
  if (n >= 2) {
    const size = Math.max(2, 2 ** Math.ceil(Math.log2(n)));
    const byes = size - n;
    out.push(`${size === 8 ? 'Top 8' : `Tableau de ${size}`} tiré au sort${byes ? ` (${byes} qualifié${byes > 1 ? 's' : ''} d’office)` : ''} → finale`);
  }
  return out;
}

function FormatStep({ t, act, next }: { t: Tournament; act: Act; next: () => void }) {
  const s = t.settings;
  const set = (patch: Partial<Settings>) => act('', { settings: { ...s, ...patch } }, 'PATCH');
  const n = t.playerIds.length || 32;
  const preview = previewDraw(t.mode as Mode, n, s);
  const breakdown = sizeBreakdown(preview.sizes);
  const setQualifiers = (size: number, v: number) => {
    const bySize = { ...(s.qualifiersBySize ?? {}), [String(size)]: v };
    // Une seule taille de poule : on garde aussi la valeur par défaut alignée.
    return set(breakdown.length === 1 ? { qualifiersPerGroup: v, qualifiersBySize: bySize } : { qualifiersBySize: bySize });
  };
  return (
    <div className="format-step">
      <div className="panel panel--pad stack-sm">
        <h2 className="display-sm">Format</h2>
        <div className="setting">
          <span>
            <b>Joueurs par poule</b>
            <small>{t.mode === 'double_elim' ? '4 est le format classique (5 matchs par poule).' : 'Taille visée : les poules sont équilibrées à un joueur près.'}</small>
          </span>
          <Stepper label="Joueurs par poule" value={s.groupSize} min={2} max={16} onChange={(v) => set({ groupSize: v })} />
        </div>
        {t.mode === 'groups' && (
          <>
            {breakdown.map(({ size, count }) => (
              <div className="setting" key={size}>
                <span>
                  <b>{breakdown.length > 1 ? `Qualifiés · poules de ${size}` : 'Qualifiés par poule'}</b>
                  <small>
                    {breakdown.length > 1 ? `${plural(count, 'poule')} de ${size}. ` : ''}Les meilleurs au classement (points, différence, buts marqués, confrontation).
                  </small>
                </span>
                <Stepper
                  label={`Qualifiés par poule de ${size}`}
                  value={qualifiersForGroup('groups', size, s)}
                  min={1}
                  max={Math.min(8, size)}
                  onChange={(v) => setQualifiers(size, v)}
                />
              </div>
            ))}
            <label className="setting switch">
              <span>
                <b>Aller-retour</b>
                <small>Chaque affiche se joue deux fois.</small>
              </span>
              <input type="checkbox" checked={s.doubleRoundRobin} onChange={(e) => set({ doubleRoundRobin: e.target.checked })} />
            </label>
          </>
        )}
        <label className="setting switch">
          <span>
            <b>Éviter les revanches de poule au barrage</b>
            <small>Le tirage reste aléatoire, mais deux gamers d’une même poule ne se croisent pas si possible.</small>
          </span>
          <input type="checkbox" checked={s.avoidSameGroup} onChange={(e) => set({ avoidSameGroup: e.target.checked })} />
        </label>
        <label className="setting switch">
          <span>
            <b>Petite finale</b>
            <small>Match pour la 3e place entre les perdants des demies.</small>
          </span>
          <input type="checkbox" checked={s.thirdPlace} onChange={(e) => set({ thirdPlace: e.target.checked })} />
        </label>
      </div>
      <aside className="panel panel--pad plan">
        <h3 className="display-sm">Déroulé prévu</h3>
        <p className="muted small">{t.playerIds.length ? `Avec les ${t.playerIds.length} gamers sélectionnés` : 'Simulation pour 32 gamers (aucun sélectionné pour l’instant)'}</p>
        <ol className="plan__list">
          <li>
            <b>{plural(preview.sizes.length, 'poule')}</b> : {describeSizes(preview.sizes)}
          </li>
          <li>
            <b>{plural(preview.qualifiers, 'qualifié')}</b>
            {t.mode === 'groups' && preview.sizes.length > 0 && <> ({describeQualifiers('groups', preview.sizes, s)})</>}
          </li>
          {knockoutPlan(preview.qualifiers).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ol>
        {preview.warnings.map((w) => (
          <p key={w} className="form-error small">
            {w}
          </p>
        ))}
        <button type="button" className="btn btn--gold" onClick={next}>
          Choisir les gamers
        </button>
      </aside>
    </div>
  );
}

function PlayersStep({ t, act, next }: { t: Tournament; act: Act; next: () => void }) {
  const { players, reload } = usePlayersAdmin();
  const [q, setQ] = useState('');
  const selected = new Set(t.playerIds);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (players ?? []).filter((p) => !n || p.pseudo.toLowerCase().includes(n)).sort((a, b) => a.pseudo.localeCompare(b.pseudo));
  }, [players, q]);
  const save = (ids: string[]) => act('', { playerIds: ids }, 'PATCH');
  const toggle = (p: Player) => save(selected.has(p.id) ? t.playerIds.filter((x) => x !== p.id) : [...t.playerIds, p.id]);
  return (
    <div className="stack-sm">
      <div className="players-step-head">
        <h2 className="display-sm">
          Gamers participants <span className="count-pill">{t.playerIds.length}</span>
        </h2>
        <div className="row-gap">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => save([...new Set([...t.playerIds, ...list.map((p) => p.id)])])}>
            <CheckSquare size={14} aria-hidden /> Tout sélectionner{q ? ' (filtre)' : ''}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => save([])} disabled={!t.playerIds.length}>
            <Square size={14} aria-hidden /> Vider
          </button>
        </div>
      </div>
      <div className="panel panel--pad">
        <QuickAdd
          onAdded={(added) => {
            reload();
            if (added.length) save([...t.playerIds, ...added.map((p) => p.id)]);
          }}
        />
        <p className="muted small">Les gamers ajoutés ici sont enregistrés dans le registre et cochés automatiquement.</p>
      </div>
      <label className="search">
        <Search aria-hidden />
        <input type="search" placeholder="Filtrer le registre…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filtrer les gamers" />
      </label>
      {players && !players.length ? (
        <Empty title="Registre vide">
          <p>Ajoutez les gamers ci-dessus (un pseudo par ligne).</p>
        </Empty>
      ) : (
        <ul className="pick-grid">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" className={`pick ${selected.has(p.id) ? 'is-on' : ''}`} onClick={() => toggle(p)} aria-pressed={selected.has(p.id)}>
                <Avatar player={p} size={28} />
                <span>{p.pseudo}</span>
                {selected.has(p.id) ? <CheckSquare size={18} aria-hidden /> : <Square size={18} aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="sticky-actions">
        <span>{plural(t.playerIds.length, 'gamer sélectionné', 'gamers sélectionnés')}</span>
        <button type="button" className="btn btn--gold" onClick={next} disabled={!t.playerIds.length}>
          Passer au tirage
        </button>
      </div>
    </div>
  );
}

function DrawStep({ t, act, busy, goTo }: { t: Tournament; act: Act; busy: boolean; goTo: (s: number) => void }) {
  const preview = previewDraw(t.mode as Mode, t.playerIds.length, t.settings);
  const blocked = t.playerIds.length < (t.mode === 'double_elim' ? 4 : 3);
  return (
    <div className="panel panel--pad draw-step">
      <Dices className="draw-step__icon" aria-hidden />
      <h2 className="display-md">Tirage des poules</h2>
      <ul className="draw-summary">
        <li>
          <span>Mode</span>
          <b>{t.mode === 'double_elim' ? 'Double élimination par poule' : 'Poules (championnat)'}</b>
          <button type="button" className="link" onClick={() => goTo(0)}>
            modifier
          </button>
        </li>
        <li>
          <span>Gamers</span>
          <b>{t.playerIds.length}</b>
          <button type="button" className="link" onClick={() => goTo(2)}>
            modifier
          </button>
        </li>
        <li>
          <span>Poules</span>
          <b>
            {describeSizes(preview.sizes)}
          </b>
          <button type="button" className="link" onClick={() => goTo(1)}>
            modifier
          </button>
        </li>
        <li>
          <span>Qualifiés</span>
          <b>
            {preview.qualifiers}
            {t.mode === 'groups' && preview.sizes.length > 0 && <> ({describeQualifiers('groups', preview.sizes, t.settings)})</>}
          </b>
        </li>
      </ul>
      {!blocked && preview.sizes.length > 1 && <SeedPicker t={t} act={act} max={preview.sizes.length} />}
      {preview.warnings.map((w) => (
        <p key={w} className="form-error small">
          {w}
        </p>
      ))}
      <button type="button" className="btn btn--gold btn--xl" disabled={busy || blocked} onClick={() => act('/draw-groups')}>
        <Dices size={20} aria-hidden /> Lancer le tirage au sort
      </button>
      <p className="muted small">Vous pourrez refaire le tirage tant qu’aucun match n’est joué.</p>
    </div>
  );
}

/** Têtes de série facultatives : une par poule au plus, réparties dans des poules différentes au tirage. */
function SeedPicker({ t, act, max }: { t: Tournament; act: Act; max: number }) {
  const { players } = usePlayersAdmin();
  const seeds = validSeeds(t).slice(0, max);
  const byId = new Map((players ?? []).map((p) => [p.id, p]));
  const options = t.playerIds
    .filter((id) => !seeds.includes(id) && byId.has(id))
    .map((id) => byId.get(id) as Player)
    .sort((a, b) => a.pseudo.localeCompare(b.pseudo));
  const save = (ids: string[]) => act('', { seedIds: ids }, 'PATCH');
  const full = seeds.length >= max;
  return (
    <section className="seeds" aria-labelledby="seeds-title">
      <div className="seeds__head">
        <h3 id="seeds-title">
          <Star size={16} aria-hidden /> Têtes de série <small>facultatif</small>
        </h3>
        <span className="count-pill">
          {seeds.length} / {max}
        </span>
      </div>
      <p className="muted small">
        Une par poule au maximum. Au tirage, chaque tête de série atterrit dans une poule différente, tirée au sort ; les autres gamers
        sont répartis au hasard.
      </p>
      {seeds.length > 0 && (
        <ul className="seeds__list">
          {seeds.map((id) => {
            const p = byId.get(id);
            return (
              <li key={id} className="seed-chip">
                <Avatar player={p} size={24} />
                <span>{p?.pseudo ?? '…'}</span>
                <button type="button" onClick={() => save(seeds.filter((x) => x !== id))} aria-label={`Retirer ${p?.pseudo ?? 'ce gamer'} des têtes de série`}>
                  <X size={14} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {full ? (
        <p className="muted small">Une tête de série par poule : c’est complet.</p>
      ) : (
        <select
          className="input select"
          value=""
          onChange={(e) => e.target.value && save([...seeds, e.target.value])}
          aria-label="Ajouter une tête de série"
          disabled={!options.length}
        >
          <option value="">+ Ajouter une tête de série…</option>
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.pseudo}
            </option>
          ))}
        </select>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ salle de contrôle

type Filter = 'todo' | 'live' | 'done' | 'all';

function ControlRoom({ t, players: list, act, busy }: { t: Tournament; players: PublicPlayer[]; act: Act; busy: boolean }) {
  const players = usePlayerMap(list);
  const [filter, setFilter] = useState<Filter>('todo');
  const [scope, setScope] = useState<string>('all');
  const step = nextKnockoutStep(t);
  const demo = useDemoMode();
  const edo = useEdoTensei(t);
  const played = t.matches.filter((m) => m.done && !m.isBye).length;
  const playable = t.matches.some((m) => !m.done && !m.isBye && editBlockReason(t, m) === null);
  const total = t.matches.filter((m) => !m.isBye).length;

  const scopes = [
    { key: 'all', label: 'Tout' },
    ...t.groups.map((g) => ({ key: g.id, label: `Poule ${g.name}` })),
    ...(t.phases.some((p) => p.kind === 'playin') ? [{ key: 'playin', label: 'Barrages' }] : []),
    ...(t.phases.some((p) => p.kind === 'bracket') ? [{ key: 'ko', label: 'Tableau final' }] : []),
  ];
  const stageRank = { rr: 0, wb: 0, lb: 1, playin: 2, ko: 3, third: 3 } as const;
  const matches = t.matches
    .filter((m) => !m.isBye)
    .filter((m) => scope === 'all' || m.groupId === scope || m.stage === scope || (scope === 'ko' && m.stage === 'third'))
    .filter((m) => {
      if (filter === 'live') return m.live;
      if (filter === 'done') return m.done;
      if (filter === 'todo') return !m.done;
      return true;
    })
    .sort((a, b) => {
      const ready = (m: Match) => (isPlayer(m.p1) && isPlayer(m.p2) ? 0 : 1);
      return (
        Number(b.live) - Number(a.live) ||
        ready(a) - ready(b) ||
        (filter === 'done' ? (b.updatedAt ?? 0) - (a.updatedAt ?? 0) : 0) ||
        stageRank[a.stage] - stageRank[b.stage] ||
        a.round - b.round ||
        (a.groupId ?? '').localeCompare(b.groupId ?? '') ||
        a.order - b.order
      );
    });

  const nextLabel =
    step.kind === 'playin'
      ? `Tirer les barrages (${step.entrants} qualifiés)`
      : step.lucky
        ? `Edo Tensei : ramener ${step.lucky} tombé${step.lucky > 1 ? 's' : ''} et tirer le top 8`
        : step.entrants && step.entrants <= 8
          ? `Tirer le tableau final (${step.entrants} gamers)`
          : 'Tirer le top 8';

  return (
    <div className="stack">
      <PhaseTracker t={t} />
      <div className="panel panel--pad next-action">
        <div>
          <p className="next-action__title">
            {t.status === 'finished' ? 'Tournoi terminé' : step.ready ? 'Prochaine étape prête' : 'En cours'}
          </p>
          <p className="muted small">
            {played}/{total} matchs joués{!step.ready && step.reason && t.status !== 'finished' ? ` · ${step.reason}` : ''}
          </p>
        </div>
        <div className="row-gap">
          {demo && playable && (t.status === 'groups' || t.status === 'knockout') && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={busy}
              onClick={() => act('/simulate')}
              title="Répétition uniquement : remplit au hasard les matchs jouables de la phase en cours."
            >
              <Shuffle size={14} aria-hidden /> Simuler les scores (démo)
            </button>
          )}
          {step.ready && (
            <button type="button" className="btn btn--gold" disabled={busy} onClick={() => act('/knockout/advance')}>
              <Dices size={18} aria-hidden /> {nextLabel}
            </button>
          )}
          {t.status === 'groups' && played === 0 && (
            <>
              <ConfirmButton className="btn btn--ghost btn--sm" confirmLabel="Refaire le tirage ?" onConfirm={() => act('/draw-groups')}>
                <Dices size={14} aria-hidden /> Refaire le tirage
              </ConfirmButton>
              <ConfirmButton className="btn btn--ghost btn--sm" confirmLabel="Revenir à la préparation ?" onConfirm={() => act('/reset-groups')}>
                <Undo2 size={14} aria-hidden /> Annuler les poules
              </ConfirmButton>
            </>
          )}
          {edo.data && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={edo.play}>
              <RotateCcw size={14} aria-hidden /> Revoir l’Edo Tensei
            </button>
          )}
          {(t.status === 'knockout' || t.status === 'finished') && t.phases.length > 0 && (
            <ConfirmButton className="btn btn--ghost btn--sm" confirmLabel="Annuler ce tirage ?" onConfirm={() => act('/knockout/undo')}>
              <Undo2 size={14} aria-hidden /> Annuler le dernier tirage
            </ConfirmButton>
          )}
        </div>
      </div>

      <AnimatePresence>
        {edo.open && edo.data && <EdoTenseiOverlay key={edo.run} data={edo.data} players={players} onClose={edo.close} />}
      </AnimatePresence>
      <section>
        <SectionTitle>Matchs</SectionTitle>
        <div className="filters">
          <div className="seg" role="tablist" aria-label="Filtrer les matchs">
            {(
              [
                ['todo', 'À jouer'],
                ['live', 'En direct'],
                ['done', 'Terminés'],
                ['all', 'Tous'],
              ] as [Filter, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? 'is-on' : ''} onClick={() => setFilter(k)}>
                {l}
                {k === 'live' && t.matches.some((m) => m.live) && <span className="live-dot" aria-hidden />}
              </button>
            ))}
          </div>
          <select className="input select" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Phase">
            {scopes.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        {matches.length ? (
          <ul className="admin-matches">
            {matches.map((m) => (
              <AdminMatch key={m.id} t={t} m={m} players={players} act={act} />
            ))}
          </ul>
        ) : (
          <Empty icon={filter === 'todo' ? <Check size={30} /> : t.groups.length ? <LayoutGrid size={30} /> : <GitBranch size={30} />} title={filter === 'todo' ? 'Rien à jouer ici' : 'Aucun match'}>
            {filter === 'todo' && step.ready && <p>Tous les matchs sont joués : lancez le prochain tirage ci-dessus.</p>}
          </Empty>
        )}
      </section>
    </div>
  );
}

function AdminMatch({ t, m, players, act }: { t: Tournament; m: Match; players: Map<string, PublicPlayer>; act: Act }) {
  const [s1, setS1] = useState<string>(m.score1?.toString() ?? '');
  const [s2, setS2] = useState<string>(m.score2?.toString() ?? '');
  const [p1, setP1] = useState<string>(m.pens1?.toString() ?? '');
  const [p2, setP2] = useState<string>(m.pens2?.toString() ?? '');
  // Resynchronise si un autre organisateur modifie ce match.
  useEffect(() => {
    setS1(m.score1?.toString() ?? '');
    setS2(m.score2?.toString() ?? '');
    setP1(m.pens1?.toString() ?? '');
    setP2(m.pens2?.toString() ?? '');
  }, [m.score1, m.score2, m.pens1, m.pens2, m.updatedAt]);
  const blocked = editBlockReason(t, m);
  const ready = isPlayer(m.p1) && isPlayer(m.p2);
  const tie = s1 !== '' && s1 === s2 && m.stage !== 'rr';
  const dirty = s1 !== (m.score1?.toString() ?? '') || s2 !== (m.score2?.toString() ?? '') || p1 !== (m.pens1?.toString() ?? '') || p2 !== (m.pens2?.toString() ?? '');
  const group = m.groupId ? t.groups.find((g) => g.id === m.groupId) : null;
  const ctx = `${group ? `Poule ${group.name} · ` : `${STAGE_LABEL[m.stage]} · `}${m.label ?? ''}`;
  const submit = () => act(`/matches/${m.id}/result`, { score1: Number(s1), score2: Number(s2), pens1: tie ? p1 : null, pens2: tie ? p2 : null });
  const bump = (set: (v: string) => void, v: string, d: number) => set(String(Math.max(0, Math.min(99, (Number(v) || 0) + d))));

  const scoreInput = (v: string, set: (v: string) => void, label: string) => (
    <div className="score-in">
      <button type="button" onClick={() => bump(set, v, -1)} aria-label={`${label} moins un`} disabled={!!blocked}>
        <Minus size={14} />
      </button>
      <input inputMode="numeric" pattern="[0-9]*" value={v} onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 2))} aria-label={label} disabled={!!blocked} placeholder="–" />
      <button type="button" onClick={() => bump(set, v, 1)} aria-label={`${label} plus un`} disabled={!!blocked}>
        <Plus size={14} />
      </button>
    </div>
  );

  return (
    <li className={`amatch ${m.live ? 'is-live' : ''} ${m.done ? 'is-done' : ''} ${!ready ? 'is-waiting' : ''}`}>
      <div className="amatch__ctx">
        <span>{ctx}</span>
        {m.live && <Badge tone="live">Direct</Badge>}
        {m.done && <Badge tone="gold">Terminé</Badge>}
      </div>
      <div className="amatch__body">
        <div className={`amatch__side ${m.done && m.winner === m.p1 ? 'is-winner' : ''}`}>
          <Avatar player={isPlayer(m.p1) ? players.get(m.p1) : null} size={28} />
          <span>{slotName(m.p1, players)}</span>
        </div>
        <div className="amatch__scores">
          {scoreInput(s1, setS1, `Score de ${slotName(m.p1, players)}`)}
          <span className="amatch__vs">–</span>
          {scoreInput(s2, setS2, `Score de ${slotName(m.p2, players)}`)}
        </div>
        <div className={`amatch__side amatch__side--r ${m.done && m.winner === m.p2 ? 'is-winner' : ''}`}>
          <span>{slotName(m.p2, players)}</span>
          <Avatar player={isPlayer(m.p2) ? players.get(m.p2) : null} size={28} />
        </div>
      </div>
      {tie && !blocked && (
        <div className="amatch__pens">
          <span>Égalité : tirs au but</span>
          <input className="input input--tiny" inputMode="numeric" value={p1} onChange={(e) => setP1(e.target.value.replace(/\D/g, '').slice(0, 2))} aria-label="Tirs au but joueur 1" />
          <span>–</span>
          <input className="input input--tiny" inputMode="numeric" value={p2} onChange={(e) => setP2(e.target.value.replace(/\D/g, '').slice(0, 2))} aria-label="Tirs au but joueur 2" />
        </div>
      )}
      <div className="amatch__actions">
        {blocked && ready ? (
          <p className="muted small">{blocked}</p>
        ) : !ready ? (
          <p className="muted small">En attente des résultats précédents.</p>
        ) : (
          <>
            {!m.done && (
              <button type="button" className={`btn btn--sm ${m.live ? 'btn--live' : 'btn--ghost'}`} onClick={() => act(`/matches/${m.id}/live`, { live: !m.live })}>
                <Radio size={14} aria-hidden /> {m.live ? 'En direct' : 'Lancer en direct'}
              </button>
            )}
            {m.done && (
              <ConfirmButton className="btn btn--ghost btn--sm" confirmLabel="Effacer le score ?" onConfirm={() => act(`/matches/${m.id}/clear`).then(() => (setS1(''), setS2(''), setP1(''), setP2('')))}>
                <Eraser size={14} aria-hidden /> Effacer
              </ConfirmButton>
            )}
            <button type="button" className="btn btn--gold btn--sm" disabled={s1 === '' || s2 === '' || (m.done && !dirty) || (tie && (p1 === '' || p2 === '' || p1 === p2))} onClick={submit}>
              <Check size={14} aria-hidden /> {m.done ? 'Corriger' : 'Valider le score'}
            </button>
          </>
        )}
      </div>
    </li>
  );
}
