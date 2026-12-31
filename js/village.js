'use strict';
// The village: a small town seen from above, and the way from one screen of the game to another.
// You walk the lanista about it with W A S D, or click a building and he walks there himself. Stepping onto a
// building's doorstep opens its screen. Drawn on the same 590x190 grid as the yard, at 2 canvas pixels per unit.
// Four of the game's places are not in the town at all: the arena, the temple, the record house and the tavern stand
// outside its walls, on the map of the province (OUT_PLACES in wilds.js; drawn in province.js). The way to them is out
// at the east gate; and while he is in one of them (vil.out) this map is not shown at all: the picture of the place has
// its room as well (renderTabs, in main.js).

const VIL_RAIN = { gy: 6, bottom: 186, drop: 110, dur: 0.16 };      // the rain on the town, which is seen from above: a drop is seen a little way over where it lands (sceneRain, yard.js)
const VILLAGE = { W: 590, H: 190, S: 2, CELL: 5, SPEED: 190 };
// Each place: its screen, its name on the map, and the ground it stands on (x, y, w, h). The door is in the
// middle of the bottom edge, and the doorstep a little below it.
const PLACES = [
  { key: 'facilities', name: $t('village.PLACES.name.household'),  x: 10,  y: 24,  w: 78,  h: 46, kind: 'villa' },
  { key: 'ludus',      name: $t('village.PLACES.name.ludus'),      x: 108, y: 22,  w: 98,  h: 48, kind: 'ludus' },
  { key: 'market',     name: $t('village.PLACES.name.market'),     x: 38,  y: 104, w: 98,  h: 44, kind: 'market' },
  { key: 'smith',      name: $t('village.PLACES.name.blacksmith'), x: 168, y: 102, w: 66,  h: 46, kind: 'forge' },
  { key: 'contracts',  name: $t('village.PLACES.name.contracts'),  x: 358, y: 102, w: 100, h: 46, kind: 'forum' },
];
PLACES.forEach(p => { p.dx = Math.round(p.x + p.w / 2); p.dy = p.y + p.h + 6; });
// The place of that name inside the walls. (A place outside them is not on this map: see isOut.)
const placeOf = key => PLACES.find(p => p.key === key) || PLACES[1];
const isOut = key => typeof outPlace === 'function' && !!outPlace(key);
// The east quarter, and the far end of the lower street: the houses of the town, where nobody has business with you.
// Each is the ground it stands on, how much of that is roof (r), and what kind of house it is: 0 a plain one, 1 one of
// two floors, 2 a shop with an awning over its counter, 3 a big house round a court. They are in the way, they throw
// their shade, their chimneys smoke and their windows are lit at night, as any building's are.
const VIL_HOUSES = [
  { x: 238, y: 30,  w: 46, h: 40, r: 24, kind: 1 }, { x: 292, y: 38,  w: 36, h: 32, r: 18, kind: 2, trade: 'bread' }, { x: 336, y: 32,  w: 20, h: 38, r: 22, kind: 0 },
  { x: 384, y: 24,  w: 66, h: 46, r: 30, kind: 3 }, { x: 492, y: 34,  w: 36, h: 36, r: 20, kind: 1 },
  { x: 488, y: 112, w: 30, h: 36, r: 20, kind: 2, trade: 'oil' }, { x: 544, y: 22,  w: 28, h: 34, r: 18, kind: 0 },
];
VIL_HOUSES.forEach(p => { p.dx = Math.round(p.x + p.w / 2); p.dy = p.y + p.h + 6; });
// The east gate stands in the middle of the east wall, between the two streets, and both streets turn in to meet before
// it: each runs straight as far as VIL_BEND[0], and from there slants across to the gate's own road, which begins at
// VIL_BEND[1]. streetY: how far down the map the middle of a street is at x (lower: the lower street).
const VIL_GATE = { x: 582, y: 121 }, VIL_BEND = [518, 554];
const streetY = (x, lower) => { const y0 = lower ? 160 : 83; return y0 + (VIL_GATE.y - y0) * clamp((x - VIL_BEND[0]) / (VIL_BEND[1] - VIL_BEND[0]), 0, 1); };
// Every door in the town that somebody might be going to: the places, and the houses. vilDoorBy: the nearest of them.
const VIL_DOORS = PLACES.concat(VIL_HOUSES);
const vilDoorBy = (x, y) => VIL_DOORS.reduce((a, p) => Math.hypot(p.dx - x, p.dy - y) < Math.hypot(a.dx - x, a.dy - y) ? p : a);
// Two cottages at the back of the east quarter, under the north wall; and where the school's stables stand on the
// map, once it has any.
const VIL_HUTS = [[214, 12], [360, 12]], VIL_STABLE = { x: 208, y: 55, w: 19, h: 15 };
// How great the town has grown, with the school's name: 0 a village, 1, 2, and 3 a city. More people in the streets, and from 2 the streets paved.
const townSize = () => typeof G === 'undefined' || !G || typeof tier !== 'function' ? 2 : clamp(tier(), 0, 3);
const TOWN_FOLK = [5, 7, 9, 12];
// The arena grows with the school's name, and the games with it: a pit dug in a field, a ring of timber, an
// amphitheatre of stone, the great arena, and at the last that arena hung with purple and gold for the Emperor's
// games. It stands outside the walls (province.js paints it); this says which of the five it is.
const arenaLevel = () => typeof G === 'undefined' || !G ? 3 : G.won || G.fame >= FINAL_FAME ? 4 : clamp(tier(), 0, 3);
// A greater arena has been raised: it is not finished in a day (see worksOn, in yard.js).
function arenaRaised() {
  if (typeof G === 'undefined' || !G) return;
  const L = arenaLevel();
  if (G.arenaWas !== undefined && L > G.arenaWas) (G.works = G.works || {}).arena = G.day;
  G.arenaWas = L;
}
// Things in the way that are not buildings: the fountain, trees, the well.
const VIL_TREES = [[98, 21], [477, 24], [580, 52], [6, 102], [140, 120], [248, 108], [342, 108], [480, 126], [574, 86], [20, 168], [300, 182], [440, 180], [150, 182], [560, 180], [370, 62], [458, 44], [530, 124], [578, 162]];
const VIL_BENCHES = [[262, 138], [322, 138], [262, 104], [322, 104]];      // the benches of the square: the left end of each, and its top
const VIL_BLOCKS = [{ x: 286, y: 112, w: 20, h: 16 }, { x: 126, y: 176, w: 8, h: 6 }, { x: 366, y: 173, w: 30, h: 9 }, { x: 572, y: 100, w: 18, h: 10 }, { x: 572, y: 131, w: 18, h: 10 }].concat(VIL_TREES.map(([x, y]) => ({ x: x - 1, y: y - 2, w: 3, h: 3 })));      // a tree stops you at its trunk, not its shade

const vil = {
  x: 0, y: 0, face: 'down', walk: 0, moving: false, at: null,      // the lanista, and whose doorstep he stands on
  out: null, bound: null,                                          // the place outside the walls he is in; and where he has been sent that is not to be had in one walk (see villageWalkTo)
  path: null, then: null, keys: {}, npcs: [], raf: 0, last: 0, prev: 0, layer: null, grid: null,
  hover: null, puffs: [], puffT: 0, flock: 0,          // where the mouse is over the map; dust from his feet; when the pigeons last took fright
};
// What each place is, said when the mouse rests on it.
const PLACE_INFO = {
  facilities: $t('village.PLACE_INFO.facilities.your_house_staff_rations_and_the'), ludus: $t('village.PLACE_INFO.ludus.your_school_the_men_their'), arena: $t('village.PLACE_INFO.arena.the_arena_bouts_on_games_weeks'),
  patrons: $t('village.PLACE_INFO.patrons.the_temple_the_patrons_whose'), chronicle: $t('village.PLACE_INFO.chronicle.the_record_house_the_chronicle'), market: $t('village.PLACE_INFO.market.the_market_fighters_for_sale'),
  smith: $t('village.PLACE_INFO.smith.the_blacksmith_weapons_and'), contracts: $t('village.PLACE_INFO.contracts.the_forum_paid_work_for_your_men'), rivals: $t('village.PLACE_INFO.rivals.the_tavern_the_rival_houses_dice'),
};      // (of all nine: the four outside the walls say theirs on the map of the province)

// ---------- the ground: where a man can walk, and how to get somewhere ----------

function vilGrid() {
  if (vil.grid) return vil.grid;
  const C = VILLAGE.CELL, w = Math.ceil(VILLAGE.W / C), h = Math.ceil(VILLAGE.H / C), g = new Uint8Array(w * h);
  const block = r => { for (let cy = Math.floor(r.y / C); cy <= Math.floor((r.y + r.h - 1) / C); cy++) for (let cx = Math.floor(r.x / C); cx <= Math.floor((r.x + r.w - 1) / C); cx++) if (cx >= 0 && cy >= 0 && cx < w && cy < h) g[cy * w + cx] = 1; };
  VIL_DOORS.forEach(block);
  VIL_BLOCKS.forEach(block);
  VIL_HUTS.forEach(([hx, hy]) => block({ x: hx, y: hy, w: 18, h: 17 }));                                                                                   // the cottages under the north wall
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

// Puts him on a doorstep without the walk: at the start, after loading, when the steward is summoned. A place outside
// the walls has no doorstep on this map: he is simply in it.
function villagePlace(key) {
  vil.path = null; vil.then = null; vil.bound = null; vil.face = 'down'; vil.moving = false; vil.enter = null; vil.outT = 0; vil.leaving = null;
  if (isOut(key)) { vil.out = key; vil.at = null; vil.inside = key; vil.insideT = performance.now(); return; }
  const p = placeOf(key);
  vil.out = null; vil.x = p.dx; vil.y = p.dy; vil.at = p.key;
  vil.inside = INDOORS.includes(p.key) ? p.key : null; if (vil.inside) vil.insideT = performance.now();      // put there, he is put indoors where there is an indoors
}
// Sends him to a door on his own feet. `then` runs when he gets there.
// Where those who have come with work stand in the square, and where the lanista stops to hear each of them.
const GIVER_AT = [[276, 138], [316, 140], [296, 146]], GIVER_STAND = [[286, 141], [306, 143], [296, 153]];
const giverOf = key => typeof key === 'string' && key.startsWith('giver') ? +key.slice(5) : -1;
// Read the end of the walk itself, so a new click or steering by hand changes both the label and the guide.
function villageDestination() {
  if (vil.bound) return vil.bound.key;
  if (vil.enter) return vil.enter.key;
  const end = vil.path && vil.path[vil.path.length - 1];
  if (!end) return null;
  if (end.x === VIL_GATE.x && end.y === VIL_GATE.y) return 'gate';
  const p = PLACES.find(p => p.dx === end.x && p.dy === end.y);
  if (p) return p.key;
  const i = GIVER_STAND.findIndex(([x, y]) => x === end.x && y === end.y);
  return i < 0 ? null : 'giver' + i;
}
// Not everywhere is to be had in one walk. A place outside the walls is reached by the east gate and the ground beyond
// it; and from such a place, anywhere in the town is reached by that ground and the gate. He is sent the first part of
// the way, and where he is bound in the end is kept (vil.bound: its key, and what to do there): the gate reads it when
// he goes out by it (villageGate, in main.js), the map of the province when he is on it (provBound, in province.js),
// and the gate again when he comes home (provHome). Steered by hand anywhere on the way, he is his own man again.
function villageWalkTo(key, then) {
  if (typeof G !== 'undefined' && G && G.field) { if (typeof provBound === 'function') provBound(key, then); return; }      // out on the map of the province: the column is sent
  if (vil.out) {                                // in a place outside the walls
    if (key === vil.out) { vil.bound = null; if (vil.leaving) vil.leaving = null; if (then) then(); return; }      // sent to where he is: he stays (and is called back from its door)
    vil.bound = { key, then: then || null };    // sent anywhere else: to its door first, in its picture (villageStep), and then out
    return;
  }
  if (isOut(key)) { vil.bound = { key, then: then || null }; vil.then = null; vil.path = vilPath(vil.x, vil.y, VIL_GATE.x, VIL_GATE.y); return; }      // from the town to a place outside it: to the gate
  vil.bound = null;
  if (giverOf(key) >= 0) {
    const i = giverOf(key), [sx, sy] = GIVER_STAND[i], talk = () => { vil.face = i === 2 ? 'up' : i === 1 ? 'right' : 'left'; if (typeof villageTalk === 'function') villageTalk(i); };
    if (Math.hypot(vil.x - sx, vil.y - sy) < 8) { vil.then = null; talk(); return; }
    vil.then = talk; vil.path = vilPath(vil.x, vil.y, sx, sy) || vilPath(vil.x, vil.y, 296, 142);
    return;
  }
  if (key === 'gate') { vil.then = null; vil.path = vilPath(vil.x, vil.y, VIL_GATE.x, VIL_GATE.y); return; }
  if (key === 'street') {                       // out of the place he is in, and a few paces from its door: the map of the town is shown once he is out (sceneFit, in main.js)
    vil.then = null; if (!vil.inside && !vil.enter) return;
    vil.path = vilPath(vil.x, vil.y, vil.x, vil.y + 9) || vilPath(vil.x, vil.y, vil.x - 12, vil.y + 4) || vilPath(vil.x, vil.y, vil.x + 12, vil.y + 4);
    if (!vil.path) villageOut();
    return; }
  if (key === 'fountain') { vil.then = () => { if (typeof villageTalk === 'function') villageTalk(); }; if (Math.hypot(vil.x - 296, vil.y - 142) < 8) { const f = vil.then; vil.then = null; f(); return; } vil.path = vilPath(vil.x, vil.y, 296, 142); return; }
  const p = placeOf(key);
  vil.then = then || null;
  if (vil.at === p.key && Math.hypot(vil.x - p.dx, vil.y - p.dy) < 7) { vil.path = null; if (INDOORS.includes(p.key) && !vil.inside && !vil.enter) vil.enter = { key: p.key, t: 0 };      // stood on the step outside: he goes in
    const f = vil.then; vil.then = null; if (f) f(); return; }
  if (vil.at === p.key) vil.at = null;      // sent to the door he has just come out at, from a pace or two off it: he goes in again when he reaches it
  vil.path = vilPath(vil.x, vil.y, p.dx, p.dy);
}
// Which building a click landed on ('gate' for the way out of town).
function villageAt(x, y) {
  if (x > 566 && y > VIL_GATE.y - 25 && y < VIL_GATE.y + 19) return 'gate';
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
// The way he has been sent, in arrows on the ground: one at every so many turns of it (every), counted from its end so
// that they stand still while he walks it, each pointing on to the next turn and each with a dark edge under it to be
// seen on snow. u: the size of a dot of an arrow (1, but more on the map of the whole province).
function wayArrows(R, path, every, u) {
  u = u || 1;
  for (let i = path.length - 1 - every; i >= 0; i -= every) {
    const a = path[i], b = path[i + 1], x = Math.round(a.x), y = Math.round(a.y);
    wayArrow(R, x, y + Math.ceil(u / 2), b.x - a.x, b.y - a.y, 'rgba(40,26,12,.55)', u); wayArrow(R, x, y, b.x - a.x, b.y - a.y, 'rgba(245,213,132,.95)', u);
  }
}
// One arrow: a shaft and a head, pointing whichever of eight ways is nearest to (dx, dy).
function wayArrow(R, x, y, dx, dy, col, u) {
  const o = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)), ux = Math.round(Math.cos(o * Math.PI / 4)), uy = Math.round(Math.sin(o * Math.PI / 4)), P = (a, b) => R(x + a * u, y + b * u, u, u, col);
  if (ux && uy) { for (let s = -2; s <= 0; s++) P(ux * s, uy * s); for (let t = -1; t <= 1; t++) P(ux * t, uy); P(ux, 0); P(ux, -uy); }
  else { const vx = -uy, vy = ux; for (let s = -2; s < 0; s++) P(ux * s, uy * s); for (let a = 0; a <= 2; a++) for (let b = a - 2; b <= 2 - a; b++) P(ux * a + vx * b, uy * a + vy * b); }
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
// In a place outside the walls (vil.out). Sent anywhere else, he is seen to its door in its picture as he is from a place
// in the town, and then he is out on the ground before it, on the map of the province, with the way he was sent before
// him (villageLeft, in main.js). Steered with the keys he is out at once, and the same keys march him on.
function outStep(dt, frozen, steer) {
  if (frozen) return;
  if (steer) { vil.bound = null; vil.leaving = null; vil.held = false; if (typeof villageLeft === 'function') villageLeft(); return; }
  if (!vil.bound) { vil.leaving = null; return; }
  if (!vil.leaving) { if (sceneShown()) { vil.leaving = { key: vil.out, t: 0 }; vil.sceneT = performance.now(); } else { if (typeof villageLeft === 'function') villageLeft(); return; } }
  const Lv = vil.leaving; Lv.t += dt;
  if (Lv.out || Lv.t > (Lv.need !== undefined ? Lv.need + 0.5 : DOOR_LEAVE) || (Lv.t > 0.2 && performance.now() - (vil.sceneT || 0) > 250)) { vil.leaving = null; if (typeof villageLeft === 'function') villageLeft(); }
}
// Is the picture of the place on the screen and moving, so that he can be seen to its door?
function sceneShown() { if (typeof document === 'undefined') return false; const cv = document.getElementById('yard'); return !!cv && cv.offsetWidth > 0; }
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
  if (vil.out) { outStep(dt, frozen, steer); vil.moving = false; vil.idleT = 0; townStep(dt); return; }      // he is not in the town at all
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
    vil.path = null; vil.then = null; vil.bound = null;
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
  if (vil.x > 578 && vil.y > VIL_GATE.y - 11 && vil.y < VIL_GATE.y + 11) { if (!vil.gated) { vil.gated = true; vil.path = null; villageStill(); if (typeof villageGate === 'function') villageGate(); } }
  else if (vil.x < 570) vil.gated = false;
  townStep(dt);
}
// ---------- the steward ----------

// While he shows the school's new master round (the tour: TUTORIAL, in main.js) the steward is a man in the town like any
// other. He comes out at the door of the Household and walks up to the lanista; after that he walks ahead to the door
// of whatever he means to show next, and waits beside it, a step to the left of the doorstep. vil.stew: where he is,
// the door he waits at or is bound for (key), and the way there (path). Dismissed, he walks home and goes in (home).
// What he says is written at his head by the page (tutorPlace, in main.js).
const STEW = { SPEED: 120, tunic: '#2f6f73', hair: '#cfcfcf', skin: '#d9a57c' };
const stewSpot = key => key === 'gate' ? { x: VIL_GATE.x - 24, y: VIL_GATE.y + 4 } : (p => ({ x: p.dx - 12, y: p.dy + 2 }))(placeOf(key));
// Sends him to wait by that door ('gate': the east gate). Not yet in the town, he comes out at his own door and walks
// from there; or he is simply put where he is wanted (put), as when a game is opened in the middle of the tour.
function stewardTo(key, put) {
  const to = stewSpot(key), h = placeOf('facilities');
  if (!vil.stew) vil.stew = { x: put ? to.x : h.dx, y: put ? to.y : h.dy, face: 'down', walk: 0, moving: false, key: null, path: null, wait: 0, home: false };
  const s = vil.stew;
  if (s.key === key && !s.home) return;
  s.wait = s.key && !s.home ? 0.7 : 0;      // he says where he is going, and then sets off
  s.key = key; s.home = false; s.path = Math.hypot(s.x - to.x, s.y - to.y) < 1 ? null : vilPath(s.x, s.y, to.x, to.y);
}
function stewardHome() { const s = vil.stew, h = placeOf('facilities'); if (!s || s.home) return; s.home = true; s.wait = 0; s.path = vilPath(s.x, s.y, h.dx, h.dy); }
function stewardStep(dt) {
  const s = vil.stew; if (!s) return;
  s.moving = false;
  if (s.wait > 0) { s.wait -= dt; return; }
  if (!s.path) return;
  s.moving = true; s.walk += dt * 13;
  if (followPath(s, dt, STEW.SPEED)) { s.path = null; s.moving = false; s.face = 'down'; if (s.home) vil.stew = null; }
}

// The town goes on, whether he is in it or not.
function townStep(dt) {
  stewardStep(dt);
  // townsfolk, going from door to door about their own business
  if (!vil.npcs.length) {
    const tunics = ['#8a4a3a', '#4a6a8a', '#7a7a3a', '#6a4a7a', '#3f7a5a', '#a8763a', '#8a8a8a', '#b06a8a', '#5a8a9a'];
    for (let i = 0; i < 12; i++) { const p = VIL_DOORS[(i * 4 + 2) % VIL_DOORS.length]; vil.npcs.push({ x: p.dx + (i % 3) * 6 - 6, y: p.dy + 6 + (i % 2) * 4, face: 'down', walk: i, wait: 1 + i * 0.9, path: null, tunic: tunics[i % 9], long: i % 5 === 1, beard: i % 5 === 2, apron: i % 6 === 3, hair: i % 2 ? '#2a1c14' : '#6a4a2a', skin: ['#d9a57c', '#c9966c', '#8a5a3a', '#e3b48f'][i % 4] }); }
  }
  for (const [i, n] of vil.npcs.entries()) {
    // By night all but two of them are indoors. At dusk (vil.dusk, as the map was last painted) each of the others makes for
    // the nearest door and goes in at it, and in the morning he comes out of it: nobody is lost in the middle of a street.
    // (When the map is come back to with the night already deep, vil.deep, they are in.)
    if (i >= 2 && vil.dusk && !n.home) { const p = vilDoorBy(n.x, n.y); n.home = true; if (vil.deep) { n.path = null; n.moving = false; n.x = p.dx; n.y = p.dy + 5; n.in = true; } else n.path = vilPath(n.x, n.y, p.dx, p.dy + 5); }
    if (n.home && !vil.dusk) { n.home = n.in = false; n.wait = 0.5 + Math.random() * 6; }
    if (n.in) continue;
    if (n.path) { n.moving = true; n.walk += dt * 8; if (followPath(n, dt, 38)) { n.path = null; n.moving = false; n.wait = 2 + Math.random() * 7; if (n.home) n.in = true; } continue; }
    if (n.home) { n.in = true; continue; }
    n.wait -= dt;
    if (n.wait <= 0) {
      // most errands are to a door; some are only to the square, to sit or to talk (and one who stops at a bench stops
      // before it, where he can sit, and not in the middle of it with the seat across his shins)
      const spot = () => { const x = 262 + Math.round(Math.random() * 70), y = 132 + Math.round(Math.random() * 14), b = VIL_BENCHES.find(([bx, by]) => x > bx - 4 && x < bx + 16 && y > by + 1 && y < by + 6); return [x, b ? b[1] + 6 : y]; };
      const sq = Math.random() < 0.3, p = VIL_DOORS[Math.floor(Math.random() * VIL_DOORS.length)];
      n.path = sq ? vilPath(n.x, n.y, ...spot()) : vilPath(n.x, n.y, p.dx + Math.round(Math.random() * 16 - 8), p.dy + 5 + Math.round(Math.random() * 6));
    }
  }
  // the pigeons in the square take fright when anyone walks through them
  if (!vil.out && Math.abs(vil.x - 296) < 34 && Math.abs(vil.y - 132) < 20 && vil.moving) vil.flock = 2.6;
  vil.flock = Math.max(0, vil.flock - dt);
}

// At street scale the same stride has a single dot for a knee. The child beside
// the bench holds out a hand and stays put until the family heads indoors.
function vilChild(ctx, X, Y, face, walk, tunic, held) {
  const side = face === 'left' || face === 'right', { near, far, up, tied } = childStride(held ? null : walk, tunic);
  const skin = '#d9a57c', hair = '#482818', dark = hexShade(tunic, 0.65), light = hexShade(tunic, 1.24);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X) + (face === 'left' ? 1 - x - w : x), Math.round(Y) + y, w, h); };
  const P = (x, y, w, h, c) => R(x, y - up, w, h, c);
  R(-2, -1, 5, 1, 'rgba(0,0,0,' + (vilDim * (up ? 0.13 : 0.25)).toFixed(3) + ')');
  for (const pose of [far, near]) {
    const [k, , f, sole] = pose, foot = held || !side ? (pose === far ? -1 : 1) : Math.floor(f / 2);
    const knee = held || !side ? foot : Math.floor(k / 2), y = held ? -1 : Math.floor(sole / 2) - up, c = pose === far ? '#a36947' : skin;
    R(knee, -4 - up, 1, 2 + up, c); R(Math.min(knee, foot), -3, Math.abs(knee - foot) + 1, 1, c);
    if (y === -1) R(foot, -2, 1, 1, c);
    R(foot, y, side ? 2 : 1, 1, '#542e20');
  }
  P(-2, -7, 5, 4, tunic); P(-2, -7, 1, 4, dark); P(1, -7, 1, 4, light); P(-2, -5, 5, 1, '#f0c16d');
  const swing = held ? 0 : Math.round(near[5] / 3);
  if (side) {
    P(0, -7, 1, 1, light); P(swing, -6, 1, 1, dark); P(swing * 2, -6, 1, 1, skin);
    if (swing) P(swing * 3, swing > 0 ? -7 : -6, 1, 2, skin);
    if (held) P(1, -7, 3, 1, skin);
  } else {
    P(-2, -6 - swing, 1, 2, skin); P(2, -6 + swing, 1, 2, skin);
  }
  P(-1, -10, 3, 3, skin); P(-1, -11, 3, 1, hair); P(-1, -11, 1, 1, '#805335');
  if (face === 'up') P(-1, -10, 3, 2, hair);
  else if (side) {
    P(-2, -10, 2, 1, hair); P(-2, -9, 1, 1, hair);
    if (tied) { P(-3, -10, 1, 2, hair); P(-2, -10, 1, 1, '#efbf5a'); }
    P(1, -9, 1, 1, '#1c1310'); P(2, -8, 1, 1, skin);
  } else { P(-1, -9, 1, 1, '#1c1310'); P(1, -9, 1, 1, '#1c1310'); }
}

// At the scale of the street a fold is one dot wide. Keep the school colours above and below
// the belt, the light on one sleeve and the hand on the same side as the load it carries.
function vilTownTunic(B, o, ph, skin) {
  const t = o.tunic, dark = hexShade(t, 0.66), light = hexShade(t, 1.23), d = o.face === 'left' ? -1 : 1, back = o.face === 'up';
  B(-3, -10, 7, 6, t); B(-3, -10, 1, 6, dark); B(-1, -6, 1, 2, dark); B(2, -10, 1, 6, light);
  for (const s of [-1, 1]) {
    if (o.handOut === s) continue;      // the working arm is laid on with the tool it holds
    if (o.runStep >= 0) {
      const high = ph === 0 || ph === 3 ? -d : d, hand = s === high ? -10 : -8;
      B(s * 4, -9, 1, 2, s < 0 ? dark : light);
      B(s > 0 ? 4 : -5, -7, 2, 1, skin); B(s > 0 ? 5 : -6, hand, 2, s === high ? 4 : 3, skin);
      continue;
    }
    const swing = s === d && o.carry ? -1 : ph === 0 ? s : ph === 2 ? -s : 0;
    B(s * 4, -9, 1, 2, s < 0 ? dark : light); B(s * 4, -7 + swing, 1, 2, skin);
  }
  if (o.apron && !back) { B(-1, -10, 3, 5, '#854528'); B(-2, -7, 5, 3, '#ad693e'); B(-1, -6, 2, 1, '#d49058'); }
  if (o.guard) { B(-2, -10, 5, 4, '#656776'); B(-2, -9, 5, 1, '#c0c4bf'); B(1, -8, 2, 1, '#999eaa'); }
  B(-3, -7, 7, 1, '#633722'); if (!back) B(0, -7, 1, 1, '#f1bd52');
  if (o.stripe) {
    for (let i = 0; i < 4; i++) B(d > 0 ? 2 - i : i - 3, i - 10, 2, 1, o.stripe);
    B(-3, -5, 7, 1, o.stripe); B(d * 2, -10, 1, 1, '#ffcf61');
  }
  if (o.long) { B(-3, -5, 7, 2, t); B(-3, -4, 7, 1, dark); B(1, -5, 1, 1, light); }
}

// The same hand holds a purchase on the walk home, a tablet by the forum or a purse at the fountain.
function vilTownLoad(P, carry) {
  switch (carry) {
    case 'tablet':
      P(2, -10, 4, 5, '#683921'); P(3, -9, 3, 3, '#efe3c4'); P(3, -8, 2, 1, '#bb8152'); break;
    case 'basket':
      P(3, -9, 3, 3, '#b08a4a'); P(3, -10, 3, 1, '#f3c669'); P(3, -8, 3, 1, '#7a4826'); P(3, -11, 2, 1, '#c23b2e'); P(5, -11, 1, 1, '#749637'); break;
    case 'jar':
      P(3, -10, 3, 4, '#b5653a'); P(4, -12, 1, 2, '#994525'); P(3, -12, 3, 1, '#713719'); P(4, -10, 1, 2, '#ffad66'); P(3, -7, 3, 1, '#8a4326'); break;
    case 'roll':
      P(4, -11, 2, 5, '#f1ead8'); P(5, -11, 1, 5, '#c8a977'); P(4, -9, 2, 1, '#a12822'); break;
    case 'purse':
      P(3, -9, 3, 3, '#8a572a'); P(4, -10, 1, 5, '#b87c32'); P(3, -11, 3, 1, '#e8b545'); P(4, -8, 1, 1, '#ffe182'); break;
    case 'crook':
      P(5, -15, 1, 14, '#653b22'); P(3, -16, 3, 1, '#ad773b'); P(3, -15, 1, 1, '#653b22'); break;
  }
}

function vilTownDress(B, o, hair, skin) {
  const d = o.face === 'left' ? -1 : 1, back = o.face === 'up', side = o.face === 'left' || o.face === 'right';
  const P = (x, y, w, h, c) => B(d > 0 ? x : 1 - x - w, y, w, h, c);
  if (side) P(3, -11, 1, 1, skin);
  if (!o.hood) {
    P(-2, -14, 1, 2, hair); P(-1, -15, 2, 1, hexShade(hair, 1.25));
    if (o.long && side) P(-3, -15, 2, 2, hair);
    if (!side && !back) P(2, -14, 1, 2, hair);
  } else {
    const fold = hexShade(o.hood, 0.68), rim = hexShade(o.hood, 1.27);
    P(-2, -16, 4, 1, rim); P(-3, -15, 1, 6, fold); P(-2, -11, 1, 3, o.hood);
    if (back) { P(-2, -12, 5, 2, fold); P(-1, -10, 3, 1, fold); }
    else P(1, -10, 1, 1, '#e3b04a');
  }
  if (o.beard && !back) { P(side ? -1 : -2, -11, side ? 4 : 5, 1, hair); P(side ? 0 : -1, -10, 3, 1, hexShade(hair, 0.78)); }
  if (o.laurel) {
    for (const x of [-3, 1]) { P(x, -15, 3, 1, '#ae701e'); P(x + 1, -16, 1, 2, '#ffda61'); }
    P(-1, -14, 3, 1, '#e3b04a'); P(0, -14, 1, 1, '#fff5a0');
  }
  if (o.guard) {
    P(-2, -16, 5, 2, '#83909c'); P(-1, -16, 3, 1, '#e1e4dc'); P(-3, -14, 7, 1, '#43414b'); P(0, -14, 4, 1, '#e8b545');
    // The province shrinks a man by a quarter. Leave his eye clear
    // of the cheek guard there. His marching shield goes on with his spear.
    const march = o.guard === 'road';
    P(march && !side ? -3 : -2, -13, 1, 3, '#8b9bad'); if (!side) P(2, -13, 1, 3, '#8b9bad');
    if (!march) {
      P(-4, -9, 4, 6, '#62201a'); P(-3, -9, 2, 6, '#c53c28'); P(-4, -7, 4, 1, '#e8b545'); P(-3, -7, 2, 2, '#9a673a'); P(-3, -7, 1, 1, '#ffda82');
    }
  }
  if (o.carry) { vilTownLoad(P, o.carry); P(3, -7, 2, 1, skin); }
}

// A visitor keeps his own dress when he comes back with the money.
const VIL_GIVER_DRESS = {
  shepherd: { beard: true, carry: 'crook' }, widow: { long: true, hood: '#403446' }, merchant: { stripe: '#edba53', beard: true },
  hunter: { beard: true, hood: '#485432' }, priest: { stripe: '#a43422' }, veteran: { beard: true, stripe: '#e2b462' },
  clerk: { carry: 'tablet' }, scholar: { beard: true, carry: 'roll' }, physician: { carry: 'jar', stripe: '#447876' }, noble: { stripe: '#773473' },
};

