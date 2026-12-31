/**
 * قاعدة بيانات «مِلاك» — Google Apps Script
 * ------------------------------------------------------------------
 * ١) افتح جدول Google Sheets جديداً.
 * ٢) القائمة: الإضافات ← Apps Script  (Extensions → Apps Script)
 * ٣) امسح ما في المحرّر والصق هذا الملف كاملاً، ثم احفظ.
 * ٤) من قائمة الدوال أعلى المحرّر اختر «تهيئة» واضغط «تشغيل» مرة واحدة.
 *      سيُنشئ الأوراق وعشرة حسابات موظفين برموز جاهزة.
 * ٥) زر «نشر» (Deploy) ← «عملية نشر جديدة» ← النوع: تطبيق ويب
 *      - تنفيذ باسم: أنا (Execute as: Me)
 *      - من يملك حق الوصول: أي شخص (Anyone)
 * ٦) انسخ الرابط المنتهي بـ /exec وضعه في «الروابط.txt» بعد db =
 *
 * الحسابات تبقى هنا في الجدول ولا تُرفع إلى GitHub.
 * الكتابة في الجدول تحتاج «مفتاح جلسة» يُعطى عند الدخول، فلا يكفي معرفة الرابط
 * لحقن سجلات. لإخراج موظف من كل أجهزته: امسح مفتاح جلسته من ورقة «الموظفون».
 * عدّل أسماء الموظفين وأرقام هواتفهم ورموزهم من ورقة «الموظفون» مباشرة.
 *
 * ملاحظة مهمّة: كلما عدّلت الكود، انشر «إصدار جديد» من نفس عملية النشر
 *   (نشر ← إدارة عمليات النشر ← قلم التعديل ← الإصدار: إصدار جديد ← نشر)
 *   كي يبقى الرابط نفسه. «عملية نشر جديدة» تعطيك رابطاً مختلفاً.
 *
 * ٧) القراءة الذكية (اختيارية لكنها ترفع الدقة كثيراً):
 *      أعد تحميل صفحة الجدول، فتظهر قائمة «مِلاك» في الأعلى.
 *      «مِلاك» ← «ضبط مفتاح الذكاء» ← الصق مفتاح Gemini ← موافق.
 *      ثم «مِلاك» ← «فحص مفتاح الذكاء» للتأكد.
 *      المفتاح يُحفظ داخل السكربت ولا يصل متصفح الموظف، فلا يُسرق من الموقع.
 */

var SHEET_DATA = 'السجلات';
var SHEET_BATCH = 'الوجبات';
var SHEET_STAFF = 'الموظفون';

var HEADERS = [
  'ت', 'رقم الوجبة', 'اسم الموظف المُدخِل', 'هاتف الموظف',
  'الاسم الرباعي واللقب', 'اسم الأم الثلاثي',
  'رقم البطاقة الوطنية الموحدة', 'التولد (يوم/شهر/سنة)', 'القضاء', 'المنطقة',
  'التحصيل الدراسي', 'التخصص', 'رقم الهاتف', 'وقت الإدخال في الجهاز',
  'وقت الوصول للقاعدة', 'الجهاز', 'المعرّف'
];
var COL_ID = HEADERS.length;                 // عمود المعرّف
var TEXT_COLS = [4, 7, 8, 13, COL_ID];       // أعمدة تبقى نصاً كي لا يسقط الصفر

var BATCH_HEADERS = ['رقم الوجبة', 'عدد السجلات', 'اسم الموظف المُدخِل', 'هاتف الموظف',
  'اسم ملف الإكسل', 'وقت الإغلاق', 'الجهاز'];
var STAFF_HEADERS = ['اسم الموظف', 'اسم الدخول (رقم الهاتف)', 'الرمز (٤ أرقام)',
  'فعّال', 'آخر دخول', 'عدد السجلات', 'مفتاح الجلسة (لا تعدّله)', 'صلاحية'];
var COL_ROLE = 8;      // اكتب «مشرف» في هذا العمود لمن يُسمح له بالإحصاء والحذف

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name, headers, textCols) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold')
      .setBackground('#0f2942').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    (textCols || []).forEach(function (c) {
      sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
  }
  return sh;
}

function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }

