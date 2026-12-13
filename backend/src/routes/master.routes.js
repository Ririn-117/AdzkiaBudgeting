import { CATEGORIES } from '../utils/financeRules.js';
import { Router } from 'express';
import { getDb, runTransaction } from '../database/db.js';
import { ROLES } from '../config/constants.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';

const router = Router();

function attachPeriodDetails(db, periods) {
  if (!periods.length) return [];
  const mandatoryRows = db.prepare('SELECT * FROM period_mandatory_expenses ORDER BY id ASC').all();
  const unitRows = db.prepare(`
    SELECT a.*, u.name AS unit_name, u.code AS unit_code
    FROM period_unit_allocations a
    LEFT JOIN units u ON u.id = a.unit_id
    ORDER BY a.unit_id ASC
  `).all();

  const mandatoryByPeriod = new Map();
  for (const row of mandatoryRows) {
    if (!mandatoryByPeriod.has(row.period_id)) mandatoryByPeriod.set(row.period_id, []);
    mandatoryByPeriod.get(row.period_id).push(row);
  }
  const unitByPeriod = new Map();
  for (const row of unitRows) {
    if (!unitByPeriod.has(row.period_id)) unitByPeriod.set(row.period_id, []);
    unitByPeriod.get(row.period_id).push(row);
  }

  return periods.map((p) => ({
    ...p,
    mandatory_expenses: mandatoryByPeriod.get(p.id) || [],
    unit_allocations: unitByPeriod.get(p.id) || [],
  }));
}

function computePeriodAllocation(rawTotalPagu, rawMandatory = [], rawUnitAllocations = []) {
  const totalPagu = Math.max(0, Number(rawTotalPagu || 0));

  const mandatoryList = (Array.isArray(rawMandatory) ? rawMandatory : [])
    .map((m) => ({
      name: String(m?.name || '').trim(),
      percentage: Math.max(0, Number(m?.percentage || 0)),
    }))
    .filter((m) => m.name.length > 0 && m.percentage > 0)
    .map((m) => ({
      ...m,
      amount: Math.round((totalPagu * m.percentage) / 100),
    }));

  const mandatoryTotalPercent = Number(
    mandatoryList.reduce((acc, m) => acc + m.percentage, 0).toFixed(2)
  );
  if (mandatoryTotalPercent > 100.001) {
    return { error: `Total persentase belanja wajib (${mandatoryTotalPercent}%) tidak boleh melebihi 100%.` };
  }

  const mandatoryTotalAmount = mandatoryList.reduce((acc, m) => acc + m.amount, 0);
  const distributableAmount = Math.max(0, totalPagu - mandatoryTotalAmount);

  const unitList = (Array.isArray(rawUnitAllocations) ? rawUnitAllocations : [])
    .map((u) => ({
      unit_id: Number(u?.unit_id),
      percentage: Math.max(0, Number(u?.percentage || 0)),
    }))
    .filter((u) => Number.isFinite(u.unit_id) && u.unit_id > 0)
    .map((u) => ({
      ...u,
      amount: Math.round((distributableAmount * u.percentage) / 100),
    }));

  const unitTotalPercent = Number(
    unitList.reduce((acc, u) => acc + u.percentage, 0).toFixed(2)
  );
  if (unitTotalPercent > 100.001) {
    return { error: `Total persentase distribusi unit (${unitTotalPercent}%) tidak boleh melebihi 100% dari sisa anggaran.` };
  }

  const warnings = [];
  if (unitList.length > 0 && unitTotalPercent < 99.999) {
    warnings.push(`Total distribusi unit baru ${unitTotalPercent}% dari sisa anggaran — belum mencapai 100%.`);
  }

  return {
    totalPagu,
    mandatoryList,
    mandatoryTotalPercent,
    mandatoryTotalAmount,
    distributableAmount,
    unitList,
    unitTotalPercent,
    warnings,
  };
}