// ---------- drawing ----------

// A runner lands, passes over the planted foot, pushes off, then has
// both feet clear of the ground. The other leg is half a stride ahead.
// Each row gives the knee and the sandal in profile. Seen end on,
// only the height of the sandal changes.
const VIL_RUN = [
  [1, -3, 2, -1], [-1, -3, -1, -1], [-2, -3, -4, -1], [-3, -4, -6, -3],
  [-3, -3, -6, -3], [-2, -3, -5, -3], [1, -4, -1, -3], [2, -4, 2, -3],
];
function vilRunLegs(R, side, d, step, skin) {
  const sandal = '#522d1c', dim = hexShade(skin, 0.72);
  const P = (x, y, w, h, c) => R(d > 0 ? x : 1 - x - w, y, w, h, c);
  for (const far of [true, false]) {
    const [k, y, foot, sole] = VIL_RUN[(step + (far ? 4 : 0)) & 7], c = far ? dim : skin;
    if (side) {
      P(k, -5, 2, y + 5, c);
      P(Math.min(k, foot), y, Math.abs(k - foot) + 2, 1, c);
      if (sole > y + 1) P(foot, y + 1, 2, sole - y - 1, c);
      P(foot, sole, 3, 1, sandal);
    } else {
      const x = far ? -3 : 1;
      P(x, -5, 2, sole + 5, c); P(x, sole, 2, 1, sandal);
    }
  }
}

// A step is four moments, not two: a foot forward and the other lifted behind it, the feet passing under him (and he
// rises a little as they do), then the other foot forward, and the feet passing again. Seen from the side his legs
// part and close; from in front or behind they lift by turns. Standing, he is still, but he blinks (given the time, t).
// o.light: the light on him, as on a man in a fight (sprLight, in combat.js): an edge of it down the side it comes
// from. What he is made of is set down as he is drawn, so that it can be found where he ends. o.lightOnly: nothing
// of him but that light, for whoever lays it on after the rest of the picture (the town after dark: drawVillage).
// How dark a shadow lies at a man's feet on the maps, of what it is in full sun: less as cloud fills the sky, little
// under a closed one, and after dark only what the moon gives (vilDim: set at each frame by whichever map is drawing,
// the town's or the province's).
let vilDim = 1;
const vilDimOf = (sky, wx) => { const over = Math.min(1, (wx && wx.over) || 0); return (sky.sun ? 1 - over * 0.75 : 0.45 * (1 - over * 0.6)) * (sky.up === undefined ? 1 : sky.up); };      // (and less of one as the sun, or the moon, goes down behind the land: yardSky)
function vilPerson(ctx, X, Y, o) {
  const rec = !!o.light && typeof sprPut === 'function' && typeof sprLight === 'function', only = rec && !!o.lightOnly;
  if (rec) _spr.n = 0;
  const put = (x, y, w, h, c) => { const px = Math.round(X + x), py = Math.round(Y + y); if (rec) sprPut(px, py, w, h, c, 1); if (only) return; ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
  const R = (x, y, w, h, c) => { if (c[3] === 'a' && c[0] === 'r') { if (!only) { ctx.fillStyle = c; ctx.fillRect(Math.round(X + x), Math.round(Y + y), w, h); } return; } put(x, y, w, h, c); };      // (his shadow is no part of him)
  const f = o.face, skin = o.skin || '#d9a57c', hair = o.hair || '#3a2a1c', t = o.tunic, side = f === 'left' || f === 'right', d = f === 'left' ? -1 : 1;
  const ph = o.runStep >= 0 ? o.runStep >> 1 : o.moving ? Math.floor((((o.walk % 6.2832) + 6.2832) % 6.2832) / 1.5708) & 3 : -1, up = ph === 1 || ph === 3 ? 1 : 0;      // which moment of the step; and whether he is risen
  // A field hand bends at the knees and leans into the cut. His feet stay on the row.
  const stoop = o.stoop || 0;
  const B = (x, y, w, h, c) => R(x + (stoop && y < -10 ? d : 0), y - up + stoop, w, h, c);
  R(-3, -1, 7, 2, vilDim >= 1 ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,' + (0.28 * vilDim).toFixed(3) + ')');
  const leg = (x, y, h) => { R(x, y, 2, h, skin); if (o.town) R(x, y + h - 1, 2, 1, '#522d1c'); };
  if (o.runStep >= 0) vilRunLegs(R, side, d, o.runStep, skin);
  else if (ph < 0 || up) { leg(-2, -4 - up, 3 + up); leg(1, -4 - up, 3 + up); }                // legs: standing, or passing under him
  else if (side) { const lead = ph === 0 ? d : -d; leg(lead > 0 ? 2 : -3, -4, 3); leg(lead > 0 ? -3 : 2, -5, 3); }      // one forward and planted, the other back and lifted
  else { leg(-2, ph === 0 ? -5 : -4, 3); leg(1, ph === 2 ? -5 : -4, 3); }                 // lifted by turns
  if (o.town) vilTownTunic(B, o, ph, skin);
  else {
    const tD = shade(t, 0.72);
    B(-3, -10, 7, 6, t); B(-3, -10, 1, 6, tD); B(3, -10, 1, 6, tD);                                       // body
    if (o.stripe) { B(f === 'left' ? -1 : 1, -10, 1, 6, o.stripe); }
    else B(-3, -6, 7, 1, tD);
    if (side) B(f === 'left' ? -4 : 4, -9 + (ph === 0 ? 1 : 0), 1, 3, skin); else { B(-4, -9 + (ph === 0 ? 1 : 0), 1, 3, skin); B(4, -9 + (ph === 2 ? 1 : 0), 1, 3, skin); }   // arms, swinging
  }
  B(-2, -14, 5, 4, skin); B(-2, -15, 5, 2, hair);                                                       // head
  const blink = o.t !== undefined && !o.moving && Math.sin(o.t * 0.83 + X * 0.37 + Y * 0.11) > 0.992;
  if (f === 'up') B(-2, -14, 5, 3, hair);
  else if (f === 'down') { if (!blink) { B(-1, -12, 1, 1, '#1c1310'); B(1, -12, 1, 1, '#1c1310'); } }
  else { if (!blink) B(f === 'left' ? -2 : 2, -12, 1, 1, '#1c1310'); B(f === 'left' ? 2 : -2, -14, 1, 3, hair); }
  if (o.long) {                                                                                         // a woman's hair, worn long: down her back, or to her shoulders either side of her face
    if (f === 'up') B(-2, -14, 5, 7, hair); else if (f === 'down') { B(-3, -14, 1, 6, hair); B(3, -14, 1, 6, hair); } else B(f === 'left' ? 2 : -3, -14, 2, 7, hair);
  }
  if (o.laurel && !o.town) { B(-2, -15, 5, 1, '#e3b04a'); }
  if (o.hood) {                                                                                         // a hood up against the weather, and the cloak's edge on the shoulders
    B(-3, -16, 7, 2, o.hood); B(-3, -14, 1, 3, o.hood); B(3, -14, 1, 3, o.hood); B(-3, -10, 7, 1, o.hood);
    if (f === 'up') B(-2, -14, 5, 4, o.hood); else if (f === 'left') B(1, -14, 2, 3, o.hood); else if (f === 'right') B(-2, -14, 2, 3, o.hood);
  }
  if (o.town) vilTownDress(B, o, hair, skin);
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

// A round walked there and back: along the line of points P, a halt at the far end of it, back the way he came, and a
// halt (home, or as long as the other) where he began. q is how far he has gone since he first set out. vilRoundAt
// says where that puts him, whether he is walking, whether he is on his way back, which end he stands at (end: 0
// where he began, 1 the far end) and which way he faces.
function vilRoundAt(P, q, halt, home) {
  const legs = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1])), L = legs.reduce((a, b) => a + b, 0), all = 2 * L + halt + (home === undefined ? halt : home), u = (q % all + all) % all;
  const back = u >= L + halt, d = back ? Math.max(0, 2 * L + halt - u) : Math.min(L, u), moving = back ? u < 2 * L + halt : u < L;
  let i = 0, r = d; while (i < legs.length - 1 && r > legs[i]) { r -= legs[i]; i++; }
  const k = r / legs[i], dx = (P[i + 1][0] - P[i][0]) * (back ? -1 : 1), dy = (P[i + 1][1] - P[i][1]) * (back ? -1 : 1);
  return { x: P[i][0] + (P[i + 1][0] - P[i][0]) * k, y: P[i][1] + (P[i + 1][1] - P[i][1]) * k, moving, back, end: moving ? null : back ? 0 : 1, face: !moving ? 'down' : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down' };
}
// The round of the night watch: along the lower street, up across the square and along the upper one, and back.
const VIL_WATCH = [[40, 160], [270, 160], [270, 84], [500, 84]];
function vilWatchAt(T) { return vilRoundAt(VIL_WATCH, T * 16, 60); }
// People with an errand: each comes out of a door, goes by the streets to the market or to the forum, stands there a
// while, and goes home with what he went for (carry), to stay in a good while before he comes again. in: how many
// of the last points of his way are in the place itself, where nobody else can walk. vilErrandAt: where the one of
// that number is at a moment (end 0: he is at home, and not to be seen).
const VIL_ERRANDS = (() => { const m = placeOf('market'), fo = placeOf('contracts'), door = i => [VIL_DOORS[i].dx, VIL_DOORS[i].dy + 4];
  return [
    { P: [door(5), [270, 84], [270, 160], [m.dx, 160], [m.dx, m.y + m.h + 2], [m.x + 22, m.y + m.h + 1]], in: 1, carry: 'basket', look: { tunic: '#8a5a7a', hair: '#3a2a1c', skin: '#d9a57c', long: true } },
    { P: [door(0), [49, 84], [270, 84], [270, 160], [fo.dx - 1, 160], [fo.dx - 1, fo.y + fo.h + 8]], in: 0, carry: 'roll', look: { tunic: '#5a7a4a', hair: '#8a8a8a', skin: '#c9966c' } },
    { P: [door(10), [503, 160], [m.dx + 3, 160], [m.dx + 3, m.y + m.h + 2], [m.x + 28, m.y + 39]], in: 1, carry: 'jar', look: { tunic: '#b8863a', hair: '#2a1c14', skin: '#b98660' } },
    { P: [door(8), [417, 84], [334, 84], [334, 160], [fo.x + fo.w - 14, 160], [fo.x + fo.w - 14, fo.y + fo.h + 7]], in: 0, carry: 'roll', look: { tunic: '#6a6aa0', hair: '#3a2a1c', skin: '#d9a57c' } },
  ]; })();
function vilErrandAt(i, T) { return vilRoundAt(VIL_ERRANDS[i].P, T * 30 + i * 517, 270, 750); }
// The torches of the town wall ([x, the foot of its post]: along the north wall, along the south, and one on the
// west), and the walk of the guard along the top of the south wall, from one corner tower to the other.
const VIL_WALL_TORCHES = [[70, 12], [190, 12], [310, 12], [430, 12], [540, 12], [70, 186], [190, 186], [310, 186], [430, 186], [540, 186], [7, 95]];
const VIL_WALL_WALK = [[15, 189], [575, 189]];

// A breadth of dyed cloth, a breadth of linen. Each hangs a little lower in the middle between the ties.
// The snow lies on the slope, leaving the scallops and their braid in sight.
function vilMarketAwning(R, x, y, w, dye, mark) {
  R(x, y + 8, w, 4, '#493123');
  for (let i = 0; i < w; i += 4) {
    const a = x + i, c = i % 8 ? '#efe2bf' : dye, left = i === 0 ? 1 : 0, right = i === w - 4 ? 1 : 0;
    R(a + left, y, 4 - left - right, 5, c); R(a, y + 5, 4, 4, c);
    R(a + left, y, 4 - left - right, 1, shade(c, 0.72));
    R(a + 1, y + 1, 2, 1, shade(c, 1.28)); R(a + 1, y + 2, 1, 3, shade(c, 1.16));
    R(a + 3 - right, y + 1, 1, 4, shade(c, 0.84)); R(a + 3, y + 5, 1, 3, shade(c, 0.84));
    R(a, y + 8, 4, 1, shade(c, 1.18));
    R(a, y + 9, 4, 2, shade(c, 0.77)); R(a + 1, y + 10, 2, 2, c);
    R(a + 1, y + 11, 2, 1, i % 8 ? '#c19451' : '#efbc5a');
  }
  mark(x + 1, y, w - 2, 5, 3); mark(x, y + 5, w, 4, 3);
}

// The potter has set the big two-eared jar at the end of his counter, the glazed ware beside it and bowls in a stack.
function vilPotter(R, x, y) {
  R(x, y - 1, 22, 13, '#4a3020'); R(x + 1, y + 1, 20, 5, '#725036');
  for (const a of [x, x + 20]) { R(a, y - 1, 1, 12, '#b58750'); R(a, y + 1, 2, 1, '#deb564'); }
  R(x, y + 6, 22, 1, '#ebc482'); R(x + 1, y + 8, 19, 3, '#956238');
  for (const a of [x + 2, x + 9, x + 16]) { R(a, y + 8, 1, 3, '#614027'); R(a + 1, y + 8, 1, 3, '#c79757'); }
  R(x + 2, y + 1, 7, 1, '#e48a4e'); R(x + 2, y + 2, 1, 2, '#c46537'); R(x + 8, y + 2, 1, 2, '#c46537');
  R(x + 3, y + 3, 5, 2, '#a04426'); R(x + 4, y, 3, 6, '#cf6430');
  R(x + 4, y, 3, 1, '#f6b469'); R(x + 3, y + 4, 5, 1, '#562b22'); R(x + 4, y + 2, 1, 2, '#ffbe77');
  R(x + 10, y + 3, 4, 2, '#28595a'); R(x + 11, y + 1, 2, 5, '#398484');
  R(x + 11, y + 1, 2, 1, '#edc979'); R(x + 11, y + 3, 1, 2, '#a4dfc8');
  for (const b of [y + 2, y + 4]) { R(x + 15, b, 5, 1, '#f5b267'); R(x + 16, b + 1, 3, 1, '#b3502c'); }
}

// What is in season is heaped up in three panniers. The fruit and the barrow stand in front of the seller.
function vilFruitBarrow(R, x, y, season) {
  const red = '#c23b2e', gold = '#e3a73a', green = '#7a9a36', plum = '#754478';
  const fruit = [[red, green, gold], [gold, red, plum], [plum, gold, green], [green, red, red]][season];
  R(x + 1, y + 6, 18, 1, '#523423'); R(x + 12, y + 7, 2, 3, '#5b4027');
  for (let i = 0; i < 3; i++) {
    const a = x + i * 5, c = fruit[i];
    R(a, y + 3, 5, 4, '#5a3a20'); R(a + 1, y + 5, 4, 1, '#bc8342');
    R(a + 1, y + 1, 3, 3, shade(c, 0.7)); R(a + 2, y, 2, 1, '#48622a');
    for (const [u, v] of [[1, 1], [0, 2], [3, 2]]) { R(a + u, y + v, 2, 2, c); R(a + u, y + v, 1, 1, shade(c, 1.35)); }
    R(a, y + 4, 5, 1, '#e5b660');
  }
  R(x + 4, y + 6, 5, 3, '#41291c'); R(x + 5, y + 5, 3, 5, '#41291c');
  R(x + 5, y + 6, 3, 3, '#a57540'); R(x + 6, y + 7, 1, 1, '#efd18e');
}

// The bars of the market's pen, and the gate in the middle of them: painted on the map of the town (villageLayer), and
// again over whoever is shut in it that week (drawVillage).
function vilPenBars(R, x, y) {
  for (let xx = x; xx < x + 24; xx += 3) R(xx, y, 1, 12, '#987340');
  for (const b of [y, y + 5, y + 11]) R(x, b, 24, 1, '#6b4f2c');
  for (const a of [x, x + 9, x + 15, x + 23]) {
    R(a, y, 1, 12, '#593b23'); R(a, y + 1, 1, 4, '#b4844b'); R(a, y + 6, 1, 5, '#976637');
    R(a, y + 5, 1, 1, '#e5b665');
  }
  // Straps hold the gate to the left post. A ring hangs below its latch.
  for (const b of [y + 2, y + 9]) { R(x + 9, b, 3, 1, '#412c21'); R(x + 10, b, 1, 1, '#b6905b'); }
  R(x + 13, y + 5, 2, 2, '#40372d'); R(x + 14, y + 5, 1, 2, '#c1c7cc');
  R(x + 13, y + 7, 2, 1, '#b89562');
}

// The door of a shop stands to the right of its counter.
const vilThreshold = p => p.kind === 2 ? p.x + p.w - 9 : p.dx;

// A strip of street, measured along the road and across it. Each column follows the bend, so that
// the wheels leave their marks all the way to the gate and a course of stone turns with the street.
function vilStreets(R, TS) {
  const strip = (x, y, w, h, stone, rise, lane) => {
    const seed = x + y * 590;
    const lay = (u, v, b, a, c) => {
      if (lane) R(x + v, y + u, a, b, c);
      else if (!rise) R(x + u, y + v, b, a, c);
      else for (let i = u; i < u + b; i++) R(x + i, y + v + Math.round(rise * i / w), 1, a, c);
    };
    if (stone) {
      // Fitted slabs, with a pale worn lip and an occasional knocked corner.
      lay(0, 0, w, h, '#aba08a');
      const tones = ['#c9bda5', '#d1c6af', '#c4baa5', '#cfc3ab', '#c6bba0'];
      for (let row = 0; row < 3; row++) {
        const v = 2 + Math.round(row * (h - 4) / 3), depth = 1 + Math.round((row + 1) * (h - 4) / 3) - v;
        for (let u = 0; u < w;) {
          const n = wildHash(u, row, seed), len = Math.min(w - u, 7 + Math.floor(n * 6)), q = wildHash(u, row + 3, seed);
          if (len > 1) lay(u, v, len - 1, depth, tones[Math.floor(q * tones.length)]);
          if (len > 4) {
            lay(u + 1, v, len - 3, 1, q < 0.5 ? '#d8ceb8' : '#dbd2be');
            if (q < 0.27) lay(u, v, 1, 1, '#ada38d');
            if (n < 0.3) lay(u + 2, v + depth - 1, 2, 1, '#bdb096');
          }
          u += len;
        }
      }
    } else {
      // The earth is lighter on the crown. There is a little bank of loose grit outside each rut.
      lay(0, 0, w, h, '#bc955f'); lay(0, 2, w, h - 4, '#cda973'); lay(0, 4, w, h - 8, '#d8b984');
      for (let u = 0; u < w; u += 3) {
        const n = wildHash(u, h, seed), b = Math.min(3, w - u);
        lay(u, 2 + Math.floor(n * (h - 4)), b, 1, n < 0.4 ? '#be985f' : '#e5c991');
        if (n > 0.81) {
          const v = n > 0.9 ? 2 : h - 4;
          lay(u, v + 1, Math.min(2, b), 1, '#a67d4a'); lay(u, v, 1, 1, '#efd39a');
        }
        for (const side of [-1, 1]) {
          const v = h / 2 + side * (lane ? 2 : 3), q = wildHash(u, side, seed);
          if (q > 0.21) lay(u, v, b, 1, q > 0.73 ? '#ac8050' : '#bc945e');
          if (q > 0.58) lay(u, v + side, Math.min(b, 2), 1, '#e4bf83');
        }
      }
    }
    for (const side of [0, 1]) {
      // The inside kerbs stop short of the fork.
      const v = side ? h - 2 : 0, stop = (rise > 0 && side) || (rise < 0 && !side) ? w - 8 : w;
      lay(0, v + 1, stop, 1, stone ? '#897d69' : '#a88151');
      for (let u = 0; u < stop; u += 6) {
        const n = wildHash(u, side, seed + 23), len = Math.min(stop - u, 5);
        if (stone) lay(u, v, len, 1, n > 0.5 ? '#ebdfc4' : '#ded2b6');
        else {
          lay(u, v + side, len, 1, n > 0.5 ? '#b59159' : '#cba56c');
          if (n < 0.4) lay(u, v, Math.min(2, len), 1, '#e0c58c');
          if (n > 0.83 && !rise) lay(u, v + side, Math.min(3, len), 1, '#93804c');
        }
      }
    }
  };
  const road = (x, y, w, h) => strip(x, y, w, h, false);
  const paved = (x, y, w, h) => strip(x, y, w, h, true);
  const slant = (x0, y0, x1, y1, h, stone) => strip(x0, y0, x1 - x0, h, stone, y1 - y0);
  const [b0, b1] = VIL_BEND, gy = VIL_GATE.y, up = TS >= 2, low = TS >= 3;
  (low ? paved : road)(4, 152, b0 - 4, 16); (up ? paved : road)(4, 74, b0 - 4, 18);
  slant(b0, 152, b1, gy - 8, 16, low); slant(b0, 74, b1, gy - 9, 18, up);
  (up ? paved : road)(b1, gy - 9, VILLAGE.W - b1, 18);
  // The lanes run through the kerbs. Water runs off the paved street into the drains at their mouths.
  for (const x of [14, 146, 464]) {
    strip(x, 92, 60, 12, false, 0, true);
    for (const y of [90, 152]) {
      R(x + 1, y, 10, 2, '#cda973'); R(x + 3, y, 6, 2, '#d8b984');
      if (y === 90 ? up : low) for (const u of [x - 4, x + 12]) {
        R(u, y, 4, 2, '#564b3b'); R(u, y, 1, 2, '#988366'); R(u + 2, y, 1, 2, '#988366');
      }
    }
  }
  // A short walk from each threshold, right across the verge.
  for (const p of VIL_DOORS) {
    const y = p.y + p.h, cx = vilThreshold(p);
    if (cx > b0) {
      // The last house stands above the bend. Its path comes down to meet the road on the slant.
      const join = b1 - 12, end = Math.round(streetY(join)) - 7;
      for (let v = y; v < end; v++) {
        const t = (v - y) / (end - y), u = cx - Math.round((cx - join) * t * t * (3 - 2 * t));
        R(u - 4, v, 8, 1, '#b69560'); R(u - 3, v, 6, 1, '#cda974');
        if (v % 4 === 0) R(u - 2 - (v % 3), v, 5, 1, '#e4c797');
      }
    } else {
      R(cx - 5, y, 10, 4, '#b1976a');
      R(cx - 5, y + 2, 10, 1, '#dfcdab'); R(cx - 1, y + 2, 1, 2, '#958061');
    }
  }
}

// The walk runs inside the parapet. Its paving is two dots wide under the feet of the south patrol.
// The east curtain stops at the towers, leaving both streets a way out.
function vilRampart(R) {
  const ash = '#b6a68a', lime = '#e7d6b0', edge = '#f3e5c5', joint = '#978368', dark = '#584b3b';
  const run = (x, y, len, across, outer) => {
    const block = (u, v, w, h, c) => {
      const a = outer ? 5 - v - h : v;
      if (across) R(x + u, y + a, w, h, c);
      else R(x + a, y + u, h, w, c);
    };
    block(0, 0, len, 5, joint); block(0, 4, len, 1, dark);
    for (let u = 0; u < len; u += 8) {
      const w = Math.min(8, len - u);
      block(u, 2, w - 1, 2, u % 24 ? ash : '#c4b69d');
      block(u, 1, w, 1, dark);
      const cap = Math.min(w, 4);
      block(u, 0, cap, 2, lime); block(u, 0, cap, 1, edge);
      if (w > 4) block(u + 4, 0, 1, 2, '#74654e');
    }
  };
  run(0, 0, 590, true, false); run(0, 185, 590, true, true);
  run(0, 0, 190, false, false); run(585, 0, VIL_GATE.y - 23, false, true);
  run(585, VIL_GATE.y + 23, 167 - VIL_GATE.y, false, true);
  // The shadow falls inside the north and west walls, broken at the gaps in the parapet.
  R(5, 5, 580, 2, 'rgba(40,25,18,.25)'); R(5, 7, 2, 178, 'rgba(40,25,18,.22)');
  for (let x = 8; x < 580; x += 8) R(x + 1, 7, 4, 2, 'rgba(40,25,18,.16)');
}

// The corner towers have a sunken fighting platform. On the gate towers there is room for stairs
// down inside the wall, a pair of narrow loops in the stonework and a band of fired brick.
function vilTower(R, x, y, gate) {
  const w = gate ? 18 : 10, h = gate ? 14 : 10, face = y + h - (gate ? 5 : 3);
  const ink = '#493c32', shadow = '#816e57', stone = '#baa88a', cap = '#eadbb9';
  R(x, y, w, h, ink); R(x + 1, y + 1, w - 2, h - 2, shadow);
  R(x + 1, face, w - 2, y + h - 1 - face, stone);
  R(x + 1, y + 1, 1, h - 2, cap); R(x + w - 3, y + 1, 2, h - 2, shadow);
  R(x + 2, y + 2, w - 4, face - y - 3, '#685a48');
  R(x + 3, y + 3, w - 5, face - y - 4, '#a39275');
  if (gate) {
    R(x + 6, y + 3, 6, 4, ink);
    for (let j = 0; j < 3; j++) R(x + 7, y + 4 + j, 4, 1, ['#735437', '#a38152', '#d8b36d'][j]);
    R(x + 1, face, w - 2, 1, '#9f4d35');
    for (const u of [x + 4, x + w - 5]) {
      R(u, face + 1, 1, 2, ink); R(u + 1, face + 1, 1, 2, cap);
    }
    R(x + 8, face, 2, 3, '#9e3024'); R(x + 8, face + 1, 1, 1, '#ffd576');
  }
  for (const v of [y, face - 2]) for (let u = x; u < x + w; u += 4) {
    R(u, v, 2, 2, stone); R(u, v, 2, 1, '#fff1cc'); R(u, v + 2, 2, 1, shadow);
  }
}

function vilGateFlags(R, T, open, games, gy0) {
  // The outer doors are always in reach. The captain unfurls his standard and the waystones point
  // east once the school can take the road beyond them into the province.
  const pole = gy0 - 15;
  R(578, pole, 1, 14, '#4e3322'); R(577, pole - 1, 3, 1, '#eeb554'); R(578, pole - 2, 1, 1, '#ffe6a1');
  if (open) {
    for (let i = 0; i < 10; i++) {
      const y = pole + 1 + Math.round(Math.sin(T * 4.2 - i * 0.6) * i * 0.13), h = i < 8 ? 6 : 2;
      R(579 + i, y, 1, h, i === 5 || i === 6 ? '#9d261c' : '#c43a26');
      R(579 + i, y, 1, 1, '#f39748'); R(579 + i, y + 5, 1, 1, '#84261d');
      if (i > 7) R(579 + i, y + 4, 1, 1, '#c43a26');
      if (i >= 2 && i <= 4) R(579 + i, y + (i === 3 ? 1 : 2), 1, i === 3 ? 4 : 2, '#ffe090');
    }
    for (const x of [578, 583]) for (let j = -3; j <= 3; j++) {
      const u = x + 3 - Math.abs(j);
      R(u, VIL_GATE.y + j, 3, 1, '#78522d'); R(u, VIL_GATE.y + j, 2, 1, '#ffe295');
    }
  } else {
    R(579, pole + 1, 2, 6, '#8e291d'); R(579, pole + 3, 2, 1, '#e4b854');
  }
  if (games) for (let i = 0; i < 3; i++) { R(573 + i * 6, gy0 + 13 + (i === 1 ? 1 : 0), 6, 1, '#3a2a1c'); R(574 + i * 6, gy0 + 14 + (i === 1 ? 1 : 0), 4, 2 + (Math.sin(T * 5 + i) > 0 ? 1 : 0), ['#c23b2e', '#e3b04a', '#2f6db8'][i]); }      // games this week: bunting under the arch, on the way to the arena
}

// The late sun casts the fronts across the street, under the feet of those who pass.
// Only the stalls cast a shadow in the market. The open ground between them casts none.
function vilLongShadows(R, sky, wx) {
  if (!sky.sun || !sky.shadow) return;
  const low = clamp((sky.shadow.len - 2) / 12, 0, 1), dir = sky.sun[0] > 295 ? -1 : 1;
  const dull = Math.min(1, wx.over || 0), len = Math.round(low * 14 * (1 - dull * 0.5) * (sky.up === undefined ? 1 : sky.up));
  if (len <= 1) return;
  const tone = 'rgba(40,26,26,' + ((0.11 + low * 0.11) * (1 - dull * 0.85)).toFixed(3) + ')';
  const cast = (x, y, w, height) => {
    const reach = Math.round(len * height), depth = 2 + (reach >> 2);
    for (let r = 0; r < depth; r++) R(x + dir * Math.round((r + 1) * reach / depth), y + r, w, 1, tone);
  };
  for (const p of VIL_DOORS) {
    if (p.kind === 'market') continue;
    const height = p.kind === 1 ? 1.15 : p.kind === 'forum' ? 1 : p.h / 54;
    cast(p.x, p.y + p.h, p.w, height);
  }
  for (const [x, y] of VIL_HUTS) cast(x, y + 17, 18, 0.45);
  for (const [tx, ty] of VIL_TREES) for (let i = 0; i < 3; i++) {
    const a = dir * Math.round((len + 6) * i / 3), b = dir * Math.round((len + 6) * (i + 1) / 3);
    R(tx + Math.min(a, b) - i - 1, ty + i, Math.abs(b - a) + i * 2 + 2, 1, tone);
  }
}

// The court of the Household seen from the street. The same box beds, bronze mask and walk of
// mosaic are in the picture inside the house, beyond the two leaves of the door.
function vilVillaCourt(R, p, season, mark) {
  const { dx, y } = p, frost = season === 3, left = dx - 22;
  R(left, y + 5, 44, 18, '#66321f');
  R(left + 1, y + 6, 42, 16, '#ceb78f'); R(left + 1, y + 6, 42, 5, '#703828');
  R(left + 1, y + 6, 42, 2, '#442516'); R(left + 1, y + 11, 42, 2, '#b09876');
  for (const u of [dx - 20, dx - 13, dx - 5, dx + 3, dx + 11, dx + 18]) {
    R(u, y + 7, 2, 5, '#e2cfac'); R(u - 1, y + 7, 4, 1, '#fff1cc'); R(u + 1, y + 8, 1, 4, '#b89c76');
    R(u - 1, y + 11, 4, 1, '#eee0bf'); R(u + 1, y + 12, 2, 1, '#987e55');
  }
  R(left, y + 5, 44, 1, '#e48a57'); R(left, y + 22, 44, 1, '#7c3920');
  // Dark joints and a border of red tesserae around the pool.
  R(dx - 8, y + 12, 16, 10, '#f2e2ba');
  for (let u = dx - 8; u < dx + 8; u += 2) R(u, y + 20 + (u & 2 ? 1 : 0), 2, 1, '#a54b33');
  for (const u of [dx - 8, dx + 7]) for (let v = y + 13; v < y + 20; v += 2) R(u, v, 1, 1, '#854b35');
  for (const u of [dx - 20, dx + 9]) {
    R(u + 1, y + 15, 11, 6, '#91794c'); R(u, y + 13, 11, 7, '#364d2b');
    R(u, y + 13, 11, 1, '#91a947'); R(u + 1, y + 14, 9, 4, '#568037'); R(u + 1, y + 18, 9, 1, '#789640');
    for (let i = 0; i < 4; i++) {
      const x = u + 2 + i * 2, v = y + 14 + ((i + u) & 1) * 2;
      R(x, v + 1, 1, 1, '#304626');
      if (!frost) R(x, v, 1, 1, i === 1 ? '#fff3c9' : ['#ff9692', '#f65141', '#ffb443'][season]);
    }
    mark(u, y + 13, 11, 7, 4);
  }
  R(dx - 6, y + 12, 12, 8, '#ae9673'); R(dx - 6, y + 12, 12, 7, '#fff1d2');
  R(dx - 5, y + 13, 10, 5, frost ? '#c6dfeb' : '#4898af');
  R(dx - 5, y + 13, 10, 1, frost ? '#9cbcd0' : '#326b81');
  R(dx - 4, y + 17, 8, 1, frost ? '#eef6fe' : '#82c6ce');
  if (frost) { R(dx + 1, y + 15, 3, 1, '#f6fbff'); R(dx - 3, y + 16, 2, 1, '#f6fbff'); }
  R(dx - 2, y + 9, 4, 5, '#bfaa86'); R(dx - 3, y + 9, 6, 1, '#f7e5bd');
  R(dx - 2, y + 10, 4, 3, '#9a6123'); R(dx - 1, y + 10, 2, 2, '#d5a341');
  R(dx - 2, y + 11, 1, 1, '#55371d'); R(dx + 1, y + 11, 1, 1, '#55371d'); R(dx - 1, y + 12, 2, 1, '#53371e');
}

