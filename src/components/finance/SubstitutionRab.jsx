import RupiahInput from '../ui/RupiahInput';
import { PlusCircle, Trash2 } from 'lucide-react';
import { SPEND_CATEGORIES } from '../../data/unitData';
import { Field, money, Table, Evidence } from './shared';

export const emptyRabItem = () => ({name:'',spec:'',spend_category:SPEND_CATEGORIES[0],qty:'1',unit:'',price:''});
export const rabSubtotal = i => Number(i.qty || 0) * Number(i.price || 0);
export function validRab(items, available) {
  const total=items.reduce((sum,i)=>sum+rabSubtotal(i),0);
  return items.length>0 && items.length<=100 && Number.isSafeInteger(total) && total>0 && total<=available && items.every(i=>i.name.trim() && i.name.trim().length<=255 && i.spec.length<=500 && SPEND_CATEGORIES.includes(i.spend_category) && i.unit.trim() && i.unit.trim().length<=64 && Number.isSafeInteger(Number(i.qty)) && Number(i.qty)>0 && Number.isSafeInteger(Number(i.price)) && Number(i.price)>0);
}
export function SubstitutionRabForm({items,onChange,available,disabled}) {
  const total=items.reduce((sum,i)=>sum+rabSubtotal(i),0);
  const update=(n,k,value)=>onChange(items.map((i,j)=>j===n?{...i,[k]:value}:i));
  return <div style={{display:'grid',gap:'0.75rem'}}>
    <div className="u-section-head"><div><h2>Rincian Rencana Anggaran Biaya</h2><p>Masukkan setiap barang atau jasa beserta volume dan harga satuan.</p></div><button type="button" className="u-btn u-btn-soft" disabled={disabled||items.length>=100} onClick={()=>onChange([...items,emptyRabItem()])}><PlusCircle size={15}/> Tambah Item</button></div>
    {items.map((i,n)=><div key={n} style={{border:'1px solid #e2e8f0',borderRadius:8,padding:'0.9rem',display:'grid',gap:'0.6rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}><b>Item {n+1}</b><button type="button" className="u-btn u-btn-sm u-btn-danger" disabled={disabled||items.length===1} onClick={()=>onChange(items.filter((_,j)=>j!==n))}><Trash2 size={14}/> Hapus</button></div>
      <div className="u-grid-2"><Field label="Nama item *"><input className="u-input" aria-label={`Nama item ${n+1}`} required maxLength={255} value={i.name} onChange={e=>update(n,'name',e.target.value)}/></Field><Field label="Spesifikasi detail"><input className="u-input" aria-label={`Spesifikasi item ${n+1}`} maxLength={500} value={i.spec} onChange={e=>update(n,'spec',e.target.value)}/></Field></div>
      <Field label="Kategori belanja *"><select className="u-select" aria-label={`Kategori item ${n+1}`} value={i.spend_category} onChange={e=>update(n,'spend_category',e.target.value)}>{SPEND_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></Field>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,150px),1fr))',gap:'0.75rem'}}>
        <Field label="Volume *"><input className="u-input" aria-label={`Volume item ${n+1}`} required type="number" min="1" step="1" value={i.qty} onChange={e=>update(n,'qty',e.target.value)}/></Field>
        <Field label="Satuan *"><input className="u-input" aria-label={`Satuan item ${n+1}`} required maxLength={64} placeholder="Pcs / Rim / Paket" value={i.unit} onChange={e=>update(n,'unit',e.target.value)}/></Field>
        <Field label="Harga satuan (Rp) *"><RupiahInput className="u-input" aria-label={`Harga satuan item ${n+1}`} required min="1" step="1" value={i.price} onValueChange={value=>update(n,'price',value)}/></Field>
      </div>
      <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><span>Subtotal</span><strong>{money(rabSubtotal(i))}</strong></div>
    </div>)}
    <div className="u-note"><div style={{width:'100%',display:'grid',gap:5}}><strong>{items.length} item · Total pengajuan: {money(total)}</strong><span>Saldo tersedia: {money(available)}</span><span>Sisa setelah pengajuan: {money(available-total)}</span><span className={`u-badge ${total>available?'u-badge-red':'u-badge-green'}`}>{total>available?'Saldo tidak mencukupi':'Saldo mencukupi'}</span></div></div>
  </div>;
}
export function SubstitutionRabDetails({activity,items=[],documents=[]}) {
  return <div style={{display:'grid',gap:'0.75rem'}}>
    <div className="u-grid-2"><div><b>Penanggung jawab:</b> {activity?.pic||activity?.activity_pic||'-'}</div><div><b>Jadwal:</b> {activity?.start_date||'-'} – {activity?.end_date||'-'}</div></div>
    <p style={{overflowWrap:'anywhere'}}><b>Alasan:</b> {activity?.background||activity?.reason||'-'}</p>
    <h3>Rincian RAB substitusi</h3>
    <Table headers={['Nama item','Spesifikasi','Kategori','Volume','Satuan','Harga satuan','Subtotal']}>{items.map(i=><tr key={i.id}><td>{i.name}</td><td>{i.spec||'-'}</td><td>{i.spend_category||'-'}</td><td>{i.qty}</td><td>{i.unit}</td><td className="num">{money(i.price)}</td><td className="num">{money(i.subtotal)}</td></tr>)}</Table>
    {!items.length&&<p className="u-hint">RAB tidak tersedia.</p>}
    <p><b>Total RAB: {money(items.reduce((a,i)=>a+Number(i.subtotal||0),0))}</b></p>
    {documents.length>0&&<><h3>Dokumen pendukung</h3><Evidence documents={documents}/></>}
  </div>;
}
