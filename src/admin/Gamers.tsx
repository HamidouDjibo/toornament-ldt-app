import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Search, Trash2, UserPlus, X } from 'lucide-react';
import type { Player } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { plural } from '../lib/format.ts';
import { Avatar, ConfirmButton, Empty, SectionTitle } from '../components/ui.tsx';

export function usePlayersAdmin() {
  const [players, setPlayers] = useState<Player[] | null>(null);
  const reload = useCallback(() => {
    api<{ players: Player[] }>('/api/admin/players').then((r) => setPlayers(r.players));
  }, []);
  useEffect(reload, [reload]);
  return { players, reload };
}

/** Ajout rapide : un pseudo, ou une liste collée (un pseudo par ligne). */
export function QuickAdd({ onAdded }: { onAdded: (added: Player[]) => void }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const lines = text.split(/\r?\n|,|;/).map((s) => s.trim()).filter(Boolean);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!lines.length) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ added: Player[]; skipped: string[] }>('/api/admin/players', { body: { pseudos: lines } });
      onAdded(r.added);
      setText('');
      setMsg({
        tone: r.skipped.length ? 'err' : 'ok',
        text: `${plural(r.added.length, 'gamer ajouté', 'gamers ajoutés')}${r.skipped.length ? ` · déjà existant(s) : ${r.skipped.join(', ')}` : ''}`,
      });
    } catch (err) {
      setMsg({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="quick-add" onSubmit={submit}>
      <label className="field">
        <span>Ajouter des gamers</span>
        <textarea
          className="input"
          rows={lines.length > 1 ? 5 : 2}
          placeholder={'Un pseudo par ligne — vous pouvez coller toute la liste d’inscription'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="quick-add__foot">
        {msg && <p className={msg.tone === 'ok' ? 'form-ok' : 'form-error'}>{msg.text}</p>}
        <button className="btn btn--gold" disabled={busy || !lines.length}>
          <UserPlus size={16} aria-hidden /> {lines.length > 1 ? `Ajouter ${lines.length} gamers` : 'Ajouter'}
        </button>
      </div>
    </form>
  );
}

function PlayerRow({ p, onChange }: { p: Player; onChange: () => void }) {
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ pseudo: p.pseudo, name: p.name ?? '', team: p.team ?? '', phone: p.phone ?? '' });
  const [err, setErr] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/api/admin/players/${p.id}`, { method: 'PATCH', body: form });
      setEdit(false);
      setErr(null);
      onChange();
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };
  const remove = async () => {
    try {
      await api(`/api/admin/players/${p.id}`, { method: 'DELETE' });
      onChange();
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };
  if (edit)
    return (
      <li className="prow prow--edit">
        <form onSubmit={save} className="prow__form">
          <input className="input" aria-label="Pseudo" value={form.pseudo} onChange={(e) => setForm({ ...form, pseudo: e.target.value })} required />
          <input className="input" aria-label="Nom complet" placeholder="Nom complet" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input" aria-label="Équipe" placeholder="Équipe / club" value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} />
          <input className="input" aria-label="Téléphone" placeholder="Téléphone (privé)" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <div className="prow__actions">
            <button className="btn btn--gold btn--sm">
              <Check size={14} aria-hidden /> Enregistrer
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEdit(false)}>
              <X size={14} aria-hidden /> Annuler
            </button>
          </div>
        </form>
        {err && <p className="form-error">{err}</p>}
      </li>
    );
  return (
    <li className="prow">
      <Avatar player={p} size={32} />
      <span className="prow__id">
        <strong>{p.pseudo}</strong>
        <small>{[p.name, p.team, p.phone].filter(Boolean).join(' · ') || 'Aucune info complémentaire'}</small>
      </span>
      <button type="button" className="icon-btn" onClick={() => setEdit(true)} aria-label={`Modifier ${p.pseudo}`}>
        <Pencil size={16} />
      </button>
      <ConfirmButton className="icon-btn icon-btn--danger" confirmLabel="Supprimer ?" onConfirm={remove}>
        <Trash2 size={16} aria-label={`Supprimer ${p.pseudo}`} />
      </ConfirmButton>
      {err && <p className="form-error prow__err">{err}</p>}
    </li>
  );
}

export function GamersAdmin() {
  const { players, reload } = usePlayersAdmin();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (players ?? [])
      .filter((p) => !n || [p.pseudo, p.name, p.team, p.phone].some((v) => v?.toLowerCase().includes(n)))
      .sort((a, b) => a.pseudo.localeCompare(b.pseudo));
  }, [players, q]);
  return (
    <main className="container page stack">
      <SectionTitle>Gamers · {players?.length ?? '…'}</SectionTitle>
      <p className="muted">Le registre des gamers sert pour tous les tournois. Le téléphone reste privé : il n’est jamais affiché côté public.</p>
      <div className="panel panel--pad">
        <QuickAdd onAdded={reload} />
      </div>
      <label className="search">
        <Search aria-hidden />
        <input type="search" placeholder="Rechercher un gamer…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un gamer" />
      </label>
      {players && !list.length ? (
        <Empty title={q ? 'Aucun résultat' : 'Aucun gamer enregistré'}>{!q && <p>Collez la liste des inscrits ci-dessus pour commencer.</p>}</Empty>
      ) : (
        <ul className="prows">
          {list.map((p) => (
            <PlayerRow key={p.id} p={p} onChange={reload} />
          ))}
        </ul>
      )}
    </main>
  );
}
