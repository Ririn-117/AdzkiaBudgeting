import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { getDb, runTransaction } from '../database/db.js';
import { DISBURSEMENT_STATUS, ROLES } from '../config/constants.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadEvidence } from '../utils/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';
import { activePeriod, fail, rupiah } from '../utils/financeRules.js';
const router=Router();
const U=ROLES.UNIT_PRODI;
const financeTransaction = fn => runTransaction(fn, {readCommitted:true});
const seesSubstitution = role => [U,ROLES.BKPU,ROLES.BENDAHARA_KAMPUS,ROLES.ADMINISTRATOR].includes(role);
const select=`SELECT d.*,s.code AS ref,s.title AS activity,s.total_amount AS approved,s.period_id,bp.label AS period_label,u.name AS unit_name FROM disbursements d JOIN submissions s ON s.id=d.submission_id LEFT JOIN units u ON u.id=d.unit_id LEFT JOIN budget_periods bp ON bp.id=s.period_id`;
const find=(db,id)=>db.prepare(`${select} WHERE d.code=? OR d.id=?`).get(String(id),Number(id)||-1);
const own=(req,r)=>{if(!r || (r.funding_source==='substitusi'&&!seesSubstitution(req.user.role)))fail('Transaksi tidak ditemukan.',404);if(req.user.role===U&&(!req.user.unit_id||r.unit_id!==req.user.unit_id))fail('Akses ditolak.',403);};
const lock=(db,id)=>db.prepare('SELECT id FROM units WHERE id=? FOR UPDATE').get(id);
router.get('/',requireAuth,(req,res)=>{
 const db=getDb(),{q='',status='',page='1',size='20',funding_source=''}=req.query;const uid=req.user.role===U?(req.user.unit_id||-1):null;
 const visibility=seesSubstitution(req.user.role)?'1=1':"d.funding_source='pagu'";
 const all=db.prepare(`${select} WHERE ${visibility} AND (? IS NULL OR d.unit_id=?) AND (?='' OR LOWER(CONCAT(d.code,' ',s.title,' ',s.code)) LIKE ?) AND (?='' OR d.status=?) AND (?='' OR d.funding_source=?) ORDER BY d.created_at DESC,d.id DESC`).all(uid,uid,q,`%${String(q).toLowerCase()}%`,status,status,funding_source,funding_source);
 const allUnit=all;const sum=(rows)=>rows.reduce((a,r)=>a+Number(r.amount),0);const approved=db.prepare("SELECT COALESCE(SUM(total_amount),0) amt,COUNT(*) programs FROM submissions WHERE status='disetujui' AND funding_source='pagu' AND (? IS NULL OR unit_id=?)").get(uid,uid);const pagu=allUnit.filter(r=>r.funding_source==='pagu');const cair=sum(pagu.filter(r=>r.status==='cair')),proses=sum(pagu.filter(r=>r.status==='proses'));const p=Math.max(1,Number(page)||1),s=Math.max(1,Number(size)||20);
 res.json({disbursements:all.slice((p-1)*s,p*s),total:all.length,summary:{disetujui:{amount:approved.amt,programs:approved.programs},dicairkan:{amount:cair,percent:approved.amt?Math.round(cair/approved.amt*100):0},proses:{amount:proses},siap:{amount:Math.max(0,approved.amt-cair-proses)}}});
});
router.get('/:idOrCode',requireAuth,(req,res)=>{const row=find(getDb(),req.params.idOrCode);own(req,row);res.json({disbursement:row});});

