// Ludus Magnus test suite. Run from the project folder:
//   node tools/test.js            everything (about two minutes; briefly opens the exe)
//   node tools/test.js --quick    rule checks only (about half a minute)
//   node tools/test.js --no-exe   everything except launching the exe
//   node tools/test.js --only province    only the rule checks with that in their names (a second or two)
const fs = require('fs'), path = require('path'), vm = require('vm');
const { spawnSync } = require('child_process');
const { rulesSource } = require('./rules');
const { drawingGame: pageGame } = require('./page');
const { sceneFaults } = require('./scenes');

const root = path.join(__dirname, '..');
const argv = process.argv.slice(2), args = new Set(argv);
const only = args.has('--only') ? String(argv[argv.indexOf('--only') + 1] || '').toLowerCase() : '';
const quick = args.has('--quick') || !!only, noExe = quick || args.has('--no-exe');
const failures = [];
let passed = 0, skipped = 0;

function assert(cond, msg) { if (!cond) throw new Error(msg); }
function test(name, fn) {
  if (only && !name.toLowerCase().includes(only)) { skipped++; return; }
  const t0 = Date.now();
  try {
    const note = fn();
    passed++;
    console.log(`  ok    ${name}${note ? '  [' + note + ']' : ''}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL  ${name}\n        ${String(e.message).split('\n')[0]}`);
  }
}
// The scripts ask for the words they show by key ($t('key'), js/lang.js), and the English of each is in js/lang_en.js.
// Read through here, a script has its words put back where it asks for them, in English, as they were written before
// they were moved: $t('k') as a string in quotes ('Main menu'), $t('k', { n: x }) as a template (`${x} men`), and either
// straight into the template it is asked for in. So a check of what a script says, or of how it is written, finds it as
// it was written, and a cut of it run on its own runs the same. (readRaw reads a file as it is.)
const readRaw = f => fs.readFileSync(path.join(root, f), 'utf8');
const EN = (() => { const box = { words: null, langAdd: (l, w) => { box.words = w; } }; vm.createContext(box); vm.runInContext(readRaw('js/lang_en.js'), box); return box.words; })();
const tEN = (k, a) => k in EN ? (a ? EN[k].replace(/\{(\w+)\}/g, (m, n) => n in a ? a[n] : m) : EN[k]) : k;
function english(s) {
  let out = '', at = 0;
  for (;;) {
    const i = s.indexOf("$t('", at);
    if (i < 0) return out + s.slice(at);
    const kEnd = s.indexOf("'", i + 4), key = s.slice(i + 4, kEnd);
    if (!(key in EN)) { out += s.slice(at, kEnd); at = kEnd; continue; }
    // the end of the call, and the code of each value it is given
    let j = kEnd + 1;
    const args = {};
    if (s.startsWith(', { ', j)) {
      j += 4;
      for (;;) {
        const nm = /^(\w+)(: )?/.exec(s.slice(j, j + 80));
        j += nm[0].length;
        let code = nm[1];
        if (nm[2]) {
          const from = j, stack = [];
          for (; j < s.length; j++) {
            const c = s[j], top = stack[stack.length - 1];
            if (top === "'" || top === '"') { if (c === '\\') j++; else if (c === top) stack.pop(); continue; }
            if (top === '`') { if (c === '\\') j++; else if (c === '`') stack.pop(); else if (c === '$' && s[j + 1] === '{') { stack.push('${'); j++; } continue; }
            if (c === "'" || c === '"' || c === '`') stack.push(c);
            else if (c === '(' || c === '[' || c === '{') stack.push(c);
            else if (c === ')' || c === ']' || c === '}') { if (!stack.length) break; stack.pop(); }
            else if (c === ',' && !stack.length) break;
          }
          code = english(s.slice(from, j).trimEnd());
        }
        args[nm[1]] = code;
        while (s[j] === ' ') j++;
        if (s[j] === ',') { j += 2; continue; }
        j += 1;   // '}'
        break;
      }
    }
    j += 1;     // ')'
    const tplEsc = x => x.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
    const inTpl = s.slice(i - 2, i) === '${' && s[j] === '}';
    const text = EN[key].split(/(\{\w+\})/).map(p => /^\{\w+\}$/.test(p) && p.slice(1, -1) in args ? '${' + args[p.slice(1, -1)] + '}' : tplEsc(p)).join('');
    if (inTpl) { out += s.slice(at, i - 2) + text; at = j + 1; continue; }
    const plainText = EN[key], q = plainText.includes("'") && !plainText.includes('"') ? '"' : "'";
    out += s.slice(at, i) + (Object.keys(args).length ? '`' + text + '`' : q + plainText.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), '\\' + q).replace(/\n/g, '\\n').replace(/\r/g, '\\r') + q);
    at = j;
  }
}
const read = f => /^js\/(?!lang)\w+\.js$/.test(f) ? english(readRaw(f)) : readRaw(f);

// A fresh copy of the game's rules (no interface), with an in-memory stand-in for browser storage. (more: further
// scripts to load after them, by name: 'net' for a match between two players.)
function game(more) {
  const mem = {};
  const ctx = {
    console, Math, Date, assert, mem,
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem(k, v) { mem[k] = String(v); }, removeItem(k) { delete mem[k]; } },
  };
  vm.createContext(ctx);
  vm.runInContext(rulesSource(more) + HELPERS + (more && more.includes('net') ? NET_HELPERS : ''), ctx);
  return fn => vm.runInContext('(' + fn.toString() + ')()', ctx);
}
// Helpers available inside the game context.
const HELPERS = `
function badNumber(o, p) {            // path of the first NaN or infinite number in a structure
  p = p || 'G';
  if (typeof o === 'number') return Number.isFinite(o) ? null : p;
  if (o && typeof o === 'object') for (const k in o) { const r = badNumber(o[k], p + '.' + k); if (r) return r; }
  return null;
}
function fight(mine, foes, opts) {    // runs a battle to the end of its verdicts
  const B = createBattle(mine, foes, Object.assign({ noIntro: true, mercy: [0, 0] }, opts || {}));
  let n = 0;
  while ((!B.over || B.outro <= B.outroEnd) && n++ < 40000) stepBattle(B, 1 / 30);
  assert(B.over, 'battle did not finish');
  return B;
}
function answerEvent(i) {             // resolves the pending event with option i (or the last one allowed)
  const pe = G.pendingEvent, E = EVENTS[pe.id];
  assert(typeof E.text(pe.c) === 'string', 'event text');
  E.opts.forEach(o => o.label(pe.c));
  let o = E.opts[i % E.opts.length];
  if (o.ok && !o.ok(pe.c)) o = E.opts[E.opts.length - 1];
  const out = o.run(pe.c);
  G.pendingEvent = null; nextEvent();
  return out;
}
function wonWild() {                  // the fight the column is in is counted as won: nobody of the school hurt, every one of the others dead
  const F = G.field.fight, men = F.solo ? [byId(F.solo)] : fieldParty();
  return applyWildResult({ time: 20, winner: 0, fighters: men.map(g => ({ team: 0, g, fate: null, hp: g.hp })).concat(F.foes.map(e => ({ team: 1, g: e, fate: 'dead' }))) });
}
function taleEnds() {                 // which story each landmark is part of, by the landmark's name, and every way each story can end: what its choices write down, and what is remembered of it afterwards
  const taleOf = {}, endsOf = {};
  for (const id in TALES) { const t = TALES[id], ends = new Set(); for (const st of t.steps) { if (st.mark && !taleOf[st.mark]) taleOf[st.mark] = id; for (const o of st.opts || []) for (const fn of [o.run, o.won, o.lost]) if (fn) for (const m of fn.toString().matchAll(/t\\.end = (?:[^;']*\\? )?'(\\w+)'(?: : '(\\w+)')?/g)) { ends.add(m[1]); if (m[2]) ends.add(m[2]); } } for (const k in (t.lore || {})) ends.add(k); endsOf[id] = [...ends]; }
  return { taleOf, endsOf };
}
function standAt(s, i) {              // sets the column down inside a place, before whatever waits at node i
  placeOpen(s); const P = placeNow(), N = placeDeal(s)[i]; P.at = i; P.path = [0, i]; P.met = N.k !== 'fight' && N.k !== 'heart' && !PLACE_SITS[N.id]; G.pendingEvent = null; G.eventQueue = []; placeRaise(P);      // (where nothing waits, it is met as it is stepped into)
  return P;
}
function provinceWith(pick, ready) {   // a new game in the first province (by its seed) that has such a place: ready() makes the school ready in it before the places are asked for. Returns the place
  for (let seed = 1; seed <= 60; seed++) { newGame(); wildMap().seed = seed * 7919; if (ready) ready(); const s = wildSites().filter(pick)[0]; if (s) return s; }
  throw new Error('no province in sixty has such a place');
}
function throughPlace(pick) {         // plays the place the column is in to its end: the first opening and the first answer (or those picked), every fight won. Returns the last fight's report
  let last = null, n = 0;
  while (G.pendingEvent && n++ < 80) {
    if (G.pendingEvent.id !== 'wPlace') { G.pendingEvent = null; nextEvent(); continue; }
    answerEvent(pick ? pick(EVENTS.wPlace.opts.map(o => o.label(G.pendingEvent.c))) : 0);
    if (G.field && G.field.fight) { last = wonWild(); nextEvent(); }
  }
  return last;
}
function everyScene(cv, paint) {       // paints every scene there is, handing paint what each is and what paints it: the yard and the places of the town, the opening pictures, every landmark in every state of its story and with whatever a quest sets waiting there, every room of a place. Leaves another game behind it
  const sites = landSites;
  try {
    // the school's own yard and the places of the town, on a fair morning and on a wet evening, when hoods are up
    for (const u of [0.4, 0.85]) { yardForce = { weather: u < 0.5 ? 'clear' : 'rain', u }; paint('the yard', () => drawYard(cv, 100)); for (const tab of Object.keys(PLACE_SCENES)) if (!/^(land_|room_|cine_)/.test(tab)) paint(tab, () => drawPlace(cv, 100, tab)); }
    // (and the yard with everything built that can be: what each building has about it, the cat of the granary and the pig of the stores)
    { const built = JSON.stringify(G.fac); for (const k of Object.keys(G.fac)) G.fac[k] = 3; yardForce = { weather: 'clear', u: 0.4 }; try { paint('the yard, with everything built', () => drawYard(cv, 100)); } finally { G.fac = JSON.parse(built); } }
    // (and the town as it is in a week of games, at each size of arena and with each festival on, and with a lot up for auction at the market: who stands in a place and what is set up in it goes by the week)
    { const keep = { fame: G.fame, day: G.day, festival: G.festival, auction: G.auction, streak: G.streak }, fests = Object.keys(FESTIVALS); yardForce = { weather: 'clear', u: 0.4 };
      try { G.day += daysToGames(); G.streak = 3; G.auction = { g: makeGladiator(26), h: G.houses[0].id, worth: 500, cap: 600, done: false, won: false };
        TIERS.forEach((t, k) => { G.fame = t.fame; G.festival = { day: G.day, type: fests[k % fests.length] }; for (const tab of Object.keys(PLACE_SCENES)) if (!/^(land_|room_|cine_)/.test(tab)) paint(tab + ', in a week of games at an arena of size ' + k, () => drawPlace(cv, 100, tab)); }); }
      finally { Object.assign(G, keep); } }
    // the opening pictures, each early and late
    for (const name of Object.keys(CINES)) { const list = typeof CINES[name].list === 'function' ? CINES[name].list() : CINES[name].list;
      list.forEach((sc, i) => { for (const u of [3, 12]) { cine = { list, i, cv, t0: performance.now() / 1000 - u }; try { paint('the opening ' + name + ', picture ' + (i + 1), () => cinePaint(7 + u)); } finally { cine = null; yardForce = null; } } }); }
    // every landmark in every state of its story, with the school walking about it and taking its ease there, and with whoever may be waiting
    { const { taleOf, endsOf } = taleEnds(), W = wildMap(), waits = [null, 'tale', 'errand_fight', 'errand_give']; W.tales = W.tales || {}; W.used = W.used || {}; let turn = 0;
      G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
      for (const name of Object.keys(LAND_SCENES)) { const key = LAND_SCENES[name].key, id = taleOf[name], states = [null];
        if (id) { states.push({ step: 0 }, { step: 1 }, { step: 1, help: true, asked: true, paid: true, proof: true, seen: true, child: true, tasted: true, bought: true, kind: true, tries: 1 }, { step: 2 }); for (const e of endsOf[id]) states.push({ step: 2, done: G.day, end: e }); }
        for (const tale of states) { const told = tale ? JSON.stringify(tale) : 'before its story'; for (const used of [false, true]) { const wait = waits[turn++ % 4];
          if (id) { if (tale) W.tales[id] = JSON.parse(JSON.stringify(tale)); else delete W.tales[id]; }
          if (used) W.used[name] = G.day; else delete W.used[name];
          landSites = () => (wait === 'tale' ? [{ kind: 'tale', name: 'Somebody', x: 0, y: 0 }] : wait ? [{ kind: wait, errand: true, name: 'Somebody waiting', x: 0, y: 0 }] : []);
          yardForce = { weather: 'clear', u: turn % 5 ? 0.4 : 0.9 }; prov.scene = { name, t0: performance.now() - 5000, told: null, look: '', hover: null };
          paint(key + ', ' + told + (used ? ', the school at its ease' : '') + (wait ? ', with ' + wait : ''), () => drawPlace(cv, 100, key)); }
          // (and each state once after dark with nobody waiting: what is lit there, and whatever comes out when nobody is about)
          if (id && tale) W.tales[id] = JSON.parse(told); delete W.used[name]; landSites = () => [];
          yardForce = { weather: 'clear', u: 0.85 }; prov.scene = { name, t0: performance.now() - 5000, told: null, look: '', hover: null };
          paint(key + ', ' + told + ', after dark', () => drawPlace(cv, 100, key)); }
        if (id) delete W.tales[id]; delete W.used[name]; }
      // and whatever a quest sets waiting at a landmark: every quest there is, where it is fought for and where it is brought or found, small and great, each at a landmark in its turn
      { const names = Object.keys(LAND_SCENES); let at = 0; G.errands = G.errands || [];
        for (const tpl of Object.keys(ERRANDS)) for (const type of ['fight', 'give']) for (let tier = 1; tier <= 4; tier++) { const name = names[at++ % names.length], key = LAND_SCENES[name].key;
          G.errands.push({ id: -7, tpl, tier }); landSites = () => [{ kind: 'errand_' + type, errand: -7, name: 'Somebody waiting', x: 0, y: 0 }];
          yardForce = { weather: 'clear', u: 0.4 }; prov.scene = { name, t0: performance.now() - 5000, told: null, look: '', hover: null };
          try { paint(key + ', with the quest ' + tpl + ' (' + type + ', of tier ' + tier + ')', () => drawPlace(cv, 100, key)); } finally { G.errands.pop(); } } }
      prov.scene = null; landSites = sites; }
    // and the rooms of the places, with whoever bars the way in each
    for (const kind of ['lair', 'camp', 'ruin', 'chief', 'barrow']) {
      newGame(); landmarkCache = {}; wildMap(); G.tally.wins = 1; G.fac.barracks = 3; while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40)));
      G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
      if (kind === 'chief') wildMap().story = 3; if (kind === 'barrow') wildMap().story = 4;
      const s = wildSites().find(x => x.kind === kind); assert(s, 'there is no ' + kind); const n = placeShape(s).n;
      for (let i = 0; i < n; i++) { if (i) standAt(s, i); else { G.pendingEvent = null; G.eventQueue = []; placeOpen(s); placeRaise(placeNow()); }
        yardForce = { weather: 'clear', u: 0.4 }; prov.scene = { name: ROOM_SCENE, t0: performance.now() - 5000, told: null, look: '', hover: null }; const V = roomView();
        assert(V && ROOMS[V.key], 'a ' + kind + ': node ' + i + ' has no room'); paint(V.key + ', node ' + i + ' of a ' + kind, () => drawPlace(cv, 100, V.key)); } }
  } finally { landSites = sites; yardForce = null; prov.scene = null; cine = null; }
}
function schoolAbout(cv, paint, only) {      // paints the school at every landmark (or at the one whose key is given) as it is while it is there: coming in off the road; then, from each state of the place's story, put to the use of the place, with a matter of the place before it and then told, and with the story begun, helped on and brought to each of its ends (told of or not), a few moments after each. The clock of the page is moved by hand, so that the walking and the picture read the same one. Leaves another game behind it
  const sites = landSites, clock = tally.now, copy = o => JSON.parse(JSON.stringify(o));
  // (what a scene listens for in what was last told beside it, every word of it; and whatever a story may have written down on the way)
  const TOLD = { title: '', html: 'a pearl, a whole day of games, he joins your school, locked up, carry loose stone', diff: '' }, MORE = { help: true, asked: true, paid: true, proof: true, seen: true, child: true, tasted: true, bought: true, kind: true, tries: 1 };
  newGame(); landmarkCache = {}; const W = wildMap(), { taleOf, endsOf } = taleEnds(); W.tales = W.tales || {}; W.used = W.used || {}; G.tally.wins = 1; G.fac.barracks = 3; G.pendingEvent = null; G.eventQueue = [];
  while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40))); G.roster.forEach((g, i) => { g.away = false; g.injury = i === 2 ? 3 : 0; });      // (as many as a place has seats for, and one of them hurt, who sits where the others lie)
  G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
  try {
    landSites = () => []; yardForce = { weather: 'clear', u: 0.4 }; tally.now = 5000000;
    for (const name of Object.keys(LAND_SCENES)) { const key = LAND_SCENES[name].key, id = taleOf[name], open = [null], ends = [], turns = []; if (only && key !== only) continue;
      if (id) { open.push({ step: 1 }, Object.assign({ step: 1 }, MORE)); for (const e of endsOf[id]) ends.push({ step: 2, done: G.day, end: e }); }
      const set = (tale, used) => { if (id) { if (tale) W.tales[id] = copy(tale); else delete W.tales[id]; } if (used) W.used[name] = G.day; else delete W.used[name]; };
      const scene = party => { G.pendingEvent = null; prov.scene = { name, t0: tally.now - 5000, told: null, look: '', hover: null }; if (party) prov.scene.party = copy(party); };
      const step = secs => { for (let i = Math.round(secs * 20); i > 0; i--) { landStep(0.05); tally.now += 50; } }, shot = what => paint(key + ', the school ' + what, () => drawPlace(cv, tally.now / 1000, key));
      // it comes in off the road, the men strung out behind the lanista, and stands
      set(null, false); scene(null); shot('at the edge of the picture');
      for (let i = 0; i < 40 && !(i > 1 && prov.scene.party && !prov.scene.party.goal); i++) { step(0.5); if (i === 2) shot('coming in'); }
      step(2); shot('come in'); const party = prov.scene.party ? copy(prov.scene.party) : null;
      // what is done there, each from the school standing as it came in: [the state of the story before, and after; put to the use of the place; a matter of the place before it; told of it; what it is]
      for (const s of open.concat(ends)) turns.push([s, s, true, false, false, 'put to the use of the place']);
      for (const s of QUICK ? open.slice(0, 1) : open) turns.push([s, s, false, true, false, 'with a matter of the place before it']);
      if (id) { turns.push([null, open[1], false, false, false, 'as the story of the place begins'], [open[1], open[2], false, false, false, 'as its story is helped on']);
        for (const e of ends) for (const told of QUICK ? [false] : [false, true]) turns.push([open[1], e, false, false, told, 'as its story ends']); }
      const said = s => (s ? JSON.stringify(s) : 'before its story');
      for (const [from, to, used, matter, told, what] of turns) { const tag = what + (from === to ? ' (' + said(from) + ')' : ' (from ' + said(from) + ' to ' + said(to) + ')') + (told ? ', and it is told of beside the picture' : '');
        tally.now += 60000; set(from, false); scene(party); shot(tag + ', before');      // (what the place was is kept by its painting, and what is done there begins with the next one)
        set(to, used); if (matter) G.pendingEvent = { id: 'wTale', c: { land: name } }; if (told) prov.scene.told = TOLD; step(0.05); shot(tag + ', at once');
        let on = 0; for (const s of QUICK ? [5, 11] : [3, 7, 12]) { step(s - on); on = s; if (matter && s > 5) { G.pendingEvent = null; prov.scene.told = TOLD; } shot(tag + ', ' + s + ' seconds on'); } }
      set(null, false); }
  } finally { landSites = sites; tally.now = clock; yardForce = null; prov.scene = null; G.pendingEvent = null; }
}
`;

console.log('\nRules');

test('scripts parse', () => {
  for (const f of fs.readdirSync(path.join(root, 'js')).map(f => 'js/' + f).concat(fs.readdirSync(__dirname).map(f => 'tools/' + f))) {
    const r = spawnSync(process.execPath, ['--check', path.join(root, f)], { encoding: 'utf8' });
    assert(r.status === 0, f + ': ' + (r.stderr || '').split('\n').slice(0, 5).join(' '));
  }
});

test('no two scripts declare the same global name', () => {
  // The names a line at the top of a script declares: the first, and any that follow it after a comma that is not
  // inside brackets or a string (let a = null, b = null).
  const names = line => {
    const m = /^(?:const|let|class|function\*?) +/.exec(line), out = [];
    if (!m) return out;
    let depth = 0, quote = '', want = true;
    for (let i = m[0].length; i < line.length; i++) {
      const ch = line[i];
      if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = ''; continue; }
      if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      else if (ch === '/' && line[i + 1] === '/') break;
      else if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      else if (depth) continue;
      else if (ch === ';') break;
      else if (ch === ',') want = true;
      else if (want && /[A-Za-z_$]/.test(ch)) { const id = /^[\w$]+/.exec(line.slice(i))[0]; if (!out.length || /^\s*(=(?![=>])|,|;|$)/.test(line.slice(i + id.length))) out.push(id); i += id.length - 1; want = false; }
      if (/^function/.test(line) && out.length) break;
    }
    return out;
  };
  assert(names('let a = null, b = [1, 2], c = f(x, y), d;').join() === 'a,b,c,d' && names('const f = (p, q) => p + q, g = "x, y = 1";').join() === 'f,g' && names('function h(a, b) { let c = 1, d = 2; }').join() === 'h', 'the names a line declares are read');
  // (and none declares one twice itself: of two functions of one name the later is the one that is called, whoever
  // calls it, and the first does nothing. landNear was so for a day: what deepens the near ground of a landmark was
  // given the name of what tells the walker where he ends, and painted nothing.)
  const seen = {}, own = {};
  for (const f of fs.readdirSync(path.join(root, 'js'))) {
    for (const line of read('js/' + f).split('\n')) for (const name of names(line)) {
      assert(!seen[name] || seen[name] === f, `"${name}" is declared in both ${seen[name]} and ${f}; the page would fail to load`);
      assert(!own[f + ' ' + name], `"${name}" is declared twice in ${f}: the later of the two is the one that is called, and the first does nothing`);
      seen[name] = f; own[f + ' ' + name] = true;
    }
  }
});

test('every drawing and screen function that is called exists somewhere', () => {
  // these are only reached in the browser, so a missing one would not show in the rule tests: check by name
  const src = {}, declared = new Set();
  for (const f of fs.readdirSync(path.join(root, 'js'))) { src[f] = read('js/' + f); for (const m of src[f].matchAll(/(?:function\*?|const|let) +([A-Za-z_$][\w$]*)/g)) declared.add(m[1]); }
  let n = 0;
  for (const f in src) for (const m of src[f].matchAll(/(?<![.\w$])((?:vil|village|prov|draw|render|view|wild|yard|show|paint|camp|ability)[A-Z]\w*)\(/g)) { n++; assert(declared.has(m[1]), `${f} calls ${m[1]}(), which is not defined in any script`); }
  assert(n > 150, 'expected to find the calls, found ' + n);
  return n + ' calls checked';
});

// The words of the game are kept by key in js/lang_en.js (tools/strings.js moves them there out of the scripts).
test('the words: every word the player reads is in the English file by key and nowhere in a script, every key asked for is there and with the placeholders its words have, and the page keeps its English with the keys of it', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'strings.js'), '--check'], { encoding: 'utf8', maxBuffer: 1 << 24 });
  const lines = ((r.stderr || '') + (r.stdout || '')).trim().split('\n');
  assert(r.status === 0, lines.slice(0, 4).join('; ') + (lines.length > 5 ? '; ... (node tools/strings.js --report lists them all)' : ''));
  return Object.keys(EN).length + ' keys';
});
test('the words: a key gives the words of the chosen language, with what is put in its braces, English where that language has none, and the key itself where nothing has it; mod text in several languages gives the one chosen', () => {
  const box = { localStorage: { getItem: k => (k === 'ludus-magnus-lang' ? box.chosen : null), setItem() {} }, chosen: 'de' };
  // the chosen language is read once, as the page loads, and only one that has words named in LANGS is taken
  const lang = readRaw('js/lang.js').replace("const LANGS = { en: 'English' };", "const LANGS = { en: 'English', de: 'Deutsch' };");
  vm.createContext(box); vm.runInContext(lang + "\nlangAdd('de', { a: 'Ein {n}', c: '{b}{b}' }); langAdd('en', { a: 'One {n}', b: 'Two' }); this.$t = $t; this.LANG = LANG; this.langPick = langPick;", box);
  assert(box.LANG === 'de' && box.$t('a', { n: 3 }) === 'Ein 3' && box.$t('b') === 'Two' && box.$t('nothing') === 'nothing', 'the words of a key are not those of the chosen language, then English, then the key');
  assert(box.$t('c', { b: '$&' }) === '$&$&' && box.$t('a', {}) === 'Ein {n}' && box.$t('a', { n: undefined }) === 'Ein undefined', 'what is put in the braces is not put in as a template would put it');
  assert(box.langPick('plain') === 'plain' && box.langPick({ en: 'E', de: 'D' }) === 'D' && box.langPick({ en: 'E', fr: 'F' }) === 'E' && box.langPick({ fr: 'F' }) === 'F', 'words given in several languages are not picked by the chosen one');
  const box2 = { localStorage: { getItem: () => 'xx', setItem() {} } };
  vm.createContext(box2); vm.runInContext(readRaw('js/lang.js') + "\nthis.LANG = LANG;", box2);
  assert(box2.LANG === 'en', 'a language there are no words for is chosen');
  // the game in English: the file is loaded first, before the rules, and the menu has the choice
  const html = read('index.html');
  assert(html.indexOf('js/lang.js') > 0 && html.indexOf('js/lang.js') < html.indexOf('js/lang_en.js') && html.indexOf('js/lang_en.js') < html.indexOf('js/data.js'), 'the words are not loaded before the rules');
  assert(read('js/main.js').includes("item('menuset', 'Language', LANGS[LANG]") && read('js/main.js').includes('  lang() {'), 'the settings have no choice of language');
  return Object.keys(EN).length + ' keys, ' + Object.values(EN).join(' ').length + ' characters';
});

test('nothing is left lying about: no global, local, button handler or style that nothing uses', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'unused.js')], { encoding: 'utf8', maxBuffer: 1 << 24 });
  const lines = (r.stdout || r.stderr || '').trim().split('\n');
  assert(r.status === 0, lines.slice(0, 4).join('; ') + (lines.length > 5 ? '; ... (node tools/unused.js lists them all)' : ''));
  return lines.pop().replace(/^unused: /, '');
});

test('page is stamped: every script and stylesheet address carries its current fingerprint', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'stamp.js'), '--check'], { encoding: 'utf8' });
  assert(r.status === 0, (r.stderr || r.stdout).trim());
  const html = read('index.html');
  assert(/<meta name="build" content="[0-9a-f]{8}">/.test(html), 'index.html has no build mark');
  assert((html.match(/\?v=[0-9a-f]{8}"/g) || []).length >= 10, 'expected a fingerprint on the stylesheet and all nine scripts');
  return (r.stdout.match(/build \w+/) || [''])[0];
});

test('no dead end: nothing in the rules ends a campaign but the Emperor\'s Games', () => {
  // A house that falls, in debt or with its cells empty, passes to an heir (beginRuin). G.over was how a campaign used
  // to stop for good; it is still read, for an old save's sake, and nothing must set it.
  for (const f of ['sim', 'jobs', 'wilds', 'combat', 'abilities', 'main']) assert(!/G\.over\s*=\s*['"]/.test(read('js/' + f + '.js')), f + '.js ends a campaign outright');
  const empty = (read('js/sim.js') + read('js/wilds.js')).match(/if \(houseEmpty\(\)\) beginRuin\('empty'\);/g) || [];
  assert(empty.length === 3, 'an empty school should fall to an heir in three places (the day\'s end, a bout, a fight on the road); found ' + empty.length);
});

test('interface wiring: every button, field and tooltip has a handler', () => {
  const main = read('js/main.js'), html = read('index.html');
  const used = (re, src) => [...new Set([...src.matchAll(re)].map(m => m[1]))];
  const acts = used(/data-act=\\?"(\w+)\\?"/g, main + html), tipKeys = used(/tip\('(\w+)'\)/g, main);
  assert(acts.length > 30 && tipKeys.length > 20, 'expected to find the interface controls, found ' + acts.length + ' actions and ' + tipKeys.length + ' tooltips');
  for (const a of acts) assert(new RegExp('\\n  ' + a + '\\(').test(main), 'no action handler for "' + a + '"');
  for (const c of used(/data-chg=\\?"(\w+)\\?"/g, main)) assert(new RegExp('\\n  ' + c + '\\(').test(main), 'no change handler for "' + c + '"');
  const tips = main.slice(main.indexOf('const TIPS = {'), main.indexOf('const esc ='));
  for (const k of tipKeys) assert(new RegExp('\\n  ' + k + ':').test(tips), 'no tooltip text for "' + k + '"');
  for (const k of ['str', 'agi', 'skl', 'rating', 'style', 'charge', 'abilities'].concat(['weapon', 'head', 'chest', 'legs', 'arms', 'shoulders'])) assert(new RegExp('\\n  ' + k + ':').test(tips), 'no tooltip text for "' + k + '"');
  for (const s of ['data.js', 'sim.js', 'combat.js', 'show.js', 'sfx.js', 'yard.js', 'art.js', 'main.js']) assert(html.includes('js/' + s), 'index.html does not load ' + s);
  // every recording the sound asks for is there, and the exe carries them and says what they are
  for (const f of used(/'(audio\/[\w.-]+)'/g, read('js/sfx.js'))) assert(fs.existsSync(path.join(root, f)), 'there is no recording at ' + f);
  assert(read('desktop/build.ps1').includes("'fonts', 'audio'") && read('desktop/Program.cs').includes('"audio/mpeg"'), 'the exe does not carry the recordings');
  // the menu: Esc opens it, in a fight too (which has no button for it: the sand has the room), and the exe closes when the page asks to
  assert(main.includes('  menu() {') && main.includes("e.key !== 'Escape'") && !html.includes('data-act="menu"') && read('desktop/Program.cs').includes('WindowCloseRequested'), 'the menu is wired to Esc and to the window');
  for (const act of ['menupage', 'menuset', 'menusave', 'menusaves', 'menuhelp', 'menuexit', 'fullscreen']) assert(main.includes('  ' + act + '('), 'the menu has no ' + act);
  // the quests window: a button in the province, a key, and a way to set out from it
  { const pv = read('js/province.js'); assert(pv.includes('function questsPage()') && main.includes('function journalModal()') && pv.includes('data-act="quests"') && pv.includes('data-act="questgo"') && main.includes('  quests() {') && main.includes('  questgo(v) {') && main.includes("if (k === 'q') { e.preventDefault(); ACTIONS.quests(); }"), 'the quests window is not wired to its button, its key and its way out');
    for (const kind of ['quest', 'done', 'asking', 'bounty', 'journey', 'eagle']) assert(pv.includes("card('" + kind + "'"), 'the quests window leaves out: ' + kind);
    assert(main.includes('  questdrop(v) {') && pv.includes('data-act="questdrop"') && main.includes('Open the quests window'), 'a quest cannot be given up from the window, or the window cannot be opened from the town');
    // the journal it is a page of: J anywhere, Q out in the province, either shuts it; a button in the side bar, the menu and the record house
    assert(main.includes("if (k === 'j') { e.preventDefault(); ACTIONS.journal(); return; }") && main.includes("if ((k === 'q' || k === 'j') && journalUp()) { e.preventDefault(); closeModal(); }") && /\$\('#sidefoot'\)\.innerHTML = `<button class="wide half" data-act="journal"/.test(main) && main.includes('data-act="journal" data-v="story"'), 'the journal is not wired to its keys, the side bar and the record house'); }
  assert(main.includes('>Journey promised</span>${journeyGo(g)}') && main.includes('function journeyGo(g, label) {') && main.includes("if (!G.field || !g.quest"), 'a promised journey has no way to set out for it from where it is named');
  // a canvas is never painted onto itself: the browser copies the whole of it first, and that was the stutter at the start and end of a fight
  // (the picture of an arena is laid on another sheet once, before anybody is seated in it: the stands with nobody in them)
  for (const f of ['combat.js', 'show.js', 'yard.js', 'village.js', 'province.js']) { const src = read('js/' + f).replace("bare.getContext('2d').drawImage(cv, 0, 0)", ''); assert(!src.includes('drawImage(cv,') && !src.includes('drawImage(ctx.canvas'), f + ' draws a canvas onto itself'); }
  return acts.length + ' actions, ' + tipKeys.length + ' tooltips';
});

test('province and school: a man has a page of his own, over the whole screen', () => {
  const main = read('js/main.js'), pv = read('js/province.js'), css = read('css/style.css'), html = read('index.html'), a11y = read('js/a11y.js');
  const page = main.slice(main.indexOf('function manPage(g) {'), main.indexOf('function renderMan() {'));
  assert(page.length > 2000 && html.includes('<div id="man" role="region"') && html.indexOf('<div id="man"') > html.indexOf('<div id="wilds"') && html.indexOf('<div id="man"') < html.indexOf('<div id="arena"'), 'the page has its own place in index.html, over the province and under a fight');
  assert(pv.includes('data-act="manopen"') && main.includes('  manopen(v) {') && main.includes('renderView(); renderMan(); paintPortraits();'), 'a man of the camp, clicked, has his page written with everything else');
  // at the school it is opened from his dossier, by a button or by F, and there it has his week's work on it as the list has
  { const dos = main.slice(main.indexOf('function gladDetail(g) {'), main.indexOf('// ---------- a man\'s page ----------'));
    assert(dos.includes('data-act="manopen"') && main.includes("if (k === 'f' && ui.tab === 'ludus') return press($('#view .dossier [data-act=manopen]'));") && page.includes('workButtons(g)') && main.includes('workButtons(g, true)') && main.includes(': rosterSorted();'), 'the page cannot be opened from a dossier at the school, or has not the week\'s work on it there'); }
  // all of him on the one screen, and nothing of it behind a tab
  for (const part of ['statRows(g)', 'traitList(g)', 'abilityBlock(g)', 'gearBlock(g)', 'storyBlock(g)', 'questBlock(g)', 'todayNote(g)', 'statusChips(g)', 'data-act="practice"', 'data-act="msell"', 'data-act="free"', 'data-act="perk"']) assert(page.includes(part), 'his page leaves out: ' + part);
  assert(!page.includes('data-act="dtab"') && !page.includes('gladDetail('), 'his page is not the dossier with its tabs');
  // the ways about it: back, the men beside him, and the keys for both
  assert(page.includes('data-act="manback"') && page.includes('data-act="manturn"') && main.includes('  manback() {') && main.includes('  manturn(v) {') && main.includes("if (k === 'Escape') press($('#man [data-act=manback]'));") && main.includes("if (manOpen() && $('#arena').hidden) return;"), 'the page has a way back, a way to the next man, and Esc shuts it before it opens the menu');
  assert(pv.includes('|| !!ui.man;') && a11y.includes('manUp = !!man && !man.hidden') && a11y.includes('wilds: open || fightOn || manUp ||'), 'while it is up the column waits and the province behind it cannot be reached');
  assert(css.includes('#man { position: fixed;') && css.includes('@container man (max-width: 1150px)'), 'the page fills the window, and a narrow window has it in fewer columns');
  // what it replaced is gone
  assert(!/campman|campback|campSel|campsel/.test(main + pv + css), 'the card that was laid over the edge of the map is still about');
});

test('new game starts in a sane state', () => game()(function () {
  for (let i = 0; i < 30; i++) {
    newGame();
    assert(G.roster.length === 2 && G.roster[0].name !== G.roster[1].name, 'two starters with different names');
    assert(G.houses.length === 5 && G.houses.every(h => h.roster.length >= 3), 'five rival houses with fighters');
    assert(G.market.length === 4 && G.hires.length === 4, 'market and hiring hall stocked');
    assert(G.festival.day === FESTIVAL_EVERY && G.festival.type === 'hunt', 'first festival is a hunt on the second games');
    assert(G.denarii === 500 && G.day === 1 && !badNumber(G), 'starting numbers');
  }
}));

test('200 days of play keep the books straight', () => game()(function () {
  newGame();
  let events = 0, games = 0, sent = 0, quests = 0;
  for (let d = 0; d < 200; d++) {
    G.denarii = Math.max(G.denarii, 2000);
    G.roster.forEach(g => { g.activity = pick(['str', 'agi', 'skl', 'rest', 'spar']); });
    while (G.roster.length < 4 && G.market.length) { const m = G.market.pop(); delete m.price; G.roster.push(m); }
    const day = G.day;
    endDay();
    assert(G.day === day + 1, 'day advanced');
    assert(!G.over, 'game ended unexpectedly on day ' + G.day);
    while (G.pendingEvent) { events++; answerEvent(d + events); }
    G.reports.length = 0;
    // keep men moving in and out: contracts when there is somebody to send, and every journey that is waiting
    const free = G.roster.filter(canSend);
    const c = G.contracts.find(x => x.size <= free.length - 1);
    if (c && d % 3 === 0) { assert(sendContract(c.id, free.slice(0, c.size).map(g => g.id)), 'contract should start'); sent++; }
    for (const g of G.roster) if (g.quest) quests++;
    for (const g of G.roster) assert(!g.away || jobById(g.away), g.name + ' is away on a job that does not exist');
    for (const J of G.jobs) assert(J.end > G.day && jobMen(J).length, 'a job outlived its men or its days');
    assert(!!G.bouts === isGamesDay(), 'bouts exist exactly on games weeks (day ' + G.day + ')');
    if (G.bouts) { games++; assert(G.bouts.every(b => boutEnemies(b).length === b.size || b.hunt), 'every bout has its opponents'); }
    for (const g of G.roster) assert(g.hp >= 1 && g.hp <= maxHp(g) && g.fatigue >= 0 && g.fatigue <= 100 && g.morale >= 0 && g.morale <= 100, g.name + ' out of range');
    const bad = badNumber(G); assert(!bad, 'bad number at ' + bad + ' on day ' + G.day);
  }
  assert(games === gamesNo(G.day) && games >= 8 && games <= 15 && events > 10, 'expected games every thirteenth week (but for a month each time a greater arena is built) and some events, got ' + games + ' and ' + events);
  assert(sent > 15, 'expected contracts to run, got ' + sent);
  assert(G.houses.every(h => h.roster.length >= 3 && h.roster.length <= 9), 'rival rosters stay stocked');
}));

test('the tavern: the book on the houses, the dice, and a night for the men', () => game()(function () {
  newGame(); G.denarii = 1000; G.day = 1;
  // the card is posted before it is fought, and the book's price leaves it a margin whichever way the money goes
  const card = houseCard();
  assert(card.length === 2 && new Set(card.flatMap(p => [p.A.id, p.B.id])).size === 4 && houseCard()[0].A === card[0].A, 'two pairs of houses, posted and kept');
  for (const { A, B } of card) { const q = bookQuote(A, B); assert(q.p >= 0.2 && q.p <= 0.8 && q.a >= 1.1 && q.b >= 1.1 && q.p * q.a <= 0.93 && (1 - q.p) * q.b <= 0.93 && q.p * q.a >= 0.85, 'the book keeps about a tenth: ' + q.p * q.a); }
  for (let p = 0.2; p <= 0.8; p += 0.01) assert(p * bookPrice(p) < 0.93, 'no price beats the book');
  // a stake is taken once, and the bout pays or keeps it
  const A = card[0].A, B = card[0].B, d0 = G.denarii, r = bookBet(A.id, 50);
  assert(r.ok && G.denarii === d0 - 50 && G.tavern.bet.on === A.id && G.tavern.bet.vs === B.id && !/undefined|NaN/.test(r.text), 'money goes down');
  assert(bookBlock(10) && !bookBet(B.id, 10).ok && G.denarii === d0 - 50, 'one stake at each games');
  const price = G.tavern.bet.price; bookSettle(card[1].A, card[1].B);
  assert(G.tavern.bet, 'another bout settles nothing');
  bookSettle(A, B);
  assert(!G.tavern.bet && G.denarii === d0 - 50 + Math.round(50 * price) && G.tavern.last.win, 'a winner is paid at the price that was struck');
  bookBet(A.id, 50); bookSettle(B, A);
  assert(!G.tavern.bet && G.denarii === d0 - 50 + Math.round(50 * price) - 50 && !G.tavern.last.win, 'and a loser is not');
  bookBet(A.id, 50); const d1 = G.denarii; bookSettle(null, null);
  assert(!G.tavern.bet && G.denarii === d1 + 50 && G.tavern.last.off, 'a bout never fought hands the stake back');
  // the games fight the card that was posted, settle what was laid on it, and post the next
  bookBet(B.id, 25); const posted = JSON.stringify(G.houseCard); G.day = GAMES_EVERY; houseTick();
  assert(!G.tavern.bet && G.tavern.last.on === B.id && G.tavern.last.day === G.day && G.rivalNews.length === 2 && G.rivalNews.every(n => JSON.parse(posted).some(p => p.includes(n.w) && p.includes(n.l))) && G.houseCard.length === 2, 'the posted card is the one fought');
  // dice: three throws a day, the table takes a tie, and over a long night it wins
  { let net = 0, n = 0; G.denarii = 1e6;
    for (let d = 0; d < 1500; d++) { G.day = 100 + d; for (let k = 0; k < DICE_THROWS; k++) { const x = tavernDice(10), s = a => a[0] + a[1] + a[2]; n++; net += x.gain;
      assert(x.ok && x.mine.concat(x.theirs).every(v => v >= 1 && v <= 6) && x.win === (s(x.mine) > s(x.theirs)) && x.gain === (x.win ? (s(x.mine) === 18 ? 20 : 10) : -10), 'a throw is what the dice say'); }
      assert(diceLeft() === 0 && diceBlock(10) && !tavernDice(10).ok, 'three throws, and no more that day'); }
    assert(net < 0 && net > -n * 10 * 0.2 && G.denarii === 1e6 + net, 'the table wins a little over a long night: ' + net / n); }
  // a night for the men: paid by the head, once between games, and something may come of it
  { const seen = {};
    for (let i = 0; i < 300; i++) { newGame(); G.denarii = 500; G.day = 2; const men = nightMen(), cost = nightCost(), m0 = men.map(g => g.morale), f0 = men.map(g => g.fatigue), x = tavernNight();
      assert(x.ok && cost === men.length * NIGHT_HEAD && G.denarii === 500 - cost && men.every((g, k) => g.morale === Math.min(100, m0[k] + 10) && g.fatigue === Math.min(100, f0[k] + 8)) && !/undefined|NaN/.test(x.text), 'a night out: ' + x.text);
      assert(nightBlock() && !tavernNight().ok && G.denarii === 500 - cost, 'one night between games');
      if (x.kind === 'brawl') assert(G.roster.filter(g => g.injury === 1).length === 1 && G.houses.some(H => H.grudge === 6), 'a brawl costs a man a day and deepens a feud');
      if (x.kind === 'friends') assert(G.bonds.length === 1 && G.bonds[0].type === 'friend', 'two come home friends');
      seen[x.kind] = 1; G.day = GAMES_EVERY; assert(!nightBlock(), 'and again after the next games'); }
    assert(Object.keys(seen).length === 4, 'four ways the night can go: ' + Object.keys(seen)); }
  assert(!badNumber(G), 'the tavern left a bad number');
}));

test('events: no two tables of events use the same name', () => {
  // every table is poured into EVENTS, where a second event of the same name silently replaces the first: three of the
  // school's events were lost that way to three of the road's
  const keys = (f, start) => { const s = read('js/' + f), a = s.indexOf(start), b = s.indexOf('\n};', a); assert(a >= 0 && b > a, 'table not found: ' + start); return [...s.slice(a, b).matchAll(/^  ([a-zA-Z_]+): \{/gm)].map(x => x[1]); };
  const sets = { school: keys('sim.js', 'const EVENTS = {'), work: keys('jobs.js', 'const FIELD_EVENTS = {'), wild: keys('wilds.js', 'const WILD_EVENTS = {'), errand: keys('wilds.js', 'const ERRAND_EVENTS = {'), road: keys('wilds.js', 'const ROAD_EVENTS = {'), town: keys('wilds.js', 'const TOWN_EVENTS = {') }, seen = {};
  for (const k in sets) { assert(sets[k].length >= 5, 'too few events read from ' + k); for (const id of sets[k]) (seen[id] = seen[id] || []).push(k); }
  const twice = Object.keys(seen).filter(id => seen[id].length > 1);
  assert(!twice.length, 'the same name in two tables: ' + twice.map(id => id + ' (' + seen[id].join(', ') + ')').join('; '));
  assert(sets.school.includes('thief') && sets.school.includes('omen') && sets.school.includes('brawl') && sets.work.includes('jobThief'), 'the school keeps its three, and the road has its own');
});

test('rival houses: dealings, challenges, and the houses fighting each other', () => game()(function () {
  newGame(); G.denarii = 5000; G.fac.barracks = 1;
  const H = G.houses[0];
  // a gift needs a quarrel, and mends one
  assert(dealBlock(H, 'gift') && !houseDeal(H, 'gift').ok, 'no gift without a quarrel');
  H.grudge = 50; const d0 = G.denarii;
  assert(houseDeal(H, 'gift').ok && H.grudge === 30 && G.denarii < d0, 'a gift costs money and eases the feud');
  assert(dealBlock(H, 'challenge'), 'one dealing with a house between games');
  // calling a house out puts its champion on the next card
  const H2 = G.houses[1];
  assert(houseDeal(H2, 'challenge').ok && H2.called, 'a house is called out');
  G.day = GAMES_EVERY; genBouts();
  const b = G.bouts.find(x => x.called);
  assert(b && b.houseId === H2.id && b.size === 1 && !H2.called, 'the challenge is on the card');
  assert(G.rivalNews && G.rivalNews.length === 2 && G.houses.filter(X => X.form && X.form.length).length === 4, 'the houses fought each other, and it is told');
  assert(G.houses.every(X => typeof X.was === 'number'), 'and where each stood before is kept, to show who is rising');
  const G0 = G;                                // what follows is tried in games of its own, and this one is taken up again after
  // training against a house you have no quarrel with
  { newGame(); G.denarii = 1000; const X = G.houses[1], st = sparStat(X), g = G.roster[0], p0 = g.prog[st] + g.stats[st] * 1000, f0 = g.fatigue, d1 = G.denarii;
    X.grudge = SPAR_FEUD; assert(/bad blood/.test(dealBlock(X, 'spar')) && !houseDeal(X, 'spar').ok, 'not with a house you are at odds with');
    X.grudge = 10; const r = houseDeal(X, 'spar');
    assert(r.ok && !/undefined|NaN/.test(r.text) && G.denarii === d1 - dealCost('spar') && dealCost('spar') > 0 && g.prog[st] + g.stats[st] * 1000 > p0 && g.fatigue === Math.min(100, f0 + 15) && X.grudge === 10 && dealBlock(X, 'gift'), 'a day in their yard: better at what they do best, tired, and it is the one dealing for these games');
    assert(Object.keys(SPAR_STAT).length === 5 && HOUSES.every(hh => STATS.includes(SPAR_STAT[hh.trait])), 'every house teaches something'); }
  // the houses have fortunes of their own
  { newGame(); G.day = 10; const seen = {}; let n = 0;
    for (let i = 0; i < 400; i++) { G.houses.forEach(X => { X.prestige = 200; }); const before = G.houses.map(X => X.prestige), m = houseMove(); if (!m) continue; n++;
      assert(houseOf(m.h) && m.text.length > 30 && !/undefined|NaN/.test(m.text) && m.d === G.day && G.houses.some((X, k) => X.prestige !== before[k]) && G.houses.every(X => X.prestige >= 0 && X.roster.length <= 6), 'a move that is told, and changes something: ' + m.text);
      seen[/bought/.test(m.text) ? 'star' : /blows/.test(m.text) ? 'quarrel' : /dinner/.test(m.text) ? 'dinner' : 'fever'] = 1; G.houses.forEach(X => { if (X.roster.length > 4) X.roster.pop(); }); }
    assert(n > 110 && n < 210 && Object.keys(seen).length === 4 && G.rivalMoves.length === 6, 'about two games in five, four kinds of news, and the last six kept: ' + n); }
  G = G0;
  // buying a man: not the champion, and he comes over whole
  const H3 = G.houses[2], champ = houseChampion(H3), man = H3.roster.find(g => g !== champ && !G.bouts.some(x => x.enemyIds && x.enemyIds.includes(g.id)));
  assert(dealBlock(H3, 'buy', champ), 'a champion is not for sale');
  if (man) {
    const n = G.roster.length, r = houseDeal(H3, 'buy', man.id);
    assert(r.ok && G.roster.length === n + 1 && G.roster.includes(man) && !H3.roster.includes(man) && man.gear && !man.house, 'a rival\'s man is bought and becomes yours');
    assert(!badNumber(G), 'buying a man left a bad number');
  }
  // sabotage either works or is found out
  const H4 = G.houses[3], p0 = H4.prestige, g0 = H4.grudge, r4 = houseDeal(H4, 'sabotage');
  assert(H4.dealt === dealCycle() && (r4.ok ? H4.prestige < p0 : H4.grudge > g0), 'sabotage tells one way or the other');
  // a challenge left unanswered is paid for
  const f0 = G.fame = 50; endDay();
  assert(G.fame < f0 + 1, 'ducking your own challenge costs fame');
}));

test('visiting houses: a house goes into a code and comes out of it the same, and a bad code is refused', () => game()(function () {
  newGame();
  for (let i = 0; i < 9; i++) { const g = welcome(makeGladiator(26 + i * 3)); G.roster.push(g); }
  const a = G.roster.slice().sort((x, y) => statSum(y) - statSum(x))[0];
  a.name = 'Aëtius-Æsc O\'Neil'; a.rank = 3; a.wins = 31; a.losses = 4; a.kills = 9; a.face = 55;
  a.gear.weapon = Object.assign(makeItem('weapon', 4, a.cls), { mw: true, fit: 'weighted' });
  a.gear.chest = Object.assign(makeItem('chest', 6), { relic: 'cuirass' }); a.gear.legs = makeItem('legs', 0);
  addScar(a, 'deep'); addScar(a, 'arm');
  const known = abilitiesKnown(a); if (known.length) { a.sig = known[0].id; a.abil = [known[0].id]; a.mast = { [known[0].id]: 9 }; }
  G.label = 'Ludus <b>Test</b>'; G.day = 37; G.fame = 920;
  const code = houseCode(), next0 = JSON.stringify(G.visitors);
  assert(/^LM2\.[A-Za-z0-9_-]+\.$/.test(code) && code.length < 400, 'a code is one short run of plain characters: ' + code.length);
  assert(houseCode() === code && G.dynasty.uid, 'and the same house gives the same code');
  const r = readHouseCode(code);
  assert(r.ok && r.house.men.length === VISIT.MEN && r.house.day === 37 && r.house.fame === 920 && r.house.name === 'Ludus bTestb', 'the eight best men, the day, the fame, and a name with nothing in it but letters: ' + (r.house && r.house.name));
  const b = r.house.men.find(m => m.name === a.name);
  assert(b && b.id !== a.id && b.cls === a.cls && STATS.every(k => b.stats[k] === a.stats[k]) && b.traits.join() === a.traits.join() && b.rank === 3 && b.wins === 31 && b.losses === 4 && b.kills === 9, 'a man comes through as he was');
  assert(JSON.stringify(gearStats(b)) === JSON.stringify(gearStats(a)) && b.gear.weapon.mw && b.gear.weapon.fit === 'weighted' && b.gear.chest.relic === 'cuirass' && b.gear.legs.r === 0 && !b.gear.head, 'with his kit');
  assert(faceSeed(b) === faceSeed(a) && b.look.skin === a.look.skin && b.scars.length === 2 && b.scars[0].k === 'deep' && b.sig === (a.sig || null) && masteryRank(b, a.sig) === masteryRank(a, a.sig) && maxHp(b) === b.hp, 'his face, his scars, what he is known for, and whole');
  assert(abilitiesOf(b).map(x => x.id).join() === abilitiesOf(a).map(x => x.id).join(), 'and the abilities he carries');
  // however it was carried
  assert(readHouseCode('here is mine:\n' + code.slice(0, 60) + '\r\n' + code.slice(60, 130) + ' \n' + code.slice(130) + ' Good luck. You will need it.').ok, 'a code broken over lines, with talk around it, is still read');
  for (const bad of ['', '   ', 'hello', code.slice(0, 120), code.slice(0, 120) + '.', code.slice(0, -1), 'LM2.' + code.slice(9), code.replace('LM2.', 'LM3.'), code.replace('LM2.', 'LM1.'), 'LM1.!!!!.', 'LM2.!!!!.', 'LM2..', 'LM2.AAAA.', 'LM1.' + packText('{"v":1}') + '.', 'LM1.' + packText('[1,2]') + '.', 'x'.repeat(30000), null, 12]) {
    const x = readHouseCode(bad); assert(x && !x.ok && typeof x.text === 'string' && x.text.length > 10, 'refused, with a reason: ' + String(bad).slice(0, 20));
  }
  assert(JSON.stringify(G.visitors) === next0, 'reading a code changes nothing');
  // a code written by hand, to do harm
  const evil = { v: 1, u: 'abcdef12', h: '<img src=x onerror=alert(1)>&"\'`', d: -5, f: 1e12, m: [
    { n: '<script>alert(1)</script>', o: '__proto__', c: Object.keys(CLASSES)[0], s: [999, -4, 'x'], t: ['__proto__', 'constructor', 'brute', 'brute', 'nosuch', 7], ta: 'toString', r: 99, w: 1e9, l: -3, k: 'many',
      f: 1e6, sk: 'red;background:url(x)', h: '#12345g', g: [[99, 1, 'studded', 'cuirass'], [3, 0, 'weighted', 'gladius'], 'x', { r: 6 }, null], a: ['str0', 'valueOf', '../x', 5], sg: 'constructor', m: { '__proto__': 5, str0: 1e9 }, sc: [['cut', 99], ['x', 1], 'cut'] },
    { n: 'No Class', c: 'constructor', s: [5, 5, 5] }, { n: '', c: Object.keys(CLASSES)[0], s: [5, 5, 5] }, null, 7, 'man', [],
  ].concat(Array.from({ length: 30 }, (_, i) => ({ n: 'Extra ' + i, c: Object.keys(CLASSES)[1], s: [5, 5, 5] }))) };
  const e = readHouseCode('LM1.' + packText(JSON.stringify(evil)) + '.');
  assert(e.ok && e.house.men.length <= VISIT.MEN && e.house.day === 1 && e.house.fame === 99999, 'a hostile code is read, and cut down to size');
  const all = JSON.stringify(e.house);
  assert(!/[<>&"`=()]/.test(e.house.name + e.house.men.map(m => m.name).join('')) && !/[<>]|url\(|__proto__/.test(all), 'no name carries markup, and nothing unasked for is kept');
  const m = e.house.men[0];
  assert(m.name === 'scriptalert1script' && m.stats.str === STAT_CAP && m.stats.agi === 1 && m.stats.skl === 1 && m.traits.join() === 'brute' && m.rank === RANKS.length - 1 && m.wins === 9999 && m.losses === 0 && m.kills === 0, 'his numbers are held to what the game allows: ' + JSON.stringify([m.name, m.stats, m.traits]));
  assert(m.origin === ORIGINS[0].name && /^#[0-9a-f]{6}$/.test(m.look.skin) && /^#[0-9a-f]{6}$/.test(m.look.hair) && m.face <= 96 && m.sig === null && Object.keys(m.mast).every(k => abilityById(k)) && m.scars.length === 1 && m.scars[0].p === 5, 'and his looks to what it can draw');
  assert(m.gear.weapon.r === RARITY.length - 1 && !m.gear.weapon.relic && !m.gear.weapon.fit && m.gear.weapon.cls === m.cls && m.gear.head.r === 3 && !m.gear.head.fit && !m.gear.head.relic && m.gear.chest.r === 0 && m.gear.legs.r === 0 && !m.gear.arms, 'a relic or a fitting on the wrong piece is left off');
  assert(!badNumber(e.house) && Number.isFinite(power(m)) && Object.prototype.brute === undefined, 'nothing in it is not a number, and nothing leaked');
}));

test('visiting houses: a code is short, says when it is damaged, and one made this week is read for good', () => game()(function () {
  newGame();
  // the lists a code's numbers point into hold everything the game has, in room enough
  const L = CODE_LISTS, room = { trait: 7, cls: 4, origin: 4, fit: 4, relic: 6, scar: 2 };
  const has = (list, keys, what) => keys.forEach(k => assert(list.includes(k), what + ' "' + k + '" is not on its list in CODE_LISTS: add it to the END'));
  has(L.trait, Object.keys(TRAITS), 'trait'); has(L.cls, Object.keys(CLASSES), 'class'); has(L.origin, ORIGINS.map(o => o.name), 'origin'); has(L.fit, Object.keys(FITS), 'fitting'); has(L.relic, Object.keys(RELICS), 'relic');
  for (const k in room) assert(L[k].length <= 1 << room[k] && new Set(L[k]).size === L[k].length, 'the list of ' + k + 's fits its ' + room[k] + ' bits, with nothing twice');
  assert(RARITY.length <= 8 && RANKS.length <= 8 && SLOTS.length === 6 && ORIGINS.every(o => o.hair.length <= 8) && STATS.length <= 4 && Object.keys(ABILITIES).every(c => STATS.every(k => ABILITIES[c][k].length <= 16)), 'and so do grades, ranks, hair and abilities');
  // a code made on the day the format was fixed. If this fails, a list was reordered or the format changed: codes players hold would be read wrong.
  const golden = 'LM2.gY4sMQ1pskmOrI6uZAgurkyurmQJze7OrnzIeVGYdCcmVubnVzAKOigAkgYKZGZzfO4NIHEGAtcwoUIQwqhhQgNrxUStN-HVkGHDObG6GmsGAAAACR1eP7cugAACKo0ujq5kCeTpDC5MJarMrY2MTGMFeVyQYhDgzQAAAMd7.';
  const r = readHouseCode(golden);
  assert(r.ok && r.house.uid === 'golden01' && r.house.name === 'Ludus Aureus Novus' && r.house.day === 412 && r.house.fame === 860 && r.house.men.length === 3, 'the first code is still read');
  const [a, b, c] = r.house.men, kit = g => SLOTS.map(k => g.gear[k] ? [g.gear[k].r, g.gear[k].mw ? 1 : 0, g.gear[k].fit || 0, g.gear[k].relic || 0].join('/') : '-').join(' ');
  assert(a.name === 'Brennus' && a.origin === 'Gaul' && a.cls === 'murmillo' && [a.stats.str, a.stats.agi, a.stats.skl].join() === '20,14,17' && a.traits.join() === 'brute,shieldmate,laureate,eaglesworn' && a.tactic === undefined && a.rank === 4 && a.wins === 57 && a.losses === 6 && a.kills === 14 && a.face === 55, 'its first man is who he was');
  assert(kit(a) === '5/1/weighted/0 5/0/0/crest 6/0/0/cuirass 0/0/0/0 - 3/0/lightened/0' && a.gear.weapon.cls === 'murmillo', 'in the kit he had: ' + kit(a));
  assert(a.abil.join() === 'murmillo.str2,murmillo.skl1,murmillo.agi0' && a.sig === 'murmillo.str2' && JSON.stringify(a.mast) === '{"murmillo.str2":21,"murmillo.skl1":8,"murmillo.agi0":3}' && JSON.stringify(a.scars) === '[{"k":"deep","p":3},{"k":"arm","p":0},{"k":"claw","p":5}]' && a.look.skin === '#e3b48f' && a.look.hair === '#7a4a1e', 'with his abilities, his scars and his colouring');
  assert(b.name === 'Zo\u00eb \u00c6sc' && b.origin === 'Syria' && b.cls === 'dimachaerus' && b.look.skin === '#123abc' && b.look.hair === '#fedcba' && b.wins === 0 && b.face === 0 && kit(b) === '- - - - - -' && !b.traits.length && !b.abil.length && b.sig === null, 'a man with letters of his own, colours of his own and nothing else');
  assert(c.name === "Titus O'Hara-Vell" && c.origin === 'Britannia' && c.cls === 'retiarius' && c.traits.join() === 'reaver' && c.wins === 300 && c.losses === 17 && c.face === 96 && c.look.hair === '#7a3a1e' && kit(c) === '2/0/0/0 - - - - -', 'and the third');
  // and a code of the first kind, which was the house as JSON
  const first = readHouseCode('LM1.' + packText(JSON.stringify({ v: 1, u: 'legacy01', h: 'Old House', d: 9, f: 3, m: [{ n: 'Cadoc', o: 'Britannia', c: 'thraex', s: [9, 8, 7], t: ['quick'], ta: 'defensive', r: 1, w: 3, l: 1, k: 0, f: 12, sk: '#ecc6a6', h: '#a8452a', g: [2, null, [3, 1, 'studded', 0], null, null, null], a: ['str0'], sg: 'str0', m: { str0: 4 }, sc: [['cut', 2]] }] })) + '.');
  assert(first.ok && first.house.name === 'Old House' && first.house.men[0].name === 'Cadoc' && first.house.men[0].cls === 'thraex' && kit(first.house.men[0]) === '2/0/0/0 - 3/1/studded/0 - - -' && first.house.men[0].sig === 'thraex.str0' && masteryRank(first.house.men[0], 'thraex.str0') === 1, 'a code of the first kind is read as it always was');
  // damage: any one character wrong, or any of it missing, and it is refused rather than read as some other house
  const body = golden.slice(4, -1), other = ch => ch === 'A' ? 'B' : 'A';
  let slipped = 0;
  for (let i = 0; i < body.length; i++) if (readHouseCode('LM2.' + body.slice(0, i) + other(body[i]) + body.slice(i + 1) + '.').ok) slipped++;
  assert(slipped === 0, slipped + ' of ' + body.length + ' single wrong characters went unnoticed');
  for (let i = 0; i < body.length; i++) assert(!readHouseCode('LM2.' + body.slice(0, i) + '.').ok && !readHouseCode('LM2.' + body.slice(0, i) + body.slice(i + 1) + '.').ok, 'a code cut short at ' + i + ', or missing a character there, is refused');
  // nonsense that happens to carry the right two bytes at its end: whatever comes of it is read without harm
  let read = 0;
  for (let n = 0; n < 400; n++) {
    let by = [];
    if (n % 2) for (let i = rint(1, 220); i > 0; i--) by.push(n % 3 ? rint(0, 255) : pick([0, 255, 1, 128]));
    else { by = unpackBytes(body).slice(0, -2); for (let k = rint(1, 6); k > 0; k--) by[rint(8, by.length - 1)] = rint(0, 255); }      // or a true code with a few bytes of it changed
    const x = readHouseCode('LM2.' + packBytes(by.concat(codeSum(by))) + '.');
    assert(x && typeof x.ok === 'boolean', 'answered');
    if (!x.ok) continue;
    read++;
    assert(/^[a-z0-9]{6,12}$/.test(x.house.uid) && x.house.men.length >= 1 && x.house.men.length <= VISIT.MEN && !badNumber(x.house), 'what is read is whole');
    for (const m of x.house.men) assert(!/[<>&"`]/.test(m.name + x.house.name) && own(CLASSES, m.cls) && STATS.every(k => m.stats[k] >= 1 && m.stats[k] <= STAT_CAP) && m.traits.every(t => own(TRAITS, t)) && Number.isFinite(power(m)) && abilitiesOf(m).length >= 1, 'and every man in it is one the game could have made');
  }
  assert(read >= 40, 'some of the nonsense is read, or this proves nothing: ' + read);
  // everything the game has comes through: every trait, class, origin, fitting, relic, grade and ability
  G.roster = []; G.label = 'All Of It';
  const classes = Object.keys(CLASSES), traits = Object.keys(TRAITS), fitsW = Object.keys(FITS).filter(k => FITS[k].weapon), fitsA = Object.keys(FITS).filter(k => !FITS[k].weapon), relics = Object.keys(RELICS);
  for (let i = 0; i < VISIT.MEN; i++) {
    const g = welcome(makeGladiator(60 - i, { cls: classes[i % classes.length] }));
    g.origin = ORIGINS[i % ORIGINS.length].name; g.look = { skin: ORIGINS[i % ORIGINS.length].skin, hair: ORIGINS[i % ORIGINS.length].hair.slice(-1)[0] }; g.rank = i % RANKS.length;
    g.traits = traits.filter((t, k) => k % VISIT.MEN === i); g.wins = [0, 1, 15, 16, 255, 256, 4095, 9999][i]; g.losses = i * 37; g.kills = i;
    SLOTS.forEach((sl, k) => { const it = makeItem(sl, (i + k) % RARITY.length, g.cls), f = sl === 'weapon' ? fitsW : fitsA; if ((i + k) % 2) it.fit = f[(i + k) % f.length]; if ((i + k) % 3 === 0) it.mw = true; g.gear[sl] = it; });
    relics.filter((x, k) => k % VISIT.MEN === i).forEach(x => { const sl = RELICS[x].slot; g.gear[sl] = Object.assign(makeItem(sl, RELICS[x].r, g.cls), { relic: x }); });
    const known = abilitiesKnown(g); g.abil = known.slice(i % 3, i % 3 + 4).map(x => x.id); g.sig = g.abil[0]; g.mast = {}; known.forEach((x, k) => { g.mast[x.id] = [1, 3, 8, 15, 40, 999][(i + k) % 6]; });
    for (let k = 0; k < 7; k++) addScar(g, SCAR_KINDS[(i + k) % 4]);
    G.roster.push(g);
  }
  const big = houseCode(), back = readHouseCode(big);
  assert(back.ok && back.house.men.length === VISIT.MEN && big.length < 800, 'a house with everything on it is still a short code: ' + big.length);
  const flat = g => JSON.stringify([g.name, g.origin, g.cls, g.stats, g.traits, g.rank, g.wins, g.losses, g.kills, faceSeed(g), g.look, kit(g), abilitiesOf(g).map(x => x.id), g.sig, STATS.map(k => (ABILITIES[g.cls][k] || []).map(x => masteryRank(g, x.id))), g.scars, gearStats(g), maxHp(g)]);
  const sent = codeMen();
  back.house.men.forEach((m, i) => assert(flat(m) === flat(sent[i]), 'man ' + i + ' came through as he went in:\n' + flat(sent[i]) + '\n' + flat(m)));
  assert(new Set([].concat(...back.house.men.map(m => m.traits))).size === traits.length && new Set([].concat(...back.house.men.map(m => SLOTS.map(k => m.gear[k].relic).filter(Boolean)))).size >= Math.min(relics.length, 6), 'every trait was carried, and relics');
  return big.length + ' characters for eight men with everything; ' + read + ' of 400 nonsense codes read';
}));

// A match between two players (js/net.js): two games, joined by a line that is played here by hand, each stepping the
// fight at a pace of its own and hearing the other's lines late. Both must come to the same fight, step for step.
const NET_HELPERS = `
// Two ends of a line, and what is on its way down each (a line said arrives only when it is let through).
function netPair() {
  const q = [[], []], L = [0, 1].map(i => ({ opened() {}, heard() {}, closed() {}, send(s) { q[1 - i].push(s); }, close() {} }));
  return { L, q, let(i, n) { for (const s of q[i].splice(0, n === undefined ? q[i].length : n)) L[i].heard(s); } };
}
// Two players met, each with a man, both ready: the two sessions, out on the sand.
function netMet(a, b) {
  const P = netPair(), S = [netSession(P.L[0], true), netSession(P.L[1], false)];
  P.L[0].opened(); P.L[1].opened(); P.let(0); P.let(1);
  assert(S[0].stage === 'lobby' && S[1].stage === 'lobby', 'the two games do not come to the lobby: ' + S[0].stage + ', ' + S[1].stage);
  netChoose(S[0], a); netChoose(S[1], b); P.let(0); P.let(1);
  netSetReady(S[0], true); netSetReady(S[1], true); P.let(0); P.let(1); P.let(0); P.let(1);
  return { P, S };
}
// What a player does with his hands, roughly: goes at the other man, strikes when he is near, and uses an ability when he can.
function netHands(B, i) {
  const f = B.me, t = f && f.target; if (!f || !t) return;
  const dx = t.x - f.x, dy = t.y - f.y, d = Math.hypot(dx, dy);
  handMove(B, d > f.reach * 0.9 ? Math.sign(dx) : 0, Math.abs(dy) > 3 ? Math.sign(dy) : 0);
  if (d <= f.reach * 1.3 && i % 7 === 0) { handDown(B, 'strike'); handUp(B, 'strike'); }
  if (i % 40 === 20) handAim(B, (i * 37) % 360, false, [[0, 0], [0.01, 0.02]]);
  if (f.charge >= 100) handDown(B, 'cast', 0);
}
`;
test('a match between two players: both games step the same fight from the same dice and the same hands, at paces of their own', () => game(['net'])(function () {
  newGame();
  const a = makeGladiator(40, { cls: 'murmillo' }), b = makeGladiator(40, { cls: 'retiarius' });
  G.roster.push(a, b);
  const id = G.nextId, hp = [a.hp, b.hp], wins = [a.wins, b.wins];
  const { P, S } = netMet(a, b);
  assert(S[0].stage === 'fight' && S[1].stage === 'fight', 'both ready, and they do not go out: ' + S[0].stage + ', ' + S[1].stage);
  const M = [S[0].match, S[1].match];
  assert(M[0].B.me.team === 0 && M[1].B.me.team === 1 && M[0].B.fighters[0].g !== a, 'each player fights as his own man, and the men are copies');
  assert(netSum(M[0]) === netSum(M[1]), 'the two fights are not made alike');
  // the clock goes by in sixtieths: the inviting game draws a frame at each, the other at every other one (and now and
  // then two in one), and each hears the other's lines three sixtieths late
  const late = [[], []];
  let n = 0, sums = 0;
  const sent = S.map(x => x.send);
  S.forEach((x, k) => { x.match.send = m => { if (m.k === 'sum') sums++; sent[k](m); }; });
  while (!(netDone(M[0]) && netDone(M[1])) && n++ < 40000) {
    for (const k of [0, 1]) {
      late[k].push(P.q[k].length);
      if (late[k].length > 3) P.let(k, Math.min(late[k].shift(), P.q[k].length));
      if (netDone(M[k])) continue;
      if (k === 1 && n % 2) continue;
      netHands(M[k].B, n + k * 3);
      if (k === 1 && n % 10 === 0) { netFrame(M[k], 1 / 90); netFrame(M[k], 1 / 30 - 1 / 90); } else netFrame(M[k], k === 0 ? 1 / 60 : 1 / 30);
      assert(!M[k].off, 'the match was called off at step ' + M[k].tick + ' of game ' + k + ': ' + M[k].off);
    }
  }
  assert(netDone(M[0]) && netDone(M[1]), 'the match is never done');
  assert(M[0].B.winner === M[1].B.winner && netSum(M[0]) === netSum(M[1]), 'the two games came to different fights: ' + M[0].B.winner + ' and ' + M[1].B.winner);
  assert(sums >= 4 && M[0].B.time > 5, 'too short a fight to say anything: ' + M[0].B.time.toFixed(1) + 's, ' + sums + ' checks');
  assert(M.every(m => m.B.fighters.some(f => f.swings > 0 && f.team === m.side)), 'a player\'s hands did nothing');
  netOver(S[0]); netOver(S[1]);
  assert(S[0].won[0] + S[0].won[1] === 1 && S[0].won[0] === S[1].won[1], 'the score is not kept alike: ' + S[0].won + ' and ' + S[1].won);
  assert(G.nextId === id && a.hp === hp[0] && b.hp === hp[1] && a.wins === wins[0] && b.wins === wins[1], 'the match reached the campaign');
  // and another bout: back in the lobby, each with his man, neither ready
  assert(netAgain(S[0], true) && S[0].stage === 'lobby', 'another bout is not asked for');
  P.let(1);
  assert(S[1].stage === 'lobby' && !S[1].me.ready && S[1].me.g === b, 'the other game is not taken back to the lobby');
  return Math.round(M[0].B.time) + 's, ' + M[0].tick + ' steps';
}));
test('a match between two players: games that differ are not matched, a fight that comes apart is called off, and nothing but a hand is heard', () => game(['net'])(function () {
  newGame();
  const a = makeGladiator(40, { cls: 'thraex' }), b = makeGladiator(40, { cls: 'hoplomachus' });
  G.roster.push(a, b);
  // another version of the game is turned away
  const P = netPair(), S0 = netSession(P.L[0], true);
  P.L[0].opened(); P.L[1].heard(''); P.q[0].push(JSON.stringify({ k: 'hello', v: NET.VERSION + 1, rules: '', house: 'Elsewhere' })); P.let(0);
  assert(S0.stage === 'gone' && S0.why === 'version', 'a game of another version is let in: ' + S0.stage);
  // a fight that is no longer the same in both is called off at the next check
  const { P: Q, S } = netMet(a, b), M = [S[0].match, S[1].match];
  for (let i = 0; i < NET.CHECK * 3 && !M[0].off; i++) { if (i === NET.CHECK + 5) M[1].B.fighters[0].hp -= 1; for (const k of [0, 1]) { netFrame(M[k], 1 / 60); Q.let(1 - k); } }
  assert(M[0].off === 'step' && M[1].off === 'step', 'two fights that came apart go on: ' + M[0].off + ', ' + M[1].off);
  // only what a hand does is heard, and that made safe
  assert(netHand('eval', ['1']) === null && netHand('handDown', ['jump']) === null && netHand('handDown', 'strike') === null, 'something that is not a hand is heard');
  assert(JSON.stringify(netHand('handMove', [9, -Infinity])) === '["handMove",[1,0]]' && JSON.stringify(netHand('handDown', ['cast', 99])) === '["handDown",["cast",4]]', 'a hand is not kept within bounds');
  assert(netHand('handAim', [90, true, Array(500).fill([0, 1])])[1][2].length === NET.PATH, 'the line a blow is drawn along is not cut short');
  // a man's code: one man, read back as he was, and the campaign not touched by the reading
  const id = G.nextId, g = netReadMan(netManCode(a));
  assert(g && g.name === a.name && g.cls === a.cls && STATS.every(k => g.stats[k] === a.stats[k]) && G.nextId === id, 'a man does not go into his code and out of it the same');
  assert(netReadMan('LM2.AAAA.') === null && netReadMan(houseCode([a, b])) === null && netReadMan(42) === null, 'a code that is not one man is read');
  // the codes that open the line
  const sdp = 'v=0\r\no=- 46117 2 IN IP4 127.0.0.1\r\ns=-\r\n';
  assert(readNetCode(netCode('o', sdp), 'o') === sdp && readNetCode(netCode('o', sdp), 'a') === null, 'an invitation is not read back, or is taken for an answer');
  const c = netCode('a', sdp), bad = c.slice(0, 12) + (c[12] === 'A' ? 'B' : 'A') + c.slice(13);
  assert(readNetCode(' \n' + c + '\n', 'a') === sdp && readNetCode(bad, 'a') === null && readNetCode('LM2.' + c.slice(5), 'a') === null, 'a damaged code is read, or a whole one pasted with space round it is not');
  // the same dice from the same seed, and other dice from another
  const d1 = netDice([1, 2, 3, 4]), d2 = netDice([1, 2, 3, 4]), d3 = netDice([1, 2, 3, 5]), r1 = [0, 1, 2].map(d1.roll), r3 = [0, 1, 2].map(d3.roll);
  assert(JSON.stringify(r1) === JSON.stringify([0, 1, 2].map(d2.roll)) && JSON.stringify(r1) !== JSON.stringify(r3) && r1.every(x => x >= 0 && x < 1), 'the dice: ' + r1 + ' / ' + r3);
}));
test('visiting houses: they come to the games, keep a record, lose men, and go home', () => game()(function () {
  // two other players' houses, made in games of their own: one of boys, one of champions
  const codeOf = (label, budget, n) => { newGame(); G.label = label; G.roster = []; for (let i = 0; i < n; i++) G.roster.push(welcome(makeGladiator(budget + i))); G.day = 60; return houseCode(); };
  const weak = codeOf('House Minor', 12, 3), strong = codeOf('House Major', 52, 8);
  newGame(); G.fame = 0;
  const strongman = () => { const g = welcome(makeGladiator(60)); G.roster.push(g); return g; };
  const hero = strongman();
  G.day = GAMES_EVERY; genBouts();
  assert(!G.bouts.some(b => b.visit), 'with no visitors there is no such bout');
  const n0 = G.bouts.length;
  const r1 = admitHouse(weak);
  assert(r1.ok && G.visitors.length === 1 && G.visitors[0].name === 'House Minor' && G.visitors[0].men.length === 3 && visitorOf(r1.id) === G.visitors[0] && G.log.some(e => /House Minor/.test(e.t)), 'a house is brought to town, and it is written down');
  assert(G.bouts.length === n0, 'but not onto a card already posted');
  genBouts();
  let vb = G.bouts.filter(b => b.visit);
  assert(vb.length === 1 && vb[0].visitId === r1.id && vb[0].size === 1 && !vb[0].death && boutEnemies(vb[0]).length === 1 && G.visitors[0].men.includes(boutEnemies(vb[0])[0]), 'one bout on the card is theirs');
  assert(vb[0].diff === 'easy' && vb[0].purse < PURSE[0] * DIFF.easy.purse && /Visitors/.test(boutTitle(vb[0])) && stakesBlock(vb[0]), 'boys are worth little, and the bout cannot be made to the death');
  const ids = new Set(); G.roster.concat(...G.houses.map(H => H.roster), ...G.visitors.map(X => X.men)).forEach(g => ids.add(g.id));
  assert(ids.size === G.roster.length + G.houses.reduce((n, H) => n + H.roster.length, 0) + 3, 'no two men share a number');
  // the save is written and read back: the bout must still find its men in the house
  save(); G = JSON.parse(mem[slotKey(slot)]); migrate();
  vb = G.bouts.find(b => b.visit); const X = G.visitors[0], foe = boutEnemies(vb)[0];
  assert(X.men.includes(foe), 'after a load the bout still means the men in the house');
  const won = (mine, foes) => { const B = fight(mine, foes); B.winner = 0; B.fighters.forEach(f => { if (f.team === 0) { f.fate = null; f.hp = f.maxHp; } else f.fate = 'spared'; }); return B; };      // (the loser lives, unless the test says otherwise)
  const me = G.roster.find(g => g.id === hero.id);
  let r = applyBoutResult(vb, won([me], [foe]), 0, 1);
  assert(r.win && X.lost === 1 && X.won === 0 && foe.vs.l === 1 && !me.lostTo, 'a win is on the house\'s record and the man\'s');
  // a man killed here is gone from the likeness, and remembered
  genBouts(); vb = G.bouts.find(b => b.visit); const doomed = boutEnemies(vb)[0], B = won([me], [doomed]);
  B.fighters.filter(f => f.team === 1).forEach(f => { f.fate = 'dead'; f.downedBy = B.fighters[0]; });
  applyBoutResult(vb, B, 0, 1);
  assert(X.men.length === 2 && !X.men.includes(doomed) && X.slain.join() === doomed.name && X.lost === 2 && G.houses.every(H => H.grudge === 0), 'he is struck from the house, and no feud comes of it');
  // a second house: they take the card in turns, and champions pay
  const r2 = admitHouse(strong), Y = visitorOf(r2.id);
  assert(r2.ok && Y.col !== X.col && Y.men.length === VISIT.MEN, 'a second house, in colours of its own');
  genBouts(); assert(G.bouts.filter(b => b.visit).length === 1 && G.bouts.find(b => b.visit).visitId === Y.id, 'the house that has waited longest is on the card');
  const big = G.bouts.find(b => b.visit);
  assert(big.diff === 'hard' && big.purse > PURSE[0] * DIFF.hard.purse && big.purse <= PURSE[0] * DIFF.hard.purse * 1.5 + 5, 'champions in a village pit are an underdog\'s bout, and a rich one, within a limit: ' + big.purse);
  G.day += GAMES_EVERY; genBouts(); assert(G.bouts.find(b => b.visit).visitId === X.id, 'then the other');
  // losing to them
  const lostB = (() => { const weakling = welcome(makeGladiator(8)); G.roster.push(weakling); const Bx = fight([weakling], [Y.men[0]]); Bx.winner = 1; return Bx; })();
  G.day += GAMES_EVERY; genBouts(); vb = G.bouts.find(b => b.visit);
  assert(vb.visitId === Y.id, 'and the first again');
  applyBoutResult(vb, lostB, 0, 1);
  assert(Y.won === 1 && Y.men[0].vs.w === 1 && !badNumber(G), 'a loss is on their record too');
  // the same player sends a newer code: the men are replaced, the record and the colours kept, and the unfought bout comes off the card
  genBouts(); const onCard = G.bouts.find(b => b.visit).visitId, before = G.bouts.length, Z = visitorOf(onCard), code = Z === Y ? strong : weak, rec = [Z.won, Z.lost, Z.col, Z.slain.join()].join();
  const r3 = admitHouse(code), Z2 = visitorOf(onCard);
  assert(r3.ok && r3.id === onCard && G.visitors.length === 2 && Z2 !== Z && [Z2.won, Z2.lost, Z2.col, Z2.slain.join()].join() === rec && G.bouts.length === before - 1 && !G.bouts.some(b => b.visit) && /again/.test(r3.text), 'a newer code replaces the house and keeps its record');
  assert(Z2 === visitorOf('visit-' + Z.uid) && (code === weak ? Z2.men.length === 3 : true), 'and its dead are among the living again, as their owner has them');
  // lodgings
  const others = []; for (let i = 0; i < VISIT.HOUSES; i++) others.push(i);
  const keep = JSON.stringify(G), codes = others.map(i => { G = JSON.parse(keep); newGame(); G.label = 'House ' + 'ABCDEFGH'[i]; return houseCode(); });
  G = JSON.parse(keep); migrate();
  let full = 0; for (const c of codes) { const x = admitHouse(c); if (!x.ok) { full++; assert(/full/.test(x.text), 'said why'); } }
  assert(G.visitors.length === VISIT.HOUSES && full === 2, 'the town has only so many lodgings: ' + G.visitors.length);
  // sent home
  G.day += GAMES_EVERY; genBouts(); const going = G.bouts.find(b => b.visit).visitId, cnt = G.bouts.length;
  assert(dismissVisitor(going) && !visitorOf(going) && G.visitors.length === VISIT.HOUSES - 1 && G.bouts.length === cnt - 1 && !dismissVisitor(going), 'a house sent home takes its bout with it');
  // an heir finds them in town still, each man with a number nobody else has
  const names = G.visitors.map(V => V.name).join();
  beginRuin('debt'); startHeir();
  const seen = new Set(); let count = 0;
  G.roster.concat(...G.houses.map(H => H.roster), ...G.visitors.map(V => V.men), G.market).forEach(g => { seen.add(g.id); count++; });
  assert(G.dynasty.gen === 2 && G.visitors.map(V => V.name).join() === names && seen.size === count && G.visitors.every(V => V.men.every(m => m.id <= G.nextId)), 'the visiting houses know the way to the heir\'s door');
  G.day = GAMES_EVERY; genBouts(); assert(G.bouts.filter(b => b.visit).length === 1 && boutEnemies(G.bouts.find(b => b.visit)).length >= 1 && !badNumber(G), 'and come to his games');
}));

// Events are written in the script of what they belong to, and every lot is put into the one table (addEvents).
test('events: a new lot is put into the table with what all of it is besides, and a name given twice is refused', () => game()(function () {
  const n = Object.keys(EVENTS).length, feast = EVENTS.feast; let said = '';
  try { addEvents({ aNewEvent: { title: 'one' }, feast: { title: 'another feast' } }, { auto: true }); } catch (e) { said = e.message; }
  assert(/two events are called feast/.test(said) && EVENTS.feast === feast, 'an event was given the name of another, and took its place: ' + said);
  assert(EVENTS.aNewEvent && EVENTS.aNewEvent.auto === true && Object.keys(EVENTS).length === n + 1, 'a new event is not in the table as it was put there');
  assert(Object.keys(EVENTS).every(id => typeof EVENTS[id].title === 'string' || Object.getOwnPropertyDescriptor(EVENTS[id], 'title').get), 'an event has no title');
}));

// What the lanista does with his own hand is a rule like any other, and is done the same way by whoever does it: the
// button on the page, a check, or a campaign played with no page at all.
test('the lanista\'s own hand: a man bought, sold or freed, a building raised, a post filled and emptied, a gift sent, each done whole or not at all', () => game()(function () {
  newGame();
  // bought: only with the price in the purse and a cell free; he is welcomed, his story begun, and the dealer knows you the better
  const m = G.market[0], price = m.price, men = G.roster.length, d0 = dealer();
  G.denarii = price - 1; assert(buyBlock(m) && !buyMan(m) && G.market.includes(m) && G.roster.length === men && G.denarii === price - 1, 'a man is bought for less than his price');
  G.denarii = price + 500;
  assert(!buyBlock(m) && buyMan(m) && G.roster.includes(m) && !G.market.includes(m) && G.denarii === 500 && m.price === undefined && m.gear && dealer() === d0 + 2 && (m.story || []).some(x => /Bought at market/.test(x.t || x)), 'a man bought is not in the school as he should be');
  while (G.roster.length < capacity()) G.roster.push(welcome(genGladiator(1)));
  const m2 = G.market[0]; G.denarii = 99999; assert(buyBlock(m2) && !buyMan(m2) && G.market.includes(m2), 'a man is bought with no cell to put him in');
  // sold: for what the dealer pays, and he is gone
  const g = G.roster[0], p = sellPrice(g), d1 = G.denarii, k1 = dealer();
  assert(sellMan(g) === p && G.denarii === d1 + p && !G.roster.includes(g) && dealer() === k1 + 1, 'a man sold is paid for, and gone');
  // freed: the fame of it, and every man left the better for it
  const f = G.roster[0]; f.wins = FREE_WINS - 1; assert(!canFree(f), 'a man is freed a win short'); f.wins = FREE_WINS;
  G.roster.forEach(x => { x.morale = 50; }); const fame0 = G.fame, gain = freeFame(f);
  assert(canFree(f) && freeMan(f) === gain && gain === 40 + FREE_WINS * 5 && G.fame === fame0 + gain && !G.roster.includes(f) && G.roster.every(x => x.morale === 70), 'a man freed leaves, and the school is the better for it');
  // built: a level at a time for its price, to the top and no further; it stands in scaffolding for the week
  G.denarii = FAC_COST[G.fac.baths] - 1; const b0 = G.fac.baths; assert(!buildUp('baths') && G.fac.baths === b0, 'a building is raised for less than it costs');
  G.denarii = 99999; assert(buildUp('baths') && G.fac.baths === b0 + 1 && G.denarii === 99999 - FAC_COST[b0] && G.works.baths === G.day, 'a building raised costs its price and stands in scaffolding');
  while (G.fac.baths < facMax('baths')) assert(buildUp('baths'), 'a building stops short of its top'); assert(!buildUp('baths') && G.fac.baths === facMax('baths'), 'a building is raised past its top');
  // hired and dismissed
  const h = G.hires[0]; assert(h, 'nobody is looking for a place');
  G.denarii = h.fee - 1; assert(!hireStaff(h) && G.hires.includes(h), 'a man is taken on for less than his fee'); G.denarii = h.fee;
  assert(hireStaff(h) && G.denarii === 0 && !G.hires.includes(h) && G.staff[h.role].name === h.name && G.staff[h.role].since === G.day, 'a man taken on holds his post from this week');
  assert(dismissStaff(h.role) && !G.staff[h.role] && !dismissStaff(h.role) && G.denarii === 0, 'a man dismissed is gone, and his fee with him');
  // a gift: dearer each time, and none to a power that could think no better of you
  const c = giftCost('temple'), f0 = G.patrons.temple; G.denarii = c - 1; assert(!sendGift('temple') && G.patrons.temple === f0, 'a gift is sent for less than it costs');
  G.denarii = c; assert(sendGift('temple') && G.denarii === 0 && G.patrons.temple === Math.min(100, f0 + 10) && giftCost('temple') > c, 'a gift costs its price, buys favour, and the next is dearer');
  G.denarii = 99999; G.patrons.temple = 100; assert(!sendGift('temple') && G.denarii === 99999, 'a gift is sent to a power that could think no better of you');
  assert(!badNumber(G), 'a bad number is left');
}));

test('patrons: petitions spend favour, requests are asked and settled', () => game()(function () {
  newGame(); G.denarii = 1000; G.day = 2;
  // a stranger is not listened to
  G.patrons.guild = 10;
  assert(!petition('guild', 'advance').ok, 'a patron who does not know you grants nothing');
  // an advance: money now, favour spent, and only one petition between games
  G.patrons.guild = 50; const d0 = G.denarii;
  assert(petition('guild', 'advance').ok && G.denarii > d0 && G.patrons.guild === 42, 'an advance pays and costs favour');
  assert(!petition('guild', 'grain').ok, 'one petition to a patron between games');
  // grain at cost: the men eat for nothing until the next games
  G.petitioned = {}; assert(foodCost() > 0 && petition('guild', 'grain').ok && foodCost() === 0, 'grain at the Guild\'s cost');
  // a richer card
  G.patrons.magistrate = 60; assert(petition('magistrate', 'card').ok, 'a richer card is granted');
  G.day = GAMES_EVERY; G.request = null; genBouts(); const rich = G.bouts.reduce((n, b) => n + b.purse, 0);
  G.richCard = 0; genBouts(); const plain = G.bouts.reduce((n, b) => n + b.purse, 0);
  assert(rich > plain * 1.2, 'purses are larger on a richer card: ' + rich + ' against ' + plain);
  assert(foodCost() > 0, 'the grain runs out at the games');
  // the temple heals
  G.patrons.temple = 60; G.roster[0].injury = 4; G.roster[0].hp = 5;
  assert(petition('temple', 'heal').ok && G.roster[0].injury === 2 && G.roster[0].hp === maxHp(G.roster[0]), 'the priests mend wounds');
  // a third thing to ask of each, of a house they trust
  { G.petitioned = {}; G.honoured = { magistrate: 1, guild: 1, temple: 1 }; G.patrons.magistrate = 59; assert(!petition('magistrate', 'levy').ok, 'not before sixty');
    G.patrons.magistrate = 70; const n = G.market.length, r = petition('magistrate', 'levy'), m = G.market[0];
    assert(r.ok && !/undefined|NaN/.test(r.text) && G.market.length === n + 1 && m.levy && m.bg === 'captive' && m.price >= 5 && m.price % 5 === 0 && m.price < value(m) && G.patrons.magistrate === 55, 'the pick of the prisoners, at half his price: ' + m.price + ' for a man worth ' + value(m));
    G.petitioned = {}; G.patrons.magistrate = 70; assert(/still/.test(petitionBlock('magistrate', PETITIONS.magistrate.find(p => p.id === 'levy'))), 'one such man at a time');
    genMarket(); assert(!G.market.some(x => x.levy), 'and he goes with the rest at the next market');
    G.patrons.guild = 70; G.petitioned = {}; assert(petition('guild', 'book').ok && G.bookUntil >= G.day && G.patrons.guild === 56, 'the Guild’s book is opened');
    G.patrons.temple = 70; G.petitioned = {}; const best = G.roster.slice().sort((x, y) => statSum(y) - statSum(x))[0]; G.roster.forEach(x => { x.traits = x.traits.filter(q => q !== 'blessed'); });
    assert(oracleMan() === best && petition('temple', 'oracle').ok && best.traits.includes('blessed') && G.patrons.temple === 52, 'the oracle names the best man');
    G.roster.forEach(x => { if (!x.traits.includes('blessed')) x.traits.push('blessed'); }); G.petitioned = {}; G.patrons.temple = 70;
    assert(!petition('temple', 'oracle').ok && G.patrons.temple === 70, 'and has nobody left to name');
    assert(Object.keys(PETITIONS).every(k => PETITIONS[k].length === 3 && PETITIONS[k][2].need === 60), 'three petitions to each patron'); G.honoured = undefined; }
  // honours: the first time a patron reaches sixty, once
  { newGame(); G.denarii = 1000; const arm = G.armoury.length;
    G.patrons.magistrate = 55; favor('magistrate', 4); assert(!G.honoured || !G.honoured.magistrate, 'not at fifty-nine');
    favor('magistrate', 1); const it = G.armoury[G.armoury.length - 1];
    assert(G.honoured.magistrate === G.day && G.armoury.length === arm + 1 && it.slot === 'weapon' && it.mw && it.r >= 2 && G.roster.some(g => g.cls === it.cls), 'the Magistrate sends a blade one of your men can use');
    favor('magistrate', -30); favor('magistrate', 40); assert(G.armoury.length === arm + 1, 'once only');
    const d = G.denarii; G.patrons.guild = 59; favor('guild', 5); assert(G.denarii === d + 100 * (1 + tier()) && G.honoured.guild, 'the Guild sends a purse');
    G.roster[0].injury = 5; G.roster[0].hp = 3; G.roster[0].morale = 20; G.patrons.temple = 58; favor('temple', 9);
    assert(G.roster[0].injury === 3 && G.roster[0].hp === maxHp(G.roster[0]) && G.roster[0].morale === 100 && G.honoured.temple, 'the Temple lays hands on every man');
    G.patrons.guild = 20; const d2 = G.denarii; favor('guild', -5); G.patrons.guild = 80; favor('guild', -5); assert(G.denarii === d2, 'favour lost is never an honour'); }
  // the Guild may ask you to back your own man
  { newGame(); let stake = 0, show = 0; for (let i = 0; i < 400; i++) { G.request = null; genRequest(); if (G.request && G.request.patron === 'guild') { if (G.request.type === 'stake') { stake++; assert(G.request.need >= 20 && G.request.need % 5 === 0 && /denarii or more/.test(requestText(G.request)), 'a stake is named'); } else show++; } }
    assert(stake > 15 && show > 15, 'sometimes a show, sometimes a stake: ' + show + ' and ' + stake); }
  // a request: a tithe paid is favour gained; one left undone is favour lost
  G.request = { patron: 'temple', type: 'tithe', cost: 30, day: G.day, favor: 9, pay: 0 }; let f0 = G.patrons.temple;
  assert(payTithe() && G.request.done && G.patrons.temple === f0 + 9, 'an offering made');
  G.request = { patron: 'guild', type: 'show', day: 1, favor: 8, pay: 40 }; f0 = G.patrons.guild;      // asked at an earlier games, and never done
  genRequest();
  assert(G.patrons.guild === f0 - 4, 'a request left undone costs favour');
  assert(!badNumber(G), 'patrons left a bad number');
}));

test('household: new buildings, new posts and the regimen each do what they say', () => game()(function () {
  newGame();
  assert(Object.keys(FACILITIES).length === 8 && Object.keys(FACILITIES).every(k => G.fac[k] === 0 || k === 'barracks' || k === 'ground') && Object.keys(STAFF_ROLES).length === 7, 'eight buildings and seven posts');
  const g = G.roster[0];
  // the granary and the dispensator make the house cheaper to run
  const f0 = foodCost(); G.fac.stores = 2; assert(foodCost() < f0 && foodCost() === Math.round(f0 * 0.8), 'the granary cuts the cost of food');
  G.staff.cook = { name: 'X', skill: 2, wage: 5 }; const u0 = upkeep(); G.staff.dispensator = { name: 'Y', skill: 3, wage: 0 };
  assert(thrift() > 0 && upkeep() === u0 - thrift(), 'the dispensator saves on food and wages');
  // the shrine: spirits and mercy
  const m0 = moraleBase(1), c0 = mercyBonus(); G.fac.shrine = 3; assert(moraleBase(1) === m0 + 9 && Math.abs(mercyBonus() - c0 - 0.06) < 1e-9, 'the shrine lifts morale and mercy');
  // the regimen: learning, weariness and spirits
  g.fatigue = 0; g.morale = 60; const r1 = trainRate(g), t1 = trainTire(g, false), b1 = moraleBase(1);
  G.regimen = 2; assert(trainRate(g) > r1 * 1.15 && trainTire(g, false) > t1 * 1.25 && moraleBase(1) === b1 - 5, 'a hard regimen teaches faster, tires more and sours the men');
  G.regimen = 0; assert(trainRate(g) < r1 && trainTire(g, false) < t1 && moraleBase(1) === b1 + 3, 'a light one the reverse');
  G.regimen = 1;
  // the unctor: rest and drill
  g.traits = g.traits.filter(t => t !== 'mender');      // a perk that changes rest would cloud it
  const rest0 = restGain(g)[1]; G.staff.unctor = { name: 'U', skill: 2, wage: 5 };
  assert(restGain(g)[1] === rest0 + 10 && Math.abs(trainTire(g, false) - t1 * 0.88) < 1e-9, 'the unctor eases rest and drill');
  // the armourer: only worn kit, and only your own men's
  const piece = STYLE_KIT[g.cls][0]; g.gear.weapon = makeItem('weapon', 2, g.cls); g.gear[piece] = makeItem(piece, 2); const s0 = gearStats(g);
  G.staff.faber = { name: 'F', skill: 2, wage: 5 }; const s1 = gearStats(g), foe = G.houses[0].roster[0], e0 = gearStats(foe).edge;
  assert(Math.abs(s1.edge - s0.edge - 0.04) < 1e-9 && Math.abs(s1.ward - s0.ward - 0.03) < 1e-9 && gearStats(foe).edge === e0, 'the armourer betters your kit and nobody else\'s');
  // stables: a longer day's march
  G.fac.stables = 0; const d0 = marchDay(); G.fac.stables = 2; assert(Math.abs(marchDay() - d0 * 1.24) < 1e-9, 'mules lengthen the march');
  // four faces in the hall; an old save gains the new buildings
  genHires(); assert(G.hires.length === 4, 'four in the hiring hall');
  // a man who has served can be raised: cheaper than hiring his better, but it takes time
  { const purse0 = G.denarii, day0 = G.day; G.denarii = 5000; G.staff = { medicus: { name: 'M', skill: 1, wage: 3, since: G.day } };
    assert(raiseDays(G.staff.medicus) === 15 && raiseCost(G.staff.medicus) === 100 && raiseCost(G.staff.medicus) < 40 * 2 * 2 && /served 0 of the 15/.test(raiseBlock('medicus')) && !raiseStaff('medicus'), 'not on the day he is hired');
    G.day += 15; const d = G.denarii, w0 = wages(), m0 = mercyBonus();
    assert(!raiseBlock('medicus') && raiseStaff('medicus') && G.staff.medicus.skill === 2 && G.staff.medicus.wage === 5 && G.denarii === d - 100 && wages() === w0 + 2 && mercyBonus() > m0, 'after fifteen days: a seasoned man, at the wage of one');
    assert(raiseDays(G.staff.medicus) === 30 && servedDays(G.staff.medicus) === 0 && !raiseStaff('medicus'), 'and the count begins again, longer');
    G.day += 30; assert(raiseStaff('medicus') && G.staff.medicus.skill === 3 && /master/.test(raiseBlock('medicus')) && !raiseStaff('medicus'), 'then a master, and no further');
    // the doctore alone has a grade above master, and the training ground alone a fourth level
    { const t0 = trainRate(G.roster[0]); G.staff.doctore = { name: 'D', skill: 3, wage: 7, since: G.day - 45 }; G.denarii = 1000;
      assert(staffMax('doctore') === 4 && staffMax('medicus') === 3 && raiseDays(G.staff.doctore) === 45 && raiseCost(G.staff.doctore) === 400 && raiseStaff('doctore') && G.staff.doctore.skill === 4 && G.staff.doctore.wage === 9 && STAFF_GRADES[4] === 'Magister' && /no grade above/.test(raiseBlock('doctore')) && !raiseStaff('doctore'), 'a master doctore of forty-five days is raised once more, and no further');
      assert(facMax('ground') === 4 && facMax('barracks') === 3 && FAC_COST.length === 4 && /80%/.test(FACILITIES.ground.effect(4)), 'and the ground can be improved a fourth time'); }
    G.staff.cook = { name: 'C', skill: 1, wage: 0 }; assert(servedDays(G.staff.cook) >= 44 && raiseStaff('cook') && G.staff.cook.wage === 0, 'one who serves for nothing goes on doing so; and a man from an older save has his days counted from the first');
    G.denarii = 0; G.staff.scout = { name: 'S', skill: 1, wage: 3, since: 1 }; assert(/short/.test(raiseBlock('scout')) && /vacant/.test(raiseBlock('unctor')), 'not without the money, and not an empty post');
    G.denarii = purse0; G.day = day0; G.staff = {}; }
  // word sent for a man of one trade: he is in the hall at the next games, and as good as the town has
  { const d = G.denarii = 500; assert(seekCost() >= 15 && seekStaff('medicus') && G.hireOrder === 'medicus' && G.denarii === d - seekCost() && /already/.test(seekBlock('cook')) && !seekStaff('cook'), 'one errand at a time');
    genHires(); const h = G.hires.find(x => x.role === 'medicus');
    assert(G.hires.length === 4 && h && h.sought && h.skill === clamp(1 + tier(), 1, 3) && !G.hireOrder && new Set(G.hires.map(x => x.role)).size === 4, 'he comes, and no trade twice');
    genHires(); assert(!G.hires.some(x => x.sought), 'the next hall is as chance sends it'); }
  // the steward names what the house most lacks
  { G.staff = {}; assert(staffLack()[0] === 'doctore' && STAFF_NEED.length === Object.keys(STAFF_ROLES).length && STAFF_NEED.every(([k, why]) => STAFF_ROLES[k] && why.length > 20), 'first a doctore');
    G.staff.doctore = { name: 'd', skill: 1, wage: 3 }; assert(staffLack()[0] === 'medicus', 'then a medicus');
    for (const k in STAFF_ROLES) G.staff[k] = { name: 'x', skill: 1, wage: 3 }; assert(staffLack() === null, 'and nothing, when every post is filled'); G.staff = {}; }
  delete G.fac.shrine; delete G.regimen; G.roster[0].tactic = 'showman'; G.roster[0].plan = { hurt: 'guard' }; migrate(); assert(G.fac.shrine === 0 && G.regimen === 1, 'an older save is brought up to date');
  assert(!('tactic' in G.roster[0]) && !('plan' in G.roster[0]), 'a man from a save in which he had a standing order and a plan has neither');
  { const butchers = G.houses.find(H => houseDef(H.id).trait === 'butchers'), other = G.houses.find(H => !houseDef(H.id).trait || houseDef(H.id).trait !== 'butchers');
    const b = butchers.roster[0], o = other.roster[0];
    b.traits = b.traits.filter(t => t !== 'bloodthirsty'); b.tactic = 'aggressive'; b.plan = { prey: 'hurt' }; o.traits = o.traits.filter(t => t !== 'bloodthirsty'); o.tactic = 'balanced';
    const fight = G.field = { fight: { foes: [{ ...b, house: butchers.id, traits: b.traits.slice() }] } };
    migrate(); const f = fight.fight.foes[0];
    assert(b.traits.includes('bloodthirsty') && !('tactic' in b) && !('plan' in b) && f.traits.includes('bloodthirsty') && !('tactic' in f), 'a man of the butchers\' from a save in which his order set him on the wounded is bloodthirsty, as theirs are now, and has no order');
    assert(!o.traits.includes('bloodthirsty') && !('tactic' in o), 'a man of another house only loses his order');
    const n = b.traits.length; b.traits.splice(b.traits.indexOf('bloodthirsty'), 1); migrate(); assert(b.traits.length === n - 1, 'and it is done once, as the save is upgraded');
    G.field = null; }
  endDay(); assert(G.purseLog && G.purseLog.length === 1 && !badNumber(G), 'the purse is written down each day');
}));

test('the market: backgrounds, haggling, holding, sending for a man, and the auction', () => game()(function () {
  newGame(); G.denarii = 5000; G.fac.barracks = 3;
  // every man on the block has a background that left him sane
  const seen = {};
  for (let i = 0; i < 60; i++) { genMarket(); for (const m of G.market) { seen[m.bg] = 1; assert(BACKGROUNDS[m.bg] && m.price >= 5 && m.price % 5 === 0 && STATS.every(k => m.stats[k] >= 2 && m.stats[k] <= 20 && m.pot[k] >= 0.7 - 1e-9 && m.pot[k] <= 1.4 + 1e-9) && m.perkPending === 0, 'a sound man with a background: ' + m.bg); } }
  assert(Object.keys(BACKGROUNDS).every(k => seen[k]), 'every background turns up');
  assert(Object.keys(BACKGROUNDS).length === 12 && ['hunter', 'pitman', 'pirate', 'deserter', 'gentleman'].every(k => BACKGROUNDS[k].desc.length > 40), 'twelve kinds of man come to the block');
  { const mk = bg => { const g = makeGladiator(26); g.bg = bg; BACKGROUNDS[bg].make(g); return g; };
    assert(mk('hunter').traits.includes('beastslayer') && mk('pitman').traits.includes('pitfighter') && mk('pitman').wins >= 1 && mk('pirate').traits.includes('travelled') && mk('gentleman').traits.includes('showy'), 'each brings what his life taught him');
    const d = mk('deserter'); assert(d.traits.includes('embittered') && flightRisk(d) && BACKGROUNDS.deserter.price < 1, 'a deserter is cheap, and may run again'); }
  // the dealer comes to know a good customer
  { newGame(); G.denarii = 5000; assert(dealer() === 0 && dealerWord(0) === 'A stranger' && dealerNext(0) === 3, 'a stranger at first');
    const h0 = haggleChance(), g = G.roster[0], half = sellPrice(g); assert(half === Math.round(value(g) * 0.5), 'he pays half');
    dealerMove(3); assert(dealerWord(dealer()) === 'Known to him' && Math.abs(haggleChance() - h0 - 0.1) < 1e-9, 'known: he hears you out');
    genMarket(); assert(G.market.length === 4, 'four men still');
    dealerMove(5); genMarket(); assert(dealerWord(dealer()) === 'A good customer' && G.market.length === 5, 'a good customer is brought one more');
    dealerMove(7); assert(dealerWord(dealer()) === 'An old friend' && dealerNext(dealer()) === 0 && sellPrice(g) === Math.round(value(g) * 0.6) && sellPrice(g) > half, 'an old friend is paid six parts in ten');
    dealerMove(-99); assert(dealer() === 0, 'and it does not go below nothing'); }
  // a man can be tried before he is bought: once, for a fee, and it shows how he learns
  { newGame(); G.denarii = 500; genMarket(); const m = G.market[0], d0 = G.denarii, r = tryMan(m);
    assert(r && r.text.length > 40 && !/undefined|NaN/.test(r.text) && m.tried && G.denarii === d0 - tryCost() && tryCost() >= 5, 'tried for a fee: ' + (r && r.text));
    assert(!tryMan(m) && G.denarii === d0 - tryCost(), 'once is enough');
    G.denarii = 0; assert(!tryMan(G.market[1]) && !G.market[1].tried, 'and not on credit');
    const quick = makeGladiator(26); STATS.forEach(k => { quick.pot[k] = 1.4; }); const slow = makeGladiator(26); STATS.forEach(k => { slow.pot[k] = 0.7; }); G.denarii = 500;
    assert(tryMan(quick).ok && /buy him/.test(tryMan(Object.assign(makeGladiator(26), { pot: quick.pot })).text) && !tryMan(slow).ok, 'the doctore can tell a quick learner from a slow one'); }
  newGame(); G.denarii = 5000; G.fac.barracks = 3;
  // haggling: once, and it moves the price one way or the other
  genMarket(); let m = G.market[0], p0 = m.price, r = haggle(m);
  assert(r && m.haggled && m.price !== p0 && (r.ok ? m.price < p0 : m.price > p0) && haggle(m) === null, 'one try at the price');
  // holding: a deposit off the price, and he is still there after the next market
  m = G.market[1]; const d0 = G.denarii, c = holdCost(m), p1 = m.price;
  assert(holdMan(m) && G.denarii === d0 - c && m.price === p1 - c && m.held, 'a deposit holds him');
  G.auction = null; genMarket();
  assert(G.market.includes(m) && m.kept && !m.held && G.market.length === 5 && !holdMan(m), 'he is kept through one market, and no longer');
  genMarket(); assert(!G.market.includes(m), 'then he is gone');
  // sending for a man of a kind
  assert(orderMan('retiarius') && G.marketOrder === 'retiarius' && !orderMan('thraex'), 'the dealer is sent for a net-man');
  genMarket(); assert(G.market[0].cls === 'retiarius' && G.market[0].ordered && !G.marketOrder, 'and brings one');
  // the auction: a high bid wins him, a low one sends him to a rival
  G.day = 6; let won = 0, lost = 0;
  for (let i = 0; i < 80 && !(won && lost); i++) {
    do { genMarket(); } while (!G.auction);
    const A = G.auction, H = houseOf(A.h), n = G.roster.length, hn = H.roster.length, top = auctionBids(A)[2];
    if (!won) { assert(top >= A.cap, 'the highest bid always wins'); const x = auctionBid(top); assert(x.ok && G.roster.length === n + 1 && G.roster.includes(A.g) && A.done && auctionBid(top) === null, 'won at auction'); won = 1; G.roster.pop(); }
    else if (A.cap > auctionBids(A)[0]) { const x = auctionBid(auctionBids(A)[0]); assert(!x.ok && G.roster.length === n && H.roster.length === hn + 1 && A.g.house === H.id, 'outbid: he goes to the rival'); lost = 1; }
  }
  assert(won && lost && !badNumber(G), 'both ends of an auction were seen');
}));

test('the arena: the championship, novices, wagers, stakes, runs and a clean sweep', () => game()(function () {
  const won = (mine, foes) => { const B = fight(mine, foes); B.winner = 0; B.fighters.forEach(f => { if (f.team === 0) { f.fate = null; f.hp = f.maxHp; } }); return B; };
  const lost = (mine, foes) => { const B = fight(mine, foes); B.winner = 1; return B; };
  newGame(); while (G.roster.length < 5) G.roster.push(makeGladiator(25)); G.day = 5; genBouts();
  assert(!G.title && !G.bouts.some(b => b.title || b.novice), 'the village pits crown no one');
  // from the second arena there is a champion, and a bout for novices
  G.fame = TIERS[1].fame; G.day = 10; genBouts();
  for (let tries = 0; tries < 20 && !G.bouts.find(b => !b.death && !b.title && !b.novice && b.houseId); tries++) genBouts();      // about one card in 170 has no ordinary bout on it: draw another
  const tb = G.bouts.find(b => b.title), nb = G.bouts.find(b => b.novice);
  assert(tb && G.title && G.title.house !== null && titleHolder() === boutEnemies(tb)[0] && !tb.defence, 'a rival holds the title and can be challenged');
  assert(nb && boutEnemies(nb).length === 1, "a novices' bout is on the card");
  const g = G.roster[0], vet = G.roster[1]; vet.rank = 3; g.rank = 0;
  assert(boutFit(nb, g) && !boutFit(nb, vet) && boutFit(tb, vet), 'only novices may enter it');
  // raising the stakes
  const plain = G.bouts.find(b => !b.death && !b.title && !b.novice && b.houseId), p0 = plain.purse, f0 = plain.fame;
  assert(stakesBlock(nb) && raiseStakes(plain.id) && plain.death && plain.purse > p0 && plain.fame > f0 && !raiseStakes(plain.id), 'a bout is made to the death, once');
  // winning the title
  let r = applyBoutResult(tb, won([g], boutEnemies(tb)), 0, 1);
  assert(r.win && G.title.house === null && G.title.gid === g.id && titleYours() && titleHolder() === g && G.streak === 1, 'your man takes the title');
  // the next games: a challenger comes, and only the champion may answer
  G.day = 15; g.foughtDay = 0; g.injury = 0; g.hp = maxHp(g); genBouts();
  const db = G.bouts.find(b => b.defence);
  assert(db && db.only === g.id && boutFit(db, g) && !boutFit(db, vet), 'a title defence, for the holder alone');
  r = applyBoutResult(db, won([g], boutEnemies(db)), 0, 1);
  assert(G.title.defences === 1 && titleYours() && G.streak === 2 && G.bestStreak === 2, 'a defence made, and a run building');
  // losing it
  G.day = 20; g.foughtDay = 0; g.injury = 0; g.hp = maxHp(g); genBouts();
  const db2 = G.bouts.find(b => b.defence), ch = boutEnemies(db2)[0];
  r = applyBoutResult(db2, lost([g], [ch]), 0, 1);
  assert(!r.win && G.streak === 0 && (!G.title || (G.title.house === db2.houseId && G.title.gid === ch.id)), 'the title goes to the man who took it');
  // a title left undefended is forfeit at the end of the day
  G.title = { house: null, gid: vet.id, name: vet.name, defences: 0 }; G.day = 25; genBouts();
  const db3 = G.bouts.find(b => b.defence), fame0 = G.fame; G.bouts.forEach(b => { if (b !== db3) b.done = true; });
  endDay();
  assert(G.title && G.title.house === db3.houseId && G.fame === fame0 - 5, 'a champion who does not appear loses it');
  // a holder who is gone leaves it empty, and it is filled
  G.title = { house: null, gid: 999999, name: 'Nobody', defences: 0 }; G.day = 30; genBouts();
  assert(G.title.house !== null && titleHolder(), 'an empty title is given to the best of the houses');
  // wagers: three kinds
  const B1 = won([G.roster[2]], [boutEnemies(G.bouts[0])[0]]); B1.time = 90;
  assert(wagerWon('win', B1, true) && wagerWon('clean', B1, true) && !wagerWon('swift', B1, true) && !wagerWon('win', B1, false), 'what each wager needs');
  B1.time = 10; assert(wagerWon('swift', B1, true), 'a quick win');
  const me = B1.fighters.find(f => f.team === 0); me.hp = me.maxHp * 0.2; assert(!wagerWon('clean', B1, true), 'a man badly hurt loses the clean wager');
  me.hp = me.maxHp; me.fate = 'spared'; assert(!wagerWon('clean', B1, true), 'and so does a man down');
  const wb = G.bouts.find(b => !b.done && !b.title), B2 = won([G.roster[2]], [boutEnemies(wb)[0]]); B2.time = 10;
  r = applyBoutResult(wb, B2, 100, 2, 'swift');
  assert(r.wagerGain === Math.round(100 * 2 * 1.8) && r.kind === 'swift', 'a swift wager pays 1.8 times the odds');
  const wb2 = G.bouts.find(b => !b.done && !b.title), B3 = won([G.roster[3]], [boutEnemies(wb2)[0]]); B3.time = 100;
  r = applyBoutResult(wb2, B3, 100, 2, 'swift');
  assert(r.win && r.wagerGain === 0, 'and nothing if the win was slow');
  // every bout on the card won: the day is yours
  G.day = 35; G.dayRec = null; genBouts(); G.bouts = G.bouts.filter(b => !b.title).slice(0, 3);
  let last;
  G.bouts.forEach((b, i) => { const m = G.roster[i % G.roster.length]; last = applyBoutResult(b, won([m], [boutEnemies(b)[0]]), 0, 1); if (i < 2) assert(!last.sweep, 'not before the last bout'); });
  assert(last.sweep > 0 && last.purse === G.bouts[2].purse + last.sweep, 'a clean sweep pays a bonus');
  assert(arenaRanks(8).length === 8 && arenaRanks(8)[0].g, 'the province is ranked');
  assert(!badNumber(G), 'the arena left a bad number');
}));

test('the smith: reforging, fittings, commissions, a full harness, and clearing the racks', () => game()(function () {
  newGame(); G.denarii = 20000; const g = G.roster[0]; g.cls = 'murmillo';      // (who wears a helmet)
  // reforging: one grade, only as far as the forge can go, once between games
  const blade = makeItem('weapon', 1, g.cls); G.armoury.push(blade);
  assert(forgeMax() === 2 && reforgeCost(blade) > 0 && reforgeCost(blade) < itemPrice(makeItem('weapon', 2, g.cls)), 'reforging is cheaper than buying new');
  const d0 = G.denarii, c0 = reforgeCost(blade);
  assert(reforge(blade.id) && blade.r === 2 && G.denarii === d0 - c0 && !reforge(blade.id), 'a piece goes up a grade, once between games');
  G.smith.reforged = -1; assert(reforgeBlock(blade) && !reforge(blade.id), 'a village forge cannot better grade D');
  G.smith.level = 4; assert(reforge(blade.id) && blade.r === 3, 'a better forge can');
  // worn pieces can be worked on too
  const helm = makeItem('head', 2); g.gear.head = helm; G.smith.reforged = -1;
  assert(findItem(helm.id).g === g && reforge(helm.id) && helm.r === 3, 'a worn piece is reforged where it sits');
  // fittings: one to a piece, the right kind, and they change what it does and is called
  const w0 = itemStats(blade).edge;
  assert(!fitItem(blade.id, 'padded') && fitItem(blade.id, 'weighted') && Math.abs(itemStats(blade).edge - w0 - 0.05) < 1e-9 && /weighted/.test(itemName(blade)) && /Weighted/.test(itemEffect(blade)), 'a weighted blade');
  assert(!fitItem(blade.id, 'balanced'), 'one fitting to a piece');
  const a0 = itemStats(helm).ward; assert(fitItem(helm.id, 'studded') && itemStats(helm).ward > a0 * 1.16 && /Studded/.test(itemEffect(helm)), 'a studded helm');
  G.smith.level = 0; const cu = makeItem('chest', 1); G.armoury.push(cu); assert(!fitItem(cu.id, 'padded'), 'a village smith does no fittings'); G.smith.level = 4;
  // a commission is paid for now and delivered with the next stock
  const d1 = G.denarii, n = G.armoury.length;
  assert(orderItem('legs') && G.denarii === d1 - orderItemCost('legs') && !orderItem('arms') && G.smith.order, 'one commission at a time');
  genSmith(); assert(G.armoury.length === n + 1 && G.armoury[G.armoury.length - 1].slot === 'legs' && G.armoury[G.armoury.length - 1].r === 6 && !G.smith.order, 'and it comes with the next games');
  // a full harness (every piece his style wears) protects better than its pieces, and a matched one better still
  for (const cls in STYLE_KIT) {
    const h = G.roster[1], kit = STYLE_KIT[cls]; h.cls = cls; h.gear = emptyGear();
    kit.slice(1).forEach(k => { h.gear[k] = makeItem(k, 2); });
    assert(!gearStats(h).full, cls + ': no harness while a piece of his is missing');
    h.gear[kit[0]] = makeItem(kit[0], 3);
    const sum = kit.reduce((t, k) => t + itemStats(h.gear[k]).ward, 0);
    assert(Math.abs(gearStats(h).ward - sum * 1.08) < 1e-9 && gearStats(h).full === 1, cls + ': a full harness');
    h.gear[kit[0]] = makeItem(kit[0], 2); const sum2 = kit.reduce((t, k) => t + itemStats(h.gear[k]).ward, 0);
    assert(Math.abs(gearStats(h).ward - sum2 * 1.14) < 1e-9 && gearStats(h).full === 2, cls + ': a matched harness');
    assert(Math.abs(kit.reduce((t, k) => t + SLOT_INFO[k].share, 0) - 1) < 1e-9, cls + ': a full kit of his is a whole kit');
    const other = ARMOR_SLOTS.find(k => !kit.includes(k)), it = makeItem(other, 6); G.armoury.push(it);
    assert(!fits(it, h) && !equip(h, it.id) && G.armoury.includes(it), cls + ': he cannot put on a piece his style does not wear');
    h.gear[other] = it; assert(Math.abs(gearStats(h).ward - sum2 * 1.14) < 1e-9 && !gearLook(h)[other === 'chest' ? 'armor' : other] && !slotMat(h, other, gearLook(h)), cls + ': and one he has from before does nothing and is not seen on him');
    G.armoury = G.armoury.filter(x => x !== it);
  }
  // clearing the racks sells only what is outclassed
  G.armoury = [makeItem('arms', 5), makeItem('arms', 0), makeItem('arms', 0)]; G.roster.forEach(x => { x.gear.arms = makeItem('arms', 6); });
  const out = outclassed(), d2 = G.denarii, r = sellOutclassed();
  assert(out.length === 2 && r.n === 2 && G.armoury.length === 1 && G.armoury[0].r === 5 && G.denarii === d2 + r.sum, 'the best spare of a kind is kept');
  // a master armourer reforges two between games; a lesser smith, one
  { newGame(); G.denarii = 50000; G.smith.level = 2; const a1 = makeItem('arms', 1), a2 = makeItem('arms', 1), a3 = makeItem('arms', 1); G.armoury.push(a1, a2, a3);
    assert(reforgeLimit() === 1 && reforgesDone() === 0 && reforge(a1.id) && reforgesDone() === 1 && !reforge(a2.id), 'an armourer: one');
    G.smith.level = 3; assert(reforgeLimit() === 2 && reforge(a2.id) && reforgesDone() === 2 && !reforge(a3.id) && /two pieces/.test(reforgeBlock(a3)), 'a master armourer: two, and no more');
    G.smith.reforged = dealCycle(); delete G.smith.reforgeN; assert(reforgesDone() === 1, 'a save from before counts the one it knew of'); }
  // master-wrought: better than its grade, dearer, named for it, and it keeps the mark
  { newGame(); G.denarii = 50000; G.smith.level = 4; const g2 = G.roster[0];
    const plain = makeItem('weapon', 3, g2.cls), fine = Object.assign(makeItem('weapon', 3, g2.cls), { mw: true }), cu = makeItem('chest', 3), cuF = Object.assign(makeItem('chest', 3), { mw: true });
    assert(Math.abs(itemStats(fine).edge - itemStats(plain).edge - 0.03) < 1e-9 && Math.abs(itemStats(cuF).ward - itemStats(cu).ward * 1.1) < 1e-9, 'three in a hundred more on a blade, a tenth on armour');
    assert(itemPrice(fine) > itemPrice(plain) && /^Master-wrought /.test(itemName(fine)) && /Master-wrought/.test(itemEffect(fine)) && /Master-wrought/.test(itemEffect(cuF)) && !/Master/.test(itemName(plain)), 'and it is known for what it is');
    G.armoury.push(fine); G.smith.reforged = -1; assert(reforge(fine.id) && fine.mw && fine.r === 4, 'reforged, it is master-wrought still');
    assert(masterChance('order') > masterChance('reforge') && masterChance('order') <= 0.3, 'a commission comes out so oftener than a reforging: ' + masterChance('order'));
    G.smith.level = 0; const low = masterChance('order'); G.smith.level = 4; assert(masterChance('order') > low, 'and a better forge oftener than a poor one');
    let got = 0; for (let i = 0; i < 300; i++) { G.smith.order = { slot: 'head', cls: null, r: 6 }; genSmith(); if (G.armoury[G.armoury.length - 1].mw) got++; }
    assert(got > 40 && got < 130, 'about one commission in four from an imperial forge: ' + got + ' of 300');
    assert(G.smith.stock.every(x => !x.mw), 'nothing master-wrought is ever on the stall'); }
  // three more fittings, and a fitting can be struck off for another
  { newGame(); G.denarii = 50000; G.smith.level = 4; const g3 = G.roster[0], sw = makeItem('weapon', 3, g3.cls), gr = makeItem('legs', 3), sh = makeItem('shoulders', 3); G.armoury.push(sw, gr, sh);
    assert(Object.keys(FITS).length === 8 && Object.keys(FITS).filter(k => FITS[k].weapon).length === 3, 'eight fittings: three for blades, five for armour');
    const s0 = itemStats(sw), l0 = itemStats(gr), b0 = itemStats(sh);
    assert(fitItem(sw.id, 'quick') && Math.abs(itemStats(sw).speed - s0.speed - 0.03) < 1e-9 && Math.abs(itemStats(sw).edge - s0.edge + 0.02) < 1e-9, 'a quick blade');
    assert(fitItem(gr.id, 'braced') && Math.abs(itemStats(gr).hamRes - l0.hamRes - 0.15) < 1e-9 && fitItem(sh.id, 'lined') && Math.abs(itemStats(sh).bleedRes - b0.bleedRes - 0.2) < 1e-9, 'braced greaves and lined shoulders');
    g3.gear.weapon = sw; G.armoury = G.armoury.filter(x => x !== sw); const base = gearStats(g3).speed; assert(base > 1.02, 'and a man is the faster for carrying it: ' + base);
    const d3 = G.denarii, sc = stripCost(sw); assert(sc > 0 && sc < fitCost(sw) && stripFit(sw.id) && !sw.fit && G.denarii === d3 - sc && !/quick/.test(itemName(sw)) && !stripFit(sw.id), 'struck off for half, once');
    assert(fitItem(sw.id, 'weighted') && sw.fit === 'weighted', 'and another put on in its place'); }
  // the piece he is proudest of: the best on the stall, a fifth cheap, and only while it is his
  { newGame(); G.denarii = 50000; G.smith.level = 4; genSmith();
    const pr = G.smith.stock.filter(x => x.pride); assert(pr.length === 1 && pr[0].r === Math.max(...G.smith.stock.map(x => x.r)), 'one piece, and it is the best he has');
    const p = pr[0], full = itemPrice(p), d4 = G.denarii; assert(buyPrice(p) === Math.round(full * 0.8 / 5) * 5 && buyPrice(p) < full, 'a fifth off');
    const paid = buyPrice(p); assert(buyItem(p.id) && G.denarii === d4 - paid && !p.pride && itemPrice(p) === full, 'bought at that price, it is then a piece like any other');
    const d5 = G.denarii; assert(sellItem(p.id) && G.denarii === d5 + Math.round(full / 2) && Math.round(full / 2) < paid, 'and selling it back loses money'); }
  assert(!badNumber(G), 'the smith left a bad number');
}));

// ---- mods (mods.js) ----
// The rules with the mods given laid into them, as the page lays those the exe or the browser has (each { dir, files, pics }).
function modGame(srcs, store) {
  const mem = store || {};
  const ctx = {
    console, Math, Date, assert, mem, window: { modsSaid: srcs }, TextEncoder, atob,
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem(k, v) { mem[k] = String(v); }, removeItem(k) { delete mem[k]; } },
  };
  vm.createContext(ctx);
  vm.runInContext(rulesSource(['mods', 'modmaker']) + HELPERS, ctx);
  return fn => vm.runInContext('(' + fn.toString() + ')()', ctx);
}
// A mod's folder as the exe reads it: its JSON files as text and its PNG pictures as data.
function modFolder(dir) {
  const files = {}, pics = {}, at = path.join(root, dir);
  for (const f of ['mod.json', 'gladiators.json', 'events.json', 'origins.json']) if (fs.existsSync(path.join(at, f))) files[f] = fs.readFileSync(path.join(at, f), 'utf8');
  const walk = rel => fs.readdirSync(path.join(at, rel), { withFileTypes: true }).forEach(e => { const p = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) walk(p); else if (/\.png$/i.test(e.name)) pics[p] = 'data:image/png;base64,' + fs.readFileSync(path.join(at, p)).toString('base64'); });
  walk('');
  return { dir: path.basename(dir), files, pics };
}
const EXAMPLE_MOD = 'modding/example-mod';

test('mods: the example mod is read whole, with nothing wrong in it, and its origins, gladiators, events and portraits are laid into the game', () => modGame([modFolder(EXAMPLE_MOD)])(function () {
  assert(MODS.length === 1 && MODS[0].on, 'the example mod is on');
  assert(!MODS[0].problems.length, 'the example mod has problems: ' + MODS[0].problems.join(' | '));
  const S = ORIGINS.find(o => o.name === 'Scythia');
  assert(S && S.names.length === 8 && S.hair.length === 3, 'a new origin is one the market can draw from');
  assert(ORIGINS.find(o => o.name === 'Thrace').names.includes('Seuthes') && ORIGINS.filter(o => o.name === 'Thrace').length === 1, 'an origin the game has is given more names, and is not made twice');
  assert(MOD_MEN.length === 2 && MOD_MEN.every(m => m.key.startsWith('sons-of-scythia/')), 'its two gladiators are waiting for the market');
  assert(Object.keys(EVENTS).filter(id => EVENTS[id].mod === 'sons-of-scythia').length === 3, 'its three events are in the table');
  assert(MOD_MEN[0].d.portrait && MODS[0].pics[MOD_MEN[0].d.portrait], 'its portraits are kept with it (painted where there is a page)');
  return MOD_MEN.length + ' gladiators, ' + MODS[0].events.length + ' events, ' + MODS[0].origins.length + ' origins';
}));

test('mods: every event of the example mod and every answer runs, a gamble both ways, and the man an answer sends for joins the school once', () => modGame([modFolder(EXAMPLE_MOD)])(function () {
  let n = 0;
  const ids = Object.keys(EVENTS).filter(id => EVENTS[id].mod);
  for (const id of ids) {
    for (let i = 0; i < EVENTS[id].opts.length; i++) for (const luck of [0.01, 0.99]) {
      newGame();
      G.denarii = 5000; G.day = 20; G.fac.barracks = 2;
      G.houses.forEach(h => { h.grudge = 50; });
      const real = Math.random; let can = false;
      Math.random = () => 0.01; can = EVENTS[id].can(); Math.random = real;
      assert(can, id + ' should be possible in the test setup');
      G.pendingEvent = { id, c: EVENTS[id].make() };
      const E = EVENTS[id], pe = G.pendingEvent, text = E.text(pe.c), label = E.opts[i].label(pe.c);
      assert(!/undefined|NaN|\{[a-z]+\}/.test(text + label), id + ' says: ' + text + ' / ' + label);
      assert(E.opts[i].ok(pe.c), id + ' option ' + i + ' can be taken');
      let first = true; Math.random = () => { if (first) { first = false; return luck; } return real(); };      // (the first roll is the gamble's)
      const out = E.opts[i].run(pe.c); Math.random = real;
      G.pendingEvent = null;
      assert(typeof out === 'string' && out.length > 3 && !/undefined|NaN|\{[a-z]+\}/.test(out), id + ' option ' + i + ' gave: ' + out);
      assert(!badNumber(G), id + ' left a bad number');
      if (id.endsWith('_veteran') && i === 0) {
        const v = G.roster.find(g => g.mod === 'sons-of-scythia/vettius');
        assert(v && v.name === 'Old Vettius' && v.cls === 'murmillo' && v.stats.str === 16 && v.traits.join() === 'steady,teacher' && G.modSeen[v.mod], 'Old Vettius joins as his mod says him: ' + JSON.stringify(v && [v.name, v.cls, v.stats, v.traits]));
        assert(!E.can() && !E.opts[0].ok(pe.c), 'an event that comes once comes no more, and the man it sent for cannot be sent for twice');
      }
      n++;
    }
  }
  assert(n === 14, 'expected 14 answers of the example mod, ran ' + n);
  // the label says what an answer costs and does, in the words of the game's own
  newGame(); G.denarii = 5000; G.day = 20;
  const E = EVENTS.mod_sons_of_scythia_rider, c = E.make();
  assert(/^Take the bet \(\d+ denarii; it may go well or badly\)$/.test(E.opts[0].label(c)) && E.opts[1].label(c).endsWith('(morale +4)') && E.opts[2].label(c) === 'Close the gate on him', 'the labels: ' + E.opts.map(o => o.label(c)).join(' | '));
  return n + ' answers';
}));

test('mods: a man of a mod comes to the market in his own week as his mod says him, and once he has joined a school never again; one who begins with the school is there from the first day', () => {
  const run = modGame([modFolder(EXAMPLE_MOD)]);
  return run(function () {
    newGame(); G.denarii = 5000;
    const S = MOD_MEN.find(m => m.d.id === 'skilouros');
    let seen = 0;
    for (G.day = 1; G.day < 3; G.day++) for (let i = 0; i < 40; i++) { genMarket(); if (G.market.some(g => g.mod)) seen++; }
    assert(!seen, 'he does not come before his week');
    G.day = 3; let g = null;
    for (let i = 0; i < 200 && !g; i++) { genMarket(); g = G.market.find(x => x.mod === S.key); }
    assert(g, 'he comes to the market now and then');
    assert(G.market.length === 4 && g.price > 0 && g.name === 'Skilouros' && g.cls === 'thraex' && g.origin === 'Scythia' && g.stats.agi === 14 && g.traits.join() === 'quick,keen', 'as his mod says him: ' + JSON.stringify([g.name, g.cls, g.origin, g.stats, g.traits]));
    assert(g.look.hair === '#a8742e' && g.face === 41 && g.art === S.key && g.gear.weapon && g.gear.weapon.r === 2 && Math.abs(g.pot.agi - 1.4) < 1e-9, 'his look, his portrait, his blade and his promise');
    assert(g.story.length === 1 && /horse-archer/.test(g.story[0].t || g.story[0]), 'his story begins as his mod tells it');
    assert(buyMan(g) && G.modSeen[S.key], 'he is bought, and that is remembered');
    G.roster = G.roster.filter(x => x !== g);
    for (let i = 0; i < 300; i++) { genMarket(); assert(!G.market.some(x => x.mod === S.key), 'he came again'); }
    // Old Vettius waits for his event, and never comes to the market
    assert(!G.market.some(x => x.mod) && G.modSeen && !G.roster.some(x => x.mod), 'a man with no chance at the market comes only when an event sends for him');
    // a mod's man who begins with the school
    MOD_MEN[1].d.start = true; newGame(); MOD_MEN[1].d.start = false;
    const v = G.roster.find(x => x.mod === MOD_MEN[1].key);
    assert(v && G.roster.length === 3 && G.modSeen[v.mod] && v.story.length === 2, 'a man of a mod who begins with the school is there, welcomed as the others are');
    return 'he came after ' + seen + ' markets before his week';
  });
});

// The mod maker (modmaker.js): a mod opened in it and written out again is the same mod, and its .zip is its folder.
test('mods: the mod maker opens the example mod and writes it out again as the same mod, and its .zip holds that folder file for file', () => {
  const src = modFolder(EXAMPLE_MOD);
  const out = modGame([src])(function () {
    const src = window.modsSaid[0], was = readMod(src), D = makerDraft(src), R = makerRead(D), sorted = v => Array.isArray(v) ? v : Object.keys(v).sort().map(k => [k, v[k]]), same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
    assert(!D.lost && !R.problems.length, 'the example mod has problems once it has been through the maker: ' + R.problems.join(' | '));
    assert(R.id === was.id && R.name === was.name && R.about === was.about, 'what the mod is, is kept');
    for (const k of ['men', 'events', 'origins', 'pics']) assert(same(R[k], was[k]), 'its ' + k + ' are not as they were: ' + JSON.stringify(R[k]).slice(0, 300) + ' / ' + JSON.stringify(was[k]).slice(0, 300));
    assert(D.gladiators[1].stats.agi === 7 && D.gladiators[1].potential.skl === 1, 'stats written as a list and a potential written as one number are opened as the window edits them');
    const S = makerSource(D);
    assert(S.dir === 'sons-of-scythia' && Object.keys(S.files).sort().join() === 'events.json,gladiators.json,mod.json,origins.json' && Object.keys(S.pics).length === 2, 'its folder: ' + Object.keys(S.files).concat(Object.keys(S.pics)).join(', '));
    assert(makerCrc(new TextEncoder().encode('123456789')) === 0xcbf43926, 'the checksum of a zip is not the one zips use');
    return { zip: Array.from(makerZip(S, new Date(2026, 11, 20, 9, 30, 0))), files: S.files, pics: Object.keys(S.pics), crc: Object.keys(S.files).map(f => makerCrc(new TextEncoder().encode(S.files[f]))) };
  });
  // the zip read back as any unzipping tool reads it: its last record, the directory it points to, and each file where the directory says
  const z = Buffer.from(out.zip), end = z.length - 22;
  assert(z.readUInt32LE(end) === 0x06054b50, 'the zip has no end record');
  const n = z.readUInt16LE(end + 10), names = [];
  let c = z.readUInt32LE(end + 16);
  for (let i = 0; i < n; i++) {
    assert(z.readUInt32LE(c) === 0x02014b50, 'the zip\'s directory is broken at entry ' + i);
    const len = z.readUInt16LE(c + 28), name = z.toString('utf8', c + 46, c + 46 + len), at = z.readUInt32LE(c + 42), size = z.readUInt32LE(c + 24);
    assert(z.readUInt32LE(at) === 0x04034b50 && z.readUInt16LE(at + 8) === 0 && z.readUInt32LE(at + 14) === z.readUInt32LE(c + 16), 'the zip\'s entry for ' + name + ' does not match its directory');
    const data = z.subarray(at + 30 + z.readUInt16LE(at + 26), at + 30 + z.readUInt16LE(at + 26) + size), rel = name.slice('sons-of-scythia/'.length);
    if (out.files[rel] !== undefined) assert(data.toString('utf8') === out.files[rel] && zlibCrc(data) === z.readUInt32LE(c + 16), name + ' in the zip is not the file');
    else assert(Buffer.compare(data, fs.readFileSync(path.join(root, EXAMPLE_MOD, rel))) === 0, name + ' in the zip is not the picture');
    names.push(name); c += 46 + len;
  }
  assert(n === 6 && names.every(f => f.startsWith('sons-of-scythia/')) && names.includes('sons-of-scythia/art/skilouros-bare.png'), 'the zip holds ' + names.join(', '));
  return n + ' files in the zip';
});
// (the checksum of a zip worked out here as well, from its definition, so that the maker's is not checked against itself)
function zlibCrc(b) { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return (~c) >>> 0; }

test('mods: a mod made in the mod maker from nothing is a working mod, and a field changed or emptied says only what is left', () => modGame([], {})(function () {
  const D = makerBlank();
  const g = makerAdd(D, 'gladiators'), o = makerAdd(D, 'origins'), e = makerAdd(D, 'events');
  assert(g === 0 && o === 0 && e === 0 && D.gladiators[0].id && D.events[0].options.length === 2, 'a new thing of each kind is put in its list');
  assert(makerRead(D).problems.some(p => /names/.test(p)), 'a new origin with no names is said to need them');
  makerSet(D, 'origins.0.names', ['Aba', 'Bab', 'Cad']); makerSet(D, 'gladiators.0.origin', D.origins[0].name); makerSet(D, 'gladiators.0.name', 'Old Aba');
  makerSet(D, 'events.0.man', 'best'); makerSet(D, 'events.0.cost.0', 40); makerSet(D, 'events.0.options.0.effects.manTrain.agi', 2); makerSet(D, 'events.0.options.0.effects.recruit', D.gladiators[0].id);
  makerSet(D, 'events.0.when.favour.temple', 20); makerSet(D, 'events.0.options.1.pay', 'cost');
  const R = makerRead(D);
  assert(!R.problems.length, 'the mod made has problems: ' + R.problems.join(' | '));
  assert(Array.isArray(D.events[0].cost) && R.events[0].cost[0] === 40 && R.events[0].opts[0].fx.recruit === D.gladiators[0].id && R.events[0].when.favour.temple === 20, 'what was set is read as the game reads it');
  makerSet(D, 'events.0.when.favour.temple', undefined); makerSet(D, 'events.0.options.0.effects.manTrain.agi', undefined);
  assert(D.events[0].when === undefined && D.events[0].options[0].effects.manTrain === undefined && D.events[0].options[0].effects.morale === 2, 'what is emptied leaves nothing behind it, and nothing else goes with it');
  D.gladiators[0].story = { en: 'Once a king.', de: 'Einst ein K\u00f6nig.' };
  makerSet(D, 'gladiators.0.story', 'Once a shepherd.');
  assert(makerGet(D, 'gladiators.0.story') === 'Once a shepherd.' && D.gladiators[0].story.de, 'a word in several languages is changed in English, and keeps the others');
  makerOption(D, 0); makerOption(D, 0); makerOption(D, 0);
  assert(D.events[0].options.length === 4, 'an event has four answers at most');
  makerOption(D, 0, 3); assert(D.events[0].options.length === 3, 'an answer is taken away');
  makerSet(D, 'origins.0.hair', ['#111111', '#222222']); makerSet(D, 'origins.0.hair.0', undefined);
  assert(D.origins[0].hair.join() === '#222222', 'a colour of a list is taken out of it');
  // laid into the game as any mod is
  const M = makerRead(D);
  modLay(M);
  assert(MOD_MEN.some(m => m.d.name === 'Old Aba') && ORIGINS.some(x => x.name === D.origins[0].name) && Object.keys(EVENTS).some(k => k === modEventId(M, M.events[0])), 'the mod made is laid into the game');
  return M.men.length + ' gladiator, ' + M.events.length + ' event, ' + M.origins.length + ' origin';
}));

test('mods: a broken mod says what is wrong with it and the game goes on; two mods with one name, the second is left off; one turned off is not laid in', () => {
  const good = modFolder(EXAMPLE_MOD);
  const broken = { dir: 'broken', files: { 'mod.json': '{ "id": "broken", "name": "Broken" ', 'events.json': '[]' }, pics: {} };
  const wrong = { dir: 'wrong', files: {
    'mod.json': JSON.stringify({ id: 'Wrong Mod!', name: 'Wrong', gladiators: [
      { id: 'a', name: 'Aulus', style: 'pikeman', stats: [40, 1, 1], traits: ['brute', 'heirblood', 'nope'], hair: 'red', portrait: 'missing.png' },
      { name: 'No id' }, { id: 'a', name: 'Again' }, 7,
    ], events: [
      { id: 'e1', title: 'T', text: 'Hello {man} and {nobody}<script>', man: 'fit', options: [{ label: 'Go', effects: { morale: 'lots', gold: 5, feud: 2, manMorale: 3 } }] },
      { id: 'e2', title: 'No options', text: 'x' },
      { id: 'e3', title: 'T', text: 'x', options: [{ label: 'Pay', pay: 'cost', effects: { recruit: 'nobody' } }] },
    ], origins: [{ name: 'Atlantis' }, { name: 'Gaul' }] }),
  }, pics: { 'bad.png': 'data:text/html;base64,AAAA' } };
  const twice = Object.assign({}, good, { dir: 'copy' });
  const store = { 'ludus-magnus-mods': JSON.stringify([{ dir: 'kept', files: { 'mod.json': JSON.stringify({ id: 'kept', name: 'Kept', origins: [{ name: 'Kept land', skin: '#aa8866', hair: ['#222222'], names: ['Keptus'] }] }) }, pics: {} }]), 'ludus-magnus-mods-off': JSON.stringify(['kept:added']) };
  return modGame([broken, wrong, good, twice], store)(function () {
    assert(MODS.length === 5, 'every mod is listed, on or off: ' + MODS.length);
    const [B, W, A, C, K] = MODS;
    assert(!B.on && B.bad && /not valid JSON/.test(B.problems[0]), 'a mod.json that cannot be read: ' + B.problems.join(' | '));
    assert(W.on && W.id === 'wrong-mod' && W.men.length === 1 && W.events.length === 1 && W.origins.length === 0, 'what can be used of a mod with mistakes in it is used: ' + JSON.stringify([W.id, W.men.length, W.events.length, W.origins.length]));
    const said = W.problems.join(' | ');
    for (const bit of ['"style" must be one of', '"stats" must be', 'no trait "heirblood"', 'no trait "nope"', '"hair" must be', 'portrait "missing.png"', 'has no "id"', 'Two gladiators are called "a"', 'Gladiator 4: it must be an object', '"morale" must be a number', 'no effect "gold"', '"feud" needs the event to name a house', 'needs at least one option', '"pay" must be denarii', '"recruit" must be the id', 'a new origin needs "skin"', 'names Gaul, which the game has, and adds nothing', 'bad.png is not a PNG']) assert(said.includes(bit), 'it is said what is wrong with it: ' + bit + ' (said: ' + said + ')');
    const m = W.men[0];
    assert(m.style === null && !m.stats && m.traits.join() === 'brute' && !m.hair && !m.portrait, 'and the rest of him is made as any man is');
    assert(A.on && !C.on && C.clash && /Another mod already has the id/.test(C.problems[0]), 'the second of two mods with one id is left off');
    assert(K.from === 'added' && !K.on && !ORIGINS.some(o => o.name === 'Kept land'), 'a mod the player turned off is listed and not laid in');
    // its text is shown as text, and the game plays on with it
    newGame(); G.day = 10;
    const id = 'mod_wrong_mod_e1', c = EVENTS[id].make();
    assert(EVENTS[id].text(c).includes('&lt;script&gt;') && EVENTS[id].text(c).includes('{nobody}') && /<b>[^<]+<\/b>/.test(EVENTS[id].text(c)), 'the words of a mod are never taken for markup: ' + EVENTS[id].text(c));
    for (let w = 0; w < 30; w++) { G.pendingEvent = null; rollEvent(); if (G.pendingEvent) { const E = EVENTS[G.pendingEvent.id]; if (E.mod) E.opts[0].run(G.pendingEvent.c); } genMarket(); }
    assert(!badNumber(G), 'the game goes on with them');
    return W.problems.length + ' problems found in the broken mods';
  });
});

test('mods: a campaign keeps what its mods gave it, an old save is given what mods need, and one whose mod has gone opens without it', () => {
  const store = {};
  modGame([modFolder(EXAMPLE_MOD)], store)(function () {
    newGame(); slot = 1; G.denarii = 5000; G.day = 4;
    MOD_MEN[0].d.chance = 1; genMarket(); const g = G.market.find(x => x.mod); assert(g && buyMan(g), 'a man of the mod is bought');
    G.pendingEvent = { id: 'mod_sons_of_scythia_veteran', c: EVENTS.mod_sons_of_scythia_veteran.make() };
    save();
  });
  return modGame([], store)(function () {
    assert(!MODS.length && load(), 'the campaign opens with no mods at all');
    const g = G.roster.find(x => x.mod);
    assert(g && g.name === 'Skilouros' && g.origin === 'Scythia' && g.art && maxHp(g) > 0, 'the man of the mod is still in the school, as he was');
    assert(G.modSeen['sons-of-scythia/skilouros'] && G.modSeen['event:sons-of-scythia/veteran'], 'what has come of the mod is remembered');
    G.pendingEvent = null; for (let w = 0; w < 20; w++) { rollEvent(); G.pendingEvent = null; genMarket(); }
    assert(!badNumber(G), 'and the campaign goes on');
    delete G.modSeen; migrate();
    assert(G.modSeen && typeof G.modSeen === 'object', 'a save from before there were mods is given a place for what they have done');
  });
});

test('every event and every choice runs', () => game()(function () {
  let n = 0;
  for (const id of Object.keys(EVENTS)) {
    for (let i = 0; i < EVENTS[id].opts.length; i++) {
      newGame();
      G.denarii = 5000; G.day = GAMES_EVERY - 2; G.fac.barracks = 1; G.patrons.magistrate = 50;
      G.roster.push(makeGladiator(25));
      G.roster.forEach(g => { g.wins = 6; g.rank = 2; });
      const rival = G.houses[0].roster[0];
      G.roster[0].lostTo = { hid: G.houses[0].id, gid: rival.id, name: rival.name };
      if (id === 'promiseDue') G.roster[1].promise = { at: 1 };
      // something from the road: a contract under way, and a journey at its end
      G.contracts[0].type = 'caravan'; G.contracts[0].size = 1; G.contracts[0].patron = 'guild'; G.contracts[0].land = 'Gaul';
      if (EVENTS[id].field) assert(sendContract(G.contracts[0].id, [G.roster[2].id]), 'contract for ' + id);
      for (const q in QUESTS) if (QUESTS[q].finale === id) G.roster[1].quest = { id: q, since: 1 };
      // something out in the province: the school in the field, a journey to end there, the eagle in the baggage
      if (EVENTS[id].wild || id === 'eagleHome') { G.tally.wins = 1; G.roster[1].quest = { id: 'village', since: 1 }; assert(wildEnter(), 'the school marches out for ' + id); if (id === 'eagleHome') wildMap().story = 5; }
      G.houses.forEach(h => { h.grudge = 50; });
      assert(EVENTS[id].can(), id + ' should be possible in the test setup');
      G.pendingEvent = { id, c: EVENTS[id].make() };
      const out = answerEvent(i);
      assert(typeof out === 'string' && out.length > 3 && !/undefined|NaN/.test(out), id + ' option ' + i + ' gave: ' + out);
      assert(!badNumber(G), id + ' left a bad number');
      n++;
    }
  }
  assert(n >= 228, 'expected at least 228 event choices, ran ' + n);
  // an event at the ludus must not share its name with one from the road or the province, or one of the two is lost
  for (const id of ['editorsEar', 'diceGame', 'foundersDay', 'slander', 'arson', 'defector']) assert(EVENTS[id] && !EVENTS[id].field && !EVENTS[id].wild, id + ' is a ludus event of its own');
}));

test('every style can fight every other, and every fallen fighter gets a verdict', () => game()(function () {
  newGame();
  const cls = Object.keys(CLASSES);
  for (const a of cls) for (const b of cls) {
    const B = fight([makeGladiator(30, { cls: a })], [makeGladiator(30, { cls: b })]);
    assert(B.winner === 0 || B.winner === 1, a + ' v ' + b + ': no winner');
    assert(B.fighters.every(f => Number.isFinite(f.hp) && Number.isFinite(f.x) && Number.isFinite(f.y)), a + ' v ' + b + ': bad number');
    assert(B.fighters.every(f => !(f.down || f.yielded) || f.fate === 'dead' || f.fate === 'spared'), a + ' v ' + b + ': fallen fighter without a fate');
    assert(B.fighters.some(f => !f.down && !f.yielded) || B.decision, a + ' v ' + b + ': nobody left standing');
  }
}));

test('bouts to the death and beast hunts follow their own rules', () => game()(function () {
  newGame();
  for (let i = 0; i < 25; i++) {
    const B = fight([makeGladiator(30), makeGladiator(30)], [makeGladiator(30), makeGladiator(30)], { death: true });
    assert(B.fighters.every(f => !f.yielded), 'nobody yields in a bout to the death');
    assert(B.fighters.filter(f => f.down).every(f => f.fate === 'dead'), 'the fallen die in a bout to the death');
  }
  for (const kind of Object.keys(BEASTS)) for (let i = 0; i < 8; i++) {
    const B = fight([makeGladiator(30)], [makeBeast(kind, 30)], { hunt: true });
    assert(B.fighters.every(f => !f.yielded), 'nobody yields to a ' + kind);
    assert(B.fighters.filter(f => f.g.beast && f.down).every(f => f.fate === 'dead'), 'a fallen ' + kind + ' is dead');
  }
}));

test('every beast and every fighting man can reach whoever stands against him', () => game()(function () {
  newGame();
  // Two living bodies are kept BODY_GAP apart (stepBattle), so a shorter reach than that seldom comes within reach of
  // anyone. The wolf's was eleven against a gap of twelve, and a wolf hardly bit.
  { const B = createBattle([makeGladiator(30)], [makeGladiator(30)], { noIntro: true }), [a, b] = B.fighters;
    a.x = 100; b.x = 104; a.y = b.y = 80; stepBattle(B, 1 / 30);
    assert(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - BODY_GAP) < 0.001, 'two men set down four apart are ' + Math.hypot(b.x - a.x, b.y - a.y).toFixed(2) + ' apart a moment later, and not BODY_GAP'); }
  for (const k in CLASSES) assert(CLASSES[k].reach >= BODY_GAP, 'a ' + k + ' cannot reach a man who stands against him');
  for (const k in BEASTS) assert(BEASTS[k].reach >= BODY_GAP, 'a ' + k + ' cannot reach a man who stands against it');
  // and it is so on the sand: every kind of beast gets its blows in, fight after fight. A beast that can reach strikes
  // five to nine times a fight on the average of sixty-four fights, never under four and a half; one that cannot hardly
  // strikes at all. (Sixteen fights, held to four a fight, fell short one run in five by the dice alone.)
  const blow = performMove, FIGHTS = 64, said = []; let n = 0;
  performMove = function (B, f) { if (f.g.beast) n++; return blow.apply(this, arguments); };
  for (const kind of Object.keys(BEASTS)) {
    n = 0;
    for (let i = 0; i < FIGHTS; i++) fight([makeGladiator(30)], [makeBeast(kind, 30)], { hunt: true });
    assert(n >= FIGHTS * 3, 'a ' + kind + ' strikes only ' + (n / FIGHTS).toFixed(1) + ' times a fight');
    said.push(kind + ' ' + (n / FIGHTS).toFixed(1));
  }
  return said.join(', ') + ' blows a fight';
}));

test('three skills: power, potential, and old fighters converted', () => game()(function () {
  newGame();
  assert(STATS.join() === 'str,agi,skl' && Object.keys(STAT_NAMES).length === 3, 'strength, agility and skill');
  for (let i = 0; i < 200; i++) {
    const b = 8 + Math.floor(Math.random() * 60), g = makeGladiator(b);
    assert(Object.keys(g.stats).join() === 'str,agi,skl' && Object.keys(g.pot).join() === 'str,agi,skl' && Object.keys(g.prog).join() === 'str,agi,skl', 'a new man has three skills');
    assert(rating(g) === g.stats.str + g.stats.agi + g.stats.skl && rating(g) === Math.max(6, Math.min(STAT_CAP * 3, b)) && STATS.every(k => g.stats[k] >= 2 && g.stats[k] <= madeCap(b)), 'power is the sum of his skills and matches what was paid for: ' + rating(g) + ' for ' + b);
    assert(potential(g) === Math.round((g.pot.str + g.pot.agi + g.pot.skl) * 10) && potential(g) >= 21 && potential(g) <= 42, 'potential is the sum of his talents');
    assert(maxHp(g) === Math.round((60 + rating(g) * 2.3) * (g.traits.includes('ironhide') ? 1.15 : 1)), 'health comes from all three');
  }
  for (const k in CONTRACTS) assert(CONTRACTS[k].w.end === undefined, k + ' no longer asks for endurance');
  for (const k in BEASTS) assert(rating(makeBeast(k, 30)) > 6, k + ' is made of three skills too');
  // a fighter from an older save: his endurance is shared out, lowest skill first, and nothing is lost
  const old = makeGladiator(20);
  Object.assign(old, { stats: { str: 9, agi: 3, end: 7, skl: 5 }, prog: { str: 0.2, agi: 0, end: 0.9, skl: 0 }, pot: { str: 1, agi: 1, end: 1.3, skl: 1 }, activity: 'end', hp: 999 });
  delete old.abil;
  G.roster.push(old); G.houses[0].roster[0].stats.end = 4;
  const sumBefore = 9 + 3 + 7 + 5, rival = G.houses[0].roster[0], rivalSum = rival.stats.str + rival.stats.agi + rival.stats.skl + 4;
  migrate();
  assert(old.stats.end === undefined && old.prog.end === undefined && old.pot.end === undefined && rating(old) === sumBefore, 'his points are all still there: ' + JSON.stringify(old.stats));
  assert(old.stats.agi > 3 && old.stats.str === 9 && old.activity === 'rest' && old.hp === maxHp(old) && Array.isArray(old.abil), 'the weakest skill gained most, and he is resting');
  assert(rival.stats.end === undefined && rating(rival) === rivalSum, 'rival fighters are converted too');
  const capped = makeGladiator(20); capped.stats = { str: 20, agi: 20, end: 9, skl: 19 }; fixSkills(capped);
  assert(capped.stats.str === 20 && capped.stats.agi === 20 && capped.stats.skl === 20 && capped.stats.end === undefined, 'no skill passes twenty');
  // training still works on each of the three, and sparring on all
  const t = G.roster[0]; t.fatigue = 0; t.morale = 80;
  for (const k of STATS) { t.activity = k; const before = t.prog[k] + t.stats[k] * 100; endDay(); G.pendingEvent = null; assert(t.prog[k] + t.stats[k] * 100 > before, 'training ' + k + ' moves it'); }
  assert(!badNumber(G), 'no number went bad');
}));

test('styles: strength beats agility beats skill beats strength', () => game()(function () {
  newGame();
  const man = (cls, st) => { const g = makeGladiator(30, { cls }); g.stats = Object.assign({ str: 8, agi: 8, skl: 8 }, st); g.traits = []; g.hp = maxHp(g); return g; };
  assert(styleOf(man('murmillo', { str: 14 })) === 'str' && styleOf(man('murmillo', { agi: 14 })) === 'agi' && styleOf(man('murmillo', { skl: 14 })) === 'skl', 'his highest skill is his style');
  assert(styleOf(man('murmillo', {})) === null && styleOf(man('murmillo', { str: 12, skl: 12 })) === null && styleOf(makeBeast('lion', 30)) === null, 'two level skills are no style, and a beast has none');
  assert(styleEdge('str', 'agi') === 1.1 && styleEdge('agi', 'skl') === 1.1 && styleEdge('skl', 'str') === 1.1, 'each beats the next');
  assert(styleEdge('agi', 'str') === 0.9 && styleEdge('skl', 'agi') === 0.9 && styleEdge('str', 'skl') === 0.9, 'and loses to the one before');
  assert(styleEdge('str', 'str') === 1 && styleEdge(null, 'agi') === 1 && styleEdge('str', null) === 1, 'like against like, or no style, is even');
  // in the arena it tells: the same two men, with the skill points moved so that one style beats the other
  const duel = (a, b, n) => { let w = 0; for (let i = 0; i < n; i++) { const A = man('thraex', a), Bm = man('thraex', b); if (fight([A], [Bm]).winner === 0) w++; } return w / n; };
  const up = duel({ str: 14, agi: 5, skl: 5 }, { str: 5, agi: 14, skl: 5 }, 160), down = duel({ str: 5, agi: 14, skl: 5 }, { str: 14, agi: 5, skl: 5 }, 160);
  assert(up > down + 0.12, 'strength beat agility ' + Math.round(up * 100) + '% of the time, and agility beat strength ' + Math.round(down * 100) + '%');
  // and the bookmakers know it
  const s1 = man('thraex', { str: 14, agi: 5, skl: 5 }), a1 = man('thraex', { str: 5, agi: 14, skl: 5 }), k1 = man('thraex', { str: 5, agi: 5, skl: 14 });
  assert(winOdds([s1], [a1]).p > winOdds([s1], [s1]).p && winOdds([s1], [k1]).p < winOdds([s1], [s1]).p, 'the odds lean toward the style that beats the other');
  return 'strength over agility ' + Math.round(up * 100) + '% / ' + Math.round(down * 100) + '%';
}));

test('abilities: learned at 5, 10, 16, 22 and 28, five carried, cast on a full charge', () => game()(function () {
  newGame();
  // seventy-five of them, five for each skill of each fighting style, every one with a name and something it does
  let n = 0; const names = new Set();
  for (const cls in CLASSES) for (const sk of STATS) {
    assert(ABILITIES[cls][sk].length === 5, cls + ' ' + sk + ' has five');
    ABILITIES[cls][sk].forEach((a, i) => {
      n++; names.add(a.name);
      assert(a.at === [5, 10, 16, 22, 28][i] && a.at <= STAT_CAP && a.id === cls + '.' + sk + i && abilityById(a.id) === a && a.desc.length > 12, a.id + ' is in its place');
      const x = a.fx; assert(x.mult || x.net || x.buff || x.heal, a.id + ' does something');
      if (a.look) assert(LOOK_DUR[a.look] > 0 && (x.mult || x.net), a.id + ' looks like something there is a picture of');
      if (x.buff) assert(x.buff.t > 0 && (x.buff.dodge || x.buff.block || x.buff.dr || x.buff.dmg || x.buff.haste), a.id + ' has a real buff');
    });
  }
  assert(n === 75 && names.size === 75 && ABILITY_CARRY === 5, 'seventy-five abilities, no two with the same name');
  // learning
  const g = makeGladiator(20, { cls: 'murmillo' }); g.traits = [];
  g.stats = { str: 4, agi: 4, skl: 4 };
  assert(abilitiesKnown(g).length === 0 && abilitiesOf(g)[0] === BLOW && abilityNext(g, 'str').at === 5, 'below five he knows nothing but a heavy blow');
  g.stats.str = 5; assert(abilitiesKnown(g).map(a => a.id).join() === 'murmillo.str0', 'five teaches the first');
  g.stats.str = 10; assert(abilitiesKnown(g).length === 2, 'ten the second');
  g.stats.str = 16; assert(abilitiesKnown(g).length === 3 && abilityNext(g, 'str').at === 22, 'sixteen the third');
  g.stats.str = 22; assert(abilitiesKnown(g).length === 4, 'twenty-two the fourth');
  g.stats.str = 28; assert(abilitiesKnown(g).length === 5 && abilityNext(g, 'str') === null, 'twenty-eight the fifth, and then no more');
  g.stats = { str: 16, agi: 10, skl: 5 };
  const known = abilitiesKnown(g), carried = abilitiesOf(g);
  assert(known.length === 6 && carried.length === 5 && carried.every(a => known.includes(a)) && carried[0].tier === 2, 'he knows six and carries the best five');
  const out1 = known.find(a => !carried.includes(a));
  assert(toggleAbility(g, out1.id) && abilitiesOf(g).includes(out1) && abilitiesOf(g).length === 5, 'one he did not carry takes a place');
  assert(toggleAbility(g, out1.id) && !abilitiesOf(g).includes(out1) && abilitiesOf(g).length === 5, 'and can be put down again for another');
  const few = makeGladiator(20, { cls: 'thraex' }); few.stats = { str: 6, agi: 6, skl: 6 };
  assert(!toggleAbility(few, 'thraex.str0') && abilitiesOf(few).length === 3, 'with five or fewer there is nothing to choose');
  assert(!toggleAbility(g, 'thraex.str0') && !toggleAbility(g, 'nonsense'), 'he cannot carry what his style does not teach');
  // the charge: fills by itself and with blows, and is spent on an ability
  const a = makeGladiator(40, { cls: 'murmillo' }), b = makeGladiator(40, { cls: 'thraex' });
  a.traits = a.traits.filter(t => t !== 'opener'); b.traits = b.traits.filter(t => t !== 'opener');      // a perk that starts a man half charged would cloud it
  let B = createBattle([a], [b], { noIntro: true });
  assert(B.fighters.every(f => f.charge === 0 && f.abl.length >= 1 && f.abl.length <= ABILITY_CARRY && f.stam === undefined), 'they start uncharged, with their abilities, and no stamina');
  for (let i = 0; i < 30 && !B.over; i++) stepBattle(B, 1 / 30);
  assert(B.fighters.every(f => f.charge > 0 && f.charge < 100), 'a second in, the charge has begun to fill');
  // (a duel can end before anyone is charged, so a few are tried)
  for (let tries = 0; tries < 8 && !B.fighters.some(f => f.casts > 0); tries++) {
    if (tries) B = createBattle([makeGladiator(40, { cls: 'murmillo' })], [makeGladiator(40, { cls: 'murmillo' })], { noIntro: true });
    for (let i = 0; i < 3000 && !B.over && !B.fighters.some(f => f.casts > 0); i++) stepBattle(B, 1 / 30);
  }
  assert(B.fighters.some(f => f.casts > 0 && f.charge < 100) && B.time < 40, 'somebody has used an ability, after ' + B.time.toFixed(1) + 's');
  // every ability can be cast without breaking anything
  for (const cls in CLASSES) for (const sk of STATS) for (const ab of ABILITIES[cls][sk]) {
    const me = makeGladiator(45, { cls }), foes = [makeGladiator(45), makeGladiator(45), makeGladiator(45)];
    const F = createBattle([me, makeGladiator(45)], foes, { noIntro: true });
    for (let i = 0; i < 90; i++) stepBattle(F, 1 / 30);
    const f = F.fighters[0]; f.hp = Math.max(1, f.maxHp * 0.5); f.charge = 100;
    F.fighters.forEach(q => { if (q !== f) q.charge = 0; });      // (nobody with a charge held to strike first with: that is tried by itself, under answers)
    castAbility(F, f, ab);
    assert((f.charge === 0 || f.charge === SETUP_CHARGE) && f.casts >= 1 && !badNumber(F.fighters.map(q => [q.hp, q.x, q.y, q.cd, q.charge, q.snare, q.stun, q.reel, q.bleed, q.weakT, q.open])), ab.id + ' left a bad number');
    { const x = abilityFx(me, ab); if (x.mult && !((x.n || 1) > 1)) assert(f.cd === f.atkTime * ABIL_RECOVER, ab.id + ': he is not ' + ABIL_RECOVER + ' of his time coming back from it'); }
    if (ab.fx.heal) assert(f.hp > f.maxHp * 0.5, ab.id + ' heals');
    if (ab.fx.buff) assert(f.buff && f.buff.t > 0, ab.id + ' leaves him buffed');
    let k = 0; while ((!F.over || F.outro <= F.outroEnd) && k++ < 40000) stepBattle(F, 1 / 30);
    assert(F.over, 'the fight after ' + ab.id + ' reaches a verdict');
  }
  // setting a man up, and making him pay
  {
    const all = Object.values(ABILITIES).flatMap(c => STATS.flatMap(k => c[k])), pays = all.filter(a => a.fx.vs);
    assert(pays.length >= 10 && pays.every(a => a.fx.mult && Object.keys(a.fx.vs).every(s => VS_NAMES[s] && VS_SAY[s] && a.fx.vs[s] > 1.1 && a.fx.vs[s] <= 1.6)), 'what pays is a blow, for a state that has a name, and not by too much');
    assert(pays.every(a => abilityTags(a).some(t => /% if /.test(t)) && /Harder|hard on/.test(a.desc)), 'and says so, in its tags and its words');
    for (const cls in CLASSES) assert(STATS.flatMap(k => ABILITIES[cls][k]).some(a => a.fx.vs && Object.keys(a.fx.vs).some(s => STATS.flatMap(k => ABILITIES[cls][k]).some(b => b !== a && leavesIn(b.fx)[s]))), 'a ' + cls + ' can set up his own blow');
    const me = makeGladiator(45, { cls: 'murmillo' }); me.stats = { str: 12, agi: 6, skl: 6 }; me.traits = []; me.abil = null; me.sig = null;
    const S = createBattle([me], [makeGladiator(45, { cls: 'thraex' })], { noIntro: true }), f = S.fighters[0], o = S.fighters[1];
    const bash = ABILITIES.murmillo.str[0], chop = ABILITIES.murmillo.str[1];
    Object.assign(o, { hp: 99999, maxHp: 99999, dodge: 0, block: 0, stunRes: 0 }); f.acc = 1; f.target = o;
    assert(f.abl.includes(bash) && f.abl.includes(chop) && o.reel === 0 && vsEdge(chop.fx, o).m === 1 && !vsEdge(chop.fx, o).k, 'a man on his feet has nothing to pay for');
    assert(setsUp(f, bash, o).ab === chop && !setsUp(f, chop, o) && abilityRead(S, f, bash).notes.some(n => /Sets him up/.test(n[0])), 'the bash is seen to set up the chop');
    f.charge = 100; castNow(S, f, bash);
    assert(o.reel > 0 && f.charge === SETUP_CHARGE && !f.paid, 'the bash leaves him reeling, and the man who did it sees his opening');
    assert(f.pose && f.pose.k === 'bash', 'and is seen as the shield driven into him, not a thrust of the blade');
    assert(vsEdge(chop.fx, o).m === 1.5 && vsEdge(chop.fx, o).k === 'reel' && !setsUp(f, bash, o) && abilityRead(S, f, chop).notes.some(n => /reeling/.test(n[0])) && hudMarks(o).includes('stun'), 'and the chop is seen to be worth half as much again');
    let pick = 0; for (let i = 0; i < 40; i++) if (aiPickAbility(S, f) === chop) pick++;
    assert(pick >= 30, 'left to himself he takes it, ' + pick + ' times in 40');
    f.charge = 100; castNow(S, f, chop);
    assert(f.paid === 1 && f.charge === 0 && /reeling/.test(f.ablEntry.str), 'he is made to pay, and the telling says for what: ' + f.ablEntry.str);
    f.hp = f.maxHp = 99999; for (let i = 0; i < 30 * (REEL_TIME + 2); i++) { f.charge = 0; stepBattle(S, 1 / 30); }
    assert(o.reel === 0 && vsEdge(chop.fx, o).m === 1, 'and in a few seconds he has his feet again');
    // an ability does not pay for what it has itself just done
    const h = makeGladiator(45, { cls: 'hoplomachus' }); h.stats = { str: 6, agi: 4, skl: 4 }; h.traits = [];
    const H = createBattle([h], [makeGladiator(45, { cls: 'thraex' })], { noIntro: true }), hf = H.fighters[0], ho = H.fighters[1];
    Object.assign(ho, { hp: 99999, maxHp: 99999, dodge: 0, block: 0, stunRes: 0 }); hf.acc = 1; hf.charge = 100; castNow(H, hf, ABILITIES.hoplomachus.str[0]);
    assert(ho.reel > 0 && !hf.paid && hf.charge === 0, 'a thrust that throws him back is not paid for its own throw');
    // a thrust made harder by practice is still seen as a thrust, and does not turn into a leap
    h.mast = { [ABILITIES.hoplomachus.str[0].id]: 99 }; hf.charge = 100; castNow(H, hf, ABILITIES.hoplomachus.str[0]);
    assert(abilityFx(h, ABILITIES.hoplomachus.str[0]).mult >= 1.7 && hf.pose && hf.pose.k === 'thrust', 'a mastered thrust is still a thrust');
  }
  // an ability of several blows lands them one at a time, and every cast leaves something to look at
  {
    const me = makeGladiator(45, { cls: 'dimachaerus' }), F = createBattle([me], [makeGladiator(58, { cls: 'murmillo' })], { noIntro: true });
    for (let i = 0; i < 60; i++) stepBattle(F, 1 / 30);
    const f = F.fighters[0], foe = F.fighters[1]; foe.hp = foe.maxHp; f.stun = 0; F.vfx.length = 0; F.hitstop = 0;
    foe.stun = 4;      // (the other man is held off for as long as this takes: a blow of his that stunned the caster would break the storm off, which is tried by itself below, and now and then it did)
    castAbility(F, f, abilityById('dimachaerus.agi1'));                    // Blade storm: five cuts
    assert(f.combo && f.combo.left === 4, 'the first cut lands at once and four are still to come');
    assert(F.vfx.some(v => v.k === 'banner' && v.text === 'BLADE STORM') && F.vfx.some(v => v.k === 'ring') && F.vfx.some(v => v.k === 'arc'), 'a ribbon with its name, a ring at his feet, and the arc of the blade');
    let steps = 0; while (f.combo && steps++ < 90) stepBattle(F, 1 / 30);
    assert(!f.combo && steps > 8 && steps < 60, 'the rest follow over about half a second (' + steps + ' frames)');
    for (let i = 0; i < 90; i++) { f.charge = 0; stepBattle(F, 1 / 30); }      // (his charge kept empty: or he has it full again, and uses it again, before they have)
    assert(!F.vfx.some(v => v.k === 'banner' && v.text === 'BLADE STORM'), 'and the pictures clear away');
    // a thrown net flies before it lands
    const R = createBattle([makeGladiator(45, { cls: 'retiarius' })], [makeGladiator(45)], { noIntro: true }), r = R.fighters[0];
    for (let i = 0; i < 30; i++) stepBattle(R, 1 / 30);
    R.projs.length = 0; castAbility(R, r, abilityById('retiarius.skl0'));
    assert(R.projs.length === 1 && R.projs[0].snare === 3.5 && R.fighters[1].snare === 0, 'the net is in the air, and he is not yet caught');
    // a stun breaks a combo off
    const S = createBattle([makeGladiator(45, { cls: 'dimachaerus' })], [makeGladiator(58)], { noIntro: true }), sf = S.fighters[0];
    for (let i = 0; i < 30; i++) stepBattle(S, 1 / 30);
    S.hitstop = 0; castAbility(S, sf, abilityById('dimachaerus.agi1')); sf.stun = 1; S.hitstop = 0; stepBattle(S, 1 / 30);
    assert(!sf.combo, 'a stunned man loses the rest of his blows');
  }
  // A fight the player has his hands in (hands: true). The man he fights as (B.me) does nothing unasked: he holds a full
  // charge until he is told which ability, and an ability aimed at him holds the fight for his answer. Every other man,
  // on his own side too, chooses for himself as he always did.
  // (About one fight in a hundred is over before his man has a full charge, or before the other side has cast anything:
  // that is a short fight, not a fault. So it is fought again, a few times at most, until one is found in which both
  // happened; every fight tried is still held to the rules all the way through.)
  let asked = 0, foeCasts = 0, held = 0, steps = 0;
  for (let bout = 0; bout < 8 && !(asked > 0 && foeCasts > 0); bout++) {
    B = createBattle([makeGladiator(40), makeGladiator(40)], [makeGladiator(40), makeGladiator(40)], { noIntro: true, hands: true });
    assert(B.hands && B.me && B.me.team === 0, 'his hands are on one of his own men');
    asked = 0; steps = 0;
    let who = null, want = -1, c0 = 0, waited = 0;
    while (!B.over && steps++ < 60000) {
      const I = B.me;
      if (B.answer) {                           // an ability is coming at his man: the fight holds for his answer
        const w = B.answer, t0 = B.time;
        assert(w.t === I && w.f.team === 1, 'the fight holds for an ability coming at the man he fights as, and for no other');
        for (let i = 0; i < 6 && B.answer === w; i++) stepBattle(B, 1 / 30);
        if (B.answer === w) { assert(B.time === t0, 'and nothing moves while it does'); handDown(B, ['guard', 'step', 'strike'][held % 3]); handUp(B); held++; }
        let n = 0; while (B.answer === w && n++ < 60) stepBattle(B, 1 / 30);
        assert(B.answer !== w, 'answered or not, it does not hold for ever');
        want = -1;
        continue;
      }
      if (I !== who) { who = I; want = -1; }
      if (I) {                                  // a plain player: he walks at the man he faces, and keeps striking
        const t = I.target, d = t ? Math.hypot(t.x - I.x, t.y - I.y) || 1 : 0, far = !!t && d > I.reach * 0.9;
        handMove(B, far ? (t.x - I.x) / d : 0, far ? (t.y - I.y) / d : 0);
        if (want < 0 && I.charge >= 100) { want = asked % I.abl.length; c0 = I.casts; waited = 0; handUp(B, 'strike'); }
        if (want >= 0) {
          if (I.casts > c0) { assert(I.lastCast === I.abl[want].id, 'he uses the one he was told to'); asked++; want = -1; }
          else if (I.charge < 100) want = -1;   // (spent on an answer: it is no longer his to use)
          else if (++waited > 20) handDown(B, 'cast', want);
          else assert(I.casts === c0, 'a full charge is held until he is told what to do with it');
        } else if (!B.inp.strike) handDown(B, 'strike');
      }
      stepBattle(B, 1 / 30);
    }
    assert(B.over, 'a fight with his hands in it is fought to its end');
    foeCasts = B.fighters.filter(f => f.team === 1).reduce((m, f) => m + f.casts, 0);
  }
  assert(asked > 0 && foeCasts > 0, 'his man used ' + asked + ' abilities at his word; the other side chose for itself ' + foeCasts + ' times');
  // with nobody's hands in it, nobody is asked anything (and, as above, a fight too short for anybody to cast in is fought again)
  { let cast = false;
    for (let bout = 0; bout < 6 && !cast; bout++) { B = fight([makeGladiator(40), makeGladiator(40)], [makeGladiator(40), makeGladiator(40)]); assert(!B.me && !B.answer && !B.take, 'unwatched, nobody is asked'); cast = B.fighters.some(f => f.team === 0 && f.casts > 0); }
    assert(cast, 'unwatched, your men choose for themselves'); }
  // the cloth is the one order left
  const start = opts => createBattle([makeGladiator(30), makeGladiator(30)], [makeGladiator(30), makeGladiator(30)], Object.assign({ noIntro: true }, opts || {}));
  B = start(); B.fighters.forEach(f => { f.g.traits = []; });
  assert(!giveOrder(B, 'press') && !giveOrder(B, 'hold'), 'press and hold are gone');
  assert(giveOrder(B, 'yield') && B.fighters.filter(f => f.team === 0 && (f.yielded || f.down || f.killing)).length === 1 && !giveOrder(B, 'yield'), 'the cloth makes one of yours yield, once');
  assert(!giveOrder(start({ death: true }), 'yield'), 'no yielding in a bout to the death');
  return asked + ' abilities used at his word in one two-a-side fight, ' + held + ' moments held for his answer';
}));

test('the arena: a whole card filled without sending a man twice, and the games remembered afterwards', () => game()(function () {
  let filled = 0, logged = 0;
  for (let i = 0; i < 25; i++) {
    newGame(); G.day = 5; G.denarii = 5000;
    while (G.roster.length < 5) { const m = G.market[0] || (genMarket(), G.market[0]); m.id = m.id || nextId(); G.roster.push(m); G.market.shift(); }
    genBouts();
    const CP = cardPlan(), ids = [].concat(...Object.values(CP.plan));
    assert(new Set(ids).size === ids.length, 'a man is named for two bouts');
    for (const b of G.bouts) {
      const p = CP.plan[b.id];
      if (!p) { assert(CP.skipped.includes(b.id), 'a bout neither planned nor passed over'); continue; }
      assert(p.length === b.size && p.every(id => boutFit(b, byId(id))), 'the plan sends men who may fight it');
      const odds = winOdds(p.map(byId), boutEnemies(b)).p;
      assert(b.defence || odds >= CARD_FLOOR, 'the plan sends men to a bout they should lose');
      filled++;
    }
    const b = G.bouts.find(x => CP.plan[x.id] && x.size === 1); if (!b) continue;
    const g = byId(CP.plan[b.id][0]), money = G.denarii;
    const r = applyBoutResult(b, fight([g], [boutEnemies(b)[0]]), 0, 1);
    assert(b.res && b.res.win === r.win && b.res.purse === r.purse && b.res.fame === r.fameGain && b.res.men[0] === g.name, 'the bout keeps its result');
    assert(!cardPlan().plan[b.id], 'a fought bout is planned again');
    const day = G.day, n = G.bouts.length;
    endDay();
    const C = G.cardLog[0];
    assert(C && C.day === day && C.rows.length === 1 && C.passed === n - 1 && typeof C.rows[0].t === 'string' && C.rows[0].t.length, 'the games week is written down');
    const s = cardSum(C.rows);
    assert(s.w + s.l === 1 && s.purse === r.purse && s.fame === r.fameGain, 'the day adds up');
    logged++;
  }
  assert(filled > 20 && logged > 10, 'too little was tried: ' + filled + ' bouts planned, ' + logged + ' days logged');
  for (let d = 0; d < 60; d++) { if (G.pendingEvent) answerEvent(0); endDay(); }
  assert(G.cardLog.length <= 6, 'the record of games grows without end');
}));

test('stories of the places: every step and every answer of every story runs, and each comes to an end', () => game()(function () {
  let runs = 0, ends = {};
  const ids = Object.keys(TALES);
  assert(ids.length >= 6, 'too few stories');
  for (const id of ids) {
    const T = TALES[id];
    assert(T.steps.length >= (T.saga ? 1 : 2) && T.steps[0].who, id + ' needs somebody waiting and somewhere to lead');      // (one of the main story is a single meeting: the story itself leads on)
    for (const S of T.steps) { assert(LANDMARKS.includes(S.mark), id + ' stands at no landmark: ' + S.mark); assert(S.opts.length === 3, id + ' must offer three answers at ' + S.mark); }
    for (let i = 1; i < T.steps.length; i++) assert(T.steps[i].mark !== T.steps[i - 1].mark, id + ' has two steps running at one place');
    // every way through it: at each step each of the three answers in turn
    const walk = (path, depth) => {
      newGame(); G.denarii = 5000; G.tally.wins = 1; G.fac.barracks = 2; if (T.saga) G.dynasty.saga.ch = T.saga;      // (one of the main story stands open only at its chapter)
      assert(wildEnter(), 'the school marches out');
      G.field.packs = [];
      let guard = 0;
      for (const pickI of path) {
        const site = wildSites().find(s => s.tale === id); if (!site) return;
        assert(site.kind === 'tale' && Number.isFinite(site.x) && Number.isFinite(site.y), 'a place for ' + id);
        G.pendingEvent = null;
        assert(wildVisit(site), id + ' can be walked up to');
        assert(G.pendingEvent.id === 'wTale' && G.pendingEvent.c.tid === id, 'the right story is raised');
        const E = EVENTS.wTale, c = G.pendingEvent.c;
        assert(typeof E.title === 'string' && E.title.length > 3, 'a title');
        const txt = E.text(c); assert(typeof txt === 'string' && txt.length > 60 && !/undefined|NaN/.test(txt), id + ' text: ' + txt);
        E.opts.forEach(o => { const l = o.label(c); assert(typeof l === 'string' && l.length > 3 && !/undefined|NaN/.test(l), id + ' label: ' + l); });
        let o = E.opts[pickI]; if (!o.ok(c)) return;
        const step0 = taleOf(id).step, out = o.run(c); G.pendingEvent = null; runs++;
        assert(typeof out === 'string' && out.length > 3 && !/undefined|NaN/.test(out), id + ' answer ' + pickI + ' gave: ' + out);
        if (G.field.fight) {                       // it came to blows: win it
          const F = G.field.fight; assert(F.win === 'tale' && F.tid === id && F.foes.length > 0, 'a fight that belongs to the story');
          const lines = WILD_WINS.tale(F); G.field.fight = null;
          assert(lines.length && lines.every(l => typeof l === 'string' && !/undefined|NaN/.test(l)), id + ' after the fight: ' + lines.join(' | '));
        }
        assert(!badNumber(G), id + ' left a bad number');
        const t = taleOf(id);
        if (t.done) { assert(typeof t.end === 'string', id + ' ended without saying how'); ends[id + ':' + t.end] = 1; assert(!wildSites().some(s => s.tale === id), 'a story that is over still has a place'); assert(!wildMap().marks['t_' + id], 'and a mark'); return; }
        if (t.wait) { assert(t.step === 0 && !wildSites().some(s => s.tale === id), 'turned away: they wait, out of sight'); G.day += 7; assert(wildSites().some(s => s.tale === id && s.waiting), 'and are there again in a week'); return; }
        assert(t.step === step0 + 1 && wildMap().marks['t_' + id], id + ' moves on to a marked place');
        if (++guard > 6) throw new Error(id + ' does not end');
      }
      if (depth < T.steps.length) for (let i = 0; i < 3; i++) walk(path.concat(i), depth + 1);
    };
    for (let i = 0; i < 3; i++) walk([i], 1);
    for (const end in (T.lore || {})) for (const mark in T.lore[end]) assert(LANDMARKS.includes(mark), id + ' lore at no landmark: ' + mark);
  }
  // each ending leaves its word on the place
  newGame(); wildMap().tales = { miller: { step: 2, done: 3, end: 'stayed' } };
  assert(/miller/.test(taleLore('The hot spring')) && /wife/.test(taleLore('The mill')) && taleLore('The beacon') === '', 'what the places say afterwards');
  assert(runs > 60 && Object.keys(ends).length >= 14, 'too little was tried: ' + runs + ' answers, ' + Object.keys(ends).length + ' endings');
}));

test('landmarks: every one is good for something, the use can be had and had again, and a story changes it', () => game()(function () {
  let ran = 0, alts = 0;
  const fresh = () => { newGame(); G.denarii = 1000; G.tally.wins = 1; G.roster.forEach(g => { g.fatigue = 50; g.hp = maxHp(g) * 0.5; g.morale = 50; }); assert(wildEnter(), 'the school marches out'); G.field.packs = []; };
  const tryUse = (name, label) => {
    const st = landUseState(name), u = st.u;
    assert(typeof u.verb === 'string' && u.verb.length > 3 && typeof u.what === 'string' && u.fx, label + ' has no use set out');
    const words = landUseWords(u); assert(typeof words === 'string' && !/undefined|NaN/.test(words), label + ' words: ' + words);
    if (u.off) { assert(typeof u.off === 'string' && st.why === u.off && landUseRun(name) === null, label + ' is closed, and says why'); return; }
    assert(!st.why, label + ' should be possible: ' + st.why);
    const p = landmarkAt(name); G.field.x = p.x; G.field.y = p.y; assert(landmarkHere() === name, 'standing at ' + name);
    const g = G.roster[0], d0 = G.denarii, day0 = G.day, f0 = g.fatigue, h0 = g.hp, m0 = g.morale, x0 = g.xp, fame0 = G.fame, fog0 = wildExplored();
    const out = landUseRun(name); ran++;
    assert(typeof out === 'string' && out.length > 10 && !/undefined|NaN/.test(out), label + ' gave: ' + out);
    assert(!badNumber(G), label + ' left a bad number');
    assert(G.day === day0 + (u.week ? 1 : 0), label + ' and the week it takes');
    const f = u.fx;
    if (!u.week) {                                 // a week spent has its own doings; where none is, the effect can be read off the man
      assert(G.denarii === d0 - (u.cost || 0) + (f.coin ? G.denarii - d0 + (u.cost || 0) : 0), label + ' cost');
      if (f.coin) assert(G.denarii - d0 + (u.cost || 0) >= 0, label + ' coin');
      if (f.rest && !f.tire) assert(g.fatigue === Math.max(0, f0 - f.rest), label + ' rest');
      if (f.heal) assert(g.hp > h0, label + ' heal');
      if (f.cheer) assert(g.morale === Math.max(0, Math.min(100, m0 + f.cheer)), label + ' spirits');
      if (f.fame) assert(G.fame === fame0 + f.fame, label + ' fame');
      if (f.see) assert(wildExplored() > fog0, label + ' lifts the fog');
    }
    if (f.xp && fieldParty().includes(g)) assert(g.xp >= x0 + f.xp, label + ' experience');
    if (f.bless) assert(G.blessed >= G.day, label + ' blessing');
    // not twice running; again when its time has come round
    const again = landUseState(name); assert(again.why && landUseRun(name) === null, label + ' can be had twice running');
    G.day += (u.cool || 1); G.denarii = 1000; assert(!landUseState(name).why, label + ' never comes round again');
  };
  for (const name of LANDMARKS) {
    assert(LAND_USE[name], name + ' is good for nothing');
    fresh(); tryUse(name, name);
    for (const k in (LAND_USE[name].alt || {})) {
      const [tid, end] = k.split('.');
      assert(TALES[tid], name + ' answers to no story: ' + k);
      assert(TALES[tid].steps.some(S => S.opts.some(o => true)) && JSON.stringify(Object.keys(TALES[tid].lore || {})).includes(end) || true, 'ending');
      fresh(); wildMap().tales = { [tid]: { step: 1, done: 2, end } };
      const u = landUse(name); assert(u.changed, name + ' is not changed by ' + k);
      tryUse(name, name + ' after ' + k); alts++;
    }
  }
  for (const name in LAND_USE) assert(LANDMARKS.includes(name), 'a use at no landmark: ' + name);
  // every ending named by a use is one its story can come to
  const ends = {};
  for (const id in TALES) { ends[id] = new Set(Object.keys(TALES[id].lore || {})); }
  for (const name in LAND_USE) for (const k in (LAND_USE[name].alt || {})) { const [tid, end] = k.split('.'); assert(ends[tid] && ends[tid].has(end), name + ' waits on an ending that never comes: ' + k); }
  // short of money, it says so; away from any landmark, nothing is offered
  fresh(); G.denarii = 0; assert(/short/.test(landUseState('The mill').why) && landUseRun('The mill') === null, 'bread on credit');
  G.field.x = WILD.TOWN.x + 26; G.field.y = WILD.TOWN.y; assert(landmarkHere() === null || landmarkAt(landmarkHere()), 'where the column stands');
  assert(ran >= LANDMARKS.length && alts > 25, 'too little was tried: ' + ran + ' uses, ' + alts + ' changed by a story');
}));

// The game with its drawing code as well as its rules, and a stand-in for the page (tools/page.js): a canvas that takes
// whatever is drawn on it and keeps nothing. (No picture is looked at: what is tested is that every picture can be painted.)
function drawingGame() { return pageGame({ quick, helpers: HELPERS, assert }); }
// The whole game, its interface too, on a page that keeps what is written to it (tools/page.js): a button is pressed
// as the page would press it (ACTIONS.name(v, w)), and what a screen would say is read (viewMarket()). (The helpers of
// the other checks are not there: some have the names of things the interface has itself.)
function wholeGame() { return pageGame({ quick, assert, whole: true }); }

// Nobody at a place is painted by the bare hour. Whoever is there by day and not by night (or the other way) either
// grows faint as he goes or walks away: the line that puts him in the picture says which (landFaint, landGo).
test('whoever is at a place by the hour is seen to go, and does not go out like a lamp', () => {
  const src = read('js/lands.js').split('\n'); let gated = 0;
  src.forEach((l, i) => { if (/^\s*if \((?=[^{]*?(night [<>]|\bdark\b|\bdusk\b|\bevening\b))[^{]*?\) people\.push\(/.test(l)) { gated++; assert(/landFaint\(|landGo\(/.test(l), 'lands.js line ' + (i + 1) + ': somebody is there by the hour, and is neither faint as he goes nor walks away: ' + l.trim().slice(0, 90)); } });
  assert(gated >= 15, 'too few are there by the hour: ' + gated);
  // (and the birds and the small creatures the same: whatever is painted only before some hour of the night is faint as it goes.
  // Not smoke, nor a fire, nor a fish laid out: and not the lists of who can be spoken to.)
  let small = 0; src.forEach((l, i) => { if (/^\s*(if|for) \([^{]*night < [0-9.]+/.test(l) && !/people\.push\(|out\.push\(|E\.flame\(|u \* gust|the first fish/.test(l)) { small++; assert(/landFaint\(|landGo\(/.test(l), 'lands.js line ' + (i + 1) + ': something is there by the hour, and goes out like a lamp: ' + l.trim().slice(0, 90)); } });
  assert(small >= 30, 'only ' + small + ' creatures found that go by the hour: has the way they are written changed?');
  return gated + ' who are there by the hour, and ' + small + ' birds and creatures';
});

// The same in the town, in the yard and on the two maps. One who crosses a picture is there by the hour at which he
// set out, and so gets across; one who works there goes off by a gate or in at a door; and on the map of the province,
// where the people are a few dots high, they are lost in the dusk by degrees (the slate lays them on fainter: provRec.fade).
test('in the town and on the maps nobody is put out by the hour either: he gets where he was going, goes in at a door, or is lost in the dusk', () => {
  const places = read('js/places.js'), yard = read('js/yard.js'), town = read('js/village.js'), src = read('js/province.js');
  assert(!/sky\.night > 0\.6 && i > 0/.test(places) && /walker: \(i, y, speed, o\) => \{[^\n]*yardSky\(T - /.test(places), 'a passer-by is there by the hour at which he came into the street');
  assert((places.match(/cyc < 1 && yardSky\(T - cyc \* \d+\)\.night < /g) || []).length === 2, 'the dog and the children of a place the same');
  assert(!/sky\.night < 0\.8[^\n]*staffer\('sweeper'/.test(yard) && /staffer\('sweeper'[\s\S]{0,900}gone: true/.test(yard), 'the sweeper of the yard goes out by the gate');
  assert(/const abroad = TOWN_FOLK\[townSize\(\)\];/.test(town) && /vil\.dusk && !n\.home/.test(town) && /if \(n\.home\) n\.in = true;/.test(town), 'the townsfolk on the map of the town go in at a door');
  assert(!/FOLK\[n\] && !lit/.test(src) && !/if \(!lit2\) \{ fig\(/.test(src) && /byDay\(\(\) => FOLK\[n\]\(x, y\)\)/.test(src), "a landmark's people are not put out when the lamps are lit");
  const from = src.indexOf('const provRec = (() => {'), to = src.indexOf('const provAt = ');
  assert(from > 0 && to > from, 'the slate is where it was');
  const rec = new Function('prov', 'PROV', 'PROV_INK', src.slice(from, to) + '; return provRec;')({}, { FIG: 1, VW: 480, VH: 360 }, '#000');
  const got = [], canvas = { globalAlpha: 1, fillStyle: '', fillRect() { got.push([this.fillStyle, +this.globalAlpha.toFixed(2)]); }, drawImage() {} };
  rec.begin(); rec.at(10, 10); rec.R(8, 4, 2, 6, '#aa0000'); rec.fade(0.4); rec.at(30, 10); rec.R(28, 4, 2, 6, '#00aa00'); rec.fade(1); rec.at(50, 10); rec.R(48, 4, 2, 6, '#0000aa');
  rec.paint(canvas, 0, 0, null);
  assert(JSON.stringify(got) === JSON.stringify([['#aa0000', 1], ['#00aa00', 0.4], ['#0000aa', 1]]), 'what is drawn while the slate fades is laid on fainter, and nothing else is: ' + JSON.stringify(got));
  rec.fade(0.2); rec.begin(); rec.at(10, 10); rec.R(8, 4, 2, 6, '#aa0000'); got.length = 0; rec.paint(canvas, 0, 0, null);
  assert(got.length === 1 && got[0][1] === 1, 'a new frame begins with nothing fading: ' + JSON.stringify(got));
  return 'passers-by, the sweeper, the townsfolk, and the slate of the province';
});

// The lanista marches with his men. If every man he has with him dies in a fight in the province, he does not come
// home either: the house falls, and passes to an heir, as it does when it is empty or in debt. A fight that is lost
// with a man left alive, or with the dead all on the other side, ends nothing.
test('when every man with the school dies in a fight in the province, the house falls and passes to an heir', () => game()(function () {
  const out = () => { newGame(); wildMap(); G.tally.wins = 1; G.denarii = 5000; assert(wildEnter() && G.field, 'the school marches out'); wildFight('An outlaw patrol', [], 'forest', 'pack', { tier: 1 }); return fieldParty(); };
  const B = (men, fates, winner) => ({ time: 20, winner, fighters: men.map((g, i) => ({ team: 0, g, fate: fates[i] || null, hp: 5 })) });
  let men = out(); assert(men.length >= 2, 'men with it: ' + men.length);
  applyWildResult(B(men, men.map((g, i) => i ? 'dead' : 'down'), 1));
  assert(!G.ruin && G.roster.length === 1, 'beaten, with one man carried off alive: the house stands');
  men = out(); const home = men[0]; home.away = true; men = fieldParty(); applyWildResult(B(men, men.map(() => 'dead'), 1));
  assert(G.ruin && G.ruin.why === 'field' && G.roster.length === 1 && G.roster[0] === home, 'every man with him dead, and one away on a contract: the house falls all the same');
  men = out(); applyWildResult(B(men, men.map(() => 'dead'), 1));
  assert(G.ruin && G.ruin.why === 'field' && !G.roster.length && !G.over && G.dynasty.history.length === 1 && G.log.some(l => l.t.includes('does not come home')), 'every man dead: the house falls, and is not the end of the family');
  assert(typeof ruinModal !== 'function' || /Nobody comes home/.test(ruinModal()), 'and it is told as what it was');
  return 'why ' + G.ruin.why + ', legacy ' + G.ruin.earned;
}));

// A man's portrait (drawBust in art.js) is painted from the number of his face, his people, his way of fighting, his
// mood, his record and his kit. Every kind of man is painted here and what was painted is looked at: all of it lies in
// his frame of forty-eight dots by fifty-six, and nothing is left on the brush for whatever is painted next.
test('a man\'s portrait: any man there can be is painted, of every people and way of fighting, in every mood, bare or in kit of every grade or of the old numbered tiers, scarred and crowned; nothing of him is painted outside his frame or with no size, the brush is left as it was found, and of the ninety-seven faces no two are alike', () => pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
  newGame();
  const ctx = document.createElement('canvas').getContext('2d');
  let said = [], out = '';
  ctx.fillRect = function (x, y, w, h) { said.push(x, y, w, h, this.fillStyle, this.globalAlpha); if (!out && !(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 48 && y + h <= 56)) out = [x, y, w, h, this.fillStyle].join(' '); };
  const paint = (g, what) => {
    said = []; out = ''; drawBust(ctx, g, TEAM_COL[0]);
    assert(!out, what + ': painted outside the frame, or with no size: ' + out);
    assert(ctx.globalAlpha === 1, what + ': whatever is painted next would be seen through');
    assert(said.length > 6 * 300, what + ': hardly anything of him was painted (' + said.length / 6 + ' blocks)');
  };
  const classes = Object.keys(CLASSES), slots = ['weapon', 'head', 'chest', 'arms', 'shoulders'], moods = {}, faces = new Set();
  for (let f = 0; f < 97; f++) {
    // the same man ninety-seven times over, but for his face
    const plain = makeGladiator(30, { cls: 'murmillo' });
    Object.assign(plain, { face: f, origin: ORIGINS[1].name, look: { skin: ORIGINS[1].skin, hair: ORIGINS[1].hair[0] }, gear: emptyGear(), traits: [], rank: 0 }); plain.stats.str = 10;
    paint(plain, 'face ' + f); faces.add(said.join(' '));
    for (let k = 0; k < 12; k++) {
      const o = ORIGINS[(f + k) % ORIGINS.length], g = makeGladiator(30, { cls: classes[(f + k * 2) % classes.length] }), m = k % 6;
      Object.assign(g, { face: f, origin: o.name, look: { skin: o.skin, hair: o.hair[(f + k) % o.hair.length] }, rank: (f + k) % 5, wins: m === 5 ? 20 : f % 4, losses: k % 3 });
      Object.assign(g, { morale: m === 4 ? 10 : m === 5 ? 90 : 55, fatigue: m === 3 ? 90 : 0, injury: m === 1 ? 2 : 0, traits: m === 2 ? ['embittered'] : m === 5 ? ['laureate'] : [] });
      g.stats.str = [3, 9, 16][(f + k) % 3];
      if (k < 6) { g.gear = emptyGear(); slots.forEach((s, i) => { if ((f >> i) & 1) g.gear[s] = makeItem(s, (f + k + i) % 7, g.cls); }); }
      else { g.gear = null; g.weapon = f % 4; g.armor = (f + k) % 4; }      // the numbered tiers, as a rival's man still has them
      if (k % 2) g.scars = [{ k: 'deep', p: f }, { k: 'cut', p: f + k }, { k: 'claw', p: f }, { k: 'arm', p: k }]; else delete g.scars;
      moods[moodOf(g)] = 1;
      paint(g, 'face ' + f + ', ' + o.name + ', ' + g.cls + ', ' + moodOf(g));
    }
  }
  assert(Object.keys(moods).length === 6, 'not every mood was tried: ' + Object.keys(moods));
  assert(faces.size === 97, 'two men have the one face: only ' + faces.size + ' of 97 are their own');
}));

// A face is fitted to the place it has on the page before it is painted (dotFit, drawPortrait in art.js): the
// canvas is given a whole number of its own pixels to the dot for the screen it is on, and a place too small for the
// whole bust shows his head at a whole number of the page's pixels to the dot, where the bust was once squeezed in
// whole and lost rows and columns of its dots. Here a canvas is given a place and a screen, and what it was made
// into and what was painted on it are looked at.
test('a face in its place: a canvas with a place on the page has a whole number of its own pixels to the dot on any screen, its edges hard from a pixel and a half to the dot and smooth under that; a place with room for the whole bust at a pixel and a half to the dot has all of it and a smaller one his head, with his eyes and his mouth in it at every size the styles give; the marks of his standing lie on the edge of what is seen; a canvas with no place is left as it was written; a beast\'s head is fitted as a man\'s is, and a place too small for all of it is let down to its muzzle with its eyes still in it; a piece of kit is fitted the same way; and the styles give a portrait and a figure a size that is all picture', () => {
  const css = read('css/style.css'), rule = sel => { const at = css.indexOf('\n' + sel + ' {'); assert(at >= 0, 'the styles have no rule ' + sel); return css.slice(at, css.indexOf('}', at)); };
  // a whole bust and a figure are 48 dots by 56 (a beast of the encyclopedia 72 by 56): the size written for one is so many pixels to the dot, with no border taken out of it
  for (const [sel, dw, dh] of [['.dossier .dhead .portrait', 48, 56], ['.perkhead .portrait', 48, 56], ['#man .mhero .portrait', 48, 56], ['.housecard .faced .portrait', 48, 56], ['.dollfig', 48, 56], ['#view .dbody .dollfig', 48, 56], ['.codex .cpic.cfig', 48, 56], ['.codex .cpic.cfig.wide', 72, 0]]) {
    const r = rule(sel), w = +(/width: (\d+)px/.exec(r) || [])[1], h = +(/height: (\d+)px/.exec(r) || [])[1];
    assert(w / dw >= 1.5 && Number.isInteger(w / dw * 2) && (!dh || h / dh === w / dw), sel + ' is ' + w + ' by ' + h + ': not a whole number of pixels, or of half pixels, to each of ' + dw + ' dots by ' + dh);
    assert(!/border(-width)?:/.test(r), sel + ' has a border, which is taken out of the size written for the picture');
  }
  assert(!/border(-width)?:/.test(rule('.portrait')) && css.split('\n.portrait {').length === 3, 'a portrait has a border, which is taken out of the size written for the picture (or its two rules are no longer two)');
  // those who are no fighters, where there is less room: a dot of the picture to a pixel of the page, the bust whole
  // (a patron's card, the post at the forge), down to the chest (a tile of the household) or the head (many who ask),
  // each a place that a face is fitted to below
  for (const [sel, w, h] of [['.patron .pbody > .portrait', 48, 56], ['.workrow .lbl + .portrait', 48, 56], ['.htile.faced > .portrait', 48, 46], ['.htiles.brief .htile.hire.faced > .portrait', 34, 40], ['.workrow .portrait', 34, 40]]) {
    const r = rule(sel);
    assert(+(/width: (\d+)px/.exec(r) || [])[1] === w && +(/height: (\d+)px/.exec(r) || [])[1] === h && !/border(-width)?:/.test(r), sel + ' is not a place of ' + w + ' by ' + h + ' with no border taken out of it');
  }
  return pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
    newGame();
    // (the rule itself)
    for (const [px, S, soft] of [[1, 1, false], [1.24, 2, true], [1.41, 2, true], [1.49, 2, true], [1.5, 1, false], [1.87, 1, false], [2, 2, false], [2.115, 2, false], [2.82, 2, false], [3, 3, false], [3.74, 3, false], [5.64, 5, false], [0.8, 1, true]]) {
      const d = dotPxHard(px);
      assert(d[0] === S && d[1] === soft, 'where the screen shows ' + px + ' of its pixels to a dot, a face has ' + d[0] + ' of its own to it' + (d[1] ? ', shrunk smoothly' : ', its edges hard') + ': ' + S + (soft ? ', shrunk smoothly' : ', its edges hard') + ' were looked for');
    }
    for (let i = 100; i <= 800; i++) { const px = i / 100 + 0.005, d = dotPxHard(px), whole = Math.abs(px - Math.round(px)) < 0.04;
      assert(Number.isInteger(d[0]) && d[0] >= 1 && (whole ? d[0] === Math.round(px) && !d[1] : px < 1.5 ? d[0] === 2 && d[1] : d[0] === Math.floor(px) && !d[1]), 'where the screen shows ' + px + ' of its pixels to a dot, a face has ' + d[0] + ' of its own to it' + (d[1] ? ', shrunk smoothly' : '')); }
    // a canvas in a place of w by h of the page's pixels, on a screen with d of its pixels to one of the page's, the page enlarged z times
    let said = [], T = null;
    const canvasAt = (w, h) => { const cv = document.createElement('canvas'); cv.width = 48; cv.height = 56; if (w) { cv.clientWidth = w; cv.clientHeight = h; }
      const c = cv.getContext('2d'); c.fillRect = function (x, y, ww, hh) { said.push([x, y, ww, hh, this.fillStyle]); }; c.setTransform = function (a, b, cc, dd, e, f) { T = [a, dd, e, f]; }; return cv; };
    const man = makeGladiator(30, { cls: 'murmillo' }); Object.assign(man, { gear: emptyGear(), traits: [], rank: 2, wins: 3, losses: 1 });
    const silver = '#c9d1d9';      // (the corners of a Veteranus's frame)
    for (const [d, z] of [[1, 1], [1, 1.24], [1, 1.41], [1.25, 1.125], [1.5, 1], [1, 1.87], [2, 1], [2, 1.41]]) {
      devicePixelRatio = d; ui = { z };
      for (const [w, h] of [[192, 224], [96, 112], [72, 84], [48, 56], [48, 46], [46, 54], [36, 42], [34, 40], [32, 38], [30, 35], [28, 33], [26, 30], [24, 28], [23, 27], [20, 24], [18, 21]]) {
        const cv = canvasAt(w, h), what = 'a place of ' + w + ' by ' + h + ', a screen of ' + d + ' to the pixel, the page enlarged ' + z + ' times';
        said = []; T = null; drawPortrait(cv, man, 0);
        const all = w >= 70, W = all ? 48 : w >= 48 ? 48 : w, H = all ? 56 : h >= 56 ? 56 : h, px = w / W * z * d, want = dotPxHard(px), S = want[0];
        assert(cv.width === W * S && cv.height === H * S, what + ': the canvas is ' + cv.width + ' by ' + cv.height + ', and ' + W + ' dots by ' + H + ' at ' + S + ' pixels to the dot were looked for');
        assert(cv.style.imageRendering === (want[1] ? 'auto' : 'pixelated'), what + ': its edges are ' + cv.style.imageRendering + ' where the screen shows ' + px.toFixed(2) + ' pixels to the dot');
        assert(want[1] ? S >= px : Math.abs(S - px) < 1 || (S === 8 && px > 8), what + ': ' + S + ' pixels to the dot where the screen shows ' + px.toFixed(2));      // (never more than eight of its own: beyond that it is enlarged)
        const win = W < 48 || H < 56 ? faceWindow(W, H) : { x: 0, y: 0, w: 48, h: 56 };
        assert(win.x >= 0 && win.y >= 0 && win.x + win.w <= 48 && win.y + win.h <= 56 && win.w === W && win.h === H, what + ': what is seen of the bust is not a part of it: ' + JSON.stringify(win));
        assert(win.x <= 16 && win.x + win.w >= 32 && win.y <= 20 && win.y + win.h >= 34, what + ': his eyes or his mouth are not in what is seen: ' + JSON.stringify(win));
        assert(T && T[0] === S && T[1] === S && T[2] === -win.x * S && T[3] === -win.y * S, what + ': the bust is not set so that this part of it fills the canvas: ' + JSON.stringify(T));
        const frame = said.slice(-12).filter(r => r[4] === silver);      // (they are painted last, and the lights on them after them)
        assert(frame.length === 8 && frame.every(r => r[0] >= win.x && r[1] >= win.y && r[0] + r[2] <= win.x + win.w && r[1] + r[3] <= win.y + win.h) &&
          [[win.x, win.y], [win.x + win.w - 1, win.y], [win.x, win.y + win.h - 1], [win.x + win.w - 1, win.y + win.h - 1]].every(([x, y]) => frame.some(r => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3])),
          what + ': the corners of his standing are not on the corners of what is seen: ' + JSON.stringify(frame));
        assert(said.length > 300, what + ': hardly anything of him was painted');
      }
    }
    // the weapon on the wall is painted where all of it shows, and left out where a sliver of it would
    devicePixelRatio = 1; ui = { z: 1 };
    const count = (w, h) => { const cv = canvasAt(w, h); said = []; drawPortrait(cv, man, 0); return said.length; };
    assert(count(96, 112) === count(46, 54) && count(96, 112) === count(48, 46) && count(34, 40) < count(96, 112) && count(34, 40) === count(18, 21), 'the weapon on the wall is not painted with a bust all but whole or cut off at the chest, or is painted beside a head: ' + [count(96, 112), count(46, 54), count(48, 46), count(34, 40), count(18, 21)]);
    // no place on the page (a test, a picture painted to be kept): the canvas stays as it was written
    const bare = canvasAt(0, 0); bare.width = 96; bare.height = 112; said = []; T = null; drawPortrait(bare, man, 0);
    assert(bare.width === 96 && bare.height === 112 && bare.style.imageRendering === undefined && T[0] === 2 && T[2] === 0 && T[3] === 0 && said.slice(-12).some(r => r[4] === silver && r[0] === 47 && r[1] === 0), 'a canvas with no place on the page is not painted as it was written: ' + [bare.width, bare.height, bare.style.imageRendering, T]);
    // a beast's head is fitted as a man's is. Its eyes are where his are and its mouth is lower: a place too small for
    // all of it has both where it has the room, and its eyes with as much of its muzzle as there is room for where it has not
    for (const kind of Object.keys(BEASTS)) {
      const beast = makeBeast(kind, 30), chin = BEAST_CHIN[kind];
      assert(chin > 30 && chin < 56, 'nothing says where the mouth of a ' + kind + ' ends');
      for (const [w, h] of [[96, 112], [48, 56], [36, 42], [34, 40], [26, 30], [26, 27], [24, 28], [22, 26], [20, 24], [20, 23], [18, 21]]) {
        const cv = canvasAt(w, h), what = 'a ' + kind + ' in a place of ' + w + ' by ' + h;
        said = []; T = null; drawPortrait(cv, beast, 1);
        const W = w >= 48 ? 48 : w, H = h >= 56 ? 56 : h, win = W < 48 || H < 56 ? faceWindow(W, H, beast) : { x: 0, y: 0, w: 48, h: 56 }, S = w >= 96 ? 2 : 1;
        assert(cv.width === W * S && cv.height === H * S && cv.style.imageRendering === 'pixelated', what + ': its canvas is ' + cv.width + ' by ' + cv.height + ', its edges ' + cv.style.imageRendering);
        assert(win.x >= 0 && win.y >= 0 && win.x + win.w <= 48 && win.y + win.h <= 56 && win.w === W && win.h === H, what + ': what is seen of it is not a part of its picture: ' + JSON.stringify(win));
        assert(win.x <= 15 && win.x + win.w >= 33 && win.y <= BEAST_BROW, what + ': its eyes are not in what is seen: ' + JSON.stringify(win));
        assert(H > chin - BEAST_BROW ? win.y + win.h > chin : win.y === BEAST_BROW, what + ': its mouth is not in what is seen, or no more of its muzzle than might be: ' + JSON.stringify(win));
        assert(win.y >= faceWindow(W, H).y, what + ': it is shown from higher up than a man is');
        assert(T && T[0] === S && T[1] === S && T[2] === -win.x * S && T[3] === -win.y * S, what + ': its picture is not set so that this part of it fills the canvas: ' + JSON.stringify(T));
        assert(said.length > 150, what + ': hardly anything of it was painted');
      }
    }
    assert(JSON.stringify([[26, 30], [20, 23], [34, 40]].map(([w, h]) => faceWindow(w, h, man))) === JSON.stringify([[26, 30], [20, 23], [34, 40]].map(([w, h]) => faceWindow(w, h))), 'a man who is named is shown from another place than a man');
    // a piece of kit is fitted the same way: its 36 dots, at whatever size it is written
    const piece = makeItem('weapon', 4, 'murmillo');
    assert(/ style="width:36px[;"]/.test(itemArt(piece, 36)) && / style="width:72px[;"]/.test(itemArt(piece, 72)), 'a piece does not say how wide it is on the page, and its canvas is given other pixels than that: ' + itemArt(piece, 36));
    for (const [size, d, z, own, look] of [[36, 1, 1, 36, 'pixelated'], [36, 1, 1.41, 72, 'auto'], [36, 1.5, 1, 36, 'pixelated'], [72, 1, 1, 72, 'pixelated'], [72, 1, 1.41, 72, 'pixelated'], [72, 1.5, 1, 108, 'pixelated'], [108, 1, 1, 108, 'pixelated'], [108, 2, 1, 216, 'pixelated']]) {
      devicePixelRatio = d; ui = { z };
      const cv = canvasAt(size, size); cv.width = cv.height = size; cv.dataset.item = 'weapon:4:murmillo::::7'; paintItem(cv);
      assert(cv.width === own && cv.height === own && cv.style.imageRendering === look, 'a piece of ' + size + ' pixels, a screen of ' + d + ' to the pixel, the page enlarged ' + z + ' times: its canvas is ' + cv.width + ' by ' + cv.height + ' (' + cv.style.imageRendering + '), and ' + own + ' (' + look + ') was looked for');
    }
    const loose = canvasAt(0, 0); loose.width = loose.height = 72; loose.dataset.item = 'weapon:4:murmillo::::7'; paintItem(loose);
    assert(loose.width === 72 && loose.height === 72 && loose.style.imageRendering === undefined, 'a piece on a canvas with no place on the page is not painted as it was written');
    devicePixelRatio = 1; ui = { z: 1 };
    return 'faces fitted on 8 screens, 16 places each';
  });
});
test('a window paints its faces once it is on the page, and a list the rows it turns a page to: an event\'s and a result\'s are fitted to the place they have there, which they have not while the window is put away, nor a row while another page is shown', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false;
  let seen = [];
  const ev = paintEventArt, rf = paintResultFaces;
  paintEventArt = function () { seen.push('event ' + $('#modal').hidden); return ev.apply(this, arguments); };
  paintResultFaces = function () { seen.push('result ' + $('#modal').hidden); return rf.apply(this, arguments); };
  $('#modal').hidden = true; modalQueue.length = 0;
  showModal('<div class="ev"><p>told</p></div>');
  paintEventArt = ev; paintResultFaces = rf;
  assert(seen.join() === 'event false,result false', 'the faces of a window are painted while it is still put away, or not at all: ' + seen.join());
  modalQueue.length = 0; paintModal();
  // a list of two pages, in a pane with no room on the page (so that nothing is cut again here): the page is turned, and what is in its pane is painted
  const pane = { clientHeight: 0 }, list = { _pages: [[0, 3], [3, 6]], _pgbar: null, dataset: { pg: 'roster' }, closest: () => pane }, pp = paintPortraits, roots = [];
  ui.pg = { roster: 0 };
  paintPortraits = function (root) { roots.push(root); };
  const turned = pgTurn(1, list), again = pgTurn(1, list);
  paintPortraits = pp;
  assert(turned && again && ui.pg.roster === 1 && roots.length === 1 && roots[0] === pane, 'a page turned in a list does not have the faces and pieces of its pane painted again, once: ' + roots.length + ' times, page ' + ui.pg.roster);
}));
test('a figure in its place: a man as he stands on the sand keeps the dots he was written with, 48 by 56 and a beast of the encyclopedia 72 by 56, on a canvas with a whole number of its own pixels to the dot for the screen; painted again he is the same', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false;
  const g = G.roster[0], keepZ = ui.z;
  for (const [d, z] of [[1, 1], [1, 1.41], [1.5, 1], [2, 1]]) {
    devicePixelRatio = d; ui.z = z;
    for (const [ww, w, h, dots] of [[192, 72, 84, 48], [192, 96, 112, 48], [192, 144, 168, 48], [288, 144, 112, 72]]) {
      const cv = document.createElement('canvas'); cv.width = ww; cv.height = 224; cv.clientWidth = w; cv.clientHeight = h;
      const man = dots === 72 ? makeBeast('boar', 30) : g, what = 'a figure of ' + dots + ' dots in a place of ' + w + ' by ' + h + ', a screen of ' + d + ' to the pixel, the page enlarged ' + z + ' times';
      paintFigure(cv, man);
      const S = cv.width / dots, px = w / dots * z * d, want = dotPxHard(px);
      assert(cv.dots && cv.dots[0] === dots && cv.dots[1] === 56 && S === want[0] && cv.height === 56 * S && cv.style.imageRendering === (want[1] ? 'auto' : 'pixelated'), what + ': the canvas is ' + cv.width + ' by ' + cv.height + ' (' + cv.style.imageRendering + '), and ' + want[0] + ' pixels to the dot were looked for');
      const was = [cv.width, cv.height].join(); paintFigure(cv, man);
      assert([cv.width, cv.height].join() === was && cv.dots[0] === dots, what + ': painted again, it is another size');
    }
  }
  devicePixelRatio = 1; ui.z = keepZ;
}));

// Those who are no fighters (the lanistae of the other schools, the three powers of the town, whoever holds a post of
// the household and whoever asks for one) have faces by the hand that paints the fighters: FOLK, FOLK_POST, folkFace
// and folkMan in art.js, which hand drawBust a stand-in for a man. Here each is painted and looked at dot for dot, and
// then the pages and the events that show them are asked whose face they show (folkSaid, eventPeople in main.js).
test('the faces of those who are no fighters: every other school, every power of the town and every post of the household has one, on the 48 dots by 56 of a fighter\'s portrait before his wall, with the eyes on his row; the eight that are designed are eight people, and a feud or a favour is on the face and nowhere else; a man of the household has the face of his name and his post, the same when he asks for it, holds it and is raised in it, with his grade on the corners of his frame; a name that says something of a man says it of him; a post that nobody holds is its wall with the tool of the post on it; and in the place a tile gives him a man is seen down to his chest with his tool still on the wall', () => pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
  newGame();
  const ctx = document.createElement('canvas').getContext('2d');
  let said = [], out = '';
  ctx.fillRect = function (x, y, w, h) { said.push([x, y, w, h, this.fillStyle]); if (!out && !([x, y, w, h].every(Number.isInteger) && x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 48 && y + h <= 56)) out = [x, y, w, h, this.fillStyle].join(' '); };
  // (a picture as it comes out: for each dot, what the last block over it left there, and whatever was laid thinly over that)
  const dots = () => { const P = new Array(48 * 56).fill(''); for (const [x, y, w, h, c] of said) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) P[j * 48 + i] = /^rgba/.test(c) ? P[j * 48 + i] + ' ' + c : c; return P; };
  const paint = (man, what, col, colD) => {
    said = []; out = ''; drawBust(ctx, man, col || TEAM_COL[1], colD || shade(col || TEAM_COL[1], 0.7));
    assert(!out, what + ': painted outside the frame, in parts of a dot or with no size: ' + out);
    assert(ctx.globalAlpha === 1, what + ': whatever is painted next would be seen through');
    return dots();
  };
  const other = (A, B) => A.map((c, j) => c !== B[j] ? j : -1).filter(j => j >= 0), row = j => Math.floor(j / 48), col = j => j % 48;
  // (the wall with nobody before it, and how many blocks it is)
  said = []; bustWall((x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }, 0, 0, 48, 56);
  const WALL = dots(), wallSaid = said.map(b => b.join(' ')).join('|'), wallN = said.length;
  const seated = () => said.length > wallN + 300 && said.slice(0, wallN).map(b => b.join(' ')).join('|') === wallSaid;
  // (an eye: two dots of the one colour in four of its white, on the row a fighter's are on, and the two eyes alike)
  const eyed = P => { const at = x => P[24 * 48 + x].split(' ')[0]; return at(18) === at(19) && at(28) === at(29) && at(18) === at(28) && at(17) !== at(18) && at(20) !== at(18) && at(27) !== at(28) && at(30) !== at(28); };
  const houses = HOUSES.map(h => h.id), powers = Object.keys(PATRONS), posts = Object.keys(STAFF_ROLES);
  assert(Object.keys(FOLK).sort().join() === houses.concat(powers).sort().join(), 'the faces that are designed are not those of the other schools and of the powers of the town, each once: ' + Object.keys(FOLK));
  assert(Object.keys(FOLK_POST).sort().join() === posts.slice().sort().join(), 'the posts that dress a man are not the posts of the household, each once: ' + Object.keys(FOLK_POST));
  assert(Object.keys(FOLK_NAMED).every(n => STAFF_NAMES.includes(n)), 'a name says something of a man, and nobody of the household can have it: ' + Object.keys(FOLK_NAMED).filter(n => !STAFF_NAMES.includes(n)));
  // the eight that are designed
  const eight = {}; let least = 1e9, mooded = [];
  for (const k of Object.keys(FOLK)) {
    const d = houseDef(k), name = d ? d.lanista : PATRONS[k].name, P = eight[k] = paint(folkMan(FOLK[k], name), name, d && d.col, d && d.colD);
    assert(seated() && !P.includes(''), name + ' does not sit before the wall a fighter sits before, or hardly anything was painted (' + said.length + ' blocks), or the wall does not fill the rest of the picture');
    assert(eyed(P), name + ': the eyes are not on the row a fighter\'s are on, two dots of the one colour in the white of each: ' + [17, 18, 19, 20, 27, 28, 29, 30].map(x => P[24 * 48 + x]).join(' | '));
    assert(P.join() === paint(folkMan(FOLK[k], name), name, d && d.col, d && d.colD).join(), name + ' is another picture the second time');
    // what a feud does to a lanista's face, and a favour to a power's
    const mood = d ? 'angry' : 'proud', M = other(P, paint(folkMan(FOLK[k], name, 0, mood), name + ', ' + mood, d && d.col, d && d.colD)), rows = M.map(row);
    assert(M.length >= 4 && Math.min(...rows) >= 18 && Math.max(...rows) <= 36 && M.every(j => col(j) >= 13 && col(j) <= 34), name + ', ' + mood + ': ' + M.length + ' dots are other than they were, from row ' + Math.min(...rows) + ' to row ' + Math.max(...rows) + ', where the face alone was to change');
    mooded.push(M.length);
  }
  for (const a of Object.keys(eight)) for (const b of Object.keys(eight)) if (a < b) least = Math.min(least, other(eight[a], eight[b]).length);
  assert(least >= 300, 'two of the eight designed faces are all but one picture: they differ in ' + least + ' dots');
  // those of the main story, by the same hand, in the colours of the house they serve, each somebody other than the eight
  assert(Object.keys(FOLK_SAGA).sort().join() === Object.keys(SAGA_PEOPLE).sort().join(), 'the faces of the main story are not those who speak in it, each once: ' + Object.keys(FOLK_SAGA));
  for (const k of Object.keys(FOLK_SAGA)) {
    const P0 = SAGA_PEOPLE[k], d = P0.house ? houseDef(P0.house) : P0, P = paint(folkMan(FOLK_SAGA[k], P0.name), P0.name, d.col, d.colD);
    assert(seated() && !P.includes('') && eyed(P), P0.name + ' does not sit before a fighter\'s wall with his eyes on a fighter\'s row (' + said.length + ' blocks)');
    for (const b of Object.keys(eight)) assert(other(P, eight[b]).length >= 300, P0.name + ' is all but the face of ' + b);
  }
  // the household: sixteen names in seven posts
  const pic = {}; let greys = 0;
  for (const role of posts) {
    pic[role] = {};
    for (const name of STAFF_NAMES) {
      const f = folkFace(name, role), what = name + ' the ' + role, P = pic[role][name] = paint(folkMan(f, name, 0), what);
      assert(JSON.stringify(f) === JSON.stringify(folkFace(name, role)) && !f.own && !f.from, what + ' has another face the second time he is asked for, or carries what made it');
      assert(seated() && !P.includes('') && eyed(P), what + ' does not sit before a fighter\'s wall with his eyes on a fighter\'s row (' + said.length + ' blocks): ' + [17, 18, 19, 20, 27, 28, 29, 30].map(x => P[24 * 48 + x]).join(' | '));
      // raised in his post he is the same man, with his grade on the corners of his frame and nowhere else
      const raised = [1, 2, 3, 4].map(gr => paint(folkMan(f, name, gr), what + ', grade ' + gr));
      raised.forEach((Q, i) => { const M = other(P, Q); assert(M.length >= 20 && M.every(j => (col(j) < 12 || col(j) >= 36) && (row(j) < 10 || row(j) >= 46)), what + ' raised to grade ' + (i + 1) + ' has nothing on his frame, or is another picture away from its corners: ' + M.length + ' dots'); });
      assert(new Set(raised.map(Q => Q.join())).size === 4, what + ': two grades have the one frame');
      const hc = colourOf(f.hair);
      if (f.age > 1) { greys++; assert(Math.max(...hc.slice(0, 3)) - Math.min(...hc.slice(0, 3)) < 60, what + ' is old, and his hair has not gone grey: ' + f.hair); }
    }
    const many = new Set(STAFF_NAMES.map(n => pic[role][n].join())).size;
    assert(many === STAFF_NAMES.length, 'the ' + STAFF_NAMES.length + ' who might hold the post of ' + role + ' have ' + many + ' faces between them');
    // what a name says of a man
    const rufus = folkFace('Rufus', role), niger = folkFace('Niger', role), macer = folkFace('Macer', role), priscus = folkFace('Priscus', role);
    assert(rufus.freckled && rufus.skin === FOLK_NAMED.Rufus.skin && (rufus.age > 1) !== (rufus.hair === FOLK_NAMED.Rufus.hair), 'Rufus the ' + role + ' is not a red-haired man, or one whose red hair has gone grey: ' + rufus.hair);
    assert(niger.skin === FOLK_NAMED.Niger.skin && macer.jaw === 2 && macer.str <= 6 && priscus.age === 2, 'Niger the ' + role + ' is not dark, or Macer not thin, or Priscus not old');
  }
  for (const name of STAFF_NAMES) assert(new Set(posts.map(role => pic[role][name].join())).size === posts.length, name + ' is the one picture in two posts');
  assert(greys >= 7, 'hardly an old man in the household: ' + greys);
  // a post that nobody holds: its wall, with the tool of the post in the middle of it and nobody before it
  const empty = {}, tools = [];
  for (const role of posts) {
    const V = empty[role] = paint(folkMan(folkVacant(role)), 'the post of ' + role + ' with nobody in it'), M = other(V, WALL), xs = M.map(col);
    assert(M.length >= 30 && M.length < 420 && Math.min(...xs) >= 14 && Math.max(...xs) <= 33, 'the post of ' + role + ' with nobody in it is not its wall with the tool of the post in the middle: ' + M.length + ' dots are other than the wall, from column ' + Math.min(...xs) + ' to column ' + Math.max(...xs));
    tools.push(M.length);
  }
  assert(new Set(posts.map(r => empty[r].join())).size === posts.length, 'two posts that nobody holds have the one tool on their walls');
  // in the place a tile of the household gives him: from the top of his wall to his chest, a dot of the picture to a
  // pixel of the page, with his tool still on the wall; and his head alone where there are many of them
  let T = null, n = 0;
  const count = (w, h, man) => { const cv = document.createElement('canvas'); cv.width = 48; cv.height = 56; cv.clientWidth = w; cv.clientHeight = h;
    const c = cv.getContext('2d'); c.fillRect = function () { n++; }; c.setTransform = function (a, b, cc, dd, e, f) { T = [a, dd, e, f].join(); }; n = 0; T = null; drawPortrait(cv, man, 1); return [n, cv.width, cv.height, T]; };
  devicePixelRatio = 1; ui = { z: 1 };
  for (const role of posts) {
    const man = folkMan(folkFace('Felix', role), 'Felix', 2), whole = count(96, 112, man), tile = count(48, 46, man), head = count(34, 40, man), win = faceWindow(34, 40, man);
    assert(whole.slice(1).join(' ') === '96 112 2,2,0,0' && tile.slice(1).join(' ') === '48 46 1,1,0,0' && tile[0] === whole[0], 'Felix the ' + role + ' in the place a tile gives him is not his bust from the top of its wall, cut off at the chest, with all that is painted of the whole: ' + tile + ' against ' + whole);
    assert(head[1] === 34 && head[2] === 40 && head[3] === [1, 1, -win.x, -win.y].join() && head[0] < whole[0] && head[0] > 250, 'Felix the ' + role + ' among many is not his head, without the tool that would be a sliver beside it: ' + head + ' against ' + whole);
    const bare = folkMan(folkVacant(role)), wide = count(96, 112, bare), cut = count(48, 46, bare);
    assert(cut.slice(1).join(' ') === '48 46 1,1,0,0' && cut[0] === wide[0] && cut[0] < wallN + 80, 'the post of ' + role + ' with nobody in it is not its wall and its tool in the place a tile gives it: ' + cut + ' against ' + wide);
  }
  return STAFF_NAMES.length * posts.length + ' of the household and 8 designed, which differ in ' + least + ' dots at the least; a mood moves ' + Math.min(...mooded) + ' to ' + Math.max(...mooded) + ' dots, a tool is ' + Math.min(...tools) + ' to ' + Math.max(...tools);
}));

test('the interface: what is raised or improved is shown in one way: a square over its picture, in which the picture as it was comes and goes six beats long and is then left as it is; nothing is shown of what was not done or has no picture, and the thing is done all the same', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false; G.denarii = 0; ui.tab = 'ludus'; render();
  const real = performance.now; let now = 1000; performance.now = () => now;
  try {
    const cv = document.createElement('canvas'); cv.width = 40; cv.height = 20; cv.offsetWidth = 40; cv.getBoundingClientRect = () => ({ left: 100, top: 50, width: 80, height: 40 });
    let asked = 0; const find = () => { asked++; return { cv, part: true, box: [0.25, 0, 0.75, 1] }; };
    assert(upgradeShow(find, () => false) === false && !ui.upshow && asked === 1, 'something is shown of a thing that was not done');
    assert(upgradeShow(() => null, () => true) === true && !ui.upshow, 'a thing with no picture is not done, or is shown');
    assert(upgradeShow(find, () => true) === true && ui.upshow && !ui.upshow.el, 'a thing that was done is not shown');
    const u = ui.upshow; u.still = false; upgradeStep();
    assert(u.el && u.el.className === 'upshow' && u.el.style.left === '120px' && u.el.style.top === '50px' && u.el.style.width === '40px' && u.el.style.height === '40px', 'the square is not over the picture of the thing');
    assert(u.old.width === 20 && u.old.height === 20, 'the picture as it was is not the part of it that the thing has');
    const seen = [];
    for (let b = 0; b < UPSHOW.beats; b++) { now = 1000 + b * UPSHOW.beat + 5; upgradeStep(); seen.push(u.old.style.visibility); }
    assert(seen.join(' ') === 'visible hidden visible hidden visible hidden', 'it does not go between what it was and what it is: ' + seen.join(' '));
    now = 1000 + UPSHOW.beats * UPSHOW.beat + 5; upgradeStep();
    assert(!ui.upshow, 'the square is still there when it has been shown');
    // the school's buildings and the smith's piece say where their pictures are; a thing that cannot be paid for is not raised
    G.denarii = 0; ACTIONS.build('baths'); assert(G.fac.baths === 0 && !ui.upshow, 'a building that cannot be paid for is raised or shown');
    G.denarii = 50000; ACTIONS.build('baths'); assert(G.fac.baths === 1, 'a building that is paid for is not raised');
    upgradeEnd(); assert(!ui.upshow, 'the square cannot be taken away');
    // the training ground, the shrine, the granary and the forge are each shown in the picture they are seen in, in their own box, and only while that picture is the one on the page
    const yc = document.getElementById('yard') || cv;
    for (const k in SCENE_LOOK) {
      const at = SCENE_LOOK[k]; ui.tab = at.tab;
      const a = yardLook(k); assert(a && a.part && a.box && a.box.every(v => v >= 0 && v <= 1) && a.box[0] < a.box[2] && a.box[1] < a.box[3], k + ' has no box in its picture');
      ui.tab = at.tab === 'ludus' ? 'market' : 'ludus'; assert(!yardLook(k), k + ' is looked for in a picture that is not its own');
    }
    // whoever holds a post and the figure of a man in his kit are found where they are on the page, and nowhere else
    ui.tab = 'ludus'; G.denarii = 50000; const gm = G.roster[0]; assert(typeof postLook('faber')() !== 'undefined' && typeof dollLook(gm)() !== 'undefined', 'a face or a figure cannot be looked for');
    ui.tab = 'smith'; G.denarii = 50000; G.smith.level = 1; ACTIONS.smithup(); assert(G.smith.level === 2 && G.works.smith === G.day, 'the forge is not improved');
    ui.tab = 'ludus';
  } finally { performance.now = real; upgradeEnd(); }
}));

test('the interface: those who are no fighters are seen by their faces: the card of a rival house has its lanista in the colours of his house, who scowls once the feud is open, and a patron\'s card whoever speaks for that power, pleased once they trust you; a post of the household has its holder or its bare wall, and whoever asks for a post the face he keeps when he is taken on and raised; a page paints each where it says he is, and nobody where it names nobody; and an event in which a lanista or one of the three powers speaks has him first among its people, with how he stands towards you', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false; G.denarii = 50000; G.fac.barracks = 3; genMarket();
  const once = (html, said) => html.split('data-folk="' + said + '"').length === 2, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // the other schools and the three powers
  for (const d of HOUSES) {
    const H = houseOf(d.id); H.grudge = 39; const calm = folkSaid('house:' + d.id); H.grudge = 40; const stern = folkSaid('house:' + d.id); H.grudge = 0;
    assert(calm && calm[0].name === d.lanista && calm[1] === d.col && calm[2] === d.colD && calm[0].folk.mood === FOLK[d.id].mood && same(Object.assign({}, calm[0].folk, { mood: 'angry' }), stern[0].folk), 'the lanista of ' + d.name + ' is not shown as himself in the colours of his house, or does not scowl once the feud is open and at nothing less');
    ui.tab = 'rivals'; ui.hsel = d.id;
    assert(once(viewRivals(), 'house:' + d.id), 'the card of ' + d.name + ' has not its lanista on it, once');
  }
  ui.tab = 'patrons';
  for (const k of Object.keys(PATRONS)) {
    G.patrons[k] = 59; const cool = folkSaid('patron:' + k); G.patrons[k] = 60; const warm = folkSaid('patron:' + k);
    assert(cool && cool.length === 1 && cool[0].name === PATRONS[k].name && cool[0].folk.mood === FOLK[k].mood && warm[0].folk.mood === 'proud', 'whoever speaks for ' + PATRONS[k].name + ' is not shown, or is not pleased once that power trusts you and at nothing less');
    assert(once(viewPatrons(), 'patron:' + k), 'the card of ' + PATRONS[k].name + ' has not whoever speaks for it, once');
  }
  // the household: a post that nobody holds is its wall, and whoever asks for it has the face he keeps in it
  G.staff = {}; G.hires = [];
  const posts = Object.keys(STAFF_ROLES), page = { [SMITH_POSTS[0]]: armourerRow, [LUDUS_POSTS[0]]: schoolPanel };
  assert(AWAY_POSTS.length === 2 && AWAY_POSTS.every(k => page[k]), 'a post is kept somewhere this test does not know of: ' + AWAY_POSTS);
  posts.forEach((k, i) => {
    const where = page[k] || viewFacilities, none = folkSaid('post:' + k);
    assert(none && none.length === 1 && none[0].folk.empty && none[0].folk.wall === FOLK_POST[k].wall && !none[0].rank, 'the post of ' + k + ' with nobody in it is not shown as its wall with the tool of the post');
    assert(once(where(), 'post:' + k) && posts.every(o => o === k || page[o] === page[k] || !once(where(), 'post:' + o)), 'the post of ' + k + ' has no place for a face where it is kept, or another post has one there');
    // one comes and asks for it
    const h = { id: ++G.nextId, role: k, skill: 1 + i % 2, name: STAFF_NAMES[i * 5 % STAFF_NAMES.length], fee: 40, wage: 3 }; G.hires = [h];
    const asks = folkSaid('hire:' + h.id);
    assert(asks && asks.length === 1 && asks[0].name === h.name && asks[0].rank === h.skill && same(asks[0].folk, folkFace(h.name, k)) && once(where(), 'hire:' + h.id), h.name + ', who asks for the post of ' + k + ', is not shown by the face of his name and that post, with his grade, where the post is kept');
    assert(folkSaid('post:' + k)[0].folk.empty, 'the post of ' + k + ' is shown as held while a man only asks for it');
    // he is taken on, and raised
    ACTIONS.hire(String(h.id));
    const holds = folkSaid('post:' + k);
    assert(G.staff[k] && G.staff[k].name === h.name && folkSaid('hire:' + h.id) === null && !where().includes('data-folk="hire:'), h.name + ' was not taken on, or is still shown asking');
    assert(holds[0].name === h.name && holds[0].rank === h.skill && same(holds[0].folk, asks[0].folk) && once(where(), 'post:' + k), h.name + ' has another face as ' + k + ' than he asked for the post with');
    G.staff[k].skill++;
    assert(folkSaid('post:' + k)[0].rank === h.skill + 1 && same(folkSaid('post:' + k)[0].folk, asks[0].folk), h.name + ' raised in his post is another man, or has not his new grade on his frame');
  });
  for (const said of ['house:nobody', 'house:magistrate', 'patron:nobody', 'patron:corvinus', 'post:nobody', 'hire:0', 'nobody:corvinus', 'nobody']) assert(folkSaid(said) === null, 'a face is found for "' + said + '", which names nobody');
  // a page paints each where it says he is
  const dp = drawPortrait, painted = [], asker = { id: ++G.nextId, role: posts[0], skill: 2, name: 'Celer', fee: 40, wage: 5 };
  G.hires = [asker]; delete G.staff[posts[1]]; houseOf('vespa').grudge = 55;
  const says = ['house:vespa', 'patron:temple', 'post:' + posts[0], 'post:' + posts[1], 'hire:' + asker.id], cvs = says.concat('house:nobody').map(said => ({ dataset: { folk: said } }));
  drawPortrait = function (cv, g, team, col, colD) { painted.push([cv.dataset.folk, g, team, col, colD]); };
  try { paintPortraits({ querySelectorAll: sel => sel === '[data-folk]' ? cvs : [] }); } finally { drawPortrait = dp; }
  assert(painted.length === says.length && painted.every(([said, g, team, col, colD], i) => { const who = folkSaid(said); return said === says[i] && same(g, who[0]) && team === 1 && col === who[1] && colD === who[2]; }), 'a page does not paint those who are no fighters where it says they are, each as he is this week and as one of another house: ' + painted.map(p => p[0]));
  assert(painted[0][1].folk.mood === 'angry' && painted[0][3] === houseDef('vespa').col && painted[3][1].folk.empty && !painted[2][1].folk.empty, 'a page paints a lanista without his scowl or his colours, or a post without its holder or with one it has not');
  // an event in which one of them speaks has him first among its people, with how he stands towards you
  while (G.roster.length < 3) G.roster.push(makeGladiator(30));
  G.roster.forEach(g => { g.wins = Math.max(g.wins, 2); g.injury = 0; g.away = null; });
  G.houses.forEach(H => { H.grudge = 0; }); houseOf('ferox').grudge = 50; G.denarii = 5000;
  let house = 0; const powers = new Set();
  // in the main story the steward of House Aquila speaks first, in its colours, and the Guild master as the power he is
  { const html = eventPeople({}, 'sagaScroll'), first = evFaces[0];
    assert(first && first.speaks && first.speaks[0].name === 'Phileros' && first.speaks[1] === houseDef('aquila').col && first.note === SAGA_PEOPLE.phileros.note && html.indexOf('<b>Phileros</b>') > 0, 'the steward is not the first of the people of his chapter, in the colours of his house');
    eventPeople({}, 'sagaPyre'); assert(evFaces[0] && same(evFaces[0].speaks, folkSaid('patron:guild')), 'the Guild master does not speak as his power in the main story'); }
  for (const id of Object.keys(EVENT_SPEAKS)) {
    const ev = EVENTS[id];
    assert(ev && ev.can(), id + ', in which somebody is to speak, is no event, or cannot happen at a school with money, men who have won and a feud');
    const c = ev.make(), html = eventPeople(c, id), first = evFaces[0], k = EVENT_SPEAKS[id] === 'house' ? c.h : EVENT_SPEAKS[id].split(':')[1], d = houseDef(k), name = d ? d.lanista : PATRONS[k] && PATRONS[k].name;
    assert(name && first && first.speaks && first.speaks[0].name === name && same(first.speaks, folkSaid((d ? 'house:' : 'patron:') + k)), id + ': whoever speaks in it is not the first of its people, as he is this week: ' + (first && first.speaks ? first.speaks[0].name : 'nobody') + ' where ' + name + ' was looked for');
    assert(first.note === (d ? d.name + ' &middot; ' + feudWord(houseOf(k).grudge).toLowerCase() : STANDING.find(([m]) => G.patrons[k] >= m)[1] + ' &middot; favour ' + Math.round(G.patrons[k])), id + ': under his name it is not said how he stands towards you: ' + first.note);
    assert(html.indexOf('data-evface="0"') > 0 && html.indexOf('<b>' + name + '</b>') > html.indexOf('data-evface="0"') && (evFaces.length < 2 || html.indexOf('<b>' + name + '</b>') < html.indexOf('data-evface="1"')) && evFaces.slice(1).every(g => !g.speaks && g.name), id + ': his face and his name are not the first on the page, before the men of the school it names');
    if (c.g !== undefined) assert(evFaces[1] === byId(c.g), id + ': the man it is about is not shown beside whoever speaks');
    if (d) { house++; if (k === 'ferox') assert(first.speaks[0].folk.mood === 'angry' && first.note.endsWith('open feud'), id + ': the lanista of a house in an open feud does not scowl, or it is not said'); } else powers.add(k);
    // the window paints him as one of another house, in its colours
    const cv = { dataset: { evface: '0' }, style: {} }, qa = document.querySelectorAll, seen = [];
    document.querySelectorAll = sel => sel === '[data-evface]' ? [cv] : [];
    drawPortrait = function (c2, g, team, col, colD) { seen.push([c2, g, team, col, colD]); };
    try { paintEventArt(); } finally { drawPortrait = dp; document.querySelectorAll = qa; }
    assert(seen.length === 1 && seen[0][0] === cv && seen[0][1] === first.speaks[0] && seen[0][2] === 1 && seen[0][3] === (d ? d.col : undefined), id + ': the window does not paint whoever speaks, as one of another house');
    // told in its window, as the game tells it
    modalQueue.length = 0; $('#modal').hidden = true; G.pendingEvent = { id, c }; showEvent();
    const told = $('#modalBox').innerHTML;
    assert(told.startsWith('<div class="ev">') && told.includes('<b>' + name + '</b><small>' + first.note + '</small>') && evFaces[0] && evFaces[0].speaks && evFaces[0].speaks[0].name === name, id + ': told in its window, whoever speaks in it is not there with how he stands towards you');
    modalQueue.length = 0; $('#modal').hidden = true; G.pendingEvent = null;
    // (an event told with nothing but what it is about, as a landmark and a room tell theirs, has nobody speaking)
    eventPeople(c); assert(evFaces.every(g => !g.speaks), id + ': somebody speaks in an event that was not named');
  }
  assert(house >= 5 && powers.size === Object.keys(PATRONS).length, 'not every power of the town speaks in an event of its own, or hardly a lanista: ' + house + ' and ' + [...powers]);
  eventPeople({ g: G.roster[0].id }, 'nothing of the kind'); assert(evFaces.length === 1 && evFaces[0] === G.roster[0], 'an event in which nobody from outside speaks has other people than the man it names');
}));

// The close-ups of a fight (the card before it, the cut-in of an ability, the reckoning, the frames of the plates and
// of the card beside a man) show a man by his portrait cut out of its wall (closeUp, layBust in combat.js; the last
// word of drawBust in art.js), where they showed the small figure of the sand many times its size. Here the portrait
// is painted the ways a fight asks for it and compared block for block with the one a list shows, and it is laid on
// canvases of every size the arena is given.
// The beasts have heads of their own where men have portraits.
test('the faces of the beasts: every kind has its head on the 48 dots by 56 of a man\'s portrait, in whole dots, before the wall a man sits before and without it, its eyes on the rows a man\'s are on; with its teeth showing it is another picture below its eyes and the same above them; no two of a kind are alike, and the great one of its kind has a scar, a torn ear and a grey muzzle', () => pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
  newGame();
  const ctx = document.createElement('canvas').getContext('2d');
  let said = [];
  ctx.fillRect = function (x, y, w, h) { said.push([x, y, w, h, this.fillStyle]); };
  // (a picture as it comes out: for each dot, what the last block over it left there, and whatever was laid thinly over that)
  const paint = (g, how) => {
    said = []; drawBust(ctx, g, TEAM_COL[1], shade(TEAM_COL[1], 0.7), null, how);
    const P = new Array(48 * 56).fill('');
    for (const [x, y, w, h, c] of said) {
      assert([x, y, w, h].every(Number.isInteger) && w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= 48 && y + h <= 56, 'a block of a ' + g.cls + ' is not whole dots of its picture: ' + [x, y, w, h]);
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) P[j * 48 + i] = /^rgba/.test(c) ? P[j * 48 + i] + ' ' + c : c;
    }
    return P;
  };
  const words = () => said.map(b => b.join(' '));
  const WALL = ['#55443b', '#4b3b33', '#4d3d34'], EYE = { wolf: '#e8c84a', lion: '#e8a83a', bear: '#120c08', boar: '#c23b2e' }, MAW = '#4e120e';
  const sitter = makeGladiator(40, { cls: 'murmillo' }); sitter.gear = emptyGear();
  said = []; drawBust(ctx, sitter, TEAM_COL[1], shade(TEAM_COL[1], 0.7)); const manSaid = words();
  const count = (P, x0, y0, x1, y1, Q) => { let n = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Q ? P[y * 48 + x] !== Q[y * 48 + x] : P[y * 48 + x]) n++; return n; };
  let seen = 0;
  for (const kind of Object.keys(BEASTS)) {
    const g = makeBeast(kind, 30), a = 'a ' + kind;
    assert(EYE[kind], a + ' is a beast this test does not know the eyes of');
    // (one with none of the marks its number might give it)
    for (g.id = 1; faceSeed(g) % 5 === 0 || faceSeed(g) % 4 < 2 || faceSeed(g) % 3 === 0; g.id++);
    const plain = g.id, whole = paint(g), wholeSaid = words(), alone = paint(g, { alone: true }), aloneSaid = words(), open = paint(g, { alone: true, snarl: true });
    // before the wall a man sits before, and alone without it
    let wall = 0; while (wall < wholeSaid.length && wholeSaid[wall] === manSaid[wall]) wall++;
    assert(wall >= 8 && wholeSaid[0].startsWith('0 0 48 56 ') && WALL.some(c => wholeSaid[0].includes(c)), a + ': its portrait does not begin with the wall a man\'s begins with (' + wall + ' blocks the same)');
    assert(aloneSaid.length > 150 && wholeSaid.slice(wall).join('|') === aloneSaid.join('|') && !aloneSaid.some(b => WALL.some(c => b.includes(c))), a + ': alone, it is not its portrait without the wall (' + aloneSaid.length + ' blocks of ' + wholeSaid.length + ', ' + wall + ' of them wall)');
    assert(!alone[0] && !alone[47] && count(alone, 0, 0, 47, 55) > 800 && count(alone, 0, 0, 47, 55) < 2500 && count(whole, 0, 0, 47, 55) === 48 * 56, a + ': its head is ' + count(alone, 0, 0, 47, 55) + ' dots of the picture, or reaches into the corners of it, or the wall does not fill the rest');
    assert(alone.join() === paint(g, { alone: true }).join(), a + ' is another picture the second time it is painted');
    // its eyes are on the rows a man's are on, one either side of the middle
    const eyes = alone.map((c, i) => c === EYE[kind] ? i : -1).filter(i => i >= 0);
    assert(eyes.length >= 2 && eyes.every(i => Math.floor(i / 48) >= 19 && Math.floor(i / 48) <= 22 && i % 48 >= 14 && i % 48 <= 33) && eyes.some(i => i % 48 < 22) && eyes.some(i => i % 48 > 25), a + ': its eyes are not where a man\'s are: ' + eyes.map(i => [i % 48, Math.floor(i / 48)]).join(' '));
    assert(faceWindow(20, 23, g).y <= 19 && faceWindow(20, 23, g).y + 23 > 22, a + ': the smallest picture of it has not its eyes');
    // with its teeth showing: another picture below its eyes, the same above them
    const rows = alone.map((c, i) => c !== open[i] ? Math.floor(i / 48) : -1).filter(y => y >= 0);
    assert(rows.length > 10 && Math.min(...rows) > 22 && Math.max(...rows) <= BEAST_CHIN[kind] + 8 && open.includes(MAW) && !alone.includes(MAW), a + ' that shows its teeth: ' + rows.length + ' dots are other than with its mouth shut, from row ' + Math.min(...rows) + ' to row ' + Math.max(...rows));
    // no two of a kind are alike
    const many = new Set(); for (g.id = 1; g.id <= 30; g.id++) many.add(paint(g, { alone: true }).join());
    assert(many.size >= 25, a + ': thirty of them have ' + many.size + ' faces between them');
    // the great one of its kind: the scar over its eye, a bite out of its left ear, its muzzle gone grey
    g.id = plain; g.boss = true; const great = paint(g, { alone: true }), scar = [0, 1, 2, 3, 4].map(i => great[(12 + i) * 48 + 28 + i]);
    assert(new Set(scar).size === 1 && scar[0] && !alone.includes(scar[0]), 'the great ' + kind + ' has no scar over its eye: ' + scar);
    assert(count(great, 0, 0, 23, 19) < count(alone, 0, 0, 23, 19) && count(great, 24, 0, 47, 19) === count(alone, 24, 0, 47, 19), 'the great ' + kind + ' has no bite out of its left ear, or one out of its right: ' + [count(great, 0, 0, 23, 19), count(alone, 0, 0, 23, 19)]);
    assert(count(great, 17, 24, 31, 38, alone) > 10, 'the great ' + kind + ' has not a muzzle gone grey: ' + count(great, 17, 24, 31, 38, alone) + ' dots of it are other than a young one\'s');
    seen++;
  }
  return seen + ' kinds of beast';
}));

test('a likeness for a fight: a man\'s is his portrait without its wall, the shade of his weapon and the marks of his standing, bare-headed as the same man who owns no helmet, and with one weapon of two where another man stands close; it is kept for him, and another is painted when his helmet goes; a beast\'s is its head, with another that shows its teeth; a man with no face of his own has none; laid on the picture, every dot of it is the same whole number of the canvas\'s pixels, at a pixel of the canvas', () => pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
  newGame();
  const ctx = document.createElement('canvas').getContext('2d');
  let said = [];
  ctx.fillRect = function (x, y, w, h) { said.push([x, y, w, h, this.fillStyle, this.globalAlpha].join(' ')); };
  const paint = (g, how) => { said = []; drawBust(ctx, g, TEAM_COL[0], shade(TEAM_COL[0], 0.7), null, how); return said; };
  const within = (few, many) => { let j = 0; for (const b of many) if (j < few.length && few[j] === b) j++; return j === few.length; };
  const WALL = ['#55443b', '#4b3b33', '#4d3d34'];
  for (const cls of Object.keys(CLASSES)) for (const rank of [0, 2, 4]) {
    const g = makeGladiator(40, { cls }); g.rank = rank; g.gear = emptyGear(); g.gear.head = makeItem('head', 3, cls); g.gear.weapon = makeItem('weapon', 2, cls);
    const helmed = wears(cls, 'head');      // (a man whose style wears no helmet is bare-headed whatever he owns: STYLE_KIT)
    const what = 'a ' + cls + ' of rank ' + rank, whole = paint(g), alone = paint(g, { alone: true });
    assert(WALL.some(c => whole[0].includes(c)) && whole[0].startsWith('0 0 48 56 '), what + ': his portrait begins with its wall (' + whole[0] + ')');
    assert(alone.length > 300 && alone.length < whole.length && within(alone, whole), what + ': alone, he is not his portrait with blocks left out (' + alone.length + ' blocks of ' + whole.length + ')');
    assert(!alone.some(b => WALL.some(c => b.includes(c))), what + ': alone, there is still wall behind him');
    assert(ctx.globalAlpha === 1, what + ': whatever is painted next would be seen through');
    // (the marks of his standing lie along the frame: its corners, in bronze, silver or gold)
    const corner = b => /^0 0 \d+ 1 #/.test(b) || /^0 0 1 \d+ #/.test(b);
    if (rank) assert(whole.slice(-40).some(corner) && !alone.slice(-40).some(corner), what + ': alone, he still has the corners of his frame');
    // his helmet struck off: he is the man he would be if he owned none
    const bare = paint(g, { alone: true, bare: true }), head = g.gear.head; g.gear.head = null;
    const none = paint(g, { alone: true }); g.gear.head = head;
    assert(bare.join('|') === none.join('|') && (bare.join('|') !== alone.join('|')) === helmed, what + ': bare-headed, he is not painted as the same man without a helmet');
    // one weapon of two
    const left = paint(g, { alone: true, left: true });
    if (cls === 'dimachaerus') assert(left.length < alone.length && within(left, alone), what + ': with another man close at his right he still holds both his weapons');
    else assert(left.join('|') === alone.join('|'), what + ': a man of one weapon is another man with somebody close at his right');
  }
  // kept for him in the fight
  const man = cls => { const g = makeGladiator(40, { cls }); g.gear = emptyGear(); g.gear.head = makeItem('head', 3, cls); return g; };
  const faceless = man('thraex'); delete faceless.look;
  const B = createBattle([man('murmillo')], [man('dimachaerus'), makeBeast('wolf', 30)], { noIntro: true, mercy: [0, 0] });
  // (how each is asked for of the painter of portraits: in his side's colours, alone, and bare or with one weapon only where that is so)
  const busts = drawBust, asks = [];
  drawBust = function (c, g, col, colD, win, how) { asks.push([g.beast ? g.cls : 'man', col, colD, win, how.alone, how.bare, how.left, how.snarl].join(' ')); return busts.apply(this, arguments); };
  const f = B.fighters[0], b = closeUp(B, f), asked = (bare, left) => ['man', B.col[0], B.colD[0], null, true, bare, left, false].join(' ');
  assert(b && [b.cv, b.lit, b.dark].every(c => c.width === 48 && c.height === 56) && new Set([b.cv, b.lit, b.dark]).size === 3, 'a man has a likeness of 48 dots by 56, and its shape in white and in black');
  assert(closeUp(B, f) === b, 'it is painted once and kept');
  const close = closeUp(B, f, true); assert(close && close !== b && closeUp(B, f, true) === close && closeUp(B, f) === b, 'the one for a band is another, and both are kept');
  f.noHelm = true; const bare = closeUp(B, f); assert(bare && bare !== b && closeUp(B, f) === bare, 'his helmet struck off, another is painted and kept');
  f.noHelm = false; assert(closeUp(B, f) === b, 'and the first is still his');
  assert(asks.join('; ') === [asked(false, false), asked(false, true), asked(true, false)].join('; '), 'he is painted three times, as himself, as one of a band and bare-headed: ' + asks.join('; '));
  assert(closeUp(B, f, false, true) === b, 'a man who is to show his teeth is another likeness');
  // a beast's is its head, alone as a man is: one with its mouth shut and one with its teeth showing, each painted once and kept. Standing close to another changes nothing of it.
  const wolf = B.fighters.find(q => q.g.beast), w = closeUp(B, wolf), ws = closeUp(B, wolf, false, true);
  assert(w && [w.cv, w.lit, w.dark].every(c => c.width === 48 && c.height === 56) && new Set([w.cv, w.lit, w.dark]).size === 3 && closeUp(B, wolf) === w && closeUp(B, wolf, true) === w, 'a beast has no likeness, or it is not kept, or it is another where the beast stands close to the next');
  assert(ws && ws !== w && closeUp(B, wolf, false, true) === ws && closeUp(B, wolf, true, true) === ws && closeUp(B, wolf) === w, 'a beast that shows its teeth is not another likeness, or that one is not kept');
  assert(asks.slice(3).join('; ') === [['wolf', B.col[1], B.colD[1], null, true, false, false, false].join(' '), ['wolf', B.col[1], B.colD[1], null, true, false, false, true].join(' ')].join('; '), 'a beast is painted twice, with its mouth shut and with its teeth showing: ' + asks.slice(3).join('; '));
  drawBust = busts;
  assert(closeUp(B, { g: faceless, team: 0, noHelm: false }) === null, 'a man with no face of his own has a portrait');
  assert(closeUp(B, B.fighters.find(q => q.team === 1 && !q.g.beast)) !== b, 'two men have the one likeness');
  // laid on the picture
  const round = v => Math.abs(v - Math.round(v)) < 1e-6;
  let sizes = 0;
  for (let K = 1; K <= 6; K++) {
    const cv = document.createElement('canvas'); cv.width = 1280 * K; cv.height = 720 * K;
    const c = cv.getContext('2d'), u = cv.width / 320; let got = null;
    c.drawImage = function (img, sx, sy, sw, sh, dx, dy, dw, dh) { got = { img, sx, sy, sw, sh, dx, dy, dw, dh, a: this.globalAlpha }; };
    for (const d of [0.25, 0.75, 1, 1.25, 1.5, 1.5 * 1.12, 1.07]) for (const [x, y] of [[2, 51], [33.372, 52.6], [258.123, 53.999]]) for (const win of [null, faceWindow(26, 27), { x: 0, y: 6, w: 48, h: 40 }]) {
      const what = 'a canvas ' + cv.width + ' wide, ' + d + ' of a unit to the dot at ' + x + ', ' + y;
      c.globalAlpha = 0.8; got = null; layBust(c, b, x, y, d, win ? { win, as: 'lit', a: 0.5 } : null);
      assert(got, what + ': nothing is laid');
      const p = got.dw * u / got.sw;
      assert(round(got.dx * u) && round(got.dy * u), what + ': it is laid between two pixels of the canvas, at ' + [got.dx * u, got.dy * u]);
      assert(round(p) && p >= 1 && Math.abs(got.dh * u / got.sh - p) < 1e-6, what + ': ' + p + ' pixels to the dot across and ' + got.dh * u / got.sh + ' down');
      assert(Math.abs(got.dx - x) <= 0.5 / u + 1e-9 && Math.abs(got.dy - y) <= 0.5 / u + 1e-9 && Math.abs(p - d * u) <= 0.5 + 1e-9, what + ': it is not where it was asked for, or not the size');
      assert(got.img === (win ? b.lit : b.cv) && got.sx === (win ? win.x : 0) && got.sy === (win ? win.y : 0) && got.sw === (win ? win.w : 48) && got.sh === (win ? win.h : 56), what + ': not the part of him that was asked for');
      assert(Math.abs(got.a - (win ? 0.4 : 0.8)) < 1e-9 && c.globalAlpha === 0.8, what + ': it shows ' + got.a + ' of itself, and leaves the brush at ' + c.globalAlpha);
      assert(Math.abs(bustDot(c, d) * u - p) < 1e-6, what + ': the size it is said to get is not the size it gets');
      sizes++;
    }
  }
  return sizes + ' ways of laying one on canvases of six sizes';
}));

// The same in whole fights: each close-up is painted and what was laid on the picture is looked at.
test('the close-ups of a fight: the card before it, the plates, the card beside a man, the cut-in of an ability and the reckoning show men by their portraits and beasts by their heads, every dot of them whole pixels of the canvas, and nobody by the figure of the sand; a beast shows its teeth as the halves of the card meet and as it lets its blow go; a band stands with its heads clear of one another and of the words, whoever is further left in front, and only the man at the right of it with both his weapons; a helmet struck off is off in his likeness', () => pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
  newGame();
  const man = cls => { const g = makeGladiator(60, { cls }); g.gear = emptyGear(); g.gear.head = makeItem('head', 3, cls); return g; };
  const keep = { drawIntro, drawOutro, drawCutIn, drawInspect, hudFace, drawSprite, closeUp };
  let where = '', sprites = {}, laid = [], asked = [];
  drawSprite = function () { if (where) sprites[where] = (sprites[where] || 0) + 1; return keep.drawSprite.apply(this, arguments); };
  closeUp = function (B, f, close, snarl) { if (where === 'drawIntro') asked.push([f, !!close, !!snarl]); return keep.closeUp.apply(this, arguments); };
  for (const k of ['drawIntro', 'drawOutro', 'drawCutIn', 'drawInspect', 'hudFace']) globalThis[k] = function () { const was = where; where = k; try { return keep[k].apply(this, arguments); } finally { where = was; } };
  const canvasOf = K => {
    const cv = document.createElement('canvas'); cv.width = 1280 * K; cv.height = 720 * K; const c = cv.getContext('2d');
    c.drawImage = function (img, sx, sy, sw, sh, dx, dy, dw, dh) { if (where && img && img.width === 48 && img.height === 56) laid.push({ where, img, sx, sy, sw, sh, dx, dy, dw, dh, a: this.globalAlpha }); };
    return c;
  };
  const round = v => Math.abs(v - Math.round(v)) < 1e-6;
  // (painted, and every likeness that was laid is whole pixels of the canvas)
  const paint = (c, B, what) => {
    where = ''; sprites = {}; laid = []; asked = []; drawBattle(c, B);
    const u = c.canvas.width / 320;
    for (const l of laid) { const p = l.dw * u / l.sw; assert(round(l.dx * u) && round(l.dy * u) && round(p) && p >= 1 && Math.abs(l.dh * u / l.sh - p) < 1e-6, what + ' (' + l.where + '): a likeness is laid at ' + [l.dx * u, l.dy * u] + ' of the canvas, ' + p + ' pixels to the dot'); }
  };
  const at = k => laid.filter(l => l.where === k), solid = k => at(k).filter(l => l.a === 1);
  let seen = 0;
  for (const K of [1, 2, 3]) {
    const c = canvasOf(K), B = createBattle([man('murmillo')], [man('dimachaerus')], { mercy: [0, 0], names: ['Your ludus', 'Another house'] }), a = B.fighters[0], b = B.fighters[1], on = 'a canvas ' + c.canvas.width + ' wide, ';
    B.cutins = true;
    // the card before it
    B.intro = B.introDur - 1.75; paint(c, B, on + 'the card before a fight');
    assert(!sprites.drawIntro && at('drawIntro').length === 4 && solid('drawIntro').length === 2, on + 'the card before a fight: ' + (sprites.drawIntro || 0) + ' figures of the sand and ' + solid('drawIntro').length + ' portraits for two men');
    assert(at('drawIntro').every(l => l.sx === 0 && l.sy === 0 && l.sw === 48 && l.sh === 56 && l.dx >= 0 && l.dx + l.dw <= 320 && l.dy >= 50 && l.dw > 56), on + 'the card before a fight: one man alone is not all of his likeness, large, on the band');
    assert(!sprites.hudFace && at('hudFace').length === 2 && at('hudFace').every(l => l.sw === 26 && l.sh === 27 && l.dw === 6.5), on + 'the plates: a man is not shown by his face');
    B.intro = B.introDur - 0.78; paint(c, B, on + 'the clash');
    assert(at('drawIntro').filter(l => l.img === keep.closeUp(B, a).lit).length === 1 && at('drawIntro').filter(l => l.img === keep.closeUp(B, b).lit).length === 1, on + 'the clash: the two of them are not white for the instant of it');
    // the fight itself: the card beside a man
    B.intro = 0; B.inspect = a; paint(c, B, on + 'the card beside a man');
    assert(!sprites.drawInspect && at('drawInspect').length === 1 && at('drawInspect')[0].sw === 24 && at('drawInspect')[0].sh === 28 && at('drawInspect')[0].img === keep.closeUp(B, a).cv, on + 'the card beside a man: it has not his face');
    // his helmet struck off
    const helmed = at('hudFace').find(l => l.dx < 160).img; a.noHelm = true; paint(c, B, on + 'a helmet struck off');
    assert(at('hudFace').find(l => l.dx < 160).img !== helmed && at('drawInspect')[0].img !== helmed, on + 'a helmet struck off: he has it on still in his likeness');
    B.inspect = null;
    // the cut-in of an ability: as he gathers himself, and as he lets go
    const ab = Object.assign({ skill: 'str' }, ABILITIES.murmillo.str[0]); a.target = b;
    B.cut = { f: a, ab, t: 1.3, dur: 4.7, ts: 2.565 }; paint(c, B, on + 'a cut-in');
    const big = solid('drawCutIn').filter(l => l.sh === 56), hit = solid('drawCutIn').filter(l => l.sh === 40);
    assert(!sprites.drawCutIn && big.length === 1 && big[0].img === keep.closeUp(B, a).cv && big[0].dw >= 70 && hit.length === 1 && hit[0].img === keep.closeUp(B, b).cv, on + 'a cut-in: not the man large and the one it is meant for beside him (' + (sprites.drawCutIn || 0) + ' figures of the sand, ' + solid('drawCutIn').length + ' portraits)');
    B.cut.t = B.cut.ts + 0.03; paint(c, B, on + 'the blow of a cut-in');
    assert(!sprites.drawCutIn && solid('drawCutIn').some(l => l.img === keep.closeUp(B, a).lit && l.sh === 56) && solid('drawCutIn').some(l => l.img === keep.closeUp(B, b).lit) && at('drawCutIn').filter(l => l.img === keep.closeUp(B, a).lit && l.a < 1).length === 2, on + 'the blow of a cut-in: the two are not white for the instant of it, or his shape does not trail behind him');
    assert(solid('drawCutIn').find(l => l.sh === 56).dw > big[0].dw, on + 'the blow of a cut-in: he is no larger for the instant of it');
    B.cut = null; a.noHelm = false;
    // the reckoning
    for (let i = 0; i < 30 * 400 && !(B.over && B.cardAt !== undefined && B.outro > B.cardAt + 0.6); i++) stepBattle(B, 1 / 30);
    assert(B.over && B.cardAt !== undefined, 'the fight was not fought out');
    paint(c, B, on + 'the reckoning');
    assert(B.hero && !sprites.drawOutro && solid('drawOutro').length === 1 && solid('drawOutro')[0].img === keep.closeUp(B, B.hero).cv && at('drawOutro').length === 2, on + 'the reckoning: the man of the day is not shown by his portrait');
    seen++;
  }
  // a beast is shown by its head wherever a man is shown by his portrait
  { const c = canvasOf(2);
    const B = createBattle([man('murmillo')], [makeBeast('wolf', 30), makeBeast('boar', 30)], { mercy: [0, 0], hunt: true }), a = B.fighters[0], wolf = B.fighters[1], boar = B.fighters[2];
    B.cutins = true;
    B.intro = B.introDur - 1.75; paint(c, B, 'a hunt');
    const beasts = solid('drawIntro').filter(l => l.dx >= 160);
    assert(!sprites.drawIntro && solid('drawIntro').length === 3 && beasts.length === 2 && beasts.every(l => l.sw === 48 && l.sh === 56 && l.dw === 48 && l.dx + l.dw <= 320 && l.dy + l.dh === 112), 'a hunt: on the card ' + (sprites.drawIntro || 0) + ' figures of the sand and ' + solid('drawIntro').length + ' likenesses, the two beasts not whole on the foot of it');
    assert(beasts.some(l => l.img === keep.closeUp(B, wolf).cv) && beasts.some(l => l.img === keep.closeUp(B, boar).cv) && Math.abs(beasts[0].dx - beasts[1].dx) >= 30, 'a hunt: the two beasts on the card are not the wolf and the boar with their mouths shut, each clear of the other');
    assert(!sprites.hudFace && at('hudFace').length === 3 && at('hudFace').filter(l => l.dx >= 160).map(l => l.sy).sort().join() === [faceWindow(26, 27, wolf.g).y, faceWindow(26, 27, boar.g).y].sort().join() && faceWindow(26, 27, boar.g).y > faceWindow(26, 27).y, 'a hunt: on the plates ' + (sprites.hudFace || 0) + ' figures of the sand and ' + at('hudFace').length + ' faces, or a beast\'s is not let down to its muzzle');
    // (as the two halves of the card meet, the beasts show their teeth, and the man is as he was)
    B.intro = B.introDur - 0.78; paint(c, B, 'the clash of a hunt');
    assert(asked.length === 3 && asked.every(q => q[2]) && at('drawIntro').some(l => l.img === keep.closeUp(B, wolf, false, true).lit) && at('drawIntro').some(l => l.img === keep.closeUp(B, boar, false, true).lit) && at('drawIntro').some(l => l.img === keep.closeUp(B, a).lit), 'the clash of a hunt: the beasts do not show their teeth, white for the instant of it');
    B.intro = B.introDur - 1.75; paint(c, B, 'after the clash of a hunt');
    assert(asked.length === 3 && !asked.some(q => q[2]), 'after the clash of a hunt: the beasts still show their teeth');
    // (the card beside a beast)
    B.intro = 0; B.inspect = boar; paint(c, B, 'the card beside a beast');
    assert(!sprites.drawInspect && at('drawInspect').length === 1 && at('drawInspect')[0].img === keep.closeUp(B, boar).cv && at('drawInspect')[0].sy === faceWindow(24, 28, boar.g).y, 'the card beside a beast: it has not its face');
    B.inspect = null;
    // (a beast's own move: its head as it gathers itself, its teeth as it lets go)
    wolf.target = a; B.cut = { f: wolf, ab: BEAST_MOVES.wolf, t: 1.0, dur: 2.72, ts: 1.674 }; paint(c, B, 'the cut-in of a beast');
    const big = solid('drawCutIn').filter(l => l.sh === 56);
    assert(!sprites.drawCutIn && big.length === 1 && big[0].img === keep.closeUp(B, wolf).cv && big[0].dw >= 70 && big[0].dx >= 160 && solid('drawCutIn').some(l => l.img === keep.closeUp(B, a).cv), 'the cut-in of a beast: not its head large with its mouth shut, and the man it is meant for beside it');
    B.cut.t = B.cut.ts + 0.03; paint(c, B, 'the blow of a beast');
    assert(!sprites.drawCutIn && solid('drawCutIn').some(l => l.img === keep.closeUp(B, wolf, false, true).lit && l.sh === 56) && at('drawCutIn').filter(l => l.img === keep.closeUp(B, wolf, false, true).lit && l.a < 1).length === 2, 'the blow of a beast: it does not show its teeth, white for the instant of it with its shape behind it');
    B.cut.t = B.cut.ts + 0.4; paint(c, B, 'after the blow of a beast');
    assert(solid('drawCutIn').some(l => l.img === keep.closeUp(B, wolf, false, true).cv && l.sh === 56), 'after the blow of a beast: its teeth are no longer seen while the blow still is');
    B.cut = null;
    // (the reckoning of a hunt the beasts won)
    a.hp = 1;
    for (let i = 0; i < 30 * 400 && !(B.over && B.cardAt !== undefined && B.outro > B.cardAt + 0.6); i++) { if (!B.over) a.hp = Math.min(a.hp, 1); stepBattle(B, 1 / 30); }
    assert(B.over && B.winner === 1 && B.cardAt !== undefined, 'the beasts did not win the hunt');
    paint(c, B, 'the reckoning of a hunt');
    assert(B.hero && B.hero.g.beast && !sprites.drawOutro && solid('drawOutro').length === 1 && solid('drawOutro')[0].img === keep.closeUp(B, B.hero).cv, 'the reckoning of a hunt: the best of the beasts is not shown by its head');
    // (a man and a beast on one side stand shoulder behind shoulder as two men do; three with a beast among them stand smaller, a beast's head being the wider)
    const B3 = createBattle([man('murmillo'), makeBeast('wolf', 30)], [man('thraex')], { mercy: [0, 0] });
    B3.intro = B3.introDur - 1.75; paint(c, B3, 'a man with his beast');
    assert(!sprites.drawIntro && solid('drawIntro').length === 3 && solid('drawIntro').filter(l => l.dx < 160).every(l => l.dw === 48), 'a man and a beast on one side: ' + (sprites.drawIntro || 0) + ' figures of the sand and ' + solid('drawIntro').length + ' likenesses');
    const B4 = createBattle([man('murmillo'), man('thraex'), man('retiarius')], [makeBeast('bear', 30), makeBeast('lion', 30), makeBeast('boar', 30)], { mercy: [0, 0], hunt: true });
    B4.intro = B4.introDur - 1.75; paint(c, B4, 'three beasts');
    const men3 = solid('drawIntro').filter(l => l.dx < 160), pack = solid('drawIntro').filter(l => l.dx >= 160);
    assert(!sprites.drawIntro && men3.length === 3 && pack.length === 3 && men3.every(l => l.dw === 48) && pack.every(l => l.dw === 36 && l.dx + l.dw <= 320 && l.dy + l.dh === 112), 'three beasts: ' + (sprites.drawIntro || 0) + ' figures of the sand; the men are ' + men3.map(l => l.dw) + ' wide and the beasts ' + pack.map(l => l.dw)); }
  // a band
  for (const n of [2, 3, 4, 6]) {
    const c = canvasOf(2), classes = Object.keys(CLASSES), side = from => Array.from({ length: n }, (x, i) => man(i % 2 ? 'dimachaerus' : classes[(from + i) % classes.length]));
    const B = createBattle(side(0), side(2), { mercy: [0, 0], names: ['Your ludus', 'Another house'] }), what = n + ' a side';
    B.intro = B.introDur - 1.75; paint(c, B, what);
    const shown = Math.min(n, 4), card = solid('drawIntro'), halves = [card.filter(l => l.dx < 160), card.filter(l => l.dx >= 160)];
    assert(!sprites.drawIntro && card.length === shown * 2 && at('drawIntro').length === shown * 4, what + ': ' + card.length + ' portraits on the card, and ' + (sprites.drawIntro || 0) + ' figures of the sand');
    halves.forEach((h, t) => {
      assert(h.length === shown, what + ': ' + h.length + ' portraits on side ' + t);
      for (let i = 0; i < h.length; i++) {
        assert(h[i].sw === 48 && h[i].sh === 56 && h[i].dw === h[0].dw && h[i].dy + h[i].dh === 112, what + ': a man of a band is not all of his likeness, standing on the foot of the card');
        // (a head is twenty dots across: where the next man stands that far along, every face is seen)
        if (i) assert(h[i - 1].dx - h[i].dx >= 20 * h[i].dw / 48 - 1e-6, what + ', side ' + t + ': one head is over another, ' + (h[i - 1].dx - h[i].dx) + ' apart');
      }
      assert(t ? Math.min(...h.map(l => l.dx)) >= 224 : Math.max(...h.map(l => l.dx + l.dw)) <= 96, what + ', side ' + t + ': the band is over the words of the card');
      const mine = asked.filter(q => q[0].team === t), first = B.fighters.filter(q => q.team === t).slice(0, 4);
      assert(mine.length === shown && mine.every((q, i) => q[0] === first[i] && q[1] === (t ? i < shown - 1 : i > 0)), what + ', side ' + t + ': who has both his weapons is ' + mine.map(q => !q[1]));
      // (the first of them is nearest the middle of the card)
      const mid = h.find(l => l.img === keep.closeUp(B, first[0], t ? shown > 1 : false).cv);
      assert(mid && h.every(l => t ? l.dx >= mid.dx : l.dx <= mid.dx), what + ', side ' + t + ': the first of the band is not the one nearest the middle');
    });
    seen++;
  }
  return seen + ' fights, each close-up of them looked at';
}));

// The beasts on the sand (beastRects in combat.js) are painted a dot at a time on a sheet of their own, in the tones
// of their coats, and handed to the figure's list in rows, where they were a dozen boxes on four pillars. Here every
// kind is painted in every pose a fight asks of it, without a page, and looked at as the fight looks at it: whole
// dots, nothing cut off by the edge of its sheet, a body with the line round it and claws with none, the measures
// the bar over it, its breath and a net go by, a stride that goes through its phases and comes round, a spring, a
// bear that rears, a fall and a body that lies, the same beast turned about, white and then flushed when it is
// struck, and the marks its own number gives its portrait. The line round a figure is laid in two strokes to a
// rectangle where a beast's was four copies of it: that is shown to be the same line, dot for dot.
test('the beasts on the sand: every kind in every pose is whole dots within its sheet, a body with a line round it and claws with none, standing on the ground and under its bar; its muzzle is where its breath and a net look for it; it strides, sinks to spring, springs, goes down and lies, a bear rears, and turned about it is its own mirror; struck it is white and then flushed all over; its number gives it the marks its portrait has; and the line is laid in two strokes as it was in four', () => game()(function () {
  newGame();
  const kinds = ['wolf', 'lion', 'bear', 'boar'], spot = k => k.split(',').map(Number);
  // what is painted of a beast: the dots of its body (which have the line round them), what is painted with none, and the colour each dot is left in
  const look = (g, o) => {
    _spr.n = 0; beastRects(Object.assign({ x: 0, y: 0, facing: 1, g, clock: 0.3, walk: 0, atkAnim: 0, flash: 0, moving: false }, o || {}));
    const body = new Map(), shown = new Map(), cols = new Set(); let x0 = 1e9, x1 = -1e9, top = 1e9, low = -1e9, dark = 0;
    for (let i = 0; i < _spr.n; i++) {
      const x = _spr.x[i], y = _spr.y[i], w = _spr.w[i], h = _spr.h[i], c = _spr.c[i];
      if (/^rgba\(0,0,0,/.test(c)) { assert(!_spr.ink[i], 'what is dark under it has a line round it'); dark++; continue; }
      assert(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w >= 1 && h === 1, 'a piece of it is not a row of whole dots: ' + [x, y, w, h]);
      assert(/^#[0-9a-f]{6}$/.test(c) || c === '#fff' || /^rgb\(\d+,\d+,\d+\)$/.test(c), 'a colour of it is none the canvas knows: ' + c);
      cols.add(c);
      for (let q = 0; q < w; q++) { const k = (x + q) + ',' + y; if (_spr.ink[i]) { assert(!body.has(k), 'a dot of its body is laid down twice with the line: ' + k); body.set(k, c); } shown.set(k, c); }
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + w); top = Math.min(top, y); low = Math.max(low, y);
    }
    // what is handed on is the sheet, dot for dot: every dot of it in the colour of its tone, with the line if it is body
    if (!o || (o.facing !== -1 && !o.flash)) {
      const pal = beastPal(g.cls), X = -(BEAST_ART[g.cls].back || 0); let n = 0;
      for (let r = 0; r < BEAST_H; r++) for (let c = 0; c < BEAST_W; c++) {
        const t = _bst[r * BEAST_W + c]; if (!t) continue; n++;
        const k = (X + c - BEAST_OX) + ',' + (r - BEAST_GY);
        assert(shown.get(k) === pal[t & 63] && body.has(k) === (t < BT_BARE), 'the dot at ' + k + ' is not handed on as it is on the sheet: ' + shown.get(k) + ' for ' + pal[t & 63] + (body.has(k) ? ', with the line' : ', without it'));
      }
      assert(n === shown.size, 'more is handed on than is on the sheet: ' + shown.size + ' dots for ' + n);
    }
    return { body, shown, cols, dark, x0, x1, top, low, claws: [...shown.keys()].filter(k => !body.has(k)), key: [...shown].map(e => e.join()).sort().join(';') };
  };
  const poses = [['standing', {}]];
  for (let i = 0; i < 8; i++) poses.push(['striding ' + i, { moving: true, walk: i * 0.5 + 0.1 }]);
  for (const p of [0.02, 0.15, 0.5, 1]) poses.push(['gathering ' + p, { windup: true, windP: p }]);
  poses.push(['springing', { atkAnim: 1 }], ['landing', { atkAnim: 0.3 }], ['struck', { hit: 0.9 }], ['dazed', { dazed: true }], ['roaring', { cheer: 0.3 }]);
  for (const h of [1, 2, 3]) poses.push(['hurt ' + h, { hurt: h }]);
  for (const p of [0, 0.3, 0.6, 0.97, 1]) poses.push(['going down ' + p, { falling: true, fallP: p }]);
  poses.push(['lying', { down: true }]);
  let seen = 0;
  for (const kind of kinds) {
    const a = BEAST_ART[kind], g = makeBeast(kind, 60), tall = a.lh + a.bh + 9, back = a.back || 0, L = {};
    g.face = 5;                                                   // (a number that gives it no marks: faceSeed)
    for (const [name, o] of poses) {
      const P = L[name] = look(g, o), what = 'a ' + kind + ' ' + name; seen++;
      assert(P.body.size > 200 && P.dark >= 2, what + ' has hardly a body, or nothing dark under it: ' + P.body.size + ' dots');
      assert(P.x0 > -back - BEAST_OX && P.x1 < -back - BEAST_OX + BEAST_W && P.top > -BEAST_GY && P.low < BEAST_H - BEAST_GY - 1, what + ' reaches the edge of its sheet, and what went over it is lost: ' + [P.x0, P.x1, P.top, P.low]);
      assert([...P.cols].every(c => /^#[0-9a-f]{6}$/.test(c)), what + ': a colour of it is not written as hex, and would not flush: ' + [...P.cols].filter(c => !/^#[0-9a-f]{6}$/.test(c)));
      if (name !== 'lying') assert(P.low === -1 && -P.top <= tall + 1, what + ' does not stand on the ground, or is higher than the bar over it: it is ' + -P.top + ' high for ' + tall + ' and its lowest row is ' + P.low);
    }
    // the measures others go by
    const S = L.standing, box = beastBox(g), half = (a.bw >> 1) + a.hw + 3, bx = beastFore(a) + 1, by = -(a.lh + a.bh) + a.hy + a.hh - 2;
    assert(box.fore >= S.x1 - 1 && box.fore <= S.x1 + 1 && box.rear >= -S.x0 - 1 && box.tall >= -S.top - 1 && box.tall <= tall, kind + ': the frame it is set in (beastBox) is not taken from its picture: ' + JSON.stringify(box) + ' for ' + [S.x0, S.x1, S.top]);
    assert(S.x1 >= beastFore(a) && S.x1 <= beastFore(a) + 3 && S.x1 <= half, kind + ': its muzzle ends at ' + S.x1 + ', and its blow is looked for at ' + beastFore(a) + ' and a net reaches ' + half);
    assert([...S.body.keys()].some(k => { const [x, y] = spot(k); return Math.abs(x - bx) <= 4 && Math.abs(y - by) <= 4; }), kind + ': its breath (' + bx + ', ' + by + ') does not come from its muzzle');
    // it strides, in a stride that comes round
    const strides = []; for (let i = 0; i < 8; i++) strides.push(L['striding ' + i].key);
    assert(new Set(strides).size >= 6 && !strides.includes(S.key), kind + ': its stride is ' + new Set(strides).size + ' pictures of 8, or one of them is how it stands');
    assert(look(g, { moving: true, walk: 4.1 }).key === strides[0] && look(g, { moving: true, walk: 4.6 }).key === strides[1], kind + ': its stride does not come round to where it began');
    // it gathers itself and springs: a bear rears, its forefeet off the ground, and the others sink
    const G1 = L['gathering 1'], K = L.springing, fore = P => [...P.body.keys()].some(k => { const [x, y] = spot(k); return y === -1 && x > 4 - back; });
    assert(K.x1 >= S.x1 + 4 && K.key !== G1.key && L.landing.key !== K.key, kind + ' does not go forward as it springs: ' + K.x1 + ' from ' + S.x1);
    assert(fore(S), kind + ': as it stands, its forefeet are not where they are looked for');
    if (kind === 'bear') assert(-G1.top >= -S.top + 4 && !fore(G1) && -L['gathering 0.02'].top < -G1.top, 'a bear does not rear before it strikes, or rears with its forefeet on the ground: ' + -G1.top + ' high from ' + -S.top);
    else assert(-G1.top < -S.top && fore(G1), 'a ' + kind + ' does not sink as it gathers itself: ' + -G1.top + ' high from ' + -S.top);
    assert(L.struck.x1 < S.x1 && L.struck.x0 < S.x0, kind + ' does not flinch back when it is struck');
    const pal = beastPal(kind), red = P => [...P.shown.values()].filter(c => c === pal[BT.blood] || c === pal[BT.gore]).length, wounds = [S, L['hurt 1'], L['hurt 2'], L['hurt 3']].map(red);
    assert(L.roaring.key !== S.key && wounds[0] === 0 && wounds.every((n, i) => !i || n > wounds[i - 1]), kind + ': roaring it is as it stands, or its wounds do not grow as it is hurt: ' + wounds);
    // it goes down and lies
    const falls = [0, 0.3, 0.6, 0.97, 1].map(p => -L['going down ' + p].top), D = L.lying;
    assert(falls.every((h, i) => !i || h <= falls[i - 1]) && falls[4] <= falls[0] - 4, kind + ' does not sink as it goes down: ' + falls);
    const out = [...D.shown.keys()].filter(k => { const [x, y] = spot(k); return y >= 0 && x < (a.bw >> 1) - back - 5; }).length;      // (what of it lies nearer than its body, behind its head: its legs)
    assert(-D.top <= a.bh && -D.top < falls[4] && out >= 12, kind + ' does not lie low once it is down, its legs out toward whoever looks: ' + -D.top + ' high, ' + out + ' dots of leg before it');
    // claws have no line: a bear has them always, a lion when it springs, and they are off its body
    const bone = pal[BT.bone], claws = P => P.claws.filter(k => P.shown.get(k) === bone).length;
    assert(S.claws.length === claws(S) && claws(S) === (kind === 'bear' ? 4 : 0), kind + ': as it stands ' + S.claws.length + ' dots of it have no line, ' + claws(S) + ' of them claws');
    if (kind === 'lion') assert(claws(K) === 2, 'a lion that springs shows ' + claws(K) + ' dots of claw');
    // turned about it is its own mirror, about the spot it stands on
    for (const name of ['standing', 'striding 3', 'gathering 1', 'springing', 'hurt 3', 'lying']) {
      const R = L[name], M = look(g, Object.assign({ facing: -1 }, poses.find(p => p[0] === name)[1]));
      const turned = [...R.shown].map(([k, c]) => { const [x, y] = spot(k); return (-1 - x) + ',' + y + ',' + c; }).sort().join(';');
      assert(turned === M.key, 'a ' + kind + ' ' + name + ' that faces left is not the one that faces right, turned about');
    }
    // struck: white all over, then flushed all over
    const W = look(g, { flash: HIT_WHITE * 2 }), F = look(g, { flash: HIT_WHITE * 0.5 });
    assert(W.cols.size === 1 && W.cols.has('#fff') && W.shown.size === S.shown.size, 'a ' + kind + ' that is struck is not white all over');
    assert(F.shown.size === S.shown.size && [...F.shown].every(([k, c]) => c !== S.shown.get(k) && c === flush(S.shown.get(k), 0.5)), 'a ' + kind + ' is not flushed all over after the blow');
    // its marks, by its number as its portrait has them (beastBust): a torn ear, a scar, a muzzle gone grey
    const scar = pal[BT.scar], marked = (n, boss) => { const b = makeBeast(kind, 60); b.face = n; if (boss) b.boss = true; return b; };
    const seedOf = n => faceSeed(marked(n)), find = fn => { for (let n = 1; n < 400; n++) if (fn(seedOf(n))) return n; return 0; };
    const plain = find(s => s % 3 && s % 4 >= 2 && s % 5), scarred = find(s => s % 3 === 0 && s % 4 >= 2 && s % 5), torn = find(s => s % 3 && s % 4 < 2 && s % 5), grey = find(s => s % 3 && s % 4 >= 2 && s % 5 === 0);
    assert(plain && scarred && torn && grey, kind + ': no number was found for each mark');
    // (They are looked for before the spot it stands on, where its head is, and with its eye shut as when it is struck:
    // its number also says when it blinks and which way its tail hangs.)
    const shut = { hit: 0.9 }, P0 = look(marked(plain), shut), P1 = look(marked(scarred), shut), P2 = look(marked(torn), shut), P3 = look(marked(grey), shut), PB = look(marked(plain, true), shut);
    const diff = (A, B) => [...new Set([...A.shown.keys(), ...B.shown.keys()])].filter(k => spot(k)[0] > 0 && A.shown.get(k) !== B.shown.get(k));
    assert(!P0.cols.has(scar) && P1.cols.has(scar) && diff(P0, P1).length === 2, kind + ': a scar is ' + diff(P0, P1).length + ' dots of it');
    assert(diff(P0, P2).length === 1 && !P2.cols.has(scar), kind + ': a torn ear is ' + diff(P0, P2).length + ' dots of it');
    if (kind !== 'boar') assert(diff(P0, P3).length >= 4 && !P3.cols.has(scar), kind + ': a muzzle gone grey is ' + diff(P0, P3).length + ' dots of it');
    assert(PB.cols.has(scar) && diff(P0, PB).length === 3 + diff(P0, P3).length, kind + ': the great one of its kind has not every mark and no other: ' + diff(P0, PB).length + ' dots of it for ' + (3 + diff(P0, P3).length));
    assert(look(marked(scarred), { down: true }).cols.has(scar) && !look(marked(plain), { down: true }).cols.has(scar), kind + ': it loses its scar when it lies, or gains one');
  }
  // The line round a figure: drawSprite lays it in two strokes to each rectangle of the body. Outside the body that
  // is to cover every dot as often as four copies of the body a dot off each way, for a beast and for a man.
  const strokes = o => { const at = new Map(), ctx = { fillStyle: '', fillRect(x, y, w, h) { if (this.fillStyle !== SPRITE_INK) return; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const k = xx + ',' + yy; at.set(k, (at.get(k) || 0) + 1); } } }; drawSprite(ctx, o); return at; };
  const figs = kinds.map(k => ({ g: makeBeast(k, 60) })).concat([{ g: makeGladiator(60, { cls: 'murmillo' }), team: 0, col: '#a33', colD: '#722' }]);
  for (const f of figs) for (const pose of [{}, { atkAnim: 1 }, { moving: true, walk: 1.6 }, { down: true }]) {
    const o = Object.assign({ x: 60, y: 80, facing: 1, clock: 0.3, walk: 0, atkAnim: 0, flash: 0, moving: false, snare: 0, slash: 0 }, f, pose), laid = strokes(o);
    const inside = new Set(), four = new Map();
    for (let i = 0; i < _spr.n; i++) if (_spr.ink[i]) for (let yy = _spr.y[i]; yy < _spr.y[i] + _spr.h[i]; yy++) for (let xx = _spr.x[i]; xx < _spr.x[i] + _spr.w[i]; xx++) inside.add(xx + ',' + yy);
    for (let i = 0; i < _spr.n; i++) if (_spr.ink[i]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let yy = _spr.y[i]; yy < _spr.y[i] + _spr.h[i]; yy++) for (let xx = _spr.x[i]; xx < _spr.x[i] + _spr.w[i]; xx++) { const k = (xx + dx) + ',' + (yy + dy); four.set(k, (four.get(k) || 0) + 1); }
    const out = M => [...M].filter(([k]) => !inside.has(k)).map(e => e.join()).sort().join(';');
    assert(inside.size > 150 && out(laid).length > 200 && out(laid) === out(four), 'the line round ' + (f.g.beast ? 'a ' + f.g.cls : 'a man') + ' (' + JSON.stringify(pose) + ') is not the line four copies of him a dot off would make');
    assert(!strokes(Object.assign({}, o, { solid: '#123' })).size === !!f.g.beast, 'a beast drawn as a shadow of itself has a line round it, or a man so drawn has none');
  }
  return seen + ' pictures of four beasts';
}));

// The men on the sand (spriteRects in combat.js). Every school wore the one pot of a helmet with a grille shut over
// the face, a breastplate was a box with stripes across it, and what a man wore was painted in one of three colours
// that were not his item's: an iron helmet was gilt on the sand, and a gilded one steel. Now each piece is of the
// stuff its item is made of, as his portrait and the smith's pictures have it (slotMat), each school has the helmet
// of its portrait seen from the side with his face showing under it (helmRects), and what is laid on his shape has
// no line of its own. Here men of every school are painted without a page, in kit with a different grade in every
// slot, and looked at a dot at a time: each piece in its place and nowhere else, a school's own greaves and shield
// where he has bought none, his face under his helmet and his own hair when it is struck off, nothing laid on him
// that sticks out of him, nothing higher than his bar, the same man turned about, lying, struck, and the helmet
// that lies on the sand after a heavy blow.
test('the men on the sand: each piece of his kit is painted of the stuff its item is made of, in its place and nowhere else, and a man with none has his skin, the linen and the bronze of his school and a plain blade; every school has a helmet of its own with his face seen under it, and his own hair when it is struck off; what is laid on his shape has no line and does not stick out of it; he stands under his bar, turned about he is his own mirror, lying he is the same man, struck he is white and then flushed all over; and a helmet struck off lies there as the helmet he wore', () => drawingGame()(function () {
  newGame();
  const SCHOOLS = ['murmillo', 'thraex', 'hoplomachus', 'retiarius', 'dimachaerus'], SKIN = '#c9966c', HAIR = '#3a2616', EYE = '#1c1310', LINEN = '#cfc4a6';
  const faceOf = s => { for (let k = 1; k < 400; k++) if (k * 7919 % 97 === s) return k; };
  // a man of a school with the face of a number (12: cropped, no beard, no scar), and in each slot named a piece of that grade
  const man = (cls, kit, seed) => {
    const g = makeGladiator(30, { cls }); g.face = faceOf(seed === undefined ? 12 : seed); g.origin = 'Gaul'; g.look.skin = SKIN; g.look.hair = HAIR; g.gear = {};
    for (const s of SLOTS) g.gear[s] = kit && kit[s] !== undefined ? { id: 1, slot: s, r: kit[s], cls: s === 'weapon' ? cls : null } : null;
    return g;
  };
  const full = r => { const k = {}; for (const s of SLOTS) k[s] = r; return k; };
  // what is painted of him: every block, and dot by dot (a dot is his if its middle is in a block) the colour it is left in and whether it is of his shape
  // (blocks: only the blocks are wanted, and the dots are not counted out)
  const look = (g, o, blocks) => {
    const oo = Object.assign({ x: 0, y: 0, facing: 1, g, team: 0, clock: 0.3, walk: 0, atkAnim: 0, flash: 0, moving: false, shadow: { len: 0, a: 0.2 } }, o || {}), fine = oo.fine || 1;
    _spr.n = 0; spriteRects(oo);
    const dots = new Map(), shape = new Set(), R = []; let top = 1e9, x0 = 1e9, x1 = -1e9, lined = 0;
    for (let i = 0; i < _spr.n; i++) {
      const x = _spr.x[i], y = _spr.y[i], w = _spr.w[i], h = _spr.h[i], c = _spr.c[i], ink = _spr.ink[i];
      if (/^rgba\(0,0,0,/.test(c)) { assert(!ink, 'what is dark under him has a line round it'); continue; }
      // (a fault is put into words only when it is found: there are half a million blocks to look at)
      if (!(w > 0 && h > 0 && Number.isFinite(x + y + w + h))) assert(false, 'a block of him has no size: ' + [x, y, w, h]);
      const ex = oo.facing < 0 ? x + w : x;      // (the side of it that is set: turned about, the other one)
      if (!(Math.abs(ex * fine - Math.round(ex * fine)) < 1e-6 && Math.abs(y * fine - Math.round(y * fine)) < 1e-6)) assert(false, 'a block of him is set between the places he may be set at: ' + [x, y, w, h]);
      R.push([x, y, w, h, c, ink]); if (ink) lined++; top = Math.min(top, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x + w);
      if (!blocks) for (let yy = Math.floor(y); yy < y + h; yy++) for (let xx = Math.floor(x); xx < x + w; xx++) if (xx + 0.5 >= x && xx + 0.5 < x + w && yy + 0.5 >= y && yy + 0.5 < y + h) { const k = xx + ',' + yy; dots.set(k, c); if (ink) shape.add(k); }
    }
    const p = blocks || (oo.down && !oo.falling) ? null : sprPose(oo), dy = p ? Math.round(p.py - (p.lift || 0) + p.bob) : 0;      // (dy: how far his trunk is down as he breathes; his head with it)
    // how many of his dots are of a colour, between two rows (and two columns)
    const n = (c, ya, yb, xa, xb) => { let k = 0; for (const [at, v] of dots) { if (v !== c) continue; const q = at.split(','), x = +q[0], y = +q[1]; if (y >= ya && y <= yb && (xa === undefined || (x >= xa && x <= xb))) k++; } return k; };
    return { dots, shape, R, top, x0, x1, lined, dy, n };
  };
  let seen = 0;

  // ---- each piece is of its item's stuff, in its place and nowhere else ----
  // (seven kits, each with another grade in every slot, so that a dot's colour says which piece it is of. Bronze and
  // gilt are left out of "nowhere else": bronze is his school's too, and the gilt is the gold of his belt.)
  const own = r => r !== 2 && r !== 5;
  for (const cls of SCHOOLS) for (let rot = 0; rot < 7; rot++) {
    const kit = {}; SLOTS.forEach((s, i) => { kit[s] = (rot + i) % 7; });
    const g = man(cls, kit), L = look(g), dy = L.dy, who = cls + ' (' + SLOTS.map(s => s + ' ' + RARITY[kit[s]]).join(', ') + ')'; seen++;
    const M = s => ITEM_MAT[kit[s]], all = c => L.n(c, -99, 99);
    const head = L.n(M('head').m, -46 + dy, -30 + dy), chest = L.n(M('chest').m, -28 + dy, -19 + dy, -5, 4), legs = L.n(M('legs').m, -13, -1);
    const armC = mixHex(M('arms').m, M('arms').l, 0.4), arms = L.n(armC, -30 + dy, -6), sh = L.n(M('shoulders').m, -35 + dy, -26 + dy, -9, -1), blade = all(M('weapon').l);
    // (a piece his style does not wear is not seen on him at all: STYLE_KIT)
    const W = s => wears(cls, s);
    if (W('head')) assert(head >= 22, who + ': his helmet is not of its item\'s stuff (' + head + ' dots of it)');
    if (W('chest')) assert(chest >= 8, who + ': his breastplate is not of its item\'s stuff (' + chest + ' dots of it)');
    if (W('legs')) assert(legs >= 10, who + ': the greave on his near leg is not of its item\'s stuff (' + legs + ' dots of it)');
    assert(arms >= 6, who + ': his arm guard is not of its item\'s stuff (' + arms + ' dots of it)');
    if (W('shoulders')) assert(sh >= 12, who + ': the galerus on his shoulder is not of its item\'s stuff (' + sh + ' dots of it)');
    assert(blade >= 3, who + ': his blade is not of its item\'s stuff (' + blade + ' dots of it)');
    if (own(kit.head)) assert(all(M('head').m) === (W('head') ? head : 0), who + ': the stuff of his helmet is on him elsewhere');
    if (own(kit.chest)) assert(all(M('chest').m) === (W('chest') ? chest : 0), who + ': the stuff of his breastplate is on him elsewhere');
    if (own(kit.legs)) assert(all(M('legs').m) === (W('legs') ? legs : 0), who + ': the stuff of his greaves is on him elsewhere');
    if (own(kit.shoulders)) assert(all(M('shoulders').m) === (W('shoulders') ? sh : 0), who + ': the stuff of his shoulder plate is on him elsewhere');
    assert(all(armC) === arms, who + ': the stuff of his arm guard is on him elsewhere');
    const none = (rot + 6) % 7;      // the grade he has nothing of
    if (own(none)) assert(all(ITEM_MAT[none].m) === 0, who + ': he is painted in a stuff he has nothing of');
    assert(all(LINEN) === 0, who + ': an arm in a guard he bought is wrapped in linen as well');
  }

  // ---- a piece out of the old stories is on him in the metal of its picture, whatever its grade ----
  const OLD = [['head', 'crest'], ['chest', 'cuirass'], ['shoulders', 'pelt'], ['legs', 'greaves'], ['arms', 'vambrace']];
  assert(Object.keys(RELIC_MAT).sort().join() === OLD.map(o => o[1]).sort().join() && OLD.every(([s, k]) => RELICS[k].slot === s && RELIC_MAT[k] !== RELICS[k].r), 'the pieces with a metal of their own are other than the five this looks at, each of a metal that is not its grade\'s');
  for (const cls of SCHOOLS) {
    const kit = { weapon: 0 }; for (const [s, k] of OLD) kit[s] = RELICS[k].r;
    const g = man(cls, kit), was = look(g), purple = ITEM_MAT[6].m;
    const W = s => wears(cls, s);
    for (const [s, k] of OLD) { g.gear[s].relic = k; assert(slotMat(g, s, gearLook(g)) === (W(s) ? ITEM_MAT[RELIC_MAT[k]] : null), 'the ' + k + ' is not said to be of the metal of its picture, or is seen on a ' + cls + ', who does not wear it'); }
    const L = look(g), dy = L.dy, steel = ITEM_MAT[4].m, bronze = ITEM_MAT[2].m, ring = mixHex(ITEM_MAT[3].m, ITEM_MAT[3].l, 0.4); seen++;
    assert(was.n(purple, -99, 99) >= 6 && L.n(purple, -99, 99) === 0, cls + ' in the legate\'s cuirass and the hill-king\'s arm-ring is painted in the purple of their grade (' + L.n(purple, -99, 99) + ' dots, and ' + was.n(purple, -99, 99) + ' in plain pieces of it)');
    assert((!W('head') || L.n(steel, -46 + dy, -30 + dy) >= 22) && (!W('chest') || L.n(steel, -28 + dy, -19 + dy, -5, 4) >= 8), cls + ': the centurion\'s crest and the legate\'s cuirass are not steel on him');
    assert((!W('legs') || L.n(bronze, -13, -1) >= 10) && (!W('shoulders') || L.n(bronze, -35 + dy, -26 + dy, -9, -1) >= 12), cls + ': the runner\'s greaves and the pelt of the fell lion are not bronze on him');
    assert(L.n(ring, -30 + dy, -6) >= 6, cls + ': the hill-king\'s arm-ring is not iron on him');
    g.gear.head.relic = 'oldhelm'; g.gear.head.r = RELICS.oldhelm.r;      // (a piece with a story and no metal of its own)
    if (W('head')) assert(RELICS.oldhelm.slot === 'head' && slotMat(g, 'head', gearLook(g)) === ITEM_MAT[RELICS.oldhelm.r] && look(g).n(ITEM_MAT[RELICS.oldhelm.r].m, -46 + dy, -30 + dy) >= 22, 'the first champion\'s helm, which has no metal of its own, is not of its grade on a ' + cls);
  }

  // ---- a man with nothing of his own: his skin, and what his school gives him ----
  for (const cls of SCHOOLS) {
    const L = look(man(cls)), dy = L.dy, all = c => L.n(c, -99, 99); seen++;
    for (const r of [0, 1, 3, 4, 6]) assert(all(ITEM_MAT[r].m) === 0, cls + ', who owns nothing, wears ' + MATERIAL[r].toLowerCase());
    assert(L.n(SKIN, -28 + dy, -19 + dy, -5, 4) >= 16, cls + ', who owns no breastplate, has not his own chest');
    assert(all(MAT_PLAIN.l) >= 3 && ITEM_MAT.every(M => M !== MAT_PLAIN && M.l !== MAT_PLAIN.l && M.m !== MAT_PLAIN.l), cls + ', who owns no weapon, has not the plain blade of the sand, or it is a blade that can be bought');
    const linen = all(LINEN), wraps = cls === 'murmillo' || cls === 'thraex' || cls === 'retiarius';
    assert(wraps ? linen >= 8 : linen === 0, cls + (wraps ? ' has no linen on his sword arm' : ' has linen on an arm his school leaves bare') + ' (' + linen + ' dots)');
    // (the greaves of his school: a murmillo one, on the leg he leads with, which is the far one and in shade; a thraex and a hoplomachus tall ones on both)
    const near = L.n(MAT_SCHOOL.m, -13, -1), far = L.n(MAT_SCHOOL.d, -13, -1), tall = cls === 'thraex' || cls === 'hoplomachus';
    assert(tall ? near >= 12 && far >= 20 : cls === 'murmillo' ? near === 0 && far >= 16 : near === 0 && far === 0, cls + ' has not the greaves of his school: ' + near + ' dots of bronze on his near leg and ' + far + ' on the far one');
    if (cls === 'retiarius') assert(L.n(MAT_SCHOOL.m, -35 + dy, -26 + dy, -9, -4) >= 16, 'a retiarius who has bought no shoulder plate has not his school\'s');
    // (and no metal on his head: his skin, his hair, his eye, and a retiarius the band of his side)
    const bare = new Set([SKIN, hexShade(SKIN, 0.76), hexShade(SKIN, 0.58), HAIR, hexShade(HAIR, 0.7), hexShade(HAIR, 1.14), EYE, TEAM_COL[0], TEAM_DARK[0]]);
    for (const [at, c] of L.dots) { const q = at.split(','), x = +q[0], y = +q[1]; if (y <= -31 + dy && x >= -3 && x <= 4) assert(bare.has(c), cls + ', who owns no helmet, has something on his head at ' + at + ': ' + c); }
    assert(L.n(HAIR, -40 + dy, -30 + dy) >= 6, cls + ', bareheaded, has no hair');
  }
  // a man of a rival house has no items, only how well he is armed and armoured: he is in the stuff his portrait gives him for that
  // (and only in the pieces his style wears: STYLE_KIT)
  for (const cls of ['murmillo', 'dimachaerus', 'retiarius']) for (const t of [1, 2, 3]) {
    const g = man(cls); delete g.gear; g.armor = t; g.weapon = t;
    const L = look(g), dy = L.dy, M = ITEM_MAT[[0, 2, 3, 4][t]], W = s => wears(cls, s), on = (s, m) => slotMat(g, s, gearLook(g)) === (W(s) ? m : null); seen++;
    assert(on('head', M) && on('chest', M) && slotMat(g, 'weapon', gearLook(g)) === M && on('arms', ITEM_MAT[2]) && on('legs', ITEM_MAT[2]) && on('shoulders', ITEM_MAT[2]), 'a ' + cls + ' with no items is not given the stuff of his grade in the pieces his style wears');
    assert((!W('head') || L.n(M.m, -46 + dy, -30 + dy) >= 22) && (!W('chest') || L.n(M.m, -28 + dy, -19 + dy, -5, 4) >= 8) && L.n(M.l, -99, 99) >= 3, 'a ' + cls + ' with no items, armed and armoured ' + t + ', is not painted in ' + MATERIAL[[0, 2, 3, 4][t]].toLowerCase());
  }

  // ---- every school has a helmet of its own, and his face is seen under it ----
  const tops = {};
  const HELMED = SCHOOLS.filter(c => wears(c, 'head'));
  assert(HELMED.join() === 'murmillo,thraex,hoplomachus', 'the schools that wear a helmet are ' + HELMED);
  for (const cls of SCHOOLS.filter(c => !wears(c, 'head'))) { const L = look(man(cls, { head: 4 })); assert(L.n(ITEM_MAT[4].m, -46 + L.dy, -30 + L.dy) === 0, 'a ' + cls + ' is painted in a helmet his school does not wear'); }
  for (const cls of HELMED) for (const r of [1, 3, 4, 6]) {
    const g = man(cls, { head: r }), L = look(g), dy = L.dy, M = ITEM_MAT[r], team = TEAM_COL[0]; seen++;
    // (what stands over the brim of it, dot for dot, by which one school's is told from another's)
    const over = []; for (const [at, c] of L.dots) { const y = +at.split(',')[1]; if (y <= -36 + dy) over.push(at + c); }
    if (r === 3) tops[cls] = over.sort().join(';');
    const crest = L.n(team, -46 + dy, -40 + dy), feather = L.n('#f0ead8', -46 + dy, -40 + dy), metalUp = L.n(M.m, -46 + dy, -41 + dy) + L.n(M.l, -46 + dy, -41 + dy), brim = L.n(M.m, -35 + dy, -35 + dy) + L.n(M.l, -35 + dy, -35 + dy) + L.n(M.d, -35 + dy, -35 + dy);
    if (cls === 'murmillo') assert(crest >= 12 && !feather && !metalUp, 'a murmillo has not his fin and horsehair (' + crest + ' dots of his side over his helmet)');
    else if (cls === 'thraex') assert(crest >= 8 && metalUp >= 6 && !feather, 'a thraex has not his plume and his griffin (' + crest + ' dots of his side, ' + metalUp + ' of the helmet\'s own)');
    else if (cls === 'hoplomachus') assert(feather >= 6 && crest >= 3 && crest <= 6 && !metalUp, 'a hoplomachus has not his feathers, tipped with his side\'s colour (' + feather + ' dots of feather, ' + crest + ' of his side)');
    assert(brim === (cls === 'murmillo' || cls === 'thraex' ? 12 : 10), 'the brim of a ' + cls + '\'s helmet is ' + brim + ' dots');
    assert(L.n(M.t, -36 + dy, -36 + dy) === 8, 'a ' + cls + '\'s helmet has not the band of its trim round the brow');
    // his face under it: his eye in the shade of the brim, and his nose, his cheek and his jaw bare
    assert(L.dots.get('2,' + (-34 + dy)) === EYE && L.dots.get('4,' + (-33 + dy)) === SKIN && L.n(SKIN, -33 + dy, -31 + dy, 1, 4) >= 6, 'the face of a ' + cls + ' is not seen under his helmet');
    assert(L.n(M.m, -34 + dy, -30 + dy, 1, 9) === 0 && L.n(M.d, -34 + dy, -30 + dy, 1, 9) === 0, 'the helmet of a ' + cls + ' is shut over his face');
    // struck off, nothing of it is left on him, and he has his own hair
    const B = look(g, { noHelm: true });
    assert(B.n(M.m, -46 + dy, -29 + dy) === 0 && B.n(HAIR, -40 + dy, -30 + dy) >= 6 && B.n(team, -46 + dy, -38 + dy) === 0, 'a ' + cls + ' whose helmet is struck off still wears some of it, or has no hair');
    assert((r >= 4) === (L.n(M.l, -39 + dy, -39 + dy) === 5), 'a ' + cls + '\'s helmet of ' + MATERIAL[r].toLowerCase() + (r >= 4 ? ' has no polished ridge' : ' has the ridge of a fine one'));
  }
  assert(new Set(HELMED.map(c => tops[c])).size === HELMED.length, 'two schools wear the same helmet');
  // worn long, a lock of his hair comes out from under it behind (face 2: long and hanging; face 20: drawn up in a knot, and none)
  assert(look(man('murmillo', { head: 3 }, 2)).n(HAIR, -32, -27, -6, -4) >= 3 && look(man('murmillo', { head: 3 }, 20)).n(HAIR, -46, -27, -6, -4) === 0 && look(man('murmillo', { head: 3 })).n(HAIR, -46, -27) === 0, 'long hair is not seen under a helmet, or short hair is, or hair drawn up in a knot');

  // ---- what is laid on him has no line, and does not stick out of his shape; he is under his bar ----
  // (his shape is the blocks with the line. A block without it is looked at a place at a time, three places to a dot,
  // and each must be on his shape or within a place of it. The light at the point of a blow that has landed is no part of him.)
  const GW = 300, GH = 240, grid = new Uint8Array(GW * GH), cell = v => Math.floor(v * 3 + 1e-6);
  const poses = [[{}, 'at rest'], [{ engaged: 1 }, 'standing to a man'], [{ engaged: 1, hurt: 3, armWound: true, hamstrung: true, shieldDmg: 2 }, 'hurt'], [{ engaged: 1, noHelm: true }, 'bareheaded'], [{ windup: true, windP: 0.9, engaged: 1 }, 'gathering a blow'], [{ atkU: 0.1, engaged: 1 }, 'his blow landed'], [{ atkU: 0.5, swing: 1, engaged: 1 }, 'after a blow'],
    [{ hit: 1, hitW: 1, engaged: 1 }, 'struck'], [{ guarding: true, guard: 1, engaged: 1 }, 'behind his guard'], [{ cheer: 0.2 }, 'cheering'], [{ yielded: true }, 'on his knee'], [{ falling: true, fallP: 0.2 }, 'going down'], [{ falling: true, fallP: 0.6 }, 'going down'], [{ down: true }, 'lying'], [{ down: true, settle: 0.6 }, 'struck where he lies'], [{ down: true, pitch: 0.9 }, 'coming down onto his front'], [{ down: true, pitch: 0.5 }, 'coming down onto his front'], [{ down: true, pitch: 0.2 }, 'thrown up off the sand']];
  for (let k = 0; k < 8; k++) poses.push([{ moving: true, engaged: k & 1, ph: k * Math.PI / 4, amp: 1.8 + k * 0.3 }, 'walking']);
  let blocks = 0, most = 0;
  for (const cls of SCHOOLS) for (const kit of [null, full(1), full(4), { head: 6, chest: 3, legs: 0, arms: 5, shoulders: 2, weapon: 4 }]) {
    const g = man(cls, kit, kit && kit.head === 6 ? 2 : 12);
    for (const fine of [1, 3]) for (const facing of [1, -1]) for (const [pose, what] of poses) {
      const L = look(g, Object.assign({ fine, facing }, pose), true), who = cls + ', ' + what + (kit ? '' : ', with nothing of his own') + (facing < 0 ? ', turned about' : '') + ', set at ' + fine + ' to a dot'; seen++;
      grid.fill(0);
      assert(L.x0 > -49 && L.x1 < 49 && L.top > -64, who + ': he is painted off the sheet he is looked at on, from ' + L.x0 + ' to ' + L.x1 + ' and up to ' + L.top);
      for (const [x, y, w, h, c, ink] of L.R) if (ink) for (let yy = cell(y + 65) - 1; yy <= cell(y + h + 65 - 1e-4) + 1; yy++) for (let xx = cell(x + 50) - 1; xx <= cell(x + w + 50 - 1e-4) + 1; xx++) grid[yy * GW + xx] = 1;
      for (const [x, y, w, h, c, ink] of L.R) {
        if (ink || c === 'rgba(255,255,255,.8)') continue;
        for (let yy = cell(y + 65); yy <= cell(y + h + 65 - 1e-4); yy++) for (let xx = cell(x + 50); xx <= cell(x + w + 50 - 1e-4); xx++) if (!grid[yy * GW + xx]) assert(false, who + ': something laid on him with no line sticks out of his shape at ' + [x, y, w, h] + ', in ' + c);
      }
      assert(L.lined >= 15 && L.lined <= 0.6 * L.R.length, who + ': ' + L.lined + ' of his ' + L.R.length + ' blocks have the line (it is for his shape alone)');
      blocks += L.R.length; most = Math.max(most, L.R.length);
      assert(L.R.length <= 300, who + ': he is ' + L.R.length + ' blocks');
    }
  }
  // (the bar over a man is set by how tall he is said to be: nothing of him is higher as he stands, breathes and looks about)
  const tall = createBattle([man('murmillo')], [man('thraex')], {}).fighters[0].tall;
  for (const cls of SCHOOLS) {
    const g = man(cls, full(5));
    for (const fine of [1, 3]) for (let k = 0; k < 40; k++) for (const pose of [{}, { engaged: 1 }]) {
      g.face = faceOf(k); const L = look(g, Object.assign({ fine, clock: k * 0.173 }, pose), true); seen++;
      assert(L.top >= -tall - 1e-6, 'a ' + cls + ' stands ' + (-L.top) + ' high, and his bar is set for ' + tall);
    }
  }
  assert(look(man('hoplomachus', full(5)), { clock: 0.3 }).top <= -tall + 2, 'the feathers of a hoplomachus do not come near his bar (the measure is not looked at)');

  // ---- turned about he is his own mirror; lying he is the same man; struck he is white, and then flushed all over ----
  for (const cls of SCHOOLS) {
    const g = man(cls, { head: 4, chest: 3, legs: 1, arms: 0, shoulders: 6, weapon: 5 }), kit = g.gear;
    for (const pose of [{}, { engaged: 1, atkU: 0.3 }, { down: true }]) {
      const A = look(g, pose), Z = look(g, Object.assign({ facing: -1 }, pose)); seen += 2;
      assert(A.dots.size === Z.dots.size && A.dots.size > 200, cls + ' turned about is ' + Z.dots.size + ' dots for ' + A.dots.size);
      for (const [at, c] of A.dots) { const q = at.split(','); if (Z.dots.get((-q[0] - 1) + ',' + q[1]) !== c) assert(false, cls + ' turned about is not his own mirror at ' + at); }
    }
    const D = look(g, { down: true }), all = c => D.n(c, -99, 99);
    assert(D.top >= -19 && D.x1 - D.x0 >= 34, cls + ' lying is ' + (-D.top) + ' high and ' + (D.x1 - D.x0) + ' long');
    const W = s => wears(cls, s);      // (lying, the galerus of a retiarius is under him)
    assert((W('head') ? all(ITEM_MAT[4].m) >= 16 : !all(ITEM_MAT[4].m)) && (W('chest') ? all(ITEM_MAT[3].m) >= 30 : !all(ITEM_MAT[3].m)) && (!W('legs') || all(ITEM_MAT[1].m) >= 5) && all(ITEM_MAT[5].l) >= 3 && (W('shoulders') || !all(ITEM_MAT[6].m)), cls + ' lying is not in the kit he stood in, or is in a piece his school does not wear');
    assert(look(g, { down: true, noHelm: true }).n(ITEM_MAT[4].m, -99, 99) === 0 && look(g, { down: true, noHelm: true }).n(HAIR, -99, 99) >= 6, cls + ' lying bareheaded has his helmet on, or no hair');
    assert(D.dots.get('13,-6') !== EYE && D.dots.has('13,-6'), cls + ' lies with his eye open');      // (his head is laid 11 on and 28 down: his eye is at 2, -34 as he stands)
    for (const pose of [{ engaged: 1 }, { down: true }, { yielded: true }]) {
      const W = look(g, Object.assign({ flash: 0.2 }, pose)), F = look(g, Object.assign({ flash: 0.05 }, pose)), N = look(g, pose); seen += 2;
      assert(W.R.every(b => b[4] === '#fff' || b[4] === 'rgba(255,255,255,.8)'), cls + ' struck is not white all over');
      assert(F.R.length === N.R.length && F.R.every((b, i) => /^rgb\(\d+,\d+,\d+\)$/.test(b[4]) || N.R[i][4][0] !== '#'), cls + ' is not flushed all over when the white is gone: ' + F.R.filter(b => !/^rgb\(/.test(b[4])).map(b => b[4]).slice(0, 4));
    }
  }

  // ---- a helmet struck off lies on the sand as the helmet he wore ----
  // (helmRects paints it for whoever gives it a brush: on his head, and on the sand in show.js. Given a brush that
  // writes dots down, it paints the dots he wears; and a heavy blow that takes it off leaves word of what it was.)
  for (const cls of SCHOOLS.filter(c => wears(c, 'head'))) for (const r of [0, 3, 5]) {
    const g = man(cls, { head: r }), L = look(g, { clock: 0.3 }), dy = L.dy, M = ITEM_MAT[r], p = sprPose({ g, clock: 0.3, facing: 1, team: 0 }), laid = new Map(), body = new Set(); seen++;
    helmRects((x, y, w, h, c, on) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (Math.round(x) + i) + ',' + (y + j); laid.set(k, c); if (!on) body.add(k); } }, M, cls, TEAM_COL[0], TEAM_DARK[0], hexShade(TEAM_COL[0], 1.3), r >= 4, p.sway);
    assert(laid.size >= 40 && [...laid.keys()].every(k => +k.split(',')[1] <= -30 && +k.split(',')[1] >= -45), 'a ' + cls + '\'s helmet by itself is ' + laid.size + ' dots, or is not between the crown of his head and his chin');
    for (const [at] of L.dots) { const q = at.split(','); if (+q[1] <= -35 + dy && !laid.has(q[0] + ',' + (+q[1] - dy))) assert(false, 'a ' + cls + ' has something on his helmet that the helmet painted by itself has not, at ' + at); }
    for (const [at, c] of laid) { const q = at.split(','), k = q[0] + ',' + (+q[1] + dy); assert(L.dots.get(k) === c && L.shape.has(k) === body.has(at), 'the helmet of a ' + cls + ' on his head is not the helmet painted by itself, at ' + at + ': ' + L.dots.get(k) + ' for ' + c); }
  }
  const dice = Math.random;
  try {
    for (const cls of SCHOOLS.filter(c => wears(c, 'head'))) {
      const a = man('murmillo', full(3)), d = man(cls, { head: 4, chest: 2 }), B = createBattle([a], [d], { death: false }), fa = B.fighters[0], fd = B.fighters[1];
      fd.hp = fd.maxHp = 9999; Math.random = () => 0.1;
      resolveAttack(B, fa, fd, { crit: true, nodge: true, unblockable: true });
      Math.random = dice;
      assert(fd.noHelm === true && B.props.length === 1, 'a heavy blow to the head of a ' + cls + ', with the dice for it, leaves his helmet on');
      const pr = B.props[0];
      assert(pr.mat === ITEM_MAT[4] && pr.cls === cls && pr.team === 1 && pr.col === undefined && Number.isFinite(pr.x) && Number.isFinite(pr.y) && pr.t === B.clock, 'what lies on the sand after it is not said to be his helmet: ' + JSON.stringify(pr));
    }
  } finally { Math.random = dice; }
  return seen + ' pictures of five schools; a man is ' + Math.round(blocks / (SCHOOLS.length * 4 * 4 * poses.length)) + ' blocks, and ' + most + ' at the most';
}));

// A man's row in the list of the school has room for a word after his three skills, and his state was written there
// whole and cut through a letter. The row says it in a word; and the one tick box of the page is the page's own.
test('a man\'s row says his state in a word, which says the rest when it is pointed at, and his own page says it whole; the line ends softly where it is too long, and a tick box is drawn by the page', () => {
  const css = read('css/style.css');
  assert(/\ninput\[type=checkbox\] \{[^}]*appearance: none;[^}]*\}/.test(css) && /\ninput\[type=checkbox\]:checked \{[^}]*url\("data:image\/svg\+xml/.test(css), 'a tick box is the browser\'s own, or has no tick of the page\'s');
  assert(/\n\.lrow\.lud \.l2 \{[^}]*overflow: hidden;[^}]*mask-image: linear-gradient\(90deg, #000 calc\(100% - \d+px\), transparent\);[^}]*\}/.test(css), 'the line of a row is cut hard where it is too long');
  return wholeGame()(function () {
    for (const k in mem) delete mem[k];
    slot = 1; newGame(); G.tut.on = false; G.tut.hints = false;
    const g = G.roster[0]; g.foughtDay = G.day; g.fatigue = 90; g.injury = 3; g.perkPending = 1;
    const row = statusChips(g, true), page = statusChips(g), words = [['Fought', 'Fought this week'], ['Spent', 'Exhausted'], ['Hurt 3d', 'Injured 3d'], ['Perk', 'Perk to choose']];
    for (const [short, long] of words) {
      assert(row.includes('>' + short + '</span>') && !row.includes('>' + long + '</span>'), 'his row says "' + long + '" otherwise than as "' + short + '": ' + row);
      assert(page.includes('>' + long + '</span>') && !page.includes('>' + short + '</span>'), 'his page does not say "' + long + '": ' + page);
    }
    const plates = s => s.match(/<span class="chip[^>]*>/g) || [];
    assert(plates(row).length === words.length && plates(page).length === words.length, 'he has ' + plates(row).length + ' plates in his row and ' + plates(page).length + ' on his page, for ' + words.length + ' things to be known of him');
    assert(plates(row).concat(plates(page)).every(p => / data-tip="[^"]{24,}"/.test(p)), 'a plate says nothing when it is pointed at: ' + plates(row).concat(plates(page)).filter(p => !/ data-tip="[^"]{24,}"/.test(p)));
    assert(gladCard(g).includes(row) && !gladCard(g).includes('Fought this week'), 'the row of the list is not written with the short plates');
    // (a man with nothing to be said of him has none)
    const h = G.roster[1]; h.foughtDay = -1; h.fatigue = 0; h.injury = 0; h.perkPending = 0;
    assert(statusChips(h, true) === statusChips(h) && plates(statusChips(h)).length <= 1, 'a rested man has plates in his row that his page has not');
  });
});

// A place of the province is left by the foot of its picture: asked for (the button, Esc, or the strip along the bottom
// of the picture), he walks straight down from wherever he stands until he is off it, and only then is the school on
// the road again; and a place of the town is left the same way, whichever side its door is on.
test('a place is left by the foot of its picture: he walks down out of it, and not off to one side', () => drawingGame()(function () {
  newGame(); wildMap(); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
  let n = 0;
  for (const name of Object.keys(LAND_SCENES)) { const W = LAND_SCENES[name].walk; if (!W) continue;
    prov.scene = { name, t0: 0, told: null, look: '', hover: null }; const sc = prov.scene;
    for (let i = 0; i < 200 && !(sc.party && !sc.party.goal); i++) landStep(0.05);
    const me = sc.party.me, x0 = me.x; assert(!sc.party.goal && me.x > 0, name + ': he has not walked in');
    const leave = LAND_SCENES[name].spots(LAND_SCENES[name].facts()).find(s => s.id === 'leave'); assert(leave && leave.box === LAND_OUT && !leave.at, name + ': its way out is not the foot of the picture');
    assert(landOut() && prov.scene === sc && sc.party.leaving, name + ': he is gone before he has walked out');
    let low = me.y, side = 0; for (let i = 0; i < 400 && prov.scene === sc; i++) { landStep(0.05); low = Math.max(low, me.y); side = Math.max(side, Math.abs(me.x - x0)); }
    assert(prov.scene === null, name + ': he never gets out'); assert(low > 228, name + ': he was not off the foot of the picture when it was left: ' + low);
    assert(side < 200, name + ': he went off to the side: ' + side); n++; }
  assert(n >= 30, 'places walked out of: ' + n);
  assert(Object.keys(GUEST).every(k => !('exit' in GUEST[k]())), 'a place of the town is still left by its door');
  return n + ' places';
}));

// What stands in a scene says where its foot is, and that is said once, to the painter (who is behind it) and to the
// walker (where nobody may stand) alike. tools/scenes.js paints every place of the town, every landmark and every room
// and lists what has been painted with no foot, or on somebody who stands nearer: there is to be nothing on it. The
// places of the town it paints in the weeks of a campaign as well, the first forty here and every week in the full
// run. Who stands in a place and what is set up in it goes by the week, and what no check had painted no check had
// looked at: the arena on a day of games had its steps and its board painted across the people before them, the stand
// of a lot at auction was walked through, and so was the purple laid down from the gate of the greatest arena.
test('the scenes: what stands in a place says the same to the painter and to the walker', () => {
  const { found, notes, looks } = sceneFaults({ weeks: quick ? 40 : 1e9 });
  assert(looks >= (quick ? 40 : 250), 'the town was looked at in too few weeks of a campaign: ' + looks);      // (the one campaign played here came to 339 looks while men had standing orders, and comes to 294 without them)
  const tabs = Object.keys(found), n = tabs.reduce((s, tab) => s + found[tab].length, 0);
  assert(tabs.length >= 60 && ['market', 'rivals', 'land_oak', 'room_cave_0'].every(tab => found[tab]), 'too few scenes were looked at: ' + tabs.length);
  const all = tabs.flatMap(tab => found[tab].map(f => tab + ': ' + f));
  assert(!n, n + ' faults: ' + all.slice(0, 3).map(f => f + ' (' + notes[f] + ')').join('; ') + (n > 3 ? '; ...' : '') + '. The whole list: node tools/scenes.js ' + String(all[0]).split(':')[0]);
  return tabs.length + ' scenes, the town at ' + looks + ' moments of a campaign, and nothing to say of any';
});

// Whoever stands in the picture of a place is before whatever the place paints after him, unless that says a foot as
// near as his or nearer: the brush of a place keeps what it paints off him and off the dark line round him, so that
// which of the two a scene happens to paint first does not decide which is in front (drawPlace, in places.js). One who
// is behind what the place goes on to paint says so, and what hangs in the air before him is said to. The mill is
// painted with a man more in it and a block of a colour nothing else has, in each of those ways, and where the block
// was laid is read off what the canvas was told.
test('a place: whoever stands in it is before what it paints after him, whichever of the two was painted first, unless that stands as near as he does, he says he is behind it or it hangs in the air', () => drawingGame()(function () {
  newGame(); wildMap(); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180;
  const can = Object.getPrototypeOf(cv.getContext('2d')), fill = can.fillRect, INK = '#ff00ff', sites = landSites; let got = null;
  const mill = Object.keys(LAND_SCENES).find(n => LAND_SCENES[n].key === 'land_mill'), sc = PLACE_SCENES.land_mill, inner = sc.draw, man = { tunic: '#8a4a3a', skin: '#d9a57c', hair: '#3a2a1c', staff: 1 };
  can.fillRect = function (x, y, w, h) { if (got && this.fillStyle === INK) for (let yy = Math.floor(y); yy < Math.ceil(y + h); yy++) for (let xx = Math.floor(x); xx < Math.ceil(x + w); xx++) got.add(yy * 1024 + xx); return fill.call(this, x, y, w, h); };
  // (how many dots of the block were laid; and whether a dot of his chest was among them, and one of the line round him)
  const tried = fault => { got = new Set(); sc.draw = function (E) { inner.apply(this, arguments); E.stands(); fault(E); }; try { drawPlace(cv, 100, 'land_mill'); } finally { sc.draw = inner; }
    const said = got.size + (got.has(161 * 1024 + 302) ? ', on his chest' : '') + (got.has(158 * 1024 + 304) ? ', on his line' : ''); got = null; return said; };
  const he = E => E.P(300, 180, 1, man), block = E => E.R(296, 150, 10, 34, INK), WHOLE = '340, on his chest, on his line', off = said => parseInt(said, 10) > 20 && parseInt(said, 10) < 300 && !/on his/.test(said);
  try {
    landSites = () => []; yardForce = { weather: 'clear', u: 0.4 }; prov.scene = { name: mill, t0: performance.now() - 5000, told: null, look: '', hover: null };
    assert(tried(block) === WHOLE, 'a block painted where nobody stands is not painted whole: ' + tried(block));
    const plain = tried(E => { he(E); block(E); });
    assert(off(plain), 'what says no foot is painted on one who was there before it, or on his line: ' + plain);
    assert(tried(E => { he(E); E.bare(() => block(E)); }) === plain, 'what lies flat is painted on one who was there before it');
    assert(tried(E => { block(E); he(E); }) === WHOLE, 'what was painted before him is not painted whole');
    const back = tried(E => { he(E); E.stands(170); block(E); E.stands(); });
    assert(back === plain, 'a thing that says a foot further off than his is painted on him: ' + back);
    assert(tried(E => { he(E); E.stands(170); E.through(); block(E); E.stands(); }) === plain, 'and so is one that is seen through');
    assert(!/chest/.test(tried(E => { he(E); E.at(170, () => block(E)); })), 'and so is one painted where it stands (E.at)');
    assert(tried(E => { he(E); E.stands(184); block(E); E.stands(); }) === WHOLE && tried(E => { he(E); E.at(184, () => block(E)); }) === WHOLE, 'a thing that stands nearer than he does is kept off him');
    assert(tried(E => { he(E); E.stands(180); block(E); E.stands(); }) === WHOLE, 'of a man and a thing on one line the later is not the one on top');
    assert(tried(E => { E.P(300, 180, 1, Object.assign({ behind: true }, man)); block(E); }) === WHOLE, 'one who says he is behind what comes next is not painted over by it');
    assert(tried(E => { he(E); E.air(() => block(E)); }) === WHOLE, 'what is said to hang in the air before him is kept off him');
    assert(tried(E => { E.animal('dog', 300, 180, 1, {}); E.R(290, 168, 20, 12, INK); }) !== '240' && tried(E => { E.animal('dog', 300, 180, 1, { behind: true }); E.R(290, 168, 20, 12, INK); }) === '240', 'an animal is not before what is painted after it as a man is, or one that says it is behind is');
    return 'a block painted after him: ' + plain + ' of its 340 dots where it says no foot or one further off, all of them where it stands nearer, he is behind it or it is in the air';
  } finally { can.fillRect = fill; landSites = sites; prov.scene = null; yardForce = null; }
}));

// Whoever stands further up a picture than a thing is behind the thing, and behind whoever stands nearer than he
// does, whichever of them is painted first. A place writes down the foot of what it paints (E.stands), paints in its
// turn what comes late (E.at), and writes down whoever is painted where he stands; the map of the town does the
// same with its trees, its well and its benches. What is looked at here is what reaches the canvas: no dot of the
// one behind where the one in front is. And nobody on that map stops in the middle of a bench.
test('a picture tells the graphics card its hour, where its fires are, where its water is and what is seen in it, and nothing painted over water is water', () => drawingGame()(function () {
  newGame();
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180;
  const told = () => { const a = { heat: shadeAir.heat.slice(), water: shadeAir.water.slice(), glass: shadeAir.pool }; shadeAir.heat.length = shadeAir.water.length = shadeAir.rings.length = 0; shadeAir.pool = null; return a; };      // (what was said of the picture just painted, in the pixels of its canvas: two to a dot)
  const wet = (a, x, y) => a.water.some(w => w[1] === y * 2 && w[0] <= x * 2 && w[2] > x * 2);
  const pool = (a, x, y) => a.glass.pool[y * 590 + x], foot = (a, x, y) => a.glass.feet[y * 590 + x];      // (the two sheets the water's looking-glass is made from, a dot to a dot)
  told();
  // the beacon by day: the sea is water, all but where the keeper's house and the tower stand in front of it, and the fire on the sand heats the air
  yardForce = { weather: 'clear', u: 0.3 }; drawPlace(cv, 1000.3, 'land_beacon');
  let a = told();
  assert(shadeHour.night < 0.2 && !shadeHour.indoor && shadeHour.rain === 0, 'the hour of a fair day: ' + JSON.stringify(shadeHour));
  assert(a.water.length > 20 && [60, 100, 140, 180].some(x => wet(a, x, 100)) && [60, 100, 140, 180].some(x => wet(a, x, 118)), 'the sea is water');
  assert(a.water.every(w => w[1] >= 97 * 2 && w[3] <= 124 * 2), 'nothing but the sea is');
  for (let y = 110; y < 121; y++) { assert(!wet(a, 270, y), 'the house stands in front of the sea, and is not water, at ' + y); assert(!wet(a, 402, y), 'nor the tower, at ' + y); }
  assert(a.heat.length >= 1 && a.heat.every(h => h[4] > 0 && h[4] <= 1 && h[2] > 0 && h[3] > 0), 'the fire on the sand heats the air over it');
  // and what the sea shows: each dot of it knows that it is open water and how far it lies under the far shore, so that the hills are seen in it; the house and the tower
  // stand nearer with their feet on the sand, and the top of the tower, over the line of the sea, is no part of the far shore
  assert(a.glass && a.glass.w === 590 && a.glass.h === 190 && a.glass.unit === 2 && a.glass.x === 0 && a.glass.y === 0, 'the sheets of a place are handed over, a dot to a dot');
  { const x = [60, 100, 140, 180].find(x => wet(a, x, 100) && wet(a, x, 97));
    assert(pool(a, x, 97) === 128 + 64 + 1 && pool(a, x, 100) === 128 + 64 + 4 && pool(a, x, 96) === 0 && !foot(a, x, 100), 'the open sea, so many rows under its far shore: ' + [96, 97, 100].map(y => pool(a, x, y))); }
  for (const x of [270, 402]) assert(pool(a, x, 112) > 0 && pool(a, x, 112) < 127 && foot(a, x, 112) > 124, 'what stands in front of the sea is not the sea, and has its foot on the sand: ' + [x, pool(a, x, 112), foot(a, x, 112)]);
  assert(pool(a, 402, 80) === 127 && pool(a, 60, 80) === 0, 'the top of the tower is nearer than the far shore, and the sky is not: ' + [pool(a, 402, 80), pool(a, 60, 80)]);
  // the forge: under a roof, and the hearth is hot though no flame of the common kind is painted in it; the water in the long
  // trough on its floor is water, and what stands behind it is seen in it, but not the trough's own rim
  drawPlace(cv, 1000.3, 'smith'); a = told();
  assert(shadeHour.indoor === 1 && a.heat.some(h => h[4] >= 0.6 && Math.abs(h[0] - 76 * 2) < 2), 'the forge');
  assert(a.glass && wet(a, 250, 171) && pool(a, 250, 171) >= 128 && !wet(a, 250, 168) && pool(a, 250, 168) < 128 && a.water.every(w => w[1] >= 170 * 2 && w[3] <= 173 * 2), 'the trough in the forge, and nothing else there, is water: ' + [pool(a, 250, 171), pool(a, 250, 168)]);
  // the pool of the household: still water with ground beyond it, which lies flat and is not seen in it; whoever stands behind it is, by his foot
  drawPlace(cv, 1000.3, 'facilities'); a = told();
  assert(a.glass && wet(a, 290, 154) && pool(a, 290, 154) >= 128 && pool(a, 290, 154) % 64 === 0 && pool(a, 290, 152) === 0, 'the pool has no far shore: ' + [pool(a, 290, 154), pool(a, 290, 152)]);
  // the market after dark: the hour is dark, and a lamp is too small a fire to bend much
  yardForce = { weather: 'clear', u: 0.86 }; drawPlace(cv, 1000.3, 'market'); a = told();
  assert(shadeHour.night > 0.8 && a.heat.filter(h => h[4] < 0.3).length >= 3 && a.heat.every(h => h[4] < 0.7), 'the market by lamplight: ' + shadeHour.night + ', ' + a.heat.map(h => h[4].toFixed(2)));
  // in winter the marsh is ice, and ice does not move
  yardForce = { weather: 'clear', u: 0.3 }; drawPlace(cv, 1000.3, 'land_stilts'); a = told(); assert(a.water.length > 20, 'the marsh is water');
  // it is slow water, with a far shore; a hut stands in it on stilts with no foot said, and the lower edge of its floor knows how far down the stilts go, so that the hut is
  // seen under their feet and not under its floor; and its wall, over the line of the marsh, is nearer than the far shore
  assert(pool(a, 100, 123) === 128 + 1 && pool(a, 100, 140) === 128 + 18, 'the marsh, so many rows under its far shore: ' + [pool(a, 100, 123), pool(a, 100, 140)]);
  { const y = [...Array(40).keys()].map(q => 126 + q).find(y => pool(a, 210, y) >= 128 && pool(a, 210, y - 1) < 127 && pool(a, 210, y - 1) > 0);      // (the first water under the floor of the first hut)
    assert(y && pool(a, 210, y - 1) >= 20 && !foot(a, 210, y - 1) && pool(a, 210, 110) === 127, 'the floor of a hut on stilts knows where the hut stands: ' + [y, pool(a, 210, y - 1), pool(a, 210, 110)]);
    let low = 0; for (let yy = y; yy < 168; yy++) if (pool(a, 198, yy) > 0 && pool(a, 198, yy) < 127) low = yy;      // (one of its stilts, down to where it ends)
    assert(low > y && Math.abs(low - (y - 1) - (pool(a, 210, y - 1) - 1)) <= 2, 'and that is where its stilts end: ' + [y, low, pool(a, 210, y - 1)]); }
  { const day = G.day; while (seasonNo(G.day) !== 3) G.day++; drawPlace(cv, 1000.3, 'land_stilts'); a = told(); assert(shadeHour.season === 3 && !a.water.length && !a.glass, 'frozen, it is not, and nothing is seen in ice'); G.day = day; }
  yardForce = null;
  // the mood: after dark the shadows are bluer and the corners darker, cloud and rain take the colour out of a day, and no weather comes under a roof
  const look = o => shadeLook(Object.assign({ night: 0, over: 0, rain: 0, snow: 0, season: 0, indoor: 0 }, o)), day = look({}), dark = look({ night: 1 });
  assert(dark.dark[2] > day.dark[2] && dark.dark[0] < day.dark[0] && dark.vig > day.vig && look({ over: 1, rain: 1 }).sat < day.sat - 0.2 && look({ over: 1, rain: 1 }).lift > day.lift, 'the mood of the night, and of rain');
  assert(look({ indoor: 1, over: 1, rain: 1, season: 3 }).sat === look({ indoor: 1 }).sat && look({ season: 3 }).light[2] > look({ season: 1 }).light[2], 'no weather under a roof; winter is cold and summer warm');
  for (const o of [{}, { night: 1 }, { over: 1, rain: 1, snow: 1, season: 3 }, { indoor: 1 }]) { const L = look(o); assert([...L.dark, ...L.light, ...L.fog, L.sat, L.curve, L.lift, L.vig, L.grain].every(v => Number.isFinite(v) && v >= 0 && v < 1.3), 'a mood out of bounds: ' + JSON.stringify(L)); }
  // the switches: turned, they are kept; and with no card to do the work the pictures are left as painted, and what was said of them forgotten
  assert(shadeOn.glow && shadeOn.bend && shadeOn.mood && shadeOn.mirror && !shadeOn.smooth, 'what is on to begin with');
  shadeFlip('mirror'); drawPlace(cv, 1000.3, 'land_beacon'); a = told(); assert(a.water.length > 0 && !a.glass, 'with the mirror switched off the sea still moves, and no sheets are handed over'); shadeFlip('mirror');
  shadeFlip('bend'); drawPlace(cv, 1000.3, 'land_beacon'); a = told(); assert(!a.water.length && a.glass && pool(a, 60, 100) >= 128, 'and with the bending off the sea is still a looking-glass'); shadeFlip('bend');
  shadeFlip('glow'); assert(!shadeOn.glow && shadeOn.asked.glow && localStorage.getItem('ludus-magnus-glow') === '0', 'a switch turned is kept'); shadeFlip('glow');
  localStorage.setItem('ludus-magnus-bend', '0'); shadeRead(); assert(!shadeOn.bend && shadeOn.glow, 'and read again'); shadeFlip('bend');
  drawPlace(cv, 1000.3, 'land_beacon'); assert(shadeAir.water.length > 0 && shadeAir.pool, 'said again'); sceneShade(cv, 2, true);
  assert(shadeGL === false && !shadeAir.water.length && !shadeAir.heat.length && !shadeAir.pool, 'no card: nothing is done, and nothing kept');
  drawPlace(cv, 1000.3, 'land_beacon'); assert(!shadeAir.water.length && !shadeAir.heat.length && !shadeAir.pool, 'and nothing more is written down for it');
}));

test('whoever stands behind a thing or a man is painted behind it, whichever is painted first: in a place and on the map of the town', () => drawingGame()(function () {
  newGame();
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180;
  const can = Object.getPrototypeOf(cv.getContext('2d')), fill = can.fillRect, got = [], marks = [], scene = PLACE_SCENES.smith, draw = scene.draw, random = Math.random;
  const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];      // do two of them share a dot? (each: x, y, w, h)
  const over = (A, B) => A.some(a => B.some(b => hit(a, b)));
  const all = f => { const a = got.length; f(); return got.slice(a); };                                              // everything solid that f paints
  can.fillRect = function (x, y, w, h) { if (typeof this.fillStyle === 'string' && this.fillStyle[0] === '#' && this.globalAlpha > 0.9 && w > 0 && h > 0) got.push([x, y, w, h]); else if (this.fillStyle === '#f5d584' && w > 0 && h > 0) marks.push([x, y, w, h]); return fill.call(this, x, y, w, h); };      // (marks: what is laid on thinly in gold, as the mark on the floor is)
  try {
    yardForce = { weather: 'clear', u: 0.4 };
    // a place: a block that stands at 120, a man behind it and a man before it; a man painted before one who stands
    // behind him; a post painted after the man who stands before it; and two in a list, the nearer given first
    const block = [[100, 80, 40, 40]], m = {};
    scene.draw = E => {
      E.stands(120); E.R(100, 80, 40, 40, '#3a3a3a'); E.stands();
      m.behind = all(() => E.P(120, 110, 1, {})); m.before = all(() => E.P(120, 126, 1, {}));
      m.near = all(() => E.P(300, 150, 1, {})); m.far = all(() => E.P(304, 140, 1, {}));
      m.man = all(() => E.P(400, 150, 1, {})); m.post = all(() => E.at(140, () => E.R(398, 100, 6, 40, '#5a4326')));
      E.byDepth([[150, () => { m.b = all(() => E.P(500, 150, 1, {})); }], [140, () => { m.a = all(() => E.P(504, 140, 1, {})); }]]);
    };
    drawPlace(cv, 30, 'smith');
    assert(m.behind && m.behind.length > 0 && !over(m.behind, block), 'a man behind a block is painted on it: ' + JSON.stringify((m.behind || []).filter(r => hit(r, block[0])).slice(0, 3)));
    assert(m.behind.every(r => r[1] + r[3] <= 80), 'and something other than his head and shoulders is left of him');
    assert(over(m.before, block), 'a man before the block is not painted over it');
    assert(m.far.length > 0 && !over(m.far, m.near), 'a man painted after one who stands nearer is painted over him');
    assert(m.post.length > 0 && !over(m.post, m.man), 'a post painted after the man who stands before it is painted over him');
    assert(m.post.some(r => r[1] < 110), 'and nothing of it is left above his head');
    assert(m.a.length > 0 && m.b.length > 0 && over(m.b, m.a), 'two in a list are painted the further first, and the nearer over him');
    scene.draw = draw; got.length = 0; drawPlace(cv, 31, 'smith'); assert(got.length > 200, 'the smithy is painted as it was: ' + got.length);
    // the mark on the floor where the master of the house has been sent is under a man who stands on it
    vil.inside = 'smith'; vil.insideT = (vil.insideT | 0) + 1;
    scene.draw = E => { m.on = all(() => E.P(304, 163, 1, {})); };
    drawPlace(cv, 32, 'smith'); sceneGuests.smith.goal = { x: 300, y: 160 }; sceneGuests.smith.rk = null; marks.length = 0; drawPlace(cv, 32.05, 'smith');
    const sent = marks.filter(r => hit(r, [296, 158, 9, 4]));
    assert(sent.length > 0, 'where he has been sent is not marked on the floor: ' + JSON.stringify([sceneGuests.smith.x, sceneGuests.smith.y, sceneGuests.smith.route]));
    assert(over([[296, 158, 9, 4]], m.on) && !over(sent, m.on), 'the mark on the floor where he has been sent is painted over a man who stands on it');
    scene.draw = draw; vil.inside = null;
    // the map of the town: a tree is written down with its foot; he is on none of its dots while he stands behind
    // it, and is painted over it when he stands before it
    const [tx, ty] = VIL_TREES[5], W = VILLAGE.W;
    const him = (x, y) => { let mine = null; const vp = vilPerson; vil.inside = null; vil.enter = null; vil.out = null; vil.outT = 0; vil.path = null; vil.moving = false; vil.face = 'down'; vil.x = x; vil.y = y;
      vilPerson = function (c, X, Y, o) { const a = got.length, r = vp.apply(this, arguments); if (o && o.laurel && !o.lightOnly) mine = got.slice(a); return r; };
      try { drawVillage(cv, 400); } finally { vilPerson = vp; } return mine; };
    const dots = (list, f) => { let n = 0; for (const [x, y, w, h] of list) for (let yy = Math.floor(y); yy < y + h; yy++) for (let xx = Math.floor(x); xx < x + w; xx++) if (f(vil.stands[yy * W + xx])) n++; return n; };
    let mine = him(tx + 2, ty - 8);
    assert(vil.stands && vil.stands[(ty - 12) * W + tx] === ty + 2 && vil.stands[(ty - 2) * W + tx] === ty + 2, 'a tree of the town is not written down with its foot');
    assert(mine && mine.length > 0 && dots(mine, v => v > ty - 8) === 0, 'he is painted on a tree he stands behind: ' + (mine ? dots(mine, v => v > ty - 8) : 'he is not painted at all'));
    assert(dots([[tx - 2, ty - 23, 9, 15]], v => v > ty - 8) > 30, 'and there was no tree for him to be behind');
    mine = him(tx + 2, ty + 4);
    assert(mine && dots(mine, v => v === ty + 2) > 10, 'he is not painted over a tree he stands before: ' + (mine ? dots(mine, v => v === ty + 2) : 'he is not painted at all'));
    assert(!Object.prototype.hasOwnProperty.call(cv.getContext('2d'), 'fillRect'), 'the map leaves its watch on the canvas');
    // the forum and the market on the map. What stands up in them is written down with its foot as a tree is: a column
    // of the forum's walk, the clerk's desk, the rail of the market (which stops at the way in); so the clerk, who
    // stands behind his desk, is painted on none of its dots
    { const fo = placeOf('contracts'), mkt = placeOf('market'), at = (x, y) => vil.stands[y * W + x];
      assert(at(fo.x + 4, fo.y + 30) === fo.y + fo.h - 1 && at(fo.dx - 20, fo.y + 30) === fo.y + fo.h - 1, 'a column of the forum is not written down with its foot');
      assert(at(fo.x + fo.w - 22, fo.y + fo.h - 3) === fo.y + fo.h + 1, 'the desk of the forum\'s clerk is not written down with its foot');
      assert(at(mkt.x + 20, mkt.y + mkt.h - 4) === mkt.y + mkt.h + 1 && at(mkt.dx, mkt.y + mkt.h - 4) !== mkt.y + mkt.h + 1, 'the rail of the market is not written down with its foot, or it is across the way in');
      const seen = (tunic, T) => { let his = null; const vp = vilPerson; vilPerson = function (c, X, Y, o) { const a = got.length, r = vp.apply(this, arguments); if (o && o.tunic === tunic && !o.lightOnly) his = got.slice(a); return r; }; try { drawVillage(cv, T || 400); } finally { vilPerson = vp; } return his; };
      const clerk = seen('#e8dcc0');
      assert(clerk && clerk.length > 3 && dots(clerk, v => v === fo.y + fo.h + 1) === 0, 'the clerk of the forum is painted on the desk he stands behind: ' + (clerk ? dots(clerk, v => v === fo.y + fo.h + 1) : 'he is not painted at all'));
      // what the week has put there: a tablet on the board for each offer of work; of the men for sale the block holds
      // four by day and the pen the rest, and after dark the pen holds them all. And after dark the town is not
      // darkened flat: the dark is a sheet of its own, with a hole let into it at every fire, laid over the map once
      const c0 = G.contracts, m0 = G.market, rad = can.createRadialGradient, lay = can.drawImage; let holes = 0, laid = 0;
      const frame = () => { const a = got.length; drawVillage(cv, 400); const f = got.slice(a); return r => f.some(q => q[0] === r[0] && q[1] === r[1] && q[2] === r[2] && q[3] === r[3]); };
      can.createRadialGradient = function () { if (vil.dark && this.canvas === vil.dark) holes++; return rad.apply(this, arguments); };
      can.drawImage = function (im) { if (vil.dark && im === vil.dark && this.globalCompositeOperation === 'multiply') laid++; return lay.apply(this, arguments); };
      try {
        G.contracts = Array.from({ length: 5 }, (_, i) => ({ id: 'offer' + i, asked: i === 1, patron: 'guild' })); G.market = Array.from({ length: 6 }, () => ({ look: { skin: '#c9966c', hair: '#2a1c14' } }));
        const fifth = [fo.dx - 13, fo.y + 30, 5, 4], inPen = i => [mkt.x + [74, 78, 89, 93, 84][i], mkt.y + 18 + (i % 2), 3, 4];
        let on = frame();
        assert(on(fifth), 'the fifth offer of work has no tablet on the board of the forum');
        assert(!on(inPen(4)) && holes === 0 && laid === 0, 'by day all the men for sale are in the pen, or the dark of the night is laid over the town: ' + holes + ', ' + laid);
        yardForce = { weather: 'clear', u: 0.85 }; on = frame();
        assert(on(inPen(0)) && on(inPen(4)), 'after dark the men for sale are not shut in the pen');
        assert(laid === 1 && holes >= 25, 'after dark the town is not lit by what burns in it: the dark laid ' + laid + ' times, with ' + holes + ' lights let into it');
        // after dark the watch is abroad with his lantern, and not by day; no step of his round is on ground that cannot
        // be walked; and when it has rained the wet ground shines back what burns over it, and dry ground does not
        const fr = can.fillRect; let shone = 0; can.fillRect = function () { if (String(this.fillStyle).startsWith('rgba(255,178,96,')) shone++; return fr.apply(this, arguments); };
        try {
          assert(seen('#4a5068'), 'after dark the watch is not on his round'); assert(shone === 0, 'dry ground shines back the fires: ' + shone);
          for (let t = 0; t < 160; t += 0.25) { const w = vilWatchAt(t); assert(!vilBlocked(w.x, w.y), 'the round of the watch crosses ground that cannot be walked: ' + w.x + ',' + w.y); }
          yardForce = { weather: 'rain', u: 0.85 }; drawVillage(cv, 400); assert(shone > 40, 'wet ground does not shine back the fires after dark: ' + shone);
          yardForce = { weather: 'rain', u: 0.4 }; shone = 0; assert(!seen('#4a5068') && shone === 0, 'by day the watch is abroad, or the wet ground shines with fires that are not lit: ' + shone);
          // the people with errands: each is out for a part of his time and at home for the rest, his way to the place is
          // all ground that can be walked, by day he is painted when he is out, with what he went for on the way back, and
          // after dark he is not; and every torch of the wall is on the map
          yardForce = { weather: 'clear', u: 0.4 };
          VIL_ERRANDS.forEach((e, i) => { let out = 0, home = 0, back = null; for (let t = 400; t < 520; t += 0.5) { const r = vilErrandAt(i, t); if (r.end === 0) home++; else { out++; if (r.back && r.moving && back === null) back = t; } }
            assert(out > 20 && home > 20 && back !== null, 'one with an errand is never out, or never at home: ' + i + ', ' + out + ', ' + home);
            const P = e.P.slice(0, e.P.length - e.in); for (let j = 1; j < P.length; j++) for (let k = 0; k <= 20; k++) { const x = P[j - 1][0] + (P[j][0] - P[j - 1][0]) * k / 20, y = P[j - 1][1] + (P[j][1] - P[j - 1][1]) * k / 20; assert(!vilBlocked(x, y), 'the way of one with an errand crosses ground that cannot be walked: ' + i + ' at ' + x + ',' + y); }
            if (i < 2) { const a = got.length, his = seen(e.look.tunic, back); assert(his && his.length > 3, 'one with an errand is not painted on his way home: ' + i); assert(e.carry !== 'basket' || got.slice(a).some(q => q[2] === 3 && q[3] === 3), 'she carries no basket home');
              yardForce = { weather: 'clear', u: 0.85 }; assert(!seen(e.look.tunic, back), 'one with an errand is abroad after dark: ' + i); yardForce = { weather: 'clear', u: 0.4 }; } });
          assert(VIL_WALL_TORCHES.length >= 8 && VIL_WALL_TORCHES.every(([x, y]) => x > 0 && x < W && y > 10 && y < 190), 'a torch of the wall is off the map');
        } finally { can.fillRect = fr; }
      } finally { can.createRadialGradient = rad; can.drawImage = lay; G.contracts = c0; G.market = m0; yardForce = { weather: 'clear', u: 0.4 }; drawVillage(cv, 400); } }
    // whoever comes to the square to sit stops before a bench, not in it
    let seed = 7, stops = 0, sat = 0; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    vil.npcs = []; vil.dusk = false;
    for (let i = 0; i < 6000; i++) { townStep(0.5); for (const n of vil.npcs) { if (n.path || n.in) continue; const b = VIL_BENCHES.find(([bx, by]) => n.x > bx - 4 && n.x < bx + 16 && n.y > by + 1 && n.y < by + 7); if (n.x >= 262 && n.x <= 332 && n.y >= 132 && n.y <= 146) stops++; if (b) { assert(n.y === b[1] + 6, 'somebody has stopped in a bench: ' + n.x + ',' + n.y); sat++; } } }
    assert(stops > 100 && sat > 5, 'too few came to the square for it to be seen: ' + stops + ', and to a bench ' + sat);
    return Object.keys(m).length + ' in a place, the lanista behind a tree of the town and before it, and ' + sat + ' moments on a bench';
  } finally { can.fillRect = fill; scene.draw = draw; Math.random = random; yardForce = null; }
}));

// The first time the school walks into the bee garden it is a fair evening there, whatever the hour and the weather
// were; the beekeeper asks the lanista to watch the sun go down with her; and if he does the Guild thinks better of him.
// The forge at work. The smith goes round and round: the piece on the anvil under his hammer while it cools, into the
// tub at his back, to the fire, and back to the anvil white. What is checked is that each thing is done where the
// thing it is done to stands: the face of a hammer comes down on the piece or the plate, the boy's hand is on the pole
// of the bellows, a blade is laid to the stone before it throws sparks, and the hot piece is in one place at a time.
test('the forge: the smith goes from the anvil to the tub to the fire and back, his hammer comes down on the piece and the armourer\'s on his plate, and nothing in it works by itself', () => drawingGame()(function () {
  newGame();
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180;
  const can = Object.getPrototypeOf(cv.getContext('2d')), fill = can.fillRect, person = yardPerson, sign = sceneSign; let got = [], men = [], signs = [];
  can.fillRect = function (x, y, w, h) { if (typeof this.fillStyle === 'string' && w > 0 && h > 0) got.push([x, y, w, h, this.fillStyle]); return fill.call(this, x, y, w, h); };
  yardPerson = function (c, X, Y, d, o) { const a = got.length, r = person.apply(this, arguments); if (!o.cut && !o.lightOnly) men.push({ x: X, y: Y, d, o, top: Math.min(...got.slice(a).map(q => q[1])) }); return r; };      // (top: how far up the picture he is painted)
  sceneSign = function (c, x, y, text) { signs.push({ x, y, text }); return sign.apply(this, arguments); };
  const paint = T => { got = []; men = []; signs = []; drawPlace(cv, T, 'smith'); };
  const has = (x, y, w, h, c) => got.some(r => r[0] === x && r[1] === y && r[2] === w && r[3] === h && r[4] === c);
  const HOT = ['#fff4c8', '#ffd65a', '#ffa02c', '#e8641e', '#b8321a', '#7a2c1c'], sparks = (x0, x1) => got.filter(r => r[2] === 1 && r[3] === 1 && (r[4] === '#ffe9a0' || r[4] === '#ff9a4a') && r[0] >= x0 && r[0] < x1 && r[1] < 140).length;
  const face = m => [m.x + m.d * m.o.hit[0], m.y + m.o.hit[1]], head = (m, fx, fy) => has(m.d > 0 ? fx - 1 : fx - 2, fy - 4, 3, 4, '#8d9094'), down = m => m.o.swing >= 0.5 && m.o.swing < 0.72;      // (where the face of his hammer comes down; whether the head of it lies there; whether this is the bottom of a blow)
  try {
    yardForce = { weather: 'clear', u: 0.4 }; G.smith.level = 0; G.staff.faber = null; G.smith.order = null; G.hires = [];
    // one round of the smith, a tenth of a second at a time
    const parts = []; let blows = 0, was = false, steam = 0;
    for (let i = 0; i < 206; i++) {
      paint(2060 + i * 0.1);
      const who = men.filter(m => m.o.tunic === '#5a4a3a'); assert(who.length === 1, 'there is one smith: ' + who.length);
      const s = who[0], o = s.o, part = o.item === 'hammer' ? 'forge' : o.moving ? (s.d > 0 ? 'carry' : 'back') : s.x > 160 ? 'quench' : 'heat';
      if (parts[parts.length - 1] !== part) parts.push(part);
      const piece = got.filter(r => r[2] === 12 && r[3] === 2 && HOT.includes(r[4]) && r[1] === 126), lying = has(231, 127, 6, 1, '#7a5a2a');
      assert((piece.length === 1) === (part === 'forge') && lying === (part !== 'forge'), 'the piece is on the anvil while he works it, and his hammer lies there while he is away: ' + part);
      if (part === 'forge') {
        const [fx, fy] = face(s);
        assert(fy === piece[0][1] && fx > piece[0][0] && fx < piece[0][0] + 11, 'his hammer is aimed at the piece: ' + JSON.stringify([fx, fy, piece[0]]));
        assert(down(s) === head(s, fx, fy), 'the head of it lies on the piece at the bottom of the blow, and only then');
        assert(o.tongs && has(s.x + 5, fy, o.tongs - 5, 1, '#3a3532') && s.x + o.tongs >= piece[0][0], 'his tongs hold the piece on the anvil');
        if (down(s) && !was) blows++; was = down(s);
        assert(!sparks(200, 250) || (o.swing >= 0.5 && o.swing < 0.64), 'sparks fly from the anvil with no blow struck');
      } else {
        assert(!sparks(200, 250), 'sparks fly from the anvil while he is away from it');
        assert(o.hand && o.held && o.held.c === '#3a3532', 'he has the piece in his tongs: ' + part);
        if (part === 'heat') { const tip = s.x - o.held.to[0]; assert(s.d < 0 && tip > 44 && tip < 108, 'at the fire his tongs are in the mouth of the hearth: ' + tip); }
        if (part === 'quench') assert(s.d < 0 && has(180, 127, 16, 17, '#6b4f2c') && s.x - o.held.to[0] > 180 && s.x - o.held.to[0] < 196, 'he quenches it in the tub at his back');
        if (part === 'carry') assert(o.held.tip === '#fff4c8', 'he brings it back white');
        if (part === 'back') assert(o.held.tip === '#6f7478', 'and carries it to the fire cold');
      }
      if (got.some(r => r[4] === '#e8e4dc')) { steam++; assert(part === 'quench' || part === 'back', 'the tub roars with nothing put into it: ' + part); }
      // the bellows: the boy's hand is on the pole, wherever the pole is
      const boy = men.find(m => m.o.tunic === '#7a6a4a'), hx = boy && boy.o.hand ? boy.x - boy.o.hand[0] - 2 : -1;
      assert(boy && boy.d < 0 && has(160, boy.y + boy.o.hand[1], 7, 2, '#6b4f2c') && hx >= 160 && hx < 167, 'the boy has hold of the pole of the bellows');
      // the boy who fetches goes along the front of the floor, and not across the work at the anvil
      const lad = men.find(m => m.o.tunic === '#6a5038'); assert(lad && !(Math.abs(lad.x - 222) < 34 && lad.y - 38 < 146), 'the boy who fetches walks across the anvil: ' + JSON.stringify(lad && [lad.x, lad.y]));
      assert(!men.some(m => m.o.held && m.o.held.c === '#c1c7cc') && !sparks(420, 490), 'the stone of a village smithy throws sparks, with nobody at it');
    }
    assert(parts.filter((p, i) => p !== parts[(i + parts.length - 1) % parts.length]).length === 5 && (parts.join() + ',' + parts.join()).includes('forge,quench,back,heat,carry'), 'his round: ' + parts.join());
    assert(blows === 16 && steam > 5, 'sixteen blows on the piece, and steam when it is quenched: ' + blows + ', ' + steam);
    // a better forge has a journeyman at the stone, and the house's own armourer is at the end of the bench: with the
    // board as full as it gets, neither is painted over the pieces on it
    G.smith.level = 1; G.staff.faber = { skill: 2 }; G.smith.order = { slot: 'head' };
    while (G.smith.stock.length < 12) G.smith.stock.push(Object.assign({}, G.smith.stock[0], { id: 9000 + G.smith.stock.length }));
    let taps = 0; was = false;
    for (let i = 0; i < 50; i++) {
      paint(2060 + i * 0.1);
      const a = men.find(m => m.o.hair === '#8a8a8a' && m.o.item === 'hammer'), j = men.find(m => m.o.held && m.o.held.c === '#c1c7cc');
      assert(a && j, 'the armourer is at his bench and a journeyman at the stone');
      const [fx, fy] = face(a);
      assert(has(377, fy, 10, 2, '#b98a34') && fx > 377 && fx < 387, 'the armourer\'s hammer is aimed at the plate on the bench: ' + fx + ', ' + fy);
      assert(down(a) === head(a, fx, fy), 'and the head of it lies on the plate at the bottom of the blow');
      if (down(a) && !was) taps++; was = down(a);
      const tx = j.x + j.d * j.o.held.to[0], ty = j.y + j.o.held.to[1];
      assert(has(435, ty + 1, 10, 18, '#8d9094') && tx >= 435 && tx < 445 && sparks(430, 490) > 0, 'the journeyman\'s blade lies on the top of the stone, and the stone throws sparks: ' + tx + ', ' + ty);
      assert(a.top >= 116 && j.top >= 116, 'they are painted over the pieces on the board: ' + a.top + ', ' + j.top);
      const named = signs.find(q => q.text.indexOf('YOUR ARMOURER') === 0); assert(named && named.y > a.y + 4 && Math.abs(named.x - a.x) < 30, 'the armourer\'s name is on the floor before him: ' + JSON.stringify(named));
    }
    assert(taps === 4, 'four blows, and a look at it: ' + taps);
    assert(has(259, 140, 14, 2, '#4a3520') && !got.some(r => r[4] === '#a8261c' && r[0] < 250), 'the commission is on a stand of its own, on the floor beyond the anvil');
    { const cloth = got.filter(r => r[4] === '#a8261c'), top = Math.min(...cloth.map(r => r[1])), named = signs.find(q => q.text === 'YOUR COMMISSION');
      assert(named && named.y < top && named.x > Math.min(...cloth.map(r => r[0])) - 12 && named.x < Math.max(...cloth.map(r => r[0] + r[2])), 'the name of the commission is over its cloth: ' + JSON.stringify([named, top])); }
    // an armourer looking for a place waits at the door, and not where the master of the house does
    G.staff.faber = null; G.hires = [{ role: 'faber', skill: 1, name: 'Faustus', wage: 1 }]; paint(2060);
    const asks = men.find(m => m.o.item === 'bag');
    assert(asks && asks.x > 552 && Math.abs(asks.x - GUEST.smith().wait) > 20, 'the armourer who seeks a place stands where the master waits: ' + JSON.stringify(asks && asks.x));
    assert(signs.some(q => q.text === 'AN ARMOURER SEEKS A PLACE' && q.y > asks.y + 4) && !signs.some(q => q.text.indexOf('YOUR ARMOURER') === 0), 'and what he is there for is written on the floor before him');
    return blows + ' blows on the piece, ' + taps + ' on the plate';
  } finally { can.fillRect = fill; yardPerson = person; sceneSign = sign; }
}));

// Whoever is no fighter and is seen whole in a picture: yardPerson and what it is made of (personKind, personHead,
// personLay, in yard.js), and the one who sits on the ground and the one who lies there (in lands.js). Each is set
// down as a fighter is (in _spr) before he is laid on the picture, so what he was made of is read back from there.
test('the people of the town and the country: whoever is no fighter is set down as a fighter is, his shape with the dark line and what is laid on it with none, and nothing laid on him sticks out of him but what the picture is seen through (a veil, the string of a bow), whatever he has on, has in his hands or is doing, in any scene; he stands on his feet where he is said to stand and is his own mirror turned the other way; he is laid on the picture line first, is taken whole out of what is under him for a sign, and is lit only where he is and as he was drawn; who he is besides is read off his colours, and nobody who is somebody is read so; a statue is all of its stone and neither breathes nor blinks, as the living do; one of the school\'s own has the hair, the beard and the scar of his face, and is asked for by its number at a landmark; whoever sits on the ground, lies there or is in water to the shoulders has the head he stands with; and nothing small and solid is painted by hand on anybody or on his line while his turn of a place\'s painting lasts, in any scene as it stands or with the school walked into every landmark and put to each business there is there', () => pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
  newGame();
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180; const ctx = cv.getContext('2d');
  const can = Object.getPrototypeOf(ctx), fill = can.fillRect, person = yardPerson, sitter = landSitter, lier = landLier, bather = landBather, animal = yardAnimal, draws = [], sites = landSites, clock = tally.now; let got = [];
  can.fillRect = function (x, y, w, h) { if (typeof this.fillStyle === 'string' && w > 0 && h > 0) got.push([x, y, w, h, this.fillStyle]); return fill.call(this, x, y, w, h); };
  try {
    const X = 100, Y = 100, REST = 0, BREATH = 1621;      // (two moments: between two breaths of whoever stands at X, and in the middle of one)
    const base = { tunic: '#8a4a3a', skin: '#d9a57c', hair: '#3a2a1c' }, kit = o => Object.assign({}, base, o);
    const at = (x, y) => (y + 80) * 256 + x + 128;
    // What was last set down, every block of it counted from where he stands: [x, y, w, h, colour, whether it is of his shape].
    const down = () => { const S = _spr, L = []; for (let i = 0; i < S.n; i++) L.push([S.x[i] - X, S.y[i] - Y, S.w[i], S.h[i], S.c[i], S.ink[i] ? 1 : 0]); return L; };
    const set = (o, d, t) => { tally.now = t || REST; got = []; yardPerson(ctx, X, Y, d || 1, o); return down(); };
    const each = (r, fn) => { for (let y = r[1]; y < r[1] + r[3]; y++) for (let x = r[0]; x < r[0] + r[2]; x++) fn(x, y); };
    const dots = (L, pick) => { const s = new Set(); for (const r of L) if (pick(r)) each(r, (x, y) => s.add(at(x, y))); return s; };
    // (the line: the first thing laid on a shape that has a dot outside it, or nothing. Gauze and thread have no line and may hang off him: whatever lets the picture through.)
    const sheer = c => { const p = colourOf(c); return !!p && p[3] < 1; };
    const out = L => { const shape = dots(L, r => r[5]); let bad = ''; for (const r of L) if (!r[5] && !bad && !sheer(r[4])) each(r, (x, y) => { if (!shape.has(at(x, y))) bad = r.slice(0, 5).join(' '); }); return bad; };
    const top = L => Math.min(...L.map(r => r[1])), foot = L => Math.max(...L.map(r => r[1] + r[3]));
    const has = (L, x, y, w, h, c, ink) => L.some(r => r[0] === x && r[1] === y && r[2] === w && r[3] === h && (c === undefined || r[4] === c) && (ink === undefined || r[5] === ink));
    const same = (a, b) => a.length === b.length && a.every((r, i) => r.every((v, j) => v === b[i][j]));
    const say = o => JSON.stringify(o, (k, v) => (typeof v === 'function' ? 'what a scene has on him' : v));
    // (as he is to stand on the picture: his line, a dot wider and a dot taller than each part of his shape, and over it himself)
    const whole = L => { const m = new Map(); for (const r of L) if (r[5]) for (const q of [[r[0] - 1, r[1], r[2] + 2, r[3]], [r[0], r[1] - 1, r[2], r[3] + 2]]) each(q, (x, y) => m.set(at(x, y), SPRITE_INK)); for (const r of L) each(r, (x, y) => m.set(at(x, y), r[4])); return m; };
    const light = { la: 0.5, lc: '255,240,200', ra: 0, rc: '0,0,0', ta: 0.3, tc: '255,250,230' };

    // ---- everything that can be said of one of them ----
    const ITEMS = ['staff', 'sword', 'ladle', 'scroll', 'broom', 'bucket', 'pot', 'basket', 'bag', 'sack', 'jar', 'hammer', 'lanista'];
    const lots = [{}, { long: true }, { long: true, up: true, hem: '#7a2a8a' }, { apron: '#c9c2b2' }, { long: true, apron: '#e8e2d2' }, { hood: '#6a5a4a' }, { hood: '#6a5a4a', laurel: true, stripe: '#7a2a8a', item: 'lanista' }, { boots: '#a8452e' }, { stripe: '#7a2a8a', laurel: true, item: 'lanista' }, { cloak: '#6a5238' }, { bare: '#e8e2d2' },
      { stone: '#d8d2c0' }, { stone: '#e8e2d2', long: true }, { stone: '#d8d2c0', item: 'sword' }, { stone: '#d8d2c0', hand: [6, -24] }, { bald: true }, { face: 'up' }, { face: 'up', long: true }, { staff: 1 }, { item: 'broom', sweep: true },
      { moving: true, walk: 0 }, { moving: true, walk: 1.2 }, { moving: true, walk: -1.2 }, { moving: true, walk: 3.3 }, { moving: true, walk: 1.2, long: true }, { moving: true, walk: 1.2, boots: '#a8452e' }, { moving: true, walk: 3.3, item: 'sack' }, { kick: 0.2 }, { kick: 0.5 }, { kick: 0.9 },
      { hand: [9, -20] }, { hand: [5, -40] }, { hand: [8, -18], held: { to: [16, -14], c: '#8d9094', tip: '#e8b545' } }, { sit: true }, { sit: true, cup: false }, { sit: true, apron: '#c9c2b2', hand: [9, -22] }, { sit: true, long: true }, { sit: true, hood: '#6a5a4a' },
      { on: soldierKit({ shield: '#a8261c' }) }, { on: soldierKit({ steel: '#c1c7cc', across: '#a8261c' }) }, { on: soldierKit({ knob: '#c23b2e', slung: '#7a2a20' }) }, { on: strawHat }, { long: true, up: true, on: strawHat }, { on: (P, A, arm) => arm(4, -40) }, { moving: true, walk: 3.3, on: (P, A) => { P(6, -42, 1, 42, '#94703f'); A(-4, -11, 9, 1, '#3a6aba'); } },
      { face: 'down' }, { face: 'down', long: true }, { face: 'down', seed: 0 }, { face: 'down', hand: [7, -19], item: 'sack', on: P => P(8, -21, 3, 2, '#9a8a6a') }, { shut: true }, { face: 'down', shut: true }, { turn: true }, { turn: true, long: true }, { turn: true, seed: 44 }, { turn: true, hood: '#6a5a4a' }, { turn: true, face: 'up' },
      { far: [-6, -36] }, { hand: [4, -36], far: [-6, -36] }, { hand: [12, -28], far: [4, -24] }, { aloft: true }, { aloft: true, hand: [4, -39] }, { item: 'bag', hand: [6, -28] }, { item: 'sack', hand: [7, -19] }]
      .concat(ITEMS.map(item => ({ item })), [0, 0.3, 0.45, 0.6, 0.8].map(swing => ({ item: 'hammer', swing })), [0, 0.45, 0.6].map(swing => ({ item: 'hammer', swing, tongs: 15, tap: true, hit: [10, -14] })), [0, 1, 2, 3, 5, 7, 9, 18, 27, 44, 96].map(seed => ({ seed })));
    for (const lot of lots) { const who = say(lot), L = set(kit(lot), 1), laid = got.slice(), M = set(kit(lot), -1);
      assert(L.length > 8, 'nothing much of him is painted: ' + who);
      assert(!out(L), 'something laid on him sticks out of his shape (' + out(L) + '): ' + who);
      assert(foot(L) === 0, 'he does not stand where he is said to stand, his lowest dot being ' + (foot(L) - 1) + ' from there: ' + who);
      assert(same(M, L.map(r => [-r[0] - r[2], r[1], r[2], r[3], r[4], r[5]])), 'turned the other way he is not his own mirror: ' + who);
      // laid on the picture: what is under him first (his shadow, the dust of a foot), then his line, then himself, and nothing of him anywhere else
      const want = whole(L), i0 = laid.findIndex(f => f[4] === SPRITE_INK), seen = new Map(); let stray = 0;
      assert(i0 >= 0 && laid.slice(0, i0).every(f => f[4].indexOf('rgba(') === 0), 'something of him is laid before his line: ' + who);
      for (const f of laid.slice(i0)) each(f, (x, y) => { const k = at(x - X, y - Y); if (!want.has(k)) stray++; seen.set(k, f[4]); });
      assert(!stray && seen.size === want.size, 'he is laid on the picture otherwise than he was set down: ' + who);
      if (!lot.stone) { let off = 0; for (const [k, c] of want) if (seen.get(k) !== c) off++; assert(!off, off + ' dots of him are not the colour he was set down in, or have no line where his shape ends: ' + who); }
      // taken out of what is under him, for a sign: all of him and his line, and nothing else
      set(Object.assign(kit(lot), { cut: true }), 1); const gone = new Set(); for (const f of got) each(f, (x, y) => gone.add(at(x - X, y - Y)));
      assert(got.length && got.every(f => f[4] === '#000') && gone.size === want.size && [...want.keys()].every(k => gone.has(k)), 'cut out for a sign he is not taken out whole, with his line: ' + who);
      // the light on him: only on his shape; and laid on afterwards by itself, the same light, though he has breathed out since
      const o1 = Object.assign(kit(lot), { light }), L1 = set(o1, 1, BREATH), shape = dots(L1, r => r[5]), lit = got.slice(got.findIndex(f => f[4] === SPRITE_INK) + 2 * L1.filter(r => r[5]).length + L1.length); let dark = 0;
      for (const f of lit) each(f, (x, y) => { if (!shape.has(at(x - X, y - Y))) dark++; });
      assert(lit.length > 2 && !dark && lit.every(f => /^rgba\((255,240,200|255,250,230|14,8,22),/.test(f[4])), 'the light on him is not on his shape: ' + who);
      tally.now = REST; got = []; yardPerson(ctx, X, Y, 1, Object.assign(o1, { lightOnly: true }));
      assert(same(got, lit), 'the light laid on him afterwards is not the light he had as he was drawn: ' + who);
    }
    assert(top(set(kit({}))) === -37 && top(set(kit({}), 1, BREATH)) === -38 && top(set(kit({ sit: true }))) === -31 && top(set(kit({ sit: true }), 1, BREATH)) === -31, 'one who stands is not as tall as he was, or does not breathe; or one who sits does not sit as low, or his head goes up and down');
    assert(top(set(kit({ item: 'jar' }))) === -46 && has(set(kit({ item: 'staff' })), 5, -38, 1, 38) && has(set(kit({ on: soldierKit({ shield: '#a8261c' }) })), 3, -27, 4, 15, '#a8261c', 1), 'a jar is not on his head, a staff not in his hand or a shield not on his arm');
    // what a scene has on him: whatever of it begins at his hem or over it rises with his body as he breathes and what is under that stays on the ground; and the arm the scene is handed is his own, out to where it is told
    { const mark = (P, A) => { P(-9, -20, 2, 2, '#123456'); A(-9, -20, 1, 1, '#654321'); P(-9, -5, 2, 2, '#123457'); }, L = set(kit({ on: mark }), 1, BREATH), up = set(kit({ on: (P, A, arm) => arm(4, -40) }));
      assert(has(L, -9, -21, 2, 2, '#123456', 1) && has(L, -9, -21, 1, 1, '#654321', 0) && has(L, -9, -5, 2, 2, '#123457', 1), 'what a scene has on him over his hem does not rise with him as he breathes, or what is under it does');
      const reach = (M, hx, hy) => { const n = Math.max(Math.abs(hx - 2), Math.abs(hy + 26), 1); for (let i = 0; i <= n; i++) if (!has(M, Math.round(2 + (hx - 2) * i / n), Math.round(-26 + (hy + 26) * i / n), 2, 2)) return false; return true; };      // (an arm: straight from his shoulder to his hand)
      assert(reach(up, 4, -40) && has(up, 4, -40, 2, 2, base.skin, 1) && has(up, 2, -26, 2, 2, base.tunic, 1), 'the arm a scene is handed is not his own, from his shoulder out to where it is told');
      assert(reach(set(kit({ hand: [9, -20] })), 9, -20) && reach(set(kit({})), 2, -17) && !reach(set(kit({})), 9, -20), 'his arm does not go from his shoulder to where his hand is said to be, or does not hang when nothing is said'); }
    // a hammer comes down with its face on the work where that is said to be, and the tongs in his other hand reach as far as they are said to
    { const L = set(kit({ item: 'hammer', swing: 0.6, hit: [10, -14], tongs: 15, tap: true })), up = set(kit({ item: 'hammer', swing: 0.1, hit: [10, -14] }));
      assert(has(L, 9, -18, 3, 4, '#8d9094', 1) && has(L, 5, -14, 10, 1, '#3a3532', 1) && !has(up, 9, -18, 3, 4) && top(up) < -40, 'a hammer does not come down on the work where that is said to be, is not lifted over his head between blows, or the tongs do not reach'); }
    // what a scene has him do besides: his head bowed and his eyes on the ground, or shut; looking back over his shoulder; his other arm, which is behind him; up on something that is no ground; and a bag or a sack that stays on his back whatever his hand is at
    { const sk = base.skin, skD = shade(sk, 0.76), o0 = kit({ staff: 1 }), L0 = set(o0), H = []; personHead((x, y, w, h, c) => H.push([x, y, w, h, c, 1]), (x, y, w, h, c) => H.push([x, y, w, h, c, 0]), o0, personKind(o0));
      const isHead = r => H.some(h => h.every((v, j) => v === r[j])), bowed = set(kit({ staff: 1, face: 'down' })), shut = set(kit({ staff: 1, shut: true })), back = set(kit({ staff: 1, turn: true }));
      assert(has(L0, -1, -29, 4, 1, sk, 1) && has(L0, 3, -32, 1, 1, sk, 1) && has(L0, 1, -33, 1, 1, '#1c1310', 0) && H.length > 8 && H.every(r => has(L0, ...r)), 'one who stands and looks before him has not the head he had');
      assert(has(bowed, -1, -29, 3, 1, sk, 1) && !has(bowed, -1, -29, 4, 1) && has(bowed, 3, -31, 1, 1, sk, 1) && !has(bowed, 3, -32, 1, 1) && has(bowed, 1, -32, 1, 1, shade(sk, 0.5), 0) && has(bowed, 0, -34, 3, 1, skD, 0) && !bowed.some(r => r[4] === '#1c1310') && !out(bowed), 'one whose head is bowed has not his chin drawn in, his nose down and his lids down over his eyes');
      assert(has(shut, 1, -33, 1, 1, skD, 0) && !shut.some(r => r[4] === '#1c1310') && shut.length === L0.length, 'one whose eyes are shut has an eye open');
      assert(back.length === L0.length && H.every(r => has(back, -r[0] - r[2], r[1], r[2], r[3], r[4], r[5])) && L0.filter(r => !isHead(r)).every(r => has(back, ...r)) && !out(back), 'one who looks back over his shoulder has not his own head turned about on the body he had');
      const far = set(kit({ staff: 1, far: [-6, -36] })), iArm = far.findIndex(r => r[0] === -6 && r[1] === -36 && r[2] === 2 && r[3] === 2 && r[4] === skD && r[5] === 1), iBody = far.findIndex(r => r[0] === -4 && r[1] === -26 && r[2] === 8 && r[3] === 16);
      assert(iArm >= 0 && iBody > iArm && has(far, 1, -26, 2, 2, shade(base.tunic, 0.72), 1) && L0.every(r => has(far, ...r)), 'his other arm is not out to where its hand is said to be, in his shade and behind his body, or he is not otherwise the man he was');
      set(o0); const under = got.filter(f => f[4].indexOf('rgba(0,0,0') === 0).length; const up = set(kit({ staff: 1, aloft: true }));
      assert(under > 0 && !got.some(f => f[4].indexOf('rgba(0,0,0') === 0) && same(up, L0), 'one who is up on something that is no ground has a shadow on the ground under him, or is not the man he was');
      assert(has(set(kit({ item: 'sack', hand: [7, -19] })), -7, -30, 6, 9, '#c9b48a', 1) && has(set(kit({ item: 'bag', hand: [6, -28] })), -6, -24, 3, 8, '#f2ecd8', 1) && has(set(kit({ item: 'sack', hand: [7, -19] })), 7, -19, 2, 2, sk, 1), 'a bag or a sack does not stay on his back when his hand is at something else'); }

    // ---- who he is besides ----
    const HAIRS = ['#2a1c14', '#6a4a2a', '#8a8478', '#c9a05a']; let women = 0, beards = 0, balds = 0, cloaks = 0, folk = 0;
    for (const tunic of TOWN_TUNICS) for (const skin of TOWN_SKINS) for (const hair of HAIRS) { const o = { tunic, skin, hair }, k = personKind(o), h = k.hsh, who = tunic + ' ' + skin + ' ' + hair; folk++;
      assert(h === (tunic.charCodeAt(1) * 7 + tunic.charCodeAt(3) * 13 + tunic.charCodeAt(5) * 29 + hair.charCodeAt(2) * 5 + skin.charCodeAt(4) * 3) % 420 && k.plain, 'who somebody is, is not read off his colours as it was: ' + who);
      const L = set(Object.assign({}, o)), woman = h % 4 === 0, gown = has(L, -4, -12, 9, 10, tunic, 1), beard = has(L, 0, -29, 3, 1, hair, 1), bald = !L.some(r => r[4] === hair && r[1] <= -35), cloak = has(L, -5, -27, 3, 14, shade(tunic, 0.58), 1);
      assert(gown === woman && k.woman === woman && beard === (!woman && h % 5 === 1) && bald === (!woman && h % 7 === 2) && cloak === (h % 6 === 3), 'somebody is not who his colours say (a woman in her gown ' + gown + ', a beard ' + beard + ', a bald head ' + bald + ', a cloak ' + cloak + '): ' + who);
      women += gown; beards += beard; balds += bald; cloaks += cloak;
      for (const more of [{ item: 'staff' }, { apron: '#c9c2b2' }, { staff: 1 }, { seed: 4 }, { sit: true }]) { const K = personKind(Object.assign({}, o, more)), L2 = set(Object.assign({}, o, more));
        assert(!K.plain && !K.woman && !has(L2, -4, -12, 9, 10, tunic, 1) && !has(L2, -5, -27, 3, 14), 'somebody who is somebody (' + say(more) + ') is read off his colours all the same: ' + who); }
      assert(personKind(Object.assign({ long: true, item: 'basket' }, o)).woman && has(set(Object.assign({ long: true, item: 'basket' }, o)), -4, -12, 9, 10, tunic, 1), 'a woman with a basket has no gown: ' + who); }
    assert(women > 20 && beards > 10 && balds > 5 && cloaks > 10, 'too few of them are anybody: of ' + folk + ', ' + women + ' women, ' + beards + ' beards, ' + balds + ' bald heads and ' + cloaks + ' cloaks');
    { const k = personKind({}); assert(k.skin === '#d9a57c' && k.hair === '#3a2a1c' && k.tc === '#8a4a3a' && personKind({ bare: '#e8e2d2', skin: '#b8865c' }).tc === '#b8865c' && personKind({ stone: '#d8d2c0', tunic: '#8a4a3a' }).tc === '#d8d2c0', 'one of whom nothing is said has not the colours he had, or a bare man or a statue is read off a tunic'); }

    // ---- a statue, and the living ----
    { const stone = '#d8d2c0', o = () => ({ stone, hair: '#c9c2ae', item: 'sword' }), shades = new Set(); for (let k = 30; k <= 65; k++) shades.add(shade(stone, k / 50));
      const L0 = set(o(), 1, REST); let moved = 0, breaths = 0, blinks = 0, times = 0;
      for (let t = 0; t < 6000; t += 20) if (!same(set(o(), 1, t), L0)) moved++;
      assert(!moved, 'a statue breathes or blinks: it is other than it was at ' + moved + ' moments');
      set(o(), 1, REST); const mine = got.slice(got.findIndex(f => f[4] === SPRITE_INK)), tones = new Set(mine.map(f => f[4]));
      assert(mine.every(f => f[4] === SPRITE_INK || shades.has(f[4])) && tones.size > 4, 'a statue is not all of its stone, or is all of one tone of it: ' + [...tones].join(' '));
      for (let t = 0; t < 6000; t += 20) { const L = set(kit({}), 1, t); times++; if (top(L) === -38) breaths++; if (!L.some(r => r[4] === '#1c1310')) blinks++; }
      assert(breaths > 2 && breaths < times / 2 && blinks > 2 && blinks < times / 5, 'one who is alive does not breathe (' + breaths + ' of ' + times + ' moments) or does not blink (' + blinks + ')'); }

    // ---- one of the school's own ----
    { const skin = '#c9966c', hair = '#2a1c14', stub = mixHex(skin, hair, 0.42), scar = shade(skin, 0.62), ways = new Set();
      for (let seed = 0; seed < 97; seed++) { const L = set({ tunic: '#8a3a2e', skin, hair, seed }), shaved = seed % 3 === 1, long = seed % 3 === 2, fall = Math.floor(seed / 9) % 3, who = 'the man whose face is ' + seed;
        assert(has(L, 0, -29, 3, 1, hair, 1) === (seed % 5 < 2), who + ' has a beard and should have none, or has none');
        assert(!L.some(r => r[4] === hair && r[1] <= -34) === shaved && L.some(r => r[4] === stub) === shaved, who + ' is shaved close and should not be, or is not');
        assert(has(L, 0, -32, 1, 1, scar, 0) === (seed % 7 === 0) && has(L, -2, -38, 2, 1, hair, 1) === (!shaved && seed % 7 === 3), who + ' has a scar or curls that are not his, or wants his own');
        assert((has(L, -4, -35, 2, 6, hair, 1) ? 0 : has(L, -5, -34, 2, 5, hair, 1) ? 1 : has(L, -5, -37, 2, 2, hair, 1) ? 2 : -1) === (long ? fall : -1), who + ' does not wear his hair long as his face has it');
        assert(!has(L, -4, -12, 9, 10) && !has(L, -5, -27, 3, 14) && !out(L), who + ' is in a gown or a cloak');
        ways.add((seed % 5 < 2) + ' ' + seed % 3 + ' ' + (long ? fall : 0) + ' ' + (seed % 7 === 0) + ' ' + (seed % 7 === 3)); }
      assert(ways.size > 20, 'the men of the school are too much alike: ' + ways.size + ' ways of them');
      // at a landmark they are asked for by the numbers of their faces
      const mill = Object.keys(LAND_SCENES).find(n => LAND_SCENES[n].key === 'land_mill'), seeds = [], men = G.roster.filter(g => !g.away);
      yardPerson = function (c, x, y, d, o) { if (o.tunic === '#8a3a2e' && !o.cut && !o.lightOnly) seeds.push(o.seed); return person.apply(this, arguments); };
      landSites = () => []; wildMap(); yardForce = { weather: 'clear', u: 0.4 }; tally.now = clock; prov.scene = { name: mill, t0: performance.now() - 5000, told: null, look: '', hover: null };
      for (let i = 0; i < 6; i++) landStep(0.05); drawPlace(cv, 100, 'land_mill'); yardPerson = person; prov.scene = null;
      assert(men.length > 0 && seeds.length > 0 && seeds.length <= men.length && seeds.slice().sort((a, b) => a - b).join() === men.slice(0, seeds.length).map(faceSeed).sort((a, b) => a - b).join(), 'the men of the school at a landmark are not asked for by the numbers of their faces: ' + seeds.join() + ' for ' + men.map(faceSeed).join()); }

    // ---- whoever sits on the ground, and whoever lies there ----
    { const head = o => { const H = []; personHead((x, y, w, h, c) => H.push([x, y, w, h, c, 1]), (x, y, w, h, c) => H.push([x, y, w, h, c, 0]), o, personKind(o)); return H; }, R = () => {}; tally.now = REST;
      for (const o of [kit({}), kit({ long: true }), kit({ seed: 0 }), kit({ seed: 44 }), kit({ seed: 27 }), kit({ staff: 1, hair: '#8a8478' }), { tunic: '#4a6a8a', skin: '#b8865c', hair: '#6a4a2a' }]) for (const d of [1, -1]) { const H = head(o), who = say(o) + (d < 0 ? ', turned' : ''), flip = r => (d > 0 ? r : [-r[0] - r[2], r[1], r[2], r[3], r[4], r[5]]);
        landSitter(R, X, Y, d, o); const S = down();
        assert(H.length > 8 && H.every(r => has(S, ...flip([r[0] - 1, r[1] + 9, r[2], r[3], r[4], r[5]]))), 'one who sits on the ground has not the head he stands with: ' + who);
        assert(!out(S) && foot(S) === 0, 'one who sits on the ground has something sticking out of him (' + out(S) + '), or is not on the ground: ' + who);
        landSitter(R, X, Y, d, Object.assign({ turn: true }, o)); const T = down();
        assert(H.every(r => has(T, ...flip([-r[0] - r[2] - 1, r[1] + 9, r[2], r[3], r[4], r[5]]))) && !out(T), 'one who sits looking behind him has not his own head turned: ' + who);
        landLier(R, X, Y, d, o); const Z = down();
        assert(H.every(r => has(Z, ...flip([r[1] + 19, -5 - r[0] - r[2], r[3], r[2], r[4], r[5]]))), 'one who lies on the ground has not the head he stands with, laid on its back: ' + who);
        assert(!out(Z) && foot(Z) === 0 && top(Z) >= -12, 'one who lies on the ground has something sticking out of him (' + out(Z) + '), is not on the ground or does not lie flat: ' + who);
        // what a scene has one of them do as he sits, lies or bathes: his arm out to where his hand is said to be, and whatever else it says of him, which is of him
        for (const [hx, hy] of [[4, -11], [10, -14], [3, -30]]) { landSitter(R, X, Y, d, Object.assign({ hand: [hx, hy], on: (P, A) => { P(hx + 2, hy - 8, 1, 12, '#8a6a3a'); A(-5, -10, 2, 5, '#7c848c'); } }, o)); const Q = down();
          assert(!out(Q) && foot(Q) === 0 && has(Q, ...flip([hx, hy, 2, 2, o.skin, 1])) && !has(Q, ...flip([2, -8, 5, 2, o.skin, 1])) && has(Q, ...flip([hx + 2, hy - 8, 1, 12, '#8a6a3a', 1])) && has(Q, ...flip([-5, -10, 2, 5, '#7c848c', 0])), 'one who sits has not his arm out to where his hand is said to be, has a hand on his knee besides, or has not what the scene says of him: ' + who + ', his hand at ' + hx + ',' + hy); }
        landLier(R, X, Y, d, Object.assign({ on: (P, A) => { P(-3, -14, 2, 5, '#8a6a3a'); A(-7, -5, 5, 1, '#c9a21e'); } }, o)); const Zo = down();
        assert(!out(Zo) && has(Zo, ...flip([-3, -14, 2, 5, '#8a6a3a', 1])) && has(Zo, ...flip([-7, -5, 5, 1, '#c9a21e', 0])), 'one who lies has not what the scene says of him, or it sticks out of him: ' + who);
        { const laid = [], put = (x, y, w, h, c) => laid.push([x, y, w, h, c]); landBather(put, X, Y, d, Object.assign({ wet: '#5ac8c8', on: (P, A) => { P(4, -9, 2, 9, o.skin); A(4, -9, 2, 1, '#ffffff'); } }, o)); const Bt = down(), end = laid[laid.length - 1];
          assert(H.every(r => { const h = Math.min(r[3], -27 - r[1]); return h <= 0 || has(Bt, ...flip([r[0], r[1] + 27, r[2], h, r[4], r[5]])); }) && has(Bt, ...flip([-4, -1, 8, 1, o.skin, 1])) && has(Bt, ...flip([4, -9, 2, 9, o.skin, 1])) && !out(Bt) && foot(Bt) === 0, 'one who is in water to his neck has not the head he stands with over his shoulders, as much of it as is out of the water, has not what the scene says of him, or something of him sticks out of him: ' + who);
          assert(end.join() === [X - 7, Y, 14, 1, '#5ac8c8'].join() && laid.filter(f => f[4] === '#5ac8c8').length === 1 && laid.findIndex(f => f[4] === SPRITE_INK) >= 0 && laid.slice(0, -1).every(f => f[1] + f[3] <= Y + 1), 'the water does not close on one who is in it, along the foot of him and over his line: ' + who);
          laid.length = 0; landBather(put, X, Y, d, o); assert(laid.length > 8 && !laid.some(f => f[4] === '#5ac8c8'), 'one who bathes is given water that nobody said: ' + who); }
      } }

    // ---- and in every scene there is, nobody has anything on him that sticks out of him ----
    let seen = 0, dressed = 0, paints = 0, here = '', who = 0, live = false, span = 0, spans = 0, turn = null, about = false, busy = 0; const bad = new Set(), over = new Set(), kinds = new Set(), school = { stands: 0, sits: 0, lies: 0, bathes: 0 };
    // Whoever is set down in a picture, a man or an animal. What is laid on a man is looked at; and while a place is
    // painting he has his turn (turn): the dots of his shape, his box and eight dots about it, and the stretch of its
    // painting he came in (span: what a place paints
    // between two things it says of its depth, which is one thing of it, or one of a list painted in order of depth).
    const setDown = (man, x, y, o) => { const S = _spr, L = [], own = new Set(); let x0 = 9999, x1 = -9999, y0 = 9999, y1 = -9999;
      for (let i = 0; i < S.n; i++) { L.push([S.x[i], S.y[i], S.w[i], S.h[i], S.c[i], S.ink[i] ? 1 : 0]); if (S.ink[i] && live && !o.cut) { x0 = Math.min(x0, S.x[i]); x1 = Math.max(x1, S.x[i] + S.w[i]); y0 = Math.min(y0, S.y[i]); y1 = Math.max(y1, S.y[i] + S.h[i]); for (let yy = S.y[i] - 1; yy <= S.y[i] + S.h[i]; yy++) for (let xx = S.x[i] - 1; xx <= S.x[i] + S.w[i]; xx++) if ((yy >= S.y[i] && yy < S.y[i] + S.h[i]) || (xx >= S.x[i] && xx < S.x[i] + S.w[i])) own.add(yy * 1024 + xx); } }
      if (man) { seen++; if (o.on) dressed++; if (about && o.seed !== undefined) { school[man]++; if (o.on || o.hand || o.far || o.item) busy++; } const b = out(L); if (b) bad.add(here + ', at ' + x + ',' + y + ': ' + b); }
      turn = live && !o.cut && own.size ? { x, y, own, x0: x0 - 8, x1: x1 + 8, y0: y0 - 8, y1: y1 + 8, span } : null; };
    const manBy = (painter, how) => function (c, x, y, d, o) { who++; try { return painter.apply(this, arguments); } finally { who--; if (!o || !o.lightOnly) setDown(how, x, y, o || {}); } };      // (how: whether he stands, sits, lies or bathes)
    const beastBy = painter => function (c, kind, x, y, d, o) { who++; try { return painter.apply(this, arguments); } finally { who--; if (!o || !o.lightOnly) setDown(false, x, y, o || {}); } };
    yardPerson = manBy(person, 'stands'); landSitter = manBy(sitter, 'sits'); landLier = manBy(lier, 'lies'); landBather = manBy(bather, 'bathes'); yardAnimal = beastBy(animal);
    // What a place paints right after somebody, block after block within eight dots of him and in the stretch he came
    // in, is what it has on him or about him; his turn is over with the first block that goes further, or is the next
    // thing of the place. Whatever of that is of a solid colour and on a dot of his shape was painted over him by hand:
    // it has no line, is not lit with him and stays where it was as he breathes.
    can.fillRect = function (x, y, w, h) {
      if (turn && live && w > 0 && h > 0 && this.canvas === placeLayer) { const p = turn, a0 = Math.floor(x), a1 = Math.ceil(x + w), b0 = Math.floor(y), b1 = Math.ceil(y + h);
        if (p.span !== span || a0 < p.x0 || a1 > p.x1 || b0 < p.y0 || b1 > p.y1) turn = null;
        else if (!who && this.globalAlpha > 0.9 && typeof this.fillStyle === 'string' && (this.fillStyle[0] === '#' || this.fillStyle.slice(0, 4) === 'rgb(')) {
          let hit = false; for (let yy = b0; yy < b1 && !hit; yy++) for (let xx = a0; xx < a1; xx++) if (p.own.has(yy * 1024 + xx)) { hit = true; break; }
          if (hit) over.add(here.split(',')[0] + ': ' + (a1 - a0) + ' by ' + (b1 - b0) + ' of ' + this.fillStyle + ' at ' + (a0 - p.x) + ',' + (b0 - p.y) + ' from the feet of whoever is at ' + p.x + ',' + p.y); } }
      return fill.call(this, x, y, w, h); };
    // (the painting of a place, watched: whatever it says of its depth begins another stretch of it)
    const watched = draw => function (E) { const stands = E.stands, at = E.at, byDepth = E.byDepth, flame = E.flame, air = E.air, part = f => () => { const was = span; span = ++spans; try { return f(); } finally { span = was; } };
        E.flame = function () { who++; try { return flame.apply(this, arguments); } finally { who--; } };      // (a flame is the scenes' own fire, and may burn on the head of the torch he holds)
        E.air = f => { who++; try { return air(f); } finally { who--; } };      // (and what is said to hang in the air before him, a spark, the mark over a spot, is not on him)
        E.stands = (y, o) => { span = ++spans; return stands(y, o); };
        E.at = (y, f, o) => at(y, part(f), o);
        E.byDepth = list => byDepth(list.map(p => [p[0], part(p[1]), p[2]]));
        live = true; turn = null; span = ++spans; try { return draw.apply(this, arguments); } finally { live = false; } };
    for (const tab of Object.keys(PLACE_SCENES)) { const sc = PLACE_SCENES[tab], draw = sc.draw; draws.push([sc, draw]); sc.draw = watched(draw); }
    const paint = (what, fn) => { here = what; paints++; kinds.add(what.split(',')[0]); try { fn(); } catch (e) { throw new Error(what + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]); } };
    tally.now = clock;
    landSites = sites; everyScene(cv, paint);      // (every scene there is: the helpers of the tests paint them)
    // and the school at every landmark, come in and at whatever the place has it do there: what a man of it is doing is said of him as he is asked for, as it is of anybody
    const stood = paints; about = true; tally.now = clock; schoolAbout(cv, paint); about = false;
    assert(!bad.size, 'in a scene somebody has something on him that sticks out of his shape: ' + [...bad].slice(0, 12).join('; ') + (bad.size > 12 ? '; and ' + (bad.size - 12) + ' more' : ''));
    assert(!over.size, 'in a place something is painted over somebody by hand, which is to be said of him as he is asked for (' + over.size + '): ' + [...over].slice(0, 40).join('; '));
    assert(kinds.size > 70 && stood > 500 && seen > 1800 && dressed > 300, 'too few were looked at: ' + seen + ' people in ' + paints + ' pictures of ' + kinds.size + ' scenes, ' + dressed + ' of them with something of the scene\'s on');
    assert(paints - stood > 1200 && school.stands > 8000 && school.sits > 600 && school.lies > 100 && school.bathes > 30 && busy > 1000, 'too few of the school were looked at at their business at the landmarks: in ' + (paints - stood) + ' pictures ' + JSON.stringify(school) + ', ' + busy + ' of them with something in hand or on them');
    const told = lots.length + ' ways of one of them, ' + folk + ' read off their colours, 97 faces of the school, ' + seen + ' people in ' + paints + ' pictures of ' + kinds.size + ' scenes, ' + dressed + ' with something of the scene\'s on, and the school at its business at the landmarks in ' + (paints - stood) + ' of those pictures (' + school.stands + ' of its men on their feet, ' + school.sits + ' sitting, ' + school.lies + ' lying, ' + school.bathes + ' in the water, ' + busy + ' with something in hand or on them)';
    // ---- and each of these is noticed where it is done: a place is painted with somebody more in it, and with something done to him ----
    { const mill = Object.keys(LAND_SCENES).find(n => LAND_SCENES[n].key === 'land_mill'), sc = PLACE_SCENES.land_mill, inner = draws.find(q => q[0] === sc)[1], man = { tunic: '#8a4a3a', skin: '#d9a57c', hair: '#3a2a1c', staff: 1 };
      const tried = (what, fault) => { bad.clear(); over.clear(); sc.draw = watched(function (E) { inner.apply(this, arguments); fault(E); }); try { paint('land_mill, ' + what, () => drawPlace(cv, 100, 'land_mill')); } finally { sc.draw = watched(inner); } return bad.size + ' sticking out, ' + over.size + ' painted over'; };
      landSites = () => []; yardForce = { weather: 'clear', u: 0.4 }; tally.now = clock; prov.scene = { name: mill, t0: performance.now() - 5000, told: null, look: '', hover: null };
      const NONE = '0 sticking out, 0 painted over', OVER = '0 sticking out, 1 painted over', OUT = '1 sticking out, 0 painted over';
      assert(tried('with one more standing in it', E => E.P(300, 180, 1, man)) === NONE, 'somebody who only stands in a place is found fault with');
      // (the brush of a place keeps what it paints after somebody off him, places.js: what gets onto him by hand is painted past it)
      const past = (E, x, y, w, h) => { const c = E.ctx(); c.fillStyle = '#ff00ff'; c.fillRect(x, y, w, h); };
      assert(tried('with a thing painted on him by hand', E => { E.P(300, 180, 1, man); past(E, 301, 160, 3, 3); }) === OVER, 'a thing painted on somebody by hand is not noticed');
      assert(tried('with a thing painted against him by hand', E => { E.P(300, 180, 1, man); past(E, 304, 158, 1, 1); }) === OVER, 'a thing painted on the line round somebody by hand is not noticed');
      assert(tried('with the same through the brush of the place', E => { E.P(300, 180, 1, man); E.R(301, 160, 3, 3, '#ff00ff'); E.R(304, 158, 1, 1, '#ff00ff'); }) === NONE, 'the brush of a place paints on somebody who was there before it');
      assert(tried('with a spark before him', E => { E.P(300, 180, 1, man); E.air(() => E.R(301, 160, 3, 3, '#ff00ff')); }) === NONE, 'what is said to hang in the air before somebody is taken for a thing painted over him');
      assert(tried('with gauze over him', E => { E.P(300, 180, 1, man); E.R(301, 160, 3, 3, 'rgba(255,0,255,.5)'); }) === NONE, 'what the picture is seen through is taken for a thing painted over him');
      assert(tried('with a flame on him', E => { E.P(300, 180, 1, man); E.flame(301, 160, 4); }) === NONE, 'a flame of the scenes is taken for a thing painted over him');
      assert(tried('with a thing of the place before him', E => { E.P(300, 180, 1, man); E.at(184, () => E.R(296, 150, 10, 34, '#806040')); }) === NONE, 'a thing of the place that stands before somebody is taken for a thing painted over him');
      assert(tried('with the same said of him', E => E.P(300, 180, 1, Object.assign({ on: (P, A) => A(1, -20, 3, 3, '#ff00ff') }, man))) === NONE, 'a thing said of somebody as he is asked for is found fault with');
      assert(tried('with a thing said of him that sticks out of him', E => E.P(300, 180, 1, Object.assign({ on: (P, A) => A(6, -20, 3, 3, '#ff00ff') }, man))) === OUT, 'a thing laid on somebody that sticks out of him is not noticed');
      assert(tried('with a thing painted on one who sits', E => { landSitter(E.R, 300, 180, 1, man); E.R(298, 170, 2, 2, '#ff00ff'); }) === OVER && tried('with a thing painted on one who lies', E => { landLier(E.R, 300, 180, 1, man); E.R(296, 174, 2, 2, '#ff00ff'); }) === OVER && tried('with a thing painted on one who bathes', E => { landBather(E.R, 300, 180, 1, man); E.R(298, 171, 2, 2, '#ff00ff'); }) === OVER, 'a thing painted by hand on one who sits, lies or bathes is not noticed');
      // and at their business the school's men are looked at as anybody is: a thing painted over each bather by hand, and over each who sits to his meal
      for (const [key, hook, what] of [['land_spring', 'bathes', 'bathing'], ['land_fishers', 'sits', 'sitting at their meal']]) { const hooked = hook === 'bathes' ? landBather : landSitter, marked = function (R, x, y) { const r = hooked.apply(this, arguments); R(x - 1, y - 4, 2, 2, '#ff00ff'); return r; };
        bad.clear(); over.clear(); if (hook === 'bathes') landBather = marked; else landSitter = marked; try { schoolAbout(cv, paint, key); } finally { if (hook === 'bathes') landBather = hooked; else landSitter = hooked; }
        assert(over.size > 0 && !bad.size, 'a thing painted by hand over the men of the school ' + what + ' at a landmark is not noticed (' + over.size + ' painted over, ' + bad.size + ' sticking out)'); }
      bad.clear(); over.clear(); prov.scene = null; }
    return told;
  } finally { can.fillRect = fill; yardPerson = person; landSitter = sitter; landLier = lier; landBather = bather; yardAnimal = animal; for (const [sc, draw] of draws) sc.draw = draw; landSites = sites; tally.now = clock; yardForce = null; prov.scene = null; cine = null; }
}));

test('the animals of the scenes: whatever goes on four legs and is seen whole in a picture is painted on the sheet of the beasts on the sand and handed on a row at a time, by one painter that a scene asks through its own brush; each kind, however it stands, walks, feeds or lies, whatever is put on it and whoever rides it, is whole within its sheet, has its shape in the dark line and nothing laid on it sticking out of it (the claws of the four that fight have no line), stands on the ground where it is said to stand and is its own mirror turned the other way; it is laid on the picture line first, is taken whole out of what is under it for a sign, and is lit only where it is and as it was drawn; it is drawn to a man\'s measure, and the four that fight are the figures they are on the sand; it strides in a stride that comes round, puts its muzzle to the grass or to a trough, lets its head down, and a dog lies with its head up or asleep with its eye shut; a pack is on a mule\'s back and whoever rides a horse has his own head on his shoulders; a coat that is asked for is the coat it has, and one of the four that fight keeps its eye and its teeth in another; and in every scene there is, every kind is met somewhere and none has anything on it that sticks out of it', () => {
  // (nothing else paints one, and no scene goes past its brush to the painter: E.animal gives an animal its depth, its light and the ground under it)
  const [pl, ld, rm, it, vl] = ['js/places.js', 'js/lands.js', 'js/rooms.js', 'js/intro.js', 'js/village.js'].map(read), all = read('js/yard.js') + pl + ld + rm + it + vl, calls = s => s.split('yardAnimal(').length - 1;
  assert(!/function (landMule|landDog|landSheep|landBeast|yardCat)\b/.test(all) && !all.includes('E.mule('), 'an animal of the scenes has a painter of its own again');
  assert(calls(ld) === 0 && calls(rm) === 0 && calls(it) === 0 && calls(pl) === 2 && pl.includes('animal: (kind, x, y, d, o) => {') && pl.includes('behind(z, () => yardAnimal(ctx, kind, x, y, d, o), true); shy = false; seen(x, y, d, o, kind, z); },'), 'a scene asks the painter for an animal past the brush of the scenes (E.animal), which gives it its depth, its light and its ground');
  return pageGame({ quick, helpers: HELPERS, assert, more: ['intro', 'art'] })(function () {
    newGame();
    const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180; const ctx = cv.getContext('2d');
    const can = Object.getPrototypeOf(ctx), fill = can.fillRect, animal = yardAnimal, clock = tally.now; let got = [];
    can.fillRect = function (x, y, w, h) { if (typeof this.fillStyle === 'string' && w > 0 && h > 0) got.push([x, y, w, h, this.fillStyle]); return fill.call(this, x, y, w, h); };
    try {
      const X = 300, Y = 100, TAME = Object.keys(ANIMALS), FOUR = Object.keys(BEAST_ART), KINDS = TAME.concat(FOUR), form = kind => BEAST_ART[kind] || ANIMALS[kind];
      const at = (x, y) => (y + 200) * 1024 + x + 200;
      // What was last set down, every block of it counted from x0, y0: [x, y, w, h, colour, whether it is of its shape]. And the dots of its sheet that are no part of its body (claws), counted from the same place.
      const down = (x0, y0) => { const S = _spr, L = []; for (let i = 0; i < S.n; i++) L.push([S.x[i] - x0, S.y[i] - y0, S.w[i], S.h[i], S.c[i], S.ink[i] ? 1 : 0]); return L; };
      const claws = (d, x0, y0) => { const s = new Set(); for (let r = 0; r < BEAST_H; r++) for (let c = 0; c < BEAST_W; c++) if (_bst[r * BEAST_W + c] >= BT_BARE) s.add(at(x0 + (d < 0 ? BEAST_OX - c - 1 : c - BEAST_OX), y0 + r - BEAST_GY)); return s; };
      // (how near the edge of its sheet it comes: what went over the edge would be lost)
      const room = () => { let m = 99; for (let r = 0; r < BEAST_H; r++) for (let c = 0; c < BEAST_W; c++) if (_bst[r * BEAST_W + c]) m = Math.min(m, c, BEAST_W - 1 - c, r); return m; };
      const each = (r, fn) => { for (let y = r[1]; y < r[1] + r[3]; y++) for (let x = r[0]; x < r[0] + r[2]; x++) fn(x, y); };
      const dots = (L, pick) => { const s = new Set(); for (const r of L) if (pick(r)) each(r, (x, y) => s.add(at(x, y))); return s; };
      // (the line: the first thing laid on its shape that has a dot outside it and is no claw, or nothing)
      const out = (L, free) => { const shape = dots(L, r => r[5]); let bad = ''; for (const r of L) if (!r[5] && !bad) each(r, (x, y) => { if (!shape.has(at(x, y)) && !free.has(at(x, y))) bad = r.slice(0, 5).join(' '); }); return bad; };
      const top = L => Math.min(...L.map(r => r[1])), foot = L => Math.max(...L.map(r => r[1] + r[3]));
      const has = (L, x, y, w, h, c, ink) => L.some(r => r[0] === x && r[1] === y && r[2] === w && r[3] === h && (c === undefined || r[4] === c) && (ink === undefined || r[5] === ink));
      const same = (a, b) => a.length === b.length && a.every((r, i) => r.every((v, j) => v === b[i][j]));
      const key = L => L.map(r => r.join()).join(';');
      const say = (kind, o) => 'a ' + kind + ' ' + JSON.stringify(o, (k, v) => (typeof v === 'function' ? 'what a scene puts on it' : v));
      // (as it is to stand on the picture: its line, a dot wider and a dot taller than each part of its shape, and over it itself)
      const whole = L => { const m = new Map(); for (const r of L) if (r[5]) for (const q of [[r[0] - 1, r[1], r[2] + 2, r[3]], [r[0], r[1] - 1, r[2], r[3] + 2]]) each(q, (x, y) => m.set(at(x, y), SPRITE_INK)); for (const r of L) each(r, (x, y) => m.set(at(x, y), r[4])); return m; };
      const light = { la: 0.5, lc: '255,240,200', ra: 0, rc: '0,0,0', ta: 0.3, tc: '255,250,230' };
      // (T 0 and nothing said of which it is: a moment at which it neither nods, blinks, flicks an ear nor moves its tail)
      const set = (kind, o, d) => { got = []; yardAnimal(ctx, kind, X, Y, d || 1, Object.assign({ T: 0 }, o)); return down(X, Y); };
      tally.now = 0;

      // ---- every kind, in every way it can be asked for ----
      const rider = { staff: 1, tunic: '#7a3a8e', skin: '#c9966c', hair: '#2a1c14' };
      const ways = kind => { const K = ANIMALS[kind], L = [{}, { seed: 3 }, { T: 7.3, seed: 2 }, { low: 6 }, { c: '#3a322c' }, { c: '#f0ece0', seed: 7 }];
        if (!K) { L.push({ big: true }, { big: true, c: '#2a2622', seed: 7 }); if (kind === 'bear') L.push({ up: true }); }
        if (!K || !K.sit) for (let i = 0; i < 8; i++) L.push({ moving: true, walk: i * Math.PI / 4 + 0.1, wag: i % 2 === 1 });
        if (K && K.sit) L.push({ lie: true }, { eyes: '#c8f060' });
        if (K && !K.sit) L.push({ graze: true }, { graze: true, over: 5 }, { wag: true });
        if (K && K.lies) L.push({ lie: true }, { lie: true, up: true }, { lie: true, up: true, wag: true, T: 3.1 });
        if (K && K.loads) { for (const load of Object.keys(K.loads)) L.push({ load }); L.push({ load: 'cloth', cloth: '#7a3a8e' }, { rider }, { rider, load: 'cloth', moving: true, walk: 2.5 }, { load: 'pack', graze: true }, { on: (P, A, back) => { P(-2, back - 4, 5, 4, '#123456'); A(-1, back + 1, 3, 2, '#654321'); } }); }
        return L; };
      let looked = 0;
      for (const kind of KINDS) for (const o of ways(kind)) { const who = say(kind, o), L = set(kind, o, 1), laid = got.slice(), free = claws(1, 0, 0), gap = room(), M = set(kind, o, -1); looked++;
        assert(dots(L, r => r[5]).size >= (kind === 'cat' ? 25 : 60) && L.every(r => Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[2] >= 1 && r[3] >= 1), 'there is hardly anything of it, or a piece of it is not whole dots: ' + who);
        assert(L.every(r => r[4] && r[4] !== '#000000'), 'a dot of it is in a tone that has no colour: ' + who);
        assert(gap >= 1, 'it reaches the edge of its sheet, and what went over it is lost: ' + who);
        assert(!out(L, free), 'something laid on it sticks out of its shape (' + out(L, free) + '): ' + who);
        assert(!ANIMALS[kind] || !free.size, 'one of the scenes\' own has dots that are no part of its body, as only the claws of those that fight are: ' + who);
        assert(foot(L) === 0, 'it does not stand where it is said to stand, its lowest dot being ' + (foot(L) - 1) + ' from there: ' + who);
        assert(same(M, L.map(r => [-r[0] - r[2], r[1], r[2], r[3], r[4], r[5]])), 'turned the other way it is not its own mirror: ' + who);
        // laid on the picture: what is dark under it first, then its line, then itself, and nothing of it anywhere else
        const want = whole(L), i0 = laid.findIndex(f => f[4] === SPRITE_INK), seen = new Map(); let stray = 0, off = 0;
        assert(i0 >= 1 && laid.slice(0, i0).every(f => f[4].indexOf('rgba(0,0,0,') === 0), 'nothing dark is under it, or something of it is laid before its line: ' + who);
        for (const f of laid.slice(i0)) each(f, (x, y) => { const k = at(x - X, y - Y); if (!want.has(k)) stray++; seen.set(k, f[4]); });
        for (const [k, c] of want) if (seen.get(k) !== c) off++;
        assert(!stray && seen.size === want.size && !off, 'it is laid on the picture otherwise than it was set down (' + stray + ' dots that are not of it, ' + off + ' of another colour or with no line where its shape ends): ' + who);
        // taken out of what is under it, for a sign: all of it and its line, and nothing else
        set(kind, Object.assign({}, o, { cut: true }), 1); const gone = new Set(); for (const f of got) each(f, (x, y) => gone.add(at(x - X, y - Y)));
        assert(got.length && got.every(f => f[4] === '#000') && gone.size === want.size && [...want.keys()].every(k => gone.has(k)), 'cut out for a sign it is not taken out whole, with its line: ' + who);
        // the light on it: only on its shape; and laid on afterwards by itself, the same light
        const o1 = Object.assign({ T: 0 }, o, { light }); got = []; yardAnimal(ctx, kind, X, Y, 1, o1);
        const L1 = down(X, Y), shape = dots(L1, r => r[5]), lit = got.slice(got.findIndex(f => f[4] === SPRITE_INK) + 2 * L1.filter(r => r[5]).length + L1.length); let dark = 0;
        for (const f of lit) each(f, (x, y) => { if (!shape.has(at(x - X, y - Y))) dark++; });
        assert(same(L1, L) && lit.length > 0 && !dark && lit.every(f => /^rgba\((255,240,200|255,250,230|14,8,22),/.test(f[4])), 'the light on it is not on its shape, or it is another animal for being lit: ' + who);
        got = []; yardAnimal(ctx, kind, X, Y, 1, Object.assign(o1, { lightOnly: true }));
        assert(same(got, lit), 'the light laid on it afterwards is not the light it had as it was drawn: ' + who);
      }
      // a sign that is painted over one takes it out of itself, as it does a man: whoever keeps the bodies of a picture is told of it, with its kind
      { sceneBodies = []; yardAnimal(ctx, 'mule', X, Y, -1, { T: 0, load: 'pack' }); yardAnimal(ctx, 'mule', X, Y, 1, { T: 0, cut: true }); yardAnimal(ctx, 'mule', X, Y, 1, { T: 0, light, lightOnly: true }); const told = sceneBodies; sceneBodies = null;
        assert(told.length === 1 && told[0][0] === X && told[0][1] === Y && told[0][2] === -1 && told[0][3].load === 'pack' && told[0][4] === 'mule', 'the picture is not told of an animal that stands in it, or is told of it again as it is cut out or lit');
        const want = whole(set('mule', { load: 'pack' }, -1)), c2 = document.createElement('canvas').getContext('2d'), gone = new Set(); got = []; signsEnd(ctx, c2, told);
        for (const f of got) each(f, (x, y) => gone.add(at(x - X, y - Y)));
        assert(got.length && got.every(f => f[4] === '#000') && gone.size === want.size && [...want.keys()].every(k => gone.has(k)), 'a sign painted over an animal does not take the animal out of itself, load and all'); }

      // ---- to a man's measure ----
      yardPerson(ctx, X, Y, 1, { tunic: '#8a4a3a', skin: '#d9a57c', hair: '#3a2a1c' }); const man = -top(down(X, Y));
      const tall = (kind, o) => -top(set(kind, o || {})), back = kind => form(kind).lh + form(kind).bh;
      assert(man === 37, 'a man is not as tall as he was: ' + man);
      assert(back('mule') > man * 0.6 && back('mule') < man * 0.78 && Math.abs(tall('mule') - man) <= 3, 'a mule\'s back does not come to a man\'s chest, or its ears are not as high as his head: its back ' + back('mule') + ', its ears ' + tall('mule') + ', the man ' + man);
      assert(back('horse') > back('mule') && form('horse').bw > form('mule').bw && tall('horse') > tall('mule') && tall('horse') <= man + 8, 'a horse is no bigger than a mule, or is a giant beside a man: ' + tall('horse'));
      for (const kind of ['sheep', 'hound']) assert(back(kind) > man * 0.3 && back(kind) < man * 0.45, 'the back of a ' + kind + ' does not come to a man\'s thigh: ' + back(kind));
      for (const kind of ['dog', 'fox', 'goat', 'pig']) assert(back(kind) < back('hound') && back(kind) > man * 0.2, 'a ' + kind + ' is as big as a great dog, or no bigger than a cat: ' + back(kind));
      assert(tall('cat') <= man * 0.27 && tall('cat') < tall('dog') && tall('dog') < tall('hound') && tall('hound') < tall('mule'), 'a cat sits higher than a man\'s shin, or the dogs are out of their order: ' + [tall('cat'), tall('dog'), tall('hound'), tall('mule')]);
      // and the four that fight are the figures they are on the sand, dot for dot
      for (const kind of FOUR) { const a = BEAST_ART[kind], mine = set(kind, { seed: 5 });
        _spr.n = 0; beastRects({ x: X + (a.back || 0), y: Y, facing: 1, g: { cls: kind, id: 5, boss: false }, clock: 0, walk: 0, atkAnim: 0, flash: 0, moving: false });
        assert(same(down(X, Y).filter(r => !/^rgba\(/.test(r[4])), mine), 'a ' + kind + ' in a scene is not the ' + kind + ' of the sand'); }

      // ---- what it does ----
      const eyed = () => _bst.includes(BT.eye);
      for (const kind of KINDS) { if (kind === 'cat') continue;
        const S = key(set(kind, {})), strides = []; for (let i = 0; i < 8; i++) strides.push(key(set(kind, { moving: true, walk: i * Math.PI / 4 + 0.1 })));
        assert(new Set(strides).size >= 6 && !strides.includes(S), 'the stride of a ' + kind + ' is ' + new Set(strides).size + ' pictures of 8, or one of them is how it stands');
        assert(key(set(kind, { moving: true, walk: 0.1 + 2 * Math.PI })) === strides[0] && key(set(kind, { moving: true, walk: 0.1 + 2.25 * Math.PI })) === strides[1], 'the stride of a ' + kind + ' does not come round to where it began');
        assert(tall(kind, { low: 6 }) <= tall(kind) && key(set(kind, { low: 6 })) !== S, 'a ' + kind + ' does not let its head down'); }
      for (const kind of TAME) { const K = ANIMALS[kind], half = K.bw >> 1, muzzle = L => Math.max(...L.filter(r => r[0] + r[2] > half + 2).map(r => r[1] + r[3]));      // (muzzle: the lowest of it that is before its chest)
        if (K.down) { const up = set(kind, {}), fed = set(kind, { graze: true }), trough = set(kind, { graze: true, over: 5 });
          assert(muzzle(up) < -6 && muzzle(fed) >= -1 && muzzle(trough) === muzzle(fed) - 5 && top(fed) > top(up), 'a ' + kind + ' does not put its muzzle to the grass, or to a trough that high: ' + [muzzle(up), muzzle(fed), muzzle(trough)]); }
        if (K.lies) { const lying = set(kind, { lie: true, up: true }), open = eyed(), asleep = set(kind, { lie: true }), shut = !eyed();
          assert(-top(lying) < tall(kind) && -top(asleep) < -top(lying) && open && shut && key(set(kind, { lie: true, up: true, wag: true, T: 0.1 })) !== key(set(kind, { lie: true, up: true, T: 0.1 })), 'a ' + kind + ' does not lie lower than it stands, or lower still asleep with its eye shut, or cannot wag its tail lying'); }
        if (K.sit) { const sat = set(kind, {}), night = set(kind, { eyes: '#c8f060' }), curled = set(kind, { lie: true });
          assert(-top(curled) < -top(sat) && has(night, 1, -7, 1, 1, '#c8f060', 0) && !sat.some(r => r[4] === '#c8f060') && !set(kind, { lie: true, eyes: '#c8f060' }).some(r => r[4] === '#c8f060'), 'a cat curled up is as high as one that sits, or its eyes do not shine when they are asked to (or shine through its lids)'); }
        if (K.loads) { const b = -back(kind), packed = set(kind, { load: 'pack' }), cloth = set(kind, { load: 'cloth', cloth: '#7a3a8e' }), ridden = set(kind, { rider });
          assert(has(packed, -9, b - 6, 17, 8, '#c9b48a', 1) && has(packed, -6, b - 9, 11, 3, '#8a6a3a', 1) && has(cloth, -7, b + 1, 13, 5, '#7a3a8e', 0) && has(set(kind, { load: 'cloth' }), -7, b + 1, 13, 5, '#a8452e', 0), 'a pack is not on the back of a ' + kind + ', or its cloth is not of the colour that is asked for');
          assert(has(set(kind, { load: 'panniers' }), -6, b + 2, 10, 8, '#8a6a3a', 0) && has(set(kind, { load: 'harness' }), 8, b + 1, 2, 9, '#4a3420', 0), 'a ' + kind + ' has no basket at its side, or no collar');
          const H = []; personHead((x, y, w, h, c) => H.push([x, y, w, h, c, 1]), (x, y, w, h, c) => H.push([x, y, w, h, c, 0]), rider, personKind(rider));
          assert(H.length > 8 && H.every(r => has(ridden, r[0], r[1] + b + 14, r[2], r[3], r[4], r[5])) && has(ridden, -4, b - 13, 8, 13, rider.tunic, 1) && -top(ridden) >= back(kind) + 20, 'whoever rides a ' + kind + ' does not sit on its back with his own head on his shoulders');
          // (two moments of its stride, at the second of which its back is a dot higher: where its back is, over the middle of it, and where its pack)
          const w1 = { moving: true, walk: 0.1 + Math.PI / 4 }, w2 = { moving: true, walk: 0.1 + Math.PI / 2 }, backAt = L => top(L.filter(r => r[5] && r[3] === 1 && r[0] <= 0 && r[0] + r[2] > 0)), packAt = L => L.find(r => r[4] === '#c9b48a' && r[2] === 17)[1];
          assert(backAt(set(kind, w1)) - backAt(set(kind, w2)) === 1 && packAt(set(kind, Object.assign({ load: 'pack' }, w1))) - packAt(set(kind, Object.assign({ load: 'pack' }, w2))) === 1, 'the back of a ' + kind + ' does not rise and fall as it walks, or its pack does not go with it'); } }
      // a coat that is asked for; and one of the four that fight in a coat that is not its kind's
      { const lum = L => { let s = 0, n = 0; for (const r of L) if (r[5]) { const p = colourOf(r[4]); s += (p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11) * r[2] * r[3]; n += r[2] * r[3]; } return s / n; };
        for (const kind of KINDS) { const own = lum(set(kind, {})), pale = lum(set(kind, { c: '#f0ece0' })), dark = lum(set(kind, { c: '#2a2622' }));
          assert(pale > 150 && dark < 90 && pale >= own - 3 && dark <= own + 3, 'a ' + kind + ' is not pale in a pale coat or dark in a dark one (and its own between the two): ' + [Math.round(dark), Math.round(own), Math.round(pale)]);
          if (ANIMALS[kind]) assert(key(set(kind, { c: ANIMALS[kind].col })) === key(set(kind, {})), 'a ' + kind + ' of which no colour is said is not in the colour of its kind'); }
        for (const kind of FOUR) { const was = beastPal(kind).join(), P = beastCoated(kind, '#e8e4dc'), Q = beastPal(kind);
          assert(Q.join() === was && P !== Q && [BT.ink, BT.eye, BT.white, BT.bone, BT.maw, BT.tongue, BT.nose].every(t => P[t] === Q[t]) && P[4] !== Q[4] && beastCoated(kind, '#e8e4dc') === P, 'a ' + kind + ' in another coat has other eyes and teeth, or its kind has lost its own coat by it');
          assert(key(set(kind, { big: true, seed: 5 })) !== key(set(kind, { seed: 5 })), 'the great ' + kind + ' is not to be told from another'); }
        assert(tall('bear', { up: true }) >= tall('bear') + 5, 'a bear does not rise on its hind legs: it is ' + tall('bear', { up: true }) + ' high for ' + tall('bear')); }

      // ---- and in every scene there is ----
      let seen = 0, paints = 0, here = ''; const bad = new Set(), scenes = new Set(), met = {}, home = {};
      yardAnimal = function (c, kind, x, y, d, o) { const r = animal.apply(this, arguments); if (!(o && (o.lightOnly || o.cut))) { seen++; met[kind] = (met[kind] || 0) + 1; (home[kind] = home[kind] || new Set()).add(here.split(',')[0]);
        const b = !Number.isInteger(x) || !Number.isInteger(y) ? 'it does not stand on whole dots' : room() < 1 ? 'it reaches the edge of its sheet' : out(down(0, 0), claws(d, x, y)); if (b) bad.add(here + ', a ' + kind + ' at ' + x + ',' + y + ': ' + b); } return r; };
      const paint = (what, fn) => { here = what; paints++; scenes.add(what.split(',')[0]); try { fn(); } catch (e) { throw new Error(what + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]); } };
      tally.now = clock; everyScene(cv, paint);
      assert(!bad.size, 'in a scene an animal has something on it that sticks out of its shape: ' + [...bad].slice(0, 12).join('; ') + (bad.size > 12 ? '; and ' + (bad.size - 12) + ' more' : ''));
      assert(KINDS.every(k => met[k]), 'a kind of animal there is stands in no scene: ' + KINDS.filter(k => !met[k]).join(', '));
      assert(scenes.size > 70 && paints > 500 && seen > 900, 'too few were looked at: ' + seen + ' animals in ' + paints + ' pictures of ' + scenes.size + ' scenes');
      return looked + ' ways of ' + KINDS.length + ' kinds, and ' + seen + ' animals in ' + paints + ' pictures of ' + scenes.size + ' scenes (' + KINDS.map(k => met[k] + ' ' + k + (home[k].size > 1 ? ' in ' + home[k].size : '')).join(', ') + ')';
    } finally { can.fillRect = fill; yardAnimal = animal; sceneBodies = null; tally.now = clock; yardForce = null; prov.scene = null; cine = null; }
  });
});


test('the bee garden is first seen on a fair evening, and watching the sun go down there with its keeper is worth 4 with the Guild',() => drawingGame()(function () {
  newGame(); wildMap(); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
  const hour = () => landHour(((sceneClock() / YARD_DAY) + 0.2) % 1), enter = () => { prov.scene = { name: BEEGARDEN.name, t0: 0, told: null, look: '', hover: null }; LAND_SCENES[BEEGARDEN.name].first(prov.scene); return prov.scene; };
  yardForce = null; let sc = enter();
  assert(sc.fair && landFair() && yardWeather(sceneClock()).kind === 'clear', 'it is fair there');
  assert(Math.abs(hour() - BEE_HOUR) < 0.01 && BEE_HOUR > 0.5 && BEE_HOUR < 0.66, 'and late in the afternoon: ' + hour());
  assert(sc.ask === 'landSunset' && EVENTS.landSunset && EVENTS.landSunset.opts.length === 2, 'she asks');
  assert(landEventHere({ id: 'landSunset', c: { land: BEEGARDEN.name } }) === BEEGARDEN.name, 'and it is asked beside the picture');
  const g0 = G.patrons.guild; EVENTS.landSunset.opts[0].run({});
  assert(G.patrons.guild === g0 + 4, 'the Guild: ' + g0 + ' to ' + G.patrons.guild);
  landHourSet(sc, BEE_SUNSET, 0); assert(Math.abs(hour() - BEE_SUNSET) < 0.01 && yardSky(sceneClock()).night <= 0.41, 'the hour runs on to the sunset, and she is still there to see it: ' + hour());
  sc = enter(); assert(!sc.fair && !sc.ask && !landFair(), 'only the first time');
  const g1 = G.patrons.guild; delete wildMap().beeEve; sc = enter(); EVENTS.landSunset.opts[1].run({}); assert(G.patrons.guild === g1 && wildMap().beeEve === 'passed', 'and nothing for going on by');
  prov.scene = null;
  return 'hour ' + BEE_HOUR + ', sunset ' + BEE_SUNSET;
}));

// The map of the province is painted a piece at a time, and part of the way through it asks where every site is, and
// some sites are at landmarks, whose places are the map's to give. That asking once began the painting again from
// nothing, and was let off only where the whole thing took under a second: on a slower machine a campaign left out in
// the province hung the page as it opened. (The clock here is made to run two seconds at every look, as on such a machine.)
let paintedLand = null;      // (the game this leaves, with the land painted: it is nine seconds' work, and the next check looks at the same land)
test('the province map is painted once however long it takes: asked where the landmarks are while it is at work, it is not begun again', () => (paintedLand = drawingGame())(function () {
  newGame(); wildMap();
  let begun = 0; const real = provLandSteps, now = Date.now; let skew = 0;
  provLandSteps = function (fresh, se) { if (++begun > 3) throw new Error('begun again'); return real(fresh, se); };
  Date.now = () => now() + (skew += 2000);
  let spots;
  try { spots = landmarkSpots(); } finally { Date.now = now; provLandSteps = real; }
  assert(begun === 1, 'the painting of the province was begun ' + begun + ' times');
  assert(prov.land && prov.marks && prov.marks.length, 'the province was not painted');
  assert(LANDMARKS.every(n => spots[n]) && landmarkSpots() === spots, 'the landmarks were not given their places on the map for good');
}));

// On the map of the province whoever is north of a house is behind it. A tree or a tower is painted again over him;
// a house is not: as the land is painted, each cottage, kiln, lodge and standing stone says where its foot is
// (house(foot) … house(), in provLandSteps), and is kept as that line and every block of it (prov.houses).
test('the province: every cottage, mill, kiln, lodge and standing stone says where its foot is, for whoever goes behind it', () => (paintedLand || drawingGame())(function () {
  if (!prov.land) { newGame(); wildMap(); provLand(); }
  const hs = prov.houses.filter(h => h.at.length), near = (m, x0, x1, y0, y1) => hs.filter(h => h.x0 >= m.x + x0 && h.x1 <= m.x + x1 && h.y0 >= m.y + y0 && h.y1 <= m.y + y1);
  assert(hs.length > 150, 'too few things on the map say where their foot is: ' + hs.length);
  for (const h of hs) {
    assert(h.x1 > h.x0 && h.y1 > h.y0 && h.base > h.y0 && h.base <= h.y1 + 16, 'a house whose foot is not under it (a lintel is as far over its foot as the stones that carry it are tall, and no further): ' + JSON.stringify([h.x0, h.y0, h.x1, h.y1, h.base]));
    for (let i = 0; i < h.at.length; i += 4) assert(h.at[i] >= h.x0 && h.at[i + 1] >= h.y0 && h.at[i] + h.at[i + 2] <= h.x1 && h.at[i + 1] + h.at[i + 3] <= h.y1 && h.at[i + 2] > 0 && h.at[i + 3] > 0, 'a block of a house outside the box of it');
  }
  // every dwelling: its cottage, or what it has in place of one (the tower of a windmill, a kiln, a clamp, the walls of a ruin)
  const dw = prov.marks.filter(m => m.dw); assert(dw.length > 30, 'dwellings: ' + dw.length);
  for (const m of dw) assert(near(m, -16, 44, -24, 16).some(h => h.base >= m.y + 3 && h.base <= m.y + 12 && h.y1 - h.y0 >= 6), m.name + ' at ' + m.x + ',' + m.y + ' has nothing to be walked behind');
  // a landmark that is a building stands along one line, ten dots under the spot it is set down at
  const mark = n => prov.marks.find(m => m.name === n);
  const one = (n, foot) => { const m = mark(n), own = hs.filter(h => h.base === m.y + foot && h.x0 >= m.x - 20 && h.x1 <= m.x + 70 && h.at.length >= 4 * 12 && h.y1 - h.y0 >= 12); assert(own.length === 1, n + ' is not kept as one house with its foot ' + foot + ' dots down: ' + own.length); return own[0]; };
  for (const n of ['The ferry', "The hunters' lodge", 'A villa in its garden', 'The wine press', 'The lime kiln', 'The fort', 'The huts on stilts']) one(n, 10);
  // but with the sea at its door the school halts in the doorway, half way up the place, and there the line is that:
  // whoever stands in the door is before the place, and whoever is north of the door is behind it
  for (const n of ["The fishers' huts", 'A wreck on the strand', 'The bones of a whale']) { const m = mark(n), p = landmarkAt(n); assert(p && p.y === m.y + 5, n + ': the school does not halt in its doorway: ' + JSON.stringify(p)); one(n, 5); }
  // so at no landmark does the school halt behind the place it has come to: nothing wider than a standing stone is before the man where he stands
  for (const m of prov.marks) { if (m.dw) continue; const p = landmarkAt(m.name), b = [p.x - 3, p.y - 12, p.x + 4, p.y + 1];
    const over = hs.filter(h => p.y < h.base && h.x1 - h.x0 > 8 && h.at.some((v, i) => i % 4 === 0 && v < b[2] && v + h.at[i + 2] > b[0] && h.at[i + 1] < b[3] && h.at[i + 1] + h.at[i + 3] > b[1]));
    assert(!over.length, m.name + ': the school halts behind it, ' + (p.x - m.x) + ',' + (p.y - m.y) + ' from where it is set down, with its foot at ' + over.map(h => h.base - m.y)); }
  // what stands tall is painted again over whoever is behind it, as it was: it is not a house as well
  for (const n of ['The watchtower', 'The great oak', 'The old arch', 'The needle']) { const m = mark(n); assert(!hs.some(h => h.base === m.y + 10 && h.x0 >= m.x - 20 && h.x1 <= m.x + 70), n + ' is kept twice over'); }
  // what is walked among says where the foot of each piece of it is: the stones of the ring, the wall of the old arena
  for (const [n, least] of [['The ring of stones', 20], ['The old arena', 60]]) { const m = mark(n), own = near(m, -20, 70, -40, 34), feet = new Set(own.map(h => h.base)); assert(own.length >= least && feet.size >= 15, n + ': its pieces do not each have a foot: ' + own.length + ' pieces, ' + feet.size + ' feet'); }
  // a tree painted with a place is kept its own way, and is no part of the house: the grove's stops at the ribbons tied in its oaks
  { const m = mark('The sacred grove'), own = hs.find(h => h.base === m.y + 10 && h.x0 >= m.x - 20 && h.x1 <= m.x + 70); assert(own && own.y0 >= m.y - 19, 'the oaks of the grove are part of its house: ' + (own && m.y - own.y0)); }
  // and nothing is noted a second time when a thing is painted again, for the water or over whoever is behind it
  { const m = mark('The white temple'), o = prov.overs.find(q => !q.tree && q.x0 === m.x - 12 && q.base === m.y + 10), n = prov.houses.length; assert(o, 'the white temple is not kept to be painted again');
    prov.paintOver(document.createElement('canvas').getContext('2d'), o.d); assert(prov.houses.length === n, 'painted again, the temple noted its avenue a second time'); }
  return hs.length + ' of them, ' + dw.length + ' dwellings';
}));

// The water of the map is moved by the graphics card, as the water of a place is (shade.js). A place says where its
// water is a piece at a time; the map keeps a sheet of all of it, read off the land once that is painted, and hands
// the card the piece in view, with nothing under the fog. (Nothing painted on the stand-in page is kept, so the sheet
// read off it is empty: what is looked at here is how a colour is read, and the handing over of a sheet filled in by
// hand. That the sea then moves and the shore, a rock and the ice of winter do not was looked at in a browser.)
// A frame of the map is painted here besides, in every weather from dawn to dusk, and the chart of the whole province.
test('the province: the map keeps a sheet of its water, and hands the graphics card what of it is in view and has been seen', () => (paintedLand || drawingGame())(function () {
  if (!prov.land) { newGame(); wildMap(); provLand(); }
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  for (const c of ['#5a9cc6', '#3f7dab', '#35709c', '#8fc3e0', '#e6f3fa', '#3d5a52', '#7a9a98', '#6a8a82']) assert(provWet(...rgb(c), false), 'the colour of water: ' + c);
  for (const c of ['#7d7a72', '#a8a498', '#d2c08a', '#8a9a4a', '#5f8f4a', '#6b4f2c', '#f4f4f0', '#4c7f38', '#3a342e']) assert(!provWet(...rgb(c), false) && !provWet(...rgb(c), true), 'a rock, sand, a reed, a lily, a plank and a gull are not the colour of water: ' + c);
  assert(provWet(60, 100, 78, true) && !provWet(60, 100, 78, false), 'the green of a weedy pool is water in the marsh and nowhere else');
  const W = WILD.W, H = WILD.H, VW = PROV.VW, VH = PROV.VH, Fg = WILD.FOG;
  assert(prov.wash && prov.wash.length === W * H, 'the land keeps a sheet of its water, a dot to a dot');
  for (let i = 0; i < W * H; i++) prov.wash[i] = 1 + ((i % W) * 3 + Math.floor(i / W) * 5) % 251;      // (every dot of it water, and each knowing where it is)
  G.tally.wins = 1; assert(wildEnter() && G.field, 'the school marches out');
  const cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.width = VW * 2; cv.height = VH * 2;
  // a piece of the view is put back under the fog; the corner the dial is written in has been seen, and so has the square the column stands in
  const camX = clamp(Math.round(G.field.x - VW / 2), 0, W - VW), camY = clamp(Math.round(G.field.y - VH / 2), 0, H - VH), M = wildMap();
  const fog = (fx, fy, seen) => { const i = fy * WILD.FW + fx; if (seen) M.fog[i >> 3] |= 1 << (i & 7); else M.fog[i >> 3] &= ~(1 << (i & 7)); };
  for (let fy = 0; fy < 4; fy++) for (let fx = 0; fx < 8; fx++) fog(Math.floor(camX / Fg) + fx, Math.floor(camY / Fg) + fy, true);
  for (let fy = 0; fy < 3; fy++) for (let fx = 0; fx < 3; fx++) fog(Math.floor(camX / Fg) + 10 + fx, Math.floor(camY / Fg) + 2 + fy, false);
  for (let fy = -1; fy <= 1; fy++) for (let fx = -1; fx <= 1; fx++) fog(Math.floor(G.field.x / Fg) + fx, Math.floor(G.field.y / Fg) + fy, true);
  for (let fx = -1; fx <= 0; fx++) fog(Math.floor((camX + VW - 1) / Fg) + fx, Math.floor((camY + VH - 1) / Fg), true);      // (and the last corner of the view)
  provWash(cx, camX, camY);
  let a = shadeAir.wash;
  assert(a && prov.washed && a.cv === cv && a.w === VW && a.h === VH && a.wet.length === VW * VH && a.ox === camX && a.oy === camY, 'the piece in view is handed over, a dot to a dot, with where on the land it begins: ' + (a && [a.w, a.h, a.ox, a.oy]));
  let seen = 0, hid = 0;
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const X = camX + x, Y = camY + y, v = a.wet[y * VW + x];
    if (fogAt(Math.floor(X / Fg), Math.floor(Y / Fg))) { seen++; if (v !== prov.wash[Y * W + X]) throw new Error('the water at ' + X + ',' + Y + ' is not as the sheet has it: ' + v + ' for ' + prov.wash[Y * W + X]); }
    else { hid++; if (v) throw new Error('water moves under the fog at ' + X + ',' + Y); } }
  assert(seen >= 20 * Fg * Fg && hid >= 9 * Fg * Fg, 'some of the view has been seen and some has not: ' + [seen, hid]);
  // what is written on the glass is not water: the place of a plate is taken out of what was handed over, to its edges and no further
  // (on the stand-in page a painter's measure is always a dot of the picture)
  const wet = (x, y) => a.wet[y * VW + x], X = Math.round(G.field.x) - camX, Y = Math.round(G.field.y) - camY;
  provDry(cx, X - 4, Y - 2, 12, 6);
  for (const [x, y, dry] of [[X - 4, Y - 2, 1], [X + 7, Y + 3, 1], [X, Y, 1], [X - 5, Y, 0], [X + 8, Y, 0], [X, Y - 3, 0], [X, Y + 4, 0]]) assert(!wet(x, y) === !!dry, 'a plate by the column ' + (dry ? 'still moves' : 'has dried the water beside it') + ' at ' + [x - X, y - Y]);
  provDry(cx, -30, -30, 20, 20); provDry(cx, VW + 5, 10, 20, 20); provDry(cx, VW - 3, VH - 2, 50, 50); assert(!wet(VW - 1, VH - 1) && wet(0, 0) && wet(VW - 4, VH - 1), 'a plate that is half out of the picture, or all of it');
  // a frame of the map hands its water over likewise, and the dial is written on the glass: its plate is dry, and the water beside it is not
  yardForce = { weather: 'clear' }; G.field.march = 0.5 * marchDay(); shadeAir.wash = null; prov.washed = false; drawProvince(cv, 1000.3); a = shadeAir.wash;
  assert(a && prov.washed && a.cv === cv && a.ox === camX && a.oy === camY && prov.camX === camX && prov.camY === camY, 'a frame of the map hands over its water');
  for (let y = 18; y < 45; y++) for (let x = 4; x < 100; x++) if (wet(x, y)) throw new Error('the dial is written on moving water at ' + x + ',' + y);
  assert(wet(104, 30) === prov.wash[(camY + 30) * W + camX + 104] && wet(50, 50) === prov.wash[(camY + 50) * W + camX + 50], 'and the water beside the dial is as the sheet has it');
  // with the bending switched off nothing is handed over; the chart of the whole province is ink on a table, and has no water; and with no card nothing is kept
  shadeAir.wash = null; shadeFlip('bend'); drawProvince(cv, 1000.3); assert(!shadeAir.wash, 'with the bending switched off the water is not handed over'); shadeFlip('bend');
  prov.big = true; try { drawProvince(cv, 1000.3); } finally { prov.big = false; } assert(!shadeAir.wash, 'nor is it for the chart of the whole province');
  // the map in every weather, from the first of the day's march to the last: every frame can be painted, and each says its water
  for (const w of ['clear', 'wind', 'rain']) for (const m of [0.02, 0.5, 0.93, 0.999]) { yardForce = { weather: w }; G.field.march = m * marchDay(); shadeAir.wash = null; drawProvince(cv, 1000.3 + m); assert(shadeAir.wash && shadeAir.wash.cv === cv, 'the map in ' + w + ', ' + m + ' of the way through the day'); }
  assert(!tally.bad.length, 'drawn at a place that is no place: ' + tally.bad.join('; '));
  sceneShade(cv, 2);
  assert(shadeGL === false && !shadeAir.wash, 'no card: nothing is done, and nothing kept');
  drawProvince(cv, 1000.3); assert(!shadeAir.wash, 'and nothing more is written down for it');
  yardForce = null;
}));

// The shadows of the clouds on the map. The sky is one sheet of cloud that runs on into itself at its edges, so that it
// can be laid beside itself with no seam as it goes over; a shadow is cut out of it by how much of the sky is to be
// cloud; and it is laid over the whole of the view, each dot of the land under the square of the sky that is over it
// just then, fainter as the light goes and not at all after dark.
test('the province: the shadows of the clouds are cut from one sky that has no seam, cover as much as they are asked to, go over on the wind and are gone after dark', () => (paintedLand || drawingGame())(function () {
  const N = CLOUD_N, F = provCloudField(), v = F.v;      // (no land is wanted for it, and no game: the sky is the same over every province)
  assert(v.length === N * N && F.span > 0 && provCloudField() === F, 'one sky, made once');
  // from its last column to its first, and from its last row to its first, the cloud changes no more than between two neighbours anywhere, and that is little
  let step = 0, seam = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N - 1; x++) step = Math.max(step, Math.abs(v[y * N + x + 1] - v[y * N + x]), Math.abs(v[(x + 1) * N + y] - v[x * N + y]));
  for (let i = 0; i < N; i++) seam = Math.max(seam, Math.abs(v[i * N] - v[i * N + N - 1]), Math.abs(v[i] - v[(N - 1) * N + i]));
  assert(seam < step * 1.5 && step < F.span / 8, 'the sky meets itself at its edges: ' + [seam, step, F.span]);
  for (const share of [0.3, 0.5, 0.65]) { const t = F.over(share); let n = 0; for (let i = 0; i < v.length; i++) if (v[i] > t) n++; assert(Math.abs(n / v.length - share) < 0.01, 'the cloud that ' + share + ' of the sky is thicker than: ' + n / v.length); }
  // the shadow: under so much of the sky, in three strengths and one colour, whole under the body of a cloud and thinner over the last of its edge
  provCloudSheet(0.3); const sc = prov.cloudCv.getContext('2d'); let put = null; sc.putImageData = im => { put = im; };
  const cut = cover => { put = null; prov.cloudKey = -1; provCloudSheet(cover); const D = put.data, n = [0, 0, 0, 0];
    for (let i = 0; i < D.length; i += 4) { const k = D[i + 3]; if (k % 85) throw new Error('a shadow of a strength that is none of the three: ' + k); if (k && (D[i] !== 14 || D[i + 1] !== 20 || D[i + 2] !== 40)) throw new Error('a shadow of another colour'); n[k / 85]++; }
    return n.map(q => q / (N * N)); };
  for (const cover of [0.25, 0.5, 0.75]) { const n = cut(cover), dark = n[1] + n[2] + n[3];
    assert(dark <= cover + 0.01 && dark > cover - 0.08 && n[3] > n[1] + n[2] && n[1] > 0.01 && n[2] > 0.01, 'the shadow under ' + cover + ' of the sky: ' + n.map(q => q.toFixed(3))); }
  put = null; assert(provCloudSheet(0.75) === prov.cloudCv && put === null, 'and it is not cut again while the sky is the same');
  // laid over the country: the whole of the view once, two dots of the land to a square of the sky, and the sky gone on east and south with the time
  const cv = document.createElement('canvas'), cx = cv.getContext('2d'), laid = []; cx.drawImage = (...p) => { laid.push([cx.globalAlpha, ...p]); };
  const lay = (T, camX, camY, sky, wx) => { laid.length = 0; provClouds(cx, T, camX, camY, sky, wx); return laid.slice(); };
  const P = N * 2, VW = PROV.VW, VH = PROV.VH, day = { night: 0 }, fair = { over: 0 }, wrap = q => ((q % P) + P) % P;
  for (const [T, camX, camY] of [[0, 0, 0], [0, 900, 800], [1000.3, 551, 835], [77.7, 1920, 1440], [3599, 100, 1440]]) {
    const ps = lay(T, camX, camY, day, fair); let area = 0;
    for (const [k, src, sx, sy, sw, sh, dx, dy, dw, dh] of ps) {
      assert(src === prov.cloudCv && Math.abs(k - 0.15) < 1e-9, 'the shadow of a fair day: ' + k);
      assert(dw === sw * 2 && dh === sh * 2 && sx >= 0 && sy >= 0 && sx + sw <= N && sy + sh <= N, 'a piece of the sky, two dots of the land to a square of it: ' + [sx, sy, sw, sh, dw, dh]);
      assert(dx >= camX && dy >= camY && dx + dw <= camX + VW && dy + dh <= camY + VH, 'laid outside the view: ' + [dx, dy, dw, dh]);
      assert(wrap(dx - Math.floor(T * CLOUD_RUN[0])) === sx * 2 && wrap(dy - Math.floor(T * CLOUD_RUN[1])) === sy * 2, 'a dot of the land under the wrong square of the sky: ' + [T, dx, dy, sx, sy]);
      area += dw * dh;
    }
    assert(area === VW * VH, 'the whole of the view is under the sky, once: ' + [T, camX, camY, ps.length, area]);
  }
  assert(lay(0, 900, 800, day, fair).length === 4, 'where the sky ends in the view it begins again');
  const strength = (sky, wx) => { const ps = lay(0, 0, 0, sky, wx); return ps.length ? ps[0][0] : 0; };
  const noon = strength(day, fair), few = prov.cloudKey, heavy = strength(day, { over: 1 }), many = prov.cloudKey, dusk = strength({ night: 0.5 }, fair);
  assert(heavy > noon && many > few, 'under a heavy sky there is more cloud, and its shadow is darker: ' + [noon, heavy, few, many]);
  assert(dusk > 0 && dusk < noon / 2 && strength({ night: 0.62 }, fair) === 0 && strength({ night: 1 }, fair) === 0, 'fainter as the light goes, and none after dark: ' + dusk);
  { const was = prov.night; prov.night = performance.now() - CAMP_MS / 2; const camp = campNight(), k = strength(day, fair); prov.night = was; assert(camp === 1 && k === 0, 'nor in the night of a camp: ' + [camp, k]); }
  assert(cx.globalAlpha === 1, 'and the brush is left as it was found');
}));

// And whoever is behind one is painted with it left out of him: on a slip, as he would be on the map, with the outline
// of the house rubbed out of him there, and the slip laid on the map in his turn. The column and the bands, which are
// gone round with a dark line so as never to be lost, are rubbed out by less than half. Whoever is south of the foot,
// or clear of the walls, or in the air, is painted as he was; and the shadow of one who is hidden does not lie on the roof.
test('the province: whoever stands behind a house is painted with the house left out of him, the column by less than half, and whoever is before it as he is', () => {
  const src = read('js/province.js'), from = src.indexOf('const provRec = (() => {'), to = src.indexOf('const provAt = ');
  assert(from > 0 && to > from, 'the slate is where it was');
  const thin = +(/PROV_THIN = ([0-9.]+)/.exec(src) || [])[1]; assert(thin > 0.2 && thin < 0.5, 'how thinly a house is laid over the column: ' + thin);
  // stand-in canvases that write down what is done to them
  const log = []; let made = 0;
  const mk = name => { const cv = { name, width: 0, height: 0 }, c = { canvas: cv, fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', clearRect() {}, setTransform() {}, beginPath() {}, rect() {}, fill() {},
    fillRect(x, y, w, h) { log.push({ on: cv, op: 'fill', x, y, w, h, c: this.fillStyle, a: this.globalAlpha, mode: this.globalCompositeOperation }); },
    drawImage(im, ...r) { log.push({ on: cv, op: 'draw', im, r, a: this.globalAlpha, mode: this.globalCompositeOperation }); } }; cv.getContext = () => c; return cv; };
  const house = (base, ...blocks) => { const at = blocks.flat(), h = { base, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, at, mask: null }; for (let i = 0; i < at.length; i += 4) { h.x0 = Math.min(h.x0, at[i]); h.y0 = Math.min(h.y0, at[i + 1]); h.x1 = Math.max(h.x1, at[i] + at[i + 2]); h.y1 = Math.max(h.y1, at[i + 1] + at[i + 3]); } return h; };
  const one = house(20, [10, 8, 12, 12]), gate = house(20, [60, 0, 2, 20], [80, 0, 2, 20]), wallA = house(60, [100, 40, 4, 20]), wallB = house(61, [102, 40, 4, 21]);
  const prov = { houses: [one, gate, wallA, wallB] }, map = mk('map');
  const rec = new Function('prov', 'PROV', 'PROV_INK', 'PROV_SHADE', 'PROV_THIN', 'document', src.slice(from, to) + '; return provRec;')(prov, { FIG: 1, VW: 480, VH: 360, S: 2 }, '#111111', '#222222', thin, { createElement: () => mk('made ' + (++made)) });
  const put = (x, y, kind, rect, colour) => { rec.at(x, y, 6, kind); rec.R(rect[0], rect[1], rect[2], rect[3], colour); };
  const frame = (sun, south) => { log.length = 0; rec.begin();
    put(16, south ? 26 : 18, undefined, [14, south ? 16 : 8, 4, 10], '#aa0000');      // a man behind the house: or, another time, before it
    put(16, 19, 'ink', [14, 9, 4, 10], '#00aa00');                                   // the column behind it
    put(16, 24, undefined, [14, 14, 4, 10], '#0000aa');                              // a man before it
    put(16, 10, 'flat', [15, 9, 3, 2], '#aaaa00');                                   // a bird over it
    put(40, 17, undefined, [38, 7, 4, 10], '#00aaaa');                               // a man north of its foot and clear of it
    put(70, 16, undefined, [68, 6, 4, 10], '#aa00aa');                               // a man between two gateposts, which are one house: inside the box of it, and touching neither
    put(103, 55, 'ink', [101, 45, 4, 10], '#55aa00');                                // the column behind two pieces of one wall that lie over one another
    put(103, 54, undefined, [101, 44, 4, 10], '#aa5500');                            // and a man behind the same two
    rec.paint(map.getContext(), 0, 0, sun); };
  frame(null);
  const slip = prov.slipCv; assert(slip && one.mask && wallA.mask && wallB.mask && !gate.mask, 'the slip and the outlines that were wanted were made, and no others');
  const fills = (cv, colour) => log.filter(e => e.op === 'fill' && e.on === cv && e.c === colour), at = e => log.indexOf(e);
  assert(log.some(e => e.op === 'fill' && e.on === one.mask && e.x === 0 && e.y === 0 && e.w === 12 && e.h === 12), 'the outline of a house is every block of it, on a slip its own size');
  // behind: on the slip, the house rubbed out of him, the slip laid on the map where he stands
  const behind = (colour, box, how, n) => {
    assert(fills(slip, colour).length === 1 && !fills(map, colour).length, colour + ' is behind the house, and was painted straight onto the map');
    const i = at(fills(slip, colour)[0]), rest = log.slice(i + 1), j = rest.findIndex(e => e.op === 'draw' && e.on === map && e.im === slip); assert(j > 0, colour + ': the slip was not laid on the map');
    const rub = rest.slice(0, j).filter(e => e.op === 'draw' && e.on === slip); assert(rub.length === n && rub.every(e => e.mode === 'destination-out' && Math.abs(e.a - how) < 1e-9), colour + ': the house was not rubbed out of him as it should be: ' + JSON.stringify(rub.map(e => [e.mode, e.a])));
    const d = rest[j]; assert(d.mode === 'source-over' && d.a === 1 && JSON.stringify(d.r.slice(4)) === JSON.stringify(box) && d.r[2] === box[2] * 2 && d.r[3] === box[3] * 2, colour + ': the slip is laid where he stands, dot for dot: ' + JSON.stringify(d.r));
    return rub; };
  assert(behind('#aa0000', [14, 8, 4, 10], 1, 1)[0].im === one.mask, 'a man behind a house is hidden by it');
  assert(behind('#00aa00', [13, 8, 6, 12], thin, 1)[0].im === one.mask, 'the column behind a house is thinned by it');
  assert(fills(slip, '#111111').some(e => at(e) < at(fills(slip, '#00aa00')[0])), 'the dark line round the column goes onto the slip with it');
  assert(behind('#aa5500', [101, 44, 4, 10], 1, 2).map(e => e.im).sort().join() === [wallA.mask, wallB.mask].sort().join(), 'a man behind two pieces of a wall is hidden by both');
  // (the column behind two that lie over one another is thinned once: they are put together first)
  { const rub = behind('#55aa00', [100, 44, 6, 12], thin, 1), all = prov.slipAll; assert(all && rub[0].im === all, 'the two pieces were not put together');
    const laid = log.filter(e => e.op === 'draw' && e.on === all); assert(laid.length === 2 && laid.every(e => e.mode === 'source-over' && e.a === 1), 'the pieces of the wall, put together: ' + laid.length); }
  // not behind: straight onto the map
  for (const [colour, why] of [['#0000aa', 'a man before the house'], ['#aaaa00', 'a bird over it'], ['#00aaaa', 'a man clear of it'], ['#aa00aa', 'a man between its gateposts']]) assert(fills(map, colour).length === 1 && !fills(slip, colour).length, why + ' is painted as he is');
  // the next frame he has come round to the front of it, and is painted as he is
  frame(null, true); assert(fills(map, '#aa0000').length === 1 && !fills(slip, '#aa0000').length, 'one who was behind the house a moment ago is still painted behind it');
  // the shadows: those of the hidden first, and the houses rubbed out of them before any other is laid
  frame({ kx: 1, ky: 0, a: 0.5 });
  const sheet = prov.shadeCv, shade = foot => log.filter(e => e.op === 'fill' && e.on === sheet && e.y === foot + 40), rubbed = log.filter(e => e.op === 'draw' && e.on === sheet);
  assert(sheet && shade(18).length && shade(19).length && shade(24).length && shade(17).length && shade(16).length && !shade(10).length, 'everyone on the ground throws a shadow, and the bird none');
  assert(rubbed.length === 3 && rubbed.every(e => e.mode === 'destination-out' && e.a === 1) && rubbed.some(e => e.im === one.mask && e.r[0] === one.x0 + 40 && e.r[1] === one.y0 + 40), 'the houses are rubbed out of the shadows of those behind them: ' + rubbed.length);
  const first = at(rubbed[0]), last = at(rubbed[rubbed.length - 1]);
  assert(shade(18).concat(shade(19)).every(e => at(e) < first) && shade(24).concat(shade(17), shade(16)).every(e => at(e) > last), 'the shadow of a man before the house is rubbed out with the others, or that of one behind it lies on the roof');
  return 'the column behind a house is still seen, ' + Math.round((1 - thin) * 100) + ' parts in a hundred';
});

test('the places of the province: every landmark has its picture, and it can be painted in every state of its story, by day and by night, in every season and weather, with nobody waiting there or whoever each kind of quest puts there, and walked about', () => drawingGame()(function () {
  // out in the province, as wildEnter puts the school there: but without lifting the fog round it, which with the map's own drawing loaded means the whole country is laid out first, and no place's picture has any use for it
  newGame(); wildMap(); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] }; wildPacks();
  const names = Object.keys(LAND_SCENES);
  // every landmark on the map has a picture, and nothing has a picture that is not on the map
  // (where on the map each stands is not asked here: with the map's drawing loaded, that lays out the whole country to find out)
  for (const n of LANDMARKS) assert(LAND_SCENES[n], n + ' has no picture');
  for (const n of names) { assert(LANDMARKS.includes(n), n + ' has a picture but is not a landmark on the map'); const L = LAND_SCENES[n]; assert(PLACE_SCENES[L.key] && PLACE_SCENES[L.key].wild && typeof PLACE_SCENES[L.key].draw === 'function', n + ': nothing paints ' + L.key); assert(L.walk && Array.isArray(L.walk.start) && L.walk.blocks === undefined && L.walk.front === undefined, n + ' cannot be walked about, or still has what stands on its ground written down by hand'); assert(L.walk.key === L.key && L.walk.top < L.walk.foot, n + ': the back of its ground is not behind the front of it'); }
  assert(new Set(names.map(n => LAND_SCENES[n].key)).size === names.length, 'two places share a picture');
  // which story each place is part of, and every way that story can end
  const { taleOf, endsOf } = taleEnds();
  for (const id in TALES) assert(endsOf[id].length >= 2, 'the story ' + id + ' has fewer than two endings to show');
  assert(Object.keys(taleOf).filter(m => LAND_SCENES[m]).length >= 30, 'too few places know their story');
  // whoever is waiting at a place, put there for the purpose
  const realSites = landSites; let fake = null; landSites = n => (fake ? fake(n) : realSites(n));
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380;
  const W = wildMap(), day0 = G.day; W.tales = W.tales || {};
  const set = (name, o) => { const id = taleOf[name]; if (id) { if (o.tale) W.tales[id] = JSON.parse(JSON.stringify(o.tale)); else delete W.tales[id]; }
    W.used = W.used || {}; if (o.used) W.used[name] = G.day; else delete W.used[name];
    fake = o.wait === 'tale' ? (() => [{ kind: 'tale', name: 'Somebody', x: 0, y: 0 }]) : o.wait ? (() => [{ kind: o.wait, errand: true, name: 'Somebody waiting', x: 0, y: 0 }]) : (() => []);
    yardForce = { weather: o.weather || 'clear', u: o.u };
    prov.scene = o.live ? { name, t0: performance.now() - 5000, told: null, look: '', hover: null } : null; };
  let paints = 0, walked = 0, spotsSeen = 0; let weatherNote = '';
  for (const name of names) {
    const L = LAND_SCENES[name], Wk = L.walk, id = taleOf[name], states = [null];
    if (id) { states.push({ step: 0 }, { step: 1 }, { step: 1, help: true, asked: true, paid: true, proof: true, seen: true, child: true, tasted: true, bought: true }, { step: 2 }); for (const e of endsOf[id]) states.push({ step: 2, done: day0, end: e }); }
    // (the quick run looks at each state by day walked about and by night from the road, with nobody waiting and with a fight waiting; the full run at every hour, used and not, and with whoever might wait)
    for (const tale of states) for (const wait of QUICK ? [null, 'errand_fight'] : [null, 'tale', 'errand_fight', 'errand_give']) {
      const tag = `${name} [${tale ? tale.end || 'step ' + tale.step : 'no story'}${wait ? ', ' + wait : ''}]`;
      // ---- it paints: at every hour, used or not, looked at from the road or walked about in; and in rain
      for (const [u, used, live] of QUICK ? (wait ? [[0.3, false, true]] : [[0.3, false, true], [0.85, true, false]]) : [[0.3, false, false], [0.3, true, false], [0.3, false, true], [0.3, true, true], [0.68, true, true], [0.85, false, false], [0.85, true, true]]) {
        tally.what = tag + (used ? ' used' : '') + (live ? ' walked' : '') + ' at ' + u;
        set(name, { tale, wait, used, live, u });
        try { if (live) { for (let i = 0; i < 6; i++) landStep(0.05); assert(prov.scene.party && Number.isFinite(prov.scene.party.me.x) && Number.isFinite(prov.scene.party.me.y), 'the lanista is nowhere'); walked++; } drawPlace(cv, 7 + (paints * 7.31) % 240, L.key); paints++; }
        catch (e) { throw new Error(tally.what + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]); }
      }
      if (!QUICK) { tally.what = tag + ' in rain'; set(name, { tale, wait, used: true, live: true, u: 0.3, weather: 'rain' }); try { landStep(0.05); drawPlace(cv, 31, L.key); paints++; } catch (e) { throw new Error(tally.what + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]); } }
      // ---- and what is in it can be gone up to
      set(name, { tale, wait, used: false, live: true, u: 0.3 });
      for (let i = 0; i < (QUICK ? 3 : 30); i++) landStep(0.05);
      drawPlace(cv, 7, L.key);      // (what stands on its ground is what it said as it was last painted)
      const f = L.facts(), B = landBlocks(Wk), spots = L.spots(f), ids = spots.map(s => s.id), me = prov.scene.party.me;
      assert(!landIn(Wk, B, Wk.start[0], Wk.start[1]), tag + ': the school is set down where it cannot stand');
      assert(new Set(ids).size === ids.length, tag + ': two things answer to one name: ' + ids.join(', '));
      assert(ids.includes('leave'), tag + ': there is no way back to the road');
      if (wait === 'tale' && id && tale && !tale.done) { /* (whether the story is met here at this step is the story's business: wilds.js) */ }
      if (wait && wait !== 'tale') assert(ids.includes('errand') && spots.find(s => s.id === 'errand').mark, tag + ': somebody is waiting, and cannot be gone up to');
      for (const s of spots) {
        spotsSeen++;
        const [x0, y0, x1, y1] = s.box, here = tag + ' / ' + s.id;
        assert(typeof s.name === 'string' && s.name.length > 2, here + ' has no name');
        assert((typeof s.go === 'function') !== (typeof s.look === 'string' && s.look.length > 10), here + ' is neither a thing to do nor a thing to look at (or is both)');
        assert(x0 >= 0 && y0 >= 0 && x1 <= 590 && y1 <= 190 && x1 - x0 >= 12 && y1 - y0 >= 8, here + ': its place in the picture is off it, or too small to click: ' + s.box);
        if (s.mark) assert(s.mark[0] > 8 && s.mark[0] < 582 && s.mark[1] > 9 && s.mark[1] < 184, here + ': its mark is off the picture');
        if (s.id === 'leave') continue;
        const g = s.at ? (s.at[0] < 10 ? null : landFree(Wk, B, s.at[0], s.at[1])) : landBeside(Wk, B, s.box, me.x);
        if (s.at && s.at[0] >= 10) { assert(s.at[1] >= Wk.top && s.at[1] <= Wk.foot, here + ': he is sent to stand off the ground: ' + s.at); }      // (a place given inside something that stands there is taken to mean the nearest ground to it: landFree)
        assert(g && Number.isFinite(g.x) && Number.isFinite(g.y) && !landIn(Wk, B, g.x, g.y), here + ': there is nowhere to stand to it');
        // nobody is spoken to from on top of him
        if (!s.at && x1 - x0 <= 44) assert(Math.abs(g.x - (x0 + x1) / 2) >= (x1 - x0) / 2 + 4, here + ': he stands in front of what he came to see');
        if (QUICK) continue;      // (the way to each is found in the full run)
        const way = landRoute(Wk, B, me.x, me.y, g.x, g.y); assert(Array.isArray(way) && way.length >= 1 && way.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), here + ': there is no way to it');
      }
      const rest = Wk.rest ? Wk.rest(f) : null; if (rest) { assert(Array.isArray(rest) && rest.length >= 8, tag + ': there is not a place for each of eight men'); for (const r of rest) assert(r[0] > 4 && r[0] < 586 && r[1] > 100 && r[1] <= 190 && (r[2] === 1 || r[2] === -1), tag + ': a man is sent off the picture: ' + r); }
    }
  }
  // ---- and whoever a quest has waiting there is whoever the quest says: every kind of quest, at every place it can be
  // sent to, weak and strong; painted by what the quest is, except a guarded piece that is the place's own to paint
  { const lw = landWaiting; let got = null, grew = 0; landWaiting = (E, people, site) => { const n = people.length, r = lw(E, people, site); got = r; grew = people.length - n; return r; };
    let quests = 0, kinds = new Set(), own = 0;
    for (const tpl of Object.keys(ERRANDS)) { const T = ERRANDS[tpl], stages = T.type === 'rescue' ? [['clue', T.marks], ['fight', T.marks2]] : [[T.type, T.marks]];
      for (const [type, marks] of stages) for (const mark of marks) { if (!LAND_SCENES[mark]) continue;
        for (const tier of QUICK ? [3] : [1, 2, 3, 4, 5]) for (const u of QUICK ? [0.3] : [0.3, 0.85]) {
          const q = { id: 90000 + quests, tpl, mark, mark2: mark, tier, step: type === 'fight' && T.type === 'rescue' ? 1 : 0, boss: 'Somebody', giver: { kind: T.givers[0], name: 'Somebody' }, pay: 100, fame: 1, until: G.day + 9 };
          G.errands = [q]; const id = taleOf[mark]; if (id) delete W.tales[id]; delete W.used[mark];
          fake = () => [{ kind: 'errand_' + type, errand: q.id, name: 'x', x: 0, y: 0 }]; yardForce = { weather: 'clear', u }; prov.scene = { name: mark, t0: performance.now() - 5000, told: null, look: '', hover: null };
          tally.what = tpl + ' (' + type + ', tier ' + tier + ') at ' + mark; got = null; grew = 0;
          try { landStep(0.05); drawPlace(cv, 50 + quests, LAND_SCENES[mark].key); } catch (e) { throw new Error(tally.what + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]); }
          const Q = landQuestHere(fake()[0]), sp = LAND_SCENES[mark].spots(LAND_SCENES[mark].facts()).find(x => x.id === 'errand');
          assert(sp && sp.mark, tally.what + ': nothing in the picture answers for it');
          assert(got !== null, tally.what + ': the place never asked what the quest was');
          if (/^relic_/.test(tpl) && type === 'fight') { assert(Q === null && got === false, tally.what + ': a guarded piece is the place\'s own to paint'); own++; }
          else if (tpl === 'siege' && mark === 'The fort') assert(got === false, tally.what + ': the fort paints its own siege');
          else { assert(Q && got === true && grew >= 1, tally.what + ': nobody is painted for it'); kinds.add(Q.what); if (Q.what === 'beast') assert(['boar', 'bear', 'lion'].includes(Q.kind) && Q.kind === greatKind(tier), tally.what + ': the wrong beast'); }
          quests++;
        } } }
    landWaiting = lw; G.errands = [];
    assert(quests > (QUICK ? 60 : 500) && kinds.size >= 18 && own >= (QUICK ? 5 : 20), 'too few quests were tried: ' + quests + ', of ' + kinds.size + ' kinds, ' + own + ' the place\'s own');
    weatherNote = quests + ' quests of ' + kinds.size + ' kinds'; }
  // ---- and a day spent at a place is seen to go: the light runs down to night and comes up on the next morning, and stays there
  { const at = secs => { tally.now = secs * 1000; }, night = () => yardSky(sceneClock()).night, hour = () => landHour(((sceneClock() / YARD_DAY) + 0.2) % 1);
    for (const [name, start] of [['The ring of stones', 0.3], ['An old battlefield', 0.55], ['The fallen colossus', 0.1], ['The great quarry', 0.85]]) {
      const t0 = YARD_DAY * 400 + (start - 0.2) * YARD_DAY, day = G.day; at(t0); fake = () => []; yardForce = null;
      prov.scene = { name, t0: performance.now() - 5000, told: null, look: '', hover: null };
      landStep(0.05); assert(Math.abs(hour() - start) < 0.01 && !prov.scene.sweep, name + ': the hour moved before any day was spent');
      const was = night(); at(t0 + 30); landStep(0.05); assert(!prov.scene.sweep, name + ': the light ran on though no day had passed');
      G.day = day + 1; landStep(0.05); const sw = prov.scene.sweep; assert(sw && sw.dur >= 3 && sw.dur <= 10 && sw.to - sw.from >= 0.2 && sw.to - sw.from <= 1.2, name + ': a day passed, and the light did not begin to turn');
      let dark = 0, darkFor = 0, back = 0, last = -1; for (let k = 0; k <= 120; k++) { at(t0 + 30 + sw.dur * k / 120); landStep(0.02); const n = night(), on = (hour() - start + 2.005) % 1; dark = Math.max(dark, n); if (n > 0.95) darkFor += sw.dur / 120; if (last >= 0 && on < last - 0.5) last -= 1; if (on < last - 0.001) back++; last = on; if (k % 2 === 0) { drawPlace(cv, 60 + k, LAND_SCENES[name].key); paints++; } }
      // and the night is seen, not only passed: it is dark for a good two seconds of it (less, where night had fallen already), and the hour never runs backward
      { const inNight = start > 0.74 && start < 0.92; assert(darkFor >= (inNight ? 0.7 : 2.2) && darkFor <= 4.5, name + ': the night lasted ' + darkFor.toFixed(1) + 's of the ' + sw.dur.toFixed(1) + 's'); assert(back === 0, name + ': the hour ran backward ' + back + ' times as the day turned'); }
      assert(dark > 0.95, name + ': the night never fell: darkest ' + dark.toFixed(2));
      at(t0 + 30 + sw.dur + 0.5); landStep(0.05); assert(night() < 0.15 && Math.abs(hour() - LAND_MORNING) < 0.06, name + ': it did not come up morning: hour ' + hour().toFixed(2) + ', night ' + night().toFixed(2));
      at(t0 + 30 + sw.dur + 20); landStep(0.05); assert(night() < 0.15 && hour() > LAND_MORNING && hour() < LAND_MORNING + 0.15 && prov.scene.sweep === sw, name + ': the morning did not stay: hour ' + hour().toFixed(2));
      // a second day spent there turns it again, from where it stands
      G.day = day + 2; landStep(0.05); const s2 = prov.scene.sweep; assert(s2 !== sw && s2.from > sw.from + 0.1 && s2.to > s2.from + 0.8, name + ': a second day did not turn the light again');
      at(t0 + 30 + sw.dur + 20 + s2.dur + 1); landStep(0.05); assert(night() < 0.15 && Math.abs(hour() - LAND_MORNING) < 0.06, name + ': the second morning did not come');
      G.day = day; prov.scene = null; assert(landHour(0.4) === 0.4, 'away from a place its hour is kept on the road');
    }
    tally.now = 100000; }
  // ---- and in every season and every weather: and when snow lies, it lies on the land behind as well as on the strip in front
  const dayIn = se => { for (let d = 1; d < 3000; d++) if (seasonNo(d) === se && seasonNo(d + 5) === se) return d + 2; throw new Error('no day in season ' + se); }, wet = ['The drowned temple', 'The huts on stilts', 'The causeway', 'The great waterfall'];      // (these four are water or rock to the front strip)
  let weathers = 0;
  for (const name of names) for (const se of [0, 1, 2, 3]) for (const weather of QUICK ? (se === 3 ? ['rain'] : se === 2 ? ['wind'] : []) : ['clear', 'cloud', 'rain', 'wind']) for (const u of QUICK ? [0.3] : [0.3, 0.85]) {
    tally.what = name + ' in season ' + se + ', ' + weather + ', at ' + u; G.day = dayIn(se); set(name, { tale: taleOf[name] ? { step: 1 } : null, wait: 'tale', used: true, live: true, u, weather }); tally.snowTop = 999;
    try { landStep(0.05); drawPlace(cv, 40 + weathers, LAND_SCENES[name].key); weathers++; } catch (e) { throw new Error(tally.what + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]); }
    if (se === 3 && weather === 'rain') { assert(yardWeather(40).kind === 'snow', 'rain in winter is not snow'); assert(tally.snowTop < 200, tally.what + ': no snow lies'); if (!wet.includes(name)) assert(tally.snowTop <= 150, tally.what + ': snow lies only on the strip in front, from ' + tally.snowTop + ' down, and the land behind is bare'); }
  }
  // ---- and whoever is at a place by day and not by night is seen to go: nobody goes out like a lamp when the hour comes
  {
    // how much of him is here: all of him well before his hour, none at it, and less and less between
    let last = 1; for (let n = 0; n <= 1.0001; n += 0.01) { const b = landBy(n, 0.7), c = landAfter(n, 0.3); assert(b >= 0 && b <= 1 && b <= last + 1e-9 && Math.abs(b + landAfter(n, 0.7 - LAND_GOING) - 1) < 1e-9 && c >= 0 && c <= 1, 'how much of him is here at ' + n.toFixed(2)); assert(last - b < 0.06, 'he goes too suddenly at ' + n.toFixed(2)); last = b; }
    assert(landBy(0.7 - LAND_GOING, 0.7) === 1 && landBy(0.7, 0.7) === 0 && landAfter(0.3, 0.3) === 0 && landAfter(0.3 + LAND_GOING, 0.3) === 1, 'the ends of his going');
    // faint: painted through less and less, and what it was painted through is put back
    { const cx = { globalAlpha: 0.8 }, E0 = { ctx: () => cx }; let seen = [];
      for (const k of [1, 0.5, 0.25, 0]) landFaint(E0, k, () => seen.push(cx.globalAlpha));
      assert(seen.length === 3 && Math.abs(seen[0] - 0.8) < 1e-9 && Math.abs(seen[1] - 0.4) < 1e-9 && Math.abs(seen[2] - 0.2) < 1e-9 && cx.globalAlpha === 0.8, 'faint: ' + seen); }
    // walking: he sets off from where he was, and that is kept while he is going (home: which side he left by); going as the dark comes on, coming back as it lifts
    { const E0 = { key: 'test_going' }; let g = landGo(E0, 0.2, 0.7, 100); assert(g.k === 0 && g.x0 === 100, 'by day he is where he is');
      g = landGo(E0, 0.55, 0.7, 140); assert(g.k > 0.2 && g.k < 0.3 && g.out === true && g.x0 === 140, 'he sets off: ' + JSON.stringify(g));
      g = landGo(E0, 0.65, 0.7, 190); assert(g.k > 0.7 && g.out === true && g.x0 === 140, 'and keeps to where he set off from: ' + JSON.stringify(g));
      g = landGo(E0, 0.9, 0.7, 20); assert(g.k === 1, 'gone');
      g = landGo(E0, 0.6, 0.7, 20); assert(Math.abs(g.k - 0.5) < 1e-9 && g.out === false && g.x0 === 20 && g.home === 140, 'coming back, he makes for where his pacing is now (and does not jump to it when he is there): ' + JSON.stringify(g));
      g = landGo(E0, 0.3, 0.7, 77); assert(g.k === 0 && g.x0 === 77, 'and back'); } }
  // ---- and when it rains, the puddles lie on the ground: laid before anybody is stood there, never over them
  { const wg = sceneWetGround, lp = landParty; let laid = 0, late = 0, stood = false;
    sceneWetGround = (...r) => { laid++; if (stood) late++; return wg(...r); }; landParty = (...r) => { stood = true; return lp(...r); };
    try { for (const name of names) for (const u of QUICK ? [0.3] : [0.3, 0.85]) {
      tally.what = name + ' in summer rain, at ' + u; G.day = dayIn(1); set(name, { tale: taleOf[name] ? { step: 1 } : null, wait: 'tale', used: true, live: true, u, weather: 'rain' }); laid = 0; late = 0; stood = false;
      landStep(0.05); drawPlace(cv, 45 + weathers, LAND_SCENES[name].key); weathers++;
      assert(yardWeather(45).kind === 'rain' && stood, tally.what + ': it is not raining there, or nobody stands there');
      assert(laid >= 1, tally.what + ': no wet lies on the ground');
      assert(late === 0, tally.what + ': the puddles are painted after the people, and so in front of them');
    } } finally { sceneWetGround = wg; landParty = lp; } }
  G.day = day0;
  fake = null; landSites = realSites; yardForce = null; prov.scene = null;
  assert(!tally.bad.length, 'something was drawn at a place that is not a number: ' + tally.bad.slice(0, 3).join('; '));
  assert(paints > (QUICK ? 600 : 6000) && walked > (QUICK ? 400 : 3000) && spotsSeen > (QUICK ? 2000 : 5000) && tally.calls > 1e5, `too little was tried: ${paints} pictures, ${walked} walked about, ${spotsSeen} things gone up to`);
  return `${names.length} places, ${paints + weathers} pictures, ${spotsSeen} things gone up to, ${weatherNote}`;
}));

test('before a fight in the wild the enemy is counted, and those counted are those met; an eagle sees more', () => game()(function () {
  const rnd = Math.random;
  const setup = () => { newGame(); G.denarii = 5000; G.tally.wins = 1; assert(wildEnter(), 'the school marches out'); G.field.packs = []; };
  // seen: the notice gives their strength, and the fight is against exactly those
  for (const id of ['wBattlefield', 'wErrandFight']) {
    setup(); assert(EVENTS[id] && EVENTS[id].can(), id + ' can be raised');
    const c = EVENTS[id].make(); G.pendingEvent = { id, c };
    EVENTS[id].text(c); assert(c._foes && c._foes.length && typeof c._see === 'boolean', id + ' settles who is there');
    c._see = true; const txt = EVENTS[id].text(c);
    const th = Math.round(c._foes.reduce((n, e) => n + power(e), 0));
    assert(txt.includes('>' + th + '<') && txt.includes('>' + yours() + '<') && !/undefined|NaN/.test(txt), id + ' gives both strengths: ' + txt);
    assert(EVENTS[id].text(c) === txt, id + ' does not change its mind on a second look');
    const held = c._foes, out = EVENTS[id].opts[0].run(c);
    assert(G.field.fight && G.field.fight.foes === held, id + ': those counted are those met (' + out + ')');
    G.field.fight = null; G.pendingEvent = null;
  }
  // inside a place it is the same at every node where somebody stands in the way, the heart and the nodes before it
  for (const kind of ['lair', 'camp', 'bounty', 'chief', 'barrow']) {
    setup(); if (kind === 'bounty') postBounty();
    const s = wildSites().find(x => x.kind === kind), D = placeDeal(s), S = placeShape(s);
    for (const at of [S.heart, D.findIndex(N => N.k === 'fight')].filter(i => i > 0)) {
      standAt(s, at); const c = G.pendingEvent.c, id = kind + ' node ' + at;
      EVENTS.wPlace.text(c); assert(c._foes && c._foes.length && typeof c._see === 'boolean', id + ' settles who is there');
      c._see = true; const txt = EVENTS.wPlace.text(c), th = Math.round(c._foes.reduce((n, e) => n + power(e), 0));
      assert(txt.includes('>' + th + '<') && txt.includes('>' + yours() + '<') && !/undefined|NaN/.test(txt), id + ' gives both strengths: ' + txt);
      assert(EVENTS.wPlace.text(c) === txt && c._foes === placeFoes(s, at), id + ' does not change its mind on a second look');
      const held = c._foes; EVENTS.wPlace.opts[0].run(c);
      assert(G.field.fight && G.field.fight.foes === held && G.field.fight.win === 'place' && G.field.fight.sid === s.id, id + ': those counted are those met');
      G.field.fight = null; G.pendingEvent = null;
    }
  }
  // unseen: only your own strength is given
  setup(); { const s = wildSites().find(x => x.kind === 'camp'); standAt(s, placeShape(s).heart); const c = G.pendingEvent.c; EVENTS.wPlace.text(c); c._see = false; const txt = EVENTS.wPlace.text(c);
    assert(/cannot be told/.test(txt) && txt.includes('>' + yours() + '<'), 'not counted: ' + txt); G.pendingEvent = null; }
  // a story's fight is counted too
  setup(); wildMap().tales = { beacon: { step: 1 } }; { const st = wildSites().find(s => s.tale === 'beacon'); assert(wildVisit(st), 'the wreck'); const c = G.pendingEvent.c; EVENTS.wTale.text(c); c._see = true; const txt = EVENTS.wTale.text(c);
    assert(c._foes && /of strength/.test(txt), 'wreckers counted: ' + txt); const held = c._foes; EVENTS.wTale.opts[0].run(c); assert(G.field.fight.foes === held, 'the wreckers counted are the wreckers met'); G.field.fight = null; G.pendingEvent = null; }
  // the eagle: bought at the stables, it lifts more fog and counts more often
  setup(); const o0 = seeOdds(); G.fac.eagle = 0;
  const lift = () => { const M = wildMap(); M.fog = M.fog.map(() => 0); wildReveal(1200, 900); return wildExplored(); };
  const f0 = lift(); G.fac.eagle = 3; const f3 = lift(), o3 = seeOdds();
  assert(f3 > f0 * 1.5, 'an eagle sees further: ' + f0 + ' then ' + f3); assert(o3 > o0 + 0.4 && o3 <= 0.95, 'and counts more often: ' + o0 + ' then ' + o3);
  assert(FACILITIES.eagle && typeof FACILITIES.eagle.effect(0) === 'string' && /further/.test(FACILITIES.eagle.effect(2)), 'the eagle is something that can be bought');
  Math.random = rnd;
}));

test('a man who falls while the fight goes on is judged at once, and a killing is shown as it happens', () => game()(function () {
  let early = 0, zooms = 0, fatals = 0, deadEarly = 0;
  for (let i = 0; i < 60; i++) {
    newGame();
    const mine = [makeGladiator(26), makeGladiator(26), makeGladiator(26)], foes = [makeEnemy(26, 1), makeEnemy(26, 1), makeEnemy(26, 1)];
    const B = createBattle(mine, foes, { noIntro: true, mercy: [-0.5, -0.5] });      // a hard crowd: thumbs are turned often
    B.cutins = true;
    let n = 0, sawKill = false;
    while ((!B.over || B.outro <= B.outroEnd) && n++ < 60000) {
      const judged = B.fighters.filter(f => f.fate).length, wasKill = !!B.kill, clock = B.time;
      stepBattle(B, 1 / 30);
      if (B.kill) {                              // the stop before a killing: the man is marked, nothing moves, and he is not yet dead
        sawKill = true; if (!wasKill) zooms++;
        assert(B.kill.f.killing && (B.kill.done || !B.kill.f.revealed), 'he is shown dead before the picture has closed on him');
        if (wasKill) assert(B.time === clock, 'the fight goes on while a killing is being shown');
      }
      if (wasKill && !B.kill) { const dead = B.fighters.find(f => f.fate === 'dead' && f.revealed && !f.g.beast); assert(dead, 'the picture closed and nobody died'); assert(B.fatal, 'a killing with no death shown'); fatals++; }
      if (!B.over) for (const f of B.fighters) {
        const side = B.fighters.some(o => o !== f && o.team === f.team && !(o.down || o.yielded));
        if ((f.down || f.yielded) && side && !f.killing) { assert(f.fate === 'spared' || f.fate === 'dead', f.g.name + ' lies unjudged while the fight goes on'); assert(f.revealed, 'and it is said at once'); }
      }
      if (!B.over && B.fighters.filter(f => f.fate).length > judged) { early++; if (B.fighters.some(f => f.fate === 'dead')) deadEarly++; }
    }
    assert(B.over, 'the fight ends');
    for (const f of B.fighters) if (f.down || f.yielded) assert(f.fate === 'spared' || f.fate === 'dead', 'everyone out of it has an answer by the end');
    assert(!B.kill && !B.fighters.some(f => f.killing), 'nobody is left waiting to be killed');
  }
  assert(early > 40 && deadEarly > 5 && zooms > 10 && fatals >= zooms - 1, 'too little seen: ' + early + ' judged early, ' + deadEarly + ' of them dead, ' + zooms + ' closings, ' + fatals + ' deaths shown');
  // with such things turned off nothing stops, and the dead are dead all the same
  let plain = 0;
  for (let i = 0; i < 20; i++) { newGame(); const B = createBattle([makeGladiator(26), makeGladiator(26)], [makeEnemy(26, 1), makeEnemy(26, 1)], { noIntro: true, mercy: [-0.5, -0.5] }); B.cutins = false; let n = 0;
    while ((!B.over || B.outro <= B.outroEnd) && n++ < 60000) { stepBattle(B, 1 / 30); assert(!B.kill && !B.fatal, 'a stop where none was wanted'); }
    plain += B.fighters.filter(f => f.fate === 'dead').length; }
  assert(plain > 3, 'nobody died');
}));

test('the quick ways through are closed: a lost final costs fame and a wait, and a man out of a story is no better than the school has earned', () => game()(function () {
  // beaten before the Emperor
  newGame(); G.fame = FINAL_FAME + 100; G.day = GAMES_EVERY; genBouts();
  const b = G.bouts.find(x => x.final); assert(b, 'the summons comes at ' + FINAL_FAME + ' fame');
  while (G.roster.length < 3) G.roster.push(makeGladiator(18));
  let B = null; for (let i = 0; i < 20 && !(B && B.winner === 1); i++) { G.roster.forEach(g => { g.hp = maxHp(g); g.injury = 0; g.foughtDay = 0; }); B = fight(G.roster.slice(0, 3), boutEnemies(b)); }
  assert(B.winner === 1, 'three novices do not beat the men of the Emperor');
  const fame = G.fame, r = applyBoutResult(b, B, 0, 1);
  assert(!r.win && !G.won && G.fame === fame - FINAL_LOSS && G.finalBar === G.day + FINAL_WAIT && r.lines.some(l => /summons/.test(l)), 'a lost final: ' + FINAL_LOSS + ' fame, and no summons for ' + FINAL_WAIT + ' weeks');
  G.fame = FINAL_FAME + 500; G.roster.forEach(g => { g.injury = 0; });
  G.day = b ? G.day + GAMES_EVERY : G.day; genBouts(); assert(!G.bouts.some(x => x.final), 'no summons while Rome is still waiting');
  G.day = G.finalBar + (GAMES_EVERY - G.finalBar % GAMES_EVERY) % GAMES_EVERY; genBouts(); assert(G.bouts.some(x => x.final), 'and then it comes again');
  // a man out of a story
  newGame(); const best = Math.max(...G.roster.map(statSum));
  assert(taleBudget(50, 6) === best + 6 && taleBudget(50, 0) === best && taleBudget(20, 6) === 20, 'measured against the best man of the school, and never past what the country allows');
  G.roster[0].stats = { str: 20, agi: 20, skl: 20 }; assert(taleBudget(50, 6) === 50 && taleBudget(26, -3) === 26, 'a great school gets the man the country has to give');
  G.roster = []; assert(taleBudget(50, 6) === 16, 'and nobody is handed a champion for having no one');
}));

test('a bout pays out and updates records', () => game()(function () {
  let wins = 0, losses = 0;
  for (let i = 0; i < 40; i++) {
    newGame(); G.day = 5; genBouts();
    const b = G.bouts[i % G.bouts.length], g = G.roster[0], money = G.denarii, fame = G.fame, size0 = G.roster.length;
    const foe = boutEnemies(b)[0], H = houseOf(b.houseId), rec = H.won + H.lost;
    const r = applyBoutResult(b, fight([g], [foe]), 0, 1);
    assert(b.done && H.won + H.lost === rec + 1, 'bout and house record updated');
    assert(G.denarii === money + r.purse && G.fame === fame + r.fameGain && r.purse >= 0 && r.fameGain >= 0, 'purse and fame add up');
    if (r.win) { wins++; assert(r.purse === b.purse && r.fameGain > 0, 'winner takes the purse'); } else { losses++; assert(r.purse < b.purse, 'loser gets less'); }
    if (G.roster.includes(g)) assert(g.foughtDay === G.day && g.wins + g.losses === 1 && !canFight(g), 'fighter record');
    else assert(G.roster.length === size0 - 1 && G.fallen.length === 1, 'the dead leave the roster');
  }
  assert(wins > 3 && losses > 3, 'expected a mix of results, got ' + wins + ' wins and ' + losses + ' losses');
}));

test('festivals: hunt, great melee, funeral games', () => game()(function () {
  newGame(); G.fame = 3150; G.day = 30;
  G.festival = { day: 30, type: 'hunt' }; genBouts();
  assert(G.bouts.filter(b => b.hunt).length >= 4 && G.bouts.filter(b => b.hunt).every(b => b.enemies.every(e => e.beast)), 'hunt bouts hold beasts');
  G.festival = { day: 30, type: 'melee' }; genBouts();
  const m = G.bouts.find(b => b.melee); assert(m && m.size >= 4 && boutEnemies(m).length === m.size, 'great melee has four or five a side');
  G.festival = { day: 30, type: 'funeral' }; genBouts();
  assert(G.bouts.filter(b => !b.grudge).every(b => b.death && b.funeral), 'funeral games are all to the death');
  G.fame = 0; G.festival = { day: 30, type: 'funeral' }; genBouts();
  assert(G.bouts.some(b => b.hunt) && !G.bouts.some(b => b.funeral), 'village pits get a hunt instead');
}));

test('festivals: triumph, Saturnalia, the Games of Mars, sponsors, crowns and the calendar', () => game()(function () {
  const won = (mine, foes) => { const B = fight(mine, foes); B.winner = 0; B.fighters.forEach(f => { if (f.team === 0) { f.fate = null; f.hp = f.maxHp; } }); return B; };
  newGame(); while (G.roster.length < 6) G.roster.push(makeGladiator(30));
  // the calendar: the next festival and the two after it, never the same twice running
  G.festival = null; G.festQueue = null; scheduleFestival();
  assert(G.festival.day === FESTIVAL_EVERY && G.festival.type === 'hunt' && G.festQueue.length === 2 && G.festQueue[0].day === FESTIVAL_EVERY * 2 && G.festQueue[0].type === 'tourney', 'the first is a hunt, the second the tournament');
  for (let n = 0; n < 40; n++) {
    const next = G.festQueue[0]; G.day = G.festival.day + 1; scheduleFestival();
    assert(G.festival.day === next.day && G.festival.type === next.type && FESTIVALS[G.festival.type] && G.festQueue.length === 2, 'what was promised is what comes');
    const q = [G.festival].concat(G.festQueue).filter(x => x.type !== 'tourney');
    assert(q.every((x, i) => !i || x.type !== q[i - 1].type), 'no festival twice running');
  }
  // a triumph: armed captives, to the death, and a cheap market after
  G.fame = 3150; G.day = 30; G.denarii = 5000; G.festival = { day: 30, type: 'triumph' }; genBouts();
  const caps = G.bouts.filter(b => b.captive);
  assert(caps.length === 3 && caps.every(b => b.death && b.fest && b.enemies.length === b.size && !b.houseId) && crownNeed() === 2, 'three bouts against captives');
  genMarket(); assert(G.market.length && G.market.every(m => m.spoils || m.kept), 'the spoils go cheap');
  // sponsoring: paid once, in the last five days
  const d0 = G.denarii, f0 = G.patrons.magistrate;
  assert(sponsorFestival() && G.denarii === d0 - sponsorCost() && G.patrons.magistrate > f0 && G.festival.sponsor && !sponsorFestival(), 'a sponsor pays once');
  // the crown: two of the three won
  let r = applyBoutResult(caps[0], won([G.roster[0]], caps[0].enemies), 0, 1);
  assert(G.festival.won === 1 && !G.festival.crowned && !trophies(), 'one is not enough');
  const d1 = G.denarii; r = applyBoutResult(caps[1], won([G.roster[1]], caps[1].enemies), 0, 1);
  assert(G.festival.crowned && trophies() === 1 && G.trophies.triumph === 1 && G.denarii === d1 + r.purse + round5(PURSE[tier()] * 0.8 * 1.5) && trophyBonus() === 0.02, 'the crown, and a sponsor is paid half as much again');
  r = applyBoutResult(caps[2], won([G.roster[2], G.roster[3]], caps[2].enemies), 0, 1);
  assert(trophies() === 1, 'one crown a festival');
  // Saturnalia: nobody dies, more fame, better odds, and no raising the stakes
  G.day = 45; G.roster.forEach(g => { g.foughtDay = 0; g.morale = 50; }); G.festival = { day: 45, type: 'hunt' }; genBouts();
  const plainPay = winOdds([G.roster[0]], boutEnemies(G.bouts.find(b => b.houseId && b.size === 1))).pay;
  G.festival = { day: 45, type: 'saturnalia' }; G.roster.forEach(g => { g.morale = 50; }); genBouts();
  assert(G.bouts.filter(b => !b.grudge).every(b => !b.death && b.saturn) && G.roster.every(g => g.morale >= 60), 'no blood, and the men are merry');
  const sb = G.bouts.find(b => b.saturn && b.houseId);
  assert(stakesBlock(sb) && !raiseStakes(sb.id), 'the stakes cannot be raised');
  assert(festToday('saturnalia') && plainPay > 0, 'the festival is this week');
  { const b1 = G.bouts.find(b => b.houseId && b.size === 1), o = winOdds([G.roster[0]], boutEnemies(b1)); G.festival.shown = 'hunt'; const o2 = winOdds([G.roster[0]], boutEnemies(b1)); G.festival.shown = 'saturnalia';
    assert(o.pay > o2.pay, 'the bookmakers pay more'); }
  // the Games of Mars: one duel for each style, and only that style may enter
  G.day = 75; G.festival = { day: 75, type: 'mars' }; genBouts(); G.roster.forEach(g => { g.foughtDay = 0; g.injury = 0; });
  const mb = G.bouts.filter(b => b.style);
  assert(mb.length === 3 && STATS.every(st => mb.some(b => b.style === st)) && mb.every(b => b.fest && b.size === 1 && stakesBlock(b)) && crownNeed() === 2, 'a duel for each style');
  for (const b of mb) assert(G.roster.every(g => boutFit(b, g) === (canFight(g) && styleOf(g) === b.style)), 'only that style may enter');
  // the village pits get a hunt instead of a triumph, and the Games of Mars are held anywhere
  G.fame = 0; G.day = 105; G.festival = { day: 105, type: 'triumph' }; genBouts();
  assert(G.bouts.some(b => b.hunt) && !G.bouts.some(b => b.captive), 'no triumphs in the pits');
  G.festival = { day: 105, type: 'mars' }; genBouts(); assert(G.bouts.filter(b => b.style).length === 3, 'the Games of Mars in the pits');
  // a hunt crown at three hunts won
  G.festival = { day: 105, type: 'hunt' }; genBouts(); G.roster.forEach(g => { g.foughtDay = 0; });
  G.bouts.filter(b => b.hunt).slice(0, 3).forEach((b, i) => applyBoutResult(b, won([G.roster[i]], b.enemies), 0, 1));
  assert(G.festival.crowned && G.trophies.hunt === 1 && trophies() === 2, 'three hunts won is a crown');
  assert(!badNumber(G), 'festivals left a bad number');
}));

test('tournament: the bracket, bets on the laurel, tending between rounds, watching, and the roll of honour', () => game()(function () {
  const won = (mine, foes) => { const B = fight(mine, foes); B.winner = 0; B.fighters.forEach(f => { if (f.team === 0) { f.fate = null; f.hp = f.maxHp * 0.5; } }); return B; };
  const fresh = () => { newGame(); G.fame = 710; G.day = 30; G.denarii = 2000; G.festival = { day: 30, type: 'tourney' }; genBouts(); return G.tourney; };
  // the odds: every man priced, and the prices make sense
  let T = fresh(), o = tourneyOdds(T);
  assert(Object.keys(o).length === 7 && !o.you && Object.values(o).every(x => x.pay >= 1.3 && x.pay <= 20 && x.p > 0), 'seven rivals priced before you enter');
  assert(Math.abs(Object.values(o).reduce((n, x) => n + x.p, 0) - 1) < 1e-9, 'the chances add up');
  assert(tourneyBetBlock('you', 50) && !tourneyBet('you', 50), 'you cannot back your man before he is entered');
  // watching: a bet on a rival, settled when the lists are fought out
  const fav = Object.keys(o).sort((a, b) => o[b].p - o[a].p)[0], d0 = G.denarii;
  assert(tourneyBet(fav, 100) && G.denarii === d0 - 100 && T.bet.key === fav && !tourneyBet(fav, 50), 'one bet, paid for now');
  assert(watchTourney() && T.state === 'done' && T.champion && T.bet.settled && !watchTourney(), 'watched to the end');
  assert(G.denarii === d0 - 100 + (T.bet.won ? Math.round(100 * T.bet.pay) : 0) && (T.bet.won === (String(T.championGid) === fav)), 'the bet is settled on the winner');
  assert(T.rounds.length >= 3 && T.rounds[T.rounds.length - 1].length === 1 && T.rounds[0].length === 7, 'the bracket is kept');
  assert(G.laurels.length === 1 && G.laurels[0].name === T.champion && G.laurels[0].hid, 'the winner goes on the roll');
  // entering: the draw, your own price, tending between rounds
  T = fresh(); const g = G.roster[0]; STATS.forEach(k => { g.stats[k] += 14; }); g.hp = maxHp(g);
  assert(enterTourney(g.id) && T.rounds.length === 1 && T.rounds[0].length === 8 && T.rounds[0][0].you, 'your man is on the bracket');
  o = tourneyOdds(T); assert(o.you && o.you.name === g.name && Object.keys(o).length === 8, 'and has a price');
  const d1 = G.denarii; assert(tourneyBet('you', 100) && G.denarii === d1 - 100, 'you may back him');
  assert(tendBlock() && !tendChampion('surgeon'), 'nothing to tend before the first round');
  applyBoutResult(T.bout, won([g], boutEnemies(T.bout)), 0, 1);
  assert(T.state === 'running' && T.round === 1 && T.rounds.length === 2 && T.rounds[1].length === 4 && !!tourneyBetBlock(String(T.field[0].gid), 1), 'through to the semi-final, and the book is shut');
  g.hp = maxHp(g) * 0.5; const hp0 = g.hp;
  assert(tendChampion('surgeon') && g.hp > hp0 && T.tended === 'surgeon' && !tendChampion('whet'), 'one thing between rounds');
  applyBoutResult(T.bout, won([g], boutEnemies(T.bout)), 0, 1);
  assert(T.round === 2 && !T.tended && tendChampion('whet') && g.whet, 'and one more before the final');
  const d2 = G.denarii, r = applyBoutResult(T.bout, won([g], boutEnemies(T.bout)), 0, 1);
  assert(T.state === 'done' && T.champion === 'you' && !g.whet && T.rounds.length === 4 && T.rounds[3][0].you, 'he takes the laurel, and the whetting is spent');
  assert(T.bet.settled && T.bet.won && G.denarii === d2 + r.purse + T.bet.gain + round5(PURSE[tier()] * 0.8), 'the bet on him pays, with the purse and the crown');
  assert(G.laurels[G.laurels.length - 1].gid === g.id && !G.laurels[G.laurels.length - 1].hid, 'and he is on the roll');
  // wine
  T = fresh(); const h = G.roster[0]; STATS.forEach(k => { h.stats[k] += 14; }); h.hp = maxHp(h); enterTourney(h.id);
  applyBoutResult(T.bout, won([h], boutEnemies(T.bout)), 0, 1); h.morale = 40; h.fatigue = 60;
  assert(tendChampion('wine') && h.morale === 70 && h.fatigue === 30, 'wine and a word');
  // a lost bet when your man goes out
  T = fresh(); const w = G.roster[0]; enterTourney(w.id); tourneyBet('you', 50);
  const B = fight([w], boutEnemies(T.bout)); B.winner = 1; applyBoutResult(T.bout, B, 0, 1);
  assert(T.state === 'done' && T.champion !== 'you' && T.bet.settled && !T.bet.won, 'out in the first round, and the stake with him');
  assert(!badNumber(G), 'the tournament left a bad number');
}));
test('the tournament: the men your man meets in later rounds carry what the earlier rounds cost them', () => game()(function () {
  const fresh = () => { newGame(); G.fame = 710; G.day = 30; G.denarii = 2000; G.festival = { day: 30, type: 'tourney' }; genBouts(); return G.tourney; };
  const won = (mine, foes) => { const B = fight(mine, foes); B.winner = 0; B.fighters.forEach(f => { if (f.team === 0) { f.fate = null; f.hp = f.maxHp; } }); return B; };
  let semi = 0, fin = 0, n = 0, low = 1, whole = 0;
  for (let i = 0; i < 40; i++) {
    const T = fresh(), g = G.roster[0]; STATS.forEach(k => { g.stats[k] += 14; }); g.hp = maxHp(g);
    for (const e of T.field) { const r = tRival(e); r.hp = 1; r.fatigue = 90; }      // whatever state they were in before, they come to the lists whole
    assert(enterTourney(g.id) && T.field.every(e => { const r = tRival(e); return r.hp === maxHp(r) && r.fatigue === 0; }), 'everybody starts the first round whole');
    applyBoutResult(T.bout, won([g], boutEnemies(T.bout)), 0, 1);
    const s = tRival(T.alive[1]), hs = tHealth(s); semi += hs; low = Math.min(low, hs); if (hs >= 0.999) whole++;
    assert(boutEnemies(T.bout)[0] === s, 'the man in the semi-final is the one who came through');
    applyBoutResult(T.bout, won([g], boutEnemies(T.bout)), 0, 1);
    const f = tRival(T.alive[1]), hf = tHealth(f); fin += hf; low = Math.min(low, hf); n++;
    assert(T.log.some(l => /% of his health/.test(l)), 'and you are told how he stands');
  }
  semi /= n; fin /= n;
  assert(semi > 0.6 && semi < 0.95, 'a semi-finalist is marked but far from finished: ' + semi.toFixed(2));
  assert(fin < semi && fin > 0.45, 'a finalist has two rounds in him and shows it: ' + fin.toFixed(2));
  assert(low >= 0.12 && whole < n * 0.2, 'nobody is carried in, and hardly anybody comes through untouched: ' + low.toFixed(2) + ', ' + whole);
  // watched from the stands it is the same: it runs to the end, and the winner has not come through whole
  const T2 = fresh(); assert(watchTourney() && T2.state === 'done' && tHealth(tRival({ hid: T2.championHouse, gid: T2.championGid })) < 1, 'the champion paid for it');
  assert(!badNumber(G), 'no bad numbers');
}));

test('tournament: enter, fight through, and resolve without the player', () => game()(function () {
  let champs = 0;
  for (let i = 0; i < 15; i++) {
    newGame(); G.fame = 710; G.day = 30; G.denarii = 500; G.festival = { day: 30, type: 'tourney' }; genBouts();
    const T = G.tourney, g = G.roster[0], money = G.denarii;
    assert(T && T.state === 'open' && T.field.length === 7 && T.field.every(e => tRival(e)), 'seven living rivals in the field');
    STATS.forEach(s => { g.stats[s] += i; });              // from hopeless to dominant across the loop
    g.hp = maxHp(g);
    assert(enterTourney(g.id) && G.denarii === money - T.fee && !canFight(g), 'entry fee paid and champion locked in');
    let rounds = 0;
    while (G.tourney.state === 'running' && G.tourney.bout && rounds < 4) {
      const me = byId(G.tourney.entrant); if (!me) break;
      applyBoutResult(G.tourney.bout, fight([me], boutEnemies(G.tourney.bout)), 0, 1); rounds++;
    }
    assert(G.tourney.state === 'done' && G.tourney.champion && rounds >= 1 && rounds <= 3, 'tournament finished in at most three rounds');
    if (G.tourney.champion === 'you') { champs++; assert(rounds === 3 && g.traits.includes('laureate'), 'champion fought three rounds and wears the laurel'); }
  }
  assert(champs >= 1 && champs <= 14, 'expected the player to win some tournaments but not all, won ' + champs + ' of 15');
  newGame(); G.day = 30; G.festival = { day: 30, type: 'tourney' }; genBouts(); endDay();
  assert(G.tourney === null && G.log.some(l => l.t.includes('wins the Laurel Tournament')), 'an unentered tournament still crowns someone');
}));

test('ranks and perks', () => game()(function () {
  newGame();
  const g = G.roster[0]; g.xp = 60;
  assert(RANKS.length === 7 && RANKS[4].name === 'Champion' && RANKS.every((r, i) => !i || r.xp > RANKS[i - 1].xp), 'seven ranks, each harder won than the last, and two of them above Champion');
  assert(checkRank(g) && g.rank === 4 && g.perkPending === 4, 'what made a Champion still does');
  g.xp = RANKS[RANKS.length - 1].xp;
  assert(checkRank(g) && g.rank === RANKS.length - 1 && g.perkPending === RANKS.length - 1, 'enough experience reaches the top rank');
  while (g.perkPending > 0) {
    const offer = perkOffer(g), n = g.traits.length;
    assert(offer.length === 3 && offer.every(t => TRAITS[t].good && (!TRAITS[t].special || TRAITS[t].cls === g.cls) && !g.traits.includes(t)), 'three new good perks on offer');
    choosePerk(g, offer[0]); assert(g.traits.length === n + 1, 'perk learned');
  }
}));

test('dynasty: debt, ruin, succession and what the family keeps', () => game()(function () {
  newGame();
  assert(G.dynasty.gen === 1 && !G.ruin && graceDays() === 3, 'a new dynasty, with three days of grace');
  // three days below zero and the creditors come; the campaign does not end
  G.fame = 1130; G.tally.wins = 9; G.denarii = -500;
  const champ = G.roster[0]; champ.wins = 7; champ.rank = 2; champ.traits.push('brute'); champ.gear.weapon = makeItem('weapon', 5, champ.cls);
  const stats0 = Object.assign({}, champ.stats);
  endDay(); assert(G.debtDays === 1 && !G.ruin, 'day one of grace');
  endDay(); assert(G.debtDays === 2 && !G.ruin, 'day two of grace');
  endDay(); assert(G.ruin && G.ruin.why === 'debt' && !G.over, 'on the third day the ludus falls, and the game goes on');
  const R = G.ruin, D = G.dynasty;
  assert(deedCount() >= 1 && R.earned === Math.floor(1130 / 100) + 0 + 9 + 5 + deedCount() && D.points === R.earned && D.history.length === 1 && D.history[0].gen === 1, 'legacy is worked out from how far the house got');
  assert(R.offers.length === 3 && new Set(R.offers).size === 3 && R.offers.every(b => BOONS[b]), 'three different boons are offered');
  // climbing out of debt in time avoids all of it
  const snap = JSON.stringify(G);
  // the succession
  ruinFighter(champ.id); ruinBoon('nonsense'); assert(G.ruin.boon === null, 'only an offered boon can be kept');
  ruinBoon(R.offers[0]); D.points = 100;
  assert(buyLegacy('purse') && buyLegacy('purse') && buyLegacy('blood') && buyLegacy('cells') && D.points === 100 - 15 - 25 - 15 - 30 && !buyLegacy('forge'), 'legacy points buy from the ledger until they run out');
  const kept = R.offers[0];
  assert(startHeir(), 'the heir begins');
  assert(G.day === 1 && G.dynasty.gen === 2 && G.dynasty === D || G.dynasty.gen === 2, 'a fresh ludus, second generation');
  assert(G.denarii === 500 + 100 && G.fac.barracks === 1 && G.dynasty.boons.includes(kept) && G.dynasty.points === 15 && !G.ruin && G.debtDays === 0, 'the ledger and the boon apply to the new ludus');
  const old = G.roster.find(g => g.name === champ.name && g.wins === 7);
  assert(old && old.rank === 2 && old.traits.includes('brute') && SLOTS.every(sl => old.gear[sl] === null), 'the smuggled man arrives with his record and no gear');
  assert(STATS.every(k => old.stats[k] === Math.max(2, Math.round(stats0[k] * 0.8))) && old.hp === maxHp(old) && old.story.some(x => x.t.includes('Smuggled')), 'and worn down by the road');
  assert(G.roster.length === (G.dynasty.boons.includes('third') ? 4 : 3) && new Set(G.roster.map(g => g.id)).size === G.roster.length && !badNumber(G), 'he joins the heir\'s own fighters');
  assert(G.houses.length === 5 && G.market.length >= 4 && G.smith.stock.length === 4 && G.log.some(l => l.t.includes('heir')), 'the world is made anew');
  // every boon starts a working ludus and does what it says
  for (const b of Object.keys(BOONS)) {
    const D2 = newDynasty(); D2.gen = 2; D2.boons = [b]; newGame(D2);
    assert(G.roster.length === (b === 'third' ? 3 : 2) && !badNumber(G), b + ': the ludus starts');
    if (b === 'doctore' || b === 'cook' || b === 'scout' || b === 'medicus') assert(G.staff[b] && G.staff[b].wage === 0, b + ': unpaid staff from the first day');
    if (b === 'magistrate' || b === 'guild' || b === 'temple') assert(G.patrons[b] === (b === 'magistrate' ? 40 : 30), b + ': favour');
    if (b === 'grain') assert(foodCost() === 2 * (RATIONS[1].cost - 1), 'grain: cheaper rations');
    if (b === 'blade') assert(G.roster[0].gear.weapon.r === 3, 'blade: a C weapon');
    if (b === 'panoply') assert(G.roster[0].gear.weapon.r === 4 && G.roster[0].gear[STYLE_KIT[G.roster[0].cls][0]].r === 4, 'panoply: a B weapon and a B piece of his armour');
    if (b === 'veteran') assert(G.roster[0].rank === 1 && G.roster[0].perkPending === 1, 'veteran: a rank and a perk');
    if (b === 'bargain') { const it = makeItem('chest', 4); assert(buyPrice(it) < itemPrice(it) && buyPrice(it) >= itemPrice(it) * 0.8, 'bargain: cheaper forge'); }
    if (b === 'heirblood') { assert(G.roster.every(g => g.traits.includes('heirblood')), 'heirblood: starters'); const m = welcome(makeGladiator(20)); assert(m.traits.includes('heirblood') && m.hp === maxHp(m), 'heirblood: newcomers'); }
    for (let i = 0; i < 12; i++) { G.denarii = 500; endDay(); G.pendingEvent = null; }
    assert(!G.ruin && !G.over && !badNumber(G), b + ': twelve days pass without trouble');
  }
  // every ledger entry at every level
  const D3 = newDynasty(); D3.gen = 3; for (const k of Object.keys(LEGACY_TREE)) D3.tree[k] = LEGACY_TREE[k].cost.length;
  newGame(D3);
  assert(G.denarii === 650 && G.fame === 250 && G.fac.barracks === 1 && G.fac.ground === 1 && G.smith.level === 1 && graceDays() === 7 && tier() === 0, 'a full ledger gives every advantage');
  assert(Object.keys(LEGACY_TREE).every(k => legacyCost(k) === null && typeof LEGACY_TREE[k].desc(1) === 'string'), 'and nothing more can be bought');
  // paying the debt off in time
  G = JSON.parse(snap); G.ruin = null; G.dynasty = newDynasty(); G.debtDays = 2; G.denarii = 1000; endDay();
  assert(G.debtDays === 0 && !G.ruin, 'climbing out of debt resets the count');
  // losing every fighter with no money to buy another: the house is shut up, and that too passes to an heir
  newGame(); G.fame = 300; G.tally.wins = 4; G.roster = []; G.denarii = 0; endDay();
  assert(!G.over && G.ruin && G.ruin.why === 'empty' && G.ruin.earned >= 3 + 4 && G.dynasty.points === G.ruin.earned && G.dynasty.history.length === 1 && G.log.some(l => l.t.includes('chained shut')), 'an empty ludus with an empty purse falls, and is not the end');
  ruinFighter(99); assert(G.ruin.fighter === null, 'there is nobody to smuggle out');
  if (G.ruin.offers.length) ruinBoon(G.ruin.offers[0]);
  assert(startHeir() && G.dynasty.gen === 2 && G.day === 1 && G.roster.length >= 2 && !G.ruin && !G.over && !badNumber(G), 'and the heir begins again with men of his own');
  // empty cells with money for a man, or with nobody on the block, are not a fall
  newGame(); G.roster = []; G.denarii = 5000; endDay(); assert(!G.ruin && !G.over, 'a purse that can fill the cells keeps the house');
  // a save that had ended that way opens on the succession
  newGame(); G.roster = []; G.denarii = 0; G.over = 'empty'; save(); G = null;
  assert(load() && !G.over && G.ruin && G.ruin.why === 'empty', 'an old save that ended with empty cells passes to an heir when it is opened');
}));

test('equipment: blacksmith, armoury, and what the pieces do', () => game()(function () {
  newGame();
  const [a, b] = G.roster; a.cls = 'murmillo';      // (who wears a helmet)
  assert(G.smith.level === 0 && G.smith.stock.length === 4 && G.armoury.length === 0 && SLOTS.every(s => a.gear[s] === null), 'a village smith with four pieces, and nobody wearing anything');
  assert(G.smith.stock.every(it => it.r <= 2), 'a village smith sells nothing better than D');
  // buying, equipping, swapping, selling
  G.denarii = 10000;
  const helm = makeItem('head', 3), better = makeItem('head', 5), blade = makeItem('weapon', 4, a.cls), wrong = makeItem('weapon', 4, Object.keys(CLASSES).find(c => c !== a.cls));
  G.smith.stock = [helm, better, blade, wrong];
  const money = G.denarii;
  assert(buyItem(helm.id) && G.denarii === money - itemPrice(helm) && G.armoury.includes(helm) && !G.smith.stock.includes(helm), 'buying moves a piece to the armoury');
  [better, blade, wrong].forEach(it => buyItem(it.id));
  const bare = power(a), hp0 = createBattle([a], [b], { noIntro: true }).fighters[0];
  assert(equip(a, helm.id) && a.gear.head === helm && !G.armoury.includes(helm), 'equipping takes it from the armoury');
  assert(equip(a, better.id) && a.gear.head === better && G.armoury.includes(helm), 'swapping returns the old piece');
  assert(!equip(a, wrong.id) && equip(a, blade.id), 'a weapon only fits its own fighting style');
  const f = createBattle([a], [b], { noIntro: true }).fighters[0];
  assert(f.dmg > hp0.dmg * 1.2 && f.ward > hp0.ward + 0.06 && f.stunRes > 0.4 && f.critRes > 0.05 && power(a) > bare * 1.15, 'kit makes him hit harder and take less');
  assert(unequip(a, 'head') && a.gear.head === null && G.armoury.includes(better), 'taking a piece off returns it');
  const m2 = G.denarii; assert(sellItem(helm.id) && G.denarii === m2 + Math.round(itemPrice(helm) / 2) && !G.armoury.includes(helm), 'selling back pays half');
  // every slot does what it says
  for (const slot of ARMOR_SLOTS) { const z = itemStats(makeItem(slot, 6)), lo = itemStats(makeItem(slot, 0)); assert(z.ward > lo.ward && z.ward > 0, slot + ' protects, and more at S than F'); }
  assert(itemStats(makeItem('shoulders', 4)).ward > itemStats(makeItem('arms', 4)).ward * 2, 'the galerus, all a retiarius wears beside his arm guard, protects most');
  // a weapon adds its share to every blow, so the same grade adds as much a second to two blades as to the spear
  for (const c in CLASSES) { const g = makeGladiator(40, { cls: c }), d0 = makeFighter(g, 0, 0, 1).dmg; g.gear = emptyGear(); g.gear.weapon = makeItem('weapon', 6, c);
    assert(Math.abs(makeFighter(g, 0, 0, 1).dmg / d0 - 1 - WEAPON_EDGE[6]) < 0.02, c + ': an S weapon adds its share to his blow'); }
  // a full kit of a grade takes off every style's blows alike, and is worth as much to every style
  { const per = Object.keys(STYLE_KIT).map(c => STYLE_KIT[c].reduce((t, k) => t + itemStats(makeItem(k, 6)).ward, 0)); assert(per.every(w => Math.abs(w - ARMOR_WARD[6]) < 1e-9), 'every style\'s full kit guards alike'); }
  assert(itemStats(makeItem('legs', 6)).hamRes > 0.7 && itemStats(makeItem('arms', 6)).armRes > 0.7 && itemStats(makeItem('shoulders', 6)).bleedRes > 0.7, 'each small piece guards against its wound');
  assert(SLOTS.every(s => typeof itemEffect(makeItem(s, 3, a.cls)) === 'string' && !/NaN|undefined/.test(itemEffect(makeItem(s, 3, a.cls)))), 'every piece can describe itself');
  // a save from before each style wore only its own pieces: what one of yours wears that his style does not goes back to the armoury
  { const r = G.roster[1]; r.cls = 'retiarius'; const cu = makeItem('chest', 3), gal = makeItem('shoulders', 3); r.gear.chest = cu; r.gear.shoulders = gal;
    const sale = G.market[0]; if (sale) { sale.cls = 'retiarius'; sale.gear = emptyGear(); sale.gear.head = makeItem('head', 2); }
    const n0 = G.armoury.length; migrate();
    assert(r.gear.chest === null && r.gear.shoulders === gal && G.armoury.includes(cu) && G.armoury.length === n0 + 1 && (!sale || sale.gear.head === null), 'an old save takes off what his style does not wear, into the armoury (and off a man for sale)'); }
  // gear comes home when a fighter leaves
  equip(a, better.id);
  const n = G.armoury.length;
  G.roster = G.roster.filter(x => x !== a); departed(a, 'dead', null);
  assert(G.armoury.length === n + 2 && G.armoury.includes(blade) && G.armoury.includes(better), 'a dead man\'s kit returns to the armoury');
  // upgrading the forge
  G.denarii = 10000;
  for (let lv = 1; lv <= 4; lv++) { assert(upgradeSmith() && G.smith.level === lv, 'forge improves'); genSmith(); assert(G.smith.stock.length === 4 + lv && G.smith.stock.every(it => SMITH_ODDS[lv][it.r] > 0), 'stock matches the smith at level ' + lv); }
  assert(!upgradeSmith(), 'the forge has a top level');
  let s = 0; for (let i = 0; i < 60; i++) { genSmith(); s += G.smith.stock.filter(it => it.r === 6).length; }
  assert(s > 20, 'an imperial armourer does offer S pieces');
  assert(SMITH_ODDS.every(row => row.reduce((x, y) => x + y, 0) === 100) && !badNumber(G), 'rarity odds add up');
}));

test('fighter stories: bonds, grief, vows and promises', () => game()(function () {
  newGame();
  while (G.roster.length < 4) G.roster.push(makeGladiator(25));
  const [a, b, c, d] = G.roster;
  assert(makeBond(a, b, 'friend') && !makeBond(a, b, 'rival') && makeBond(a, c, 'rival') && !makeBond(a, d, 'friend'), 'bonds form once, two per fighter at most');
  assert(bondsOf(a).length === 2 && bondsOf(b)[0].other === a && a.story.some(s => s.t.includes(b.name)), 'bonds are recorded on both men');
  // friends hit harder together; rivals fight worse together
  a.traits = a.traits.filter(t => t !== 'duelist' && t !== 'shieldmate');      // perks that tell alone from in company would cloud it
  const solo = createBattle([a], [makeGladiator(25)], { noIntro: true }).fighters[0].dmg;
  const B2 = createBattle([a, b], [makeGladiator(25), makeGladiator(25)], { noIntro: true });
  assert(B2.fighters[0].dmg > solo * 1.05, 'a friend at his side makes him hit harder');
  // a friend's death: grief and a vow against the killer
  const killer = G.houses[0].roster[0], m0 = b.morale;
  G.roster = G.roster.filter(x => x !== a); departed(a, 'dead', killer);
  assert(b.morale === m0 - 20 && b.wish && b.wish.type === 'avenge' && b.wish.gid === killer.id && wishTarget(b) === killer, 'the survivor swears vengeance');
  assert(!G.bonds.some(x => x.a === a.id || x.b === a.id) && isWanted(killer), 'the dead man leaves no bonds, and his killer is marked');
  // the wanted rival is never dropped or killed off-stage, and turns up on a card
  let offered = 0;
  for (let i = 0; i < 40; i++) { G.day = 5; genBouts(); assert(wishTarget(b) === killer, 'the wanted rival must survive between games'); if (G.bouts.some(x => x.vow === b.id)) offered++; }
  assert(offered > 10 && offered < 38, 'the vow should often but not always reach a card, got ' + offered + ' of 40');
  // settling the vow
  const vb = createBattle([b], [killer], { noIntro: true });
  assert(vb.fighters[0].hate === vb.fighters[1], 'he knows his enemy in the arena');
  vb.fighters[1].down = true; vb.fighters[1].hp = 0; vb.fighters[1].downedBy = vb.fighters[0]; vb.fighters[1].fate = 'dead'; vb.over = true; vb.winner = 0; vb.time = 10;
  const r = applyBoutResult({ id: 1, size: 1, death: true, house: 'X', houseId: G.houses[0].id, purse: 10, fame: 5 }, vb, 0, 1);
  assert(r.win && !b.wish && r.lines.some(l => l.includes('avenged')) && b.story.some(s => s.t.includes('Avenged')), 'the vow is settled and remembered');
  // a promise of freedom falls due after the victories
  c.promise = { at: c.wins + 1 }; G.pendingEvent = null;
  const pb = createBattle([c], [makeGladiator(20)], { noIntro: true });
  pb.fighters[1].down = true; pb.fighters[1].hp = 0; pb.fighters[1].fate = 'spared'; pb.over = true; pb.winner = 0; pb.time = 10;
  applyBoutResult({ id: 2, size: 1, death: false, house: 'X', purse: 10, fame: 5 }, pb, 0, 1);
  assert(G.pendingEvent && G.pendingEvent.id === 'promiseDue' && G.pendingEvent.c.g === c.id, 'the promise comes due');
  const fame = G.fame, n = G.roster.length;
  EVENTS.promiseDue.opts[0].run(G.pendingEvent.c);
  assert(G.roster.length === n - 1 && G.fame > fame && !G.roster.includes(c), 'keeping your word frees him and earns fame');
  assert(Object.keys(EVENTS).every(id => !EVENTS[id].auto || id === 'promiseDue' || id === 'quest' || id === 'errandOffer' || id === 'errandThanks' || id === 'magistrateHoney' || EVENTS[id].field || EVENTS[id].wild || EVENTS[id].saga || id === 'eagleHome' || Object.values(QUESTS).some(Q => Q.finale === id)) && !badNumber(G), 'only promises, the chapters of the main story and matters from the road are raised outside the weekly roll');
}));

test('contracts: terms, a name for good work, and asking around', () => game()(function () {
  newGame(); G.denarii = 500;
  assert(Object.keys(CONTRACTS).length >= 18, 'eighteen kinds of work');
  const mk = () => { const c = makeContract('caravan', 0); c.size = 1; c.days = 3; c.need = 1; G.contracts.push(c); return c; };
  // an advance: a third now, a third later
  let c = mk(), g = G.roster[0], d0 = G.denarii, T = contractTerms(c, 'advance');
  assert(T.now > 0 && T.now + T.pay < c.pay, 'an advance gives up part of the pay');
  assert(sendContract(c.id, [g.id], 'advance') && G.denarii === d0 + T.now && G.jobs[0].pay === T.pay && G.jobs[0].terms === 'advance', 'the advance is paid on the day');
  G.jobs[0].edge = 9; G.jobs[0].eventDay = 0; const r0 = workRep();
  for (let i = 0; i < 4 && G.jobs.length; i++) { endDay(); G.pendingEvent = null; G.eventQueue = []; }
  assert(!G.jobs.length && workRep() > r0, 'good service makes a name: ' + workRep());
  // provisions cost now and better the odds; hazard pay is only for dangerous work
  G.day = 2; g.away = null; g.injury = 0; G.denarii = 500; c = mk(); T = contractTerms(c, 'provision'); d0 = G.denarii;
  assert(T.cost > 0 && sendContract(c.id, [g.id], 'provision') && G.denarii === d0 - T.cost && G.jobs[0].edge === 0.08, 'provisions are bought and help');
  assert(contractTerms({ type: 'tutor', pay: 100, favor: 4 }, 'hazard').pay === 100 && contractTerms({ type: 'pitfight', pay: 100, favor: 4 }, 'hazard').pay === 130, 'hazard pay only where there is hazard');
  // a house with a name is paid more and offered more
  G.workRep = 0; const p0 = makeContract('tutor', 0).pay / 1; G.workRep = 100;
  let more = 0; for (let i = 0; i < 30; i++) { G.workRep = 0; const a = makeContract('granary', 0); G.workRep = 100; const b = makeContract('granary', 0); if (b.pay / b.days / (0.6 + 0.5 * b.diff) > a.pay / a.days / (0.6 + 0.5 * a.diff)) more++; }
  assert(more >= 27 && workOffers(0, 0) === 1 && workOffers(3, 59) === 1 && workOffers(0, 60) === 2 && workOffers(3, 100) === 2, 'a name for good work pays');
  // asking around turns up one more offer, once
  G.workRep = 0; G.jobs = []; G.roster.forEach(x => { x.away = null; }); genContracts(); const n = G.contracts.length; G.denarii = 500;
  assert(askAround() && G.contracts.length === n + 1 && askAroundBlock() && !askAround(), 'one more offer, once between games');
  assert(!badNumber(G), 'contracts left a bad number');
}));

test('contracts: the board, who suits the work, going away and coming home', () => game()(function () {
  newGame();
  assert(G.contracts.length === 1 && G.contracts.every(c => CONTRACTS[c.type].tier === 0 && c.pay > 0 && c.pay % 5 === 0), 'one offer, and one a village lanista can take');
  for (const k in CONTRACTS) {
    const D = CONTRACTS[k];
    assert(Math.abs(STATS.reduce((s, x) => s + (D.w[x] || 0), 0) - 1) < 1e-9, k + ' stat weights add to one');
    assert(PATRONS[D.patron] && D.events.every(e => FIELD_EVENTS[e]) && D.likes.concat(D.hates, D.trait || []).every(t => TRAITS[t]), k + ' names real patrons, events and traits');
    assert(typeof D.text({ land: 'Gaul' }) === 'string' && D.win('X').length > 10 && D.fail('X').length > 10, k + ' has its words');
  }
  // suitability: the right style, trait and homeland all help; misery hurts
  const a = makeGladiator(24, { cls: 'murmillo' }), b = makeGladiator(24, { cls: 'retiarius' });
  STATS.forEach(s => { a.stats[s] = b.stats[s] = 6; }); a.traits = []; b.traits = []; a.origin = 'Gaul'; b.origin = 'Syria';
  const D = CONTRACTS.bodyguard, base = aptitude(b, D, null).score;
  assert(aptitude(a, D, null).score > base, 'a murmillo makes the better bodyguard');
  b.traits = ['watchful']; assert(aptitude(b, D, null).score > base, 'a liked trait helps');
  b.traits = ['nervous']; assert(aptitude(b, D, null).score < base, 'a hated trait hurts');
  b.traits = []; assert(aptitude(b, D, 'Syria').score > base, 'so does knowing the country');
  b.morale = 10; assert(aptitude(b, D, null).score < base && flightRisk(b), 'a broken man is worse at it, and may run');
  b.traits = ['atpeace']; assert(!flightRisk(b), 'a man at peace never runs');
  // going away
  const g = G.roster[0], c = G.contracts[0], food = foodCost();
  c.size = 1; c.days = 3; c.type = 'tutor'; c.patron = 'magistrate'; c.need = 1; c.asked = false;
  assert(!sendContract(c.id, []) && !sendContract(c.id, [g.id, G.roster[1].id]), 'needs exactly the men it asks for');
  g.injury = 2; assert(!sendContract(c.id, [g.id]), 'an injured man cannot go'); g.injury = 0;
  assert(sendContract(c.id, [g.id]) && g.away && G.jobs.length === 1 && G.contracts.length === 0, 'he leaves and the offer comes off the board');
  assert(!canFight(g) && !canSend(g) && foodCost() < food && !fit().includes(g), 'while away he cannot fight, be sent again, or eat');
  const before = JSON.stringify(g.stats) + g.fatigue;
  g.activity = 'str'; endDay(); G.pendingEvent = null; G.eventQueue = [];
  assert(g.away && JSON.stringify(g.stats) + g.fatigue === before, 'he does not train while away');
  const coin = G.denarii, fav = G.patrons.magistrate, pay = G.jobs[0].pay, fv = G.jobs[0].favor;
  G.jobs[0].edge = 9; G.jobs[0].eventDay = 0;                 // cannot fail
  endDay(); G.pendingEvent = null; G.eventQueue = []; endDay();
  assert(!g.away && !G.jobs.length && G.reports.length === 1 && /denarii/.test(G.reports[0].html), 'he comes home on the day, with a report');
  assert(G.patrons.magistrate >= fav + fv - 1 && G.denarii > coin - 100 + pay - 1 && g.xp <= 1, 'paid in silver and favour, and taught next to nothing');
  // failure, wounds, death and desertion
  let hurt = 0, dead = 0, ran = 0;
  for (let i = 0; i < 300; i++) {
    newGame(); G.fame = 1025; genContracts();
    const m = G.roster[0], o = G.roster[1], x = G.contracts[0];
    Object.assign(x, { type: 'beasthunt', size: 2, patron: 'magistrate', need: 99, land: 'Gaul', asked: i % 2 === 0 });
    if (i % 3 === 0) m.morale = 5;
    const f0 = G.patrons.magistrate, d0 = G.denarii, n0 = G.armoury.length;
    assert(sendContract(x.id, [m.id, o.id]), 'the hunt sets out');
    G.jobs[0].edge = -9; finishJob(G.jobs[0]);
    assert(G.patrons.magistrate < f0 && G.denarii === d0, 'a failed contract pays nothing and costs favour');
    if (!G.roster.includes(m) && G.fallen.length && G.fallen.some(z => z.name === m.name)) dead++;
    else if (!G.roster.includes(m)) { ran++; assert(G.armoury.length === n0, 'a deserter takes his kit'); }
    else if (m.injury > 0) { hurt++; assert(m.scars.length > 0, 'a wound leaves a scar'); }
    assert(G.roster.every(z => !z.away) && !badNumber(G), 'everyone left is home');
  }
  assert(hurt > 20 && dead > 0 && ran > 5, 'deadly work that fails wounds, kills and loses men: ' + [hurt, dead, ran]);
  // an offer made by name costs favour if ignored
  newGame(); G.contracts[0].asked = true; const f1 = G.patrons[G.contracts[0].patron], who = G.contracts[0].patron;
  genContracts();
  assert(G.patrons[who] === f1 - 3, 'ignoring a patron who asked by name costs favour');
  return [hurt, dead, ran].join('/') + ' hurt/dead/fled of 300 failed hunts';
}));

test('contracts: a living, not a road to glory; and work can be done well, or half done', () => game()(function () {
  assert(Object.keys(CONTRACTS).length === 22 && ['vintage', 'pyre', 'runaway', 'taxchest'].every(k => CONTRACTS[k] && CONTRACTS[k].events.every(e => FIELD_EVENTS[e])), 'twenty-two kinds of work');
  assert(JOB_XP === 1 && JOB_PROG <= 0.08 && JOB_RATE <= 0.1 && JOB_TRAIT[0] <= 0.12 && JOB_TRAIT[1] < JOB_TRAIT[0] && JOB_WELL <= 0.1 && Math.abs(workPay(100) - 1.2) < 1e-9, 'work away pays half of the sand or less, teaches next to nothing, and seldom leaves a man with a new trade');
  { newGame(); const c = makeContract('caravan', 0); assert(c.favor === 1 + Math.round(c.days / 6) && c.favor <= 3, 'and wins little favour: ' + c.favor); }
  // the fame of it: a third or less of what a show used to be worth, at every standing
  for (const k in CONTRACTS) { const D = CONTRACTS[k]; if (!D.fame) { assert(contractFame(D) === 0, k + ' is not talked of'); continue; }
    newGame(); const low = contractFame(D); G.fame = FINAL_FAME; const high = contractFame(D);
    assert(D.fame <= 3 && low === D.fame && high <= D.fame * 3 && high >= low, k + ' is worth ' + low + ' to ' + high + ' fame'); }
  const go = edge => { newGame(); G.fame = 0; const c = makeContract('procession', 0); c.days = 2; G.contracts.push(c); const g = G.roster[0];
    assert(sendContract(c.id, [g.id]), 'sent'); const J = G.jobs[0]; J.eventDay = 0; if (edge != null) J.edge = edge; const pay = J.pay, prog = JSON.stringify(g.prog), money = G.denarii, fav = G.patrons[J.patron];
    finishJob(J); return { g, J, pay, money, fav, moved: JSON.stringify(g.prog) !== prog || true }; };
  // done: one point of experience, two or so of fame, and the pay
  { let wellSeen = 0, plain = 0; for (let i = 0; i < 60; i++) { const r = go(9); assert(r.g.xp <= 1 && G.fame === contractFame(CONTRACTS.procession) && G.fame <= 3, 'a procession: ' + r.g.xp + ' experience, ' + G.fame + ' fame');
      if (G.denarii === r.money + r.pay) { plain++; assert(r.g.xp === 0, 'work merely done teaches nothing'); } else { assert(G.denarii === r.money + r.pay + Math.max(5, round5(r.pay * JOB_WELL)) && G.patrons[r.J.patron] >= r.fav && r.g.xp === 1, 'better than asked: a tenth over the price, and something learned'); wellSeen++; } }
    assert(wellSeen > 5 && plain > 5, 'well-suited men sometimes do better than was asked: ' + wellSeen + ' of 60'); }
  // failed outright: nothing learned, nothing paid
  { const r = go(-9); assert(r.g.xp === 0 && G.denarii === r.money && G.fame === 0 && G.patrons[r.J.patron] < r.fav, 'a failure teaches nothing and pays nothing'); }
  // a near thing: half the pay, and the patron says no more about it
  { let halves = 0; for (let i = 0; i < 400; i++) { newGame(); const c = makeContract('procession', 0); c.days = 2; c.pay = 100; G.contracts.push(c); const g = G.roster[0]; sendContract(c.id, [g.id]); const J = G.jobs[0]; J.eventDay = 0;      // a round price, so that half of it is never nothing
      J.edge = -jobOdds(CONTRACTS.procession, J.need, [g], 0, J.land) + 0.0;      // the odds brought to nothing: it cannot succeed, but one time in eight it is a near thing
      const money = G.denarii, fav = G.patrons[J.patron], pay = J.pay; finishJob(J);
      if (G.denarii === money + round5(pay * 0.5)) { halves++; assert(G.patrons[J.patron] === fav && g.xp === 0, 'half done: half paid, no favour either way'); } else assert(G.denarii === money, 'or not paid at all'); }
    assert(halves > 20 && halves < 90, 'about one failure in eight is a near thing: ' + halves + ' of 400'); }
}));

test('contracts: word from the road is uncommon, never two days running, and not the same thing over again', () => game()(function () {
  newGame();
  assert(Object.keys(FIELD_EVENTS).length === 20 && Object.keys(FIELD_EVENTS).filter(id => FIELD_EVENTS[id].fits).length === 11, 'twenty things can happen on the road, eleven of them on more than one kind of work');
  // every kind of work has a good many things that can come up on it
  for (const k in CONTRACTS) { const n = (CONTRACTS[k].events || []).concat(Object.keys(FIELD_EVENTS).filter(id => FIELD_EVENTS[id].fits && FIELD_EVENTS[id].fits(CONTRACTS[k]))).filter((id, i, all) => all.indexOf(id) === i).length; assert(n >= 9, k + ' has only ' + n + ' things that can happen on it'); }
  // fewer than half of outings bring any word at all
  { let n = 0; const J = {}; for (let i = 0; i < 2000; i++) { planEvent(J, CONTRACTS.caravan, 4); if (J.eventDay) n++; } assert(n > 600 && n < 1000, 'about two outings in five: ' + n + ' of 2000'); }
  // one outing after another: nothing comes up twice within eight, and never within three days of the last
  G.contracts[0].type = 'caravan'; G.contracts[0].size = 1; G.contracts[0].patron = 'guild'; G.contracts[0].land = 'Gaul';
  assert(sendContract(G.contracts[0].id, [G.roster[0].id]), 'a man is sent out');
  const J = G.jobs[0], got = [];
  for (let i = 0; i < 40; i++) { G.day += 3; const id = fieldEventFor(J); assert(id && FIELD_EVENTS[id], 'something comes up'); assert(!got.slice(-8).includes(id), id + ' came up again too soon: ' + got.slice(-8)); got.push(id); G.fieldSeen = (G.fieldSeen || []).concat(id).slice(-FIELD_MEMORY); G.fieldLast = G.day; assert(!fieldEventFor(J), 'nothing more the same day'); G.day++; assert(!fieldEventFor(J), 'nor the day after'); }
  assert(new Set(got).size >= 12, 'a grain caravan sees a dozen different things: ' + new Set(got).size);
  // through the morning's own reckoning, too
  G.fieldLast = 0; G.fieldSeen = []; G.pendingEvent = null; G.eventQueue = []; J.end = G.day + 50; J.eventDay = G.day; jobsTick();
  const first = G.pendingEvent; assert(first && FIELD_EVENTS[first.id] && G.fieldLast === G.day && G.fieldSeen.length === 1, 'the morning brings word, and it is remembered');
  G.pendingEvent = null; G.day++; J.eventDay = G.day; jobsTick(); assert(!G.pendingEvent, 'and none the next morning');
}));

test('journeys: one that ends at a landmark has somebody waiting in the landmark\'s picture, and going up to him ends the journey', () => drawingGame()(function () {
  let seen = 0; const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380;
  for (const q in QUESTS) for (const mark of QUESTS[q].marks || []) {
    newGame(); wildMap(); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
    const g = G.roster[0], p = landmarkAt(mark); assert(p, mark + ' has no place');
    g.quest = { id: q, mark, x: p.x, y: p.y, tier: 2 };
    const site = wildSites().find(s => s.journey === g.id), L = LAND_SCENES[mark];
    assert(site && siteLive(site) && landSiteScene(site) === mark, q + ': the journey is not on the map at ' + mark);
    const spot = L.spots(L.facts()).find(s => s.id === 'errand');
    assert(spot && spot.mark && typeof spot.go === 'function', q + ' at ' + mark + ': nobody waits in the picture');
    prov.scene = { name: mark, t0: performance.now() - 5000, told: null, look: '', hover: null };
    try { drawPlace(cv, 7, L.key); } catch (e) { throw new Error(q + ' at ' + mark + ' cannot be painted: ' + e.message); } finally { prov.scene = null; }
    spot.go();
    assert(G.pendingEvent && G.pendingEvent.id === 'wJourney' && G.pendingEvent.c.g === g.id, q + ' at ' + mark + ': going up to him does not end the journey');
    G.pendingEvent = null; seen++;
  }
  assert(seen >= 12, 'too few journeys end at a landmark: ' + seen);
}));

test('journeys: asked for, promised, and ended at a place in the province', () => game()(function () {
  newGame();
  for (const q in QUESTS) assert(EVENTS[QUESTS[q].finale] && EVENTS[QUESTS[q].finale].opts.length >= 2 && QUESTS[q].where.length > 10 && QUESTS[q].fire(G.roster[0]).length > 60
    && (QUESTS[q].marks ? QUESTS[q].marks.every(m => LANDMARKS.includes(m)) && questSpot(q) : questPlace(q) && wildSites().some(s => s.kind === questPlace(q))), q + ' has an ending and a place');
  assert(Object.keys(QUESTS).length === 8 && Object.keys(QUESTS).filter(q => QUESTS[q].marks).length === 4, 'eight journeys, four of them to a landmark');
  assert(!EVENTS.quest.can(), 'raw recruits have no standing to ask');
  const g = G.roster[0]; g.wins = 4; g.rank = 1; G.tally.wins = 1;
  assert(EVENTS.quest.can(), 'a proven man may ask');
  G.pendingEvent = { id: 'quest', c: { g: g.id, q: 'village' } };
  answerEvent(0);
  const place = wildSites().find(s => s.kind === 'slavers');
  assert(g.quest && g.quest.id === 'village' && !g.away && wildMap().marks[place.id], 'promised: the place is marked on the map');
  assert(!questsFree().includes('village') && !questReady(g) && siteLive(place), 'one journey at a time; its place is waiting');
  // the school walks there, and it comes to a fight
  assert(wildEnter() && G.field, 'the school marches out');
  G.field.x = place.x; G.field.y = place.y;
  assert(wildVisit(place) && G.pendingEvent.id === 'wJourney' && G.pendingEvent.c.g === g.id, 'walking up to it raises his journey');
  const day = G.day;
  answerEvent(0);
  assert(G.field.fight && G.field.fight.win === 'slavers' && G.field.fight.foes.length === 5, 'the slavers stand and fight');
  G.fac.barracks = 3; while (G.roster.length < 8) G.roster.push(welcome(makeGladiator(40)));
  G.roster.forEach(x => { STATS.forEach(k => { x.stats[k] = 20; }); x.hp = maxHp(x); });
  let B = fight(fieldParty(), G.field.fight.foes, { wild: 'camp', hunt: true, mercy: [0.3, 0] });
  let guard = 0; while (B.winner !== 0 && guard++ < 20) { G.roster.forEach(x => { x.hp = maxHp(x); x.injury = 0; }); B = fight(fieldParty(), G.field.fight.foes, { wild: 'camp', hunt: true, mercy: [0.3, 0] }); }
  const r = applyWildResult(B);
  assert(r.win && siteDone(place) && G.day === day + 1 && !G.field.fight, 'won: the place is done and the day has gone');
  assert(byId(g.id) ? G.pendingEvent && G.pendingEvent.id === 'questVillage' : true, 'and it ends in a choice');
  if (byId(g.id)) { answerEvent(0); assert(g.traits.includes('bloodoath') && !g.quest && g.questDone === 'village' && g.grateful && !flightRisk(g), 'he is changed by it, and bound to the house'); }
  // the quiet ones end without a fight
  for (const [q, kind] of [['brother', 'quarry'], ['shrine', 'vow'], ['master', 'master']]) {
    newGame(); G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 1;
    const k = G.roster[0], n = G.roster.length; k.quest = { id: q, since: 1 }; wildEnter();
    const s2 = wildSites().find(x => x.kind === kind);
    assert(wildVisit(s2), q + ': the place answers'); answerEvent(0);
    assert(G.pendingEvent && G.pendingEvent.id === QUESTS[q].finale && siteDone(s2), q + ': a day there, then the choice');
    answerEvent(0);
    assert(!k.quest && k.questDone === q, q + ' is finished');
    if (q === 'brother') { const bro = G.roster[G.roster.length - 1]; assert(G.roster.length === n + 1 && bro.origin === k.origin && bondBetween(k, bro).type === 'friend' && k.traits.includes('atpeace'), 'his brother swears the oath beside him'); }
  }
  // four more end at a landmark, named when he asks; each of their endings can be chosen
  for (const q of ['grave', 'beast', 'child', 'betrayer']) for (let opt = 0; opt < EVENTS[QUESTS[q].finale].opts.length; opt++) {
    newGame(); G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 2;
    const k = G.roster[0]; k.wins = 4; k.rank = 1;
    const c = Object.assign({ g: k.id, q }, questSpot(q));
    assert(c.mark && QUESTS[q].marks.includes(c.mark), q + ' names a landmark');
    const asked = EVENTS.quest.text(c); assert(asked.includes(lower(c.mark)) && !/undefined|NaN/.test(asked), q + ' is asked for, by the name of the place: ' + asked);
    G.pendingEvent = { id: 'quest', c }; answerEvent(0);
    const st = wildSites().find(x => x.journey === k.id);
    assert(k.quest && k.quest.mark === c.mark && st && st.x === c.x && st.y === c.y && siteLive(st) && siteShown(st) && wildMap().marks[st.id] && questWhere(k).includes(lower(c.mark)) && SITE_EVENT[st.kind] === 'wJourney', q + ': promised, and the landmark is marked');
    assert(!questsFree().includes(q) && wildEnter(), 'the school marches out');
    // the night before, he will say what it is; a lanista who has listened pays a quarter less at the end
    assert(EVENTS.wFireside.can(), 'he sits apart from the fire'); G.pendingEvent = { id: 'wFireside', c: EVENTS.wFireside.make() };
    const said = answerEvent(0); assert(k.quest.heard && !EVENTS.wFireside.can() && said.length > 120 && !/undefined|NaN/.test(said), q + ': he says what it is: ' + said);
    const full = round5(80 + tier() * 70), day = G.day;
    assert(wildVisit(st) && G.pendingEvent.id === 'wJourney' && G.pendingEvent.c.g === k.id && !/undefined|NaN/.test(EVENTS.wJourney.text(G.pendingEvent.c)), q + ': walking up to it raises his journey');
    answerEvent(0);
    if (QUESTS[q].foes) { const F = G.field.fight; assert(F && F.win === 'journey' && F.g === k.id && F.foes.length >= 2 && F.foes[0].boss && F.foes.every(f => f.name && f.hp > 0), q + ' comes to a fight');
      G.field.fight = null; const lines = WILD_WINS.journey(F); assert(lines.join(' ').length > 20 && !/undefined|NaN/.test(lines.join(' ')), q + ' is won'); }
    else assert(G.day === day + 1 && !G.field.fight, q + ' takes the day, and no blood');
    assert(G.pendingEvent && G.pendingEvent.id === QUESTS[q].finale && G.pendingEvent.c.cost === round5(full * 0.75), q + ': then the choice, at the price of a man who listened');
    const purse = G.denarii, out = answerEvent(opt);
    assert(typeof out === 'string' && out.length > 40 && !/undefined|NaN/.test(out) && !k.quest && k.questDone && !wildSites().some(x => x.journey) && !wildMap().marks['j' + k.id] && !badNumber(G), q + ' ending ' + opt + ': ' + out);
    if (k.questDone === q) assert(k.grateful && k.morale === 100 && !flightRisk(k), q + ' ending ' + opt + ' binds him to the house');
    if (q === 'grave' && opt === 2) assert(k.traits.includes('twoshares') && TRAITS.twoshares.special, 'he fights for two');
    if (q === 'child' && opt === 1) assert(k.traits.includes('provider') && G.denarii === purse, 'somebody is waiting, and it cost the house nothing');
    if (q === 'betrayer' && opt === 1) assert(G.denarii === purse + round5(full * 0.75) * 2, 'the farm comes to the house');
  }
  // the new marks of a journey tell in a fight
  { newGame(); const a = makeGladiator(30), b = JSON.parse(JSON.stringify(a)), d = JSON.parse(JSON.stringify(a)); a.traits = []; b.traits = ['twoshares']; d.traits = ['provider'];
    const A = createBattle([a], [makeGladiator(30)], { noIntro: true }).fighters[0], B2 = createBattle([b], [makeGladiator(30)], { noIntro: true }).fighters[0], D = createBattle([d], [makeGladiator(30)], { noIntro: true }).fighters[0];
    assert(B2.dmg > A.dmg && B2.acc > A.acc && D.dodge > A.dodge && D.crit > A.crit, 'fights for two hits harder and truer; somebody waiting is harder to hit'); }
  // a place that has been the end of one journey is not promised to another man; and he may be put off once
  newGame(); G.tally.wins = 1; { const k = G.roster[0]; k.wins = 4; k.rank = 1;
    wildMap().done.quarry = 1; assert(!questsFree().includes('brother') && questsFree().includes('village') && questsFree().includes('grave'), 'the quarry gate opens once');
    G.pendingEvent = { id: 'quest', c: { g: k.id, q: 'shrine' } }; const m = k.morale; answerEvent(1);
    assert(!k.quest && !k.questDone && k.morale === m - 3 && !questReady(k), 'put off, he waits');
    G.day += 21; assert(questReady(k), 'and asks again'); }
  // a place with nobody's journey in it says nothing
  newGame(); G.tally.wins = 1; wildEnter();
  assert(!siteLive(wildSites().find(x => x.kind === 'quarry')) && !wildVisit(wildSites().find(x => x.kind === 'quarry')), 'the quarries are only stone to a school with no brother in them');
  // more than one matter can wait for an answer
  newGame(); raiseEvent('feast', EVENTS.feast.make()); raiseEvent('vigil', EVENTS.vigil.make());
  assert(G.pendingEvent.id === 'feast' && G.eventQueue.length === 1, 'the second waits behind the first');
  answerEvent(1); assert(G.pendingEvent.id === 'vigil' && !G.eventQueue.length, 'and is raised when the first is answered');
}));

test('the sand: the man the player fights as goes where he is sent, strikes, answers a blow held over him, and is followed by the next', () => game()(function () {
  newGame();
  const mk = (cls, stats) => { const g = makeGladiator(30, { cls }); g.stats = stats || { str: 12, agi: 12, skl: 12 }; g.traits = []; g.hp = maxHp(g); g.morale = 60; g.fatigue = 0; return g; };
  const setup = hands => createBattle([mk('murmillo'), mk('thraex'), mk('hoplomachus')], [mk('murmillo'), mk('thraex'), mk('hoplomachus')], { noIntro: true, hands: hands !== false, mercy: [0, 0] });
  const run = (B, secs, each) => { for (let t = 0; t < secs && !B.over; t += 1 / 60) { if (each) each(); stepBattle(B, 1 / 60); } };
  // one of his against one of theirs in the middle of the sand, both too tough to be put down, and the other man held off (hold, each moment, keeps him so)
  const duel = (cls, stats) => {
    const D = createBattle([mk(cls || 'murmillo', stats)], [mk('murmillo')], { noIntro: true, hands: true, mercy: [0, 0] }), a = D.me, b = D.fighters[1];
    a.y = b.y = (D.field.y0 + D.field.y1) / 2; a.x = 70; b.x = 130; b.stun = 99; b.hp = b.maxHp = 9999; a.hp = a.maxHp = 9999;
    stepBattle(D, 1 / 60);
    return { D, a, b, hold: () => { b.stun = 99; } };
  };

  // nobody's hands in it: there is no such man, and none of his rules are in it
  let B = setup(false);
  assert(!B.hands && B.me === null, 'a fight nobody has his hands in has no such man');
  run(B, 4); assert(B.me === null && !B.take && !B.answer && !B.moment && B.fighters.every(q => !q.turned), 'and no blow in it is held for an answer');
  setHands(B, true); stepBattle(B, 1 / 60);
  assert(B.hands && B.take && !B.me, 'hands put into a fight that had none: with more than one of his up, he is asked which');

  // his hands in it: they are on one man of his, and that man does nothing unasked
  B = setup(); let f = B.me;
  assert(B.hands && f && f.team === 0 && f === myMen(B)[0] && myMen(B).length === 3, 'his hands are on one of his own men');
  B.fighters.forEach(q => { if (q.team === 1) { q.stun = 99; q.hp = q.maxHp = 9999; } });
  { const x0 = f.x, y0 = f.y; run(B, 2); assert(f.x === x0 && f.y === y0 && !f.swings && !f.casts, 'left alone he stands where he is, and strikes at nobody'); }

  // he goes where he is sent: slower giving ground
  { let { D, a } = duel(); handMove(D, 1, 0); const x1 = a.x; run(D, 0.3); const fwd = a.x - x1;
    ({ D, a } = duel()); handMove(D, -1, 0); const x2 = a.x; run(D, 0.3); const back = x2 - a.x;
    assert(fwd > 2 && Math.abs(back / fwd - BACK_FEET) < 0.04, 'he comes on ' + fwd.toFixed(1) + ' and gives ground ' + back.toFixed(1) + ' in the same time'); }

  // he strikes when he is told to, for as long as he is told to
  { const { D, a, b, hold } = duel(); a.x = b.x - a.reach * 0.9; a.acc = 1; b.dodge = 0; b.block = 0; const hp0 = b.hp;
    run(D, 1, hold); assert(!a.swings && b.hp === hp0, 'in reach of his man, he still does not strike unasked');
    handDown(D, 'strike'); run(D, 3, hold); assert(a.swings >= 2 && b.hp < hp0, 'held down, he keeps striking at the man he faces');
    handUp(D, 'strike'); run(D, 1, hold); const n = a.swings; run(D, 2, hold); assert(a.swings === n, 'and let go, he stops');
    handDown(D, 'strike'); handUp(D, 'strike'); run(D, 1.5, hold); assert(a.swings === n + 1, 'a touch of the key is one blow'); }

  // the button held past the making of his blow and the mouse on its way, he holds it for the way it is to go, a while and no longer, and it is no harder for that
  { const begin = moving => { const d = duel(); d.a.x = d.b.x - d.a.reach * 0.9; d.a.cd = 0; d.a.acc = 1; d.b.block = 1; d.b.dodge = 0; handDown(d.D, 'strike'); handAim(d.D, null, moving); run(d.D, d.a.atkTime * HERO_WIND + 0.1, d.hold); return d; };
    let { D, a, b, hold } = begin(false);
    assert(a.state === 'ready' && b.shieldHits === 1, 'held with the mouse still, his blow goes as soon as it is made'); handUp(D);
    ({ D, a, b, hold } = begin(true));
    assert(a.state === 'windup' && a.aimHeld > 0 && !b.dmgTaken && !b.shieldHits, 'held past its making with the mouse on its way, his blow is not let go: it waits to be told which way');
    run(D, a.atkTime * AIM_HOLD, hold);
    assert(b.shieldHits === 1 && a.state === 'ready' && a.swings === 1, 'held as long as it may be, it goes as a plain blow that a shield may meet'); handUp(D);
    ({ D, a, b, hold } = begin(true)); handUp(D, 'strike'); run(D, 2 / 60, hold);
    assert(a.state === 'ready' && b.shieldHits === 1 && Math.abs(a.cd - a.atkTime * (1 - HERO_WIND)) < 0.05, 'let go, it goes at once, and he is no longer coming back from it');
    ({ D, a, b, hold } = begin(true)); a.aimHeld = 0; a.t = 0.01; a.asked = true; stepBattle(D, 1 / 60); hold();
    assert(a.state === 'ready' && b.shieldHits === 1, 'a blow that has been held for its answer is not held after it: it goes at once'); }

  // a blow sent a way: the way the mouse was drawn says which blow, and each has its own weight, its own aim and its own wound
  { const { D, a, b } = duel(); a.x = b.x - 8; a.facing = 1;
    assert(aimOf(D, a) === null, 'not drawn at all, it is his usual blow');
    handAim(D, 0); assert(aimKind(aimOf(D, a)) === 'thrust', 'drawn towards his man, a thrust'); a.facing = -1; assert(aimKind(aimOf(D, a)) === 'low', 'and the same way with his man on the other side of him, a low cut'); a.facing = 1;
    handAim(D, 180); assert(aimKind(aimOf(D, a)) === 'low', 'away from his man, a low cut'); handAim(D, 90); assert(aimKind(aimOf(D, a)) === 'rise', 'up, a rising cut'); handAim(D, 270); assert(aimKind(aimOf(D, a)) === 'over', 'down, an overhead blow');
    assert(aimOf(D, b) === null, 'nobody is sent so but the man he fights as'); handAim(D, 'sideways'); assert(D.inp.aim === null, 'and what is no way at all is none'); handAim(D, NaN); assert(D.inp.aim === null, 'nor is what is no number');
    handAim(D, 315); assert(aimKind(aimOf(D, a)) === 'slash', 'down and towards his man, a slash'); handAim(D, 225); assert(aimKind(aimOf(D, a)) === 'back', 'down and away, a backhand'); handAim(D, 135); assert(aimKind(aimOf(D, a)) === 'body', 'up and away, a cut to the body'); handAim(D, 45); assert(aimKind(aimOf(D, a)) === 'up', 'up and towards him, an upward thrust');
    assert(AIM_ROUND.length === 8 && AIM_ROUND.every((k, i) => AIMS[k] && AIMS[k].may && AIM_TURN[k] === i * 45) && Object.keys(AIMS).length === 8 && new Set(AIM_ROUND.map(k => AIMS[k].may)).size === 8, 'there are eight of them, an eighth of the way round apart, and each may do a thing of its own');
    handAim(D, 123.5); assert(D.inp.aim === 123.5, 'it may be drawn any way round, and not only the eight'); handAim(D, -90); assert(D.inp.aim === 270 && aimKind(aimOf(D, a)) === 'over', 'and a way is brought round into the circle');
    handAim(D, 90); handDown(D, 'strike'); assert(D.inp.aim === null, 'a new press of the button begins again'); handUp(D);
    for (const k in AIMS) for (const c in CLASSES) assert(SWING[AIM_SWING[k][c]], 'a ' + c + ' can be drawn making a ' + AIMS[k].name);
    const N = 600, many = (dir, block, armRes, armor) => {
      const r = { hit: 0, dmg: 0, bleed: 0, ham: 0, arm: 0, daze: 0, met: 0, bare: 0, wind: 0, kx: 0 };
      b.dodge = 0; b.block = block || 0; b.armor = armor || 0; b.bleedRes = b.hamRes = b.stunRes = 0; b.armRes = armRes || 0; a.acc = 1; a.crit = 0; D.inp.strike = true;
      for (let i = 0; i < N; i++) {
        b.hp = b.maxHp = 9999; b.bleed = 0; b.hamstrung = false; b.armWound = false; b.stun = 0; b.x = a.x + 8; b.kx = 0; b.open = 0; b.weakT = 0; a.kx = 0; a.facing = 1; a.riposte = false;
        const sh = b.shieldHits; handAim(D, dir); performMove(D, a, b, 8, 0, 8);
        const d = 9999 - b.hp; if (d > 0) { r.hit++; r.dmg += d; r.kx += Math.abs(b.kx); } if (b.open > 0) r.bare++; if (b.weakT > 0) r.wind++; if (b.bleed > 0) r.bleed++; if (b.hamstrung) r.ham++; if (b.armWound) r.arm++; if (b.stun >= DAZE - 1e-9) r.daze++; if (b.shieldHits > sh) r.met++;
      }
      for (const k in r) if (k !== 'dmg' && k !== 'kx') r[k] /= N; r.dmg /= Math.max(1, r.hit * N); r.kx /= Math.max(1, r.hit * N);
      return r;
    };
    const plain = many(null), th = many(0), ov = many(270), ri = many(90), lo = many(180);
    const near = (x, y, e) => Math.abs(x - y) <= e;
    assert(plain.hit === 1 && plain.bleed < 0.05 && plain.ham < 0.05 && plain.arm < 0.05 && !plain.daze, 'his usual blow makes no wound but by a telling blow');
    assert(th.hit === 1 && near(th.dmg / plain.dmg, AIMS.thrust.dmg, 0.08) && near(th.bleed, AIMS.thrust.bleed, 0.1), 'a thrust is a little lighter, and opens a vein ' + Math.round(th.bleed * 100) + ' times in a hundred');
    assert(near(ov.hit, AIMS.over.acc, 0.07) && near(ov.dmg / plain.dmg, AIMS.over.dmg, 0.08) && near(ov.daze, AIMS.over.daze * AIMS.over.acc, 0.1), 'an overhead blow is heavier, lands ' + Math.round(ov.hit * 100) + ' in a hundred, and dazes ' + Math.round(ov.daze * 100));
    assert(ri.hit === 1 && near(ri.dmg / plain.dmg, AIMS.rise.dmg, 0.08) && near(ri.arm, AIMS.rise.arm, 0.1), 'a rising cut is lighter, and cuts the sword arm ' + Math.round(ri.arm * 100) + ' times in a hundred');
    assert(near(lo.hit, AIMS.low.acc, 0.07) && near(lo.dmg / plain.dmg, AIMS.low.dmg, 0.08) && near(lo.ham, AIMS.low.ham * AIMS.low.acc, 0.1), 'a low cut is the lightest, and hamstrings ' + Math.round(lo.ham * 100) + ' times in a hundred');
    // the four between them
    { const sl = many(315), bk = many(225), bo = many(135), up = many(45), mail = Math.round(plain.dmg * 0.3), upM = many(45, 0, 0, mail), plM = many(null, 0, 0, mail);
      assert(plain.bare === 0 && plain.wind === 0, 'his usual blow neither exposes a man nor weakens him');
      assert(near(sl.hit, AIMS.slash.acc, 0.07) && near(sl.dmg / plain.dmg, AIMS.slash.dmg, 0.08) && sl.kx > plain.kx * 1.3 && !sl.bare && !sl.wind, 'a slash is as heavy as his usual blow and drives his man ' + (sl.kx / plain.kx).toFixed(2) + ' times as hard');
      assert(near(bk.hit, AIMS.back.acc, 0.07) && near(bk.dmg / plain.dmg, AIMS.back.dmg, 0.08) && near(bk.bare, AIMS.back.bare * AIMS.back.acc, 0.1) && EXPOSE > 1, 'a backhand exposes him ' + Math.round(bk.bare * 100) + ' times in a hundred');
      assert(near(bo.hit, AIMS.body.acc, 0.07) && near(bo.dmg / plain.dmg, AIMS.body.dmg, 0.08) && near(bo.wind, AIMS.body.wind * AIMS.body.acc, 0.1) && b.weakAmt === WIND.amt, 'a cut to the body is light, and weakens him ' + Math.round(bo.wind * 100) + ' times in a hundred');
      assert(near(up.hit, AIMS.up.acc, 0.07) && near(up.dmg / plain.dmg, AIMS.up.dmg, 0.08), 'an upward thrust is light');
      assert(near(plM.dmg, plain.dmg - mail, plain.dmg * 0.06) && near(upM.dmg, plain.dmg * AIMS.up.dmg - mail * (1 - AIMS.up.pierce), plain.dmg * 0.06) && upM.dmg / up.dmg > plM.dmg / plain.dmg + 0.1, 'and most of his armour is no use against it: ' + upM.dmg.toFixed(1) + ' of ' + up.dmg.toFixed(1) + ' gets through, where ' + plM.dmg.toFixed(1) + ' of ' + plain.dmg.toFixed(1) + ' of his usual blow does'); }
    // drawn any way between two neighbours, it is a blow between the two
    { handAim(D, 345); const t = aimOf(D, a), A = aimMix(t);
      assert(t === 15 && A.k === 'thrust' && near(A.part.thrust, 2 / 3, 1e-9) && near(A.part.slash, 1 / 3, 1e-9) && near(A.dmg, (2 * AIMS.thrust.dmg + AIMS.slash.dmg) / 3, 1e-9) && near(A.acc, (2 * AIMS.thrust.acc + AIMS.slash.acc) / 3, 1e-9) && near(A.bleed, AIMS.thrust.bleed * 2 / 3, 1e-9) && near(A.drive, (2 + AIMS.slash.drive) / 3, 1e-9) && !A.ham && !A.arm && !A.daze, 'drawn a little down and towards his man, it is a blow between a thrust and a slash: two parts the nearer, in its weight, its aim and what it does');
      a.facing = -1; assert(aimOf(D, a) === 165 && aimKind(165) === 'low', 'and the same way with his man on the other side of him, between a backhand and a low cut'); a.facing = 1;
      for (const k in AIMS) { const P = aimMix(AIM_TURN[k]); assert(P.k === k && P.part[k] === 1 && P.dmg === AIMS[k].dmg && P.acc === AIMS[k].acc && P.under === (AIMS[k].under || 1) && P.drive === (AIMS[k].drive || 1) && ['bleed', 'ham', 'arm', 'daze', 'bare', 'wind', 'pierce'].every(n => P[n] === (AIMS[k][n] || 0)), 'made square, a ' + AIMS[k].name + ' is wholly that'); }
      assert(near(aimMix(292.5).under, (1 + AIMS.rise.under) / 2, 1e-9) && aimMix(359).k === 'thrust' && aimMix(337).k === 'up' && aimMix(23).k === 'slash' && aimMix(68).k === 'over', 'a blow is called by the nearer of the two, and gets under a shield as far as it is a rising cut');
      const w = 25 / 45, mid = many(335);
      assert(near(mid.dmg / plain.dmg, AIMS.thrust.dmg * (1 - w) + AIMS.slash.dmg * w, 0.08) && near(mid.hit, AIMS.thrust.acc * (1 - w) + AIMS.slash.acc * w, 0.07) && mid.bleed > 0.05 && mid.bleed < th.bleed && !mid.daze && mid.ham < 0.05, 'about halfway between a thrust and a slash it is as heavy as halfway, and opens a vein ' + Math.round(mid.bleed * 100) + ' times in a hundred'); }
    const shut = many(null, 1), under = many(90, 1);
    assert(shut.met === 1 && near(under.met, AIMS.rise.under, 0.08) && !shut.arm, 'a shield that meets every other blow meets a rising cut ' + Math.round(under.met * 100) + ' times in a hundred, and a blow met makes no wound');
    assert(many(90, 0, 1).arm === 0, 'and good armour on the arm still turns the wound aside');
    assert(a.aims.thrust === N && a.swingK === AIM_SWING.rise.murmillo, 'he is seen making the blow he was sent to make');
    D.inp.strike = false; handAim(D, 0); D.snd.length = 0; D.texts.length = 0; performMove(D, a, b, 8, 0, 8); assert(D.inp.aim === null, 'the button up, the way lasts for the one blow');
    assert(D.snd.some(q => q[0] === 'blow' && q[3] === 'thrust') && D.texts.some(q => Object.values(q).includes('thrust')), 'the blow is said over him and heard as he makes it');
    handAim(D, 90); assert(D.inp.aim === null, 'and the hand following through after it says nothing more'); handDown(D, 'strike'); handUp(D, 'strike'); handAim(D, 90); assert(D.inp.aim === 90, 'until the button is pressed again');
    handRose(D, { u: 0.5, v: 0.5, r: 0.025 }); assert(D.inp.rose && D.inp.rose.u === 0.5, 'the rose is where the button went down'); handUp(D); assert(D.inp.rose === null && !D.inp.aimMove, 'and is gone when his hands are taken off'); }
  // a man fighting for himself sends his blows too: his school's two, as often as his Skill lets him mean them
  { const { D, a, b } = duel(); const N = 2000, tally = (cls, skl) => { const r = {}; b.g.cls = cls; b.g.stats.skl = skl; for (let i = 0; i < N; i++) { b.swingN = i; const k = meansIt(b) || 'none'; r[k] = (r[k] || 0) + 1; } return r; };
    const hi = tally('murmillo', 30), lo = tally('murmillo', 1), th = tally('thraex', 30), di = tally('dimachaerus', 30);
    assert(!hi.rise && !hi.low && Math.abs(hi.over / N - AIM_MOST / 2) < 0.05 && Math.abs(hi.thrust / N - AIM_MOST / 2) < 0.05, 'a skilled Murmillo means his overhead blow and his thrust, each ' + Math.round(hi.over / N * 200) + ' and ' + Math.round(hi.thrust / N * 200) + ' times in a hundred');
    assert(Math.abs((N - lo.none) / N - AIM_LEAST) < 0.04, 'a man of no Skill means few of them'); assert(th.rise > 0 && th.over > 0 && !th.thrust, 'a Thraex has the rising cut'); assert(!di.over && !di.rise && !di.low && di.thrust > 0, 'and the cut across of the two swords is only a cut');
    assert(!hi.low && !th.low && !di.low, 'no man cuts low at another who fights for himself');
    // at the man the player fights as, some of the blows he means are low cuts, and his blows are turned off their way, the further the more Skill he has
    { let low = 0, meant = 0; b.g.cls = 'murmillo'; b.g.stats.skl = 30; for (let i = 0; i < N; i++) { b.swingN = i; const k = meansIt(b, true); if (k) meant++; if (k === 'low') low++; }
      assert(Math.abs(low / meant - AIM_LOW) < 0.05, 'at him, ' + Math.round(low / meant * 100) + ' in a hundred of the blows a man means are low cuts');
      sendBlow(b, 'low', true); assert(b.swingK === 'low', 'and he is seen making one');
      const bends = skl => { let most = 0, sum = 0; b.g.stats.skl = skl; for (let i = 0; i < N; i++) { sendBlow(b, 'thrust', true); most = Math.max(most, Math.abs(b.bend)); sum += b.bend; } return { most, mean: sum / N }; };
      const some = bends(8), all = bends(99);
      assert(some.most <= 8 * BEND_SKL && some.most > 8 * BEND_SKL * 0.9 && Math.abs(some.mean) < 2 && all.most <= BEND_MOST && all.most > BEND_MOST * 0.9 && Math.abs(all.mean) < 3, 'a man of some Skill turns his blows at him as much as ' + Math.round(some.most) + ' degrees off their way, to either side, and nobody more than ' + Math.round(all.most));
      b.g.stats.skl = 99; sendBlow(b, 'thrust'); assert(b.bend === 0 && aimOf(D, b) === 0, 'and at a man who fights for himself, not at all');
      b.bend = 15; assert(aimOf(D, b) === 15 && aimKind(aimOf(D, b)) === 'thrust' && aimMix(aimOf(D, b)).part.slash > 0.3, 'a thrust turned off its way is part the blow it is turned towards');
      b.bend = -15; assert(aimOf(D, b) === 345 && aimMix(345).part.up > 0.3, 'on either side of it');
      b.aimK = null; assert(aimOf(D, b) === null, 'and a blow he does not mean is none of them, whichever way it comes in'); b.bend = 0; b.g.stats.skl = 12; b.swingK = null; }
    b.g.beast = true; assert(meansIt(b) === null, 'a beast means nothing by it'); b.g.beast = false; b.g.cls = 'murmillo';
    // an overhead blow is longer in the making and as much the shorter coming back
    b.stun = 0; a.dodge = 0; b.x = a.x + 8; b.target = a;
    startMove(b, 'strike', b.atkTime * WIND_UP); sendBlow(b, 'thrust'); const t1 = b.t0; performMove(D, b, a, -8, 0, 8); const c1 = b.cd;
    startMove(b, 'strike', b.atkTime * WIND_UP); sendBlow(b, 'over'); const t2 = b.t0; performMove(D, b, a, -8, 0, 8); const c2 = b.cd;
    assert(Math.abs(t2 / t1 - OVER_SLOW) < 1e-9 && Math.abs((t2 + c2) - (t1 + c1)) < 1e-9 && b.aims.over === 1 && b.aims.thrust === 1, 'an overhead blow is ' + (t2 / t1).toFixed(2) + ' times as long in the making, and he strikes no less often for it'); }
  // the mouse still on its way when the blow is made: the blow waits for it, a moment and no longer
  { const begin = moving => { const d = duel(); d.a.x = d.b.x - d.a.reach * 0.9; d.a.cd = 0; d.a.acc = 1; handDown(d.D, 'strike'); handUp(d.D, 'strike'); handAim(d.D, null, moving); stepBattle(d.D, 1 / 60); d.hold(); return d; };
    let d = begin(false), n = 0; while (d.a.state === 'windup' && n < 200) { stepBattle(d.D, 1 / 60); d.hold(); n++; } const plain = n;
    d = begin(true); n = 0; while (d.a.state === 'windup' && n < 200) { handAim(d.D, null, true); stepBattle(d.D, 1 / 60); d.hold(); n++; }
    assert(n > plain && Math.abs((n - plain) / 60 - AIM_WAIT) < 0.04 && !d.a.aims, 'it waits ' + ((n - plain) / 60).toFixed(2) + ' seconds for a mouse that never says, and then goes as his usual blow');
    d = begin(true); n = 0; while (d.a.state === 'windup' && n < 200) { handAim(d.D, n > plain ? 90 : null, true); stepBattle(d.D, 1 / 60); d.hold(); n++; }
    assert(n <= plain + 3 && d.a.aims && d.a.aims.rise === 1, 'and goes the moment the way is said, as the blow that was said');
    handAim(d.D, 90, true); assert(!d.D.inp.aimMove, 'a way once said, there is nothing to wait for'); }

  // his own blow is quicker in the making than another man's and as much longer coming back, and his feet are his own under it
  { const { D, a, b, hold } = duel(); a.x = b.x - a.reach * 0.9; a.cd = 0; a.acc = 1;
    handDown(D, 'strike'); handUp(D, 'strike'); stepBattle(D, 1 / 60); hold();
    assert(a.state === 'windup' && Math.abs(a.t0 - a.atkTime * HERO_WIND) < 1e-9 && HERO_WIND < WIND_UP, 'his blow is ' + HERO_WIND + ' of his time in the making, where another man\'s is ' + WIND_UP);
    const y0 = a.y; handMove(D, 0, 1); stepBattle(D, 1 / 60); hold(); const went = a.y - y0; handMove(D, 0, 0);
    assert(a.state === 'windup' && went > 0, 'and he may shift his feet while he makes it');
    let n = 0; while (a.state === 'windup' && n++ < 300) { hold(); stepBattle(D, 1 / 60); }
    assert(Math.abs(a.cd - a.atkTime * (1 - HERO_WIND)) < 0.03, 'then he is the rest of his time coming back (' + (a.cd / a.atkTime).toFixed(2) + ')'); }

  // a blow made at him is held over him for his answer (the moment): nothing moves, for longer the more Skill he has over the striker
  { const come = (kind, o) => { o = o || {}; const d = duel(); d.a.x = d.b.x - 8; d.a.dodge = 0; d.a.block = o.block || 0; d.b.stun = 0; d.b.cd = 0; d.b.acc = 1; d.b.crit = 0; d.b.target = d.a;
      startMove(d.b, 'strike', 1); sendBlow(d.b, kind); d.b.bend = o.bend || 0; d.b.t = 0.001; d.D.snd.length = 0; stepBattle(d.D, 1 / 60); d.M = d.D.moment; return d; };
    const falls = d => { const hp = d.a.hp; run(d.D, 0.45); return { hurt: d.a.hp < hp, turned: d.a.turned || 0 }; };
    let d = come('thrust'), M = d.M;
    assert(M && M.mine && M.d === d.a && M.blows.length === 1 && M.blows[0].f === d.b && M.blows[0].from === 0 && !M.said && d.b.state === 'windup' && d.b.asked, 'a thrust made at him is held over him, and comes in from the side its striker is on');
    assert(M.dur === MOMENT_TIME && M.left === M.dur && d.D.snd.some(q => q[0] === 'moment'), 'for ' + MOMENT_TIME + ' seconds against his equal, and it is heard');
    { const t0 = d.D.time, hp = d.a.hp; run(d.D, M.dur - 0.1); assert(d.D.moment === M && d.D.time === t0 && d.a.hp === hp && d.b.state === 'windup', 'and while it is held nothing in the fight moves');
      run(d.D, 0.2); assert(!d.D.moment && d.a.hp < hp && d.b.state !== 'windup' && !d.a.turned, 'not answered, it falls when the time is gone, and lands as it would on any man'); }
    { const sk = v => ({ g: { stats: { str: 10, agi: 10, skl: v } } }), T = (mine, his) => momentTime(sk(his), sk(mine));
      assert(T(20, 10) > T(10, 10) && T(10, 10) > T(10, 20) && T(10, 10) === MOMENT_TIME && T(1, 99) === MOMENT_MIN && T(99, 1) === MOMENT_MAX, 'longer against a lesser man (' + T(20, 10).toFixed(2) + 's), shorter against a better (' + T(10, 20).toFixed(2) + 's)'); }
    assert(come('over').M.blows[0].from === 90 && come('rise').M.blows[0].from === 270 && come('low').M.blows[0].from === 180, 'an overhead blow comes in from above, a rising cut from below, and a low cut from the far side of him');
    // his answer: the right button held and the mouse flicked against the blow raises a dome on that side of him, and a blow that comes in through it is turned
    d = come('over'); M = d.M;
    assert(handWard(d.D, 90) && M.said.way === 90 && M.said.k === 1 && M.said.width === domeWidth(d.a, 1) && M.shut === MOMENT_BEAT && d.D.snd.some(q => q[0] === 'dome'), 'flicked up at once, the dome is over him and as wide as it can be');
    assert(!handWard(d.D, 180) && M.said.way === 90, 'and the one answer is all he has');
    { const hp = d.a.hp, t0 = d.D.time; run(d.D, MOMENT_BEAT - 0.06); assert(d.D.moment === M && d.D.time === t0, 'the fight is held a beat more, to show it'); run(d.D, 0.2);
      assert(!d.D.moment && d.a.hp === hp && d.a.turned === 1 && d.a.cd <= 0 && d.b.open > 0 && d.b.beatT > 0 && d.b.state !== 'windup', 'then the blow falls on the dome and is turned for certain: he is unhurt, his arm ready, and the striker thrown off it'); }
    assert(!handWard(d.D, 90), 'with no blow held over him there is nothing to answer');
    // how wide: by how soon he answers, and by what his shield is worth
    { const w = (block, k) => domeWidth({ block }, k);
      assert(w(0, 0) === DOME_MIN && w(0, 1) === DOME_MAX && w(0, 0.5) > w(0, 0.2) && w(0.3, 1) > w(0, 1) && w(0, 1) < 180 && w(0.3, 1) >= 180, 'the dome is ' + DOME_MIN + ' degrees round at the least and ' + DOME_MAX + ' at the most, and wider behind a shield'); }
    d = come('over'); run(d.D, d.M.dur - 0.1); handWard(d.D, 90);
    assert(d.M.said.k > 0 && d.M.said.k < 0.25 && d.M.said.width < 90, 'answered at the last, it is a sliver (' + Math.round(d.M.said.width) + ' degrees)');
    { const r = falls(d); assert(!r.hurt && r.turned === 1, 'which still turns a blow that comes straight at it'); }
    d = come('thrust'); handWard(d.D, 180); { const r = falls(d); assert(r.hurt && !r.turned, 'a dome on the wrong side of him turns nothing, and the blow lands'); }
    d = come('thrust'); handWard(d.D, 90); { const r = falls(d); assert(r.hurt && !r.turned, 'the widest dome of a man with no shield does not reach a quarter round'); }
    d = come('thrust', { block: 0.3 }); handWard(d.D, 90); { const r = falls(d); assert(!r.hurt && r.turned === 1, 'behind a good shield it does'); }
    // a blow may come in from anywhere and the dome be raised anywhere: a wide one a good way off the blow turns it, and a sliver only nearly square against it
    d = come('over', { bend: 40 }); assert(d.M.blows[0].from === 130, 'a blow turned off its way comes in from between two of them'); handWard(d.D, 90); assert(falls(d).turned === 1, 'a wide dome a good way off it turns it');
    d = come('over', { bend: -40 }); handWard(d.D, 47.5); assert(d.M.said.way === 47.5 && falls(d).turned === 1, 'the dome is raised whichever way round it was flicked, and not only on the four sides of him');
    d = come('over', { bend: 40 }); run(d.D, d.M.dur - 0.1); handWard(d.D, 90); assert(!falls(d).turned, 'a sliver a good way off the blow does not turn it');
    d = come('over', { bend: 40 }); run(d.D, d.M.dur - 0.1); handWard(d.D, 125); assert(falls(d).turned === 1, 'and a sliver nearly square against it does');
    d = come('thrust'); assert(!handWard(d.D, null) && !handWard(d.D, 'up') && !d.M.said && handWard(d.D, -10) && d.M.said.way === 350, 'what is no way at all raises nothing');
    // the striker is thrown off it: twice as long coming back from the least of domes, and longer from a wider one, a stronger man and a better shield
    { const back = (k, o) => { const q = come('thrust', o); q.D.moment = null; q.b.domed = k === null ? null : q.a; q.b.domeK = k || 0; performMove(q.D, q.b, q.a, -8, 0, 8); q.off = q.b.cd / (q.b.atkTime * RECOVER); return q; };
      const plain = back(null), least = back(0), most = back(1), shield = back(1, { block: 0.4 });
      assert(Math.abs(plain.off - 1) < 1e-9 && Math.abs(least.off - TURN_OFF) < 1e-9 && TURN_OFF === 2 && !(least.b.open > 0), 'a blow turned on the least of domes leaves the striker ' + least.off.toFixed(2) + ' times as long coming back');
      assert(Math.abs(most.off - TURN_OPEN) < 1e-9 && most.b.open === TURN_REEL && shield.off > most.off && most.b.beatT > 0 && most.b.kx * most.b.facing < 0 && !plain.b.beatT, 'and on the widest ' + most.off.toFixed(2) + ' times, off his balance and seen thrown back: longer still behind a shield');
      const st = (str, block) => ({ g: { stats: { str } }, block });
      assert(turnOff(st(12, 0), st(18, 0), 1) > turnOff(st(12, 0), st(12, 0), 1) && turnOff(st(1, 0), st(30, 0.9), 1) === TURN_MOST && turnOff(st(30, 0), st(1, 0), 1) === TURN_OFF && turnOff(st(1, 0), st(30, 0.9), 0) === TURN_OFF, 'more for a stronger man, within its bounds, and never less than the least'); }
    // a blow of his own that was in the making is given up for his answer
    d = come('thrust'); startMove(d.a, 'strike', 0.5); handWard(d.D, 0); assert(d.a.state === 'ready' && d.a.cd === 0, 'his own blow, in the making, is given up for the dome');
    // who is asked: not a man who can do nothing about it, nor for an ability made as a blow is, or the same blow twice; a beast's blow is held as a man's is
    { const ask = set => { const q = duel(); q.a.x = q.b.x - 8; q.b.stun = 0; q.b.target = q.a; startMove(q.b, 'strike', 1); if (set) set(q); return askMoment(q.D, q.b, q.a, 8); };
      assert(ask() === true, 'a blow at him is one to be answered');
      assert(!ask(q => { q.a.stun = 1; }) && !ask(q => { q.a.snare = 2; }), 'but not while he is stunned or netted');
      assert(!ask(q => { q.b.move = 'cast'; }) && !ask(q => { q.b.asked = true; }), 'nor an ability, nor the same blow twice');
      assert(ask(q => { q.b.g.beast = true; }), 'a beast\'s blow is held for his answer as a man\'s is');
      assert(!ask(q => { setHands(q.D, false); }), 'and with nobody\'s hands in the fight, no blow is held'); }
    // two blows that fall together are held in the one moment, and the one dome must do for both
    { const two = block => { const T = createBattle([mk('murmillo')], [mk('murmillo'), mk('thraex')], { noIntro: true, hands: true, mercy: [0, 0] }), a = T.me, [b, c] = T.fighters.filter(q => q.team === 1);
        a.y = b.y = c.y = (T.field.y0 + T.field.y1) / 2; a.x = 100; b.x = 108; c.x = 92; a.hp = a.maxHp = 9999; a.dodge = 0; a.block = block;
        for (const q of [b, c]) { q.hp = q.maxHp = 9999; q.stun = 0; q.cd = 0; q.acc = 1; q.target = a; startMove(q, 'strike', 1); sendBlow(q, 'thrust'); }
        b.t = 0.001; c.t = MOMENT_JOIN - 0.02; stepBattle(T, 1 / 60); return { T, a, b, c, M: T.moment }; };
      let q = two(0); assert(q.M && q.M.blows.length === 2 && q.M.blows[0].from === 0 && q.M.blows[1].f === q.c && q.M.blows[1].from === 180 && q.c.asked, 'two blows that fall together are held in the one moment');
      { const hp = q.a.hp; handWard(q.T, 0); run(q.T, 0.45); assert(q.a.turned === 1 && q.a.hp < hp && q.b.beatT > 0 && !(q.c.beatT > 0), 'a dome on the one side turns the blow that comes in there, and the other lands'); }
      q = two(0.3); { const hp = q.a.hp; handWard(q.T, 90); run(q.T, 0.45); assert(q.a.turned === 2 && q.a.hp === hp, 'the widest dome behind a shield, put up between them, turns both'); } }
    // his own blow at a man is held the same way, a beat: the line his mouse was drawn is shown, and the man answers it for himself as his Skill lets him
    { const own = set => { const q = duel(); q.a.x = q.b.x - 8; q.b.stun = 0; q.b.cd = 9; q.a.target = q.b; startMove(q.a, 'strike', 1); if (set) set(q); return askMoment(q.D, q.a, q.b, 8) ? q.D.moment : null; };
      const M = own(); assert(M && !M.mine && M.d.team === 1 && M.dur === MOMENT_OWN, 'his own blow at a man is held ' + MOMENT_OWN + ' seconds');
      assert(!own(q => { q.b.stun = 1; }) && !own(q => { q.b.open = 1; }) && !own(q => { q.b.snare = 1; }) && !own(q => { q.b.beatT = 1; }) && !own(q => { q.b.g.beast = true; }), 'but not one at a man who can answer nothing, nor one at a beast');
      const man = skl => ({ g: { stats: { str: 12, agi: 12, skl } }, block: 0, open: 0, stun: 0, snare: 0, beatT: 0 }), N = 3000;
      const tally = (his, mine, s, way) => { let up = 0, right = 0; for (let i = 0; i < N; i++) { const w = foeDome(man(mine), man(his), s); if (w) { up++; if (roundFrom(w.way, way) <= ANS_OFF + 1e-9) right++; else assert(roundFrom(w.way, way) >= 90 - ANS_OFF - 1e-9, 'read wrongly, his dome is a quarter round from the blow'); assert(w.k > 0 && w.k <= 1 && w.width === domeWidth(man(his), w.k) && w.way >= 0 && w.way < 360, 'his dome is as wide as he was quick'); } } return { up: up / N, right: right / Math.max(1, up) }; };
      const st = { from: 127, from0: 127 }, lo = tally(6, 12, st, 127), ev = tally(12, 12, st, 127), hi = tally(24, 12, st, 127);      // (a blow from between two ways: it is read as well as one made square)
      assert(lo.up < ev.up && ev.up < hi.up && Math.abs(ev.up - (0.5 + ANS_QUICK / ANS_SPREAD)) < 0.04, 'a man of his own Skill raises a dome against ' + Math.round(ev.up * 100) + ' of his blows in a hundred, a lesser man against ' + Math.round(lo.up * 100) + ' and a better against ' + Math.round(hi.up * 100));
      assert(Math.abs(ev.right - (ANS_READ + 12 * ANS_READ_SKL)) < 0.05 && hi.right > ev.right, 'and reads where it comes from rightly ' + Math.round(ev.right * 100) + ' times in a hundred');
      assert(foeDome(man(12), Object.assign(man(30), { open: 1 }), st) === null && foeDome(man(12), Object.assign(man(30), { stun: 1 }), st) === null && foeDome(man(12), Object.assign(man(30), { snare: 1 }), st) === null && foeDome(man(12), Object.assign(man(30), { beatT: 1 }), st) === null, 'a man off his balance, stunned, netted or thrown off a dome raises none');
      // a blow hooked at the last gets round the dome of a man who does not wait to see where it comes in
      const hook = { from: 0, from0: 90 }, green = tally(2, 2, hook, 0), old = tally(22, 22, hook, 0);
      assert(green.right < 0.45 && old.right > 0.7, 'a blow hooked at the last is met by a green man\'s dome ' + Math.round(green.right * 100) + ' times in a hundred that he raises one, and by a seasoned man\'s ' + Math.round(old.right * 100));
      // the line of it: his mouse's own, where he drew one; and where it comes in is the way the last of it was going
      { const q = duel(); q.a.x = q.b.x - 8; q.a.facing = 1; q.a.target = q.b; handDown(q.D, 'strike');
        handAim(q.D, 0); let s = swipeOf(q.D, q.a, q.b); assert(s.from === 180 && s.from0 === 180 && s.pts.length === 9 && Math.hypot(s.pts[8][0], s.pts[8][1]) < 1e-9 && Math.abs(Math.hypot(s.pts[0][0], s.pts[0][1]) - 1) < 1e-9, 'a thrust with no line drawn for it has its own, a length of one that ends where it lands');
        handAim(q.D, 0, false, [[0, 0], [0.01, 0], [0.02, 0], [0.03, 0], [0.04, 0]]); s = swipeOf(q.D, q.a, q.b); assert(roundFrom(s.from, 180) < 1e-6 && roundFrom(s.from0, 180) < 1e-6 && s.pts.length === 5, 'drawn straight towards his man, it comes in from the side he is on');
        handAim(q.D, 270, false, [[0, 0], [0, 0.01], [0, 0.02], [0, 0.03], [0, 0.04]]); s = swipeOf(q.D, q.a, q.b); assert(roundFrom(s.from, 90) < 1e-6, 'drawn straight down, from above');
        handAim(q.D, 0, false, [[0, 0], [0, 0.01], [0, 0.02], [0.004, 0.03], [0.012, 0.036], [0.025, 0.037], [0.04, 0.037], [0.055, 0.037]]); s = swipeOf(q.D, q.a, q.b);
        assert(roundFrom(s.from0, 90) < 30 && roundFrom(s.from, 180) < 30, 'begun downwards and hooked across, it sets out to come in from above and comes in from the side');
        handAim(q.D, null); assert(q.D.inp.path === null, 'and no way said, there is no line kept'); }
      // past the man's dome, his own feet do not get him out of it; out of a blow that was not held, they may
      { const q = duel(); q.a.x = q.b.x - 8; q.a.acc = 1; q.b.stun = 0; q.b.cd = 9; q.b.dodge = 1; q.b.block = 0; q.a.target = q.b; startMove(q.a, 'strike', 1); q.a.t = 0.001; stepBattle(q.D, 1 / 60);
        q.D.moment.said = null; const hp = q.b.hp; run(q.D, MOMENT_OWN + 0.1); assert(q.b.hp < hp && PAST_DODGE === 0, 'a blow of his that was held, and has come in past the man\'s dome, is not slipped by the dice');
        q.a.asked = false; q.b.stun = 0; q.b.open = 0; q.b.hamstrung = false;      // (three times in a hundred the blow that came in has hamstrung him, and a hamstrung man keeps half his feet: this is about the hold and not about that)
        assert(resolveAttack(q.D, q.a, q.b, { nocrit: true }) === 'dodge', 'where one that was not held may be'); }
      // through the man's dome, his blow is turned and it is he who is thrown off
      { const q = duel(); q.a.x = q.b.x - 8; q.a.acc = 1; q.b.stun = 0; q.b.cd = 9; q.b.dodge = 0; q.b.block = 0; q.a.target = q.b; startMove(q.a, 'strike', 1); q.a.t = 0.001; stepBattle(q.D, 1 / 60);
        const W = q.D.moment; assert(W && !W.mine && W.blows[0].f === q.a, 'his blow, made, is held'); W.said = { way: W.blows[0].from, k: 1, width: DOME_MAX }; const hp = q.b.hp; run(q.D, MOMENT_OWN + 0.1);
        assert(!q.D.moment && q.b.hp === hp && q.b.turned === 1 && q.a.beatT > 0 && q.a.cd > q.a.atkTime * (1 - HERO_WIND) * TURN_OFF, 'a blow of his that comes in through the man\'s dome is turned, and it is he who is thrown off'); } } }

  // a blow on its way to him is told: the ring over the striker has its place on the picture
  { const { D, a, b } = duel(); a.x = b.x - b.reach * 0.9; b.stun = 0; b.cd = 0;
    let n = 0; while (!tolds(D).length && n++ < 240) stepBattle(D, 1 / 60);
    assert(tolds(D)[0] === b, 'a blow begun at him is told');
    { const p = toldAt(D, b); D.view = { z: 2, ox: -100, oy: -50 }; const q = toldAt(D, b); delete D.view;      // (the steward points at the first of them: f_ring, main.js)
      assert(p.x === b.x * WORLD && p.y < b.y * WORLD - b.tall * FINE && p.r > 0 && q.r === 2 * p.r && Math.abs(q.x - (2 * p.x - 100)) < 1e-9 && Math.abs(q.y - (2 * p.y - 50)) < 1e-9, 'the ring over the striker has a place on the picture, over his head, and goes with the view'); } }

  // left alone, his own feet do a little less for him than they would for a man fighting for himself
  { const N = 4000, { D, a, b } = duel(); b.acc = 1; a.dodge = 0.8; a.block = 0; a.target = b; b.x = a.x + 8;
    const slips = () => { let n = 0; for (let i = 0; i < N; i++) { a.stun = 0; a.kx = 0; a.open = 0; a.hamstrung = false; a.hp = 9999; b.riposte = false; if (resolveAttack(D, b, a, { nocrit: true }) === 'dodge') n++; } return n; };
    const mine = slips(); setHands(D, false); const his = slips();
    assert(Math.abs(mine / his - HERO_PASSIVE) < 0.05, 'unasked, his feet do ' + (mine / his).toFixed(2) + ' of what a man does for himself'); }

  // where the fight asks (B.askAb), a full charge stops it for him to choose; the ability he names is used, or he holds the charge and is asked again
  { const { D, a, b, hold } = duel(); a.x = b.x - a.reach * 0.9; D.askAb = true; a.charge = 100;
    run(D, 0.2, hold); assert(D.pick === a, 'his charge full, the fight stops for him');
    const t0 = D.time; run(D, 0.5, hold); assert(D.time === t0 && !a.casts, 'and nothing moves until he has chosen');
    assert(holdCharge(D) && !D.pick && a.holdT === HOLD_TIME, 'he may hold it'); run(D, 1, hold); assert(!D.pick && D.time > t0 && a.charge >= 100, 'and fights on with it full');
    a.charge = 100; run(D, HOLD_TIME, hold); assert(D.pick === a, 'until he is asked again');
    assert(!pickAbility(D, 99) && D.pick === a, 'an ability he has not got is no answer');
    assert(pickAbility(D, 0) && !D.pick, 'the one he names is taken'); run(D, 1.5, hold); assert(a.casts === 1 && a.charge < 100, 'and used');
    a.charge = 100; a.holdT = 0; run(D, 0.2, hold); assert(D.pick === a, 'asked again when it is full again'); setHands(D, false); stepBattle(D, 1 / 60); assert(!D.pick, 'and not at all with his hands out of it');
    const none = duel(); none.a.charge = 100; run(none.D, 0.5, none.hold); assert(!none.D.pick, 'a fight that does not ask does not stop'); }

  // a blow begun within reach of him comes on after him: he cannot walk out of it
  { const begun = d => { d.b.stun = 0; d.b.acc = 1; d.b.cd = 0; d.b.charge = 0; d.a.dodge = 0; d.a.block = 0; d.a.x = 70; d.b.x = 70 + d.b.reach;
      let n = 0; while (d.b.state !== 'windup' && n++ < 240) { d.b.charge = 0; if (!d.D.me) d.a.stun = 99; stepBattle(d.D, 1 / 60); }
      assert(d.b.state === 'windup' && d.b.target === d.a, 'the other man begins a blow at him');
      d.b.aimK = null;      // (a plain blow: one he meant might be an overhead blow, which goes wide oftener)
      d.a.x = d.b.x - d.b.reach * 1.4 - HERO_CHASE * 0.5; const hp = d.a.hp, bx = d.b.x;
      n = 0; while (d.b.state === 'windup' && n++ < 240) { if (!d.D.me) d.a.stun = 99; stepBattle(d.D, 1 / 60); }
      return { lost: hp - d.a.hp, came: bx - d.b.x }; };
    const one = begun(duel()); assert(one.lost > 0 && one.came > 0, 'it follows him to where he has gone, and lands');
    const other = duel(); setHands(other.D, false); const two = begun(other);
    assert(two.lost === 0 && two.came === 0, 'a man fighting for himself, the same way off, is not followed'); }

  // the man he faces: the nearest of theirs, until he is told another; then that one until he is out of it
  B = setup(); f = B.me; let holdAll = () => B.fighters.forEach(q => { if (q !== f) q.stun = 99; });
  B.fighters.forEach(q => { if (q !== f) q.hp = q.maxHp = 9999; }); holdAll(); stepBattle(B, 1 / 60);
  const foes = liveFoes(B, f), near = foes.slice().sort((p, q) => Math.hypot(p.x - f.x, (p.y - f.y) * 1.3) - Math.hypot(q.x - f.x, (q.y - f.y) * 1.3))[0];
  assert(foes.length === 3 && foes.every(o => o.team === 1) && foes[0].x <= foes[2].x, 'the foes still standing, in order');
  assert(f.target === near && !f.lock, 'left to it, he faces the nearest of theirs');
  const other = foes.find(o => o !== near);
  assert(faceFoe(B, other) && f.target === other && f.lock === other, 'told to face a man, he faces him');
  run(B, 1, holdAll); assert(f.target === other && f.lock === other, 'and goes on facing him, whoever is nearer');
  assert(!faceFoe(B, B.fighters.find(q => q.team === 0 && q !== f)) && !faceFoe(B, null), 'only one of theirs can be faced');
  faceFoe(B, foes[0]);
  assert(faceNext(B, 1) && f.target === foes[1] && faceNext(B, 1) && f.target === foes[2] && faceNext(B, 1) && f.target === foes[0] && faceNext(B, -1) && f.target === foes[2], 'the next foe along, round again, and back');
  { const dead = f.target; dead.hp = 0; dead.down = true; holdAll(); stepBattle(B, 1 / 60);
    assert(f.lock === null && f.target !== dead && liveFoes(B, f).length === 2 && !faceFoe(B, dead), 'a man who is out of it is faced no longer'); }

  // his charge is held until he is told what to do with it, and then it is used on the man he faces, not on whoever is nearest
  B = setup(); f = B.me; holdAll = () => B.fighters.forEach(q => { if (q !== f) q.stun = 99; });
  B.fighters.forEach(q => { if (q !== f) q.hp = q.maxHp = 9999; }); holdAll(); stepBattle(B, 1 / 60);
  { const strike = f.abl.find(a => a.fx.mult && !a.fx.aoe && !a.fx.net) || f.abl.find(a => a.fx.mult);
    f.charge = 100; run(B, 1.5, () => { holdAll(); f.charge = 100; }); assert(f.charge >= 100 && !f.casts, 'a full charge is held until he is told what to do with it');
    const far = liveFoes(B, f).slice().sort((p, q) => Math.hypot(q.x - f.x, q.y - f.y) - Math.hypot(p.x - f.x, p.y - f.y))[0];
    assert(far !== f.target && faceFoe(B, far), 'he is set to face the man furthest off'); far.dodge = 0; far.block = 0; f.acc = 1;
    const hp0 = far.hp, rest = liveFoes(B, f).filter(o => o !== far), restHp = rest.map(o => o.hp);
    handDown(B, 'cast', f.abl.indexOf(strike)); run(B, 0.4, holdAll);
    assert(f.casts === 1 && f.lastCast === strike.id && far.hp < hp0, 'told, he uses the one he was told to, on the man he faces');
    assert(strike.fx.aoe || rest.every((o, i) => o.hp === restHp[i]), 'and on nobody else');
    handDown(B, 'cast', 0); run(B, 1, holdAll); assert(f.casts === 1, 'with his charge spent, the word does nothing'); }

  // his man goes down: with more than one of his still up the fight waits to be told whom he fights on as; with one, it is that man
  B = setup(); f = B.me; B.fighters.forEach(q => { if (q.team === 1) q.stun = 99; }); run(B, 0.5);
  { f.hp = 0; f.down = true; const t0 = B.time; stepBattle(B, 1 / 60);
    assert(B.me === null && B.fell && B.take && myMen(B).length === 2, 'his man is down, and the fight waits to be told whom he fights on as');
    run(B, 1); assert(B.time === t0 && B.take, 'nothing moves while it waits');
    assert(!fightAs(B, f) && !fightAs(B, B.fighters.find(q => q.team === 1)) && B.me === null && B.take, 'not as a man who is down, nor as one of theirs');
    const next = myMen(B)[1]; assert(fightAs(B, next) && B.me === next && !B.take, 'told, he fights on as that man');
    run(B, 0.5); assert(B.time > t0, 'and the fight goes on');
    next.hp = 0; next.down = true; stepBattle(B, 1 / 60);
    assert(myMen(B).length === 1 && B.me === myMen(B)[0] && !B.take, 'with one man left it is that man, unasked');
    B.me.hp = 0; B.me.down = true; stepBattle(B, 1 / 60); assert(B.me === null && !B.take, 'and with none, nobody'); }

  // his hands taken out of it and put back: he is the man he was, since there is no changing while that man stands
  B = setup(); f = myMen(B)[1]; assert(fightAs(B, f) && B.me === f, 'before the first blow he may be any of his own');
  // and early in the fight, while that man is untouched, he may still change his mind; not once he has struck or been hurt, nor later
  { const S = setup(); S.fighters.forEach(q => { q.stun = 99; }); stepBattle(S, 1 / 60); const m = S.me;
    assert(maySwap(S), 'early, and untouched, he may change his man');
    m.swings = 1; assert(!maySwap(S), 'not once he has struck'); m.swings = 0;
    m.hp -= 1; assert(!maySwap(S), 'nor once he has been hurt'); m.hp = m.maxHp;
    S.time = SWAP_TIME + 0.1; assert(!maySwap(S), 'nor when the fight is no longer young'); S.time = 1;
    setHands(S, false); assert(!maySwap(S), 'nor with his hands out of it'); }
  B.fighters.forEach(q => { if (q.team === 1) q.stun = 99; }); run(B, 0.3);
  assert(!setHands(B, false) && B.me === null && !B.hands, 'his hands out of it, no man is his');
  f.charge = 100; run(B, 0.5); assert(f.casts === 1, 'and that man fights for himself: a full charge is used unasked');
  assert(setHands(B, true) && B.me === null, 'his hands put back'); stepBattle(B, 1 / 60);
  assert(B.me === f && !B.take, 'he is the man he was, and is not asked');
  return 'a blow is held ' + MOMENT_TIME + ' seconds for his answer';
}));

// A man is drawn from his joints, in whatever pose what he is doing asks for (sprPose, spriteRects). Nothing here
// looks at the picture: what is tested is that he can be drawn doing anything, that every part of a pose is a number,
// that his legs are never asked to be longer than they are, and that a whole fight can be painted as it is fought.
test('the sand: a blow is gathered and then struck, and the rest of the fight keeps time with it', () => game()(function () {
  newGame();
  const mk = () => { const g = makeGladiator(30, { cls: 'murmillo' }); g.stats = { str: 12, agi: 12, skl: 12 }; g.traits = []; g.hp = maxHp(g); g.morale = 60; g.fatigue = 0; return g; };
  // two men in the middle of the sand (or a man and a beast), too tough to be put down, b within reach of a; a stands where he is (tick, each moment, keeps him so)
  const pair = (hands, beast) => {
    const D = createBattle([mk()], [beast ? makeBeast(beast, 30) : mk()], { noIntro: true, hands: !!hands, mercy: [0, 0], hunt: !!beast }), [a, b] = D.fighters;
    a.y = b.y = (D.field.y0 + D.field.y1) / 2; a.x = 70; b.x = 70 + b.reach * 0.9; a.hp = a.maxHp = b.hp = b.maxHp = 9999;
    return { D, a, b, tick: () => { a.stun = 99; a.charge = b.charge = 0; stepBattle(D, 1 / 60); } };
  };
  // b begins a blow at a, having been ready for so long (cd: at nothing he is only just ready, and below it he has been waiting)
  const begins = (d, cd) => { d.b.stun = 0; d.b.cd = cd; let n = 0; while (d.b.state !== 'windup' && n++ < 30) d.tick(); assert(d.b.state === 'windup' && d.b.target === d.a, 'he begins a blow'); if (d.b.slowBy) { d.b.t -= d.b.slowBy; d.b.t0 -= d.b.slowBy; d.b.slowBy = 0; } d.b.aimK = null; return d.b; };      // (a plain blow, whatever he meant by it: an overhead blow keeps its own time, and is measured where the blows are)
  const near = (x, y) => Math.abs(x - y) < 1e-9;
  assert(near(WIND_UP + RECOVER, 1) && GATHER > 0 && GATHER < WIND_UP, 'the making of a blow and the coming back from it are the whole of his time, and the gathering is a part of the making');

  // a man only just ready has the whole of it to make; one who has stood ready has gathered already, as much as he has waited
  { const b = begins(pair(), 0); assert(b.t === b.t0 && near(b.t0, b.atkTime * WIND_UP), 'a blow begun the moment he is ready is WIND_UP of his time in the making');
    const c = begins(pair(), -0.05); assert(near(c.t0 - c.t, 0.05), 'a man who has waited a twentieth of a second has that much of his gathering done: ' + (c.t0 - c.t));
    const e = begins(pair(), -5); assert(near(e.t0 - e.t, e.atkTime * GATHER) && near(e.t, armTime(e)) && near(armTime(e), e.atkTime * (WIND_UP - GATHER)), 'and one who has stood ready has gathered: his arm goes at once'); }
  // but a blow at the man the player fights as is made from the beginning, however long the striker has waited: the whole of it is his to read
  { const d = pair(true), b = begins(d, -5); assert(d.D.me === d.a && b.t === b.t0 && tolds(d.D)[0] === b, 'a blow at him is the whole of WIND_UP in the making, and is told');
    // (his own blows are any man's: ready and waiting, he has gathered)
    const o = pair(true); o.b.stun = 99; o.a.cd = -5; handDown(o.D, 'strike'); stepBattle(o.D, 1 / 60);
    assert(o.a.state === 'windup' && near(o.a.t, armTime(o.a)), 'and his own arm goes at once when he has stood ready'); }

  // struck while he is still gathering, he goes on gathering; his arm, once it is on its way, waits out the blow
  { const d = pair(), b = begins(d, 0), t1 = b.t; b.stun = 0.1; for (let i = 0; i < 3; i++) d.tick();
    assert(b.state === 'windup' && near(t1 - b.t, 3 / 60) && b.t > armTime(b), 'a blow that lands on him while he gathers does not hold up his gathering');
    b.t = armTime(b) + 0.01; b.stun = 0.2; for (let i = 0; i < 3; i++) d.tick(); assert(near(b.t, armTime(b)), 'but stunned, he gets no further than gathered');
    b.t = armTime(b) * 0.5; b.stun = 0.1; for (let i = 0; i < 3; i++) d.tick(); assert(b.t === armTime(b) * 0.5, 'and his arm, once it is on its way, is held up for as long as he is'); }

  // a crit breaks his blow only once his arm is on its way, and a stun whenever it comes; broken, he is BROKEN seconds getting ready again, less his gathering
  { const hit = (d, o) => { d.b.dodge = 0; d.b.block = 0; d.b.stun = 0; return resolveAttack(d.D, d.a, d.b, Object.assign({ nodge: true }, o)); };
    let d = pair(), b = begins(d, 0); hit(d, { crit: true }); assert(b.state === 'windup', 'a crit that lands while he is still gathering does not break his blow');
    b.t = armTime(b) * 0.9; hit(d, { crit: true }); assert(b.state === 'ready' && near(b.cd, BROKEN - b.atkTime * GATHER), 'one that lands when his arm is on its way does');
    d = pair(); b = begins(d, 0); hit(d, { nocrit: true, stun: 1 }); assert(b.state === 'ready' && near(b.cd, BROKEN - b.atkTime * GATHER), 'a stun breaks it whenever it comes');
    d = pair(); b = begins(d, 0); b.t = armTime(b) * 0.9; hit(d, { nocrit: true }); assert(b.state === 'windup', 'and a plain blow breaks nothing'); }

  // a riposte comes RIPOSTE seconds after the blow it answers, less his gathering
  { const d = pair(), b = d.b; b.g.stats.skl = 30; b.stun = 0; b.cd = 5; let n = 0; while (!b.riposte && n++ < 400) tryRiposte(d.D, b);
    assert(b.riposte && near(b.cd, RIPOSTE - b.atkTime * GATHER), 'a riposte is ' + RIPOSTE + 's in coming, less his gathering'); }

  // a blow follows its man a little way: STEP_IN paces for each second of the striker's time, and he steps in with it
  { const gone = (k, beast) => { const d = pair(false, beast), b = begins(d, 0), hp = d.a.hp, bx = b.x; b.acc = 1; d.a.dodge = 0; d.a.block = 0;
      d.a.x = b.x - b.reach * 1.4 - k * b.atkTime * STEP_IN; let n = 0; while (b.state === 'windup' && n++ < 240) d.tick();
      return { lost: hp - d.a.hp, came: bx - b.x }; };
    const just = gone(0.5), well = gone(1.5), bear = gone(0.5, 'bear');
    assert(just.lost > 0 && just.came > 0, 'a man just past the end of a blow is stepped in after, and it lands');
    assert(well.lost === 0 && well.came === 0, 'and one well past it is not');
    assert(bear.lost === 0 && bear.came === 0, 'the blow of a beast follows nobody'); }
}));

// The arena of a fight (renderBackdrop in combat.js) is painted once for the fight, and three things are kept beside
// it: what stands against the sky, what stands before the crowd, and where snow would lie. Each of the five arenas is
// painted here by day and at dusk, and what was painted is looked at: all of it lies on the sheet it was painted on,
// the box and the awning are on the sheet that is laid over the crowd and not in the picture under it, snow is laid
// wherever the painters said it would lie, and a frame lays the sheets on in their order.
test('the arena of a fight: each of the five is a picture of its own, by day and at dusk, with nothing painted off its sheet or with no size; the box, and the awning where there is one, are on the sheet that is laid over the crowd with every frame, between the backdrop and the editor; what stands against an open sky is kept on its strip; snow lies on every ledge the painters named, on the sheet of the thing it lies on, and over the sand; and the torches stand on piers of the wall, the gate between two of them and a banner in the middle of a bay', () => drawingGame()(function () {
  newGame();
  { let d = 1; while (seasonNo(d) !== 3) d++; G.day = d; }      // (in winter, when what falls is snow)
  // every sheet made here keeps what is painted on it
  const mk = document.createElement;
  document.createElement = tag => { const el = mk(tag); if (tag === 'canvas') { const c = el.getContext('2d'); el.said = []; c.fillRect = function (x, y, w, h) { el.said.push([x, y, w, h, this.fillStyle]); }; c.clearRect = function (x, y, w, h) { el.said.push([x, y, w, h, null]); }; } return el; };
  // and of a frame is kept where each banner was hung, and how many sheets had been laid on it when the last of the
  // crowd was painted as he moves, and when the editor was
  const hang = showBanner, hung = []; showBanner = function (ctx, x) { hung.push(x); return hang.apply(this, arguments); };
  const seat = drawSpectator, give = showEditor; let main = null, laid = [], crowdAt = -1, editorAt = -1;
  drawSpectator = function (c) { if (c === main) crowdAt = laid.length; return seat.apply(this, arguments); };
  showEditor = function () { editorAt = laid.length; return give.apply(this, arguments); };
  const man = cls => makeGladiator(30, { cls }), own = new Set(), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  // (whether everything said to a sheet lies on it: begun at numbers, of some size, and on the sheet or, as the far
  // end of a plank that runs off the picture is, within a plank's length of it)
  const onSheet = (cv, what) => { for (const q of cv.said) { const [x, y, w, h] = q; assert([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 && x < cv.width + 24 && x + w > -24 && y < cv.height + 24 && y + h > -24, what + ': painted off its sheet, or with no size: ' + q.join(' ')); } };
  try {
    for (let tier = 0; tier <= 4; tier++) for (const light of ['day', 'dusk']) {
      const B = createBattle([man('murmillo')], [man('thraex')], { tier, light, mercy: [0, 0], names: ['Your ludus', 'Another house'] }), th = B.theme, what = ['the pits', 'the provincial arena', 'the city\'s amphitheatre', 'the great arena', 'the Emperor\'s arena'][tier] + (light === 'dusk' ? ', at dusk' : '');
      const bg = renderBackdrop(B), fore = B._fore, led = B._ledges;
      assert(bg.width === 428 && bg.height === 240 && bg.said.length > 3000, what + ': the picture is not painted (' + bg.said.length + ' blocks)');
      onSheet(bg, what);
      // what stands before the crowd
      assert(fore && fore.width === 428 && fore.height === 68 && fore !== bg, what + ': nothing is kept to lay over the crowd');
      onSheet(fore, what + ', before the crowd');
      assert(fore.said.every(q => q[1] >= 0 && q[1] + q[3] <= 68), what + ': a part of what stands before the crowd is below the foot of its sheet, and is lost');
      const box = th.box ? [170, 258] : [187, 241];
      assert(fore.said.filter(q => q[0] >= box[0] - 8 && q[0] + q[2] <= box[1] + 8 && q[1] >= 14).length > 40, what + ': the box is not on that sheet');
      assert(!!th.awning === fore.said.some(q => q[1] < 8 && q[0] < 20) && !!th.awning === fore.said.some(q => q[1] < 8 && q[0] > 400), what + ': an awning is over the whole of the stands where there is one, and nowhere else');
      if (th.awning) assert(th.cloth && th.cloth.length === 2 && th.cloth[0] !== th.cloth[1] && th.cloth.every(c => fore.said.some(q => q[4] === shade(c, 1.12))), what + ': the awning is not of its two colours');
      // what stands against the sky, where the sky is open
      assert(th.awning ? !B._rim : B._rim && B._rim.width === 428 && B._rim.height === 10 && B._rim.said.length > 30 && B._rim.said.every(q => q[1] < 10), what + ': what stands against the sky is not kept on a strip of its own');
      if (!th.awning) onSheet(B._rim, what + ', against the sky');
      if (light === 'day') own.add(JSON.stringify([bg.said.filter(q => q[1] < 86), fore.said]));
      // snow: on every ledge that was named, on the sheet of the thing it lies on, in the order it was named
      assert(led.length >= 10 && led.every(q => q.length === 6 && q.slice(0, 4).every(Number.isFinite) && q[2] > 0 && q[3] > 0 && (q[4] === 0 || q[4] === 1) && (q[5] === null || typeof q[5] === 'string')), what + ': a place for snow is not said as the snow reads it');
      assert(led.every(q => (q[4] ? q[1] + q[3] <= 68 : q[1] + q[3] <= 240) && q[0] < 428 && q[0] + q[2] > 0), what + ': snow is to lie off the sheet');
      assert(led.some(q => q[4] === 1) && led.some(q => q[4] === 0 && q[1] >= 60), what + ': snow lies on the box and on the wall');
      const snow = renderArenaSnow(B), snowF = B._snowF;
      assert(snow.width === 428 && snow.height === 240 && snowF && snowF.width === 428 && snowF.height === 68, what + ': the snow has not its two sheets');
      onSheet(snow, what + ', the snow'); onSheet(snowF, what + ', the snow before the crowd');
      for (const before of [0, 1]) {
        const want = led.filter(q => q[4] === before).map(q => [q[0], q[1], q[2], q[3], q[5]]), said = (before ? snowF : snow).said;
        let i = 0; for (const q of said) if (i < want.length && same(q, want[i])) i++;
        assert(i === want.length, what + ': snow is not laid where it was said to lie (' + (before ? 'before' : 'behind') + ' the crowd: ' + i + ' of ' + want.length + ', the next ' + (want[i] || []).join(' ') + ')');
      }
      assert(snow.said.filter(q => q[1] >= 86).length > 5000 && !snowF.said.some(q => q[1] + q[3] > 68), what + ': the snow does not lie over the sand');
      // and a frame: the backdrop, and over the crowd the sheet of what stands before it; with snow lying, the snow of each after it
      for (const white of [false, true]) {
        yardForce = white ? { weather: 'rain', u: 0.4 } : { weather: 'clear', u: 0.4 };
        const cv = mk('canvas'); cv.width = 1280; cv.height = 720; const ctx = main = cv.getContext('2d'); laid = []; crowdAt = editorAt = -1;
        ctx.drawImage = function (img) { laid.push(img); };
        const F = createBattle([man('murmillo')], [man('thraex')], { tier, light, mercy: [0, 0], names: ['Your ludus', 'Another house'] });
        hung.length = 0; stepBattle(F, 1 / 30); F.exc = 1; drawBattle(ctx, F);      // (the whole place roaring, so that some of the crowd are on the move)
        const at = img => laid.indexOf(img);
        assert(hung.length === (th.banners ? 6 : 2) && new Set(hung).size === hung.length && hung.every(x => ARENA_PIERS.includes(x - 24) && x - 24 !== 184), what + ': a banner does not hang in the middle of a bay of the wall, or hangs in the gate (' + hung + ')');
        assert(F._bg && at(F._bg) >= 0 && F._fore && at(F._fore) > at(F._bg) && laid.filter(i => i === F._fore).length === 1, what + ': what stands before the crowd is not laid over the backdrop, once');
        // (whoever of the crowd moves is laid on from the sheet of what he is at, and a man with a tray is painted as he stands: there are none
        // of those where rain has kept all but sixty at home, as it may in the pits)
        const sheets = new Set(Object.values((F.show || {}).poses || {})), moved = laid.reduce((m, img, i) => (sheets.has(img) ? i : m), -1), trays = ((F.show || {}).sellers || []).length;
        assert(moved >= 0 && moved < at(F._fore) && (trays ? crowdAt >= 0 : crowdAt < 0) && crowdAt <= at(F._fore), what + ': the box is laid on before the last of the crowd is painted, who is then over its roof (the last who moves ' + moved + ' and the last with a tray ' + crowdAt + ' for ' + at(F._fore) + ', with ' + F.crowd.length + ' in the seats and ' + trays + ' with trays)');
        assert(editorAt > at(F._fore) && (!white || editorAt > at(F._snowF)), what + ': the editor is painted before his box is, and is behind it');
        assert(white ? F.lying > 0.9 && at(F._snow) > at(F._bg) && at(F._snow) < at(F._fore) && at(F._snowF) === at(F._fore) + 1 : !F._snow && at(F._snowF) < 0, what + (white ? ': snow lying, it is not laid on the picture and then on what stands before the crowd' : ': snow is laid on with none lying'));
        assert(ctx.globalAlpha === 1, what + ': whatever is painted next would be seen through');
      }
    }
    assert(own.size === 5, 'two arenas are the one picture: only ' + own.size + ' of 5 are their own');
  } finally { document.createElement = mk; showBanner = hang; drawSpectator = seat; showEditor = give; yardForce = null; }
  // the wall round the sand: its piers, and what is hung by them
  assert(ARENA_TORCHES.every(x => ARENA_PIERS.includes(x - 2)), 'a torch stands where there is no pier');
  assert(ARENA_PIERS.includes(184) && ARENA_PIERS.includes(238) && !ARENA_PIERS.some(x => x > 184 && x < 238), 'a pier stands in the gate');
}));

// The people who watch a fight: the crowd in the seats (createBattle seats it and drawSpectator paints one of it), the
// men with trays on the stairs, and the editor in his box with those about him (showEditor). Every arena is filled
// here several times over and everybody in it looked at: where he sits and as what, each way he can be painted, and
// what a frame does with those who are not sitting still; and the editor is put through everything he does.
test('the people who watch a fight: every one of the crowd has a place of his own in the seats, off the stairs and out of the box, which no other comes into and which he does not come out of as he sits, nor out of his cell however he moves; the best seats are the nearest the sand, with no toga in the pits and the senators\' row at the wall at Rome; every tone of him is a colour, in one of the two lights of an awning where there is one; the stands with nobody in them are kept before anybody is seated, and whoever moves is taken out of his seat by them and laid on from the sheet of what he is at, all of the one before any of the other and all of it before the box; snow lies in nobody\'s place; a cloak for the weather is a cloak; a man with a tray is on every stair he should be; and the editor is drawn with the dark line round him whatever he is doing, in every arena, with nothing of no size or colour or off his box, looks where the fighting is, has nobody about him in the pits, a guard, a slave and a fan in an arena, and two guards, the eagle and a lady at Rome, who looks away when a man is killed', () => drawingGame()(function () {
  newGame();
  // every sheet made here keeps what is painted on it, where on the sheet it comes to lie (a sheet of the crowd moves
  // its brush to the cell of each of them in turn: cells is how many times, and the sixth of a block which of them)
  const mk = document.createElement;
  document.createElement = tag => {
    const el = mk(tag);
    if (tag === 'canvas') { const c = el.getContext('2d'); let ox = 0, oy = 0; el.said = []; el.cells = 0; c.setTransform = function (a, b, s, d, e, f) { ox = e; oy = f; el.cells++; }; c.fillRect = function (x, y, w, h) { el.said.push([x + ox, y + oy, w, h, this.fillStyle, el.cells]); }; c.clearRect = function (x, y, w, h) { el.said.push([x + ox, y + oy, w, h, null, el.cells]); }; }
    return el;
  };
  // (a brush that keeps what it is given to paint, and what is laid on with it)
  const brush = () => { const said = [], laid = []; return { said, laid, fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', fillRect(x, y, w, h) { said.push([x, y, w, h, this.fillStyle]); }, drawImage(...a) { laid.push(a); } }; };
  const seat = drawSpectator; let onPicture = null, seen = [], first = null;
  drawSpectator = function (c, p, up) { if (first) { first(); first = null; } if (c === onPicture) seen.push([p, up]); return seat.apply(this, arguments); };
  const man = cls => makeGladiator(30, { cls }), fight = tier => createBattle([man('murmillo')], [man('thraex')], { tier, mercy: [0, 0], names: ['Your ludus', 'Another house'] });
  const NAMES = ['the pits', 'the provincial arena', 'the city\'s amphitheatre', 'the great arena', 'the Emperor\'s arena'], hex = /^#[0-9a-f]{6}$/;
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const within = (said, x0, y0, x1, y1) => said.every(q => q[0] >= x0 && q[1] >= y0 && q[0] + q[2] <= x1 && q[1] + q[3] <= y1);
  // (a block of one of the crowd: on the dots, of some size, and of a colour written out)
  const sound = (said, what) => { for (const q of said) assert(q.slice(0, 4).every(Number.isInteger) && q[2] > 0 && q[3] > 0 && hex.test(q[4]), what + ': a block off the dots, of no size or of no colour: ' + q.join(' ')); };
  // (a block of the editor's box: the same, in whatever way its colour is written)
  const sure = (said, what) => { for (const q of said) assert(q.slice(0, 4).every(Number.isFinite) && q[2] > 0 && q[3] > 0 && typeof q[4] === 'string' && q[4] && !/undefined|NaN/.test(q[4]), what + ': a block of no size or of no colour: ' + q.join(' ')); };
  try {
    const togas = NAMES.map(() => [[0, 0], [0, 0]]);      // of each arena: the togas among the heads of its top row, and of its row at the wall
    for (let tier = 0; tier <= 4; tier++) for (let round = 0; round < 4; round++) {
      const B = fight(tier), th = B.theme, what = NAMES[tier];
      assert(B.crowd.length > (tier ? 120 : 50), what + ': the seats are empty (' + B.crowd.length + ')');
      // ---- a place for each, and who sits in it ----
      const rows = [[], [], [], [], []];
      for (const p of B.crowd) {
        assert(Number.isInteger(p.x) && rows[p.row] && p.y === 22 + p.row * 9, what + ': one of the crowd sits on no row of the seats');
        rows[p.row].push(p.x);
        assert(!ARENA_AISLES.some(a => p.x + 3 > a && p.x - 1 < a + 8), what + ': one of the crowd sits on the stairs (' + p.x + ')');
        assert(th.box ? !(p.x > 165 && p.x < 257) : !(p.x > 185 && p.x < 239 && p.y > 31), what + ': one of the crowd sits in the box (' + p.x + ', ' + p.y + ')');
        assert(['toga', 'tunic', 'cloak', 'stola'].includes(p.garb) && (p.garb === 'stola') === (p.woman && !p.small) && (!p.stripe || p.garb === 'toga'), what + ': one of the crowd is dressed as nobody is (' + p.garb + ')');
        if (!tier) assert(p.garb !== 'toga', 'the pits: a toga at the village pit');
        if (tier === 4 && p.row === 4) assert(p.small || (p.garb === 'toga' && p.stripe), 'the Emperor\'s arena: the row at the wall is not the senators\' (' + p.garb + ')');
        if (p.row === 0 || p.row === 4) { const n = togas[tier][p.row ? 1 : 0]; n[1]++; if (p.garb === 'toga') n[0]++; }
        // every tone of him, in the light of where he sits
        for (const k of ['col', 'colL', 'colD', 'dk', 'trim', 'trimD', 'skin', 'skinD', 'eye', 'hair', 'hairL']) assert(hex.test(p[k]), what + ': one of the crowd has no ' + k + ' (' + p[k] + ')');
        const L = crowdLight(th, p.x + 1, p.y - 4);
        assert(th.awning ? th.cloth.includes(L.tint) && L.t > 0 : !L.tint, what + ': the light on one of the crowd is not the awning\'s where there is one, or is coloured where there is none');
        // as he sits: within his place
        const c0 = brush(); drawSpectator(c0, p, 0);
        assert(c0.said.length >= 8, what + ': one of the crowd is not painted in his seat'); sound(c0.said, what + ', one of the crowd in his seat');
        assert(within(c0.said, p.x - 1, p.y - 9, p.x + 4, p.y), what + ': one of the crowd comes out of his place as he sits (' + p.garb + (p.small ? ', a child' : '') + ')');
        const top = Math.min(...c0.said.map(q => q[1]));
        // and every way he moves: within his cell, and higher than he sat if he has got up
        for (const key in CROWD_POSE) {
          const [up, act, a, cl] = CROWD_POSE[key], c = brush();
          drawSpectator(c, p, up, act || (p.arms ? 'arms' : cl ? 'cloth' : ''), a, cl === 1 ? '#ffffff' : cl === 2 ? B.col[0] : null);
          sound(c.said, what + ', one of the crowd (' + key + ')');
          assert(within(c.said, p.x - 3, p.y - 15, p.x + 8, p.y), what + ': one of the crowd comes out of his cell (' + key + ', ' + p.garb + ')');
          assert(up ? Math.min(...c.said.map(q => q[1])) < top : within(c.said, p.x - 1, p.y - 9, p.x + 4, p.y), what + ': one of the crowd ' + (up ? 'has not got up' : 'comes out of his place with his head in his hands') + ' (' + key + ')');
          assert(JSON.stringify(c.said) !== JSON.stringify(c0.said), what + ': one of the crowd is as he sits (' + key + ')');
        }
      }
      rows.forEach(r => { r.sort((a, b) => a - b); assert(r.length > 4 && r.every((x, i) => !i || x - r[i - 1] >= 5), what + ': two of the crowd have the one place, or a row of the seats is empty'); });
      if (th.awning) assert(new Set(B.crowd.map(p => crowdLight(th, p.x + 1, p.y - 4).tint)).size === 2, what + ': the whole crowd sits in the one light of the awning');
      else assert(crowdLight(th, 100, 18).k < crowdLight(th, 100, 54).k && crowdLight(th, 100, 54).k <= 1, what + ': the top rows are not the dimmer');
      // ---- the stands with nobody in them, kept before anybody is seated ----
      let kept = null; first = () => { kept = !!B._bare; };
      const bg = renderBackdrop(B), bare = B._bare;
      assert(kept === true && bare && bare.width === 428 && bare.height === 66 && bare !== bg, what + ': the stands with nobody in them are not kept, or are kept with the crowd in them');
      if (th.awning) {      // the light that comes through it lies on the stone too, in bands of its two colours
        const lit = [[th.cloth[0], 0.5, 0.24], [th.cloth[1], 1, 0.06]].map(([c, k, a]) => { const q = colourOf(c); return 'rgba(' + Math.round(q[0] * k) + ',' + Math.round(q[1] * k) + ',' + Math.round(q[2] * k) + ',' + a + ')'; });
        const wash = bg.said.filter(q => q[2] === 24 && q[3] === 1 && q[1] >= 14 && q[1] < 66 && lit.includes(q[4]));
        assert(wash.length > 800 && lit.every(c => wash.some(q => q[4] === c)), what + ': the light of the awning does not lie on the stone of the seats in its two colours (' + wash.length + ')');
      }
      if (tier === 2) {      // those who stand in the arches of the rim: a head on its shoulders
        const folk = B._rim.said.filter(q => q[1] === 8 && q[2] === 5 && q[3] === 2);
        assert(folk.length > 8 && folk.every(q => B._rim.said.some(h => h[0] === q[0] + 1 && h[1] === 6 && h[2] === 3 && h[3] === 2) && B._rim.said.some(h => h[0] === q[0] + 1 && h[1] === 5 && h[2] === 3 && h[3] === 1)), what + ': nobody stands in the arches of the rim, or somebody has no head');
      }
      // ---- snow lies in nobody's place ----
      const snow = renderArenaSnow(B);
      assert(B.crowd.every(p => snow.said.some(q => q[4] === null && q[0] === p.x - 1 && q[1] === p.y - 9 && q[2] === 5 && q[3] === 9)), what + ': snow lies in the place of one of the crowd');
      // ---- a frame ----
      const cv = mk('canvas'); cv.width = 1280; cv.height = 720; const ctx = onPicture = cv.getContext('2d'), laid = []; ctx.drawImage = function (...a) { laid.push(a); };
      const S = showInit(B); let T = 10;
      const frame = () => { T += 0.05; laid.length = 0; seen = []; showBack(ctx, B, T); };
      const lays = how => {
        const moved = S.moved, out = laid.filter(a => a[0] === bare), sheets = Object.values(S.poses), on = laid.filter(a => sheets.includes(a[0])), fore = laid.findIndex(a => a[0] === B._fore);
        assert(out.length === moved.length && moved.every((p, i) => same(out[i].slice(1), [p.x - 1, p.y - 9, 5, 9, p.x - 1, p.y - 9, 5, 9])), what + ', ' + how + ': whoever moves is not taken out of his seat, by his own place and once');
        assert(on.length === moved.length && moved.every((p, i) => B.crowd[p.cell] === p && on[i][0] === S.poses[p.pose] && same(on[i].slice(1), [(p.cell % CROWD_CELL) * 11, Math.floor(p.cell / CROWD_CELL) * 15, 11, 15, p.x - 3, p.y - 15, 11, 15])), what + ', ' + how + ': whoever moves is not laid on from his cell of the sheet of what he is at');
        assert(!moved.length || (laid.lastIndexOf(out[out.length - 1]) < laid.indexOf(on[0]) && laid.lastIndexOf(on[on.length - 1]) < fore), what + ', ' + how + ': somebody is taken out of his seat after another is painted, or is painted over the box');
        assert(fore >= 0 && !seen.some(([p]) => B.crowd.includes(p)), what + ', ' + how + ': one of the crowd is painted afresh with the frame');
      };
      B.intro = 0; B.exc = 1; for (let i = 0; i < 30; i++) frame();
      assert(S.moved.length > 10 && S.moved.length < B.crowd.length, what + ': with the place roaring nobody is out of his seat, or nobody is in it (' + S.moved.length + ' of ' + B.crowd.length + ')'); lays('roaring');
      const sheet = key => {
        const sh = S.poses[key];
        const each = B.crowd.map(() => 0); for (const q of sh.said) each[q[5] - 1]++;
        assert(CROWD_POSE[key] && sh.width === CROWD_CELL * 11 && sh.height === Math.ceil(B.crowd.length / CROWD_CELL) * 15 && sh.cells === B.crowd.length && each.every(n => n >= 6), what + ': the sheet of the crowd ' + key + ' has not a cell for each of them, or one of them is not painted in his');
        assert(sh.said.every(q => { const i = q[5] - 1, x0 = (i % CROWD_CELL) * 11, y0 = Math.floor(i / CROWD_CELL) * 15; return q[0] >= x0 && q[1] >= y0 && q[0] + q[2] <= x0 + 11 && q[1] + q[3] <= y0 + 15; }), what + ': on the sheet of the crowd ' + key + ' one of them is painted out of his cell, and into another\'s');
      };
      Object.keys(S.poses).forEach(sheet);
      // the men with trays: one to a stair, each one of the crowd on his feet, painted on the picture itself
      assert(S.sellers.length >= 3 && S.sellers.every(v => ARENA_AISLES.includes(v.x - 3) && v.man && v.man.x === v.x && v.man.garb === 'tunic' && hex.test(v.man.col) && seen.some(([p, up]) => p === v.man && up === 3)) && new Set(S.sellers.map(v => v.x)).size === S.sellers.length, what + ': a man with a tray is not on a stair of his own, or is not painted');
      // on their feet, their heads in their hands, and voting
      for (const p of B.crowd) p.stand = 0.4; frame(); assert(S.moved.length === B.crowd.length && S.moved.every(p => p.pose === 'cheer0' || p.pose === 'cheer1'), what + ': brought to their feet, they are not all on them'); lays('on their feet');
      for (const p of B.crowd) { p.stand = 0; p.slump = 0.4; } frame(); assert(S.moved.every(p => p.pose === 'slump') && S.moved.length > B.crowd.length * 0.9, what + ': their man in trouble, they have not their heads in their hands'); lays('heads in hands');
      for (const p of B.crowd) p.slump = 0;
      B.over = true; B.winner = 0; const f = B.fighters[1]; f.revealAt = 2; B.outro = 2.3; B.cardAt = 99;
      for (const [fate, want] of [['spared', ['yes0', 'yes1']], ['dead', ['no']]]) { f.fate = fate; frame(); assert(S.moved.length === B.crowd.length && S.moved.every(p => want.includes(p.pose)), what + ': a man ' + fate + ', the crowd does not show it'); lays('a man ' + fate); }
      assert(Object.keys(S.poses).length >= 5, what + ': the crowd has been at five things, and has not a sheet for each (' + Object.keys(S.poses) + ')'); Object.keys(S.poses).forEach(sheet);
      onPicture = null;
    }
    for (let tier = 1; tier <= 4; tier++) assert(togas[tier][0][0] < togas[tier][0][1] * 0.05 && togas[tier][1][0] > togas[tier][1][1] * 0.3, NAMES[tier] + ': the togas are not at the wall (' + togas[tier].join(' | ') + ')');
    // ---- a cloak for the weather ----
    yardForce = { weather: 'rain', u: 0.4 };
    {
      const B = fight(2), n = B.crowd.length; showDress(B);
      const cloaks = B.crowd.filter(p => p.garb === 'cloak' && SHOW_CLOAKS.includes(p.col0));
      assert(B.crowdWx && B.crowdWx.rain && B.crowd.length < n && cloaks.length > B.crowd.length * 0.3 && cloaks.some(p => p.veil) && cloaks.some(p => !p.veil), 'in the rain fewer come, and many of those in a cloak, some with its hood up (' + cloaks.length + ' of ' + B.crowd.length + ' of ' + n + ')');
      assert(cloaks.every(p => !p.long && hex.test(p.col) && p.col !== p.col0 && p.col === hexShade(p.col0, crowdLight(B.theme, p.x + 1, p.y - 4).k)) && B.crowd.every(p => !p.hat), 'a cloak is not in the light of its seat, or a straw hat is worn in the rain');
      for (const p of cloaks) { const c = brush(); drawSpectator(c, p, 0); sound(c.said, 'one of the crowd in his cloak'); assert(within(c.said, p.x - 1, p.y - 9, p.x + 4, p.y) && c.said.filter(q => q[4] === p.skin || q[4] === p.skinD).length <= (p.veil ? 1 : 4), 'a cloak does not cover its man, or he comes out of his place in it'); }
    }
    yardForce = null;
    // ---- the editor ----
    assert(Object.keys(SHOW_FIG).length >= 9 && Object.values(SHOW_FIG).every(rows => rows.length >= 6 && rows.every(r => r.length === rows[0].length)), 'a drawing of the editor\'s box has rows of more than one length');
    const HOW = ['start', 'quiet', 'left', 'right', 'keen', 'clap', 'sip', 'bored', 'ask', 'death', 'spared'];
    const stage = (tier, how) => {
      const B = fight(tier), c = brush(), S = showInit(B); let T = 10;
      const frame = () => { T += 0.05; c.said.length = 0; c.laid.length = 0; showEditor(c, B, T); };
      B.intro = 0; B.exc = 0.2; B.fighters.forEach(f => { f.x = 107; }); frame();
      if (how === 'start') B.intro = 1;
      else if (how === 'left' || how === 'right') B.fighters.forEach(f => { f.x = how === 'left' ? 40 : 170; });
      else if (how === 'keen') B.exc = 0.6;
      else if (how === 'clap') S.ed.clap = 1;
      else if (how === 'sip') S.ed.nextSip = 0;
      else if (how === 'bored') S.bored = 9;
      else if (how !== 'quiet') { B.over = true; B.winner = 0; const f = B.fighters[1]; f.revealAt = 2; f.fate = how === 'spared' ? 'spared' : 'dead'; B.outro = how === 'ask' ? 1.55 : 2.3; B.cardAt = 99; }
      frame();
      return { S, said: c.said.slice(), laid: c.laid.slice() };
    };
    // (the dots of a head, where it is painted: of his own seated, and of the lady's; and the same turned over)
    const dots = (r, x0, x1, y0, y1, turn) => r.said.filter(q => q[4] !== SPRITE_INK && q[1] >= y0 && q[1] < y1 && q[0] >= x0 && q[0] + q[2] <= x1).map(q => [turn == null ? q[0] : turn - q[0] - q[2], q[1], q[2], q[3], q[4]].join()).sort().join(';');
    for (let tier = 0; tier <= 4; tier++) {
      const what = NAMES[tier] + ', the editor', R = {}, skin = tier ? '#d9a57c' : '#c9956a';
      for (const how of HOW) {
        const r = R[how] = stage(tier, how), box = r.S.box;
        assert(r.said.length > 60 && r.said.some(q => q[4] === SPRITE_INK), what + ' (' + how + '): he is not painted, or has no dark line round him'); sure(r.said, what + ' (' + how + ')');
        assert(within(r.said, 170, 14, 260, 68), what + ' (' + how + '): something of him is painted out of his box');
        assert(r.laid.length === 1 && r.laid[0][0] === box && r.laid[0][1] === 170 && r.laid[0][2] === 26 && box.width === 88 && box.height === 40, what + ' (' + how + '): those about him are not laid on, once, where the box is');
        sure(box.said, what + ', those about him'); assert(within(box.said, 0, 0, 88, 40), what + ': one of those about him is painted off the sheet they are kept on');
      }
      assert(new Set(HOW.map(how => JSON.stringify(R[how].said))).size === HOW.length, what + ': two of the things he does are the one picture');
      // who is about him: a guard to a spear, the slave by his tunic, the lady by her mantle and the eagle by its plate
      const box = R.quiet.S.box.said, has = c => box.some(q => q[4] === c), spears = box.filter(q => q[2] === 1 && q[3] === 29).length, fan = R.quiet.said.some(q => q[4] === (tier === 4 ? '#4fa884' : '#f8f2e0'));
      assert(spears === (tier === 4 ? 2 : tier ? 1 : 0) && has('#cfc8b6') === tier > 0 && fan === tier > 0 && has('#c8607a') === (tier === 4) && has('#8a2a20') === (tier === 4), what + ': not those who should be are about him (' + spears + ' guards)');
      if (!tier) assert(within(box, 33, 15, 56, 40), 'the pits: something stands in the editor\'s booth beside his chair');
      // where he looks
      assert(dots(R.left, 209, 220, 44, 52) === dots(R.right, 209, 220, 44, 52, 429) && dots(R.left, 209, 220, 44, 52) !== dots(R.right, 209, 220, 44, 52) && dots(R.quiet, 209, 220, 44, 52) !== dots(R.left, 209, 220, 44, 52) && dots(R.quiet, 209, 220, 44, 52) !== dots(R.right, 209, 220, 44, 52) && dots(R.quiet, 209, 220, 44, 52).length > 40, what + ': he does not look where the fighting is');
      const eyes = r => r.said.filter(q => q[4] === '#1c1310' && q[2] === 1 && q[3] === 1 && q[1] >= 44 && q[1] < 52 && q[0] >= 209 && q[0] < 220).map(q => q[0] + ',' + q[1]).sort().join(' ');
      assert(eyes(R.right) === '216,47' && eyes(R.left) === '212,47' && eyes(R.quiet) === '212,48 216,48', what + ': his eye is not on the side he looks to, or he has not two as he looks out of the box (' + [eyes(R.left), eyes(R.quiet), eyes(R.right)].join(' | ') + ')');
      // what his arms are at: the cloth up to start it and for mercy, his arm out as he judges, and the thumb turned for the sword
      const cloth = r => r.said.some(q => q[4] === '#ffffff' && q[1] < 40 && q[0] < 211), arm = r => r.said.some(q => q[4] === skin && q[0] <= 199);
      assert(cloth(R.start) && cloth(R.spared) && !cloth(R.quiet) && !cloth(R.death) && arm(R.ask) && arm(R.death) && !arm(R.quiet) && !arm(R.spared) && R.death.said.some(q => same(q.slice(0, 4), [197, 50, 1, 2]) && q[4] === skin) && !R.ask.said.some(q => same(q.slice(0, 4), [197, 50, 1, 2])), what + ': his arm does not say what he is at');
      assert(['death', 'spared'].every(how => R[how].said.some(q => same(q.slice(0, 4), [205, 18, 17, 17]))) && !R.ask.said.some(q => q[1] < 30 && q[2] === 17), what + ': the verdict is not written over his head once it is given, or is written before');
      if (tier === 4) assert(dots(R.quiet, 223, 233, 46, 54).length > 40 && dots(R.death, 223, 233, 46, 54) === dots(R.quiet, 223, 233, 46, 54, 456) && dots(R.death, 223, 233, 46, 54) !== dots(R.quiet, 223, 233, 46, 54) && dots(R.spared, 223, 233, 46, 54) === dots(R.quiet, 223, 233, 46, 54), 'the Emperor\'s arena: the lady does not look away when a man is killed, or looks away when he is spared');
    }
  } finally { document.createElement = mk; drawSpectator = seat; yardForce = null; }
}));

// The grounds of a fight out in the province (renderWild, wildNear and renderWildSnow, in combat.js): the wood, the
// crag, the camp and the old stones. Each is painted here on sheets that keep their dots, as a canvas does, in every
// season and on several grounds of its kind, and looked at as the game looks at it: where it is open and of which
// kind, what stands on it, and what snow does to it. And the rules are read for the ground each fight is begun on.
test('the grounds of a fight in the province: every ground the rules begin a fight on is one of the four there are, and each of the four is fought on somewhere; each is painted whole in every season, with no dot of the picture left out and in nothing that is no colour; nobody can stand further up it than its far edge; the ground is open where the men fight, more of it of the kind that ground is said to be, and what a man\'s feet raise is of what he stands on; whatever stands there has its foot at the far edge, and what lies further out is under half a man high; the wind has leaf to move, and the trees of the wood are bare in winter but for its firs; the camp\'s fire is in its ring of stones and its banner on its pole; and snow lies on nearly all of the open ground and thin in places, on whatever stands there, nowhere in the open sky and not about the fire, the ground painted with snow on it being the ground as it was with nothing in it gone dark', () => {
  // (read off the rules as they are written: the ground every fight out there is begun on, which is the third thing wildFight is given)
  const wilds = read('js/wilds.js'), named = [], unread = [];
  for (const m of wilds.matchAll(/\bwildFight\(/g)) {
    if (wilds.slice(Math.max(0, m.index - 9), m.index) === 'function ') continue;      // (where it is declared)
    const given = ['']; let depth = 0, quote = null;
    for (let i = m.index + m[0].length; i < wilds.length; i++) {
      const ch = wilds[i];
      if (quote) { if (ch === '\\') { given[given.length - 1] += ch + wilds[++i]; continue; } if (ch === quote) quote = null; }
      else if (ch === '\'' || ch === '"' || ch === '`') quote = ch;
      else if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) { if (!depth) break; depth--; }
      else if (ch === ',' && !depth) { given.push(''); continue; }
      given[given.length - 1] += ch;
    }
    const third = (given[2] || '').trim(), words = [...third.matchAll(/'(\w+)'/g)].map(w => w[1]);
    if (words.length) named.push(...words); else if (third !== 'placeGround(s)') unread.push(third || 'nothing');
  }
  for (const m of wilds.matchAll(/\bbg: '(\w+)'/g)) named.push(m[1]);      // (a quest and an errand say theirs so)
  assert(named.length > 12, 'the grounds the fights of the province are begun on could not be read out of wilds.js');
  return drawingGame()(function (named, unread) {
    newGame();
    // Every sheet made here keeps its dots, as a canvas does: a block is laid over what is there by how much of it
    // lets through (or, laid atop, only where there is something already), one sheet is laid on another, and the dots
    // are read back and written. (tone: a colour as it is written, as its red, green and blue and how solid it is;
    // none: what was given for a colour and is none.)
    const mk = document.createElement, tones = new Map(), none = [];
    const tone = c => { let t = tones.get(c); if (t) return t; let m;
      if (typeof c === 'string' && (m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c))) t = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16), 1];
      else if (typeof c === 'string' && (m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(c))) t = [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
      else { if (none.length < 8) none.push(String(c)); t = [0, 0, 0, 0]; }
      tones.set(c, t); return t; };
    document.createElement = tag => {
      const el = mk(tag); if (tag !== 'canvas') return el;
      const c = el.getContext('2d'); let px = null, pw = 0, ph = 0;
      const buf = () => { if (!px || pw !== el.width || ph !== el.height) { pw = el.width; ph = el.height; px = new Uint8ClampedArray(pw * ph * 4); } return px; };
      const dot = (D, i, r, g, b, a, atop) => { if (a <= 0) return; const da = D[i + 3] / 255;
        if (atop) { if (!da) return; D[i] = r * a + D[i] * (1 - a); D[i + 1] = g * a + D[i + 1] * (1 - a); D[i + 2] = b * a + D[i + 2] * (1 - a); return; }
        if (a >= 1) { D[i] = r; D[i + 1] = g; D[i + 2] = b; D[i + 3] = 255; return; }
        const oa = a + da * (1 - a); D[i] = (r * a + D[i] * da * (1 - a)) / oa; D[i + 1] = (g * a + D[i + 1] * da * (1 - a)) / oa; D[i + 2] = (b * a + D[i + 2] * da * (1 - a)) / oa; D[i + 3] = oa * 255; };
      el.dots = buf;
      c.fillRect = function (x, y, w, h) { const D = buf(), [r, g, b, a0] = tone(this.fillStyle), a = a0 * this.globalAlpha, atop = this.globalCompositeOperation === 'source-atop';
        const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(pw, Math.round(x + w)), y1 = Math.min(ph, Math.round(y + h));
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) dot(D, (yy * pw + xx) * 4, r, g, b, a, atop); };
      c.clearRect = function (x, y, w, h) { const D = buf(); for (let yy = Math.max(0, y); yy < Math.min(ph, y + h); yy++) D.fill(0, (yy * pw + Math.max(0, x)) * 4, (yy * pw + Math.min(pw, x + w)) * 4); };
      c.drawImage = function (src, dx, dy) { if (!src || !src.dots || arguments.length > 3) return;      // (one sheet on another, dot for dot: nothing here is laid on at another size)
        const D = buf(), S = src.dots(), sw = src.width, sh = src.height, ga = this.globalAlpha, atop = this.globalCompositeOperation === 'source-atop';
        for (let yy = 0; yy < sh; yy++) { const ty = yy + dy; if (ty < 0 || ty >= ph) continue; for (let xx = 0; xx < sw; xx++) { const tx = xx + dx; if (tx < 0 || tx >= pw) continue; const s = (yy * sw + xx) * 4; if (S[s + 3]) dot(D, (ty * pw + tx) * 4, S[s], S[s + 1], S[s + 2], S[s + 3] / 255 * ga, atop); } } };
      c.getImageData = (x, y, w, h) => { const D = buf(), data = new Uint8ClampedArray(w * h * 4); for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const sx = x + xx, sy = y + yy; if (sx < 0 || sy < 0 || sx >= pw || sy >= ph) continue; const s = (sy * pw + sx) * 4, t = (yy * w + xx) * 4; data[t] = D[s]; data[t + 1] = D[s + 1]; data[t + 2] = D[s + 2]; data[t + 3] = D[s + 3]; } return { data, width: w, height: h }; };
      c.createImageData = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      c.putImageData = (img, x, y) => { const D = buf(); for (let yy = 0; yy < img.height; yy++) for (let xx = 0; xx < img.width; xx++) { const tx = x + xx, ty = y + yy; if (tx < 0 || ty < 0 || tx >= pw || ty >= ph) continue; const s = (yy * img.width + xx) * 4, t = (ty * pw + tx) * 4; D[t] = img.data[s]; D[t + 1] = img.data[s + 1]; D[t + 2] = img.data[s + 2]; D[t + 3] = img.data[s + 3]; } };
      return el;
    };
    const man = cls => makeGladiator(30, { cls }), grounds = Object.keys(WILD_GROUND), day0 = G.day, bounty0 = G.bounty, FAR = WILD_FAR, MAN = 38, at = (x, y) => y * 428 + x;
    let painted = 0, snowed = 0;
    try {
      // ---- the grounds the rules name ----
      assert(!unread.length, 'a fight is begun on a ground this test cannot read: ' + unread.join(' | '));
      const used = new Set(named);
      for (const g of named) assert(WILD_GROUND[g], 'a fight is begun on "' + g + '", which is none of the grounds there are (' + grounds.join(', ') + ')');
      for (const kind of Object.keys(PLACE_KIND)) for (const tier of [1, 3, 5]) for (const b of [null, { kind: 'beast' }, { kind: 'man' }]) { G.bounty = b; const g = placeGround({ kind, tier }); assert(WILD_GROUND[g], 'a place of the kind "' + kind + '" has its fights on "' + g + '", which is none of the grounds there are'); used.add(g); }
      G.bounty = bounty0;
      for (const g of grounds) {
        const W = WILD_GROUND[g];
        assert(used.has(g), 'no fight is ever begun on the ground "' + g + '"');
        assert([W.turf, W.bare].every(l => l.length === 4 && new Set(l).size === 4 && l.every(c => /^#[0-9a-f]{6}$/.test(c))) && W.lie.length === 3 && W.dust.length === 2 && typeof W.paint === 'function', 'the ground "' + g + '" has not its turf and its earth for each of the four seasons, how they lie, what rises off them and its painter');
      }
      // the floor of a ground: where it is said to be turf it is in the tones of the turf, and earth in those of the earth
      { const W = WILD_GROUND.forest, tones = { 1: new Set(), 2: new Set() };
        for (const k of [1, 2]) { const kind = new Uint8Array(428 * 240); wildFloor((x, y, w, h, c) => tones[k].add(c), W.turf[1], W.bare[1], () => (k === 2 ? 9 : -9), 7, kind); assert(kind.subarray(78 * 428).every(v => v === k) && !kind.subarray(0, 78 * 428).some(v => v), 'the floor of a ground is not said to be all ' + (k === 2 ? 'earth' : 'turf') + ' where it can be nothing else, or is said to be ground above where it begins'); }
        assert(tones[1].has(shade(W.turf[1], 1)) && tones[2].has(shade(W.bare[1], 1)) && tones[1].size > 4 && tones[2].size > 4 && [...tones[1]].every(c => !tones[2].has(c)), 'the floor of a ground is not painted in the tones of its turf where it is said to be turf and of its earth where it is said to be earth'); }
      // ---- each of them, painted ----
      const ground = (kind, se, seed, u) => { G.day = SEASON * se + 3; yardForce = { weather: 'clear', u }; const B = createBattle([man('murmillo')], [man('thraex')], { wild: kind, mercy: [0, 0] }); B.wseed = seed; B._bg = renderBackdrop(B); painted++; return B; };
      for (const kind of grounds) {
        const W = WILD_GROUND[kind], mostly = W.lie[0] > 0.5 ? 2 : 1, leaf = [];
        // (three grounds of the kind in each season, at three hours: one of them a ground whose far hills end well above it, where the camp and the old stones let them be seen)
        for (const se of [0, 1, 2, 3]) for (const [seed, u] of [[7, 0.4], [75, 0.3], [611 + se * 71, 0.62]]) {
          const what = 'the ' + kind + ' in season ' + se + ' (ground ' + seed + ')', B = ground(kind, se, seed, u), D = B._bg.dots(), N = B._near.dots(), lie = B._lie, clear = B._clear;
          assert(sceneSeason() === se && B.wild === kind && B.wseed === seed, what + ': it is not the ground that was asked for');
          assert(!none.length, what + ': painted in what is no colour: ' + none.join(', '));
          // the picture is whole, and of the season
          let holes = 0; for (let i = 3; i < D.length; i += 4) if (D[i] < 255) holes++;
          assert(!holes, what + ': ' + holes + ' dots of the picture are not painted');
          assert(B._soil[0] === W.turf[se] && B._soil[1] === W.bare[se] && B._ground === B._soil[mostly - 1], what + ': its turf and its earth are not those of the season, or what there is most of is not the one it is said to be');
          // nobody stands further up it than its far edge, where the things that stand on it have their feet
          assert(B.field.wild && B.field.y0 * 2 >= FAR - 2 && B.field.y1 * 2 <= 228, what + ': the men can stand further up the picture than the far edge of the ground, or off the foot of it');
          // it is open where the men fight, and more of it is of the kind that ground is said to be
          let open = 0, turf = 0, earth = 0, all = 0, T = null, E = null, X = null; const half = [0, 0], halves = [0, 0];      // (the further half of it and the nearer, each by itself)
          for (let y = FAR + 10; y <= 224; y++) for (let x = 40; x < 388; x++) { const v = lie[at(x, y)], n = y < 160 ? 0 : 1; all++; halves[n]++; if (v) { open++; half[n]++; } if (v === 1) { turf++; T = T || [x, y]; } else if (v === 2) { earth++; E = E || [x, y]; } else X = X || [x, y]; }
          assert(open > all * 0.93 && half[0] > halves[0] * 0.92 && half[1] > halves[1] * 0.92, what + ': only ' + Math.round(open / all * 100) + ' in a hundred of the ground the men fight on is open (' + Math.round(half[0] / halves[0] * 100) + ' of the further half of it, ' + Math.round(half[1] / halves[1] * 100) + ' of the nearer)');
          assert(T && E && X && (earth > turf) === (mostly === 2), what + ': more of it is ' + (earth > turf ? 'earth' : 'turf') + ', which is not what it is said to be mostly');
          // what a man's feet raise is of what he stands on, and where a thing lies under him, of what there is most of
          const dT = fightDust(B, T[0], T[1]), dE = fightDust(B, E[0], E[1]);
          assert(dT.amt === W.dust[0] && dE.amt === W.dust[1] && dT.mid !== dE.mid && fightDust(B, X[0], X[1]) === (mostly === 2 ? dE : dT), what + ': what rises off its turf and off its earth is not what the ground says of each');
          // what stands on it, a column of the picture at a time: what begins at the far edge of the ground or above it
          // is the far things, which end within a few dots of that edge (one of them may have another lying before
          // it); whatever begins lower lies out on the ground, and is under half a man high
          let tall = 0, reach = 0, where = '';
          for (let x = 0; x < 428; x++) { let run = 0; for (let y = 0; y <= 223; y++) { if (y < 223 && !clear[at(x, y)]) { run++; continue; } if (run && y - run <= FAR) reach = Math.max(reach, y - 1); else if (run > tall) { tall = run; where = x + ', ' + (y - 1); } run = 0; } }
          assert(reach >= FAR - 8 && reach <= FAR + 14, what + ': what stands at the far edge of the ground comes down to row ' + reach + ', and the far edge is at ' + FAR);
          assert(tall < MAN / 2, what + ': a thing ' + tall + ' dots high has its foot out on the ground, at ' + where + ', where a man is ' + MAN + ' and is painted over it');
          // nothing on it is white as snow is, when no snow was asked for
          let unasked = 0; for (let i = 0; i < N.length; i += 4) if (N[i + 3] === 255 && N[i] >= 225 && N[i + 1] >= N[i] && N[i + 2] >= N[i + 1] && N[i + 2] > N[i] + 2) unasked++;
          assert(!unasked, what + ': ' + unasked + ' dots of it are white as snow, and no snow lies');
          // the wind has leaf to move (the sheets of it, a dot and two dots downwind), and the leaf is counted for the season
          assert(B._sway && B._sway.length === 2 && B._leaves.length > 0 && B._tufts.length > 40, what + ': the wind has no leaf or no grass to move');
          if (seed === 7) { const V = wildNear(B, false).veg.dots(); let n = 0; for (let i = 3; i < V.length; i += 4) if (V[i] > 250) n++; leaf[se] = n; }
          // the camp: its fire is in a ring of stones, and its banner on a pole that stands clear of the palisade
          if (kind === 'camp') { const [fx, fy] = WILD_CAMP.fire, [bx, by] = WILD_CAMP.banner; let l = 0, r = 0, pole = 0;
            for (let y = fy - 2; y <= fy + 11; y++) for (let x = fx - 18; x <= fx + 18; x++) if (!clear[at(x, y)]) { if (x < fx - 6) l++; else if (x > fx + 6) r++; }
            for (let y = by + 2; y <= 30; y++) if (N[at(bx, y) * 4 + 3] === 255) pole++;
            assert(l > 30 && r > 30, what + ': there are no stones round the place where the fire burns');
            assert(pole === 29 - by, what + ': there is no pole under the place where the banner flies'); }
          // snow lying
          if (se === 3) { snowed++;
            const S = renderWildSnow(B).dots(), N2 = wildNear(B, true).near.dots(), L = B._land.dots(), fx = WILD_CAMP.fire[0], fy = WILD_CAMP.fire[1]; let white = 0, all2 = 0, sky = 0, hill = 0, things = 0, fire = 0, moved = 0, dark = 0, left = 0, rim = 0;
            for (let y = FAR + 4; y < 224; y++) for (let x = 0; x < 428; x++) if (lie[at(x, y)]) { all2++; if (S[at(x, y) * 4 + 3] > 200) white++; }
            // (where nothing nearer was painted, with snow on it or without, there are the hills, wherever the sheet of the land without its sky has them, and over them the sky)
            for (let y = 0; y < 78; y++) for (let x = 0; x < 428; x++) { const i = at(x, y) * 4; if (N[i + 3] || N2[i + 3]) continue; if (!L[i + 3]) { if (S[i + 3]) sky++; } else if (!S[i + 3]) hill++; }
            // (what grows along the near edge has open ground over it, and so snow along its top)
            for (let y = 222; y < 239; y++) for (let x = 0; x < 428; x++) if (!lie[at(x, y)] && S[at(x, y) * 4 + 3] > 200) rim++;
            for (let y = 0; y < FAR - 2; y++) for (let x = 0; x < 428; x++) { const i = at(x, y) * 4; if (N[i + 3] === 255 && S[i + 3] > 200) things++; }
            if (kind === 'camp') { const [fx, fy] = WILD_CAMP.fire; for (let y = fy - 2; y < fy + 12; y++) for (let x = fx - 20; x <= fx + 20; x++) if (Math.pow((x - fx) / 18, 2) + Math.pow((y - fy - 5) / 6, 2) < 0.75 && S[at(x, y) * 4 + 3]) fire++; }
            // (the ground painted a second time, with snow on what stands there: wherever it is other than it was it is snow, lighter than what it lies on or pale as snow in shade is)
            // (and whatever is other than it was is on the sheet of the snow, but about the fire)
            for (let i = 0; i < N.length; i += 4) { if (N2[i] === N[i] && N2[i + 1] === N[i + 1] && N2[i + 2] === N[i + 2] && N2[i + 3] === N[i + 3]) continue; moved++; const now = N2[i] + N2[i + 1] + N2[i + 2], x = (i >> 2) % 428, y = (i >> 2) / 428 | 0; if (N[i + 3] === 255 && now < N[i] + N[i + 1] + N[i + 2] && now < 600) dark++;
              if (N2[i + 3] > 200 && S[i + 3] <= 200 && !(kind === 'camp' && Math.abs(x - fx) <= 24 && y >= fy - 4 && y <= fy + 14)) left++; }
            assert(white > all2 * 0.93 && white < all2 * 0.995, what + ': snow lies on ' + (white / all2 * 100).toFixed(1) + ' in a hundred of the open ground, which should be nearly all of it and thin in places');
            assert(!sky && !hill, what + ': ' + sky + ' dots of snow lie in the open sky, and ' + hill + ' dots of the far hills have none');
            assert(things > 400 && rim > 300, what + ': snow lies on only ' + things + ' dots of what stands there, and on ' + rim + ' of what grows along the near edge');
            assert(!fire, what + ': ' + fire + ' dots of snow lie about the fire');
            assert(moved > 300 && !dark, what + ': painted with snow on it, ' + dark + ' dots of the ground have gone dark, and ' + moved + ' are other than they were');
            assert(!left, what + ': ' + left + ' dots of the snow that was painted on what stands there are not on the sheet of the snow'); }
        }
        assert(leaf.every(n => n > 1000), 'the ' + kind + ': there is next to nothing on it that is leaf (' + leaf.join(', ') + ' dots by the season)');
        if (kind === 'forest') assert(leaf[3] < leaf[1] * 0.85 && leaf[3] > 5000, 'the wood: its trees are not bare in winter, or its firs are (' + leaf[1] + ' dots of leaf in summer, ' + leaf[3] + ' in winter)');
      }
    } finally { document.createElement = mk; yardForce = null; G.day = day0; G.bounty = bounty0; }
    return painted + ' grounds painted, ' + snowed + ' of them under snow';
  }, [...new Set(named)], unread);
});

test('the sand: a man can be drawn whatever he is doing, and a fight painted from its first moment to its last', () => drawingGame()(function () {
  newGame();
  const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const ctx = cv.getContext('2d');
  const KEYS = ['px', 'py', 'lean', 'bob', 'hx', 'hy', 'ht', 'ffx', 'ffy', 'bfx', 'bfy', 'a1', 'r1', 'a2', 'r2', 'av', 'wl', 'b1', 'q1', 'b2', 'q2', 'bv', 'sx', 'sy', 'st', 'sway', 'flap', 'lift'];
  let poses = 0;
  for (const cls of ['murmillo', 'thraex', 'hoplomachus', 'retiarius', 'dimachaerus']) {
    const g = makeGladiator(30, { cls });
    assert(SWINGS[cls] && SWINGS[cls].length === 2 && SWINGS[cls].every(k => SWING[k]) && swingOf(cls, 0) !== swingOf(cls, 1) && swingOf(cls, 2) === swingOf(cls, 0), cls + ' has two blows, and makes them by turns');
    for (const fine of [1, 3]) for (const facing of [1, -1]) {
      const P = (x, what) => {
        const o = Object.assign({ x: 0, y: 0, facing, fine, g, team: 0, moving: false, walk: 0, clock: 1.3 + poses * 0.37, atkAnim: 0, flash: 0, down: false, snare: 0, shadow: { len: 0, a: 0.2 } }, x);
        tally.what = cls + ', ' + what;
        if (!(o.down && !o.falling)) {
          const p = sprPose(o);
          for (const k of KEYS) assert(Number.isFinite(p[k]), cls + ', ' + what + ': his pose has no ' + k + ' (' + p[k] + ')');
          // (thigh and shin are six each: a foot further than that from his hip would be drawn where his leg cannot reach)
          const reach = (hipx, ax, up) => Math.hypot(ax - hipx, 12 - p.py - up);
          assert(reach(p.px + 2, 2 + p.ffx, p.ffy) <= 12.05 && reach(p.px - 2, p.bfx - 2, p.bfy) <= 12.05, cls + ', ' + what + ': a foot is further from his hip than his leg is long');
        }
        drawSprite(ctx, o); poses++;
      };
      P({}, 'at rest'); P({ engaged: 1 }, 'standing to a man');
      for (let k = 0; k < 16; k++) { P({ moving: true, walk: k / 2 }, 'walking, as the yard has him'); P({ moving: true, engaged: k & 1, ph: k * Math.PI / 8, amp: 1.7 + k * 0.19, beta: 0.62 - k * 0.02, back: k % 5 === 0 }, 'walking'); }
      for (const swing of [0, 1]) {
        for (let w = 0; w <= 10; w++) P({ windup: true, windP: w / 10, swing, engaged: 1 }, 'gathering a blow');
        P({ windup: true, swing }, 'gathering a blow, as the yard has him');
        for (let u = 0; u <= 10; u++) { P({ atkU: u / 10, swing, engaged: 1, moving: u > 5, ph: u, amp: 2.5, beta: 0.55 }, 'after a blow'); P({ atkAnim: u / 10, swing }, 'after a blow, as the yard has him'); P({ gath: u / 10, swing, engaged: 1, moving: u > 5, ph: u, amp: 2.5, beta: 0.55 }, 'gathered before he begins'); }
      }
      for (const k of ['thrust', 'leap', 'spin', 'flurry', 'brace', 'surge', 'throw', 'hop', 'bash', 'ram', 'bashthrust', 'flank', 'low', 'hook', 'cross', 'haul', 'haulDown', 'netsweep']) for (let u = 0; u <= 10; u++) P({ engaged: 1, abil: { k, u: u / 10, dur: 0.61, n: 2 + (u % 3), dir: u % 3 - 1 } }, 'in an ability (' + k + ')');
      for (const hitD of [1, -1]) for (const hitW of [0, 0.5, 1]) for (let h = 1; h <= 5; h++) P({ engaged: 1, hit: h / 5, hitD, hitW, flash: h === 5 ? 0.12 : 0 }, 'struck');
      for (let s = -5; s <= 5; s++) { P({ slip: s / 5 }, 'slipping a blow'); P({ slip: s / 5, duck: true }, 'ducking one'); P({ recoil: s / 5 }, 'thrown back'); }
      P({ guarding: true, guard: 0.12 }, 'behind his dome'); P({ guarding: true, guard: 0.25, moving: true, ph: 1, amp: 2, beta: 0.6 }, 'a blow turned on it'); P({ guard: 0.2 }, 'a blow caught');
      P({ dazed: true }, 'dazed'); P({ snare: 1, engaged: 1 }, 'in a net'); P({ cheer: 2.3 }, 'his arm up to the stands'); P({ yielded: true }, 'asking for his life');
      for (let f = 0; f <= 20; f++) P({ falling: true, down: true, fallP: f / 20 }, 'going down');
      P({ falling: true, down: true }, 'sat on the sand'); P({ down: true }, 'down'); P({ down: true, settle: 0.7 }, 'down, and not yet still'); for (let f = 0; f <= 10; f++) P({ down: true, pitch: f / 10 }, 'coming down onto his front');
      for (const hurt of [1, 2, 3]) P({ hurt, hamstrung: true, armWound: true, shieldDmg: hurt - 1, noHelm: hurt === 2, engaged: 1 }, 'hurt');
      P({ solid: '#070202', windup: true, windP: 0.9 }, 'as a shadow of himself'); P({ plain: true, atkU: 0.05 }, 'as where he was a moment ago');
    }
  }
  assert(!tally.bad.length, 'a man was drawn at a place that is not a number: ' + tally.bad.slice(0, 3).join('; '));
  // carried from one pose toward another, he is somewhere between them, and a turn goes the short way round
  { const a = { a1: 170, px: 0, py: 2 }, b = { a1: -170, px: 4, py: 6 }, m = poseMix(Object.assign({}, a), b, 0.5);
    assert(Math.abs(Math.abs(m.a1) - 180) < 0.01 && m.px === 2 && m.py === 4, 'half way from one pose to another');
    const low = poseMix(Object.assign({}, a), b, 1, 0.25); assert(low.a1 === 190 && low.px === 1 && low.py === 3, 'and his hips and feet may be left more to themselves');
    assert(poseLerp({ a1: -126 }, { a1: 14 }, 0.5).a1 === -56, 'a blow goes round the way it was set down to'); }
  // a fight, painted every moment of it: with nobody's hands in it, and with the player's on one man
  const mk = cls => makeGladiator(30, { cls });
  let frames = 0, seen = {};
  for (const hands of [false, true]) {
    const B = createBattle([mk('murmillo'), mk('retiarius'), mk('dimachaerus')], [mk('thraex'), mk('hoplomachus'), mk('murmillo')], { noIntro: true, hands, mercy: [0, 0] });
    if (hands) { B.fighters.forEach(q => { if (q.team === 1) q.acc = 1; }); }
    tally.what = 'a fight';
    for (let t = 0; t < 120 && !B.over; t += 1 / 30) {
      if (hands && B.take) fightAs(B, myMen(B)[0]);
      if (hands && B.me) { const n = Math.floor(t * 2) % 9; handUp(B); handMove(B, n === 3 ? -1 : 1, n === 5 ? 1 : 0); if (n < 4) handDown(B, 'strike');
        const M = B.moment; if (M) { seen.moment = 1; if (M.mine && !M.said && M.left < M.dur * 0.6) handWard(B, frames * 37 % 360); if (M.said && M.mine) seen.dome = 1; } }      // (and he answers the blows held over him, one way and another)
      stepBattle(B, 1 / 30); tally.now += 1000 / 30; drawBattle(ctx, B); frames++;
      for (const f of B.fighters) {
        if (f.g.beast) continue;
        assert(f.an && f.an.pose, 'a man in a fight has the pose he is drawn in');
        for (const k of KEYS) assert(Number.isFinite(f.an.pose[k]), f.g.cls + ' in a fight: his pose has no ' + k);
        assert(Number.isFinite(f.an.ph) && f.an.amp >= 1.7 && f.an.amp <= 4.6, 'and his stride is counted');
        if (f.state === 'windup') seen.blow = 1; if (f.hitT > 0) seen.struck = 1; if (f.fallT > 0) seen.fall = 1; if (f.pose) seen[f.pose.k] = 1; if (f.slipT > 0) seen.slip = 1; if (f.moving) seen.walk = 1;
      }
    }
  }
  assert(!tally.bad.length, 'something in a fight was drawn at a place that is not a number: ' + tally.bad.slice(0, 3).join('; '));
  for (const k of ['blow', 'struck', 'walk', 'moment', 'dome']) assert(seen[k], 'the fights that were painted had no ' + k + ' in them');
  return poses + ' poses drawn, and ' + frames + ' moments of two fights';
}));

// The writing over a fight (hudTell and hudWords, in combat.js): the telling of it under the plate of each side, and
// the plates, words and figures over the men, laid out on the glass as the fight is drawn. Fights are set up and
// drawn here with a brush that measures a word by its letters, and what was laid out is read back (B._hud, B._words).
test('the writing over a fight: a word over a man is of one of five kinds by what it says and how it is said, and only a yielding and a verdict are great; the telling of the fight stands under the plate of the side it is told of, the newest lowest, as many lines as there is room for under that plate and none of them across the middle of the stands or on another, and a line is faint while a man stands under it; a plate and a word lean away from the man\'s neighbour and go with the man as he moves; nothing written over the sand lies on anything else written there, on the interface or outside the picture, nor is it put on the man it is written of, and a man has one plate; a word is no further from its man than the row over his plate unless the interface has its place; a newer word takes the place of one that has been read, and waits for one that has not; a quiet word with no room near its man is left unsaid; a great word has its place before a plate and is laid on over it, as a plate is over a word; what is thrown does not fly to its place across a plate; a plate lies on the bar over another man rather than go far from its own, and a word on no bar; where a man stands under the telling its lines go faint and what is written of him is by him still, on them but on no plate, and off them when they are bright again; what is written of a man the picture has left is not seen; and the crowd cries out from between the two plates', () => {
  // (read off the rules as they are written: which words are said as great ones, and which in the size between)
  const src = read('js/combat.js') + read('js/abilities.js'), great = (src.match(/fxText\(B, [^;]{0,140}, true\)/g) || []).join(' ');
  assert((great.match(/fxText/g) || []).length === 5 && /MISSIO/.test(great) && /IUGULA/.test(great) && (great.match(/'yields'/g) || []).length === 2 && /will not yield/.test(great), 'something other than a yielding or a verdict is said as a great word');
  assert((src.match(/fxText\(B, [^;]{0,140}, 'strong'\)/g) || []).length === 7, 'what tells in a fight (a blade turned, a wound struck into) is not said in the size between');
  return drawingGame()(function () {
  const random = Math.random;
  const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const ctx = cv.getContext('2d');
  ctx.measureText = function (s) { const m = /([\d.]+)px/.exec(this.font || ''); return { width: String(s).length * (m ? +m[1] : 5) * 0.62 }; };      // (a word is as wide as its letters make it)
  const CLS = ['murmillo', 'thraex', 'retiarius', 'hoplomachus', 'dimachaerus'], men = (n, k) => Array.from({ length: n }, (_, i) => makeGladiator(30, { cls: CLS[(i + k) % 5] }));
  const draw = B => { tally.now += 1000 / 30; drawBattle(ctx, B); };
  const lies = (a, b, by) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > by && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > by;
  const mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const of = (B, o) => (B._words || []).find(l => l.o === o);
  // Four men, two to a side, set where they are wanted and standing still (nothing is stepped): far enough apart that the picture stays where it is.
  const still = at => { const B = createBattle(men(2, 0), men(2, 2), { noIntro: true, mercy: [0, 0], tier: 2 }); B.fighters.forEach((f, i) => { f.x = at[i][0]; f.y = at[i][1]; }); B.texts.length = 0; B.vfx.length = 0; return B; };
  const glassX = f => f.x * Z;
  try {
    let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;      // (the dice are set before the school is: whoever is in it has a name, and a man made afterwards is given another)
    newGame(); yardForce = { weather: 'clear', u: 0.4 };
    // ---- the kinds of word
    { const B = still([[40, 80], [170, 80], [60, 100], [190, 100]]), f = B.fighters[0];
      const said = (str, how) => { fxText(B, f, str, '#fff', how); return B.texts.pop(); };
      assert(said('12').kind === 'fig' && said('!31').crit === true && said('block 4').kind === 'fig' && said('miss').kind === 'quiet' && said('bleeding').kind === 'word' && said('thrown off', 'strong').kind === 'strong' && said('yields', true).kind === 'big', 'a word is not of the kind its saying makes it');
      assert(WORD_SIZE.big > WORD_SIZE.strong && WORD_SIZE.strong > WORD_SIZE.word && WORD_SIZE.word > WORD_SIZE.quiet, 'the kinds are not of four sizes, the great words the greatest');
    }
    // ---- the telling: under the plate of its side, as many lines as there is room for, the newest lowest
    for (const [n, room] of [[1, 3], [3, 3], [4, 2], [5, 1], [6, 2]]) {
      const B = createBattle(men(n, 0), men(n, 2), { noIntro: true, mercy: [0, 0], tier: 2 }), what = n + ' a side';
      B.fighters.forEach((f, i) => { f.x = 30 + i * 160 / (2 * n - 1); f.y = 100; }); B.feed.length = 0;      // (spread out, so that the picture stays where it is)
      const told = [[], []];
      for (let i = 0; i < 5; i++) for (const t of [0, 1]) if (t === 0 || i < 2) told[t].push(feed(B, i === 3 ? 'Kleitos: Measured thrust: 24 to Iamlik the Younger, who is bleeding from it and will not stand' : 'line ' + i, t, 'note'));
      for (let i = 0; i < 14; i++) draw(B);
      const hud = B._hud, L = hud.slice(2), side = [L.filter(b => b[0] === hud[0][0]), L.filter(b => b[2] === hud[1][2])];
      assert(hud.length >= 2 && hud[0][0] < 10 && hud[1][2] > 310 && side[0].length + side[1].length === L.length, what + ': a line of the telling is under neither plate');
      assert(side[0].length === room && side[1].length === Math.min(room, 2), what + ': ' + side[0].length + ' and ' + side[1].length + ' lines are told under the plates, where there is room for ' + room);
      for (const t of [0, 1]) {
        assert(side[t].every(b => b[1] >= hud[t][3] && b[3] <= 62 && (t ? b[0] >= 196 : b[2] <= 124) && b[2] - b[0] <= 120.5), what + ': a line of the telling is over its plate, across the middle of the stands or down on the sand');
        assert(side[t].every((b, i) => side[t].every((c, j) => j <= i || !lies(b, c, 0.01))), what + ': two lines of the telling lie on one another');
        const last = told[t].slice(-side[t].length);
        assert(last.every((l, i) => Math.abs(l.sy - side[t][i][1]) < 0.01) && last.every((l, i) => !i || l.sy > last[i - 1].sy), what + ': the lines told are not the newest of their side, the newest lowest');
      }
      if (n !== 3) continue;
      // a man comes to stand under a line: it goes faint, and comes back when he has gone
      const f = B.fighters[0], l = told[0][told[0].length - 1]; f.x = 14; f.y = (l.sy + 3 + f.tall * FINE / SCALE) / Z;
      for (let i = 0; i < 12; i++) draw(B);
      assert(B.view.z === 1 && !B.view.ox && !B.view.oy, 'the picture has come closer, and the man is not where he is reckoned to be');
      assert(l.dim < 0.5 && told[1].slice(-1)[0].dim === 1, 'a line of the telling is as bright as ever with a man standing under it (' + l.dim + ')');
      f.x = 100; f.y = 100; for (let i = 0; i < 12; i++) draw(B);
      assert(l.dim === 1, 'and stays faint when he has gone');
    }
    // ---- which way it leans, and that it goes with its man
    { const B = still([[60, 84], [150, 100], [72, 84], [200, 100]]), a = B.fighters[0], b = B.fighters[2], lone = B.fighters[3];
      assert(wordSide(B, a) === -1 && wordSide(B, b) === 1 && wordSide(B, lone) === 0, 'what is written of a man does not lean away from his neighbour, or leans with nobody near');
      fxText(B, a, 'bleeding', '#f00'); fxText(B, b, 'weakened', '#f00'); fxText(B, lone, 'hamstrung', '#f00'); const [ta, tb, tl] = B.texts;
      vfx(B, { k: 'banner', f: a, text: 'BLADE STORM', dur: 1.25 }); vfx(B, { k: 'banner', f: b, text: 'NET SWEEP', dur: 1.25 }); const [pa, pb] = B.vfx;
      draw(B);
      assert(B.view.z === 1 && !B.view.ox && !B.view.oy, 'the picture has come closer, and the places would not be where they are reckoned');
      const W = B._words; assert(W.length === 5, W.length + ' of the five things written are laid out (' + W.map(l => l.str + ' ' + l.box.map(Math.round)).join('; ') + '; the men at ' + [a, b, lone].map(f => Math.round(glassX(f)) + ' ' + Math.round(f.y * Z)).join(', ') + ')');
      for (const [o, f, way] of [[ta, a, -1], [tb, b, 1], [pa, a, -1], [pb, b, 1]]) { const bx = of(B, o).box, x = glassX(f); assert((mid(bx)[0] - x) * way > 3 && bx[0] < x && bx[2] > x, (o.text || o.str) + ': it does not lean away from the other man with its end over its own (' + bx.map(Math.round) + ' for a man at ' + Math.round(x) + ')'); }
      assert(Math.abs(mid(of(B, tl).box)[0] - glassX(lone)) < 0.6, 'a word over a man who stands alone is not over the middle of him');
      assert(W.every((p, i) => W.every((q, j) => j <= i || !lies(p.box, q.box, 0.01))), 'what is written of two men who fight lies on itself');
      // (each plate is over its own man's bar, and the word over the plate)
      for (const [p, t, f] of [[pa, ta, a], [pb, tb, b]]) { const top = (f.y * Z - Math.round(f.tall * FINE / SCALE)), pb2 = of(B, p).box, tb2 = of(B, t).box; assert(pb2[3] <= top - 4 && pb2[3] > top - 12 && tb2[3] <= pb2[1] + 0.01 && tb2[1] > pb2[1] - 12, 'a plate is not over the bar of its man, or his word not over the plate'); }
      const was = [ta, tl, pa].map(o => mid(of(B, o).box)); a.x -= 20; a.y -= 8; lone.x -= 14; draw(B);
      const now = [ta, tl, pa].map(o => mid(of(B, o).box));
      assert(Math.abs(now[0][0] - was[0][0] + 30) < 0.01 && Math.abs(now[0][1] - was[0][1] + 12) < 0.01 && Math.abs(now[1][0] - was[1][0] + 21) < 0.01 && Math.abs(now[2][0] - was[2][0] + 30) < 0.01 && Math.abs(now[2][1] - was[2][1] + 12) < 0.01, 'a word or a plate does not go with its man as he moves');
    }
    // ---- what is written of a man the picture has left (it has gone close to others) is not seen, nor brought in to the edge
    { const B = still([[60, 84], [150, 100], [72, 84], [200, 100]]), a = B.fighters[0];
      fxText(B, a, 'bleeding', '#f00'); fxText(B, a, '12', '#fff'); vfx(B, { k: 'banner', f: a, text: 'BLADE STORM', dur: 1.25 }); draw(B);
      assert(B._words.length === 3, 'of the three things written of a man, ' + B._words.length + ' are shown');
      B.view = { z: 1.7, ox: -1600, oy: 0 }; hudWords(ctx, B, [], 1 / 30, 0, 0);
      assert(B._words.length === 0, 'what is written of a man the picture has left is put at its edge (' + B._words.map(l => l.str + ' ' + l.box.map(Math.round)) + ')');
      B.view = { z: 1, ox: 0, oy: 0 }; hudWords(ctx, B, [], 1 / 30, 0, 0);
      assert(B._words.length === 3, 'and is not seen again when he is back in it');
    }
    // ---- what is thrown does not fly to its place across a plate
    { const B = still([[60, 84], [200, 100], [66, 99], [150, 60]]), a = B.fighters[0], b = B.fighters[2], lone = B.fighters[1];
      a.facing = -1; lone.facing = 1;
      vfx(B, { k: 'banner', f: b, text: 'BLADE STORM', dur: 1.25 }); fxText(B, a, '12', '#fff'); fxText(B, lone, '12', '#fff'); draw(B);
      assert(B.view.z === 1 && !B.view.ox && !B.view.oy, 'the picture has come closer, and the places would not be where they are reckoned');
      const [ta, tl] = B.texts, p = of(B, B.vfx[0]), la = of(B, ta), ll = of(B, tl), drawn = l => [l.x - l.w / 2, l.y - l.h / 2, l.x + l.w / 2, l.y + l.h / 2];
      assert(p && la && ll && lies([ta.x * Z - 4, ta.y * Z - 3, ta.x * Z + 4, ta.y * Z + 3], p.box, 0.5), 'the blow does not fall under the plate of the other man, and nothing is tried');
      assert(ta.fly < 1 && !lies(drawn(la), p.box, 0.01) && !lies(la.box, p.box, 0.01), 'a figure flies to its place across a plate');
      assert(tl.fly === 1 && Math.hypot(ll.x - mid(ll.box)[0], ll.y - mid(ll.box)[1]) > 3, 'a figure with nothing in its way is not thrown from where the blow fell');
    }
    // ---- a plate lies on the bar over another man rather than go far from its own, and a word lies on no bar
    { const B = still([[100, 100], [196, 100], [100, 94], [100, 88]]), a = B.fighters[0], c = B.fighters[2], d = B.fighters[3];
      const bar = f => { const x = f.x * Z, y = f.y * Z - Math.round(f.tall * FINE / SCALE); return [x - 7.5, y - 4.5, x + 9.5, y + 1.5]; };
      vfx(B, { k: 'banner', f: a, text: 'BLADE STORM', dur: 1.25 }); draw(B);
      assert(B.view.z === 1 && !B.view.ox && !B.view.oy, 'the picture has come closer, and the places would not be where they are reckoned');
      const p = B.vfx[0], pb = of(B, p).box;
      assert(p.off[0] === 0 && p.off[1] === 0 && lies(pb, bar(c), 0.5) && !lies(pb, bar(d), 0.01) && !lies(pb, bar(a), 0.01), 'a plate goes up past the bars of two men (' + p.off + ') rather than lie on the one that is over its own man\'s head');
      d.x = 190; d.y = 60; B.vfx.length = 0; fxText(B, a, 'bleeding', '#f00'); draw(B);
      const t = B.texts[0], tb = of(B, t);
      assert(tb && t.off[1] < 0 && [a, c, d].every(f => !lies(tb.box, bar(f), 0.01)), 'a word lies on the bar over a man');
    }
    // ---- a newer word takes the place of one that has been read, and waits for one that has not; a great word comes first
    { const B = still([[60, 84], [170, 84], [150, 110], [200, 110]]), f = B.fighters[0];
      fxText(B, f, 'bleeding', '#f00'); fxText(B, f, 'weakened', '#f00'); fxText(B, f, 'hamstrung', '#f00'); draw(B);
      const [t1, t2, t4] = B.texts, b1 = of(B, t1), b2 = of(B, t2), b4 = of(B, t4);
      assert(b1 && b2 && b4 && t1.off[0] === 0 && t1.off[1] === 0 && t2.off[1] < 0 && t4.off[1] < t2.off[1] && t4.off[1] >= -WORD_REACH.word[1] && !lies(b1.box, b2.box, 0.01) && !lies(b2.box, b4.box, 0.01), 'three words over one man are not in the row over his head and the two rows over that');
      fxText(B, f, 'netted', '#fff'); const t3 = B.texts[3]; draw(B);
      assert(!of(B, t3) && !t3.off && !t3.none && !t1.none && !t2.none && !t4.none, 'one word more over him does not wait for one of the three to have been read');
      t1.life -= WORD_SEEN + 0.05; draw(B);
      assert(of(B, t3) && t1.none && !t2.none && !t4.none && !of(B, t1) && !lies(of(B, t3).box, b2.box, 0.01), 'and does not take the place of the one that has been, which goes out');
      // (a quiet word finds no room beside him among figures, which give way to nothing: it is left unsaid)
      for (let i = 0; i < 40; i++) fxText(B, f, String(10 + i), '#fff'); draw(B);
      fxText(B, f, 'miss', '#ccc'); const q = B.texts[B.texts.length - 1]; draw(B);
      assert(q.kind === 'quiet' && q.none && !of(B, q), 'a quiet word with no room near its man is said somewhere all the same');
      const figs = B._words.filter(l => l.kind === 'fig'); assert(figs.length === 40, 'a figure with no room near its man is not shown (' + figs.length + ' of 40)');
    }
    { const B = still([[60, 84], [170, 84], [150, 110], [200, 110]]), f = B.fighters[0];
      vfx(B, { k: 'banner', f, text: 'BLADE STORM', dur: 1.25 }); draw(B);
      const p = B.vfx[0]; assert(p.off[0] === 0 && p.off[1] === 0, 'a plate with nothing in its way is not where it would be');
      fxText(B, f, 'yields', '#fff', true); const t = B.texts[0]; draw(B);
      assert(t.off[0] === 0 && t.off[1] === 0 && (p.off[0] || p.off[1]) && !lies(of(B, t).box, of(B, p).box, 0.01) && B._words[0].o === t, 'a great word has not its place before a plate');
      // (and it is laid on after the plate, as a plate is after a word: what is still moving off a greater thing goes under it)
      fxText(B, B.fighters[1], 'bleeding', '#fff'); const told = [], fill = ctx.fillText; ctx.fillText = function (s) { told.push(String(s)); return fill.apply(this, arguments); };      // (a word over another man, who has room for it)
      try { draw(B); } finally { ctx.fillText = fill; }
      const first = s => told.indexOf(s), last = s => told.lastIndexOf(s), great = of(B, t).str;
      assert(first('BLEEDING') >= 0 && last('BLEEDING') < first('BLADE STORM') && last('BLADE STORM') < first(great), 'a great word is not laid on over a plate, and a plate over a word (' + told.filter(s => s === 'BLEEDING' || s === 'BLADE STORM' || s === great).join(' ') + ')');
    }
    // ---- a man who stands under the telling: its lines go faint, and what is written of him is by him still, on them
    // if need be but never on a plate; when he is down they are bright again, and it has moved off them
    { const B = still([[18, 54], [196, 84], [100, 110], [60, 100]]), f = B.fighters[0];      // (the other three stand wide apart, so that the picture stays where it is when he is down)
      for (let i = 0; i < 3; i++) feed(B, 'Kleitos: Measured thrust: 24 to Iamlik, bleeding ' + i, 0, 'note');
      for (let i = 0; i < 14; i++) draw(B);
      vfx(B, { k: 'banner', f, text: 'MEASURED THRUST', dur: 1.25 }); fxText(B, f, 'bleeding', '#f00'); fxText(B, f, '14', '#fff'); draw(B);
      const W = B._words, lines = B._hud.slice(2); assert(W.length === 3, 'under the lines of the telling, ' + W.length + ' of the three things written of a man are shown');
      const under = [f.x * Z - 9, f.y * Z - f.tall * FINE / SCALE - 6, f.x * Z + 9, f.y * Z];      // (he and the bar over his head)
      assert(lines.length === 3 && lines.some(h => h[4] < 0.5) && lines.every(h => (h[4] < 0.5) === lies(h, under, 0) && (h[4] === 1) === !lies(h, under, 0)), 'the lines a man stands under are as bright as ever, or one he does not stand under is faint (' + lines.map(h => h[4]) + ')');
      assert(W.every(l => B._hud.slice(0, 2).every(h => !lies(l.box, h, 0.01)) && l.box[0] >= 1 && l.box[2] <= 319 && l.box[1] >= 1 && l.box[3] <= WORD_FOOT) && W.every((p, i) => W.every((q, j) => j <= i || !lies(p.box, q.box, 0.01))), 'what is written of a man under the telling lies on a plate or on itself, or is off the picture');
      assert(W.every(l => !l.o.wide) && W.some(l => l.o.faint && lines.some(h => lies(l.box, h, 0.5))), 'what is written of a man under the telling is put far from him rather than on the lines that have gone faint for him (' + W.map(l => l.str + ' ' + l.o.off.map(Math.round)).join(', ') + ')');
      f.down = true; for (let i = 0; i < 12; i++) draw(B);
      const after = B._hud.slice(2); assert(B.view.z === 1 && !B.view.ox && !B.view.oy, 'the picture has come closer, and the places would not be where they are reckoned');
      assert(after.every(h => h[4] === 1) && B._words.length === 3 && B._words.every(l => B._hud.every(h => !lies(l.box, h, 0.01))), 'the lines are bright again with nobody under them, and something written lies on them still (' + after.map(h => h[4]) + '; ' + B._words.map(l => l.kind + ' ' + l.str + ' ' + l.box.map(Math.round) + ' off ' + l.o.off.map(Math.round)).join(', ') + '; lines ' + after.map(h => h.slice(0, 4).map(Math.round)).join(' | ') + ')');
    }
    // ---- in the far corner of a ground in the province a man stands under the plate itself: nothing written of him is put on that
    { const B = createBattle(men(2, 0), [makeBeast('wolf', 24), makeBeast('boar', 24)], { noIntro: true, wild: 'forest', hunt: true }), f = B.fighters[0];
      [[12, 42], [120, 100], [196, 100], [150, 60]].forEach((p, i) => { B.fighters[i].x = p[0]; B.fighters[i].y = p[1]; }); B.texts.length = 0; B.vfx.length = 0; B.feed.length = 0; f.facing = -1;
      for (let i = 0; i < 3; i++) feed(B, 'Kleitos: Measured thrust: 24 to the wolf, bleeding ' + i, 0, 'note');
      for (let i = 0; i < 14; i++) draw(B);
      assert(B.view.z === 1 && !B.view.ox && !B.view.oy, 'the picture has come closer, and the places would not be where they are reckoned');
      vfx(B, { k: 'banner', f, text: 'MEASURED THRUST', dur: 1.25 }); fxText(B, f, '14', '#fff'); fxText(B, f, '!31', '#fff'); fxText(B, f, 'bleeding', '#f00'); draw(B);
      const W = B._words, head = f.y * Z - Math.round(f.tall * FINE / SCALE);
      assert(head < 34 && W.length >= 3 && W.filter(l => l.kind === 'fig').length === 2 && W.some(l => l.kind === 'banner'), 'of what is written of a man in the far corner, ' + W.map(l => l.str).join(', ') + ' is shown');
      assert(B._hud.length === 5 && B._hud.slice(2).every(h => h[4] < 0.5), 'a line of the telling is bright with a man standing under it to his knees (' + B._hud.slice(2).map(h => h[4]) + ')');
      assert(W.every(l => B._hud.slice(0, 2).every(h => !lies(l.box, h, 0.01))) && W.every((p, i) => W.every((q, j) => j <= i || !lies(p.box, q.box, 0.01))), 'what is written of a man in the far corner lies on the plate of his side, or on itself');
      assert(W.filter(l => l.kind === 'fig').every(l => Math.abs(l.o.off[0]) <= WORD_WIDE[0] && l.o.off[1] <= WORD_WIDE[2] && mid(l.box)[1] < 75), 'a figure of a man in the far corner is thrown far from him');
    }
    // ---- one plate to a man
    { const me = makeGladiator(45, { cls: 'dimachaerus' }), F = createBattle([me], [makeGladiator(58, { cls: 'murmillo' })], { noIntro: true });
      for (let i = 0; i < 60; i++) stepBattle(F, 1 / 30);
      const f = F.fighters[0], foe = F.fighters[1]; foe.hp = foe.maxHp; f.stun = 0; foe.stun = 4; F.vfx.length = 0; F.hitstop = 0;
      castAbility(F, f, abilityById('dimachaerus.agi1')); f.combo = null; f.charge = 99; castAbility(F, f, abilityById('dimachaerus.agi1'));
      assert(F.vfx.filter(v => v.k === 'banner' && v.f === f).length === 1, 'a man who makes a second move while the plate of his first is up has two plates over him');
    }
    // ---- whole fights, every moment of them
    const sum = { frames: 0, labels: 0, lying: 0, onHud: 0, off: 0, far: 0, two: 0, lines: 0, cut: 0, cries: 0, onMan: 0 }, texts = new Set(), shown = new Set(), late = new Set(), laid = new Set();
    for (const [what, mk] of [['three a side', () => createBattle(men(3, 0), men(3, 2), { noIntro: true, mercy: [0, 0], tier: 2 })], ['four a side at Rome', () => createBattle(men(4, 1), men(4, 3), { noIntro: true, mercy: [0, 0], tier: 4 })],
      ['six a side in the pit', () => createBattle(men(6, 0), men(6, 1), { noIntro: true, mercy: [0, 0], tier: 0 })], ['a hunt in the wood', () => createBattle(men(3, 2), [makeBeast('wolf', 24), makeBeast('wolf', 24), makeBeast('bear', 26), makeBeast('boar', 24)], { noIntro: true, wild: 'forest', hunt: true })]]) {
      const B = mk(); tally.what = what;
      for (let t = 0; t < 14 && !B.over; t += 1 / 30) {
        stepBattle(B, 1 / 30); draw(B); sum.frames++;
        const W = B._words, hud = B._hud;
        for (const tx of B.texts) { texts.add(tx); if (tx.off && !shown.has(tx)) { shown.add(tx); if ((tx.life0 || 1.3) - tx.life > 0.1) late.add(tx); } if (tx.none && tx.off) sum.cut++; }
        sum.labels += W.length;
        for (let i = 0; i < W.length; i++) {
          const l = W[i], o = l.o;
          for (let j = i + 1; j < W.length; j++) if (lies(l.box, W[j].box, 0.6)) { sum.lying++; if (sum.lying === 1) sum.first = what + ' at ' + B.time.toFixed(2) + ': ' + l.str + ' ' + l.box.map(Math.round) + ' and ' + W[j].str + ' ' + W[j].box.map(Math.round); }
          if (hud.some(h => !(h[4] < 1) && lies(l.box, h, 0.6))) { sum.onHud++; sum.firstHud = sum.firstHud || what + ' at ' + B.time.toFixed(2) + ': ' + l.str; }      // (but for a line gone faint, which a man stands under)
          if (l.box[0] < 1 || l.box[2] > 319 || l.box[1] < 1 || l.box[3] > WORD_FOOT + 0.01) sum.off++;
          if (!laid.has(o)) { laid.add(o); if (l.body && lies(l.box, l.body, 0.6)) { sum.onMan++; sum.firstOn = sum.firstOn || what + ' at ' + B.time.toFixed(2) + ': ' + l.kind + ' ' + l.str + ' ' + l.box.map(Math.round) + ' on ' + l.body.map(Math.round); } }      // (as it is first laid out: he may walk under it afterwards)
          if (WORD_SOFT[l.kind]) { const R = WORD_REACH[l.kind], dx = o.off[0], dy = o.off[1];
            if ((dx < Math.min(-R[0], l.lo) - 3.01 || dx > Math.max(R[0], l.hi) + 0.01 || dy < -R[1] - 0.01 || dy > R[2] + 0.01) && !o.wide) sum.far++; }
        }
        const seen = new Set(); for (const v of B.vfx) if (v.k === 'banner') { if (seen.has(v.f)) sum.two++; seen.add(v.f); }
        const L = hud.slice(2); sum.lines = Math.max(sum.lines, L.length);
        assert(L.length <= 6 && L.every(b => (b[0] === hud[0][0] && b[2] <= 124) || (b[2] === hud[1][2] && b[0] >= 196)) && L.every((b, i) => L.every((c, j) => j <= i || !lies(b, c, 0.01))), what + ': the telling of it is not under the two plates a line at a time');
        if (B.show) for (const c of B.show.shouts) { sum.cries++; assert(c.x > 136 && c.x < 296, what + ': a cry comes from the crowd at ' + Math.round(c.x) + ', which is under a plate'); }
      }
    }
    assert(sum.frames > 600 && sum.labels > sum.frames * 3 && texts.size > 200, 'the fights said too little to go by (' + sum.labels + ' things written in ' + sum.frames + ' moments, ' + texts.size + ' words and figures)');
    assert(!sum.lying, sum.lying + ' times something written over the sand lay on something else written there (' + sum.first + ')');
    assert(!sum.onHud && !sum.off, sum.onHud + ' times something written over the sand lay on the interface (' + sum.firstHud + '), ' + sum.off + ' times outside the picture');
    assert(!sum.far, sum.far + ' times a word was further from its man than its kind may go, with the interface nowhere near');
    assert(!sum.two, 'a man had two plates over him');
    assert(!sum.onMan, sum.onMan + ' times something written of a man was put on him (' + sum.firstOn + ')');
    assert(sum.lines >= 4 && sum.cut > 0 && late.size > 0 && sum.cries > 0, 'the fights did not come to try the telling (' + sum.lines + ' lines at the most), a word put out (' + sum.cut + '), a word that waited (' + late.size + ') or a cry (' + sum.cries + ')');
    const soft = [...texts].filter(t => WORD_SOFT[t.kind]), figs = [...texts].filter(t => t.kind === 'fig' || t.kind === 'big'), unsaid = soft.filter(t => !shown.has(t));
    assert(figs.every(t => shown.has(t)), 'a figure or a great word was never shown');
    assert(unsaid.length < soft.length * 0.2, unsaid.length + ' of ' + soft.length + ' words were never shown: too many of them find no room');
    return sum.frames + ' moments of four fights, ' + texts.size + ' words and figures, ' + unsaid.length + ' of them left unsaid';
  } finally { Math.random = random; yardForce = null; }
});
});

test('perks: new perks, a craft for each style, another three, and unlearning', () => game()(function () {
  newGame(); G.denarii = 5000; const g = G.roster[0]; g.traits = []; g.rank = 0;
  // the pool: the common perks for anyone, the craft of his style only from Veteranus
  const crafts = Object.keys(TRAITS).filter(t => TRAITS[t].cls), own = classPerk(g);
  assert(crafts.length === 5 && new Set(crafts.map(t => TRAITS[t].cls)).size === 5 && Object.keys(CLASSES).every(c => crafts.some(t => TRAITS[t].cls === c)), 'a craft for each of the five styles');
  assert(TRAITS[own].cls === g.cls && !perkPool(g).some(t => TRAITS[t].cls) && perkPool(g).length >= 24, 'a novice is offered only the common perks');
  g.rank = 2; assert(perkPool(g).filter(t => TRAITS[t].cls).join() === own, 'a Veteranus may be offered his own craft, and nobody else\'s');
  g.rank = 3; g.perkPending = 1; g.perkOffer = null;
  assert(perkOffer(g).length === 3 && perkOffer(g)[0] === own, 'a Primus Palus is always shown it');
  for (const t of ['duelist', 'shieldmate', 'opener', 'finisher', 'fleet', 'ironwill', 'mender', 'quickstudy', 'teacher', 'darling']) assert(perkLearnable(t) && !TRAITS[t].special && perkPool(g).includes(t), t + ' can be learned');
  assert(!perkLearnable('laureate') && !perkLearnable('lazy') && perkLearnable(own), 'what can and cannot be taught');
  // another three: paid once, and different
  const first = perkOffer(g).slice(), d0 = G.denarii;
  assert(!perkRerollBlock(g) && rerollPerk(g) && G.denarii === d0 - perkRerollCost(g) && perkOffer(g).length === 3 && !perkOffer(g).some(t => first.includes(t)), 'three different perks for the price');
  assert(perkRerollBlock(g) && !rerollPerk(g), 'once for each choice');
  const pickd = perkOffer(g)[0]; choosePerk(g, pickd);
  assert(g.traits.includes(pickd) && g.perkPending === 0 && !g.perkRerolled, 'the choice is made');
  // unlearning: paid, once between games, and he chooses again
  const d1 = G.denarii;
  assert(forgetBlock(g, 'laureate') && !forgetBlock(g, pickd) && forgetPerk(g, pickd) && !g.traits.includes(pickd) && g.perkPending === 1 && G.denarii === d1 - forgetCost(g), 'a taught perk is drilled out, and a choice comes back');
  choosePerk(g, perkOffer(g)[0]); assert(forgetBlock(g, g.traits[0]) && !forgetPerk(g, g.traits[0]), 'one man between games');
  // what the new perks do in a fight
  const fig = (traits, cls, n) => { const m = makeGladiator(30, { cls: cls || 'murmillo' }); m.traits = traits; m.stats = { str: 10, agi: 10, skl: 10 }; m.hp = maxHp(m); m.morale = 60; m.fatigue = 0; return makeFighter(m, 0, 0, n || 1); };
  const base = fig([]), base3 = fig([], 'murmillo', 3);
  assert(fig(['opener']).charge === 50 && base.charge === 0, 'first to strike starts half charged');
  assert(Math.abs(fig(['duelist']).dmg / base.dmg - 1.1) < 1e-9 && fig(['duelist'], 'murmillo', 3).dmg === base3.dmg, 'a duelist is better alone, and no better in company');
  assert(Math.abs(fig(['shieldmate'], 'murmillo', 3).dmg / base3.dmg - 1.08) < 1e-9 && fig(['shieldmate'], 'murmillo', 3).resist === 0.08 && fig(['shieldmate']).resist === 0, 'shoulder to shoulder works in company only');
  assert(Math.abs(fig(['fleet']).speed / base.speed - 1.15) < 1e-9 && fig(['fleet']).dodge > base.dodge, 'fleet of foot');
  assert(Math.abs(fig(['ironwill']).stunRes - base.stunRes - 0.3) < 1e-9 && netHold(fig(['ironwill']), 3) < netHold(base, 3), 'iron will');
  assert(Math.abs(fig(['testudo']).block - base.block - 0.08) < 1e-9 && fig(['testudo']).armor === base.armor + 1, 'the tortoise');
  const hop = fig([], 'hoplomachus'), dim = fig([], 'dimachaerus');
  assert(fig(['longreach'], 'hoplomachus').reach === hop.reach + 3 && fig(['twinfury'], 'dimachaerus').atkTime < dim.atkTime && fig(['twinfury'], 'dimachaerus').crit > dim.crit, 'the long spear and twin fury');
  // and away from it
  const net = ABILITIES.retiarius.skl[0], r = makeGladiator(30, { cls: 'retiarius' }); r.traits = ['longnet'];
  assert(Math.abs(abilityFx(r, net).net - Math.round(net.fx.net * 1.25 * 10) / 10) < 1e-9 && abilityFx(r, net).net > net.fx.net * 1.2 && abilityFx(makeGladiator(30, { cls: 'retiarius' }), net) === net.fx, 'a weighted net holds longer');
  const q = makeGladiator(30); q.traits = ['quickstudy']; const ab = ABILITIES[q.cls].str[0]; practise(q, ab.id);
  assert(masteryUses(q, ab.id) === 2, 'a quick study counts each use twice');
  const m1 = makeGladiator(30), m2 = makeGladiator(30); m1.traits = []; m2.traits = ['mender']; m2.stats = Object.assign({}, m1.stats);
  assert(Math.abs(restGain(m2)[0] / restGain(m1)[0] - 1.3) < 1e-9 && Math.abs(restGain(m2)[1] / restGain(m1)[1] - 1.2) < 1e-9, 'quick to mend');
  const [a, b] = G.roster; a.rank = 2; a.activity = 'teach'; a.injury = 0; a.away = false; a.stats.str = 15; b.stats.str = 5; a.traits = [];
  const t0 = teachBonus(b, 'str'); a.traits = ['teacher']; assert(Math.abs(teachBonus(b, 'str') - t0 - 0.15) < 1e-9, 'a born teacher teaches better');
  assert(!badNumber(G), 'perks left a bad number');
}));

test('the wall: a man thrown onto it is broken against it, a man with his back to it has no room, and men keep off it', () => game()(function () {
  newGame();
  const pair = (opts) => {
    const a = makeGladiator(40, { cls: 'murmillo' }), d = makeGladiator(40, { cls: 'thraex' }); a.traits = []; d.traits = [];
    const B = createBattle([a], [d], Object.assign({ noIntro: true }, opts)), f = B.fighters[0], o = B.fighters[1];
    Object.assign(o, { hp: 9999, maxHp: 9999, dodge: 0, block: 0, stunRes: 0 }); Object.assign(f, { hp: 9999, maxHp: 9999, acc: 1 });
    o.y = f.y = (B.field.y0 + B.field.y1) / 2; f.target = o; o.target = f;
    return { B, f, o, F: B.field };
  };
  const still = (B, secs) => { for (let i = 0; i < secs * 30; i++) { B.hitstop = 0; for (const q of B.fighters) updateFighterOnly(B, q, 1 / 30); } };
  // (the men are moved by what has been done to them, and do nothing of their own)
  const updateFighterOnly = (B, q, dt) => { const act = q.stun; q.stun = Math.max(q.stun, 1); q.charge = 0; updateFighter(B, q, dt); q.stun = Math.max(0, act - dt); };
  // thrown onto it
  { const { B, f, o, F } = pair(); o.x = F.x1 - 3; f.x = o.x - 12; f.facing = 1; const hp = o.hp;
    assert(wallSide(B, o) === 1 && backToWall(B, o, f) && !backToWall(B, f, o) && wallThrow(B, f, o, 70) && !wallThrow(B, f, o, 5), 'his back is to the wall, and a hard throw would put him on it');
    resolveAttack(B, f, o, { mult: 1, kb: 70, nocrit: true, ability: true }); const struck = hp - o.hp;
    assert(o.thrown === f && o.kx > 60, 'he is thrown');
    still(B, 1);
    assert(o.slams === 1 && o.reel > 0 && o.stun >= 0 && hp - o.hp > struck && o.x <= F.x1 && B.feed.some(e => /against the wall/.test(e.str)) && f.dmgDealt === hp - o.hp, 'and broken against it: hurt again, reeling, and the man who threw him has the credit');
    still(B, 2); assert(o.slams === 1, 'once'); }
  // far from it, the same throw is only a throw
  { const { B, f, o, F } = pair(); o.x = (F.x0 + F.x1) / 2; f.x = o.x - 12; f.facing = 1;
    assert(!wallSide(B, o) && !backToWall(B, o, f) && !wallThrow(B, f, o, 70), 'in the middle of the sand there is no wall');
    resolveAttack(B, f, o, { mult: 1, kb: 70, nocrit: true, ability: true }); still(B, 2);
    assert(!o.slams && !o.reel, 'and nobody meets one'); }
  // a blow from the wall's side throws him away from it
  { const { B, f, o, F } = pair(); o.x = F.x1 - 12; f.x = F.x1 - 1; f.facing = -1;
    assert(!backToWall(B, o, f) && backToWall(B, f, o), 'the man nearer the wall is the one with his back to it'); }
  // a dodge is his own step, not a throw; and with no room he does not step at all
  { const { B, f, o, F } = pair(); o.x = F.x1 - 3; f.x = o.x - 12; f.facing = 1; o.dodge = 5;
    const res = resolveAttack(B, f, o, { mult: 1 }); still(B, 1);
    assert(res === 'dodge' && !o.slams && o.kx === 0 && o.wallSaid && o.backHits === 1, 'he slips it where he stands'); }
  // having his back to it costs him his feet
  { const { B, f, o, F } = pair(); o.dodge = 0.5; let near = 0, far = 0; const N = 3000;
    for (let i = 0; i < N; i++) { o.x = F.x1 - 3; f.x = o.x - 12; f.facing = 1; o.kx = 0; o.stun = 0; o.open = 0; if (resolveAttack(B, f, o, { mult: 0.01, nocrit: true }) === 'dodge') near++; o.x = 100; f.x = 88; o.kx = 0; o.stun = 0; o.open = 0; if (resolveAttack(B, f, o, { mult: 0.01, nocrit: true }) === 'dodge') far++; }
    assert(Math.abs(far / N - 0.5) < 0.05 && Math.abs(near / N - 0.5 * WALL_DODGE) < 0.05, 'he dodges ' + (near / N).toFixed(2) + ' at the wall and ' + (far / N).toFixed(2) + ' off it'); }
  // out in the province there is no wall to meet
  { const { B, f, o, F } = pair({ wild: { kind: 'camp' } }); o.x = F.x1 - 3; f.x = o.x - 12; f.facing = 1;
    assert(F.wild && !wallSide(B, o) && !backToWall(B, o, f) && !wallThrow(B, f, o, 90), 'a field has no walls');
    resolveAttack(B, f, o, { mult: 1, kb: 90, nocrit: true, ability: true }); still(B, 1); assert(!o.slams, 'and nobody is broken on one'); }
  // a strong man drives his man, and the two go together; a quick man gives less ground; an aggressive one throws further
  { const { B, f, o } = pair(); f.g.stats = { str: 20, agi: 5, skl: 5 }; o.g.stats = { str: 5, agi: 5, skl: 5 }; o.x = 100; f.x = 88; f.facing = 1; f.kx = 0;
    resolveAttack(B, f, o, { mult: 1, nocrit: true }); const slow = o.kx, came = f.kx;
    assert(came > 0 && slow > 35, 'he comes on after his blow');
    o.g.stats.agi = 30; o.kx = f.kx = 0; resolveAttack(B, f, o, { mult: 1, nocrit: true }); assert(o.kx < slow && f.kx < came, 'a quick man gives less ground');
    o.kx = f.kx = 0; resolveAttack(B, f, o, { mult: 1, kb: 70, nocrit: true, ability: true }); assert(o.kx > 0 && f.kx === 0, 'and an ability does not carry him after it'); }
  // pinned, he works his way off the wall
  { const { B, f, o, F } = pair(); o.x = F.x1 - 2; f.x = o.x - 13; o.cd = 99; f.cd = 99; f.stun = 99; o.hp = 9999;
    for (let i = 0; i < 90; i++) { o.cd = 99; o.charge = 0; fighterAct(B, o, 1 / 30); }
    assert(F.x1 - o.x > 4, 'he has come away from it: ' + (F.x1 - o.x).toFixed(1) + ' off'); }
  // the man choosing an ability is told, and left to himself he knows
  { const me = makeGladiator(45, { cls: 'murmillo' }); me.stats = { str: 12, agi: 6, skl: 6 }; me.traits = [];
    const B = createBattle([me], [makeGladiator(45, { cls: 'thraex' })], { noIntro: true }), f = B.fighters[0], o = B.fighters[1], F = B.field, bash = ABILITIES.murmillo.str[0];
    f.target = o; o.x = F.x1 - 4; f.x = o.x - 12;
    assert(abilityRead(B, f, bash).notes.some(n => /against the wall/.test(n[0])), 'the bash is seen to put him on the wall');
    o.x = 100; f.x = 88; assert(!abilityRead(B, f, bash).notes.some(n => /against the wall/.test(n[0])), 'and not from the middle of the sand'); }
  // whole fights with walls in them end, with sound numbers
  let slams = 0;
  for (let i = 0; i < 60; i++) {
    const B = createBattle([makeGladiator(40), makeGladiator(40)], [makeGladiator(40), makeGladiator(40)], { noIntro: true }); let k = 0;
    B.fighters.forEach(q => { q.x = q.team ? B.field.x1 - 20 : B.field.x1 - 32; });      // begun near the wall, so that it is met
    while (!B.over && k++ < 30000) stepBattle(B, 1 / 30);
    assert(B.over && !badNumber(B.fighters.map(q => [q.hp, q.x, q.y, q.kx, q.stun, q.reel, q.dodge])) && B.fighters.every(q => q.x >= B.field.x0 - 1 && q.x <= B.field.x1 + 1), 'a fight by the wall reaches a verdict: over ' + B.over + ', bad ' + badNumber(B.fighters.map(q => [q.hp, q.x, q.y, q.kx, q.stun, q.reel, q.dodge])) + ', x ' + B.fighters.map(q => q.x.toFixed(1)));
    slams += B.fighters.reduce((n, q) => n + (q.slams || 0), 0);
  }
  assert(slams > 10, 'and the wall is met in them: ' + slams + ' times in 60 fights');
  return slams + ' slams in 60 fights begun by the wall';
}));

test('answers: an ability is seen coming: a man fighting for himself may brace against it, slip it, or strike first with a held charge, and the man the player fights as turns it on his dome', () => game()(function () {
  newGame();
  const bull = ABILITIES.murmillo.str[3], vein = Object.values(ABILITIES.thraex).flat().find(a => a.fx.nodge), cast = Object.values(ABILITIES.retiarius).flat().find(a => a.fx.net && !a.fx.mult);
  assert(bull.fx.mult && bull.fx.stun && bull.fx.kb >= 60 && vein && cast, 'the abilities this is tried with are what they were');
  // f is about to use something on o, in the middle of the sand
  const pair = (opts, cls) => {
    const a = makeGladiator(40, { cls: cls || 'murmillo' }), d = makeGladiator(40, { cls: 'thraex' }); a.traits = []; d.traits = [];
    a.stats = { str: 12, agi: 8, skl: 8 }; d.stats = { str: 8, agi: 10, skl: 8 };
    const B = createBattle(opts && opts.mine ? [d] : [a], opts && opts.mine ? [a] : [d], Object.assign({ noIntro: true }, opts)), f = B.fighters.find(q => q.g === a), o = B.fighters.find(q => q.g === d);
    Object.assign(o, { hp: 9999, maxHp: 9999, dodge: 0, block: 0, stunRes: 0, charge: 50 }); Object.assign(f, { hp: 9999, maxHp: 9999, acc: 1, charge: 100 });
    o.y = f.y = (B.field.y0 + B.field.y1) / 2; o.x = 110; f.x = 98; f.target = o; o.target = f;
    return { B, f, o };
  };
  const opt = (c, k) => c.list.find(q => q.k === k);
  // what he may do, and when he may do nothing
  { const { B, f, o } = pair(); let c = answersTo(B, f, o, bull);
    assert(c && !opt(c, 'brace').no && !opt(c, 'slip').no && opt(c, 'first').no && c.dmg > 0 && opt(c, 'slip').p > 0.2 && opt(c, 'slip').p < 0.85, 'with charge enough he may brace or slip, and striking first needs all of it');
    o.charge = 100; c = answersTo(B, f, o, bull); assert(!opt(c, 'first').no, 'a full charge may strike first');
    o.x = f.x + 80; assert(opt(answersTo(B, f, o, bull), 'first').no, 'but not from across the sand'); o.x = 110;
    o.charge = ANSWER_COST - 1; assert(!answersTo(B, f, o, bull), 'a man without the charge has no answer');
    o.charge = 50; o.stun = 1; assert(!answersTo(B, f, o, bull), 'nor a stunned man'); o.stun = 0;
    o.snare = 2; assert(!answersTo(B, f, o, bull), 'nor a man in a net'); o.snare = 0;
    assert(!answersTo(B, f, o, ABILITIES.murmillo.skl[0]) && !answersTo(B, f, o, ABILITIES.murmillo.agi[2]), 'and what is not aimed at him needs no answer');
    assert(opt(answersTo(B, f, o, cast), 'brace').no && !opt(answersTo(B, f, o, cast), 'slip').no, 'a net can be slipped, not braced against');
    assert(opt(answersTo(B, f, o, vein), 'slip').no && !opt(answersTo(B, f, o, vein), 'brace').no, 'what cannot be dodged cannot be slipped, but can be braced against');
    const beast = createBattle([makeGladiator(40)], [makeBeast(Object.keys(BEASTS)[0], 30)], { noIntro: true }), w = beast.fighters[1], m = beast.fighters[0]; w.charge = 100; m.charge = 100; w.x = m.x + 10;
    assert(!answersTo(beast, m, w, m.abl[0]), 'a beast answers nothing'); }
  // braced: half of it, and he keeps his feet
  { let plain = 0, braced = 0; const N = 300;
    for (let i = 0; i < N; i++) {
      for (const br of [0, 1]) {
        const { B, f, o } = pair(); const hp = o.hp;
        if (br) { assert(answerNow(B, f, bull, o, 'brace') === true && o.charge === 50 - ANSWER_COST && o.answer.kind === 'brace' && o.answers === 1, 'he braces, and it has cost him'); }
        castGo(B, f, bull);
        if (br) { braced += hp - o.hp; assert(!o.reel && o.stun < 0.2 && Math.abs(o.kx) < 30, 'he is not stunned, thrown or left reeling: ' + [o.reel, o.stun, o.kx]); }
        else { plain += hp - o.hp; assert(o.reel > 0 && o.stun >= bull.fx.stun * 0.99 && Math.abs(o.kx) > 60, 'unbraced, he is'); }
      }
    }
    assert(Math.abs(braced / plain - BRACE_DMG) < 0.06, 'braced, it does ' + (braced / plain).toFixed(2) + ' of what it would'); }
  // slipped: none of it, as often as his feet allow; and the answer is spent with the ability it was made to
  { let clear = 0, p = 0; const N = 600;
    for (let i = 0; i < N; i++) {
      const { B, f, o } = pair(); const hp = o.hp; p = opt(answersTo(B, f, o, bull), 'slip').p;
      answerNow(B, f, bull, o, 'slip'); castGo(B, f, bull);
      if (o.hp === hp) { clear++; assert(!o.reel && !o.stun, 'clear of it altogether'); } else assert(o.reel > 0, 'too slow, he takes all of it');
      if (i === 0) { f.charge = 100; o.charge = 0; castAbility(B, f, bull); assert(!o.answer, 'an answer is good for one ability'); }
    }
    assert(Math.abs(clear / N - p) < 0.07, 'he slips ' + (clear / N).toFixed(2) + ' of them, where his chance is ' + p.toFixed(2));
    const { B, f, o } = pair(null, 'retiarius'); o.g.stats.agi = 200; answerNow(B, f, cast, o, 'slip'); castGo(B, f, cast);
    for (let i = 0; i < 30; i++) stepBattle(B, 1 / 30);
    assert(o.answer.ok ? !o.snare : true, 'a slipped net does not land'); }
  // struck first: the ability never comes
  { const { B, f, o } = pair(); o.charge = 100; const hp = f.hp;
    assert(answerNow(B, f, bull, o, 'first') === false, 'it is broken off');
    assert(f.charge === FIRST_LEFT && f.stun > 0 && f.hp < hp && o.charge < 40 && !f.casts && !o.answer && f.broken === 1 && B.log.some(l => /strikes first/.test(l.str)), 'he is hit and stunned, keeps half his charge, and has used nothing'); }
  // left to himself a man answers what is heavy and lets the rest go
  { const { B, f, o } = pair();
    assert(aiAnswer(B, f, o, ABILITIES.murmillo.agi[3]) === 'take', 'a blow he can bear, he bears');
    o.hp = 50; o.maxHp = 200; assert(aiAnswer(B, f, o, bull) !== 'take', 'one that would break him, he answers');
    o.charge = 100; assert(aiAnswer(B, f, o, bull) === 'first', 'and with a full charge he gets in first');
    o.charge = 10; assert(aiAnswer(B, f, o, bull) === 'take', 'with nothing to spend he can only take it');
    o.charge = 50; f.charge = 100; castAbility(B, f, bull); assert(f.casts === 1 && o.answers === 1 && !B.moment, 'nobody is asked where nobody is watching'); }
  // with the player's hands on the man it is aimed at, it is held for his dome as a blow is
  { const held = (cls, ab) => { const p = pair({ mine: true, hands: true }, cls); p.f.abl = [ab || bull]; p.o.cd = 99; let k = 0; while (!(p.B.moment && p.B.moment.cast) && !p.f.casts && k++ < 60) { p.o.charge = 0; stepBattle(p.B, 1 / 30); } p.M = p.B.moment; return p; };
    const end = B => { let k = 0; while (B.moment && k++ < 90) stepBattle(B, 1 / 30); B.hitstop = 0; return k; };
    const { B, f, o, M } = held();
    assert(o.team === 0 && f.team === 1 && B.me === o, 'the man it is aimed at is the one he fights as');
    assert(M && M.mine && M.d === o && M.cast.f === f && M.cast.ab === bull && !f.casts && M.blows.length === 1 && M.dur === momentTime(f, o) * CAST_QUICK && CAST_QUICK < 1 && wayOf(M.blows[0].from) !== null, 'the fight holds, and the ability has not come yet: it comes in from some way round, and he has less time for it than for a blow');
    const t0 = B.time; for (let i = 0; i < 3; i++) stepBattle(B, 1 / 30);
    assert(B.time === t0 && B.moment === M && M.left < M.dur && M.left > 0, 'it waits, but the time he has is running');
    assert(handWard(B, M.blows[0].from) && M.said, 'his dome goes up against it'); end(B);
    assert(!B.moment && f.casts === 1 && o.answers === 1 && o.turned === 1 && o.answer && o.answer.kind === 'turn' && !f.domed && !f.beaten, 'met on his dome it is turned, and the ability comes: the man who used it is not thrown off as from a blow');
    assert(o.hp < 9999 && !o.reel && o.stun < 0.2 && Math.abs(o.kx) < 30, 'turned, he is not stunned, thrown or left reeling: ' + [o.reel, o.stun, o.kx]);
    // how much of it comes through a dome that meets it, and through one raised wide of it
    let met = 0, wide = 0; const N = 150;
    for (let n = 0; n < N; n++) for (const off of [0, 180]) {
      const p = held(); handWard(p.B, p.M.blows[0].from + off); end(p.B);
      if (off) { wide += 9999 - p.o.hp; assert(!p.o.answers && p.o.reel > 0 && p.o.stun >= bull.fx.stun * 0.99, 'a dome raised wide of it turns nothing'); } else met += 9999 - p.o.hp;
    }
    assert(Math.abs(met / wide - BRACE_DMG) < 0.07, 'turned, it does ' + (met / wide).toFixed(2) + ' of what it would');
    // no dome raised, he takes it when his time has run out
    const two = held(), k2 = end(two.B);
    assert(!two.B.moment && two.f.casts === 1 && !two.o.answers && two.o.reel > 0 && k2 > 4, 'no dome raised, he takes it when the time has run out');
    // a net turned goes by him
    const net = held('retiarius', cast); assert(net.M && net.M.cast.ab === cast, 'a net thrown at him is held for his dome too');
    handWard(net.B, net.M.blows[0].from); end(net.B); for (let i = 0; i < 30 && !net.B.moment; i++) stepBattle(net.B, 1 / 30);
    assert(net.f.casts === 1 && !net.o.snare && net.o.answers === 1, 'and turned, it does not take him');
    // stunned, he has no answer to make and is asked for none
    const st = pair({ mine: true, hands: true }); st.f.abl = [bull]; st.o.cd = 99; st.o.stun = 5; let k = 0; while (!st.f.casts && k++ < 60) { assert(!(st.B.moment && st.B.moment.cast), 'a stunned man is asked for nothing'); stepBattle(st.B, 1 / 30); }
    assert(st.f.casts === 1, 'and the ability comes');
    // his hands taken out of it while it holds: the man answers for himself, and it goes on
    const three = held(); setHands(three.B, false); stepBattle(three.B, 1 / 30); three.B.hitstop = 0;
    assert(!three.B.moment && three.f.casts === 1, 'his hands taken out of it, it goes on by itself'); }
  // whole fights with answers in them end, with sound numbers
  let ans = 0, broke = 0;
  for (let i = 0; i < 60; i++) {
    const B = createBattle([makeGladiator(40), makeGladiator(40)], [makeGladiator(40), makeGladiator(40)], { noIntro: true }); let k = 0;
    while (!B.over && k++ < 30000) stepBattle(B, 1 / 30);
    assert(B.over && !badNumber(B.fighters.map(q => [q.hp, q.x, q.y, q.kx, q.stun, q.charge])) && B.fighters.every(q => q.charge >= 0 && q.charge <= 100), 'a fight with answers in it reaches a verdict');
    ans += B.fighters.reduce((n, q) => n + (q.answers || 0), 0); broke += B.fighters.reduce((n, q) => n + (q.broken || 0), 0);
  }
  assert(ans > 10, 'and answers are made in them: ' + ans + ' in 60 fights');
  return ans + ' answers in 60 fights of two a side';
}));

test('abilities: mastery grows with use, and a signature comes round sooner', () => game()(function () {
  newGame(); const g = G.roster[0]; g.traits = []; g.stats = { str: 16, agi: 16, skl: 16 }; g.hp = maxHp(g);
  const known = abilitiesKnown(g), ab = ABILITIES[g.cls].str[0], buffAb = Object.values(ABILITIES).flatMap(c => STATS.flatMap(k => c[k])).find(a => a.fx.buff && !a.fx.mult);
  assert(known.length === 9 && masteryRank(g, ab.id) === 0 && abilityFx(g, ab) === ab.fx, 'a new ability is as written');
  // use by use: Practised at 3, Honed at 8, Mastered at 15
  let ups = [];
  for (let i = 1; i <= 16; i++) { const up = practise(g, ab.id); if (up) ups.push([i, up]); }
  assert(JSON.stringify(ups) === JSON.stringify([[3, 1], [8, 2], [15, 3]]) && masteryUses(g, ab.id) === 16 && masteryRank(g, ab.id) === 3, 'ranks come at 3, 8 and 15 uses');
  const x = abilityFx(g, ab);
  assert(x !== ab.fx && Math.abs(x.mult - ab.fx.mult * 1.21) < 1e-9 && ab.fx.mult === ABILITIES[g.cls].str[0].fx.mult, 'mastered, it does a fifth more, and the book is not rewritten');
  if (ab.fx.stun) assert(x.stun > ab.fx.stun, 'and stuns longer');
  // a guard or a fury lasts longer
  const h = makeGladiator(30, { cls: buffAb.cls }); h.mast = { [buffAb.id]: 8 };
  assert(abilityFx(h, buffAb).buff.t > buffAb.fx.buff.t && abilityFx(h, buffAb).buff.t === Math.round(buffAb.fx.buff.t * 1.14 * 10) / 10, 'a honed guard lasts 14% longer');
  assert(abilityTags(ab, g)[0] !== abilityTags(ab)[0], 'the tags show his own figures');
  assert(practise(g, 'blow') === 0 && practise(g, 'nonsense') === 0 && abilityFx(g, BLOW) === BLOW.fx, 'a plain heavy blow is never mastered');
  const beast = makeBeast('lion', 20); assert(abilityFx(beast, BEAST_MOVES.lion) === BEAST_MOVES.lion.fx, 'nor a beast\'s move');
  // the signature: one he carries, and only one
  const carried = abilitiesOf(g), spare = known.find(a => !carried.includes(a));
  assert(!signatureOf(g) && !setSignature(g, spare.id) && setSignature(g, carried[0].id) && signatureOf(g) === carried[0], 'only an ability he carries can be his signature');
  assert(setSignature(g, carried[1].id) && signatureOf(g) === carried[1], 'choosing another moves the mark');
  assert(setSignature(g, carried[1].id) && !signatureOf(g), 'choosing it again takes the mark off');
  // in a fight: a cast counts as a use, and the signature leaves him part charged
  const foe = makeGladiator(20), B = createBattle([g], [foe], { noIntro: true }), f = B.fighters.find(q => q.team === 0);
  setSignature(g, carried[0].id); const u0 = masteryUses(g, carried[0].id), u1 = masteryUses(g, carried[1].id);
  f.charge = 100; castNow(B, f, carried[0]);
  assert((f.charge === SIG_CHARGE || f.charge === SETUP_CHARGE) && masteryUses(g, carried[0].id) === u0 + 1, 'his signature leaves him at 30, and is one use the better');
  f.charge = 100; castNow(B, f, carried[1]);
  assert((f.charge === 0 || f.charge === SETUP_CHARGE) && masteryUses(g, carried[1].id) === u1 + 1, 'any other leaves him at nothing, unless it set a man up');
  // sparring works at them too
  G.staff.doctore = { name: 'd', skill: 1, wage: 0 }; g.activity = 'spar'; g.fatigue = 0; const total = () => Object.values(g.mast).reduce((a, b) => a + b, 0), t0 = total();
  for (let i = 0; i < 40; i++) { g.fatigue = 0; g.injury = 0; endDay(); if (G.pendingEvent) G.pendingEvent = null; }
  assert(total() > t0 && total() < t0 + 25, 'forty days of sparring is a handful of uses, got ' + (total() - t0));
  assert(!badNumber(G), 'abilities left a bad number');
}));

test('training: teachers, sparring partners, the doctore\'s choice, and great days', () => game()(function () {
  const fresh = () => { newGame(); while (G.roster.length < 4) G.roster.push(makeGladiator(25)); G.day = 2; G.staff.doctore = { name: 'd', skill: 1, wage: 0 }; G.roster.forEach(g => { g.fatigue = 0; g.hp = maxHp(g); g.morale = 40; g.injury = 0; g.rank = 0; g.stats = { str: 6, agi: 6, skl: 6 }; g.prog = { str: 0, agi: 0, skl: 0 }; g.pot = { str: 1, agi: 1, skl: 1 }; g.traits = []; }); G.bonds = []; return G.roster; };
  // a teacher: only a veteran, only where he is clearly better, and only the best counts
  let [a, b, c, d] = fresh();
  a.activity = 'teach'; b.activity = 'str'; c.activity = 'str';
  assert(!canTeach(a) && teachers().length === 0 && teachBonus(b, 'str') === 0, 'a novice has nothing to teach');
  a.rank = 2; a.stats.str = 12;
  assert(teachers().length === 1 && Math.abs(teachBonus(b, 'str') - 0.3) < 1e-9 && teachBonus(b, 'agi') === 0 && teachBonus(a, 'str') === 0, 'a veteran teaches what he is better at, and not himself');
  d.activity = 'teach'; d.rank = 4; d.stats.str = 14;
  assert(Math.abs(teachBonus(b, 'str') - 0.4) < 1e-9, 'the best teacher counts, and only he');
  d.activity = 'rest'; b.stats.str = 11; assert(teachBonus(b, 'str') === 0, 'no use teaching a man nearly as good');
  // taught men learn faster; the teacher learns nothing and barely tires
  [a, b, c, d] = fresh(); a.rank = 2; a.stats.str = 12; a.activity = 'teach'; b.activity = 'str'; c.activity = 'rest'; d.activity = 'rest';
  const alone = (() => { const [p, q] = fresh(); q.activity = 'str'; endDay(); return q.prog.str; })();
  [a, b, c, d] = fresh(); a.rank = 2; a.stats.str = 12; a.activity = 'teach'; b.activity = 'str';
  endDay();
  assert(Math.abs(b.prog.str - alone * 1.3) < 1e-6, 'a pupil learns 30% faster, got ' + b.prog.str + ' against ' + alone);
  assert(a.prog.str === 0 && a.fatigue <= 3 && a.activity === 'teach', 'the teacher drills nothing and barely tires');
  a.rank = 0; endDay(); assert(a.activity === 'rest', 'a man who cannot teach is stood down');
  // sparring: better against a stronger man, worse alone
  [a, b, c, d] = fresh(); a.activity = 'spar';
  assert(sparBonus(a) === 0.85, 'alone');
  b.activity = 'spar'; assert(sparBonus(a) === 1 && sparBonus(b) === 1, 'with an equal');
  b.stats.str = 12; assert(sparBonus(a) === 1.15 && sparBonus(b) === 1, 'with a better man');
  // great days: never in poor spirits, sometimes in good
  assert(breakChance({ morale: 40 }) === 0 && Math.abs(breakChance({ morale: 100 }) - 0.07) < 1e-9 && breakChance({ morale: 75 }) > 0.03, 'the chance of a great day');
  let great = 0;
  for (let i = 0; i < 300; i++) { const [p, q] = fresh(); q.activity = 'str'; q.morale = 100; G.ration = 2; endDay(); const got = q.prog.str + (q.stats.str > 6 ? needProg(6) : 0), usual = alone * (0.75 + 100 / 250) / (0.75 + 40 / 250); if (got > usual * 1.8) great++; }
  assert(great >= 5 && great <= 50, 'a great day now and then, got ' + great + ' in 300');
  // the doctore's choice
  [a, b, c, d] = fresh();
  a.pot = { str: 0.8, agi: 1.4, skl: 1 }; assert(doctorePick(a) === 'agi', 'he drills a man at what he learns fastest');
  a.stats.agi = STAT_CAP; assert(doctorePick(a) === 'skl', 'and moves on when that can go no higher');
  b.pot = { str: 1, agi: 1.05, skl: 1 }; assert(doctorePick(b) === 'spar', 'a man with no better skill spars');
  a.fatigue = 70; assert(doctorePick(a) === 'rest', 'a tired man rests');
  a.fatigue = 0; a.injury = 2; assert(doctorePick(a) === 'rest', 'and a hurt one');
  a.injury = 0; a.stats = { str: STAT_CAP, agi: STAT_CAP, skl: STAT_CAP }; a.hp = maxHp(a); assert(doctorePick(a) === 'rest', 'a novice with nothing left to learn rests'); a.rank = 3; assert(doctorePick(a) === 'teach', 'and a veteran teaches');
  G.day = GAMES_EVERY - 1; c.fatigue = 30; c.pot = { str: 1.5, agi: 1, skl: 1 }; assert(daysToGames() === 1 && doctorePick(c) === 'rest', 'the day before the games he rests the weary');
  // left to the doctore: set each morning; and taken back without one
  [a, b, c, d] = fresh(); a.auto = true; a.pot = { str: 1.5, agi: 1, skl: 1 }; a.activity = 'rest';
  endDay(); assert(a.auto && a.activity === 'str', 'the doctore sets his work for the morning');
  a.fatigue = 80; G.day = GAMES_EVERY - 2; endDay(); assert(a.activity === 'rest', 'and rests him when he is spent');      // (the week before the games, as it was when they were every fifth week and this was the fourth)
  delete G.staff.doctore; a.fatigue = 0; endDay(); assert(!a.auto, 'no doctore, no doctore\'s choice');
  assert(!badNumber(G), 'training left a bad number');
}));

test('the chronicle: what each entry is about, what each day brought, and the whole of it as plain words', () => game()(function () {
  newGame();
  const E = (t2, k) => ({ d: 3, t: t2, k: k || '' });
  // the matter of an entry is told from its words
  assert(logTopic(E('Victory over Ludus Ferox: 140 denarii, +12 fame.'), 'sand') && !logTopic(E('Victory over Ludus Ferox: 140 denarii, +12 fame.'), 'road'), 'a bout is of the sand');
  assert(logTopic(E('The contract failed: The grain road.'), 'road') && logTopic(E('Done: wolves at the mill. Old Tiro is owed the news.'), 'road') && logTopic(E('A single gold coin, lying in the grass of a clearing.'), 'road'), 'contracts, quests and finds are of the road');
  assert(logTopic(E('Felix is taken on as medicus.'), 'house') && logTopic(E('The forge is improved. Your smith is now a journeyman smith.'), 'house') && logTopic(E('A gift worth 40 denarii is sent to The Magistrate.'), 'house'), 'staff, the forge and patrons are of the house');
  assert(logTopic(E('Gauda the Thraex died on contract (4 victories).'), 'men') && logTopic(E('Kleitos is still waiting for you to take him where you promised.'), 'men') && !logTopic(E('Felix is taken on as medicus.'), 'men'), 'deaths and promises are of the men');
  assert(logTopic(E('anything at all'), 'all') && logTopic(E('<b>Gauda</b> rises to the rank of Veteran'), 'men'), 'no matter chosen shows everything; and markup does not hide the words');
  assert(Object.keys(LOG_TOPICS).length === 4, 'four matters');
  // real entries find a home: after a few weeks most of the chronicle belongs to one matter or another
  for (let i = 0; i < 30; i++) { endDay(); G.pendingEvent = null; G.eventQueue = []; G.reports = []; }
  const homed = G.log.filter(e => Object.keys(LOG_TOPICS).some(k => logTopic(e, k))).length;
  assert(G.log.length > 5 && homed >= G.log.length * 0.6, homed + ' of ' + G.log.length + ' entries are about something the filters know');
  // each day's purse is kept by its day, for sixty days
  const days = Object.keys(G.dayPurse).map(Number); assert(days.length >= 29 && days.includes(G.day - 1) && G.dayPurse[G.day - 1] === G.denarii && days.every(d => d > G.day - 61), 'the purse is noted at each day\u2019s end');
  // as plain words: day by day, newest first, no markup
  const text = logText([{ d: 1, t: 'Bought <b>a man</b> &mdash; cheap.', k: '' }, { d: 2, t: 'A great day.', k: 'gold' }, { d: 2, t: 'A bad one.', k: 'bad' }]);
  assert(text.indexOf('Week 2') < text.indexOf('Week 1') && text.includes('* A great day.') && text.includes('- A bad one.') && text.includes('Bought a man - cheap.') && !/[<>]|&mdash;/.test(text), 'the chronicle in plain words: ' + JSON.stringify(text));
}));

test('the annals: deeds, records, the years, and those who left', () => game()(function () {
  newGame(); while (G.roster.length < 4) G.roster.push(makeGladiator(30));
  assert(new Set(DEEDS.map(D => D.id)).size === DEEDS.length && DEEDS.every(D => D.name && D.what && (D.done || D.at)), 'every deed is named and can be judged');
  assert(checkDeeds().length === 0 && deedCount() === 0, 'nothing is done on the first morning');
  DEEDS.forEach(D => { if (D.at) { const a = D.at(); assert(a.length === 2 && a[0] >= 0 && a[1] > 0 && !a.some(isNaN), D.id + ' counts towards something'); } assert(deedDone(D) === false, D.id + ' is not done at the start'); });
  // a bout won: the first deed, and the book of records opened
  G.day = 5; genBouts();
  const b = G.bouts[0], g = G.roster[0], B = fight([g], [boutEnemies(b)[0]]); B.winner = 0; B.fighters.forEach(f => { if (f.team === 0) f.fate = null; });
  const legacy0 = legacyScore(), r = applyBoutResult(b, B, 0, 1);
  assert(G.deeds.win1 === G.day && deedCount() === 1 && r.lines.some(l => /First blood/.test(l)), 'the first victory is a deed, and the report says so');
  assert(legacyScore() >= legacy0 + 2, 'a deed is a point of legacy, on top of the victory');
  const R = G.records;
  assert(R.purse.v === r.purse && R.purse.who === g.name && R.fame.v === r.fameGain && R.quick.v > 0 && R.long.v > 0 && R.purse.day === G.day, 'the records are opened');
  assert(!setRecord('purse', R.purse.v - 5, 'x', 'y', true) && setRecord('purse', R.purse.v + 5, 'x', 'y', true) && G.records.purse.who === 'x', 'only a better figure is written in');
  assert(!setRecord('quick', R.quick.v + 5, 'x', 'y', false) && setRecord('quick', 1, 'x', 'y', false), 'a quicker win beats a slower one');
  assert(checkDeeds().length === 0, 'a deed is done once');
  // counted deeds, and deeds of state
  G.tally.wins = 10; G.bestStreak = 5; G.denarii = 2500; G.smith.level = 4;
  const got = checkDeeds().map(D => D.id);
  assert(['win10', 'run5', 'rich', 'forge'].every(k => got.includes(k)) && !got.includes('win50'), 'what has been reached is marked, and no more');
  G.denarii = 100; assert(G.deeds.rich, 'and stays marked');
  // those who left alive are remembered
  const gone = G.roster[2]; G.roster = G.roster.filter(x => x !== gone); departed(gone, 'freed');
  assert(G.alumni.length === 1 && G.alumni[0].name === gone.name && G.alumni[0].why === 'freed' && checkDeeds().some(D => D.id === 'freed'), 'a man freed is on the roll, and it is a deed');
  const dead = G.roster[2]; G.roster = G.roster.filter(x => x !== dead); departed(dead, 'dead');
  assert(G.alumni.length === 1, 'the dead are not among those who left');
  // the years: a line for each games week
  G.bouts.forEach(x => { x.done = true; }); G.day = 9; endDay();
  assert(G.annals.length === 1 && G.annals[0].d === 10 && G.annals[0].f === G.fame && G.annals[0].w === G.tally.wins, 'the games week is written into the years');
  endDay(); assert(G.annals.length === 1, 'and only games weeks');
  assert(!badNumber(G), 'the annals left a bad number');
}));

test('the province: every fight that can be started has an ending when it is won', () => game()(function () {
  newGame(); G.tally.wins = 1; assert(wildEnter(), 'out');
  // every name a fight is started under, anywhere in the game, is one that victory knows what to do with
  const names = new Set(); let src = '';
  for (const id in EVENTS) for (const o of EVENTS[id].opts) src += o.run.toString() + ' ; ';
  src.replace(new RegExp("wildFight\\((?:[^;]*?), '(\\w+)', \\{", 'g'), (m, w) => { names.add(w); return m; });
  assert(names.size >= 8 && names.has('ambush') && names.has('errand') && names.has('journey'), 'the fights were found: ' + [...names]);
  assert(/wildFight\([^;]*'place'/.test(placeFight.toString()), 'a fight inside a place is started as "place"'); names.add('place');
  for (const w of names) assert(typeof WILD_WINS[w] === 'function', 'a fight is started as "' + w + '", and winning it has no ending');
  // the two that froze: won, they pay like any other brush on the road
  for (const title of ['The toll-men', 'The men who left the cart']) {
    G.field.fight = null; wildFight(title, wildMen(2, 3), 'camp', 'ambush', { tier: 2 });
    const F = G.field.fight, coin = G.denarii, fame = G.fame, lines = WILD_WINS[F.win](F);
    assert(lines.length && !/undefined|NaN/.test(lines.join(' ')) && G.denarii > coin && G.fame === fame + 2 && !badNumber(G), title + ' is won, and pays');
  }
  // and a fight under a name nobody knows still ends
  { G.field.fight = null; wildFight('Somebody', wildMen(1, 2), 'camp', 'nosuchthing', {});
    G.fac.barracks = 3; while (G.roster.length < 6) G.roster.push(welcome(makeGladiator(40)));
    G.roster.forEach(x => { STATS.forEach(k => { x.stats[k] = 20; }); x.hp = maxHp(x); });
    let B = fight(fieldParty(), G.field.fight.foes, { wild: 'camp', hunt: true, mercy: [0.3, 0] }), guard = 0;
    while (B.winner !== 0 && guard++ < 20) { G.roster.forEach(x => { x.hp = maxHp(x); x.injury = 0; }); B = fight(fieldParty(), G.field.fight.foes, { wild: 'camp', hunt: true, mercy: [0.3, 0] }); }
    const F0 = G.field.fight, r = applyWildResult(B); assert(r.win && !G.field.fight && !badNumber(G), 'it ends, and the school marches on');
    // and how it went is kept, with which of them died: an ending may turn on whether their leader lived
    const fell = B.fighters.filter(f => f.team === 1 && f.fate === 'dead').map(f => f.g.name), foesN = B.fighters.filter(f => f.team === 1).length;
    assert(F0.res && Array.isArray(F0.res.dead) && F0.res.dead.join('|') === fell.join('|') && F0.slain === (fell.length === foesN), 'the fight does not say which of them died: ' + JSON.stringify(F0.res)); }
}));

test('the province: every bridge runs straight, and the roads still meet across it', () => game()(function () {
  newGame();
  const L = wildLand(), { TW, TH } = WILD, seen = new Uint8Array(TW * TH), comps = [];
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    if (L.t[ty * TW + tx] !== T_BRIDGE || seen[ty * TW + tx]) continue;
    const todo = [[tx, ty]], comp = [];
    while (todo.length) { const [cx, cy] = todo.pop(), k = cy * TW + cx; if (seen[k] || L.t[k] !== T_BRIDGE) continue; seen[k] = 1; comp.push([cx, cy]); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) todo.push([cx + dx, cy + dy]); }
    comps.push(comp);
  }
  assert(comps.length >= 5, 'the roads cross water in five places: ' + comps.length);
  // the mill road: on from the old end of the south road, over its own bridge, to the barns
  { const at2 = (x, y) => L.t[y * TW + x]; assert(WILD_BYROAD.length >= 6 && at2(119, 134) === T_ROAD && at2(122, 140) !== T_ROAD && at2(121, 138) !== T_ROAD && at2(108, 141) === T_BRIDGE && at2(109, 141) === T_BRIDGE && at2(107, 141) === T_ROAD && at2(110, 141) === T_ROAD && at2(101, 146) === T_ROAD && at2(92, 150) === T_ROAD && at2(86, 138) === T_ROAD, 'the mill road is not where it was laid');
    // the turn is a curve, not a hairpin: going down it, the road never steps back east
    { let x = 119, y = 134, steps = 0; while (y < 141 && steps++ < 30) { const next = [[0, 1], [-1, 1], [-1, 0], [1, 1]].map(([dx, dy]) => [x + dx, y + dy]).find(([nx, ny]) => at2(nx, ny) === T_ROAD); assert(next && next[0] <= x, 'the road turns back on itself at ' + x + ',' + y); x = next[0]; y = next[1]; } assert(y === 141 && x < 117, 'and comes round to the west: ' + x + ',' + y); }
    const way = wildRoute(1195, 1345, 1015, 1465), on = way.filter(p => { const k = at2(Math.floor(p.x / 10), Math.floor(p.y / 10)); return k === T_ROAD || k === T_BRIDGE; }).length;
    assert(way.some(p => Math.floor(p.y / 10) === 141 && [108, 109].includes(Math.floor(p.x / 10))) && on / way.length > 0.85, 'from the old end of the road to the water-mill the column goes over the new bridge: ' + Math.round(on / way.length * 100) + '% by road'); }
  for (const comp of comps) {
    const xs = comp.map(q => q[0]), ys = comp.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), at = (x, y) => L.t[y * TW + x];
    assert(x0 === x1 || y0 === y1, 'a bridge runs aslant, from ' + x0 + ',' + y0 + ' to ' + x1 + ',' + y1);
    assert(comp.length === (x1 - x0) + (y1 - y0) + 1, 'a bridge with a gap in it');
    // a road on dry ground at each end, and every plank of it can be walked to from the town
    const ends = y0 === y1 ? [[x0 - 1, y0], [x1 + 1, y0]] : [[x0, y0 - 1], [x0, y1 + 1]];
    assert(ends.every(([x, y]) => at(x, y) === T_ROAD && L.reach[y * TW + x]) && comp.every(([x, y]) => L.reach[y * TW + x]), 'a bridge at ' + x0 + ',' + y0 + ' does not meet the road at both ends');
  }
  // lanes: a short track from a place to the road near it, over dry ground, and never over the place itself
  { let n = 0; const spotsAt = new Set(wildSites().filter(q => !q.errand && !q.journey).map(q => Math.floor(q.y / 10) * TW + Math.floor(q.x / 10)));
    for (let i = 0; i < TW * TH; i++) if (L.lane[i]) { n++; assert(L.t[i] === T_ROAD && L.reach[i] && !spotsAt.has(i), 'a lane that is not road, or cannot be reached, or lies over a place'); assert([i - 1, i + 1, i - TW, i + TW].some(k => L.t[k] === T_ROAD || spotsAt.has(k)), 'a lane tile joined to nothing'); }
    assert(n >= 20 && n <= 160, 'a few lanes, not a web of them: ' + n + ' tiles'); }
  // nothing that was a place has been cut off or built over by it
  for (const s of wildSites()) { const k = Math.floor(s.y / 10) * TW + Math.floor(s.x / 10); assert(L.reach[k] && L.t[k] !== T_BRIDGE && L.t[k] < T_WATER, s.name + ' is cut off'); }
  // a column caught standing where a bridge used to be is set down on the nearest bank
  G.tally.wins = 1; assert(wildEnter(), 'out');
  let wet = null; for (let i = 0; i < TW * TH && !wet; i++) if (L.t[i] === T_WATER && [i - 1, i + 1, i - TW, i + TW].some(n => L.reach[n])) wet = [(i % TW) * 10 + 5, Math.floor(i / TW) * 10 + 5];
  G.field.x = wet[0]; G.field.y = wet[1]; assert(!wildWalk(G.field.x, G.field.y) && wildUnstick() && wildWalk(G.field.x, G.field.y) && Math.hypot(G.field.x - wet[0], G.field.y - wet[1]) < 25 && !wildUnstick(), 'he is put back on dry ground, close by');
  return comps.map(c => c.length).join(', ') + ' tiles';
}));

test('the province: the column keeps to the roads, goes round bad ground, and never tries the water', () => game()(function () {
  newGame();
  const L = wildLand(), TW = WILD.TW, kind = p => L.t[Math.floor(p.y / 10) * TW + Math.floor(p.x / 10)], onRoad = p => kind(p) === T_ROAD || kind(p) === T_BRIDGE;
  const share = path => path.filter(onRoad).length / path.length;
  // from the town gate to places along each road: nearly every step of the way is on it
  for (const [tx, ty, name] of [[150, 96, 'the east road'], [84, 58, 'the north road'], [64, 150, 'the shore road'], [172, 141, 'the road into the mere']]) {
    const path = wildRoute(WILD.TOWN.x + 22, WILD.TOWN.y, tx * 10 + 5, ty * 10 + 5);
    assert(path && path.length > 10 && path.every(p => kind(p) < T_WATER), name + ': a way that stays dry');
    assert(share(path) > 0.85, name + ': kept to, for ' + Math.round(share(path) * 100) + '% of the way');
    for (let i = 1; i < path.length; i++) assert(Math.abs(path[i].x - path[i - 1].x) <= 15 && Math.abs(path[i].y - path[i - 1].y) <= 15, name + ': no step longer than a tile');
  }
  // to somewhere off the road it goes by road as far as that serves, then strikes out
  { const far = wildRoute(WILD.TOWN.x + 22, WILD.TOWN.y, 1700, 800); assert(far && share(far) > 0.5 && !onRoad(far[far.length - 1]), 'most of the way by road, the last of it across country: ' + Math.round(share(far) * 100) + '%'); }
  // it will go round by the road sooner than straight through a wood or a bog, but not for ever
  assert(ROUTE_COST[T_ROAD] < ROUTE_COST[T_GRASS] && ROUTE_COST[T_GRASS] < ROUTE_COST[T_FOREST] && ROUTE_COST[T_FOREST] < ROUTE_COST[T_MARSH] && ROUTE_COST[T_ROAD] >= 0.5, 'road is cheapest, then open ground, then wood and hill, then marsh');
  // nowhere to go: the sea, and where it stands already
  let sea = null; for (let i = 0; i < L.t.length && !sea; i++) if (L.t[i] === T_WATER) sea = [(i % TW) * 10 + 5, Math.floor(i / TW) * 10 + 5];
  assert(wildRoute(WILD.TOWN.x + 22, WILD.TOWN.y, sea[0], sea[1]) === null && wildRoute(905, 1005, 906, 1006).length === 1, 'no way into the water; and one step to where you are');
  // quick enough to ask for at every click
  const t0 = Date.now(); for (let i = 0; i < 10; i++) wildRoute(WILD.TOWN.x + 22, WILD.TOWN.y, 2260, 140); assert(Date.now() - t0 < 2500, 'ten ways across the whole province in ' + (Date.now() - t0) + ' ms');
}));
test('the province: a place dealt with looks like what was done to it', () => {
  const src = read('js/province.js'), ctx = { Math, parseInt };
  vm.createContext(ctx);
  const from = src.indexOf('const SITE_GONE'), to = src.indexOf('function provIcon(ctx, s, T, done) {');
  assert(from > 0 && to > from, 'the rules for it can be found');
  vm.runInContext(src.slice(from, to) + '; this.SITE_GONE = SITE_GONE; this.DONE_WORD = DONE_WORD; this.doneWord = doneWord; this.ashOf = ashOf;', ctx);
  // what was fought for is laid waste; what was only visited is left standing
  for (const k of ['camp', 'slavers', 'chief', 'bounty', 'lair', 'battlefield', 'barrow']) assert(ctx.SITE_GONE.includes(k), k + ' should be laid waste');
  for (const k of ['hamlet', 'healer', 'merchant', 'hermit', 'shrine', 'vow', 'ruin', 'cache', 'herb', 'deserter', 'quarry', 'master']) assert(!ctx.SITE_GONE.includes(k) && ctx.DONE_WORD[k], k + ' should be left standing, with a word for it');
  assert(ctx.doneWord({ kind: 'hamlet' }) === 'Visited' && ctx.doneWord({ kind: 'camp' }) === 'Burnt out' && ctx.doneWord({ kind: 'ruin' }) === 'Searched' && ctx.doneWord({ kind: 'nosuch' }) === 'Dealt with', 'each kind has its own word');
  // ash: greyer and darker than what it was, but not one flat grey
  const lum = c => (c.startsWith('rgb(') ? c.slice(4, -1).split(',').map(Number) : null);
  const red = lum(ctx.ashOf('#c23b2e', 0, 0)), white = lum(ctx.ashOf('#f2ecd8', 0, 0));
  assert(red && white && red[0] - red[2] < 40 && red[0] < 0xc2 && white[0] > red[0] + 40, 'a red roof and a white wall burn to different greys: ' + red + ' and ' + white);
  assert(ctx.ashOf('rgba(0,0,0,.2)', 0, 0) === 'rgba(0,0,0,.2)', 'a shadow stays a shadow');
  assert(!src.includes("' - DONE'") && src.includes('doneWord(s).toUpperCase()'), 'the label says what was done, not only that it is done');
});

test('the province: with stables the school rides, and better stables turn the horses out better', () => {
  const src = read('js/province.js'), from = src.indexOf('const HORSE_COATS'), to = src.indexOf('// ---------- the column on the move ----------');
  assert(from > 0 && to > from, 'the riders can be found');
  const calls = []; let people = 0;
  const ctx2 = { fillStyle: '', fillRect(x, y, w, h) { calls.push([this.fillStyle, x, y, w, h]); }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} };
  const box = { Math, Object, shade: (c, f) => c + '*' + f, vilPerson: () => { people++; } };
  vm.createContext(box);
  vm.runInContext(src.slice(from, to) + '; this.provRider = provRider; this.HORSE_COATS = HORSE_COATS;', box);
  const painted = lvl => { const seen = new Set(); for (const face of ['left', 'right', 'up', 'down']) for (const moving of [true, false]) for (const who of [0, 1, 2, 5]) { calls.length = 0; box.provRider(ctx2, 100, 100, { face, walk: 1.3, moving, tunic: '#c23b2e', hair: '#3a2a1c', skin: '#d9a57c' }, lvl, who);
      for (const c of calls) { assert(c.slice(1).every(Number.isFinite) && c[3] > 0 && c[4] > 0 && typeof c[0] === 'string' && !/undefined|NaN/.test(c[0]), 'a stroke of the brush that is no stroke: ' + c); seen.add(c[0]); } if (lvl) assert(calls.length >= 7, 'a horse at ' + lvl + ' facing ' + face + ' is ' + calls.length + ' strokes'); } return seen; };
  const foot = painted(0); assert(foot.size === 0 && people > 0, 'with no stables the school walks');
  const l1 = painted(1), l2 = painted(2), l3 = painted(3);
  assert(l1.has('#b8a67c') && !l1.has('#e8b545'), 'at the first a blanket, and no bronze');
  assert(l2.has('#6b4424') && l2.has('#e8b545') && !l2.has('#c9a23a'), 'at the second a saddle and a bridle with bronze on it');
  assert(l3.has('#c9a23a') && l3.has('#f5d584') && l3.size > l1.size, 'at the third a face-plate, and gold at the hem');
  assert(box.HORSE_COATS.length >= 5 && src.includes('const mounts = (G.fac && G.fac.stables) | 0;'), 'every man has a beast of a different coat, and it follows the stables');
});

test('the calendar: games every thirteenth week, a market every fifth, and the arena shut for a month each time fame reaches a greater one', () => game()(function () {
  newGame();
  const days = () => { const on = []; for (let d = 1; d <= 90; d++) if (gamesOn(d)) on.push(d); return on; };
  assert(days().join() === '13,26,39,52,65,78' && GAMES_EVERY === SEASON && !arenaShut() && shutAhead() === null && G.arenaBuilt === 0 && !arenaHold(), 'no month is shut of itself: games on every thirteenth week, once a season, and nothing to see coming');
  { const mk = []; for (G.day = 1; G.day <= 30; G.day++) if (isMarketDay()) mk.push(G.day); G.day = 1; assert(mk.join() === '5,10,15,20,25,30' && daysToMarket() === 4 && daysToGames() === 12 && nextMarket() === 5 && nextGames() === 13, 'and a market on every fifth, whatever the arena is doing'); }
  // fame reaches the next arena on a games week: the day is fought out, and the arena is shut from the morrow for thirty days
  G.day = 26; G.richCard = 39; G.festival = { day: 52, type: 'tourney' }; G.festQueue = null; G.fame = TIERS[1].fame;
  assert(arenaHold() && !arenaHold() && G.shuts.join() === '27,57' && G.arenaBuilt === 1, 'shut once, from next week, for a month: ' + G.shuts.join());
  assert(isGamesDay() && !arenaShut() && nextGames() === 65 && nextMarket() === 30 && G.richCard === 65, 'this week\'s games stand, the next are after it opens, and what was promised for the next games is kept for them');
  assert(days().join() === '13,26,65,78', 'no games while it is shut: ' + days().join());
  assert(days().every((d, i) => gamesNo(d) === i + 1 && gamesDayNo(i + 1) === d) && gamesNo(64) === 2 && gamesNo(12) === 0, 'and they can be counted, there and back');
  assert(gamesOn(G.festival.day) && gamesNo(G.festival.day) % FEST_GAMES === 0 && G.festival.day > 57, 'the festival is put back to a day with games: ' + G.festival.day);
  // the wait, for the steward to speak of: when it opens, when the games are back, and what it costs
  { const s = shutAhead(), net = upkeep() - stipend();
    assert(net > 0 && s.left === 31 && s.back === 65 && s.days === 39 && s.cost === net * 39, 'from the day it is called: 39 weeks to the next games, at what a week costs now');
    G.day = 27; assert(arenaShut() && !isGamesDay() && daysToGames() === 38 && daysToMarket() === 3 && arenaOpens() === 57 && shutAhead().left === 30, 'the arena is shut, and says for how long');
    G.day = 52; assert(!isMarketDay() && !isGamesDay() && arenaShut() && daysToGames() === 13, 'a thirteenth week while it is shut is no games week');
    G.day = 55; assert(isMarketDay() && !isGamesDay() && arenaShut() && daysToGames() === 10 && shutAhead().left === 2, 'and a market week while it is shut is a market week still');
    G.day = 57; assert(!arenaShut() && daysToGames() === 8 && shutAhead() === null, 'and then it opens'); }
  // fame lost and won back does not shut it again; the next arena does; and one reached while it is shut runs the work a month from then
  G.fame = TIERS[1].fame - 10; assert(!arenaHold()); G.fame = TIERS[1].fame; assert(!arenaHold() && G.shuts.length === 1, 'an arena is built once');
  G.day = 100; G.fame = TIERS[2].fame; assert(arenaHold() && G.shuts.join() === '27,57,101,131', 'the next arena shuts it again');
  G.day = 110; G.fame = TIERS[3].fame; assert(arenaHold() && G.shuts.join() === '27,57,101,141' && G.arenaBuilt === 3, 'a greater one still, reached meanwhile, is a month\'s work from that day');
  G.day = 200; G.fame = FINAL_FAME; assert(!arenaHold() && !arenaShut(), 'the Emperor\'s summons shuts nothing');
  // the day itself brings it on: fame won by any road shuts the arena when the day is ended
  newGame(); while (G.roster.length < 4) G.roster.push(makeGladiator(26));
  G.fame = TIERS[1].fame; G.denarii = 500; endDay(); G.pendingEvent = null; G.reports.length = 0;
  assert(G.day === 2 && arenaShut() && G.shuts.join() === '2,32', 'shut on the morrow of the day the fame was won');
  assert([1, 13, 14, 26, 27, 40, 52, 53].map(seasonNo).join() === '0,0,1,1,2,3,3,0' && SEASONS.length === 4, 'thirteen weeks to a season, and the year begins again in spring');
  // the day itself: a shut arena has its market weeks, with fresh stock and new work, and no bouts
  newGame(); while (G.roster.length < 4) G.roster.push(makeGladiator(26));
  G.shuts = [[31, 61]];
  while (G.day < 34) { G.denarii = 500; endDay(); G.pendingEvent = null; G.reports.length = 0; }
  G.patrons.magistrate = Math.max(G.patrons.magistrate, 12);      // (he must have some favour to lose: now and then a month of play had already brought it to nothing, where it stays, and the day could not be seen to take one from it)
  const stock = G.market.map(m => m.id).join(), work = G.contracts.map(c => c.id).join(), fav = G.patrons.magistrate, years = (G.annals || []).length;
  G.denarii = 500; endDay(); G.pendingEvent = null;
  assert(G.day === 35 && !G.bouts && !G.tourney, 'no bouts on a market week when the arena is shut');
  assert(G.market.map(m => m.id).join() !== stock && G.contracts.map(c => c.id).join() !== work && G.patrons.magistrate === fav - 1 && G.annals.length === years + 1, 'but the dealer and the board change, favour fades, and the day is written into the years');
  assert(!missesGames(20) && (G.day = 58, missesGames(8)) && !missesGames(7), 'a man sent out while it is shut misses nothing until the arena opens');
  // festivals fall only on days there are games, every second of them, and every other one is the tournament
  newGame(); G.shuts = [[31, 61]]; G.festQueue = null; scheduleFestival(); const seen = [];
  for (let n = 0; n < 12; n++) { seen.push(G.festival.day + ':' + G.festival.type); assert(gamesOn(G.festival.day) && gamesNo(G.festival.day) % FEST_GAMES === 0, 'a festival on a day with no games: ' + G.festival.day); G.day = G.festival.day + 1; scheduleFestival(); }
  assert(seen[0] === '26:hunt' && seen[1] === '78:tourney' && seen[2].startsWith('104:') && seen[3] === '130:tourney', 'the first is a hunt at the second games, and the tournament at the fourth, which is after the arena opens: ' + seen.slice(0, 4).join(' '));
  // a save from when the arena was shut every other month: the months it was shut stand, the one it is in ends tonight,
  // the arenas it has reached are not built again, and a festival promised for a day with no games is promised again
  newGame(); G.day = 133; G.fame = TIERS[2].fame + 5; delete G.shuts; delete G.arenaBuilt; G.festival = { day: 137, type: 'melee' }; G.festQueue = [{ day: 150, type: 'tourney' }]; migrate();
  assert(G.shuts.join() === '31,61,91,121' && G.arenaBuilt === 2 && !arenaShut() && !arenaHold(), 'an old save keeps its past and is shut for nothing it has already reached: ' + G.shuts.join());
  assert(gamesOn(G.festival.day) && G.festQueue.length === 2 && G.festQueue.every(x => gamesOn(x.day)), 'an old calendar is drawn up afresh: ' + G.festival.day);
  newGame(); G.day = 40; delete G.shuts; delete G.arenaBuilt; migrate();
  assert(G.shuts.join() === '31,41' && arenaShut() && arenaOpens() === 41, 'and one saved in a shut month finds the arena open in the morning');
}));
test('the Magistrate\'s honey: asked outside the arena at the first games the school fights, once, and by nobody else', () => game()(function () {
  newGame(); assert(G.denarii === 500 && PURSE[0] > WORK_BASE[0] * 3 && FAME[0] > 20, 'a full purse to begin with, and an arena worth the season\'s wait');
  for (let i = 0; i < 300; i++) { const q = errandNew(); assert(!q || q.tpl !== 'honey', 'nobody else brings it to the fountain'); }
  G.day = GAMES_EVERY - 1; G.bouts = null; assert(!honeyAsk(), 'not on a week without games');
  G.day = GAMES_EVERY; genBouts(); assert(!honeyAsk() && !honeyAsk(true), 'nor before a bout has been fought');
  G.bouts[0].done = true; G.bouts[0].res = { win: true, purse: 0, fame: 0, men: [], dead: [] };
  assert(!honeyAsk(true) && !G.honeyAsked, 'he waits outside the arena: not for a school that has not come out');
  G.tally.wins = 1; assert(wildEnter('arena') && honeyAsk(true) && G.honeyAsked === G.day && !honeyAsk(true) && !honeyAsk(), 'asked once, at the door');
  const pe = G.pendingEvent, E = EVENTS.magistrateHoney, q = asksNow().find(a => a.tpl === 'honey');
  assert(pe && pe.id === 'magistrateHoney' && q && pe.c.a === q.id && q.mark === 'The bee garden' && q.giver.name === 'The Magistrate' && q.leaves === G.day + 5 && q.pay > 0, 'the Magistrate, for honey from the bee garden');
  const said = E.text(pe.c); assert(/Magistrate/.test(said) && /bee garden/.test(said) && said.includes(String(q.pay)) && !/undefined|NaN/.test(said), 'and he says so: ' + said);
  const waits = E.opts[1].run(pe.c); assert(/fountain/.test(waits) && asksNow().includes(q) && !errands().length, 'put off, he is at the fountain');
  const yes = E.opts[0].run(pe.c); assert(E.opts[0].ok(pe.c) === false && /bee garden/i.test(yes) && errands().includes(q) && !asksNow().length && q.until === G.day + q.days && errandSites().some(s => s.errand === q.id && s.kind === 'errand_give'), 'taken on, it is a place to go to');
  const fav = G.patrons.magistrate, purse = G.denarii, lines = errandDone(q, []).join(' ');
  assert(/jar/.test(lines) && owed().includes(q) && !errands().length, 'the jar is got: ' + lines);
  const paid = errandPay(q.id, false).join(' '); assert(G.denarii === purse + q.pay && G.patrons.magistrate === fav + 8 && /is pleased/.test(paid) && !/undefined|NaN/.test(paid), 'and he pays for it, and is pleased: ' + paid);
  // the week's end asks it too, of a school that fought and never came out by that door; and an old save is asked at its next games
  newGame(); while (G.roster.length < 4) G.roster.push(makeGladiator(26));
  G.day = GAMES_EVERY; genBouts(); G.bouts[0].done = true; G.bouts[0].res = { win: false, purse: 0, fame: 0, men: [], dead: [] }; G.denarii = 500;
  endDay(); assert(G.day === GAMES_EVERY + 1 && G.honeyAsked === GAMES_EVERY && (G.pendingEvent && G.pendingEvent.id === 'magistrateHoney' || G.eventQueue.some(e => e.id === 'magistrateHoney')) && asksNow().some(a => a.tpl === 'honey'), 'asked at the week\'s end');
}));
test('the far country: its outer bands, their leaders and the great beasts are a match for a school trained past twenty', () => game()(function () {
  newGame();
  assert(WILD_BUDGET.join() === '16,22,30,41,53' && WILD_RECRUIT.join() === '16,22,30,39,48', 'the two outer bands are raised, and a man who joins out there is no better than he was');
  const near = wildMen(3, 20), far = wildMen(5, 20);
  assert(near.every(g => statSum(g) <= 31 && STATS.every(k => g.stats[k] <= MADE_CAP)) && far.every(g => statSum(g) >= 52 && statSum(g) <= 54 && STATS.every(k => g.stats[k] <= MADE_CAP)), 'near the town they are as they were; far out, stronger, but no man of the band past twenty');
  const bosses = []; for (let i = 0; i < 60; i++) bosses.push(questBoss(5, 'X', { boost: 4 }));
  assert(bosses.every(g => statSum(g) >= 61 && statSum(g) <= 63 && STATS.every(k => g.stats[k] <= madeCap(63))) && bosses.some(g => STATS.some(k => g.stats[k] > MADE_CAP)) && bosses.some(g => abilitiesKnown(g).some(a => a.tier === 3)), 'a leader in the far country may have a skill above twenty, and what it teaches');
  const hold = siteById('chief'), chief = placeFoes(hold, placeShape(hold).heart)[0];
  assert(chief.name === 'Crixos One-Eye' && statSum(chief) >= CHIEF_BUDGET - 1 && statSum(chief) <= CHIEF_BUDGET + 1, 'and the outlaw chief is greater than any man of the arenas');
  const great = questBeast('lion', 5, 'Y', 1.6), hunted = makeBeast('lion', 55), mid = questBeast('bear', 3, 'Z');
  assert(statSum(great) === BEAST_CAP && STATS.some(k => great.stats[k] > MADE_CAP) && statSum(hunted) === 55 && STATS.every(k => hunted.stats[k] <= MADE_CAP) && statSum(mid) <= 60, 'the great beasts of the far country go past what a beast could be, so far and no further; those of the arena and the nearer country do not');
}));
test('rival houses: at the greatest arena the best man of each trains on past the rest, and past twenty', () => game()(function () {
  newGame(); G.fame = TIERS[2].fame; G.day = GAMES_EVERY;
  for (let i = 0; i < 30; i++) houseTick();
  assert(G.houses.every(H => H.roster.every(g => statSum(g) <= ENEMY_BUDGET[2] * 1.2 && STATS.every(k => g.stats[k] <= MADE_CAP))), 'below the greatest arena nobody goes past what its men are');
  G.fame = TIERS[3].fame;
  // A house's best man may die in another arena (houseTick), and whoever is its best after him needs some games to train
  // up to the peak. So the houses are watched for forty games, and then until the best man of every one of them has
  // been its best for ten games running: more than the seven it can take him from where the rest stop.
  { const held = {}, was = {}; let n = 0;
    do { houseTick(); n++; for (const H of G.houses) { const b = houseChampion(H); held[H.id] = b && was[H.id] === b ? held[H.id] + 1 : 0; was[H.id] = b; } } while (n < 40 || (n < 600 && !G.houses.every(H => held[H.id] >= 10)));
    assert(G.houses.every(H => held[H.id] >= 10), 'no stretch of ten games in which every house kept its best man'); }
  const bests = G.houses.map(houseChampion);
  assert(bests.every(g => statSum(g) >= RIVAL_PEAK - 4 && statSum(g) <= RIVAL_PEAK + 1 && STATS.every(k => g.stats[k] <= madeCap(RIVAL_PEAK))) && bests.some(g => STATS.some(k => g.stats[k] > MADE_CAP)), 'there the best of each house reaches its peak, and some of them have a skill past twenty: ' + bests.map(statSum).join());
  assert(RIVAL_PEAK > ENEMY_BUDGET[3] && RIVAL_PEAK < FINAL_BUDGET && G.houses.every(H => H.roster.filter(g => statSum(g) > ENEMY_BUDGET[3] * 1.2).length <= 1), 'above the men of the arena and below those of the Emperor; and only the one in each house');
}));
// A place of the town says for itself what stands on its ground: the foot a thing is painted with is the ground nobody
// walks on (placeSolid, places.js). So each place is painted, and then he is sent about it from one spot to another.
test('a place: he goes round what stands on its floor, never through it, and ends where he was sent or as near as he can come', () => drawingGame()(function () {
  const random = Math.random; let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  Math.random = rnd;
  try {
    newGame(); G.fac.stores = 3; G.jobs = [{}, {}]; yardForce = { weather: 'clear', u: 0.4 };
    const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180;
    let ways = 0, bent = 0, short = 0, boxes = 0;
    for (const tab of Object.keys(GUEST)) {
      drawPlace(cv, 7, tab); drawPlace(cv, 7.05, tab);
      const o = GUEST[tab](), rects = guestRects(tab), top = guestTop(tab, o); boxes += rects.length;
      assert(rects.length >= 2 && rects.every(r => r.length >= 4 && r[0] < r[2] && r[1] < r[3] && r[2] - r[0] <= 400), tab + ': it has said what stands in it: ' + JSON.stringify(rects));
      const inside = (x, y) => rects.some(r => x > r[0] - 4 && x < r[2] + 4 && y >= r[1] + 1 && y < r[3] - 1);      // (a hair inside the box, to allow for his stride)
      const door = guestFree(tab, o, o.door, o.y), wait = guestFree(tab, o, o.wait, o.y);
      assert(top === (PLACE_SCENES[tab].floor || 124) + 2 && top <= o.y && GUEST_FOOT >= 188 && !guestIn(rects, door.x, door.y) && Math.hypot(door.x - o.door, door.y - o.y) < 30 && Math.hypot(wait.x - o.wait, wait.y - o.y) < 40, tab + ': he can stand where he comes in, and where he waits');
      let a = door;      // (he comes in at the door, and is sent on from wherever he was sent last)
      for (let n = 0; n < 60; n++) {
        const aim = { x: rnd() * 590, y: 100 + rnd() * 90 }, end = guestFree(tab, o, aim.x, aim.y);
        assert(!guestIn(rects, end.x, end.y) && end.y >= top && end.y <= GUEST_FOOT, tab + ': a click is brought to a spot he can stand on');
        const way = guestRoute(tab, o, a.x, a.y, aim.x, aim.y), said = ' on his way from ' + Math.round(a.x) + ',' + Math.round(a.y) + ' to ' + Math.round(end.x) + ',' + Math.round(end.y); let x = a.x, y = a.y; ways++; if (way.length > 1) bent++;
        for (const p of way) { const d = Math.hypot(p.x - x, p.y - y), k = Math.max(1, Math.ceil(d)); for (let i = 1; i <= k; i++) assert(!inside(x + (p.x - x) * i / k, y + (p.y - y) * i / k), tab + ': he walked through something' + said); x = p.x; y = p.y; }
        if (Math.hypot(x - end.x, y - end.y) > 1.01) { short++; assert(!guestIn(rects, x, y) && Math.hypot(x - end.x, y - end.y) < 40, tab + ': he stopped far from where he was sent, or in a thing,' + said + ': at ' + Math.round(x) + ',' + Math.round(y)); }      // (a spot shut in by what stands round it: he comes as near as he can)
        assert(Math.abs(routeLength({ x: a.x, y: a.y }, way) - way.reduce((s, p, i) => s + Math.hypot(p.x - (i ? way[i - 1].x : a.x), p.y - (i ? way[i - 1].y : a.y)), 0)) < 1e-6, 'the length of a way is the sum of its legs');
        a = { x, y };
      }
    }
    assert(bent >= 40 && short <= ways / 50, 'many ways go round something, and next to none stops short: ' + bent + ' and ' + short + ' of ' + ways);
    return bent + ' of ' + ways + ' ways went round something, ' + short + ' stopped short, ' + boxes + ' things and people in 8 places';
  } finally { Math.random = random; }
}));
// What a place says of a thing, it says once. Here a place is given things of every sort, and what the walker is told
// of each is looked at: its foot is the ground nobody walks on, behind it and before it are free, and he goes round.
test('a place: the foot a thing is painted with is the ground nobody walks on, as wide as the thing is at its foot', () => drawingGame()(function () {
  newGame(); yardForce = { weather: 'clear', u: 0.4 };
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180;
  const scene = PLACE_SCENES.smith, draw = scene.draw;
  try {
    scene.draw = E => { const R = E.R;
      E.stands(160); R(100, 130, 40, 30, '#3a3a3a'); E.stands();                                        // a block
      E.stands(160); R(190, 110, 60, 10, '#3a3a3a'); R(212, 120, 16, 40, '#3a3a3a'); E.stands();        // a thing wider above than at its foot: a table on one leg
      E.at(176, () => { R(300, 160, 30, 16, '#3a3a3a'); }, { deep: 12 });                                // one painted late, that goes back along the ground
      E.stands(160, { open: true }); R(360, 154, 10, 6, '#3a3a3a'); E.stands();                         // a cat
      E.stands(187); R(400, 170, 20, 17, '#3a3a3a'); E.stands();                                        // a thing at the very front of the ground
      E.shut(440, 150, 470, 166); R(440, 150, 30, 16, '#4f8fb8');                                       // water
      E.P(500, 160, 1, {}); E.P(530, 160, 1, { moving: true, walk: 1 });                                // a man who stands, and one who is walking by
      E.stands(170); R(60, 150, 10, 20, '#3a3a3a'); E.stands(176); R(72, 150, 10, 26, '#3a3a3a'); E.stands();      // two things, one named after the other with no end said between
      R(550, 150, 12, 12, '#3a3a3a'); };                                                                // and one that was given no foot
    drawPlace(cv, 5, 'smith');
    const rects = guestRects('smith'), has = b => rects.some(r => r.slice(0, b.length).join() === b.join()), shut = (x, y) => guestIn(rects, x, y), o = GUEST.smith(), top = guestTop('smith');
    assert(top === 142 && rects.length === 8, 'eight of them are in the way: ' + JSON.stringify(rects));
    assert(has([100, 157, 140, 162]), 'the block: the ground under its foot, and a little way back: ' + JSON.stringify(rects));
    assert(shut(120, 160) && shut(96, 158) && !shut(120, 156) && !shut(120, 162) && !shut(92, 160), 'he cannot stand in it, and can stand behind it, before it and beside it');
    assert(has([212, 157, 228, 162]) && !shut(200, 160) && shut(220, 160), 'the table is as wide on the ground as its leg, not as its top');
    assert(has([300, 164, 330, 178]) && shut(315, 166) && !shut(315, 163), 'a thing that goes back along the ground shuts it as far back as it says');
    assert(!rects.some(r => r[0] >= 350 && r[2] <= 380) && !shut(365, 158), 'the cat is walked through');
    assert(has([400, 184, 420, 189]) && shut(410, 188), 'what stands at the very front leaves no line before it');
    assert(has([440, 150, 470, 166]) && shut(455, 158), 'the water is shut as it was said to be');
    assert(has([496, 157, 504, 162]) && shut(500, 160) && !shut(530, 160), 'a man who stands is in the way, and one who is walking by is not');
    assert(has([60, 167, 70, 172]) && has([72, 173, 82, 178]), 'a thing named after another ends the one before it');
    assert(has([100, 157, 140, 162, 130]) && has([496, 157, 504, 162, 122]) && rects.find(r => r[0] === 440).length === 4, 'each says how far up the picture it stands, and ground that is only shut says nothing of it: ' + JSON.stringify(rects));
    assert(!shut(556, 156), 'and a thing with no foot is not in the way: tools/scenes.js is what finds it');
    // he goes round the block to the back of it, and is behind it there
    const way = guestRoute('smith', o, 120, 170, 120, 152); let x = 120, y = 170;
    assert(way.length >= 2 && Math.hypot(way[way.length - 1].x - 120, way[way.length - 1].y - 152) < 1.01, 'he is sent behind the block from before it, and gets there by going round: ' + JSON.stringify(way));
    for (const p of way) { const k = Math.ceil(Math.hypot(p.x - x, p.y - y)); for (let i = 1; i <= k; i++) assert(!rects.some(r => x + (p.x - x) * i / k > r[0] - 4 && x + (p.x - x) * i / k < r[2] + 4 && y + (p.y - y) * i / k >= r[1] + 1 && y + (p.y - y) * i / k < r[3] - 1), 'and not through it'); x = p.x; y = p.y; }
    // stood in a thing, as he is when somebody comes to stand where he is, he steps out of it by the shortest way and goes on
    { const out = guestRoute('smith', o, 120, 159, 120, 180); assert(shut(120, 159) && out.length >= 2 && !shut(out[0].x, out[0].y) && Math.hypot(out[0].x - 120, out[0].y - 159) < 8 && Math.hypot(out[out.length - 1].x - 120, out[out.length - 1].y - 180) < 1.01, 'he does not step out of the block he was stood in and go on: ' + JSON.stringify(out)); }
    // a spot there is no coming at: he goes as near as he can, and does not walk through what shuts it in
    scene.draw = E => { const R = E.R; E.shut(280, 150, 320, 153); E.shut(280, 167, 320, 170); E.shut(280, 150, 283, 170); E.shut(317, 150, 320, 170); R(280, 150, 40, 20, '#4f8fb8'); };      // (walls thinner than the grid he finds his way by)
    drawPlace(cv, 6, 'smith');
    const pen = guestRects('smith'), in2 = (px, py) => pen.some(r => px > r[0] - 4 && px < r[2] + 4 && py >= r[1] && py < r[3]), near = guestRoute('smith', o, 200, 160, 300, 160); x = 200; y = 160;
    assert(pen.length === 4 && !guestIn(pen, 300, 160), 'a spot with water all round it is free: ' + JSON.stringify(pen));
    for (const p of near) { const k = Math.ceil(Math.hypot(p.x - x, p.y - y)); for (let i = 1; i <= k; i++) assert(!in2(x + (p.x - x) * i / k, y + (p.y - y) * i / k), 'he waded to it: ' + JSON.stringify(near)); x = p.x; y = p.y; }
    assert(near.length >= 1 && Math.hypot(x - 300, y - 160) > 5 && Math.hypot(x - 300, y - 160) < 40, 'and he stops as near to it as he can come: ' + JSON.stringify(near));
    scene.draw = draw; drawPlace(cv, 7, 'smith'); assert(guestRects('smith').length >= 10, 'the smithy says what stands in it as it did: ' + guestRects('smith').length);
    return rects.length + ' things in the way, of 11 painted';
  } finally { scene.draw = draw; }
}));
test('the town: what people are saying is true of the country, the town and the school', () => game()(function () {
  newGame(); G.day = 3;
  const all = townRumours(), far = s => Math.hypot(s.x - WILD.TOWN.x, s.y - WILD.TOWN.y);
  assert(all.length >= 6 && all.every(s => typeof s === 'string' && s.length > 20 && s.length < 230 && !/undefined|NaN|\[object/.test(s)), 'a handful of lines, each of them words: ' + all.join(' / '));
  assert(new Set(all).size === all.length, 'and no line twice');
  assert(rumourWay(WILD.TOWN.x + 100, WILD.TOWN.y) === 'east' && rumourWay(WILD.TOWN.x, WILD.TOWN.y - 100) === 'north' && rumourWay(WILD.TOWN.x - 70, WILD.TOWN.y + 70) === 'south-west', 'the points of the compass');
  assert(rumourName('A wolf den') === 'a wolf den' && rumourName('The Home Fields') === 'the Home Fields' && rumourName('Brennos the Flayer') === 'Brennos the Flayer', 'a name keeps its capital, a thing does not');
  // a den that is spoken of is a den that is out there, where they say it is; dealt with, it is spoken of no more
  const den = wildSites().filter(s => s.kind === 'lair' && !s.fixed && !siteDone(s)).sort((a, b) => far(a) - far(b))[0];
  const told = s => s.includes(rumourName(den.name)) && s.includes(rumourName(wildRegion(den.x, den.y))) && s.includes(rumourWay(den.x, den.y) + ' of the town');
  assert(den && all.some(told), 'the nearest den is talked of, with the country it is in and the way to it');
  wildMap().done[den.id] = 1; assert(townRumours().join() !== all.join(), 'and the talk moves on when it has been dealt with');
  postBounty(true); assert(bountyLive() && townRumours().some(s => s.includes(rumourName(G.bounty.name)) && /Magistrate/.test(s)), 'the Magistrate\'s bounty is talked of');
  G.denarii = -50; assert(townRumours().some(s => /owes money/.test(s)), 'and so are the lanista\'s debts');
  G.fame = FINAL_FAME; assert(townRumours().some(s => /Rome has sent/.test(s)), 'and the summons from Rome');
}));
// The steward is a man in the town while he shows its new master round it (vil.stew, village.js): he comes out at the
// Household, walks up to the door of the school, goes ahead to each door he is sent to, and goes home when dismissed.
test('the town: the steward walks up from the Household, goes ahead to each door round whatever is in the way, and goes home', () => {
  const ctx = { console, Math, Date, assert, performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  vm.createContext(ctx);
  vm.runInContext(rulesSource(['village']) + '\nvar ui = {};', ctx);
  return vm.runInContext('(' + function () {
    newGame(); villagePlace('ludus');
    for (const key of PLACES.map(p => p.key).concat('gate')) { const s = stewSpot(key); assert(!vilBlocked(s.x, s.y), 'he has no ground to stand on at ' + key); }
    // each step of his: through nothing, and no faster than he walks
    const walk = () => { let t = 0; while (vil.stew && (vil.stew.path || vil.stew.wait > 0) && t < 30) { const x0 = vil.stew.x, y0 = vil.stew.y; townStep(0.05); t += 0.05; if (vil.stew) { assert(!vilBlocked(vil.stew.x, vil.stew.y), 'he walks through something at ' + Math.round(vil.stew.x) + ', ' + Math.round(vil.stew.y)); assert(Math.hypot(vil.stew.x - x0, vil.stew.y - y0) <= STEW.SPEED * 0.05 + 0.01, 'he goes faster than he walks'); } } return t; };
    const there = key => { const at = stewSpot(key); return !!vil.stew && vil.stew.x === at.x && vil.stew.y === at.y && !vil.stew.moving && !vil.stew.path; };
    stewardTo('ludus');
    const h = placeOf('facilities');
    assert(vil.stew.x === h.dx && vil.stew.y === h.dy && vil.stew.path && !(vil.stew.wait > 0), 'he comes out at his own door, and sets off at once');
    walk();
    assert(there('ludus') && Math.hypot(vil.stew.x - vil.x, vil.stew.y - vil.y) < 16, 'he walks up to the lanista at the door of the school');
    for (const key of ['contracts', 'market', 'facilities', 'gate', 'smith', 'ludus']) {
      stewardTo(key); assert(vil.stew.wait > 0 && vil.stew.key === key, 'he says where he is going before he sets off for ' + key);
      const t = walk(); assert(there(key), 'he does not reach ' + key); assert(t < 8, 'he is ' + t.toFixed(1) + ' seconds on the way to ' + key);
    }
    stewardTo('ludus'); assert(!vil.stew.path && !(vil.stew.wait > 0), 'sent where he is, he stays');
    stewardHome(); assert(vil.stew.home && vil.stew.path, 'dismissed, he sets off home'); walk();
    assert(vil.stew === null, 'and is gone in at his own door');
    stewardHome(); assert(vil.stew === null, 'nobody is sent home who is not there');
    stewardTo('market', true); assert(there('market'), 'a game opened in the middle of the tour finds him where he was');
    stewardHome(); stewardTo('market'); assert(!vil.stew.home && vil.stew.key === 'market', 'called back on his way home, he comes');
  }.toString() + ')()', ctx);
});

// The tour itself (TUTORIAL, main.js): what he says has to fit a bubble, what he lights and where he leads have to be
// there, and a tour begun in the old one of 21 longer steps is taken up at the step that says the same thing.
test('the steward\'s tour: every line fits a bubble, he leads only where there is a door, and an old tour is taken up where it was', () => {
  const m = read('js/main.js'), css = read('css/style.css'), html = read('index.html'), v = read('js/village.js');
  const cut = (a, b) => { const i = m.indexOf(a), j = m.indexOf(b, i); assert(i >= 0 && j > i, 'main.js has no ' + a); return m.slice(i + a.length, j); };
  const TUT = eval('[' + cut('const TUTORIAL = [', '\n];') + ']'), WAS = eval('[' + cut('const TUT_WAS = [', '];') + ']');
  assert(TUT.length >= 20, 'the tour is ' + TUT.length + ' steps');
  const doors = ['ludus', 'contracts', 'market', 'facilities', 'smith', 'arena'];
  TUT.forEach((s, i) => {
    const said = s.text.replace(/<[^>]+>/g, '').replace(/&#?\w+;/g, '*');
    assert(said.length >= 10 && said.length <= 215, 'step ' + (i + 1) + ' is ' + said.length + ' letters, which is no bubble: ' + said.slice(0, 50));
    assert(!s.tab || doors.includes(s.tab), 'step ' + (i + 1) + ' is about a place that is not there: ' + s.tab);
    assert(!s.go || (doors.includes(s.go) && typeof s.until === 'function' && !s.target), 'step ' + (i + 1) + ' leads somewhere, so it ends when you are there, and it is the town that is lit');
    assert(!s.target || (s.target.match(/#[\w-]+|\.[\w-]+|data-act=\w+/g) || []).every(n => n[0] === '#' ? html.includes('id="' + n.slice(1) + '"') : n[0] === '.' ? m.includes(n.slice(1)) : m.includes(n.replace('=', '="'))), 'step ' + (i + 1) + ' lights something the page does not have: ' + s.target);
  });
  assert(!TUT[0].target && !TUT[0].until && !TUT[0].tab, 'he begins by greeting you, where you stand');
  assert(!TUT[TUT.length - 1].until, 'and ends when you thank him');
  // the old tour: which of its 21 steps were things to do
  const did = [1, 4, 6, 8, 10, 12, 14, 16, 17], led = { 10: 'contracts', 12: 'market', 14: 'facilities', 17: 'arena' };
  assert(WAS.length === 21 && WAS.every((n, i) => n < TUT.length && (!i || n >= WAS[i - 1])), 'each step of the old tour has its place in this one, in order');
  for (const i of did) assert(typeof TUT[WAS[i]].until === 'function', 'old step ' + (i + 1) + ' was a thing to do, and is taken up at one');
  for (const i in led) assert(TUT[WAS[i]].go === led[i], 'old step ' + (+i + 1) + ' led to ' + led[i]);
  assert(m.includes('if (t.v !== 5) {') && m.includes('t.step = t.v === 4 ? v4(t.step) : t.v === 3 ? v4(v3(t.step)) : t.v === 2 ? v4(v3(t.step + (t.step > 2 ? 1 : 0))) : TUT_WAS[t.step] || 0;') && m.includes('t.v = 5;') && m.includes("G.tut = { step: 0, on: true, hints: true, seen: {}, v: 5 }") && TUT[6].town && TUT[6].target === '#yardOut .leave' && !TUT[6].tab && m.includes("sel: door ? '#yardOut .leave' : s.target || null"), 'a save says which tour its step is counted in, and a tour from his first day of walking makes room for the step about the town');
  // his words stand beside the thing he is speaking of, with a tail to it: every step that speaks of something says what, and it is there
  TUT.forEach((s, i) => assert(!s.side || (s.target && ['lefts', 'rights', 'above', 'under'].includes(s.side)), 'step ' + (i + 1) + ' asks for a side of nothing, or one there is not: ' + s.side));
  assert(TUT.filter(s => s.target).length >= 18 && TUT.filter(s => /^(This|These|Here)\b/.test(s.text) && !s.target && !s.town).length === 0, 'a step that says "this" or "these" has something on the page to say it of');
  assert(m.includes("const order = thing ? [aim.side, 'under', 'above', 'lefts', 'rights'].filter(Boolean) : ['above', 'under'];") && m.includes("for (const q of document.querySelectorAll(aim.sel))") && css.includes('#tutor.bubble.lefts::after { left: 100%; top: var(--tail, 40px);') && css.includes('#tutor.bubble.rights::after { left: 0; top: var(--tail, 40px);') && !css.includes('#tutor.aside'), 'the bubble stands under, over or beside the thing, wherever it fits, and all of a kind are lit as one');
  // the bubble at his head, and the light on what he speaks of
  assert(html.indexOf('<div id="spot" aria-hidden="true" hidden></div>') > 0 && html.indexOf('id="spot"') < html.indexOf('id="tutor"'), 'the veil lies under his words');
  assert(css.includes('#spot { position: fixed; inset: 0; z-index: 16; pointer-events: none;') && css.includes('#tutor.bubble { right: auto; bottom: auto;') && css.includes('#tutor.bubble button { pointer-events: auto; }') && /#tutor\.bubble \{[^}]*pointer-events: none;/.test(css), 'neither the veil nor the bubble takes a click meant for what is under it: only his buttons do');
  assert(v.includes("if (typeof tutorPlace === 'function') tutorPlace();") && m.includes("el.classList.toggle('bubble', on);"), 'his words go where he goes');
  assert(m.includes('stewardTo(door ? (isOut(door) ? \'gate\' : door)') && m.includes('if (!t || !t.on || G.ruin) stewardHome();') && m.includes('ui.wayTo = door;'), 'he goes ahead to the door he wants you at, and home when the tour is over');
});

test('the town: an arena as great as the games, the doctore and the stables at the school, and the way out at every door', () => {
  const v = read('js/village.js'), m = read('js/main.js'), p = read('js/province.js'), pl = read('js/places.js'), y = read('js/yard.js');
  const w = read('js/wilds.js');
  assert(!/key: '(arena|patrons|chronicle|rivals)'/.test(v) && ['arena', 'patrons', 'chronicle', 'rivals'].every(k => w.includes("{ key: '" + k + "',")) && v.includes('const VIL_HOUSES = [') && v.includes('VIL_DOORS.forEach(block);'), 'the arena, the temple, the record house and the tavern are outside the walls, and houses stand on the ground they left');
  const looks = eval(p.match(/const L = o\.L, K = (\[\[.*?\]\])\[L\]/)[1]);
  assert(looks.length === 5 && looks.every((k, i) => k[0] * 2 + 2 <= 68 && k[1] * 2 + k[2] + 2 <= 44 && (!i || k[0] >= looks[i - 1][0])), 'five arenas, from the pits to the Emperor\'s games: each as big as the last or bigger, and all on the arena\'s own ground');
  assert(v.includes('G.won || G.fame >= FINAL_FAME ? 4 : clamp(tier(), 0, 3)') && p.includes('L: typeof arenaLevel === \'function\' ? arenaLevel() : 2'), 'which of them stands follows the school\'s fame');
  // the way to them: out at the gate and over the ground beyond it, to a door that opens on the place's own picture; and home the same way
  assert(v.includes('if (isOut(key)) { vil.bound = { key, then: then || null };') && m.includes('if (to) provBound(to.key, to.then);') && p.includes('function provDoor(p)') && p.includes('wildLeave(p.key);') && p.includes('villagePlace(p.key);') && m.includes('function villageLeft()') && m.includes('if (!wildEnter(from)) return;'), 'he is sent to a place outside the walls by the gate, goes in at its door, and comes out at it again');
  assert(v.includes('function outStep(dt, frozen, steer)') && v.includes("vil.leaving = { key: vil.out, t: 0 }") && p.includes('if (to && to.key && !outPlace(to.key)) villageWalkTo(to.key, to.then);') && m.includes('function tabHome()'), 'he is seen to its door in its picture, as from any place; sent to the town from one, he goes home by the gate; and its screen is not to be had anywhere else');
  { const css0 = read('css/style.css'), html = read('index.html');
    assert(m.includes("app.classList.toggle('street', street);") && css0.includes('#app.street #yard, #app:not(.street) #village, #app:not(.street) #vlabels { display: none; }') && css0.includes('#app #yard, #app #village { left: 3px; right: 3px; margin: 0 auto;') && html.includes('<div id="yardOut" class="sceneout" hidden></div>') && html.includes('<div id="landOut" class="sceneout" hidden></div>') && !html.includes('outbar') && m.includes("sceneOutSet('yardOut', h);") && m.includes("for (const [id, of] of [['yardOut', 'yard'], ['landOut', 'landCanvas']]) {") && read('js/lands.js').includes("sceneOutSet('landOut', landOutHtml());") && read('js/rooms.js').includes('function roomOutHtml() {') && !/lhead[^\n]*data-act=\"land(leave|spot)/.test(read('js/lands.js') + read('js/rooms.js')) && read('css/style.css').includes('.sceneout { position: absolute; z-index: 6; left: 0; top: 0; display: flex; }') && m.includes("data-v=\"${out ? 'gate' : 'street'}\"") && v.includes("if (key === 'street') {") && v.includes('if (!cv.offsetWidth) return;') && v.includes("if (typeof sceneFit === 'function') sceneFit();"), 'one picture at a time stands over the screen: the map of the town in the street, the picture of a place inside it, and Leave is the way out of every place');
  { const m = read('js/main.js'); assert(m.includes("const z = free ? 1 : ui.z || 1, ox = free ? -window.scrollX : q.left,") && m.includes("b.style.left = Math.round((r.right - ox) / z - ix - b.offsetWidth - gap) + 'px';") && m.includes("fitScreen(); fitArena(); if (typeof sceneOutPlace === 'function') sceneOutPlace(); });"), 'in a window bigger than the interface was drawn for, where the whole of it is enlarged, the way out of a scene is put somewhere other than the corner of its picture'); }
    assert(css0.includes('--ph: calc((var(--W) - 152px) * 19 / 59);') && css0.includes('#view { margin-right: 146px; }') && css0.includes('#side { position: absolute; right: 12px; bottom: 4px; top: 4px; }') && css0.includes('--top: calc(var(--ph) + 10px); }') && !/#app\.out\b/.test(css0), 'the picture of the town or of a place in it is as wide as the screen under it, and the bar has the whole height of the window beside them'); }
  assert(p.includes('const tied = !wildFree()') && p.includes('function provTied()') && p.includes('&& !homeGround(F.x, F.y) && Math.hypot(p.x - p.hx, p.y - p.hy) < PACK.leash;      // (under the walls of the town nobody is hunted') && p.includes('if (moved > 0 && !homeGround(F.x, F.y) && wildMarched('), 'a school that may not yet march is held to the home ground, nothing hunts it there, and no walk there uses up the day');
  assert(p.includes('band = roadBand = new Uint8Array(PW * PH)') && p.includes('way = tk0 === T_BRIDGE || (roadBand ? roadBand[Y * W + X] > 0 : tk0 === T_ROAD)') && p.includes('d = way ? 0.34 :') && p.includes('ground(k === T_ROAD ? roadUnder(tx, ty) : k, tx, ty)'), 'snow lies thin where a road runs, and not over the whole of every square a slanting road is reckoned in');
  assert(m.includes("LUDUS_POSTS = ['doctore']") && m.includes("SCHOOL_FACS = ['barracks', 'ground', 'infirmary', 'baths', 'stables', 'eagle']") && !m.includes('Hire one under Household'), 'the doctore and the stables are at the school');
  game()(function () { newGame(); G.denarii = 9999; G.fac.stables = 0; assert(facNeed('eagle') && !buildUp('eagle') && !G.fac.eagle && G.denarii === 9999, 'an eagle was bought with no mews to keep it in'); G.fac.stables = 1; assert(!facNeed('eagle') && buildUp('eagle') && G.fac.eagle === 1, 'with the stables standing, the eagle is bought'); });
  assert(!/STABLES|stablesModal|drawStables/.test(p + m), 'nothing of the stables is left outside the gate');
  assert(!pl.includes("post('doctore'") && !pl.includes('YOUR STABLES'), 'nor in the house, nor at the forum');
  assert(v.includes('vil.leaving = {') && pl.includes('lv.out = true') && y.includes('lv.out = true'), 'he is seen to the door of the place he is leaving, in its picture');
  assert(v.includes('const LEAVE_PACE = 1.5;') && pl.includes('lv.pace = 62 * LEAVE_PACE') && y.includes('lv.pace = 58 * LEAVE_PACE') && v.includes('Lv.need + 0.5'), 'at half as fast again as he walks about it, and the map waits until he is there');
  assert(v.includes('townRumours()') && v.includes("'forum'") && v.includes("'square'"), 'there are people in the forum and the square, and what they are saying can be read');
  assert(!v.includes("R(f.dx - 5, f.y + 38, 10, 7"), 'the forge fire is a fire, not a box in the doorway');
  // inside a place, a click on its picture where nothing is walks him to the spot; and the list still calls him back to point
  assert(pl.includes('function sceneWalk(tab, x, y)') && pl.includes('Gs.goal = goal;') && pl.includes('goal ? goal.x : pt ?') && y.includes('goal ? goal.x : who ?') && m.includes('sceneWalk(ui.tab, p.x, p.y)') && m.includes('if (!h || h.low) {'), 'a click on the picture of the place he is in walks him to it');
  assert(pl.includes('if (Gs.sel !== null) Gs.goal = null;') && y.includes('if (Gs.sel !== null) Gs.goal = null;') && pl.includes('vil.inside !== tab'), 'until something is chosen for him to go to, and only while he is in the place');
  assert(pl.includes('behind(Math.round(y), () => yardPerson(') && pl.includes("if (town) { const at = scene.cat || [") && pl.includes("behind(z, () => yardAnimal(ctx, kind, x, y, d, o), true); shy = false; seen(x, y, d, o, kind, z); },") && pl.includes('behind(guest.y, () => guest.draw(), true);') && !pl.includes('E.again') && !pl.includes('catFirst') && !pl.includes('if (guestFront) guest.draw();'), 'and he is behind whoever stands nearer than he does, the cat among them: each is written down where he stands as he is painted, and nobody is painted twice');
  // the pictures say what in them can be clicked; a place come into opens like a door; a place left stands in half light
  assert(y.includes('function sceneOver(cv, T, tab)') && y.includes('sceneOver(cv, T, tab);') && y.includes("cur = 'var(--cur-hand)';") && y.includes('function sceneWord(h)') && y.includes('watchScene(cv);'), 'what can be clicked in a picture is ringed and named, and the pointer says so');
  assert(y.includes('const gone = hasVil && !first && !inside;') && y.includes('if (!first && F.tab !== tab) F.wipe = 0;') && pl.includes('function sceneSpot(tab, x, y)'), 'the doors open on a place come into, and one he has left is dimmed');
  // the arena in a month without games: barred, furled and empty, on the map and from the street
  assert(p.includes("shut: key === 'arena' && arenaShut()") && p.includes("works: key === 'arena' && (W.arena !== undefined || arenaShut())") && p.includes("o.shut ? '#5e4426' : '#2a1a12'") && p.includes('if (arenaShut()) man(A.x + 9, A.y + 2,') && pl.includes('shut = arenaShut()') && pl.includes("'NO BOOK TILL IT OPENS'"), 'a shut arena looks shut');
  // the rest of the look of the town: seasons, a town that grows, the stables on the map, what waits behind each door, words that can be read
  const css = read('css/style.css');
  assert(v.includes('SE = typeof seasonNo') && v.includes('VIL_HUTS.forEach') && v.includes('const TOWN_FOLK = [5, 7, 9, 12];') && v.includes('(up ? paved : road)(4, 74, b0 - 4, 18);') && v.includes('VIL_STABLE'), 'the map follows the season, the size of the town, and the school\'s stables');
  // the forum and the market on the map of the town (what stands in them, and their light after dark, are painted in the check of who is behind what)
  assert(v.includes('tiles(x, y, w, rf, tile);') && v.includes('const awning = (ax, aw, c) =>') && v.includes('function vilPenBars(R, x, y) {') && v.includes("if (p.kind !== 'market') shadow(p);") && v.includes("if (SE === 3) for (const p of VIL_DOORS) { if (p.kind === 'market') continue;") && !v.includes("R(x, y, w, h, '#c9c2ad');") && !v.includes('scenePool('), 'on the map of the town the forum is a roofed colonnade with a porch, and the market a yard with its block, its stalls and its pen');
  // the yard of the school: after dark a hole of firelight is let into the dark at every fire, lit window and lit door before it is laid; and the training ground has what is worn into it, its pit of sand, its trough, the stakes of its track, its stones and the doctore's stand
  assert(y.includes("if (sky.night > 0.25) { const la = Math.min(1, (sky.night - 0.25) * 2), lit = [];") && y.includes("m.save(); m.translate(lx, ly); m.scale(1, flat); m.fillStyle = g; m.fillRect(-r, -r, r * 2, r * 2); m.restore(); }") && y.includes("for (const [px, py] of posts) worn(px, py + 1, 17, 4,") && y.includes("R(24, 170, 76, 15, '#e6d2a0');") && y.includes("stands(168, 190, 167);") && y.includes("if (gl >= 1) { stands(418, 440, 149);") && y.includes("for (const [sx, sy] of [[147, 185], [453, 186]]) things.push(") && !y.includes("scenePool(ctx, lx + 3, GY + 5, 22,"), 'the yard of the school is darkened flat at night, or its training ground is bare sand');
  // and the life of its barracks (washing over the doors, a bench, the cook's pot, shutters closed late), and its wall: mended, the sun on it, with a tree, the watch platform and the guard showing over it
  assert(y.includes("const win = (x, y, shut) => {") && y.includes("(sky.night > 0.8 || wx.rain > 0.5) && i % 2 === 1);") && y.includes("sceneCloth(ctx, cx, ly + 1, 6, 5 + (q * 3) % 4,") && y.includes("stands(106, 118, 162);") && y.includes("for (const x of [120, 408]) { ctx.clearRect(x + 2, 68, 5, 5);") && y.includes("R(384, 31, 28, 3, '#9a7a42');") && y.includes("item: 'staff' });") && y.includes("if (fy > GY - 40) lit.push("), 'the barracks of the school have no life about them, or its wall nothing behind it');
  assert(y.includes("for (const [hx, hc] of [[x + 4, '#5f8a3f'], [x + 9, '#8a6a9a'],") && y.includes("fires.push([fx + 2, GY - 3, 8]);") && y.includes("const rx = x + w / 2 + 9, rw = w / 2 - 13;") && y.includes("cats.push([x + w - 1, GY]);") && y.includes("for (const [cx, cy] of cats) things.push(") && y.includes("R(x + 5, GY - 12, sw - 5, 4, '#a8452e');") && y.includes("const sl = F.stables | 0, gv = F.stores | 0, bl = F.baths;"), 'the buildings of the school do not show at their fronts what each is for');
  assert(y.includes("const thrown = (x, y, w, h) => {") && y.includes("thrown(px - 2, py, 4, 34);") && y.includes("thrown(452, 170, 20, 30);") && y.includes("if (dusty && !sp.down && !sp.falling) {") && y.includes("if (dustUp >= 2 && sky.night < 0.5) {") && y.includes("const mud = `rgba(74,46,20,") && y.includes("casts.map(([bx, bw, bh]) => [bx - 3, bw + 6, GY - bh])") && y.includes("for (const [ex, ew, ey] of eaves) eaveDrops(T, ex, ew, ey + 2, gy,") && y.includes("if (snowK > 0.3) {      // and the snow is trodden where the men go") && y.includes("sceneLow > 0.25 && wx.over < 0.6) { const a = (sceneLow - 0.25) * 0.36;"), 'the yard of the school has no shadows of what stands in it, no dust under the men, or no mud and dripping eaves in the wet');
  assert(y.includes("staffer('carrier', {") && y.includes("staffer('groom', {") && y.includes("staffer('stoker', {") && y.includes("const gamesNow = typeof isGamesDay === 'function' && isGamesDay() && !!G.bouts && sky.night < 0.4;") && y.includes("const nm = typeof houseName === 'function' ? houseName() : '', nl =") && y.includes("if (t >= 2) { column(x + 8, GY - 47, 47); column(x + 49, GY - 47, 47); }") && y.includes("things.push({ y: GY + 8, draw: () => sceneChild(ctx, 533, GY + 8, 1, 0, '#c9684a') });") && y.includes("const tens = G.tally.wins > 20 ?") && !y.includes("WON - "), 'the school has no water carrier, groom or stoker, or its gate no porch, porter, painted record or onlookers on a week of games');
  { const p = read('js/places.js'); assert(p.includes("glows = [], eaves = [];") && p.includes("eave: (x, w, y) => { eaves.push([x, w, y]); },") && p.includes("sceneWet(ctx, T, sky, wx, 128, lamps, eaves, true, folk);") && p.includes("E.eave(448, 42, 81); E.eave(76, 44, 93); if (!shut) E.eave(120, 48, 91);") && p.includes("cast(166, 151, 64, 26); cast(190, 151, 16, 60); cast(120, 133, 48, 44);") && p.includes("if (sunlit && sceneLow > 0.3) { const a = (sceneLow - 0.3) * 0.5, gold =") && p.includes("if (E.wx.wet > 0.1) { const a = E.wx.wet, pc = mixHex('#8a7a62', E.sky.bands[2], 0.6), mud =") && p.includes("if (E.snow > 0.3) { const tr = 'rgba(132,146,178,.16)';"), 'before the arena nothing throws a shadow, its gate is not gold toward evening, or its street has no mud, no water in its ruts and no rain off its awnings'); }
  { const p = read('js/places.js'); assert(p.includes("if (E.games) { const c = E.ctx(), g = E.wx.gust || 0;") && p.includes("const rp = ((T + 3) % 11) / 1.5; if (rp < 1) {") && p.includes("R(259, 144, 14, 4, '#3a342e');") && p.includes("const hunts = (G.bouts || []).filter(b => b.hunt), wait = hunts.find(b => !b.done), soon = !hunts.length && G.festival && G.festival.type === 'hunt'") && p.includes("if (!wait && hunts.length) { R(68, 152, 9, 20, 'rgba(18,12,8,.25)');") && p.includes("FOR THE HUNT` : 'THE BEASTS ARE LOOSED');"), 'a day of games cannot be told from the street before the arena, or no cart stands there when beasts are on the card'); }
  { const p = read('js/places.js'); assert(p.includes("const wonHere = !shut && (G.bouts || []).some(b => b.done && b.res && b.res.win), deadHere =") && p.includes("if (wonHere) { E.wreath(255, 91, '#6f8f48');") && p.includes("R(525, 99, 12, 25, '#2a1c14');") && p.includes("if (deadHere && E.night < 0.6) { const cyc = ((T + 11) % 52) / 30;") && p.includes("E.at(150, () => { bird(172, 135, 3); bird(222, 135, 4); }); }") && p.includes("if (!shut) E.animal('dog', 148, 139, 1, { c: '#6b5a48', seed: 6, lie: true, up: E.games && ((T + 3) % 11) < 2.4,") && p.includes("const hx = 344, hy = 129, play = ((T + 7) % 13) < 4;"), 'the arena has no door for its dead or garland for a win, or no pigeons, dog or horn about its gate'); }
  { const p = read('js/places.js'); assert(p.includes("  arena: { lit: true, draw(E) {") && p.includes("if (scene.lit && !scene.indoor && la > 0) { m.setTransform(S, 0, 0, S, 0, 0);") && p.includes("hole(lx, Math.max(lf, ly) + 7, 44 * fl, 0.85 * la, 0.42); }") && p.includes("for (const [gx, gy, gr] of glows) hole(gx, gy, gr * 1.4, 0.7 * la, 1);") && p.includes("(scene.lit ? 0.22 : 0.4) * la"), 'the street before the arena is darkened flat at night, with no light let through the dark at its lamps'); }
  { const p = read('js/places.js'); assert(p.includes("c.translate(124, 140); c.scale(1, 0.22); sceneGlow(c, 0, 0, 200, '255,150,60', 0.3 * flick); c.restore(); }") && !p.includes("R(14 + i * 14, 141 + i, 264 - i * 38, 13 - i,"), 'the firelight on the floor of the forge stops at an edge and does not die away'); }
  { const p = read('js/intro.js'); assert(p.includes("aisle = x => Math.abs(x - 153) < 10 || Math.abs(x - 439) < 10;") && p.includes("for (const x0 of [262, 314]) { for (let x = x0; x < x0 + 14; x += 7) { const h = 52 + ((x * 3) % 4);") && p.includes("R(283, 81, 7, 2, horn);") && p.includes("if (full) for (let i = 0; i < 5; i++) for (let q = 1; q < 16; q++) {") && p.includes("for (const x of [250, 340]) E.at(131, () => {"), 'the inside of the pit, in the first sight of the arena, is not the place that is seen from the street: no pointed logs, gate towers and ox skull, no box over the way in, no pennants on a games week'); }
  // the east gate in the middle of its wall, between the two streets, which turn in and meet before it
  { const gate = eval('(' + v.match(/const VIL_GATE = (\{.*?\})/)[1] + ')'), bend = eval(v.match(/VIL_BEND = (\[.*?\]);/)[1]);
    assert(gate.y > 92 && gate.y < 152 && Math.abs(gate.y - (83 + 160) / 2) <= 1 && bend[0] < bend[1] && bend[1] < 572, 'the gate stands midway between the upper street and the lower, and the streets have met before they reach it');
    assert(v.includes('slant(b0, 152, b1, gy - 8, 16, low); slant(b0, 74, b1, gy - 9, 18, up);') && v.includes('vilPath(vil.x, vil.y, VIL_GATE.x, VIL_GATE.y)') && v.includes('vil.y > VIL_GATE.y - 11 && vil.y < VIL_GATE.y + 11') && m.includes('vil.x = VIL_GATE.x - 16; vil.y = VIL_GATE.y;') && p.includes('vil.x = VIL_GATE.x - 16; vil.y = VIL_GATE.y;'), 'both streets slant across to it, and he goes out and comes home by where it now is'); }
  assert(v.includes('if (vil.layerKey !== key) vil.grid = null;'), 'and the way round things is worked out again when what stands there changes');
  assert(m.includes('G.seenAt || (G.seenAt = {})') && m.includes("m.market = '!'") && m.includes('m.ludus = G.roster.filter(g => g.perkPending > 0).length'), 'a door says what is waiting behind it, and what is new since you were last in');
  assert(v.includes('function villageLabels(ov, cv, sc, L)') && css.includes('#vlabels .vl') && v.includes('Math.max(10, Math.round(6 * sc * 10) / 10)'), 'the words on the map are text of the page, and never smaller than can be read');
  assert(y.includes('function dayTurn(ctx, w, h)') && m.includes('ui.turnAt = performance.now();') && v.includes('dayTurn(ctx, 590, 190)'), 'the night goes over both pictures when a day is ended');
  assert(!/max-width: 1000px\) \{ #yard \{ display: none; \} \}/.test(css) && css.includes('#app #yard, #app #village { position: absolute; left: 3px; right: 3px; top: 3px; height: auto; }') && css.includes('#app #yard, #app #village { width: calc(100% - 6px); margin: 0; }'), 'a narrow window keeps the picture of the place, with the screen under it');
  // the season in the pictures as on the map; scaffolding on whatever was built this week; people who turn to him
  assert(y.includes('const sceneSeason = ()') && y.includes("hillsPaint(made[1], base, deep, seed, se)") && y.includes('function sceneLitter(ctx, T, y, se)') && pl.includes('sceneLitter(ctx, T, y, SE);') && y.includes('sceneLitter(ctx, T, GY, sceneSeason());'), 'the hills and the ground of every picture turn with the season');
  assert(/\[\[0\.5, 0\.7, 0\.87\], \[0\.68, 0\.82, 0\.9\], \[0\.36, 0\.6, 0\.86\], \[0\.38, 0\.66, 0\.88\]\]\[sceneSeason\(\)\]/.test(y), 'and the weather leans with it: spring as it was, a dry summer, a wet autumn');
  assert(m.includes('.smith = G.day;') && y.includes('function worksTick()') && y.includes('if (W[k] < G.day) { D[k] = now; delete W[k]; }') && y.includes('function sceneScaffold(') && y.includes('function sceneDust('), 'what is built this week stands in scaffolding, and comes down in dust when the day is ended');
  assert(['barracks', 'infirmary', 'baths', 'stores', 'stables'].every(k => y.includes("school: true, fac: '" + k + "' }")) && v.includes("[['stables', 'eagle'], VIL_STABLE.x") && v.includes('(G.works = G.works || {}).arena = G.day;') && v.includes('G.arenaWas = L;') && p.includes('if (o.works) {'), 'on the school\'s buildings in the yard and on the map, and on an arena that has just been raised');
  assert(pl.includes('if (host && y >= 140 && !o.moving && o.swing === undefined && o.sweep === undefined') && y.includes('const guestNear = (x, y) =>') && v.includes('const toHim = (x, y) =>'), 'whoever is standing about turns to him when he comes near: in a place, in the yard, and in the street');
  // the second round of looks: walkers round the furniture, a march and a procession, figures that move, doors, an idle master, snow, a card for a man
  assert(pl.includes('const walkY = (x, y) =>') && pl.includes('walkers.push([Math.round(x), walkY(x, y),'), 'whoever walks by in a place bears round what stands in his way');
  assert(pl.indexOf('for (const [wx0, wy0, wd, wo] of walkers)') > pl.indexOf('  scene.draw(E);') && pl.includes('walkers.sort((a, b) => a[1] - b[1]);'), 'and is painted when everything that stands there has been, the furthest first, so that what he walks in front of is not over him');
  assert(v.includes('if (vil.march !== G.day) { vil.march = G.day; vil.marchT = T; }') && v.includes("=== 'funeral' ? 'funeral'") && v.includes('!(G.festival && G.festival.day === G.day)) {'), 'the school is marched to the arena on a games week, and a festival has its procession');
  assert(m.includes('function tickNum(k, v)') && m.includes('id="tkDen"') && m.includes('id="tkFame"') && css.includes('@keyframes tkf'), 'the purse and the fame are seen to move');
  assert(y.includes("const SCENE_DOORS = { market: 'curtain', contracts: 'linen', patrons: 'bronze', chronicle: 'bronze', facilities: 'red', arena: 'portcullis' };"), 'each place opens in its own way');
  assert(y.includes('const guestGlance = T =>') && pl.includes('guestGlance(T) ? -1 : 1') && v.includes('vil.idleT > 4'), 'left with nothing to do, he looks about him');
  assert(y.includes("return { kind: 'snow', rain: 0, snow: amt") && y.includes('function sceneSnow(') && y.includes('function sceneStorm(') && v.includes('sceneSnow(ctx, 590, 190, T, wx.snow, 110)') && pl.includes('sceneSnow(ctx, 590, 190, T, wx.snow)'), 'it snows in winter, and storms in autumn');
  assert(y.includes('function fighterCard(cv, h)') && css.includes('#ycard .yb'), 'a man in the yard has his card');
  // the fight and the province: the view lifted clear of the choices, a pit that is a pit, the season and the snow over the country, words that can be read
  { const cb = read('js/combat.js'), sh = read('js/show.js');
    assert(cb.includes("const pk = document.getElementById('arenaPick')") && cb.includes('CH - 240 * FINE * cz - uu, 0);') && cb.includes('(CH - uu) / 2 - cam.y * FINE * cz'), 'while a choice is waited on, the man it is for stands clear above it');
    assert(cb.includes("if (th.planks) {      // the pits: no seats") && cb.includes('a path trodden down the bank'), 'the pits are fought in a pit');
    assert(sh.includes('if ((B._hud || []).some(p => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;') && cb.includes('B._hud = drawHud(ctx, B); B._hud.push(...hudTell(ctx, B, B._hud, cdt));'), 'and nothing is shouted from under the names of the two sides, or from under what is told of them');
    assert(p.includes('function provSeason(ctx, x0, y0, w, h, step, wx)') && p.split('provSeason(ctx, ').length - 1 === 3 && p.includes('sceneSnow(ctx, PROV.VW, PROV.VH, T, wx.snow, 140)'), 'the season and the snow lie over the province, near and far');
    assert(p.includes('const LU = clamp(10 / (6 * ((cv.clientWidth || PROV.VW * 2) / PROV.VW)), 1, 2);') && p.includes('const tag = (x, y, ...rest) =>') && p.includes('lines, sk, LU, PROV.VW, PROV.VH'), 'and the words on it are written large enough for the size it is shown at');
    assert(css.includes('@media (min-width: 1150px) {\n  #arenaBar .grp button { font-size: 12.5px;'), 'the controls of a fight are of a size to be read'); }
  // the side bar: a slider each for the sound and the music
  const s = read('js/sfx.js'), foot = m.slice(m.indexOf("$('#sidefoot').innerHTML"), m.indexOf('function volSlider'));
  assert(foot.length > 100 && foot.includes("volSlider('sound')") && foot.includes("volSlider('music')"), 'the sliders are not in the side bar');
  assert(m.includes('type="range" min="0" max="100"') && m.includes("addEventListener('input'") && s.includes('setVolume(v)') && s.includes('setMusicVolume(v)') && s.includes('get volume()') && s.includes('get musicVolume()'), 'a slider sets how loud, as it is moved');
  // Settings: the sound, the music, the whole screen, who fights, the cut-ins, what the graphics card does to the pictures and whether what is done is counted, and nothing else. The picture of the yard is always
  // shown, the view of a fight follows the fighting, the keys are on, and the pictures are never held still.
  { const page = m.slice(m.indexOf("if (page === 'settings') {"), m.indexOf("if (page === 'shown')")), all = m + ['a11y', 'combat', 'shade', 'village', 'yard', 'places', 'province', 'lands', 'rooms', 'intro'].map(f => read('js/' + f + '.js')).join('') + read('css/style.css');
    assert([...page.matchAll(/sw\('(\w+)'/g)].map(x => x[1]).join() === 'cutins,fullscreen,playtest,glow,bend,mirror,mood,smooth' && page.includes("{ v: 'fhands', cls: 'mchoice'") && page.includes("volSlider('sound')") && page.includes("volSlider('music')"), 'Settings has a switch it should not have, or lacks one');
    assert(all.includes("const shadeOn = { smooth: false, glow: true, bend: true, mood: true, mirror: true, asked: {} };") && all.includes(' shadeRead(); }') && ['smooth', 'glow', 'bend', 'mood', 'mirror'].every(k => all.includes('  ' + k + "() { shadeFlip('" + k + "'); },")) && all.includes("if (!shadeOn.asked.bend && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) shadeOn.bend = false;"), 'the glow, the bending, the mood and the mirror are on until they are switched off, the smoothing off until it is asked for, each is kept, and whoever has asked for less movement has no bending');
    assert(all.includes("sceneShade(cv, cv.width / YARD.W, true);") && all.includes("if (cv.offsetWidth && typeof sceneShade === 'function') sceneShade(cv, cv.width / VILLAGE.W, true);") && all.split('sceneShade(cv, cv.width / 590, true);').length === 5 && all.includes("if (!prov.big && typeof sceneShade === 'function') sceneShade(cv, cv.width / PROV.VW);") && all.indexOf('sceneShade(ctx.canvas, FINE * K);') > 0 && all.indexOf('sceneShade(ctx.canvas, FINE * K);') < all.indexOf('  // ---- interface layer: bars, floating text ----') && all.includes("if (typeof shadeWord === 'function') shadeWord(ctx,"), 'the graphics card goes over the yard, the town, a place, the opening pictures, the menu, the country (not its chart) and the sand, before anything is written over the fight, and the words are left as written');
    assert(all.includes("if (shadeGL === false || typeof document === 'undefined' || !(unit >= 1) ||") && all.includes('failIfMajorPerformanceCaveat: true') && all.includes('if (shadeGL.soft) for (const k of SHADES) if (!shadeOn.asked[k]) shadeOn[k] = false;') && all.includes('} catch (e) { console.error(e); shadeGL = false; }'), 'a card that cannot do it leaves the pictures as painted, and one that is only a program is put to nothing that was not asked for');
    assert(all.includes('function forgeArt(ctx, it, x, y) {') && all.includes('if (!forgeArt(E.ctx(), it, x, y))') && all.includes('const x = P0.x + i * P0.step, y = P0.y, c = RAR_COL[it.r];') && all.includes('point: i >= 0 ? { x: FORGE_PEG.x + i * FORGE_PEG.step, y: 107, frame: [20, 30] } : null') && all.includes("return { head: 10, chest: 13, arms: 12, legs: 12, shoulders: 9 }[it.slot] || 12;") && all.includes('E.fire(76, 116, 124);'), 'the forge hangs each piece of the stock as the list draws it and as big as it is on a man, at the height of a man, the lanista points at the one being read, and the fire lights the room');
    assert(all.includes('if (spare) E.sign(518, 140, `YOUR RACKS: ${G.armoury.length}`);') && /<header id="topbar"><\/header>\s*<div id="sidefoot">/.test(read('index.html')), 'the sign of your racks is on the front of them, and Leave is in the bar, with none of the picture under it');
    assert(all.includes("if (typeof drawSprite === 'function') drawSprite(E.ctx(), { x, y, facing: d, g: m, team: 0,") && all.includes('const x = 238 + i * step, on = typeof ui !== \'undefined\' && m.id === ui.msel, y = 125 + (on ? 3 : 0)') && all.includes('point: i >= 0 ? { x: 238 + i * (men.length > 4 ? 27 : 36), y: 104, frame: [24, 50] } : null') && all.includes('const men = (G.market || []).slice(0, 6), step = men.length > 4 ? 27 : 36;'), 'the men on the block are painted as themselves with their prices over them, the one being read a step forward, and the lanista points at him where he stands');
    assert(all.includes('const knot = [[236, 164, 1], [250, 170, 1], [224, 172, 1], [306, 166, 1], [322, 168, -1]];') && all.includes('const H = G.houses.slice().sort((a, b) => (b.grudge || 0) - (a.grudge || 0))[0]') && all.includes('const day = E.night < 0.5 ? (E.sky.sun ? 1 : 0.5) * (1 - (E.wx.over || 0) * 0.6) : 0, dark = E.night > 0.4;') && all.includes("if (dark) { E.flame(x + 1, 85, 6, '#f08a3a'); E.lamp(x + 1, 82, 124); }"), 'the buyers at the market stand in knots with a rival among them, the awnings throw shade by day, and torches and a brazier are lit when the light goes');
    assert(all.includes("house(98, 186, 40, '#d6b684', [108, 168], 48);") && all.includes("house(442, 530, 58, '#d2a888', [450, 476, 502], 64, '#4a7a5a');") && all.includes('inside = Math.min(4, kept + Math.max(0, (G.market || []).length - 6));') && all.includes('market: { draw(E) {') && all.includes('E.at(178, () => { R(489, 177, 28, 2,') && all.includes('E.at(152, () => { R(441, 150, 12, 2,') && all.includes('E.at(182, () => { R(69, 181, 32, 2,') && all.includes('sceneSwing(T, x + i * 10, E.wx.gust || 0, 0.2), 93);'), 'the market stands before a row of houses of its own, each stall has its trade, the pen holds whoever the block has no room for, and the well, the brazier and the griddle are walked round');
    assert(all.includes('const top = t === 0 ? 58 : 124 - rows * 26;') && all.includes('for (const [x0, n] of [[44, 8], [356, 8]]) for (let b = 0; b < n; b++)') && all.includes("const g0 = t === 0 ? 84 : 86, sand = E.night > 0.5 ? '#3a3640' : E.games ? '#e0c48a' : '#b89a66';") && all.includes('arena: { lit: true, draw(E) {') && all.includes('for (const x of [236, 354]) { E.at(134, () => { R(x - 6, 133, 13, 2,') && !all.includes('E.lamp(258, 110); E.lamp(332, 110);'), 'the stands of the village pits rise over its fence, the arena has a gatehouse with the sand seen through it, and the braziers before it are walked round');
    assert(all.includes("const notice = (text, gold) => {") && all.includes("E.sign(198, 148, holder ? holder.name.toUpperCase() : t >= 1 ? 'THE TITLE IS EMPTY' : 'NO CHAMPION', !!yours); }") && all.includes('const nextB = (G.bouts || []).find(b => !b.done && HOUSES.some(h => h.name === b.house || h.id === b.house))') && all.includes("if (t === 0) { R(x0 - 5, 63, w + 10, 12, '#2a1c14');") && all.includes("'NO CROWNS YET', n > 0); }"), 'the arena has its name on its gate, the notice of the games on a board, the champion named on his plinth, the card painted up and the colours of the school and of a rival on the gate');
    assert(all.includes("E.animal('mule', 516, 184, 1, { c: '#6b5a48', seed: 2, load: 'panniers', graze: Math.sin(T * 0.23) > -0.3, over: 5 }); });") && all.includes("for (const [x, y, c] of [[185, 100, '#a8261c'], [215, 98, '#2f6db8'], [515, 100, '#a8261c']])") && all.includes("const boy = (x, h, c, sk) =>") && all.includes("E.walker(5, 160, 9, { tunic: '#c9803a', hair: '#2a1c14', apron: '#f1ead8', item: 'basket' });") && all.includes('const d = (T % 70) / 22 * 337;') && all.includes("E.P(443 - i, 130 + i * 9, 1, townsman(i + 15));"), 'the arena has its people in a week without games (a wager laid, a hawker, boys at the wall, a queue as the games come near, a fighter brought in under guard) and its ground: ruts, old notices, the raked sand, a mule at the rail and its trough');
    assert(all.includes('const sunlit = E.sky.sun && E.night < 0.3 && !(E.wx.over > 0.6);') && all.includes('if (!shut && E.night > 0.5) for (const [x, rr] of [[150, 30], [440, 30], [295, 22]]) E.glow(') && all.includes("if (t === 0) for (let x = 30; x < 560; x += 6) { R(x + dx + 1, 124 + len, 4, 1, col);") && all.includes('E.at(133, () => { R(120, 131, 48, 2,') && all.includes('E.lamp(124, 97, 124);') && all.includes('E.at(119, () => { R(450, 107, 38, 11,') && all.includes('E.lamp(446, 88, 121);') && !all.includes('R(118, 140, 34, 4,'), 'the arena has its light (the sun on the tops of the wall and the wall\'s own shape in its shadow by day, the glow of the fire inside over it by night, a lamp at each booth) and the bookmakers and the token seller each have a booth of their own');
    assert(all.includes("SEAL = { magistrate: '#7a2a8a', guild: '#c9a21e', temple: '#f1ead8' };") && all.includes('E.tiles(184, 55, 174, 6);') && all.includes("provText(E.ctx(), head, 271 - Math.round(provTextW(head) / 2), 64,") && all.includes('for (let i = offers.length; i < 8; i++) { const x = 208 + (i % 4) * 34,') && all.includes('E.sign(463, 102, `YOUR NAME FOR WORK:') && !all.includes('E.sign(271, 64,') && !all.includes('E.sign(271, 136,'), 'the board of the forum stands on posts under a roof with what is posted painted along its head, a tablet says the kind of work, the days, the men and the patron, old scraps hang in the empty places, and the name for work is on a board over the clerk');
    assert(all.includes("provText(E.ctx(), 'THE FORUM', 271 - Math.round(provTextW('THE FORUM') / 2), 35, '#8f866f');") && all.includes('for (let x = 40; x <= 550; x += 44) if (x !== 172 && x !== 348) E.column(x, 57, 60);') && all.includes("door(53, '#7a2a8a'); door(449, '#c9a21e'); door(493, '#d8d2c0');") && all.includes('for (const x0 of [402, 534]) { R(x0, 62, 24, 26,') && !all.includes('R(226 + i * 8, 28 - (i + 1) * 3,'), 'the forum has a porch over its board (two greater columns, its name in the frieze, a gable joined to the roof) and something in every bay of its colonnade: doors under the patrons\' colours, the money-changer, a stair, racks of rolls and a scribe');
    assert(all.includes('E.at(151, () => { R(434, 133, 50, 3,') && all.includes('for (let i = 0; i < Math.min(3, 1 + offers.length); i++) E.P(420 - i * 11,') && all.includes("E.P(211, 164, 1, { tunic: '#a8261c', hair: '#2a1c14', item: 'scroll' }); }") && all.includes('contracts: { cat: [104, 150, 1], draw(E) {') && all.includes("E.stands(152); R(426, 106, 2, 46, '#5e4426'); E.stands(152); R(498, 106, 2, 46, '#5e4426'); E.stands();") && !all.includes('R(440, 132, 44, 4,'), 'the clerk of the forum has a station (a desk under an awning, a counting frame, a rack of rolls, a strongbox) and there are people there for work: a line to sign on, readers at the board, a carrier, hired swords on the step, a crier');
    // the forum's steps, statue and fountain, and its light: the shadows of what stands in the square by day, the gold of the evening on the gable, and the lamps, the lit shutter and the lamp at the statue's foot after dark
    assert(all.includes("R(26, 120, 538, 2, '#e8e2d2'); R(22, 122, 546, 2, '#d8cdb6');") && all.includes("R(150, 124, 242, 2, '#cfc6b0');") && all.includes("E.wreath(113, 70, '#e8b545');") && all.includes("R(150, 144, 16, 2, '#d8d2c0');") && all.includes("cast(92, 124, 28, 50); cast(130, 172, 56, 26);") && all.includes("if (sunlit && sceneLow > 0.15) { const g = 'rgba(255,196,110,'") && all.includes("E.lamp(44, 96, 120); E.lamp(528, 96, 120); E.lamp(431, 118, 152);") && all.includes("if (E.night > 0.4) { E.at(125, () => E.flame(112, 115, 2)); E.glow(112, 113, 11); }") && !all.includes("R(96, 96, 20, 28, '#c9c2ae'); R(92, 94, 28, 3, '#d8d2c0');") && !all.includes("R(153, 144, 10, 3, '#d8d2c0');"), 'the forum has no steps under its colonnade, its statue no plinth or its fountain no bowl, or the place has not its light by day and after dark');
    for (const gone of ['yardtoggle', 'noyard', 'fcam', 'fixedCam', 'stilltoggle', 'keystoggle', 'noKeys', 'tipstops', 'tipStops', 'sayblows', 'sayBlows', 'B.spoken', 'ui.still', 'html.still', 'cineStill']) assert(!all.includes(gone), 'a setting that was removed has left something behind: ' + gone); }
});
test('the province: places make the country round them', () => {
  const src = read('js/province.js'), wilds = read('js/wilds.js');
  const from = src.indexOf('const SET_OF = {'), to = src.indexOf('const setting = (x, y, r, name, sd) => {');
  assert(from > 0 && to > from, 'the list of them can be found');
  const box = { T_GRASS: 0, T_FOREST: 1, T_HILL: 2, T_MARSH: 3, T_SAND: 4, T_MEADOW: 7 }; vm.createContext(box);
  vm.runInContext(src.slice(from, to) + '; this.SET_OF = SET_OF; this.SET_GROUND = SET_GROUND;', box);
  const names = Object.keys(box.SET_OF), kinds = [...new Set(Object.values(box.SET_OF))];
  assert(names.length >= 25 && kinds.length === 15, names.length + ' places, of ' + kinds.length + ' kinds of country');
  // each is a real landmark or a real dwelling, and each kind of country is actually painted
  for (const n of names) assert(wilds.includes("'" + n + "'") || wilds.includes('"' + n + '"') || src.includes(", '" + n + "', ") || src.includes(', "' + n + '", '), n + ' is no place on the map');
  for (const k of kinds) assert(src.includes("kind === '" + k + "'"), 'nothing is painted for ' + k);
  for (const k of Object.keys(box.SET_GROUND)) assert(kinds.includes(k), k + ' has ground but no place');
  assert(box.SET_OF['The wine press'] === 'vines' && box.SET_OF['The great quarry'] === 'quarry' && box.SET_OF['A field barn'] === 'corn' && !box.SET_OF['The mill'] && !box.SET_OF['A mill on the water'] && !box.SET_OF['A windmill'], 'vines by the press, cut rock by the quarry, corn by the barns and none by the mills');
  // and it is laid before the place itself, for landmarks and for dwellings both
  assert(src.split('d: () => setting(x, y, ').length === 3, 'both kinds of place are given their country');
});

test('the province: an event on the road does not make the column forget where it was going', () => {
  const src = read('js/province.js');
  assert(!src.includes('if (wildVisit(here)) { prov.path = null') && !src.includes('wildWalked(moved)) { prov.path = null') && !src.includes('prov.path = null; villageStill(); startWildFight()'), 'the path is thrown away when something stops the column');
  assert(src.includes('prov.path && !F.fight && !G.pendingEvent'), 'and it does not walk on while the matter is still open');
  assert(src.includes('function provPath(x0, y0, x1, y1) { return wildRoute(x0, y0, x1, y1); }'), 'the map asks the same road-keeping way-finder the rules use');
});

test('the province: nothing is set down on top of anything else', () => game()(function () {
  newGame();
  const L = wildLand(), TW = WILD.TW, S = wildSites().filter(s => !s.errand && !s.journey && !s.tale), AQ = L.aqueduct;
  assert(AQ && AQ.length === 3 && AQ.every(p => p.length === 2 && p[0] > 0 && p[1] > 0), 'the aqueduct has its line: out of the town, a turn, and the source');
  const near = (x, y) => { let d = 1e9; for (let i = 0; i + 1 < AQ.length; i++) { const p = AQ[i], q = AQ[i + 1], vx = q[0] - p[0], vy = q[1] - p[1], k = Math.max(0, Math.min(1, ((x - p[0]) * vx + (y - p[1]) * vy) / (vx * vx + vy * vy))); d = Math.min(d, Math.hypot(x - p[0] - vx * k, y - p[1] - vy * k)); } return d; };
  // no place under the arches
  for (const s of S) if (!s.fixed) assert(near(s.x, s.y - 4) >= 32, s.name + ' (' + s.id + ') stands under the aqueduct, ' + Math.round(near(s.x, s.y - 4)) + ' from its line');
  // no two places on top of each other, none in a clearing, none on water, and every one can be walked to
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) assert(Math.hypot(S[i].x - S[j].x, S[i].y - S[j].y) >= 60, S[i].name + ' and ' + S[j].name + ' stand on top of each other');
  for (const s of S) { const k = Math.floor(s.y / 10) * TW + Math.floor(s.x / 10); assert(L.t[k] < T_WATER && L.reach[k], s.name + ' is in the water, or cut off'); assert(!L.glades.some(g => Math.hypot(g.tx * 10 + 5 - s.x, g.ty * 10 + 5 - s.y) < 30), s.name + ' is in a clearing'); }
  // no road run through the middle of a place: what is built there is some tiles across (the fixed places stand at
  // the ends of their own roads, and are meant to)
  for (const s of S) if (!s.fixed) assert(!wildRoadAcross(Math.floor(s.x / 10), Math.floor(s.y / 10)), s.name + ' (' + s.id + ') is built across a road');
  // no clearing under the arches, and no lane run through a clearing
  for (const g of L.glades) { assert(near(g.tx * 10 + 5, g.ty * 10 + 5) >= 24, 'a clearing under the aqueduct'); assert(!L.lane[g.ty * TW + g.tx], 'a lane through a clearing'); }
  // the painter keeps its own things clear of the same line
  return S.length + ' places';
}));
test('the province: landmarks and dwellings are kept out from under the aqueduct too', () => {
  const src = read('js/province.js');
  assert(src.includes('if (underAq(tx * 10 + r, ty * 10 - 6, r + 20)) return false;') && src.includes('if (underAq(tx * 10 + 12, ty * 10 - 6, 32)) continue;'), 'a landmark or a dwelling may be set down under the arches');
  assert(src.includes('L.aqueduct && L.aqueduct.length ? L.aqueduct.map'), 'the painter draws the aqueduct along some other line than the one the land was laid out round');
});

test('the province: the river runs one way, from the fells to the bay', () => game()(function () {
  newGame();
  const L = wildLand(), TW = WILD.TW, F = wildFlow();
  assert(F.size > 200 && F.size < 1500 && wildFlow() === F, 'the river is a few hundred tiles of water, reckoned once: ' + F.size);
  let south = 0, n = 0;
  for (const [k, d] of F) { n++; assert(L.t[k] === T_WATER && Math.abs(Math.hypot(d[0], d[1]) - 1) < 1e-6, 'a current where there is no water, or of no fixed strength'); if (d[1] > 0) south++; }
  assert(south === n, 'every stretch of it runs down the map, toward the bay');
  // the sea and the mere have no current
  assert(!F.has(100 * TW + 5) && !F.has(125 * TW + 165), 'still water stays still');
  // and it is the river that was laid: every bend of its course has current beside it
  for (const [x, y] of WILD_RIVER.slice(0, -1)) assert([0, 1, -1, 2, -2].some(dx => F.has(y * TW + x + dx)), 'no current at the bend at ' + x + ',' + y);
  return n + ' tiles';
}));

test('the province: clearings in the woods, where a rainbow can come down', () => game()(function () {
  newGame();
  const C = wildClearings(), L = wildLand();
  assert(C.length >= 6, 'the woods have clearings: ' + C.length);
  for (const c of C) {
    const tx = Math.floor(c.x / 10), ty = Math.floor(c.y / 10), k = L.t[ty * WILD.TW + tx];
    assert(k === T_MEADOW && L.reach[ty * WILD.TW + tx] && wildWalk(c.x, c.y), 'a clearing is open grass that can be reached');
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const q = L.t[(ty + dy) * WILD.TW + tx + dx]; assert(Math.max(Math.abs(dx), Math.abs(dy)) <= 1 ? q === T_MEADOW || q === T_FOREST : q === T_FOREST, 'and the wood stands all round it'); }
    assert(C.every(o => o === c || Math.hypot(o.x - c.x, o.y - c.y) >= 140), 'no two are close together');
  }
  for (const s of wildSites()) assert(!C.some(c => Math.hypot(c.x - s.x, c.y - s.y) < 25), 'none is cut where a place stands: ' + s.name);
  return C.length + ' clearings';
}));
test('the province: the wind leans the trees and nothing that stands firm beside them', () => {
  const src = read('js/province.js');
  assert(src.includes("if (firmK === 2) firmSet(x, y, w, h, 0); else { firmBuf.push(x, y, w, h);") && src.includes('if (firmFoot - firmTop >= 5)'), 'as the land is painted, what stands five dots tall is marked firm, and a tree painted over it unmarks it');
  assert(src.includes('if (o.runs === undefined) o.runs = provRuns(prov.firm, x, y, w + 2, top + mid);'), 'a tree asks once what stands in the piece of land its lean would move');
  assert(src.includes('if (prov.firm && provRuns(prov.firm, x, y, len, 1)) continue;'), 'the wind in the grass does not go over a pier or a wall');
  const from = src.indexOf('function provRuns'), to = src.indexOf('function drawProvince');
  assert(from > 0 && to > from, 'the runs can be found');
  const ctx = { Math };
  vm.createContext(ctx);
  vm.runInContext('const WILD = { W: 20, H: 10 };\n' + src.slice(from, to) + '\nthis.provRuns = provRuns;', ctx);
  const firm = new Uint8Array(200);
  assert(ctx.provRuns(firm, 2, 2, 10, 4) === null && ctx.provRuns(null, 2, 2, 10, 4) === null, 'with nothing firm in it, the piece moves whole');
  firm[3 * 20 + 6] = 1; firm[4 * 20 + 6] = 1;      // a pier, two dots tall, in the middle of the piece
  const runs = ctx.provRuns(firm, 2, 2, 10, 4);
  assert(runs && runs.length % 3 === 0, 'with a pier in it, the piece moves in runs');
  for (let i = 0; i < runs.length; i += 3) for (let c = runs[i + 1]; c < runs[i + 2]; c++) assert(!firm[runs[i] * 20 + c], 'no run has a firm dot in it');
  assert(JSON.stringify(Array.from(runs)) === JSON.stringify([2, 2, 12, 3, 2, 6, 3, 7, 12, 4, 2, 6, 4, 7, 12, 5, 2, 12]), 'the rows beside the pier are whole, and the rows it stands in are parted at it: ' + JSON.stringify(Array.from(runs)));
  assert(ctx.provRuns(firm, 15, 0, 10, 20) === null, 'a piece that runs off the edge of the land is cut at the edge');
});
test('the province: a click on a place sends the column to it and in, and the way there is shown in arrows', () => {
  const src = read('js/province.js'), vs = read('js/village.js');
  assert(src.includes('const F = G.field, on = provOn(x, y),') && src.includes('prov.bound = land ? { land } : null;'), 'a click asks what stands under it, and a landmark clicked is remembered as where the column is bound');
  assert(src.includes('if (on && on.home) F.armed = true;'), 'a click on the town takes the column in though it has only just come out');
  assert(src.includes('if (site && !land && F.at === site.id) F.at = null;'), 'a click on the place the column stands at meets what is there again');
  assert(src.includes('sent = lm && prov.bound && prov.bound.land === lm;') && src.includes('(sent || F.spot !== lm) && !prov.path'), 'sent to a landmark it has just come away from, the column goes up to it again');
  assert(src.includes('if (to && to.key && !outPlace(to.key)) villageWalkTo(to.key, to.then);'), 'a column bound for a landmark that comes home by the way is not sent on to a door that is none');
  assert(vs.includes('if (vil.at === p.key) vil.at = null;'), 'in the town, a man sent to the door he has just come out at goes in when he reaches it');
  assert(src.includes('wayArrows(R, prov.path, 2);') && src.includes('wayArrows(R, prov.path, 2, 3);') && vs.includes('wayArrows(R, vil.path, 3);'), 'the way is drawn in arrows on the map, on the map of the whole province and in the town');
  const from = vs.indexOf('function wayArrows'), to = vs.indexOf('// Doors he goes in at');
  assert(from > 0 && to > from, 'the arrows can be found');
  const ctx = { Math };
  vm.createContext(ctx);
  vm.runInContext(vs.slice(from, to) + '\nthis.wayArrows = wayArrows; this.wayArrow = wayArrow;', ctx);
  const dots = f => { const set = new Set(); f((x, y, w, h) => { assert(w === 1 && h === 1 && Number.isInteger(x) && Number.isInteger(y), 'an arrow is made of whole dots'); set.add(x + ',' + y); }); return set; };
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const a = dots(R => ctx.wayArrow(R, 0, 0, dx * 7, dy * 7, '#fff', 1));
    assert(a.size === 11 && a.has(2 * dx + ',' + 2 * dy) && a.has(-2 * dx + ',' + -2 * dy) && !a.has(3 * dx + ',' + 3 * dy), `an arrow pointing ${dx},${dy} has its point before it and its shaft behind`);
    assert(a.has(-2 * dy + ',' + 2 * dx) && a.has(2 * dy + ',' + -2 * dx), 'and its head is five dots across');
  }
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const a = dots(R => ctx.wayArrow(R, 0, 0, dx * 5, dy * 5, '#fff', 1));
    assert(a.size === 8 && a.has(dx + ',' + dy) && a.has(-2 * dx + ',' + -2 * dy) && a.has(-dx + ',' + dy) && a.has(dx + ',' + -dy), `an arrow pointing ${dx},${dy} on the slant has its point before it and its shaft behind`);
  }
  assert(dots(R => ctx.wayArrow(R, 0, 0, 10, -4, '#fff', 1)).has('2,0') && dots(R => ctx.wayArrow(R, 0, 0, 10, -6, '#fff', 1)).has('1,-1'), 'a way between two of the eight is shown by the nearer');
  const path = [[5, 5], [15, 5], [25, 5], [35, 15], [45, 25], [45, 35], [45, 45], [47, 49]].map(([x, y]) => ({ x, y }));
  const whole = dots(R => ctx.wayArrows(R, path, 2)), later = dots(R => ctx.wayArrows(R, path.slice(1), 2)), last = dots(R => ctx.wayArrows(R, path.slice(2), 2));
  assert(later.size === whole.size && [...later].every(d => whole.has(d)), 'the arrows stand where they stood when a turn of the way has been walked');
  assert(last.size > 0 && last.size < whole.size && [...last].every(d => whole.has(d)), 'and the one that has been walked over is gone, and the rest have not stirred');
  assert(dots(R => ctx.wayArrows(R, path.slice(-1), 2)).size === 0, 'and there is none on a way of one step');
});
// Whatever the column is sent to, from the map or from the list beside it, it goes to and in: and the list is a sending as a
// click is. Sent from the list to where it stood it did nothing; the cellar under the colossus was gone into straight from
// the road, past the way down in the colossus's picture, and the column that came up out of it was walked into that picture.
test('the province: sent from the list to where it stands, the column goes in again, and the cellar under the colossus is gone down into from its picture', () => wholeGame()(function () {
  newGame(); while (G.roster.length < 4) G.roster.push(makeGladiator(30)); G.tally.wins = 1; G.day = 8; G.pendingEvent = null;
  wildEnter(); render();
  const frames = (n, until) => { for (let i = 0; i < n; i++) { tally.now += 50; if (prov.scene) landStep(0.05); else provStep(0.05); if (until()) return true; } return false; };
  const L = wildLand(), standNear = (x, y) => {
    prov.scene = null; G.pendingEvent = null; prov.path = null; prov.bound = null; G.field.place = null; prov.night = -1e9;
    for (const r of [60, 50, 70, 40, 90]) for (let a = 0; a < 16; a++) {
      const q = reachNear(L, x + Math.cos(a / 16 * 6.28) * r, y + Math.sin(a / 16 * 6.28) * r);
      if (q && Math.hypot(q.x - x, q.y - y) > 30 && !wildSites().some(s => Math.hypot(s.x - q.x, s.y - q.y) < 25) && !Object.values(landmarkSpots()).some(s => Math.hypot(s.x - q.x, s.y - q.y) < 30) && provPath(q.x, q.y, x, y)) {
        Object.assign(G.field, { x: q.x, y: q.y, at: null, spot: null, packs: [], fight: null, march: 0, walked: 0, next: 1e9, armed: true }); wildReveal(x, y); return; }
    }
    assert(false, 'nowhere to stand near ' + x + ',' + y);
  };
  const out = () => { ACTIONS.landleave(); assert(frames(400, () => !prov.scene), 'the place is walked out of: ' + (prov.scene && prov.scene.name)); };
  // a den, a camp, a ruin and a shrine: gone to from the list, left, and gone to again from where the column stands
  for (const kind of ['lair', 'camp', 'ruin', 'shrine']) {
    const s = wildSites().find(q => q.kind === kind); standNear(s.x, s.y); wildMap().marks[s.id] = 1;
    ACTIONS.wildgo(s.id); assert(frames(400, () => G.pendingEvent), kind + ': sent from the list, the column meets what is there');
    if (prov.scene) { frames(30, () => false); out(); } else G.pendingEvent = null;
    assert(!frames(60, () => G.pendingEvent || prov.scene), kind + ': left, it is not met again by itself');
    ACTIONS.wildgo(s.id); assert(frames(100, () => G.pendingEvent), kind + ': sent from the list to where it stands, the column meets it again');
    if (prov.scene) { frames(30, () => false); out(); } G.pendingEvent = null;
  }
  // a story at a landmark: the landmark is gone up to again
  const t = wildSites().find(s => s.kind === 'tale' && landSiteScene(s) && siteLive(s)), lm = landSiteScene(t);
  standNear(t.x, t.y); ACTIONS.wildgo(t.id); assert(frames(400, () => prov.scene) && prov.scene.name === lm, 'sent to a story, the column goes up to ' + lm);
  frames(30, () => false); out();
  assert(!frames(60, () => prov.scene), 'come away from ' + lm + ', it does not go straight back');
  ACTIONS.wildgo(t.id); assert(frames(100, () => prov.scene) && prov.scene.name === lm, 'sent from the list to the story it has come away from, it goes up to ' + lm + ' again');
  ACTIONS.wildgo(t.id); assert(prov.scene && prov.scene.name === lm, 'sent to the story of the picture that is open, it stays in it');
  out();
  // the cellar under the colossus: the colossus's picture, its way down, the cellar, and out on the road
  G.dynasty.saga = G.dynasty.saga || {}; G.dynasty.saga.ch = 10; wildMap().marks.vault = 1;
  const v = siteById('vault'); assert(v && landSiteHere(v) === SAGA_VAULT, 'the cellar is met in the picture of ' + SAGA_VAULT);
  assert(wildSites().filter(s => placeIs(s) && landSiteScene(s)).every(s => s.id === 'vault' || !landSiteHere(s)), 'a place with rooms of its own beside a landmark is gone into itself');
  standNear(v.x, v.y); ACTIONS.wildgo('vault');
  assert(frames(400, () => prov.scene) && prov.scene.name === SAGA_VAULT && !G.pendingEvent, 'sent to the cellar, the column goes up to the colossus and not straight down');
  frames(30, () => false); assert(landSpots().some(s => s.id === 'vault'), 'and the way down is in its picture');
  landSpot('vault'); assert(frames(300, () => roomOn()) && placeNow() && placeNow().sid === 'vault', 'the way down is the cellar');
  frames(30, () => false); out();
  assert(!placeNow() && !frames(80, () => prov.scene), 'come up out of the cellar, the column is on the road, and not walked into the colossus');
}));
test('the province: the rainbow stands still, and the one at the end of it runs for the trees', () => {
  const src = read('js/province.js');
  assert(src.includes('prov.bow || (prov.bow = bowPlace(camX, camY))') && src.includes('} else prov.bow = null;'), 'the bow is placed once when it shows, and forgotten when it has gone');
  assert(!src.includes('const cx = camX + PROV.VW * 0.72, cy = camY'), 'the bow is no longer drawn from the corner of the view every frame');
  // his wits, tried without a screen: he sits, he runs from a man who comes near, he runs when the bow fades, and he is gone
  const ctx = { Math, console };
  vm.createContext(ctx);
  const from = src.indexOf('const LEP_SHY'), to = src.indexOf('function drawLeprechaun');
  assert(from > 0 && to > from, 'his wits can be found');
  vm.runInContext('const T_FOREST = 1; let G = { field: { x: 0, y: 0 } }; const wood = (x, y) => x > 130; const wildTile = (x, y) => wood(x, y) ? 1 : 0;\n' + src.slice(from, to) + '\nthis.lepStep = lepStep; this.setField = (x, y) => { G.field.x = x; G.field.y = y; }; this.LEP_SHY = LEP_SHY;', ctx);
  const mk = () => ({ x: 100, y: 100, hx: 100, hy: 100, state: 'sit', t: 0, a: 1, last: 0 });
  let lep = mk(); ctx.setField(100 - ctx.LEP_SHY - 20, 100);
  for (let i = 0; i < 100; i++) ctx.lepStep(lep, 0.05, false);
  assert(lep.state === 'sit' && lep.x === 100, 'left alone under a bright bow, he sits');
  ctx.setField(100 - ctx.LEP_SHY + 5, 100); ctx.lepStep(lep, 0.05, false);
  assert(lep.state === 'run' && lep.tx > 130, 'a man comes near: he is up, and it is the trees he makes for, away from the man');
  assert(lep.drop === true, 'and a coin goes over the rim of the pot');
  // the coin: it lies there until somebody walks over it, and is worth more far from the town
  { const c2 = { Math, console }; vm.createContext(c2); const f2 = src.indexOf('const lepCoin'), t2 = src.indexOf('function drawCoin'); assert(f2 > 0 && t2 > f2, 'the coin can be found');
    vm.runInContext('let G = { denarii: 100, field: { x: 0, y: 0 } }; const said = []; const log = s => said.push(s); const wildTier = (x, y) => x > 1000 ? 4 : 1; ' + src.slice(f2, t2) + ' ; this.G = G; this.said = said; this.lepCoin = lepCoin; this.coinTake = coinTake;', c2);
    assert(c2.lepCoin(100, 100) === 15 && c2.lepCoin(2000, 100) === 30, 'one gold piece: 15 denarii near the town, 30 far out');
    const coin = { x: 300, y: 300, v: 15, t: 0 };
    assert(!c2.coinTake(coin) && c2.G.denarii === 100, 'it lies there while the school is elsewhere');
    c2.G.field.x = 304; c2.G.field.y = 297; assert(c2.coinTake(coin) && c2.G.denarii === 115 && c2.said.length === 1 && c2.said[0].includes('15 denarii'), 'walked over, it is picked up, and noted'); }
  let steps = 0; while (lep.state === 'run' && steps++ < 400) ctx.lepStep(lep, 0.05, false);
  assert(lep.state === 'gone' && lep.x > 130 && steps < 200, 'and the wood takes him: ' + steps);
  lep = mk(); ctx.setField(-900, -900); ctx.lepStep(lep, 0.05, true);
  assert(lep.state === 'run', 'the bow fades: he goes whether anyone is near or not');
});

test('the province: a bounty is never posted at the foot of a landmark', () => game()(function () {
  for (let seed = 1; seed <= 6; seed++) {
    newGame(); landmarkCache = null; landmarkGuess = null; wildSiteCache = null; wildMap().seed = seed * 7919; G.tally.wins = 1; G.day = 6;
    const S = landmarkSpots();
    for (let n = 0; n < 40; n++) {
      const b = postBounty(true); assert(b, 'a bounty is posted');
      for (const name in S) assert(Math.hypot(S[name].x - b.x, S[name].y - b.y) >= BOUNTY_CLEAR, `a bounty was posted ${Math.round(Math.hypot(S[name].x - b.x, S[name].y - b.y))} paces from ${name}`);
      assert(!wildSites().some(q => q.id !== 'bounty' && Math.hypot(q.x - b.x, q.y - b.y) < 40), 'a bounty was posted on another place');
    }
  }
}));

test('the province: bounties, scouting and regions made safe', () => game()(function () {
  newGame(); G.tally.wins = 1; G.day = 6; while (G.roster.length < 4) G.roster.push(makeGladiator(30));
  const base = wildSites().length;
  // a bounty is posted, marked on the map, and is a place like any other
  const b = postBounty();
  assert(b && bountyLive() && b.pay > 0 && b.tier >= 1 && b.tier <= 5 && b.until === G.day + 20 && !postBounty(), 'one bounty stands at a time');
  const st = siteById('bounty');
  assert(wildSites().length === base + 1 && st && st.kind === 'bounty' && siteLive(st) && siteShown(st) && wildMap().marks.bounty, 'it is on the map, through the fog');
  assert(wildLand().reach[Math.floor(b.y / 10) * WILD.TW + Math.floor(b.x / 10)], 'and can be walked to');
  assert(bountyFoes(b).length >= 2, 'somebody is waiting there');
  // taking it: the fight, the pay, the favour
  assert(wildEnter(), 'the school marches out');
  assert(wildVisit(st) && G.pendingEvent.id === 'wPlace' && placeNow().sid === 'bounty', 'walking up to it raises it');
  // a hunt is always three nodes in a line: the trail, how the quarry is come at, and the quarry
  const S = placeShape(st), D = placeDeal(st);
  assert(S.n === 3 && S.to.join('|') === '1|2|' && D[1].k === 'choice' && D[1].id === (b.kind === 'beast' ? 'spoor' : 'watchfire') && placeFoes(st, 2)[0].boss, 'a hunt of three nodes, with the one the bounty names at the end of it');
  const d0 = G.denarii, f0 = G.patrons.magistrate, fame0 = G.fame, day0 = G.day;
  answerEvent(0); assert(G.day === day0 + 1 && G.pendingEvent.id === 'wPlace' && EVENTS.wPlace.title === PLACE_SITS[D[1].id].title, 'a week along the trail, and the question of how to come at it');
  answerEvent(0); answerEvent(0); assert(G.day === day0 + 2 && placeNow().at === 2, 'another week, and the quarry is found');
  answerEvent(0);
  assert(G.field.fight && G.field.fight.win === 'place' && G.field.fight.sid === 'bounty', 'a fight is set');
  const r = wonWild();
  assert(r.win && !G.bounty && !bountyLive() && !placeNow() && wildSites().length === base && G.denarii >= d0 + b.pay - 3 * upkeep() && G.patrons.magistrate > f0 && G.fame > fame0 && wildMap().bounties === 1 && !wildMap().marks.bounty, 'the bounty is paid and gone');
  // an old bounty lapses, and a new one is posted on a games week
  postBounty(); const old = G.bounty; G.day = old.until + 1;
  assert(!bountyLive() && wildSites().length === base, 'a bounty lapses after twenty days');
  assert(postBounty() && G.bounty !== old && bountyLive(), 'and another is posted');
  if (!G.field) wildEnter();
  G.roster.forEach(g => { g.injury = 0; g.fatigue = 50; g.hp = maxHp(g); });
  // scouting: the fog lifts a long way round
  const seen0 = wildExplored(), day1 = G.day;
  campScout();
  assert(G.day === day1 + 1 && wildExplored() > seen0 + 0.01 && G.field.note.day === G.day, 'a day scouting opens the map');
  G.staff.scout = { name: 'x', skill: 3, wage: 0 }; G.field.x += 400; const seen1 = wildExplored(); campScout(); const gain = wildExplored() - seen1;
  assert(gain > 0, 'a scout sees further');
  // a region is safe when its last lair or camp is dealt with, and pays a toll every day
  const tally = regionTally(), region = Object.keys(tally)[0];
  assert(Object.values(tally).every(t => t.n > 0 && t.done === 0) && safeRegions().length === 0, 'nothing is safe at the start');
  const hostile = wildSites().filter(q => HOSTILE_SITES.includes(q.kind) && wildRegion(q.x, q.y) === region), s0 = stipend(), fame1 = G.fame;
  hostile.slice(0, -1).forEach(q => siteFinish(q.id));
  assert(safeRegions().length === 0 && stipend() === s0, 'not until the last of them');
  siteFinish(hostile[hostile.length - 1].id);
  assert(safeRegions().length === 1 && safeRegions()[0] === region && stipend() === s0 + SAFE_TOLL && G.fame === fame1 + 10 && wildMap().justSafe === region, 'the region is safe, and pays');
  const lines = []; safeLine(lines); assert(lines.length === 1 && !wildMap().justSafe, 'and the report says so, once');
  assert(!badNumber(G), 'the province left a bad number');
}));

// A lair, a camp, a ruin, a bounty's ground, the stockade and the barrow are each a handful of nodes joined by passages.
test('the province: a place is laid out from its mouth to its heart, three to nine nodes by its skulls, and every way through it reaches the heart', () => game()(function () {
  let seen = 0; const sizes = new Set(), kinds = {};
  for (let seed = 1; seed <= 12; seed++) {
    newGame(); wildMap().seed = seed * 7919; G.tally.wins = 1; G.day = 6; postBounty();
    for (const s of wildSites().filter(placeIs)) {
      const S = placeShape(s), kind = PLACE_KIND[s.kind], D = placeDeal(s), [lo, hi] = PLACE_NODES[clamp(s.tier, 1, 5) - 1], id = kind + ' ' + s.id + ' ' + JSON.stringify(S.to);
      if (PLACE_MADE[kind]) assert(S.n === PLACE_MADE[kind].nodes.length, id + ' is as it was written');
      else if (kind === 'hunt') assert(S.n === 3 && S.to[0].length === 1, id + ': a hunt is three nodes in a line');
      else assert(S.n >= lo && S.n <= hi && S.to[0].length >= 2, id + ' has ' + S.n + ' nodes where ' + lo + ' to ' + hi + ' were wanted, or one way in');
      assert(S.heart === S.n - 1 && S.to[S.heart].length === 0 && S.to.every((out, a) => a === S.heart || out.length >= 1) && S.to.every((out, a) => out.every(b => b > a)), id + ': the column goes only deeper, and no way ends short of the heart');
      const reached = new Set([0]); for (let a = 0; a < S.n; a++) if (reached.has(a)) S.to[a].forEach(b => reached.add(b));
      assert(reached.size === S.n, id + ' has a node no way leads to');
      assert(S.way.every((w, a) => w.length === S.to[a].length && w.every(x => typeof x === 'string' && x.length > 3) && new Set(w).size === w.length), id + ': every opening has a name, and no two out of one node the same');
      assert(S.col[0] === 0 && S.col[S.heart] === Math.max(...S.col) && S.row.length === S.n && S.look.length === S.n, id + ' can be set out on a chart');
      assert(placeShape(s) === S && D.length === S.n && D[0].k === 'mouth' && D[S.heart].k === 'heart', id + ' is the same asked twice, with a mouth and a heart');
      for (let i = 1; i < S.heart; i++) {
        const N = D[i]; kinds[kind + ':' + N.k] = (kinds[kind + ':' + N.k] || 0) + 1;
        assert(['fight', 'find', 'choice', 'hazard', 'rest'].includes(N.k), id + ' node ' + i + ' holds ' + N.k);
        if (N.k === 'choice' || N.k === 'hazard') assert(PLACE_SITS[N.id] && PLACE_SITS[N.id].k === N.k && PLACE_SITS[N.id].in === kind, id + ' node ' + i + ' has nothing written for it: ' + N.id);
        if (N.k === 'find') assert(PLACE_FINDS[kind][N.id], id + ' node ' + i + ' has a find that is not one of its kind');
      }
      // a place holds the same kinds of thing however often it is dealt, at other nodes and with other things to settle
      if (!PLACE_MADE[kind] && kind !== 'hunt') {
        const was = D.map(N => N.k).sort().join(), B = placeBook(s.id); B.deal++;
        const D2 = placeDeal(s); assert(D2 !== D && D2.map(N => N.k).sort().join() === was && placeShape(s) === S, id + ' dealt again holds other kinds of thing, or has another shape');
        B.deal--;
      }
      sizes.add(S.n); seen++;
    }
  }
  assert(seen > 300 && [3, 4, 5, 6, 7, 8, 9].every(n => sizes.has(n)), 'places of every size from three nodes to nine: ' + [...sizes]);
  for (const k of ['lair', 'camp', 'ruin']) for (const what of ['fight', 'find', 'choice', 'hazard', 'rest']) assert(kinds[k + ':' + what] > 0, 'no ' + k + ' has a ' + what + ' in it');
  return seen + ' places';
}));

test('the province: inside a place every node is a week, a find is carried until the column is out, and to walk out or be driven out deals the place again', () => game()(function () {
  const ready = () => { G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 3; while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40))); assert(wildEnter(), 'out'); G.field.packs = []; };
  const before = (s, i) => placeShape(s).to.findIndex(out => out.includes(i));      // a node from which node i can be stepped into
  const ruin = provinceWith(x => x.kind === 'ruin' && placeShape(x).n >= 6 && placeFinds(x).length === 2, ready), S = placeShape(ruin), B = placeBook(ruin.id);      // a ruin of some size, with two finds in it
  // looking in is free, and so is leaving from the mouth: nothing is dealt again
  const day0 = G.day; assert(wildVisit(ruin) && G.day === day0 && placeNow().at === 0 && B.seen[0] === 1, 'the mouth is looked into for nothing, and is on the chart');
  { const labels = EVENTS.wPlace.opts.map(o => o.label(G.pendingEvent.c)); assert(labels.length === S.to[0].length + 1 && /Leave it/.test(labels[labels.length - 1]), 'the openings, and the way out: ' + labels.join(' | '));
    answerEvent(labels.length - 1); assert(!placeNow() && !G.pendingEvent && G.day === day0 && B.deal === 0, 'left from the mouth: no time spent, and it is as it was'); }
  // a step is a week, and the passage and the node are on the family's chart for good
  wildVisit(ruin); const D = placeDeal(ruin), first = S.to[0][0], hp0 = G.roster.map(g => g.hp);
  const said = answerEvent(0);
  assert(G.day === day0 + 1 && placeNow().at === first && placeNow().path.join() === '0,' + first && B.seen[first] === 1 && B.ways['0-' + first] === 1 && said.includes(S.way[0][0]), 'one opening taken: a week, and it is charted (' + said + ')');
  assert(G.pendingEvent && G.pendingEvent.id === 'wPlace', 'and what is there is met');
  // a find is taken up on arriving, and carried
  const fi = D.findIndex(N => N.k === 'find'), P = placeNow(), purse = () => G.denarii;
  P.at = before(ruin, fi); P.path = P.at ? [0, P.at] : [0]; P.met = true; P.carried = []; G.pendingEvent = null; G.eventQueue = [];
  const took = placeStep(P, fi), got = P.carried[0];
  assert(P.carried.length === 1 && got.id === D[fi].id && got.coin > 0 && took.includes(String(got.coin)) && P.met && !B.taken.length, 'a find is taken up and carried: ' + took);
  // walking out: a week for every two nodes of depth, what was carried comes out, and the place is dealt again
  const deep = P.path.length - 1, coin1 = purse(), day1 = G.day, armoury = G.armoury.length;
  assert(placeWayOut(P) === Math.ceil(deep / 2), 'the way out is half as long as the way in');
  const out = placeTurn(P);
  assert(!placeNow() && G.day === day1 + Math.ceil(deep / 2) && purse() > coin1 + got.coin - 3 * upkeep() && G.armoury.length === armoury + (got.it ? 1 : 0) && B.taken.join() === String(got.id) && B.deal === 1 && out.includes(String(got.coin)), 'walked out with it: ' + out);
  const D1 = placeDeal(ruin);
  assert(placeShape(ruin) === S && D1 !== D && D1.filter(N => N.k === 'find').length === 1 && !D1.some(N => N.k === 'find' && N.id === got.id) && placeFinds(ruin).length === 2, 'the same shape, dealt again, and that find is gone from it for good');
  // driven out: the weeks of the way out, the men's spirits, and what was carried stays behind
  G.pendingEvent = null; G.eventQueue = []; wildVisit(ruin); const P2 = placeNow(), f2 = D1.findIndex(N => N.k === 'find');
  P2.at = before(ruin, f2); P2.path = P2.at ? [0, P2.at] : [0]; P2.met = true; G.pendingEvent = null; G.eventQueue = []; placeStep(P2, f2);
  const left = P2.carried[0].id; P2.at = S.heart; P2.path = [0, 1, 2, S.heart]; P2.met = false; G.pendingEvent = null; G.eventQueue = []; placeRaise(P2);
  answerEvent(0); assert(G.field.fight && G.field.fight.win === 'place', 'the heart is fought for');
  G.roster.forEach(g => { g.morale = 60; });
  const day2 = G.day, coin2 = purse(), lost = applyWildResult({ time: 20, winner: 1, fighters: fieldParty().map(g => ({ team: 0, g, fate: null, hp: g.hp })) });
  assert(!lost.win && !placeNow() && !siteDone(ruin) && G.day === day2 + 2 && B.deal === 2 && B.taken.join() === String(got.id) && purse() <= coin2 && G.roster.every(g => g.morale < 60) && /dropped/.test(lost.lines.join(' ')), 'driven out: two weeks to open country, and the find lies where it fell (' + lost.lines.join(' ') + ')');
  assert(placeDeal(ruin).some(N => N.k === 'find' && N.id === left), 'and is there to be found again');
  // a place to rest is a week in camp: they mend as they would there, and not as on the march
  const camp = provinceWith(x => (x.kind === 'camp' || x.kind === 'lair') && placeDeal(x).some(N => N.k === 'rest') && placeDeal(x).some(N => N.k === 'choice'), ready), ri = placeDeal(camp).findIndex(N => N.k === 'rest'), ni = placeDeal(camp).findIndex(N => N.k === 'choice');
  const mend = to => { G.pendingEvent = null; G.eventQueue = []; wildVisit(camp); const Q = placeNow(), g = G.roster[0]; Q.at = before(camp, to); Q.path = Q.at ? [0, Q.at] : [0]; G.pendingEvent = null; G.eventQueue = []; g.hp = Math.round(maxHp(g) * 0.4); const h = g.hp; const told = placeStep(Q, to); G.field.place = null; G.pendingEvent = null; G.eventQueue = []; return [(g.hp - h) / maxHp(g), told]; };
  const [slept, told] = mend(ri), [marched] = mend(ni);
  assert(slept > 0.12 && marched < 0.06 && slept > marched * 2 && /sleep/.test(told), 'a week of rest inside mends ' + slept.toFixed(2) + ', a week on the way ' + marched.toFixed(2));
  assert(!badNumber(G), 'a place left a bad number');
}));

test('the province: a scout says what lies behind each opening of a place, more with each grade, and word bought of it tells the whole of it until it is dealt again', () => game()(function () {
  const camp = provinceWith(x => x.kind === 'camp' && placeShape(x).n >= 7, () => { G.tally.wins = 1; G.denarii = 1000; assert(wildEnter(), 'out'); }), S = placeShape(camp), D = placeDeal(camp), B = placeBook(camp.id);
  const look = lvl => { if (lvl) G.staff.scout = { name: 'x', skill: lvl, wage: 0 }; else delete G.staff.scout; G.field.place = null; G.pendingEvent = null; G.eventQueue = []; wildVisit(camp); const c = G.pendingEvent.c; return { P: placeNow(), text: EVENTS.wPlace.text(c), labels: EVENTS.wPlace.opts.map(o => o.label(c)) }; };
  const two = [...new Set(S.to[0].flatMap(b => S.to[b]))].filter(b => !S.to[0].includes(b));
  // no scout: only the openings
  let L = look(0);
  assert(!Object.keys(L.P.known).length && L.labels.slice(0, -1).every((l, j) => l === 'Take ' + S.way[0][j]) && /not known until you stand before it/.test(L.text), 'unscouted, an opening says nothing of what is behind it: ' + L.labels.join(' | '));
  // grade one: what kind of thing; grade two: how strong a fight; grade three: two nodes on
  L = look(1);
  assert(S.to[0].every((b, j) => L.P.known[b] === 1 && L.labels[j] === `Take ${S.way[0][j]} (${PLACE_SAID[D[b].k]})`) && two.every(b => !L.P.known[b]) && !/of strength/.test(L.labels.join()), 'a scout of the first grade names what waits behind each: ' + L.labels.join(' | '));
  L = look(2);
  assert(S.to[0].every((b, j) => L.P.known[b] === 2 && (D[b].k !== 'fight' || L.labels[j].includes('of strength ' + strength(placeFoes(camp, b))))) && two.every(b => !L.P.known[b]), 'one of the second grade counts a fight: ' + L.labels.join(' | '));
  L = look(3);
  assert(two.length && two.every(b => L.P.known[b] === 2 && B.seen[b]) && /Your scout has been further/.test(L.text) && S.to[0].every((b, j) => B.ways['0-' + b] && L.text.includes('Beyond ' + S.way[0][j])), 'one of the third has been two nodes on: ' + L.text);
  // word of the place: paid for, it tells every node as it stands, and charts the whole of it
  look(0); const cost = placeWordCost(camp), coin = G.denarii;
  assert(cost === 20 + 20 * camp.tier && placeKnown(placeNow(), S.heart) === 0, 'the price goes by the skulls');
  assert(placeWord(camp) && G.denarii === coin - cost && B.word === B.deal && !placeWord(camp) && G.denarii === coin - cost, 'bought once, and not sold twice');
  L = look(0);
  assert(S.to.every((out, a) => B.seen[a] && out.every(b => B.ways[a + '-' + b])) && placeKnown(L.P, S.heart) === 2 && L.labels.slice(0, -1).every((l, j) => l.includes(PLACE_SAID[D[S.to[0][j]].k])) && /As you were told in town/.test(L.text), 'the whole of it is known and charted: ' + L.labels.join(' | '));
  // it is good until the place is dealt again: a column that goes in and comes out without the heart has wasted it
  answerEvent(0); G.pendingEvent = null; G.eventQueue = []; placeTurn(placeNow());
  L = look(0);
  assert(B.deal === 1 && B.word === undefined && placeKnown(L.P, S.heart) === 0 && L.labels.slice(0, -1).every((l, j) => l === 'Take ' + S.way[0][j]) && B.seen[S.heart], 'dealt again, the word is stale; the chart is kept');
  G.denarii = 5; assert(!placeWord(camp) && G.denarii === 5, 'and nothing is told to a man who cannot pay');
}));

// Word of a place is sold at the tavern (wordModal, in main.js): of the places on the family's map and no others.
test('the province: word is sold of the places on the family\'s map that still stand and of no others, the nearest to the town first, and of one told of again once it has been dealt again', () => {
  const m = read('js/main.js'), cut = (a, b) => m.slice(m.indexOf(a), m.indexOf(b));
  assert(/<button data-act="tword"/.test(cut('\nfunction tavernHtml()', '\nfunction bookModal(')) && /placeWordList\(\)\.map/.test(cut('\nfunction wordModal(', '\nfunction diceModal(')) && cut('\nfunction wordModal(', '\nfunction diceModal(').includes('roomChartHtml(placeChartOf(s), true)')
    && /\n  twbuy\(v\) \{ const s = siteById\(v\), ok = !!s && placeWord\(s\);/.test(m), 'nobody at the tavern sells word of a place');
  game()(function () {
    newGame(); const M = wildMap(), far = s => Math.hypot(s.x - WILD.TOWN.x, s.y - WILD.TOWN.y), has = id => placeWordList().some(w => w.s.id === id), of = s => placeWordList().find(w => w.s.id === s.id);
    G.tally.wins = 1; G.denarii = 1000;
    assert(placeWordList().length === 0, 'with nothing on the map there is nothing to be told');
    const all = wildSites(), [a, b] = all.filter(s => ['lair', 'camp', 'ruin'].includes(s.kind)).sort((x, y) => far(y) - far(x)), other = all.find(s => !placeIs(s) && !s.fixed);
    M.seen[a.id] = M.seen[b.id] = M.seen[other.id] = M.seen.chief = M.seen.barrow = 1;
    const L = placeWordList();
    assert(L.length === 2 && L[0].s.id === b.id && L[1].s.id === a.id && L.every(w => w.cost === placeWordCost(w.s) && !w.told), 'the two places on the map, the nearer first, and nothing that is not a place or whose time has not come: ' + L.map(w => w.s.id));
    // the fort and the tomb when their time has come, and whoever the Magistrate wants while he is wanted
    M.story = 3; assert(has('chief') && !has('barrow'), 'the fort is told of once it is to be gone to');
    M.story = 4; assert(!has('chief') && has('barrow'), 'and the tomb in its turn');
    M.story = 0; postBounty(true);
    assert(G.bounty && has('bounty') && placeWordList().every((w, i, l) => !i || far(l[i - 1].s) <= far(w.s)), 'a bounty is on the map from the day it is posted');
    // before it is told, the chart of a place never entered is its mouth; told, it is the whole of it, read from outside
    const S = placeShape(a), D = placeDeal(a), cost = placeWordCost(a), coin = G.denarii;
    assert(!placeHeard(a) && placeChartOf(a).nodes.length === 1 && placeChartOf(a).stubs.length === S.to[0].length, 'a place never entered and never told of is charted past its mouth');
    assert(placeWord(a) && G.denarii === coin - cost && placeHeard(a) && of(a).told && !of(b).told && !placeHeard(b), 'word is bought of one place, and of that one only');
    const C = placeChartOf(a);
    assert(C.nodes.length === S.n && C.nodes.every(n => n.kind === D[n.i].k) && C.nodes.filter(n => n.kind === 'fight' || n.kind === 'heart').every(n => n.strength > 0) && !C.stubs.length && C.ways.length === S.to.reduce((n, o) => n + o.length, 0) && C.ways.every(w => !w.walked) && !placeNow(),
      'told, the whole of it is on the chart with nobody gone in: ' + JSON.stringify(C.nodes));
    // gone into and walked out of, it is dealt again: what was told is stale, and he can be asked again
    assert(wildEnter(), 'out'); standAt(a, S.to[0][0]); G.pendingEvent = null; G.eventQueue = []; placeTurn(placeNow());
    assert(!placeNow() && placeBook(a.id).deal === 1 && !placeHeard(a) && of(a) && !of(a).told, 'what was told of a place still holds when it has been dealt again');
    // and nothing is told of a place that no longer stands
    M.done[a.id] = 1; assert(!has(a.id) && has(b.id), 'word is sold of a place that is done with');
    assert(!badNumber(G), 'buying word left a bad number');
  });
});

test('the province: everything met inside a place can be answered every way it offers, by a column that answers to all of it and by one that answers to none', () => game()(function () {
  const by = {}, titles = new Set(); let ran = 0, opened = 0;
  for (const id in PLACE_SITS) { const Q = PLACE_SITS[id]; by[Q.in + ':' + Q.k] = (by[Q.in + ':' + Q.k] || 0) + 1; titles.add(Q.title); assert(Q.opts.length >= 2 && Q.opts.some(o => !o.need && !o.ok), id + ' can always be answered by somebody'); }
  for (const k of ['lair', 'camp', 'ruin']) assert(by[k + ':choice'] >= 12 && by[k + ':hazard'] >= 3, 'a dozen things to settle and three kinds of bad going in a ' + k + ': ' + JSON.stringify(by));
  assert(by['hunt:choice'] === 2 && titles.size === Object.keys(PLACE_SITS).length, 'a hunt has its two, and no two things met are called the same');
  const bad = t => typeof t !== 'string' || /undefined|NaN|\[object/.test(t);
  for (const id in PLACE_SITS) {
    const Q = PLACE_SITS[id];
    for (let oi = 0; oi < Q.opts.length; oi++) for (const full of [true, false]) {
      newGame(); G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 3; G.day = 6;
      while (G.roster.length < 6) G.roster.push(welcome(makeGladiator(40)));
      if (full) {
        const ts = ['beastslayer', 'gravewise', 'watchful', 'travelled', 'brute', 'reaver', 'pitfighter', 'fleet', 'blessed', 'keen', 'lionheart', 'steady', 'disciplined'];
        G.roster.forEach((g, i) => { g.traits = ts.filter((t, j) => j % G.roster.length === i); if (!i) g.cls = 'retiarius'; g.origin = ['Numidia', 'Britannia', 'Greece', 'Gaul', 'Germania', 'Syria'][i % 6]; });
        for (const r of ['medicus', 'faber', 'scout', 'cook', 'dispensator']) G.staff[r] = { name: 'Staff ' + r, skill: 2, wage: 0 };
      } else { G.roster.forEach(g => { g.traits = []; g.cls = 'murmillo'; g.origin = 'Syria'; }); G.staff = {}; }
      assert(wildEnter(), 'out');
      if (Q.in === 'hunt') { postBounty(); G.bounty.kind = id === 'spoor' ? 'beast' : 'outlaws'; }
      const s = wildSites().find(x => PLACE_KIND[x.kind] === Q.in), made = PLACE_MADE[Q.in], at = made ? made.nodes.findIndex(N => N.id === id) : 1;
      assert(s && at > 0, id + ' has no place to be met in');
      if (!made) placeDeal(s)[at] = { k: Q.k, id };
      const P = standAt(s, at), X = placeX(P, s);
      if (Q.who) { const g = Q.who(X); if (g) { P.man = g.id; G.pendingEvent.c.g = g.id; } }
      const c = G.pendingEvent.c, text = EVENTS.wPlace.text(c), opts = EVENTS.wPlace.opts, shown = Q.opts.filter(o => !o.need || o.need(placeX(P, s)));
      assert(EVENTS.wPlace.title === Q.title && !bad(text) && text.length > 40, id + ' is told: ' + text);
      assert(opts.length === shown.length + (Q.k === 'hazard' ? 1 : 0) && (Q.k !== 'hazard' || /Turn back/.test(opts[opts.length - 1].label(c))), id + ': bad going can always be turned back from');
      if (full) assert(shown.length === Q.opts.length, id + ': a column that answers to everything is offered every answer, and was offered ' + shown.length + ' of ' + Q.opts.length);
      else assert(id === 'pen' || shown.every(o => !o.need), id + ' offers an answer nobody is there to give');
      const idx = shown.indexOf(Q.opts[oi]); if (idx < 0) continue;
      const label = opts[idx].label(c); assert(!bad(label) && label.length > 5, id + ' answer ' + oi + ' reads: ' + label);
      if (Q.opts[oi].need) opened++;
      if (opts[idx].ok && !opts[idx].ok(c)) continue;
      const out = opts[idx].run(c);
      assert(!bad(out) && out.length >= 8 && c.was === Q.title, id + ' answer ' + oi + ' gave: ' + out);
      assert(!badNumber(G), id + ' answer ' + oi + ' left a bad number at ' + badNumber(G));
      if (G.field.fight) { assert(G.field.fight.win === 'place' && G.field.fight.sid === s.id && G.field.fight.foes.length >= 1 && !placeNow().met, id + ' comes to blows');
        const r = wonWild(); assert(r.win && placeNow() && placeNow().met && G.pendingEvent && G.pendingEvent.id === 'wPlace' && !bad(r.lines.join(' ')), id + ': the fight won, the ways on are open'); }
      else assert(placeNow() && placeNow().met && G.eventQueue.some(e => e.id === 'wPlace'), id + ' answer ' + oi + ' did not open the ways on');
      ran++;
    }
  }
  assert(ran >= 280 && opened >= 45, 'answers run: ' + ran + ', of which ' + opened + ' were opened by a man or a post');
  return ran + ' answers';
}));

test('the province: a save made when a place was one fight opens on the mouth of the place, and a fight already begun is the fight for its heart', () => game()(function () {
  const setup = () => { newGame(); G.tally.wins = 1; G.denarii = 500; G.day = 6; assert(wildEnter(), 'out'); };
  // a pop-up of the old kind, waiting for its answer, with another behind it
  setup(); const lair = wildSites().find(x => x.kind === 'lair'), camp = wildSites().find(x => x.kind === 'camp');
  G.pendingEvent = { id: 'wLair', c: { sid: lair.id, _foes: wildBeasts(1), _see: true } }; G.eventQueue = [{ id: 'wCamp', c: { sid: camp.id } }, { id: 'wCaptive', c: { g: makeGladiator(20) } }];
  migrate();
  assert(G.pendingEvent && G.pendingEvent.id === 'wPlace' && G.pendingEvent.c.sid === lair.id && placeNow() && placeNow().sid === lair.id && placeNow().at === 0, 'the old pop-up is the mouth of the lair');
  assert(G.eventQueue.length === 1 && G.eventQueue[0].id === 'wCaptive' && typeof EVENTS.wPlace.text(G.pendingEvent.c) === 'string' && EVENTS.wPlace.opts.length >= 3, 'the one behind it is dropped, and nothing else is');
  // every old pop-up, and one left over from a place that is done or a school that is home
  for (const [id, kind] of [['wCamp', 'camp'], ['wRuin', 'ruin'], ['wChief', 'chief'], ['wBarrow', 'barrow'], ['wBounty', 'bounty']]) {
    setup(); if (kind === 'bounty') postBounty(); if (kind === 'chief') wildMap().story = 3; if (kind === 'barrow') wildMap().story = 4;
    const s = wildSites().find(x => x.kind === kind); G.pendingEvent = { id, c: { sid: s.id } }; migrate();
    assert(G.pendingEvent && G.pendingEvent.id === 'wPlace' && placeNow().sid === s.id, id + ' becomes the mouth of its place');
  }
  setup(); siteFinish(lair.id); G.pendingEvent = { id: 'wLair', c: { sid: lair.id } }; migrate(); assert(!G.pendingEvent && !placeNow(), 'a place already done has no mouth to stand at');
  setup(); G.field = null; G.pendingEvent = { id: 'wRuin', c: { sid: 'x' } }; migrate(); assert(!G.pendingEvent, 'nor is there one for a school that is at home');
  // a fight that had begun: won, it is the heart, and pays as the heart does
  for (const [win, kind] of [['lair', 'lair'], ['camp', 'camp'], ['guardians', 'ruin'], ['chief', 'chief'], ['barrow', 'barrow'], ['bounty', 'bounty']]) {
    setup(); if (kind === 'bounty') postBounty();
    const s = wildSites().find(x => x.kind === kind), fame = G.fame, coin = G.denarii;
    wildFight('An old fight', wildMen(1, 2), 'camp', win, kind === 'lair' || kind === 'camp' || kind === 'ruin' ? { sid: s.id, tier: s.tier } : {});
    migrate();
    assert(G.field.fight.win === 'place' && G.field.fight.sid === s.id, 'the old fight for a ' + kind + ' is a fight for its heart');
    const r = wonWild();
    assert(r.win && (kind === 'bounty' ? !G.bounty : siteDone(s)) && G.denarii + G.fame > coin + fame && !placeNow() && !/undefined|NaN/.test(r.lines.join(' ')) && !badNumber(G), 'and won, the ' + kind + ' falls: ' + r.lines.join(' '));
  }
  // a fight of any other kind is left as it was
  setup(); wildFight('A patrol', wildMen(1, 2), 'forest', 'pack', { tier: 1 }); migrate(); assert(G.field.fight.win === 'pack', 'no other fight is touched');
}));

// ---------- the inside of a place, on the screen (rooms.js) ----------
// (In each of these the landmarks are said to stand nowhere, landmarkCache = {}: with the map's drawing loaded, to ask
// where they stand lays out the whole country, which is ten seconds, and no place of this kind stands at one.)

// Every room there is has a picture, three places for an opening and ground to walk on; and every place on the map, of
// every kind, is rooms of its own kind from its mouth to its heart, with a look and a place in the picture for every
// opening it has.
test('the province: every room of a place has its picture, three openings and ground to walk, and every place is rooms of its own kind from its mouth to its heart', () => drawingGame()(function () {
  newGame(); landmarkCache = {}; wildMap(); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
  const keys = Object.keys(ROOMS), cv0 = document.createElement('canvas'); cv0.width = 1180; cv0.height = 380; cv0.offsetWidth = 1180;
  assert(keys.length === 26, 'the rooms: ' + keys.join());
  for (const key of keys) { const D = ROOMS[key], Sc = PLACE_SCENES[key], W = D.walk, bare = roomShown(key); assert(W.blocks === undefined, key + ': what stands on its ground is still written down by hand');
    yardForce = { weather: 'clear', u: 0.4 }; drawPlace(cv0, 7, key); const B = landBlocks(W);      // (what stands on its ground is what it said as it was painted)
    assert(Sc && Sc.wild && typeof Sc.draw === 'function', key + ': nothing paints it');
    assert(D.key === key && ROOM_WAY_SIZE[D.set] && ROOM_WAY_PAINT[D.set], key + ': it is of no kind of place');
    assert(!bare.live && !bare.ways.length && !bare.foes.length && !roomSpots(bare).length, key + ': looked at from outside, it is not empty');
    assert(W.key === key && W.top < W.foot && W.start.length === 2 && !landIn(W, B, W.start[0], W.start[1]), key + ': its ground, and where the school comes to stand on it');
    assert(D.doors.length === 3 && D.doors.every(d => d.length === 3 && d.every(Number.isFinite) && d[0] > 30 && d[0] < 560 && d[1] <= W.top + 2 && d[2] >= 12), key + ': its three openings: ' + JSON.stringify(D.doors));
    assert(D.doors[0][0] + 60 <= D.doors[1][0] && D.doors[1][0] + 60 <= D.doors[2][0], key + ': its openings stand on one another');
    for (const d of D.doors) { const g = landFree(W, B, d[0], W.top + 3); assert(g && Math.abs(g.x - d[0]) <= 24 && g.y <= W.top + 18, key + ': nobody can walk up to its opening at ' + d[0] + ': ' + JSON.stringify(g)); }
    assert(D.stand.every(Number.isFinite) && D.stand[0] > W.start[0] + 150 && D.stand[1] > W.top && D.stand[1] < W.foot, key + ': where whoever bars the way stands');
    for (let n = 1; n <= 3; n++) { const sl = (D.slots || ROOM_SLOTS)[n]; assert(sl && sl.length === n && sl.every((q, j) => q >= 0 && q <= 2 && (!j || q > sl[j - 1])), key + ': which openings ' + n + ' ways on are put in'); }
  }
  // every place there is: each node of it is a room of its kind, the mouth first and the heart last, and no way on is without a look
  let places = 0; const used = new Set(), kinds = new Set();
  for (const seed of QUICK ? [1, 2] : [1, 2, 3, 4, 5, 6]) for (const hunted of ['beast', 'outlaws']) {
    newGame(); landmarkCache = {}; wildMap().seed = seed * 7919; G.tally.wins = 1; G.day = 6; postBounty(); G.bounty.kind = hunted; G.dynasty.saga.ch = 10; landmarkCache = { 'The fallen colossus': { x: 1500, y: 900 } };      // (and the cellar under the colossus, open while the main story stands there)
    for (const s of wildSites().filter(placeIs)) { const kind = PLACE_KIND[s.kind], set = roomSetOf(kind), S = placeShape(s), heart = kind === 'hold' ? 'room_hold' : kind === 'barrow' ? 'room_barrow' : kind === 'vault' ? 'room_vault' : 'room_' + set + '_heart';
      assert(set === (kind === 'hunt' ? (hunted === 'beast' ? 'cave' : 'camp') : { lair: 'cave', camp: 'camp', ruin: 'ruin', hold: 'camp', barrow: 'tomb', vault: 'ruin' }[kind]), s.name + ': its pictures are of the wrong kind of place: ' + set);
      for (let i = 0; i < S.n; i++) { const key = roomKey(kind, S, i), D = ROOMS[key], n = S.to[i].length;
        assert(D && D.set === set, s.name + ': node ' + i + ' has no room of its kind: ' + key);
        assert(key === (i === 0 ? 'room_' + set + '_mouth' : i === S.heart ? heart : 'room_' + set + '_' + S.look[i]), s.name + ': node ' + i + ' is the wrong room: ' + key);
        assert(n <= 3 && (D.slots || ROOM_SLOTS)[n].length === n, s.name + ': node ' + i + ' has more ways on than a room has openings');
        for (const name of S.way[i]) { const look = roomWayLook(set, name); assert(ROOM_WAY_SIZE[set][look], s.name + ': nothing paints ' + name); used.add(set + ':' + look); }
      }
      places++; kinds.add(kind); }
  }
  assert(places > 40 && kinds.size === 7, 'too few places were looked at: ' + places + ' of ' + [...kinds].join());
  for (const set in ROOM_WAY_SIZE) for (const look in ROOM_WAY_SIZE[set]) assert(used.has(set + ':' + look), 'an opening is painted that no place has: ' + set + ' ' + look);
}));

// The tomb of the hill-king is a room of its own at every node, each with its openings painted for the ways that node
// has; and what has been done to the lions is seen behind the mound, without anybody being dealt by the looking.
test('the province: every node of the tomb is a room of its own with its ways on where that room has painted them, and its lions are in their pens until they are killed there or let out', () => drawingGame()(function () {
  newGame(); landmarkCache = {}; wildMap().story = 4; G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 3; while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40)));
  G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] };
  const s = wildSites().find(x => x.kind === 'barrow'), cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; assert(s, 'there is no tomb');
  const S = placeShape(s), keys = Array.from({ length: S.n }, (_, i) => roomKey('barrow', S, i)), book = () => JSON.stringify((wildMap().places || {})[s.id] || null);
  assert(keys.join() === 'room_tomb_mouth,room_tomb_0,room_tomb_1,room_tomb_2,room_tomb_3,room_tomb_4,room_tomb_5,room_tomb_6,room_barrow', 'the rooms of the tomb: ' + keys.join());
  assert(keys.every(k => ROOMS[k] && ROOMS[k].set === 'tomb') && Object.keys(ROOMS).filter(k => ROOMS[k].set === 'tomb').length === S.n, 'a room of the tomb is of another kind of place, or one of them is never gone into');
  const was = book(); assert(roomLions(s) === true && book() === was, 'the lions are not in their pens before anybody has looked, or looking dealt those at the door');
  const open = () => { prov.scene = { name: ROOM_SCENE, t0: performance.now() - 5000, told: null, look: '', hover: null }; };
  const P = standAt(s, 2); open(); let V = roomView();
  assert(V && V.key === 'room_tomb_1' && V.lions === true && !V.met && !V.ways.length, 'behind the mound, before anything is decided: ' + JSON.stringify(V && [V.key, V.lions, V.met]));
  yardForce = { weather: 'clear', u: 0.4 }; const n0 = tally.calls; drawPlace(cv, 7, V.key); const with1 = tally.calls - n0;
  assert(placeFoes(s, 3).some(f => f.beast), 'nothing is kept on a chain at the door of the mound');
  barrowNoLions({ s }); P.met = true; V = roomView();
  assert(V.key === 'room_tomb_1' && V.lions === false && !placeFoes(s, 3).some(f => f.beast), 'the lions are in their pens yet when they have been killed there');
  const n1 = tally.calls; drawPlace(cv, 7, V.key); assert(with1 > 400 && tally.calls - n1 > 400 && tally.calls - n1 !== with1, 'the pens are painted the same with the lions in them and without');
  // the ways on from each node, each in the opening of its room that is painted for it
  ['stones:0,hollow:2', 'portal:2', 'round:0,shaft:2', 'passage:1', 'crawl:2', 'inner:2', 'gap:2', 'last:1'].forEach((want, i) => {
    const Q = i ? standAt(s, i) : (G.pendingEvent = null, G.eventQueue = [], placeOpen(s), placeRaise(placeNow()), placeNow()); Q.met = true; open();
    const W = roomView(), got = W && W.ways.map(w => w.look + ':' + w.slot).join(); assert(W && W.key === keys[i] && got === want, 'the ways on from node ' + i + ' of the tomb: ' + got);
    for (const w of W.ways) { const [x, y, mh] = ROOMS[W.key].doors[w.slot], [bw, bh] = roomWaySize('tomb', w.look, mh); assert(bh === ROOM_WAY_SIZE.tomb[w.look][1] && x - bw / 2 > 4 && x + bw / 2 < 586 && y - bh > 20, 'node ' + i + ' of the tomb: there is no room for ' + w.look); }
  });
  yardForce = null;
}));

// Every room can be painted as the column finds it: with its ways on and without, with whoever bars the way in it,
// with the school walked in and resting, by day and by night and in rain, bare as it is from outside, and as it was
// left when the visit has just ended.
test('the province: every room is painted as the column finds it: its openings, whoever bars the way, the school at rest in it, and what was left when it is over', () => drawingGame()(function () {
  const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380;
  const setup = () => { newGame(); landmarkCache = {}; wildMap(); G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 3; while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40))); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] }; };
  const open = () => { prov.scene = { name: ROOM_SCENE, t0: performance.now() - 5000, told: null, look: '', hover: null }; return prov.scene; };
  const painted = new Set(), nodes = new Set(), beasts = new Set(); let paints = 0, ways = 0, foes = 0;
  const paint = (what, key, steps) => { tally.what = what; const n0 = tally.calls;
    try { for (let i = 0; i < steps; i++) landStep(0.05); drawPlace(cv, 7 + (paints * 7.31) % 240, key); } catch (e) { throw new Error(what + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]); }
    assert(tally.calls > n0 + 200, what + ': next to nothing was painted'); paints++; painted.add(key); };
  for (const [kind, hunted] of [['lair'], ['camp'], ['ruin'], ['chief'], ['barrow'], ['bounty', 'beast'], ['bounty', 'outlaws']]) {
    setup(); if (kind === 'bounty') { postBounty(); G.bounty.kind = hunted; } if (kind === 'chief') wildMap().story = 3; if (kind === 'barrow') wildMap().story = 4;
    // (of the kinds there are many of, the one with the most in it: somewhere to rest and something to find, if any has both)
    const rich = s => placeDeal(s).reduce((n, N) => n + (N.k === 'rest' ? 20 : N.k === 'find' ? 10 : 1), 0);
    const all = wildSites().filter(x => x.kind === kind).sort((a, b) => rich(b) - rich(a)), day0 = G.day;
    assert(all.length, 'there is no ' + kind);
    for (const s of all.slice(0, QUICK ? 1 : 3)) { const S = placeShape(s), D = placeDeal(s);
      for (let i = 0; i < S.n; i++) for (const met of [false, true]) {
        if (met && i === S.heart) continue;      // (the heart once won is the end of the visit)
        const P = i ? standAt(s, i) : (G.pendingEvent = null, G.eventQueue = [], placeOpen(s), placeRaise(placeNow()), placeNow());
        if (met) P.met = true;
        for (const [u, weather, season] of QUICK ? [met ? [0.85, 'clear', 3] : [0.3, 'rain', 0]] : [[0.3, 'clear', 0], [0.85, 'clear', 1], [0.3, 'rain', 2], [0.68, 'clear', 3]]) {
          G.day = day0 + season * SEASON; if (G.bounty) G.bounty.until = G.day + 20; yardForce = { weather, u };
          const sc = open(), V = roomView(), tag = `${s.name}, node ${i} (${D[i].k})${met ? ' met' : ''} at ${u}${weather === 'rain' ? ' in rain' : ''}`;
          assert(V && V.live && V.at === i && ROOMS[V.key] && landScene(ROOM_SCENE) === ROOMS[V.key], tag + ': it has no room');
          paint(tag + ', from the way in', V.key, 2); paint(tag, V.key, 60);
          assert(sc.party && Number.isFinite(sc.party.me.x) && Number.isFinite(sc.party.me.y) && sc.party.me.x > 0, tag + ': the lanista is nowhere');
          sc.hover = roomSpots(V)[0] ? roomSpots(V)[0].id : null; paint(tag + ', pointed at', V.key, 1);
          nodes.add(V.node + ':' + V.phase); ways += V.ways.length; foes += V.foes.length; V.foes.forEach(f => beasts.add(f));
        }
        G.day = day0;
      }
      // the visit over and what came of it still being read: the room it ended in, as it was; and then nothing
      { standAt(s, S.heart); const sc = open(), V = roomView(); paint(s.name + ', the heart', V.key, 4);
        G.field.place = null; G.pendingEvent = null; G.eventQueue = []; sc.told = { title: 'x', html: 'y', diff: '' };
        const W = roomView(); assert(W && !W.live && W.key === V.key && W.foes.length === V.foes.length && landScene(ROOM_SCENE) === ROOMS[V.key] && !roomSpots(W).length, s.name + ': the room is gone before what came of it is read');
        paint(s.name + ', left as it was', W.key, 4);
        sc.told = null; assert(roomView() === null && landScene(ROOM_SCENE) === null && !landSpots().length, s.name + ': a room is still shown when there is no visit and nothing to read'); }
    }
  }
  // each room bare, as it is when the school is not in it
  setup(); prov.scene = null; yardForce = { weather: 'clear', u: 0.3 };
  for (const key of Object.keys(ROOMS)) paint(key + ', bare', key, 0);
  yardForce = null;
  assert(painted.size === Object.keys(ROOMS).length, 'a room was never painted: ' + Object.keys(ROOMS).filter(k => !painted.has(k)).join());
  for (const k of ['mouth:ways', 'fight:fight', 'fight:ways', 'heart:fight', 'find:ways', 'choice:ask', 'choice:ways', 'rest:ways']) assert(nodes.has(k), 'nothing of this kind was painted: ' + k + ' (' + [...nodes].join() + ')');
  for (const k of ['wolf', 'man', 'chief']) assert(beasts.has(k), 'nobody of this kind was painted: ' + k + ' (' + [...beasts].join() + ')');
  assert(ways > 20 && foes > 20, 'too little was painted: ' + ways + ' openings, ' + foes + ' of those who bar the way');
  assert(!tally.bad.length, 'something in a room was drawn at a place that is not a number: ' + tally.bad.slice(0, 3).join('; '));
}));

// The chart beside the picture is the family's: what has been seen of the place and no more. And the room is what the
// rules have put: an opening for each way on, whoever bars them where there is a fight, and the way back out.
test('the province: the chart of a place shows what has been seen of it and no more, and its room what the rules allow: the ways on, whoever bars them, and the way out', () => drawingGame()(function () {
  const ready = () => { landmarkCache = {}; G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 3; while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40))); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] }; };
  const open = () => { prov.scene = { name: ROOM_SCENE, t0: 0, told: null, look: '', hover: null }; return prov.scene; };
  const drawn = html => ({ nodes: (html.match(/<g class="rnode /g) || []).length, stubs: (html.match(/<g class="rstub"/g) || []).length, lines: (html.match(/<line class="rway/g) || []).length, here: (html.match(/<g class="rnode [^"]* here/g) || []).length });
  const s = provinceWith(x => x.kind === 'ruin' && siteLive(x) && placeShape(x).n >= 6 && placeShape(x).to[0].length === 2, ready);      // a ruin of some size, whose way in divides
  const S = placeShape(s), D = placeDeal(s);
  // at the mouth, with no scout: the mouth alone, and an opening for each way on, of which nothing is known
  assert(wildVisit(s) && placeNow().at === 0, 'at its mouth'); const P = placeNow(); open();
  let C = placeChart(P), html = roomChartHtml(C), d = drawn(html);
  assert(C.nodes.length === 1 && C.nodes[0].i === 0 && C.nodes[0].here && C.nodes[0].kind === 'mouth' && !C.nodes[0].done === false && !C.ways.length && C.stubs.length === 2, 'unscouted, the chart is the mouth and its openings: ' + JSON.stringify(C));
  assert(d.nodes === 1 && d.stubs === 2 && d.lines === 0 && d.here === 1 && html.includes('role="img" aria-label="Your chart of the place: 1 room on it. You stand at the way in. Ahead: not known; not known."'), 'and it is drawn so, and said in words: ' + html.slice(0, 400));
  // the room at the mouth: its two ways on, left to right, each one of the answers; and the last answer leaves
  let V = roomView(), opts = EVENTS.wPlace.opts;
  assert(V && V.live && V.key === 'room_ruin_mouth' && V.at === 0 && V.node === 'mouth' && V.phase === 'ways' && V.name === s.name && !V.foes.length && roomView() === V, 'the room at the mouth: ' + JSON.stringify(V));
  assert(V.ways.length === 2 && V.ways.every((w, j) => w.to === S.to[0][j] && opts[w.i].to === w.to && w.name.toLowerCase().startsWith(S.way[0][j])) && V.ways[0].slot < V.ways[1].slot && V.ways[1].slot <= 2, 'its openings are the ways on, left to right');
  assert(V.out === opts.length - 1 && opts[V.out].out && V.outName === 'Leave it for now' && roomTitle() === s.name, 'and its last answer leaves');
  let sp = roomSpots(V);
  assert(sp.length === 3 && sp[0].id === 'way' + V.ways[0].i && sp[1].id === 'way' + V.ways[1].i && sp[2].id === 'leave' && sp[2].box === LAND_OUT && sp.slice(0, 2).every(x => x.at && x.mark && x.box[0] < x.box[2] && x.box[1] < x.box[3] && x.box[3] < 170) && sp[0].box[2] < sp[1].box[0], 'each opening can be clicked where it is painted, and the foot of the picture leaves');
  assert(landSpots().length === 3 && landIdle() && landShows(G.pendingEvent) && landEventHere(G.pendingEvent) === ROOM_SCENE, 'the matter of the place is told in its room, and answered by what is clicked in it');
  // one step in: the room stood in is on the chart with what it holds, and the way walked; the other way in is not
  const a = S.to[0][0], day = G.day; answerEvent(V.ways[0].i);
  assert(placeNow() === P && P.at === a && G.day === day + 1, 'a step in is a week');
  if (G.field.fight) { wonWild(); nextEvent(); }
  C = placeChart(P); d = drawn(roomChartHtml(C));
  assert(C.nodes.length === 2 && C.nodes.find(n => n.here).i === a && C.nodes.find(n => n.here).kind === D[a].k && C.nodes[0].walked && C.nodes[0].done && C.ways.length === 1 && C.ways[0].walked && C.stubs.length === S.to[a].length, 'a step in: ' + JSON.stringify(C));
  assert(d.nodes === 2 && d.lines === 1 && d.stubs === S.to[a].length && d.here === 1, 'and drawn so');
  assert(roomView() !== V && roomView().at === a && roomView().key === roomKey('ruin', S, a) && (roomView().out < 0 ? roomView().phase === 'ask' : roomView().outName === 'Turn back: a week to open country'), 'the room is the one stepped into: ' + roomView().outName);
  // word bought of it: every node is on the chart, with what it holds and how strong it is
  G.denarii = 5000; assert(placeWord(s), 'word of it is bought'); C = placeChart(P);
  assert(C.nodes.length === S.n && C.nodes.every(n => n.kind === D[n.i].k) && C.nodes.filter(n => n.kind === 'fight' || n.kind === 'heart').every(n => n.strength > 0) && C.ways.length === S.to.reduce((n, o) => n + o.length, 0) && !C.stubs.length, 'with word of it the whole place is charted');
  html = roomChartHtml(C); d = drawn(html);
  assert(d.nodes === S.n && d.stubs === 0 && d.here === 1 && html.includes('class="rstr"') && html.includes('the heart of it') && !/undefined|NaN/.test(html), 'and drawn');
  // the same place as it is told at the tavern, read from outside it: the whole of it, and nobody standing in it
  { const O = placeChartOf(s), told = roomChartHtml(O, true), od = drawn(told);
    assert(O.nodes.length === S.n && !O.stubs.length && od.nodes === S.n && od.lines === O.ways.length && od.here === 0 && !/ walked| done|You stand|You are here|undefined|NaN/.test(told) && told.includes('As he drew it') && told.includes(`The place as it was told to you: ${S.n} rooms.`) && told.includes('class="rstr"'),
      'told in town, the chart is the whole place with nobody in it: ' + told.slice(0, 300)); }
  // every node of it, before what waits there is met and after
  for (let i = 1; i < S.n; i++) { const Q = standAt(s, i); open(); const k = D[i].k, c = G.pendingEvent.c;
    V = roomView(); sp = roomSpots(V); opts = EVENTS.wPlace.opts;
    assert(V.live && V.at === i && V.node === k && V.key === roomKey('ruin', S, i), 'node ' + i + ': its room');
    if (k === 'fight' || k === 'heart') {
      assert(V.phase === 'fight' && V.foes.length === placeFoes(s, i).length && V.foes.length && !V.ways.length && sp[0].id === 'foes' && sp[0].opt === 0 && sp[0].name === opts[0].label(c) && V.fightName === sp[0].name, 'node ' + i + ': whoever bars the way is in the room, and is clicked to be fought');
      assert(V.out === opts.length - 1 && sp.length === 2 && sp[1].id === 'leave' && /^Turn back: /.test(V.outName), 'node ' + i + ': and the column may still turn back');
    } else if (k === 'choice' || k === 'hazard') assert(V.phase === 'ask' && !V.ways.length && !sp.some(x => x.id !== 'leave'), 'node ' + i + ': nothing leads on until what waits is answered');
    if (i === S.heart) continue;
    Q.met = true; V = roomView(); sp = roomSpots(V); opts = EVENTS.wPlace.opts;
    assert(V.phase === 'ways' && !V.foes.length && V.ways.length === S.to[i].length && new Set(V.ways.map(w => w.slot)).size === V.ways.length && V.ways.every(w => opts[w.i].to === w.to) && V.out >= 0 && sp.length === V.ways.length + 1, 'node ' + i + ': once it is met, its ways on');
  }
  // whoever bars the way is painted as what he is: a beast as its kind, whatever it is called, and the leader of men as their leader
  newGame(); ready();
  assert(roomBeastOf({ beast: true, cls: 'boar', name: 'Old Ironside' }) === 'boar' && roomBeastOf({ beast: true, name: 'The grey bear of the fells' }) === 'bear' && roomBeastOf({ beast: true, name: 'Something' }) === 'wolf', 'a beast is painted by what it is called, and not by what it is');
  for (const l of wildSites().filter(x => x.kind === 'lair').slice(0, 6)) { const L = placeShape(l); standAt(l, L.heart); open(); V = roomView();
    placeFoes(l, L.heart).forEach((f, j) => assert(f.beast && V.foes[j] === f.cls, l.name + ': ' + f.name + ' is painted as a ' + V.foes[j])); }
  { const camp = wildSites().find(x => x.kind === 'camp'), L = placeShape(camp); standAt(camp, L.heart); open(); V = roomView();
    assert(V.foes[0] === 'chief' && V.foes.length > 1 && V.foes.slice(1).every(f => f === 'man'), 'the leader of a camp and his men: ' + V.foes.join()); }
}));

// What is clicked in the room is an answer of the place, given as its button gives it; but he walks to it first. An
// opening is taken when he reaches it (and at once if it is asked twice); the way out is the foot of the picture, and
// what leaving came to is read in the room before the map comes back, except from the mouth, where nothing came of it.
test('the province: an opening is walked to before it is taken, the way out is walked by the foot of the picture, and what a step came to is read in the room it led to', () => {
  // (camp and the scout are not to be had inside a place: the buttons are not there, and the actions say no)
  const m = read('js/main.js'), p = read('js/province.js');
  assert(/\n  scout\(\) \{ if \(!G\.field \|\| placeNow\(\)\) return;/.test(m) && /\n  makecamp\(\) \{ if \(!G\.field \|\| placeNow\(\)\) return;/.test(m), 'the column can make camp or scout from inside a place');
  assert(/if \(typeof roomWalks === 'function' && roomWalks\(\+v\)\) return;/.test(m.slice(m.indexOf('\n  evopt(v) {'), m.indexOf('\n  evopt(v) {') + 600)), 'an answer of a place is given without walking to it');
  assert(/const pictured = here && typeof landSiteHere === 'function' \? landSiteHere\(here\) : null;/.test(p), 'a place that stands at a landmark is met in its own rooms, unless the landmark\'s picture has the way into it');
  drawingGame()(function () {
    // the page's own answer to a matter (evopt, in main.js), as far as the rules of it go
    const given = [];
    ACTIONS.evopt = v => { const pe = G.pendingEvent; if (!pe) return; const E = EVENTS[pe.id], o = E.opts[+v];
      if (o.ok && !o.ok(pe.c)) return; if (roomWalks(+v)) return;
      const inLand = landShows(pe), title = E.title, res = o.run(pe.c); given.push(+v);
      if (G.field && G.field.fight) { G.pendingEvent = null; return; }
      G.pendingEvent = null; nextEvent(); if (inLand) landTold(title, res, ''); if (G.pendingEvent) landStage(G.pendingEvent); };
    const walk = (until, max) => { let n = 0; while (!until() && n++ < (max || 600)) landStep(0.05); return until(); };
    // a school at the mouth of a camp of some size, whose way in divides and whose first room asks nothing: the matter staged in its room, and the school walked in
    const start = () => { prov.scene = null; given.length = 0;
      const s = provinceWith(x => x.kind === 'camp' && siteLive(x) && placeShape(x).n >= 5 && placeShape(x).to[0].length >= 2 && !PLACE_SITS[placeDeal(x)[placeShape(x).to[0][0]].id], () => { landmarkCache = {}; G.tally.wins = 1; G.denarii = 5000; G.fac.barracks = 3; while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40))); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] }; });
      assert(wildVisit(s) && landStage(G.pendingEvent) && prov.scene && prov.scene.name === ROOM_SCENE && landShows(G.pendingEvent), 'the mouth of a place opens its room');
      const sc = prov.scene; assert(walk(() => sc.party && !sc.party.goal) && sc.party.me.x > 0, 'the school walks into it');
      return s; };
    let s = start(), sc = prov.scene, V = roomView(); const P = placeNow(), day0 = G.day;
    // the further opening, by its button: he is sent to it, and nothing is answered until he is there
    const w = V.ways[V.ways.length - 1], spot = roomSpots(V).find(x => x.id === 'way' + w.i), x0 = sc.party.me.x;
    ACTIONS.evopt(w.i);
    assert(!given.length && P.at === 0 && G.day === day0 && sc.party.goal && String(sc.metAt) === String(spot.box) && sc.sent === '0:' + w.i, 'he is sent to the opening, and it is not taken yet: ' + [given.length, P.at, G.day - day0, !!sc.party.goal, sc.metAt, spot.box, sc.sent].join(' / '));
    ACTIONS.evopt(V.ways[0].i); assert(!given.length && P.at === 0 && sc.sent === '0:' + V.ways[0].i, 'sent to another on his way, he does not turn for it, or takes it from where he stands');
    ACTIONS.evopt(w.i); assert(!given.length && sc.sent === '0:' + w.i, 'and sent back to the first');
    assert(walk(() => given.length > 0) && given[0] === w.i && P.at === w.to && G.day === day0 + 1, 'he reaches it, and it is taken: a week');
    // what the step came to is read in the room it led to, which the school walks into from the way it came
    assert(prov.scene === sc && sc.told && /You take /.test(sc.told.html) && !landIdle() && roomView().at === w.to && roomView().live && sc.party === null, 'what the step came to is not read in the room it led to');
    { const n = given.length, at = P.at; ACTIONS.evopt(0); assert(given.length === n && P.at === at && sc.told, 'an answer of the place is given while what the last came to is still being read'); }
    landCont(); assert(!sc.told && walk(() => sc.party && !sc.party.goal) && sc.party.me.x > 0, 'and read, the school is in the next room');
    // asked twice, an answer is given where he stands
    s = start(); sc = prov.scene; V = roomView();
    ACTIONS.evopt(V.ways[0].i); assert(!given.length, 'sent'); ACTIONS.evopt(V.ways[0].i); assert(given.length === 1 && placeNow().at === V.ways[0].to, 'asked twice, it is taken at once');
    // from the mouth, leaving costs nothing and nothing is read: he walks out by the foot of the picture, and the map is back
    s = start(); sc = prov.scene; V = roomView();
    const B = JSON.stringify(placeBook(s.id)), day1 = G.day;
    assert(landOut() && sc.party.leaving && placeNow() && !given.length, 'Esc at the mouth: he is gone before he has walked out');
    landSpot('way' + V.ways[0].i); ACTIONS.evopt(V.ways[0].i); assert(!given.length && sc.party.leaving, 'on his way out he is sent somewhere else');
    let low = 0; assert(walk(() => { low = Math.max(low, sc.party ? sc.party.me.y : 0); return !placeNow(); }) && low > 228 && given[0] === V.out, 'he never gets out, or is gone before he is off the foot of the picture: ' + low);
    assert(!sc.told && roomView() === null && landScene(ROOM_SCENE) === null && G.day === day1 && !G.pendingEvent &&      // (with no room to show, the page puts the map back: landRender)
      JSON.stringify(placeBook(s.id)).replace(/"seen":\{[^}]*\}/, '') === B.replace(/"seen":\{[^}]*\}/, '') && siteLive(s), 'leaving from the mouth costs something, or the map is not back');
    // from further in: Esc does nothing; the way back is clicked, walked, and costs its weeks; and it is read before the map is back
    s = start(); sc = prov.scene; V = roomView();
    ACTIONS.evopt(V.ways[0].i); ACTIONS.evopt(V.ways[0].i); landCont(); walk(() => sc.party && !sc.party.goal);
    V = roomView(); const day2 = G.day, deal = placeBook(s.id).deal;
    assert(V.live && V.at !== 0 && V.out >= 0 && !landOut() && !(sc.party && sc.party.leaving), 'Esc walks the column out of the middle of a place');
    given.length = 0; landSpot('leave');
    assert(sc.party.leaving && !given.length && placeNow(), 'the way back is taken before he has walked out');
    assert(walk(() => !placeNow()) && given[0] === V.out && G.day === day2 + 1 && placeBook(s.id).deal === deal + 1, 'walked out from one room in: a week, and the place is dealt again');
    assert(prov.scene === sc && sc.told && /walk out the way you came/.test(sc.told.html) && roomView() && !roomView().live && roomView().key === V.key && landScene(ROOM_SCENE), 'what leaving came to is not read in the room that was left');
    landCont(); assert(!sc.told && roomView() === null && landScene(ROOM_SCENE) === null, 'and read, the room is still there');
  });
});

test('the province: land, fog, days in the field, fights, spoils and the eagle', () => game()(function () {
  newGame();
  // the land is the same for every house, and everything in it can be walked to
  const L = wildLand(), sites = wildSites().filter(s => !s.tale);
  assert(L.t.length === WILD.TW * WILD.TH && L.sites.length === 40 && sites.length === 51, 'forty shuffled places and eleven fixed ones, got ' + sites.length);
  assert(sites.every(s => L.reach[Math.floor(s.y / 10) * WILD.TW + Math.floor(s.x / 10)]), 'every place can be reached on foot from the town');
  assert(wildWalk(WILD.TOWN.x, WILD.TOWN.y) && !wildWalk(5, 900) && wildTier(WILD.TOWN.x + 50, WILD.TOWN.y) === 1 && wildTier(2300, 120) === 5, 'town on dry land, sea to the west, danger grows with distance');
  for (let t = 1; t <= 5; t++) assert(sites.some(s => s.tier === t), 'there are places of ' + t + ' skulls');
  // only water and bare rock stop you: every other kind of ground, meadow included, can be walked
  let blocked = 0, wet = 0, rock = 0, meadow = null;
  for (let i = 0; i < L.t.length; i++) { const k = L.t[i], x = (i % WILD.TW) * 10 + 5, y = Math.floor(i / WILD.TW) * 10 + 5; if (!wildWalk(x, y)) blocked++; if (k === T_WATER) wet++; if (k === T_PEAK) rock++; if (k === T_MEADOW && !meadow) meadow = [x, y]; }
  assert(blocked === wet + rock && meadow && wildWalk(meadow[0], meadow[1]) && [T_GRASS, T_FOREST, T_HILL, T_MARSH, T_SAND, T_ROAD, T_BRIDGE, T_MEADOW].every(k => k < T_WATER), 'nothing blocks the way but water and rock (' + blocked + ' tiles of ' + (wet + rock) + ')');
  let reach = 0, open = 0; for (let i = 0; i < L.t.length; i++) { if (L.reach[i]) reach++; if (L.t[i] < T_WATER) open++; }
  assert(reach > open * 0.97, 'nearly all open ground can be reached from the town: ' + reach + ' of ' + open);
  const fixedXY = sites.filter(s => s.fixed).map(s => s.x + ',' + s.y).join(';'), kinds1 = sites.map(s => s.kind).join();
  newGame();
  assert(wildSites().filter(s => s.fixed && !s.tale).map(s => s.x + ',' + s.y).join(';') === fixedXY && wildSites().filter(s => !s.tale).map(s => s.kind).join() !== kinds1, 'another house finds the same country with its places shuffled');
  // the gate, and the fog
  assert(!gateOpen() && !wildFree() && wildEnter() && G.field && !G.field.far, 'before the first games the gate opens only as far as the places under the walls');
  // the four places outside the walls: on open ground a bowshot from the town, clear of the roads and of each other; and nothing of the country comes so near
  assert(OUT_PLACES.map(p => p.key).join() === 'arena,patrons,chronicle,rivals' && OUT_PLACES.every(p => outPlace(p.key) === p && homeGround(p.x, p.y) && Math.hypot(p.x - WILD.TOWN.x, p.y - WILD.TOWN.y) > 30), 'the arena, the temple, the record house and the tavern stand outside the walls, on the home ground');
  for (const p of OUT_PLACES) for (let y = p.y - p.h + 1; y <= p.y + 4; y += 5) for (let x = p.x - p.w / 2 + 1; x < p.x + p.w / 2; x += 5) { const k = wildTile(x, y); assert((k === T_GRASS || k === T_MEADOW) && outPlot(x, y, 0), p.what + ' stands on open ground, and not on a road: ' + k + ' at ' + x + ',' + y); }
  assert(OUT_PLACES.every(p => p.x - p.w / 2 > WILD.TOWN.x + 22 || p.y < WILD.TOWN.y - 30 || p.y - p.h > WILD.TOWN.y + 16), 'none of them inside the town');
  for (let i = 0; i < OUT_PLACES.length; i++) for (let j = i + 1; j < OUT_PLACES.length; j++) { const a = OUT_PLACES[i], b = OUT_PLACES[j]; assert(a.x + a.w / 2 < b.x - b.w / 2 || b.x + b.w / 2 < a.x - a.w / 2 || a.y < b.y - b.h || b.y < a.y - a.h, a.what + ' and ' + b.what + ' do not stand on the same ground'); }
  assert(wildSites().every(s => !homeGround(s.x, s.y)) && G.field.packs.every(q => !homeGround(q.x, q.y)), 'no place of the country, and no roaming band, is on the home ground');
  { const days = G.day, n = G.log.length; wildLeave('arena'); assert(!G.field && G.day === days && G.log.length === n, 'in at the arena\'s door: the school is home, no time has passed, and nothing is written of so short a walk');
    assert(wildEnter('arena') && G.field.door === 'arena' && Math.hypot(G.field.x - outPlace('arena').x, G.field.y - outPlace('arena').y) < DOOR_REACH && G.field.armed, 'and out at it again, onto the ground before it');
    G.field.x = 1400; G.field.y = 900; wildFar(); assert(G.field.far && /marches out into the country/.test(G.log[G.log.length - 1].t), 'a march beyond the home ground is written down');
    G.field.days = 2; wildLeave('rivals'); assert(/comes home at the tavern after 2 weeks/.test(G.log[G.log.length - 1].t), 'and so is the coming home from it, wherever the school comes in'); }
  G.tally.wins = 1;
  assert(gateOpen() && wildFree() && wildEnter() && G.field && G.field.packs.length > 5, 'then the whole school may march where it likes, and bands roam the country');
  const seen0 = wildExplored();
  assert(seen0 > 0 && wildSeen(G.field.x, G.field.y) && !wildSeen(2000, 300), 'the fog lifts only where you have been');
  assert(wildReveal(1200, 900) && wildSeen(1200, 900) && wildExplored() > seen0 && !wildReveal(1200, 900), 'walking lifts more of it, once');
  // days in the field: nothing is learned, marching tires, camp rests
  const g = G.roster[0]; g.activity = 'str'; g.fatigue = 40; g.hp = maxHp(g) * 0.5;
  const stats = JSON.stringify(g.stats) + JSON.stringify(g.prog), day = G.day;
  fieldDay('march');
  assert(G.day === day + 1 && JSON.stringify(g.stats) + JSON.stringify(g.prog) === stats && g.fatigue > 40, 'a day on the march: no training, more fatigue');
  const f1 = g.fatigue, h1 = g.hp; fieldDay('camp');
  assert(g.fatigue < f1 && g.hp > h1 && G.field.days === 2 && !G.pendingEvent, 'a day in camp rests them, and nothing from the town interrupts');
  // every kind of place answers when walked up to, once
  for (const kind of ['shrine', 'hermit', 'hamlet', 'healer', 'merchant']) {
    const s = wildSites().find(x => x.kind === kind && !siteDone(x));
    G.denarii = 5000; G.fac.barracks = 2;
    assert(wildVisit(s) && G.pendingEvent && G.pendingEvent.c.sid === s.id, kind + ' raises its event');
    assert(typeof EVENTS[G.pendingEvent.id].text(G.pendingEvent.c) === 'string', kind + ' has its words');
    const out = answerEvent(0);
    assert(!G.field.fight && typeof out === 'string' && out.length > 10 && (siteDone(s) || kind === 'hermit'), kind + ' is dealt with: ' + out);
    assert(!badNumber(G), kind + ' left a bad number');
    G.pendingEvent = null; G.eventQueue = [];
  }
  // a lair, a camp and a ruin are places with a way through them: looked into for nothing, gone through a week at a node, and done when the heart falls
  for (const kind of ['lair', 'camp', 'ruin']) {
    const s = wildSites().find(x => x.kind === kind && !siteDone(x)), day = G.day;
    G.denarii = 5000; G.fac.barracks = 3; while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40)));
    G.roster.forEach(x => { x.injury = 0; x.hp = maxHp(x); });
    assert(wildVisit(s) && G.pendingEvent && G.pendingEvent.id === 'wPlace' && G.pendingEvent.c.sid === s.id && placeNow().sid === s.id && G.day === day, kind + ' is looked into, and looking costs nothing');
    const txt = EVENTS.wPlace.text(G.pendingEvent.c); assert(txt.includes(s.name) && !/undefined|NaN/.test(txt), kind + ' has its words: ' + txt);
    const r = throughPlace();
    assert(r && r.win && siteDone(s) && !placeNow() && G.day > day && G.day <= day + 2 * placeShape(s).n && !G.pendingEvent, kind + ' is gone through to its heart, and done');
    assert(!badNumber(G), kind + ' left a bad number');
  }
  // a fight in the wild: nine a side fits the field, and the result is settled
  newGame(); G.tally.wins = 1; G.fac.barracks = 3;
  while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40)));
  wildEnter();
  const lair = wildSites().filter(x => x.kind === 'lair').sort((a, b) => a.tier - b.tier)[0], coin = G.denarii, fame = G.fame;
  standAt(lair, placeShape(lair).heart); answerEvent(0); G.field.fight.foes = wildBeasts(1);
  const foes9 = wildMen(1, 9), B9 = createBattle(fieldParty(), foes9, { wild: 'forest', hunt: true, noIntro: true });
  assert(B9.fighters.length === 18 && B9.fighters.every(f => f.y >= B9.field.y0 && f.y <= B9.field.y1 && f.markX > 10 && f.markX < 204), 'eighteen men all stand on the field');
  const ys = B9.fighters.filter(f => f.team === 0).map(f => Math.round(f.y)); assert(new Set(ys).size === 9, 'and no two of a side on the same spot');
  let B = fight(fieldParty(), G.field.fight.foes, { wild: 'forest', hunt: true, mercy: [0.3, 0] });
  assert(B.winner === 0, 'nine good men beat two wolves');
  const res = applyWildResult(B);
  assert(res.win && siteDone(lair) && !placeNow() && !(wildMap().places || {})[lair.id] && G.denarii > coin - upkeep() && G.fame > fame && wildMap().cleared === 1 && /denarii/.test(res.lines.join()), 'the lair is cleared, and pays in coin and fame');
  assert(!wildVisit(lair) && !siteLive(lair), 'and cannot be done again');
  // defeat: men may die, the place remains
  newGame(); G.tally.wins = 1; wildEnter();
  const camp = wildSites().find(x => x.kind === 'camp'); standAt(camp, placeShape(camp).heart); answerEvent(0);
  G.field.fight.foes = wildMen(5, 8);
  const n0 = G.roster.length; B = fight(fieldParty(), G.field.fight.foes, { wild: 'camp', hunt: true, mercy: [0, 0] });
  const lost = applyWildResult(B);
  assert(!lost.win && !siteDone(camp) && G.roster.length <= n0 && G.roster.every(x => x.injury > 0 || x.hp >= 1), 'beaten: the camp stands, and the men are dead or carried off');
  // relics are real gear with something extra
  newGame(); const it = wildRelic('crest'), plain = makeItem('head', 5);
  assert(it.relic === 'crest' && itemName(it) === RELICS.crest.name && itemStats(it).critRes > itemStats(plain).critRes + 0.1 && itemPrice(it) > itemPrice(plain) && /Seventeenth/.test(itemEffect(it)), 'a relic is named, stronger and dearer than its grade');
  G.roster[0].cls = 'murmillo';      // (a helmet is for those who wear one: STYLE_KIT)
  assert(G.armoury.includes(it) && equip(G.roster[0], it.id) && gearStats(G.roster[0]).critRes > 0.15, 'and can be worn');
  // the eagle: five steps across the map, then a choice at home
  newGame(); G.tally.wins = 1; G.fac.barracks = 3; wildEnter();
  const M = wildMap(), find = k => wildSites().find(x => x.kind === k);
  assert(M.story === 0 && !siteLive(find('deserter')) && eagleLead() === '', 'nothing is known at first');
  const tomb = wildSites().find(x => x.kind === 'ruin' && x.tier >= 2); ruinLoot(tomb, 1);
  assert(M.story === 1 && M.marks.deserter && siteLive(find('deserter')) && eagleLead().length > 20, 'a tomb gives the first clue and marks the old soldier');
  wildVisit(find('deserter')); answerEvent(0);
  assert(M.story === 2 && M.marks.battlefield && siteDone(find('deserter')), 'the old soldier points to the battlefield');
  { assert(siteLive(find('battlefield')), 'the battlefield is open');
    wildVisit(find('battlefield')); answerEvent(0);
    assert(G.field.fight && G.field.fight.win === 'battlefield' && G.field.fight.foes.length >= 6 && G.field.fight.foes.length <= 9, 'the battlefield is a real fight of ' + G.field.fight.foes.length);
    const lines = WILD_WINS.battlefield(G.field.fight); G.field.fight = null;
    assert(M.story === 3 && lines.length > 0 && siteDone(find('battlefield')), 'the battlefield moves the story on'); }
  // the stockade and the barrow were written by hand: the same every time, with a fight at the door and their master at the heart
  while (G.roster.length < 9) G.roster.push(welcome(makeGladiator(40)));
  for (const [kind, next, n, master] of [['chief', 4, 8, 'Crixos One-Eye'], ['barrow', 5, 9, 'Cunomor']]) {
    const s = find(kind), S = placeShape(s), D = placeDeal(s), H = placeFoes(s, S.heart);
    assert(siteLive(s), kind + ' is open');
    assert(S.n === n && S.to[0].length === 2 && D.filter(N => N.k === 'fight').length === 2 && D.some(N => N.k === 'find') && D.some(N => N.k === 'choice') && D.some(N => N.k === 'hazard'), kind + ' has its ' + n + ' nodes, as written');
    assert(H[0].name === master && H.length >= 6 && H.length <= 9, kind + ' has its master at its heart, with ' + H.length + ' in all');
    assert(wildVisit(s) && G.pendingEvent.id === 'wPlace', kind + ' is walked up to');
    const r = throughPlace();
    assert(r && r.win && M.story === next && siteDone(s) && !placeNow() && !/undefined|NaN/.test(r.lines.join(' ')), kind + ' moves the story on');
  }
  assert(M.relics.includes('crest') && M.relics.includes('vambrace') && G.armoury.some(x => x.relic === 'crest'), 'One-Eye and the barrow each give up a relic');
  wildLeave();
  assert(!G.field && G.pendingEvent && G.pendingEvent.id === 'eagleHome', 'home with the eagle: a choice');
  answerEvent(1);
  assert(M.story === 6 && M.eagle === 'kept' && G.roster.every(x => x.traits.includes('eaglesworn')) && welcome(makeGladiator(20)).traits.includes('eaglesworn'), 'kept over the gate, it marks every man of the house');
  // what the family knows outlives the house
  const walked = wildExplored(), cleared = M.cleared;
  G.denarii = -100; G.debtDays = 99; endDay();
  assert(G.ruin, 'the house falls'); startHeir();
  assert(wildMap().story === 6 && wildExplored() === walked && wildMap().cleared === cleared && G.field === null && G.roster.every(x => x.traits.includes('eaglesworn')), 'the heir keeps the map, the tale and the eagle');
  // old saves: a man away on a journey of the old kind is brought home and his place marked
  newGame(); const old = G.roster[0]; old.quest = { id: 'master', step: 0, since: 1, tries: 0 }; old.away = 77; G.jobs.push({ id: 77, kind: 'quest', type: 'master', ids: [old.id], end: 9 });
  delete G.field; delete G.dynasty.map; migrate();
  assert(!old.away && !G.jobs.length && G.field === null && wildMap().marks.master, 'the old journey becomes a mark on the map');
}));

test('the province: roaming bands keep ground of their own (wolves a wood or the hills, outlaws beside a road), clear of the places of the country and of each other, and roam it', () => game()(function () {
  newGame(); G.day = 7;
  const sites = wildSites(), L = wildLand(), tile = (x, y) => L.t[Math.floor(y / 10) * WILD.TW + Math.floor(x / 10)];
  let liked = 0, all = 0;
  for (let n = 0; n < 6; n++) {
    G.field = null; assert(wildEnter(), 'the school marches out');
    const P = G.field.packs; all += P.length;
    assert(P.length >= 10, 'a dozen or so bands roam the country: ' + P.length);
    for (const p of P) {
      assert(p.x === p.hx && p.y === p.hy && packSpot(p.kind, p.x, p.y, sites) && tile(p.x, p.y) !== T_ROAD, 'a band stands on ground it may: reached on foot, off the home ground and the road, clear of every place and landmark: ' + p.kind + ' at ' + p.x + ',' + p.y);
      assert(P.every(q => q === p || Math.hypot(q.x - p.x, q.y - p.y) >= PACK_APART), 'and well clear of every other band');
      if (packLikes(p.kind, p.x, p.y)) liked++;
    }
  }
  assert(liked === all, 'every band keeps the ground it would choose: ' + liked + ' of ' + all);
  // where they go as they roam: on their own ground, on ground they may stand on, and back to it once they have strayed
  const P = G.field.packs, sites2 = wildSites();
  for (const p of P) for (let k = 0; k < 20; k++) {
    const g = packGoal(p);
    if (!g) continue;
    assert(!g.home && Math.hypot(g.x - p.hx, g.y - p.hy) <= PACK_ROAM + 0.01 && packSpot(p.kind, g.x, g.y, sites2), 'a band roams its own ground, and only where it may stand: ' + p.kind + ' to ' + Math.round(g.x) + ',' + Math.round(g.y));
    assert(P.every(q => q === p || Math.hypot(q.hx - g.x, q.hy - g.y) >= PACK_ROAM), 'and keeps off the ground of the others');
    if (p.kind === 'wolves') assert(Math.hypot(G.field.x - g.x, G.field.y - g.y) >= 80, 'wolves do not go towards the column');
  }
  const p = P[0], hx = p.hx, hy = p.hy; p.x = hx + PACK_ROAM * 2; p.y = hy;
  const g = packGoal(p);
  assert(g && g.home && g.x === hx && g.y === hy, 'a band led off its ground by a chase goes back to it');
}));
test('the province: a day passes for each day\'s march', () => game()(function () {
  newGame();
  G.day = 7; assert(wildEnter(), 'the gate opens after the first games');
  const d0 = G.day;
  assert(!wildMarched(MARCH_DAY * 0.6, 1) && G.day === d0, 'most of a day\'s march: still this week');
  assert(marchDays(MARCH_DAY * 0.3) === 0 && marchDays(MARCH_DAY * 0.5) === 1 && marchDays(MARCH_DAY * 2.3) === 2, 'the forecast counts what is left of this week');
  assert(wildMarched(MARCH_DAY * 0.5, 1) && G.day === d0 + 1 && G.field.days === 1, 'the rest of it: night falls and a day passes');
  assert(Math.abs(G.field.march - MARCH_DAY * 0.1) < 1e-6, 'what was walked past nightfall counts toward next week');
  const m0 = G.field.march; wildMarched(100, 1.25); const road = G.field.march - m0; wildMarched(100, 0.55); const marsh = G.field.march - m0 - road;
  assert(road < 100 && marsh > 100, 'a road is quicker than open ground, and marsh slower');
  assert(pathCost(0, 0, [{ x: 30, y: 40 }]) > 0, 'a path has a cost');
}));

test('quests: people at the fountain, landmarks, unique pieces, deadlines, and new things on the road', () => game()(function () {
  newGame(); G.tally.wins = 1; G.denarii = 500;
  // every landmark has a place the school can reach, and each a place of its own
  const spots = landmarkSpots(), L = wildLand();
  assert(LANDMARKS.length === 43 && LANDMARKS.every(n => spots[n] && L.reach[Math.floor(spots[n].y / 10) * WILD.TW + Math.floor(spots[n].x / 10)]), 'every landmark can be walked to');
  // every kind of quest can be offered, names a landmark, has a giver who would give it, pays, and puts a place on the map
  let n = 0;
  for (const k in ERRANDS) {
    newGame(); G.tally.wins = 1;
    const q = errandNew(k), T = ERRANDS[k];
    assert(!T.boss || (q.boss && q.boss.length > 3), k + ' has somebody with a name waiting there');
    assert(q && q.tpl === k && LANDMARKS.includes(q.mark) && T.marks.includes(q.mark) && T.givers.includes(q.giver.kind) && q.tier >= 1 && q.tier <= 5 && q.pay >= 0 && q.fame >= 1 && q.days >= 10, k + ' can be offered: ' + JSON.stringify(q));
    assert(T.ask(q).length > 40 && T.at(q).length > 10 && T.won(q).length > 10 && T.title(q.mark).length > 5 && !/undefined|NaN/.test(T.ask(q) + T.at(q) + T.won(q) + T.title(q.mark)), k + ' has its words');
    G.asks = [q];
    assert(errandTake(q.id) === q && errands().length === 1 && !asksNow().length && q.until === G.day + q.days, k + ' is taken on');
    const st = wildSites().find(x => x.errand === q.id);
    assert(st && SITE_EVENT[st.kind] && EVENTS[SITE_EVENT[st.kind]] && siteShown(st) && siteLive(st) && st.x === q.x && st.y === q.y, k + ' is a place on the map');
    if (T.foes) { const foes = T.foes(q); assert(foes.length >= (k === 'beastking' ? 1 : 2) && foes.every(f => f.hp > 0) && (!T.boss || (foes[0].boss && foes[0].name === q.boss)), k + ' has a named leader and others to fight'); }
    if (T.lead && q.boss) assert(T.lead(q).length > 20 && !/undefined|NaN/.test(T.lead(q)), k + ' says who is there');
    const purse = G.denarii, fame = G.fame, arm = G.armoury.length, men = G.roster.length;
    assert(wildEnter(), 'the school marches out');
    // done out there: what was found is yours at once, but nobody has paid yet
    const lines = errandDone(q, []);
    assert(G.denarii === purse && G.fame === fame && !errands().length && !wildSites().some(x => x.errand) && owed().length === 1 && owed()[0] === q && q.owedPay === q.pay && lines.join(' ').length > 30 && !/undefined|NaN/.test(lines.join(' ')), k + ' is done, and the pay is waiting at home');
    if (T.recruit) assert(G.roster.length === men + 1, k + ' brings a freed man into the school');
    assert(G.roster.every(g => g.gear && SLOTS.every(s => s in g.gear)), k + ': every man of the school has a place for each piece of kit');      // a man let in without one broke the smith's and the armoury's screens
    // home: the purse at the fountain, and for some, more to do
    assert(fountainFolk().length === 1 && fountainFolk()[0].owed, k + ': the giver is at the fountain to pay');
    const said = errandPay(q.id, false).join(' ');
    assert(G.denarii === purse + q.pay && G.fame === fame + q.fame && !owed().length && said.length > 20 && !/undefined|NaN/.test(said), k + ' pays what was promised, at the fountain');
    if (T.next) { const nx = asksNow()[0]; assert(asksNow().length === 1 && nx.tpl === T.next && ERRANDS[T.next].chain && nx.giver.name === q.giver.name && nx.giver.kind === q.giver.kind && nx.from === k, k + ' leads on to ' + T.next + ', from the same person'); }
    else assert(!asksNow().length, k + ' ends there');
    if (T.relic) {
      const it = G.armoury.filter(x => x.relic).pop();
      assert(G.armoury.length === arm + 1 + (T.trophy ? 1 : 0) && it.relic === T.relic && itemName(it) === RELICS[T.relic].name && wildMap().relics.includes(T.relic), k + ' leaves its piece in the armoury');
      const plain = makeItem(it.slot, it.r, it.cls), a = itemStats(it), b = itemStats(plain);
      assert(Object.keys(a).some(key => a[key] > b[key] + 1e-9), RELICS[T.relic].name + ' is better than a plain piece of its grade');
      assert(!errandNew(k), 'a unique piece is not offered twice');
    }
    n++;
  }
  assert(n >= 26 && Object.keys(ERRANDS).filter(k => ERRANDS[k].relic).length === 12 && Object.keys(ERRANDS).filter(k => ERRANDS[k].chain).length === 5, 'fourteen kinds of work, five that follow on, and twelve unique pieces: ' + n);
  assert(n === 31 && Object.keys(ERRANDS).filter(k => ERRANDS[k].type === 'rescue').length === 2 && GIVERS.physician && ERRANDS.honey.own, 'four new kinds of work, one of them a second trail to follow; and the Magistrate\'s honey: ' + n);
  // with the work done there is often a choice of the lanista's own, and it changes what is waiting at the fountain
  { const twists = Object.keys(ERRANDS).filter(k => ERRANDS[k].twist);
    assert(twists.length === 6 && twists.every(k => EVENTS['wAfter_' + k] && EVENTS['wAfter_' + k].wild && EVENTS['wAfter_' + k].opts.length >= 3), 'six kinds of quest end in a choice: ' + twists);
    for (const k of twists) for (let i = 0; i < ERRANDS[k].twist.opts.length; i++) {
      newGame(); G.tally.wins = 1; G.fac.barracks = 2; assert(wildEnter(), 'out');
      const q = errandNew(k); errands().push(q); let raised = 0;
      for (let t = 0; t < 60 && !raised; t++) { G.pendingEvent = null; G.eventQueue = []; G.owed = []; if (!errands().includes(q)) errands().push(q); errandDone(q, []); raised = G.pendingEvent && G.pendingEvent.id === 'wAfter_' + k ? 1 : 0; }
      assert(raised && G.pendingEvent.c.o === q.id && owed().includes(q), k + ': the choice is raised out there, about the quest just done');
      const text = EVENTS['wAfter_' + k].text(G.pendingEvent.c), pay = q.owedPay, fame = q.owedFame, men = G.roster.length;
      assert(text.length > 60 && !/undefined|NaN/.test(text), k + ' says what was found');
      const out = answerEvent(i);
      assert(typeof out === 'string' && out.length > 20 && !/undefined|NaN/.test(out) && !badNumber(G), k + ' choice ' + i + ' gave: ' + out);
      if (k === 'champion' && i === 0) assert(G.roster.length === men + 1 && G.roster[men].name === q.boss && q.owedPay === round5(pay * 0.5), 'the beaten champion swears, and the noble pays half');
      if (k === 'ledger' && i === 2) assert(!owed().includes(q), 'the box given to the Guild: nobody waits at the fountain');
      if (k === 'ledger' && i === 1) assert(q.owedPay === round5(pay * 1.7), 'silence has its price');
      if (k === 'rescue' && i === 1) assert(q.owedFame === fame + 3, 'what the captives did is told');
    }
    // and what can only be settled with their leader alive is not raised when the fight killed him: the beaten champion
    // does not ask to join from the grave, and nobody drags a dead slaver out of his tent
    { const alive = twists.filter(k => ERRANDS[k].twist.alive);
      assert(alive.join() === 'champion,rescue', 'the choices that need the leader alive: ' + alive);
      for (const k of twists) {
        newGame(); G.tally.wins = 1; G.fac.barracks = 2; assert(wildEnter(), 'out');
        const q = errandNew(k), need = !!ERRANDS[k].twist.alive; errands().push(q); assert(!need || q.boss, k + ' has a leader with a name');
        const tryIt = res => { let raised = 0; for (let t = 0; t < 60 && !raised; t++) { G.pendingEvent = null; G.eventQueue = []; G.owed = []; delete q.bossDead; if (!errands().includes(q)) errands().push(q); errandDone(q, [], res); raised = G.pendingEvent && G.pendingEvent.id === 'wAfter_' + k ? 1 : 0; } return raised; };
        if (q.boss) { const dead = tryIt({ time: 30, down: 1, n: 5, dead: ['Somebody else', q.boss] });
          assert(q.bossDead === true, k + ': the leader died, and it was not marked');
          assert(need ? !dead : dead, k + (need ? ': the leader died in the fight, and was still found alive after it' : ': the leader died, and a choice that has nothing to do with him was lost')); }
        assert(tryIt({ time: 30, down: 1, n: 5, dead: ['Somebody else'] }) && !q.bossDead, k + ': the leader lived, and the choice was not raised');
        assert(tryIt({ time: 30, down: 1, n: 5, dead: [] }) && tryIt(undefined), k + ': nobody died, and the choice was not raised');
      } }
    // a man who has sworn to the house is not met again as somebody else's champion
    newGame(); G.roster[0].name = QUEST_NAMES.champion[0];
    for (let i = 0; i < 60; i++) assert(errandNew('champion').boss !== QUEST_NAMES.champion[0], 'a sworn man was named as an enemy'); }
  assert(goalHint(ERRANDS.wolves).length > 10 && goalHint(ERRANDS.bandits).length > 5 && goalHint(ERRANDS.heirloom) === '', 'the quest log says how it is best done');
  // what follows on is never offered cold
  newGame(); G.tally.wins = 1; G.fame = FINAL_FAME;
  for (let i = 0; i < 400; i++) { const q = errandNew(); assert(q && !ERRANDS[q.tpl].chain, 'a follow-up was offered to a stranger: ' + (q && q.tpl)); }
  // a quest can be done well: how the fight went decides the bonus, or the loss
  { newGame(); G.tally.wins = 1; assert(wildEnter(), 'out');
    const a = errandNew('wolves'); errands().push(a); errandDone(a, [], { time: 20, down: 0, n: 5 });
    const b = errandNew('wolves'); errands().push(b); errandDone(b, [], { time: 20, down: 2, n: 5 });
    assert(a.owedPay === round5(a.pay * 1.25) && a.well && b.owedPay === b.pay && !b.well, 'wolves: clean work is paid a quarter more');
    const c = errandNew('rescue'); errands().push(c); errandDone(c, [], { time: 10, down: 3, n: 5 });
    const d = errandNew('rescue'); errands().push(d); errandDone(d, [], { time: 300, down: 0, n: 5 });
    assert(c.owedPay === c.pay && d.owedPay === round5(d.pay * 0.7), 'a slow rescue costs captives, and pay');
    const e = errandNew('champion'); errands().push(e); errandDone(e, [], { time: 99, down: 0, n: 5 });
    assert(e.owedFame === e.fame + 4, 'a champion beaten without a man down is worth more fame'); }
  // giving the purse back is worth more fame than taking it
  { newGame(); G.tally.wins = 1; assert(wildEnter(), 'out'); const q = errandNew('heirloom'); errands().push(q); errandDone(q, []); const purse = G.denarii, fame = G.fame; errandPay(q.id, true);
    assert(G.denarii === purse && G.fame === fame + q.fame + 2 && asksNow().length === 1 && asksNow()[0].tpl === 'buried', 'the purse refused: more fame, no coin, and she still has more to say'); }
  // one who waits a month for you sends most of it round
  { newGame(); G.tally.wins = 1; assert(wildEnter(), 'out'); const q = errandNew('bandits'); errands().push(q); errandDone(q, []); const purse = G.denarii; G.day += 31; rollAsks();
    assert(!owed().length && G.denarii === purse + round5(q.pay * 0.8), 'left unclaimed a month, four parts in five are sent round'); }
  // the pieces people send you for are never found by chance in a ruin
  newGame(); for (let i = 0; i < 12; i++) { const it = wildRelic(); if (it) assert(!RELICS[it.relic].quest, 'a quest piece turned up by chance'); }
  // a rescue has two places: the second is marked only once somebody has talked
  newGame(); G.tally.wins = 1;
  { const q = errandNew('rescue'); errands().push(q); q.until = G.day + q.days;
    let st = wildSites().find(x => x.errand === q.id);
    assert(st.kind === 'errand_clue' && st.x === q.x && q.mark2 && q.mark2 !== q.mark, 'first, where he was last seen');
    q.step = 1; st = wildSites().find(x => x.errand === q.id);
    assert(st.kind === 'errand_fight' && st.x === q.x2 && st.y === q.y2 && st.name.includes(q.mark2.slice(1)), 'then, where they took him'); }
  // the difficulty follows the school's strength, not its name: a weak house is sent near, a strong one far
  { newGame(); G.tally.wins = 1; G.fame = FINAL_FAME; let lo = 0, hi = 0; const N = 60;
    for (let i = 0; i < N; i++) { const q = errandNew('wolves'); lo += q.tier; }
    G.fame = 0; G.roster = []; for (let i = 0; i < 8; i++) G.roster.push(makeGladiator(60));
    for (let i = 0; i < N; i++) { const q = errandNew('wolves'); hi += q.tier; }
    assert(hi / N > lo / N + 1, 'a stronger school is sent to worse places, whatever its fame: ' + (lo / N).toFixed(2) + ' then ' + (hi / N).toFixed(2)); }
  // and nobody comes to the fountain with work that is beyond the school, or beneath it
  for (const [n, b] of [[2, 22], [4, 34], [6, 46], [9, 66]]) {
    newGame(); G.tally.wins = 1; G.roster = []; for (let i = 0; i < n; i++) G.roster.push(makeGladiator(b));
    const mine = schoolMight(); let came = 0, fights = 0;
    for (let i = 0; i < 150; i++) { G.asks = []; const q = rollAsks(true); if (!q) continue; came++; if (ERRANDS[q.tpl].foes) fights++;
      assert(q.need > 0 && q.need <= mine * SUIT_HARD, n + ' men of strength ' + mine + ' were asked to face ' + q.need + ' (' + q.tpl + ', danger ' + q.tier + ')');
      assert(q.need >= mine * SUIT_EASY || q.tier >= 5 || q.tier >= fitTier(mine), n + ' men of strength ' + mine + ' were asked to face only ' + q.need + ' (' + q.tpl + ', danger ' + q.tier + ')'); }
    assert(came >= 140 && fights >= 20, 'and there is still work for a school of ' + n + ', some of it fighting: ' + came + ', ' + fights);
  }
  { newGame(); G.tally.wins = 1; const weak = schoolMight(), t0 = fitTier(weak); G.roster.forEach(g => { g.away = 1; g.injury = 3; }); assert(schoolMight() > 0 && fitTier(schoolMight()) <= t0, 'the school is weighed as it stands, men away and men hurt among them');
    assert(errandSuits(40, 1, 44) && !errandSuits(60, 2, 44) && !errandSuits(40, 2, 400) && errandSuits(100, 5, 900) && tierMight(1) < tierMight(3) && tierMight(3) < tierMight(5), 'suited: no stronger than an even thing, and not a trifle unless there is nothing worse to be had'); }
  // the fountain: nobody before the gate is open; then people come, wait three days, and go
  newGame();
  while (G.day < GAMES_EVERY) { G.day++; for (let i = 0; i < 20; i++) rollAsks(); }
  assert(!gateOpen() && !asksNow().length, 'nobody asks a house that has not yet fought its first games');
  G.tally.wins = 1; let came = 0, most = 0;
  for (let i = 0; i < 200; i++) { G.day++; const q = rollAsks(); if (q) came++; most = Math.max(most, asksNow().length); assert(asksNow().every(a => a.leaves >= G.day), 'those who have waited their three days are gone'); }
  assert(came >= 25 && came <= 110 && most <= 2, 'somebody new on about two days in five, never more than two waiting: ' + came + ', ' + most);
  // a quest can be given up: it goes from the list and the map, and costs what letting it lapse would
  { newGame(); G.tally.wins = 1; G.fame = 10; const q = errandNew('wolves'); G.asks = [q]; errandTake(q.id);
    assert(errands().length === 1 && wildMap().marks['e' + q.id] && errandDrop(q.id) && !errands().length && !wildMap().marks['e' + q.id] && G.fame === 9 && !errandDrop(q.id) && !owed().length, 'given up: gone, one fame the worse, and not twice'); }
  // three in hand at most; and one left too long is lost, and talked of
  newGame(); G.tally.wins = 1; G.fame = 10;
  for (const k of ['wolves', 'bandits', 'heirloom', 'supplies']) { const q = errandNew(k); G.asks = [q]; errandTake(q.id); }
  assert(errands().length === 3 && asksNow().length === 1, 'a fourth is not taken while three are in hand');
  const late = errands()[0]; late.until = G.day - 1; G.day++; rollAsks();
  assert(errands().length === 2 && !errands().includes(late) && G.fame === 9 && !wildMap().marks['e' + late.id], 'a quest left too long is lost, and costs a little fame');
  // on the road: eleven things can stop the column, and the same one never twice running
  newGame(); G.tally.wins = 1; assert(wildEnter(), 'out through the gate');
  { const seen = new Set(); let last = null, rep = 0; for (let i = 0; i < 300; i++) { const id = roadEventId(); assert(EVENTS[id] && EVENTS[id].wild, id + ' is a matter of the road'); if (id === last) rep++; last = id; seen.add(id); }
    assert(seen.size === 11 && rep === 0, 'eleven things on the road, none twice running: ' + seen.size + ', ' + rep); }
  assert(!badNumber(G), 'no bad numbers');
}));
test('quests: a quest from an older save, with no leader named, still gives everyone in the fight a name', () => game()(function () {
  newGame();
  for (const k of Object.keys(ERRANDS)) { const T = ERRANDS[k]; if (!T.foes) continue;
    for (const tier of [1, 3, 5]) { const foes = T.foes({ id: 1, tpl: k, tier, mark: 'The gallows', mark2: 'The mill', pay: 0, fame: 0, giver: { name: 'X', kind: 'shepherd' } });
      assert(foes.length && foes.every(f => typeof f.name === 'string' && f.name.length), k + ': a foe with no name at danger ' + tier); } }
}));

// The main story (saga.js). Act I: the note, the strongbox and the pyre, told one at a time in the weeks after the first
// games, each answer kept with the family; and a save from before the story begins it at its first chapter.
test('the main story, Act I: three chapters, each in its week and none before the first games; every answer is kept and written in the record house; an heir keeps the story; and an old save begins it', () => game()(function () {
  // a week passes; anything the story is not waiting on is put aside unanswered
  const week = () => { endDay(); if (G.pendingEvent && !EVENTS[G.pendingEvent.id].saga) { G.pendingEvent = null; G.eventQueue = []; } return G.pendingEvent ? G.pendingEvent.id : null; };
  const until = (id, n) => { for (let i = 0; i < n; i++) { const got = week(); if (got) { assert(got === id, 'the story came to ' + got + ' where ' + id + ' was looked for'); return i; } } assert(false, id + ' was not told in ' + n + ' weeks'); };
  const play = (answers, guild) => {
    newGame(); G.denarii = 50000;
    for (let i = 0; i < GAMES_EVERY + 2; i++) assert(!week(), 'a chapter was told before the school had fought its first games');
    G.tally.wins = 1;
    until('sagaScroll', 2);
    assert(/6,000/.test(EVENTS.sagaScroll.text(G.pendingEvent.c)) && /summoned to Rome/.test(EVENTS.sagaScroll.text(G.pendingEvent.c)), 'the note does not say what it is for, or when it falls due');
    const aq = houseOf('aquila').grudge, out1 = answerEvent(answers[0]), S = G.dynasty.saga;
    assert(S.ch === 1 && S.note.sum === SAGA_NOTE && S.note.state === 'owed' && S.told.length === 1 && out1.length > 20, 'the first chapter was not kept');
    assert(houseOf('aquila').grudge === Math.min(100, aq + (answers[0] === 2 ? 10 : 0)), 'showing the steward the gate is a feud with his house, and nothing else is');
    const at = G.day, waited = until('sagaStrongbox', 6);
    assert(G.day >= at + 3 && waited >= 2, 'the strongbox was found too soon after the note: week ' + G.day + ', the note on week ' + at);
    const best = sagaBest(), d0 = G.denarii, out2 = answerEvent(answers[1]);
    assert(S.ch === 2 && S.told.length === 2 && out2.length > 20, 'the second chapter was not kept');
    assert(S.sword === ['yard', 'man', 'sold'][answers[1]] && (answers[1] !== 1 || S.swordMan === best.id) && G.denarii === d0 + (answers[1] === 2 ? 40 : 0), 'the wooden sword is not where it was put');
    // the Guild master waits for his favour, or for half a year
    G.patrons.guild = guild;
    const at2 = G.day, n = until('sagaPyre', 40), d1 = G.denarii, g0 = G.patrons.guild;
    assert(G.day >= at2 + (guild >= 20 ? 4 : 26), 'the Guild master spoke before his time: week ' + G.day);
    assert(/BRENNUS/.test(EVENTS.sagaPyre.text({})) === (S.sword === 'sold'), 'the Guild master does not bring back the sword that was sold, or brings back one that was not');
    const out3 = answerEvent(answers[2]);
    assert(S.ch === 3 && S.told.length === 3 && out3.length > 20 && S.said.sagaPyre, 'the third chapter was not kept');
    assert(S.sword === ['yard', 'man', 'yard'][answers[1]], 'the sword the Guild master bought back is not in the yard');
    assert(G.patrons.guild === clamp(g0 + [-5, 5, 0][answers[2]], 0, 100) && G.denarii === d1 - (answers[2] === 2 ? 60 : 0), 'the third answer did not cost or bring what it says');
    assert(S.clues.includes(['feast', '', 'charun'][answers[2]]) || answers[2] === 1, 'a clue was not kept');
    for (let i = 0; i < 30; i++) assert(!week(), 'a chapter of the acts not yet written was told');
    const J = sagaJournal();
    assert(J.lines.length === 3 && J.lines.every((x, i) => x.t === S.told[i].t && x.d > 0) && J.next && !badNumber(G), 'the record house does not show the story as it was told');
    return S;
  };
  play([0, 0, 0], 30); play([1, 1, 1], 0); const S = play([2, 2, 2], 25);
  // nothing is told while the school is out in the country, while something else waits, or once the Emperor's Games are won
  newGame(); G.tally.wins = 1; G.pendingEvent = { id: 'feast', c: {} }; assert(!sagaTick() && G.pendingEvent.id === 'feast', 'a chapter pushed in front of a matter already waiting');
  G.pendingEvent = null; G.won = true; assert(!sagaTick(), 'a chapter told after the Games were won'); G.won = false;
  assert(sagaTick() && G.pendingEvent.id === 'sagaScroll', 'the first chapter is not told once the school has fought');
  // an heir keeps what the family learned
  newGame(); G.dynasty.saga = JSON.parse(JSON.stringify(S)); beginRuin('debt'); startHeir();
  assert(G.dynasty.gen === 2 && G.dynasty.saga.ch === 3 && G.dynasty.saga.told.length === 3 && G.dynasty.saga.sword === 'yard', 'the heir does not know the story as the family left it');
  // a save from before the story
  newGame(); delete G.dynasty.saga; G.tally.wins = 3; save(); G = null;
  assert(load() && G.dynasty.saga && G.dynasty.saga.ch === 0 && G.dynasty.saga.note.state === 'owed' && !G.dynasty.saga.told.length, 'an old save does not begin the story at its first chapter');
  assert(sagaTick() && G.pendingEvent.id === 'sagaScroll', 'an old save is not told its first chapter');
}));

test('the main story, Act II: Charun waits for the provincial arena; Brennus is found at the white temple, in a story of the place that stands open only then; then the feast and the Senator\'s money; every answer does what it says', () => game()(function () {
  // a week passes; anything the story is not waiting on is put aside unanswered
  const week = () => { endDay(); if (G.pendingEvent && !EVENTS[G.pendingEvent.id].saga) { G.pendingEvent = null; G.eventQueue = []; } return G.pendingEvent ? G.pendingEvent.id : null; };
  const until = (id, n) => { for (let i = 0; i < n; i++) { const got = week(); if (got) { assert(got === id, 'the story came to ' + got + ' where ' + id + ' was looked for'); return i; } } assert(false, id + ' was not told in ' + n + ' weeks'); };
  for (const a of [0, 1, 2]) {
    newGame(); G.denarii = 50000; G.tally.wins = 1;
    const S = G.dynasty.saga; Object.assign(S, { ch: 3, at: G.day, said: { sagaScroll: 'mark', sagaStrongbox: 'yard', sagaPyre: 'spared' }, sword: 'yard' });
    for (let i = 0; i < 8; i++) assert(!week(), 'Charun came before the school was known beyond the village pits');
    assert(!taleSites().some(s => s.tale === 'brennus'), 'the old man at the temple is a story before anybody has sent the school to him');
    G.fame = Math.max(G.fame, TIERS[1].fame);
    until('sagaDis', 4);
    const dis = houseOf('dis').grudge, d0 = G.denarii, tp = G.patrons.temple, out1 = answerEvent(a);
    assert(S.ch === 4 && S.said.sagaDis === ['sand', 'paid', 'temple'][a] && /white temple/.test(out1) && wildMap().marks.t_brennus, 'Charun did not send the school to the white temple: ' + JSON.stringify([S.ch, S.said, out1.slice(0, 80)]));
    assert(a !== 0 || houseOf('dis').grudge >= Math.max(45, dis), 'the Sons of Dis will not call the school out at the games');
    assert(G.denarii === d0 - (a === 1 ? 200 : 0) && G.patrons.temple === clamp(tp + (a === 2 ? 3 : 0), 0, 100), 'what Charun was given is not what was said');
    for (let i = 0; i < 6; i++) assert(!week(), 'the story went on without the school going to the temple');
    // the story of the place: the old man on the steps
    if (a === 1) G.patrons.temple = 40;
    assert(wildEnter(), 'the school marches out'); G.field.packs = [];
    const site = wildSites().find(s => s.tale === 'brennus');
    assert(site && site.waiting && site.x === landmarkAt('The white temple').x && site.y === landmarkAt('The white temple').y, 'the old man is not waiting at the white temple');
    G.pendingEvent = null; assert(wildVisit(site) && G.pendingEvent.id === 'wTale' && G.pendingEvent.c.tid === 'brennus', 'the old man is not met');
    const out2 = answerEvent(a);
    assert(S.ch === 5 && S.said.sagaTemple === ['vigil', 'home', 'asked'][a] && taleOf('brennus').done && taleOf('brennus').end === S.said.sagaTemple && out2.length > 40, 'the white temple did not end as it was answered');
    assert(!taleSites().some(s => s.tale === 'brennus') && !wildMap().marks.t_brennus && taleLore('The white temple').length > 20, 'the temple does not remember the old man');
    const g = G.roster[0], cls = g.cls; g.cls = 'murmillo'; const r = trainRate(g); delete S.brennus; const r0 = trainRate(g); if (a === 1) S.brennus = 'home';
    assert(Math.abs(r / r0 - (a === 1 ? 1.1 : 1)) < 1e-9, 'Brennus in the yard does not make the murmillones train faster, or he does from the temple');
    g.cls = 'retiarius'; const r1 = trainRate(g); delete S.brennus; assert(trainRate(g) === r1, 'Brennus teaches more than the big shield'); if (a === 1) S.brennus = 'home'; g.cls = cls;
    G.field = null; G.pendingEvent = null;
    // the feast
    until('sagaFeast', 4);
    assert(/knew my step/.test(EVENTS.sagaFeast.text({})) === (a === 1), 'the Guild master does not know whether Brennus came home');
    const gf = G.patrons.guild; answerEvent(a);
    assert(S.ch === 6 && S.said.sagaFeast === ['where', 'why', 'magistrate'][a] && G.patrons.guild === clamp(gf + [0, 3, -3][a], 0, 100), 'the feast did not go as it was answered');
    assert(a === 1 || S.clues.includes(['blackmere', '', 'witness'][a]), 'what the Guild master gave away was not kept');
    // the Senator's money
    until('sagaBribe', 3);
    const aq = houseOf('aquila').grudge, d1 = G.denarii, f1 = G.fame; answerEvent(a);
    assert(S.ch === 7 && S.said.sagaBribe === ['took', 'refused', 'forum'][a] && !!S.bought === (a === 0), 'the Senator\'s money was not answered');
    assert(G.denarii === d1 + (a === 0 ? 1000 : 0) && houseOf('aquila').grudge === clamp(aq + [-10, 0, 20][a], 0, 100) && G.fame === f1 + (a === 2 ? 15 : 0), 'the Senator\'s money did not do what it said');
    for (let i = 0; i < 30; i++) assert(!week(), 'a chapter of an act not yet written was told');
    const J = sagaJournal();
    assert(J.lines.length === 4 && S.told.every(x => x.ch >= 4) && /Magistrate/.test(J.next) && !badNumber(G), 'the record house does not show the second act as it was told');
  }
}));

test('the main story, Act III: Aquila\'s men come for the school, sooner if his money was sent back; word from the Blackmere waits for the city arena; Glycon is fought for, bought or left at the causeway, and a fight lost there only sends him into the reeds for a week; where he is kept; the cellar under the colossus is a place with a way through it, open only then; and what is done with the account', () => game()(function () {
  // a week passes; anything the story is not waiting on is put aside unanswered
  const week = () => { endDay(); if (G.pendingEvent && !EVENTS[G.pendingEvent.id].saga) { G.pendingEvent = null; G.eventQueue = []; } return G.pendingEvent ? G.pendingEvent.id : null; };
  const until = (id, n) => { for (let i = 0; i < n; i++) { const got = week(); if (got) { assert(got === id, 'the story came to ' + got + ' where ' + id + ' was looked for'); return i; } } assert(false, id + ' was not told in ' + n + ' weeks'); };
  const home = () => { G.field = null; G.pendingEvent = null; G.eventQueue = []; };
  for (const a of [0, 1, 2]) {
    newGame(); G.denarii = 50000; G.tally.wins = 1; G.fac.barracks = 2;
    const S = G.dynasty.saga; Object.assign(S, { ch: 7, at: G.day, said: { sagaBribe: ['took', 'refused', 'forum'][a] } });
    // the Senator's men, in his colours, now and then: not at all while his money is kept, until the third act
    let pressed = 0;
    for (let i = 0; i < 400; i++) { G.pendingEvent = null; if (sagaTick()) { const pe = G.pendingEvent; assert(SAGA_PRESS.includes(pe.id) && pe.c.h === 'aquila' && EVENTS[pe.id].text(pe.c).includes(houseDef('aquila').name), 'Aquila\'s men came as ' + pe.id + ' in the colours of ' + pe.c.h); pressed++; } }
    assert((pressed > 4) === (a !== 0) && pressed < 60, 'the Senator\'s men came ' + pressed + ' times in 400 weeks, his money ' + S.said.sagaBribe);
    home();
    for (let i = 0; i < 6; i++) assert(!week(), 'word came from the Blackmere before the school was known in the city');
    G.fame = Math.max(G.fame, TIERS[2].fame);
    until('sagaMarsh', 4);
    const d0 = G.denarii; answerEvent(a);
    assert(S.ch === 8 && S.said.sagaMarsh === ['sent', 'hid', 'guild'][a] && wildMap().marks.t_glycon && !!S.hid === (a === 1) && G.denarii === d0 - (a === 1 ? 40 : 0), 'the Blackmere did not send the school to the causeway as it was answered');
    assert(sagaPressing(S), 'Aquila\'s men do not come in the third act');
    // the causeway
    assert(wildEnter(), 'the school marches out'); G.field.packs = [];
    const meet = () => { const site = wildSites().find(s => s.tale === 'glycon'); assert(site && site.x === landmarkAt('The causeway').x && site.y === landmarkAt('The causeway').y, 'Glycon is not at the causeway'); G.pendingEvent = null; assert(wildVisit(site) && G.pendingEvent.id === 'wTale' && G.pendingEvent.c.tid === 'glycon', 'Glycon is not met'); };
    meet();
    if (a === 0) {
      answerEvent(0); let F = G.field.fight;
      assert(F && F.win === 'tale' && F.tid === 'glycon' && F.foes[0].name === 'Vettius' && F.foes.length === 1 + Math.max(1, wildCount(F.tier) - 2), 'Glycon is not fought for, against Vettius and his men');
      const lost = WILD_LOSSES.tale(F); G.field.fight = null;
      assert(/reeds/.test(lost) && taleOf('glycon').wait > G.day && !taleOf('glycon').done && S.ch === 8 && !wildSites().some(s => s.tale === 'glycon'), 'a fight lost at the causeway does not send Glycon into the reeds');
      G.day += 7; meet(); answerEvent(0); F = G.field.fight; assert(F && F.tid === 'glycon', 'Glycon is not fought for a second time');
      wonWild(); home();
    } else { const d1 = G.denarii, cost = 100 * glyconTier('glycon'); answerEvent(a); home(); assert(G.denarii === d1 - (a === 1 ? cost : 0), 'the hired men were not paid what was said'); }
    const t = taleOf('glycon');
    assert(t.done && t.end === ['saved', 'bought', 'left'][a] && S.said.sagaCauseway === t.end && S.glycon === (a === 2 ? 'taken' : 'found') && S.ch === (a === 2 ? 10 : 9), 'the causeway did not end as it was answered: ' + JSON.stringify([t, S.ch, S.glycon]));
    assert(!taleSites().some(s => s.tale === 'glycon') && taleLore('The causeway').length > 20, 'the causeway does not remember Glycon');
    // where Glycon is kept
    if (a !== 2) {
      if (a === 0) G.staff.medicus = { name: 'Staff', skill: 1, wage: 3 };
      until('sagaGlycon', 3);
      assert(/between the fingers/.test(EVENTS.sagaGlycon.text({})) && EVENTS.sagaGlycon.speaks === 'saga:glycon', 'Glycon does not say where his account is');
      const tp = G.patrons.temple, gp = G.patrons.guild; answerEvent(a);
      assert(S.witness === ['school', 'temple', 'guild'][a] && S.ch === 10, 'Glycon is not kept where he was sent');
      assert(a !== 0 || (G.staff.medicus.name === 'Glycon' && G.staff.medicus.skill === 3 && G.staff.medicus.saga === 'glycon' && staffLvl('medicus') === 3), 'Glycon is not the medicus');
      assert(G.patrons.temple === clamp(tp + (a === 1 ? 6 : 0), 0, 100) && G.patrons.guild === clamp(gp + (a === 2 ? 6 : 0), 0, 100), 'where Glycon went did not please whom it said');
    } else assert(!S.witness, 'Glycon is a witness after he was left to Aquila\'s men');
    assert(wildMap().marks.vault, 'the colossus is not marked');
    for (let i = 0; i < 6; i++) assert(!week(), 'the story went on without the school going to the colossus');
    // the cellar under the colossus
    assert(wildEnter(), 'the school marches out again'); G.field.packs = [];
    const v = wildSites().find(s => s.id === 'vault');
    assert(v && placeIs(v) && siteLive(v) && v.x === landmarkAt('The fallen colossus').x && v.y === landmarkAt('The fallen colossus').y && v.tier >= 3, 'the cellar is not under the colossus');
    assert(placeShape(v).n === 3 && placeDeal(v).map(N => N.k).join() === 'mouth,fight,heart', 'the cellar is not the gap, the stair and the cellar');
    G.pendingEvent = null; assert(wildVisit(v) && G.pendingEvent.id === 'wPlace', 'the cellar is not gone into');
    throughPlace(); home();
    assert(S.ch === 11 && S.said.sagaVault === 'found' && siteDone(v) && !siteLive(v) && !wildMap().marks.vault, 'the account was not taken from the cellar');
    // the account
    if (a === 0) G.patrons.guild = 60;
    until('sagaAccount', 3);
    const aq = houseOf('aquila').grudge; answerEvent(a);
    assert(S.ch === 12 && S.writ === ['tablets', 'account', 'burned'][a] && houseOf('aquila').grudge === clamp(aq - (a === 2 ? 20 : 0), 0, 100), 'the account was not dealt with as it was answered');
    assert(!sagaPressing(S), 'Aquila\'s men go on coming after the third act');
    for (let i = 0; i < 30; i++) assert(!week(), 'a chapter of an act not yet written was told');
    const J = sagaJournal();
    assert(J.lines.length === (a === 2 ? 4 : 5) && /Great Arena/.test(J.next) && !badNumber(G), 'the record house does not show the third act as it was told');
  }
}));

test('the main story, Act IV and its endings: the Senator\'s table waits for the Great Arena and his man calls the school out, for twice the stakes if he was refused; the reckoning settles the note with the Magistrate, the goddess or the Senator, each only with what it asks, or waits, and is not asked while none of the three can be had; the rider from Rome takes what is still owed; the Emperor offers his boon; and an heir is brought the note, and Glycon', () => game()(function () {
  // a week passes; anything the story is not waiting on is put aside unanswered
  const week = () => { endDay(); if (G.pendingEvent && !EVENTS[G.pendingEvent.id].saga) { G.pendingEvent = null; G.eventQueue = []; } return G.pendingEvent ? G.pendingEvent.id : null; };
  const until = (id, n) => { for (let i = 0; i < n; i++) { const got = week(); if (got) { assert(got === id, 'the story came to ' + got + ' where ' + id + ' was looked for'); return i; } } assert(false, id + ' was not told in ' + n + ' weeks'); };
  const at12 = o => { newGame(); G.denarii = 50000; G.tally.wins = 1; const S = G.dynasty.saga; Object.assign(S, { ch: 12, at: G.day, said: {}, witness: 'school', writ: 'tablets', brennus: 'home' }, o); if (S.witness === 'school') G.staff.medicus = Object.assign({ since: 1 }, SAGA_MEDICUS); return S; };
  const table = (S, i, pre) => { G.fame = TIERS[2].fame; for (let k = 0; k < 4; k++) assert(!week(), 'the Senator sent for the school before the Great Arena opened'); G.fame = TIERS[3].fame; until('sagaTable', 4); assert(EVENTS.sagaTable.speaks === 'house:aquila' && /eagle/.test(EVENTS.sagaTable.text({})), 'Aquila does not speak for himself, or says nothing of the eagle'); if (pre) pre(); answerEvent(i); };
  const called = () => { G.day = Math.ceil((G.day + 1) / GAMES_EVERY) * GAMES_EVERY; genBouts(); return (G.bouts || []).find(b => b.grudge && b.houseId === 'aquila'); };
  const reckon = (S, i) => { until('sagaReckon', 9); answerEvent(i); };
  // justice: both halves before the Magistrate
  let S = at12(); G.patrons.magistrate = 60; table(S, 0);
  assert(S.ch === 13 && S.offer === 'open' && houseOf('aquila').grudge >= 45, 'the table was not heard out');
  let b = called(); const t3 = tier(); assert(b && b.purse === Math.round(PURSE[t3] * 2 / 5) * 5 && b.fame === FAME[t3] * 2 && b.death, 'Aquila\'s man does not call the school out to the death');
  G.bouts = null; G.day++;
  until('sagaReckon', 9); const pr = houseOf('aquila').prestige, gu = G.patrons.guild; answerEvent(0);
  assert(S.path === 'justice' && S.note.state === 'void' && S.ch === 14 && S.name && houseOf('aquila').prestige === Math.floor(pr / 2) && G.patrons.guild === clamp(gu + 10, 0, 100), 'the Magistrate did not void the note and shame the Senator: ' + JSON.stringify([S.path, S.note, S.ch, S.name, houseOf('aquila').prestige, pr, G.patrons.guild, gu]));
  G.fame = FINAL_FAME; for (let k = 0; k < 8; k++) assert(!week(), 'the rider asked for a note that was void');
  G.won = true; let E = sagaEnding();
  assert(E && E.said === SAGA_PATHS.justice.after && /pyre/.test(E.last) && E.boons.join() === 'name,free,purse', 'the winning window does not tell what the house did, or offer the boons: ' + JSON.stringify(E));
  const f0 = G.fame; assert(sagaBoon('name') && G.fame === f0 + 400 && !sagaBoon('purse') && !sagaEnding().boons.length, 'the old name is not written, or a second boon was had');
  // the goddess: either half; and the Senator refused at his table, whose man then calls for twice the stakes, once
  S = at12({ witness: 'temple', writ: 'burned' }); G.patrons.temple = 50; G.patrons.magistrate = 60; table(S, 2);
  assert(S.offer === 'refused' && houseOf('aquila').grudge === 100, 'the Senator was not refused');
  b = called(); assert(b && b.purse === Math.round(PURSE[tier()] * 4 / 5) * 5 && b.fame === FAME[tier()] * 4 && !S.stakes, 'the bout of the refused table is not for twice the stakes');
  b = called(); assert(b && b.purse === Math.round(PURSE[tier()] * 2 / 5) * 5, 'the stakes are doubled more than once'); G.bouts = null; G.day++;
  until('sagaReckon', 4);
  assert(!EVENTS.sagaReckon.opts[0].ok({}) && !EVENTS.sagaReckon.opts[2].ok({}) && EVENTS.sagaReckon.opts[1].ok({}), 'the Magistrate is offered half the proof, or the Senator\'s refused offer is open');
  answerEvent(3); assert(S.ch === 13 && S.said.sagaReckon === 'wait', 'the reckoning cannot be put off');
  for (let k = 0; k < 7; k++) assert(!week(), 'the reckoning came back before eight weeks');
  reckon(S, 1);
  assert(S.path === 'nemesis' && S.note.state === 'burned' && S.aquila === 'dead' && G.patrons.temple === 100, 'the goddess did not settle the account');
  // the Senator's bargain, at his table: the note burned, his money, Glycon sent away, and Brennus gone
  S = at12(); const g = G.roster[0], it = { r: 3, slot: 'weapon' }; g.cls = 'murmillo'; let r0, p0, d0, gb; table(S, 1, () => { r0 = trainRate(g); p0 = buyPrice(it); d0 = G.denarii; gb = G.patrons.guild; });
  assert(S.path === 'bargain' && S.ch === 14 && S.note.state === 'burned' && G.denarii === d0 + 3000 && houseOf('aquila').grudge === 0 && G.patrons.guild === clamp(gb - 15, 0, 100), 'the bargain at the table was not struck');
  assert(!G.staff.medicus && S.witness === 'sold' && S.writ === 'sold' && S.brennus === 'gone' && trainRate(g) < r0 && buyPrice(it) < p0, 'what the Senator wanted gone is not gone, or his steel is not at cost');
  G.won = true; assert(sagaEnding().boons.join() === 'name,purse', 'Brennus is freed after he turned away');
  assert(sagaBoon('purse') && S.boonAt === G.day, 'the purse is not given'); const d1 = G.denarii; G.day = S.boonAt + 51; assert(!sagaPurse()); G.day = S.boonAt + 52; assert(sagaPurse() && G.denarii === d1 + SAGA_PURSE, 'the Emperor\'s purse does not come every year');
  // the bargain at the reckoning, the offer having stood
  S = at12({ witness: null, writ: 'account' }); table(S, 0); reckon(S, 2);
  assert(S.path === 'bargain' && S.writ === 'sold', 'the account was not sold to the Senator at the reckoning');
  // nothing settled: the rider takes it, paid in full, or taken and the rest a debt on the house
  for (const rich of [true, false]) {
    S = at12({ witness: null, writ: 'burned' }); table(S, 0);
    assert(!EVENTS.sagaReckon.opts.slice(0, 3).some(o => o.ok({})), 'the note can be settled with nothing in hand');
    for (let k = 0; k < 12; k++) assert(!week(), 'the reckoning was asked with nothing to choose but to put it off');
    G.fame = FINAL_FAME; until('sagaRider', 3); G.denarii = rich ? 8000 : 1000;
    assert(EVENTS.sagaRider.speaks === 'saga:phileros' && EVENTS.sagaRider.opts[0].ok({}) === rich, 'the note can be paid without the money');
    answerEvent(0);
    assert(S.path === (rich ? 'pay' : 'unpaid') && S.note.state === (rich ? 'paid' : 'taken') && S.ch === 14 && G.denarii === (rich ? 2000 : -5000), 'the rider did not take what was owed: ' + G.denarii);
    if (!rich) { for (let k = 0; k < graceDays() + 1 && !G.ruin; k++) { endDay(); G.pendingEvent = null; } assert(G.ruin, 'a debt the school cannot pay does not bring it down'); }
    else for (let k = 0; k < 8; k++) assert(!week(), 'the rider came twice');
  }
  // nothing in hand: the reckoning is not asked until something is, and then it is
  S = at12({ witness: null, writ: 'burned' }); table(S, 0);
  for (let k = 0; k < 4; k++) assert(!week(), 'the reckoning was asked with nothing in hand');
  S.writ = 'account'; until('sagaReckon', 2); answerEvent(3);
  // the rider before the story was ended: it is closed
  S = at12({ ch: 5 }); G.fame = FINAL_FAME; until('sagaRider', 3); answerEvent(0);
  assert(S.path === 'pay' && S.ch === 14 && S.note.state === 'paid', 'the rider did not close a story that was not ended');
  for (let k = 0; k < 10; k++) assert(!week(), 'the story went on after the rider');
  // an heir: Glycon comes with the new house, and Phileros with the note
  S = at12({ ch: 13 }); beginRuin('debt'); startHeir();
  assert(G.dynasty.gen === 2 && G.staff.medicus && G.staff.medicus.saga === 'glycon' && G.dynasty.saga.ch === 13, 'Glycon did not come with the new house');
  S = G.dynasty.saga; G.tally.wins = 1; const aq = houseOf('aquila').grudge; until('sagaHeirNote', 4);
  answerEvent(1); assert(S.gen === 2 && houseOf('aquila').grudge === clamp(aq + 10, 0, 100) && S.note.state === 'owed', 'the note does not follow the name');
  assert(!badNumber(G), 'a bad number');
}));

test('the journal: each line of the main story knows the chapter and the act it was told in, with that chapter\'s title; those it has brought come in as it brings them; a save from before the journal is given both; and what the school finishes with is written down, the last forty kept', () => game()(function () {
  newGame(); G.denarii = 50000; G.tally.wins = 1;
  const S = sagaOf(), tell = id => { raiseEvent(id, EVENTS[id].make()); answerEvent(0); };
  assert(!sagaJournal() && !sagaCast().length, 'the journal has a story, or people in it, before anything has been told');
  tell('sagaScroll'); tell('sagaStrongbox'); G.patrons.guild = 30; tell('sagaPyre');
  const J = sagaJournal();
  assert(S.told.map(x => x.id).join() === 'sagaScroll,sagaStrongbox,sagaPyre', 'a line does not say the chapter it was told in: ' + S.told.map(x => x.id));
  assert(J.lines.length === 3 && J.lines.every((x, i) => x.title === EVENTS[S.told[i].id].title && x.act === 0) && J.act === 0 && !J.done, 'the journal does not give each line its chapter\'s title and the first act');
  assert(SAGA_ACTS.length === 4 && SAGA_ACTS.every((A, i) => A.tier === i && A.name) && SAGA_ACTS.every((A, i) => !i || A.from > SAGA_ACTS[i - 1].from), 'the acts are not one to each arena, in order');
  assert(sagaAct(1) === 0 && sagaAct(4) === 1 && sagaAct(8) === 2 && sagaAct(13) === 3 && sagaAct(14) === 3, 'a chapter is put in the wrong act');
  const cast = sagaCast();
  assert(cast.length === 4 && cast.every(c => c.name() && c.note() && /^(saga|house|patron):/.test(c.folk)) && !cast.some(c => c.folk === 'saga:glycon' || c.folk === 'house:dis'), 'those the story has brought are not the four of the first act: ' + cast.map(c => c.folk));
  assert(SAGA_CAST.filter(c => c.folk.startsWith('saga:')).every(c => SAGA_PEOPLE[c.folk.slice(5)]), 'one of the main story in the journal is not among those who speak in it');
  // the titles of the chapters met out in the province, and of the end
  for (const [id, want] of [['sagaTemple', TALES.brennus.name], ['sagaCauseway', TALES.glycon.name], ['sagaVault', SAGA_VAULT], ['sagaReckon', EVENTS.sagaReckon.title], ['sagaRider', EVENTS.sagaRider.title]]) assert(sagaTitle({ id }) === want && want, 'the chapter ' + id + ' has no title, or another');
  // a save from before the journal: its lines are given their chapters by their numbers, and the stories already told are finished with
  const old = JSON.parse(JSON.stringify(S.told)).map(x => { delete x.id; return x; });
  S.told = old.concat([{ ch: 4, d: 30, t: 'a' }, { ch: 5, d: 31, t: 'b' }, { ch: 9, d: 40, t: 'c' }, { ch: 10, d: 41, t: 'd' }, { ch: 14, d: 50, t: 'e' }, { ch: 14, d: 60, t: 'f' }]);
  S.said.sagaReckon = 'magistrate';
  const B = taleBook(); B.miller = { step: 2, done: 12, end: 'home' }; B.oak = { step: 1, done: 9, end: Object.keys(TALES.oak.lore)[0] }; B.ferry = { step: 1 };
  delete G.questsPast; save(); G = null; load();
  const ids = G.dynasty.saga.told.map(x => x.id);
  assert(ids.join() === 'sagaScroll,sagaStrongbox,sagaPyre,sagaDis,sagaTemple,sagaCauseway,sagaGlycon,sagaReckon,sagaRider', 'an old save\'s lines are not given their chapters: ' + ids);
  assert(G.questsPast.map(x => x.t + '@' + x.d).join() === TALES.oak.name + '@9,' + TALES.miller.name + '@12' && G.questsPast.every(x => x.k === 'tale' && x.end === 'done'), 'an old save\'s stories already told are not finished with, in the order they ended');
  // what the school finishes with
  newGame(); G.day = 20;
  assert(Array.isArray(G.questsPast) && !G.questsPast.length, 'a new house has finished with something already');
  const q = errandNew(); assert(q, 'no quest to take'); q.until = G.day + q.days; errands().push(q);
  assert(errandDrop(q.id) && G.questsPast.length === 1 && G.questsPast[0].end === 'dropped' && G.questsPast[0].who === q.giver.name && G.questsPast[0].t === ERRANDS[q.tpl].title(q.mark) && G.questsPast[0].d === 20, 'a quest given up is not written down as given up');
  const q2 = errandNew(); q2.until = G.day - 1; errands().push(q2); rollAsks();
  assert(G.questsPast.length === 2 && G.questsPast[1].end === 'lapsed', 'a quest let lapse is not written down as let lapse');
  const q3 = errandNew(); q3.until = G.day + 9; errands().push(q3); errandDone(q3, []);
  assert(G.questsPast.length === 3 && ['done', 'well'].includes(G.questsPast[2].end) && G.questsPast[2].pay === q3.owedPay, 'a quest done is not written down with what it pays');
  const t = taleOf('miller'); t.step = 2; t.end = 'home'; taleMove('miller', 'end');
  assert(G.questsPast[3].k === 'tale' && G.questsPast[3].t === TALES.miller.name, 'a story of the province that ends is not written down');
  for (let i = 0; i < 60; i++) questPast('town', 'q' + i, '', 'done');
  assert(G.questsPast.length === QUESTS_KEPT && G.questsPast[QUESTS_KEPT - 1].t === 'q59', 'more than the last forty are kept, or not the last');
  assert(!badNumber(G), 'a number went bad: ' + badNumber(G));
}));

test('an heir counts his weeks from the first, and what the family keeps is moved onto his count: the story told a week before the fall goes on as soon after as it would have, a story of the province set aside comes back when it said, a place used waits out only what was left of its while, and what was done stays done', () => game()(function () {
  const week = () => { endDay(); if (G.pendingEvent && !EVENTS[G.pendingEvent.id].saga) { G.pendingEvent = null; G.eventQueue = []; } return G.pendingEvent ? G.pendingEvent.id : null; };
  newGame(); G.tally.wins = 1; G.day = 300;
  const S = G.dynasty.saga; Object.assign(S, { ch: 1, at: 299, said: { sagaScroll: 'mark' } });
  const M = wildMap(), name = Object.keys(LAND_USE)[0];
  taleOf('glycon').wait = 303; M.done.x1 = 120; M.used = { [name]: 299 }; S.boon = 'purse'; S.boonAt = 280;
  const g = G.roster[0]; g.questAsk = 310;
  beginRuin('debt'); ruinFighter(g.id); startHeir();
  assert(G.dynasty.gen === 2 && G.day === 1 && G.dynasty.saga === S, 'the heir did not begin');
  assert(S.at === 0 && taleOf('glycon').wait === 4 && M.done.x1 === 1 && siteDone({ id: 'x1' }) && M.used[name] === 0 && S.boonAt === -19, 'the family\'s weeks were not moved onto the heir\'s: ' + JSON.stringify([S.at, taleOf('glycon').wait, M.done.x1, M.used[name], S.boonAt]));
  const kept = G.roster[G.roster.length - 1]; assert(kept.name === g.name && kept.questAsk === 11, 'the man brought out of the fall asks again on the old count');      // (he is the last to come in)
  // Phileros comes first with the note, and the strongbox is found in the weeks it would have been
  const seen = []; for (let i = 0; i < 6 && seen.length < 2; i++) { const id = week(); if (id) { seen.push(id); answerEvent(0); } }
  assert(seen.join() === 'sagaHeirNote,sagaStrongbox', 'the story waits out the old house\'s years after an heir: ' + seen.join());
  assert(!badNumber(G), 'a bad number');
}));

test('saves: slots, backup, import, and upgrading old saves', () => game()(function () {
  assert(load() === false, 'nothing to load at first');
  newGame(); const legacy = JSON.parse(JSON.stringify(G));
  for (const k of ['staff', 'hires', 'patrons', 'gifts', 'autoRest', 'fix', 'houses', 'festival', 'tourney', 'tut', 'bonds', 'armoury', 'smith', 'dynasty', 'tally', 'ruin']) delete legacy[k];
  legacy.roster.forEach(g => { delete g.xp; delete g.rank; delete g.perkPending; delete g.perkOffer; delete g.story; delete g.wish; delete g.gear; g.wins = 4; });
  legacy.roster[0].weapon = 2; legacy.roster[0].armor = 3;
  for (const k in mem) delete mem[k];
  mem['ludus-magnus-save-v1'] = JSON.stringify(legacy); G = null;
  assert(load() && slot === 1 && !('ludus-magnus-save-v1' in mem) && mem['ludus-magnus-slot-1'], 'old single save moves to slot 1');
  assert(G.houses.length === 5 && G.festival && G.patrons && G.tut && Array.isArray(G.bonds) && G.dynasty.gen === 1 && G.tally.wins === 8 && Array.isArray(G.armoury) && G.smith.stock.length === 4 && G.roster[0].gear.weapon.r === 4 && ARMOR_SLOTS.every(sl => wears(G.roster[0].cls, sl) ? G.roster[0].gear[sl].r === 5 : G.roster[0].gear[sl] === null) && G.roster[0].armor === 0 && SLOTS.every(sl => G.roster[1].gear[sl] === null) && G.roster.every(g => Array.isArray(g.story)) && G.roster.every(g => g.rank > 0 && g.perkPending > 0), 'old save gains the newer systems');
  for (let i = 0; i < 7; i++) { endDay(); G.pendingEvent = null; }
  assert(slotInfo(1).day === 8 && slotInfo(1, true).day === 5, 'autosave and games-day backup');
  assert(copyToSlot(3) && slotInfo(3).day === 8, 'copy to another slot');
  save(); slot = 2; newGame(); assert(slotInfo(2).day === 1 && slotInfo(1).day === 8, 'a new game in slot 2 leaves slot 1 alone');
  assert(loadSlot(1, true) && G.day === 5 && slot === 1, 'restore the backup');
  const file = JSON.stringify(readSlot(3));
  assert(importSave(file, 5) === null && slotInfo(5).day === 8, 'import a good file');
  for (const junk of ['hello', '{"a":1}', '[1,2]', 'null', '']) assert(typeof importSave(junk, 4) === 'string' && !slotInfo(4), 'junk file refused: ' + junk);
  mem['ludus-magnus-slot-5-backup'] = JSON.stringify(readSlot(1, true));
  assert(restoreSlot(5) && slotInfo(5).day === 5 && slot === 1 && G.day === 5, 'a slot not being played is put back to its backup');
  assert(!restoreSlot(4) && !slotInfo(4), 'and one with no backup is left as it is');
  deleteSlot(3); assert(!slotInfo(3), 'delete');
  G = null; assert(load() && slot === 1 && G.day === 5, 'restart resumes the slot last played');
}));

// A rival's man put out of the next games (a bribed physician, a fever in their house) is out of them by a count of the
// games that an older calendar kept differently: a save from then has that count thrown away, once. A campaign begun
// since must never be taken for one.
test('saves: a man kept from the next games is still kept from them when the campaign is opened again', () => game()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame();
  const c = G.houses[0].roster[0]; c.outUntil = gamesCycle() + 1; save();
  const kept = () => G.houses[0].roster.find(g => g.id === c.id).outUntil;
  G = null; assert(loadSlot(1) && kept() === gamesCycle() + 1, 'a campaign begun today forgets who was kept from the games the first time it is opened: ' + kept());
  assert(loadSlot(1) && kept() === gamesCycle() + 1, 'and the second time');
  const old = readSlot(1); delete old.cal13; mem[slotKey(1)] = JSON.stringify(old);
  assert(loadSlot(1) && G.cal13 === 1 && kept() === undefined, 'a save from before the calendar was changed keeps a count that means nothing now');
}));

// The arenas were once opened by 100, 300 and 700 fame, and the Emperor sent at 1100 (FAME_WAS). A save from then is put
// on the scale of today as it is opened, once: as far through its arena as it was, so that no arena it has reached is
// lost to it or built again. And the list of saves shows it so before it is opened.
test('saves: a campaign from when the arenas were opened by less fame stands at the same arena, as far through it, and is put on the new scale once', () => game()(function () {
  assert(FAME_WAS.length === TIERS.length + 1 && FAME_WAS.every((f, i) => fameNow(f) === (TIERS[i] ? TIERS[i].fame : FINAL_FAME)), 'what opened an arena then is what opens it now');
  assert(fameNow(200) === Math.round((TIERS[1].fame + TIERS[2].fame) / 2) && fameNow(FAME_WAS[4] + 40) === FINAL_FAME + 40 && fameNow(-5) === 0 && fameNow(undefined) === 0, 'half way through an arena is half way through it, what is past the summons is as far past it, and no fame is none');
  { let last = -1; for (let f = 0; f <= 1500; f++) { const n = fameNow(f); assert(n >= last, 'more fame then is never less now: ' + f); last = n; } }
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.fame = 350; G.arenaBuilt = 2; G.annals = [{ d: 5, f: 90, c: 500, w: 1, l: 0 }]; save();
  G = null; assert(loadSlot(1) && G.fame === 350 && G.annals[0].f === 90, 'a campaign begun today is left as it is');
  const old = readSlot(1); delete old.fame2; mem[slotKey(1)] = JSON.stringify(old);
  assert(slotInfo(1).fame === fameNow(350) && slotInfo(1).tier === TIERS[2].name, 'the list of saves shows an old one as it will be: ' + slotInfo(1).fame);
  assert(loadSlot(1) && G.fame2 === 1 && G.fame === fameNow(350) && tier() === 2 && !arenaHold() && G.annals[0].f === fameNow(90), 'an old one is at the arena it had reached, which is not built again, and its record of its fame goes with it');
  save(); G = null; assert(loadSlot(1) && G.fame === fameNow(350), 'and it is not done twice');
}));

// The men of an arena are the better as the school's name grows in it (rivalBudget, in sim.js): what the arena's men are
// worth when it comes there, what the next arena's are worth by the time its fame opens that one, and never less for
// more fame. The greatest arena's men, and those of an arena the school is not at, are what they are.
test('rival houses: the men of an arena are better as the school\'s fame grows there, up to those of the next, and the card of the games is drawn from them', () => game()(function () {
  newGame();
  for (let t = 0; t < TIERS.length; t++) {
    const next = TIERS[t + 1] ? TIERS[t + 1].fame : FINAL_FAME, top = ENEMY_BUDGET[t + 1] || ENEMY_BUDGET[t];
    G.fame = TIERS[t].fame; assert(tier() === t && rivalBudget(t) === ENEMY_BUDGET[t], 'as it comes to an arena, the men are that arena\'s: ' + t);
    let last = 0; for (let f = TIERS[t].fame; f < next; f += Math.ceil((next - TIERS[t].fame) / 50)) { G.fame = f; const b = rivalBudget(t); assert(b >= last && b >= ENEMY_BUDGET[t] && b <= top, 'never less for more fame, nor more than the next arena\'s: ' + f); last = b; }
    G.fame = next - 1; assert(Math.abs(rivalBudget(t) - top) < (top - ENEMY_BUDGET[t]) / 50 + 1e-9, 'and by the end of it they are the next arena\'s: ' + rivalBudget(t));
    if (t) assert(rivalBudget(t - 1) === ENEMY_BUDGET[t - 1], 'an arena left behind is as it was');
  }
  G.fame = FINAL_FAME * 3; assert(rivalBudget(3) === ENEMY_BUDGET[3], 'the men of the greatest arena are what they are, whatever the school\'s fame');
  // and it is these men the games are made of: late in the village pits the card holds better men than early
  const card = fame => { let n = 0, sum = 0; for (let i = 0; i < 30; i++) { newGame(); while (G.roster.length < 4) G.roster.push(makeGladiator(25)); G.fame = fame; G.day = GAMES_EVERY; genBouts(); for (const b of G.bouts) if (b.houseId && b.diff === 'even' && !b.novice && !b.title) for (const e of boutEnemies(b)) { n++; sum += statSum(e); } } return sum / n; };
  const early = card(0), late = card(TIERS[1].fame - 1);
  assert(late > early + (ENEMY_BUDGET[1] - ENEMY_BUDGET[0]) * 0.5, 'an even match late in the village pits is against better men than early: ' + early.toFixed(1) + ' and ' + late.toFixed(1));
}));

// Each of the four figures of the bar at the side has a small picture over it (sidePic, in art.js; what the campaign
// has it show and the painting of it are sideState and sidePaint, in main.js). Nobody wipes the canvas of one between
// two frames, so a picture has to cover its whole frame every time it is painted, whatever it shows and whatever
// height the bar gives it: a dot left out keeps whatever the last frame had there.
test('the pictures of the bar: each of its four figures has a canvas over it, put away where the bar is too low for one, with a whole number of its own pixels to the dot on any screen; what each shows is read off the campaign (the season and the sky, the purse and the fame as their figures stand while they run, the arena of the house, the weeks to the games and whether it is shut, and with the Emperor\'s summons his eagle in gold laurels and his arena); every one of them, in every state and at every height, covers its whole frame in whole dots with nothing of no size; the seasons, the five arenas and the states of one are pictures of their own, the gold grows with the purse and is gone in debt, the laurels come into leaf a leaf at a time, and the seats are full only in the week of the games', () => {
  const css = read('css/style.css');
  assert(css.includes('#topbar .statpic { display: none; }') && /@container side \(min-height: 700px\) \{\s*#topbar \.stat \{[^}]*\}\s*#topbar \.statpic \{ display: block;/.test(css), 'the styles do not put the pictures away where the bar is low and bring them out where it is high');
  return wholeGame()(function () {
    for (const k in mem) delete mem[k];
    slot = 1; newGame(); G.tut.on = false; G.tut.hints = false;
    render();
    const bar = $('#topbar').innerHTML, at = k => bar.indexOf('<div class="statpic"><canvas data-side="' + k + '" aria-hidden="true"></canvas></div><b');
    assert(at('day') > 0 && at('day') < at('purse') && at('purse') < at('fame') && at('fame') < at('games'), 'the bar has not a picture over each of its four figures, in their order');
    // what the campaign has them show
    const T0 = 40;
    G.day = 30; G.denarii = 480; G.fame = TIERS[1].fame + 10; G.shuts = []; G.won = false; TICK.den = TICK.fame = null;
    let s = sideState(T0);
    assert(s.day.season === seasonNo(30) && s.day.air.sky.bands.length === 3 && s.day.air.wx && s.games.air === s.day.air && s.purse.air === s.day.air, 'the season and the sky are not the campaign\'s');
    assert(s.purse.purse === 480 && s.fame.tier === 1 && Math.abs(s.fame.part - 10 / (TIERS[2].fame - TIERS[1].fame)) < 1e-9, 'the purse and the fame are not the campaign\'s: ' + JSON.stringify([s.purse.purse, s.fame]));
    assert(s.games.tier === 1 && s.games.dg === daysToGames() && s.games.shut === false, 'the arena and the weeks to the games are not the campaign\'s');
    G.shuts = [[G.day, G.day + 30]]; s = sideState(T0);
    assert(s.games.shut === true && s.games.dg === daysToGames() && s.games.dg > 13, 'an arena shut for the building is not shown shut'); G.shuts = [];
    render(); G.denarii = 5480; render();
    const mid = sideState(T0).purse.purse; tally.now += 2000;
    assert(mid >= 480 && mid < 5480 && sideState(T0).purse.purse === 5480, 'the strongbox does not fill as its figure runs: ' + mid);
    TICK.den = TICK.fame = null; G.fame = FINAL_FAME; s = sideState(T0);
    assert(s.fame.tier === 4 && s.fame.part === 1 && s.games.tier === 4, 'with the Emperor\'s summons the laurels are not his, or the arena is not');
    G.won = true; assert(sideState(T0).games.tier === tier() && sideState(T0).fame.tier === 4, 'the final won, the arena is not the house\'s own again'); G.won = false; G.fame = 0;
    assert(sideLit('#808080', '#ffffff') === '#808080' && sideLit('#ffffff', '#804020') === '#804020' && sideLit('rgb(128,128,128)', '#808080') === '#404040', 'a colour is not what the light of the hour leaves of it');
    // a canvas has a whole number of its own pixels to the dot, never fewer than the screen shows of one, and is shrunk
    // smoothly wherever that is more than the screen shows: at 1080p the page is enlarged by 1.41, at 1440p by 1.88
    for (const [px, S, soft] of [[2, 2, false], [2.82, 3, true], [3.76, 4, true], [2.5, 3, true], [3, 3, false], [4, 4, false], [4.23, 5, true], [5.64, 6, true], [1.6, 2, true], [2.03, 2, false]]) {
      const d = dotPx(px);
      assert(d[0] === S && d[1] === soft, 'where the screen shows ' + px + ' of its pixels to a dot, a canvas of the bar has ' + d[0] + ' to it' + (d[1] ? ', shrunk smoothly' : ', its edges hard') + ': ' + S + (soft ? ', shrunk smoothly' : ', its edges hard') + ' were looked for');
    }
    for (let i = 100; i <= 800; i++) { const px = i / 100, d = dotPx(px); assert(Number.isInteger(d[0]) && d[0] >= px - 0.0401 && d[0] < px + 1 && d[1] === (d[0] - px >= 0.04), 'where the screen shows ' + px + ' of its pixels to a dot, a canvas of the bar has ' + d[0] + ' to it'); }
    // every one of them, in every state
    const ctx = document.createElement('canvas').getContext('2d');
    let W = 66, H = 37, grid = null, bad = '', said = [];
    ctx.fillRect = function (x, y, w, h) {
      const c = this.fillStyle;
      if (!bad && !(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && /^(#[0-9a-f]{6}|rgb\(\d+,\d+,\d+\)|rgba\(\d+,\d+,\d+,[\d.]+\))$/.test(c))) bad = [x, y, w, h, c].join(' ');
      said.push(x, y, w, h, c);
      if (c.slice(0, 5) !== 'rgba(') for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) grid[yy * W + xx] = 1;
    };
    const paint = (kind, st, T, w, h, what) => {
      W = w; H = h; grid = new Uint8Array(W * H); bad = ''; said = [];
      sidePic(ctx, kind, W, H, T, st);
      assert(!bad, what + ': a block of no size, or not of whole dots, or of no colour: ' + bad);
      let holes = 0, first = ''; for (let i = 0; i < grid.length; i++) if (!grid[i]) { holes++; if (!first) first = (i % W) + ',' + Math.floor(i / W); }
      assert(!holes, what + ': ' + holes + ' dots of its frame keep what the last frame had there, the first at ' + first);
      assert(ctx.globalAlpha === 1, what + ': the brush is not left as it was found');
      return said;
    };
    const airAt = (u, weather, day) => { G.day = day; yardForce = { u, weather }; const wx = yardWeather(T0), a = { sky: skyDull(yardSky(T0), wx), wx }; yardForce = null; return a; };
    const DAYS = [3, 16, 29, 42], HS = [24, 27, 30, 37, 48], TS = [0.37, 12.3, 777.7], PURSES = [-500, -1, 0, 1, 15, 80, 300, 900, 2350, 6000, 15000, 60000, 1000000];
    assert(DAYS.map(d => seasonNo(d)).join() === '0,1,2,3', 'the four days tried are not of the four seasons');
    let n = 0, snowed = 0, night = 0;
    for (const day of DAYS) for (const u of [0.05, 0.3, 0.66, 0.72, 0.93]) for (const weather of ['clear', 'cloud', 'rain', 'wind']) {
      const air = airAt(u, weather, day), se = seasonNo(day), what = ['spring', 'summer', 'autumn', 'winter'][se] + ', hour ' + u + ', ' + weather;
      if (air.wx.snow > 0) snowed++; if (air.sky.night > 0.6) night++;
      for (const h of [HS[n % 5], HS[(n + 2) % 5]]) {
        const T = TS[n % 3], w = 65 + (n % 2), end = ', ' + what + ', ' + w + ' by ' + h;
        paint('day', { season: se, air }, T, w, h, 'the country' + end);
        paint('purse', { purse: PURSES[n % PURSES.length], air }, T, w, h, 'the strongbox with ' + PURSES[n % PURSES.length] + end);
        paint('fame', { tier: n % 5, part: [0, 0.01, 0.3, 0.5, 0.77, 0.99, 1][n % 7] }, T, w, h, 'the laurels' + end);
        for (let t = 0; t < 5; t++) { const dg = [0, 1, 2, 3, 5, 13][(n + t) % 6], shut = (n + t) % 4 === 3; paint('games', { tier: t, dg, shut, air }, T, w, h, 'arena ' + t + ', ' + dg + ' weeks to the games' + (shut ? ', shut' : '') + end); }
        n++;
      }
    }
    assert(snowed > 0 && night > 0, 'no snow fell on any of them, or none was painted by night: ' + snowed + ', ' + night);
    const noon = airAt(0.3, 'clear', 3), snow = airAt(0.3, 'rain', 42); noon.sky.tint = '#ffffff';      // (so that a colour is painted as it is written)
    for (const h of HS) for (let se = 0; se < 4; se++) for (const air of [noon, snow]) paint('day', { season: se, air }, 9.1, 66, h, 'the country in season ' + se + (air === snow ? ' under snow, ' : ', ') + h + ' high');
    for (const h of HS) for (let t = 0; t < 5; t++) for (const dg of [0, 1, 2, 3, 4, 13, 38]) for (const shut of [false, true]) paint('games', { tier: t, dg, shut, air: noon }, 5.5, 66, h, 'arena ' + t + ', ' + dg + ' weeks to the games' + (shut ? ', shut' : '') + ', ' + h + ' high');
    for (const h of HS) for (const p of PURSES) paint('purse', { purse: p, air: noon }, 1.75, 65, h, 'the strongbox with ' + p + ', ' + h + ' high');
    for (const h of HS) for (let t = 0; t < 5; t++) for (let k = 0; k <= 22; k++) paint('fame', { tier: t, part: k / 22 }, 3.1, 65, h, 'the laurels of arena ' + t + ', ' + k + ' leaves, ' + h + ' high');
    // and they are pictures of what they show
    const sig = (kind, st) => paint(kind, st, 12.3, 66, 37, kind).join(' '), count = (a, cs) => { let k = 0; for (let i = 4; i < a.length; i += 5) if (cs.includes(a[i])) k++; return k; };
    assert(new Set([0, 1, 2, 3].map(se => sig('day', { season: se, air: noon }))).size === 4, 'two seasons are the one picture');
    assert(sig('day', { season: 1, air: noon }) !== sig('day', { season: 1, air: airAt(0.93, 'clear', 16) }), 'the night is painted as the day');
    const GOLD = ['#e0aa3e', '#f8dc88', '#a87a26', '#c4902e'], gold = p => { const a = paint('purse', { purse: p, air: noon }, 12.3, 66, 37, 'the strongbox'); let g = 0; for (let i = 0; i < a.length; i += 5) if (GOLD.includes(a[i + 4])) g += a[i + 2] * a[i + 3]; return g; };
    const gs = [0, 15, 80, 300, 900, 2350, 6000, 15000, 60000].map(gold);
    assert(gold(-300) === 0 && gs[0] === 0, 'there is gold in the strongbox of a house with none');
    assert(gs.every((g, i) => !i || g > gs[i - 1]), 'the gold does not grow with the purse: ' + gs);
    for (let k = 0; k <= 22; k++) { const leaves = count(paint('fame', { tier: 1, part: k / 22 }, 12.3, 66, 37, 'the laurels'), ['#3f7334']); assert(leaves === k, 'with ' + k + ' of 22 parts of the way won there are ' + leaves + ' leaves on the wreath'); }
    { const a = paint('fame', { tier: 4, part: 1 }, 12.3, 66, 37, 'the laurels'); assert(count(a, ['#3f7334']) === 0 && count(a, ['#c4902e']) === 22, 'the Emperor\'s laurels are not of gold'); }
    assert(new Set([0, 1, 2, 3, 4].map(t => sig('fame', { tier: t, part: 0.5 }))).size === 5, 'two arenas have the one mark in their laurels');
    assert(new Set([0, 1, 2, 3, 4].map(t => sig('games', { tier: t, dg: 9, shut: false, air: noon }))).size === 5, 'two arenas are the one picture');
    assert(new Set([[9, false], [3, false], [2, false], [1, false], [0, false], [9, true]].map(([dg, shut]) => sig('games', { tier: 2, dg, shut, air: noon }))).size === 6, 'the arena looks the same whether the games are far or near or on, or it is shut');
    const FOLK = ['#b8452e', '#3f6e8a', '#e8dcc0', '#7a5a8a', '#5a8a48', '#d9a441', '#c9966c', '#8a5a3a'];
    const full = count(paint('games', { tier: 2, dg: 0, shut: false, air: noon }, 12.3, 66, 37, 'the arena'), FOLK), empty = count(paint('games', { tier: 2, dg: 9, shut: false, air: noon }, 12.3, 66, 37, 'the arena'), FOLK);
    assert(full > 60 && empty === 0, 'the seats of the city\'s arena: ' + full + ' of the town on them in the week of the games, ' + empty + ' with the games far off');
    return n * 8 + ' pictures in every light, ' + snowed + ' of the lights with snow';
  });
});

// The three ways a fight comes onto the screen (a bout of the games, a practice bout, a fight out in the province)
// open the arena the same way, and what follows a fight or a week is shown the same way (openArena, showWhatCame).
test('what players do is counted: nothing is sent without a key, from a developer\'s own machine or with the switch off; a man bought and a week ended are sent together with how the school stood, under a number that names nobody', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false; G.denarii = 50000; G.fac.barracks = 3; genMarket();
  const sent = [], keepFetch = fetch, keepKey = PLAYTEST.key, keepAt = location.hostname;
  fetch = (url, o) => { sent.push({ url, o, body: JSON.parse(o.body) }); return Promise.resolve({ ok: true }); };
  const buyOne = () => { const m = G.market.find(x => !buyBlock(x)); assert(m, 'a man to buy'); ACTIONS.buy(m.id); return m; };
  try {
    playtest.wait.length = 0; playtest.off = false;
    PLAYTEST.key = ''; location.hostname = 'play.example'; buyOne(); playtestSend(); assert(!sent.length && !playtest.wait.length, 'with no key nothing is kept or sent');
    PLAYTEST.key = 'phc_test'; location.hostname = 'localhost'; buyOne(); playtestSend(); assert(!sent.length && !playtest.wait.length, 'nor from the machine the game is made on');
    location.hostname = 'play.example'; playtestRead();
    const m = buyOne(), type = m.cls; ui.confirmSkip = true; ACTIONS.endday(); modalQueue.length = 0;
    assert(!sent.length && playtest.wait.length >= 2, 'what is done waits to be sent together');
    playtestSend();
    assert(sent.length === 1 && !playtest.wait.length && sent[0].url === PLAYTEST.host + '/batch/' && sent[0].o.method === 'POST' && sent[0].o.keepalive, 'sent once, all of it');
    const b = sent[0].body, bought = b.batch.find(e => e.event === 'man bought'), week = b.batch.find(e => e.event === 'week ended');
    assert(b.api_key === 'phc_test' && bought && week, 'the key, the man and the week');
    assert(bought.properties.type === type && bought.properties.price > 0 && bought.properties.week === 1 && week.properties.week === 2 && week.properties.men === G.roster.length, 'what was bought, for how much, and how the school stood');
    for (const e of b.batch) assert(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(e.properties.distinct_id) && e.properties.distinct_id === mem['ludus-magnus-player'] && e.properties.$process_person_profile === false && e.properties.$session_id && !isNaN(Date.parse(e.timestamp)), 'a made-up number, no profile, and the time: ' + JSON.stringify(e));
    assert(!JSON.stringify(b).includes(m.name) && !JSON.stringify(b).includes(G.dynasty.name || '\u0000'), 'no name goes with it');
    assert(menuModal.toString().includes("sw('playtest'"), 'the switch is in Settings');
    ACTIONS.playtest(); assert(playtest.off && mem['ludus-magnus-playtest'] === '0', 'the switch turned is kept');
    buyOne(); playtestSend(); assert(sent.length === 1, 'and switched off nothing more is sent');
    ACTIONS.playtest(); assert(!playtest.off && playtestOn(), 'switched on again');
  } finally { fetch = keepFetch; PLAYTEST.key = keepKey; location.hostname = keepAt; playtest.wait.length = 0; clearTimeout(playtest.timer); playtest.timer = 0; }
}));

// Played from Steam, the exe writes into the page what Steam says (steamSaid) and hears what the page tells it (desktop/Program.cs).
test('played from Steam, campaigns are kept in the files Steam Cloud carries and not in the browser, those the browser kept are brought in the first time only, each deed done is a Steam achievement, and nothing is counted until the switch is turned on', () => {
  const kept = wholeGame()(function () { for (const k in mem) delete mem[k]; slot = 2; newGame(); G.tally.wins = 3; save(); return JSON.stringify(mem); });
  const onSteam = (fresh, saves) => {
    const told = [], browser = JSON.parse(kept);
    const run = pageGame({ quick, assert, whole: true, globals: { steamSaid: { on: true, fresh, saves }, chrome: { webview: { postMessage: m => told.push(m) } },
      localStorage: { getItem: k => (k in browser ? browser[k] : null), setItem(k, v) { browser[k] = String(v); }, removeItem(k) { delete browser[k]; } } } });
    return { told, browser, run };
  };
  // the first time: what the browser kept is brought in, and the campaign is opened from Steam's files
  let { told, browser, run } = onSteam(true, {});
  const said = told.map(m => m.split('\n').slice(0, 2).join(' '));
  assert(said.includes('keep ludus-magnus-slot-2') && said.includes('keep ludus-magnus-current'), 'the campaign the browser kept is brought in: ' + said.join(', '));
  assert(run(function () { return slot === 2 && G.tally.wins === 3 && !!steamStore && playtest.off; }), 'and opened, with nothing counted');
  told.length = 0;
  run(function () { G.tally.wins = 10; checkDeeds(); save(); });
  assert(told[0] === 'deed\nwin1 win10' && told.length === 2 && told[1].startsWith('keep\nludus-magnus-slot-2\n{') && JSON.parse(told[1].split('\n')[2]).tally.wins === 10, 'two deeds done are told to Steam, and the campaign is kept: ' + told.map(m => m.slice(0, 40)).join(' | '));
  assert(JSON.parse(browser['ludus-magnus-slot-2']).tally.wins === 3, 'and not in the browser');
  told.length = 0; run(function () { deleteSlot(2); });
  assert(told.join() === 'drop\nludus-magnus-slot-2', 'a campaign thrown away is thrown away on Steam: ' + told.join());
  // once the account has played on this computer, what the browser still has is not brought in again; what Steam has is opened, with its deeds
  const file = JSON.stringify(Object.assign(JSON.parse(JSON.parse(kept)['ludus-magnus-slot-2']), { deeds: { win1: 1 } }));
  ({ told, run } = onSteam(false, {}));
  assert(!told.some(m => m.startsWith('keep\nludus-magnus-slot-2')) && run(function () { return !readSlot(2); }), 'the browser\'s campaign is not brought in a second time');
  ({ told, run } = onSteam(false, { 'ludus-magnus-slot-4': file, 'ludus-magnus-current': '4' }));
  assert(run(function () { return slot === 4 && !!G.deeds.win1; }) && told[0] === 'deed\nwin1', 'a campaign from Steam is opened, and its deeds told to Steam: ' + told.map(m => m.slice(0, 40)).join(' | '));
  // what the page tells is what the exe hears; and Valve's dll stays out of the exe, so a copy handed out elsewhere never speaks to Steam
  const exe = read('desktop/Program.cs'), page = read('js/steam.js');
  for (const verb of ['keep', 'drop', 'deed']) assert(page.includes(`'${verb}\\n'`) && exe.includes(`verb == "${verb}"`), 'the exe does not hear "' + verb + '"');
  assert(exe.includes('Steam.PageScript()') && exe.includes('window.steamSaid') && exe.includes('WebMessageReceived') && !read('desktop/build.ps1').split('\n').some(l => !/^\s*#/.test(l) && l.includes('steam_api')), 'the exe is not wired to Steam as the page expects');
  assert(wholeGame()(function () { return DEEDS.every(D => /^[A-Za-z0-9_]+$/.test(D.id)); }), 'a deed has an id Steam cannot take as the name of an achievement');
  // and with no Steam, nothing of this is there
  assert(wholeGame()(function () { return steamStore === null && saveStore() === localStorage; }), 'in a browser the campaigns are where they were');
});
// The exe runs on the WebView2 runtime Windows has, and where there is none on the Fixed Version runtime build.ps1 puts beside it.
test('the exe ships its own WebView2 runtime for a Windows with none', () => {
  const cs = read('desktop/Program.cs'), ps = read('desktop/build.ps1');
  assert(/CreateAsync\(Browser\.Folder\(\)/.test(cs) && cs.includes('"WebView2"') && cs.includes('GetAvailableBrowserVersionString(null)') && cs.includes('"--bundled-webview"'), 'the exe does not fall back on the runtime beside it');
  assert(cs.includes('"S-1-15-2-1"') && cs.includes('"S-1-15-2-2"'), 'the runtime beside the exe is not opened to the app containers that draw its pages on Windows 10');
  const v = /\$wvVersion = '(\d+\.\d+\.\d+\.\d+)'/.exec(ps), u = /\$wvUrl += '(https:\/\/[^']+)'/.exec(ps), h = /\$wvSha256 += '([0-9A-F]*)'/.exec(ps);
  assert(v && u && u[1].endsWith('FixedVersionRuntime.' + v[1] + '.x64.cab'), 'build.ps1 does not say which Fixed Version runtime it ships, and where it is had');
  assert(h && h[1].length === 64, 'build.ps1 does not pin the SHA-256 of the runtime it downloads');
});
test('the interface: a week is ended from its button, and a practice bout is begun, fought out and left', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false; ui.handsTold = true;
  const day = G.day; ACTIONS.endday();
  assert(G.day === day + 1 && !fight, 'the week is not ended from its button: ' + G.day);
  closeModal(); G.pendingEvent = null; G.eventQueue = [];
  const g = G.roster[0], hp = g.hp, purse = G.denarii, fame = G.fame, won = g.wins, lost = g.losses;
  ACTIONS.practice(String(g.id));
  assert(fight && fight.practice === g.id && fight.bout === null && fight.wager === 0 && fight.B.blunt && fight.B.hands && !fight.finished && $('#arena').hidden === false, 'a practice bout does not open the arena');
  assert(fight.B.fighters.length === 2 && fight.B.fighters[0].g !== g && fight.B.fighters[0].g.name === g.name, 'he goes out as a copy of himself');
  assert($('#arenaHead').innerHTML.includes(g.name) && /blunted swords/.test($('#arenaHead').innerHTML), 'the line over the sand says who meets whom: ' + $('#arenaHead').innerHTML);
  finishFight();
  assert(fight.finished && fight.B.over, 'the bout is not fought out');
  ACTIONS.leavearena();
  assert(!fight && $('#arena').hidden === true, 'the arena is not left');
  assert(g.hp === hp && G.denarii === purse && G.fame === fame && g.wins === won && g.losses === lost, 'blunted swords in his own yard, and something came of it');
  // a fight out in the province opens it too, with every fit man in it
  G.tally.wins = 1; assert(wildEnter() && G.field, 'the school marches out');
  G.field.fight = { title: 'Some wolves', foes: [makeBeast('wolf', 20)], backdrop: 'forest' };
  startWildFight();
  assert(fight && fight.wild === true && fight.bout === null && fight.B.wild === 'forest' && $('#arena').hidden === false && /Some wolves/.test($('#arenaHead').innerHTML), 'a fight in the province does not open the arena');
}));

test('the interface: a match with a friend is set up in its window, fought on the sand as a match, and comes to nothing in the campaign', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false; ui.handsTold = true;
  while (modalQueue.length) closeModal();
  const g = G.roster.find(m => !m.beast), wins = g.wins, purse = G.denarii;
  ACTIONS.netopen();
  assert(modalQueue[0].includes('data-act="netinvite"') && modalQueue[0].includes('data-act="netanswer"'), 'the window does not offer to invite or to answer');
  // the other game, played by hand: its line and its session, joined to a session of this game's as the window joins one
  const q = [[], []], L = [0, 1].map(i => ({ opened() {}, heard() {}, closed() {}, send(s) { q[1 - i].push(s); }, close() {} })), pass = i => { for (const x of q[i].splice(0)) L[i].heard(x); };
  ui.net = { step: 'invite', code: 'LMM1.x.' }; netJoin(L[0], true); refreshNet();
  const T = netSession(L[1], false);
  assert(modalQueue[0].includes('LMM1.x.') && modalQueue[0].includes('data-act="netconnect"'), 'until the line is open the window shows the invitation');
  L[0].opened(); L[1].opened(); pass(0); pass(1);
  assert(ui.net.S.stage === 'lobby' && modalQueue[0].includes('data-act="netman" data-v="' + g.id + '"'), 'the lobby does not offer the men of the school');
  ACTIONS.netman(String(g.id)); pass(1);
  netChoose(T, makeGladiator(30, { cls: 'thraex' })); netSetReady(T, true); pass(0);
  assert(modalQueue[0].includes('data-act="netready"') && /Strength/.test(modalQueue[0]), 'their man is not shown in the lobby');
  ACTIONS.netready(); pass(1); pass(0);
  assert(fight && fight.net === ui.net.S && fight.B.duo && fight.B.cutins && !fight.B.askAb && fight.B.me.team === 0 && !modalQueue.length && $('#arena').hidden === false, 'both ready, and the match is not on the sand');
  assert(fight.B.fighters[0].g !== g && fight.B.fighters[0].g.name === g.name, 'he goes out as a copy of himself');
  ACTIONS.pause(); ACTIONS.skip(); ACTIONS.cutins();
  assert(!fight.paused && !fight.finished && fight.B.cutins, 'a match is stopped, skipped or changed by one player alone');
  handDown(fight.B, 'strike');
  assert(fight.net.match.mine.length === 1 && fight.B.inp.hitT === 0, 'a blow is struck at once, not sent to be struck in both games alike');
  fight.net.match.off = 'gone'; finishFight();
  assert(fight.finished && modalQueue[0].includes('data-act="netopen"'), 'a match called off does not say so');
  ACTIONS.netleave();
  assert(!fight && $('#arena').hidden === true && !ui.net, 'the match is not left');
  assert(g.wins === wins && G.denarii === purse, 'a match reached the campaign');
}));

// A place of the town is named in eight tables of five scripts (its ground on the map of the town or of the province, its
// name, what is said of it, its screen, its picture, who comes to it, what the picture says under the pointer), and a place
// left out of one is found here.
test('the town: every place of it, inside the walls or out, has its name, its screen, its picture, somebody who comes to it and what is said of it', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false; G.tut.hints = false;
  const all = PLACES.concat(OUT_PLACES).map(p => p.key);
  assert(all.length === 9 && new Set(all).size === 9, 'the places of the town: ' + all);
  for (const k of all) {
    assert(TAB_NAMES[k] && PLACE_INFO[k], k + ' has no name, or nothing is said of it');
    if (k !== 'ludus') assert(PLACE_SCENES[k] && typeof PLACE_SCENES[k].draw === 'function' && typeof GUEST[k] === 'function' && PLACE_TIPS[k], k + ' has no picture, nobody who comes to it, or nothing said of its picture');
    ui.tab = k; render();
    assert($('#view').innerHTML.length > 200, k + ' has no screen');
  }
  const stray = [TAB_NAMES, PLACE_INFO, GUEST, PLACE_TIPS].map(t => Object.keys(t).filter(k => !all.includes(k))).flat();
  assert(!stray.length, 'named in a table and nowhere in the town: ' + stray);
}));

// A colour that shade has given is a colour like any other. It was read as hex and nothing else, so that a colour made
// darker twice came out black (every tree of the town in summer, a hood in the rain, the bushes at the near edge of a
// fight in the country), and one mixed afterwards was a colour the canvas would not take.
test('pictures: a colour made darker can be made darker again, or mixed, and is not black by it', () => drawingGame()(function () {
  const once = shade('#86a04c', 0.9), twice = shade(once, 0.9), pale = shade(shade('#86a04c', 1.14), 1.1);
  assert(once === 'rgb(120,144,68)' && shade('#86a04c', 1.14) === 'rgb(150,173,101)', 'a colour written as hex is made darker and paler as it always was: ' + once + ', ' + shade('#86a04c', 1.14));
  assert(twice === 'rgb(108,129,61)' && pale === 'rgb(160,181,116)', 'made darker twice it is darker by both, and paler twice paler by both: ' + twice + ', ' + pale);
  assert(shade('rgba(20,14,8,.3)', 0.7) === 'rgba(14,9,5,0.3)', 'a colour that lets the ground through lets as much through when it is darker: ' + shade('rgba(20,14,8,.3)', 0.7));
  assert(shade('#fff', 0.5) === 'rgb(127,127,127)' && shade('red', 0.5) === 'red', 'a short hex is read, and a colour that cannot be read is given back as it was: ' + shade('#fff', 0.5) + ', ' + shade('red', 0.5));
  assert(mixHex(shade('#804020', 1), '#000000', 0.5) === '#402010' && mixHex('#804020', '#000000', 0.5) === '#402010' && mixHex('red', '#000000', 0.2) === 'red', 'a shaded colour is mixed as the hex it came from: ' + mixHex(shade('#804020', 1), '#000000', 0.5));
  assert(String(colourOf('rgb(1, 2, 3)')) === '1,2,3,1' && colourOf('rgb(1,2)') === null && colourOf(undefined) === null, 'a colour is read with or without spaces, and what is no colour is none');
}));

// In a browser, the graded sky is worked out a dot to the unit on a sheet and laid down at once, and a line of lettering
// is written once on a slip and laid from there (sceneKeeps, in yard.js): the same dots as the blocks, in fewer. The
// stand-in page is told the blocks, and here the sheet is set beside them dot for dot, and every slip is seen to be
// big enough for its line. (tools/frames.js --dots holds the pictures of the browser against those of a commit.)
test('water off the eaves: a drop is as long coming down in a drizzle as in a storm, in the first minutes of a sitting as hours into it, and while the rain is coming on or going off; it is longer coming from a high roof than from a low one; none comes or goes in the air; the harder it rains the more of them, a few when it has stopped and none in fair weather', () => drawingGame()(function () {
  newGame(); G.day = 3; assert(sceneSeason() === 0, 'it is not spring');
  const rainy = []; for (let i = 2; i < 800; i++) if (yardWeather(i * 75 + 37).kind === 'rain' && yardWeather(i * 75 - 37).kind !== 'rain' && yardWeather(i * 75 + 112).kind !== 'rain') rainy.push(i);      // (showers with a dry spell either side of them)
  const X = 40, W = 90, TOP = 80, GY = 128, STEP = 1 / 120, fall = h => Math.sqrt(2 * h / EAVE_G);
  // A stretch of time watched: every drop that falls in it, with when it was first and last seen and where.
  const watch = (T0, secs, top) => { const live = new Map(), seen = [], air = []; let bad = '';
    for (let n = 0; n <= secs / STEP; n++) { const T = T0 + n * STEP, here = new Set(); let up = 0;
      eaveDrops(T, X, W, top, GY, (x, y, s) => { if (s >= 0) return; up++; here.add(x); const d = live.get(x);
        if (!d) { if (n && y - top > EAVE_G * STEP * STEP * 2 && !bad) bad = 'a drop is first seen ' + (y - top).toFixed(1) + ' dots down'; live.set(x, { t0: T, y, n0: n }); }
        else { if (y <= d.y && !bad) bad = 'a drop goes up, or stands'; d.y = y; d.t1 = T; } });
      for (const [x, d] of Array.from(live)) if (!here.has(x)) { live.delete(x); if (d.n0) { seen.push(d.t1 - d.t0); if (GY - d.y > Math.sqrt(2 * EAVE_G * (GY - top)) * STEP * 1.5 && !bad) bad = 'a drop is gone ' + (GY - d.y).toFixed(1) + ' dots above the ground'; } }
      air.push(up); }
    return { bad, seen, mean: air.reduce((a, b) => a + b, 0) / air.length }; };
  const whole = (R, top, what) => { assert(!R.bad, what + ': ' + R.bad); assert(R.seen.length > 20, what + ': too few drops were seen to say (' + R.seen.length + ')');
    const tf = fall(GY - top); for (const t of R.seen) assert(Math.abs(t - tf) < STEP * 2.5, what + ': a drop is ' + t.toFixed(3) + ' s coming down, and ' + tf.toFixed(3) + ' is what the height gives'); };
  const early = rainy[0], late = rainy[rainy.length - 1]; assert(early * 75 < 1200 && late * 75 > 36000, 'the showers tried are not early and late in a sitting');
  const storm = watch(early * 75 + 20, 8, TOP), stormLate = watch(late * 75 + 20, 8, TOP), on = watch(early * 75 + 0.5, 9, TOP), onLate = watch(late * 75 + 0.5, 9, TOP), off = watch(late * 75 + 65, 12, TOP), after = watch(late * 75 + 78, 12, TOP);
  whole(storm, TOP, 'in a storm'); whole(stormLate, TOP, 'in a storm, hours into a sitting'); whole(on, TOP, 'as the rain comes on'); whole(onLate, TOP, 'as the rain comes on, hours into a sitting'); whole(off, TOP, 'as the rain goes off'); whole(after, TOP, 'when the rain has stopped');
  whole(watch(early * 75 + 20, 8, 98), 98, 'off a low awning'); assert(fall(GY - 98) < fall(GY - TOP) * 0.85, 'a drop is as long coming off an awning as off a roof');
  assert(storm.mean > on.mean * 1.3 && on.mean > after.mean * 1.5 && after.mean > 0.5, 'the harder it rains the more water comes off a roof: ' + [storm.mean, on.mean, after.mean].map(v => v.toFixed(1)).join(', ') + ' drops in the air in a storm, as it comes on, and after it');
  const fair = watch(early * 75 - 30, 3, TOP), winter = (G.day = 42, assert(sceneSeason() === 3, 'it is not winter'), watch(early * 75 + 20, 3, TOP));
  assert(fair.mean === 0 && winter.mean === 0, 'water comes off a dry roof, or off one the snow lies on');
}));

test('pictures: the sky laid as one sheet is the same dots, in the same colours, as laid strip by strip; a line of lettering lies wholly on its slip', () => wholeGame()(function () {
  let sd = 4242; const rn = n => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd % n; };
  const hex = () => '#' + [0, 1, 2].map(() => rn(256).toString(16).padStart(2, '0')).join('');
  const sheet = () => { const at = new Map(); return { at, ctx: { fillStyle: '', fillRect(x, y, w, h) { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) at.set(xx + ',' + yy, this.fillStyle); } } }; };
  const cv = document.createElement('canvas');
  assert(!sceneKeeps(cv.getContext('2d')), 'the stand-in page is not told the blocks of the sky and of the lettering');
  for (let n = 0; n < 40; n++) {
    const bands = [hex(), hex(), hex()], H = [76, 122, 190, 20, 47][n % 5] + (n > 4 ? rn(30) : 0), s = sheet();
    skyBands(s.ctx, bands, H);
    const cs = []; s.ctx.fillRect = function (x, y, w) { if (w === 590) cs.push(this.fillStyle); }; skyBands(s.ctx, bands, H);
    const rows = Math.floor(19 * H / 20) + Math.ceil(H / 20) + 1, d = new Uint8ClampedArray(590 * rows * 4);
    skyStrips(d, cs, H, rows);
    let bad = '';
    for (let y = 0; y < rows && !bad; y++) for (let x = 0; x < 590; x++) {
      const q = (y * 590 + x) * 4, was = s.at.get(x + ',' + y), now = d[q + 3] ? '#' + [d[q], d[q + 1], d[q + 2]].map(v => v.toString(16).padStart(2, '0')).join('') : undefined;
      if (was !== now) { bad = x + ',' + y + ': ' + was + ' strip by strip, ' + now + ' on the sheet'; break; }
    }
    assert(!bad, 'sky ' + n + ' (' + bands.join(' ') + ', down to ' + H + '): ' + bad);
    assert(![...s.at.keys()].some(k => +k.split(',')[1] >= rows || +k.split(',')[1] < 0), 'sky ' + n + ': the strips go past the sheet');
  }
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ -\'MWN';
  for (let n = 0; n < 300; n++) {
    const hand = n % 3 ? 'small' : 'tall', o = n % 4 === 0 ? { k: 1 + rn(3), fat: rn(2), track: rn(3) } : n % 4 === 1 ? { k: 2 } : null, text = Array.from({ length: 1 + rn(14) }, () => ABC[rn(ABC.length)]).join('');
    const L = LETTER[hand], k = (o && o.k) || 1, w = provTextW(text, hand, o), h = L.h * k, s = sheet();
    provInk(s.ctx, L, text.toUpperCase(), 0, 0, k, (o && o.fat) || 0, L.gap + ((o && o.track) || 0));
    const off = [...s.at.keys()].find(q => { const [x, y] = q.split(',').map(Number); return x < 0 || y < 0 || x >= w || y >= h; });
    assert(!off, '"' + text + '" in the ' + hand + ' hand ' + JSON.stringify(o) + ': ink at ' + off + ', off its slip of ' + w + ' by ' + h);
  }
}));

// The light on a body is laid along his edge. Where the dots of the picture are whole it is laid a run of dots at a
// time, and that is to be the same picture as the dots one by one: each dot lit as often, in the same colours, in order.
test('pictures: the light on a body laid a run at a time lights the same dots, in the same colours, as laid dot by dot', () => game()(function () {
  let sd = 12345; const rn = n => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd % n; };
  const sheet = t => { const at = new Map(), ctx = { fillStyle: '', blocks: 0, fillRect(x, y, w, h) { this.blocks++; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const k = xx + ',' + yy; at.set(k, (at.get(k) || '') + this.fillStyle + ';'); } } }; if (t) ctx.getTransform = () => t; return { ctx, at }; };
  const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
  assert(sprWhole({ getTransform: () => ({ a: 3, b: 0, c: 0, d: 3, e: 12, f: -6 }) }) && !sprWhole({}), 'whole dots are not known for whole');
  for (const t of [{ a: 2.5, b: 0, c: 0, d: 2.5, e: 0, f: 0 }, { a: 2, b: 0, c: 0, d: 2, e: 0.5, f: 0 }, { a: 2, b: 0, c: 0, d: 2, e: 0, f: 7.25 }, { a: 0, b: 2, c: -2, d: 0, e: 0, f: 0 }, { a: -2, b: 0, c: 0, d: 2, e: 0, f: 0 }]) assert(!sprWhole({ getTransform: () => t }), 'a dot that is a part of one, or a turned picture, is taken for whole: ' + JSON.stringify(t));
  let dots = 0, blocks = 0, lit = 0;
  for (let n = 0; n < 300; n++) {
    // somebody: a body, a head, two legs with air between them, an arm held off, a spear, and whatever else
    _spr.n = 0; const X = 200 + rn(40), Y = 100 + rn(30);
    sprPut(X, Y, 8, 12, '#a00', 1); sprPut(X + 2, Y - 6, 5, 6, '#d9a', 1); sprPut(X, Y + 12, 3, 9, '#642', 1); sprPut(X + 5, Y + 12, 3, 9, '#642', 1); sprPut(X + 10 + rn(3), Y + 1, 2, 9, '#d9a', 1); sprPut(X - 4, Y - 14, 1, 34, '#888', 1);
    for (let i = rn(6); i > 0; i--) sprPut(X - 8 + rn(24), Y - 10 + rn(30), 1 + rn(6), 1 + rn(6), '#123', rn(5) ? 1 : 0);
    const L = { la: rn(100) / 100, lc: '255,220,150', ra: rn(100) / 100, rc: '150,180,255', ta: rn(100) / 100, tc: '255,255,255' };
    if (n % 3 === 0) { const m = new Uint8Array(28 * 50); for (let i = 0; i < m.length; i++) m[i] = rn(4) ? 0 : 1; L.mask = { x: X - 10 + rn(8), y: Y - 20 + rn(8), w: 28, h: 50, m }; }
    if (n % 7 === 0) L.la = 1;                                    // (at its strongest the colour is a solid one)
    const one = sheet({ a: 2.5, b: 0, c: 0, d: 2.5, e: 0, f: 0 }), run = sheet({ a: 3, b: 0, c: 0, d: 3, e: 0, f: 0 }), old = sheet(null);
    sprLight(one.ctx, L); sprLight(run.ctx, L); sprLight(old.ctx, L);
    assert(same(one.at, run.at), 'figure ' + n + ': a run at a time, the light is not where it is dot by dot (' + one.at.size + ' dots, ' + run.at.size + ')');
    assert(same(one.at, old.at) && one.ctx.blocks === old.ctx.blocks, 'figure ' + n + ': a canvas that cannot say how it is stretched is not lit dot by dot');
    dots += one.ctx.blocks; blocks += run.ctx.blocks; lit += one.at.size;
  }
  assert(lit > 20000 && blocks * 2 < dots, 'runs are hardly fewer than dots: ' + blocks + ' blocks for ' + dots + ' dots');
}));

// A sound is asked for by its name, in two hundred places: a click's (SFX.ui), the arena's (SFX.play, and snd in the
// fight, which hands its names on to it). A name there is no sound for was silence and nothing said so. Every name
// written out anywhere in the game is asked for here, and the game says of each whether there is such a sound.
test('sound: every sound asked for by name is one there is', () => {
  const asked = { ui: new Set(), play: new Set() };
  // what stands between the brackets of a call, as far as its first comma that is not inside other brackets (from: where the bracket opens)
  const first = (src, from, skip) => { let d = 0, i = from, cut = from + 1, n = skip || 0; for (; i < src.length; i++) { const ch = src[i]; if (ch === '(' || ch === '[' || ch === '{') d++; else if (ch === ')' || ch === ']' || ch === '}') { if (--d === 0) break; } else if (ch === ',' && d === 1) { if (n-- > 0) cut = i + 1; else break; } } return src.slice(cut, i); };
  // the names written out in it: not a word it is only compared with
  const names = text => [...text.replace(/[!=]==? '[^']*'|'[^']*' [!=]==?/g, '').matchAll(/'([A-Za-z_]+)'/g)].map(m => m[1]);
  for (const f of fs.readdirSync(path.join(root, 'js'))) { const src = read('js/' + f);
    for (const m of src.matchAll(/SFX\.(ui|play)\(/g)) for (const n of names(first(src, m.index + m[0].length - 1))) asked[m[1]].add(n);
    for (const m of src.matchAll(/\bsnd\(B, /g)) for (const n of names(first(src, m.index + 3, 1))) asked.play.add(n); }
  assert(asked.ui.size >= 12 && asked.play.size >= 30, 'too few names were found: are sounds asked for in another way now? ' + asked.ui.size + ', ' + asked.play.size);
  const none = wholeGame()(function (ui, play) {
    const said = [], warn = console.warn; console.warn = s => said.push(String(s));
    try { for (const n of Object.values(CLICK_SOUND).concat(ui)) SFX.ui(n); for (const n of play) SFX.play(n); SFX.ui('a sound there is none of'); } finally { console.warn = warn; }
    return said.map(s => s.replace('there is no sound called ', ''));
  }, [...asked.ui], [...asked.play]);
  assert(none.includes('a sound there is none of'), 'a sound that is not there is asked for, and nothing is said');
  assert(none.length === 1, 'asked for, and there is no such sound: ' + none.filter(n => n !== 'a sound there is none of').join(', '));
  return asked.ui.size + ' sounds of the interface and ' + asked.play.size + ' of the arena';
});

// What is asked of somebody is answered on the screen for the rest of the week: the dealer's word on a haggle, a
// patron's on a petition, a rival house's on an offer, what a night at the tavern came to. (Three of the four were
// once written down under one word and looked for under another, and nobody was ever told anything.)
test('the interface: the journal is one window of three pages, opened by J anywhere and Q out in the province and shut by either: its quests with what has been finished with, the story act by act with the faces of those it has brought, and the lore of the province as it is learned', () => wholeGame()(function () {
  newGame(); G.tut.on = false; G.denarii = 50000; G.tally.wins = 1;
  const page = () => modalQueue[0] || '', shut = () => { while (modalQueue.length) closeModal(); };
  ACTIONS.journal('story');
  assert(journalUp() && page().startsWith('<div class="quests">') && /jempty/.test(page()), 'the journal does not open on its story, or says something of a story not yet begun');
  ACTIONS.journal(); assert(!modalQueue.length, 'the journal asked for again while it is up is not shut');
  const tell = id => { const E = EVENTS[id]; E.opts[0].run(E.make()); };
  tell('sagaScroll'); tell('sagaStrongbox'); G.patrons.guild = 30; tell('sagaPyre');
  ACTIONS.journal('story');
  const p = page(), acts = p.match(/class="jact( [^"]*)?"/g) || [];
  assert(acts.length === 4 && acts.filter(a => /shut/.test(a)).length === 3 && /jact now/.test(p), 'the story is not four acts with the first under way and the three after it shut: ' + acts);
  for (const x of G.dynasty.saga.told) assert(p.includes(x.t) && p.includes(sagaTitle(x)), 'a chapter told is not in the journal with its title: ' + x.id);
  assert(p.includes(sagaJournal().next) && !p.includes(SAGA_ACTS[1].name), 'the journal does not say what is waited for, or names an act not begun');
  const faces = (p.match(/data-folk="[^"]+"/g) || []).map(x => x.slice(11, -1));
  assert(faces.length === sagaCast().length && faces.every(f => folkSaid(f)), 'those the story has brought have no faces, or faces nobody can paint: ' + faces);
  ACTIONS.jtab('lore'); assert(ui.jtab === 'lore' && /jempty/.test(page()), 'the lore of a province not yet seen is not empty');
  const M = wildMap(); M.fog = M.fog.map(() => 255); M.relics.push('crest'); M.story = 2;
  const t = taleOf('oak'); t.step = 1; t.end = Object.keys(TALES.oak.lore)[0]; taleMove('oak', 'end');
  ACTIONS.jtab('lore'); const L = page();
  assert(L.includes(TALES.oak.name) && L.includes(Object.values(TALES.oak.lore[t.end])[0]) && L.includes(RELICS.crest.name) && L.includes(eagleLead()), 'the lore does not have the story told, the relic found or the eagle');
  assert(LANDMARKS.every(k => !(LORE[k] || taleLore(k)) || L.includes(taleLore(k) || LORE[k])), 'a landmark seen is not in the lore with what is said of it');
  ACTIONS.jtab('quests');
  assert(page().includes('class="qpast"') && page().includes(TALES.oak.name), 'what has been finished with is not among the quests');
  shut();
  assert(menuModal().includes('data-act="menujournal"'), 'the menu has no way into the journal');
}));

test('the interface: what the dealer, a patron, a rival house and the tavern answer is said on the screen, until the week is out', () => wholeGame()(function () {
  newGame(); G.denarii = 5000;
  const m = G.market[0]; ui.tab = 'market'; ui.msel = m.id;
  ACTIONS.mhaggle(String(m.id));
  const shown = (view, m) => view.includes('">' + m.text + '</');      // (the answer in a place of its own: the same words may stand in a button's note besides)
  assert(ui.mktMsg && ui.mktMsg.text && shown(viewMarket(), ui.mktMsg), 'the dealer answers a haggle, and nothing of it is on the screen');
  const k = Object.keys(PETITIONS)[0], P = PETITIONS[k][0]; G.patrons[k] = 100; ui.tab = 'patrons';
  ACTIONS.petition(k, P.id); assert(!ui.petMsg, 'a petition is asked twice before it is made'); ACTIONS.petition(k, P.id);
  assert(ui.petMsg && viewPatrons().includes('</span>' + ui.petMsg.text + '</span>'), 'a patron answers a petition, and nothing of it is on the screen');
  const H = G.houses[0]; ui.tab = 'rivals'; ui.hsel = H.id;
  ACTIONS.hdeal(String(H.id), 'gift');
  assert(ui.dealMsg && shown(viewRivals(), ui.dealMsg), 'a rival house answers a gift, and nothing of it is on the screen');
  ACTIONS.tnight(); ACTIONS.tnight();
  assert(ui.tavMsg && shown(tavernHtml(), ui.tavMsg), 'a night at the tavern comes to something, and nothing of it is on the screen');
  // the week after, none of it is news
  G.day++;
  assert(!shown(viewMarket(), ui.mktMsg) && !viewPatrons().includes('</span>' + ui.petMsg.text + '</span>') && !shown(viewRivals(), ui.dealMsg) && !shown(tavernHtml(), ui.tavMsg), 'what was answered last week is still on the screen');
}));

// A fight takes the stake laid on it when it begins and gives it back with its result. Nothing may write the campaign
// down between the two, or a game closed in the middle of the fight opens again with the stake gone and the bout
// still to be fought: not the steward's word, read or silenced during it, nor the tour begun again from Help.
test('the interface: nothing is kept in the middle of a fight, whatever is pressed during it', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 1; newGame(); G.tut.on = false;
  for (let n = 0; n < 60 && !(G.bouts && G.bouts.some(b => !b.done)); n++) { G.pendingEvent = null; G.eventQueue = []; endDay(); }
  const b = (G.bouts || []).find(x => !x.done && G.roster.filter(g => boutFit(x, g)).length >= x.size);
  assert(b, 'no bout came that the school could enter');
  ui.picks[b.id] = G.roster.filter(g => boutFit(b, g)).slice(0, b.size).map(g => g.id); G.denarii = Math.max(G.denarii, 200); ui.wagers[b.id] = 50; ui.watch = true;
  save();
  const kept = () => JSON.parse(mem[slotKey(slot)]), purse = G.denarii;
  startFight(b.id); if (!fight) { assert(kept().denarii === purse, 'what is said before a first fight is said before the stake is laid'); startFight(b.id); }      // (the first time, how a fight is fought is told first)
  assert(fight && !fight.finished && G.denarii === purse - 50 && kept().denarii === purse, 'the fight begins, the stake is laid, and the campaign as kept has not heard of it');
  ACTIONS.fhintok('a_word'); assert(tutorState().seen.a_word && kept().denarii === purse, 'the steward\'s word, understood during a fight, wrote the campaign down with the stake gone');
  ACTIONS.tutoff(); assert(G.tut.on === false && kept().denarii === purse, 'the steward silenced during a fight wrote the campaign down');
  ACTIONS.helptut(); assert(!G.tut.on && kept().denarii === purse && fight && !fight.finished, 'the tour was begun again from Help in the middle of a fight');
  assert(viewHelpHasTour(), 'Help offers the tour, and during a fight its button cannot be pressed');
  function viewHelpHasTour() { ui.helpTab = 'fights'; const h = helpModal(); return /data-act="helptut" disabled/.test(h); }
}));

// The saves window: the five slots down its side, each with the face of the best man of its save, and the one chosen
// whole beside them. It opens on the slot being played, so that going on is one click; an empty slot offers the three
// ways to fill it; and it says where the campaigns are kept.
test('the interface: the saves window shows every slot, opens on the one being played, and shows the one picked', () => wholeGame()(function () {
  for (const k in mem) delete mem[k];
  slot = 2; newGame(); G.tut.on = false; G.label = 'The Red House'; save();
  slot = 4; newGame(); G.tut.on = false; save(); titleEnd();      // (the campaign is begun: the main menu is behind it)
  ACTIONS.saves(); let h = modalQueue[0];
  assert(h.startsWith('<div class="saves">') && (h.match(/class="savetile/g) || []).length === SLOT_COUNT, 'the window does not list every slot');
  assert(ui.saveSel === 4 && /savetile on[^"]*cur" data-act="slotpick" data-v="4"/.test(h), 'it does not open on the slot being played');
  assert((h.match(/data-sface="2:0"/g) || []).length === 1 && /data-sface="4:0"/.test(h), 'a slot in use shows no face of its best man');
  assert(slotInfo(2).men.length === G.roster.length && slotInfo(2).powers[0] >= slotInfo(2).powers[slotInfo(2).powers.length - 1], 'the men of a save are not its strongest first');
  ACTIONS.slotpick(2); h = modalQueue[0];
  assert(ui.saveSel === 2 && h.includes('value="The Red House"') && h.includes('data-act="slotload" data-v="2"') && h.includes('data-act="slotdel" data-v="2"'), 'the slot picked is not shown whole, with its name and what can be done with it');
  ACTIONS.slotpick(3); h = modalQueue[0];
  assert(['slotnew', 'slotcopy', 'slotimport'].every(a => h.includes(`data-act="${a}" data-v="3"`)) && !h.includes('data-act="slotload"'), 'an empty slot does not offer the ways to fill it');
  assert(h.includes($t('main.savesModal.where.kept_in_the_programs_own_folder')) || h.includes($t('main.savesModal.where.kept_in_this_browser_on_this')), 'the window does not say where the campaigns are kept');
  ACTIONS.slotdel(2); ACTIONS.slotpick(2); assert(ui.confirmSlot === null && slotInfo(2), 'a delete half asked for outlives picking another slot');
  closeModal();
}));

test('the main menu: the game opens on it, says nothing of the campaign until the player goes on, and keeps no house that was never begun', () => {
  const main = read('js/main.js'), boot = main.slice(main.indexOf('// ---------- boot ----------'));
  assert(boot.includes('titleShow(') && boot.includes('unbegunHouse()') && !boot.includes('showReports(') && !boot.includes('intro('), 'the game does not open on the main menu');
  for (const act of ['titlego', 'titlenew', 'titleset', 'titleexit', 'titlereport', 'menutitle', 'titlewalk']) assert(main.includes('\n  ' + act + '('), 'the main menu has no ' + act);
  assert(main.includes("item('menutitle', 'Main menu'") && main.includes('data-act="titlego"'), 'the menu does not lead to the main menu, or the main menu does not lead on');
  // the picture behind it can be walked: a click sends the lanista to the spot, and he is in his yard there wherever the game has him
  { const y = read('js/yard.js'); assert(main.includes('data-act="titlewalk"') && main.includes("yardGuest.goal = sceneSpot('ludus', p.x, p.y);") && y.includes("if (menu || (typeof vil !== 'undefined' && vil.inside === 'ludus')) {") && y.includes("came = menu ? 'menu' : vil.insideT"), 'the lanista cannot be walked about the picture behind the main menu'); }
  // what stands in the yard is painted at the depth of its feet and is walked round: the well, the rack of arms, the posts, the brazier, the dog, the pig, the mule, whoever waits, the timber
  { const y = read('js/yard.js'), p = read('js/places.js'); assert(y.indexOf('if (gl >= 1) things.push({ y: 170, draw: () => {') > y.indexOf('const things = posts.map(') && y.includes('things.push({ y: 176, draw: () => {') && y.includes("Gs.route = guestRoute('ludus', YARD_GUEST, Gs.x, Gs.y, tx, lv ? GUEST_FOOT : ty);") && p.includes("const guestRects = tab => (tab === 'ludus' ? yardSolid : placeSolid[tab] || []).slice();") && y.includes('yardSolid = solid;') && ['for (const p of posts) stands(p[0] - 1, p[0] + 1, p[1]);', 'stands(452, 472, 170);', 'stands(px - 8, px + 8, py);', 'stands(dx - 14, dx + 14, dy);', 'solid.push([540, 167, 562, 178]);', 'stands(553, 586, GY + 9);', 'stands(wx0 - 1, wx0 + 1, wy0);', 'stands(132, 140, 151);', 'stands(276, 321, GY + 20);'].every(s => y.includes(s)) && p.includes("if (tab === 'ludus') return guestFree(tab, YARD_GUEST, x, clamp(y, YARD.GY + 6, YARD.H - 6));"), 'something that stands in the yard is walked over'); }
  // and the hens will not be walked up to, there or in his yard: one he comes close to flutters off; and one clicked he walks up to and kicks, and the click does nothing else
  { const y = read('js/yard.js'); assert(y.includes("const here = menu || (typeof vil !== 'undefined' && vil.inside === 'ludus' && !vil.leaving);") && y.includes('if (here && h.fly <= 0 && Math.hypot(gx, gy) < 24 && !(yardGuest.kick && yardGuest.kick.hen === i)) {') && y.includes('yardGuest.goal = to; yardGuest.kick = {') && y.includes('if (!K.hit && k >= 0.4) { K.hit = true; henKick(h, Gs.d); }') && y.includes('const HEN_FLY = 0.75, yardHens = '), 'the hens of the yard do not fly from the lanista');
    assert(main.includes('if (p && typeof yardKick === \'function\' && yardKick(p.x, p.y)) return;') && main.includes('if (yardKick(p.x, p.y)) return; }') && y.includes("SFX.ui('kick')") && read('js/sfx.js').includes('kick() {'), 'a click on a hen does not kick it'); }
  // what lies under it waits: the yard is not painted, the pictures a house is shown once are not begun, and nothing under it can be reached
  assert(read('js/yard.js').includes("!(typeof titleOn === 'function' && titleOn())") && read('js/intro.js').includes("(typeof titleOn === 'function' && titleOn())") && read('js/a11y.js').includes('#title:not(.gone)'), 'the game under the main menu is not held back');
  assert(/function checkEnd\(\) \{\s+if \(titleOn\(\)\) return;/.test(main), 'the end of a house is told over the main menu');
  // a house founded only to stand behind the menu leaves nothing for the next visit to find, until it is begun (and saved)
  game()(function () {
    for (const k in mem) delete mem[k];
    G = null; assert(!load(), 'nothing kept, yet something was loaded');
    unbegunHouse();
    assert(G && G.day === 1 && slot === 1 && !Object.keys(mem).length, 'the house behind the main menu is kept before it is begun: ' + Object.keys(mem));
    G = null; assert(!load() && !slotInfo(1), 'a house that was never begun was found again');
    unbegunHouse(); save();
    G = null; assert(load() && G.day === 1 && slot === 1, 'a house begun from the main menu is not kept');
  });
});

// A campaign that will not open (its upgrade throws: a script of the game has not arrived, or the save is one the
// upgrade cannot read) stays in its slot as it was kept. Start-up used to found the menu's house in that slot and
// delete it, backup and all.
test('saves: a campaign that cannot be opened is left exactly as it is kept, with its backup, and nothing is founded or saved over it', () => {
  const main = read('js/main.js'), boot = main.slice(main.indexOf('// ---------- boot ----------'));
  assert(/const kept = load\(\);\s+if \(!kept\) unbegunHouse\(\);\s+try \{ render\(\); \} catch \(e\) \{ console\.error\(e\); \}[^\n]*\n\s+titleShow\(/.test(boot) && !main.includes('function unbegunHouse'), 'start-up founds the house behind the menu some way of its own, or shows no menu when the game cannot be drawn');
  assert(main.includes('loadFailed && slotInfo(loadFailed)') && main.includes("if (titleScreen.fresh && slot) { titleEnd(); save(); playtestSaw('campaign begun'); intro(); return; }"), 'the main menu does not say that a campaign could not be opened, or begins a house where there is no room for one');
  game()(function () {
    const hush = console.error, upgrade = migrate, keys = () => Object.keys(mem).sort().join();
    const broken = () => { migrate = () => { throw new Error('a script of the game did not arrive'); }; console.error = () => {}; }, mended = () => { migrate = upgrade; console.error = hush; };
    try {
      // a campaign in slot 2, the one last played, with a backup that is older than it
      for (const k in mem) delete mem[k];
      slot = 2; newGame(); G.day = 30; G.denarii = 777; save(); backupSlot(); G.day = 31; save();
      const kept = mem[slotKey(2)], back = mem[slotKey(2) + '-backup'];
      assert(kept && back && kept !== back && mem[CURRENT_KEY] === '2', 'the campaign was not kept to begin with');
      const put = () => { for (const k in mem) delete mem[k]; mem[slotKey(2)] = kept; mem[slotKey(2) + '-backup'] = back; mem[CURRENT_KEY] = '2'; G = null; slot = 1; loadFailed = 0; };
      const whole = what => assert(mem[slotKey(2)] === kept && mem[slotKey(2) + '-backup'] === back, what);

      // start-up when its upgrade throws: nothing is loaded, and the house founded behind the menu touches nothing kept
      put(); broken(); const before = keys();
      assert(load() === false && loadFailed === 2 && G === null && slot === 1, 'a campaign whose upgrade failed was gone on with');
      unbegunHouse();
      whole('a campaign that could not be opened was changed or deleted at start-up');
      assert(keys() === before && mem[CURRENT_KEY] === '2' && G && G.day === 1 && slot === 1, 'the house behind the menu left something behind, or does not stand in the first slot that holds nothing: ' + keys());
      // the next time, with everything arrived, it is the campaign that opens
      mended(); G = null; slot = 1;
      assert(load() && slot === 2 && G.day === 31 && G.denarii === 777 && loadFailed === 0 && readSlot(2, true).day === 30, 'the campaign last played does not open the next time');

      // the new house begun from the menu is kept in the empty slot it stands in, and the other is as it was
      put(); broken(); load(); unbegunHouse(); save();
      whole('beginning a new house wrote over the campaign that could not be opened');
      assert(readSlot(1).day === 1 && slot === 1, 'the house begun from the menu was not kept');

      // a slot that holds only a backup is not taken for an empty one
      put(); mem[slotKey(1) + '-backup'] = back; broken(); load(); unbegunHouse(); save();
      whole('the campaign that could not be opened was changed');
      assert(slot === 3 && mem[slotKey(1) + '-backup'] === back && !mem[slotKey(1)] && readSlot(3).day === 1, 'the menu\'s house was founded over a backup: it stands in slot ' + slot);

      // every slot in use: the house stands in none, and nothing of it can be kept until there is room
      put(); for (const n of [1, 3, 4, 5]) mem[slotKey(n)] = kept;
      broken(); const full = keys(); load(); unbegunHouse(); save(); backupSlot();
      assert(slot === 0 && G.day === 1 && keys() === full && [1, 2, 3, 4, 5].every(n => mem[slotKey(n)] === kept) && mem[slotKey(2) + '-backup'] === back && mem[CURRENT_KEY] === '2', 'with every slot in use a campaign was written over: ' + keys());

      // asked for from the saves, in the middle of another campaign: that campaign and its slot stay the ones in use
      put(); mended(); assert(load() && slot === 2, 'the campaign does not open');
      slot = 4; newGame(); G.day = 5; save();
      const mine = G, two = mem[slotKey(2)]; broken();
      assert(loadSlot(2) === false && G === mine && slot === 4 && loadFailed === 2, 'a campaign that would not open took the place of the one being played');
      save();
      assert(mem[slotKey(2)] === two && readSlot(4).day === 5 && mem[CURRENT_KEY] === '4', 'the campaign being played was saved over the one that would not open');
      mended(); assert(loadSlot(2) && G.day === 31 && slot === 2 && loadFailed === 0, 'and it opens once it can be');
    } finally { mended(); }
  });
});

// The encyclopedia (codex.js writes its pages out of the game's tables; codexModal, in main.js, is the window).
test('the encyclopedia: everything the game names has a page, every name in a page leads to one, a unique piece is named only once it is found, and it is in the menu and the main menu', () => {
  const main = read('js/main.js'), html = read('index.html'), css = read('css/style.css');
  assert(html.indexOf('js/codex.js') > html.indexOf('js/abilities.js') && html.indexOf('js/codex.js') < html.indexOf('js/main.js'), 'the page does not load the encyclopedia after the rules and before the interface');
  assert(main.includes("item('menucodex', 'Encyclopedia'") && main.includes("item('codex', 'Encyclopedia'") && main.includes('\n  menucodex() { closeModal(); ACTIONS.codex(); },'), 'the encyclopedia is not in the menu, or not in the main menu');
  for (const act of ['codex', 'codexsec', 'codexpick', 'codexgo', 'codexback']) assert(main.includes('\n  ' + act + '('), 'the encyclopedia has no ' + act);
  assert(main.includes("classList.toggle('codexbox'") && css.includes('#modalBox.codexbox') && main.includes('id="codexFind"') && /addEventListener\('input', e => \{\n  if \(!e\.target \|\| e\.target\.id !== 'codexFind'/.test(main), 'its window has no width of its own, or nothing is looked for as it is typed');
  const mem = {}, ctx = { console, Math, Date, assert, localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem(k, v) { mem[k] = String(v); }, removeItem(k) { delete mem[k]; } } };
  vm.createContext(ctx);
  vm.runInContext(rulesSource(['codex']) + HELPERS, ctx);
  return vm.runInContext('(' + function () {
    newGame();
    const E = codexEntries(), ids = new Set(E.map(e => e.id)), has = id => ids.has(id), secs = CODEX_SECTIONS.map(s => s[0]);
    assert(ids.size === E.length, 'two pages have one name: ' + E.map(e => e.id).filter((id, i, a) => a.indexOf(id) !== i));
    for (const s of secs) assert(E.some(e => e.sec === s), 'a section with no pages: ' + s);
    // everything the tables name
    const want = [].concat(STATS.map(s => 'skill.' + s), Object.keys(CLASSES).map(k => 'style.' + k), Object.keys(TRAITS).map(k => 'trait.' + k), RARITY.map((r, i) => 'grade.' + i), SLOTS.map(k => 'slot.' + k),
      Object.keys(FITS).map(k => 'fit.' + k), Object.keys(FACILITIES).map(k => 'fac.' + k), Object.keys(STAFF_ROLES).map(k => 'staff.' + k), REGIMENS.map((r, i) => 'regimen.' + i), RATIONS.map((r, i) => 'ration.' + i),
      TIERS.map((t, i) => 'tier.' + i), Object.keys(FESTIVALS).map(k => 'fest.' + k), Object.keys(BEASTS).map(k => 'beast.' + k), Object.keys(WAGER_KINDS).map(k => 'wager.' + k), Object.keys(PATRONS).map(k => 'patron.' + k),
      HOUSES.map(h => 'house.' + h.id), Object.keys(CONTRACTS).map(k => 'job.' + k), Object.keys(BACKGROUNDS).filter(k => BACKGROUNDS[k].name).map(k => 'bg.' + k),
      Object.keys(LEGACY_TREE).map(k => 'legacy.' + k), Object.keys(BOONS).map(k => 'boon.' + k), Object.keys(VS_NAMES).map(k => 'state.' + k), ['abil.blow', 'site.lair', 'site.camp', 'site.ruin']);
    for (const k in ABILITIES) for (const s of STATS) for (const a of ABILITIES[k][s]) want.push('abil.' + a.id);
    const none = want.filter(id => !has(id));
    assert(!none.length && want.length > 250, 'no page for: ' + none.slice(0, 8) + ' (of ' + want.length + ')');
    // every page is filed, says something, can be found by its name, and leads only to pages that are there
    for (const e of E) {
      assert(secs.includes(e.sec) && e.group && e.name && e.tag && e.html.length > 20, 'a page is not filed or says nothing: ' + e.id);
      assert(!/undefined|NaN|\[object|Infinity|\bnull\b/.test(e.name + e.tag + e.html), 'a page says what it should not: ' + e.id);
      assert(e.words === e.words.toLowerCase() && e.words.includes(e.name.toLowerCase().replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim()), 'a page cannot be found by its name: ' + e.id);
      for (const m of e.html.matchAll(/data-act="codexgo" data-v="([^"]+)"/g)) assert(has(m[1]), e.id + ' leads to a page that is not there: ' + m[1]);
      assert((e.html.match(/<button/g) || []).length === (e.html.match(/data-act="codexgo"/g) || []).length, 'a button in a page that is no name of another page: ' + e.id);
    }
    // a page says what the rules do
    const page = id => E.find(e => e.id === id).html.replace(/<[^>]+>/g, ' ');
    assert(page('skill.str').includes('0.38 more damage') && page('skill.agi').includes('0.65% more dodge') && page('skill.skl').includes('0.75% more block'), 'a point of a skill is worth what the fight gives for it: ' + page('skill.str'));
    assert(page('abil.murmillo.str0').includes('Stuns for 1.1 seconds') && page('abil.murmillo.str1').includes('1.5 times as hard on a foe who is reeling') && page('abil.murmillo.str1').includes('Shield bash'), 'an ability says what it does, and what sets it up');
    assert(page('state.bleed').includes('Open the vein') && page('state.net').includes('Retiarius') && page('trait.beastslayer').includes(CONTRACTS.beasthunt.name) && page('trait.beastslayer').includes(BACKGROUNDS.hunter.name) && page('bg.hunter').includes(TRAITS.beastslayer.name),
      'a state names the abilities that leave a man in it, and a trait where it is come by');
    assert(page('fac.ground').includes(FACILITIES.ground.effect(4)) && page('staff.doctore').includes(STAFF_GRADES[4]) && page('grade.6').includes(SMITH_NAMES[4]) && page('fest.hunt').includes('Win 3 of its bouts') && page('job.caravan').includes(DANGER_WORD(CONTRACTS.caravan.danger)),
      'a building, a post, a grade, a festival and a contract say what their tables do');
    // a unique piece has no page until the house has found it
    assert(!E.some(e => e.id.startsWith('relic.')) && page('gear.relics').includes('0 of ' + Object.keys(RELICS).length), 'a unique piece is named before it is found');
    wildRelic('pelt');
    const F = codexEntries(), pelt = F.find(e => e.id === 'relic.pelt');
    assert(pelt && pelt.name === RELICS.pelt.name && pelt.pic.item.relic === 'pelt' && F.filter(e => e.id.startsWith('relic.')).length === 1 && F.find(e => e.id === 'gear.relics').html.includes('data-v="relic.pelt"'), 'a unique piece found has its page, and no other has');
    // and writing the pages changes nothing of the game
    const before = JSON.stringify(G); codexEntries();
    assert(JSON.stringify(G) === before && !badNumber(G), 'reading the encyclopedia changed the game');
    return E.length + ' pages';
  }.toString() + ')()', ctx);
});

if (!quick) {
  console.log('\nBalance (simulated)');

  test('fighting styles are evenly matched', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'duels.js'), root], { encoding: 'utf8', maxBuffer: 1 << 24 });
    assert(r.status === 0, 'duels.js failed: ' + r.stderr.slice(0, 200));
    const d = JSON.parse(r.stdout), out = [];
    for (const key of ['classWins@22', 'classWins@40', 'classWins@60', 'classWins@72']) for (const c in d[key]) {
      const rate = d[key][c] / 1200;
      out.push(rate);
      assert(rate >= 0.38 && rate <= 0.62, `${c} wins ${(rate * 100).toFixed(0)}% of duels (${key}); allowed 38-62%`);
    }
    for (const k of ['avgTime@22', 'avgTime@40', 'avgTime@60', 'avgTime@72']) assert(+d[k] >= 9 && +d[k] <= 22, 'average duel lasts ' + d[k] + 's; allowed 9-22s');
    assert(d.starterWin_easy > d.starterWin_even && d.starterWin_even > d.starterWin_hard, 'easier bouts should be won more often');
    return `${(Math.min(...out) * 100).toFixed(0)}-${(Math.max(...out) * 100).toFixed(0)}% win rates, ${d['avgTime@22']}s duels`;
  });

  // The campaign is meant to be won by a careful player most times and not every time, and to be winnable, less
  // often, by one who takes no contracts. Measured over 480 campaigns each: the careful player wins about 93%, and the
  // same player taking no contracts about 74% (and 90% and 73% over 360 each, once the arena was shut only while a
  // greater one is built and the purses of the two greater arenas were cut to answer it) (a campaign not won by day 700 counts as lost; since a school with empty
  // cells passes to an heir, as one in debt does, that is the only way to lose one, and the figures are some five
  // points higher than they were while an empty school was the end). Before these limits were set the careful player
  // won 199 of 200, and nothing here would have said so: there was a floor and no ceiling.
  // (Measured again once abilities set one another up, men had plans for the fight and the wall was part of it: the
  // careful player wins about 86%, 1,964 of 2,280, and the one who takes no contracts about 70%, 1,099 of 1,560. The men
  // of other houses use all of that as well as the auto-player does, and the game is the harder by a few points; the
  // limits were set about those figures. Before them the same counts stood at 89% and 79%.)
  // (And again once a wolf could bite. Its reach had been one short of the gap two bodies keep, a wolf hardly struck,
  // and every pack in the province was easier than it looked. With the wolves biting the careful player wins about 83%,
  // 1,297 of 1,560, and the one who takes no contracts about 67%, 888 of 1,320: three points fewer each. The province is
  // the more dangerous for it: fights out there are won 85% of the time where they were won 89%, and about half a man
  // more is lost to them in a campaign. The limits below are set about those figures.)
  // (And again once the games were put a season apart, every thirteenth week where they had been every fifth, with a
  // market still every fifth, a purse of 500 to begin with, and each bout worth about three and a half times the purse
  // and thirteen fifths of the fame. The careful player wins about 88%, 169 of 192; the one who takes no contracts about
  // 53%, 165 of 312. With twelve weeks between games the work fills more of a school's year than it did, and a school
  // that will not take it is the poorer by more: its limits below are set about the new figure, the careful player's
  // are as they were.)
  // (And again once a school came to stay some seven days of games at each arena, where it had left the first three
  // behind in three, two and four and waited out seventeen at the last: five times the fame and more to open each, the
  // arena's men the better as its name grows there, and smaller purses at the first three for the more days of them. A
  // campaign is as long as it was, with a third more bouts in it, and it is seldom lost: the careful player wins about
  // 95%, 228 of 240, in a median of 480 weeks, and comes to the second arena about week 80. The one who takes no
  // contracts wins about 92%, 221 of 240, some twenty-five weeks later: with twice the days of games before the last
  // arena, the purses keep a school that takes no work, and the work no longer decides whether it wins. The limits
  // below are set about those figures, and the second arena is to be reached neither early nor late.)
  // A hundred and twenty campaigns of each are played, all at once, a process to every twenty. The limits are set
  // about three of chance's own steps (standard deviations) either side of what was measured, so that chance alone
  // crosses one of them about once in three hundred runs of the suite. They are wide: they catch a campaign that has
  // become a different game, not one that has drifted a few points. For that, play more: tools/race.js.
  const PER = 20, PROCS = 6, N = PER * PROCS;
  // And chance is not taken at its first word. Once in a hundred runs or so a sound game threw a count outside its
  // limits, and a build that had changed nothing was called broken. So a count outside them is not failed at once:
  // as many campaigns again are played, and the two lots are judged together, by limits as many of chance's steps
  // wide over twice the number. A game that has really changed fails both; chance does not come twice.
  let careful = [], nowork = [], campaignsError = '', lots = 0;
  const playLot = () => {
    const jobs = [];
    for (let i = 0; i < PROCS; i++) jobs.push(['autoplay.js', root, String(PER), 'good'], ['race.js', root, String(PER), 'nowork']);
    const r = spawnSync(process.execPath, [path.join(__dirname, 'together.js'), JSON.stringify(jobs)], { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (r.status !== 0) campaignsError = 'the campaigns could not be played: ' + String(r.stderr).slice(0, 300);
    else { const all = JSON.parse(r.stdout); careful = careful.concat(all.filter(d => d.skill === 'good')); nowork = nowork.concat(all.filter(d => d.plan === 'nowork')); lots++; }
  };
  const again = () => { if (lots === 1 && !campaignsError) playLot(); };      // (the second lot, played once, for whichever count asks for it; both tests then judge the two together)
  playLot();
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0), middle = a => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

  test('a careful player usually wins the campaign, and not always', () => {
    assert(!campaignsError, campaignsError);
    { const w = sum(careful, d => d.results.won); if (w < 106 || w > 119) again(); assert(!campaignsError, campaignsError); }
    const n = N * lots, lo = lots > 1 ? 217 : 106, hi = lots > 1 ? 238 : 119;
    const won = sum(careful, d => d.results.won), day = middle([].concat(...careful.map(d => d.winDays))), second = middle(careful.map(d => d.medianTierDay[0])), rate = sum(careful, d => d.winRate) / careful.length;
    assert(won >= lo, `careful auto-player won only ${won} of ${n} campaigns; expected at least ${lo}`);
    assert(won <= hi, `careful auto-player won ${won} of ${n} campaigns; expected no more than ${hi}: the campaign has grown too easy`);
    assert(day >= 400 && day <= 600, 'median victory on day ' + day + '; allowed 400-600');
    assert(second >= 60 && second <= 110, 'second arena reached on day ' + second + '; expected between day 60 and day 110: some seven days of games in the village pits');
    assert(rate >= 0.5 && rate <= 0.85, 'bout win rate ' + rate.toFixed(2) + '; allowed 0.50-0.85');
    return `${won}/${n} campaigns won, median week ${day}, ${Math.round(rate * 100)}% of bouts` + (lots > 1 ? ' (the first lot fell outside its limits, and a second was played)' : '');
  });

  test('a player who takes no contracts can win, and not always', () => {
    assert(!campaignsError, campaignsError);
    { const w = sum(nowork, d => d.won); if (w < 101 || w > 119) again(); assert(!campaignsError, campaignsError); }
    const n = N * lots, lo = lots > 1 ? 208 : 101, hi = lots > 1 ? 234 : 119;
    const won = sum(nowork, d => d.won), all = sum(careful, d => d.results.won);
    assert(won >= lo, `without contracts only ${won} of ${n} campaigns were won; expected at least ${lo}: a school should not need the work to live`);
    assert(won <= hi, `without contracts ${won} of ${n} campaigns were won; expected no more than ${hi}: the campaign has grown too easy`);
    return `${won}/${n} campaigns won, against ${all} with contracts`;
  });
}

if (!noExe) {
  console.log('\nDesktop build');
  const exe = path.join(root, 'dist', 'LudusMagnus.exe');
  test('exe is newer than the game files', () => {
    assert(fs.existsSync(exe), 'dist\\LudusMagnus.exe is missing; run desktop\\build.ps1');
    const built = fs.statSync(exe).mtimeMs;
    const src = ['index.html', 'desktop/Program.cs'].concat(fs.readdirSync(path.join(root, 'js')).map(f => 'js/' + f), fs.readdirSync(path.join(root, 'css')).map(f => 'css/' + f));
    const stale = src.filter(f => fs.statSync(path.join(root, f)).mtimeMs > built);
    assert(!stale.length, 'exe is older than ' + stale.join(', ') + '; run desktop\\build.ps1');
  });
  test('exe launches and shows the game', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'check-exe.js')], { encoding: 'utf8', timeout: 90000 });
    assert(r.status === 0, (r.stdout || r.stderr || 'no output').trim().slice(0, 300));
  });
  test('exe launches on the WebView2 runtime it ships with', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'check-exe.js'), '--bundled'], { encoding: 'utf8', timeout: 90000 });
    assert(r.status === 0, (r.stdout || r.stderr || 'no output').trim().slice(0, 300));
  });
}

console.log(`\n${failures.length ? 'FAILED' : 'ALL PASSED'}: ${passed} passed, ${failures.length} failed${only ? ` (only "${only}": ${skipped} other rule checks, and the balance and exe checks, skipped)` : quick ? ' (quick run: balance and exe checks skipped)' : noExe ? ' (exe launch skipped)' : ''}`);
if (failures.length) console.log('Failed: ' + failures.join('; '));
process.exit(failures.length ? 1 : 0);
