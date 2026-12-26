/* ============================================================
   الإدخال السريع — حقل واحد في الشاشة، إملاء صوتي، ثم التالي.
   يكتب في حقول الاستمارة نفسها، فلا يتكرّر التحقّق ولا الحفظ.
   ============================================================ */
var FAST_ON = false;
var fastStep = 0;
var fastBusy = false;
var fastSkipped = {};

/* الخطوات بترتيب الاستمارة: من الاسم الرباعي إلى التخصص */
function fastSteps() {
  return [
    { id: 'f-fullName', label: 'الاسم الرباعي واللقب', kind: 'text',
      hint: 'مثال: محمد كاظم عبد الحسين الشمري', mode: 'نصّ' },
    { id: 'f-motherName', label: 'اسم الأم الثلاثي', kind: 'text',
      hint: 'مثال: زينب علي حسين', mode: 'نصّ' },
    { id: 'f-nationalId', label: 'الرقم الوطني', kind: 'digits', len: 12,
      hint: '١٢ رقماً — أول أربعة منها سنة التولد', mode: 'أرقام' },
    { id: 'f-birthDay', label: 'يوم التولد', kind: 'numsel', hint: 'قل الرقم وحده — مثال: خمسة', mode: 'رقم' },
    { id: 'f-birthMonth', label: 'شهر التولد', kind: 'numsel', hint: 'قل الرقم وحده — مثال: ستة', mode: 'رقم' },
    { id: 'f-birthYear', label: 'سنة التولد', kind: 'numsel',
      hint: 'تُملأ وحدها من الرقم الوطني — راجعها واضغط التالي', mode: 'رقم' },
    { id: 'f-phone', label: 'رقم الهاتف', kind: 'digits', len: 11,
      hint: 'مثال: صفر سبعة ثمانية صفر ...', mode: 'أرقام' },
    { id: 'f-district', label: 'القضاء', kind: 'choice',
      list: function () { return allDistricts(); }, mode: 'اختيار' },
    { id: 'f-area', label: 'المنطقة', kind: 'choice',
      list: function () { return areasOf($('f-district').value); }, mode: 'اختيار' },
    { id: 'f-education', label: 'التحصيل الدراسي', kind: 'select', mode: 'اختيار' },
    { id: 'f-major', label: 'التخصص', kind: 'choice',
      list: function () { return allMajors(); }, hint: 'اتركه «لا يوجد» إن لم يكن له تخصص', mode: 'اختيار' }
  ];
}

function fastOpen() {
  FAST_ON = true; fastStep = 0; fastSkipped = {};
  $('fast-screen').classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  fastRender();
}
function fastClose() {
  FAST_ON = false;
  if (window.VOICE) VOICE.stop();
  $('fast-screen').classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

/* ---------- القيمة الحالية للخطوة ---------- */
function fastGet(s) { return $(s.id).value || ''; }
function fastSet(s, v) {
  $(s.id).value = v;
  if (s.id === 'f-nationalId') checkNid();
  if (s.id === 'f-phone') refreshCallBtns();
  if (s.id === 'f-district') onDistrictChange();
  return true;
}

/* ---------- الرسم ---------- */
function fastRender() {
  var S = fastSteps(), n = S.length;
  if (fastStep >= n) return fastReview();
  var s = S[fastStep], val = fastGet(s);

  $('fast-count').textContent = (fastStep + 1) + ' من ' + n;
  $('fast-bar').style.width = Math.round((fastStep / n) * 100) + '%';
  $('fast-label').textContent = s.label;
  $('fast-mode').textContent = s.mode;
  $('fast-hint').textContent = s.hint || '';
  $('fast-hint').classList.toggle('hidden', !s.hint);
  $('fast-prev').disabled = fastStep === 0;
  $('fast-sug').innerHTML = '';
  fastMsg('');

  var box = $('fast-input-box'), html;
  if (s.kind === 'numsel') {
    var src = $(s.id);
    html = '<select id="fast-input" class="w-full px-4 py-4 rounded-2xl border-2 border-slate-200 ' +
      'focus:border-teal-500 outline-none text-xl font-bold text-slate-800 bg-white">' +
      [].slice.call(src.options).map(function (o) {
        return '<option value="' + esc(o.value) + '"' + (o.value === val ? ' selected' : '') + '>' +
          esc(o.textContent) + '</option>';
      }).join('') + '</select>';
  } else if (s.kind === 'select') {
    var opts = [].slice.call($(s.id).options).filter(function (o) { return o.value; });
    html = '<div class="grid grid-cols-2 gap-2">' + opts.map(function (o) {
      var on = o.value === val;
      return '<button type="button" onclick="fastPick(' + esc(JSON.stringify(o.value)) + ')" ' +
        'class="py-3 px-2 rounded-2xl border-2 text-sm font-bold transition ' +
        (on ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-200 text-slate-700') +
        '">' + esc(o.value) + '</button>';
    }).join('') + '</div>';
  } else {
    html = '<input id="fast-input" type="' + (s.kind === 'digits' ? 'tel' : 'text') + '" ' +
      (s.kind === 'digits' ? 'inputmode="numeric" dir="ltr" ' : '') +
      'value="' + esc(val) + '" autocomplete="off" ' +
      'class="w-full px-4 py-4 rounded-2xl border-2 border-slate-200 focus:border-teal-500 outline-none ' +
      'text-xl font-bold text-slate-800 ' + (s.kind === 'digits' ? 'text-left tracking-widest' : '') + '">';
  }
  box.innerHTML = html;

  var inp = $('fast-input');
  if (inp) {
    if (s.kind === 'digits') inp.oninput = function () { this.value = VOICE.toEn(this.value).replace(/[^0-9]/g, ''); };
    if (s.kind === 'numsel') inp.onchange = function () { fastSet(s, this.value); };
    inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); fastNext(); } };
    if (s.kind !== 'numsel') setTimeout(function () { try { inp.focus(); } catch (e) { } }, 60);
  }
  $('fast-mic').classList.toggle('hidden', !(window.VOICE && VOICE.supported()));
  $('fast-novoice').classList.toggle('hidden', !!(window.VOICE && VOICE.supported()));
}

