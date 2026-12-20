// Konfigurasi semua resource yang dikelola lewat Admin CMS.
const util = require('../util');
const settings = require('../settings');
const { one } = require('../db');

const F = (name, label, type = 'text', o = {}) => ({ name, label, type, ...o });
const C = (key, label, type = 'text', o = {}) => ({ key, label, type, ...o });
const now = (values) => { values.updated_at = new Date(); };
const PUB = F('published', 'Tampilkan di situs', 'checkbox', { default: true });
const SORT = F('sort', 'Urutan', 'number', { default: 0, help: 'Angka kecil tampil lebih dulu.' });

const ROLES = [['admin', 'Admin UPB'], ['instruktur', 'Instruktur'], ['peserta', 'Peserta'], ['mitra', 'Mitra / Fakultas']];
const LANGS = ['Bahasa Inggris', 'Bahasa Jepang', 'Bahasa Mandarin', 'Bahasa Korea', 'Bahasa Arab', 'Bahasa Indonesia', 'Bahasa Jerman', 'Bahasa Prancis'];
const FAC = { type: 'fk', ref: { table: 'faculties', label: 'name_id' } };
const COHORT = { type: 'fk', ref: { table: 'cohorts', label: 'name', order: 'year DESC NULLS LAST, name' } };
const PROGRAM = { type: 'fk', ref: { table: 'programs', label: 'title_id', order: 'title_id' } };
const TEST = { type: 'fk', ref: { table: 'tests', label: 'name', order: 'name' } };
const USERS = (extra = '') => ({ type: 'fk', ref: { table: 'users', label: "name || ' (' || email || ')'", order: 'name', where: extra || undefined } });

const R = {};

// ---------------------------------------------------------------- SITUS
R.settings = {
  group: 'Situs', label: 'Pengaturan Situs', singular: 'Pengaturan', table: 'settings', pk: 'key', orderBy: 't.key',
  search: ['t.key', 't.value_id'], noDelete: false,
  list: [C('key', 'Kunci'), C('value_id', 'Nilai (ID)', 'trunc'), C('value_en', 'Nilai (EN)', 'trunc')],
  fields: [F('key', 'Kunci', 'text', { required: true, readonlyOnEdit: true, help: 'mis. address, email, phone, whatsapp, hero_title, hero_subtitle, footer_about' }),
    F('value_id', 'Nilai (ID)', 'textarea'), F('value_en', 'Nilai (EN)', 'textarea')],
  after: () => settings.clear(),
};
R.pages = {
  group: 'Situs', label: 'Halaman (Profil, Panduan, dll.)', singular: 'Halaman', table: 'pages', orderBy: 't.slug', search: ['t.slug', 't.title_id', 't.title_en'],
  list: [C('slug', 'Alamat'), C('title_id', 'Judul'), C('updated_at', 'Diubah', 'datetime'), C('published', 'Tampil', 'bool')],
  fields: [F('slug', 'Alamat (slug)', 'slug', { required: true, allowSlash: true, help: 'Harus sama dengan alamat di sitemap tanpa "/" depan, mis. profil/visi-misi-dan-tata-kelola' }),
    F('section', 'Bagian'), F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'),
    F('summary_id', 'Ringkasan (ID)', 'textarea', { rows: 2 }), F('summary_en', 'Ringkasan (EN)', 'textarea', { rows: 2 }),
    F('body_id', 'Isi (ID)', 'html', { help: 'HTML diperbolehkan (h2, h3, p, ul, ol, table, a, img). Skrip dibuang otomatis.' }),
    F('body_en', 'Isi (EN)', 'html'), F('image', 'Gambar sampul', 'image'), SORT, PUB],
  before: (v) => now(v),
};
R.staff = {
  group: 'Situs', label: 'Pimpinan, Staf & Pengajar', singular: 'Staf', table: 'staff', orderBy: `CASE t.kind WHEN 'pimpinan' THEN 0 WHEN 'staf' THEN 1 ELSE 2 END, t.sort, t.name`, search: ['t.name', 't.position_id'],
  list: [C('name', 'Nama'), C('kind', 'Kelompok', 'badge'), C('position_id', 'Jabatan'), C('languages', 'Bahasa'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'kind', label: 'Kelompok', options: [['pimpinan', 'Pimpinan'], ['staf', 'Staf'], ['pengajar', 'Pengajar']] }],
  fields: [F('name', 'Nama (beserta gelar)', 'text', { required: true }), F('kind', 'Kelompok', 'select', { required: true, default: 'pengajar', options: [['pimpinan', 'Pimpinan'], ['staf', 'Staf'], ['pengajar', 'Pengajar']] }),
    F('position_id', 'Jabatan (ID)'), F('position_en', 'Jabatan (EN)'), F('languages', 'Bahasa yang diampu'), F('photo', 'Foto', 'image'),
    F('bio_id', 'Profil singkat (ID)', 'textarea', { rows: 3 }), F('bio_en', 'Profil singkat (EN)', 'textarea', { rows: 3 }), SORT, PUB],
};
R.facilities = {
  group: 'Situs', label: 'Fasilitas & Laboratorium', singular: 'Fasilitas', table: 'facilities', orderBy: 't.sort, t.id', search: ['t.name_id'],
  list: [C('name_id', 'Nama'), C('capacity', 'Kapasitas'), C('published', 'Tampil', 'bool')],
  fields: [F('name_id', 'Nama (ID)', 'text', { required: true }), F('name_en', 'Nama (EN)'), F('description_id', 'Deskripsi (ID)', 'textarea', { rows: 3 }), F('description_en', 'Deskripsi (EN)', 'textarea', { rows: 3 }),
    F('capacity', 'Kapasitas (orang)', 'number'), F('photo', 'Foto', 'image'), SORT, PUB],
};
R.faculties = {
  group: 'Situs', label: 'Fakultas / Unit', singular: 'Fakultas', table: 'faculties', orderBy: 't.id', search: ['t.name_id', 't.code'],
  list: [C('code', 'Kode'), C('name_id', 'Nama (ID)'), C('name_en', 'Nama (EN)')],
  fields: [F('code', 'Kode'), F('name_id', 'Nama (ID)', 'text', { required: true }), F('name_en', 'Nama (EN)')],
};

