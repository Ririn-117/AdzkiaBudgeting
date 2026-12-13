// Final verification: pagination multi-halaman + filter rekap Bendahara + console errors.
// Jalankan dari root project: node backend/tests/e2e-final.mjs
// Prasyarat: backend :5000 dan frontend :5173 berjalan.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'Pengujian', 'hasil');
fs.mkdirSync(OUT, { recursive: true });

const UI = 'http://localhost:5173';
const results = [];
const consoleErrors = [];

function rec(id, langkah, harapan, aktual, status) {
  results.push({ id, langkah, harapan, aktual, status });
  console.log(`${status.padEnd(7)} ${id} — ${aktual}`);
}

async function login(browser, user) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  p.on('pageerror', (e) => consoleErrors.push(`[${user}] pageerror ${p.url()}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${user}] console.error ${p.url()}: ${m.text().slice(0, 200)}`); });
  p.on('response', (r) => { if (r.status() >= 500) consoleErrors.push(`[${user}] API ${r.status()} ${r.url()}`); });
  await p.goto(`${UI}/login`);
  await p.fill('#identifier', user);
  await p.fill('input[type=password]', 'password123');
  await p.click('button[type=submit]');
  await p.waitForURL('**/pilih-peran**', { timeout: 10000 });
  await p.click('button.btn-primary');
  await p.waitForTimeout(1500);
  return { ctx, p };
}

