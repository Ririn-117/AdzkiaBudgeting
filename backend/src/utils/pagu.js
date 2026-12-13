import { fail } from './financeRules.js';

// Sumber pagu unit: alokasi periode bila ada, fallback ke pagu_allocated unit.
export function getUnitPagu(db, unitId, periodId) {
  if (!unitId || !periodId) return null;
  const alloc = db
    .prepare('SELECT amount FROM period_unit_allocations WHERE period_id = ? AND unit_id = ?')
    .get(periodId, unitId);
  if (alloc && Number(alloc.amount) > 0) return Number(alloc.amount);
  const unit = db.prepare('SELECT pagu_allocated FROM units WHERE id = ?').get(unitId);
  return unit ? Number(unit.pagu_allocated || 0) : null;
}

// Total pengajuan pagu yang sudah "terikat" pagu: semua status kecuali ditolak.
// Draft ikut dihitung karena akan menjadi beban pagu saat diajukan.
export function getCommittedPagu(db, { unitId, periodId, excludeSubmissionId = null } = {}) {
  if (!unitId || !periodId) return 0;
  const row = db
    .prepare(`
      SELECT COALESCE(SUM(total_amount), 0) AS amt
      FROM submissions
      WHERE funding_source = 'pagu'
        AND unit_id = ?
        AND period_id = ?
        AND status <> 'ditolak'
        AND (? IS NULL OR id <> ?)
    `)
    .get(unitId, periodId, excludeSubmissionId, excludeSubmissionId);
  return Number(row?.amt || 0);
}

// Lempar error 400 bila pagu + amount melebihi pagu unit.
// Harus dipanggil DI DALAM runTransaction setelah lock baris unit.
export function assertPaguCeiling(db, { unitId, periodId, amount = 0, excludeSubmissionId = null, label = 'Total usulan' } = {}) {
  const pagu = getUnitPagu(db, unitId, periodId);
  if (pagu == null || pagu <= 0) return { pagu, committed: 0, remaining: null };
  const committed = getCommittedPagu(db, { unitId, periodId, excludeSubmissionId });
  const remaining = pagu - committed;
  if (Number(amount || 0) > remaining) {
    fail(
      `${label} melebihi sisa pagu unit. Sisa pagu tersedia: Rp ${Math.max(0, remaining).toLocaleString('id-ID')}.`,
      400
    );
  }
  return { pagu, committed, remaining: remaining - Number(amount || 0) };
}

// Kunci baris unit agar dua pengajuan bersamaan tidak sama-sama lolos cek pagu.
export function lockUnit(tx, unitId) {
  if (!unitId) return;
  tx.prepare('SELECT id FROM units WHERE id = ? FOR UPDATE').get(unitId);
}