// ---------------------------------------------------------------- SERTIFIKASI
R.tests = {
  group: 'Sertifikasi', label: 'Katalog Tes', singular: 'Tes', table: 'tests', orderBy: 't.category, t.sort, t.name', search: ['t.name', 't.category', 't.code'],
  list: [C('name', 'Tes'), C('category', 'Kategori'), C('fee', 'Biaya', 'money'), C('published', 'Tampil', 'bool')],
  fields: [F('name', 'Nama tes', 'text', { required: true }), F('slug', 'Slug', 'slug', { required: true, from: 'name' }), F('code', 'Kode singkat'),
    F('category', 'Kategori', 'text', { required: true, list: LANGS, help: 'mis. Bahasa Inggris, Bahasa Jepang' }),
    F('description_id', 'Deskripsi (ID)', 'textarea'), F('description_en', 'Deskripsi (EN)', 'textarea'),
    F('format_text', 'Format tes'), F('duration_text', 'Durasi'), F('fee', 'Biaya (Rp)', 'number'), F('validity_months', 'Masa berlaku sertifikat (bulan)', 'number'),
    F('requirements_id', 'Persyaratan (ID)', 'textarea'), F('requirements_en', 'Persyaratan (EN)', 'textarea'), SORT, PUB],
};
R.exam_sessions = {
  group: 'Sertifikasi', label: 'Sesi Ujian & Kuota', singular: 'Sesi ujian', table: 'exam_sessions',
  from: 'exam_sessions t JOIN tests x ON x.id = t.test_id',
  select: `t.*, x.name AS test_name, (SELECT count(*) FROM exam_registrations r WHERE r.session_id = t.id AND r.status <> 'cancelled')::int AS registered`,
  orderBy: 't.exam_date DESC, t.id DESC', search: ['x.name', 't.location'],
  list: [C('test_name', 'Tes'), C('exam_date', 'Tanggal', 'date'), C('location', 'Lokasi'), C('registered', 'Terdaftar', 'quota'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: [['open', 'Dibuka'], ['closed', 'Ditutup'], ['done', 'Selesai']] }],
  fields: [F('test_id', 'Tes', 'fk', { ...TEST, required: true }), F('exam_date', 'Tanggal ujian', 'date', { required: true }), F('start_time', 'Jam mulai', 'time'), F('location', 'Lokasi'),
    F('mode', 'Moda', 'select', { required: true, default: 'offline', options: [['offline', 'Tatap muka'], ['online', 'Daring']] }), F('quota', 'Kuota', 'number', { required: true, default: 30 }),
    F('reg_deadline', 'Batas pendaftaran', 'date'), F('fee', 'Biaya sesi (Rp)', 'number'),
    F('status', 'Status', 'select', { required: true, default: 'open', options: [['open', 'Dibuka'], ['closed', 'Ditutup'], ['done', 'Selesai']] }), F('notes', 'Catatan', 'textarea', { rows: 2 })],
};
R.exam_registrations = {
  group: 'Sertifikasi', label: 'Pendaftar Ujian', singular: 'Pendaftar', table: 'exam_registrations',
  from: 'exam_registrations t JOIN exam_sessions s ON s.id = t.session_id JOIN tests x ON x.id = s.test_id',
  select: 't.*, x.name AS test_name, s.exam_date', orderBy: 't.created_at DESC', search: ['t.name', 't.email', 't.reg_code', 't.nim', 'x.name'],
  list: [C('reg_code', 'Kode'), C('name', 'Nama'), C('test_name', 'Tes'), C('exam_date', 'Tanggal', 'date'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: [['pending', 'Menunggu'], ['confirmed', 'Dikonfirmasi'], ['attended', 'Hadir'], ['cancelled', 'Batal']] }],
  rowActions: [{ label: 'Terbitkan sertifikat', href: (r, base) => `${base}/sertifikat/terbitkan?reg=${r.id}`, when: (r) => r.status === 'attended' || r.status === 'confirmed' }],
  fields: [F('session_id', 'Sesi ujian', 'fk', { required: true, type: 'fk', ref: { from: 'exam_sessions s JOIN tests x ON x.id = s.test_id', value: 's.id', label: "x.name || ' · ' || s.exam_date::text", order: 's.exam_date DESC' } }),
    F('name', 'Nama', 'text', { required: true }), F('email', 'Email', 'email', { required: true }), F('phone', 'Telepon'), F('nim', 'NIM / No. identitas'), F('faculty_id', 'Fakultas', 'fk', FAC), F('institution', 'Institusi'),
    F('status', 'Status', 'select', { required: true, default: 'pending', options: [['pending', 'Menunggu'], ['confirmed', 'Dikonfirmasi'], ['attended', 'Hadir'], ['cancelled', 'Batal']] })],
  before: (v, c) => { if (c.isCreate) v.reg_code = util.randomCode(8, 'UPB'); },
};
R.certificates = {
  group: 'Sertifikasi', label: 'Sertifikat', singular: 'Sertifikat', table: 'certificates', orderBy: 't.created_at DESC', search: ['t.code', 't.holder_name', 't.nim', 't.test_name'],
  list: [C('code', 'Kode', 'code'), C('holder_name', 'Pemegang'), C('test_name', 'Tes'), C('score', 'Skor'), C('issued_date', 'Terbit', 'date'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: [['valid', 'Valid'], ['revoked', 'Dicabut']] }],
  rowActions: [{ label: 'QR / halaman verifikasi', href: (r) => `/verifikasi/${r.code}`, external: true }],
  fields: [F('code', 'Kode sertifikat', 'text', { help: 'Kosongkan untuk dibuat otomatis.', readonlyOnEdit: true }), F('holder_name', 'Nama pemegang', 'text', { required: true }), F('nim', 'NIM / No. identitas'),
    F('test_id', 'Tes (katalog)', 'fk', TEST), F('test_name', 'Nama tes (tercetak)', 'text', { help: 'Kosongkan untuk mengikuti nama tes katalog.' }), F('score', 'Skor / hasil'), F('level_label', 'Level / predikat'),
    F('issued_date', 'Tanggal terbit', 'date', { required: true }), F('valid_until', 'Berlaku sampai', 'date'),
    F('status', 'Status', 'select', { required: true, default: 'valid', options: [['valid', 'Valid'], ['revoked', 'Dicabut']] }), F('notes', 'Catatan internal', 'textarea', { rows: 2 })],
  before: async (v, c) => {
    if (v.test_id && !v.test_name) { const t = await one('SELECT name FROM tests WHERE id = $1', [v.test_id]); if (t) v.test_name = t.name; }
    if (!v.test_name && (c.isCreate || 'test_name' in v)) c.errors.push('Isi nama tes atau pilih tes dari katalog.');
    if (c.isCreate && !v.code) v.code = util.randomCode(10, 'UPB');
    if (!c.isCreate) delete v.code;
  },
};
R.placement_attempts = {
  group: 'Sertifikasi', label: 'Riwayat Placement Test', singular: 'Percobaan', table: 'placement_attempts', orderBy: 't.created_at DESC', search: ['t.name', 't.email', 't.language'],
  list: [C('created_at', 'Waktu', 'datetime'), C('name', 'Nama'), C('language', 'Bahasa'), C('percent', 'Skor %'), C('level_label', 'Level', 'badge')],
  fields: [], noCreate: true, showReadonly: ['name', 'email', 'language', 'correct', 'total', 'percent', 'level_label'],
};

