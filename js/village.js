'use strict';
// The village: a small town seen from above, and the only way to get from one screen of the game to another.
// You walk the lanista about it with W A S D, or click a building and he walks there himself. Stepping onto a
// building's doorstep opens its screen. Drawn on the same 590x190 grid as the yard, at 2 canvas pixels per unit.

const VILLAGE = { W: 590, H: 190, S: 2, CELL: 5, SPEED: 190 };
// Each place: its screen, its name on the map, and the ground it stands on (x, y, w, h). The door is in the
// middle of the bottom edge, and the doorstep a little below it.
const PLACES = [
  { key: 'facilities', name: 'Household',  x: 10,  y: 24,  w: 78,  h: 46, kind: 'villa' },
  { key: 'ludus',      name: 'Ludus',      x: 108, y: 22,  w: 98,  h: 48, kind: 'ludus' },
  { key: 'arena',      name: 'Arena',      x: 212, y: 0,   w: 168, h: 72, kind: 'arena' },
  { key: 'patrons',    name: 'Patrons',    x: 388, y: 22,  w: 74,  h: 48, kind: 'temple' },
  { key: 'chronicle',  name: 'Chronicle',  x: 492, y: 26,  w: 76,  h: 44, kind: 'archive' },
  { key: 'market',     name: 'Market',     x: 38,  y: 104, w: 98,  h: 44, kind: 'market' },
  { key: 'smith',      name: 'Blacksmith', x: 168, y: 102, w: 66,  h: 46, kind: 'forge' },
  { key: 'contracts',  name: 'Contracts',  x: 358, y: 102, w: 100, h: 46, kind: 'forum' },
  { key: 'rivals',     name: 'Rivals',     x: 488, y: 102, w: 72,  h: 46, kind: 'tavern' },
];
PLACES.forEach(p => { p.dx = Math.round(p.x + p.w / 2); p.dy = p.y + p.h + 6; });
const placeOf = key => PLACES.find(p => p.key === key) || PLACES[1];
// The arena grows with the school's name, and the town's games with it: a pit dug in a field, a ring of timber, an
// amphitheatre of stone, the great arena built into the north wall, and at the last that arena hung with purple and
// gold for the Emperor's games. Each has its own oval: its two radii, and how far down from the wall its centre lies.
const ARENA_LOOKS = [{ RX: 44, RY: 19, cy: 48, top: 21 }, { RX: 58, RY: 24, cy: 44 }, { RX: 70, RY: 28, cy: 40 }, { RX: 83, RY: 33, cy: 35 }, { RX: 83, RY: 33, cy: 35 }];
const ARENA_NAMES = ['the village pits', 'a timber ring', 'an amphitheatre of stone', 'the great arena', 'the great arena, dressed for the Emperor'];
const ARENA_FLAGS = [[], [2, 10, 15, 23], [2, 6, 10, 15, 19, 23], [2, 6, 10, 15, 19, 23], [2, 6, 10, 15, 19, 23]];      // which of its 26 masts carry a flag
const ARENA_CX = 296;
// Two cottages on the ground the great arena will one day take, while the games are still small enough to leave them;
// and where the school's stables stand on the map, once it has any.
const VIL_HUTS = [[214, 12], [360, 12]], VIL_STABLE = { x: 208, y: 55, w: 19, h: 15 };
// How great the town has grown, with the school's name: 0 a village, 1, 2, and 3 a city. More people in the streets, and from 2 the streets paved.
const townSize = () => typeof G === 'undefined' || !G || typeof tier !== 'function' ? 2 : clamp(tier(), 0, 3);
const TOWN_FOLK = [5, 7, 9, 12];
const arenaLevel = () => typeof G === 'undefined' || !G ? 3 : G.won || G.fame >= FINAL_FAME ? 4 : clamp(tier(), 0, 3);
// The arena's oval: its centre and its two radii, for painting it, for walking round it and for what moves on it. When
// the arena has been rebuilt, the ground it stands on (what a click lands on, where its name hangs) is moved to match,
// and the way round it is worked out afresh. Its gate, and the doorstep before it, never move.
function arenaGeom() {
  const p = PLACES.find(q => q.kind === 'arena'), L = arenaLevel(), K = ARENA_LOOKS[L];
  if (vil.arenaL !== L) { vil.arenaL = L; p.x = ARENA_CX - K.RX - 1; p.w = K.RX * 2 + 2; p.y = K.top || Math.max(0, K.cy - K.RY - 2); p.h = 72 - p.y; vil.grid = null; }
  return { p, L, cx: ARENA_CX, cy: K.cy, RX: K.RX, RY: K.RY };
}
// Things in the way that are not buildings: the fountain, trees, the well.
const VIL_TREES = [[98, 21], [477, 24], [580, 52], [6, 102], [140, 120], [248, 108], [342, 108], [482, 124], [584, 98], [20, 168], [300, 182], [440, 180], [150, 182], [560, 178]];
const VIL_BLOCKS = [{ x: 286, y: 112, w: 20, h: 16 }, { x: 126, y: 176, w: 8, h: 6 }, { x: 366, y: 173, w: 30, h: 9 }].concat(VIL_TREES.map(([x, y]) => ({ x: x - 1, y: y - 2, w: 3, h: 3 })));      // a tree stops you at its trunk, not its shade

const vil = {
  x: 0, y: 0, face: 'down', walk: 0, moving: false, at: null,      // the lanista, and whose doorstep he stands on
  path: null, then: null, keys: {}, npcs: [], raf: 0, last: 0, prev: 0, layer: null, grid: null,
  hover: null, puffs: [], puffT: 0, flock: 0,          // where the mouse is over the map; dust from his feet; when the pigeons last took fright
};
// What each place is, said when the mouse rests on it.
const PLACE_INFO = {
  facilities: 'YOUR HOUSE: STAFF, RATIONS AND THE STORES', ludus: 'YOUR SCHOOL: THE MEN, THEIR TRAINING AND ITS BUILDINGS', arena: 'THE ARENA: BOUTS ON GAMES DAYS',
  patrons: 'THE TEMPLE: THE PATRONS WHOSE FAVOUR YOU NEED', chronicle: 'THE RECORD HOUSE: THE CHRONICLE OF YOUR HOUSE', market: 'THE MARKET: FIGHTERS FOR SALE',
  smith: 'THE BLACKSMITH: WEAPONS AND ARMOUR', contracts: 'THE FORUM: PAID WORK FOR YOUR MEN', rivals: 'THE TAVERN: THE RIVAL HOUSES, DICE AND BETTING',
};

// ---------- the ground: where a man can walk, and how to get somewhere ----------

function vilGrid() {
  const A0 = arenaGeom();                       // (a rebuilt arena throws the old grid away)
  if (vil.grid) return vil.grid;
  const C = VILLAGE.CELL, w = Math.ceil(VILLAGE.W / C), h = Math.ceil(VILLAGE.H / C), g = new Uint8Array(w * h);
  const block = r => { for (let cy = Math.floor(r.y / C); cy <= Math.floor((r.y + r.h - 1) / C); cy++) for (let cx = Math.floor(r.x / C); cx <= Math.floor((r.x + r.w - 1) / C); cx++) if (cx >= 0 && cy >= 0 && cx < w && cy < h) g[cy * w + cx] = 1; };
  PLACES.forEach(p => {
    if (p.kind !== 'arena') return block(p);
    // the arena is an oval: only the ground it really stands on is in the way, not the corners of the box round it
    const A = arenaGeom(), cx = A.cx, cy = A.cy + 3;
    for (let y = Math.floor(p.y / C); y <= Math.floor((p.y + p.h - 1) / C); y++) for (let x = Math.floor(p.x / C); x <= Math.floor((p.x + p.w - 1) / C); x++) {
      const dx = (x * C + C / 2 - cx) / (A.RX + 1), dy = (y * C + C / 2 - cy) / (A.RY + 3);
      if (dx * dx + dy * dy <= 1 && x >= 0 && y >= 0 && x < w && y < h) g[y * w + x] = 1;
    }
  });
  VIL_BLOCKS.forEach(block);
  if (A0.L === 0) { block({ x: A0.cx - A0.RX - 18, y: A0.cy + 3, w: 14, h: 8 }); block({ x: A0.cx + A0.RX + 7, y: A0.cy + 8, w: 14, h: 6 }); }      // the tent and the cart by the pit
  if (A0.L <= 1) VIL_HUTS.forEach(([hx, hy]) => block({ x: hx, y: hy, w: 18, h: 17 }));                                                                   // the cottages that stand where the great arena will
  if (typeof G !== 'undefined' && G && G.fac && (G.fac.stables | 0) >= 1) block(VIL_STABLE);                                                             // the school's stables, against its east wall
  for (let cx = 0; cx < w; cx++) { g[cx] = 1; g[(h - 1) * w + cx] = 1; }               // the map's edge
  for (let cy = 0; cy < h; cy++) { g[cy * w] = 1; g[cy * w + w - 1] = 1; }
  return (vil.grid = { g, w, h });
}
function vilBlocked(x, y) {
  const { g, w, h } = vilGrid(), cx = Math.floor(x / VILLAGE.CELL), cy = Math.floor(y / VILLAGE.CELL);
  return cx < 0 || cy < 0 || cx >= w || cy >= h || g[cy * w + cx] === 1;
}
// The shortest way from one spot to another, as a list of points, going round whatever is in the way.
function vilPath(x0, y0, x1, y1) {
  const { g, w, h } = vilGrid(), C = VILLAGE.CELL;
  const a = Math.floor(y0 / C) * w + Math.floor(x0 / C), b = Math.floor(y1 / C) * w + Math.floor(x1 / C);
  const from = new Int32Array(w * h).fill(-1), q = [a];
  from[a] = a;
  for (let i = 0; i < q.length && from[b] < 0; i++) {
    const c = q[i], cx = c % w, cy = (c - cx) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, ny = cy + dy, n = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || g[n] || from[n] >= 0) continue;
      if (dx && dy && (g[cy * w + nx] || g[ny * w + cx])) continue;                  // no squeezing between two corners
      from[n] = c; q.push(n);
    }
  }
  if (from[b] < 0) return [{ x: x1, y: y1 }];
  const pts = [{ x: x1, y: y1 }];
  for (let c = from[b]; c !== a; c = from[c]) pts.push({ x: (c % w) * C + C / 2, y: Math.floor(c / w) * C + C / 2 });
  return pts.reverse();
}

// ---------- the lanista ----------

// Puts him on a doorstep without the walk: at the start, after loading, when the steward is summoned.
function villagePlace(key) {
  const p = placeOf(key);
  vil.x = p.dx; vil.y = p.dy; vil.at = p.key; vil.path = null; vil.then = null; vil.face = 'down'; vil.moving = false;
  vil.enter = null; vil.outT = 0; vil.leaving = null; vil.inside = INDOORS.includes(p.key) ? p.key : null; if (vil.inside) vil.insideT = performance.now();      // put there, he is put indoors where there is an indoors
}
// Sends him to a door on his own feet. `then` runs when he gets there.
// Where those who have come with work stand in the square, and where the lanista stops to hear each of them.
const GIVER_AT = [[276, 138], [316, 140], [296, 146]], GIVER_STAND = [[286, 141], [306, 143], [296, 153]];
const giverOf = key => typeof key === 'string' && key.startsWith('giver') ? +key.slice(5) : -1;
function villageWalkTo(key, then) {
  if (giverOf(key) >= 0) {
    const i = giverOf(key), [sx, sy] = GIVER_STAND[i], talk = () => { vil.face = i === 2 ? 'up' : i === 1 ? 'right' : 'left'; if (typeof villageTalk === 'function') villageTalk(i); };
    if (Math.hypot(vil.x - sx, vil.y - sy) < 8) { vil.then = null; talk(); return; }
    vil.then = talk; vil.path = vilPath(vil.x, vil.y, sx, sy) || vilPath(vil.x, vil.y, 296, 142);
    return;
  }
  if (key === 'gate') { vil.then = null; vil.path = vilPath(vil.x, vil.y, 582, 83); return; }
  if (key === 'fountain') { vil.then = () => { if (typeof villageTalk === 'function') villageTalk(); }; if (Math.hypot(vil.x - 296, vil.y - 142) < 8) { const f = vil.then; vil.then = null; f(); return; } vil.path = vilPath(vil.x, vil.y, 296, 142); return; }
  const p = placeOf(key);
  vil.then = then || null;
  if (vil.at === p.key && Math.hypot(vil.x - p.dx, vil.y - p.dy) < 7) { vil.path = null; if (INDOORS.includes(p.key) && !vil.inside && !vil.enter) vil.enter = { key: p.key, t: 0 };      // stood on the step outside: he goes in
    const f = vil.then; vil.then = null; if (f) f(); return; }
  vil.path = vilPath(vil.x, vil.y, p.dx, p.dy);
}
// Which building a click landed on ('gate' for the way out of town).
function villageAt(x, y) {
  if (x > 566 && y > 58 && y < 102) return 'gate';
  if (typeof fountainFolk === 'function') { const n = fountainFolk().length;      // whoever is waiting in the square with work: each can be picked out, the nearest to the eye first
    for (const i of [2, 1, 0]) if (i < n && Math.abs(x - GIVER_AT[i][0]) <= 7 && y >= GIVER_AT[i][1] - 25 && y <= GIVER_AT[i][1] + 4) return 'giver' + i; }
  const p = PLACES.find(b => x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 9 && y <= b.y + b.h + 10);
  return p ? p.key : null;
}
function villagePick(cv, e) {
  const r = cv.getBoundingClientRect();
  return villageAt((e.clientX - r.left) / r.width * VILLAGE.W, (e.clientY - r.top) / r.height * VILLAGE.H);
}
function villageKey(e, down) {
  // out in the province the arrow keys march the column too: in town they belong to the lists
  const k = { w: 'u', a: 'l', s: 'd', d: 'r' }[e.key.length === 1 ? e.key.toLowerCase() : ''] || (G && G.field ? { ArrowUp: 'u', ArrowLeft: 'l', ArrowDown: 'd', ArrowRight: 'r' }[e.key] : '');
  if (!k) return false;
  if (down && !vil.keys[k]) vil.held = false;      // a key newly pressed is a new order: he is his own man again
  vil.keys[k] = down;
  return true;
}
const villageStill = () => { vil.keys = {}; };

function moveBy(o, dx, dy) {             // slide along whatever he walks into
  if (dx && !vilBlocked(o.x + dx, o.y)) o.x += dx;
  if (dy && !vilBlocked(o.x, o.y + dy)) o.y += dy;
}
const faceOf = (dx, dy, was) => Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01 ? was : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
// Follows a list of points; true when the last is reached.
function followPath(o, dt, speed) {
  let left = speed * dt;
  while (o.path && o.path.length && left > 0) {
    const t = o.path[0], dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy);
    if (d <= left) { o.x = t.x; o.y = t.y; left -= d; o.path.shift(); o.face = faceOf(dx, dy, o.face); }
    else { o.x += dx / d * left; o.y += dy / d * left; o.face = faceOf(dx, dy, o.face); left = 0; }
  }
  return !o.path || !o.path.length;
}

// Doors he goes in at, instead of standing on the step: he walks into the doorway, small in it, and is gone from the
// map (vil.inside) until he is walked somewhere else; the screen of the place shows him indoors (see places.js).
// Sent somewhere else, he is first seen walking to the door in the picture of the place he is in (vil.leaving: the
// picture says when he has reached it, see placeGuest in places.js and the yard's guest in yard.js); then he comes out
// at that door on the map, and only then sets off. Steered with the keys he is out at once.
const INDOORS = PLACES.map(p => p.key), DOOR_IN = 0.75, DOOR_OUT = 0.45, DOOR_LEAVE = 0.7;      // every building in the town
// On his way to the door he walks half as fast again as he does about the place: brisk, not a sprint. The picture says
// how long that will take him (leaving.need), and the map waits that long and a little over before giving him up.
const LEAVE_PACE = 1.5;
function villageOut() { if (vil.inside || vil.enter) { vil.outKey = vil.inside || vil.enter.key; vil.outT = DOOR_OUT; } vil.inside = null; vil.enter = null; vil.leaving = null; }
// Is the picture of the place on the screen and moving, so that he can be seen to its door?
function sceneShown() { if (typeof document === 'undefined' || (typeof ui !== 'undefined' && (ui.still || ui.noyard))) return false; const cv = document.getElementById('yard'); return !!cv && cv.offsetWidth > 0; }
function villageStep(dt, frozen) {
  if (vil.enter) {                              // on his way in at a door
    vil.enter.t += dt;
    if (vil.enter.t >= DOOR_IN) { const k = vil.enter.key; vil.enter = null; vil.inside = k; vil.insideT = performance.now(); if (typeof villageEnter === 'function') villageEnter(k); }
  }
  if (vil.outT > 0) vil.outT = Math.max(0, vil.outT - dt);
  const k = vil.keys; let kx = (k.r ? 1 : 0) - (k.l ? 1 : 0), ky = (k.d ? 1 : 0) - (k.u ? 1 : 0);
  // the key that walked him in at a door, still held down, does not walk him straight out of it again
  if (vil.held) { if (kx || ky) kx = ky = 0; else vil.held = false; }
  const steer = !frozen && (kx || ky);
  const x0 = vil.x, y0 = vil.y;
  if (!frozen && (kx || ky || vil.path) && (vil.inside || vil.enter)) {      // walked anywhere, he comes out first
    if (vil.inside && vil.path && !kx && !ky && !vil.leaving && sceneShown()) { vil.leaving = { key: vil.inside, t: 0 }; vil.sceneT = performance.now(); }      // sent on foot: to the door of the place, in its picture
    else if (!vil.leaving || kx || ky || !vil.inside) villageOut();
  }
  if (vil.leaving && !frozen) {
    const Lv = vil.leaving; Lv.t += dt;
    if (!vil.path) vil.leaving = null;                                                                    // called back before he reached the door: he stays
    else if (Lv.out || Lv.t > (Lv.need !== undefined ? Lv.need + 0.5 : DOOR_LEAVE) || (Lv.t > 0.2 && performance.now() - (vil.sceneT || 0) > 250)) villageOut();      // at the door (or the picture is not being painted): out he comes
  }
  if (!frozen && (kx || ky)) {                       // steering takes over from any walk he was sent on
    vil.path = null; vil.then = null;
    const n = Math.hypot(kx, ky), s = VILLAGE.SPEED * dt / n;
    moveBy(vil, kx * s, ky * s); vil.face = faceOf(kx, ky, vil.face);
  } else if (!frozen && vil.path && !vil.leaving && !(vil.outT > 0)) {      // he sets off once he is out at the door
    if (followPath(vil, dt, VILLAGE.SPEED)) { vil.path = null; const f = vil.then; vil.then = null; if (f) f(); }
  }
  vil.moving = Math.hypot(vil.x - x0, vil.y - y0) > 0.01;
  vil.idleT = vil.moving || vil.inside || vil.enter ? 0 : (vil.idleT || 0) + dt;      // how long he has stood in the street with nothing to do
  if (vil.moving) { vil.stepT = (vil.stepT || 0) - dt; if (vil.stepT <= 0) { vil.stepT = 0.18; if (typeof SFX !== 'undefined') SFX.ui('step'); } }
  if (vil.moving) { vil.walk += dt * 17; vil.puffT -= dt; if (vil.puffT <= 0) { vil.puffT = 0.16; vil.puffs.push({ x: vil.x + (Math.random() * 4 - 2), y: vil.y, t: 0 }); } }
  for (const q of vil.puffs) q.t += dt;
  if (vil.puffs.length && vil.puffs[0].t > 0.5) vil.puffs.shift();
  const here = PLACES.find(p => Math.abs(vil.x - p.dx) < 7 && Math.abs(vil.y - p.dy) < 5);
  // a doorstep opens when you stop on it, or walk at the door from it; walking by along the street does not, and a man
  // sent somewhere walks past the doors on his way without looking in
  if (here && !vil.path && (steer ? ky < 0 && !vil.inside && !vil.enter : vil.at !== here.key)) {
    vil.at = here.key; if (steer) vil.held = true;
    if (INDOORS.includes(here.key)) { if (!vil.inside && !vil.enter) vil.enter = { key: here.key, t: 0 }; } else if (typeof villageEnter === 'function') villageEnter(here.key);
  }
  else if (!here) vil.at = null;
  // the east gate: walk into it and the school marches out, if it is open
  if (vil.x > 578 && vil.y > 72 && vil.y < 94) { if (!vil.gated) { vil.gated = true; vil.path = null; villageStill(); if (typeof villageGate === 'function') villageGate(); } }
  else if (vil.x < 570) vil.gated = false;

  // townsfolk, going from door to door about their own business
  if (!vil.npcs.length) {
    const tunics = ['#8a4a3a', '#4a6a8a', '#7a7a3a', '#6a4a7a', '#3f7a5a', '#a8763a', '#8a8a8a', '#b06a8a', '#5a8a9a'];
    for (let i = 0; i < 12; i++) { const p = PLACES[(i * 4 + 2) % PLACES.length]; vil.npcs.push({ x: p.dx + (i % 3) * 6 - 6, y: p.dy + 6 + (i % 2) * 4, face: 'down', walk: i, wait: 1 + i * 0.9, path: null, tunic: tunics[i % 9], hair: i % 2 ? '#2a1c14' : '#6a4a2a', skin: ['#d9a57c', '#c9966c', '#8a5a3a', '#e3b48f'][i % 4] }); }
  }
  for (const n of vil.npcs) {
    if (n.path) { n.moving = true; n.walk += dt * 8; if (followPath(n, dt, 38)) { n.path = null; n.moving = false; n.wait = 2 + Math.random() * 7; } continue; }
    n.wait -= dt;
    if (n.wait <= 0) {
      // most errands are to a door; some are only to the square, to sit or to talk
      const sq = Math.random() < 0.3, p = PLACES[Math.floor(Math.random() * PLACES.length)];
      n.path = sq ? vilPath(n.x, n.y, 262 + Math.round(Math.random() * 70), 132 + Math.round(Math.random() * 14)) : vilPath(n.x, n.y, p.dx + Math.round(Math.random() * 16 - 8), p.dy + 5 + Math.round(Math.random() * 6));
    }
  }
  // the pigeons in the square take fright when anyone walks through them
  if (Math.abs(vil.x - 296) < 34 && Math.abs(vil.y - 132) < 20 && vil.moving) vil.flock = 2.6;
  vil.flock = Math.max(0, vil.flock - dt);
}

// A child: half the size of a man and twice as quick.
function vilChild(ctx, X, Y, face, walk, tunic) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X + x), Math.round(Y + y), w, h); }, st = Math.sin(walk) > 0 ? 1 : 0;
  R(-2, -1, 5, 1, 'rgba(0,0,0,.25)'); R(-1, -3 + st, 1, 2, '#d9a57c'); R(1, -3 + (1 - st), 1, 2, '#d9a57c');
  R(-2, -7, 4, 4, tunic); R(-1, -10, 3, 3, '#d9a57c'); R(-1, -11, 3, 1, '#3a2a1c');
  if (face !== 'up') R(face === 'left' ? -1 : 1, -9, 1, 1, '#1c1310');
}

// ---------- drawing ----------