// Publik untuk dropdown registrasi, tetapi data sensitif (pagu, rekening) hanya untuk Administrator.
const UNIT_PUBLIC_COLS = 'id, code, name, parent_faculty, type, head_name, status, created_at';
router.get('/units', optionalAuth, (req, res) => {
  const { q = '', type = '', status = '' } = req.query;
  const db = getDb();
  const cols = req.user?.role === ROLES.ADMINISTRATOR ? '*' : UNIT_PUBLIC_COLS;
  const rows = db.prepare(`
    SELECT ${cols} FROM units
    WHERE (? = '' OR LOWER(name || ' ' || code || ' ' || head_name) LIKE ?)
      AND (? = '' OR type = ?)
      AND (? = '' OR status = ?)
    ORDER BY id ASC
  `).all(q, `%${String(q).toLowerCase()}%`, type, type, status, status);
  res.json({ units: rows });
});

router.post('/units', requireAuth, requireRole(ROLES.ADMINISTRATOR), (req, res) => {
  const { code, name, parent_faculty, type, head_name, bsi_account, bsi_bank_name, pagu_allocated, status } = req.body || {};
  if (!code || !name) return res.status(400).json({ message: 'Kode unit dan nama satuan kerja wajib diisi.' });
  const db = getDb();
  const exists = db.prepare('SELECT id FROM units WHERE code = ?').get(code);
  if (exists) return res.status(409).json({ message: 'Kode unit sudah terdaftar.' });

  const info = db.prepare(`
    INSERT INTO units (code, name, parent_faculty, type, head_name, bsi_account, bsi_bank_name, pagu_allocated, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code, name, parent_faculty || '', type || 'Program Studi', head_name || '',
    bsi_account || '', bsi_bank_name || 'BSI Virtual Account Operasional', Number(pagu_allocated || 0), status || 'aktif'
  );
  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Unit/Prodi', action: 'create', title: `Tambah satuan kerja ${name}`, ipAddress: req.ip });
  res.status(201).json({ unit: db.prepare('SELECT * FROM units WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/units/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR), (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM units WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Satuan kerja tidak ditemukan.' });
  const { name, parent_faculty, type, head_name, bsi_account, bsi_bank_name, pagu_allocated, status } = req.body || {};
  db.prepare(`
    UPDATE units
    SET name = COALESCE(?, name), parent_faculty = COALESCE(?, parent_faculty), type = COALESCE(?, type),
        head_name = COALESCE(?, head_name), bsi_account = COALESCE(?, bsi_account),
        bsi_bank_name = COALESCE(?, bsi_bank_name), pagu_allocated = COALESCE(?, pagu_allocated),
        status = COALESCE(?, status)
    WHERE id = ?
  `).run(name ?? null, parent_faculty ?? null, type ?? null, head_name ?? null, bsi_account ?? null, bsi_bank_name ?? null, pagu_allocated ?? null, status ?? null, req.params.id);
  res.json({ unit: db.prepare('SELECT * FROM units WHERE id = ?').get(req.params.id) });
});

router.delete('/units/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR), (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT id, name, code FROM units WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Satuan kerja tidak ditemukan.' });

  const checks = [
    ['pengajuan anggaran', 'SELECT COUNT(*) AS n FROM submissions WHERE unit_id = ?'],
    ['pencairan dana', 'SELECT COUNT(*) AS n FROM disbursements WHERE unit_id = ?'],
    ['laporan pertanggungjawaban', 'SELECT COUNT(*) AS n FROM lpjs WHERE unit_id = ?'],
    ['akun pengguna', 'SELECT COUNT(*) AS n FROM users WHERE unit_id = ?'],
    ['alokasi periode anggaran', 'SELECT COUNT(*) AS n FROM period_unit_allocations WHERE unit_id = ?'],
    ['riwayat impor', 'SELECT COUNT(*) AS n FROM excel_imports WHERE unit_id = ?'],
  ];
  const blocking = [];
  for (const [label, sql] of checks) {
    const n = Number(db.prepare(sql).get(existing.id).n || 0);
    if (n > 0) blocking.push(`${n} ${label}`);
  }
  if (blocking.length) {
    return res.status(409).json({
      message: `Satuan kerja "${existing.name}" tidak dapat dihapus karena masih memiliki transaksi: ${blocking.join(', ')}. Nonaktifkan status unit atau hapus data terkait terlebih dahulu.`,
    });
  }

  db.prepare('DELETE FROM units WHERE id = ?').run(existing.id);
  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Unit/Prodi', action: 'delete', title: `Hapus satuan kerja ${existing.name}`, ipAddress: req.ip });
  res.json({ message: 'Satuan kerja dihapus.' });
});

router.get('/periods', requireAuth, (req, res) => {
  const { q = '', status = '' } = req.query;
  const db = getDb();
  const rows = db.prepare(`
    SELECT * FROM budget_periods
    WHERE (? = '' OR LOWER(code || ' ' || academic_year || ' ' || label) LIKE ?)
      AND (? = '' OR status = ?)
    ORDER BY start_date DESC, id DESC
  `).all(q, `%${String(q).toLowerCase()}%`, status, status);
  res.json({ periods: attachPeriodDetails(db, rows) });
});

router.post('/periods', requireAuth, requireRole(ROLES.ADMINISTRATOR), (req, res) => {
  const {
    code,
    academic_year,
    semester,
    label,
    status,
    start_date,
    end_date,
    rkat_deadline,
    lpj_deadline,
    total_pagu,
    submission_start_date,
    submission_end_date,
    disbursement_start_date,
    disbursement_end_date,
    mandatory_expenses,
    unit_allocations,
  } = req.body || {};

  if (!code || !academic_year || !semester || !start_date || !end_date) {
    return res.status(400).json({ message: 'Data periode anggaran belum lengkap.' });
  }
  if (total_pagu !== undefined && total_pagu !== null && total_pagu !== '' && !(Number(total_pagu) > 0)) {
    return res.status(400).json({ message: 'Total pagu periode tidak boleh 0 atau negatif.' });
  }

  const db = getDb();
  const existingCode = db.prepare('SELECT id FROM budget_periods WHERE code = ?').get(code);
  if (existingCode) {
    return res.status(409).json({ message: `Kode periode "${code}" sudah terdaftar.` });
  }

  const calc = computePeriodAllocation(total_pagu, mandatory_expenses, unit_allocations);
  if (calc.error) {
    return res.status(400).json({ message: calc.error });
  }

  const normalizedStatus = String(status || 'aktif').toLowerCase();
  const subStart = submission_start_date || start_date;
  const subEnd = submission_end_date || rkat_deadline || end_date;
  const disbStart = disbursement_start_date || start_date;
  const disbEnd = disbursement_end_date || lpj_deadline || end_date;

  let periodId = null;
  runTransaction((tx) => {
    if (normalizedStatus === 'aktif') {
      tx.prepare("UPDATE budget_periods SET status = 'diarsipkan' WHERE status = 'aktif'").run();
    }

    const info = tx.prepare(`
      INSERT INTO budget_periods (
        code, academic_year, semester, label, status,
        start_date, end_date, rkat_deadline, lpj_deadline,
        total_pagu, submission_start_date, submission_end_date,
        disbursement_start_date, disbursement_end_date,
        mandatory_total_percent, mandatory_total_amount, distributable_amount
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code,
      academic_year,
      semester,
      label || `TA ${academic_year} ${semester}`,
      normalizedStatus,
      start_date,
      end_date,
      rkat_deadline || subEnd,
      lpj_deadline || disbEnd,
      calc.totalPagu,
      subStart,
      subEnd,
      disbStart,
      disbEnd,
      calc.mandatoryTotalPercent,
      calc.mandatoryTotalAmount,
      calc.distributableAmount
    );
    periodId = info.lastInsertRowid;

    const insMandatory = tx.prepare(`
      INSERT INTO period_mandatory_expenses (period_id, name, percentage, amount)
      VALUES (?, ?, ?, ?)
    `);
    for (const m of calc.mandatoryList) {
      insMandatory.run(periodId, m.name, m.percentage, m.amount);
    }

    const insUnitAlloc = tx.prepare(`
      INSERT INTO period_unit_allocations (period_id, unit_id, percentage, amount)
      VALUES (?, ?, ?, ?)
    `);
    for (const u of calc.unitList) {
      insUnitAlloc.run(periodId, u.unit_id, u.percentage, u.amount);
    }
  });

  logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    module: 'Periode Anggaran',
    action: 'create',
    title: `Tambah periode ${code} (Pagu Rp ${calc.totalPagu.toLocaleString('id-ID')})`,
    ipAddress: req.ip,
  });

  const saved = db.prepare('SELECT * FROM budget_periods WHERE id = ?').get(periodId);
  res.status(201).json({ period: attachPeriodDetails(db, [saved])[0], warnings: calc.warnings || [] });
});

