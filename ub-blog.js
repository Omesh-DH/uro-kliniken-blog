/* URO Kliniken Blog — runtime
   Renders the whole blog into <div id="ub-blog"></div> from a Google Sheet (or inline data):
   home with featured slider and article list, categories, search, article pages, author pages,
   imprint/privacy, German/English, cookie consent. Configure with window.UB_CONFIG. */
(function () {
  'use strict';
  if (window.__ubLoaded) return; window.__ubLoaded = true;

  var CFG = Object.assign({
    sheetUrl: '',
    tabs: { settings: '', posts: '', categories: '', authors: '', clinics: '' },
    path: '',                // URL path of the blog page; empty = current page
    defaultLang: 'de',
    perPage: 8,
    showDrafts: false,       // true shows posts with status "draft" (marked), for proofreading
    cookieBanner: true,
    cookieWall: false,       // true: one "Accept" button that every visitor has to click before using the blog
    statistics: false,
    askBeforeVideo: true,
    logoSvg: '',
    preview: false,
    cacheMinutes: 5,
    data: null,
    dataUrl: ''              // JSON file with all content (written by the admin panel)
  }, window.UB_CONFIG || {});

  // The admin panel shows unsaved posts in a frame: content then comes from this browser tab, not from the server
  var ADMIN_PREVIEW = false;
  if (/[?&]admin-preview=1/.test(location.search) && window.parent !== window) {
    try { var pv = JSON.parse(sessionStorage.getItem('ub-admin-preview') || 'null'); if (pv) { ADMIN_PREVIEW = true; CFG.data = pv; CFG.showDrafts = true; CFG.cookieBanner = false; } } catch (e) { }
  }

  var UI = {
    blog: ['Blog', 'Blog'], all: ['Alle', 'All'], search: ['Suche …', 'Search …'], searchFor: ['Suche', 'Search'],
    read: ['Weiterlesen', 'Read more'], readUp: ['Weiterlesen', 'Read more'], next: ['Nächster', 'Next'], prev: ['Vorheriger', 'Previous'],
    none: ['Keine Beiträge gefunden.', 'No posts found.'], book: ['Termin buchen', 'Book appointment'], site: ['Zur Website', 'Website'],
    share: ['Teilen:', 'Share:'], copied: ['Link kopiert', 'Link copied'], copy: ['Link kopieren', 'Copy link'],
    toc: ['Auf einen Blick', 'At a glance'], sources: ['Quellen', 'Sources'], more: ['Weitere Artikel', 'More articles'],
    about: ['Über uns', 'About us'], minutes: ['Min. Lesezeit', 'min read'], video: ['Video', 'Video'], by: ['von', 'by'],
    author: ['Autor', 'Author'], postsBy: ['Beiträge von', 'Posts by'], imprint: ['Impressum', 'Imprint'], privacy: ['Datenschutz', 'Privacy'],
    cookies: ['Cookie-Einstellungen', 'Cookie settings'], back: ['Zurück zum Blog', 'Back to the blog'], draft: ['Entwurf', 'Draft'],
    choose: ['Standort wählen', 'Choose a location'], chooseText: ['Wählen Sie die Praxis, in der Sie einen Termin buchen möchten.', 'Choose the practice where you would like to book.'],
    close: ['Schließen', 'Close'], call: ['Tel.', 'Phone'], play: ['Video abspielen', 'Play video'], remember: ['Externe Medien künftig immer laden', 'Always load external media'],
    consent_youtube: ['Dieses Video wird von YouTube bereitgestellt. Beim Abspielen werden Daten an YouTube (Google) übertragen.', 'This video is provided by YouTube. Playing it sends data to YouTube (Google).'],
    consent_facebook: ['Dieses Video wird von Facebook bereitgestellt. Beim Abspielen werden Daten an Meta übertragen.', 'This video is provided by Facebook. Playing it sends data to Meta.'],
    on_youtube: ['Auf YouTube ansehen', 'Watch on YouTube'],
    blocked: ['Diese Vorschau darf keine Videos von anderen Seiten einbetten. Auf Ihrer Website läuft das Video direkt hier.', 'This preview may not embed videos from other sites. On your website the video plays right here.'], on_facebook: ['Auf Facebook ansehen', 'Watch on Facebook'],
    ccTitle: ['Wir respektieren Ihre Privatsphäre', 'We respect your privacy'],
    ccText: ['Technisch notwendige Speicherungen verwenden wir immer. Externe Medien (YouTube- und Facebook-Videos) laden wir nur mit Ihrer Einwilligung. Sie können Ihre Auswahl jederzeit unter „Cookie-Einstellungen“ ändern. Details in der', 'We always use technically necessary storage. External media (YouTube and Facebook videos) only load with your consent. You can change your choice at any time under "Cookie settings". Details in our'],
    ccTextStats: ['Technisch notwendige Speicherungen verwenden wir immer. Optionale Dienste (externe Medien wie YouTube und Facebook sowie Statistik) nutzen wir nur mit Ihrer Einwilligung. Sie können Ihre Auswahl jederzeit unter „Cookie-Einstellungen“ ändern. Details in der', 'We always use technically necessary storage. Optional services (external media such as YouTube and Facebook, and statistics) are only used with your consent. You can change your choice at any time under "Cookie settings". Details in our'],
    wallTitle: ['Cookies auf diesem Blog', 'Cookies on this blog'],
    wallText: ['Wir verwenden Cookies und ähnliche Speicherungen sowie externe Medien: Videos und Vorschaubilder kommen von YouTube und Facebook. Dabei werden Daten wie Ihre IP-Adresse an Google und Meta übertragen. Um den Blog zu nutzen, akzeptieren Sie dies bitte. Sie können Ihre Zustimmung jederzeit unter „Cookie-Einstellungen“ widerrufen.', 'We use cookies and similar storage as well as external media: videos and thumbnails come from YouTube and Facebook. Data such as your IP address is sent to Google and Meta. Please accept this to use the blog. You can withdraw your consent at any time under "Cookie settings".'],
    wallOk: ['Cookies akzeptieren', 'Accept cookies'], wallSet: ['Sie haben Cookies und externe Medien akzeptiert. Wenn Sie dies widerrufen, können Sie den Blog erst nach erneuter Zustimmung wieder nutzen.', 'You have accepted cookies and external media. If you withdraw this, you can only use the blog again after accepting once more.'],
    wallKeep: ['Beibehalten', 'Keep'], wallUndo: ['Widerrufen', 'Withdraw'],
    ccPrivacy: ['Datenschutzerklärung', 'privacy policy'], ccNec: ['Notwendig', 'Necessary'], ccNecT: ['Ihre Sprach- und Cookie-Auswahl. Immer aktiv.', 'Your language and cookie choice. Always on.'],
    ccMedia: ['Externe Medien', 'External media'], ccMediaT: ['YouTube- und Facebook-Videos mit Vorschaubildern. Dabei werden Daten an Google bzw. Meta übertragen.', 'YouTube and Facebook videos with thumbnails. Data is sent to Google or Meta.'],
    ccStats: ['Statistik', 'Statistics'], ccStatsT: ['Anonyme Auswertung der Nutzung, um den Blog zu verbessern.', 'Anonymous analysis of use to improve the blog.'],
    ccNone: ['Nur notwendige', 'Necessary only'], ccAll: ['Alle akzeptieren', 'Accept all'], ccSettings: ['Einstellungen', 'Settings'], ccSave: ['Auswahl speichern', 'Save selection'], always: ['Immer aktiv', 'Always on']
  };

  /* ---------- helpers ---------- */
  var lang = pickLang(), D = { settings: {}, posts: [], cats: [], authors: [], clinics: [] }, root = null;
  function pickLang() {
    var q = new URLSearchParams(location.search).get('lang'); if (q === 'de' || q === 'en') return q;
    try { var s = localStorage.getItem('ub-lang'); if (s === 'de' || s === 'en') return s; } catch (e) { }
    return CFG.defaultLang === 'en' ? 'en' : 'de';
  }
  function u(k) { return (UI[k] || [k, k])[lang === 'en' ? 1 : 0]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safe(x) { x = String(x || '').trim(); return /^https:\/\//i.test(x) ? x : ''; }
  function safeImg(x) { x = String(x || '').trim(); return /^https:\/\//i.test(x) || (ADMIN_PREVIEW && /^blob:/.test(x)) || /^[\w][\w\-\/]*\.(jpe?g|png|webp|gif|svg)$/i.test(x) ? x : ''; }
  function safeLink(x) { x = String(x || '').trim(); return /^(https:\/\/|mailto:|tel:|#|\?|\/)/i.test(x) ? x : ''; }
  function raw(k) { var r = D.settings[k]; if (!r) return ''; return (lang === 'en' ? (r.en || r.de) : (r.de || r.en)) || ''; }
  function S(k, label) { var v = raw(k); return v ? esc(v) : (label ? '<span class="ub-ph">' + esc(label) + '</span>' : ''); }
  function F(r, f) { if (!r) return ''; return r[f + '_' + lang] || r[f + '_' + (lang === 'en' ? 'de' : 'en')] || r[f] || ''; }
  function list(s) { return String(s || '').split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function slugify(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80); }
  function find(arr, slug) { slug = String(slug || '').toLowerCase(); for (var i = 0; i < arr.length; i++) if (String(arr[i].slug).toLowerCase() === slug) return arr[i]; return null; }
  function parseDate(s) { var m = String(s || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/) || String(s || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (!m) return null; return m[1].length === 4 ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(+m[3], +m[2] - 1, +m[1]); }
  function fmtDate(s) {
    var d = parseDate(s); if (!d) return '';
    if (lang === 'en') return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return d.toLocaleDateString('de-DE', { weekday: 'long' }) + ', ' + d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear();
  }
  function minutes(p) { var w = (F(p, 'body') + ' ' + F(p, 'lead')).split(/\s+/).filter(Boolean).length; return Math.max(1, Math.round(w / 200)); }
  var MARK = function () { return CFG.logoSvg ? '<span class="mk" aria-hidden="true">' + CFG.logoSvg + '</span>' : ''; };
  var ICON = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"/></svg>',
    fb: '<svg viewBox="0 0 24 24"><path d="M14 8h3V4h-3c-2.8 0-4 1.8-4 4.2V10H7v4h3v8h4v-8h3l1-4h-4V8.6c0-.4.3-.6.6-.6z"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.3l4.4 5.9zm-1.1 16.2h1.7L7.4 4.7H5.5z"/></svg>',
    li: '<svg viewBox="0 0 24 24"><path d="M6.9 8.8H3.3V21h3.6zM5.1 3a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2zM21 13.6c0-3.4-1.8-5-4.3-5a3.7 3.7 0 0 0-3.3 1.8V8.8H9.9V21h3.6v-6.1c0-1.6.3-3.1 2.3-3.1s2 1.8 2 3.2v6H21z"/></svg>',
    wa: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15l-1.4 5 5.2-1.4A10 10 0 1 0 12 2zm5.8 14.1c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5.1-4.5-.1-.2-1.2-1.6-1.2-3.1S6.7 7 7 6.7c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.5 1.9 1 .9 1.9 1.2 2.2 1.3.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.4z"/></svg>',
    cp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    cookie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M21 12.3A9 9 0 1 1 11.7 3a3 3 0 0 0 3.6 3.6 3 3 0 0 0 3.4 3.4A3 3 0 0 0 21 12.3z"/><circle cx="8.5" cy="10.5" r="1"/><circle cx="12" cy="15.5" r="1"/><circle cx="15.5" cy="12.5" r=".6"/></svg>'
  };

  /* ---------- routing ---------- */
  function route() {
    var r = { post: '', cat: '', author: '', page: '', q: '', p: 1 };
    if (CFG.preview) {
      var h = decodeURIComponent(location.hash.slice(1)); var parts = h.split('--'); var k = parts[0], v = parts.slice(1).join('--');
      if (k === 'post') r.post = v; else if (k === 'cat') r.cat = v; else if (k === 'author') r.author = v; else if (k === 'page') r.page = v; else if (k === 'search') r.q = v; else if (k === 'p') r.p = +v || 1;
      return r;
    }
    var s = new URLSearchParams(location.search);
    ['post', 'cat', 'author', 'page', 'q'].forEach(function (k) { r[k] = s.get(k) || ''; }); r.p = +(s.get('p') || 1) || 1;
    return r;
  }
  function link(o) {
    o = o || {};
    if (CFG.preview) {
      if (o.post) return '#post--' + encodeURIComponent(o.post);
      if (o.cat) return '#cat--' + encodeURIComponent(o.cat) + (o.p > 1 ? '' : '');
      if (o.author) return '#author--' + encodeURIComponent(o.author);
      if (o.page) return '#page--' + encodeURIComponent(o.page);
      if (o.q) return '#search--' + encodeURIComponent(o.q);
      if (o.p > 1) return '#p--' + o.p;
      return '#';
    }
    var q = [];
    ['post', 'cat', 'author', 'page', 'q'].forEach(function (k) { if (o[k]) q.push(k + '=' + encodeURIComponent(o[k])); });
    if (o.p > 1) q.push('p=' + o.p);
    if (lang !== (CFG.defaultLang || 'de')) q.push('lang=' + lang);
    return (CFG.path || location.pathname) + (q.length ? '?' + q.join('&') : '');
  }

  /* ---------- posts ---------- */
  function parseVideo(url) {
    url = String(url || '').trim(); var m;
    if ((m = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/))) return { platform: 'youtube', id: m[1], vertical: /\/shorts\//.test(url), url: url };
    if (/^https:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.watch)\//i.test(url)) return { platform: 'facebook', id: url, vertical: /\/reel\//.test(url), url: url };
    return null;
  }
  function visible(p) { var s = String(p.status || '').toLowerCase(); var draft = /^(draft|entwurf)/.test(s); return !/^(hidden|versteckt|archiv)/.test(s) && (!draft || CFG.showDrafts); }
  function posts() { return D.posts.filter(visible); }
  function catName(slug) { var c = find(D.cats, slug); return c ? F(c, 'name') : slug; }
  function media(p, hero) {
    var img = safeImg(p.image_url), v = p.__v, inner;
    if (!img && v && v.platform === 'youtube' && extOK()) img = 'https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg';
    if (!img && v && v.platform === 'facebook' && extOK() && fbThumbs[v.url]) img = fbThumbs[v.url];
    inner = img ? '<img src="' + esc(img) + '" alt="" loading="lazy" onerror="this.remove()">' : '';
    var cover = '<div class="ub-cover ' + (v ? 'vid' : 'c-' + esc(p.category || 'x')) + '">' + (v ? '<span class="play"></span>' : MARK()) + '</div>';
    return cover + inner + (v && img && !hero ? '<span class="pl"></span>' : '') + (v ? '<span class="badge">' + (v.vertical ? 'Shorts' : u('video')) + '</span>' : '');
  }
  function card(p) {
    return '<a class="ub-card" href="' + esc(link({ post: p.slug })) + '"><div class="ub-media">' + media(p) + '</div><div class="body">' +
      '<div class="ub-meta"><span class="cat">' + esc(catName(p.category)) + (/^(draft|entwurf)/i.test(p.status || '') ? '<span class="ub-draft">' + esc(u('draft')) + '</span>' : '') + '</span><span>' + esc(fmtDate(p.date)) + '</span></div>' +
      '<h2>' + esc(F(p, 'title')) + '</h2>' + (F(p, 'lead') ? '<p>' + esc(F(p, 'lead')) + '</p>' : '') + '<span class="ub-more">' + esc(u('read')) + '</span></div></a>';
  }

  /* ---------- Markdown-light for article bodies ---------- */
  function inline(s) {
    var parts = String(s).split('`');
    if (parts.length > 2) return parts.map(function (x, k) { return k % 2 ? '<code>' + esc(x) + '</code>' : inline(x); }).join('');
    s = esc(s);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>');
    s = s.replace(/\[\^?(\d{1,3})\]/g, '<sup>$1</sup>');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, url) { var h = safeLink(url.replace(/&amp;/g, '&')); return h ? '<a href="' + esc(h) + '"' + (/^https/.test(h) ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>' : t; });
    return s;
  }
  function md(text, toc) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), out = [], i = 0, para = [];
    function flush() { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } }
    while (i < lines.length) {
      var l = lines[i], t = l.trim(), m;
      if (!t) { flush(); i++; continue; }
      if ((m = t.match(/^(#{2,3})\s+(.+)$/))) {
        flush(); var lvl = m[1].length, id = slugify(m[2]) || 'h' + i;
        if (toc) toc.push({ lvl: lvl, id: id, text: m[2].replace(/\*\*/g, '') });
        out.push('<h' + lvl + ' id="' + id + '">' + inline(m[2]) + '</h' + lvl + '>'); i++; continue;
      }
      if ((m = t.match(/^\[\[video\s+(\S+)\]\]$/i))) { flush(); var v = parseVideo(m[1]); if (v) out.push(player(v, '')); i++; continue; }
      if ((m = t.match(/^!\[([^\]]*)\]\((\S+)\)$/))) { flush(); var src = safeImg(m[2]); if (src) out.push('<figure><img src="' + esc(src) + '" alt="' + esc(m[1]) + '" loading="lazy">' + (m[1] ? '<figcaption>' + esc(m[1]) + '</figcaption>' : '') + '</figure>'); i++; continue; }
      if (/^>/.test(t)) {
        flush(); var box = []; while (i < lines.length && /^>/.test(lines[i].trim())) { box.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
        var title = ''; if (/^\*\*.+\*\*$/.test(box[0] || '')) title = box.shift().replace(/\*\*/g, '');
        out.push('<div class="ub-box">' + (title ? '<b class="t">' + esc(title) + '</b>' : '') + md(box.join('\n')) + '</div>'); continue;
      }
      if (/^([-*•]\s+|\d+[.)]\s+)/.test(t)) {
        flush(); var ordered = /^\d/.test(t), items = [];
        while (i < lines.length && /^([-*•]\s+|\d+[.)]\s+)/.test(lines[i].trim())) { items.push('<li>' + inline(lines[i].trim().replace(/^([-*•]\s+|\d+[.)]\s+)/, '')) + '</li>'); i++; }
        out.push((ordered ? '<ol>' : '<ul>') + items.join('') + (ordered ? '</ol>' : '</ul>')); continue;
      }
      if (/^-{3,}$/.test(t)) { flush(); out.push('<hr>'); i++; continue; }
      para.push(t); i++;
    }
    flush();
    return out.join('');
  }
  function tocHtml(toc) {
    var h2 = toc.filter(function (x) { return x.lvl === 2; }); if (h2.length < 2) return '';
    var html = '<nav class="ub-toc" aria-label="' + esc(u('toc')) + '"><h2>' + esc(u('toc')) + '</h2><ol>', open = false;
    toc.forEach(function (x, k) {
      if (x.lvl === 2) { if (open) { html += '</ol>'; open = false; } html += (k ? '</li>' : '') + '<li><a href="#' + x.id + '" data-jump="' + x.id + '">' + esc(x.text) + '</a>'; }
      else { if (!open) { html += '<ol>'; open = true; } html += '<li><a href="#' + x.id + '" data-jump="' + x.id + '">' + esc(x.text) + '</a></li>'; }
    });
    return html + (open ? '</ol>' : '') + '</li></ol></nav>';
  }

  /* ---------- video player with consent ---------- */
  var ORIGIN = /^https?:/.test(location.origin) ? location.origin : '';
  var framesBlocked = false; // set when this page's host forbids embedded players (e.g. a sandboxed preview)
  function embedUrl(v, auto) { return v.platform === 'youtube' ? 'https://www.youtube-nocookie.com/embed/' + v.id + '?rel=0&playsinline=1&modestbranding=1' + (auto ? '&autoplay=1' : '') + (ORIGIN ? '&origin=' + encodeURIComponent(ORIGIN) : '') : 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(v.url) + '&show_text=false&width=1280' + (auto ? '&autoplay=true' : ''); }
  function frame(v, auto) { return framesBlocked ? blockedHtml(v) : '<iframe src="' + esc(embedUrl(v, auto)) + '" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="Video" loading="lazy"></iframe>'; }
  function blockedHtml(v) {
    return '<div class="ub-cover">' + MARK() + '</div><div class="ub-consent"><div><p>' + esc(u('blocked')) + '</p><a class="ub-btn ghost-light" href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(u('on_' + v.platform)) + ' ↗</a></div></div>';
  }
  // If the host page blocks the player, show a calm fallback instead of the browser's error page
  document.addEventListener('securitypolicyviolation', function (e) {
    if (!/youtube|facebook/i.test(e.blockedURI || '') ) return;
    framesBlocked = true;
    document.querySelectorAll('#ub-blog .ub-player').forEach(function (p) { var v = parseVideo(p.getAttribute('data-video')); if (v && p.querySelector('iframe')) p.innerHTML = blockedHtml(v); });
  });
  function player(v, cls) {
    var ok = mediaOK() || !CFG.askBeforeVideo;
    return '<div class="ub-media ' + (v.vertical ? 'ub-vert' : 'ub-hero vid') + ' ' + (cls || '') + '"><div class="ub-player" data-video="' + esc(v.url) + '">' + (ok ? frame(v) :
      '<div class="ub-cover">' + MARK() + '</div><div class="ub-consent"><div><p>' + esc(u('consent_' + v.platform)) + '</p><button class="ub-btn ghost-light" data-playnow>' + esc(u('play')) + '</button><br><label><input type="checkbox" data-remember> ' + esc(u('remember')) + '</label></div></div>') + '</div></div>';
  }

  /* ---------- layout pieces ---------- */
  function header() {
    var logo = safeImg(raw('logo_url'));
    return '<header class="ub-header"><div class="ub-wrap"><a class="ub-logo" href="' + esc(link({})) + '">' + (logo ? '<img src="' + esc(logo) + '" alt="' + esc(raw('site_name')) + '">' : MARK() + '<span>' + S('site_name', 'Name') + '</span>') + '</a>' +
      '<div class="ub-lang" role="group" aria-label="Sprache / Language"><button data-lang="de" aria-pressed="' + (lang === 'de') + '">DE</button><button data-lang="en" aria-pressed="' + (lang === 'en') + '">EN</button></div>' +
      (safe(raw('website_url')) ? '<a class="ub-btn ub-site" href="' + esc(safe(raw('website_url'))) + '">' + esc(u('site')) + '</a>' : '') +
      '<button class="ub-btn solid" data-book>' + esc(u('book')) + '</button></div></header>';
  }
  function masthead(r, crumb) {
    return '<section class="ub-mast"><div class="ub-wrap"><h1 class="ub-title"><a href="' + esc(link({})) + '">' + S('blog_title', 'Blog') + '</a>' + (crumb || '') + '</h1>' + (raw('blog_tagline') && !crumb ? '<p class="ub-tag">' + S('blog_tagline') + '</p>' : '') + '</div></section>';
  }
  function slider() {
    var all = posts(), feat = all.filter(function (p) { return /^(j|y|1|x|true)/i.test(p.featured || ''); });
    var arr = feat.concat(all.filter(function (p) { return feat.indexOf(p) < 0 && !/^(draft|entwurf)/i.test(p.status || ''); })).slice(0, 6); if (arr.length < 2) return '';
    return '<section class="ub-slider" aria-roledescription="carousel"><div class="ub-track" data-track>' + arr.map(function (p, k) {
      return '<a class="ub-slide' + (k ? ' dim' : '') + '" href="' + esc(link({ post: p.slug })) + '"><span class="bg ub-media">' + media(p, true) + '</span><span class="in"><span class="k">' + esc(catName(p.category)) + '</span><h3>' + esc(F(p, 'title')) + '</h3><span class="ub-btn ghost-light">' + esc(u('readUp')) + '</span></span></a>';
    }).join('') + '</div><button class="ub-arrow prev" data-slide="-1" aria-label="' + esc(u('prev')) + '">' + ICON.prev + '</button><button class="ub-arrow next" data-slide="1" aria-label="' + esc(u('next')) + '">' + ICON.next + '</button></section>';
  }
  function listing(arr, r) {
    var per = CFG.perPage, pages = Math.max(1, Math.ceil(arr.length / per)), p = Math.min(r.p, pages), slice = arr.slice((p - 1) * per, p * per);
    var base = { cat: r.cat, q: r.q, author: r.author };
    return '<section class="ub-floor"><div class="ub-wrap"><div class="ub-list">' + (slice.length ? slice.map(card).join('') : '<div class="ub-empty">' + esc(u('none')) + '</div>') + '</div>' +
      (pages > 1 ? '<div class="ub-pager">' + (p > 1 ? '<a class="ub-btn" href="' + esc(link(Object.assign({}, base, { p: p - 1 }))) + '">' + esc(u('prev')) + '</a>' : '') + (p < pages ? '<a class="ub-btn" href="' + esc(link(Object.assign({}, base, { p: p + 1 }))) + '">' + esc(u('next')) + '</a>' : '') + '</div>' : '') +
      '</div></section>';
  }
  function about() {
    var cl = D.clinics.slice().sort(function (a, b) { return (+a.order || 99) - (+b.order || 99); });
    if (!raw('about_text') && !cl.length) return '';
    return '<section class="ub-about"><div class="ub-wrap"><h2 class="ub-sec-h">' + (raw('about_title') ? S('about_title') : esc(u('about'))) + '</h2>' + (raw('about_text') ? '<div class="txt">' + S('about_text') + '</div>' : '') +
      (cl.length ? '<div class="ub-clinics">' + cl.map(function (c) {
        return '<div class="ub-clinic"><span class="city">' + esc(c.city || '') + '</span><b>' + esc(F(c, 'name')) + '</b><span>' + esc(c.address || '') + '</span>' + (c.phone ? '<span>' + esc(u('call')) + ' ' + esc(c.phone) + '</span>' : '') + (F(c, 'note') ? '<span>' + esc(F(c, 'note')) + '</span>' : '') +
          (safe(c.booking_url) ? '<a class="ub-btn" href="' + esc(safe(c.booking_url)) + '" target="_blank" rel="noopener">' + esc(u('book')) + '</a>' : '') + '</div>';
      }).join('') + '</div>' : '') + '</div></section>';
  }
  function footer() {
    var soc = [['social_youtube', 'YouTube'], ['social_facebook', 'Facebook'], ['social_instagram', 'Instagram']].filter(function (s) { return safe(raw(s[0])); }).map(function (s) { return '<a href="' + esc(safe(raw(s[0]))) + '" target="_blank" rel="noopener">' + s[1] + '</a>'; }).join('');
    return '<footer class="ub-footer"><div class="ub-wrap"><span>© ' + new Date().getFullYear() + ' ' + S('site_name') + '</span>' + (safe(raw('website_url')) ? '<a href="' + esc(safe(raw('website_url'))) + '">' + esc(u('site')) + '</a>' : '') + soc +
      '<a href="' + esc(link({ page: 'imprint' })) + '">' + esc(u('imprint')) + '</a><a href="' + esc(link({ page: 'privacy' })) + '">' + esc(u('privacy')) + '</a>' + (CFG.cookieBanner ? '<button data-cookies>' + esc(u('cookies')) + '</button>' : '') + '</div></footer>' +
      (CFG.cookieBanner ? '<button class="ub-ccfab" data-cookies aria-label="' + esc(u('cookies')) + '" title="' + esc(u('cookies')) + '">' + ICON.cookie + '</button>' : '');
  }

  /* ---------- views ---------- */
  function vHome(r) {
    var arr = posts(), crumb = '';
    if (r.cat) { arr = arr.filter(function (p) { return String(p.category).toLowerCase() === r.cat.toLowerCase(); }); crumb = '<a class="crumb" href="' + esc(link({ cat: r.cat })) + '">' + esc(catName(r.cat)) + '</a>'; }
    if (r.q) { var q = r.q.toLowerCase(); arr = arr.filter(function (p) { return [p.title_de, p.title_en, p.lead_de, p.lead_en, p.body_de, p.body_en, catName(p.category)].join(' ').toLowerCase().indexOf(q) >= 0; }); crumb = '<span class="crumb" style="text-decoration:none">' + esc(u('searchFor')) + ': „' + esc(r.q) + '“</span>'; }
    return masthead(r, crumb) + (!r.cat && !r.q && r.p === 1 ? slider() : '') + listing(arr, r) + about();
  }
  function vPost(r) {
    var p = find(posts(), r.post); if (!p) return vHome({ p: 1, cat: '', q: '' });
    var a = find(D.authors, p.author), toc = [], body = md(F(p, 'body'), toc), v = p.__v;
    var url = CFG.preview ? location.href : location.origin + link({ post: p.slug }), title = F(p, 'title');
    var share = '<div class="ub-share"><span>' + esc(u('share')) + '</span>' +
      '<a class="fb" href="https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url) + '" target="_blank" rel="noopener" aria-label="Facebook">' + ICON.fb + '</a>' +
      '<a class="x" href="https://twitter.com/intent/tweet?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(title) + '" target="_blank" rel="noopener" aria-label="X">' + ICON.x + '</a>' +
      '<a class="li" href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url) + '" target="_blank" rel="noopener" aria-label="LinkedIn">' + ICON.li + '</a>' +
      '<a class="wa" href="https://wa.me/?text=' + encodeURIComponent(title + ' ' + url) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + ICON.wa + '</a>' +
      '<button class="cp" data-copy="' + esc(url) + '" aria-label="' + esc(u('copy')) + '">' + ICON.cp + '</button><span class="done" aria-live="polite"></span></div>';
    var src = list(F(p, 'sources').replace(/\n/g, ';')).length ? String(F(p, 'sources')).split('\n').map(function (x) { return x.trim(); }).filter(Boolean) : [];
    var related = posts().filter(function (x) { return x !== p && x.category === p.category; }).concat(posts().filter(function (x) { return x !== p && x.category !== p.category; })).slice(0, 3);
    var heroImg = safeImg(p.image_url);
    var cta = '<aside class="ub-cta"><h2>' + S('cta_title', 'CTA') + '</h2>' + (raw('cta_text') ? '<p>' + S('cta_text') + '</p>' : '') + '<div class="row"><button class="ub-btn solid" data-book>' + ICON.cal + esc(u('book')) + '</button>' + (safe(raw('website_url')) ? '<a class="ub-btn" href="' + esc(safe(raw('website_url'))) + '">' + esc(u('site')) + '</a>' : '') + '</div></aside>';
    setMeta(title + ' – ' + (raw('blog_title') || 'Blog'), F(p, 'lead'), p, a);
    return masthead(r, '<a class="crumb" href="' + esc(link({ cat: p.category })) + '">' + esc(catName(p.category)) + '</a>') +
      '<article class="ub-article"><div class="ub-wrap"><div class="ub-col">' +
      '<h1 class="ub-h1">' + esc(title) + '</h1><p class="ub-by">' + (a ? '<a href="' + esc(link({ author: a.slug })) + '">' + esc(a.name) + '</a> – ' : '') + esc(fmtDate(p.date)) + ' · ' + minutes(p) + ' ' + esc(u('minutes')) + '</p>' +
      (v ? player(v, '') : (heroImg ? '<div class="ub-media ub-hero"><img src="' + esc(heroImg) + '" alt=""></div>' : '')) +
      share + (F(p, 'lead') ? '<p class="ub-lead">' + esc(F(p, 'lead')) + '</p>' : '') + tocHtml(toc) + '<div class="ub-body">' + body + '</div>' +
      (src.length ? '<div class="ub-sources"><b>' + esc(u('sources')) + '</b><ol>' + src.map(function (s) { return '<li>' + inline(s.replace(/^\d+[.)]\s*/, '')) + '</li>'; }).join('') + '</ol></div>' : '') +
      cta + (a ? '<div class="ub-author"><span class="ph">' + (safeImg(a.photo_url) ? '<img src="' + esc(safeImg(a.photo_url)) + '" alt="">' : '') + '</span><div><b>' + esc(a.name) + '</b><span>' + esc(F(a, 'role')) + '</span></div></div>' : '') +
      (v ? '<p><a class="ub-more" href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(u('on_' + v.platform)) + ' ↗</a></p>' : '') +
      '</div></div></article>' +
      (related.length ? '<section class="ub-floor"><div class="ub-wrap"><h2 class="ub-sec-h">' + esc(u('more')) + '</h2><div class="ub-list">' + related.map(card).join('') + '</div></div></section>' : '') + about();
  }
  function vAuthor(r) {
    var a = find(D.authors, r.author); if (!a) return vHome({ p: 1, cat: '', q: '' });
    var arr = posts().filter(function (p) { return String(p.author).toLowerCase() === String(a.slug).toLowerCase(); });
    return masthead(r, '<span class="crumb" style="text-decoration:none">' + esc(u('author')) + '</span>') +
      '<section><div class="ub-wrap"><div class="ub-authorhead"><span class="ph">' + (safeImg(a.photo_url) ? '<img src="' + esc(safeImg(a.photo_url)) + '" alt="">' : '') + '</span><div><h2 class="ub-h1" style="margin:0">' + esc(a.name) + '</h2><p style="margin:4px 0 8px">' + esc(F(a, 'role')) + '</p></div></div>' +
      (F(a, 'bio') ? '<div class="ub-prose" style="padding-top:0">' + esc(F(a, 'bio')) + '</div>' : '') + '</div></section>' +
      '<section class="ub-floor"><div class="ub-wrap"><h2 class="ub-sec-h">' + esc(u('postsBy')) + ' ' + esc(a.name) + '</h2><div class="ub-list">' + (arr.length ? arr.map(card).join('') : '<div class="ub-empty">' + esc(u('none')) + '</div>') + '</div></div></section>' + about();
  }
  function vPage(r) {
    var key = r.page === 'privacy' ? 'privacy_text' : 'imprint_text';
    return masthead(r, '<span class="crumb" style="text-decoration:none">' + esc(u(r.page === 'privacy' ? 'privacy' : 'imprint')) + '</span>') + '<section><div class="ub-wrap"><div class="ub-prose">' + (raw(key) ? S(key) : '') + '</div></div></section>';
  }
  function setMeta(t, desc, p, a) {
    document.title = t;
    var m = document.querySelector('meta[name="description"]'); if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); } m.content = String(desc || '').slice(0, 160);
    var j = document.getElementById('ub-ld'); if (!j) { j = document.createElement('script'); j.type = 'application/ld+json'; j.id = 'ub-ld'; document.head.appendChild(j); }
    var d = parseDate(p.date);
    j.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: F(p, 'title'), description: F(p, 'lead'), datePublished: d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : undefined, author: a ? { '@type': 'Person', name: a.name } : undefined, inLanguage: lang, image: safe(p.image_url) || undefined }).replace(/</g, '\\u003c');
  }

  function render() {
    var r = route(), body;
    if (r.post) body = vPost(r); else if (r.author) body = vAuthor(r); else if (r.page) body = vPage(r); else body = vHome(r);
    if (!r.post) { document.title = (raw('blog_title') || 'Blog') + (raw('site_name') ? ' | ' + raw('site_name') : ''); }
    document.documentElement.lang = lang;
    root.innerHTML = header() + '<main>' + body + '</main>' + footer();
    initSlider();
  }
  function initSlider() {
    var tr = root.querySelector('[data-track]'); if (!tr) return;
    var ticking = false;
    function mark() { ticking = false; var mid = tr.scrollLeft + tr.clientWidth / 2; var best = null, bd = 1e9; tr.querySelectorAll('.ub-slide').forEach(function (s) { var c = s.offsetLeft + s.offsetWidth / 2, d = Math.abs(c - mid); if (d < bd) { bd = d; best = s; } }); tr.querySelectorAll('.ub-slide').forEach(function (s) { s.classList.toggle('dim', s !== best); }); }
    tr.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(mark); } }, { passive: true });
    mark();
  }

  /* ---------- consent ---------- */
  var CKEY = 'cg-consent-v1', consent = null, fbThumbs = {};
  try { consent = JSON.parse(localStorage.getItem(CKEY) || 'null'); } catch (e) { }
  try { fbThumbs = JSON.parse(localStorage.getItem('cg-fbthumbs') || '{}'); } catch (e) { }
  function mediaOK() { return !!(consent && consent.media); }
  function extOK() { return !CFG.cookieBanner || mediaOK(); }
  function applyConsent() {
    var c = consent || {};
    document.querySelectorAll('script[type="text/plain"][data-cg-consent]:not([data-cg-done])').forEach(function (s) {
      var cat = s.getAttribute('data-cg-consent'); if (!((cat === 'statistics' && c.stats) || (cat === 'media' && c.media))) return;
      var n = document.createElement('script'); for (var i = 0; i < s.attributes.length; i++) { var at = s.attributes[i]; if (at.name !== 'type' && at.name !== 'data-cg-consent') n.setAttribute(at.name, at.value); }
      if (!s.src) n.text = s.text; s.setAttribute('data-cg-done', '1'); s.parentNode.insertBefore(n, s.nextSibling);
    });
    if (typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: c.stats ? 'granted' : 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  }
  function saveConsent(c, quiet) {
    consent = { v: 1, media: !!c.media, stats: !!(CFG.statistics && c.stats), t: new Date().toISOString() };
    try { localStorage.setItem(CKEY, JSON.stringify(consent)); } catch (e) { }
    applyConsent(); if (!quiet) { render(); fetchFb(); }
  }
  function layer(html, dismissable) {
    var old = document.querySelector('.ub-layer'); if (old) old.remove();
    var el = document.createElement('div'); el.className = 'ub-layer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="ub-dlg">' + (dismissable ? '<button class="ub-x" data-close aria-label="' + esc(u('close')) + '">×</button>' : '') + html + '</div>';
    var last = document.activeElement;
    function close() { el.remove(); document.removeEventListener('keydown', key); if (last && last.focus && document.contains(last)) last.focus(); }
    function key(e) { if (e.key === 'Escape' && dismissable) close(); }
    el.addEventListener('click', function (e) { if (dismissable && (e.target === el || e.target.closest('[data-close]'))) close(); });
    document.addEventListener('keydown', key); document.body.appendChild(el);
    var f = el.querySelector('button:not(.ub-x), a'); if (f) f.focus();
    el.close = close; return el;
  }
  // One button for everyone. Imprint and privacy policy stay readable without accepting.
  function cookieWall(settings) {
    var el, links = '<p><a href="' + esc(link({ page: 'privacy' })) + '">' + esc(u('privacy')) + '</a> · <a href="' + esc(link({ page: 'imprint' })) + '">' + esc(u('imprint')) + '</a></p>';
    if (mediaOK()) {
      if (!settings) return;
      el = layer('<h2>' + esc(u('cookies')) + '</h2><p>' + esc(u('wallSet')) + '</p>' + links + '<div class="ub-btns"><button class="ub-btn solid" data-close>' + esc(u('wallKeep')) + '</button><button class="ub-btn" data-undo>' + esc(u('wallUndo')) + '</button></div>', true);
      el.querySelector('[data-undo]').addEventListener('click', function () { try { localStorage.removeItem(CKEY); localStorage.removeItem('cg-fbthumbs'); } catch (e) { } location.reload(); });
      return;
    }
    if (!settings && route().page) return;
    el = layer('<h2>' + esc(u('wallTitle')) + '</h2><p>' + esc(u('wallText')) + '</p>' + links + '<div class="ub-btns one"><button class="ub-btn solid" data-ok>' + esc(u('wallOk')) + '</button></div>', !!route().page);
    if (!route().page) { root.inert = true; document.documentElement.style.overflow = 'hidden'; }
    el.querySelector('[data-ok]').focus();
    el.querySelector('[data-ok]').addEventListener('click', function () { root.inert = false; document.documentElement.style.overflow = ''; el.close(); saveConsent({ media: true, stats: true }); });
  }
  function cookieBanner(settings) {
    if (CFG.cookieWall) { cookieWall(settings); return; }
    var c = consent || {}, first = !consent;
    function row(cat, n, t, on, locked) { return '<label class="ub-row"><span><b>' + esc(n) + '</b><small>' + esc(t) + '</small></span>' + (locked ? '<em>' + esc(u('always')) + '</em>' : '<input type="checkbox" class="ub-switch" data-cat="' + cat + '"' + (on ? ' checked' : '') + '>') + '</label>'; }
    var el = layer('<h2>' + esc(u('ccTitle')) + '</h2><p>' + esc(u(CFG.statistics ? 'ccTextStats' : 'ccText')) + ' <a href="' + esc(link({ page: 'privacy' })) + '">' + esc(u('ccPrivacy')) + '</a>.</p>' +
      '<div class="ub-set"' + (settings ? '' : ' hidden') + '>' + row('nec', u('ccNec'), u('ccNecT'), true, true) + row('media', u('ccMedia'), u('ccMediaT'), c.media) + (CFG.statistics ? row('stats', u('ccStats'), u('ccStatsT'), c.stats) : '') + '</div>' +
      '<div class="ub-btns"><button class="ub-btn" data-cc="none">' + esc(u('ccNone')) + '</button><button class="ub-btn solid" data-cc="all">' + esc(u('ccAll')) + '</button></div><button class="ub-linkbtn" data-cc="' + (settings ? 'save' : 'settings') + '">' + esc(u(settings ? 'ccSave' : 'ccSettings')) + '</button>', !first);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cc]'); if (!b) return; var a = b.getAttribute('data-cc');
      if (a === 'settings') { el.querySelector('.ub-set').hidden = false; b.setAttribute('data-cc', 'save'); b.textContent = u('ccSave'); return; }
      var pick = { media: a === 'all', stats: a === 'all' };
      if (a === 'save') el.querySelectorAll('.ub-switch').forEach(function (x) { pick[x.getAttribute('data-cat')] = x.checked; });
      el.close(); saveConsent(pick);
    });
  }
  function booking() {
    var central = safe(raw('booking_url')); if (central) { window.open(central, '_blank', 'noopener'); return; }
    var cs = D.clinics.filter(function (c) { return safe(c.booking_url); });
    if (cs.length === 1) { window.open(safe(cs[0].booking_url), '_blank', 'noopener'); return; }
    layer('<h2>' + esc(u('choose')) + '</h2><p>' + esc(u('chooseText')) + '</p><div class="ub-pick">' + cs.map(function (c) { return '<a href="' + esc(safe(c.booking_url)) + '" target="_blank" rel="noopener"><span><b>' + esc(F(c, 'name')) + '</b><small>' + esc(c.address || c.city || '') + '</small></span><span aria-hidden="true">→</span></a>'; }).join('') + '</div>', true);
  }
  function fetchFb() {
    if (!extOK()) return;
    D.posts.forEach(function (p) {
      var v = p.__v; if (!v || v.platform !== 'facebook' || safeImg(p.image_url) || fbThumbs[v.url]) return;
      fetch('https://graph.facebook.com/v25.0/oembed_video?url=' + encodeURIComponent(v.url)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && safe(j.thumbnail_url)) { fbThumbs[v.url] = j.thumbnail_url; try { localStorage.setItem('cg-fbthumbs', JSON.stringify(fbThumbs)); } catch (e) { } render(); } }).catch(function () { });
    });
  }

  /* ---------- events ---------- */
  function bind() {
    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-lang],[data-book],[data-cookies],[data-slide],[data-copy],[data-playnow],[data-jump]'); if (!t) return;
      if (t.hasAttribute('data-lang')) { setLang(t.getAttribute('data-lang')); return; }
      if (t.hasAttribute('data-book')) { e.preventDefault(); booking(); return; }
      if (t.hasAttribute('data-cookies')) { cookieBanner(true); return; }
      if (t.hasAttribute('data-slide')) { var tr = root.querySelector('[data-track]'), s = tr.querySelector('.ub-slide'); tr.scrollBy({ left: (+t.getAttribute('data-slide')) * (s.offsetWidth + 6), behavior: 'smooth' }); return; }
      if (t.hasAttribute('data-jump')) { e.preventDefault(); var h = document.getElementById(t.getAttribute('data-jump')); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (t.hasAttribute('data-copy')) { var done = t.parentNode.querySelector('.done'); try { navigator.clipboard.writeText(t.getAttribute('data-copy')).then(function () { done.textContent = u('copied'); }, function () { done.textContent = t.getAttribute('data-copy'); }); } catch (x) { done.textContent = t.getAttribute('data-copy'); } return; }
      if (t.hasAttribute('data-playnow')) {
        var box = t.closest('[data-video]'), v = parseVideo(box.getAttribute('data-video')), rem = box.querySelector('[data-remember]');
        if (rem && rem.checked) saveConsent({ media: true, stats: consent ? consent.stats : false }, true);
        box.innerHTML = frame(v, true); return;
      }
    });
    root.addEventListener('submit', function (e) {
      var f = e.target.closest('[data-search]'); if (!f) return; e.preventDefault();
      var q = f.querySelector('input').value.trim(); go(q ? { q: q } : {});
    });
    if (CFG.preview) window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });
  }
  function go(o) { var h = link(o); if (CFG.preview) { location.hash = h.slice(1) || ''; if (!h.slice(1)) { render(); } } else location.href = h; }
  function setLang(l) {
    lang = l === 'en' ? 'en' : 'de'; try { localStorage.setItem('ub-lang', lang); } catch (e) { }
    try { var url = new URL(location.href); if (lang === (CFG.defaultLang || 'de')) url.searchParams.delete('lang'); else url.searchParams.set('lang', lang); history.replaceState(null, '', url); } catch (e) { }
    render();
  }

  /* ---------- data ---------- */
  function parseCSV(text) {
    var rows = [], row = [], f = '', i = 0, q = false, c; text = String(text).replace(/^﻿/, '');
    while (i < text.length) { c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c; i++; }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function objects(rows) {
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase().replace(/\s*\(.*?\)\s*/g, '').replace(/[\s-]+/g, '_'); });
    return rows.slice(1).filter(function (r) { return !/^\s*#/.test(r[0] || ''); }).map(function (r) { var o = {}; head.forEach(function (h, k) { if (h) o[h] = String(r[k] == null ? '' : r[k]).trim(); }); return o; })
      .filter(function (o) { return Object.keys(o).some(function (k) { return o[k]; }); });
  }
  function normalize(src) {
    var out = { settings: {}, posts: [], cats: [], authors: [], clinics: [] };
    (src.settings || []).forEach(function (r) { if (r.key) out.settings[r.key.trim()] = { de: r.de || '', en: r.en || '' }; });
    out.cats = (src.categories || []).filter(function (c) { return c.slug || c.name_de; }).map(function (c) { c.slug = (c.slug || slugify(c.name_de)).toLowerCase(); return c; });
    out.authors = (src.authors || []).filter(function (a) { return a.name; }).map(function (a) { a.slug = a.slug || slugify(a.name); return a; });
    out.clinics = (src.clinics || []).filter(function (c) { return c.name_de || c.name_en || c.name; });
    out.posts = (src.posts || []).filter(function (p) { return p.title_de || p.title_en; }).map(function (p) {
      p.slug = p.slug || slugify(p.title_de || p.title_en); p.category = String(p.category || '').toLowerCase().trim(); p.__v = parseVideo(p.video_url); return p;
    }).sort(function (a, b) { var da = parseDate(a.date), db = parseDate(b.date); return (db ? db.getTime() : 0) - (da ? da.getTime() : 0); });
    return out;
  }
  function load() {
    if (CFG.data) return Promise.resolve(CFG.data);
    if (CFG.dataUrl) return fetch(CFG.dataUrl, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('content ' + r.status); return r.json(); });
    if (!CFG.sheetUrl) return Promise.resolve({});
    var key = 'ub-cache-' + CFG.sheetUrl;
    try { var c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < CFG.cacheMinutes * 60000) return Promise.resolve(c.d); } catch (e) { }
    var base = CFG.sheetUrl.split('?')[0], names = Object.keys(CFG.tabs).filter(function (k) { return CFG.tabs[k] !== '' && CFG.tabs[k] != null; });
    return Promise.all(names.map(function (k) {
      return fetch(base + '?gid=' + encodeURIComponent(CFG.tabs[k]) + '&single=true&output=csv').then(function (r) { if (!r.ok) throw new Error(k + ' ' + r.status); return r.text(); })
        .then(function (t) { return [k, objects(parseCSV(t))]; }).catch(function (err) { console.warn('[ub] tab "' + k + '" could not be loaded', err); return [k, []]; });
    })).then(function (pairs) { var d = {}; pairs.forEach(function (p) { d[p[0]] = p[1]; }); try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) { } return d; });
  }
  window.ubConsent = { get: function () { return consent; }, open: function () { cookieBanner(true); } };

  function start() {
    root = document.getElementById('ub-blog'); if (!root) return;
    if (CFG.logoSvg && !document.querySelector('link[rel="icon"][data-ub]')) { var fi = document.createElement('link'); fi.rel = 'icon'; fi.type = 'image/svg+xml'; fi.setAttribute('data-ub', '1'); fi.href = 'data:image/svg+xml,' + encodeURIComponent(CFG.logoSvg); document.head.appendChild(fi); }
    bind(); if (!CFG.dataUrl) render(); applyConsent();
    if (CFG.cookieBanner && (!consent || CFG.cookieWall)) cookieBanner(false);
    load().then(function (src) { D = normalize(src || {}); render(); fetchFb(); }).catch(function (e) { console.warn('[ub] load failed', e); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