// A step is four moments, not two: a foot forward and the other lifted behind it, the feet passing under him (and he
// rises a little as they do), then the other foot forward, and the feet passing again. Seen from the side his legs
// part and close; from in front or behind they lift by turns. Standing, he is still, but he blinks (given the time, t).
// o.light: the light on him, as on a man in a fight (sprLight, in combat.js): an edge of it down the side it comes
// from. What he is made of is set down as he is drawn, so that it can be found where he ends. o.lightOnly: nothing
// of him but that light, for whoever lays it on after the rest of the picture (the town after dark: drawVillage).
function vilPerson(ctx, X, Y, o) {
  const rec = !!o.light && typeof sprPut === 'function' && typeof sprLight === 'function', only = rec && !!o.lightOnly;
  if (rec) _spr.n = 0;
  const put = (x, y, w, h, c) => { const px = Math.round(X + x), py = Math.round(Y + y); if (rec) sprPut(px, py, w, h, c, 1); if (only) return; ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
  const R = (x, y, w, h, c) => { if (c[3] === 'a' && c[0] === 'r') { if (!only) { ctx.fillStyle = c; ctx.fillRect(Math.round(X + x), Math.round(Y + y), w, h); } return; } put(x, y, w, h, c); };      // (his shadow is no part of him)
  const f = o.face, skin = o.skin || '#d9a57c', hair = o.hair || '#3a2a1c', t = o.tunic, tD = shade(t, 0.72), side = f === 'left' || f === 'right', d = f === 'left' ? -1 : 1;
  const ph = o.moving ? Math.floor((((o.walk % 6.2832) + 6.2832) % 6.2832) / 1.5708) & 3 : -1, up = ph === 1 || ph === 3 ? 1 : 0;      // which moment of the step; and whether he is risen
  const B = (x, y, w, h, c) => R(x, y - up, w, h, c);                                                    // whatever of him is above the legs
  R(-3, -1, 7, 2, 'rgba(0,0,0,.28)');
  if (ph < 0 || up) { R(-2, -4 - up, 2, 3 + up, skin); R(1, -4 - up, 2, 3 + up, skin); }                // legs: standing, or passing under him
  else if (side) { const lead = ph === 0 ? d : -d; R(lead > 0 ? 2 : -3, -4, 2, 3, skin); R(lead > 0 ? -3 : 2, -5, 2, 3, skin); }      // one forward and planted, the other back and lifted
  else { R(-2, ph === 0 ? -5 : -4, 2, 3, skin); R(1, ph === 2 ? -5 : -4, 2, 3, skin); }                 // lifted by turns
  B(-3, -10, 7, 6, t); B(-3, -10, 1, 6, tD); B(3, -10, 1, 6, tD);                                       // body
  if (o.stripe) { B(f === 'left' ? -1 : 1, -10, 1, 6, o.stripe); }
  else B(-3, -6, 7, 1, tD);
  if (side) B(f === 'left' ? -4 : 4, -9 + (ph === 0 ? 1 : 0), 1, 3, skin); else { B(-4, -9 + (ph === 0 ? 1 : 0), 1, 3, skin); B(4, -9 + (ph === 2 ? 1 : 0), 1, 3, skin); }   // arms, swinging
  B(-2, -14, 5, 4, skin); B(-2, -15, 5, 2, hair);                                                       // head
  const blink = o.t !== undefined && !o.moving && Math.sin(o.t * 0.83 + X * 0.37 + Y * 0.11) > 0.992;
  if (f === 'up') B(-2, -14, 5, 3, hair);
  else if (f === 'down') { if (!blink) { B(-1, -12, 1, 1, '#1c1310'); B(1, -12, 1, 1, '#1c1310'); } }
  else { if (!blink) B(f === 'left' ? -2 : 2, -12, 1, 1, '#1c1310'); B(f === 'left' ? 2 : -2, -14, 1, 3, hair); }
  if (o.laurel) { B(-2, -15, 5, 1, '#e3b04a'); }
  if (o.hood) {                                                                                         // a hood up against the weather, and the cloak's edge on the shoulders
    B(-3, -16, 7, 2, o.hood); B(-3, -14, 1, 3, o.hood); B(3, -14, 1, 3, o.hood); B(-3, -10, 7, 1, o.hood);
    if (f === 'up') B(-2, -14, 5, 4, o.hood); else if (f === 'left') B(1, -14, 2, 3, o.hood); else if (f === 'right') B(-2, -14, 2, 3, o.hood);
  }
  if (rec) sprLight(ctx, o.light);
  if (vil.cold && !only) vilBreath(ctx, X, Y, o);      // (in the town, in winter: see drawVillage. Out in the province it is asked for by whoever draws him there: provBreath)
}
// Breath, in the cold. In winter whoever is out of doors breathes a little cloud: it comes from his mouth, goes up
// and forward and is gone, and comes again; quicker from a man walking than from one standing. Not seen from behind
// him. (Each has his own time for it, by what he wears, so that a file of men do not all breathe together.) Feet at
// x, y; o as vilPerson takes it.
function vilBreath(ctx, x, y, o) {
  if (o.face === 'up') return;
  const key = (o.tunic || '') + (o.hair || ''); let seed = 0; for (let i = 0; i < key.length; i++) seed += key.charCodeAt(i) * (i + 3);
  const t = o.t !== undefined ? o.t : performance.now() / 1000, u = t * (o.moving ? 0.6 : 0.38) + seed * 0.0731 + (o.moving ? 0 : x * 0.013), p = (u - Math.floor(u)) / 0.5; if (p > 1) return;
  // a small cloud that grows as it goes: white, with a grey underside to it, since it has to show against snow as
  // well as against a dark wood
  const side = o.face === 'left' || o.face === 'right', d = o.face === 'left' ? -1 : 1, was = ctx.globalAlpha, w = p < 0.25 ? 1 : p < 0.6 ? 2 : 3, hh = p < 0.25 ? 1 : 2;
  const bx = Math.round(side ? x + d * 3 + d * p * 5 - (d < 0 ? w - 1 : 0) : x + 2 + p * 3), by = Math.round(y - (side ? 11 : 9) - p * 5) - hh + 1;      // (from in front it starts below his eyes and to one side, so that it does not lie over his face)
  ctx.globalAlpha = was * 0.7 * (1 - p * p); ctx.fillStyle = '#7d90aa'; ctx.fillRect(bx, by + 1, w, hh);
  ctx.globalAlpha = was * 0.9 * (1 - p * p); ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, by, w, hh);
  ctx.globalAlpha = was;
}

