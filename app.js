/* ============================================================
   أداة جمع وتصدير بيانات التعيين — المنطق الرئيسي
   الخزن داخل الهاتف، والتصدير بوجبات متسلسلة.
   ============================================================ */
'use strict';

var K = {
  RECORDS: 'sd_records_v1',
  OPERATOR: 'sd_operator_v1',
  BATCH: 'sd_batch_v1',
  SERIAL: 'sd_serial_v1',
  SETTINGS: 'sd_settings_v1',
  EXPORTS: 'sd_exports_v1'
};

var NATIVE = (typeof Native !== 'undefined' && Native);
var APP_VERSION = '1.5.0';
var records = [];
var editingId = null;
var pendingCards = {};     // صور المستمسكات قبل حفظ السجل
var lastScan = {};         // آخر نتائج القراءة لكل مستمسك
var autoFilled = {};       // الحقول التي مُلئت تلقائياً

/* ---------------- أدوات ---------------- */
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function toast(msg, type) {
  var c = $('toast-container'), t = document.createElement('div');
  var cls = { success: 'bg-excel-600', error: 'bg-rose-600', info: 'bg-navy-900' };
  var ic = { success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info' };
  type = type || 'success';
  t.className = 'pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl text-white text-sm font-bold fade-in ' + (cls[type] || cls.info);
  t.innerHTML = '<i class="fa-solid ' + (ic[type] || ic.info) + ' text-lg"></i><span>' + esc(msg) + '</span>';
  c.appendChild(t);
  setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(function () { t.remove(); }, 300); }, 3600);
}
function num(k, d) { var v = parseInt(localStorage.getItem(k), 10); return isNaN(v) ? d : v; }
function fmtBytes(n) {
  if (!n) return '0';
  if (n < 1024) return n + ' بايت';
  if (n < 1048576) return (n / 1024).toFixed(0) + ' كيلوبايت';
  return (n / 1048576).toFixed(1) + ' ميغابايت';
}

/* ---------------- الإعدادات ---------------- */
function getSettings() {
  try {
    var s = JSON.parse(localStorage.getItem(K.SETTINGS) || '{}');
    return { arabic: s.arabic !== false, keepImg: false, key: '' };
  } catch (e) { return { arabic: true, keepImg: false, key: '' }; }
}
function openSettings() {
  var s = getSettings();
  $('set-arabic').checked = s.arabic;
  $('set-db').value = SYNC.url();
  $('db-test').textContent = '';
  var q = SYNC.pending();
  $('usage-text').textContent = 'سجلات الوجبة: ' + records.length +
    ' · بانتظار الحفظ في قاعدة البيانات: ' + q +
    ' · الوجبات المصدَّرة: ' + exportLog().length;
  $('settings-modal').classList.remove('hidden');
}
function refreshLoginSetup() {
  var b = $('lg-setup'); if (!b) return;
  if (SYNC.url()) b.classList.add('hidden'); else b.classList.remove('hidden');
}

function saveSettings() {
  var u = $('set-db').value.trim();
  if (u && !SYNC.valid(u)) { toast('الرابط يجب أن ينتهي بـ /exec', 'error'); return; }
  SYNC.setUrl(u);
  localStorage.setItem(K.SETTINGS, JSON.stringify({ arabic: $('set-arabic').checked }));
  updateEngineBadge();
  updateSyncBadge();
  closeModal('settings-modal');
  refreshLoginSetup();
  toast('حُفظت الإعدادات', 'info');
  if (u) syncNow(true);
}
function testDb() {
  var u = $('set-db').value.trim();
  if (!SYNC.valid(u)) { $('db-test').textContent = 'الرابط غير صحيح — يجب أن ينتهي بـ /exec'; return; }
  var old = SYNC.url(); SYNC.setUrl(u);
  $('db-test').textContent = 'جارٍ الاختبار…';
  SYNC.ping().then(function (r) {
    if (r && r.ok) {
      $('db-test').innerHTML = '<span class="text-excel-600 font-bold">متصل ✓ ' + esc(r.sheet || '') + '</span>';
    } else {
      SYNC.setUrl(old);
      $('db-test').innerHTML = '<span class="text-rose-600">' + esc((r && r.err) || 'فشل') + '</span>';
    }
  });
}
function closeModal(id) { $(id).classList.add('hidden'); }
function updateEngineBadge() {
  var s = getSettings();
  $('engine-badge').textContent = s.arabic ? 'قراءة كاملة داخل الهاتف' : 'أرقام فقط';
}

/* ---------------- المزامنة مع قاعدة البيانات ---------------- */
function updateSyncBadge() {
  var n = SYNC.pending(), b = $('sync-count'), ic = $('sync-ic');
  $('stat-pending').textContent = n;
  if (n > 0) { b.classList.remove('hidden'); b.textContent = n > 99 ? '99+' : n; }
  else b.classList.add('hidden');
  if (!SYNC.url()) { ic.className = 'fa-solid fa-cloud text-slate-400'; $('sync-btn').title = 'لم يُضبط رابط قاعدة البيانات'; }
  else if (n > 0) { ic.className = 'fa-solid fa-cloud-arrow-up text-amber-300'; $('sync-btn').title = n + ' سجلاً بانتظار الحفظ'; }
  else { ic.className = 'fa-solid fa-cloud-check text-emerald-300'; $('sync-btn').title = 'كل السجلات محفوظة'; }
}

function syncNow(quiet) {
  if (!SYNC.url()) { if (!quiet) { toast('اضبط رابط قاعدة البيانات من الإعدادات', 'error'); openSettings(); } return; }
  if (!SYNC.pending()) { if (!quiet) toast('لا شيء بانتظار الحفظ', 'info'); updateSyncBadge(); return; }
  if (!navigator.onLine) { if (!quiet) toast('لا إنترنت — ستُرسل تلقائياً عند عودته', 'error'); return; }
  $('sync-ic').className = 'fa-solid fa-rotate text-sky-300 animate-spin';
  SYNC.flush(function (r) {
    updateSyncBadge();
    if (r.ok && r.saved && r.saved.length) {
      markSynced(r.saved);
      if (!quiet) toast('حُفظ ' + r.saved.length + ' سجلاً في قاعدة البيانات');
      if (r.pending) setTimeout(function () { syncNow(true); }, 800);
    } else if (!r.ok && !quiet) toast(r.err || 'تعذّر الحفظ', 'error');
  });
}

