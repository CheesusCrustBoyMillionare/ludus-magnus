// Whether a change to the painting code changed any picture. Every picture the game can paint without a page (the
// yard, the places of the town and its map, every landmark in every state of its story, every room, the opening
// pictures, fights, the pictures of gear and of men, the land of the province and frames of its map) is painted on a
// canvas that keeps nothing but a fingerprint of what it was told to draw, in order, with the colour, the alpha and
// the way of laying it on that were set at the time; with it go the sheets a place keeps of its depth and its water,
// and what it tells the walker and the graphics card. The scripts as they stand and the scripts of a commit, painted
// so, give the same fingerprints exactly when they paint the same. So after the painting code is tidied, moved or
// shared out, this says whether a single dot of any picture is other than it was. Run from the project folder:
//   node tools/pictures.js                  the scripts as they stand, against those of the last commit
//   node tools/pictures.js --from main~2    against those of another commit (any name git knows)
//   node tools/pictures.js market           only the pictures with that in their names
//   node tools/pictures.js --keep f.json    writes the fingerprints of the scripts as they stand to a file
//   node tools/pictures.js --with f.json    the scripts as they stand, against a file kept so
// It lists the pictures that differ (--all for every one of them and not the first forty) and ends with 1 if any do.
// What it cannot see: a change that leaves the orders as they were (there is none to see), anything that depends on
// reading a picture back (the stand-in canvas reads back nothing, so the sheet of the province's water is empty),
// what the graphics card does to a finished picture, and the interface, which is not a picture.
// What has been painted once is not painted again (a man's sprite, the back of a place), so the orders a picture
// takes depend on what was painted before it. The pictures are therefore painted a piece at a time (the town, one
// landmark, one room, one fight), each piece by a program of its own that has painted nothing else, as many of them
// side by side as the machine has cores for: a landmark more or fewer leaves the fingerprints of the rest as they
// were. Inside a piece the order counts, so a file kept for one word is compared only with a run for the same word.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, spawnSync } = require('child_process');
const root = path.join(__dirname, '..');

