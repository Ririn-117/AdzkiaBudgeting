import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { DonutChart } from '../../components/rektor/RektorParts';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  CreditCard,
  Wallet,
  TrendingUp,
  Search,
  ExternalLink,
  Shield,
  Layers,
  CheckCircle2,
  PieChart,
} from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { BASE } from '../../data/yayasanData';

export default function YayasanMonitoring() {
  const [q, setQ] = useState('');

  const live=useOriginalReport(),r=live.report;
  const MONITORING_SUMMARY={totalAnggaran:r.stats.approved,plafonSk:'Anggaran disetujui WR II',totalDicairkan:r.stats.paid,sppDibayar:r.disb.filter(d=>d.status==='cair').length+' transaksi cair',rasioTerserap:ratio(r.stats.paid,r.stats.approved),sisaSaldo:Math.max(0,r.stats.approved-r.stats.paid),rasioSisa:ratio(Math.max(0,r.stats.approved-r.stats.paid),r.stats.approved),standbyKet:'Komitmen belum cair'};
  const MATRIKS_KATEGORI=segments(r.ledger,'category','approved').map(g=>{const a=r.ledger.filter(s=>s.category===g.key);const cair=sum(a,'paid');return {id:g.key,nama:g.label,color:g.color,pagu:g.pagu,cair,pct:ratio(cair,g.pagu)};});
  const donut=segments(r.ledger,'category','paid');
  const DAFTAR_RINCIAN_KEGIATAN=r.ledger.map(s=>({id:s.code,unit:s.unit_name||'—',kegiatan:s.title||'—',kodeAkun:s.unit_code||'—',noSpp:s.code,kategori:s.category||'—',kategoriTone:'blue',disetujui:s.approved,dicairkan:s.paid,sisa:Math.max(0,s.approved-s.paid),pct:ratio(s.paid,s.approved),status:s.paid>0?'Dicairkan':'Belum cair'}));
  const filteredKegiatan = DAFTAR_RINCIAN_KEGIATAN.filter(
    (k) =>
      k.unit.toLowerCase().includes(q.toLowerCase()) ||
      k.kegiatan.toLowerCase().includes(q.toLowerCase()) ||
      k.noSpp.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="yys-page"><ReportFeedback state={live}/>
      <div className="yys-kpi-grid cols-3">
        <div className="yys-kpi-card border-top-blue">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">ALOKASI PLAFON SAH</span>
            <div className="yys-kpi-icon-wrap blue">
              <FileText size={18} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
              Total Anggaran Disetujui
            </div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0' }}>
              {formatRupiah(MONITORING_SUMMARY.totalAnggaran)}
            </div>
          </div>
          <div className="yys-kpi-sub">
            <span className="yys-pill-badge blue">Nilai disetujui</span>
            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
              {MONITORING_SUMMARY.plafonSk}
            </span>
          </div>
        </div>

        <div className="yys-kpi-card border-top-maroon">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">REALISASI PERBANKAN / KAS</span>
            <div className="yys-kpi-icon-wrap red">
              <CreditCard size={18} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
              Total Dana Dicairkan
            </div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0' }}>
              {formatRupiah(MONITORING_SUMMARY.totalDicairkan)}
            </div>
          </div>
          <div className="yys-kpi-sub">
            <span className="yys-pill-badge red">
              {MONITORING_SUMMARY.rasioTerserap}% Terserap
            </span>
            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
              {MONITORING_SUMMARY.sppDibayar}
            </span>
          </div>
        </div>

        <div className="yys-kpi-card border-top-purple">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">CADANGAN & KOMITMEN SISA</span>
            <div className="yys-kpi-icon-wrap purple">
              <Wallet size={18} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
              Total Sisa Saldo
            </div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0', color: '#1e40af' }}>
              {formatRupiah(MONITORING_SUMMARY.sisaSaldo)}
            </div>
          </div>
          <div className="yys-kpi-sub">
            <span className="yys-pill-badge purple">
              {MONITORING_SUMMARY.rasioSisa}% Tersisa
            </span>
            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
              {MONITORING_SUMMARY.standbyKet}
            </span>
          </div>
        </div>
      </div>

      <div className="yys-monitoring-split">
        <div className="yys-matriks-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp size={18} color="#7a0c16" />
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>
                Matriks Penyerapan Kategori Yayasan
              </h3>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', fontSize: '0.72rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 10, height: 10, background: '#dbeafe', borderRadius: 2 }} /> Disetujui
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 10, height: 10, background: '#7a0c16', borderRadius: 2 }} /> Dicairkan
              </span>
            </div>
          </div>
          <p style={{ margin: '0 0 1.25rem', fontSize: '0.73rem', color: '#64748b' }}>
            Distribusi perbandingan alokasi disetujui vs dana dicairkan kasir
          </p>

          {MATRIKS_KATEGORI.map((m) => (
            <div key={m.id} className="yys-matriks-row">
              <div className="yys-matriks-header">
                <span style={{ fontWeight: 700, color: '#0f172a' }}>
                  <span style={{ color: m.color, marginRight: 5 }}>●</span> {m.nama}
                </span>
                <div className="yys-matriks-stats">
                  <span style={{ fontWeight: 700, color: '#7a0c16' }}>{formatRupiah(m.cair)}</span>
                  <span style={{ color: '#64748b' }}>/ {formatRupiah(m.pagu)}</span>
                  <strong style={{ color: '#0f172a', minWidth: 42, textAlign: 'right' }}>{m.pct}%</strong>
                </div>
              </div>

              <div className="yys-matriks-bar">
                <div
                  className="yys-matriks-fill"
                  style={{
                    width: `${m.pct}%`,
                    background: m.color,
                  }}
                />
              </div>
            </div>
          ))}

          <div className="yys-matriks-bottom-info">
            <div className="yys-matriks-info-box">
              <div className="yys-matriks-info-label">Alokasi Utama</div>
              <div className="yys-matriks-info-val">{MATRIKS_KATEGORI[0]?.nama||'—'}</div>
            </div>
            <div className="yys-matriks-info-box">
              <div className="yys-matriks-info-label">Laju Tercepat</div>
              <div className="yys-matriks-info-val">—</div>
            </div>
            <div className="yys-matriks-info-box">
              <div className="yys-matriks-info-label">Sisa Cadangan Kas</div>
              <div className="yys-matriks-info-val" style={{ color: '#1e40af' }}>{formatRupiah(MONITORING_SUMMARY.sisaSaldo)}</div>
            </div>
          </div>
        </div>

        <div className="yys-donut-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
              Pangsa Pencairan
            </h3>
            <span className="yys-pill-badge blue" style={{ fontSize: '0.68rem' }}>
              Data sistem
            </span>
          </div>

          <div className="yys-donut-container"><DonutChart segments={donut} label={MONITORING_SUMMARY.rasioTerserap+'%'} sub="TERCAIRKAN"/></div>
          <div className="yys-donut-legend">{donut.map(g=><div key={g.key} className="yys-donut-legend-item"><span>{g.label}</span><strong>{g.percent}%</strong></div>)}</div>
        </div>
      </div>

      <div className="yys-table-card">
        <div className="yys-table-head-area" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div className="yys-table-title-wrap">
            <div className="yys-table-icon">
              <FileText size={18} />
            </div>
            <div>
              <h3 className="yys-table-title">Rincian Kegiatan & Realisasi Pencairan Kasir</h3>
              <p className="yys-table-sub">
                Rincian anggaran dan pencairan berdasarkan kegiatan yang tercatat.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ position: 'relative', width: 230 }}>
              <Search size={14} style={{ position: 'absolute', left: 9, top: 9, color: '#94a3b8' }} />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari unit atau kegiatan..."
                style={{
                  width: '100%',
                  padding: '0.4rem 0.5rem 0.4rem 1.9rem',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: '0.75rem',
                }}
              />
            </div>
            <span className="yys-pill-badge blue" style={{ whiteSpace: 'nowrap' }}>
              {DAFTAR_RINCIAN_KEGIATAN.length} Kegiatan Terdata
            </span>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="yys-table">
            <thead>
              <tr>
                <th>UNIT / PRODI</th>
                <th>NAMA KEGIATAN</th>
                <th>KATEGORI YAYASAN</th>
                <th>ANGGARAN DISETUJUI</th>
                <th>DICAIRKAN KASIR</th>
                <th>SISA SALDO</th>
                <th>PERSENTASE</th>
                <th>STATUS</th>
                <th style={{ textAlign: 'center' }}>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {filteredKegiatan.map((k) => (
                <tr key={k.id}>
                  <td>
                    <strong style={{ fontSize: '0.78rem', color: '#0f172a', display: 'block' }}>{k.unit}</strong>
                    <span className="yys-row-ref">Kode Akun: {k.kodeAkun}</span>
                  </td>

                  <td style={{ maxWidth: 260 }}>
                    <span className="yys-row-prog">{k.kegiatan}</span>
                    <span className="yys-row-ref" style={{ color: '#2563eb' }}>No. SPP: {k.noSpp}</span>
                  </td>

                  <td>
                    <span
                      className="yys-pill-badge"
                      style={{
                        background:
                          k.kategoriTone === 'red'
                            ? '#fee2e2'
                            : k.kategoriTone === 'purple'
                              ? '#ede9fe'
                              : '#dbeafe',
                        color:
                          k.kategoriTone === 'red'
                            ? '#991b1b'
                            : k.kategoriTone === 'purple'
                              ? '#6b21a8'
                              : '#1e40af',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {k.kategori}
                    </span>
                  </td>

                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>{formatRupiah(k.disetujui)}</strong>
                  </td>

                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#7a0c16' }}>{formatRupiah(k.dicairkan)}</strong>
                  </td>

                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong style={{ color: '#1e40af' }}>{formatRupiah(k.sisa)}</strong>
                  </td>

                  <td style={{ minWidth: 110, whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{ flex: 1, height: 6, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${k.pct}%`,
                            height: '100%',
                            background: k.pct > 70 ? '#7a0c16' : '#1e3a8a',
                          }}
                        />
                      </div>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#334155' }}>
                        {k.pct}%
                      </span>
                    </div>
                  </td>

                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="yys-pill-badge blue">
                      {k.status}
                    </span>
                  </td>

                  <td style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="yys-btn-more"
                      title="Lihat Detail SPP"
                    >
                      <ExternalLink size={13} />
                    </button>
                  </td>
                </tr>
              ))}

              <tr className="yys-table-konsolidasi-row">
                <td colSpan={3}>
                  <strong style={{ fontSize: '0.82rem' }}>TOTAL KONSOLIDASI YAYASAN</strong>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <strong>{formatRupiah(MONITORING_SUMMARY.totalAnggaran)}</strong>
                </td>
                <td style={{ whiteSpace: 'nowrap', color: '#7a0c16' }}>
                  <strong>{formatRupiah(MONITORING_SUMMARY.totalDicairkan)}</strong>
                </td>
                <td style={{ whiteSpace: 'nowrap', color: '#1e40af' }}>
                  <strong>{formatRupiah(MONITORING_SUMMARY.sisaSaldo)}</strong>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <strong style={{ color: '#7a0c16' }}>{MONITORING_SUMMARY.rasioTerserap}%</strong>
                </td>
                <td colSpan={2} style={{ textAlign: 'right', fontSize: '0.71rem', color: '#64748b' }}>
                  Rekapitulasi Otomatis Kasir
                </td>
              </tr>
            </tbody>
          </table>
        </div>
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
    </div>
  );
}