function markSynced(saved) {
  var by = {};
  saved.forEach(function (x) { by[x.id] = x; });
  var hit = false;
  records.forEach(function (r) {
    if (by[r.id]) { r.synced = true; if (by[r.id].serial) r.dbSerial = by[r.id].serial; hit = true; }
  });
  if (hit) { saveRecords(); renderTable(); }
}

function retryQueue() { syncNow(); }

/* سجل الوجبات المصدَّرة من هذا الجهاز */
function exportLog() {
  try { return JSON.parse(localStorage.getItem(K.EXPORTS) || '[]'); } catch (e) { return []; }
}
function addExportLog(e) {
  var l = exportLog(); l.unshift(e); l = l.slice(0, 60);
  try { localStorage.setItem(K.EXPORTS, JSON.stringify(l)); } catch (er) { }
}

/* ---------------- الموظف والوجبة ---------------- */
function getOperatorName() { var s = AUTH.session(); return s ? (s.name || s.user) : ''; }
function getOperatorUser() { var s = AUTH.session(); return s ? s.user : ''; }
function batchNo() { return num(K.BATCH, 1); }
function lastSerial() { return num(K.SERIAL, 0); }

/* ---------------- التخزين ---------------- */
function loadRecords() {
  try { records = JSON.parse(localStorage.getItem(K.RECORDS) || '[]'); }
  catch (e) { records = []; }
}
function saveRecords() {
  try { localStorage.setItem(K.RECORDS, JSON.stringify(records)); }
  catch (e) { toast('ذاكرة الهاتف ممتلئة — صدّر الوجبة', 'error'); }
  refreshStats();
}
function refreshStats() {
  $('stat-total').textContent = records.length;
  $('stat-batch').textContent = batchNo();
  if (typeof SYNC !== 'undefined') updateSyncBadge();
}

/* ---------------- الاستمارة ---------------- */
function populateDateSelects() {
  var d = $('f-birthDay'), m = $('f-birthMonth'), y = $('f-birthYear'), i;
  for (i = 1; i <= 31; i++) d.add(new Option(String(i).padStart(2, '0'), String(i).padStart(2, '0')));
  for (i = 1; i <= 12; i++) m.add(new Option(String(i).padStart(2, '0'), String(i).padStart(2, '0')));
  var cur = new Date().getFullYear();
  for (i = cur - 14; i >= 1940; i--) y.add(new Option(String(i), String(i)));
}

function checkNid() {
  var v = $('f-nationalId').value, h = $('nid-hint');
  h.className = 'text-[11px] mt-1 ';
  if (!v) { h.className += 'text-slate-500'; h.textContent = '١٢ رقماً — أول أربعة منها سنة التولد.'; return; }
  if (v.length !== 12) { h.className += 'text-amber-600'; h.textContent = 'عدد الأرقام ' + v.length + ' — المطلوب ١٢.'; return; }
  var y = +v.slice(0, 4), cur = new Date().getFullYear();
  if (y < 1900 || y > cur) { h.className += 'text-rose-600'; h.textContent = 'أول أربعة أرقام (' + v.slice(0, 4) + ') ليست سنة ميلاد — راجع الرقم.'; return; }
  h.className += 'text-excel-600';
  h.textContent = 'الرقم سليم · سنة التولد منه ' + y;
  var ys = $('f-birthYear');
  if (!ys.value) {
    for (var i = 0; i < ys.options.length; i++) if (ys.options[i].value === String(y)) { ys.value = String(y); break; }
  }
}

function setField(id, val, src) {
  if (val == null || val === '') return false;
  var el = $(id);
  if (!el) return false;
  if (el.tagName === 'SELECT') {
    var found = false;
    for (var i = 0; i < el.options.length; i++) if (el.options[i].value === String(val)) { found = true; break; }
    if (!found) return false;
  }
  el.value = val;
  el.classList.add('auto-filled');
  autoFilled[id] = src || true;
  if (id === 'f-phone') refreshCallBtns();
  if (id === 'f-district') onDistrictChange();
  return true;
}

/* ============================================================
   المفردات: قوائم جاهزة + كتابة حرّة + تعلّم ما يكتبه الموظف
   القوائم محفوظة في الهاتف، فتعمل بلا إنترنت وتكبر مع الاستعمال.
   ============================================================ */
