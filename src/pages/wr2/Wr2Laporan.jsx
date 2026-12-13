import {useOriginalReport,ReportFeedback} from '../../components/reports/useOriginalReport';
import {ALL,ratio,date,money,periods,project} from '../../components/reports/originalReportData';
import { useMemo, useState } from 'react';
import ReportBars from '../../components/reports/ReportBars';
import { Link } from 'react-router-dom';
import { ArrowRight, Download, Eye, Info, Lightbulb, Printer, Search, ShieldCheck, TrendingUp, CheckCircle2, AlertCircle, GitCompare } from 'lucide-react';
import { useWr2 } from '../../context/Wr2Context';
import { formatRupiah } from '../../utils/format';
import { downloadExcel, downloadPdf } from '../../utils/exportFile';
import { BASE } from '../../data/wr2Data';
import { BigPager, Segments, fmtJt, fmtM, sum } from '../../components/wr2/shared';
import Modal from '../../components/ui/Modal';
import { OtpModal } from '../../components/wr2/shared';
import { useToast } from '../../components/ui/Toast';

const PAGE = 6;

export default function Wr2Laporan() {
  const toast = useToast();
  const [period,setPeriod]=useState(ALL);
  const live=useOriginalReport(period),r=live.report;
  const submissions=r.ledger.map(s=>({amount:Number(s.total_amount)||0,stage:s.status==='disetujui'?'disetujui':s.status==='ditolak'?'ditolak':s.status==='revisi'?'revisi':'menunggu'})),queue=submissions.filter(s=>s.stage==='menunggu');
  const UNITS_MATRIX=r.units.map(u=>({code:u.id,kode:u.code,name:u.name,fac:'',pagu:u.pagu,usul:u.requested,setuju:u.approved,real:u.paid,status:'Tercatat',tone:'blue'}));
  const ENTITIES=r.units.map(u=>[u.name,u.paid/1e6,u.pagu/1e6,'Dana cair']);
  const monthly=new Map();for(const s of r.subs){const m=date(s.submitted_at).slice(0,7);if(m!=='—')monthly.set(m,(monthly.get(m)||0)+Number(s.total_amount||0)/1e6);}
  const TREND=[...monthly].sort();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [cmp, setCmp] = useState(false);
  const [finalOpen, setFinalOpen] = useState(false);
  const [otp, setOtp] = useState(false);

  const by = (s) => submissions.filter((x) => x.stage === s);
  const ok = by('disetujui');
  const rows = useMemo(() => UNITS_MATRIX.filter((u) => `${u.name} ${u.fac}`.toLowerCase().includes(q.trim().toLowerCase())), [q,UNITS_MATRIX]);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE));
  const cur = Math.min(page, pageCount);
  const view = rows.slice((cur - 1) * PAGE, cur * PAGE);
  const tot = (k) => view.reduce((a, u) => a + u[k], 0);
  const parts = [{ value: ok.length, color: '#7a0c16' }, { value: queue.length, color: '#3f5a8a' }, { value: by('revisi').length, color: '#9bb5ee' }, { value: by('ditolak').length, color: '#b4121f' }];
  const exportExcel = () => {
    downloadExcel('Laporan_Anggaran_Eksekutif.xlsx', [['Unit', 'Pagu Awal', 'Usulan Masuk', 'Disetujui WR II', 'Realisasi SP2D', 'Sisa Pagu', 'Serapan %'], ...UNITS_MATRIX.map((u) => [u.name, u.pagu, u.usul, u.setuju, u.real, u.pagu - u.setuju, (ratio(u.real,u.pagu)).toFixed(1)])], 'Laporan_WR2');
    toast.push('Dokumen eksekutif diekspor ke Excel (.xlsx).');
  };
  const exportPdf = () => {
    downloadPdf('Laporan_Anggaran_Eksekutif.pdf', [['Unit', 'Pagu Awal', 'Usulan Masuk', 'Disetujui WR II', 'Realisasi SP2D', 'Sisa Pagu', 'Serapan %'], ...UNITS_MATRIX.map((u) => [u.name, formatRupiah(u.pagu), formatRupiah(u.usul), formatRupiah(u.setuju), formatRupiah(u.real), formatRupiah(u.pagu - u.setuju), `${(ratio(u.real,u.pagu)).toFixed(1)}%`])], { title: 'Laporan & Evaluasi Anggaran WR II' });
    toast.push('Dokumen eksekutif diekspor ke PDF (.pdf).');
  };

  return (
    <div className="upage"><ReportFeedback state={live}/>
      <header className="u-ph">
        <div>
          <p className="u-hint" style={{ margin: 0 }}>RIWAYAT & LAPORAN › <b>Laporan Anggaran WR II</b></p>
          <h1 style={{ fontSize: '1.7rem' }}>Laporan & Evaluasi Anggaran Universitas Adzkia <span className="u-badge u-badge-sky">Data sistem</span></h1>
        </div>
        <div className="u-ph-actions">
          <select className="u-select" aria-label="Periode" value={period} onChange={e=>{setPeriod(e.target.value);setPage(1)}}>{periods(live.data).map(x=><option key={x}>{x}</option>)}</select>
          <button type="button" className="u-btn u-btn-navy" onClick={() => setCmp(true)}><GitCompare size={15} /> Bandingkan Periode</button>
          <button type="button" className="u-btn u-btn-primary" onClick={exportExcel}><Download size={15} /> Excel (.xlsx)</button>
          <button type="button" className="u-btn u-btn-outline" onClick={exportPdf}><Download size={15} /> PDF</button>
        </div>
      </header>

      <div className="u-note"><ShieldCheck size={20}/><div><strong>Data transaksi sistem</strong><p>Periode: {period}</p></div></div>

      <div className="u-sum-grid">
        <div className="u-sum u-sum-slate"><div className="u-sum-top"><span>Total Pagu Diajukan</span></div><p className="u-sum-value">{fmtM(sum(submissions, 'amount'))}</p><p className="u-sum-sub">Total RKAT {submissions.length} Kegiatan</p></div>
        <div className="u-sum u-sum-navy"><div className="u-sum-top"><span>Disetujui WR II</span></div><p className="u-sum-value">{fmtM(sum(ok, 'amount'))}</p><p className="u-sum-sub">Telah diterbitkan SKK • Rasio lolos {submissions.length ? ((ok.length / submissions.length) * 100).toFixed(1) : 0}%</p></div>
        <div className="u-sum u-sum-blue"><div className="u-sum-top"><span>Realisasi SP2D Kasir</span></div><p className="u-sum-value">{formatRupiah(r.stats.paid)}</p><p className="u-sum-sub">Dana cair ke rekening unit • Serapan {ratio(r.stats.paid,r.stats.approved)}% SKK</p></div>
        <div className="u-sum u-sum-maroon"><div className="u-sum-top"><span>Menunggu Putusan</span></div><p className="u-sum-value">{fmtJt(sum(queue, 'amount'))}</p><p className="u-sum-sub">{queue.length} berkas perlu paraf WR II</p></div>
        <div className="u-sum u-sum-rose"><div className="u-sum-top"><span>Rasionalisasi SBM</span></div><p className="u-sum-value">—</p><p className="u-sum-sub">Efisiensi SBM belum tercatat</p></div>
      </div>

      <div className="wr2-three">
        <section className="card">
          <div className="bk-sec-head tight"><h2>Distribusi Realisasi per Entitas</h2><span className="u-badge u-badge-sky">{period}</span></div>
          {ENTITIES.map(([name, real, pagu, note]) => { const p = ratio(real,pagu); return (
            <div key={name} className="wr2-fac"><p><b>{name}</b><b>Rp {real.toLocaleString('id-ID')} Jt / Rp {pagu} Jt</b></p><div className="u-bar maroon"><i style={{ width: `${p}%` }} /></div><small>{note} <span>{p.toFixed(1)}% Terpakai</span></small></div>
          ); })}
          <p className="bk-note-box"><Info size={15} /> Serapan dihitung dari nilai pencairan dan pagu alokasi.</p>
        </section>
        <section className="card">
          <div className="bk-sec-head tight"><h2>Status Usulan Anggaran</h2><span className="u-hint">Total {submissions.length} Usulan</span></div>
          <div style={{ display: 'flex', justifyContent: 'center' }}><Segments parts={parts}><b style={{ fontSize: '1.6rem' }}>{submissions.length}</b><small>PENGAJUAN</small></Segments></div>
          <ul className="wr2-legend">
            <li><i style={{ background: '#7a0c16' }} /> {ok.length} Disetujui</li><li><i style={{ background: '#3f5a8a' }} /> {queue.length} Menunggu</li>
            <li><i style={{ background: '#9bb5ee' }} /> {by('revisi').length} Revisi</li><li><i style={{ background: '#b4121f' }} /> {by('ditolak').length} Ditolak</li>
          </ul>
          <Link to={`${BASE}/riwayat`} className="u-link">Lihat Riwayat Audit <ArrowRight size={13} /></Link>
        </section>
        <section className="card">
          <div className="bk-sec-head tight"><h2>Tren Alur Pengajuan</h2><TrendingUp size={18} /></div>
          <p className="u-hint">Volume usulan per bulan.</p>
          <ReportBars label="Tren alur pengajuan per bulan" groups={TREND.map(([m,v])=>({key:m,label:m,values:[v*1e6]}))} series={[{label:'Usulan',color:'var(--primary, #1e3a8a)'}]} showValues height={160}/>

          <p className="u-hint" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Rata-rata/Bulan</span><b>{formatRupiah(TREND.length?TREND.reduce((n,x)=>n+x[1]*1e6,0)/TREND.length:0)}</b></p>
        </section>
      </div>

      <section className="card">
        <div className="bk-sec-head tight">
          <div><h2>Matriks Ringkasan Anggaran per Unit Kerja</h2><p className="u-hint">Konsolidasi unit operasional, pagu alokasi RKAT, persetujuan pimpinan, serta sisa kas tersisa.</p></div>
          <div className="bk-sec-tools"><div className="u-iwrap"><Search size={16} className="ic" /><input className="u-input has-ic" placeholder="Cari nama unit / prodi..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Cari unit" /></div><button type="button" className="u-btn u-btn-soft" onClick={() => window.print()}><Printer size={15} /> Cetak Ringkasan</button></div>
        </div>
        <div className="u-scroll">
          <table className="u-table" style={{ minWidth: 1000 }}>
            <thead><tr><th>Unit / Fakultas / Biro</th><th className="num">Pagu Awal</th><th className="num">Usulan Masuk</th><th className="num">Disetujui WR II</th><th className="num">Realisasi SP2D</th><th className="num">Sisa Pagu</th><th>Serapan</th><th>Status Kinerja</th><th>Aksi</th></tr></thead>
            <tbody>
              {view.map((u) => { const p = ratio(u.real,u.pagu); return (
                <tr key={u.name}>
                  <td style={{ maxWidth: 260 }}><span className="bk-unit-tag">{u.code}</span> <b>{u.name}</b><span className="u-cell-sub">{u.fac} • Kode: {u.kode}</span></td>
                  <td className="num">{formatRupiah(u.pagu)}</td><td className="num">{formatRupiah(u.usul)}</td><td className="num strong">{formatRupiah(u.setuju)}</td><td className="num strong">{formatRupiah(u.real)}</td><td className="num">{formatRupiah(u.pagu - u.setuju)}</td>
                  <td style={{ minWidth: 110 }}><b>{p.toFixed(1)}%</b><div className="u-bar maroon"><i style={{ width: `${Math.min(100, p)}%` }} /></div></td>
                  <td><span className={`u-badge u-badge-${u.tone}`}>{u.status}</span></td>
                  <td><Link to={`${BASE}/laporan/${u.code}`} className="u-iconbtn" aria-label={`Detail ${u.name}`}><Eye size={17} /></Link></td>
                </tr>
              ); })}
            </tbody>
            <tfoot><tr><td>Total Konsolidasi Halaman Ini ({view.length} Unit)</td><td className="num">{formatRupiah(tot('pagu'))}</td><td className="num">{formatRupiah(tot('usul'))}</td><td className="num">{formatRupiah(tot('setuju'))}</td><td className="num">{formatRupiah(tot('real'))}</td><td className="num">{formatRupiah(tot('pagu') - tot('setuju'))}</td><td colSpan={3}>{tot('pagu') ? ((tot('real') / tot('pagu')) * 100).toFixed(1) : 0}% Avg</td></tr></tfoot>
          </table>
          {view.length === 0 && <div className="u-empty"><strong>Unit tidak ditemukan</strong>Coba kata kunci lain.</div>}
        </div>
        <div className="u-tfoot-bar"><span>Menampilkan {view.length} dari {rows.length} unit kerja aktif {period}</span><BigPager page={cur} pageCount={pageCount} onChange={setPage} /></div>
      </section>

      <section className="card u-form-foot">
        <div><b>Pemberian Otorisasi Eksekutif (Paraf Elektronik)</b><p className="u-hint" style={{ margin: 0 }}>Laporan berdasarkan catatan transaksi sistem.</p></div>
        <div className="u-foot-actions"><Link to={`${BASE}/riwayat`} className="u-btn u-btn-soft">Riwayat Persetujuan</Link><button type="button" className="u-btn u-btn-primary" disabled title="Fitur penguncian final belum tersedia">Validasi Final RKAT</button></div>
      </section>

      <Modal open={cmp} title="Bandingkan Periode" onClose={() => setCmp(false)} footer={<button type="button" className="u-btn u-btn-primary" onClick={() => setCmp(false)}>Tutup</button>}>
        <table className="u-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Periode</th><th>Usulan</th><th>Disetujui</th><th>Cair</th></tr></thead><tbody>{periods(live.data).slice(1).map(p=>{const x=project(live.data,p).stats;return <tr key={p}><td>{p}</td><td>{money(x.requested)}</td><td>{money(x.approved)}</td><td>{money(x.paid)}</td></tr>})}</tbody></table>
      </Modal>
      <Modal open={finalOpen} title="Validasi Final RKAT" onClose={() => setFinalOpen(false)} footer={<><button type="button" className="u-btn u-btn-outline" onClick={() => setFinalOpen(false)}>Batal</button><button type="button" className="u-btn u-btn-primary" onClick={() => { setFinalOpen(false); setOtp(true); }}>Lanjut ke OTP</button></>}>
        <p>Validasi final belum tersedia.</p>
      </Modal>
      <OtpModal open={otp} onClose={() => setOtp(false)} onVerified={() => { setOtp(false); toast.push('Validasi final RKAT berhasil disimpan di database.'); }} />
    </div>
  );
}