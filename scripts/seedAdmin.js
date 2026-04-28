/**
 * scripts/seedAdmin.js
 * Run once to create your first admin account.
 *
 * Usage:
 *   node scripts/seedAdmin.js
 *
 * Or set env vars inline:
 *   ADMIN_ID=ADM-123456 ADMIN_EMAIL=admin@you.com \
 *   ADMIN_PASS=StrongPass123 ADMIN_MFA=482910 \
 *   node scripts/seedAdmin.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Admin    = require('../models/Admin');
const readline = require('readline');

function ask(rl, question) {
  return new Promise(resolve => rl.question(question, resolve));
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('✅  Connected to MongoDB\n');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  const adminId  = process.env.ADMIN_ID    || await ask(rl, 'Admin ID (e.g. ADM-100001): ');
  const email    = process.env.ADMIN_EMAIL || await ask(rl, 'Email: ');
  const password = process.env.ADMIN_PASS  || await ask(rl, 'Password (min 8 chars): ');
  const mfaCode  = process.env.ADMIN_MFA   || await ask(rl, 'MFA code (6 digits): ');

  rl.close();

  try {
    const admin = await Admin.create({
      adminId:   adminId.trim().toUpperCase(),
      email:     email.trim().toLowerCase(),
      password:  password.trim(),
      mfaSecret: mfaCode.trim(),
    });
    console.log(`\n✅  Admin created successfully!`);
    console.log(`    ID:    ${admin.adminId}`);
    console.log(`    Email: ${admin.email}`);
    console.log(`\n    Keep your MFA code safe — it cannot be recovered.`);
  } catch (err) {
    if (err.code === 11000) {
      console.error('\n❌  An admin with that ID or email already exists.');
    } else {
      console.error('\n❌  Error:', err.message);
    }
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