// ---------------------------------------------------------------- PELATIHAN
R.programs = {
  group: 'Pelatihan', label: 'Program Pelatihan', singular: 'Program', table: 'programs', orderBy: 't.category, t.sort, t.id', search: ['t.title_id', 't.title_en', 't.language'],
  list: [C('title_id', 'Program'), C('category', 'Jenis', 'badge'), C('language', 'Bahasa'), C('fee', 'Biaya', 'money'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'category', label: 'Jenis', options: [['reguler', 'Reguler'], ['intensif', 'Intensif'], ['khusus', 'Kelas khusus']] }],
  fields: [F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('slug', 'Slug', 'slug', { required: true, from: 'title_id' }),
    F('category', 'Jenis program', 'select', { required: true, options: [['reguler', 'Reguler'], ['intensif', 'Intensif'], ['khusus', 'Kelas khusus fakultas/dosen']] }),
    F('language', 'Bahasa', 'text', { list: LANGS }), F('level', 'Level'), F('duration_text', 'Durasi'), F('hours', 'Total jam', 'number'), F('fee', 'Biaya (Rp)', 'number'),
    F('summary_id', 'Ringkasan (ID)', 'textarea', { rows: 2 }), F('summary_en', 'Ringkasan (EN)', 'textarea', { rows: 2 }),
    F('description_id', 'Deskripsi (ID)', 'html'), F('description_en', 'Deskripsi (EN)', 'html'),
    F('target_id', 'Sasaran peserta (ID)'), F('target_en', 'Sasaran peserta (EN)'),
    F('syllabus_id', 'Ringkasan silabus (ID)', 'textarea'), F('syllabus_en', 'Ringkasan silabus (EN)', 'textarea'),
    F('scholarship_id', 'Beasiswa / subsidi (ID)', 'textarea', { rows: 2 }), F('scholarship_en', 'Beasiswa / subsidi (EN)', 'textarea', { rows: 2 }),
    F('internship_track', 'Termasuk jalur persiapan magang luar negeri', 'checkbox'), SORT, PUB],
};
R.modules = {
  group: 'Pelatihan', label: 'Modul / Silabus', singular: 'Modul', table: 'modules', from: 'modules t JOIN programs p ON p.id = t.program_id', select: 't.*, p.title_id AS program_title',
  orderBy: 'p.title_id, t.seq', search: ['t.title_id', 'p.title_id'],
  list: [C('program_title', 'Program'), C('seq', 'No.'), C('title_id', 'Modul')],
  fields: [F('program_id', 'Program', 'fk', { ...PROGRAM, required: true }), F('seq', 'Urutan / pertemuan ke-', 'number', { required: true, default: 1 }), F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('description_id', 'Deskripsi', 'textarea', { rows: 3 })],
};
R.batches = {
  group: 'Pelatihan', label: 'Batch / Kelas', singular: 'Batch', table: 'batches',
  from: 'batches t JOIN programs p ON p.id = t.program_id LEFT JOIN users u ON u.id = t.instructor_id',
  select: `t.*, p.title_id AS program_title, u.name AS instructor_name, (SELECT count(*) FROM enrollments e WHERE e.batch_id = t.id AND e.status <> 'mundur')::int AS enrolled`,
  orderBy: 't.start_date DESC NULLS LAST, t.id DESC', search: ['t.name', 'p.title_id', 'u.name'],
  list: [C('name', 'Batch'), C('program_title', 'Program'), C('start_date', 'Mulai', 'date'), C('instructor_name', 'Instruktur'), C('enrolled', 'Peserta', 'quotaOf'), C('status', 'Status', 'badge')],
  filters: [{ name: 'status', label: 'Status', options: [['open', 'Dibuka'], ['running', 'Berjalan'], ['done', 'Selesai'], ['cancelled', 'Batal']] }],
  rowActions: [{ label: 'Kelola peserta & rekap', href: (r, base) => `${base}/batch/${r.id}` }],
  fields: [F('program_id', 'Program', 'fk', { ...PROGRAM, required: true }), F('name', 'Nama batch', 'text', { required: true, help: 'mis. General English B1 — Batch Februari 2027' }),
    F('start_date', 'Tanggal mulai', 'date'), F('end_date', 'Tanggal selesai', 'date'), F('schedule_text', 'Jadwal (teks)', 'text', { help: 'mis. Senin & Rabu 16.00–17.30' }),
    F('mode', 'Moda', 'select', { required: true, default: 'offline', options: [['offline', 'Tatap muka'], ['online', 'Daring'], ['hybrid', 'Hibrida']] }), F('location', 'Lokasi / tautan kelas'),
    F('quota', 'Kuota', 'number', { required: true, default: 25 }), F('instructor_id', 'Instruktur', 'fk', USERS("role = 'instruktur'")), F('faculty_id', 'Khusus fakultas', 'fk', FAC),
    F('status', 'Status', 'select', { required: true, default: 'open', options: [['open', 'Dibuka'], ['running', 'Berjalan'], ['done', 'Selesai'], ['cancelled', 'Batal']] })],
};
R.enrollments = {
  group: 'Pelatihan', label: 'Peserta Batch', singular: 'Pendaftaran kelas', table: 'enrollments',
  from: 'enrollments t JOIN batches b ON b.id = t.batch_id JOIN users u ON u.id = t.user_id', select: 't.*, b.name AS batch_name, u.name AS user_name, u.email AS user_email',
  orderBy: 't.created_at DESC', search: ['u.name', 'u.email', 'b.name'],
  list: [C('user_name', 'Peserta'), C('batch_name', 'Batch'), C('status', 'Status', 'badge'), C('created_at', 'Daftar', 'datetime')],
  filters: [{ name: 'status', label: 'Status', options: [['aktif', 'Aktif'], ['lulus', 'Lulus'], ['mundur', 'Mundur']] }],
  fields: [F('batch_id', 'Batch', 'fk', { required: true, type: 'fk', ref: { from: 'batches b JOIN programs p ON p.id = b.program_id', value: 'b.id', label: "b.name || ' · ' || p.title_id", order: 'b.start_date DESC NULLS LAST' } }),
    F('user_id', 'Peserta', 'fk', { ...USERS("role = 'peserta'"), required: true }),
    F('status', 'Status', 'select', { required: true, default: 'aktif', options: [['aktif', 'Aktif'], ['lulus', 'Lulus'], ['mundur', 'Mundur']] })],
};
R.scores = {
  group: 'Pelatihan', label: 'Riwayat Skor', singular: 'Skor', table: 'scores', from: 'scores t JOIN users u ON u.id = t.user_id', select: 't.*, u.name AS user_name',
  orderBy: 't.taken_at DESC, t.id DESC', search: ['u.name', 't.label'],
  list: [C('user_name', 'Peserta'), C('label', 'Keterangan'), C('kind', 'Jenis', 'badge'), C('score', 'Skor'), C('max_score', 'Maks'), C('taken_at', 'Tanggal', 'date')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['placement', 'Placement'], ['try-out', 'Try-out'], ['resmi', 'Tes resmi'], ['kelas', 'Kelas']] }],
  fields: [F('user_id', 'Peserta', 'fk', { ...USERS("role = 'peserta'"), required: true }), F('label', 'Keterangan', 'text', { required: true, help: 'mis. TOEFL ITP Resmi, Try-out #2' }),
    F('kind', 'Jenis', 'select', { required: true, default: 'kelas', options: [['placement', 'Placement'], ['try-out', 'Try-out'], ['resmi', 'Tes resmi'], ['kelas', 'Kelas']] }),
    F('score', 'Skor', 'number', { required: true }), F('max_score', 'Skor maksimum', 'number', { required: true, default: 100 }), F('taken_at', 'Tanggal', 'date', { required: true })],
  before: (v, c) => { if (c.isCreate) v.recorded_by = c.req.user.id; },
};

