/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { User, Mail, Phone, MapPin, Award, Home, Laptop, Smartphone } from 'lucide-react';
import { useYayasan } from '../../context/YayasanContext';
import { BASE } from '../../data/yayasanData';
import { useToast } from '../../components/ui/Toast';
import { fetchSessionsRequest, getMeRequest, revokeSessionRequest } from '../../services/authService';

export default function YayasanProfil() {
  const toast = useToast();
  const { yayasanInfo } = useYayasan();
  const [me, setMe] = useState(null);
  const [profileErr, setProfileErr] = useState('');
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsErr, setSessionsErr] = useState('');
  const [revokingId, setRevokingId] = useState(null);

  useEffect(() => {
    let active = true;
    getMeRequest()
      .then((res) => {
        if (!active || !res?.user) return;
        setMe(res.user);
        setProfileErr('');
      })
      .catch((err) => {
        if (active) setProfileErr(err?.message || 'Gagal memuat profil dari server.');
      });

    setSessionsLoading(true);
    fetchSessionsRequest()
      .then((list) => {
        if (!active) return;
        setSessions(list);
        setSessionsErr('');
      })
      .catch((err) => {
        if (active) setSessionsErr(err?.message || 'Gagal memuat daftar sesi perangkat.');
      })
      .finally(() => {
        if (active) setSessionsLoading(false);
      });

    return () => { active = false; };
  }, []);

  const revokeSession = async (s) => {
    if (revokingId) return;
    setRevokingId(s.id);
    try {
      await revokeSessionRequest(s.id);
      setSessions((prev) => prev.filter((x) => x.id !== s.id));
      toast.push(`Perangkat "${s.device}" dikeluarkan.`);
    } catch (err) {
      toast.push(err?.message || 'Gagal mengeluarkan perangkat.', 'error');
    } finally {
      setRevokingId(null);
    }
  };

  const displayName = me?.name || yayasanInfo.name;
  const displayEmail = me?.email || yayasanInfo.email;
  const displayPhone = me?.phone || yayasanInfo.phone;

  return (
    <div className="yys-page">
      <div className="yys-header-area">
        <div className="yys-breadcrumb">
          <Link to={BASE}>
            <Home size={14} style={{ verticalAlign: 'middle', marginRight: 2 }} /> Beranda
          </Link>
          <span>/</span>
          <Link to={`${BASE}/profil`}>Sistem</Link>
          <span>/</span>
          <span className="active">Profil Saya</span>
        </div>
        <h1 className="yys-title">Profil Otorisator Utama Yayasan</h1>
      </div>

      {profileErr && (
        <div className="yys-table-card" style={{ padding: '0.85rem 1.25rem', borderLeft: '4px solid #b4121f', color: '#991b1b', marginBottom: '1rem' }}>
          {profileErr}
        </div>
      )}

      <div className="yys-table-card" style={{ padding: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1.5rem', marginBottom: '1.5rem' }}>
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: '50%',
              background: '#450a0a',
              color: '#fca5a5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <User size={42} />
          </div>

          <div>
            <span className="yys-pill-badge red">{yayasanInfo.tag}</span>
            <h2 style={{ margin: '0.4rem 0 0.2rem', fontSize: '1.35rem', color: '#0f172a' }}>
              {displayName}
            </h2>
            <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
              {yayasanInfo.position} • {yayasanInfo.role}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.25rem', fontSize: '0.82rem' }}>
          <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <span style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Mail size={15} /> Alamat Email Resmi:
            </span>
            <strong>{displayEmail}</strong>
          </div>

          <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <span style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Phone size={15} /> Kontak Telepon / Sekretariat:
            </span>
            <strong>{displayPhone}</strong>
          </div>

          <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 8, border: '1px solid #e2e8f0', gridColumn: 'span 2' }}>
            <span style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <MapPin size={15} /> Ruang Kantor / Sekretariat Yayasan:
            </span>
            <strong>{yayasanInfo.office}</strong>
          </div>

          <div style={{ background: '#eff6ff', padding: '1rem', borderRadius: 8, border: '1px solid #bfdbfe', gridColumn: 'span 2' }}>
            <span style={{ color: '#1d4ed8', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontWeight: 700 }}>
              <Award size={16} /> Wewenang Otorisasi Anggaran:
            </span>
            <p style={{ margin: 0, color: '#1e3a8a', fontSize: '0.78rem', lineHeight: 1.45 }}>
              Berdasarkan Statuta Yayasan Pendidikan Adzkia TA 2024/2025, Ketua Pengurus Yayasan memiliki hak otorisasi tunggal atas pengeluaran anggaran di atas batas ambang operasional rektorat, investasi sarana prasarana strategis, belanja modal universitas, serta disposisi perbankan via BSI Cash Management.
            </p>
          </div>
        </div>

        <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', color: '#0f172a' }}>Sesi Perangkat Aktif</h3>
          {sessionsErr && <p style={{ color: '#b4121f', fontSize: '0.82rem' }}>{sessionsErr}</p>}
          {sessionsLoading && sessions.length === 0 && <p style={{ color: '#64748b', fontSize: '0.82rem' }}>Memuat sesi perangkat...</p>}
          {!sessionsLoading && !sessionsErr && sessions.length === 0 && <p style={{ color: '#64748b', fontSize: '0.82rem' }}>Tidak ada sesi aktif tercatat.</p>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {sessions.map((s) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {s.current ? <Laptop size={20} color="#1e40af" /> : <Smartphone size={20} color="#64748b" />}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem', color: '#0f172a' }}>
                      {s.device} {Boolean(s.current) && <span className="yys-pill-badge green" style={{ marginLeft: 6 }}>Sesi Ini</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      IP: {s.ip_address || '-'} • Aktif: {s.last_active_at || s.created_at}
                    </div>
                  </div>
                </div>
                {!s.current && (
                  <button
                    type="button"
                    className="yys-btn-outline"
                    disabled={revokingId === s.id}
                    onClick={() => revokeSession(s)}
                  >
                    {revokingId === s.id ? 'Mengeluarkan...' : 'Keluarkan'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