var PLACES = {
   "البصرة": [
    "مركز البصرة",
    "الأبلة",
    "الأصمعي",
    "الأصمعي الجديد",
    "الأصمعي القديم",
    "البراضعية",
    "البصرة القديمة",
    "البكر والأحرار",
    "التحسينية",
    "التميمية",
    "الجبيلة",
    "الجنينة",
    "الحكيمية",
    "الخليلية",
    "الرشيدية",
    "الساحات",
    "السراجي",
    "السيمر",
    "الصبخة",
    "الطوبة والنخيلة",
    "الطويسة",
    "العباسية",
    "العشار",
    "القبلة",
    "الكباسي",
    "الكزيزة",
    "المشراق الجديد",
    "المشراق القديم",
    "المعقل",
    "المفتية",
    "المقام",
    "المهندسين",
    "الموفقية",
    "النجيبية",
    "الهوير",
    "بريهة",
    "حي الأندلس",
    "حي الجزائر",
    "حي الجزيرة",
    "حي الجمهورية",
    "حي الحسين",
    "حي الخضراء",
    "حي الخليج العربي",
    "حي الرافدين",
    "حي الرسالة",
    "حي الشهداء",
    "حي الطليعة",
    "حي الغدير",
    "حي القاسم الشمالي",
    "حي الكفاءات",
    "حي الموظفين",
    "حي الوحدة",
    "خمسة ميل",
    "دور الشرطة",
    "دور النفط",
    "علي الشرقي",
    "كتيبان",
    "كردلان",
    "كرمة علي",
    "مناوي باشا",
    "مناوي لجم",
    "نضران",
    "نهر معقل"
   ],
   "أبو الخصيب": [
    "مركز أبو الخصيب",
    "أبو فلوس",
    "البهادرية",
    "الرباط الكبير",
    "السيبة",
    "باب الميدان",
    "حمدان",
    "حي الرسول",
    "سيد غريب",
    "طريق الصحراء",
    "عبدليان",
    "عويسيان",
    "فجة العرب",
    "كوت الصالحي",
    "محيلة",
    "مناوي لجم",
    "مهيجران",
    "نهر خوز",
    "يوسفان"
   ],
   "الزبير": [
    "مركز الزبير",
    "أم قصر",
    "البرجسية",
    "الجمهورية الثانية",
    "الرميلة",
    "السلايط",
    "الشعيبة",
    "الشعيبة الشرقية",
    "الصالحية",
    "حي الحسين",
    "حي السلام",
    "خور الزبير",
    "سفوان",
    "محلة العرب"
   ],
   "القرنة": [
    "مركز القرنة",
    "أبو بصير",
    "الثغر",
    "السويب",
    "الشافي",
    "الشرش",
    "النهيرات",
    "بني منصور"
   ],
   "المدينة": [
    "مركز المدينة",
    "أم الشيوخ",
    "العز",
    "الهوير",
    "طلحة",
    "عز الدين سليم"
   ],
   "شط العرب": [
    "مركز شط العرب",
    "التنومة",
    "الدير",
    "الفيحاء",
    "النشوة"
   ],
   "الفاو": [
    "مركز الفاو",
    "الإمام القائم",
    "البحار"
   ],
   "الهارثة": [
    "مركز الهارثة",
    "أبو صخير",
    "الخورة",
    "الشلهة",
    "اللطيف",
    "بني مالك الجنوبية",
    "بني مالك الشمالية",
    "كرمة علي",
    "نهر عمر"
   ],
   "الدير": [
    "مركز الدير",
    "الثغر"
   ],
   "خور الزبير": [
    "مركز خور الزبير",
    "المزارع",
    "حي الانتصار",
    "حي الباقر",
    "حي الحسين",
    "حي الرسول"
   ],
   "القبلة": [
    "مركز القبلة",
    "الثيلة",
    "الجزائر",
    "حي الشهداء",
    "حي القائم"
   ],
   "المربد": [
    "مركز المربد",
    "الزبير الشعيبة"
   ],
   "المعقل": [
    "مركز المعقل",
    "الأبلة",
    "خمسة ميل",
    "نهر معقل"
   ],
   "سفوان": [
    "مركز سفوان"
   ],
   "أم قصر": [
    "مركز أم قصر",
    "الميناء"
   ],
   "الإمام الصادق": [
    "مركز الإمام الصادق"
   ],
   "النشوة": [
    "مركز النشوة"
   ],
   "الثغر": [
    "مركز الثغر"
   ],
   "طلحة": [
    "مركز طلحة"
   ],
   "السيبة": [
    "مركز السيبة"
   ],
   "كرمة علي": [
    "مركز كرمة علي"
   ]
  };

var MAJORS = ['لا يوجد', 'علوم حاسوب', 'هندسة مدنية', 'هندسة كهرباء', 'هندسة ميكانيك',
  'محاسبة', 'إدارة أعمال', 'اقتصاد', 'قانون', 'تربية', 'لغة عربية', 'لغة إنكليزية',
  'رياضيات', 'فيزياء', 'كيمياء', 'علوم حياة', 'تمريض', 'صيدلة', 'طب', 'طب أسنان',
  'علوم زراعية', 'إحصاء', 'جغرافية', 'تاريخ', 'علوم سياسية', 'إعلام', 'آثار'];

var LS_LEARN = 'sd_vocab_v1';

/** شهادات لا تخصص لها — يُملأ حقل التخصص عنها تلقائياً بـ«لا يوجد» (مطبَّعة عبر vnorm لتجاهل الهمزة/التاء المربوطة) */
var BASIC_EDU_LEVELS = ['لا يقرأ ولا يكتب', 'يقرأ ويكتب', 'ابتدائية', 'متوسطة', 'إعدادية'].map(vnorm);

/** يوحّد صور الحرف للمقارنة فقط — القيمة تُحفظ كما كُتبت */
function vnorm(s) {
  return String(s == null ? '' : s).trim()
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ـ/g, '')
    .replace(/\s+/g, ' ');
}

function vocab() {
  try {
    var v = JSON.parse(localStorage.getItem(LS_LEARN) || '{}');
    if (!v || typeof v !== 'object') v = {};
    v.districts = v.districts || []; v.areas = v.areas || {}; v.majors = v.majors || [];
    return v;
  } catch (e) { return { districts: [], areas: {}, majors: [] }; }
}
function vocabSave(v) { try { localStorage.setItem(LS_LEARN, JSON.stringify(v)); } catch (e) { } }

/** يدمج قائمة جاهزة مع متعلَّمة بلا تكرار (المطبَّع هو الميزان) */
function mergeList(base, extra) {
  var seen = {}, out = [];
  (base || []).concat(extra || []).forEach(function (x) {
    var s = String(x == null ? '' : x).trim(); if (!s) return;
    var k = vnorm(s); if (seen[k]) return;
    seen[k] = 1; out.push(s);
  });
  return out.sort(function (a, b) { return a.localeCompare(b, 'ar'); });
}

function allDistricts() {
  var base = []; for (var k in PLACES) if (PLACES.hasOwnProperty(k)) base.push(k);
  return mergeList(base, vocab().districts);
}
function areasOf(district) {
  var v = vocab(), k = vnorm(district), base = [], learned = [], kk;
  for (kk in PLACES) if (PLACES.hasOwnProperty(kk) && vnorm(kk) === k) base = PLACES[kk];
  for (kk in v.areas) if (v.areas.hasOwnProperty(kk) && vnorm(kk) === k) learned = v.areas[kk];
  return mergeList(base, learned);
}
function allMajors() { return mergeList(MAJORS, vocab().majors); }

function fillList(id, items) {
  var dl = $(id); if (!dl) return;
  var h = '';
  for (var i = 0; i < items.length; i++) h += '<option value="' + esc(items[i]) + '">';
  dl.innerHTML = h;
}

function onDistrictChange() {
  var d = ($('f-district').value || '').trim();
  var list = areasOf(d);
  fillList('areas-list', list);
  var hint = $('area-hint');
  if (hint) {
    if (!d) hint.textContent = 'اختر القضاء أولاً لتظهر مناطقه.';
    else if (!list.length) hint.textContent = 'لا مناطق محفوظة لهذا القضاء بعد — اكتبها وستُحفظ.';
    else hint.textContent = list.length + ' منطقة جاهزة — أو اكتب غيرها.';
  }
}

function refreshVocab() {
  fillList('districts-list', allDistricts());
  fillList('majors-list', allMajors());
  onDistrictChange();
}