router.put('/periods/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR), (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM budget_periods WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Periode anggaran tidak ditemukan.' });

  const {
    academic_year,
    semester,
    label,
    status,
    start_date,
    end_date,
    rkat_deadline,
    lpj_deadline,
    total_pagu,
    submission_start_date,
    submission_end_date,
    disbursement_start_date,
    disbursement_end_date,
    mandatory_expenses,
    unit_allocations,
  } = req.body || {};

  const hasAllocationUpdate =
    total_pagu !== undefined ||
    Array.isArray(mandatory_expenses) ||
    Array.isArray(unit_allocations);

  const normalizedStatus = status ? String(status).toLowerCase() : existing.status;

  let calc = null;
  if (hasAllocationUpdate) {
    const existingMandatory = db.prepare('SELECT name, percentage FROM period_mandatory_expenses WHERE period_id = ?').all(existing.id);
    const existingUnitAllocs = db.prepare('SELECT unit_id, percentage FROM period_unit_allocations WHERE period_id = ?').all(existing.id);
    calc = computePeriodAllocation(
      total_pagu !== undefined ? total_pagu : existing.total_pagu,
      Array.isArray(mandatory_expenses) ? mandatory_expenses : existingMandatory,
      Array.isArray(unit_allocations) ? unit_allocations : existingUnitAllocs
    );
    if (calc.error) {
      return res.status(400).json({ message: calc.error });
    }
  }

  runTransaction((tx) => {
    if (normalizedStatus === 'aktif' && existing.status !== 'aktif') {
      tx.prepare("UPDATE budget_periods SET status = 'diarsipkan' WHERE status = 'aktif' AND id != ?").run(existing.id);
    }

    tx.prepare(`
      UPDATE budget_periods
      SET academic_year = COALESCE(?, academic_year),
          semester = COALESCE(?, semester),
          label = COALESCE(?, label),
          status = ?,
          start_date = COALESCE(?, start_date),
          end_date = COALESCE(?, end_date),
          rkat_deadline = COALESCE(?, rkat_deadline),
          lpj_deadline = COALESCE(?, lpj_deadline),
          submission_start_date = COALESCE(?, submission_start_date),
          submission_end_date = COALESCE(?, submission_end_date),
          disbursement_start_date = COALESCE(?, disbursement_start_date),
          disbursement_end_date = COALESCE(?, disbursement_end_date),
          total_pagu = COALESCE(?, total_pagu),
          mandatory_total_percent = COALESCE(?, mandatory_total_percent),
          mandatory_total_amount = COALESCE(?, mandatory_total_amount),
          distributable_amount = COALESCE(?, distributable_amount)
      WHERE id = ?
    `).run(
      academic_year ?? null,
      semester ?? null,
      label ?? null,
      normalizedStatus,
      start_date ?? null,
      end_date ?? null,
      rkat_deadline ?? null,
      lpj_deadline ?? null,
      submission_start_date ?? null,
      submission_end_date ?? null,
      disbursement_start_date ?? null,
      disbursement_end_date ?? null,
      calc ? calc.totalPagu : null,
      calc ? calc.mandatoryTotalPercent : null,
      calc ? calc.mandatoryTotalAmount : null,
      calc ? calc.distributableAmount : null,
      existing.id
    );

    if (calc) {
      tx.prepare('DELETE FROM period_mandatory_expenses WHERE period_id = ?').run(existing.id);
      const insMandatory = tx.prepare(`
        INSERT INTO period_mandatory_expenses (period_id, name, percentage, amount)
        VALUES (?, ?, ?, ?)
      `);
      for (const m of calc.mandatoryList) {
        insMandatory.run(existing.id, m.name, m.percentage, m.amount);
      }

      tx.prepare('DELETE FROM period_unit_allocations WHERE period_id = ?').run(existing.id);
      const insUnitAlloc = tx.prepare(`
        INSERT INTO period_unit_allocations (period_id, unit_id, percentage, amount)
        VALUES (?, ?, ?, ?)
      `);
      for (const u of calc.unitList) {
        insUnitAlloc.run(existing.id, u.unit_id, u.percentage, u.amount);
      }
    }

  });

  logAudit({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    module: 'Periode Anggaran',
    action: 'update',
    title: `Perbarui periode ${existing.code}`,
    ipAddress: req.ip,
  });

  const updated = db.prepare('SELECT * FROM budget_periods WHERE id = ?').get(existing.id);
  res.json({ period: attachPeriodDetails(db, [updated])[0], warnings: calc?.warnings || [] });
});

