// DATA CONTOH untuk percobaan lokal. JANGAN dijalankan di produksi:
// berisi akun dengan kata sandi yang diketahui, sertifikat & testimoni fiktif.
const bcrypt = require('bcryptjs');
const { query, one, many } = require('../src/db');
const util = require('../src/util');

const DEMO_PW = 'Demo#2026upb';

module.exports = async function seedDemo() {
  const hash = await bcrypt.hash(DEMO_PW, 10);
  const fac = async (code) => (await one('SELECT id FROM faculties WHERE code = $1', [code])).id;
  const user = async (name, email, role, extra = {}) => {
    const ex = await one('SELECT id FROM users WHERE lower(email) = $1', [email]);
    if (ex) return ex.id;
    const r = await one(`INSERT INTO users (name, email, password_hash, role, nim, phone, faculty_id, cohort_id, org_name, bio, consent_public, anonymize)
                         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [name, email, hash, role, extra.nim || null, extra.phone || null, extra.faculty_id || null, extra.cohort_id || null, extra.org_name || null, extra.bio || null, !!extra.consent, !!extra.anon]);
    return r.id;
  };
  if (await one(`SELECT 1 FROM users WHERE email = 'peserta1@contoh.test'`)) { console.log('[seed-demo] data contoh sudah ada, dilewati.'); return; }

  // angkatan
  const coh = {};
  for (const [name, year] of [['Angkatan 2023', 2023], ['Angkatan 2024', 2024], ['Angkatan 2025', 2025]]) {
    coh[year] = (await one('INSERT INTO cohorts (name, year, description_id, description_en) VALUES ($1,$2,$3,$3) RETURNING id', [name, year, 'Contoh: ' + name])).id;
  }
  const F = { FAI: await fac('FAI'), FKIP: await fac('FKIP'), FEB: await fac('FEB'), FT: await fac('FT'), FH: await fac('FH') };

  // staf & fasilitas contoh
  const staff = [['Dr. (Contoh) Kepala UPB', 'pimpinan', 'Kepala Unit', 'Head of Unit', 'Inggris'], ['(Contoh) Koordinator Sertifikasi', 'staf', 'Koordinator Sertifikasi', 'Certification Coordinator', ''], ['(Contoh) Pengajar Bahasa Inggris', 'pengajar', 'Instruktur Bahasa Inggris', 'English Instructor', 'Inggris'], ['(Contoh) Pengajar Bahasa Jepang', 'pengajar', 'Instruktur Bahasa Jepang', 'Japanese Instructor', 'Jepang'], ['(Contoh) Pengajar Bahasa Mandarin', 'pengajar', 'Instruktur Bahasa Mandarin', 'Mandarin Instructor', 'Mandarin']];
  let k = 0;
  for (const [n, kind, p_id, p_en, lang] of staff) await query('INSERT INTO staff (name, kind, position_id, position_en, languages, sort) VALUES ($1,$2,$3,$4,$5,$6)', [n, kind, p_id, p_en, lang, k++]);
  await query(`INSERT INTO facilities (name_id, name_en, description_id, description_en, capacity, sort) VALUES
    ('Laboratorium Bahasa 1','Language Laboratory 1','Contoh: 30 stasiun komputer dengan headset untuk tes listening.','Sample: 30 computer stations with headsets for listening tests.',30,0),
    ('Ruang Ujian Tertulis','Written Exam Room','Contoh: ruang ber-AC untuk ujian paper-based.','Sample: air-conditioned room for paper-based exams.',40,1),
    ('Ruang Simulasi Wawancara','Interview Simulation Room','Contoh: ruang kecil dengan kamera untuk rekaman simulasi.','Sample: small room with camera to record simulations.',8,2)`);

  // pengguna
  const inst1 = await user('Instruktur Contoh (Inggris)', 'instruktur1@contoh.test', 'instruktur');
  const inst2 = await user('Instruktur Contoh (Jepang)', 'instruktur2@contoh.test', 'instruktur');
  await user('Mitra Fakultas Teknik (Contoh)', 'fakultas@contoh.test', 'mitra', { faculty_id: F.FT });
  await user('Mitra PT Contoh Global', 'mitra@contoh.test', 'mitra', { org_name: 'PT Contoh Global' });
  const people = [
    ['Aulia Rahmawati', 'FKIP', 2023, true, false, '2310001'], ['Budi Santoso', 'FT', 2023, true, true, '2310002'], ['Citra Dewi', 'FEB', 2024, true, false, '2410003'],
    ['Dimas Pratama', 'FT', 2024, false, false, '2410004'], ['Eka Putri', 'FAI', 2024, true, false, '2410005'], ['Fajar Nugraha', 'FH', 2025, true, true, '2510006'],
    ['Gita Lestari', 'FKIP', 2025, true, false, '2510007'], ['Hendra Wijaya', 'FT', 2023, true, false, '2310008'],
  ];
  const pid = [];
  for (let i = 0; i < people.length; i++) {
    const [n, f, y, consent, anon, nim] = people[i];
    pid.push(await user(n, `peserta${i + 1}@contoh.test`, 'peserta', { nim, faculty_id: F[f], cohort_id: coh[y], consent, anon, bio: consent ? 'Contoh: mahasiswa yang sedang belajar bahasa.' : null }));
  }

  // batch
  const prog = async (slug) => (await one('SELECT id FROM programs WHERE slug = $1', [slug])).id;
  const batch = async (p, name, start, end, sched, quota, ins, status, fac_id = null) => (await one(
    `INSERT INTO batches (program_id, name, start_date, end_date, schedule_text, mode, location, quota, instructor_id, faculty_id, status)
     VALUES ($1,$2,CURRENT_DATE + $3::int, CURRENT_DATE + $4::int, $5,'offline','Lab Bahasa 1',$6,$7,$8,$9) RETURNING id`, [p, name, start, end, sched, quota, ins, fac_id, status])).id;
  const b1 = await batch(await prog('general-english'), 'General English — Batch Contoh A', -30, 40, 'Selasa & Kamis 15.30–17.00', 20, inst1, 'running');
  const b2 = await batch(await prog('persiapan-skor-kelulusan'), 'Persiapan TOEFL ITP — Batch Contoh B', 7, 45, 'Sabtu 09.00–12.00', 25, inst1, 'open');
  const b3 = await batch(await prog('bahasa-asing-kedua'), 'Bahasa Jepang Dasar — Batch Contoh C', 14, 70, 'Rabu 13.00–15.00', 15, inst2, 'open');
  await batch(await prog('kelas-fakultas'), 'ESP Fakultas Teknik — Contoh', 20, 80, 'Jumat 13.00–15.00', 30, inst1, 'open', F.FT);

  const enr = async (b, u) => (await one('INSERT INTO enrollments (batch_id, user_id) VALUES ($1,$2) RETURNING id', [b, u])).id;
  const e = [];
  for (let i = 0; i < 5; i++) e.push([await enr(b1, pid[i]), pid[i]]);
  await enr(b2, pid[5]); await enr(b3, pid[1]);
  const mods = await many('SELECT id FROM modules WHERE program_id = (SELECT program_id FROM batches WHERE id = $1) ORDER BY seq', [b1]);
  for (let i = 0; i < e.length; i++) {
    for (let m = 0; m < Math.min(mods.length, 2 + i); m++) await query('INSERT INTO module_progress (enrollment_id, module_id) VALUES ($1,$2)', [e[i][0], mods[m].id]);
    for (let d = 1; d <= 6; d++) {
      const st = (i + d) % 7 === 0 ? 'alpa' : ((i + d) % 5 === 0 ? 'izin' : 'hadir');
      await query(`INSERT INTO attendance (batch_id, enrollment_id, session_date, status) VALUES ($1,$2,CURRENT_DATE - $3::int,$4)`, [b1, e[i][0], d * 3, st]);
    }
    await query(`INSERT INTO scores (user_id, enrollment_id, kind, label, score, max_score, taken_at, recorded_by) VALUES ($1,$2,'placement','Placement Bahasa Inggris',$3,100,CURRENT_DATE - 28,$4),($1,$2,'try-out','Try-out TOEFL ITP 1',$5,677,CURRENT_DATE - 7,$4)`, [e[i][1], e[i][0], 45 + i * 7, inst1, 420 + i * 25]);
  }
  const rub = await one(`SELECT id, criteria FROM rubrics WHERE name = 'Speaking Dasar'`);
  await query(`INSERT INTO assessments (enrollment_id, rubric_id, instructor_id, marks, total, max_total, notes) VALUES ($1,$2,$3,$4,15,20,'Contoh: lancar, perhatikan pelafalan.')`,
    [e[0][0], rub.id, inst1, JSON.stringify(rub.criteria.map((c, i) => ({ ...c, value: [4, 3, 4, 4][i] })))]);

  // magang
  const interns = [[0, 'Jepang', 'Tokyo Tech Partner Co.', 'Pendidikan', 'berjalan', 'JLPT', 3, true], [1, 'Malaysia', 'Contoh Engineering Sdn Bhd', 'Teknik Sipil', 'selesai', 'IELTS', 5.5, true], [2, 'Korea Selatan', 'Seoul Business Hub', 'Bisnis', 'seleksi', 'TOPIK', 3, false], [3, 'Australia', 'Contoh Pty Ltd', 'Teknik Mesin', 'persiapan', 'IELTS', 6, false], [7, 'Singapura', 'Contoh Build Pte', 'Teknik Sipil', 'diterima', 'IELTS', 6, true]];
  for (const [ix, ctry, org, field, st, tt, ts, pub] of interns) {
    await query(`INSERT INTO internships (user_id, destination_country, host_org, field, start_date, end_date, status, target_test, target_score, public_story) VALUES ($1,$2,$3,$4,CURRENT_DATE - 60,CURRENT_DATE + 60,$5,$6,$7,$8)`, [pid[ix], ctry, org, field, st, tt, ts, pub]);
  }
  await query(`INSERT INTO scores (user_id, kind, label, score, max_score, taken_at) VALUES ($1,'resmi','IELTS Academic',6,9,CURRENT_DATE - 20),($2,'resmi','JLPT N4',95,180,CURRENT_DATE - 30)`, [pid[1], pid[0]]);

  // ujian & pendaftaran & sertifikat
  const test = async (slug) => (await one('SELECT id, name FROM tests WHERE slug = $1', [slug])).id;
  const sess = async (t, dayOff, quota, status = 'open') => (await one(`INSERT INTO exam_sessions (test_id, exam_date, start_time, location, mode, quota, reg_deadline, fee, status) VALUES ($1, CURRENT_DATE + $2::int, '09:00','Lab Bahasa 1','offline',$3, CURRENT_DATE + $2::int - 2, (SELECT fee FROM tests WHERE id = $1), $4) RETURNING id`, [t, dayOff, quota, status])).id;
  const s1 = await sess(await test('toefl-itp'), 12, 30);
  await sess(await test('toefl-itp'), 40, 30);
  const s3 = await sess(await test('jlpt'), 26, 6);
  await sess(await test('ielts'), 33, 20);
  const sPast = await sess(await test('toefl-itp'), -20, 30, 'done');
  for (let i = 0; i < 5; i++) await query(`INSERT INTO exam_registrations (session_id, user_id, name, email, phone, nim, status, reg_code) VALUES ($1,$2,$3,$4,'08123456789',$5,'confirmed',$6)`, [s3, pid[i], people[i][0], `peserta${i + 1}@contoh.test`, people[i][5], util.randomCode(8, 'REG')]);
  await query(`INSERT INTO exam_registrations (session_id, user_id, name, email, status, reg_code) VALUES ($1,$2,$3,$4,'pending',$5)`, [s1, pid[2], people[2][0], 'peserta3@contoh.test', util.randomCode(8, 'REG')]);
  const pastRegs = [];
  for (let i = 0; i < 3; i++) pastRegs.push((await one(`INSERT INTO exam_registrations (session_id, user_id, name, email, nim, status, reg_code) VALUES ($1,$2,$3,$4,$5,'attended',$6) RETURNING id`, [sPast, pid[i], people[i][0], `peserta${i + 1}@contoh.test`, people[i][5], util.randomCode(8, 'REG')])).id);
  const itp = await one(`SELECT id, name FROM tests WHERE slug = 'toefl-itp'`);
  const scoresItp = [520, 477, 450];
  for (let i = 0; i < 3; i++) {
    await query(`INSERT INTO certificates (code, holder_name, nim, test_id, test_name, score, level_label, issued_date, valid_until, registration_id, user_id, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,CURRENT_DATE - 15, CURRENT_DATE + 700, $8, $9, 'DATA CONTOH')`,
      [util.randomCode(10, 'UPB'), people[i][0], people[i][5], itp.id, itp.name, String(scoresItp[i]), scoresItp[i] >= 500 ? 'B2' : 'B1', pastRegs[i], pid[i]]);
  }

  // kegiatan
  const ev = [
    ['career-skills-workshop', 'workshop', 'Workshop', 'Workshop Menulis CV Berbahasa Inggris', 'English CV Writing Workshop', 10, 'Lab Bahasa 1'],
    ['seminar-studi-luar-negeri', 'seminar', 'Seminar', 'Seminar Peluang Studi & Magang Luar Negeri', 'Overseas Study & Internship Seminar', 21, 'Aula Kampus'],
    ['lomba-pidato-bahasa-inggris', 'kompetisi', 'Lomba', 'Lomba Pidato Bahasa Inggris Antarprodi', 'Inter-Programme English Speech Contest', 35, 'Aula Kampus'],
    ['placement-test-massal', 'placement', 'Placement', 'Placement Test Massal Mahasiswa Baru', 'Mass Placement Test for New Students', 5, 'Lab Bahasa 1'],
    ['simulasi-wawancara-kerja', 'workshop', 'Simulasi', 'Simulasi Wawancara Kerja Luar Negeri', 'Overseas Job Interview Simulation', 17, 'Ruang Simulasi'],
    ['seminar-penulisan-ilmiah-lalu', 'seminar', 'Seminar', 'Seminar Penulisan Artikel Ilmiah (arsip)', 'Scientific Article Writing Seminar (archive)', -45, 'Aula Kampus'],
    ['lomba-debat-lalu', 'kompetisi', 'Lomba', 'Lomba Debat Bahasa Inggris (arsip)', 'English Debate Competition (archive)', -90, 'Aula Kampus'],
  ];
  for (const [slug, type, sub, t_id, t_en, off, loc] of ev) {
    await query(`INSERT INTO events (slug, type, subtype, title_id, title_en, description_id, description_en, start_at, end_at, location) VALUES ($1,$2,$3,$4,$5,$6,$7,(CURRENT_DATE + $8::int + time '09:00'),(CURRENT_DATE + $8::int + time '12:00'),$9)`,
      [slug, type, sub, t_id, t_en, '<p>Contoh deskripsi kegiatan. Ganti melalui Dashboard Admin.</p>', '<p>Sample event description. Replace via the Admin Dashboard.</p>', off, loc]);
  }

  // komunitas
  const th = await one(`INSERT INTO forum_threads (user_id, category, language, title, body) VALUES ($1,'language-buddy','Bahasa Jepang','Cari teman latihan percakapan Jepang','Halo, saya pemula dan ingin berlatih percakapan dasar seminggu dua kali. Ada yang berminat?') RETURNING id`, [pid[0]]);
  await query(`INSERT INTO forum_replies (thread_id, user_id, body) VALUES ($1,$2,'Saya juga mau! Bisa mulai Rabu sore setelah kelas.')`, [th.id, pid[1]]);
  await query(`INSERT INTO forum_threads (user_id, category, language, title, body, pinned) VALUES ($1,'peer-learning','Bahasa Inggris','Tips mengerjakan Structure TOEFL ITP','Berbagi trik singkat: pelajari pola subject-verb agreement dan parallel structure dulu.', true)`, [pid[2]]);

  await query(`INSERT INTO achievements (person_name, test_name, score, score_num, achieved_at, cohort_id, faculty_id, consent_given) VALUES
    ('Aulia R.','TOEFL ITP','520',520,CURRENT_DATE - 15,$1,$4,true),('Citra D.','TOEFL ITP','450',450,CURRENT_DATE - 15,$2,$5,true),('Budi S.','TOEFL ITP','477',477,CURRENT_DATE - 15,$1,$6,true),('Contoh Peserta','IELTS','6.5',6.5,CURRENT_DATE - 40,$3,$4,true)`,
    [coh[2023], coh[2024], coh[2025], F.FKIP, F.FEB, F.FT]);
  await query(`INSERT INTO testimonials (kind, person_name, role_label, program_id, destination_country, faculty_id, quote_id, quote_en, consent_given, sort) VALUES
    ('cerita','Contoh Alumni 1','Alumni (contoh)',(SELECT id FROM programs WHERE slug='bahasa-asing-kedua'),'Jepang',$1,'Contoh testimoni: kelas bahasa Jepang membuat saya percaya diri saat wawancara.','Sample testimonial: the Japanese class made me confident at the interview.',true,0),
    ('cerita','Contoh Alumni 2','Alumni (contoh)',(SELECT id FROM programs WHERE slug='persiapan-skor-kelulusan'),NULL,$2,'Contoh testimoni: skor TOEFL saya naik setelah mengikuti kelas intensif.','Sample testimonial: my TOEFL score rose after the intensive class.',true,1),
    ('mitra','Contoh Mitra','HRD PT Contoh Global',NULL,NULL,NULL,'Contoh ulasan mitra: lulusan UIKA siap berkomunikasi dalam bahasa asing.','Sample partner review: UIKA graduates are ready to communicate in foreign languages.',true,0)`, [F.FKIP, F.FT]);
  await query(`INSERT INTO impact_reports (year, title_id, title_en, summary_id, summary_en) VALUES ($1,'Laporan Dampak (Contoh)','Impact Report (Sample)','Contoh ringkasan laporan dampak tahunan UPB.','Sample summary of UPB’s annual impact report.')`, [new Date().getFullYear() - 1]);

  // pengajuan contoh
  await query(`INSERT INTO tickets (ticket_code, name, email, category, subject, message) VALUES ($1,'Penanya Contoh','tanya@contoh.test','Umum','Pertanyaan jadwal TOEFL','Apakah ada sesi TOEFL ITP untuk dosen?')`, [util.randomCode(7, 'TKT')]);
  await query(`INSERT INTO letter_requests (ticket_code, name, nim, email, kind, purpose, copies) VALUES ($1,'Aulia Rahmawati','2310001','peserta1@contoh.test','surat_keterangan','Syarat sidang skripsi',2)`, [util.randomCode(7, 'SRT')]);

  console.log(`[seed-demo] akun contoh (kata sandi seragam: ${DEMO_PW}):`);
  console.log('  instruktur1@contoh.test, instruktur2@contoh.test, peserta1..8@contoh.test, fakultas@contoh.test, mitra@contoh.test');
};
