const express = require('express');
const { many, one, query, tx } = require('../db');
const util = require('../util');
const { createCrud } = require('../admin/crud');
const { resources, menu } = require('../admin/resources');
const { h, str, intOr, like } = require('./helpers');

const router = express.Router();
const BASE = '/dashboard-admin-upb';
router.use((req, res, next) => { res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'admin'; res.locals.adminMenu = menu; res.locals.adminBase = BASE; next(); });

const audit = (req, action, entity, id, detail) => query('INSERT INTO audit_log (user_id, action, entity, entity_id, detail) VALUES ($1,$2,$3,$4,$5)', [req.user.id, action, entity, id ? String(id) : null, detail || null]);

// ------------------------------------------------------------------ ringkasan
router.get('/', h(async (req, res) => {
  const kpi = await one(`SELECT
      (SELECT count(DISTINCT user_id) FROM enrollments WHERE status = 'aktif')::int AS active_participants,
      (SELECT count(*) FROM batches WHERE status IN ('open','running'))::int AS batches,
      (SELECT count(*) FROM exam_sessions WHERE exam_date >= CURRENT_DATE AND status = 'open')::int AS sessions,
      (SELECT count(*) FROM exam_registrations WHERE status = 'pending')::int AS pending_regs,
      (SELECT count(*) FROM certificates WHERE status = 'valid')::int AS certs,
      (SELECT count(*) FROM tickets WHERE status = 'baru')::int AS new_tickets,
      (SELECT count(*) FROM letter_requests WHERE status IN ('diajukan','diproses'))::int AS open_letters,
      (SELECT count(*) FROM accessibility_requests WHERE status = 'baru')::int AS new_access,
      (SELECT count(*) FROM internships WHERE status IN ('persiapan','seleksi','diterima','berjalan'))::int AS interns`);
  const monthly = await many(`SELECT to_char(m, 'Mon YY') AS label, (SELECT count(*) FROM exam_registrations r WHERE date_trunc('month', r.created_at) = m AND r.status <> 'cancelled')::int AS n
                                FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`);
  const perProgram = await many(`SELECT p.title_id AS label, count(e.id)::int AS n FROM programs p JOIN batches b ON b.program_id = p.id JOIN enrollments e ON e.batch_id = b.id AND e.status <> 'mundur'
                                  GROUP BY p.id ORDER BY n DESC LIMIT 6`);
  const [regs, tickets, letters, lowQuota] = await Promise.all([
    many(`SELECT r.id, r.name, r.status, r.created_at, t.name AS test_name FROM exam_registrations r JOIN exam_sessions s ON s.id = r.session_id JOIN tests t ON t.id = s.test_id ORDER BY r.created_at DESC LIMIT 6`),
    many(`SELECT id, ticket_code, subject, name, created_at FROM tickets WHERE status = 'baru' ORDER BY created_at DESC LIMIT 5`),
    many(`SELECT id, ticket_code, name, kind, created_at FROM letter_requests WHERE status = 'diajukan' ORDER BY created_at DESC LIMIT 5`),
    many(`SELECT s.id, t.name, s.exam_date, s.quota, (SELECT count(*) FROM exam_registrations r WHERE r.session_id = s.id AND r.status <> 'cancelled')::int AS registered
            FROM exam_sessions s JOIN tests t ON t.id = s.test_id WHERE s.exam_date >= CURRENT_DATE AND s.status = 'open' ORDER BY s.exam_date LIMIT 5`),
  ]);
  res.render('dashboard/admin', { title: 'Dashboard Admin UPB', kpi, monthly, perProgram, regs, tickets, letters, lowQuota });
}));

// ------------------------------------------------------------------ manajemen batch
router.get('/batch', (req, res) => res.redirect(BASE + '/konten/batches'));

router.get('/batch/:id', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const batch = await one(`SELECT b.*, p.title_id AS program_title, p.id AS pid, u.name AS instructor_name FROM batches b JOIN programs p ON p.id = b.program_id LEFT JOIN users u ON u.id = b.instructor_id WHERE b.id = $1`, [id]);
  if (!batch) return next();
  const roster = await many(
    `SELECT e.id, e.status, e.created_at, u.id AS user_id, u.name, u.email, u.nim,
            (SELECT count(*) FROM attendance a WHERE a.enrollment_id = e.id)::int AS sessions,
            (SELECT count(*) FROM attendance a WHERE a.enrollment_id = e.id AND a.status = 'hadir')::int AS present,
            (SELECT count(*) FROM module_progress mp WHERE mp.enrollment_id = e.id)::int AS done_modules
       FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.batch_id = $1 ORDER BY (e.status = 'mundur'), u.name`, [id]);
  const totalModules = (await one('SELECT count(*)::int AS n FROM modules WHERE program_id = $1', [batch.pid])).n;
  res.render('dashboard/admin-batch', { title: 'Kelola Batch', batch, roster, totalModules });
}));

