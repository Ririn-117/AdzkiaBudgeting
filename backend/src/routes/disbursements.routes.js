import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { getDb, runTransaction } from '../database/db.js';
import { DISBURSEMENT_STATUS, ROLES } from '../config/constants.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadEvidence } from '../utils/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';
import { activePeriod, fail, rupiah, CATEGORIES } from '../utils/financeRules.js';
import { assertDisbursementSchedule } from '../utils/schedule.js';
const router=Router();
const U=ROLES.UNIT_PRODI;
const financeTransaction = fn => runTransaction(fn, {readCommitted:true});
const seesSubstitution = role => [U,ROLES.BKPU,ROLES.BENDAHARA_KAMPUS,ROLES.ADMINISTRATOR].includes(role);
const select=`SELECT d.*,s.code AS ref,s.title AS activity,s.total_amount AS approved,s.pic AS activity_pic,s.sk_number AS submission_sk,s.period_id,s.category AS submission_category,bp.label AS period_label,u.name AS unit_name,u.parent_faculty,COALESCE((SELECT SUM(paid.amount) FROM disbursements paid WHERE paid.submission_id=s.id AND paid.status='cair'),0) AS paid_amount FROM disbursements d JOIN submissions s ON s.id=d.submission_id LEFT JOIN units u ON u.id=d.unit_id LEFT JOIN budget_periods bp ON bp.id=s.period_id`;
const find=(db,id)=>db.prepare(`${select} WHERE d.code=? OR d.id=?`).get(String(id),Number(id)||-1);
const own=(req,r)=>{
  if(!r || (r.funding_source==='substitusi'&&!seesSubstitution(req.user.role)&&req.user.role!==ROLES.YAYASAN))fail('Transaksi tidak ditemukan.',404);
  if(req.user.role===U&&(!req.user.unit_id||r.unit_id!==req.user.unit_id))fail('Akses ditolak.',403);
  if(req.user.role===ROLES.YAYASAN&&!(r.yayasan_category&&r.yayasan_category===req.user.yayasan_category))fail('Akses ditolak.',403);
};
const lock=(db,id)=>db.prepare('SELECT id FROM units WHERE id=? FOR UPDATE').get(id);
router.get('/',requireAuth,(req,res)=>{
 const db=getDb(),{q='',status='',page='1',size='20',funding_source=''}=req.query;const uid=req.user.role===U?(req.user.unit_id||-1):null;
 const isYayasan=req.user.role===ROLES.YAYASAN;
 const visibility=isYayasan?"d.yayasan_category=? AND d.funding_source IN ('pagu','substitusi')":(seesSubstitution(req.user.role)?'1=1':"d.funding_source='pagu'");
 const params=[...(isYayasan?[req.user.yayasan_category||'']:[]),uid,uid,q,`%${String(q).toLowerCase()}%`,status,status,funding_source,funding_source];
 const all=db.prepare(`${select} WHERE ${visibility} AND (? IS NULL OR d.unit_id=?) AND (?='' OR LOWER(CONCAT(d.code,' ',s.title,' ',s.code)) LIKE ?) AND (?='' OR d.status=?) AND (?='' OR d.funding_source=?) ORDER BY d.created_at DESC,d.id DESC`).all(...params);
 const allUnit=all;const sum=(rows)=>rows.reduce((a,r)=>a+Number(r.amount),0);const approved=db.prepare("SELECT COALESCE(SUM(total_amount),0) amt,COUNT(*) programs FROM submissions WHERE status='disetujui' AND funding_source='pagu' AND (? IS NULL OR unit_id=?)").get(uid,uid);const pagu=allUnit.filter(r=>r.funding_source==='pagu');const cair=sum(pagu.filter(r=>r.status==='cair')),proses=sum(pagu.filter(r=>!['cair','ditolak'].includes(r.status)));const p=Math.max(1,Number(page)||1),s=Math.max(1,Number(size)||20);
 res.json({disbursements:all.slice((p-1)*s,p*s),total:all.length,summary:{disetujui:{amount:approved.amt,programs:approved.programs},dicairkan:{amount:cair,percent:approved.amt?Math.round(cair/approved.amt*100):0},proses:{amount:proses},siap:{amount:Math.max(0,approved.amt-cair-proses)}}});
});
router.get('/:idOrCode',requireAuth,(req,res)=>{
 const db=getDb(),row=find(db,req.params.idOrCode);
 if(row&&req.user.role===ROLES.YAYASAN&&row.funding_source==='substitusi'&&!(row.yayasan_category&&row.yayasan_category===req.user.yayasan_category))fail('Transaksi tidak ditemukan.',404);
 own(req,row);
 if(row.funding_source!=='substitusi')return res.json({disbursement:row});
 const activity=db.prepare('SELECT pic,background,start_date,end_date FROM submissions WHERE id=?').get(row.submission_id);
 const items=db.prepare('SELECT * FROM submission_items WHERE submission_id=? ORDER BY id').all(row.submission_id);
 const documents=db.prepare('SELECT * FROM submission_documents WHERE submission_id=? ORDER BY id').all(row.submission_id);
 res.json({disbursement:row,activity,items,documents});
});

