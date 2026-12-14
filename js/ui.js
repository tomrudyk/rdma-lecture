(function (root) {
  'use strict';
  // Small DOM helpers and the shared slide components: quotes, figures, ask-the-class boxes, tables.
  // Everything builds elements with textContent (no innerHTML on data), so it also runs under a DOM stub in tests.

  function doc() { return root.document; }

  // h('div', {class: 'x', onclick: fn, 'aria-label': 'y'}, child, [children], 'text')
  function h(tag, props) {
    var n = doc().createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = String(v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : String(v));
    });
    for (var i = 2; i < arguments.length; i++) add(n, arguments[i]);
    return n;
  }
  function add(n, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(n, x); }); return; }
    if (typeof c === 'string' || typeof c === 'number') n.appendChild(doc().createTextNode(String(c)));
    else n.appendChild(c);
  }

  // Replace all children of a node (null and false are skipped, unlike replaceChildren)
  function set(n) {
    while (n.firstChild) n.removeChild(n.firstChild);
    for (var i = 1; i < arguments.length; i++) add(n, arguments[i]);
    return n;
  }

  // "**bold**" markup inside plain strings: t('a **b** c') -> nodes
  function t(str) {
    var out = [], parts = String(str).split('**');
    parts.forEach(function (p, i) { if (!p) return; out.push(i % 2 ? h('b', null, p) : p); });
    return out;
  }
  function p(str, cls) { return h('p', cls ? { class: cls } : null, t(str)); }
  function pts(list) { return h('ul', { class: 'pts' }, list.map(function (s) { return h('li', null, t(s)); })); }
  function lead(str) { return h('p', { class: 'lead' }, t(str)); }
  function say(str) { return h('p', { class: 'say' }, t(str)); }
  function card(title, body, cls) {
    return h('div', { class: 'card' + (cls ? ' ' + cls : '') }, title ? h('h3', null, title) : null, body);
  }
  function table(head, rows, cls) {
    return h('table', { class: 't' + (cls ? ' ' + cls : '') },
      h('thead', null, h('tr', null, head.map(function (c) { return h('th', null, c); }))),
      h('tbody', null, rows.map(function (r) {
        return h('tr', null, r.map(function (c) { return h('td', null, typeof c === 'string' ? t(c) : c); }));
      })));
  }
  function tag(text, kind) { return h('span', { class: 'tag' + (kind ? ' ' + kind : '') }, text); }
  function link(href, text) { return h('a', { href: href, target: '_blank', rel: 'noopener' }, text); }

  // Full-screen zoom of an image (click to open, click or Esc to close)
  function zoom(src, alt) {
    var veil = h('div', { class: 'zoom-veil', role: 'dialog', 'aria-label': 'Enlarged image, click to close' }, h('img', { src: src, alt: alt || '' }));
    function close() { if (veil.parentNode) veil.parentNode.removeChild(veil); doc().removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    veil.addEventListener('click', close);
    doc().addEventListener('keydown', onKey, true);
    doc().body.appendChild(veil);
  }

  function quotes() { return root.QUOTES || {}; }
  function figures() { return root.FIGURES || {}; }

  // A quote: the paper's own page, cropped, with its citation. Text is repeated as the image's alt text.
  function quote(id) {
    var q = quotes()[id];
    if (!q) throw new Error('unknown quote ' + id);
    var src = 'assets/quotes/' + id + '.png';
    var img = h('img', { src: src, alt: q.text, loading: 'lazy' });
    img.addEventListener('click', function () { zoom(src, q.text); });
    return h('figure', { class: 'quote zoomable', id: 'quote-' + id }, img,
      h('figcaption', null, h('span', { class: 'qtag' }, 'Quote'), h('cite', null, q.citation)));
  }
  // A figure from a paper or a slide from the course deck, shown as a screenshot with its source.
  function fig(id, opts) {
    var f = figures()[id];
    if (!f) throw new Error('unknown figure ' + id);
    opts = opts || {};
    var img = h('img', { src: f.src, alt: f.alt, width: f.w, height: f.h, loading: 'lazy' });
    img.addEventListener('click', function () { zoom(f.src, f.alt); });
    return h('figure', { class: 'fig zoomable' + (f.kind === 'slide' ? ' slideshot' : '') + (opts.cls ? ' ' + opts.cls : ''), id: 'fig-' + id }, img,
      opts.note ? h('p', { class: 'note' }, t(opts.note)) : null,
      h('figcaption', null, h('span', { class: 'qtag' }, f.kind === 'slide' ? 'Slide' : 'Figure'), h('cite', null, f.cite)));
  }

  // Question box: the question is always visible; the answer only after the button.
  //   ask('Why?', 'Because...', {label: 'Poll', btn: 'Show answer'})
  function ask(q, a, opts) {
    opts = opts || {};
    var box = h('aside', { class: 'ask', 'aria-label': 'Question' });
    box.appendChild(h('p', { class: 'ask-label' }, 'Question:'));
    box.appendChild(h('p', { class: 'ask-q' }, t(q)));
    if (a != null) {
      var ans = h('div', { class: 'ask-a', role: 'status' }, typeof a === 'string' ? t(a) : a);
      var btn = h('button', { type: 'button', class: 'ask-btn', 'aria-expanded': 'false' }, opts.btn || 'Show answer');
      btn.addEventListener('click', function () {
        var open = box.className.indexOf('is-open') < 0;
        box.className = 'ask' + (open ? ' is-open' : '');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? 'Hide answer' : (opts.btn || 'Show answer');
      });
      box.appendChild(btn);
      box.appendChild(ans);
    }
    return box;
  }

  // Presentation-style points: one short statement per box, with space between boxes.
  function points(list, cls) {
    return h('div', { class: 'points' + (cls ? ' ' + cls : '') }, list.map(function (s) { return h('div', { class: 'point' }, t(s)); }));
  }
  // Source line at the foot of a slide
  function source(text) { return h('p', { class: 'source' }, h('b', null, 'Source: '), text); }

  function cols(kind) {
    var kids = Array.prototype.slice.call(arguments, 1);
    return h('div', { class: 'cols' + (kind ? ' ' + kind : '') }, kids);
  }

  // setInterval wrapper that stops when asked (used by widgets, cleaned up when leaving a slide)
  function ticker(fn, ms) {
    var id = null;
    return {
      start: function () { if (id == null) id = root.setInterval(fn, ms); },
      stop: function () { if (id != null) { root.clearInterval(id); id = null; } },
      on: function () { return id != null; },
    };
  }

  var UI = { set: set, h: h, t: t, p: p, pts: pts, lead: lead, say: say, card: card, table: table, tag: tag, link: link,
    points: points, source: source, quote: quote, fig: fig, ask: ask, cols: cols, zoom: zoom, ticker: ticker };
  root.UI = UI;
  if (typeof module !== 'undefined' && module.exports) module.exports = UI;
})(typeof window !== 'undefined' ? window : globalThis);
