import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { useMemo, useState } from 'react';
import { Banknote, Building2, Clock4, Download, FileCheck2, Landmark, Printer, Receipt, Search, ShieldCheck, Wallet } from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { downloadExcel } from '../../utils/exportFile';
import { exportReportPdf } from '../../utils/rektorExport';

import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import { FilterSelect, ReadOnlyTag } from '../../components/rektor/RektorParts';

const TERMIN = ['Semua Jenis Termin', 'Termin Tunggal', 'Termin 1', 'Termin 2'];

export default function LaporanPencairan() {
  const toast = useToast();
  const [period,setPeriod]=useState(ALL);
  const live=useOriginalReport(period),r=live.report;
  const PENCAIRAN_ROWS=disRows(r);
  const UNITS=['Semua Fakultas & Lembaga',...new Set(PENCAIRAN_ROWS.map(x=>x.unit))];
  const PENCAIRAN_STATUS={sukses:{label:'Dicairkan',tone:'green'},antrean:{label:'Menunggu Bendahara',tone:'blue'},yayasan:{label:'Menunggu Yayasan',tone:'amber'},bkpu:{label:'Menunggu BKPU',tone:'amber'},ditolak:{label:'Ditolak',tone:'red'},lain:{label:'Lainnya',tone:'slate'}};
  const PENCAIRAN_TABS=[{key:'all',label:'Semua Pencairan',count:PENCAIRAN_ROWS.length},...Object.entries(PENCAIRAN_STATUS).map(([key,v])=>({key,label:v.label,count:PENCAIRAN_ROWS.filter(x=>x.status===key).length}))];
  const bucket=k=>{const a=PENCAIRAN_ROWS.filter(x=>x.status===k);return {amount:sum(a,'nominal'),berkas:a.length};};
  const S={total:{amount:sum(PENCAIRAN_ROWS,'nominal'),berkas:PENCAIRAN_ROWS.length},transfer:bucket('sukses'),antrean:bucket('antrean'),yayasan:bucket('yayasan'),silpa:{amount:r.stats.silpa,setoran:r.finals.filter(x=>Number(x.silpa_amount)>0).length}};

  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [unit, setUnit] = useState(UNITS[0]);
  const [termin, setTermin] = useState(TERMIN[0]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return PENCAIRAN_ROWS.filter((r) =>
      (tab === 'all' || r.status === tab) &&
      (unit === UNITS[0] || r.unit === unit) &&
      (termin === TERMIN[0] || r.termin.startsWith(termin)) &&
      (!term || `${r.sp2d} ${r.trx} ${r.req} ${r.kegiatan} ${r.unit}`.toLowerCase().includes(term)));
  }, [tab, q, unit, termin, PENCAIRAN_ROWS]);

  const totalPagu = [...new Map(rows.map(x=>[x.submissionId,x.pagu])).values()].reduce((a,b)=>a+b,0);
  const totalCair = rows.reduce((a, r) => a + (r.status === 'sukses' ? r.cair : 0), 0);

  const exportExcel = () => {
    downloadExcel('Buku_Kas_Pencairan.xlsx', [
      ['No. SP2D', 'Ref Permintaan', 'Unit', 'Rekening', 'Kegiatan', 'SK WR II', 'Pagu SK', 'Nominal Cair', 'Termin', 'Waktu Eksekusi', 'Status', 'Ref TRX BSI'],
      ...rows.map((r) => [r.sp2d, r.req, r.unit, r.va, r.kegiatan, r.sk, r.pagu, r.cair, r.termin, r.waktu, PENCAIRAN_STATUS[r.status].label, r.trx]),
    ], 'Buku_Kas');
    toast.push('Buku kas diekspor ke Excel (.xlsx).');
  };
  const exportPdf = () => {
    exportReportPdf({
      filename: 'Rekap_Pencairan_SP2D.pdf',
      title: 'Laporan Realisasi Pencairan Kas Universitas',
      subtitle: 'Buku Kas Keluar • Mode read-only',
      head: ['No. SP2D', 'Unit', 'Kegiatan', 'Pagu SK', 'Nominal Cair', 'Termin', 'Waktu Eksekusi', 'Status'],
      body: rows.map((r) => [r.sp2d, r.unit, r.kegiatan, formatRupiah(r.pagu), formatRupiah(r.cair), r.termin, r.waktu, PENCAIRAN_STATUS[r.status].label]),
    });
    toast.push('Rekap pencairan dicetak sebagai PDF.');
  };

  return (
    <div className="upage"><ReportFeedback state={live}/>
      <PageHeader
        crumbs={[{ label: 'Pengawasan' }, { label: 'Laporan Pencairan' }]}
        title="Laporan Realisasi Pencairan Kas Universitas"
        accent
        badge={<ReadOnlyTag>Modul Akuntabilitas Kas</ReadOnlyTag>}
        actions={
          <>
            <button type="button" className="u-btn u-btn-outline" onClick={exportExcel}><Download size={15} /> Ekspor Buku Kas (.xlsx)</button>
            <button type="button" className="u-btn u-btn-primary" onClick={exportPdf}><Printer size={15} /> Cetak Rekap Pencairan (PDF)</button>
          </>
        }
      />

      <section className="rk-bank">
        <div className="saldo">
          <span>Total Dana Dicairkan</span>
          <strong>{formatRupiah(S.transfer.amount)}</strong>
          <small>Berdasarkan status pencairan pada database</small>
          <div className="rk-gate"><span><ShieldCheck size={12} /> Transaksi tercatat</span><span><Landmark size={12} /> Mode pengawasan</span><span>Saldo bank tidak tersedia</span></div>
        </div>
        <div className="acc">
          <span>Periode anggaran</span>
          <b>{period}</b>
          <small>Data sistem</small>
        </div>
      </section>

      <section className="u-sum-grid">
        <SummaryCard tone="navy" label="Total Permintaan Pencairan" icon={Receipt} value={formatRupiah(S.total.amount)} sub={`${S.total.berkas} Berkas`}>
          <p className="u-sum-sub">Nominal permintaan</p>
        </SummaryCard>
        <SummaryCard tone="green" label="Telah Dicairkan" icon={Banknote} value={formatRupiah(S.transfer.amount)} sub={`${S.transfer.berkas} Berkas`}>
          <p className="u-sum-sub">Status cair</p>
        </SummaryCard>
        <SummaryCard tone="blue" label="Antrean Kasir Rektorat" icon={Clock4} value={formatRupiah(S.antrean.amount)} sub={`${S.antrean.berkas} Berkas`}>
          <p className="u-sum-sub">Siap cetak bukti</p>
        </SummaryCard>
        <SummaryCard tone="slate" label="Otorisasi Yayasan" icon={Building2} value={formatRupiah(S.yayasan.amount)} sub={`${S.yayasan.berkas} Berkas`}>
          <p className="u-sum-sub">Menunggu keputusan</p>
        </SummaryCard>
        <SummaryCard tone="maroon" label="SILPA LPJ Final" icon={Wallet} value={formatRupiah(S.silpa.amount)} sub={`${S.silpa.setoran} LPJ`}>
          <p className="u-sum-sub">Sisa dana final tercatat</p>
        </SummaryCard>
      </section>

      <section className="card">
        <div className="u-tabs" role="tablist">
          {PENCAIRAN_TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`u-tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>
              {t.label} <em>{t.count}</em>
            </button>
          ))}
        </div>
        <div className="rk-filters cols-3" style={{ marginTop: '1rem', gridTemplateColumns: '1.3fr 1fr 1fr 1fr' }}>
          <label className="u-field">
            <span className="rk-filter-label">Pencarian No. SP2D / Ref TRX</span>
            <div className="u-iwrap"><Search size={15} className="ic" /><input className="u-input has-ic" placeholder="Cari SP2D, kode atau kegiatan..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </label>
          <FilterSelect label="Satuan Kerja / Unit" value={unit} onChange={setUnit} options={UNITS} />
          <FilterSelect label="Periode Anggaran" value={period} onChange={setPeriod} options={periods(live.data)} />
          <FilterSelect label="Tipe Termin Penyaluran" value={termin} onChange={setTermin} options={TERMIN} />
        </div>
      </section>

      <section className="card">
        <div className="rk-sec-title">
          <div><h2>Buku Kas Keluar</h2><p>{rows.length} transaksi tercatat</p></div>
          <span className="u-badge u-badge-navy">Akses Eksekutif: 100% Read-Only</span>
        </div>
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 1250 }}>
            <thead>
              <tr>
                <th>No. SP2D & Ref Permintaan</th>
                <th>Unit & Rekening Penerima</th>
                <th>Nama Kegiatan & SK WR II</th>
                <th className="num">Pagu SK</th>
                <th className="num">Nominal Cair</th>
                <th>Termin</th>
                <th>Waktu Eksekusi Kasir</th>
                <th>Status Pencairan</th>
                <th>Audit & Bukti</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9}><div className="u-empty"><strong>Tidak ada transaksi</strong>Tidak ada SP2D yang cocok dengan filter ini.</div></td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className={r.status === 'antrean' ? 'row-queue' : r.status === 'yayasan' ? 'row-warn' : ''}>
                  <td><span className="u-id">{r.sp2d}</span><span className="u-cell-sub">{r.req}</span></td>
                  <td className="rk-unit-cell"><strong>{r.unit}</strong><span>{r.va}</span></td>
                  <td className="rk-act"><strong>{r.kegiatan}</strong><span>{r.sk}</span></td>
                  <td className="num">{formatRupiah(r.pagu)}</td>
                  <td className="num strong">{formatRupiah(r.cair)}{r.status!=='sukses'&&<span className="u-cell-sub">Diminta: {formatRupiah(r.nominal)}</span>}</td>
                  <td>{r.termin}</td>
                  <td>{r.waktu}</td>
                  <td>
                    <StatusBadge tone={PENCAIRAN_STATUS[r.status].tone} dot>{PENCAIRAN_STATUS[r.status].label}</StatusBadge>
                    <span className="rk-trx" style={{ display: 'block', marginTop: '0.3rem' }}>{r.trx}</span>
                  </td>
                  <td>
                    <button type="button" className="u-btn u-btn-sm u-btn-outline" disabled={r.status !== 'sukses'} onClick={() => toast.push(`SP2D: ${r.sp2d} • Kuitansi: ${r.trx}`)}>
                      <FileCheck2 size={13} /> {r.status === 'sukses' ? 'Referensi Bukti' : 'Menunggu TRX'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="rk-total-label">Total Realisasi Pencairan Terpilih</td>
                <td className="num">{formatRupiah(totalPagu)}</td>
                <td className="num">{formatRupiah(totalCair)}</td>
                <td colSpan={4}><span className="u-hint">Total cair dihitung dari transaksi berstatus cair.</span></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="u-tfoot-bar">
          <span>Menampilkan <b>{rows.length ? `1–${rows.length}` : '0'}</b> dari <b>{PENCAIRAN_ROWS.length}</b> transaksi</span>
          <span>Seluruh permintaan: nominal {formatRupiah(S.total.amount)} • cair {formatRupiah(S.transfer.amount)}</span>
        </div>
      </section>
    </div>
  );
}
