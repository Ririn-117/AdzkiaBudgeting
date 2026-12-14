import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../ui/PageHeader';
import { useToast } from '../ui/Toast';
import { api } from '../../services/api';
import { useFinance, Feedback, Field } from './shared';
import SubmissionReviewDetails from './SubmissionReviewDetails';

export default function SubmissionReviewPage(props) {
  const {id}=useParams();
  return <ReviewForm key={`${props.bkpu?'bkpu':'wr2'}-${id}`} id={id} {...props}/>;
}
function ReviewForm({id,bkpu=false}) {
  const navigate=useNavigate(),toast=useToast();
  const f=useFinance(`/submissions/${encodeURIComponent(id)}`);
  const [checked,setChecked]=useState([]),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[type,setType]=useState('approve');
  const s=f.data?.submission;
  const active=s?.workflow_stage===(bkpu?'bkpu_review':'wr2_review');
  const base=bkpu?'/dashboard/bkpu':'/dashboard/wakil-rektor-2';
  const back=`${base}/${active?(bkpu?'verifikasi':'menunggu'):'pengajuan'}`;
  const checks=f.data?.review?.checklist||[];
  const budget=f.data?.review?.budget;
  const approveReady=Boolean(f.data?.items?.length && budget?.pagu>0 && budget.remaining>=0 && (!bkpu||(checks.length&&checks.every(c=>checked.includes(c.id)))));
  const choose=(v)=>{setType(v);setNote('');setError('');};
  async function decide(decision) {
    if(busy||!active||f.loading)return;
    if(decision==='approve'&&!approveReady){setError('Periksa kelengkapan telaah, RAB dan pagu.');return;}
    if(decision!=='approve'&&!note.trim()){setError('Alasan wajib diisi.');return;}
    if(!window.confirm('Simpan keputusan pengajuan ini?'))return;
    setBusy(true);setError('');
    try {
      await api.post(`/submissions/${encodeURIComponent(id)}/${bkpu?'verify':'approve'}`,{decision,note:note.trim(),checklist:checked,review_version:s.review_version});
      toast.push('Keputusan berhasil disimpan.');navigate(back);
    } catch(e) {setError(e.message);}
    finally {setBusy(false);}
  }
  return <div className="upage"><PageHeader title={bkpu?'Telaah Pengajuan Anggaran':'Lembar Keputusan WR II'} subtitle={s?`${s.code} · ${s.title}`:''} accent actions={<><Link className="u-btn u-btn-outline" to={back}>Kembali</Link>{s&&<button className="u-btn u-btn-soft" onClick={()=>window.print()}>Cetak lembar telaah</button>}</>}/><Feedback {...f}/>{s&&!f.loading&&<div className={bkpu?'':'bk-telaah-grid'}><div className="bk-col"><SubmissionReviewDetails data={f.data} showTariffs={bkpu}/></div><aside className="bk-side"><section className="card bk-panel u-section"><h2>{bkpu?'Checklist dan keputusan BKPU':'Keputusan WR II'}</h2>{active?<><p className="u-hint">Keputusan dicatat atas nama akun aktif. {bkpu?'Pemeriksaan bersifat manual; catat kekurangan dan pengecualian.':'Otorisasi penuh menerbitkan nomor SK. Tidak ada klaim tanda tangan elektronik.'}</p>{bkpu&&checks.map(c=><label key={c.id} className="u-field"><span><input type="checkbox" disabled={busy} checked={checked.includes(c.id)} onChange={e=>setChecked(p=>e.target.checked?[...p,c.id]:p.filter(x=>x!==c.id))}/> {c.label}</span></label>)}{!bkpu&&<div className="wr2-opts">{[['approve','Setujui anggaran'],['revisi','Minta revisi'],['reject','Tolak pengajuan']].map(([k,v])=><label key={k} className={`wr2-opt ${type===k?'on':''}`}><input type="radio" name="decision" disabled={busy} checked={type===k} onChange={()=>choose(k)}/>{v}</label>)}</div>}<Field label="Catatan / alasan keputusan"><textarea className="u-textarea" rows={5} disabled={busy} value={note} onChange={e=>{setNote(e.target.value);setError('');}}/></Field>{error&&<p className="u-err" role="alert">{error} <button className="u-link" disabled={busy} onClick={()=>{setChecked([]);setNote('');setError('');f.reload();}}>Muat ulang data</button></p>}<div className="u-actions">{bkpu?<><button className="u-btn u-btn-danger" disabled={busy||!note.trim()} onClick={()=>decide('reject')}>Tolak</button><button className="u-btn u-btn-outline" disabled={busy||!note.trim()} onClick={()=>decide('revisi')}>Minta revisi</button><button className="u-btn u-btn-primary" disabled={busy||!approveReady} onClick={()=>decide('approve')}>{busy?'Memproses…':'Teruskan ke Wakil Rektor II'}</button></>:<button className="u-btn u-btn-primary" disabled={busy||(type==='approve'?!approveReady:!note.trim())} onClick={()=>decide(type)}>{busy?'Memproses…':'Simpan keputusan'}</button>}</div></>:<><p>{s.position_label||s.status}</p>{s.sk_number&&<p>No. SK: {s.sk_number}</p>}<p>{s.last_note}</p></>}</section></aside></div>}</div>;
}
