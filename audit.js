/* ============================================================
   الإحصاء والمعالجة — قبل إخراج الإكسل النهائي
   تكرار الرقم الوطني بالأسماء، إحصاءات، تصحيح، حذف، ثم تصدير مصنَّف.
   تعمل على كل القاعدة للمشرف، وعلى سجلات الجهاز لغيره.
   ============================================================ */
var AUD = { rows: [], scope: 'device', loaded: false, pick: {}, filter: '', only: 'all' };

function audOpen() {
  $('aud-screen').classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  if (!AUD.loaded) audLoad(); else audRender();
}
function audClose() {
  $('aud-screen').classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

function audLocalRows() {
  return (window.records || []).map(function (r) {
    return {
      id: r.id, serial: r.serial, batch: r.batch,
      operatorName: r.operatorName || '', operatorUser: r.operatorUser || '',
      fullName: r.fullName, motherName: r.motherName, nationalId: r.nationalId,
      birthDate: r.birthDate, district: r.district, area: r.area,
      education: r.education, major: r.major, phone: r.phone,
      createdAt: r.createdAt, savedAt: '', device: ''
    };
  });
}

function audLoad() {
  AUD.pick = {};
  $('aud-body').innerHTML = '<p class="text-center text-sm text-slate-500 py-10">' +
    '<i class="fa-solid fa-spinner fa-spin ml-1"></i> أجمع السجلات…</p>';
  var done = function (rows, scope, note) {
    AUD.rows = rows; AUD.scope = scope; AUD.loaded = true; AUD.note = note || '';
    audRender();
  };
  if (!SYNC.valid(SYNC.url())) { done(audLocalRows(), 'device', 'لا يوجد رابط قاعدة — سجلات هذا الجهاز فقط'); return; }
  var fallback = function (msg, notAdmin) {
    done(audLocalRows(), 'device', notAdmin
      ? 'هذه الشاشة تعرض كل القاعدة للمشرف وحده — أمامك سجلات هذا الجهاز'
      : 'تعذّر جلب القاعدة (' + msg + ') — أمامك سجلات هذا الجهاز');
  };
  SYNC.post({ action: 'all', token: AUTH.token(), device: SYNC.deviceId() }, 90000)
    .then(function (r) {
      if (!r || r.ok === false) {
        fallback(r && r.err || '', !!(r && (r.notAdmin || /مشرف/.test(r.err || ''))));
        return;
      }
      done(r.rows || [], 'all', '');
    })
    .catch(function (e) { fallback(e.message || '', /مشرف|notAdmin/.test(e.message || '')); });
}

/* ---------- التحليل ---------- */
function audKey(r) { return String(r.nationalId || '').replace(/\D/g, ''); }

/** يجمع السجلات بالرقم الوطني ويعيد المجموعات المكرّرة */
function audDupGroups(rows) {
  var by = {}, i, k;
  for (i = 0; i < rows.length; i++) {
    k = audKey(rows[i]);
    if (!k) continue;
    (by[k] = by[k] || []).push(rows[i]);
  }
  var out = [];
  for (k in by) if (by.hasOwnProperty(k) && by[k].length > 1) out.push({ nid: k, rows: by[k] });
  return out.sort(function (a, b) { return b.rows.length - a.rows.length; });
}

/** مشاكل تستحق المعالجة قبل التصدير */
function audIssues(rows) {
  var bad = { nid: [], name: [], phone: [], birth: [], place: [] }, i, r;
  for (i = 0; i < rows.length; i++) {
    r = rows[i];
    var nid = audKey(r);
    if (nid.length !== 12) bad.nid.push(r);
    if (String(r.fullName || '').trim().split(/\s+/).length < 3) bad.name.push(r);
    if (!/^07\d{9}$/.test(String(r.phone || '').replace(/\D/g, ''))) bad.phone.push(r);
    var y = (String(r.birthDate || '').split('/')[2] || '');
    if (!/^\d{4}$/.test(y) || (nid.length === 12 && nid.slice(0, 4) !== y)) bad.birth.push(r);
    if (!String(r.district || '').trim() || !String(r.area || '').trim()) bad.place.push(r);
  }
  return bad;
}

function audCountBy(rows, field) {
  var m = {}, i, k;
  for (i = 0; i < rows.length; i++) {
    k = String(rows[i][field] || '').trim() || '(فارغ)';
    m[k] = (m[k] || 0) + 1;
  }
  return Object.keys(m).map(function (k2) { return { k: k2, n: m[k2] }; })
    .sort(function (a, b) { return b.n - a.n || a.k.localeCompare(b.k, 'ar'); });
}

/* ---------- الرسم ---------- */
function audRender() {
  var rows = AUD.rows, dups = audDupGroups(rows), bad = audIssues(rows);
  var nDup = dups.reduce(function (a, g) { return a + g.rows.length - 1; }, 0);
  var byOp = audCountBy(rows, 'operatorName');
  var uniq = {}; rows.forEach(function (r) { var k = audKey(r); if (k) uniq[k] = 1; });

  $('aud-note').textContent = AUD.note || '';
  $('aud-note').classList.toggle('hidden', !AUD.note);
  $('aud-scope').textContent = AUD.scope === 'all' ? 'كل القاعدة' : 'هذا الجهاز';

  var tiles = [
    ['السجلات', rows.length, 'slate'],
    ['أشخاص بلا تكرار', Object.keys(uniq).length, 'teal'],
    ['سجلات مكرّرة', nDup, nDup ? 'rose' : 'slate'],
    ['موظفون مُدخِلون', byOp.length, 'navy']
  ].map(function (t) {
    return '<div class="rounded-2xl border p-3 text-center ' +
      (t[2] === 'rose' ? 'bg-rose-50 border-rose-200' : t[2] === 'teal' ? 'bg-teal-50 border-teal-200' : 'bg-white border-slate-200') + '">' +
      '<p class="text-2xl font-extrabold ' + (t[2] === 'rose' ? 'text-rose-600' : t[2] === 'teal' ? 'text-teal-700' : 'text-navy-900') + '">' + t[1] + '</p>' +
      '<p class="text-[11px] text-slate-500 font-bold mt-0.5">' + t[0] + '</p></div>';
  }).join('');

  var issueRow = function (label, list, key) {
    if (!list.length) return '';
    return '<button type="button" onclick="audOnly(' + esc(JSON.stringify(key)) + ')" ' +
      'class="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-right">' +
      '<span class="text-sm font-extrabold text-amber-800">' + list.length + '</span>' +
      '<span class="text-[11px] font-bold text-amber-900">' + label + '</span></button>';
  };

  var h = '<div class="grid grid-cols-2 gap-2">' + tiles + '</div>';

  h += '<div class="mt-3 space-y-1.5">' +
    issueRow('رقم وطني ليس ١٢ رقماً', bad.nid, 'nid') +
    issueRow('اسم أقل من ثلاثة مقاطع', bad.name, 'name') +
    issueRow('رقم هاتف غير صحيح', bad.phone, 'phone') +
    issueRow('تولد لا يطابق الرقم الوطني', bad.birth, 'birth') +
    issueRow('قضاء أو منطقة فارغة', bad.place, 'place') +
    '</div>';

  /* التكرار */
  if (dups.length) {
    h += '<div class="mt-4"><div class="flex items-center justify-between mb-2">' +
      '<button type="button" onclick="audPickAllDups()" class="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-rose-600 text-white">' +
      'أبقِ الأقدم واختر الباقي</button>' +
      '<h3 class="text-sm font-extrabold text-rose-700">تكرار الرقم الوطني (' + dups.length + ')</h3></div>';
    h += dups.map(function (g) {
      return '<div class="mb-2 rounded-2xl border border-rose-200 bg-white overflow-hidden">' +
        '<div class="px-3 py-2 bg-rose-50 flex items-center justify-between">' +
        '<span class="text-[11px] font-bold text-rose-700">' + g.rows.length + ' سجلات</span>' +
        '<span class="text-sm font-extrabold text-rose-800 tracking-wider" dir="ltr">' + esc(g.nid) + '</span></div>' +
        g.rows.map(function (r, i) {
          return '<label class="flex items-start gap-2 px-3 py-2 border-t border-slate-100">' +
            '<input type="checkbox" ' + (AUD.pick[r.id] ? 'checked' : '') +
            ' onchange="audTogglePick(' + esc(JSON.stringify(r.id)) + ',this.checked)" class="mt-1 w-4 h-4 accent-rose-600">' +
            '<span class="flex-1 min-w-0">' +
            '<span class="block text-sm font-extrabold text-navy-900">' + esc(r.fullName || '(بلا اسم)') + '</span>' +
            '<span class="block text-[11px] text-slate-500">' +
            (i === 0 ? '<b class="text-teal-700">الأقدم</b> · ' : '') +
            'أدخله: ' + esc(r.operatorName || '؟') + ' · ' + esc(r.district || '') + ' ' + esc(r.area || '') +
            '</span></span>' +
            '<button type="button" onclick="audEdit(' + esc(JSON.stringify(r.id)) + ')" ' +
            'class="shrink-0 px-2 py-1 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-700">تصحيح</button>' +
            '</label>';
        }).join('') + '</div>';
    }).join('');
    h += '</div>';
  } else {
    h += '<p class="mt-4 text-center text-sm font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded-2xl py-3">' +
      '<i class="fa-solid fa-circle-check ml-1"></i> لا تكرار في الرقم الوطني</p>';
  }

  /* التصنيفات */
  var cats = [['حسب الموظف المُدخِل', byOp], ['حسب القضاء', audCountBy(rows, 'district')],
  ['حسب التحصيل', audCountBy(rows, 'education')], ['حسب الوجبة', audCountBy(rows, 'batch')]];
  h += '<div class="mt-4 space-y-2">' + cats.map(function (c) {
    return '<details class="rounded-2xl border border-slate-200 bg-white overflow-hidden">' +
      '<summary class="px-3 py-2.5 text-sm font-extrabold text-navy-900 cursor-pointer">' +
      esc(c[0]) + ' <span class="text-[11px] font-bold text-slate-400">(' + c[1].length + ')</span></summary>' +
      '<div class="px-3 pb-3 space-y-1">' + c[1].map(function (x) {
        return '<div class="flex items-center justify-between text-xs border-b border-slate-50 py-1">' +
          '<span class="font-extrabold text-navy-800">' + x.n + '</span>' +
          '<span class="text-slate-600 truncate">' + esc(x.k) + '</span></div>';
      }).join('') + '</div></details>';
  }).join('') + '</div>';

  $('aud-body').innerHTML = h;
  audRefreshBar();
}

function audOnly(key) {
  var bad = audIssues(AUD.rows), list = bad[key] || [];
  if (!list.length) return;
  audList(list, 'سجلات تحتاج مراجعة (' + list.length + ')');
}

function audList(list, title) {
  $('aud-body').innerHTML =
    '<button type="button" onclick="audRender()" class="mb-3 text-xs font-bold text-navy-800">' +
    '<i class="fa-solid fa-chevron-right ml-1"></i> رجوع للإحصاء</button>' +
    '<h3 class="text-sm font-extrabold text-navy-900 mb-2">' + esc(title) + '</h3>' +
    list.map(function (r) {
      return '<div class="mb-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center gap-2">' +
        '<span class="flex-1 min-w-0"><span class="block text-sm font-extrabold text-navy-900 truncate">' +
        esc(r.fullName || '(بلا اسم)') + '</span>' +
        '<span class="block text-[11px] text-slate-500" dir="ltr">' + esc(r.nationalId || '—') + ' · ' + esc(r.phone || '—') + '</span></span>' +
        '<button type="button" onclick="audEdit(' + esc(JSON.stringify(r.id)) + ')" ' +
        'class="shrink-0 px-2.5 py-1.5 rounded-lg bg-navy-900 text-white text-[11px] font-bold">تصحيح</button></div>';
    }).join('');
}

function audTogglePick(id, on) {
  if (on) AUD.pick[id] = 1; else delete AUD.pick[id];
  audRefreshBar();
}
function audPickAllDups() {
  AUD.pick = {};
  audDupGroups(AUD.rows).forEach(function (g) {
    g.rows.slice(1).forEach(function (r) { AUD.pick[r.id] = 1; });
  });
  audRender();
}
function audRefreshBar() {
  var n = Object.keys(AUD.pick).length;
  $('aud-del').disabled = !n;
  $('aud-del-n').textContent = n ? ('حذف المختار (' + n + ')') : 'حذف المختار';
}

/* ---------- نافذة هذه الشاشة ---------- */
function audModal(title, html, btns) {
  $('aud-modal-title').textContent = title;
  $('aud-modal-body').innerHTML = html;
  $('aud-modal-foot').innerHTML = (btns || []).map(function (b) {
    return '<button type="button" onclick="' + b.f + '" class="flex-1 py-3 rounded-xl font-bold text-sm ' + b.c + '">' +
      esc(b.t) + '</button>';
  }).join('');
  $('aud-modal').classList.remove('hidden');
}
function audModalClose() { $('aud-modal').classList.add('hidden'); }

/* ---------- التصحيح ---------- */
var AUD_FIELDS = [
  ['fullName', 'الاسم الرباعي واللقب'], ['motherName', 'اسم الأم'],
  ['nationalId', 'الرقم الوطني'], ['birthDate', 'التولد يوم/شهر/سنة'],
  ['district', 'القضاء'], ['area', 'المنطقة'],
  ['education', 'التحصيل'], ['major', 'التخصص'], ['phone', 'رقم الهاتف']
];

function audEdit(id) {
  var r = null, i;
  for (i = 0; i < AUD.rows.length; i++) if (AUD.rows[i].id === id) r = AUD.rows[i];
  if (!r) return;
  audModal('تصحيح معلومات المقدّم',
    '<div class="space-y-2">' + AUD_FIELDS.map(function (f) {
      return '<div><label class="block text-[11px] font-bold text-slate-500 mb-1">' + esc(f[1]) + '</label>' +
        '<input id="ae-' + f[0] + '" value="' + esc(r[f[0]] || '') + '" class="fi text-sm">' +
        '</div>';
    }).join('') +
    '<p class="text-[11px] text-slate-500 pt-1">أدخله: <b>' + esc(r.operatorName || '؟') + '</b>' +
    (r.operatorUser ? ' · ' + esc(r.operatorUser) : '') + '</p></div>',
    [{ t: 'حفظ التصحيح', c: 'bg-teal-600 text-white', f: 'audSaveEdit(' + esc(JSON.stringify(id)) + ')' },
    { t: 'إلغاء', c: 'bg-slate-100 text-slate-700', f: 'audModalClose()' }]);
}

function audSaveEdit(id) {
  var F = {}, i, r = null;
  for (i = 0; i < AUD_FIELDS.length; i++) {
    var el = $('ae-' + AUD_FIELDS[i][0]); if (el) F[AUD_FIELDS[i][0]] = el.value.trim();
  }
  for (i = 0; i < AUD.rows.length; i++) if (AUD.rows[i].id === id) r = AUD.rows[i];
  if (!r) return;
  var apply = function () {
    for (var k in F) if (F.hasOwnProperty(k)) r[k] = F[k];
    var lr = (window.records || []).filter(function (x) { return x.id === id; })[0];
    if (lr) {
      for (var k2 in F) if (F.hasOwnProperty(k2)) lr[k2] = F[k2];
      var p = String(F.birthDate || '').split('/');
      if (p.length === 3) { lr.birthDay = p[0]; lr.birthMonth = p[1]; lr.birthYear = p[2]; }
      saveRecords(); renderTable();
    }
    audModalClose(); audRender();
  };
  if (AUD.scope !== 'all') { apply(); toast('حُفظ التصحيح في هذا الجهاز', 'success'); return; }
  SYNC.post({ action: 'edit', token: AUTH.token(), device: SYNC.deviceId(), id: id, fields: F }, 45000)
    .then(function () { apply(); toast('حُفظ التصحيح في القاعدة', 'success'); })
    .catch(function (e) { toast('تعذّر الحفظ: ' + e.message, 'error'); });
}

/* ---------- الحذف ---------- */
function audDelete() {
  var ids = Object.keys(AUD.pick);
  if (!ids.length) return;
  audModal('حذف ' + ids.length + ' سجلاً',
    '<p class="text-sm text-slate-700 leading-relaxed">سيُحذف ' + ids.length +
    ' سجلاً نهائياً' + (AUD.scope === 'all' ? ' من قاعدة البيانات' : ' من هذا الجهاز') +
    '. لا يمكن التراجع.</p>' +
    '<p class="text-[11px] text-slate-500 mt-2">الأسماء: ' +
    esc(ids.map(function (id) {
      var r = AUD.rows.filter(function (x) { return x.id === id; })[0];
      return r ? (r.fullName || id) : id;
    }).slice(0, 8).join('، ')) + (ids.length > 8 ? ' …' : '') + '</p>',
    [{ t: 'احذف', c: 'bg-rose-600 text-white', f: 'audDeleteGo()' },
    { t: 'إلغاء', c: 'bg-slate-100 text-slate-700', f: 'audModalClose()' }]);
}

function audDeleteGo() {
  var ids = Object.keys(AUD.pick);
  var done = function (n) {
    AUD.rows = AUD.rows.filter(function (r) { return ids.indexOf(r.id) < 0; });
    if (window.records) {
      window.records = records.filter(function (r) { return ids.indexOf(r.id) < 0; });
      saveRecords(); renderTable(); refreshStartCount();
    }
    AUD.pick = {}; audModalClose(); audRender();
    toast('حُذف ' + n + ' سجلاً', 'success');
  };
  if (AUD.scope !== 'all') { done(ids.length); return; }
  SYNC.post({ action: 'remove', token: AUTH.token(), device: SYNC.deviceId(), ids: ids }, 90000)
    .then(function (r) { done(r.removed != null ? r.removed : ids.length); })
    .catch(function (e) { toast('تعذّر الحذف: ' + e.message, 'error'); });
}

/* ---------- التصدير النهائي ---------- */
function audExport() {
  var rows = AUD.rows;
  if (!rows.length) { toast('لا سجلات للتصدير', 'error'); return; }
  toast('جارٍ تجهيز الملف النهائي…', 'info');
  loadXlsx().then(function () {
    var wb = XLSX.utils.book_new();
    var dups = audDupGroups(rows), bad = audIssues(rows);

    var H = ['ت', 'رقم الوجبة', 'اسم الموظف المُدخِل', 'هاتف الموظف', 'الاسم الرباعي واللقب',
      'اسم الأم الثلاثي', 'رقم البطاقة الوطنية الموحدة', 'التولد (يوم/شهر/سنة)', 'القضاء',
      'المنطقة', 'التحصيل الدراسي', 'التخصص', 'رقم الهاتف', 'وقت الإدخال'];
    var body = function (list) {
      return [H].concat(list.map(function (r, i) {
        return [i + 1, r.batch || '', r.operatorName || '', r.operatorUser || '', r.fullName || '',
        r.motherName || '', r.nationalId || '', r.birthDate || '', r.district || '',
        r.area || '', r.education || '', r.major || '', r.phone || '', r.createdAt || ''];
      }));
    };
    var sheet = function (name, aoa, textCols) {
      var ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!rtl'] = true;
      (textCols || []).forEach(function (c) {
        for (var i = 1; i < aoa.length; i++) {
          var ref = XLSX.utils.encode_cell({ r: i, c: c });
          if (ws[ref]) { ws[ref].t = 's'; ws[ref].z = '@'; }
        }
      });
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    var TXT = [3, 6, 7, 12];

    sheet('كل المقدّمين', body(rows), TXT);

    // فريدة: الأقدم من كل رقم وطني
    var seen = {}, uniqRows = [];
    rows.forEach(function (r) {
      var k = audKey(r);
      if (!k) { uniqRows.push(r); return; }
      if (seen[k]) return; seen[k] = 1; uniqRows.push(r);
    });
    sheet('بلا تكرار', body(uniqRows), TXT);

    if (dups.length) {
      var d = [['رقم البطاقة الوطنية', 'عدد السجلات', 'الأسماء', 'الموظفون المُدخِلون']];
      dups.forEach(function (g) {
        d.push([g.nid, g.rows.length,
        g.rows.map(function (r) { return r.fullName || '؟'; }).join(' | '),
        g.rows.map(function (r) { return r.operatorName || '؟'; }).join(' | ')]);
      });
      sheet('المكرّر', d, [0]);
    }

    var sum = function (name, field) {
      var c = audCountBy(rows, field);
      sheet(name, [[name, 'عدد السجلات']].concat(c.map(function (x) { return [x.k, x.n]; })));
    };
    sum('حسب الموظف', 'operatorName');
    sum('حسب القضاء', 'district');
    sum('حسب التحصيل', 'education');
    sum('حسب التخصص', 'major');

    var issues = [['نوع الملاحظة', 'الاسم', 'الرقم الوطني', 'الهاتف', 'الموظف']];
    var LBL = { nid: 'رقم وطني ناقص', name: 'اسم ناقص', phone: 'هاتف غير صحيح',
      birth: 'تولد لا يطابق الرقم', place: 'قضاء أو منطقة فارغة' };
    Object.keys(bad).forEach(function (k) {
      bad[k].forEach(function (r) {
        issues.push([LBL[k], r.fullName || '', r.nationalId || '', r.phone || '', r.operatorName || '']);
      });
    });
    if (issues.length > 1) sheet('تحتاج مراجعة', issues, [2, 3]);

    var stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, 'Milak-Final-' + stamp + '.xlsx');
    toast('صُدِّر الملف النهائي', 'success');
  }).catch(function (e) { toast('تعذّر التصدير: ' + e.message, 'error'); });
}
