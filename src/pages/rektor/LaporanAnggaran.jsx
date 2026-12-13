import { useOriginalReport, ReportFeedback } from '../../components/reports/useOriginalReport';
import { ALL, ratio, sum, date, money, segments, periods, ledgerRows, disRows, lpjRows } from '../../components/reports/originalReportData';
import { useMemo, useState } from 'react';
import { Download, FileBadge2, FileCheck2, FileText, Leaf, Printer, Search, Stamp } from 'lucide-react';
import { formatRupiah } from '../../utils/format';
import { downloadExcel } from '../../utils/exportFile';
import { exportReportPdf } from '../../utils/rektorExport';

import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import { DonutChart, FilterSelect, Legend } from '../../components/rektor/RektorParts';

const pct = (n) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
const TONE = { 'Sangat Tertib': 'green', Tertib: 'blue', 'Perlu Pendampingan': 'amber' };

export default function LaporanAnggaran() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [ta, setTa] = useState(ALL);
  const [satker, setSatker] = useState('Semua Satuan Kerja (Terkonsolidasi)');
  const [status, setStatus] = useState('Semua Status Keputusan');

  const live=useOriginalReport(ta), report=live.report;
  const list=report.ledger.filter(x=>satker==='Semua Satuan Kerja (Terkonsolidasi)'||x.unit_name===satker).filter(x=>status==='Semua Status Keputusan'||(status==='Disetujui SK'?x.status==='disetujui':['verifikasi','revisi'].includes(x.status)));
  const LA_MATRIX=report.units.filter(u=>(satker==='Semua Satuan Kerja (Terkonsolidasi)'||u.name===satker)&&(!q||u.name.toLowerCase().includes(q.toLowerCase()))).map((u,i)=>{const a=list.filter(x=>String(x.unit_id??'none')===u.id);const diajukan=sum(a,'total_amount'),disetujui=sum(a,'approved');return {no:u.code||i+1,name:u.name,sub:u.code,berkas:a.length,diajukan,disetujui,rasio:ratio(disetujui,diajukan),efisiensi:null,cair:sum(a,'paid'),kepatuhan:'Tidak dinilai',pagu:u.pagu};});
  const rows=LA_MATRIX.filter(u=>status==='Semua Status Keputusan'||u.berkas>0);
  const LA_TOTAL={berkas:sum(rows,'berkas'),diajukan:sum(rows,'diajukan'),disetujui:sum(rows,'disetujui'),cair:sum(rows,'cair'),efisiensi:null};LA_TOTAL.rasio=ratio(LA_TOTAL.disetujui,LA_TOTAL.diajukan);
  const KPI={usulan:LA_TOTAL.diajukan,disetujui:LA_TOTAL.disetujui};
  const LA_META={noDokumen:'—',skRektor:'—',rataRata:LA_TOTAL.berkas?LA_TOTAL.diajukan/LA_TOTAL.berkas:0,sisaCadangan:Math.max(0,sum(rows,'pagu')-LA_TOTAL.disetujui)};
  const LA_PLAFON=rows.map(u=>({...u,percent:ratio(u.disetujui,u.pagu)}));
  const LA_DECISIONS=segments(list.filter(x=>rows.some(u=>u.name===x.unit_name)).map(x=>({...x,statusLabel:x.status==='disetujui'?'Disetujui':x.status==='ditolak'?'Ditolak':x.status==='draft'?'Draft':'Dalam telaah/revisi'})),'statusLabel');
  const exportExcel = () => {
    downloadExcel('Matriks_Kinerja_Anggaran.xlsx', [
      ['No', 'Satker', 'Berkas', 'Diajukan', 'Disetujui WR II', 'Rasio (%)', 'Efisiensi SBM', 'Realisasi Cair', 'Kepatuhan RKAT'],
      ...rows.map((r) => [r.no, r.name, r.berkas, r.diajukan, r.disetujui ?? 'Menunggu Telaah', r.rasio, r.efisiensi, r.cair ?? '', r.kepatuhan]),
      ['', 'Konsolidasi Universitas', LA_TOTAL.berkas, LA_TOTAL.diajukan, LA_TOTAL.disetujui, LA_TOTAL.rasio, LA_TOTAL.efisiensi, LA_TOTAL.cair, ''],
    ], 'Kinerja_Anggaran');
    toast.push('Matriks lengkap diekspor ke Excel (.xlsx).');
  };
  const exportPdf = () => {
    exportReportPdf({
      filename: 'Laporan_Konsolidasi_Anggaran.pdf',
      title: `Laporan Konsolidasi Anggaran Universitas • No. ${LA_META.noDokumen}`,
      subtitle: `${ta}`,
      head: ['No', 'Satker', 'Berkas', 'Diajukan', 'Disetujui WR II', 'Rasio', 'Efisiensi SBM', 'Realisasi Cair', 'Kepatuhan'],
      body: [
        ...LA_MATRIX.map((r) => [r.no, r.name, r.berkas, formatRupiah(r.diajukan), r.disetujui === null ? 'Menunggu Telaah' : formatRupiah(r.disetujui), `${pct(r.rasio)}%`, '—', r.cair === null ? '-' : formatRupiah(r.cair), r.kepatuhan]),
        ['', 'Konsolidasi Universitas', LA_TOTAL.berkas, formatRupiah(LA_TOTAL.diajukan), formatRupiah(LA_TOTAL.disetujui), `${pct(LA_TOTAL.rasio)}%`, '—', formatRupiah(LA_TOTAL.cair), ''],
      ],
    });
    toast.push('Buku laporan resmi dicetak sebagai PDF.');
  };

  return (
    <div className="upage"><ReportFeedback state={live}/>
      <PageHeader
        crumbs={[{ label: 'Pengawasan' }, { label: 'Laporan Anggaran' }]}
        title="Laporan Konsolidasi Anggaran Universitas"
        accent
        badge={<span className="rk-doc-ref"><FileBadge2 size={13} /> Audit Finansial Rektorat</span>}
        actions={
          <>
            <button type="button" className="u-btn u-btn-primary" onClick={exportPdf}><Printer size={15} /> Cetak Buku Laporan Resmi (PDF)</button>
            <button type="button" className="u-btn u-btn-outline" onClick={exportExcel}><Download size={15} /> Ekspor Matriks Lengkap (.xlsx)</button>
          </>
        }
      />

      <section className="card">
        <div className="rk-filters cols-3" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <FilterSelect label="Tahun Anggaran & Semester" value={ta} onChange={setTa} options={periods(live.data)} />
          <FilterSelect label="Satuan Kerja / Fakultas" value={satker} onChange={setSatker} options={['Semua Satuan Kerja (Terkonsolidasi)', ...report.units.map(u=>u.name)]} />
          <FilterSelect label="Status Ketetapan RKAT" value={status} onChange={setStatus} options={['Semua Status Keputusan', 'Disetujui SK', 'Menunggu Telaah']} />
        </div>
      </section>

      <section className="u-sum-grid cols-4">
        <SummaryCard tone="green" label="Efisiensi SBM & Rasionalisasi" icon={Leaf} value="—" sub="Data efisiensi SBM tidak tersedia">
          <p className="u-sum-sub"><span className="u-badge u-badge-green">Tidak tercatat</span></p>
        </SummaryCard>
        <SummaryCard tone="navy" label="Total Usulan RKAT" icon={FileText} value={formatRupiah(KPI.usulan)} sub="Lintas fakultas & lembaga">
          <p className="u-sum-sub"><b>{LA_TOTAL.berkas} Berkas</b></p>
        </SummaryCard>
        <SummaryCard tone="slate" label="Ketetapan Sah (WR II)" icon={Stamp} value={formatRupiah(KPI.disetujui)} sub={`${LA_TOTAL.rasio}% dari usulan`}>
          <p className="u-sum-sub"><b>{list.filter(x=>x.sk_number).length} SK Tercatat</b></p>
        </SummaryCard>
        <SummaryCard tone="maroon" label="Rata-rata per Program" icon={FileCheck2} value={formatRupiah(LA_META.rataRata)} sub="Standar baku belanja">
          <p className="u-sum-sub"><b>{LA_TOTAL.berkas} Kegiatan</b></p>
        </SummaryCard>
      </section>

      <section className="rk-grid-2 even rk-budget-charts">
        <div className="card">
          <div className="rk-sec-title">
            <div><h2>Rasio Keputusan RKAT</h2><p>Total {LA_TOTAL.berkas} usulan • proporsi ketetapan final dan proses review di tingkat pimpinan rektorat.</p></div>
          </div>
          <div className="rk-donut-wrap">
            <DonutChart label={`${ratio(list.filter(x=>x.status==='disetujui').length,list.length)}%`} sub="Lulus SK" segments={LA_DECISIONS.map((s) => ({ key: s.key, percent: s.percent, color: s.color }))} />
            <Legend items={LA_DECISIONS.map((s) => ({ key: s.key, color: s.color, label: `${s.label} (${s.count})`, value: `${String(s.percent).replace('.', ',')}% ${s.note}` }))} />
          </div>
        </div>

        <div className="card">
          <div className="rk-sec-title">
            <div><h2>Matriks Realisasi Terhadap Plafon Pagu</h2><p>Audit semester berjalan • perbandingan nilai disetujui sah WR II terhadap plafon pagu alokasi definitif per unit kerja utama.</p></div>
          </div>
          <div className="rk-plafon" tabIndex={0} aria-label="Realisasi plafon seluruh unit — gulir untuk melihat unit lainnya">
            {!LA_PLAFON.length && <div className="u-empty">Belum ada data alokasi untuk filter ini.</div>}
            {LA_PLAFON.map((p) => (
              <div key={p.name} className="rk-plafon-row">
                <div className="head">
                  <strong>{p.name}</strong>
                  <span>{formatRupiah(p.disetujui)} / Pagu {formatRupiah(p.pagu)}<b>{pct(p.percent)}%</b></span>
                </div>
                <div className="u-bar maroon"><i style={{ width: `${p.percent}%` }} /></div>
              </div>
            ))}
          </div>
          {LA_PLAFON.length>4 && <p className="u-hint rk-plafon-hint">{LA_PLAFON.length} unit • Gulir daftar untuk melihat seluruh unit.</p>}
          <div className="rk-callout">
            <Stamp size={18} />
            <div>
              Alokasi berdasarkan periode yang dipilih.
              <br /><span className="rk-pill-ok">Sisa cadangan pagu: {formatRupiah(LA_META.sisaCadangan)}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="rk-sec-title">
          <div><h2>Matriks Kinerja Anggaran Satuan Kerja</h2><p>Data ketetapan pagu, persetujuan, efisiensi SBM, dan realisasi disbursement.</p></div>
          <div className="u-iwrap" style={{ minWidth: 240 }}>
            <Search size={15} className="ic" />
            <input className="u-input has-ic" placeholder="Cari unit kerja..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari unit kerja" />
          </div>
        </div>
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 1100 }}>
            <thead>
              <tr>
                <th>No & Satuan Kerja</th>
                <th>Usulan</th>
                <th className="num">Nilai Diajukan</th>
                <th className="num">Disetujui WR II</th>
                <th>Rasio</th>
                <th className="num">Efisiensi SBM</th>
                <th className="num">Realisasi Cair</th>
                <th>Kepatuhan RKAT</th>
                <th>Audit Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9}><div className="u-empty"><strong>Tidak ada unit kerja</strong>Tidak ada data yang cocok dengan filter ini.</div></td></tr>}
              {rows.map((r) => (
                <tr key={r.no}>
                  <td className="rk-unit-cell"><strong><span className="u-id">{r.no}</span> &nbsp;{r.name}</strong><span>{r.sub}</span></td>
                  <td>{r.berkas} Berkas</td>
                  <td className="num">{formatRupiah(r.diajukan)}</td>
                  <td className="num strong">{r.disetujui === null ? <StatusBadge tone="amber">Menunggu Telaah</StatusBadge> : formatRupiah(r.disetujui)}</td>
                  <td>{pct(r.rasio)}%</td>
                  <td className="num">{'—'}</td>
                  <td className="num">{r.cair === null ? 'Rp 0' : formatRupiah(r.cair)}</td>
                  <td><StatusBadge tone={TONE[r.kepatuhan]} dot>{r.kepatuhan}</StatusBadge></td>
                  <td><button type="button" className="u-btn u-btn-sm u-btn-outline" onClick={() => toast.push(list.filter(x=>x.unit_name===r.name&&x.sk_number).map(x=>x.sk_number).join(', ')||'Belum ada SK tercatat')}><FileText size={13} /> Lembar SK {r.no}</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="rk-total-label">Konsolidasi Universitas ({rows.length} Unit)</td>
                <td>{LA_TOTAL.berkas} Berkas</td>
                <td className="num">{formatRupiah(LA_TOTAL.diajukan)}</td>
                <td className="num">{formatRupiah(LA_TOTAL.disetujui)}</td>
                <td>{pct(LA_TOTAL.rasio)}%</td>
                <td className="num">{'—'}</td>
                <td className="num">{formatRupiah(LA_TOTAL.cair)}</td>
                <td colSpan={2}><StatusBadge tone="green">Data sistem</StatusBadge></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="u-tfoot-bar">
          <span>Akses Eksekutif: tampilan ini terisolasi hanya untuk telaah dan pengawasan Rektorat.</span>
          <span>Data dari database</span>
        </div>
      </section>
    </div>
  );
}
