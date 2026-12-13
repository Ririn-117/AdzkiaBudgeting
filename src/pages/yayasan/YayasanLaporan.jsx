import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { DonutChart } from '../../components/rektor/RektorParts';
import { useState } from 'react';
import {
  FileSpreadsheet,
  Printer,
  BookOpen,
  Search,
  RotateCcw,
  Scale,
  Receipt,
  Wallet,
  CheckSquare,
  Shield,
  Check,
} from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { useToast } from '../../components/ui/Toast';
import Modal from '../../components/ui/Modal';
import {useAuth} from '../../context/AuthContext';
import {downloadExcel,downloadPdf} from '../../utils/exportFile';

export default function YayasanLaporan() {
  const toast = useToast();
  const {user}=useAuth();

  const [periode, setPeriode] = useState('Semua periode');
  const [kategori, setKategori] = useState('Semua');
  const [tipeAkun, setTpeAkun] = useState('Semua');
  const [search, setSearch] = useState('');

  const [modalBukuKas, setModalBukuKas] = useState(false);
  const [modalPdf, setModalPdf] = useState(false);

  const live=useOriginalReport(periode),r=live.report;
  const availableCategories=[...new Set(r.ledger.map(s=>s.category).filter(Boolean))];
  const selected=r.ledger.filter(s=>(kategori==='Semua'||s.category===kategori)&&(!search||`${s.unit_name} ${s.title}`.toLowerCase().includes(search.toLowerCase())));
  const totals={approved:sum(selected,'approved'),paid:sum(selected,'paid'),real:sum(selected,'real'),silpa:sum(selected,'silpa')};
  const LAPORAN_SUMMARY={alokasiLegalRkat:totals.approved,alokasiSub:selected.length+' kegiatan',alokasiBadge:'Pagu SK',realisasiKasKeluar:totals.paid,realisasiSub:'Transaksi berstatus cair',realisasiBadge:ratio(totals.paid,totals.approved)+'% Cair',kasBelumDicairkan:Math.max(0,totals.approved-totals.paid),kasBelumSub:'Komitmen belum cair',kasBelumBadge:ratio(Math.max(0,totals.approved-totals.paid),totals.approved)+'% Tersisa',faktualLpjUnit:totals.real,faktualSub:'SILPA final: '+money(totals.silpa),faktualBadge:ratio(totals.real,totals.paid)+'% Sah',silpaBerjalan:totals.silpa};
  const LAPORAN_PILAR=segments(selected,'category','approved').map(g=>{const a=selected.filter(s=>s.category===g.key),paid=sum(a,'paid'),real=sum(a,'real'),silpa=sum(a,'silpa');return {id:g.key,title:g.label,dotColor:g.color,badge:'Kategori',subtitle:a.length+' kegiatan',pagu:g.pagu,dicairkan:paid,dicairkanPct:ratio(paid,g.pagu)+'%',dicairkanTone:'blue',faktualLpj:real,barMaroonPct:ratio(real,g.pagu),barCyanPct:ratio(Math.max(0,paid-real),g.pagu),terserapValid:ratio(real,g.pagu)+'%',silpaKas:ratio(silpa,g.pagu)+'%'};});
  const LAPORAN_TABLE_DATA=selected.map(s=>({id:s.code,unit:s.unit_name||'—',program:s.title||'—',pilar:s.category||'—',anggaranSah:s.approved,realisasiKasir:s.paid,kasBelumCair:Math.max(0,s.approved-s.paid),kwitansiLpj:s.real,silpaRetur:s.silpa,status:s.lpjStatus,statusTone:s.lpjStatus==='Final disahkan'?'green':'amber'}));
  const exportRows=()=>[['Unit','Kegiatan','Kategori','Disetujui','Cair','Belum cair','LPJ final sah','SILPA'],...LAPORAN_TABLE_DATA.map(s=>[s.unit,s.program,s.pilar,s.anggaranSah,s.realisasiKasir,s.kasBelumCair,s.kwitansiLpj,s.silpaRetur])];
  const handleReset = () => {
    setPeriode('Semua periode');
    setKategori('Semua');
    setTpeAkun('Semua');
    setSearch('');
    toast.push('Filter rekapitulasi laporan dikembalikan ke default.', 'info');
  };

  const handleExportXlsx = () => {
    downloadExcel('Laporan_Yayasan.xlsx',exportRows());
  };

  const filteredData = LAPORAN_TABLE_DATA.filter((row) => {
    const matchSearch =
      search === '' ||
      row.unit.toLowerCase().includes(search.toLowerCase()) ||
      row.program.toLowerCase().includes(search.toLowerCase());
    const matchKat =
      kategori === 'Semua' ||
      row.pilar===kategori;
    return matchSearch && matchKat;
  });

  return (
    <div className="yys-page"><ReportFeedback state={live}/>
      <div className="yys-header-area">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span className="yys-official-badge">
            <Shield size={12} /> DOKUMEN RESMI OTORITAS YAYASAN
          </span>
          <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
            • {periode}
          </span>
        </div>

        <div className="yys-header-row" style={{ marginTop: '0.25rem' }}>
          <h1 className="yys-title">Laporan Rekonsiliasi & Akuntabilitas Anggaran Yayasan <span className="yys-pill-badge blue" style={{ marginLeft: 8 }}>Data sistem</span></h1>
          <div className="yys-btn-group-header">
            <button
              type="button"
              className="yys-btn-outline"
              onClick={() => setModalBukuKas(true)}
            >
              <BookOpen size={14} /> Cetak Buku Kas
            </button>
            <button
              type="button"
              className="yys-btn-dark"
              onClick={handleExportXlsx}
            >
              <FileSpreadsheet size={14} /> Ekspor XLSX Detail
            </button>
            <button
              type="button"
              className="yys-btn-rekap"
              onClick={() => setModalPdf(true)}
            >
              <Printer size={14} /> Cetak Eksekutif PDF
            </button>
          </div>
        </div>
      </div>

      <div className="yys-kpi-grid cols-4">
        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">1. ALOKASI LEGAL RKAT</span>
            <div className="yys-kpi-icon-wrap blue">
              <Scale size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">{formatRupiah(LAPORAN_SUMMARY.alokasiLegalRkat)}</div>
          <div className="yys-kpi-sub">
            <span>{LAPORAN_SUMMARY.alokasiSub}</span>
            <span className="yys-pill-badge blue">{LAPORAN_SUMMARY.alokasiBadge}</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">2. REALISASI KAS KELUAR (KASIR)</span>
            <div className="yys-kpi-icon-wrap red">
              <Receipt size={17} />
            </div>
          </div>
          <div className="yys-kpi-value maroon">{formatRupiah(LAPORAN_SUMMARY.realisasiKasKeluar)}</div>
          <div className="yys-kpi-sub">
            <span>{LAPORAN_SUMMARY.realisasiSub}</span>
            <span className="yys-pill-badge red">{LAPORAN_SUMMARY.realisasiBadge}</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">3. KAS BELUM DICAIRKAN (RESERVE)</span>
            <div className="yys-kpi-icon-wrap blue">
              <Wallet size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">{formatRupiah(LAPORAN_SUMMARY.kasBelumDicairkan)}</div>
          <div className="yys-kpi-sub">
            <span>{LAPORAN_SUMMARY.kasBelumSub}</span>
            <span className="yys-pill-badge blue">{LAPORAN_SUMMARY.kasBelumBadge}</span>
          </div>
        </div>

        <div className="yys-kpi-card">
          <div className="yys-kpi-top">
            <span className="yys-kpi-title">4. FAKTUAL KWITANSI/LPJ UNIT</span>
            <div className="yys-kpi-icon-wrap blue">
              <CheckSquare size={17} />
            </div>
          </div>
          <div className="yys-kpi-value">{formatRupiah(LAPORAN_SUMMARY.faktualLpjUnit)}</div>
          <div className="yys-kpi-sub">
            <span>{LAPORAN_SUMMARY.faktualSub}</span>
            <span className="yys-pill-badge green">{LAPORAN_SUMMARY.faktualBadge}</span>
          </div>
        </div>
      </div>

      <div className="yys-laporan-filter-grid">
        <div>
          <label className="yys-filter-label">Rentang Periode / Kuartal</label>
          <select
            className="yys-filter-select"
            value={periode}
            onChange={(e) => setPeriode(e.target.value)}
          >
            {periods(live.data).map(x=><option key={x}>{x}</option>)}
          </select>
        </div>

        <div>
          <label className="yys-filter-label">Kategori Yayasan</label>
          <select
            className="yys-filter-select"
            value={kategori}
            onChange={(e) => setKategori(e.target.value)}
          >
            <option value="Semua">Semua kategori</option>{availableCategories.map(x=><option key={x}>{x}</option>)}
          </select>
        </div>

        <div>
          <label className="yys-filter-label">Tipe Akun Beban (COA)</label>
          <select
            className="yys-filter-select"
            value={tipeAkun}
            onChange={(e) => setTpeAkun(e.target.value)}
          >
            <option value="Semua">COA tidak tersedia pada laporan ini</option>
          </select>
        </div>

        <div>
          <label className="yys-filter-label">Pencarian Cepat</label>
          <div className="yys-search-wrap">
            <Search size={14} className="icon" />
            <input
              type="text"
              className="yys-filter-input"
              placeholder="Cari nama anggaran / unit..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div>
          <button
            type="button"
            className="yys-btn-outline"
            onClick={handleReset}
            style={{ width: '100%', justifyContent: 'center', height: '36px' }}
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      <div className="yys-pilar-grid">
        {LAPORAN_PILAR.map((p) => (
          <div key={p.id} className="yys-pilar-card">
            <div>
              <div className="yys-pilar-card-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: p.dotColor,
                      display: 'inline-block',
                    }}
                  />
                  <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>{p.title}</strong>
                </div>
                <span className="yys-pill-badge blue">{p.badge}</span>
              </div>
              <p className="yys-pilar-sub">{p.subtitle}</p>

              <div className="yys-pilar-stats">
                <div className="yys-pilar-row">
                  <span className="label">Pagu Disetujui:</span>
                  <span className="value">{formatRupiah(p.pagu)}</span>
                </div>
                <div className="yys-pilar-row">
                  <span className="label">Dicairkan Kasir:</span>
                  <span className={`value ${p.dicairkanTone}`}>
                    {formatRupiah(p.dicairkan)} ({p.dicairkanPct})
                  </span>
                </div>
                <div className="yys-pilar-row">
                  <span className="label">Faktual LPJ Sah:</span>
                  <span className="value" style={{ color: '#15803d' }}>
                    {formatRupiah(p.faktualLpj)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="yys-dual-bar-wrap" style={{ marginBottom: '0.35rem' }}>
                <div
                  className={`yys-dual-bar-segment ${p.dicairkanTone === 'maroon' ? 'maroon' : 'blue'}`}
                  style={{ width: `${p.barMaroonPct}%` }}
                />
                <div
                  className="yys-dual-bar-segment cyan"
                  style={{ width: `${p.barCyanPct}%` }}
                />
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.71rem',
                  color: '#64748b',
                }}
              >
                <span>Terserap Valid: {p.terserapValid}</span>
                <span>SILPA Kas: {p.silpaKas}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <section className="yys-table-card">
        <div className="yys-table-head-area">
          <div>
            <h3 className="yys-table-title">Matriks Rekonsiliasi Anggaran per Unit Kerja</h3>
            <p className="yys-table-sub">
              {new Set(selected.map(s=>s.unit_id)).size} Unit • {selected.length} kegiatan
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '0.72rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#15803d' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#15803d' }} />
              Faktual LPJ Lengkap
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#b45309' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#f59e0b' }} />
              LPJ Verifikasi Sebagian
            </span>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="yys-table yys-rekon-table">
            <thead>
              <tr>
                <th>UNIT KERJA / PROGRAM</th>
                <th>PILAR YAYASAN</th>
                <th>ANGGARAN SAH (RKAT)</th>
                <th>REALISASI KASIR (CAIR)</th>
                <th>KAS BELUM DICAIRKAN</th>
                <th>KWITANSI LPJ SAH</th>
                <th>SILPA / RETUR</th>
                <th>STATUS KEPATUHAN</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong style={{ display: 'block', color: '#0f172a', fontSize: '0.81rem' }}>
                      {row.unit}
                    </strong>
                    <span style={{ fontSize: '0.71rem', color: '#64748b' }}>{row.program}</span>
                  </td>
                  <td>
                    <span className="yys-pill-badge blue" style={{ whiteSpace: 'nowrap' }}>
                      {row.pilar}
                    </span>
                  </td>
                  <td>
                    <strong style={{ fontSize: '0.82rem' }}>{formatRupiah(row.anggaranSah)}</strong>
                  </td>
                  <td>
                    <strong style={{ fontSize: '0.82rem', color: '#991b1b' }}>
                      {formatRupiah(row.realisasiKasir)}
                    </strong>
                  </td>
                  <td>
                    <span style={{ color: '#1e40af', fontWeight: 600 }}>
                      {formatRupiah(row.kasBelumCair)}
                    </span>
                  </td>
                  <td>
                    <strong style={{ fontSize: '0.82rem', color: '#15803d' }}>
                      {formatRupiah(row.kwitansiLpj)}
                    </strong>
                  </td>
                  <td>
                    <span style={{ color: '#c2410c', fontWeight: 600 }}>
                      {formatRupiah(row.silpaRetur)}
                    </span>
                  </td>
                  <td>
                    <span className={`yys-pill-badge ${row.statusTone}`}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}

              <tr className="yys-rekon-total">
                <td>TOTAL KONSOLIDASI</td>
                <td>-</td>
                <td>{formatRupiah(LAPORAN_SUMMARY.alokasiLegalRkat)}</td>
                <td style={{ color: '#991b1b' }}>{formatRupiah(LAPORAN_SUMMARY.realisasiKasKeluar)}</td>
                <td style={{ color: '#1e40af' }}>{formatRupiah(LAPORAN_SUMMARY.kasBelumDicairkan)}</td>
                <td style={{ color: '#15803d' }}>{formatRupiah(LAPORAN_SUMMARY.faktualLpjUnit)}</td>
                <td style={{ color: '#c2410c' }}>{formatRupiah(LAPORAN_SUMMARY.silpaBerjalan)}</td>
                <td>
                  <span className="yys-pill-badge blue">Audit Siap</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <footer className="yys-footer-bar">
        <span>© {new Date().getFullYear()} Yayasan Pendidikan Adzkia • Universitas Adzkia Padang. Hak Cipta Dilindungi.</span>
        <div className="yys-footer-right">
          <span className="yys-footer-badge">
            <Shield size={14} color="#15803d" /> Audit Trail Keuangan Terverifikasi
          </span>
          <span>v2.4.0-ERP</span>
        </div>
      </footer>

      <Modal
        open={modalBukuKas}
        title="Cetak Buku Kas Yayasan"
        onClose={() => setModalBukuKas(false)}
        footer={
          <>
            <button
              type="button"
              className="u-btn u-btn-soft"
              onClick={() => setModalBukuKas(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="yys-btn-rekap"
              onClick={() => {
                downloadPdf('Buku_Kas_Yayasan.pdf',[['Kode','Kegiatan','Unit','Termin','Nominal','Status','SP2D'],...r.disb.filter(d=>selected.some(s=>String(s.id)===String(d.submission_id))).map(d=>[d.code,d.sub.title,d.sub.unit_name,d.termin,money(d.amount),d.status,d.sp2d_number||'—'])],{title:'Buku Kas Yayasan'});
                setModalBukuKas(false);
              }}
            >
              Cetak Sekarang
            </button>
          </>
        }
      >
        <div style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.6 }}>
          <p>
            Buku Kas Umum Yayasan Pendidikan Adzkia periode terpilih merangkum seluruh pencatatan
            transaksi pencairan yang tercatat dalam sistem.
          </p>
          <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: 8, marginTop: '0.75rem' }}>
            <div><strong>Akun Penampungan:</strong> Tidak tersedia pada laporan</div>
            <div><strong>Otorisator:</strong> {user?.name||'—'}</div>
            <div><strong>Total Realisasi:</strong> {formatRupiah(LAPORAN_SUMMARY.realisasiKasKeluar)}</div>
          </div>
        </div>
      </Modal>

      <Modal
        open={modalPdf}
        title="Cetak Laporan Eksekutif PDF"
        onClose={() => setModalPdf(false)}
        footer={
          <>
            <button
              type="button"
              className="u-btn u-btn-soft"
              onClick={() => setModalPdf(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="yys-btn-rekap"
              onClick={() => {
                downloadPdf('Laporan_Eksekutif_Yayasan.pdf',exportRows(),{title:'Laporan Eksekutif Yayasan'});
                setModalPdf(false);
              }}
            >
              Unduh PDF
            </button>
          </>
        }
      >
        <div style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.6 }}>
          <p>
            Dokumen Rekonsiliasi & Akuntabilitas Anggaran berdasarkan data sistem.
          </p>
          <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: 8, marginTop: '0.75rem' }}>
            <div><strong>Format Dokumen:</strong> Adobe PDF High Resolution (.pdf)</div>
            <div><strong>Total Pagu Konsolidasi:</strong> {formatRupiah(LAPORAN_SUMMARY.alokasiLegalRkat)}</div>
            <div><strong>Terserap Valid:</strong> {ratio(totals.paid,totals.approved)}% Cair ({ratio(totals.real,totals.paid)}% LPJ Sah)</div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
