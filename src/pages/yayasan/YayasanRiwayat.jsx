import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { DonutChart } from '../../components/rektor/RektorParts';
import { useState } from 'react';
import {
  FileText,
  CheckCircle2,
  Sliders,
  XCircle,
  Printer,
  FileSpreadsheet,
  Search,
  RotateCcw,
  Eye,
  Check,
  Shield,
  Clock,
  Download,
  Lock,
  X,
  FileCheck,
  Building,
  User,
} from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { downloadExcel, downloadPdf } from '../../utils/exportFile';
import { useToast } from '../../components/ui/Toast';
import Modal from '../../components/ui/Modal';


export default function YayasanRiwayat() {
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [kategoriFilter, setKategoriFilter] = useState('Semua');
  const [tahunFilter, setTahunFilter] = useState('Semua periode');
  const [nominalFilter, setNominalFilter] = useState('Semua');

  const live=useOriginalReport(tahunFilter),r=live.report;
  const RIWAYAT_LIST=r.history.filter(h=>h.role==='yayasan').map(h=>({id:h.code,ref:h.sub.code,tglPutusan:date(h.date),jamPutusan:'',tanggal:date(h.date),unit:h.sub.unit_name||'—',program:h.sub.title||'—',programFull:h.sub.title||'—',kategori:h.sub.category||'—',kategoriLengkap:h.sub.category||'—',pic:h.sub.pic||'—',picTitle:'',kodeRek:'—',nominal:h.amount||0,nominalDiajukan:h.amount||0,nominalDisetujui:h.action==='approve'?h.amount||0:0,keputusan:h.action==='approve'?'Disetujui Penuh':'Ditolak',keputusanTone:h.action==='approve'?'green':'red',statusBadge:h.action==='approve'?'Disetujui':'Ditolak',statusBadgeTone:h.action==='approve'?'green':'red',persetujuanKet:h.note||'—',persetujuanKetTone:'blue',otorisator:h.actor||'—',tteText:'Tidak tercatat',tteValid:false,catatanResmi:h.note||'—',ipAuth:'—',sha256:'—',uuidBsre:'—',tglMasuk:'—',waktuLengkap:date(h.date),documents:[],timeline:[{step:'Keputusan Yayasan',time:date(h.date),desc:h.note||'—',tone:'blue'}]}));
  const approved=RIWAYAT_LIST.filter(x=>x.keputusan==='Disetujui Penuh'),rejected=RIWAYAT_LIST.filter(x=>x.keputusan==='Ditolak');
  const RIWAYAT_KPI={totalKeputusan:RIWAYAT_LIST.length,totalNominal:sum(RIWAYAT_LIST,'nominal'),disetujuiPenuh:approved.length,disetujuiPenuhPct:ratio(approved.length,RIWAYAT_LIST.length)+'%',disetujuiPenuhNominal:sum(approved,'nominal'),disetujuiBersyarat:0,disetujuiBersyaratKoreksi:0,ditolakYayasan:rejected.length,ditolakYayasanPct:ratio(rejected.length,RIWAYAT_LIST.length)+'%'};
  const [activeTags,setActiveTags]=useState([]);
  const [selectedItem, setSelectedItem] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize,setPageSize]=useState(5);

  const removeTag = (tagId) => {
    setActiveTags((prev) => prev.filter((t) => t.id !== tagId));
  };

  const resetAllFilters = () => {
    setSearch('');
    setStatusFilter('Semua');
    setKategoriFilter('Semua');
    setTahunFilter('Semua periode');
    setNominalFilter('Semua');
    setActiveTags([]);
    toast.push('Semua filter riwayat keputusan berhasil direset.', 'info');
  };

  const handleExportAudit = () => {
    downloadExcel('Riwayat_Keputusan_Yayasan.xlsx', [
      ['No. Register', 'Referensi', 'Tanggal', 'Unit', 'Program / Kegiatan', 'Kategori', 'Nominal', 'Keputusan'],
      ...filteredList.map((r) => [r.id, r.ref, r.tanggal || r.tgl || '-', r.unit, r.program, r.kategori, r.nominal, r.keputusan]),
    ], 'Riwayat_Yayasan');
    toast.push('Arsip Audit Trail diekspor ke Excel (.xlsx).');
  };

  const handleCetakRegister = () => {
    downloadPdf('Buku_Register_Otorisasi_Yayasan.pdf', [
      ['No. Register', 'Referensi', 'Unit', 'Program / Kegiatan', 'Kategori', 'Nominal', 'Keputusan'],
      ...filteredList.map((r) => [r.id, r.ref, r.unit, r.program, r.kategori, formatRupiah(r.nominal), r.keputusan]),
    ], { title: 'Buku Register Otorisasi Anggaran Yayasan' });
    toast.push('Buku Register Otorisasi diekspor ke PDF (.pdf).');
  };

  const filteredList = RIWAYAT_LIST.filter((row) => {
    const matchSearch =
      search === '' ||
      row.id.toLowerCase().includes(search.toLowerCase()) ||
      row.ref.toLowerCase().includes(search.toLowerCase()) ||
      row.program.toLowerCase().includes(search.toLowerCase()) ||
      row.unit.toLowerCase().includes(search.toLowerCase());

    const matchStatus =
      statusFilter === 'Semua' || row.keputusan.toUpperCase().includes(statusFilter.toUpperCase());

    const matchKategori =
      kategoriFilter === 'Semua' || row.kategori.includes(kategoriFilter);

    return matchSearch && matchStatus && matchKategori && (nominalFilter==='Semua'||(nominalFilter==='high'?row.nominal>100000000:row.nominal<=100000000));
  });

  const pageCount=Math.max(1,Math.ceil(filteredList.length/pageSize)), page=Math.min(currentPage,pageCount);
  return (
    <div className="yys-page"><ReportFeedback state={live}/>
      <div className="yys-kpi-grid cols-4">
        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">TOTAL KEPUTUSAN</span>
            <div className="yys-kpi-icon-wrap blue">
              <FileCheck size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">
            <span style={{ fontSize: '1.45rem', fontWeight: 800 }}>{RIWAYAT_KPI.totalKeputusan}</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#64748b', marginLeft: 4 }}>
              Berkas Selesai
            </span>
          </div>
          <div className="yys-kpi-sub">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#15803d' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
              Akumulasi: {formatRupiah(RIWAYAT_KPI.totalNominal)}
            </span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">DISETUJUI PENUH</span>
            <div className="yys-kpi-icon-wrap green">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="yys-kpi-value" style={{ color: '#15803d' }}>
            <span style={{ fontSize: '1.45rem', fontWeight: 800 }}>{RIWAYAT_KPI.disetujuiPenuh}</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#15803d', marginLeft: 4 }}>
              ({RIWAYAT_KPI.disetujuiPenuhPct})
            </span>
          </div>
          <div className="yys-kpi-sub">
            <span>{formatRupiah(RIWAYAT_KPI.disetujuiPenuhNominal)} Terealisasi</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">DISETUJUI BERSYARAT</span>
            <div className="yys-kpi-icon-wrap amber">
              <Sliders size={17} />
            </div>
          </div>
          <div className="yys-kpi-value" style={{ color: '#b45309' }}>
            <span style={{ fontSize: '1.45rem', fontWeight: 800 }}>{RIWAYAT_KPI.disetujuiBersyarat}</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#b45309', marginLeft: 4 }}>
              Termin / SPK
            </span>
          </div>
          <div className="yys-kpi-sub">
            <span>Koreksi efisiensi: -{formatRupiah(RIWAYAT_KPI.disetujuiBersyaratKoreksi)}</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">DITOLAK YAYASAN</span>
            <div className="yys-kpi-icon-wrap red">
              <XCircle size={17} />
            </div>
          </div>
          <div className="yys-kpi-value" style={{ color: '#b91c1c' }}>
            <span style={{ fontSize: '1.45rem', fontWeight: 800 }}>{RIWAYAT_KPI.ditolakYayasan}</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#b91c1c', marginLeft: 4 }}>
              ({RIWAYAT_KPI.ditolakYayasanPct})
            </span>
          </div>
          <div className="yys-kpi-sub">
            <span>Dialihkan ke Non-RKA / Evaluasi</span>
          </div>
        </div>
      </div>

      <section className="yys-table-card">
        <div className="yys-table-head-area" style={{ padding: '1.25rem 1.4rem' }}>
          <div className="yys-table-title-wrap">
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 8,
                background: '#7a0c16',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <FileText size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 className="yys-table-title" style={{ fontSize: '1.05rem' }}>
                  Riwayat Keputusan Pencairan Yayasan
                </h2>
                <span className="yys-pill-badge blue">{tahunFilter}</span>
              </div>
              <p className="yys-table-sub" style={{ marginTop: '0.2rem' }}>
                Arsip keputusan pencairan dana berdasarkan catatan persetujuan Yayasan pada sistem.
              </p>
            </div>
          </div>

          <div className="yys-btn-group-header">
            <button
              type="button"
              className="yys-btn-outline"
              onClick={handleCetakRegister}
            >
              <Printer size={14} /> Cetak Buku Register
            </button>
            <button
              type="button"
              className="yys-btn-dark"
              onClick={handleExportAudit}
            >
              <Download size={14} /> Ekspor Excel (.xlsx)
            </button>
          </div>
        </div>

        <div style={{ padding: '0.85rem 1.4rem', borderBottom: '1px solid #f1f5f9', background: '#ffffff' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.6fr 1.1fr 1.1fr 1.1fr 1fr',
              gap: '0.65rem',
              alignItems: 'end',
            }}
          >
            <div>
              <label className="yys-filter-label">Pencarian No. Register / Kegiatan / PIC</label>
              <div className="yys-search-wrap">
                <Search size={14} className="icon" />
                <input
                  type="text"
                  className="yys-filter-input"
                  placeholder="Cari: REG-YAY/2025, nama kegiatan, atau peng..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="yys-filter-label">Status Keputusan</label>
              <select
                className="yys-filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="Semua">Semua Status</option>
                <option value="DISETUJUI PENUH">Disetujui Penuh</option>
                <option value="DISETUJUI BERSYARAT">Disetujui Bersyarat</option>
                <option value="Ditolak">Ditolak Yayasan</option>
              </select>
            </div>

            <div>
              <label className="yys-filter-label">Kategori Yayasan</label>
              <select
                className="yys-filter-select"
                value={kategoriFilter}
                onChange={(e) => setKategoriFilter(e.target.value)}
              >
                <option value="Semua">Semua Kategori</option>
                {[...new Set(RIWAYAT_LIST.map(x=>x.kategori))].map(x=><option key={x}>{x}</option>)}
              </select>
            </div>

            <div>
              <label className="yys-filter-label">Tahun/Periode</label>
              <select
                className="yys-filter-select"
                value={tahunFilter}
                onChange={(e) => setTahunFilter(e.target.value)}
              >
                {periods(live.data).map(x=><option key={x}>{x}</option>)}
              </select>
            </div>

            <div>
              <label className="yys-filter-label">Rentang Nominal</label>
              <select
                className="yys-filter-select"
                value={nominalFilter}
                onChange={(e) => setNominalFilter(e.target.value)}
              >
                <option value="Semua">Semua Nominal</option>
                <option value="high">&gt; Rp 100.000.000</option>
                <option value="low">&lt; Rp 100.000.000</option>
              </select>
            </div>
          </div>

          <div className="yys-active-filters-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600 }}>Filter aktif:</span>
              {activeTags.map((tag) => (
                <span key={tag.id} className="yys-filter-tag">
                  {tag.label}
                  <span className="close-btn" onClick={() => removeTag(tag.id)}>
                    ×
                  </span>
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={resetAllFilters}
              style={{
                background: 'none',
                border: 'none',
                color: '#b91c1c',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Reset Semua Filter
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="yys-table yys-riwayat-table">
            <thead>
              <tr>
                <th>NO. REGISTER YAYASAN / PERMINTAAN</th>
                <th>UNIT &amp; PENANGGUNG JAWAB</th>
                <th>NAMA PROGRAM / KEGIATAN</th>
                <th>KATEGORI</th>
                <th>NOMINAL DIAJUKAN -&gt; DISETUJUI</th>
                <th>HASIL KEPUTUSAN</th>
                <th>TANGGAL PUTUSAN</th>
                <th>OTORISATOR &amp; DIGITAL TTE</th>
                <th style={{ textAlign: 'center' }}>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {filteredList.slice((page-1)*pageSize,page*pageSize).map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong style={{ color: '#7a0c16', fontSize: '0.81rem', display: 'block' }}>
                      {row.id}
                    </strong>
                    <span style={{ color: '#64748b', fontSize: '0.71rem', display: 'block' }}>
                      {row.ref}
                    </span>
                    <span
                      className={`yys-pill-badge ${row.statusBadgeTone}`}
                      style={{ marginTop: 3, fontSize: '0.66rem' }}
                    >
                      {row.statusBadge}
                    </span>
                  </td>

                  <td>
                    <strong style={{ color: '#0f172a', fontSize: '0.81rem', display: 'block' }}>
                      {row.unit}
                    </strong>
                    <span style={{ color: '#475569', fontSize: '0.71rem', display: 'block' }}>
                      {row.pic}
                    </span>
                    <span style={{ color: '#64748b', fontSize: '0.68rem', display: 'block' }}>
                      {row.picTitle}
                    </span>
                  </td>

                  <td>
                    <strong style={{ color: '#0f172a', fontSize: '0.8rem', display: 'block', maxWidth: 210 }}>
                      {row.program}
                    </strong>
                    <span style={{ color: '#64748b', fontSize: '0.7rem' }}>
                      {row.kodeRek}
                    </span>
                  </td>

                  <td>
                    <span className="yys-pill-badge blue" style={{ whiteSpace: 'nowrap' }}>
                      {row.kategori}
                    </span>
                  </td>

                  <td>
                    <span style={{ color: '#64748b', textDecoration: 'line-through', fontSize: '0.72rem', display: 'block' }}>
                      — {formatRupiah(row.nominalDiajukan)}
                    </span>
                    <strong
                      style={{
                        fontSize: '0.85rem',
                        color: row.nominalDisetujui === 0 ? '#b91c1c' : '#0f172a',
                        display: 'block',
                      }}
                    >
                      {formatRupiah(row.nominalDisetujui)}
                    </strong>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        color:
                          row.persetujuanKetTone === 'green'
                            ? '#15803d'
                            : row.persetujuanKetTone === 'amber'
                            ? '#b45309'
                            : '#b91c1c',
                        fontWeight: 600,
                      }}
                    >
                      {row.persetujuanKet}
                    </span>
                  </td>

                  <td>
                    <span className={`yys-pill-badge ${row.keputusanTone}`} style={{ whiteSpace: 'nowrap' }}>
                      {row.keputusanTone === 'green' && <Check size={11} />}
                      {row.keputusanTone === 'red' && <X size={11} />}
                      {row.keputusan}
                    </span>
                  </td>

                  <td>
                    <strong style={{ color: '#0f172a', fontSize: '0.79rem', display: 'block' }}>
                      {row.tglPutusan}
                    </strong>
                    <span style={{ color: '#64748b', fontSize: '0.7rem' }}>
                      {row.jamPutusan}
                    </span>
                  </td>

                  <td>
                    <div className="yys-user-cell">
                      <div className="avatar-mini">
                        <User size={14} />
                      </div>
                      <div>
                        <strong style={{ fontSize: '0.76rem', color: '#0f172a', display: 'block' }}>
                          {row.otorisator}
                        </strong>
                        <span
                          style={{
                            fontSize: '0.69rem',
                            color: row.tteValid ? '#15803d' : '#64748b',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.2rem',
                          }}
                        >
                          {row.tteValid && <Check size={11} />} {row.tteText}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="yys-btn-outline"
                      style={{ padding: '0.35rem 0.55rem', borderRadius: 6 }}
                      onClick={() => setSelectedItem(row)}
                      title="Lihat Lembar Putusan Otorisator"
                    >
                      <Eye size={15} color="#1e40af" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="yys-pagination-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span>Menampilkan {filteredList.length?(page-1)*pageSize+1:0} - {Math.min(page*pageSize,filteredList.length)} dari {filteredList.length} riwayat keputusan</span>
            <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setCurrentPage(1)}}
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: 5,
                fontSize: '0.72rem',
                padding: '0.2rem 0.4rem',
                color: '#334155',
              }}
            >
              <option value={5}>5 per halaman</option>
              <option value={10}>10 per halaman</option>
              <option value={25}>25 per halaman</option>
            </select>
          </div>

          <div className="yys-pagination-btns"><button className="yys-page-btn" disabled={page<=1} onClick={()=>setCurrentPage(page-1)}>&lt;</button><span>{page} / {pageCount}</span><button className="yys-page-btn" disabled={page>=pageCount} onClick={()=>setCurrentPage(page+1)}>&gt;</button></div>
        </div>
      </section>

      <footer className="yys-footer-bar">
        <span>© {new Date().getFullYear()} Yayasan Pendidikan Adzkia • Universitas Adzkia Padang. Hak Cipta Dilindungi.</span>
        <div className="yys-footer-right">
          <span className="yys-footer-badge">
            <Shield size={14} color="#15803d" /> Audit Trail Keuangan Tercatat
          </span>
          <span>v2.4.0-ERP</span>
        </div>
      </footer>

      {selectedItem && (
        <Modal
          open={Boolean(selectedItem)}
          onClose={() => setSelectedItem(null)}
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: '#7a0c16',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Check size={18} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.98rem', color: '#0f172a' }}>{selectedItem.id}</strong>
                  <span className={`yys-pill-badge ${selectedItem.keputusanTone}`}>
                    {selectedItem.keputusan}
                  </span>
                </div>
                <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: 1 }}>
                  Ref. Permintaan Asal: {selectedItem.ref} • Tgl Masuk: {selectedItem.tglMasuk}
                </div>
              </div>
            </div>
          }
          footer={
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span style={{ fontSize: '0.73rem', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Lock size={13} /> Dokumen Read-Only (Telah Terkunci di Buku Besar Yayasan)
              </span>
              <button
                type="button"
                className="yys-btn-outline"
                style={{ background: '#dbeafe', color: '#1e40af', borderColor: '#bfdbfe', fontWeight: 700 }}
                onClick={() => setSelectedItem(null)}
              >
                Tutup Jendela
              </button>
            </div>
          }
        >
          <div className="yys-putusan-modal">
            <div className="yys-putusan-ringkasan-card">
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: '0.69rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em', display: 'block', marginBottom: 2 }}>
                  RINGKASAN PUTUSAN OTORISATOR
                </span>
                <span style={{ fontSize: '0.73rem', color: '#64748b', display: 'block' }}>Nominal Diajukan</span>
                <span style={{ fontSize: '0.85rem', color: '#64748b', textDecoration: 'line-through', fontWeight: 600 }}>
                  {formatRupiah(selectedItem.nominalDiajukan)}
                </span>

                <div style={{ marginTop: '0.75rem' }}>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Kegiatan</span>
                  <strong style={{ fontSize: '0.85rem', color: '#0f172a', display: 'block' }}>
                    {selectedItem.programFull || selectedItem.program}
                  </strong>
                </div>

                <div style={{ marginTop: '0.5rem', display: 'flex', gap: '2rem' }}>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Unit Pemohon</span>
                    <strong style={{ fontSize: '0.78rem', color: '#0f172a' }}>{selectedItem.unit}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Kategori Yayasan</span>
                    <strong style={{ fontSize: '0.78rem', color: '#1e40af' }}>{selectedItem.kategoriLengkap}</strong>
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <span style={{ fontSize: '0.73rem', color: '#15803d', fontWeight: 600, display: 'block' }}>
                  Nominal Disetujui Otorisator
                </span>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#047857' }}>
                  {formatRupiah(selectedItem.nominalDisetujui)}
                </div>
              </div>
            </div>

            <div className="yys-putusan-catatan-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#7a0c16' }}>
                <FileText size={15} />
                <strong style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  CATATAN RESMI OTORISATOR
                </strong>
              </div>
              <p className="yys-putusan-quote">"{selectedItem.catatanResmi}"</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.71rem', color: '#78350f', borderTop: '1px dashed #fde68a', paddingTop: '0.45rem' }}>
                <span>Diputuskan pada: <strong>{selectedItem.waktuLengkap}</strong></span>
                <span>IP: <strong>{selectedItem.ipAuth}</strong></span>
              </div>
            </div>

            <div className="yys-putusan-bsre-card">
              <span style={{ fontSize: '0.69rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em', fontWeight: 700, display: 'block' }}>
                VALIDASI SERTIFIKASI OTORISATOR DIGITAL (BSRE)
              </span>

              <div className="yys-bsre-grid">
                <div className="yys-bsre-qr">
                  <span className="u-hint">QR tidak tersedia</span>
                  <span style={{ fontSize: '0.65rem', fontFamily: 'monospace', color: '#64748b' }}>
                    UUID: {selectedItem.uuidBsre}
                  </span>
                </div>

                <div style={{ flex: 1 }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0f172a', display: 'block' }}>
                    {selectedItem.otorisator}
                  </strong>
                  <span style={{ fontSize: '0.73rem', color: '#b91c1c', display: 'block', marginBottom: 4 }}>
                    Otorisator Yayasan
                  </span>

                  <div className="yys-bsre-hash-box">
                    SHA256: {selectedItem.sha256}
                  </div>

                  <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Check size={13} /> Sertifikat digital tidak tercatat
                  </span>
                </div>
              </div>
            </div>

            <div className="yys-putusan-timeline-card">
              <span style={{ fontSize: '0.69rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em', fontWeight: 700, display: 'block' }}>
                KRONOLOGI RIWAYAT PERJALANAN BERKAS
              </span>

              <div className="yys-kronologi-list">
                {selectedItem.timeline.map((step, idx) => (
                  <div key={step.step} className="yys-kronologi-item">
                    <div className={`yys-kronologi-dot ${step.tone}`}>
                      <Check size={12} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.78rem', color: '#0f172a' }}>{step.step}</strong>
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>{step.time}</span>
                      </div>
                      <p style={{ margin: '0.15rem 0 0', fontSize: '0.73rem', color: '#475569' }}>
                        {step.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="yys-putusan-arsip-card">
              <span style={{ fontSize: '0.69rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em', fontWeight: 700, display: 'block' }}>
                TAUTAN ARSIP SK &amp; DOKUMEN KEUANGAN
              </span>

              {selectedItem.documents.map((doc) => (
                <div key={doc.name} className="yys-arsip-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 6,
                        background: doc.type === 'pdf' ? '#fee2e2' : doc.type === 'sp2d' ? '#dcfce7' : '#eff6ff',
                        color: doc.type === 'pdf' ? '#b91c1c' : doc.type === 'sp2d' ? '#15803d' : '#1e40af',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <FileText size={16} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '0.77rem', color: '#0f172a', display: 'block' }}>
                        {doc.name}
                      </strong>
                      <span style={{ fontSize: '0.7rem', color: '#64748b' }}>{doc.desc}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="yys-btn-outline"
                    style={{ padding: '0.35rem 0.6rem' }}
                    onClick={() => toast.push(`Mengunduh berkas ${doc.name}...`)}
                    title="Unduh Berkas"
                  >
                    <Download size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
