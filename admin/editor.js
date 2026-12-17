/* Text editor for articles: shows formatted text, stores the blog's simple text format.
   toHtml(text) -> HTML for the editor, toText(element) -> text format. */
(function () {
  'use strict';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeLink(x) { x = String(x || '').trim(); return /^(https:\/\/|mailto:|tel:|#|\?|\/)/i.test(x) ? x : ''; }
  function safeImg(x) { x = String(x || '').trim(); return /^https:\/\//i.test(x) || /^\w[\w\-\/]*\.(jpe?g|png|webp|gif|svg)$/i.test(x) ? x : ''; }

  /* ---------- text format -> editor ---------- */
  function inline(s) {
    var parts = String(s).split('`');
    if (parts.length > 2) return parts.map(function (x, k) { return k % 2 ? '<code>' + esc(x) + '</code>' : inline(x); }).join('');
    return esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
      .replace(/\[\^?(\d{1,3})\](?!\()/g, '<sup>$1</sup>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, url) { return safeLink(url.replace(/&amp;/g, '&')) ? '<a href="' + url + '">' + t + '</a>' : t; });
  }
  function figure(src, cap) {
    return '<figure contenteditable="false" data-src="' + esc(src) + '" data-cap="' + esc(cap) + '"><img src="' + esc(window.AdminImages ? window.AdminImages(src) : src) + '" data-img="' + esc(src) + '" alt=""><figcaption>' + esc(cap || 'No caption') + '</figcaption><button type="button" class="block-x" aria-label="Remove photo">×</button></figure>';
  }
  function video(url) {
    return '<div class="block-video" contenteditable="false" data-video="' + esc(url) + '"><span class="play" aria-hidden="true"></span><span><b>Video</b><br>' + esc(url) + '</span><button type="button" class="block-x" aria-label="Remove video">×</button></div>';
  }
  function toHtml(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), out = [], para = [], i = 0, m;
    function flush() { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } }
    while (i < lines.length) {
      var t = lines[i].trim();
      if (!t) { flush(); i++; continue; }
      if ((m = t.match(/^(#{2,3})\s+(.+)$/))) { flush(); out.push('<h' + m[1].length + '>' + inline(m[2]) + '</h' + m[1].length + '>'); i++; continue; }
      if ((m = t.match(/^\[\[video\s+(\S+)\]\]$/i))) { flush(); out.push(video(m[1])); i++; continue; }
      if ((m = t.match(/^!\[([^\]]*)\]\((\S+)\)$/))) { flush(); if (safeImg(m[2])) out.push(figure(m[2], m[1])); i++; continue; }
      if (/^>/.test(t)) {
        flush(); var box = []; while (i < lines.length && /^>/.test(lines[i].trim())) { box.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
        var head = /^\*\*.+\*\*$/.test(box[0] || '') ? '<p><strong>' + esc(box.shift().replace(/\*\*/g, '')) + '</strong></p>' : '';
        out.push('<blockquote>' + head + toHtml(box.join('\n')) + '</blockquote>'); continue;
      }
      if (/^([-*•]\s+|\d+[.)]\s+)/.test(t)) {
        flush(); var tag = /^\d/.test(t) ? 'ol' : 'ul', items = [];
        while (i < lines.length && /^([-*•]\s+|\d+[.)]\s+)/.test(lines[i].trim())) { items.push('<li>' + inline(lines[i].trim().replace(/^([-*•]\s+|\d+[.)]\s+)/, '')) + '</li>'); i++; }
        out.push('<' + tag + '>' + items.join('') + '</' + tag + '>'); continue;
      }
      if (/^-{3,}$/.test(t)) { flush(); out.push('<hr>'); i++; continue; }
      para.push(t); i++;
    }
    flush();
    return out.join('');
  }

  /* ---------- editor -> text format ---------- */
  var BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|FIGURE|HR|TABLE|TBODY|THEAD|TR|TD|TH|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|NAV|PRE|DL|DT|DD)$/;
  var SKIP = /^(SCRIPT|STYLE|META|LINK|TITLE|TEMPLATE|NOSCRIPT|IFRAME|OBJECT|BUTTON|SVG)$/i;

  function wrap(s, mark) { // keeps spaces outside the marks; marks each line on its own
    return s.split('\n').map(function (l) { var m = l.match(/^(\s*)([\s\S]*?)(\s*)$/); return m[2] ? m[1] + mark + m[2] + mark + m[3] : l; }).join('\n');
  }
  function inlineText(node, ctx) {
    ctx = ctx || {};
    if (node.nodeType === 3) return node.nodeValue.replace(/[\s ]+/g, ' ');
    if (node.nodeType !== 1 || SKIP.test(node.tagName)) return '';
    if (node.tagName === 'BR') return '\n';
    // Reads the style text itself: the page's security policy switches off inline styles in pasted text
    var tag = node.tagName, st = node.getAttribute('style') || '', wt = (st.match(/font-weight\s*:\s*(\w+)/i) || [])[1] || '';
    var bold = !ctx.b && (wt ? wt === 'bold' || +wt >= 600 : tag === 'B' || tag === 'STRONG');
    var ital = !ctx.i && (tag === 'I' || tag === 'EM' || /font-style\s*:\s*italic/i.test(st));
    var sub = { b: ctx.b || bold, i: ctx.i || ital, a: ctx.a || tag === 'A' };
    var s = Array.prototype.map.call(node.childNodes, function (n) { return inlineText(n, sub); }).join('');
    if (tag === 'CODE' && s.trim()) return '`' + s + '`';
    if (tag === 'SUP' && /^\s*\[?\d{1,3}\]?\s*$/.test(s)) return '[' + s.replace(/\D/g, '') + ']';
    if (tag === 'A' && !ctx.a) { var h = safeLink(node.getAttribute('href')); if (h && s.trim()) s = '[' + s.trim().replace(/\n/g, ' ') + '](' + h.replace(/\s/g, '%20').replace(/\)/g, '%29') + ')'; }
    if (ital) s = wrap(s, '*');
    if (bold) s = wrap(s, '**');
    return s;
  }
  function clean(s) { return s.split('\n').map(function (l) { return l.replace(/ +/g, ' ').trim(); }).join('\n').replace(/^\n+|\n+$/g, ''); }
  function items(list, out, ordered) {
    Array.prototype.forEach.call(list.childNodes, function (li) {
      if (li.nodeType !== 1) return;
      if (li.tagName === 'UL' || li.tagName === 'OL') { items(li, out, ordered); return; }
      var nested = [], s = '';
      (function walk(n) { Array.prototype.forEach.call(n.childNodes, function (c) { if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) nested.push(c); else if (c.nodeType === 1 && BLOCK.test(c.tagName)) { s += ' '; walk(c); s += ' '; } else s += inlineText(c); }); })(li);
      s = clean(s.replace(/\n/g, ' ')); if (s) out.push((ordered ? (out.length + 1) + '. ' : '- ') + s);
      nested.forEach(function (n) { items(n, out, ordered); });
    });
  }
  function blocks(root) {
    var out = [], run = '';
    function flush() { var s = clean(run); if (s) out.push(s); run = ''; }
    Array.prototype.forEach.call(root.childNodes, function (n) {
      var tag = n.nodeType === 1 ? n.tagName : '';
      if (!tag || !(BLOCK.test(tag) || (n.querySelector && n.querySelector('p,h1,h2,h3,ul,ol,figure,blockquote,[data-video]')))) { run += inlineText(n); return; }
      flush();
      if (n.hasAttribute('data-video')) out.push('[[video ' + n.getAttribute('data-video') + ']]');
      else if (tag === 'FIGURE') { if (n.hasAttribute('data-src')) out.push('![' + (n.getAttribute('data-cap') || '').replace(/[\[\]\n]/g, ' ') + '](' + n.getAttribute('data-src') + ')'); }
      else if (tag === 'HR') out.push('---');
      else if (/^H[1-6]$/.test(tag)) { var h = clean(inlineText(n, { b: true }).replace(/\n/g, ' ')); if (h) out.push((+tag[1] > 2 ? '### ' : '## ') + h); }
      else if (tag === 'UL' || tag === 'OL') { var l = []; items(n, l, tag === 'OL'); if (l.length) out.push(l.join('\n')); }
      else if (tag === 'BLOCKQUOTE') { var b = blocks(n); if (b.length) { b = /^\*\*.+\*\*$/.test(b[0]) && b[1] ? b[0] + '\n' + b.slice(1).join('\n\n') : b.join('\n\n'); out.push(b.split('\n').map(function (x) { return '> ' + x; }).join('\n')); } }
      else out = out.concat(blocks(n));
    });
    flush();
    return out;
  }
  function toText(el) { return blocks(el).join('\n\n'); }

  window.BlogText = { toHtml: toHtml, toText: toText, figure: figure, video: video, esc: esc, safeLink: safeLink, safeImg: safeImg };
})();
