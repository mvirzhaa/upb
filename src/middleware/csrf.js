const crypto = require('crypto');

// Token per sesi, dibuat malas (lazy) agar pengunjung/bot yang tidak membuka form tidak membuat sesi.
// Form multipart menyertakan token di query string (?_csrf=...) karena body belum terurai saat verifikasi.
function timingSafeEq(a, b) {
  const A = Buffer.from(String(a)); const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

module.exports = function csrf(req, res, next) {
  if (!req.session) return next(new Error('Session belum aktif'));
  // Fungsi (bukan getter) agar tetap malas: Express menyalin res.locals saat render,
  // dan getter akan terpanggil di setiap halaman sehingga membuat sesi untuk semua pengunjung.
  res.locals.csrfToken = function csrfToken() {
    if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
    return req.session.csrf;
  };
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const sent = (req.body && req.body._csrf) || req.query._csrf || req.get('x-csrf-token');
  if (!sent || !req.session.csrf || !timingSafeEq(sent, req.session.csrf)) {
    return res.status(403).render('error', { layout: 'layouts/public', code: 403, message: 'Sesi formulir kedaluwarsa atau tidak valid. Muat ulang halaman lalu coba lagi.' });
  }
  next();
};