// The stream breaks into drops and a ring opens where it falls. In winter the basin is ice.
function vilVillaWater(R, p, T) {
  const x = p.dx, y = p.y + 13, phase = Math.floor(T * 7) % 4;
  R(x - 1, y, 2, 2, '#82cfda'); R(x - 1, y + phase, 1, 1, '#e4faff');
  R(x - 1 - phase, y + 3, phase ? 2 : 1, 1, '#d7f6ff'); R(x + phase, y + 3, 1, 1, '#bceafa');
  if (phase > 1) R(x - 1, y + 4, 3, 1, '#bceafa');
}

// The same ranks of practice posts as in the yard. The last improvement gives the four
// their crested helmets. The ground between the last and the wall belongs to the baths.
function vilSchoolPosts(p, level) {
  return trainingPosts(level).map((_, i) => p.x + 29 + 12 * i);
}

function vilSchoolYard(R, p, F, mark) {
  const { x, y, w } = p, gl = F.ground | 0, wl = F.baths | 0, floor = y + 21;
  const red = '#a8452e', wood = '#754423', gold = '#efbd54', chalk = '#fff1c5';
  // The roof casts a deep shadow along the back. Clear sand wears dark round the posts.
  R(x + 14, y + 6, w - 28, 21, '#64351f'); R(x + 15, y + 7, w - 30, 19, '#ae8051');
  R(x + 16, y + 9, w - 31, 17, '#e1bd7f'); R(x + 17, y + 10, w - 32, 15, '#ecd094');
  for (let u = x + 16; u < x + w - 15; u += 6) R(u, y + 7, 2, 2, '#89613b');
  // A scuffed patch at the centre, with the edges of the last sweep of the rake still visible.
  for (let r = 0; r < 5; r++) {
    const len = [6, 12, 14, 10, 5][r];
    R(x + 52 - len, y + 14 + r, 2 * len, 1, r < 2 ? '#e2be7e' : '#e7c88d');
  }
  for (let i = 0; i < 44; i++) {
    const u = Math.floor(wildHash(i, 0, 1751) * 64), v = Math.floor(wildHash(i, 1, 1751) * 15);
    R(x + 17 + u, y + 10 + v, 1 + i % 2, 1, i % 3 ? '#d9b473' : '#f7dea4');
  }
  for (let i = 0; i < 6; i++) R(x + 47 + (i >> 1) + (i % 2 ? 2 : -1), y + 24 - i, 2, 1, '#d6ae6e');
  if (gl >= 2) for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24;
    R(x + 43 + Math.round(Math.cos(a) * 24), y + 17 + Math.round(Math.sin(a) * 7), 2, 1, i % 7 ? chalk : '#dfb874');
  }
  // The rack of practice blades and a pair of painted shields lean against the back wall.
  if (gl) {
    const u = x + 16;
    R(u, y + 5, 10, 6, '#55351f'); R(u, y + 7, 10, 1, '#ba8751');
    for (let j = 0; j < 3; j++) { R(u + 2 + j * 3, y + 4, 1, 5, '#cfd7cf'); R(u + 1 + j * 3, y + 8, 3, 1, gold); }
    for (const a of [u, u + 5]) { R(a, y + 9, 4, 2, a === u ? red : '#436480'); R(a + 1, y + 9, 1, 1, gold); }
    mark(u, y + 4, 10, 7, 2);
    // The lifting stones lie in a row below the rack.
    for (let i = 0; i < 3; i++) { R(u + i, y + 14 + i * 3, 2, 2, '#786352'); R(u + i, y + 14 + i * 3, 2, 1, '#b49c7a'); }
  }
  for (const u of vilSchoolPosts(p, gl)) {
    R(u - 7, floor, 11, 2, '#d3a968'); R(u - 4, floor + 2, 6, 1, '#deb778');
    R(u, floor, 5, 1, '#996f42'); R(u, floor - 9, 2, 9, wood); R(u, floor - 8, 1, 7, '#aa7842');
    R(u - 1, floor - 1, 4, 1, '#674221'); R(u - 1, floor - 8, 4, 1, '#84562a');
    if (gl) {
      R(u - 1, floor - 7, 4, 4, gl >= 2 ? red : '#91502e'); R(u, floor - 6, 1, 2, '#ca7243');
      for (const v of [floor - 7, floor - 4]) R(u - 1, v, 4, 1, gl === 4 ? gold : '#dfa859');
      R(u, floor - 10, 2, 2, '#b2733b'); R(u, floor - 10, 2, 1, chalk);
    }
    if (gl === 4) {
      R(u - 1, floor - 13, 4, 2, red); R(u - 1, floor - 13, 3, 1, '#f16d3b');
      R(u - 1, floor - 11, 4, 3, '#7d4924'); R(u - 1, floor - 11, 3, 2, gold); R(u, floor - 11, 1, 1, chalk); R(u, floor - 9, 1, 2, gold);
    }
    mark(u - 1, floor - (gl === 4 ? 13 : 10), 4, gl === 4 ? 13 : 10, 2);
  }
  // A stone champion stands above the pool.
  if (gl >= 3) {
    const u = x + 75;
    R(u - 4, y + 13, 9, 2, '#a17c4b'); R(u - 3, y + 12, 7, 2, '#a49276'); R(u - 3, y + 12, 7, 1, '#ede1c0');
    R(u - 2, y + 7, 5, 5, '#bdac8d'); R(u - 2, y + 7, 3, 5, '#f5eacb'); R(u - 1, y + 4, 3, 3, '#d8caaf');
    R(u - 1, y + 4, 2, 2, '#fff6d8'); R(u - 3, y + 7, 1, 3, '#dfd2b6'); R(u + 2, y + 8, 2, 3, '#e1d3b2');
    R(u - 2, y + 4, 5, 1, '#c2ad86'); R(u + 1, y + 8, 4, 3, '#907d66'); R(u + 1, y + 8, 3, 2, '#e9dfbf');
    R(u - 4, y + 5, 1, 4, '#f7efd5'); R(u - 5, y + 8, 3, 1, '#c8b996');
    mark(u - 3, y + 7, 7, 7, 2); mark(u - 2, y + 4, 5, 3, 2);
  }
  // The dome rises with the hot bath. At the last level it stands on columns, as in the yard.
  const bw = [7, 9, 12, 12][wl], bh = [3, 5, 7, 7][wl], bx = x + w - 16 - bw, by = y + 24 - bh;
  R(bx, by, bw, bh, wl >= 2 ? '#f5f1da' : wl ? '#c2ac86' : wood); R(bx, by + bh, bw, 1, '#a8845b');
  R(bx + 1, by + 1, bw - 2, bh - 2, '#4d93ae');
  if (wl) { R(bx + 1, by + 1, bw - 2, 1, '#356880'); R(bx + 2, by + bh - 2, bw - 5, 1, '#89c9d4'); }
  mark(bx, by, bw, bh, 2);
  if (wl >= 2) {
    const u = x + w - 8, v = y + 15, ribs = wl === 3 ? [6, 6, 5, 5, 4, 2] : [4, 4, 3, 2], b = ribs[0] - 1;
    R(u - b, v + 1, 2 * b, 4, '#dbe6e7'); R(u - b, v + 1, 2 * b, 1, '#467891'); R(u - 1, v + 2, 2, 3, '#495769');
    if (wl === 3) for (const a of [u - b, u + b - 2]) { R(a, v + 1, 2, 4, '#fffae7'); R(a + 1, v + 2, 1, 3, '#aaa594'); }
    mark(u - b, v + 1, 2 * b, 4, 2);
    ribs.forEach((r, i) => {
      R(u - r, v - i, 2 * r, 1, '#648297'); R(u - r, v - i, r + 1, 1, '#a3c3cb'); R(u - r + 1, v - i, 2, 1, '#daeaed');
      mark(u - r, v - i, 2 * r, 1, i >= ribs.length - 2 ? 1 : 2);
    });
    R(u - 1, v - ribs.length - 1, 2, 2, gold); mark(u - 1, v - ribs.length - 1, 2, 2, 2);
  }
}

// Room for the infirmary is taken out of the west wing, windows and all. After dark the
// outermost window left on either side of the entrance takes a lamp.
function vilSchoolWindows(p, F) {
  const il = F.infirmary | 0;
  return [8, 20, 32, 63, 75, 87].slice(il >= 2 ? 2 : il).map(u => p.x + u);
}

// At this distance a man in the sand stands nine dots high. He steps into the blow at the
// same moment as in the school yard, lowers his practice sword and settles back on his heel.
function vilSchoolDrill(R, p, T, roster, level) {
  const posts = vilSchoolPosts(p, level), y = p.y + 22;
  let i = 0;
  for (const g of roster) {
    if (i === posts.length) break;
    if (g.away || g.injury > 0 || g.beast || g.activity !== 'skl') continue;
    const u = posts[i++], phase = (T / 1.24 + g.id * 0.37) % 1, hit = phase >= 0.28 && phase < 0.44;
    const step = phase > 0.18 && phase < 0.62, x = u - (step ? 5 : 6), skin = g.look.skin;
    R(u - 8, y, 6, 1, 'rgba(55,28,12,.32)');
    R(u - 7, y - 2, 1, 2, '#713d24'); R(x + 1, y - 2, 1, 2, '#713d24');
    R(x - 1, y - 6, 3, 3, skin); R(x - 1, y - 4, 3, 2, barracksCloth(g)); R(x - 1, y - 3, 3, 1, '#5d3623');
    R(x, y - 8, 2, 2, skin); R(x - 1, y - 9, 3, 1, g.look.hair); R(x - 1, y - 8, 1, 2, g.look.hair);
    R(x + 1, y - 7, 1, 1, '#53321d'); R(x - 1, y - 6, 1, 2, '#a66a41');
    R(x, y - 5, 3, 1, '#95522f'); R(x + 2, y - 6, 1, 1, skin);
    if (hit) { R(x + 3, y - 6, 2, 1, '#67341e'); if (phase < 0.35) R(u - 2, y - 7, 1, 1, '#fff2c8'); }
    else if (phase < 0.28) { R(x + 3, y - 9, 1, 4, '#714321'); R(x + 2, y - 10, 1, 2, '#714321'); }
    else { R(x + 3, y - 5, 1, 2, '#714321'); R(x + 4, y - 3, 1, 1, '#714321'); }
  }
}

// The standard above the last bay of the barracks, edged in gold at the fly.
function vilSchoolFlag(R, p, T, gust) {
  const x = p.x + p.w - 9, y = p.y + 22;
  R(x, y - 1, 1, 12, '#573621'); R(x, y - 2, 1, 1, '#f8cb60');
  for (let i = 0; i < 8; i++) {
    const a = y + Math.round(Math.sin(T * 4 - i * 0.7) * i * (0.12 + gust * 0.11));
    R(x + i + 1, a, 1, 5, i === 4 ? '#92231d' : '#bf3925');
    R(x + i + 1, a, 1, 1, '#f27d47'); R(x + i + 1, a + 4, 1, 1, '#76261f');
    if (i === 1 || i === 3) R(x + i + 1, a + 1, 1, 2, '#ffe397');
    if (i === 2) R(x + i + 1, a + 2, 1, 2, '#e3af46');
    if (i === 7) R(x + i + 1, a + 1, 1, 3, '#e3af46');
  }
}

// The armourer has a second hearth, behind the anvil. Each fire has a flue straight above it and casts its
// own light on the street. The two lamps hang on the doorposts, clear of the fires and the ironwork.
function vilForgeHearths(p, level) {
  const fires = [{ x: p.x + 14, y: p.y + 41, flue: p.y + 4, small: false }];
  if (level >= 2) fires.push({ x: p.x + 55, y: p.y + 35, flue: p.y + 6, small: true });
  return fires;
}
function vilForgeLamps(p) { return [p.dx - 9, p.dx + 6]; }

// Stone courses, a projecting cap and the black of the flue. The opening in the wall below is wider at the foot.
function vilForgeHearth(R, { x, y, flue, small }, level) {
  const r = small ? 3 : 5, top = flue - 2, w = r * 2, height = small ? 7 : 9;
  R(x - r + 2, top + 2, w + 1, height, 'rgba(28,16,9,.32)');
  R(x - r, top, w, height, '#39343a');
  for (let i = 3; i < height - 1; i += 2) {
    R(x - r + 1, top + i, w - 2, 2, level ? '#918d85' : '#967054');
    R(x - r + 1, top + i, w - 3, 1, level ? '#b4aea0' : '#b58763');
    R(x + (i % 4 === 3 ? -1 : 1), top + i, 1, 2, '#615348');
  }
  R(x - r - 1, top, w + 2, 4, '#534d4b'); R(x - r - 1, top, w + 2, 1, '#d6c6ac');
  R(x - r, top + 1, w, 2, '#a69c8c'); R(x - r + 2, top + 1, w - 4, 2, '#201819');
  R(x - r, top + 4, w, 1, 'rgba(25,15,12,.4)');
  const h = small ? 6 : 10, rim = level >= 3 ? '#d8c8ae' : '#917056';
  R(x - r - 2, y - h + 1, w + 5, h + 2, '#49332a'); R(x - r - 1, y - h, w + 3, h, rim);
  R(x - r, y - h + 1, w + 1, h, '#221715'); R(x - r + 1, y - h, w - 1, 2, '#221715');
  R(x - r + 1, y - h - 1, w - 1, 1, '#664130'); R(x - 1, y - h - 1, 3, 2, '#d8b885');
  R(x - r, y - 2, w + 1, 3, '#711f0e');
  for (const a of [x - r - 1, x + r + 1]) {
    R(a, y - h + 1, 1, h, rim);
    for (let b = y - 1; b > y - h + 1; b -= 3) R(a, b, 1, 1, '#644630');
  }
  R(x - r - 2, y + 1, w + 5, 2, '#564039'); R(x - r - 2, y + 1, w + 5, 1, '#bda584');
}

// The oak lintel and its braces stay when the shop is faced with stone. The last pair of posts are marble.
function vilForgeFront(R, p, level, mark) {
  const { x, y, w, dx } = p, oak = '#694125', edge = '#aa7545', dark = '#41291c', gold = '#e8b545';
  R(x + 1, y + 24, w - 2, 3, dark); R(x + 2, y + 25, w - 4, 1, edge);
  for (let a = x + 3; a < x + w - 1; a += 6) { R(a, y + 24, 2, 2, oak); R(a, y + 25, 1, 1, '#e1af6d'); }
  for (const a of [x + 2, x + w - 5]) {
    R(a, y + 26, 3, 20, dark); R(a, y + 27, 2, 18, edge); R(a + 1, y + 28, 1, 15, oak);
    for (let i = 0; i < 5; i++) R(a + (a < dx ? 1 + i : 1 - i), y + 31 - i, 2, 2, oak);
    if (level >= 3) for (let i = 0; i < 5; i++) {
      R(a, y + 26 + i * 4, 3, 3, '#c0b297'); R(a, y + 26 + i * 4, 2, 1, '#eee1c7');
    }
    if (level >= 4) {
      R(a, y + 26, 3, 11, '#9f291b'); R(a, y + 26, 3, 1, gold); R(a, y + 29, 1, 2, gold); R(a + 2, y + 29, 1, 2, gold);
      R(a + 1, y + 31, 1, 1, gold); R(a + 1, y + 37, 1, 1, '#9f291b');
    }
  }
  R(dx - 6, y + 31, 12, 15, '#211614');
  for (const a of vilForgeLamps(p)) {
    const leaf = a < dx ? a + 3 : a - 2;
    R(leaf, y + 32, 2, 14, oak);
    for (const b of [y + 34, y + 42]) { R(leaf, b, 2, 1, dark); R(leaf, b, 1, 1, '#b99655'); }
    R(a, y + 27, 3, 19, level >= 4 ? '#b8a88c' : dark);
    R(a, y + 28, 2, 17, level >= 4 ? '#eee3c9' : edge); R(a + 1, y + 30, 1, 14, level >= 4 ? '#fff9e1' : oak);
    for (const b of [y + 28, y + 44]) R(a - 1, b, 5, 2, level >= 4 ? '#e2d1b2' : '#61432b');
    R(a, y + 34, 3, 6, '#37271f'); R(a + 1, y + 35, 1, 4, '#976032'); R(a, y + 34, 3, 1, '#cd9950');
  }
  R(dx - 6, y + 27, 12, 5, dark); R(dx - 6, y + 28, 12, 2, oak);
  if (level >= 2) {
    for (let i = 0; i < 16; i += 4) {
      const a = dx - 8 + i;
      R(a, y + 27, 2, 4, '#aa3224'); R(a + 2, y + 27, 2, 4, '#f1dfb9');
      R(a, y + 31, 2, 1, '#6c241b'); R(a + 2, y + 31, 2, 1, '#c09864');
    }
    mark(dx - 8, y + 27, 16, 4, 3);
  }
  for (const hearth of vilForgeHearths(p, level)) vilForgeHearth(R, hearth, level);
  // Split billets below the wide hearth. The ends of the pile face the street.
  for (let i = 0; i < 5; i++) {
    const a = x + 6 + 3 * i;
    R(a, y + 43, 3, 3, '#563521'); R(a, y + 43, 2, 2, i % 2 ? '#b67942' : '#d3a363'); R(a + 1, y + 44, 1, 1, '#89582d');
  }
  if (level >= 3) {
    R(x, y + 11, w, 2, '#883721');
    for (let a = x; a < x + w; a += 6) R(a, y + 11, 5, 1, level >= 4 ? gold : '#e1784c');
  }
  // The eagle on the near slope has its wings spread above the door.
  if (level >= 4) {
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
      const a = dx + d * (2 + 2 * i) - 1;
      R(a, y + 17 - i, 2, 5 - i, '#955821'); R(a, y + 17 - i, 2, 3 - i, gold); R(a, y + 17 - i, 2, 1, '#ffe29a');
    }
    R(dx - 1, y + 16, 2, 6, gold); R(dx - 2, y + 14, 3, 2, '#ffe29a'); R(dx - 3, y + 15, 1, 1, gold); R(dx - 1, y + 15, 1, 1, '#935126');
    R(dx - 2, y + 21, 4, 1, '#bd782e'); R(dx - 2, y + 21, 1, 1, gold); R(dx + 1, y + 21, 1, 1, gold);
  }
}

// At the anvil, a horn to the right and an iron hoop round the stump. The armourer sets his blades under the sign.
function vilForgeIron(R, p, level) {
  const x = p.x + 43, y = p.y + 26, metal = level >= 3 ? '#eaba54' : '#b6bdc6';
  if (level) {
    for (const a of [x + 1, x + 5]) R(a, y, 1, 2, '#453121');
    // A hammer in iron, then in gold.
    R(x, y + 2, 7, 6, '#3a2921'); R(x + 1, y + 3, 5, 1, metal);
    R(x + 1, y + 4, 4, 1, metal); R(x + 3, y + 5, 1, 2, '#f1be79');
  }
  if (level >= 2) {
    R(x, y + 10, 7, 10, '#4b3022'); R(x, y + 12, 7, 1, '#ac7541'); R(x, y + 18, 7, 1, '#9c622f');
    for (let i = 0; i < 3; i++) {
      const a = x + 1 + i * 2;
      R(a, y + 8, 1, 3, '#633520'); R(a, y + 8, 1, 1, metal);
      R(a, y + 11, 1, 6 - (i % 2), i === 1 ? '#eef6fa' : '#aab9c6');
    }
    R(x, y + 10, 7, 1, '#ddb363');
  } else {
    // Tongs and a hammer on pegs before there is a rack.
    R(x, y + 9, 8, 1, '#714627'); R(x + 1, y + 9, 1, 6, '#494149'); R(x + 3, y + 9, 1, 6, '#494149');
    R(x + 2, y + 12, 1, 1, '#383136'); R(x + 6, y + 9, 1, 6, '#754322'); R(x + 5, y + 9, 3, 2, '#494149');
  }
  R(x + 9, y + 16, 7, 4, '#53341d'); R(x + 10, y + 16, 4, 4, '#a1723c'); R(x + 11, y + 16, 1, 4, '#734624');
  R(x + 9, y + 18, 7, 1, '#3f3936'); R(x + 10, y + 18, 1, 1, '#9c968e');
  R(x + 7, y + 12, 10, 2, '#555660'); R(x + 7, y + 12, 12, 1, '#bdc6cc'); R(x + 17, y + 13, 1, 1, '#777b80');
  R(x + 9, y + 14, 6, 1, '#35323a'); R(x + 10, y + 15, 4, 1, '#51515a'); R(x + 9, y + 16, 6, 1, '#292831');
}

// Only the coals, flames and smoke move. Smoke starts in the throat of each chimney and bends with the wind.
function vilForgeFire(R, { x, y, flue, small }, T, wind) {
  const t = T + (small ? 0.7 : 0), n = small ? 2 : 4, tick = Math.floor(t * 8);
  R(x - n - 1, y - n * 2, n * 2 + 3, n * 2 + 1, 'rgba(255,110,35,' + (0.16 + 0.06 * Math.sin(t * 7)).toFixed(3) + ')');
  R(x - n, y, n * 2, 1, '#de5321');
  for (let i = 0; i < n; i++) {
    const a = x - n + 2 * i, h = 1 + (tick + i * 3) % n + (small ? 0 : 1);
    R(a, y - h, 2, h, i % 2 ? '#ec7026' : '#d9461d');
    R(a + (i % 2), y - h - 1, 1, h, '#ffad30'); R(a, y - 1, 1, 2, '#fff2a3');
  }
  const spark = (t * 1.3) % 1;
  if (spark < 0.6) R(x + Math.sin(t * 3) * n * 0.6, y - n - 1 - spark * n, 1, 1, '#ffe9a0');
  for (let i = 0; i < 4; i++) {
    const rise = (t * 0.35 + i * 0.25) % 1, width = (small ? 2 : 4) + Math.round(3 * rise);
    const drift = rise * (wind * 20 + Math.sin(t * 2 + rise * 4) * 4);
    R(x - (width >> 1) + drift, flue - 2 - rise * (16 - wind * 5), width, small ? 2 : 3, 'rgba(216,212,204,' + (0.5 * (1 - rise)).toFixed(3) + ')');
  }
}

// Each patron has a door in the walk. His colours are on the cloth over it, the seal on a tablet and the man he sends.
const VIL_PATRONS = {
  magistrate: { door: 9, colour: '#7a2a8a' },
  guild: { door: 74, colour: '#c9a21e' },
  temple: { door: 87, colour: '#f1ead8' },
};

// The roof of the porch runs down from the ridge of the forum. The gable stands in front of it, with the gilt boss
// set between two sprays of laurel. Snow on the two slopes leaves the carving clear.
function vilForumPorch(R, p, tile, mark) {
  const { x, y, dx, w } = p, left = dx - 22, top = y + 9;
  for (let i = 0; i < 44; i += 4) {
    const a = left + i, lit = i < 22;
    R(a, top, 4, 10, shade(tile, lit ? 1.1 : 0.88)); R(a, top, 1, 10, shade(tile, lit ? 0.84 : 0.62));
    R(a + 1, top, 1, 9, shade(tile, lit ? 1.28 : 1.04));
    R(a + 1, top + 2 + i / 4 % 2, 3, 1, 'rgba(58,24,10,.22)');
  }
  mark(left, top, 22, 10, 1); mark(dx, top, 22, 10, 5);
  R(x + 1, y + 18, w - 2, 2, '#b8a88e'); R(x + 1, y + 18, w - 2, 1, '#f6efdd');
  for (let i = 0; i < 10; i++) {
    const a = dx - 24 + i * 2, b = y + 17 - i, width = 48 - 4 * i;
    R(a, b, width, 1, '#fcf5e2'); R(a + width - 3, b, 3, 1, '#ded2b7');
    R(a + 3, b, width - 6, 1, '#988162');
    if (width > 12) R(a + 5, b, width - 10, 1, i % 2 ? '#d4c3a7' : '#cbb99e');
  }
  R(dx - 2, y + 7, 4, 1, '#fff5cf'); R(dx - 1, y + 5, 2, 2, '#e8b545');
  for (const d of [-1, 1]) for (let i = 0; i < 4; i++) {
    const a = dx - 1 + d * (5 + 2 * i), b = y + 16 - (i >> 1);
    R(a, b, 2, 1, '#84582b'); R(a + (d > 0 ? 1 : 0), b - 1, 1, 1, '#f9df84');
    if (i < 3) R(a + (d > 0 ? 0 : 1), b - 2, 1, 1, '#a77832');
  }
  R(dx - 3, y + 13, 6, 3, '#975427'); R(dx - 2, y + 12, 4, 5, '#c88433');
  R(dx - 2, y + 13, 4, 3, '#f1bd45'); R(dx - 2, y + 13, 2, 1, '#ffe9a5');
  R(left - 2, y + 18, 48, 2, '#ab9678'); R(left - 2, y + 18, 48, 1, '#fff6df');
  for (let a = left - 1; a < dx + 23; a += 3) R(a, y + 19, 2, 1, '#e7d9b9');
}

// The plinths stand on the top step. Two broader shafts flank the board and carry the bronze lamps.
function vilForumColumn(R, x, y, wide) {
  const w = wide ? 5 : 4;
  R(x + w, y + 2, 1, 20, 'rgba(20,12,6,.38)');
  R(x, y + 2, w, 20, '#e7dcc5'); R(x, y + 2, 1, 20, '#fff9ea'); R(x + w - 1, y + 2, 1, 20, '#baac90');
  R(x + 2, y + 4, 1, 16, wide ? '#d4c6a8' : '#f9f1de');
  R(x - 1, y, w + 2, 2, '#caba9f'); R(x - 1, y, w + 2, 1, '#fff8e6');
  R(x, y + 2, w, 1, '#a38b68'); R(x, y + 3, w, 1, '#f6edd5');
  R(x, y + 20, w, 1, '#c0af90'); R(x - 1, y + 22, w + 2, 2, '#b9aa90'); R(x - 1, y + 22, w + 2, 1, '#fff7e4');
  if (wide) {
    R(x - 1, y + 1, 1, 1, '#c58732'); R(x + w, y + 1, 1, 1, '#c58732');
    R(x + 2, y + 4, 1, 6, '#593820'); R(x + 1, y + 6, 3, 3, '#8f632c');
    R(x + 1, y + 6, 3, 1, '#e5b258'); R(x, y + 9, 5, 1, '#77522e'); R(x + 1, y + 10, 3, 1, '#bd8737');
  }
}

// Two steps along the public walk and a third out into the street. The treads are worn pale at the way in.
function vilForumSteps(R, p) {
  const { x, y, dx, w, h } = p;
  for (let i = 0; i < 3; i++) {
    const a = i === 2 ? dx - 23 : x + 2 - i, b = y + h - 4 + i * 2, width = (dx - a) * 2;
    R(a, b, width, 2, i ? '#ac9d83' : '#94836d'); R(a, b, width, 1, i === 2 ? '#dfd1b7' : '#ede2cb');
    for (let u = a + 4 + i * 2; u < a + width - 1; u += 10) R(u, b, 1, 2, '#beaf93');
    R(dx - 6 - i, b, 12 + i * 2, 1, '#fff6de');
    R(dx - 4, b + 1, 8, 1, '#cabb9f');
  }
  for (const a of [x + 2, x + w - 5]) { R(a, y + h - 3, 1, 2, '#73743c'); R(a + 1, y + h - 2, 1, 1, '#a0a44e'); }
}

// The notice board is sheltered by a row of tiles. The posts and their bronze shoes leave the middle open.
function vilForumBoard(R, p) {
  const x = p.dx - 15, y = p.y + 23;
  R(x, y, 30, 13, '#3e291e');
  for (let i = 0; i < 4; i++) {
    const a = x + 1 + i * 7;
    R(a, y + 1, 7, 11, i % 2 ? '#885632' : '#95623a'); R(a, y + 1, 1, 11, '#653d26');
    R(a + 1, y + 1, 6, 1, '#ae7840'); R(a + 2, y + 9 - i * 2, 3, 1, '#784527');
  }
  R(x, y + 12, 30, 1, '#4d2d1e');
  for (const a of [x, x + 28]) {
    R(a, y + 12, 2, 7, '#492c1c'); R(a, y + 13, 1, 5, '#935c33');
    R(a, y + 12, 2, 1, '#c69649'); R(a - 1, y + 18, 4, 1, '#8e6d42');
  }
  R(x - 1, y - 2, 32, 2, '#77331d');
  for (let a = x - 1; a < x + 31; a += 4) {
    R(a, y - 2, 3, 1, '#d87748'); R(a + 1, y - 1, 2, 1, '#b9552b');
  }
}

// The pennants take the same colour as in the forum itself, faded when favour is low. Each offer has a tablet
// and the seal of its patron. The gold tablets are for the school by name.
function vilForumNotices(R, p, offers, favour, t, gust) {
  for (const k in VIL_PATRONS) {
    const { door, colour } = VIL_PATRONS[k], x = p.x + door, y = p.y + 23;
    const c = favour && favour[k] < 35 ? mixHex(colour, '#8a8478', 0.55) : colour;
    const sway = gust * (0.7 + 0.3 * Math.sin(t * 4 + x)) > 0.4 ? 1 : 0;
    R(x, y, 4, 4, c); R(x, y, 4, 1, shade(c, 1.25)); R(x + 1, y + 2, 2, 1, '#efbc55');
    R(x + sway, y + 4, 4, 1, c); R(x + sway, y + 5, 1, 1, c); R(x + 3 + sway, y + 5, 1, 1, c);
  }
  for (let i = 0; i < Math.min(offers.length, 8); i++) {
    const c = offers[i], x = p.dx - 13 + (i % 4) * 7, y = p.y + 25 + Math.floor(i / 4) * 5;
    R(x, y, 5, 4, c.asked ? '#e8b545' : '#f1ead8'); R(x + 1, y + 1, 3, 1, c.asked ? '#95541d' : '#ab9678');
    const seal = VIL_PATRONS[c.patron];
    R(x + 3, y + 2, 2, 1, '#573525'); R(x + 3, y + 3, 2, 1, seal ? seal.colour : '#a02d22');
  }
}

// The windows of the lower floor are also the places a lamp can be lit. Even the narrow house has one,
// between the frame of its door and the corner of its wall. The shops have a counter there instead.
function vilHouseWindows(p) {
  const { x, w, kind } = p;
  if (kind === 2) return [];
  if (kind === 0) return w === 20 ? [x + 3] : [x + 5, x + w - 8];
  if (w < 40) return [x + 6, x + w - 9];
  const inner = kind === 3 ? 15 : 13;
  return [x + 6, x + inner, x + w - inner - 3, x + w - 9];
}

// A porch round the door of the big house, and inside the roof a shaded walk, two planted urns and a pool.
function vilHouseCourt(R, p, season) {
  const x = p.dx, y = p.y, eave = y + p.r, base = y + p.h;
  R(x - 14, y + 6, 28, 18, '#70301d'); R(x - 13, y + 7, 26, 16, '#584333');
  R(x - 12, y + 10, 24, 12, '#b59670'); R(x - 10, y + 11, 20, 10, '#e1cda3');
  for (let a = x - 11; a <= x + 9; a += 5) {
    R(a, y + 7, 2, 4, '#c4af8d'); R(a, y + 7, 1, 4, '#f4e3c2'); R(a, y + 21, 2, 2, '#f4e3c2');
  }
  for (const a of [x - 10, x + 7]) {
    R(a, y + 16, 3, 3, '#a44f2c'); R(a, y + 16, 3, 1, '#e29b5a');
    R(a, y + 13, 3, 3, '#3b542b'); R(a + 1, y + 12, 1, 3, season === 3 ? '#ecf4fa' : '#94ab48');
    if (season === 2) R(a, y + 14, 2, 1, '#dc9229');
  }
  R(x - 6, y + 12, 12, 8, '#98744f'); R(x - 6, y + 12, 12, 7, '#fff0cd');
  R(x - 5, y + 13, 10, 5, season === 3 ? '#bbd6e4' : '#4995a3'); R(x - 5, y + 13, 10, 1, season === 3 ? '#a0becd' : '#366c7d');
  R(x - 4, y + 17, 8, 1, season === 3 ? '#f2f8ff' : '#91d1ca'); R(x + 1, y + 15, 3, 1, '#d7eff4');
  R(x - 14, y + 23, 28, 1, '#e1a17a');
  for (const a of [x - 9, x + 6]) {
    R(a, eave + 3, 3, base - eave - 3, '#bfaa87'); R(a, eave + 3, 2, base - eave - 4, '#fff4d9');
    for (const b of [eave + 2, base - 2]) R(a - 1, b, 5, 1, '#f0dfc0');
  }
  for (let i = 0; i < 5; i++) {
    const a = x - 11 + 2 * i, b = eave + 1 - i;
    R(a, b, 22 - 4 * i, 1, '#fff4db'); R(a + 2, b, 18 - 4 * i, 1, '#c6b28d');
  }
  R(x - 2, eave - 1, 4, 2, '#ae742f'); R(x - 1, eave - 1, 2, 1, '#ffdc76');
}

