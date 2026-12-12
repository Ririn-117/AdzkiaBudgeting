// Format lengkap import pengajuan. Tidak digunakan oleh import RAB/PDF lama.
import { CATEGORIES } from './financeRules.js';
import { SPEND_CATEGORIES } from '../config/constants.js';

export const HEADERS = {
  Pengajuan: ['ID Pengajuan', 'Nama Kegiatan', 'Kategori Anggaran', 'Penanggung Jawab Kegiatan', 'Tanggal Mulai', 'Tanggal Selesai', 'Latar Belakang, Urgensi & Capaian Output'],
  RAB: ['ID Pengajuan', 'Nama Item', 'Spesifikasi Detail', 'Kategori Belanja', 'Volume', 'Satuan', 'Harga Satuan (Rp)'],
};
export const LIMITS = { Pengajuan: 200, RAB: 2000 };
const text = v => String(v ?? '').trim();
const blank = row => row.every(v => text(v) === '');
const id = v => text(v).toUpperCase();
const validId = v => /^[A-Z0-9_-]{1,40}$/.test(v);
const validDate = v => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10) === v && v >= '1900-01-01';
};
const number = v => typeof v === 'number' ? v : (/^\d+(?:[.,]\d+)?$/.test(text(v)) ? Number(text(v).replace(',', '.')) : NaN);
const enumValue = (v, choices) => choices.find(c => c.toLowerCase() === text(v).toLowerCase()) || '';
const field = (v, label, max, errors, required = true) => {
  const out = text(v);
  if (required && !out) errors.push(`${label} wajib diisi.`);
  if (out.length > max) errors.push(`${label} maksimal ${max} karakter.`);
  return out;
};

