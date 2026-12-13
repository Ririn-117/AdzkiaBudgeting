import {useActivePeriod} from '../reports/useActivePeriod';
import { NavLink } from 'react-router-dom';
import { CalendarDays, Landmark, LogOut, X } from 'lucide-react';
import { UNIT_MENU } from '../../constants/unitMenu';
import { ROLE_LABELS } from '../../constants/roles';
import { LOGO_SRC } from '../../config/appConfig';
import { unitIdentity } from '../../utils/unitIdentity';
import { useNotifications } from '../../context/NotificationContext';
import UserAvatar from '../ui/UserAvatar';

export default function Sidebar({ user, open, onClose, onLogout }) {
  const period = useActivePeriod();
  const { unreadCount } = useNotifications();
  const identity = unitIdentity(user);

  console.log('UNIT_MENU length:', UNIT_MENU?.length);
  console.log('UNIT_MENU content:', UNIT_MENU);

  return (
    <>
      <div className={`sidebar-backdrop ${open ? 'show' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-brand">
          {LOGO_SRC ? (
            <img src={LOGO_SRC} alt="Logo Universitas Adzkia" className="sidebar-logo-img" />
          ) : (
            <div className="sidebar-logo">
              <Landmark size={20} />
            </div>
          )}
          <div>
            <strong>E-Budgeting</strong>
            <span>Univ. Adzkia Padang</span>
          </div>
          <button className="sidebar-close" onClick={onClose} aria-label="Tutup menu">
            <X size={20} />
          </button>
        </div>

        <div className="period-badge">
          <CalendarDays size={15} />
          <span>{period?.label || 'Tidak ada periode aktif'}</span>{period&&<em>Aktif</em>}
        </div>

        <nav className="sidebar-nav">
          {UNIT_MENU && UNIT_MENU.length ? (
            UNIT_MENU.map((group, i) => (
              <div key={group.heading ?? i} className="nav-group">
                {group.heading && <p className="nav-heading">{group.heading}</p>}
                {group.items.map(({ label, to, icon: Icon, end, showBadge }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `nav-link ${group.indent ? 'indent' : ''} ${isActive ? 'active' : ''}`
                    }
                  >
                    <Icon size={18} />
                    <span>{label}</span>
                    {showBadge && unreadCount > 0 && <b className="nav-badge">{unreadCount}</b>}
                  </NavLink>
                ))}
              </div>
            ))
          ) : (
            <p className="nav-empty">Menu tidak tersedia</p>
          )}
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-user-top">
            <UserAvatar className="avatar">{identity.initial}</UserAvatar>
            <div>
              <strong>{identity.name}</strong>
              <span>{identity.unitLabel}</span>
            </div>
          </div>
          <div className="sidebar-user-bottom">
            <span className="role-tag">{ROLE_LABELS[user?.role]?.replace(' / ', '/')}</span>
            <button onClick={onLogout}>
              <LogOut size={14} /> Keluar
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
