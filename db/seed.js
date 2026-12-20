// Seed data dasar (konten referensi) + opsional data contoh (--demo).
// SEMUA isi di sini adalah CONTOH — ganti lewat Dashboard Admin sebelum situs dipublikasikan.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { pool, query, one } = require('../src/db');

const DEMO = process.argv.includes('--demo');

async function ensure(table, keyCol, row) {
  const ex = await one(`SELECT id FROM ${table} WHERE ${keyCol} = $1`, [row[keyCol]]);
  if (ex) return ex.id;
  const cols = Object.keys(row);
  const r = await one(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING id`, cols.map((c) => row[c]));
  return r.id;
}
const setting = (key, id, en) => query(`INSERT INTO settings (key, value_id, value_en) VALUES ($1,$2,$3) ON CONFLICT (key) DO NOTHING`, [key, id, en === undefined ? id : en]);
const randomPassword = () => crypto.randomBytes(9).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) + '#7';

async function baseSeed() {
  // ---- pengaturan situs
  await setting('site_short', 'UPB UIKA', 'UPB UIKA');
  await setting('site_tagline', 'Unit Pelayanan Bahasa', 'Language Services Unit');
  await setting('hero_title', 'Unit Pelayanan Bahasa UIKA', 'UIKA Language Services Unit');
  await setting('hero_subtitle', 'Sertifikasi bahasa, pelatihan, dan persiapan magang luar negeri dalam satu pintu layanan.', 'Language certification, training and overseas-internship preparation in one place.');
  await setting('address', 'Kampus UIKA, Jl. KH. Sholeh Iskandar Km. 2, Kedung Badak, Tanah Sareal, Kota Bogor 16162', 'UIKA Campus, Jl. KH. Sholeh Iskandar Km. 2, Kedung Badak, Tanah Sareal, Bogor 16162');
  await setting('email', 'humas@uika-bogor.ac.id');
  await setting('phone', '+62 811-1174-045');
  await setting('whatsapp', '628111174045');
  await setting('hours', 'Senin–Jumat 08.00–16.00 WIB', 'Monday–Friday 08:00–16:00 WIB');
  await setting('footer_about', 'UPB melayani tes dan sertifikasi bahasa, pelatihan, serta persiapan bahasa untuk magang dan studi di luar negeri bagi sivitas akademika UIKA dan masyarakat umum.', 'UPB provides language tests and certification, training, and language preparation for internships and study abroad for the UIKA community and the public.');

  // ---- fakultas (contoh — sesuaikan)
  const faculties = [
    ['FAI', 'Fakultas Agama Islam', 'Faculty of Islamic Studies'], ['FKIP', 'Fakultas Keguruan dan Ilmu Pendidikan', 'Faculty of Teacher Training and Education'],
    ['FEB', 'Fakultas Ekonomi dan Bisnis', 'Faculty of Economics and Business'], ['FH', 'Fakultas Hukum', 'Faculty of Law'],
    ['FISIP', 'Fakultas Ilmu Sosial dan Ilmu Politik', 'Faculty of Social and Political Sciences'], ['FT', 'Fakultas Teknik', 'Faculty of Engineering'],
    ['FIKES', 'Fakultas Ilmu Kesehatan', 'Faculty of Health Sciences'],
  ];
  for (const [code, id, en] of faculties) await ensure('faculties', 'code', { code, name_id: id, name_en: en });

  // ---- tes
  const tests = [
    ['toefl-itp', 'TOEFL-ITP', 'TOEFL ITP', 'Bahasa Inggris', 'Tes kemampuan bahasa Inggris institusional untuk persyaratan kelulusan, sidang, dan beasiswa.', 'Institutional English proficiency test for graduation, thesis defence and scholarship requirements.', 'Paper-based: Listening, Structure & Written Expression, Reading', '± 2 jam', 250000, 24, 'KTP/KTM, pas foto 3x4, bukti pembayaran.', 'ID/student card, 3x4 photo, payment proof.'],
    ['toefl-ibt', 'TOEFL-IBT', 'TOEFL iBT (persiapan)', 'Bahasa Inggris', 'Simulasi dan pendampingan pendaftaran TOEFL iBT resmi ETS.', 'Mock tests and registration assistance for the official ETS TOEFL iBT.', 'Reading, Listening, Speaking, Writing', '± 3 jam', 450000, 24, 'Identitas diri (paspor/KTP), akun ETS.', 'Valid ID (passport/ID card), ETS account.'],
    ['ielts', 'IELTS', 'IELTS (persiapan & simulasi)', 'Bahasa Inggris', 'Simulasi IELTS Academic dan pendampingan menuju ujian resmi.', 'IELTS Academic mock tests and guidance towards the official exam.', 'Listening, Reading, Writing, Speaking', '± 2 jam 45 menit', 400000, 24, 'Paspor/KTP.', 'Passport/ID card.'],
    ['toeic', 'TOEIC', 'TOEIC', 'Bahasa Inggris', 'Tes bahasa Inggris untuk dunia kerja dan industri.', 'English test for the workplace and industry.', 'Listening & Reading', '2 jam', 300000, 24, 'KTP/KTM.', 'ID/student card.'],
    ['jlpt', 'JLPT', 'JLPT (try-out)', 'Bahasa Jepang', 'Try-out JLPT level N5–N2 untuk persiapan ujian resmi.', 'JLPT N5–N2 try-outs to prepare for the official exam.', 'Moji-Goi-Bunpou, Dokkai, Choukai', '± 2 jam', 150000, 12, 'KTP/KTM.', 'ID/student card.'],
    ['hsk', 'HSK', 'HSK (try-out)', 'Bahasa Mandarin', 'Try-out HSK level 1–5.', 'HSK level 1–5 try-outs.', 'Mendengar, Membaca, Menulis', '± 2 jam', 150000, 12, 'KTP/KTM.', 'ID/student card.'],
    ['topik', 'TOPIK', 'TOPIK (try-out)', 'Bahasa Korea', 'Try-out TOPIK I dan II.', 'TOPIK I and II try-outs.', 'Mendengar, Membaca, Menulis', '± 2 jam', 150000, 12, 'KTP/KTM.', 'ID/student card.'],
    ['ukbi', 'UKBI', 'UKBI', 'Bahasa Indonesia', 'Uji Kemahiran Berbahasa Indonesia untuk mahasiswa asing dan kebutuhan profesional.', 'Indonesian Language Proficiency Test for international students and professionals.', 'Mendengarkan, Merespons Kaidah, Membaca, Menulis, Berbicara', '± 3 jam', 250000, 24, 'KTP/paspor.', 'ID card/passport.'],
    ['toafl', 'TOAFL', 'TOAFL / Tes Bahasa Arab', 'Bahasa Arab', 'Tes kemampuan bahasa Arab untuk persyaratan akademik.', 'Arabic proficiency test for academic requirements.', 'Mendengar, Struktur, Membaca', '± 2 jam', 200000, 24, 'KTP/KTM.', 'ID/student card.'],
  ];
  let i = 0;
  for (const [slug, code, name, cat, d_id, d_en, fmt, dur, fee, val, r_id, r_en] of tests) {
    await ensure('tests', 'slug', { slug, code, name, category: cat, description_id: d_id, description_en: d_en, format_text: fmt, duration_text: dur, fee, validity_months: val, requirements_id: r_id, requirements_en: r_en, sort: i++, published: true });
  }

  // ---- program
  const programs = [
    ['general-english', 'reguler', 'Bahasa Inggris', 'General English (A2–B1)', 'General English (A2–B1)', 'Penguatan empat keterampilan dasar untuk komunikasi akademik dan sehari-hari.', 'Four-skill foundation for academic and everyday communication.', 'A2–B1', '16 pertemuan', 32, 750000, false, 'Mahasiswa dan umum', 'Students and public', 'Potongan 50% bagi mahasiswa UIKA aktif.', '50% discount for active UIKA students.',
      ['Greetings & Introductions', 'Daily Routines', 'Describing People & Places', 'Past Experiences', 'Future Plans', 'Reading Short Texts', 'Listening Practice', 'Speaking Assessment']],
    ['bahasa-asing-kedua', 'reguler', 'Bahasa Jepang', 'Bahasa Asing Kedua: Jepang, Mandarin, Korea', 'Second Foreign Language: Japanese, Mandarin, Korean', 'Dasar bahasa asing kedua (level pemula) dengan budaya dan etika komunikasi.', 'Beginner second foreign language with culture and communication etiquette.', 'Pemula', '12 pertemuan', 24, 650000, true, 'Calon peserta magang luar negeri', 'Prospective overseas interns', 'Subsidi bagi peserta jalur magang luar negeri.', 'Subsidy for overseas-internship track participants.',
      ['Aksara/Huruf Dasar', 'Salam dan Perkenalan', 'Angka dan Waktu', 'Kalimat Dasar', 'Di Tempat Kerja', 'Percakapan Singkat']],
    ['bipa', 'reguler', 'Bahasa Indonesia', 'BIPA (Bahasa Indonesia bagi Penutur Asing)', 'BIPA (Indonesian for Foreign Speakers)', 'Bahasa Indonesia untuk mahasiswa dan profesional asing, level 1–3.', 'Indonesian for international students and professionals, levels 1–3.', 'BIPA 1–3', '20 pertemuan', 40, 900000, false, 'Penutur asing', 'Foreign speakers', 'Beasiswa mahasiswa pertukaran tersedia.', 'Scholarships available for exchange students.',
      ['Perkenalan Diri', 'Belanja dan Makanan', 'Transportasi', 'Kehidupan Kampus', 'Budaya Indonesia', 'Tata Bahasa Dasar']],
    ['persiapan-skor-kelulusan', 'intensif', 'Bahasa Inggris', 'Persiapan Skor Kelulusan (TOEFL ITP)', 'Graduation Score Preparation (TOEFL ITP)', 'Kelas intensif strategi dan latihan soal untuk mencapai skor syarat kelulusan.', 'Intensive strategy and practice classes to reach the graduation score requirement.', 'B1–B2', '8 pertemuan', 24, 500000, false, 'Mahasiswa tingkat akhir', 'Final-year students', 'Subsidi biaya tes bagi mahasiswa kurang mampu.', 'Test-fee subsidy for students in need.',
      ['Listening Strategy', 'Structure Drill', 'Reading Strategy', 'Full Try-out 1', 'Pembahasan', 'Full Try-out 2']],
    ['sidang-publikasi-ilmiah', 'intensif', 'Bahasa Inggris', 'English for Thesis Defence & Scientific Publication', 'English for Thesis Defence & Scientific Publication', 'Penulisan abstrak, presentasi sidang, dan penulisan artikel ilmiah berbahasa Inggris.', 'Abstract writing, defence presentation and English journal-article writing.', 'B2', '6 pertemuan', 18, 600000, true, 'Mahasiswa akhir dan dosen', 'Final-year students and lecturers', 'Tarif khusus dosen UIKA.', 'Special rate for UIKA lecturers.',
      ['Struktur Artikel Ilmiah', 'Menulis Abstrak', 'Academic Vocabulary', 'Presentasi Sidang', 'Peer Review', 'Revisi dan Etika Publikasi']],
    ['kelas-fakultas', 'khusus', 'Bahasa Inggris', 'Kelas Khusus Fakultas: English for Specific Purposes', 'Faculty Classes: English for Specific Purposes', 'Kelas bahasa kontekstual per fakultas (hukum, teknik, kesehatan, bisnis, dan lainnya).', 'Context-specific language classes per faculty (law, engineering, health, business and more).', 'B1–B2', 'Menyesuaikan', 24, null, false, 'Mahasiswa dan dosen per fakultas', 'Students and lecturers per faculty', 'Biaya ditentukan dengan fakultas.', 'Fee agreed with the faculty.',
      ['Analisis Kebutuhan', 'Istilah Bidang', 'Membaca Jurnal Bidang', 'Presentasi Profesional']],
  ];
  i = 0;
  for (const [slug, cat, lang, t_id, t_en, s_id, s_en, level, dur, hours, fee, track, tg_id, tg_en, sc_id, sc_en, mods] of programs) {
    const pid = await ensure('programs', 'slug', { slug, category: cat, language: lang, title_id: t_id, title_en: t_en, summary_id: s_id, summary_en: s_en, description_id: '<p>' + s_id + '</p>', description_en: '<p>' + s_en + '</p>', level, duration_text: dur, hours, fee, target_id: tg_id, target_en: tg_en, syllabus_id: '', syllabus_en: '', scholarship_id: sc_id, scholarship_en: sc_en, internship_track: track, sort: i++, published: true });
    const has = await one('SELECT 1 FROM modules WHERE program_id = $1', [pid]);
    if (!has) for (let k = 0; k < mods.length; k++) await query('INSERT INTO modules (program_id, seq, title_id, title_en) VALUES ($1,$2,$3,$3)', [pid, k + 1, mods[k]]);
  }

  // ---- rubrik bawaan
  const rubrics = [
    ['Speaking Dasar', 'Speaking', [['Fluency', 5], ['Pronunciation', 5], ['Vocabulary', 5], ['Grammar', 5]]],
    ['Writing Akademik', 'Writing', [['Content', 5], ['Organisation', 5], ['Language Use', 5], ['Mechanics', 5]]],
    ['Wawancara Kerja (Simulasi)', 'Wawancara', [['Kejelasan Jawaban', 5], ['Etika & Sikap', 5], ['Kosakata Bidang', 5], ['Kepercayaan Diri', 5]]],
  ];
  for (const [name, skill, crit] of rubrics) {
    if (!(await one('SELECT 1 FROM rubrics WHERE name = $1', [name]))) await query('INSERT INTO rubrics (name, skill, criteria) VALUES ($1,$2,$3)', [name, skill, JSON.stringify(crit.map(([n, m]) => ({ name: n, max: m })))]);
  }

  await seedQuestions();
  await seedFaqs();
  await seedGlossary();
  await seedResources();
  await seedPages();
}

async function seedQuestions() {
  if (await one('SELECT 1 FROM questions LIMIT 1')) return;
  // [bahasa, skill, level, soal, a, b, c, d, jawaban, pembahasan]
  const Q = [
    ['Bahasa Inggris', 'Grammar', 'A1', 'She ___ a student.', 'am', 'is', 'are', 'be', 'b', 'Subjek "she" memakai "is".'],
    ['Bahasa Inggris', 'Grammar', 'A1', 'We ___ from Indonesia.', 'is', 'am', 'are', 'be', 'c', 'Subjek "we" memakai "are".'],
    ['Bahasa Inggris', 'Vocabulary', 'A1', 'The opposite of "big" is ___.', 'small', 'tall', 'long', 'fast', 'a', 'Antonim big adalah small.'],
    ['Bahasa Inggris', 'Grammar', 'A2', 'I ___ to the market yesterday.', 'go', 'goes', 'went', 'going', 'c', 'Past simple dari go adalah went.'],
    ['Bahasa Inggris', 'Grammar', 'A2', 'There ___ two books on the table.', 'is', 'are', 'am', 'be', 'b', 'Jamak memakai "are".'],
    ['Bahasa Inggris', 'Vocabulary', 'A2', 'You use a ___ to cut paper.', 'spoon', 'pair of scissors', 'brush', 'plate', 'b', 'Gunting = scissors.'],
    ['Bahasa Inggris', 'Grammar', 'B1', 'If it rains tomorrow, we ___ at home.', 'stay', 'will stay', 'stayed', 'would stay', 'b', 'First conditional: if + present, will + verb.'],
    ['Bahasa Inggris', 'Grammar', 'B1', 'She has lived here ___ 2019.', 'for', 'since', 'during', 'from', 'b', '"Since" untuk titik waktu awal.'],
    ['Bahasa Inggris', 'Reading', 'B1', '"Reluctant" most nearly means ___.', 'eager', 'unwilling', 'careful', 'angry', 'b', 'Reluctant = enggan/unwilling.'],
    ['Bahasa Inggris', 'Grammar', 'B1', 'The report ___ by the manager yesterday.', 'wrote', 'was written', 'is writing', 'has wrote', 'b', 'Pasif lampau: was + V3.'],
    ['Bahasa Inggris', 'Grammar', 'B2', 'Had I known about the delay, I ___ earlier.', 'would leave', 'would have left', 'will leave', 'left', 'b', 'Third conditional (inversi): would have + V3.'],
    ['Bahasa Inggris', 'Vocabulary', 'B2', 'The committee decided to ___ the proposal until more data was available.', 'defer', 'deter', 'defend', 'define', 'a', 'Defer = menunda.'],
    ['Bahasa Inggris', 'Reading', 'B2', '"Despite the setbacks, the project was completed on time." Which is TRUE?', 'There were no problems', 'The project was late', 'There were problems but it finished on time', 'The project was cancelled', 'c', '"Despite" menunjukkan kontras.'],
    ['Bahasa Inggris', 'Grammar', 'B2', 'Neither the students nor the teacher ___ aware of the change.', 'were', 'was', 'are', 'be', 'b', 'Verba mengikuti subjek terdekat (teacher).'],
    ['Bahasa Inggris', 'Grammar', 'C1', 'Not only ___ the deadline, but they also exceeded expectations.', 'they met', 'did they meet', 'they did meet', 'met they', 'b', 'Inversi setelah "Not only".'],
    ['Bahasa Inggris', 'Vocabulary', 'C1', 'His argument was so ___ that nobody could refute it.', 'cogent', 'cognate', 'coherent-less', 'cursory', 'a', 'Cogent = meyakinkan.'],
    ['Bahasa Inggris', 'Reading', 'C1', 'The phrase "a double-edged sword" suggests something that ___.', 'is sharp', 'has both benefits and risks', 'is very old', 'is useless', 'b', 'Idiom: untung dan risiko sekaligus.'],
    ['Bahasa Inggris', 'Grammar', 'A2', 'He is ___ than his brother.', 'tall', 'taller', 'tallest', 'more tall', 'b', 'Komparatif: taller.'],
    ['Bahasa Inggris', 'Vocabulary', 'B1', 'To "postpone" a meeting means to ___ it.', 'cancel', 'delay', 'start', 'record', 'b', 'Postpone = menunda.'],
    ['Bahasa Inggris', 'Grammar', 'B1', 'I don’t mind ___ early.', 'to get up', 'get up', 'getting up', 'got up', 'c', '"Mind" diikuti gerund.'],
    ['Bahasa Jepang', 'Kosakata', 'A1', '「ありがとう」の意味は?', 'Maaf', 'Terima kasih', 'Selamat pagi', 'Sampai jumpa', 'b', 'Arigatou = terima kasih.'],
    ['Bahasa Jepang', 'Tata Bahasa', 'A1', 'わたし___がくせいです。', 'を', 'は', 'に', 'で', 'b', 'Partikel pokok kalimat: は (wa).'],
    ['Bahasa Jepang', 'Kosakata', 'A2', '「みず」は apa?', 'Api', 'Air', 'Tanah', 'Angin', 'b', 'Mizu = air.'],
    ['Bahasa Mandarin', 'Kosakata', 'A1', '"你好" artinya?', 'Terima kasih', 'Halo', 'Maaf', 'Selamat tinggal', 'b', 'Nǐ hǎo = halo.'],
    ['Bahasa Mandarin', 'Kosakata', 'A1', '"谢谢" dibaca?', 'xièxie', 'zàijiàn', 'duìbuqǐ', 'qǐngwèn', 'a', 'Xièxie = terima kasih.'],
    ['Bahasa Mandarin', 'Tata Bahasa', 'A2', 'Kata tanya "apa" dalam Mandarin adalah?', '谁', '什么', '哪里', '为什么', 'b', 'Shénme = apa.'],
  ];
  for (const q of Q) await query(`INSERT INTO questions (language, skill, level, question, opt_a, opt_b, opt_c, opt_d, answer, explanation, use_for) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'keduanya')`, q);
}

async function seedFaqs() {
  if (await one('SELECT 1 FROM faqs LIMIT 1')) return;
  const F = [
    ['Sertifikasi', 'Bagaimana cara mendaftar ujian TOEFL ITP?', 'How do I register for TOEFL ITP?', 'Buka menu Sertifikasi → Jadwal & Kuota Ujian, pilih sesi yang masih tersedia, lalu isi formulir pendaftaran. Anda akan mendapat kode pendaftaran.', 'Open Certification → Exam Schedule & Quota, choose an available session and complete the registration form. You will receive a registration code.'],
    ['Sertifikasi', 'Berapa lama sertifikat berlaku?', 'How long is a certificate valid?', 'Masa berlaku mengikuti jenis tes (umumnya 12–24 bulan) dan tercantum pada sertifikat serta halaman verifikasi.', 'Validity depends on the test (typically 12–24 months) and is shown on the certificate and the verification page.'],
    ['Sertifikasi', 'Bagaimana pihak lain memverifikasi sertifikat saya?', 'How can others verify my certificate?', 'Masukkan kode atau pindai QR pada halaman Cek Kelulusan & Validasi Sertifikat.', 'Enter the code or scan the QR on the Pass Check & Certificate Validation page.'],
    ['Pelatihan', 'Apakah mahasiswa UIKA mendapat potongan biaya?', 'Do UIKA students get a fee discount?', 'Ya, tergantung program. Lihat halaman Biaya, Beasiswa & Skema Subsidi.', 'Yes, depending on the programme. See the Fees, Scholarships & Subsidy page.'],
    ['Pelatihan', 'Bagaimana jika saya berhalangan hadir?', 'What if I cannot attend a session?', 'Ajukan izin kepada instruktur. Kehadiran minimal 75% diperlukan untuk dinyatakan lulus.', 'Inform your instructor. At least 75% attendance is required to pass.'],
    ['Magang', 'Apakah UPB membantu mencarikan tempat magang?', 'Does UPB help find internship placements?', 'UPB menyiapkan kemampuan bahasa dan dokumen. Penempatan dikoordinasikan dengan unit kerja sama kampus.', 'UPB prepares your language skills and documents. Placement is coordinated with the campus international office.'],
    ['Layanan', 'Bagaimana mengajukan surat keterangan atau legalisir?', 'How do I request a letter or legalisation?', 'Gunakan formulir pada menu Layanan & Bantuan → Pengajuan Surat Keterangan & Legalisir, lalu simpan kode tiket Anda.', 'Use the form under Services & Help → Letter & Legalisation Request and keep your ticket code.'],
    ['Layanan', 'Apakah tersedia akomodasi bagi peserta disabilitas?', 'Are accommodations available for participants with disabilities?', 'Tersedia. Ajukan kebutuhan Anda melalui halaman Layanan Aksesibilitas minimal 5 hari kerja sebelum kegiatan.', 'Yes. Submit your needs on the Accessibility Services page at least 5 working days beforehand.'],
  ];
  let k = 0;
  for (const [cat, qi, qe, ai, ae] of F) await query('INSERT INTO faqs (category, q_id, q_en, a_id, a_en, sort) VALUES ($1,$2,$3,$4,$5,$6)', [cat, qi, qe, ai, ae, k++]);
}

async function seedGlossary() {
  if (await one('SELECT 1 FROM glossary LIMIT 1')) return;
  const G = [
    ['abstrak', 'abstract', 'Ringkasan singkat sebuah karya ilmiah.', 'A short summary of a scholarly work.', 'akademik', 'Penulisan ilmiah'],
    ['daftar pustaka', 'bibliography / references', 'Daftar sumber yang dirujuk dalam karya tulis.', 'List of sources cited in a text.', 'akademik', 'Penulisan ilmiah'],
    ['kajian pustaka', 'literature review', 'Telaah terhadap penelitian terdahulu.', 'A review of previous research.', 'akademik', 'Penelitian'],
    ['metodologi penelitian', 'research methodology', 'Cara dan prosedur penelitian dilakukan.', 'The methods and procedures of research.', 'akademik', 'Penelitian'],
    ['hipotesis', 'hypothesis', 'Dugaan sementara yang diuji.', 'A tentative proposition to be tested.', 'akademik', 'Penelitian'],
    ['sidang skripsi', 'thesis defence', 'Ujian lisan atas skripsi.', 'Oral examination of a thesis.', 'akademik', 'Kampus'],
    ['dosen pembimbing', 'supervisor', 'Dosen yang membimbing penulisan tugas akhir.', 'Lecturer who guides a final project.', 'akademik', 'Kampus'],
    ['jurnal terindeks', 'indexed journal', 'Jurnal yang terdaftar pada basis data bereputasi.', 'A journal listed in a reputable database.', 'akademik', 'Publikasi'],
    ['surat lamaran', 'cover letter', 'Surat yang menyertai CV saat melamar kerja.', 'Letter accompanying a CV when applying.', 'industri', 'Rekrutmen'],
    ['riwayat hidup', 'curriculum vitae (CV)', 'Dokumen ringkasan pendidikan dan pengalaman.', 'A summary of education and experience.', 'industri', 'Rekrutmen'],
    ['wawancara kerja', 'job interview', 'Pertemuan penilaian calon karyawan.', 'A meeting to assess a candidate.', 'industri', 'Rekrutmen'],
    ['masa percobaan', 'probation period', 'Periode awal penilaian karyawan baru.', 'Initial evaluation period for a new employee.', 'industri', 'Ketenagakerjaan'],
    ['kontrak kerja', 'employment contract', 'Perjanjian tertulis antara pemberi dan penerima kerja.', 'Written agreement between employer and employee.', 'industri', 'Ketenagakerjaan'],
    ['tenggat waktu', 'deadline', 'Batas akhir penyelesaian pekerjaan.', 'The final time limit for finishing work.', 'industri', 'Manajemen'],
    ['rapat', 'meeting', 'Pertemuan untuk membahas suatu hal.', 'A gathering to discuss matters.', 'industri', 'Manajemen'],
    ['laporan kemajuan', 'progress report', 'Laporan perkembangan pekerjaan.', 'A report on work progress.', 'industri', 'Manajemen'],
    ['keselamatan kerja', 'occupational safety', 'Upaya melindungi pekerja dari risiko kerja.', 'Efforts to protect workers from hazards.', 'industri', 'K3'],
    ['lintas budaya', 'cross-cultural', 'Menyangkut interaksi antarbudaya.', 'Relating to interaction between cultures.', 'industri', 'Komunikasi'],
    ['magang', 'internship', 'Pengalaman kerja terbimbing bagi mahasiswa.', 'Supervised work experience for students.', 'industri', 'Magang'],
    ['surat keterangan magang', 'internship certificate', 'Surat resmi penyelesaian magang.', 'Official letter of internship completion.', 'industri', 'Magang'],
  ];
  for (const g of G) await query('INSERT INTO glossary (term_id, term_en, definition_id, definition_en, domain, field_name) VALUES ($1,$2,$3,$4,$5,$6)', g);
}

async function seedResources() {
  if (await one(`SELECT 1 FROM resources WHERE kind = 'alat' LIMIT 1`)) return;
  const A = [
    ['Anki', 'Anki', 'Kartu hafalan berulang (spaced repetition) untuk kosakata.', 'Spaced-repetition flashcards for vocabulary.', 'https://apps.ankiweb.net', null],
    ['Zotero', 'Zotero', 'Pengelola referensi untuk penulisan ilmiah.', 'Reference manager for academic writing.', 'https://www.zotero.org', 'Bahasa Inggris'],
    ['LanguageTool', 'LanguageTool', 'Pemeriksa tata bahasa multibahasa.', 'Multilingual grammar checker.', 'https://languagetool.org', 'Bahasa Inggris'],
    ['Forvo', 'Forvo', 'Kamus pelafalan oleh penutur asli.', 'Pronunciation dictionary by native speakers.', 'https://forvo.com', null],
    ['Cambridge Dictionary', 'Cambridge Dictionary', 'Kamus Inggris dengan contoh kalimat.', 'English dictionary with example sentences.', 'https://dictionary.cambridge.org', 'Bahasa Inggris'],
    ['Jisho', 'Jisho', 'Kamus Jepang–Inggris.', 'Japanese–English dictionary.', 'https://jisho.org', 'Bahasa Jepang'],
    ['KBBI Daring', 'KBBI Online', 'Kamus Besar Bahasa Indonesia.', 'Indonesian language dictionary.', 'https://kbbi.kemdikbud.go.id', 'Bahasa Indonesia'],
  ];
  let k = 0;
  for (const [t_id, t_en, d_id, d_en, url, lang] of A) await query(`INSERT INTO resources (kind, title_id, title_en, description_id, description_en, url, language, sort) VALUES ('alat',$1,$2,$3,$4,$5,$6,$7)`, [t_id, t_en, d_id, d_en, url, lang, k++]);
}

// halaman CMS (isi contoh; ubah dari admin)
async function seedPages() {
  const L = (items) => '<ul>' + items.map((x) => `<li>${x}</li>`).join('') + '</ul>';
  const P = [
    ['profil/visi-misi-dan-tata-kelola', 'Profil', 'Visi, Misi & Tata Kelola', 'Vision, Mission & Governance', 'Arah dan cara kerja UPB.', 'Direction and working principles of UPB.',
      '<h2>Visi</h2><p>Menjadi unit layanan bahasa yang terpercaya dan unggul dalam sertifikasi, pelatihan, dan persiapan global sivitas akademika.</p><h2>Misi</h2>' + L(['Menyelenggarakan tes dan sertifikasi bahasa yang kredibel.', 'Menyelenggarakan pelatihan bahasa yang terukur.', 'Menyiapkan kompetensi bahasa dan lintas budaya untuk magang dan studi luar negeri.', 'Menjamin integritas akademik dan perlindungan data peserta.']) + '<h2>Tata Kelola</h2><p>UPB berada di bawah pimpinan universitas dan dikelola oleh kepala unit dibantu koordinator sertifikasi, pelatihan, dan layanan.</p>',
      '<h2>Vision</h2><p>To be a trusted, leading language services unit in certification, training and global preparation for the academic community.</p><h2>Mission</h2>' + L(['Run credible language tests and certification.', 'Deliver measurable language training.', 'Prepare language and cross-cultural competence for internships and study abroad.', 'Safeguard academic integrity and participant data.']) + '<h2>Governance</h2><p>UPB reports to the university leadership and is run by a head of unit assisted by coordinators for certification, training and services.</p>'],
    ['profil/struktur-organisasi-dan-tim-pengajar', 'Profil', 'Struktur Organisasi & Tim Pengajar', 'Organisation & Teaching Team', 'Pimpinan, staf, dan pengajar UPB.', 'UPB leadership, staff and instructors.', '<p>Berikut susunan pimpinan, staf, dan tim pengajar UPB.</p>', '<p>Below are UPB’s leadership, staff and teaching team.</p>'],
    ['profil/fasilitas-dan-laboratorium-bahasa', 'Profil', 'Fasilitas & Laboratorium Bahasa', 'Facilities & Language Laboratories', 'Ruang tes, laboratorium, dan fasilitas pendukung.', 'Test rooms, laboratories and supporting facilities.', '<p>UPB menyediakan ruang dan peralatan untuk tes, pelatihan, dan simulasi.</p>', '<p>UPB provides rooms and equipment for tests, training and simulations.</p>'],
    ['profil/akreditasi-dan-standar-mutu', 'Profil', 'Akreditasi & Standar Mutu', 'Accreditation & Quality Standards', 'Standar mutu layanan dan kerja sama penyelenggara tes.', 'Service quality standards and test-provider partnerships.', '<h2>Standar Mutu</h2>' + L(['Prosedur ujian tertulis dan diaudit berkala.', 'Soal dijaga kerahasiaannya.', 'Skor dan sertifikat dapat diverifikasi publik.', 'Survei kepuasan peserta setiap batch.']) + '<p><em>Contoh: sesuaikan dengan akreditasi dan lisensi resmi UPB.</em></p>', '<h2>Quality Standards</h2>' + L(['Written, periodically audited exam procedures.', 'Confidential question banks.', 'Publicly verifiable scores and certificates.', 'Participant satisfaction survey every batch.']) + '<p><em>Sample: adjust to UPB’s official accreditation and licences.</em></p>'],
    ['profil/kebijakan-privasi-dan-integritas-akademik', 'Profil', 'Kebijakan Privasi & Integritas Akademik', 'Privacy & Academic Integrity Policy', 'Perlindungan data pribadi dan aturan kejujuran akademik.', 'Personal-data protection and academic honesty rules.',
      '<h2>Data Pribadi</h2><p>Data yang Anda kirim hanya dipakai untuk layanan UPB (pendaftaran, penilaian, sertifikasi). Data tidak dijual atau dibagikan kepada pihak ketiga tanpa dasar hukum atau persetujuan Anda.</p><h2>Tampilan Publik</h2><p>Nama, skor, atau cerita Anda hanya ditampilkan di situs bila Anda memberi persetujuan, dan Anda dapat meminta penarikan kapan saja.</p><h2>Integritas Akademik</h2><p>Kecurangan saat ujian (joki, contekan, alat bantu terlarang) berakibat pembatalan hasil dan pencabutan sertifikat.</p>',
      '<h2>Personal Data</h2><p>Data you submit is used only for UPB services (registration, assessment, certification). It is not sold or shared with third parties without a legal basis or your consent.</p><h2>Public Display</h2><p>Your name, score or story is shown on the site only with your consent, and you may withdraw it at any time.</p><h2>Academic Integrity</h2><p>Cheating during exams (impersonation, crib notes, prohibited aids) results in cancelled results and revoked certificates.</p>'],
    ['sertifikasi/panduan-pendaftaran-dan-persyaratan', 'Sertifikasi', 'Panduan Pendaftaran & Persyaratan', 'Registration Guide & Requirements', 'Langkah mendaftar ujian dan persyaratan per tes.', 'How to register and requirements per test.',
      '<ol><li>Pilih tes dan sesi pada <a href="/sertifikasi/jadwal-dan-kuota-ujian">Jadwal & Kuota Ujian</a>.</li><li>Isi formulir dan simpan kode pendaftaran.</li><li>Lakukan pembayaran sesuai petunjuk, lalu tunggu konfirmasi.</li><li>Hadir 30 menit sebelum ujian membawa identitas.</li><li>Hasil dan sertifikat dapat diverifikasi lewat kode/QR.</li></ol>',
      '<ol><li>Choose a test and session on <a href="/sertifikasi/jadwal-dan-kuota-ujian">Exam Schedule & Quota</a>.</li><li>Fill in the form and keep your registration code.</li><li>Pay as instructed, then wait for confirmation.</li><li>Arrive 30 minutes early with your ID.</li><li>Results and certificates can be verified by code/QR.</li></ol>'],
    ['pelatihan/biaya-beasiswa-dan-skema-subsidi', 'Pelatihan', 'Biaya, Beasiswa & Skema Subsidi', 'Fees, Scholarships & Subsidy Schemes', 'Rincian biaya dan bantuan.', 'Fee details and assistance.', '<p>Biaya di bawah ini adalah contoh dan dapat berubah. Ajukan subsidi melalui <a href="/layanan-dan-bantuan/kontak-dan-tiket-bantuan">tiket bantuan</a>.</p>', '<p>The fees below are samples and may change. Apply for subsidy through a <a href="/layanan-dan-bantuan/kontak-dan-tiket-bantuan">help ticket</a>.</p>'],
    ['magang-luar-negeri/alur-persiapan-bahasa', 'Magang', 'Alur Persiapan Bahasa', 'Language Preparation Pathway', 'Dari tes awal hingga siap berangkat.', 'From placement to departure-ready.',
      '<ol><li><strong>Placement test</strong> untuk memetakan level.</li><li><strong>Pelatihan</strong> sesuai negara tujuan.</li><li><strong>Bootcamp</strong> komunikasi kerja.</li><li><strong>Simulasi wawancara</strong> dan etika lintas budaya.</li><li><strong>Tes resmi</strong> (TOEFL/IELTS/JLPT/dll.) dan dokumen.</li></ol>',
      '<ol><li><strong>Placement test</strong> to map your level.</li><li><strong>Training</strong> for your destination.</li><li><strong>Bootcamp</strong> in workplace communication.</li><li><strong>Interview simulation</strong> and cross-cultural etiquette.</li><li><strong>Official test</strong> (TOEFL/IELTS/JLPT etc.) and documents.</li></ol>'],
    ['magang-luar-negeri/bootcamp-bahasa-dan-komunikasi-kerja', 'Magang', 'Bootcamp Bahasa & Komunikasi Kerja', 'Language & Workplace Communication Bootcamp', 'Latihan intensif komunikasi di tempat kerja.', 'Intensive workplace communication practice.', '<p>Bootcamp melatih email profesional, rapat, presentasi, dan percakapan sehari-hari di tempat kerja.</p>', '<p>The bootcamp trains professional email, meetings, presentations and everyday workplace conversation.</p>'],
    ['magang-luar-negeri/simulasi-wawancara-dan-etika-lintas-budaya', 'Magang', 'Simulasi Wawancara & Etika Lintas Budaya', 'Interview Simulation & Cross-Cultural Etiquette', 'Berlatih wawancara dan memahami etika kerja negara tujuan.', 'Practise interviews and learn destination work etiquette.', '<p>Simulasi dinilai dengan rubrik wawancara dan mencakup umpan balik tertulis.</p>', '<p>Simulations are scored with an interview rubric and include written feedback.</p>'],
    ['magang-luar-negeri/dokumen-dan-terminologi-bidang', 'Magang', 'Dokumen & Terminologi Bidang', 'Documents & Field Terminology', 'CV, surat lamaran, dan istilah dunia kerja.', 'CV, cover letters and workplace terminology.', '<p>Siapkan CV, surat lamaran, dan dokumen pendukung dalam bahasa tujuan. Pelajari istilah bidang Anda.</p>', '<p>Prepare your CV, cover letter and supporting documents in the target language. Learn terminology for your field.</p>'],
  ];
  let k = 0;
  for (const [slug, section, t_id, t_en, s_id, s_en, b_id, b_en] of P) {
    if (await one('SELECT 1 FROM pages WHERE slug = $1', [slug])) continue;
    await query('INSERT INTO pages (slug, section, title_id, title_en, summary_id, summary_en, body_id, body_en, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [slug, section, t_id, t_en, s_id, s_en, b_id, b_en, k++]);
  }
  const A = 'layanan-dan-bantuan/layanan-aksesibilitas-disabilitas';
  if (!(await one('SELECT 1 FROM pages WHERE slug = $1', [A]))) {
    await query('INSERT INTO pages (slug, section, title_id, title_en, body_id, body_en) VALUES ($1,$2,$3,$4,$5,$6)', [A, 'Layanan', 'Layanan Aksesibilitas Disabilitas', 'Disability Accessibility Services',
      '<p>UPB berkomitmen agar semua peserta dapat mengikuti layanan secara setara. Kami dapat menyediakan waktu tambahan, materi aksesibel, juru bahasa isyarat/teks, dan penyesuaian ruangan.</p><p>Isi formulir di samping minimal 5 hari kerja sebelum kegiatan.</p>',
      '<p>UPB is committed to equal participation. We can provide extra time, accessible materials, sign/caption interpretation and room adjustments.</p><p>Submit the form at least 5 working days before the activity.</p>']);
  }
}

async function main() {
  await baseSeed();
  const email = (process.env.ADMIN_EMAIL || 'admin@uika-bogor.ac.id').toLowerCase();
  if (!(await one('SELECT 1 FROM users WHERE lower(email) = $1', [email]))) {
    const pw = process.env.ADMIN_PASSWORD || randomPassword();
    await query(`INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,'admin')`, ['Administrator UPB', email, await bcrypt.hash(pw, 11)]);
    console.log(`[seed] akun admin dibuat: ${email}${process.env.ADMIN_PASSWORD ? ' (kata sandi dari .env)' : '  kata sandi: ' + pw + '   <-- catat & ganti segera'}`);
  }
  if (DEMO) await require('./seed-demo')();
  console.log('[seed] selesai' + (DEMO ? ' (+ data contoh)' : '') + '.');
  await pool.end();
}
main().catch((e) => { console.error('[seed] gagal:', e); process.exit(1); });
