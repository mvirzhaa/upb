const express = require('express');
const { many, one, query, tx } = require('../db');
const { h, str, intOr } = require('./helpers');

const router = express.Router();
router.use((req, res, next) => { res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'peserta'; next(); });

const STATUS = ['persiapan', 'seleksi', 'diterima', 'berjalan', 'selesai', 'tidak_lanjut'];

router.get('/', h(async (req, res) => {
  const uid = req.user.id;
  const enrollments = await many(
    `SELECT e.id, e.status, b.id AS batch_id, b.name AS batch_name, b.start_date, b.end_date, b.schedule_text, b.location, p.id AS program_id, p.slug, p.title_id, p.title_en, u.name AS instructor,
            (SELECT count(*) FROM modules m WHERE m.program_id = p.id)::int AS total_modules,
            (SELECT count(*) FROM module_progress mp WHERE mp.enrollment_id = e.id)::int AS done_modules,
            (SELECT count(*) FROM attendance a WHERE a.enrollment_id = e.id)::int AS sessions,
            (SELECT count(*) FROM attendance a WHERE a.enrollment_id = e.id AND a.status = 'hadir')::int AS present
       FROM enrollments e JOIN batches b ON b.id = e.batch_id JOIN programs p ON p.id = b.program_id LEFT JOIN users u ON u.id = b.instructor_id
      WHERE e.user_id = $1 ORDER BY (e.status = 'aktif') DESC, b.start_date DESC NULLS LAST`, [uid]);
  for (const e of enrollments) {
    e.modules = await many(`SELECT m.id, m.seq, m.title_id, m.title_en, (mp.enrollment_id IS NOT NULL) AS done FROM modules m LEFT JOIN module_progress mp ON mp.module_id = m.id AND mp.enrollment_id = $1 WHERE m.program_id = $2 ORDER BY m.seq, m.id`, [e.id, e.program_id]);
    e.attendance = await many(`SELECT session_date, status FROM attendance WHERE enrollment_id = $1 ORDER BY session_date DESC LIMIT 12`, [e.id]);
    e.assessments = await many(`SELECT a.total, a.max_total, a.notes, a.created_at, r.name AS rubric FROM assessments a LEFT JOIN rubrics r ON r.id = a.rubric_id WHERE a.enrollment_id = $1 ORDER BY a.created_at DESC LIMIT 3`, [e.id]);
  }
  const [scores, internship, regs, certs] = await Promise.all([
    many('SELECT * FROM scores WHERE user_id = $1 ORDER BY taken_at, id', [uid]),
    one('SELECT * FROM internships WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1', [uid]),
    many(`SELECT r.reg_code, r.status, s.exam_date, s.start_time, s.location, t.name AS test_name FROM exam_registrations r JOIN exam_sessions s ON s.id = r.session_id JOIN tests t ON t.id = s.test_id WHERE r.user_id = $1 ORDER BY s.exam_date DESC`, [uid]),
    many('SELECT code, test_name, score, level_label, issued_date, valid_until, status FROM certificates WHERE user_id = $1 ORDER BY issued_date DESC', [uid]),
  ]);
  res.render('dashboard/peserta', { title: 'Dashboard Peserta', enrollments, scores, internship, regs, certs, STATUS });
}));

router.post('/modul/:eid/:mid', h(async (req, res) => {
  const eid = intOr(req.params.eid, 0); const mid = intOr(req.params.mid, 0);
  const ok = await one(`SELECT 1 FROM enrollments e JOIN batches b ON b.id = e.batch_id JOIN modules m ON m.program_id = b.program_id
                         WHERE e.id = $1 AND e.user_id = $2 AND m.id = $3`, [eid, req.user.id, mid]);
  if (ok) {
    const del = await query('DELETE FROM module_progress WHERE enrollment_id = $1 AND module_id = $2', [eid, mid]);
    if (!del.rowCount) await query('INSERT INTO module_progress (enrollment_id, module_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [eid, mid]);
  }
  res.redirect('/dashboard-peserta#kelas-' + eid);
}));

router.post('/magang', h(async (req, res) => {
  const b = req.body;
  const status = STATUS.includes(b.status) ? b.status : 'persiapan';
  const d = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);
  const ts = String(b.target_score || '').replace(',', '.').trim();
  const vals = [str(b.destination_country, 80) || null, str(b.host_org, 160) || null, str(b.field, 120) || null, d(b.start_date), d(b.end_date), status, str(b.target_test, 60) || null, ts && Number.isFinite(Number(ts)) ? Number(ts) : null, !!b.public_story, str(b.notes, 1000) || null];
  const cur = await one('SELECT id FROM internships WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1', [req.user.id]);
  if (cur) await query(`UPDATE internships SET destination_country=$1, host_org=$2, field=$3, start_date=$4, end_date=$5, status=$6, target_test=$7, target_score=$8, public_story=$9, notes=$10, updated_at=now() WHERE id=$11`, [...vals, cur.id]);
  else await query(`INSERT INTO internships (destination_country, host_org, field, start_date, end_date, status, target_test, target_score, public_story, notes, user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [...vals, req.user.id]);
  req.flash('success', 'Rencana magang diperbarui.');
  res.redirect('/dashboard-peserta#magang');
}));

router.get('/profil', h(async (req, res) => {
  const [faculties, cohorts, me] = await Promise.all([many('SELECT id, name_id FROM faculties ORDER BY id'), many('SELECT id, name FROM cohorts ORDER BY year DESC NULLS LAST'), one('SELECT * FROM users WHERE id = $1', [req.user.id])]);
  res.render('dashboard/peserta-profil', { title: 'Profil & Privasi', faculties, cohorts, me });
}));

router.post('/profil', h(async (req, res) => {
  const b = req.body;
  await query(`UPDATE users SET phone=$1, nim=$2, faculty_id=$3, cohort_id=$4, bio=$5, consent_public=$6, anonymize=$7 WHERE id=$8`,
    [str(b.phone, 30) || null, str(b.nim, 30) || null, intOr(b.faculty_id), intOr(b.cohort_id), str(b.bio, 300) || null, !!b.consent_public, !!b.anonymize, req.user.id]);
  req.flash('success', 'Profil dan pengaturan privasi disimpan.');
  res.redirect('/dashboard-peserta/profil');
}));

module.exports = router;
