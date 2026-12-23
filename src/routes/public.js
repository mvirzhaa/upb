const express = require('express');
const QRCode = require('qrcode');
const { many, one, query, tx } = require('../db');
const util = require('../util');
const sitemap = require('../sitemap');
const settings = require('../settings');
const { h, view, leaves, str, isEmail, intOr, like, formLimiter, lookupLimiter, pager } = require('./helpers');

const router = express.Router();

const SESSION_SQL = `
  SELECT s.*, t.name AS test_name, t.slug AS test_slug, t.category AS test_category,
         (SELECT count(*) FROM exam_registrations r WHERE r.session_id = s.id AND r.status <> 'cancelled') AS registered,
         (s.status = 'open' AND CURRENT_DATE <= COALESCE(s.reg_deadline, s.exam_date - 1)) AS reg_open
    FROM exam_sessions s JOIN tests t ON t.id = s.test_id`;

// ------------------------------------------------------------------ bahasa, robots, sitemap.xml
router.get('/bahasa/:code', (req, res) => {
  const code = req.params.code === 'en' ? 'en' : 'id';
  res.setHeader('Set-Cookie', `upb_lang=${code}; Path=${res.locals.basePath || '/'}; Max-Age=31536000; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  res.redirect(util.safeNext(req.query.next, '/'));
});

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /dashboard-\nDisallow: /masuk\nDisallow: /daftar\nDisallow: /cari\nSitemap: ${res.locals.baseUrl}/sitemap.xml\n`);
});

router.get('/sitemap.xml', h(async (req, res) => {
  const base = res.locals.baseUrl;
  const urls = ['/'];
  sitemap.forEach((s) => { urls.push(s.path); s.children.forEach((c) => urls.push(c.path)); });
  (await many('SELECT slug FROM tests WHERE published')).forEach((t) => urls.push('/sertifikasi/katalog-tes/' + t.slug));
  (await many('SELECT slug FROM programs WHERE published')).forEach((p) => urls.push('/pelatihan/program/' + p.slug));
  (await many('SELECT slug FROM events WHERE published')).forEach((e) => urls.push('/jadwal-dan-kegiatan/event/' + e.slug));
  const esc = (s) => s.replace(/&/g, '&amp;');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(base + u)}</loc></url>`).join('\n')}\n</urlset>`);
}));

// ------------------------------------------------------------------ beranda
router.get('/', h(async (req, res) => {
  const [stats, sessions, events, programs, categories] = await Promise.all([
    one(`SELECT (SELECT count(*) FROM tests WHERE published) AS tests,
                (SELECT count(*) FROM exam_sessions WHERE exam_date >= CURRENT_DATE AND status = 'open') AS sessions,
                (SELECT count(*) FROM programs WHERE published) AS programs,
                (SELECT count(*) FROM enrollments WHERE status = 'aktif') AS participants,
                (SELECT count(*) FROM certificates WHERE status = 'valid') AS certificates,
                (SELECT count(*) FROM internships WHERE status IN ('berjalan','selesai')) AS interns,
                (SELECT count(*) FROM batches WHERE status = 'open') AS open_batches`),
    many(`${SESSION_SQL} WHERE s.exam_date >= CURRENT_DATE AND s.status <> 'done' AND t.published ORDER BY s.exam_date, s.start_time LIMIT 4`),
    many(`SELECT * FROM events WHERE published AND start_at >= now() ORDER BY start_at LIMIT 4`),
    many(`SELECT p.*, (SELECT min(start_date) FROM batches b WHERE b.program_id = p.id AND b.status = 'open' AND b.start_date >= CURRENT_DATE) AS next_start
            FROM programs p WHERE p.published ORDER BY p.sort, p.id LIMIT 6`),
    many(`SELECT DISTINCT category FROM tests WHERE published ORDER BY category`),
  ]);
  res.render('public/home', { stats, sessions, events, programs, categories, title: '', crumbs: null, bodyClass: 'home' });
}));

// ------------------------------------------------------------------ pencarian cepat
router.get('/cari', h(async (req, res) => {
  const q = str(req.query.q, 80);
  const jenis = ['tes', 'program', 'kegiatan', 'halaman'].includes(req.query.jenis) ? req.query.jenis : '';
  const r = { tests: [], programs: [], events: [], pages: [], faqs: [] };
  if (q.length >= 2) {
    const p = [like(q)];
    const jobs = [];
    if (!jenis || jenis === 'tes') jobs.push(many(`SELECT slug, name, category, description_id, description_en FROM tests WHERE published AND (name ILIKE $1 OR category ILIKE $1 OR code ILIKE $1 OR description_id ILIKE $1 OR description_en ILIKE $1) ORDER BY sort LIMIT 10`, p).then((x) => { r.tests = x; }));
    if (!jenis || jenis === 'program') jobs.push(many(`SELECT slug, category, language, title_id, title_en, summary_id, summary_en FROM programs WHERE published AND (title_id ILIKE $1 OR title_en ILIKE $1 OR summary_id ILIKE $1 OR summary_en ILIKE $1 OR language ILIKE $1) ORDER BY sort LIMIT 10`, p).then((x) => { r.programs = x; }));
    if (!jenis || jenis === 'kegiatan') jobs.push(many(`SELECT slug, type, title_id, title_en, start_at FROM events WHERE published AND (title_id ILIKE $1 OR title_en ILIKE $1 OR description_id ILIKE $1 OR subtype ILIKE $1) ORDER BY start_at DESC LIMIT 10`, p).then((x) => { r.events = x; }));
    if (!jenis || jenis === 'halaman') {
      jobs.push(many(`SELECT slug, title_id, title_en, summary_id, summary_en FROM pages WHERE published AND (title_id ILIKE $1 OR title_en ILIKE $1 OR summary_id ILIKE $1 OR body_id ILIKE $1 OR body_en ILIKE $1) LIMIT 10`, p).then((x) => { r.pages = x; }));
      jobs.push(many(`SELECT id, q_id, q_en FROM faqs WHERE published AND (q_id ILIKE $1 OR q_en ILIKE $1 OR a_id ILIKE $1 OR a_en ILIKE $1) LIMIT 5`, p).then((x) => { r.faqs = x; }));
    }
    await Promise.all(jobs);
  }
  const total = r.tests.length + r.programs.length + r.events.length + r.pages.length + r.faqs.length;
  res.render('public/search', { q, jenis, r, total, title: req.lang === 'en' ? 'Search' : 'Pencarian', lead: '', crumbs: [{ label: req.lang === 'en' ? 'Home' : 'Beranda', href: '/' }, { label: req.lang === 'en' ? 'Search' : 'Pencarian' }] });
}));

// ------------------------------------------------------------------ SERTIFIKASI
router.get('/sertifikasi/katalog-tes', h(async (req, res) => {
  const kategori = str(req.query.kategori, 60);
  const tests = await many(
    `SELECT t.*, (SELECT min(s.exam_date) FROM exam_sessions s WHERE s.test_id = t.id AND s.status = 'open' AND s.exam_date >= CURRENT_DATE) AS next_date
       FROM tests t WHERE t.published AND ($1 = '' OR t.category = $1) ORDER BY t.category, t.sort, t.name`, [kategori]);
  const categories = await many('SELECT DISTINCT category FROM tests WHERE published ORDER BY category');
  view(req, res, 'public/tests', { tests, categories, kategori });
}));