// Everything that does not move, drawn once.
function villageLayer() {
  // What you have built shows on the map, so the map is painted again whenever a level changes.
  const F = (typeof G !== 'undefined' && G && G.fac) || {}, SM = (typeof G !== 'undefined' && G && G.smith) ? (G.smith.level | 0) : 0;
  const AL = arenaGeom().L;                    // (and puts the arena's ground where its size has it, before anything is laid out round it)
  const SHUT = typeof arenaShut === 'function' && typeof G !== 'undefined' && !!G && arenaShut();      // a month without games: its gate barred, its awning in, nobody in the seats
  const SE = typeof seasonNo === 'function' && typeof G !== 'undefined' && G ? seasonNo(G.day) : 0, TS = townSize();      // spring, summer, autumn, winter; and how great a town
  const key = [F.barracks, F.ground, F.infirmary, F.baths, F.shrine, F.stores, F.stables, F.eagle, SM, AL, SHUT ? 1 : 0, SE, TS].map(v => v | 0).join('');
  if (vil.layer && vil.layer.width === VILLAGE.W * VILLAGE.S && vil.layerKey === key) return vil.layer;
  if (vil.layerKey !== key) vil.grid = null;      // what stands in the way may have changed with it
  vil.layerKey = key;
  const GR = ['#7e9a4b', '#869a48', '#8a9250', '#7c8c5a'][SE], GR1 = ['#718c42', '#7a8a40', '#7c8246', '#6e7e50'][SE], GR2 = ['#8eab58', '#98a852', '#a09a58', '#8c9a6c'][SE];      // the grass of the season
  const cv = document.createElement('canvas'); cv.width = VILLAGE.W * VILLAGE.S; cv.height = VILLAGE.H * VILLAGE.S;
  const ctx = cv.getContext('2d'); ctx.setTransform(VILLAGE.S, 0, 0, VILLAGE.S, 0, 0); ctx.imageSmoothingEnabled = false;
  // What each dot of the picture is, for the snow that will lie on it (see the foot of this function): 1 the lit slope
  // of a roof, 5 its shaded slope, 2 the face of a wall, 3 an awning, 4 a tree that keeps its leaf, 6 a bed of the kitchen garden; and nothing for the
  // ground and whatever else there is, which the snow tells apart by its colour. A dot is whatever was painted on it last
  // (cur: what is being painted now), and a wash laid thinly over something does not change what it is.
  const cover = new Uint8Array(VILLAGE.W * VILLAGE.H); let cur = 0;
  const mark = (x, y, w, h, v) => { const x0 = Math.max(0, Math.round(x)), x1 = Math.min(VILLAGE.W, Math.round(x) + Math.round(w)), y0 = Math.max(0, Math.round(y)), y1 = Math.min(VILLAGE.H, Math.round(y) + Math.round(h)); if (x1 > x0) for (let yy = y0; yy < y1; yy++) cover.fill(v, yy * VILLAGE.W + x0, yy * VILLAGE.W + x1); };
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); if (c[0] === '#') mark(x, y, w, h, cur); };
  const ell = (cx, cy, rx, ry, c) => { ctx.fillStyle = c; for (let y = -ry; y <= ry; y++) { const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); ctx.fillRect(Math.round(cx - hw), Math.round(cy + y), hw * 2, 1); if (c[0] === '#') mark(Math.round(cx - hw), cy + y, hw * 2, 1, cur); } };
  const rnd = (i, m) => Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1 * m;

  // grass, with tufts and flowers
  R(0, 0, 590, 190, GR);
  for (let i = 0; i < 520; i++) R(rnd(i, 590), rnd(i + 900, 190), 2, 1, i % 3 ? GR1 : GR2);
  for (let i = 0; i < [46, 26, 6, 0][SE]; i++) R(rnd(i + 50, 590), rnd(i + 70, 190), 1, 1, ['#f2e6a0', '#e8a0a0', '#f4f4f0'][i % 3]);      // flowers in the grass: many in spring, none in winter
  if (SE === 2) for (let i = 0; i < 70; i++) R(rnd(i + 3, 590), rnd(i + 33, 190), 1, 1, i % 2 ? '#c9822e' : '#a8562a');                     // fallen leaves in autumn
  if (SE === 3) for (let i = 0; i < 90; i++) R(rnd(i + 5, 590), rnd(i + 55, 190), 2, 1, 'rgba(240,246,250,.28)');                           // frost in winter
  // lighter and darker stretches, so the green is not one flat colour
  for (let y = 0; y < 190; y += 5) for (let x = 0; x < 590; x += 5) { const n = wildNoise(x / 55, y / 55, 77); if (n > 0.62) R(x, y, 5, 5, 'rgba(255,255,210,.07)'); else if (n < 0.36) R(x, y, 5, 5, 'rgba(0,30,0,.08)'); }
  // a kitchen garden and an orchard along the south wall
  for (let i = 0; i < 6; i++) { R(40 + i * 13, 176, 10, 9, '#6b5028'); if (SE < 3) for (let k = 0; k < 3; k++) R(41 + i * 13 + k * 3, 177 + (k % 2), 2, 6, SE === 2 ? (i % 2 ? '#8a8a3a' : '#a89a48') : i % 2 ? '#6f9a3a' : '#8ab04a'); }
  for (let i = 0; i < 6; i++) mark(40 + i * 13, 176, 10, 9, 6);
  // a hedge under the north wall, an orchard and beehives along the south, and the duck pond
  for (let x = 6; x < 584; x += 5) { if (AL >= 3 && x > 206 && x < 384) continue; const hgt = 3 + Math.round(rnd(x, 2)); R(x, 5, 6, hgt, x % 15 < 5 ? '#3f6a2c' : '#4a7a36'); R(x + 1, 5, 3, 1, '#63903f'); if (SE < 2 && rnd(x + 9, 1) > 0.85) R(x + 2, 6, 1, 1, '#e8a0a0'); }
  for (let i = 0; i < 5; i++) { const ox = 240 + i * 13, oy = 180; ell(ox + 1, oy + 2, 5, 2, 'rgba(0,0,0,.2)'); R(ox, oy - 2, 1, 4, '#5a3c20');
    if (SE === 3) { R(ox - 3, oy - 5, 7, 1, '#5a3c20'); R(ox - 2, oy - 7, 1, 2, '#5a3c20'); R(ox + 2, oy - 8, 1, 3, '#5a3c20'); R(ox, oy - 8, 1, 4, '#6b4a2a'); continue; }      // the orchard bare in winter
    ell(ox, oy - 5, 5, 4, SE === 2 ? '#a8742a' : '#4a7a36'); ell(ox - 1, oy - 6, 3, 2, SE === 2 ? '#cf9a3a' : '#63903f');
    if (SE === 0) { R(ox - 2, oy - 4, 1, 1, '#f8e0e8'); R(ox + 2, oy - 6, 1, 1, '#ffffff'); R(ox + 1, oy - 3, 1, 1, '#f8e0e8'); }                                                    // in blossom in spring, in fruit after
    else { R(ox - 2, oy - 4, 1, 1, '#c23b2e'); R(ox + 2, oy - 6, 1, 1, '#c23b2e'); R(ox + 1, oy - 3, 1, 1, '#e3b04a'); } }
  for (let i = 0; i < 3; i++) { const bx = 328 + i * 8; R(bx, 177, 5, 6, '#d9c070'); R(bx, 177, 5, 1, '#e6d088'); R(bx, 179, 5, 1, '#b89a4a'); R(bx, 181, 5, 1, '#b89a4a'); R(bx + 2, 182, 1, 1, '#3a2a1c'); }
  ell(381, 178, 16, 5, '#5f7f3f'); ell(381, 177, 15, 4, '#4f8fb8'); ell(379, 176, 11, 2, '#6fa8cc');
  if (SE === 3) { ell(381, 177, 15, 4, '#c6d9e6'); ell(379, 176, 11, 2, '#dde9f1'); R(372, 178, 6, 1, '#a9c3d6'); R(385, 176, 5, 1, '#eef5f9'); R(389, 179, 4, 1, '#a9c3d6'); R(376, 175, 3, 1, '#f6fafc'); }      // in winter it is frozen over: grey ice, a crack or two, and where the light lies on it
  for (const [rx, ry] of [[366, 176], [369, 180], [395, 175], [392, 181]]) { R(rx, ry - 4, 1, 5, '#6f8a3a'); R(rx + 1, ry - 3, 1, 4, '#8aa64a'); R(rx, ry - 5, 1, 1, '#7a5a2a'); }
  // the two streets and the lanes between them
  const road = (x, y, w, h) => { R(x, y, w, h, '#cdae78'); for (let i = 0; i < w * h / 26; i++) R(x + rnd(i + x, w - 2), y + rnd(i + y + 7, h - 1), 2, 1, i % 2 ? '#bf9f6a' : '#d9bd8a'); };
  const paved = (x, y, w, h) => { R(x, y, w, h, '#beb59c'); for (let yy = y; yy < y + h; yy += 6) for (let xx = x + (((yy - y) / 6) % 2 ? 0 : 6); xx < x + w; xx += 12) R(xx, yy, Math.min(11, x + w - xx), 5, (xx * 3 + yy) % 5 ? '#c9c2ac' : '#d2ccb8'); R(x, y, w, 1, '#948c76'); R(x, y + h - 1, w, 1, '#948c76'); };
  if (TS >= 2) { paved(4, 74, 582, 18); if (TS >= 3) paved(4, 152, 582, 16); else road(4, 152, 582, 16); } else { road(4, 74, 582, 18); road(4, 152, 582, 16); }      // the upper street is paved when the town is of some size, and the lower when it is a city
  for (const x of [14, 146, 464, 566]) road(x, 92, 12, 60);
  for (const lx of [14, 146, 464, 566]) for (let y = 94; y < 150; y += 2) { if (rnd(lx + y, 1) > 0.55) R(lx - 1 + (rnd(y + 3, 1) > 0.5 ? 0 : 1), y, 1, 2, GR); if (rnd(lx + y + 50, 1) > 0.55) R(lx + 11 - (rnd(y + 9, 1) > 0.5 ? 0 : 1), y, 1, 2, GR); if (rnd(lx * 3 + y, 1) > 0.9) R(lx + 3 + rnd(y, 5), y, 2, 1, '#b8985f'); }
  for (let i = 0; i < 26; i++) {                 // bushes and clumps of wild flowers on the open ground, kept off the streets
    const bx = 8 + rnd(i * 17 + 5, 572), by = [14, 40, 58, 92, 110, 128, 146, 174][i % 8] + rnd(i * 3 + 1, 8);
    if ((by > 70 && by < 96) || (by > 148 && by < 172) || PLACES.some(p => bx > p.x - 6 && bx < p.x + p.w + 6 && by > p.y - 6 && by < p.y + p.h + 8) || (bx > 250 && bx < 350 && by > 88 && by < 156)) continue;
    if (i % 3 === 0) { ell(bx + 1, by + 1, 4, 2, 'rgba(0,0,0,.18)'); ell(bx, by - 1, 4, 3, SE === 2 ? '#8a7a36' : SE === 3 ? '#4a6436' : '#4a7a36'); ell(bx - 1, by - 2, 2, 2, SE === 2 ? '#a8963f' : SE === 3 ? '#5a7848' : '#63903f'); if (i % 2 && SE < 2) R(bx + 1, by - 1, 1, 1, '#e06a8a'); }
    else if (SE < 2) for (let q = 0; q < 5; q++) R(bx + rnd(i + q * 7, 7), by + rnd(i * 5 + q, 4), 1, 1, [['#f2e6a0', '#f4f4f0'], ['#e8a0a0', '#b9a0e0'], ['#f4f4f0', '#e06a8a']][i % 3][q % 2]);
  }
  // the streets are rutted by carts
  for (const [ry, rh] of [[74, 18], [152, 16]]) {
    if (TS >= (ry === 74 ? 2 : 3)) continue;      // no ruts in a paved street
    for (let x = 6; x < 584; x += 3) { if (rnd(x + ry, 1) > 0.25) { R(x, ry + Math.round(rh * 0.36), 2, 1, 'rgba(120,85,40,.28)'); R(x, ry + Math.round(rh * 0.64), 2, 1, 'rgba(120,85,40,.28)'); } }
  }
  // the square, paved, with the fountain in it
  R(254, 92, 92, 60, '#b9b29c');
  for (let y = 92; y < 150; y += 7) for (let x = 254 + (((y - 92) / 7) % 2 ? 0 : 5); x < 346; x += 10) { R(x, y, Math.min(9, 346 - x), 6, (x + y) % 3 ? '#c9c3ae' : '#d4cfbc'); }
  R(254, 92, 92, 1, '#8f8872'); R(254, 151, 92, 1, '#8f8872');
  ell(296, 121, 11, 8, 'rgba(0,0,0,.25)'); ell(296, 119, 11, 8, '#a39d8a'); ell(296, 119, 9, 6, '#5d9ac2'); ell(296, 118, 7, 4, '#7fb6d8'); if (SE === 3) { ell(296, 119, 9, 6, '#c6d9e6'); ell(296, 118, 7, 4, '#dde9f1'); R(289, 121, 5, 1, '#a9c3d6'); R(299, 116, 4, 1, '#f6fafc'); } R(294, 112, 4, 8, '#bdb7a3'); R(293, 111, 6, 2, '#d4cfbc'); if (SE === 3) { R(295, 108, 2, 4, '#e8f1f6'); R(294, 112, 1, 3, '#e8f1f6'); R(297, 112, 1, 2, '#e8f1f6'); }      // (and the fountain with it in winter: its basin ice, and an icicle where the water came out)
  // the square: a statue of some forgotten magistrate, and benches to argue on
  R(291, 104, 10, 4, '#a39d8a'); R(292, 103, 8, 1, '#d4cfbc'); R(294, 95, 4, 8, '#c9c3ae'); R(294, 92, 4, 3, '#d9d2bd'); R(293, 96, 1, 5, '#b5af9b'); R(298, 97, 2, 1, '#c9c3ae');
  if (TS >= 3) { R(294, 95, 4, 8, '#e8b545'); R(294, 92, 4, 3, '#f5d584'); R(293, 96, 1, 5, '#b6832c'); R(298, 97, 2, 1, '#e8b545'); }
  if (TS >= 2) for (const [qx, qy] of [[257, 95], [339, 95], [257, 145], [339, 145]]) { R(qx, qy + 2, 5, 4, '#8a6a3a'); R(qx, qy + 2, 5, 1, '#a8834a'); R(qx, qy - 2, 5, 4, SE === 3 ? '#3f5a34' : '#3f6a2c'); R(qx + 1, qy - 3, 3, 1, '#57863a'); }
  for (const [bx, by] of [[262, 138], [322, 138], [262, 104], [322, 104]]) { R(bx, by, 12, 3, '#8a6a3a'); R(bx, by, 12, 1, '#a8834a'); R(bx + 1, by + 3, 1, 2, '#5a4326'); R(bx + 10, by + 3, 1, 2, '#5a4326'); }
  // flowers by the temple, barrels by the tavern, crates by the market, hay by the school, washing by the forge
  for (const fx of ((F.shrine | 0) >= 1 ? [] : [468])) { R(fx, 66, 8, 5, '#5a4326'); for (let k = 0; k < 4; k++) R(fx + k * 2, 66 + (k % 2), 2, 2, ['#e06a8a', '#f2e6a0', '#b9a0e0', '#e8a0a0'][k]); }
  for (const bx of [478, 562]) { R(bx, 142, 6, 7, '#7a5a2a'); R(bx, 142, 6, 1, '#3a2a1c'); R(bx, 145, 6, 1, '#3a2a1c'); R(bx + 1, 141, 4, 1, '#a8834a'); }
  R(138, 140, 7, 7, '#a8834a'); R(138, 140, 7, 1, '#c9a25a'); R(141, 135, 6, 6, '#a8834a'); R(141, 135, 6, 1, '#c9a25a');
  R(238, 112, 1, 12, '#5a4326'); R(250, 112, 1, 12, '#5a4326'); R(238, 113, 13, 1, '#3a2a1c'); R(240, 114, 3, 4, '#e8e2d0'); R(244, 114, 2, 5, '#b85a48'); R(247, 114, 3, 3, '#8fa8c8');
  // a well on the grass by the kitchen garden, and a cart by the lower street
  R(126, 176, 8, 6, '#8f8872'); R(127, 177, 6, 4, '#2c3f52'); R(125, 172, 1, 5, '#6b4a2a'); R(134, 172, 1, 5, '#6b4a2a'); R(125, 171, 10, 1, '#6b4a2a');
  R(214, 172, 14, 5, '#8a6a3a'); R(214, 171, 14, 1, '#a8834a'); R(216, 176, 3, 3, '#3a2a1c'); R(223, 176, 3, 3, '#3a2a1c'); R(216, 168, 10, 3, '#d9c27a');

  // ----- buildings -----
  // a roof seen from above: the far slope catching the light, the near one in shade, a ridge between them, the tiles
  // in rows with their joints, a few gone dark with age and moss in a joint or two
  const tiles = (x, y, w, h, base) => {
    const mid = Math.floor(h / 2);
    R(x, y, w, mid, shade(base, 1.08)); R(x, y + mid, w, h - mid, shade(base, 0.93));
    for (let yy = y + 2; yy < y + h; yy += 3) R(x, yy, w, 1, shade(base, yy < y + mid ? 0.92 : 0.79));
    for (let xx = x + 3; xx < x + w; xx += 6) { R(xx, y, 1, h, shade(base, 0.84)); R(xx + 1, y, 1, mid, shade(base, 1.17)); }
    for (let q = 0, n = Math.floor(w * h / 200); q < n; q++) R(x + 2 + rnd(x + q * 7, w - 6), y + 1 + rnd(y + q * 13, h - 3), 2, 1, q % 4 ? shade(base, 0.7) : '#6f8a4a');
    R(x, y + mid - 1, w, 2, shade(base, 1.3)); R(x, y + mid + 1, w, 1, shade(base, 0.68));
    R(x, y, w, 1, shade(base, 1.2)); R(x, y + h - 1, w, 1, shade(base, 0.6)); R(x, y, 1, h, shade(base, 1.1)); R(x + w - 1, y, 1, h, shade(base, 0.72));
    mark(x, y, w, mid, 1); mark(x, y + mid, w, h - mid, 5);
  };
  const wall = (x, y, w, h, c) => { R(x, y, w, h, c); for (let q = 0, n = Math.floor(w * h / 110); q < n; q++) R(x + 1 + rnd(x + q * 5, w - 6), y + 3 + rnd(y + q * 11, h - 6), 3 + (q % 3), 1 + (q % 2), q % 2 ? shade(c, 0.94) : shade(c, 1.05)); R(x, y, w, 1, shade(c, 0.74)); R(x, y + 1, w, 2, 'rgba(30,18,8,.16)'); R(x, y + h - 2, w, 2, shade(c, 0.84)); R(x, y + h - 3, w, 1, 'rgba(60,40,20,.12)'); R(x, y, 1, h, shade(c, 0.88)); R(x + w - 1, y, 1, h, shade(c, 0.88)); mark(x, y, w, h, 2); };      // plaster patched and faded, shade under the eaves, dirt at the foot
  const door = (p, w, h, c) => { const x = p.dx - Math.floor(w / 2), y = p.y + p.h - h; R(x - 1, y - 1, w + 2, h + 1, '#5a4326'); R(x, y, w, h, c || '#3a2416'); R(p.dx - 5, p.y + p.h, 10, 2, '#b8a888'); };
  const win = (x, y) => { R(x - 1, y, 1, 4, '#6f5140'); R(x + 3, y, 1, 4, '#6f5140'); R(x, y, 3, 4, '#3a2e24'); R(x, y, 3, 1, '#8a7a5a'); R(x - 1, y + 4, 5, 1, '#cfc4a8'); };      // shutters, and a sill
  // every building throws its shade down and to the right, as the trees and the arena do
  const shadow = p => { R(p.x + 3, p.y + p.h, p.w, 4, 'rgba(0,0,0,.22)'); R(p.x + p.w, p.y + 5, 3, p.h - 1, 'rgba(0,0,0,.2)'); R(p.x + 5, p.y + p.h + 4, p.w - 2, 1, 'rgba(0,0,0,.1)'); };
  for (const p of PLACES) {
    const { x, y, w, h } = p;
    if (p.kind !== 'arena') shadow(p);
    if (p.kind === 'villa') {                 // your own house: tiled, with an open court and a garden in it
      tiles(x, y, w, 30, '#b5522e'); R(x + 26, y + 8, 26, 14, '#5a2a18'); R(x + 27, y + 9, 24, 12, '#6f9a4a'); R(x + 36, y + 13, 6, 4, '#6fb0d0'); R(x + 30, y + 11, 2, 2, '#3f6a2a'); R(x + 46, y + 17, 2, 2, '#3f6a2a');
      wall(x + 2, y + 30, w - 4, 16, '#ead9b4'); for (const cx of [x + 8, x + 18, x + w - 21, x + w - 11]) win(cx, y + 35);
      R(p.dx - 9, y + 31, 2, 15, '#f4ecd8'); R(p.dx + 7, y + 31, 2, 15, '#f4ecd8'); door(p, 8, 11);
    } else if (p.kind === 'ludus') {          // the school: barracks round a sanded yard, and everything you have built there
      const bl = F.barracks | 0, gl = F.ground | 0, il = F.infirmary | 0, wl = F.baths | 0, ch = bl >= 2 ? 17 : 20;
      tiles(x, y, w, 32, bl >= 1 ? '#a8482a' : '#9a7a42');                               // thatch until the barracks are built up; tile after
      if (bl === 0) for (let q = 0; q < 60; q++) R(x + 1 + rnd(q + 500, w - 3), y + 1 + rnd(q + 560, 30), 1, 2, q % 2 ? '#c8a85a' : '#7a5e30');
      R(x + 16, y + 7, w - 32, ch + 2, '#5a2a18'); R(x + 17, y + 8, w - 34, ch, '#e2c98f');
      for (let q = 0; q < 26; q++) R(x + 18 + rnd(q + 3, w - 38), y + 9 + rnd(q + 9, ch - 3), 2, 1, '#d2b77c');
      // the training ground: a post for each level, then a chalked ring, then a rack of arms and a statue of some old champion
      for (let q = 0; q <= gl; q++) { const px = x + 24 + q * 13; R(px, y + 12, 2, 8, '#7a5a2a'); R(px - 1, y + 12, 4, 1, '#7a5a2a'); R(px, y + 20, 3, 1, 'rgba(0,0,0,.2)'); if (gl >= 2) { R(px, y + 14, 2, 2, '#a8452e'); } }
      if (gl >= 2) for (let q = 0; q < 26; q++) { const a2 = q / 26 * 6.283; R(x + w / 2 + Math.cos(a2) * 24, y + 8 + ch / 2 + Math.sin(a2) * (ch / 2 - 2), 2, 1, '#f6ecc8'); }
      if (gl >= 3) { const rx = x + 20; R(rx, y + 9, 1, 6, '#5e4426'); R(rx + 6, y + 9, 1, 6, '#5e4426'); R(rx, y + 10, 7, 1, '#7a5a2a'); for (let q = 0; q < 3; q++) R(rx + 1 + q * 2, y + 7, 1, 6, '#c1c7cc'); R(x + w - 44, y + 9, 4, 2, '#c9c0aa'); R(x + w - 43, y + 5, 2, 4, '#d6ccb8'); R(x + w - 43, y + 4, 2, 1, '#e8e2d2'); }
      // the baths: a trough, then a pool, then a larger one rimmed in white, then a dome over the hot room
      if (wl === 0) { R(x + w - 28, y + ch + 3, 6, 2, '#6b4f2c'); R(x + w - 27, y + ch + 3, 4, 1, '#5aa0d0'); }
      else { const pw = wl >= 2 ? 11 : 8, phh = wl >= 2 ? 6 : 5, px = x + w - 19 - pw, py = y + 8 + ch - phh - 1; R(px, py, pw, phh, wl >= 2 ? '#f4fafb' : '#b8ab94'); R(px + 1, py + 1, pw - 2, phh - 2, '#4f8fb8'); R(px + 2, py + 1, pw - 5, 1, '#8fc3e0'); }
      if (wl >= 3) { ell(x + w - 9, y + 15, 6, 5, '#7f97a4'); ell(x + w - 9, y + 14, 6, 4, '#a8c4d0'); ell(x + w - 11, y + 12, 3, 2, '#cfe2ea'); R(x + w - 10, y + 9, 2, 2, '#e3b04a'); }
      // the barracks' front, seen from the same side as every other front in the town: the roof comes down to its eaves
      // before the wall begins. One floor; then two, with a row of small windows under the eaves; then a colonnade along it
      const wy = bl >= 2 ? y + 30 : y + 32, wh = y + 48 - wy;
      wall(x + 2, wy, w - 4, wh, bl >= 2 ? '#e6d6ae' : '#dccba0');
      for (let cx = x + 8; cx < x + w - 8; cx += 11) { if (Math.abs(cx + 1 - p.dx) <= 9) continue; win(cx, bl >= 2 ? y + 39 : y + 37); if (bl >= 2) { R(cx, y + 33, 3, 3, '#3a2e24'); R(cx, y + 33, 3, 1, '#8a7a5a'); } }
      door(p, 10, 12, '#4a2c18'); R(p.dx - 7, y + 33, 14, 2, '#7e241c');
      if (bl >= 3) {
        // a colonnade stood out in front of the wall: the wall behind it lies in the shade of the roof it carries, deepest
        // under the beam; each column is lit down its left side, throws its own shadow on the wall, and stands on a step
        R(x + 2, wy + 1, w - 4, wh - 1, 'rgba(46,28,14,.3)'); R(x + 2, wy + 1, w - 4, 2, 'rgba(20,12,6,.3)'); R(x + 2, wy + 3, w - 4, 1, 'rgba(20,12,6,.14)');
        R(x + 1, y + 46, w - 2, 2, '#e4dcc8'); R(x + 1, y + 46, w - 2, 1, '#f6f0e0'); R(x + 2, y + 45, w - 4, 1, 'rgba(20,12,6,.3)');
        const cols = []; for (let cx = p.dx - 11; cx >= x + 3; cx -= 12) cols.push(cx); for (let cx = p.dx + 8; cx + 3 <= x + w - 3; cx += 12) cols.push(cx);      // set out from the door, so that it stands midway between the two beside it
        for (const cx of cols) {
          R(cx + 3, wy + 2, 2, wh - 4, 'rgba(20,12,6,.3)');                                             // its shadow, on the wall behind
          R(cx, wy + 1, 3, wh - 2, '#f4eedc'); R(cx, wy + 1, 1, wh - 2, '#fffaf0'); R(cx + 2, wy + 1, 1, wh - 2, '#cfc6b0');
          R(cx - 1, wy, 5, 2, '#fbf6ea'); R(cx - 1, wy + 1, 5, 1, '#ddd4be');                           // capital
          R(cx - 1, y + 45, 5, 2, '#fbf6ea'); R(cx - 1, y + 46, 5, 1, '#d6ccb6');                       // base
        }
        R(x + 1, wy - 1, w - 2, 1, '#f0e8d6'); for (let q = 0; q < 3; q++) R(p.dx - 8 + q * 2, wy - 2 - q, 16 - q * 4, 1, q === 2 ? '#e8b545' : '#f0e8d6'); }      // a low gable over the door, lying on the roof
      // the infirmary: a stretch of the front whitewashed, under a green cross, wider as it is improved, with a door of its own
      if (il >= 1) { const iw = 9 + il * 4; R(x + 2, wy, iw, wh, '#f6f1e4'); R(x + 2, wy, iw, 1, '#cfc8b4'); R(x + 2 + iw, wy, 1, wh, '#b8ab94'); R(x + 2, wy + wh - 2, iw, 2, '#ddd6c2'); const cxx = x + 2 + Math.floor(iw / 2); R(cxx, wy + 2, 1, 5, '#3f8a3a'); R(cxx - 2, wy + 4, 5, 1, '#3f8a3a'); if (il >= 2) { R(cxx - 2, y + 40, 4, 8, '#3a2416'); R(cxx - 3, y + 39, 6, 1, '#5a4326'); } if (il >= 3) { R(x + 1, wy - 2, iw + 2, 2, '#c2552e'); R(x + 1, wy - 2, iw + 2, 1, '#de7652'); } }
      R(x + w - 6, y + 22, 1, 11, '#5a4326'); R(x + w - 5, y + 22, 6, 4, '#a02d22'); R(x + w - 5, y + 22, 6, 1, '#c8483a');
    } else if (p.kind === 'arena') {          // the arena: as great as the school's name has made the games here (ARENA_LOOKS)
      const { cx, cy, RX, RY, L } = arenaGeom(), rd = Math.round, gy = y + h;      // gy: the foot of its gate, on the street
      const ring = (rx, ry, far, near) => { for (let yy = -ry; yy <= ry; yy++) { const hw = rd(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)))); ctx.fillStyle = yy < 0 ? far : near; ctx.fillRect(rd(cx - hw), rd(cy + yy), hw * 2, 1); } };
      const on = (a2, rr) => [cx + Math.cos(a2) * RX * rr, cy + Math.sin(a2) * RY * rr];
      if (L === 0) {
        // ----- the village pits: a hole dug in a field, the earth thrown up round it for people to stand on -----
        ell(cx, cy + 3, RX + 7, RY + 6, '#93a055'); ell(cx, cy + 3, RX + 4, RY + 4, '#a89a5e');                       // the grass about it trodden bare
        for (let q = 0; q < 46; q++) { const a2 = rnd(q + 300, 6.283), rr = 0.95 + rnd(q + 340, 0.2); R(cx + Math.cos(a2) * RX * rr, cy + 3 + Math.sin(a2) * (RY + 3) * rr, 2, 1, q % 2 ? '#9a8a52' : '#bcae76'); }
        R(cx - 6, cy + RY - 2, 12, gy - cy - RY + 5, '#b59a64'); for (let q = 0; q < 8; q++) R(cx - 5 + rnd(q + 380, 9), cy + RY + rnd(q + 390, gy - cy - RY + 2), 2, 1, '#a8894f');      // the track down from the street
        ell(cx + 2, cy + 4, RX, RY, 'rgba(0,0,0,.2)'); ell(cx, cy + 2, RX, RY, '#4f7038'); ell(cx, cy, RX, RY, '#6f8f48'); ring(RX - 1, RY - 1, '#86a658', '#6a8a44');      // the bank, turfed: its far side catches the light
        ring(RX - 5, RY - 3, '#a68c5a', '#8f7748');                                                                    // its inner slope, bare earth
        for (const [rr, n] of [[0.8, 30], [0.68, 24]]) for (let q = 0; q < n; q++) { const a2 = q / n * 6.283 + 0.1; if (q % 6 === 5 || Math.abs(a2 - 1.571) < 0.3) continue; const [sx, sy] = on(a2, rr); R(sx - 2, sy, 4, 1, Math.sin(a2) < 0 ? '#c9a763' : '#7a5a34'); R(sx - 2, sy + 1, 4, 1, 'rgba(0,0,0,.18)'); }      // planks laid on it to sit on
        for (let i2 = 0; i2 < (SHUT ? 0 : 16); i2++) { const a2 = rnd(i2, 6.283), [sx, sy] = on(a2, 0.66 + rnd(i2 + 40, 0.26)); R(sx, sy - 1, 1, 2, ['#8a2a20', '#2f6db8', '#e8dcc0', '#c9a21e', '#3a2a1c'][i2 % 5]); }      // a few idlers on any day
        const SX = rd(RX * 0.56), SY = rd(RY * 0.56);
        ring(SX + 2, SY + 2, '#5e4426', '#4a3520'); ell(cx, cy + 1, SX, SY, '#b89a60'); ell(cx, cy + 1, SX, SY - 1, '#cfae6f'); ell(cx, cy + 1, SX - 2, SY - 2, '#d6b87c');      // the pit, and the sand at the bottom of it
        for (let i2 = 0; i2 < 30; i2++) { const a2 = rnd(i2 + 200, 6.283), rr = rnd(i2 + 260, 0.9); R(cx + Math.cos(a2) * (SX - 2) * rr, cy + 1 + Math.sin(a2) * (SY - 1) * rr, 2, 1, i2 % 3 ? '#c4a468' : '#e0c890'); }
        R(cx - 9, cy + 3, 3, 1, '#a8744e'); R(cx + 7, cy - 2, 2, 1, '#a8744e'); R(cx, cy - 4, 1, 5, '#6b4f2c'); R(cx, cy + 1, 2, 1, 'rgba(0,0,0,.25)');                  // old stains, and the post beasts are chained to
        for (let q = 0; q < 40; q++) { const a2 = q / 40 * 6.283; if (Math.abs(a2 - 1.571) < 0.22) continue; const sx = cx + Math.cos(a2) * (SX + 1), sy = cy + 1 + Math.sin(a2) * (SY + 1); R(sx, sy - 3, 1, 3, Math.sin(a2) < 0 ? '#a8834a' : '#6b4f2c'); R(sx, sy - 3, 1, 1, Math.sin(a2) < 0 ? '#c9a763' : '#8a6a3a'); }      // stakes round the edge of it
        R(cx - 4, cy + SY, 8, RY - SY + 3, '#b59a64');                                                                  // the way down, cut through the bank
        { const bx = cx - 10, b0 = cy - RY - 5; R(bx + 1, b0 + 8, 20, 1, 'rgba(0,0,0,.2)'); R(bx + 1, b0 + 3, 18, 5, '#2a1d16'); R(bx + 1, b0 + 6, 18, 2, '#7a5a34'); R(bx, b0 + 2, 1, 7, '#5e4426'); R(bx + 19, b0 + 2, 1, 7, '#5e4426'); if (SHUT) R(bx, b0 + 2, 20, 1, '#5e4426'); else { for (let q = 0; q < 5; q++) R(bx + q * 4, b0, 4, 3, q % 2 ? '#e8d7b0' : '#a8452e'); R(bx, b0 + 3, 20, 1, 'rgba(0,0,0,.3)'); } }      // a plank stand under a striped cloth, for whoever is paying (the cloth is taken in when there are no games)
        { const tx = cx - RX - 11, ty = cy + 11; ell(tx + 1, ty + 1, 8, 2, 'rgba(0,0,0,.2)'); for (let q = 0; q < 7; q++) R(tx - q, ty - 7 + q, q * 2 + 1, 1, q % 2 ? '#d8c9a0' : '#cbbb90'); R(tx, ty - 9, 1, 2, '#5e4426'); R(tx - 1, ty - 4, 2, 4, '#3a2a1c'); }      // the tent the fighters wait in
        { const kx = cx + RX + 7, ky = cy + 12; R(kx, ky + 3, 12, 1, 'rgba(0,0,0,.2)'); R(kx, ky - 3, 10, 4, '#8a6a3a'); R(kx, ky - 4, 10, 1, '#a8834a'); R(kx + 1, ky, 3, 3, '#3a2a1c'); R(kx + 6, ky, 3, 3, '#3a2a1c'); R(kx + 10, ky - 2, 4, 1, '#6b4f2c'); R(kx + 1, ky - 6, 8, 2, '#d9c27a'); R(kx + 2, ky - 7, 6, 1, '#e6d088'); }      // a cart of straw to soak up what is spilt
        R(cx - 7, gy - 13, 2, 13, '#5e4426'); R(cx - 7, gy - 13, 1, 13, '#8a6a3a'); R(cx + 5, gy - 13, 2, 13, '#5e4426'); R(cx + 5, gy - 13, 1, 13, '#8a6a3a'); R(cx - 9, gy - 15, 18, 2, '#6b4f2c'); R(cx - 9, gy - 15, 18, 1, '#94703f');      // two posts and a beam: the gate
        R(cx - 2, gy - 13, 4, 4, '#a02d22'); R(cx - 2, gy - 13, 4, 1, '#c8483a'); R(cx - 5, gy, 10, 2, '#a8956a');
        if (SHUT) { R(cx - 6, gy - 8, 12, 2, '#7a5a34'); R(cx - 6, gy - 8, 12, 1, '#a8834a'); R(cx - 6, gy - 4, 12, 2, '#7a5a34'); R(cx - 6, gy - 4, 12, 1, '#a8834a'); }      // two rails across the way in
      } else {
        // ----- a ring of seats: timber on a footing of stone, then stone, then the great arena, then that arena dressed for the Emperor -----
        const C = [null,
          { dk: '#5e4426', face: '#7a5a34', rim: '#a8834a', rim2: '#94703f', seat: ['#b8935a', '#a8834a', '#8a6a3a', '#7a5a34'], stair: ['#d6b070', '#5e4426'], wall: ['#5e4426', '#6b4f2c', '#b8935a', '#94703f', '#5e4426', '#6b4f2c'], tiers: 4, stairs: 10, drop: 3, folk: 40 },
          { dk: '#857652', face: '#a8966c', rim: '#e0d0a8', rim2: '#cdbd94', seat: ['#d6c8a2', '#c8b990', '#bdae88', '#ac9d78'], stair: ['#efe4c4', '#8f8262'], wall: ['#7a6c4c', '#8f8060', '#e6d8b4', '#cfc09a', '#6e6040', '#8a7c5a'], tiers: 6, stairs: 14, drop: 4, folk: 80 },
          { dk: '#8f8264', face: '#b4a682', rim: '#f0e6c8', rim2: '#dccfac', seat: ['#e2d6b6', '#d4c7a4', '#c9bc9a', '#b9ac88'], stair: ['#f6eed6', '#9c8f6e'], wall: ['#7a6c4c', '#8f8060', '#f0e6c8', '#d8cca8', '#6e6040', '#8a7c5a'], tiers: 8, stairs: 18, drop: 5, folk: 120 },
          { dk: '#9c8f6e', face: '#c9bc9a', rim: '#fbf4de', rim2: '#e8dcc0', seat: ['#efe6cc', '#e0d4b4', '#d2c6a4', '#c2b592'], stair: ['#fffaf0', '#a89a78'], wall: ['#7a6c4c', '#8f8060', '#fbf4de', '#e0d4b4', '#6e6040', '#8a7c5a'], tiers: 8, stairs: 18, drop: 5, folk: 120 }][L];
        const gold = '#e8b545', purple = '#7a3a8e';
        // the ground before the gate: trodden earth at a timber ring, paved at a stone one
        if (L >= 2) { const fw = L >= 3 ? 36 : 26; R(cx - fw, gy - 3, fw * 2, 7, '#c9c3ae'); for (let q = 0; q < fw * 2; q += 6) R(cx - fw + q + ((q / 6) % 2 ? 0 : 3), gy + 1, 5, 2, '#d4cfbc'); R(cx - fw, gy + 3, fw * 2, 1, '#8f8872'); }
        else { ell(cx, gy + 1, 24, 4, '#b59a64'); for (let q = 0; q < 12; q++) R(cx - 20 + rnd(q + 380, 40), gy - 1 + rnd(q + 390, 4), 2, 1, '#a8894f'); }
        // the drum of the outer wall, and what holds it up: arches in stone, posts and braces in timber
        ell(cx + 3, cy + C.drop + 3, RX + 2, RY + 1, 'rgba(0,0,0,.22)');
        ell(cx, cy + C.drop, RX, RY, C.dk); ell(cx, cy + C.drop - 1, RX, RY, C.face); ell(cx, cy, RX, RY, C.rim); ell(cx, cy, RX - 1, RY - 1, C.rim2);
        if (L >= 2) for (let ax = -(RX - 3); ax <= RX - 3; ax += 5) { const edge = rd(RY * Math.sqrt(Math.max(0, 1 - (ax * ax) / (RX * RX)))), yy = cy + edge; if (Math.abs(ax) > 12 && edge > 4) { R(cx + ax - 1, yy + 1, 3, C.drop - 2, '#4a3e2c'); R(cx + ax - 1, yy, 3, 1, C.rim); R(cx + ax + 2, yy, 1, C.drop - 1, C.rim2); } }
        else for (let ax = -(RX - 3); ax <= RX - 3; ax += 4) { const edge = rd(RY * Math.sqrt(Math.max(0, 1 - (ax * ax) / (RX * RX)))), yy = cy + edge; if (Math.abs(ax) > 11 && edge > 3) { R(cx + ax, yy, 1, C.drop, '#3a2a1c'); if ((ax & 4) === 0) R(cx + ax + 1, yy + 1, 2, 1, '#4a3520'); } }
        if (L >= 3) for (let ax = -70; ax <= 70; ax += 4) { const edge = rd(RY * Math.sqrt(Math.max(0, 1 - (ax * ax) / (RX * RX)))), yy = cy - edge; R(cx + ax, yy - 1, 2, 2, '#f8f0d8'); R(cx + ax, yy + 1, 4, 1, '#c9bc98'); }      // battlements along its far wall, where it stands in for the town's
        // the tiers of seats, the far half lit and the near half in its own shade
        for (let k = 0; k < C.tiers; k++) ring(rd(RX * (0.945 - k * 0.329 / (C.tiers - 1))), rd(RY * (0.93 - k * 0.392 / (C.tiers - 1))), k % 2 ? C.seat[0] : C.seat[1], k % 2 ? C.seat[2] : C.seat[3]);
        for (let q = 0; q < C.stairs; q++) { const a2 = q / C.stairs * 6.283 + 0.17; for (let rr = 0.6; rr < 0.95; rr += 0.026) { const [sx, sy] = on(a2, rr); R(sx, sy, 1, 1, Math.sin(a2) < 0 ? C.stair[0] : C.stair[1]); } }      // stairs between the blocks
        if (L >= 2) for (let q = 0; q < C.stairs; q++) { const a2 = q / C.stairs * 6.283 + 0.17 + 3.1416 / C.stairs, [sx, sy] = on(a2, 0.79); R(sx - 1, sy, 2, 2, '#3a3020'); R(sx - 1, sy - 1, 2, 1, C.rim); }                         // the passages people come up by
        for (let i2 = 0; i2 < (SHUT ? 0 : C.folk); i2++) { const a2 = rnd(i2, 6.283), k = Math.floor(rnd(i2 + 40, 6.99)), [sx, sy] = on(a2, 0.61 + k * 0.047); R(sx, sy, 1, 1, ['#8a2a20', '#2f6db8', '#e8dcc0', '#c9a21e', '#3a2a1c'][i2 % 5]); }      // a few people about on any day
        // the wall round the sand, the sand raked in rings, a gate at either end, the posts, old stains
        ring(rd(RX * 0.56), rd(RY * 0.47), C.wall[0], C.wall[1]); ring(rd(RX * 0.545), rd(RY * 0.44), C.wall[2], C.wall[3]); ring(rd(RX * 0.515), rd(RY * 0.4), C.wall[4], C.wall[5]);
        const SX = rd(RX * 0.5), SY = rd(RY * 0.36);
        ell(cx, cy, SX, SY, '#e2c98f'); ell(cx, cy - 1, SX - 1, SY - 2, '#e8d29c'); ell(cx, cy, rd(SX * 0.76), rd(SY * 0.7), '#e0c68a'); ell(cx, cy, rd(SX * 0.5), rd(SY * 0.46), '#e8d29c'); ell(cx, cy, rd(SX * 0.24), rd(SY * 0.24), '#e0c68a');
        for (let i2 = 0; i2 < 70; i2++) { const a2 = rnd(i2 + 200, 6.283), rr = rnd(i2 + 260, 0.95); R(cx + Math.cos(a2) * (SX - 2) * rr, cy + Math.sin(a2) * (SY - 1) * rr, 2, 1, i2 % 3 ? '#d4ba7e' : '#f0dcaa'); }
        R(cx - 16, cy + 3, 3, 1, '#b8845a'); R(cx + 11, cy - 4, 2, 1, '#b8845a'); R(cx + 20, cy + 4, 2, 1, '#a8744e'); R(cx - 24, cy - 2, 2, 1, '#b8845a');
        for (const gx of [-SX - 1, SX - 1]) { R(cx + gx, cy - 2, 3, 5, '#2a2014'); R(cx + gx, cy - 3, 3, 1, C.rim); }
        for (const px of [-7, 7]) { R(cx + px, cy - 4, 1, 4, '#6b4f2c'); R(cx + px, cy, 2, 1, 'rgba(0,0,0,.25)'); }
        ell(cx, cy + SY, SX - 1, 2, 'rgba(60,40,10,.22)');
        // what flies over it: poles for a few flags; at the great arena, masts all round and the awning drawn out over the far seats
        if (L >= 3) {
          for (let q = 0; q < 26; q++) { const a2 = q / 26 * 6.283 + 0.12, [mx, my] = on(a2, 0.99); R(mx, my - 3, 1, 4, '#5a4326'); R(mx, my - 4, 1, 1, L === 4 ? gold : '#f0e6c8'); }
          if (SHUT) for (let q = 0; q < 9; q++) { const a0 = Math.PI + 0.2 + q * 0.305; for (let t2 = 0; t2 < 0.24; t2 += 0.02) { const [ax2, ay2] = on(a0 + t2, 0.965); R(ax2, ay2, 2, 1, L === 4 ? '#b89ac0' : '#d8ceb4'); } }      // the awning furled along the rim
          else for (let q = 0; q < 9; q++) { const a0 = Math.PI + 0.2 + q * 0.305, stripe = L === 4 ? (q % 2 ? '#f0dca0' : purple) : (q % 2 ? '#efe6cf' : '#c9a05a');
            for (let t2 = 0; t2 < 0.24; t2 += 0.014) for (let rr = 0.72; rr < 0.98; rr += 0.034) { const [ax2, ay2] = on(a0 + t2, rr); R(ax2, ay2, 2, 1, Math.floor(t2 / 0.048) % 2 ? stripe : shade(stripe, 0.88)); }
            const [e1x, e1y] = on(a0, 0.72), [e2x] = on(a0 + 0.24, 0.72); R(e1x, e1y + 1, Math.max(2, rd(e2x - e1x)), 1, L === 4 ? gold : 'rgba(40,30,10,.25)'); }
        } else for (const q of ARENA_FLAGS[L]) { const [mx, my] = on(q / 26 * 6.283 + 0.12, 0.99); R(mx, my - 5, 1, 6, '#5a4326'); }
        if (L === 4) for (let q = 0; q < 150; q += 2) { const a2 = q / 150 * 6.283; R(cx + Math.cos(a2) * (RX - 0.5), cy + Math.sin(a2) * (RY - 0.5), 1, 1, gold); }      // a gilded cornice all the way round
        // where the man who gives the games sits: a cloth on poles, a stone box hung with red, the magistrate's purple, the Emperor's own
        { const by = rd(cy - RY * 0.8);
          if (L === 1) { R(cx - 8, by + 1, 16, 5, '#2a1d16'); R(cx - 8, by + 4, 16, 2, '#7a5a34'); R(cx - 9, by, 1, 7, '#5e4426'); R(cx + 8, by, 1, 7, '#5e4426'); for (let q = 0; q < 5; q++) R(cx - 10 + q * 4, by - 2, 4, 3, q % 2 ? '#e8d7b0' : '#a8452e'); R(cx - 10, by + 1, 20, 1, 'rgba(0,0,0,.3)'); }
          else if (L === 2) { R(cx - 9, by, 18, 7, '#5a1f1a'); R(cx - 9, by, 18, 1, C.rim); R(cx - 9, by + 6, 18, 1, gold); R(cx - 7, by + 2, 14, 3, '#3a1210'); R(cx - 10, by - 1, 1, 9, C.rim); R(cx + 9, by - 1, 1, 9, C.rim2); }
          else if (L === 3) { R(cx - 10, by, 20, 7, '#6a2a7a'); R(cx - 10, by, 20, 1, '#9a5aaa'); R(cx - 10, by + 6, 20, 1, gold); R(cx - 11, by - 1, 1, 9, gold); R(cx + 10, by - 1, 1, 9, gold); R(cx - 8, by + 2, 16, 3, '#3a1a44'); R(cx - 1, by - 3, 2, 3, gold); }
          else { R(cx - 14, by - 1, 28, 9, '#6a2a7a'); R(cx - 14, by - 1, 28, 1, '#9a5aaa'); R(cx - 14, by + 7, 28, 1, gold); R(cx - 12, by + 2, 24, 3, '#3a1a44'); for (const qx of [-15, -5, 4, 14]) R(cx + qx, by - 2, 1, 10, gold);
            R(cx - 16, by - 4, 32, 2, gold); R(cx - 16, by - 4, 32, 1, '#fff0b0'); R(cx - 1, by - 9, 2, 5, gold); R(cx - 5, by - 8, 4, 1, gold); R(cx + 1, by - 8, 4, 1, gold); R(cx - 6, by - 7, 2, 1, gold); R(cx + 4, by - 7, 2, 1, gold); R(cx - 1, by - 10, 2, 1, '#fff0b0'); } }      // a golden canopy, and the eagle on it
        // the gate: timber posts and a lintel, then an arch between pilasters, then the great gate under its gable, then that gilded
        if (L === 1) {
          R(cx - 10, gy - 14, 20, 14, '#7a5a34'); for (let q = -8; q < 10; q += 4) R(cx + q, gy - 14, 1, 14, '#5e4426'); R(cx - 12, gy - 17, 3, 17, '#5e4426'); R(cx - 12, gy - 17, 1, 17, '#8a6a3a'); R(cx + 9, gy - 17, 3, 17, '#5e4426'); R(cx + 9, gy - 17, 1, 17, '#8a6a3a');
          R(cx - 13, gy - 18, 26, 3, '#6b4f2c'); R(cx - 13, gy - 18, 26, 1, '#94703f'); R(cx - 6, gy - 11, 12, 11, SHUT ? '#5e4426' : '#2a1a12'); R(cx - 1, gy - 11, 1, 11, '#3a2a1c'); if (SHUT) { R(cx - 7, gy - 7, 14, 2, '#8a6a3a'); R(cx - 7, gy - 7, 14, 1, '#a8834a'); } R(cx - 2, gy - 17, 4, 4, '#a02d22'); R(cx - 2, gy - 17, 4, 1, '#c8483a'); R(cx - 7, gy, 14, 2, '#a8956a');
        } else {
          const body = L === 2 ? C.rim2 : L === 4 ? '#e8dcc0' : '#d8cca8', rows = L === 2 ? 3 : 5;
          R(cx - 12, gy - 17, 24, 17, body); R(cx - 12, gy - 17, 2, 17, C.rim); R(cx + 10, gy - 17, 2, 17, C.face);
          for (let q = 0; q < rows; q++) R(cx - 12 + q * 2, gy - 18 - q, 24 - q * 4, 1, L === 4 ? (q % 2 ? '#fff0b0' : gold) : q === 4 ? gold : L === 2 ? C.rim : '#efe4c4');
          R(cx - 7, gy - 12, 14, 12, '#3a2416'); R(cx - 6, gy - 13, 12, 1, '#3a2416'); R(cx - 7, gy - 12, 14, 1, '#5a4326'); R(cx - 1, gy - 12, 1, 12, '#5a3c20'); R(cx - 8, gy, 16, 2, '#b8a888'); R(cx - 10, gy + 2, 20, 1, '#a39a84');
          if (SHUT) { R(cx - 7, gy - 12, 14, 12, '#5e4426'); for (let q = -6; q < 7; q += 3) R(cx + q, gy - 12, 1, 12, '#4a3520'); R(cx - 1, gy - 12, 1, 12, '#2a1c14'); R(cx - 8, gy - 8, 16, 2, '#8a6a3a'); R(cx - 8, gy - 8, 16, 1, '#b8935a'); R(cx - 1, gy - 6, 2, 3, '#c9a21e'); }      // the doors shut, and a beam across them
          if (L >= 3) for (const sx of [-24, 21]) { const st = L === 4 ? ['#b6832c', '#fff0b0', gold, '#f5d584', '#c9962e', '#b6832c'] : ['#a39d8a', '#d4cfbc', '#d9d2bd', '#e4ddc8', '#c9c3ae', '#b5af9b'];
            R(cx + sx, gy - 2, 4, 3, L === 4 ? '#d8cdb6' : st[0]); R(cx + sx, gy - 3, 4, 1, st[1]); R(cx + sx + 1, gy - 10, 2, 7, st[2]); R(cx + sx + 1, gy - 12, 2, 2, st[3]); R(cx + sx, gy - 9, 1, 3, st[4]); R(cx + sx + 3, gy - 8, 1, 2, st[5]); }
          if (L === 4) {      // the Emperor's colours down the pilasters, his eagle over the gable, and purple laid on the steps
            for (const qx of [-11, 8]) { R(cx + qx, gy - 16, 3, 12, purple); R(cx + qx, gy - 16, 3, 1, gold); R(cx + qx + 1, gy - 12, 1, 2, gold); R(cx + qx, gy - 5, 1, 2, purple); R(cx + qx + 2, gy - 5, 1, 2, purple); }
            R(cx - 1, gy - 27, 2, 4, gold); R(cx - 5, gy - 26, 4, 1, gold); R(cx + 1, gy - 26, 4, 1, gold); R(cx - 6, gy - 25, 2, 1, gold); R(cx + 4, gy - 25, 2, 1, gold); R(cx - 1, gy - 28, 2, 1, '#fff0b0');
            R(cx - 3, gy, 6, 3, purple); R(cx - 3, gy, 1, 3, gold); R(cx + 2, gy, 1, 3, gold);
          }
        }
      }
    } else if (p.kind === 'temple') {         // marble, a pediment, and columns across the front
      R(x, y, w, 30, '#d9d2bd'); for (let i = 0; i < 15; i++) R(x + 2 + i * 2.4, y + 14 - i, w - 4 - i * 4.8, 1, i % 2 ? '#ebe5d2' : '#e2dbc6'); R(x, y + 15, w, 15, '#cfc8b2'); for (let yy = y + 17; yy < y + 30; yy += 3) R(x, yy, w, 1, '#bdb6a0'); mark(x, y, w, 15, 1); mark(x, y + 15, w, 14, 5);
      R(p.dx - 1, y + 1, 2, 3, '#e3b04a'); R(x, y + 29, w, 1, '#9f987f');
      wall(x + 2, y + 30, w - 4, 14, '#b8b09a'); { const col = cx => { R(cx, y + 30, 4, 14, '#f1ecdc'); R(cx, y + 30, 1, 14, '#d8d2bf'); R(cx + 3, y + 30, 1, 14, '#cfc8b4'); R(cx - 1, y + 30, 6, 1, '#f8f4e8'); R(cx - 1, y + 43, 6, 1, '#e2dbc6'); };      // set out from the door, so that it stands clear in the middle bay
        for (let cx = p.dx - 10; cx >= x + 3; cx -= 9) col(cx); for (let cx = p.dx + 6; cx + 4 <= x + w - 3; cx += 9) col(cx); }
      R(p.dx - 5, y + 32, 10, 12, '#5a4326'); R(p.dx - 4, y + 33, 8, 11, '#3a2416'); R(p.dx - 1, y + 33, 1, 11, '#2a180e'); R(p.dx - 5, y + 31, 10, 1, '#f1ecdc'); R(x, y + 44, w, 2, '#e2dbc6'); R(x - 2, y + 46, w + 4, 2, '#d0c9b3'); R(p.dx - 5, y + h, 10, 2, '#b8a888');
    } else if (p.kind === 'archive') {        // the record house: grey stone under a dome
      R(x, y, w, 26, '#8f97a0'); for (let yy = y + 3; yy < y + 26; yy += 4) R(x, yy, w, 1, '#7d858e'); R(x, y, w, 1, '#aab2ba'); R(x, y + 25, w, 1, '#5d646c'); mark(x, y, w, 25, 1);
      cur = 2; ell(p.dx, y + 13, 13, 9, '#6f7780'); cur = 5; ell(p.dx, y + 12, 12, 8, '#a8b0b8'); cur = 1; ell(p.dx - 3, y + 10, 5, 3, '#c4ccd2'); cur = 0; R(p.dx - 1, y + 3, 2, 2, '#e3b04a');
      wall(x + 2, y + 26, w - 4, 18, '#d6d0c0'); for (const cx of [x + 9, x + 19, x + w - 22, x + w - 12]) { R(cx, y + 31, 4, 6, '#3a2e24'); R(cx + 1, y + 32, 2, 1, '#e8dcc0'); R(cx + 1, y + 34, 2, 1, '#e8dcc0'); }
      door(p, 8, 11);
    } else if (p.kind === 'market') {         // a boarded platform and three striped awnings
      R(x, y + 8, w, h - 8, '#8a6a3a'); for (let yy = y + 11; yy < y + h; yy += 4) R(x, yy, w, 1, '#77592e'); R(x, y + h - 2, w, 2, '#5f4622');
      [['#b93a2e', 2], ['#2f6db8', 35], ['#c9a21e', 68]].forEach(([c, ox]) => { for (let i = 0; i < 28; i += 4) { R(x + ox + i, y, 2, 14, c); R(x + ox + i + 2, y, 2, 14, '#efe6cf'); } R(x + ox, y + 13, 28, 2, shade(c, 0.7)); R(x + ox, y + 15, 1, 12, '#5a4326'); R(x + ox + 27, y + 15, 1, 12, '#5a4326'); R(x + ox + 4, y + 20, 20, 5, '#a8834a'); R(x + ox + 6, y + 18, 4, 2, '#d9642e'); R(x + ox + 13, y + 18, 4, 2, '#7fae4a'); R(x + ox + 19, y + 18, 3, 2, '#e8d27a'); });
      for (const ox of [2, 35, 68]) mark(x + ox, y, 28, 13, 3);
      R(x + 6, y + 33, 7, 7, '#a8834a'); R(x + 6, y + 33, 7, 1, '#c9a25a'); R(x + w - 16, y + 32, 9, 8, '#a8834a'); R(x + w - 16, y + 32, 9, 1, '#c9a25a'); R(p.dx - 6, y + h - 6, 12, 6, '#6b5028'); R(p.dx - 5, y + h, 10, 2, '#b8a888');
    } else if (p.kind === 'forge') {          // the forge, as good as you have made it
      if (SM === 0) { tiles(x, y, w, 28, '#8a6a3a'); for (let q = 0; q < 50; q++) R(x + 1 + rnd(q + 700, w - 3), y + 1 + rnd(q + 760, 26), 1, 2, q % 2 ? '#b8964e' : '#6b4f2c'); }      // wooden shingles and straw
      else tiles(x, y, w, 28, SM >= 3 ? '#4f4a58' : '#5d5864');
      if (SM >= 1) { R(x + w - 18, y + 4, 10, 10, '#4a4650'); R(x + w - 17, y + 5, 8, 8, '#8f8a84'); R(x + w - 15, y + 7, 4, 4, '#1c1614'); }            // the chimney
      if (SM >= 2) { R(x + 8, y + 6, 8, 8, '#4a4650'); R(x + 9, y + 7, 6, 6, '#8f8a84'); R(x + 11, y + 9, 2, 2, '#1c1614'); }                                // a second hearth, a second chimney
      if (SM >= 3) { R(x, y + 13, w, 2, '#a8482a'); R(x, y + 13, w, 1, '#c9684a'); }                                                                          // the ridge capped in tile
      if (SM >= 4) { R(x, y + 13, w, 1, '#e8b545'); R(p.dx - 2, y + 9, 4, 4, '#e8b545'); R(p.dx - 4, y + 10, 2, 2, '#e8b545'); R(p.dx + 2, y + 10, 2, 2, '#e8b545'); }      // gilded, with the eagle on it
      wall(x + 2, y + 28, w - 4, 18, SM === 0 ? '#a89878' : SM >= 3 ? '#c4b8a2' : '#b8ab94');
      if (SM >= 3) for (const qx of [x + 2, x + w - 5]) for (let q = 0; q < 18; q += 4) R(qx, y + 28 + q, 3, 3, '#ddd4c0');                                 // dressed stone at the corners
      win(x + 9, y + 34); if (SM >= 2) win(x + 17, y + 34);
      R(p.dx - 7, y + 33, 14, 13, '#2a1a12'); R(p.dx - 8, y + 32, 16, 1, '#5a4326'); R(p.dx - 5, y + h, 10, 2, '#b8a888');
      if (SM >= 2) { for (let q = 0; q < 16; q += 4) { R(p.dx - 8 + q, y + 29, 2, 3, '#8a2a20'); R(p.dx - 6 + q, y + 29, 2, 3, '#e8dcc0'); } R(p.dx - 8, y + 32, 16, 1, '#5e1c16'); }      // an awning over the door
      R(x + w - 16, y + 38, 8, 3, '#55504a'); R(x + w - 14, y + 41, 4, 5, '#3f3a36');                                                                        // the anvil outside
      if (SM >= 1) { R(x + w - 9, y + 30, 1, 3, '#3a2a1c'); R(x + w - 11, y + 33, 5, 4, SM >= 3 ? '#e8b545' : '#8a8478'); R(x + w - 10, y + 34, 3, 2, '#3a2a1c'); }      // his sign: iron, then gold
      if (SM >= 2) { R(x + 22, y + 36, 1, 10, '#5e4426'); R(x + 30, y + 36, 1, 10, '#5e4426'); R(x + 22, y + 37, 9, 1, '#7a5a2a'); for (let q = 0; q < 3; q++) R(x + 24 + q * 2, y + 33, 1, 9, '#c1c7cc'); }      // a rack of blades for sale
      if (SM >= 4) { for (const qx of [p.dx - 11, p.dx + 9]) { R(qx, y + 30, 2, 16, '#f4ecd8'); R(qx + 1, y + 30, 1, 16, '#d8d0bc'); R(qx - 1, y + 29, 4, 1, '#fbf6ea'); } for (const qx of [x + 4, x + w - 8]) { R(qx, y + 29, 4, 9, '#a8261c'); R(qx, y + 29, 4, 1, '#e8b545'); R(qx + 1, y + 32, 2, 2, '#e8b545'); } }      // columns by the door and the emperor's colours
    } else if (p.kind === 'forum') {          // an open colonnade where notices are posted
      R(x, y, w, h, '#c9c2ad'); for (let yy = y + 2; yy < y + h; yy += 7) for (let xx = x + ((yy - y) % 14 ? 2 : 6); xx < x + w - 6; xx += 10) R(xx, yy, 9, 6, '#d6d0bd');
      R(x, y, w, 9, '#b5522e'); for (let xx = x + 3; xx < x + w; xx += 6) R(xx, y, 1, 9, '#a04628'); R(x, y + 8, w, 1, '#6f2e1a'); R(x, y, w, 1, '#d0673c'); mark(x, y, w, 8, 1);
      for (let cx = x + 4; cx < x + w - 4; cx += 13) { R(cx, y + 9, 4, 12, '#f1ecdc'); R(cx, y + 9, 1, 12, '#d8d2bf'); }
      for (const cx of [x + 2, x + w - 6]) for (let yy = y + 24; yy < y + h - 4; yy += 9) { R(cx, yy, 4, 6, '#f1ecdc'); R(cx, yy + 6, 4, 1, 'rgba(0,0,0,.25)'); }
      R(p.dx - 16, y + 27, 32, 12, '#6b4a2a'); R(p.dx - 15, y + 28, 30, 10, '#8a6a3a'); for (let i = 0; i < 5; i++) R(p.dx - 13 + i * 6, y + 29 + (i % 2) * 3, 4, 5, '#f2e9d2'); R(p.dx - 14, y + 39, 2, 5, '#5a4326'); R(p.dx + 12, y + 39, 2, 5, '#5a4326');
      R(x, y + h - 1, w, 1, '#8f8872'); R(p.dx - 5, y + h, 10, 2, '#b8a888');
    } else {                                   // the tavern where the other houses' men drink: timber and plaster
      tiles(x, y, w, 28, '#7a5232'); wall(x + 2, y + 28, w - 4, 18, '#e2d2a8');
      for (const cx of [x + 2, x + 20, x + w - 22, x + w - 4]) R(cx, y + 28, 2, 18, '#5a3c20'); R(x + 2, y + 36, w - 4, 1, '#5a3c20');
      win(x + 8, y + 31); win(x + w - 12, y + 31); door(p, 8, 11);
      R(p.dx + 8, y + 30, 1, 3, '#3a2a1c'); R(p.dx + 6, y + 33, 6, 6, '#8a2a20'); R(p.dx + 8, y + 35, 2, 2, '#e3b04a');
      R(x + 6, y + 40, 5, 6, '#7a5a2a'); R(x + 6, y + 40, 5, 1, '#3a2a1c'); R(x + 6, y + 43, 5, 1, '#3a2a1c');
    }
  }
  // two cottages on the ground north of the street, while the arena is small enough to leave them standing
  if (AL <= 1) VIL_HUTS.forEach(([hx, hy], i) => { const hw = 18;
    R(hx + 3, hy + 17, hw, 3, 'rgba(0,0,0,.2)'); R(hx + hw, hy + 4, 2, 13, 'rgba(0,0,0,.18)');
    tiles(hx, hy, hw, 10, '#9a7a42'); for (let q = 0; q < 14; q++) R(hx + 1 + rnd(q + 800 + i * 40, hw - 3), hy + 1 + rnd(q + 830 + i * 40, 8), 1, 2, q % 2 ? '#c8a85a' : '#7a5e30');
    wall(hx + 1, hy + 10, hw - 2, 7, '#cdb78c'); R(hx + (i ? 4 : 11), hy + 12, 3, 5, '#3a2416'); R(hx + (i ? 11 : 4), hy + 12, 2, 2, '#3a2e24');
    R(hx + (i ? hw + 2 : -5), hy + 13, 3, 4, '#7a5a2a'); R(hx + (i ? hw + 2 : -5), hy + 13, 3, 1, '#a8834a');                                                  // a water butt by the wall
    if (SE === 3) { R(hx + 2, hy + 1, 5, 1, 'rgba(255,255,255,.4)'); R(hx + 10, hy + 6, 4, 1, 'rgba(255,255,255,.4)'); } });
  // the school's stables, against its east wall: a shed and a mule, then stalls and hay, then a tiled range; and the eagle on its block
  { const l = F.stables | 0, el = F.eagle | 0, S0 = VIL_STABLE;
    if (l >= 1) { const sw = l >= 2 ? 19 : 15, sx = S0.x, sy = S0.y;
      R(sx + 3, sy + 15, sw, 3, 'rgba(0,0,0,.2)');
      if (l >= 3) tiles(sx, sy, sw, 7, '#a8482a'); else { tiles(sx, sy, sw, 7, '#9a7a42'); for (let q = 0; q < 9; q++) R(sx + 1 + rnd(q + 900, sw - 3), sy + 1 + rnd(q + 930, 5), 1, 2, q % 2 ? '#c8a85a' : '#7a5e30'); }
      wall(sx + 1, sy + 7, sw - 2, 8, l >= 3 ? '#dccba0' : '#a8855e');
      for (let q = 0; q < (l >= 2 ? 2 : 1); q++) { const qx = sx + 3 + q * 8; R(qx, sy + 9, 5, 6, '#241812'); R(qx, sy + 12, 5, 1, '#7a5a34'); R(qx, sy + 13, 5, 2, '#6b4f2c'); if (q < l) { R(qx + 1, sy + 9, 3, 3, q ? '#d8d2c4' : '#8a6a4a'); R(qx + 1, sy + 8, 1, 1, '#5e4a34'); R(qx + 3, sy + 8, 1, 1, '#5e4a34'); } }      // a stall, its half door, and a head over it
      if (l >= 2) { R(sx + sw + 1, sy + 11, 5, 4, '#d9c070'); R(sx + sw + 1, sy + 11, 5, 1, '#e6d088'); R(sx + sw + 1, sy + 13, 5, 1, '#b89a4a'); }                                           // hay by the door
      if (el >= 1) { const ex = sx + sw - 4, ey = sy - 1; R(ex, ey - 4, 1, 6, '#5a4326'); R(ex - 1, ey - 5, 3, 1, '#7a5a2a'); R(ex - 1, ey - 9, 3, 4, el >= 3 ? '#6a4a22' : '#5e4a34'); R(ex - 1, ey - 10, 2, 2, el >= 2 ? '#f1ead8' : '#8a7a5a'); R(ex + 1, ey - 9, 1, 1, '#e8b545'); if (el >= 3) R(ex - 2, ey - 8, 1, 3, '#6a4a22'); }      // the eagle on its block: hooded, then white-headed, then a great bird
    } }
  // your shrine in the temple precinct: an altar, then a little house for the god, then a greater one with gold on it
  { const l = F.shrine | 0, sx = 466, sy = 70;
    if (l >= 1) { R(sx, sy, 18, 2, 'rgba(0,0,0,.2)');
      if (l === 1) { R(sx + 5, sy - 7, 7, 7, '#d8d2c0'); R(sx + 4, sy - 8, 9, 1, '#f0ebde'); R(sx + 4, sy - 1, 9, 1, '#b5ad98'); R(sx + 10, sy - 7, 2, 7, '#b5ad98'); R(sx + 7, sy - 10, 3, 2, '#e2702a'); R(sx + 8, sy - 11, 1, 1, '#f5c04a'); }
      else { const w2 = l === 2 ? 12 : 16, h2 = l === 2 ? 10 : 13, x0 = sx + ((18 - w2) >> 1);
        R(x0, sy - h2, w2, h2, '#e8e2d2'); R(x0 + 2, sy - h2 + 3, w2 - 4, h2 - 3, '#3a2a1c'); R(x0, sy - h2 + 3, 2, h2 - 3, '#f8f4ea'); R(x0 + w2 - 2, sy - h2 + 3, 2, h2 - 3, '#c9c2ae'); if (l === 3) { R(x0 + 5, sy - h2 + 3, 2, h2 - 3, '#f8f4ea'); R(x0 + w2 - 7, sy - h2 + 3, 2, h2 - 3, '#d8d2c0'); }
        for (let q = 0; q < 4; q++) R(x0 - 1 + q * 2, sy - h2 - q, w2 + 2 - q * 4, 1, q === 0 ? '#d8d2c0' : '#efe9da'); R(x0 + (w2 >> 1) - 1, sy - h2 - 5, 2, 2, l === 3 ? '#e8b545' : '#d8d2c0');
        R(x0 + (w2 >> 1) - 1, sy - 5, 2, 5, '#d8d2c0'); R(x0 + (w2 >> 1) - 1, sy - 7, 2, 2, '#e2702a'); R(x0 - 1, sy - 1, w2 + 2, 1, '#b5ad98'); if (l === 3) { R(x0 - 3, sy - 3, 2, 3, '#5d7f3f'); R(x0 + w2 + 1, sy - 3, 2, 3, '#5d7f3f'); R(x0, sy - h2, w2, 1, '#e8b545'); } } } }
  // the granary and garden beside your house: beds and a pig, then a round store, then a great one with more beds
  { const l = F.stores | 0, gx = 90, gy = 70;
    if (l >= 1) {
      for (let q = 0; q < (l >= 3 ? 3 : 2); q++) { R(gx, gy - 6 - q * 6, 8, 5, '#6b5028'); for (let k = 0; k < 3; k++) R(gx + 1 + k * 2, gy - 5 - q * 6, 2, 3, (q + k) % 2 ? '#6f9a3a' : '#8ab04a'); }
      R(gx + 10, gy - 5, 6, 1, '#7a5a2a'); R(gx + 10, gy - 1, 6, 1, '#7a5a2a'); R(gx + 10, gy - 5, 1, 5, '#7a5a2a'); R(gx + 15, gy - 5, 1, 5, '#7a5a2a'); R(gx + 11, gy - 3, 3, 2, '#e0a8a0'); R(gx + 14, gy - 3, 1, 1, '#c88880');
      if (l >= 2) { const gr = l >= 3 ? 5 : 4; ell(gx + 13, gy - 9, gr + 2, 2, 'rgba(0,0,0,.2)'); R(gx + 13 - gr, gy - 16, gr * 2, 7, '#d8c9a2'); R(gx + 13 + gr - 2, gy - 16, 2, 7, '#bcae88'); ell(gx + 13, gy - 17, gr + 1, 3, l >= 3 ? '#a8482a' : '#9a7a42'); ell(gx + 12, gy - 18, gr - 1, 2, l >= 3 ? '#c9684a' : '#b8964e'); R(gx + 12, gy - 13, 2, 4, '#3a2416'); }
      if (l >= 3) { R(gx + 3, gy - 22, 4, 4, '#d9c070'); R(gx + 3, gy - 22, 4, 1, '#e6d088'); R(gx + 3, gy - 20, 4, 1, '#b89a4a'); } } }
  // the town wall, all the way round, with its battlements
  const stone = '#b8ab94', top = '#d8cdb6', dark = '#8f846e';
  const AG = arenaGeom(), joined = AG.L >= 3, g0 = joined ? Math.round(AG.cx - 40) : 296, g1 = joined ? Math.round(AG.cx + 40) : 294;      // the great arena is built into the wall; anything less stands clear of it
  R(0, 0, g0, 3, stone); R(0, 3, g0, 1, dark); R(g1, 0, 590 - g1, 3, stone); R(g1, 3, 590 - g1, 1, dark); R(0, 186, 590, 4, stone); R(0, 186, 590, 1, top);
  R(0, 0, 3, 190, stone); R(3, 0, 1, 190, dark); R(586, 0, 4, 62, stone); R(586, 104, 4, 86, stone); R(585, 0, 1, 62, dark); R(585, 104, 1, 86, dark);
  for (let x = 1; x < 590; x += 6) { if (x < g0 - 2 || x > g1) R(x, 0, 3, 1, top); R(x, 189, 3, 1, dark); }
  if (joined) for (const jx of [g0 - 9, g1 - 1]) { R(jx, 0, 10, 13, stone); R(jx, 0, 10, 1, top); R(jx, 0, 1, 13, top); R(jx + 9, 0, 1, 13, dark); R(jx, 12, 10, 1, dark); R(jx + 2, 3, 6, 6, dark); R(jx + 3, 4, 4, 4, '#a39a84'); for (let q = 0; q < 10; q += 3) R(jx + q, 0, 2, 1, '#f0e8d6'); R(jx + 4, 9, 2, 3, '#3a2e24'); }      // a tower where the town wall meets the arena on either side
  for (let y = 4; y < 190; y += 6) { R(0, y, 1, 3, top); if (y < 60 || y > 106) R(589, y, 1, 3, top); }
  // a tower at each corner of the wall
  for (const [wx0, wy0] of [[0, 0], [580, 0], [0, 180], [580, 180]]) {
    R(wx0, wy0, 10, 10, stone); R(wx0, wy0, 10, 1, top); R(wx0, wy0, 1, 10, top); R(wx0 + 9, wy0, 1, 10, dark); R(wx0, wy0 + 9, 10, 1, dark);
    R(wx0 + 2, wy0 + 2, 6, 6, dark); R(wx0 + 3, wy0 + 3, 4, 4, '#a39a84'); for (let q = 0; q < 10; q += 3) { R(wx0 + q, wy0, 2, 1, '#f0e8d6'); R(wx0 + q, wy0 + 9, 2, 1, '#f0e8d6'); }
  }
  // trees: a round crown, lit from the upper left, over its own shadow
  VIL_TREES.forEach(([tx, ty], i) => {
    const kind = (i * 7 + 3) % 5;
    ell(tx + 2, ty + 1, kind === 2 ? 5 : 8, 3, 'rgba(0,0,0,.22)'); ell(tx + 1, ty + 1, kind === 2 ? 4 : 6, 2, 'rgba(0,0,0,.14)');
    if (kind === 2) {                            // a cypress: tall and dark, and the same all the year
      R(tx - 1, ty - 3, 2, 4, '#4a3320'); cur = 4; ell(tx, ty - 11, 3, 9, '#2f5234'); ell(tx - 1, ty - 12, 2, 7, '#3f6844'); R(tx - 1, ty - 19, 1, 3, '#57806a'); R(tx + 2, ty - 10, 1, 6, '#213a26'); cur = 0;
      if (SE === 3) { R(tx - 1, ty - 18, 1, 2, 'rgba(255,255,255,.5)'); R(tx - 2, ty - 12, 1, 2, 'rgba(255,255,255,.35)'); }
    } else {
      const r = 6 + (i % 3);
      let dk = kind === 3 ? '#4c7f38' : kind === 4 ? '#4a6a2a' : '#3f6a2c', lt = kind === 3 ? '#69a04a' : kind === 4 ? '#7a9a3a' : '#57863a';
      if (SE === 1) { dk = shade(dk, 0.94); lt = shade(lt, 0.98); }                                                                 // the deep green of summer
      if (SE === 2) [dk, lt] = [['#a8622a', '#d08a3a'], ['#b8862e', '#dcae4a'], ['#8f4a26', '#bf6e34'], ['#7f7a34', '#a8a04a']][i % 4];      // autumn: rust, gold, red, and a few that hold their green
      R(tx - 1, ty - 4, 2, 5, '#5a3c20'); R(tx - 1, ty - 4, 1, 5, '#7a5630');
      if (SE === 3) {                              // winter: the bare tree, a few leaves that have not let go, frost on the boughs
        R(tx - 1, ty - 4 - r, 2, r, '#5a3c20'); R(tx - 1, ty - 4 - r, 1, r, '#7a5630');
        for (let q = 0; q < 5; q++) { const bx2 = (q % 2 ? 1 : -1) * (2 + (q >> 1) * 2), by2 = ty - 4 - r + 1 + q * 2; R(Math.min(tx, tx + bx2), by2, Math.abs(bx2) + 1, 1, '#5a3c20'); R(tx + bx2, by2 - 2, 1, 2, '#6b4a2a'); if (q % 2) R(tx + bx2, by2 - 3, 2, 1, 'rgba(255,255,255,.55)'); }
        for (let q = 0; q < 3; q++) R(tx - r + 2 + rnd(i * 9 + q, r * 2 - 4), ty - 2 - r * 2 + 3 + rnd(i * 5 + q + 40, r * 1.3), 1, 1, '#8a6a3a');
      } else {
        ell(tx, ty - 3 - r, r, r - 1, dk); ell(tx + 2, ty - 2 - r, r - 2, r - 3, shade(dk, 0.86)); ell(tx - 1, ty - 4 - r, r - 2, r - 2, lt); ell(tx - 2, ty - 5 - r, Math.max(2, r - 4), Math.max(1, r - 5), shade(lt, 1.18));
        if (SE === 0 && (kind === 3 || kind === 4)) for (let q = 0; q < 6; q++) R(tx - r + 2 + rnd(i * 9 + q, r * 2 - 4), ty - 2 - r * 2 + 2 + rnd(i * 5 + q + 40, r * 1.4), 1, 1, q % 2 ? '#f8e0e8' : '#ffffff');      // in blossom in spring
        else if (SE > 0 && kind === 4) for (let q = 0; q < 4; q++) R(tx - r + 2 + rnd(i * 9 + q, r * 2 - 4), ty - 2 - r * 2 + 3 + rnd(i * 5 + q + 40, r * 1.3), 1, 1, q % 2 ? '#e8902a' : '#d8382a');   // in fruit in summer and autumn
      }
    }
  });
  if (SE === 3) for (const p of PLACES) { if (p.kind === 'arena' || p.kind === 'market' || p.kind === 'forum') continue; for (let q = 0, n = Math.floor(p.w / 5); q < n; q++) R(p.x + 2 + rnd(q + p.x, p.w - 6), p.y + 1 + rnd(q + p.y + 9, 11), 3, 1, 'rgba(250,252,255,.42)'); }      // frost on the far slope of every roof
  // Snow, for when it lies (vil.snow: a sheet of its own, laid over the map by how much of it there is: see drawVillage).
  // It lies by what is under it. Deep on a roof, whiter on the slope that has the light, with a tile showing here and
  // there and along the eave; on the grass everywhere, and blue where a house or a tree throws its shade; thin and
  // broken in the streets and on the stones of the square and the wall, where it is trodden; on the top of a hedge, a
  // bush and a cypress; on the awnings of the market. None on the face of a wall, nor in a doorway, nor on water.
  vil.snow = null;
  if (SE === 3) {
    // (The map is read off a copy of itself, not off itself: a canvas that has once been read from is kept where it is
    // slow to draw from, and the map is drawn from at every frame.)
    const W = VILLAGE.W, H = VILLAGE.H, S = VILLAGE.S, whole = cv, copy = Object.assign(document.createElement('canvas'), { width: W * S, height: H * S }), cc = copy.getContext('2d', { willReadFrequently: true });
    cc.drawImage(whole, 0, 0); const src = cc.getImageData(0, 0, W * S, H * S).data;
    const sheet = document.createElement('canvas'); sheet.width = W * S; sheet.height = H * S;
    const sc = sheet.getContext('2d'), img = sc.createImageData(W * S, H * S), D = img.data;
    const ground = (x, y) => {      // what the ground is there, by its colour: 1 grass, 2 a street or bare sand, 3 stone, 4 a hedge or a bush; 0 anything else
      const i = (y * S * W * S + x * S) * 4, r = src[i], g = src[i + 1], b = src[i + 2];
      if (g >= r + 8 && g >= b + 28) return r > 80 ? 1 : 4;
      if (r >= 178 && r <= 236 && r - b >= 62 && r - b <= 98 && g < r && g > b) return 2;
      if (r >= 172 && r <= 222 && r - b >= 16 && r - b <= 42 && g <= r && g >= b) return 3;
      return 0; };
    const at = (x, y) => cover[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const m = cover[y * W + x], v = wildHash(x, y, 1640); let a = 0, c = [247, 250, 253];
      if (m === 1 || m === 5) {
        const eave = m === 5 && at(x, y + 1) !== 5, ridge = m === 1 && at(x, y + 1) === 5;
        if (v > (eave ? 0.45 : m === 5 ? 0.94 : 0.985)) continue;      // a tile showing through; and most of the eave
        a = 0.97; c = ridge || (m === 1 && at(x, y - 1) !== 1) ? [255, 255, 255] : m === 1 ? [247, 250, 253] : v < 0.25 ? [214, 223, 236] : [228, 235, 244];
      } else if (m === 3) { if (v < 0.72) { a = 0.88; c = [240, 244, 250]; } }
      else if (m === 4) { if (at(x, y - 1) !== 4 || (at(x - 1, y) !== 4 && v < 0.7) || v < 0.14) a = 0.92; }
      else if (m === 6) { if ((y & 3) !== 3 && v < 0.9) { a = 0.9; c = [242, 246, 250]; } }      // a bed of the garden: under it, but for the dark of its furrows
      else if (m === 0) {
        const k = ground(x, y);
        if (k === 1) { if (v > 0.978) continue; const i = (y * S * W * S + x * S) * 4, lum = 0.3 * src[i] + 0.59 * src[i + 1] + 0.11 * src[i + 2], t = Math.max(0, Math.min(1, (lum - 98) / 20)); a = 0.95; c = [200 + 47 * t, 212 + 38 * t, 230 + 23 * t]; if (t > 0.9 && wildHash(x >> 1, y, 1642) > 0.93) c = [226, 234, 244]; }
        else if (k === 2) { const tr = wildHash(x >> 2, y >> 1, 1643); if (tr < 0.46) { a = 0.82; c = [238, 242, 247]; } else if (tr < 0.62) { a = 0.42; c = [238, 242, 247]; } }
        else if (k === 3) { if (wildHash(x >> 2, y >> 1, 1644) < 0.6) { a = 0.86; c = [240, 244, 249]; } }
        else if (k === 4) { if (y > 0 && ground(x, y - 1) !== 4) a = 0.94; else if (v < 0.16) a = 0.8; }
      }
      if (!a) continue;
      for (let q = 0; q < S * S; q++) { const o = ((y * S + (q / S | 0)) * W * S + x * S + q % S) * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = Math.round(a * 255); }
    }
    sc.putImageData(img, 0, 0); vil.snow = sheet;
  }
  return (vil.layer = cv);
}

