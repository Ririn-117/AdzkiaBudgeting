import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import * as XLSX from 'xlsx';
import { getDb, runTransaction } from '../database/db.js';
import { ROLES, SUBMISSION_STATUS, WORKFLOW_STAGE } from '../config/constants.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadExcel } from '../utils/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';
import { HEADERS, LIMITS, validateImport, chooseGroups } from '../utils/submissionImport.js';

const router = Router();
const unitOnly = [requireAuth, requireRole(ROLES.UNIT_PRODI)];
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

function context(db, user, lock = false) {
  if (!user.unit_id) fail('Akun belum terhubung dengan Unit/Prodi.');
  // Lock unit and period only inside this import transaction.
  const unit = db.prepare(`SELECT * FROM units WHERE id = ?${lock ? ' FOR UPDATE' : ''}`).get(user.unit_id);
  if (!unit) fail('Unit tidak ditemukan.');
  const period = db.prepare(`SELECT id, label FROM budget_periods WHERE status = 'aktif' ORDER BY id DESC LIMIT 1${lock ? ' FOR UPDATE' : ''}`).get();
  if (!period) fail('Belum ada periode anggaran aktif. Hubungi Administrator.');
  const allocation = db.prepare('SELECT amount FROM period_unit_allocations WHERE period_id = ? AND unit_id = ?').get(period.id, unit.id);
  const pagu = Number(allocation?.amount ?? unit.pagu_allocated ?? 0);
  // Sama dengan sisa pagu pada dashboard/Buat Pengajuan saat ini.
  const used = Number(db.prepare("SELECT COALESCE(SUM(total_amount),0) AS total FROM submissions WHERE unit_id=? AND funding_source='pagu' AND status<>'draft'").get(unit.id).total);
  return { unit, period, available: Math.max(0, pagu - used) };
}

router.post('/parse', ...unitOnly, uploadExcel.single('file'), (req, res, next) => {
  try {
    if (!req.file || !/\.(xlsx|xls)$/i.test(req.file.originalname)) fail('Unggah template Excel (.xlsx atau .xls).');
    const db = getDb();
    const { unit, period, available } = context(db, req.user);
    let book;
    try { book = XLSX.read(fs.readFileSync(req.file.path), { type: 'buffer', cellDates: false }); }
    catch { fail('File Excel tidak dapat dibaca. Gunakan template resmi.'); }
    const sheets = {};
    for (const name of Object.keys(HEADERS)) {
      const sheet = book.Sheets[name];
      if (!sheet?.['!ref']) continue;
      const range = XLSX.utils.decode_range(sheet['!ref']);
      if (range.e.r > LIMITS[name] + 1000 || range.e.c > 30) fail(`Sheet ${name} terlalu besar. Maksimum ${LIMITS[name]} baris data; hapus baris/kolom kosong berlebih.`);
      // Jangan menggunakan hasil cache formula, yang mungkin sudah tidak sesuai.
      for (const [cell, value] of Object.entries(sheet)) {
        if (!cell.startsWith('!') && value?.f) fail(`Sheet ${name}, sel ${cell}: gunakan nilai langsung, bukan formula. Salin lalu Paste Values.`);
        if (!cell.startsWith('!') && value?.t === 'e') fail(`Sheet ${name}, sel ${cell}: terdapat nilai error Excel.`);
      }
      sheets[name] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: true, raw: true, range: { s: {r:0,c:0}, e: range.e } });
    }
    const date1904 = !!book.Workbook?.WBProps?.date1904;
    const batch = validateImport(sheets, n => {
      if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return '';
      const d = XLSX.SSF.parse_date_code(n, { date1904 });
      return d ? `${String(d.y).padStart(4,'0')}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}` : '';
    });
    batch.periodId = period.id;
    batch.periodLabel = period.label;
    const valid = batch.groups.filter(g => g.valid);
    const rows = batch.groups.reduce((a,g) => a + g.items.length,0);
    const validRows = valid.reduce((a,g) => a + g.items.length,0);
    const info = db.prepare(`INSERT INTO excel_imports (user_id, unit_id, file_name, total_rows, valid_rows, error_rows, warning_rows, total_valid_amount, parsed_rows_json, status) VALUES (?,?,?,?,?,?,?,?,?,'parsed')`).run(req.user.id, unit.id, req.file.originalname, rows, validRows, rows-validRows, 0, valid.reduce((a,g)=>a+g.total,0), JSON.stringify(batch));
    res.json({ importId: info.lastInsertRowid, fileName: req.file.originalname, unitName: unit.name, available, ...batch });
  } catch (err) { next(err); }
  finally { if (req.file?.path) { try { fs.unlinkSync(req.file.path); } catch {} } }
});

