const crypto = require('crypto');

const TZ = 'Asia/Jakarta';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa 0/O/1/I agar mudah dibaca

function randomCode(len = 8, prefix = '') {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
  return prefix ? `${prefix}-${s}` : s;
}

function slugify(s) {
  return String(s || '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' dan ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

// "Widya Sari" -> "W*** S."
function anonymize(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Peserta';
  const first = parts[0][0].toUpperCase() + '***';
  const last = parts.length > 1 ? ' ' + parts[parts.length - 1][0].toUpperCase() + '.' : '';
  return first + last;
}

function maskNim(nim) {
  const s = String(nim || '');
  if (s.length <= 4) return s ? '••••' : '';
  return s.slice(0, 2) + '•'.repeat(s.length - 4) + s.slice(-2);
}

function toDate(d) {
  if (!d) return null;
  if (d instanceof Date) return d;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Date(d + 'T12:00:00+07:00');
  return new Date(d);
}

function fmtDate(d, lang = 'id', opts) {
  const dt = toDate(d);
  if (!dt || isNaN(dt)) return '';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', opts || { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(dt);
}

function fmtDateTime(d, lang = 'id') {
  const dt = toDate(d);
  if (!dt || isNaN(dt)) return '';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ, hour12: false,
  }).format(dt) + ' WIB';
}

function fmtTime(d) {
  const dt = toDate(d);
  if (!dt || isNaN(dt)) return '';
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: TZ, hour12: false }).format(dt).replace('.', ':');
}

// nilai untuk <input type="datetime-local"> (waktu Jakarta)
function dtLocal(d) {
  const dt = toDate(d);
  if (!dt || isNaN(dt)) return '';
  const p = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(dt);
  return p.replace(' ', 'T');
}

function rupiah(n) {
  if (n === null || n === undefined || n === '') return '';
  if (Number(n) === 0) return 'Gratis';
  return 'Rp' + Number(n).toLocaleString('id-ID');
}

function csvEscape(v) {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : (typeof v === 'object' ? JSON.stringify(v) : String(v));
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah formula injection di Excel
  return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function toCsv(rows, columns) {
  const cols = columns || (rows[0] ? Object.keys(rows[0]) : []);
  const lines = [cols.map(csvEscape).join(',')];
  for (const r of rows) lines.push(cols.map((c) => csvEscape(r[c])).join(','));
  return '\ufeff' + lines.join('\r\n'); // BOM agar Excel membaca UTF-8
}

function youtubeId(url) {
  const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(String(url || ''));
  return m ? m[1] : null;
}

function safeNext(next, fallback = '/') {
  if (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')) return next;
  return fallback;
}

function levelFromPercent(p) {
  if (p >= 85) return 'C1';
  if (p >= 65) return 'B2';
  if (p >= 45) return 'B1';
  if (p >= 25) return 'A2';
  return 'A1';
}

function icsEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

module.exports = {
  TZ, randomCode, slugify, anonymize, maskNim, toDate, fmtDate, fmtDateTime, fmtTime, dtLocal, rupiah,
  csvEscape, toCsv, youtubeId, safeNext, levelFromPercent, icsEscape,
};
