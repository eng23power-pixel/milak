/* ============================================================
   قراءة حقول المستمسكات العراقية من نصّ ناتج عن الماسح
   دوال خالصة قابلة للفحص: تأخذ نصاً وتُرجع حقولاً.
   ============================================================ */
(function (root) {
  'use strict';

  /* ---------- أدوات نصّية ---------- */

  // تحويل الأرقام العربية والفارسية إلى أرقام إنجليزية
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  function toEnDigits(s) {
    return String(s == null ? '' : s).replace(/[٠-٩۰-۹]/g, function (d) {
      var i = AR_DIGITS.indexOf(d);
      if (i < 0) i = FA_DIGITS.indexOf(d);
      return i < 0 ? d : String(i);
    });
  }

  // توحيد الحروف العربية: الهمزات والألف المقصورة والتاء المربوطة والتشكيل والتطويل
  function normAr(s) {
    return toEnDigits(s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')   // تشكيل وتطويل
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // تنظيف اسم: يحذف ما ليس حرفاً عربياً أو مسافة، ويزيل الكلمات الدخيلة القصيرة
  function cleanName(s) {
    var t = String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // كلمات تسميات قد تلتصق بالقيمة
    var drop = /^(الاسم|الأسم|اسم|الاب|الأب|الجد|اللقب|الام|الأم|الكنيه|الكنية|name|الجنس|ذكر|انثى|أنثى)$/;
    var parts = t.split(' ').filter(function (w) {
      return w.length > 1 && !drop.test(normAr(w));
    });
    return parts.join(' ').trim();
  }

  function isYear(y) { var n = +y; return n >= 1900 && n <= new Date().getFullYear(); }

  /* ---------- 1) الرقم الوطني (12 رقماً) ---------- */
  /* أول أربعة أرقام من اليسار تمثل سنة الميلاد — نستعملها للتحقق */
  function findNationalId(text) {
    var t = toEnDigits(text);
    var cands = [];
    var re = /\d[\d\s\-]{10,20}\d/g, m;
    while ((m = re.exec(t))) {
      var digits = m[0].replace(/\D/g, '');
      // قد يلتقط الماسح رقمين متجاورين؛ نجرّب كل نافذة من 12 رقماً
      for (var i = 0; i + 12 <= digits.length; i++) {
        var w = digits.substr(i, 12);
        cands.push({ v: w, year: +w.slice(0, 4), exact: digits.length === 12 });
      }
    }
    var good = cands.filter(function (c) { return isYear(c.year); });
    good.sort(function (a, b) { return (b.exact ? 1 : 0) - (a.exact ? 1 : 0); });
    if (good.length) return { id: good[0].v, birthYear: String(good[0].year), confident: true };
    var any = cands.filter(function (c) { return c.exact; });
    if (any.length) return { id: any[0].v, birthYear: '', confident: false };
    return null;
  }

  /* ---------- 2) الشريط المقروء آلياً MRZ (نوع TD1: ثلاثة أسطر × 30) ---------- */
  function mrzCharVal(c) {
    if (c === '<') return 0;
    if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
    if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55;
    return 0;
  }
  function mrzCheck(s) {
    var w = [7, 3, 1], sum = 0;
    for (var i = 0; i < s.length; i++) sum += mrzCharVal(s[i]) * w[i % 3];
    return sum % 10;
  }
  // تصحيح الخلط الشائع بين الحروف والأرقام في المناطق الرقمية
  function toDigitsStrict(s) {
    return s.replace(/O/g, '0').replace(/Q/g, '0').replace(/D/g, '0')
      .replace(/I/g, '1').replace(/L/g, '1')
      .replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8').replace(/G/g, '6');
  }
  function yy2year(yy, future) {
    var n = +yy, cur = new Date().getFullYear() % 100;
    if (future) return 2000 + n;              // تاريخ نفاذ: دائماً في هذا القرن
    return n > cur ? 1900 + n : 2000 + n;     // تاريخ ولادة
  }

  function parseMrz(text) {
    var up = String(text == null ? '' : text).toUpperCase().replace(/[«»|]/g, '<');
    var raw = up.split(/[\r\n]+/).map(function (l) {
      return l.replace(/\s+/g, '').replace(/[^A-Z0-9<]/g, '');
    }).filter(function (l) { return l.length >= 24; });

    // نبحث عن ثلاثة أسطر متتالية طولها قريب من 30 وفيها «<»
    var idx = -1;
    for (var i = 0; i + 2 < raw.length; i++) {
      var a = raw[i], b = raw[i + 1], c = raw[i + 2];
      if (a.indexOf('<') >= 0 && c.indexOf('<') >= 0 &&
          a.length >= 26 && a.length <= 34 && b.length >= 26 && b.length <= 34 && c.length >= 26) {
        idx = i; break;
      }
    }
    if (idx < 0) return null;

    var pad = function (s) { return (s + '<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<').slice(0, 30); };
    var l1 = pad(raw[idx]), l2 = pad(raw[idx + 1]), l3 = pad(raw[idx + 2]);

    var out = { mrz: [l1, l2, l3].join('\n'), checks: {} };

    out.documentCode = l1.slice(0, 2).replace(/</g, '');
    out.issuer = l1.slice(2, 5).replace(/</g, '');
    out.documentNumber = l1.slice(5, 14).replace(/</g, '');
    var dnCheck = toDigitsStrict(l1.slice(14, 15));
    out.checks.documentNumber = String(mrzCheck(l1.slice(5, 14))) === dnCheck;

    // البيانات الاختيارية في السطر الأول: الرقم الوطني العراقي (12 رقماً) يوضع هنا عادةً
    var opt1 = l1.slice(15, 30).replace(/</g, '');
    var nid = (toEnDigits(opt1).match(/\d{12}/) || [])[0] || '';
    if (nid && isYear(+nid.slice(0, 4))) out.nationalId = nid;
    else if (nid) out.nationalIdMaybe = nid;
    out.optional1 = opt1;

    var dob = toDigitsStrict(l2.slice(0, 6));
    out.checks.birth = String(mrzCheck(dob)) === toDigitsStrict(l2.slice(6, 7));
    if (/^\d{6}$/.test(dob)) {
      var by = yy2year(dob.slice(0, 2), false), bm = dob.slice(2, 4), bd = dob.slice(4, 6);
      if (+bm >= 1 && +bm <= 12 && +bd >= 1 && +bd <= 31) {
        out.birthYear = String(by); out.birthMonth = bm; out.birthDay = bd;
        out.birthDate = bd + '/' + bm + '/' + by;
      }
    }
    out.sex = l2.slice(7, 8) === 'F' ? 'أنثى' : (l2.slice(7, 8) === 'M' ? 'ذكر' : '');

    var exp = toDigitsStrict(l2.slice(8, 14));
    out.checks.expiry = String(mrzCheck(exp)) === toDigitsStrict(l2.slice(14, 15));
    if (/^\d{6}$/.test(exp)) out.expiry = exp.slice(4, 6) + '/' + exp.slice(2, 4) + '/' + yy2year(exp.slice(0, 2), true);
    out.nationality = l2.slice(15, 18).replace(/</g, '');

    var composite = l1.slice(5, 30) + l2.slice(0, 7) + l2.slice(8, 15) + l2.slice(18, 29);
    out.checks.composite = String(mrzCheck(composite)) === toDigitsStrict(l2.slice(29, 30));

    var nm = l3.split('<<');
    out.surnameLatin = (nm[0] || '').replace(/</g, ' ').trim();
    out.givenNamesLatin = (nm[1] || '').replace(/</g, ' ').trim();
    out.nameLatin = (out.surnameLatin + ' ' + out.givenNamesLatin).replace(/\s+/g, ' ').trim();

    out.valid = !!(out.checks.birth && (out.checks.documentNumber || out.checks.composite));
    return out;
  }

  /* ---------- 3) التواريخ المكتوبة ---------- */
  function findDates(text) {
    var t = toEnDigits(text), out = [], m;
    var re = /(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{4})/g;
    while ((m = re.exec(t))) {
      var d = +m[1], mo = +m[2], y = +m[3];
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && isYear(y)) {
        out.push({ day: String(d).padStart(2, '0'), month: String(mo).padStart(2, '0'), year: String(y) });
      }
    }
    var re2 = /(\d{4})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})/g;
    while ((m = re2.exec(t))) {
      var y2 = +m[1], mo2 = +m[2], d2 = +m[3];
      if (d2 >= 1 && d2 <= 31 && mo2 >= 1 && mo2 <= 12 && isYear(y2)) {
        out.push({ day: String(d2).padStart(2, '0'), month: String(mo2).padStart(2, '0'), year: String(y2) });
      }
    }
    return out;
  }

  /* ---------- 4) استخراج قيمة بعد تسمية عربية ---------- */
  // قائمة مرادفات لكل حقل، بصيغتها الموحّدة
  var LABELS = {
    name:      ['الاسم', 'الاسم الاول'],
    father:    ['اسم الاب', 'الاب'],
    grand:     ['اسم الجد', 'الجد'],
    surname:   ['اللقب', 'الكنيه'],
    mother:    ['اسم الام', 'الام', 'اسم الام الثلاثي'],
    birthPlace:['محل الولاده', 'مكان الولاده', 'محل الميلاد'],
    birthDate: ['تاريخ الولاده', 'تاريخ الميلاد', 'التولد'],
    gov:       ['المحافظه'],
    district:  ['القضاء'],
    sub:       ['الناحيه'],
    mahalla:   ['المحله', 'محله'],
    zuqaq:     ['الزقاق', 'زقاق'],
    dar:       ['الدار', 'رقم الدار', 'دار'],
    quarter:   ['الحي', 'المنطقه', 'القريه'],
    serial:    ['التسلسل']
  };

  /* يبني تعبيراً نمطياً متسامحاً مع صور الحرف: الهمزات، الألف المقصورة،
     التاء المربوطة، والتشكيل والتطويل بين الحروف — ويُطبَّق على النص الأصلي
     كي تبقى القيمة المُستخرَجة بحروفها كما كُتبت. */
  var CLASS = {
    'ا': '[اأإآٱ]', 'أ': '[اأإآٱ]', 'إ': '[اأإآٱ]', 'آ': '[اأإآٱ]',
    'ي': '[يى]', 'ى': '[يى]', 'ئ': '[ئي]',
    'ه': '[هة]', 'ة': '[هة]',
    'و': '[وؤ]', 'ؤ': '[وؤ]'
  };
  var SKIP = '[\\u064B-\\u0652\\u0670\\u0640]*';
  var reCache = {};
  function arRe(label) {
    if (reCache[label]) return reCache[label];
    var src = '';
    for (var i = 0; i < label.length; i++) {
      var c = label[i];
      if (c === ' ') { src += '\\s+'; continue; }
      src += (CLASS[c] || c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) + SKIP;
    }
    var re = new RegExp(src, 'g');
    reCache[label] = re;
    return re;
  }

  function startsWithLabel(line) {
    for (var f in LABELS) {
      for (var i = 0; i < LABELS[f].length; i++) {
        var re = arRe(LABELS[f][i]); re.lastIndex = 0;
        var m = re.exec(line);
        if (m && m.index <= 1) return true;
      }
    }
    return false;
  }

  /* ---- مطابقة تتحمّل خطأ الماسح ----
     الماسح يقرأ «المحلة» حلةً و«اسم الجد» للداً، فالمطابقة الحرفية تضيّع الحقل.
     نفصل التسمية عن القيمة ثم نختار أقرب تسمية معروفة بمسافة تحرير. */
  function lev(a, b) {
    var m = a.length, n = b.length, i, j;
    if (!m) return n;
    if (!n) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1);
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }

  // يفصل سطراً إلى تسمية وقيمة: بالنقطتين أو بفراغ عريض (أعمدة البطاقات)
  function splitPair(line) {
    var s = String(line == null ? '' : line).trim();
    if (!s) return null;
    var m = /^(.{2,22}?)\s*[:：;؛]\s*(.*)$/.exec(s);
    if (m) return { label: m[1], value: m[2] };
    m = /^(.+?)\s{2,}[:：.,،·*]?\s*(\S.*)$/.exec(s);
    if (m) return { label: m[1], value: m[2] };
    return null;
  }

  // أقرب حقل معروف لنصّ تسمية مقروء
  function bestLabel(cand) {
    var n = normAr(cand).replace(/[^\u0621-\u064A ]/g, '').replace(/\s+/g, ' ').trim();
    if (n.length < 3) return null;
    var best = null;
    for (var f in LABELS) {
      for (var i = 0; i < LABELS[f].length; i++) {
        var L = normAr(LABELS[f][i]);
        var d = lev(n, L);
        var thr = Math.max(1, Math.round(L.length / 3));
        if (d > thr) continue;
        if (!best || d < best.d || (d === best.d && L.length > best.len)) best = { field: f, d: d, len: L.length };
      }
    }
    return best;
  }

  /* يبني خريطة حقل → قيمة من كل الأسطر دفعةً واحدة */
  function labelMap(lines) {
    var out = {};
    for (var i = 0; i < lines.length; i++) {
      var p = splitPair(lines[i]);
      if (!p) continue;
      var b = bestLabel(p.label);
      if (!b) continue;
      var v = String(p.value || '').replace(/^[\s:：\-\/\u060C.،=*·]+/, '').trim();
      if (!v && i + 1 < lines.length) {
        var nx = String(lines[i + 1]).trim();
        if (nx && !splitPair(nx)) v = nx;
      }
      if (!v) continue;
      if (!out[b.field] || b.d < out[b.field].d) out[b.field] = { value: v, d: b.d, line: i };
    }
    return out;
  }

  function labelValue(lines, keys, opts) {
    opts = opts || {};
    var min = opts.min === undefined ? 2 : opts.min;
    for (var k = 0; k < keys.length; k++) {
      for (var i = 0; i < lines.length; i++) {
        var ln = String(lines[i]);
        var re = arRe(keys[k]); re.lastIndex = 0;
        var m = re.exec(ln);
        if (!m) continue;
        // ما بعد التسمية في السطر نفسه، بنصّه الأصلي
        var after = ln.slice(m.index + m[0].length).replace(/^[\s:：\-\/\u060C.،=]+/, '').trim();
        if (after && after.length >= min) return { value: after, line: i, exact: true };
        // وإلا القيمة في السطر التالي، ما لم يكن سطر تسمية أخرى
        if (i + 1 < lines.length) {
          var nx = String(lines[i + 1]).replace(/^[\s:：\-\/\u060C.،=]+/, '').trim();
          if (nx && nx.length >= min && !startsWithLabel(nx)) return { value: nx, line: i + 1, exact: false };
        }
      }
    }
    return null;
  }

  /* ---------- 5) وجه البطاقة الوطنية ---------- */
  function parseNationalFront(arabicText, latinText) {
    var out = {}, lines = String(arabicText || '').split(/[\r\n]+/).filter(Boolean);

    var nid = findNationalId((latinText || '') + '\n' + (arabicText || ''));
    if (nid) { out.nationalId = nid.id; if (nid.birthYear) out.birthYear = nid.birthYear; }

    var M = labelMap(lines);
    var g = function (f, keys) {
      if (M[f]) return cleanName(M[f].value);
      var r = labelValue(lines, keys);
      return r ? cleanName(r.value) : '';
    };
    var first = g('name', LABELS.name), father = g('father', LABELS.father),
        grand = g('grand', LABELS.grand), sur = g('surname', LABELS.surname);
    var parts = [first, father, grand, sur].filter(Boolean);
    var full = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (full && full.split(' ').length >= 2) {
      out.fullName = full;
      if (!grand || !sur) out.nameIncomplete = true;   // ضاع الجد أو اللقب في القراءة
    }

    var mother = g('mother', LABELS.mother);
    if (mother) out.motherName = mother;

    // لو لم تُقرأ التسميات: أطول سطرين عربيين فيهما ثلاث كلمات فأكثر
    if (!out.fullName) {
      var cands = lines.map(cleanName).filter(function (s) { return s.split(' ').length >= 3; });
      if (cands.length) out.fullNameGuess = cands.sort(function (a, b) { return b.length - a.length; })[0];
    }
    return out;
  }

  /* ---------- 6) ظهر البطاقة الوطنية ---------- */
  function parseNationalBack(arabicText, latinText) {
    var out = {}, lines = String(arabicText || '').split(/[\r\n]+/).filter(Boolean);

    var mrz = parseMrz(latinText || arabicText || '');
    if (mrz) {
      out.mrz = mrz;
      if (mrz.birthDay) { out.birthDay = mrz.birthDay; out.birthMonth = mrz.birthMonth; out.birthYear = mrz.birthYear; }
      if (mrz.nationalId) out.nationalId = mrz.nationalId;
      if (mrz.nameLatin) out.nameLatin = mrz.nameLatin;
      if (mrz.sex) out.sex = mrz.sex;
    }

    var M = labelMap(lines);
    var gv = function (f, keys, o) {
      if (M[f]) return M[f].value;
      var r = labelValue(lines, keys, o);
      return r ? r.value : '';
    };

    // محل الولادة: الناحية - القضاء - المحافظة
    var bp = gv('birthPlace', LABELS.birthPlace);
    if (bp) {
      out.birthPlace = bp;
      var ps = bp.split(/[\-\u2013\u2014\/،,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (ps.length >= 2) out.district = cleanName(ps[1]) || ps[1];
      else if (ps.length === 1) out.district = cleanName(ps[0]) || ps[0];
    }
    var d = cleanName(gv('district', LABELS.district));
    if (d) out.district = d;

    // تاريخ الولادة المكتوب — يُستعمل إن لم يعطه الشريط الآلي
    if (!out.birthDay) {
      var bd = gv('birthDate', LABELS.birthDate);
      var ds = findDates(bd || arabicText || '');
      if (ds.length) { out.birthDay = ds[0].day; out.birthMonth = ds[0].month; out.birthYear = ds[0].year; }
    }

    var mn = cleanName(gv('mother', LABELS.mother));
    if (mn) out.motherName = mn;
    return out;
  }

  /* ---------- 7) بطاقة السكن ---------- */
  function parseResidence(arabicText, latinText) {
    var out = {}, lines = String(arabicText || '').split(/[\r\n]+/).filter(Boolean);
    var M = labelMap(lines);
    var num = { min: 1 };   // أرقام المحلة والزقاق والدار قد تكون رقماً واحداً
    var gv = function (f, keys, o) {
      if (M[f]) return String(M[f].value).trim();
      var r = labelValue(lines, keys, o);
      return r ? r.value.trim() : '';
    };

    var gov = cleanName(gv('gov', LABELS.gov));
    var dist = cleanName(gv('district', LABELS.district));
    var sub = cleanName(gv('sub', LABELS.sub));
    var quarter = cleanName(gv('quarter', LABELS.quarter));
    var mah = gv('mahalla', LABELS.mahalla, num), zuq = gv('zuqaq', LABELS.zuqaq, num), dar = gv('dar', LABELS.dar, num);

    var numOf = function (s) { var m = toEnDigits(s).match(/\d{1,5}/); return m ? m[0] : ''; };
    mah = numOf(mah); zuq = numOf(zuq); dar = numOf(dar);

    if (dist) out.district = dist;
    else if (sub) out.district = sub;
    if (gov) out.governorate = gov;

    var bits = [];
    if (quarter) bits.push(quarter);
    if (sub && sub !== out.district) bits.push('ناحية ' + sub);
    if (mah) bits.push('محلة ' + mah);
    if (zuq) bits.push('زقاق ' + zuq);
    if (dar) bits.push('دار ' + dar);
    if (bits.length) out.area = bits.join(' / ');

    var ser = gv('serial', LABELS.serial, num);
    if (ser) { var s2 = numOf(ser); if (s2) out.residenceSerial = s2; }
    return out;
  }

  /* ---------- 8) دمج نتائج المستمسكات ---------- */
  function mergeDocs(parts) {
    var out = {};
    var order = ['national_front', 'national_back', 'residence'];
    // الأولوية: الرقم الوطني والتولد من الظهر (الشريط الآلي) ثم الوجه
    var prio = {
      fullName: ['national_front'],
      motherName: ['national_front', 'national_back'],
      nationalId: ['national_back', 'national_front'],
      birthDay: ['national_back', 'national_front'],
      birthMonth: ['national_back', 'national_front'],
      birthYear: ['national_back', 'national_front'],
      district: ['residence', 'national_back'],
      area: ['residence'],
      governorate: ['residence'],
      sex: ['national_back']
    };
    Object.keys(prio).forEach(function (f) {
      for (var i = 0; i < prio[f].length; i++) {
        var p = parts[prio[f][i]];
        if (p && p[f]) { out[f] = p[f]; out['_src_' + f] = prio[f][i]; return; }
      }
      for (var j = 0; j < order.length; j++) {
        var q = parts[order[j]];
        if (q && q[f]) { out[f] = q[f]; out['_src_' + f] = order[j]; return; }
      }
    });
    if (!out.fullName) {
      var f0 = parts.national_front;
      if (f0 && f0.fullNameGuess) { out.fullName = f0.fullNameGuess; out._src_fullName = 'national_front'; out._guess = true; }
    }
    // سنة الميلاد من الرقم الوطني تتحقق مع الشريط الآلي
    if (out.nationalId && out.birthYear && out.nationalId.slice(0, 4) !== out.birthYear) {
      out._warnYear = 'سنة التولد لا تطابق أول أربعة أرقام من الرقم الوطني (' + out.nationalId.slice(0, 4) + ')';
    }
    return out;
  }

  root.IqParse = {
    lev: lev,
    splitPair: splitPair,
    bestLabel: bestLabel,
    labelMap: labelMap,
    toEnDigits: toEnDigits,
    normAr: normAr,
    cleanName: cleanName,
    findNationalId: findNationalId,
    parseMrz: parseMrz,
    mrzCheck: mrzCheck,
    findDates: findDates,
    labelValue: labelValue,
    parseNationalFront: parseNationalFront,
    parseNationalBack: parseNationalBack,
    parseResidence: parseResidence,
    mergeDocs: mergeDocs
  };
})(typeof window !== 'undefined' ? window : globalThis);

if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).IqParse;
