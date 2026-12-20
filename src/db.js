require('dotenv').config();
const { Pool, types } = require('pg');

// DATE tetap string 'YYYY-MM-DD' (hindari pergeseran zona waktu); NUMERIC/BIGINT jadi angka JS
types.setTypeParser(1082, v => v);
types.setTypeParser(1700, v => (v === null ? null : parseFloat(v)));
types.setTypeParser(20, v => (v === null ? null : parseInt(v, 10)));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  options: '-c timezone=Asia/Jakarta',
});
pool.on('error', (e) => console.error('[pg] pool error:', e.message));

const query = (text, params) => pool.query(text, params);
const many = async (text, params) => (await pool.query(text, params)).rows;
const one = async (text, params) => (await pool.query(text, params)).rows[0] || null;

async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, many, one, tx };