router.get('/sertifikasi/katalog-tes/:slug', h(async (req, res, next) => {
  const test = await one('SELECT * FROM tests WHERE slug = $1 AND published', [req.params.slug]);
  if (!test) return next();
  const sessions = await many(`${SESSION_SQL} WHERE s.test_id = $1 AND s.exam_date >= CURRENT_DATE AND s.status <> 'done' ORDER BY s.exam_date`, [test.id]);
  const i = req.lang === 'en' ? 1 : 0;
  const crumbs = [{ label: i ? 'Home' : 'Beranda', href: '/' }, { label: sitemap[1].title[i], href: '/sertifikasi' }, { label: sitemap[1].children[0].title[i], href: '/sertifikasi/katalog-tes' }, { label: test.name }];
  res.render('public/test-detail', { test, sessions, title: test.name, lead: test.category, crumbs });
}));

router.get('/sertifikasi/jadwal-dan-kuota-ujian', h(async (req, res) => {
  const tes = intOr(req.query.tes);
  const sessions = await many(`${SESSION_SQL} WHERE s.exam_date >= CURRENT_DATE AND s.status <> 'done' AND t.published AND ($1::int IS NULL OR s.test_id = $1) ORDER BY s.exam_date, s.start_time`, [tes]);
  const tests = await many('SELECT id, name FROM tests WHERE published ORDER BY name');
  view(req, res, 'public/sessions', { sessions, tests, tes });
}));

async function loadSession(id) {
  return one(`${SESSION_SQL} WHERE s.id = $1`, [id]);
}

router.get('/sertifikasi/daftar/:id', h(async (req, res, next) => {
  const s = await loadSession(intOr(req.params.id, 0));
  if (!s) return next();
  const faculties = await many('SELECT id, name_id, name_en FROM faculties ORDER BY id');
  const i = req.lang === 'en' ? 1 : 0;
  res.render('public/register-exam', {
    s, faculties, form: {}, errors: [], title: (i ? 'Register: ' : 'Daftar: ') + s.test_name, lead: util.fmtDate(s.exam_date, req.lang),
    crumbs: [{ label: i ? 'Home' : 'Beranda', href: '/' }, { label: sitemap[1].title[i], href: '/sertifikasi' }, { label: sitemap[1].children[1].title[i], href: '/sertifikasi/jadwal-dan-kuota-ujian' }, { label: i ? 'Register' : 'Daftar' }],
  });
}));

router.post('/sertifikasi/daftar/:id', formLimiter, h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const b = req.body;
  if (b.website) return res.redirect('/'); // honeypot
  const form = { name: str(b.name, 120), email: str(b.email, 254).toLowerCase(), phone: str(b.phone, 30), nim: str(b.nim, 30), faculty_id: intOr(b.faculty_id), institution: str(b.institution, 120) };
  const errors = [];
  if (form.name.length < 3) errors.push(res.locals.t('Nama lengkap wajib diisi.', 'Full name is required.'));
  if (!isEmail(form.email)) errors.push(res.locals.t('Email tidak valid.', 'Invalid email.'));
  if (!/^[0-9+\-\s]{8,20}$/.test(form.phone)) errors.push(res.locals.t('Nomor WhatsApp/HP tidak valid.', 'Invalid phone number.'));
  if (!b.agree) errors.push(res.locals.t('Anda harus menyetujui ketentuan ujian dan kebijakan privasi.', 'You must accept the exam rules and privacy policy.'));
  let reg = null;
  if (!errors.length) {
    const out = await tx(async (c) => {
      const s = (await c.query(`SELECT s.*, (s.status = 'open' AND CURRENT_DATE <= COALESCE(s.reg_deadline, s.exam_date - 1)) AS reg_open FROM exam_sessions s WHERE s.id = $1 FOR UPDATE`, [id])).rows[0];
      if (!s) return { err: 'notfound' };
      if (!s.reg_open) return { err: res.locals.t('Pendaftaran untuk sesi ini sudah ditutup.', 'Registration for this session is closed.') };
      const cnt = (await c.query(`SELECT count(*)::int AS n FROM exam_registrations WHERE session_id = $1 AND status <> 'cancelled'`, [id])).rows[0].n;
      if (cnt >= s.quota) return { err: res.locals.t('Mohon maaf, kuota sesi ini sudah penuh.', 'Sorry, this session is full.') };
      const dup = (await c.query(`SELECT 1 FROM exam_registrations WHERE session_id = $1 AND lower(email) = $2 AND status <> 'cancelled'`, [id, form.email])).rows[0];
      if (dup) return { err: res.locals.t('Email ini sudah terdaftar pada sesi tersebut.', 'This email is already registered for the session.') };
      for (let k = 0; k < 5; k++) {
        const code = util.randomCode(8, 'UPB');
        try {
          const r = await c.query(
            `INSERT INTO exam_registrations (session_id, user_id, name, email, phone, nim, faculty_id, institution, reg_code)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING reg_code`,
            [id, req.user ? req.user.id : null, form.name, form.email, form.phone, form.nim || null, form.faculty_id, form.institution || null, code]);
          return { code: r.rows[0].reg_code };
        } catch (e) { if (e.code !== '23505') throw e; }
      }
      return { err: 'Gagal membuat kode pendaftaran, coba lagi.' };
    });
    if (out.err === 'notfound') return next();
    if (out.err) errors.push(out.err); else reg = out.code;
  }
  if (reg) return res.redirect('/sertifikasi/pendaftaran/' + reg);
  const s = await loadSession(id);
  if (!s) return next();
  const faculties = await many('SELECT id, name_id, name_en FROM faculties ORDER BY id');
  const i = req.lang === 'en' ? 1 : 0;
  res.status(422).render('public/register-exam', {
    s, faculties, form, errors, title: (i ? 'Register: ' : 'Daftar: ') + s.test_name, lead: util.fmtDate(s.exam_date, req.lang),
    crumbs: [{ label: i ? 'Home' : 'Beranda', href: '/' }, { label: sitemap[1].title[i], href: '/sertifikasi' }, { label: i ? 'Register' : 'Daftar' }],
  });
}));

router.get('/sertifikasi/pendaftaran/:code', lookupLimiter, h(async (req, res, next) => {
  const r = await one(`SELECT r.*, s.exam_date, s.start_time, s.location, s.mode, t.name AS test_name FROM exam_registrations r
                         JOIN exam_sessions s ON s.id = r.session_id JOIN tests t ON t.id = s.test_id WHERE r.reg_code = $1`, [str(req.params.code, 20).toUpperCase()]);
  if (!r) return next();
  const i = req.lang === 'en' ? 1 : 0;
  res.render('public/reg-confirm', { r, title: i ? 'Registration Received' : 'Pendaftaran Diterima', lead: r.test_name, crumbs: [{ label: i ? 'Home' : 'Beranda', href: '/' }, { label: i ? 'Registration' : 'Pendaftaran' }] });
}));

// ---- placement test (ukur level awal)
async function languageCards(useFor) {
  return many(`SELECT language, count(*)::int AS n FROM questions WHERE published AND use_for = ANY($1) GROUP BY language ORDER BY language`, [useFor]);
}

