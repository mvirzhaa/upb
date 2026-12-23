const { one } = require('../db');

const HOME = {
  admin: '/dashboard-admin-upb',
  instruktur: '/dashboard-instruktur',
  peserta: '/dashboard-peserta',
  mitra: '/dashboard-mitra-atau-fakultas',
};

async function loadUser(req, res, next) {
  res.locals.user = null;
  req.user = null;
  try {
    const id = req.session && req.session.userId;
    if (id) {
      const u = await one(
        `SELECT u.id, u.name, u.email, u.role, u.nim, u.phone, u.faculty_id, u.cohort_id, u.org_name, u.bio,
                u.consent_public, u.anonymize, u.active, f.name_id AS faculty_name
           FROM users u LEFT JOIN faculties f ON f.id = u.faculty_id WHERE u.id = $1`, [id]);
      if (u && u.active) { req.user = u; res.locals.user = u; }
      else { delete req.session.userId; }
    }
    next();
  } catch (e) { next(e); }
}

function requireLogin(req, res, next) {
  if (req.user) return next();
  if (req.method === 'GET') req.session.returnTo = req.originalUrl;
  req.flash('warn', 'Silakan masuk terlebih dahulu.');
  return res.redirect('/masuk');
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      if (req.method === 'GET') req.session.returnTo = req.originalUrl;
      req.flash('warn', 'Silakan masuk terlebih dahulu.');
      return res.redirect(roles.length === 1 && roles[0] === 'admin' ? '/admin/masuk' : '/masuk');
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).render('error', { layout: 'layouts/public', code: 403, message: 'Anda tidak memiliki akses ke halaman ini.' });
    }
    next();
  };
}

module.exports = { loadUser, requireLogin, requireRole, HOME };
