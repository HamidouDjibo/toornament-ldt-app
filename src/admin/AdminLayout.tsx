import { useState, type FormEvent } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { KeyRound, LogOut, ShieldCheck, Trophy, Users, UserCog, Eye } from 'lucide-react';
import { api, logout, useMe, type Me } from '../lib/api.ts';
import { KenteBand, PageLoader } from '../components/ui.tsx';

export function AdminLayout() {
  const { me } = useMe();
  const navigate = useNavigate();
  if (me === undefined) return <PageLoader />;
  if (!me) return <Login />;
  return (
    <div className="admin">
      <nav className="admin-nav" aria-label="Organisation">
        <div className="container admin-nav__inner">
          <span className="admin-nav__who">
            <ShieldCheck aria-hidden /> {me.username}
          </span>
          <NavLink to="/admin" end className="admin-nav__link">
            <Trophy aria-hidden /> Tournois
          </NavLink>
          <NavLink to="/admin/gamers" className="admin-nav__link">
            <Users aria-hidden /> Gamers
          </NavLink>
          <NavLink to="/admin/organisateurs" className="admin-nav__link">
            <UserCog aria-hidden /> Organisateurs
          </NavLink>
          <NavLink to="/" className="admin-nav__link">
            <Eye aria-hidden /> Site public
          </NavLink>
          <button
            type="button"
            className="admin-nav__link admin-nav__logout"
            onClick={async () => {
              await logout();
              navigate('/admin');
            }}
          >
            <LogOut aria-hidden /> Déconnexion
          </button>
        </div>
      </nav>
      <Outlet />
    </div>
  );
}

function Login() {
  const { setMe } = useMe();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ user: Me }>('/api/auth/login', { body: { username, password } });
      setMe(r.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="container login">
      <motion.form className="panel login__card" onSubmit={submit} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <KenteBand className="kente--thin" />
        <div className="login__body">
          <KeyRound className="login__icon" aria-hidden />
          <h1 className="display-md">Espace organisateur</h1>
          <p className="muted">Réservé à l’équipe d’organisation. Les spectateurs n’ont pas besoin de compte.</p>
          <label className="field">
            <span>Identifiant</span>
            <input className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label className="field">
            <span>Mot de passe</span>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn--gold btn--block" disabled={busy}>
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
        </div>
      </motion.form>
    </main>
  );
}