router.get('/sertifikasi/simulasi-dan-placement-test', h(async (req, res) => {
  const bahasa = str(req.query.bahasa, 60);
  if (!bahasa) return view(req, res, 'public/quiz-start', { mode: 'placement', languages: await languageCards(['placement', 'keduanya']), action: req.path });
  const questions = await many(`SELECT id, language, skill, level, question, opt_a, opt_b, opt_c, opt_d FROM questions
                                 WHERE published AND language = $1 AND use_for IN ('placement','keduanya') ORDER BY random() LIMIT 20`, [bahasa]);
  if (!questions.length) { req.flash('warn', res.locals.t('Belum ada soal untuk bahasa tersebut.', 'No questions for that language yet.')); return res.redirect(req.path); }
  view(req, res, 'public/quiz', { mode: 'placement', bahasa, questions, result: null, action: req.path });
}));

router.post('/sertifikasi/simulasi-dan-placement-test', formLimiter, h(async (req, res) => {
  const b = req.body;
  const bahasa = str(b.bahasa, 60);
  const ids = String(b.qids || '').split(',').map((x) => parseInt(x, 10)).filter(Number.isFinite).slice(0, 50);
  const qs = ids.length ? await many(`SELECT id, language, skill, level, question, opt_a, opt_b, opt_c, opt_d, answer FROM questions WHERE id = ANY($1) AND language = $2 AND published`, [ids, bahasa]) : [];
  if (!qs.length) return res.redirect(req.path);
  const correct = qs.filter((q) => b['q_' + q.id] === q.answer).length;
  const percent = Math.round((correct / qs.length) * 1000) / 10;
  const level = util.levelFromPercent(percent);
  const name = str(b.name, 120) || (req.user ? req.user.name : null);
  const email = str(b.email, 254).toLowerCase() || (req.user ? req.user.email : null);
  await query(`INSERT INTO placement_attempts (user_id, name, email, language, correct, total, percent, level_label) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [req.user ? req.user.id : null, name, email, bahasa, correct, qs.length, percent, level]);
  if (req.user && req.user.role === 'peserta') {
    await query(`INSERT INTO scores (user_id, kind, label, score, max_score) VALUES ($1,'placement',$2,$3,100)`, [req.user.id, `Placement ${bahasa} (${level})`, percent]);
  }
  const programs = await many(`SELECT slug, title_id, title_en, level, category FROM programs WHERE published AND language = $1 ORDER BY sort LIMIT 4`, [bahasa]);
  view(req, res, 'public/quiz', { mode: 'placement', bahasa, questions: qs, result: { correct, total: qs.length, percent, level, programs, answers: null }, action: req.path });
}));

// ---- cek kelulusan & validasi sertifikat
router.get('/sertifikasi/cek-kelulusan-dan-validasi-sertifikat', lookupLimiter, h(async (req, res) => {
  const code = str(req.query.kode, 40).toUpperCase().replace(/\s+/g, '');
  let cert = null; let state = null;
  if (code) {
    cert = await one(`SELECT c.*, t.category FROM certificates c LEFT JOIN tests t ON t.id = c.test_id WHERE upper(c.code) = $1`, [code]);
    if (cert) {
      const expired = cert.valid_until && cert.valid_until < new Date().toISOString().slice(0, 10);
      state = cert.status === 'revoked' ? 'revoked' : (expired ? 'expired' : 'valid');
    }
  }
  view(req, res, 'public/verify', { code, cert, state, searched: !!code });
}));

router.get('/verifikasi/:code', (req, res) => res.redirect('/sertifikasi/cek-kelulusan-dan-validasi-sertifikat?kode=' + encodeURIComponent(str(req.params.code, 40))));

router.get('/sertifikasi/qr/:code.svg', lookupLimiter, h(async (req, res, next) => {
  const code = str(req.params.code, 40).toUpperCase();
  const c = await one('SELECT code FROM certificates WHERE upper(code) = $1', [code]);
  if (!c) return next();
  const svg = await QRCode.toString(`${res.locals.baseUrl}/verifikasi/${c.code}`, { type: 'svg', margin: 1, width: 200, color: { dark: '#0b4f42', light: '#ffffff' } });
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(svg);
}));

// ------------------------------------------------------------------ PELATIHAN
const PROGRAM_SQL = `
  SELECT p.*, (SELECT count(*) FROM batches b WHERE b.program_id = p.id AND b.status = 'open')::int AS open_batches,
         (SELECT min(start_date) FROM batches b WHERE b.program_id = p.id AND b.status = 'open' AND b.start_date >= CURRENT_DATE) AS next_start
    FROM programs p`;

function programList(category, key) {
  return h(async (req, res) => {
    const programs = await many(`${PROGRAM_SQL} WHERE p.published AND p.category = $1 ORDER BY p.sort, p.id`, [category]);
    view(req, res, 'public/programs', { programs, key });
  });
}
router.get('/pelatihan/program-reguler', programList('reguler', 'reguler'));
router.get('/pelatihan/program-intensif', programList('intensif', 'intensif'));
router.get('/pelatihan/kelas-khusus-fakultas-dan-dosen', programList('khusus', 'khusus'));

router.get('/pelatihan/program/:slug', h(async (req, res, next) => {
  const p = await one(`${PROGRAM_SQL} WHERE p.slug = $1 AND p.published`, [req.params.slug]);
  if (!p) return next();
  const [modules, batches, mine] = await Promise.all([
    many('SELECT * FROM modules WHERE program_id = $1 ORDER BY seq, id', [p.id]),
    many(`SELECT b.*, u.name AS instructor_name, f.name_id AS faculty_name,
                 (SELECT count(*) FROM enrollments e WHERE e.batch_id = b.id AND e.status <> 'mundur')::int AS enrolled
            FROM batches b LEFT JOIN users u ON u.id = b.instructor_id LEFT JOIN faculties f ON f.id = b.faculty_id
           WHERE b.program_id = $1 AND b.status IN ('open','running') ORDER BY b.start_date`, [p.id]),
    req.user ? many('SELECT batch_id FROM enrollments e JOIN batches b ON b.id = e.batch_id WHERE e.user_id = $1 AND b.program_id = $2', [req.user.id, p.id]) : [],
  ]);
  const i = req.lang === 'en' ? 1 : 0;
  const catKey = { reguler: 0, intensif: 1, khusus: 2 }[p.category];
  const sec = sitemap[2];
  res.render('public/program-detail', {
    p, modules, batches, enrolledIds: mine.map((x) => x.batch_id), title: p[i ? 'title_en' : 'title_id'] || p.title_id, lead: p.language || '',
    crumbs: [{ label: i ? 'Home' : 'Beranda', href: '/' }, { label: sec.title[i], href: '/pelatihan' }, { label: sec.children[catKey].title[i], href: sec.children[catKey].path }, { label: p[i ? 'title_en' : 'title_id'] || p.title_id }],
  });
}));

router.post('/pelatihan/daftar/:batchId', formLimiter, h(async (req, res) => {
  if (!req.user) { req.flash('warn', 'Silakan masuk atau daftar akun peserta terlebih dahulu.'); return res.redirect('/masuk?next=' + encodeURIComponent(req.get('referer') ? new URL(req.get('referer')).pathname : '/pelatihan')); }
  if (req.user.role !== 'peserta') { req.flash('error', 'Hanya akun peserta yang dapat mendaftar pelatihan.'); return res.redirect('/pelatihan'); }
  const batchId = intOr(req.params.batchId, 0);
  const out = await tx(async (c) => {
    const b = (await c.query(`SELECT b.*, p.slug FROM batches b JOIN programs p ON p.id = b.program_id WHERE b.id = $1 FOR UPDATE OF b`, [batchId])).rows[0];
    if (!b) return { err: 'Batch tidak ditemukan.' };
    if (b.status !== 'open') return { err: 'Pendaftaran batch ini sudah ditutup.', slug: b.slug };
    const n = (await c.query(`SELECT count(*)::int AS n FROM enrollments WHERE batch_id = $1 AND status <> 'mundur'`, [batchId])).rows[0].n;
    if (n >= b.quota) return { err: 'Kuota batch ini sudah penuh.', slug: b.slug };
    const r = await c.query(`INSERT INTO enrollments (batch_id, user_id) VALUES ($1,$2) ON CONFLICT (batch_id, user_id) DO UPDATE SET status = CASE WHEN enrollments.status = 'mundur' THEN 'aktif' ELSE enrollments.status END RETURNING id`, [batchId, req.user.id]);
    return { ok: r.rows[0].id, slug: b.slug, name: b.name };
  });
  if (out.err) { req.flash('error', out.err); return res.redirect(out.slug ? '/pelatihan/program/' + out.slug : '/pelatihan'); }
  req.flash('success', `Pendaftaran ke "${out.name}" berhasil. Lanjutkan belajar dari dashboard Anda.`);
  res.redirect('/dashboard-peserta');
}));

router.get('/pelatihan/silabus-dan-kurikulum', h(async (req, res) => {
  const programs = await many(`SELECT p.* FROM programs p WHERE p.published ORDER BY p.category, p.sort, p.id`);
  const modules = await many(`SELECT m.* FROM modules m JOIN programs p ON p.id = m.program_id WHERE p.published ORDER BY m.program_id, m.seq`);
  const byProg = {};
  modules.forEach((m) => { (byProg[m.program_id] = byProg[m.program_id] || []).push(m); });
  view(req, res, 'public/syllabus', { programs, byProg });
}));

// ------------------------------------------------------------------ MAGANG: jejak alumni
router.get('/magang-luar-negeri/jejak-alumni-magang-luar-negeri', h(async (req, res) => {
  const negara = str(req.query.negara, 60);
  const rows = await many(
    `SELECT i.id, i.destination_country, i.host_org, i.field, i.status, i.start_date, i.end_date, u.name, u.anonymize, f.name_id AS faculty_name, f.name_en AS faculty_name_en
       FROM internships i JOIN users u ON u.id = i.user_id LEFT JOIN faculties f ON f.id = u.faculty_id
      WHERE i.public_story AND u.consent_public AND u.active AND i.status IN ('berjalan','selesai') AND ($1 = '' OR i.destination_country = $1)
      ORDER BY i.end_date DESC NULLS LAST, i.id DESC`, [negara]);
  const countries = await many(`SELECT i.destination_country AS country, count(*)::int AS n FROM internships i JOIN users u ON u.id = i.user_id
                                  WHERE i.public_story AND u.consent_public AND i.status IN ('berjalan','selesai') AND i.destination_country IS NOT NULL GROUP BY 1 ORDER BY n DESC, 1`);
  const stories = await many(`SELECT t.*, f.name_id AS faculty_name FROM testimonials t LEFT JOIN faculties f ON f.id = t.faculty_id
                               WHERE t.published AND t.consent_given AND t.kind = 'cerita' AND t.destination_country IS NOT NULL AND ($1 = '' OR t.destination_country = $1) ORDER BY t.sort, t.id DESC LIMIT 6`, [negara]);
  view(req, res, 'public/alumni', { rows, countries, stories, negara });
}));

// ------------------------------------------------------------------ JADWAL & KEGIATAN
const CAT_OF = { pelatihan: 'pelatihan', sertifikasi: 'sertifikasi', workshop: 'workshop', seminar: 'workshop', placement: 'placement', kompetisi: 'kompetisi' };

router.get('/jadwal-dan-kegiatan/kalender-akademik-upb', h(async (req, res) => {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: util.TZ });
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.bulan || '') ? req.query.bulan : today.slice(0, 7);
  const jenis = ['pelatihan', 'sertifikasi', 'workshop', 'placement', 'kompetisi'].includes(req.query.jenis) ? req.query.jenis : '';
  const [Y, M] = ym.split('-').map(Number);
  const first = `${ym}-01`;
  const next = M === 12 ? `${Y + 1}-01-01` : `${Y}-${String(M + 1).padStart(2, '0')}-01`;
  const prevYm = M === 1 ? `${Y - 1}-12` : `${Y}-${String(M - 1).padStart(2, '0')}`;
  const nextYm = next.slice(0, 7);

  const [events, sessions, batches] = await Promise.all([
    many(`SELECT slug, type, title_id, title_en, to_char(start_at, 'YYYY-MM-DD') AS d, to_char(start_at, 'HH24:MI') AS tm, location FROM events WHERE published AND start_at >= $1::date AND start_at < $2::date ORDER BY start_at`, [first, next]),
    many(`SELECT s.id, s.exam_date AS d, to_char(s.start_time, 'HH24:MI') AS tm, s.location, t.name FROM exam_sessions s JOIN tests t ON t.id = s.test_id WHERE s.exam_date >= $1::date AND s.exam_date < $2::date AND t.published ORDER BY s.exam_date`, [first, next]),
    many(`SELECT b.id, b.start_date AS d, b.name, p.slug, p.title_id, p.title_en FROM batches b JOIN programs p ON p.id = b.program_id WHERE b.start_date >= $1::date AND b.start_date < $2::date AND b.status <> 'cancelled' AND p.published ORDER BY b.start_date`, [first, next]),
  ]);
  const L = req.lang === 'en';
  let items = [
    ...events.map((e) => ({ d: e.d, cat: CAT_OF[e.type], title: (L && e.title_en) || e.title_id, tm: e.tm, loc: e.location, href: '/jadwal-dan-kegiatan/event/' + e.slug })),
    ...sessions.map((s) => ({ d: s.d, cat: 'sertifikasi', title: (L ? 'Exam: ' : 'Ujian ') + s.name, tm: s.tm, loc: s.location, href: '/sertifikasi/daftar/' + s.id })),
    ...batches.map((b) => ({ d: b.d, cat: 'pelatihan', title: (L ? 'Class starts: ' : 'Kelas dimulai: ') + ((L && b.title_en) || b.title_id), tm: '', loc: b.name, href: '/pelatihan/program/' + b.slug })),
  ];
  if (jenis) items = items.filter((x) => x.cat === jenis);
  items.sort((a, b) => (a.d + (a.tm || '')).localeCompare(b.d + (b.tm || '')));

  const daysInMonth = new Date(Y, M, 0).getDate();
  const offset = (new Date(Y, M - 1, 1).getDay() + 6) % 7; // Senin = 0
  const cells = [];
  for (let k = 0; k < offset; k++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${ym}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, date: ds, today: ds === today, items: items.filter((x) => x.d === ds) });
  }
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let k = 0; k < cells.length; k += 7) weeks.push(cells.slice(k, k + 7));
  const monthLabel = new Intl.DateTimeFormat(L ? 'en-GB' : 'id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(Y, M - 1, 1)));
  view(req, res, 'public/calendar', { weeks, items, ym, prevYm, nextYm, jenis, monthLabel });
}));

router.get('/jadwal-dan-kegiatan/kalender.ics', h(async (req, res) => {
  const ev = await many(`SELECT slug, title_id, description_id, location, start_at, COALESCE(end_at, start_at + interval '2 hours') AS end_at FROM events WHERE published AND start_at >= now() - interval '30 days' ORDER BY start_at`);
  const ses = await many(`SELECT s.id, t.name, s.location, s.exam_date, s.start_time FROM exam_sessions s JOIN tests t ON t.id = s.test_id WHERE s.exam_date >= CURRENT_DATE - 30 ORDER BY s.exam_date`);
  const z = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UPB UIKA//Kalender//ID', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Kalender UPB UIKA'];
  ev.forEach((e) => lines.push('BEGIN:VEVENT', `UID:event-${e.slug}@upb`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(e.start_at)}`, `DTEND:${z(e.end_at)}`, `SUMMARY:${util.icsEscape(e.title_id)}`, `DESCRIPTION:${util.icsEscape(e.description_id)}`, `LOCATION:${util.icsEscape(e.location)}`, 'END:VEVENT'));
  ses.forEach((s) => {
    const st = new Date(`${s.exam_date}T${(s.start_time || '08:00:00').slice(0, 8)}+07:00`);
    lines.push('BEGIN:VEVENT', `UID:exam-${s.id}@upb`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(st)}`, `DTEND:${z(new Date(st.getTime() + 3 * 3600 * 1000))}`, `SUMMARY:${util.icsEscape('Ujian ' + s.name)}`, `LOCATION:${util.icsEscape(s.location)}`, 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  res.type('text/calendar; charset=utf-8').set('Content-Disposition', 'attachment; filename="kalender-upb.ics"').send(lines.join('\r\n'));
}));

function eventList(types, key) {
  return h(async (req, res) => {
    const sub = str(req.query.sub, 60);
    const upcoming = await many(`SELECT * FROM events WHERE published AND type = ANY($1) AND start_at >= now() AND ($2 = '' OR subtype = $2) ORDER BY start_at`, [types, sub]);
    const past = await many(`SELECT * FROM events WHERE published AND type = ANY($1) AND start_at < now() AND ($2 = '' OR subtype = $2) ORDER BY start_at DESC LIMIT 6`, [types, sub]);
    const subs = await many(`SELECT DISTINCT subtype FROM events WHERE published AND type = ANY($1) AND subtype IS NOT NULL ORDER BY 1`, [types]);
    view(req, res, 'public/events', { upcoming, past, subs, sub, key, archive: false });
  });
}
router.get('/jadwal-dan-kegiatan/workshop-dan-seminar', eventList(['workshop', 'seminar'], 'workshop'));
router.get('/jadwal-dan-kegiatan/kompetisi-bahasa', eventList(['kompetisi'], 'kompetisi'));

router.get('/jadwal-dan-kegiatan/arsip-dan-dokumentasi', h(async (req, res) => {
  const tahun = intOr(req.query.tahun);
  const page = intOr(req.query.page, 1);
  const per = 12;
  const total = (await one(`SELECT count(*)::int AS n FROM events WHERE published AND start_at < now() AND ($1::int IS NULL OR extract(year FROM start_at) = $1)`, [tahun])).n;
  const pg = pager(total, page, per);
  const rows = await many(`SELECT * FROM events WHERE published AND start_at < now() AND ($1::int IS NULL OR extract(year FROM start_at) = $1) ORDER BY start_at DESC LIMIT $2 OFFSET $3`, [tahun, per, (pg.page - 1) * per]);
  const years = await many(`SELECT DISTINCT extract(year FROM start_at)::int AS y FROM events WHERE published AND start_at < now() ORDER BY y DESC`);
  view(req, res, 'public/events', { upcoming: [], past: rows, subs: [], sub: '', key: 'arsip', archive: true, years, tahun, pg });
}));

router.get('/jadwal-dan-kegiatan/event/:slug', h(async (req, res, next) => {
  const e = await one('SELECT * FROM events WHERE slug = $1 AND published', [req.params.slug]);
  if (!e) return next();
  const i = req.lang === 'en' ? 1 : 0;
  const sec = sitemap[4];
  res.render('public/event-detail', { e, title: (i && e.title_en) || e.title_id, lead: e.subtype || '', crumbs: [{ label: i ? 'Home' : 'Beranda', href: '/' }, { label: sec.title[i], href: sec.path }, { label: (i && e.title_en) || e.title_id }] });
}));

// ------------------------------------------------------------------ PESERTA & KOMUNITAS
router.get('/peserta-dan-komunitas/direktori-peserta-aktif', h(async (req, res) => {
  const angkatan = intOr(req.query.angkatan);
  const fakultas = intOr(req.query.fakultas);
  const page = intOr(req.query.page, 1);
  const per = 24;
  const where = `u.role = 'peserta' AND u.active AND u.consent_public AND ($1::int IS NULL OR u.cohort_id = $1) AND ($2::int IS NULL OR u.faculty_id = $2)
                 AND EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = u.id AND e.status = 'aktif')`;
  const total = (await one(`SELECT count(*)::int AS n FROM users u WHERE ${where}`, [angkatan, fakultas])).n;
  const pg = pager(total, page, per);
  const people = await many(
    `SELECT u.id, u.name, u.anonymize, u.bio, f.name_id AS faculty_name, f.name_en AS faculty_name_en, c.name AS cohort_name,
            (SELECT string_agg(DISTINCT p.title_id, ', ') FROM enrollments e JOIN batches b ON b.id = e.batch_id JOIN programs p ON p.id = b.program_id WHERE e.user_id = u.id AND e.status = 'aktif') AS programs
       FROM users u LEFT JOIN faculties f ON f.id = u.faculty_id LEFT JOIN cohorts c ON c.id = u.cohort_id
      WHERE ${where} ORDER BY u.name LIMIT $3 OFFSET $4`, [angkatan, fakultas, per, (pg.page - 1) * per]);
  const [cohorts, faculties] = await Promise.all([many('SELECT id, name FROM cohorts ORDER BY year DESC NULLS LAST, name'), many('SELECT id, name_id, name_en FROM faculties ORDER BY id')]);
  view(req, res, 'public/directory', { people, cohorts, faculties, angkatan, fakultas, pg });
}));

router.get('/peserta-dan-komunitas/kohort-dan-angkatan', h(async (req, res) => {
  const cohorts = await many(`SELECT c.*, (SELECT count(*) FROM users u WHERE u.cohort_id = c.id AND u.role = 'peserta' AND u.active)::int AS total,
                                      (SELECT count(*) FROM achievements a WHERE a.cohort_id = c.id AND a.published AND a.consent_given)::int AS achievements
                                 FROM cohorts c ORDER BY c.year DESC NULLS LAST, c.name`);
  view(req, res, 'public/cohorts', { cohorts });
}));

router.get('/peserta-dan-komunitas/hall-of-fame-dan-capaian-skor', h(async (req, res) => {
  const tes = str(req.query.tes, 80);
  const rows = await many(
    `SELECT a.*, f.name_id AS faculty_name, f.name_en AS faculty_name_en, c.name AS cohort_name FROM achievements a
       LEFT JOIN faculties f ON f.id = a.faculty_id LEFT JOIN cohorts c ON c.id = a.cohort_id
      WHERE a.published AND a.consent_given AND ($1 = '' OR a.test_name = $1)
      ORDER BY a.score_num DESC NULLS LAST, a.achieved_at DESC NULLS LAST`, [tes]);
  const tests = await many('SELECT DISTINCT test_name FROM achievements WHERE published AND consent_given ORDER BY 1');
  view(req, res, 'public/hof', { rows, tests, tes });
}));

const FORUM = '/peserta-dan-komunitas/forum-peer-learning-dan-language-buddy';
const authorName = (r) => (r.anonymize ? util.anonymize(r.author) : r.author);

router.get(FORUM, h(async (req, res) => {
  const kat = ['peer-learning', 'language-buddy'].includes(req.query.kat) ? req.query.kat : '';
  const bahasa = str(req.query.bahasa, 60);
  const threads = await many(
    `SELECT t.*, u.name AS author, u.anonymize, (SELECT count(*) FROM forum_replies r WHERE r.thread_id = t.id AND NOT r.hidden)::int AS replies,
            (SELECT max(created_at) FROM forum_replies r WHERE r.thread_id = t.id AND NOT r.hidden) AS last_reply
       FROM forum_threads t JOIN users u ON u.id = t.user_id
      WHERE NOT t.hidden AND ($1 = '' OR t.category = $1) AND ($2 = '' OR t.language = $2)
      ORDER BY t.pinned DESC, COALESCE((SELECT max(created_at) FROM forum_replies r WHERE r.thread_id = t.id AND NOT r.hidden), t.created_at) DESC LIMIT 60`, [kat, bahasa]);
  threads.forEach((t) => { t.author_label = authorName(t); });
  const langs = await many(`SELECT DISTINCT language FROM forum_threads WHERE language IS NOT NULL AND NOT hidden ORDER BY 1`);
  view(req, res, 'public/forum', { threads, kat, bahasa, langs, forumPath: FORUM });
}));

router.post(FORUM, formLimiter, h(async (req, res) => {
  if (!req.user) { req.flash('warn', 'Masuk dahulu untuk membuat topik.'); return res.redirect('/masuk?next=' + encodeURIComponent(FORUM)); }
  const b = req.body;
  const title = str(b.title, 140); const body = str(b.body, 4000);
  const category = b.category === 'language-buddy' ? 'language-buddy' : 'peer-learning';
  if (title.length < 5 || body.length < 10) { req.flash('error', 'Judul (min. 5 karakter) dan isi (min. 10 karakter) wajib diisi.'); return res.redirect(FORUM); }
  const r = await one('INSERT INTO forum_threads (user_id, category, language, title, body) VALUES ($1,$2,$3,$4,$5) RETURNING id', [req.user.id, category, str(b.language, 60) || null, title, body]);
  res.redirect(`${FORUM}/${r.id}`);
}));

router.get(FORUM + '/:id', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const t = await one('SELECT t.*, u.name AS author, u.anonymize FROM forum_threads t JOIN users u ON u.id = t.user_id WHERE t.id = $1 AND NOT t.hidden', [id]);
  if (!t) return next();
  const replies = await many('SELECT r.*, u.name AS author, u.anonymize, u.role FROM forum_replies r JOIN users u ON u.id = r.user_id WHERE r.thread_id = $1 AND NOT r.hidden ORDER BY r.created_at', [id]);
  t.author_label = authorName(t);
  replies.forEach((r) => { r.author_label = authorName(r); });
  const i = req.lang === 'en' ? 1 : 0;
  const sec = sitemap[5];
  res.render('public/thread', { thread: t, replies, forumPath: FORUM, title: t.title, lead: t.category === 'language-buddy' ? 'Language Buddy' : 'Peer Learning', crumbs: [{ label: i ? 'Home' : 'Beranda', href: '/' }, { label: sec.title[i], href: sec.path }, { label: sec.children[3].title[i], href: FORUM }, { label: t.title }] });
}));

router.post(FORUM + '/:id/balas', formLimiter, h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  if (!req.user) { req.flash('warn', 'Masuk dahulu untuk membalas.'); return res.redirect('/masuk?next=' + encodeURIComponent(`${FORUM}/${id}`)); }
  const t = await one('SELECT id FROM forum_threads WHERE id = $1 AND NOT hidden', [id]);
  if (!t) return next();
  const body = str(req.body.body, 3000);
  if (body.length < 2) { req.flash('error', 'Balasan terlalu pendek.'); return res.redirect(`${FORUM}/${id}`); }
  await query('INSERT INTO forum_replies (thread_id, user_id, body) VALUES ($1,$2,$3)', [id, req.user.id, body]);
  res.redirect(`${FORUM}/${id}#balasan`);
}));

