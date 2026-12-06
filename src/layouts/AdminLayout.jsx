/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import AdminSidebar from '../components/layout/AdminSidebar';
import AdminTopbar from '../components/layout/AdminTopbar';
import { ToastProvider } from '../components/ui/Toast';
import { useAuth } from '../context/AuthContext';
import './layout.css';
import '../components/ui/ui.css';
import '../pages/admin/admin.css';

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <ToastProvider>
      <div className="app-shell">
        <AdminSidebar
          user={user}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onLogout={logout}
        />
        <div className="app-main">
          <AdminTopbar user={user} onMenuClick={() => setSidebarOpen(true)} />
          <main className="app-content">
            <Outlet />
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
