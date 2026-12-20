// Mesin CRUD generik untuk admin CMS (dan bank soal instruktur).
// Nama tabel/kolom hanya berasal dari konfigurasi (resources.js), bukan dari input pengguna.
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sanitizeHtml = require('sanitize-html');
const bcrypt = require('bcryptjs');
const { many, one, query } = require('../db');
const util = require('../util');
const { h, str, like, pager } = require('../routes/helpers');

const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'public', 'uploads');
const IMG_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const DOC_EXT = new Set(['.pdf', '.docx', '.doc', '.pptx', '.xlsx', '.mp3', '.mp4', '.zip', '.jpg', '.jpeg', '.png', '.webp']);

const HTML_OPTS = {
  allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'u', 'blockquote', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'span', 'div', 'small', 'figure', 'figcaption'],
  allowedAttributes: { a: ['href', 'title', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'], '*': ['class'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  transformTags: { a: (tag, attribs) => ({ tagName: 'a', attribs: { ...attribs, rel: 'noopener noreferrer' } }) },
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + path.extname(file.originalname).toLowerCase()),
});

function buildUpload(res) {
  const kinds = {};
  (res.fields || []).forEach((f) => { if (f.type === 'image' || f.type === 'file') kinds[f.name] = f.type; });
  return multer({
    storage, limits: { fileSize: 20 * 1024 * 1024, files: 4 },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const kind = kinds[file.fieldname];
      const ok = kind === 'image' ? IMG_EXT.has(ext) : (kind === 'file' ? DOC_EXT.has(ext) : false);
      cb(ok ? null : Object.assign(new Error('Jenis berkas tidak diizinkan: ' + file.originalname), { status: 400 }), ok);
    },
  }).any();
}

const q = (id) => '"' + String(id).replace(/"/g, '') + '"';

async function loadOptions(resCfg) {
  const out = {};
  for (const f of resCfg.fields) {
    if (f.type === 'fk') {
      const r = f.ref;
      const from = r.from || r.table;
      out[f.name] = await many(`SELECT ${r.value || 'id'} AS v, ${r.label} AS l FROM ${from}${r.where ? ' WHERE ' + r.where : ''} ORDER BY ${r.order || r.label} LIMIT 3000`);
    }
  }
  return out;
}

function optionsOf(f) {
  return (f.options || []).map((o) => (Array.isArray(o) ? { v: o[0], l: o[1] } : { v: o, l: o }));
}

async function parse(resCfg, req, existing, isCreate) {
  const b = req.body || {};
  const values = {}; const errors = [];
  const files = {};
  (req.files || []).forEach((fl) => { files[fl.fieldname] = fl; });
  for (const f of resCfg.fields) {
    if (f.readonly || f.virtual) continue;
    if (f.readonlyOnEdit && !isCreate) continue;
    const raw = b[f.name];
    const label = f.label || f.name;
    let v;
    switch (f.type) {
      case 'checkbox': v = !!raw && raw !== 'false' && raw !== '0'; break;
      case 'image': case 'file': {
        if (files[f.name]) v = '/uploads/' + files[f.name].filename;
        else if (b['_remove_' + f.name]) v = null;
        else continue; // pertahankan nilai lama
        break;
      }
      case 'password': {
        const pw = String(raw || '');
        if (!pw) { if (isCreate && f.required) errors.push(`${label} wajib diisi.`); continue; }
        if (pw.length < 8) { errors.push(`${label} minimal 8 karakter.`); continue; }
        values[f.target || f.name] = await bcrypt.hash(pw, 11);
        continue;
      }
      case 'number': {
        const s = String(raw === undefined ? '' : raw).trim().replace(',', '.');
        if (s === '') v = f.default !== undefined ? f.default : null;
        else { v = Number(s); if (!Number.isFinite(v)) { errors.push(`${label} harus berupa angka.`); continue; } }
        break;
      }
      case 'select': {
        const s = str(raw, 100);
        const opts = optionsOf(f);
        if (s === '') v = f.default !== undefined ? f.default : null;
        else if (!opts.some((o) => String(o.v) === s)) { errors.push(`${label}: pilihan tidak valid.`); continue; } else v = s;
        break;
      }
      case 'fk': {
        const s = String(raw === undefined ? '' : raw).trim();
        if (s === '') v = null; else if (!/^\d+$/.test(s)) { errors.push(`${label}: pilihan tidak valid.`); continue; } else v = parseInt(s, 10);
        break;
      }
      case 'date': {
        const s = str(raw, 10);
        if (s === '') v = null; else if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) { errors.push(`${label}: format tanggal tidak valid.`); continue; } else v = s;
        break;
      }
      case 'datetime': {
        const s = str(raw, 16);
        if (s === '') v = null; else if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) { errors.push(`${label}: format waktu tidak valid.`); continue; } else v = s;
        break;
      }
      case 'time': {
        const s = str(raw, 8);
        if (s === '') v = null; else if (!/^\d{2}:\d{2}(:\d{2})?$/.test(s)) { errors.push(`${label}: format jam tidak valid.`); continue; } else v = s;
        break;
      }
      case 'html': v = sanitizeHtml(String(raw || ''), HTML_OPTS).trim() || null; break;
      case 'textarea': v = String(raw || '').trim().slice(0, 20000) || null; break;
      case 'email': {
        v = str(raw, 254).toLowerCase() || null;
        if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { errors.push(`${label}: email tidak valid.`); continue; }
        break;
      }
      case 'url': {
        v = str(raw, 500) || null;
        if (v && !/^(https?:\/\/|\/)/i.test(v)) { errors.push(`${label}: harus diawali http://, https:// atau /.`); continue; }
        break;
      }
      case 'slug': {
        let s = str(raw, 160).toLowerCase();
        s = f.allowSlash ? s.replace(/[^a-z0-9/-]+/g, '-').replace(/\/{2,}/g, '/').replace(/^[-/]+|[-/]+$/g, '') : util.slugify(s);
        v = s || null; break;
      }
      case 'json': v = null; break;
      default: v = str(raw, 500) || null;
    }
    if (f.required && (v === null || v === '' || v === undefined) && !(f.type === 'checkbox')) {
      if (f.type === 'slug' && f.from) { /* dibuat otomatis di bawah */ } else { errors.push(`${label} wajib diisi.`); continue; }
    }
    if (v === null && f.default !== undefined && !['image', 'file'].includes(f.type)) v = f.default;
    values[f.name] = v;
  }
  // slug otomatis
  for (const f of resCfg.fields) {
    if (f.type === 'slug' && f.from && !values[f.name] && f.name in values) {
      const base = util.slugify(values[f.from] || (req.body || {})[f.from] || '');
      values[f.name] = base;
    }
  }
  return { values, errors };
}