// ------------------------------------------------------------------ TESTIMONI & DAMPAK
router.get('/testimoni-dan-dampak/cerita-peserta-dan-alumni', h(async (req, res) => {
  const program = intOr(req.query.program); const negara = str(req.query.negara, 60); const fakultas = intOr(req.query.fakultas);
  const stories = await many(
    `SELECT t.*, p.title_id AS program_title, p.title_en AS program_title_en, f.name_id AS faculty_name, f.name_en AS faculty_name_en FROM testimonials t
       LEFT JOIN programs p ON p.id = t.program_id LEFT JOIN faculties f ON f.id = t.faculty_id
      WHERE t.published AND t.consent_given AND t.kind = 'cerita' AND ($1::int IS NULL OR t.program_id = $1) AND ($2 = '' OR t.destination_country = $2) AND ($3::int IS NULL OR t.faculty_id = $3)
      ORDER BY t.sort, t.id DESC`, [program, negara, fakultas]);
  const [programs, countries, faculties] = await Promise.all([
    many(`SELECT DISTINCT p.id, p.title_id, p.title_en FROM programs p JOIN testimonials t ON t.program_id = p.id WHERE t.kind = 'cerita' AND t.published ORDER BY p.title_id`),
    many(`SELECT DISTINCT destination_country AS c FROM testimonials WHERE kind = 'cerita' AND published AND destination_country IS NOT NULL ORDER BY 1`),
    many(`SELECT DISTINCT f.id, f.name_id, f.name_en FROM faculties f JOIN testimonials t ON t.faculty_id = f.id WHERE t.kind = 'cerita' AND t.published ORDER BY f.name_id`),
  ]);
  view(req, res, 'public/testimonials', { stories, programs, countries, faculties, program, negara, fakultas, kind: 'cerita' });
}));

