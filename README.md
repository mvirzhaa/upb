# UPB UIKA — Website Unit Pelayanan Bahasa

Node.js 22 + Express + EJS + PostgreSQL 16. Dwibahasa (ID/EN), gaya mengikuti website INCO UIKA.
Sitemap, menu, breadcrumb, `sitemap.xml` dan halaman CMS semuanya diturunkan dari satu berkas: `src/sitemap.js`.

## Menjalankan (lokal)

1. Siapkan PostgreSQL, buat database & pengguna, mis.:
   ```sql
   CREATE USER upb WITH PASSWORD 'ganti_ini'; CREATE DATABASE upb OWNER upb;
   ```
2. `cp .env.example .env` lalu isi `DATABASE_URL`, `SESSION_SECRET` (min. 32 karakter acak), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (boleh kosong: dibuatkan acak dan dicetak sekali di terminal).
3. `npm install`
4. Pilih salah satu:
   - **Produksi / data awal saja:** `npm run setup` (skema + konten dasar: tes, program, bank soal, FAQ, glosarium, halaman profil, 1 akun admin).
   - **Percobaan:** `npm run setup:demo` (ditambah peserta, instruktur, mitra, sesi ujian, batch, sertifikat, forum, testimoni *contoh*).
5. `npm start` → http://localhost:3000

**Jangan jalankan `seed:demo` di produksi**: membuat akun dengan kata sandi yang diketahui dan sertifikat/testimoni fiktif.

Akun contoh (hanya setelah `setup:demo`, kata sandi seragam `Demo#2026upb`):
`instruktur1@contoh.test`, `peserta1@contoh.test` … `peserta8@contoh.test`, `fakultas@contoh.test`, `mitra@contoh.test`. Admin: sesuai `.env` / dicetak saat seed.

## Peta halaman

| Bagian | Isi |
|---|---|
| Publik | Beranda, Profil, Sertifikasi (katalog, jadwal & kuota, pendaftaran ujian, placement test, validasi QR), Pelatihan, Magang LN, Jadwal & Kegiatan, Peserta & Komunitas, Testimoni, Sumber Belajar, Layanan & Bantuan |
| `/dashboard-peserta` | modul, kehadiran, skor, magang, profil & izin publikasi |
| `/dashboard-instruktur` | absensi, skor, rubrik penilaian, bank soal |
| `/dashboard-mitra-atau-fakultas` | rekap peserta (per fakultas / per mitra), ekspor CSV |
| `/dashboard-admin-upb` | ringkasan, penerbitan & pencabutan sertifikat, ekspor, jejak audit, **CRUD 31 jenis konten** (`/dashboard-admin-upb/konten/...`) |

## Keamanan yang sudah ditangani
CSRF per sesi, sesi diregenerasi saat login, rate limit (global, formulir, login, pencarian), honeypot, kuota ujian dikunci dalam transaksi (`FOR UPDATE`), kode sertifikat acak, NIM disamarkan di verifikasi publik, data peserta publik hanya bila ada izin & dianonimkan, perlindungan formula-injection di CSV, whitelist unggahan (tanpa SVG), HTML admin disanitasi, CSP tanpa inline script, kata sandi bcrypt.

## Uji
`npm run setup:demo && npm run smoke` — ±380 pemeriksaan: semua rute sitemap (ID & EN), alur formulir, login tiap peran, pembatasan akses, CRUD semua resource, ekspor CSV, kuota, sanitasi HTML. Uji ini bisa diulang.

## Yang perlu Anda ganti sebelum tayang
- `public/img/logo-uika.png` hanya potongan resolusi rendah dari tangkapan layar → ganti dengan logo resmi.
- Telepon/email/alamat di pengaturan (Admin → Pengaturan) mengikuti contoh INCO.
- Nama staf, fasilitas, soal latihan, FAQ, glosarium, dan teks profil adalah **contoh** — ganti lewat Admin.
- Biaya tes pada seed adalah angka contoh.
- Produksi: `NODE_ENV=production`, di belakang HTTPS/reverse proxy (`trust proxy` aktif), cadangkan database secara berkala.