/** يوحّد رقم الهاتف: أرقام إنجليزية فقط، ويحوّل 964 إلى 0 */
function phone_(v) {
  var s = str_(v).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
    .replace(/[^0-9]/g, '');
  if (s.indexOf('964') === 0) s = '0' + s.slice(3);
  return s;
}

/* ================== التهيئة: تُشغَّل مرة واحدة ================== */
function تهيئة() { return setup(); }

function setup() {
  sheet_(SHEET_DATA, HEADERS, TEXT_COLS);
  sheet_(SHEET_BATCH, BATCH_HEADERS, [4]);
  var sh = sheet_(SHEET_STAFF, STAFF_HEADERS, [2, 3]);
  if (sh.getLastRow() < 2) {
    var rows = [];
    for (var i = 1; i <= 10; i++) {
      var pin = String(Math.floor(1000 + Math.random() * 9000));
      rows.push(['موظف ' + i, '', "'" + pin, 'نعم', '', 0, '']);
    }
    sh.getRange(2, 1, rows.length, STAFF_HEADERS.length).setValues(rows);
    sh.setColumnWidth(1, 220); sh.setColumnWidth(2, 190); sh.setColumnWidth(3, 120);
  }
  SpreadsheetApp.getActiveSpreadsheet().toast(
    'جاهز. اكتب أسماء الموظفين وأرقام هواتفهم في ورقة «الموظفون».', 'مِلاك', 10);
  return 'تمّت التهيئة';
}

/** يعيد عشرة رموز جديدة للموظفين (عند الحاجة لتغييرها كلها) */
function رموز_جديدة() {
  var sh = sheet_(SHEET_STAFF, STAFF_HEADERS, [2, 3]);
  var n = Math.max(0, sh.getLastRow() - 1);
  if (!n) return 'لا موظفين';
  var out = [];
  for (var i = 0; i < n; i++) out.push(["'" + String(Math.floor(1000 + Math.random() * 9000))]);
  sh.getRange(2, 3, n, 1).setValues(out);
  return 'تمّ تغيير ' + n + ' رمزاً';
}

/* ================== القراءة الذكية (Gemini) ==================
   المفتاح يُخزَّن هنا في إعدادات السكربت ولا يصل متصفح الموظف أبداً،
   فلا يستطيع أحد سرقته من الموقع المنشور على GitHub.
   لضبطه: افتح الجدول ← قائمة «مِلاك» ← «ضبط مفتاح الذكاء».
   ============================================================ */
var GEMINI_FAST = 'gemini-3.1-flash-lite';   // سريع — يُجرَّب أولاً
var GEMINI_DEEP = 'gemini-3.5-flash';        // أدقّ — يُجرَّب إن نقصت الحقول

function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('مِلاك')
      .addItem('ضبط مفتاح الذكاء', 'ضبط_مفتاح_الذكاء')
      .addItem('فحص مفتاح الذكاء', 'فحص_مفتاح_الذكاء')
      .addItem('حذف مفتاح الذكاء', 'حذف_مفتاح_الذكاء')
      .addSeparator()
      .addItem('ضبط مفتاح نشر HR', 'ضبط_مفتاح_نشر_HR')
      .addItem('فحص مفتاح نشر HR', 'فحص_مفتاح_نشر_HR')
      .addSeparator()
      .addItem('تهيئة', 'تهيئة')
      .addItem('رموز جديدة للموظفين', 'رموز_جديدة')
      .addToUi();
  } catch (e) { }
}

function ضبط_مفتاح_الذكاء() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('مفتاح الذكاء',
    'الصق مفتاح Gemini API هنا. يُحفظ داخل السكربت ولا يظهر في الموقع.',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var k = str_(r.getResponseText());
  if (!k) { ui.alert('لم تُدخل شيئاً.'); return; }
  PropertiesService.getScriptProperties().setProperty('GEMINI_KEY', k);
  ui.alert('حُفظ المفتاح. جرّب «فحص مفتاح الذكاء».');
}

function حذف_مفتاح_الذكاء() {
  PropertiesService.getScriptProperties().deleteProperty('GEMINI_KEY');
  SpreadsheetApp.getUi().alert('حُذف المفتاح. القراءة ستعود إلى محرّك الهاتف وحده.');
}