/** يحفظ ما كتبه الموظف إن لم يكن في القوائم، فيظهر له لاحقاً */
function learnFrom(rec) {
  if (!rec) return;
  var v = vocab(), changed = false;
  var d = String(rec.district || '').trim(), a = String(rec.area || '').trim(),
      m = String(rec.major || '').trim();
  var has = function (list, x) {
    var k = vnorm(x);
    for (var i = 0; i < list.length; i++) if (vnorm(list[i]) === k) return true;
    return false;
  };
  if (d && !has(allDistricts(), d)) { v.districts.push(d); changed = true; }
  if (d && a) {
    var key = null, kk;
    for (kk in v.areas) if (v.areas.hasOwnProperty(kk) && vnorm(kk) === vnorm(d)) key = kk;
    if (!key) { key = d; v.areas[key] = v.areas[key] || []; }
    if (!has(areasOf(d), a)) { v.areas[key].push(a); changed = true; }
  }
  if (m && !has(allMajors(), m)) { v.majors.push(m); changed = true; }
  if (changed) { vocabSave(v); refreshVocab(); }
}

/* ===== الاتصال والواتساب بالرقم المُدخَل ===== */
/** يحوّل الرقم العراقي إلى الصيغة الدولية بلا + : 07801234567 ← 9647801234567 */
function intlPhone(v) {
  var s = String(v || '').replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
    .replace(/[^0-9]/g, '');
  if (s.indexOf('00964') === 0) s = s.slice(5);
  else if (s.indexOf('964') === 0) s = s.slice(3);
  if (s.charAt(0) === '0') s = s.slice(1);
  if (!/^7\d{9}$/.test(s)) return '';          // الهاتف العراقي: 7 ثم تسعة أرقام
  return '964' + s;
}

function phoneValue() { return ($('f-phone') && $('f-phone').value) || ''; }

function refreshCallBtns() {
  var okNum = !!intlPhone(phoneValue());
  var c = $('btn-call'), w = $('btn-wa');
  if (c) c.disabled = !okNum;
  if (w) w.disabled = !okNum;
}

function callPhone() {
  var raw = String(phoneValue()).replace(/[^0-9]/g, '');
  if (!intlPhone(raw)) { toast('رقم الهاتف غير صحيح', 'error'); return; }
  window.location.href = 'tel:' + raw;        // الاتصال المحلي بالرقم كما كُتب
}

function waPhone() {
  var n = intlPhone(phoneValue());
  if (!n) { toast('رقم الهاتف غير صحيح', 'error'); return; }
  window.open('https://wa.me/' + n, '_blank', 'noopener');
}

function readFormData(validate) {
  var g = function (id) { return ($(id).value || '').trim(); };
  var o = {
    fullName: g('f-fullName'), motherName: g('f-motherName'), nationalId: g('f-nationalId'),
    birthDay: g('f-birthDay'), birthMonth: g('f-birthMonth'), birthYear: g('f-birthYear'),
    district: g('f-district'), area: g('f-area'), education: g('f-education'),
    major: g('f-major'), phone: g('f-phone')
  };
  if (!o.education) o.education = 'ابتدائية'; // شهادة فارغة (مثلاً تجاوز الحقل في الإدخال السريع) تُملأ تلقائياً
  if (BASIC_EDU_LEVELS.indexOf(vnorm(o.education)) !== -1) o.major = 'لا يوجد'; // هذه الشهادات لا تخصص لها
  if (validate) {
    var miss = Object.keys(o).filter(function (k) { return !o[k]; });
    if (miss.length) { toast('أكمل الحقول المطلوبة', 'error'); return null; }
    if (o.nationalId.length !== 12) {
      toast('رقم البطاقة الوطنية يجب أن يكون ١٢ رقماً', 'error');
      $('f-nationalId').focus(); return null;
    }
    if (o.phone.length < 10) { toast('رقم الهاتف غير صحيح', 'error'); $('f-phone').focus(); return null; }
  }
  o.id = editingId || ('r' + Date.now() + Math.random().toString(36).slice(2, 6));
  o.operatorName = getOperatorName() || 'غير محدد';
  o.operatorUser = getOperatorUser();
  o.birthDate = o.birthDay + '/' + o.birthMonth + '/' + o.birthYear;
  o.createdAt = new Date().toLocaleString('ar-IQ');
  return o;
}

function resetForm(clearCards) {
  $('employee-form').reset();
  editingId = null;
  autoFilled = {};
  Array.prototype.forEach.call(document.querySelectorAll('.auto-filled'), function (e) { e.classList.remove('auto-filled'); });
  $('form-title').textContent = 'استمارة بيانات التعيين';
  $('submit-btn-text').textContent = 'إضافة السجل إلى الوجبة';
  $('edit-mode-badge').classList.add('hidden');
  $('cancel-edit-btn').classList.add('hidden');
  $('scan-note').classList.add('hidden');
  $('nid-hint').className = 'text-[11px] text-slate-500 mt-1';
  $('nid-hint').textContent = '١٢ رقماً — أول أربعة منها سنة التولد.';
  refreshCallBtns();
  onDistrictChange();
  if (clearCards) {
    pendingCards = {}; lastScan = {};
    ['national_front', 'national_back', 'residence'].forEach(function (k) {
      var im = $('preview-' + k); im.classList.add('hidden'); im.removeAttribute('src');
      $('slot-' + k).classList.remove('done');
    });
    $('ocr-status-box').classList.add('hidden');
  }
}

