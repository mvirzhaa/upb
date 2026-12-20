const express = require('express');
const { many, one, query, tx } = require('../db');
const { createCrud } = require('../admin/crud');
const { resources } = require('../admin/resources');
const { h, str, intOr } = require('./helpers');

const router = express.Router();
router.use((req, res, next) => { res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'instruktur'; next(); });

const isAdmin = (req) => req.user.role === 'admin';

async function myBatch(req, id) {
  return one(`SELECT b.*, p.title_id AS program_title, p.id AS pid FROM batches b JOIN programs p ON p.id = b.program_id
               WHERE b.id = $1 AND ($2::boolean OR b.instructor_id = $3)`, [id, isAdmin(req), req.user.id]);
}

router.get('/', h(async (req, res) => {
  const batches = await many(
    `SELECT b.*, p.title_id AS program_title, u.name AS instructor_name,
            (SELECT count(*) FROM enrollments e WHERE e.batch_id = b.id AND e.status <> 'mundur')::int AS enrolled,
            (SELECT count(DISTINCT session_date) FROM attendance a WHERE a.batch_id = b.id)::int AS sessions
       FROM batches b JOIN programs p ON p.id = b.program_id LEFT JOIN users u ON u.id = b.instructor_id
      WHERE ($1::boolean OR b.instructor_id = $2) AND b.status <> 'cancelled'
      ORDER BY (b.status IN ('open','running')) DESC, b.start_date DESC NULLS LAST`, [isAdmin(req), req.user.id]);
  const stats = await one(`SELECT (SELECT count(*) FROM questions WHERE ($1::boolean OR created_by = $2))::int AS questions,
                                  (SELECT count(*) FROM rubrics WHERE ($1::boolean OR created_by = $2))::int AS rubrics`, [isAdmin(req), req.user.id]);
  res.render('dashboard/instruktur', { title: 'Dashboard Instruktur', batches, stats });
}));

router.get('/batch/:id', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const batch = await myBatch(req, id);
  if (!batch) return next();
  const roster = await many(
    `SELECT e.id, e.status, u.id AS user_id, u.name, u.nim, u.email,
            (SELECT count(*) FROM attendance a WHERE a.enrollment_id = e.id)::int AS sessions,
            (SELECT count(*) FROM attendance a WHERE a.enrollment_id = e.id AND a.status = 'hadir')::int AS present,
            (SELECT count(*) FROM module_progress mp WHERE mp.enrollment_id = e.id)::int AS done_modules,
            (SELECT round(s.score / NULLIF(s.max_score,0) * 100, 1) FROM scores s WHERE s.enrollment_id = e.id ORDER BY s.taken_at DESC, s.id DESC LIMIT 1) AS last_pct
       FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.batch_id = $1 AND e.status <> 'mundur' ORDER BY u.name`, [id]);
  const [modules, dates, rubrics, assessments, scores] = await Promise.all([
    many('SELECT id, seq, title_id FROM modules WHERE program_id = $1 ORDER BY seq, id', [batch.pid]),
    many('SELECT DISTINCT session_date FROM attendance WHERE batch_id = $1 ORDER BY session_date DESC LIMIT 8', [id]),
    many('SELECT id, name, skill, criteria FROM rubrics WHERE ($1::boolean OR created_by = $2 OR created_by IS NULL) ORDER BY name', [isAdmin(req), req.user.id]),
    many(`SELECT a.*, r.name AS rubric_name, u.name AS user_name FROM assessments a JOIN enrollments e ON e.id = a.enrollment_id JOIN users u ON u.id = e.user_id LEFT JOIN rubrics r ON r.id = a.rubric_id
           WHERE e.batch_id = $1 ORDER BY a.created_at DESC LIMIT 10`, [id]),
    many(`SELECT s.*, u.name AS user_name FROM scores s JOIN enrollments e ON e.id = s.enrollment_id JOIN users u ON u.id = s.user_id WHERE e.batch_id = $1 ORDER BY s.taken_at DESC, s.id DESC LIMIT 10`, [id]),
  ]);
  const progress = {};
  if (roster.length && modules.length) {
    (await many('SELECT enrollment_id, module_id FROM module_progress WHERE enrollment_id = ANY($1)', [roster.map((r) => r.id)])).forEach((p) => { progress[p.enrollment_id + ':' + p.module_id] = true; });
  }
  // data absensi tanggal terpilih (untuk mengisi ulang formulir)
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(req.query.tanggal || '') ? req.query.tanggal : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const att = {};
  (await many('SELECT enrollment_id, status FROM attendance WHERE batch_id = $1 AND session_date = $2', [id, tanggal])).forEach((a) => { att[a.enrollment_id] = a.status; });
  res.render('dashboard/instruktur-batch', { title: batch.name, batch, roster, modules, dates, rubrics, assessments, scores, progress, tanggal, att });
}));

