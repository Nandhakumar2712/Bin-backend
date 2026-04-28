const express = require('express');
const Pin     = require('../models/Pin');
const { authMiddleware, adminOnly } = require('../middleware/auth');

const router = express.Router();

/* ──────────────────────────────────────────────────────────────
   PUBLIC — NodeMCU / IoT device status push
   PATCH /api/pins/status/:binId
   Body: { status: 'low'|'mid'|'high', deviceKey? }

   No JWT required — embedded devices can't manage tokens.
   Optionally gate with DEVICE_KEY env var.
   ────────────────────────────────────────────────────────────── */
router.patch('/status/:binId', async (req, res) => {
  try {
    const { binId } = req.params;
    const { status, deviceKey } = req.body;

    if (process.env.DEVICE_KEY && deviceKey !== process.env.DEVICE_KEY) {
      return res.status(403).json({ message: 'Invalid device key.' });
    }

    if (!['low', 'mid', 'high'].includes(status)) {
      return res.status(400).json({
        message: 'status must be one of: low, mid, high',
      });
    }

    const pin = await Pin.findOneAndUpdate(
      { binId: binId.trim() },
      { $set: { status, lastDeviceUpdate: new Date() } },
      { new: true }
    );

    if (!pin) {
      return res.status(404).json({
        message: `No pin found with binId "${binId}". Create a pin with this binId in the admin portal first.`,
      });
    }

    console.log(`[IoT] binId=${binId} → status=${status}`);
    res.json({
      message: 'Status updated.',
      pin: { _id: pin._id, binId: pin.binId, name: pin.name, status: pin.status },
    });
  } catch (err) {
    console.error('[PATCH /pins/status/:binId]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

/* All routes below require a valid JWT ───────────────────────── */
router.use(authMiddleware);

/* ──────────────────────────────────────────────────────────────
   GET /api/pins
   Returns all pins newest-first.
   Both users and admins.
   ────────────────────────────────────────────────────────────── */
router.get('/', async (req, res) => {
  try {
    const pins = await Pin.find().sort({ createdAt: -1 }).lean({ virtuals: true });
    res.json({ pins });
  } catch (err) {
    console.error('[GET /pins]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

/* ──────────────────────────────────────────────────────────────
   POST /api/pins
   Admin only.
   Body: { name, lat, lng, last, next, status, contact, notes, color, binId }
   ────────────────────────────────────────────────────────────── */
router.post('/', adminOnly, async (req, res) => {
  try {
    /* Debug log — shows exactly what the server received */
    if (process.env.NODE_ENV !== 'production') {
      console.log('[POST /pins] body received:', JSON.stringify(req.body, null, 2));
    }

    const { name, lat, lng, last, next, status, contact, notes, color, binId } = req.body;

    /* ── Field-by-field validation with clear messages ── */
    if (!name || (typeof name === 'string' && !name.trim())) {
      return res.status(400).json({
        message: 'name is required.',
        received: req.body,
      });
    }
    if (lat === undefined || lat === null || lat === '') {
      return res.status(400).json({
        message: 'lat (latitude) is required.',
        received: req.body,
      });
    }
    if (lng === undefined || lng === null || lng === '') {
      return res.status(400).json({
        message: 'lng (longitude) is required.',
        received: req.body,
      });
    }

    const parsedLat = Number(lat);
    const parsedLng = Number(lng);

    if (isNaN(parsedLat) || parsedLat < -90  || parsedLat > 90) {
      return res.status(400).json({ message: `lat must be a number between -90 and 90. Got: ${lat}` });
    }
    if (isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      return res.status(400).json({ message: `lng must be a number between -180 and 180. Got: ${lng}` });
    }

    const pin = await Pin.create({
      name:      String(name).trim(),
      lat:       parsedLat,
      lng:       parsedLng,
      last:      last    || '',
      next:      next    || '',
      status:    ['low','mid','high'].includes(status) ? status : 'low',
      contact:   contact || '',
      notes:     notes   || '',
      color:     /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#2D6A4F',
      binId:     binId   || '',
      createdBy: req.user.id,
    });

    console.log(`[POST /pins] Created pin "${pin.name}" id=${pin._id}`);
    res.status(201).json(pin.toJSON());
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: messages.join(' ') });
    }
    console.error('[POST /pins]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

/* ──────────────────────────────────────────────────────────────
   PUT /api/pins/:id   (admin only)
   ────────────────────────────────────────────────────────────── */
router.put('/:id', adminOnly, async (req, res) => {
  try {
    const allowed = ['name','last','next','status','contact','notes','color','binId'];
    const update  = {};
    allowed.forEach(k => {
      if (req.body[k] !== undefined) update[k] = req.body[k];
    });

    const pin = await Pin.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true }
    );

    if (!pin) return res.status(404).json({ message: 'Pin not found.' });
    res.json(pin.toJSON());
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: messages.join(' ') });
    }
    console.error('[PUT /pins/:id]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

/* ──────────────────────────────────────────────────────────────
   DELETE /api/pins/:id   (admin only)
   ────────────────────────────────────────────────────────────── */
router.delete('/:id', adminOnly, async (req, res) => {
  try {
    const pin = await Pin.findByIdAndDelete(req.params.id);
    if (!pin) return res.status(404).json({ message: 'Pin not found.' });
    res.json({ message: 'Pin deleted.', id: req.params.id });
  } catch (err) {
    console.error('[DELETE /pins/:id]', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