router.get('/categories', requireAuth, (req, res) => {
  const { q = '', pillar = '' } = req.query;
  const rows = getDb().prepare(`
    SELECT * FROM budget_categories
    WHERE (? = '' OR LOWER(code || ' ' || name) LIKE ?)
      AND (? = '' OR pillar = ?)
    ORDER BY code ASC
  `).all(q, `%${String(q).toLowerCase()}%`, pillar, pillar);
  res.json({ categories: rows });
});

router.post('/categories', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const { code, name, pillar, spend_category, plafon, status } = req.body || {};
  if (!code || !CATEGORIES.includes(name)) return res.status(400).json({ message: 'Kode akun dan nama kategori wajib diisi.' });
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO budget_categories (code, name, pillar, spend_category, plafon, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(code, name, pillar || 'Pilar Pendidikan', spend_category || 'Lain-lain', Number(plafon || 0), status || 'aktif');
  res.status(201).json({ category: db.prepare('SELECT * FROM budget_categories WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/categories/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const db = getDb();
  const { name, pillar, spend_category, plafon, status } = req.body || {};
  if (name !== undefined && !CATEGORIES.includes(name)) return res.status(400).json({message:"Kategori tidak valid."});
  const info = db.prepare(`
    UPDATE budget_categories
    SET name = COALESCE(?, name), pillar = COALESCE(?, pillar),
        spend_category = COALESCE(?, spend_category), plafon = COALESCE(?, plafon), status = COALESCE(?, status)
    WHERE id = ?
  `).run(name ?? null, pillar ?? null, spend_category ?? null, plafon ?? null, status ?? null, req.params.id);
  if (!info.changes) return res.status(404).json({ message: 'Kategori tidak ditemukan.' });
  res.json({ category: db.prepare('SELECT * FROM budget_categories WHERE id = ?').get(req.params.id) });
});

router.delete('/categories/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const info = getDb().prepare('DELETE FROM budget_categories WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ message: 'Kategori tidak ditemukan.' });
  res.json({ message: 'Kategori dihapus.' });
});

