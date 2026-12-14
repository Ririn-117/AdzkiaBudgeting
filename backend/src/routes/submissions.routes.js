import { REVIEW_CHECKS, validateDecision, assertReviewVersion, assertReviewBudget, reviewBudget, reviewError } from '../utils/submissionReview.js';
import { CATEGORIES } from '../utils/financeRules.js';
import { assertPaguCeiling, lockUnit } from '../utils/pagu.js';
import { selectedIndicators, validateIndicators, replaceIndicators } from '../utils/submissionIndicators.js';
import { disbursementWindow, assertSubmissionSchedule } from '../utils/schedule.js';
import { Router } from 'express';
import { getDb, runTransaction } from '../database/db.js';
import { ROLES, SUBMISSION_STATUS, WORKFLOW_STAGE, REQUIRED_DOCS } from '../config/constants.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadPdf } from '../utils/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';

const router = Router();

function findSubmission(idOrCode) {
  const db = getDb();
  return db.prepare(`
    SELECT s.*, u.name AS unit_name, u.code AS unit_code, u.parent_faculty, bp.label AS ta, bp.start_date AS period_start_date, bp.end_date AS period_end_date, bp.status AS period_status, (SELECT COALESCE(MAX(t.id),0) FROM submission_timelines t WHERE t.submission_id=s.id) AS review_version,
    (SELECT COUNT(*) FROM submission_documents d WHERE d.submission_id=s.id) AS document_count,
    (SELECT COUNT(*) FROM submission_items i WHERE i.submission_id=s.id) AS item_count,
    (SELECT COUNT(*) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='revisi') AS revision_count,
    (SELECT MAX(t.id) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='verify') AS bkpu_verified_id,
    (SELECT MAX(t.id) FROM submission_timelines t WHERE t.submission_id=s.id AND t.actor_role='wakil_rektor_2') AS wr2_history_id,
    (SELECT MAX(t.created_at) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='verify') AS wr2_received_at,
    (SELECT MAX(t.created_at) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='submit') AS bkpu_received_at,
    (SELECT t.actor_role FROM submission_timelines t WHERE t.submission_id=s.id ORDER BY t.id DESC LIMIT 1) AS last_actor_role,
    (SELECT t.note FROM submission_timelines t WHERE t.submission_id=s.id ORDER BY t.id DESC LIMIT 1) AS last_note
    FROM submissions s
    LEFT JOIN units u ON u.id = s.unit_id
    LEFT JOIN budget_periods bp ON bp.id = s.period_id
    WHERE s.code = ? OR s.id = ?
  `).get(idOrCode, Number(idOrCode) || -1);
}

function generateSubmissionCode(db, unitCode = 'UNIT', isDraft = false) {
  const prefix = unitCode && unitCode.includes('pgmi')
    ? 'PGMI'
    : (unitCode || 'UNIT').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'RKAT';
  const year = new Date().getFullYear();
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM submissions').get();
  let seq = Number(row?.maxId || 0) + 1;
  const fmt = (n) => `${prefix}-${year}-${isDraft ? 'D' : ''}${String(n).padStart(isDraft ? 2 : 3, '0')}`;
  let code = fmt(seq);
  while (db.prepare('SELECT 1 FROM submissions WHERE code = ?').get(code)) {
    seq += 1;
    code = fmt(seq);
  }
  return code;
}