router.get('/testimoni-dan-dampak/video-testimoni', h(async (req, res) => {
  const rows = await many(`SELECT * FROM testimonials WHERE published AND consent_given AND kind = 'video' ORDER BY sort, id DESC`);
  view(req, res, 'public/videos', { rows: rows.filter((r) => util.youtubeId(r.video_url)) });
}));

router.get('/testimoni-dan-dampak/ulasan-mitra-dan-penguji', h(async (req, res) => {
  const stories = await many(`SELECT * FROM testimonials WHERE published AND consent_given AND kind = 'mitra' ORDER BY sort, id DESC`);
  view(req, res, 'public/testimonials', { stories, programs: [], countries: [], faculties: [], program: null, negara: '', fakultas: null, kind: 'mitra' });
}));

router.get('/testimoni-dan-dampak/laporan-dampak-tahunan', h(async (req, res) => {
  const reports = await many('SELECT * FROM impact_reports WHERE published ORDER BY year DESC');
  const live = await one(`SELECT (SELECT count(DISTINCT user_id) FROM enrollments)::int AS participants,
                                 (SELECT count(*) FROM exam_registrations WHERE status IN ('confirmed','attended'))::int AS exam_takers,
                                 (SELECT count(*) FROM certificates WHERE status = 'valid')::int AS certificates,
                                 (SELECT count(*) FROM internships WHERE status IN ('berjalan','selesai'))::int AS interns,
                                 (SELECT count(DISTINCT destination_country) FROM internships WHERE status IN ('berjalan','selesai'))::int AS countries`);
  view(req, res, 'public/reports', { reports, live });
}));

