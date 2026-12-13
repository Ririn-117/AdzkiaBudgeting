// Retest terarah untuk temuan e2e18
import { randomUUID } from 'node:crypto';
import { env } from '../src/config/env.js';
import { getDb, closeDb } from '../src/database/db.js';
import { seedIfEmpty } from '../src/database/seed.js';
import { createApp } from '../src/app.js';

const DB = `adzkia_e2e18r_${randomUUID().replaceAll('-', '').slice(0, 10)}`;
const original = env.dbName;
env.dbName = DB;
seedIfEmpty({ force: true });
const db = getDb();
const app = createApp();
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}/api`;
const api = async (p, { method = 'GET', token, body, form } = {}) => {
  const h = {}; if (token) h.Authorization = `Bearer ${token}`;
  let pl; if (form) pl = form; else if (body !== undefined) { h['Content-Type'] = 'application/json'; pl = JSON.stringify(body); }
  const r = await fetch(`${base}${p}`, { method, headers: h, body: pl });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
  return { status: r.status, data: d };
};
const login = async (id, role) => (await api('/auth/login', { method: 'POST', body: { identifier: id, password: 'password123', role } })).data.token;
const [Tadmin, Tunit, Tbkpu] = [await login('admin', 'administrator'), await login('unit', 'unit_prodi'), await login('bkpu', 'bkpu')];
const me = (await api('/auth/me', { token: Tunit })).data.user;
const uid = me.unit_id;
const y = new Date().getFullYear();

// periode pagu kecil + periode jadwal tertutup
const units = (await api('/master/units', { token: Tadmin })).data.units;
const per = await api('/master/periods', { method: 'POST', token: Tadmin, body: { code: 'RT-PAGU', academic_year: 'x', semester: 'Genap', status: 'draf', label: 'RT', start_date: `${y}-01-01`, end_date: `${y}-12-31`, total_pagu: 1_000_000, unit_allocations: [{ unit_id: uid, percentage: 100 }], submission_start_date: '2020-01-01', submission_end_date: '2099-12-31' } });
const pid = per.data.period.id;
const perS = await api('/master/periods', { method: 'POST', token: Tadmin, body: { code: 'RT-SCHED', academic_year: 'x', semester: 'Genap', status: 'draf', label: 'RTS', start_date: '2020-01-01', end_date: '2020-12-31', total_pagu: 10_000_000, unit_allocations: [{ unit_id: uid, percentage: 100 }], submission_start_date: '2020-01-01', submission_end_date: '2020-06-30' } });
const pidS = perS.data.period.id;
const body = (title, amt, pidX) => ({ title, category: 'Akademik', pic: 'P', start_date: '2025-01-01', end_date: '2025-12-31', items: [{ account_code: '5.2.1.01', name: 'I', qty: 1, unit: 'Paket', price: amt }], period_id: pidX });

// --- RETEST I5: PUT edit draft ---
const a = (await api('/submissions', { method: 'POST', token: Tunit, body: body('RT-A', 600_000, pid) })).data.submission;
const g1 = await api(`/submissions/${a.id}`, { token: Tunit });
console.log('I5 GET keys:', Object.keys(g1.data), '| items:', (g1.data.items || []).length);
const put = await api(`/submissions/${a.id}`, { method: 'PUT', token: Tunit, body: body('RT-A-edit', 300_000, pid) });
console.log('I5 PUT:', put.status, JSON.stringify(put.data).slice(0, 200));
const g2 = await api(`/submissions/${a.id}`, { token: Tunit });
console.log('I5 after:', g2.data.submission?.total_amount, 'items:', (g2.data.items || []).map(i => `${i.name}:${i.subtotal}`).join(','));

// --- RETEST I7: draft dibuat di luar jadwal, lalu submit ---
const s = (await api('/submissions', { method: 'POST', token: Tunit, body: body('RT-SCHED', 100_000, pidS) })).data.submission;
console.log('I7 draft created:', s?.code, 'period', s?.period_id);
const sub = await api(`/submissions/${s.id}/submit`, { method: 'POST', token: Tunit, body: {} });
console.log('I7 submit:', sub.status, sub.data.message);

// --- RETEST I12: strategic levels satu per satu ---
for (const [lvl, payload] of [
  ['goals', { code: 'G1', name: 'Goal' }],
  ['strategies', { code: 'S1', name: 'Strat' }],
  ['programs', { code: 'P1', name: 'Prog' }],
]) {
  const r = await api(`/master/strategic/${lvl}`, { method: 'POST', token: Tadmin, body: payload });
  console.log(`I12 ${lvl}:`, r.status, JSON.stringify(r.data).slice(0, 140));
}
// dengan parent valid
const g = (await api('/master/strategic', { token: Tadmin })).data;
const gid = g.goals?.[0]?.id;
const st = await api('/master/strategic/strategies', { method: 'POST', token: Tadmin, body: { code: 'S2', name: 'Strat2', parent_id: gid } });
console.log('I12 strategies+parent:', st.status, JSON.stringify(st.data).slice(0, 140));
const sid = st.data?.item?.id;
const pr = await api('/master/strategic/programs', { method: 'POST', token: Tadmin, body: { code: 'P2', name: 'Prog2', parent_id: sid } });
console.log('I12 programs+parent:', pr.status, JSON.stringify(pr.data).slice(0, 140));
const pid2 = pr.data?.item?.id;
const tg = await api('/master/strategic/targets', { method: 'POST', token: Tadmin, body: { code: 'T2', name: 'Tgt', parent_id: pid2 } });
console.log('I12 targets+parent:', tg.status, JSON.stringify(tg.data).slice(0, 140));
const tid = tg.data?.item?.id;
const ic = await api('/master/strategic/indicators', { method: 'POST', token: Tadmin, body: { code: 'I2', name: 'Ind', parent_id: tid, unit: 'U', target_value: 5 } });
console.log('I12 indicators+parent:', ic.status, JSON.stringify(ic.data).slice(0, 160));

// --- RETEST I17: file corrupt zip ---
const bad = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]); // header zip tapi isi rusak
for (const [path, name] of [['/imports/pengajuan/parse', 'a.xlsx'], ['/imports/parse', 'b.xlsx']]) {
  const fd = new FormData();
  fd.append('file', new Blob([bad], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
  const r = await api(path, { method: 'POST', token: Tunit, form: fd });
  console.log(`I17 ${path}:`, r.status, JSON.stringify(r.data).slice(0, 160));
}

await new Promise((r) => server.close(r)); closeDb(); env.dbName = original;
