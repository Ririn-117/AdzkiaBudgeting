import { Router } from 'express';
import { getDb } from '../database/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Notifikasi role_target hanya tampil untuk unit terkait (unit_id NULL = untuk semua unit).
const scopeSql = `(user_id = ? OR (role_target = ? AND (unit_id IS NULL OR unit_id = ?)))`;
const scopeParams = (u) => [u.id, u.role, u.unit_id || -1];

router.get('/', requireAuth, (req, res) => {
  const { category = '', unread = '' } = req.query;
  const rows = getDb().prepare(`
    SELECT * FROM notifications
    WHERE ${scopeSql}
      AND (? = '' OR category = ?)
      AND (? = '' OR is_read = ?)
    ORDER BY created_at DESC, id DESC
  `).all(
    ...scopeParams(req.user),
    category, category,
    unread, unread === 'true' ? 0 : unread === 'false' ? 1 : 0
  );

  const mapped = rows.map((r) => ({
    ...r,
    unread: Boolean(!r.is_read),
    actions: JSON.parse(r.actions_json || '[]'),
  }));

  res.json({
    notifications: mapped,
    unreadCount: mapped.filter((n) => n.unread).length,
  });
});

router.put('/read-all', requireAuth, (req, res) => {
  getDb().prepare(`
    UPDATE notifications SET is_read = 1
    WHERE ${scopeSql}
  `).run(...scopeParams(req.user));
  res.json({ message: 'Semua notifikasi ditandai telah dibaca.' });
});

router.put('/:id/read', requireAuth, (req, res) => {
  const { read = true } = req.body || {};
  const info = getDb().prepare(`
    UPDATE notifications SET is_read = ?
    WHERE id = ? AND ${scopeSql}
  `).run(read ? 1 : 0, req.params.id, ...scopeParams(req.user));
  if (!info.changes) return res.status(404).json({ message: 'Notifikasi tidak ditemukan.' });
  res.json({ message: 'Status notifikasi diperbarui.' });
});

router.delete('/:id', requireAuth, (req, res) => {
  const info = getDb().prepare(`
    DELETE FROM notifications
    WHERE id = ? AND ${scopeSql}
  `).run(req.params.id, ...scopeParams(req.user));
  if (!info.changes) return res.status(404).json({ message: 'Notifikasi tidak ditemukan.' });
  res.json({ message: 'Notifikasi dihapus.' });
});

export default router;
