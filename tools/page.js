// A stand-in for the page, for whatever paints the game's pictures without a browser: the tests (tools/test.js) and
// the check of the scenes (tools/scenes.js). Nothing here is run by itself.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { RULES } = require('./rules');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// The game with its drawing code as well as its rules, and a stand-in for the page: a canvas that takes whatever is
// drawn on it and keeps nothing, except a count of what was drawn and a note of anything drawn at a place that is
// not a number. (No picture is looked at: what is tested is that every picture can be painted.)
// (o: quick, whether the short run is wanted, which the game is told as QUICK; helpers, the text of anything more to
// be declared beside the game; assert, what a check that fails is given to.)
function drawingGame(o) {
  o = o || {};
  const tally = { calls: 0, bad: [], snowTop: 999, now: 100000 };      // (now: what the clock says, in thousandths of a second; a test may move it)
  const grad = { addColorStop() {} };
  // (as on a real canvas, what it can do belongs to all of them and only what it is set to belongs to each: the game
  // puts a watch of its own on fillRect for a while and takes it off again, and what is underneath must still be there.
  // What is drawn most is taken by plain methods, since there are millions of calls; anything else by the catch-all.)
  const rest = new Proxy({}, { get: (t, k) => (typeof k === 'symbol' ? undefined : () => { tally.calls++; }) });
  const none = () => { tally.calls++; };
  const can = { fillRect(x, y, w, h) { tally.calls++; if (w >= 150 && this.fillStyle === '#eef3f9' && y < tally.snowTop) tally.snowTop = y; if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h)) && tally.bad.length < 20) tally.bad.push(tally.what + ': fillRect(' + [x, y, w, h].join(', ') + ')'); },
    getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }), createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => grad, measureText: () => ({ width: 10 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w || 1) * (h || 1) * 4)), width: w || 1, height: h || 1 }) };
  for (const k of ['clearRect', 'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'fill', 'stroke', 'clip', 'save', 'restore', 'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform', 'drawImage', 'fillText', 'strokeText', 'putImageData', 'setLineDash', 'quadraticCurveTo', 'bezierCurveTo']) can[k] = none;
  Object.setPrototypeOf(can, rest);
  const mk2d = cv => Object.assign(Object.create(can), { canvas: cv, fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, font: '', imageSmoothingEnabled: false });
  const mkEl = tag => { const el = { tagName: String(tag).toUpperCase(), style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, children: [], width: 300, height: 150, hidden: false, innerHTML: '', innerText: '',
      appendChild(c) { return c; }, removeChild() {}, remove() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 590, height: 190 }), focus() {}, click() {}, toDataURL: () => 'data:,' };
    let c2 = null; el.getContext = () => c2 || (c2 = mk2d(el)); return el; };
  const mem = {};
  const ctx = { console, Math, Date, JSON, assert: o.assert || ((cond, msg) => { if (!cond) throw new Error(msg); }), mem, tally,
    performance: { now: () => tally.now },
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem(k, v) { mem[k] = String(v); }, removeItem(k) { delete mem[k]; } },
    document: { createElement: mkEl, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: mkEl('body'), head: mkEl('head'), documentElement: mkEl('html'), activeElement: null, title: '' },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    navigator: { userAgent: 'node' }, location: { href: '', search: '', hash: '' }, Image: function () { return mkEl('img'); },
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1 };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  for (const f of RULES.concat('show', 'sfx', 'shade', 'yard', 'places', 'village', 'province', 'lands', 'rooms')) vm.runInContext(read('js/' + f + '.js'), ctx, { filename: f + '.js' });
  // what the page gives them, which they only call: none of it is under test here
  vm.runInContext('var ui = {}; var render = () => {}, save = () => {}, showEvent = () => {}, checkEnd = () => {}, ACTIONS = { landleave() {} }; var QUICK = ' + (o.quick ? 'true' : 'false') + ';' + (o.helpers || ''), ctx);
  return (fn, ...args) => vm.runInContext('(' + fn.toString() + ')(' + args.map(v => JSON.stringify(v)).join(', ') + ')', ctx);      // (whatever is handed to it besides goes in as it is written down: numbers, words, lists)
}

module.exports = { drawingGame };
