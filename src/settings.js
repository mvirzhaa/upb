const { many } = require('./db');

let cache = null;
let loadedAt = 0;

async function load(force = false) {
  if (!force && cache && Date.now() - loadedAt < 30000) return cache;
  const rows = await many('SELECT key, value_id, value_en FROM settings');
  cache = {};
  for (const r of rows) cache[r.key] = { id: r.value_id || '', en: r.value_en || '' };
  loadedAt = Date.now();
  return cache;
}

function clear() { cache = null; }

module.exports = { load, clear };
