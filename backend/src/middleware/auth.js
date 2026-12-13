import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDb } from '../database/db.js';
import { createRequireAuth } from './authGuard.js';

const USER_SELECT = `
      SELECT u.id, u.username, u.email, u.name, u.nidn, u.nip, u.\`rank\`, u.employment_status,
             u.phone, u.role, u.unit_id, u.status, u.twofa_enabled, u.whatsapp_notif,
             u.revisi_notif, u.photo_url, u.signature_url, u.yayasan_category,
             un.code AS unit_code, un.name AS unit_name, un.parent_faculty, un.pagu_allocated,
             un.bsi_account, un.bsi_bank_name
      FROM users u
      LEFT JOIN units un ON un.id = u.unit_id
      WHERE u.id = ?
    `;

function sessionStep(step, fn) {
  try { return fn(); }
  catch (err) { err.authStep = step; throw err; }
}

// Mengembalikan { user } saat valid, atau { reason } ('notfound'|'inactive'|'session') saat ditolak.
function loadSessionUser(payload) {
  const db = getDb();
  const user = sessionStep('loadUser', () => db.prepare(USER_SELECT).get(payload.sub));
  if (!user) return { reason: 'notfound' };
  if (user.status !== 'aktif') return { reason: 'inactive' };
  if (payload.jti) {
    const session = sessionStep('loadSession', () => db.prepare('SELECT id, is_active FROM user_sessions WHERE token_jti = ?').get(payload.jti));
    if (session && !session.is_active) return { reason: 'session' };
    if (session) {
      sessionStep('updateSessionActivity', () => db.prepare("UPDATE user_sessions SET last_active_at = datetime('now') WHERE id = ?").run(session.id));
    }
  }
  const roleRows = sessionStep('loadRoles', () => db.prepare('SELECT role FROM user_roles WHERE user_id = ? ORDER BY is_primary DESC, role ASC').all(user.id));
  const assignedRoles = roleRows.length > 0 ? roleRows.map((r) => r.role) : [user.role];
  if (!assignedRoles.includes(user.role)) assignedRoles.unshift(user.role);
  const activeRole = payload.role && assignedRoles.includes(payload.role) ? payload.role : assignedRoles[0];
  return { user: { ...user, role: activeRole, roles: assignedRoles } };
}

export function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (token) {
    try {
      const payload = jwt.verify(token, env.jwtSecret);
      const { user } = loadSessionUser(payload);
      if (user) {
        req.user = user;
        req.tokenJti = payload.jti || null;
      }
    } catch { /* abaikan token tidak valid */ }
  }
  next();
}

export const requireAuth = createRequireAuth({
  verifyToken: (token) => jwt.verify(token, env.jwtSecret),
  loadSessionUser,
});

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Autentikasi diperlukan.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Akses ditolak. Fitur ini hanya untuk peran: ${allowedRoles.join(', ')}.`,
      });
    }
    next();
  };
}
