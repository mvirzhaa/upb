const express = require('express');
const bcrypt = require('bcryptjs');
const { many, one, query } = require('../db');
const util = require('../util');
const { HOME, requireLogin } = require('../middleware/auth');
const { h, str, isEmail, intOr, formLimiter, loginLimiter } = require('./helpers');

const router = express.Router();
const DUMMY_HASH = bcrypt.hashSync('dummy-password-untuk-menyamakan-waktu', 10);

function startSession(req, user, next, done) {
  const returnTo = req.session.returnTo;
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    if (returnTo) req.session.returnTo = returnTo;
    req.session.save((e2) => (e2 ? next(e2) : done()));
  });
}

router.get('/admin', (req, res) => {
  if (!req.user) {
    req.session.returnTo = HOME.admin;
    return res.redirect('/admin/masuk');
  }
  return res.redirect(HOME.admin);
});

router.get('/admin/masuk', (req, res) => {
  if (req.user && req.user.role === 'admin') return res.redirect(HOME.admin);
  res.render('auth/login', { title: res.locals.t('Masuk Admin', 'Admin Sign in'), lead: '', crumbs: [], next: util.safeNext(req.query.next, ''), email: '', adminMode: true, loginAction: '/admin/masuk' });
});

router.post('/admin/masuk', loginLimiter, h(async (req, res, next) => {
  const email = str(req.body.email, 254).toLowerCase();
  const password = String(req.body.password || '').slice(0, 200);
  const u = await one('SELECT id, role, password_hash, active FROM users WHERE lower(email) = $1', [email]);
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok || !u.active || u.role !== 'admin') {
    return res.status(401).render('auth/login', { title: res.locals.t('Masuk Admin', 'Admin Sign in'), lead: '', crumbs: [], next: util.safeNext(req.body.next, ''), email, adminMode: true, loginAction: '/admin/masuk', error: res.locals.t('Email atau kata sandi salah.', 'Incorrect email or password.') });
  }
  await query('UPDATE users SET last_login = now() WHERE id = $1', [u.id]);
  const target = util.safeNext(req.body.next, '') || util.safeNext(req.session.returnTo, '') || HOME.admin;
  startSession(req, u, next, () => { delete req.session.returnTo; res.redirect(target); });
}));

router.get('/masuk', (req, res) => {
  if (req.user) return res.redirect(HOME[req.user.role] || '/');
  res.render('auth/login', { title: res.locals.t('Masuk', 'Sign in'), lead: '', crumbs: [], next: util.safeNext(req.query.next, ''), email: '' });
});

router.post('/masuk', loginLimiter, h(async (req, res, next) => {
  const email = str(req.body.email, 254).toLowerCase();
  const password = String(req.body.password || '').slice(0, 200);
  const u = await one('SELECT id, role, password_hash, active FROM users WHERE lower(email) = $1', [email]);
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok || !u.active || u.role === 'admin') {
    return res.status(401).render('auth/login', { title: res.locals.t('Masuk', 'Sign in'), lead: '', crumbs: [], next: util.safeNext(req.body.next, ''), email, error: res.locals.t('Email atau kata sandi salah.', 'Incorrect email or password.') });
  }
  await query('UPDATE users SET last_login = now() WHERE id = $1', [u.id]);
  const target = util.safeNext(req.body.next, '') || util.safeNext(req.session.returnTo, '') || HOME[u.role] || '/';
  startSession(req, u, next, () => { delete req.session.returnTo; res.redirect(target); });
}));

router.post('/keluar', (req, res) => {
  req.session.destroy(() => { res.clearCookie('upb.sid'); res.redirect('/'); });
});