/** يُشغَّل من المحرّر مرة واحدة ليطلب جوجل إذن الاتصال بالإنترنت */
function منح_إذن_الإنترنت() {
  UrlFetchApp.fetch('https://www.google.com/generate_204', { muteHttpExceptions: true });
  return 'الإذن ممنوح — عد إلى الجدول وافحص المفتاح';
}

function فحص_مفتاح_الذكاء() {
  var ui = SpreadsheetApp.getUi();
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) { ui.alert('لا يوجد مفتاح محفوظ.'); return; }
  try {
    var res = UrlFetchApp.fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_FAST + ':generateContent',
      {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { 'x-goog-api-key': key },
        payload: JSON.stringify({ contents: [{ parts: [{ text: 'قل: جاهز' }] }] })
      });
    ui.alert(res.getResponseCode() === 200
      ? 'المفتاح يعمل. القراءة الذكية مفعّلة.'
      : 'المفتاح مرفوض (' + res.getResponseCode() + '). راجعه.');
  } catch (e) {
    var m = String(e);
    if (/script\.external_request|ليس لديك إذن|do not have permission/i.test(m)) {
      ui.alert('ينقص إذن الاتصال بالإنترنت.\n\n' +
        'افتح محرّر Apps Script، واختر من قائمة الدوال في الأعلى:\n' +
        '«منح_إذن_الإنترنت»، ثم اضغط «تشغيل»، ووافق على الأذونات.\n' +
        'بعدها انشر «إصدار جديد»، وارجع إلى هنا.');
    } else ui.alert('تعذّر الفحص: ' + m);
  }
}

var OCR_FIELDS = {
  national_front: ['الاسم', 'اسم الاب', 'اسم الجد', 'اللقب', 'اسم الام', 'الرقم الوطني', 'رقم التعريف'],
  national_back: ['جهة الاصدار', 'تاريخ الاصدار', 'تاريخ النفاذ', 'محل الولادة', 'تاريخ الولادة', 'الرقم العائلي', 'mrz'],
  residence: ['المحافظة', 'القضاء', 'الناحية', 'المحلة', 'الزقاق', 'الدار', 'التسلسل']
};
var OCR_TITLE = {
  national_front: 'الوجه الأمامي للبطاقة الوطنية العراقية',
  national_back: 'الوجه الخلفي للبطاقة الوطنية العراقية',
  residence: 'بطاقة السكن العراقية'
};

function ocrPrompt_(docType) {
  var keys = OCR_FIELDS[docType], out = [];
  for (var i = 0; i < keys.length; i++) out.push('- ' + keys[i]);
  return 'أنت قارئ مستمسكات عراقية. الصورة هي ' + OCR_TITLE[docType] + '.\n' +
    'استخرج الحقول التالية حرفياً كما هي مكتوبة في الصورة، بلا تخمين وبلا إضافة:\n' +
    out.join('\n') + '\n\nقواعد ملزمة:\n' +
    '1) أعد JSON فقط، بلا أي شرح وبلا علامات تنسيق.\n' +
    '2) المفاتيح هي الأسماء أعلاه حرفياً.\n' +
    '3) حقل لم تجده أو لم تقرأه بثقة: اجعل قيمته "".\n' +
    '4) الأرقام بالأرقام الإنكليزية (0-9). التواريخ بصيغة DD/MM/YYYY.\n' +
    '5) لا تصحّح الأسماء ولا تكملها؛ انقلها كما ظهرت.\n' +
    (docType === 'national_back'
      ? '6) حقل mrz: الأسطر الثلاثة للشريط المقروء آلياً، كل سطر 30 خانة، مفصولة بسطر جديد، وحافظ على علامات < كما هي.\n'
      : '');
}

function geminiRead_(key, model, b64, mime, docType) {
  var res = UrlFetchApp.fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': key },
      payload: JSON.stringify({
        contents: [{ parts: [
          { inline_data: { mime_type: mime || 'image/jpeg', data: b64 } },
          { text: ocrPrompt_(docType) }
        ] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' }
      })
    });
  if (res.getResponseCode() !== 200) {
    return { ok: false, code: res.getResponseCode(), err: 'الخدمة ردّت ' + res.getResponseCode() };
  }
  var fields;
  try {
    var body = JSON.parse(res.getContentText());
    fields = JSON.parse(body.candidates[0].content.parts[0].text);
  } catch (e) { return { ok: false, err: 'ردّ غير مفهوم من الخدمة' }; }
  var keys = OCR_FIELDS[docType], clean = {}, filled = 0;
  for (var i = 0; i < keys.length; i++) {
    var v = str_(fields[keys[i]]);
    clean[keys[i]] = v;
    if (v) filled++;
  }
  return { ok: true, fields: clean, filled: filled, of: keys.length, model: model };
}

