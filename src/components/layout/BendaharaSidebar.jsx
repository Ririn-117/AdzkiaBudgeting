import { NavLink } from 'react-router-dom';
import { CalendarDays, Landmark, LogOut, Wallet, X } from 'lucide-react';
import { BENDAHARA_MENU } from '../../constants/bendaharaMenu';
import { LOGO_SRC } from '../../config/appConfig';

export default function BendaharaSidebar({ user, open, onClose, onLogout }) {
  return (
    <>
      <div className={`sidebar-backdrop ${open ? 'show' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-brand">
          {LOGO_SRC ? (
            <img src={LOGO_SRC} alt="Logo Universitas Adzkia" className="sidebar-logo-img" />
          ) : (
            <div className="sidebar-logo"><Landmark size={20} /></div>
          )}
          <div><strong>Bendahara Kampus</strong><span>Universitas Adzkia</span></div>
          <button className="sidebar-close" onClick={onClose} aria-label="Tutup menu"><X size={20} /></button>
        </div>

        <div className="period-badge">
          <CalendarDays size={15} /><span>Rekap & ACC</span><em>Kas Kampus</em>
        </div>

        <nav className="sidebar-nav">
          {BENDAHARA_MENU.map((group, i) => (
            <div key={group.heading ?? i} className="nav-group">
              {group.heading && <p className="nav-heading">{group.heading}</p>}
              {group.items.map(({ label, to, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={onClose}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={18} /><span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-user-top">
            <div className="avatar">{(user?.name ?? 'B').trim()[0]?.toUpperCase()}</div>
            <div><strong>{user?.name ?? 'Bendahara Kampus'}</strong><span>Bendahara Umum Kampus</span></div>
          </div>
          <div className="sidebar-user-bottom">
            <span className="role-tag"><Wallet size={12} /> Bendahara</span>
            <button onClick={onLogout}><LogOut size={14} /> Keluar</button>
          </div>
        </div>
      </aside>
    </>
  );
}