/* ---------------- قراءة المستمسكات ---------------- */
function setOcrStatus(mode, title, desc, pct) {
  var box = $('ocr-status-box'), sp = $('ocr-spinner'), ic = $('ocr-status-icon');
  box.classList.remove('hidden');
  box.className = 'rounded-2xl p-3.5 border fade-in ' +
    (mode === 'loading' ? 'bg-sky-50 border-sky-200' : mode === 'success' ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200');
  $('ocr-status-title').textContent = title;
  $('ocr-status-desc').textContent = desc || '';
  $('ocr-bar').style.width = Math.round((pct || 0) * 100) + '%';
  if (mode === 'loading') { sp.classList.remove('hidden'); ic.classList.add('hidden'); }
  else {
    sp.classList.add('hidden'); ic.classList.remove('hidden');
    ic.className = 'text-xl shrink-0 fa-solid ' + (mode === 'success' ? 'fa-circle-check text-excel-600' : 'fa-circle-exclamation text-rose-600');
  }
}

var DOC_LABEL = {
  national_front: 'البطاقة الوطنية (الوجه)',
  national_back: 'البطاقة الوطنية (الظهر)',
  residence: 'بطاقة السكن'
};
var FIELD_LABEL = {
  fullName: 'الاسم الرباعي واللقب', motherName: 'اسم الأم', nationalId: 'الرقم الوطني',
  birthDay: 'اليوم', birthMonth: 'الشهر', birthYear: 'السنة', district: 'القضاء', area: 'المنطقة'
};

function fileToDataUrl(file) {
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { res(String(r.result)); };
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function handleDocScan(ev, docType) {
  var file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  var s = getSettings();

  fileToDataUrl(file).then(function (dataUrl) {
    var im = $('preview-' + docType);
    im.src = dataUrl; im.classList.remove('hidden');
    setOcrStatus('loading', 'جارٍ قراءة ' + DOC_LABEL[docType] + '…', 'تُعالَج الصورة داخل الهاتف', 0.05);

    return OCR.scan(dataUrl, docType, {
      arabic: s.arabic,
      cloudKey: s.key,
      onStep: function (label, pct) { setOcrStatus('loading', 'جارٍ قراءة ' + DOC_LABEL[docType] + '…', label, pct); }
    });
  }).then(function (res) {
    lastScan[docType] = res;
    if (s.keepImg) pendingCards[docType] = res.image;
    $('slot-' + docType).classList.add('done');

    var merged = IqParse.mergeDocs({
      national_front: (lastScan.national_front || {}).fields,
      national_back: (lastScan.national_back || {}).fields,
      residence: (lastScan.residence || {}).fields
    });

    var filled = [];
    [['fullName', 'f-fullName'], ['motherName', 'f-motherName'], ['nationalId', 'f-nationalId'],
     ['district', 'f-district'], ['area', 'f-area'], ['birthDay', 'f-birthDay'],
     ['birthMonth', 'f-birthMonth'], ['birthYear', 'f-birthYear']].forEach(function (p) {
      var key = p[0], id = p[1], el = $(id);
      if (!merged[key]) return;
      // لا نطمس تعديلاً يدوياً
      if (el.value && !autoFilled[id]) return;
      if (setField(id, merged[key], merged['_src_' + key])) filled.push(FIELD_LABEL[key] || key);
    });
    checkNid();

    var notes = [];
    var mrz = res.fields && res.fields.mrz;
    if (docType === 'national_back') {
      if (mrz && mrz.valid) notes.push('الشريط المقروء آلياً صالح — التولد والرقم مأخوذان منه.');
      else if (mrz) notes.push('قُرئ الشريط المقروء آلياً لكن أرقام التحقق لم تطابق — راجع التولد.');
      else notes.push('لم يُقرأ الشريط المقروء آلياً — قرّب الكاميرا من أسفل البطاقة.');
    }
    if (merged._warnYear) notes.push(merged._warnYear);
    if (merged._guess) notes.push('الاسم مقترح من قراءة الصورة — راجعه قبل الحفظ.');
    var ff = (lastScan.national_front || {}).fields;
    if (ff && ff.nameIncomplete) notes.push('لم يُقرأ اسم الجد أو اللقب بوضوح — أكمل الاسم الرباعي بنفسك.');
    if (!res.smart) notes.push('قُرئت داخل الهاتف — راجع الأسماء. القراءة الذكية تحتاج إنترنت ومفتاحاً مضبوطاً في القاعدة.');
    if (res.cloudErr) notes.push('تعذّرت القراءة بالذكاء الاصطناعي (' + res.cloudErr + ') فاستُعمل محرّك الهاتف.');
    if (res.arabicErr) notes.push('تعذّرت قراءة العربية داخل الهاتف.');

    if (filled.length) {
      setOcrStatus('success', 'قُرئت ' + DOC_LABEL[docType] + (res.smart ? ' — قراءة ذكية' : ''),
        'مُلئ: ' + filled.join('، ') + ' — راجعها قبل الحفظ.', 1);
      toast('مُلئ ' + filled.length + ' حقلاً تلقائياً');
    } else {
      setOcrStatus('error', 'لم تُستخرج حقول من ' + DOC_LABEL[docType],
        'صوّر البطاقة كاملة في ضوء جيد وبلا ميل، أو أدخل البيانات يدوياً.', 1);
    }
    var det = $('ocr-detail');
    if (notes.length) { det.classList.remove('hidden'); det.innerHTML = notes.map(function (n) { return '• ' + esc(n); }).join('<br>'); }
    else det.classList.add('hidden');
  }).catch(function (e) {
    setOcrStatus('error', 'تعذّرت قراءة الصورة', String(e && e.message || e), 1);
    toast('تعذّرت قراءة الصورة', 'error');
  });
}

/* ---------------- إضافة وتعديل ---------------- */
function attachCards(rec) {
  if (!NATIVE || !NATIVE.saveCard) return;
  Object.keys(pendingCards).forEach(function (k) {
    try {
      var r = JSON.parse(NATIVE.saveCard(rec.id + '_' + k, pendingCards[k]));
      if (r.ok) { rec.cards = rec.cards || {}; rec.cards[k] = r.name; }
    } catch (e) { }
  });
}

document.addEventListener('DOMContentLoaded', function () {
  $('employee-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var rec = readFormData(true);
    if (!rec) return;

    if (editingId) {
      var i = records.findIndex(function (r) { return r.id === editingId; });
      if (i !== -1) { rec.serial = records[i].serial; rec.cards = records[i].cards; rec.batch = records[i].batch; records[i] = rec; }
      rec.synced = false;
      SYNC.enqueue([rec]);
      toast('حُدِّث السجل');
      syncNow(true);
    } else {
      var dup = records.find(function (r) { return r.nationalId === rec.nationalId; });
      if (dup && !confirm('رقم البطاقة ' + rec.nationalId + ' مُسجّل في هذه الوجبة باسم «' + dup.fullName + '».\nهل تضيفه مرة أخرى؟')) return;
      rec.serial = lastSerial() + 1;
      localStorage.setItem(K.SERIAL, String(rec.serial));
      rec.batch = batchNo();
      rec.synced = false;
      attachCards(rec);
      records.unshift(rec);
      SYNC.enqueue([rec]);
      toast('أُضيف السجل — التسلسل ' + rec.serial);
      syncNow(true);
    }
    learnFrom(rec);            // يحفظ القضاء والمنطقة والتخصص الجديدة للمرات القادمة
    saveRecords();
    renderTable();
    refreshStartCount();
    resetForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  init();
});

function editRecord(id) {
  var r = records.find(function (x) { return x.id === id; });
  if (!r) return;
  editingId = id;
  ['fullName', 'motherName', 'nationalId', 'birthDay', 'birthMonth', 'birthYear',
   'district', 'area', 'education', 'major', 'phone'].forEach(function (k) {
    var el = $('f-' + k); if (el) el.value = r[k] || '';
  });
  checkNid();
  refreshCallBtns();
  onDistrictChange();
  $('form-title').textContent = 'تعديل السجل';
  $('submit-btn-text').textContent = 'حفظ التعديلات';
  $('edit-mode-badge').classList.remove('hidden');
  $('cancel-edit-btn').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteRecord(id) {
  var r = records.find(function (x) { return x.id === id; });
  if (!r) return;
  if (!confirm('حذف سجل «' + r.fullName + '» من الوجبة؟')) return;
  if (NATIVE && NATIVE.deleteCards) { try { NATIVE.deleteCards(id + '_'); } catch (e) { } }
  records = records.filter(function (x) { return x.id !== id; });
  SYNC.setQueue(SYNC.queue().filter(function (x) { return x.id !== id; }));
  if (editingId === id) resetForm(true);
  saveRecords(); renderTable();
  toast('حُذف السجل', 'info');
}

function openClearAllModal() {
  if (!records.length) { toast('الوجبة فارغة', 'info'); return; }
  $('clear-modal').classList.remove('hidden');
}
function confirmClearAll() {
  records.forEach(function (r) { if (NATIVE && NATIVE.deleteCards) { try { NATIVE.deleteCards(r.id + '_'); } catch (e) { } } });
  records = [];
  saveRecords(); renderTable(); resetForm(true); closeModal('clear-modal');
  toast('مُسحت سجلات الوجبة', 'info');
}

/* ---------------- عرض السجلات ---------------- */
function renderTable() {
  var q = ($('search-input').value || '').trim().toLowerCase();
  var list = records.filter(function (r) {
    if (!q) return true;
    return [r.fullName, r.nationalId, r.phone, r.district, r.operatorName]
      .some(function (v) { return String(v || '').toLowerCase().indexOf(q) >= 0; });
  });
  $('table-count-label').textContent = list.length + ' سجل';
  refreshStats();

  var box = $('cards-list');
  if (!list.length) { box.innerHTML = ''; $('empty-state').classList.remove('hidden'); return; }
  $('empty-state').classList.add('hidden');

  box.innerHTML = list.map(function (r) {
    var hasImg = r.cards && Object.keys(r.cards).length;
    return '<div class="p-3.5 flex items-start gap-3 hover:bg-slate-50">' +
      '<div class="w-9 h-9 rounded-xl bg-navy-900/10 text-navy-900 flex items-center justify-center text-xs font-extrabold shrink-0">' + r.serial + '</div>' +
      '<div class="flex-1 min-w-0">' +
        '<div class="flex items-center gap-2 flex-wrap">' +
          '<span class="font-bold text-navy-900 text-sm">' + esc(r.fullName) + '</span>' +
          (r.synced ? '<i class="fa-solid fa-cloud-check text-[11px] text-excel-600" title="محفوظ في قاعدة البيانات"></i>'
                    : '<i class="fa-solid fa-clock text-[11px] text-amber-500" title="بانتظار الحفظ"></i>') +
        '</div>' +
        '<div class="text-[11px] text-slate-500 mt-0.5 leading-relaxed">' +
          'الأم: ' + esc(r.motherName) + ' · التولد: <span dir="ltr">' + esc(r.birthDate) + '</span><br>' +
          'الوطنية: <span dir="ltr" class="font-mono">' + esc(r.nationalId) + '</span> · الهاتف: <span dir="ltr" class="font-mono">' + esc(r.phone) + '</span><br>' +
          esc(r.district) + ' — ' + esc(r.area) + '<br>' +
          esc(r.education) + ' · ' + esc(r.major) +
        '</div>' +
      '</div>' +
      '<div class="flex flex-col gap-1.5 shrink-0">' +
        '<button onclick="editRecord(\'' + r.id + '\')" class="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 border border-amber-200"><i class="fa-solid fa-pen-to-square"></i></button>' +
        '<button onclick="deleteRecord(\'' + r.id + '\')" class="w-9 h-9 rounded-lg bg-rose-50 text-rose-700 border border-rose-200"><i class="fa-solid fa-trash-can"></i></button>' +
      '</div>' +
    '</div>';
  }).join('');
}

/* ---------------- تصدير الوجبة ---------------- */
var HEADERS = ['ت', 'التسلسل العام', 'رقم الوجبة', 'اسم الموظف المُدخِل', 'هاتف الموظف',
  'الاسم الرباعي واللقب', 'اسم الأم الثلاثي', 'رقم البطاقة الوطنية الموحدة', 'التولد (يوم/شهر/سنة)',
  'القضاء', 'المنطقة', 'التحصيل الدراسي', 'التخصص', 'رقم الهاتف', 'تاريخ ووقت الإدخال'];
var TEXT_COLS = [4, 7, 8, 13];   // هاتف الموظف، الرقم الوطني، التولد، الهاتف — تُحفظ نصاً

function buildWorkbook(rows, batch) {
  var aoa = [HEADERS].concat(rows.map(function (r, i) {
    return [i + 1, r.serial || '', batch, r.operatorName || '', String(r.operatorUser || ''),
      r.fullName, r.motherName,
      String(r.nationalId || ''), String(r.birthDate || ''), r.district, r.area,
      r.education, r.major, String(r.phone || ''), r.createdAt || ''];
  }));
  var ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!views'] = [{ rightToLeft: true }];
  var range = XLSX.utils.decode_range(ws['!ref']);
  for (var R = 1; R <= range.e.r; R++) {
    TEXT_COLS.forEach(function (C) {
      var ref = XLSX.utils.encode_cell({ r: R, c: C });
      if (ws[ref]) { ws[ref].t = 's'; ws[ref].z = '@'; }
    });
  }
  ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 10 }, { wch: 22 }, { wch: 30 }, { wch: 24 },
    { wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 28 }, { wch: 16 }, { wch: 22 }, { wch: 14 }, { wch: 20 }];
  var wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'وجبة ' + batch);
  return wb;
}

/* المتصفح يُلغي اسم الملف المنزَّل كلّه إن كان فيه حرف عربي، فيصير «download»
   بلا امتداد — لذلك يُكتب اسم الملف بحروف لاتينية. الاسم العربي يبقى داخل
   الملف نفسه: في اسم الورقة وفي عمود «اسم الموظف المُدخِل». */
var AR2LAT = {
  'ا':'a','أ':'a','إ':'i','آ':'a','ٱ':'a','ب':'b','ت':'t','ث':'th','ج':'j','ح':'h','خ':'kh',
  'د':'d','ذ':'th','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z',
  'ع':'a','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','ة':'h',
  'و':'w','ؤ':'w','ي':'y','ى':'a','ئ':'y','ء':'', 'پ':'p','چ':'ch','ژ':'zh','گ':'g','ڤ':'v'
};
function toAscii(s) {
  var t = IqParse.toEnDigits(String(s || ''))
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[\u0600-\u06FF]/g, function (c) { return AR2LAT[c] === undefined ? '' : AR2LAT[c]; })
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_').replace(/^_|_$/g, '');
  return t;
}
function safeName(s) {
  return toAscii(s).slice(0, 24);
}

