/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { Router } from 'express';
import { getDb } from '../database/db.js';
import { LPJ_CHECKLIST, LPJ_STATUS, ROLES } from '../config/constants.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadEvidence } from '../utils/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';

const router = Router();

function findLpj(idOrCode) {
  return getDb().prepare(`
    SELECT l.*, s.code AS ref, u.name AS unit_name
    FROM lpjs l
    JOIN submissions s ON s.id = l.submission_id
    LEFT JOIN units u ON u.id = l.unit_id
    WHERE l.code = ? OR l.id = ?
  `).get(idOrCode, Number(idOrCode) || -1);
}

// GET /api/lpjs
router.get('/', requireAuth, (req, res) => {
  const { q = '', status = '', page = '1', size = '20' } = req.query;
  const db = getDb();
  const unitFilter = req.user.role === ROLES.UNIT_PRODI ? (req.user.unit_id || -1) : null;

  const allRows = db.prepare(`
    SELECT l.*, s.code AS ref, u.name AS unit_name
    FROM lpjs l
    JOIN submissions s ON s.id = l.submission_id
    LEFT JOIN units u ON u.id = l.unit_id
    WHERE (? IS NULL OR l.unit_id = ?)
      AND (? = '' OR LOWER(l.code || ' ' || l.title || ' ' || s.code) LIKE ?)
      AND (? = '' OR l.status = ?)
    ORDER BY l.created_at DESC
  `).all(unitFilter, unitFilter, q, `%${String(q).toLowerCase()}%`, status, status);

  const totalRealisasi = allRows.reduce((a, r) => a + r.realisasi_belanja, 0);
  const totalDana = allRows.reduce((a, r) => a + r.dana_dicairkan, 0);
  const auditRows = allRows.filter((r) => r.status === 'verifikasi');
  const revisiRows = allRows.filter((r) => r.status === 'revisi');
  const verifiedRows = allRows.filter((r) => r.status === 'disetujui');

  const p = Math.max(1, Number(page));
  const s = Math.max(1, Number(size));

  res.json({
    lpjs: allRows.slice((p - 1) * s, p * s),
    total: allRows.length,
    summary: {
      total: { amount: totalRealisasi, cair: totalDana, percent: totalDana > 0 ? Number(((totalRealisasi / totalDana) * 100).toFixed(1)) : 0 },
      audit: { amount: auditRows.reduce((a, r) => a + r.realisasi_belanja, 0), docs: auditRows.length },
      revisi: { amount: revisiRows.reduce((a, r) => a + r.realisasi_belanja, 0), flagged: revisiRows.length },
      verified: { amount: verifiedRows.reduce((a, r) => a + r.realisasi_belanja, 0), final: verifiedRows.length },
    },
  });
});

// GET /api/lpjs/:idOrCode
router.get('/:idOrCode', requireAuth, (req, res) => {
  const row = findLpj(req.params.idOrCode);
  if (!row) return res.status(404).json({ message: 'Laporan LPJ tidak ditemukan.' });
  if (req.user.role === ROLES.UNIT_PRODI && (!req.user.unit_id || row.unit_id !== req.user.unit_id)) return res.status(403).json({message:'Akses ditolak.'});
  const documents = getDb().prepare('SELECT * FROM lpj_documents WHERE lpj_id = ? ORDER BY id ASC').all(row.id);
  const uploadedSet = new Set(documents.map((d) => d.checklist_item));
  const checklist = LPJ_CHECKLIST.map((item) => ({
    item,
    uploaded: uploadedSet.has(item),
    documents: documents.filter((d) => d.checklist_item === item),
  }));
  res.json({ lpj: row, documents, checklist });
});

// All financial mutations must use the itemized, transactional workflow.
router.use(requireAuth, (req,res,next) => {
  if (['POST','PUT','PATCH','DELETE'].includes(req.method)) return res.status(410).json({message:'Gunakan modul LPJ per kegiatan (API /finance/activities).'});
  next();
});
export default router;