/** يقرأ صورة مستمسك: السريع أولاً، والأدقّ إن جاءت الحقول ناقصة */
function ocr_(body) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!key) return { ok: false, err: 'القراءة الذكية غير مضبوطة', noKey: true };
  var docType = str_(body.docType);
  if (!OCR_FIELDS[docType]) return { ok: false, err: 'نوع مستمسك غير معروف' };
  var b64 = str_(body.image).replace(/^data:[^,]*,/, '');
  if (!b64) return { ok: false, err: 'لا توجد صورة' };
  if (b64.length > 9000000) return { ok: false, err: 'الصورة كبيرة جداً' };

  var fast = geminiRead_(key, GEMINI_FAST, b64, body.mime, docType);
  if (fast.ok && fast.filled >= fast.of - 1) return fast;
  var deep = geminiRead_(key, GEMINI_DEEP, b64, body.mime, docType);
  if (deep.ok && (!fast.ok || deep.filled >= fast.filled)) return deep;
  return fast.ok ? fast : deep;
}

/** يعيد الموظف صاحب المفتاح إن كان مشرفاً، وإلا null */
function adminOf_(token) {
  var t = str_(token); if (!t) return null;
  var s = staffRows_();
  for (var i = 0; i < s.rows.length; i++) {
    if (s.rows[i].token && s.rows[i].token === t && s.rows[i].active && s.rows[i].admin) return s.rows[i];
  }
  return null;
}

/* ================== الموظفون ================== */
function staffRows_() {
  var sh = sheet_(SHEET_STAFF, STAFF_HEADERS, [2, 3]);
  // جداول أُنشئت قبل إضافة الصلاحية: نضيف العمود بلا مساس بما فيها
  if (sh.getLastColumn() < STAFF_HEADERS.length) {
    sh.getRange(1, STAFF_HEADERS.length).setValue(STAFF_HEADERS[STAFF_HEADERS.length - 1])
      .setFontWeight('bold');
  }
  var last = sh.getLastRow();
  if (last < 2) return { sh: sh, rows: [] };
  var vals = sh.getRange(2, 1, last - 1, STAFF_HEADERS.length).getValues();
  var rows = [];
  for (var i = 0; i < vals.length; i++) {
    rows.push({
      row: i + 2,
      name: str_(vals[i][0]),
      user: phone_(vals[i][1]),
      pin: str_(vals[i][2]).replace(/^'/, ''),
      active: !/^(لا|no|false|0)$/i.test(str_(vals[i][3])),
      count: Number(vals[i][5]) || 0,
      token: str_(vals[i][6]),
      admin: /مشرف|admin/i.test(str_(vals[i][7]))
    });
  }
  return { sh: sh, rows: rows };
}

function login_(user, pin) {
  var u = phone_(user), p = str_(pin).replace(/[^0-9]/g, '');
  if (!u || !p) return { ok: false, err: 'اكتب رقم الهاتف والرمز' };
  var s = staffRows_();
  for (var i = 0; i < s.rows.length; i++) {
    var r = s.rows[i];
    if (!r.user || r.user !== u) continue;
    if (!r.active) return { ok: false, err: 'الحساب موقوف — راجع الإدارة' };
    if (r.pin !== p) return { ok: false, err: 'الرمز غير صحيح' };
    var tok = r.token;
    if (!tok) { tok = Utilities.getUuid().replace(/-/g, ''); try { s.sh.getRange(r.row, 7).setValue(tok); } catch (e) { } }
    try { s.sh.getRange(r.row, 5).setValue(new Date()); } catch (e) { }
    return { ok: true, name: r.name || u, user: u, token: tok };
  }
  return { ok: false, err: 'رقم الهاتف غير مسجَّل' };
}

function bumpCount_(user, n) {
  if (!user || !n) return;
  try {
    var s = staffRows_();
    for (var i = 0; i < s.rows.length; i++) {
      if (s.rows[i].user === phone_(user)) {
        s.sh.getRange(s.rows[i].row, 6).setValue(s.rows[i].count + n);
        return;
      }
    }
  } catch (e) { }
}

/** يتحقّق أن الطلب من موظف فعّال — الرابط وحده لا يكفي للكتابة */
function authed_(token) {
  var t = str_(token);
  if (!t) return null;
  var s = staffRows_();
  for (var i = 0; i < s.rows.length; i++) {
    if (s.rows[i].token && s.rows[i].token === t && s.rows[i].active) return s.rows[i];
  }
  return null;
}

/** المعرّفات المحفوظة مسبقاً — لمنع التكرار عند إعادة الإرسال */
/** يعيد ترقيم عمود «ت» بعد الحذف */
function renumber_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return;
  var n = [];
  for (var i = 1; i <= last - 1; i++) n.push([i]);
  sh.getRange(2, 1, n.length, 1).setValues(n);
}

