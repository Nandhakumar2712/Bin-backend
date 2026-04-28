const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

const adminSchema = new mongoose.Schema(
  {
    adminId: {
      type:     String,
      required: [true, 'Admin ID is required'],
      unique:   true,
      uppercase: true,
      trim:     true,
      match:    [/^ADM-[A-Z0-9]{6}$/, 'Admin ID must be in format ADM-XXXXXX'],
    },
    email: {
      type:      String,
      required:  [true, 'Email is required'],
      unique:    true,
      lowercase: true,
      trim:      true,
      match:     [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type:      String,
      required:  [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select:    false,
    },
    mfaSecret: {
      type:     String,
      required: [true, 'MFA secret is required'],
      select:   false,
    },
  },
  { timestamps: true }
);

/* Hash password and MFA code before saving */
adminSchema.pre('save', async function (next) {
  if (this.isModified('password')) {
    this.password  = await bcrypt.hash(this.password,  12);
  }
  if (this.isModified('mfaSecret')) {
    this.mfaSecret = await bcrypt.hash(this.mfaSecret, 12);
  }
  next();
});

adminSchema.methods.comparePassword = function (plaintext) {
  return bcrypt.compare(plaintext, this.password);
};
adminSchema.methods.compareMfa = function (code) {
  return bcrypt.compare(code, this.mfaSecret);
};

adminSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.password;
    delete ret.mfaSecret;
    return ret;
  },
});

module.exports = mongoose.model('Admin', adminSchema);
