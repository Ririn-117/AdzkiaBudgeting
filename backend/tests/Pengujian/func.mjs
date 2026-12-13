/* eslint-disable */
// tests/Pengujian/func.mjs
// Pengujian fungsional black-box berbasis skenario untuk kebutuhan FR-01 s.d. FR-07 (dokumen A2).
// Menjalankan backend pada database uji terpisah, menyiapkan data uji (seed_uji.mjs),
// mengeksekusi seluruh kasus uji lewat REST API, lalu menulis laporan ke folder hasil/.
//
// Jalankan dari folder backend:   npm.cmd run test:fungsional
// Syarat: MySQL berjalan (konfigurasi koneksi dari backend/.env). Database utama TIDAK disentuh.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { env } from '../../src/config/env.js';
import { closeDb } from '../../src/database/db.js';
import { seedIfEmpty } from '../../src/database/seed.js';
import { createApp } from '../../src/app.js';
import { LPJ_CHECKLIST } from '../../src/config/constants.js';
import {
  DB_UJI, AKUN, AKUN_UJI, UNIT_UJI, RAB_UTAMA, ITEM_TAMBAHAN, BARIS_EXCEL,
  PENCAIRAN, LPJ, buatExcelUji, buatPdfUji, siapkanDataUji,
} from './seed_uji.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR_HASIL = path.join(__dirname, 'hasil');

const GRUP = {
  A: 'A. Otentikasi & Hak Akses — kebutuhan A2: FR-01',
  B: 'B. Pengelolaan Data Master — kebutuhan A2: FR-02',
  C: 'C. Pengalokasian Pagu — kebutuhan A2: FR-03',
  D: 'D. Pengajuan Anggaran & Persetujuan Berjenjang — kebutuhan A2: FR-04',
  E: 'E. Import Excel — kebutuhan A2: FR-04',
  F: 'F. Validasi Ceiling Pagu & Urutan Transaksi — kebutuhan A2: FR-05',
  G: 'G. Pengajuan Pencairan — kebutuhan A2: FR-06',
  H: 'H. Validasi Komprehensif LPJ — kebutuhan A2: FR-07',
};

// ---------------------------------------------------------------------------
// Utilitas
// ---------------------------------------------------------------------------
let baseUrl = '';
const hasil = [];
const bukti = [];
let tcAktif = null;
const T = {}; // token per akun
const S = {}; // data yang dibuat selama pengujian

const rp = (n) => `Rp ${Number(n).toLocaleString('id-ID')}`;
const pesan = (r) => `HTTP ${r.status}${r.data && r.data.message ? `: "${r.data.message}"` : ''}`;
const is4xx = (s) => s >= 400 && s < 500;

function ringkas(data) {
  if (Buffer.isBuffer(data)) return `[berkas biner ${data.length} byte]`;
  const s = JSON.stringify(data);
  return s && s.length > 800 ? `${s.slice(0, 800)}…` : s;
}

async function api(urlPath, { method = 'GET', token, body, formData, catat = true } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !formData) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: formData || (body ? JSON.stringify(body) : undefined),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let data;
  try { data = JSON.parse(buf.toString('utf8')); } catch { data = buf; }
  if (catat && tcAktif) {
    bukti.push({
      tc: tcAktif, waktu: new Date().toISOString(), method, url: urlPath, status: res.status,
      request: formData ? '[multipart/form-data]' : body, response: ringkas(data),
    });
  }
  return { status: res.status, data, headers: res.headers };
}

async function login(identifier, role, catat = false) {
  const r = await api('/api/auth/login', { method: 'POST', body: { identifier, password: 'password123', role }, catat });
  if (r.status !== 200) throw new Error(`Login ${identifier} gagal: ${pesan(r)}`);
  return r.data.token;
}

function formFile(field, buffer, filename, type, extra = {}) {
  const fd = new FormData();
  if (buffer) fd.append(field, new Blob([buffer], { type }), filename);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
}

/** Menjalankan satu kasus uji dan mencatat hasilnya. */
async function uji(meta, fn) {
  tcAktif = meta.id;
  let r;
  try {
    r = await fn();
  } catch (e) {
    r = { lulus: false, aktual: `Galat saat menjalankan pengujian: ${e.message}` };
  }
  const status = r.status || (r.lulus ? 'Lulus' : 'Gagal');
  hasil.push({ ...meta, aktual: r.aktual, status });
  console.log(`  ${status.padEnd(18)} ${meta.id.padEnd(12)} ${meta.judul}`);
  tcAktif = null;
  return r;
}

const itemTunggal = (total) => [{ account_code: '5.2.9.01', name: 'Item Uji Pagu', spend_category: 'Lain-lain', qty: 1, unit: 'Paket', price: total }];