router.get('/', requireAuth, (req, res) => {
  const { q = '', ta = '', status = '', category = '', unit_id = '', page = '1', size = '20' } = req.query;
  const db = getDb();

  let unitFilter = unit_id ? Number(unit_id) : null;
  if (req.user.role === ROLES.UNIT_PRODI) {
    unitFilter = req.user.unit_id || -1;
  }

  const allRows = db.prepare(`
    SELECT s.*, u.name AS unit_name, u.code AS unit_code, u.parent_faculty, bp.label AS ta, bp.start_date AS period_start_date, bp.end_date AS period_end_date, bp.status AS period_status, (SELECT COALESCE(MAX(t.id),0) FROM submission_timelines t WHERE t.submission_id=s.id) AS review_version,
    (SELECT COUNT(*) FROM submission_documents d WHERE d.submission_id=s.id) AS document_count,
    (SELECT COUNT(*) FROM submission_items i WHERE i.submission_id=s.id) AS item_count,
    (SELECT COUNT(*) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='revisi') AS revision_count,
    (SELECT MAX(t.id) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='verify') AS bkpu_verified_id,
    (SELECT MAX(t.id) FROM submission_timelines t WHERE t.submission_id=s.id AND t.actor_role='wakil_rektor_2') AS wr2_history_id,
    (SELECT MAX(t.created_at) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='verify') AS wr2_received_at,
    (SELECT MAX(t.created_at) FROM submission_timelines t WHERE t.submission_id=s.id AND t.action='submit') AS bkpu_received_at,
    (SELECT t.actor_role FROM submission_timelines t WHERE t.submission_id=s.id ORDER BY t.id DESC LIMIT 1) AS last_actor_role,
    (SELECT t.note FROM submission_timelines t WHERE t.submission_id=s.id ORDER BY t.id DESC LIMIT 1) AS last_note
    FROM submissions s
    LEFT JOIN units u ON u.id = s.unit_id
    LEFT JOIN budget_periods bp ON bp.id = s.period_id
    WHERE s.funding_source='pagu' AND (? IS NULL OR s.unit_id = ?)
      AND (? = '' OR LOWER(s.code || ' ' || s.title || ' ' || s.pic) LIKE ?)
      AND (? = '' OR bp.label = ?)
      AND (? = '' OR s.status = ?)
      AND (? = '' OR s.category = ?)
    ORDER BY s.created_at DESC, s.id DESC
  `).all(
    unitFilter, unitFilter,
    q, `%${String(q).toLowerCase()}%`,
    ta, ta,
    status, status,
    category, category
  );

  const p = Math.max(1, Number(page));
  const s = Math.max(1, Number(size));
  const paginated = allRows.slice((p - 1) * s, p * s).map(row=>{
    const period = {start_date:row.period_start_date,end_date:row.period_end_date,status:row.period_status};
    const windows = Object.fromEntries(['Termin 1','Termin 2','Termin Tunggal'].map(termin=>[termin,disbursementWindow(period,row,undefined,termin)]));
    return {...row,disbursement_window:windows['Termin 1'],disbursement_windows:windows};
  });

  res.json({
    submissions: paginated,
    total: allRows.length,
    page: p,
    size: s,
    pageCount: Math.max(1, Math.ceil(allRows.length / s)),
  });
});

router.get('/summary', requireAuth, (req, res) => {
  const db = getDb();
  const unitFilter = req.user.role === ROLES.UNIT_PRODI ? req.user.unit_id : null;
  const rows = db.prepare(`
    SELECT status, COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total
    FROM submissions
    WHERE funding_source='pagu' AND (? IS NULL OR unit_id = ?)
    GROUP BY status
  `).all(unitFilter, unitFilter);

  const byStatus = {};
  let grandTotal = 0;
  let totalCount = 0;
  for (const r of rows) {
    byStatus[r.status] = { count: r.count, total: r.total };
    grandTotal += r.total;
    totalCount += r.count;
  }
  res.json({ totalCount, grandTotal, byStatus });
});

router.get('/:idOrCode', requireAuth, (req, res) => {
  const sub = findSubmission(req.params.idOrCode);
  if (!sub || sub.funding_source === 'substitusi') return res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
  if (req.user.role === ROLES.UNIT_PRODI && (!req.user.unit_id || sub.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});

  const db = getDb();
  const items = db.prepare('SELECT * FROM submission_items WHERE submission_id = ? ORDER BY id ASC').all(sub.id);
  const documents = db.prepare('SELECT * FROM submission_documents WHERE submission_id = ? ORDER BY id ASC').all(sub.id);
  const timelines = db.prepare('SELECT t.*, u.name AS actor_name FROM submission_timelines t LEFT JOIN users u ON u.id=t.actor_id WHERE t.submission_id = ? ORDER BY t.id DESC').all(sub.id);

  const review = [ROLES.BKPU, ROLES.WAKIL_REKTOR_2, ROLES.ADMINISTRATOR].includes(req.user.role) ? {
    budget: reviewBudget(db,sub), checklist: REVIEW_CHECKS,
    account: db.prepare('SELECT bsi_account,bsi_bank_name FROM units WHERE id=?').get(sub.unit_id),
    program: sub.program_id ? db.prepare('SELECT p.name,p.code,st.name AS strategy_name,g.name AS goal_name FROM master_programs p JOIN master_strategies st ON st.id=p.strategy_id JOIN master_goals g ON g.id=st.goal_id WHERE p.id=?').get(sub.program_id) : null,
    tariffs: db.prepare('SELECT * FROM sbm_tariffs ORDER BY year DESC,component').all(),
  } : undefined;
  res.json({ submission: sub, items, documents, timelines, indicators: selectedIndicators(db,sub.id), review });
});

