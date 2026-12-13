import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { DonutChart } from '../../components/rektor/RektorParts';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet,
  Printer,
  Search,
  RotateCcw,
  Eye,
  PenTool,
  FileText,
  Download,
  Info,
  Calendar,
  Layers,
  Clock,
  CheckCircle2,
  XCircle,
  CreditCard,
  Shield,
  Check,
  X,
} from 'lucide-react';
import { useYayasan } from '../../context/YayasanContext';
import { formatRupiah } from '../../utils/format';
import { downloadExcel, downloadPdf } from '../../utils/exportFile';
import { useToast } from '../../components/ui/Toast';
import { BASE } from '../../data/yayasanData';

export default function YayasanSemua() {
  const navigate = useNavigate();
  const toast = useToast();

  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState('');
  const [waktuFilter, setWaktuFilter] = useState('');
  const [currentPage,setCurrentPage]=useState(1),[pageSize,setPageSize]=useState(20);

  const live=useOriginalReport(waktuFilter||ALL),r=live.report;
  const PERMINTAAN=r.disb.map(d=>({id:d.code,tgl:date(d.requested_at),unit:d.sub.unit_name||'—',pic:d.sub.pic||'—',kegiatan:d.sub.title||'—',skRef:d.sub.sk_number||'—',mak:'—',kategori:d.yayasan_category||d.sub.category||'—',kategoriColor:'blue',nominal:Number(d.amount)||0,terminInfo:d.termin||'—',realisasiKasir:d.status==='cair'?money(d.amount):d.status==='ditolak'?'Rp 0':'Belum cair',trxRef:d.sp2d_number||d.receipt_no||'—',realisasiStatus:d.status==='cair'?'success':d.status==='ditolak'?'rejected':'pending',statusAlur:({cair:'TELAH DICAIRKAN',menunggu_yayasan:'MENUNGGU OTORISASI',menunggu_bendahara:'ANTREAN TRANSFER',proses:'ANTREAN TRANSFER',ditolak:'DITOLAK',menunggu_bkpu:'MENUNGGU BKPU'})[d.status]||d.status,statusTone:d.status==='cair'?'green':d.status==='ditolak'?'pink':'blue',actions:d.status==='menunggu_yayasan'?['eye','decide']:[],raw:d}));
  const counts=[PERMINTAAN,...['MENUNGGU','ANTREAN','TELAH DICAIRKAN','DITOLAK'].map(t=>PERMINTAAN.filter(x=>x.statusAlur.includes(t)))];
  const filtered = PERMINTAAN.filter((row) => {
    if (tab === 'menunggu' && !row.statusAlur.includes('MENUNGGU')) return false;
    if (tab === 'transfer' && !row.statusAlur.includes('ANTREAN')) return false;
    if (tab === 'cair' && !row.statusAlur.includes('TELAH DICAIRKAN')) return false;
    if (tab === 'tolak' && !row.statusAlur.includes('DITOLAK')) return false;

    if (kategoriFilter && row.kategori !== kategoriFilter) return false;

    if (q) {
      const match =
        row.id.toLowerCase().includes(q.toLowerCase()) ||
        row.kegiatan.toLowerCase().includes(q.toLowerCase()) ||
        row.unit.toLowerCase().includes(q.toLowerCase()) ||
        row.pic.toLowerCase().includes(q.toLowerCase());
      if (!match) return false;
    }

    return true;
  });

  const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize)), page=Math.min(currentPage,pageCount);
  const handleReset = () => {
    setQ('');
    setKategoriFilter('');
    setWaktuFilter('');
    toast.push('Filter pencarian berhasil direset.', 'info');
  };

  const handleExport = () => {
    downloadExcel('Semua_Permintaan_Pencairan_Yayasan.xlsx', [
      [
        'No. Permintaan',
        'Tgl',
        'Unit',
        'PIC',
        'Kegiatan',
        'Ref SK',
        'Kategori',
        'Nominal Diminta',
        'Realisasi Kasir',
        'Status',
      ],
      ...filtered.map((r) => [
        r.id,
        r.tgl,
        r.unit,
        r.pic,
        r.kegiatan,
        r.skRef,
        r.kategori,
        r.nominal,
        r.realisasiKasir,
        r.statusAlur,
      ]),
    ], 'Permintaan_Yayasan');
    toast.push('Rekap Excel (.xlsx) permintaan pencairan berhasil diunduh.');
  };

  const handleExportPdf = () => {
    downloadPdf('Semua_Permintaan_Pencairan_Yayasan.pdf', [
      ['No. Permintaan', 'Tgl', 'Unit', 'Kegiatan', 'Kategori', 'Nominal Diminta', 'Status'],
      ...filtered.map((r) => [
        r.id,
        r.tgl,
        r.unit,
        r.kegiatan,
        r.kategori,
        formatRupiah(r.nominal),
        r.statusAlur,
      ]),
    ], { title: 'Semua Permintaan Pencairan Dana Yayasan' });
    toast.push('Rekap PDF (.pdf) permintaan pencairan berhasil diunduh.');
  };

  const handleCetakLedger = () => {
    handleExportPdf();
  };

  return (
    <div className="yys-page"><ReportFeedback state={live}/>
      <div className="yys-header-area">
        <div style={{ fontSize: '0.74rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <span>Persetujuan Pencairan</span>
          <span>&gt;</span>
          <span style={{ color: '#7a0c16', fontWeight: 600 }}>Semua Permintaan</span>
        </div>

        <div className="yys-header-row" style={{ marginTop: '0.2rem' }}>
          <div>
            <h1 className="yys-title">Semua Permintaan Pencairan Kas Yayasan</h1>
            <p className="yys-subtitle">
              Pelacakan siklus pencairan dana universitas dari pengajuan unit, disposisi yayasan, hingga realisasi transfer bank kasir.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '0.4rem 0.8rem',
              }}
            >
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 6,
                  background: '#334155',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CreditCard size={15} />
              </div>
              <div>
                <span
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    color: '#64748b',
                    textTransform: 'uppercase',
                    display: 'block',
                  }}
                >
                  BUKU KAS UTAMA
                </span>
                <strong style={{ fontSize: '0.76rem', color: '#0f172a' }}>
                  Data pencairan sistem
                </strong>
              </div>
            </div>

            <button
              type="button"
              className="yys-btn-outline"
              onClick={handleCetakLedger}
            >
              <Printer size={14} /> Cetak Ledger
            </button>
          </div>
        </div>
      </div>

      <div className="yys-kpi-grid cols-5">
        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">TOTAL MASUK</span>
            <div className="yys-kpi-icon-wrap blue">
              <Layers size={17} />
            </div>
          </div>
          <div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0' }}>
              <span className="num-large" style={{ color: '#0f172a' }}>{counts[0].length}</span>
              <span className="unit-text">Permintaan</span>
            </div>
            <strong style={{ fontSize: '0.85rem', color: '#991b1b', display: 'block' }}>
              {formatRupiah(sum(counts[0],'nominal'))}
            </strong>
          </div>
          <div className="yys-kpi-sub" style={{ marginTop: '0.4rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.35rem' }}>
            <span style={{ color: '#64748b' }}>Tingkat Realisasi</span>
            <strong style={{ color: '#0f172a' }}>{ratio(r.stats.paid,sum(counts[0],'nominal'))}%</strong>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">MENUNGGU OTORISASI</span>
            <div className="yys-kpi-icon-wrap red">
              <Clock size={17} />
            </div>
          </div>
          <div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0' }}>
              <span className="num-large" style={{ color: '#0f172a' }}>{counts[1].length}</span>
              <span className="unit-text">Pengajuan</span>
            </div>
            <strong style={{ fontSize: '0.85rem', color: '#0f172a', display: 'block' }}>
              {formatRupiah(sum(counts[1],'nominal'))}
            </strong>
          </div>
          <div className="yys-kpi-sub" style={{ marginTop: '0.4rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.35rem' }}>
            <span style={{ color: '#b91c1c', fontWeight: 600 }}>● Prioritas Segera</span>
            <span style={{ color: '#64748b' }}>{counts[1].length} Berkas</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">ANTREAN TRANSFER</span>
            <div className="yys-kpi-icon-wrap blue">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0' }}>
              <span className="num-large" style={{ color: '#0f172a' }}>{counts[2].length}</span>
              <span className="unit-text">Disetujui</span>
            </div>
            <strong style={{ fontSize: '0.85rem', color: '#0f172a', display: 'block' }}>
              {formatRupiah(sum(counts[2],'nominal'))}
            </strong>
          </div>
          <div className="yys-kpi-sub" style={{ marginTop: '0.4rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.35rem' }}>
            <span style={{ color: '#64748b' }}>Menunggu Kasir</span>
            <span style={{ color: '#2563eb', fontWeight: 600 }}>Proses Bank</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">TELAH DICAIRKAN</span>
            <div className="yys-kpi-icon-wrap green">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0' }}>
              <span className="num-large" style={{ color: '#0f172a' }}>{counts[3].length}</span>
              <span className="unit-text">SP2D Sukses</span>
            </div>
            <strong style={{ fontSize: '0.85rem', color: '#15803d', display: 'block' }}>
              {formatRupiah(sum(counts[3],'nominal'))}
            </strong>
          </div>
          <div className="yys-kpi-sub" style={{ marginTop: '0.4rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.35rem' }}>
            <span style={{ color: '#15803d' }}>Tercatat pada sistem</span>
            <strong style={{ color: '#0f172a' }}>Status cair</strong>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">DITOLAK / BATAL</span>
            <div className="yys-kpi-icon-wrap red">
              <XCircle size={17} />
            </div>
          </div>
          <div>
            <div className="yys-kpi-value" style={{ margin: '0.2rem 0' }}>
              <span className="num-large" style={{ color: '#0f172a' }}>{counts[4].length}</span>
              <span className="unit-text">Pengajuan</span>
            </div>
            <strong style={{ fontSize: '0.85rem', color: '#b91c1c', display: 'block' }}>
              {formatRupiah(sum(counts[4],'nominal'))}
            </strong>
          </div>
          <div className="yys-kpi-sub" style={{ marginTop: '0.4rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.35rem' }}>
            <span style={{ color: '#b91c1c' }}>Ketidaksesuaian</span>
            <span style={{ color: '#b91c1c', fontWeight: 600 }}>Keputusan penolakan</span>
          </div>
        </div>
      </div>

      <div className="yys-table-card">
        <div className="yys-tab-row">
          <div className="yys-tab-group">
            <button
              type="button"
              className={`yys-tab-btn ${tab === 'all' ? 'active' : ''}`}
              onClick={() => setTab('all')}
            >
              Semua Permintaan <span className="yys-tab-badge">{counts[0].length}</span>
            </button>
            <button
              type="button"
              className={`yys-tab-btn ${tab === 'menunggu' ? 'active' : ''}`}
              onClick={() => setTab('menunggu')}
            >
              Menunggu Otorisasi <span className="yys-tab-badge">{counts[1].length}</span>
            </button>
            <button
              type="button"
              className={`yys-tab-btn ${tab === 'transfer' ? 'active' : ''}`}
              onClick={() => setTab('transfer')}
            >
              Disetujui Siap Transfer <span className="yys-tab-badge">{counts[2].length}</span>
            </button>
            <button
              type="button"
              className={`yys-tab-btn ${tab === 'cair' ? 'active' : ''}`}
              onClick={() => setTab('cair')}
            >
              Telah Dicairkan <span className="yys-tab-badge">{counts[3].length}</span>
            </button>
            <button
              type="button"
              className={`yys-tab-btn ${tab === 'tolak' ? 'active' : ''}`}
              onClick={() => setTab('tolak')}
            >
              Ditolak <span className="yys-tab-badge">{counts[4].length}</span>
            </button>
          </div>

          <button
            type="button"
            className="yys-btn-outline"
            onClick={handleExport}
          >
            <FileSpreadsheet size={14} /> Excel (.xlsx)
          </button>
          <button
            type="button"
            className="yys-btn-outline"
            onClick={handleExportPdf}
          >
            <FileSpreadsheet size={14} /> PDF
          </button>
        </div>

        <div className="yys-filter-box" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '0.65rem', flex: 1, flexWrap: 'wrap' }}>
            <div className="yys-filter-search" style={{ maxWidth: 380, position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                className="yys-filter-input"
                style={{ paddingLeft: 30 }}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari kode YYS, nama kegiatan, fakultas/unit, atau PIC..."
              />
            </div>

            <select
              className="yys-filter-select"
              style={{ width: 'auto' }}
              value={kategoriFilter}
              onChange={(e) => setKategoriFilter(e.target.value)}
            >
              <option value="">Semua Kategori Yayasan</option>
              {[...new Set(PERMINTAAN.map(x=>x.kategori))].map(x=><option key={x}>{x}</option>)}
            </select>

            <select
              className="yys-filter-select"
              style={{ width: 'auto' }}
              value={waktuFilter}
              onChange={(e) => setWaktuFilter(e.target.value)}
            >
              <option value="">Semua periode</option>{periods(live.data).slice(1).map(x=><option key={x}>{x}</option>)}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.73rem', color: '#64748b' }}>
            <span>Menampilkan: <b>{filtered.length}</b> dari {counts[0].length} data</span>
            <button
              type="button"
              className="yys-btn-outline"
              onClick={handleReset}
              style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem' }}
            >
              <RotateCcw size={12} /> Reset
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="yys-table">
            <thead>
              <tr>
                <th>NO. PERMINTAAN &amp; TGL</th>
                <th>UNIT &amp; PIC</th>
                <th>NAMA KEGIATAN &amp; REF SK</th>
                <th>KATEGORI YAYASAN</th>
                <th>NOMINAL DIMINTA</th>
                <th>REALISASI KASIR</th>
                <th>STATUS ALUR</th>
                <th style={{ textAlign: 'center' }}>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice((page-1)*pageSize,page*pageSize).map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="yys-row-id">{r.id}</span>
                    <span className="yys-row-ref" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <Calendar size={12} /> {r.tgl}
                    </span>
                  </td>

                  <td>
                    <span className="yys-row-unit">{r.unit}</span>
                    <span className="yys-row-ref">{r.pic}</span>
                    <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>{r.picId}</span>
                  </td>

                  <td style={{ maxWidth: 260 }}>
                    <span className="yys-row-prog" title={r.kegiatan}>
                      {r.kegiatanShort || r.kegiatan}
                    </span>
                    {r.isAlertMak ? (
                      <span
                        className="yys-pill-badge red"
                        style={{ fontSize: '0.66rem', marginTop: 3, display: 'inline-block' }}
                      >
                        {r.skRef}
                      </span>
                    ) : (
                      <span className="yys-row-ref" style={{ marginTop: 2 }}>
                        {r.skRef} • MAK: {r.mak}
                      </span>
                    )}
                  </td>

                  <td>
                    <span
                      className="yys-pill-badge"
                      style={{
                        background:
                          r.kategoriColor === 'purple'
                            ? '#ede9fe'
                            : r.kategoriColor === 'orange'
                            ? '#ffedd5'
                            : '#dbeafe',
                        color:
                          r.kategoriColor === 'purple'
                            ? '#4338ca'
                            : r.kategoriColor === 'orange'
                            ? '#c2410c'
                            : '#1e40af',
                        whiteSpace: 'nowrap',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: r.kategoriDotColor || '#3b82f6',
                        }}
                      />
                      {r.kategori}
                    </span>
                  </td>

                  <td>
                    <strong
                      style={{
                        fontSize: '0.84rem',
                        color: r.realisasiStatus === 'rejected' ? '#b91c1c' : '#0f172a',
                        display: 'block',
                      }}
                    >
                      {formatRupiah(r.nominal)}
                    </strong>
                    <div style={{ fontSize: '0.68rem', color: '#64748b' }}>{r.terminInfo}</div>
                  </td>

                  <td>
                    {r.realisasiStatus === 'pending' ? (
                      <span
                        style={{
                          fontSize: '0.71rem',
                          color: '#92400e',
                          background: '#fef3c7',
                          border: '1px solid #fde68a',
                          padding: '0.2rem 0.55rem',
                          borderRadius: 4,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Clock size={11} /> {r.realisasiKasir}
                      </span>
                    ) : r.realisasiStatus === 'rejected' ? (
                      <div>
                        <strong style={{ fontSize: '0.8rem', color: '#0f172a' }}>Rp 0</strong>
                        <div style={{ fontSize: '0.68rem', color: '#b91c1c', fontWeight: 600 }}>Tidak Dicairkan</div>
                      </div>
                    ) : (
                      <div>
                        <strong style={{ fontSize: '0.82rem', color: '#15803d' }}>{r.realisasiKasir}</strong>
                        <div style={{ fontSize: '0.68rem', color: '#2563eb', fontWeight: 600 }}>{r.trxRef}</div>
                      </div>
                    )}
                  </td>

                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span
                      className="yys-pill-badge"
                      style={{
                        background:
                          r.statusTone === 'green'
                            ? '#dcfce7'
                            : '#fee2e2',
                        color:
                          r.statusTone === 'green'
                            ? '#15803d'
                            : '#991b1b',
                        fontWeight: 700,
                        fontSize: '0.68rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.25rem 0.65rem',
                      }}
                    >
                      {r.statusTone === 'green' ? (
                        <Check size={11} />
                      ) : r.statusTone === 'pink' ? (
                        <X size={11} />
                      ) : (
                        <span style={{ width: 6, height: 6, borderRadius: 1, background: '#991b1b', display: 'inline-block' }} />
                      )}
                      {r.statusAlur}
                    </span>
                  </td>

                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                      {r.actions.includes('eye') && (
                        <button
                          type="button"
                          className="yys-btn-outline"
                          style={{ padding: '0.3rem 0.55rem', borderRadius: 6 }}
                          title="Lihat Detail Permohonan"
                          onClick={() => navigate(`${BASE}/permintaan/${encodeURIComponent(r.id)}`)}
                        >
                          <Eye size={13} color="#1e40af" />
                        </button>
                      )}
                      {r.actions.includes('decide') && (
                        <button
                          type="button"
                          className="yys-btn-action"
                          style={{ background: '#7a0c16', color: '#ffffff', padding: '0.3rem 0.55rem', borderRadius: 6 }}
                          title="Tinjau & Putuskan"
                          onClick={() => navigate(`${BASE}/permintaan/${encodeURIComponent(r.id)}`)}
                        >
                          <PenTool size={13} />
                        </button>
                      )}
                      {r.actions.includes('doc') && (
                        <button
                          type="button"
                          className="yys-btn-outline"
                          style={{ padding: '0.3rem 0.55rem', borderRadius: 6 }}
                          title="Bukti SP2D"
                          onClick={() => toast.push(`Menampilkan Bukti Kasir SP2D ${r.id}...`)}
                        >
                          <FileText size={13} />
                        </button>
                      )}
                      {r.actions.includes('download') && (
                        <button
                          type="button"
                          className="yys-btn-outline"
                          style={{ padding: '0.3rem 0.55rem', borderRadius: 6 }}
                          title="Unduh Berkas"
                          onClick={() => toast.push(`Mengunduh berkas lampiran ${r.id}...`)}
                        >
                          <Download size={13} />
                        </button>
                      )}
                      {r.actions.includes('info') && (
                        <button
                          type="button"
                          className="yys-btn-outline"
                          style={{ width: 28, height: 28, padding: 0, borderRadius: '50%', justifyContent: 'center' }}
                          title="Informasi Penolakan"
                          onClick={() => toast.push('Pengajuan ditolak karena berada di luar RKAT yang telah disahkan.')}
                        >
                          <Info size={14} color="#64748b" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="yys-table-foot-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span>Menampilkan {filtered.length?(page-1)*pageSize+1:0} - {Math.min(page*pageSize,filtered.length)} dari {filtered.length} berkas pencairan kas</span>
            <span>•</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <span>Per halaman:</span>
              <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setCurrentPage(1)}}
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: 4,
                  padding: '0.15rem 0.4rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: '#0f172a',
                }}
              >
                <option>20</option>
                <option>50</option>
                <option>100</option>
              </select>
            </div>
          </div>

          <div className="yys-pagination-btns"><button className="yys-btn-outline" disabled={page<=1} onClick={()=>setCurrentPage(page-1)}>&lt;</button><span>{page} / {pageCount}</span><button className="yys-btn-outline" disabled={page>=pageCount} onClick={()=>setCurrentPage(page+1)}>&gt;</button></div>
        </div>
      </div>

      <footer className="yys-footer-bar">
        <span>© {new Date().getFullYear()} Yayasan Pendidikan Adzkia • Universitas Adzkia Padang. Hak Cipta Dilindungi.</span>
        <div className="yys-footer-right">
          <span className="yys-footer-badge">
            <Shield size={14} color="#15803d" /> Audit Trail Keuangan Terverifikasi
          </span>
          <span>v2.4.0-ERP</span>
        </div>
      </footer>
    </div>
  );
}
