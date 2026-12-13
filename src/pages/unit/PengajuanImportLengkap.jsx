import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, CloudUpload, Download, FileSpreadsheet, Info, RefreshCw, Save, Send } from 'lucide-react';
import { api } from '../../services/api';
import { formatRupiah } from '../../utils/format';
import { BASE } from '../../data/unitData';
import PageHeader from '../../components/ui/PageHeader';
import { useToast } from '../../components/ui/Toast';

const TEMPLATE = `${import.meta.env.BASE_URL}templates/Template_Import_Pengajuan_Adzkia.xlsx`;
const MAX_FILE = 10 * 1024 * 1024;
const canImport = g => g.valid && !g.imported;

export default function PengajuanImportLengkap() {
  const toast = useToast();
  const input = useRef(null);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [batch, setBatch] = useState(null);
  const [fileName, setFileName] = useState('');
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState('draft');
  const groups = batch?.groups || [];
  const globalErrors = batch?.globalErrors || [];
  const eligible = globalErrors.length ? [] : groups.filter(canImport);
  const chosen = eligible.filter(g => selected.includes(g.key));
  const total = chosen.reduce((a,g) => a+g.total,0);
  const over = mode === 'submit' && total > (batch?.available ?? 0);
  const imported = groups.filter(g => g.imported);

  const handleFile = async f => {
    if (!f || locked.current) return;
    setError(''); setMessage('');
    if (!/\.(xlsx|xls)$/i.test(f.name) || f.size > MAX_FILE) {
      setError('Pilih file Excel (.xlsx/.xls) maksimal 10 MB.'); return;
    }
    locked.current = true; setBusy(true); setBatch(null); setSelected([]); setFileName(f.name);
    try {
      const body = new FormData(); body.append('file',f);
      const data = await api.post('/imports/pengajuan/parse',body);
      setBatch(data);
      setSelected(data.globalErrors.length ? [] : data.groups.filter(canImport).map(g=>g.key));
    } catch (err) { setError(err.message || 'Gagal membaca Excel.'); }
    finally { locked.current=false; setBusy(false); }
  };
  const confirm = async () => {
    if (locked.current || !batch?.importId || !chosen.length || over) return;
    locked.current=true; setBusy(true); setError(''); setMessage('');
    try {
      const result = await api.post(`/imports/pengajuan/${batch.importId}/confirm`, { keys:chosen.map(g=>g.key), mode });
      setBatch(old=>({...old,groups:result.groups,available:result.available}));
      setSelected([]); setMessage(result.message); toast.push(result.message);
    } catch(err) { setError(err.message || 'Gagal menyimpan pengajuan.'); toast.push(err.message || 'Gagal menyimpan pengajuan.','error'); }
    finally { locked.current=false; setBusy(false); }
  };
  const openList = e => {
    if (locked.current) { e.preventDefault(); return; }
    if (eligible.length && !window.confirm('Masih ada pengajuan valid yang belum disimpan. Buka Daftar Pengajuan tanpa menyimpan sisa import?')) e.preventDefault();
  };
  const toggle = key => setSelected(old=>old.includes(key)?old.filter(x=>x!==key):[...old,key]);
  const reset = () => { if (!locked.current) { setBatch(null); setSelected([]); setFileName(''); setError(''); setMessage(''); } };

  return <div className="upage">
    <PageHeader crumbs={[{label:'Dashboard',to:BASE},{label:'Pengajuan Anggaran'},{label:'Import Excel'}]} title="Import Pengajuan Anggaran dari Excel" subtitle="Masukkan informasi kegiatan dan rincian RAB untuk satu atau banyak pengajuan sekaligus." accent />
    <div className="u-grid-2" style={{alignItems:'stretch'}}>
      <section className="card">
        <div className="u-step-head"><h2><b>01</b> Unduh Template Resmi</h2><span className="u-badge u-badge-sky">Pengajuan &amp; RAB</span></div>
        <div className="u-note" style={{margin:'0.8rem 0'}}><Info size={18}/><p style={{margin:0}}>Isi sheet <b>Pengajuan</b> (satu baris per kegiatan) dan <b>RAB</b> (satu baris per item). Gunakan ID Pengajuan yang sama untuk menghubungkan item dengan kegiatan. Contoh dan petunjuk tersedia pada sheet Panduan.</p></div>
        <div className="u-template"><FileSpreadsheet size={26}/><div><strong>Template_Import_Pengajuan_Adzkia.xlsx</strong><span>Informasi umum kegiatan, rincian belanja dan panduan pengisian</span></div><a className="u-btn u-btn-navy" href={TEMPLATE} download><Download size={15}/> Excel (.xlsx)</a></div>
        <p className="u-hint">Maksimal 200 kegiatan / 2.000 item per berkas. Nama sheet dan judul kolom tidak boleh diubah.</p>
      </section>
      <section className="card">
        <div className="u-step-head"><h2><b>02</b> Unggah Berkas Excel</h2><span className="u-hint">Maks. 10 MB</span></div>
        <div className={`u-drop ${dragging?'on':''}`} style={{marginTop:'0.8rem'}} onDragOver={e=>{e.preventDefault();if(!busy)setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);handleFile(e.dataTransfer.files[0]);}}>
          <CloudUpload size={34}/><strong>{busy?'Memproses data...':fileName||'Tarik & lepaskan berkas Excel ke sini'}</strong>
          <button type="button" className="u-btn u-btn-outline" disabled={busy} onClick={()=>input.current?.click()}>{fileName?'Ganti berkas':'Pilih berkas Excel'}</button>
        </div>
        <input ref={input} type="file" accept=".xlsx,.xls" hidden disabled={busy} onChange={e=>{handleFile(e.target.files[0]);e.target.value='';}}/>
      </section>
    </div>
    {error&&<section className="card" role="alert"><p className="u-err"><AlertCircle size={16}/> {error}</p></section>}
    {message&&<div className="u-note" role="status"><CheckCircle2 size={20}/><div><strong>{message}</strong><p>Pengajuan sudah tersimpan di database. <Link className="u-link" to={`${BASE}/pengajuan`} onClick={openList}>Lihat Daftar Pengajuan</Link></p></div></div>}
    {batch&&<>
      <section className="card u-section u-section-navy">
        <div className="u-step-head"><h2><b>03</b> Pratinjau &amp; Validasi Pengajuan</h2><span className="u-hint">{batch.unitName} • {batch.periodLabel}</span></div>
        <div className="u-total-grid" style={{margin:'0.8rem 0'}}>
          <div className="u-total-box"><span>Pengajuan valid / total</span><strong>{groups.filter(g=>g.valid).length} / {groups.length}</strong><small>{imported.length} sudah diimpor, {eligible.length} siap dipilih</small></div>
          <div className="u-total-box"><span>Pagu tersedia (saat validasi terakhir)</span><strong>{formatRupiah(batch.available)}</strong><small>Total pilihan: {formatRupiah(total)}</small></div>
        </div>
        {!!globalErrors.length&&<div className="u-note" role="alert"><AlertCircle size={20}/><div><strong>Perbaiki struktur template sebelum melanjutkan.</strong>{globalErrors.map((e,i)=><p className="u-err" key={i}>{e}</p>)}</div></div>}
        <div className="u-actions" style={{margin:'0.8rem 0'}}><button type="button" className="u-btn u-btn-outline" disabled={busy||!eligible.length} onClick={()=>setSelected(eligible.map(g=>g.key))}>Pilih semua valid ({eligible.length})</button><button type="button" className="u-btn u-btn-soft" disabled={busy||!selected.length} onClick={()=>setSelected([])}>Kosongkan pilihan</button></div>
        <div className="u-scroll"><table className="u-table" style={{minWidth:850}}><thead><tr><th>Pilih</th><th>ID / Kegiatan</th><th>Kategori &amp; PIC</th><th>Pelaksanaan</th><th className="num">Item / Total</th><th>Status</th></tr></thead><tbody>
          {groups.map(g=><tr key={g.row}>
            <td><input type="checkbox" aria-label={`Pilih ${g.title||g.key||g.row}`} checked={canImport(g)&&selected.includes(g.key)} disabled={busy||!canImport(g)||!!globalErrors.length} onChange={()=>toggle(g.key)}/></td>
            <td><span className="u-cell-title">{g.title||'(Nama kosong)'}</span><span className="u-cell-sub">{g.key||'(ID kosong)'} • Pengajuan baris {g.row}</span><details style={{marginTop:6}}><summary className="u-link">Lihat detail RAB</summary><p style={{whiteSpace:'pre-wrap',maxWidth:500}}>{g.background}</p><div className="u-scroll"><table className="u-table" style={{minWidth:480}}><thead><tr><th>Baris / Item &amp; spesifikasi</th><th>Kategori / Volume</th><th>Harga / Subtotal</th></tr></thead><tbody>{g.items.map(it=><tr key={it.row}><td>{it.row}. {it.name}<span className="u-cell-sub">{it.spec}</span>{it.errors.map((e,i)=><p className="u-err" key={i}>{e}</p>)}</td><td>{it.spend_category}<span className="u-cell-sub">{it.qty??'-'} {it.unit}</span></td><td>{it.price==null?'-':formatRupiah(it.price)}<span className="u-cell-sub">{formatRupiah(it.subtotal)}</span></td></tr>)}</tbody></table></div></details></td>
            <td>{g.category||'-'}<span className="u-cell-sub">{g.pic}</span></td><td>{g.start_date||'-'}<span className="u-cell-sub">s.d. {g.end_date||'-'}</span></td><td className="num">{g.items.length} item<span className="u-cell-sub">{formatRupiah(g.total)}</span></td>
            <td>{g.imported?<><span className="u-badge u-badge-green">{g.imported.status==='draft'?'Draft tersimpan':'Dikirim ke BKPU'}</span><span className="u-cell-sub" style={{overflowWrap:'anywhere'}}>{g.imported.code}</span></>:g.valid?<span className="u-badge u-badge-green">Valid</span>:<><span className="u-badge u-badge-red">Perlu koreksi</span>{g.errors.map((e,i)=><p className="u-err" key={i}>{e}</p>)}{g.items.filter(it=>it.errors.length).map(it=><p className="u-err" key={it.row}>RAB baris {it.row}: {it.errors.join(' ')}</p>)}</>}</td>
          </tr>)}
        </tbody></table>{!groups.length&&<div className="u-empty">Belum ada data pengajuan yang terbaca.</div>}</div>
        <p className="u-hint">Pengajuan yang bermasalah tidak bisa dipilih. Tidak ada item RAB yang diabaikan diam-diam. Setelah mengimpor sebagian, pilih kegiatan lainnya pada pratinjau ini; jangan mengunggah ulang kegiatan yang sudah tersimpan.</p>
      </section>
      <section className="card u-section u-section-navy">
        <div className="u-step-head"><h2><b>04</b> Konfirmasi Import</h2></div>
        <div className="u-grid-2"><div className="u-field"><label className="u-label" htmlFor="import-mode">Tindakan setelah import</label><select id="import-mode" className="u-select" value={mode} disabled={busy} onChange={e=>setMode(e.target.value)}><option value="draft">Simpan sebagai Draft</option><option value="submit">Ajukan langsung ke BKPU</option></select></div><div className="u-total-box"><span>{chosen.length} pengajuan dipilih</span><strong>{formatRupiah(total)}</strong><small>{chosen.reduce((n,g)=>n+g.items.length,0)} item RAB</small></div></div>
        {over&&<p className="u-err" role="alert">Total pilihan melebihi pagu tersedia. Kurangi pilihan atau simpan sebagai draft.</p>}
        <p className="u-hint">{imported.length && !eligible.length ? 'Tidak ada lagi pengajuan valid yang belum disimpan. Buka Daftar Pengajuan untuk melihat hasilnya.' : mode==='draft' ? 'Tekan Simpan Draft untuk memasukkan pilihan ke database. Daftar Pengajuan hanya membuka daftar, bukan menyimpan hasil import.' : 'Tekan Ajukan ke BKPU untuk menyimpan dan mengirim pilihan. Sistem memeriksa kembali pagu sebelum menyimpan.'}</p>
        <div className="u-foot-actions"><button type="button" className="u-btn u-btn-soft" disabled={busy} onClick={reset}><RefreshCw size={15}/> Mulai import baru</button><Link className="u-btn u-btn-outline" to={`${BASE}/pengajuan`} onClick={openList}>Daftar Pengajuan</Link><button type="button" className="u-btn u-btn-primary" disabled={busy||!chosen.length||over} onClick={confirm}>{mode==='draft'?<Save size={15}/>:<Send size={15}/>} {busy?'Memproses...':mode==='draft'?`Simpan ${chosen.length} Draft`:`Ajukan ${chosen.length} ke BKPU`}</button></div>
      </section>
    </>}
  </div>;
}
