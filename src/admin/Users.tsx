import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { api, useMe } from '../lib/api.ts';
import { ConfirmButton, SectionTitle } from '../components/ui.tsx';

interface U {
  id: string;
  username: string;
  createdAt: number;
}

export function UsersAdmin() {
  const { me } = useMe();
  const [users, setUsers] = useState<U[]>([]);
  const [form, setForm] = useState({ username: '', password: '' });
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const reload = useCallback(() => {
    api<{ users: U[] }>('/api/admin/users').then((r) => setUsers(r.users));
  }, []);
  useEffect(reload, [reload]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      setMsg({ tone: 'ok', text: ok });
      reload();
    } catch (err) {
      setMsg({ tone: 'err', text: (err as Error).message });
    }
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    run(() => api('/api/admin/users', { body: form }), `Compte « ${form.username} » créé.`).then(() => setForm({ username: '', password: '' }));
  };
  const changePw = (e: FormEvent) => {
    e.preventDefault();
    run(() => api('/api/admin/me/password', { body: { password: pw } }), 'Mot de passe modifié. Reconnectez-vous sur vos autres appareils.').then(() => setPw(''));
  };

  return (
    <main className="container page stack narrow">
      <SectionTitle>Organisateurs</SectionTitle>
      {msg && <p className={msg.tone === 'ok' ? 'form-ok' : 'form-error'} role="status">{msg.text}</p>}
      <ul className="prows">
        {users.map((u) => (
          <li key={u.id} className="prow">
            <span className="prow__id">
              <strong>{u.username}</strong>
              <small>{u.id === me?.id ? 'Vous' : `Créé le ${new Date(u.createdAt).toLocaleDateString('fr-FR')}`}</small>
            </span>
            {u.id !== me?.id && (
              <ConfirmButton className="icon-btn icon-btn--danger" confirmLabel="Retirer ?" onConfirm={() => run(() => api(`/api/admin/users/${u.id}`, { method: 'DELETE' }), 'Compte retiré.')}>
                <Trash2 size={16} aria-label={`Retirer ${u.username}`} />
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
      <form className="panel panel--pad stack-sm" onSubmit={add}>
        <h3 className="display-sm">Ajouter un organisateur</h3>
        <div className="row-fields">
          <label className="field">
            <span>Identifiant</span>
            <input className="input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required autoComplete="off" />
          </label>
          <label className="field">
            <span>Mot de passe (8 caractères min.)</span>
            <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} autoComplete="new-password" />
          </label>
        </div>
        <button className="btn btn--gold">
          <UserPlus size={16} aria-hidden /> Créer le compte
        </button>
      </form>
      <form className="panel panel--pad stack-sm" onSubmit={changePw}>
        <h3 className="display-sm">Changer mon mot de passe</h3>
        <label className="field">
          <span>Nouveau mot de passe</span>
          <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>
        <button className="btn btn--ghost">Mettre à jour</button>
      </form>
    </main>
  );
}
