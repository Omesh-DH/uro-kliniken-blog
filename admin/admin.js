/* URO Kliniken Blog – admin panel.
   Posts live in content/blog.json and photos in uploads/, both in the GitHub repository.
   Every save is one commit made directly from this page; there is no server in between. */
(function () {
  'use strict';

  var CFG = window.ADMIN_CONFIG, T = window.BlogText, esc = T.esc, DATA = 'content/blog.json';
  var app = document.getElementById('app'), dialog = document.getElementById('dialog'), toastEl = document.getElementById('toast');
  var token = '', db = null, filter = 'all', query = '', ed = null;
  var local = {};      // path -> object URL of photos that may not be on the live site yet
  var KEY = 'ub-admin-key:' + CFG.owner + '/' + CFG.repo;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- access key ---------- */
  function readKey() { try { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function keepKey(k, remember) { try { sessionStorage.setItem(KEY, k); if (remember) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY); } catch (e) { } }
  function dropKey() { try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); sessionStorage.removeItem('ub-admin-preview'); } catch (e) { } token = ''; db = null; }

  /* ---------- GitHub ---------- */
  function fail(msg, status) { var e = new Error(msg); e.status = status; return e; }
  function gh(method, path, body, raw) {
    return fetch(CFG.api + '/repos/' + CFG.owner + '/' + CFG.repo + path, {
      method: method, cache: 'no-store',
      headers: Object.assign({ Authorization: 'Bearer ' + token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    }).catch(function () { throw fail('No connection to GitHub. Check your internet and try again.', 0); }).then(function (r) {
      if (r.ok) return raw === 'blob' ? r.blob() : r.json();
      if (r.status === 401) throw fail('The connection to GitHub has expired. Log out, then click “Forgot the password?” to set it up again.', 401);
      if (r.status === 403) throw fail('GitHub refused this. The token needs the permission “Contents: Read and write” for this blog. If it has it, wait a few minutes and try again.', 403);
      if (r.status === 404) throw fail('The blog could not be opened. Check that the token is allowed to use the repository “' + CFG.repo + '”.', 404);
      throw fail('GitHub reported an error (' + r.status + '). Please try again.', r.status);
    });
  }
  function loadDb(ref) { return gh('GET', '/contents/' + DATA + '?ref=' + encodeURIComponent(ref || CFG.branch), null, true); }

  function photosIn(o) { return (JSON.stringify(o).match(/uploads\/[\w\-]+\.(?:jpe?g|png|webp|gif)/gi) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }); }

  /* Applies change(data) to the newest content on GitHub and saves it, with new photos, as one commit.
     If someone else saved in between, it starts again from their version, so nobody's post is lost. */
  function save(message, change, photos, files) {
    var shas = {}, tries = 0;
    photos = photos || [];
    function upload() {
      return photos.reduce(function (p, f) {
        return p.then(function () { return toBase64(f.blob); }).then(function (b64) { return gh('POST', '/git/blobs', { content: b64, encoding: 'base64' }); }).then(function (b) { shas[f.path] = b.sha; });
      }, Promise.resolve());
    }
    function attempt() {
      var head, base, data, before;
      return gh('GET', '/git/ref/heads/' + CFG.branch).then(function (r) { head = r.object.sha; return gh('GET', '/git/commits/' + head); })
        .then(function (c) { base = c.tree.sha; return loadDb(head); })
        .then(function (d) {
          before = photosIn(d); data = d; change(data); data.updated = new Date().toISOString();
          var after = photosIn(data), gone = before.filter(function (x) { return after.indexOf(x) < 0; });
          return gone.length ? gh('GET', '/contents/uploads?ref=' + head).then(function (l) { var have = l.map(function (x) { return x.path; }); return gone.filter(function (x) { return have.indexOf(x) >= 0; }); }) : [];
        })
        .then(function (gone) {
          var tree = [{ path: DATA, mode: '100644', type: 'blob', content: JSON.stringify(data, null, 2) }]
            .concat(Object.keys(shas).map(function (p) { return { path: p, mode: '100644', type: 'blob', sha: shas[p] }; }))
            .concat(gone.map(function (p) { return { path: p, mode: '100644', type: 'blob', sha: null }; }));
          (files || []).forEach(function (f) { tree.push({ path: f.path, mode: '100644', type: 'blob', content: f.content }); });
          return gh('POST', '/git/trees', { base_tree: base, tree: tree });
        })
        .then(function (t) { return gh('POST', '/git/commits', { message: message, tree: t.sha, parents: [head], author: CFG.author, committer: CFG.author }); })
        .then(function (c) { return gh('PATCH', '/git/refs/heads/' + CFG.branch, { sha: c.sha, force: false }); })
        .then(function () { db = data; return data; })
        .catch(function (e) { if ((e.status === 409 || e.status === 422) && ++tries < 4) return attempt(); throw e; });
    }
    return upload().then(attempt);
  }
  function toBase64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = no; r.readAsDataURL(blob); }); }

  /* ---------- photos ---------- */
  function photoUrl(path) { path = T.safeImg(path); return !path ? '' : local[path] || (/^https:/i.test(path) ? path : '../' + path); }
  window.AdminImages = photoUrl;
  // A photo saved a moment ago is not on the live site yet: fetch it from GitHub instead
  document.addEventListener('error', function (e) {
    var i = e.target; if (!i || i.tagName !== 'IMG') return;
    var p = i.getAttribute('data-img') || '';
    if (/^uploads\//.test(p) && token && !i.dataset.retried) {
      i.dataset.retried = '1';
      gh('GET', '/contents/' + p + '?ref=' + CFG.branch, null, 'blob').then(function (b) { local[p] = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); i.src = local[p]; }).catch(function () { i.classList.add('broken'); });
    } else i.classList.add('broken');
  }, true);
  // Makes phone photos web-sized; drawing them anew also removes hidden data such as the place they were taken
  function shrink(file) {
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|gif|heic)$/i.test(file.name)) return Promise.reject(fail('Please choose a photo (JPG, PNG or WebP).'));
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { throw fail('This photo format cannot be read here. Please save it as JPG or PNG and try again.'); }).then(function (bmp) {
      var k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok(b); else no(fail('The photo could not be prepared.')); }, 'image/jpeg', 0.85); });
    }).then(function (blob) {
      var path = 'uploads/' + today() + '-' + Math.random().toString(36).slice(2, 10) + '.jpg';
      local[path] = URL.createObjectURL(blob); ed.photos.push({ path: path, blob: blob }); return path;
    });
  }

  /* ---------- small helpers ---------- */
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function slugify(s) { return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-$/, ''); }
  function ytId(u) { var m = String(u || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/); return m ? m[1] : ''; }
  function fixVideo(u) { u = String(u || '').trim(); if (/^(www\.|m\.)?(youtube\.com|youtu\.be|facebook\.com|fb\.watch)\//i.test(u)) u = 'https://' + u; return u.replace(/^http:/i, 'https:'); }
  function isVideo(u) { return !!ytId(u) || /^https:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.watch)\//i.test(u); }
  function isDraft(p) { return /^(draft|entwurf)/i.test(p.status || ''); }
  function isHidden(p) { return /^(hidden|versteckt|archiv)/i.test(p.status || ''); }
  function yes(v) { return /^(j|y|1|x|true)/i.test(v || ''); }
  function title(p) { return p.title_de || p.title_en || 'Untitled'; }
  function thumb(p) { return photoUrl(p.image_url) || (ytId(p.video_url) ? 'https://i.ytimg.com/vi/' + ytId(p.video_url) + '/hqdefault.jpg' : ''); }
  function setting(k) { var r = (db.settings || []).filter(function (x) { return x.key === k; })[0]; return r ? r.en || r.de : ''; }
  var toastT;
  function toast(msg, bad, stay) { clearTimeout(toastT); toastEl.textContent = msg; toastEl.className = 'show' + (bad ? ' bad' : ''); if (!stay) toastT = setTimeout(function () { toastEl.className = ''; }, bad ? 9000 : 5000); }
  function ask(o) { // own dialog: resolves with the input value / true, or null when cancelled
    return new Promise(function (ok) {
      dialog.innerHTML = '<form method="dialog"><h2>' + esc(o.title) + '</h2>' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') +
        (o.fields || []).map(function (f) { return '<label class="field"><span>' + esc(f.label) + '</span><input name="' + f.name + '" value="' + esc(f.value || '') + '" placeholder="' + esc(f.placeholder || '') + '" autocomplete="off"></label>'; }).join('') +
        '<div class="actions"><button type="button" class="btn" data-no>' + esc(o.no || 'Cancel') + '</button><button type="submit" class="btn ' + (o.danger ? 'danger' : 'solid') + '" data-yes>' + esc(o.yes) + '</button></div></form>';
      var done = false;
      function end(v) { if (done) return; done = true; dialog.close(); ok(v); }
      $('form', dialog).onsubmit = function (e) { e.preventDefault(); var v = {}; $$('input', dialog).forEach(function (i) { v[i.name] = i.value.trim(); }); end(o.fields ? v : true); };
      $('[data-no]', dialog).onclick = function () { end(null); };
      dialog.oncancel = function (e) { e.preventDefault(); end(null); };
      dialog.showModal();
      ($('input', dialog) || $(o.danger ? '[data-no]' : '[data-yes]', dialog)).focus();
    });
  }

  /* ---------- password ----------
     The site has no server, so the GitHub key that allows saving is kept in admin/login.json, locked
     (AES-256) with the password. The file is public: only a long password keeps it safe. */
  var LOCK = 'admin/login.json', ROUNDS = 1000000;
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
  function unb64(t) { return Uint8Array.from(atob(t), function (c) { return c.charCodeAt(0); }); }
  function cleanPw(p) { return String(p).trim().normalize('NFC'); }
  function lockKey(pw, salt, rounds) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(cleanPw(pw)), 'PBKDF2', false, ['deriveKey'])
      .then(function (k) { return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: rounds }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); });
  }
  function lock(secret, pw) {
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    return lockKey(pw, salt, ROUNDS).then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(secret)); })
      .then(function (d) { return { v: 1, rounds: ROUNDS, salt: b64(salt), iv: b64(iv), data: b64(d) }; });
  }
  function unlock(box, pw) {
    return lockKey(pw, unb64(box.salt), box.rounds).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.data)); })
      .then(function (d) { return new TextDecoder().decode(d); }, function () { throw fail('Wrong password. Please try again.', 'password'); });
  }
  function readLock() { // right after the setup the file is on GitHub but not on the site yet
    return fetch('login.json', { cache: 'no-store' }).then(function (r) { if (r.ok) return r.json(); throw 0; })
      .catch(function () { return fetch(CFG.api + '/repos/' + CFG.owner + '/' + CFG.repo + '/contents/' + LOCK + '?ref=' + CFG.branch, { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json' } }).then(function (r) { if (r.ok) return r.json(); if (r.status === 404) return null; throw fail('The login could not be loaded. Please try again in a few minutes.'); }); });
  }
  function newPassword() { // 16 random characters without look-alikes, about 78 bits
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', out = '', b = new Uint8Array(1);
    while (out.replace(/-/g, '').length < 16) { crypto.getRandomValues(b); if (b[0] >= 248) continue; out += (out.replace(/-/g, '').length % 4 === 0 && out ? '-' : '') + abc[b[0] % 31]; }
    return out;
  }
  function weak(p) {
    p = cleanPw(p);
    if (p.length < 14) return 'Please use at least 14 characters.';
    if (/uro|klini|khalja|passwor|blog|admin|1234|qwert/i.test(p)) return 'Please avoid words that are easy to guess, such as the clinic’s name.';
    if (new Set(p.toLowerCase()).size < 8) return 'Please use more different characters.';
    return '';
  }
  function storeLock(pw) {
    return lock(token, pw).then(function (box) { return save('Set admin password', function () { }, [], [{ path: LOCK, content: JSON.stringify(box, null, 2) }]); });
  }
  var PWFIELD = '<label class="field"><span>Your password</span><input type="text" id="newpw" autocomplete="new-password" spellcheck="false" autocapitalize="off" required></label><button type="button" class="btn" id="copy">Copy password</button>' +
    '<p class="hint">Save it in your password manager or write it down. Nobody can look it up later. You may type your own instead, with at least 14 characters.</p>';
  function bindPw() {
    $('#newpw').value = newPassword();
    $('#copy').onclick = function () { navigator.clipboard.writeText($('#newpw').value).then(function () { $('#copy').textContent = 'Copied'; }, function () { $('#newpw').select(); }); };
  }

  /* ---------- login ---------- */
  function vLogin(msg) {
    app.innerHTML = '<p class="loading">Loading …</p>';
    readLock().then(function (box) { if (box) vPassword(box, msg); else vSetup(msg); }).catch(function (e) { app.innerHTML = '<p class="loading">' + esc(e.message || 'The login could not be loaded.') + '</p>'; });
  }
  function vPassword(box, msg) {
    app.innerHTML = '<main class="login"><img src="../assets/logo-mark.svg" alt="" width="56" height="56"><h1>Blog admin</h1><p>Enter your password to post, edit and delete.</p>' +
      '<form id="login"><input type="text" name="username" value="Blog admin" autocomplete="username" hidden><label class="field"><span>Password</span><input type="password" id="pw" autocomplete="current-password" required></label>' +
      '<label class="check"><input type="checkbox" id="remember"> Stay logged in on this computer</label>' +
      '<p class="error" id="login-err" role="alert">' + esc(msg || '') + '</p><button class="btn solid wide">Log in</button></form>' +
      '<button class="textlink" id="again">Forgot the password?</button></main>';
    $('#pw').focus();
    $('#again').onclick = function () { vSetup('', box); };
    $('#login').onsubmit = function (e) {
      e.preventDefault(); var b = $('#login button'); b.disabled = true; b.textContent = 'Checking …'; $('#login-err').textContent = '';
      unlock(box, $('#pw').value).then(function (k) { token = k; return loadDb(); }).then(function (d) { db = d; keepKey(token, $('#remember').checked); vHome(); })
        .catch(function (x) { token = ''; b.disabled = false; b.textContent = 'Log in'; $('#login-err').textContent = x.status === 401 ? 'The password is right, but the connection to GitHub has expired. Click “Forgot the password?” to set it up again.' : x.message || 'Something went wrong. Please try again.'; });
    };
  }
  function vSetup(msg, box) {
    var make = 'https://github.com/settings/personal-access-tokens/new?name=' + encodeURIComponent('URO Blog admin') + '&target_name=' + encodeURIComponent(CFG.owner) + '&expires_in=365&contents=write';
    app.innerHTML = '<main class="login"><img src="../assets/logo-mark.svg" alt="" width="56" height="56"><h1>' + (box ? 'New password' : 'First-time setup') + '</h1><p>You do this once. After that, you only need your password.</p><form id="setup">' +
      '<h2>1. Allow this page to save posts</h2><p><a class="btn" href="' + esc(make) + '" target="_blank" rel="noopener">Open GitHub</a></p><ol><li>Sign in as <b>' + esc(CFG.owner) + '</b>.</li>' +
      '<li>Under <b>Repository access</b>, choose <b>Only select repositories</b> and pick <b>' + esc(CFG.repo) + '</b>.</li><li>Check that <b>Contents</b> says <b>Read and write</b>.</li><li>Click <b>Generate token</b> and copy it.</li></ol>' +
      '<label class="field"><span>Paste the token here</span><input type="password" id="key" autocomplete="off" required placeholder="github_pat_…"></label><h2>2. Your password</h2>' + PWFIELD +
      '<p class="error" id="login-err" role="alert">' + esc(msg || '') + '</p><button class="btn solid wide" id="finish">Finish setup</button></form>' + (box ? '<button class="textlink" id="again">Back to login</button>' : '') + '</main>';
    bindPw(); window.scrollTo(0, 0);
    if (box) $('#again').onclick = function () { vPassword(box); };
    $('#setup').onsubmit = function (e) {
      e.preventDefault(); var b = $('#finish'), err = $('#login-err'), k = $('#key').value.trim(), pw = $('#newpw').value, w = weak(pw);
      // Only a key limited to chosen repositories may be stored, never one that opens the whole account
      err.textContent = !/^github_pat_\w{20,}$/.test(k) ? 'That is not the right token. It starts with “github_pat_”.' : w; if (err.textContent) return;
      b.disabled = true; b.textContent = 'Saving …'; token = k;
      loadDb().then(function () { return storeLock(pw); }).then(function () { keepKey(token, false); vHome(); toast('Setup finished. From now on, log in with your password.'); })
        .catch(function (x) { token = ''; b.disabled = false; b.textContent = 'Finish setup'; err.textContent = x.status === 401 ? 'GitHub does not accept this token. Please copy it again.' : x.status === 403 || x.status === 404 ? 'This token is not allowed to save. Create a new one and check the repository and “Contents: Read and write”.' : x.message || 'Something went wrong. Please try again.'; });
    };
  }
  function changePassword() {
    dialog.innerHTML = '<form><h2>Change password</h2>' + PWFIELD + '<p class="error" id="pw-err" role="alert"></p><div class="actions"><button type="button" class="btn" data-no>Cancel</button><button class="btn solid" data-yes>Save password</button></div></form>';
    bindPw(); dialog.oncancel = null; dialog.showModal(); $('[data-no]', dialog).onclick = function () { dialog.close(); };
    $('form', dialog).onsubmit = function (e) {
      e.preventDefault(); var pw = $('#newpw').value, w = weak(pw), b = $('[data-yes]', dialog); $('#pw-err').textContent = w; if (w) return;
      b.disabled = true; b.textContent = 'Saving …';
      storeLock(pw).then(function () { dialog.close(); toast('Password changed. It works everywhere in about a minute.'); }).catch(function (x) { b.disabled = false; b.textContent = 'Save password'; $('#pw-err').textContent = x.message; });
    };
  }

  /* ---------- profile page with all posts ---------- */
  function sorted() { return db.posts.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return String(b[0].date).localeCompare(String(a[0].date)) || a[1] - b[1]; }).map(function (x) { return x[0]; }); }
  function vHome() {
    ed = null; document.title = 'Blog admin';
    var n = db.posts.length, v = db.posts.filter(function (p) { return p.video_url; }).length, d = db.posts.filter(isDraft).length;
    app.innerHTML = '<header class="top"><div class="wrap"><b>Blog admin</b><span class="grow"></span><a class="btn" href="../" target="_blank" rel="noopener">View blog</a><button class="btn" id="password">Password</button><button class="btn" id="logout">Log out</button></div></header>' +
      '<main class="wrap"><section class="profile"><span class="avatar"><img src="../assets/logo-mark.svg" alt=""></span><div><h1>' + esc(setting('blog_title') || 'Blog') + '</h1><p>' + esc(setting('blog_tagline')) + '</p>' +
      '<p class="stats"><span><b>' + (n - v) + '</b> articles</span><span><b>' + v + '</b> videos</span><span><b>' + d + '</b> drafts</span></p></div><button class="btn solid big" id="new">+ New post</button></section>' +
      '<div class="bar"><div class="tabs" role="group" aria-label="Show">' + [['all', 'All'], ['articles', 'Articles'], ['videos', 'Videos'], ['drafts', 'Drafts']].map(function (f) { return '<button data-filter="' + f[0] + '" aria-pressed="' + (filter === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<input type="search" id="q" placeholder="Search posts" aria-label="Search posts" value="' + esc(query) + '"></div><div id="grid" class="grid"></div></main>';
    $('#password').onclick = changePassword;
    $('#logout').onclick = function () { dropKey(); vLogin(); };
    $('#new').onclick = function () { vEdit(null); };
    $('#q').oninput = function () { query = this.value; grid(); };
    $$('[data-filter]').forEach(function (b) { b.onclick = function () { filter = b.dataset.filter; $$('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); grid(); }; });
    grid(); window.scrollTo(0, 0);
  }
  function grid() {
    var q = query.trim().toLowerCase(), arr = sorted().filter(function (p) {
      if (filter === 'articles' && p.video_url || filter === 'videos' && !p.video_url || filter === 'drafts' && !isDraft(p)) return false;
      return !q || (p.title_de + ' ' + p.title_en + ' ' + p.lead_de + ' ' + p.lead_en).toLowerCase().indexOf(q) >= 0;
    });
    $('#grid').innerHTML = arr.length ? arr.map(function (p) {
      var t = thumb(p), tag = isDraft(p) ? 'Draft' : isHidden(p) ? 'Hidden' : '';
      return '<article class="tile"><button class="open" data-edit="' + esc(p.slug) + '"><span class="pic">' + (t ? '<img loading="lazy" src="' + esc(t) + '" data-img="' + esc(p.image_url || '') + '" alt="">' : '<img class="logo" src="../assets/logo-mark.svg" alt="">') +
        (p.video_url ? '<span class="play" aria-hidden="true"></span>' : '') + (tag ? '<span class="tag">' + tag + '</span>' : '') + '</span><b>' + esc(title(p)) + '</b><small>' + esc(p.date) + '</small></button>' +
        '<div class="row"><button data-edit="' + esc(p.slug) + '" aria-label="Edit ' + esc(title(p)) + '">Edit</button><button class="red" data-del="' + esc(p.slug) + '" aria-label="Delete ' + esc(title(p)) + '">Delete</button></div></article>';
    }).join('') : '<p class="empty">' + (q || filter !== 'all' ? 'No posts found here.' : 'No posts yet. Click “New post” to write the first one.') + '</p>';
    $$('[data-edit]').forEach(function (b) { b.onclick = function () { vEdit(b.dataset.edit); }; });
    $$('[data-del]').forEach(function (b) { b.onclick = function () { remove(b.dataset.del); }; });
  }
  function bySlug(d, s) { return d.posts.filter(function (p) { return p.slug === s; })[0]; }
  function remove(slug) {
    var p = bySlug(db, slug);
    return ask({ title: 'Delete this post?', text: '“' + title(p) + '” will disappear from the blog.', yes: 'Delete', danger: true }).then(function (y) {
      if (!y) return;
      toast('Deleting …', false, true); document.body.classList.add('busy');
      return save('Delete: ' + title(p), function (d) { d.posts = d.posts.filter(function (x) { return x.slug !== slug; }); })
        .then(function (d) { vHome(); live(d.updated, 'Deleted.'); }).catch(function (e) { toast(e.message, true); })
        .then(function () { document.body.classList.remove('busy'); });
    });
  }
  // GitHub needs a moment to rebuild the site; tells the person when the change is really visible
  var watch = 0;
  function live(stamp, what) {
    var my = ++watch, n = 0; toast(what + ' The blog updates in about a minute.', false, true);
    (function look() {
      setTimeout(function () {
        if (my !== watch) return;
        fetch('../' + DATA + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (d) {
          if (my !== watch) return;
          if (d.updated >= stamp) toast(what + ' It is live on the blog now.');
          else if (++n < 40) look(); else toast(what + ' The blog is taking longer than usual to update. Check it again in a few minutes.', true);
        });
      }, n ? 6000 : 2500);
    })();
  }

  /* ---------- editor ---------- */
  var FIELDS = ['slug', 'status', 'featured', 'date', 'category', 'author', 'image_url', 'video_url', 'title_de', 'title_en', 'lead_de', 'lead_en', 'body_de', 'body_en', 'sources'];
  function vEdit(slug) {
    var old = slug ? bySlug(db, slug) : null, p = {};
    FIELDS.forEach(function (k) { p[k] = old ? old[k] || '' : ''; });
    if (!old) { p.date = today(); p.category = 'artikel'; p.author = db.authors[0] ? db.authors[0].slug : ''; if (!db.categories.some(function (c) { return c.slug === p.category; })) p.category = db.categories[0] ? db.categories[0].slug : ''; }
    ed = { p: p, old: old ? clone(old) : null, lang: 'de', photos: [], dirty: false, bodyDirty: false, catTouched: !!old };
    watch++; toastEl.className = '';
    document.title = old ? 'Edit post' : 'New post';
    var shown = !old || isDraft(p) || isHidden(p);
    app.innerHTML = '<header class="top"><div class="wrap"><button class="btn" id="back">← Back</button><b>' + (old ? 'Edit post' : 'New post') + '</b><span class="grow"></span><button class="btn" id="preview">Preview</button>' +
      '<button class="btn" id="draft">' + (old && !isDraft(p) ? 'Move to drafts' : 'Save draft') + '</button><button class="btn solid" id="publish">' + (shown ? 'Publish' : 'Save changes') + '</button></div></header>' +
      '<main class="wrap edit"><div class="side">' +
      '<section class="card"><h2>Thumbnail</h2><div id="thumb" class="thumb"></div><input type="file" id="file" accept="image/*" hidden><p class="hint" id="thumb-hint"></p></section>' +
      '<section class="card"><h2>Video</h2><label class="field"><span>YouTube or Facebook link (optional)</span><input id="video" inputmode="url" value="' + esc(p.video_url) + '" placeholder="https://www.youtube.com/…"></label><p class="error" id="video-err" role="alert"></p></section>' +
      '<section class="card"><h2>Details</h2><label class="field"><span>Category</span><select id="category">' + db.categories.map(function (c) { return '<option value="' + esc(c.slug) + '"' + (c.slug === p.category ? ' selected' : '') + '>' + esc(c.name_en && c.name_en !== c.name_de ? c.name_de + ' (' + c.name_en + ')' : c.name_de) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Author</span><select id="author">' + db.authors.map(function (a) { return '<option value="' + esc(a.slug) + '"' + (a.slug === p.author ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Date</span><input type="date" id="date" value="' + esc(p.date) + '"></label>' +
      '<label class="check"><input type="checkbox" id="featured"' + (yes(p.featured) ? ' checked' : '') + '> Show in the large slider at the top</label>' +
      '<label class="field"><span>Sources (one per line, optional)</span><textarea id="sources" rows="3">' + esc(p.sources) + '</textarea></label></section></div>' +
      '<section class="card text"><div class="tabs" role="group" aria-label="Language"><button data-lang="de" aria-pressed="true">German</button><button data-lang="en" aria-pressed="false">English</button></div>' +
      '<p class="hint">Fill in one language or both. If one is empty, visitors see the other.</p>' +
      '<label class="field"><span>Title</span><input id="title" class="title"></label><label class="field"><span>Short introduction (shown on the blog’s front page)</span><textarea id="lead" rows="3"></textarea></label>' +
      '<div class="field"><span id="body-label">Text</span><div class="tools" role="toolbar" aria-label="Formatting">' +
      [['h2', 'Heading'], ['h3', 'Small heading'], ['p', 'Normal text'], ['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['ul', '• List'], ['ol', '1. List'], ['box', 'Box'], ['link', 'Link'], ['photo', 'Photo'], ['vid', 'Video']].map(function (b) { return '<button type="button" data-tool="' + b[0] + '"' + (b[2] ? ' aria-label="' + b[2] + '" title="' + b[2] + '"' : '') + '>' + b[1] + '</button>'; }).join('') +
      '</div><div id="body" class="body" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="body-label"></div><input type="file" id="file2" accept="image/*" hidden></div></section></main>';

    function touch() { ed.dirty = true; }
    function bind(id, k) { $(id).oninput = function () { p[k] = this.value; touch(); }; }
    bind('#date', 'date'); bind('#author', 'author'); bind('#sources', 'sources');
    $('#category').oninput = function () { p.category = this.value; ed.catTouched = true; touch(); };
    $('#featured').onchange = function () { p.featured = this.checked ? 'ja' : ''; touch(); };
    $('#title').oninput = function () { p['title_' + ed.lang] = this.value; touch(); };
    $('#lead').oninput = function () { p['lead_' + ed.lang] = this.value; touch(); };
    $('#video').oninput = function () {
      p.video_url = fixVideo(this.value); touch(); $('#video-err').textContent = p.video_url && !isVideo(p.video_url) ? 'This does not look like a YouTube or Facebook video link yet.' : '';
      if (!ed.catTouched && isVideo(p.video_url) && db.categories.some(function (c) { return c.slug === 'video'; })) { p.category = 'video'; $('#category').value = 'video'; }
      drawThumb();
    };
    $('#body').oninput = function () { ed.bodyDirty = true; touch(); };
    $$('[data-lang]').forEach(function (b) { b.onclick = function () { pull(); ed.lang = b.dataset.lang; $$('[data-lang]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); fill(); }; });
    $('#back').onclick = function () { leave().then(function (y) { if (y) vHome(); }); };
    $('#publish').onclick = function () { store('published'); };
    $('#draft').onclick = function () { store('draft'); };
    $('#preview').onclick = preview;
    $('#file').onchange = function () { pick(this, function (path) { p.image_url = path; drawThumb(); }); };
    $('#file2').onchange = function () { pick(this, function (path) { ask({ title: 'Photo caption', yes: 'Add photo', no: 'No caption', fields: [{ name: 'c', label: 'Caption (optional)' }] }).then(function (v) { insert(T.figure(path, v ? v.c : '')); }); }); };
    tools(); fill(); drawThumb(); window.scrollTo(0, 0);
  }
  function pick(input, then) {
    var f = input.files[0]; input.value = ''; if (!f) return;
    toast('Preparing photo …', false, true);
    shrink(f).then(function (path) { ed.dirty = true; toastEl.className = ''; then(path); }).catch(function (e) { toast(e.message || 'The photo could not be used.', true); });
  }
  function drawThumb() {
    var p = ed.p, t = thumb(p), own = !!photoUrl(p.image_url), box = $('#thumb');
    box.innerHTML = t ? '<img src="' + esc(t) + '" data-img="' + esc(p.image_url) + '" alt="Current thumbnail"><div class="actions"><button type="button" class="btn" data-choose>Change photo</button>' + (own ? '<button type="button" class="btn" data-clear>Remove</button>' : '') + '</div>'
      : '<button type="button" class="drop" data-choose><b>Choose a photo</b><span>or drag it here</span></button>';
    $('#thumb-hint').textContent = own ? '' : t ? 'This is the video’s own picture. Visitors only see it after allowing external media, so your own photo works better.' : 'Without a photo, the clinic logo is shown.';
    $('[data-choose]', box).onclick = function () { $('#file').click(); };
    if (own) $('[data-clear]', box).onclick = function () { p.image_url = ''; ed.dirty = true; drawThumb(); };
    box.ondragover = function (e) { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = function () { box.classList.remove('over'); };
    box.ondrop = function (e) { e.preventDefault(); box.classList.remove('over'); if (e.dataTransfer.files[0]) pick({ files: e.dataTransfer.files }, function (path) { p.image_url = path; drawThumb(); }); };
  }
  function fill() {
    var l = ed.lang; $('#title').value = ed.p['title_' + l]; $('#lead').value = ed.p['lead_' + l];
    $('#body').innerHTML = T.toHtml(ed.p['body_' + l]) || '<p><br></p>'; $('#body').lang = l; ed.bodyDirty = false;
  }
  function pull() { if (ed.bodyDirty) { ed.p['body_' + ed.lang] = T.toText($('#body')); ed.bodyDirty = false; } } // untouched text is kept exactly as it was
  function leave() { return ed && ed.dirty ? ask({ title: 'Leave without saving?', text: 'Your changes to this post will be lost.', yes: 'Leave', no: 'Keep editing', danger: true }) : Promise.resolve(true); }
  window.addEventListener('beforeunload', function (e) { if (ed && ed.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* formatting tools */
  var range = null;
  function keepRange() { var s = getSelection(), b = $('#body'); if (b && s.rangeCount && b.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); }
  document.addEventListener('selectionchange', keepRange);
  function focusBody() { var b = $('#body'), s = getSelection(); b.focus(); s.removeAllRanges(); if (range && b.contains(range.startContainer)) s.addRange(range); else { var r = document.createRange(); r.selectNodeContents(b); r.collapse(false); s.addRange(r); } }
  function changed() { ed.bodyDirty = true; ed.dirty = true; }
  function insert(html) { // photos and videos go below the paragraph the cursor is in
    var b = $('#body'), n = range && b.contains(range.startContainer) ? range.startContainer : b.lastChild;
    while (n && n.parentNode !== b && n !== b) n = n.parentNode;
    if (n === b || !n) n = b.lastChild;
    var t = document.createElement('template'); t.innerHTML = html + '<p><br></p>';
    var last = t.content.lastChild; if (n) n.after(t.content); else b.append(t.content);
    var r = document.createRange(); r.setStart(last, 0); range = r; focusBody(); changed();
  }
  function tools() {
    var b = $('#body'); range = null;
    document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, false);
    $$('[data-tool]').forEach(function (x) {
      x.onmousedown = function (e) { e.preventDefault(); };
      x.onclick = function () {
        var k = x.dataset.tool;
        if (k === 'photo') { $('#file2').click(); return; }
        if (k === 'vid') { ask({ title: 'Add a video', yes: 'Add video', fields: [{ name: 'u', label: 'YouTube or Facebook link', placeholder: 'https://www.youtube.com/…' }] }).then(function (v) { if (!v) return; var u = fixVideo(v.u); if (isVideo(u)) insert(T.video(u)); else toast('That is not a YouTube or Facebook video link.', true); }); return; }
        if (k === 'link') {
          if (!range || range.collapsed) { toast('First select the words that should become a link.', true); return; }
          ask({ title: 'Add a link', yes: 'Add link', fields: [{ name: 'u', label: 'Web address', placeholder: 'https://…' }] }).then(function (v) {
            if (!v || !v.u) return; var u = v.u.replace(/^http:/i, 'https:'); if (/^[\w-]+(\.[\w-]+)+/.test(u)) u = 'https://' + u;
            if (!T.safeLink(u)) { toast('That is not a web address.', true); return; } focusBody(); document.execCommand('createLink', false, u); changed();
          }); return;
        }
        focusBody();
        if (k === 'bold' || k === 'italic') document.execCommand(k);
        else if (k === 'ul') document.execCommand('insertUnorderedList');
        else if (k === 'ol') document.execCommand('insertOrderedList');
        else { if (k !== 'box') document.execCommand('outdent'); document.execCommand('formatBlock', false, k === 'box' ? 'blockquote' : k); }
        changed();
      };
    });
    b.onclick = function (e) { var x = e.target.closest('.block-x'); if (x) { x.parentNode.remove(); changed(); } else if (e.target.closest('a')) e.preventDefault(); };
    // Text pasted from Word, Google Docs or a website keeps headings, lists and links but loses foreign styling
    b.onpaste = function (e) {
      e.preventDefault(); var h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain'), out;
      if (h) out = T.toHtml(T.toText(new DOMParser().parseFromString(h, 'text/html').body)); else out = t.split(/\n\s*\n/).map(function (x) { return '<p>' + esc(x.trim()).replace(/\n/g, '<br>') + '</p>'; }).join('');
      var one = out.match(/^<p>([\s\S]*)<\/p>$/); if (one && one[1].indexOf('<p>') < 0) out = one[1];
      document.execCommand('insertHTML', false, out); changed();
    };
    b.ondrop = function (e) { e.preventDefault(); };
  }

  function preview() {
    pull(); var d = clone(db), p = clone(ed.p); p.slug = p.slug || 'preview'; p.title_de = p.title_de || (p.title_en ? '' : 'Untitled');
    d.posts = [p].concat(d.posts.filter(function (x) { return x.slug !== p.slug; }));
    var s = JSON.stringify(d); Object.keys(local).forEach(function (k) { s = s.split(k).join(local[k]); });
    try { sessionStorage.setItem('ub-admin-preview', s); } catch (e) { toast('The preview could not be opened.', true); return; }
    dialog.innerHTML = '<div class="pv"><div class="pv-bar"><b>Preview</b><span class="grow"></span><button class="btn" data-no>Close preview</button></div><iframe title="Preview of the post" src="../?admin-preview=1&post=' + encodeURIComponent(p.slug) + '&lang=' + ed.lang + '"></iframe></div>';
    dialog.classList.add('wide'); dialog.showModal();
    function end() { dialog.classList.remove('wide'); dialog.innerHTML = ''; dialog.close(); try { sessionStorage.removeItem('ub-admin-preview'); } catch (e) { } }
    $('[data-no]', dialog).onclick = end; dialog.oncancel = function (e) { e.preventDefault(); end(); };
  }

  function store(status) {
    pull(); var p = clone(ed.p), old = ed.old, my = ed;
    FIELDS.forEach(function (k) { p[k] = String(p[k]).trim(); });
    if (!p.title_de && !p.title_en) { toast('Please add a title first.', true); $('#title').focus(); return; }
    if (p.video_url && !isVideo(p.video_url)) { toast('Please check the video link.', true); $('#video').focus(); return; }
    if (!p.date) p.date = today();
    p.status = status;
    var text = JSON.stringify(p), photos = ed.photos.filter(function (f) { return text.indexOf(f.path) >= 0; }), force = false;
    function run() {
      document.body.classList.add('busy'); toast(status === 'draft' ? 'Saving draft …' : 'Publishing …', false, true);
      return save((old ? 'Update: ' : status === 'draft' ? 'Draft: ' : 'Publish: ') + title(p), function (d) {
        if (old) {
          var i = d.posts.findIndex(function (x) { return x.slug === old.slug; });
          if (!force && (i < 0 || FIELDS.some(function (k) { return (d.posts[i][k] || '') !== (old[k] || ''); }))) throw fail('changed', 'stale');
          if (i < 0) d.posts.unshift(p); else d.posts[i] = Object.assign({}, d.posts[i], p);
        } else {
          var s = slugify(p.title_de || p.title_en) || 'post', n = 1; p.slug = s; while (bySlug(d, p.slug)) p.slug = s + '-' + (++n);
          d.posts.unshift(p);
        }
      }, photos).then(function (d) { my.dirty = false; vHome(); if (status === 'draft') toast('Draft saved. Visitors cannot see it on the blog.'); else live(d.updated, old && !isDraft(old) ? 'Changes saved.' : 'Published.'); })
        .catch(function (e) {
          if (e.status !== 'stale') { toast(e.message, true); return; }
          toastEl.className = '';
          return ask({ title: 'This post was changed meanwhile', text: 'Someone edited or deleted it after you opened it. Do you want to replace that with your version?', yes: 'Use my version', danger: true }).then(function (y) { if (y) { force = true; return run(); } });
        }).then(function () { document.body.classList.remove('busy'); });
    }
    run();
  }

  /* ---------- start ---------- */
  token = readKey();
  if (token) loadDb().then(function (d) { db = d; vHome(); }).catch(function (e) { if (e.status === 401) dropKey(); vLogin(e.message); });
  else vLogin();
})();
