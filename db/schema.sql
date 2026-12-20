-- =====================================================================
-- Skema database UPB UIKA (Unit Pelayanan Bahasa) - PostgreSQL
-- Idempoten: aman dijalankan berulang kali (npm run migrate)
-- =====================================================================

CREATE TABLE IF NOT EXISTS faculties (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) UNIQUE,
  name_id TEXT NOT NULL,
  name_en TEXT
);

CREATE TABLE IF NOT EXISTS cohorts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  year INT,
  description_id TEXT,
  description_en TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','instruktur','peserta','mitra')),
  nim TEXT,
  phone TEXT,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  cohort_id INT REFERENCES cohorts(id) ON DELETE SET NULL,
  org_name TEXT,                                   -- khusus role mitra (nama instansi/mitra)
  bio TEXT,
  consent_public BOOLEAN NOT NULL DEFAULT false,   -- izin tampil di direktori publik
  anonymize BOOLEAN NOT NULL DEFAULT true,         -- samarkan nama bila tampil publik
  active BOOLEAN NOT NULL DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_id TEXT,
  value_en TEXT
);

CREATE TABLE IF NOT EXISTS pages (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,            -- mis. profil/visi-misi-dan-tata-kelola
  section TEXT,
  title_id TEXT NOT NULL,
  title_en TEXT,
  summary_id TEXT,
  summary_en TEXT,
  body_id TEXT,
  body_en TEXT,
  image TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staff (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'pengajar' CHECK (kind IN ('pimpinan','staf','pengajar')),
  position_id TEXT,
  position_en TEXT,
  languages TEXT,
  photo TEXT,
  bio_id TEXT,
  bio_en TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS facilities (
  id SERIAL PRIMARY KEY,
  name_id TEXT NOT NULL,
  name_en TEXT,
  description_id TEXT,
  description_en TEXT,
  capacity INT,
  photo TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

-- ---------------------------------------------------------------- Sertifikasi
CREATE TABLE IF NOT EXISTS tests (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  code TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,               -- Bahasa Inggris, Bahasa Jepang, ...
  description_id TEXT,
  description_en TEXT,
  format_text TEXT,
  duration_text TEXT,
  fee NUMERIC(12,0),
  validity_months INT,
  requirements_id TEXT,
  requirements_en TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS exam_sessions (
  id SERIAL PRIMARY KEY,
  test_id INT NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  exam_date DATE NOT NULL,
  start_time TIME,
  location TEXT,
  mode TEXT NOT NULL DEFAULT 'offline' CHECK (mode IN ('offline','online')),
  quota INT NOT NULL DEFAULT 30,
  reg_deadline DATE,
  fee NUMERIC(12,0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','done')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exam_sessions_date_idx ON exam_sessions (exam_date);

CREATE TABLE IF NOT EXISTS exam_registrations (
  id SERIAL PRIMARY KEY,
  session_id INT NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  nim TEXT,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  institution TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','attended','cancelled')),
  reg_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exam_reg_session_idx ON exam_registrations (session_id);

CREATE TABLE IF NOT EXISTS certificates (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  holder_name TEXT NOT NULL,
  nim TEXT,
  test_id INT REFERENCES tests(id) ON DELETE SET NULL,
  test_name TEXT NOT NULL,
  score TEXT,
  level_label TEXT,
  issued_date DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE,
  status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','revoked')),
  registration_id INT REFERENCES exam_registrations(id) ON DELETE SET NULL,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Pelatihan
CREATE TABLE IF NOT EXISTS programs (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('reguler','intensif','khusus')),
  language TEXT,
  title_id TEXT NOT NULL,
  title_en TEXT,
  summary_id TEXT,
  summary_en TEXT,
  description_id TEXT,
  description_en TEXT,
  level TEXT,
  duration_text TEXT,
  hours INT,
  fee NUMERIC(12,0),
  target_id TEXT,
  target_en TEXT,
  syllabus_id TEXT,
  syllabus_en TEXT,
  scholarship_id TEXT,
  scholarship_en TEXT,
  internship_track BOOLEAN NOT NULL DEFAULT false,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS modules (
  id SERIAL PRIMARY KEY,
  program_id INT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  seq INT NOT NULL DEFAULT 1,
  title_id TEXT NOT NULL,
  title_en TEXT,
  description_id TEXT
);

CREATE TABLE IF NOT EXISTS batches (
  id SERIAL PRIMARY KEY,
  program_id INT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  schedule_text TEXT,
  mode TEXT NOT NULL DEFAULT 'offline' CHECK (mode IN ('offline','online','hybrid')),
  location TEXT,
  quota INT NOT NULL DEFAULT 25,
  instructor_id INT REFERENCES users(id) ON DELETE SET NULL,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','running','done','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS enrollments (
  id SERIAL PRIMARY KEY,
  batch_id INT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','lulus','mundur')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, user_id)
);

CREATE TABLE IF NOT EXISTS module_progress (
  enrollment_id INT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  module_id INT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  done_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (enrollment_id, module_id)
);

CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  batch_id INT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  enrollment_id INT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('hadir','izin','sakit','alpa')),
  UNIQUE (enrollment_id, session_date)
);

CREATE TABLE IF NOT EXISTS scores (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enrollment_id INT REFERENCES enrollments(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'kelas' CHECK (kind IN ('placement','try-out','resmi','kelas')),
  label TEXT NOT NULL,
  score NUMERIC(8,2) NOT NULL,
  max_score NUMERIC(8,2) NOT NULL DEFAULT 100,
  taken_at DATE NOT NULL DEFAULT CURRENT_DATE,
  recorded_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rubrics (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  skill TEXT,
  criteria JSONB NOT NULL DEFAULT '[]',     -- [{"name":"Fluency","max":5}, ...]
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assessments (
  id SERIAL PRIMARY KEY,
  enrollment_id INT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  rubric_id INT REFERENCES rubrics(id) ON DELETE SET NULL,
  instructor_id INT REFERENCES users(id) ON DELETE SET NULL,
  marks JSONB NOT NULL DEFAULT '[]',
  total NUMERIC(8,2) NOT NULL DEFAULT 0,
  max_total NUMERIC(8,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Bank soal
CREATE TABLE IF NOT EXISTS questions (
  id SERIAL PRIMARY KEY,
  language TEXT NOT NULL,
  skill TEXT NOT NULL DEFAULT 'Grammar',
  level TEXT NOT NULL DEFAULT 'A1',
  question TEXT NOT NULL,
  opt_a TEXT NOT NULL,
  opt_b TEXT NOT NULL,
  opt_c TEXT NOT NULL,
  opt_d TEXT NOT NULL,
  answer CHAR(1) NOT NULL CHECK (answer IN ('a','b','c','d')),
  explanation TEXT,
  use_for TEXT NOT NULL DEFAULT 'keduanya' CHECK (use_for IN ('placement','latihan','keduanya')),
  published BOOLEAN NOT NULL DEFAULT true,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS placement_attempts (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT,
  email TEXT,
  language TEXT NOT NULL,
  correct INT NOT NULL,
  total INT NOT NULL,
  percent NUMERIC(5,1) NOT NULL,
  level_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Kegiatan
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('pelatihan','sertifikasi','workshop','seminar','placement','kompetisi')),
  subtype TEXT,                          -- Speaking Club, Academic Writing, Culture Talk, Debat, Pidato, Penerjemahan
  title_id TEXT NOT NULL,
  title_en TEXT,
  description_id TEXT,
  description_en TEXT,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  location TEXT,
  registration_url TEXT,
  doc_url TEXT,
  gallery_url TEXT,
  image TEXT,
  published BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS events_start_idx ON events (start_at);

-- ---------------------------------------------------------------- Komunitas
CREATE TABLE IF NOT EXISTS achievements (
  id SERIAL PRIMARY KEY,
  person_name TEXT NOT NULL,
  test_name TEXT NOT NULL,
  score TEXT,
  score_num NUMERIC(8,2),
  achieved_at DATE,
  cohort_id INT REFERENCES cohorts(id) ON DELETE SET NULL,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  photo TEXT,
  note TEXT,
  consent_given BOOLEAN NOT NULL DEFAULT false,   -- izin publikasi sudah diterima
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS forum_threads (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'peer-learning' CHECK (category IN ('peer-learning','language-buddy')),
  language TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT false,
  hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS forum_replies (
  id SERIAL PRIMARY KEY,
  thread_id INT NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Testimoni & dampak
CREATE TABLE IF NOT EXISTS testimonials (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'cerita' CHECK (kind IN ('cerita','video','mitra')),
  person_name TEXT NOT NULL,
  role_label TEXT,
  program_id INT REFERENCES programs(id) ON DELETE SET NULL,
  destination_country TEXT,
  faculty_id INT REFERENCES faculties(id) ON DELETE SET NULL,
  quote_id TEXT,
  quote_en TEXT,
  body_id TEXT,
  body_en TEXT,
  video_url TEXT,
  photo TEXT,
  consent_given BOOLEAN NOT NULL DEFAULT false,
  published BOOLEAN NOT NULL DEFAULT true,
  sort INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS impact_reports (
  id SERIAL PRIMARY KEY,
  year INT NOT NULL,
  title_id TEXT NOT NULL,
  title_en TEXT,
  summary_id TEXT,
  summary_en TEXT,
  file_url TEXT,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS internships (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  destination_country TEXT,
  host_org TEXT,
  field TEXT,
  start_date DATE,
  end_date DATE,
  status TEXT NOT NULL DEFAULT 'persiapan' CHECK (status IN ('persiapan','seleksi','diterima','berjalan','selesai','tidak_lanjut')),
  target_test TEXT,
  target_score NUMERIC(8,2),
  public_story BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- Sumber belajar
CREATE TABLE IF NOT EXISTS resources (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('rekaman','modul','alat')),
  title_id TEXT NOT NULL,
  title_en TEXT,
  description_id TEXT,
  description_en TEXT,
  url TEXT,
  file_path TEXT,
  language TEXT,
  program_id INT REFERENCES programs(id) ON DELETE SET NULL,
  published BOOLEAN NOT NULL DEFAULT true,
  sort INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS glossary (
  id SERIAL PRIMARY KEY,
  term_id TEXT NOT NULL,
  term_en TEXT NOT NULL,
  definition_id TEXT,
  definition_en TEXT,
  domain TEXT NOT NULL DEFAULT 'akademik' CHECK (domain IN ('akademik','industri')),
  field_name TEXT,
  published BOOLEAN NOT NULL DEFAULT true
);

-- ---------------------------------------------------------------- Layanan & bantuan
CREATE TABLE IF NOT EXISTS faqs (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'Umum',
  q_id TEXT NOT NULL,
  q_en TEXT,
  a_id TEXT NOT NULL,
  a_en TEXT,
  sort INT NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS letter_requests (
  id SERIAL PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  nim TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('surat_keterangan','legalisir')),
  certificate_code TEXT,
  purpose TEXT,
  copies INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'diajukan' CHECK (status IN ('diajukan','diproses','selesai','ditolak')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS accessibility_requests (
  id SERIAL PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  need_type TEXT NOT NULL,
  related_service TEXT,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','diproses','selesai')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tickets (
  id SERIAL PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Umum',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru','diproses','selesai')),
  reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
