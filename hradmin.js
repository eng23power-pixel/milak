/* ============================================================
   إدارة HR — المشرف يضيف القوائم الجديدة حين تصدر، والأخبار ورقم التواصل.
   الإكسل يُقرأ ويُقسَّم هنا، والسكربت ينشره في الموقع بمفتاح لا يراه المتصفح.
   ============================================================ */
var HRA = { man: null, head: [], rows: [], busy: false };
var HR_BASE = 'hr/data/';
// لا تُنشر أبداً: القسم مفتوح لكل الناس
var HR_PRIVATE = /بطاق|الوطني|هوي|هاتف|موبايل|جوال|تولد|مواليد|ميلاد|(^| )ال?ام( |$)|والده|سكن|phone|birth|mother/;

function hrOpen() {
  $('hr-screen').classList.remove('hidden'); document.body.classList.add('overflow-hidden');
  $('hr-title').textContent = 'إدارة HR';
  $('hr-body').innerHTML = '<p class="text-center text-sm text-slate-500 py-10">أجلب القوائم المنشورة…</p>';
  HR.setBase(HR_BASE);
  HR.manifest(true).then(function (m) { HRA.man = m; hrHome(); })
    .catch(function () { $('hr-body').innerHTML = '<p class="text-center text-sm text-rose-700 py-10">تعذّر جلب القوائم — تحقّق من الإنترنت.</p>'; });
}
function hrClose() { $('hr-screen').classList.add('hidden'); document.body.classList.remove('overflow-hidden'); }

function hrBox(title, html) {
  return '<section class="bg-white rounded-3xl border border-slate-200 p-4 mb-3 max-w-md w-full mx-auto"><h3 class="font-extrabold text-navy-900 text-base mb-3">' + title + '</h3>' + html + '</section>';
}
function hrBtn(t, f, cls) {
  return '<button type="button" onclick="' + f + '" class="w-full py-3 rounded-xl font-bold text-sm mt-3 ' + (cls || 'bg-navy-900 text-white') + '">' + t + '</button>';
}

function hrHome() {
  var m = HRA.man;
  $('hr-body').innerHTML =
    hrBox('إضافة قائمة من Excel', '<p class="text-xs text-slate-600 mb-3">اختر ملف القائمة كما صدر. ستراجع الأعمدة قبل النشر.</p>' +
      '<input type="file" id="hr-file" accept=".xlsx,.xls,.csv" class="fi" onchange="hrRead(this.files[0])">') +
    hrBox('نشر أمر أو كتاب وحده (PDF أو صور)', '<p class="text-xs text-slate-600 mb-3">يظهر للناس كما هو في «الأوامر والكتب»، فتأكد أنه لا يحوي أرقام هواتف أو بطاقات. لا تدخل أسماؤه في البحث، فالأسماء تُضاف من Excel.</p>' +
      '<input id="hr-df" type="file" accept="application/pdf,.pdf,image/*" multiple class="fi">' +
      '<label class="fl mt-3" for="hr-dn">عنوان الأمر أو الكتاب</label><input id="hr-dn" class="fi" placeholder="الأمر الإداري رقم … في …">' +
      hrBtn('نشر الملف', 'hrDoc()', 'bg-teal-600 text-white') + '<p id="hr-dm" class="text-xs font-bold mt-2 text-slate-600"></p>' +
      (m.docs || []).map(function (o, i) {
        return '<div class="flex items-center gap-2 py-2 border-b border-slate-100"><span class="flex-1 min-w-0 text-sm">' + esc(o.title) + '</span><button type="button" onclick="hrDocDrop(' + i + ')" class="px-3 h-10 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">حذف</button></div>';
      }).join('')) +
    hrBox('القوائم المنشورة', m.lists.map(function (d, i) {
      return '<div class="flex items-center gap-2 py-2.5 border-b border-slate-100"><span class="flex-1 min-w-0 text-sm font-bold">' + esc(d.title) +
        '</span><span class="text-xs text-slate-500">' + Number(d.count).toLocaleString('en') + '</span>' +
        '<button type="button" onclick="hrDrop(' + i + ')" aria-label="حذف القائمة" class="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 border border-rose-200"><i class="fa-solid fa-trash"></i></button></div>';
    }).join('')) +
    hrBox('خبر جديد ورقم التواصل',
      '<label class="fl" for="hr-ct">رقم واتساب يظهر في الرد الآلي (اتركه فارغاً لإخفائه)</label><input id="hr-ct" class="fi" dir="ltr" inputmode="tel" value="' + esc(m.contact) + '">' +
      '<label class="fl mt-3" for="hr-pt">عنوان الخبر</label><input id="hr-pt" class="fi">' +
      '<label class="fl mt-3" for="hr-px">نص الخبر</label><textarea id="hr-px" rows="3" class="fi"></textarea>' +
      hrBtn('حفظ ونشر', 'hrSettings()') +
      (m.posts || []).map(function (p, i) {
        return '<div class="flex items-center gap-2 py-2 border-b border-slate-100"><span class="flex-1 text-sm">' + esc(p.title) + '</span><button type="button" onclick="hrDelPost(' + i + ')" class="px-3 h-10 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">حذف</button></div>';
      }).join(''));
}

