/* ============================================================
   محرّكات القراءة — نسخة الويب (بلا تطبيق أندرويد)
   كل القراءة تجري داخل متصفح الهاتف، ولا تُرفع الصور إلى أي خادم.
   • عربي  : تسراكت بلغة ara — للأسماء والعناوين
   • لاتيني: تسراكت بلغة eng بقائمة حروف محدودة — للشريط المقروء آلياً والأرقام
   ============================================================ */
(function (root) {
  'use strict';

  var W = { ara: null, eng: null }, busy = {};

  function ready(lang, onProgress) {
    if (W[lang]) return Promise.resolve(W[lang]);
    if (busy[lang]) return busy[lang];
    if (typeof Tesseract === 'undefined') return Promise.reject(new Error('محرّك القراءة غير محمّل'));
    busy[lang] = Tesseract.createWorker(lang, 1, {
      workerPath: 'vendor/worker.min.js',
      corePath: 'vendor/',
      langPath: 'tessdata',
      gzip: false,
      logger: function (m) { if (onProgress && m && m.status) onProgress(m.status, m.progress || 0); }
    }).then(function (w) { W[lang] = w; busy[lang] = null; return w; })
      .catch(function (e) { busy[lang] = null; throw e; });
    return busy[lang];
  }

  function run(lang, img, params, onProgress) {
    return ready(lang, onProgress).then(function (w) {
      return w.setParameters(params || {}).then(function () { return w.recognize(img); });
    }).then(function (r) {
      return { ok: true, full: (r && r.data && r.data.text) || '' };
    }).catch(function (e) {
      return { ok: false, err: String((e && e.message) || e) };
    });
  }

  function arabic(img, onProgress) {
    return run('ara', img, { preserve_interword_spaces: '1', tessedit_pageseg_mode: '6' }, onProgress);
  }
  // الشريط المقروء آلياً مكتوب بحروف لاتينية كبيرة وأرقام و«<» فقط
  function mrzRead(img, onProgress) {
    return run('eng', img, {
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',
      preserve_interword_spaces: '0', tessedit_pageseg_mode: '6'
    }, onProgress);
  }
  function digits(img, onProgress) {
    return run('eng', img, { tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: '6' }, onProgress);
  }

  /* تحضير الصورة: تصغير، قصّ، تدرّج رمادي وتوسيع تباين */
  function prep(src, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () {
        var maxW = opts.maxW || 1600;
        var sc = Math.min(opts.allowUpscale ? 3 : 1, maxW / im.naturalWidth);
        var w = Math.max(1, Math.round(im.naturalWidth * sc)), h = Math.max(1, Math.round(im.naturalHeight * sc));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var g = cv.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingQuality = 'high';
        g.drawImage(im, 0, 0, w, h);
        if (opts.crop) {
          var c = opts.crop;
          var cw = Math.max(1, Math.round(w * c.w)), ch = Math.max(1, Math.round(h * c.h));
          var cv2 = document.createElement('canvas'); cv2.width = cw; cv2.height = ch;
          cv2.getContext('2d').drawImage(cv, Math.round(w * c.x), Math.round(h * c.y), cw, ch, 0, 0, cw, ch);
          cv = cv2; g = cv.getContext('2d', { willReadFrequently: true }); w = cw; h = ch;
        }
        if (opts.gray) {
          var d = g.getImageData(0, 0, w, h), a = d.data, i, v, mn = 255, mx = 0;
          for (i = 0; i < a.length; i += 4) {
            v = (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) | 0;
            a[i] = a[i + 1] = a[i + 2] = v;
            if (v < mn) mn = v; if (v > mx) mx = v;
          }
          var rng = Math.max(1, mx - mn);
          if (rng < 235) for (i = 0; i < a.length; i += 4) {
            var n = ((a[i] - mn) * 255 / rng) | 0; n = n < 0 ? 0 : (n > 255 ? 255 : n);
            a[i] = a[i + 1] = a[i + 2] = n;
          }
          g.putImageData(d, 0, 0);
        }
        resolve(cv.toDataURL('image/jpeg', 0.92));
      };
      im.onerror = function () { resolve(src); };
      im.src = src;
    });
  }

  /* قراءة مستمسك واحد */
  function scan(dataUrl, docType, opts) {
    opts = opts || {};
    var step = opts.onStep || function () { };
    var P = root.IqParse;
    var res = { docType: docType, engines: [] };

    return prep(dataUrl, { maxW: 1500 }).then(function (clean) {
      res.image = clean;

      // 1) الأرقام والشريط المقروء آلياً
      if (docType === 'national_back') {
        step('قراءة الشريط المقروء آلياً…', 0.1);
        return prep(clean, { maxW: 1800, allowUpscale: true, crop: { x: 0, y: 0.58, w: 1, h: 0.42 }, gray: true })
          .then(function (mz) {
            return mrzRead(mz, function (s, p) { step('قراءة الشريط المقروء آلياً… ' + Math.round(p * 100) + '٪', 0.1 + p * 0.3); });
          }).then(function (M) {
            res.latin = M.ok ? M.full : '';
            if (M.ok) res.engines.push('mrz');
            else res.mrzErr = M.err;
          });
      }
      if (docType === 'national_front') {
        step('قراءة الرقم الوطني…', 0.1);
        return prep(clean, { maxW: 1600, allowUpscale: true, crop: { x: 0.12, y: 0, w: 0.76, h: 0.26 }, gray: true })
          .then(function (nd) {
            return digits(nd, function (s, p) { step('قراءة الرقم الوطني… ' + Math.round(p * 100) + '٪', 0.1 + p * 0.3); });
          }).then(function (D) {
            res.latin = D.ok ? D.full : '';
            if (D.ok) res.engines.push('digits');
          });
      }
      res.latin = '';
      return null;
    }).then(function () {
      // 2) النص العربي
      step('قراءة النص العربي…', 0.45);
      return prep(res.image, { maxW: 1500, gray: true }).then(function (g) {
        return arabic(g, function (s, p) { step('قراءة النص العربي… ' + Math.round(p * 100) + '٪', 0.45 + p * 0.5); });
      });
    }).then(function (A) {
      if (A.ok) { res.arabicText = A.full; res.engines.push('arabic'); }
      else res.arabicErr = A.err;
      var ar = A.ok ? A.full : '';
      // الرقم الوطني قد يظهر في القراءة العربية أيضاً
      var lat = (res.latin || '') + '\n' + ar;
      step('استخراج الحقول…', 0.97);
      if (docType === 'national_front') res.fields = P.parseNationalFront(ar, lat);
      else if (docType === 'national_back') res.fields = P.parseNationalBack(ar, lat);
      else res.fields = P.parseResidence(ar, lat);
      return res;
    });
  }

  function terminate() {
    ['ara', 'eng'].forEach(function (l) { if (W[l]) { try { W[l].terminate(); } catch (e) { } W[l] = null; } });
  }

  root.OCR = { hasNative: false, arabic: arabic, mrzRead: mrzRead, digits: digits, prep: prep, scan: scan, terminate: terminate };
})(window);