const findDisbursement = id => find(getDb(),id);
router.post('/', requireAuth, requireRole(ROLES.UNIT_PRODI, ROLES.ADMINISTRATOR), (req, res) => {
  const { submission_code, submission_id, termin = 'Termin 1 - Uang Muka', amount, funding_source = 'pagu' } = req.body || {};
  if (funding_source !== 'pagu') return res.status(400).json({message:'Gunakan pengajuan pencairan substitusi.'});
  const db = getDb();

  const sub = db.prepare(`
    SELECT s.*, u.bsi_account, u.bsi_bank_name
    FROM submissions s
    LEFT JOIN units u ON u.id = s.unit_id
    WHERE s.id = ? OR s.code = ?
  `).get(Number(submission_id) || -1, submission_code || '');

  if (!sub || sub.funding_source !== 'pagu') return res.status(404).json({ message: 'Kegiatan tidak ditemukan.' });
  if (req.user.role === U && (!req.user.unit_id || sub.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});
  if (sub.status !== 'disetujui') {
    return res.status(400).json({ message: 'Hanya kegiatan yang sudah disetujui yang dapat diajukan pencairan.' });
  }
  const [terminPart, terminNotePart = ''] = String(termin).split(' - ');
  if (!['Termin 1', 'Termin 2', 'Termin Tunggal'].includes(terminPart.trim())) fail('Jenis termin pencairan tidak valid.');
  assertDisbursementSchedule(db, sub, terminPart.trim());

  const nominal = Number(amount);
  if (!(nominal > 0)) return res.status(400).json({ message: 'Nominal pencairan harus lebih dari 0.' });

  const existingSum = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM disbursements
    WHERE submission_id = ? AND status != 'ditolak'
  `).get(sub.id).total;

  if (existingSum + nominal > sub.total_amount) {
    return res.status(400).json({
      message: `Nominal melebihi sisa pagu kegiatan yang disetujui (Sisa: Rp ${(sub.total_amount - existingSum).toLocaleString('id-ID')}).`,
    });
  }

  const lpj = db.prepare("SELECT * FROM lpjs WHERE submission_id = ? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(sub.id);
  if (lpj?.itemized && (lpj.status === 'disetujui' || (lpj.is_final && lpj.status === 'verifikasi'))) {
    return res.status(400).json({ message: 'LPJ final telah dikirim/disahkan.' });
  }
  if (terminPart.trim() === 'Termin 2') {
    const first = db.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM disbursements WHERE submission_id=? AND termin='Termin 1' AND status='cair'").get(sub.id).total;
    if (!first || !lpj?.itemized || !lpj.submitted_at || lpj.is_final || lpj.status==='revisi' || Number(lpj.dana_dicairkan)!==Number(first)) {
      return res.status(400).json({message:'Pencairan Termin 2 mensyaratkan realisasi dan bukti Termin 1 sudah dikirim.'});
    }
  }

  const count = db.prepare('SELECT COUNT(*) AS cnt FROM disbursements').get().cnt;
  const code = `PC-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

  const info = db.prepare(`
    INSERT INTO disbursements (
      code, submission_id, unit_id, requested_by, termin, termin_note, amount,
      bank_name, bank_account, status, status_label, status_note, funding_source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'menunggu_bkpu', 'Menunggu Verifikasi BKPU', 'Diajukan unit — menunggu pemeriksaan BKPU', 'pagu')
  `).run(
    code, sub.id, sub.unit_id, req.user.id,
    terminPart.trim(), terminNotePart.trim(), nominal,
    sub.bsi_bank_name || 'BSI Virtual Account Operasional',
    sub.bsi_account || '8871092831'
  );

  createNotification({
    roleTarget: ROLES.BKPU,
    category: 'keuangan',
    tag: 'VERIFIKASI PENCAIRAN',
    tagTone: 'navy',
    refCode: `Ref: ${code}`,
    title: `Permohonan Pencairan Menunggu Verifikasi BKPU: ${sub.title}`,
    body: `Diajukan pencairan senilai **Rp ${nominal.toLocaleString('id-ID')}** untuk **${sub.code}** (kategori ${sub.category || '-'}). Periksa dan teruskan ke Yayasan sesuai kategori.`,
    accent: 'navy',
    icon: 'wallet',
  });

  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'request', title: `Pengajuan pencairan ${code}`, detail: `Rp ${nominal.toLocaleString('id-ID')}`, ipAddress: req.ip });
  res.status(201).json({ disbursement: findDisbursement(info.lastInsertRowid) });
});


