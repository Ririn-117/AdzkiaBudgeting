import {useActivePeriod} from '../reports/useActivePeriod';
import {useAuth} from '../../context/AuthContext';
import { Calendar, Menu, User } from 'lucide-react';
import { YAYASAN } from '../../data/yayasanData';
import UserAvatar from '../ui/UserAvatar';

export default function YayasanTopbar({ onMenuClick }) {
  const period=useActivePeriod();
  const {user}=useAuth();
  return (
    <header className="topbar-app" style={{ gap: '1rem', flexWrap: 'wrap' }}>
      <button className="menu-btn" onClick={onMenuClick} aria-label="Buka menu">
        <Menu size={22} />
      </button>

      <span className="yys-topbar-pill ta">
        <Calendar size={14} /> {period?.label || 'Tidak ada periode aktif'}
      </span>

      <span className="yys-topbar-pill sync">
        <span className="green-dot" /> Data transaksi sistem
      </span>

      <div className="topbar-spacer" />

      <div className="user-chip">
        <UserAvatar
          className="avatar"
          style={{
            background: '#450a0a',
            color: '#fca5a5',
            width: 36,
            height: 36,
          }}
        >
          <User size={18} />
        </UserAvatar>
        <div className="user-meta" style={{ textAlign: 'left' }}>
          <strong style={{ fontSize: '0.82rem' }}>{user?.name || 'Yayasan'}</strong>
          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
            {user?.yayasan_category || 'Yayasan'}
          </span>
        </div>
      </div>
    </header>
  );
}
