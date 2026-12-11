/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { loginRequest, selectRoleRequest, logoutRequest, getMeRequest } from '../services/authService';
import { saveSession, getSession, clearSession } from '../utils/authStorage';

const AuthContext = createContext(null);

// Sesi lama dari versi mock (token palsu) tidak valid di backend -> buang.
function loadInitialSession() {
  const s = getSession();
  if (!s?.token || String(s.token).startsWith('mock-token-')) {
    clearSession();
    return null;
  }
  return s;
}

function isRemembered() {
  try {
    return Boolean(localStorage.getItem('ebudgeting_session'));
  } catch {
    return false;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadInitialSession);

  // Validasi token tersimpan ke backend saat aplikasi dibuka.
  useEffect(() => {
    const current = getSession();
    if (!current?.token) return undefined;
    let cancelled = false;

    getMeRequest()
      .then((data) => {
        if (cancelled || !data?.user) return;
        const latest = getSession();
        const next = {
          token: latest?.token || current.token,
          user: data.user,
          roleSelected: latest?.roleSelected !== false,
        };
        saveSession(next, isRemembered());
        setSession(next);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401 || err?.status === 403) {
          clearSession();
          setSession(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async ({ identifier, password, remember }) => {
    const result = await loginRequest({ identifier, password });
    const next = { ...result, roleSelected: false };
    saveSession(next, remember);
    setSession(next);
    return next.user;
  }, []);

  const selectRole = useCallback(async (role) => {
    const result = await selectRoleRequest(role);
    const next = { ...result, roleSelected: true };
    saveSession(next, isRemembered());
    setSession(next);
    return next.user;
  }, []);

  // Perbarui sebagian data user (mis. foto profil) agar sidebar/topbar ikut berubah.
  const updateUser = useCallback((patch) => {
    setSession((prev) => {
      if (!prev?.user) return prev;
      const next = { ...prev, user: { ...prev.user, ...patch } };
      saveSession(next, isRemembered());
      return next;
    });
  }, []);

  const logout = useCallback(() => {
    if (getSession()?.token) {
      logoutRequest().catch(() => {});
    }
    clearSession();
    setSession(null);
  }, []);

  const value = useMemo(() => {
    const user = session?.user ?? null;
    const roles = Array.isArray(user?.roles) && user.roles.length > 0
      ? user.roles
      : user?.role
        ? [user.role]
        : [];
    return {
      user,
      roles,
      token: session?.token ?? null,
      isAuthenticated: Boolean(session?.token),
      roleSelected: Boolean(session?.token) && session?.roleSelected !== false,
      login,
      selectRole,
      logout,
      updateUser,
    };
  }, [session, login, selectRole, logout, updateUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