// ------------------------------------------------------------------ SUMBER BELAJAR
router.get('/sumber-belajar/bank-soal-dan-latihan-mandiri', h(async (req, res) => {
  const bahasa = str(req.query.bahasa, 60); const skill = str(req.query.skill, 40); const level = str(req.query.level, 10);
  if (!bahasa) return view(req, res, 'public/quiz-start', { mode: 'latihan', languages: await languageCards(['latihan', 'keduanya']), action: req.path });
  const questions = await many(`SELECT id, language, skill, level, question, opt_a, opt_b, opt_c, opt_d FROM questions
                                 WHERE published AND language = $1 AND use_for IN ('latihan','keduanya') AND ($2 = '' OR skill = $2) AND ($3 = '' OR level = $3) ORDER BY random() LIMIT 10`, [bahasa, skill, level]);
  const filters = await many(`SELECT DISTINCT skill, level FROM questions WHERE published AND language = $1 AND use_for IN ('latihan','keduanya')`, [bahasa]);
  view(req, res, 'public/quiz', { mode: 'latihan', bahasa, questions, result: null, action: req.path, skill, level, skills: [...new Set(filters.map((x) => x.skill))].sort(), levels: [...new Set(filters.map((x) => x.level))].sort() });
}));

router.post('/sumber-belajar/bank-soal-dan-latihan-mandiri', formLimiter, h(async (req, res) => {
  const b = req.body;
  const bahasa = str(b.bahasa, 60);
  const ids = String(b.qids || '').split(',').map((x) => parseInt(x, 10)).filter(Number.isFinite).slice(0, 50);
  const qs = ids.length ? await many(`SELECT * FROM questions WHERE id = ANY($1) AND language = $2 AND published AND use_for IN ('latihan','keduanya') ORDER BY array_position($1::int[], id)`, [ids, bahasa]) : [];
  if (!qs.length) return res.redirect(req.path);
  const answers = {}; let correct = 0;
  qs.forEach((q) => { answers[q.id] = b['q_' + q.id] || ''; if (answers[q.id] === q.answer) correct++; });
  const percent = Math.round((correct / qs.length) * 1000) / 10;
  view(req, res, 'public/quiz', { mode: 'latihan', bahasa, questions: qs, result: { correct, total: qs.length, percent, answers }, action: req.path, skill: '', level: '', skills: [], levels: [] });
}));

