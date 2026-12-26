/* ============================================================
   الإملاء الصوتي العربي — يعمل بمحرّك المتصفح نفسه، بلا مفتاح.
   ثلاثة أوضاع: نصّ حرّ، أرقام فقط، واختيار من قائمة.
   ============================================================ */
(function (root) {
  'use strict';

  /* ---------- تطبيع للمقارنة فقط ---------- */
  function vn(s) {
    return String(s == null ? '' : s).trim()
      .replace(/[\u064B-\u0652\u0670]/g, '')          // التشكيل
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ء/g, '')
      .replace(/ـ/g, '').replace(/[^\u0621-\u064A0-9 ]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  /* ---------- الأرقام ---------- */
  var AR_IND = '٠١٢٣٤٥٦٧٨٩', FA_IND = '۰۱۲۳۴۵۶۷۸۹';
  function toEn(s) {
    return String(s == null ? '' : s).replace(/[٠-٩۰-۹]/g, function (d) {
      var i = AR_IND.indexOf(d); if (i < 0) i = FA_IND.indexOf(d);
      return String(i);
    });
  }

  var UNITS = {
    'صفر': 0, 'سفر': 0, 'زيرو': 0,
    'واحد': 1, 'واحده': 1, 'احد': 1, 'وحده': 1,
    'اثنان': 2, 'اثنين': 2, 'اثنتان': 2, 'اثنتين': 2, 'تنين': 2, 'ثنين': 2,
    'ثلاثه': 3, 'ثلاث': 3, 'تلاته': 3, 'تلات': 3,
    'اربعه': 4, 'اربع': 4,
    'خمسه': 5, 'خمس': 5,
    'سته': 6, 'ست': 6,
    'سبعه': 7, 'سبع': 7,
    'ثمانيه': 8, 'ثمان': 8, 'ثمانيا': 8, 'تمانيه': 8, 'تمان': 8,
    'تسعه': 9, 'تسع': 9
  };
  var TEENS = {
    'عشره': 10, 'عشر': 10,
    'احدعشر': 11, 'اثناعشر': 12, 'اثنيعشر': 12, 'ثلاثهعشر': 13, 'اربعهعشر': 14,
    'خمسهعشر': 15, 'ستهعشر': 16, 'سبعهعشر': 17, 'ثمانيهعشر': 18, 'تسعهعشر': 19
  };
  var TENS = {
    'عشرون': 20, 'عشرين': 20, 'ثلاثون': 30, 'ثلاثين': 30, 'اربعون': 40, 'اربعين': 40,
    'خمسون': 50, 'خمسين': 50, 'ستون': 60, 'ستين': 60, 'سبعون': 70, 'سبعين': 70,
    'ثمانون': 80, 'ثمانين': 80, 'تسعون': 90, 'تسعين': 90
  };
  var HUND = {
    'مئه': 100, 'مائه': 100, 'ميه': 100, 'مياه': 100,
    'مئتان': 200, 'مئتين': 200, 'مائتان': 200, 'مائتين': 200, 'ميتين': 200,
    'ثلاثمئه': 300, 'ثلاثمائه': 300, 'ثلاثميه': 300,
    'اربعمئه': 400, 'اربعمائه': 400, 'اربعميه': 400,
    'خمسمئه': 500, 'خمسمائه': 500, 'خمسميه': 500,
    'ستمئه': 600, 'ستمائه': 600, 'ستميه': 600,
    'سبعمئه': 700, 'سبعمائه': 700, 'سبعميه': 700,
    'ثمانمئه': 800, 'ثمانمائه': 800, 'ثمانميه': 800, 'ثمانيمئه': 800,
    'تسعمئه': 900, 'تسعمائه': 900, 'تسعميه': 900
  };
  var THOU = { 'الف': 1000, 'الفان': 2000, 'الفين': 2000, 'اله': 1000 };

  // تُطبَّع المفاتيح بنفس قاعدة النصّ، وإلا لم يطابقها شيء («مائة» ← «مايه»)
  (function normKeys() {
    [UNITS, TEENS, TENS, HUND, THOU].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        var n = vn(k).replace(/\s+/g, '');
        if (n !== k && !m.hasOwnProperty(n)) m[n] = m[k];
      });
    });
  })();

  /** «صفر سبعة سبعة تسعة» ← «0779» · «ألف وتسعمئة وتسعين» ← «1990» */
  function arabicToDigits(text) {
    var s = vn(toEn(text));
    if (!s) return '';
    // أرقام منطوقة أصلاً كأرقام: خذها كما هي
    var plain = s.replace(/[^0-9]/g, '');
    var words = s.replace(/[0-9]/g, ' ').trim();
    if (plain && !words) return plain;

    var toks = s.split(' ').filter(Boolean), out = '', cur = 0, has = false, i, t, d;

    function flush() { if (has) { out += String(cur); cur = 0; has = false; } }

    for (i = 0; i < toks.length; i++) {
      t = toks[i];
      if (t === 'و' || t === '') continue;
      if (/^\d+$/.test(t)) { flush(); out += t; continue; }
      // «و» ملتصقة بأول الكلمة
      var joined = false;
      if (t.length > 1 && t.charAt(0) === 'و' && !UNITS.hasOwnProperty(t) && !TENS.hasOwnProperty(t)
        && !HUND.hasOwnProperty(t) && !THOU.hasOwnProperty(t) && !TEENS.hasOwnProperty(t)) {
        var rest = t.slice(1);
        if (UNITS.hasOwnProperty(rest) || TENS.hasOwnProperty(rest) || HUND.hasOwnProperty(rest)
          || THOU.hasOwnProperty(rest) || TEENS.hasOwnProperty(rest)) { t = rest; joined = true; }
      }
      // «خمسة عشر» المكتوبة كلمتين
      if ((UNITS.hasOwnProperty(t) || t === 'احد') && i + 1 < toks.length
        && (toks[i + 1] === 'عشر' || toks[i + 1] === 'عشره')) {
        var key = t + 'عشر';
        if (TEENS.hasOwnProperty(key)) { flush(); out += String(TEENS[key]); i++; continue; }
      }
      if (THOU.hasOwnProperty(t)) { cur = (has && cur ? cur : 1) * THOU[t]; has = true; continue; }
      if (HUND.hasOwnProperty(t)) {
        if (has && cur >= 1000) { cur += HUND[t]; } else { flush(); cur = HUND[t]; has = true; }
        continue;
      }
      if (TENS.hasOwnProperty(t)) {
        // «خمسة وعشرين» و«ألف وتسعمئة وخمسة وتسعين»: الوحدة تسبق العشرة بالواو
        if (has && joined && cur > 0 && cur % 100 < 10) cur += TENS[t];
        else if (has && (cur % 1000 === 0 || cur % 100 === 0)) cur += TENS[t];
        else { flush(); cur = TENS[t]; }
        has = true; continue;
      }
      if (TEENS.hasOwnProperty(t)) {
        if (has && (cur % 100 === 0)) { cur += TEENS[t]; } else { flush(); cur = TEENS[t]; }
        has = true; continue;
      }
      if (UNITS.hasOwnProperty(t)) {
        d = UNITS[t];
        // «مئة وتسعة»: وحدة موصولة بالواو بعد مئات أو آلاف
        if (has && joined && cur > 0 && d > 0 && cur % 100 === 0) { cur += d; continue; }
        flush();
        if (d === 0) out += '0';          // الصفر يُكتب فوراً فلا يُجمع
        else { cur = d; has = true; }     // لا نُفرغ الآن: قد تتبعه «وعشرين»
        continue;
      }
      flush();   // كلمة ليست عدداً: تُتجاهل ويُقفل ما قبلها
    }
    flush();
    return out;
  }

  /* ---------- مطابقة الاختيار بأقرب عنصر ---------- */
  function lev(a, b) {
    var m = a.length, n = b.length, i, j, prev = [], cur = [];
    if (!m) return n; if (!n) return m;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur.slice();
    }
    return prev[n];
  }

  /** يرتّب القائمة بحسب قربها مما قيل؛ يعيد {best, score, top} */
  function matchChoice(said, list) {
    var q = vn(said).replace(/^(?:منطقه|حي|قضاء|ناحيه|محله)\s+/, '');
    if (!q || !list || !list.length) return { best: null, score: 0, top: [] };
    var scored = list.map(function (x) {
      var n = vn(x), s;
      if (n === q) s = 1;
      else if (n.indexOf(q) === 0 || q.indexOf(n) === 0) s = 0.92;
      else if (n.indexOf(q) >= 0 || q.indexOf(n) >= 0) s = 0.84;
      else s = 1 - (lev(q, n) / Math.max(q.length, n.length));
      return { v: x, s: s };
    }).sort(function (a, b) { return b.s - a.s; });
    return {
      best: scored[0].s >= 0.58 ? scored[0].v : null,
      score: scored[0].s,
      top: scored.slice(0, 4).filter(function (x) { return x.s >= 0.3; }).map(function (x) { return x.v; })
    };
  }

  /* ---------- تنظيف الأسماء المملاة ---------- */
  function cleanSpoken(text) {
    return String(text == null ? '' : text)
      .replace(/[\u064B-\u0652]/g, '')
      .replace(/[.,،؛;:!?؟]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  /* ---------- محرّك التعرّف ---------- */
  var SR = root.SpeechRecognition || root.webkitSpeechRecognition || null;
  var active = null;

  function supported() { return !!SR; }

  /**
   * يستمع مرة واحدة ويعيد ما سُمع.
   * opts: { lang, onInterim(text), onStart(), timeoutMs }
   */
  function listen(opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      if (!SR) { reject(new Error('المتصفح لا يدعم الإملاء الصوتي')); return; }
      stop();
      var r = new SR(), done = false, finalTxt = '', timer = null;
      r.lang = opts.lang || 'ar-IQ';
      r.interimResults = true;
      r.continuous = false;
      r.maxAlternatives = 3;

      function finish(err, val) {
        if (done) return; done = true;
        if (timer) clearTimeout(timer);
        if (active === r) active = null;
        try { r.onresult = r.onerror = r.onend = null; r.stop(); } catch (e) { }
        if (err) reject(err); else resolve(val);
      }
      r.onstart = function () { if (opts.onStart) opts.onStart(); };
      r.onresult = function (e) {
        var interim = '';
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var res = e.results[i];
          if (res.isFinal) finalTxt += res[0].transcript;
          else interim += res[0].transcript;
        }
        if (opts.onInterim) opts.onInterim(cleanSpoken(finalTxt + ' ' + interim));
      };
      r.onerror = function (e) {
        var c = e && e.error;
        var msg = c === 'not-allowed' || c === 'service-not-allowed'
          ? 'لم يُسمح باستعمال المايكروفون'
          : c === 'no-speech' ? 'لم أسمع شيئاً'
            : c === 'network' ? 'الإملاء الصوتي يحتاج إنترنت'
              : c === 'aborted' ? 'أُوقف الإملاء' : 'تعذّر الإملاء (' + c + ')';
        finish(new Error(msg));
      };
      r.onend = function () { finish(null, cleanSpoken(finalTxt)); };

      active = r;
      try { r.start(); } catch (e) { finish(new Error('تعذّر تشغيل المايكروفون')); return; }
      timer = setTimeout(function () { try { r.stop(); } catch (e) { } }, opts.timeoutMs || 12000);
    });
  }

  function stop() { if (active) { try { active.stop(); } catch (e) { } active = null; } }
  function listening() { return !!active; }

  root.VOICE = {
    supported: supported, listen: listen, stop: stop, listening: listening,
    arabicToDigits: arabicToDigits, matchChoice: matchChoice,
    cleanSpoken: cleanSpoken, norm: vn, toEn: toEn, lev: lev
  };
})(window);
