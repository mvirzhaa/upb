// Uji asap: menjalankan aplikasi pada port acak dan memeriksa semua rute utama.
// Jalankan setelah `npm run setup:demo`.
process.env.NODE_ENV = 'test';
require('dotenv').config();
const http = require('http');
const sitemap = require('../src/sitemap');
const { many, pool } = require('../src/db');
const app = require('../src/server');

const DEMO_PW = 'Demo#2026upb';
let base; let fails = 0; let passes = 0;

function client() {
  const jar = {};
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  async function req(method, path, form, extra = {}) {
    const headers = { cookie: cookie(), ...extra.headers };
    let body;
    if (form) { body = new URLSearchParams(form).toString(); headers['content-type'] = 'application/x-www-form-urlencoded'; }
    const r = await fetch(base + path, { method, headers, body, redirect: 'manual' });
    (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach((c) => { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); });
    const text = r.status >= 300 && r.status < 400 ? '' : await r.text();
    return { status: r.status, text, loc: r.headers.get('location') };
  }
  const csrf = (html) => (html.match(/name="_csrf" value="([^"]+)"/) || [])[1];
  return { req, csrf, jar };
}

function check(name, ok, info = '') {
  if (ok) passes++; else { fails++; console.log('  ✗ ' + name + (info ? ' — ' + info : '')); }
}
const bad = (t) => /undefined|\[object Object\]|NaN|Cannot read|ReferenceError|is not defined/.test(t.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, ''));

async function get(c, path, want = 200) {
  const r = await c.req('GET', path);
  const ok = r.status === want && (want !== 200 || !bad(r.text));
  check('GET ' + path + ' → ' + want, ok, `status ${r.status}${r.status === 200 && bad(r.text) ? ' | ' + (r.text.match(/.{0,60}(undefined|\[object Object\]|NaN|Cannot read|ReferenceError|is not defined).{0,60}/) || [''])[0].replace(/\s+/g, ' ') : ''}`);
  return r;
}
async function login(email, pw = DEMO_PW, path = '/masuk') {
  const c = client();
  const g = await c.req('GET', path);
  const r = await c.req('POST', path, { _csrf: c.csrf(g.text), email, password: pw, next: '' });
  check('login ' + email, r.status === 302, 'status ' + r.status + ' ' + (r.loc || ''));
  return c;
}