router.post('/batch/:id/absensi', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const batch = await myBatch(req, id);
  if (!batch) return next();
  const tanggal = str(req.body.tanggal, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) { req.flash('error', 'Tanggal tidak valid.'); return res.redirect(`/dashboard-instruktur/batch/${id}`); }
  const roster = await many(`SELECT id FROM enrollments WHERE batch_id = $1 AND status <> 'mundur'`, [id]);
  let n = 0;
  await tx(async (c) => {
    for (const e of roster) {
      const st = req.body['status_' + e.id];
      if (!['hadir', 'izin', 'sakit', 'alpa'].includes(st)) continue;
      await c.query(`INSERT INTO attendance (batch_id, enrollment_id, session_date, status) VALUES ($1,$2,$3,$4)
                     ON CONFLICT (enrollment_id, session_date) DO UPDATE SET status = EXCLUDED.status`, [id, e.id, tanggal, st]);
      n++;
    }
  });
  req.flash('success', `Absensi ${tanggal} tersimpan (${n} peserta).`);
  res.redirect(`/dashboard-instruktur/batch/${id}?tanggal=${tanggal}`);
}));

router.post('/batch/:id/skor', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const batch = await myBatch(req, id);
  if (!batch) return next();
  const b = req.body;
  const en = await one(`SELECT id, user_id FROM enrollments WHERE id = $1 AND batch_id = $2`, [intOr(b.enrollment_id, 0), id]);
  const score = Number(String(b.score || '').replace(',', '.')); const max = Number(String(b.max_score || '100').replace(',', '.'));
  const kind = ['placement', 'try-out', 'resmi', 'kelas'].includes(b.kind) ? b.kind : 'kelas';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.taken_at || '') ? b.taken_at : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  if (!en || !str(b.label, 120) || !Number.isFinite(score) || !Number.isFinite(max) || max <= 0 || score < 0 || score > max) {
    req.flash('error', 'Data skor tidak valid (peserta, keterangan, skor 0–maksimum wajib benar).');
    return res.redirect(`/dashboard-instruktur/batch/${id}`);
  }
  await query(`INSERT INTO scores (user_id, enrollment_id, kind, label, score, max_score, taken_at, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [en.user_id, en.id, kind, str(b.label, 120), score, max, date, req.user.id]);
  req.flash('success', 'Skor tersimpan.');
  res.redirect(`/dashboard-instruktur/batch/${id}`);
}));

router.post('/batch/:id/penilaian', h(async (req, res, next) => {
  const id = intOr(req.params.id, 0);
  const batch = await myBatch(req, id);
  if (!batch) return next();
  const b = req.body;
  const en = await one('SELECT id FROM enrollments WHERE id = $1 AND batch_id = $2', [intOr(b.enrollment_id, 0), id]);
  const rubric = await one('SELECT * FROM rubrics WHERE id = $1', [intOr(b.rubric_id, 0)]);
  if (!en || !rubric) { req.flash('error', 'Pilih peserta dan rubrik.'); return res.redirect(`/dashboard-instruktur/batch/${id}`); }
  const marks = []; let total = 0; let maxTotal = 0; let bad = false;
  (rubric.criteria || []).forEach((c, i) => {
    const v = Number(String(b['mark_' + i] || '0').replace(',', '.'));
    if (!Number.isFinite(v) || v < 0 || v > c.max) bad = true;
    marks.push({ name: c.name, max: c.max, value: v });
    total += v; maxTotal += c.max;
  });
  if (bad) { req.flash('error', 'Ada nilai kriteria di luar rentang 0–maksimum.'); return res.redirect(`/dashboard-instruktur/batch/${id}`); }
  await query(`INSERT INTO assessments (enrollment_id, rubric_id, instructor_id, marks, total, max_total, notes) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [en.id, rubric.id, req.user.id, JSON.stringify(marks), total, maxTotal, str(b.notes, 1000) || null]);
  req.flash('success', `Penilaian tersimpan (${total}/${maxTotal}).`);
  res.redirect(`/dashboard-instruktur/batch/${id}`);
}));