// The shop fronts face the street beside their doors. One has loaves on its board, the other jars of oil.
// After dark the shutters close over the same opening, under the striped cloth.
function vilShop(R, p, shut, mark) {
  const x = p.x + 5, y = p.y + p.h, w = p.w - 22, bread = p.trade === 'bread';
  if (shut) {
    R(x, y - 9, w, 4, '#684025');
    for (let a = x; a < x + w; a += 3) R(a, y - 9, 1, 4, '#986639');
    R(x, y - 8, w, 1, '#392b23'); R(x + w / 2 - 1, y - 8, 2, 2, '#b38a46');
    return;
  }
  R(x - 1, y - 10, w + 2, 10, '#4d2d19'); R(x, y - 9, w, 4, '#2f201b');
  R(x, y - 4, w, 3, '#a06e3f'); R(x - 1, y - 5, w + 2, 1, '#f1c274');
  for (let a = x + 1; a < x + w; a += 4) R(a, y - 4, 1, 3, '#754329');
  if (bread) {
    for (let a = x + 1; a + 2 < x + w; a += 4) {
      R(a, y - 7, 4, 2, '#b9662c'); R(a, y - 7, 3, 1, '#f3ac4e'); R(a + 1, y - 8, 2, 1, '#ffde8e');
    }
  } else {
    for (const a of [x, x + 5]) {
      R(a, y - 8, 3, 2, '#c76835'); R(a + 1, y - 9, 1, 4, '#dc8546'); R(a + 1, y - 8, 1, 1, '#ffcf72');
    }
  }
  const dye = bread ? '#2f6db8' : '#367759', top = y - 13;
  for (let i = 0; i < w + 2; i += 2) {
    const a = x - 1 + i, c = i % 4 ? '#f4e4c3' : dye;
    R(a, top, 2, 4, c); R(a, top, 2, 1, shade(c, 1.16)); R(a, top + 3, 2, 1, shade(c, 0.73));
  }
  mark(x - 1, top, w + 2, 3, 3);
}

// A water butt in the alley, bound with two iron hoops.
function vilButt(R, x, base, height) {
  const y = base - height;
  R(x, y, 4, height, '#59351e'); R(x + 1, y + 1, 2, height - 1, '#9a6234');
  R(x, y, 4, 1, '#cb924c'); R(x + 1, y, 2, 1, '#52656a');
  for (const b of [y + 1, base - 2]) { R(x, b, 4, 1, '#443a30'); R(x + 1, b, 1, 1, '#ab9784'); }
}

// A second floor of timber and plaster, with the ends of the joists showing below the beam.
function vilHouseUpper(R, p, season, sill) {
  const x = p.x, y = p.y + p.r, end = x + p.w;
  R(x + 2, y + 5, p.w - 4, 2, '#624029'); R(x + 2, y + 5, p.w - 4, 1, '#99623b');
  for (let a = x + 3; a < end - 3; a += 7) {
    R(a, y, 1, 6, '#754128'); R(a, y + 6, 2, 2, '#583520');
    if (a + 5 >= end - 2) break;
    R(a + 3, y + 2, 3, 3, '#493324'); R(a + 4, y + 2, 1, 3, '#ae7950');
  }
  // A box of flowers on the last sill. In winter only the dark leaves show through the snow.
  const b = p.y + p.h - 4;
  R(sill - 2, b, 7, 3, '#773719');
  R(sill - 1, b + 1, 4, 1, '#aa4a26'); R(sill - 2, b, 7, 1, '#445524');
  for (let j = 0; j < 3; j++) {
    const a = sill - 2 + j * 3;
    R(a, b, j === 1 ? 2 : 1, 1, season === 3 ? '#e9f2fa' : ['#ff9896', '#ffe982', '#eb932f'][season]);
    if (j !== 1) R(a, b - 1, 1, 1, '#6d893c');
  }
}

function vilHouseDoor(R, p, i) {
  const cx = vilThreshold(p), base = p.y + p.h;
  const w = p.w === 20 ? 4 : p.kind === 3 ? 8 : 6, h = p.kind === 3 ? 11 : p.kind === 1 ? 8 : 9;
  const x = cx - w / 2, y = base - h, wood = ['#7a4127', '#754c2e', '#4e6245'][i % 3];
  R(x - 1, y - 1, w + 2, h + 1, '#432b1f'); R(x, y, w, h, wood);
  R(x - 1, y - 1, w + 2, 1, '#81532e'); R(x, y, w, 1, '#50311d');
  for (let a = x; a < x + w; a += 2) R(a, y + 1, 1, h - 1, shade(wood, 1.23));
  R(cx, y + 1, 1, h - 1, '#432b1f'); R(cx - 1, base - 4, 1, 1, '#ffcc61');
  if (p.kind === 3) {
    R(cx + 1, base - 4, 1, 1, '#ffcc61');
    for (const b of [y + 2, base - 2]) for (const a of [x, x + w - 2]) R(a, b, 2, 1, '#392820');
  }
}

// Travertine slabs with a border of red tesserae. Larger towns add a pair of lozenges.
function vilSquarePaving(R, size) {
  const red = '#a36145', chalk = '#f4e5c6';
  R(254, 92, 92, 60, '#b5a98e');
  for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) {
    const a = 254 + i * 10 - (j % 2) * 5, x = Math.max(a, 254), y = 92 + j * 6, w = Math.min(a + 9, 346) - x;
    const n = Math.floor(wildHash(i, j, 227) * 12);
    R(x, y, w, 5, ['#d5caae', '#c9bea4', '#d3c6aa', '#dcd0b5'][n % 4]);
    R(x, y, w, 1, '#e3d6b9');
    if (n < 3 && w > 4) R(x + 1, y + 3, 2, 1, '#bdb095');
  }
  for (const y of [93, 149]) {
    R(255, y, 90, 2, red); R(256, y, 88, 1, '#cd9364');
    for (let x = 258; x < 344; x += 6) R(x, y, 2, 2, chalk);
  }
  for (const x of [255, 343]) {
    R(x, 93, 2, 58, red); R(x, 94, 1, 56, '#cd9364');
    for (let y = 96; y < 149; y += 6) R(x, y, 2, 2, chalk);
  }
  if (size) for (const x of [279, 313]) {
    R(x - 2, 119, 5, 3, red); R(x - 1, 118, 3, 5, red); R(x - 1, 119, 3, 3, chalk);
    if (size < 2) continue;
    R(x, 120, 1, 1, '#475d60');
    for (const a of [-1, 1]) {
      R(x + a * 3, 120, 1, 1, red); R(x, 120 + a * 3, 1, 1, red);
    }
  }
}

// The old magistrate in his toga. A prosperous town gilds him, but leaves the plinth in stone.
function vilMagistrate(R, gold) {
  const lit = gold ? '#fff198' : '#fff2d2', mid = gold ? '#e7ad38' : '#b7b4a9', low = gold ? '#a76524' : '#76736a';
  const edge = gold ? '#773e19' : '#625947';
  R(293, 93, 6, 5, edge); R(292, 96, 8, 5, edge); R(293, 101, 6, 2, edge);
  R(299, 97, 3, 2, edge); R(300, 95, 2, 2, edge);
  R(291, 106, 10, 2, '#89775f'); R(292, 103, 8, 3, '#b7a88c'); R(291, 103, 10, 1, '#ffefc9');
  R(294, 104, 4, 2, '#806045'); R(295, 104, 2, 1, '#e6bb64');
  R(294, 93, 4, 4, low); R(294, 93, 3, 3, mid); R(294, 93, 4, 1, lit);
  R(296, 94, 1, 1, low); R(294, 94, 1, 2, lit);
  R(293, 97, 6, 3, mid); R(294, 99, 4, 4, low); R(293, 97, 1, 3, lit);
  R(294, 100, 1, 3, lit); R(296, 99, 1, 4, mid); R(298, 97, 3, 1, low); R(300, 95, 1, 2, lit);
  for (let i = 0; i < 3; i++) R(297 - i, 97 + i, 2, 1, lit);
}

// A stepped lip in pale stone, with a bronze bowl above the water. In winter its streams hang as icicles.
function vilFountain(R, ell, ice) {
  ell(297, 122, 12, 8, 'rgba(62,44,24,.28)');
  ell(296, 121, 11, 7, '#766754'); ell(296, 120, 11, 7, '#b39879');
  for (let x = 286; x <= 306; x += 4) R(x, 123 - Math.floor(Math.abs(x - 296) / 3), 1, 4, '#8d775c');
  ell(296, 118, 11, 7, '#ead8b9'); ell(296, 118, 10, 6, '#fff2d1');
  ell(296, 118, 9, 5, ice ? '#9bb8ce' : '#256677'); ell(296, 119, 9, 4, ice ? '#c7deed' : '#4798a9');
  ell(295, 119, 7, 3, ice ? '#e0eff6' : '#65bdc5');
  R(292, 123, 8, 1, ice ? '#f6fbff' : '#abebe1'); R(294, 119, 6, 1, ice ? '#abccdf' : '#3c848d');
  R(294, 112, 4, 7, '#867454'); R(294, 113, 3, 6, '#c7ab7a'); R(294, 114, 1, 4, '#fff2cc');
  R(292, 111, 8, 2, '#704124'); R(293, 112, 6, 1, '#ce8637'); R(291, 110, 10, 1, '#f4c068');
  R(293, 110, 4, 1, '#fff0a7'); R(294, 109, 4, 1, '#996235');
  if (ice) {
    R(292, 109, 8, 1, '#faffff'); R(295, 108, 2, 1, '#c5e1f3');
    for (const x of [292, 299]) { R(x, 110, 1, 5, '#edf7ff'); R(x + 1, 110, 1, 3, '#b7d9ed'); }
    R(289, 118, 4, 1, '#ffffff'); R(300, 120, 3, 1, '#ffffff');
  }
}

// The wind carries both streams to the lee side of the basin. A bright drop falls down each in turn.
function vilFountainWater(R, t, gust) {
  const wind = gust * (0.6 + 0.4 * Math.sin(t * 5.3));
  R(295, 108, 2, 2, '#ade0ec'); R(295 + wind * 2, 108, 1, 1, '#ffffff');
  for (const d of [-1, 1]) {
    const side = 295.5 + d * 4, phase = Math.floor(t * 12 + d * 2 + 9) % 9;
    for (let i = 0; i < 9; i++) {
      const x = side + d * Math.min(2, i * 0.6) + wind * i * 0.25;
      R(x, 110 + i, 1, 1, phase === i ? '#ffffff' : i < 5 ? '#a6dfed' : '#78cbda');
    }
    const x = side + d * 2 + wind * 2;
    R(x - 1, 119, 3, 1, '#f6ffff'); R(x - (phase >> 2), 120, 1 + (phase >> 2), 1, '#aae5eb');
    if (wind > 0.3) R(side + d + wind * phase * 0.6, 110 + phase, 1, 1, '#d6ecf8');
  }
}

// The little beds by the granary are planted in the same rows as the long ones below the market.
function vilGardenBed(R, x, y, small, season, i) {
  const w = small ? 8 : 10, h = small ? 5 : 9;
  R(x, y, w, h, '#644321'); R(x, y, w, 1, '#ad7743');
  for (let b = y + 1; b < y + h; b += 4) {
    R(x + 1, b, w - 2, 2, '#905831');
    if (season === 3) continue;
    for (let a = x + 1; a <= x + w - 3; a += 3) {
      const leaf = season === 2 ? '#b79535' : i % 2 ? '#638d38' : '#92b746';
      R(a, b + 1, 2, 2, '#3c5122'); R(a, b, 2, 2, leaf);
      R(a + 1, b + 1, 1, 1, season === 2 ? '#ffa32a' : season === 1 && i % 2 ? '#ed5538' : '#c6db64');
    }
  }
}

// Light catches the upper left of each clump, leaving deep pockets between them. The orchard
// uses the same brush as the trees of the streets, in a smaller compass.
function vilLeaves(R, ell, x, y, r, dark, light) {
  // Only colours in hex put the leaves on the sheet of what a walker passes behind.
  const rim = hexShade(dark, 0.67), flash = hexShade(light, 1.23), d = Math.floor(r / 2);
  ell(x, y + 1, r, r - 1, rim); ell(x, y, r, r - 1, dark);
  for (const [dx, dy] of [[d, 1], [0, d - 1], [-d, 1], [d - 1, 1 - d], [1 - d, -d]]) {
    const u = x + dx, v = y + dy, hi = dx <= 0 || dy < 0;
    ell(u, v, d, d, dark);
    ell(u - 1, v - 1, d - 1, d - 1, hi ? light : rim);
    R(u - 1, v - d + 1, 2, 1, hi ? flash : light);
  }
  R(x + d, y + d, 2, 1, rim); R(x - d, y + d, 1, 1, rim); R(x, y - 1, 2, 1, light);
}

function vilBareTree(R, x, base, r) {
  const wood = '#654128', edge = '#99704e';
  R(x - 1, base - 2 * r, 2, 2 * r + 1, wood); R(x - 1, base - 2 * r, 1, 2 * r, edge);
  for (const d of [-1, 1]) {
    const y = base - r + (d < 0 ? 1 : -1);
    for (let k = 0; k < r - 1; k++) R(x + d * k, y - (k >> 1), 1, 2, wood);
    const tip = x + d * (r - 2), b = y - ((r - 2) >> 1);
    R(tip, b - 2, 1, 3, wood); R(tip + d, b - 3, 1, 2, edge);
    R(x + d * 2, y - 3, 1, 3, wood); R(Math.min(x, x + d * 2), y - 1, 2, 1, '#eef6fa');
  }
  R(x + 1, base - 2 * r + 1, 1, 2, wood); R(x + 2, base - 2 * r, 1, 2, edge);
}

function vilHive(R, x, y) {
  R(x, y + 2, 5, 5, '#966031'); R(x + 1, y, 3, 2, '#ce9139');
  for (let i = 1; i <= 5; i += 2) { R(x, y + i, 5, 1, '#e3b850'); R(x, y + i, 2, 1, '#ffe183'); }
  R(x + 2, y + 5, 1, 2, '#412817'); R(x - 1, y + 7, 7, 1, '#715031');
}

// The pig stands behind the near rail of the pen.
function vilPigPen(R, x, y) {
  R(x, y, 8, 6, '#895430'); R(x, y, 8, 1, '#d69752');
  R(x + 1, y + 2, 5, 3, '#c67b71'); R(x + 1, y + 2, 4, 2, '#f3b09d');
  R(x + 4, y + 1, 1, 2, '#eb948e'); R(x + 5, y + 2, 1, 1, '#432320'); R(x + 6, y + 3, 1, 1, '#ffb7a6');
  for (const a of [x, x + 7]) { R(a, y, 1, 6, '#59351e'); R(a, y, 1, 1, '#f6c280'); }
  R(x, y + 5, 8, 1, '#cd8944');
}

// Reed beds on the bank, pale gravel under the shallows and a shelf of ice in winter.
function vilPond(R, ell, ice) {
  ell(381, 178, 17, 6, '#506831'); ell(381, 177, 16, 5, '#907344');
  ell(381, 177, 15, 4, ice ? '#93b4ca' : '#305e6f');
  ell(381, 178, 15, 3, ice ? '#c1dbea' : '#4996ac');
  ell(380, 178, 12, 2, ice ? '#e1eff3' : '#6cb8c4');
  for (const [x, y] of [[375, 173], [392, 174], [368, 179], [376, 181], [389, 181]]) {
    R(x, y, 3, 1, '#bda274'); R(x + 1, y, 1, 1, '#e6d3a9');
  }
  if (ice) {
    R(372, 178, 6, 1, '#a9c3d6'); R(377, 179, 2, 1, '#a9c3d6'); R(385, 176, 5, 1, '#eef5f9');
    R(389, 179, 4, 1, '#a9c3d6'); R(376, 175, 3, 1, '#f6fafc');
  } else {
    R(376, 175, 7, 1, '#4c929e'); R(383, 176, 8, 1, '#74bbd3'); R(374, 179, 5, 1, '#c2e9e3');
    for (const [x, y] of [[368, 177], [371, 179], [391, 178]]) {
      R(x, y, 3, 1, '#3b6544'); R(x + 1, y - 1, 2, 1, '#91ad40');
    }
  }
}

function vilDucks(R, t, dark, ice) {
  const still = dark || ice, front = !still && Math.sin(t * 0.22) > 0;
  for (const i of front ? [1, 0] : [0, 1]) {
    const a = t * 0.22 + i * 3.3, x = still ? 375 + i * 10 : Math.round(381 + Math.cos(a) * (9 - i * 3));
    const y = still ? 177 : Math.round(177 + Math.sin(a) * 2), d = still ? (i ? -1 : 1) : Math.sin(a) < 0 ? 1 : -1;
    const coat = i ? '#92613f' : '#fff2d7', head = i ? '#265643' : '#fff8eb';
    if (ice) { R(x - 1, y, 1, 1, '#ac6825'); R(x + 1, y, 1, 1, '#ac6825'); }
    else {
      R(x - 2, y, 5, 1, '#285e6e');
      if (!dark) R(x - d * 4 - 1, y, 3, 1, '#bde7e8');
    }
    R(x - 2, y - 2, 5, 2, coat); R(x - d * 2, y - 3, 1, 1, coat);
    R(x - 1, y - 2, 2, 1, i ? '#dbc79c' : '#d9bd91');
    const hx = x + (dark ? 0 : d * 2), hy = y - (dark ? 3 : 4);
    R(hx - (d < 0 ? 1 : 0), hy, 2, 3, head);
    if (!dark) { R(hx + d, hy + 1, 1, 1, '#2e211a'); R(hx + d * 2, hy + 2, 1, 1, '#f09a24'); }
  }
}

// On the map a pigeon is five dots long. Its head dips to the stones, and the wings fold up
// between strokes as it leaves. The smaller sparrows have the same flight over the tiles.
function vilBird(R, x, y, left, fly, t, sparrow, pale) {
  const d = left ? -1 : 1, beat = Math.sin(t * 22) > 0;
  const back = sparrow ? '#6e503a' : pale ? '#ebe7d6' : '#7b849c', breast = sparrow ? '#d9b98b' : '#c6d4dd';
  if (fly) {
    R(x - 1, y, 3, 1, back);
    for (const side of [-1, 1]) {
      R(x + side, y - 1, 1, 1, breast); R(x + side * 2, y - (beat ? 2 : 0), 1, 1, back);
      if (!sparrow) R(x + side * 3, y - (beat ? 2 : 0), 1, 1, breast);
    }
    return;
  }
  const dip = Math.sin(t * 5) > 0.5;
  R(x - 1, y - 1, 3, 1, breast); R(x - 1, y - 2, 3, 1, back);
  R(x - d * 2, y - 2, 1, 1, sparrow ? '#503025' : '#505066');
  R(x + d, y - (dip ? 2 : 3), 1, 1, sparrow ? '#412b20' : '#355865');
  R(x + d * 2, y - (dip ? 1 : 2), 1, 1, '#b27232');
}

// The dog running with the children. The far paws go forward as the near ones go back.
function vilTownDog(R, x, y, left, t) {
  const d = left ? -1 : 1, step = Math.sin(t * 18) > 0 ? 1 : 0;
  R(x - 4, y + 1, 8, 1, 'rgba(60,37,18,.22)');
  for (const u of [-2, 2]) {
    R(x + u - step, y - 1, 1, 2, '#55341e'); R(x + u + step, y - 1, 1, 2 - step, '#ad6330');
  }
  R(x - 3, y - 4, 7, 3, '#9f5b2d'); R(x - 2, y - 4, 4, 1, '#cc8441');
  R(x + d * 2, y - 4, 1, 3, '#fff0c9'); R(x + d * 3 - 1, y - 6, 3, 3, '#b27136');
  R(x + d * 2, y - 6, 1, 2, '#60301c'); R(x + d * 4, y - 5, 1, 1, '#331c18');
  R(x + d * 5, y - 4, 1, 1, '#422318'); R(x - d * 4, y - 5, 1, 2, '#844423');
  R(x - d * 5, y - 5 - step, 1, 1, '#ffe2b1');
}

