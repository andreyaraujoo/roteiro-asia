/* Firebase de mentira para os testes, em memória. Os dados iniciais vêm de window.__DB, o usuário de window.__USER
   e window.__DENY lista caminhos cuja leitura falha como se a regra negasse. Não confere as regras reais. */
(function () {
  var DB = JSON.parse(JSON.stringify(window.__DB || {})), listeners = [];
  function parts(p) { return String(p || '').split('/').filter(Boolean); }
  function get(p) { var v = DB; parts(p).forEach(function (k) { v = v == null ? null : (v[k] === undefined ? null : v[k]); }); return v === undefined ? null : v; }
  function put(p, val) { var ks = parts(p), o = DB; if (!ks.length) { DB = val; return; } ks.slice(0, -1).forEach(function (k) { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }); if (val === null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(val)); }
  function denied(p) { return (window.__DENY || []).some(function (d) { return ('/' + parts(p).join('/') + '/').indexOf('/' + parts(d).join('/') + '/') === 0; }); }
  function snap(p, v) { return { key: parts(p).slice(-1)[0] || null, val: function () { return v == null ? null : JSON.parse(JSON.stringify(v)); }, exists: function () { return v != null; }, child: function (k) { return snap(p + '/' + k, v == null ? null : (v[k] === undefined ? null : v[k])); }, forEach: function (cb) { Object.keys(v || {}).forEach(function (k) { cb(snap(p + '/' + k, v[k])); }); } }; }
  function fire() { listeners.forEach(function (l) { l.cb(snap(l.p, get(l.p))); }); }
  function ref(p) {
    p = parts(p).join('/');
    var r = {
      key: parts(p).slice(-1)[0] || null,
      child: function (k) { return ref(p + '/' + k); },
      limitToLast: function () { return r; },
      once: function () { window.__READS = (window.__READS || []).concat(p); if (denied(p)) return Promise.reject(new Error('permission_denied')); return Promise.resolve(snap(p, get(p))); },
      on: function (ev, cb, err) { if (denied(p)) { if (err) setTimeout(function () { err(new Error('permission_denied')); }); return; } listeners.push({ p: p, cb: cb }); setTimeout(function () { cb(snap(p, get(p))); }); return cb; },
      off: function () { listeners = listeners.filter(function (l) { return l.p !== p; }); },
      set: function (v) { put(p, v); fire(); return Promise.resolve(); },
      update: function (o) { Object.keys(o).forEach(function (k) { put(p + '/' + k, o[k]); }); fire(); return Promise.resolve(); },
      remove: function () { put(p, null); fire(); return Promise.resolve(); },
      push: function () { return ref(p + '/k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); }
    };
    return r;
  }
  var db = { ref: ref };
  var authObj = { currentUser: window.__USER || null, onAuthStateChanged: function (cb) { setTimeout(function () { cb(window.__USER || null); }); return function () {}; }, signInWithPopup: function () { return Promise.reject(new Error('teste')); }, signOut: function () { return Promise.resolve(); } };
  function auth() { return authObj; } auth.GoogleAuthProvider = function () {};
  window.firebase = { initializeApp: function () {}, database: function () { return db; }, auth: auth };
  window.__fbGet = get;
})();