router.post('/', requireAuth, requireRole(ROLES.UNIT_PRODI, ROLES.ADMINISTRATOR), (req, res) => {
  const { title, category, pic, source, start_date, end_date, background, items = [], submit: submitFlag = false, submitNow = false, period_id, program_id, indicator_id, indicator_ids } = req.body || {};
  const submit = Boolean(submitFlag || submitNow);
  if (!title || !CATEGORIES.includes(category) || !pic) {
    return res.status(400).json({ message: 'Nama kegiatan, kategori, dan penanggung jawab wajib diisi.' });
  }

  const db = getDb();
  const activePeriod = period_id
    ? db.prepare('SELECT * FROM budget_periods WHERE id = ?').get(period_id)
    : db.prepare("SELECT * FROM budget_periods WHERE status = 'aktif' ORDER BY id DESC LIMIT 1").get();

  const unitId = req.user.role===ROLES.UNIT_PRODI ? req.user.unit_id : (req.user.unit_id || req.body.unit_id || null);
  if (req.user.role===ROLES.UNIT_PRODI && !unitId) return res.status(400).json({message:'Akun belum terhubung dengan unit.'});
  const unitRow = unitId ? db.prepare('SELECT * FROM units WHERE id = ?').get(unitId) : null;

  const computedItems = (Array.isArray(items) ? items : []).map((it) => {
    const qty = Number(it.qty || 0);
    const price = Number(it.price || 0);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw Object.assign(new Error('Volume/kuantitas setiap item anggaran harus lebih dari 0.'), { status: 400 });
    }
    if (!Number.isFinite(price) || price < 0) {
      throw Object.assign(new Error(`Harga satuan item "${it.name || it.account_code || ''}" tidak boleh negatif.`), { status: 400 });
    }
    return {
      account_code: it.account_code || it.code || '',
      name: String(it.name || '').trim(),
      spec: String(it.spec || '').trim(),
      spend_category: it.spend_category || it.cat || 'Lain-lain',
      qty,
      unit: it.unit || 'Paket',
      price,
      subtotal: qty * price,
    };
  });
  const totalAmount = computedItems.reduce((acc, it) => acc + it.subtotal, 0);

  const programId = program_id ? Number(program_id) : null;
  const ids = validateIndicators(db, indicator_ids !== undefined ? indicator_ids : indicator_id ? [indicator_id] : [], programId);

  if (submit && computedItems.length === 0) {
    return res.status(400).json({ message: 'Tambahkan minimal satu item anggaran sebelum mengajukan.' });
  }
  if (submit && totalAmount <= 0) {
    return res.status(400).json({ message: 'Total pagu usulan tidak boleh 0 atau negatif.' });
  }
  if (submit) assertSubmissionSchedule(db, activePeriod?.id || null);

  const code = generateSubmissionCode(db, unitRow?.code, !submit);
  const status = submit ? SUBMISSION_STATUS.VERIFIKASI : SUBMISSION_STATUS.DRAFT;
  const stage = submit ? WORKFLOW_STAGE.BKPU_REVIEW : WORKFLOW_STAGE.DRAFT;
  const completeness = submit ? 100 : (computedItems.length > 0 ? 75 : 40);

  const created = runTransaction((tx) => {
    lockUnit(tx, unitId);
    assertPaguCeiling(tx, {
      unitId,
      periodId: activePeriod?.id || null,
      amount: totalAmount,
      label: submit ? 'Total usulan' : 'Total draft usulan',
    });
    const info = tx.prepare(`
      INSERT INTO submissions (
        code, period_id, unit_id, user_id, title, pic, category, source,
        start_date, end_date, background, total_amount, status, workflow_stage,
        locked, position_label, completeness, completeness_note, submitted_at,
        program_id, indicator_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code, activePeriod?.id || null, unitId, req.user.id,
      String(title).trim(), String(pic).trim(), category, source || `Pagu ${unitRow?.name || 'Unit'}`,
      start_date || '', end_date || '', background || '', totalAmount,
      status, stage, submit ? 1 : 0,
      submit ? 'Antrean Verifikasi BKPU' : 'Draft Tersimpan',
      completeness, computedItems.length === 0 ? '(RAB Kosong)' : '',
      submit ? new Date().toISOString() : null,
      programId, null
    );
    const subId = info.lastInsertRowid;
    replaceIndicators(tx,subId,ids);

    const insertItem = tx.prepare(`
      INSERT INTO submission_items (submission_id, account_code, name, spec, spend_category, qty, unit, price, subtotal)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of computedItems) {
      insertItem.run(subId, it.account_code, it.name, it.spec, it.spend_category, it.qty, it.unit, it.price, it.subtotal);
    }

    if (submit) assertReviewBudget(tx, findSubmission(subId));

    tx.prepare(`
      INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      subId, req.user.id, req.user.role,
      submit ? 'submit' : 'draft',
      submit ? 'Diajukan ke BKPU' : 'Draft Disimpan',
      submit ? 'Usulan diajukan dan masuk antrean verifikasi BKPU.' : `Kelengkapan data ${completeness}%.`,
      'slate'
    );

    return subId;
  });

  if (submit) {
    createNotification({
      roleTarget: ROLES.BKPU,
      category: 'tindakan',
      tag: 'USULAN BARU',
      tagTone: 'navy',
      refCode: `Ref: ${code}`,
      title: `Pengajuan Anggaran Baru: ${title}`,
      body: `Unit **${unitRow?.name || 'Prodi'}** mengajukan usulan **${code}** senilai **Rp ${totalAmount.toLocaleString('id-ID')}** untuk diverifikasi.`,
      accent: 'navy',
      icon: 'badge',
    });
  }

  logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    module: 'Pengajuan',
    action: submit ? 'submit' : 'create_draft',
    title: `${submit ? 'Pengajuan' : 'Draft'} ${code} dibuat`,
    detail: title,
    ipAddress: req.ip,
  });

  res.status(201).json({ submission: findSubmission(created) });
});

// PUT /api/submissions/:idOrCode
router.put('/:idOrCode', requireAuth, requireRole(ROLES.UNIT_PRODI, ROLES.ADMINISTRATOR), (req, res) => {
  const sub = findSubmission(req.params.idOrCode);
  if (!sub || sub.funding_source === 'substitusi') return res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
  if (req.user.role === ROLES.UNIT_PRODI && (!req.user.unit_id || sub.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});
  if (sub.locked || ![SUBMISSION_STATUS.DRAFT,SUBMISSION_STATUS.REVISI].includes(sub.status)) {
    return res.status(409).json({ message: 'Berkas terkunci selama proses verifikasi dan tidak dapat diubah.' });
  }
  if (![SUBMISSION_STATUS.DRAFT, SUBMISSION_STATUS.REVISI].includes(sub.status)) {
    return res.status(400).json({ message: 'Hanya draft atau usulan berstatus revisi yang dapat diubah.' });
  }

  const { title, category, pic, source, start_date, end_date, background, items, program_id, indicator_id, indicator_ids } = req.body || {};
  if (category !== undefined && !CATEGORIES.includes(category)) return res.status(400).json({message:'Kategori tidak valid.'});
  const db = getDb();

  runTransaction((tx) => {
    lockUnit(tx, sub.unit_id);
    tx.prepare('SELECT id FROM submissions WHERE id = ? FOR UPDATE').get(sub.id);
    const current = findSubmission(sub.id);
    if (!current || !['draft','revisi'].includes(current.status) || current.locked) reviewError('Pengajuan sudah terkunci. Muat ulang halaman.',409);
    let totalAmount = sub.total_amount;
    if (Array.isArray(items)) {
      tx.prepare('DELETE FROM submission_items WHERE submission_id = ?').run(sub.id);
      const insertItem = tx.prepare(`
        INSERT INTO submission_items (submission_id, account_code, name, spec, spend_category, qty, unit, price, subtotal)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      totalAmount = 0;
      for (const it of items) {
        const qty = Number(it.qty || 0);
        const price = Number(it.price || 0);
        if (!Number.isFinite(qty) || qty <= 0) {
          reviewError('Volume/kuantitas setiap item anggaran harus lebih dari 0.');
        }
        if (!Number.isFinite(price) || price < 0) {
          reviewError(`Harga satuan item "${it.name || it.account_code || ''}" tidak boleh negatif.`);
        }
        const subtotal = qty * price;
        totalAmount += subtotal;
        insertItem.run(sub.id, it.account_code || it.code || '', it.name, it.spec || '', it.spend_category || it.cat || 'Lain-lain', qty, it.unit || 'Paket', price, subtotal);
      }
    }

    assertPaguCeiling(tx, {
      unitId: sub.unit_id,
      periodId: sub.period_id,
      amount: totalAmount,
      excludeSubmissionId: sub.id,
      label: 'Total usulan',
    });

    const programId = program_id !== undefined ? (program_id ? Number(program_id) : null) : sub.program_id;
    const previous = selectedIndicators(tx,sub.id).map(i=>Number(i.id));
    const ids = validateIndicators(tx, indicator_ids !== undefined ? indicator_ids : indicator_id !== undefined ? (indicator_id ? [indicator_id] : []) : previous, programId, previous);
    replaceIndicators(tx,sub.id,ids);

    tx.prepare(`
      UPDATE submissions
      SET title = COALESCE(?, title), category = COALESCE(?, category), pic = COALESCE(?, pic),
          source = COALESCE(?, source), start_date = COALESCE(?, start_date), end_date = COALESCE(?, end_date),
          background = COALESCE(?, background), total_amount = ?, program_id = ?, indicator_id = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(title ?? null, category ?? null, pic ?? null, source ?? null, start_date ?? null, end_date ?? null, background ?? null, totalAmount, programId, null, sub.id);
  });

  res.json({ submission: findSubmission(sub.id) });
});

// DELETE /api/submissions/:idOrCode
router.delete('/:idOrCode', requireAuth, requireRole(ROLES.UNIT_PRODI, ROLES.ADMINISTRATOR), (req, res) => {
  const sub = findSubmission(req.params.idOrCode);
  if (!sub || sub.funding_source === 'substitusi') return res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
  if (req.user.role === ROLES.UNIT_PRODI && (!req.user.unit_id || sub.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});
  if (sub.status !== SUBMISSION_STATUS.DRAFT) {
    return res.status(400).json({ message: 'Hanya pengajuan berstatus draft yang dapat dihapus.' });
  }
  runTransaction(tx=>{
    lockUnit(tx,sub.unit_id);
    tx.prepare('SELECT id FROM submissions WHERE id = ? FOR UPDATE').get(sub.id);
    const current=findSubmission(sub.id);
    if(!current || current.status!=='draft') reviewError('Pengajuan bukan draft lagi.',409);
    tx.prepare('DELETE FROM submissions WHERE id = ?').run(sub.id);
  },{readCommitted:true});
  res.json({ message: `Draft ${sub.code} berhasil dihapus.` });
});

// POST /api/submissions/:idOrCode/documents
router.post('/:idOrCode/documents', requireAuth, requireRole(ROLES.UNIT_PRODI, ROLES.ADMINISTRATOR), uploadPdf.array('files', 10), (req, res) => {
  const sub = findSubmission(req.params.idOrCode);
  if (!sub || sub.funding_source === 'substitusi') return res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
  if (req.user.role === ROLES.UNIT_PRODI && (!req.user.unit_id || sub.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ message: 'Pilih minimal satu berkas PDF.' });
  }

  if (sub.locked || !['draft','revisi'].includes(sub.status)) return res.status(409).json({message:'Dokumen hanya dapat ditambahkan pada draft atau revisi.'});
  const docTypes = req.body.doc_types ? (Array.isArray(req.body.doc_types) ? req.body.doc_types : [req.body.doc_types]) : [];
  const inserted=runTransaction(tx=>{
    lockUnit(tx,sub.unit_id);
    tx.prepare('SELECT id FROM submissions WHERE id = ? FOR UPDATE').get(sub.id);
    const current=findSubmission(sub.id);
    if(!current || current.locked || !['draft','revisi'].includes(current.status)) reviewError('Pengajuan telah terkunci.',409);
    const insertDoc=tx.prepare(`INSERT INTO submission_documents (submission_id, doc_type, file_name, file_path, file_size, mime_type) VALUES (?, ?, ?, ?, ?, ?)`);
    return req.files.map((f,idx)=>{
      const docType=docTypes[idx]||REQUIRED_DOCS[idx]||'Lainnya';
      const fileUrl=`/uploads/documents/${f.filename}`;
      const info=insertDoc.run(sub.id,docType,f.originalname,fileUrl,f.size,f.mimetype);
      return {id:info.lastInsertRowid,doc_type:docType,file_name:f.originalname,file_path:fileUrl,file_size:f.size};
    });
  },{readCommitted:true});

  res.status(201).json({ documents: inserted });
});

router.post('/:idOrCode/submit', requireAuth, requireRole(ROLES.UNIT_PRODI, ROLES.ADMINISTRATOR), (req, res) => {
  const sub = findSubmission(req.params.idOrCode);
  if (!sub || sub.funding_source === 'substitusi') return res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
  if (req.user.role === ROLES.UNIT_PRODI && (!req.user.unit_id || sub.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});
  if (![SUBMISSION_STATUS.DRAFT, SUBMISSION_STATUS.REVISI].includes(sub.status)) {
    return res.status(400).json({ message: 'Pengajuan ini sudah dalam proses verifikasi atau selesai.' });
  }

  const db = getDb();
  const itemCount = db.prepare('SELECT COUNT(*) AS cnt FROM submission_items WHERE submission_id = ?').get(sub.id).cnt;
  if (itemCount === 0) {
    return res.status(400).json({ message: 'RAB tidak boleh kosong sebelum diajukan.' });
  }

  runTransaction((tx) => {
    lockUnit(tx, sub.unit_id);
    tx.prepare('SELECT id FROM submissions WHERE id = ? FOR UPDATE').get(sub.id);
    const current = findSubmission(sub.id);
    if (!current || !['draft','revisi'].includes(current.status) || current.locked) reviewError('Pengajuan sudah terkunci. Muat ulang halaman.',409);
    assertSubmissionSchedule(tx, sub.period_id);
    assertReviewBudget(tx,current);
    tx.prepare(`
      UPDATE submissions
      SET status = ?, workflow_stage = ?, locked = 1, position_label = 'Antrean Verifikasi BKPU',
          revision_note = '', completeness = 100, completeness_note = '',
          submitted_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(SUBMISSION_STATUS.VERIFIKASI, WORKFLOW_STAGE.BKPU_REVIEW, sub.id);

    tx.prepare(`
      INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
      VALUES (?, ?, ?, 'submit', 'Diajukan ke BKPU', 'Usulan diajukan untuk telaah administrasi & SBM oleh BKPU.', 'slate')
    `).run(sub.id, req.user.id, req.user.role);
  });

  createNotification({
    roleTarget: ROLES.BKPU,
    category: 'tindakan',
    tag: 'VERIFIKASI BKPU',
    tagTone: 'navy',
    refCode: `Ref: ${sub.code}`,
    title: `Usulan Menunggu Verifikasi: ${sub.title}`,
    body: `Usulan **${sub.code}** telah diajukan oleh ${req.user.name}.`,
    accent: 'navy',
    icon: 'badge',
  });

  res.json({ message: 'Pengajuan berhasil dikirim ke BKPU.', submission: findSubmission(sub.id) });
});


