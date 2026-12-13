// Keep JWT verification separate from database/session lookup. A database
// failure must not be reported as an invalid token or clear the browser session.
export function createRequireAuth({ verifyToken, loadSessionUser, logger = console }) {
  return function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ message: 'Autentikasi diperlukan. Token tidak ditemukan.' });
    }

    let payload;
    try {
      payload = verifyToken(token);
    } catch (err) {
      // Do not log the token or signing secret.
      logger.warn('[Auth] JWT ditolak:', err?.name || 'Error');
      return res.status(401).json({ message: 'Token tidak valid atau sudah kedaluwarsa.' });
    }

    let result;
    try {
      result = loadSessionUser(payload);
    } catch (err) {
      logger.error('[Auth] Gagal memuat sesi database:', {
        step: err?.authStep || 'loadSessionUser',
        code: err?.code || err?.name || 'Error',
        message: String(err?.message || 'Kesalahan database').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[session-id]'),
      });
      return res.status(500).json({ message: 'Gagal memuat sesi dari database. Periksa log terminal backend.' });
    }

    const { user, reason } = result;
    if (!user) {
      if (reason === 'inactive') {
        return res.status(403).json({ message: 'Akun Anda belum aktif atau sedang dinonaktifkan.' });
      }
      if (reason === 'session') {
        return res.status(401).json({ message: 'Sesi telah diakhiri. Silakan login kembali.' });
      }
      return res.status(401).json({ message: 'Pengguna tidak ditemukan.' });
    }
    req.user = user;
    req.tokenJti = payload.jti || null;
    return next();
  };
}
