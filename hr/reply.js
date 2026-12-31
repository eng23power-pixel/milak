/* ============================================================
   الرد الآلي: يجيب من القوائم المنشورة نفسها، داخل متصفح السائل.
   لا خادم ولا كلفة ولا حدّ لعدد الرسائل، ولا تُحفظ رسالة أحد.
   ============================================================ */
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, esc = VIEW.esc, MAN = null, wait = '';
  var K = function (s) { return HR.norm(s); };
  /** كلمة كاملة، مع قبول السوابق (و، ب، ل، ال) واللواحق للكلمات الطويلة — كي لا تُحسب أجزاء الأسماء */
  function has(t, a) {
    var ws = t.split(' ');
    return a.some(function (w) {
      w = K(w);
      if (w.indexOf(' ') > 0) return (' ' + t + ' ').indexOf(' ' + w + ' ') >= 0;
      return ws.some(function (x) {
        var y = x.replace(/^[وبلف]?(ال|لل)/, '');
        return x === w || y === w || y === w.replace(/^ال/, '') || (w.length >= 5 && (x.indexOf(w) === 0 || y.indexOf(w) === 0));
      });
    });
  }
  function put(cls, html) {
    var d = document.createElement('div');
    if (cls) { d.className = 'b ' + cls; d.innerHTML = html; } else d.innerHTML = html;
    $('in').appendChild(d);
    if (cls === 'me') $('log').scrollTop = $('log').scrollHeight; else d.scrollIntoView({ block: 'nearest' });
    return d;
  }
  function bot(t) { return put('bot', esc(t)); }
  function docBtns(ids) {
    var h = MAN.docs.filter(function (d) { return ids.indexOf(d.id) >= 0; }).map(function (d) {
      return '<button type="button" class="b2" data-doc="' + esc(d.id) + '"><i class="fa-solid fa-stamp"></i> ' + esc(d.title) + '</button>';
    }).join('');
    if (h) put('', '<div class="btns">' + h + '</div>');
  }
  function listText(d) {
    var w = HR.when(d.visit), o = [d.title + ': ' + Number(d.count).toLocaleString('en') + ' اسم.'];
    if (w) o.push((w.past ? 'كان موعد المراجعة ' : 'موعد المراجعة ') + w.text + (d.visitTime ? '، الساعة ' + d.visitTime : '') + (w.past ? '، وقد انتهى.' : '.'));
    if (d.place) o.push('المكان: ' + d.place + '.');
    if (d.note) o.push(d.note);
    return o.join('\n');
  }
  /** السؤال عن قائمة بعينها: أكثر كلمات عنوانها وروداً في السؤال */
  function findList(t) {
    var skip = K('من عقود الوجبة ملف وجبة إلى دائرة أسماء ألف الأمر الف اسم').split(' '), best = null, top = 0;
    MAN.lists.forEach(function (d) {
      var n = K(d.title).split(' ').filter(function (w) { return w.length > 1 && skip.indexOf(w) < 0; })
        .filter(function (w) { return (' ' + t + ' ').indexOf(' ' + w + ' ') >= 0 || (w.length > 3 && t.indexOf(w.replace(/^ال/, '')) >= 0); }).length;
      if (n > top) { top = n; best = d; }
    });
    return best;
  }
  function lookup(name) {
    var p = bot('أبحث عن «' + name + '»…');
    return HR.search(name).then(function (h) {
      p.remove();
      if (!h.length) {
        bot('لم أجد «' + name + '» في القوائم المنشورة هنا. جرّب الاسم الثلاثي بلا لقب، أو كتابة أخرى للاسم.\nعدم الظهور لا يعني عدم وجود أمر إداري.');
        return human('لم أجد اسمي: ' + name);
      }
      bot(h.length === 1 ? 'وجدت اسماً واحداً مطابقاً:' : 'وجدت ' + h.length + ' نتائج مطابقة' + (h.length > 6 ? '، وهذه أول 6. اكتب الاسم الرباعي لتضييقها:' : ':'));
      h.slice(0, 6).forEach(function (x) { put('', VIEW.card(x, MAN)); });
      if (h.length > 6) put('', '<div class="btns"><a class="b2" style="text-decoration:none" href="./?q=' + encodeURIComponent(name) + '">كل النتائج في صفحة البحث</a></div>');
    }).catch(function () { p.remove(); bot('تعذّر تحميل القوائم. تحقّق من الإنترنت وأعد الإرسال.'); });
  }
  function human(text) {
    var u = VIEW.wa(MAN.contact, text);
    if (u) put('', '<div class="btns"><a class="b2" style="text-decoration:none" target="_blank" rel="noopener" href="' + esc(u) + '"><i class="fa-brands fa-whatsapp"></i> مراسلة موظف</a></div>');
    return !!u;
  }
  var ASK = ['اسمي', 'اريد', 'اعرف', 'اشوف', 'ممكن', 'اذا', 'اكو', 'بالقائمه', 'عليكم', 'السلام', 'اهلا', 'صباح الخير', 'مساء الخير', 'اسم', 'ابحث عن', 'ابحث', 'دور لي', 'شوف اسمي', 'شوفلي', 'اني', 'انا', 'هل', 'موجود', 'ظهر', 'طلع', 'السلام عليكم', 'مرحبا', 'هلو', 'لو سمحت', 'رجاء', 'من فضلك'].map(K);
  function stripAsk(t) {
    var s = ' ' + t + ' ';
    ASK.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (a) { s = s.split(' ' + a + ' ').join(' '); });
    return s.trim();
  }
  function answer(raw) {
    var t = K(raw), d;
    var topic = has(t, ['موعد', 'مواعيد', 'متى', 'شوكت', 'مستمسك', 'اوراق', 'الاوراق', 'وثائق', 'امر اداري', 'الامر', 'الاوامر', 'الاداري', 'الاداريه', 'كتاب', 'عقد', 'عقود', 'وجبه', 'الوجبه', 'ماستر', 'بطاقه', 'قائمه', 'قوائم', 'ملف', 'تربيه', 'صحه', 'اخبار', 'جديد', 'موظف', 'تواصل', 'اتصال', 'راتب', 'رواتب', 'شكرا', 'وين', 'اين', 'مراجعه', 'كيف', 'شلون', 'تعيين']);
    if (!topic) {
      var name = stripAsk(t);
      if (HR.enough(name)) return lookup(name);
      if (name && name !== t) { wait = 'name'; return bot('أهلاً بك. اكتب اسمك الثلاثي وأبحث لك في كل القوائم.'); }
      if (!name) { wait = 'name'; return bot('وعليكم السلام، أهلاً بك. اكتب اسمك الثلاثي وأبحث لك في كل القوائم.'); }
      return bot('اكتب اسمك واسم أبيك وجدك لأبحث لك، أو اختر سؤالاً من الأزرار.');
    }
    if (has(t, ['شكرا'])) return bot('العفو، بالتوفيق.');
    if (has(t, ['موظف', 'تواصل', 'اتصال'])) {
      if (MAN.contact) { bot('يمكنك مراسلة موظف على واتساب:'); return human(''); }
      return bot('لا يوجد رقم تواصل منشور حالياً. اكتب اسمك الثلاثي أو سؤالك وأجيبك من القوائم المنشورة.');
    }
    if (has(t, ['راتب', 'رواتب'])) return bot('لا أملك معلومات عن الرواتب. راجع الدائرة التي صدر منها أمرك.');
    if (has(t, ['اخبار', 'جديد'])) {
      if (!(MAN.posts || []).length) return bot('لا أخبار جديدة منشورة. آخر تحديث للقوائم: ' + String(MAN.updated || '').replace(/-/g, '/') + '.');
      return MAN.posts.slice(0, 3).forEach(function (p) { bot(p.title + '\n' + p.text); });
    }
    d = findList(t);
    if (has(t, ['مستمسك', 'اوراق', 'وثائق'])) {
      var a = d && (d.papers || []).length ? [d] : MAN.lists.filter(function (x) { return (x.papers || []).length; });
      var seen = {};
      a.forEach(function (x) { var k = x.papers.join('|'); (seen[k] = seen[k] || { p: x.papers, t: [] }).t.push(x.title); });
      return Object.keys(seen).forEach(function (k) { bot('المستمسكات المطلوبة — ' + seen[k].t.join('، ') + ':\n' + seen[k].p.map(function (p, i) { return (i + 1) + '. ' + p; }).join('\n')); });
    }
    if (d) { bot(listText(d)); if ((d.docs || []).length) docBtns(d.docs); wait = 'name'; return bot('اكتب اسمك الثلاثي لأتأكد إن كان في القوائم.'); }
    if (has(t, ['موعد', 'مواعيد', 'متى', 'شوكت', 'مراجعه', 'وجبه', 'الوجبه'])) {
      var v = MAN.lists.filter(function (x) { return x.visit; });
      return bot(v.length ? v.map(function (x) { var w = HR.when(x.visit); return x.title + ': ' + w.text + (w.past ? ' (انتهى)' : ''); }).join('\n') + '\nاكتب اسمك الثلاثي لأعرف وجبتك.' : 'لا مواعيد مراجعة منشورة حالياً.');
    }
    if (has(t, ['امر اداري', 'الامر', 'الاوامر', 'الاداري', 'الاداريه', 'كتاب', 'عقد'])) { bot('هذه الأوامر والكتب المنشورة. لعرض صفحة اسمك في الأمر اكتب اسمك الثلاثي.'); return docBtns(MAN.docs.map(function (x) { return x.id; })); }
    if (has(t, ['قائمه', 'قوائم', 'ملف', 'عقود', 'تعيين'])) return bot('القوائم المتاحة:\n' + MAN.lists.map(function (x) { return '• ' + x.title; }).join('\n') + '\nاكتب اسمك الثلاثي لأبحث فيها كلها.');
    return bot('أستطيع البحث عن اسمك، أو عرض مواعيد المراجعة والمستمسكات والأوامر الإدارية.');
  }
  var Q = ['ابحث عن اسمي', 'مواعيد المراجعة', 'المستمسكات المطلوبة', 'الأوامر الإدارية', 'القوائم المتاحة', 'آخر الأخبار', 'مراسلة موظف'];
  function send(t) {
    t = String(t || '').trim().slice(0, 200); if (!t || !MAN) return;
    put('me', esc(t));
    // جواب مباشر على «اكتب اسمك»: يُبحث عنه حتى لو كان فيه كلمة مثل «ملف»
    if (wait === 'name' && Q.indexOf(t) < 0 && HR.norm(t).split(' ').length >= 3 && !/[؟?]/.test(t) && !has(K(t), ['موعد', 'متى', 'مستمسك', 'الوجبه', 'عقود', 'الامر'])) { wait = ''; return lookup(stripAsk(K(t)) || t); }
    wait = ''; answer(t);
  }
  $('f').addEventListener('submit', function (e) { e.preventDefault(); var t = $('t').value; if (!MAN) return; $('t').value = ''; send(t); });
  HR.manifest().then(function (m) {
    MAN = m;
    $('quick').innerHTML = Q.filter(function (q) { return q !== 'مراسلة موظف' || m.contact; }).map(function (q) { return '<button type="button">' + q + '</button>'; }).join('');
    $('quick').onclick = function (e) { if (e.target.tagName === 'BUTTON') send(e.target.textContent); };
    wait = 'name';
    bot('أهلاً بك في مِلاك HR. أنا رد آلي، اكتب اسمك الثلاثي وأبحث لك في ' + m.lists.length + ' قوائم، أو اختر سؤالاً من الأزرار.\nهذه خدمة غير رسمية، والمرجع هو التبليغ الرسمي.');
  }).catch(function () { bot('تعذّر تحميل القوائم. تحقّق من الإنترنت وحدّث الصفحة.'); });
})();
