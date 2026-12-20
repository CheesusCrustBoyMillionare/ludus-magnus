// What a frame of the busiest pictures costs, in a real browser, and whether a change to the painting code changed a
// single dot of them. Each scene is set up in a campaign made the same way every time (the same men, the same fight,
// the same weather: the random numbers and the clock are the tool's), and then played a frame at a time, a sixtieth
// of a second apart, with the page left to put each frame on the screen before the next is begun. Needs Playwright
// and the Chromium that comes with it (npm i playwright; npx playwright install chromium). Run from the project folder:
//   node tools/frames.js                     every scene: milliseconds to a frame (the mean, the worst one in twenty,
//                                            and the worst of all), and how many blocks and pictures were laid on
//                                            canvases in a frame
//   node tools/frames.js tourney oak         only those scenes
//   node tools/frames.js --from main         the same for the scripts of a commit, beside those as they stand
//   node tools/frames.js --dots              whether every canvas on the page is the same, dot for dot, at every tenth
//   node tools/frames.js --dots --from HEAD  frame of every scene, for the scripts as they stand and those of a commit
//                                            (ends with 1 if any is not)
//   --frames 240                             how many frames to time (after a second or so to settle; a fight, after
//                                            its opening card)
//   --runs 3                                 how many times to play each scene (each figure is the middle one); three
//                                            times, by turns with the other state of the scripts, when there is one
// The browser here has no graphics card, so what the card does to a finished picture (shade.js) is left out: what is
// timed is what the processor paints, which is the whole of it on a machine whose card the browser will not use. It
// is a different machine from the player's: compare one state of the scripts with another, on one machine.
// The scenes: yard (the school), town (the street), market (inside the slave market), arena (a fight on an ordinary
// day of games, three to a side), tourney (the final of a tournament: five to a side before the full stands), wild (a
// fight out in the province), province (the map), oak and waterfall (two landmarks).
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.error('This needs Playwright: npm i playwright (and npx playwright install chromium).'); process.exit(2); }

const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const FRAMES = +(opt('--frames') || 240), FROM = opt('--from'), DOTS = argv.includes('--dots'), RUNS = DOTS ? 1 : +(opt('--runs') || (FROM ? 3 : 1));
const SCENES = ['yard', 'town', 'market', 'arena', 'tourney', 'wild', 'province', 'oak', 'waterfall'];
const asked = argv.filter((a, i) => !a.startsWith('--') && !['--frames', '--from', '--runs'].includes(argv[i - 1]));
for (const a of asked) if (!SCENES.includes(a)) { console.error('No scene "' + a + '". The scenes: ' + SCENES.join(' ')); process.exit(2); }
const scenes = asked.length ? asked : SCENES;

