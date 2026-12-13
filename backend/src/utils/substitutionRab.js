import { fail, rupiah } from './financeRules.js';

export const SPEND_CATEGORIES = ['Honorarium', 'Konsumsi', 'ATK & Bahan', 'Sewa Alat', 'Perjalanan', 'Lain-lain'];
export function normalizeSubstitutionRab(raw, available) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 100) fail('Isi 1–100 item RAB substitusi.');
  let total = 0;
  const items = raw.map((i, index) => {
    const label = `Item ${index + 1}`;
    if (!i || typeof i !== 'object' || Array.isArray(i)) fail(`${label}: rincian tidak valid.`);
    if (typeof i.name !== 'string' || !i.name.trim() || i.name.trim().length > 255 || (i.spec != null && typeof i.spec !== 'string') || (i.spec || '').length > 500) fail(`${label}: isi nama (maks. 255) dan spesifikasi (maks. 500 karakter).`);
    // Accept older clients that supplied a single package amount. Never trust amount if detailed fields exist.
    const legacy = !['qty','unit','price','spend_category'].some(k => Object.hasOwn(i,k));
    const qty = legacy ? 1 : rupiah(i.qty, `${label}: volume`);
    const price = rupiah(legacy ? i.amount : i.price, `${label}: harga satuan`);
    const unit = legacy ? 'Paket' : i.unit;
    const spend_category = legacy ? 'Lain-lain' : i.spend_category;
    if (!qty || !price || typeof unit !== 'string' || !unit.trim() || unit.trim().length > 64 || !SPEND_CATEGORIES.includes(spend_category)) fail(`${label}: isi kategori, volume bulat positif, satuan, dan harga satuan positif.`);
    const subtotal = qty * price;
    total += subtotal;
    if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(total)) fail('Total RAB terlalu besar.');
    return { name: i.name.trim(), spec: (i.spec || '').trim(), spend_category, qty, unit: unit.trim(), price, subtotal };
  });
  if (!Number.isFinite(available) || total > available) fail('Saldo substitusi tidak mencukupi.');
  return {items,total};
}