function drawVillage(cv, T) {
  const dt = Math.min(0.25, Math.max(0, T - (vil.prev || T))); vil.prev = T;      // a slow frame still moves him its full distance
  const modal = document.getElementById('modal'), frozen = (modal && !modal.hidden) || !!G.ruin;
  if (frozen) villageStill();
  villageStep(dt, frozen || !!G.field);            // while the school is out in the province the same keys walk the column there, not him here

  const ctx = cv.getContext('2d');
  VILLAGE.S = cv.width / VILLAGE.W;           // a whole number, chosen for the screen (see fitScenes in main.js); the still layer is redrawn to match
  ctx.setTransform(VILLAGE.S, 0, 0, VILLAGE.S, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(villageLayer(), 0, 0, VILLAGE.W, VILLAGE.H);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // the same hour and the same weather as over the school next door
  const sky = typeof yardSky === 'function' ? yardSky(T) : { night: 0, tint: '#ffffff' }, wx = typeof yardWeather === 'function' ? yardWeather(T) : { rain: 0, gust: 0, wet: 0, over: 0 };
  const night = sky.night, dark = night > 0.6, games = typeof isGamesDay === 'function' && isGamesDay();
  const snowK = vil.snow ? Math.min(1, (wx.white || 0) * 1.5) : 0;      // snow lying, where snow would lie (vil.snow: see villageLayer)
  if (snowK > 0.03) { ctx.globalAlpha = snowK; ctx.drawImage(vil.snow, 0, 0, VILLAGE.W, VILLAGE.H); ctx.globalAlpha = 1; }
  if (typeof SFX !== 'undefined') { SFX.ambience(wx.rain, night); SFX.mood({ night: night > 0.6 }); }            // rain on the roofs, crickets after dark
  if (wx.wet > 0) { R(0, 0, 590, 190, `rgba(40,45,60,${(0.13 * wx.wet).toFixed(3)})`); for (let i = 0; i < 9; i++) { const px = (i * 67 + 20) % 560, py = i % 2 ? 80 + (i * 3) % 8 : 156 + (i * 5) % 8, w = Math.round((8 + (i % 3) * 4) * wx.wet); if (w > 3) { R(px, py, w, 2, 'rgba(160,190,215,.55)'); R(px + 1, py + 2, w - 2, 1, 'rgba(160,190,215,.4)'); } } }

  // the pond: two ducks about their business, and a ring where one has just dabbled
  const iced = (typeof seasonNo === 'function' ? seasonNo(G.day) : 0) === 3;      // (in winter the pond and the fountain are frozen: see villageLayer. The ducks stand about on the ice, and no water moves.)
  for (let i = 0; i < 2; i++) {
    const a = T * 0.22 + i * 3.3, dx = 381 + Math.cos(a) * (9 - i * 3), dy = 177 + Math.sin(a) * 2.5, fwd = -Math.sin(a) > 0 ? 1 : -1, still = night > 0.6 || iced;
    const px = still ? 372 + i * 6 : dx, py = still ? 177 : dy;
    R(px - 2, py - 1, 4, 2, i ? '#8a6a4a' : '#f1ead8'); R(px + (fwd > 0 ? 2 : -3), py - 2, 2, 2, i ? '#3f6a4a' : '#f1ead8'); R(px + (fwd > 0 ? 4 : -4), py - 1, 1, 1, '#e3b04a');
    if (!still) { ctx.globalAlpha = 0.5; R(px - fwd * 4, py, 2, 1, '#bfe0f4'); R(px - fwd * 6, py + 1, 2, 1, '#bfe0f4'); ctx.globalAlpha = 1; }
  }
  if (!iced) { const q = (T * 0.25) % 1; ctx.globalAlpha = 0.6 * (1 - q); R(388 - q * 4, 178, 2 + Math.round(q * 8), 1, '#d6ecf8'); ctx.globalAlpha = 1; }
  // what you have built, alive: the flame on your shrine, steam off the bath, the school's flag
  { const F2 = G.fac || {}, lu = placeOf('ludus');
    if ((F2.shrine | 0) >= 1) { const fl2 = Math.sin(T * 11) > 0 ? 1 : 0; R(474, 61 - fl2 - ((F2.shrine | 0) > 1 ? 2 : -1), 2, 2 + fl2, '#f5c04a'); if (night > 0.3) sceneGlow(ctx, 475, 62, 10, '255,170,80', 0.3 * Math.min(1, (night - 0.3) * 2.5)); }
    if ((F2.baths | 0) >= 2 && night < 0.7) for (let q = 0; q < 2; q++) { const p2 = (T * 0.3 + q / 2) % 1; ctx.globalAlpha = 0.4 * (1 - p2); R(lu.x + lu.w - 26 + q * 4 + Math.sin(p2 * 5) * 2, lu.y + 20 - p2 * 9, 3, 2, '#eef6f8'); } ctx.globalAlpha = 1;
  }
  // what moves on the buildings: water, smoke, the forge fire, flags
  if (!iced) { for (let i = 0; i < 4; i++) { const a = T * 2 + i * 1.6; R(296 + Math.cos(a) * 5, 118 + Math.sin(a) * 3, 2, 1, '#d6ecf8'); }
    R(295, 109 - Math.abs(Math.sin(T * 3)) * 2, 2, 3, '#bfe0f4'); }
  const f = placeOf('smith'), glow = 0.55 + 0.45 * Math.sin(T * 7);
  // the forge fire, seen through the open door at the back of the dark shop: a bed of coals, and flames standing on it
  { const fx = f.dx, fy = f.y + 45;
    R(fx - 6, f.y + 35, 12, 11, `rgba(255,120,40,${(0.1 + 0.08 * glow).toFixed(3)})`);
    R(fx - 4, fy - 1, 8, 2, '#8a2a14'); for (let i = 0; i < 4; i++) R(fx - 4 + i * 2, fy - 1, 2, 1, (i + Math.floor(T * 5)) % 3 ? '#e2702a' : '#ffd070');
    for (let i = 0; i < 4; i++) { const hgt = 2 + ((i * 5 + Math.floor(T * 8 + i * 0.7)) % 4); R(fx - 4 + i * 2 + (hgt > 3 ? 1 : 0), fy - 1 - hgt, hgt > 3 ? 1 : 2, hgt, i % 2 ? '#f08a3a' : '#e2702a'); R(fx - 4 + i * 2 + (i % 2), fy - 2, 1, 1, '#ffd070'); R(fx - 4 + i * 2 + (hgt > 3 ? 1 : i % 2), fy - 1 - hgt, 1, 1, '#ffe9a0'); }
    const sp = (T * 1.3) % 1; if (sp < 0.6) R(fx - 2 + Math.sin(T * 3) * 3, fy - 6 - sp * 7, 1, 1, '#ffe9a0'); }
  for (let i = 0; i < 4; i++) { const p = (T * 0.35 + i * 0.25) % 1; ctx.globalAlpha = 0.5 * (1 - p); R(f.x + f.w - 14 + Math.sin(p * 5 + i) * 3 + p * (wx.gust || 0) * 20, f.y + 4 - p * (16 - (wx.gust || 0) * 5), 4 + Math.round(p * 3), 3, '#d8d4cc'); }      // (the smith's smoke: carried off downwind, and lower, when it blows)
  ctx.globalAlpha = 1;
  const a = placeOf('arena'), acx = a.x + a.w / 2;

  const lost = (G.fallen || []).some(x => G.day - x.day <= 2), fest = G.festival && G.festival.day >= G.day && G.festival.day - G.day <= 3;
  if (lost) { const lu = placeOf('ludus'); R(lu.dx + 20, lu.y - 6, 1, 12, '#3a2a1c'); R(lu.dx + 21, lu.y - 6 + (Math.sin(T * 3) > 0 ? 0 : 1), 6, 4, '#16110e'); R(lu.dx + 21, lu.y - 2, 4, 2, '#16110e'); }
  if (fest) for (let i = 0; i <= 14; i++) {             // a festival is near: garlands over the square
    const bx = 257 + i * 6, by = 88 + Math.round(Math.sin(i / 14 * Math.PI) * 4);
    R(bx, by, 6, 1, '#4a6a2a'); R(bx + 2, by + 1, 2, 2, ['#e3b04a', '#c23b2e', '#f1ead8'][i % 3]);
  }
  if (games) {                                  // games today: bunting over the arena gate
    for (let i = 0, nb = [5, 9, 11, 13, 13][arenaGeom().L]; i < nb; i++) { const bx = acx - nb * 3 + 3 + i * 6, by = a.y + a.h - 17 + Math.round(Math.sin(i / (nb - 1) * Math.PI) * 3); R(bx, by, 6, 1, '#3a2a1c'); R(bx + 1, by + 1, 4, 2 + (Math.sin(T * 5 + i) > 0 ? 1 : 0), ['#c23b2e', '#e3b04a', '#2f6db8'][i % 3]); }
  }
  for (const [key, ox] of [['rivals', 12], ['facilities', 62], ['chronicle', 8]]) {          // hearth smoke
    const pl = placeOf(key);
    R(pl.x + ox, pl.y - 3, 4, 5, '#8f8a84'); R(pl.x + ox, pl.y - 3, 4, 1, '#b5b0a8');
    for (let i = 0; i < 3; i++) { const q = (T * 0.3 + i / 3 + ox) % 1; ctx.globalAlpha = 0.45 * (1 - q); R(pl.x + ox + Math.sin(q * 5 + i) * 2 + q * (4 + wx.gust * 20), pl.y - 5 - q * 14, 3 + Math.round(q * 3), 2 + Math.round(q * 2), '#d8d4cc'); }
    ctx.globalAlpha = 1;
  }
  if (vil.path && vil.path.length) {             // the way he has been sent, dotted
    for (let i = 1; i < vil.path.length; i += 2) R(vil.path[i].x - 1, vil.path[i].y - 1, 2, 2, 'rgba(245,213,132,.8)');
    const e = vil.path[vil.path.length - 1]; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(T * 6); R(e.x - 4, e.y - 1, 9, 2, '#f5d584'); ctx.globalAlpha = 1;
  }
  // What his feet raise is of the ground as the day has left it: dust off a dry street, and it goes down the wind;
  // a little water where it is raining or has rained, low and soon gone; and snow where snow lies.
  { const snowy = snowK > 0.3, wetK = snowy ? 0 : Math.min(1, Math.max(wx.wet || 0, (wx.rain || 0) > 0.05 ? 1 : 0) / 0.3), col = snowy ? '#f6f9fd' : wetK >= 1 ? '#c4d6e8' : '#e2cf9c', a = snowy ? 0.75 : wetK >= 1 ? 0.45 : 0.5 * (1 - wetK * 0.6);
    for (const q of vil.puffs) { const k = q.t / 0.5; ctx.globalAlpha = a * (1 - k); if (wetK >= 1) { R(q.x - 2 - k * 2, q.y - 1, 1, 1, col); R(q.x + 1 + k * 2, q.y - 1, 1, 1, col); R(q.x - 1, q.y - 1 - (k < 0.4 ? 1 : 0), 2, 1, col); } else R(q.x - 1 + (snowy ? 0 : q.t * (wx.gust || 0) * 22), q.y - 1 - q.t * (snowy ? 4 : 6), 3, 2, col); } }
  ctx.globalAlpha = 1;

  // the east gate: barred until the school has fought its first games
  const open = typeof gateOpen === 'function' && gateOpen();
  R(572, 62, 18, 12, '#b8ab94'); R(572, 92, 18, 12, '#b8ab94'); R(572, 62, 18, 2, '#d8cdb6'); R(572, 92, 18, 2, '#d8cdb6'); R(572, 72, 18, 2, '#8f846e'); R(572, 102, 18, 2, '#8f846e');
  for (let i = 572; i < 590; i += 4) { R(i, 60, 2, 2, '#d8cdb6'); R(i, 90, 2, 2, '#d8cdb6'); }
  R(576, 74, 12, 2, '#8f846e'); R(576, 90, 12, 2, '#6f6654');
  if (!open) { R(578, 76, 9, 14, '#5a3c20'); R(578, 76, 9, 1, '#7a5632'); R(582, 76, 1, 14, '#3a2416'); R(578, 82, 9, 2, '#3a2a1c'); }
  if (snowK > 0.03) { ctx.globalAlpha = snowK; R(572, 60, 18, 1, '#f7fafd'); R(572, 62, 18, 1, '#eef2f7'); R(572, 90, 18, 1, '#f7fafd'); R(572, 92, 18, 1, '#eef2f7'); ctx.globalAlpha = 1; }      // snow on the gate's two towers
  R(585, 54, 1, 8, '#5a4326'); R(586, 54 + (Math.sin(T * 4) > 0 ? 0 : 1), 4, 3, '#a02d22');
  if (ui.wayTo === 'gate') { const ay = 56 + Math.round(Math.sin(T * 6) * 2); R(579, ay, 3, 6, '#f5d584'); R(577, ay + 6, 7, 1, '#f5d584'); R(578, ay + 7, 5, 1, '#f5d584'); R(579, ay + 8, 3, 1, '#f5d584'); }
  // building work: whatever was improved today stands in scaffolding until the day is ended, and comes down in dust
  { const lu = placeOf('ludus'), sm = placeOf('smith'), AGm = arenaGeom(), ar = AGm.p;
    if (typeof G !== 'undefined' && G) { if (G.arenaWas !== undefined && AGm.L > G.arenaWas) (G.works = G.works || {}).arena = G.day; G.arenaWas = AGm.L; }      // a greater arena has been raised: it is not finished in a day
    worksTick();
    const jobs = [[['barracks', 'infirmary', 'baths'], lu.x, lu.y, lu.w, lu.h], [['ground'], lu.x + 16, lu.y + 8, lu.w - 32, 18], [['stables', 'eagle'], VIL_STABLE.x, VIL_STABLE.y - 4, VIL_STABLE.w, VIL_STABLE.h + 4], [['shrine'], 464, 54, 22, 16], [['stores'], 88, 46, 20, 24], [['smith'], sm.x, sm.y, sm.w, sm.h], [['arena'], ar.x + 8, ar.y + ar.h - 30, ar.w - 16, 28]];
    for (const [keys, bx, by, bw, bh] of jobs) { if (worksOn(keys)) sceneScaffold(ctx, T, bx, by, bw, bh, keys[0] === 'ground' ? { men: 1 } : null); const dp = dustOn(keys); if (dp >= 0) sceneDust(ctx, dp, bx, by, bw, bh); }
    if (worksOn(['arena'])) { const kx = ar.x + ar.w - 14, ky = ar.y + ar.h - 2, sw = Math.round(Math.sin(T * 0.6) * 3); R(kx, ky - 40, 2, 40, '#6b4f2c'); R(kx, ky - 40, 1, 40, '#8a6a3a'); R(kx - 16, ky - 40, 18, 2, '#7a5a34'); R(kx - 14 + sw, ky - 38, 1, 12, '#3a2a1c'); R(kx - 16 + sw, ky - 26, 5, 4, '#d8cca8'); R(kx - 6, ky - 34, 6, 1, '#5e4426'); }      // and a crane, swinging a block up
  }
  // the doorstep of the screen now open, and of wherever the steward is sending you
  const cur = PLACES.find(p => p.key === ui.tab);
  if (cur) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(T * 4); R(cur.dx - 6, cur.dy - 4, 12, 5, '#f5d584'); ctx.globalAlpha = 1; }

  // people, the nearer drawn over the farther. By night most of the town is indoors.
  const abroad = dark ? 2 : TOWN_FOLK[townSize()];      // how many of the townsfolk are in the streets: more in a greater town, and hardly any by night
  // The light on them, as on the people of the yard and of the places (vilPerson, and sprLight in combat.js): by
  // day an edge of sun on the side it is on, never strong, since they are small; and after dark, laid on when the
  // dark has come down over the map (below, with the lamps), the moon and whatever burns near them.
  const litOver = Math.min(1, wx.over || 0), litLow = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0;
  const sunL = sky.sun && typeof sprLight === 'function' && typeof mixHex === 'function' ? (() => { const a = Math.min(0.3, (0.18 + 0.3 * litLow) * (1 - litOver * 0.85)), c = [1, 3, 5].map(i => parseInt(mixHex(sky.sunCol, '#ffffff', 0.45).slice(i, i + 2), 16)).join(','), top = 0.2 * (1 - litLow) * (1 - litOver * 0.7); return sky.sun[0] > 295 ? { la: 0, lc: c, ra: a, rc: c, ta: top, tc: c } : { la: a, lc: c, ra: 0, rc: c, ta: top, tc: c }; })() : null;
  const drawn = [], person = (x, y, o) => { if (sunL) o = Object.assign({ light: sunL }, o); vilPerson(ctx, x, y, o); drawn.push({ x, y, o }); };
  // Whoever is standing about, and not walking, turns to the lanista when he comes near.
  const toHim = (x, y) => !vil.inside && !vil.enter && Math.hypot(vil.x - x, vil.y - y) < 24 && Math.hypot(vil.x - x, vil.y - y) > 3 ? faceOf(vil.x - x, vil.y - y, 'down') : null;
  const folk = vil.npcs.slice(0, abroad).map(n => ({ y: n.y, draw: () => { const f = n.path ? null : toHim(n.x, n.y); person(n.x, n.y, f ? Object.assign({}, n, { face: f }) : n); } }));
  const still = (x, y, o) => folk.push({ y, draw: () => { const f = o && o.moving ? null : toHim(x, y); person(x, y, Object.assign({ face: 'down', walk: 0, moving: false }, o, f ? { face: f } : null)); } });
  const notes = [];                    // marks over the heads of people who are waiting for you: [x, y, colour]
  const talks = [];                    // two with something to say to each other: [one, the other, a name for the pair]
  if (!dark && !(G.festival && G.festival.day === G.day)) {      // a carter and his mule, coming along the upper street to the gate, every so often (he keeps off it while a procession has it)
    const cx = ((T * 13) % 900) - 60, cy = 85;
    if (cx > 8 && cx < 560) folk.push({ y: cy, draw: () => {
      const st = Math.sin(T * 9) > 0 ? 1 : 0;
      R(cx - 14, cy + 1, 30, 2, 'rgba(0,0,0,.2)');
      R(cx - 14, cy - 7, 13, 5, '#8a6a3a'); R(cx - 14, cy - 8, 13, 1, '#a8834a'); R(cx - 12, cy - 11, 9, 3, '#d9c27a'); R(cx - 12, cy - 12, 9, 1, '#e6d088');      // the cart and its load
      R(cx - 11, cy - 3, 5, 5, '#3a2a1c'); R(cx - 10, cy - 2, 3, 3, '#6b4f2c'); R(cx - 9 + st, cy - 1, 1, 1, '#3a2a1c');                                   // a wheel, turning
      R(cx - 1, cy - 5, 4, 1, '#5a4326');                                                                                                            // the shaft
      R(cx + 3, cy - 8, 10, 5, '#7a5e48'); R(cx + 3, cy - 8, 10, 1, '#94765c'); R(cx + 12, cy - 11, 4, 5, '#7a5e48'); R(cx + 12, cy - 13, 1, 3, '#5e4636'); R(cx + 15, cy - 9, 1, 1, '#1c1310');      // the mule
      R(cx + 4 + st, cy - 3, 1, 4, '#5e4636'); R(cx + 7 - st, cy - 3, 1, 4, '#5e4636'); R(cx + 10 + st, cy - 3, 1, 4, '#5e4636'); R(cx + 2, cy - 7, 1, 3, '#5e4636');
      R(cx - 6, cy - 14, 3, 3, '#d9a57c'); R(cx - 7, cy - 11, 4, 4, '#4a6a8a'); R(cx - 6, cy - 15, 3, 1, '#c9a763');                                      // the carter, in a straw hat
    } });
  }
  // two men on the gate, with spears
  // whoever has come to the fountain with something to ask of the school: they stand and wait, with a gold mark over them
  if (typeof fountainFolk === 'function') fountainFolk().forEach(({ q, owed }, i) => { const Gv = GIVERS[q.giver.kind], gx = [276, 316, 296][i], gy = [138, 140, 146][i]; folk.push({ y: gy, draw: () => { person(gx, gy, { face: i === 1 ? 'left' : 'right', walk: 0, moving: false, tunic: Gv.tunic, hair: Gv.hair, skin: Gv.skin }); if (owed) { R(gx + (i === 1 ? -6 : 4), gy - 12, 3, 4, '#8a6a3a'); R(gx + (i === 1 ? -6 : 4), gy - 12, 3, 1, '#e8b545'); } } }); notes.push([gx, gy - 22, owed ? '#7fb85a' : '#e8b545']); });      // green over one who has come to pay, gold over one who has come to ask
  for (const gy of [72, 106]) folk.push({ y: gy, draw: () => { person(568, gy, { face: 'left', walk: 0, moving: false, tunic: '#a02d22', hair: '#b4bec8', skin: '#d9a57c' }); R(563, gy - 20, 1, 20, '#5a4326'); R(562, gy - 22, 3, 3, '#c9d1d9'); } });
  if (!dark) {
    const m = placeOf('market'), tp = placeOf('patrons');
    [[16, '#b93a2e'], [49, '#2f6db8'], [82, '#c9a21e']].forEach(([ox, c], i) => still(m.x + ox, m.y + 30 + (Math.sin(T * 1.5 + i * 2) > 0.6 ? -1 : 0), { tunic: c, hair: '#2a1c14', skin: i % 2 ? '#c9966c' : '#d9a57c' }));      // the stallholders
    still(tp.dx + 15 + Math.round(Math.sin(T * 0.25) * 4), tp.y + tp.h + 3, { tunic: '#f1ead8', hair: '#c9c2b2', skin: '#d9a57c', face: Math.sin(T * 0.25 + 1.5) > 0 ? 'right' : 'left', moving: true, walk: T * 3 });     // a priest on the temple steps
    // the town knows how your house stands, and shows it at the doors
    const hh = placeOf('facilities'), forum = placeOf('contracts'), tv = placeOf('rivals');
    if (G.denarii < 0) {                                                  // creditors at your own door
      still(hh.dx - 10, hh.dy + 3, { tunic: '#3a3a44', hair: '#2a1c14', face: 'up' }); still(hh.dx + 9, hh.dy + 4, { tunic: '#4a3a3a', hair: '#8a8a8a', face: 'up' });
      notes.push([hh.dx, hh.dy - 19, '#c23b2e']);
    }
    const asked = (G.contracts || []).find(c => c.asked);
    if (asked) {                                                          // a patron's man waiting at the forum with a message for you
      still(forum.dx + 13, forum.dy + 2, { tunic: asked.patron === 'temple' ? '#f1ead8' : asked.patron === 'guild' ? '#c9a21e' : '#7a2a8a', hair: '#2a1c14' });
      notes.push([forum.dx + 13, forum.dy - 20, '#e3b04a']);
    }
    const call = (G.bouts || []).find(b => b.grudge && !b.done);
    if (call) {                                                           // a rival's champion at the arena gate, calling you out
      const hd = call.houseId && typeof houseDef === 'function' ? houseDef(call.houseId) : null;
      still(a.dx - 24, a.dy + 6, { tunic: hd ? hd.col : '#55555a', hair: '#2a1c14', face: 'right' }); R(a.dx - 20, a.dy - 12, 1, 18, '#5a4326'); R(a.dx - 21, a.dy - 14, 3, 3, '#c9d1d9');
      notes.push([a.dx - 24, a.dy - 16, '#c23b2e']);
    }
    if (games) (G.market || []).slice(0, 4).forEach((g, i) => {           // games day: the dealer's new men, roped in a line by the stalls
      const x = m.x + m.w + 5 + i * 6, y = m.dy - 3 + (i % 2);
      still(x, y, { tunic: '#b8a888', hair: g.look ? g.look.hair : '#2a1c14', skin: g.look ? g.look.skin : '#c9966c', face: 'left' });
      if (i) folk.push({ y: y + 0.1, draw: () => R(x - 6, y - 9, 6, 1, '#6b5334') });
    });
    if (!G.field) G.roster.filter(g => !g.away && g.injury <= 0 && g.activity === 'rest').slice(0, 3).forEach((g, i) =>      // your own men at liberty, outside the tavern
      still(tv.dx - 17 - i * 7, tv.dy + 3 + (i % 2) * 3, { tunic: '#c23b2e', hair: g.look.hair, skin: g.look.skin, face: i % 2 ? 'right' : 'left' }));
    // the forum is never empty by day: men reading the board, two stopped to talk under the colonnade, the clerk and
    // the man he is dealing with, and one walking up and down waiting to be seen. More offers posted, more people.
    { const fo = placeOf('contracts'), fy = fo.y, n = clamp(3 + (G.contracts || []).length, 3, 6) + (games ? 1 : 0), lean = i => Math.sin(T * 0.6 + i * 2.1) > 0.9 ? 1 : 0;
      const men = [
        [fo.dx - 9, fy + 46, { tunic: '#7a7a3a', hair: '#2a1c14', face: 'up' }],
        [fo.x + 17, fy + 37, { tunic: '#a8763a', hair: '#2a1c14', face: 'right' }], [fo.x + 27, fy + 38, { tunic: '#6a4a7a', hair: '#8a8a8a', skin: '#e3b48f', face: 'left' }],
        [fo.dx + 6, fy + 47, { tunic: '#4a6a8a', hair: '#6a4a2a', skin: '#c9966c', face: 'up' }],
        [fo.x + fo.w - 19, fy + 36, { tunic: '#e8dcc0', hair: '#8a8a8a', face: 'left' }], [fo.x + fo.w - 30, fy + 37, { tunic: '#3f7a5a', hair: '#2a1c14', skin: '#8a5a3a', face: 'right' }],
      ].slice(0, Math.min(6, n));
      men.forEach(([mx, my, o], i) => still(mx, my - (o.face === 'up' ? lean(i) : 0), o));
      talks.push([{ x: men[1][0], y: men[1][1] }, { x: men[2][0], y: men[2][1] }, 'forum']);
      if (men.length >= 6) { talks.push([{ x: men[4][0], y: men[4][1] }, { x: men[5][0], y: men[5][1] }, 'clerk']); folk.push({ y: men[4][1] + 0.1, draw: () => { R(men[4][0] - 6, men[4][1] - 9, 2, 3, '#f8f2e0'); R(men[4][0] - 6, men[4][1] - 9, 2, 1, '#c9b890'); } }); }      // the clerk has his tablets out
      if (n >= 7) { const u = (T * 0.035) % 2, k = u < 1 ? u : 2 - u; still(fo.x + 22 + k * 56, fy + 26, { tunic: '#8a4a3a', hair: '#6a4a2a', face: u < 1 ? 'right' : 'left', moving: true, walk: T * 7 }); } }
    // two who meet every morning on the east side of the square, and have never yet run out of things to say
    still(327, 112, { tunic: '#b06a8a', hair: '#3a2a1c', skin: '#e3b48f', face: 'right' }); still(336, 113, { tunic: '#5a8a9a', hair: '#c9c2b2', face: 'left' }); talks.push([{ x: 327, y: 112 }, { x: 336, y: 113 }, 'square']);
    if (typeof arenaShut === 'function' && arenaShut()) still(a.dx + 15, a.dy - 2, { tunic: '#6b6b74', hair: '#8a8478', face: Math.sin(T * 0.2) > 0.6 ? 'left' : 'down' });      // a month without games: one old watchman at the barred gate
    // games day: the school's men are marched from their own gate to the arena's, once, and wait there in a rank while there are bouts still to fight
    if (games && !G.field && (G.bouts || []).some(b => !b.done)) {
      const men = G.roster.filter(g => !g.away && g.injury <= 0).slice(0, 6), lu = placeOf('ludus');
      if (vil.march !== G.day) { vil.march = G.day; vil.marchT = T; }
      const t = T - vil.marchT, x0 = lu.dx, x1 = a.dx - 46, dur = (x1 - x0) / 30;
      men.forEach((g, i) => { const tx = x1 - i * 7, ty = a.dy + 3 + (i % 2) * 3, s = clamp((t - i * 0.4) / dur, 0, 1), px = x0 + (tx - x0) * s, py = lu.dy + 3 + (ty - lu.dy - 3) * s, going = s < 1;
        if (s > 0) folk.push({ y: py, draw: () => person(px, py, { face: going ? 'right' : 'up', moving: going, walk: T * 9 + i * 2, tunic: '#c23b2e', hair: g.look.hair, skin: g.look.skin }) }); });
    }
    // a festival: its procession goes along the upper street to the arena, over and over, all day
    if (G.festival && G.festival.day === G.day) {
      const kind = (G.festival.shown || G.festival.type) === 'funeral' ? 'funeral' : (G.festival.shown || G.festival.type) === 'triumph' ? 'triumph' : 'rite', hx = ((T * 15) % 780) - 100, hy = 82;
      const one = (off, o, extra) => { const px = hx - off, py = hy + (off % 3); if (px < 6 || px > 566) return; folk.push({ y: py, draw: () => { person(px, py, Object.assign({ face: 'right', moving: true, walk: T * 8 + off }, o)); if (extra) extra(px, py); } }); };
      if (kind === 'funeral') {
        one(0, { tunic: '#2a2a30', hair: '#2a1c14' }, (px, py) => { R(px + 4, py - 17, 1, 9, '#3a2a1c'); R(px + 3, py - 19 - (Math.sin(T * 11) > 0 ? 1 : 0), 3, 3, '#e2702a'); });                  // a torch before the dead, by day
        one(12, { tunic: '#3a3a44', hair: '#6a4a2a' }); one(24, { tunic: '#3a3a44', hair: '#2a1c14' }, (px, py) => { R(px - 3, py - 13, 18, 2, '#5e4426'); R(px - 1, py - 16, 14, 3, '#e8e2d2'); R(px + 10, py - 17, 3, 2, '#d9a57c'); });      // the bier, on two men's shoulders
        for (let q = 0; q < 4; q++) one(40 + q * 8, { tunic: q % 2 ? '#2a2a30' : '#4a3a3a', hair: q % 2 ? '#c9c2b2' : '#2a1c14' });                                                                // the mourners
      } else if (kind === 'triumph') {
        one(0, { tunic: '#a02d22', hair: '#b4bec8' }, (px, py) => { R(px + 4, py - 24, 1, 16, '#8a6230'); R(px + 1, py - 27, 7, 4, '#e8b545'); R(px + 3, py - 29, 3, 2, '#e8b545'); });                 // the eagle carried before them
        for (let q = 0; q < 5; q++) one(10 + q * 7, { tunic: '#a02d22', hair: '#b4bec8' }, (px, py) => R(px + 4, py - 18, 1, 14, '#c1c7cc'));                                                              // soldiers, spears up
        for (let q = 0; q < 3; q++) one(52 + q * 7, { tunic: '#8a7a5a', hair: '#2a1c14', skin: '#c9966c' }, (px, py) => { if (q) R(px + 3, py - 9, 5, 1, '#6b5334'); });                                   // captives, roped
        one(80, { tunic: '#7a5e48', hair: '#2a1c14' }, (px, py) => { R(px - 16, py - 8, 13, 6, '#8a6a3a'); R(px - 16, py - 9, 13, 1, '#a8834a'); R(px - 14, py - 13, 9, 4, '#e8b545'); R(px - 14, py - 2, 4, 4, '#3a2a1c'); R(px - 8, py - 2, 4, 4, '#3a2a1c'); });      // a cart of what was taken
      } else {
        one(0, { tunic: '#f1ead8', hair: '#c9c2b2' }, (px, py) => { R(px + 4, py - 24, 1, 16, '#8a6230'); R(px + 2, py - 26, 6, 6, '#7a2a8a'); R(px + 2, py - 26, 6, 1, '#e8b545'); R(px + 4, py - 24, 2, 2, '#e8b545'); });      // the standard of the games
        one(10, { tunic: '#f1ead8', hair: '#3a2a1c' }); one(18, { tunic: '#f1ead8', hair: '#6a4a2a' });                                                                                             // priests
        one(28, { tunic: '#4a6a8a', hair: '#2a1c14' }, (px, py) => R(px + 4, py - 12, 4, 1, '#e8dcc0')); one(36, { tunic: '#7a7a3a', hair: '#2a1c14' }, (px, py) => { R(px + 3, py - 9, 4, 4, '#a8763a'); R(px + 3, py - 9, 4, 1, '#e8dcc0'); });      // a piper, and a drum
        one(52, { tunic: '#8a4a3a', hair: '#2a1c14' }, (px, py) => { R(px + 6, py - 9, 12, 6, '#e8e2d2'); R(px + 16, py - 12, 5, 5, '#e8e2d2'); R(px + 20, py - 13, 1, 2, '#c9c2ae'); R(px + 7, py - 3, 2, 4, '#c9c2ae'); R(px + 14, py - 3, 2, 4, '#c9c2ae'); for (let q = 0; q < 4; q++) R(px + 7 + q * 3, py - 10, 2, 1, q % 2 ? '#c23b2e' : '#4a6a2a'); });      // a white ox, garlanded, and the man who leads it
        for (let q = 0; q < 3; q++) one(78 + q * 8, { tunic: ['#a8763a', '#6a4a7a', '#3f7a5a'][q], hair: q % 2 ? '#6a4a2a' : '#2a1c14' });                                                              // and whoever cares to follow
      }
    }
    // children chasing each other round the fountain, and the dog that goes with them
    for (let i = 0; i < 2; i++) { const an = T * 1.3 + i * 0.8, cx = 296 + Math.cos(an) * 24, cy = 124 + Math.sin(an) * 14; folk.push({ y: cy, draw: () => vilChild(ctx, cx, cy, Math.sin(an) > 0 ? 'left' : 'right', T * 16 + i, i ? '#b06a8a' : '#5a8a9a') }); }
    { const an = T * 1.3 - 0.55, dx = 296 + Math.cos(an) * 26, dy = 125 + Math.sin(an) * 15, lf = Math.sin(an) > 0; folk.push({ y: dy, draw: () => { R(dx - 3, dy - 3, 6, 3, '#8a6a4a'); R(dx + (lf ? -5 : 3), dy - 5, 3, 3, '#8a6a4a'); R(dx - 3, dy, 1, 1 + (Math.sin(T * 18) > 0 ? 1 : 0), '#6a4a2a'); R(dx + 2, dy, 1, 1 + (Math.sin(T * 18) > 0 ? 0 : 1), '#6a4a2a'); R(dx + (lf ? 3 : -4), dy - 4, 1, 2, '#8a6a4a'); } }); }
    // a queue at the arena on games days
    if (games) for (let i = 0; i < 6; i++) still(a.dx + (i % 2 ? 1 : -1) * (12 + Math.floor(i / 2) * 8), a.dy + 4 + (i % 3), { tunic: ['#8a4a3a', '#4a6a8a', '#7a7a3a', '#6a4a7a', '#a8763a', '#3f7a5a'][i], hair: '#2a1c14', face: i % 2 ? 'left' : 'right', skin: i % 2 ? '#c9966c' : '#e3b48f' });
    // pigeons in the square: pecking, or up and away
    for (let i = 0; i < 7; i++) {
      const hx = 268 + (i * 37) % 56, hy = 134 + (i * 23) % 12;
      if (vil.flock > 0) { const q = 1 - vil.flock / 2.6, fx = hx + (i % 2 ? 1 : -1) * q * (30 + i * 6), fy = hy - q * (50 + i * 5), fl = Math.sin(T * 22 + i) > 0 ? 1 : 0; ctx.globalAlpha = 1 - q * 0.8; R(fx - 2, fy - fl, 2, 1, '#c9d1d9'); R(fx + 1, fy - fl, 2, 1, '#c9d1d9'); R(fx, fy, 1, 1, '#8f97a0'); ctx.globalAlpha = 1; }
      else { const peck = Math.sin(T * 5 + i * 1.7) > 0.5 ? 1 : 0; R(hx, hy - 2, 3, 2, i % 3 ? '#8f97a0' : '#c9d1d9'); R(hx + 2, hy - 3 + peck, 1, 1, '#6f7780'); }
    }
  }
  if (!vil.inside) folk.push({ y: vil.y, draw: () => {
    const look = { face: vil.face, walk: vil.walk, moving: vil.moving, tunic: '#f1ead8', stripe: '#7a2a8a', hair: '#4a3320', laurel: true };
    if (vil.idleT > 4 && !vil.path) look.face = ['left', 'down', 'right', 'down'][Math.floor((vil.idleT - 4) / 2.4) % 4];      // left standing, he looks up and down the street
    const k = vil.enter ? clamp(vil.enter.t / DOOR_IN, 0, 1) : vil.outT > 0 ? vil.outT / DOOR_OUT : 0;      // how far into the doorway he is
    if (k <= 0) { person(vil.x, vil.y, look); return; }
    // going in: up off the step into the doorway, growing small as he goes (a little smaller than the door), and gone
    const p = placeOf(vil.enter ? vil.enter.key : vil.outKey), dx = p.dx, dy = p.y + p.h, s = 1 - (p.kind === 'arena' ? 0.3 : 0.42) * k, x = vil.x + (dx - vil.x) * k, y = vil.y + (dy - vil.y) * k;
    ctx.save(); ctx.globalAlpha = k > 0.82 ? Math.max(0, (1 - k) / 0.18) : 1; ctx.translate(Math.round(x), Math.round(y)); ctx.scale(s, s);
    vilPerson(ctx, 0, 0, Object.assign(look, vil.enter ? { face: 'up', moving: true, walk: T * 14 } : { face: 'down', moving: true, walk: T * 14 }));
    ctx.restore();
  } });
  vil.cold = (typeof seasonNo === 'function' ? seasonNo(G.day) : 0) === 3;      // in winter everybody in the streets breathes a little cloud (vilBreath)
  folk.sort((p, q) => p.y - q.y).forEach(p => p.draw());
  vil.cold = false;
  // two who have stopped near each other have something to say; so have those who stand about talking all day. Rest
  // the mouse on any of them and what they are saying is read out (see the foot of this function): the talk of the town.
  for (let i = 0; i < abroad; i++) for (let j = i + 1; j < abroad; j++) {
    const p = vil.npcs[i], q = vil.npcs[j];
    if (dark || p.path || q.path || Math.hypot(p.x - q.x, p.y - q.y) > 18) continue;
    talks.push([p, q, 'pair' + i + j]);
  }
  let heard = null;
  talks.forEach(([p, q, id], ti) => {
    const who = Math.floor(T / 1.4 + ti * 0.37) % 2 ? p : q, n = 1 + Math.floor(T * 3 + ti) % 3;
    R(who.x - 4, who.y - 24, 9, 6, '#f4ecd8'); R(who.x - 1, who.y - 18, 2, 2, '#f4ecd8'); for (let k = 0; k < n; k++) R(who.x - 3 + k * 3, who.y - 22, 1, 2, '#3a2a1c');
    const m = vil.hover; if (m && !heard && [p, q].some(o => Math.abs(m.x - o.x) <= 7 && m.y >= o.y - 26 && m.y <= o.y + 3)) heard = { p, q, id };
  });
  if (heard) { for (const o of [heard.p, heard.q]) if (o.wait !== undefined) o.wait = Math.max(o.wait, 1.2); }      // they do not walk off while they are being listened to
  vil.heard = heard ? heard.id : null;
  for (const [nx, ny, nc] of notes) {                                    // someone here wants a word
    const nb = Math.round(Math.sin(T * 6) * 1.5);
    R(nx - 3, ny - 5 + nb, 7, 9, '#1a110c'); R(nx - 2, ny - 4 + nb, 5, 7, nc); R(nx, ny - 3 + nb, 1, 3, '#fff6e0'); R(nx, ny + 1 + nb, 1, 1, '#fff6e0');
  }
  const bob = Math.round(Math.sin(T * 5));                              // a mark over your own head, so you can find him
  R(vil.x - 2, vil.y - 21 + bob, 5, 1, '#f5d584'); R(vil.x - 1, vil.y - 20 + bob, 3, 1, '#f5d584'); R(vil.x, vil.y - 19 + bob, 1, 1, '#f5d584');

  // small life: butterflies by day, a leaf coming down from a tree, sparrows on the roofs, light on the water, rings where rain falls
  const SEn = typeof seasonNo === 'function' ? seasonNo(G.day) : 0;
  if (night < 0.4 && wx.rain < 0.2 && SEn < 2) for (let i = 0; i < 6; i++) {      // butterflies, in spring and summer
    const bx = 30 + ((i * 97) % 530) + Math.sin(T * 0.5 + i * 2) * 18 + Math.sin(T * 2.3 + i) * 3, by = [18, 44, 100, 132, 176, 120][i] + Math.cos(T * 0.4 + i) * 6 + Math.sin(T * 3.1 + i) * 2, open = Math.sin(T * 14 + i) > 0, c = ['#f4f4f0', '#f2d060', '#e8a0c0', '#a8c0f0'][i % 4];
    R(bx, by, 1, 1, '#2a1c14'); if (open) { R(bx - 1, by - 1, 1, 2, c); R(bx + 1, by - 1, 1, 2, c); } else R(bx, by - 1, 1, 1, c);
  }
  VIL_TREES.forEach(([tx, ty], i) => { const p2 = (T * 0.11 + i * 0.37) % (1.6 - wx.gust); if (SEn < 3 && p2 < 1 && (i % 3 === 0 || wx.gust > 0.3 || SEn === 2)) R(tx - 4 + Math.sin(p2 * 8 + i) * 4 + wx.gust * p2 * 20, ty - 12 + p2 * 13, Math.sin(p2 * 18) > 0 ? 2 : 1, 1, SEn === 2 ? (i % 2 ? '#d08a3a' : '#a8562a') : i % 2 ? '#8ab04a' : '#b8a040'); });      // a leaf coming down: from every tree in autumn, from none in winter
  if (night < 0.5 && wx.rain < 0.3) PLACES.forEach((p, i) => {
    if (p.kind === 'arena' || p.kind === 'market') return;
    for (let q = 0; q < 2; q++) { const cyc = (T * 0.07 + i * 0.31 + q * 0.5) % 1, away = cyc > 0.86, sx = p.x + 6 + ((i * 13 + q * 23 + Math.floor(T * 0.07 + i * 0.31 + q * 0.5) * 7) % Math.max(4, p.w - 12)), sy = p.y + 3 + q * 3, hop = Math.sin(T * 6 + i + q) > 0.7 ? 1 : 0;
      if (away) { const k = (cyc - 0.86) / 0.14; R(sx + k * 30, sy - k * 16, 2, 1, '#5a4a3a'); R(sx + k * 30 - 1, sy - k * 16 - (Math.sin(T * 20) > 0 ? 1 : 0), 1, 1, '#5a4a3a'); }
      else { R(sx, sy - hop, 2, 2, '#6a5a48'); R(sx + (q ? 2 : -1), sy - hop, 1, 1, '#4a3a2c'); R(sx, sy + 1 - hop, 1, 1, '#c8b898'); } }
  });
  if (!iced) for (let i = 0; i < 4; i++) if (Math.sin(T * 2.6 + i * 1.9) > 0.75) R(372 + i * 6, 176 + (i % 2) * 2, 1, 1, '#ffffff');      // the sun on the pond
  if (wx.rain > 0.05) for (let i = 0, n = Math.round(26 * wx.rain); i < n; i++) { const k = Math.floor(T * 8) + i * 17, sx = (k * 73) % 580 + 4, sy = (i % 2 ? 76 : 154) + (k * 29) % 14, rp = (T * 8) % 1; ctx.globalAlpha = 0.6 * (1 - rp); R(sx - rp * 2, sy, 2 + Math.round(rp * 4), 1, '#d6ecf8'); ctx.globalAlpha = 1; }
  // PASS 27. the shadows lengthen and swing with the sun: laid over the ones painted on the map
  if (typeof sceneLow !== 'undefined' && night < 0.6) {
    const low = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0, dir = sky.sun && sky.sun[0] > 295 ? -1 : 1, dull = Math.min(1, wx.over || 0), len = Math.round(low * 14 * (1 - dull * 0.5));      // (under cloud a shadow is short and faint, and under a closed sky there is next to none)
    if (len > 1) { ctx.fillStyle = `rgba(20,14,6,${((0.1 + low * 0.08) * (1 - dull * 0.85)).toFixed(3)})`; for (const p of PLACES) { if (p.kind === 'arena') continue; ctx.beginPath(); ctx.moveTo(p.x, p.y + p.h); ctx.lineTo(p.x + p.w, p.y + p.h); ctx.lineTo(p.x + p.w + dir * len, p.y + p.h + 4 + (len >> 2)); ctx.lineTo(p.x + dir * len, p.y + p.h + 4 + (len >> 2)); ctx.closePath(); ctx.fill(); }
      for (const [tx, ty] of VIL_TREES) { ctx.beginPath(); ctx.moveTo(tx - 2, ty); ctx.lineTo(tx + 2, ty); ctx.lineTo(tx + dir * (len + 6) + 5, ty + 3); ctx.lineTo(tx + dir * (len + 6) - 5, ty + 3); ctx.closePath(); ctx.fill(); } }
  }
  // PASS 28. leaves turning in the light on every tree
  if (night < 0.6 && SEn < 3) VIL_TREES.forEach(([tx, ty], i) => { for (let q = 0; q < 2; q++) { const a = T * (1.1 + wx.gust * 3) + i * 1.7 + q * 2.4; if (Math.sin(a * 1.3) > 0.2) R(tx - 3 + Math.cos(a) * 3, ty - 10 + Math.sin(a * 0.7) * 3, 1, 1, SEn === 2 ? 'rgba(250,210,130,.75)' : 'rgba(200,236,150,.75)'); } });
  // The arena, alive, at whatever size the games here have grown to. On a games day the seats fill (the bank of a pit
  // holds few; the great arena, the town) and the crowd rises in a wave that runs round the rings; two men fight on the
  // sand, the giver of the games is in his place, and the awning stirs. On other days two men rake the sand. At night
  // torches burn round the rim. Its shadow swings out to one side as the sun gets low.
  { const { p: ar, cx, cy, RX, RY, L } = arenaGeom(), on = (a2, rr) => [cx + Math.cos(a2) * RX * rr, cy + Math.sin(a2) * RY * rr], hsh = (a2, b2) => { const v = Math.sin(a2 * 127.1 + b2 * 311.7) * 43758.5; return v - Math.floor(v); };
    if (night < 0.6 && L > 0) {
      const low = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0, dir = sky.sun && sky.sun[0] > 295 ? -1 : 1, dull = Math.min(1, wx.over || 0), len = Math.round(low * [0, 8, 12, 16, 16][L] * (1 - dull * 0.5));
      if (len > 1) { ctx.fillStyle = `rgba(20,14,6,${((0.1 + low * 0.08) * (1 - dull * 0.85)).toFixed(3)})`; for (let yy = -RY + 6; yy <= RY + 5; yy += 1) { const hw = Math.round(RX * Math.sqrt(Math.max(0, 1 - ((yy - 4) * (yy - 4)) / ((RY + 1) * (RY + 1))))); if (hw > 0) ctx.fillRect(dir > 0 ? cx + hw : cx - hw - len, cy + yy, len, 1); } }
    }
    const boxY = Math.round(L === 0 ? cy - RY - 3 : cy - RY * 0.8), shutNow = typeof arenaShut === 'function' && arenaShut();      // a month without games: nothing stirs in it
    if (games) {
      const rows = [3, 4, 6, 7, 7][L], r0 = L === 0 ? 0.66 : 0.61, full = [0.4, 0.62, 0.8, 0.88, 0.92][L];
      for (let k = 0; k < rows; k++) { const rr = r0 + k * (0.94 - r0 - 0.047) / (rows - 1), n = Math.round((62 + k * 84 / rows) * RX / 83);
        for (let q = 0; q < n; q++) { const a2 = q / n * 6.283 + k * 0.07; if (hsh(q, k) > full) continue;
          if (L >= 3 && rr > 0.72 && a2 > Math.PI + 0.2 && a2 < Math.PI + 0.2 + 9 * 0.305 && ((a2 - Math.PI - 0.2) % 0.305) < 0.24) continue;      // not through the awning
          if (L === 0 && Math.abs(a2 - 1.571) < 0.3) continue;                                                                                  // nor in the way down into the pit
          const [sx, sy] = on(a2, rr), wave = Math.sin(a2 * 2 - T * 2.2) > 0.9, cheer = hsh(q + Math.floor(T * 3), k) > 0.93;
          R(sx, sy - (wave || cheer ? 1 : 0), 1, 1 + (wave ? 1 : 0), ['#c23b2e', '#3a6ea8', '#f1ead8', '#e8b545', '#7a5a8a', '#3f7a5a'][Math.floor(hsh(q + 7, k + 3) * 6)]); if (wave) R(sx, sy - 2, 1, 1, '#d9a57c'); } }
      // the bout: they circle, close, and break
      const ph = (T * 0.35) % 1, close = ph > 0.55 && ph < 0.8, an = T * 0.5, gap = close ? 3 : 8 + Math.sin(T * 1.3) * 2, ax = cx + Math.cos(an) * (L ? 8 : 5), ay = cy + Math.sin(an) * 3;
      for (const s2 of [-1, 1]) { const fx = Math.round(ax + s2 * gap * 0.5), fy = Math.round(ay); R(fx - 1, fy + 1, 4, 1, 'rgba(0,0,0,.25)'); R(fx, fy - 4, 2, 1, '#d9a57c'); R(fx, fy - 3, 2, 3, s2 < 0 ? '#a8261c' : '#2f5a8a'); R(fx + (s2 < 0 ? 2 : -1), fy - 3 - (close && Math.sin(T * 14) > 0 ? 1 : 0), 1, 2, '#d8dce0'); R(fx + (s2 < 0 ? -1 : 2), fy - 3, 1, 3, s2 < 0 ? '#c9a21e' : '#8a8478'); }
      if (close && Math.sin(T * 14) > 0.3) { R(Math.round(ax), Math.round(ay) - 4, 1, 1, '#fff0b0'); R(Math.round(ax) + (Math.sin(T * 30) > 0 ? 1 : -1), Math.round(ay) - 5, 1, 1, '#f5c04a'); }
      for (let q = 0; q < 3; q++) { const p2 = (T * 0.8 + q / 3) % 1; ctx.globalAlpha = 0.4 * (1 - p2); R(ax - 4 + q * 4 + Math.sin(p2 * 5 + q) * 2, ay + 1 - p2 * 3, 2, 1, '#f0dcaa'); } ctx.globalAlpha = 1;
      { const by = boxY + (L === 0 ? 3 : 0); R(cx - 1, by + 1 - (close ? 1 : 0), 2, 1, '#d9a57c'); R(cx - 1, by + 2 - (close ? 1 : 0), 2, 3, L === 4 ? '#7a3a8e' : '#f1ead8'); if (L === 4) R(cx - 1, by - (close ? 1 : 0), 2, 1, '#e8b545'); if (L >= 3) { R(cx - 5, by + 2, 1, 3, '#c9a21e'); R(cx + 4, by + 2, 1, 3, '#c9a21e'); } }
    } else if (night < 0.5 && !shutNow) {
      for (let q = 0; q < (L ? 2 : 1); q++) { const a2 = T * 0.2 + q * 3.1, px = cx + Math.cos(a2) * RX * 0.34, py = cy + Math.sin(a2) * RY * 0.24; R(px, py - 4, 2, 1, '#d9a57c'); R(px, py - 3, 2, 3, '#8a6a4a'); R(px + (Math.cos(a2) > 0 ? 2 : -3), py - 1, 3, 1, '#6b4f2c'); R(px - Math.cos(a2) * 5, py, 4, 1, 'rgba(240,220,170,.6)'); }
    }
    if (L >= 3 && !shutNow) for (let q = 0; q < 9; q++) { const a0 = Math.PI + 0.2 + q * 0.305 + 0.12, [ux, uy] = on(a0, 0.85); if (Math.sin(T * (1.4 + wx.gust * 3) + q * 1.1) > 0.3) R(ux - 3, uy, 6, 1, 'rgba(255,250,235,.5)'); }
    for (const q of shutNow ? [] : ARENA_FLAGS[L]) { const [mx, my] = on(q / 26 * 6.283 + 0.12, 0.99), wv = Math.sin(T * 5 + q) > 0 ? 1 : 0, fc = L === 4 ? (games ? '#e8b545' : '#7a3a8e') : games ? '#c23b2e' : '#c9a21e'; R(mx + 1, my - 6 + wv, 4, 2, fc); R(mx + 4, my - 5 - wv + 1, 1, 1, shade(fc, 0.8)); }
    if (L === 0 && !shutNow) { const wv = Math.sin(T * 4) > 0 ? 1 : 0; R(cx + 10, boxY - 4, 1, 5, '#5a4326'); R(cx + 11, boxY - 4 + wv, 3, 2, games ? '#c23b2e' : '#c9a21e'); }      // one rag on a pole over the stand
    if (L === 4 && Math.sin(T * 2.3) > 0.8) { R(cx - 1, ar.y + ar.h - 28, 1, 1, '#ffffff'); R(cx + 3, boxY - 8, 1, 1, '#ffffff'); }                             // the sun on the eagles
    if (night > 0.3) {
      const la2 = Math.min(1, (night - 0.3) * 2.5), fl2 = Math.sin(T * 11) > 0 ? 1 : 0, nt = shutNow ? 0 : [5, 8, 11, 14, 14][L], gw = L === 0 ? 7 : 11;
      for (let q = 0; q < nt; q++) { const [tx2, ty2] = on(q / nt * 6.283 + 0.3, 0.99); ctx.globalAlpha = la2; R(tx2, ty2 - 5 - fl2, 1, 2 + fl2, '#f5c04a'); ctx.globalAlpha = 1; sceneGlow(ctx, tx2, ty2 - 4, 8, '255,170,80', 0.28 * la2); }
      for (const gx of [-gw, gw]) { ctx.globalAlpha = la2; R(cx + gx, ar.y + ar.h - 13 - fl2, 1, 2 + fl2, '#f5c04a'); ctx.globalAlpha = 1; sceneGlow(ctx, cx + gx, ar.y + ar.h - 11, 10, '255,170,80', 0.32 * la2); }
      if (!shutNow) sceneGlow(ctx, cx, cy, Math.round(40 * RX / 83), '255,190,110', (games ? 0.16 : 0.05) * la2);
    }
  }
  // PASS 30. men on the north wall, walking their beat, and a flag on each of the lower towers
  for (let i = 0; i < 2; i++) { const u = (T * 0.012 + i * 0.5) % 2, f = u < 1 ? u : 2 - u, gx = 30 + f * 520 * (i ? 1 : 0.5) + (i ? 0 : 260 * 0); R(gx, 0, 1, 1, '#d9a57c'); R(gx, 1, 1, 2, '#a8261c'); R(gx + 1, 0, 1, 3, '#c1c7cc'); }
  for (const tx of [4, 584]) { const wv = Math.sin(T * 5 + tx) > 0 ? 1 : 0; R(tx, 172, 1, 9, '#5a4326'); R(tx + (tx < 295 ? 1 : -4), 172 + wv, 4, 3, '#a02d22'); }
  // the shadows of clouds going over the town, and now and then a flight of birds
  // (It takes a sun to throw one: none after dark, a little darker as the sky fills, and gone when it has closed
  // over altogether. They go over faster in a wind: vil.cloud is how far they have come.)
  { const cdt = clamp(T - (vil.cloudT === undefined ? T : vil.cloudT), 0, 0.25); vil.cloudT = T; vil.cloud = (vil.cloud === undefined ? T * 9 : vil.cloud) + cdt * (9 + 22 * (wx.gust || 0));
    const over = Math.min(1, wx.over || 0), ca = sky.sun ? (0.07 + 0.05 * over) * clamp(1 - night / 0.6, 0, 1) * clamp((0.95 - over) * 5, 0, 1) : 0;
    if (ca > 0.008) for (let i = 0; i < 3; i++) {
      const cx = ((i * 263 + vil.cloud) % 900) - 150, cy = 30 + i * 62, rx = 60 + i * 14, ry = 16 + i * 4;
      ctx.fillStyle = `rgba(20,24,40,${ca.toFixed(3)})`;
      for (let yy = -ry; yy <= ry; yy += 2) { const hw = Math.round(rx * Math.sqrt(1 - (yy * yy) / (ry * ry))); ctx.fillRect(Math.round(cx - hw), Math.round(cy + yy), hw * 2, 2); }
    } }
  if (!dark && wx.rain < 0.2) { const q = (T % 37) / 9; if (q < 1) for (let i = 0; i < 6; i++) { const bx = -20 + q * 640 - Math.abs(i - 2.5) * 6, by = 40 + q * 30 + (i - 2.5) * 5, f = Math.floor(T * 8 + i) % 2 ? -1 : 1; R(bx + 2, by + 3, 3, 1, 'rgba(0,0,0,.15)'); R(bx, by, 2, 1, '#2a2a33'); R(bx - 2, by + f, 2, 1, '#2a2a33'); R(bx + 2, by + f, 2, 1, '#2a2a33'); } }

  // the colour of the hour over everything; then, after dark, the lamps
  if (sky.tint !== '#ffffff') { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = sky.tint; ctx.fillRect(0, 0, 590, 190); ctx.globalCompositeOperation = 'source-over'; }
  if (night > 0.25) {
    const la = Math.min(1, (night - 0.25) * 2), fl = Math.sin(T * 11) > 0 ? 1 : 0;
    const glow = (gx, gy, r) => sceneGlow(ctx, gx, gy, r * 1.25, '255,170,80', 0.4 * la);
    for (const p of PLACES) if (p.kind !== 'arena' && p.kind !== 'market') scenePool(ctx, p.dx, p.y + p.h + 3, 15, '255,185,100', 0.3 * la);      // light from every open door lying on the street
    for (const p of PLACES) if (p.kind !== 'arena' && p.kind !== 'market' && p.kind !== 'forum') { ctx.fillStyle = `rgba(170,190,255,${(0.22 * la).toFixed(3)})`; ctx.fillRect(p.x, p.y, p.w, 1); ctx.fillRect(p.x, p.y, 1, 14); ctx.fillStyle = `rgba(170,190,255,${(0.1 * la).toFixed(3)})`; ctx.fillRect(p.x, p.y + 1, p.w, 2); }      // PASS 31: the moon along the ridges and gable ends of the roofs
    ctx.globalAlpha = la;
    for (const pl of PLACES) {
      if (pl.kind === 'market' || pl.kind === 'arena') continue;
      const wy = pl.y + pl.h - 11;
      for (const wx2 of pl.kind === 'forum' ? [pl.dx] : [pl.x + 9, pl.x + pl.w - 12]) { R(wx2, wy, 3, 4, '#ffd98a'); R(wx2, wy, 3, 1, '#fff0c0'); }
      ctx.globalAlpha = 1; glow(pl.dx, pl.y + pl.h + 1, 16); ctx.globalAlpha = la;
    }
    const torches = [[256, 84], [343, 84], [256, 150], [343, 150], [570, 58], [570, 90]];
    for (const [lx, ly] of torches) {       // torches at the corners of the square, and on the gate
      const ln = typeof sceneLeanOf === 'function' ? sceneLeanOf(T, lx, wx) : 0, low = wx.rain > 0.3 ? 1 : 0;      // laid over in a wind, and low in the rain
      R(lx, ly - 7, 1, 8, '#3a2a1c'); if (ln) { sceneLean(ctx, lx - 1, ly - 10 - fl, 3, 4 + fl, '#e2702a', ly - 6, ln); sceneLean(ctx, lx, ly - 9 - fl, 1, 2, '#f5c04a', ly - 6, ln); } else { R(lx - 1, ly - 10 - fl + low, 3, 4 + fl - low, '#e2702a'); R(lx, ly - 9 - fl + low, 1, 2, '#f5c04a'); }
      ctx.globalAlpha = 1; glow(lx, ly - 2, 15); ctx.globalAlpha = la;
    }
    if (!vil.inside) { if (typeof sceneLean === 'function') sceneLean(ctx, vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 13 - fl, 2, 3 + fl, '#e2702a', vil.y - 10, sceneLeanOf(T, 7, wx)); else R(vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 13 - fl, 2, 3 + fl, '#e2702a'); R(vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 10, 1, 4, '#3a2a1c'); }     // he carries a brand (and takes it in with him: indoors he is not on the map, and no more is it)
    ctx.globalAlpha = 1; if (!vil.inside) glow(vil.x, vil.y - 6, 13);
    // And an edge of that light on whoever is still abroad: cold from the moon, warm from an open door, a torch, or
    // the brand the master carries, on the side of him it is on and by how near he is. Whoever stands in front of
    // one of them is in front of the light on him as well.
    if (drawn.length && typeof sprLight === 'function') {
      const FIRE = '255,168,84', MOON = '150,172,240', moonA = sky.moon ? 0.26 * night * (1 - litOver) : 0, moonLeft = sky.moon && sky.moon[0] < 295;
      const fires = torches.map(([lx, ly]) => [lx, ly - 6, 30]).concat(PLACES.filter(p => p.kind !== 'arena' && p.kind !== 'market').map(p => [p.dx, p.y + p.h + 1, 24]), vil.inside ? [] : [[vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 8, 15]]);
      ctx.globalCompositeOperation = 'lighter';
      for (const p of drawn) {
        let a1 = 0, c1 = FIRE, a2 = 0, c2 = FIRE, ta = 0, tc = FIRE;      // (on his left, on his right, from above)
        if (moonA > 0) { if (moonLeft) { a1 = moonA; c1 = MOON; } else { a2 = moonA; c2 = MOON; } ta = moonA * 0.4; tc = MOON; }
        for (const [fx, fy, reach] of fires) {
          const dx = fx - p.x, a = Math.min(0.3, 0.6 * la * clamp(1 - Math.hypot(dx, fy - (p.y - 7)) / reach, 0, 1)); if (a < 0.04) continue;      // (never much: he stands in the glow of it already, and would burn white)
          if (dx < 0) { if (a > a1) { a1 = a; c1 = FIRE; } } else if (a > a2) { a2 = a; c2 = FIRE; }
          if (a * 0.5 > ta) { ta = a * 0.5; tc = FIRE; }
        }
        if (a1 < 0.04 && a2 < 0.04 && ta < 0.04) continue;
        const before = drawn.filter(q => q !== p && q.y > p.y && q.y - p.y < 17 && Math.abs(q.x - p.x) < 9);
        if (before.length) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 590, 190); for (const q of before) ctx.rect(Math.round(q.x) - 4, Math.round(q.y) - 17, 9, 17); ctx.clip('evenodd'); }
        vilPerson(ctx, p.x, p.y, Object.assign({}, p.o, { lightOnly: true, light: { la: a1, lc: c1, ra: a2, rc: c2, ta, tc } }));
        if (before.length) ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  if (wx.white > 0) { ctx.fillStyle = `rgba(244,248,252,${((vil.snow ? 0.06 : 0.3) * wx.white).toFixed(3)})`; ctx.fillRect(0, 0, 590, 190); }      // the white of a snowy day over everything (and all the snow there is, where the map has not been painted for winter)
  sceneSnow(ctx, 590, 190, T, wx.snow, 110); sceneStorm(ctx, 590, 190, T, wx);
  if (wx.rain > 0) {
    ctx.fillStyle = `rgba(200,215,235,${(0.5 * wx.rain).toFixed(3)})`;
    for (let i = 0, n = Math.round(70 * wx.rain); i < n; i++) { const x = Math.floor(((i * 97.3 - T * 70) % 620 + 620) % 620 - 15), y = Math.floor((i * 61.7 + T * 340 + (i % 7) * 13) % 200 - 5); ctx.fillRect(x, y, 1, 4); ctx.fillRect(x - 1, y + 4, 1, 2); }
  }
  if (wx.gust > 0) { ctx.globalAlpha = wx.gust; for (let i = 0; i < 6; i++) R((i * 211 + T * 120) % 640 - 20, 20 + (i * 43) % 160 - Math.abs(Math.sin(T * 5 + i)) * 8, 2, 1, i % 2 ? '#6f8a3a' : '#a8722e'); ctx.globalAlpha = 1; }

  sceneGrade(ctx, sky, wx);
  sceneVignette(ctx, 590, 190, 0.3);

  // what the mouse is resting on: a gold line round it, and a word about it along the foot of the map
  const hov = vil.hover ? villageAt(vil.hover.x, vil.hover.y) : null, hg = giverOf(hov), hp = hov && hov !== 'gate' && hov !== 'fountain' && hg < 0 ? placeOf(hov) : null;
  if (hg >= 0) { const [gx, gy] = GIVER_AT[hg]; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(T * 6); R(gx - 7, gy - 19, 14, 1, '#f5d584'); R(gx - 7, gy + 3, 14, 1, '#f5d584'); R(gx - 7, gy - 19, 1, 23, '#f5d584'); R(gx + 6, gy - 19, 1, 23, '#f5d584'); ctx.globalAlpha = 1; }
  if (hp) { ctx.globalAlpha = 0.6 + 0.3 * Math.sin(T * 6); R(hp.x - 2, hp.y - 2, hp.w + 4, 1, '#f5d584'); R(hp.x - 2, hp.y + hp.h + 1, hp.w + 4, 1, '#f5d584'); R(hp.x - 2, hp.y - 2, 1, hp.h + 4, '#f5d584'); R(hp.x + hp.w + 1, hp.y - 2, 1, hp.h + 4, '#f5d584'); ctx.globalAlpha = 1; }

  // names over the doors, the open one in gold, and how many things wait inside. They are written over the map as text of
  // the page (see villageLabels), so that they are sharp and never smaller than can be read; on the canvas only where
  // there is no page to write on.
  const marks = typeof villageMarks === 'function' ? villageMarks() : {};
  const ov = typeof document !== 'undefined' ? document.getElementById('vlabels') : null, sc = cv.clientWidth > 0 ? cv.clientWidth / VILLAGE.W : 1, tight = sc < 0.9 || (!!ov && typeof provTextW === 'function');      // (tight: the names must be kept short. In the letters of the map they always must: those are wider than the type of the page.)
  const arenaLabel = () => { const dg = daysToGames(), shutA = typeof arenaShut === 'function' && arenaShut(), d = dg + ' DAY' + (dg === 1 ? '' : 'S'); return games ? (tight ? 'ARENA: TODAY' : 'ARENA: GAMES TODAY') : tight ? (shutA ? 'ARENA SHUT: ' : 'ARENA: ') + d : 'ARENA' + (shutA ? ' SHUT' : '') + ': GAMES IN ' + d; };
  const labelOf = p => p.key === 'arena' && typeof daysToGames === 'function' ? arenaLabel() : p.name.toUpperCase();
  const say = !vil.hover ? '' : heard ? 'THE TALK OF THE TOWN: WHAT THESE TWO ARE SAYING TODAY' : hov === 'gate' ? (open ? 'THE EAST GATE: OUT INTO THE PROVINCE' : 'THE EAST GATE: BARRED UNTIL YOUR FIRST GAMES') : hg >= 0 && fountainFolk()[hg] ? (fountainFolk()[hg].owed ? `${fountainFolk()[hg].q.giver.name.toUpperCase()}, ${GIVERS[fountainFolk()[hg].q.giver.kind].what.toUpperCase()}, HAS COME TO PAY WHAT IS OWED  -  CLICK TO GO OVER` : `${fountainFolk()[hg].q.giver.name.toUpperCase()}, ${GIVERS[fountainFolk()[hg].q.giver.kind].what.toUpperCase()}, HAS WORK FOR YOU  -  CLICK TO HEAR IT`) : hov ? PLACE_INFO[hov].split(':')[0] + ': ' + (typeof villageStatus === 'function' ? villageStatus(hov) : PLACE_INFO[hov].split(': ')[1]) + (hov === ui.tab ? '  -  OPEN NOW' : '  -  CLICK TO WALK THERE') : (fountainFolk().length ? 'CLICK ANYONE WAITING BY THE FOUNTAIN TO HEAR THEM  -  ' : '') + 'W A S D TO WALK  -  CLICK A BUILDING TO WALK THERE';
  const rumour = heard ? (list => list.length ? list[(vilWord(heard.id) + G.day * 5) % list.length] : '')(typeof townRumours === 'function' ? townRumours() : []) : '';
  for (const p of PLACES) if (ui.wayTo === p.key && p.key !== ui.tab) {      // the steward's arrow
    const ay = p.dy - 20 + Math.round(Math.sin(T * 6) * 2);
    R(p.dx - 1, ay, 3, 6, '#f5d584'); R(p.dx - 3, ay + 6, 7, 1, '#f5d584'); R(p.dx - 2, ay + 7, 5, 1, '#f5d584'); R(p.dx - 1, ay + 8, 3, 1, '#f5d584'); R(p.dx, ay + 9, 1, 1, '#f5d584');
  }
  if (ov) villageLabels(ov, cv, sc, { labelOf, marks, games, open, say, gold: !!(hov || heard), rumour, at: heard ? { x: (heard.p.x + heard.q.x) / 2, top: Math.min(heard.p.y, heard.q.y) - 27, foot: Math.max(heard.p.y, heard.q.y) + 6 } : null });
  else {
    { const w = provTextW('GATE') + 6; R(590 - w - 1, 106, w, 8, 'rgba(24,16,10,.82)'); provText(ctx, 'GATE', 590 - w + 2, 107, open ? '#f5d584' : '#bcab90'); }
    for (const p of PLACES) {
      const label = labelOf(p), on = p.key === ui.tab, w = provTextW(label) + 6, lx = p.dx - Math.floor(w / 2), ly = Math.max(1, p.y - 8);
      R(lx, ly, w, 8, on ? '#f5d584' : 'rgba(24,16,10,.82)'); R(lx, ly + 7, w, 1, on ? '#b6832c' : '#000');
      provText(ctx, label, lx + 3, ly + 1, on ? '#2a1a0c' : p.key === 'arena' && games ? '#f5d584' : '#f2e6cc');
      if (marks[p.key]) { R(lx + w + 1, ly, 8, 8, marks[p.key] === '!' ? '#e8b545' : '#c23b2e'); provText(ctx, String(marks[p.key]), lx + w + 5 - Math.floor(provTextW(String(marks[p.key])) / 2), ly + 1, marks[p.key] === '!' ? '#2a1a0c' : '#fff'); }
    }
    if (say) { const w = provTextW(say) + 10, x0 = Math.round(295 - w / 2); R(x0, 178, w, 10, 'rgba(24,16,10,.88)'); provText(ctx, say, x0 + 5, 180, hov || heard ? '#f5d584' : '#f2e6cc'); }
  }
  if (typeof dayTurn === 'function') dayTurn(ctx, 590, 190);      // the night that goes over when a day is ended
}

// The words on the map of the town, written as text of the page over the canvas: the names over the doors with what
// waits inside, GATE, the line along the foot for what the mouse is on, and the slip that reads out what two townsfolk
// are saying. Sized with the map, but never below what can be read; rewritten only when something in them changes.
function villageLabels(ov, cv, sc, L) {
  const left = cv.offsetLeft + cv.clientLeft, top = cv.offsetTop + cv.clientTop, w = cv.clientWidth, h = cv.clientHeight, fs = Math.max(10, Math.round(6 * sc * 10) / 10), H = Math.round(fs * 1.2) + 3;
  const box = [left, top, w, h, fs].join();
  if (ov._box !== box) { ov._box = box; ov.style.left = left + 'px'; ov.style.top = top + 'px'; ov.style.width = w + 'px'; ov.style.height = h + 'px'; ov.style.fontSize = fs + 'px'; }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), px = v => Math.round(v * sc);
  // The names are in the letters of the map of the province (vilLetters), two dots of the page to a dot of a letter. Where
  // the map is shown small they would run into one another, so they are set out first (vilSetOut): each as near over its
  // own door as its neighbours leave room for. Only if there is no setting them out at all are they in the type of the
  // page, which is narrower.
  const can = typeof provTextW === 'function', wide = t => provTextW(t) * 2;
  const set = can ? vilSetOut(PLACES.map(p => { const t = L.labelOf(p), m = L.marks[p.key], ly = Math.max(1, p.y - 8); return { key: p.key, bw: wide(t) + 8 + (m ? wide(String(m)) + 7 : 0), cx: px(p.dx), top: Math.max(0, px(ly + 8) - H) }; }), w) : null;
  const cut = !!set, word = t => cut ? vilLetters(t) : esc(t);
  let html = '';
  for (const p of PLACES) {
    const on = p.key === ui.tab, ly = Math.max(1, p.y - 8), m = L.marks[p.key], at = set && set.find(q => q.key === p.key);
    html += '<span class="vl' + (cut ? ' cut' : '') + (on ? ' on' : p.key === 'arena' && L.games ? ' gold' : '') + '" style="' + (at ? 'transform:none;left:' + at.x0 + 'px;top:' + at.top : 'left:' + px(p.dx) + 'px;top:' + Math.max(0, px(ly + 8) - H)) + 'px">' + word(L.labelOf(p)) + (m ? '<i class="vm' + (m === '!' ? ' new' : '') + '">' + word(m) + '</i>' : '') + '</span>';
  }
  html += '<span class="vl gate' + (cut ? ' cut' : '') + (L.open ? ' gold' : ' dim') + '" style="top:' + px(106) + 'px">' + word('GATE') + '</span>';
  // the line along the foot: on one line if it will go on one, else broken where it says two things, and over three at most
  const fill = (t, max) => { const out = []; let line = '';
    for (const part of String(t).split('  -  ')) {
      if (line && wide(line + '  -  ' + part) <= max) { line += '  -  ' + part; continue; }
      if (line) out.push(line); line = '';
      for (const wd of part.split(' ')) { if (line && wide(line + ' ' + wd) > max) { out.push(line); line = wd; } else line += (line ? ' ' : '') + wd; }
    }
    if (line) out.push(line); return out; };
  const rows = (t, max) => { let out = fill(t, max); for (let m = max - 8; out.length > 1 && m > max / 2; m -= 8) { const even = fill(t, m); if (even.length > out.length) break; out = even; } return out; };      // (and of a length, as near as may be: not a full line and then one word)
  const lines = ls => ls.map(l => '<span class="ln">' + vilLetters(l) + '</span>').join('');
  const foot = L.say && can ? rows(L.say, w - 16) : null, footOk = !!foot && foot.length <= 3 && foot.every(l => wide(l) <= w - 16), footTop = h - 2 - (footOk ? 6 + foot.length * 14 - 4 : H);
  let under = false;      // (the slip has come down over the foot of the picture: the line there, which only says whose talk it is, gives way to it)
  // what two of the town are saying: a slip over their heads, or under their feet where there is no room above. It is
  // kept inside the picture, both ways.
  if (L.rumour && L.at) {
    const ls = can ? rows('"' + L.rumour + '"', Math.min(w - 8, Math.max(Math.round(w * 0.46), 340)) - 16) : null, ok = ls && ls.every(l => wide(l) <= w - 24);
    if (ok) { const bw = Math.max(wide('THE TALK OF THE TOWN'), ...ls.map(wide)) + 16, bh = 28 + ls.length * 10 + (ls.length - 1) * 4, above = px(L.at.top), below = h - px(L.at.foot), up = above >= bh + 4 || above >= below;
      const x = Math.round(Math.max(2, Math.min(w - bw - 2, L.at.x * sc - bw / 2))), y = up ? Math.max(1, above - 3 - bh) : Math.max(1, Math.min(px(L.at.foot) + 3, h - bh - 1));
      under = y + bh > footTop - 2;
      html += '<span class="vsay cut" style="left:' + x + 'px;top:' + y + 'px"><b>' + vilLetters('THE TALK OF THE TOWN') + '</b>' + lines(ls) + '</span>'; }
    else { const up = px(L.at.top) > h * 0.36, x = Math.max(24, Math.min(76, L.at.x / VILLAGE.W * 100));
      html += '<span class="vsay ' + (up ? 'up' : 'down') + '" style="left:' + x.toFixed(1) + '%;' + (up ? 'bottom:' + (h - px(L.at.top)) : 'top:' + px(L.at.foot)) + 'px"><b>THE TALK OF THE TOWN</b>&ldquo;' + esc(L.rumour) + '&rdquo;</span>'; }
  }
  if (L.say && !under) html += '<span class="vfoot' + (footOk ? ' cut' : '') + (L.gold ? ' gold' : '') + '">' + (footOk ? lines(foot) : esc(L.say)) + '</span>';
  if (ov._html !== html) { ov._html = html; ov.innerHTML = html; }
  if (ov.hidden) ov.hidden = false;
}

