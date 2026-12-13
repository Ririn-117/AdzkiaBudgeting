import {buildReport, label, num} from './reportData.js';
export const ALL='Semua periode';
export const ratio=(a,b)=>b?Math.round(a/b*1000)/10:0;
export const sum=(a,k)=>a.reduce((s,r)=>s+num(r[k]),0);
export const date=v=>v?String(v).replace('T',' ').slice(0,19):'—';
export const money=v=>'Rp '+num(v).toLocaleString('id-ID');
const colors=['#161a77','#3b6fd4','#7a0c16','#d97706','#64748b','#16a34a'];
export function segments(rows,key,amount){const groups=new Map();for(const r of rows){const k=r[key]||'Tidak tercatat';const g=groups.get(k)||{key:k,label:k,count:0,pagu:0};g.count++;g.pagu+=amount?num(r[amount]):1;groups.set(k,g);}const total=sum([...groups.values()],'pagu');return [...groups.values()].map((g,i)=>({...g,percent:ratio(g.pagu,total),color:colors[i%colors.length],proker:g.count,note:''}));}
export function project(data={},period=ALL){const id=(data.periods||[]).find(p=>p.label===period)?.id;return buildReport(data,{period:period===ALL?'':String(id??'none')});}
export const periods=data=>[ALL,...(data?.periods||[]).map(p=>p.label)];
export function ledgerRows(r){return r.ledger.map(s=>({id:s.code,unit:s.unit_name||'—',unitKey:s.unit_name||'—',title:s.title||'—',ketua:s.pic||'—',pilar:s.category||'—',diajukan:num(s.total_amount),disetujui:s.approved,kas:s.paid,lpj:s.real,sisa:Math.max(0,s.approved-s.paid),kasLabel:ratio(s.paid,s.approved)+'%',lpjLabel:ratio(s.real,s.paid)+'%',status:label(s.workflow_stage),statusKey:label(s.workflow_stage),statusTone:s.status==='disetujui'?'green':s.status==='ditolak'?'red':'amber',detail:null,raw:s}));}
export const disStatus={cair:'sukses',menunggu_bendahara:'antrean',proses:'antrean',menunggu_yayasan:'yayasan',menunggu_bkpu:'bkpu',ditolak:'ditolak'};
export function disRows(r){return r.disb.map(d=>({id:d.id,submissionId:d.submission_id,sp2d:d.sp2d_number||'—',req:d.code,unit:d.sub.unit_name||'—',va:[d.bank_name,d.bank_account].filter(Boolean).join(' ')||'—',kegiatan:d.sub.title||'—',sk:d.sub.sk_number||'—',pagu:num(d.sub.total_amount),cair:d.status==='cair'?num(d.amount):0,nominal:num(d.amount),termin:d.termin||'—',waktu:date(d.disbursed_at),status:disStatus[d.status]||'lain',trx:d.receipt_no||'—',raw:d}));}
export function lpjRows(r){return r.lpjs.map(l=>({id:l.code,tgl:date(l.submitted_at||l.created_at),unit:l.sub.unit_name||'—',fak:l.sub.parent_faculty||'—',title:l.sub.title||'—',ref:l.sub.code,cair:num(l.dana_dicairkan),real:num(l.realisasi_belanja),silpa:num(l.silpa_amount),silpaLabel:money(l.silpa_amount),pajak:'Tidak tercatat',pajakTone:'slate',statusKey:l.status==='disetujui'?'bap':l.status==='revisi'?'klarifikasi':'uji',status:label(l.status)+(Number(l.is_final)===1?' • Final':''),statusTone:l.status==='disetujui'?'green':l.status==='revisi'?'amber':'blue',detail:null,raw:l}));}
