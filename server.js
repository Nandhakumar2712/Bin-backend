require('dotenv').config();

const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');

const connectDB  = require('./config/db');
const authRoutes = require('./routes/auth');
const pinRoutes  = require('./routes/pins');

/* ── Connect to MongoDB ────────────────────────────────────── */
connectDB();

/* ── App ───────────────────────────────────────────────────── */
const app  = express();
const PORT = process.env.PORT || 4000;

/* ── Security headers ──────────────────────────────────────── */
app.use(helmet());
app.use(express.json());

/* ── CORS ──────────────────────────────────────────────────── */
const allowedOrigins = (process.env.CLIENT_ORIGIN || '*')
  .split(',')
  .map(o => o.trim());

app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      cb(null, true);
    } else {
      cb(new Error(`CORS: origin ${origin} not allowed`));
    }
  },
  credentials: true,
}));

/* ── Body parser ───────────────────────────────────────────── */
app.use(express.json({ limit: '10kb' }));

/* ── Request logger (dev only) ─────────────────────────────── */
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

/* ── Rate limiting ─────────────────────────────────────────── */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 min
  max:      20,                // 20 attempts per window
  message:  { message: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders:   false,
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,   // 1 min
  max:      120,
  message:  { message: 'Too many requests. Slow down.' },
});

/* ── Routes ────────────────────────────────────────────────── */
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/pins', apiLimiter,  pinRoutes);

/* ── Health check ──────────────────────────────────────────── */
app.get('/api/health', (req, res) => {
  res.json({
    status:    'ok',
    env:       process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  });
});

/* ── 404 handler ───────────────────────────────────────────── */
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.method} ${req.path} not found.` });
});

/* ── Global error handler ──────────────────────────────────── */
app.use((err, req, res, next) => {  // eslint-disable-line no-unused-vars
  console.error('[Unhandled]', err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal server error.',
  });
});

/* ── Start ─────────────────────────────────────────────────── */
app.listen(PORT, () => {
  console.log(`🚀  Backend running  →  http://localhost:${PORT}`);
  console.log(`📡  Environment      →  ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app; // for testing