// POST /api/submissions/:idOrCode/verify (BKPU review)
router.post('/:idOrCode/verify', requireAuth, requireRole(ROLES.BKPU, ROLES.ADMINISTRATOR), (req, res) => {
  const sub = findSubmission(req.params.idOrCode);
  if (!sub || sub.funding_source === 'substitusi') return res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
  if (req.user.role === ROLES.UNIT_PRODI && (!req.user.unit_id || sub.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});

  if (sub.workflow_stage !== 'bkpu_review') return res.status(400).json({message:'Pengajuan tidak sedang menunggu BKPU.'});
  const { decision, note = '', checklist, review_version } = req.body || {};
  validateDecision({decision,note,checklist}, true);
  runTransaction((tx) => {
    if(sub.period_id) tx.prepare('SELECT id FROM budget_periods WHERE id = ? FOR UPDATE').get(sub.period_id);
    lockUnit(tx, sub.unit_id);
    tx.prepare('SELECT id FROM submissions WHERE id = ? FOR UPDATE').get(sub.id);
    const current = findSubmission(sub.id);
    assertReviewVersion(current, review_version, 'bkpu_review');
    if (decision === 'approve') assertReviewBudget(tx,current);
    if (decision === 'approve') {
      tx.prepare(`
        UPDATE submissions
        SET status = ?, workflow_stage = ?, locked = 1,
            position_label = 'BKPU Disetujui • Antrean Telaah WR2', updated_at = datetime('now')
        WHERE id = ?
      `).run(SUBMISSION_STATUS.VERIFIKASI, WORKFLOW_STAGE.WR2_REVIEW, sub.id);

      tx.prepare(`
        INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
        VALUES (?, ?, ?, 'verify', 'Verifikasi BKPU Selesai', ?, 'slate')
      `).run(sub.id, req.user.id, req.user.role, [note.trim(), `Nominal saat telaah: Rp ${Number(current.total_amount).toLocaleString('id-ID')}`, 'Checklist BKPU (konfirmasi pemeriksa):', ...REVIEW_CHECKS.map(c=>'✓ '+c.label)].filter(Boolean).join('\n'));
    } else if (decision === 'revisi') {
      tx.prepare(`
        UPDATE submissions
        SET status = ?, workflow_stage = ?, locked = 0, revision_note = ?,
            position_label = 'Dikembalikan oleh BKPU (Perlu Revisi)', updated_at = datetime('now')
        WHERE id = ?
      `).run(SUBMISSION_STATUS.REVISI, WORKFLOW_STAGE.REVISI_UNIT, note, sub.id);

      tx.prepare(`
        INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
        VALUES (?, ?, ?, 'revisi', 'Catatan Revisi Ditambahkan', ?, 'amber')
      `).run(sub.id, req.user.id, req.user.role, `Verifikator BKPU: ${note}`);
    } else {
      tx.prepare(`
        UPDATE submissions
        SET status = ?, workflow_stage = ?, locked = 1, revision_note = ?,
            position_label = 'Ditolak oleh BKPU', updated_at = datetime('now')
        WHERE id = ?
      `).run(SUBMISSION_STATUS.DITOLAK, WORKFLOW_STAGE.REJECTED, note, sub.id);

      tx.prepare(`
        INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
        VALUES (?, ?, ?, 'reject', 'Usulan Ditolak', ?, 'maroon')
      `).run(sub.id, req.user.id, req.user.role, note || 'Usulan ditolak pada tahap verifikasi BKPU.');
    }
  }, { readCommitted: true });

  if (decision === 'approve') {
    createNotification({
      roleTarget: ROLES.WAKIL_REKTOR_2,
      category: 'tindakan',
      tag: 'TELAAH WR II',
      tagTone: 'navy',
      refCode: `Ref: ${sub.code}`,
      title: `Usulan Lolos Verifikasi BKPU: ${sub.title}`,
      body: `Usulan **${sub.code}** telah diverifikasi BKPU dan menunggu persetujuan Wakil Rektor II.`,
      accent: 'navy',
      icon: 'badge',
    });
  } else {
    createNotification({
      userId: sub.user_id,
      roleTarget: ROLES.UNIT_PRODI,
      unitId: sub.unit_id,
      category: 'tindakan',
      tag: decision === 'revisi' ? 'PERLU TINDAKAN' : 'DITOLAK',
      tagTone: 'maroon',
      refCode: `Ref: ${sub.code}`,
      title: `${decision === 'revisi' ? 'Catatan Revisi dari BKPU' : 'Pengajuan Ditolak'}: ${sub.title}`,
      body: note || 'Silakan periksa kembali rincian pengajuan Anda.',
      accent: 'maroon',
      icon: 'alert',
    });
  }

  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Verifikasi', action: decision, title: `Verifikasi BKPU ${sub.code}: ${decision}`, detail: note, ipAddress: req.ip });
  res.json({ message: `Verifikasi (${decision}) berhasil disimpan.`, submission: findSubmission(sub.id) });
});