// ---- the fingerprint: two running sums over everything a canvas is told
let h1 = 0x811c9dc5, h2 = 0x01000193, orders = 0;
const mixInt = v => { h1 = Math.imul(h1 ^ (v & 0xff), 16777619); h1 = Math.imul(h1 ^ ((v >>> 8) & 0xff), 16777619); h1 = Math.imul(h1 ^ ((v >>> 16) & 0xff), 16777619); h1 = Math.imul(h1 ^ (v >>> 24), 16777619); h2 = (Math.imul(h2, 31) + v) | 0; };
const mixStr = s => { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = (Math.imul(h2, 31) + c) | 0; } mixInt(s.length); };
const mixBytes = d => { let a = h1, b = h2; for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ d[i], 16777619); b = (Math.imul(b, 31) + d[i]) | 0; } h1 = a; h2 = b; mixInt(d.length); };      // (a sheet of a place is a hundred thousand of them)
const mix = v => {
  if (typeof v === 'number') { if (Number.isInteger(v) && Math.abs(v) < 1e9) mixInt(v | 0); else mixStr(Number.isFinite(v) ? v.toFixed(4) : String(v)); }
  else if (typeof v === 'string') mixStr(v);
  else if (typeof v === 'boolean') mixInt(v ? 1 : 2);
  else if (v === undefined || v === null) mixInt(7);
  else if (v.said) mix(v.said);                                                                    // a gradient: what it was made with, and its colours
  else if (typeof v.getContext === 'function') { mixStr('canvas'); mixInt(v.width | 0); mixInt(v.height | 0); }      // another canvas, laid on this one: what was painted on it was counted as it was painted
  else if (v.data && v.width) { mixStr('dots'); mixInt(v.width); mixInt(v.height); mixBytes(v.data); }
  else if (ArrayBuffer.isView(v) && v.BYTES_PER_ELEMENT === 1) mixBytes(v);
  else if (Array.isArray(v) || ArrayBuffer.isView(v)) { mixInt(v.length); for (let i = 0; i < v.length; i++) mix(v[i]); }
  else mixStr('thing');
};
// (what was set on the canvas when it was told to lay something on, as far as that order shows it: the same order in
// another colour is another picture. Nine orders in ten are fillRect, which shows the least.)
const ALL = ['globalAlpha', 'globalCompositeOperation', 'filter', 'shadowBlur', 'shadowColor'], FILL = ALL.concat('fillStyle'), LINE = ALL.concat('strokeStyle', 'lineWidth', 'lineCap', 'lineJoin'), TEXT = ['font', 'textAlign', 'textBaseline'];
const LAYS = { fillRect: FILL, fill: FILL, stroke: LINE, strokeRect: LINE, fillText: FILL.concat(TEXT), strokeText: LINE.concat(TEXT), drawImage: ALL, putImageData: [], clearRect: [], clip: [] };
function watch(ctx, name, args) {
  orders++;
  mixStr(name); mixInt(ctx.canvas.width | 0); mixInt(ctx.canvas.height | 0);
  for (let i = 0; i < args.length; i++) mix(args[i]);
  const set = LAYS[name];
  if (set) for (let i = 0; i < set.length; i++) mix(ctx[set[i]]);
}
// The fingerprint of everything told since the last was taken: how many orders, and the two sums.
const take = () => { const out = orders + ':' + (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'); h1 = 0x811c9dc5; h2 = 0x01000193; orders = 0; return out; };

// ---- what is painted. This is run inside the game (tools/page.js), and so can use nothing that is declared out here
// but PIC, which is handed in: take, the fingerprint; mix and str, whatever else is to go into it.
// (which: the piece to paint, by name, or none for the names of all the pieces; only: the word a picture's name must
// have in it, in small letters, or none)
function paintAll(which, only) {
  const out = {}, want = k => !only || k.toLowerCase().includes(only);
  // Every picture begins the dice afresh from its own name: the same picture every time, and one picture more or fewer leaves the rest as they were.
  const random = Math.random; let seed = 1;
  const dice = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); seed = (h >>> 0) % 2147483646 + 1; };
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // what a place leaves for the walker and the graphics card besides its picture
  const flat = o => { try { return JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : ArrayBuffer.isView(v) ? '[' + v.length + ']' : v)) || ''; } catch (e) { return 'not to be written down'; } };
  const air = () => { if (typeof shadeAir === 'undefined') return; PIC.str(flat(shadeAir)); for (const k of ['heat', 'water', 'rings']) if (shadeAir[k]) shadeAir[k].length = 0; };
  const sheets = tab => {
    if (typeof placeDepth !== 'undefined' && placeDepth) PIC.mix(placeDepth);
    if (typeof placeLake !== 'undefined' && placeLake) { PIC.mix(placeLake[0]); PIC.mix(placeLake[2]); }
    if (typeof placeSolid !== 'undefined') PIC.str(flat(placeSolid[tab]));
    if (typeof placeLit !== 'undefined') PIC.str(flat(placeLit[tab]));
    if (typeof yardHits !== 'undefined') PIC.str(flat(yardHits));
    if (typeof sceneBodies !== 'undefined') PIC.str(flat(sceneBodies));
    air();
  };
  // One picture: painted, and its fingerprint kept under its name. (tab: the place it is of, whose sheets go in with it)
  const shot = (label, fn, tab) => {
    if (!want(label)) return;
    dice(label); PIC.take(); tally.what = label;
    try { fn(); if (tab !== undefined) sheets(tab); else air(); out[label] = PIC.take(); }
    catch (e) { out[label] = 'could not be painted: ' + e.message + ' (' + String(e.stack).split('\n')[1].trim() + ')'; PIC.take(); }
  };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.offsetWidth = w; c.offsetHeight = h; return c; };
  const cv = canvas(1180, 380);
  const HOURS = [[0.3, 'day'], [0.68, 'evening'], [0.85, 'night']], WEATHERS = ['clear', 'rain', 'wind'];
  const column = () => ({ x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] });
  // The pictures are painted a piece at a time, and each piece begins a game of its own. (long: how long it takes beside the others; the longest are begun first)
  const pieces = [], piece = (name, fn, long) => pieces.push([name, fn, long || 0]);

  // ---- the yard, the places of the town and its map: at a school on its first day, and at one that has been played
  // for two hundred days and built up, in each season of its year
  const grow = () => {
    for (let d = 0; d < 200 && !G.over; d++) {
      G.denarii = Math.max(G.denarii, 4000);
      G.roster.forEach(g => { g.activity = pick(['str', 'agi', 'skl', 'rest', 'spar']); });
      while (G.roster.length < 6 && G.market.length) { const m = G.market.pop(); delete m.price; G.roster.push(m); }
      endDay();
      let n = 0; while (G.pendingEvent && n++ < 40) { const pe = G.pendingEvent, E = EVENTS[pe.id]; let o = E.opts[(d + n) % E.opts.length]; if (o.ok && !o.ok(pe.c)) o = E.opts[E.opts.length - 1]; o.run(pe.c); G.pendingEvent = null; nextEvent(); }
      G.reports.length = 0;
    }
    for (const k in G.fac) if (typeof G.fac[k] === 'number') G.fac[k] = Math.max(G.fac[k], 3);
    G.jobs = G.jobs || [];
  };
  const town = world => () => {
    const map = canvas(1180, 380), plan = []; let day0 = 0;
    for (const season of world === 'grown' ? [0, 1, 2, 3] : [0]) for (const [u, hour] of HOURS) for (const weather of WEATHERS) {
      if (world === 'first' && weather !== 'clear' && hour !== 'day') continue;
      if (season && (weather === 'wind' || hour === 'evening')) continue;
      const tag = `${world}, season ${season}, ${hour}, ${weather}`;
      const at = (i, paint) => () => { if (world === 'grown') G.day = day0 - (day0 % (SEASON * 4)) + SEASON * season + 2; yardForce = { weather, u }; tally.now = 100000 + i * 400; paint(); };
      for (const [i, T] of [[0, 7], [1, 7.4], [2, 31.07]]) plan.push([`yard | ${tag} | T ${T}`, at(i, () => drawYard(cv, T)), 'ludus']);
      for (const tab of Object.keys(GUEST)) for (const [i, T] of [[0, 7], [1, 31.07]]) plan.push([`place ${tab} | ${tag} | T ${T}`, at(i, () => drawPlace(cv, T, tab)), tab]);
      if (typeof drawVillage === 'function') for (const [i, T] of [[0, 7], [1, 31.07]]) plan.push([`town map | ${tag} | T ${T}`, at(i, () => drawVillage(map, T))]);
    }
    // (and, at the school that has been played, each place of the town in a week of games, with a festival on and a lot up
    // for auction, by day and by night: who stands in a place and what is set up in it goes by the week)
    if (world === 'grown') for (const [u, hour] of [HOURS[0], HOURS[2]]) for (const tab of Object.keys(GUEST)) plan.push(['place ' + tab + ' | grown, a week of games, ' + hour + ' | T 7', () => {
      const keep = { day: G.day, festival: G.festival, auction: G.auction, streak: G.streak };
      G.day = day0; G.day += daysToGames(); G.festival = { day: G.day, type: Object.keys(FESTIVALS)[0] }; G.streak = 3; G.auction = { g: G.roster[0] || G.market[0], h: G.houses[0].id, worth: 500, cap: 600, done: false, won: false };
      yardForce = { weather: 'clear', u }; tally.now = 100000;
      try { drawPlace(cv, 7, tab); } finally { Object.assign(G, keep); } }, tab]);
    if (!plan.some(p => want(p[0]))) return;      // (two hundred days take a while to play)
    dice('the town, ' + world); newGame(); wildMap();
    if (world === 'grown') grow();
    day0 = G.day;
    for (const p of plan) shot(p[0], p[1], p[2]);
    yardForce = null; tally.now = 100000;
  };
  piece('town first', town('first'), 1);
  piece('town grown', town('grown'), 3);

  // ---- every landmark: in every state of its story, with each kind of visitor waiting, used and not, and walked about
  // (the states are those the check of the scenes looks at: tools/scenes.js)
  if (typeof LAND_SCENES !== 'undefined') {
    const taleOf = {}, endsOf = {};
    for (const id in TALES) { const t = TALES[id], ends = new Set();
      for (const st of t.steps) { if (st.mark && !taleOf[st.mark]) taleOf[st.mark] = id; for (const o of st.opts || []) for (const fn of [o.run, o.won, o.lost]) if (fn) for (const m of fn.toString().matchAll(/t\.end = (?:[^;']*\? )?'(\w+)'(?: : '(\w+)')?/g)) { ends.add(m[1]); if (m[2]) ends.add(m[2]); } }
      for (const k in (t.lore || {})) ends.add(k); endsOf[id] = [...ends]; }
    for (const name of Object.keys(LAND_SCENES)) piece('land ' + name, () => {
      dice('the country'); newGame(); wildMap(); G.field = column(); wildPacks();
      const L = LAND_SCENES[name], id = taleOf[name], W = wildMap(), day0 = G.day, realSites = landSites; let fake = null, n = 0;
      W.tales = W.tales || {}; W.used = W.used || {};
      landSites = m => (fake ? fake(m) : realSites(m));
      const set = o => {
        if (id) { if (o.tale) W.tales[id] = JSON.parse(JSON.stringify(o.tale)); else delete W.tales[id]; }
        if (o.used) W.used[name] = G.day; else delete W.used[name];
        fake = o.wait === 'tale' ? (() => [{ kind: 'tale', name: 'Somebody', x: 0, y: 0 }]) : o.wait ? (() => [{ kind: o.wait, errand: true, name: 'Somebody waiting', x: 0, y: 0 }]) : (() => []);
        yardForce = { weather: o.weather || 'clear', u: o.u };
        prov.scene = o.live ? { name, t0: performance.now() - 5000, told: null, look: '', hover: null } : null;
      };
      // (what of it can be gone up to, as well as its picture)
      const spots = () => PIC.str(flat(L.spots(L.facts()).map(s => [s.id, s.name, s.box, s.at, s.mark, s.look, typeof s.go])));
      try {
        const states = [null];
        if (id) { states.push({ step: 0 }, { step: 1 }, { step: 1, help: true, asked: true, paid: true, proof: true, seen: true, child: true, tasted: true, bought: true }, { step: 2 }); for (const e of endsOf[id]) states.push({ step: 2, done: day0, end: e }); }
        for (const tale of states) for (const wait of [null, 'tale', 'errand_fetch', 'errand_fight', 'errand_give']) {
          const tag = `land ${name} [${tale ? tale.end || 'step ' + tale.step + (tale.help ? ', helped' : '') : 'no story'}${wait ? ', ' + wait : ''}]`;
          for (const [u, used, live] of wait ? [[0.3, false, true], [0.85, true, false]] : [[0.3, false, false], [0.3, true, true], [0.68, true, true], [0.85, false, false], [0.85, true, true]]) {
            n++;
            shot(tag + (used ? ' used' : '') + (live ? ' walked' : '') + ' at ' + u, () => { set({ tale, wait, used, live, u }); if (live) for (let i = 0; i < 6; i++) landStep(0.05); drawPlace(cv, 7 + (n * 7.31) % 240, L.key); spots(); }, L.key);
          }
          if (!wait) shot(tag + ' in rain', () => { set({ tale, wait, used: true, live: true, u: 0.3, weather: 'rain' }); landStep(0.05); drawPlace(cv, 31, L.key); }, L.key);
        }
        // (and the other three seasons, as it stands with no story)
        for (const season of [1, 2, 3]) {
          G.day = day0 + SEASON * season;
          shot(`land ${name} | season ${season}`, () => { set({ u: 0.3, live: true }); for (let i = 0; i < 6; i++) landStep(0.05); drawPlace(cv, 12.5, L.key); }, L.key);
          shot(`land ${name} | season ${season}, ${season === 3 ? 'snow' : 'wind'}`, () => { set({ u: 0.3, live: false, weather: season === 3 ? 'rain' : 'wind' }); drawPlace(cv, 12.5, L.key); }, L.key);
        }
      } finally { landSites = realSites; prov.scene = null; yardForce = null; }
    });
  }

  // ---- every room: empty, barred with a find in it, and with the column resting
  if (typeof ROOMS !== 'undefined') for (const key of Object.keys(ROOMS)) piece('room ' + key, () => {
    dice('the rooms'); newGame(); wildMap(); G.field = column(); wildPacks();
    const view0 = roomView, bare = roomShown(key); let view = null; roomView = () => view;
    try {
      for (const [V, state] of [[null, 'empty'], [Object.assign({}, bare, { node: 'find', foes: ['chief', 'man', 'wolf', 'boar', 'man', 'bear', 'lion', 'man'] }), 'barred, and a find'], [Object.assign({}, bare, { live: true, node: 'rest' }), 'the column resting']])
        for (const u of [0.3, 0.85]) shot(`room ${key} | ${state} | at ${u}`, () => { yardForce = { weather: 'clear', u }; view = V; drawPlace(cv, 7, key); }, key);
    } finally { roomView = view0; yardForce = null; }
  });

  // ---- the opening pictures: each as it stands at its end, and each run of them as it is played
  piece('openings', () => {
    dice('the openings'); newGame(); wildMap();
    for (const key of Object.keys(PLACE_SCENES)) { if (GUEST[key] || /^(land_|room_)/.test(key)) continue; for (const T of [3, 9.5]) shot(`scene ${key} | T ${T}`, () => drawPlace(cv, T, key), key); }
    if (typeof CINES === 'undefined') return;
    for (const name of Object.keys(CINES)) {
      let list = []; try { list = typeof CINES[name].list === 'function' ? CINES[name].list() : CINES[name].list; } catch (e) { out['opening ' + name] = 'could not be painted: ' + e.message; }
      list.forEach((sc, i) => { for (const u of [0.4, 3, 12]) shot(`opening ${name} ${i + 1} | ${u} s in`, () => { cine = { list, i, cv, t0: performance.now() / 1000 - u }; try { cinePaint(7 + u); } finally { cine = null; yardForce = null; } }, sc.key); });
    }
  });

  // ---- fights: each fought from its first moment to its last and painted ten times a second, a second of it to a fingerprint
  const fightOf = (name, make, o) => piece('fight ' + name, () => {
    const secs = o.secs || 45, label = s => `fight ${name} | second ${s + 1}`;
    if (!Array.from({ length: secs }, (x, s) => label(s)).some(want)) return;
    dice('fight ' + name); newGame(); if (o.day) G.day = o.day;
    yardForce = o.force || null;
    const fc = canvas(1280, 720), ctx = fc.getContext('2d'), B = make();
    // (a second that is not asked for is fought all the same, or the one after it would be another second)
    const second = s => { for (let f = 0; f < 30; f++) {
      if (B.hands && B.take) fightAs(B, myMen(B)[0]);
      if (B.hands && B.me) { const k = (s * 30 + f) % 135; if (k % 15 === 0) { handUp(B); handMove(B, k === 45 ? -1 : 1, k === 75 ? 1 : 0); if (k < 60) handDown(B, 'strike'); else if (k === 90) handDown(B, 'step'); }
        const M = B.moment; if (M && M.mine && !M.said && M.left < M.dur * 0.6) handWard(B, (s * 30 + f) * 37 % 360); }
      stepBattle(B, 1 / 30); tally.now += 1000 / 30; if (f % 3 === 2) drawBattle(ctx, B);
    } };
    try { for (let s = 0; s < secs && !(B.over && B.outro >= B.outroEnd); s++) { if (want(label(s))) shot(label(s), () => second(s)); else { dice(label(s)); second(s); } } }
    finally { yardForce = null; tally.now = 100000; }
  }, 2);
  if (typeof drawBattle === 'function') {
    const man = (cls, b) => makeGladiator(b || 30, { cls }), styles = Object.keys(CLASSES);
    const men = (n, from, b) => Array.from({ length: n }, (x, i) => man(styles[(from + i) % styles.length], b));
    fightOf('in the village pit', () => createBattle(men(1, 0), men(1, 1), { tier: 0, mercy: [0, 0], names: ['Your ludus', 'Another house'] }), {});
    fightOf('three a side', () => createBattle(men(3, 0), men(3, 2), { tier: 2, mercy: [0.2, 0], names: ['Your ludus', 'Another house'] }), { force: { weather: 'rain', u: 0.4 } });
    fightOf('to the death at Rome', () => createBattle(men(2, 3, 60), men(2, 1, 60), { tier: 4, death: true, mercy: [0, 0] }), {});
    fightOf('in winter', () => createBattle(men(2, 2), men(2, 4), { tier: 1, mercy: [0, 0] }), { day: SEASON * 3 + 3, force: { weather: 'rain', u: 0.3 } });
    fightOf('with his own hands', () => createBattle(men(2, 0), men(2, 3), { tier: 1, hands: true, mercy: [0, 0] }), {});
    fightOf('a hunt', () => createBattle(men(3, 1), Object.keys(BEASTS).map(k => makeBeast(k, 30)), { tier: 3, hunt: true, mercy: [0, 0], names: ['Your ludus', 'The beasts'] }), {});
    // (on each of the grounds of the province: the wood with beasts in it, the crag in a wind, the camp after dark by its fire, and the old stones in winter with snow lying)
    for (const wild of Object.keys(WILD_GROUND)) fightOf('in the country, ' + wild, () => createBattle(men(3, 0), wild === 'forest' ? ['wolf', 'boar', 'bear'].map(k => makeBeast(k, 30)) : men(3, 2), { wild, hunt: wild === 'forest', mercy: [0, 0], names: ['Your school', 'Whoever was there'] }), { secs: 30, day: wild === 'ruin' ? SEASON * 3 + 3 : 0, force: { weather: wild === 'rock' ? 'wind' : wild === 'ruin' ? 'rain' : 'clear', u: wild === 'camp' ? 0.85 : 0.4 } });
  }

  // ---- the pictures of gear, of men and of beasts, and the small signs
  piece('gear and faces', () => {
    dice('gear and faces'); newGame();
    if (typeof paintItem === 'function') {
      // (the piece itself, as it is painted the first time it is shown: after that the page sets down the sheet kept of it)
      const item = (label, said) => shot('gear ' + label, () => { const c = canvas(72, 72); c.dataset.item = said.join(':'); if (typeof paintItemOn === 'function') paintItemOn(c, c.dataset.item); else paintItem(c); });
      for (const slot of SLOTS) for (let r = 0; r <= 6; r++) for (const cls of slot === 'weapon' ? Object.keys(CLASSES) : ['']) { item(`${slot}, grade ${r}${cls ? ', ' + cls : ''}`, [slot, r, cls, '', '', '', 11 + r]); if (r === 4) item(`${slot}, grade ${r}${cls ? ', ' + cls : ''}, a master's`, [slot, r, cls, cls || 'murmillo', 1, '', 11]); }
      if (typeof RELICS !== 'undefined') for (const k in RELICS) item('relic ' + k, [RELICS[k].slot, RELICS[k].r, '', '', '', k, 5]);
    }
    if (typeof drawPortrait === 'function') {
      const faces = G.roster.concat(G.market).concat(Object.keys(CLASSES).map(cls => makeGladiator(45, { cls })));
      faces.forEach((g, i) => { g.wins = i * 3; g.injury = i % 4 === 3 ? 2 : 0; g.morale = 20 + (i * 17) % 80; shot(`face ${i + 1}, ${g.cls}`, () => drawPortrait(canvas(96, 112), g, 0)); shot(`face ${i + 1}, ${g.cls}, of another house`, () => drawPortrait(canvas(48, 56), g, 1, '#5a8fc0', '#2f4f73')); });
      for (const k of Object.keys(BEASTS)) shot('face of a ' + k, () => drawPortrait(canvas(96, 112), makeBeast(k, 30), 1));
    }
    if (typeof ICONS !== 'undefined' && typeof drawIcon === 'function') shot('the small signs', () => { const c = canvas(64, 64).getContext('2d'); for (const k of Object.keys(ICONS)) drawIcon(c, k, 0, 0, 2); });
    // those who are no fighters: the five lanistae and the three powers of the town, as they are and with the face a
    // feud or a favour gives them; every name in every post of the household, in the four grades by turns; and each
    // post with nobody in it
    if (typeof FOLK !== 'undefined' && typeof drawPortrait === 'function') {
      for (const k of Object.keys(FOLK)) { const d = houseDef(k); for (const mood of ['', d ? 'angry' : 'proud']) shot(`folk ${k}${mood ? ', ' + mood : ''}`, () => drawPortrait(canvas(96, 112), folkMan(FOLK[k], k, 0, mood), 1, d && d.col, d && d.colD)); }
      for (const role of Object.keys(FOLK_POST)) {
        STAFF_NAMES.forEach((name, i) => shot(`folk ${role}, ${name}`, () => drawPortrait(canvas(96, 112), folkMan(folkFace(name, role), name, 1 + i % 4), 1)));
        shot(`folk ${role}, nobody`, () => drawPortrait(canvas(96, 112), folkMan(folkVacant(role)), 1));
      }
    }
  });

  // ---- the land of the province, in summer and under snow: what is painted of it and what the painting leaves (where
  // each landmark came to stand, the foot of every house, what is kept to be painted over the column), then frames of
  // its map from one end of it to the other with all of it seen, the chart of the whole, and the map under its fog
  if (typeof provLand === 'function') for (const season of [0, 3]) piece('province, season ' + season, () => {
    const tag = `province, season ${season}`, stops = [], frames = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) stops.push([Math.round(WILD.W * (i + 0.5) / 6), Math.round(WILD.H * (j + 0.5) / 4)]);
    for (const [x, y] of stops) for (const [weather, u] of [['clear', 0.4], ['rain', 0.4], ['clear', 0.85]]) frames.push([`${tag} | the map at ${x},${y}, ${weather} at ${u}`, x, y, weather, u]);
    const names = [tag + ' | the land', tag + ' | the chart of the whole', tag + ' | the map under its fog'].concat(frames.map(f => f[0]));
    if (!names.some(want)) return;      // (the land takes ten seconds to paint)
    dice(tag); newGame(); wildMap(); G.day = SEASON * season + 2; prov.land = null; prov.making = null;
    PIC.take(); tally.what = names[0];
    try { provLand(); PIC.str(flat([prov.marks, prov.houses, (prov.overs || []).map(o => [o.x0, o.x1, o.y0, o.base, !!o.tree])])); if (want(names[0])) out[names[0]] = PIC.take(); }
    catch (e) { out[names[0]] = 'could not be painted: ' + e.message + ' (' + String(e.stack).split('\n')[1].trim() + ')'; return; }
    G.tally.wins = 1; wildEnter();
    const pc = canvas(PROV.VW * 2, PROV.VH * 2), M = wildMap(), fog = M.fog.slice();
    try {
      shot(names[2], () => { yardForce = { weather: 'clear', u: 0.4 }; drawProvince(pc, 7); });
      for (let i = 0; i < Math.ceil(WILD.FW * WILD.FH / 8); i++) M.fog[i] = 255;      // (all of it walked)
      for (const [label, x, y, weather, u] of frames) shot(label, () => { G.field.x = x; G.field.y = y; yardForce = { weather, u }; for (const T of [7, 7.4, 31.07]) drawProvince(pc, T); });
      shot(names[1], () => { yardForce = { weather: 'clear', u: 0.4 }; prov.big = true; try { drawProvince(pc, 7); } finally { prov.big = false; } });
    } finally { M.fog = fog; G.field = null; yardForce = null; }
  }, 4);

  pieces.sort((a, b) => b[2] - a[2]);
  try { if (which) pieces.find(p => p[0] === which)[1](); }
  finally { Math.random = random; }
  return JSON.stringify(which ? out : pieces.map(p => p[0]));
}

// ---- one piece of the pictures of one tree of the scripts (or, with no piece named, the names of its pieces),
// which writes what it found and ends
if (process.argv[2] === '--piece') {
  const [tree, piece, word] = process.argv.slice(3);
  const { drawingGame } = require('./page');
  const game = drawingGame({ quick: true, root: tree, more: ['intro', 'art'], watch, globals: { PIC: { take, mix, str: s => mixStr(String(s)) } } });
  process.stdout.write(game(paintAll, piece || '', word || ''));
  return;
}

// ---- the whole of it
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1] || ''; };
const from = opt('--from'), keep = opt('--keep'), kept = opt('--with');
const all = args.includes('--all'); if (all) args.splice(args.indexOf('--all'), 1);
const word = (args[0] || '').toLowerCase();
const fail = msg => { console.error(msg); process.exit(2); };
if (args.length > 1 || (args[0] || '').startsWith('--') || keep === '' || kept === '' || from === '') fail('node tools/pictures.js [--from <commit>] [--keep <file> | --with <file>] [--all] [word]');

// The scripts of a commit, written out where they can be painted from.
function treeOf(ref) {
  const ls = spawnSync('git', ['ls-tree', '--name-only', ref, 'js/'], { cwd: root, encoding: 'utf8' });
  if (ls.status !== 0) fail('git does not know ' + ref + ': ' + String(ls.stderr || ls.error || '').trim());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ludus-pictures-'));
  fs.mkdirSync(path.join(dir, 'js'));
  for (const f of ls.stdout.split('\n').filter(f => f.endsWith('.js'))) fs.writeFileSync(path.join(dir, f), spawnSync('git', ['show', ref + ':' + f], { cwd: root, maxBuffer: 1 << 26 }).stdout);
  return dir;
}
// Every picture of each of these trees: the pieces of all of them wait in one line, the longest first, and as many are
// painted at a time as the machine has cores to spare; what the pieces of a tree found is put together.
function paint(trees) {
  const ask = (tree, piece) => new Promise((done, failed) => {
    const p = spawn(process.execPath, [__filename, '--piece', tree, piece, word], { stdio: ['ignore', 'pipe', 'pipe'] });
    let got = '', said = '';
    p.stdout.on('data', d => { got += d; }); p.stderr.on('data', d => { said += d; });
    p.on('error', failed);
    p.on('close', code => { try { if (code !== 0) throw new Error('ended with ' + code); done(JSON.parse(got)); } catch (e) { failed(new Error((piece || 'the list of the pieces') + ' of ' + tree + ' failed (' + e.message + '): ' + said.trim().split('\n').slice(0, 6).join(' | '))); } });
  });
  return Promise.all(trees.map(tree => ask(tree, ''))).then(lists => {
    const found = trees.map(() => ({})), line = [];
    for (let i = 0; i < Math.max(...lists.map(l => l.length)); i++) lists.forEach((l, t) => { if (i < l.length) line.push([t, l[i]]); });
    const hand = () => (line.length ? (([t, piece]) => ask(trees[t], piece).then(got => { Object.assign(found[t], got); return hand(); }))(line.shift()) : null);
    return Promise.all(Array.from({ length: Math.max(2, os.cpus().length - 2) }, hand)).then(() => found);
  });
}

(async () => {
  const t0 = Date.now();
  let other = null, was = null, whence = '';
  if (kept) { const f = JSON.parse(fs.readFileSync(kept, 'utf8')); if ((f.word || '') !== word) fail(kept + ' was kept for ' + (f.word ? 'the word ' + f.word : 'every picture') + ': it is compared with a run for the same'); was = f.pictures; whence = 'as kept in ' + kept; }
  else if (!keep) { other = treeOf(from || 'HEAD'); whence = 'as they were at ' + (from || 'the last commit'); }
  let now;
  try { const found = await paint(other ? [root, other] : [root]); now = found[0]; if (other) was = found[1]; }
  finally { if (other) fs.rmSync(other, { recursive: true, force: true }); }
  const n = Object.keys(now).length, secs = ((Date.now() - t0) / 1000).toFixed(0);
  const lost = Object.keys(now).filter(k => String(now[k]).startsWith('could not be painted'));
  if (!n) fail('no picture has ' + word + ' in its name');
  if (keep) { fs.writeFileSync(keep, JSON.stringify({ word, pictures: now }, null, 1)); console.log(`${n} pictures of the scripts as they stand, kept in ${keep} (${secs} s)`); }
  else {
    const names = [...new Set(Object.keys(was).concat(Object.keys(now)))], differ = names.filter(k => was[k] !== now[k]);
    for (const k of differ.slice(0, all ? differ.length : 40)) console.log('  ' + k + (was[k] === undefined ? '      (new)' : now[k] === undefined ? '      (gone)' : `\n      was ${was[k]}\n      is  ${now[k]}`));
    if (differ.length > 40 && !all) console.log('  ... (--all lists every one)');
    console.log(differ.length ? `${differ.length} of ${names.length} pictures are not ${whence} (${secs} s)` : `all ${names.length} pictures are ${whence} (${secs} s)`);
    if (differ.length) process.exitCode = 1;
  }
  if (lost.length) { console.log(`${lost.length} could not be painted as the scripts stand: ` + lost.slice(0, 5).map(k => k + ': ' + now[k]).join('; ')); process.exitCode = 1; }
})().catch(e => fail(e.message));
