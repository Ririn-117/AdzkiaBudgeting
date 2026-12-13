import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { normalizeSubstitutionRab } from '../utils/substitutionRab.js';
import { getDb, runTransaction } from '../database/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';
import { uploadLpjEvidence } from '../utils/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';
import { activePeriod, today, fail, rupiah, calculateRealizations, balance, CATEGORIES } from '../utils/financeRules.js';
import { assertDisbursementSchedule, assertLpjSchedule, lpjWindow } from '../utils/schedule.js';
const router=Router();
const financeTransaction = fn => runTransaction(fn, {readCommitted:true});
const U=ROLES.UNIT_PRODI, B=ROLES.BKPU;
const uploadSubstitutionDocument = multer({storage:multer.memoryStorage(),limits:{fileSize:10*1024*1024,files:1,fieldSize:1024*1024,fields:7},fileFilter(_req,file,cb){
 if(file.mimetype==='application/pdf' && /\.pdf$/i.test(file.originalname)) return cb(null,true);
 cb(Object.assign(new Error('Dokumen pendukung harus PDF (maks. 10 MB).'),{status:400}));
}}).single('document');
const code=prefix=>`${prefix}-${new Date().getFullYear()}-${randomUUID().slice(0,12).toUpperCase()}`;
const unit=(req)=>{if(!req.user.unit_id) fail('Akun belum terhubung dengan unit.',403);return req.user.unit_id;};
const lock=(db,id)=>{if(!db.prepare('SELECT id FROM units WHERE id=? FOR UPDATE').get(id)) fail('Unit tidak ditemukan.',404);};
const period=(db)=>db.prepare("SELECT * FROM budget_periods WHERE status='aktif' AND start_date<=? AND end_date>=? ORDER BY id DESC LIMIT 1").get(today(),today());
const paid=(db,id)=>Number(db.prepare("SELECT COALESCE(SUM(amount),0) n FROM disbursements WHERE submission_id=? AND status='cair'").get(id).n);
const sub=(db,id)=>db.prepare('SELECT s.*,u.name unit_name,bp.label period_label FROM submissions s LEFT JOIN units u ON u.id=s.unit_id LEFT JOIN budget_periods bp ON bp.id=s.period_id WHERE s.id=? OR s.code=? OR s.id=(SELECT submission_id FROM lpjs WHERE code=?)').get(Number(id)||-1,String(id),String(id));
const items=(db,id)=>db.prepare('SELECT * FROM submission_items WHERE submission_id=? ORDER BY id').all(id);
const latest=(db,id)=>db.prepare("SELECT * FROM lpjs WHERE submission_id=? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(id);
const outstanding=(db,id)=>db.prepare("SELECT COUNT(*) n FROM disbursements WHERE submission_id=? AND status NOT IN ('cair','ditolak')").get(id).n;
function authorize(req,s) { if(!s) fail('Kegiatan tidak ditemukan.',404);if(req.user.role===U && s.unit_id!==unit(req)) fail('Akses ditolak.',403); }
function ledger(db,uid,pid) {
 const credits=db.prepare('SELECT c.*,l.code lpj_code,s.title,s.code activity_code FROM substitution_credits c JOIN lpjs l ON l.id=c.lpj_id JOIN submissions s ON s.id=l.submission_id WHERE c.unit_id=? AND c.period_id=? ORDER BY c.created_at DESC').all(uid,pid);
 const transactions=db.prepare("SELECT d.*,s.title activity FROM disbursements d JOIN submissions s ON s.id=d.submission_id WHERE d.unit_id=? AND s.period_id=? AND d.funding_source='substitusi' ORDER BY d.id DESC").all(uid,pid);
 return {...balance(credits.reduce((a,r)=>a+Number(r.amount),0),transactions.filter(r=>r.status==='cair').reduce((a,r)=>a+Number(r.amount),0),transactions.filter(r=>!['cair','ditolak'].includes(r.status)).reduce((a,r)=>a+Number(r.amount),0)),origins:credits,transactions};
}
function audit(req,module,action,title){logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module,action,title,ipAddress:req.ip});}
function notify(role,title,body,userId,unitId=null){createNotification({roleTarget:role,userId,unitId,category:'keuangan',tag:'KEUANGAN',tagTone:'navy',title,body,accent:'navy',icon:'wallet'});}
router.get('/substitusi',requireAuth,requireRole(U),(req,res)=>{
 const db=getDb(),uid=unit(req),p=period(db);
 const periods=db.prepare('SELECT * FROM budget_periods ORDER BY end_date DESC').all();
 const history=periods.map(x=>({period:x,...ledger(db,uid,x.id),expired:!activePeriod(x)})).filter(x=>x.origins.length||x.transactions.length);
 res.json({period:p||null,...(p?ledger(db,uid,p.id):balance(0,0,0)),history});
});
router.get('/substitusi/queue',requireAuth,requireRole(B),(req,res)=>{
 const db=getDb();const rows=db.prepare("SELECT d.*,s.title activity,s.background reason,s.pic,s.start_date,s.end_date,u.name unit_name,bp.label period_label FROM disbursements d JOIN submissions s ON s.id=d.submission_id JOIN units u ON u.id=d.unit_id LEFT JOIN budget_periods bp ON bp.id=s.period_id WHERE d.funding_source='substitusi' ORDER BY d.id DESC").all();res.json({rows:rows.map(r=>({...r,items:items(db,r.submission_id),documents:db.prepare('SELECT * FROM submission_documents WHERE submission_id=? ORDER BY id').all(r.submission_id)}))});
});
router.post('/substitusi',requireAuth,requireRole(U),uploadSubstitutionDocument,(req,res)=>{
 let writtenPath;
 let result;
 try { result=financeTransaction(db=>{
 const uid=unit(req);lock(db,uid);const p=period(db);if(!p)fail('Tidak ada periode anggaran aktif.');
 const {title,reason,start_date,end_date,pic= req.user.name}=req.body||{};
 let raw=req.body?.items;
 if(typeof raw==='string'){try{raw=JSON.parse(raw);}catch{fail('Format rincian RAB tidak valid.');}}
 if(typeof pic!=='string'||!pic.trim()||pic.trim().length>255)fail('Penanggung jawab wajib diisi (maks. 255 karakter).');
 if(req.file&&(req.file.buffer.subarray(0,5).toString()!=='%PDF-'||req.file.originalname.length>255))fail('Dokumen pendukung PDF tidak valid.');
 if(typeof title!=='string'||!title.trim()||title.trim().length>500||typeof reason!=='string'||!reason.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(start_date||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end_date||'')||start_date>end_date||start_date<p.start_date||end_date>p.end_date||!Array.isArray(raw)||!raw.length)fail('Lengkapi kebutuhan, alasan, tanggal dalam periode, dan rincian item.');
 assertDisbursementSchedule(db,{period_id:p.id,start_date,end_date,funding_source:'substitusi'},'Termin Tunggal');
 const {items:detail,total}=normalizeSubstitutionRab(raw,ledger(db,uid,p.id).available);
 const u=db.prepare('SELECT * FROM units WHERE id=?').get(uid);if(!u.bsi_account)fail('Lengkapi rekening unit terlebih dahulu.');
 const id=db.prepare("INSERT INTO submissions(code,period_id,unit_id,user_id,title,pic,category,source,funding_source,start_date,end_date,background,total_amount,status,workflow_stage,locked,completeness) VALUES (?,?,?,?,?,?, 'Internal','Substitusi','substitusi',?,?,?,?,'disetujui','approved',1,100)").run(code('SUB'),p.id,uid,req.user.id,title.trim(),pic.trim(),start_date,end_date,reason.trim(),total).lastInsertRowid;
 for(const i of detail) db.prepare('INSERT INTO submission_items(submission_id,name,spec,spend_category,qty,unit,price,subtotal) VALUES (?,?,?,?,?,?,?,?)').run(id,i.name,i.spec,i.spend_category,i.qty,i.unit,i.price,i.subtotal);
 if(req.file){
  const filename=`substitution-${randomUUID()}.pdf`,dir=path.join(env.uploadDir,'documents');
  fs.mkdirSync(dir,{recursive:true});
  writtenPath=path.join(dir,filename);
  fs.writeFileSync(writtenPath,req.file.buffer,{flag:'wx'});
  db.prepare('INSERT INTO submission_documents(submission_id,doc_type,file_name,file_path,file_size,mime_type) VALUES (?,?,?,?,?,?)').run(id,'Dokumen Pendukung Substitusi',req.file.originalname,`/uploads/documents/${filename}`,req.file.size,'application/pdf');
 }
 const d=code('PC-SUB');db.prepare("INSERT INTO disbursements(code,submission_id,unit_id,requested_by,termin,amount,bank_name,bank_account,status,status_label,funding_source) VALUES (?,?,?,?,'Termin Tunggal',?,?,?,'menunggu_bkpu','Menunggu Persetujuan BKPU','substitusi')").run(d,id,uid,req.user.id,total,u.bsi_bank_name,u.bsi_account);
 audit(req,'Substitusi','request',d);notify(B,'Persetujuan pencairan substitusi',`${d}: ${title}`);return {code:d};});
 } catch(error){if(writtenPath){try{fs.unlinkSync(writtenPath);}catch{}}throw error;}
 res.status(201).json(result);
});
router.post('/substitusi/:id/decision',requireAuth,requireRole(B),(req,res)=>{
 financeTransaction(db=>{let r=db.prepare("SELECT * FROM disbursements WHERE id=? AND funding_source='substitusi'").get(req.params.id);if(!r)fail('Permintaan tidak ditemukan.',404);lock(db,r.unit_id);r=db.prepare('SELECT * FROM disbursements WHERE id=? FOR UPDATE').get(r.id);if(r.status!=='menunggu_bkpu')fail('Permintaan telah diproses.');const {decision,note='',yayasan_category}=req.body||{};if(typeof note!=='string'||!['approve','reject','revisi'].includes(decision)||['reject','revisi'].includes(decision)&&!note.trim())fail(decision==='reject'?'Pilih keputusan dan isi alasan penolakan.':'Pilih keputusan dan isi catatan revisi.');
 const s=sub(db,r.submission_id);const p=db.prepare('SELECT * FROM budget_periods WHERE id=?').get(s.period_id);if(decision==='approve'&&!activePeriod(p))fail('Periode telah berakhir.');
 if(decision==='revisi'){
  db.prepare("UPDATE disbursements SET status='revisi',status_label='Perlu Revisi',bkpu_note=?,bkpu_by=?,bkpu_at=NOW() WHERE id=?").run(note,req.user.id,r.id);
  notify(U,'Substitusi perlu revisi (BKPU)',r.code,r.requested_by,r.unit_id);
  audit(req,'Substitusi','revisi',r.code);return;
 }
 if(decision==='approve'){
  const cat=yayasan_category||s.category;
  if(!CATEGORIES.includes(cat))fail('Kategori Yayasan tidak valid (Akademik / Non Akademik / Internal).');
  db.prepare("UPDATE disbursements SET status='menunggu_yayasan',status_label='Menunggu ACC Yayasan',yayasan_category=?,bkpu_note=?,bkpu_by=?,bkpu_at=NOW() WHERE id=?").run(cat,note,req.user.id,r.id);
  const body=`Permohonan pencairan substitusi **${r.code}** senilai **Rp ${Number(r.amount).toLocaleString('id-ID')}** telah diverifikasi BKPU dan menunggu ACC Yayasan bidang ${cat}.`;
  const targets=db.prepare("SELECT id FROM users WHERE role='yayasan' AND yayasan_category=? AND status='aktif'").all(cat);
  for(const t of targets)createNotification({userId:t.id,category:'keuangan',tag:'ANTREAN ACC',tagTone:'navy',refCode:`Ref: ${r.code}`,title:`Menunggu ACC Yayasan (${cat}): ${s.title}`,body,accent:'navy',icon:'wallet'});
  if(!targets.length)createNotification({roleTarget:ROLES.YAYASAN,category:'keuangan',tag:'ANTREAN ACC',tagTone:'navy',refCode:`Ref: ${r.code}`,title:`Menunggu ACC Yayasan (${cat}): ${s.title}`,body,accent:'navy',icon:'wallet'});
 }else{
  db.prepare("UPDATE disbursements SET status='ditolak',status_label='Ditolak BKPU',bkpu_note=?,bkpu_by=?,bkpu_at=NOW() WHERE id=?").run(note,req.user.id,r.id);
  notify(U,'Substitusi ditolak BKPU',r.code,r.requested_by,r.unit_id);
 }
 audit(req,'Substitusi',decision,r.code);});res.json({message:'Keputusan tersimpan.'});
});
const READ_ROLES=[U,B,ROLES.REKTOR,ROLES.WAKIL_REKTOR_2,ROLES.YAYASAN,ROLES.BENDAHARA_KAMPUS,ROLES.ADMINISTRATOR];
router.get('/activities',requireAuth,requireRole(...READ_ROLES),(req,res)=>{
 const db=getDb(),uid=req.user.role===U?unit(req):null,ycat=req.user.role===ROLES.YAYASAN?(req.user.yayasan_category||'__none__'):null;
 const rows=db.prepare("SELECT s.*,u.name unit_name,bp.label period_label FROM submissions s LEFT JOIN units u ON u.id=s.unit_id LEFT JOIN budget_periods bp ON bp.id=s.period_id WHERE (? IS NULL OR s.unit_id=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM disbursements dy WHERE dy.submission_id=s.id AND dy.yayasan_category=?)) AND EXISTS(SELECT 1 FROM disbursements d WHERE d.submission_id=s.id AND d.status='cair') ORDER BY s.id DESC").all(uid,uid,ycat,ycat);
 res.json({rows:rows.map(s=>{const dbb=ycat?db.prepare("SELECT * FROM disbursements WHERE submission_id=? AND yayasan_category=?").all(s.id,ycat):null;return {...s,paid:ycat?dbb.filter(d=>d.status==='cair').reduce((a,d)=>a+Number(d.amount||0),0):paid(db,s.id),lpj:latest(db,s.id)||null,completed:!!s.end_date&&s.end_date<=today()};})});
});
router.get('/activities/:id',requireAuth,requireRole(...READ_ROLES),(req,res)=>{
 const db=getDb(),s=sub(db,req.params.id);authorize(req,s);
 const ycat=req.user.role===ROLES.YAYASAN?(req.user.yayasan_category||'__none__'):null;
 const allDisb=db.prepare('SELECT * FROM disbursements WHERE submission_id=? ORDER BY id').all(s.id);
 const visibleDisb=ycat?allDisb.filter(d=>d.yayasan_category===ycat):allDisb;
 if(ycat&&!visibleDisb.length)fail('Akses ditolak.',403);
 const total=ycat?visibleDisb.filter(d=>d.status==='cair').reduce((a,d)=>a+Number(d.amount||0),0):paid(db,s.id);
 if(total<=0)fail('Dana belum cair.');
 const pendingN=ycat?visibleDisb.filter(d=>!['cair','ditolak'].includes(d.status)).length:outstanding(db,s.id);
 const l=latest(db,s.id);const realized=l?db.prepare('SELECT * FROM lpj_item_realizations WHERE lpj_id=?').all(l.id):[];const documents=l?db.prepare('SELECT * FROM lpj_documents WHERE lpj_id=? ORDER BY id').all(l.id):[];
 res.json({activity:s,lpj_window:lpjWindow(db.prepare('SELECT * FROM budget_periods WHERE id=?').get(s.period_id)),paid:total,items:items(db,s.id).map(i=>({...i,realization:realized.find(x=>x.item_id===i.id)?.amount??null})),lpj:l||null,documents,pending:pendingN,completed:!!s.end_date&&s.end_date<=today(),disbursements:visibleDisb});
});
router.post('/activities/:id/lpj',requireAuth,requireRole(U),(req,res,next)=>{const db=getDb(),s=sub(db,req.params.id);authorize(req,s);assertLpjSchedule(db.prepare('SELECT * FROM budget_periods WHERE id=?').get(s.period_id));next();},uploadLpjEvidence.array('files',20),(req,res)=>{
 const result=financeTransaction(db=>{const s=sub(db,req.params.id);authorize(req,s);assertLpjSchedule(db.prepare('SELECT * FROM budget_periods WHERE id=?').get(s.period_id));lock(db,s.unit_id);const total=paid(db,s.id);if(total<=0)fail('Dana belum cair.');let l=latest(db,s.id);if(l&&!['draft','revisi'].includes(l.status))fail('LPJ sedang diperiksa atau sudah disahkan.');
 const isDraft=req.body.draft==='true'||req.body.draft===true;
 let values;try{values=JSON.parse(req.body.realizations||'[]');}catch{fail('Format realisasi tidak valid.');}const calc=calculateRealizations(items(db,s.id),values,total);const final=req.body.final==='true';
 const confirmedCompleted=req.body.confirmedCompleted==='true';
 const scheduledCompleted=!!s.end_date&&s.end_date<=today();
 if(final&&outstanding(db,s.id))fail('LPJ final tidak dapat dikirim karena masih terdapat pencairan tertunda.');
 if(final&&!scheduledCompleted&&!confirmedCompleted)fail('Konfirmasi bahwa kegiatan telah selesai dilaksanakan terlebih dahulu.');
 if(!final&&(s.funding_source==='substitusi'||total>=s.total_amount))fail('LPJ sementara hanya untuk pencairan bertahap yang belum penuh.');
 if(!l){const id=db.prepare("INSERT INTO lpjs(code,submission_id,unit_id,user_id,title,status) VALUES (?,?,?,?,?,'draft')").run(code('LPJ'),s.id,s.unit_id,req.user.id,s.title).lastInsertRowid;l=db.prepare('SELECT * FROM lpjs WHERE id=?').get(id);}
 const files=req.files||[];if(!isDraft&&!l.itemized&&!files.length)fail('Unggah bukti baru untuk LPJ yang belum dirinci.');for(const f of files)db.prepare("INSERT INTO lpj_documents(lpj_id,checklist_item,file_name,file_path,file_size) VALUES (?,'Bukti realisasi',?,?,?)").run(l.id,f.originalname,`/uploads/lpj/${f.filename}`,f.size);
 const docCount=db.prepare('SELECT COUNT(*) n FROM lpj_documents WHERE lpj_id=?').get(l.id).n;if(!isDraft&&docCount<=l.evidence_floor)fail('Unggah bukti untuk tahap pencairan ini (foto/PDF).');
 db.prepare('DELETE FROM lpj_item_realizations WHERE lpj_id=?').run(l.id);for(const [id,amount] of calc.byId) db.prepare('INSERT INTO lpj_item_realizations(lpj_id,item_id,amount) VALUES (?,?,?)').run(l.id,id,amount);
 if(isDraft){db.prepare("UPDATE lpjs SET dana_dicairkan=?,realisasi_belanja=?,silpa_amount=?,is_final=?,itemized=1,status='draft',progress=50,docs_summary=?,doc_note='',updated_at=NOW() WHERE id=?").run(total,calc.total,calc.remainder,final?1:0,`${docCount} bukti`,l.id);audit(req,'LPJ','draft',l.code);return {code:l.code,draft:true};}
 db.prepare("UPDATE lpjs SET dana_dicairkan=?,realisasi_belanja=?,silpa_amount=?,is_final=?,itemized=1,status='verifikasi',progress=100,docs_summary=?,doc_note='',submitted_at=NOW(),updated_at=NOW() WHERE id=?").run(total,calc.total,calc.remainder,final?1:0,`${docCount} bukti`,l.id);
 audit(req,'LPJ','submit',l.code);notify(B,'LPJ menunggu pemeriksaan',l.code);return {code:l.code};});res.status(201).json(result);
});
router.post('/activities/:id/verify',requireAuth,requireRole(B),(req,res)=>{
 financeTransaction(db=>{const s=sub(db,req.params.id);authorize(req,s);lock(db,s.unit_id);const l=latest(db,s.id);if(!l||l.status!=='verifikasi')fail('LPJ belum siap diverifikasi.');const {decision,note=''}=req.body||{};if(decision==='approve'&&!l.itemized)fail('LPJ lama harus dikembalikan untuk realisasi per item.');if(typeof note!=='string'||note.length>255||!['approve','revisi'].includes(decision)||decision==='revisi'&&!note.trim())fail('Catatan revisi wajib diisi.');
 if(decision==='revisi'){db.prepare("UPDATE lpjs SET status='revisi',doc_note=?,doc_warn=1 WHERE id=?").run(note,l.id);}else if(!l.is_final){db.prepare("UPDATE lpjs SET status='draft',doc_note='LPJ tahap awal diterima; lanjutkan pencairan atau LPJ final.',verified_at=NOW() WHERE id=?").run(l.id);}else{
 const total=paid(db,s.id);if(total!==l.dana_dicairkan||outstanding(db,s.id))fail('Dana cair berubah. Periksa kembali LPJ.');const calc=calculateRealizations(items(db,s.id),db.prepare('SELECT item_id,amount FROM lpj_item_realizations WHERE lpj_id=?').all(l.id),total);
 db.prepare("UPDATE lpjs SET status='disetujui',silpa_amount=?,bap_number=?,doc_note=?,doc_warn=0,verified_at=NOW() WHERE id=?").run(calc.remainder,`BAP-${l.code}`,note||'Disahkan BKPU',l.id);
 const p=db.prepare('SELECT * FROM budget_periods WHERE id=?').get(s.period_id);if(calc.remainder>0&&p)db.prepare('INSERT INTO substitution_credits(lpj_id,unit_id,period_id,amount) VALUES (?,?,?,?)').run(l.id,s.unit_id,p.id,calc.remainder);
 }
 audit(req,'LPJ',decision,l.code);notify(U,`Keputusan LPJ: ${decision}`,l.code,l.user_id,l.unit_id);});res.json({message:'LPJ berhasil diproses.'});
});
export default router;