router.get('/daftar', h(async (req, res) => {
  if (req.user) return res.redirect(HOME[req.user.role] || '/');
  const [faculties, cohorts] = await Promise.all([many('SELECT id, name_id, name_en FROM faculties ORDER BY id'), many('SELECT id, name FROM cohorts ORDER BY year DESC NULLS LAST')]);
  res.render('auth/register', { title: res.locals.t('Daftar Akun Peserta', 'Create Participant Account'), lead: '', crumbs: [], faculties, cohorts, form: {}, errors: [], next: util.safeNext(req.query.next, '') });
}));

router.post('/daftar', formLimiter, h(async (req, res, next) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const form = { name: str(b.name, 120), email: str(b.email, 254).toLowerCase(), nim: str(b.nim, 30), phone: str(b.phone, 30), faculty_id: intOr(b.faculty_id), cohort_id: intOr(b.cohort_id) };
  const errors = [];
  if (form.name.length < 3) errors.push('Nama lengkap wajib diisi.');
  if (!isEmail(form.email)) errors.push('Email tidak valid.');
  const pw = String(b.password || '');
  if (pw.length < 8 || pw.length > 100) errors.push('Kata sandi minimal 8 karakter.');
  if (pw !== String(b.password2 || '')) errors.push('Konfirmasi kata sandi tidak sama.');
  if (!b.agree) errors.push('Anda harus menyetujui kebijakan privasi.');
  if (!errors.length && await one('SELECT 1 FROM users WHERE lower(email) = $1', [form.email])) errors.push('Email sudah terdaftar. Silakan masuk.');
  if (errors.length) {
    const [faculties, cohorts] = await Promise.all([many('SELECT id, name_id, name_en FROM faculties ORDER BY id'), many('SELECT id, name FROM cohorts ORDER BY year DESC NULLS LAST')]);
    return res.status(422).render('auth/register', { title: res.locals.t('Daftar Akun Peserta', 'Create Participant Account'), lead: '', crumbs: [], faculties, cohorts, form, errors, next: util.safeNext(b.next, '') });
  }
  const hash = await bcrypt.hash(pw, 11);
  const u = await one(`INSERT INTO users (name, email, password_hash, role, nim, phone, faculty_id, cohort_id) VALUES ($1,$2,$3,'peserta',$4,$5,$6,$7) RETURNING id, role`,
    [form.name, form.email, hash, form.nim || null, form.phone || null, form.faculty_id, form.cohort_id]);
  req.flash('success', 'Akun berhasil dibuat. Selamat datang di UPB UIKA!');
  const target = util.safeNext(b.next, '') || HOME.peserta;
  startSession(req, u, next, () => res.redirect(target));
}));

// ---- akun (semua peran): ubah nama, telepon, kata sandi
router.get('/akun', requireLogin, (req, res) => {
  res.render('auth/account', { layout: 'layouts/dashboard', title: 'Akun Saya', errors: [], nav: req.user.role });
});

router.post('/akun', requireLogin, formLimiter, h(async (req, res) => {
  const b = req.body;
  const errors = [];
  const name = str(b.name, 120); const phone = str(b.phone, 30);
  if (name.length < 3) errors.push('Nama wajib diisi.');
  let hash = null;
  if (b.new_password) {
    const row = await one('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!(await bcrypt.compare(String(b.current_password || ''), row.password_hash))) errors.push('Kata sandi saat ini salah.');
    if (String(b.new_password).length < 8) errors.push('Kata sandi baru minimal 8 karakter.');
    if (b.new_password !== b.new_password2) errors.push('Konfirmasi kata sandi baru tidak sama.');
    if (!errors.length) hash = await bcrypt.hash(String(b.new_password), 11);
  }
  if (errors.length) return res.status(422).render('auth/account', { layout: 'layouts/dashboard', title: 'Akun Saya', errors, nav: req.user.role });
  await query('UPDATE users SET name = $1, phone = $2' + (hash ? ', password_hash = $4' : '') + ' WHERE id = $3', hash ? [name, phone || null, req.user.id, hash] : [name, phone || null, req.user.id]);
  req.flash('success', 'Akun diperbarui.');
  res.redirect('/akun');
}));

module.exports = router;
