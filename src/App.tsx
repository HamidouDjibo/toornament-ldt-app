import { Link, Outlet, Route, Routes, useLocation } from 'react-router';
import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import { FeaturedPage, TournamentRoute, TournamentsPage } from './pages/TournamentPage.tsx';
import { AdminLayout } from './admin/AdminLayout.tsx';
import { Dashboard } from './admin/Dashboard.tsx';
import { GamersAdmin } from './admin/Gamers.tsx';
import { TournamentAdmin } from './admin/TournamentAdmin.tsx';
import { UsersAdmin } from './admin/Users.tsx';
import { ConnectionDot, Empty, KenteBand } from './components/ui.tsx';

function Shell() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0 });
  }, [pathname]);
  return (
    <>
      <div className="app-bg" aria-hidden />
      <header className="site-header">
        <div className="container site-header__inner">
          <Link to="/" className="brand" aria-label="Accueil">
            <Crown className="brand__mark" aria-hidden />
            <span className="brand__name">
              L’Arène <em>des Titans</em>
            </span>
          </Link>
          <div className="site-header__right">
            <ConnectionDot />
            <Link to="/tournois" className="header-link">
              Tournois
            </Link>
            <Link to="/admin" className="header-link header-link--icon" aria-label="Espace organisateur">
              <ShieldCheck aria-hidden />
            </Link>
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="site-footer">
        <KenteBand />
        <div className="container site-footer__inner">
          <img className="site-footer__orgs" src="/organisateurs.png" alt="Arena Gaming × Addict’ive" width={460} height={120} loading="lazy" />
          <p className="site-footer__label">Partenaires</p>
          <div className="site-footer__sponsors">
            <div className="site-footer__partners">
              <img src="/partenaires.png" alt="Partenaires : La Légion des Titans, Robert’s Hôtel, Afrikan Skill" width={724} height={112} loading="lazy" />
            </div>
            <img className="site-footer__lmj" src="/sponsor-lmj.webp" alt="Les Maîtres du Jeu Esport (LMJ)" width={400} height={400} loading="lazy" />
          </div>
          <p className="muted small">Ils entrent tous. Un seul repart couronné.</p>
        </div>
      </footer>
    </>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<FeaturedPage />} />
          <Route path=":tab" element={<FeaturedPageGuard />} />
          <Route path="t/:id" element={<TournamentRoute />} />
          <Route path="t/:id/:tab" element={<TournamentRoute />} />
          <Route path="tournois" element={<TournamentsPage />} />
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="gamers" element={<GamersAdmin />} />
            <Route path="organisateurs" element={<UsersAdmin />} />
            <Route path="t/:id" element={<TournamentAdmin />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </MotionConfig>
  );
}

const PUBLIC_TABS = ['poules', 'finale', 'gamers', 'reglement'];

function FeaturedPageGuard() {
  const { pathname } = useLocation();
  return PUBLIC_TABS.includes(pathname.slice(1)) ? <FeaturedPage /> : <NotFound />;
}

function NotFound() {
  return (
    <main className="container page">
      <Empty title="Page introuvable">
        <Link className="btn btn--gold" to="/">
          Retour au tournoi
        </Link>
      </Empty>
    </main>
  );
}