// Everything that does not move, drawn once.
function villageLayer() {
  // What you have built shows on the map, so the map is painted again whenever a level changes.
  const F = (typeof G !== 'undefined' && G && G.fac) || {}, SM = (typeof G !== 'undefined' && G && G.smith) ? (G.smith.level | 0) : 0;
  const SE = typeof seasonNo === 'function' && typeof G !== 'undefined' && G ? seasonNo(G.day) : 0, TS = townSize();      // spring, summer, autumn, winter; and how great a town
  const key = [F.barracks, F.ground, F.infirmary, F.baths, F.stores, F.stables, F.eagle, SM, SE, TS].map(v => v | 0).join('');
  if (vil.layer && vil.layer.width === VILLAGE.W * VILLAGE.S && vil.layerKey === key) return vil.layer;
  if (vil.layerKey !== key) vil.grid = null;      // what stands in the way may have changed with it
  vil.layerKey = key;
  const GR = ['#7e9a4b', '#869a48', '#8a9250', '#7c8c5a'][SE], GR1 = ['#718c42', '#7a8a40', '#7c8246', '#6e7e50'][SE], GR2 = ['#8eab58', '#98a852', '#a09a58', '#8c9a6c'][SE];      // the grass of the season
  const cv = document.createElement('canvas'); cv.width = VILLAGE.W * VILLAGE.S; cv.height = VILLAGE.H * VILLAGE.S;
  let ctx = cv.getContext('2d'); ctx.setTransform(VILLAGE.S, 0, 0, VILLAGE.S, 0, 0); ctx.imageSmoothingEnabled = false;
  // What each dot of the picture is, for the snow that will lie on it (see the foot of this function): 1 the lit slope
  // of a roof, 5 its shaded slope, 2 the face of a wall, 3 an awning, 4 a tree that keeps its leaf, 6 a bed of the kitchen garden; and nothing for the
  // ground and whatever else there is, which the snow tells apart by its colour. A dot is whatever was painted on it last
  // (cur: what is being painted now), and a wash laid thinly over something does not change what it is.
  const cover = new Uint8Array(VILLAGE.W * VILLAGE.H); let cur = 0;
  // And where the foot of it is, for whatever stands up from the ground and can be walked behind (stands; foot: what is
  // being painted now stands there, two dots below the last row of it, as a man's place is two below his feet): a
  // tree, the well, a bench. Whoever is painted on the map with his own place further up it is behind such a thing,
  // and is not painted on its dots (drawVillage: behind).
  const stands = new Uint8Array(VILLAGE.W * VILLAGE.H); let foot = 0;
  const mark = (x, y, w, h, v) => { const x0 = Math.max(0, Math.round(x)), x1 = Math.min(VILLAGE.W, Math.round(x) + Math.round(w)), y0 = Math.max(0, Math.round(y)), y1 = Math.min(VILLAGE.H, Math.round(y) + Math.round(h)); if (x1 > x0) for (let yy = y0; yy < y1; yy++) { cover.fill(v, yy * VILLAGE.W + x0, yy * VILLAGE.W + x1); if (foot) stands.fill(foot, yy * VILLAGE.W + x0, yy * VILLAGE.W + x1); } };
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
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 13;
    vilGardenBed(R, x, 176, false, SE, i); mark(x, 176, 10, 9, 6);
  }
  cur = 4;
  for (let x = 6; x < 584; x += 5) {
    const h = 3 + Math.round(rnd(x, 2));
    R(x, 5, 6, h, '#304f26'); R(x, 5, 5, h - 1, x % 15 < 5 ? '#42672c' : '#4a7a36');
    R(x + 1, 5, 3, 1, '#729840'); R(x + 3, 6, 1, 1, '#84ad59');
    if (SE < 2 && rnd(x + 9, 1) > 0.85) R(x + 2, 6, 1, 1, '#ffada8');
  }
  cur = 2;
  for (let i = 0; i < 5; i++) {
    const x = 239 + i * 12, y = 181;
    foot = y + 2; ell(x + 1, y + 1, 5, 2, 'rgba(0,0,0,.2)');
    if (SE === 3) { vilBareTree(R, x, y, 5); continue; }
    R(x, y - 4, 1, 5, '#5a3c20');
    vilLeaves(R, ell, x, y - 6, 5, SE === 2 ? '#a25728' : '#446d33', SE === 2 ? '#dc9536' : '#6c993c');
    for (const [a, b] of [[-3, -6], [0, -8], [2, -5]]) {
      R(x + a, y + b, 1, 2, SE ? '#bb3321' : '#f5aaba'); R(x + a, y + b, 1, 1, SE ? '#ffb536' : '#fff2e9');
    }
  }
  foot = 184;
  for (let i = 0; i < 3; i++) vilHive(R, 328 + i * 8, 175);
  foot = 0;
  vilPond(R, ell, SE === 3);
  for (const [x, y] of [[366, 176], [369, 180], [395, 175], [392, 181]]) {
    foot = y + 2;
    R(x, y - 4, 1, 5, '#51652d'); R(x + 1, y - 3, 1, 4, SE === 3 ? '#aa8946' : '#97ac45');
    R(x, y - 6, 1, 2, '#854826'); R(x - 1, y - 2, 1, 2, '#739337');
  }
  foot = 0; cur = 0;
  vilStreets(R, TS);
  for (let i = 0; i < 26; i++) {                 // bushes and clumps of wild flowers on the open ground, kept off the streets
    const bx = 8 + rnd(i * 17 + 5, 572), by = [14, 40, 58, 92, 110, 128, 146, 174][i % 8] + rnd(i * 3 + 1, 8);
    if ((by > 70 && by < 96) || (by > 148 && by < 172) || (bx > VIL_BEND[0] - 8 && by > 66 && by < 176) || VIL_DOORS.some(p => bx > p.x - 6 && bx < p.x + p.w + 6 && by > p.y - 6 && by < p.y + p.h + 8) || (bx > 250 && bx < 350 && by > 88 && by < 156)) continue;
    if (i % 3 === 0) { ell(bx + 1, by + 1, 4, 2, 'rgba(0,0,0,.18)'); ell(bx, by - 1, 4, 3, SE === 2 ? '#8a7a36' : SE === 3 ? '#4a6436' : '#4a7a36'); ell(bx - 1, by - 2, 2, 2, SE === 2 ? '#a8963f' : SE === 3 ? '#5a7848' : '#63903f'); if (i % 2 && SE < 2) R(bx + 1, by - 1, 1, 1, '#e06a8a'); }
    else if (SE < 2) for (let q = 0; q < 5; q++) R(bx + rnd(i + q * 7, 7), by + rnd(i * 5 + q, 4), 1, 1, [['#f2e6a0', '#f4f4f0'], ['#e8a0a0', '#b9a0e0'], ['#f4f4f0', '#e06a8a']][i % 3][q % 2]);
  }
  // the square, paved, with the fountain in it
  vilSquarePaving(R, TS);
  cur = 2; foot = 109; vilMagistrate(R, TS >= 3);
  foot = 129; vilFountain(R, ell, SE === 3);
  if (TS >= 2) for (const [x, y] of [[260, 99], [329, 99], [258, 145], [336, 145]]) {
    foot = y + 5;
    R(x, y, 5, 4, '#944728'); R(x, y, 3, 3, '#c36735'); R(x - 1, y, 7, 1, '#e59a53');
    cur = 4; R(x, y - 4, 5, 4, '#385633'); R(x + 1, y - 5, 3, 4, '#628337'); cur = 2;
    if (SE < 3) { R(x, y - 3, 1, 1, '#ffad87'); R(x + 3, y - 4, 1, 1, '#ffdb65'); }
  }
  for (const [x, y] of VIL_BENCHES) {
    foot = y + 6;
    R(x, y + 4, 13, 2, 'rgba(72,46,25,.2)');
    for (const a of [x + 1, x + 9]) { R(a, y + 2, 2, 3, '#5e3921'); R(a, y + 3, 1, 2, '#a16c3a'); }
    R(x, y, 12, 3, '#6b4128'); R(x, y, 12, 1, '#e0ae6c'); R(x, y + 1, 11, 1, '#ad7340');
    for (const a of [x + 1, x + 10]) R(a, y, 1, 1, '#855726');
    if (SE === 3) R(x + 2, y, 6, 1, '#ebf3f8');
  }
  // Flower trough, market crates and the posts that carry the washing.
  foot = 72;
  R(468, 67, 8, 4, '#66391c'); R(468, 68, 8, 1, '#b67c42'); R(469, 69, 6, 1, '#936030');
  cur = 4;
  for (let k = 0; k < 4; k++) {
    const x = 468 + k * 2;
    R(x, 65 + k % 2, 2, 2, '#415d2c');
    if (SE < 3) R(x, 65 + k % 2, 1, 1, SE === 2 ? '#e78927' : ['#ed7685', '#ffe982', '#ba98e6', '#ffa8aa'][k]);
  }
  cur = 2;
  for (const [x, y] of [[138, 140], [141, 135]]) {
    foot = y + 8;
    R(x, y, 7, 7, '#5b341d'); R(x, y, 6, 6, '#ab7341'); R(x, y, 7, 1, '#dbab6c');
    for (let k = 1; k <= 5; k++) R(x + k, y + k, 1, 1, '#704625');
    R(x, y + 5, 6, 1, '#dc9c54');
  }
  foot = 125; R(238, 113, 13, 1, '#3a2a1c');
  for (const x of [238, 250]) { R(x, 112, 1, 12, '#5a4326'); R(x, 112, 1, 1, '#dfae6a'); }

  // The well with its bucket, and a cart loaded with bound sheaves.
  foot = 183;
  R(125, 176, 10, 6, '#756453'); R(126, 176, 8, 5, '#b19770'); R(125, 176, 10, 1, '#f6dda9');
  R(127, 177, 6, 2, '#33474d'); R(128, 178, 4, 1, '#5493a0'); R(125, 179, 10, 1, '#e5c594');
  for (const x of [125, 133]) { R(x, 171, 2, 7, '#54341d'); R(x, 171, 1, 7, '#aa7441'); }
  R(124, 170, 12, 2, '#643e26'); R(124, 170, 12, 1, '#cc9048'); R(129, 170, 1, 5, '#dcc183');
  R(128, 174, 3, 3, '#794525'); R(128, 174, 3, 1, '#dba160');
  foot = 180;
  R(214, 171, 14, 5, '#693819'); R(214, 171, 14, 1, '#d8a059'); R(215, 173, 12, 1, '#b47240');
  for (const x of [215, 222]) {
    R(x, 174, 5, 5, '#422819'); R(x + 1, 175, 3, 3, '#905632'); R(x + 2, 176, 1, 1, '#d9ad71');
    R(x, 168, 5, 3, '#d6a145'); R(x, 168, 5, 1, '#ffe385'); R(x + 2, 168, 1, 3, '#946126');
  }
  foot = 0; cur = 0;

  // ----- buildings -----
  // The far slope takes the sun, the near slope lies in shade. The ridge is raised over both.
  const tiles = (x, y, w, h, base) => {
    const mid = Math.floor(h / 2), end = x + w, eave = y + h - 1, ridge = y + mid;
    const straw = base === '#9a7a42', wood = base === '#8a6a3a', slate = base === '#4f4a58' || base === '#5d5864';
    const ink = shade(base, 0.49), rim = shade(base, 1.43);
    for (const side of [0, 1]) {
      const top = side ? ridge : y, depth = side ? h - mid : mid, c = shade(base, side ? 0.87 : 1.1);
      const seam = shade(c, 0.78), edge = shade(c, 1.23), face = shade(c, 1.08);
      R(x, top, w, depth, c);
      if (straw) {
        // Bound sheaves, with the ends of the stalks showing below each lashing.
        for (let u = x + 1; u < end - 1; u++) {
          const n = wildHash(u, top, 1710), len = Math.max(1, Math.floor(depth * (0.35 + n * 0.62)));
          R(u, top + depth - len, 1, len, n > 0.74 ? edge : n < 0.36 ? seam : face);
        }
        if (depth > 6) {
          const v = top + (depth >> 1);
          R(x, v, w, 1, seam);
          for (let u = x + 3; u < end - 2; u += 8) { R(u, v - 1, 1, 3, ink); R(u + 1, v - 1, 1, 2, edge); }
        }
      } else {
        // Shingles break joint. A channel of clay runs straight down to a hollow mouth at the eave.
        const flat = wood || slate, step = flat ? 5 : 4;
        for (let v = top, row = 0; v < top + depth; v += 4, row++) {
          const len = Math.min(4, top + depth - v);
          R(x, v, w, 1, seam);
          for (let u = x + (flat && row % 2 ? 2 : 0); u < end - 1; u += step) {
            const n = wildHash(u, v, 1711), span = Math.min(step - 1, end - 1 - u);
            R(u, v, 1, len, seam);
            if (len > 1 && n < 0.26) R(u + 1, v + 1, span, len - 1, n < 0.08 ? shade(c, 0.88) : face);
            if (flat) R(u + 1, v + len - 1, span, 1, n > 0.65 ? edge : face);
            else R(u + 1, v, 1, len, n < 0.24 ? face : edge);
          }
        }
      }
    }
    R(x, y, w, 1, rim); R(x, y, 1, h, shade(base, 1.18)); R(end - 1, y, 1, h, ink);
    R(x, eave, w, 1, ink);
    for (let u = x + 1; u < end - 2; u += straw ? 3 : 4) R(u, eave - 1, 2, 1, straw ? '#cca45b' : shade(base, 1.13));
    R(x, ridge - 1, w, 3, ink); R(x, ridge - 1, w - 1, 2, shade(base, 1.2));
    for (let u = x; u < end; u += 7) {
      R(u, ridge - 1, Math.min(6, end - u), 1, rim);
      R(u, ridge, 1, 1, shade(base, 0.8));
    }
    mark(x, y, w, mid, 1); mark(x, ridge, w, h - mid, 5);
  };
  const wall = (x, y, w, h, c) => { R(x, y, w, h, c); for (let q = 0, n = Math.floor(w * h / 110); q < n; q++) R(x + 1 + rnd(x + q * 5, w - 6), y + 3 + rnd(y + q * 11, h - 6), 3 + (q % 3), 1 + (q % 2), q % 2 ? shade(c, 0.94) : shade(c, 1.05)); R(x, y, w, 1, shade(c, 0.74)); R(x, y + 1, w, 2, 'rgba(30,18,8,.16)'); R(x, y + h - 2, w, 2, shade(c, 0.84)); R(x, y + h - 3, w, 1, 'rgba(60,40,20,.12)'); R(x, y, 1, h, shade(c, 0.88)); R(x + w - 1, y, 1, h, shade(c, 0.88)); mark(x, y, w, h, 2); };      // plaster patched and faded, shade under the eaves, dirt at the foot
  const door = (p, w, h, c) => { const x = p.dx - Math.floor(w / 2), y = p.y + p.h - h; R(x - 1, y - 1, w + 2, h + 1, '#5a4326'); R(x, y, w, h, c || '#3a2416'); R(p.dx - 5, p.y + p.h, 10, 2, '#b8a888'); };
  const win = (x, y) => { R(x - 1, y, 1, 4, '#6f5140'); R(x + 3, y, 1, 4, '#6f5140'); R(x, y, 3, 4, '#3a2e24'); R(x, y, 3, 1, '#8a7a5a'); R(x - 1, y + 4, 5, 1, '#cfc4a8'); };      // shutters, and a sill
  // The deep shade where a building meets the ground stays put. The longer shadow moves with the sun.
  const shadow = ({ x, y, w, h }) => {
    const foot = y + h;
    R(x + 1, foot, w, 1, 'rgba(46,24,13,.40)');
    R(x + w, y + 2, 1, h - 2, 'rgba(46,24,13,.38)');
    R(x + w + 1, y + 3, 2, h - 2, 'rgba(49,29,22,.18)');
    R(x + 2, foot + 1, w + 1, 1, 'rgba(54,33,17,.26)');
    R(x + 3, foot + 2, w, 1, 'rgba(54,33,17,.14)');
  };
  for (const p of PLACES) {
    const { x, y, w, h } = p;
    if (p.kind !== 'market') shadow(p);      // (the market is open ground, and throws no shade but that of what stands on it)
    if (p.kind === 'villa') {
      const dx = p.dx, base = y + h, plaster = '#e8dcc0', light = '#fff2d7', stone = '#cfc3a4';
      tiles(x, y, w, 30, '#b5522e');
      vilVillaCourt(R, p, SE, mark);
      // A wing to either side. Red at the foot of the plaster, painted shutters folded back at the windows.
      cur = 2;
      wall(x + 2, y + 30, w - 4, 16, plaster);
      R(x + 2, base - 4, w - 4, 4, '#a4573f'); R(x + 2, base - 4, w - 4, 1, '#c87658'); R(x + 2, base - 1, w - 4, 1, '#763b29');
      for (const u of [x + 2, x + w - 5]) {
        R(u, y + 31, 3, 15, stone); R(u, y + 32, 1, 13, light);
        for (let v = y + 34; v < base; v += 4) R(u, v, 3, 1, '#ab9779');
      }
      for (const u of [x + 9, x + 18, x + w - 21, x + w - 12]) {
        const v = base - 11;
        R(u - 2, v - 1, 7, 1, stone); win(u, v);
        for (const a of [u - 2, u + 3]) {
          R(a, v, 2, 4, '#4f7f78'); R(a, v, 1, 3, '#6a9990'); R(a, v + 3, 2, 1, '#34574e');
        }
        R(u - 2, v + 5, 7, 1, '#b49c79'); R(u - 2, v + 4, 7, 1, light);
      }
      // The gallery stands higher than the wings. Its little tiled roof shades a lattice of oak.
      R(dx - 12, y + 25, 24, 21, '#c5af8e'); R(dx - 11, y + 25, 22, 7, '#6b3528');
      for (let u = dx - 9; u <= dx + 5; u += 7) {
        R(u, y + 26, 4, 4, '#44251c'); R(u, y + 27, 4, 2, '#98503a');
        R(u - 2, y + 26, 1, 5, light); R(u + 4, y + 26, 1, 5, stone);
      }
      R(dx - 11, y + 29, 22, 2, '#6a3e23');
      for (let u = dx - 10; u < dx + 10; u += 4) { R(u, y + 29, 1, 1, '#d09a57'); R(u + 1, y + 30, 2, 1, '#d09a57'); R(u + 3, y + 29, 1, 1, '#d09a57'); }
      R(dx - 13, y + 31, 26, 2, stone); R(dx - 13, y + 31, 26, 1, light); R(dx - 12, y + 33, 24, 1, '#977e5d');
      tiles(dx - 13, y + 21, 26, 5, '#b5522e');
      cur = 5;
      for (let u = dx - 11; u < dx + 12; u += 4) { R(u, y + 24, 2, 1, '#d57148'); R(u, y + 25, 2, 1, '#874127'); }
      cur = 2;
      // Bronze handles on the two open leaves. The worn step leads straight through to the court.
      R(dx - 11, y + 34, 22, 2, '#b39c77');
      door(p, 12, 11, '#2c1b14');
      for (const u of [dx - 6, dx + 3]) {
        R(u, base - 10, 3, 10, '#764225'); R(u, base - 10, 1, 9, '#a26939');
        R(u, base - 6, 3, 1, '#4a2e1e'); R(u + 1, base - 6, 1, 2, '#e5b759');
      }
      R(dx - 8, base, 16, 1, '#e6dcc2'); R(dx - 7, base + 1, 14, 1, '#b3a584');
      R(dx - 3, base + 1, 6, 1, '#d4c6a8');
      // A pair of columns and the clipped bays in their pots stand forward of the door.
      foot = base + 2;
      for (const u of [dx - 10, dx + 7]) {
        R(u + 2, base - 11, 2, 11, '#9e8767'); R(u, base - 12, 3, 12, stone); R(u, base - 11, 2, 10, light);
        R(u - 1, base - 12, 5, 1, light); R(u - 1, base - 1, 5, 1, '#f0e1c1');
      }
      for (const u of [dx - 14, dx + 13]) {
        R(u - 1, base - 3, 3, 3, '#924328'); R(u - 2, base - 3, 5, 1, '#e28a55'); R(u, base - 6, 1, 3, '#5b3d24');
        cur = 4; R(u - 2, base - 8, 5, 3, '#325436'); R(u - 1, base - 9, 3, 5, '#426b37');
        R(u - 1, base - 9, 2, 2, '#749647'); R(u - 2, base - 8, 1, 2, '#67823c'); cur = 2;
        }
      foot = 0; cur = 0;
    } else if (p.kind === 'ludus') {
      const bl = F.barracks | 0, il = F.infirmary | 0, dx = p.dx, base = y + h, wy = y + (bl >= 2 ? 30 : 32);
      const beam = bl ? '#aa7452' : '#77502d', pale = '#f4eedc', stone = '#cfc6b0';
      tiles(x, y, w, wy - y, bl ? '#a8482a' : '#9a7a42');
      vilSchoolYard(R, p, F, mark);
      // The front goes from timber and plaster to brick, two floors and a walk under stone columns.
      cur = 2;
      wall(x + 2, wy, w - 4, base - wy, bl >= 2 ? '#e6d6ae' : '#dccba0');
      R(x + 2, wy, w - 4, 2, bl === 3 ? '#927459' : beam);
      R(x + 2, base - 3, w - 4, 3, bl ? '#9e4e34' : '#a48455'); R(x + 2, base - 1, w - 4, 1, '#6a492e');
      if (bl >= 2) R(x + 2, wy + 6, w - 4, 1, '#b19065');
      for (const u of vilSchoolWindows(p, F)) {
        win(u, base - 11); R(u - 1, base - 12, 5, 1, beam); R(u - 1, base - 6, 5, 1, '#b09566');
        for (const a of [u - 2, u + 3]) { R(a, base - 11, 2, 4, '#804227'); R(a, base - 11, 1, 4, '#b57242'); }
        if (bl >= 2) { R(u, wy + 2, 3, 3, '#473021'); R(u, wy + 5, 3, 1, pale); }
      }
      if (bl === 3) {
        R(x + 2, wy + 1, w - 4, base - wy - 1, 'rgba(46,28,14,.27)'); R(x + 2, wy + 1, w - 4, 2, 'rgba(20,12,6,.3)');
        R(x + 1, base - 2, w - 2, 2, stone); R(x + 1, base - 2, w - 2, 1, pale);
        R(x + 1, wy - 1, w - 2, 1, pale);
      }
      const iw = il ? 9 + il * 4 : 0;
      for (const side of [-1, 1]) for (let q = 0; q < 4; q++) {
        const u = dx + (side < 0 ? -11 : 8) + side * q * 12;
        if (u < x + 2 + iw) continue;
        if (bl < 3) {
          R(u, wy + 1, 2, base - wy - 1, beam); R(u, wy + 2, 1, base - wy - 3, bl ? '#ca9169' : '#9b7346');
          for (let v = wy + 3; v < base; v += 4) R(u, v, 2, 1, bl ? '#885338' : '#53341f');
        } else {
          foot = base + 1;
          R(u + 3, wy + 2, 2, 14, 'rgba(20,12,6,.32)');
          R(u, wy + 1, 3, 16, pale); R(u, wy + 1, 1, 16, '#fffaf0'); R(u + 2, wy + 1, 1, 16, stone);
          for (const v of [wy, base - 3]) { R(u - 1, v, 5, 2, '#fbf6ea'); R(u - 1, v + 1, 5, 1, '#d6ccb6'); }
          foot = 0;
        }
      }
      // Iron straps on the gate, the red of the school under its lintel and a boss of bronze.
      door(p, 12, 12, '#281911');
      for (const u of [dx - 6, dx + 4]) {
        R(u, base - 12, 2, 12, '#86502b'); R(u, base - 11, 1, 10, '#b57b48');
        for (const v of [base - 10, base - 4]) { R(u, v, 2, 1, '#382f28'); R(u, v, 1, 1, '#d39a57'); }
      }
      R(dx - 8, base - 16, 16, 4, '#69241c'); R(dx - 8, base - 16, 16, 1, bl ? pale : '#b0824e');
      R(dx - 6, base - 15, 12, 2, '#b63821'); R(dx - 2, base - 15, 4, 3, '#e6a437'); R(dx - 1, base - 15, 2, 2, '#ffe399');
      if (bl === 3) for (let q = 0; q < 3; q++) R(dx - 9 + q * 2, wy - 2 - q, 18 - q * 4, 1, q === 2 ? '#e8b545' : pale);
      R(dx - 7, base, 14, 1, bl ? pale : '#ceb284'); R(dx - 5, base + 1, 10, 1, '#b8a888');
      // The whitewashed bay widens, gains its own door, then a tiled hood and racks of rolled linen.
      if (il) {
        const u = x + 2, cx = u + (iw >> 1);
        R(u, wy, iw, base - wy, '#f6f1e4'); R(u, wy, iw, 2, '#cfc8b4'); R(u + iw, wy, 1, base - wy, '#b8ab94');
        R(u, base - 2, iw, 2, '#ddd6c2'); R(cx, wy + 2, 1, 5, '#3f8a3a'); R(cx - 2, wy + 4, 5, 1, '#3f8a3a');
        if (il >= 2) { R(cx - 2, base - 7, 5, 7, '#41271a'); R(cx - 3, base - 8, 7, 1, '#805634'); R(cx + 2, base - 6, 1, 6, '#ab7e4c'); }
        if (il === 3) {
          R(u - 1, wy - 2, iw + 2, 2, '#c2552e'); R(u - 1, wy - 2, iw + 2, 1, '#de7652');
          for (let a = u; a < u + iw; a += 4) R(a, wy - 1, 1, 1, '#883c25');
          for (const a of [cx - 9, cx + 4]) {
            R(a, base - 5, 5, 4, '#8a6643'); R(a, base - 6, 5, 2, '#c5cfc4'); R(a + 1, base - 6, 3, 1, '#ffffff');
          }
        }
      }
      cur = 0;
    } else if (p.kind === 'market') {         // the market: the dealer's block under its awning, the potter's stall, the fruit seller's barrow, and the pen
      // its ground: trodden earth inside a fence of boards, flagged before the block
      R(x, y + 6, w, 4, '#7a5a34'); R(x, y + 6, w, 1, '#94703f'); for (let xx = x + 2; xx < x + w; xx += 5) R(xx, y + 7, 1, 3, '#5e4426');
      R(x, y + 10, w, h - 10, '#c9aa74'); for (let i = 0; i < 90; i++) R(x + rnd(i + 2100, w - 2), y + 10 + rnd(i + 2200, h - 11), 2, 1, i % 2 ? '#bb9c66' : '#d6ba86');
      for (let yy = y + 29; yy < y + h - 1; yy += 5) for (let xx = x + 24 + (((yy - y - 29) / 5) % 2 ? 0 : 4); xx < x + 72; xx += 8) R(xx, yy, Math.min(7, x + 72 - xx), 4, (xx + yy) % 3 ? '#c9c3ae' : '#b9b29c');
      // The posts take the torches at night. The dealer and his men stand clear of the hanging cloth.
      cur = 2;
      const awning = (ax, aw, c) => vilMarketAwning(R, ax, y, aw, c, mark);
      R(x + 4, y + 25, 22, 2, 'rgba(0,0,0,.18)');
      foot = y + 26; vilPotter(R, x + 2, y + 13); foot = 0;
      awning(x + 1, 24, '#3476af');
      // The block is long enough for four men and the dealer. A strip of red runs down the two steps facing the street.
      R(x + 28, y + 12, 40, 18, '#aca898');
      for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) {
        const a = x + 28 + i * 8, b = y + 12 + j * 6;
        R(a, b, 7, 5, (i + j) % 3 ? '#d0cbb9' : '#c7c4b7'); R(a + 1, b, 6, 1, '#ded9c5');
      }
      R(x + 28, y + 12, 40, 15, 'rgba(37,30,39,.24)'); R(x + 28, y + 12, 40, 3, 'rgba(48,23,13,.22)');
      for (const a of [x + 29, x + 66]) {
        R(a - 1, y + 12, 2, 16, '#573520'); R(a - 1, y + 12, 1, 15, '#a37242');
        for (const b of [y + 13, y + 25]) R(a - 1, b, 2, 1, '#e0ab54');
        R(a - 1, y + 27, 2, 2, '#74634e');
      }
      awning(x + 28, 40, '#bd3f30');
      R(x + 31, y + 35, 39, 2, 'rgba(0,0,0,.2)');
      R(x + 28, y + 30, 40, 5, '#776854'); R(x + 28, y + 30, 40, 1, '#f1e4c9');
      for (let a = x + 28; a < x + 68; a += 8) {
        R(a, y + 31, 7, 3, '#a79980'); R(a + 1, y + 31, 6, 1, '#bfb093');
      }
      for (let i = 0; i < 2; i++) {
        const b = y + 32 + i * 3;
        R(p.dx - 6 - i, b, 12 + i * 2, 3, '#958773'); R(p.dx - 6 - i, b, 12 + i * 2, 1, '#e5d9c0');
      }
      R(p.dx - 3, y + 29, 6, 9, '#9a3024');
      for (const b of [y + 30, y + 32, y + 35]) R(p.dx - 3, b, 6, 1, '#cf583b');
      for (const a of [p.dx - 3, p.dx + 2]) R(a, y + 29, 1, 9, '#e1ab55');
      // The timber pen. The bars are laid on again over whoever is in it this week (drawVillage).
      R(x + 71, y + 3, 26, 9, '#4a3520');
      for (let a = x + 72; a < x + 97; a += 5) {
        R(a, y + 3, 4, 7, '#886136'); R(a, y + 4, 1, 6, '#b08950');
        R(a + 2, y + 5 + (a % 3), 1, 3, '#77512f');
      }
      R(x + 71, y + 3, 26, 1, '#c39856'); R(x + 71, y + 10, 26, 1, '#a27644'); mark(x + 71, y + 3, 26, 8, 1);
      R(x + 72, y + 12, 24, 12, '#2a1c14'); R(x + 72, y + 21, 24, 3, '#7a6a3a'); for (let q = 0; q < 6; q++) R(x + 73 + q * 4 + (q % 2), y + 22, 2, 1, '#d8c070'); vilPenBars(R, x + 72, y + 12);
      R(x + 74, y + 24, 24, 2, 'rgba(0,0,0,.2)');
      R(x + 4, y + 41, 16, 1, 'rgba(0,0,0,.18)'); R(x + 72, y + 41, 16, 1, 'rgba(0,0,0,.18)');
      foot = y + 42; vilFruitBarrow(R, x + 3, y + 31, SE);
      // Folded cloth bound for the draper, on a crate beside a wicker hamper.
      R(x + 70, y + 33, 10, 8, '#5d3d26');
      for (const b of [y + 33, y + 36, y + 39]) { R(x + 70, b, 9, 2, '#a6753a'); R(x + 71, b, 7, 1, '#c69551'); }
      for (const a of [x + 71, x + 77]) R(a, y + 34, 1, 7, '#78542e');
      for (const [i, c] of ['#476a8a', '#f4deac', '#994259'].entries()) {
        R(x + 71, y + 31 - i * 2, 8, 2, shade(c, 0.7)); R(x + 71, y + 31 - i * 2, 7, 1, c);
      }
      R(x + 76, y + 27, 1, 6, '#d09a4d');
      R(x + 80, y + 35, 6, 6, '#80532b'); R(x + 79, y + 34, 8, 2, '#533820'); R(x + 79, y + 34, 8, 1, '#f0bd6a');
      for (const b of [y + 36, y + 38]) { R(x + 80, b, 5, 1, '#cd934b'); R(x + 81, b, 1, 1, '#e7bb78'); }
      // The brazier is lit when the light goes (drawVillage).
      foot = y + 43; R(x + 58, y + 37, 5, 2, '#4a423a'); R(x + 58, y + 37, 5, 1, '#6a6058'); R(x + 59, y + 39, 1, 3, '#3a342e'); R(x + 61, y + 39, 1, 3, '#3a342e'); R(x + 58, y + 36, 5, 1, '#7a2414'); foot = 0;
      cur = 0;
      // the rail along the street, and the step at the way in through it
      foot = y + h + 1; for (const [f0, f1] of [[x, p.dx - 9], [p.dx + 9, x + w]]) { R(f0, y + h - 4, f1 - f0, 1, '#7a5a34'); for (let xx = f0; xx < f1 - 1; xx += 6) R(xx, y + h - 6, 1, 6, '#5e4426'); R(f1 - 1, y + h - 6, 1, 6, '#5e4426'); } foot = 0;
      R(p.dx - 5, y + h, 10, 2, '#b8a888');
    } else if (p.kind === 'forge') {          // the forge, as good as you have made it
      tiles(x, y, w, 24, SM === 0 ? '#8a6a3a' : SM >= 3 ? '#4f4a58' : '#5d5864');
      wall(x + 2, y + 24, w - 4, h - 24, SM === 0 ? '#a89878' : SM >= 3 ? '#c4b8a2' : '#b8ab94');
      cur = 2;
      vilForgeFront(R, p, SM, mark);
      foot = y + h + 1; vilForgeIron(R, p, SM); foot = 0;
      cur = 0;
      R(p.dx - 5, y + h, 10, 2, '#b8a888'); R(p.dx - 5, y + h, 10, 1, '#dfd1ac');
    } else if (p.kind === 'forum') {          // the forum: a long tiled roof over a colonnade, a gabled porch in the middle of it, and the board of work under the porch
      const rf = 20, by = y + rf, tile = '#b5522e';
      tiles(x, y, w, rf, tile);
      cur = 2;
      vilForumPorch(R, p, tile, mark);
      // Dressed stone in the shade of the walk, with three doors under the colours of the patrons.
      R(x + 2, by, w - 4, 22, '#6f5b49');
      for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) {
        const a = x + 2 + i * 8, b = by + 2 + j * 5;
        R(a, b, 7, 4, (j + i) % 3 ? '#88745b' : '#806c54');
      }
      R(x + 2, by, w - 4, 4, 'rgba(32,17,11,.38)'); R(x + 2, by + 19, w - 4, 3, '#9d8969');
      for (const k in VIL_PATRONS) {
        const a = x + VIL_PATRONS[k].door;
        R(a - 1, by + 2, 6, 1, '#442719'); R(a - 1, by + 9, 6, 13, '#352317');
        R(a, by + 10, 4, 12, '#5f3b23'); R(a + 2, by + 10, 1, 12, '#3e2819');
        for (const b of [by + 12, by + 19]) R(a, b, 4, 1, '#39281b');
        R(a + 1, by + 15, 1, 1, '#d29c4d');
      }
      cur = 0; vilForumSteps(R, p); cur = 2;
      foot = y + h - 1;
      vilForumBoard(R, p);
      // A stack of coin at the money-changer's end of the walk.
      R(x + 19, by + 15, 8, 8, '#55331f'); R(x + 19, by + 15, 8, 1, '#d5a461'); R(x + 20, by + 17, 6, 5, '#885631');
      for (const a of [x + 20, x + 24]) { R(a, by + 13, 2, 2, '#bb7725'); R(a, by + 13, 2, 1, '#ffe089'); }
      R(x + 21, by + 12, 2, 1, '#e8b545');
      for (const a of [x + 3, x + 15, x + w - 19, x + w - 7]) vilForumColumn(R, a, by, false);
      for (const a of [p.dx - 22, p.dx + 17]) vilForumColumn(R, a, by, true);
      // At the other end, the clerk stands behind his desk, with his tablets and the ink beside them.
      foot = y + h + 1;
      const desk = x + w - 28;
      R(desk, by + 20, 13, 2, '#512e1b'); R(desk, by + 20, 13, 1, '#d2a066');
      R(desk + 1, by + 22, 11, 4, '#704123'); R(desk + 2, by + 22, 9, 3, '#a46c3b');
      R(desk + 6, by + 22, 1, 3, '#714121'); R(desk + 6, by + 23, 1, 1, '#e9bc67');
      R(desk + 2, by + 18, 4, 2, '#d4bc91'); R(desk + 3, by + 18, 4, 1, '#fff4d9');
      R(desk + 9, by + 18, 2, 2, '#291e1b'); R(desk + 10, by + 16, 1, 2, '#eaddbd');
      foot = 0; cur = 0;
      R(desk + 2, y + h, 13, 1, 'rgba(0,0,0,.2)');
    }
  }
  // The houses of the town (VIL_HOUSES). Each has its own tile and its own plaster, come by from where it stands, so
  // that the same row is the same every day and no two neighbours are alike. A plain house: a door, a window or two.
  // One of two floors: a row of small windows under the eaves besides. A shop: its counter open to the street under a
  // striped awning, with what it sells set out. The big house: built round a court with a pool in it, and a porch of
  // two columns to its door. In a town that has grown, more of them are tiled: thatch is for a village.
  vil.houseLamps = [];
  VIL_HOUSES.forEach((p, i) => {
    const { x, y, w, h, r } = p, hv = q => rnd(i * 31 + q + 1200, 1);
    const tile = TS === 0 && p.kind === 0 ? '#9a7a42' : ['#b5522e', '#a8482a', '#9a4228', '#b8603a', '#a85a36'][Math.floor(hv(1) * 5)], plaster = ['#ead9b4', '#e2d2a8', '#dccba0', '#e6d6ae', '#d8c9a2'][Math.floor(hv(2) * 5)];
    shadow(p);
    tiles(x, y, w, r, tile);
    wall(x + 2, y + r, w - 4, h - r, plaster);
    const base = y + h, cx = vilThreshold(p);
    cur = 2;
    if (p.kind === 3) vilHouseCourt(R, p, SE);
    else {
      const a = x + 4 + Math.floor(hv(3) * (w - 12));
      p.cx = a;
      R(a, y + 3, 4, 5, '#694533'); R(a, y + 3, 3, 4, '#c28a57');
      R(a - 1, y + 2, 6, 3, '#976343'); R(a - 1, y + 2, 6, 1, '#efd19b'); R(a + 1, y + 3, 2, 1, '#251c19');
    }
    const row = vilHouseWindows(p), wy = base - 8;
    if (!row.length) vilShop(R, p, false, mark);
    else {
      for (const a of row) {
        win(a, wy); R(a - 1, wy - 1, 5, 1, '#96633b'); R(a - 1, wy + 4, 5, 1, '#fff2cd');
        R(a + 1, wy + 1, 1, 3, '#9d7852');
      }
      vil.houseLamps.push([row[i % row.length], wy, base, i]);
      if (p.kind === 1) vilHouseUpper(R, p, SE, row[row.length - 1]);
      if (w === 20) {      // a jar beside the narrow door
        foot = base + 1;
        R(x + 15, base - 5, 2, 5, '#934627'); R(x + 14, base - 4, 4, 3, '#a9582e');
        R(x + 15, base - 4, 1, 2, '#f09c55'); R(x + 14, base - 6, 4, 1, '#cc6934');
        foot = 0;
      }
    }
    vilHouseDoor(R, p, i);
    if (i % 3 === 1) { foot = base + 1; vilButt(R, x - 5, base, 7); foot = 0; }
    cur = 0;
    R(cx - 4, base, 8, 2, '#a08a66'); R(cx - 4, base, 8, 1, '#e4cfa3');
  });
  // Two cottages by the north wall, with the doors facing inwards and a water butt at the far end of each.
  VIL_HUTS.forEach(([hx, hy], i) => {
    const base = hy + 17, dx = hx + (i ? 4 : 11), wx = hx + (i ? 11 : 4);
    shadow({ x: hx, y: hy, w: 18, h: 17 });
    tiles(hx, hy, 18, 10, '#9a7a42');
    wall(hx + 1, hy + 10, 16, 7, '#cdb78c');
    cur = 2;
    for (const a of [hx + 1, hx + 8, hx + 16]) R(a, hy + 10, 1, 7, '#875931');
    win(wx, hy + 11); vil.houseLamps.push([wx, hy + 11, base, VIL_HOUSES.length + i]);
    R(dx - 1, hy + 11, 5, 6, '#4e321e'); R(dx, hy + 12, 2, 5, '#995e33'); R(dx + 2, hy + 14, 1, 1, '#e3aa50');
    foot = base + 1; vilButt(R, hx + (i ? 19 : -5), base, 5); foot = 0; cur = 0;
  });
  // the school's stables, against its east wall: a shed and a mule, then stalls and hay, then a tiled range; and the eagle on its block
  { const l = F.stables | 0, el = F.eagle | 0, S0 = VIL_STABLE;
    if (l >= 1) { const sw = l >= 2 ? 19 : 15, sx = S0.x, sy = S0.y;
      shadow({ x: sx, y: sy, w: sw, h: 15 });
      tiles(sx, sy, sw, 7, l >= 3 ? '#a8482a' : '#9a7a42');
      wall(sx + 1, sy + 7, sw - 2, 8, l >= 3 ? '#dccba0' : '#a8855e');
      for (let q = 0; q < (l >= 2 ? 2 : 1); q++) { const qx = sx + 3 + q * 8; R(qx, sy + 9, 5, 6, '#241812'); R(qx, sy + 12, 5, 1, '#7a5a34'); R(qx, sy + 13, 5, 2, '#6b4f2c'); if (q < l) { R(qx + 1, sy + 9, 3, 3, q ? '#d8d2c4' : '#8a6a4a'); R(qx + 1, sy + 8, 1, 1, '#5e4a34'); R(qx + 3, sy + 8, 1, 1, '#5e4a34'); } }      // a stall, its half door, and a head over it
      if (l >= 2) { R(sx + sw + 1, sy + 11, 5, 4, '#d9c070'); R(sx + sw + 1, sy + 11, 5, 1, '#e6d088'); R(sx + sw + 1, sy + 13, 5, 1, '#b89a4a'); }                                           // hay by the door
      if (el >= 1) { const ex = sx + sw - 4, ey = sy - 1; R(ex, ey - 4, 1, 6, '#5a4326'); R(ex - 1, ey - 5, 3, 1, '#7a5a2a'); R(ex - 1, ey - 9, 3, 4, el >= 3 ? '#6a4a22' : '#5e4a34'); R(ex - 1, ey - 10, 2, 2, el >= 2 ? '#f1ead8' : '#8a7a5a'); R(ex + 1, ey - 9, 1, 1, '#e8b545'); if (el >= 3) R(ex - 2, ey - 8, 1, 3, '#6a4a22'); }      // the eagle on its block: hooded, then white-headed, then a great bird
    } }
  // the granary and garden beside your house: beds and a pig, then a round store, then a great one with more beds
  { const l = F.stores | 0, gx = 90, gy = 70;
    if (l >= 1) {
      for (let q = 0; q < (l >= 3 ? 3 : 2); q++) {
        const y = gy - 6 - q * 6;
        vilGardenBed(R, gx, y, true, SE, q); mark(gx, y, 8, 5, 6);
      }
      cur = 2; foot = gy + 1; vilPigPen(R, gx + 9, gy - 6); foot = 0; cur = 0;
      if (l >= 2) { const gr = l >= 3 ? 5 : 4; ell(gx + 13, gy - 9, gr + 2, 2, 'rgba(0,0,0,.2)'); R(gx + 13 - gr, gy - 16, gr * 2, 7, '#d8c9a2'); R(gx + 13 + gr - 2, gy - 16, 2, 7, '#bcae88'); ell(gx + 13, gy - 17, gr + 1, 3, l >= 3 ? '#a8482a' : '#9a7a42'); ell(gx + 12, gy - 18, gr - 1, 2, l >= 3 ? '#c9684a' : '#b8964e'); R(gx + 12, gy - 13, 2, 4, '#3a2416'); }
      if (l >= 3) { R(gx + 3, gy - 22, 4, 4, '#d9c070'); R(gx + 3, gy - 22, 4, 1, '#e6d088'); R(gx + 3, gy - 20, 4, 1, '#b89a4a'); } } }
  vilRampart(R);
  for (const [x, y] of [[0, 0], [580, 0], [0, 180], [580, 180]]) {
    foot = y + 12;
    vilTower(R, x, y, false);
  }
  // Paving under the arch, with worn stone sills on both sides of the passage.
  const gy = VIL_GATE.y;
  R(572, gy - 9, 18, 18, 'rgba(54,35,23,.17)');
  for (const y of [gy - 9, gy + 7]) {
    R(572, y, 18, 2, '#826e51'); R(572, y, 18, 1, '#c9b893');
    for (let x = 575; x < 590; x += 5) R(x, y, 1, 1, '#9d8765');
  }
  for (const y of [gy - 23, gy + 9]) {
    foot = y + 16;
    vilTower(R, 572, y, true);
  }
  foot = 0;
  // trees: a round crown, lit from the upper left, over its own shadow
  const tree = ([tx, ty], i) => {
    const kind = (i * 7 + 3) % 5; foot = ty + 2;
    ell(tx + 2, ty + 1, kind === 2 ? 5 : 8, 3, 'rgba(0,0,0,.22)'); ell(tx + 1, ty + 1, kind === 2 ? 4 : 6, 2, 'rgba(0,0,0,.14)');
    if (kind === 2) {                            // a cypress: tall and dark, and the same all the year
      R(tx - 1, ty - 3, 2, 4, '#4a3320'); cur = 4;
      for (let b = 0; b < 4; b++) {
        const y = ty - 16 + b * 3, r = b < 2 ? 2 : 3;
        ell(tx, y, r, 4, '#23462c'); ell(tx - 1, y - 1, r - 1, 3, '#3d6a40'); R(tx - 1, y - 3, 1, 2, '#648748');
      }
      cur = 0;
    } else {
      const r = 6 + (i % 3);
      let dk = kind === 3 ? '#4c7f38' : kind === 4 ? '#4a6a2a' : '#3f6a2c', lt = kind === 3 ? '#69a04a' : kind === 4 ? '#7a9a3a' : '#57863a';
      if (SE === 1) { dk = hexShade(dk, 0.94); lt = hexShade(lt, 0.98); }      // the deep green of summer
      if (SE === 2) [dk, lt] = [['#a8622a', '#d08a3a'], ['#b8862e', '#dcae4a'], ['#8f4a26', '#bf6e34'], ['#7f7a34', '#a8a04a']][i % 4];      // autumn: rust, gold, red, and a few that hold their green
      if (SE === 3) vilBareTree(R, tx, ty, r);
      else {
        R(tx - 1, ty - 4, 2, 5, '#5a3c20'); R(tx - 1, ty - 4, 1, 5, '#7a5630');
        vilLeaves(R, ell, tx, ty - 3 - r, r, dk, lt);
        if (SE === 0 && (kind === 3 || kind === 4)) for (let q = 0; q < 6; q++) R(tx - r + 2 + rnd(i * 9 + q, r * 2 - 4), ty - 2 - r * 2 + 2 + rnd(i * 5 + q + 40, r * 1.4), 1, 1, q % 2 ? '#f8e0e8' : '#ffffff');      // in blossom in spring
        else if (SE > 0 && kind === 4) for (let q = 0; q < 4; q++) R(tx - r + 2 + rnd(i * 9 + q, r * 2 - 4), ty - 2 - r * 2 + 3 + rnd(i * 5 + q + 40, r * 1.3), 1, 1, q % 2 ? '#e8902a' : '#d8382a');   // in fruit in summer and autumn
      }
    }
    foot = 0;
  };
  VIL_TREES.forEach(tree);
  // The trees a second time, on a sheet of their own (vil.crowns): where a wind is on a tree its head is laid over
  // itself from this, a dot or two downwind (drawVillage). Not in winter, when they are bare.
  vil.crowns = null;
  if (SE !== 3) { const cr = document.createElement('canvas'), map = ctx, keep = cover.slice(); cr.width = cv.width; cr.height = cv.height; ctx = cr.getContext('2d'); ctx.setTransform(VILLAGE.S, 0, 0, VILLAGE.S, 0, 0); ctx.imageSmoothingEnabled = false; VIL_TREES.forEach(tree); ctx = map; cover.set(keep); vil.crowns = cr; }
  // Frost on the far slope of every roof. Leave the open court and its shaded walk clear.
  if (SE === 3) for (const p of VIL_DOORS) { if (p.kind === 'market') continue;
    for (let q = 0, n = Math.floor(p.w / 5); q < n; q++) {
      const x = p.x + 2 + Math.round(rnd(q + p.x, p.w - 6)), y = p.y + 1 + Math.round(rnd(q + p.y + 9, 11)), i = y * VILLAGE.W + x;
      if (cover[i] !== 1 || cover[i + 2] !== 1) continue;
      R(x, y, 3, 1, 'rgba(250,252,255,.42)');
    }
  }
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
    // Where it has been trodden away, in a street or on the stones: in patches that run into one another, wider than
    // they are deep, and not in blocks (0 to 1, changing slowly from one dot to the next).
    const trod = (x, y, seed) => { const fx = x / 7, fy = y / 4, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, w = fy - y0, su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w), p = wildHash(x0, y0, seed), q = wildHash(x0 + 1, y0, seed), r = wildHash(x0, y0 + 1, seed), s = wildHash(x0 + 1, y0 + 1, seed); return (p + (q - p) * su) * (1 - sw) + (r + (s - r) * su) * sw; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const m = cover[y * W + x], v = wildHash(x, y, 1640); let a = 0, c = [247, 250, 253];
      if (m === 1 || m === 5) {
        const eave = m === 5 && at(x, y + 1) !== 5, ridge = m === 1 && at(x, y + 1) === 5;
        if (v > (eave ? 0.45 : m === 5 ? 0.94 : 0.985)) continue;      // a tile showing through; and most of the eave
        a = 0.97; c = ridge || (m === 1 && at(x, y - 1) !== 1) ? [255, 255, 255] : m === 1 ? [247, 250, 253] : v < 0.25 ? [214, 223, 236] : [228, 235, 244];
      } else if (m === 3) { const edge = at(x, y + 1) !== 3; if (v < (edge ? 0.3 : 0.95)) { a = 0.92; c = at(x, y - 1) !== 3 ? [255, 255, 255] : [240, 244, 250]; } }      // an awning: under it but for its front edge, where the stripes show, and a thread of them here and there
      else if (m === 4) { if (at(x, y - 1) !== 4 || (at(x - 1, y) !== 4 && v < 0.7) || v < 0.14) a = 0.92; }
      else if (m === 6) { if ((y & 3) !== 3 && v < 0.9) { a = 0.9; c = [242, 246, 250]; } }      // a bed of the garden: under it, but for the dark of its furrows
      else if (m === 0) {
        const k = ground(x, y);
        if (k === 1) { if (v > 0.978) continue; const i = (y * S * W * S + x * S) * 4, lum = 0.3 * src[i] + 0.59 * src[i + 1] + 0.11 * src[i + 2], t = Math.max(0, Math.min(1, (lum - 98) / 20)); a = 0.95; c = [200 + 47 * t, 212 + 38 * t, 230 + 23 * t]; if (t > 0.9 && wildHash(x >> 1, y, 1642) > 0.93) c = [226, 234, 244]; }
        else if (k === 2) { const tr = trod(x, y, 1643) * 0.8 + v * 0.2; a = 0.82 * Math.max(0, Math.min(1, (0.6 - tr) / 0.16)); c = [238, 242, 247]; }
        else if (k === 3) { const tr = trod(x, y, 1644) * 0.8 + v * 0.2; a = 0.86 * Math.max(0, Math.min(1, (0.64 - tr) / 0.16)); c = [240, 244, 249]; }
        else if (k === 4) { if (y > 0 && ground(x, y - 1) !== 4) a = 0.94; else if (v < 0.16) a = 0.8; }
      }
      if (!a) continue;
      for (let q = 0; q < S * S; q++) { const o = ((y * S + (q / S | 0)) * W * S + x * S + q % S) * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = Math.round(a * 255); }
    }
    sc.putImageData(img, 0, 0); vil.snow = sheet;
  }
  vil.stands = stands;
  return (vil.layer = cv);
}

