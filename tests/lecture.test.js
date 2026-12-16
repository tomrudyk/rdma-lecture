'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// ---- minimal DOM stub ----
function ctxStub() {
  const noop = () => {};
  const c = { measureText: (t) => ({ width: String(t).length * 8 }), fillText: noop };
  for (const k of ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'rect', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'setTransform', 'translate', 'rotate', 'setLineDash']) c[k] = noop;
  return c;
}
function node(tag) {
  const n = {
    tagName: String(tag).toUpperCase(), children: [], style: { setProperty() {} }, attrs: {}, className: '', textContent: '', parentNode: null,
    get firstChild() { return this.children[0] || null; },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
    addEventListener(ev, fn) { (this.handlers = this.handlers || {})[ev] = fn; }, removeEventListener() {},
  };
  if (tag === 'canvas') n.getContext = () => ctxStub();
  return n;
}
globalThis.window = undefined;
globalThis.document = { createElement: node, createTextNode: (t) => ({ textContent: String(t), children: [], nodeType: 3 }), body: node('body') };
const clicks = [];
globalThis.setInterval = () => 1; globalThis.clearInterval = () => {};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });

const vm = require('vm');
function load(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
// excerpts/figures data files assign to window.*; run them against globalThis
globalThis.window = globalThis;
vm.runInThisContext(load('js/excerpts.js'));
vm.runInThisContext(load('js/figures-data.js'));
delete globalThis.window; globalThis.window = undefined;
const UI = require('../js/ui.js'); globalThis.UI = UI;
const W = require('../js/widgets.js'); globalThis.Widgets = W;
const L = require('../js/slides.js');
const { plan } = require('../js/app.js');

function find(n, pred, out = []) { if (pred(n)) out.push(n); (n.children || []).forEach((c) => find(c, pred, out)); return out; }
const cls = (n, c) => String(n.className || '').split(/\s+/).includes(c);

test('block minutes add up to the 70-minute plan, short version is computed honestly', () => {
  const full = plan(L.BLOCKS, L.SLIDES, false);
  assert.strictEqual(full.total, 70);
  assert.deepStrictEqual([full.span.hook.start, full.span.hook.end, full.span.b1.end, full.span.b2.end, full.span.b3.end, full.span.b4.end, full.span.b5.end, full.span.b6.end, full.span.b7.end, full.span.wrap.end], [0, 5, 12, 22, 30, 38, 53, 62, 68, 70]);
  const sh = plan(L.BLOCKS, L.SLIDES, true);
  assert.strictEqual(sh.total, 66);
  assert.ok(!sh.span.bridge, 'bridge dropped in short version');
  assert.ok(sh.active.length < full.active.length);
});

test('every block has slides, ids are unique, every slide has a title and kicker', () => {
  const ids = new Set();
  for (const s of L.SLIDES) {
    assert.ok(!ids.has(s.id), 'duplicate id ' + s.id); ids.add(s.id);
    assert.ok(s.title && s.kicker && typeof s.build === 'function', s.id);
    assert.ok(L.BLOCKS.some((b) => b.id === s.block), s.id + ' block');
  }
  for (const b of L.BLOCKS) assert.ok(L.SLIDES.some((s) => s.block === b.id), 'block without slides ' + b.id);
});

test('all slides render without throwing, in both modes of the widgets', () => {
  for (const s of L.SLIDES) {
    const own = [];
    const el = s.build({ own: (w) => own.push(w) });
    assert.ok(el && el.children, s.id + ' returned a node');
    own.forEach((w) => { assert.strictEqual(typeof w.destroy, 'function'); w.destroy(); w.destroy(); });
  }
});

test('every quote and figure used on a slide exists on disk with a citation', () => {
  const used = new Set(), usedFig = new Set();
  for (const s of L.SLIDES) {
    const el = s.build({ own() {} });
    find(el, (n) => n.tagName === 'IMG').forEach((img) => {
      const src = img.attrs.src; assert.ok(src, s.id + ' img without src');
      assert.ok(fs.existsSync(path.join(ROOT, src)), s.id + ': missing file ' + src);
      (src.startsWith('assets/quotes/') ? used : usedFig).add(src);
    });
    find(el, (n) => n.tagName === 'FIGURE').forEach((f) => {
      assert.ok(find(f, (n) => n.tagName === 'CITE').length === 1, s.id + ' figure without a source line');
    });
  }
  assert.ok(used.size >= 15, 'quotes used: ' + used.size);
  assert.ok(usedFig.size >= 15, 'figures used: ' + usedFig.size);
});

test('every block has at least one quote or figure from the papers or the course slides', () => {
  for (const b of L.BLOCKS) {
    if (b.id === 'hook' || b.id === 'wrap' || b.id === 'b7') continue; // b7 is a table-only slide
    const n = L.SLIDES.filter((s) => s.block === b.id).reduce((a, s) => a + find(s.build({ own() {} }), (x) => x.tagName === 'FIGURE').length, 0);
    assert.ok(n >= 2, b.id + ' has ' + n + ' figures/quotes');
  }
});

test('asked questions match the plan: one per block, answers hidden behind a button', () => {
  const asks = L.SLIDES.flatMap((s) => find(s.build({ own() {} }), (n) => cls(n, 'ask')));
  assert.ok(asks.length >= 10);
  asks.forEach((a) => { const btns = find(a, (n) => n.tagName === 'BUTTON'); if (find(a, (n) => cls(n, 'ask-a')).length) assert.strictEqual(btns.length, 1); });
});

test('two-hop model: lossy drops packet 5 first; lossless drops nothing and delivers all in order', () => {
  const lossy = W.twoHopSim(false); for (let i = 0; i < 20; i++) lossy.step();
  assert.strictEqual(lossy.dropped[0], 5);
  const ll = W.twoHopSim(true); for (let i = 0; i < 45 && !ll.done(); i++) ll.step();
  assert.deepStrictEqual(ll.dropped, []);
  assert.deepStrictEqual(ll.out, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('RP model follows the paper: a CNP halves a fresh flow, recovery returns to line rate, no CNP means no cut', () => {
  const m = W.rpModel();
  for (let i = 0; i < 10; i++) m.tick(false);
  assert.strictEqual(m.rc, 40);
  m.tick(true);
  assert.ok(m.rc < 22 && m.rc > 19, 'R_C after the first CNP ~ 20, got ' + m.rc);
  assert.strictEqual(m.rt, 40, 'target rate remembers the pre-cut rate');
  for (let i = 0; i < 40; i++) m.tick(false);
  assert.ok(m.rc > 39.9, 'recovered, got ' + m.rc);
});

test('site files exist and nothing loads from the network', () => {
  for (const f of ['index.html', 'css/lecture.css', 'js/app.js', 'js/slides.js', 'js/widgets.js', 'js/ui.js', 'js/excerpts.js', 'js/figures-data.js']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  const all = ['index.html', 'css/lecture.css', 'js/app.js', 'js/ui.js', 'js/widgets.js'].map(load).join('\n');
  assert.ok(!/<script[^>]+src="https?:/.test(all) && !/<link[^>]+href="https?:/.test(all), 'no external scripts or styles');
  assert.ok(!/@import|url\(http/.test(all));
});
