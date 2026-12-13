import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import ReportBars from '../../components/reports/ReportBars';
import { DonutChart } from '../../components/rektor/RektorParts';
import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  CreditCard,
  BellRing,
  Hourglass,
  ShieldCheck,
  GraduationCap,
  Building2,
  HeartHandshake,
  PenTool,
  CheckCircle2,
  BookOpen,
  ArrowRight,
  Shield,
  Home,
  Check,
  Clock,
  Landmark,
  Download,
} from 'lucide-react';
import { useYayasan } from '../../context/YayasanContext';
import { useToast } from '../../components/ui/Toast';
import Modal from '../../components/ui/Modal';
import {downloadPdf} from '../../utils/exportFile';
import { formatRupiah } from '../../utils/format';
import RevealAmount from '../../components/ui/RevealAmount';
import { BASE, TA, YAYASAN } from '../../data/yayasanData';

export default function YayasanDashboard() {
  const {

    pending,

    approveRequest,
    rejectRequest,
  } = useYayasan();

  const toast = useToast();
  const navigate = useNavigate();

  const dashboardPending = pending.slice(0, 3);

  const live=useOriginalReport(),r=live.report;
  const dashError=live.error,loadDashboard=live.reload;
  const anggaranLegal=r.stats.approved,telahDicairkan=r.stats.paid,menungguCount=pending.length,menungguNilai=sum(pending,'nilaiDiminta'),sisaKewajiban=Math.max(0,anggaranLegal-telahDicairkan),cairPct=ratio(telahDicairkan,anggaranLegal);
  const summary={totalAnggaranLegal:anggaranLegal,telahDicairkan,alokasiKasBebas:sisaKewajiban};
  const categories=segments(r.ledger,'category','approved').map(g=>{const a=r.ledger.filter(s=>s.category===g.key),cair=sum(a,'paid');return {id:g.key,title:g.label,subtitle:a.length+' kegiatan',pilarBadge:'Kategori',badgeTone:'blue',iconType:'academic',pagu:g.pagu,dicairkan:cair,sisa:Math.max(0,g.pagu-cair),rasio:ratio(cair,g.pagu),progressColor:g.color};});
  const logs=r.history.filter(h=>h.role==='yayasan').map(h=>({id:h.key,status:h.action==='approve'?'Disetujui':'Ditolak',tone:h.action==='approve'?'green':'red',time:date(h.date),title:h.sub.title,ref:h.code,nominal:h.amount,note:h.note}));
  const rekeningKas={bank:'Data bank sumber belum tersedia',noRek:'—',atasNama:'—',statusKoneksi:'Tidak tersedia',desc:'Tidak ada integrasi bank pada data laporan ini.'};
  const [downloadModal, setDownloadModal] = useState(false);
  const [activeItem, setActiveItem] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [tteAgreed, setTteAgreed] = useState(false);

  const openReview = (item) => {
    setActiveItem(item);
    setReviewNote('');
    setTteAgreed(false);
  };

  const handleApprove = async () => {
    if (!tteAgreed) {
      toast.push('Harap centang persetujuan otorisasi digital (TTE).', 'error');
      return;
    }
    if(!await approveRequest(activeItem.id, reviewNote)){toast.push('Persetujuan gagal.','error');return;} live.reload();
    toast.push(`Pengajuan ${activeItem.id} berhasil disetujui & diteruskan ke Kasir BSI.`);
    setActiveItem(null);
  };

  const handleReject = async () => {
    if (!reviewNote.trim()) {
      toast.push('Harap berikan catatan revisi atau penyesuaian.', 'error');
      return;
    }
    if(!await rejectRequest(activeItem.id, reviewNote)){toast.push('Penolakan gagal.','error');return;} live.reload();
    toast.push(`Pengajuan ${activeItem.id} dikembalikan untuk penyesuaian.`, 'info');
    setActiveItem(null);
  };

  return (
    <div className="yys-page"><ReportFeedback state={live}/>
      <div className="yys-header-area">
        <div className="yys-breadcrumb">
          <Link to={BASE}>
            <Home size={14} style={{ verticalAlign: 'middle', marginRight: 2 }} /> Beranda
          </Link>
          <span>/</span>
          <span className="active">Dashboard Yayasan</span>
        </div>
        <div className="yys-header-row">
          <h1 className="yys-title">Dashboard Pengawasan & Persetujuan Pencairan Yayasan</h1>
          <button
            type="button"
            className="yys-btn-rekap"
            onClick={() => setDownloadModal(true)}
          >
            <Download size={15} /> Unduh Rekap Likuiditas
          </button>
        </div>
      </div>

      {dashError && (
        <div className="yys-table-card" style={{ padding: '0.85rem 1.25rem', borderLeft: '4px solid #b4121f', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <span style={{ color: '#991b1b', fontSize: '0.85rem' }}>{dashError}</span>
          <button type="button" className="yys-btn-outline" onClick={loadDashboard}>Muat Ulang</button>
        </div>
      )}

      <div className="yys-dashboard-kpi-grid">
        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">TOTAL ANGGARAN LEGAL (WR2/RKAT)</span>
            <div className="yys-kpi-icon-wrap blue">
              <FileText size={17} />
            </div>
          </div>
          <div className="yys-kpi-value"><RevealAmount value={anggaranLegal} /></div>
          <div className="yys-kpi-sub">
            <Check size={14} color="#15803d" />
            <span>{r.subs.filter(s=>s.status==='disetujui').length} Program Disetujui</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">TELAH DICAIRKAN (KASIR SP2D)</span>
            <div className="yys-kpi-icon-wrap blue">
              <CreditCard size={17} />
            </div>
          </div>
          <div className="yys-kpi-value"><RevealAmount value={telahDicairkan} /></div>
          <div className="yys-kpi-sub">
            <span className="yys-pill-badge blue">{cairPct}%</span>
            <span>Realisasi kumulatif</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">MENUNGGU PERSETUJUAN</span>
            <div className="yys-kpi-icon-wrap red">
              <BellRing size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">
            <span className="num-large">{menungguCount}</span>
            <span className="unit-text">Permintaan</span>
          </div>
          <div className="yys-kpi-sub">
            <span className="yys-pill-badge red">Butuh Otorisasi Yayasan</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">TOTAL NILAI MENUNGGU</span>
            <div className="yys-kpi-icon-wrap red">
              <Hourglass size={17} />
            </div>
          </div>
          <div className="yys-kpi-value maroon">
            <RevealAmount value={menungguNilai} />
          </div>
          <div className="yys-kpi-sub">
            <span>Verifikasi Lapangan WR2 Valid</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">KOMITMEN BELUM CAIR</span>
            <div className="yys-kpi-icon-wrap blue">
              <ShieldCheck size={17} />
            </div>
          </div>
          <div className="yys-kpi-value"><RevealAmount value={sisaKewajiban} /></div>
          <div className="yys-kpi-sub">
            <span className="yys-online-dot" />
            <span>Sisa anggaran disetujui</span>
          </div>
        </div>
      </div>

      {/* Ringkasan Anggaran Kategori Yayasan */}
      <section className="yys-section">
        <div className="yys-section-head">
          <div className="yys-section-title">
            <span className="dot" />
            <span>Ringkasan Anggaran Kategori Yayasan <span className="yys-pill-badge blue" style={{ marginLeft: 8 }}>Data sistem</span></span>
          </div>
          <span className="yys-section-sub">
            RKAT Yayasan Pendidikan Adzkia
          </span>
        </div>

        <div className="yys-pilar-grid">
          {categories.map((p) => {
            const IconComponent =
              p.iconType === 'academic'
                ? GraduationCap
                : p.iconType === 'building'
                ? Building2
                : HeartHandshake;

            return (
              <div key={p.id} className="yys-pilar-card">
                <div>
                  <div className="yys-pilar-card-top">
                    <span className={`yys-pill-badge ${p.badgeTone}`}>
                      {p.pilarBadge}
                    </span>
                    <div className="yys-pilar-icon">
                      <IconComponent size={18} />
                    </div>
                  </div>
                  <h3 className="yys-pilar-heading">{p.title}</h3>
                  <p className="yys-pilar-sub">{p.subtitle}</p>

                  <div className="yys-pilar-stats">
                    <div className="yys-pilar-row">
                      <span className="label">Pagu Anggaran Disetujui</span>
                      <span className="value">{formatRupiah(p.pagu)}</span>
                    </div>
                    <div className="yys-pilar-row">
                      <span className="label">Total Dicairkan (SP2D)</span>
                      <span className={`value ${p.id === 'pilar-1' ? 'red' : 'blue'}`}>
                        {formatRupiah(p.dicairkan)}
                      </span>
                    </div>
                    <div className="yys-pilar-row">
                      <span className="label">Sisa Saldo Kas Kategori</span>
                      <span className="value blue">{formatRupiah(p.sisa)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="yys-pilar-progress-header">
                    <span className="label">Rasio Penyerapan</span>
                    <span className="pct">{p.rasio}%</span>
                  </div>
                  <div className="yys-pilar-bar-bg">
                    <div
                      className="yys-pilar-bar-fill"
                      style={{
                        width: `${p.rasio}%`,
                        background: p.progressColor,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="yys-chart-card">
        <div className="yys-chart-head">
          <div>
            <h2 className="yys-chart-title">Visualisasi Komparasi Likuiditas & Pembagian Kategori</h2>
            <p className="yys-chart-desc">
              Perbandingan proporsional antara Pagu Legal Disetujui, Realisasi Pencairan Kasir, dan Komitmen Belum Cair.
            </p>
          </div>
          <div className="yys-chart-legend">
            <div className="yys-legend-item">
              <span className="yys-legend-color navy" />
              <span>Anggaran Disetujui (Legal RKAT)</span>
            </div>
            <div className="yys-legend-item">
              <span className="yys-legend-color maroon" />
              <span>Telah Dicairkan (SP2D Kasir)</span>
            </div>
            <div className="yys-legend-item">
              <span className="yys-legend-color cyan" />
              <span>Sisa Belum Dicairkan</span>
            </div>
          </div>
        </div>

        <ReportBars label="Komparasi likuiditas per kategori" groups={categories.map(c=>({key:c.id,label:c.title,values:[c.pagu,c.dicairkan,c.sisa]}))} series={[{label:'Pagu',color:'var(--yys-bar-navy)'},{label:'Telah Dicairkan',color:'var(--yys-bar-maroon)'},{label:'Sisa Belum Dicairkan',color:'var(--yys-bar-cyan)'}]} showValues />
      </section>

      <div className="yys-bottom-grid">
        <section className="yys-table-card">
          <div className="yys-table-head-area">
            <div className="yys-table-title-wrap">
              <div className="yys-table-icon">
                <FileText size={18} />
              </div>
              <div>
                <h3 className="yys-table-title">Permintaan Pencairan Menunggu Keputusan Yayasan</h3>
                <p className="yys-table-sub">
                  {pending.length} Berkas Menunggu Otorisasi
                </p>
              </div>
            </div>
            <span className="yys-pill-badge red">Prioritas Tinggi</span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="yys-table">
              <thead>
                <tr>
                  <th>Identifikasi Pengajuan</th>
                  <th>Unit & Program Kerja</th>
                  <th>Kategori Pilar</th>
                  <th>Nilai Diminta</th>
                  <th>Sisa Pagu</th>
                  <th>Keputusan</th>
                </tr>
              </thead>
              <tbody>
                {dashboardPending.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="yys-row-id">{p.id}</span>
                      <span className="yys-row-ref">{p.ref}</span>
                      <span className="yys-row-termin">{p.termin}</span>
                    </td>
                    <td>
                      <span className="yys-row-unit">{p.unit}</span>
                      <span className="yys-row-prog" title={p.program}>
                        {p.program.length > 35 ? `${p.program.substring(0, 32)}...` : p.program}
                      </span>
                      <span className="yys-row-prior">
                        Pencairan Sblm: {formatRupiah(p.pencairanLalu)}
                      </span>
                    </td>
                    <td>
                      <span className="yys-pill-badge red" style={{ whiteSpace: 'nowrap' }}>
                        {p.kategoriPilar}
                      </span>
                    </td>
                    <td>
                      <strong style={{ fontSize: '0.84rem' }}>{formatRupiah(p.nilaiDiminta)}</strong>
                    </td>
                    <td>
                      <span style={{ color: p.sisaPagu > 0 ? '#1e40af' : '#64748b', fontWeight: p.sisaPagu > 0 ? 700 : 400 }}>
                        {formatRupiah(p.sisaPagu)}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="yys-btn-action"
                        onClick={() => openReview(p)}
                      >
                        <PenTool size={14} /> Tinjau & Putuskan
                      </button>
                    </td>
                  </tr>
                ))}
                {dashboardPending.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                      <CheckCircle2 size={32} color="#15803d" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      <strong>Semua antrean pencairan telah diputuskan</strong>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.74rem' }}>Tidak ada berkas yang tertunda saat ini.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="yys-table-foot-banner">
            <div className="left-info">
              <Shield size={16} color="#64748b" />
              <span>Semua berkas telah melewati audit teknis WR2 & verifikasi kelayakan bendahara.</span>
            </div>
            <Link to={`${BASE}/permintaan`} className="right-link">
              Lihat Rekapitulasi Menyeluruh <ArrowRight size={14} />
            </Link>
          </div>
        </section>

        <aside className="yys-right-col">
          <div className="yys-rekening-card">
            <div className="yys-rek-head">
              <div className="yys-rek-brand-wrap">
                <div className="yys-rek-icon">
                  <Landmark size={18} />
                </div>
                <div>
                  <div className="yys-rek-label">REKENING PENAMPUNGAN KAS</div>
                  <div className="yys-rek-bank">{rekeningKas.bank}</div>
                </div>
              </div>
              <span className="yys-online-dot" title="Koneksi API Aktif" />
            </div>

            <div className="yys-rek-rows">
              <div className="yys-rek-row">
                <span className="label">No. Rekening Giro Yayasan</span>
                <span className="val mono">{rekeningKas.noRek}</span>
              </div>
              <div className="yys-rek-row">
                <span className="label">Atas Nama</span>
                <span className="val">{rekeningKas.atasNama}</span>
              </div>
              <div className="yys-rek-row">
                <span className="label">Status Konektivitas API</span>
                <span className="val" style={{ color: '#15803d', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Check size={13} /> {rekeningKas.statusKoneksi}
                </span>
              </div>
            </div>

            <div className="yys-rek-notice">{rekeningKas.desc}</div>
          </div>

          <div className="yys-log-card">
            <div className="yys-log-head">
              <div className="yys-log-title">
                <Clock size={16} />
                <span>Log Persetujuan Terkini</span>
              </div>
              <span className="yys-pill-badge" style={{ background: '#f1f5f9', color: '#64748b' }}>
                Bulan Ini
              </span>
            </div>

            <div className="yys-log-list">
              {logs.slice(0, 3).map((l) => (
                <div key={l.id} className="yys-log-item">
                  <div className="yys-log-item-top">
                    <span className={`yys-pill-badge ${l.tone}`}>
                      {l.status}
                    </span>
                    <span className="yys-log-item-time">{l.time}</span>
                  </div>
                  <div className="yys-log-item-title">{l.title}</div>
                  <div className="yys-log-item-meta">
                    <span>{l.ref}</span>
                    <span className="nominal">{formatRupiah(l.nominal)}</span>
                  </div>
                  <p className="yys-log-quote">"{l.note}"</p>
                </div>
              ))}
            </div>

            <Link to={`${BASE}/riwayat`} className="yys-btn-archive">
              <BookOpen size={15} /> Buka Arsip Keputusan Lengkap
            </Link>
          </div>
        </aside>
      </div>

      <footer className="yys-footer-bar">
        <span>© {new Date().getFullYear()} Yayasan Pendidikan Adzkia • Universitas Adzkia Padang. Hak Cipta Dilindungi.</span>
        <div className="yys-footer-right">
          <span className="yys-footer-badge">
            <Shield size={14} color="#64748b" /> Audit Trail Keuangan Terverifikasi
          </span>
          <span>v2.4.0-ERP</span>
        </div>
      </footer>

      {activeItem && (
        <Modal
          open={!!activeItem}
          title={`Lembar Keputusan Otorisasi: ${activeItem.id}`}
          onClose={() => setActiveItem(null)}
          footer={
            <>
              <button
                type="button"
                className="u-btn u-btn-soft"
                onClick={() => setActiveItem(null)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="u-btn u-btn-navy"
                onClick={handleReject}
              >
                Minta Revisi
              </button>
              <button
                type="button"
                className="yys-btn-action"
                onClick={handleApprove}
              >
                <PenTool size={14} /> Sahkan & Otorisasi Pencairan
              </button>
            </>
          }
        >
          <div style={{ fontSize: '0.82rem', lineHeight: '1.5', color: '#1e293b' }}>
            <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: 8, marginBottom: '1rem', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ color: '#64748b' }}>Nomor Dokumen:</span>
                <strong style={{ color: '#7a0c16' }}>{activeItem.id} ({activeItem.ref})</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ color: '#64748b' }}>Unit / Pemohon:</span>
                <strong>{activeItem.unit}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ color: '#64748b' }}>Nama Program / Kegiatan:</span>
                <strong style={{ maxWidth: '60%', textAlign: 'right' }}>{activeItem.program}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ color: '#64748b' }}>Nominal Pencairan:</span>
                <strong style={{ fontSize: '1rem', color: '#15803d' }}>{formatRupiah(activeItem.nilaiDiminta)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Tahapan / Termin:</span>
                <span style={{ color: '#1d4ed8', fontWeight: 600 }}>{activeItem.termin}</span>
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontWeight: 700, marginBottom: 4, fontSize: '0.78rem' }}>
                Catatan Pengesahan / Catatan Revisi:
              </label>
              <textarea
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Tuliskan disposisi atau instruksi khusus untuk bendahara/kasir kampus..."
                rows={3}
                style={{
                  width: '100%',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: '0.5rem',
                  fontSize: '0.8rem',
                  fontFamily: 'inherit',
                }}
              />
            </div>

            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '0.75rem', borderRadius: 6 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.77rem', fontWeight: 600, color: '#991b1b' }}>
                <input
                  type="checkbox"
                  checked={tteAgreed}
                  onChange={(e) => setTteAgreed(e.target.checked)}
                />
                Saya mengesahkan pencairan dana ini dengan Tanda Tangan Elektronik (TTE) resmi Ketua Yayasan Pendidikan Adzkia.
              </label>
            </div>
          </div>
        </Modal>
      )}

      <Modal
        open={downloadModal}
        title="Unduh Rekapitulasi Likuiditas Yayasan"
        onClose={() => setDownloadModal(false)}
        footer={
          <>
            <button
              type="button"
              className="u-btn u-btn-soft"
              onClick={() => setDownloadModal(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="yys-btn-rekap"
              onClick={() => {
                downloadPdf('Rekap_Yayasan.pdf',[['Kategori','Disetujui','Cair','Sisa'],...categories.map(c=>[c.title,c.pagu,c.dicairkan,c.sisa])],{title:'Rekap Anggaran Yayasan'});
                setDownloadModal(false);
              }}
            >
              Ekspor Laporan PDF
            </button>
          </>
        }
      >
        <div style={{ fontSize: '0.82rem', lineHeight: '1.5', color: '#334155' }}>
          <p style={{ margin: '0 0 0.75rem' }}>
            Laporan ini menyajikan ringkasan eksekutif posisi keuangan Yayasan Pendidikan Adzkia semua periode:
          </p>
          <ul style={{ paddingLeft: '1.2rem', margin: '0 0 1rem' }}>
            <li>Total Pagu Legal RKAT: <strong>{formatRupiah(summary.totalAnggaranLegal)}</strong></li>
            <li>Realisasi Dicairkan Kasir: <strong>{formatRupiah(summary.telahDicairkan)} ({cairPct}%)</strong></li>
            <li>Sisa komitmen: <strong>{formatRupiah(summary.alokasiKasBebas)}</strong></li>
            <li>Rekening Sumber: <strong>{rekeningKas.bank} ({rekeningKas.noRek})</strong></li>
          </ul>
          <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
            Laporan ringkasan berdasarkan transaksi yang tercatat.
          </p>
        </div>
      </Modal>
    </div>
  );
}