function fastMsg(t, kind) {
  var el = $('fast-msg');
  el.textContent = t || '';
  el.className = 'text-xs font-bold mt-2 min-h-[16px] ' +
    (kind === 'err' ? 'text-rose-600' : kind === 'ok' ? 'text-emerald-600' : 'text-slate-500');
}

function fastPick(v) {
  var s = fastSteps()[fastStep];
  fastSet(s, v);
  var inp = $('fast-input'); if (inp) inp.value = v;
  fastStep++; fastRender();
}

function fastSuggest(list) {
  $('fast-sug').innerHTML = (list || []).map(function (v) {
    return '<button type="button" onclick="fastPick(' + esc(JSON.stringify(v)) + ')" ' +
      'class="px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm font-bold">' +
      esc(v) + '</button>';
  }).join('');
}

/* ---------- الإملاء ---------- */
function fastMic() {
  if (fastBusy) { VOICE.stop(); return; }
  var s = fastSteps()[fastStep];
  var btn = $('fast-mic');
  fastBusy = true;
  btn.classList.add('animate-pulse', 'bg-rose-600');
  btn.classList.remove('bg-teal-600');
  fastMsg('أستمع… تكلّم الآن');
  $('fast-sug').innerHTML = '';

  VOICE.listen({
    lang: 'ar-IQ',
    onInterim: function (t) { if (t) fastMsg('… ' + t); }
  }).then(function (text) {
    fastBusy = false;
    btn.classList.remove('animate-pulse', 'bg-rose-600');
    btn.classList.add('bg-teal-600');
    if (!text) { fastMsg('لم أسمع شيئاً — أعد المحاولة', 'err'); return; }
    fastApplyVoice(s, text);
  }).catch(function (e) {
    fastBusy = false;
    btn.classList.remove('animate-pulse', 'bg-rose-600');
    btn.classList.add('bg-teal-600');
    fastMsg(e.message || 'تعذّر الإملاء', 'err');
  });
}

function fastApplyVoice(s, text) {
  var inp = $('fast-input');
  if (s.kind === 'numsel') {
    var nd = VOICE.arabicToDigits(text);
    if (!nd) { fastMsg('لم أفهم رقماً من: ' + text, 'err'); return; }
    var want = [nd, nd.length < 2 ? '0' + nd : nd, String(parseInt(nd, 10))];
    var opt = [].slice.call($(s.id).options).filter(function (o) {
      return o.value && want.indexOf(o.value) >= 0;
    })[0];
    if (!opt) { fastMsg('«' + nd + '» ليس من الخيارات', 'err'); return; }
    fastSet(s, opt.value); if (inp) inp.value = opt.value;
    fastMsg(opt.value, 'ok'); setTimeout(fastNext, 300); return;
  }
  if (s.kind === 'digits') {
    var d = VOICE.arabicToDigits(text);
    if (!d) { fastMsg('لم أفهم رقماً من: ' + text, 'err'); return; }
    if (inp) inp.value = d;
    fastMsg(d.length === s.len ? 'تمّ' : ('سمعت ' + d.length + ' رقماً والمطلوب ' + s.len),
      d.length === s.len ? 'ok' : 'err');
    if (d.length === s.len) setTimeout(fastNext, 350);
    return;
  }
  if (s.kind === 'select' || s.kind === 'choice') {
    var list = s.kind === 'select'
      ? [].slice.call($(s.id).options).map(function (o) { return o.value; }).filter(Boolean)
      : s.list();
    var m = VOICE.matchChoice(text, list);
    if (m.best) {
      fastSet(s, m.best);
      if (inp) inp.value = m.best;      // وإلا مسحه «التالي» من الصندوق الظاهر
      fastMsg(m.best, 'ok');
      setTimeout(fastNext, 350); return;
    }
    if (m.top.length) { fastMsg('سمعت «' + text + '» — أقربها:', 'err'); fastSuggest(m.top); }
    else fastMsg('لم أجد «' + text + '» في القائمة — اكتبها واقبلها', 'err');
    if (inp) inp.value = VOICE.cleanSpoken(text);
    return;
  }
  if (inp) inp.value = VOICE.cleanSpoken(text);
  fastMsg('راجع ما كُتب ثم التالي', 'ok');
}