function loadXlsx() {
  if (typeof XLSX !== 'undefined') return Promise.resolve();
  return new Promise(function (res, rej) {
    var sc = document.createElement('script');
    sc.src = 'vendor/xlsx.full.min.js';
    sc.onload = function () { res(); };
    sc.onerror = function () { rej(new Error('تعذّر تحميل مكتبة الإكسل')); };
    document.head.appendChild(sc);
  });
}

function exportBatch() {
  if (!records.length) { toast('لا سجلات في الوجبة', 'error'); return; }
  toast('جارٍ تجهيز الملف…', 'info');
  loadXlsx().then(doExport).catch(function (e) { toast(String(e.message || e), 'error'); });
}

function doExport() {
  if (!getOperatorName() && !confirm('اسم الموظف المُدخِل فارغ. المتابعة؟')) return;
  var unsent = records.filter(function (r) { return !r.synced; }).length;
  if (unsent && SYNC.url() && !confirm(unsent + ' سجلاً لم يصل قاعدة البيانات بعد.\nسيبقى محفوظاً في الهاتف ويُرسل لاحقاً. تصدير الإكسل الآن؟')) return;

  var batch = batchNo();
  var ordered = records.slice().reverse();           // من الأقدم إلى الأحدث
  var wb = buildWorkbook(ordered, batch);
  var who = safeName(getOperatorName());
  var name = 'tayeen_' + (who ? who + '_' : '') + 'b' + batch + '_' +
    new Date().toISOString().slice(0, 10) + '.xlsx';

  var b64;
  try { b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }); }
  catch (e) { toast('تعذّر إنشاء ملف الإكسل', 'error'); return; }

  if (NATIVE && NATIVE.saveExport) {
    var r;
    try { r = JSON.parse(NATIVE.saveExport(name, b64)); }
    catch (e) { r = { ok: false, err: String(e) }; }
    if (!r.ok) { toast('تعذّر الحفظ: ' + (r.err || ''), 'error'); return; }
    closeBatch(batch, ordered.length, name);
    toast('حُفظت الوجبة ' + batch + ' في ' + r.path);
    setTimeout(function () {
      if (confirm('صُدِّرت الوجبة ' + batch + ' (' + ordered.length + ' سجلاً).\nهل تريد إرسال الملف الآن؟')) {
        try { NATIVE.shareExport(name); } catch (e) { }
      }
    }, 400);
  } else {
    // خارج التطبيق: تنزيل مباشر من المتصفح
    var bin = atob(b64), buf = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
    closeBatch(batch, ordered.length, name);
    toast('نُزِّلت الوجبة ' + batch + ' (' + ordered.length + ' سجلاً)');
  }
}