router.post('/batch/:id/peserta', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const email = str(req.body.email, 254).toLowerCase();
  const out = await tx(async (c) => {
    const b = (await c.query('SELECT * FROM batches WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!b) return { notfound: true };
    const u = (await c.query(`SELECT id FROM users WHERE lower(email) = $1 AND role = 'peserta' AND active`, [email])).rows[0];
    if (!u) return { err: 'Email tidak ditemukan sebagai akun peserta aktif.' };
    const n = (await c.query(`SELECT count(*)::int AS n FROM enrollments WHERE batch_id = $1 AND status <> 'mundur'`, [id])).rows[0].n;
    const ex = (await c.query('SELECT id, status FROM enrollments WHERE batch_id = $1 AND user_id = $2', [id, u.id])).rows[0];
    if (ex && ex.status !== 'mundur') return { err: 'Peserta sudah terdaftar di batch ini.' };
    if (n >= b.quota) return { err: 'Kuota batch penuh. Naikkan kuota pada data batch bila perlu.' };
    if (ex) await c.query(`UPDATE enrollments SET status = 'aktif' WHERE id = $1`, [ex.id]);
    else await c.query('INSERT INTO enrollments (batch_id, user_id) VALUES ($1,$2)', [id, u.id]);
    return { ok: true };
  });
  if (out.notfound) return next();
  if (out.err) req.flash('error', out.err); else { req.flash('success', 'Peserta ditambahkan.'); await audit(req, 'enroll', 'batches', id, email); }
  res.redirect(`${BASE}/batch/${id}`);
}));

router.post('/batch/:id/peserta/:eid/status', h(async (req, res) => {
  const st = ['aktif', 'lulus', 'mundur'].includes(req.body.status) ? req.body.status : null;
  if (st) { await query('UPDATE enrollments SET status = $1 WHERE id = $2 AND batch_id = $3', [st, intOr(req.params.eid, 0), intOr(req.params.id, 0)]); await audit(req, 'enroll-status', 'enrollments', req.params.eid, st); req.flash('success', 'Status peserta diperbarui.'); }
  res.redirect(`${BASE}/batch/${req.params.id}`);
}));

// ------------------------------------------------------------------ validasi & penerbitan sertifikat
router.get('/sertifikat', h(async (req, res) => {
  const qq = str(req.query.q, 60); const status = ['valid', 'revoked'].includes(req.query.status) ? req.query.status : '';
  const rows = await many(`SELECT * FROM certificates WHERE ($1 = '' OR code ILIKE $2 OR holder_name ILIKE $2 OR nim ILIKE $2 OR test_name ILIKE $2) AND ($3 = '' OR status = $3) ORDER BY created_at DESC LIMIT 100`, [qq, like(qq), status]);
  const pending = await many(`SELECT r.id, r.name, r.reg_code, r.status, t.name AS test_name, s.exam_date FROM exam_registrations r JOIN exam_sessions s ON s.id = r.session_id JOIN tests t ON t.id = s.test_id
                               WHERE r.status IN ('attended','confirmed') AND NOT EXISTS (SELECT 1 FROM certificates c WHERE c.registration_id = r.id) AND s.exam_date <= CURRENT_DATE ORDER BY s.exam_date DESC LIMIT 15`);
  res.render('dashboard/admin-certs', { title: 'Validasi Sertifikat', rows, pending, q: qq, status });
}));

router.post('/sertifikat/:id/status', h(async (req, res, next) => {
  const c = await one('SELECT id, code, status FROM certificates WHERE id = $1', [intOr(req.params.id, 0)]);
  if (!c) return next();
  const to = c.status === 'valid' ? 'revoked' : 'valid';
  await query('UPDATE certificates SET status = $1, notes = COALESCE(notes, $3) WHERE id = $2', [to, c.id, str(req.body.alasan, 200) || null]);
  await audit(req, to === 'revoked' ? 'cert-revoke' : 'cert-restore', 'certificates', c.id, c.code);
  req.flash('success', `Sertifikat ${c.code} ${to === 'revoked' ? 'dicabut' : 'dipulihkan'}.`);
  res.redirect(`${BASE}/sertifikat`);
}));