/* ---------- التنقّل ---------- */
function fastNext() {
  var S = fastSteps(), s = S[fastStep];
  if (!s) return fastReview();
  var inp = $('fast-input');
  if (inp && s.kind !== 'select') fastSet(s, inp.value.trim());
  var cur = fastGet(s);
  if (!cur) { fastMsg('هذا الحقل مطلوب — أملِه أو اكتبه، أو اضغط «تخطٍّ»', 'err'); return; }
  if (s.kind === 'digits' && s.len && cur.length !== s.len) {
    fastMsg('المطلوب ' + s.len + ' رقماً، وعندك ' + cur.length, 'err'); return;
  }
  delete fastSkipped[s.id];
  fastStep++; fastRender();
}
function fastPrev() { if (fastStep > 0) { fastStep--; fastRender(); } }
function fastSkip() {
  var s = fastSteps()[fastStep];
  fastSkipped[s.id] = true;
  fastStep++; fastRender();
}
function fastGoto(i) { fastStep = i; fastRender(); }

/* ---------- المراجعة والحفظ ---------- */
function fastReview() {
  $('fast-bar').style.width = '100%';
  $('fast-count').textContent = 'المراجعة';
  $('fast-label').textContent = 'راجع قبل الحفظ';
  $('fast-mode').textContent = '';
  $('fast-hint').classList.add('hidden');
  $('fast-sug').innerHTML = '';
  $('fast-mic').classList.add('hidden');
  $('fast-novoice').classList.add('hidden');
  $('fast-prev').disabled = false;
  fastMsg('');

  var S = fastSteps(), rows = S.map(function (s, i) {
    var v = fastGet(s), miss = !v;
    return '<button type="button" onclick="fastGoto(' + i + ')" ' +
      'class="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-right ' +
      (miss ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200') + '">' +
      '<span class="text-[11px] font-bold ' + (miss ? 'text-rose-600' : 'text-slate-500') + '">' + esc(s.label) + '</span>' +
      '<span class="text-sm font-bold ' + (miss ? 'text-rose-600' : 'text-slate-800') + ' truncate">' +
      esc(v || 'ناقص') + '</span></button>';
  }).join('');

  var nCards = Object.keys(pendingCards || {}).length;
  $('fast-input-box').innerHTML =
    '<div class="space-y-1.5">' + rows + '</div>' +
    '<div class="mt-3 px-3 py-2.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-2">' +
    '<span class="text-[11px] font-bold text-sky-800">المستمسكات ' +
    (nCards ? '(' + nCards + ' مرفقة)' : '(اختيارية — يمكن لاحقاً)') + '</span>' +
    '<button type="button" onclick="fastPhotos()" class="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">' +
    (nCards ? 'تعديل' : 'إضافة صور') + '</button></div>' +
    '<button type="button" onclick="fastSave()" class="mt-3 w-full py-4 rounded-2xl bg-teal-600 text-white font-extrabold text-base">' +
    '<i class="fa-solid fa-check ml-1"></i> حفظ وبدء استمارة جديدة</button>' +
    '<button type="button" onclick="fastSave(true)" class="mt-2 w-full py-3 rounded-2xl bg-slate-100 border border-slate-300 text-slate-700 font-bold text-sm">' +
    'حفظ وإنهاء السريع</button>';
}

function fastPhotos() { fastClose(); openCardsSection(); }

function fastSave(andClose) {
  var rec = readFormData(true);
  if (!rec) {
    var S = fastSteps();
    for (var i = 0; i < S.length; i++) if (!fastGet(S[i])) { fastGoto(i); fastMsg('أكمل هذا الحقل', 'err'); return; }
    fastMsg('تعذّر الحفظ — راجع الاستمارة الكاملة', 'err'); return;
  }
  $('employee-form').requestSubmit();
  if (andClose) { fastClose(); return; }
  setTimeout(function () { fastStep = 0; fastSkipped = {}; fastRender(); }, 120);
}