/* ---------- قراءة الإكسل ---------- */
function hrRead(file) {
  if (!file) return;
  loadXlsx().then(function () { return file.arrayBuffer(); }).then(function (buf) {
    var wb = XLSX.read(buf, { type: 'array' }), best = [];
    wb.SheetNames.forEach(function (n) {
      var a = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' });
      if (a.length > best.length) best = a;
    });
    var hi = -1;
    for (var i = 0; i < Math.min(best.length, 20); i++) if (best[i].some(function (c) { return /اسم/.test(HR.norm(c)); })) { hi = i; break; }
    if (hi < 0) throw new Error('لم أجد صفّ العناوين — يجب أن يكون فيه عمود «الاسم»');
    HRA.head = best[hi].map(function (h) { return String(h).replace(/\s+/g, ' ').trim(); });
    var body = best.slice(hi + 1), nameAt = -1;
    HRA.head.forEach(function (h, k) { if (nameAt < 0 && /^(ال)?اسم/.test(HR.norm(h)) && !/الام|الموضف|الاب/.test(HR.norm(h))) nameAt = k; });
    HRA.nameAt = nameAt < 0 ? HRA.head.findIndex(function (h) { return /اسم/.test(HR.norm(h)); }) : nameAt;
    HRA.rows = body; HRA.fileTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    hrReview();
  }).catch(function (e) { toast(String(e.message || e), 'error'); });
}
/** بالعنوان، أو بالمحتوى: عمود أغلبه أرقام هواتف أو أرقام وطنية */
function hrPrivate(h, i) {
  if (HR_PRIVATE.test(HR.norm(h))) return true;
  var v = HRA.rows.slice(0, 200).map(function (r) { return String(r[i] || '').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[\s-]/g, ''); }).filter(Boolean);
  return v.length > 0 && v.filter(function (x) { return /^(19|20)\d{10}$|^(\+?964|0)?7\d{9}$/.test(x); }).length > v.length / 2;
}

function hrReview() {
  var n = HRA.rows.filter(function (r) { return HR.enough(r[HRA.nameAt]); }).length;
  $('hr-title').textContent = 'مراجعة قبل النشر';
  $('hr-body').innerHTML = hrBox(n.toLocaleString('en') + ' اسم في الملف',
    '<label class="fl" for="hr-nm">عمود الاسم</label><select id="hr-nm" class="fi" onchange="HRA.nameAt=+this.value;hrReview()">' + HRA.head.map(function (h, i) {
      return h ? '<option value="' + i + '"' + (i === HRA.nameAt ? ' selected' : '') + '>' + esc(h) + '</option>' : ''; }).join('') + '</select>' +
    '<p class="fl mt-3">الأعمدة التي تظهر للناس</p>' + HRA.head.map(function (h, i) {
      if (!h || i === HRA.nameAt) return '';
      var p = hrPrivate(h, i);
      return '<label class="flex items-center gap-3 py-2 text-sm"><input type="checkbox" class="w-5 h-5 hr-col" value="' + i + '"' + (p ? ' disabled' : ' checked') + '><span class="' + (p ? 'text-slate-500' : 'font-bold') + '">' + esc(h) + (p ? ' — بيان شخصي لا يُنشر' : '') + '</span></label>';
    }).join('')) +
    hrBox('أين تُضاف؟', '<select id="hr-to" class="fi" onchange="hrTo()"><option value="">قائمة جديدة</option>' + HRA.man.lists.map(function (d) {
      return '<option value="' + esc(d.id) + '">إضافة إلى: ' + esc(d.title) + '</option>'; }).join('') + '</select>' +
      '<div id="hr-new"><label class="fl mt-3" for="hr-tt">عنوان القائمة</label><input id="hr-tt" class="fi" value="' + esc(HRA.fileTitle) + '">' +
      '<label class="fl mt-3" for="hr-vs">موعد المراجعة (اختياري)</label><input id="hr-vs" type="date" class="fi">' +
      '<label class="fl mt-3" for="hr-pl">مكان المراجعة (اختياري)</label><input id="hr-pl" class="fi">' +
      '<label class="fl mt-3" for="hr-pp">المستمسكات المطلوبة، كل واحد في سطر (اختياري)</label><textarea id="hr-pp" rows="3" class="fi"></textarea>' +
      '<label class="fl mt-3" for="hr-nt">ملاحظة (اختياري)</label><textarea id="hr-nt" rows="2" class="fi"></textarea></div>' +
      '<label class="fl mt-3" for="hr-im">ملف الأمر الإداري أو الكتاب: PDF أو صور (اختياري)</label><input id="hr-im" type="file" accept="application/pdf,.pdf,image/*" multiple class="fi">' +
      '<label class="fl mt-3" for="hr-dt">عنوان الأمر أو الكتاب</label><input id="hr-dt" class="fi" placeholder="الأمر الإداري رقم … في …">' +
      hrBtn('نشر', 'hrPublish()', 'bg-teal-600 text-white') + hrBtn('رجوع', 'hrHome()', 'bg-slate-100 text-slate-700') +
      '<p id="hr-msg" class="text-xs font-bold mt-2 text-slate-600"></p>');
}
function hrTo() { $('hr-new').classList.toggle('hidden', !!$('hr-to').value); }

