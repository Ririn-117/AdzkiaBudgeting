export const num=v=>Number(v)||0;
const sum=(rows,key)=>rows.reduce((n,r)=>n+num(r[key]),0);
export const labels={draft:'Draft',verifikasi:'Verifikasi',revisi:'Perlu revisi',disetujui:'Disetujui',ditolak:'Ditolak',cair:'Dicairkan',menunggu_bkpu:'Menunggu BKPU',menunggu_yayasan:'Menunggu Yayasan',menunggu_bendahara:'Menunggu Bendahara',proses:'Menunggu Bendahara',verify:'Lolos verifikasi',approve:'Disetujui',reject:'Ditolak',bkpu_review:'Telaah BKPU',wr2_review:'Telaah WR II',approved:'Disetujui',revisi_unit:'Perlu revisi',rejected:'Ditolak'};
export const label=v=>labels[v]||v||'—';
export function buildReport(data,{period='',unit='',category='',source=''}={}){
 const match=s=>(!period||String(s.period_id??'none')===period)&&(!unit||String(s.unit_id??'none')===unit)&&(!category||s.category===category)&&(!source||s.funding_source===source);
 const subs=(data.submissions||[]).filter(match), byId=new Map(subs.map(s=>[String(s.id),s]));
 const relate=rows=>(rows||[]).filter(r=>byId.has(String(r.submission_id))).map(r=>({...r,sub:byId.get(String(r.submission_id))}));
 const disb=relate(data.disbursements),lpjs=relate(data.lpjs),timelines=relate(data.timelines),lpjEvents=relate(data.lpjEvents);
 const approved=subs.filter(s=>s.status==='disetujui'&&(s.funding_source!=='substitusi'||disb.some(d=>String(d.submission_id)===String(s.id)&&['proses','cair'].includes(d.status))));
 const approvedIds=new Set(approved.map(s=>String(s.id)));
 const finalBySub=new Map();
 for(const l of lpjs.filter(l=>l.status==='disetujui'&&Number(l.is_final)===1).sort((a,b)=>num(a.id)-num(b.id)))finalBySub.set(String(l.submission_id),l);
 const finals=[...finalBySub.values()];
 const disbById=new Map(disb.map(d=>[String(d.id),d]));
 const approvals=(data.approvals||[]).filter(a=>disbById.has(String(a.disbursement_id))).map(a=>({...a,disb:disbById.get(String(a.disbursement_id)),sub:disbById.get(String(a.disbursement_id)).sub}));
 const alloc=(data.allocations||[]).filter(a=>(!period||String(a.period_id)===period)&&(!unit||String(a.unit_id)===unit));
 const ledger=subs.map(s=>{const ds=disb.filter(d=>String(d.submission_id)===String(s.id)),l=finalBySub.get(String(s.id));const paid=sum(ds.filter(d=>d.status==='cair'),'amount');return {...s,approved:approvedIds.has(String(s.id))?num(s.total_amount):0,paid,pending:sum(ds.filter(d=>!['cair','ditolak'].includes(d.status)),'amount'),real:num(l?.realisasi_belanja),silpa:num(l?.silpa_amount),lpjStatus:l?'Final disahkan':'Belum final disahkan'};});
 const units=new Map();
 const get=(id,name,code)=>{const k=String(id??'none');if(!units.has(k))units.set(k,{id:k,name:name||'Unit tidak diketahui',code:code||'',pagu:0,proposals:0,requested:0,approved:0,paid:0,real:0});return units.get(k);};
 for(const a of alloc)get(a.unit_id,a.unit_name,a.unit_code).pagu+=num(a.amount);
 for(const s of ledger){const u=get(s.unit_id,s.unit_name,s.unit_code);u.proposals++;u.requested+=num(s.total_amount);u.approved+=s.approved;u.paid+=s.paid;u.real+=s.real;}
 const history=[...timelines.map(t=>({key:'t'+t.id,role:t.actor_role,kind:'Pengajuan',code:t.sub.code,sub:t.sub,action:t.action,actor:t.actor_name,date:t.created_at,note:t.note})),...approvals.map(a=>({key:`d${a.disbursement_id}-${a.stage}`,role:a.stage,kind:'Pencairan',code:a.disb.code,sub:a.sub,action:a.decision,actor:a.actor_name,date:a.decided_at,note:a.note,amount:num(a.disb.amount)})),...lpjEvents.map(a=>({key:'l'+a.id,role:'bkpu',kind:'LPJ',code:a.code,sub:a.sub,action:a.action,actor:a.actor_name,date:a.created_at,note:a.note}))].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 return {subs,disb,lpjs,finals,history,ledger,units:[...units.values()],stats:{pagu:sum(alloc,'amount'),requested:sum(subs,'total_amount'),approved:sum(approved,'total_amount'),paid:sum(disb.filter(d=>d.status==='cair'),'amount'),pending:sum(disb.filter(d=>!['cair','ditolak'].includes(d.status)),'amount'),real:sum(finals,'realisasi_belanja'),silpa:sum(finals,'silpa_amount')}};
}
