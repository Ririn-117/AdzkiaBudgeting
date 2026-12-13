// Uji UI E2E via Playwright — backend :5000, frontend :5173 (dev)
// Jalankan dari root proyek: node backend/tests/e2e-ui.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'Pengujian', 'hasil', 'ui');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5173';
const results = [];
const rec = (id, name, status, detail = '') => {
  results.push({ id, name, status, detail });
  console.log(`${status.padEnd(7)} ${id} ${name}${detail ? ' — ' + detail : ''}`);
};

const browser = await chromium.launch({ headless: true });

async function loginAs(username) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 120)));
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#identifier', username);
  await page.fill('input[type="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/pilih-peran**', { timeout: 10000 });
  await page.click('button.btn-primary');
  await page.waitForTimeout(1200);
  return { ctx, page };
}

async function shot(page, name) {
  try { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); } catch {}
}
async function bodyText(page) { return (await page.locator('body').innerText()).slice(0, 4000); }
async function rowCount(page, sel = 'tbody tr') { return page.locator(sel).count(); }

// ---------- LOGIN SEMUA ROLE ----------
const ACCOUNTS = [
  ['admin', 'admin', '/dashboard/administrator'],
  ['unit', 'unit', '/dashboard/unit'],
  ['bkpu', 'bkpu', '/dashboard/bkpu'],
  ['wr2', 'wr2', '/dashboard/wakil-rektor-2'],
  ['yaA', 'yayasan.akademik', '/dashboard/yayasan'],
  ['yaN', 'yayasan.nonakademik', '/dashboard/yayasan'],
  ['yaI', 'yayasan.internal', '/dashboard/yayasan'],
  ['bend', 'bendahara', '/dashboard/bendahara'],
  ['rektor', 'rektor', '/dashboard/rektor'],
];
const sessions = {};
for (const [key, user, home] of ACCOUNTS) {
  try {
    const s = await loginAs(user);
    sessions[key] = s;
    const url = s.page.url();
    const ok = url.startsWith(`${BASE}${home}`);
    rec(`UI-LOGIN-${key}`, `Login ${user} → ${home}`, ok ? 'PASS' : 'FAIL', url);
  } catch (e) {
    rec(`UI-LOGIN-${key}`, `Login ${user}`, 'FAIL', String(e).slice(0, 150));
  }
}

// ---------- ROLE ACCESS: lintas dashboard harus ditolak ----------
if (sessions.unit && sessions.admin) {
  await sessions.unit.page.goto(`${BASE}/dashboard/administrator/periods`, { waitUntil: 'networkidle' });
  await sessions.unit.page.waitForTimeout(800);
  const u = sessions.unit.page.url();
  rec('UI-ACC-1', 'Unit akses /dashboard/administrator → ditolak', !u.includes('/administrator') ? 'PASS' : 'FAIL', u);
}
if (sessions.yaA && sessions.bend) {
  await sessions.yaA.page.goto(`${BASE}/dashboard/bendahara/acc`, { waitUntil: 'networkidle' });
  await sessions.yaA.page.waitForTimeout(800);
  const u = sessions.yaA.page.url();
  rec('UI-ACC-2', 'Yayasan akses /dashboard/bendahara → ditolak', !u.includes('/bendahara') ? 'PASS' : 'FAIL', u);
}
if (sessions.rektor && sessions.unit) {
  await sessions.rektor.page.goto(`${BASE}/dashboard/unit/pengajuan`, { waitUntil: 'networkidle' });
  await sessions.rektor.page.waitForTimeout(800);
  const u = sessions.rektor.page.url();
  rec('UI-ACC-3', 'Rektor akses /dashboard/unit → ditolak', !u.includes('/unit/') ? 'PASS' : 'FAIL', u);
}

