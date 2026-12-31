(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, esc = VIEW.esc, hits = [], shown = 0, MAN = null, run = 0;
  function more() {
    var b = $('more'); if (b) b.remove();
    $('res').insertAdjacentHTML('beforeend', hits.slice(shown, shown + 15).map(function (x) { return VIEW.card(x, MAN); }).join(''));
    shown += 15;
    if (shown < hits.length) {
      $('res').insertAdjacentHTML('beforeend', '<button type="button" class="b1" id="more">عرض المزيد (' + (hits.length - shown) + ')</button>');
      $('more').onclick = more;
    }
  }
  function go() {
    var q = $('q').value.trim(), only = $('only').value, me = ++run;
    if (!HR.enough(q)) { $('res').innerHTML = '<p class="msg">اكتب اسمك واسم أبيك على الأقل، والأفضل الاسم الثلاثي.</p>'; return; }
    $('res').innerHTML = '<p class="msg">جارٍ البحث…</p>';
    HR.search(q, only).then(function (h) {
      if (me !== run) return;
      hits = h; shown = 0;
      $('res').innerHTML = h.length ? '<h2>عدد النتائج: ' + h.length + '</h2>'
        : '<p class="msg">لم أجد «' + esc(q) + '» في القوائم المنشورة هنا. جرّب الاسم الثلاثي بلا لقب، أو كتابة أخرى للاسم. عدم الظهور لا يعني عدم وجود أمر إداري.</p>';
      if (h.length) more();
      $('res').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function () { if (me === run) $('res').innerHTML = '<p class="msg">تعذّر تحميل القوائم. تحقّق من الإنترنت وأعد المحاولة.</p>'; });
  }
  $('f').addEventListener('submit', function (e) { e.preventDefault(); go(); });
  HR.manifest().then(function (m) {
    MAN = m;
    $('only').insertAdjacentHTML('beforeend', m.lists.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.title) + '</option>'; }).join(''));
    $('lists').innerHTML = m.lists.map(function (d) {
      return '<button type="button" data-list="' + esc(d.id) + '"><i class="fa-solid ' + VIEW.icon(d.icon) + '"></i><span>' + esc(d.title) + '</span><em>' + Number(d.count).toLocaleString('en') + ' اسم</em></button>';
    }).join('');
    $('docs').innerHTML = m.docs.map(function (d) {
      return '<button type="button" data-doc="' + esc(d.id) + '"><i class="fa-solid fa-stamp"></i><span>' + esc(d.title) + '</span><em>' + esc(String(d.date || '').replace(/-/g, '/')) + '</em></button>';
    }).join('');
    if ((m.posts || []).length) {
      $('posts').hidden = false;
      $('posts').querySelector('div').innerHTML = m.posts.map(function (p) {
        return '<article class="card post"><h3>' + esc(p.title) + '</h3><p>' + esc(p.text) + '</p><small>' + esc(p.date) + '</small></article>';
      }).join('');
    }
    $('lists').onclick = function (e) { var b = e.target.closest('[data-list]'); if (b) { $('only').value = b.dataset.list; $('q').focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
    var q = new URLSearchParams(location.search).get('q'); if (q) { $('q').value = q; go(); }
  }).catch(function () { $('hint').textContent = 'تعذّر تحميل القوائم — حدّث الصفحة.'; });
})();