// SBM Tariffs
router.get('/sbm', requireAuth, (_req, res) => {
  const rows = getDb().prepare('SELECT * FROM sbm_tariffs ORDER BY id ASC').all();
  res.json({ tariffs: rows });
});

router.post('/sbm', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const { component, unit, max_rate, spend_category, year } = req.body || {};
  if (!component || !unit || !(Number(max_rate) > 0)) {
    return res.status(400).json({ message: 'Komponen, satuan, dan batas tarif wajib diisi.' });
  }
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO sbm_tariffs (component, unit, max_rate, spend_category, year)
    VALUES (?, ?, ?, ?, ?)
  `).run(component, unit, Number(max_rate), spend_category || 'Lain-lain', year || '2024');
  res.status(201).json({ tariff: db.prepare('SELECT * FROM sbm_tariffs WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/sbm/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const { component, unit, max_rate, spend_category, year } = req.body || {};
  if (max_rate !== undefined && !(Number(max_rate) > 0)) {
    return res.status(400).json({ message: 'Batas tarif harus lebih dari 0.' });
  }
  const info = getDb().prepare(`
    UPDATE sbm_tariffs
    SET component = COALESCE(?, component), unit = COALESCE(?, unit),
        max_rate = COALESCE(?, max_rate), spend_category = COALESCE(?, spend_category),
        year = COALESCE(?, year)
    WHERE id = ?
  `).run(component ?? null, unit ?? null, max_rate ?? null, spend_category ?? null, year ?? null, req.params.id);
  if (!info.changes) return res.status(404).json({ message: 'Tarif SBB tidak ditemukan.' });
  res.json({ tariff: getDb().prepare('SELECT * FROM sbm_tariffs WHERE id = ?').get(req.params.id) });
});

router.delete('/sbm/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const info = getDb().prepare('DELETE FROM sbm_tariffs WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ message: 'Tarif SBB tidak ditemukan.' });
  res.json({ message: 'Tarif SBB dihapus.' });
});

// Master Tujuan / Strategi / Program / Sasaran / Indikator
const STRATEGIC_LEVELS = {
  goals: { table: 'master_goals', label: 'Tujuan', parent: null },
  strategies: { table: 'master_strategies', label: 'Strategi', parent: 'goal_id' },
  programs: { table: 'master_programs', label: 'Program', parent: 'strategy_id' },
  targets: { table: 'master_targets', label: 'Sasaran', parent: 'program_id' },
  indicators: { table: 'master_indicators', label: 'Indikator', parent: 'target_id' },
};
const PARENT_TABLE = {
  goal_id: 'master_goals',
  strategy_id: 'master_strategies',
  program_id: 'master_programs',
  target_id: 'master_targets',
};

router.get('/strategic', requireAuth, (_req, res) => {
  const db = getDb();
  const out = {};
  for (const [key, lv] of Object.entries(STRATEGIC_LEVELS)) {
    out[key] = db.prepare(`SELECT * FROM ${lv.table} ORDER BY code ASC, id ASC`).all();
  }
  res.json(out);
});

function strategicGuard(req, res, levelKey) {
  const lv = STRATEGIC_LEVELS[levelKey];
  if (!lv) { res.status(404).json({ message: 'Level master tidak dikenal.' }); return null; }
  return lv;
}

router.post('/strategic/:level', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const lv = strategicGuard(req, res, req.params.level);
  if (!lv) return;
  const { code, name, parent_id, description, unit, target_value, status } = req.body || {};
  if (!code || !String(name || '').trim()) return res.status(400).json({ message: `Kode dan nama ${lv.label} wajib diisi.` });
  const db = getDb();

  let parentCol = null;
  let parentId = null;
  if (lv.parent) {
    const body = req.body || {};
    const pid = Number(body[lv.parent.replace('_id', '') + '_id'] ?? body.parent_id ?? 0);
    parentId = pid;
    const pTable = PARENT_TABLE[lv.parent];
    const pRow = db.prepare(`SELECT id FROM ${pTable} WHERE id = ?`).get(parentId);
    if (!pRow) return res.status(400).json({ message: `Induk ${lv.label} tidak valid.` });
    parentCol = lv.parent;
  }

  const extraCols = level => {
    if (level === 'indicators') return ', unit, target_value';
    return '';
  };
  const extraVals = level => {
    if (level === 'indicators') return `, ?, ?`;
    return '';
  };
  const extraArgs = () => (req.params.level === 'indicators' ? [unit || '', target_value ?? null] : []);

  try {
    const info = db.prepare(`
      INSERT INTO ${lv.table} (${parentCol ? parentCol + ', ' : ''}code, name, description, status${extraCols(req.params.level)})
      VALUES (${parentCol ? '?, ' : ''}?, ?, ?, ?${extraVals(req.params.level)})
    `).run(...(parentCol ? [parentId] : []), code, String(name).trim(), description || '', status || 'aktif', ...extraArgs());
    logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Master Strategis', action: 'create', title: `Tambah ${lv.label} ${code}`, ipAddress: req.ip });
    res.status(201).json({ item: db.prepare(`SELECT * FROM ${lv.table} WHERE id = ?`).get(info.lastInsertRowid) });
  } catch (e) {
    if (String(e?.message || '').includes('Duplicate')) return res.status(409).json({ message: `Kode ${lv.label} sudah dipakai pada induk yang sama.` });
    throw e;
  }
});

router.put('/strategic/:level/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const lv = strategicGuard(req, res, req.params.level);
  if (!lv) return;
  const db = getDb();
  const existing = db.prepare(`SELECT * FROM ${lv.table} WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ message: `${lv.label} tidak ditemukan.` });
  const { code, name, description, unit, target_value, status } = req.body || {};
  db.prepare(`
    UPDATE ${lv.table}
    SET code = COALESCE(?, code), name = COALESCE(?, name), description = COALESCE(?, description),
        status = COALESCE(?, status)
        ${req.params.level === 'indicators' ? ', unit = COALESCE(?, unit), target_value = COALESCE(?, target_value)' : ''}
    WHERE id = ?
  `).run(code ?? null, name ?? null, description ?? null, status ?? null,
    ...(req.params.level === 'indicators' ? [unit ?? null, target_value ?? null] : []), existing.id);
  res.json({ item: db.prepare(`SELECT * FROM ${lv.table} WHERE id = ?`).get(existing.id) });
});

