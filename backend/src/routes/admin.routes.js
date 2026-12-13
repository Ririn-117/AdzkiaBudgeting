import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb, runTransaction } from '../database/db.js';
import { ROLES } from '../config/constants.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';

const router = Router();

router.use(requireAuth, requireRole(ROLES.ADMINISTRATOR));

function attachRoles(db, userList) {
  const allRoleRows = db.prepare('SELECT user_id, role FROM user_roles ORDER BY user_id, is_primary DESC, role ASC').all();
  const roleMap = new Map();
  for (const r of allRoleRows) {
    if (!roleMap.has(r.user_id)) roleMap.set(r.user_id, []);
    roleMap.get(r.user_id).push(r.role);
  }
  return userList.map((u) => {
    const roles = roleMap.get(u.id) || [];
    if (u.role && !roles.includes(u.role)) roles.unshift(u.role);
    return { ...u, roles };
  });
}

function normalizeRoleList(roles, role) {
  const validSet = new Set(Object.values(ROLES));
  const list = Array.isArray(roles) ? roles : role ? [role] : [];
  return [...new Set(list.filter((r) => validSet.has(r)))];
}

router.get('/users', (req, res) => {
  const { q = '', role = '', status = '' } = req.query;
  const db = getDb();
  const rows = db.prepare(`
    SELECT u.id, u.username, u.email, u.name, u.nidn, u.nip, u.rank, u.employment_status,
           u.phone, u.role, u.yayasan_category, u.unit_id, u.status, u.twofa_enabled, u.created_at,
           un.name AS unit_name, un.code AS unit_code
    FROM users u
    LEFT JOIN units un ON un.id = u.unit_id
    WHERE (? = '' OR LOWER(u.name || ' ' || u.username || ' ' || COALESCE(u.nidn,'') || ' ' || COALESCE(u.nip,'') || ' ' || u.email) LIKE ?)
      AND (? = '' OR u.role = ? OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role = ?))
      AND (? = '' OR u.status = ?)
    ORDER BY u.id ASC
  `).all(q, `%${String(q).toLowerCase()}%`, role, role, role, status, status);
  res.json({ users: attachRoles(db, rows) });
});

