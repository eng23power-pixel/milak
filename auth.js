/* ============================================================
   دخول الموظفين
   اسم الدخول = رقم هاتف الموظف · الرمز = أربعة أرقام
   الحسابات محفوظة في ورقة «الموظفون» داخل جدول Google وحدها،
   ولا توجد نسخة منها في ملفات الموقع.
   بعد أول دخول ناجح يُحفظ الحساب في الجهاز، فيستطيع الموظف
   الدخول بلا إنترنت في الميدان.
   ============================================================ */
(function (root) {
  'use strict';

  var LS_SESSION = 'sd_session_v1';
  var LS_CACHE = 'sd_accounts_v1';

  function digits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/[^0-9]/g, '');
  }
  function normUser(u) {
    var s = digits(u);
    if (s.indexOf('964') === 0) s = '0' + s.slice(3);
    return s;
  }
  // ليست حماية — فقط كي لا يُكتب الرمز نصاً صريحاً في الجهاز
  function mark(user, pin) {
    var s = normUser(user) + ':' + digits(pin) + ':milak';
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(LS_SESSION) || 'null');
      return s && s.user ? s : null;
    } catch (e) { return null; }
  }
  function setSession(s) {
    try {
      if (s) localStorage.setItem(LS_SESSION, JSON.stringify(s));
      else localStorage.removeItem(LS_SESSION);
    } catch (e) { }
  }

  function cache() {
    try { return JSON.parse(localStorage.getItem(LS_CACHE) || '{}'); } catch (e) { return {}; }
  }
  function remember(user, name, pin, token) {
    var c = cache();
    c[normUser(user)] = { name: name, m: mark(user, pin), token: token || '', at: Date.now() };
    try { localStorage.setItem(LS_CACHE, JSON.stringify(c)); } catch (e) { }
  }
  function offlineCheck(user, pin) {
    var c = cache()[normUser(user)];
    if (!c) return null;
    return c.m === mark(user, pin) ? { name: c.name, token: c.token || '' } : false;
  }

  /* يعيد: {ok:true, name, offline?} أو {ok:false, err} */
  function login(user, pin) {
    var u = normUser(user), p = digits(pin);
    if (u.length < 10) return Promise.resolve({ ok: false, err: 'اكتب رقم الهاتف كاملاً (١١ رقماً)' });
    if (p.length !== 4) return Promise.resolve({ ok: false, err: 'الرمز أربعة أرقام' });

    var hasDb = root.SYNC && SYNC.url();
    if (!hasDb) {
      return Promise.resolve({ ok: false, err: 'لم يُضبط رابط قاعدة البيانات — راجع الإدارة' });
    }
    if (!navigator.onLine) return Promise.resolve(offlineLogin(u, p));

    return SYNC.post({ action: 'login', user: u, pin: p }, 20000).then(function (r) {
      if (r && r.ok) {
        var nm = r.name || u;
        remember(u, nm, p, r.token);
        setSession({ user: u, name: nm, token: r.token || '', at: Date.now() });
        return { ok: true, name: nm };
      }
      // خطأ شبكة لا خطأ بيانات: نجرّب الحساب المحفوظ في الجهاز
      if (r && /تعذّر الوصول|انتهت المهلة|HTTP/.test(String(r.err || ''))) {
        var off = offlineLogin(u, p);
        if (off.ok) return off;
      }
      return { ok: false, err: (r && r.err) || 'تعذّر الدخول' };
    });
  }

  function offlineLogin(u, p) {
    var c = offlineCheck(u, p);
    if (c === null) return { ok: false, err: 'لا إنترنت، وهذا الحساب لم يدخل من هذا الجهاز من قبل' };
    if (c === false) return { ok: false, err: 'الرمز غير صحيح' };
    setSession({ user: u, name: c.name, token: c.token || '', at: Date.now(), offline: true });
    return { ok: true, name: c.name, offline: true };
  }

  function logout() { setSession(null); }

  function token() { var s = session(); return (s && s.token) || ''; }

  root.AUTH = {
    session: session, login: login, logout: logout, token: token,
    normUser: normUser, digits: digits
  };
})(window);
