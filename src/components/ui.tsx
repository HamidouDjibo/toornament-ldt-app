import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import type { PublicPlayer } from '../../shared/types.ts';
import { initials, toneOf } from '../lib/format.ts';
import { useOnline } from '../lib/api.ts';

export function Avatar({ player, size = 32 }: { player?: PublicPlayer | null; size?: number }) {
  if (!player) return <span className="avatar avatar--empty" style={{ width: size, height: size }} aria-hidden />;
  return (
    <span
      className={`avatar avatar--${toneOf(player.id)}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden
    >
      {initials(player.pseudo)}
    </span>
  );
}

export function Badge({ tone = 'muted', children }: { tone?: 'live' | 'gold' | 'muted' | 'blue' | 'red' | 'out'; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function LiveBadge() {
  return (
    <span className="badge badge--live">
      <span className="live-dot" aria-hidden />
      Direct
    </span>
  );
}

/** Bande de motifs géométriques (chevrons et losanges), reprise de l'affiche. */
export function KenteBand({ className = '' }: { className?: string }) {
  return <div className={`kente ${className}`} aria-hidden />;
}

export function Slashes() {
  return (
    <span className="slashes" aria-hidden>
      <i />
      <i />
      <i />
    </span>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="section-title">
      <h2>
        <Slashes />
        {children}
      </h2>
      {action}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty__icon">{icon}</div>}
      <p className="empty__title">{title}</p>
      {children && <div className="empty__body">{children}</div>}
    </div>
  );
}

/** Bouton à double confirmation (évite les fenêtres modales pour les actions destructrices). */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = 'Confirmer ?',
  className = 'btn btn--ghost',
  disabled,
}: {
  onConfirm: () => void;
  children: ReactNode;
  confirmLabel?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${className} ${armed ? 'is-armed' : ''}`}
      disabled={disabled}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}

export function ConnectionDot() {
  const online = useOnline();
  return (
    <span className={`conn ${online ? 'is-on' : ''}`} title={online ? 'Mises à jour en direct' : 'Reconnexion…'}>
      <span className="conn__dot" aria-hidden />
      <span className="conn__label">{online ? 'En direct' : 'Reconnexion…'}</span>
    </span>
  );
}

export function Skeleton({ h = 120 }: { h?: number }) {
  return <div className="skeleton" style={{ height: h }} aria-hidden />;
}

export function PageLoader() {
  return (
    <div className="container page-loader">
      <Skeleton h={220} />
      <Skeleton h={140} />
      <Skeleton h={140} />
    </div>
  );
}

/** Nombre qui « claque » quand il change (scores). */
export function PopNumber({ value }: { value: number | null | undefined }) {
  return (
    <motion.span
      key={value ?? 'x'}
      className="pop-number"
      initial={{ scale: 1.6, opacity: 0, filter: 'blur(4px)' }}
      animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
    >
      {value ?? '–'}
    </motion.span>
  );
}