// ---------------------------------------------------------------- KEGIATAN
const EVENT_TYPES = [['pelatihan', 'Pelatihan'], ['sertifikasi', 'Sertifikasi'], ['workshop', 'Workshop'], ['seminar', 'Seminar'], ['placement', 'Placement'], ['kompetisi', 'Kompetisi']];
R.events = {
  group: 'Kegiatan', label: 'Kalender & Kegiatan', singular: 'Kegiatan', table: 'events', orderBy: 't.start_at DESC', search: ['t.title_id', 't.title_en', 't.subtype', 't.location'],
  list: [C('title_id', 'Kegiatan'), C('type', 'Jenis', 'badge'), C('subtype', 'Sub-jenis'), C('start_at', 'Waktu', 'datetime'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'type', label: 'Jenis', options: EVENT_TYPES }],
  fields: [F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('slug', 'Slug', 'slug', { required: true, from: 'title_id' }),
    F('type', 'Jenis', 'select', { required: true, options: EVENT_TYPES }), F('subtype', 'Sub-jenis', 'text', { help: 'Speaking Club, Academic Writing, Culture Talk, Debat, Pidato, Penerjemahan', list: ['Speaking Club', 'Academic Writing', 'Culture Talk', 'Debat', 'Pidato', 'Penerjemahan'] }),
    F('start_at', 'Mulai', 'datetime', { required: true }), F('end_at', 'Selesai', 'datetime'), F('location', 'Lokasi / tautan'),
    F('description_id', 'Deskripsi (ID)', 'html'), F('description_en', 'Deskripsi (EN)', 'html'),
    F('registration_url', 'Tautan pendaftaran', 'url'), F('doc_url', 'Tautan dokumentasi (foto/video)', 'url'), F('gallery_url', 'Tautan galeri', 'url'), F('image', 'Poster / gambar', 'image'), PUB],
};