router.post('/:idOrCode/verify', requireAuth, requireRole(ROLES.BKPU, ROLES.ADMINISTRATOR), (req, res) => {
  const result = financeTransaction((db) => {
    let r = find(db, req.params.idOrCode);
    own(req, r);
    db.prepare('SELECT id FROM disbursements WHERE id = ? FOR UPDATE').get(r.id);
    r = find(db, r.id);
    if (r.funding_source !== 'pagu') fail('Hanya pencairan pagu yang diverifikasi BKPU.', 400);
    if (r.status !== DISBURSEMENT_STATUS.MENUNGGU_BKPU) fail('Pengajuan tidak dalam tahap verifikasi BKPU.', 400);

    const { decision, note = '', yayasan_category } = req.body || {};
    if (!['approve', 'reject', 'revisi'].includes(decision)) fail('Keputusan tidak valid.');
    if (['reject', 'revisi'].includes(decision) && !String(note).trim()) fail(decision === 'reject' ? 'Alasan penolakan wajib diisi.' : 'Catatan revisi wajib diisi.');
    const cat = yayasan_category || r.submission_category;
    if (decision === 'approve' && !CATEGORIES.includes(cat)) fail('Kategori Yayasan tidak valid (Akademik / Non Akademik / Internal).');

    if (decision === 'approve') {
      db.prepare(`
        UPDATE disbursements
        SET status = 'menunggu_yayasan', status_label = 'Menunggu ACC Yayasan', status_note = ?,
            yayasan_category = ?, bkpu_note = ?, bkpu_by = ?, bkpu_at = NOW()
        WHERE id = ?
      `).run(String(note).trim() || 'Disetujui BKPU', cat, String(note).trim(), req.user.id, r.id);

      const body = `Permohonan pencairan **${r.termin}** senilai **Rp ${Number(r.amount).toLocaleString('id-ID')}** (${r.ref}) telah diverifikasi BKPU dan menunggu ACC Yayasan bidang ${cat}.`;
      const targets = db.prepare("SELECT id FROM users WHERE role = 'yayasan' AND yayasan_category = ? AND status = 'aktif'").all(cat);
      for (const t of targets) {
        createNotification({ userId: t.id, category: 'keuangan', tag: 'ANTREAN ACC', tagTone: 'navy', refCode: `Ref: ${r.code}`, title: `Menunggu ACC Yayasan (${cat}): ${r.activity}`, body, accent: 'navy', icon: 'wallet' });
      }
      if (!targets.length) {
        createNotification({ roleTarget: ROLES.YAYASAN, category: 'keuangan', tag: 'ANTREAN ACC', tagTone: 'navy', refCode: `Ref: ${r.code}`, title: `Menunggu ACC Yayasan (${cat}): ${r.activity}`, body, accent: 'navy', icon: 'wallet' });
      }
      logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'verify-approve', title: `Verifikasi BKPU ${r.code} → Yayasan ${cat}`, ipAddress: req.ip, tone: 'green' });
    } else if (decision === 'revisi') {
      db.prepare(`
        UPDATE disbursements
        SET status = 'revisi', status_label = 'Perlu Revisi', status_note = ?,
            bkpu_note = ?, bkpu_by = ?, bkpu_at = NOW()
        WHERE id = ?
      `).run(String(note).trim(), String(note).trim(), req.user.id, r.id);
      createNotification({
        userId: r.requested_by,
        roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id,
        category: 'keuangan',
        tag: 'PERLU TINDAKAN',
        title: `Pencairan ${r.termin} Perlu Revisi (BKPU)`,
        body: `${r.code}: ${String(note).trim()}`,
        accent: 'navy',
        icon: 'wallet',
      });
      logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'verify-revisi', title: `Revisi BKPU ${r.code}`, ipAddress: req.ip });
    } else {
      db.prepare(`
        UPDATE disbursements
        SET status = 'ditolak', status_label = 'Ditolak BKPU', status_note = ?,
            bkpu_note = ?, bkpu_by = ?, bkpu_at = NOW()
        WHERE id = ?
      `).run(String(note).trim(), String(note).trim(), req.user.id, r.id);
      createNotification({
        userId: r.requested_by,
        roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id,
        category: 'keuangan',
        tag: 'PENCAIRAN',
        title: `Pencairan ${r.termin} Ditolak BKPU`,
        body: `${r.code}: ${String(note).trim()}`,
        accent: 'navy',
        icon: 'wallet',
      });
      logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'verify-reject', title: `Verifikasi BKPU ${r.code}: Ditolak`, ipAddress: req.ip });
    }
    return find(db, r.id);
  });
  res.json({ message: 'Keputusan verifikasi BKPU tersimpan.', disbursement: result });
});

