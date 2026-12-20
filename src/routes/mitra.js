const express = require('express');
const { many, one } = require('../db');
const util = require('../util');
const { h, intOr, str } = require('./helpers');

const router = express.Router();
router.use((req, res, next) => { res.locals.layout = 'layouts/dashboard'; res.locals.nav = 'mitra'; next(); });

// Rekap kesiapan: skor resmi/placement/try-out terakhir dibandingkan target skor tiap peserta.
async function recap(req) {
  const isAdmin = req.user.role === 'admin';
  const facultyId = isAdmin ? intOr(req.query.fakultas) : req.user.faculty_id;
  const org = isAdmin ? str(req.query.mitra, 160) : (req.user.org_name || '');
  const scoped = isAdmin || facultyId || org;
  if (!scoped) return { rows: [], unscoped: true, facultyId, org };
  const params = [];
  let where = "u.role = 'peserta' AND u.active";
  if (facultyId) { params.push(facultyId); where += ` AND u.faculty_id = $${params.length}`; }
  if (org) { params.push(org); where += ` AND lower(i.host_org) = lower($${params.length})`; }
  const status = str(req.query.status, 20);
  if (['persiapan', 'seleksi', 'diterima', 'berjalan', 'selesai', 'tidak_lanjut'].includes(status)) { params.push(status); where += ` AND i.status = $${params.length}`; }
  const rows = await many(
    `SELECT u.id AS user_id, u.name, u.nim, f.name_id AS faculty_name, i.destination_country, i.host_org, i.field, i.status, i.start_date, i.end_date, i.target_test, i.target_score,
            ls.label AS last_label, ls.score AS last_score, ls.max_score AS last_max, ls.taken_at AS last_date,
            (SELECT count(*) FROM enrollments e WHERE e.user_id = u.id AND e.status = 'aktif')::int AS active_classes,
            (SELECT round(100.0 * count(*) FILTER (WHERE a.status = 'hadir') / NULLIF(count(*), 0), 0) FROM attendance a JOIN enrollments e ON e.id = a.enrollment_id WHERE e.user_id = u.id) AS attendance_pct
       FROM internships i JOIN users u ON u.id = i.user_id LEFT JOIN faculties f ON f.id = u.faculty_id
       LEFT JOIN LATERAL (SELECT label, score, max_score, taken_at FROM scores s WHERE s.user_id = u.id AND s.kind IN ('resmi','placement','try-out') ORDER BY s.taken_at DESC, s.id DESC LIMIT 1) ls ON true
      WHERE ${where} ORDER BY u.name`, params);
  rows.forEach((r) => {
    if (r.last_score === null) r.readiness = 'belum_ada_skor';
    else if (r.target_score === null) r.readiness = 'tanpa_target';
    else r.readiness = r.last_score >= r.target_score ? 'siap' : 'perlu_penguatan';
  });
  return { rows, unscoped: false, facultyId, org, status };
}

router.get('/', h(async (req, res) => {
  const data = await recap(req);
  const sum = { total: data.rows.length, siap: 0, perlu: 0, belum: 0, berjalan: 0, selesai: 0 };
  data.rows.forEach((r) => {
    if (r.readiness === 'siap') sum.siap++; else if (r.readiness === 'perlu_penguatan') sum.perlu++; else sum.belum++;
    if (r.status === 'berjalan') sum.berjalan++; if (r.status === 'selesai') sum.selesai++;
  });
  const byCountry = {};
  data.rows.forEach((r) => { const k = r.destination_country || '—'; byCountry[k] = (byCountry[k] || 0) + 1; });
  const [faculties, orgs, facultyInfo] = req.user.role === 'admin'
    ? await Promise.all([many('SELECT id, name_id FROM faculties ORDER BY id'), many('SELECT DISTINCT host_org FROM internships WHERE host_org IS NOT NULL ORDER BY 1'), null])
    : [[], [], req.user.faculty_id ? await one('SELECT name_id FROM faculties WHERE id = $1', [req.user.faculty_id]) : null];
  res.render('dashboard/mitra', { title: 'Dashboard Mitra / Fakultas', ...data, sum, byCountry, faculties, orgs, facultyInfo, query: req.query });
}));

router.get('/ekspor.csv', h(async (req, res) => {
  const data = await recap(req);
  const rows = data.rows.map((r) => ({
    Nama: r.name, NIM: r.nim, Fakultas: r.faculty_name, 'Negara tujuan': r.destination_country, 'Instansi tujuan': r.host_org, Bidang: r.field, 'Status magang': r.status,
    Mulai: r.start_date, Selesai: r.end_date, 'Tes target': r.target_test, 'Skor target': r.target_score, 'Skor terakhir': r.last_score, 'Maks skor': r.last_max, 'Tanggal skor': r.last_date, Kesiapan: r.readiness, 'Kehadiran %': r.attendance_pct,
  }));
  res.type('text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="rekap-kesiapan-magang-${new Date().toISOString().slice(0, 10)}.csv"`).send(util.toCsv(rows, rows[0] ? Object.keys(rows[0]) : ['Nama']));
}));

module.exports = router;