// ---------------------------------------------------------------- KOMUNITAS
R.users = {
  group: 'Komunitas', label: 'Pengguna & Peserta', singular: 'Pengguna', table: 'users', from: 'users t LEFT JOIN faculties f ON f.id = t.faculty_id', select: 't.*, f.name_id AS faculty_name',
  orderBy: 't.created_at DESC', search: ['t.name', 't.email', 't.nim', 't.org_name'], protectSelf: true,
  list: [C('name', 'Nama'), C('email', 'Email'), C('role', 'Peran', 'badge'), C('faculty_name', 'Fakultas'), C('active', 'Aktif', 'bool'), C('last_login', 'Login terakhir', 'datetime')],
  filters: [{ name: 'role', label: 'Peran', options: ROLES }],
  fields: [F('name', 'Nama lengkap', 'text', { required: true }), F('email', 'Email', 'email', { required: true }),
    F('password', 'Kata sandi', 'password', { target: 'password_hash', required: true, help: 'Wajib saat membuat akun. Saat mengubah: isi hanya bila ingin mengganti (min. 8 karakter).' }),
    F('role', 'Peran', 'select', { required: true, options: ROLES }), F('nim', 'NIM / No. identitas'), F('phone', 'Telepon'), F('faculty_id', 'Fakultas', 'fk', FAC), F('cohort_id', 'Angkatan', 'fk', COHORT),
    F('org_name', 'Nama mitra/instansi', 'text', { help: 'Khusus peran Mitra: harus sama persis dengan "instansi tempat magang" pada data magang agar rekap muncul. Kosongkan untuk akun fakultas.' }),
    F('bio', 'Bio singkat', 'textarea', { rows: 2 }), F('consent_public', 'Izin tampil di direktori publik', 'checkbox'), F('anonymize', 'Samarkan nama di publik', 'checkbox', { default: true }), F('active', 'Akun aktif', 'checkbox', { default: true })],
  before: (v, c) => {
    if (!c.isCreate && String(c.existing.id) === String(c.req.user.id)) {
      if (v.active === false) c.errors.push('Anda tidak dapat menonaktifkan akun sendiri.');
      if (v.role && v.role !== 'admin') c.errors.push('Anda tidak dapat menurunkan peran akun sendiri.');
    }
  },
};
R.cohorts = {
  group: 'Komunitas', label: 'Kohort / Angkatan', singular: 'Angkatan', table: 'cohorts', orderBy: 't.year DESC NULLS LAST, t.name', search: ['t.name'],
  list: [C('name', 'Angkatan'), C('year', 'Tahun')],
  fields: [F('name', 'Nama angkatan', 'text', { required: true }), F('year', 'Tahun', 'number'), F('description_id', 'Deskripsi (ID)', 'textarea', { rows: 2 }), F('description_en', 'Deskripsi (EN)', 'textarea', { rows: 2 })],
};
R.achievements = {
  group: 'Komunitas', label: 'Hall of Fame / Capaian', singular: 'Capaian', table: 'achievements', orderBy: 't.score_num DESC NULLS LAST', search: ['t.person_name', 't.test_name'],
  list: [C('person_name', 'Nama'), C('test_name', 'Tes'), C('score', 'Skor'), C('achieved_at', 'Tanggal', 'date'), C('consent_given', 'Izin', 'bool'), C('published', 'Tampil', 'bool')],
  fields: [F('person_name', 'Nama', 'text', { required: true, help: 'Gunakan inisial bila peserta meminta dianonimkan.' }), F('test_name', 'Tes', 'text', { required: true }), F('score', 'Skor (teks)'), F('score_num', 'Skor (angka, untuk urutan)', 'number'),
    F('achieved_at', 'Tanggal', 'date'), F('cohort_id', 'Angkatan', 'fk', COHORT), F('faculty_id', 'Fakultas', 'fk', FAC), F('photo', 'Foto', 'image'), F('note', 'Catatan'),
    F('consent_given', 'Izin publikasi sudah diterima', 'checkbox', { help: 'Wajib dicentang agar tampil di situs.' }), PUB],
};
R.forum_threads = {
  group: 'Komunitas', label: 'Forum: Topik (moderasi)', singular: 'Topik', table: 'forum_threads', from: 'forum_threads t JOIN users u ON u.id = t.user_id', select: 't.*, u.name AS author',
  orderBy: 't.created_at DESC', search: ['t.title', 'u.name'], noCreate: true,
  list: [C('title', 'Judul'), C('author', 'Penulis'), C('category', 'Kategori', 'badge'), C('pinned', 'Sematkan', 'bool'), C('hidden', 'Disembunyikan', 'bool'), C('created_at', 'Dibuat', 'datetime')],
  fields: [F('title', 'Judul', 'text', { required: true }), F('body', 'Isi', 'textarea', { required: true }), F('language', 'Bahasa'), F('pinned', 'Sematkan di atas', 'checkbox'), F('hidden', 'Sembunyikan dari publik', 'checkbox')],
};
R.forum_replies = {
  group: 'Komunitas', label: 'Forum: Balasan (moderasi)', singular: 'Balasan', table: 'forum_replies', from: 'forum_replies t JOIN users u ON u.id = t.user_id JOIN forum_threads th ON th.id = t.thread_id', select: 't.*, u.name AS author, th.title AS thread_title',
  orderBy: 't.created_at DESC', search: ['t.body', 'u.name'], noCreate: true,
  list: [C('thread_title', 'Topik', 'trunc'), C('author', 'Penulis'), C('body', 'Isi', 'trunc'), C('hidden', 'Disembunyikan', 'bool'), C('created_at', 'Dibuat', 'datetime')],
  fields: [F('body', 'Isi', 'textarea', { required: true }), F('hidden', 'Sembunyikan dari publik', 'checkbox')],
};

