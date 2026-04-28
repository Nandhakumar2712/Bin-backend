const mongoose = require('mongoose');

const pinSchema = new mongoose.Schema(
  {
    name: {
      type:      String,
      required:  [true, 'Location name is required'],
      trim:      true,
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    lat: {
      type:     Number,
      required: [true, 'Latitude is required'],
      min: [-90,  'Latitude must be between -90 and 90'],
      max: [90,   'Latitude must be between -90 and 90'],
    },
    lng: {
      type:     Number,
      required: [true, 'Longitude is required'],
      min: [-180, 'Longitude must be between -180 and 180'],
      max: [180,  'Longitude must be between -180 and 180'],
    },
    last: {
      type:    String,
      default: '',
      match:   [/^$|^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },
    next: {
      type:    String,
      default: '',
      match:   [/^$|^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },
    status: {
      type:    String,
      enum:    ['low', 'mid', 'high'],
      default: 'low',
    },
    contact: {
      type:      String,
      default:   '',
      maxlength: [200, 'Contact cannot exceed 200 characters'],
    },
    notes: {
      type:      String,
      default:   '',
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    color: {
      type:    String,
      default: '#2D6A4F',
      match:   [/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code'],
    },

    /* ── NodeMCU / IoT integration ──────────────────────────── */
    binId: {
      type:    String,
      default: '',
      trim:    true,
      index:   true,        // fast lookup by device key
    },
    /* Timestamp of the last status push from the device */
    lastDeviceUpdate: {
      type:    Date,
      default: null,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref:  'Admin',
    },
  },
  { timestamps: true }
);

/* Virtual id so frontend gets both _id and id */
pinSchema.virtual('id').get(function () {
  return this._id.toHexString();
});
pinSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Pin', pinSchema);