function closeBatch(batch, n, fileName) {
  records.forEach(function (r) { if (NATIVE && NATIVE.deleteCards) { try { NATIVE.deleteCards(r.id + '_'); } catch (e) { } } });
  addExportLog({
    batch: batch, count: n, file: fileName || '',
    operator: getOperatorName(), at: new Date().toLocaleString('ar-IQ'),
    firstSerial: n ? (lastSerial() - n + 1) : 0, lastSerial: lastSerial()
  });
  if (SYNC.url() && navigator.onLine) {
    SYNC.closeBatch({ batch: batch, count: n, operator: getOperatorName(), operatorUser: getOperatorUser(), file: fileName || '' });
  }
  records = [];
  localStorage.setItem(K.BATCH, String(batch + 1));
  saveRecords();
  renderTable();
  resetForm(true);
}

/* ---------------- الوجبات المصدَّرة ---------------- */
function openBatches() {
  var box = $('batches-list'), list = exportLog();
  if (!list.length) box.innerHTML = '<p class="text-sm text-slate-500 text-center py-6">لا وجبات مصدَّرة بعد</p>';
  else box.innerHTML = list.map(function (f) {
    return '<div class="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">' +
      '<div class="w-9 h-9 rounded-xl bg-excel-600/10 text-excel-700 flex items-center justify-center font-extrabold text-xs shrink-0">' + f.batch + '</div>' +
      '<div class="flex-1 min-w-0">' +
        '<p class="text-[12px] font-bold text-navy-900">وجبة ' + f.batch + ' — ' + f.count + ' سجلاً</p>' +
        '<p class="text-[11px] text-slate-500 mt-0.5">' + esc(f.at) + (f.operator ? ' · ' + esc(f.operator) : '') + '</p>' +
        (f.file ? '<p class="text-[10px] text-slate-400 break-all mt-0.5">' + esc(f.file) + '</p>' : '') +
      '</div></div>';
  }).join('');
  $('batches-modal').classList.remove('hidden');
}
/* ---------------- زر الرجوع ---------------- */
window.onAndroidBack = function () {
  var open = ['batches-modal', 'settings-modal', 'clear-modal'].filter(function (id) {
    return !$(id).classList.contains('hidden');
  });
  if (open.length) { closeModal(open[0]); return true; }
  return false;
};

/* ---------------- الإقلاع ---------------- */
function showWho() {
  var s = AUTH.session();
  if (!s) return;
  $('who-name').textContent = s.name || s.user;
  $('who-user').textContent = s.user + (s.offline ? ' · دخول بلا إنترنت' : '');
}