function existingIds_(sh) {
  var last = sh.getLastRow();
  var map = {};
  if (last < 2) return map;
  var col = sh.getRange(2, COL_ID, last - 1, 1).getValues();
  for (var i = 0; i < col.length; i++) {
    var v = String(col[i][0] || '').trim();
    if (v) map[v] = i + 2;
  }
  return map;
}

/* ================== نشر قسم HR ==================
   المشرف يرفع القائمة من مِلاك، والسكربت يكتبها في مستودع الموقع على GitHub.
   المفتاح محفوظ هنا ولا يصل المتصفح. أنشئه بصلاحية Contents: Read and write
   على مستودع milak وحده (Fine-grained token).
   ============================================================ */
var HR_REPO = 'eng23power-pixel/milak';
var HR_BRANCH = 'main';

function ضبط_مفتاح_نشر_HR() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('مفتاح نشر HR', 'الصق مفتاح GitHub (Fine-grained) الخاص بمستودع milak.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var k = str_(r.getResponseText());
  if (!k) { ui.alert('لم تُدخل شيئاً.'); return; }
  PropertiesService.getScriptProperties().setProperty('GITHUB_KEY', k);
  ui.alert('حُفظ المفتاح. جرّب «فحص مفتاح نشر HR».');
}
function فحص_مفتاح_نشر_HR() {
  var ui = SpreadsheetApp.getUi();
  try {
    var o = gh_('get', '');
    ui.alert(o.permissions && o.permissions.push ? 'المفتاح يعمل ويستطيع النشر.' : 'المفتاح يقرأ فقط. أعطه Contents: Read and write.');
  } catch (e) { ui.alert('المفتاح لا يعمل: ' + (e.message || e)); }
}

function gh_(method, path, body) {
  var key = PropertiesService.getScriptProperties().getProperty('GITHUB_KEY');
  if (!key) throw new Error('مفتاح نشر HR غير مضبوط — من الجدول: قائمة «مِلاك» ← «ضبط مفتاح نشر HR»');
  var opt = {
    method: method, muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + key, Accept: 'application/vnd.github+json' }
  };
  if (body) opt.payload = JSON.stringify(body);
  var res = UrlFetchApp.fetch('https://api.github.com/repos/' + HR_REPO + path, opt), c = res.getResponseCode();
  if (c < 200 || c > 299) throw new Error('GitHub ردّ ' + c + (c === 401 || c === 403 || c === 404 ? ' — راجع مفتاح النشر وصلاحيته' : ''));
  return JSON.parse(res.getContentText() || '{}');
}

