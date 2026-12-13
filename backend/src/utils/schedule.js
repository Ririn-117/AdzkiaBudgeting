import { fail, today } from './financeRules.js';

function inWindow(date, start, end) {
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

// Tolak bila hari ini di luar jendela tanggal yang dikonfigurasi pada periode.
// Kolom jadwal opsional: bila kosong, dianggap tanpa batas.
export function assertScheduleWindow(period, { startKey, endKey, label }) {
  if (!period) return;
  const start = period[startKey] || '';
  const end = period[endKey] || '';
  if (!start && !end) return;
  if (!inWindow(today(), start, end)) {
    fail(`${label} berada di luar jadwal yang ditentukan (${start || '...'} s.d. ${end || '...'}).`, 400);
  }
}

export function assertSubmissionSchedule(db, periodId) {
  if (!periodId) return;
  const p = db.prepare('SELECT * FROM budget_periods WHERE id = ?').get(periodId);
  assertScheduleWindow(p, {
    startKey: 'submission_start_date',
    endKey: 'submission_end_date',
    label: 'Pengajuan anggaran',
  });
}

export function assertDisbursementSchedule(db, periodId) {
  if (!periodId) return;
  const p = db.prepare('SELECT * FROM budget_periods WHERE id = ?').get(periodId);
  assertScheduleWindow(p, {
    startKey: 'disbursement_start_date',
    endKey: 'disbursement_end_date',
    label: 'Permohonan pencairan',
  });
}