function hrImage(file) {
  return new Promise(function (ok, no) {
    var u = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = im.width * k; c.height = im.height * k;
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      ok(c.toDataURL('image/jpeg', 0.82).split(',')[1]);
    };
    im.onerror = function () { no(new Error('تعذّرت قراءة الصورة ' + file.name)); };
    im.src = u;
  });
}

/** PDF يُرفع كما هو، والصور تُصغَّر */
function hrFiles(files) {
  var size = files.reduce(function (s, f) { return s + (/pdf$/i.test(f.type || f.name) ? f.size : 0); }, 0);
  if (size > 15 * 1048576) return Promise.reject(new Error('حجم ملفات PDF أكبر من 15 ميغابايت — اضغط الملف أو قسّمه'));
  return Promise.all(files.map(function (f) {
    if (!/pdf$/i.test(f.type || f.name)) return hrImage(f).then(function (b) { return { ext: 'jpg', b64: b }; });
    return new Promise(function (ok, no) {
      var r = new FileReader();
      r.onload = function () { ok({ ext: 'pdf', b64: String(r.result).split(',')[1] }); };
      r.onerror = function () { no(new Error('تعذّرت قراءة الملف ' + f.name)); };
      r.readAsDataURL(f);
    });
  }));
}
function hrNamed(id, a) { return a.map(function (x, i) { return { name: id + '-' + (i + 1) + '.' + x.ext, b64: x.b64 }; }); }

function hrDoc() {
  if (HRA.busy) return;
  var msg = function (t) { if ($('hr-dm')) $('hr-dm').textContent = t; };
  var files = [].slice.call($('hr-df').files), title = $('hr-dn').value.trim();
  if (!files.length) { toast('اختر الملف', 'error'); return; }
  if (!title) { toast('اكتب عنوان الأمر أو الكتاب', 'error'); return; }
  var id = 'd-' + Date.now().toString(36), today = new Date(Date.now() + 108e5).toISOString().slice(0, 10);
  msg('أرفع الملف…');
  hrFiles(files).then(function (a) {
    return hrSend({ op: 'doc', doc: { id: id, title: title, date: today }, files: hrNamed(id, a) });
  }).then(function (r) { if (r) { toast('نُشر الملف. يظهر للناس خلال دقيقتين', 'success'); hrHome(); } })
    .catch(function (e) { msg(e.message || String(e)); toast(e.message || String(e), 'error'); });
}
function hrDocDrop(i) {
  var o = HRA.man.docs[i];
  $('hr-body').innerHTML = hrBox('حذف «' + esc(o.title) + '»؟', '<p class="text-sm">يُحذف من صفحة البحث والرد الآلي.</p>' +
    hrBtn('حذف الملف', "hrDocDropYes('" + o.id + "')", 'bg-rose-600 text-white') + hrBtn('رجوع', 'hrHome()', 'bg-slate-100 text-slate-700'));
}
function hrDocDropYes(id) {
  hrSend({ op: 'dropdoc', id: id }).then(function (r) { if (r) { toast('حُذف الملف', 'success'); hrHome(); } }).catch(function (e) { toast(e.message, 'error'); });
}