// POST /api/submissions/:idOrCode/approve (khusus WR II setelah verifikasi BKPU)
router.post('/:idOrCode/approve', requireAuth, requireRole(ROLES.WAKIL_REKTOR_2), (req, res) => {
  const sub = findSubmission(req.params.idOrCode);
  if (!sub || sub.funding_source === 'substitusi') return res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
  if (sub.workflow_stage !== WORKFLOW_STAGE.WR2_REVIEW) return res.status(400).json({message:'Pengajuan tidak berada pada tahap persetujuan WR II.'});
  const { decision, note = '', checklist, review_version } = req.body || {};
  validateDecision({decision,note,checklist}, false);
  const generatedSk = `${String(sub.id).padStart(3, '0')}/UN-ADZ/KU/${new Date().getFullYear()}`;
  runTransaction((tx) => {
    if(sub.period_id) tx.prepare('SELECT id FROM budget_periods WHERE id = ? FOR UPDATE').get(sub.period_id);
    lockUnit(tx, sub.unit_id);
    tx.prepare('SELECT id FROM submissions WHERE id = ? FOR UPDATE').get(sub.id);
    const current = findSubmission(sub.id);
    assertReviewVersion(current, review_version, 'wr2_review');
    if (decision === 'approve') assertReviewBudget(tx,current);
    if (decision === 'approve') {
      tx.prepare(`
        UPDATE submissions
        SET status = ?, workflow_stage = ?, locked = 0, phase = 'cairkan',
            sk_number = ?, position_label = ?, approved_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(SUBMISSION_STATUS.DISETUJUI, WORKFLOW_STAGE.APPROVED, generatedSk, `SK: ${generatedSk} • Siap Pencairan T1`, sub.id);

      tx.prepare(`
        INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
        VALUES (?, ?, ?, 'approve', 'Persetujuan WR II', ?, 'green')
      `).run(sub.id, req.user.id, req.user.role, `Usulan disetujui penuh. SK: ${generatedSk}. Nominal saat keputusan: Rp ${Number(current.total_amount).toLocaleString('id-ID')}. ${note}`.trim());
    } else if (decision === 'revisi') {
      tx.prepare(`
        UPDATE submissions
        SET status = ?, workflow_stage = ?, locked = 0, revision_note = ?,
            position_label = 'Dikembalikan oleh WR II (Perlu Revisi)', updated_at = datetime('now')
        WHERE id = ?
      `).run(SUBMISSION_STATUS.REVISI, WORKFLOW_STAGE.REVISI_UNIT, note, sub.id);

      tx.prepare(`
        INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
        VALUES (?, ?, ?, 'revisi', 'Catatan Revisi WR II', ?, 'amber')
      `).run(sub.id, req.user.id, req.user.role, note || 'Perlu perbaikan sesuai arahan Wakil Rektor II.');
    } else {
      tx.prepare(`
        UPDATE submissions
        SET status = ?, workflow_stage = ?, locked = 1, revision_note = ?,
            position_label = 'Ditolak oleh Pimpinan', updated_at = datetime('now')
        WHERE id = ?
      `).run(SUBMISSION_STATUS.DITOLAK, WORKFLOW_STAGE.REJECTED, note, sub.id);

      tx.prepare(`
        INSERT INTO submission_timelines (submission_id, actor_id, actor_role, action, title, note, tone)
        VALUES (?, ?, ?, 'reject', 'Usulan Ditolak', ?, 'maroon')
      `).run(sub.id, req.user.id, req.user.role, note || 'Usulan ditolak.');
    }
  }, { readCommitted: true });

  createNotification({
    userId: sub.user_id,
    roleTarget: ROLES.UNIT_PRODI,
    unitId: sub.unit_id,
    category: decision === 'approve' ? 'keuangan' : 'tindakan',
    tag: decision === 'approve' ? 'DISETUJUI WR II' : 'PERLU TINDAKAN',
    tagTone: decision === 'approve' ? 'sky' : 'maroon',
    refCode: decision === 'approve' ? `SK No: ${generatedSk}` : `Ref: ${sub.code}`,
    title: decision === 'approve' ? `Persetujuan Usulan Anggaran: ${sub.title}` : `Arahan Revisi/Penolakan: ${sub.title}`,
    body: decision === 'approve'
      ? `Usulan **${sub.code}** disetujui penuh dengan SK **${generatedSk}** senilai **Rp ${Number(sub.total_amount).toLocaleString('id-ID')}**.`
      : note || 'Silakan periksa kembali usulan Anda.',
    accent: decision === 'approve' ? 'navy' : 'maroon',
    icon: decision === 'approve' ? 'badge' : 'alert',
  });

  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Persetujuan', action: decision, title: `Persetujuan ${sub.code}: ${decision}`, detail: decision==='approve'?generatedSk:note, ipAddress: req.ip, tone: 'green' });
  res.json({ message: `Keputusan (${decision}) berhasil disimpan.`, submission: findSubmission(sub.id) });
});

export default router;
