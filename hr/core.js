/* ============================================================
   محرّك قوائم HR — مشترك بين صفحة البحث والرد الآلي ولوحة الإضافة
   كل قائمة مقسّمة إلى ملفات صغيرة حسب أول أربعة أحرف من الاسم،
   فيُحمَّل الجزء المطلوب وحده لا القائمة كلها.
   صيغة الصف: [الاسم, كتابة أخرى للاسم, قيمة1, قيمة2, …] بترتيب cols
   ============================================================ */
(function (root) {
  'use strict';
  var SHARDS = 64;

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0670\u0640\u200c-\u200f\u202a-\u202e]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئی]/g, 'ي').replace(/ؤ/g, 'و')
      .replace(/ء/g, '').replace(/[گک]/g, 'ك').replace(/چ/g, 'ج').replace(/پ/g, 'ب').replace(/ظ/g, 'ض')
      .replace(/[^\u0621-\u064A0-9a-zA-Z]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function flat(s) { return norm(s).replace(/ /g, ''); }
  function shardOf(s) {
    var k = flat(s).slice(0, 4), h = 7;
    for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
    var x = (h % SHARDS).toString(16);
    return x.length < 2 ? '0' + x : x;
  }
  /** يقسّم الصفوف؛ الاسم المكتوب بصورتين يُوضع في جزأيهما */
  function split(rows) {
    var out = {};
    rows.forEach(function (r) {
      var keys = {};
      keys[shardOf(r[0])] = 1;
      String(r[1] || '').split('|').forEach(function (a) { if (flat(a).length > 3) keys[shardOf(a)] = 1; });
      Object.keys(keys).forEach(function (k) { (out[k] = out[k] || []).push(r); });
    });
    return out;
  }
  /** 3 = الاسم من أوله، 2 = كلمات البحث بترتيبها مع نقص اسم في الوسط، 0 = لا */
  function score(name, q) {
    var fn = flat(name), fq = flat(q);
    if (!fq) return 0;
    if (fn.indexOf(fq) === 0) return 3;
    var ws = norm(q).split(' ');
    if (ws.length < 3 || fn.indexOf(ws[0]) !== 0) return 0;
    var nw = norm(name).split(' '), i = 0;
    for (var j = 0; j < nw.length && i < ws.length; j++) if (nw[j] === ws[i]) i++;
    return i === ws.length ? 2 : 0;
  }
  function rowScore(r, q) {
    var b = score(r[0], q);
    String(r[1] || '').split('|').forEach(function (a) { if (a.trim()) b = Math.max(b, score(a, q)); });
    return b;
  }
  function enough(q) { return norm(q).split(' ').length >= 2 && flat(q).length >= 5; }

  /* ---- التحميل ---- */
  var base = 'data/', cache = {}, man = null;
  function setBase(b) { base = b; cache = {}; man = null; }
  function manifest(fresh) {
    if (man && !fresh) return man;
    man = fetch(base + 'index.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (e) { man = null; throw e; });
    return man;
  }
  function shard(id, k) {
    var p = id + '/' + k;
    if (!cache[p]) cache[p] = fetch(base + p + '.json').then(function (r) {
      if (r.status === 404) return [];           // لا أسماء في هذا الجزء
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (e) { delete cache[p]; throw e; });
    return cache[p];
  }
  /** يعيد [{ds, row, s}] مرتّبة: المطابقة الأقوى أولاً */
  function search(q, only) {
    return manifest().then(function (m) {
      var list = m.lists.filter(function (d) { return !only || d.id === only; }), k = shardOf(q);
      return Promise.all(list.map(function (d) {
        return shard(d.id, k).then(function (rows) {
          return rows.map(function (r) { return { ds: d, row: r, s: rowScore(r, q) }; })
            .filter(function (x) { return x.s; });
        });
      })).then(function (a) {
        return [].concat.apply([], a).sort(function (x, y) { return y.s - x.s; });
      });
    });
  }
  var DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  /** تاريخ المراجعة YYYY-MM-DD: النص وهل انقضى */
  function when(d) {
    var p = String(d || '').split('-').map(Number);
    if (p.length !== 3 || !p[0]) return null;
    var end = new Date(p[0], p[1] - 1, p[2], 23, 59);
    return { text: DAYS[end.getDay()] + ' ' + p.join('/'), past: end < new Date() };
  }
  var api = { SHARDS: SHARDS, norm: norm, flat: flat, shardOf: shardOf, split: split, score: score,
    rowScore: rowScore, enough: enough, setBase: setBase, manifest: manifest, shard: shard, search: search, when: when };
  root.HR = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
