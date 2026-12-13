import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum as sumField, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { useMemo, useState } from 'react';
import { AlertTriangle, BadgeCheck, CheckCircle2, ClipboardCheck, Download, FileSearch, FileText, Landmark, PiggyBank, Printer, Receipt, Search, Wallet } from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { downloadExcel } from '../../utils/exportFile';
import { exportReportPdf } from '../../utils/rektorExport';

import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { FilterSelect, ReadOnlyTag, StackBar } from '../../components/rektor/RektorParts';


export default function LaporanLpj() {
  const toast = useToast();
  const [period,setPeriod]=useState(ALL);
  const live=useOriginalReport(period),r=live.report;
  const LPJ_ROWS=lpjRows(r), UNITS=['Semua Unit & Lembaga',...new Set(LPJ_ROWS.map(x=>x.unit))];
  const LPJ_STATUS_OPTIONS=[['','Semua status'],['bap','Disetujui'],['klarifikasi','Revisi'],['uji','Dalam pemeriksaan']];
  const bucket=k=>{const a=LPJ_ROWS.filter(x=>x.statusKey===k);return {amount:a.reduce((s,x)=>s+x.real,0),laporan:a.length,dokumen:a.length};};
  const S={bap:{amount:r.stats.real,laporan:r.finals.length},klarifikasi:bucket('klarifikasi'),uji:bucket('uji'),silpa:{amount:r.stats.silpa,unit:new Set(r.finals.filter(l=>Number(l.silpa_amount)>0).map(l=>l.sub.unit_id)).size},total:{amount:LPJ_ROWS.reduce((s,x)=>s+x.real,0),berkas:LPJ_ROWS.length},pencairan:{amount:r.stats.paid,kegiatan:r.ledger.filter(s=>s.paid>0).length},terdaftar:{amount:r.stats.real},sisaKas:{amount:Math.max(0,r.stats.paid-r.stats.real-r.stats.silpa)}};
  const LPJ_RECON=[['Realisasi final sah',r.stats.real,'#15803d'],['SILPA final',r.stats.silpa,'#d97706'],['Belum dipertanggungjawabkan final',S.sisaKas.amount,'#94a3b8']].map(([label,n,color],i)=>({key:i,label,percent:ratio(n,r.stats.paid),color}));
  const LPJ_TAX={persen:'—',rows:[{label:'Validasi DJP',tone:'slate',value:'Tidak tersedia'}]};

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [unit, setUnit] = useState(UNITS[0]);
  const [detail, setDetail] = useState(null);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return LPJ_ROWS.filter((r) =>
      (!status || r.statusKey === status) &&
      (unit === UNITS[0] || r.unit === unit) &&
      (!term || `${r.id} ${r.title} ${r.ref}`.toLowerCase().includes(term)));
  }, [q, status, unit, LPJ_ROWS]);

  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const d = detail?.detail;

  const exportExcel = () => {
    downloadExcel('Rekap_Audit_LPJ.xlsx', [
      ['No. LPJ', 'Tanggal', 'Unit', 'Kegiatan', 'Referensi', 'Pencairan Disetujui', 'Realisasi LPJ', 'SiLPA', 'Pajak', 'Status Audit BKPU'],
      ...rows.map((r) => [r.id, r.tgl, `${r.unit} / ${r.fak}`, r.title, r.ref, r.cair, r.real, r.silpa, r.pajak, r.status]),
    ], 'Audit_LPJ');
    toast.push('Rekap audit LPJ diekspor ke Excel (.xlsx).');
  };
  const printBap = () => {
    exportReportPdf({
      filename: 'Berita_Acara_Rekonsiliasi_LPJ.pdf',
      title: 'Berita Acara Rekonsiliasi Kas: Pencairan vs Pertanggungjawaban LPJ',
      subtitle: 'BKPU & SPI Pengawasan • Mode read-only',
      head: ['No. LPJ', 'Unit', 'Kegiatan', 'Pencairan', 'Realisasi LPJ', 'SiLPA', 'Pajak', 'Status Audit'],
      body: rows.map((r) => [r.id, r.unit, r.title, formatRupiah(r.cair), formatRupiah(r.real), formatRupiah(r.silpa), r.pajak, r.status]),
    });
    toast.push('Berita acara rekonsiliasi dicetak sebagai PDF.');
  };

  return (
    <div className="upage"><ReportFeedback state={live}/>
      <PageHeader
        crumbs={[{ label: 'Pengawasan' }, { label: 'Fiskal & Akuntabilitas • BKPU & SPI' }, { label: 'Laporan LPJ' }]}
        title="Laporan Pertanggungjawaban (LPJ) & Kepatuhan Fiskal"
        accent
        badge={<ReadOnlyTag />}
        actions={
          <>
            <button type="button" className="u-btn u-btn-outline" onClick={exportExcel}><Download size={15} /> Unduh Rekap Audit LPJ (.xlsx)</button>
            <button type="button" className="u-btn u-btn-primary" onClick={printBap}><Printer size={15} /> Cetak Berita Acara Rekonsiliasi</button>
          </>
        }
      />

      <section className="card">
        <div className="rk-filters cols-5" style={{ gridTemplateColumns: '1.4fr 1fr 1fr 1fr' }}>
          <label className="u-field">
            <span className="rk-filter-label">Cari Nomor LPJ / Judul</span>
            <div className="u-iwrap"><Search size={15} className="ic" /><input className="u-input has-ic" placeholder="Cari nomor LPJ / judul..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </label>
          <FilterSelect label="Periode Akademik" value={period} onChange={setPeriod} options={periods(live.data)} />
          <FilterSelect label="Status Audit BKPU" value={status} onChange={setStatus} options={LPJ_STATUS_OPTIONS} />
          <FilterSelect label="Unit / Fakultas" value={unit} onChange={setUnit} options={UNITS} />
        </div>
      </section>

      <section className="u-sum-grid">
        <SummaryCard tone="green" label="LPJ Final Disahkan" icon={BadgeCheck} value={formatRupiah(S.bap.amount)} sub={`${S.bap.laporan} Laporan`}>
          <p className="u-sum-sub">Status final disetujui</p>
        </SummaryCard>
        <SummaryCard tone="maroon" label="LPJ Perlu Revisi" icon={AlertTriangle} value={formatRupiah(S.klarifikasi.amount)} sub={`${S.klarifikasi.dokumen} Dokumen`}>
          <p className="u-sum-sub">Status revisi</p>
        </SummaryCard>
        <SummaryCard tone="rose" label="SILPA LPJ Final" icon={PiggyBank} value={formatRupiah(S.silpa.amount)} sub={`${S.silpa.unit} Unit`}>
          <p className="u-sum-sub">Sisa dana tercatat</p>
        </SummaryCard>
        <SummaryCard tone="navy" label="Realisasi Dilaporkan (Semua LPJ)" icon={ClipboardCheck} value={formatRupiah(S.total.amount)} sub={`${S.total.berkas} Berkas`}>
          <p className="u-sum-sub">Nilai riil</p>
        </SummaryCard>
        <SummaryCard tone="blue" label="Uji Kuitansi (BKPU)" icon={FileSearch} value={formatRupiah(S.uji.amount)} sub={`${S.uji.dokumen} Dokumen`}>
          <p className="u-sum-sub">Proses uji fisik</p>
        </SummaryCard>
      </section>

      <section className="rk-grid-2">
        <div className="card">
          <div className="rk-sec-title">
            <div><h2>Rekonsiliasi Kas: Pencairan vs Pertanggungjawaban LPJ</h2><p>Perbandingan rasio dana kas operasional yang telah dicairkan oleh kasir bendahara terhadap belanja riil yang telah teruji fisiknya oleh BKPU.</p></div>
            <span className="u-badge u-badge-navy">Rekonsiliasi data sistem</span>
          </div>
          <div className="rk-recon-stats">
            <span>Total Pencairan Disalurkan: <b>{formatRupiah(S.pencairan.amount)} (100%)</b></span>
            <span>Belum dipertanggungjawabkan final: <b>{formatRupiah(S.sisaKas.amount)}</b></span>
          </div>
          <StackBar segments={LPJ_RECON} />
          <div className="rk-recon-legend">
            {LPJ_RECON.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label} ({String(s.percent).replace('.', ',')}%)</span>)}
          </div>
          <div className="u-sum-grid cols-4" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginTop: '1.1rem' }}>
            <SummaryCard tone="blue" label="Pencairan Kasir (SP2D)" icon={Wallet} value={formatRupiah(S.pencairan.amount)} sub={`${S.pencairan.kegiatan} Kegiatan Total`} />
            <SummaryCard tone="green" label="LPJ Final Sah" icon={Receipt} value={formatRupiah(S.terdaftar.amount)} sub={`${ratio(S.terdaftar.amount,S.pencairan.amount)}% dari nilai cair`} />
            <SummaryCard tone="maroon" label="Kas Sisa Belum LPJ" icon={Landmark} value={formatRupiah(S.sisaKas.amount)} sub="Belum ditutup LPJ final" />
          </div>
        </div>

        <div className="card">
          <div className="rk-sec-title">
            <div><h2>Kepatuhan Perpajakan</h2><p>Data integrasi perpajakan belum tersedia.</p></div>
          </div>
          <div className="rk-tax-big"><strong>{String(LPJ_TAX.persen).replace('.', ',')}</strong><span>VALIDASI DJP</span></div>
          {LPJ_TAX.rows.map((t) => (
            <div key={t.label} className="rk-tax-row"><span>{t.label}</span><StatusBadge tone={t.tone}>{t.value}</StatusBadge></div>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="rk-sec-title">
          <div><h2>Daftar Pertanggungjawaban Riil & Uji BKPU</h2><p>{rows.length} dari {LPJ_ROWS.length} berkas terdata • data terintegrasi sistem Akuntansi Keuangan UnAdzkia</p></div>
        </div>
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 1150 }}>
            <thead>
              <tr>
                <th>No. LPJ & Tanggal</th>
                <th>Unit & Fakultas</th>
                <th>Program Kerja / Referensi</th>
                <th className="num">Pencairan Disetujui</th>
                <th className="num">Realisasi LPJ</th>
                <th>Sisa Kas (SiLPA)</th>
                <th>Pajak</th>
                <th>Status Audit BKPU</th>
                <th>Aksi Pengawasan</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9}><div className="u-empty"><strong>Tidak ada berkas LPJ</strong>Tidak ada data yang cocok dengan filter ini.</div></td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className={r.statusKey === 'klarifikasi' ? 'row-warn' : ''}>
                  <td><span className="u-id">{r.id}</span><span className="u-cell-sub">{r.tgl}</span></td>
                  <td className="rk-unit-cell"><strong>{r.unit}</strong><span>{r.fak}</span></td>
                  <td className="rk-act"><strong>{r.title}</strong><span>{r.ref}</span></td>
                  <td className="num">{formatRupiah(r.cair)}</td>
                  <td className="num strong">{formatRupiah(r.real)}</td>
                  <td>{r.silpaLabel}</td>
                  <td><StatusBadge tone={r.pajakTone}>{r.pajak}</StatusBadge></td>
                  <td><StatusBadge tone={r.statusTone} dot>{r.status}</StatusBadge></td>
                  <td>
                    <button type="button" className={`u-btn u-btn-sm ${r.detail ? 'u-btn-primary' : 'u-btn-outline'}`} onClick={() => setDetail(r)}>
                      <FileText size={13} /> {r.statusKey === 'klarifikasi' ? 'Perlu Klarifikasi Bukti' : 'Tinjau Berkas'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="rk-total-label">Total catatan LPJ terpilih</td>
                <td className="num">{formatRupiah(sum('cair'))}</td>
                <td className="num">{formatRupiah(sum('real'))}</td>
                <td>{formatRupiah(sum('silpa'))}</td>
                <td colSpan={3}><span className="u-hint">SILPA tercatat pada LPJ; bukan bukti setoran bank.</span></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="u-tfoot-bar"><span>Menampilkan <b>{rows.length}</b> dari <b>{LPJ_ROWS.length}</b> berkas pertanggungjawaban terdaftar</span><span>Mode audit eksekutif (read-only)</span></div>
      </section>

      <Modal
        open={Boolean(detail)}
        wide
        title={detail ? `Audit Eksekutif • ${detail.id}` : ''}
        onClose={() => setDetail(null)}
        footer={
          <>
            <button type="button" className="u-btn u-btn-outline" onClick={printBap}><Printer size={14} /> Cetak Lembar Uji Petik</button>
            <button type="button" className="u-btn u-btn-navy" onClick={() => setDetail(null)}>Tutup</button>
          </>
        }
      >
        {detail && <><h3>{detail.title}</h3><p>{detail.unit} • {detail.ref}</p><div className="rk-detail-head"><div><span>Dana dicairkan</span><strong>{formatRupiah(detail.cair)}</strong></div><div><span>Realisasi</span><strong>{formatRupiah(detail.real)}</strong></div><div><span>SILPA</span><strong>{formatRupiah(detail.silpa)}</strong></div></div><p>Status: {detail.status} • BAP: {detail.raw.bap_number||'—'}</p><p>{detail.raw.doc_note||'Tidak ada catatan'}</p></>}
      </Modal>
    </div>
  );
}
