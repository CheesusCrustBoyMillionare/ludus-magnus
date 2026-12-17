// A stand-in for the page, for whatever paints the game's pictures without a browser: the tests (tools/test.js), the
// check of the scenes (tools/scenes.js) and the comparing of pictures (tools/pictures.js). Nothing here is run by itself.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { RULES, MATH_KEPT } = require('./rules');

const root = path.join(__dirname, '..');

// The game with its drawing code as well as its rules, and a stand-in for the page: a canvas that takes whatever is
// drawn on it and keeps nothing, except a count of what was drawn and a note of anything drawn at a place that is
// not a number. (No picture is looked at: what is tested is that every picture can be painted.)
// (o: quick, whether the short run is wanted, which the game is told as QUICK; helpers, the text of anything more to
// be declared beside the game; assert, what a check that fails is given to. And for the comparing of pictures: root,
// another tree of the scripts to paint with, as many of them as it has; more, further scripts to load after these;
// globals, whatever else the page is to have, by name; watch, which is told every order a canvas is given: the
// canvas's own context, the name of the order, and what it was given.)
// (And whole: the interface is loaded as well, every script the page names in the page's own order, and nothing of it
// is stood in for: a check can then press a button as the page would (ACTIONS.name(v, w)) and read what a screen
// would say (viewMarket()). For that the page answers whatever is asked of it: a thing looked for is always there,
// one and the same each time it is looked for, and keeps what is written into it; nothing is laid out, no time passes
// by itself, and no frame is ever asked for.)
function drawingGame(o) {
  o = o || {};
  const from = o.root || root, read = f => fs.readFileSync(path.join(from, f), 'utf8'), watch = o.watch || null, whole = !!o.whole;
  const tally = { calls: 0, bad: [], snowTop: 999, now: 100000 };      // (now: what the clock says, in thousandths of a second; a test may move it)
  const grad = { addColorStop() {} };
  // (as on a real canvas, what it can do belongs to all of them and only what it is set to belongs to each: the game
  // puts a watch of its own on fillRect for a while and takes it off again, and what is underneath must still be there.
  // What is drawn most is taken by plain methods, since there are millions of calls; anything else by the catch-all.)
  const told = k => function () { tally.calls++; watch(this, k, arguments); };
  const rest = new Proxy({}, { get: (t, k) => (typeof k === 'symbol' ? undefined : watch ? told(String(k)) : () => { tally.calls++; }) });
  const none = () => { tally.calls++; };
  // (watched, each gradient is one of its own that keeps what it was told, said, so that a colour laid on with it can be told from another)
  const gradOf = kind => (watch ? function () { const g = { said: [kind].concat(Array.from(arguments)), addColorStop(at, c) { g.said.push(at, c); } }; watch(this, kind, arguments); return g; } : () => grad);
  const can = { fillRect(x, y, w, h) { tally.calls++; if (watch) watch(this, 'fillRect', arguments); if (w >= 150 && this.fillStyle === '#eef3f9' && y < tally.snowTop) tally.snowTop = y; if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h)) && tally.bad.length < 20) tally.bad.push(tally.what + ': fillRect(' + [x, y, w, h].join(', ') + ')'); },
    getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }), createLinearGradient: gradOf('createLinearGradient'), createRadialGradient: gradOf('createRadialGradient'), createPattern: gradOf('createPattern'), measureText: () => ({ width: 10 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }) };
  for (const k of ['clearRect', 'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'fill', 'stroke', 'clip', 'save', 'restore', 'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform', 'drawImage', 'fillText', 'strokeText', 'putImageData', 'setLineDash', 'quadraticCurveTo', 'bezierCurveTo']) can[k] = watch ? told(k) : none;
  Object.setPrototypeOf(can, rest);
  const mk2d = cv => Object.assign(Object.create(can), { canvas: cv, fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, font: '', imageSmoothingEnabled: false });
  const mkEl = tag => { const el = { tagName: String(tag).toUpperCase(), style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, children: [], width: 300, height: 150, hidden: false, innerHTML: '', innerText: '',
      appendChild(c) { return c; }, removeChild() {}, remove() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 590, height: 190 }), focus() {}, click() {}, toDataURL: () => 'data:,' };
    if (whole) { const kept = {};
      Object.assign(el, { style: { setProperty() {}, removeProperty() {} }, childNodes: [], textContent: '', value: '', disabled: false, isConnected: true, clientWidth: 590, clientHeight: 190, scrollHeight: 190, scrollWidth: 590, offsetWidth: 100, offsetHeight: 20, scrollTop: 0, offsetParent: null, parentElement: null, nextElementSibling: null,
        append() {}, prepend() {}, after() {}, before() {}, insertAdjacentHTML() {}, hasAttribute: () => false, removeAttribute() {}, dispatchEvent() {}, closest: () => null, matches: () => false, contains: () => false, getClientRects: () => [], blur() {}, scrollIntoView() {},
        querySelector: sel => kept[sel] || (kept[sel] = mkEl('div')) }); }
    let c2 = null; el.getContext = () => c2 || (c2 = mk2d(el)); return el; };
  const mem = {};
  const ctx = { console, Math, Date, JSON, assert: o.assert || ((cond, msg) => { if (!cond) throw new Error(msg); }), mem, tally,
    performance: { now: () => tally.now },
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem(k, v) { mem[k] = String(v); }, removeItem(k) { delete mem[k]; } },
    document: { createElement: mkEl, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: mkEl('body'), head: mkEl('head'), documentElement: mkEl('html'), activeElement: null, title: '' },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    navigator: { userAgent: 'node' }, location: { href: '', search: '', hash: '' }, Image: function () { return mkEl('img'); },
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1 };
  if (whole) { const kept = {}, find = sel => kept[sel] || (kept[sel] = mkEl('div'));
    Object.assign(ctx.document, { getElementById: id => find('#' + id), querySelector: find, createTextNode: () => mkEl('#text'), removeEventListener() {}, dispatchEvent() {}, hidden: false, fullscreenElement: null, fullscreenEnabled: false, fonts: { ready: Promise.resolve() } });
    Object.assign(ctx, { location: { href: '', search: '', hash: '', hostname: 'localhost', protocol: 'file:' }, scrollX: 0, scrollY: 0, getComputedStyle: () => ({ position: 'static', getPropertyValue: () => '' }), CustomEvent: function () {}, Event: function () {},
      MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; }, ResizeObserver: function () { this.observe = () => {}; this.disconnect = () => {}; }, URL, Blob: function () {}, Promise, fetch: () => Promise.reject(new Error('there is no net here')) }); }
  Object.assign(ctx, o.globals || {});
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(MATH_KEPT, ctx);      // (Math, found at once: tools/rules.js)
  const scripts = whole ? [...read('index.html').matchAll(/<script src="js\/(\w+)\.js/g)].map(m => m[1]) : RULES.concat('show', 'sfx', 'shade', 'yard', 'places', 'village', 'province', 'lands', 'rooms', o.more || []);
  for (const f of scripts) if (!o.root || fs.existsSync(path.join(from, 'js', f + '.js'))) vm.runInContext(read('js/' + f + '.js'), ctx, { filename: f + '.js' });
  // what the page gives them, which they only call: none of it is under test here (with the whole of the game loaded, it is all there itself)
  vm.runInContext((whole ? '' : 'var ui = {}; var render = () => {}, save = () => {}, showEvent = () => {}, checkEnd = () => {}, ACTIONS = { landleave() {} }; ') + 'var QUICK = ' + (o.quick ? 'true' : 'false') + ';' + (o.helpers || ''), ctx);
  return (fn, ...args) => vm.runInContext('(' + fn.toString() + ')(' + args.map(v => JSON.stringify(v)).join(', ') + ')', ctx);      // (whatever is handed to it besides goes in as it is written down: numbers, words, lists)
}

module.exports = { drawingGame };