router.get('/sertifikat/terbitkan', h(async (req, res) => {
  const reg = intOr(req.query.reg) ? await one(`SELECT r.*, s.test_id, s.exam_date, t.name AS test_name, t.validity_months FROM exam_registrations r JOIN exam_sessions s ON s.id = r.session_id JOIN tests t ON t.id = s.test_id WHERE r.id = $1`, [intOr(req.query.reg)]) : null;
  const tests = await many('SELECT id, name, validity_months FROM tests ORDER BY name');
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: util.TZ });
  let validUntil = '';
  if (reg && reg.validity_months) { const d = new Date(today + 'T12:00:00+07:00'); d.setMonth(d.getMonth() + reg.validity_months); validUntil = d.toLocaleDateString('sv-SE', { timeZone: util.TZ }); }
  res.render('dashboard/admin-cert-issue', { title: 'Terbitkan Sertifikat', reg, tests, today, validUntil, errors: [], form: reg ? { holder_name: reg.name, nim: reg.nim, test_id: reg.test_id, registration_id: reg.id } : {} });
}));

router.post('/sertifikat/terbitkan', h(async (req, res) => {
  const b = req.body;
  const holder = str(b.holder_name, 120); const testId = intOr(b.test_id); const regId = intOr(b.registration_id);
  const test = testId ? await one('SELECT id, name FROM tests WHERE id = $1', [testId]) : null;
  const errors = [];
  if (holder.length < 3) errors.push('Nama pemegang wajib diisi.');
  if (!test) errors.push('Pilih tes.');
  if (!str(b.score, 40)) errors.push('Skor/hasil wajib diisi.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.issued_date || '')) errors.push('Tanggal terbit tidak valid.');
  if (errors.length) {
    const tests = await many('SELECT id, name, validity_months FROM tests ORDER BY name');
    return res.status(422).render('dashboard/admin-cert-issue', { title: 'Terbitkan Sertifikat', reg: null, tests, today: b.issued_date, validUntil: b.valid_until, errors, form: b });
  }
  const reg = regId ? await one('SELECT id, user_id FROM exam_registrations WHERE id = $1', [regId]) : null;
  let code;
  for (let k = 0; k < 5; k++) {
    code = util.randomCode(10, 'UPB');
    try {
      await query(`INSERT INTO certificates (code, holder_name, nim, test_id, test_name, score, level_label, issued_date, valid_until, registration_id, user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [code, holder, str(b.nim, 40) || null, test.id, test.name, str(b.score, 40), str(b.level_label, 60) || null, b.issued_date, /^\d{4}-\d{2}-\d{2}$/.test(b.valid_until || '') ? b.valid_until : null, reg ? reg.id : null, reg ? reg.user_id : null]);
      break;
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  if (reg) await query(`UPDATE exam_registrations SET status = 'attended' WHERE id = $1 AND status <> 'cancelled'`, [reg.id]);
  await audit(req, 'cert-issue', 'certificates', null, code);
  req.flash('success', `Sertifikat diterbitkan. Kode verifikasi: ${code}`);
  res.redirect(`${BASE}/sertifikat`);
}));

// ------------------------------------------------------------------ ekspor laporan CSV
const EXPORTS = {
  'pendaftar-ujian': { label: 'Pendaftar ujian sertifikasi', sql: `SELECT r.reg_code AS kode, r.name AS nama, r.email, r.phone AS telepon, r.nim, f.name_id AS fakultas, r.institution AS institusi, t.name AS tes, s.exam_date AS tanggal_ujian, r.status, r.created_at AS terdaftar FROM exam_registrations r JOIN exam_sessions s ON s.id = r.session_id JOIN tests t ON t.id = s.test_id LEFT JOIN faculties f ON f.id = r.faculty_id ORDER BY s.exam_date DESC, r.name` },
  'peserta-pelatihan': { label: 'Peserta pelatihan per batch', sql: `SELECT p.title_id AS program, b.name AS batch, u.name AS nama, u.email, u.nim, f.name_id AS fakultas, e.status, e.created_at AS terdaftar FROM enrollments e JOIN batches b ON b.id = e.batch_id JOIN programs p ON p.id = b.program_id JOIN users u ON u.id = e.user_id LEFT JOIN faculties f ON f.id = u.faculty_id ORDER BY p.title_id, b.name, u.name` },
  'kehadiran': { label: 'Rekap kehadiran', sql: `SELECT b.name AS batch, u.name AS nama, u.nim, count(*) AS pertemuan, count(*) FILTER (WHERE a.status = 'hadir') AS hadir, count(*) FILTER (WHERE a.status = 'izin') AS izin, count(*) FILTER (WHERE a.status = 'sakit') AS sakit, count(*) FILTER (WHERE a.status = 'alpa') AS alpa, round(100.0 * count(*) FILTER (WHERE a.status = 'hadir') / NULLIF(count(*), 0), 1) AS persen_hadir FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id JOIN users u ON u.id = e.user_id JOIN batches b ON b.id = a.batch_id GROUP BY b.name, u.name, u.nim ORDER BY b.name, u.name` },
  'skor': { label: 'Riwayat skor peserta', sql: `SELECT u.name AS nama, u.nim, f.name_id AS fakultas, s.kind AS jenis, s.label AS keterangan, s.score AS skor, s.max_score AS maks, s.taken_at AS tanggal FROM scores s JOIN users u ON u.id = s.user_id LEFT JOIN faculties f ON f.id = u.faculty_id ORDER BY s.taken_at DESC` },
  'sertifikat': { label: 'Daftar sertifikat', sql: `SELECT code AS kode, holder_name AS pemegang, nim, test_name AS tes, score AS skor, level_label AS level, issued_date AS terbit, valid_until AS berlaku_sampai, status FROM certificates ORDER BY created_at DESC` },
  'magang': { label: 'Rekap magang luar negeri', sql: `SELECT u.name AS nama, u.nim, f.name_id AS fakultas, i.destination_country AS negara, i.host_org AS instansi, i.field AS bidang, i.status, i.start_date AS mulai, i.end_date AS selesai, i.target_test AS tes_target, i.target_score AS skor_target FROM internships i JOIN users u ON u.id = i.user_id LEFT JOIN faculties f ON f.id = u.faculty_id ORDER BY i.updated_at DESC` },
  'tiket': { label: 'Tiket bantuan', sql: `SELECT ticket_code AS kode, name AS nama, email, category AS kategori, subject AS subjek, status, created_at AS masuk, updated_at AS diperbarui FROM tickets ORDER BY created_at DESC` },
  'surat': { label: 'Pengajuan surat & legalisir', sql: `SELECT ticket_code AS kode, name AS nama, nim, email, kind AS jenis, certificate_code AS kode_sertifikat, copies AS rangkap, status, created_at AS masuk FROM letter_requests ORDER BY created_at DESC` },
  'pengguna': { label: 'Pengguna (tanpa kata sandi)', sql: `SELECT u.name AS nama, u.email, u.role AS peran, u.nim, f.name_id AS fakultas, u.org_name AS mitra, u.active AS aktif, u.last_login AS login_terakhir, u.created_at AS dibuat FROM users u LEFT JOIN faculties f ON f.id = u.faculty_id ORDER BY u.created_at DESC` },
};

router.get('/ekspor', (req, res) => res.render('dashboard/admin-export', { title: 'Ekspor Laporan', exports: EXPORTS }));
router.get('/ekspor/:name.csv', h(async (req, res, next) => {
  const ex = EXPORTS[req.params.name];
  if (!ex) return next();
  const rows = await many(ex.sql);
  await audit(req, 'export', 'report', null, req.params.name);
  res.type('text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="${req.params.name}-${new Date().toISOString().slice(0, 10)}.csv"`).send(util.toCsv(rows, rows[0] ? Object.keys(rows[0]) : ['kosong']));
}));

// ------------------------------------------------------------------ audit log
router.get('/audit', h(async (req, res) => {
  const rows = await many(`SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC LIMIT 200`);
  res.render('dashboard/admin-audit', { title: 'Jejak Audit', rows });
}));

// ------------------------------------------------------------------ CMS konten (CRUD generik)
router.use('/konten', createCrud({ resources, base: BASE + '/konten', nav: 'admin', canExport: true }));

module.exports = router;