// The scripts of a commit, in a folder of their own.
function treeOf(commit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ludus-frames-'));
  const tar = spawnSync('git', ['archive', '--format=tar', commit], { cwd: root, maxBuffer: 1 << 30 });
  if (tar.status) { console.error(String(tar.stderr)); process.exit(2); }
  spawnSync('tar', ['-x', '-C', dir], { input: tar.stdout });
  return dir;
}
// A server for a folder, on a port of its own (as tools/serve.js, with nothing kept).
function serve(dir) {
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.mp3': 'audio/mpeg' };
  const srv = http.createServer((req, res) => {
    const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// This is run in the page, before any script of the game: the random numbers, the clock and the frames are the tool's.
function takeOver() {
  let seed = 20261220; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
  window.__frames = { now, raf, t: 100000, asked: [], blocks: 0 };
  performance.now = () => window.__frames.t; Date.now = () => 1766200000000 + window.__frames.t;
  window.requestAnimationFrame = fn => { window.__frames.asked.push(fn); return window.__frames.asked.length; };
  window.cancelAnimationFrame = () => {};
  // (and what is put off for so long: it comes due by the tool's clock, at the frame it would come in, however long the
  // frames take on this machine; with the page's own clock, a slower state of the scripts would see it a frame later)
  let tid = 0; const later = window.__frames.later = new Map();
  window.setTimeout = (fn, ms, ...a) => { later.set(++tid, { at: window.__frames.t + (+ms || 0), fn, a }); return tid; };
  window.setInterval = (fn, ms, ...a) => { const id = ++tid, go = () => { later.set(id, { at: window.__frames.t + Math.max(1, +ms || 0), fn: () => { go(); fn(...a); }, a: [] }); }; go(); return id; };
  window.clearTimeout = window.clearInterval = id => { later.delete(id); };
  window.requestIdleCallback = fn => { later.set(++tid, { at: window.__frames.t, fn, a: [{ didTimeout: false, timeRemaining: () => 8 }] }); return tid; };      // (the time a page is idle is once a frame, here)
  window.cancelIdleCallback = id => { later.delete(id); };
  // (no sound: what the sound does is done by its own clock, which is the machine's)
  window.AudioContext = window.webkitAudioContext = window.OfflineAudioContext = undefined; window.Audio = function () { return { play: () => Promise.resolve(), pause() {}, addEventListener() {}, load() {} }; };
  const P = CanvasRenderingContext2D.prototype;      // (what is laid on a canvas: every block and every picture)
  for (const k of ['fillRect', 'drawImage', 'fill', 'putImageData', 'fillText']) { const f = P[k]; P[k] = function () { window.__frames.blocks++; return f.apply(this, arguments); }; }
}
// And this sets a scene up, once the game is loaded. (The same campaign every time: a school with every building as
// high as it goes and eleven men, the weather and the hour of a fixed clock.)
function setUp(scene) {
  if (typeof titleOn === 'function' && titleOn() && typeof titleClose === 'function') titleClose();
  for (const k of ['smooth', 'glow', 'bend', 'mood', 'mirror']) shadeOn[k] = false;
  newGame(); afterLoad();
  G.denarii = 50000; G.fame = 3000;
  for (const k of Object.keys(G.fac)) G.fac[k] = facMax(k);
  while (G.roster.length < 11) G.roster.push(welcome(makeGladiator(700 + G.roster.length * 40)));
  render();
  const men = G.roster.filter(g => !g.beast).slice(0, 5).map(g => JSON.parse(JSON.stringify(g)));
  const fightOf = (n, o) => { ui.watch = true; const foes = []; for (let i = 0; i < n; i++) foes.push(makeGladiator(900)); openArena(createBattle(men.slice(0, n), foes, Object.assign({ names: ['Your ludus', 'Their house'] }, o)), {}, 'frames'); };
  if (scene === 'yard') { vil.inside = 'ludus'; render(); }
  else if (scene === 'town') { vil.inside = null; vil.out = null; render(); }
  else if (scene === 'market') { vil.inside = 'market'; vil.insideT = performance.now(); render(); }
  else if (scene === 'arena') fightOf(3, { tier: 2 });
  else if (scene === 'tourney') fightOf(5, { tier: 4 });
  else {
    wildMap(); wildEnter(); render();
    if (scene === 'wild') fightOf(5, { wild: { ground: 'wood' }, hunt: true });
    if (scene === 'oak') landEnter(OAK.name, true);
    if (scene === 'waterfall') landEnter(WATERFALL.name, true);
  }
  return !!(typeof fight !== 'undefined' && fight);
}
// n frames, each after the page has shown the last. Gives what each took (with the canvases made to finish what they
// were told: a dot read back from each that is on the page), or with dots, a fingerprint of every canvas on the page
// at every tenth frame.
async function play({ n, dots }) {
  const F = window.__frames, took = [], prints = [];
  const shown = () => Array.from(document.querySelectorAll('canvas')).filter(c => c.width && c.height && c.offsetWidth);
  for (let i = 0; i < n; i++) {
    await new Promise(ok => F.raf(ok));
    const t0 = F.now();
    F.t += 1000 / 60;
    for (const [id, w] of Array.from(F.later).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])) if (w.at <= F.t && F.later.get(id) === w) { F.later.delete(id); if (typeof w.fn === 'function') w.fn(...w.a); }
    const q = F.asked; F.asked = [];
    for (const fn of q) fn(F.t);
    for (const c of shown()) { const x = c.getContext('2d'); if (x) x.getImageData(0, 0, 1, 1); }
    took.push(F.now() - t0);
    if (dots && i % 10 === 9) {
      let h = 0x811c9dc5;
      for (const c of shown()) { const x = c.getContext('2d'); if (!x) continue; const d = new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer); h = Math.imul(h ^ c.width, 16777619); for (let j = 0; j < d.length; j++) h = Math.imul(h ^ d[j], 16777619); }
      prints.push((h >>> 0).toString(16));
    }
  }
  return { took, prints };
}

