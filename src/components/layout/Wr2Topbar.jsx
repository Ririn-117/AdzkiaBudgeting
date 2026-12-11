/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { Menu, User } from 'lucide-react';
import { WR2 } from '../../data/wr2Data';
import UserAvatar from '../ui/UserAvatar';

export default function Wr2Topbar({ onMenuClick }) {
  return (
    <header className="topbar-app">
      <button className="menu-btn" onClick={onMenuClick} aria-label="Buka menu"><Menu size={22} /></button>
      <span className="bk-chip"><i className="bk-live-dot" /> Sinkronisasi Real-time Aktif</span>
      <div className="topbar-spacer" />
      <div className="user-chip">
        <div className="user-meta bk-right"><strong>{WR2.name}</strong><span>{WR2.role}</span></div>
        <UserAvatar className="avatar maroon"><User size={18} /></UserAvatar>
      </div>
    </header>
  );
}