const rateLimit = require('express-rate-limit');
const sitemap = require('../sitemap');

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const leaves = [];
const byPath = new Map();
for (const sec of sitemap) {
  byPath.set(sec.path, { node: sec, section: null });
  for (const ch of sec.children) { byPath.set(ch.path, { node: ch, section: sec }); leaves.push({ ...ch, section: sec }); }
}

function crumbsFor(path, lang) {
  const i = lang === 'en' ? 1 : 0;
  const hit = byPath.get(path);
  const out = [{ label: lang === 'en' ? 'Home' : 'Beranda', href: '/' }];
  if (!hit) return out;
  if (hit.section) out.push({ label: hit.section.title[i], href: hit.section.path });
  out.push({ label: hit.node.title[i] });
  return out;
}

// Render dengan judul & breadcrumb otomatis dari sitemap
function view(req, res, name, data = {}) {
  const hit = byPath.get(req.path);
  const i = req.lang === 'en' ? 1 : 0;
  if (!data.title && hit) data.title = hit.node.title[i];
  if (!data.crumbs) data.crumbs = crumbsFor(req.path, req.lang);
  if (!data.lead && hit) data.lead = (hit.node.desc || [])[i] || '';
  res.render(name, data);
}

const str = (v, max = 255) => String(v === undefined || v === null ? '' : v).trim().slice(0, max);
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 254;
const intOr = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const like = (q) => '%' + String(q).replace(/[\\%_]/g, (m) => '\\' + m) + '%';

const formLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 15, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res) => res.status(429).render('error', { layout: 'layouts/public', code: 429, message: 'Terlalu banyak pengiriman. Coba lagi beberapa menit lagi.' }),
});
const lookupLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res) => res.status(429).render('error', { layout: 'layouts/public', code: 429, message: 'Terlalu banyak pencarian. Coba lagi sebentar lagi.' }),
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test', skipSuccessfulRequests: true,
  handler: (req, res) => res.status(429).render('error', { layout: 'layouts/public', code: 429, message: 'Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.' }),
});

function pager(total, page, per) {
  const pages = Math.max(1, Math.ceil(total / per));
  return { total, page: Math.min(Math.max(1, page), pages), pages, per };
}

module.exports = { h, view, crumbsFor, leaves, byPath, str, isEmail, intOr, like, formLimiter, lookupLimiter, loginLimiter, pager };
