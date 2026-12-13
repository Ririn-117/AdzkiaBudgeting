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

export function validCalendarDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}

// Add one calendar month, clamping to the last day of the destination month.
export function addCalendarMonth(value) {
  const [year, month, day] = value.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0,10);
}

// All windows are inclusive calendar dates in WIB. Termin 2 financial
// prerequisites (paid Termin 1 and submitted LPJ) are checked by the route.
export function disbursementWindow(period, activity, date = today(), termin = 'Termin 1') {
  const start = String(activity?.start_date || '');
  const end = String(activity?.end_date || start);
  const invalid = reason => ({ start: null, end: null, allowed: false, reason });
  if (!period || !validCalendarDate(start) || !validCalendarDate(end) || end < start || !validCalendarDate(period.start_date) || !validCalendarDate(period.end_date) || period.start_date > period.end_date || start < period.start_date || end > period.end_date) {
    return invalid('Jadwal kegiatan atau periode anggaran tidak valid.');
  }
  let from, until;
  let initialDisbursement = false;
  const kind = String(termin).split(' - ')[0].trim();
  if (activity.funding_source === 'substitusi') {
    from = period.start_date;
    until = period.end_date;
  } else if (kind === 'Termin 2') {
    from = period.start_date;
    const oneMonth = addCalendarMonth(end);
    until = oneMonth < period.end_date ? oneMonth : period.end_date;
  } else if (['Termin 1', 'Termin Tunggal'].includes(kind)) {
    initialDisbursement = true;
    const cutoff = new Date(`${start}T00:00:00Z`);
    cutoff.setUTCDate(cutoff.getUTCDate() - 15);
    const earliest = cutoff.toISOString().slice(0,10);
    const latest = new Date(`${start}T00:00:00Z`);
    latest.setUTCDate(latest.getUTCDate() - 1);
    const lastDay = latest.toISOString().slice(0,10);
    from = earliest > period.start_date ? earliest : period.start_date;
    until = lastDay < period.end_date ? lastDay : period.end_date;
  } else {
    return invalid('Jenis termin pencairan tidak valid.');
  }
  const allowed = period.status === 'aktif' && from <= until && inWindow(date, from, until);
  return { start: from, end: until, allowed, reason: allowed ? '' : period.status !== 'aktif' ? 'Periode anggaran tidak aktif.' : from > until ? 'Jadwal H-15 sampai H-1 tidak beririsan dengan periode anggaran; tidak ada jadwal pencairan yang tersedia.' : initialDisbursement ? `Permohonan pencairan hanya dapat dikirim pada ${from} s.d. ${until} (WIB), mulai H-15 hingga H-1 sebelum kegiatan dimulai.` : `Permohonan pencairan hanya dapat dikirim pada ${from} s.d. ${until} (WIB).` };
}
export function assertDisbursementSchedule(db, activity, termin = 'Termin 1') {
  const p = db.prepare('SELECT * FROM budget_periods WHERE id = ?').get(activity?.period_id ?? null);
  const window = disbursementWindow(p, activity, today(), termin);
  if (!window.allowed) fail(window.reason);
}
export function lpjWindow(period, date = today()) {
  const deadline = period?.end_date || null;
  const allowed = Boolean(deadline && date <= deadline);
  return { deadline, allowed, reason: allowed ? '' : deadline ? `Batas pengisian LPJ telah berakhir pada ${deadline} (WIB).` : 'Periode anggaran kegiatan tidak ditemukan.' };
}
export function assertLpjSchedule(period) {
  const window = lpjWindow(period);
  if (!window.allowed) fail(window.reason);
}
