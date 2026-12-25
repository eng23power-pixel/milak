/* ============================================================
   الربط بقاعدة البيانات في Google Sheets عبر Google Apps Script
   بلا مفتاح ولا تسجيل دخول: الرابط وحده يكفي.
   الإرسال بنوع text/plain كي لا يطلب المتصفح طلب فحص مسبق (preflight)
   لا يردّ عليه Apps Script.
   ============================================================ */
(function (root) {
  'use strict';

  var LS_URL = 'sd_db_url_v1';
  var LS_QUEUE = 'sd_queue_v1';
  var LS_DEVICE = 'sd_device_v1';

  function url() {
    var u = '';
    try { u = localStorage.getItem(LS_URL) || ''; } catch (e) { }
    if (!u && root.APP_CONFIG && root.APP_CONFIG.dbUrl) u = root.APP_CONFIG.dbUrl;
    return String(u || '').trim();
  }
  function setUrl(u) {
    try { localStorage.setItem(LS_URL, String(u || '').trim()); } catch (e) { }
  }
  function valid(u) {
    return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(u || '').trim());
  }
  function deviceId() {
    var d = '';
    try { d = localStorage.getItem(LS_DEVICE) || ''; } catch (e) { }
    if (!d) { d = 'dev-' + Math.random().toString(36).slice(2, 10); try { localStorage.setItem(LS_DEVICE, d); } catch (e) { } }
    return d;
  }

  function post(body, timeoutMs) {
    var u = url();
    if (!u) return Promise.resolve({ ok: false, err: 'لم يُضبط رابط قاعدة البيانات' });
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, timeoutMs || 25000);
    return fetch(u, {
      method: 'POST',
      // text/plain يتجنّب طلب الفحص المسبق الذي لا يدعمه Apps Script
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow',
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (txt) {
      var j;
      try { j = JSON.parse(txt); }
      catch (e) { throw new Error('جواب غير مفهوم من قاعدة البيانات — تأكد أن النشر «لأي شخص»'); }
      if (j && j.ok === false) throw new Error(j.err || 'رفضت قاعدة البيانات الطلب');
      return j;
    }).catch(function (e) {
      clearTimeout(t);
      var m = String((e && e.message) || e);
      if (/abort/i.test(m)) m = 'انتهت المهلة — تحقّق من الإنترنت';
      else if (/Failed to fetch|NetworkError|Load failed/i.test(m)) m = 'تعذّر الوصول — تحقّق من الإنترنت ومن صحّة الرابط';
      return { ok: false, err: m };
    });
  }

  function ping() {
    return post({ action: 'ping', device: deviceId() }, 15000);
  }

  /* ---- طابور الإرسال: ما لم يصل بعد يبقى محفوظاً في الهاتف ---- */
  function queue() {
    try { return JSON.parse(localStorage.getItem(LS_QUEUE) || '[]'); } catch (e) { return []; }
  }
  function setQueue(q) {
    try { localStorage.setItem(LS_QUEUE, JSON.stringify(q)); } catch (e) { }
  }
  function enqueue(rows) {
    var q = queue(), ids = {};
    q.forEach(function (r) { ids[r.id] = 1; });
    rows.forEach(function (r) { if (!ids[r.id]) q.push(r); });
    setQueue(q);
    return q.length;
  }
  function pending() { return queue().length; }

  var flushing = false;
  function flush(onDone) {
    var q = queue();
    if (flushing || !q.length || !url() || !navigator.onLine) {
      if (onDone) onDone({ ok: !q.length, pending: q.length });
      return Promise.resolve({ ok: !q.length, pending: q.length });
    }
    flushing = true;
    var batchRows = q.slice(0, 40);
    return post({ action: 'save', device: deviceId(), token: authToken(), rows: batchRows }).then(function (res) {
      flushing = false;
      if (!res || res.ok === false) {
        if (onDone) onDone({ ok: false, err: res && res.err, pending: queue().length });
        return { ok: false, err: res && res.err, pending: queue().length };
      }
      var done = {};
      (res.saved || []).forEach(function (s) { done[s.id] = s; });
      var left = queue().filter(function (r) { return !done[r.id]; });
      setQueue(left);
      if (onDone) onDone({ ok: true, saved: res.saved || [], pending: left.length });
      return { ok: true, saved: res.saved || [], pending: left.length };
    }).catch(function (e) {
      flushing = false;
      if (onDone) onDone({ ok: false, err: String(e), pending: queue().length });
      return { ok: false, err: String(e), pending: queue().length };
    });
  }

  function authToken() { try { return (root.AUTH && AUTH.token()) || ''; } catch (e) { return ''; } }

  function closeBatchOnServer(info) {
    return post({ action: 'batch', device: deviceId(), token: authToken(), batch: info });
  }

  /* القراءة الذكية: الصورة تذهب إلى قاعدتك، والقاعدة وحدها تملك مفتاح الذكاء.
     لا يوجد أي مفتاح داخل هذه الصفحة، فلا يمكن سرقته من الموقع المنشور. */
  function smartRead(imageDataUrl, docType) {
    var b64 = String(imageDataUrl || '').replace(/^data:[^,]*,/, '');
    if (!b64) return Promise.resolve({ ok: false, err: 'لا توجد صورة' });
    return post({
      action: 'ocr', device: deviceId(), token: authToken(),
      docType: docType, mime: 'image/jpeg', image: b64
    }, 120000);
  }

  root.SYNC = {
    url: url, setUrl: setUrl, valid: valid, deviceId: deviceId, post: post,
    ping: ping, enqueue: enqueue, flush: flush, pending: pending,
    queue: queue, setQueue: setQueue, closeBatch: closeBatchOnServer,
    smartRead: smartRead
  };
})(window);