// Where each name goes, in the letters of the map, on a picture so wide (w): as near over its own door (cx: the middle
// of it) as may be, clear of the names beside it and inside the picture. A row of names with no room for them all sends
// its longest a line lower, over its own wall. What comes back is the list with the left edge (x0) and top of each; or
// nothing, if they cannot be set out even so.
function vilSetOut(list, w) {
  const GAP = 2, TALL = 16;
  for (let turn = 0; turn < 3; turn++) {
    const rows = []; list.slice().sort((a, b) => a.top - b.top).forEach(q => { const r = rows[rows.length - 1]; if (r && q.top - r[0].top < TALL) r.push(q); else rows.push([q]); });
    let long = null;
    for (const r of rows) {
      r.sort((a, b) => a.cx - b.cx);
      if (r.reduce((s, q) => s + q.bw, 0) + GAP * (r.length - 1) > w) { long = r.reduce((m, q) => q.bw > m.bw ? q : m, r[0]); long.top = Math.max(...r.map(q => q.top)) + TALL; break; }
      r.forEach(q => { q.x0 = Math.max(0, Math.min(w - q.bw, q.cx - q.bw / 2)); });
      for (let n = 0; n < 12; n++) for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], o = a.x0 + a.bw + GAP - b.x0; if (o > 0) { a.x0 -= o / 2; b.x0 += o / 2; } }      // two that would touch give way to one another equally
      for (let i = 0; i < r.length; i++) r[i].x0 = Math.max(i ? r[i - 1].x0 + r[i - 1].bw + GAP : 0, r[i].x0);
      for (let i = r.length - 1; i >= 0; i--) r[i].x0 = Math.min(i < r.length - 1 ? r[i + 1].x0 - r[i].bw - GAP : w - r[i].bw, r[i].x0);
    }
    if (!long) { list.forEach(q => { q.x0 = Math.round(q.x0); }); return list; }
  }
  return null;
}