const findDisbursement = id => find(getDb(),id);
// POST /api/disbursements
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

  // New LPJ rule: actual itemized evidence for Termin 1, not a document percentage.
  const lpj = db.prepare("SELECT * FROM lpjs WHERE submission_id = ? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(sub.id);
  if (lpj?.itemized && (lpj.status === 'disetujui' || (lpj.is_final && lpj.status === 'verifikasi'))) {
    return res.status(400).json({ message: 'LPJ final telah dikirim/disahkan.' });
  }
  if (String(termin).toLowerCase().includes('termin 2')) {
    const first = db.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM disbursements WHERE submission_id=? AND termin='Termin 1' AND status='cair'").get(sub.id).total;
    if (!first || !lpj?.itemized || !lpj.submitted_at || lpj.is_final || lpj.status==='revisi' || Number(lpj.dana_dicairkan)!==Number(first)) {
      return res.status(400).json({message:'Pencairan Termin 2 mensyaratkan realisasi dan bukti Termin 1 sudah dikirim.'});
    }
  }

  const [terminPart, terminNotePart = ''] = String(termin).split(' - ');
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM disbursements').get().cnt;
  const code = `PC-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

  const info = db.prepare(`
    INSERT INTO disbursements (
      code, submission_id, unit_id, requested_by, termin, termin_note, amount,
      bank_name, bank_account, status, status_label, status_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'proses', 'Menunggu Verifikasi Kasir', 'Diajukan hari ini')
  `).run(
    code, sub.id, sub.unit_id, req.user.id,
    terminPart.trim(), terminNotePart.trim(), nominal,
    sub.bsi_bank_name || 'BSI Virtual Account Operasional',
    sub.bsi_account || '8871092831'
  );

  createNotification({
    roleTarget: ROLES.YAYASAN,
    category: 'keuangan',
    tag: 'PENCAIRAN BARU',
    tagTone: 'navy',
    refCode: `Ref: ${code}`,
    title: `Permohonan Pencairan ${terminPart}: ${sub.title}`,
    body: `Diajukan pencairan senilai **Rp ${nominal.toLocaleString('id-ID')}** untuk **${sub.code}**.`,
    accent: 'navy',
    icon: 'wallet',
  });

  createNotification({
    roleTarget: ROLES.BENDAHARA_KAMPUS,
    category: 'keuangan',
    tag: 'ANTREAN ACC',
    tagTone: 'navy',
    refCode: `Ref: ${code}`,
    title: `Menunggu ACC Bendahara: ${sub.title}`,
    body: `Permohonan pencairan ${terminPart} senilai **Rp ${nominal.toLocaleString('id-ID')}** (${sub.code}) menunggu ACC Bendahara Kampus.`,
    accent: 'navy',
    icon: 'wallet',
  });

  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: 'request', title: `Pengajuan pencairan ${code}`, detail: `Rp ${nominal.toLocaleString('id-ID')}`, ipAddress: req.ip });
  res.status(201).json({ disbursement: findDisbursement(info.lastInsertRowid) });
});


function processSubstitution(req,res) {
 const row=financeTransaction(db=>{let r=find(db,req.params.idOrCode);own(req,r);lock(db,r.unit_id);r=find(db,r.id);if(r.status!=='proses')fail('Transaksi belum disetujui BKPU atau sudah diproses.');if(r.funding_source!=='substitusi'||req.user.role!==ROLES.BENDAHARA_KAMPUS||!r.bkpu_by)fail('Pencairan substitusi hanya oleh Bendahara setelah persetujuan BKPU.',403);
 const {decision='cair',sp2d_number,receipt_no,note=''}=req.body||{};if(!['cair','proses','ditolak'].includes(decision))fail('Keputusan tidak valid.');if(decision==='ditolak'&&!note.trim())fail('Alasan penolakan wajib diisi.');
 if(decision==='cair'&&!activePeriod(db.prepare('SELECT * FROM budget_periods WHERE id=?').get(r.period_id)))fail('Periode telah berakhir.');
 const l=db.prepare("SELECT * FROM lpjs WHERE submission_id=? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(r.submission_id);if(decision==='cair'&&(l?.status==='disetujui'||(l?.is_final&&l.status==='verifikasi')))fail('LPJ final telah dikirim/disahkan.');
 if(decision==='cair'&&r.termin==='Termin 2'&&(!l?.itemized||!l.submitted_at||l.status==='revisi'||l.is_final))fail('LPJ Termin 1 perlu dilengkapi kembali.');
 const statusLabel=decision==='cair'?'Telah Dicairkan':decision==='ditolak'?'Ditolak Bendahara':'Proses Kasir / SP2D Terbit';const sp=sp2d_number||(r.sp2d_number!=='Belum terbit'?r.sp2d_number:`${r.id}/SP2D-KU/ADZ/${new Date().getFullYear()}`);const receipt=receipt_no||(r.receipt_no!=='Kuitansi menunggu nomor'?r.receipt_no:`Kuitansi No. ${r.id}`);
 db.prepare("UPDATE disbursements SET status=?,status_label=?,status_note=?,sp2d_number=?,receipt_no=?,transfer_proof_path=?,disbursed_at=CASE WHEN ?='cair' THEN NOW() ELSE disbursed_at END WHERE id=?").run(decision,statusLabel,note,sp,receipt,req.file?`/uploads/lpj/${req.file.filename}`:r.transfer_proof_path,decision,r.id);
 if(decision==='cair'){db.prepare("UPDATE submissions SET phase='lpj' WHERE id=?").run(r.submission_id);if(l){const count=db.prepare('SELECT COUNT(*) n FROM lpj_documents WHERE lpj_id=?').get(l.id).n;db.prepare("UPDATE lpjs SET status='draft',is_final=0,evidence_floor=?,doc_note='Dana tahap berikutnya cair. Lengkapi realisasi kumulatif dan bukti baru.' WHERE id=?").run(count,l.id);}}
 createNotification({userId:r.requested_by,roleTarget:U,category:'keuangan',tag:'PENCAIRAN',title:statusLabel,body:`${r.code}: ${note}`,accent:'navy',icon:'wallet'});logAudit({userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Pencairan',action:decision,title:r.code,ipAddress:req.ip});return find(db,r.id);});res.json({message:'Status pencairan diperbarui.',disbursement:row});
}
// POST /api/disbursements/:idOrCode/process (Yayasan / Bendahara Kampus / BKPU / WR2 issues SP2D & ACC / disburses)
router.post('/:idOrCode/process', requireAuth, requireRole(ROLES.YAYASAN, ROLES.BENDAHARA_KAMPUS, ROLES.BKPU, ROLES.WAKIL_REKTOR_2, ROLES.ADMINISTRATOR), uploadEvidence.single('proof'), (req, res) => {
  let row = find(getDb(), req.params.idOrCode);
  if (row?.funding_source === 'substitusi') {
    if (req.user.role !== ROLES.BENDAHARA_KAMPUS) return res.status(403).json({message:'Substitusi hanya dapat dicairkan Bendahara setelah persetujuan BKPU.'});
    return processSubstitution(req,res);
  }
  if (!row && req.body?.title && ![ROLES.BENDAHARA_KAMPUS,ROLES.BKPU].includes(req.user.role) && !String(req.params.idOrCode).startsWith('PC-SUB-')) {
    const db = getDb();
    const firstSub = db.prepare("SELECT id, unit_id, user_id FROM submissions WHERE funding_source = 'pagu' ORDER BY id ASC LIMIT 1").get();
    if (firstSub) {
      db.prepare(`
        INSERT INTO disbursements (code, submission_id, unit_id, requested_by, termin, amount, status, status_label)
        VALUES (?, ?, ?, ?, 'Termin 1', ?, 'proses', 'Menunggu Verifikasi Kasir')
      `).run(String(req.params.idOrCode), firstSub.id, firstSub.unit_id, firstSub.user_id, Number(req.body.amount || 0));
      row = findDisbursement(req.params.idOrCode);
    }
  }
  if (!row) return res.status(404).json({ message: 'Transaksi pencairan tidak ditemukan.' });

  const { decision = 'cair', sp2d_number, receipt_no, note } = req.body || {};
  if (![DISBURSEMENT_STATUS.CAIR, DISBURSEMENT_STATUS.PROSES, DISBURSEMENT_STATUS.DITOLAK].includes(decision)) {
    return res.status(400).json({ message: 'Status pencairan harus cair, proses, atau ditolak.' });
  }

  const db = getDb();
  const lpj = db.prepare("SELECT * FROM lpjs WHERE submission_id=? ORDER BY (status='disetujui') DESC,id DESC LIMIT 1").get(row.submission_id);
  if (lpj?.itemized && (lpj.status==='disetujui' || (lpj.is_final && lpj.status==='verifikasi'))) return res.status(400).json({message:'LPJ final telah dikirim/disahkan.'});
  if (decision==='cair' && row.termin==='Termin 2' && (!lpj?.itemized || !lpj.submitted_at || lpj.status==='revisi' || lpj.is_final)) return res.status(400).json({message:'Lengkapi LPJ Termin 1 terlebih dahulu.'});
  const generatedSp2d = sp2d_number || (row.sp2d_number !== 'Belum terbit' ? row.sp2d_number : `${String(row.id).padStart(4, '0')}/SP2D-KU/ADZ/${new Date().getFullYear()}`);
  const generatedReceipt = receipt_no || (row.receipt_no !== 'Kuitansi menunggu nomor' ? row.receipt_no : `Kuitansi No. ${String(row.id + 100).padStart(3, '0')}`);
  const proofPath = req.file ? `/uploads/lpj/${req.file.filename}` : row.transfer_proof_path;

  const statusLabel = decision === 'cair' ? 'Telah Dicairkan' : decision === 'proses' ? 'Proses Kasir / SP2D Terbit' : 'Ditolak';
  const statusNote = note || (decision === 'cair' ? `Realisasi Kas: ${new Date().toLocaleDateString('id-ID')}` : 'Menunggu kliring');

  db.prepare(`
    UPDATE disbursements
    SET status = ?, status_label = ?, status_note = ?, sp2d_number = ?, receipt_no = ?,
        transfer_proof_path = ?, disbursed_at = CASE WHEN ? = 'cair' THEN datetime('now') ELSE disbursed_at END
    WHERE id = ?
  `).run(decision, statusLabel, statusNote, generatedSp2d, generatedReceipt, proofPath, decision, row.id);

  if (decision === 'cair') {
    if (row.status !== 'cair' && lpj?.itemized && row.termin === 'Termin 2') {
      const count = db.prepare('SELECT COUNT(*) n FROM lpj_documents WHERE lpj_id=?').get(lpj.id).n;
      db.prepare("UPDATE lpjs SET status='draft',is_final=0,evidence_floor=?,doc_note='Dana tahap berikutnya cair. Lengkapi realisasi kumulatif dan bukti baru.' WHERE id=?").run(count,lpj.id);
    }
    db.prepare("UPDATE submissions SET phase = 'lpj' WHERE id = ?").run(row.submission_id);
    createNotification({
      userId: row.requested_by,
      roleTarget: ROLES.UNIT_PRODI,
      category: 'keuangan',
      tag: 'PENCAIRAN KASIR',
      tagTone: 'navy',
      refCode: `SP2D: ${generatedSp2d}`,
      title: `Pencairan Dana ${row.termin} Berhasil Ditransfer`,
      body: `Dana sebesar **Rp ${Number(row.amount).toLocaleString('id-ID')}** untuk **${row.activity}** telah masuk ke ${row.bank_name} (${row.bank_account}).`,
      accent: 'slate',
      icon: 'wallet',
    });
  }

  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Pencairan', action: decision, title: `Pencairan ${row.code}: ${statusLabel}`, detail: generatedSp2d, ipAddress: req.ip, tone: 'green' });
  res.json({ message: `Status pencairan diperbarui menjadi ${statusLabel}.`, disbursement: findDisbursement(row.id) });
});


export default router;