router.get('/sumber-belajar/glosarium-akademik-dan-industri', h(async (req, res) => {
  const q = str(req.query.q, 60); const domain = ['akademik', 'industri'].includes(req.query.domain) ? req.query.domain : '';
  const huruf = /^[A-Za-z]$/.test(req.query.huruf || '') ? req.query.huruf.toUpperCase() : '';
  const page = intOr(req.query.page, 1); const per = 40;
  const termCol = req.lang === 'en' ? 'term_en' : 'term_id';
  const where = `published AND ($1 = '' OR term_id ILIKE $2 OR term_en ILIKE $2 OR definition_id ILIKE $2) AND ($3 = '' OR domain = $3) AND ($4 = '' OR upper(left(${termCol}, 1)) = $4)`;
  const params = [q, like(q), domain, huruf];
  const total = (await one(`SELECT count(*)::int AS n FROM glossary WHERE ${where}`, params)).n;
  const pg = pager(total, page, per);
  const rows = await many(`SELECT * FROM glossary WHERE ${where} ORDER BY lower(${termCol}) LIMIT ${per} OFFSET ${(pg.page - 1) * per}`, params);
  view(req, res, 'public/glossary', { rows, q, domain, huruf, pg });
}));

function resourceList(kinds, key) {
  return h(async (req, res) => {
    const bahasa = str(req.query.bahasa, 60); const jenis = kinds.includes(req.query.jenis) ? req.query.jenis : '';
    const rows = await many(`SELECT * FROM resources WHERE published AND kind = ANY($1) AND ($2 = '' OR language = $2) AND ($3 = '' OR kind = $3) ORDER BY sort, id DESC`, [kinds, bahasa, jenis]);
    const langs = await many(`SELECT DISTINCT language FROM resources WHERE published AND kind = ANY($1) AND language IS NOT NULL ORDER BY 1`, [kinds]);
    view(req, res, 'public/resources', { rows, langs, bahasa, jenis, key, kinds });
  });
}
router.get('/sumber-belajar/rekaman-kelas-dan-modul-pdf', resourceList(['rekaman', 'modul'], 'berkas'));
router.get('/sumber-belajar/rekomendasi-alat-dan-aplikasi', resourceList(['alat'], 'alat'));

// ------------------------------------------------------------------ LAYANAN & BANTUAN
router.get('/layanan-dan-bantuan/faq', h(async (req, res) => {
  const q = str(req.query.q, 80);
  const faqs = await many(`SELECT * FROM faqs WHERE published AND ($1 = '' OR q_id ILIKE $2 OR q_en ILIKE $2 OR a_id ILIKE $2 OR a_en ILIKE $2) ORDER BY category, sort, id`, [q, like(q)]);
  const groups = {};
  faqs.forEach((f) => { (groups[f.category] = groups[f.category] || []).push(f); });
  view(req, res, 'public/faq', { groups, q, count: faqs.length });
}));

router.get('/layanan-dan-bantuan/pengajuan-surat-keterangan-dan-legalisir', lookupLimiter, h(async (req, res) => {
  const tiket = str(req.query.tiket, 20).toUpperCase();
  const found = tiket ? await one('SELECT ticket_code, kind, status, admin_note, copies, created_at, updated_at FROM letter_requests WHERE ticket_code = $1', [tiket]) : null;
  view(req, res, 'public/letter', { form: {}, errors: [], tiket, found });
}));