// A word for the page in the letters of the map (LETTER, in province.js): a small drawing of it, each run of ink a
// stroke, in whatever colour the words round it are. Two dots of the page to a dot of a letter, so that it is sharp.
// Each word is drawn once and kept.
const VIL_WORDS = new Map();
function vilLetters(text) {
  text = String(text).toUpperCase(); let svg = VIL_WORDS.get(text); if (svg) return svg;
  const L = LETTER.small; let x = 0, d = '';
  for (const ch of text) { const r = letterOf(L, ch); for (let q = 0; q < r.length; q += 3) d += 'M' + (x + r[q]) + ' ' + r[q + 1] + 'h' + r[q + 2] + 'v1h-' + r[q + 2] + 'z'; x += r.wide + L.gap; }
  const wd = Math.max(1, x - L.gap);
  svg = '<svg class="pw" width="' + wd * 2 + '" height="' + L.h * 2 + '" viewBox="0 0 ' + wd + ' ' + L.h + '" shape-rendering="crispEdges"><path fill="currentColor" d="' + d + '"/></svg>';
  if (VIL_WORDS.size > 400) VIL_WORDS.clear();
  VIL_WORDS.set(text, svg); return svg;
}
// A number from a name, the same every time: which of the day's rumours a pair of talkers has got hold of.
const vilWord = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 9973; };