router.post('/users', (req, res) => {
  const { username, email, password = 'password123', name, nidn = '', nip = '', role, roles, unit_id = null, status = 'aktif', twofa_enabled = false } = req.body || {};
  const assignedRoles = normalizeRoleList(roles, role);
  if (!username || !email || !name || assignedRoles.length === 0) {
    return res.status(400).json({ message: 'Username, email, nama, dan minimal satu role wajib diisi.' });
  }
  const primaryRole = assignedRoles[0];
  const db = getDb();
  const exists = db.prepare('SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?').get(username.toLowerCase(), email.toLowerCase());
  if (exists) return res.status(409).json({ message: 'Username atau email sudah digunakan.' });

  const cleanNidn = String(nidn || '').trim() || null;
  const cleanNip = String(nip || '').trim() || null;
  const hash = bcrypt.hashSync(String(password), 10);
  const newId = runTransaction((tx) => {
    const info = tx.prepare(`
      INSERT INTO users (username, email, password_hash, name, nidn, nip, role, unit_id, status, twofa_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(username.trim(), email.trim().toLowerCase(), hash, name.trim(), cleanNidn, cleanNip, primaryRole, unit_id || null, status, twofa_enabled ? 1 : 0);
    const insRole = tx.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)');
    for (const r of assignedRoles) insRole.run(info.lastInsertRowid, r);
    return info.lastInsertRowid;
  });

  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Manajemen Pengguna', action: 'create', title: `Tambah pengguna ${name} (${assignedRoles.join(', ')})`, ipAddress: req.ip });
  const created = db.prepare('SELECT id, username, email, name, nidn, nip, role, unit_id, status, twofa_enabled FROM users WHERE id = ?').get(newId);
  res.status(201).json({
    user: { ...created, roles: assignedRoles },
  });
});

router.put('/users/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT id, name, role, status FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });

  const { name, nidn, nip, role, roles, unit_id, status, twofa_enabled } = req.body || {};
  if (status !== undefined && !['aktif','nonaktif','pending'].includes(status)) return res.status(400).json({message:'Status akun tidak valid.'});
  if (Number(req.params.id) === Number(req.user.id) && status !== undefined && status !== 'aktif') return res.status(400).json({message:'Tidak dapat menonaktifkan akun sendiri.'});
  const hasRolesUpdate = Array.isArray(roles);
  const normalizedRoles = hasRolesUpdate ? normalizeRoleList(roles, null) : [];
  if (hasRolesUpdate && normalizedRoles.length === 0) {
    return res.status(400).json({ message: 'Pilih minimal satu role untuk pengguna.' });
  }
  const nextPrimaryRole = hasRolesUpdate ? normalizedRoles[0] : (role ?? null);

  runTransaction((tx) => {
    tx.prepare(`
      UPDATE users
      SET name = COALESCE(?, name), nidn = COALESCE(?, nidn), nip = COALESCE(?, nip), role = COALESCE(?, role),
          unit_id = COALESCE(?, unit_id), status = COALESCE(?, status),
          twofa_enabled = COALESCE(?, twofa_enabled), updated_at = datetime('now')
      WHERE id = ?
    `).run(name ?? null, nidn === '' ? null : (nidn ?? null), nip === '' ? null : (nip ?? null), nextPrimaryRole, unit_id ?? null, status ?? null, twofa_enabled !== undefined ? (twofa_enabled ? 1 : 0) : null, req.params.id);

    if (hasRolesUpdate) {
      tx.prepare('DELETE FROM user_roles WHERE user_id = ?').run(req.params.id);
      const insRole = tx.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)');
      for (const r of normalizedRoles) insRole.run(req.params.id, r);
    } else if (role) {
      const existsRole = tx.prepare('SELECT 1 FROM user_roles WHERE user_id = ? AND role = ?').get(req.params.id, role);
      if (!existsRole) tx.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)').run(req.params.id, role);
    }
  });

  if (status !== undefined && status !== existing.status) logAudit({ userId:req.user.id,userName:req.user.name,userRole:req.user.role,module:'Manajemen Pengguna',action:existing.status==='pending'&&status==='aktif'?'approve':'update',title:`Status akun ${existing.name}: ${existing.status} → ${status}`,ipAddress:req.ip });
  const updated = db.prepare('SELECT id, username, email, name, nidn, nip, role, yayasan_category, unit_id, status, twofa_enabled FROM users WHERE id = ?').get(req.params.id);
  res.json({
    user: attachRoles(db, [updated])[0],
  });
});

router.delete('/users/:id', (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ message: 'Tidak dapat menghapus akun sendiri.' });
  }
  const info = getDb().prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
  res.json({ message: 'Pengguna dihapus.' });
});

router.get('/roles', (_req, res) => {
  const permissions = getDb().prepare('SELECT * FROM role_permissions ORDER BY module, role').all();
  res.json({ permissions });
});

router.put('/roles', (req, res) => {
  const { permissions = [] } = req.body || {};
  if (!Array.isArray(permissions)) {
    return res.status(400).json({ message: 'Format matriks hak akses tidak valid.' });
  }

  runTransaction((tx) => {
    const upsert = tx.prepare(`
      INSERT INTO role_permissions (role, module, can_view, can_create, can_edit, can_delete, can_verify, can_approve)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        can_view = VALUES(can_view),
        can_create = VALUES(can_create),
        can_edit = VALUES(can_edit),
        can_delete = VALUES(can_delete),
        can_verify = VALUES(can_verify),
        can_approve = VALUES(can_approve)
    `);
    for (const p of permissions) {
      upsert.run(
        p.role, p.module,
        p.can_view ? 1 : 0, p.can_create ? 1 : 0, p.can_edit ? 1 : 0,
        p.can_delete ? 1 : 0, p.can_verify ? 1 : 0, p.can_approve ? 1 : 0
      );
    }
  });

  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Hak Akses', action: 'update', title: 'Pembaruan matriks hak akses RBAC', ipAddress: req.ip });
  res.json({ message: 'Matriks hak akses berhasil disimpan.' });
});

router.get('/configs', (_req, res) => {
  const configs = getDb().prepare('SELECT * FROM system_configs ORDER BY tab, `key`').all();
  res.json({ configs });
});

router.put('/configs', (req, res) => {
  const { configs = [] } = req.body || {};
  runTransaction((tx) => {
    const stmt = tx.prepare("UPDATE system_configs SET value = ?, updated_at = NOW() WHERE `key` = ?");
    for (const c of configs) {
      stmt.run(String(c.value ?? ''), c.key);
    }
  });
  logAudit({ userId: req.user.id, userName: req.user.name, userRole: req.user.role, module: 'Konfigurasi', action: 'update', title: 'Pembaruan konfigurasi sistem', ipAddress: req.ip });
  res.json({ message: 'Konfigurasi sistem berhasil disimpan.' });
});

router.get('/audit-logs', (req, res) => {
  const { module = '', status = '', date = '', page = '1', size = '30' } = req.query;
  const rows = getDb().prepare(`
    SELECT * FROM audit_logs
    WHERE (? = '' OR module = ?)
      AND (? = '' OR status = ?)
      AND (? = '' OR date(created_at) = ?)
    ORDER BY id DESC
  `).all(module, module, status, status, date, date);

  const p = Math.max(1, Number(page));
  const s = Math.max(1, Number(size));
  res.json({
    logs: rows.slice((p - 1) * s, p * s),
    total: rows.length,
  });
});

export default router;