router.post('/layanan-dan-bantuan/pengajuan-surat-keterangan-dan-legalisir', formLimiter, h(async (req, res) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const form = { name: str(b.name, 120), nim: str(b.nim, 30), email: str(b.email, 254).toLowerCase(), phone: str(b.phone, 30), kind: b.kind === 'legalisir' ? 'legalisir' : 'surat_keterangan', certificate_code: str(b.certificate_code, 40).toUpperCase(), purpose: str(b.purpose, 300), copies: Math.min(10, Math.max(1, intOr(b.copies, 1))) };
  const errors = [];
  if (form.name.length < 3) errors.push('Nama lengkap wajib diisi.');
  if (!isEmail(form.email)) errors.push('Email tidak valid.');
  if (form.purpose.length < 5) errors.push('Tujuan pengajuan wajib diisi.');
  if (form.certificate_code) {
    const ok = await one('SELECT 1 FROM certificates WHERE upper(code) = $1', [form.certificate_code]);
    if (!ok) errors.push('Kode sertifikat tidak ditemukan. Kosongkan bila belum memiliki sertifikat UPB.');
  }
  if (errors.length) return view(req, res.status(422), 'public/letter', { form, errors, tiket: '', found: null });
  let code;
  for (let k = 0; k < 5; k++) {
    code = util.randomCode(7, 'SRT');
    try {
      await query(`INSERT INTO letter_requests (ticket_code, user_id, name, nim, email, phone, kind, certificate_code, purpose, copies) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [code, req.user ? req.user.id : null, form.name, form.nim || null, form.email, form.phone || null, form.kind, form.certificate_code || null, form.purpose, form.copies]);
      break;
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  req.flash('success', `Pengajuan diterima. Simpan kode tiket Anda: ${code}`);
  res.redirect(`${req.path}?tiket=${code}`);
}));

router.get('/layanan-dan-bantuan/layanan-aksesibilitas-disabilitas', h(async (req, res) => {
  const page = await one('SELECT * FROM pages WHERE slug = $1 AND published', ['layanan-dan-bantuan/layanan-aksesibilitas-disabilitas']);
  view(req, res, 'public/accessibility', { page, form: {}, errors: [] });
}));

router.post('/layanan-dan-bantuan/layanan-aksesibilitas-disabilitas', formLimiter, h(async (req, res) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const form = { name: str(b.name, 120), email: str(b.email, 254).toLowerCase(), phone: str(b.phone, 30), need_type: str(b.need_type, 80), related_service: str(b.related_service, 120), details: str(b.details, 2000) };
  const errors = [];
  if (form.name.length < 3) errors.push('Nama wajib diisi.');
  if (!isEmail(form.email)) errors.push('Email tidak valid.');
  if (!form.need_type) errors.push('Pilih jenis kebutuhan.');
  if (!b.agree) errors.push('Mohon setujui pemrosesan data pribadi untuk keperluan layanan ini.');
  if (errors.length) {
    const page = await one('SELECT * FROM pages WHERE slug = $1 AND published', ['layanan-dan-bantuan/layanan-aksesibilitas-disabilitas']);
    return view(req, res.status(422), 'public/accessibility', { page, form, errors });
  }
  let code;
  for (let k = 0; k < 5; k++) {
    code = util.randomCode(7, 'AKS');
    try {
      await query(`INSERT INTO accessibility_requests (ticket_code, name, email, phone, need_type, related_service, details) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [code, form.name, form.email, form.phone || null, form.need_type, form.related_service || null, form.details || null]);
      break;
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  req.flash('success', `Permintaan akomodasi diterima. Kode tiket: ${code}. Tim kami akan menghubungi Anda melalui email.`);
  res.redirect(req.path);
}));

router.get('/layanan-dan-bantuan/kontak-dan-tiket-bantuan', lookupLimiter, h(async (req, res) => {
  const tiket = str(req.query.tiket, 20).toUpperCase();
  const found = tiket ? await one('SELECT ticket_code, category, subject, status, reply, created_at, updated_at FROM tickets WHERE ticket_code = $1', [tiket]) : null;
  view(req, res, 'public/contact', { form: {}, errors: [], tiket, found });
}));

router.post('/layanan-dan-bantuan/kontak-dan-tiket-bantuan', formLimiter, h(async (req, res) => {
  const b = req.body;
  if (b.website) return res.redirect('/');
  const form = { name: str(b.name, 120), email: str(b.email, 254).toLowerCase(), category: str(b.category, 60) || 'Umum', subject: str(b.subject, 160), message: str(b.message, 4000) };
  const errors = [];
  if (form.name.length < 3) errors.push('Nama wajib diisi.');
  if (!isEmail(form.email)) errors.push('Email tidak valid.');
  if (form.subject.length < 5) errors.push('Subjek minimal 5 karakter.');
  if (form.message.length < 10) errors.push('Pesan minimal 10 karakter.');
  if (errors.length) return view(req, res.status(422), 'public/contact', { form, errors, tiket: '', found: null });
  let code;
  for (let k = 0; k < 5; k++) {
    code = util.randomCode(7, 'TKT');
    try {
      await query(`INSERT INTO tickets (ticket_code, name, email, category, subject, message) VALUES ($1,$2,$3,$4,$5,$6)`, [code, form.name, form.email, form.category, form.subject, form.message]);
      break;
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  req.flash('success', `Tiket dibuat. Simpan kode Anda untuk melacak status: ${code}`);
  res.redirect(`${req.path}?tiket=${code}`);
}));

// ------------------------------------------------------------------ halaman CMS generik (profil, panduan, dll.)
const pageExtras = {
  'profil/struktur-organisasi-dan-tim-pengajar': async () => ({ staff: await many(`SELECT * FROM staff WHERE published ORDER BY CASE kind WHEN 'pimpinan' THEN 0 WHEN 'staf' THEN 1 ELSE 2 END, sort, name`) }),
  'profil/fasilitas-dan-laboratorium-bahasa': async () => ({ facilities: await many('SELECT * FROM facilities WHERE published ORDER BY sort, id') }),
  'sertifikasi/panduan-pendaftaran-dan-persyaratan': async () => ({ tests: await many('SELECT name, slug, requirements_id, requirements_en, fee, validity_months FROM tests WHERE published ORDER BY category, sort') }),
  'pelatihan/biaya-beasiswa-dan-skema-subsidi': async () => ({
    programs: await many('SELECT slug, title_id, title_en, fee, hours, scholarship_id, scholarship_en FROM programs WHERE published ORDER BY category, sort'),
    tests: await many('SELECT slug, name, fee FROM tests WHERE published ORDER BY category, sort'),
  }),
  'magang-luar-negeri/alur-persiapan-bahasa': async () => ({ programs: await many(`${PROGRAM_SQL} WHERE p.published AND p.internship_track ORDER BY p.sort`) }),
  'magang-luar-negeri/bootcamp-bahasa-dan-komunikasi-kerja': async () => ({ programs: await many(`${PROGRAM_SQL} WHERE p.published AND p.internship_track ORDER BY p.sort`) }),
  'magang-luar-negeri/simulasi-wawancara-dan-etika-lintas-budaya': async () => ({ events: await many(`SELECT * FROM events WHERE published AND start_at >= now() AND type IN ('workshop','pelatihan') ORDER BY start_at LIMIT 4`) }),
  'magang-luar-negeri/dokumen-dan-terminologi-bidang': async () => ({ glossary: await many(`SELECT * FROM glossary WHERE published AND domain = 'industri' ORDER BY lower(term_id) LIMIT 12`) }),
};

const pageHandler = h(async (req, res) => {
  const slug = req.path.replace(/^\//, '');
  const page = await one('SELECT * FROM pages WHERE slug = $1 AND published', [slug]);
  const extras = pageExtras[slug] ? await pageExtras[slug](req) : {};
  const hit = leaves.find((l) => l.path === req.path);
  const L = req.lang === 'en';
  view(req, res, 'public/page', {
    page, extras, slug, title: page ? ((L && page.title_en) || page.title_id) : undefined,
    lead: page ? ((L && page.summary_en) || page.summary_id || (hit && hit.desc[L ? 1 : 0])) : undefined,
  });
});
leaves.forEach((l) => router.get(l.path, pageHandler));

// ------------------------------------------------------------------ halaman hub tiap bagian
sitemap.forEach((sec) => {
  router.get(sec.path, (req, res) => {
    const L = req.lang === 'en';
    res.render('public/hub', { sec, title: sec.title[L ? 1 : 0], lead: sec.desc[L ? 1 : 0], crumbs: [{ label: L ? 'Home' : 'Beranda', href: '/' }, { label: sec.title[L ? 1 : 0] }] });
  });
});

module.exports = router;