// ---------------------------------------------------------------- MAGANG
const INTERN_STATUS = [['persiapan', 'Persiapan'], ['seleksi', 'Seleksi'], ['diterima', 'Diterima'], ['berjalan', 'Berjalan'], ['selesai', 'Selesai'], ['tidak_lanjut', 'Tidak dilanjutkan']];
R.internships = {
  group: 'Magang', label: 'Magang Luar Negeri', singular: 'Data magang', table: 'internships', from: 'internships t JOIN users u ON u.id = t.user_id', select: 't.*, u.name AS user_name',
  orderBy: 't.updated_at DESC', search: ['u.name', 't.host_org', 't.destination_country'],
  list: [C('user_name', 'Peserta'), C('destination_country', 'Negara'), C('host_org', 'Instansi'), C('status', 'Status', 'badge'), C('target_test', 'Target tes'), C('target_score', 'Target skor'), C('public_story', 'Publik', 'bool')],
  filters: [{ name: 'status', label: 'Status', options: INTERN_STATUS }],
  fields: [F('user_id', 'Peserta', 'fk', { ...USERS("role = 'peserta'"), required: true }), F('destination_country', 'Negara tujuan'), F('host_org', 'Instansi / perusahaan tujuan'), F('field', 'Bidang'),
    F('start_date', 'Mulai', 'date'), F('end_date', 'Selesai', 'date'), F('status', 'Status', 'select', { required: true, default: 'persiapan', options: INTERN_STATUS }),
    F('target_test', 'Tes target', 'text', { help: 'mis. IELTS, TOEFL iBT, JLPT N3' }), F('target_score', 'Skor target', 'number'),
    F('public_story', 'Boleh tampil di Jejak Alumni (butuh izin peserta)', 'checkbox'), F('notes', 'Catatan', 'textarea', { rows: 2 })],
  before: (v) => now(v),
};

