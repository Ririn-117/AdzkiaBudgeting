// Offline migration: source is never written; destination must be empty of application data.
// Stop the old server and back up MySQL and uploads before running.
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { initSchema } from './schema.js';
import { closeDb } from './db.js';
import { normalizedQuery } from './normalizedQueries.js';
const sourceName=process.env.LEGACY_DB_NAME||'adzkia_ebudgeting',targetName=env.dbName;
const safe=s=>/^[A-Za-z0-9_]+$/.test(s);
if(!safe(sourceName)||!safe(targetName)||sourceName.toLowerCase()===targetName.toLowerCase())throw new Error('DB_NAME dan LEGACY_DB_NAME harus berbeda dan hanya huruf, angka, underscore.');
const cfg={host:env.dbHost,port:env.dbPort,user:env.dbUser,password:env.dbPassword,dateStrings:true,decimalNumbers:true};
const quote=s=>'`'+s.replaceAll('`','``')+'`';
const tables=['units','users','user_roles','user_sessions','role_permissions','budget_periods','period_mandatory_expenses','period_unit_allocations','budget_categories','sbm_tariffs','master_goals','master_strategies','master_programs','master_targets','master_indicators','submissions','submission_items','submission_documents','submission_timelines','disbursements','lpjs','lpj_documents','lpj_item_realizations','substitution_credits','excel_imports','notifications','audit_logs','system_configs','password_resets'];
let source,target;
const read=async(c,sql,args=[])=>(await c.query(sql,args))[0];
const total=(rows,key)=>rows.reduce((a,r)=>a+Number(r[key]||0),0);
const assertClose=(label,a,b)=>{if(!Number.isFinite(Number(a))||!Number.isFinite(Number(b))||Math.abs(Number(a)-Number(b))>0.00001)throw new Error(`${label}: lama=${a}, baru=${b}. Rekonsiliasi data sumber dahulu, tidak ada data transaksi yang dikomit.`);};
const now=()=>new Date().toISOString();
try{
 source=await mysql.createConnection({...cfg,database:sourceName});
 await source.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
 await source.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
 const tableNames=(await read(source,'SHOW TABLES')).map(r=>Object.values(r)[0]);
 const absent=tables.filter(t=>!tableNames.includes(t));if(absent.length)throw new Error(`Sumber belum memiliki skema 24 tabel: ${absent.join(', ')}. Jalankan versi lama untuk migrasi sebelumnya terlebih dahulu.`);
 const data={};for(const t of tables)data[t]=await read(source,`SELECT * FROM ${quote(t)}`);
 if(!data.users.length)throw new Error('Sumber kosong. Jalankan backend versi baru untuk instalasi baru.');
 const sourceColumns=Object.keys(data.users[0]);if(!sourceColumns.includes('role'))throw new Error('Sumber sudah bukan skema lama.');
 // Financial reconciliation before writing any transaction rows.
 for(const s of data.submissions){const items=data.submission_items.filter(i=>i.submission_id===s.id);assertClose(`RAB ${s.code}`,s.total_amount,items.reduce((a,i)=>a+Number(i.qty)*Number(i.price),0));for(const i of items)assertClose(`Subtotal item ${i.id}`,i.subtotal,Number(i.qty)*Number(i.price));}
 for(const d of data.disbursements){const s=data.submissions.find(s=>s.id===d.submission_id);if(!s||s.unit_id!==d.unit_id||s.funding_source!==d.funding_source)throw new Error(`Relasi pencairan ${d.code} tidak konsisten.`);}
 for(const l of data.lpjs){const s=data.submissions.find(s=>s.id===l.submission_id);if(!s||l.unit_id!==s.unit_id)throw new Error(`Unit LPJ ${l.code} berbeda dari unit pengajuan.`);const r=data.lpj_item_realizations.filter(r=>r.lpj_id===l.id);if(l.itemized&&!r.length)throw new Error(`LPJ ${l.code} ditandai itemized tetapi tidak memiliki realisasi.`);if(r.length)assertClose(`Realisasi ${l.code}`,l.realisasi_belanja,total(r,'amount'));assertClose(`SILPA ${l.code}`,l.silpa_amount,l.dana_dicairkan-l.realisasi_belanja);}
 for(const c of data.substitution_credits){const l=data.lpjs.find(l=>l.id===c.lpj_id),s=l&&data.submissions.find(s=>s.id===l.submission_id);if(!l||!s||s.unit_id!==c.unit_id||s.period_id!==c.period_id||l.status!=='disetujui'||!l.is_final)throw new Error(`Kredit LPJ ${c.lpj_id} tidak konsisten.`);assertClose(`Kredit LPJ ${c.lpj_id}`,c.amount,l.silpa_amount);}
 const active=data.budget_periods.filter(p=>p.status==='aktif').sort((a,b)=>b.id-a.id)[0];
 // Old demo data had only units.pagu_allocated, without allocations. Reconstruct only that unambiguous case.
 if(active&&Number(active.total_pagu)===0&&!data.period_unit_allocations.some(a=>a.period_id===active.id)&&!data.period_mandatory_expenses.some(a=>a.period_id===active.id)){
  const sum=total(data.units,'pagu_allocated');if(sum>0){active.total_pagu=sum;active.distributable_amount=sum;for(const u of data.units)data.period_unit_allocations.push({period_id:active.id,unit_id:u.id,percentage:Number(u.pagu_allocated)*100/sum,amount:u.pagu_allocated});console.log('Alokasi legacy tunggal direkonstruksi dari nominal unit, total:',sum);}
 }
 initSchema({seedRenstra:false});closeDb();target=await mysql.createConnection({...cfg,database:targetName});
 const expected=(await read(target,"SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'"))[0].n;
 if(Number(expected)!==39)throw new Error(`Target harus 39 tabel, ditemukan ${expected}.`);
 for(const t of tables){const r=(await read(target,`SELECT COUNT(*) n FROM ${quote(t)}`))[0];if(Number(r.n))throw new Error(`Target ${t} sudah berisi data. Gunakan database tujuan baru; jangan menjalankan server terlebih dahulu.`);}
 await target.beginTransaction();
 const warnings=[];
 for(const t of tables){for(const original of data[t]){const r={...original};
   if(t==='units')delete r.pagu_allocated;
   if(t==='users'&&r.yayasan_category==null&&r.role==='yayasan')warnings.push(`Kategori Yayasan kosong untuk user #${r.id}; kategori akun standar dipetakan otomatis bila cocok email.`);
   if(t==='submission_timelines'&&!r.actor_role)r.actor_role=null;
   if(t==='lpjs'&&data.lpj_item_realizations.some(i=>i.lpj_id===r.id))r.itemized=1;
   if(t==='disbursements'&&r.funding_source==='pagu'&&!r.yayasan_category)r.yayasan_category=data.submissions.find(s=>s.id===r.submission_id)?.category;
   if(t==='disbursements'&&r.funding_source==='pagu'&&r.status==='proses')throw new Error(`Pencairan pagu ${r.code} masih berstatus proses lama; selesaikan migrasi alur pada versi lama dahulu.`);
   const cols=Object.keys(r);await normalizedQuery(target,`INSERT INTO ${t} (${cols.map(quote).join(',')}) VALUES (${cols.map(()=>'?').join(',')})`,Object.values(r));
  }console.log(`${t}: ${data[t].length} baris sumber`);}
 // Roles may have been represented only by users.role; never discard primary assignment.
 for(const u of data.users){const actual=(await read(target,'SELECT role FROM v_users WHERE id=?',[u.id]))[0];if(actual?.role!==u.role)throw new Error(`Role primer user ${u.id} berubah.`);}
 for(const t of tables.filter(t=>t!=='user_roles')){const n=(await read(target,`SELECT COUNT(*) n FROM ${quote(t)}`))[0].n;if(Number(n)!==data[t].length)throw new Error(`Jumlah baris berbeda: ${t}`);}
 for(const t of ['submissions','lpjs','substitution_credits','period_mandatory_expenses','period_unit_allocations','budget_periods']){const actual=await read(target,`SELECT * FROM v_${t}`);const keys=t==='substitution_credits'?['lpj_id']:t==='period_unit_allocations'?['period_id','unit_id']:['id'];const fields={submissions:['total_amount'],lpjs:['realisasi_belanja','silpa_amount','dana_dicairkan'],substitution_credits:['amount'],period_mandatory_expenses:['amount'],period_unit_allocations:['amount'],budget_periods:['total_pagu','mandatory_total_percent','mandatory_total_amount','distributable_amount']}[t];for(const old of data[t]){const row=actual.find(r=>keys.every(k=>r[k]===old[k]));if(!row)throw new Error(`Baris hilang: ${t} ${keys.map(k=>old[k])}`);for(const f of fields)assertClose(`${t} ${keys.map(k=>old[k])} ${f}`,old[f],row[f]);}}
 for(const u of data.units){const row=(await read(target,'SELECT pagu_allocated FROM v_units WHERE id=?',[u.id]))[0];assertClose(`Pagu unit ${u.id}`,u.pagu_allocated,row.pagu_allocated);}
 await target.commit();console.log(`Migrasi berhasil ${now()}: ${sourceName} -> ${targetName}`);for(const w of warnings)console.warn(w);
}catch(err){if(target)try{await target.rollback();}catch{}console.error('Migrasi dibatalkan:',err.message);process.exitCode=1;}
finally{if(source){try{await source.rollback();}catch{}await source.end();}if(target)await target.end();closeDb();}