/** كل عملية commit واحد: إمّا تُنشر كاملة أو لا يتغيّر شيء */
function hrPublish_(b) {
  var ID = /^[a-z0-9][a-z0-9-]{1,40}$/, PART = /^[0-3][0-9a-f]$/, FILE = /^[a-z0-9][a-z0-9-]{1,60}\.(jpg|png|webp|pdf)$/;
  var head = gh_('get', '/git/ref/heads/' + HR_BRANCH).object.sha;
  var base = gh_('get', '/git/commits/' + head).tree.sha;
  var cur = gh_('get', '/contents/hr/data/index.json?ref=' + head);
  var man = JSON.parse(Utilities.newBlob(Utilities.base64Decode(String(cur.content).replace(/\s/g, ''))).getDataAsString('UTF-8'));
  var tree = [], msg = '', i;
  function addFiles(files) {
    for (var k = 0; k < files.length; k++) tree.push({ path: 'hr/docs/' + files[k].name, mode: '100644', type: 'blob',
      sha: gh_('post', '/git/blobs', { content: files[k].b64, encoding: 'base64' }).sha });
  }
  function badName(files) { return !files.every(function (f) { return FILE.test(f.name || ''); }); }
  function addDoc(d, files) {
    man.docs.unshift({ id: str_(d.id), title: str_(d.title), date: str_(d.date), files: files.map(function (f) { return f.name; }) });
  }
  function dropList(id) {
    for (var x = 0; x < man.lists.length; x++) if (man.lists[x].id === id) {
      var L = man.lists.splice(x, 1)[0];
      (L.parts || []).forEach(function (p) { tree.push({ path: 'hr/data/' + L.id + '/' + p + '.json', mode: '100644', type: 'blob', sha: null }); });
      return x;
    }
    return -1;
  }

  if (b.op === 'list') {
    var L = b.list || {}, parts = Object.keys(b.shards || {});
    if (!ID.test(L.id || '') || !str_(L.title) || !parts.length) return { ok: false, err: 'بيانات القائمة ناقصة' };
    if (man.lists.some(function (x) { return x.id === L.id; })) return { ok: false, err: 'المعرّف مستعمل' };
    if (!parts.every(function (p) { return PART.test(p); })) return { ok: false, err: 'تقسيم غير صحيح' };
    var at = 0;
    if (b.replace) { at = dropList(str_(b.replace)); if (at < 0) return { ok: false, err: 'القائمة القديمة غير موجودة — حدّث الشاشة' }; }
    var files = b.files || [];
    if (badName(files)) return { ok: false, err: 'اسم ملف غير صحيح' };
    addFiles(files);
    if (b.doc && files.length) addDoc(b.doc, files);
    parts.forEach(function (p) {
      tree.push({ path: 'hr/data/' + L.id + '/' + p + '.json', mode: '100644', type: 'blob', content: String(b.shards[p]) });
    });
    L.parts = parts.sort();
    man.lists.splice(at, 0, L);
    msg = (b.replace ? 'HR: تحديث قائمة ' : 'HR: قائمة جديدة ') + L.title;
  } else if (b.op === 'doc') {
    var d = b.doc || {}, fs = b.files || [];
    if (!ID.test(d.id || '') || !str_(d.title) || !fs.length || badName(fs)) return { ok: false, err: 'بيانات الملف ناقصة أو نوعه غير مقبول' };
    if (man.docs.some(function (x) { return x.id === d.id; })) return { ok: false, err: 'المعرّف مستعمل' };
    addFiles(fs); addDoc(d, fs);
    msg = 'HR: ' + str_(d.title);
  } else if (b.op === 'dropdoc') {
    var n = -1;
    man.docs.forEach(function (x, k) { if (x.id === str_(b.id)) n = k; });
    if (n < 0) return { ok: false, err: 'الملف غير موجود' };
    man.docs.splice(n, 1)[0].files.forEach(function (f) { tree.push({ path: 'hr/docs/' + f, mode: '100644', type: 'blob', sha: null }); });
    man.lists.forEach(function (L) { if (L.docs) L.docs = L.docs.filter(function (x) { return x !== str_(b.id); }); });
    msg = 'HR: حذف ملف';
  } else if (b.op === 'drop') {
    if (dropList(str_(b.id)) < 0) return { ok: false, err: 'القائمة غير موجودة' };
    msg = 'HR: حذف قائمة';
  } else if (b.op === 'settings') {
    man.contact = phone_(b.contact);
    man.posts = (b.posts || []).slice(0, 30).map(function (p) { return { title: str_(p.title), text: str_(p.text), date: str_(p.date) }; });
    msg = 'HR: الأخبار ورقم التواصل';
  } else return { ok: false, err: 'عملية غير معروفة' };

  man.updated = Utilities.formatDate(new Date(), 'Asia/Baghdad', 'yyyy-MM-dd');
  tree.push({ path: 'hr/data/index.json', mode: '100644', type: 'blob', content: JSON.stringify(man, null, 1) });
  var t = gh_('post', '/git/trees', { base_tree: base, tree: tree });
  var c = gh_('post', '/git/commits', { message: msg, tree: t.sha, parents: [head] });
  gh_('patch', '/git/refs/heads/' + HR_BRANCH, { sha: c.sha, force: false });
  return { ok: true, manifest: man };
}

