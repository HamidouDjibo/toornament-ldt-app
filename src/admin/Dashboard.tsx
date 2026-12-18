import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus, Star } from 'lucide-react';
import { api, useTournamentList, type TournamentView } from '../lib/api.ts';
import { plural } from '../lib/format.ts';
import { Badge, PageLoader, SectionTitle } from '../components/ui.tsx';

const STATUS = { draft: 'Préparation', groups: 'Poules en cours', knockout: 'Phase finale', finished: 'Terminé' } as const;

export function Dashboard() {
  const { list } = useTournamentList();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!list) return <PageLoader />;
  const create = async () => {
    setBusy(true);
    try {
      const v = await api<TournamentView>('/api/admin/tournaments', { body: { name: 'Nouveau tournoi' } });
      navigate(`/admin/t/${v.tournament.id}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="container page stack">
      <SectionTitle
        action={
          <button type="button" className="btn btn--gold" onClick={create} disabled={busy}>
            <Plus size={18} aria-hidden /> Nouveau tournoi
          </button>
        }
      >
        Tournois
      </SectionTitle>
      <ul className="t-list">
        {list.map((t) => (
          <li key={t.id}>
            <Link to={`/admin/t/${t.id}`} className="t-card">
              {t.poster ? <img src={t.poster} alt="" /> : <span className="t-card__ph" aria-hidden />}
              <span className="t-card__body">
                <strong>
                  {t.name} {t.featured && <Star size={14} className="gold" aria-label="Mis en avant sur l’accueil" />}
                </strong>
                <small>
                  {STATUS[t.status]} · {plural(t.playerCount, 'gamer')} · {t.mode === 'double_elim' ? 'Double élimination' : t.mode === 'groups' ? 'Poules' : 'Mode à choisir'}
                </small>
              </span>
              {t.liveCount > 0 ? <Badge tone="live">{t.liveCount} en direct</Badge> : <Badge>{STATUS[t.status]}</Badge>}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