function doLogout() {
  if (SYNC.pending() && !confirm('بقيت ' + SYNC.pending() + ' سجلات لم تصل قاعدة البيانات بعد.\nالخروج الآن يبقيها محفوظة في الجهاز حتى يدخل الموظف نفسه مرة أخرى.\nمتابعة؟')) return;
  AUTH.logout();
  location.reload();
}

function wireLogin() {
  var f = $('login-form');
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('lg-err'), btn = $('lg-btn');
    err.classList.add('hidden');
    btn.disabled = true; $('lg-btn-text').textContent = 'جارٍ التحقّق…';
    AUTH.login($('lg-user').value, $('lg-pin').value).then(function (r) {
      btn.disabled = false; $('lg-btn-text').textContent = 'دخول';
      if (!r.ok) { err.textContent = r.err; err.classList.remove('hidden'); $('lg-pin').value = ''; return; }
      $('login-screen').classList.add('hidden');
      showWho();
      startApp();
      toast('أهلاً ' + (r.name || '') + (r.offline ? ' — دخول بلا إنترنت' : ''));
    });
  });
  $('lg-user').addEventListener('input', function () { this.value = AUTH.digits(this.value); });
  $('lg-pin').addEventListener('input', function () { this.value = AUTH.digits(this.value); });
}

var started = false;
function init() {
  wireLogin();
  updateEngineBadge();
  if (!SYNC.url()) $('lg-setup').classList.remove('hidden');
  if (AUTH.session()) {
    $('login-screen').classList.add('hidden');
    showWho();
    startApp();
  } else {
    $('lg-user').focus();
  }
}

function startApp() {
  if (started) return;
  started = true;
  populateDateSelects();
  refreshVocab();
  renderMenu();
  loadRecords();
  renderTable();
  updateEngineBadge();
  updateSyncBadge();
  $('app-ver').textContent = 'الإصدار ' + APP_VERSION;

  // ما لم يصل بعد يُرسل تلقائياً: عند الإقلاع، وعند عودة الإنترنت، وكل دقيقة
  if (SYNC.url() && SYNC.pending()) setTimeout(function () { syncNow(true); }, 1500);
  window.addEventListener('online', function () { updateSyncBadge(); syncNow(true); });
  window.addEventListener('offline', updateSyncBadge);
  setInterval(function () { if (SYNC.pending() && navigator.onLine) syncNow(true); }, 60000);
  if (!SYNC.url()) {
    setTimeout(function () {
      toast('لم يُضبط رابط قاعدة البيانات — السجلات تُحفظ في الهاتف فقط', 'info');
    }, 1200);
  }
}

/* ============================================================
   القائمة (ثلاث شرطات) وعزل الأقسام
   ============================================================ */
var MENU_ITEMS = [
  { ic: 'fa-microphone-lines', t: 'الإدخال السريع', d: 'حقل واحد في الشاشة بالصوت', f: 'fastOpen()', hot: true },
  { ic: 'fa-pen-to-square', t: 'الاستمارة الكاملة', d: 'كل الحقول في صفحة واحدة', f: "showSection('sec-form')" },
  { ic: 'fa-camera', t: 'تصوير المستمسكات', d: 'قراءة البطاقة وبطاقة السكن', f: "showSection('sec-cards')" },
  { ic: 'fa-table-list', t: 'سجلات الوجبة', d: 'مراجعة وتعديل ما أُدخل', f: "showSection('sec-table')" },
  { ic: 'fa-chart-pie', t: 'الإحصاء والمعالجة', d: 'التكرار والتصحيح والإكسل النهائي', f: 'audOpen()' },
  { ic: 'fa-magnifying-glass', t: 'قسم HR', d: 'البحث في أسماء التعيينات والعقود', f: "window.open('hr/','_blank')" },
  { ic: 'fa-comments', t: 'الرد الآلي', d: 'رابط يجيب السائلين — انسخه وضعه في صفحاتك', f: 'hrLinks()' },
  { ic: 'fa-file-circle-plus', t: 'إدارة HR', d: 'إضافة قائمة جديدة وأخبار (للمشرف)', f: 'hrOpen()' },
  { ic: 'fa-box-archive', t: 'الوجبات المصدَّرة', d: 'ملفات الإكسل السابقة', f: 'openBatches()' },
  { ic: 'fa-cloud-arrow-up', t: 'حالة الحفظ', d: 'إرسال ما لم يُرسل بعد', f: 'syncNow()' },
  { ic: 'fa-gear', t: 'الإعدادات', d: 'قاعدة البيانات والقراءة', f: 'openSettings()' },
  { ic: 'fa-right-from-bracket', t: 'الخروج', d: 'إنهاء جلسة الموظف', f: 'doLogout()', danger: true }
];

function renderMenu() {
  var box = $('menu-items'); if (!box) return;
  box.innerHTML = MENU_ITEMS.map(function (m) {
    return '<button type="button" onclick="toggleMenu();' + m.f + '" ' +
      'class="w-full flex items-center gap-3 px-3 py-3 rounded-2xl text-right border ' +
      (m.hot ? 'bg-teal-50 border-teal-200' : m.danger ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200') + '">' +
      '<span class="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">' +
      '<i class="fa-solid ' + m.ic + ' ' + (m.hot ? 'text-teal-600' : m.danger ? 'text-rose-600' : 'text-navy-800') + '"></i></span>' +
      '<span class="min-w-0 flex-1"><span class="block text-sm font-extrabold ' +
      (m.danger ? 'text-rose-700' : 'text-navy-900') + '">' + esc(m.t) + '</span>' +
      '<span class="block text-[11px] text-slate-500 truncate">' + esc(m.d) + '</span></span></button>';
  }).join('');
}

function toggleMenu() {
  var d = $('menu-drawer'); if (!d) return;
  var opening = d.classList.contains('hidden');
  if (opening) renderMenu();
  d.classList.toggle('hidden');
  document.body.classList.toggle('overflow-hidden', opening);
}

/** يُظهر قسماً واحداً ويخفي أخواته، ثم ينتقل إليه */
function showSection(id) {
  ['sec-form', 'sec-cards', 'sec-table'].forEach(function (x) {
    var el = $(x); if (el) el.classList.toggle('hidden', x !== id);
  });
  var t = $(id);
  if (t) setTimeout(function () { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 40);
}
function openCardsSection() { showSection('sec-cards'); }

/** عدّاد السجلات على بطاقة البدء */
function refreshStartCount() {
  var el = $('start-count'); if (!el) return;
  var n = (window.records || []).length;
  el.textContent = n ? ('السجلات (' + n + ')') : 'السجلات';
}
