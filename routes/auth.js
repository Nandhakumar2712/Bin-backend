const express = require('express');
const jwt     = require('jsonwebtoken');
const User    = require('../models/User');
const Admin   = require('../models/Admin');

const router = express.Router();

/* ── helpers ───────────────────────────────────────────────── */
function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES || '8h',
  });
}

function validate(fields, res) {
  const missing = fields.filter(([v]) => !v || (typeof v === 'string' && !v.trim()));
  if (missing.length) {
    res.status(400).json({ message: `${missing.map(([, n]) => n).join(', ')} required` });
    return false;
  }
  return true;
}

/* ──────────────────────────────────────────────────────────────
   POST /api/auth/user
   Body: { email, password }
   ────────────────────────────────────────────────────────────── */
router.post('/user', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!validate([[email,'email'],[password,'password']], res)) return;

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken({ id: user._id, role: 'user', email: user.email });
    res.json({ token, user: { id: user._id, email: user.email } });
  } catch (err) {
    console.error('[POST /auth/user]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

/* ──────────────────────────────────────────────────────────────
   POST /api/auth/admin
   Body: { adminId, email, password, mfaCode }
   ────────────────────────────────────────────────────────────── */
router.post('/admin', async (req, res) => {
  try {
    const { adminId, email, password, mfaCode } = req.body;
    if (!validate([
      [adminId, 'adminId'], [email, 'email'],
      [password, 'password'], [mfaCode, 'mfaCode'],
    ], res)) return;

    const admin = await Admin
      .findOne({
        adminId: adminId.toUpperCase().trim(),
        email:   email.toLowerCase().trim(),
      })
      .select('+password +mfaSecret');

    if (!admin) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    const [pwOk, mfaOk] = await Promise.all([
      admin.comparePassword(password),
      admin.compareMfa(mfaCode),
    ]);

    if (!pwOk)  return res.status(401).json({ message: 'Invalid password.' });
    if (!mfaOk) return res.status(401).json({ message: 'Invalid MFA code.' });

    const token = signToken({
      id:      admin._id,
      role:    'admin',
      email:   admin.email,
      adminId: admin.adminId,
    });
    res.json({ token, admin: { id: admin._id, adminId: admin.adminId, email: admin.email } });
  } catch (err) {
    console.error('[POST /auth/admin]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

/* ──────────────────────────────────────────────────────────────
   POST /api/auth/register
   Body: { email, password }
   Creates a regular user account.
   Protect or remove this route in production.
   ────────────────────────────────────────────────────────────── */
router.post('/register', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!validate([[email,'email'],[password,'password']], res)) return;

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) return res.status(409).json({ message: 'Email already registered.' });

    const user = await User.create({ email, password });
    res.status(201).json({ message: 'Account created successfully.', id: user._id });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Email already registered.' });
    }
    console.error('[POST /auth/register]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

/* ──────────────────────────────────────────────────────────────
   POST /api/auth/seed-admin
   Body: { seedSecret, adminId, email, password, mfaCode }
   One-time route to create an admin account.
   Requires SEED_SECRET env var to match.
   ────────────────────────────────────────────────────────────── */
router.post('/seed-admin', async (req, res) => {
  try {
    const { seedSecret, adminId, email, password, mfaCode } = req.body;

    if (!process.env.SEED_SECRET || seedSecret !== process.env.SEED_SECRET) {
      return res.status(403).json({ message: 'Forbidden.' });
    }

    if (!validate([
      [adminId,'adminId'],[email,'email'],
      [password,'password'],[mfaCode,'mfaCode'],
    ], res)) return;

    if (password.length < 8) {
      return res.status(400).json({ message: 'Admin password must be at least 8 characters.' });
    }

    const exists = await Admin.findOne({
      $or: [
        { adminId: adminId.toUpperCase().trim() },
        { email:   email.toLowerCase().trim()   },
      ],
    });
    if (exists) return res.status(409).json({ message: 'Admin already exists.' });

    const admin = await Admin.create({
      adminId:   adminId.toUpperCase().trim(),
      email:     email.toLowerCase().trim(),
      password,
      mfaSecret: mfaCode,   // pre-save hook hashes both
    });

    res.status(201).json({ message: 'Admin account created.', id: admin._id });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Admin ID or email already in use.' });
    }
    console.error('[POST /auth/seed-admin]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
