/* عرض نتيجة الاسم وعارض المستندات — مشترك بين البحث والرد الآلي */
(function (root) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeIcon(i) { return /^fa-[a-z0-9-]+$/.test(i || '') ? i : 'fa-list'; }
  function field(l, v) { return v ? '<div><small>' + esc(l) + '</small><b>' + esc(v) + '</b></div>' : ''; }

  function card(x, m) {
    var d = x.ds, r = x.row, info = '', btns = '';
    d.cols.forEach(function (c, i) {
      var v = r[i + 2];
      if (c === '@pages') {
        String(v || '').split(',').filter(Boolean).forEach(function (p) {
          if (!/^[a-z0-9]+-\d+$/.test(p)) return;
          var k = p.split('-')[0], no = (m.orders || {})[k] || '';
          btns += '<button type="button" class="b2" data-page="' + p + '"><i class="fa-solid fa-file-lines"></i> صفحة اسمك في الأمر ' + esc(no) + '</button>';
        });
      } else info += field(c, v);
    });
    (d.fixed || []).forEach(function (f) { info += field(f[0], f[1]); });
    var w = HR.when(d.visit);
    if (w) info += '<div class="' + (w.past ? 'past' : 'soon') + '"><small>موعد المراجعة' + (w.past ? ' (انتهى)' : '') + '</small><b>' + esc(w.text + (d.visitTime ? ' – ' + d.visitTime : '')) + '</b></div>';
    info += field('مكان المراجعة', d.place);
    var pi = d.cols.indexOf('@pages'), bk = {}; String(pi < 0 ? '' : r[pi + 2] || '').split(',').forEach(function (p) { bk['edu-' + p.split('-')[0]] = 1; });
    m.docs.forEach(function (o) {
      if ((d.docs || []).indexOf(o.id) >= 0 || bk[o.id])
        btns += '<button type="button" class="b2" data-doc="' + esc(o.id) + '"><i class="fa-solid fa-stamp"></i> ' + esc(o.title) + '</button>';
    });
    return '<article class="card"><header><span class="tag"><i class="fa-solid ' + safeIcon(d.icon) + '"></i> ' + esc(d.title) + '</span><h3>' + esc(r[0]) + '</h3></header>' +
      '<div class="info">' + info + '</div>' +
      ((d.papers || []).length ? '<details><summary>المستمسكات المطلوبة</summary><ol>' + d.papers.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol></details>' : '') +
      (d.note ? '<p class="note">' + esc(d.note) + '</p>' : '') +
      (btns ? '<div class="btns">' + btns + '</div>' : '') + '</article>';
  }

  /* ---- عارض المستندات ---- */
  function viewer(title, files) {
    var v = document.getElementById('viewer');
    if (!v) {
      v = document.createElement('div'); v.id = 'viewer';
      v.innerHTML = '<div class="vh"><b></b><button type="button" aria-label="إغلاق"><i class="fa-solid fa-xmark"></i></button></div><div class="vb"></div>';
      document.body.appendChild(v);
      v.querySelector('button').onclick = function () { v.classList.remove('on'); };
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') v.classList.remove('on'); });
    }
    v.querySelector('b').textContent = title;
    v.querySelector('.vb').innerHTML = files.map(function (f) {
      var pdf = /\.pdf$/i.test(f);
      return '<figure>' + (pdf ? '<a class="b1" target="_blank" rel="noopener" href="' + esc(f) + '"><i class="fa-solid fa-file-pdf"></i> فتح ملف PDF</a>' : '<img src="' + esc(f) + '" alt="' + esc(title) + '">') +
        '<a class="b1" download href="' + esc(f) + '"><i class="fa-solid fa-download"></i> تنزيل</a></figure>';
    }).join('');
    v.classList.add('on');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-page],[data-doc]'); if (!b) return;
    if (b.dataset.page) { viewer(b.textContent.trim(), ['orders/' + b.dataset.page + '.webp']); return; }
    HR.manifest().then(function (m) {
      var o = m.docs.filter(function (x) { return x.id === b.dataset.doc; })[0];
      if (o) viewer(o.title, o.files.map(function (f) { return 'docs/' + f; }));
    });
  });
  function wa(num, text) {
    var n = String(num || '').replace(/\D/g, ''); if (n.indexOf('0') === 0) n = '964' + n.slice(1);
    return n ? 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '') : '';
  }
  root.VIEW = { esc: esc, card: card, icon: safeIcon, wa: wa };
})(window);