async function uniqueSlug(resCfg, values, pk, id) {
  for (const f of resCfg.fields) {
    if (f.type !== 'slug' || !values[f.name]) continue;
    let base = values[f.name]; let n = 1; let cand = base;
    // eslint-disable-next-line no-await-in-loop
    while (await one(`SELECT 1 FROM ${resCfg.table} WHERE ${q(f.name)} = $1 AND ($2::text IS NULL OR ${q(pk)}::text <> $2)`, [cand, id === undefined ? null : String(id)])) {
      if (!f.from) { values.__dup = f.name; return; } // slug manual: biarkan galat unik muncul
      n += 1; cand = `${base}-${n}`;
    }
    values[f.name] = cand;
  }
}

function createCrud(cfg) {
  // cfg: { resources:{key:resCfg}, base, nav, single?:key, scope?:(resCfg,req)=>({sql,params}), canExport?:true, layout }
  const router = express.Router({ mergeParams: true });
  const P = cfg.single ? '' : '/:res';
  const getRes = (req) => {
    const key = cfg.single || req.params.res;
    const r = cfg.resources[key];
    if (!r) return null;
    r.key = key;
    return r;
  };
  const urlOf = (r) => `${cfg.base}${cfg.single ? '' : '/' + r.key}`;
  const render = (req, res, view, data) => res.render(view, { layout: cfg.layout || 'layouts/dashboard', nav: cfg.nav, base: cfg.base, groups: cfg.groups, ...data });

  function guard(req, res, next) {
    const r = getRes(req);
    if (!r) return next('route');
    req.rc = r;
    next();
  }

  // ---------- daftar
  router.get(P + '/', guard, h(async (req, res) => {
    const r = req.rc;
    const pk = r.pk || 'id';
    const page = parseInt(req.query.page, 10) || 1;
    const per = 20;
    const params = []; const where = [];
    const qq = str(req.query.q, 80);
    if (qq && r.search && r.search.length) {
      params.push(like(qq));
      where.push('(' + r.search.map((c) => `${c}::text ILIKE $${params.length}`).join(' OR ') + ')');
    }
    const activeFilters = {};
    (r.filters || []).forEach((f) => {
      const val = str(req.query[f.name], 60);
      if (val === '') return;
      if (f.options && !optionsOf(f).some((o) => String(o.v) === val)) return;
      activeFilters[f.name] = val;
      params.push(val);
      where.push(`${f.column || 't.' + q(f.name)}::text = $${params.length}`);
    });
    if (cfg.scope) {
      const sc = cfg.scope(r, req, params.length);
      if (sc) { where.push(sc.sql); params.push(...sc.params); }
    }
    const from = r.from || `${r.table} t`;
    const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = (await one(`SELECT count(*)::int AS n FROM ${from} ${W}`, params)).n;
    const pg = pager(total, page, per);
    const rows = await many(`SELECT ${r.select || 't.*'} FROM ${from} ${W} ORDER BY ${r.orderBy || `t.${q(pk)} DESC`} LIMIT ${per} OFFSET ${(pg.page - 1) * per}`, params);
    const filterOptions = {};
    for (const f of r.filters || []) {
      if (f.ref) filterOptions[f.name] = await many(`SELECT ${f.ref.value || 'id'} AS v, ${f.ref.label} AS l FROM ${f.ref.from || f.ref.table} ORDER BY ${f.ref.order || f.ref.label} LIMIT 500`);
    }
    render(req, res, 'admin/list', { r, rows, pg, q: qq, activeFilters, filterOptions, url: urlOf(r), pk, title: r.label, canExport: cfg.canExport !== false, optionsOf, util });
  }));

  // ---------- ekspor CSV
  router.get(P + '/export.csv', guard, h(async (req, res, next) => {
    if (cfg.canExport === false) return next();
    const r = req.rc; const pk = r.pk || 'id';
    const from = r.from || `${r.table} t`;
    const rows = await many(`SELECT ${r.select || 't.*'} FROM ${from} ORDER BY ${r.orderBy || `t.${q(pk)} DESC`} LIMIT 50000`);
    const cols = rows[0] ? Object.keys(rows[0]).filter((k) => !/password/i.test(k)) : [];
    await query('INSERT INTO audit_log (user_id, action, entity) VALUES ($1,$2,$3)', [req.user.id, 'export', r.table]);
    res.type('text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="${r.table}-${new Date().toISOString().slice(0, 10)}.csv"`).send(util.toCsv(rows, cols));
  }));

  // ---------- baru
  router.get(P + '/baru', guard, h(async (req, res, next) => {
    const r = req.rc;
    if (r.noCreate) return next();
    const row = {};
    r.fields.forEach((f) => { if (f.default !== undefined) row[f.name] = f.default; });
    Object.assign(row, r.prefill ? r.prefill(req) : {});
    render(req, res, 'admin/form', { r, row, errors: [], isNew: true, url: urlOf(r), options: await loadOptions(r), title: 'Tambah ' + r.singular, optionsOf, dtLocal: util.dtLocal });
  }));

  router.post(P + '/baru', guard, (req, res, next) => (req.rc.noCreate ? next('route') : buildUpload(req.rc)(req, res, next)), h(async (req, res) => {
    const r = req.rc; const pk = r.pk || 'id';
    const { values, errors } = await parse(r, req, null, true);
    if (r.before) await r.before(values, { req, isCreate: true, errors });
    if (!errors.length) await uniqueSlug(r, values, pk, undefined);
    if (values.__dup) { errors.push(`Nilai "${values.__dup}" sudah dipakai.`); delete values.__dup; }
    if (!errors.length) {
      try {
        const cols = Object.keys(values);
        const ins = await one(`INSERT INTO ${r.table} (${cols.map(q).join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING ${q(pk)} AS id`, cols.map((c) => values[c]));
        await query('INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1,$2,$3,$4)', [req.user.id, 'create', r.table, String(ins.id)]);
        if (r.after) await r.after({ req, id: ins.id, values });
        req.flash('success', `${r.singular} berhasil ditambahkan.`);
        return res.redirect(urlOf(r));
      } catch (e) {
        const m = pgMessage(e);
        if (!m) throw e;
        errors.push(m);
      }
    }
    render(req, res.status(422), 'admin/form', { r, row: { ...req.body }, errors, isNew: true, url: urlOf(r), options: await loadOptions(r), title: 'Tambah ' + r.singular, optionsOf, dtLocal: util.dtLocal });
  }));

  async function loadRow(r, req, id) {
    const pk = r.pk || 'id';
    const params = [id];
    let W = `t.${q(pk)}::text = $1`;
    if (cfg.scope) { const sc = cfg.scope(r, req, 1); if (sc) { W += ' AND ' + sc.sql; params.push(...sc.params); } }
    return one(`SELECT ${r.select || 't.*'} FROM ${r.from || `${r.table} t`} WHERE ${W}`, params);
  }

  // ---------- ubah
  router.get(P + '/:id/edit', guard, h(async (req, res, next) => {
    const r = req.rc;
    const row = await loadRow(r, req, req.params.id);
    if (!row) return next();
    render(req, res, 'admin/form', { r, row, errors: [], isNew: false, url: urlOf(r), options: await loadOptions(r), title: 'Ubah ' + r.singular, optionsOf, dtLocal: util.dtLocal });
  }));

  router.post(P + '/:id/edit', guard, (req, res, next) => buildUpload(req.rc)(req, res, next), h(async (req, res, next) => {
    const r = req.rc; const pk = r.pk || 'id';
    const existing = await loadRow(r, req, req.params.id);
    if (!existing) return next();
    const { values, errors } = await parse(r, req, existing, false);
    if (r.before) await r.before(values, { req, isCreate: false, existing, errors });
    if (!errors.length) await uniqueSlug(r, values, pk, req.params.id);
    if (values.__dup) { errors.push(`Nilai "${values.__dup}" sudah dipakai.`); delete values.__dup; }
    if (!errors.length) {
      try {
        const cols = Object.keys(values);
        if (cols.length) {
          await query(`UPDATE ${r.table} SET ${cols.map((c, i) => `${q(c)} = $${i + 1}`).join(', ')} WHERE ${q(pk)}::text = $${cols.length + 1}`, [...cols.map((c) => values[c]), req.params.id]);
        }
        await query('INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1,$2,$3,$4)', [req.user.id, 'update', r.table, String(req.params.id)]);
        if (r.after) await r.after({ req, id: req.params.id, values, existing });
        req.flash('success', `${r.singular} berhasil diperbarui.`);
        return res.redirect(urlOf(r));
      } catch (e) {
        const m = pgMessage(e);
        if (!m) throw e;
        errors.push(m);
      }
    }
    render(req, res.status(422), 'admin/form', { r, row: { ...existing, ...req.body }, errors, isNew: false, url: urlOf(r), options: await loadOptions(r), title: 'Ubah ' + r.singular, optionsOf, dtLocal: util.dtLocal });
  }));

  // ---------- hapus
  router.post(P + '/:id/hapus', guard, h(async (req, res, next) => {
    const r = req.rc; const pk = r.pk || 'id';
    if (r.noDelete) return next();
    if (r.protectSelf && String(req.params.id) === String(req.user.id)) { req.flash('error', 'Anda tidak dapat menghapus akun yang sedang dipakai.'); return res.redirect(urlOf(r)); }
    const existing = await loadRow(r, req, req.params.id);
    if (!existing) return next();
    try {
      await query(`DELETE FROM ${r.table} WHERE ${q(pk)}::text = $1`, [req.params.id]);
      await query('INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1,$2,$3,$4)', [req.user.id, 'delete', r.table, String(req.params.id)]);
      if (r.after) await r.after({ req, id: req.params.id, deleted: true });
      req.flash('success', `${r.singular} dihapus.`);
    } catch (e) {
      if (e.code === '23503') req.flash('error', `${r.singular} tidak dapat dihapus karena masih dipakai oleh data lain.`);
      else throw e;
    }
    res.redirect(urlOf(r));
  }));

  return router;
}

function pgMessage(e) {
  if (e.code === '23505') return 'Data dengan nilai unik tersebut sudah ada (duplikat).';
  if (e.code === '23503') return 'Referensi data tidak valid.';
  if (e.code === '23514') return 'Salah satu nilai tidak memenuhi aturan data.';
  if (e.code === '23502') return 'Ada kolom wajib yang belum diisi (' + (e.column || '?') + ').';
  if (e.code === '22P02' || e.code === '22007' || e.code === '22008') return 'Format salah satu nilai tidak valid.';
  return null;
}

module.exports = { createCrud, optionsOf };