/* ================== الواجهة ================== */
function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, err: 'طلب غير مفهوم' }); }
  var action = body.action || 'save';

  // الدخول لا يحتاج قفلاً
  if (action === 'login') {
    try { return json_(login_(body.user, body.pin)); }
    catch (err) { return json_({ ok: false, err: String(err && err.message || err) }); }
  }

  // القراءة الذكية: بلا قفل — تأخذ ثواني ولا يصحّ أن تعطّل حفظ بقية الموظفين
  if (action === 'ocr') {
    if (!authed_(body.token)) return json_({ ok: false, err: 'الجلسة غير صالحة — سجّل الدخول من جديد' });
    try { return json_(ocr_(body)); }
    catch (err) {
      var m = String(err && err.message || err);
      if (/script\.external_request|ليس لديك إذن|do not have permission/i.test(m)) {
        m = 'القاعدة لم تُمنح إذن الاتصال بالإنترنت — شغّل «منح_إذن_الإنترنت» من محرّر السكربت ثم انشر إصداراً جديداً';
      }
      return json_({ ok: false, err: m, noKey: true });
    }
  }

  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); }
  catch (err) { return json_({ ok: false, err: 'القاعدة مشغولة — أعد المحاولة' }); }

  try {
    if (action === 'ping') {
      var sh0 = sheet_(SHEET_DATA, HEADERS, TEXT_COLS);
      var st = staffRows_();
      return json_({
        ok: true, sheet: SpreadsheetApp.getActiveSpreadsheet().getName(),
        rows: Math.max(0, sh0.getLastRow() - 1),
        staff: st.rows.filter(function (r) { return r.user && r.active; }).length,
        at: new Date().toISOString()
      });
    }

    if (action === 'batch') {
      if (!authed_(body.token)) return json_({ ok: false, err: 'الجلسة غير صالحة — سجّل الدخول من جديد' });
      var shb = sheet_(SHEET_BATCH, BATCH_HEADERS, [4]);
      var b = body.batch || {};
      shb.appendRow([b.batch || '', b.count || 0, str_(b.operator), "'" + phone_(b.operatorUser),
        str_(b.file), new Date(), str_(body.device)]);
      return json_({ ok: true });
    }

    if (action === 'save') {
      if (!authed_(body.token)) return json_({ ok: false, err: 'الجلسة غير صالحة — سجّل الدخول من جديد' });
      var rows = body.rows || [];
      if (!rows.length) return json_({ ok: true, saved: [] });
      var sh = sheet_(SHEET_DATA, HEADERS, TEXT_COLS);
      var seen = existingIds_(sh);
      var start = Math.max(0, sh.getLastRow() - 1);
      var out = [], saved = [], now = new Date(), added = 0, who = '';

      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || {};
        var id = str_(r.id);
        if (!id) continue;
        if (seen[id]) {                       // مُرسَل سابقاً: لا يُكرَّر
          saved.push({ id: id, serial: seen[id] - 1, dup: true });
          continue;
        }
        var serial = start + out.length + 1;
        who = who || phone_(r.operatorUser);
        out.push([
          serial, r.batch || '', str_(r.operatorName), "'" + phone_(r.operatorUser),
          str_(r.fullName), str_(r.motherName),
          "'" + str_(r.nationalId), "'" + str_(r.birthDate), str_(r.district), str_(r.area),
          str_(r.education), str_(r.major), "'" + str_(r.phone), str_(r.createdAt),
          now, str_(body.device), id
        ]);
        saved.push({ id: id, serial: serial });
        seen[id] = serial + 1;
        added++;
      }
      if (out.length) {
        sh.getRange(sh.getLastRow() + 1, 1, out.length, HEADERS.length).setValues(out);
        bumpCount_(who, added);
      }
      return json_({ ok: true, saved: saved, total: Math.max(0, sh.getLastRow() - 1) });
    }

    /* ====== الإحصاء والمعالجة: للمشرف وحده ======
       سحب كل السجلات أو حذفها حقٌّ لا يُعطى لكل موظف، فبيانات المواطنين
       لا ينبغي أن تنزل إلى خمسين هاتفاً. اكتب «مشرف» في عمود الصلاحية لمن يُسمح له. */
    if (action === 'all' || action === 'edit' || action === 'remove') {
      var admin = adminOf_(body.token);
      if (!admin) {
        return json_({ ok: false, notAdmin: true,
          err: 'هذه الشاشة للمشرف — اكتب «مشرف» في عمود الصلاحية بورقة الموظفين' });
      }
      var shd = sheet_(SHEET_DATA, HEADERS, TEXT_COLS);
      var lastR = shd.getLastRow();

      if (action === 'all') {
        if (lastR < 2) return json_({ ok: true, rows: [], headers: HEADERS });
        var vals = shd.getRange(2, 1, lastR - 1, HEADERS.length).getValues();
        var rows = [];
        for (var vi = 0; vi < vals.length; vi++) {
          var v = vals[vi];
          rows.push({
            serial: v[0], batch: v[1], operatorName: str_(v[2]), operatorUser: phone_(v[3]),
            fullName: str_(v[4]), motherName: str_(v[5]), nationalId: str_(v[6]).replace(/\D/g, ''),
            birthDate: str_(v[7]), district: str_(v[8]), area: str_(v[9]),
            education: str_(v[10]), major: str_(v[11]), phone: phone_(v[12]),
            createdAt: str_(v[13]), savedAt: str_(v[14]), device: str_(v[15]), id: str_(v[16])
          });
        }
        return json_({ ok: true, rows: rows, by: admin.name });
      }

      // موضع كل معرّف في الورقة
      var idx = {}, ids = lastR > 1 ? shd.getRange(2, COL_ID, lastR - 1, 1).getValues() : [];
      for (var ii = 0; ii < ids.length; ii++) {
        var k = str_(ids[ii][0]); if (k) idx[k] = ii + 2;
      }

      if (action === 'edit') {
        var eid = str_(body.id), r = idx[eid];
        if (!r) return json_({ ok: false, err: 'لم أجد السجل في القاعدة' });
        var F = body.fields || {};
        var MAP = {
          fullName: 5, motherName: 6, nationalId: 7, birthDate: 8, district: 9,
          area: 10, education: 11, major: 12, phone: 13
        };
        var TXT = { nationalId: 1, birthDate: 1, phone: 1 }, n = 0, key;
        for (key in MAP) {
          if (!MAP.hasOwnProperty(key) || !F.hasOwnProperty(key)) continue;
          var val = str_(F[key]);
          if (key === 'nationalId') val = val.replace(/\D/g, '');
          if (key === 'phone') val = phone_(val);
          shd.getRange(r, MAP[key]).setValue(TXT[key] ? "'" + val : val);
          n++;
        }
        return json_({ ok: true, changed: n, id: eid });
      }

      // remove: حذف من الأسفل إلى الأعلى كي لا تنزاح الصفوف
      var del = [].concat(body.ids || []).map(str_).filter(Boolean);
      var rowsToDel = [];
      for (var di = 0; di < del.length; di++) if (idx[del[di]]) rowsToDel.push(idx[del[di]]);
      rowsToDel.sort(function (a, b) { return b - a; });
      for (var ri = 0; ri < rowsToDel.length; ri++) shd.deleteRow(rowsToDel[ri]);
      if (rowsToDel.length) renumber_(shd);
      return json_({ ok: true, removed: rowsToDel.length, asked: del.length });
    }

    if (action === 'hr') {
      if (!adminOf_(body.token)) {
        return json_({ ok: false, notAdmin: true, err: 'إدارة HR للمشرف — اكتب «مشرف» في عمود الصلاحية بورقة الموظفين' });
      }
      return json_(hrPublish_(body));
    }

    return json_({ ok: false, err: 'إجراء غير معروف: ' + action });
  } catch (err) {
    return json_({ ok: false, err: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  try {
    var sh = sheet_(SHEET_DATA, HEADERS, TEXT_COLS);
    var st = staffRows_();
    return json_({
      ok: true,
      rows: Math.max(0, sh.getLastRow() - 1),
      staff: st.rows.filter(function (r) { return r.user && r.active; }).length,
      sheet: SpreadsheetApp.getActiveSpreadsheet().getName()
    });
  } catch (err) {
    return json_({ ok: false, err: String(err && err.message ? err.message : err) });
  }
}
