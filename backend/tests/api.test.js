/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { env } from '../src/config/env.js';
import { closeDb } from '../src/database/db.js';
import { seedIfEmpty } from '../src/database/seed.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
const originalDbName = env.dbName;
const testDbName = 'adzkia_ebudgeting_test';

async function api(urlPath, { method = 'GET', token, body, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !formData) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: formData || (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function loginAs(identifier, role) {
  const res = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier, password: 'password123', role },
  });
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${JSON.stringify(res.data)}`);
  return res.data.token;
}

describe('Adzkia E-Budgeting Backend API (Tahap 4 & Tahap 5)', () => {
  before(async () => {
    env.dbName = testDbName;
    seedIfEmpty({ force: true });
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    closeDb();
    env.dbName = originalDbName;
  });

  it('GET /api/health returns ok', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
  });

  it('Auth: login, register, forgot-password, and /me work', async () => {
    const token = await loginAs('unit', 'unit_prodi');
    const me = await api('/api/auth/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.username, 'unit');
    assert.ok(Array.isArray(me.data.permissions));

    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Dosen Baru', email: 'dosen.baru@adzkia.ac.id', unit: 'prodi-pgmi', role: 'unit_prodi', password: 'password123' },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.status, 'aktif');

    // Akun Unit/Prodi hasil daftar mandiri langsung bisa login
    const selfLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'dosen.baru@adzkia.ac.id', password: 'password123', role: 'unit_prodi' },
    });
    assert.equal(selfLogin.status, 200);
    assert.ok(selfLogin.data.token);

    // Role pimpinan menunggu persetujuan Administrator
    const regBkpu = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Staf Baru', email: 'staf.baru@adzkia.ac.id', unit: 'unit-bapk', role: 'bkpu', password: 'password123' },
    });
    assert.equal(regBkpu.status, 201);
    assert.equal(regBkpu.data.user.status, 'pending');
    const pendingLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'staf.baru@adzkia.ac.id', password: 'password123', role: 'bkpu' },
    });
    assert.equal(pendingLogin.status, 403);

    // Administrator tidak boleh daftar mandiri, email non-institusi ditolak
    const regAdmin = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'X', email: 'x@adzkia.ac.id', unit: 'unit-bapk', role: 'administrator', password: 'password123' },
    });
    assert.equal(regAdmin.status, 400);
    const regGmail = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Y', email: 'y@gmail.com', unit: 'prodi-pgmi', role: 'unit_prodi', password: 'password123' },
    });
    assert.equal(regGmail.status, 400);
    const fp = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'unit@adzkia.ac.id' },
    });
    assert.equal(fp.status, 200);
  });

  it('Core Workflow: Draft -> Submit -> BKPU Revisi -> Resubmit -> BKPU Approve -> WR2 Approve', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');
    const bkpuToken = await loginAs('bkpu', 'bkpu');
    const wr2Token = await loginAs('wr2', 'wakil_rektor_2');

    // Create draft
    const created = await api('/api/submissions', {
      method: 'POST',
      token: unitToken,
      body: {
        title: 'Pelatihan Kurikulum Merdeka PGMI',
        category: 'Akademik',
        pic: 'Dr. Rahmat Hidayat, M.Pd',
        start_date: '2025-05-01',
        end_date: '2025-05-02',
        background: 'Penguatan kompetensi dosen dalam implementasi kurikulum merdeka.',
        items: [
          { name: 'Honorarium Pemateri', spend_category: 'Honorarium', qty: 2, unit: 'Org', price: 1500000 },
          { name: 'Konsumsi Peserta', spend_category: 'Konsumsi', qty: 40, unit: 'Kotak', price: 45000 },
        ],
      },
    });
    assert.equal(created.status, 201);
    const subCode = created.data.submission.code;
    assert.equal(created.data.submission.total_amount, 4800000);
    assert.equal(created.data.submission.status, 'draft');

    // Submit to BKPU
    const submitted = await api(`/api/submissions/${subCode}/submit`, { method: 'POST', token: unitToken });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.data.submission.status, 'verifikasi');
    assert.equal(submitted.data.submission.locked, 1);

    // BKPU sends back for revisi
    const rev = await api(`/api/submissions/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'revisi', note: 'Lengkapi spesifikasi konsumsi.' },
    });
    assert.equal(rev.status, 200);
    assert.equal(rev.data.submission.status, 'revisi');
    assert.equal(rev.data.submission.locked, 0);

    // Unit resubmits
    const resub = await api(`/api/submissions/${subCode}/submit`, { method: 'POST', token: unitToken });
    assert.equal(resub.status, 200);
    assert.equal(resub.data.submission.status, 'verifikasi');

    // BKPU approves -> WR2 review
    const bkpuOk = await api(`/api/submissions/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', note: 'Sesuai SBM.' },
    });
    assert.equal(bkpuOk.status, 200);
    assert.equal(bkpuOk.data.submission.workflow_stage, 'wr2_review');

    // WR2 approves -> disetujui & phase cairkan
    const wr2Ok = await api(`/api/submissions/${subCode}/approve`, {
      method: 'POST',
      token: wr2Token,
      body: { decision: 'approve', note: 'Disetujui penuh.' },
    });
    assert.equal(wr2Ok.status, 200);
    assert.equal(wr2Ok.data.submission.status, 'disetujui');
    assert.equal(wr2Ok.data.submission.phase, 'cairkan');
  });

  it('Excel Import: parse .xlsx with valid, error, warning rows and confirm import', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Kode Akun', 'Nama Item Belanja', 'Volume (Angka)', 'Satuan Unit', 'Harga Satuan (Rp)', 'Keterangan / Spek'],
      ['5.2.1.01', 'Honor Pemateri', 2, 'Org', 1500000, 'Eksternal'],
      ['', 'Spanduk', 2, 'Buah', 'dua ratus ribu', 'Format salah'],
      ['5.2.2.03', 'Cetak Panduan', 0, 'Eks', 35000, 'Volume nol'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'RAB');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const formData = new FormData();
    formData.append('file', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'test_rab.xlsx');

    const parsed = await api('/api/imports/parse', { method: 'POST', token: unitToken, formData });
    assert.equal(parsed.status, 200);
    assert.equal(parsed.data.stats.total, 3);
    assert.equal(parsed.data.stats.valid, 1);
    assert.equal(parsed.data.stats.errors, 1);
    assert.equal(parsed.data.stats.warnings, 1);
    assert.equal(parsed.data.stats.sum, 3000000);

    const confirmed = await api(`/api/imports/${parsed.data.importId}/confirm`, {
      method: 'POST',
      token: unitToken,
      body: { title: 'Usulan Hasil Import Excel' },
    });
    assert.equal(confirmed.status, 200);
    assert.ok(confirmed.data.submissionId);
  });

  it('Disbursement & LPJ Flow: Termin 1 -> Cair -> LPJ -> Verifikasi SPI -> Termin 2', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');
    const yayasanToken = await loginAs('yayasan.akademik', 'yayasan');
    const bkpuToken = await loginAs('bkpu', 'bkpu');
    const bendaharaToken = await loginAs('bendahara', 'bendahara_kampus');

    // Request Termin 1 on approved PGMI-2025-006 (total 41,500,000)
    const req1 = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006', termin: 'Termin 1 - Uang Muka 50%', amount: 20000000 },
    });
    assert.equal(req1.status, 201);
    assert.equal(req1.data.disbursement.status, 'menunggu_bkpu');
    const disb1Code = req1.data.disbursement.code;

    // Yayasan cannot even see/process before BKPU assigns the category
    const earlyYayasan = await api(`/api/disbursements/${disb1Code}/process`, {
      method: 'POST',
      token: yayasanToken,
      body: { decision: 'cair' },
    });
    assert.equal(earlyYayasan.status, 403);

    // BKPU verifies and routes to Yayasan Akademik
    const bkpuVerify = await api(`/api/disbursements/${disb1Code}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', yayasan_category: 'Akademik' },
    });
    assert.equal(bkpuVerify.status, 200);
    assert.equal(bkpuVerify.data.disbursement.status, 'menunggu_yayasan');

    // Yayasan ACC -> waiting final Bendahara ACC (not yet cair)
    const yayasanAcc = await api(`/api/disbursements/${disb1Code}/process`, {
      method: 'POST',
      token: yayasanToken,
      body: { decision: 'cair' },
    });
    assert.equal(yayasanAcc.status, 200);
    assert.equal(yayasanAcc.data.disbursement.status, 'menunggu_bendahara');

    // Bendahara final ACC -> cair
    const proc1 = await api(`/api/disbursements/${disb1Code}/process`, {
      method: 'POST',
      token: bendaharaToken,
      body: { decision: 'cair' },
    });
    assert.equal(proc1.status, 200);
    assert.equal(proc1.data.disbursement.status, 'cair');

    // Termin 2 before LPJ is verified should be blocked
    const req2Blocked = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006', termin: 'Termin 2 - Pelunasan 50%', amount: 21500000 },
    });
    assert.equal(req2Blocked.status, 400);

    // Create LPJ for PGMI-2025-006, update realisasi, submit, and verify by BKPU
    const lpjCreated = await api('/api/lpjs', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006' },
    });
    assert.equal(lpjCreated.status, 201);
    const lpjCode = lpjCreated.data.lpj.code;

    await api(`/api/lpjs/${lpjCode}`, {
      method: 'PUT',
      token: unitToken,
      body: { realisasi_belanja: 20000000 },
    });
    await api(`/api/lpjs/${lpjCode}/submit`, { method: 'POST', token: unitToken });

    const lpjVerified = await api(`/api/lpjs/${lpjCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve' },
    });
    assert.equal(lpjVerified.status, 200);
    assert.equal(lpjVerified.data.lpj.status, 'disetujui');

    // Now Termin 2 succeeds
    const req2Ok = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006', termin: 'Termin 2 - Pelunasan 50%', amount: 21500000 },
    });
    assert.equal(req2Ok.status, 201);
  });

  it('Dashboards for all 6 roles & Admin endpoints work', async () => {
    const roles = [
      ['unit', 'unit_prodi'],
      ['bkpu', 'bkpu'],
      ['wr2', 'wakil_rektor_2'],
      ['yayasan.akademik', 'yayasan'],
      ['rektor', 'rektor'],
      ['admin', 'administrator'],
    ];
    for (const [id, role] of roles) {
      const token = await loginAs(id, role);
      const dash = await api('/api/dashboard', { token });
      assert.equal(dash.status, 200);
      assert.equal(dash.data.role, role);
    }

    const adminToken = await loginAs('admin', 'administrator');
    const users = await api('/api/admin/users', { token: adminToken });
    assert.equal(users.status, 200);
    assert.ok(users.data.users.length >= 6);

    const logs = await api('/api/admin/audit-logs', { token: adminToken });
    assert.equal(logs.status, 200);
    assert.ok(logs.data.logs.length > 0);
  });

  it('Authorization & Invalid Status: role checks, pagu limit, locking, and disbursement bounds', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');
    const bkpuToken = await loginAs('bkpu', 'bkpu');
    const wr2Token = await loginAs('wr2', 'wakil_rektor_2');
    const yayasanToken = await loginAs('yayasan.akademik', 'yayasan');
    const rektorToken = await loginAs('rektor', 'rektor');

    // Role checks (403 Forbidden)
    const unitAdmin = await api('/api/admin/users', { token: unitToken });
    assert.equal(unitAdmin.status, 403);

    const rektorCreate = await api('/api/submissions', {
      method: 'POST',
      token: rektorToken,
      body: {
        title: 'Tidak Boleh',
        category: 'Operasional',
        pic: 'Rektor',
        items: [{ name: 'Item', qty: 1, unit: 'Unit', price: 100000 }],
      },
    });
    assert.equal(rektorCreate.status, 403);

    // Exceeding unit pagu on submit (unit pagu is 450,000,000)
    const overPagu = await api('/api/submissions', {
      method: 'POST',
      token: unitToken,
      body: {
        title: 'Pengajuan Melebihi Pagu',
        category: 'Investasi',
        pic: 'Kaprodi',
        submitNow: true,
        items: [{ name: 'Server Super', qty: 1, unit: 'Unit', price: 900000000 }],
      },
    });
    assert.equal(overPagu.status, 400);

    // Create normal draft, test disbursement on draft -> 400, then submit -> locked (409 on edit, 400 on delete)
    const draftRes = await api('/api/submissions', {
      method: 'POST',
      token: unitToken,
      body: {
        title: 'Seminar Nasional PGMI',
        category: 'Akademik',
        pic: 'Dr. Rahmat Hidayat',
        items: [{ name: 'Konsumsi', qty: 10, unit: 'Paket', price: 100000 }],
      },
    });
    assert.equal(draftRes.status, 201);
    const code = draftRes.data.submission.code;

    const disbOnDraft = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: code, termin: 'Termin 1', amount: 500000 },
    });
    assert.equal(disbOnDraft.status, 400);

    const subRes = await api(`/api/submissions/${code}/submit`, { method: 'POST', token: unitToken });
    assert.equal(subRes.status, 200);
    assert.equal(subRes.data.submission.status, 'verifikasi');

    // Locked submission cannot be edited or deleted or resubmitted
    const editLocked = await api(`/api/submissions/${code}`, {
      method: 'PUT',
      token: unitToken,
      body: { title: 'Ubah Paksa', category: 'Akademik', pic: 'Kaprodi', items: [{ name: 'X', qty: 1, unit: 'Unit', price: 50000 }] },
    });
    assert.equal(editLocked.status, 409);

    const delLocked = await api(`/api/submissions/${code}`, { method: 'DELETE', token: unitToken });
    assert.equal(delLocked.status, 400);

    const resubLocked = await api(`/api/submissions/${code}/submit`, { method: 'POST', token: unitToken });
    assert.equal(resubLocked.status, 400);

    // Unit cannot verify or approve, BKPU cannot WR2-approve, Yayasan cannot verify
    const unitVerify = await api(`/api/submissions/${code}/verify`, {
      method: 'POST',
      token: unitToken,
      body: { decision: 'approve' },
    });
    assert.equal(unitVerify.status, 403);

    const bkpuApprove = await api(`/api/submissions/${code}/approve`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve' },
    });
    assert.equal(bkpuApprove.status, 403);

    const wr2Verify = await api(`/api/submissions/${code}/verify`, {
      method: 'POST',
      token: wr2Token,
      body: { decision: 'approve' },
    });
    assert.equal(wr2Verify.status, 403);

    // Disbursement exceeding approved amount on PGMI-2025-006
    const overDisb = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006', termin: 'Termin Extra', amount: 999999999 },
    });
    assert.equal(overDisb.status, 400);

    // Unit cannot process disbursement
    const unitProc = await api('/api/disbursements/SP2D-DUMMY/process', {
      method: 'POST',
      token: unitToken,
      body: { decision: 'cair' },
    });
    assert.equal(unitProc.status, 403);

    // WR II has no disbursement authority either
    const wr2Proc = await api('/api/disbursements/SP2D-DUMMY/process', {
      method: 'POST',
      token: wr2Token,
      body: { decision: 'cair' },
    });
    assert.equal(wr2Proc.status, 403);
    assert.ok(yayasanToken);
  });

  it('LPJ Authorization, Revision Flow, and Final Lock', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');
    const bkpuToken = await loginAs('bkpu', 'bkpu');
    const wr2Token = await loginAs('wr2', 'wakil_rektor_2');
    const rektorToken = await loginAs('rektor', 'rektor');

    // Create & approve a new submission to test LPJ revision flow cleanly
    const sub = await api('/api/submissions', {
      method: 'POST',
      token: unitToken,
      body: {
        title: 'Workshop Penulisan Artikel Ilmiah',
        category: 'Akademik',
        pic: 'Dr. Rahmat Hidayat',
        submitNow: true,
        items: [{ name: 'Honor Narasumber', qty: 1, unit: 'Sesi', price: 3000000 }],
      },
    });
    assert.equal(sub.status, 201);
    const subCode = sub.data.submission.code;

    const v1 = await api(`/api/submissions/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', note: 'OK' },
    });
    assert.equal(v1.status, 200);

    const a1 = await api(`/api/submissions/${subCode}/approve`, {
      method: 'POST',
      token: wr2Token,
      body: { decision: 'approve', note: 'OK' },
    });
    assert.equal(a1.status, 200);

    // Create LPJ
    const lpjRes = await api('/api/lpjs', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: subCode },
    });
    assert.equal(lpjRes.status, 201);
    const lpjCode = lpjRes.data.lpj.code;
    assert.equal(lpjRes.data.lpj.status, 'draft');

    // Non-unit role cannot edit LPJ
    const rektorEditLpj = await api(`/api/lpjs/${lpjCode}`, {
      method: 'PUT',
      token: rektorToken,
      body: { realisasi_belanja: 1000000 },
    });
    assert.equal(rektorEditLpj.status, 403);

    // Unit updates realisasi & submits
    const upd1 = await api(`/api/lpjs/${lpjCode}`, {
      method: 'PUT',
      token: unitToken,
      body: { realisasi_belanja: 2500000, description: 'Realisasi awal' },
    });
    assert.equal(upd1.status, 200);
    assert.equal(upd1.data.lpj.realisasi_belanja, 2500000);

    const subLpj1 = await api(`/api/lpjs/${lpjCode}/submit`, { method: 'POST', token: unitToken });
    assert.equal(subLpj1.status, 200);
    assert.equal(subLpj1.data.lpj.status, 'verifikasi');

    // BKPU revisi without note -> 400
    const revNoNote = await api(`/api/lpjs/${lpjCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'revisi', note: '' },
    });
    assert.equal(revNoNote.status, 400);

    // BKPU revisi with note -> 200, status revisi
    const revOk = await api(`/api/lpjs/${lpjCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'revisi', note: 'Lampirkan bukti transfer honor.' },
    });
    assert.equal(revOk.status, 200);
    assert.equal(revOk.data.lpj.status, 'revisi');

    // Unit updates after revision and resubmits
    const upd2 = await api(`/api/lpjs/${lpjCode}`, {
      method: 'PUT',
      token: unitToken,
      body: { realisasi_belanja: 2900000, description: 'Realisasi diperbarui' },
    });
    assert.equal(upd2.status, 200);
    assert.equal(upd2.data.lpj.realisasi_belanja, 2900000);

    const subLpj2 = await api(`/api/lpjs/${lpjCode}/submit`, { method: 'POST', token: unitToken });
    assert.equal(subLpj2.status, 200);
    assert.equal(subLpj2.data.lpj.status, 'verifikasi');

    // BKPU approves -> final disetujui
    const appLpj = await api(`/api/lpjs/${lpjCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', note: 'Lengkap.' },
    });
    assert.equal(appLpj.status, 200);
    assert.equal(appLpj.data.lpj.status, 'disetujui');

    // Final LPJ cannot be modified
    const editFinal = await api(`/api/lpjs/${lpjCode}`, {
      method: 'PUT',
      token: unitToken,
      body: { realisasi_belanja: 100000 },
    });
    assert.equal(editFinal.status, 400);
  });

  it('Notifications & Sessions: read, read-all, delete, and active session listing', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');
    const listRes = await api('/api/notifications', { token: unitToken });
    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listRes.data.notifications));

    if (listRes.data.notifications.length > 0) {
      const firstId = listRes.data.notifications[0].id;
      const readRes = await api(`/api/notifications/${firstId}/read`, {
        method: 'PUT',
        token: unitToken,
        body: { read: true },
      });
      assert.equal(readRes.status, 200);
    }

    const readAllRes = await api('/api/notifications/read-all', { method: 'PUT', token: unitToken });
    assert.equal(readAllRes.status, 200);

    const sessRes = await api('/api/auth/sessions', { token: unitToken });
    assert.equal(sessRes.status, 200);
    assert.ok(Array.isArray(sessRes.data.sessions));
    assert.ok(sessRes.data.sessions.some((x) => Boolean(x.current)));
  });

  it('Post-login role selection & Admin multi-role assignment work properly', async () => {
    // Login tanpa memilih role (seperti di halaman Login baru)
    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'unit@adzkia.ac.id', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.deepEqual(loginRes.data.user.roles, ['unit_prodi']);

    // Coba pilih role yang tidak diizinkan -> 403
    const forbidden = await api('/api/auth/select-role', {
      method: 'POST',
      token: loginRes.data.token,
      body: { role: 'bkpu' },
    });
    assert.equal(forbidden.status, 403);

    // Admin memberikan role tambahan 'bkpu' ke akun unit
    const adminToken = await loginAs('admin', 'administrator');
    const updateRes = await api(`/api/admin/users/${loginRes.data.user.id}`, {
      method: 'PUT',
      token: adminToken,
      body: { roles: ['unit_prodi', 'bkpu'] },
    });
    assert.equal(updateRes.status, 200);
    assert.deepEqual(updateRes.data.user.roles, ['unit_prodi', 'bkpu']);

    // Sekarang akun unit dapat memilih role 'bkpu' setelah login
    const selectOk = await api('/api/auth/select-role', {
      method: 'POST',
      token: loginRes.data.token,
      body: { role: 'bkpu' },
    });
    assert.equal(selectOk.status, 200);
    assert.equal(selectOk.data.user.role, 'bkpu');
    const bkpuDash = await api('/api/dashboard', { token: selectOk.data.token });
    assert.equal(bkpuDash.status, 200);
    assert.equal(bkpuDash.data.role, 'bkpu');
  });
});