/** يبني صفوف القائمة؛ وعند الإضافة إلى قائمة قائمة يدمجها بلا تكرار */
function hrMerge(old, oldRows, names, fresh) {
  var cols = old ? old.cols.slice() : [], at = names.map(function (h) {
    var i = cols.findIndex(function (c) { return HR.norm(c) === HR.norm(h); });
    if (i < 0) { cols.push(h); i = cols.length - 1; } return i;
  });
  var seen = {}, out = [], dup = 0;
  function key(r) { return HR.flat(r[0]) + '|' + r.slice(2).map(HR.flat).join('|').replace(/\|+$/, ''); }
  oldRows.forEach(function (r) { var k = key(r); if (!seen[k]) { seen[k] = 1; out.push(r); } });
  fresh.forEach(function (f) {
    var r = [f.name, '']; cols.forEach(function () { r.push(''); });
    f.vals.forEach(function (v, i) { r[at[i] + 2] = v; });
    var k = key(r); if (seen[k]) { dup++; return; } seen[k] = 1; out.push(r);
  });
  return { cols: cols, rows: out, dup: dup };
}

function hrSend(body) {
  if (HRA.busy) return Promise.resolve(null);
  HRA.busy = true;
  body.action = 'hr'; body.token = AUTH.token(); body.device = SYNC.deviceId();
  return SYNC.post(body, 180000).then(function (r) {
    HRA.busy = false;
    if (!r || r.ok === false) {
      var e = (r && r.err) || 'تعذّر النشر';
      if (/إجراء غير معروف/.test(e)) e = 'سكربت القاعدة قديم — الصق الكود الجديد وانشر إصداراً جديداً';
      throw new Error(e);
    }
    HRA.man = r.manifest; return r;
  });
}

function hrPublish() {
  if (HRA.busy) return;
  var msg = function (t) { if ($('hr-msg')) $('hr-msg').textContent = t; };
  var to = $('hr-to').value, old = HRA.man.lists.filter(function (d) { return d.id === to; })[0];
  var pick = [].slice.call(document.querySelectorAll('.hr-col:checked')).map(function (x) { return +x.value; });
  var title = $('hr-tt').value.trim(), imgs = [].slice.call($('hr-im').files), dt = $('hr-dt').value.trim();
  if (!old && !title) { toast('اكتب عنوان القائمة', 'error'); return; }
  if (imgs.length && !dt) { toast('اكتب عنوان الأمر أو الكتاب', 'error'); return; }
  var fresh = HRA.rows.filter(function (r) { return HR.enough(r[HRA.nameAt]); }).map(function (r) {
    return { name: String(r[HRA.nameAt]).replace(/\s+/g, ' ').trim(), vals: pick.map(function (i) { return String(r[i] == null ? '' : r[i]).trim(); }) };
  });
  if (!fresh.length) { toast('لا أسماء في العمود المختار', 'error'); return; }
  var today = new Date(Date.now() + 108e5).toISOString().slice(0, 10), id = 'l' + Date.now().toString(36);
  msg('أجهّز القائمة…');
  var prev = old ? Promise.all((old.parts || []).map(function (p) { return HR.shard(old.id, p); })).then(function (a) {
    // الاسم المكتوب بصورتين موجود في جزأين، فيُؤخذ مرة واحدة
    var s = {}, o = []; a.forEach(function (x) { x.forEach(function (r) { var k = JSON.stringify(r); if (!s[k]) { s[k] = 1; o.push(r); } }); });
    // صفوف متطابقة تماماً في المصدر تُحسب مرة واحدة عند الدمج
    return o;
  }) : Promise.resolve([]);
  Promise.all([prev, hrFiles(imgs)]).then(function (a) {
    var mg = hrMerge(old, a[0], pick.map(function (i) { return HRA.head[i]; }), fresh), L;
    if (old) { L = JSON.parse(JSON.stringify(old)); delete L.parts; }
    else {
      L = { title: title, icon: 'fa-list-check', date: today };
      if ($('hr-vs').value) L.visit = $('hr-vs').value;
      if ($('hr-pl').value.trim()) L.place = $('hr-pl').value.trim();
      if ($('hr-nt').value.trim()) L.note = $('hr-nt').value.trim();
      var pp = $('hr-pp').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); if (pp.length) L.papers = pp;
    }
    L.id = id; L.cols = mg.cols; L.count = mg.rows.length;
    var body = { op: 'list', list: L, shards: {}, replace: old ? old.id : '' }, sh = HR.split(mg.rows);
    Object.keys(sh).forEach(function (k) { body.shards[k] = JSON.stringify(sh[k]); });
    if (a[1].length) {
      body.files = hrNamed(id, a[1]);
      body.doc = { id: 'd-' + id, title: dt, date: today };
      L.docs = (L.docs || []).concat('d-' + id);
    }
    msg('أنشر في الموقع…');
    return hrSend(body).then(function () {
      toast('نُشرت: ' + mg.rows.length.toLocaleString('en') + ' اسم' + (mg.dup ? '، وتُرك ' + mg.dup + ' مكرراً' : '') + '. تظهر للناس خلال دقيقتين', 'success');
      hrHome();
    });
  }).catch(function (e) { msg(e.message || String(e)); toast(e.message || String(e), 'error'); });
}

