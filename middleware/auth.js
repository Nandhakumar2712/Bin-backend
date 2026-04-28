const jwt = require('jsonwebtoken');

/**
 * authMiddleware
 * Verifies the Bearer JWT in the Authorization header.
 * Attaches the decoded payload to req.user on success.
 */
function authMiddleware(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Authentication required. No token provided.',
      hint:    'Send header: Authorization: Bearer <token>',
    });
  }

  const token = header.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'Authentication required. Token is empty.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;

    // Debug log (remove in production if desired)
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[auth] ✅ ${decoded.role} — ${decoded.email} — ${req.method} ${req.path}`);
    }

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ message: 'Invalid token.' });
  }
}

/**
 * adminOnly
 * Must be used AFTER authMiddleware.
 * Rejects non-admin callers with a clear, debuggable message.
 */
function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    const actualRole = req.user?.role || 'unknown';
    console.warn(`[auth] ❌ adminOnly blocked — role="${actualRole}" on ${req.method} ${req.path}`);
    return res.status(403).json({
      message:    'Admin access required.',
      yourRole:   actualRole,
      hint:       'Log in via POST /api/auth/admin to get an admin JWT.',
    });
  }
  next();
}

module.exports = { authMiddleware, adminOnly };
