import { downloadExcel,downloadPdf } from '../../utils/exportFile';
import { FileText } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { formatRupiah } from '../../utils/format';
import { API_URL } from '../../services/api';
export const money=amount=>formatRupiah(Number(amount||0));
export const sourceLabel=s=>s==='substitusi'?'Substitusi':'Pagu Alokasi Unit';
export const stateLabel=s=>({cair:'Telah Dicairkan (ACC Cair)',proses:'Menunggu ACC Bendahara',menunggu_bkpu:'Menunggu Verifikasi BKPU',menunggu_yayasan:'Menunggu ACC Yayasan',menunggu_bendahara:'Menunggu ACC Bendahara',ditolak:'Ditolak',draft:'Perlu dilengkapi',verifikasi:'Menunggu pemeriksaan',revisi:'Perlu revisi',disetujui:'Disahkan'}[s]||s||'Belum ada LPJ');
export function useFinance(path){const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);const reload=useCallback(async()=>{setLoading(true);setError('');try{setData(await api.get(path));}catch(e){setData(null);setError(e.message);}finally{setLoading(false);}},[path]);useEffect(()=>{reload();},[reload]);return {data,error,loading,reload};}
export function Feedback({loading,error,reload}){return loading?<p className="u-hint" role="status">Memuat data dari database...</p>:error?<div className="u-note" role="alert"><div><b>{error}</b>{reload&&<p><button className="u-btn u-btn-outline" onClick={reload}>Coba lagi</button></p>}</div></div>:null;}
export function Empty({children='Belum ada data.'}){return <div className="u-empty"><p>{children}</p></div>;}
export function Status({value}){return <span className={`u-badge u-badge-${['cair','disetujui'].includes(value)?'green':['ditolak','revisi'].includes(value)?'red':'sky'}`}>{stateLabel(value)}</span>;}
export function Table({headers,children}){return <div className="u-scroll"><table className="u-table"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;}
export function Totals({entries}){return <div className="u-sum-grid cols-4">{entries.map(([label,value],i)=><div key={label} className={`u-sum u-sum-${['navy','blue','slate','maroon'][i%4]}`}><div className="u-sum-top"><span>{label}</span></div><p className="u-sum-value">{value}</p></div>)}</div>;}
export function Evidence({documents,className}){return documents?.length?<ul className={className}>{documents.map(d=><li key={d.id}><a className="u-link" target="_blank" rel="noreferrer" href={`${API_URL.replace(/\/api$/,'')}${d.file_path}`}>{className&&<FileText size={16} aria-hidden="true"/>}{d.file_name}</a></li>)}</ul>:<p className="u-hint">Belum ada bukti.</p>;}
export function Field({label,children}){return <div className="u-field"><label className="u-label">{label}</label>{children}</div>;}

export function ExportButtons({name,rows}){return <div className="u-actions"><button className="u-btn u-btn-outline" type="button" onClick={()=>downloadExcel(`${name}.xlsx`,rows)}>Ekspor Excel</button><button className="u-btn u-btn-outline" type="button" onClick={()=>downloadPdf(`${name}.pdf`,rows,{title:name.replaceAll('_',' ')})}>Ekspor PDF</button></div>;}
