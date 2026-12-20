// Sumber tunggal struktur situs (sitemap). Dipakai untuk menu, breadcrumb, halaman hub, sitemap.xml.
// title: [Indonesia, English]; desc: deskripsi singkat untuk halaman hub.
module.exports = [
  {
    path: '/profil', title: ['Profil', 'Profile'],
    desc: ['Mengenal UPB: arah, organisasi, fasilitas, dan komitmen mutu kami.', 'Get to know UPB: direction, organisation, facilities and our quality commitment.'],
    children: [
      { path: '/profil/visi-misi-dan-tata-kelola', title: ['Visi, Misi & Tata Kelola', 'Vision, Mission & Governance'], desc: ['Arah dan prinsip tata kelola layanan bahasa.', 'Direction and governance principles.'] },
      { path: '/profil/struktur-organisasi-dan-tim-pengajar', title: ['Struktur Organisasi & Tim Pengajar', 'Organisation & Teaching Team'], desc: ['Pimpinan, staf, dan instruktur UPB.', 'Leaders, staff and instructors.'] },
      { path: '/profil/fasilitas-dan-laboratorium-bahasa', title: ['Fasilitas & Laboratorium Bahasa', 'Facilities & Language Laboratory'], desc: ['Ruang kelas, laboratorium, dan pusat ujian.', 'Classrooms, laboratories and test centre.'] },
      { path: '/profil/akreditasi-dan-standar-mutu', title: ['Akreditasi & Standar Mutu', 'Accreditation & Quality Standards'], desc: ['Standar mutu layanan pelatihan dan ujian.', 'Quality standards for training and testing.'] },
      { path: '/profil/kebijakan-privasi-dan-integritas-akademik', title: ['Kebijakan Privasi & Integritas Akademik', 'Privacy Policy & Academic Integrity'], desc: ['Perlindungan data peserta dan aturan integritas ujian.', 'Participant data protection and exam integrity rules.'] },
    ],
  },
  {
    path: '/sertifikasi', title: ['Sertifikasi', 'Certification'],
    desc: ['Tes bahasa terstandar: katalog, jadwal, pendaftaran, dan validasi sertifikat.', 'Standardised language tests: catalogue, schedule, registration and certificate validation.'],
    children: [
      { path: '/sertifikasi/katalog-tes', title: ['Katalog Tes', 'Test Catalogue'], desc: ['TOEFL ITP/iBT, IELTS, JLPT, HSK, TOPIK, UKBI, dan lainnya.', 'TOEFL ITP/iBT, IELTS, JLPT, HSK, TOPIK, UKBI and more.'] },
      { path: '/sertifikasi/jadwal-dan-kuota-ujian', title: ['Jadwal & Kuota Ujian', 'Exam Schedule & Quota'], desc: ['Jadwal ujian terdekat dan sisa kuota real-time.', 'Upcoming exams with live remaining quota.'] },
      { path: '/sertifikasi/panduan-pendaftaran-dan-persyaratan', title: ['Panduan Pendaftaran & Persyaratan', 'Registration Guide & Requirements'], desc: ['Langkah daftar, berkas, dan ketentuan ujian.', 'Registration steps, documents and exam rules.'] },
      { path: '/sertifikasi/simulasi-dan-placement-test', title: ['Simulasi & Placement Test', 'Simulation & Placement Test'], desc: ['Ukur level awal Anda dan dapatkan rekomendasi program.', 'Measure your starting level and get programme recommendations.'] },
      { path: '/sertifikasi/cek-kelulusan-dan-validasi-sertifikat', title: ['Cek Kelulusan & Validasi Sertifikat', 'Check Result & Validate Certificate'], desc: ['Verifikasi keaslian sertifikat dengan kode atau QR.', 'Verify a certificate with its code or QR.'] },
    ],
  },
  {
    path: '/pelatihan', title: ['Pelatihan', 'Training'],
    desc: ['Program reguler, intensif, dan kelas khusus fakultas/dosen.', 'Regular, intensive and faculty/lecturer-specific programmes.'],
    children: [
      { path: '/pelatihan/program-reguler', title: ['Program Reguler', 'Regular Programmes'], desc: ['General English, bahasa asing kedua, dan BIPA.', 'General English, second foreign languages and BIPA.'] },
      { path: '/pelatihan/program-intensif', title: ['Program Intensif', 'Intensive Programmes'], desc: ['Persiapan skor kelulusan, sidang, dan publikasi ilmiah.', 'Score preparation, thesis defence and academic publication.'] },
      { path: '/pelatihan/kelas-khusus-fakultas-dan-dosen', title: ['Kelas Khusus Fakultas & Dosen', 'Faculty & Lecturer Classes'], desc: ['Kelas yang dirancang sesuai kebutuhan fakultas dan dosen.', 'Classes tailored to faculties and lecturers.'] },
      { path: '/pelatihan/silabus-dan-kurikulum', title: ['Silabus & Kurikulum', 'Syllabus & Curriculum'], desc: ['Rincian modul tiap program.', 'Module breakdown for each programme.'] },
      { path: '/pelatihan/biaya-beasiswa-dan-skema-subsidi', title: ['Biaya, Beasiswa & Skema Subsidi', 'Fees, Scholarships & Subsidies'], desc: ['Tarif program dan ujian serta skema bantuan biaya.', 'Programme and exam fees and financial support.'] },
    ],
  },
  {
    path: '/magang-luar-negeri', title: ['Magang Luar Negeri', 'Overseas Internship'],
    desc: ['Persiapan bahasa dan komunikasi kerja untuk mahasiswa yang magang di luar negeri.', 'Language and workplace-communication preparation for overseas interns.'],
    children: [
      { path: '/magang-luar-negeri/alur-persiapan-bahasa', title: ['Alur Persiapan Bahasa', 'Language Preparation Pathway'], desc: ['Tahapan persiapan bersama unit kerja sama kampus.', 'Preparation steps with the campus international office.'] },
      { path: '/magang-luar-negeri/bootcamp-bahasa-dan-komunikasi-kerja', title: ['Bootcamp Bahasa & Komunikasi Kerja', 'Language & Workplace Communication Bootcamp'], desc: ['Pelatihan intensif komunikasi di tempat kerja.', 'Intensive workplace communication training.'] },
      { path: '/magang-luar-negeri/simulasi-wawancara-dan-etika-lintas-budaya', title: ['Simulasi Wawancara & Etika Lintas Budaya', 'Interview Simulation & Cross-cultural Etiquette'], desc: ['Latihan wawancara dan etika kerja lintas budaya.', 'Interview practice and cross-cultural work etiquette.'] },
      { path: '/magang-luar-negeri/dokumen-dan-terminologi-bidang', title: ['Dokumen & Terminologi Bidang', 'Documents & Field Terminology'], desc: ['CV, motivation letter, SOP lab/industri, dan istilah bidang.', 'CV, motivation letter, lab/industry SOPs and field terms.'] },
      { path: '/magang-luar-negeri/jejak-alumni-magang-luar-negeri', title: ['Jejak Alumni Magang Luar Negeri', 'Overseas Internship Alumni Trail'], desc: ['Peta perjalanan alumni di berbagai negara tujuan.', 'Alumni journeys across destination countries.'] },
    ],
  },
  {
    path: '/jadwal-dan-kegiatan', title: ['Jadwal & Kegiatan', 'Schedule & Activities'],
    desc: ['Kalender akademik UPB, workshop, kompetisi, dan dokumentasi kegiatan.', 'UPB calendar, workshops, competitions and activity archive.'],
    children: [
      { path: '/jadwal-dan-kegiatan/kalender-akademik-upb', title: ['Kalender Akademik UPB', 'UPB Academic Calendar'], desc: ['Pelatihan, sertifikasi, workshop, dan placement dalam satu kalender.', 'Training, certification, workshops and placement in one calendar.'] },
      { path: '/jadwal-dan-kegiatan/workshop-dan-seminar', title: ['Workshop & Seminar', 'Workshops & Seminars'], desc: ['Speaking Club, Academic Writing, Culture Talk.', 'Speaking Club, Academic Writing, Culture Talk.'] },
      { path: '/jadwal-dan-kegiatan/kompetisi-bahasa', title: ['Kompetisi Bahasa', 'Language Competitions'], desc: ['Debat, pidato, dan penerjemahan.', 'Debate, speech and translation.'] },
      { path: '/jadwal-dan-kegiatan/arsip-dan-dokumentasi', title: ['Arsip & Dokumentasi', 'Archive & Documentation'], desc: ['Kegiatan yang telah berlangsung beserta dokumentasinya.', 'Past activities and their documentation.'] },
    ],
  },
  {
    path: '/peserta-dan-komunitas', title: ['Peserta & Komunitas', 'Participants & Community'],
    desc: ['Direktori, angkatan, capaian skor, dan forum belajar bersama.', 'Directory, cohorts, score achievements and peer-learning forum.'],
    children: [
      { path: '/peserta-dan-komunitas/direktori-peserta-aktif', title: ['Direktori Peserta Aktif', 'Active Participant Directory'], desc: ['Hanya peserta yang memberi izin publikasi.', 'Only participants who gave publication consent.'] },
      { path: '/peserta-dan-komunitas/kohort-dan-angkatan', title: ['Kohort & Angkatan', 'Cohorts'], desc: ['Angkatan peserta UPB.', 'UPB participant cohorts.'] },
      { path: '/peserta-dan-komunitas/hall-of-fame-dan-capaian-skor', title: ['Hall of Fame & Capaian Skor', 'Hall of Fame & Score Achievements'], desc: ['Capaian skor terbaik peserta.', 'Top participant scores.'] },
      { path: '/peserta-dan-komunitas/forum-peer-learning-dan-language-buddy', title: ['Forum Peer Learning & Language Buddy', 'Peer Learning Forum & Language Buddy'], desc: ['Belajar bersama dan cari teman latihan bahasa.', 'Learn together and find a language partner.'] },
    ],
  },
  {
    path: '/testimoni-dan-dampak', title: ['Testimoni & Dampak', 'Testimonials & Impact'],
    desc: ['Cerita peserta, ulasan mitra, dan laporan dampak tahunan.', 'Participant stories, partner reviews and annual impact reports.'],
    children: [
      { path: '/testimoni-dan-dampak/cerita-peserta-dan-alumni', title: ['Cerita Peserta & Alumni', 'Participant & Alumni Stories'], desc: ['Pengalaman belajar dan magang.', 'Learning and internship experiences.'] },
      { path: '/testimoni-dan-dampak/video-testimoni', title: ['Video Testimoni', 'Video Testimonials'], desc: ['Kesan peserta dalam video.', 'Participant impressions on video.'] },
      { path: '/testimoni-dan-dampak/ulasan-mitra-dan-penguji', title: ['Ulasan Mitra & Penguji', 'Partner & Examiner Reviews'], desc: ['Pandangan mitra dan penguji.', 'Views from partners and examiners.'] },
      { path: '/testimoni-dan-dampak/laporan-dampak-tahunan', title: ['Laporan Dampak Tahunan', 'Annual Impact Report'], desc: ['Ringkasan capaian dan dampak layanan per tahun.', 'Yearly summary of results and impact.'] },
    ],
  },
  {
    path: '/sumber-belajar', title: ['Sumber Belajar', 'Learning Resources'],
    desc: ['Latihan soal mandiri, glosarium, rekaman kelas, dan alat bantu belajar.', 'Self-practice questions, glossary, class recordings and learning tools.'],
    children: [
      { path: '/sumber-belajar/bank-soal-dan-latihan-mandiri', title: ['Bank Soal & Latihan Mandiri', 'Question Bank & Self-practice'], desc: ['Latihan soal dengan pembahasan.', 'Practice questions with explanations.'] },
      { path: '/sumber-belajar/glosarium-akademik-dan-industri', title: ['Glosarium Akademik & Industri', 'Academic & Industry Glossary'], desc: ['Istilah akademik dan dunia kerja (ID–EN).', 'Academic and workplace terms (ID–EN).'] },
      { path: '/sumber-belajar/rekaman-kelas-dan-modul-pdf', title: ['Rekaman Kelas & Modul PDF', 'Class Recordings & PDF Modules'], desc: ['Materi untuk belajar ulang.', 'Material for revision.'] },
      { path: '/sumber-belajar/rekomendasi-alat-dan-aplikasi', title: ['Rekomendasi Alat & Aplikasi', 'Recommended Tools & Apps'], desc: ['Kamus, referensi, dan aplikasi pendukung.', 'Dictionaries, references and supporting apps.'] },
    ],
  },
  {
    path: '/layanan-dan-bantuan', title: ['Layanan & Bantuan', 'Services & Help'],
    desc: ['FAQ, pengajuan surat, layanan aksesibilitas, dan tiket bantuan.', 'FAQ, letter requests, accessibility services and help tickets.'],
    children: [
      { path: '/layanan-dan-bantuan/faq', title: ['FAQ', 'FAQ'], desc: ['Pertanyaan yang sering diajukan.', 'Frequently asked questions.'] },
      { path: '/layanan-dan-bantuan/pengajuan-surat-keterangan-dan-legalisir', title: ['Pengajuan Surat Keterangan & Legalisir', 'Certificate Letters & Legalisation'], desc: ['Ajukan surat keterangan atau legalisir sertifikat.', 'Request a certificate letter or legalisation.'] },
      { path: '/layanan-dan-bantuan/layanan-aksesibilitas-disabilitas', title: ['Layanan Aksesibilitas Disabilitas', 'Disability Accessibility Services'], desc: ['Akomodasi ujian dan pelatihan yang layak.', 'Reasonable accommodations for tests and training.'] },
      { path: '/layanan-dan-bantuan/kontak-dan-tiket-bantuan', title: ['Kontak & Tiket Bantuan', 'Contact & Help Tickets'], desc: ['Hubungi kami dan lacak tiket.', 'Contact us and track your ticket.'] },
    ],
  },
];