function villageFrame(ts) {
  const cv = document.getElementById('village');
  if (!cv || !G) { vil.raf = 0; return; }
  const arena = document.getElementById('arena');
  const wilds = document.getElementById('wilds');
  const ovl = document.getElementById('vlabels'); if (ovl && ((wilds && !wilds.hidden) || (arena && !arena.hidden)) && !ovl.hidden) ovl.hidden = true;      // its words are put away with it
  if (wilds && !wilds.hidden && !(arena && !arena.hidden)) { /* under the map of the province: not seen, so not painted */ }
  else if (ts - vil.last > 15 && !(arena && !arena.hidden)) {
    // held still (a setting, or the system's wish for less motion), the town is painted only while he is on his way somewhere, or the mouse is over it
    const k = vil.keys, busy = vil.dirty || cv._drawnW !== cv.width || vil.path || vil.enter || vil.outT > 0 || vil.hover || k.u || k.d || k.l || k.r || performance.now() - (vil.insideT || -1e9) < 1200;
    if (ui.still && !busy) { vil.prev = 0; vil.raf = requestAnimationFrame(villageFrame); return; }
    vil.dirty = false; cv._drawnW = cv.width;
    vil.last = ts; try { drawVillage(cv, ts / 1000); } catch (e) { console.error(e); vil.raf = 0; return; } }
  else if (arena && !arena.hidden) { villageStill(); vil.prev = 0; if (typeof SFX !== 'undefined') SFX.ambience(0, 0); }
  vil.raf = requestAnimationFrame(villageFrame);
}
function startVillage() {
  const cv = document.getElementById('village');
  if (!cv) return;
  if (!vil.x) villagePlace(ui.tab);
  if (!document.getElementById('vlabels') && cv.parentNode) { const ov = document.createElement('div'); ov.id = 'vlabels'; ov.setAttribute('aria-hidden', 'true'); cv.parentNode.insertBefore(ov, cv.nextSibling); }      // where its words are written (villageLabels)
  if (!cv._watched) {                         // where the mouse is over the map, for the gold line and the word about it
    cv._watched = true;
    cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); vil.hover = { x: (e.clientX - r.left) / r.width * VILLAGE.W, y: (e.clientY - r.top) / r.height * VILLAGE.H }; });
    cv.addEventListener('mouseleave', () => { vil.hover = null; });
  }
  vil.dirty = true;
  if (!vil.raf) vil.raf = requestAnimationFrame(villageFrame);
}