// dateFromSerial disediakan adapter XLSX agar tanggal Excel (termasuk 1904) terbaca benar.
export function validateImport(sheets, dateFromSerial = () => '') {
  const globalErrors = [];
  const groups = [];
  const byId = new Map();
  const data = {};
  for (const [name, headers] of Object.entries(HEADERS)) {
    const rows = sheets[name];
    if (!Array.isArray(rows) || !rows.length || headers.some((h, i) => text(rows[0][i]) !== h) || rows[0].slice(headers.length).some(v => text(v))) {
      globalErrors.push(`Sheet ${name}: nama sheet dan judul kolom harus sesuai template.`);
      data[name] = [];
      continue;
    }
    data[name] = rows.slice(1).map((cells, i) => ({ cells, row: i + 2 })).filter(r => !blank(r.cells));
    if (data[name].length > LIMITS[name]) globalErrors.push(`Sheet ${name} maksimal ${LIMITS[name]} baris data.`);
    data[name] = data[name].slice(0, LIMITS[name]);
    if (!data[name].length) globalErrors.push(`Sheet ${name} belum berisi data.`);
  }
  for (const { cells: c, row } of data.Pengajuan) {
    const errors = [];
    const key = id(c[0]);
    if (!validId(key)) errors.push('ID Pengajuan wajib diisi (maks. 40 karakter: huruf, angka, - atau _).');
    const title = field(c[1], 'Nama kegiatan', 500, errors);
    const category = enumValue(c[2], CATEGORIES);
    if (!category) errors.push(`Kategori anggaran harus salah satu: ${CATEGORIES.join(', ')}.`);
    const pic = field(c[3], 'Penanggung jawab', 255, errors);
    const date = v => typeof v === 'number' ? dateFromSerial(v) : text(v);
    const start_date = date(c[4]);
    const end_date = date(c[5]);
    if (!validDate(start_date) || !validDate(end_date)) errors.push('Tanggal mulai dan selesai harus valid (YYYY-MM-DD atau tanggal Excel).');
    else if (end_date < start_date) errors.push('Tanggal selesai tidak boleh sebelum tanggal mulai.');
    const background = field(c[6], 'Latar belakang', 12000, errors);
    if (background.length < 30) errors.push('Latar belakang dan output minimal 30 karakter.');
    if (c.slice(HEADERS.Pengajuan.length).some(v => text(v))) errors.push('Ada isi di luar kolom template.');
    const group = { key, row, title, category, pic, start_date, end_date, background, errors, items: [], total: 0, imported: null };
    if (byId.has(key)) {
      errors.push('ID Pengajuan duplikat pada sheet Pengajuan.');
      byId.get(key).errors.push(`ID Pengajuan duplikat dengan baris ${row}.`);
    } else if (validId(key)) byId.set(key, group);
    groups.push(group);
  }
  for (const { cells: c, row } of data.RAB) {
    const key = id(c[0]);
    const group = byId.get(key);
    if (!group) {
      globalErrors.push(`RAB baris ${row}: ID Pengajuan ${key || '(kosong)'} tidak ditemukan di sheet Pengajuan.`);
      continue;
    }
    const errors = [];
    const name = field(c[1], 'Nama item', 255, errors);
    const spec = field(c[2], 'Spesifikasi detail', 500, errors, false);
    const spend_category = enumValue(c[3], SPEND_CATEGORIES);
    if (!spend_category) errors.push(`Kategori belanja harus salah satu: ${SPEND_CATEGORIES.join(', ')}.`);
    const qty = number(c[4]);
    const unit = field(c[5], 'Satuan', 64, errors);
    const price = typeof c[6] === 'number' ? c[6] : (/^\d+$/.test(text(c[6])) ? Number(text(c[6])) : NaN);
    if (!Number.isFinite(qty) || qty <= 0) errors.push('Volume harus berupa angka lebih dari 0.');
    if (!Number.isSafeInteger(price) || price <= 0) errors.push('Harga satuan harus berupa angka rupiah bulat lebih dari 0 (tanpa Rp atau pemisah ribuan).');
    const rawSubtotal = qty * price;
    const subtotal = Math.round(rawSubtotal);
    if (!Number.isSafeInteger(subtotal) || subtotal <= 0 || Math.abs(rawSubtotal - subtotal) > 0.000001) errors.push('Subtotal harus berupa rupiah bulat positif.');
    if (c.slice(HEADERS.RAB.length).some(v => text(v))) errors.push('Ada isi di luar kolom template.');
    group.items.push({ row, name, spec, spend_category, qty: Number.isFinite(qty) ? qty : null, unit, price: Number.isFinite(price) ? price : null, subtotal: errors.length ? 0 : subtotal, errors });
  }
  for (const group of groups) {
    if (!group.items.length) group.errors.push('Minimal satu item RAB dengan ID Pengajuan yang sama.');
    group.total = group.items.reduce((sum, item) => sum + item.subtotal, 0);
    if (!Number.isSafeInteger(group.total)) group.errors.push('Total anggaran terlalu besar.');
    group.valid = !group.errors.length && group.items.every(item => !item.errors.length);
  }
  return { version: 'pengajuan-v2', groups, globalErrors };
}

export function chooseGroups(batch, keys) {
  if (batch?.version !== 'pengajuan-v2') throw new Error('Gunakan hasil upload template Pengajuan & RAB.');
  if (batch.globalErrors.length) throw new Error('Perbaiki kesalahan struktur atau ID RAB terlebih dahulu.');
  if (!Array.isArray(keys) || !keys.length || keys.length > LIMITS.Pengajuan || new Set(keys).size !== keys.length || keys.some(k => typeof k !== 'string')) throw new Error('Pilih minimal satu pengajuan, tanpa ID ganda.');
  const chosen = keys.map(k => batch.groups.find(g => g.key === k));
  if (chosen.some(g => !g || !g.valid || g.imported)) throw new Error('Pilihan memuat pengajuan yang tidak valid atau sudah diimpor.');
  const total = chosen.reduce((a,g) => a+g.total,0);
  if (!Number.isSafeInteger(total)) throw new Error('Total anggaran pilihan terlalu besar.');
  return { chosen, total };
}