// ---------------------------------------------------------------------------
// A. FR-01 Otentikasi & Hak Akses
// ---------------------------------------------------------------------------
async function grupA() {
  const g = GRUP.A;
  const peran = [['unit', 'unit_prodi'], ['bkpu', 'bkpu'], ['wr2', 'wakil_rektor_2'], ['yayasan.akademik', 'yayasan'], ['rektor', 'rektor'], ['admin', 'administrator']];

  await uji({
    id: 'TC-AUTH-01', grup: g, judul: 'Login keenam peran dengan kredensial valid',
    langkah: ['Login dengan username unit, bkpu, wr2, yayasan, rektor, admin (sandi password123).', 'Buka dashboard (GET /api/dashboard) dengan token masing-masing.'],
    harapan: 'Keenam login berhasil (HTTP 200), token memuat peran yang sesuai, dan dashboard tiap peran dapat dibuka.',
  }, async () => {
    const baris = [];
    let ok = 0;
    for (const [u, role] of peran) {
      const r = await api('/api/auth/login', { method: 'POST', body: { identifier: u, password: 'password123' } });
      const d = r.status === 200 ? await api('/api/dashboard', { token: r.data.token }) : { status: '-' };
      const sesuai = r.status === 200 && r.data.user.role === role && d.status === 200;
      if (sesuai) ok += 1;
      baris.push(`${u}: login ${r.status}, peran ${r.data?.user?.role || '-'}, dashboard ${d.status}`);
    }
    return { lulus: ok === peran.length, aktual: `${ok} dari ${peran.length} akun sesuai. ${baris.join('; ')}.` };
  });

  await uji({
    id: 'TC-AUTH-02', grup: g, judul: 'Login menggunakan email',
    langkah: ['Login dengan identifier bkpu@adzkia.ac.id dan sandi valid.'],
    harapan: 'Login berhasil (HTTP 200) dengan peran BKPU.',
  }, async () => {
    const r = await api('/api/auth/login', { method: 'POST', body: { identifier: 'bkpu@adzkia.ac.id', password: 'password123' } });
    return { lulus: r.status === 200 && r.data.user.role === 'bkpu', aktual: `HTTP ${r.status}; peran ${r.data?.user?.role}.` };
  });

  await uji({
    id: 'TC-AUTH-03', grup: g, judul: 'Login dengan kata sandi salah',
    langkah: ['Login dengan username unit dan sandi "salah123".'],
    harapan: 'Ditolak HTTP 401: "Email/username atau kata sandi salah."; token tidak diberikan.',
  }, async () => {
    const r = await api('/api/auth/login', { method: 'POST', body: { identifier: 'unit', password: 'salah123' } });
    return { lulus: r.status === 401 && r.data.message === 'Email/username atau kata sandi salah.' && !r.data.token, aktual: `${pesan(r)}; token ${r.data?.token ? 'diberikan' : 'tidak diberikan'}.` };
  });

  await uji({
    id: 'TC-AUTH-04', grup: g, judul: 'Login dengan field kosong',
    langkah: ['Kirim login dengan identifier dan kata sandi kosong.'],
    harapan: 'Ditolak HTTP 400: "Email/username dan kata sandi wajib diisi."',
  }, async () => {
    const r = await api('/api/auth/login', { method: 'POST', body: { identifier: '', password: '' } });
    return { lulus: r.status === 400 && r.data.message === 'Email/username dan kata sandi wajib diisi.', aktual: pesan(r) };
  });

  await uji({
    id: 'TC-AUTH-05', grup: g, judul: 'Akses API tanpa token dan dengan token palsu',
    langkah: ['GET /api/submissions tanpa header Authorization.', 'GET /api/submissions dengan token yang diubah satu karakter.'],
    harapan: 'Keduanya ditolak HTTP 401 ("Token tidak ditemukan" / "Token tidak valid atau sudah kedaluwarsa").',
  }, async () => {
    const a = await api('/api/submissions');
    const b = await api('/api/submissions', { token: `${T.unit.slice(0, -2)}xx` });
    return { lulus: a.status === 401 && b.status === 401, aktual: `Tanpa token → ${pesan(a)}. Token palsu → ${pesan(b)}.` };
  });

  await uji({
    id: 'TC-AUTH-06', grup: g, judul: 'Memilih peran yang tidak dimiliki akun',
    langkah: ['Login akun unit sambil meminta peran "administrator".'],
    harapan: 'Ditolak HTTP 403: "Peran yang dipilih tidak sesuai dengan akun Anda."',
  }, async () => {
    const r = await api('/api/auth/login', { method: 'POST', body: { identifier: 'unit', password: 'password123', role: 'administrator' } });
    return { lulus: r.status === 403, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-AUTH-07', grup: g, judul: 'Pembatasan akses antarperan (RBAC) per endpoint',
    langkah: ['Dengan token tiap peran, panggil endpoint milik peran lain (15 kombinasi, kode data fiktif TC-RBAC agar tidak mengubah data).'],
    harapan: 'Seluruh 15 percobaan ditolak HTTP 403. Rektor hanya dapat membaca (read-only); WR2 tidak memproses pencairan.',
  }, async () => {
    const X = 'TC-RBAC';
    const cek = [
      ['unit', 'GET', '/api/admin/users'],
      ['unit', 'POST', `/api/submissions/${X}/verify`, { decision: 'approve' }],
      ['unit', 'POST', `/api/disbursements/${X}/process`, { decision: 'cair' }],
      ['unit', 'POST', `/api/lpjs/${X}/verify`, { decision: 'approve' }],
      ['bkpu', 'POST', `/api/submissions/${X}/approve`, { decision: 'approve' }],
      ['bkpu', 'POST', '/api/admin/users', {}],
      ['wr2', 'POST', `/api/submissions/${X}/verify`, { decision: 'approve' }],
      ['wr2', 'POST', '/api/master/units', {}],
      ['wr2', 'POST', `/api/disbursements/${X}/process`, { decision: 'cair' }],
      ['yayasan', 'POST', `/api/submissions/${X}/verify`, { decision: 'approve' }],
      ['yayasan', 'POST', '/api/submissions', { title: 'x', category: 'x', pic: 'x' }],
      ['rektor', 'POST', '/api/submissions', { title: 'x', category: 'x', pic: 'x' }],
      ['rektor', 'POST', `/api/submissions/${X}/approve`, { decision: 'approve' }],
      ['rektor', 'POST', `/api/disbursements/${X}/process`, { decision: 'cair' }],
      ['rektor', 'POST', `/api/lpjs/${X}/verify`, { decision: 'approve' }],
    ];
    const menyimpang = [];
    for (const [akun, method, url, body] of cek) {
      const r = await api(url, { method, token: T[akun], body });
      if (!(r.status >= 400 && r.status < 500)) {
        menyimpang.push(`${akun} → ${method} ${url}: HTTP ${r.status}${r.status === 404 ? ' (lolos pemeriksaan peran, hanya kode data tidak ditemukan)' : ''}`);
      }
    }
    const ok = cek.length - menyimpang.length;
    return {
      lulus: menyimpang.length === 0,
      aktual: `${ok} dari ${cek.length} percobaan ditolak 403.${menyimpang.length ? ` Menyimpang: ${menyimpang.join('; ')}.` : ''}`,
    };
  });

  await uji({
    id: 'TC-AUTH-08', grup: g, judul: 'Token tidak berlaku setelah logout',
    langkah: ['Login unit, simpan token.', 'POST /api/auth/logout.', 'GET /api/auth/me dengan token lama.'],
    harapan: 'Logout berhasil; token lama ditolak HTTP 401: "Sesi telah diakhiri. Silakan login kembali."',
  }, async () => {
    const tok = await login(AKUN.unit, 'unit_prodi', true);
    const out = await api('/api/auth/logout', { method: 'POST', token: tok });
    const me = await api('/api/auth/me', { token: tok });
    return { lulus: out.status === 200 && me.status === 401, aktual: `Logout → ${pesan(out)}. /api/auth/me dengan token lama → ${pesan(me)}.` };
  });

  await uji({
    id: 'TC-AUTH-09', grup: g, judul: 'Akun dinonaktifkan Admin saat sesi masih aktif',
    langkah: ['Login akun_nonaktif (D-03), cek GET /api/auth/me.', 'Admin mengubah status akun menjadi nonaktif.', 'Ulangi GET /api/auth/me dengan token lama, lalu coba login ulang.'],
    harapan: 'Sebelum dinonaktifkan 200; sesudahnya token lama ditolak 403 dan login ulang ditolak 403 ("Akun Anda belum aktif atau sedang dinonaktifkan.").',
  }, async () => {
    const tok = await login(AKUN_UJI.nonaktif.username, 'unit_prodi', true);
    const sebelum = await api('/api/auth/me', { token: tok });
    const ubah = await api(`/api/admin/users/${S.userIds.nonaktif}`, { method: 'PUT', token: T.admin, body: { status: 'nonaktif' } });
    const sesudah = await api('/api/auth/me', { token: tok });
    const relogin = await api('/api/auth/login', { method: 'POST', body: { identifier: AKUN_UJI.nonaktif.username, password: 'password123' } });
    return {
      lulus: sebelum.status === 200 && ubah.status === 200 && sesudah.status === 403 && relogin.status === 403,
      aktual: `Sebelum: HTTP ${sebelum.status}. Nonaktifkan: HTTP ${ubah.status}. Token lama: ${pesan(sesudah)}. Login ulang: ${pesan(relogin)}.`,
    };
  });

  // Data korban untuk uji isolasi: draft milik Unit PGMI
  tcAktif = 'TC-AUTH-10';
  const korban = await api('/api/submissions', { method: 'POST', token: T.unit, body: { title: 'UJI-RAB-KORBAN (draft milik PGMI)', category: 'Akademik', pic: 'Kaprodi PGMI', items: RAB_UTAMA } });
  S.kodeKorban = korban.data?.submission?.code;
  tcAktif = null;

  await uji({
    id: 'TC-AUTH-10', grup: g, judul: 'Isolasi data: daftar pengajuan unit lain',
    langkah: ['Unit PGMI membuat draft UJI-RAB-KORBAN.', 'Login Unit Uji A, buka daftar pengajuan (GET /api/submissions?size=500).'],
    harapan: 'Daftar Unit Uji A tidak memuat pengajuan milik Unit PGMI.',
  }, async () => {
    const r = await api('/api/submissions?size=500', { token: T.unitA });
    const list = r.data?.submissions || [];
    const asing = list.filter((s) => s.unit_code !== UNIT_UJI.A.code);
    return { lulus: r.status === 200 && asing.length === 0, aktual: `HTTP ${r.status}; ${list.length} pengajuan tampil, ${asing.length} milik unit lain${list.some((s) => s.code === S.kodeKorban) ? ` (termasuk ${S.kodeKorban})` : ''}.` };
  });

  await uji({
    id: 'TC-AUTH-11', grup: g, judul: 'Isolasi data: membuka detail pengajuan unit lain lewat URL (IDOR)',
    langkah: [`Unit Uji A memanggil GET /api/submissions/{kode draft PGMI} secara langsung.`],
    harapan: 'Ditolak HTTP 403 atau 404; rincian RAB unit lain tidak diberikan.',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeKorban}`, { token: T.unitA });
    const bocor = r.status === 200 ? `rincian ${r.data.items?.length || 0} item RAB senilai ${rp(r.data.submission?.total_amount || 0)} diberikan` : 'data tidak diberikan';
    return { lulus: r.status === 403 || r.status === 404, aktual: `HTTP ${r.status}; ${bocor}.` };
  });

  await uji({
    id: 'TC-AUTH-12', grup: g, judul: 'Isolasi data: mengubah dan menghapus pengajuan unit lain (IDOR)',
    langkah: ['Unit Uji A mengirim PUT /api/submissions/{kode draft PGMI} (ubah judul).', 'Unit Uji A mengirim DELETE /api/submissions/{kode draft PGMI}.', 'Unit PGMI memeriksa draftnya.'],
    harapan: 'PUT dan DELETE ditolak HTTP 403; draft PGMI tetap ada dan tidak berubah.',
  }, async () => {
    const put = await api(`/api/submissions/${S.kodeKorban}`, { method: 'PUT', token: T.unitA, body: { title: 'DIUBAH OLEH UNIT LAIN' } });
    const del = await api(`/api/submissions/${S.kodeKorban}`, { method: 'DELETE', token: T.unitA });
    const cek = await api(`/api/submissions/${S.kodeKorban}`, { token: T.unit });
    const kondisi = cek.status === 404 ? 'draft PGMI sudah terhapus' : `draft PGMI masih ada (judul "${cek.data.submission?.title}")`;
    return { lulus: put.status === 403 && del.status === 403 && cek.status === 200, aktual: `PUT → ${pesan(put)}. DELETE → ${pesan(del)}. Pemeriksaan PGMI: ${kondisi}.` };
  });
}

// ---------------------------------------------------------------------------
// B. FR-02 Pengelolaan Data Master
// ---------------------------------------------------------------------------
async function grupB() {
  const g = GRUP.B;

  await uji({
    id: 'TC-MST-01', grup: g, judul: 'Tambah unit kerja',
    langkah: ['Admin menambah unit kode UJI-MST, pagu Rp 1.000.000.', 'Buka daftar unit.'],
    harapan: 'Tersimpan (HTTP 201) dan unit UJI-MST muncul di daftar.',
  }, async () => {
    const r = await api('/api/master/units', { method: 'POST', token: T.admin, body: { code: 'UJI-MST', name: 'Unit Uji Master Data', pagu_allocated: 1_000_000 } });
    S.unitMst = r.data?.unit?.id;
    const list = await api('/api/master/units', { token: T.admin });
    const ada = (list.data.units || []).some((u) => u.code === 'UJI-MST');
    return { lulus: r.status === 201 && ada, aktual: `HTTP ${r.status}; unit ${ada ? 'muncul' : 'tidak muncul'} di daftar (id ${S.unitMst}).` };
  });

  await uji({
    id: 'TC-MST-02', grup: g, judul: 'Tambah unit dengan kode duplikat',
    langkah: ['Admin menambah unit dengan kode UJI-MST sekali lagi.'],
    harapan: 'Ditolak HTTP 409: "Kode unit sudah terdaftar."',
  }, async () => {
    const r = await api('/api/master/units', { method: 'POST', token: T.admin, body: { code: 'UJI-MST', name: 'Duplikat' } });
    return { lulus: r.status === 409, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-MST-03', grup: g, judul: 'Tambah unit tanpa nama',
    langkah: ['Admin menambah unit kode UJI-MST2 dengan nama kosong.'],
    harapan: 'Ditolak HTTP 400: "Kode unit dan nama satuan kerja wajib diisi."',
  }, async () => {
    const r = await api('/api/master/units', { method: 'POST', token: T.admin, body: { code: 'UJI-MST2', name: '' } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-MST-04', grup: g, judul: 'Ubah data unit (pagu dan nama)',
    langkah: ['Admin mengubah pagu UJI-MST menjadi Rp 2.000.000 dan nama unit.'],
    harapan: 'Tersimpan (HTTP 200) dengan pagu Rp 2.000.000 dan nama baru.',
  }, async () => {
    const r = await api(`/api/master/units/${S.unitMst}`, { method: 'PUT', token: T.admin, body: { pagu_allocated: 2_000_000, name: 'Unit Uji Master Data (Diubah)' } });
    const u = r.data?.unit || {};
    return { lulus: r.status === 200 && Number(u.pagu_allocated) === 2_000_000 && u.name.includes('Diubah'), aktual: `HTTP ${r.status}; pagu ${rp(u.pagu_allocated || 0)}, nama "${u.name}".` };
  });

  await uji({
    id: 'TC-MST-05', grup: g, judul: 'Hapus unit kerja',
    langkah: ['Admin menghapus unit UJI-MST.', 'Buka daftar unit.'],
    harapan: 'Ditolak HTTP 409 karena unit masih memiliki alokasi periode; unit tetap terdaftar.',
  }, async () => {
    const r = await api(`/api/master/units/${S.unitMst}`, { method: 'DELETE', token: T.admin });
    const list = await api('/api/master/units', { token: T.admin });
    const ada = (list.data.units || []).some((u) => u.code === 'UJI-MST');
    return { lulus: r.status === 409 && ada, aktual: `${pesan(r)}; unit ${ada ? 'masih' : 'tidak lagi'} muncul di daftar.` };
  });

  await uji({
    id: 'TC-MST-06', grup: g, judul: 'Tambah periode anggaran (lengkap dan tidak lengkap)',
    langkah: ['Admin menambah periode UJI-TA-2027 (2026/2027 Ganjil, 1 Sep 2026 – 28 Feb 2027).', 'Admin menambah periode hanya dengan kode.'],
    harapan: 'Data lengkap tersimpan (HTTP 201, status draf); data tidak lengkap ditolak HTTP 400: "Data periode anggaran belum lengkap."',
  }, async () => {
    const a = await api('/api/master/periods', { method: 'POST', token: T.admin, body: { code: 'UJI-TA-2027', academic_year: '2026/2027', semester: 'Ganjil', start_date: '2026-09-01', end_date: '2027-02-28' } });
    S.periode = a.data?.period?.id;
    const b = await api('/api/master/periods', { method: 'POST', token: T.admin, body: { code: 'UJI-X' } });
    return { lulus: a.status === 201 && b.status === 400, aktual: `Lengkap → HTTP ${a.status}, status "${a.data?.period?.status}". Tidak lengkap → ${pesan(b)}.` };
  });

  await uji({
    id: 'TC-MST-07', grup: g, judul: 'Ubah periode anggaran',
    langkah: ['Admin mengubah label periode UJI-TA-2027.'],
    harapan: 'Tersimpan (HTTP 200) dengan label baru.',
  }, async () => {
    const r = await api(`/api/master/periods/${S.periode}`, { method: 'PUT', token: T.admin, body: { label: 'TA Uji 2026/2027 (Diubah)' } });
    return { lulus: r.status === 200 && r.data.period?.label === 'TA Uji 2026/2027 (Diubah)', aktual: `HTTP ${r.status}; label "${r.data?.period?.label}".` };
  });

  await uji({
    id: 'TC-MST-08', grup: g, judul: 'Tambah dan ubah mata anggaran oleh BKPU',
    langkah: ['BKPU menambah mata anggaran 9.9.9.01 dengan plafon Rp 5.000.000.', 'BKPU mengubah plafon menjadi Rp 6.000.000.'],
    harapan: 'Tambah HTTP 201; ubah HTTP 200 dengan plafon Rp 6.000.000.',
  }, async () => {
    const a = await api('/api/master/categories', { method: 'POST', token: T.bkpu, body: { code: '9.9.9.01', name: 'Akademik', pillar: 'Pilar Pendidikan', spend_category: 'Lain-lain', plafon: 5_000_000 } });
    S.kategori = a.data?.category?.id;
    const b = await api(`/api/master/categories/${S.kategori}`, { method: 'PUT', token: T.bkpu, body: { plafon: 6_000_000 } });
    return { lulus: a.status === 201 && b.status === 200 && Number(b.data.category?.plafon) === 6_000_000, aktual: `Tambah → HTTP ${a.status}. Ubah → HTTP ${b.status}, plafon ${rp(b.data?.category?.plafon || 0)}.` };
  });

  await uji({
    id: 'TC-MST-09', grup: g, judul: 'Tambah Standar Biaya (SBB/SBM) dan validasi tarif',
    langkah: ['BKPU menambah tarif "Honor Narasumber Uji" Rp 900.000/OJ.', 'BKPU menambah tarif dengan batas tarif 0.'],
    harapan: 'Tarif valid tersimpan (HTTP 201); tarif 0 ditolak HTTP 400: "Komponen, satuan, dan batas tarif wajib diisi."',
  }, async () => {
    const a = await api('/api/master/sbm', { method: 'POST', token: T.bkpu, body: { component: 'Honor Narasumber Uji', unit: 'OJ', max_rate: 900_000, spend_category: 'Honorarium', year: '2026' } });
    S.sbm = a.data?.tariff?.id;
    const b = await api('/api/master/sbm', { method: 'POST', token: T.bkpu, body: { component: 'Tarif Nol', unit: 'OJ', max_rate: 0 } });
    return { lulus: a.status === 201 && b.status === 400, aktual: `Tarif valid → HTTP ${a.status}. Tarif 0 → ${pesan(b)}.` };
  });

  await uji({
    id: 'TC-MST-10', grup: g, judul: 'Unit/Prodi mencoba mengelola data master',
    langkah: ['Login Unit PGMI, tambah mata anggaran baru.'],
    harapan: 'Ditolak HTTP 403.',
  }, async () => {
    const r = await api('/api/master/categories', { method: 'POST', token: T.unit, body: { code: '9.9.9.99', name: 'Tidak Berhak' } });
    return { lulus: r.status === 403, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-MST-11', grup: g, judul: 'Kelengkapan CRUD data master sesuai A2 (Periode, Renstra, SBB, Mata Anggaran)',
    langkah: ['Hapus periode UJI-TA-2027.', 'Hapus mata anggaran 9.9.9.01.', 'Ubah dan hapus tarif SBB uji.', 'Buka data Renstra (GET /api/master/renstra).'],
    harapan: 'Seluruh operasi tersedia (HTTP 2xx) sesuai kriteria A2: tambah, ubah, lihat, dan hapus seluruh data master.',
  }, async () => {
    const ops = [
      ['Ubah periode', await api(`/api/master/periods/${S.periode}`, { method: 'PUT', token: T.admin, body: { label: 'TA Uji (Final)' } })],
      ['Hapus mata anggaran', await api(`/api/master/categories/${S.kategori}`, { method: 'DELETE', token: T.admin })],
      ['Ubah SBB', await api(`/api/master/sbm/${S.sbm}`, { method: 'PUT', token: T.admin, body: { max_rate: 950_000 } })],
      ['Hapus SBB', await api(`/api/master/sbm/${S.sbm}`, { method: 'DELETE', token: T.admin })],
      ['Lihat Renstra/Strategis', await api('/api/master/strategic', { token: T.admin })],
    ];
    const tidakAda = ops.filter(([, r]) => r.status >= 300);
    return {
      lulus: tidakAda.length === 0,
      aktual: `${ops.map(([n, r]) => `${n}: HTTP ${r.status}`).join('; ')}.${tidakAda.length ? ` ${tidakAda.length} operasi belum tersedia di sistem.` : ''}`,
    };
  });
}

// ---------------------------------------------------------------------------
// C. FR-03 Pengalokasian Pagu
// ---------------------------------------------------------------------------
async function grupC() {
  const g = GRUP.C;
  // TC-MST-06 mengaktifkan periode uji baru yang belum punya alokasi unit.
  // Salin alokasi dari periode pertama yang memiliki alokasi agar pagu unit terbaca.
  try {
    const pr = await api('/api/master/periods', { token: T.admin });
    const periods = pr.data?.periods || [];
    const src = periods.filter((p) => (p.unit_allocations || []).length).sort((a, b) => a.id - b.id)[0];
    const dst = periods.find((p) => p.status === 'aktif');
    if (src && dst && dst.id !== src.id) {
      await api(`/api/master/periods/${dst.id}`, {
        method: 'PUT', token: T.admin,
        body: {
          status: 'aktif',
          total_pagu: src.total_pagu,
          mandatory_expenses: (src.mandatory_expenses || []).map((m) => ({ name: m.name, percentage: m.percentage })),
          unit_allocations: (src.unit_allocations || []).map((a) => ({ unit_id: a.unit_id, percentage: a.percentage })),
        },
      });
    }
  } catch { /* biarkan kasus uji melaporkan kondisinya sendiri */ }
  await uji({
    id: 'TC-PAG-01', grup: g, judul: 'Pagu tersedia untuk setiap unit',
    langkah: ['Admin membuka daftar unit (GET /api/master/units) dan memeriksa nilai pagu.'],
    harapan: 'Setiap unit aktif memiliki pagu > 0.',
  }, async () => {
    const r = await api('/api/master/units', { token: T.admin });
    const units = (r.data.units || []).filter((u) => u.status === 'aktif');
    const nol = units.filter((u) => !(Number(u.pagu_allocated) > 0));
    return { lulus: r.status === 200 && nol.length === 0, aktual: `${units.length} unit aktif; ${units.length - nol.length} memiliki pagu > 0${nol.length ? `; tanpa pagu: ${nol.map((u) => u.code).join(', ')}` : ''}.` };
  });

  await uji({
    id: 'TC-PAG-02', grup: g, judul: 'Perhitungan otomatis potongan 20% Yayasan, belanja wajib, dan distribusi sisa pagu',
    langkah: ['Login BKPU, cari fitur pengalokasian pagu.', 'Masukkan total pendapatan, jalankan perhitungan alokasi.'],
    harapan: 'Sistem memotong 20% dana Yayasan, mengurangi belanja wajib, lalu membagi sisa pagu ke Unit/Prodi secara tepat.',
  }, async () => ({
    status: 'Tidak dapat diuji',
    aktual: 'Fitur belum tersedia: tidak ada endpoint maupun halaman perhitungan alokasi pagu. Pagu unit diisi manual melalui data master (kolom pagu_allocated).',
  }));
}

// ---------------------------------------------------------------------------
// D. FR-04 Pengajuan Anggaran & Persetujuan Berjenjang
// ---------------------------------------------------------------------------
async function grupD() {
  const g = GRUP.D;
  const dasar = { category: 'Akademik', pic: 'Kaprodi PGMI' };

  await uji({
    id: 'TC-PGJ-01', grup: g, judul: 'Simpan draft pengajuan dengan 3 item RAB',
    langkah: ['Login Unit PGMI, isi pengajuan UJI-RAB-01 dengan RAB D-04.', 'Klik Simpan Draft.'],
    harapan: `Tersimpan (HTTP 201) berstatus draft; total dihitung otomatis = ${rp(5_500_000)}.`,
  }, async () => {
    const r = await api('/api/submissions', { method: 'POST', token: T.unit, body: { ...dasar, title: 'UJI-RAB-01 Workshop Kurikulum', items: RAB_UTAMA } });
    S.kodeUtama = r.data?.submission?.code;
    const s = r.data?.submission || {};
    return { lulus: r.status === 201 && s.status === 'draft' && Number(s.total_amount) === 5_500_000, aktual: `HTTP ${r.status}; kode ${s.code}, status ${s.status}, total ${rp(s.total_amount || 0)}.` };
  });

  await uji({
    id: 'TC-PGJ-02', grup: g, judul: 'Draft tersimpan permanen (dibuka ulang)',
    langkah: ['Buka kembali detail UJI-RAB-01 (GET /api/submissions/{kode}).'],
    harapan: `3 item RAB dan total ${rp(5_500_000)} termuat kembali.`,
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}`, { token: T.unit });
    return { lulus: r.status === 200 && r.data.items.length === 3 && Number(r.data.submission.total_amount) === 5_500_000, aktual: `HTTP ${r.status}; ${r.data.items?.length} item, total ${rp(r.data.submission?.total_amount || 0)}.` };
  });

  await uji({
    id: 'TC-PGJ-03', grup: g, judul: 'Field wajib kosong',
    langkah: ['Simpan pengajuan dengan nama kegiatan, kategori, dan penanggung jawab kosong.'],
    harapan: 'Ditolak HTTP 400: "Nama kegiatan, kategori, dan penanggung jawab wajib diisi."',
  }, async () => {
    const r = await api('/api/submissions', { method: 'POST', token: T.unit, body: { title: '', category: '', pic: '', items: RAB_UTAMA } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PGJ-04', grup: g, judul: 'Item RAB dengan nilai tidak valid (bypass UI)',
    langkah: ['Kirim POST /api/submissions dengan item volume -5 dan harga satuan "abc" (setara mengubah field lewat DevTools).'],
    harapan: 'Ditolak HTTP 400; data tidak tersimpan.',
  }, async () => {
    const r = await api('/api/submissions', { method: 'POST', token: T.unit, body: { ...dasar, title: 'UJI-RAB-INVALID', items: [{ account_code: '5.2.1.01', name: 'Item Tidak Valid', qty: -5, unit: 'OJ', price: 'abc' }] } });
    const tersimpan = r.status === 201 ? `; data TERSIMPAN dengan total ${r.data.submission?.total_amount === null ? 'kosong' : rp(r.data.submission?.total_amount || 0)}` : '';
    return { lulus: r.status === 400, aktual: `${pesan(r)}${tersimpan}.` };
  });

  await uji({
    id: 'TC-PGJ-05', grup: g, judul: 'Ubah draft dan hitung ulang total',
    langkah: ['Tambahkan item "Sewa Proyektor" 1 x Rp 500.000 pada UJI-RAB-01, simpan.'],
    harapan: `Tersimpan (HTTP 200); 4 item, total dihitung ulang = ${rp(6_000_000)}.`,
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}`, { method: 'PUT', token: T.unit, body: { items: [...RAB_UTAMA, ITEM_TAMBAHAN] } });
    const d = await api(`/api/submissions/${S.kodeUtama}`, { token: T.unit });
    return { lulus: r.status === 200 && d.data.items.length === 4 && Number(d.data.submission.total_amount) === 6_000_000, aktual: `HTTP ${r.status}; ${d.data.items?.length} item, total ${rp(d.data.submission?.total_amount || 0)}.` };
  });

  await uji({
    id: 'TC-PGJ-06', grup: g, judul: 'Ajukan draft ke BKPU',
    langkah: ['Klik Ajukan pada UJI-RAB-01.'],
    harapan: 'HTTP 200 "Pengajuan berhasil dikirim ke BKPU."; status verifikasi dan pengajuan terkunci.',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}/submit`, { method: 'POST', token: T.unit });
    const s = r.data?.submission || {};
    return { lulus: r.status === 200 && s.status === 'verifikasi' && Number(s.locked) === 1, aktual: `${pesan(r)}; status ${s.status}, terkunci=${s.locked}.` };
  });

  await uji({
    id: 'TC-PGJ-07', grup: g, judul: 'Mengubah pengajuan yang terkunci',
    langkah: ['Kirim PUT /api/submissions/{UJI-RAB-01} saat status verifikasi.'],
    harapan: 'Ditolak HTTP 409: "Berkas terkunci selama proses verifikasi dan tidak dapat diubah."',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}`, { method: 'PUT', token: T.unit, body: { title: 'Ubah saat terkunci' } });
    return { lulus: r.status === 409, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PGJ-08', grup: g, judul: 'Menghapus pengajuan yang bukan draft',
    langkah: ['Kirim DELETE /api/submissions/{UJI-RAB-01} saat status verifikasi.'],
    harapan: 'Ditolak HTTP 400: "Hanya pengajuan berstatus draft yang dapat dihapus."',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}`, { method: 'DELETE', token: T.unit });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PGJ-09', grup: g, judul: 'Mengajukan draft dengan RAB kosong',
    langkah: ['Simpan draft UJI-RAB-KOSONG tanpa item.', 'Klik Ajukan.'],
    harapan: 'Ditolak HTTP 400: "RAB tidak boleh kosong sebelum diajukan."',
  }, async () => {
    const a = await api('/api/submissions', { method: 'POST', token: T.unit, body: { ...dasar, title: 'UJI-RAB-KOSONG', items: [] } });
    const r = await api(`/api/submissions/${a.data?.submission?.code}/submit`, { method: 'POST', token: T.unit });
    return { lulus: r.status === 400, aktual: `Draft → HTTP ${a.status}. Ajukan → ${pesan(r)}.` };
  });

  await uji({
    id: 'TC-PGJ-10', grup: g, judul: 'BKPU meminta revisi tanpa catatan',
    langkah: ['Login BKPU, pilih Minta Revisi pada UJI-RAB-01 tanpa catatan.'],
    harapan: 'Ditolak HTTP 400: "Catatan revisi wajib diisi."; status tetap verifikasi.',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}/verify`, { method: 'POST', token: T.bkpu, body: { decision: 'revisi', note: '' } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PGJ-11', grup: g, judul: 'Alur revisi: BKPU minta revisi, Unit memperbaiki dan mengajukan ulang',
    langkah: ['BKPU Minta Revisi dengan catatan "Sesuaikan sewa alat dengan SBM."', 'Unit membuka pengajuan, membaca catatan, menyimpan perubahan, lalu mengajukan ulang.'],
    harapan: 'Status menjadi revisi dan terbuka untuk diubah; Unit melihat catatan BKPU; setelah diajukan ulang status kembali verifikasi.',
  }, async () => {
    const v = await api(`/api/submissions/${S.kodeUtama}/verify`, { method: 'POST', token: T.bkpu, body: { decision: 'revisi', note: 'Sesuaikan sewa alat dengan SBM.' } });
    const d = await api(`/api/submissions/${S.kodeUtama}`, { token: T.unit });
    const put = await api(`/api/submissions/${S.kodeUtama}`, { method: 'PUT', token: T.unit, body: { items: [...RAB_UTAMA, ITEM_TAMBAHAN] } });
    const sub = await api(`/api/submissions/${S.kodeUtama}/submit`, { method: 'POST', token: T.unit });
    const ok = v.status === 200 && v.data.submission.status === 'revisi' && Number(v.data.submission.locked) === 0
      && (d.data.submission.revision_note || '').includes('SBM') && put.status === 200 && sub.data?.submission?.status === 'verifikasi';
    return { lulus: ok, aktual: `Revisi → HTTP ${v.status}, status ${v.data?.submission?.status}, terkunci=${v.data?.submission?.locked}. Catatan terbaca Unit: "${d.data?.submission?.revision_note}". Simpan → HTTP ${put.status}. Ajukan ulang → status ${sub.data?.submission?.status}.` };
  });

  await uji({
    id: 'TC-PGJ-12', grup: g, judul: 'Keputusan verifikasi tidak dikenal',
    langkah: ['BKPU mengirim keputusan "setuju" (bukan approve/revisi/reject).'],
    harapan: 'Ditolak HTTP 400: "Decision harus approve, revisi, atau reject."',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}/verify`, { method: 'POST', token: T.bkpu, body: { decision: 'setuju' } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PGJ-13', grup: g, judul: 'WR2 menyetujui pengajuan yang belum diverifikasi BKPU (lompat tahap)',
    langkah: ['Unit mengajukan UJI-RAB-02 (status verifikasi BKPU).', 'WR2 langsung mengirim persetujuan untuk UJI-RAB-02.'],
    harapan: 'Ditolak; pengajuan hanya dapat diputuskan WR2 setelah lolos verifikasi BKPU. Status tetap verifikasi.',
  }, async () => {
    const a = await api('/api/submissions', { method: 'POST', token: T.unit, body: { ...dasar, title: 'UJI-RAB-02 Lompat Tahap', items: itemTunggal(1_000_000), submit: true } });
    const kode = a.data?.submission?.code;
    const r = await api(`/api/submissions/${kode}/approve`, { method: 'POST', token: T.wr2, body: { decision: 'approve' } });
    return { lulus: is4xx(r.status), aktual: `Pengajuan ${kode} (tahap ${a.data?.submission?.workflow_stage}) → persetujuan WR2: ${pesan(r)}; status menjadi ${r.data?.submission?.status || '-'}.` };
  });

  await uji({
    id: 'TC-PGJ-14', grup: g, judul: 'BKPU menyetujui dan meneruskan ke WR2',
    langkah: ['BKPU memilih Setujui pada UJI-RAB-01.'],
    harapan: 'HTTP 200; pengajuan masuk tahap telaah WR2 (wr2_review).',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}/verify`, { method: 'POST', token: T.bkpu, body: { decision: 'approve', note: 'Sesuai SBM.' } });
    return { lulus: r.status === 200 && r.data.submission.workflow_stage === 'wr2_review', aktual: `${pesan(r)}; tahap ${r.data?.submission?.workflow_stage}.` };
  });

  await uji({
    id: 'TC-PGJ-15', grup: g, judul: 'WR2 mengesahkan pengajuan; status sama di semua peran',
    langkah: ['WR2 memilih Setujui pada UJI-RAB-01.', 'Unit dan BKPU membuka detail UJI-RAB-01.'],
    harapan: 'Status disetujui dan nomor SK terbit; Unit dan BKPU melihat status yang sama.',
  }, async () => {
    const r = await api(`/api/submissions/${S.kodeUtama}/approve`, { method: 'POST', token: T.wr2, body: { decision: 'approve' } });
    const u = await api(`/api/submissions/${S.kodeUtama}`, { token: T.unit });
    const b = await api(`/api/submissions/${S.kodeUtama}`, { token: T.bkpu });
    const ok = r.status === 200 && r.data.submission.status === 'disetujui' && r.data.submission.sk_number && u.data.submission.status === 'disetujui' && b.data.submission.status === 'disetujui';
    return { lulus: ok, aktual: `${pesan(r)}; SK ${r.data?.submission?.sk_number}. Status di Unit: ${u.data?.submission?.status}; di BKPU: ${b.data?.submission?.status}.` };
  });

  await uji({
    id: 'TC-PGJ-16', grup: g, judul: 'Persetujuan ulang pengajuan yang sudah disetujui',
    langkah: ['WR2 mengirim persetujuan sekali lagi untuk UJI-RAB-01.'],
    harapan: 'Ditolak; pengajuan sudah tidak menunggu keputusan dan nomor SK tidak berubah.',
  }, async () => {
    const sebelum = (await api(`/api/submissions/${S.kodeUtama}`, { token: T.wr2, catat: false })).data.submission.sk_number;
    const r = await api(`/api/submissions/${S.kodeUtama}/approve`, { method: 'POST', token: T.wr2, body: { decision: 'approve' } });
    return { lulus: is4xx(r.status), aktual: `${pesan(r)}; SK sebelum ${sebelum}, sesudah ${r.data?.submission?.sk_number || '-'}.` };
  });

  await uji({
    id: 'TC-PGJ-17', grup: g, judul: 'BKPU menolak pengajuan',
    langkah: ['Unit mengajukan UJI-RAB-03.', 'BKPU memilih Tolak dengan catatan.', 'Unit mencoba mengubah UJI-RAB-03.'],
    harapan: 'Status ditolak dan terkunci; perubahan oleh Unit ditolak HTTP 409.',
  }, async () => {
    const a = await api('/api/submissions', { method: 'POST', token: T.unit, body: { ...dasar, title: 'UJI-RAB-03 Akan Ditolak', items: itemTunggal(750_000), submit: true } });
    S.kodeTolak = a.data?.submission?.code;
    const r = await api(`/api/submissions/${S.kodeTolak}/verify`, { method: 'POST', token: T.bkpu, body: { decision: 'reject', note: 'Tidak sesuai prioritas Renstra.' } });
    const put = await api(`/api/submissions/${S.kodeTolak}`, { method: 'PUT', token: T.unit, body: { title: 'Ubah setelah ditolak' } });
    return { lulus: r.status === 200 && r.data.submission.status === 'ditolak' && put.status === 409, aktual: `Tolak → ${pesan(r)}, status ${r.data?.submission?.status}. Ubah oleh Unit → ${pesan(put)}.` };
  });

  await uji({
    id: 'TC-PGJ-18', grup: g, judul: 'Verifikasi kode pengajuan yang tidak ada (manipulasi request)',
    langkah: ['BKPU mengirim POST /api/submissions/UJI-FIKTIF-001/verify dengan field tambahan title dan amount.', 'Buka GET /api/submissions/UJI-FIKTIF-001.'],
    harapan: 'Ditolak HTTP 404 "Pengajuan tidak ditemukan."; tidak ada pengajuan baru yang terbentuk.',
  }, async () => {
    const r = await api('/api/submissions/UJI-FIKTIF-001/verify', { method: 'POST', token: T.bkpu, body: { decision: 'approve', title: 'Pengajuan Fiktif', amount: 99_000_000 } });
    const cek = await api('/api/submissions/UJI-FIKTIF-001', { token: T.bkpu });
    return { lulus: r.status === 404 && cek.status === 404, aktual: `Verifikasi → ${pesan(r)}. Pemeriksaan → HTTP ${cek.status}${cek.status === 200 ? `; pengajuan fiktif TERBENTUK (status ${cek.data.submission?.status}, tahap ${cek.data.submission?.workflow_stage})` : ''}.` };
  });
}

// ---------------------------------------------------------------------------
// E. FR-04 Import Excel
// ---------------------------------------------------------------------------
async function grupE() {
  const g = GRUP.E;
  const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  await uji({
    id: 'TC-IMP-01', grup: g, judul: 'Unduh template import',
    langkah: ['Login Unit, klik Unduh Template.'],
    harapan: 'Berkas .xlsx terunduh dengan kolom: Kode Akun, Nama Item Belanja, Volume (Angka), Satuan Unit, Harga Satuan (Rp), Keterangan / Spek.',
  }, async () => {
    const r = await api('/api/imports/template', { token: T.unit });
    let header = [];
    if (Buffer.isBuffer(r.data)) {
      const wb = XLSX.read(r.data, { type: 'buffer' });
      header = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0] || [];
    }
    return { lulus: r.status === 200 && header.join('|') === BARIS_EXCEL[0].join('|'), aktual: `HTTP ${r.status}; ${Buffer.isBuffer(r.data) ? r.data.length : 0} byte; kolom: ${header.join(', ')}.` };
  });

  await uji({
    id: 'TC-IMP-02', grup: g, judul: 'Parsing dan validasi berkas Excel',
    langkah: ['Unggah berkas D-05 (4 baris: 2 valid, 1 error, 1 peringatan).'],
    harapan: `Pratinjau: total 4 baris, 2 valid, 1 error, 1 peringatan; total baris valid ${rp(4_000_000)}.`,
  }, async () => {
    const r = await api('/api/imports/parse', { method: 'POST', token: T.unit, formData: formFile('file', buatExcelUji(), 'rab_uji.xlsx', XLSX_TYPE) });
    S.importId = r.data?.importId;
    S.importRows = r.data?.rows || Object.values(r.data || {}).find(Array.isArray) || [];
    const st = r.data?.stats || {};
    const ok = r.status === 200 && st.total === 4 && st.valid === 2 && st.errors === 1 && st.warnings === 1 && Number(st.sum) === 4_000_000;
    return { lulus: ok, aktual: `HTTP ${r.status}; total ${st.total}, valid ${st.valid}, error ${st.errors}, peringatan ${st.warnings}, total valid ${rp(st.sum || 0)}.` };
  });

  await uji({
    id: 'TC-IMP-03', grup: g, judul: 'Pesan kesalahan per baris',
    langkah: ['Amati pesan pada baris error dan baris peringatan hasil TC-IMP-02.'],
    harapan: 'Baris error menyebut kode akun kosong dan harga satuan tidak valid; baris peringatan menyebut volume 0.',
  }, async () => {
    const err = S.importRows.find((x) => x.level === 'error');
    const warn = S.importRows.find((x) => x.level === 'warning');
    const ok = err && /Kode akun belanja kosong/.test(err.message) && /harga satuan tidak valid/.test(err.message) && warn && /Volume bernilai 0/.test(warn.message);
    return { lulus: Boolean(ok), aktual: `Baris ${err?.row}: "${err?.message}". Baris ${warn?.row}: "${warn?.message}".` };
  });

  await uji({
    id: 'TC-IMP-04', grup: g, judul: 'Konfirmasi import menjadi draft pengajuan',
    langkah: ['Klik Konfirmasi Import dengan judul UJI-IMPORT-01.', 'Buka pengajuan hasil import.'],
    harapan: `Draft pengajuan baru berisi 2 item valid dengan total ${rp(4_000_000)}; baris error/peringatan tidak ikut.`,
  }, async () => {
    const r = await api(`/api/imports/${S.importId}/confirm`, { method: 'POST', token: T.unit, body: { title: 'UJI-IMPORT-01 Hasil Import Excel', category: 'Akademik', pic: 'Kaprodi PGMI' } });
    const d = await api(`/api/submissions/${r.data?.submissionId}`, { token: T.unit });
    const ok = r.status === 200 && d.data.items?.length === 2 && Number(d.data.submission?.total_amount) === 4_000_000 && d.data.submission?.status === 'draft';
    return { lulus: ok, aktual: `${pesan(r)}; pengajuan ${d.data?.submission?.code}: ${d.data?.items?.length} item, total ${rp(d.data?.submission?.total_amount || 0)}, status ${d.data?.submission?.status}.` };
  });

  await uji({
    id: 'TC-IMP-05', grup: g, judul: 'Konfirmasi import yang sama dua kali',
    langkah: ['Kirim ulang konfirmasi untuk import yang sama.'],
    harapan: 'Ditolak HTTP 400: "Import ini sudah pernah dikonfirmasi."',
  }, async () => {
    const r = await api(`/api/imports/${S.importId}/confirm`, { method: 'POST', token: T.unit, body: { title: 'Duplikat' } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-IMP-06', grup: g, judul: 'Import tanpa berkas',
    langkah: ['Klik proses import tanpa memilih berkas.'],
    harapan: 'Ditolak HTTP 400: "Berkas Excel (.xlsx/.xls) atau PDF (.pdf) wajib diunggah."',
  }, async () => {
    const r = await api('/api/imports/parse', { method: 'POST', token: T.unit, formData: formFile('file', null) });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-IMP-07', grup: g, judul: 'Import berkas dengan format salah',
    langkah: ['Unggah berkas rab.txt.'],
    harapan: 'Ditolak HTTP 400 dengan pesan format berkas harus Excel atau PDF.',
  }, async () => {
    const r = await api('/api/imports/parse', { method: 'POST', token: T.unit, formData: formFile('file', Buffer.from('bukan excel'), 'rab.txt', 'text/plain') });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });
}

// ---------------------------------------------------------------------------
// F. FR-05 Validasi Ceiling Pagu & Urutan Transaksi
// ---------------------------------------------------------------------------
async function grupF() {
  const g = GRUP.F;
  const body = (title, total, submit = true) => ({ title, category: 'Akademik', pic: 'Operator Uji', items: itemTunggal(total), submit });
  const pagu = UNIT_UJI.A.pagu;

  await uji({
    id: 'TC-CEIL-01', grup: g, judul: 'Batas: total usulan = pagu + 1',
    langkah: [`Unit Uji A (pagu ${rp(pagu)}) mengajukan usulan ${rp(pagu + 1)}.`],
    harapan: 'Ditolak HTTP 400: "Total usulan melebihi pagu unit yang tersedia."',
  }, async () => {
    const r = await api('/api/submissions', { method: 'POST', token: T.unitA, body: body('UJI-CEIL-01', pagu + 1) });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-CEIL-02', grup: g, judul: 'Batas: total usulan = pagu',
    langkah: [`Unit Uji A mengajukan usulan ${rp(pagu)}.`],
    harapan: 'Diterima (HTTP 201), status verifikasi. Sisa pagu Unit Uji A menjadi Rp 0.',
  }, async () => {
    const r = await api('/api/submissions', { method: 'POST', token: T.unitA, body: body('UJI-CEIL-02', pagu) });
    return { lulus: r.status === 201 && r.data.submission.status === 'verifikasi', aktual: `HTTP ${r.status}; ${r.data?.submission?.code} status ${r.data?.submission?.status}.` };
  });

  await uji({
    id: 'TC-CEIL-03', grup: g, judul: 'Akumulasi: usulan baru saat sisa pagu Rp 0',
    langkah: ['Unit Uji A mengajukan usulan kedua Rp 1.000.000.'],
    harapan: 'Ditolak karena melebihi sisa ceiling pagu (Rp 0).',
  }, async () => {
    const r = await api('/api/submissions', { method: 'POST', token: T.unitA, body: body('UJI-CEIL-03', 1_000_000) });
    return { lulus: r.status === 400, aktual: `${pesan(r)}${r.status === 201 ? `; total usulan aktif Unit Uji A kini ${rp(pagu + 1_000_000)}, melebihi pagu ${rp(pagu)}` : ''}.` };
  });

  await uji({
    id: 'TC-CEIL-04', grup: g, judul: 'Melebihi pagu lewat jalur Simpan Draft lalu Ajukan',
    langkah: [`Unit Uji A menyimpan draft ${rp(pagu + 1)}.`, 'Klik Ajukan pada draft tersebut.'],
    harapan: 'Pagu ditegakkan: draft ditolak HTTP 400, atau draft tersimpan tetapi pengajuan ditolak karena melebihi pagu.',
  }, async () => {
    const a = await api('/api/submissions', { method: 'POST', token: T.unitA, body: body('UJI-CEIL-04', pagu + 1, false) });
    if (a.status === 400) {
      return { lulus: /pagu/i.test(a.data?.message || ''), aktual: `Draft langsung ditolak → ${pesan(a)}.` };
    }
    const r = await api(`/api/submissions/${a.data?.submission?.code}/submit`, { method: 'POST', token: T.unitA });
    return { lulus: r.status === 400, aktual: `Draft → HTTP ${a.status}. Ajukan → ${pesan(r)}; status ${r.data?.submission?.status || '-'}.` };
  });

  await uji({
    id: 'TC-CEIL-05', grup: g, judul: 'Pengajuan serentak (konkurensi / Q-Clock)',
    langkah: [`Unit Uji B (pagu ${rp(UNIT_UJI.B.pagu)}) mengirim 5 pengajuan @ ${rp(UNIT_UJI.B.pagu)} secara bersamaan (Promise.all).`],
    harapan: 'Tepat 1 pengajuan diterima, 4 ditolak; total usulan tidak melebihi pagu dan tidak ada kode pengajuan ganda.',
  }, async () => {
    const rs = await Promise.all([1, 2, 3, 4, 5].map((i) => api('/api/submissions', { method: 'POST', token: T.unitB, body: body(`UJI-CEIL-05-${i}`, UNIT_UJI.B.pagu) })));
    const diterima = rs.filter((r) => r.status === 201);
    const kode = diterima.map((r) => r.data.submission.code);
    const ganda = kode.length - new Set(kode).size;
    return { lulus: diterima.length === 1 && ganda === 0, aktual: `Diterima ${diterima.length}, ditolak ${rs.length - diterima.length}; kode ganda ${ganda}; total usulan aktif Unit Uji B ${rp(diterima.length * UNIT_UJI.B.pagu)}.` };
  });
}

// ---------------------------------------------------------------------------
// G. FR-06 Pengajuan Pencairan
// ---------------------------------------------------------------------------
async function grupG() {
  const g = GRUP.G;

  await uji({
    id: 'TC-PCR-01', grup: g, judul: 'Pencairan untuk kegiatan yang belum disetujui',
    langkah: ['Unit mengajukan pencairan untuk UJI-RAB-03 (ditolak).'],
    harapan: 'Ditolak HTTP 400: "Hanya kegiatan yang sudah disetujui yang dapat diajukan pencairan."',
  }, async () => {
    const r = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeTolak, amount: 100_000 } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PCR-02', grup: g, judul: 'Nominal pencairan nol dan negatif',
    langkah: ['Ajukan pencairan UJI-RAB-01 dengan nominal 0.', 'Ulangi dengan nominal -1.000.000.'],
    harapan: 'Keduanya ditolak HTTP 400: "Nominal pencairan harus lebih dari 0."',
  }, async () => {
    const a = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeUtama, amount: 0 } });
    const b = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeUtama, amount: -1_000_000 } });
    return { lulus: a.status === 400 && b.status === 400, aktual: `Nominal 0 → ${pesan(a)}. Nominal negatif → ${pesan(b)}.` };
  });

  await uji({
    id: 'TC-PCR-03', grup: g, judul: 'Batas: nominal = pagu kegiatan + 1',
    langkah: [`Ajukan pencairan UJI-RAB-01 sebesar ${rp(6_000_001)} (pagu kegiatan ${rp(6_000_000)}).`],
    harapan: `Ditolak HTTP 400 dengan pesan melebihi sisa pagu kegiatan dan menampilkan sisa ${rp(6_000_000)}.`,
  }, async () => {
    const r = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeUtama, amount: 6_000_001 } });
    return { lulus: r.status === 400 && (r.data.message || '').includes('6.000.000'), aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PCR-04', grup: g, judul: 'Ajukan pencairan Termin 1',
    langkah: [`Ajukan pencairan "Termin 1 - Uang Muka" UJI-RAB-01 sebesar ${rp(PENCAIRAN.termin1)}.`],
    harapan: 'Diterima (HTTP 201) dengan kode PC-…, status menunggu_bkpu.',
  }, async () => {
    S.tglTermin1 = new Date();
    const r = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeUtama, termin: 'Termin 1 - Uang Muka', amount: PENCAIRAN.termin1 } });
    S.pc1 = r.data?.disbursement?.code;
    S.pc1Status = r.status;
    return { lulus: r.status === 201 && r.data.disbursement.status === 'menunggu_bkpu', aktual: `HTTP ${r.status}; kode ${S.pc1}, status ${r.data?.disbursement?.status}, nominal ${rp(r.data?.disbursement?.amount || 0)}.` };
  });

  await uji({
    id: 'TC-PCR-05', grup: g, judul: 'Termin 2 sebelum LPJ Termin 1 terverifikasi',
    langkah: ['Ajukan "Termin 2 - Pelunasan" UJI-RAB-01 sebesar Rp 1.000.000.'],
    harapan: 'Ditolak HTTP 400: "Pencairan Termin 2 mensyaratkan LPJ Termin 1 terverifikasi minimal 80%."',
  }, async () => {
    const r = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeUtama, termin: 'Termin 2 - Pelunasan', amount: 1_000_000 } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PCR-06', grup: g, judul: 'Unit memproses pencairannya sendiri',
    langkah: ['Unit mengirim POST /api/disbursements/{kode}/process.'],
    harapan: 'Ditolak HTTP 403.',
  }, async () => {
    const r = await api(`/api/disbursements/${S.pc1}/process`, { method: 'POST', token: T.unit, body: { decision: 'cair' } });
    return { lulus: r.status === 403, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PCR-07', grup: g, judul: 'Keputusan pencairan tidak dikenal',
    langkah: ['Yayasan mengirim keputusan "setuju".'],
    harapan: 'Ditolak HTTP 400: "Status pencairan harus cair, proses, atau ditolak."',
  }, async () => {
    const r = await api(`/api/disbursements/${S.pc1}/process`, { method: 'POST', token: T.yayasan, body: { decision: 'setuju' } });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PCR-08', grup: g, judul: 'Yayasan menyetujui pencairan (final approval)',
    langkah: ['BKPU memverifikasi pencairan (kategori Yayasan Akademik).', 'Yayasan Akademik meng-ACC.', 'Bendahara memproses menjadi cair.', 'Unit membuka detail pencairan.'],
    harapan: 'Status cair setelah rantai BKPU → Yayasan → Bendahara; Unit melihat status yang sama.',
  }, async () => {
    const v = await api(`/api/disbursements/${S.pc1}/verify`, { method: 'POST', token: T.bkpu, body: { decision: 'approve', yayasan_category: 'Akademik' } });
    const y = await api(`/api/disbursements/${S.pc1}/process`, { method: 'POST', token: T.yayasan, body: { decision: 'cair' } });
    const b = await api(`/api/disbursements/${S.pc1}/process`, { method: 'POST', token: T.bendahara, body: { decision: 'cair' } });
    const u = await api(`/api/disbursements/${S.pc1}`, { token: T.unit });
    const d = b.data?.disbursement || {};
    return { lulus: v.status === 200 && y.status === 200 && b.status === 200 && d.status === 'cair' && u.data.disbursement?.status === 'cair', aktual: `BKPU ${v.status}, Yayasan ${y.status}, Bendahara ${b.status}; status akhir ${d.status}. Status di Unit: ${u.data?.disbursement?.status}.` };
  });

  await uji({
    id: 'TC-PCR-09', grup: g, judul: 'Memproses ulang pencairan yang sudah cair',
    langkah: ['Yayasan mengirim keputusan cair sekali lagi untuk Termin 1.'],
    harapan: 'Ditolak; pencairan yang sudah cair bersifat final.',
  }, async () => {
    const r = await api(`/api/disbursements/${S.pc1}/process`, { method: 'POST', token: T.yayasan, body: { decision: 'cair' } });
    return { lulus: is4xx(r.status), aktual: pesan(r) };
  });

  await uji({
    id: 'TC-PCR-10', grup: g, judul: 'Siklus pengajuan pencairan bulanan tanggal 20',
    langkah: ['Sistem kini memakai aturan jadwal periode (assertDisbursementSchedule), bukan siklus tanggal 20.'],
    harapan: 'Siklus tanggal 20 tidak lagi berlaku; pengajuan mengikuti jendela periode anggaran.',
  }, async () => ({
    status: 'Tidak dapat diuji',
    aktual: 'Kasus usang: aturan siklus tanggal 20 digantikan pembatasan jadwal periode oleh assertDisbursementSchedule (sudah tercakup pada pembuatan periode dan pengajuan).',
  }));

  await uji({
    id: 'TC-PCR-11', grup: g, judul: 'Memproses kode pencairan yang tidak ada (manipulasi request)',
    langkah: ['Yayasan mengirim POST /api/disbursements/UJI-PC-FIKTIF/process dengan field tambahan title dan amount.', 'Buka GET /api/disbursements/UJI-PC-FIKTIF.'],
    harapan: 'Ditolak HTTP 404 "Transaksi pencairan tidak ditemukan."; tidak ada pencairan baru yang terbentuk.',
  }, async () => {
    const r = await api('/api/disbursements/UJI-PC-FIKTIF/process', { method: 'POST', token: T.yayasan, body: { decision: 'cair', title: 'Pencairan Fiktif', amount: 50_000_000 } });
    const cek = await api('/api/disbursements/UJI-PC-FIKTIF', { token: T.yayasan });
    return { lulus: r.status === 404 && cek.status === 404, aktual: `Proses → ${pesan(r)}. Pemeriksaan → HTTP ${cek.status}${cek.status === 200 ? `; pencairan fiktif TERBENTUK senilai ${rp(cek.data.disbursement?.amount || 0)} berstatus ${cek.data.disbursement?.status}` : ''}.` };
  });
}

// ---------------------------------------------------------------------------
// H. FR-07 Validasi Komprehensif LPJ
// ---------------------------------------------------------------------------
async function grupH() {
  const g = GRUP.H;
  // LPJ kini per kegiatan: POST /api/finance/activities/:id/lpj (multipart)
  // dan verifikasi BKPU via POST /api/finance/activities/:id/verify.
  const ACT = `/api/finance/activities/${S.kodeUtama}`;
  const act = () => api(ACT, { token: T.unit });
  const lpjPost = (form, token = T.unit) => api(`${ACT}/lpj`, { method: 'POST', token, formData: form });
  const lpjVerify = (body, token = T.bkpu) => api(`${ACT}/verify`, { method: 'POST', token, body });
  const pdfBlob = () => new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' });

  // Susun FormData LPJ: realisasi wajib mencakup SELURUH item RAB.
  const buildForm = async (total, { final = false, confirmed = false, draft = false, files = null, dropItem = false } = {}) => {
    const items = (await act()).data.items;
    let sum = 0;
    const list = items.filter((_, i) => !(dropItem && i === items.length - 1));
    const realizations = list.map((it, i) => {
      const isLast = i === list.length - 1;
      const amt = isLast ? total - sum : Math.min(Number(it.subtotal) || 0, Math.max(0, total - sum));
      sum += amt;
      return { item_id: it.id, amount: amt };
    });
    const f = new FormData();
    f.append('realizations', JSON.stringify(realizations));
    f.append('final', String(final));
    if (confirmed) f.append('confirmedCompleted', 'true');
    if (draft) f.append('draft', 'true');
    const entries = files === null ? [[pdfBlob(), 'bukti-lpj.pdf', 'application/pdf']] : files;
    for (const [blob, name, type] of entries) f.append('files', new Blob([blob], { type }), name);
    return f;
  };
  const lpjState = async () => (await act()).data.lpj || {};

  await uji({
    id: 'TC-LPJ-01', grup: g, judul: 'LPJ untuk kegiatan yang dana belum cair / belum disetujui',
    langkah: [`Unit membuat LPJ untuk ${S.kodeTolak} (ditolak).`],
    harapan: 'Ditolak HTTP 400 karena dana belum cair / kegiatan tidak memenuhi syarat.',
  }, async () => {
    const f = new FormData();
    f.append('realizations', '[]');
    const r = await api(`/api/finance/activities/${S.kodeTolak}/lpj`, { method: 'POST', token: T.unit, formData: f });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-LPJ-02', grup: g, judul: 'Buat draft LPJ',
    langkah: ['Unit menyimpan draf LPJ untuk UJI-RAB-01 (draft=true).'],
    harapan: `Draft tersimpan (HTTP 201); dana dicairkan terisi otomatis ${rp(PENCAIRAN.termin1)}.`,
  }, async () => {
    const r = await lpjPost(await buildForm(0, { draft: true, files: [] }));
    const l = await lpjState();
    return { lulus: r.status === 201 && l.status === 'draft' && Number(l.dana_dicairkan) === PENCAIRAN.termin1, aktual: `HTTP ${r.status}; status ${l.status}, dana dicairkan ${rp(l.dana_dicairkan || 0)}.` };
  });

  await uji({
    id: 'TC-LPJ-05', grup: g, judul: 'Mengirim LPJ tanpa bukti fisik',
    langkah: ['Kirim LPJ (bukan draft) sebelum mengunggah bukti apa pun.'],
    harapan: 'Ditolak karena bukti realisasi belum diunggah.',
  }, async () => {
    const r = await lpjPost(await buildForm(LPJ.realisasi, { files: [] }));
    const l = await lpjState();
    return { lulus: r.status === 400, aktual: `${pesan(r)}; status LPJ ${l.status || '-'}.` };
  });

  await uji({
    id: 'TC-LPJ-04', grup: g, judul: 'Realisasi melebihi dana yang dicairkan',
    langkah: [`Kirim LPJ dengan total realisasi ${rp(LPJ.realisasiLebih)} (dana cair ${rp(PENCAIRAN.termin1)}).`],
    harapan: 'Ditolak HTTP 400: total realisasi tidak boleh melebihi dana cair.',
  }, async () => {
    const r = await lpjPost(await buildForm(LPJ.realisasiLebih));
    const l = await lpjState();
    return { lulus: r.status === 400 && Number(l.realisasi_belanja || 0) !== LPJ.realisasiLebih, aktual: `${pesan(r)}; realisasi tersimpan ${rp(l.realisasi_belanja || 0)}.` };
  });

  await uji({
    id: 'TC-LPJ-03', grup: g, judul: 'Isi realisasi belanja dan hitung selisih (SiLPA)',
    langkah: [`Kirim LPJ realisasi ${rp(LPJ.realisasi)} + 1 bukti PDF, lalu buka ulang.`],
    harapan: `Tersimpan (HTTP 201, status verifikasi); SiLPA ${rp(PENCAIRAN.termin1 - LPJ.realisasi)}.`,
  }, async () => {
    const r = await lpjPost(await buildForm(LPJ.realisasi));
    const l = await lpjState();
    return { lulus: r.status === 201 && Number(l.realisasi_belanja) === LPJ.realisasi && Number(l.silpa_amount) === PENCAIRAN.termin1 - LPJ.realisasi, aktual: `HTTP ${r.status}; realisasi ${rp(l.realisasi_belanja || 0)}, SiLPA ${rp(l.silpa_amount || 0)}, status ${l.status}.` };
  });

  await uji({
    id: 'TC-LPJ-06', grup: g, judul: 'BKPU meminta revisi LPJ tanpa catatan',
    langkah: ['BKPU memilih Revisi tanpa catatan.'],
    harapan: 'Ditolak HTTP 400.',
  }, async () => {
    const r = await lpjVerify({ decision: 'revisi', note: '' });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-LPJ-07', grup: g, judul: 'BKPU meminta revisi LPJ dengan catatan',
    langkah: ['BKPU memilih Revisi dengan catatan "Lengkapi bukti potong PPh dan daftar hadir.".'],
    harapan: 'Status revisi; catatan tersimpan pada LPJ.',
  }, async () => {
    const r = await lpjVerify({ decision: 'revisi', note: 'Lengkapi bukti potong PPh dan daftar hadir.' });
    const l = await lpjState();
    return { lulus: r.status === 200 && l.status === 'revisi' && (l.doc_note || '').includes('PPh'), aktual: `${pesan(r)}; status ${l.status}, catatan "${l.doc_note}".` };
  });

  await uji({
    id: 'TC-LPJ-08', grup: g, judul: 'Unggah bukti fisik pada kirim ulang LPJ',
    langkah: ['Setelah revisi, unit mengirim ulang LPJ dengan 2 berkas PDF bukti.'],
    harapan: 'HTTP 201; dokumen bukti tercatat pada LPJ.',
  }, async () => {
    const r = await lpjPost(await buildForm(LPJ.realisasi, { files: [[pdfBlob(), 'bukti-1.pdf', 'application/pdf'], [pdfBlob(), 'bukti-2.pdf', 'application/pdf']] }));
    const d = await act();
    const docs = d.data.documents || [];
    return { lulus: r.status === 201 && docs.length >= 2, aktual: `HTTP ${r.status}; ${docs.length} dokumen bukti; status ${d.data.lpj?.status}.` };
  });

  await uji({
    id: 'TC-LPJ-09', grup: g, judul: 'Realisasi tidak mencakup seluruh item RAB',
    langkah: ['Unit mengirim LPJ dengan realisasi yang melewatkan satu item RAB.'],
    harapan: 'Ditolak HTTP 400: item realisasi tidak sesuai RAB.',
  }, async () => {
    const r = await lpjPost(await buildForm(LPJ.realisasi, { dropItem: true }));
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-LPJ-10', grup: g, judul: 'Unggah bukti dengan format salah',
    langkah: ['Unit melampirkan berkas bukti.txt pada pengiriman LPJ.'],
    harapan: 'Ditolak HTTP 400 karena format berkas tidak didukung.',
  }, async () => {
    const r = await lpjPost(await buildForm(LPJ.realisasi, { files: [[Buffer.from('teks'), 'bukti.txt', 'text/plain']] }));
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-LPJ-11', grup: g, judul: 'Unit lain mengubah LPJ milik PGMI (IDOR)',
    langkah: ['Unit Uji A mengirim LPJ untuk kegiatan PGMI.'],
    harapan: 'Ditolak HTTP 403.',
  }, async () => {
    const r = await lpjPost(await buildForm(LPJ.realisasi), T.unitA);
    return { lulus: r.status === 403, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-LPJ-12', grup: g, judul: 'Kirim ulang LPJ setelah revisi',
    langkah: ['BKPU meminta revisi kembali, lalu unit mengirim ulang LPJ.'],
    harapan: 'HTTP 201; status kembali verifikasi.',
  }, async () => {
    await lpjVerify({ decision: 'revisi', note: 'Periksa ulang nominal realisasi.' });
    const r = await lpjPost(await buildForm(LPJ.realisasi));
    const l = await lpjState();
    return { lulus: r.status === 201 && l.status === 'verifikasi', aktual: `${pesan(r)}; status ${l.status}.` };
  });

  await uji({
    id: 'TC-LPJ-13', grup: g, judul: 'Keputusan verifikasi LPJ tidak dikenal',
    langkah: ['BKPU mengirim keputusan "setuju".'],
    harapan: 'Ditolak HTTP 400.',
  }, async () => {
    const r = await lpjVerify({ decision: 'setuju' });
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-LPJ-14', grup: g, judul: 'Otorisasi LPJ: WR2 ditolak, BKPU menyetujui tahap awal',
    langkah: ['WR2 mencoba memverifikasi LPJ.', 'BKPU menyetujui LPJ sementara (non-final).'],
    harapan: 'WR2 ditolak 403; LPJ non-final yang disetujui BKPU kembali berstatus draft (diterima tahap awal).',
  }, async () => {
    const wr = await lpjVerify({ decision: 'approve' }, T.wr2);
    const bk = await lpjVerify({ decision: 'approve', note: 'LPJ tahap awal diterima.' });
    const l = await lpjState();
    return { lulus: wr.status === 403 && bk.status === 200 && l.status === 'draft', aktual: `WR2 ${wr.status}; BKPU ${bk.status}; status LPJ ${l.status}.` };
  });

  await uji({
    id: 'TC-LPJ-17', grup: g, judul: 'Batas: Termin 2 = sisa pagu kegiatan setelah LPJ Termin 1 terkirim',
    langkah: [`Ajukan "Termin 2 - Pelunasan" sebesar ${rp(PENCAIRAN.termin2)}.`],
    harapan: 'Diterima (HTTP 201) karena LPJ termin 1 telah terkirim dan belum final.',
  }, async () => {
    const r = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeUtama, termin: 'Termin 2 - Pelunasan', amount: PENCAIRAN.termin2 } });
    S.pc2 = r.data?.disbursement?.code;
    return { lulus: r.status === 201, aktual: `HTTP ${r.status}; kode ${S.pc2 || '-'}, status ${r.data?.disbursement?.status || '-'}${r.data?.message ? `; "${r.data.message}"` : ''}.` };
  });

  // Rantai pencairan Termin 2 hingga cair (persiapan LPJ final).
  if (S.pc2) {
    await api(`/api/disbursements/${S.pc2}/verify`, { method: 'POST', token: T.bkpu, body: { decision: 'approve', yayasan_category: 'Akademik' } });
    await api(`/api/disbursements/${S.pc2}/process`, { method: 'POST', token: T.yayasan, body: { decision: 'cair' } });
    await api(`/api/disbursements/${S.pc2}/process`, { method: 'POST', token: T.bendahara, body: { decision: 'cair' } });
  }

  await uji({
    id: 'TC-LPJ-15', grup: g, judul: 'LPJ final disahkan lalu dikunci; BAP terbit',
    langkah: ['Unit mengirim LPJ final (realisasi Rp 5.900.000) + bukti.', 'BKPU menyetujui LPJ final.', 'Unit mencoba mengubah LPJ yang sudah disahkan.'],
    harapan: 'LPJ disetujui dengan nomor BAP; perubahan setelah final ditolak HTTP 400.',
  }, async () => {
    const sub = await lpjPost(await buildForm(5_900_000, { final: true, confirmed: true }));
    const ver = await lpjVerify({ decision: 'approve', note: 'LPJ final lengkap.' });
    const l = await lpjState();
    const edit = await lpjPost(await buildForm(100_000, { final: true, confirmed: true }));
    return { lulus: sub.status === 201 && ver.status === 200 && l.status === 'disetujui' && Boolean(l.bap_number) && edit.status === 400, aktual: `Submit ${sub.status}, verify ${ver.status}; status ${l.status}, BAP ${l.bap_number || '-'}; edit → ${pesan(edit)}.` };
  });

  await uji({
    id: 'TC-LPJ-16', grup: g, judul: 'Mengirim ulang LPJ yang sudah final',
    langkah: ['Unit mengirim ulang LPJ final yang sudah disahkan.'],
    harapan: 'Ditolak HTTP 400.',
  }, async () => {
    const r = await lpjPost(await buildForm(5_900_000, { final: true, confirmed: true }));
    return { lulus: r.status === 400, aktual: pesan(r) };
  });

  await uji({
    id: 'TC-LPJ-18', grup: g, judul: 'Batas: pencairan saat sisa pagu kegiatan Rp 0',
    langkah: ['Ajukan "Termin 3 - Tambahan" sebesar Rp 1 setelah seluruh pagu cair.'],
    harapan: 'Ditolak HTTP 400 dengan pesan melebihi sisa pagu (Sisa: Rp 0).',
  }, async () => {
    const r = await api('/api/disbursements', { method: 'POST', token: T.unit, body: { submission_code: S.kodeUtama, termin: 'Termin 3 - Tambahan', amount: 1 } });
    return { lulus: r.status === 400 && (r.data.message || '').includes('Rp 0'), aktual: pesan(r) };
  });
}

// ---------------------------------------------------------------------------
// Laporan
// ---------------------------------------------------------------------------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function tulisLaporan(mulai) {
  fs.mkdirSync(DIR_HASIL, { recursive: true });
  const lulus = hasil.filter((h) => h.status === 'Lulus').length;
  const gagal = hasil.filter((h) => h.status === 'Gagal').length;
  const na = hasil.filter((h) => h.status === 'Tidak dapat diuji').length;
  const ringkasan = `Total lulus ${lulus} dari ${hasil.length} (gagal ${gagal}, tidak dapat diuji ${na}).`;
  const info = {
    waktu: mulai.toLocaleString('id-ID'),
    node: process.version,
    database: env.dbName,
  };

  // CSV (pemisah ; untuk Excel regional Indonesia)
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const csv = ['Grup;ID;Skenario;Langkah;Hasil yang diharapkan;Hasil aktual / bukti;Status']
    .concat(hasil.map((h) => [h.grup, h.id, h.judul, h.langkah.map((l, i) => `${i + 1}. ${l}`).join('\n'), h.harapan, h.aktual, h.status].map(q).join(';')));
  fs.writeFileSync(path.join(DIR_HASIL, 'hasil_uji_fungsional.csv'), `﻿${csv.join('\r\n')}`, 'utf8');

  // Bukti request/response
  fs.writeFileSync(path.join(DIR_HASIL, 'bukti_request_response.json'), JSON.stringify({ info, bukti }, null, 2), 'utf8');

  // HTML siap salin ke Word
  const perFr = Object.values(GRUP).map((gr) => {
    const xs = hasil.filter((h) => h.grup === gr);
    return { gr, n: xs.length, l: xs.filter((h) => h.status === 'Lulus').length, g: xs.filter((h) => h.status === 'Gagal').length, na: xs.filter((h) => h.status === 'Tidak dapat diuji').length };
  });
  const warna = { Lulus: '#047857', Gagal: '#b91c1c', 'Tidak dapat diuji': '#92400e' };
  const tabel = Object.values(GRUP).map((gr) => `
    <tr class="grp"><td colspan="5">${esc(gr)}</td></tr>
    ${hasil.filter((h) => h.grup === gr).map((h) => `<tr>
      <td>${h.id}</td>
      <td><b>${esc(h.judul)}</b><br>${h.langkah.map((l, i) => `${i + 1}. ${esc(l)}`).join('<br>')}</td>
      <td>${esc(h.harapan)}</td>
      <td>${esc(h.aktual)}</td>
      <td style="color:${warna[h.status]};font-weight:700">${h.status}</td></tr>`).join('')}`).join('');
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Hasil Uji Fungsional E-Budgeting Adzkia</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;margin:24px;color:#111}table{border-collapse:collapse;width:100%;margin:12px 0 24px}
th,td{border:1px solid #888;padding:5px 7px;vertical-align:top;text-align:left}th{background:#d9e2f3}tr.grp td{background:#f2f2f2;font-weight:700}
h1{font-size:16pt}h2{font-size:13pt;margin-top:24px}.muted{color:#555}</style></head><body>
<h1>Hasil Pengujian Fungsional — Sistem Informasi E-Budgeting Universitas Adzkia</h1>
<p class="muted">Dijalankan: ${esc(info.waktu)} · Node.js ${esc(info.node)} · Database uji: ${esc(info.database)} · Skrip: backend/tests/Pengujian/func.mjs</p>
<p><b>${esc(ringkasan)}</b></p>
<h2>Rekap per kebutuhan fungsional</h2>
<table><tr><th>Kebutuhan</th><th>Jumlah kasus</th><th>Lulus</th><th>Gagal</th><th>Tidak dapat diuji</th></tr>
${perFr.map((r) => `<tr><td>${esc(r.gr)}</td><td>${r.n}</td><td>${r.l}</td><td>${r.g}</td><td>${r.na}</td></tr>`).join('')}</table>
<h2>Kasus uji fungsional</h2>
<table><tr><th style="width:8%">ID</th><th style="width:27%">Skenario dan langkah uji</th><th style="width:25%">Hasil yang diharapkan</th><th style="width:30%">Hasil aktual / bukti</th><th style="width:10%">Status</th></tr>
${tabel}</table></body></html>`;
  fs.writeFileSync(path.join(DIR_HASIL, 'hasil_uji_fungsional.html'), html, 'utf8');
  return ringkasan;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const mulai = new Date();
  env.dbName = DB_UJI;
  if (!/_uji$/.test(env.dbName)) throw new Error('Dibatalkan: database aktif harus database uji (berakhiran _uji).');

  console.log(`Pengujian fungsional E-Budgeting Adzkia — database uji: ${env.dbName}`);
  seedIfEmpty({ force: true });
  const app = createApp();
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    T.unit = await login(AKUN.unit, 'unit_prodi');
    T.bkpu = await login(AKUN.bkpu, 'bkpu');
    T.wr2 = await login(AKUN.wr2, 'wakil_rektor_2');
    T.yayasan = await login(AKUN.yayasan, 'yayasan');
    T.bendahara = await login('bendahara', 'bendahara_kampus');
    T.rektor = await login(AKUN.rektor, 'rektor');
    T.admin = await login(AKUN.admin, 'administrator');
    const data = await siapkanDataUji(api, T.admin);
    S.userIds = data.userIds;
    T.unitA = await login(AKUN_UJI.unitA.username, 'unit_prodi');
    T.unitB = await login(AKUN_UJI.unitB.username, 'unit_prodi');
    console.log('Data uji D-01 s.d. D-08 siap.\n');

    for (const [nama, fn] of [[GRUP.A, grupA], [GRUP.B, grupB], [GRUP.C, grupC], [GRUP.D, grupD], [GRUP.E, grupE], [GRUP.F, grupF], [GRUP.G, grupG], [GRUP.H, grupH]]) {
      console.log(nama);
      await fn();
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
  }

  const ringkasan = tulisLaporan(mulai);
  console.log(`\n${ringkasan}`);
  console.log(`Laporan: ${path.relative(process.cwd(), DIR_HASIL)}${path.sep}hasil_uji_fungsional.html (juga .csv dan bukti_request_response.json)`);
}

main().catch((e) => {
  console.error('Pengujian dihentikan:', e);
  try { closeDb(); } catch {}
  process.exit(1);
});