async function run(br, url, scene) {
  const cx = await br.newContext({ viewport: { width: 1280, height: 800 } }), pg = await cx.newPage();      // (a browser of its own: nothing kept from the scene before)
  const errors = [];
  pg.on('pageerror', e => errors.push(e.message));
  await pg.addInitScript(takeOver);
  await pg.goto(url, { waitUntil: 'load' });
  await pg.evaluate(() => document.fonts.ready.then(() => 0));
  const isFight = await pg.evaluate(setUp, scene);
  await pg.evaluate(play, { n: isFight ? 330 : 60 });
  await pg.evaluate(() => { window.__frames.blocks = 0; });
  const { took, prints } = await pg.evaluate(play, { n: DOTS ? Math.max(FRAMES, 120) : FRAMES, dots: DOTS });
  const blocks = await pg.evaluate(() => window.__frames.blocks);
  await cx.close();
  const s = took.slice().sort((a, b) => a - b);
  return { mean: took.reduce((a, b) => a + b, 0) / took.length, worst: s[Math.floor(s.length * 0.95)], most: s[s.length - 1], blocks: blocks / took.length, prints, errors };
}

(async () => {
  const trees = [['now', root]]; if (FROM) trees.unshift([FROM, treeOf(FROM)]);
  const br = await chromium.launch();
  const out = {}, urls = {}, srvs = [];
  for (const [name, dir] of trees) { const srv = await serve(dir); srvs.push(srv); urls[name] = 'http://127.0.0.1:' + srv.address().port + '/index.html'; out[name] = {}; }
  // (each scene is played by the one state of the scripts and the other by turns, RUNS times, and each figure is the
  // middle one of those: a machine that is busy with something else for a moment slows both alike)
  for (const s of scenes) {
    const got = {}; for (const [name] of trees) got[name] = [];
    for (let r = 0; r < RUNS; r++) for (const [name] of trees) { const one = await run(br, urls[name], s); got[name].push(one); for (const e of one.errors) console.error(name + ' ' + s + ': ' + e); }
    for (const [name] of trees) { const all = got[name], mid = k => all.map(o => o[k]).sort((a, b) => a - b)[all.length >> 1]; out[name][s] = { mean: mid('mean'), worst: mid('worst'), most: mid('most'), blocks: mid('blocks'), prints: all[0].prints }; }
  }
  for (const srv of srvs) srv.close();
  await br.close();
  const names = trees.map(t => t[0]), pad = (v, n) => String(v).padStart(n);
  if (DOTS) {
    let bad = 0;
    for (const s of scenes) {
      const a = out[names[0]][s].prints, b = out[names[names.length - 1]][s].prints;
      const diff = names.length > 1 ? a.filter((p, i) => p !== b[i]).length : 0; bad += diff;
      console.log(s.padEnd(10) + (names.length > 1 ? (diff ? diff + ' of ' + a.length + ' frames differ' : 'the same, dot for dot, at all ' + a.length + ' frames') : a.join(' ')));
    }
    process.exit(bad ? 1 : 0);
  }
  console.log('scene'.padEnd(10) + names.map(n => pad(n + ': ms a frame', 22) + pad('1 in 20', 9) + pad('worst', 8) + pad('blocks', 9)).join('   '));
  for (const s of scenes) console.log(s.padEnd(10) + names.map(n => { const r = out[n][s]; return pad(r.mean.toFixed(1), 22) + pad(r.worst.toFixed(1), 9) + pad(r.most.toFixed(1), 8) + pad(Math.round(r.blocks), 9); }).join('   '));
})();
