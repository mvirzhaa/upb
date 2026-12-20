const util = require('../util');
const settings = require('../settings');
const sitemap = require('../sitemap');
const { many } = require('../db');

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

module.exports = async function locals(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const lang = cookies.upb_lang === 'en' ? 'en' : 'id';
    req.lang = lang;
    const S = await settings.load();

    res.locals.lang = lang;
    res.locals.t = (id, en) => (lang === 'en' && en ? en : id);
    // f(row,'title') -> title_en bila bahasa EN dan terisi, selain itu title_id
    res.locals.f = (row, field) => {
      if (!row) return '';
      if (lang === 'en' && row[field + '_en']) return row[field + '_en'];
      return row[field + '_id'] || row[field + '_en'] || '';
    };
    res.locals.setting = (key, fallback = '') => {
      const s = S[key];
      if (!s) return fallback;
      return (lang === 'en' && s.en) ? s.en : (s.id || fallback);
    };
    res.locals.sitemap = sitemap;
    res.locals.stitle = (node) => node.title[lang === 'en' ? 1 : 0];
    res.locals.sdesc = (node) => (node.desc || [])[lang === 'en' ? 1 : 0] || '';
    Object.assign(res.locals, {
      fmtDate: (d, o) => util.fmtDate(d, lang, o),
      fmtDateTime: (d) => util.fmtDateTime(d, lang),
      fmtTime: util.fmtTime,
      dtLocal: util.dtLocal,
      rupiah: util.rupiah,
      anonymize: util.anonymize,
      maskNim: util.maskNim,
      youtubeId: util.youtubeId,
      currentPath: req.path,
      currentUrl: req.originalUrl,
      title: '',
      lead: '',
      query: req.query,
      metaDescription: '',
      crumbs: [],
      bodyClass: '',
    });
    res.locals.flash = req.session && req.session.flash ? req.session.flash : null;
    if (req.session && req.session.flash) delete req.session.flash;
    req.flash = (type, msg) => { req.session.flash = { type, msg }; };
    const rawBase = (process.env.BASE_PATH || '').trim().replace(/\/+$/, '');
    const basePath = rawBase && !rawBase.startsWith('/') ? `/${rawBase}` : rawBase;
    res.locals.basePath = basePath;
    res.locals.baseUrl = (process.env.BASE_URL || `${req.protocol}://${req.get('host')}${basePath}`).replace(/\/+$/, '');
    next();
  } catch (e) { next(e); }
};