router.post('/:id/confirm', ...unitOnly, (req, res, next) => {
  try {
    const { keys, mode } = req.body || {};
    if (!['draft','submit'].includes(mode)) fail('Pilih Simpan Draft atau Ajukan ke BKPU.');
    const submit = mode === 'submit';
    const result = runTransaction(tx => {
      const imp = tx.prepare('SELECT * FROM excel_imports WHERE id=? FOR UPDATE').get(req.params.id);
      if (!imp || Number(imp.user_id) !== Number(req.user.id) || Number(imp.unit_id) !== Number(req.user.unit_id) || !req.user.unit_id) fail('Hasil import tidak ditemukan atau bukan milik akun Anda.',404);
      if (imp.status === 'confirmed') fail('Semua pengajuan valid pada berkas ini sudah diimpor.',409);
      const batch = JSON.parse(imp.parsed_rows_json);
      let selection;
      try { selection = chooseGroups(batch, keys); } catch(err) { fail(err.message); }
      const { unit, period, available } = context(tx, req.user, true);
      if (Number(batch.periodId) !== Number(period.id)) fail('Periode anggaran berubah. Unggah ulang file.',409);
      if (submit && selection.total > available) fail(`Total pilihan melebihi pagu tersedia (Rp ${available.toLocaleString('id-ID')}). Kurangi pilihan atau simpan sebagai draft.`);
      const insert = tx.prepare(`INSERT INTO submissions (code,period_id,unit_id,user_id,title,pic,category,source,start_date,end_date,background,total_amount,status,workflow_stage,locked,position_label,completeness,completeness_note,submitted_at,funding_source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pagu')`);
      const item = tx.prepare(`INSERT INTO submission_items (submission_id,account_code,name,spec,spend_category,qty,unit,price,subtotal) VALUES (?,?,?,?,?,?,?,?,?)`);
      const timeline = tx.prepare(`INSERT INTO submission_timelines (submission_id,actor_id,actor_role,action,title,note,tone) VALUES (?,?,?,?,?,?,?)`);
      const created = [];
      for (const g of selection.chosen) {
        let code;
        do { code = `IMP-${new Date().getFullYear()}-${randomUUID().replaceAll('-','').slice(0,12).toUpperCase()}`; }
        while (tx.prepare('SELECT 1 FROM submissions WHERE code=?').get(code));
        const status = submit ? SUBMISSION_STATUS.VERIFIKASI : SUBMISSION_STATUS.DRAFT;
        const stage = submit ? WORKFLOW_STAGE.BKPU_REVIEW : WORKFLOW_STAGE.DRAFT;
        const info = insert.run(code,period.id,unit.id,req.user.id,g.title,g.pic,g.category,`Pagu ${unit.name}`.slice(0,255),g.start_date,g.end_date,g.background,g.total,status,stage,submit?1:0,submit?'Antrean Verifikasi BKPU':'Draft Tersimpan',100,'',submit?new Date().toISOString():null);
        for (const it of g.items) item.run(info.lastInsertRowid,'',it.name,it.spec,it.spend_category,it.qty,it.unit,it.price,it.subtotal);
        timeline.run(info.lastInsertRowid,req.user.id,req.user.role,submit?'submit':'draft',submit?'Diajukan ke BKPU':'Draft Disimpan',`Import Excel: ${g.key}`,'slate');
        g.imported = { id: info.lastInsertRowid, code, status };
        created.push({ key:g.key, title:g.title, total:g.total, ...g.imported });
      }
      const complete = batch.groups.every(g => !g.valid || g.imported);
      // JSON menyimpan semua hasil; kolom submission_id lama menunjuk pengajuan pertama saja.
      tx.prepare('UPDATE excel_imports SET parsed_rows_json=?, status=?, submission_id=COALESCE(submission_id,?) WHERE id=?').run(JSON.stringify(batch),complete?'confirmed':'parsed',created[0].id,imp.id);
      return { created, groups: batch.groups, available: available - (submit ? selection.total : 0), unitName: unit.name };
    });
    for (const g of result.created) {
      if (submit) createNotification({ roleTarget:ROLES.BKPU,category:'tindakan',tag:'USULAN BARU',tagTone:'navy',refCode:`Ref: ${g.code}`,title:`Pengajuan Anggaran Baru: ${g.title}`.slice(0,500),body:`Unit **${result.unitName}** mengajukan usulan **${g.code}** senilai **Rp ${g.total.toLocaleString('id-ID')}** untuk diverifikasi.`,accent:'navy',icon:'badge' });
      logAudit({ userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Import Excel',action:submit?'submit':'create_draft',title:`${submit?'Pengajuan':'Draft'} ${g.code} dibuat`,detail:g.title,ipAddress:req.ip,tone:'green' });
    }
    res.status(201).json({ message:`${result.created.length} pengajuan berhasil ${submit?'dikirim ke BKPU':'disimpan sebagai draft'}.`, ...result });
  } catch (err) { next(err); }
});
export default router;
