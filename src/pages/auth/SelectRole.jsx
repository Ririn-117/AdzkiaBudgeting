import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  Landmark,
  Loader2,
  LogOut,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLES, ROLE_HOME, ROLE_LABELS } from '../../constants/roles';
import { INSTITUTION_NAME, LOGO_SRC } from '../../config/appConfig';
import './Login.css';

const ROLE_META = {
  [ROLES.UNIT_PRODI]: {
    desc: 'Pengusulan anggaran RKAT, pencairan dana, dan pelaporan LPJ unit/prodi.',
    icon: Building2,
  },
  [ROLES.BKPU]: {
    desc: 'Verifikasi administrasi pengajuan, kepatuhan SBM, dan audit LPJ.',
    icon: ClipboardCheck,
  },
  [ROLES.WAKIL_REKTOR_2]: {
    desc: 'Otorisasi persetujuan usulan RKAT dan penerbitan SK anggaran.',
    icon: UserCheck,
  },
  [ROLES.YAYASAN]: {
    desc: 'Pengawasan likuiditas kas dan otorisasi pencairan dana SP2D.',
    icon: Wallet,
  },
  [ROLES.BENDAHARA_KAMPUS]: {
    desc: 'Rekapitulasi pencairan anggaran kampus dan ACC pencairan dana unit.',
    icon: Wallet,
  },
  [ROLES.REKTOR]: {
    desc: 'Pemantauan eksekutif konsolidasi anggaran universitas (read-only).',
    icon: Crown,
  },
  [ROLES.ADMINISTRATOR]: {
    desc: 'Pengelolaan pengguna, hak akses peran, master data, dan audit sistem.',
    icon: ShieldCheck,
  },
};

function Logo({ size = 48 }) {
  if (LOGO_SRC) {
    return <img src={LOGO_SRC} alt={`Logo ${INSTITUTION_NAME}`} style={{ height: size }} />;
  }
  return (
    <div className="logo-box" style={{ width: size, height: size }}>
      <Landmark size={size * 0.5} />
    </div>
  );
}

export default function SelectRole() {
  const { isAuthenticated, user, roles, selectRole, logout } = useAuth();
  const navigate = useNavigate();

  const [chosen, setChosen] = useState(() => roles[0] || user?.role || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const handleContinue = async (e) => {
    e.preventDefault();
    if (!chosen) {
      setError('Silakan pilih salah satu peran yang tersedia.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const updatedUser = await selectRole(chosen);
      navigate(ROLE_HOME[updatedUser.role] ?? '/dashboard', { replace: true });
    } catch (err) {
      setError(err?.message || 'Gagal memilih peran. Silakan coba lagi.');
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <header className="topbar">
        <Landmark size={22} />
        <span>UNIVERSITAS ADZKIA</span>
      </header>

      <main className="login-main">
        <div className="login-card" style={{ maxWidth: 480 }}>
          <div className="card-brand">
            <Logo size={48} />
            <div>
              <h3>{INSTITUTION_NAME}</h3>
              <p>Sistem Informasi Pengelolaan Anggaran</p>
            </div>
          </div>

          <h1 className="card-title">Pilih Peran Akses</h1>
          <p className="card-subtitle">
            Halo, <b>{user?.name}</b> ({user?.email}). Pilih peran yang telah ditetapkan Administrator untuk akun Anda.
          </p>

          <form className="login-form" onSubmit={handleContinue}>
            {error && (
              <div className="alert-error" role="alert">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {roles.map((r) => {
                const meta = ROLE_META[r] || { desc: 'Akses modul E-Budgeting.', icon: ShieldCheck };
                const Icon = meta.icon;
                const active = chosen === r;
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={submitting}
                    onClick={() => setChosen(r)}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.85rem',
                      width: '100%',
                      textAlign: 'left',
                      padding: '0.9rem 1rem',
                      borderRadius: 12,
                      border: active ? '2px solid #7a0c16' : '1.5px solid #e2e8f0',
                      background: active ? '#fdf2f4' : '#f8fafc',
                      cursor: submitting ? 'not-allowed' : 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <span
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        flexShrink: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: active ? '#7a0c16' : '#e2e8f0',
                        color: active ? '#ffffff' : '#334155',
                      }}
                    >
                      <Icon size={19} />
                    </span>
                    <span style={{ flex: 1 }}>
                      <strong style={{ display: 'block', fontSize: '0.95rem', color: '#0f172a' }}>
                        {ROLE_LABELS[r] || r}
                      </strong>
                      <span style={{ display: 'block', fontSize: '0.78rem', color: '#475569', marginTop: 2, lineHeight: 1.4 }}>
                        {meta.desc}
                      </span>
                    </span>
                    {active && <CheckCircle2 size={20} color="#7a0c16" style={{ flexShrink: 0, marginTop: 2 }} />}
                  </button>
                );
              })}
            </div>

            <button type="submit" className="btn-primary" disabled={submitting || !chosen}>
              {submitting ? (
                <>
                  <Loader2 size={18} className="spin" /> Membuka Dashboard...
                </>
              ) : (
                <>
                  Masuk sebagai {ROLE_LABELS[chosen] || 'Peran Terpilih'} <ArrowRight size={18} />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              disabled={submitting}
              style={{
                width: '100%',
                padding: '0.7rem',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontWeight: 600,
                fontSize: '0.88rem',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
              }}
            >
              <LogOut size={16} /> Keluar / Ganti Akun
            </button>
          </form>

          <div className="card-chip">Hak akses peran dikelola oleh Administrator &bull; {INSTITUTION_NAME}</div>
        </div>
      </main>

      <footer className="page-footer">
        &copy; {new Date().getFullYear()} {INSTITUTION_NAME}. Biro Administrasi Perencanaan &amp; Keuangan (BAPK).
      </footer>
    </div>
  );
}