// ---------- YAYASAN: 3 halaman laporan/monitoring ----------
for (const [key, label] of [['yaA', 'Akademik'], ['yaN', 'NonAkademik'], ['yaI', 'Internal']]) {
  const s = sessions[key];
  if (!s) continue;
  // Semua Permintaan
  await s.page.goto(`${BASE}/dashboard/yayasan/permintaan`, { waitUntil: 'networkidle' });
  await s.page.waitForTimeout(1500);
  const rows = await rowCount(s.page);
  const txt = await bodyText(s.page);
  const hasTable = await s.page.locator('table').count();
  rec(`UI-YS-SEMUA-${key}`, `Yayasan ${label} /permintaan render`, hasTable > 0 ? 'PASS' : 'FAIL', `${rows} baris, ${txt.length} chars`);
  await shot(s.page, `yayasan-semua-${key}`);

  // Monitoring
  await s.page.goto(`${BASE}/dashboard/yayasan/monitoring`, { waitUntil: 'networkidle' });
  await s.page.waitForTimeout(1500);
  const mRows = await rowCount(s.page);
  const mTxt = await bodyText(s.page);
  const mErr = /error|gagal|tidak dapat/i.test(mTxt.slice(0, 600));
  rec(`UI-YS-MON-${key}`, `Yayasan ${label} /monitoring render`, mRows > 0 || !mErr ? 'PASS' : 'FAIL', `${mRows} baris`);
  await shot(s.page, `yayasan-monitoring-${key}`);

  // Laporan
  await s.page.goto(`${BASE}/dashboard/yayasan/laporan`, { waitUntil: 'networkidle' });
  await s.page.waitForTimeout(1500);
  const lRows = await rowCount(s.page);
  const lTables = await s.page.locator('table').count();
  rec(`UI-YS-LAP-${key}`, `Yayasan ${label} /laporan render`, lTables > 0 ? 'PASS' : 'FAIL', `${lRows} baris, ${lTables} tabel`);
  await shot(s.page, `yayasan-laporan-${key}`);
}