// Pager agnostik: .u-pager (Pagination/BigPager) atau .yys-table-foot-banner (Yayasan).
// Asumsi: button pertama = prev, button terakhir = next, button numerik = nomor halaman.
async function pagerInfo(p) {
  const container = p.locator('.u-pager').first();
  const yayasan = p.locator('.yys-table-foot-banner');
  const useYayasan = (await container.count()) === 0 && (await yayasan.count()) > 0;
  const scope = useYayasan ? yayasan : container;
  const btns = scope.locator('button');
  const n = await btns.count();
  const texts = [];
  for (let i = 0; i < n; i++) texts.push((await btns.nth(i).innerText()).trim());
  const numeric = texts.filter((t) => /^\d+$/.test(t));
  const counter = (await (useYayasan ? yayasan : p.locator('.u-tfoot-bar, .u-pager').first()).innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
  const firstCell = await p.locator('tbody tr td').first().innerText().catch(() => '');
  return { scope, btns, texts, numeric, counter, firstCell: firstCell.trim().slice(0, 60), useYayasan };
}

async function clickNext(info) { await info.btns.nth(await info.btns.count() - 1).click(); }
async function clickPrev(info) { await info.btns.nth(0).click(); }
async function clickPage(info, num) {
  for (let i = 0; i < info.texts.length; i++) if (info.texts[i] === String(num)) { await info.btns.nth(i).click(); return true; }
  return false;
}

async function testPagination(browser, id, user, path, label) {
  const { ctx, p } = await login(browser, user);
  try {
    await p.goto(`${UI}${path}`);
    await p.waitForTimeout(2500);
    const info = await pagerInfo(p);
    if ((await info.btns.count()) === 0) {
      rec(id, `${label} pagination`, 'pager tampil / disabled state benar', `tidak ada pager (counter: ${info.counter})`, 'BLOCKED');
      return;
    }
    const pageCount = info.numeric.length;
    const prevDisabled = await info.btns.nth(0).isDisabled();
    const nextDisabled = await info.btns.nth(await info.btns.count() - 1).isDisabled();
    if (pageCount <= 1) {
      const ok = prevDisabled && nextDisabled;
      rec(id, `${label} pagination (1 halaman)`, 'prev & next disabled', `pageCount=${pageCount} prevDis=${prevDisabled} nextDis=${nextDisabled}`, ok ? 'PASS' : 'FAIL');
      return;
    }
    const before = info;
    await clickNext(before);
    await p.waitForTimeout(600);
    const i2 = await pagerInfo(p);
    const nextChanged = i2.firstCell !== before.firstCell || i2.counter !== before.counter;
    // nomor halaman 1
    const i3 = await pagerInfo(p);
    const okNum = await clickPage(i3, 1);
    await p.waitForTimeout(600);
    const back1 = await pagerInfo(p);
    const backOk = okNum && back1.firstCell === before.firstCell;
    // next lalu prev
    const i4 = await pagerInfo(p);
    await clickNext(i4);
    await p.waitForTimeout(400);
    const i5 = await pagerInfo(p);
    await clickPrev(i5);
    await p.waitForTimeout(400);
    const backPrev = await pagerInfo(p);
    const prevOk = backPrev.firstCell === before.firstCell;
    const ok = nextChanged && backOk && prevOk;
    rec(id, `${label} pagination (${pageCount} halaman)`, 'next/prev/nomor halaman mengubah konten & counter',
      `nextChanged=${nextChanged} backTo1=${backOk} prevBack=${prevOk} | ${before.counter} -> ${i2.counter}`,
      ok ? 'PASS' : 'FAIL');
  } catch (e) {
    rec(id, `${label} pagination`, 'halaman render & pager berfungsi', `ERROR: ${e.message.slice(0, 160)}`, 'FAIL');
  } finally {
    await ctx.close();
  }
}

const browser = await chromium.launch({ headless: true });

// ---------- PAGINATION ----------
await testPagination(browser, 'PG-UNIT-Pengajuan', 'unit', '/dashboard/unit/pengajuan', 'Unit PengajuanList');
await testPagination(browser, 'PG-UNIT-Pencairan', 'unit', '/dashboard/unit/pencairan', 'Unit Pencairan');
await testPagination(browser, 'PG-BKPU-Verifikasi', 'bkpu', '/dashboard/bkpu/verifikasi', 'BKPU Verifikasi');
await testPagination(browser, 'PG-BKPU-Pengajuan', 'bkpu', '/dashboard/bkpu/pengajuan', 'BKPU SemuaPengajuan');
await testPagination(browser, 'PG-BKPU-Riwayat', 'bkpu', '/dashboard/bkpu/riwayat', 'BKPU Riwayat');
await testPagination(browser, 'PG-WR2-Menunggu', 'wr2', '/dashboard/wakil-rektor-2/menunggu', 'WR2 Menunggu');
await testPagination(browser, 'PG-WR2-Pengajuan', 'wr2', '/dashboard/wakil-rektor-2/pengajuan', 'WR2 Semua');
await testPagination(browser, 'PG-WR2-Riwayat', 'wr2', '/dashboard/wakil-rektor-2/riwayat', 'WR2 Riwayat');
await testPagination(browser, 'PG-RK-Monitoring', 'rektor', '/dashboard/rektor/monitoring-anggaran', 'Rektor MonitoringAnggaran');
await testPagination(browser, 'PG-YS-Permintaan', 'yayasan.akademik', '/dashboard/yayasan/permintaan', 'Yayasan Semua');

// ---------- BENDAHARA REKAP FILTER ----------
{
  const { ctx, p } = await login(browser, 'bendahara');
  try {
    await p.goto(`${UI}/dashboard/bendahara/rekap`);
    await p.waitForTimeout(2500);
    const rowsOf = async () => p.locator('tbody tr').count();
    const firstCodes = async () => (await p.locator('tbody tr td:first-child b').allInnerTexts()).join(',');
    const total0 = await rowsOf();
    const codes0 = await firstCodes();
    const selects = p.locator('.u-filters select.u-select');
    const nSelects = await selects.count();
    let detail = `rows=${total0} selects=${nSelects}`;

    if (nSelects >= 1) {
      const monthOpts = await selects.nth(0).locator('option').allInnerTexts();
      const monthVals = await selects.nth(0).locator('option').evaluateAll((os) => os.map((o) => o.value));
      const nonEmpty = monthVals.findIndex((v) => v !== '');
      if (nonEmpty > 0) {
        await selects.nth(0).selectOption(monthVals[nonEmpty]);
        await p.waitForTimeout(500);
        detail += ` | bulan=${monthOpts[nonEmpty].trim()} rows=${await rowsOf()}`;
        await selects.nth(0).selectOption('');
        await p.waitForTimeout(400);
      } else {
        detail += ' | bulan: hanya opsi Semua Bulan';
      }
    }
    if (nSelects >= 2) {
      const unitVals = await selects.nth(1).locator('option').evaluateAll((os) => os.map((o) => o.value));
      const nonEmptyU = unitVals.findIndex((v) => v !== '');
      if (nonEmptyU > 0) {
        await selects.nth(1).selectOption(unitVals[nonEmptyU]);
        await p.waitForTimeout(500);
        const unitName = (await selects.nth(1).locator('option').nth(nonEmptyU).innerText()).trim();
        const unitsShown = await p.locator('tbody tr td:nth-child(2)').allInnerTexts();
        const allMatch = unitsShown.every((u) => u.trim() === unitName);
        detail += ` | unit rows=${await rowsOf()} unit=${unitName.slice(0, 30)} semuaBaris=${allMatch}`;
        await selects.nth(1).selectOption('');
        await p.waitForTimeout(400);
      } else {
        detail += ' | unit: hanya opsi Semua Unit';
      }
    }
    if (nSelects >= 3) {
      await selects.nth(2).selectOption('cair');
      await p.waitForTimeout(1200);
      detail += ` | status=cair rows=${await rowsOf()}`;
      await selects.nth(2).selectOption('');
      await p.waitForTimeout(1200);
    }
    const total1 = await rowsOf();
    const codes1 = await firstCodes();
    const restored = total1 === total0 && codes1 === codes0;
    rec('PG-BEND-RekapFilter', 'Bendahara rekap filter bulan/unit/status', 'baris berubah sesuai filter & pulih saat reset',
      `${detail} | reset rows=${total1} restored=${restored}`, restored ? 'PASS' : 'FAIL');
  } catch (e) {
    rec('PG-BEND-RekapFilter', 'Bendahara rekap filter', 'filter bekerja', `ERROR: ${e.message.slice(0, 160)}`, 'FAIL');
  } finally {
    await ctx.close();
  }
}

await browser.close();

const pass = results.filter((r) => r.status === 'PASS').length;
const fail = results.filter((r) => r.status === 'FAIL').length;
const blocked = results.filter((r) => r.status === 'BLOCKED').length;
console.log(`\n=== FINAL: ${pass} PASS, ${fail} FAIL, ${blocked} BLOCKED ===`);
fs.writeFileSync(path.join(OUT, 'e2e_final_results.json'), JSON.stringify({ results, consoleErrors }, null, 2));
if (consoleErrors.length) {
  console.log('\n--- Console/pageerror/API error tercatat ---');
  consoleErrors.slice(0, 30).forEach((e) => console.log(e));
  console.log(`total: ${consoleErrors.length}`);
}