// ---------------------------------------------------------------- TESTIMONI
const FAC_JOIN = { from: 'testimonials t LEFT JOIN programs p ON p.id = t.program_id', select: 't.*, p.title_id AS program_title' };
R.testimonials = {
  group: 'Testimoni & Dampak', label: 'Testimoni (cerita, video, mitra)', singular: 'Testimoni', table: 'testimonials', ...FAC_JOIN, orderBy: 't.created_at DESC', search: ['t.person_name', 't.quote_id', 't.destination_country'],
  list: [C('person_name', 'Nama'), C('kind', 'Jenis', 'badge'), C('role_label', 'Keterangan'), C('destination_country', 'Negara'), C('consent_given', 'Izin', 'bool'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['cerita', 'Cerita'], ['video', 'Video'], ['mitra', 'Mitra/Penguji']] }],
  fields: [F('kind', 'Jenis', 'select', { required: true, default: 'cerita', options: [['cerita', 'Cerita peserta/alumni'], ['video', 'Video testimoni'], ['mitra', 'Ulasan mitra/penguji']] }),
    F('person_name', 'Nama', 'text', { required: true }), F('role_label', 'Keterangan (mis. Alumni FT, magang di Jepang)'), F('program_id', 'Program', 'fk', PROGRAM), F('destination_country', 'Negara tujuan magang'), F('faculty_id', 'Fakultas', 'fk', FAC),
    F('quote_id', 'Kutipan (ID)', 'textarea', { rows: 2 }), F('quote_en', 'Kutipan (EN)', 'textarea', { rows: 2 }), F('body_id', 'Cerita lengkap (ID)', 'textarea'), F('body_en', 'Cerita lengkap (EN)', 'textarea'),
    F('video_url', 'Tautan video YouTube', 'url'), F('photo', 'Foto', 'image'),
    F('consent_given', 'Izin publikasi dari yang bersangkutan sudah diterima', 'checkbox', { help: 'Wajib dicentang agar tampil di situs.' }), SORT, PUB],
};
R.impact_reports = {
  group: 'Testimoni & Dampak', label: 'Laporan Dampak Tahunan', singular: 'Laporan', table: 'impact_reports', orderBy: 't.year DESC', search: ['t.title_id'],
  list: [C('year', 'Tahun'), C('title_id', 'Judul'), C('published', 'Tampil', 'bool')],
  fields: [F('year', 'Tahun', 'number', { required: true }), F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'), F('summary_id', 'Ringkasan (ID)', 'textarea'), F('summary_en', 'Ringkasan (EN)', 'textarea'),
    F('file_url', 'Berkas laporan (PDF)', 'file'), PUB],
};

// ---------------------------------------------------------------- SUMBER BELAJAR
R.resources = {
  group: 'Sumber Belajar', label: 'Rekaman, Modul & Alat', singular: 'Sumber', table: 'resources', orderBy: 't.kind, t.sort, t.id DESC', search: ['t.title_id', 't.language'],
  list: [C('title_id', 'Judul'), C('kind', 'Jenis', 'badge'), C('language', 'Bahasa'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'kind', label: 'Jenis', options: [['rekaman', 'Rekaman'], ['modul', 'Modul PDF'], ['alat', 'Alat/aplikasi']] }],
  fields: [F('kind', 'Jenis', 'select', { required: true, options: [['rekaman', 'Rekaman kelas'], ['modul', 'Modul PDF'], ['alat', 'Alat / aplikasi']] }), F('title_id', 'Judul (ID)', 'text', { required: true }), F('title_en', 'Judul (EN)'),
    F('description_id', 'Deskripsi (ID)', 'textarea', { rows: 2 }), F('description_en', 'Deskripsi (EN)', 'textarea', { rows: 2 }), F('url', 'Tautan', 'url'), F('file_path', 'Unggah berkas', 'file'), F('language', 'Bahasa', 'text', { list: LANGS }), F('program_id', 'Program terkait', 'fk', PROGRAM), SORT, PUB],
};
R.glossary = {
  group: 'Sumber Belajar', label: 'Glosarium', singular: 'Istilah', table: 'glossary', orderBy: 'lower(t.term_id)', search: ['t.term_id', 't.term_en'],
  list: [C('term_id', 'Istilah (ID)'), C('term_en', 'Term (EN)'), C('domain', 'Ranah', 'badge'), C('field_name', 'Bidang')],
  filters: [{ name: 'domain', label: 'Ranah', options: [['akademik', 'Akademik'], ['industri', 'Industri']] }],
  fields: [F('term_id', 'Istilah (ID)', 'text', { required: true }), F('term_en', 'Term (EN)', 'text', { required: true }), F('definition_id', 'Penjelasan (ID)', 'textarea', { rows: 2 }), F('definition_en', 'Explanation (EN)', 'textarea', { rows: 2 }),
    F('domain', 'Ranah', 'select', { required: true, default: 'akademik', options: [['akademik', 'Akademik'], ['industri', 'Industri / dunia kerja']] }), F('field_name', 'Bidang (mis. Teknik, Kehutanan)'), PUB],
};
const QUESTION_FIELDS = [F('language', 'Bahasa', 'text', { required: true, default: 'Bahasa Inggris', list: LANGS }), F('skill', 'Keterampilan', 'text', { required: true, default: 'Grammar', list: ['Grammar', 'Vocabulary', 'Reading', 'Listening', 'Kosakata'] }),
  F('level', 'Level', 'select', { required: true, default: 'A1', options: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] }), F('question', 'Soal', 'textarea', { required: true, rows: 3 }),
  F('opt_a', 'Pilihan A', 'text', { required: true }), F('opt_b', 'Pilihan B', 'text', { required: true }), F('opt_c', 'Pilihan C', 'text', { required: true }), F('opt_d', 'Pilihan D', 'text', { required: true }),
  F('answer', 'Kunci jawaban', 'select', { required: true, options: [['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']] }), F('explanation', 'Pembahasan', 'textarea', { rows: 2 }),
  F('use_for', 'Dipakai untuk', 'select', { required: true, default: 'keduanya', options: [['placement', 'Placement test'], ['latihan', 'Latihan mandiri'], ['keduanya', 'Keduanya']] }), PUB];
