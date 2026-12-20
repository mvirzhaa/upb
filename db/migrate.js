require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../src/db');

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('[migrate] skema database siap.');
  await pool.end();
})().catch((e) => { console.error('[migrate] gagal:', e.message); process.exit(1); });
