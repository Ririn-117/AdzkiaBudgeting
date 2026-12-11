import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import BendaharaSidebar from '../components/layout/BendaharaSidebar';
import BendaharaTopbar from '../components/layout/BendaharaTopbar';
import { ToastProvider } from '../components/ui/Toast';
import { useAuth } from '../context/AuthContext';
import './layout.css';
import '../components/ui/ui.css';
import '../pages/admin/admin.css';

export default function BendaharaLayout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <ToastProvider>
      <div className="app-shell">
        <BendaharaSidebar
          user={user}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onLogout={logout}
        />
        <div className="app-main">
          <BendaharaTopbar user={user} onMenuClick={() => setSidebarOpen(true)} />
          <main className="app-content">
            <Outlet />
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
