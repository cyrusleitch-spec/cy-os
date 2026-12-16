/* CY.OS runtime adapter.
   The CY.OS page was written against a small interface (window.claude.use('db'|'user'|'assets'|'downloads'|'sample')).
   This file implements that interface on Supabase (login, database, private file storage) and on /api/stanley (AI, key kept on the server).
   No AI key or service key is ever in the browser; the anon key below is public by design and protected by row-level security. */
(function () {
  'use strict';
  /* app icon + install settings (files sit next to index.html) */
  [['link', { rel: 'manifest', href: '/manifest.webmanifest' }], ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }], ['link', { rel: 'icon', type: 'image/png', href: '/icon-192.png' }],
   ['meta', { name: 'theme-color', content: '#040a1c' }], ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }], ['meta', { name: 'mobile-web-app-capable', content: 'yes' }],
   ['meta', { name: 'apple-mobile-web-app-title', content: 'CY.OS' }], ['meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }]
  ].forEach(function (x) { var e = document.createElement(x[0]); for (var k in x[1]) e.setAttribute(k, x[1][k]); document.head.appendChild(e); });
  var S = { sb: null, uid: null, email: null, token: '', bucket: 'cyos-files' };
  var MAX_BYTES = 1e9; // Supabase free plan storage; change if you upgrade

  /* ---------- sign-in gate ---------- */
  var css = document.createElement('style');
  css.textContent = '#gate{position:fixed;inset:0;z-index:99999;background:#040a1c;color:#eef4ff;display:grid;place-content:center;justify-items:center;gap:14px;font:300 15px/1.5 Inter,system-ui,sans-serif;padding:24px;text-align:center}' +
    '#gate h1{font:400 13px system-ui;letter-spacing:.3em;margin:0;color:#a9d3ff}#gate form{display:grid;gap:10px;width:min(320px,86vw)}' +
    '#gate input{background:#0a1533;border:1px solid rgba(169,211,255,.3);color:#eef4ff;padding:12px;font:inherit;border-radius:2px}' +
    '#gate button{background:#2f7bff;color:#fff;border:0;padding:12px;font:500 11px system-ui;letter-spacing:.18em;border-radius:2px;cursor:pointer}#gate p{margin:0;color:#8b9bbd;max-width:320px}#gate .err{color:#ff8d8d}' +
    '#acct{position:fixed;left:10px;bottom:10px;z-index:40;font:400 9px system-ui;letter-spacing:.14em}#acct>button{background:rgba(10,21,51,.8);color:#a9d3ff;border:1px solid rgba(169,211,255,.25);padding:7px 9px;border-radius:2px;cursor:pointer}' +
    '#acct div{display:none;position:absolute;bottom:34px;left:0;width:220px;background:#0a1533;border:1px solid rgba(169,211,255,.3);padding:12px;gap:8px;color:#eef4ff;border-radius:3px}#acct.open div{display:grid}' +
    '#acct div small{color:#8b9bbd;word-break:break-all;font-size:11px;letter-spacing:0}#acct div button{background:transparent;color:#eef4ff;border:1px solid rgba(169,211,255,.3);padding:8px;cursor:pointer;font:inherit;border-radius:2px}';
  document.head.appendChild(css);

  function gate(msg, withForm) {
    var g = document.getElementById('gate');
    if (!g) { g = document.createElement('div'); g.id = 'gate'; document.body.appendChild(g); }
    g.innerHTML = '<h1>CY.OS</h1>' + (withForm ?
      '<form id="gform"><input id="gem" type="email" autocomplete="username" placeholder="Email" required><input id="gpw" type="password" autocomplete="current-password" placeholder="Password" required><button>SIGN IN</button></form>' : '') +
      '<p class="' + (withForm ? 'err' : '') + '" id="gmsg">' + (msg || '') + '</p>';
    return g;
  }
  function removeGate() { var g = document.getElementById('gate'); if (g) g.remove(); }

  function setCookie(tok) {
    document.cookie = 'cyos_at=' + encodeURIComponent(tok || '') + '; path=/; SameSite=Strict; Secure; max-age=' + (tok ? 3600 : 0);
  }

  var boot = (async function () {
    if (!document.body) await new Promise(function (r) { document.addEventListener('DOMContentLoaded', r); });
    gate('Opening…', false);
    setTimeout(function () { var m = document.getElementById('gmsg'); if (m && m.textContent === 'Opening…') m.innerHTML = 'Taking longer than usual. <a href="/" style="color:#a9d3ff">Try again</a>. If it keeps happening, check the Supabase URL and key in Vercel.'; }, 12000);
    var cfg;
    try {
      var r = await Promise.race([fetch('/api/config'), new Promise(function (_, no) { setTimeout(function () { no(new Error('slow')); }, 10000); })]); if (!r.ok) throw 0; cfg = await r.json();
      if (!window.supabase) throw 0;
    } catch (e) { gate('CY.OS is not set up yet: the server is missing its Supabase settings.', false); throw e; }
    S.bucket = cfg.bucket || S.bucket;
    S.sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, lock: async function (n, t, fn) { return await fn(); } } });
    var sess;
    try { sess = (await Promise.race([S.sb.auth.getSession(), new Promise(function (_, no) { setTimeout(function () { no(new Error('slow')); }, 8000); })])).data.session; }
    catch (e) { try { Object.keys(localStorage).forEach(function (k) { if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k); }); } catch (x) {} sess = null; }
    while (!sess) {
      var g = gate('', true);
      sess = await new Promise(function (resolve) {
        g.querySelector('#gform').onsubmit = async function (e) {
          e.preventDefault();
          var res = await S.sb.auth.signInWithPassword({ email: g.querySelector('#gem').value.trim(), password: g.querySelector('#gpw').value });
          if (res.error) { g.querySelector('#gmsg').textContent = 'That email and password did not work.'; return; }
          resolve(res.data.session);
        };
      });
    }
    S.uid = sess.user.id; S.email = sess.user.email; S.token = sess.access_token; setCookie(S.token);
    S.sb.auth.onAuthStateChange(function (ev, s) {
      if (ev === 'SIGNED_OUT') { setCookie(''); location.reload(); return; }
      if (s) { S.token = s.access_token; setCookie(S.token); }
    });
    removeGate(); accountMenu();
  })();
  boot.catch(function () {});
  var ready = function () { return boot; };
  var token = async function () { var s = (await S.sb.auth.getSession()).data.session; if (!s) { location.reload(); throw { code: 'not_granted' }; } S.token = s.access_token; setCookie(S.token); return S.token; };
  var dberr = function (e) { return { code: (e && (e.code || e.status)) ? String(e.code || e.status) : 'unavailable', message: e && e.message }; };

  /* ---------- db ---------- */
  var idOf = function (p) { return String(p).split('/').pop(); };
  var db = {
    doc: function (path) {
      var id = idOf(path);
      return {
        set: async function (d) {
          var r = await S.sb.from('docs').upsert({ user_id: S.uid, id: id, data: JSON.parse(JSON.stringify(d)) });
          if (r.error) throw dberr(r.error);
        },
        delete: async function () {
          var r = await S.sb.from('docs').delete().eq('user_id', S.uid).eq('id', id);
          if (r.error) throw dberr(r.error);
        }
      };
    },
    collection: function () {
      return {
        onSnapshot: function (cb, onErr) {
          var local = new Map();
          var emit = function () { cb({ docs: Array.from(local, function (kv) { return { id: kv[0], data: function () { return kv[1]; } }; }), metadata: { fromCache: false } }); };
          var load = async function () {
            var from = 0, got = new Map();
            for (;;) {
              var r = await S.sb.from('docs').select('id,data').order('id').range(from, from + 999);
              if (r.error) throw r.error;
              r.data.forEach(function (x) { got.set(x.id, x.data); });
              if (r.data.length < 1000) break; from += 1000;
            }
            local = got; emit();
          };
          load().catch(function (e) { onErr && onErr(dberr(e)); });
          S.sb.channel('docs-' + S.uid).on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'user_id=eq.' + S.uid }, function (p) {
            if (p.eventType === 'DELETE') { if (p.old && p.old.user_id && p.old.user_id !== S.uid) return; local.delete(p.old.id); }
            else local.set(p.new.id, p.new.data);
            emit();
          }).subscribe();
          var resync = function () { if (!document.hidden) load().catch(function () {}); };
          document.addEventListener('visibilitychange', resync); addEventListener('online', resync);
        }
      };
    }
  };

  /* ---------- assets (private storage) ---------- */
  var assets = {
    upload: async function (blob, opts) {
      var id = crypto.randomUUID(), type = blob.type || 'application/octet-stream';
      var up = await S.sb.storage.from(S.bucket).upload(S.uid + '/' + id, blob, { contentType: type, upsert: false });
      if (up.error) {
        var m = String(up.error.message || '').toLowerCase();
        throw { code: /size|large|exceed/.test(m) ? 'too_large' : /quota|storage/.test(m) ? 'quota_or_state' : 'store_unavailable', message: up.error.message };
      }
      var ins = await S.sb.from('assets').insert({ id: id, user_id: S.uid, content_type: type, size_bytes: blob.size });
      if (ins.error) { await S.sb.storage.from(S.bucket).remove([S.uid + '/' + id]); throw { code: 'store_unavailable', message: ins.error.message }; }
      return { id: id, url: '/_blob/' + id, sizeBytes: blob.size, contentType: type };
    },
    list: async function () {
      var r = await S.sb.from('assets').select('id,content_type,size_bytes,created_at').limit(5000);
      if (r.error) throw dberr(r.error);
      var bytes = 0;
      var list = r.data.map(function (a) { bytes += Number(a.size_bytes) || 0; return { id: a.id, url: '/_blob/' + a.id, sizeBytes: Number(a.size_bytes), contentType: a.content_type, createdAt: a.created_at }; });
      return { assets: list, usage: { bytes: bytes, maxBytes: MAX_BYTES, count: list.length } };
    },
    delete: async function (id) {
      var rm = await S.sb.storage.from(S.bucket).remove([S.uid + '/' + id]);
      if (rm.error) throw dberr(rm.error);
      var d = await S.sb.from('assets').delete().eq('id', id);
      if (d.error) throw dberr(d.error);
    }
  };

  var downloads = {
    save: async function (o) {
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data]);
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = o.filename; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return { status: 'saved' };
    }
  };

  var user = {
    id: async function () { return S.uid; }, me: async function () { return { id: S.uid }; },
    isOwner: async function () { return true; }, canEdit: async function () { return true; }
  };

  /* ---------- sample: Stanley's mind, via /api/stanley ---------- */
  async function call(body, signal) {
    var r;
    try {
      r = await fetch('/api/stanley', { method: 'POST', signal: signal, headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body) });
    } catch (e) { throw e && e.name === 'AbortError' ? { code: 'cancelled' } : { code: 'unavailable', message: 'offline' }; }
    if (r.status === 429) throw { code: 'rate_limited' };
    if (r.status === 401) throw { code: 'not_granted' };
    if (r.status === 503) throw { code: 'sampling_disabled' };
    if (!r.ok) throw { code: 'unavailable' };
    return r.json();
  }
  var sample = async function (input, opts) {
    opts = opts || {};
    var msgs = (typeof input === 'string' ? [{ role: 'user', content: input }] : input).map(function (m) { return { role: m.role, content: String(m.content) }; });
    var merged = []; msgs.forEach(function (m) { var l = merged[merged.length - 1]; if (l && l.role === m.role && typeof l.content === 'string') l.content += '\n\n' + m.content; else merged.push(m); });
    var tools = (opts.tools || []).map(function (t) { return { name: t.name, description: t.description, input_schema: t.inputSchema || { type: 'object', properties: {} } }; });
    var text = '', truncated = false;
    try {
      for (var i = 0; i < 6; i++) {
        var r = await call({ messages: merged, tools: tools, tier: opts.modelTier }, opts.signal);
        var t = r.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
        if (t) { text = text ? text + '\n' + t : t; if (opts.onText) opts.onText({ text: text }); }
        if (r.stop_reason === 'max_tokens') truncated = true;
        var uses = r.content.filter(function (b) { return b.type === 'tool_use'; });
        if (r.stop_reason !== 'tool_use' || !uses.length) break;
        merged.push({ role: 'assistant', content: r.content });
        var results = [];
        for (var k = 0; k < uses.length; k++) {
          var u = uses[k], tool = (opts.tools || []).find(function (x) { return x.name === u.name; }), out, bad = false;
          try { out = tool ? await tool.execute(u.input) : (bad = true, 'unknown tool'); } catch (e) { bad = true; out = (e && e.message) || String(e); }
          results.push({ type: 'tool_result', tool_use_id: u.id, content: typeof out === 'string' ? out : JSON.stringify(out == null ? 'ok' : out), is_error: bad });
        }
        merged.push({ role: 'user', content: results });
      }
    } catch (e) { if (text && !e.text) e.text = text; throw e; }
    return { text: text, truncated: truncated };
  };
  sample.limits = async function () { return { tools: true, images: false }; };

  /* ---------- account menu: backup, restore, sign out ---------- */
  function accountMenu() {
    var el = document.createElement('div'); el.id = 'acct';
    el.innerHTML = '<button aria-label="Account">ACCOUNT</button><div><small></small><button data-a="backup">Download backup</button><button data-a="restore">Restore from backup…</button><button data-a="out">Sign out</button><input type="file" accept="application/json" hidden></div>';
    el.querySelector('small').textContent = S.email;
    document.body.appendChild(el);
    var fileIn = el.querySelector('input');
    el.firstChild.onclick = function () { el.classList.toggle('open'); };
    el.onclick = async function (e) {
      var a = e.target.dataset && e.target.dataset.a; if (!a) return;
      if (a === 'out') { if (confirm('Sign out of CY.OS on this device?')) await S.sb.auth.signOut(); }
      if (a === 'backup') {
        var r = await S.sb.from('docs').select('id,data').limit(20000), as = await assets.list();
        if (r.error) return alert('The backup could not be read. Try again.');
        var blob = new Blob([JSON.stringify({ app: 'cyos', format: 1, exported: new Date().toISOString(), count: r.data.length, docs: r.data.map(function (x) { return x.data; }), files: as.assets }, null, 1)], { type: 'application/json' });
        await downloads.save({ filename: 'cyos-backup-' + new Date().toISOString().slice(0, 10) + '.json', data: blob });
        alert('Backup of ' + r.data.length + ' records downloaded. Uploaded files stay in Supabase Storage and are not inside this file.');
      }
      if (a === 'restore') fileIn.click();
    };
    fileIn.onchange = async function () {
      var f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
      var j; try { j = JSON.parse(await f.text()); } catch (e) { return alert('That file is not a CY.OS backup.'); }
      if (!j || j.app !== 'cyos' || !Array.isArray(j.docs)) return alert('That file is not a CY.OS backup.');
      if (!confirm('Restore ' + j.docs.length + ' records from this backup?\n\nRecords with the same id will be overwritten with the backup version. Nothing else is deleted.')) return;
      var rows = j.docs.filter(function (d) { return d && d.id; }).map(function (d) { return { user_id: S.uid, id: String(d.id), data: d }; }), bad = 0;
      var why = '';
      for (var i = 0; i < rows.length; i += 100) { var r = await S.sb.from('docs').upsert(rows.slice(i, i + 100)); if (r.error) { bad += 100; why = why || (r.error.message || r.error.code || 'unknown'); } }
      alert(bad ? 'Some records could not be restored.\n\nReason: ' + why + '\n\nSend this message to Claude.' : 'Restored ' + rows.length + ' records. The page will reload.');
      if (!bad) location.reload();
    };
  }

  /* ---------- the window.claude surface the page expects ---------- */
  var api = { db: db, user: user, assets: assets, downloads: downloads, sample: sample };
  window.claude = { use: async function (name) {
    if (!api[name]) return null;
    try { await ready(); } catch (e) { return null; }
    return api[name];
  } };
})();
