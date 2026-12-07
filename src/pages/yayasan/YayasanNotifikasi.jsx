/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Clock,
  CheckCircle2,
  CheckCheck,
  RefreshCw,
  Sliders,
  PenTool,
  Download,
  BarChart3,
  Copy,
  Send,
  Bell,
  Smartphone,
  Shield,
  Check,
  AlertTriangle,
  Landmark,
  MailOpen,
  Mail,
  Trash2,
} from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { useToast } from '../../components/ui/Toast';
import Modal from '../../components/ui/Modal';
import { useYayasan } from '../../context/YayasanContext';
import {
  NOTIFIKASI_KPI,
  NOTIFIKASI_BSI_CMS,
  YAYASAN,
  BASE,
} from '../../data/yayasanData';

export default function YayasanNotifikasi() {
  const toast = useToast();
  const navigate = useNavigate();
  const {
    notifs,
    notifsLoading,
    notifsError,
    refreshNotifs,
    unreadNotifCount,
    markNotificationRead,
    markAllNotificationsRead,
    removeNotification,
  } = useYayasan();

  const [activeTab, setActiveTab] = useState('all');
  const [configModal, setConfigModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const [prefs, setPrefs] = useState({
    nominalAlert: true,
    slaAlert: true,
    rekapAlert: false,
    emailCc: true,
  });

  const togglePref = (key) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopyRek = () => {
    navigator.clipboard?.writeText(NOTIFIKASI_BSI_CMS.rekNo);
    toast.push(`Nomor rekening ${NOTIFIKASI_BSI_CMS.rekNo} berhasil disalin!`, 'info');
  };

  const handleTestWa = () => {
    toast.push('Sinyal uji WhatsApp Gateway berhasil dikirimkan ke nomor terdaftar.');
  };

  const handleSavePrefs = () => {
    toast.push('Preferensi saluran notifikasi berhasil disimpan.');
  };

  const handleSyncBank = () => {
    toast.push('Sinkronisasi saldo & mutasi BSI CMS selesai diperbarui.');
  };

  const handleMarkAllRead = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await markAllNotificationsRead();
      toast.push('Semua notifikasi ditandai sebagai telah dibaca.', 'info');
    } catch (err) {
      toast.push(err?.message || 'Gagal menandai semua notifikasi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRead = async (item) => {
    try {
      await markNotificationRead(item.id, item.unread);
    } catch (err) {
      toast.push(err?.message || 'Gagal memperbarui status notifikasi.', 'error');
    }
  };

  const handleRemove = async (id) => {
    try {
      await removeNotification(id);
      toast.push('Notifikasi dihapus.');
    } catch (err) {
      toast.push(err?.message || 'Gagal menghapus notifikasi.', 'error');
    }
  };

  const pencairanCount = notifs.filter((item) => item.type === 'pencairan').length;
  const slaCount = notifs.filter((item) => item.type === 'peringatan').length;

  const filteredList = notifs.filter((item) => {
    if (activeTab === 'pencairan') return item.type === 'pencairan';
    if (activeTab === 'sla') return item.type === 'peringatan';
    if (activeTab === 'unread') return item.unread;
    return true;
  });

  return (
    <div className="yys-page">
      <div className="yys-header-area">
        <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
          SISTEM YAYASAN &gt; PUSAT NOTIFIKASI &amp; DISPATCH OTORISASI
        </div>

        <div className="yys-header-row" style={{ marginTop: '0.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <h1 className="yys-title">Otorisasi &amp; Peringatan Keuangan</h1>
            {unreadNotifCount > 0 && (
              <span className="yys-pill-badge red">{unreadNotifCount} Belum Dibaca</span>
            )}
          </div>

          <div className="yys-btn-group-header">
            <button
              type="button"
              className="yys-btn-outline"
              disabled={busy || notifs.length === 0}
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={14} /> Tandai Semua Dibaca
            </button>
            <button
              type="button"
              className="yys-btn-outline"
              onClick={handleSyncBank}
            >
              <RefreshCw size={14} /> Sinkronkan Bank
            </button>
            <button
              type="button"
              className="yys-btn-rekap"
              onClick={() => setConfigModal(true)}
            >
              <Sliders size={14} /> Konfigurasi Saluran
            </button>
          </div>
        </div>
      </div>

      <div className="yys-kpi-grid cols-3">
        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">NILAI MENUNGGU APPROVAL</span>
            <div className="yys-kpi-icon-wrap red">
              <CreditCard size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">{formatRupiah(NOTIFIKASI_KPI.nilaiMenunggu)}</div>
          <div className="yys-kpi-sub">
            <span>
              <strong>{NOTIFIKASI_KPI.pengajuanMenunggu} Pengajuan</strong> telah diverifikasi WR II
            </span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">SLA OTORISASI KASIR</span>
            <div className="yys-kpi-icon-wrap blue">
              <Clock size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">{NOTIFIKASI_KPI.slaSisaJam} Jam Sisa</div>
          <div className="yys-kpi-sub">
            <span>Batas waktu SP2D Operasional Kampus</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">DISALURKAN BSI HARI INI</span>
            <div className="yys-kpi-icon-wrap green">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">{formatRupiah(NOTIFIKASI_KPI.disalurkanHariIni)}</div>
          <div className="yys-kpi-sub" style={{ color: '#15803d' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <Check size={13} /> SP2D Wisuda BAAK Berhasil
            </span>
          </div>
        </div>
      </div>

      <div className="yys-notif-tabs-row">
        <div className="yys-notif-tabs">
          <button
            type="button"
            className={`yys-notif-tab ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            Semua Notifikasi ({notifs.length})
          </button>
          <button
            type="button"
            className={`yys-notif-tab ${activeTab === 'unread' ? 'active' : ''}`}
            onClick={() => setActiveTab('unread')}
          >
            Belum Dibaca
            <span className="yys-pill-badge red" style={{ padding: '0 0.35rem' }}>{unreadNotifCount}</span>
          </button>
          <button
            type="button"
            className={`yys-notif-tab ${activeTab === 'pencairan' ? 'active' : ''}`}
            onClick={() => setActiveTab('pencairan')}
          >
            Pencairan Kas ({pencairanCount})
          </button>
          <button
            type="button"
            className={`yys-notif-tab ${activeTab === 'sla' ? 'active' : ''}`}
            onClick={() => setActiveTab('sla')}
          >
            Peringatan Likuiditas ({slaCount})
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.72rem', color: '#64748b' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
          Auto-refresh aktif
        </div>
      </div>

      <div>
        <div>
          {notifsError && (
            <div className="yys-table-card" style={{ padding: '1rem 1.25rem', borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
              <span style={{ fontSize: '0.84rem', color: '#991b1b' }}>{notifsError?.message || 'Gagal memuat notifikasi dari server.'}</span>
              <button type="button" className="yys-btn-outline" onClick={refreshNotifs}>Muat Ulang</button>
            </div>
          )}

          {notifsLoading && notifs.length === 0 && (
            <div className="yys-table-card" style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
              Memuat notifikasi dari server...
            </div>
          )}

          {!notifsLoading && !notifsError && filteredList.length === 0 && (
            <div className="yys-table-card" style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
              Tidak ada notifikasi pada kategori ini.
            </div>
          )}

          {filteredList.map((item) => (
            <div
              key={item.id}
              className={`yys-notif-card ${item.accentBorder ? 'amber-accent' : ''}`}
              style={!item.unread ? { opacity: 0.88 } : undefined}
            >
              <div className="yys-notif-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span className={`yys-pill-badge ${item.tagTone}`}>
                    {item.tag}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>• {item.time}</span>
                  {item.unread && (
                    <span className="yys-pill-badge red">Baru</span>
                  )}
                  {item.periodBadge && (
                    <span className="yys-pill-badge blue">{item.periodBadge}</span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {item.skWr2 && (
                    <span style={{ fontSize: '0.71rem', color: '#15803d', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Check size={12} /> {item.skWr2}
                    </span>
                  )}
                  {item.slaAlert && (
                    <span style={{ fontSize: '0.71rem', color: '#b91c1c', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <AlertTriangle size={12} /> {item.slaAlert}
                    </span>
                  )}
                  {item.trxId && (
                    <span style={{ fontSize: '0.71rem', color: '#1e40af', fontWeight: 600 }}>
                      {item.trxId}
                    </span>
                  )}
                  <button
                    type="button"
                    className="u-iconbtn"
                    aria-label={item.unread ? 'Tandai sudah dibaca' : 'Tandai belum dibaca'}
                    onClick={() => handleToggleRead(item)}
                  >
                    {item.unread ? <MailOpen size={15} /> : <Mail size={15} />}
                  </button>
                  <button
                    type="button"
                    className="u-iconbtn danger"
                    aria-label="Hapus notifikasi"
                    onClick={() => handleRemove(item.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div className="yys-notif-card-body">
                <div className="yys-notif-main-content">
                  <h3 className="yys-notif-title">{item.title}</h3>
                  <p className="yys-notif-desc">{item.description}</p>

                  {item.slaUsedPct && (
                    <div style={{ margin: '0.5rem 0 0.65rem' }}>
                      <div style={{ height: 6, background: '#fef3c7', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${item.slaUsedPct}%`, background: '#f59e0b', borderRadius: 99 }} />
                      </div>
                      <span style={{ fontSize: '0.7rem', color: '#b45309', fontWeight: 600, display: 'block', marginTop: 3 }}>
                        {item.slaLabel}
                      </span>
                    </div>
                  )}

                  {item.boxes && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: '0.6rem',
                        marginTop: '0.5rem',
                      }}
                    >
                      {item.boxes.map((b) => (
                        <div
                          key={b.label}
                          style={{
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: 6,
                            padding: '0.45rem 0.6rem',
                            fontSize: '0.72rem',
                          }}
                        >
                          <div style={{ color: '#64748b', fontSize: '0.67rem' }}>{b.label}</div>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{b.val}</div>
                          <div style={{ color: '#15803d', fontSize: '0.67rem' }}>{b.sub}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {(item.kodeAkun || item.sumber || item.refId) && (
                    <div className="yys-notif-meta-tags">
                      {item.refId && <span className="yys-notif-meta-item">{item.refId}</span>}
                      {item.kodeAkun && <span className="yys-notif-meta-item">{item.kodeAkun}</span>}
                      {item.sumber && <span className="yys-notif-meta-item">{item.sumber}</span>}
                    </div>
                  )}
                </div>

                <div className="yys-notif-right-action">
                  {item.nominal && (
                    <div>
                      <span style={{ fontSize: '0.66rem', color: '#64748b', display: 'block', textTransform: 'uppercase' }}>
                        {item.nominalPrefix || 'NOMINAL PENCAIRAN'}
                      </span>
                      <span className="yys-notif-right-nominal" style={{ color: item.nominalTone === 'green' ? '#15803d' : '#0f172a' }}>
                        {formatRupiah(item.nominal)}
                      </span>
                    </div>
                  )}

                  {item.nominalLabel && (
                    <div>
                      <span style={{ fontSize: '0.66rem', color: '#64748b', display: 'block' }}>
                        {item.nominalLabel}
                      </span>
                      <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>
                        {item.nominalVal}
                      </strong>
                    </div>
                  )}

                  {item.actionType === 'otorisasi' && item.refId && (
                    <div className="yys-notif-btn-row">
                      <button
                        type="button"
                        className="yys-btn-otorisasi-mini"
                        onClick={() => navigate(`${BASE}/menunggu/${item.refId}`)}
                      >
                        <PenTool size={12} /> Otorisasi
                      </button>
                      <button
                        type="button"
                        className="yys-btn-outline"
                        style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem' }}
                        onClick={() => navigate(`${BASE}/menunggu/${item.refId}`)}
                      >
                        Detail
                      </button>
                    </div>
                  )}

                  {item.actionType === 'proses_segera' && (
                    <button
                      type="button"
                      className="yys-btn-proses-segera"
                      onClick={() => navigate(`${BASE}/menunggu`)}
                    >
                      ! Proses Segera
                    </button>
                  )}

                  {item.actionType === 'unduh_bukti' && (
                    <button
                      type="button"
                      className="yys-btn-outline"
                      style={{ padding: '0.35rem 0.65rem' }}
                      onClick={() => toast.push('Mengunduh Bukti Transfer BSI (#ADT-8831)...')}
                    >
                      <Download size={12} /> Unduh Bukti
                    </button>
                  )}

                  {item.actionType === 'telaah_laporan' && (
                    <button
                      type="button"
                      className="yys-btn-outline"
                      style={{ padding: '0.35rem 0.65rem' }}
                      onClick={() => navigate(`${BASE}/laporan`)}
                    >
                      <BarChart3 size={12} /> Telaah Laporan
                    </button>
                  )}

                  {item.statusBadge && (
                    <span className="yys-pill-badge green" style={{ marginTop: 4 }}>
                      {item.statusBadge}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <footer className="yys-footer-bar">
        <span>© 2025 Yayasan Pendidikan Adzkia • Universitas Adzkia Padang. Hak Cipta Dilindungi.</span>
        <div className="yys-footer-right">
          <span className="yys-footer-badge">
            <Shield size={14} color="#15803d" /> Audit Trail Keuangan Terverifikasi
          </span>
          <span>v2.4.0-ERP</span>
        </div>
      </footer>

      <Modal
        open={configModal}
        title="Konfigurasi Saluran Dispatch Otorisasi"
        onClose={() => setConfigModal(false)}
        footer={
          <>
            <button
              type="button"
              className="u-btn u-btn-soft"
              onClick={() => setConfigModal(false)}
            >
              Tutup
            </button>
            <button
              type="button"
              className="yys-btn-rekap"
              onClick={() => {
                toast.push('Konfigurasi saluran berhasil diperbarui.');
                setConfigModal(false);
              }}
            >
              Terapkan Konfigurasi
            </button>
          </>
        }
      >
        <div style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.6 }}>
          <p>
            Konfigurasi dispatch otorisasi mengatur integrasi webhook WhatsApp Cloud API,
            SMS Gateway BSI, serta distribusi email ber-TTE resmi Ketua Yayasan.
          </p>
          <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: 8, marginTop: '0.75rem' }}>
            <div><strong>Nomor Otorisator:</strong> {YAYASAN.phone}</div>
            <div><strong>Email Induk:</strong> {YAYASAN.email}</div>
            <div><strong>Endpoint Node:</strong> https://waba.adzkia.ac.id/v1/dispatch</div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