R.questions = {
  group: 'Sumber Belajar', label: 'Bank Soal', singular: 'Soal', table: 'questions', from: 'questions t LEFT JOIN users u ON u.id = t.created_by', select: 't.*, u.name AS author',
  orderBy: 't.id DESC', search: ['t.question', 't.language', 't.skill'],
  list: [C('question', 'Soal', 'trunc'), C('language', 'Bahasa'), C('skill', 'Skill'), C('level', 'Level', 'badge'), C('use_for', 'Untuk', 'badge'), C('author', 'Penulis'), C('published', 'Tampil', 'bool')],
  filters: [{ name: 'level', label: 'Level', options: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] }, { name: 'use_for', label: 'Untuk', options: [['placement', 'Placement'], ['latihan', 'Latihan'], ['keduanya', 'Keduanya']] }],
  fields: QUESTION_FIELDS,
  before: (v, c) => { if (c.isCreate) v.created_by = c.req.user.id; },
};

// ---------------------------------------------------------------- LAYANAN
R.faqs = {
  group: 'Layanan', label: 'FAQ', singular: 'FAQ', table: 'faqs', orderBy: 't.category, t.sort, t.id', search: ['t.q_id', 't.q_en', 't.category'],
  list: [C('category', 'Kategori'), C('q_id', 'Pertanyaan', 'trunc'), C('published', 'Tampil', 'bool')],
  fields: [F('category', 'Kategori', 'text', { required: true, default: 'Umum' }), F('q_id', 'Pertanyaan (ID)', 'text', { required: true }), F('q_en', 'Question (EN)'), F('a_id', 'Jawaban (ID)', 'textarea', { required: true }), F('a_en', 'Answer (EN)', 'textarea'), SORT, PUB],
};
R.tickets = {
  group: 'Layanan', label: 'Tiket Bantuan', singular: 'Tiket', table: 'tickets', orderBy: `CASE t.status WHEN 'baru' THEN 0 WHEN 'diproses' THEN 1 ELSE 2 END, t.created_at DESC`, search: ['t.ticket_code', 't.name', 't.email', 't.subject'], noCreate: true,
  list: [C('ticket_code', 'Kode', 'code'), C('name', 'Nama'), C('subject', 'Subjek', 'trunc'), C('status', 'Status', 'badge'), C('created_at', 'Masuk', 'datetime')],
  filters: [{ name: 'status', label: 'Status', options: [['baru', 'Baru'], ['diproses', 'Diproses'], ['selesai', 'Selesai']] }],
  fields: [F('status', 'Status', 'select', { required: true, options: [['baru', 'Baru'], ['diproses', 'Diproses'], ['selesai', 'Selesai']] }), F('reply', 'Balasan (tampil ke pengirim lewat kode tiket)', 'textarea', { rows: 4 })],
  before: (v) => now(v),
  showReadonly: ['name', 'email', 'category', 'subject', 'message'],
};
R.letter_requests = {
  group: 'Layanan', label: 'Pengajuan Surat & Legalisir', singular: 'Pengajuan', table: 'letter_requests', orderBy: `CASE t.status WHEN 'diajukan' THEN 0 WHEN 'diproses' THEN 1 ELSE 2 END, t.created_at DESC`, search: ['t.ticket_code', 't.name', 't.nim', 't.email'], noCreate: true,
  list: [C('ticket_code', 'Kode', 'code'), C('name', 'Pemohon'), C('kind', 'Jenis', 'badge'), C('copies', 'Rangkap'), C('status', 'Status', 'badge'), C('created_at', 'Masuk', 'datetime')],
  filters: [{ name: 'status', label: 'Status', options: [['diajukan', 'Diajukan'], ['diproses', 'Diproses'], ['selesai', 'Selesai'], ['ditolak', 'Ditolak']] }],
  fields: [F('status', 'Status', 'select', { required: true, options: [['diajukan', 'Diajukan'], ['diproses', 'Diproses'], ['selesai', 'Selesai'], ['ditolak', 'Ditolak']] }), F('admin_note', 'Catatan untuk pemohon (tampil di pelacakan)', 'textarea', { rows: 3 })],
  before: (v) => now(v),
  showReadonly: ['name', 'nim', 'email', 'phone', 'kind', 'certificate_code', 'purpose', 'copies'],
};
R.accessibility_requests = {
  group: 'Layanan', label: 'Permintaan Aksesibilitas', singular: 'Permintaan', table: 'accessibility_requests', orderBy: `CASE t.status WHEN 'baru' THEN 0 WHEN 'diproses' THEN 1 ELSE 2 END, t.created_at DESC`, search: ['t.ticket_code', 't.name', 't.need_type'], noCreate: true,
  list: [C('ticket_code', 'Kode', 'code'), C('name', 'Pemohon'), C('need_type', 'Kebutuhan'), C('status', 'Status', 'badge'), C('created_at', 'Masuk', 'datetime')],
  fields: [F('status', 'Status', 'select', { required: true, options: [['baru', 'Baru'], ['diproses', 'Diproses'], ['selesai', 'Selesai']] }), F('admin_note', 'Catatan internal / tindak lanjut', 'textarea', { rows: 3 })],
  showReadonly: ['name', 'email', 'phone', 'need_type', 'related_service', 'details'],
};

// urutan grup di sidebar
const GROUP_ORDER = ['Situs', 'Sertifikasi', 'Pelatihan', 'Kegiatan', 'Komunitas', 'Magang', 'Testimoni & Dampak', 'Sumber Belajar', 'Layanan'];
const menu = GROUP_ORDER.map((g) => ({ group: g, items: Object.entries(R).filter(([, r]) => r.group === g).map(([key, r]) => ({ key, label: r.label })) }));

module.exports = { resources: R, menu };