// The curl starts just inside the mouth. A gust lays it over and the rain cuts it short.
function vilSmoke(R, x, y, t, wind, rain) {
  for (let i = 0; i < 4; i++) {
    const q = (t * 0.31 + x * 0.17 + i / 4) % 1, w = 2 + Math.round(q * 5), h = 2 + Math.round(q * 2);
    const cx = x + Math.round(q * (2 + wind * 20 + Math.sin(t * 1.7 + q * 7 + x) * 4)), top = y - Math.round(q * (17 - wind * 4 - rain * 5)) - h;
    const a = (1 - q) * (0.51 - rain * 0.17);
    R(cx - (w >> 1), top + 1, w, h, 'rgba(185,173,158,' + a.toFixed(3) + ')');
    R(cx - (w >> 1) + 1, top, w - 1, h - 1, 'rgba(249,239,218,' + (a * 0.8).toFixed(3) + ')');
  }
}

// The puddles stay for a while after the shower. Only fresh drops break their reflections.
function vilPuddles(R, t, wet, rain) {
  R(0, 0, 590, 190, 'rgba(40,45,60,' + (0.13 * wet).toFixed(3) + ')');
  for (let i = 0; i < 9; i++) {
    const x = (i * 67 + 20) % (VIL_BEND[0] - 20), y = i % 2 ? 80 + (i * 3) % 8 : 156 + (i * 5) % 8, w = Math.round((8 + (i % 3) * 4) * wet);
    if (w < 4) continue;
    R(x + 2, y, w - 3, 1, 'rgba(54,72,94,.48)'); R(x, y + 1, w, 2, 'rgba(151,182,210,.57)');
    R(x + 1, y + 3, w - 3, 1, 'rgba(180,206,220,.46)'); R(x + 1, y + 1, Math.ceil(w / 3), 1, 'rgba(248,248,234,.57)');
    const q = (t * 1.45 + i * 0.39) % 1;
    if (rain > 0.12 && q < 0.48 && w > 7) {
      const r = Math.floor(q * 6), mid = x + Math.floor(w / 2);
      for (const d of [-1, 1]) R(mid + d * r, y + 2, 1, 1, 'rgba(237,249,255,.82)');
      if (r === 2) R(mid - 1, y + 3, 3, 1, 'rgba(237,249,255,.48)');
    }
  }
}

// A bronze cup on an iron arm. Each flame gutters in its own time, down to the coals in a shower.
function vilTorch(ctx, R, x, y, t, air) {
  const k = Math.floor(t * 9 + x + y * 0.7), wet = air.rain > 0.3, h = (wet ? 2 : 4) + k % 2;
  const lean = typeof sceneLeanOf === 'function' ? sceneLeanOf(t, x + y, air) : 0;
  const flame = (dx, dy, w, n, c) => sceneLean(ctx, x + dx, y - 6 + dy, w, n, c, y - 6, lean);
  R(x, y - 6, 1, 7, '#362223'); R(x - 1, y - 2, 3, 1, '#724025');
  R(x - 1, y - 6, 3, 2, '#633525'); R(x - 2, y - 6, 5, 1, '#ac6b33'); R(x - 1, y - 6, 2, 1, '#ffd473');
  flame(-1, 1 - h, 3, h - 1, '#dc4c17'); flame(k % 3 - 1, -h, 1, 2, '#ff9025');
  flame(0, 1 - h, 1, h - 1, '#ffcf49'); flame(0, -1, 1, 1, '#fff5a3');
  if (!wet && k % 4 === 0 && y > 12) flame(1, -h - 2, 1, 1, '#ffd364');
}

function vilWindowLight(R, x, y, t) {
  R(x, y, 3, 4, '#ffd98a'); R(x, y + 3, 3, 1, '#d88532');
  R(x + 1, y, 1, 3, '#9a502b'); R(x, y + 1, 3, 1, '#c47a36');
  R(x + (x % 2) * 2, y + 2, 1, 1, Math.sin(t * 5 + x) > 0 ? '#fff6ba' : '#ffe187');
  R(x - 1, y + 4, 5, 1, 'rgba(254,159,62,.38)');
}

// The directions are laid on after the hour and weather. The road still passes under feet and trees.
function vilRoute(R, t) {
  for (let i = vil.path.length - 2; i >= 0; i--) {
    if ((vil.path.length - 1 - i) % 3 === 0) continue;
    const p = vil.path[i];
    R(p.x - 1, p.y, 2, 2, '#744321'); R(p.x - 1, p.y, 2, 1, '#ffde81');
  }
  for (let i = vil.path.length - 4; i >= 0; i -= 3) {
    const p = vil.path[i], x = Math.round(p.x), y = Math.round(p.y);
    R(x - 3, y - 2, 7, 5, 'rgba(46,24,10,.82)'); R(x - 2, y - 3, 5, 1, '#70461e'); R(x - 2, y + 3, 5, 1, '#432715');
    if ((Math.floor(t * 4) + (vil.path.length - 1 - i) / 3) % 4 === 0) R(x - 2, y - 2, 5, 5, '#ac621e');
  }
  wayArrows(R, vil.path, 3);
}

// A setting of gold at the end of a walk. Its centre is the very dot he is making for.
function vilGoal(R, x, y, t) {
  const a = Math.round(Math.sin(t * 5));
  for (const d of [-1, 1]) {
    const side = x + d * (6 + a);
    R(side - 1, y - 2, 3, 5, '#482515'); R(side, y - 1, 1, 3, '#ffcd54');
    R(x - 4, y + d * 2, 9, 1, '#75411c'); R(x - 3, y + d, 7, 1, '#ffdb75');
  }
  R(x - 2, y, 5, 1, '#4a2612'); R(x - 1, y, 3, 1, '#fff3ad');
}

// The same gilt corners pick out a door, a visitor and the east gate. A steward adds an arrow.
function vilCorners(R, x, y, w, h, strong) {
  const n = w < 20 ? 4 : 7, edge = strong ? '#ffcc43' : '#f6d688';
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const a = x + (u < 0 ? w - 1 : 0), b = y + (v < 0 ? h - 1 : 0), l = u > 0 ? a : a - n + 1, top = v > 0 ? b : b - n + 1;
    R(l, b - 1, n, 3, '#4a2613'); R(a - 1, top, 3, n, '#4a2613');
    R(l, b, n, 1, edge); R(a, top, 1, n, edge); R(a + u, b + v, 1, 1, '#fff3bc');
    if (strong) { R(l, b + v, n, 1, edge); R(a + u, top, 1, n, edge); R(a, b, 1, 1, '#fff6bd'); }
  }
}
function vilPointer(R, x, y, guide) {
  if (guide) { R(x - 2, y - 6, 5, 7, '#472116'); R(x - 1, y - 5, 3, 5, '#ffbb2e'); R(x, y - 5, 1, 5, '#fff49f'); }
  const n = guide ? 4 : 3;
  for (let i = n; i >= 0; i--) {
    R(x - i - 1, y + n - i, 2 * i + 3, 1, '#432313');
    if (i < n) R(x - i, y + n - i, 2 * i + 1, 1, i === n - 1 ? '#fff5b8' : '#ffc137');
  }
  R(x, y + n + 1, 1, 1, '#432313');
}

function vilSpeech(R, x, y, n) {
  const edge = '#492b1c', paper = '#fff0cb';
  R(x - 4, y - 25, 9, 8, edge); R(x - 5, y - 24, 11, 6, edge); R(x - 2, y - 18, 3, 2, edge);
  R(x - 4, y - 24, 9, 6, paper); R(x - 3, y - 24, 7, 1, '#fffbe8'); R(x - 1, y - 18, 1, 1, paper);
  for (let i = 0; i < n; i++) R(x - 3 + i * 3, y - 22, 1, 2, edge);
}

// The visitors at the fountain keep their gold and green, the challenge at the gate its red.
function vilNotice(R, x, y, c) {
  R(x - 3, y - 5, 7, 9, '#1a110c'); R(x - 2, y - 4, 5, 7, c); R(x - 2, y + 3, 5, 2, '#1a110c'); R(x - 1, y + 5, 3, 1, '#1a110c');
  R(x - 1, y + 3, 3, 1, c); R(x - 2, y - 4, 5, 1, '#ffe692');
  const ink = c === '#c23b2e' ? '#fff7cc' : '#321f14';
  R(x, y - 3, 1, 3, ink); R(x, y + 1, 1, 1, ink);
}