router.delete('/strategic/:level/:id', requireAuth, requireRole(ROLES.ADMINISTRATOR, ROLES.BKPU), (req, res) => {
  const lv = strategicGuard(req, res, req.params.level);
  if (!lv) return;
  const db = getDb();
  const existing = db.prepare(`SELECT * FROM ${lv.table} WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ message: `${lv.label} tidak ditemukan.` });
  const usedBySub = (programIds, indicatorIds) => {
    let n = 0;
    if (programIds.length) n += db.prepare(`SELECT COUNT(*) AS n FROM submissions WHERE program_id IN (${programIds.map(() => '?').join(',')})`).get(...programIds).n;
    if (indicatorIds.length) n += db.prepare(`SELECT COUNT(*) AS n FROM submissions WHERE indicator_id IN (${indicatorIds.map(() => '?').join(',')})`).get(...indicatorIds).n;
    return n;
  };
  let programIds = [];
  let indicatorIds = [];
  if (req.params.level === 'programs') programIds = [existing.id];
  else if (req.params.level === 'indicators') indicatorIds = [existing.id];
  else if (req.params.level === 'targets') {
    indicatorIds = db.prepare('SELECT id FROM master_indicators WHERE target_id = ?').all(existing.id).map((r) => r.id);
  } else if (req.params.level === 'strategies') {
    const pids = db.prepare('SELECT id FROM master_programs WHERE strategy_id = ?').all(existing.id).map((r) => r.id);
    programIds = pids;
    if (pids.length) indicatorIds = db.prepare(`SELECT id FROM master_indicators WHERE target_id IN (SELECT id FROM master_targets WHERE program_id IN (${pids.map(() => '?').join(',')}))`).all(...pids).map((r) => r.id);
  } else if (req.params.level === 'goals') {
    const sids = db.prepare('SELECT id FROM master_strategies WHERE goal_id = ?').all(existing.id).map((r) => r.id);
    if (sids.length) {
      const pids = db.prepare(`SELECT id FROM master_programs WHERE strategy_id IN (${sids.map(() => '?').join(',')})`).all(...sids).map((r) => r.id);
      programIds = pids;
      if (pids.length) indicatorIds = db.prepare(`SELECT id FROM master_indicators WHERE target_id IN (SELECT id FROM master_targets WHERE program_id IN (${pids.map(() => '?').join(',')}))`).all(...pids).map((r) => r.id);
    }
  }
  const used = usedBySub(programIds, indicatorIds);
  if (used > 0) return res.status(409).json({ message: `${lv.label} masih digunakan oleh ${used} pengajuan (lewat program/indikator turunannya) dan tidak dapat dihapus.` });
  const info = db.prepare(`DELETE FROM ${lv.table} WHERE id = ?`).run(existing.id);
  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Master Strategis', action: 'delete', title: `Hapus ${lv.label} ${existing.code}`, ipAddress: req.ip });
  res.json({ message: `${lv.label} dihapus.` });
});

export default router;