function hrDrop(i) {
  var d = HRA.man.lists[i];
  $('hr-body').innerHTML = hrBox('حذف «' + esc(d.title) + '»؟', '<p class="text-sm">تُحذف القائمة كلها (' + Number(d.count).toLocaleString('en') + ' اسم) من البحث ومن الرد الآلي.</p>' +
    hrBtn('حذف القائمة', "hrDropYes('" + d.id + "')", 'bg-rose-600 text-white') + hrBtn('رجوع', 'hrHome()', 'bg-slate-100 text-slate-700'));
}
function hrDropYes(id) {
  hrSend({ op: 'drop', id: id }).then(function (r) { if (r) { toast('حُذفت القائمة', 'success'); hrHome(); } }).catch(function (e) { toast(e.message, 'error'); });
}
function hrSettings(posts) {
  var p = posts || (HRA.man.posts || []).slice(), t = $('hr-pt').value.trim(), x = $('hr-px').value.trim();
  if (!posts && (t || x)) {
    if (!t) { toast('اكتب عنوان الخبر', 'error'); return; }
    p.unshift({ title: t, text: x, date: new Date(Date.now() + 108e5).toISOString().slice(0, 10).replace(/-/g, '/') });
  }
  hrSend({ op: 'settings', contact: $('hr-ct').value, posts: p }).then(function (r) { if (r) { toast('حُفظ ونُشر', 'success'); hrHome(); } }).catch(function (e) { toast(e.message, 'error'); });
}
function hrDelPost(i) { var p = HRA.man.posts.slice(); p.splice(i, 1); hrSettings(p); }

/* ---------- رابط الرد الآلي ونصّه الجاهز ---------- */
function hrReplyUrl() { return new URL('hr/reply.html', location.href.split(/[?#]/)[0]).href; }
function hrReplyText() { return 'أهلاً بك. للبحث عن اسمك في قوائم التعيينات والعقود ومعرفة موعد المراجعة، اكتب اسمك الثلاثي هنا ويأتيك الرد فوراً:\n' + hrReplyUrl(); }
function hrCopy(t) { navigator.clipboard.writeText(t).then(function () { toast('نُسخ', 'success'); }, function () { toast('تعذّر النسخ — انسخه يدوياً', 'error'); }); }
function hrLinks() {
  $('hr-screen').classList.remove('hidden'); document.body.classList.add('overflow-hidden');
  $('hr-title').textContent = 'رابط الرد الآلي';
  $('hr-body').innerHTML =
    hrBox('الرابط', '<p class="text-sm" dir="ltr" style="overflow-wrap:anywhere">' + esc(hrReplyUrl()) + '</p>' + hrBtn('نسخ الرابط', 'hrCopy(hrReplyUrl())')) +
    hrBox('رسالة الرد التلقائي الجاهزة', '<p class="text-sm" style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(hrReplyText()) + '</p>' + hrBtn('نسخ الرسالة', 'hrCopy(hrReplyText())')) +
    hrBox('أين تضعها', '<div class="text-sm" style="line-height:1.9"><p><b>واتساب للأعمال:</b> الإعدادات ← أدوات الأعمال ← رسالة الترحيب، والصق الرسالة. والصق الرابط في خانة الموقع بالملف التجاري.</p>' +
      '<p class="mt-3"><b>إنستغرام:</b> تعديل الملف الشخصي ← الروابط، والصق الرابط. وفي الحساب المهني فعّل الرد التلقائي من أدوات الرسائل.</p>' +
      '<p class="mt-3"><b>ماسنجر:</b> من Meta Business Suite ← صندوق الوارد ← الأتمتة ← الرد الفوري، والصق الرسالة.</p></div>');
}