// Rantai substitusi: Unit → BKPU (menentukan kategori Yayasan) → Yayasan
// kategori ACC → Bendahara Kampus ACC akhir → cair. Status 'proses' diperlakukan
// sebagai alias 'menunggu_bendahara' untuk data lama yang sudah lolos BKPU.
function processSubstitution(req,res) {
 const row=financeTransaction(db=>{
  let r=find(db,req.params.idOrCode);own(req,r);lock(db,r.unit_id);r=find(db,r.id);
  if(r.funding_source!=='substitusi')fail('Bukan transaksi substitusi.',404);
  let {decision='cair',sp2d_number,receipt_no,note=''}=req.body||{};
  if(decision==='tunda')decision='klarifikasi';
  if(!['cair','ditolak','revisi','klarifikasi'].includes(decision))fail('Keputusan tidak valid.');
  if(['ditolak','revisi','klarifikasi'].includes(decision)&&!note.trim())fail(decision==='ditolak'?'Alasan penolakan wajib diisi.':decision==='klarifikasi'?'Catatan klarifikasi wajib diisi.':'Catatan revisi wajib diisi.');

  // Tahap 1: ACC Yayasan sesuai kategori
  if(r.status==='menunggu_yayasan'){
   const allowed=(req.user.role===ROLES.YAYASAN&&r.yayasan_category&&r.yayasan_category===req.user.yayasan_category)||req.user.role===ROLES.ADMINISTRATOR;
   if(!allowed)fail(`Hanya akun Yayasan kategori ${r.yayasan_category||'-'} yang dapat memproses pengajuan ini.`,403);
   if(decision==='revisi'){
    db.prepare("UPDATE disbursements SET status='revisi',status_label='Perlu Revisi',status_note=?,yayasan_by=?,yayasan_at=NOW() WHERE id=?").run(note.trim(),req.user.id,r.id);
    createNotification({userId:r.requested_by,roleTarget:U,unitId:r.unit_id,category:'keuangan',tag:'PERLU TINDAKAN',title:`Pencairan substitusi ${r.termin} Perlu Revisi (Yayasan)`,body:`${r.code}: ${note.trim()}`,accent:'navy',icon:'wallet'});
    logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'yayasan-revisi',title:`Revisi Yayasan substitusi ${r.code}`,ipAddress:req.ip});
    return find(db,r.id);
   }
   if(decision==='klarifikasi'){
    db.prepare("UPDATE disbursements SET status_note=?,klarifikasi_note=?,klarifikasi_by=?,klarifikasi_at=NOW() WHERE id=?").run(note.trim(),note.trim(),req.user.id,r.id);
    const kbody=`Pencairan substitusi **${r.termin}** senilai **Rp ${Number(r.amount).toLocaleString('id-ID')}** (${r.ref}) memerlukan klarifikasi dari Yayasan (${r.yayasan_category}): ${note.trim()}`;
    createNotification({userId:r.requested_by,roleTarget:U,unitId:r.unit_id,category:'keuangan',tag:'KLARIFIKASI YAYASAN',tagTone:'amber',refCode:`Ref: ${r.code}`,title:`Klarifikasi Yayasan: ${r.activity}`,body:kbody,accent:'navy',icon:'wallet'});
    createNotification({roleTarget:ROLES.BKPU,category:'keuangan',tag:'KLARIFIKASI YAYASAN',tagTone:'amber',refCode:`Ref: ${r.code}`,title:`Klarifikasi Yayasan: ${r.activity}`,body:kbody,accent:'navy',icon:'wallet'});
    logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'yayasan-klarifikasi',title:`Klarifikasi Yayasan substitusi ${r.code}`,ipAddress:req.ip});
    return find(db,r.id);
   }
   if(decision==='cair'){
    db.prepare("UPDATE disbursements SET status='menunggu_bendahara',status_label='ACC Yayasan — Menunggu ACC Bendahara',yayasan_by=?,yayasan_at=NOW() WHERE id=?").run(req.user.id,r.id);
    createNotification({roleTarget:ROLES.BENDAHARA_KAMPUS,category:'keuangan',tag:'MENUNGGU ACC AKHIR',tagTone:'navy',refCode:`Ref: ${r.code}`,title:`Menunggu ACC Akhir Bendahara: ${r.activity}`,body:`Pencairan substitusi **${r.termin}** senilai **Rp ${Number(r.amount).toLocaleString('id-ID')}** (${r.ref}) telah di-ACC Yayasan (${r.yayasan_category}) dan menunggu ACC akhir Bendahara Kampus.`,accent:'navy',icon:'wallet'});
    logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'yayasan-acc',title:`ACC Yayasan substitusi ${r.code} (${r.yayasan_category})`,ipAddress:req.ip,tone:'green'});
   }else{
    db.prepare("UPDATE disbursements SET status='ditolak',status_label='Ditolak Yayasan',yayasan_by=?,yayasan_at=NOW() WHERE id=?").run(req.user.id,r.id);
    createNotification({userId:r.requested_by,roleTarget:U,unitId:r.unit_id,category:'keuangan',tag:'PENCAIRAN',title:`Pencairan substitusi ${r.termin} Ditolak Yayasan`,body:`${r.code}: ${note.trim()}`,accent:'navy',icon:'wallet'});
    logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'yayasan-reject',title:`Penolakan Yayasan substitusi ${r.code}`,ipAddress:req.ip});
   }
   return find(db,r.id);
  }

  // Tahap 2: ACC akhir Bendahara Kampus
  if(r.status!=='menunggu_bendahara'&&r.status!=='proses')fail('Transaksi tidak dalam tahap yang dapat diproses.',400);
  if(![ROLES.BENDAHARA_KAMPUS,ROLES.ADMINISTRATOR].includes(req.user.role))fail('Hanya Bendahara Kampus yang dapat memberi ACC akhir.',403);
  if(!r.bkpu_by)fail('Persetujuan BKPU belum ada.',403);

  if(decision==='ditolak'){
   db.prepare("UPDATE disbursements SET status='ditolak',status_label='Ditolak Bendahara',status_note=? WHERE id=?").run(note.trim(),r.id);
   createNotification({userId:r.requested_by,roleTarget:U,unitId:r.unit_id,category:'keuangan',tag:'PENCAIRAN',title:`Pencairan substitusi ${r.termin} Ditolak Bendahara`,body:`${r.code}: ${note.trim()}`,accent:'navy',icon:'wallet'});
   logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'bendahara-reject',title:`Penolakan Bendahara ${r.code}`,ipAddress:req.ip});
   return find(db,r.id);
  }
  if(decision==='revisi'){
   db.prepare("UPDATE disbursements SET status='revisi',status_label='Perlu Revisi',status_note=? WHERE id=?").run(note.trim(),r.id);
   createNotification({userId:r.requested_by,roleTarget:U,unitId:r.unit_id,category:'keuangan',tag:'PERLU TINDAKAN',title:`Pencairan substitusi ${r.termin} Perlu Revisi (Bendahara)`,body:`${r.code}: ${note.trim()}`,accent:'navy',icon:'wallet'});
   logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'bendahara-revisi',title:`Revisi Bendahara substitusi ${r.code}`,ipAddress:req.ip});
   return find(db,r.id);
  }

  if(!activePeriod(db.prepare('SELECT * FROM budget_periods WHERE id=?').get(r.period_id)))fail('Periode telah berakhir.');
  const l=db.prepare("SELECT * FROM lpjs WHERE submission_id=? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(r.submission_id);
  if(l?.status==='disetujui'||(l?.is_final&&l.status==='verifikasi'))fail('LPJ final telah dikirim/disahkan.');
  if(r.termin==='Termin 2'&&(!l?.itemized||!l.submitted_at||l.status==='revisi'||l.is_final))fail('LPJ Termin 1 perlu dilengkapi kembali.');
  const statusLabel='Telah Dicairkan (ACC Cair)';const sp=sp2d_number||(r.sp2d_number!=='Belum terbit'?r.sp2d_number:`${r.id}/SP2D-KU/ADZ/${new Date().getFullYear()}`);const receipt=receipt_no||(r.receipt_no!=='Kuitansi menunggu nomor'?r.receipt_no:`Kuitansi No. ${r.id}`);
  db.prepare("UPDATE disbursements SET status='cair',status_label=?,status_note=?,sp2d_number=?,receipt_no=?,transfer_proof_path=?,disbursed_at=NOW() WHERE id=?").run(statusLabel,note,sp,receipt,req.file?`/uploads/lpj/${req.file.filename}`:r.transfer_proof_path,r.id);
  if(l){const count=db.prepare('SELECT COUNT(*) n FROM lpj_documents WHERE lpj_id=?').get(l.id).n;db.prepare("UPDATE lpjs SET status='draft',is_final=0,evidence_floor=?,doc_note='Dana tahap berikutnya cair. Lengkapi realisasi kumulatif dan bukti baru.' WHERE id=?").run(count,l.id);}
  db.prepare("UPDATE submissions SET phase='lpj' WHERE id=?").run(r.submission_id);
  createNotification({userId:r.requested_by,roleTarget:U,unitId:r.unit_id,category:'keuangan',tag:'PENCAIRAN',title:statusLabel,body:`${r.code}: ${note}`,accent:'navy',icon:'wallet'});
  logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:'cair',title:r.code,ipAddress:req.ip,tone:'green'});
  return find(db,r.id);
 });res.json({message:'Status pencairan diperbarui.',disbursement:row});
}
router.post('/:idOrCode/process', requireAuth, requireRole(ROLES.YAYASAN, ROLES.BENDAHARA_KAMPUS, ROLES.ADMINISTRATOR), uploadEvidence.single('proof'), (req, res) => {
  const peek = find(getDb(), req.params.idOrCode);
  if (peek?.funding_source === 'substitusi') {
    return processSubstitution(req,res);
  }
  if (!peek) return res.status(404).json({ message: 'Transaksi pencairan tidak ditemukan.' });

  let { decision = 'cair', sp2d_number, receipt_no, note = '' } = req.body || {};
  if (decision === 'tunda') decision = 'klarifikasi';
  if (![DISBURSEMENT_STATUS.CAIR, DISBURSEMENT_STATUS.DITOLAK, 'revisi', 'klarifikasi'].includes(decision)) {
    return res.status(400).json({ message: 'Keputusan tidak valid untuk tahap ini.' });
  }
  if (['ditolak', 'revisi', 'klarifikasi'].includes(decision) && !String(note).trim()) {
    return res.status(400).json({ message: decision === 'ditolak' ? 'Alasan penolakan wajib diisi.' : decision === 'klarifikasi' ? 'Catatan klarifikasi wajib diisi.' : 'Catatan revisi wajib diisi.' });
  }

  const row = financeTransaction((db) => {
    db.prepare('SELECT id FROM disbursements WHERE id = ? FOR UPDATE').get(peek.id);
    const r = find(db, peek.id);
    own(req, r);
    if (r.funding_source !== 'pagu') fail('Transaksi tidak ditemukan.', 404);

    if (r.status === DISBURSEMENT_STATUS.MENUNGGU_YAYASAN) {
      const allowed = (req.user.role === ROLES.YAYASAN && r.yayasan_category && r.yayasan_category === req.user.yayasan_category)
        || req.user.role === ROLES.ADMINISTRATOR;
      if (!allowed) fail(`Hanya akun Yayasan kategori ${r.yayasan_category || '-'} yang dapat memproses pengajuan ini.`, 403);

      if (decision === DISBURSEMENT_STATUS.CAIR) {
        db.prepare(`
          UPDATE disbursements
          SET status = 'menunggu_bendahara', status_label = 'ACC Yayasan — Menunggu ACC Bendahara',
              status_note = ?, yayasan_by = ?, yayasan_at = NOW()
          WHERE id = ?
        `).run(String(note).trim() || 'Di-ACC Yayasan', req.user.id, r.id);
        createNotification({
          roleTarget: ROLES.BENDAHARA_KAMPUS,
          category: 'keuangan',
          tag: 'MENUNGGU ACC AKHIR',
          tagTone: 'navy',
          refCode: `Ref: ${r.code}`,
          title: `Menunggu ACC Akhir Bendahara: ${r.activity}`,
          body: `Pencairan **${r.termin}** senilai **Rp ${Number(r.amount).toLocaleString('id-ID')}** (${r.ref}) telah di-ACC Yayasan (${r.yayasan_category}) dan menunggu ACC akhir Bendahara Kampus.`,
          accent: 'navy',
          icon: 'wallet',
        });
        logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'yayasan-acc', title: `ACC Yayasan ${r.code} (${r.yayasan_category})`, ipAddress: req.ip, tone: 'green' });
      } else if (decision === 'revisi') {
        db.prepare(`
          UPDATE disbursements
          SET status = 'revisi', status_label = 'Perlu Revisi', status_note = ?,
              yayasan_by = ?, yayasan_at = NOW()
          WHERE id = ?
        `).run(String(note).trim(), req.user.id, r.id);
        createNotification({
          userId: r.requested_by,
          roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id,
          category: 'keuangan',
          tag: 'PERLU TINDAKAN',
          title: `Pencairan ${r.termin} Perlu Revisi (Yayasan)`,
          body: `${r.code}: ${String(note).trim()}`,
          accent: 'navy',
          icon: 'wallet',
        });
        logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'yayasan-revisi', title: `Revisi Yayasan ${r.code}`, ipAddress: req.ip });
      } else if (decision === 'klarifikasi') {
        // Tunda/Klarifikasi: status TETAP menunggu_yayasan — tidak ada
        // penerusan ke Bendahara. Catatan disimpan untuk ditindaklanjuti
        // Unit dan BKPU; Yayasan dapat tetap ACC setelah klarifikasi.
        db.prepare(`
          UPDATE disbursements
          SET status_note = ?, klarifikasi_note = ?, klarifikasi_by = ?, klarifikasi_at = NOW()
          WHERE id = ?
        `).run(String(note).trim(), String(note).trim(), req.user.id, r.id);
        const kbody = `Pencairan **${r.termin}** senilai **Rp ${Number(r.amount).toLocaleString('id-ID')}** (${r.ref}) memerlukan klarifikasi dari Yayasan (${r.yayasan_category}): ${String(note).trim()}`;
        createNotification({ userId: r.requested_by, roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id, category: 'keuangan', tag: 'KLARIFIKASI YAYASAN', tagTone: 'amber', refCode: `Ref: ${r.code}`, title: `Klarifikasi Yayasan: ${r.activity}`, body: kbody, accent: 'navy', icon: 'wallet' });
        createNotification({ roleTarget: ROLES.BKPU, category: 'keuangan', tag: 'KLARIFIKASI YAYASAN', tagTone: 'amber', refCode: `Ref: ${r.code}`, title: `Klarifikasi Yayasan: ${r.activity}`, body: kbody, accent: 'navy', icon: 'wallet' });
        logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'yayasan-klarifikasi', title: `Klarifikasi Yayasan ${r.code}`, ipAddress: req.ip });
      } else {
        db.prepare(`
          UPDATE disbursements
          SET status = 'ditolak', status_label = 'Ditolak Yayasan', status_note = ?,
              yayasan_by = ?, yayasan_at = NOW()
          WHERE id = ?
        `).run(String(note).trim(), req.user.id, r.id);
        createNotification({
          userId: r.requested_by,
          roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id,
          category: 'keuangan',
          tag: 'PENCAIRAN',
          title: `Pencairan ${r.termin} Ditolak Yayasan`,
          body: `${r.code}: ${String(note).trim()}`,
          accent: 'navy',
          icon: 'wallet',
        });
        logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'yayasan-reject', title: `Penolakan Yayasan ${r.code}`, ipAddress: req.ip });
      }
      return find(db, r.id);
    }

    if (r.status === DISBURSEMENT_STATUS.MENUNGGU_BENDAHARA) {
      if (![ROLES.BENDAHARA_KAMPUS, ROLES.ADMINISTRATOR].includes(req.user.role)) {
        fail('Hanya Bendahara Kampus yang dapat memberi ACC akhir pencairan.', 403);
      }

      if (decision === DISBURSEMENT_STATUS.DITOLAK) {
        db.prepare(`
          UPDATE disbursements
          SET bendahara_actor=?, status = 'ditolak', status_label = 'Ditolak Bendahara', status_note = ?
          WHERE id = ?
        `).run(req.user.id, String(note).trim(), r.id);
        createNotification({
          userId: r.requested_by,
          roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id,
          category: 'keuangan',
          tag: 'PENCAIRAN',
          title: `Pencairan ${r.termin} Ditolak Bendahara`,
          body: `${r.code}: ${String(note).trim()}`,
          accent: 'navy',
          icon: 'wallet',
        });
        logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'bendahara-reject', title: `Penolakan Bendahara ${r.code}`, ipAddress: req.ip });
        return find(db, r.id);
      }

      if (decision === 'revisi') {
        db.prepare(`
          UPDATE disbursements
          SET status = 'revisi', status_label = 'Perlu Revisi', status_note = ?
          WHERE id = ?
        `).run(String(note).trim(), r.id);
        createNotification({
          userId: r.requested_by,
          roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id,
          category: 'keuangan',
          tag: 'PERLU TINDAKAN',
          title: `Pencairan ${r.termin} Perlu Revisi (Bendahara)`,
          body: `${r.code}: ${String(note).trim()}`,
          accent: 'navy',
          icon: 'wallet',
        });
        logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'bendahara-revisi', title: `Revisi Bendahara ${r.code}`, ipAddress: req.ip });
        return find(db, r.id);
      }

      const lpj = db.prepare("SELECT * FROM lpjs WHERE submission_id=? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(r.submission_id);
      if (lpj?.itemized && (lpj.status==='disetujui' || (lpj.is_final && lpj.status==='verifikasi'))) fail('LPJ final telah dikirim/disahkan.');
      if (r.termin==='Termin 2' && (!lpj?.itemized || !lpj.submitted_at || lpj.status==='revisi' || lpj.is_final)) fail('Lengkapi LPJ Termin 1 terlebih dahulu.');
      const generatedSp2d = sp2d_number || (r.sp2d_number !== 'Belum terbit' ? r.sp2d_number : `${String(r.id).padStart(4, '0')}/SP2D-KU/ADZ/${new Date().getFullYear()}`);
      const generatedReceipt = receipt_no || (r.receipt_no !== 'Kuitansi menunggu nomor' ? r.receipt_no : `Kuitansi No. ${String(r.id + 100).padStart(3, '0')}`);
      const proofPath = req.file ? `/uploads/lpj/${req.file.filename}` : r.transfer_proof_path;

      db.prepare(`
        UPDATE disbursements
        SET bendahara_actor=?, status = 'cair', status_label = 'Telah Dicairkan (ACC Cair)', status_note = ?,
            sp2d_number = ?, receipt_no = ?, transfer_proof_path = ?, disbursed_at = datetime('now')
        WHERE id = ?
      `).run(req.user.id, String(note).trim() || `Realisasi Kas: ${new Date().toLocaleDateString('id-ID')}`, generatedSp2d, generatedReceipt, proofPath, r.id);

      if (lpj?.itemized && r.termin === 'Termin 2') {
        const count = db.prepare('SELECT COUNT(*) n FROM lpj_documents WHERE lpj_id=?').get(lpj.id).n;
        db.prepare("UPDATE lpjs SET status='draft',is_final=0,evidence_floor=?,doc_note='Dana tahap berikutnya cair. Lengkapi realisasi kumulatif dan bukti baru.' WHERE id=?").run(count,lpj.id);
      }
      db.prepare("UPDATE submissions SET phase = 'lpj' WHERE id = ?").run(r.submission_id);
      createNotification({
        userId: r.requested_by,
        roleTarget: ROLES.UNIT_PRODI,
        unitId: r.unit_id,
        category: 'keuangan',
        tag: 'PENCAIRAN KASIR',
        tagTone: 'navy',
        refCode: `SP2D: ${generatedSp2d}`,
        title: `Pencairan Dana ${r.termin} Berhasil Ditransfer`,
        body: `Dana sebesar **Rp ${Number(r.amount).toLocaleString('id-ID')}** untuk **${r.activity}** telah masuk ke ${r.bank_name} (${r.bank_account}).`,
        accent: 'slate',
        icon: 'wallet',
      });
      logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'cair', title: `Pencairan ${r.code}: ACC Akhir Bendahara`, detail: generatedSp2d, ipAddress: req.ip, tone: 'green' });
      return find(db, r.id);
    }

    fail(`Transaksi tidak dalam tahap yang dapat diproses (status: ${r.status}).`, 400);
  });

  res.json({ message: 'Status pencairan diperbarui.', disbursement: row });
});
// POST /api/disbursements/:idOrCode/resubmit — Unit mengirim ulang permohonan
// yang berstatus 'revisi' kembali ke antrean verifikasi BKPU.
router.post('/:idOrCode/resubmit', requireAuth, requireRole(ROLES.UNIT_PRODI), (req, res) => {
  const result = financeTransaction((db) => {
    let r = find(db, req.params.idOrCode);
    own(req, r);
    db.prepare('SELECT id FROM disbursements WHERE id = ? FOR UPDATE').get(r.id);
    r = find(db, r.id);
    if (r.status !== 'revisi') fail('Hanya permohonan berstatus revisi yang dapat dikirim ulang.', 400);
    assertDisbursementSchedule(db, db.prepare('SELECT * FROM submissions WHERE id=?').get(r.submission_id), r.termin);

    db.prepare(`
      UPDATE disbursements
      SET status = 'menunggu_bkpu', status_label = 'Dikirim Ulang — Menunggu Verifikasi BKPU',
          status_note = ?, yayasan_category = NULL, yayasan_by = NULL, yayasan_at = NULL
      WHERE id = ?
    `).run(String(req.body?.note || '').trim() || 'Dikirim ulang oleh unit setelah revisi.', r.id);

    createNotification({
      roleTarget: ROLES.BKPU,
      category: 'keuangan',
      tag: 'VERIFIKASI PENCAIRAN',
      tagTone: 'navy',
      refCode: `Ref: ${r.code}`,
      title: `Permohonan Pencairan Dikirim Ulang: ${r.activity}`,
      body: `Unit mengirim ulang **${r.termin}** senilai **Rp ${Number(r.amount).toLocaleString('id-ID')}** (${r.ref}) untuk diverifikasi ulang.`,
      accent: 'navy',
      icon: 'wallet',
    });
    logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'resubmit', title: `Resubmit ${r.code}`, ipAddress: req.ip });
    return find(db, r.id);
  });
  res.json({ message: 'Permohonan pencairan dikirim ulang ke BKPU.', disbursement: result });
});


export default router;
