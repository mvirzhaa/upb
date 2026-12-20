require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const expressLayouts = require('express-ejs-layouts');
const rateLimit = require('express-rate-limit');
const { pool } = require('./db');
const locals = require('./middleware/locals');
const csrf = require('./middleware/csrf');
const { loadUser, requireRole } = require('./middleware/auth');

const isProd = process.env.NODE_ENV === 'production';
const rawBase = (process.env.BASE_PATH || '').trim().replace(/\/+$/, '');
const basePath = rawBase && !rawBase.startsWith('/') ? `/${rawBase}` : rawBase;
const escapedBase = basePath.slice(1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const htmlAttrRe = basePath
  ? new RegExp(`(href|action|src)="\\/(?!\\/)(?!${escapedBase}(?:\\/|\\?|"|$))`, 'g')
  : null;

function prefixUrl(url) {
  if (!basePath || typeof url !== 'string') return url;
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  if (url === basePath || url.startsWith(basePath + '/') || url.startsWith(basePath + '?')) return url;
  return basePath + url;
}

const app = express();

if (isProd && !process.env.SESSION_SECRET) { console.error('SESSION_SECRET wajib diisi di produksi'); process.exit(1); }
if (isProd && (process.env.SESSION_SECRET || '').length < 32) { console.error('SESSION_SECRET minimal 32 karakter'); process.exit(1); }

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'layouts/public');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
      'img-src': ["'self'", 'data:', 'https:'],
      'frame-src': ['https://www.youtube-nocookie.com'],
      'object-src': ["'none'"],
      'form-action': ["'self'"],
      'upgrade-insecure-requests': isProd ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'same-origin' },
}));

const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.json({ limit: '100kb' }));

app.use(session({
  store: new PgStore({ pool, createTableIfMissing: true, tableName: 'session' }),
  name: 'upb.sid',
  secret: process.env.SESSION_SECRET || 'dev-secret-hanya-untuk-pengembangan',
  resave: false,
  saveUninitialized: false,
  cookie: { path: basePath || '/', httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: 1000 * 60 * 60 * 8 },
}));

if (basePath) {
  app.use((req, res, next) => {
    const origRedirect = res.redirect.bind(res);
    res.redirect = (a, b) => (typeof a === 'number' ? origRedirect(a, prefixUrl(b)) : origRedirect(prefixUrl(a)));
    const origRender = res.render.bind(res);
    res.render = (view, options, cb) => {
      if (typeof options === 'function') { cb = options; options = undefined; }
      const done = (err, html) => {
        if (err) return cb ? cb(err) : next(err);
        const out = htmlAttrRe ? html.replace(htmlAttrRe, (m, attr) => `${attr}="${basePath}/`) : html;
        if (cb) return cb(null, out);
        res.send(out);
      };
      return origRender(view, options, done);
    };
    next();
  });
}

app.use(rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test' }));

// ---- rute (dapat di-mount di subpath via BASE_PATH, mis. /upb-uika)
const mount = express.Router();
mount.use('/uploads', express.static(uploadDir, { maxAge: '7d', index: false, setHeaders: (res) => res.setHeader('Content-Disposition', 'inline') }));
mount.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: isProd ? '1d' : 0, index: false }));
mount.use(locals);
mount.use(loadUser);
mount.use(csrf);

mount.use('/', require('./routes/public'));
mount.use('/', require('./routes/auth'));
mount.use('/dashboard-peserta', requireRole('peserta'), require('./routes/peserta'));
mount.use('/dashboard-instruktur', requireRole('instruktur', 'admin'), require('./routes/instruktur'));
mount.use('/dashboard-mitra-atau-fakultas', requireRole('mitra', 'admin'), require('./routes/mitra'));
mount.use('/dashboard-admin-upb', requireRole('admin'), require('./routes/admin'));

mount.use((req, res) => {
  res.status(404).render('error', { layout: 'layouts/public', code: 404, message: res.locals.t('Halaman tidak ditemukan.', 'Page not found.') });
});

app.use(basePath || '/', mount);

app.use((req, res) => {
  res.status(404).type('text/plain').send('Not Found');
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[error]', req.method, req.originalUrl, err);
  if (res.headersSent) return;
  const code = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran berkas terlalu besar.'
    : (code < 500 || !isProd ? err.message : 'Terjadi kesalahan pada server.');
  res.status(code).render('error', { layout: 'layouts/public', code, message: msg });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`UPB UIKA berjalan di http://localhost:${PORT}`));
}
module.exports = app;
