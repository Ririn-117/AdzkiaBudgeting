import {useActivePeriod} from '../reports/useActivePeriod';
import { AlarmClock, ArrowLeftRight, ChevronRight, Landmark, Menu } from 'lucide-react';
import { ROLE_LABELS } from '../../constants/roles';
import { unitIdentity } from '../../utils/unitIdentity';
import UserAvatar from '../ui/UserAvatar';

export default function Topbar({ user, onMenuClick }) {
  const period = useActivePeriod();
  const identity = unitIdentity(user);

  return (
    <header className="topbar-app">
      <button className="menu-btn" onClick={onMenuClick} aria-label="Buka menu">
        <Menu size={22} />
      </button>

      <div className="crumb" title={[identity.faculty, identity.unitName].filter(Boolean).join(' / ')}>
        <Landmark size={16} />
        <span className="crumb-faculty">{identity.faculty || 'Universitas Adzkia'}</span>
        <ChevronRight size={14} className="crumb-sep" />
        <strong>{identity.unitLabel}</strong>
      </div>

      <div className="topbar-spacer" />

      <div className="deadline-chip">
        <AlarmClock size={18} />
        <div>
          <strong>Batas Pengajuan: {period?.submission_end_date || period?.rkat_deadline || 'Belum ditetapkan'}</strong>
        </div>
      </div>

      <div className="role-chip">
        <ArrowLeftRight size={14} />
        Peran: <strong>{ROLE_LABELS[user?.role]?.replace(' / ', '/')}</strong>
      </div>

      <div className="user-chip">
        <UserAvatar className="avatar">{identity.initial}</UserAvatar>
        <div className="user-meta">
          <strong>{identity.name}</strong>
          <span>{identity.unitMeta}</span>
        </div>
      </div>
    </header>
  );
}