// Filter & pagination YayasanSemua (akun akademik)
if (sessions.yaA) {
  const p = sessions.yaA.page;
  await p.goto(`${BASE}/dashboard/yayasan/permintaan`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const before = await rowCount(p);
  // ketik pencarian mustahil
  const search = p.locator('input[placeholder*="Cari"]').first();
  if (await search.count()) {
    await search.fill('zzz-tidak-ada-xyz');
    await p.waitForTimeout(500);
    const after = await rowCount(p);
    rec('UI-YS-FILTER', 'Filter pencarian YayasanSemua', after === 0 || after < before ? 'PASS' : 'FAIL', `sebelum=${before} sesudah=${after}`);
    await search.fill('');
  } else rec('UI-YS-FILTER', 'Filter pencarian YayasanSemua', 'BLOCKED', 'input tidak ditemukan');
  // klik tab
  const tab = p.locator('button', { hasText: 'Menunggu Otorisasi' }).first();
  if (await tab.count()) {
    await tab.click(); await p.waitForTimeout(400);
    rec('UI-YS-TAB', 'Tab Menunggu Otorisasi', 'PASS', `${await rowCount(p)} baris`);
    await p.locator('button', { hasText: 'Semua Permintaan' }).first().click();
    await p.waitForTimeout(300);
  }
}

// ---------- REKTOR: halaman laporan ----------
if (sessions.rektor) {
  const p = sessions.rektor.page;
  for (const [path, name] of [
    ['monitoring-anggaran', 'MonitoringAnggaran'],
    ['laporan-anggaran', 'LaporanAnggaran'],
    ['laporan-pencairan', 'LaporanPencairan'],
    ['laporan-lpj', 'LaporanLpj'],
  ]) {
    await p.goto(`${BASE}/dashboard/rektor/${path}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1800);
    const rows = await rowCount(p);
    const tables = await p.locator('table').count();
    const txt = await bodyText(p);
    const err = /error|gagal memuat|failed/i.test(txt.slice(0, 800));
    rec(`UI-RK-${name}`, `Rektor /${path} render data`, tables > 0 && !err ? 'PASS' : 'FAIL', `${rows} baris, ${tables} tabel${err ? ' [error text]' : ''}`);
    await shot(p, `rektor-${path}`);
  }
}

// ---------- WR2 queue & BKPU pages ----------
if (sessions.wr2) {
  await sessions.wr2.page.goto(`${BASE}/dashboard/wakil-rektor-2/menunggu`, { waitUntil: 'networkidle' });
  await sessions.wr2.page.waitForTimeout(1500);
  const t = await bodyText(sessions.wr2.page);
  rec('UI-WR2-QUEUE', 'WR2 antrean menunggu render', /menunggu|pengajuan|antrean/i.test(t) ? 'PASS' : 'FAIL', `${t.length} chars`);
  await shot(sessions.wr2.page, 'wr2-menunggu');
}
if (sessions.bkpu) {
  for (const [path, name] of [['pencairan', 'PencairanApproval'], ['verifikasi', 'Verifikasi'], ['substitusi', 'SubstitusiApproval']]) {
    await sessions.bkpu.page.goto(`${BASE}/dashboard/bkpu/${path}`, { waitUntil: 'networkidle' });
    await sessions.bkpu.page.waitForTimeout(1500);
    const txt = await bodyText(sessions.bkpu.page);
    const err = /404|not found|tidak ditemukan halaman/i.test(txt.slice(0, 500));
    rec(`UI-BKPU-${name}`, `BKPU /${path} render`, !err ? 'PASS' : 'FAIL', '');
    await shot(sessions.bkpu.page, `bkpu-${path}`);
  }
}

// ---------- ADMIN pages ----------
if (sessions.admin) {
  for (const [path, name] of [['unit-prodi', 'AdminUnits'], ['master-strategis', 'AdminStrategic'], ['tarif-sbb', 'AdminSbm'], ['kategori-anggaran', 'AdminCategories'], ['periode-anggaran', 'AdminPeriods']]) {
    await sessions.admin.page.goto(`${BASE}/dashboard/administrator/${path}`, { waitUntil: 'networkidle' });
    await sessions.admin.page.waitForTimeout(1500);
    const txt = await bodyText(sessions.admin.page);
    const err = /404|not found/i.test(txt.slice(0, 400));
    rec(`UI-ADM-${name}`, `Admin /${path} render`, !err ? 'PASS' : 'FAIL', '');
    await shot(sessions.admin.page, `admin-${path}`);
  }
}

// ---------- UNIT pages ----------
if (sessions.unit) {
  for (const [path, name] of [['pengajuan', 'PengajuanList'], ['pencairan', 'Pencairan'], ['substitusi', 'Substitusi'], ['laporan-spj', 'Lpj']]) {
    await sessions.unit.page.goto(`${BASE}/dashboard/unit/${path}`, { waitUntil: 'networkidle' });
    await sessions.unit.page.waitForTimeout(1500);
    const txt = await bodyText(sessions.unit.page);
    const err = /404|not found/i.test(txt.slice(0, 400));
    rec(`UI-UNIT-${name}`, `Unit /${path} render`, !err ? 'PASS' : 'FAIL', '');
    await shot(sessions.unit.page, `unit-${path}`);
  }
}

// ---------- Bendahara pages ----------
if (sessions.bend) {
  for (const [path, name] of [['acc', 'AccPencairan'], ['rekap', 'Rekap']]) {
    await sessions.bend.page.goto(`${BASE}/dashboard/bendahara/${path}`, { waitUntil: 'networkidle' });
    await sessions.bend.page.waitForTimeout(1500);
    const txt = await bodyText(sessions.bend.page);
    const err = /404|not found/i.test(txt.slice(0, 400));
    rec(`UI-BEND-${name}`, `Bendahara /${path} render`, !err ? 'PASS' : 'FAIL', '');
    await shot(sessions.bend.page, `bendahara-${path}`);
  }
}

// ---------- Ekspor Excel dari YayasanLaporan ----------
if (sessions.yaA) {
  const p = sessions.yaA.page;
  await p.goto(`${BASE}/dashboard/yayasan/laporan`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  const btn = p.locator('button', { hasText: /XLSX|Excel/i }).first();
  if (await btn.count()) {
    await btn.click();
    const d = await dl;
    rec('UI-EXP-XLSX', 'Ekspor XLSX YayasanLaporan', d ? 'PASS' : 'FAIL', d ? d.suggestedFilename() : 'tidak ada download');
  } else rec('UI-EXP-XLSX', 'Ekspor XLSX YayasanLaporan', 'BLOCKED', 'tombol tidak ditemukan');
}

const pass = results.filter((r) => r.status === 'PASS').length;
const fail = results.filter((r) => r.status === 'FAIL').length;
const blk = results.filter((r) => r.status === 'BLOCKED').length;
console.log(`\n=== UI: ${pass} PASS, ${fail} FAIL, ${blk} BLOCKED ===`);
fs.writeFileSync(path.join(OUT, 'ui_results.json'), JSON.stringify(results, null, 2));
await browser.close();
