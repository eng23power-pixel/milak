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
 * ملاحظة: كلما عدّلت الكود، انشر «إصدار جديد» وإلا بقي الرابط على النسخة القديمة.
 * لا يحتاج أي مفتاح — الرابط وحده كافٍ.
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
  'فعّال', 'آخر دخول', 'عدد السجلات', 'مفتاح الجلسة (لا تعدّله)'];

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

/* ================== الموظفون ================== */
function staffRows_() {
  var sh = sheet_(SHEET_STAFF, STAFF_HEADERS, [2, 3]);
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
      token: str_(vals[i][6])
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
