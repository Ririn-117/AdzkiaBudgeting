/* eslint-disable */
// tests/Pengujian/seed_uji.mjs
// Menyiapkan data uji terkontrol D-01 s.d. D-08 untuk pengujian fungsional (dokumen A5).
// HANYA dijalankan pada database uji (nama database wajib berakhiran "_uji").
// Dipanggil otomatis oleh func.mjs; tidak perlu dijalankan sendiri.

import * as XLSX from 'xlsx';

export const DB_UJI = 'adzkia_ebudgeting_uji';

// D-01: akun bawaan seed (kata sandi: password123)
export const AKUN = {
  unit: 'unit', // Unit PGMI (pagu Rp 450.000.000)
  bkpu: 'bkpu',
  wr2: 'wr2',
  yayasan: 'yayasan.akademik',
  rektor: 'rektor',
  admin: 'admin',
};

// D-02: unit uji tambahan (dibuat Admin melalui API)
export const UNIT_UJI = {
  A: { code: 'UJI-A', name: 'Unit Uji A (batas pagu & isolasi data)', pagu: 10_000_000 },
  B: { code: 'UJI-B', name: 'Unit Uji B (pengajuan serentak)', pagu: 5_000_000 },
};

// D-03: akun uji tambahan
export const AKUN_UJI = {
  unitA: { username: 'unit_uji_a', email: 'unit_uji_a@adzkia.test', name: 'Operator Unit Uji A' },
  unitB: { username: 'unit_uji_b', email: 'unit_uji_b@adzkia.test', name: 'Operator Unit Uji B' },
  nonaktif: { username: 'akun_nonaktif', email: 'akun_nonaktif@adzkia.test', name: 'Akun Uji Nonaktif' },
};

// D-04: RAB pengajuan utama UJI-RAB-01 (Unit PGMI)
// Total awal = 2 x 1.500.000 + 50 x 35.000 + 1 x 750.000 = Rp 5.500.000
export const RAB_UTAMA = [
  { account_code: '5.2.1.01', name: 'Honorarium Narasumber', spend_category: 'Honorarium', qty: 2, unit: 'OJ', price: 1_500_000 },
  { account_code: '5.2.2.01', name: 'Konsumsi Peserta', spend_category: 'Konsumsi', qty: 50, unit: 'Kotak', price: 35_000 },
  { account_code: '5.2.3.01', name: 'ATK & Modul', spend_category: 'ATK & Bahan', qty: 1, unit: 'Paket', price: 750_000 },
];
// Item tambahan saat revisi -> total menjadi Rp 6.000.000
export const ITEM_TAMBAHAN = { account_code: '5.2.4.01', name: 'Sewa Proyektor', spend_category: 'Sewa Alat', qty: 1, unit: 'Unit', price: 500_000 };

// D-05: berkas Excel uji (4 baris: 2 valid, 1 error, 1 peringatan). Total baris valid = Rp 4.000.000
export const BARIS_EXCEL = [
  ['Kode Akun', 'Nama Item Belanja', 'Volume (Angka)', 'Satuan Unit', 'Harga Satuan (Rp)', 'Keterangan / Spek'],
  ['5.2.1.01', 'Honor Pemateri', 2, 'OJ', 1_500_000, 'Valid'],
  ['5.2.2.01', 'Snack Peserta', 40, 'Kotak', 25_000, 'Valid'],
  ['', 'Spanduk Kegiatan', 2, 'Buah', 'dua ratus ribu', 'Error: kode kosong & harga teks'],
  ['5.2.3.01', 'Cetak Modul', 0, 'Eks', 35_000, 'Peringatan: volume 0'],
];
export function buatExcelUji() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(BARIS_EXCEL), 'RAB');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// D-06: nominal pencairan (pagu kegiatan UJI-RAB-01 setelah revisi = Rp 6.000.000)
export const PENCAIRAN = { termin1: 3_000_000, termin2: 3_000_000 };

// D-07: realisasi LPJ (dana dicairkan Rp 3.000.000 -> SiLPA Rp 250.000)
export const LPJ = { realisasi: 2_750_000, realisasiLebih: 3_500_000 };

// D-08: berkas bukti LPJ (PDF minimal) untuk 6 item checklist
export function buatPdfUji(judul) {
  return Buffer.from(`%PDF-1.4\n% Bukti uji: ${judul}\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`);
}

/**
 * Membuat unit dan akun uji tambahan melalui API Admin (black-box, tanpa akses DB langsung).
 * @param {Function} api  fungsi pemanggil API dari func.mjs
 * @param {string} adminToken token Administrator
 */
export async function siapkanDataUji(api, adminToken) {
  // Alokasi pagu periode aktif dibatasi 100%; kosongkan ruang untuk unit uji
  // dengan menurunkan sementara pagu unit BAPK sebesar Rp 30.000.000.
  const unitsRes = await api('/api/master/units', { token: adminToken });
  const donor = (unitsRes.data?.units || []).find((u) => u.code === 'unit-bapk') || (unitsRes.data?.units || [])[0];
  if (donor) {
    const donorPagu = Number(donor.pagu_allocated || 0);
    const freeRes = await api(`/api/master/units/${donor.id}`, {
      method: 'PUT', token: adminToken, catat: false,
      body: { pagu_allocated: Math.max(0, donorPagu - 30_000_000) },
    });
    if (freeRes.status !== 200) throw new Error(`Gagal mengosongkan alokasi pagu: ${JSON.stringify(freeRes.data)}`);
  }
  const unitIds = {};
  for (const [key, u] of Object.entries(UNIT_UJI)) {
    const res = await api('/api/master/units', {
      method: 'POST', token: adminToken, catat: false,
      body: { code: u.code, name: u.name, type: 'Program Studi', pagu_allocated: u.pagu, status: 'aktif' },
    });
    if (res.status !== 201) throw new Error(`Gagal membuat unit uji ${u.code}: ${JSON.stringify(res.data)}`);
    unitIds[key] = res.data.unit.id;
  }

  const userIds = {};
  const daftar = [
    ['unitA', AKUN_UJI.unitA, unitIds.A],
    ['unitB', AKUN_UJI.unitB, unitIds.B],
    ['nonaktif', AKUN_UJI.nonaktif, unitIds.B],
  ];
  for (const [key, akun, unitId] of daftar) {
    const res = await api('/api/admin/users', {
      method: 'POST', token: adminToken, catat: false,
      body: { ...akun, password: 'password123', roles: ['unit_prodi'], unit_id: unitId, status: 'aktif' },
    });
    if (res.status !== 201) throw new Error(`Gagal membuat akun uji ${akun.username}: ${JSON.stringify(res.data)}`);
    userIds[key] = res.data.user.id;
  }
  return { unitIds, userIds };
}
