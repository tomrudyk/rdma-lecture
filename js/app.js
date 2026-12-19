(function (root) {
  'use strict';
  // DOM glue: shows one slide at a time, the top bar (block, plan minutes, timer, progress), the slide list,
  // dark mode and the short version. The pure planning maths lives in Plan so tests can run it without a DOM.

  function plan(blocks, slides, short) {
    // Active slides (short version drops `long` slides and optional blocks), plus planned start/end minute per block.
    var active = slides.filter(function (s) {
      var b = blocks.filter(function (x) { return x.id === s.block; })[0];
      if (s.hidden) return false;
      if (short && (s.long || (b && b.optional))) return false;
      return true;
    });
    var t = 0, span = {};
    blocks.forEach(function (b) {
      var present = active.some(function (s) { return s.block === b.id; });
      if (!present) return;
      var m = short && b.shortMinutes != null ? b.shortMinutes : b.minutes;
      span[b.id] = { start: t, end: t + m, minutes: m };
      if (!b.optional || !short) t += m;
    });
    var total = 0;
    blocks.forEach(function (b) { if (span[b.id] && !b.optional) total += span[b.id].minutes; });
    return { active: active, span: span, total: total };
  }
  var Plan = { plan: plan };
  root.Plan = Plan;
  if (typeof module !== 'undefined' && module.exports) module.exports = Plan;
  if (!root.document || typeof root.document.getElementById !== 'function') return;

  var L = root.Lecture, UI = root.UI, h = UI.h;
  var doc = root.document;
  function $(id) { return doc.getElementById(id); }
  function store(op, k, v) { try { return op === 'get' ? root.localStorage.getItem(k) : root.localStorage.setItem(k, v); } catch (e) { return null; } }

  var short = store('get', 'rdma.lecture.short') === '1';
  var cur = 0, view = null, cleanups = [], clockOn = false, elapsed = 0, clockId = null;
  var stage = $('stage'), progress = $('progress');

  function P() { return plan(L.BLOCKS, L.SLIDES, short); }
  var pl = P();

  function blockOf(id) { return L.BLOCKS.filter(function (b) { return b.id === id; })[0]; }
  function fmt(sec) { var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }

  function leave() { cleanups.forEach(function (c) { try { c(); } catch (e) { /* ignore */ } }); cleanups = []; }

  function renderProgress() {
    UI.set(progress);
    var blocks = L.BLOCKS.filter(function (b) { return pl.span[b.id]; });
    blocks.forEach(function (b) {
      var seg = h('button', { type: 'button', class: 'seg' + (b.optional ? ' is-optional' : ''), 'aria-label': b.label + ', ' + pl.span[b.id].minutes + ' minutes', title: b.label + ' (' + pl.span[b.id].minutes + ' min)', 'data-block': b.id }, h('i'));
      seg.style.flex = String(pl.span[b.id].minutes) + ' 1 0';
      seg.addEventListener('click', function () {
        for (var i = 0; i < pl.active.length; i++) if (pl.active[i].block === b.id) { go(i); return; }
      });
      progress.appendChild(seg);
    });
  }

  function updateChrome() {
    var s = pl.active[cur], b = blockOf(s.block), sp = pl.span[s.block];
    $('block-label').textContent = b.label;
    $('block-plan').textContent = b.optional && short ? '' : 'plan: minute ' + sp.start + ' to ' + sp.end + (b.optional ? ' (optional, +' + sp.minutes + ' min)' : '');
    $('count').textContent = 'Slide ' + (cur + 1) + ' of ' + pl.active.length + ' · ' + (short ? 'short' : 'full') + ' version, ' + pl.total + ' min';
    $('btn-back').disabled = cur === 0;
    $('btn-next').disabled = cur === pl.active.length - 1;
    progress.setAttribute('aria-valuemax', String(pl.active.length));
    progress.setAttribute('aria-valuenow', String(cur + 1));
    var idxInBlock = 0, countInBlock = 0;
    pl.active.forEach(function (x, i) { if (x.block === s.block) { countInBlock += 1; if (i <= cur) idxInBlock += 1; } });
    var blocksOrder = L.BLOCKS.filter(function (x) { return pl.span[x.id]; }).map(function (x) { return x.id; });
    Array.prototype.forEach.call(progress.children, function (seg) {
      var bi = blocksOrder.indexOf(seg.getAttribute('data-block')), ci = blocksOrder.indexOf(s.block);
      seg.className = 'seg' + (blockOf(seg.getAttribute('data-block')).optional ? ' is-optional' : '') + (bi < ci ? ' is-done' : '') + (bi === ci ? ' is-current' : '');
      if (bi === ci) seg.style.setProperty('--frac', String(idxInBlock / countInBlock));
    });
    lateCheck();
    Array.prototype.forEach.call($('drawer-body').querySelectorAll ? $('drawer-body').querySelectorAll('button.item') : [], function (btn) {
      btn.className = 'item' + (btn.getAttribute('data-id') === s.id ? ' is-current' : '');
    });
  }

  function lateCheck() {
    var s = pl.active[cur]; if (!s) return;
    var sp = pl.span[s.block], clock = $('clock');
    clock.className = 'clock' + (clockOn && elapsed > sp.end * 60 ? ' is-late' : '');
  }

  function render(dir) {
    leave();
    var s = pl.active[cur];
    var ctx = { own: function (w) { if (w && typeof w.destroy === 'function') cleanups.push(w.destroy); } };
    var node = h('article', { class: 'slide', 'data-slide': s.id, 'aria-labelledby': 'slide-title' });
    node.appendChild(h('p', { class: 'kicker' }, s.kicker || ''));
    if (s.id !== 'cover') node.appendChild(h('h1', { class: 'title', id: 'slide-title', tabindex: '-1' }, s.title));
    try { node.appendChild(s.build(ctx)); }
    catch (e) { if (root.console) root.console.error(e); node.appendChild(h('p', { class: 'say' }, 'This slide did not load. Use Back and Next.')); }
    UI.set(stage, node);
    root.scrollTo(0, 0);
    updateChrome();
    try { root.history.replaceState(null, '', '#' + s.id); } catch (e) { /* file:// or blocked */ }
    var t = $('slide-title'); if (t) t.focus({ preventScroll: true });
  }

  function go(i) {
    if (i < 0 || i >= pl.active.length) return;
    cur = i; render();
  }

  function buildDrawer() {
    var body = $('drawer-body'); UI.set(body);
    L.BLOCKS.forEach(function (b) {
      var slides = L.SLIDES.filter(function (s) { return s.block === b.id && !s.hidden; });
      if (!slides.length) return;
      var m = short && b.shortMinutes != null ? b.shortMinutes : b.minutes;
      body.appendChild(h('h3', null, b.label + ' · ' + m + ' min' + (b.optional ? ' (optional)' : '')));
      slides.forEach(function (s) {
        var active = pl.active.indexOf(s);
        var btn = h('button', { type: 'button', class: 'item' + (active < 0 ? ' is-skipped' : ''), 'data-id': s.id }, s.title);
        btn.addEventListener('click', function () { var i = pl.active.indexOf(s); if (i >= 0) { go(i); closeDrawer(); } });
        body.appendChild(btn);
      });
    });
  }
  function openDrawer() { $('drawer').className = 'drawer is-open'; $('drawer').setAttribute('aria-hidden', 'false'); $('btn-list').setAttribute('aria-expanded', 'true'); }
  function closeDrawer() { $('drawer').className = 'drawer'; $('drawer').setAttribute('aria-hidden', 'true'); $('btn-list').setAttribute('aria-expanded', 'false'); }
  function drawerOpen() { return $('drawer').className.indexOf('is-open') >= 0; }

  function setTheme(th) {
    if (th === 'dark') doc.documentElement.setAttribute('data-theme', 'dark'); else doc.documentElement.removeAttribute('data-theme');
    $('btn-theme').setAttribute('aria-pressed', th === 'dark' ? 'true' : 'false');
    $('btn-theme').textContent = th === 'dark' ? 'Light mode' : 'Dark mode';
    store('set', 'rdma.lecture.theme', th);
  }

  function setShort(on, keepId) {
    short = on; store('set', 'rdma.lecture.short', on ? '1' : '0');
    var id = keepId || (pl.active[cur] && pl.active[cur].id);
    pl = P();
    var i = -1; pl.active.forEach(function (s, k) { if (s.id === id) i = k; });
    if (i < 0) { // current slide was dropped: land on the nearest earlier one
      var all = L.SLIDES, pos = all.map(function (s) { return s.id; }).indexOf(id);
      for (var k = pos; k >= 0 && i < 0; k--) { var j = pl.active.indexOf(all[k]); if (j >= 0) i = j; }
      if (i < 0) i = 0;
    }
    cur = i;
    var b = $('btn-short'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? 'Full version' : 'Short version';
    renderProgress(); buildDrawer(); render();
  }

  function tickClock() { elapsed += 1; $('clock').textContent = fmt(elapsed); lateCheck(); }
  function toggleClock() {
    clockOn = !clockOn;
    $('btn-clock').setAttribute('aria-pressed', clockOn ? 'true' : 'false');
    $('btn-clock').textContent = clockOn ? 'Pause timer' : (elapsed ? 'Resume timer' : 'Start timer');
    if (clockOn) clockId = root.setInterval(tickClock, 1000); else { root.clearInterval(clockId); clockId = null; }
    lateCheck();
  }

  function init() {
    var theme = store('get', 'rdma.lecture.theme');
    setTheme(theme === 'dark' ? 'dark' : 'light');
    $('btn-theme').addEventListener('click', function () { setTheme(doc.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });
    $('btn-clock').addEventListener('click', toggleClock);
    $('btn-short').addEventListener('click', function () { setShort(!short); });
    $('btn-list').addEventListener('click', function () { if (drawerOpen()) closeDrawer(); else openDrawer(); });
    $('btn-back').addEventListener('click', function () { go(cur - 1); });
    $('btn-next').addEventListener('click', function () { go(cur + 1); });
    doc.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      var tg = e.target;
      if (tg && tg.closest && tg.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'Escape' && drawerOpen()) { closeDrawer(); return; }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(cur + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(cur - 1); }
      else if (e.key === 'Home') { e.preventDefault(); go(0); }
      else if (e.key === 'End') { e.preventDefault(); go(pl.active.length - 1); }
      else if (e.key === 'g' || e.key === 'G') { if (drawerOpen()) closeDrawer(); else openDrawer(); }
    });
    var want = (root.location && root.location.hash || '').replace('#', '');
    var b = $('btn-short'); b.setAttribute('aria-pressed', short ? 'true' : 'false'); b.textContent = short ? 'Full version' : 'Short version';
    renderProgress(); buildDrawer();
    var start = 0; pl.active.forEach(function (s, i) { if (s.id === want) start = i; });
    cur = start; render();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