function drawVillage(cv, T) {
  const dt = Math.min(0.25, Math.max(0, T - (vil.prev || T))); vil.prev = T;      // a slow frame still moves him its full distance
  const modal = document.getElementById('modal'), frozen = (modal && !modal.hidden) || !!G.ruin;
  if (frozen) villageStill();
  villageStep(dt, frozen || !!G.field);            // while the school is out in the province the same keys walk the column there, not him here
  if (!cv.offsetWidth) return;                     // (in a place outside the walls the town is not shown, and so not painted: only kept going)

  const ctx = cv.getContext('2d');
  VILLAGE.S = cv.width / VILLAGE.W;           // a whole number, chosen for the screen (see fitScenes in main.js); the still layer is redrawn to match
  ctx.setTransform(VILLAGE.S, 0, 0, VILLAGE.S, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(villageLayer(), 0, 0, VILLAGE.W, VILLAGE.H);
  // Whoever is behind a tree, the well or a bench is not painted where it is. What stands on the map was written down
  // with its foot when the map was painted (vil.stands: villageLayer); to that is added, at every frame, whoever is
  // painted, at the place where he stands (depth). Whatever is painted with a place of its own (behind: y, how far
  // down the map it stands) is laid on no dot where something nearer is, and a body (who) is written down in its
  // turn: so the torches and the light that are laid on after the people are behind whoever stands in front of them.
  const depth = vil.stands ? vil.depth || (vil.depth = new Uint8Array(VILLAGE.W * VILLAGE.H)) : null, fill0 = ctx.fillRect, own = Object.prototype.hasOwnProperty.call(ctx, 'fillRect'); if (depth) depth.set(vil.stands);
  let clipY = 0, bodyNow = 0, clipOn = false;
  const clipFill = function (x, y, w, h) {
    const W = VILLAGE.W, X0 = Math.max(0, Math.floor(x)), X1 = Math.min(W, Math.ceil(x + w)), Y0 = Math.max(0, Math.floor(y)), Y1 = Math.min(VILLAGE.H, Math.ceil(y + h));
    const st = bodyNow > 0 && this.globalAlpha > 0.9 ? this.fillStyle : null, body = typeof st === 'string' && st[0] === '#';      // (a shadow or a light is nobody's body; and the colour is asked for once, since a canvas is slow to say what it was told)
    let hid = false;
    for (let yy = Y0; yy < Y1 && !hid; yy++) for (let xx = X0, r = yy * W; xx < X1; xx++) if (depth[r + xx] > clipY) { hid = true; break; }
    if (!hid) { fill0.call(this, x, y, w, h); if (body) for (let yy = Y0; yy < Y1; yy++) depth.fill(bodyNow, yy * W + X0, yy * W + X1); return; }
    for (let yy = Y0; yy < Y1; yy++) { const top = Math.max(y, yy), hh = Math.min(y + h, yy + 1) - top, r = yy * W; let run = -1;
      for (let xx = X0; xx <= X1; xx++) { const open = xx < X1 && !(depth[r + xx] > clipY);
        if (open) { if (run < 0) run = xx; } else if (run >= 0) { const l = Math.max(x, run); fill0.call(this, l, top, Math.min(x + w, xx) - l, hh); if (body) depth.fill(bodyNow, r + run, r + xx); run = -1; } } }
  };
  const clip = on => { clipOn = on; if (on) ctx.fillRect = clipFill; else if (own) ctx.fillRect = fill0; else delete ctx.fillRect; };      // (the canvas paints through clipFill, or as it always did)
  const behind = (y, f, who) => { if (!depth) return f(); clipY = y; bodyNow = who ? Math.max(1, Math.min(255, Math.floor(y))) : 0; clip(true); try { return f(); } finally { clip(false); } };
  const plainly = f => { if (!clipOn) return f(); clip(false); try { return f(); } finally { clip(true); } };      // (painted as it comes, whatever is in front: one drawn small in a doorway, whose dots are not the map's)
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // the heads of the trees in a wind: each laid over itself a dot or two downwind, the top of it furthest, and every
  // tree in its own time (vil.crowns: see villageLayer)
  const sway = [];      // (how the head of each tree that is blown is laid: it is laid again over whoever is painted behind that tree, with the people, below)
  if (vil.crowns && typeof yardWeather === 'function') { const g = yardWeather(T).gust || 0, S = VILLAGE.S;
    if (g > 0.02) VIL_TREES.forEach(([tx, ty], i) => { const cyp = (i * 7 + 3) % 5 === 2, r = 6 + (i % 3), top = cyp ? ty - 21 : ty - 5 - 2 * r, h = (cyp ? ty - 3 : ty - 4) - top, half = h >> 1, sw = Math.round(g * (1 + Math.sin(T * 2.6 + i * 1.3) + 0.4 * Math.sin(T * 6.1 + i))); if (sw < 1) return;
      (sway[i] = () => { ctx.drawImage(vil.crowns, (tx - 10) * S, top * S, 20 * S, half * S, tx - 10 + sw, top, 20, half); if (sw > 1) ctx.drawImage(vil.crowns, (tx - 10) * S, (top + half) * S, 20 * S, (h - half) * S, tx - 10 + sw - 1, top + half, 20, h - half); })(); }); }
  // the washing on the line by the forge: hanging straight in still air, and blown about when there is a wind; taken in for rain, for snow and for the night
  // (painted with the people, below: whoever walks behind the line is behind what hangs on it)
  const washing = () => { const w0 = typeof yardWeather === 'function' ? yardWeather(T) : {}, g = w0.gust || 0, taken = (w0.rain || 0) >= 0.15 || (w0.snow || 0) >= 0.15 || (typeof yardSky === 'function' && yardSky(T).night >= 0.6); if (!taken) [[240, 3, 4, '#e8e2d0'], [244, 2, 5, '#b85a48'], [247, 3, 3, '#8fa8c8']].forEach(([x, w, h, c]) => { if (typeof sceneCloth === 'function') sceneCloth(ctx, x, 114, w, h, c, sceneSwing(T, x, g, 0.7), 114); else R(x, 114, w, h, c); }); };
  // the same hour and the same weather as over the school next door
  const sky = typeof yardSky === 'function' ? yardSky(T) : { night: 0, tint: '#ffffff' }, wx = typeof yardWeather === 'function' ? yardWeather(T) : { rain: 0, gust: 0, wet: 0, over: 0 };
  if (typeof shadeMood === 'function') shadeMood(sky.night, wx.over, wx.rain, wx.white, typeof sceneSeason === 'function' ? sceneSeason() : 0, false);      // (the hour and the weather of the map, for the graphics card: shade.js)
  const night = sky.night, dark = night > 0.6, games = typeof isGamesDay === 'function' && isGamesDay();
  vilDim = sky.shadow ? vilDimOf(sky, wx) : 1;
  const snowK = vil.snow ? Math.min(1, (wx.white || 0) * 1.5) : 0;      // snow lying, where snow would lie (vil.snow: see villageLayer)
  if (snowK > 0.03) { ctx.globalAlpha = snowK; ctx.drawImage(vil.snow, 0, 0, VILLAGE.W, VILLAGE.H); ctx.globalAlpha = 1; }
  if (dark) for (const p of VIL_HOUSES) if (p.kind === 2) vilShop(R, p, true);
  vilLongShadows(R, sky, wx);
  if (typeof SFX !== 'undefined') { SFX.ambience(wx.rain, night); SFX.mood({ night: night > 0.6 }); }            // rain on the roofs, crickets after dark
  const quiet = typeof motionOff === 'function' && motionOff(), schoolT = quiet ? 0 : T, wind = quiet ? 0 : wx.gust || 0;
  if (wx.wet > 0 && snowK <= 0.3) vilPuddles(R, schoolT, wx.wet, quiet ? 0 : wx.rain);
  // the pond: two ducks about their business, and a ring where one has just dabbled
  const iced = (typeof seasonNo === 'function' ? seasonNo(G.day) : 0) === 3;      // (in winter the pond and the fountain are frozen: see villageLayer. The ducks stand about on the ice, and no water moves.)
  const villa = placeOf('facilities');
  if (!iced) vilVillaWater(R, villa, T);
  if (!iced && typeof shadeWater === 'function') shadeWater(ctx, 366, 173, 30, 8, true, 0.7);      // (and while it is open the graphics card has it move a little: shade.js)
  if (!iced && !dark && !quiet) {
    const q = (T * 0.25) % 1;
    ctx.globalAlpha = 0.6 * (1 - q); R(388 - q * 4, 178, 2 + Math.round(q * 8), 1, '#d6ecf8'); ctx.globalAlpha = 1;
    for (let i = 0; i < 4; i++) if (Math.sin(T * 2.6 + i * 1.9) > 0.75) R(372 + i * 6, 176 + (i % 2) * 2, 1, 1, '#ffffff');
  }
  if (!iced && (wx.rain || 0) > 0.05) {          // and rain on it, and in the basin of the fountain: a drop, and the ring it leaves
    for (let i = 0; i < 7; i++) {
      const t = T * 1.4 + i * 0.37, turn = Math.floor(t), u = t - turn, basin = i > 4, rx = basin ? (i === 5 ? 291 : 299) + wildHash(i, turn, 1681) * 2 : 370 + wildHash(i, turn, 1681) * 22, ry = basin ? 116 + wildHash(turn, i, 1682) * 4 : 175 + wildHash(turn, i, 1682) * 5, w = u < 0.3 || basin ? 1 : 3;
      ctx.globalAlpha = Math.min(1, 0.9 * wx.rain) * (1 - u); R(rx - (w >> 1), ry, w, 1, '#e4f2f8');
    }
    ctx.globalAlpha = 1;
  }
  vilDucks(R, schoolT, dark, iced);
  if (!iced) vilFountainWater(R, schoolT, wind);
  const school = placeOf('ludus'), levels = G.fac || {};
  vilSchoolFlag(R, school, schoolT, wind);
  // A wisp leaves each end of the hot pool.
  if ((levels.baths | 0) >= 2 && night < 0.7) for (let q = 0; q < 2; q++) {
    const a = (schoolT * 0.3 + q / 2) % 1;
    const sx = school.x + school.w - 26 + q * 4 + Math.sin(a * 5) * 2 + a * wind * 14, sy = school.y + 20 - a * (9 - wind * 4);
    R(sx, sy, 3, 2, 'rgba(238,246,248,' + (0.4 * (1 - a)).toFixed(3) + ')');
  }
  // what moves on the buildings: smoke, the forge fire, flags
  const f = placeOf('smith'), hearths = vilForgeHearths(f, G.smith ? G.smith.level : 0);
  for (const h of hearths) vilForgeFire(R, h, T, wx.gust || 0);

  // what the week has put on the map: a tablet on the forum's board for every offer of work, gold for one that asks for
  // the school by name; and in the market's pen whoever the block has no room for, and after dark all of them, seen
  // through its bars
  { const fo = placeOf('contracts'), mk0 = placeOf('market'), all = (G.market || []).length, from = dark ? 0 : games ? 8 : 4, kept = Math.min(5, Math.max(0, all - from));
    vilForumNotices(R, fo, G.contracts || [], G.patrons, T, wx.gust || 0);
    for (let i = 0; i < kept; i++) { const look = (G.market[from + i] || {}).look || {}, hx = mk0.x + [74, 78, 89, 93, 84][i], hy = mk0.y + 14 + (i % 2); R(hx, hy + 1, 3, 3, look.skin || '#c9966c'); R(hx, hy, 3, 1, look.hair || '#2a1c14'); R(hx, hy + 4, 3, 4, '#b8a888'); }
    if (kept) vilPenBars(R, mk0.x + 72, mk0.y + 12); }
  const lost = (G.fallen || []).some(x => G.day - x.day <= 2), fest = G.festival && G.festival.day >= G.day && G.festival.day - G.day <= 3;
  if (lost) { const lu = placeOf('ludus'); R(lu.dx + 20, lu.y - 6, 1, 12, '#3a2a1c'); R(lu.dx + 21, lu.y - 6 + (Math.sin(T * 3) > 0 ? 0 : 1), 6, 4, '#16110e'); R(lu.dx + 21, lu.y - 2, 4, 2, '#16110e'); }
  if (fest) for (let i = 0; i <= 14; i++) {             // a festival is near: garlands over the square
    const bx = 257 + i * 6, by = 88 + Math.round(Math.sin(i / 14 * Math.PI) * 4);
    R(bx, by, 6, 1, '#4a6a2a'); R(bx + 2, by + 1, 2, 2, ['#e3b04a', '#c23b2e', '#f1ead8'][i % 3]);
  }
  // The Household chimney, and the fires lit in the east quarter.
  { const x = villa.x + 62, y = villa.y - 3;
    R(x, y, 4, 5, '#75412a'); R(x, y, 3, 4, '#bd8056'); R(x - 1, y, 6, 2, '#985534');
    R(x - 1, y, 6, 1, '#efc283'); R(x + 1, y, 2, 1, '#362117');
    vilSmoke(R, x + 2, y, schoolT, wind, wx.rain);
  }
  VIL_HOUSES.forEach((p, i) => { if (p.cx !== undefined && i % 2 === 0) vilSmoke(R, p.cx + 2, p.y + 2, schoolT, wind, wx.rain); });
  // What his feet raise is of the ground as the day has left it: dust off a dry street, and it goes down the wind;
  // a little water where it is raining or has rained, low and soon gone; and snow where snow lies.
  { const snowy = snowK > 0.3, wetK = snowy ? 0 : Math.min(1, Math.max(wx.wet || 0, (wx.rain || 0) > 0.05 ? 1 : 0) / 0.3), col = snowy ? '#f6f9fd' : wetK >= 1 ? '#c4d6e8' : '#e2cf9c', a = snowy ? 0.75 : wetK >= 1 ? 0.45 : 0.5 * (1 - wetK * 0.6);
    for (const q of vil.puffs) { const k = q.t / 0.5; ctx.globalAlpha = a * (1 - k); if (wetK >= 1) { R(q.x - 2 - k * 2, q.y - 1, 1, 1, col); R(q.x + 1 + k * 2, q.y - 1, 1, 1, col); R(q.x - 1, q.y - 1 - (k < 0.4 ? 1 : 0), 2, 1, col); } else R(q.x - 1 + (snowy ? 0 : q.t * (wx.gust || 0) * 22), q.y - 1 - q.t * (snowy ? 4 : 6), 3, 2, col); } }
  ctx.globalAlpha = 1;

  // the east gate: the way to the arena, the temple, the record house and the tavern, which stand outside it, and to
  // the province beyond them (open: whether the gate-captain yet lets the school go further than those)
  const open = typeof gateOpen === 'function' && gateOpen();
  const gy0 = VIL_GATE.y - 21, gy1 = VIL_GATE.y + 9;      // (the tops of its two towers: the way through is between them)
  vilGateFlags(R, T, open, games, gy0);
  if (snowK > 0.03) {
    ctx.globalAlpha = snowK;
    for (const y of [gy0 - 2, gy1]) for (let x = 572; x < 590; x += 4) {
      R(x, y, 2, 1, '#ffffff'); R(x, y + 7, 2, 1, '#e3edf7');
    }
    ctx.globalAlpha = 1;
  }
  // building work: whatever was improved this week stands in scaffolding until the day is ended, and comes down in dust
  { const lu = school, sm = placeOf('smith');
    arenaRaised();
    worksTick();
    if (night < 0.45 && !games && !worksOn(['ground', 'barracks', 'infirmary', 'baths'])) vilSchoolDrill(R, lu, schoolT, G.roster, levels.ground | 0);
    const jobs = [[['barracks', 'infirmary', 'baths'], lu.x, lu.y, lu.w, lu.h], [['ground'], lu.x + 16, lu.y + 8, lu.w - 32, 18], [['stables', 'eagle'], VIL_STABLE.x, VIL_STABLE.y - 4, VIL_STABLE.w, VIL_STABLE.h + 4], [['stores'], 88, 46, 20, 24], [['smith'], sm.x, sm.y, sm.w, sm.h]];
    for (const [keys, bx, by, bw, bh] of jobs) sceneWork(ctx, T, keys, bx, by, bw, bh, { ground: keys[0] === 'ground', gust: wx.gust });
  }
  const to = villageDestination(), east = to === 'gate' || isOut(to);

  // people, the nearer drawn over the farther. By night most of the town is indoors: and they are seen to go there. As the
  // light fails whoever stands about by day makes for the nearest door (homeK: how far he has got; goIn: where that puts
  // one whose place is x, y, or nothing by day), and whatever only crosses the town is on its way if it was still day
  // when it set out (nightAt: how dark it was so long ago). The townsfolk who walk about are sent home by townStep.
  const abroad = TOWN_FOLK[townSize()];      // how many of the townsfolk are in the streets: more in a greater town (and all but two of them indoors by night)
  const homeK = clamp((night - 0.45) / 0.15, 0, 1), nightAt = ago => typeof yardSky === 'function' ? yardSky(T - ago).night : 0;
  const dawn = vil.nightWas !== undefined && Math.abs(night - vil.nightWas) > 1e-6 ? night < vil.nightWas : !!vil.dawn; vil.nightWas = night; vil.dawn = dawn;      // (coming out again, they face the way they go)
  const goIn = (x, y, ax, ay) => { if (!homeK) return null; const p = vilDoorBy(ax === undefined ? x : ax, ay === undefined ? y : ay), tx = p.dx, ty = p.dy + 4; return { x: x + (tx - x) * homeK, y: y + (ty - y) * homeK, face: dawn ? faceOf(x - tx, y - ty, 'down') : faceOf(tx - x, ty - y, 'up') }; };
  vil.dusk = night > 0.45; vil.deep = night > 0.85;
  // The light on them, as on the people of the yard and of the places (vilPerson, and sprLight in combat.js): by
  // day an edge of sun on the side it is on, never strong, since they are small; and after dark, laid on when the
  // dark has come down over the map (below, with the lamps), the moon and whatever burns near them.
  const litOver = Math.min(1, wx.over || 0), litLow = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0;
  const sunL = sky.sun && typeof sprLight === 'function' && typeof mixHex === 'function' ? (() => { const a = Math.min(0.3, (0.18 + 0.3 * litLow) * (1 - litOver * 0.85)) * sky.up, c = [1, 3, 5].map(i => parseInt(mixHex(sky.sunCol, '#ffffff', 0.45).slice(i, i + 2), 16)).join(','), top = 0.2 * (1 - litLow) * (1 - litOver * 0.7) * sky.up; return sky.sun[0] > 295 ? { la: 0, lc: c, ra: a, rc: c, ta: top, tc: c } : { la: a, lc: c, ra: 0, rc: c, ta: top, tc: c }; })() : null;
  const hoodsUp = (wx.rain || 0) > 0.25 || (wx.snow || 0) > 0.25;
  const drawn = [], person = (x, y, o) => {
    o = Object.assign({ town: true, t: T, light: sunL }, o);
    if (hoodsUp && !o.hood && !o.laurel && !o.guard) o.hood = hexShade(o.tunic, 0.62);
    vilPerson(ctx, x, y, o); drawn.push({ x, y, o });
  };
  // Whoever is standing about, and not walking, turns to the lanista when he comes near.
  const toHim = (x, y) => !vil.inside && !vil.enter && Math.hypot(vil.x - x, vil.y - y) < 24 && Math.hypot(vil.x - x, vil.y - y) > 3 ? faceOf(vil.x - x, vil.y - y, 'down') : null;
  // The night watch: when the others have gone in he comes out of the door nearest his round (VIL_WATCH), with a
  // lantern at the head of a pole (lamp: where it burns), and goes in again when they come out.
  const watch = homeK > 0 ? (() => { const w = vilWatchAt(T), p = vilDoorBy(w.x, w.y), tx = p.dx, ty = p.dy + 4; return homeK < 1 ? { x: tx + (w.x - tx) * homeK, y: ty + (w.y - ty) * homeK, moving: true, face: dawn ? faceOf(tx - w.x, ty - w.y, 'up') : faceOf(w.x - tx, w.y - ty, 'down') } : w; })() : null;
  const lamp = watch ? [watch.x + (watch.face === 'left' ? -5 : 5), watch.y - 14] : null;
  const la = night > 0.25 ? Math.min(1, (night - 0.25) * 2) : 0, fl = Math.sin(T * 11) > 0 ? 1 : 0, mk = placeOf('market'), fm = placeOf('contracts');
  // what burns on a post: the torches at the corners of the square and on the gate, and the two on the posts of the dealer's awning
  const torches = [[256, 84], [343, 84], [256, 150], [343, 150], [570, VIL_GATE.y - 25], [570, VIL_GATE.y + 7], [mk.x + 29, mk.y + 24], [mk.x + 66, mk.y + 24]].concat(VIL_WALL_TORCHES.filter((t, i) => townSize() >= 1 || i % 2 === 0));      // (and those of the wall: every other one of them, at a village)
  // the windows with a lamp in them: two at each of your own places, and one in most of the houses, and not the same
  // houses every night: [x, y, where the foot of its wall is]
  const wins = [];
  if (la > 0) {
    for (const pl of PLACES) if (pl.kind !== 'market' && pl.kind !== 'forum') {
      const row = pl.kind === 'ludus' ? vilSchoolWindows(pl, levels) : pl.kind === 'forge' ? vilForgeLamps(pl) : [pl.x + 9, pl.x + pl.w - 12];
      for (const wx2 of [row[0], row[row.length - 1]]) wins.push([wx2, pl.y + pl.h - 11, pl.y + pl.h]);
    }
    for (const lamp of vil.houseLamps) if ((lamp[3] * 7 + G.day) % 4 !== 0) wins.push(lamp);
  }
  // and what all of that lights: [x, y, how far it reaches, how much of the dark it takes off, how flat it lies (1: a round glow; less: a pool on the ground)]
  const lit = [];
  if (la > 0) {
    for (const [lx, ly] of torches) lit.push([lx, ly - 3, 27 + Math.sin(T * 7 + lx) * 1.2, 0.92, 0.8]);
    for (const p of PLACES) if (p.kind !== 'market' && p.kind !== 'forum') lit.push([p.dx, p.y + p.h + 5, 17, 0.85, 0.62]);      // from every open door, lying on the street before it
    for (const [wx2, wy, ft] of wins) { lit.push([wx2 + 1.5, wy + 2, 7, 0.5, 1]); lit.push([wx2 + 1.5, ft + 3, 9, 0.45, 0.55]); }      // round a lit window, and on the ground under it
    lit.push([mk.x + 60, mk.y + 36, 21 + Math.sin(T * 6), 0.88, 0.8]);                           // the brazier by the market's steps
    for (const lx of [fm.dx - 20, fm.dx + 19]) lit.push([lx + 0.5, fm.y + 29, 17, 0.85, 0.9]);  // the lamps on the columns of the forum's porch
    lit.push([villa.dx, villa.y + 27, 10, 0.7, 0.85]);
    lit.push([fm.dx, fm.y + fm.h + 4, 18, 0.5, 0.6]);                                           // (and what falls out of the porch onto the street)
    for (const h of hearths) lit.push([h.x, h.y + 1, h.small ? 9 : 14, h.small ? 0.45 : 0.6, 0.75]);      // the fires, through the windows of the forge
    if (!vil.inside) lit.push([vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 6, 23, 0.9, 0.8]);      // and the brand the master carries
    if (lamp) lit.push([lamp[0] + 0.5, lamp[1] + 1, 21, 0.9, 0.85], [watch.x, watch.y, 15, 0.55, 0.6]);      // and the lantern of the watch, and what it throws on the ground about his feet
  }
  const shine = snowK > 0.3 ? 0 : Math.min(1, (wx.wet || 0) * 1.6) * la;      // how much the wet ground shines back what burns over it (painted below, when the dark has been laid)
  const folk = vil.npcs.slice(0, abroad).filter((n, i) => i < 2 || !(n.in || (vil.deep && !n.home))).map(n => ({ y: n.y, draw: () => { const f = n.path ? null : toHim(n.x, n.y); person(n.x, n.y, f ? Object.assign({}, n, { face: f }) : n); } }));
  const still = (x, y, o) => { const g = goIn(x, y); if (g) folk.push({ y: g.y, draw: () => person(g.x, g.y, Object.assign({}, o, { face: g.face, moving: true, walk: T * 8 + x })) }); else stand(x, y, o); };
  const stand = (x, y, o) => folk.push({ y, draw: () => { const f = o && o.moving ? null : toHim(x, y); person(x, y, Object.assign({ face: 'down', walk: 0, moving: false }, o, f ? { face: f } : null)); } });
  if (watch) folk.push({ y: watch.y, draw: () => person(watch.x, watch.y, { tunic: '#4a5068', hood: '#303655', stripe: '#9897b2', beard: true, hair: '#2a1c14', skin: '#d9a57c', face: watch.face, moving: watch.moving, walk: T * 8 }) });
  // The people with errands (VIL_ERRANDS): more of them in a greater town, each with what he went for in his hand on
  // the way home; when the light fails whoever of them is out makes for the nearest door, as everyone does.
  if (homeK < 1) VIL_ERRANDS.slice(0, [2, 3, 4, 4][townSize()]).forEach((e, i) => { const r = vilErrandAt(i, T); if (r.end === 0) return;
    const g = goIn(r.x, r.y), x = g ? g.x : r.x, y = g ? g.y : r.y, face = g ? g.face : r.end === 1 ? 'up' : r.face;
    folk.push({ y, draw: () => person(x, y, Object.assign({}, e.look, { face, carry: r.back ? e.carry : null, moving: g ? true : r.moving, walk: T * 8 + i })) });
  });
  // And the guard of the wall, who walks the top of the south wall by day and by night, his spear on his shoulder.
  { const r = vilRoundAt(VIL_WALL_WALK, T * 12, 90), sx = Math.round(r.x) + (r.face === 'left' ? 3 : -3);
    folk.push({ y: r.y, draw: () => person(r.x, r.y, { guard: true, tunic: '#a02d22', hair: '#b4bec8', skin: '#d9a57c', face: r.face, moving: r.moving, walk: T * 8 }) });
    folk.push({ y: r.y + 0.1, draw: () => { R(sx, r.y - 21, 1, 15, '#5a4326'); R(sx, r.y - 23, 1, 2, '#c1c7cc'); } }); }
  const notes = [];                    // marks over the heads of people who are waiting for you: [x, y, colour]
  const talks = [];                    // two with something to say to each other: [one, the other, a name for the pair]
  if (!(G.festival && G.festival.day === G.day)) {      // a carter and his mule, coming along the upper street to the gate, every so often: by day, and one who came in by day gets to the gate (he keeps off it while a procession has it)
    const cx = ((T * 13) % 900) - 60, cy = Math.round(streetY(cx)) + 2;
    if (cx > 8 && cx < 566 && nightAt((cx + 60) / 13) < 0.6) folk.push({ y: cy, draw: () => {
      const st = Math.sin(T * 9) > 0 ? 1 : 0;
      R(cx - 14, cy + 1, 30, 2, 'rgba(0,0,0,.2)');
      R(cx - 14, cy - 7, 13, 5, '#8a6a3a'); R(cx - 14, cy - 8, 13, 1, '#a8834a'); R(cx - 12, cy - 11, 9, 3, '#d9c27a'); R(cx - 12, cy - 12, 9, 1, '#e6d088');      // the cart and its load
      R(cx - 11, cy - 3, 5, 5, '#3a2a1c'); R(cx - 10, cy - 2, 3, 3, '#6b4f2c'); R(cx - 9 + st, cy - 1, 1, 1, '#3a2a1c');                                   // a wheel, turning
      R(cx - 1, cy - 5, 4, 1, '#5a4326');                                                                                                            // the shaft
      R(cx + 3, cy - 8, 10, 5, '#7a5e48'); R(cx + 3, cy - 8, 10, 1, '#94765c'); R(cx + 12, cy - 11, 4, 5, '#7a5e48'); R(cx + 12, cy - 13, 1, 3, '#5e4636'); R(cx + 15, cy - 9, 1, 1, '#1c1310');      // the mule
      R(cx + 4 + st, cy - 3, 1, 4, '#5e4636'); R(cx + 7 - st, cy - 3, 1, 4, '#5e4636'); R(cx + 10 + st, cy - 3, 1, 4, '#5e4636'); R(cx + 2, cy - 7, 1, 3, '#5e4636');
      R(cx - 7, cy - 11, 4, 4, '#4a6a8a'); R(cx - 7, cy - 11, 1, 4, '#2b405c'); R(cx - 4, cy - 10, 3, 1, '#d9a57c');
      R(cx - 6, cy - 14, 3, 3, '#d9a57c'); R(cx - 4, cy - 13, 1, 1, '#3a2a1c'); R(cx - 8, cy - 15, 7, 1, '#a16b34'); R(cx - 6, cy - 16, 3, 1, '#ebc673');      // the carter in a straw hat
    } });
  }
  // The same places at the fountain are used to find a visitor with the mouse.
  if (typeof fountainFolk === 'function') fountainFolk().forEach(({ q, owed }, i) => {
    const kind = q.giver.kind, Gv = GIVERS[kind], [gx, gy] = GIVER_AT[i];
    const look = Object.assign({ face: i === 1 ? 'left' : 'right', walk: 0, moving: false, tunic: Gv.tunic, hair: Gv.hair, skin: Gv.skin }, VIL_GIVER_DRESS[kind]);
    if (owed) look.carry = 'purse';
    folk.push({ y: gy, draw: () => person(gx, gy, look) });
    notes.push([gx, gy - 22, owed ? '#7fb85a' : '#e8b545']);
  });
  // Two men on the gate. The butt of each spear rests on the paving.
  for (const gy of [VIL_GATE.y - 11, VIL_GATE.y + 23]) folk.push({ y: gy, draw: () => {
    person(568, gy, { face: 'left', walk: 0, moving: false, guard: true, tunic: '#a02d22', hair: '#b4bec8', skin: '#d9a57c' });
    R(563, gy - 20, 1, 20, '#5a4326'); R(562, gy - 21, 3, 2, '#7d8c9c'); R(563, gy - 23, 1, 4, '#e1e5de'); R(563, gy - 18, 1, 2, '#e3b04a');
  } });
  if (!dark) {
    const m = placeOf('market'), notes0 = notes.length, talks0 = talks.length;
    // the market by day: the potter by his stall and the fruit seller behind her barrow; the dealer up on the block with
    // whoever he has to sell this week, as many as it holds (in a week of games his new men are roped in the street
    // instead: below); a guard by the pen, his spear grounded; and somebody come to look them over
    { const nod = i => (Math.sin(T * 1.5 + i * 2) > 0.6 ? -1 : 0), lot = (G.market || []).slice(games ? 4 : 0).slice(0, 4);
      still(m.x + 25, m.y + 31 + nod(0), { tunic: '#2f6db8', apron: true, beard: true, hair: '#2a1c14', skin: '#c9966c' });
      still(m.x + 10, m.y + 37 + nod(1), { tunic: '#3f7a5a', hood: '#ae633f', hair: '#6a4a2a', long: true });
      still(m.x + 62, m.y + 28 + nod(2), { tunic: '#7a2a8a', stripe: '#e3b04a', hair: '#2a1c14', skin: '#c9966c', face: 'left' });
      lot.forEach((g, i) => still(m.x + 34 + i * 7, m.y + 28, { tunic: '#b8a888', hair: g.look ? g.look.hair : '#2a1c14', skin: g.look ? g.look.skin : '#c9966c' }));
      still(m.x + 90, m.y + 37, { guard: true, tunic: '#a02d22', hair: '#b4bec8', skin: '#d9a57c' }); if (!homeK) folk.push({ y: m.y + 37.1, draw: () => { R(m.x + 94, m.y + 20, 1, 17, '#5a4326'); R(m.x + 94, m.y + 18, 1, 2, '#c1c7cc'); } });
      if (lot.length) still(m.x + 38, m.y + 42, { tunic: '#6a4a7a', hair: '#8a8a8a', skin: '#e3b48f', face: 'up' }); }
    // the town knows how your house stands, and shows it at the doors
    const hh = villa, forum = placeOf('contracts');
    if (G.denarii < 0) {                                                  // creditors at your own door
      still(hh.dx - 10, hh.dy + 3, { tunic: '#3a3a44', hair: '#2a1c14', face: 'up' }); still(hh.dx + 9, hh.dy + 4, { tunic: '#4a3a3a', hair: '#8a8a8a', face: 'up' });
      notes.push([hh.dx, hh.dy - 19, '#c23b2e']);
    }
    const asked = (G.contracts || []).find(c => c.asked);
    if (asked) {                                                          // a patron's man waiting at the forum with a message for you
      const mx = forum.dx + 17;      // under the east lamp, so his mark stays clear of the last tablet
      still(mx, forum.dy + 2, { carry: 'roll', tunic: (VIL_PATRONS[asked.patron] || VIL_PATRONS.magistrate).colour, hair: '#2a1c14' });
      notes.push([mx, forum.dy - 20, '#e3b04a']);
    }
    const call = (G.bouts || []).find(b => b.grudge && !b.done);
    if (call) {                                                           // a rival's champion in the east gate, on the way to the arena, calling you out
      const hd = call.houseId && typeof houseDef === 'function' ? houseDef(call.houseId) : null;
      { const cy = VIL_GATE.y + 14; still(556, cy, { tunic: hd ? hd.col : '#55555a', hair: '#2a1c14', face: 'left' }); if (!homeK) folk.push({ y: cy + 0.1, draw: () => { R(560, cy - 18, 1, 18, '#5a4326'); R(559, cy - 20, 3, 3, '#c9d1d9'); } });
        notes.push([556, cy - 22, '#c23b2e']); }
    }
    if (games) (G.market || []).slice(0, 4).forEach((g, i) => {           // games week: the dealer's new men, roped in a line by the stalls
      const x = m.x + m.w + 5 + i * 7, y = m.dy - 3 + (i % 2);
      still(x, y, { tunic: '#b8a888', hair: g.look ? g.look.hair : '#2a1c14', skin: g.look ? g.look.skin : '#c9966c', face: 'left' });
      if (i && !homeK) folk.push({ y: y + 0.1, draw: () => {
        R(x - 7, y - 9, 7, 1, '#58381e'); R(x - 5, y - 8, 4, 1, '#ab733c'); R(x - 2, y - 10, 1, 2, '#e0b676');
      } });
    });
    // the forum is never empty by day: the clerk behind his desk, the money-changer behind his bench and a man stopped to
    // talk to him, men reading the board, another with business before the clerk, and one walking up and down before
    // the steps waiting to be seen. More offers posted, more people.
    { const fo = placeOf('contracts'), fy = fo.y, n = clamp(3 + (G.contracts || []).length, 3, 6) + (games ? 1 : 0), lean = i => Math.sin(T * 0.6 + i * 2.1) > 0.9 ? 1 : 0;
      const men = [
        [fo.x + fo.w - 22, fy + 43, { tunic: '#e8dcc0', carry: 'tablet', stripe: '#85456c', hair: '#8a8a8a', face: n >= 6 ? 'right' : 'down' }],
        [fo.x + 23, fy + 43, { tunic: '#a8763a', beard: true, hair: '#2a1c14', face: 'left' }], [fo.x + 16, fy + 48, { tunic: '#4f7f86', hair: '#8a8a8a', skin: '#e3b48f', face: 'right' }],
        [fo.dx - 9, fy + 51, { tunic: '#7a7a3a', hair: '#2a1c14', face: 'up' }],      // a hood must clear the seals even as he leans in
        [fo.dx + 6, fy + 51, { tunic: '#4a6a8a', hair: '#6a4a2a', skin: '#c9966c', face: 'up' }],
        [fo.x + fo.w - 8, fy + 48, { tunic: '#3f7a5a', hair: '#2a1c14', skin: '#8a5a3a', face: 'left' }],
      ].slice(0, Math.min(6, n));
      men.forEach(([mx, my, o], i) => still(mx, my - (o.face === 'up' ? lean(i) : 0), o));
      talks.push([{ x: men[1][0], y: men[1][1] }, { x: men[2][0], y: men[2][1] }, 'forum']);
      if (men.length >= 6) talks.push([{ x: men[0][0], y: men[0][1] }, { x: men[5][0], y: men[5][1] }, 'clerk']);
      if (n >= 7) { const u = (T * 0.035) % 2, k = u < 1 ? u : 2 - u; still(fo.x + 2 + k * 30, fy + 53, { tunic: '#8a4a3a', hair: '#6a4a2a', face: u < 1 ? 'right' : 'left', moving: true, walk: T * 7 }); } }
    // two who meet every morning on the east side of the square, and have never yet run out of things to say
    still(327, 112, { tunic: '#b06a8a', long: true, hair: '#3a2a1c', skin: '#e3b48f', face: 'right' }); still(336, 113, { tunic: '#5a8a9a', beard: true, hair: '#c9c2b2', face: 'left' }); talks.push([{ x: 327, y: 112 }, { x: 336, y: 113 }, 'square']);
    // games week: the school's men are marched from their own gate to the east gate, on the way to the arena, once, and
    // wait there in a rank while there are bouts still to fight and the master is in the town
    if (games && !G.field && !vil.out && (G.bouts || []).some(b => !b.done)) {
      const men = G.roster.filter(g => !g.away && g.injury <= 0).slice(0, 6), lu = placeOf('ludus');
      if (vil.march !== G.day) { vil.march = G.day; vil.marchT = T; }
      const t = T - vil.marchT, x0 = lu.dx, x1 = 560, dur = (x1 - x0) / 46;
      men.forEach((g, i) => { const tx = x1 - i * 9, s = clamp((t - i * 0.4) / dur, 0, 1), px = x0 + (tx - x0) * s + (604 - tx) * homeK * s, py = Math.round(streetY(px)) - 4 + (i % 2) * 3, going = s < 1 || homeK > 0;      // (along the street, and round its turn)
        if (s > 0 && px < 580) folk.push({ y: py, draw: () => person(px, py, { face: dawn && homeK > 0 ? 'left' : 'right', moving: going, walk: T * 9 + i * 2, tunic: '#c23b2e', stripe: '#e7c075', hair: g.look.hair, skin: g.look.skin }) }); });
    }
    // children chasing each other round the fountain, and the dog that goes with them (none of them, nor the pigeons, when it rains)
    const dryNow = !(wx.rain > 0.3);
    for (let i = 0; i < 2 && dryNow; i++) { const an = T * 1.3 + i * 0.8, g = goIn(296 + Math.cos(an) * 24, 124 + Math.sin(an) * 14, 296, 124), cx = g ? g.x : 296 + Math.cos(an) * 24, cy = g ? g.y : 124 + Math.sin(an) * 14; folk.push({ y: cy, draw: () => vilChild(ctx, cx, cy, g ? g.face : Math.sin(an) > 0 ? 'left' : 'right', T * 16 + i, i ? '#b06a8a' : '#5a8a9a') }); }
    if (dryNow) {
      // A mother and child by the west bench make for the same door when the light fails.
      still(259, 119, { face: 'right', long: true, tunic: '#9a503a', hair: '#3a2a1c', hood: '#667e86' });
      const child = goIn(266, 120, 259, 119) || { x: 266, y: 120, face: 'left' };
      folk.push({ y: child.y, draw: () => vilChild(ctx, child.x, child.y, child.face, T * 12, '#667e86', !homeK) });
      const an = T * 1.3 - 0.55, x = 296 + Math.cos(an) * 26, y = 125 + Math.sin(an) * 15;
      const g = goIn(x, y, 296, 124) || { x, y };
      folk.push({ y: g.y, draw: () => vilTownDog(R, g.x, g.y, Math.sin(an) > 0, T) });
    }
    // Pigeons peck between the benches, then rise as a flock when a walker comes through.
    if (dryNow) [[265, 133], [276, 147], [283, 143], [303, 135], [304, 146], [311, 131], [328, 134]].forEach(([x, y], i) => {
      const q = Math.max(vil.flock > 0 ? 1 - vil.flock / 2.6 : 0, homeK), left = i % 2 === 0;
      const fx = x + (left ? -1 : 1) * q * (30 + i * 6), fy = y - q * (50 + i * 5);
      ctx.globalAlpha = 1 - q * 0.8;
      vilBird(R, fx, fy, left, vil.flock > 0 || homeK > 0, T + i * 0.34, false, i % 3 === 0);
      ctx.globalAlpha = 1;
    });
    if (homeK > 0) { notes.length = notes0; talks.length = talks0; }      // (nothing is asked of, and nothing is said by, people who are going home)
  }
  // a festival: its procession goes along the upper street and out at the east gate, for the arena, over and over, all day (and the one that is in the street when night falls goes on out)
  if (G.festival && G.festival.day === G.day) {
    const kind = (G.festival.shown || G.festival.type) === 'funeral' ? 'funeral' : (G.festival.shown || G.festival.type) === 'triumph' ? 'triumph' : 'rite', hx = ((T * 15) % 780) - 100, hy = 82, late = nightAt((hx + 100) / 15) >= 0.6;
    const one = (off, o, extra) => { const px = hx - off, py = Math.round(streetY(px)) - 1 + (off % 3); if (late || px < 6 || px > 572) return; folk.push({ y: py, draw: () => { person(px, py, Object.assign({ face: 'right', moving: true, walk: T * 8 + off }, o)); if (extra) extra(px, py); } }); };
    if (kind === 'funeral') {
      one(0, { tunic: '#2a2a30', hair: '#2a1c14' }, (px, py) => {
        const fl = Math.sin(T * 11) > 0 ? 1 : 0;
        R(px + 4, py - 17, 1, 10, '#3a2a1c'); R(px + 3, py - 17, 3, 1, '#ab7332'); R(px + 3, py - 20, 3, 3, '#d15321'); R(px + 4, py - 21 - fl, 1, 4 + fl, '#ffca52');
      });
      one(12, { tunic: '#3a3a44', hair: '#6a4a2a' }); one(24, { tunic: '#3a3a44', hair: '#2a1c14' }, (px, py) => {
        for (const dx of [-3, 9]) R(px + dx, py - 17, 1, 7, '#694226');
        R(px - 4, py - 18, 20, 2, '#5e4426'); R(px - 2, py - 21, 16, 3, '#e8e2d2'); R(px + 10, py - 22, 3, 2, '#b47d52');
        R(px + 2, py - 21, 6, 4, '#754466'); R(px + 2, py - 18, 6, 1, '#deab56');
        for (let j = 0; j < 4; j++) R(px + 1 + j * 2, py - 22, 2, 1, j % 2 ? '#c75c45' : '#698034');
      });
      for (let q = 0; q < 4; q++) one(40 + q * 8, { hood: '#312939', tunic: q % 2 ? '#2a2a30' : '#4a3a3a', hair: q % 2 ? '#c9c2b2' : '#2a1c14' });                                                                // the mourners
    } else if (kind === 'triumph') {
      one(0, { guard: true, tunic: '#a02d22', hair: '#b4bec8' }, (px, py) => {
        R(px + 4, py - 24, 1, 18, '#8a6230'); R(px + 2, py - 23, 5, 2, '#8d291c'); R(px + 3, py - 27, 3, 4, '#d58b22');
        for (const d of [-1, 1]) for (let j = 0; j < 4; j++) {
          const x = px + 4 + d * (2 + j), y = py - 27 - (j >> 1);
          R(x, y, 1, 4 - (j % 2), '#ab601d'); R(x, y, 1, 2, '#ffcf56');
        }
        R(px + 4, py - 29, 1, 5, '#ffe582'); R(px + 5, py - 29, 2, 1, '#e8b545');
      });
      for (let q = 0; q < 5; q++) one(10 + q * 9, { guard: true, tunic: '#a02d22', hair: '#b4bec8' }, (px, py) => {
        R(px + 4, py - 18, 1, 14, '#633722'); R(px + 4, py - 21, 1, 4, '#c1c7cc'); R(px + 4, py - 17, 2, 1, '#b13522');
      });
      for (let q = 0; q < 3; q++) one(58 + q * 8, { tunic: '#8a7a5a', hair: '#2a1c14', skin: '#c9966c' }, (px, py) => { if (q) R(px + 3, py - 9, 5, 1, '#6b5334'); });                                   // captives, roped
      one(86, { tunic: '#7a5e48', hair: '#2a1c14', beard: true }, (px, py) => {      // the spoils, heaped on a handcart
        R(px - 16, py - 8, 13, 6, '#8a6a3a'); R(px - 16, py - 9, 13, 1, '#a8834a'); R(px - 16, py - 6, 13, 1, '#633d24');
        for (const dx of [-14, -8]) { R(px + dx, py - 4, 4, 5, '#3a2a1c'); R(px + dx + 1, py - 3, 2, 2, '#ad814f'); }
        R(px - 14, py - 12, 9, 3, '#daa236'); R(px - 11, py - 14, 4, 4, '#f8c759'); R(px - 13, py - 12, 4, 1, '#ffe384');
      });
    } else {
      one(0, { tunic: '#f1ead8', stripe: '#a43422', hair: '#c9c2b2' }, (px, py) => {
        R(px + 4, py - 28, 1, 22, '#8a6230'); R(px + 1, py - 26, 7, 7, '#7a2a8a'); R(px, py - 27, 9, 1, '#e8b545');
        R(px + 3, py - 24, 3, 1, '#e8b545'); R(px + 4, py - 25, 1, 3, '#ffe187');
        for (let i = 0; i < 4; i++) R(px + 1 + i * 2, py - 20, 1, 2, '#e8b545');
      });
      for (const off of [11, 21]) one(off, { tunic: '#f1ead8', stripe: '#a43422', hair: off === 11 ? '#3a2a1c' : '#6a4a2a' });
      one(33, { tunic: '#4a6a8a', hair: '#2a1c14' }, (px, py) => { R(px + 3, py - 11, 5, 1, '#efd083'); R(px + 7, py - 12, 1, 3, '#9c6024'); });
      one(44, { tunic: '#7a7a3a', hair: '#2a1c14' }, (px, py) => {
        R(px + 2, py - 9, 5, 5, '#9f4527'); R(px + 2, py - 9, 5, 1, '#e8dcc0'); R(px + 2, py - 5, 5, 1, '#cc983c');
        R(px + 3, py - 8, 1, 3, '#d39052'); R(px + 5, py - 8, 1, 3, '#d39052'); R(px + 4, py - 11 + (Math.sin(T * 12) > 0 ? 1 : 0), 3, 1, '#633722');
      });
      one(71, { tunic: '#8a4a3a', hair: '#2a1c14', beard: true }, (px, py) => {      // a drover and his garlanded ox
        const step = Math.sin(T * 8) > 0 ? 1 : -1;
        R(px + 4, py - 7, 14, 1, '#77582c');
        for (const dx of [8, 15]) { R(px + dx - step, py - 4, 2, 4, '#a59d87'); R(px + dx + step, py - 4, 2, 5, '#d4cab7'); }
        R(px + 6, py - 9, 12, 6, '#e8e2d2'); R(px + 16, py - 12, 5, 5, '#e8e2d2'); R(px + 19, py - 10, 1, 1, '#3a2a1c');
        R(px + 19, py - 8, 3, 2, '#c79678'); R(px + 20, py - 13, 1, 2, '#a98a52'); R(px + 16, py - 10, 1, 5, '#a42f1e');
        for (let q = 0; q < 4; q++) R(px + 7 + q * 3, py - 10, 2, 1, q % 2 ? '#c23b2e' : '#4a6a2a');
      });
      for (let q = 0; q < 3; q++) one(83 + q * 10, { tunic: ['#a8763a', '#6a4a7a', '#3f7a5a'][q], long: q === 1, hair: q % 2 ? '#6a4a2a' : '#2a1c14' });                                                              // and whoever cares to follow
    }
  }
  if (vil.stew) { const s = vil.stew; folk.push({ y: s.y, draw: () => {      // the steward, with his tablets under his arm
    const f = s.moving ? s.face : toHim(s.x, s.y) || s.face;
    person(s.x, s.y, { face: f, walk: s.walk, moving: s.moving, tunic: STEW.tunic, beard: true, carry: 'tablet', hair: STEW.hair, skin: STEW.skin });
  } }); }
  if (!vil.inside) folk.push({ y: vil.y, draw: () => {
    const look = { town: true, t: T, face: vil.face, walk: vil.walk, moving: vil.moving, tunic: '#f1ead8', stripe: '#7a2a8a', hair: '#4a3320', laurel: true };
    if (vil.idleT > 4 && !vil.path) look.face = ['left', 'down', 'right', 'down'][Math.floor((vil.idleT - 4) / 2.4) % 4];      // left standing, he looks up and down the street
    const k = vil.enter ? clamp(vil.enter.t / DOOR_IN, 0, 1) : vil.outT > 0 ? vil.outT / DOOR_OUT : 0;      // how far into the doorway he is
    if (k <= 0) { person(vil.x, vil.y, look); return; }
    // going in: up off the step into the doorway, growing small as he goes (a little smaller than the door), and gone
    const p = placeOf(vil.enter ? vil.enter.key : vil.outKey), dx = p.dx, dy = p.y + p.h, s = 1 - 0.42 * k, x = vil.x + (dx - vil.x) * k, y = vil.y + (dy - vil.y) * k;
    plainly(() => { ctx.save(); ctx.globalAlpha = k > 0.82 ? Math.max(0, (1 - k) / 0.18) : 1; ctx.translate(Math.round(x), Math.round(y)); ctx.scale(s, s);
      vilPerson(ctx, 0, 0, Object.assign(look, vil.enter ? { face: 'up', moving: true, walk: T * 14 } : { face: 'down', moving: true, walk: T * 14 }));
      ctx.restore(); });
  } });
  vil.cold = (typeof seasonNo === 'function' ? seasonNo(G.day) : 0) === 3;      // in winter everybody in the streets breathes a little cloud (vilBreath)
  folk.push({ y: 124.99, draw: washing });      // (a hair before whoever stands level with its posts, who is in front of it)
  sway.forEach((lay, i) => { const [tx, ty] = VIL_TREES[i]; folk.push({ y: ty + 1.99, plain: true, draw: () => { if (drawn.some(p => p.y < ty + 2 && p.y > ty - 34 && Math.abs(p.x - tx) < 16)) lay(); } }); });
  folk.sort((p, q) => p.y - q.y).forEach(p => (p.plain ? p.draw() : behind(p.y, p.draw, true)));
  vil.cold = false;
  // two who have stopped near each other have something to say; so have those who stand about talking all day. Rest
  // the mouse on any of them and what they are saying is read out (see the foot of this function): the talk of the town.
  for (let i = 0; i < abroad; i++) for (let j = i + 1; j < abroad; j++) {
    const p = vil.npcs[i], q = vil.npcs[j];
    if (dark || p.path || q.path || p.home || q.home || Math.hypot(p.x - q.x, p.y - q.y) > 18) continue;
    talks.push([p, q, 'pair' + i + j]);
  }
  let heard = null;
  const speakers = [];
  talks.forEach(([p, q, id], ti) => {
    const who = Math.floor(schoolT / 1.4 + ti * 0.37) % 2 ? p : q, n = quiet ? 3 : 1 + Math.floor(T * 3 + ti) % 3;
    if (!speakers.some(s => Math.abs(s.x - who.x) < 12 && Math.abs(s.y - who.y) < 10)) speakers.push({ x: who.x, y: who.y, n });
    const m = vil.hover; if (m && !heard && [p, q].some(o => Math.abs(m.x - o.x) <= 7 && m.y >= o.y - 26 && m.y <= o.y + 3)) heard = { p, q, id };
  });
  if (heard) { for (const o of [heard.p, heard.q]) if (o.wait !== undefined) o.wait = Math.max(o.wait, 1.2); }      // they do not walk off while they are being listened to
  vil.heard = heard ? heard.id : null;

  // small life: butterflies by day, a leaf coming down from a tree, sparrows on the roofs, light on the water, rings where rain falls
  const SEn = typeof seasonNo === 'function' ? seasonNo(G.day) : 0;
  if (night < 0.4 && wx.rain < 0.2 && SEn < 2) for (let i = 0; i < 6; i++) {      // butterflies, in spring and summer: fewer and fewer of them as the light goes
    if (night > 0.28 + i * 0.02) continue;
    const bx = 30 + ((i * 97) % 530) + Math.sin(T * 0.5 + i * 2) * 18 + Math.sin(T * 2.3 + i) * 3, by = [18, 44, 100, 132, 176, 120][i] + Math.cos(T * 0.4 + i) * 6 + Math.sin(T * 3.1 + i) * 2, open = Math.sin(T * 14 + i) > 0, c = ['#f4f4f0', '#f2d060', '#e8a0c0', '#a8c0f0'][i % 4];
    R(bx, by, 1, 1, '#2a1c14'); if (open) { R(bx - 1, by - 1, 1, 2, c); R(bx + 1, by - 1, 1, 2, c); } else R(bx, by - 1, 1, 1, c);
  }
  VIL_TREES.forEach(([tx, ty], i) => { const span = 1.6 - wx.gust, p2 = (((typeof sceneRun === 'function' ? sceneRun('leaf', T, 0.11 / span) : T * 0.11 / span) + i * 0.37) % 1) * span; if (SEn < 3 && p2 < 1 && (i % 3 === 0 || wx.gust > 0.3 || SEn === 2)) R(tx - 4 + Math.sin(p2 * 8 + i) * 4 + wx.gust * p2 * 20, ty - 12 + p2 * 13, Math.sin(p2 * 18) > 0 ? 2 : 1, 1, SEn === 2 ? (i % 2 ? '#d08a3a' : '#a8562a') : i % 2 ? '#8ab04a' : '#b8a040'); });      // a leaf coming down: from every tree in autumn, from none in winter
  const roost = clamp((night - 0.38) / 0.12, 0, 1);      // (the sparrows go up off the roofs in the dusk, and are not seen till morning)
  if (night < 0.5 && wx.rain < 0.3) VIL_DOORS.forEach((p, i) => {
    if (p.kind === 'market') return;
    for (let q = 0; q < 2; q++) { const cyc = (T * 0.07 + i * 0.31 + q * 0.5) % 1, away = cyc > 0.86 || roost > 0, sx = p.x + 6 + ((i * 13 + q * 23 + Math.floor(T * 0.07 + i * 0.31 + q * 0.5) * 7) % Math.max(4, p.w - 12)), sy = p.y + 3 + q * 3, hop = Math.sin(T * 6 + i + q) > 0.7 ? 1 : 0;
      if (away) {
        const k = roost > 0 ? roost * (4 + (i + q) % 3) : (cyc - 0.86) / 0.14;
        if (sy - k * 16 < -2) continue;
        vilBird(R, sx + k * 30, sy - k * 16, false, true, T + i, true);
      } else vilBird(R, sx, sy + 2 - hop, q === 0, false, T + i + q, true);
    }
  });
  sceneRain(ctx, 590, 190, T, wx.rain, 150, Object.assign({ part: 2, hid: vilBlocked }, VIL_RAIN));      // where the rain strikes the ground (not the roofs: it is seen to go, there, and that is all)
  // PASS 28. leaves turning in the light on every tree
  if (night < 0.6 && SEn < 3) VIL_TREES.forEach(([tx, ty], i) => behind(ty + 2, () => { for (let q = 0; q < 2; q++) { const a = T * 1.1 + (typeof sceneRun === 'function' ? sceneRun('gust', T, wx.gust || 0) : 0) * 3 + i * 1.7 + q * 2.4; if (Math.sin(a * 1.3) > 0.2) R(tx - 3 + Math.cos(a) * 3, ty - 10 + Math.sin(a * 0.7) * 3, 1, 1, SEn === 2 ? 'rgba(250,210,130,.75)' : 'rgba(200,236,150,.75)'); } }));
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
  if (wx.rain < 0.2) { const q = (T % 37) / 9; if (q < 1 && nightAt(q * 9) < 0.6) for (let i = 0; i < 6; i++) { const bx = -20 + q * 640 - Math.abs(i - 2.5) * 6, by = 40 + q * 30 + (i - 2.5) * 5, f = Math.floor(T * 8 + i) % 2 ? -1 : 1; R(bx + 2, by + 3, 3, 1, 'rgba(0,0,0,.15)'); R(bx, by, 2, 1, '#2a2a33'); R(bx - 2, by + f, 2, 1, '#2a2a33'); R(bx + 2, by + f, 2, 1, '#2a2a33'); } }

  // the colour of the hour over everything; then, after dark, the lamps. The dark is not laid flat over the town: it is
  // a sheet of its own (vil.dark), the colour of the hour, with a warm hole let into it wherever something burns, and
  // that is what is laid over the map. So by a torch, before an open door and under a lit window the ground, the walls
  // and whoever stands there are seen in their own colours, warmed by the fire, and the rest of the town is dark.
  if (sky.tint !== '#ffffff') {
    if (!lit.length) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = sky.tint; ctx.fillRect(0, 0, 590, 190); ctx.globalCompositeOperation = 'source-over'; }
    else { const dk = vil.dark || (vil.dark = document.createElement('canvas')); if (dk.width !== 590 || dk.height !== 190) { dk.width = 590; dk.height = 190; }
      const dc = dk.getContext('2d'); dc.globalCompositeOperation = 'source-over'; dc.fillStyle = sky.tint; dc.fillRect(0, 0, 590, 190);
      for (const [lx, ly, r, k, flat] of lit) { const a = k * la, g = dc.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(255,224,168,${a.toFixed(3)})`); g.addColorStop(0.5, `rgba(255,208,144,${(a * 0.6).toFixed(3)})`); g.addColorStop(1, 'rgba(255,196,124,0)');
        dc.save(); dc.translate(lx, ly); dc.scale(1, flat); dc.fillStyle = g; dc.fillRect(-r, -r, r * 2, r * 2); dc.restore(); }
      ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true; ctx.drawImage(dk, 0, 0, 590, 190); ctx.imageSmoothingEnabled = false; ctx.globalCompositeOperation = 'source-over'; }
  }
  if (la > 0) {
    const glow = (gx, gy, r, a) => sceneGlow(ctx, gx, gy, r, '255,170,80', a * la);      // the halo of a flame: small, since what it lights is lit already
    // Wet ground shines back whatever burns over it: a broken streak of the fire's colour lying toward us from the foot
    // of each flame, steadier on stone than in the mud; behind whoever stands on it, and on no dot where something
    // stands on the map.
    if (shine > 0.02) {
      const TS = townSize(), stone = (x, y) => TS >= 3 || (x > 250 && x < 350) || (TS >= 2 && (y < 100 || x >= VIL_BEND[1])), W = VILLAGE.W;
      const flames = torches.slice(0, 8).map(([lx, ly]) => [lx, ly + 2, 1]).concat([[mk.x + 60, mk.y + 44, 1], [fm.dx - 20, fm.y + fm.h + 2, 0.8], [fm.dx + 19, fm.y + fm.h + 2, 0.8]], hearths.map(h => [h.x, f.y + f.h + 2, h.small ? 0.35 : 0.6]), lamp ? [[lamp[0], watch.y + 2, 0.9]] : [], vil.inside ? [] : [[vil.x + (vil.face === 'left' ? -5 : 5), vil.y + 2, 0.9]]);
      ctx.globalCompositeOperation = 'lighter';
      for (const [fx, fy, k] of flames) { const dull = stone(fx, fy) ? 1 : 0.55; behind(fy, () => {
        for (let r = 0; r < 13; r++) { const yy = Math.round(fy) + r, w = r < 3 ? 3 : r < 8 ? 2 : 1, x0 = Math.round(fx + Math.sin(T * 3.1 + r * 1.7 + fx) * r / 6) - (w >> 1);
          if ((r + Math.floor(T * 2.3 + fx)) % 4 === 3 || yy < 0 || yy >= VILLAGE.H || x0 < 0 || x0 + w > W || (vil.stands && (vil.stands[yy * W + x0] || vil.stands[yy * W + x0 + w - 1]))) continue;      // (broken, as water breaks it)
          R(x0, yy, w, 1, `rgba(255,178,96,${(0.8 * shine * k * dull * (1 - r / 13)).toFixed(3)})`); } }); }
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const p of VIL_DOORS) if (p.kind !== 'market') { ctx.fillStyle = `rgba(170,190,255,${(0.22 * la).toFixed(3)})`; ctx.fillRect(p.x, p.y, p.w, 1); ctx.fillRect(p.x, p.y, 1, 14); ctx.fillStyle = `rgba(170,190,255,${(0.1 * la).toFixed(3)})`; ctx.fillRect(p.x, p.y + 1, p.w, 2); }      // PASS 31: the moon along the ridges and gable ends of the roofs
    ctx.globalAlpha = la;
    for (const [x, y, foot] of wins) behind(foot, () => vilWindowLight(R, x, y, schoolT));
    // A lamp in the gallery over the Household door, behind the lattice.
    R(villa.dx - 2, villa.y + 26, 4, 3, '#b8743a'); R(villa.dx - 1, villa.y + 27, 2, 2, '#ffd482');
    R(villa.dx, villa.y + 27, 1, 1, Math.sin(schoolT * 7) > 0 ? '#fff5c0' : '#ffe399');
    ctx.globalAlpha = 1; for (const pl of PLACES) if (pl.kind !== 'market' && pl.kind !== 'forum') glow(pl.dx, pl.y + pl.h + 1, 11, 0.26); ctx.globalAlpha = la;
    for (const [lx, ly] of torches) {
      behind(ly + 2, () => vilTorch(ctx, R, lx, ly, schoolT, quiet ? { rain: wx.rain } : wx));
      ctx.globalAlpha = 1; glow(lx, ly - 8, 10, 0.34); ctx.globalAlpha = la;
    }
    // the coals of the market's brazier, alight; and the two lamps of the forum's porch
    { const bx = mk.x + 60, by = mk.y + 36; behind(mk.y + 43, () => { R(bx - 2, by - 3 - fl, 4, 3 + fl, '#e2702a'); R(bx - 1, by - 2 - fl, 2, 2, '#f5c04a'); }); ctx.globalAlpha = 1; glow(bx, by - 2, 10, 0.34); ctx.globalAlpha = la; }
    for (const lx of [fm.dx - 20, fm.dx + 19]) { const ly = fm.y + 26; R(lx - 1, ly, 3, 3, '#e2702a'); R(lx, ly + 1 - fl, 1, 2, '#f5c04a'); ctx.globalAlpha = 1; glow(lx + 0.5, ly + 1, 8, 0.3); ctx.globalAlpha = la; }
    if (!vil.inside) behind(vil.y, () => { if (typeof sceneLean === 'function') sceneLean(ctx, vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 13 - fl, 2, 3 + fl, '#e2702a', vil.y - 10, sceneLeanOf(T, 7, wx)); else R(vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 13 - fl, 2, 3 + fl, '#e2702a'); R(vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 10, 1, 4, '#3a2a1c'); });     // he carries a brand (and takes it in with him: indoors he is not on the map, and no more is it)
    if (lamp) { const [lx, ly] = lamp; behind(watch.y, () => { R(lx, ly + 2, 1, 12, '#3a2a1c'); R(lx - 2, ly - 2, 5, 5, '#55361e'); R(lx - 1, ly - 3, 3, 1, '#c38c3a'); R(lx - 1, ly + 1, 3, 1, '#e5a543'); R(lx - 1, ly - 1, 3, 2, '#e2702a'); R(lx, ly - 1 - fl, 1, 2, '#f5c04a'); }); ctx.globalAlpha = 1; glow(lx + 0.5, ly, 9, 0.32); ctx.globalAlpha = la; }      // the lantern of the watch, at the head of its pole
    ctx.globalAlpha = 1; if (!vil.inside) glow(vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 12, 9, 0.32);
    // And an edge of that light on whoever is still abroad: cold from the moon, warm from an open door, a torch, or
    // the brand the master carries, on the side of him it is on and by how near he is. Whoever stands in front of
    // one of them is in front of the light on him as well.
    if (drawn.length && typeof sprLight === 'function') {
      const FIRE = '255,168,84', MOON = '150,172,240', moonA = sky.moon ? 0.26 * night * (1 - litOver) * sky.up : 0, moonLeft = sky.moon && sky.moon[0] < 295;
      const fires = torches.map(([lx, ly]) => [lx, ly - 6, 30]).concat(PLACES.filter(p => p.kind !== 'market' && p.kind !== 'forum').map(p => [p.dx, p.y + p.h + 1, 24]), [[mk.x + 60, mk.y + 34, 24], [fm.dx - 20, fm.y + 27, 22], [fm.dx + 19, fm.y + 27, 22]], vil.inside ? [] : [[vil.x + (vil.face === 'left' ? -5 : 5), vil.y - 8, 15]], lamp ? [[lamp[0], lamp[1], 16]] : []);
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
        behind(p.y, () => vilPerson(ctx, p.x, p.y, Object.assign({}, p.o, { lightOnly: true, light: { la: a1, lc: c1, ra: a2, rc: c2, ta, tc } })));
        if (before.length) ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  if (wx.white > 0) { ctx.fillStyle = `rgba(244,248,252,${((vil.snow ? 0.06 : 0.3) * wx.white).toFixed(3)})`; ctx.fillRect(0, 0, 590, 190); }      // the white of a snowy day over everything (and all the snow there is, where the map has not been painted for winter)
  sceneSnow(ctx, 590, 190, T, wx.snow, 110); sceneStorm(ctx, 590, 190, T, wx);
  if (wx.rain > 0) {
    sceneRain(ctx, 590, 190, T, wx.rain, 150, Object.assign({ part: 1 }, VIL_RAIN));
  }
  if (wind > 0) {
    ctx.globalAlpha = wind;
    for (let i = 0; i < 6; i++) {
      const x = (i * 211 + T * 120) % 640 - 20, y = 20 + (i * 43) % 160 - Math.abs(Math.sin(T * 5 + i)) * 8;
      const turn = Math.round(Math.sin(T * 10 + i)), dry = SEn >= 2 || i % 2 === 0;
      R(x, y, 2, 1, dry ? '#a8722e' : '#557135'); R(x + 1, y + turn, 1, 1, dry ? '#e6ae54' : '#b1bf59');
    }
    ctx.globalAlpha = 1;
  }

  sceneGrade(ctx, sky, wx);
  sceneVignette(ctx, 590, 190, 0.3);

  // On snow and after dark the directions and the marks over people's heads keep their colours.
  const end = vil.path && vil.path[vil.path.length - 1], guide = ui.wayTo, guideEast = guide === 'gate' || isOut(guide);
  if (end) behind(0, () => { vilRoute(R, schoolT); vilGoal(R, end.x, end.y, schoolT); });
  const hov = vil.hover ? villageAt(vil.hover.x, vil.hover.y) : null;
  for (const p of PLACES) {
    const going = p.key === to, led = p.key === guide;
    if (going || led || p.key === hov) vilCorners(R, p.x - 2, p.y - 2, p.w + 4, p.h + 6, led || going);
    if (led && !going) vilPointer(R, p.dx, p.dy - 16 + Math.round(Math.sin(schoolT * 5)), true);
  }
  if (hov === 'gate' || east || guideEast) vilCorners(R, 564, VIL_GATE.y - 27, 25, 48, east || guideEast);
  if (guideEast && !east) vilPointer(R, 576, gy0 - 4 + Math.round(Math.sin(schoolT * 5)), true);
  const hg = giverOf(hov), tg = giverOf(to);
  for (let i = 0; i < GIVER_AT.length; i++) if (i === hg || i === tg) {
    const [x, y] = GIVER_AT[i]; vilCorners(R, x - 7, y - 18, 15, 22, i === tg);
  }
  for (const s of speakers) vilSpeech(R, s.x, s.y, s.n);
  for (const [x, y, c] of notes) vilNotice(R, x, y - 1 + Math.round(Math.sin(schoolT * 5)), c);
  if (!vil.inside && !vil.enter) vilPointer(R, vil.x, vil.y - 23 + Math.round(Math.sin(schoolT * 5)), false);

  // Names over the doors, the destination in gold, and how many things wait inside. They are written over the map as text of
  // the page (see villageLabels), so that they are sharp and never smaller than can be read; on the canvas only where
  // there is no page to write on.
  const marks = typeof villageMarks === 'function' ? villageMarks() : {};
  const ov = typeof document !== 'undefined' ? document.getElementById('vlabels') : null, sc = cv.clientWidth > 0 ? cv.clientWidth / VILLAGE.W : 1, tight = sc < 0.9 || (!!ov && typeof provTextW === 'function');      // (tight: the names must be kept short. In the letters of the map they always must: those are wider than the type of the page.)
  // The gate says what lies beyond it that will not wait: games this week (and how many bouts are still to fight).
  const gateLabel = games ? (tight ? $t('village.drawVillage.gateLabel.gate_games') : $t('village.drawVillage.gateLabel.gate_games_this_week')) : 'GATE';
  const labelOf = p => p.name.toUpperCase();
  const say = !vil.hover ? '' : heard ? $t('village.drawVillage.say.the_talk_of_the_town_what_these') : hov === 'gate' ? $t('village.drawVillage.say.the_east_gate_out_to_the_arena', { v: open ? $t('village.drawVillage.say.and_the_province_beyond') : $t('village.drawVillage.say.the_roads_beyond_them_open_after') }) : hg >= 0 && fountainFolk()[hg] ? (fountainFolk()[hg].owed ? $t('village.drawVillage.say.name_what_has_come_to_pay_what', { name: fountainFolk()[hg].q.giver.name.toUpperCase(), what: GIVERS[fountainFolk()[hg].q.giver.kind].what.toUpperCase() }) : $t('village.drawVillage.say.name_what_has_work_for_you_click', { name: fountainFolk()[hg].q.giver.name.toUpperCase(), what: GIVERS[fountainFolk()[hg].q.giver.kind].what.toUpperCase() })) : hov ? PLACE_INFO[hov].split(':')[0] + ': ' + (typeof villageStatus === 'function' ? villageStatus(hov) : PLACE_INFO[hov].split(': ')[1]) + (hov === vil.inside ? $t('village.drawVillage.say.open_now') : $t('village.drawVillage.say.click_to_walk_there')) : $t('village.drawVillage.say.v_w_a_s_d_to_walk_click_a', { v: fountainFolk().length ? $t('village.drawVillage.say.click_anyone_waiting_by_the') : '' });
  const rumour = heard ? (list => list.length ? list[(vilWord(heard.id) + G.day * 5) % list.length] : '')(typeof townRumours === 'function' ? townRumours() : []) : '';
  if (ov) villageLabels(ov, cv, sc, { labelOf, marks, to, east, hov, guide, guideEast, games, open, gate: gateLabel, say, gold: !!(hov || heard), rumour, at: heard ? { x: (heard.p.x + heard.q.x) / 2, top: Math.min(heard.p.y, heard.q.y) - 27, foot: Math.max(heard.p.y, heard.q.y) + 6 } : null });
  else {
    { const w = provTextW(gateLabel) + 6; R(590 - w - 1, VIL_GATE.y + 23, w, 8, east ? '#f5d584' : 'rgba(24,16,10,.92)'); provText(ctx, gateLabel, 590 - w + 2, VIL_GATE.y + 24, east ? '#2a1a0c' : '#f5d584'); if (marks.arena) { R(590 - w - 10, VIL_GATE.y + 23, 8, 8, '#c23b2e'); provText(ctx, String(marks.arena), 590 - w - 6 - Math.floor(provTextW(String(marks.arena)) / 2), VIL_GATE.y + 24, '#fff'); } }
    for (const p of PLACES) {
      const label = labelOf(p), on = p.key === to, w = provTextW(label) + 6, lx = p.dx - Math.floor(w / 2), ly = Math.max(1, p.y - 8);
      R(lx, ly, w, 8, on ? '#f5d584' : 'rgba(24,16,10,.92)'); R(lx, ly + 7, w, 1, on ? '#b6832c' : '#9c6a38');
      provText(ctx, label, lx + 3, ly + 1, on ? '#2a1a0c' : '#f2e6cc');
      if (marks[p.key]) { R(lx + w + 1, ly, 8, 8, marks[p.key] === '!' ? '#e8b545' : '#c23b2e'); provText(ctx, String(marks[p.key]), lx + w + 5 - Math.floor(provTextW(String(marks[p.key])) / 2), ly + 1, marks[p.key] === '!' ? '#2a1a0c' : '#fff'); }
    }
    if (say) { const w = provTextW(say) + 10, x0 = Math.round(295 - w / 2); R(x0, 178, w, 10, 'rgba(24,16,10,.88)'); provText(ctx, say, x0 + 5, 180, hov || heard ? '#f5d584' : '#f2e6cc'); }
  }
  if (typeof dayTurn === 'function') dayTurn(ctx, 590, 190);      // the night that goes over when a day is ended
}

// A slip of gossip goes as near the speakers as it can, above them first. Try the gaps
// between the names. On the smallest maps only the names covered by the slip give way.
function vilSpeechSpot(w, h, bw, bh, cx, top, foot, names) {
  const x = Math.round(Math.max(2, Math.min(w - bw - 2, cx - bw / 2))), above = top - bh - 4, below = foot + 4;
  const across = names.filter(p => p.x0 < x + bw + 2 && p.x0 + p.bw > x - 2), tries = [above, below];
  for (const p of across) tries.push(p.top - bh - 3, p.top + 19);
  let best = null;
  for (const ty of tries) {
    const y = Math.max(2, Math.min(h - bh - 2, ty)), hidden = across.filter(p => p.top < y + bh + 2 && p.top + 18 > y);
    const score = hidden.length * 3 * h + (y < foot && y + bh > top ? h : 0) + Math.min(Math.abs(y - above), Math.abs(y - below));
    if (!best || score < best.score) best = { x, y, hidden, score };
  }
  return best;
}

// The words on the map of the town, written as text of the page over the canvas: the names over the doors with what
// waits inside, the gate's (with the bouts that wait at the arena beyond it), the line along the foot for what the mouse is on, and the slip that reads out what two townsfolk
// are saying. Sized with the map, but never below what can be read; rewritten only when something in them changes.
function villageLabels(ov, cv, sc, L) {
  const left = cv.offsetLeft + cv.clientLeft, top = cv.offsetTop + cv.clientTop, w = cv.clientWidth, h = cv.clientHeight, fs = Math.max(10, Math.round(6 * sc * 10) / 10), H = 16;
  const box = [left, top, w, h, fs].join();
  if (ov._box !== box) { ov._box = box; ov.style.left = left + 'px'; ov.style.top = top + 'px'; ov.style.width = w + 'px'; ov.style.height = h + 'px'; ov.style.fontSize = fs + 'px'; }
  const names = PLACES.map(L.labelOf), key = JSON.stringify([box, names, L.marks, L.gate, L.to, L.hov, L.guide, L.say, L.gold, L.rumour, L.at]);
  if (ov._words === key) { if (ov.hidden) ov.hidden = false; return; }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), px = v => Math.round(v * sc);
  // The names are in the letters of the map of the province (vilLetters), two dots of the page to a dot of a letter. Where
  // the map is shown small they would run into one another, so they are set out first (vilSetOut): each as near over its
  // own door as its neighbours leave room for. Only if there is no setting them out at all are they in the type of the
  // page, which is narrower.
  const can = typeof provTextW === 'function', wide = t => provTextW(t) * 2;
  const width = (t, m) => wide(t) + 10 + (m ? wide(m) + 6 : 0);
  // A walk can follow the upper street right against the south roofs. While he walks,
  // hang those signs on the tiles, clear of the arrows, if there is room above the foot.
  const nameTop = p => L.to && p.y > VILLAGE.H / 2 && h >= 170 ? px(p.y) : Math.max(0, px(p.y) - H);
  const set = can ? vilSetOut(PLACES.map((p, i) => ({ key: p.key, bw: width(names[i], L.marks[p.key]), cx: px(p.dx), top: nameTop(p) })), w) : null;
  const cut = !!set, word = t => cut ? vilLetters(t) : esc(t);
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
  const foot = L.say && can ? rows(L.say, w - 18) : null;
  const footOk = !!foot && foot.length <= (h < 135 ? 2 : 3) && foot.every(l => wide(l) <= w - 18);
  const footTop = L.say ? h - 2 - (footOk ? 4 + foot.length * 14 : 42) : h;
  // If a long line at the foot would cover the gate, move its name above that row.
  const gate = { key: 'gate', style: $t('village.villageLabels.gold_style_top'), x0: w - 1, top: px(VIL_GATE.y + 23), bw: cut ? width(L.gate, L.marks.arena) : 0 };
  gate.x0 -= gate.bw;
  if (gate.top + H + 2 > footTop) {
    gate.top = footTop - H - 2;
    if (set) for (const p of set.slice().sort((a, b) => b.top - a.top)) {
      if (p.x0 + p.bw + 2 > gate.x0 && Math.abs(gate.top - p.top) < H + 2) gate.top = p.top - H - 2;
    }
    gate.top = Math.max(0, gate.top);
  }

  let slip = '', hidden = [], under = false;
  if (L.rumour && L.at) {
    const heading = $t('village.villageLabels.bw.the_talk_of_the_town');
    const ls = can ? rows('"' + L.rumour + '"', Math.min(w - 8, Math.max(Math.round(w * 0.46), 340)) - 16) : null;
    if (ls && [heading, ...ls].every(l => wide(l) <= w - 24) && 28 + ls.length * 14 <= h) {
      const bw = Math.max(wide(heading), ...ls.map(wide)) + 16, bh = 24 + ls.length * 14;
      const spot = vilSpeechSpot(w, h, bw, bh, px(L.at.x), px(L.at.top), px(L.at.foot), (set || []).concat(gate));
      hidden = spot.hidden.map(p => p.key); under = spot.y + bh > footTop - 2;
      slip = '<span class="vsay cut" style="left:' + spot.x + 'px;top:' + spot.y + 'px"><b>' + vilLetters(heading) + '</b>' + lines(ls) + '</span>';
    } else {
      // A long rumour on a very small map needs the whole width in the narrower type.
      hidden = PLACES.map(p => p.key).concat('gate'); under = true;
      slip = '<span class="vsay" style="left:50%;top:2px">' + $t('village.villageLabels.the_talk_of_the_town_rumour', { rumour: esc(L.rumour) }) + '</span>';
    }
  }
  const state = k => (cut ? ' cut' : '') + ((k === 'gate' ? L.east : L.to === k) ? ' on' : (L.hov === k || (k === 'gate' ? L.guideEast : L.guide === k)) ? ' lit' : '');
  let html = '';
  PLACES.forEach((p, i) => {
    if (hidden.includes(p.key)) return;
    const m = L.marks[p.key], at = set && set[i];
    const pos = at ? 'transform:none;left:' + at.x0 + 'px;top:' + at.top : 'left:' + px(p.dx) + 'px;top:' + nameTop(p);
    html += '<span class="vl' + state(p.key) + '" style="' + pos + 'px">' + word(names[i]) + (m ? '<i class="vm' + (m === '!' ? ' new' : '') + '">' + word(m) + '</i>' : '') + '</span>';
  });
  if (!hidden.includes('gate')) html += '<span class="vl gate' + state('gate') + gate.style + gate.top + 'px">' + word(L.gate) + (L.marks.arena ? '<i class="vm">' + word(L.marks.arena) + '</i>' : '') + '</span>';
  html += slip;
  if (L.say && !under) html += '<span class="vfoot' + (footOk ? ' cut' : '') + (L.gold ? ' gold' : '') + '">' + (footOk ? lines(foot) : esc(L.say)) + '</span>';
  if (ov._html !== html) { ov._html = html; ov.innerHTML = html; }
  ov._words = key;
  if (ov.hidden) ov.hidden = false;
}

// Where each name goes, in the letters of the map, on a picture so wide (w): as near over its own door (cx: the middle
// of it) as may be, clear of the names beside it and inside the picture. A row of names with no room for them all sends
// its longest a line lower, over its own wall. What comes back is the list with the left edge (x0) and top of each; or
// nothing, if they cannot be set out even so.
function vilSetOut(list, w) {
  const GAP = 2, TALL = 18;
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
  svg = '<svg class="pw" width="' + wd * 2 + '" height="' + L.h * 2 + '" viewBox="0 0 ' + wd + ' ' + L.h + `${$t('village.vilLetters.shape_rendering_crispedges')}<path fill="currentColor" d="` + d + '"/></svg>';
  if (VIL_WORDS.size > 400) VIL_WORDS.clear();
  VIL_WORDS.set(text, svg); return svg;
}
// A number from a name, the same every time: which of the day's rumours a pair of talkers has got hold of.
const vilWord = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 9973; };

function villageFrame(ts) {
  const cv = document.getElementById('village');
  if (!cv || !G) { vil.raf = 0; return; }
  if (typeof sceneFit === 'function') sceneFit();          // which picture is shown: the town's, or that of the place he is in
  if (typeof tutorPlace === 'function') tutorPlace();      // the steward's words go where he goes
  const arena = document.getElementById('arena');
  const wilds = document.getElementById('wilds');
  const ovl = document.getElementById('vlabels'); if (ovl && ((wilds && !wilds.hidden) || (arena && !arena.hidden)) && !ovl.hidden) ovl.hidden = true;      // its words are put away with it
  if (wilds && !wilds.hidden && !(arena && !arena.hidden)) { /* under the map of the province: not seen, so not painted */ }
  else if (ts - vil.last > 15 && !(arena && !arena.hidden)) {
    vil.last = ts; try { drawVillage(cv, ts / 1000); if (cv.offsetWidth && typeof sceneShade === 'function') sceneShade(cv, cv.width / VILLAGE.W, true); } catch (e) { console.error(e); vil.raf = 0; return; } }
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
  if (!vil.raf) vil.raf = requestAnimationFrame(villageFrame);
}