// ---- rubrik penilaian
function parseCriteria(text) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach((line) => {
    const [name, max] = line.split('|').map((s) => s.trim());
    const m = Number(max);
    if (name && Number.isFinite(m) && m > 0 && m <= 1000) out.push({ name: name.slice(0, 80), max: m });
  });
  return out.slice(0, 20);
}
const critText = (c) => (c || []).map((x) => `${x.name}|${x.max}`).join('\n');

router.get('/rubrik', h(async (req, res) => {
  const rows = await many(`SELECT r.*, u.name AS author FROM rubrics r LEFT JOIN users u ON u.id = r.created_by WHERE ($1::boolean OR r.created_by = $2 OR r.created_by IS NULL) ORDER BY r.name`, [isAdmin(req), req.user.id]);
  res.render('dashboard/rubrics', { title: 'Rubrik Penilaian', rows });
}));
router.get('/rubrik/baru', (req, res) => res.render('dashboard/rubric-form', { title: 'Rubrik Baru', row: { name: '', skill: '', criteria: [] }, text: '', errors: [] }));
router.post('/rubrik/baru', h(async (req, res) => {
  const criteria = parseCriteria(req.body.criteria);
  const name = str(req.body.name, 120);
  if (!name || !criteria.length) return res.status(422).render('dashboard/rubric-form', { title: 'Rubrik Baru', row: { name, skill: req.body.skill }, text: req.body.criteria || '', errors: ['Nama dan minimal satu kriteria (format: Nama|Maks) wajib diisi.'] });
  await query('INSERT INTO rubrics (name, skill, criteria, created_by) VALUES ($1,$2,$3,$4)', [name, str(req.body.skill, 60) || null, JSON.stringify(criteria), req.user.id]);
  req.flash('success', 'Rubrik dibuat.');
  res.redirect('/dashboard-instruktur/rubrik');
}));
async function ownRubric(req, id) { return one('SELECT * FROM rubrics WHERE id = $1 AND ($2::boolean OR created_by = $3)', [id, isAdmin(req), req.user.id]); }
router.get('/rubrik/:id/edit', h(async (req, res, next) => {
  const row = await ownRubric(req, intOr(req.params.id, 0));
  if (!row) return next();
  res.render('dashboard/rubric-form', { title: 'Ubah Rubrik', row, text: critText(row.criteria), errors: [] });
}));
router.post('/rubrik/:id/edit', h(async (req, res, next) => {
  const row = await ownRubric(req, intOr(req.params.id, 0));
  if (!row) return next();
  const criteria = parseCriteria(req.body.criteria);
  const name = str(req.body.name, 120);
  if (!name || !criteria.length) return res.status(422).render('dashboard/rubric-form', { title: 'Ubah Rubrik', row: { ...row, name }, text: req.body.criteria || '', errors: ['Nama dan minimal satu kriteria wajib diisi.'] });
  await query('UPDATE rubrics SET name=$1, skill=$2, criteria=$3 WHERE id=$4', [name, str(req.body.skill, 60) || null, JSON.stringify(criteria), row.id]);
  req.flash('success', 'Rubrik diperbarui.');
  res.redirect('/dashboard-instruktur/rubrik');
}));
router.post('/rubrik/:id/hapus', h(async (req, res, next) => {
  const row = await ownRubric(req, intOr(req.params.id, 0));
  if (!row) return next();
  await query('DELETE FROM rubrics WHERE id = $1', [row.id]);
  req.flash('success', 'Rubrik dihapus.');
  res.redirect('/dashboard-instruktur/rubrik');
}));

// ---- bank soal (CRUD terbatas: instruktur hanya melihat/mengubah soal buatannya; admin semuanya)
router.use('/bank-soal', createCrud({
  resources: { questions: { ...resources.questions, filters: resources.questions.filters } }, single: 'questions', base: '/dashboard-instruktur/bank-soal', nav: 'instruktur', canExport: false,
  scope: (r, req, n) => (req.user.role === 'admin' ? null : { sql: `t.created_by = $${n + 1}`, params: [req.user.id] }),
}));

module.exports = router;
