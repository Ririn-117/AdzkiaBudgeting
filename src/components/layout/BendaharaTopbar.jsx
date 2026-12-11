import { ChevronRight, Menu, Wallet } from 'lucide-react';
import { ROLE_LABELS } from '../../constants/roles';

export default function BendaharaTopbar({ user, onMenuClick }) {
  const initial = (user?.name ?? 'B').trim()[0]?.toUpperCase();
  return (
    <header className="topbar-app">
      <button className="menu-btn" onClick={onMenuClick} aria-label="Buka menu"><Menu size={22} /></button>
      <div className="crumb">
        <Wallet size={16} />
        <span className="crumb-faculty">Keuangan Kampus</span>
        <ChevronRight size={14} className="crumb-sep" />
        <strong>Bendahara Kampus</strong>
      </div>
      <div className="topbar-spacer" />
      <div className="role-chip">Fokus: <strong>Rekap Pencairan & ACC</strong></div>
      <div className="user-chip">
        <div className="avatar">{initial}</div>
        <div className="user-meta">
          <strong>{user?.name ?? 'Bendahara Kampus'}</strong>
          <span>{ROLE_LABELS[user?.role] ?? 'Bendahara Kampus'}</span>
        </div>
      </div>
    </header>
  );
}
