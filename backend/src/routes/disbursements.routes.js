import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { getDb, runTransaction } from '../database/db.js';
import { ROLES } from '../config/constants.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadEvidence } from '../utils/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';
import { activePeriod, fail, rupiah } from '../utils/financeRules.js';
const router=Router();
const U=ROLES.UNIT_PRODI;
const select=`SELECT d.*,s.code AS ref,s.title AS activity,s.total_amount AS approved,s.period_id,bp.label AS period_label,u.name AS unit_name FROM disbursements d JOIN submissions s ON s.id=d.submission_id LEFT JOIN units u ON u.id=d.unit_id LEFT JOIN budget_periods bp ON bp.id=s.period_id`;
const find=(db,id)=>db.prepare(`${select} WHERE d.code=? OR d.id=?`).get(String(id),Number(id)||-1);
const own=(req,r)=>{if(!r)fail('Transaksi tidak ditemukan.',404);if(req.user.role===U&&(!req.user.unit_id||r.unit_id!==req.user.unit_id))fail('Akses ditolak.',403);};
const lock=(db,id)=>db.prepare('SELECT id FROM units WHERE id=? FOR UPDATE').get(id);
router.get('/',requireAuth,(req,res)=>{
 const db=getDb(),{q='',status='',page='1',size='20',funding_source=''}=req.query;const uid=req.user.role===U?(req.user.unit_id||-1):null;
 const all=db.prepare(`${select} WHERE (? IS NULL OR d.unit_id=?) AND (?='' OR LOWER(CONCAT(d.code,' ',s.title,' ',s.code)) LIKE ?) AND (?='' OR d.status=?) AND (?='' OR d.funding_source=?) ORDER BY d.created_at DESC,d.id DESC`).all(uid,uid,q,`%${String(q).toLowerCase()}%`,status,status,funding_source,funding_source);
 const allUnit=db.prepare(`${select} WHERE (? IS NULL OR d.unit_id=?)`).all(uid,uid);const sum=(rows)=>rows.reduce((a,r)=>a+Number(r.amount),0);const approved=db.prepare("SELECT COALESCE(SUM(total_amount),0) amt,COUNT(*) programs FROM submissions WHERE status='disetujui' AND funding_source='pagu' AND (? IS NULL OR unit_id=?)").get(uid,uid);const pagu=allUnit.filter(r=>r.funding_source==='pagu');const cair=sum(pagu.filter(r=>r.status==='cair')),proses=sum(pagu.filter(r=>r.status==='proses'));const p=Math.max(1,Number(page)||1),s=Math.max(1,Number(size)||20);
 res.json({disbursements:all.slice((p-1)*s,p*s),total:all.length,summary:{disetujui:{amount:approved.amt,programs:approved.programs},dicairkan:{amount:cair,percent:approved.amt?Math.round(cair/approved.amt*100):0},proses:{amount:proses},siap:{amount:Math.max(0,approved.amt-cair-proses)}}});
});
router.get('/:idOrCode',requireAuth,(req,res)=>{const row=find(getDb(),req.params.idOrCode);own(req,row);res.json({disbursement:row});});
router.post('/',requireAuth,requireRole(U,ROLES.ADMINISTRATOR),(req,res)=>{
 const row=runTransaction(db=>{
 const {submission_code,submission_id,termin='Termin 1 - Uang Muka',amount,funding_source='pagu'}=req.body||{};
 if(funding_source!=='pagu')fail('Gunakan pengajuan pencairan substitusi.');
 const sub=db.prepare('SELECT s.*,u.bsi_account,u.bsi_bank_name FROM submissions s LEFT JOIN units u ON u.id=s.unit_id WHERE s.id=? OR s.code=?').get(Number(submission_id)||-1,submission_code||'');own(req,sub);lock(db,sub.unit_id);
 if(sub.status!=='disetujui'||sub.funding_source!=='pagu')fail('Hanya RAB pagu yang disetujui dapat dicairkan.');
 const p=db.prepare('SELECT * FROM budget_periods WHERE id=?').get(sub.period_id);if(!activePeriod(p))fail('Periode anggaran tidak aktif atau telah berakhir.');if(!sub.bsi_account)fail('Rekening unit belum lengkap.');
 const nominal=rupiah(amount);if(!nominal)fail('Nominal harus lebih dari nol.');
 const existing=db.prepare("SELECT * FROM disbursements WHERE submission_id=? AND status!='ditolak'").all(sub.id);const total=existing.reduce((a,r)=>a+Number(r.amount),0);
 if(existing.some(r=>r.status!=='cair'))fail('Masih ada pencairan yang diproses.');if(total+nominal>sub.total_amount)fail('Nominal melebihi sisa RAB.');
 const l=db.prepare("SELECT * FROM lpjs WHERE submission_id=? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(sub.id);
 if(l?.status==='disetujui'||(l?.is_final&&l.status==='verifikasi'))fail('LPJ final telah dikirim/disahkan.');
 const [t,note='']=String(termin).split(' - ');if(!['Termin 1','Termin 2','Termin Tunggal'].includes(t))fail('Termin tidak valid.');
 if(t==='Termin 2') {if(!existing.some(r=>r.termin==='Termin 1')||existing.some(r=>r.termin==='Termin 2')||!l?.itemized||!l.submitted_at||l.is_final||l.status==='revisi'||l.dana_dicairkan!==total)fail('Termin 2 mensyaratkan realisasi dan bukti Termin 1 telah dikirim.');if(total+nominal!==sub.total_amount)fail('Termin 2 harus melunasi sisa anggaran.');}
 else if(existing.length)fail('Gunakan Termin 2 untuk pencairan berikutnya.');
 if(t==='Termin Tunggal'&&nominal!==sub.total_amount)fail('Termin tunggal harus sebesar anggaran disetujui.');
 const allocation=db.prepare('SELECT amount FROM period_unit_allocations WHERE period_id=? AND unit_id=?').get(sub.period_id,sub.unit_id);const cap=allocation?.amount??db.prepare('SELECT pagu_allocated FROM units WHERE id=?').get(sub.unit_id).pagu_allocated;
 const unitUsed=db.prepare("SELECT COALESCE(SUM(d.amount),0) n FROM disbursements d JOIN submissions s ON s.id=d.submission_id WHERE s.period_id=? AND d.unit_id=? AND d.funding_source='pagu' AND d.status!='ditolak'").get(sub.period_id,sub.unit_id).n;
 if(unitUsed+nominal>cap)fail('Pagu alokasi unit tidak mencukupi.');
 const code=`PC-${new Date().getFullYear()}-${randomUUID().slice(0,12).toUpperCase()}`;const id=db.prepare("INSERT INTO disbursements(code,submission_id,unit_id,requested_by,termin,termin_note,amount,bank_name,bank_account,status,status_label,funding_source) VALUES (?,?,?,?,?,?,?,?,?,'proses','Menunggu ACC Bendahara','pagu')").run(code,sub.id,sub.unit_id,req.user.id,t,note,nominal,sub.bsi_bank_name,sub.bsi_account).lastInsertRowid;
 createNotification({roleTarget:ROLES.BENDAHARA_KAMPUS,category:'keuangan',tag:'ANTREAN ACC',title:`Menunggu ACC: ${sub.title}`,body:`${code} - Rp ${nominal.toLocaleString('id-ID')}`,accent:'navy',icon:'wallet'});logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'request',title:code,ipAddress:req.ip});return find(db,id);});res.status(201).json({disbursement:row});
});
router.post('/:idOrCode/process',requireAuth,requireRole(ROLES.BENDAHARA_KAMPUS,ROLES.ADMINISTRATOR),uploadEvidence.single('proof'),(req,res)=>{
 const row=runTransaction(db=>{let r=find(db,req.params.idOrCode);own(req,r);lock(db,r.unit_id);r=find(db,r.id);if(r.status!=='proses')fail('Transaksi belum disetujui BKPU atau sudah diproses.');if(r.funding_source==='substitusi'&&(req.user.role!==ROLES.BENDAHARA_KAMPUS||!r.bkpu_by))fail('Pencairan substitusi hanya oleh Bendahara setelah persetujuan BKPU.',403);
 const {decision='cair',sp2d_number,receipt_no,note=''}=req.body||{};if(!['cair','proses','ditolak'].includes(decision))fail('Keputusan tidak valid.');if(decision==='ditolak'&&!note.trim())fail('Alasan penolakan wajib diisi.');
 if(decision==='cair'&&!activePeriod(db.prepare('SELECT * FROM budget_periods WHERE id=?').get(r.period_id)))fail('Periode telah berakhir.');
 const l=db.prepare("SELECT * FROM lpjs WHERE submission_id=? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(r.submission_id);if(decision==='cair'&&(l?.status==='disetujui'||(l?.is_final&&l.status==='verifikasi')))fail('LPJ final telah dikirim/disahkan.');
 if(decision==='cair'&&r.termin==='Termin 2'&&(!l?.itemized||!l.submitted_at||l.status==='revisi'||l.is_final))fail('LPJ Termin 1 perlu dilengkapi kembali.');
 const statusLabel=decision==='cair'?'Telah Dicairkan':decision==='ditolak'?'Ditolak Bendahara':'Proses Kasir / SP2D Terbit';const sp=sp2d_number||(r.sp2d_number!=='Belum terbit'?r.sp2d_number:`${r.id}/SP2D-KU/ADZ/${new Date().getFullYear()}`);const receipt=receipt_no||(r.receipt_no!=='Kuitansi menunggu nomor'?r.receipt_no:`Kuitansi No. ${r.id}`);
 db.prepare("UPDATE disbursements SET status=?,status_label=?,status_note=?,sp2d_number=?,receipt_no=?,transfer_proof_path=?,disbursed_at=CASE WHEN ?='cair' THEN NOW() ELSE disbursed_at END WHERE id=?").run(decision,statusLabel,note,sp,receipt,req.file?`/uploads/lpj/${req.file.filename}`:r.transfer_proof_path,decision,r.id);
 if(decision==='cair'){db.prepare("UPDATE submissions SET phase='lpj' WHERE id=?").run(r.submission_id);if(l){const count=db.prepare('SELECT COUNT(*) n FROM lpj_documents WHERE lpj_id=?').get(l.id).n;db.prepare("UPDATE lpjs SET status='draft',is_final=0,evidence_floor=?,doc_note='Dana tahap berikutnya cair. Lengkapi realisasi kumulatif dan bukti baru.' WHERE id=?").run(count,l.id);}}
 createNotification({userId:r.requested_by,roleTarget:U,category:'keuangan',tag:'PENCAIRAN',title:statusLabel,body:`${r.code}: ${note}`,accent:'navy',icon:'wallet'});logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:decision,title:r.code,ipAddress:req.ip});return find(db,r.id);});res.json({message:'Status pencairan diperbarui.',disbursement:row});
});
export default router;
