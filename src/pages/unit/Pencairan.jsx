import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Banknote, CalendarDays, CheckCircle2, CreditCard, Download, Eye, History, Hourglass, Info, Landmark, PlusCircle, Search, Wallet } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import Pagination from '../../components/ui/Pagination';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { api, API_URL } from '../../services/api';
import { formatShortDate } from '../../services/unitService';
import { downloadExcel, downloadPdf } from '../../utils/exportFile';
import { Feedback, Table, Status, Field, money, sourceLabel, useFinance } from '../../components/finance/shared';
import { BASE } from '../../data/unitData';

const PAGE_SIZE = 5;
const TERMINS = ['Termin 1 - Uang Muka', 'Termin 2 - Pelunasan', 'Termin Tunggal'];
const blank = () => ({ name: '', spec: '', amount: '' });
const initialRequest = () => ({ ref: '', termin: TERMINS[0], amount: '', title: '', reason: '', start: '', end: '', items: [blank()] });
const emptySummary = { disetujui: { amount: 0, programs: 0 }, dicairkan: { amount: 0, percent: 0 }, proses: { amount: 0 }, siap: { amount: 0 } };
const proofUrl = path => `${API_URL.replace(/\/api$/, '')}${path}`;

export default function Pencairan() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [source, setSource] = useState(params.get('sumber') === 'substitusi' ? 'substitusi' : 'pagu');
  const [reqOpen, setReqOpen] = useState(params.get('sumber') === 'substitusi');
  const [histOpen, setHistOpen] = useState(false);
  const [req, setReq] = useState(initialRequest);
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [ta, setTa] = useState(''), [filter, setFilter] = useState(''), [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const list = useFinance('/disbursements?size=10000');
  const approved = useFinance('/submissions?status=disetujui&size=10000');
  const substitution = useFinance('/finance/substitusi');
  const rows = list.data?.disbursements || [];
  const summary = list.data?.summary || emptySummary;
  const subs = approved.data?.submissions || [];
  const available = Number(substitution.data?.available || 0);
  const selected = subs.find(r => String(r.id) === req.ref);
  const used = rows.filter(r => r.submission_id === Number(req.ref) && r.status !== 'ditolak').reduce((a, r) => a + Number(r.amount), 0);
  const total = req.items.reduce((a, r) => a + Number(r.amount || 0), 0);
  const periods = [...new Set(rows.map(r => r.period_label).filter(Boolean))];
  const filtered = rows.filter(r => `${r.code} ${r.activity} ${r.ref}`.toLowerCase().includes(q.toLowerCase()) && (!status || status === r.status) && (!ta || ta === r.period_label) && (!filter || filter === r.funding_source));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount), view = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const accumulated = filtered.reduce((a, r) => a + Number(r.amount), 0);
  const field = key => e => setReq(old => ({ ...old, [key]: e.target.value }));
  const filterField = setter => e => { setter(e.target.value); setPage(1); };
  const close = () => { if (!busy) { setReqOpen(false); setParams({}); setMessage(''); } };

  useEffect(() => { if (params.get('sumber') === 'substitusi') { setSource('substitusi'); setReqOpen(true); } }, [params]);
  const open = () => { setSource('pagu'); setReqOpen(true); setMessage(''); };
  const changeSource = e => { setSource(e.target.value); setParams({}); setMessage(''); };
  const exportRows = pdf => [
    ['No. Pencairan', 'Tanggal', 'Kegiatan', 'Ref Pengajuan', 'Periode', 'Sumber Anggaran', 'Pagu Disetujui', 'Termin', 'Nominal', 'Rekening', 'Status'],
    ...filtered.map(r => [r.code, formatShortDate(r.requested_at), r.activity, r.ref, r.period_label || '-', sourceLabel(r.funding_source), pdf ? money(r.approved) : r.approved, r.termin, pdf ? money(r.amount) : r.amount, `${r.bank_name} ${r.bank_account}`, r.status_label]),
  ];
  async function submitRequest(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      if (source === 'substitusi') {
        await api.post('/finance/substitusi', { title: req.title, reason: req.reason, start_date: req.start, end_date: req.end, items: req.items });
      } else {
        if (!selected || Number(req.amount) <= 0 || Number(req.amount) > selected.total_amount - used) throw new Error('Pilih kegiatan dan isi nominal sesuai sisa RAB.');
        await api.post('/disbursements', { submission_id: Number(req.ref), termin: req.termin, amount: Number(req.amount), funding_source: 'pagu' });
      }
      toast.push('Pengajuan pencairan berhasil disimpan ke database.');
      setReqOpen(false); setParams({}); setReq(initialRequest());
      list.reload(); substitution.reload();
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  return <div className="upage">
    <PageHeader crumbs={[{ label: 'Modul Keuangan' }, { label: 'Realisasi Perbendaharaan' }]} title="Pencairan Dana Anggaran" subtitle="Kelola pencairan pagu alokasi unit dan dana substitusi sesuai persetujuan yang berlaku." actions={<><button type="button" className="u-btn u-btn-soft" onClick={() => setHistOpen(true)}><History size={15}/> Riwayat SP2D</button><button type="button" className="u-btn u-btn-primary" onClick={open}><PlusCircle size={15}/> Ajukan Pencairan Baru</button></>}/>
    <Feedback {...list}/>
    <div className="u-sum-grid cols-4">
      <SummaryCard tone="navy" label="Total Anggaran Pagu Disetujui" icon={Wallet} value={money(summary.disetujui.amount)} sub={`${summary.disetujui.programs} Program Kerja`}/>
      <SummaryCard tone="slate" label="Total Pagu Telah Dicairkan" icon={CheckCircle2} value={money(summary.dicairkan.amount)}><div className="u-bar-row"><div className="u-bar"><i style={{width:`${Math.min(100, summary.dicairkan.percent)}%`}}/></div><b>{summary.dicairkan.percent}%</b></div></SummaryCard>
      <SummaryCard tone="maroon" label="Pagu dalam Proses" icon={Hourglass} value={money(summary.proses.amount)} sub="Menunggu pencairan"/>
      <SummaryCard tone="rose" label="Sisa Pagu Siap Dicairkan" icon={Landmark} value={money(summary.siap.amount)}/>
    </div>
    <div className="u-note"><Info size={20}/><div><strong>Saldo substitusi tersedia: {substitution.error ? 'Tidak tersedia' : money(available)}</strong><p>{substitution.data?.period?.label || 'Tidak ada periode aktif'} · <Link className="u-link" to={`${BASE}/substitusi`}>Lihat riwayat dana substitusi</Link></p></div></div>
    <section className="card">
      <div className="u-filters">
        <div className="u-iwrap grow"><Search size={17} className="ic"/><input className="u-input has-ic" placeholder="Cari nama kegiatan atau nomor pencairan..." value={q} onChange={filterField(setQ)} aria-label="Cari pencairan"/></div>
        <button type="button" className="u-btn u-btn-soft" onClick={() => downloadExcel('Pencairan_Dana.xlsx',exportRows(false),'Pencairan_Dana')}><Download size={15}/> Excel</button>
        <button type="button" className="u-btn u-btn-outline" onClick={() => downloadPdf('Pencairan_Dana.pdf',exportRows(true),{title:'Laporan Pencairan Dana Anggaran'})}><Download size={15}/> PDF</button>
        <label className="u-inline-select">Status: <select className="u-select" value={status} onChange={filterField(setStatus)}><option value="">Semua Status</option><option value="menunggu_bkpu">Menunggu BKPU</option><option value="proses">Menunggu Transfer / Proses</option><option value="cair">Telah Dicairkan</option><option value="ditolak">Ditolak</option></select></label>
        <label className="u-inline-select">Periode: <select className="u-select" value={ta} onChange={filterField(setTa)}><option value="">Semua Periode</option>{periods.map(t => <option key={t}>{t}</option>)}</select></label>
        <label className="u-inline-select">Sumber: <select className="u-select" value={filter} onChange={filterField(setFilter)}><option value="">Semua Sumber</option><option value="pagu">Pagu Alokasi Unit</option><option value="substitusi">Substitusi</option></select></label>
      </div>
      <div className="u-scroll" style={{marginTop:'1rem'}}><table className="u-table" style={{minWidth:1150}}>
        <thead><tr><th>No. Pencairan & Tgl</th><th>Nama Kegiatan & Induk Pengajuan</th><th>Sumber Anggaran</th><th className="num">Anggaran Disetujui</th><th>Termin / Tahap</th><th className="num">Nominal Pencairan</th><th>Rekening Tujuan</th><th>Status Pencairan</th><th>Aksi</th></tr></thead>
        <tbody>{view.map(r => <tr key={r.id}>
          <td><Link to={`${BASE}/pencairan/${r.code}`} className="u-id">{r.code}</Link><span className="u-cell-sub"><CalendarDays size={12}/> {formatShortDate(r.requested_at)}</span></td>
          <td style={{maxWidth:260}}><span className="u-cell-title">{r.activity}</span><span className="u-cell-sub">{r.funding_source==='pagu'?<Link to={`${BASE}/pengajuan/${r.ref}`} className="u-link">Ref: {r.ref}</Link>:r.ref} · {r.unit_name} · {r.period_label||'-'}</span></td>
          <td>{sourceLabel(r.funding_source)}</td><td className="num">{money(r.approved)}</td><td><b>{r.termin}</b><span className="u-cell-sub">{r.termin_note}</span></td>
          <td className="num"><b>{money(r.amount)}</b><span className="u-cell-sub">{r.receipt_no}</span></td><td><b>{r.bank_name}</b><span className="u-cell-sub"><CreditCard size={12}/> {r.bank_account}</span></td>
          <td><Status value={r.status}/><span className="u-cell-sub">{r.status_label} · {r.status_note}</span></td>
          <td><div className="u-actions"><Link className="u-btn u-btn-soft u-btn-sm" to={`${BASE}/pencairan/${r.code}`}><Eye size={14}/> Detail</Link>{r.transfer_proof_path&&<a className="u-btn u-btn-outline u-btn-sm" href={proofUrl(r.transfer_proof_path)} target="_blank" rel="noreferrer">Bukti Transfer</a>}{r.status==='cair'&&<Link className="u-btn u-btn-primary u-btn-sm" to={`${BASE}/laporan-spj/${r.submission_id}`}>Lanjut LPJ <ArrowRight size={13}/></Link>}</div></td>
        </tr>)}</tbody><tfoot><tr><td colSpan={5} className="num">Total Akumulasi Pencairan:</td><td className="num">{money(accumulated)}</td><td colSpan={3}>Menampilkan {filtered.length} dari {rows.length} transaksi</td></tr></tfoot>
      </table>{!list.loading&&!view.length&&<div className="u-empty"><strong>Tidak ada transaksi</strong>Ubah filter atau ajukan pencairan baru.</div>}</div>
      <div className="u-tfoot-bar"><span>Menampilkan <b>{filtered.length?1+(current-1)*PAGE_SIZE:0}-{Math.min(current*PAGE_SIZE,filtered.length)}</b> transaksi pencairan</span><Pagination page={current} pageCount={pageCount} onChange={setPage}/></div>
    </section>
    <div className="u-note"><Info size={20}/><div><strong>Ketentuan Pengajuan Termin Pencairan Dana</strong><p>Alur pencairan pagu: Unit mengajukan → verifikasi BKPU → ACC Yayasan sesuai kategori → ACC akhir Bendahara Kampus → dana cair. Termin 2 dapat diajukan setelah realisasi per item dan bukti Termin 1 dikirim. Pencairan substitusi memerlukan persetujuan BKPU sebelum Bendahara.</p></div></div>
    <Modal open={reqOpen} wide={source==='substitusi'} title="Ajukan Pencairan Baru" onClose={close} footer={<><button type="button" className="u-btn u-btn-outline" disabled={busy} onClick={close}>Batal</button><button type="submit" form="request-disbursement" className="u-btn u-btn-primary" disabled={busy || (source==='substitusi' && (!substitution.data?.period || total<=0 || total>available))}><Banknote size={15}/> {busy?'Mengirim...':source==='substitusi'?'Ajukan ke BKPU':'Kirim Pengajuan'}</button></>}>
      <form id="request-disbursement" onSubmit={submitRequest}>
        <Field label="Sumber Anggaran"><select className="u-select" value={source} onChange={changeSource}><option value="pagu">Pagu Alokasi Unit</option><option value="substitusi">Substitusi</option></select></Field>
        {source==='pagu'?<><Feedback {...approved}/><Field label="Kegiatan yang disetujui"><select className="u-select" required value={req.ref} onChange={e=>setReq(old=>({...old,ref:e.target.value,amount:''}))}><option value="">Pilih kegiatan</option>{subs.map(s=><option key={s.id} value={s.id}>{s.code} - {s.title}</option>)}</select></Field>{selected&&<p className="u-hint">Sisa anggaran kegiatan: {money(selected.total_amount-used)}</p>}<Field label="Termin"><select className="u-select" value={req.termin} onChange={field('termin')}>{TERMINS.map(t=><option key={t}>{t}</option>)}</select></Field><Field label="Nominal pencairan (Rp)"><input className="u-input" type="number" min="1" step="1" required value={req.amount} onChange={field('amount')}/></Field></>:<><Feedback {...substitution}/><p className="u-hint">Saldo tersedia: {money(available)} · {substitution.data?.period?.label||'Tidak ada periode aktif'}</p><Field label="Nama kebutuhan baru"><input className="u-input" required maxLength="500" value={req.title} onChange={field('title')}/></Field><Field label="Alasan penggunaan substitusi"><textarea className="u-input" required value={req.reason} onChange={field('reason')}/></Field><div className="u-grid-2"><Field label="Tanggal mulai"><input className="u-input" required type="date" min={substitution.data?.period?.start_date} max={substitution.data?.period?.end_date} value={req.start} onChange={field('start')}/></Field><Field label="Tanggal selesai"><input className="u-input" required type="date" min={req.start||substitution.data?.period?.start_date} max={substitution.data?.period?.end_date} value={req.end} onChange={field('end')}/></Field></div><Table headers={['Nama Item','Spesifikasi Detail','Nominal (Rp)','Aksi']}>{req.items.map((i,n)=><tr key={n}>{['name','spec','amount'].map(k=><td key={k}><input className="u-input" aria-label={`${k} item ${n+1}`} required={k!=='spec'} type={k==='amount'?'number':'text'} min={k==='amount'?1:undefined} step={k==='amount'?1:undefined} value={i[k]} onChange={e=>setReq(old=>({...old,items:old.items.map((v,j)=>j===n?{...v,[k]:e.target.value}:v)}))}/></td>)}<td><button className="u-btn u-btn-outline u-btn-sm" type="button" disabled={req.items.length===1} onClick={()=>setReq(old=>({...old,items:old.items.filter((_,j)=>j!==n)}))}>Hapus</button></td></tr>)}</Table><div className="u-actions"><button className="u-btn u-btn-outline" type="button" onClick={()=>setReq(old=>({...old,items:[...old.items,blank()]}))}>Tambah Item</button><b>Total: {money(total)}</b></div></>}
        {message&&<p className="u-err" role="alert">{message}</p>}
      </form>
    </Modal>
    <Modal open={histOpen} wide title="Riwayat SP2D" onClose={()=>setHistOpen(false)} footer={<button className="u-btn u-btn-primary" onClick={()=>setHistOpen(false)}>Tutup</button>}><Table headers={['No. SP2D','Pencairan','Sumber Anggaran','Nominal','Status']}>{rows.map(r=><tr key={r.id}><td className="u-mono">{r.sp2d_number}</td><td>{r.code}</td><td>{sourceLabel(r.funding_source)}</td><td className="num">{money(r.amount)}</td><td><Status value={r.status}/></td></tr>)}</Table>{!rows.length&&<p className="u-hint">Belum ada transaksi.</p>}</Modal>
  </div>;
}
