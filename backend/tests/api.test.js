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
const testDbName = 'adzkia_ebudgeting_3nf_test';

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

    const selfLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'dosen.baru@adzkia.ac.id', password: 'password123', role: 'unit_prodi' },
    });
    assert.equal(selfLogin.status, 200);
    assert.ok(selfLogin.data.token);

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

  it('Registration: new Yayasan categories and non-unit accounts work with 3NF', async () => {
    const adminToken = await loginAs('admin', 'administrator');
    for (const [suffix, category] of [['akademik','Akademik'],['nonakademik','Non Akademik'],['internal','Internal']]) {
      const email = `uji.merge.${suffix}@adzkia.ac.id`;
      const reg = await api('/api/auth/register', { method:'POST', body:{ fullName:'Uji Yayasan', email, role:`yayasan:${suffix}`, password:'password123' } });
      assert.equal(reg.status,201,JSON.stringify(reg.data));
      assert.equal(reg.data.user.role,'yayasan');
      assert.equal(reg.data.user.status,'pending');
      assert.equal((await api('/api/auth/login',{method:'POST',body:{identifier:email,password:'password123',role:'yayasan'}})).status,403);
      const list = await api('/api/admin/users',{token:adminToken});
      const account = list.data.users.find(u=>u.email===email);
      assert.ok(account);
      assert.equal(account.unit_id,null);
      assert.equal((await api(`/api/admin/users/${account.id}`,{method:'PUT',token:adminToken,body:{status:'aktif'}})).status,200);
      const token = await loginAs(email,'yayasan');
      const me = await api('/api/auth/me',{token});
      assert.equal(me.data.user.yayasan_category,category);
      assert.deepEqual(me.data.user.roles,['yayasan']);
      const report = await api('/api/reports',{token});
      assert.equal(report.status,200);
      assert.ok(report.data.disbursements.every(d=>d.yayasan_category===category));
    }
    for(const role of ['bkpu','wakil_rektor_2','bendahara_kampus','rektor']) {
      const reg = await api('/api/auth/register',{method:'POST',body:{fullName:'Uji non-unit',email:`uji.merge.${role}@adzkia.ac.id`,role,password:'password123'}});
      assert.equal(reg.status,201,JSON.stringify(reg.data));
      assert.equal(reg.data.user.status,'pending');
    }
    for(const role of ['unit_prodi','yayasan','administrator','constructor']) {
      const reg = await api('/api/auth/register',{method:'POST',body:{fullName:'Uji invalid',email:`uji.invalid.${role}@adzkia.ac.id`,role,password:'password123'}});
      assert.equal(reg.status,400,JSON.stringify(reg.data));
    }
  });

  it('Core Workflow: Draft -> Submit -> BKPU Revisi -> Resubmit -> BKPU Approve -> WR2 Approve', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');
    const bkpuToken = await loginAs('bkpu', 'bkpu');
    const wr2Token = await loginAs('wr2', 'wakil_rektor_2');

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

    const submitted = await api(`/api/submissions/${subCode}/submit`, { method: 'POST', token: unitToken });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.data.submission.status, 'verifikasi');
    assert.equal(submitted.data.submission.locked, 1);

    const rev = await api(`/api/submissions/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'revisi', note: 'Lengkapi spesifikasi konsumsi.' },
    });
    assert.equal(rev.status, 200);
    assert.equal(rev.data.submission.status, 'revisi');
    assert.equal(rev.data.submission.locked, 0);

    const resub = await api(`/api/submissions/${subCode}/submit`, { method: 'POST', token: unitToken });
    assert.equal(resub.status, 200);
    assert.equal(resub.data.submission.status, 'verifikasi');

    const bkpuOk = await api(`/api/submissions/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', note: 'Sesuai SBM.' },
    });
    assert.equal(bkpuOk.status, 200);
    assert.equal(bkpuOk.data.submission.workflow_stage, 'wr2_review');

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

  it('Bulk import drafts appear in list and can be edited and submitted without a duplicate', async () => {
    const token = await loginAs('unit', 'unit_prodi');
    const { HEADERS } = await import('../src/utils/submissionImport.js');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS.Pengajuan,
      ['P001','Seminar Uji Draft','Akademik','Ahmad','2026-12-15','2026-12-16','Pengembangan kompetensi mahasiswa melalui kegiatan seminar.'],
      ['P002','Workshop Uji Draft','Internal','Siti','2026-12-17','2026-12-18','Pengembangan kompetensi mahasiswa melalui kegiatan workshop.']]), 'Pengajuan');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS.RAB,
      ['P001','Konsumsi','Makan siang','Konsumsi',2,'Kotak',50000],
      ['P002','ATK','Buku','ATK & Bahan',3,'Buah',20000]]), 'RAB');
    const formData = new FormData();
    formData.append('file', new Blob([XLSX.write(wb,{type:'buffer',bookType:'xlsx'})]),'bulk-draft.xlsx');
    const parsed = await api('/api/imports/pengajuan/parse',{method:'POST',token,formData});
    assert.equal(parsed.status,200); assert.equal(parsed.data.groups.filter(g=>g.valid).length,2);
    const confirmed = await api(`/api/imports/pengajuan/${parsed.data.importId}/confirm`,{method:'POST',token,body:{keys:['P001','P002'],mode:'draft'}});
    assert.equal(confirmed.status,201); assert.equal(confirmed.data.created.length,2);
    const [a,b]=confirmed.data.created;
    const list = await api('/api/submissions?size=200',{token});
    assert.equal(list.status,200); assert.ok(list.data.submissions.some(s=>s.code===a.code)); assert.ok(list.data.submissions.some(s=>s.code===b.code));
    const path = `/api/submissions/${a.code}`;
    const detail = await api(path,{token});
    assert.equal(detail.status,200); assert.equal(detail.data.submission.title,'Seminar Uji Draft'); assert.equal(detail.data.items.length,1); assert.equal(detail.data.items[0].subtotal,100000);
    const update = await api(path,{method:'PUT',token,body:{title:'Seminar Uji Draft Diperbarui',category:'Akademik',items:[{...detail.data.items[0],qty:3}]}});
    assert.equal(update.status,200); assert.equal(update.data.submission.id,a.id); assert.equal(update.data.submission.total_amount,150000);
    const reload = await api(path,{token}); assert.equal(reload.data.items[0].qty,3);
    const sent = await api(`${path}/submit`,{method:'POST',token}); assert.equal(sent.status,200); assert.equal(sent.data.submission.id,a.id); assert.equal(sent.data.submission.status,'verifikasi');
    const after = await api('/api/submissions?size=200',{token}); assert.equal(after.data.total,list.data.total); assert.equal(after.data.submissions.find(s=>s.code===b.code).status,'draft');
  });

  it('Disbursement & LPJ Flow: Termin 1 -> Cair -> LPJ -> Verifikasi SPI -> Termin 2', async () => {
    const unitToken = await loginAs('unit', 'unit_prodi');
    const yayasanToken = await loginAs('yayasan.akademik', 'yayasan');
    const bkpuToken = await loginAs('bkpu', 'bkpu');
    const bendaharaToken = await loginAs('bendahara', 'bendahara_kampus');

    const req1 = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006', termin: 'Termin 1 - Uang Muka 50%', amount: 20000000 },
    });
    assert.equal(req1.status, 201);
    assert.equal(req1.data.disbursement.status, 'menunggu_bkpu');
    const disb1Code = req1.data.disbursement.code;

    const earlyYayasan = await api(`/api/disbursements/${disb1Code}/process`, {
      method: 'POST',
      token: yayasanToken,
      body: { decision: 'cair' },
    });
    assert.equal(earlyYayasan.status, 403);

    const bkpuVerify = await api(`/api/disbursements/${disb1Code}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', yayasan_category: 'Akademik' },
    });
    assert.equal(bkpuVerify.status, 200);
    assert.equal(bkpuVerify.data.disbursement.status, 'menunggu_yayasan');

    const yayasanAcc = await api(`/api/disbursements/${disb1Code}/process`, {
      method: 'POST',
      token: yayasanToken,
      body: { decision: 'cair' },
    });
    assert.equal(yayasanAcc.status, 200);
    assert.equal(yayasanAcc.data.disbursement.status, 'menunggu_bendahara');

    const proc1 = await api(`/api/disbursements/${disb1Code}/process`, {
      method: 'POST',
      token: bendaharaToken,
      body: { decision: 'cair' },
    });
    assert.equal(proc1.status, 200);
    assert.equal(proc1.data.disbursement.status, 'cair');

    const req2Blocked = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006', termin: 'Termin 2 - Pelunasan 50%', amount: 21500000 },
    });
    assert.equal(req2Blocked.status, 400);

    const act = await api('/api/finance/activities/PGMI-2025-006', { token: unitToken });
    assert.equal(act.status, 200);
    assert.ok(act.data.items.length > 0);
    assert.equal(act.data.paid, 20000000);

    const lpjForm = act.data.items.map((it, idx) => ({ item_id: it.id, amount: idx === 0 ? act.data.paid : 0 }));
    const fd1 = new FormData();
    fd1.append('realizations', JSON.stringify(lpjForm));
    fd1.append('final', 'false');
    fd1.append('files', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'bukti-t1.pdf');
    const lpjCreated = await api('/api/finance/activities/PGMI-2025-006/lpj', {
      method: 'POST',
      token: unitToken,
      formData: fd1,
    });
    assert.equal(lpjCreated.status, 201);

    const lpjVerified = await api('/api/finance/activities/PGMI-2025-006/verify', {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve' },
    });
    assert.equal(lpjVerified.status, 200);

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

    const overDisb = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: 'PGMI-2025-006', termin: 'Termin Extra', amount: 999999999 },
    });
    assert.equal(overDisb.status, 400);

    const unitProc = await api('/api/disbursements/SP2D-DUMMY/process', {
      method: 'POST',
      token: unitToken,
      body: { decision: 'cair' },
    });
    assert.equal(unitProc.status, 403);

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
    const yayasanToken = await loginAs('yayasan.akademik', 'yayasan');
    const bendaharaToken = await loginAs('bendahara', 'bendahara_kampus');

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

    const disbReq = await api('/api/disbursements', {
      method: 'POST',
      token: unitToken,
      body: { submission_code: subCode, termin: 'Termin 1 - Uang Muka 50%', amount: 3000000 },
    });
    assert.equal(disbReq.status, 201);
    const disbCode = disbReq.data.disbursement.code;
    const vDisb = await api(`/api/disbursements/${disbCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', yayasan_category: 'Akademik' },
    });
    assert.equal(vDisb.status, 200);
    const yAcc = await api(`/api/disbursements/${disbCode}/process`, {
      method: 'POST',
      token: yayasanToken,
      body: { decision: 'cair' },
    });
    assert.equal(yAcc.status, 200);
    const bPay = await api(`/api/disbursements/${disbCode}/process`, {
      method: 'POST',
      token: bendaharaToken,
      body: { decision: 'cair' },
    });
    assert.equal(bPay.status, 200);
    assert.equal(bPay.data.disbursement.status, 'cair');

    const act = await api(`/api/finance/activities/${subCode}`, { token: unitToken });
    assert.equal(act.status, 200);
    assert.ok(act.data.items.length > 0);
    const itemId = act.data.items[0].id;
    const buildLpjForm = (amount) => {
      const f = new FormData();
      f.append('realizations', JSON.stringify(act.data.items.map((it) => ({ item_id: it.id, amount: it.id === itemId ? amount : 0 }))));
      f.append('final', 'true');
      f.append('confirmedCompleted', 'true');
      f.append('files', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'bukti-lpj.pdf');
      return f;
    };

    const rektorLpj = await api(`/api/finance/activities/${subCode}/lpj`, {
      method: 'POST',
      token: rektorToken,
      formData: buildLpjForm(1000000),
    });
    assert.equal(rektorLpj.status, 403);

    const lpjCreated = await api(`/api/finance/activities/${subCode}/lpj`, {
      method: 'POST',
      token: unitToken,
      formData: buildLpjForm(2500000),
    });
    assert.equal(lpjCreated.status, 201);
    assert.ok(lpjCreated.data.code);

    const revNoNote = await api(`/api/finance/activities/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'revisi', note: '' },
    });
    assert.equal(revNoNote.status, 400);

    const revOk = await api(`/api/finance/activities/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'revisi', note: 'Lampirkan bukti transfer honor.' },
    });
    assert.equal(revOk.status, 200);
    let actNow = await api(`/api/finance/activities/${subCode}`, { token: unitToken });
    assert.equal(actNow.data.lpj.status, 'revisi');

    const upd2 = await api(`/api/finance/activities/${subCode}/lpj`, {
      method: 'POST',
      token: unitToken,
      formData: buildLpjForm(2900000),
    });
    assert.equal(upd2.status, 201);

    const appLpj = await api(`/api/finance/activities/${subCode}/verify`, {
      method: 'POST',
      token: bkpuToken,
      body: { decision: 'approve', note: 'Lengkap.' },
    });
    assert.equal(appLpj.status, 200);
    actNow = await api(`/api/finance/activities/${subCode}`, { token: unitToken });
    assert.equal(actNow.data.lpj.status, 'disetujui');

    const editFinal = await api(`/api/finance/activities/${subCode}/lpj`, {
      method: 'POST',
      token: unitToken,
      formData: buildLpjForm(100000),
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
    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'unit@adzkia.ac.id', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.deepEqual(loginRes.data.user.roles, ['unit_prodi']);

    const forbidden = await api('/api/auth/select-role', {
      method: 'POST',
      token: loginRes.data.token,
      body: { role: 'bkpu' },
    });
    assert.equal(forbidden.status, 403);

    const adminToken = await loginAs('admin', 'administrator');
    const updateRes = await api(`/api/admin/users/${loginRes.data.user.id}`, {
      method: 'PUT',
      token: adminToken,
      body: { roles: ['unit_prodi', 'bkpu'] },
    });
    assert.equal(updateRes.status, 200);
    assert.deepEqual(updateRes.data.user.roles, ['unit_prodi', 'bkpu']);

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