(async () => {
  // bersihkan sisa uji sebelumnya agar uji bisa diulang
  const { query: q0 } = require('../src/db');
  await q0(`DELETE FROM certificates WHERE holder_name = 'Penerima Uji'`);
  await q0(`DELETE FROM exam_registrations WHERE email LIKE 'smoke@%' OR email LIKE 'kuota%@contoh.test'`);
  await q0(`DELETE FROM tickets WHERE name = 'Uji Smoke'`);
  await q0(`DELETE FROM letter_requests WHERE name = 'Uji Smoke'`);
  await q0(`DELETE FROM accessibility_requests WHERE name = 'Uji Smoke'`);
  await q0(`DELETE FROM users WHERE email LIKE 'smoke%@contoh.test'`);
  const server = http.createServer(app).listen(0);
  base = 'http://127.0.0.1:' + server.address().port;
  const anon = client();

  console.log('· halaman publik (ID & EN)');
  const paths = ['/'];
  sitemap.forEach((s) => { paths.push(s.path); s.children.forEach((c) => paths.push(c.path)); });
  paths.push('/cari?q=toefl', '/cari?q=x', '/sitemap.xml', '/robots.txt', '/jadwal-dan-kegiatan/kalender.ics', '/masuk', '/daftar',
    '/jadwal-dan-kegiatan/kalender-akademik-upb?bulan=2026-12&jenis=workshop', '/layanan-dan-bantuan/faq?q=sertifikat', '/sumber-belajar/glosarium-akademik-dan-industri?q=magang&domain=industri&huruf=M',
    '/sertifikasi/simulasi-dan-placement-test?bahasa=Bahasa%20Inggris', '/sumber-belajar/bank-soal-dan-latihan-mandiri?bahasa=Bahasa%20Inggris', '/magang-luar-negeri/jejak-alumni-magang-luar-negeri?negara=Jepang');
  const tests = await many('SELECT slug FROM tests WHERE published');
  tests.forEach((t) => paths.push('/sertifikasi/katalog-tes/' + t.slug));
  (await many('SELECT slug FROM programs')).forEach((p) => paths.push('/pelatihan/program/' + p.slug));
  (await many('SELECT slug FROM events')).forEach((e) => paths.push('/jadwal-dan-kegiatan/event/' + e.slug));
  (await many('SELECT id FROM exam_sessions WHERE exam_date >= CURRENT_DATE')).forEach((s) => paths.push('/sertifikasi/daftar/' + s.id));
  (await many('SELECT id FROM forum_threads')).forEach((t) => paths.push('/peserta-dan-komunitas/forum-peer-learning-dan-language-buddy/' + t.id));
  const cert = await many('SELECT code FROM certificates LIMIT 1');
  if (cert[0]) paths.push('/sertifikasi/cek-kelulusan-dan-validasi-sertifikat?kode=' + cert[0].code, `/sertifikasi/qr/${cert[0].code}.svg`);
  paths.push('/sertifikasi/cek-kelulusan-dan-validasi-sertifikat?kode=TIDAKADA');
  for (const p of paths) await get(anon, p);
  await anon.req('GET', '/bahasa/en');
  for (const p of ['/', '/sertifikasi', '/pelatihan/program-reguler', '/jadwal-dan-kegiatan/kalender-akademik-upb', '/profil/visi-misi-dan-tata-kelola', '/peserta-dan-komunitas/direktori-peserta-aktif', '/testimoni-dan-dampak/cerita-peserta-dan-alumni']) await get(anon, p);
  await anon.req('GET', '/bahasa/id');
  await get(anon, '/halaman-tidak-ada', 404);
  await get(anon, '/dashboard-admin-upb', 302);
  await get(anon, '/dashboard-peserta', 302);

  console.log('· alur formulir publik');
  { // daftar ujian (kuota)
    const s = (await many(`SELECT id FROM exam_sessions WHERE exam_date >= CURRENT_DATE AND status='open' ORDER BY id LIMIT 1`))[0];
    const g = await anon.req('GET', '/sertifikasi/daftar/' + s.id);
    const bad1 = await anon.req('POST', '/sertifikasi/daftar/' + s.id, { name: 'X' });
    check('POST tanpa CSRF ditolak', bad1.status === 403, 'status ' + bad1.status);
    const r = await anon.req('POST', '/sertifikasi/daftar/' + s.id, { _csrf: anon.csrf(g.text), name: 'Uji Smoke', email: 'smoke@contoh.test', phone: '08123456789', agree: '1' });
    check('daftar ujian → redirect konfirmasi', r.status === 302 && /pendaftaran\//.test(r.loc || ''), r.status + ' ' + r.loc);
    if (r.loc) await get(anon, r.loc);
    const inval = await anon.req('POST', '/sertifikasi/daftar/' + s.id, { _csrf: anon.csrf(g.text), name: '', email: 'bukan-email', agree: '1' });
    check('daftar ujian tidak valid → 422', inval.status === 422, 'status ' + inval.status);
  }
  { // quiz
    const g = await anon.req('GET', '/sertifikasi/simulasi-dan-placement-test?bahasa=Bahasa%20Inggris');
    const ids = (g.text.match(/name="qids" value="([^"]+)"/) || [])[1];
    const r = await anon.req('POST', '/sertifikasi/simulasi-dan-placement-test', { _csrf: anon.csrf(g.text), bahasa: 'Bahasa Inggris', qids: ids, ['q_' + String(ids).split(',')[0]]: 'b' });
    check('placement submit → 200', r.status === 200 && !bad(r.text), 'status ' + r.status);
    const g2 = await anon.req('GET', '/sumber-belajar/bank-soal-dan-latihan-mandiri?bahasa=Bahasa%20Inggris');
    const ids2 = (g2.text.match(/name="qids" value="([^"]+)"/) || [])[1];
    const r2 = await anon.req('POST', '/sumber-belajar/bank-soal-dan-latihan-mandiri', { _csrf: anon.csrf(g2.text), bahasa: 'Bahasa Inggris', qids: ids2 });
    check('latihan submit → 200', r2.status === 200 && !bad(r2.text), 'status ' + r2.status);
  }
  for (const [path, data, label] of [
    ['/layanan-dan-bantuan/kontak-dan-tiket-bantuan', { name: 'Uji Smoke', email: 's@contoh.test', category: 'Umum', subject: 'Uji tiket otomatis', message: 'Ini pesan uji otomatis.' }, 'tiket'],
    ['/layanan-dan-bantuan/pengajuan-surat-keterangan-dan-legalisir', { name: 'Uji Smoke', email: 's@contoh.test', kind: 'legalisir', purpose: 'Uji otomatis', copies: '2' }, 'surat'],
    ['/layanan-dan-bantuan/layanan-aksesibilitas-disabilitas', { name: 'Uji Smoke', email: 's@contoh.test', need_type: 'Waktu tambahan ujian', agree: '1' }, 'aksesibilitas'],
  ]) {
    const g = await anon.req('GET', path);
    const r = await anon.req('POST', path, { _csrf: anon.csrf(g.text), ...data });
    check('kirim ' + label, r.status === 302, 'status ' + r.status);
    if (r.loc) { const f = await get(anon, r.loc); if (label === 'tiket' || label === 'surat') check('lacak ' + label + ' tampil', /Tanggapan|Diperbarui|Updated/.test(f.text)); }
    const e = await anon.req('POST', path, { _csrf: anon.csrf(g.text), name: '', email: 'x' });
    check('validasi ' + label + ' → 422', e.status === 422, 'status ' + e.status);
  }
  { // pendaftaran akun baru
    const c = client();
    const g = await c.req('GET', '/daftar');
    const r = await c.req('POST', '/daftar', { _csrf: c.csrf(g.text), name: 'Akun Smoke', email: `smoke${Date.now()}@contoh.test`, password: 'KataSandi123', password2: 'KataSandi123', agree: '1' });
    check('registrasi akun → redirect dashboard', r.status === 302 && /dashboard-peserta/.test(r.loc || ''), r.status + ' ' + r.loc);
    await get(c, '/dashboard-peserta'); await get(c, '/dashboard-peserta/profil'); await get(c, '/akun');
    await get(c, '/dashboard-admin-upb', 404 === 0 ? 404 : 403);
  }

  console.log('· peserta');
  { const c = await login('peserta1@contoh.test');
    for (const p of ['/dashboard-peserta', '/dashboard-peserta/profil', '/akun', '/pelatihan/program/general-english', '/peserta-dan-komunitas/forum-peer-learning-dan-language-buddy']) await get(c, p);
    await get(c, '/dashboard-instruktur', 403); await get(c, '/dashboard-admin-upb', 403); await get(c, '/dashboard-mitra-atau-fakultas', 403);
    const pg = await c.req('GET', '/dashboard-peserta');
    const tok = c.csrf(pg.text);
    const m = (pg.text.match(/action="(\/dashboard-peserta\/modul\/\d+\/\d+)"/) || [])[1];
    if (m) { const r = await c.req('POST', m, { _csrf: tok }); check('toggle modul', r.status === 302); }
    const r2 = await c.req('POST', '/dashboard-peserta/magang', { _csrf: tok, status: 'seleksi', destination_country: 'Jepang', target_test: 'JLPT', target_score: '3', public_story: '1' });
    check('simpan magang', r2.status === 302);
    const r3 = await c.req('POST', '/dashboard-peserta/profil', { _csrf: tok, nim: '2310001', consent_public: '1' });
    check('simpan profil', r3.status === 302);
    const bt = (await many(`SELECT b.id FROM batches b WHERE status='open' ORDER BY id LIMIT 1`))[0];
    await require('../src/db').query(`DELETE FROM enrollments WHERE batch_id = $1 AND user_id = (SELECT id FROM users WHERE email='peserta1@contoh.test')`, [bt.id]);
    const pgd = await c.req('GET', '/pelatihan/program/persiapan-skor-kelulusan');
    check('form daftar batch tampil', /\/pelatihan\/daftar\//.test(pgd.text));
    const r4 = await c.req('POST', '/pelatihan/daftar/' + bt.id, { _csrf: c.csrf(pgd.text) });
    check('daftar batch', r4.status === 302);
  }

  console.log('· instruktur');
  { const c = await login('instruktur1@contoh.test');
    await get(c, '/dashboard-instruktur'); await get(c, '/dashboard-instruktur/rubrik'); await get(c, '/dashboard-instruktur/rubrik/baru'); await get(c, '/dashboard-instruktur/bank-soal');
    await get(c, '/dashboard-instruktur/bank-soal/baru');
    const b = (await many(`SELECT id FROM batches WHERE instructor_id = (SELECT id FROM users WHERE email='instruktur1@contoh.test') AND status='running' LIMIT 1`))[0];
    const pg = await get(c, '/dashboard-instruktur/batch/' + b.id);
    const tok = c.csrf(pg.text);
    const en = (await many('SELECT id FROM enrollments WHERE batch_id = $1 LIMIT 1', [b.id]))[0];
    check('absensi', (await c.req('POST', `/dashboard-instruktur/batch/${b.id}/absensi`, { _csrf: tok, tanggal: '2026-12-20', ['status_' + en.id]: 'hadir' })).status === 302);
    check('skor', (await c.req('POST', `/dashboard-instruktur/batch/${b.id}/skor`, { _csrf: tok, enrollment_id: en.id, kind: 'kelas', label: 'Kuis', score: '80', max_score: '100' })).status === 302);
    const rub = (await many(`SELECT id FROM rubrics LIMIT 1`))[0];
    check('penilaian', (await c.req('POST', `/dashboard-instruktur/batch/${b.id}/penilaian`, { _csrf: tok, enrollment_id: en.id, rubric_id: rub.id, mark_0: '4', mark_1: '4', mark_2: '3', mark_3: '4' })).status === 302);
    check('rubrik baru', (await c.req('POST', '/dashboard-instruktur/rubrik/baru', { _csrf: tok, name: 'Rubrik Uji', skill: 'Uji', criteria: 'A|5\nB|5' })).status === 302);
    const rr = (await many(`SELECT id FROM rubrics WHERE name='Rubrik Uji'`))[0];
    await get(c, `/dashboard-instruktur/rubrik/${rr.id}/edit`);
    check('hapus rubrik', (await c.req('POST', `/dashboard-instruktur/rubrik/${rr.id}/hapus`, { _csrf: tok })).status === 302);
    await get(c, '/dashboard-admin-upb', 403);
  }

  console.log('· mitra / fakultas');
  for (const em of ['fakultas@contoh.test', 'mitra@contoh.test']) { const c = await login(em);
    await get(c, '/dashboard-mitra-atau-fakultas'); await get(c, '/dashboard-mitra-atau-fakultas?status=berjalan'); await get(c, '/dashboard-mitra-atau-fakultas/ekspor.csv');
    await get(c, '/dashboard-peserta', 403); }

  console.log('· admin');
  { const ADMIN = process.env.ADMIN_PASSWORD_TEST;
    // admin dibuat acak; untuk uji, set kata sandi dari DB langsung
    const bcrypt = require('bcryptjs'); const { query } = require('../src/db');
    await query(`UPDATE users SET password_hash = $1 WHERE email = 'admin@uika-bogor.ac.id'`, [await bcrypt.hash(DEMO_PW, 10)]);
    const admRedir = await anon.req('GET', '/admin');
    check('/admin saat belum login mengarah ke /admin/masuk', admRedir.status === 302 && /\/admin\/masuk/.test(admRedir.loc || ''), admRedir.status + ' ' + admRedir.loc);
    const pubAdm = client(); const pgPub = await pubAdm.req('GET', '/masuk');
    const pubAdmPost = await pubAdm.req('POST', '/masuk', { _csrf: pubAdm.csrf(pgPub.text), email: 'admin@uika-bogor.ac.id', password: DEMO_PW });
    check('admin ditolak di /masuk publik', pubAdmPost.status === 401, 'status ' + pubAdmPost.status);
    const admPub = client(); const pgAdm = await admPub.req('GET', '/admin/masuk');
    const admPubPost = await admPub.req('POST', '/admin/masuk', { _csrf: admPub.csrf(pgAdm.text), email: 'peserta1@contoh.test', password: DEMO_PW });
    check('peserta ditolak di /admin/masuk', admPubPost.status === 401, 'status ' + admPubPost.status);
    const c = await login('admin@uika-bogor.ac.id', DEMO_PW, '/admin/masuk');
    const B = '/dashboard-admin-upb';
    for (const p of [B, B + '/sertifikat', B + '/sertifikat/terbitkan', B + '/ekspor', B + '/audit', B + '/batch', '/dashboard-instruktur', '/dashboard-mitra-atau-fakultas', '/akun']) await get(c, p, p === B + '/batch' ? 302 : 200);
    const b = (await many('SELECT id FROM batches LIMIT 1'))[0];
    await get(c, B + '/batch/' + b.id);
    const ek = ['pendaftar-ujian', 'peserta-pelatihan', 'kehadiran', 'skor', 'sertifikat', 'magang', 'tiket', 'surat', 'pengguna'];
    for (const e of ek) { const r = await get(c, `${B}/ekspor/${e}.csv`); check('csv ' + e, /^\uFEFF?[^\n]+/.test(r.text)); }

    // CRUD semua resource
    const { resources } = require('../src/admin/resources');
    console.log('  CRUD ' + Object.keys(resources).length + ' resource');
    for (const key of Object.keys(resources)) {
      const r = resources[key]; const u = `${B}/konten/${key}`;
      const l = await get(c, u);
      check(key + ' export.csv', (await c.req('GET', u + '/export.csv')).status === 200);
      await get(c, u + '?q=a');
      if (!r.noCreate) {
        const nf = await get(c, u + '/baru');
        check(key + ' form baru memuat _csrf', !!c.csrf(nf.text));
      }
      const first = (l.text.match(new RegExp(`href="${u.replace(/\//g, '\\/')}\\/([^"\\/]+)\\/edit"`)) || [])[1];
      if (first) await get(c, `${u}/${first}/edit`);
      else if (!['placement_attempts'].includes(key)) console.log('    (tidak ada baris untuk ' + key + ')');
    }
    // uji tulis: buat → ubah → hapus pada 'faqs'
    const tok = c.csrf((await c.req('GET', `${B}/konten/faqs/baru`)).text);
    const cr = await c.req('POST', `${B}/konten/faqs/baru?_csrf=${tok}`, { _csrf: tok, category: 'Uji', q_id: 'Pertanyaan uji?', q_en: 'Test?', a_id: 'Jawaban', a_en: 'Answer', sort: '99', published: '1' });
    check('CRUD buat faq', cr.status === 302, 'status ' + cr.status + ' ' + cr.text.slice(0, 80));
    const fq = (await many(`SELECT id FROM faqs WHERE category='Uji'`))[0];
    if (fq) {
      const up = await c.req('POST', `${B}/konten/faqs/${fq.id}/edit?_csrf=${tok}`, { _csrf: tok, category: 'Uji', q_id: 'Pertanyaan uji diubah?', a_id: 'Jawaban', published: '1' });
      check('CRUD ubah faq', up.status === 302, 'status ' + up.status);
      check('CRUD hapus faq', (await c.req('POST', `${B}/konten/faqs/${fq.id}/hapus`, { _csrf: tok })).status === 302);
    } else check('faq dibuat', false);
    // XSS di editor HTML dibersihkan
    const pgs = (await many(`SELECT id, slug FROM pages LIMIT 1`))[0];
    const form = await c.req('GET', `${B}/konten/pages/${pgs.id}/edit`);
    await c.req('POST', `${B}/konten/pages/${pgs.id}/edit?_csrf=${tok}`, { _csrf: tok, slug: pgs.slug, title_id: 'Judul', body_id: '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>', published: '1' });
    const saved = (await many('SELECT body_id FROM pages WHERE id = $1', [pgs.id]))[0].body_id;
    check('HTML admin disanitasi', !/<script|onerror/i.test(saved), saved);
    // terbitkan sertifikat
    const reg = (await many(`SELECT r.id FROM exam_registrations r WHERE status='confirmed' LIMIT 1`))[0];
    const ct = await get(c, `${B}/sertifikat/terbitkan?reg=${reg.id}`);
    const issue = await c.req('POST', `${B}/sertifikat/terbitkan`, { _csrf: c.csrf(ct.text), holder_name: 'Penerima Uji', test_id: (await many('SELECT id FROM tests LIMIT 1'))[0].id, score: '500', issued_date: '2026-12-20', registration_id: reg.id });
    check('terbitkan sertifikat', issue.status === 302, 'status ' + issue.status);
    const newc = (await many(`SELECT id, code FROM certificates WHERE holder_name='Penerima Uji'`))[0];
    if (newc) {
      check('cabut sertifikat', (await c.req('POST', `${B}/sertifikat/${newc.id}/status`, { _csrf: tok })).status === 302);
      const v = await anon.req('GET', '/verifikasi/' + newc.code); const v2 = await anon.req('GET', v.loc);
      check('verifikasi publik menampilkan DICABUT', /DICABUT|REVOKED/.test(v2.text));
    }
    // kelola batch
    const bb = (await many(`SELECT id FROM batches WHERE status = 'open' LIMIT 1`))[0];
    const bp = await get(c, `${B}/batch/${bb.id}`);
    const addr = await c.req('POST', `${B}/batch/${bb.id}/peserta`, { _csrf: c.csrf(bp.text), email: 'peserta7@contoh.test' });
    check('tambah peserta ke batch', addr.status === 302);
    // skenario kuota: batch kecil
    const q = (await many(`SELECT id, quota FROM exam_sessions WHERE quota = 6 LIMIT 1`))[0];
    if (q) {
      const g = await anon.req('GET', '/sertifikasi/daftar/' + q.id);
      const used = (await many(`SELECT count(*)::int AS n FROM exam_registrations WHERE session_id=$1 AND status<>'cancelled'`, [q.id]))[0].n;
      const results = [];
      for (let i = 0; i < 4; i++) { const r = await anon.req('POST', '/sertifikasi/daftar/' + q.id, { _csrf: anon.csrf(g.text), name: 'Kuota ' + i, email: `kuota${i}@contoh.test`, phone: '0811', agree: '1' }); results.push(r.status); }
      const after = (await many(`SELECT count(*)::int AS n FROM exam_registrations WHERE session_id=$1 AND status<>'cancelled'`, [q.id]))[0].n;
      check('kuota tidak terlampaui', after <= 6, `terisi ${after}/6 (awal ${used}), status ${results}`);
    }
  }

  server.close();
  console.log(`\nSelesai: ${passes} lolos, ${fails} gagal.`);
  await pool.end();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('Uji berhenti karena galat:', e); try { await pool.end(); } catch (_) {} process.exit(2); });
