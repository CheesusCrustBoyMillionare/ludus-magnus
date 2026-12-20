'use strict';
// The province beyond the town gate: its land, the places hidden in it, and what happens at each.
// Rules only; the map screen that shows it is province.js.
//
// The whole school travels together. Marching takes time: a day passes for every day's march (MARCH_DAY,
// further on a road, less through forest, hill and marsh). Going into a place costs a day, and so does making camp. Nothing here is fought twice: a place dealt with stays dealt with, even for an heir.
//
// G.dynasty.map  what the family knows: fog lifted, places seen and done, clues, the hunt for the eagle
// G.field        where the school is while outside the walls (null in town)

const WILD = {
  TILE: 10, TW: 240, TH: 180, W: 2400, H: 1800,       // the land, in tiles and in map units
  FOG: 20, FW: 120, FH: 90, SEE: 100,                  // fog is kept in squares of 20; you see 100 around you
  TOWN: { x: 765, y: 1015 }, LAND_SEED: 17,
  SITE_W: 4, SITE_H: 2,                                // the ground a place is built over: this many tiles to either side of it, and above and below
  PARTY: 9,
};
// Kinds of ground. Everything below T_WATER can be walked on; water and bare rock cannot.
const T_GRASS = 0, T_FOREST = 1, T_HILL = 2, T_MARSH = 3, T_SAND = 4, T_ROAD = 5, T_BRIDGE = 6, T_MEADOW = 7, T_WATER = 8, T_PEAK = 9;

// ---------- numbers that always come out the same ----------
function wildRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wildHash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function wildNoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = wildHash(xi, yi, s), b = wildHash(xi + 1, yi, s), c = wildHash(xi, yi + 1, s), d = wildHash(xi + 1, yi + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// ---------- the land: laid out once, the same for every house ----------
// Sea to the west and south-west, a river from the north-east fells to the bay, forest to the north,
// marsh to the south-east, mountains in the far north-east. Roads run out from the town.
const WILD_ROADS = [
  [[76, 101], [100, 100], [120, 98], [150, 96], [178, 88], [200, 70], [214, 48], [226, 26], [230, 13]],     // the east road, up into the fells
  [[76, 101], [78, 80], [84, 58], [96, 40], [110, 23]],                                                    // north, to the quarry hills
  [[76, 101], [70, 125], [64, 150], [60, 153]],                                                            // south, along the shore
  [[150, 96], [160, 120], [172, 141], [200, 156], [206, 151]],                                             // south-east, into the mere
  [[84, 58], [96, 62]], [[150, 96], [146, 75]], [[200, 70], [186, 64]], [[100, 100], [112, 118], [122, 140]],
];
// The mill road: on from where the south road used to end, over the river, to the water-mill and the barns.
const WILD_BYROAD = [[119, 134], [118, 137], [115, 140], [111, 141], [106, 141], [101, 143], [101, 149], [94, 150], [89, 150], [86, 143], [86, 138]];
const WILD_RIVER = [[205, 18], [182, 44], [152, 60], [128, 86], [116, 108], [112, 132], [104, 156], [98, 179]];
const WILD_REGIONS = [
  { name: 'The Salt Shore', x: 300, y: 1300 }, { name: 'Greywood', x: 900, y: 420 }, { name: 'The Quarry Hills', x: 1080, y: 170 },
  { name: 'Blackmere', x: 1800, y: 1480 }, { name: 'The High Fells', x: 2000, y: 420 }, { name: 'The Home Fields', x: 760, y: 900 },
  { name: 'The Barrow Downs', x: 2200, y: 110 }, { name: 'The Long Meadows', x: 1400, y: 1050 },
];
// Places that are always where they are. Journeys of your fighters, and the trail of the eagle.
const WILD_FIXED = [
  { id: 'quarry', kind: 'quarry', tx: 110, ty: 22, name: 'The stone quarries' },
  { id: 'slavers', kind: 'slavers', tx: 172, ty: 141, name: 'The slavers\' camp' },
  { id: 'vow', kind: 'vow', tx: 60, ty: 153, name: 'The shrine on the shore' },
  { id: 'master', kind: 'master', tx: 96, ty: 62, name: 'The beekeeper\'s hut' },
  { id: 'deserter', kind: 'deserter', tx: 146, ty: 74, name: 'An old soldier\'s hut' },
  { id: 'battlefield', kind: 'battlefield', tx: 186, ty: 64, name: 'The field of the Seventeenth' },
  { id: 'chief', kind: 'chief', tx: 206, ty: 151, name: 'One-Eye\'s stockade' },
  { id: 'barrow', kind: 'barrow', tx: 230, ty: 12, name: 'The hill-king\'s barrow' },
  { id: 'cacheA', kind: 'cache', tx: 40, ty: 62, name: 'A place marked on the robber\'s map' },
  { id: 'cacheB', kind: 'cache', tx: 122, ty: 141, name: 'Where the outlaw said to dig' },
  { id: 'herb', kind: 'herb', tx: 188, ty: 128, name: 'Mereswort, growing in the black water' },
];

// The four places of the town that stand outside its walls, a bowshot off, all on the side of the east gate: the
// tavern where the other houses' men drink, on the east road just outside the gate; the arena, beyond it on the same
// side of the road; the temple where the patrons are met, to the north of them; and the record house, to the south. Each: its screen (as the places inside the walls have,
// see village.js), its name on the map, what it is, and its doorstep (x, y): the building stands north of that, its
// door facing you, on a plot so wide (w) and so deep (h). The column goes in by walking up to the doorstep.
const OUT_PLACES = [
  { key: 'arena',     name: 'Arena',     what: 'the arena',        x: 862, y: 994,  w: 68, h: 44 },
  { key: 'patrons',   name: 'Patrons',   what: 'the temple',       x: 800, y: 958,  w: 32, h: 28 },
  { key: 'chronicle', name: 'Chronicle', what: 'the record house', x: 788, y: 1058, w: 30, h: 26 },
  { key: 'rivals',    name: 'Rivals',    what: 'the tavern',       x: 805, y: 1006, w: 30, h: 24 },
];
const outPlace = key => OUT_PLACES.find(p => p.key === key) || null;
// The home ground: as far from the town as those four stand, and a little over. Nothing out in the country comes this
// near (no lair, no camp, nothing on the road, no roaming band), and a school that may not yet march where it likes
// (wildFree) may still go this far.
const HOME_REACH = 140, DOOR_REACH = 8;
const homeGround = (x, y) => Math.hypot(x - WILD.TOWN.x, y - WILD.TOWN.y) < HOME_REACH;
// The ground a place outside the walls is built on, a little way round it (m): nothing else is set down there.
const outPlot = (x, y, m) => OUT_PLACES.some(p => x > p.x - p.w / 2 - (m || 0) && x < p.x + p.w / 2 + (m || 0) && y > p.y - p.h - (m || 0) && y < p.y + 6 + (m || 0));

let wildLandCache = null;
function wildLand() {
  if (wildLandCache) return wildLandCache;
  const { TW, TH, LAND_SEED: S } = WILD, t = new Uint8Array(TW * TH);
  const coast = ty => 20 + 9 * Math.sin(ty * 0.045) + 7 * wildNoise(0.3, ty / 9, S + 1) + (ty > 150 ? (ty - 150) * 0.5 : 0);
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    const i = ty * TW + tx, c = coast(ty), south = 168 + 5 * Math.sin(tx * 0.07) + 4 * wildNoise(tx / 8, 0.7, S + 2);
    if (tx < c || (ty > south && tx < 118) || tx <= 0 || ty <= 0 || tx >= TW - 1 || ty >= TH - 1) { t[i] = tx < c || ty > south ? T_WATER : T_PEAK; continue; }
    if (tx < c + 2 || (ty > south - 2 && tx < 118)) { t[i] = T_SAND; continue; }
    const ne = (tx / TW + (1 - ty / TH)) / 2, e = wildNoise(tx / 26, ty / 26, S + 3) * 0.6 + wildNoise(tx / 9, ty / 9, S + 4) * 0.25 + ne * 0.72;
    const m = wildNoise(tx / 17 + 40, ty / 17 + 40, S + 5) + (ty < 70 && tx > 60 && tx < 140 ? 0.16 : 0);
    const mere = tx > 150 && ty > 118 ? wildNoise(tx / 11, ty / 11, S + 6) : 0;
    if (e > 1.13) t[i] = T_PEAK;
    else if (mere > 0.72) t[i] = T_WATER;
    else if (mere > 0.42) t[i] = T_MARSH;
    else if (e > 0.95) t[i] = T_HILL;
    else if (m > 0.6) t[i] = T_FOREST;
    else t[i] = wildNoise(tx / 6, ty / 6, S + 7) > 0.68 ? T_MEADOW : T_GRASS;
  }
  // no single rock or puddle standing alone in open ground: anything that blocks the way should be plain to see
  for (let ty = 1; ty < TH - 1; ty++) for (let tx = 1; tx < TW - 1; tx++) {
    const i = ty * TW + tx, k = t[i];
    if (k !== T_WATER && k !== T_PEAK) continue;
    let same = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && t[i + dy * TW + dx] === k) same++;
    if (same <= 2) t[i] = k === T_WATER ? T_MARSH : T_HILL;
  }
  const line = (pts, fn) => { for (let k = 0; k + 1 < pts.length; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2; for (let j = 0; j <= n; j++) fn(Math.round(x0 + (x1 - x0) * j / n), Math.round(y0 + (y1 - y0) * j / n), j / n + k); } };
  const put = (x, y, v) => { if (x > 0 && y > 0 && x < TW - 1 && y < TH - 1) t[y * TW + x] = v; };
  line(WILD_RIVER, (x, y, k) => { const w = Math.round(wildNoise(k * 2, 0.5, S + 8)); for (let d = -1; d <= w; d++) if (t[y * TW + x + d] !== T_PEAK || true) put(x + d, y, T_WATER); });
  for (const r of WILD_ROADS) line(r, (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (y + dy) * TW + x + dx; if (t[i] === T_PEAK) put(x + dx, y + dy, T_HILL); }     // a pass through the rock
    put(x, y, t[y * TW + x] === T_WATER || t[y * TW + x] === T_BRIDGE ? T_BRIDGE : T_ROAD);
    if (t[y * TW + x + 1] === T_WATER) put(x + 1, y, T_BRIDGE);
  });
  // open ground round the town, and under every fixed place
  const clear = (cx, cy, r, v) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { const i = y * TW + x; if (x > 0 && y > 0 && x < TW - 1 && y < TH - 1 && t[i] !== T_ROAD && t[i] !== T_BRIDGE && (t[i] === T_WATER || t[i] === T_PEAK || v !== undefined)) t[i] = v === undefined ? (t[i] === T_WATER ? T_MARSH : T_HILL) : v; } };
  clear(Math.floor(WILD.TOWN.x / 10), Math.floor(WILD.TOWN.y / 10), 4, T_GRASS);
  for (const f of WILD_FIXED) clear(f.tx, f.ty, 1);
  // what can be reached on foot from the town
  const reach = new Uint8Array(TW * TH), start = Math.floor(WILD.TOWN.y / 10) * TW + Math.floor(WILD.TOWN.x / 10), q = [start];
  reach[start] = 1;
  for (let k = 0; k < q.length; k++) { const c = q[k]; for (const n of [c - 1, c + 1, c - TW, c + TW]) if (!reach[n] && t[n] < T_WATER) { reach[n] = 1; q.push(n); } }
  // sites for the shuffled places: spread out, reachable, clear of the town and of each other
  const rnd = wildRng(S * 7919), spots = WILD_FIXED.map(f => ({ tx: f.tx, ty: f.ty })), sites = [];
  for (let tries = 0; sites.length < 40 && tries < 60000; tries++) {
    const tx = 4 + Math.floor(rnd() * (TW - 8)), ty = 4 + Math.floor(rnd() * (TH - 8)), i = ty * TW + tx;
    if (!reach[i] || t[i] === T_ROAD || t[i] === T_BRIDGE) continue;
    if (Math.hypot(tx * 10 - WILD.TOWN.x, ty * 10 - WILD.TOWN.y) < 150) continue;
    if (spots.some(s => Math.hypot(s.tx - tx, s.ty - ty) < 15)) continue;
    spots.push({ tx, ty }); sites.push({ tx, ty });
  }
  // The aqueduct: north out of the town, then straight for the place where the river comes out between the peaks. Its
  // line is settled here, with the land, so that nothing is set down under it.
  const aqueduct = (() => {
    const ax = WILD.TOWN.x - 36, top = WILD.TOWN.y - 30; let src = null, bd = 1e9;
    for (let ty = 2; ty < TH - 2; ty++) for (let tx = 2; tx < TW - 2; tx++) {
      if (t[ty * TW + tx] !== T_WATER) continue;
      let pk = 0, wt = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = t[(ty + dy) * TW + tx + dx]; if (k === T_PEAK) pk++; else if (k === T_WATER) wt++; }
      const d = Math.hypot(tx * 10 - WILD.TOWN.x, ty * 10 - WILD.TOWN.y);
      if (pk >= 3 && wt <= 12 && d < bd) { bd = d; src = [tx * 10 + 5, ty * 10 + 5]; }
    }
    const pts = [[ax + 2, top - 6], [ax + 2, top - 84]]; if (src) pts.push(src);
    return pts;
  })();
  const aqDist = (x, y) => { let d = 1e9; for (let i = 0; i + 1 < aqueduct.length; i++) { const a = aqueduct[i], b = aqueduct[i + 1], vx = b[0] - a[0], vy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1))); d = Math.min(d, Math.hypot(x - a[0] - vx * k, y - a[1] - vy * k)); } return d; };
  // A place that fell under the arches is moved out from under them, to the nearest open ground that is clear of
  // every other place. (Only such a place moves; the rest stand where they always stood.)
  for (let n = 0; n < sites.length; n++) {
    const st = sites[n]; if (aqDist(st.tx * 10 + 5, st.ty * 10 + 1) >= 32) continue;
    const sp = spots.find(q => q.tx === st.tx && q.ty === st.ty); let best = null, bd = 1e9;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
      const tx = st.tx + dx, ty = st.ty + dy, i = ty * TW + tx, d = Math.hypot(dx, dy);
      if (tx < 4 || ty < 4 || tx > TW - 5 || ty > TH - 5 || d >= bd || !reach[i] || t[i] >= T_WATER || t[i] === T_ROAD || t[i] === T_BRIDGE) continue;
      if (aqDist(tx * 10 + 5, ty * 10 + 1) < 46 || Math.hypot(tx * 10 - WILD.TOWN.x, ty * 10 - WILD.TOWN.y) < 150) continue;
      if (spots.some(q => q !== sp && Math.hypot(q.tx - tx, q.ty - ty) < 11)) continue;
      best = [tx, ty]; bd = d;
    }
    if (best) { st.tx = best[0]; st.ty = best[1]; if (sp) { sp.tx = best[0]; sp.ty = best[1]; } }
  }
  // Bridges run straight: across the water from west to east, or from north to south, never aslant. A road that came
  // to the water at a slant is turned along the bank to the foot of its bridge. (Done after the places are settled, and
  // keeping clear of them, so that nothing else on the map moves on a bridge's account.)
  {
    const inMap = (x, y) => x > 1 && y > 1 && x < TW - 2 && y < TH - 2, wetK = k => k === T_WATER || k === T_BRIDGE;
    const taken = (x, y) => spots.some(sp => sp.tx === x && sp.ty === y);      // a place's own ground is never built on, nor flooded
    const seenB = new Uint8Array(TW * TH), comps = [];
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
      if (t[ty * TW + tx] !== T_BRIDGE || seenB[ty * TW + tx]) continue;
      const todo = [[tx, ty]], comp = [];
      while (todo.length) { const [cx, cy] = todo.pop(), key = cy * TW + cx; if (cx < 0 || cy < 0 || cx >= TW || cy >= TH || seenB[key] || t[key] !== T_BRIDGE) continue; seenB[key] = 1; comp.push([cx, cy]); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) todo.push([cx + dx, cy + dy]); }
      comps.push(comp);
    }
    for (const comp of comps) {
      const xs = comp.map(q => q[0]), ys = comp.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if (x0 === x1 || y0 === y1) continue;                     // straight already
      // the roads that came to this crossing, told apart by which bank they are on: with the old bridge taken up,
      // every stretch of road that touched it is followed out, and each separate stretch is one bank's road
      const before = comp.map(([x, y]) => [y * TW + x, t[y * TW + x]]);
      for (const [x, y] of comp) t[y * TW + x] = taken(x, y) ? T_ROAD : T_WATER;      // where a place stands at the end of a causeway, the causeway's end is its doorstep
      // a tile of the old crossing with dry ground on three sides of it is no water worth bridging: it is road
      for (const [x, y] of comp) { const k = y * TW + x; if (t[k] === T_WATER && [k - 1, k + 1, k - TW, k + TW].filter(n => t[n] < T_WATER).length >= 3) t[k] = T_ROAD; }
      const lab = new Map(); let labels = 0;
      for (const [bx, by] of comp) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const sk = (by + dy) * TW + bx + dx; if (t[sk] !== T_ROAD || lab.has(sk)) continue;
        labels++; const todo = [sk];
        while (todo.length) { const k = todo.pop(); if (lab.has(k) || (t[k] !== T_ROAD && t[k] !== T_BRIDGE)) continue; lab.set(k, labels); const kx = k % TW, ky = (k - kx) / TW; for (let ey = -1; ey <= 1; ey++) for (let ex = -1; ex <= 1; ex++) if ((ex || ey) && inMap(kx + ex, ky + ey)) todo.push((ky + ey) * TW + kx + ex); }
      }
      // every line through it, both ways, shortest stretch of water first
      const lines = [];
      const tryLine = (horiz, c) => {
        const on = comp.filter(([x, y]) => (horiz ? y : x) === c).map(([x, y]) => (horiz ? x : y)).sort((u, v) => u - v);
        const wetAt = v => { const x = horiz ? v : c, y = horiz ? c : v; return inMap(x, y) && wetK(t[y * TW + x]); }, dry = ([x, y]) => inMap(x, y) && t[y * TW + x] < T_WATER;
        let past = -1;
        for (const m of on) {
          if (m <= past) continue;
          let p = m, q = m; while (wetAt(p - 1)) p--; while (wetAt(q + 1)) q++;
          past = q;
          const e1 = horiz ? [p - 1, c] : [c, p - 1], e2 = horiz ? [q + 1, c] : [c, q + 1];
          if (!dry(e1) || !dry(e2)) continue;
          lines.push({ horiz, c, a: p, b: q, e1, e2, len: q - p + 1, off: Math.abs(c - (horiz ? (y0 + y1) / 2 : (x0 + x1) / 2)) + (horiz === (x1 - x0 >= y1 - y0) ? 0 : 0.25) });
        }
      };
      for (let r = y0; r <= y1; r++) tryLine(true, r);
      for (let c = x0; c <= x1; c++) tryLine(false, c);
      lines.sort((u, v) => u.len - v.len || u.off - v.off);
      // from the foot of a bridge to the road on its bank, over dry ground: the way, and which road it came to
      const wayToRoad = ([sx, sy]) => {
        const s0 = sy * TW + sx;
        if (t[s0] === T_ROAD) return { path: [], lab: lab.get(s0) || 0, goal: s0 };
        const from = new Map([[s0, -1]]), q = [s0];
        for (let k = 0; k < q.length && k < 1500; k++) {
          const cur = q[k], cx = cur % TW, cy = (cur - cx) / TW;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy, n = ny * TW + nx;
            if (!inMap(nx, ny) || from.has(n) || t[n] >= T_WATER || t[n] === T_BRIDGE || taken(nx, ny)) continue;
            from.set(n, cur);
            if (t[n] === T_ROAD) { const path = []; for (let p = cur; p !== -1; p = from.get(p)) path.push(p); return path.length > 24 ? null : { path, lab: lab.get(n) || 0, goal: n }; }
            q.push(n);
          }
        }
        return null;
      };
      // The ground the old crossing joined: every piece of dry land that touched it, told apart by whether one can be
      // walked to from another now that it is taken up. (A causeway out to an island touched two: the shore and the island.)
      const land = new Map(); let lands = 0;
      for (const [bx, by] of comp) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const sk = (by + dy) * TW + bx + dx; if (!inMap(bx + dx, by + dy) || t[sk] >= T_WATER || land.has(sk)) continue;
        lands++; const todo = [sk];
        while (todo.length) { const k = todo.pop(); if (land.has(k) || t[k] >= T_WATER) continue; land.set(k, lands); for (const n of [k - 1, k + 1, k - TW, k + TW]) if (!land.has(n) && t[n] < T_WATER) todo.push(n); }
      }
      // Bridges are laid shortest first, each one only if it joins two pieces of ground, or two stretches of road, not
      // yet joined: until every bank the old crossing touched can be walked to from every other, and no road is left
      // ending at the water with its other half on the far side.
      const mk = n => { const h = []; for (let i = 0; i <= n; i++) h.push(i); return h; }, find = (h, i) => { while (h[i] !== i) i = h[i]; return i; };
      const hl = mk(lands), hr = mk(labels);
      let landParts = lands, roadParts = labels; const changed = [], feet = [];
      const put2 = (key, v) => { changed.push([key, t[key]]); t[key] = v; };
      for (const Ln of lines) {
        if (landParts <= 1 && roadParts <= 1) break;
        const keys = []; let open = true;
        for (let v = Ln.a; v <= Ln.b; v++) { const key = Ln.horiz ? v + Ln.c * TW : Ln.c + v * TW; keys.push(key); if (t[key] !== T_WATER) open = false; }
        if (!open) continue;                                     // it would run into a bridge already laid
        const k1 = Ln.e1[1] * TW + Ln.e1[0], k2 = Ln.e2[1] * TW + Ln.e2[0], g1 = land.get(k1) || 0, g2 = land.get(k2) || 0;
        const mark = changed.length; for (const key of keys) put2(key, T_BRIDGE);
        const w1 = wayToRoad(Ln.e1), w2 = wayToRoad(Ln.e2);
        const joinsLand = !!(g1 && g2 && find(hl, g1) !== find(hl, g2)), joinsRoad = !!(w1 && w2 && w1.lab && w2.lab && find(hr, w1.lab) !== find(hr, w2.lab));
        if (!joinsLand && !joinsRoad) { while (changed.length > mark) { const [key, was] = changed.pop(); t[key] = was; } continue; }
        for (const [w, e] of [[w1, Ln.e1], [w2, Ln.e2]]) {
          const l = w && w.lab ? w.lab : 0;
          for (const key of (w ? w.path : [])) { put2(key, T_ROAD); if (l) lab.set(key, l); }
          const ek = e[1] * TW + e[0]; if (t[ek] < T_WATER && t[ek] !== T_ROAD) { put2(ek, T_ROAD); if (l) lab.set(ek, l); }
        }
        for (const [w, e] of [[w1, Ln.e1], [w2, Ln.e2]]) if (w && w.lab) feet.push({ e, path: w.path.slice(), goal: w.goal, horiz: Ln.horiz });
        if (joinsLand) { hl[find(hl, g1)] = find(hl, g2); landParts--; }
        if (joinsRoad) { hr[find(hr, w1.lab)] = find(hr, w2.lab); roadParts--; }
      }
      const done = landParts <= 1;                               // every bank is joined: that is what must hold
      if (!done) { while (changed.length) { const [key, was] = changed.pop(); t[key] = was; } }
      else {
        // what is left of the old approach, running down to the water where the bridge used to be and stopping there,
        // is taken up again: a road that leads nowhere is grass by the next summer
        const mine = new Set(changed.map(c => c[0])), near = k => comp.some(([x, y]) => Math.abs(x - k % TW) <= 6 && Math.abs(y - Math.floor(k / TW)) <= 6);
        for (let pass = 0; pass < 10; pass++) {
          let cut = 0;
          for (const k of lab.keys()) {
            if (t[k] !== T_ROAD || mine.has(k) || !near(k) || taken(k % TW, Math.floor(k / TW))) continue;
            const kx = k % TW, ky = (k - kx) / TW; let roads = 0, wet = false; const ground = [];
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const o = t[(ky + dy) * TW + kx + dx]; if (o === T_ROAD || o === T_BRIDGE) roads++; else if (o < T_WATER) ground.push(o); if (o === T_WATER) wet = true; }
            if (roads > 1 || (pass === 0 && !wet)) continue;      // only an end, and the first to go must be at the water's edge
            t[k] = ground.length ? ground.sort((u, v) => ground.filter(g => g === v).length - ground.filter(g => g === u).length)[0] : T_GRASS; cut++;
          }
          if (!cut) break;
        }
        // A road does not run down to the water and then turn along the bank to its bridge: it makes for the bridge
        // from some way back. So on each bank the last stretch of the old road is taken up, with the piece along the
        // bank, and laid again in one line from where it left off to the foot of the bridge.
        const BACK = 9, ground = k => { const kx = k % TW, ky = (k - kx) / TW, seen = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = t[(ky + dy) * TW + kx + dx]; if ((dx || dy) && o < T_WATER && o !== T_ROAD && o !== T_BRIDGE) seen.push(o); } return seen.length ? seen.sort((u, v) => seen.filter(g => g === v).length - seen.filter(g => g === u).length)[0] : T_GRASS; };
        for (const F of feet) {
          const ek = F.e[1] * TW + F.e[0], along = new Set(F.path.concat(ek)), chain = [F.goal], seen = new Set([F.goal]);
          along.delete(F.goal);                                 // where the foot of the bridge is itself the old road's end
          for (let step = 0; step < BACK; step++) {
            const cur = chain[chain.length - 1], cx = cur % TW, cy = (cur - cx) / TW, near = [], far = [];
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const n = (cy + dy) * TW + cx + dx; if (t[n] !== T_ROAD || seen.has(n) || along.has(n)) continue; (dx && dy ? far : near).push(n); }
            // on along the road, away from the bridge: of the tiles that carry it on, the one furthest from the foot.
            // (A road climbing a slant lies in steps, so two or three tiles ahead may touch this one; four is a fork.)
            const cand = near.concat(far), away = k => Math.hypot(k % TW - F.e[0], Math.floor(k / TW) - F.e[1]);
            const next = cand.length && cand.length <= 3 ? cand.slice().sort((u, v) => away(v) - away(u))[0] : -1;
            if (next < 0 || taken(next % TW, Math.floor(next / TW))) break;      // the road forks here, or ends, or a place stands on it: no further back
            for (const n of near.concat(far)) seen.add(n);
            chain.push(next);
          }
          if (chain.length < 4) continue;
          const A = chain[chain.length - 1], ax = A % TW, ay = (A - ax) / TW, cells = [];
          line([[ax, ay], [F.e[0], F.e[1]]], (x, y) => { const k = y * TW + x; if (!cells.includes(k)) cells.push(k); });
          const old = new Set(chain.slice(0, -1).concat(F.path));
          if (!cells.every(k => inMap(k % TW, Math.floor(k / TW)) && !taken(k % TW, Math.floor(k / TW)) && (t[k] < T_WATER && t[k] !== T_BRIDGE))) continue;      // the straight way is under water, or over a place: it stays as it was
          for (const k of old) if (k !== ek && !cells.includes(k) && t[k] === T_ROAD) t[k] = ground(k);
          for (const k of cells) t[k] = T_ROAD;
          // and any odd tile of the old stretch left standing by itself beside the new one goes too
          for (let pass = 0; pass < 2; pass++) for (const k of seen) {
            if (k === A || k === ek || cells.includes(k) || t[k] !== T_ROAD || taken(k % TW, Math.floor(k / TW))) continue;
            const kx = k % TW, ky = (k - kx) / TW; let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && (t[(ky + dy) * TW + kx + dx] === T_ROAD || t[(ky + dy) * TW + kx + dx] === T_BRIDGE) && !cells.includes((ky + dy) * TW + kx + dx)) n++;
            if (n <= 1) t[k] = ground(k);
          }
        }
      }
      if (!done) for (const [key, was] of before) t[key] = was;      // no straight way joins them: that crossing stays as it was
    }
    // and what can be reached on foot is reckoned again, now that the crossings have moved
    reach.fill(0); reach[start] = 1; const q2 = [start];
    for (let k = 0; k < q2.length; k++) { const c = q2[k]; for (const n of [c - 1, c + 1, c - TW, c + TW]) if (!reach[n] && t[n] < T_WATER) { reach[n] = 1; q2.push(n); } }
  }
  // A place does not stand on the road. What is built at one is some way across (a hamlet's cots, a camp's tents and
  // picket lines), so a place set down hard by a road had the road running through the middle of it. Any such is moved
  // to the nearest open ground with no road across it: neither the roads as they lie now, nor the mill road that is laid
  // further down. (Only such a place moves; the rest stand where they always stood. Done before the lanes, so that a
  // place moved back from the road has its own track worn to it.)
  {
    const byroad = new Set(); line(WILD_BYROAD, (x, y) => byroad.add(y * TW + x));
    const roadAt = (x, y) => { const k = y * TW + x; return x < 0 || y < 0 || x >= TW || y >= TH ? false : t[k] === T_ROAD || t[k] === T_BRIDGE || byroad.has(k); };
    const crossed = (tx, ty) => { for (let dy = -WILD.SITE_H; dy <= WILD.SITE_H; dy++) for (let dx = -WILD.SITE_W; dx <= WILD.SITE_W; dx++) if (roadAt(tx + dx, ty + dy)) return true; return false; };
    for (let n = 0; n < sites.length; n++) {
      const st = sites[n]; if (!crossed(st.tx, st.ty)) continue;
      const sp = spots.find(q => q.tx === st.tx && q.ty === st.ty); let best = null, bd = 1e9;
      for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
        const tx = st.tx + dx, ty = st.ty + dy, i = ty * TW + tx, d = Math.hypot(dx, dy);
        if (tx < 4 || ty < 4 || tx > TW - 5 || ty > TH - 5 || d >= bd || !reach[i] || t[i] >= T_WATER || crossed(tx, ty)) continue;
        if (aqDist(tx * 10 + 5, ty * 10 + 1) < 46 || Math.hypot(tx * 10 - WILD.TOWN.x, ty * 10 - WILD.TOWN.y) < 150) continue;
        if (spots.some(q => q !== sp && Math.hypot(q.tx - tx, q.ty - ty) < 11)) continue;
        best = [tx, ty]; bd = d;
      }
      if (best) { st.tx = best[0]; st.ty = best[1]; if (sp) { sp.tx = best[0]; sp.ty = best[1]; } }
    }
  }
  // Lanes: a place that stands within a short walk of a road has a track worn to it. They are road like any other to
  // march on, only narrower to look at; none crosses water, and none is longer than a dozen tiles. (Laid last of the
  // roads, from places already settled, so nothing moves on their account.)
  const lane = new Uint8Array(TW * TH);
  {
    const LANE_MAX = 12, spot = (x, y) => spots.some(sp => sp.tx === x && sp.ty === y);
    for (const sp of spots) {
      const s0 = sp.ty * TW + sp.tx; if (t[s0] === T_ROAD || t[s0] === T_BRIDGE || !reach[s0]) continue;
      const from = new Map([[s0, -1]]), q = [s0]; let hit = -1;
      for (let k = 0; k < q.length && hit < 0; k++) {
        const cur = q[k], cx = cur % TW, cy = (cur - cx) / TW; let d = 0; for (let p = cur; p !== -1; p = from.get(p)) d++;
        if (d > LANE_MAX) break;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy, n = ny * TW + nx;
          if (nx < 2 || ny < 2 || nx > TW - 3 || ny > TH - 3 || from.has(n) || t[n] >= T_WATER || t[n] === T_BRIDGE || spot(nx, ny)) continue;
          from.set(n, cur);
          if (t[n] === T_ROAD) { hit = cur; break; }
          q.push(n);
        }
      }
      if (hit < 0) continue;
      let steps = 0; for (let p = hit; p !== -1 && p !== s0; p = from.get(p)) steps++;
      if (steps < 2) continue;                                  // it stands by the road already
      for (let p = hit; p !== -1 && p !== s0; p = from.get(p)) { t[p] = T_ROAD; lane[p] = 1; }
    }
  }
  // The mill road. The road south of the river crossing used to stop in a field. It goes on now: past the mill on the
  // east bank, over the river by a bridge of its own, round behind the water-mill on the far side, and along to the two
  // barns, where it ends. (Laid last of all the roads, after the places and the lanes are settled and clear of every one of them; and what lay
  // under it is remembered, so that the landmarks can be set out as if it were not there and none of them moves for it.)
  const under = new Map();
  {
    // the last of the old road, which ran on south-east past where the new one turns west and stopped there, is taken
    // up: left in, it made the turn a hairpin
    for (let y = 135; y <= 141; y++) for (let x = 119; x <= 124; x++) { const k = y * TW + x; if (t[k] === T_ROAD && !lane[k] && !spots.some(sp => sp.tx === x && sp.ty === y)) { under.set(k, T_ROAD); t[k] = T_GRASS; } }
    line(WILD_BYROAD, (x, y) => {
      const k = y * TW + x; if (x < 2 || y < 2 || x > TW - 3 || y > TH - 3 || spots.some(sp => sp.tx === x && sp.ty === y)) return;
      if (t[k] === T_ROAD || t[k] === T_BRIDGE || t[k] === T_PEAK) return;
      if (!under.has(k)) under.set(k, t[k]); t[k] = t[k] === T_WATER ? T_BRIDGE : T_ROAD;
    });
    reach.fill(0); reach[start] = 1; const q3 = [start];
    for (let k = 0; k < q3.length; k++) { const c = q3[k]; for (const n of [c - 1, c + 1, c - TW, c + TW]) if (!reach[n] && t[n] < T_WATER) { reach[n] = 1; q3.push(n); } }
  }
  // glades: here and there, deep in a wood, a patch of open grass with the trees standing all round it. (They are
  // cut after everything else is settled, so that no road, place or landmark moves on their account.)
  const glades = [];
  for (let ty = 5; ty < TH - 5; ty++) for (let tx = 5; tx < TW - 5; tx++) {
    if (glades.some(g => Math.hypot(g.tx - tx, g.ty - ty) < 14) || wildHash(tx, ty, 771) > 0.35) continue;
    let deep = true;
    for (let dy = -3; dy <= 3 && deep; dy++) for (let dx = -3; dx <= 3; dx++) if (t[(ty + dy) * TW + tx + dx] !== T_FOREST) { deep = false; break; }
    if (!deep || !reach[ty * TW + tx] || spots.some(sp => Math.hypot(sp.tx - tx, sp.ty - ty) < 6)) continue;
    glades.push({ tx, ty });
  }
  for (const g of glades) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!(dx && dy) || wildHash(g.tx + dx, g.ty + dy, 772) > 0.5) t[(g.ty + dy) * TW + g.tx + dx] = T_MEADOW;
  return (wildLandCache = { t, reach, sites, glades, lane, aqueduct, under });
}
const wildTile = (x, y) => { const tx = Math.floor(x / 10), ty = Math.floor(y / 10); return tx < 0 || ty < 0 || tx >= WILD.TW || ty >= WILD.TH ? T_PEAK : wildLand().t[ty * WILD.TW + tx]; };
const wildWalk = (x, y) => wildTile(x, y) < T_WATER;
// Whether a road (not a lane worn to somebody's door) runs over the ground a place at this tile would be built on.
function wildRoadAcross(tx, ty) {
  const L = wildLand(), { TW, TH } = WILD;
  for (let dy = -WILD.SITE_H; dy <= WILD.SITE_H; dy++) for (let dx = -WILD.SITE_W; dx <= WILD.SITE_W; dx++) {
    const x = tx + dx, y = ty + dy, k = y * TW + x; if (x < 0 || y < 0 || x >= TW || y >= TH) continue;
    if ((L.t[k] === T_ROAD || L.t[k] === T_BRIDGE) && !L.lane[k]) return true;
  }
  return false;
}
// Which way the river runs past each stretch of it: from the fells in the north-east down to the bay. For every tile of
// river water (not the sea, not the mere) the direction of the current there, as a unit vector, by the tile's index.
let wildFlowCache = null;
function wildFlow() {
  if (wildFlowCache) return wildFlowCache;
  const L = wildLand(), { TW, TH } = WILD, flow = new Map();
  for (let ty = 1; ty < TH - 1; ty++) for (let tx = 1; tx < TW - 1; tx++) {
    if (L.t[ty * TW + tx] !== T_WATER) continue;
    let best = 1e9, dir = null, along = 0;
    for (let i = 0; i + 1 < WILD_RIVER.length; i++) {
      const [ax, ay] = WILD_RIVER[i], [bx, by] = WILD_RIVER[i + 1], vx = bx - ax, vy = by - ay, len = Math.hypot(vx, vy);
      const k = Math.max(0, Math.min(1, ((tx - ax) * vx + (ty - ay) * vy) / (len * len))), d = Math.hypot(tx - ax - vx * k, ty - ay - vy * k);
      if (d < best) { best = d; dir = [vx / len, vy / len]; along = i + k; }
    }
    // the river is two or three tiles wide; and where it comes to the bay the sea begins
    if (best <= 3.2 && along < WILD_RIVER.length - 1.15) flow.set(ty * TW + tx, dir);
  }
  return (wildFlowCache = flow);
}
// Clearings in the woods: open grass with the trees close all round. (Where the rainbow comes down.)
const wildClearings = () => wildLand().glades.map(g => ({ x: g.tx * 10 + 5, y: g.ty * 10 + 5 }));
const wildPace = (x, y) => { const k = wildTile(x, y); return k === T_ROAD || k === T_BRIDGE ? 1.25 : k === T_FOREST || k === T_HILL ? 0.7 : k === T_MARSH ? 0.55 : 1; };
// A column that finds itself standing where nobody can stand (a save made on a bridge that has since been moved) is
// set down on the nearest ground that can be walked from the town.
function wildUnstick() {
  const F = G.field; if (!F) return false;
  const L = wildLand(), ok = (x, y) => wildWalk(x, y) && L.reach[Math.floor(y / 10) * WILD.TW + Math.floor(x / 10)];
  if (ok(F.x, F.y)) return false;
  const tx0 = Math.floor(F.x / 10), ty0 = Math.floor(F.y / 10);
  for (let r = 1; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = (tx0 + dx) * 10 + 5, y = (ty0 + dy) * 10 + 5;
    if (ok(x, y)) { F.x = x; F.y = y; return true; }
  }
  return false;
}
// How dangerous the country is here: one skull by the town, five in the far corners.
function wildTier(x, y) { const d = Math.hypot(x - WILD.TOWN.x, y - WILD.TOWN.y); return d < 330 ? 1 : d < 600 ? 2 : d < 900 ? 3 : d < 1250 ? 4 : 5; }
function wildRegion(x, y) { let best = WILD_REGIONS[0], bd = 1e9; for (const r of WILD_REGIONS) { const d = Math.hypot(r.x - x, r.y - y); if (d < bd) { bd = d; best = r; } } return best.name; }

// ---------- what the family knows of it ----------
function wildMap() {
  const D = G.dynasty;
  if (!D.map) D.map = { seed: 1 + Math.floor(Math.random() * 1e9), fog: [], done: {}, seen: {}, marks: {}, story: 0, chain: {}, relics: [], cleared: 0 };
  const M = D.map;
  if (M.fog.length !== Math.ceil(WILD.FW * WILD.FH / 8)) M.fog = new Array(Math.ceil(WILD.FW * WILD.FH / 8)).fill(0);
  return M;
}
// An heir begins: what the family keeps of the province was written down in the old house's weeks, and is moved onto the
// new house's count (shift: the weeks the old house stood; startHeir, sim.js). A place done or a country made safe stays
// so (its week is also whether it was: never under the first), a place used waits out only what was left of its while,
// and a story set aside comes back when it said it would.
function wildHeir(shift) {
  const M = G.dynasty.map;
  if (!M || !shift) return;
  for (const o of [M.done, M.safe || {}]) for (const k in o) if (typeof o[k] === 'number') o[k] = Math.max(1, o[k] - shift);
  for (const k in M.used || {}) M.used[k] -= shift;
  for (const id in M.tales || {}) { const t = M.tales[id]; if (t.wait) t.wait -= shift; if (typeof t.done === 'number') t.done = Math.max(1, t.done - shift); }
}
const fogAt = (fx, fy) => { if (fx < 0 || fy < 0 || fx >= WILD.FW || fy >= WILD.FH) return false; const i = fy * WILD.FW + fx; return (wildMap().fog[i >> 3] & (1 << (i & 7))) !== 0; };
const wildSeen = (x, y) => fogAt(Math.floor(x / WILD.FOG), Math.floor(y / WILD.FOG));

// The places of this house's province: the fixed ones, and forty shuffled over the sites.
const SITE_DECK = ['ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair',
  'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'shrine', 'shrine', 'hermit', 'hermit', 'hamlet', 'hamlet', 'healer', 'healer', 'merchant', 'merchant'];
const SITE_NAMES = {
  ruin: ['A fallen wayside shrine', 'A burnt-out villa', 'A tomb, robbed long ago', 'A sealed tomb', 'A warlord\'s tomb'],
  lair: ['A wolf den', 'A boar wallow', 'A bear\'s cave', 'The lions\' ridge', 'The killing ground'],
  camp: ['A footpads\' fire', 'A robbers\' camp', 'An outlaw stockade', 'A deserters\' fort', 'The reavers\' hold'],
  shrine: 'A shrine in the wild', hermit: 'A hermit\'s cell', hamlet: 'A hidden hamlet', healer: 'A wise-woman\'s hut', merchant: 'A wandering merchant',
};
let wildSiteCache = null;
function wildSites() {
  const M = wildMap();
  const story = () => (typeof sagaSites === 'function' ? sagaSites() : []);      // (where the main story leads: saga.js)
  if (wildSiteCache && wildSiteCache.seed === M.seed) return (bountyLive() ? wildSiteCache.list.concat(bountySite()) : wildSiteCache.list).concat(errandSites(), story());
  const rnd = wildRng(M.seed), deck = SITE_DECK.slice();
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const list = wildLand().sites.map((s, i) => {
    const x = s.tx * 10 + 5, y = s.ty * 10 + 5, tier = wildTier(x, y), kind = deck[i % deck.length], n = SITE_NAMES[kind];
    return { id: 's' + i, kind, x, y, tier, name: Array.isArray(n) ? n[tier - 1] : n };
  });
  for (const f of WILD_FIXED) list.push({ id: f.id, kind: f.kind, x: f.tx * 10 + 5, y: f.ty * 10 + 5, tier: wildTier(f.tx * 10, f.ty * 10), name: f.name, fixed: true });
  wildSiteCache = { seed: M.seed, list };
  return (bountyLive() ? list.concat(bountySite()) : list).concat(errandSites(), story());
}
// ---------- bounties: the Magistrate pays for a head, or a hide ----------
const BOUNTY_NAMES = {
  outlaws: ['Brennos the Flayer', 'The Widow-Maker\'s band', 'Old Three-Fingers', 'The Marsh Wolves', 'Dumnorix the Red', 'The tax-collector\'s murderers', 'The Ferrymen'],
  beast: ['The grey bear of the fells', 'A man-eating lion', 'The great boar of the downs', 'The pack that took the shepherds'],
};
const bountyLive = () => !!G.bounty && G.bounty.until >= G.day;
const bountySite = () => ({ id: 'bounty', kind: 'bounty', x: G.bounty.x, y: G.bounty.y, tier: G.bounty.tier, name: G.bounty.name, fixed: true });
// Whether a spot is too near a landmark for a place of its own to be set down there: within sixty paces of where the
// school halts at one, or (where the map has been painted) on its picture or the picture of a dwelling. A bounty pitched
// there was gone up to and the landmark was gone into instead.
const BOUNTY_CLEAR = 60;
function landmarkCrowds(x, y) {
  const S = landmarkSpots();
  for (const n in S) if (Math.hypot(S[n].x - x, S[n].y - y) < BOUNTY_CLEAR) return true;
  return typeof prov !== 'undefined' && (prov.marks || []).some(m => x > m.x - 24 && x < m.x + m.r * 2 + 24 && y > m.y - m.r * 1.6 - 24 && y < m.y + 34);
}
// A new bounty, somewhere a little beyond what the school has faced. Posted on games weeks; one stands at a time.
function postBounty(force) {
  if (bountyLive() && !force) return null;
  delete wildMap().marks.bounty;
  if (wildMap().places) delete wildMap().places.bounty;      // (what was learned of the last one's ground is of no use on this one's)
  G.bounty = null;
  if (!force && !gateOpen()) return null;
  const L = wildLand(), want = clamp(tier() + 1 + (chance(0.4) ? 1 : 0), 1, 5), sites = wildSites();
  let spot = null;
  for (let tries = 0; tries < 4000 && !spot; tries++) {
    const tx = 3 + Math.floor(Math.random() * (WILD.TW - 6)), ty = 3 + Math.floor(Math.random() * (WILD.TH - 6)), x = tx * 10 + 5, y = ty * 10 + 5;
    if (!L.reach[ty * WILD.TW + tx] || (tries < 3000 && wildTier(x, y) !== want)) continue;
    if (Math.hypot(x - WILD.TOWN.x, y - WILD.TOWN.y) < 220 || sites.some(q => Math.hypot(q.x - x, q.y - y) < 40)) continue;
    if (landmarkCrowds(x, y)) continue;      // nor at the foot of a landmark, where a click on it would send the column up to the landmark
    if (tries < 3500 && wildRoadAcross(tx, ty)) continue;      // not astride a road: the camp would be pitched on the paving
    spot = { x, y };
  }
  if (!spot) return null;
  const kind = chance(0.6) ? 'outlaws' : 'beast', bt = wildTier(spot.x, spot.y);
  G.bounty = { kind, name: pick(BOUNTY_NAMES[kind]), x: spot.x, y: spot.y, tier: bt, pay: round5((40 * bt + WORK_BASE[tier()] * 0.6) * PLACE_RICH), until: G.day + 20, region: wildRegion(spot.x, spot.y) };
  wildMark('bounty', 'bounty');
  log(`The Magistrate posts a bounty: ${G.bounty.pay} denarii for ${G.bounty.name}, last seen in ${G.bounty.region}. It stands for twenty weeks.`, 'gold');
  return G.bounty;
}
// Who is found at the end of the hunt (see PLACES WITH A WAY THROUGH THEM): the one the bounty names, a great one of
// its kind or a leader of men, and those that run or ride with it.
function bountyFoes(b) {
  if (b.kind === 'beast') {
    const foes = wildBeasts(b.tier, [['wolf'], ['boar'], ['bear'], ['lion'], ['bear']][b.tier - 1]);
    foes[0] = questBeast(foes[0].cls, b.tier, /pack/.test(b.name) ? pick(QUEST_NAMES[foes[0].cls]) : b.name.split(' of ')[0]);
    return foes;
  }
  return [questBoss(b.tier, b.name.replace(/^The |^A |'s band$/g, '').split(' ')[0], { boost: 3 })].concat(wildMen(b.tier, Math.max(2, wildCount(b.tier) - 1), 3));
}

// ---------- the country made safe ----------
// A region is safe when every lair and outlaw camp in it has been dealt with. The carters pay for safe roads.
const HOSTILE_SITES = ['lair', 'camp'];
function regionTally() {
  const out = {};
  for (const q of wildSites()) { if (!HOSTILE_SITES.includes(q.kind)) continue; const r = wildRegion(q.x, q.y), o = out[r] = out[r] || { n: 0, done: 0 }; o.n++; if (siteDone(q)) o.done++; }
  return out;
}
const safeRegions = () => Object.keys((G.dynasty && G.dynasty.map && G.dynasty.map.safe) || {});
const SAFE_TOLL = 3;

// ---------- a day in camp, spent on something other than rest ----------
// Scouting: the day is spent looking at the country. The fog lifts for a long way round, further with a scout.
function campScout() {
  const F = G.field; if (!F) return null;
  F.march = 0; fieldDay('scout');
  if (!G.field) return null;
  const M = wildMap(), r = 300 + 100 * staffLvl('scout'), before = Object.keys(M.seen).length;
  for (let dy = -r; dy <= r; dy += 60) for (let dx = -r; dx <= r; dx += 60) if (Math.hypot(dx, dy) <= r) wildReveal(G.field.x + dx, G.field.y + dy);
  const found = Object.keys(M.seen).length - before;
  G.field.note = { day: G.day, ok: true, text: found ? `From the high ground the country opens out. <b class="gold">${found} new place${found === 1 ? '' : 's'}</b> on the map.` : 'From the high ground the country opens out. Nothing new in it, but you know the lie of it now.' };
  save();
  return found;
}
const siteById = id => wildSites().find(s => s.id === id) || null;
const siteDone = s => !!wildMap().done[s.id];
// Is there anything to do here now? The fixed places wait for their moment: a fighter's journey, a clue followed.
function siteLive(s) {
  if (siteDone(s)) return false;
  const M = wildMap();
  if (QUEST_SITE[s.kind] || s.journey) return !!questAt(s);
  if (s.kind === 'deserter') return M.story === 1;
  if (s.kind === 'battlefield') return M.story === 2;
  if (s.kind === 'chief') return M.story === 3;
  if (s.kind === 'barrow') return M.story === 4;
  if (s.id === 'cacheA') return M.chain.map === 1;
  if (s.id === 'cacheB') return M.chain.word === 1;
  if (s.kind === 'herb') return M.chain.herb === 1;
  if (s.kind === 'hermit' && M.chain.herb === 2 && M.chain.hermit === s.id) return true;
  return true;
}
// Shown on the map: places you have come near, and anything a clue has marked, even through the fog.
const siteShown = s => !!wildMap().marks[s.id] || (!!wildMap().seen[s.id] && (!s.fixed || siteLive(s) || siteDone(s)));
function wildMark(id, label) { wildMap().marks[id] = label || 1; }

// Lifts the fog round a spot and notes any place now in sight. Returns true if anything new was uncovered.
function wildReveal(x, y) {
  const M = wildMap(), F = WILD.FOG, r = WILD.SEE * (1 + 0.2 * facLvl('eagle'));      // an eagle up sees further than a man on a mule
  let changed = false;
  for (let fy = Math.floor((y - r) / F); fy <= Math.floor((y + r) / F); fy++) for (let fx = Math.floor((x - r) / F); fx <= Math.floor((x + r) / F); fx++) {
    if (fx < 0 || fy < 0 || fx >= WILD.FW || fy >= WILD.FH) continue;
    if (Math.hypot(fx * F + F / 2 - x, fy * F + F / 2 - y) > r) continue;
    const i = fy * WILD.FW + fx;
    if (!(M.fog[i >> 3] & (1 << (i & 7)))) { M.fog[i >> 3] |= 1 << (i & 7); changed = true; }
  }
  if (changed) for (const s of wildSites()) if (!M.seen[s.id] && Math.hypot(s.x - x, s.y - y) < r) M.seen[s.id] = 1;
  return changed;
}
const wildExplored = () => { const f = wildMap().fog; let n = 0; for (const b of f) for (let k = 0; k < 8; k++) if (b & (1 << k)) n++; return n / (WILD.FW * WILD.FH); };

// ---------- going out and coming home ----------
// The gate-captain lets a lanista nobody has heard of out as far as the arena and the other places under the walls
// (the home ground), and no further: the roads are his once he has fought his first games.
const gateOpen = () => G.day > GAMES_EVERY || G.tally.wins + G.tally.losses > 0;
// May the school go where it likes out here? Not before the gate-captain says so, and not with nobody to march.
const wildFree = () => gateOpen() && G.roster.some(g => !g.away);
const fieldParty = () => G.roster.filter(g => !g.away && g.injury <= 0).sort((a, b) => power(b) - power(a)).slice(0, WILD.PARTY);
// Out of the town by the east gate; or (from: its key) out at the door of one of the places outside the walls, onto
// the ground before it.
function wildEnter(from) {
  if (G.field) return true;
  const p = from ? outPlace(from) : null;
  wildMap();
  G.field = { x: p ? p.x : WILD.TOWN.x + 26, y: p ? p.y + 3 : WILD.TOWN.y, armed: !!p, walked: 0, next: 500 + Math.random() * 400, at: null, door: p ? p.key : null, far: false, fight: null, days: 0, packs: [] };
  wildPacks();
  wildReveal(G.field.x, G.field.y);
  save();
  return true;
}
// Home: in at the east gate; or (at: its key) in at the door of one of the places outside the walls. A walk between
// the gate and those doors is nothing to write down; a march out into the country is, and so is the coming home from it.
function wildLeave(at) {
  if (!G.field) return;
  const F = G.field, days = F.days, p = at ? outPlace(at) : null, where = p ? `at ${p.what}` : 'through the east gate';
  G.field = null;
  if (days) log(`The school comes home ${where} after ${days} week${days === 1 ? '' : 's'} in the country.`);
  else if (F.far) log(`The school comes back in ${where}.`);
  if (!p && wildMap().story === 5) raiseEvent('eagleHome', {});
  save();
}
// The column has gone beyond the home ground: the school is on the march, and it is written down.
function wildFar() {
  const F = G.field;
  if (!F || F.far || homeGround(F.x, F.y)) return;
  F.far = true;
  log('The school marches out into the country.');
}
// Wolves and outlaw patrols that roam where you can see them. A new lot each time you march out.
function wildPacks() {
  const L = wildLand(), rnd = Math.random, out = [];
  for (let tries = 0; out.length < 14 && tries < 4000; tries++) {
    const tx = 3 + Math.floor(rnd() * (WILD.TW - 6)), ty = 3 + Math.floor(rnd() * (WILD.TH - 6));
    if (!L.reach[ty * WILD.TW + tx]) continue;
    const x = tx * 10 + 5, y = ty * 10 + 5;
    if (Math.hypot(x - WILD.TOWN.x, y - WILD.TOWN.y) < 260 || out.some(p => Math.hypot(p.x - x, p.y - y) < 160)) continue;
    out.push({ id: ++G.nextId, kind: rnd() < 0.55 ? 'wolves' : 'patrol', x, y, hx: x, hy: y, tx: x, ty: y, wait: 0, tier: wildTier(x, y) });
  }
  G.field.packs = out;
}

// A day passes in the country. `how`: 'march' (a place visited: everyone is the wearier for it) or 'camp' (rest).
// ---------- the day's march ----------
const MARCH_DAY = 450;       // how far the column goes in a day over open ground, in map units
const marchDay = () => MARCH_DAY * (1 + 0.12 * facLvl('stables'));      // further with mules and a wagon
// What a stretch of walking costs, in open-ground units: roads are quicker, rough ground slower.
const marchCost = (x0, y0, x1, y1) => Math.hypot(x1 - x0, y1 - y0) / wildPace((x0 + x1) / 2, (y0 + y1) / 2);
// The way the column would take from one spot to another: not the shortest line, but the one a man leading mules
// would choose. It keeps to a road where there is one, goes round a wood or a bog sooner than through it, and never
// tries the water. What each kind of ground costs to cross, a tile: a road is cheaper than its speed alone would make
// it, so that the column will go some way round to stay on one.
const ROUTE_COST = (() => { const c = []; c[T_GRASS] = 1; c[T_MEADOW] = 1; c[T_SAND] = 1.05; c[T_FOREST] = 1.45; c[T_HILL] = 1.45; c[T_MARSH] = 1.85; c[T_ROAD] = 0.6; c[T_BRIDGE] = 0.6; return c; })();
// The search goes out from where the column stands, nearest ground first, until it comes to the place asked for; and
// it is kept (routeKept), so that the next place asked for from the same spot is either answered already or found by
// going on from where the search stopped: the map asks the way to wherever the mouse rests, several times a second,
// and the list of quests asks it of every row. Going on gives the way a search begun afresh would have given, step
// for step, since the order ground is come to from one spot does not depend on what is looked for. (The land is made
// once and stays as it was made; a search over other ground, or at another cost, begins again.)
const ROUTE_DX = [1, -1, 0, 0, 1, 1, -1, -1], ROUTE_DY = [0, 0, 1, -1, 1, -1, 1, -1];
let routeKept = null;      // { land, a: the tile it began at, cost, dist, from, done, hc and hn: a heap of what is still to be looked at, its costs and its tiles, n: how many }
function wildRoute(x0, y0, x1, y1, cost) {
  cost = cost || ROUTE_COST;
  const L = wildLand(), w = WILD.TW, hgt = WILD.TH, a = Math.floor(y0 / 10) * w + Math.floor(x0 / 10), b = Math.floor(y1 / 10) * w + Math.floor(x1 / 10);
  if (L.t[b] >= T_WATER || a === b) return a === b ? [{ x: x1, y: y1 }] : null;
  if (L.reach[a] && !L.reach[b]) return null;      // no way leads there from the gate, nor from anywhere a way leads to (wildLand)
  let K = routeKept;
  if (!K || K.land !== L || K.a !== a || K.cost !== cost) {
    K = routeKept = { land: L, a, cost, dist: new Float32Array(w * hgt).fill(Infinity), from: new Int32Array(w * hgt).fill(-1), done: new Uint8Array(w * hgt), hc: [0], hn: [a], n: 1 };
    K.dist[a] = 0; K.from[a] = a;
  }
  const { dist, from, done, hc, hn } = K, t = L.t; let n = K.n;
  while (!done[b] && n) {
    // the nearest of what is still to be looked at comes off the heap
    const d = hc[0], c = hn[0]; n--;
    if (n) { hc[0] = hc[n]; hn[0] = hn[n]; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < n && hc[l] < hc[m]) m = l; if (r < n && hc[r] < hc[m]) m = r; if (m === i) break; const tc = hc[m], tn = hn[m]; hc[m] = hc[i]; hn[m] = hn[i]; hc[i] = tc; hn[i] = tn; i = m; } }
    if (done[c]) continue;
    done[c] = 1;
    // (the place asked for is looked about from like any other before the search stops, or a search gone on with later would never pass through it)
    const cx = c % w, cy = (c - cx) / w;
    for (let k = 0; k < 8; k++) {
      const dx = ROUTE_DX[k], dy = ROUTE_DY[k], nx = cx + dx, ny = cy + dy, q = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= hgt || done[q] || t[q] >= T_WATER) continue;
      if (dx && dy && (t[cy * w + nx] >= T_WATER || t[ny * w + cx] >= T_WATER)) continue;      // not across the corner of a pond
      const nd = d + (dx && dy ? 1.414 : 1) * (cost[t[q]] || 1);
      if (nd < dist[q]) { dist[q] = nd; from[q] = c; let i = n++; hc[i] = nd; hn[i] = q; while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= hc[i]) break; const tc = hc[p], tn = hn[p]; hc[p] = hc[i]; hn[p] = hn[i]; hc[i] = tc; hn[i] = tn; i = p; } }
    }
  }
  K.n = n;
  if (!done[b]) return null;
  const pts = [{ x: x1, y: y1 }];
  for (let c = from[b]; c !== a; c = from[c]) pts.push({ x: (c % w) * 10 + 5, y: Math.floor(c / w) * 10 + 5 });
  return pts.reverse();
}
function pathCost(x, y, path) { let c = 0; for (const p of path) { c += marchCost(x, y, p.x, p.y); x = p.x; y = p.y; } return c; }
// How many nights will pass on the way, given what is left of this week's march.
function marchDays(cost) { const left = marchDay() - ((G.field && G.field.march) || 0); return cost <= left ? 0 : Math.ceil((cost - left) / marchDay()); }
// The column has walked d units over ground of this pace. True when that ended the day: night falls, and a day passes.
function wildMarched(d, pace) {
  const F = G.field;
  if (!F) return false;
  F.march = (F.march || 0) + d / (pace || 1);
  if (F.march < marchDay()) return false;
  F.march -= marchDay();
  fieldDay('march');
  return true;
}

function fieldDay(how) {
  if (!G.field) return;
  G.field.mode = how; G.field.days++;
  endDay();
  if (G.field) G.field.mode = null;
}
// What a day outside the walls does to one man. No yard, no baths, no infirmary: nothing is learned, and wounds mend slowly.
function wildDayFor(g) {
  const camp = G.field.mode === 'camp', mh = maxHp(g);
  if (g.injury > 0) { g.injury -= 1; if (g.injury <= 0) { g.injury = 0; log(`${g.name} is fit to fight again.`); } }
  if (camp) { g.fatigue -= 24; g.hp += mh * (0.14 + 0.04 * staffLvl('cook')); g.morale += 1; }
  else if (G.field.mode === 'forage') { g.fatigue -= 6; g.hp += mh * 0.05; }
  else if (G.field.mode === 'scout') { g.fatigue -= 14; g.hp += mh * 0.08; }
  else { g.fatigue += 11 - statSum(g) * 0.06; g.hp += mh * 0.04; }
  weekSettles(g, 6);      // (spirits sit six lower away from the house: sim.js)
}

// ---------- who is waiting out there ----------
// How strong whoever is out there is, by how far from the town (wildTier). The two outer bands were 39 and 48 until a
// skill could be trained past twenty: they are raised so that the deep country is still a match for a late school, and
// a leader out there (questBoss) may now have a skill above twenty, and what it teaches. The three nearer the town are
// as they were. A man who joins the school out there is no better than he was (WILD_RECRUIT): a strong man to be had
// for a walk is the quickest way through a campaign.
const WILD_BUDGET = [16, 22, 30, 41, 53], WILD_RECRUIT = [16, 22, 30, 39, 48], CHIEF_BUDGET = 66;
const beastKinds = (tier, extra) => [['wolf', 'wolf'], ['boar', 'boar', 'wolf'], ['bear', 'bear', 'wolf'], ['lion', 'lion', 'lion'], ['lion', 'lion', 'lion', 'bear', 'bear']][tier - 1].concat(extra || []);
function wildBeasts(tier, extra) {
  return beastKinds(tier, extra).map(k => makeBeast(k, WILD_BUDGET[tier - 1]));
}
function wildMen(tier, n, boost) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = makeEnemy(WILD_BUDGET[tier - 1] + (boost || 0), clamp(tier - 1, 0, 4));
    g.gear = null; g.outlaw = true;
    out.push(g);
  }
  return out;
}
const wildCount = tier => [2, 3, 5, 6, 8][tier - 1];
// A band that roams the map (see wildPacks): what its beasts are, or how many men it has; how many that makes, which is
// how many of them are drawn on the map; and the band itself, made ready to fight.
const packBeasts = p => beastKinds(Math.min(p.tier, 2), p.tier > 2 ? ['wolf', 'wolf'] : []);
const packSize = p => p.kind === 'wolves' ? packBeasts(p).length : Math.max(2, wildCount(p.tier) - 2);
const packFoes = p => p.kind === 'wolves' ? packBeasts(p).map(k => makeBeast(k, WILD_BUDGET[Math.min(p.tier, 2) - 1])) : wildMen(p.tier, packSize(p));
// Sets a fight waiting; the map screen starts it. `win` names what victory brings (see WILD_WINS).
// How likely the school is to learn what it faces before it commits: a scout counts heads, and an eagle sees over walls.
const seeOdds = () => clamp(0.5 + 0.1 * staffLvl('scout') + 0.15 * facLvl('eagle'), 0, 0.95);
// Whoever is waiting at a place is settled the moment the school looks at it, so that what is counted is what is fought.
// Says, in a sentence, how the two sides stand; or, if they could not be counted, only how strong the school is.
function sizeUp(c, make) {
  c = c || {};
  if (!c._foes) { c._foes = make(); c._see = chance(seeOdds()); }
  const mine = yours(), th = Math.round(c._foes.reduce((n, e) => n + power(e), 0)), n = c._foes.length;
  if (!c._see) return ` Your fit men come to strength <b class="num">${mine}</b>. How strong they are cannot be told from here${facLvl('eagle') ? '' : '; a bird overhead would see more'}.`;
  const word = th > mine * 1.25 ? 'They are much the stronger' : th > mine * 1.05 ? 'They are the stronger' : th < mine * 0.6 ? 'They are no match for you' : th < mine * 0.9 ? 'You are the stronger' : 'It is an even thing';
  return ` ${facLvl('eagle') ? 'The eagle has been over them' : 'They can be counted'}: ${n === 1 ? 'one' : n}, of strength <b class="num ${th > mine ? 'bad' : 'good'}">${th}</b> against your <b class="num">${mine}</b>. ${word}.`;
}
function wildFight(title, foes, backdrop, win, o) {
  { const pe = G.pendingEvent, held = pe && pe.c && pe.c._foes; if (held && held.length) { foes = held; delete pe.c._foes; } }      // those who were counted are those who are met
  G.field.fight = Object.assign({ title, foes, backdrop, win, sid: null, day: false, beasts: foes.every(f => f.beast) }, o || {});
  return 'To arms.';
}

// ---------- spoils ----------
const RELICS = {
  crest:   { name: 'The centurion\'s crest', slot: 'head', r: 5, note: 'Worn by the last officer of the Seventeenth. Critical hits against him are a further 15% less likely.', add: z => { z.critRes += 0.15; } },
  cuirass: { name: 'A legate\'s cuirass', slot: 'chest', r: 6, note: 'Silvered scale, made for a man who expected to be looked at. Takes a further 1.5 off every blow.', add: z => { z.armor += 1.5; } },
  pelt:    { name: 'Pelt of the fell lion', slot: 'shoulders', r: 5, note: 'Lighter than any pauldron. He dodges 4% more.', add: z => { z.dodge += 0.046; } },
  greaves: { name: 'The runner\'s greaves', slot: 'legs', r: 5, note: 'Bronze beaten thin as a leaf. He moves a further 6% faster.', add: z => { z.speed += 0.06; } },
  vambrace:{ name: 'The hill-king\'s arm-ring', slot: 'arms', r: 6, note: 'Gold over iron. A further 6% block with a shield.', add: z => { z.block += 0.06; } },
};
function wildRelic(key) {
  const M = wildMap(), k = key || Object.keys(RELICS).find(r => !M.relics.includes(r) && r !== 'crest' && r !== 'vambrace' && !RELICS[r].quest);      // the pieces people send you for are not found by chance
  if (!k) return null;
  const it = makeItem(RELICS[k].slot, RELICS[k].r);
  it.relic = k; M.relics.push(k); G.armoury.push(it);
  return it;
}
// A piece better than the smith would sell this far out.
const wildPiece = tier => makeItem(pick(SLOTS), clamp(tier + rint(1, 2), 1, 6), G.roster.length ? pick(G.roster).cls : pick(Object.keys(CLASSES)));
function wildGear(tier) {
  const it = wildPiece(tier);
  G.armoury.push(it);
  return it;
}
const coinFor = (base, tier) => round5(base * tier * rand(0.8, 1.25) * (G.roster.some(g => !g.away && g.traits.includes('gravewise')) && base >= 40 ? 1.5 : 1));
function learn(trait, p, lines) {
  for (const g of fieldParty()) if (!g.traits.includes(trait) && chance(p)) { g.traits.push(trait); addStory(g, `Learned: ${TRAITS[trait].name}.`); lines.push(`<span class="gold"><b>${g.name}</b> has learned something out here: ${TRAITS[trait].name}.</span>`); return; }
}
function siteFinish(sid) {
  const M = wildMap();
  if (!sid || M.done[sid]) return;
  M.done[sid] = G.day; M.cleared++; delete M.marks[sid];
  const q = siteById(sid);
  if (q && HOSTILE_SITES.includes(q.kind)) {                 // the last of them in this country: its roads are safe
    const r = wildRegion(q.x, q.y), t = regionTally()[r];
    M.safe = M.safe || {};
    if (t && t.done >= t.n && !M.safe[r]) { M.safe[r] = G.day; M.justSafe = r; G.fame += 10; favor('guild', 5); log(`${r} is made safe: no lair or outlaw camp is left in it. The carters will pay ${SAFE_TOLL} denarii a week for the roads.`, 'gold'); }
  }
}
// The line for the report when a region has just been made safe.
function safeLine(lines) { const M = wildMap(); if (M.justSafe) { lines.push(`<span class="gold"><b>${M.justSafe}</b> is safe: nothing that bites or robs is left in it. The carters' guild will pay you <b class="num">${SAFE_TOLL}</b> denarii a week for the roads, and it is worth <b class="num">+10</b> fame.</span>`); delete M.justSafe; } }

// What losing one leaves to be said, where it is not simply being driven off: the line for the report, or nothing.
const WILD_LOSSES = {};
// What winning a fight in the wild brings. Each returns the lines of the report.
const WILD_WINS = {
  // men who stopped the column and lost by it: what they carried is yours. (Two things on the road name their fight
  // this way; with no answer for it here, winning one stopped the game dead on the last screen of the fight.)
  ambush(F) { return WILD_WINS.pack(F); },
  pack(F) { const c = coinFor(8, F.tier || 1), lines = [F.beasts ? `Pelts worth <b class="gold num">${c}</b> denarii.` : `Their purses hold <b class="gold num">${c}</b> denarii.`]; G.denarii += c; G.fame += F.tier || 1; return lines; },
  slavers(F) {
    const g = byId(F.g); siteFinish('slavers');
    if (g && g.quest) raiseEvent('questVillage', { g: g.id, cost: journeyCost(g) });
    return ['The camp is ash.'];
  },
  // a journey that ended in a fight at a landmark: now the choice
  journey(F) {
    const g = byId(F.g), Q = questDef(g);
    if (!Q) return ['It is done, though the man it was done for is not here to see it.'];
    raiseEvent(Q.finale, { g: g.id, cost: F.cost || journeyCost(g) });
    return [Q.won ? Q.won(g) : 'It is done.'];
  },
  battlefield() {
    const M = wildMap(); M.story = 3; siteFinish('battlefield'); wildMark('chief', 'eagle');
    return ['Among the scavengers\' loot is a centurion\'s helmet, stripped of its crest. One of them, to save his neck, says who wears that crest now: <b>Crixos One-Eye</b>, who keeps a stockade in the Blackmere and calls himself a legate.', '<span class="gold">One-Eye\'s stockade is marked on your map.</span>'];
  },
};
// What a ruin or tomb gives up. `rich` is more for the bold.
function ruinLoot(s, rich) {
  const M = wildMap(), c = coinFor(40 * rich, s.tier), lines = [`Grave goods and old silver: <b class="gold num">${c}</b> denarii.`];
  G.denarii += c;
  if (chance(0.25 + 0.1 * s.tier * rich)) { const it = wildGear(s.tier); lines.push(`And ${itemName(it)}, in better state than it has any right to be. It is in your armoury.`); }
  if (s.tier >= 3 && chance(0.3 * rich)) { const it = wildRelic(); if (it) lines.push(`<span class="gold">Wrapped in oiled cloth: <b>${itemName(it)}</b>.</span> <span class="dim">${RELICS[it.relic].note}</span>`); }
  if (M.story === 0 && (s.tier >= 2 || M.cleared >= 3)) {
    M.story = 1; wildMark('deserter', 'eagle');
    lines.push('<span class="gold">Under the grave goods is a soldier\'s wax tablet, forty years old: a letter never sent, from a man of the Seventeenth Legion. It speaks of the legion\'s last march into the fells, and of a comrade "who ran, and lives yet by the Greywood road, and will not speak of the eagle."</span>', '<span class="gold">An old soldier\'s hut is marked on your map.</span>');
  } else if (!M.chain.map && chance(0.4)) {
    M.chain.map = 1; wildMark('cacheA', 'dig');
    lines.push('<span class="gold">Scratched inside the lid is a map, in a robber\'s hand, of a place on the northern shore. It is marked on yours.</span>');
  }
  learn('gravewise', 0.25, lines);
  return lines;
}

// After a fight in the wild: who lived, who did not, and what it earned. Returns { win, lines }.
function applyWildResult(B) {
  const F = G.field.fight, mine = B.fighters.filter(f => f.team === 0), foes = B.fighters.filter(f => f.team === 1), win = B.winner === 0, lines = [], dead = [];
  for (const f of foes) if (f.fate === 'dead' && f.downedBy && f.downedBy.team === 0) { f.downedBy.g.kills++; f.downedBy.g.xp++; }
  for (const f of mine) {
    const g = f.g;
    g.fatigue = clamp(g.fatigue + 18, 0, 100);
    STATS.forEach(s => addProg(g, s, win ? 0.8 : 0.5));
    g.xp += win ? 3 : 1;
    if (f.fate === 'dead') { dead.push(g); lines.push(`<span class="bad"><b>${g.name}</b> dies out here, a long way from the sand.</span>`); continue; }
    if (f.fate && F.trial) {              // blunted swords: he is bruised, and that is all
      g.hp = Math.max(1, Math.round(maxHp(g) * 0.4)); g.injury = 1;
      lines.push(`<b>${g.name}</b> gets up slowly. Bruised: resting for a week.`);
    } else if (f.fate) {
      g.hp = Math.max(1, Math.round(maxHp(g) * 0.12));
      g.injury = Math.round(rint(3, 6) * (g.traits.includes('frail') ? 1.5 : 1)); addScar(g, F.beasts ? 'claw' : 'deep');
      lines.push(`<b>${g.name}</b> is carried from the field alive. Wounded for ${g.injury} weeks.`);
    } else {
      g.hp = Math.max(1, Math.round(f.hp));
      if (f.hamstrung || f.armWound) { g.injury = rint(1, 2); addScar(g, f.armWound ? 'arm' : 'cut'); lines.push(`<b>${g.name}</b> carries a wound away. Resting for ${g.injury} week${g.injury === 1 ? '' : 's'}.`); }
    }
    g.morale = clamp(g.morale + (win ? 6 : -8), 0, 100);
    addStory(g, F.story ? F.story[win ? 0 : 1] : win ? `Fought in the wild: ${F.title.toLowerCase()}.` : `Was beaten in the wild: ${F.title.toLowerCase()}.`);
  }
  for (const g of dead) {
    G.roster = G.roster.filter(x => x !== g); departed(g, 'dead');
    G.fallen.push({ name: g.name, cls: g.cls, wins: g.wins, day: G.day, by: F.beasts ? 'beasts in the wild' : 'outlaws in the wild' });
    log(`${g.name} the ${CLASSES[g.cls].name} died in the wild (${g.wins} victories).`, 'bad');
  }
  if (dead.length) G.roster.forEach(g => { g.morale = clamp(g.morale - 8, 0, 100); });
  for (const f of mine) if (G.roster.includes(f.g) && checkRank(f.g)) { addStory(f.g, `Rose to the rank of ${RANKS[f.g.rank].name}.`); lines.push(`<span class="gold"><b>${f.g.name}</b> rises to the rank of ${RANKS[f.g.rank].name} and may learn a perk.</span>`); }
  if (win) {
    F.res = { time: B.time, down: mine.filter(f => f.fate).length, n: mine.length, dead: foes.filter(f => f.fate === 'dead').map(f => (f.g && f.g.name) || f.name || '') };      // how it went: some things are paid for by how well they were done
    F.slain = foes.length > 0 && foes.every(f => f.fate === 'dead');      // (whether any of them lived to be taken: a story may need to know)
    lines.push(...(WILD_WINS[F.win] || WILD_WINS.pack)(F));      // a fight is never left without an ending, whatever it was called
    // a beaten outlaw who lived may be worth keeping
    const live = foes.find(f => f.fate === 'spared' && f.g.outlaw);
    if (live && F.captive && G.roster.length < capacity()) raiseEvent('wCaptive', { g: live.g });
    log(F.trial ? `The trial is won: ${F.title}.` : `Victory in the wild: ${F.title.toLowerCase()}.`, 'good');
  } else {
    lines.push((WILD_LOSSES[F.win] && WILD_LOSSES[F.win](F)) || '<span class="dim">You are driven off. Whatever is here will still be here when you come back stronger.</span>');
    log(F.trial ? `The trial is lost: ${F.title}.` : `Driven off in the wild: ${F.title.toLowerCase()}.`, 'bad');
  }
  if (F.pack) {                          // a roaming band, met in the open: win or lose, it is gone afterwards
    G.field.packs = G.field.packs.filter(p => p.id !== F.pack);
    if (!win && !F.beasts) { const loss = Math.min(Math.max(0, G.denarii), round5(Math.max(0, G.denarii) * 0.1)); G.denarii -= loss; if (loss) lines.push(`They go through the baggage and take <b class="bad num">${loss}</b> denarii.`); }
  }
  const day = F.day;
  G.field.fight = null;
  if (houseEmpty()) beginRuin('empty');
  else if (dead.length && !G.roster.some(g => !g.away)) beginRuin('field');      // every man who marched out is dead on the road, and the lanista with them: the house passes to an heir (sim.js)
  for (let i = 0; i < +day && G.field && !G.over && !G.ruin; i++) fieldDay('march');      // (a week, where the fight took the rest of one; or as many as it is to open country, for a column driven out of a place)
  save();
  return { win, lines };
}

// ---------- journeys of your fighters, now places to walk to ----------
const QUEST_SITE = { quarry: 'brother', slavers: 'village', vow: 'shrine', master: 'master' };
const questPlace = q => Object.keys(QUEST_SITE).find(k => QUEST_SITE[k] === q);
// The fighter whose journey ends at this place, if he is with the school.
const questAt = s => G.roster.find(g => g.quest && !g.away && (s.journey ? g.id === s.journey : g.quest.id === QUEST_SITE[s.kind])) || null;
const journeyFight = c => { const g = byId(c.g), Q = questDef(g); return site(c).kind === 'slavers' || !!(Q && Q.marks && Q.foes); };
const journeyCost = g => round5((80 + tier() * 70) * (g.quest && g.quest.heard ? 0.75 : 1));      // a lanista who has listened knows what he is walking into

// ---------- what you find when you walk up to a place ----------
const site = c => siteById(c.sid) || { name: 'this place', tier: 1, kind: '' };
const skulls = t => '☠'.repeat(t);
const canFightNow = () => fieldParty().length > 0;
const aDay = () => { fieldDay('march'); };
const leaveIt = { label: () => 'Leave it for now', run: () => 'You leave it alone and march on. You can come back another time.' };
const wildCan = kind => () => !!G.field && wildSites().some(s => s.kind === kind);
const wildMake = kind => () => ({ sid: wildSites().find(s => s.kind === kind).id });
const strength = foes => Math.round(foes.reduce((n, f) => n + power(f), 0));
const yours = () => Math.round(fieldParty().reduce((n, g) => n + power(g), 0));

const WILD_EVENTS = {
  wShrine: {
    title: 'A forgotten shrine', can: wildCan('shrine'), make: () => Object.assign(wildMake('shrine')(), { cost: 30 + 15 * wildTier(G.field.x, G.field.y) }),
    text: c => `<b>${site(c).name}</b>. An old altar stands beside a spring, and nobody looks after it any more. Your men have gone quiet. You could make an offering of ${c.cost} denarii here. Stopping will take the rest of the week.`,
    opts: [
      { label: c => `Make the offering (${c.cost} denarii; morale +15, one man blessed)`, ok: c => G.denarii >= c.cost, run: c => {
        const s = site(c), men = G.roster.filter(g => !g.away), g = men.slice().sort((a, b) => a.morale - b.morale)[0];
        G.denarii -= c.cost; men.forEach(x => { x.morale = clamp(x.morale + 15, 0, 100); });
        if (g && !g.traits.includes('blessed')) { g.traits.push('blessed'); addStory(g, 'Was blessed at a shrine in the wild.'); }
        siteFinish(s.id); aDay();
        return `You make the offering. Every man with you gains 15 morale. ${g ? `<b>${g.name}</b>, whose morale was lowest, gains the trait ${TRAITS.blessed.name}: the crowd will spare him more often when he falls.` : ''}`;
      } },
      { label: () => 'Let the men pray, but give nothing (morale +6)', run: c => { const s = site(c); G.roster.forEach(x => { if (!x.away) x.morale = clamp(x.morale + 6, 0, 100); }); siteFinish(s.id); aDay(); return 'Your men pray at the shrine, and you give nothing. Every man with you gains 6 morale.'; } },
      leaveIt,
    ],
  },
  wHermit: {
    title: 'An old fighter living alone', can: wildCan('hermit'), make: wildMake('hermit'),
    text: c => {
      const M = wildMap();
      if (M.chain.herb === 2 && M.chain.hermit === c.sid) return `You give the old man the mereswort he asked for. He smells it, and for the first time he looks pleased. "Good," he says. "Now I will train your men properly."`;
      return `<b>${site(c).name}</b>. A thin old man lives here alone. He fought in arenas for thirty years, and he thinks your men's footwork is poor. He offers to train them for a week, for nothing. He says he would teach them much more if you brought him <b>mereswort</b>, a herb from the Blackmere marsh, for his aching joints.`;
    },
    opts: [
      { label: () => 'Let him train your men (takes the week)', run: c => {
        const s = site(c), M = wildMap(), men = G.roster.filter(g => !g.away && g.injury <= 0);
        if (M.chain.herb === 2 && M.chain.hermit === s.id) {
          men.forEach(g => { const k = STATS.slice().sort((a, b) => g.stats[a] - g.stats[b])[0]; if (g.stats[k] < STAT_CAP) g.stats[k]++; });
          M.chain.herb = 3; siteFinish(s.id); aDay();
          return 'He trains your men harder than they have ever been trained. <b>Every fit man gains a point in his weakest stat.</b>';
        }
        men.forEach(g => STATS.forEach(k => addProg(g, k, 0.9 * g.pot[k])));
        if (!M.chain.herb) { M.chain.herb = 1; M.chain.hermit = s.id; wildMark('herb', 'herb'); wildMark(s.id, 'hermit'); aDay(); return 'He trains your men hard for the week, and every fit man gets practice in all his stats. <span class="gold">The place where mereswort grows is now marked on your map. Bring some back to him, and he will teach them more.</span>'; }
        siteFinish(s.id); aDay();
        return 'He trains your men hard for the week, and every fit man gets practice in all his stats.';
      } },
      leaveIt,
    ],
  },
  wHamlet: {
    title: 'A hidden village of runaways', can: () => wildCan('hamlet')() && true, make: () => Object.assign(wildMake('hamlet')(), { g: makeGladiator(WILD_RECRUIT[wildTier(G.field.x, G.field.y) - 1] + 8), fee: 40 + 40 * wildTier(G.field.x, G.field.y) }),
    text: c => `<b>${site(c).name}</b>. Runaway slaves and their children are living here in secret, hidden from the authorities. They are afraid of you. One of them is not: <b>${c.g.name}</b> of ${c.g.origin} offers to join your school as a ${CLASSES[c.g.cls].name}, if you pay ${c.fee} denarii to his people. Dealing with them will take the rest of the week.`,
    opts: [
      { label: c => `Pay, and take him into your school (${c.fee} denarii)`, ok: c => G.denarii >= c.fee && G.roster.length < capacity(), run: c => { const s = site(c); G.denarii -= c.fee; welcome(c.g); c.g.morale = 80; G.roster.push(c.g); addStory(c.g, 'Came out of a hidden hamlet in the hills to swear the oath.'); siteFinish(s.id); aDay(); return `You pay his people. ${c.g.name} says goodbye to his mother and joins your school.`; } },
      { label: () => 'Report them to the Magistrate (60 denarii, favour +8, morale -8)', run: c => { const s = site(c); favor('magistrate', 8); G.denarii += 60; G.roster.forEach(x => { if (!x.away) x.morale = clamp(x.morale - 8, 0, 100); }); siteFinish(s.id); aDay(); return 'You send word to the Magistrate, who will have the runaways rounded up. You are paid 60 denarii: Magistrate favour +8. Your men, who were all slaves once themselves, are disgusted: morale -8.'; } },
      { label: () => 'Leave them in peace (morale +5)', run: c => { const s = site(c); G.roster.forEach(x => { if (!x.away) x.morale = clamp(x.morale + 5, 0, 100); }); siteFinish(s.id); return 'You leave the village alone and tell nobody about it. Your men approve: morale +5.'; } },
    ],
  },
  wHealer: {
    title: 'A country healer', can: wildCan('healer'), make: () => Object.assign(wildMake('healer')(), { cost: 25 + 15 * wildTier(G.field.x, G.field.y) }),
    text: c => `<b>${site(c).name}</b>. A woman who heals with herbs lives here. For ${c.cost} denarii she will treat every wound and injury among your men. It will take the rest of the week.`,
    opts: [
      { label: c => `Pay her (${c.cost} denarii; everyone fully healed)`, ok: c => G.denarii >= c.cost, run: c => { const s = site(c); G.denarii -= c.cost; G.roster.forEach(g => { if (!g.away) { g.injury = 0; g.hp = maxHp(g); g.fatigue = Math.max(0, g.fatigue - 40); } }); siteFinish(s.id); fieldDay('camp'); return 'She treats every man. By morning all injuries are healed, everyone is at full health, and they are much less tired.'; } },
      leaveIt,
    ],
  },
  wMerchant: {
    title: 'A travelling merchant', can: wildCan('merchant'), make: () => { const s = wildSites().find(x => x.kind === 'merchant'), t = clamp(s.tier + 2, 2, 6), slot = pick(SLOTS); return { sid: s.id, slot, r: t, cls: G.roster.length ? pick(G.roster).cls : 'murmillo', cost: Math.round(ITEM_PRICE[t] * SLOT_INFO[slot].price * 0.8 / 5) * 5 }; },
    text: c => `<b>${site(c).name}</b> sells equipment out here, away from the town's smiths. He has one piece to offer: <b>${MATERIAL[c.r]} ${c.slot === 'weapon' ? WEAPON_NAMES[c.cls] : SLOT_INFO[c.slot].piece}</b>, grade ${RARITY[c.r]}, for ${c.cost} denarii. He will be gone next week.`,
    opts: [
      { label: c => `Buy it (${c.cost} denarii)`, ok: c => G.denarii >= c.cost, run: c => { const s = site(c); G.denarii -= c.cost; const it = makeItem(c.slot, c.r, c.cls); G.armoury.push(it); siteFinish(s.id); return `You buy it. ${itemName(it)} is now in your armoury.`; } },
      { label: () => 'Buy nothing', run: c => { siteFinish(site(c).id); return 'You buy nothing, and he travels on.'; } },
    ],
  },
  wCache: {
    title: 'The buried treasure', can: wildCan('cache'), make: wildMake('cache'),
    text: c => `<b>${site(c).name}</b>. This is the place your clue pointed to: a pile of stones that somebody built on purpose. Digging here will take the rest of the week.`,
    opts: [
      { label: () => 'Dig', run: c => {
        const s = site(c), M = wildMap(), big = s.id === 'cacheA', coin = round5((big ? 350 : 500) * rand(0.9, 1.2));
        G.denarii += coin; M.chain[big ? 'map' : 'word'] = 2; siteFinish(s.id);
        const it = big ? wildRelic() : null;
        aDay();
        return `A little way down you find a buried chest. Inside are <b class="gold">${coin} denarii</b>${it ? `, and under the coins a rare piece of equipment: <b>${itemName(it)}</b>. ${RELICS[it.relic].note}` : ' in old coins.'}`;
      } },
      leaveIt,
    ],
  },
  wHerb: {
    title: 'Where the mereswort grows', can: wildCan('herb'), make: wildMake('herb'),
    text: () => 'You have found the mereswort the old fighter asked for. It grows out in the middle of the marsh, in dark water. Gathering it will take the rest of the week, and will tire your men a little.',
    opts: [
      { label: () => 'Wade in and gather it', run: c => { const M = wildMap(); M.chain.herb = 2; siteFinish('herb'); G.roster.forEach(g => { if (!g.away) g.fatigue = clamp(g.fatigue + 8, 0, 100); }); aDay(); return 'Your men wade in and gather a sackful. They are a little more tired. <span class="gold">Now take it back to the old fighter.</span>'; } },
      leaveIt,
    ],
  },
  // ---- the eagle of the Seventeenth ----
  wDeserter: {
    title: 'An old soldier who was there', can: wildCan('deserter'), make: wildMake('deserter'),
    text: () => 'A man of seventy is chopping wood outside a hut. He stands like a soldier, and he has an army brand on his arm that he has tried to burn off. When you mention the lost Seventeenth legion, he stops working. At last he says he will tell you what happened to it, if you sit and eat with him. Listening will take the rest of the week.',
    opts: [
      { label: () => 'Sit down and listen to his story', run: () => {
        const M = wildMap(); M.story = 2; siteFinish('deserter'); wildMark('battlefield', 'eagle'); aDay();
        return 'He tells you that the legion marched into the hills after cattle thieves, and was trapped and destroyed in a valley with only one way out. He was sixteen, and he ran away. "I saw the man carrying the legion\'s eagle fall, by the standing stone. The tribesmen took the eagle from him." <span class="gold">He draws you a map of the valley. The battlefield of the Seventeenth is now marked on your map.</span>';
      } },
      leaveIt,
    ],
  },
  wBattlefield: {
    title: 'The battlefield of the Seventeenth', can: wildCan('battlefield'), make: wildMake('battlefield'),
    text: c => `This is the valley where the legion died. The long grass is full of old bones. A band of about six scavengers <span class="bad">${skulls(site(c).tier)}</span> is still digging here for what the dead soldiers carried, and they will fight to keep you away.${sizeUp(c, () => wildMen(4, 6))} The fight will take the rest of the week.`,
    opts: [
      { label: () => 'Attack the scavengers', ok: canFightNow, run: c => wildFight('The field of the Seventeenth', wildMen(4, 6), 'ruin', 'battlefield', { sid: 'battlefield', day: true }) },
      leaveIt,
    ],
  },
  eagleHome: {
    title: 'What to do with the legion\'s eagle', auto: true, can: () => wildMap().story === 5, make: () => ({}),
    text: () => 'You have brought home the lost eagle of the Seventeenth legion, and the whole town knows it. The Magistrate wants it returned to Rome. A dealer from Rome has offered to buy it. And your own men keep coming to look at it. You must decide what to do with it.',
    opts: [
      { label: () => 'Return it to Rome (fame +250, 1,500 denarii, full Magistrate favour)', run: () => { const M = wildMap(); M.story = 6; M.eagle = 'rome'; G.fame += 250; G.denarii += 1500; favor('magistrate', 100); log('The eagle of the Seventeenth is returned to Rome. +250 fame.', 'gold'); return 'You hand the eagle to the Magistrate, and it is sent to Rome with your name. The Senate thanks you, and the Magistrate, who shares the credit, is now your firm friend. <b>Fame +250, 1,500 denarii, and the Magistrate\'s favour is as high as it can go.</b>'; } },
      { label: () => 'Keep it over your gate (fame +80, every fighter Eagle-sworn, Magistrate favour -25)', run: () => { const M = wildMap(); M.story = 6; M.eagle = 'kept'; G.fame += 80; favor('magistrate', -25); G.roster.forEach(g => { g.morale = 100; if (!g.traits.includes('eaglesworn')) g.traits.push('eaglesworn'); }); log('The eagle of the Seventeenth is set over the gate of the ludus.', 'gold'); return 'You set the eagle over the gate of your school. The Magistrate is furious, but can prove nothing: favour -25. Your men are fiercely proud of it. <b>Fame +80. Every fighter you have now, and every one who joins later, gains the trait Eagle-sworn: +5% damage, and he trains 5% faster.</b>'; } },
      { label: () => 'Sell it to the dealer (4,000 denarii; favour and morale fall)', run: () => { const M = wildMap(); M.story = 6; M.eagle = 'sold'; G.denarii += 4000; favor('magistrate', -30); favor('temple', -20); G.roster.forEach(g => { g.morale = clamp(g.morale - 15, 0, 100); }); log('The eagle of the Seventeenth is sold to a dealer from Rome for 4,000 denarii.', 'gold'); return 'You sell the eagle to the dealer for 4,000 denarii. Your men are ashamed of it: morale -15 for everyone. Magistrate favour -30, Temple favour -20.'; } },
    ],
  },
  // ---- your fighters' own journeys ----
  wJourney: {
    title: 'The end of his journey', can: () => !!G.field && wildSites().some(s => (QUEST_SITE[s.kind] || s.journey) && questAt(s)),
    make: () => { const s = wildSites().find(x => (QUEST_SITE[x.kind] || x.journey) && questAt(x)); return { sid: s.id, g: questAt(s).id }; },
    text: c => {
      const g = byId(c.g), k = site(c).kind;
      if (!g) return 'There is nothing here for you now.';
      const Q = questDef(g);
      if (Q && Q.marks) return Q.at(g) + (Q.foes ? ` <span class="bad">${skulls(site(c).tier)}</span>${sizeUp(c, () => Q.foes(g, clamp(site(c).tier || g.quest.tier || 1, 1, 5)))}` : '') + ' It will take the rest of the week.';
      return {
        quarry: `You have reached the stone quarries, where gangs of slaves work under overseers with whips. <b>${g.name}</b>'s brother is somewhere inside. It will take the rest of the week to find him and learn what the overseer wants for him.`,
        slavers: `You have found the slavers' camp. The captain who burned <b>${g.name}</b>'s village is here, sitting by his fire, with about five armed men <span class="bad">${skulls(3)}</span>. ${g.name} is ready to fight.${sizeUp(c, () => wildMen(3, 5))} The fight will take the rest of the week.`,
        vow: `You have reached the shrine of <b>${g.name}</b>'s people, on a cliff above the sea. He has come to keep the promise he made before his first fight. He will pray here through the night, which will take the rest of the week.`,
        master: `You have found the old champion, living among his beehives. He watches <b>${g.name}</b> walk up the path, and before anyone speaks he says, "Your weight is on the wrong foot." It will take the rest of the week to persuade him to teach.`,
      }[k];
    },
    opts: [
      { label: () => 'Go on with him', ok: c => !journeyFight(c) || canFightNow(), run: c => {
        const g = byId(c.g), s = site(c);
        if (!g || !g.quest) return 'He is not here to see it.';
        const cost = journeyCost(g), Q = questDef(g);
        if (Q && Q.marks) {
          if (Q.foes) return wildFight(Q.name, Q.foes(g, clamp(s.tier || g.quest.tier || 1, 1, 5)), Q.bg || 'forest', 'journey', { day: true, g: g.id, cost, tier: s.tier });
          aDay(); raiseEvent(Q.finale, { g: g.id, cost });
          return Q.after(g);
        }
        if (s.kind === 'slavers') return wildFight('The slavers\' camp', wildMen(3, 5), 'camp', 'slavers', { sid: s.id, day: true, g: g.id });
        siteFinish(s.id); aDay();
        raiseEvent(QUESTS[g.quest.id].finale, { g: g.id, cost });
        return { quarry: `${g.name} has found his brother, alive, among the quarry slaves. The overseer is waiting to hear what you will do.`, vow: `${g.name} prays all night at the altar. At dawn the priests ask what he will offer.`, master: `The old champion tests ${g.name} all day, knocking him down again and again. By evening he has agreed to teach, and has named his price.` }[s.kind];
      } },
      { label: () => 'Not yet', run: () => 'You march on without stopping. He says nothing, but he keeps looking back. You can return later.' },
    ],
  },
  // ---- on the road ----
  wAmbush: {
    title: 'An ambush on the road', can: () => !!G.field, make: () => ({ tier: wildTier(G.field.x, G.field.y), beasts: chance(0.4), toll: 20 + 20 * wildTier(G.field.x, G.field.y) }),
    text: c => c.beasts ? `Wild animals have been following your men through the bushes, and now they attack. <span class="bad">${skulls(c.tier)}</span>` : `Armed robbers step out on both sides of the road <span class="bad">${skulls(c.tier)}</span>. Their leader demands ${c.toll} denarii to let you pass.`,
    opts: [
      { label: () => 'Fight', ok: canFightNow, run: c => wildFight(c.beasts ? 'Beasts on the road' : 'An ambush on the road', c.beasts ? wildBeasts(c.tier) : wildMen(c.tier, Math.max(2, wildCount(c.tier) - 1)), 'forest', 'pack', { tier: c.tier }) },
      { label: c => c.beasts ? 'Run for it (a man may be hurt)' : `Pay them (${c.toll} denarii)`, run: c => {
        if (!c.beasts) { G.denarii -= c.toll; return `You pay the ${c.toll} denarii, and the robbers let you pass.`; }
        const g = pick(G.roster.filter(x => !x.away));
        if (g && chance(0.5)) { g.injury = Math.max(g.injury, rint(2, 3)); addScar(g, 'claw'); return `You get away, but one of the animals bites <b>${g.name}</b> in the leg. He is injured, and will be out for ${g.injury} weeks.`; }
        return 'You run for a mile, and the animals give up the chase. Nobody is hurt.';
      } },
    ],
  },
  wTraveller: {
    title: 'A travelling pedlar', can: () => !!G.field, make: () => ({ sid: (wildSites().filter(s => !siteDone(s) && !s.fixed && !wildMap().seen[s.id]).sort((a, b) => Math.hypot(a.x - G.field.x, a.y - G.field.y) - Math.hypot(b.x - G.field.x, b.y - G.field.y))[0] || { id: null }).id, cost: 15 }),
    text: c => `You meet a pedlar travelling the other way. He knows this country well. For ${c.cost} denarii he will tell you about a place nearby that is not yet on your map.`,
    opts: [
      { label: c => `Pay him (${c.cost} denarii; a new place on your map)`, ok: c => G.denarii >= c.cost, run: c => { const s = siteById(c.sid); G.denarii -= c.cost; if (!s) return 'You pay him, but he has nothing to tell you that you do not already know.'; wildMark(s.id, 'told'); return `He tells you where to find <b>${s.name.toLowerCase()}</b>, in ${wildRegion(s.x, s.y)}. It is now marked on your map.`; } },
      { label: () => 'Share a meal with him, and ask nothing (morale +2)', run: () => { G.roster.forEach(g => { if (!g.away) g.morale = clamp(g.morale + 2, 0, 100); }); return 'You share your food with him, and he sings for your men in return. They like him: morale +2.'; } },
    ],
  },
  wFind: {
    title: 'An abandoned cart', can: () => !!G.field, make: () => ({ coin: round5(12 * wildTier(G.field.x, G.field.y) * rand(0.8, 1.6)) }),
    text: () => 'An abandoned cart lies on its side in the ditch. Others have already searched it, but not carefully.',
    opts: [
      { label: () => 'Have your men search it', run: c => { G.denarii += c.coin; return `Your men find a hidden compartment under the floor of the cart, with <b class="gold">${c.coin} denarii</b> in it.`; } },
    ],
  },
  wCaptive: {
    title: 'One of the outlaws is still alive', auto: true, can: () => !!G.field, make: () => ({ g: wildMen(1, 1)[0] }),
    text: c => `After the fight, your men find one outlaw still alive: <b>${c.g.name}</b> of ${c.g.origin}. He is wounded, but he shows no fear. He fought as a ${CLASSES[c.g.cls].name} before he became an outlaw, and your men think he would make a good gladiator.`,
    opts: [
      { label: () => 'Take him into your school', ok: () => G.roster.length < capacity(), run: c => { const g = c.g; delete g.outlaw; g.gear = emptyGear(); g.weapon = 0; g.armor = 0; g.id = ++G.nextId; g.wins = g.losses = g.kills = 0; g.xp = 0; g.rank = 0; g.perkPending = 0; g.injury = 4; g.morale = 45; g.hp = Math.round(maxHp(g) * 0.4); g.story = []; g.scars = []; g.activity = 'rest'; welcome(g); G.roster.push(g); addStory(g, 'An outlaw taken alive in the wild, who chose the oath over the cross.'); return `${g.name} swears the gladiator's oath and joins your school. He is badly hurt and needs four weeks to heal, and his morale is low.`; } },
      { label: () => 'Hand him to the Magistrate (40 denarii, favour +3)', run: () => { G.denarii += 40; favor('magistrate', 3); return 'You hand him over to the Magistrate, who pays you 40 denarii and has him executed. Magistrate favour +3.'; } },
      { label: () => 'Let him go (morale +3)', run: () => { G.roster.forEach(g => { if (!g.away) g.morale = clamp(g.morale + 3, 0, 100); }); return 'You let him go free, to his great surprise. Your men approve: morale +3.'; } },
    ],
  },
};
// ---- the night before: he says what it is, if he is asked ----
const firesideMan = () => G.roster.find(g => questDef(g) && !g.away && !g.quest.talked) || null;
WILD_EVENTS.wFireside = {
  title: 'A fighter sits alone by the fire', can: () => !!G.field && !!firesideMan(), make: () => ({ g: firesideMan().id }),
  text: c => `Your men have made camp for the night. <b>${gn(c.g)}</b>, whose journey this is, has not eaten. He is sitting apart from the others, looking down the road you will take next week.`,
  opts: [
    { label: () => 'Sit with him and ask what troubles him (his morale +8)', run: c => { const g = byId(c.g), Q = questDef(g); if (!Q) return 'He is asleep, or seems to be.'; g.quest.talked = true; g.quest.heard = true; evMor(g, 8); return `After a long silence, he tells you. ${Q.fire ? Q.fire(g) : '"It is nothing. It is just a thing I have to do."'} Now you know what is waiting at the end of his journey. His morale is +8.`; } },
    { label: () => 'Send him food and wine (his morale +4)', run: c => { const g = byId(c.g); if (!g || !g.quest) return 'He is asleep, or seems to be.'; g.quest.talked = true; evMor(g, 4); return `${g.name} eats, and later he joins the others by the fire. His morale is +4.`; } },
    { label: () => 'Leave him alone', run: c => { const g = byId(c.g); if (g && g.quest) g.quest.talked = true; return 'You leave him alone with his thoughts.'; } },
  ],
};
addEvents(WILD_EVENTS, { auto: true, wild: true });

const SITE_EVENT = { shrine: 'wShrine', hermit: 'wHermit', hamlet: 'wHamlet', healer: 'wHealer', merchant: 'wMerchant', cache: 'wCache', herb: 'wHerb',
  deserter: 'wDeserter', battlefield: 'wBattlefield', quarry: 'wJourney', slavers: 'wJourney', vow: 'wJourney', master: 'wJourney', errand_journey: 'wJourney' };
// Raises whatever is found at a place. Called by the map when the school walks up to it.
function wildVisit(s) {
  if (!siteLive(s) || G.pendingEvent) return false;
  const id = SITE_EVENT[s.kind];
  if (id === 'wPlace') placeOpen(s);      // (a place with a way through it: the school stands at its mouth)
  const c = EVENTS[id].make();
  c.sid = s.id;
  if (id === 'wJourney') c.g = questAt(s).id;
  if (id === 'wTale') c.tid = s.tale;
  raiseEvent(id, c);
  return true;
}
// Now and then something stops the column on the road. Called by the map with the ground just covered.
function wildWalked(d) {
  const F = G.field;
  F.walked += d;
  if (F.walked < F.next || G.pendingEvent) return false;
  F.walked = 0; F.next = 600 + Math.random() * 700;
  if (Math.hypot(F.x - WILD.TOWN.x, F.y - WILD.TOWN.y) < 220) return false;
  const id = roadEventId();
  raiseEvent(id, EVENTS[id].make());
  return true;
}
// Where the hunt for the eagle stands, in a line.
function eagleLead() {
  const M = wildMap();
  return ['', 'A dead man\'s letter speaks of a survivor of the Seventeenth. Find the old soldier\'s hut, east along the road, by the Greywood.',
    'The old soldier has drawn you the valley where the legion died. Find the field of the Seventeenth, in the fells.',
    'A centurion\'s crest is worn by Crixos One-Eye. Find his stockade, in the Blackmere.',
    'The eagle was buried with the hill-king. Find his barrow, at the end of the fell road.',
    'You have the eagle of the Seventeenth. Carry it home.',
    M.eagle === 'rome' ? 'The eagle of the Seventeenth went back to Rome by your hand.' : M.eagle === 'kept' ? 'The eagle of the Seventeenth stands over your gate.' : 'The eagle of the Seventeenth was sold.'][M.story];
}

// =====================================================================================================
// QUESTS FROM THE PEOPLE OF THE TOWN
// Some mornings somebody is waiting by the fountain with work that is not the Guild's or the Magistrate's:
// a shepherd with wolves in his fold, a widow whose husband's ring went down a hot spring, an old soldier
// who knows where a king was buried with his sword. Each sends the school to one of the landmarks of the
// province. G.asks are those waiting; G.errands are the ones you have taken on.
// =====================================================================================================
const LANDMARKS = ['The great oak', 'A villa in its garden', 'The old arch', 'The wine press', 'The fallen colossus', 'An old battlefield', 'The bee garden', 'The mill', 'A wreck on the strand', 'The beacon', 'The bones of a whale', "The fishers' huts", 'The charcoal burners', "The hunters' lodge", 'A burnt village', 'The great quarry', 'The lime kiln', 'The unfinished columns', 'The watchtower', 'The hot spring', 'The eagle rock', 'The ring of stones', "The giant's table", 'The needle', 'The drowned temple', 'The causeway', 'The bog oak', 'The huts on stilts', 'The wolf stone', "The shepherds' fold", 'The gallows', 'The broken aqueduct', 'The great waterfall', 'The salt pans', 'The sacred grove', 'The white temple', 'The barrow of kings', 'The fort', 'The old arena', 'The ferry'];
// Where each landmark stands, as a place the school can walk to. The map paints them (province.js); without the map
// (the tests) each is given a spot of its own from its name. Where there is a page, only what the map gave is kept:
// asked before the map has been painted, the spots given from the names are an answer for now and are not kept, or the
// school would go on walking up to one landmark and finding itself at another (the lodge's spot by its name is a few
// paces from where the map puts the old arch). (landmarkGuess: that answer for now, given again until the map has its
// marks or a second has gone by and the map can be asked once more.)
let landmarkCache = null, landmarkGuess = null, landmarkTried = 0;
// The middle of the nearest tile to a spot that can be walked to from the town.
const reachNear = (L, x, y) => {
  const tx0 = clamp(Math.floor(x / 10), 2, WILD.TW - 3), ty0 = clamp(Math.floor(y / 10), 2, WILD.TH - 3);
  for (let r = 0; r <= 10; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const tx = tx0 + dx, ty = ty0 + dy;
    if (tx > 1 && ty > 1 && tx < WILD.TW - 2 && ty < WILD.TH - 2 && L.reach[ty * WILD.TW + tx]) return { x: tx * 10 + 5, y: ty * 10 + 5 };
  }
  return null;
};
// Where the school halts at a place the map has set down at x, y, r wide: before its door, or as near to that as can be
// walked to. (The map asks too, as it paints the place: with the sea at its door the school halts in the doorway, and
// whoever stands there is before the place and not behind it. See house in provLandSteps.)
const landmarkHalt = (L, x, y, r) => reachNear(L, x + r, y + 14);
function landmarkSpots() {
  if (landmarkCache) return landmarkCache;
  if (landmarkGuess && !(typeof prov !== 'undefined' && prov.marks) && Date.now() - landmarkTried < 1000) return landmarkGuess;
  const L = wildLand(), out = {}; let mapped = typeof document === 'undefined';
  const snap = (x, y) => reachNear(L, x, y);
  if (typeof provLand === 'function' && typeof prov !== 'undefined' && typeof document !== 'undefined') {
    try { if (!prov.marks) provLand(); for (const m of prov.marks || []) if (!m.dw) { const p = landmarkHalt(L, m.x, m.y, m.r); if (p) { out[m.name] = p; mapped = true; } } } catch (e) { /* no canvas: fall through */ }
  }
  LANDMARKS.forEach((n, i) => {
    if (out[n]) return;
    for (let t = 0; t < 4000; t++) { const p = snap(30 + wildHash(i, t, 991) * (WILD.W - 60), 30 + wildHash(t, i, 992) * (WILD.H - 60)); if (p && Math.hypot(p.x - WILD.TOWN.x, p.y - WILD.TOWN.y) > 160) { out[n] = p; break; } }
  });
  if (mapped) { landmarkCache = out; landmarkGuess = null; } else { landmarkGuess = out; landmarkTried = Date.now(); }
  return out;
}
const landmarkAt = name => landmarkSpots()[name] || null;
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

// ---------- unique pieces, each lying at one landmark until somebody is sent for it ----------
Object.assign(RELICS, {
  kingsblade: { quest: true, name: "The barrow-king's sword", slot: 'weapon', r: 5, note: 'Forty years in the dark and it took an edge at the first stroke of the stone. A further 1.5 on every blow.', add: z => { z.dmg += 1.5; } },
  tidemask:   { quest: true, name: "The drowned priest's mask", slot: 'head', r: 5, note: 'Bronze, green with the marsh, with no mouth. He is a further 20% harder to stun.', add: z => { z.stunRes += 0.2; } },
  wolfmantle: { quest: true, name: 'The wolf-stone mantle', slot: 'shoulders', r: 5, note: 'A grey pelt nobody remembers killing. He dodges 4% more and bleeds far less.', add: z => { z.dodge += 0.046; z.bleedRes += 0.25; } },
  colossus:   { quest: true, name: "The colossus's greaves", slot: 'legs', r: 6, note: 'Cast for a statue, not a man; they fit all the same. A further 1 off every blow, and he cannot be hamstrung.', add: z => { z.armor += 1; z.hamRes += 0.5; } },
  cutlass:    { quest: true, name: "The sea-captain's blade", slot: 'weapon', r: 4, note: 'Light, curved and quick in the hand. A further 1 on every blow, and he moves 4% faster.', add: z => { z.dmg += 1; z.speed += 0.04; } },
  oldhelm:    { quest: true, name: "The first champion's helm", slot: 'head', r: 6, note: 'The crest is gone; the dents are not. Critical hits against him are a further 14% less likely.', add: z => { z.critRes += 0.14; } },
  eaglecrest: { quest: true, name: 'The eagle-feather crest', slot: 'head', r: 4, note: 'Three feathers from the nest on the rock. He moves a further 6% faster.', add: z => { z.speed += 0.06; } },
  bracers:    { quest: true, name: "The quarry-master's bracers", slot: 'arms', r: 5, note: 'Iron bands made to turn a falling block. A further 6% block, and his sword arm cannot be numbed.', add: z => { z.block += 0.06; z.armRes += 0.4; } },
  bogiron:    { quest: true, name: 'The bog-iron cuirass', slot: 'chest', r: 5, note: 'Black, pitted, and harder than anything a smith has made since. Takes a further 1.3 off every blow.', add: z => { z.armor += 1.3; } },
  girdle:     { quest: true, name: 'The girdle of the grove', slot: 'chest', r: 4, note: 'Oak bark and silver wire, blessed over. He dodges 3% more and is 12% harder to stun.', add: z => { z.dodge += 0.036; z.stunRes += 0.12; } },
  gladius:    { quest: true, name: "A centurion's gladius", slot: 'weapon', r: 5, note: 'Given, not found: the fort does not forget. A further 1.2 on every blow.', add: z => { z.dmg += 1.2; } },
  vinestaff:  { quest: true, name: "The old doctore's greaves", slot: 'legs', r: 4, note: 'Worn by the man who trained the first school in this town. He moves a further 4% faster.', add: z => { z.speed += 0.04; } },
});

// ---------- who is waiting at the landmark ----------
// A quest is not a lair with another name. Whoever holds the place has a name, is a grade better than his country
// and has an edge of his own; and a great beast is half as strong again as its kind.
const QUEST_NAMES = {
  outlaw: ['Brennos Split-Lip', 'Tall Marcus', 'The Tanner', 'Cotta the Deserter', 'Red Ursus', 'One-Hand Varus', 'Gallio of the Marsh'],
  slaver: ['The Syrian', 'Milo the Rope', 'Old Scar-Back', 'Demos the Buyer'],
  champion: ['Aquila of Capua', 'Vintius the Thracian', 'Leontes, called the Lion', 'Iron Gallus', 'Corvus Twice-Crowned'],
  wolf: ['The old grey', 'Split-Ear', 'The black bitch'], boar: ['The great tusker', 'Old Ironside'], bear: ['The grey bear', 'Mother of the Fells', 'Scar-Shoulder'], lion: ['The man-eater', 'The pale lion', 'Old Yellow-Eye'],
};
function questBoss(tier, name, o) {
  const g = makeEnemy(WILD_BUDGET[tier - 1] + 5 + ((o && o.boost) || 0), clamp(tier, 0, 4), { cls: o && o.cls });
  g.name = name || pick(QUEST_NAMES.outlaw || ['Their leader']); g.outlaw = true; g.boss = true; g.gear = null;      // a quest taken before leaders had names still has one to fight
  for (const t of ((o && o.traits) || [])) if (TRAITS[t] && !g.traits.includes(t)) g.traits.push(t);
  g.morale = 90; g.hp = maxHp(g);
  return g;
}
function questBeast(kind, tier, name, mult) {
  const b = makeBeast(kind, WILD_BUDGET[tier - 1] * (mult || 1.5));
  b.name = name || pick(QUEST_NAMES.great || ['The great one']); b.boss = true; b.traits.push('ironhide'); b.hp = maxHp(b);
  return b;
}
const greatKind = tier => tier <= 1 ? 'boar' : tier === 2 ? 'boar' : tier === 3 ? 'bear' : 'lion';
const lesser = (kind, tier, n) => { const out = []; for (let i = 0; i < n; i++) out.push(makeBeast(kind, WILD_BUDGET[tier - 1] * 0.8)); return out; };
// How well it was done. Each returns [met, what is said].
const QUEST_GOALS = {
  swift: (q, res, secs) => [res.time <= secs, secs],
  clean: (q, res) => [res.down === 0, 0],
};

// ---------- who comes to the fountain ----------
const GIVERS = {
  shepherd:  { what: 'a shepherd', names: ['Old Tiro', 'Gaius the herd', 'Lame Marcus', 'Bodua'], tunic: '#8a6a4a', hair: '#8a8a8a', skin: '#c9966c' },
  widow:     { what: 'a widow', names: ['Aemilia', 'The widow Paulla', 'Old Fausta', 'Cornelia'], tunic: '#4a4a52', hair: '#3a2a1c', skin: '#d9a57c' },
  merchant:  { what: 'a merchant', names: ['Vibius the factor', 'Sextus Quarta', 'A Greek named Philon', 'Rufus the oil-seller'], tunic: '#3f7a5a', hair: '#2a1c14', skin: '#c9966c' },
  hunter:    { what: 'a hunter', names: ['Brocc', 'One-Ear', 'Vindex', 'The boar-man'], tunic: '#5a6a3a', hair: '#6a4a2a', skin: '#8a5a3a' },
  priest:    { what: 'a priest', names: ['The flamen Lucius', 'Brother Sabinus', 'The grey priest'], tunic: '#e8e2d2', hair: '#c9c2b2', skin: '#d9a57c' },
  veteran:   { what: 'an old soldier', names: ['Decimus, of the Ninth', 'Crooked Quintus', 'The standard-bearer', 'Old Varro'], tunic: '#a8261c', hair: '#b4bec8', skin: '#c9966c' },
  clerk:     { what: "the Magistrate's clerk", names: ['The clerk Hilarus', 'A man of the Magistrate', 'Scribe Nicias'], tunic: '#7a2a8a', hair: '#2a1c14', skin: '#e3b48f' },
  scholar:   { what: 'a scholar', names: ['Strabo the surveyor', 'A Greek with instruments', 'Master Pollio'], tunic: '#5a8a9a', hair: '#8a8a8a', skin: '#e3b48f' },
  physician: { what: 'a physician', names: ['Eudemos the Greek', 'The surgeon Kleon', 'Old Scribonius'], tunic: '#b8b0a0', hair: '#5a5a5a', skin: '#c9966c' },
  noble:     { what: 'a young noble', names: ['Young Flavius', 'The lady Sabina', 'Marcellus Minor'], tunic: '#c9a21e', hair: '#3a2a1c', skin: '#e3b48f' },
};

// ---------- what they ask ----------
// type: fight (go and beat something), fetch (find a thing), give (carry something there), rescue (a clue, then a fight).
const ERRANDS = {
  wolves: { type: 'fight', givers: ['shepherd'], marks: ["The shepherds' fold", 'The bee garden', 'The mill', 'The wine press', 'The great oak', 'The charcoal burners', "The hunters' lodge"], bg: 'forest',
    title: m => `Wolves at ${lower(m)}`, boss: 'wolf', next: 'wolfden', goal: { kind: 'clean', pay: 1.25, met: 'None of your men went down, so the shepherd pays extra.', miss: '' },
    foes: q => [questBeast('wolf', q.tier, q.boss, 1.35)].concat(lesser('wolf', q.tier, 2 + q.tier)),
    lead: q => `It is a big pack, led by one large wolf: <b>${q.boss}</b>.`,
    ask: q => `"Wolves come down to ${lower(q.mark)} every night. Last week they killed six of my sheep and my dog. Kill the pack and I will pay you ${q.pay} denarii."`,
    at: q => `You have reached ${lower(q.mark)}. The ground is torn up and there are bones in the grass. The wolves are here.`,
    won: q => `The pack is dead. ${q.mark} is safe again.`,
    twist: { title: 'Wolf cubs',
      text: q => `Behind the body of <b>${q.boss || 'the pack leader'}</b> your men find a den with four young cubs in it. You must decide what to do with them.`,
      opts: [
        { label: () => 'Sell them to the arena (coin)', run: q => { const n = coinFor(14, q.tier); G.denarii += n; return `You sell the cubs to the arena's beast-master for <b class="gold num">${n}</b> denarii.`; } },
        { label: () => 'Kill them too (more pay)', run: q => { q.owedPay = round5(q.owedPay * 1.1); return `You kill the cubs. ${q.giver.name} wanted every wolf dead, and raises the pay to <b class="num">${q.owedPay}</b> denarii.`; } },
        { label: () => 'Leave them alive (morale, Temple favour)', run: () => { favor('temple', 2); fieldParty().forEach(g => evMor(g, 3)); return 'You leave the cubs alive. Your men are glad of it: morale +3. The priests hold the wolf sacred to Mars, and approve: Temple favour +2.'; } },
      ] } },
  bandits: { type: 'fight', givers: ['merchant', 'clerk'], marks: ['The old arena', 'A burnt village', 'The gallows', 'The old arch', 'The unfinished columns', 'The broken aqueduct', 'The causeway'], bg: 'camp', fame: 1,
    title: m => `Robbers at ${lower(m)}`, boss: 'outlaw', next: 'paymaster', goal: { kind: 'swift', secs: q => 14 + q.tier * 1.5, loot: true, met: 'You beat them before any could run, so their plunder is still in the camp.', miss: 'Two of them escaped with the best of the plunder.' },
    foes: q => [questBoss(q.tier, q.boss, { traits: ['brute'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 2))),
    lead: q => `Their leader is <b>${q.boss}</b>, and he is much stronger than the rest. Win quickly, or some of them will run off with the plunder.`,
    ask: q => `"Robbers have taken three of my carts this month, and one of my drivers never came home. They are camped at ${lower(q.mark)}. Drive them out and I will pay ${q.pay} denarii. Keep my name out of it."`,
    at: q => `You have reached ${lower(q.mark)}. The robbers are sitting round a fire, and they grab their weapons when they see you.`,
    won: q => `The robbers are beaten. The road past ${lower(q.mark)} is safe again.`,
    twist: { title: 'Stolen goods',
      text: q => `In the robbers' camp you find three cartloads of stolen oil, cloth and tableware. Most of it still carries the seals of merchants from the town. Nobody but you knows it is here.`,
      opts: [
        { label: () => 'Return it to the merchants (Guild favour, fame)', run: q => { favor('guild', 5); q.owedFame += 2; return 'You load it on the robbers\' mules and take it back to its owners. The Guild is grateful: favour +5, and extra fame when you are paid.'; } },
        { label: () => 'Sell it quietly (coin, some risk)', run: q => { const n = coinFor(32, q.tier); G.denarii += n; if (chance(0.35)) { favor('guild', -4); return `You sell it at a farm for <b class="gold num">${n}</b> denarii. But somebody there recognised the seals and told the Guild: favour -4.`; } return `You sell it at a farm for <b class="gold num">${n}</b> denarii, and nobody asks where it came from.`; } },
        { label: () => 'Let your men keep it (morale)', run: () => { fieldParty().forEach(g => evMor(g, 10)); return 'Your men share out the cloth and the jars between them. Morale +10 for every man with you.'; } },
      ] } },
  beastking: { type: 'fight', givers: ['hunter'], marks: ['The eagle rock', 'The hot spring', 'The great waterfall', 'The wolf stone', "The giant's table"], bg: 'rock', fame: 3, pay: 1.3,
    title: m => `The beast of ${lower(m)}`, boss: 'great', trophy: true,
    foes: q => [questBeast(greatKind(q.tier), q.tier, q.boss, 1.7)].concat(q.tier >= 3 ? lesser(greatKind(q.tier), q.tier, q.tier - 2) : []),
    lead: q => `The hunters call it <b>${q.boss}</b>. It is far bigger and stronger than a normal animal of its kind.`,
    ask: q => `"There is a beast living at ${lower(q.mark)}. It killed my brother and both his dogs. I have hunted here for thirty years, and I am afraid to go back. Kill it and bring me its hide. I will pay ${q.pay} denarii, and every hunter in the province will hear what you did."`,
    at: q => `You have reached ${lower(q.mark)}. A very large animal lives here. It has killed men before, and it is not afraid of you.`,
    won: q => `The beast is dead. It takes four men to carry its hide, and the hunters will talk about this for years.` },
  champion: { type: 'fight', givers: ['noble'], marks: ['The ring of stones', 'The old arena', 'The needle'], bg: 'ruin', fame: 5, pay: 0.8,
    title: m => `A challenge at ${lower(m)}`, boss: 'champion', goal: { kind: 'clean', fame: 4, met: 'None of your men went down in front of the crowd. That earns you extra fame.', miss: '' },
    foes: q => [questBoss(q.tier, q.boss, { boost: 4, traits: ['duelist', 'quickhands', 'ironwill'] })].concat(wildMen(q.tier, 2, 2)),
    lead: q => `He is called <b>${q.boss}</b>, and two of his followers fight beside him. A crowd is watching: win without one of your men going down, and you earn extra fame.`,
    ask: q => `"A swordsman has set himself up at ${lower(q.mark)} with his followers. He claims to be the best fighter in the province, and he has insulted my family. Beat him in front of a crowd and I will pay ${q.pay} denarii."`,
    at: q => `You have reached ${lower(q.mark)}. The swordsman and his followers are armed and waiting, and a crowd from the nearby farms has come to watch. He greets you with respect. He is a good fighter.`,
    won: q => `You have beaten him in front of the crowd, and everyone there will tell the story.`,
    twist: { alive: true, title: 'He asks to join you',
      text: q => `<b>${q.boss || 'Their leader'}</b> sits beaten, with his head bandaged. He says only one other man has ever beaten him. He would rather fight for your school than against it.`,
      opts: [
        { label: () => 'Take him into your school (half pay)', ok: () => G.roster.length < capacity(), run: q => {
          const g = makeGladiator(WILD_RECRUIT[q.tier - 1] + 6); if (q.boss) g.name = q.boss; g.morale = 70; g.injury = 3; welcome(g); G.roster.push(g);
          addStory(g, `Called himself the best blade in the province, at ${lower(q.mark)}, until this house taught him otherwise.`);
          q.owedPay = round5(q.owedPay * 0.5);
          return `${g.name} swears the oath and joins your school. He needs three weeks to heal. ${q.giver.name} paid to see him shamed, not hired, and will pay only half.`; } },
        { label: () => 'Send him away in disgrace (fame)', run: q => { q.owedFame += 2; return `You break his sword and march him out past the crowd. That is what ${q.giver.name} paid for: extra fame when you are paid.`; } },
        { label: () => 'Let him go with honour (fame, morale, less pay)', run: q => { fieldParty().forEach(g => evMor(g, 5)); G.fame += 2; q.owedPay = round5(q.owedPay * 0.8); return `You hand back his sword and let him go. The crowd and your men like it: fame +2, morale +5. ${q.giver.name} wanted him shamed, and will pay less.`; } },
      ] } },
  heirloom: { type: 'fetch', givers: ['widow'], marks: ['The hot spring', 'A villa in its garden', 'The wine press', 'The salt pans', 'The bones of a whale', 'The great oak'], pay: 0.8,
    title: m => `Lost at ${lower(m)}`, thing: "her husband's ring",
    ask: q => `"My husband lost his ring at ${lower(q.mark)} the summer before he died. I am too old to go and look for it. Find it and bring it back to me, and I will pay ${q.pay} denarii."`,
    at: q => `You have reached ${lower(q.mark)}. The ring was lost somewhere here. Searching properly will take the whole week.`,
    won: q => `You find the ring. It is plain iron and worth nothing, but it is the one she wants.` },
  ledger: { type: 'fetch', guard: true, givers: ['merchant', 'clerk'], marks: ['The lime kiln', 'The great quarry', 'The mill', "The fishers' huts", 'The salt pans'], pay: 1.1,
    title: m => `The strongbox at ${lower(m)}`, thing: 'the strongbox',
    ask: q => `"My agent at ${lower(q.mark)} has died, and his strongbox is missing. It holds a year of my accounts. Find it and bring it back before anybody reads them. I will pay ${q.pay} denarii."`,
    at: q => `You have reached ${lower(q.mark)}. Someone has already searched the agent's hut, and they may still be close by.`,
    won: q => `You find the strongbox, hidden under the hearthstone.`,
    twist: { title: 'The box is open',
      text: q => `Whoever searched the hut broke the lock, but the tablets are still inside. Your steward reads them: ${q.giver.name} keeps two sets of accounts, and the Guild has only ever been shown one. ${q.giver.name} is expecting the box back unread.`,
      opts: [
        { label: () => 'Shut it and say nothing (more pay)', run: q => { q.owedPay = round5(q.owedPay * 1.15); workMove(3); return `You tie the box shut and bring it back unread. ${q.giver.name} is pleased, and raises the pay to <b class="num">${q.owedPay}</b> denarii. Your name as a school that can be trusted with paid work goes up.`; } },
        { label: () => 'Demand money to keep quiet (much more pay, fame -2)', run: q => { q.owedPay = round5(q.owedPay * 1.7); G.fame = Math.max(0, G.fame - 2); workMove(-4); return `You send word that you have read the tablets. ${q.giver.name} agrees to pay <b class="num">${q.owedPay}</b> denarii for your silence. But word of it gets round: fame -2, and people are less willing to trust you with paid work.`; } },
        { label: () => 'Give the tablets to the Guild (Guild favour, half pay)', run: q => { G.owed = owed().filter(o => o !== q); favor('guild', 9); const n = round5(q.owedPay * 0.5); G.denarii += n; return `You hand the tablets to the Guild, and its officers send for ${q.giver.name}. You will get nothing from ${q.giver.name} now, but the Guild rewards you: favour +9, and <b class="gold num">${n}</b> denarii.`; } },
      ] } },
  supplies: { type: 'give', ambush: true, givers: ['clerk', 'veteran'], marks: ['The watchtower', 'The beacon', 'The fort', 'The ferry', 'The huts on stilts', 'The charcoal burners'], favor: ['magistrate', 4],
    title: m => `Supplies for ${lower(m)}`,
    ask: q => `"The soldiers at ${lower(q.mark)} have had no pay and no supplies since the roads became unsafe. The last two cart drivers were robbed. Nobody would dare to rob your school. Carry it to them and I will pay ${q.pay} denarii, and the Magistrate will hear of it."`,
    at: q => `You have reached ${lower(q.mark)}. The soldiers saw you coming, and they are glad to see you.`,
    won: q => `The soldiers count their pay and sign for it. They have wine tonight for the first time in a month.`,
    twist: { title: 'An offer from the soldiers',
      text: q => `With the pay handed over, the officer at ${lower(q.mark)} makes your men an offer. They can spend a week training against his soldiers, who fight in a line. Or they can sit down and drink with them.`,
      opts: [
        { label: () => 'Train with the soldiers (experience, costs a week)', run: () => { aDay(); fieldParty().forEach(g => { g.xp += 2; g.fatigue = clamp(g.fatigue + 12, 0, 100); }); return 'Your men spend the week fighting against a shield wall. Every man with you gains experience, and is more tired for it. A week passes.'; } },
        { label: () => 'Drink with them (morale, rest)', run: () => { fieldParty().forEach(g => { evMor(g, 8); g.fatigue = clamp(g.fatigue - 8, 0, 100); }); return 'Your men spend the evening drinking and singing with the soldiers. Morale +8, and they are less tired.'; } },
        { label: () => 'Thank him and leave', run: () => 'You thank him and march on.' },
      ] } },
  offering: { type: 'give', cost: 40, givers: ['priest'], marks: ['The sacred grove', 'The white temple', 'The needle', 'The ring of stones'], favor: ['temple', 6], pay: 0.5,
    title: m => `An offering at ${lower(m)}`,
    ask: q => `"Years ago, in a plague, this town promised an offering at ${lower(q.mark)} and never made it. I am too old to travel. Carry the offering there for me, and add a gift of your own. I will pay ${q.pay} denarii, and the Temple will be grateful."`,
    at: q => `You have reached ${lower(q.mark)}. It is very quiet. You have the priest's offering with you, and by custom you add something of your own.`,
    won: q => `The offering is made. Your men mocked this errand on the way here, but they are quiet on the way back.`,
    after: (q, lines) => { fieldParty().forEach(g => { g.morale = clamp(g.morale + 10, 0, 100); }); lines.push('Every man with you is in better spirits: morale +10.'); } },
  survey: { type: 'give', day: true, givers: ['scholar'], marks: ['The great quarry', 'The broken aqueduct', 'The unfinished columns', 'The salt pans', 'The causeway', 'The fallen colossus'], pay: 0.9,
    title: m => `A survey of ${lower(m)}`,
    ask: q => `"The governor wants ${lower(q.mark)} measured and mapped. It is dangerous country, and I will not send my assistant there without guards. Take him with you. He needs one week there. I will pay ${q.pay} denarii."`,
    at: q => `You have reached ${lower(q.mark)}. The surveyor's assistant unpacks his measuring tools. He needs the whole week.`,
    won: q => `The assistant finishes his measurements. From here your men have had a good look at the country too.`,
    after: (q, lines) => { const before = Object.keys(wildMap().seen).length; for (let dy = -260; dy <= 260; dy += 60) for (let dx = -260; dx <= 260; dx += 60) if (Math.hypot(dx, dy) <= 260) wildReveal(q.x + dx, q.y + dy); const n = Object.keys(wildMap().seen).length - before; if (n) lines.push(`<span class="gold">${n} new place${n === 1 ? '' : 's'} on your map.</span>`); } },
  rescue: { type: 'rescue', givers: ['widow', 'shepherd', 'merchant'], marks: ["The fishers' huts", 'A burnt village', 'The ferry', "The shepherds' fold", 'The mill'], marks2: ['An old battlefield', 'The bog oak', 'The gallows', 'The causeway', 'The drowned temple', 'The old arena'], bg: 'camp', favor: ['guild', 4], fame: 3, pay: 1.4,
    title: m => `Taken near ${lower(m)}`, boss: 'slaver', next: 'slavemart', goal: { kind: 'swift', secs: q => 16 + q.tier * 1.5, pay: 1, missPay: 0.7, met: 'You reached the captives before the slavers could harm them. All of them go home alive.', miss: 'The slavers killed two of the captives before you could reach them.' },
    foes: q => [questBoss(q.tier, q.boss, { cls: CLASSES.retiarius ? 'retiarius' : undefined, traits: ['opener'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 1))),
    lead: q => `Their leader is <b>${q.boss}</b>. Win quickly: if the fight drags on, he will start killing the captives.`,
    ask: q => `"My son went to ${lower(q.mark)} nine days ago with a cart. The cart was found, but he was not. Somebody there must have seen who took him. Find him and bring him home. I have ${q.pay} denarii, and I will find more."`,
    at: q => `You have reached ${lower(q.mark)}. At first nobody will talk. Then an old woman tells you what she saw.`,
    clue: q => `"Slavers took him. There were six or eight of them, with a line of prisoners tied at the neck. They went towards ${lower(q.mark2)}, and they were not hurrying."`,
    at2: q => `You have found the slavers. They are camped at ${lower(q.mark2)}, with their prisoners tied in a line beside the fire.`,
    won: q => `The boy is among the prisoners, thin but unhurt. You free him and eleven others, and they will all tell people which school saved them.`,
    twist: { alive: true, title: 'The slaver is alive',
      text: q => `<b>${q.boss || 'Their leader'}</b> has been dragged out of his tent alive. He says he has silver buried nearby, and that only he can find it. The people he held prisoner are standing round him, and they want him dead.`,
      opts: [
        { label: () => 'Hand him to the Magistrate (coin, Magistrate favour)', run: () => { favor('magistrate', 6); G.denarii += 40; return 'You take him to town as a prisoner. The Magistrate pays 40 denarii for him and has him executed. Magistrate favour +6.'; } },
        { label: () => 'Let the prisoners deal with him (fame, morale)', run: q => { q.owedFame += 3; fieldParty().forEach(g => evMor(g, 4)); return 'You look away, and the people he held prisoner kill him. They will tell the story in every village: extra fame when you are paid, and morale +4.'; } },
        { label: () => 'Make him show you the silver (coin, less fame, morale -5)', run: q => { const n = coinFor(45, q.tier); G.denarii += n; q.owedFame = Math.max(0, q.owedFame - 2); fieldParty().forEach(g => evMor(g, -5)); return `He leads you to the silver: <b class="gold num">${n}</b> denarii. In return you let him go free. The people you rescued are disgusted, and so are your men: less fame when you are paid, and morale -5.`; } },
      ] } },
  // ---- more that is asked at the fountain ----
  pilgrims: { type: 'give', ambush: true, verb: 'Bring them to the door', ambWon: 'The robbers expected old women with purses. They met a school of gladiators instead.', givers: ['priest', 'widow'], marks: ['The white temple', 'The sacred grove', 'The ring of stones', 'The drowned temple'], favor: ['temple', 5], pay: 0.8,
    title: m => `Pilgrims for ${lower(m)}`,
    ask: q => `"Nine of us have promised to pray at ${lower(q.mark)} before the season ends, and the youngest of us is sixty. The last group that went was robbed on the road. Walk with us and guard us. We have collected ${q.pay} denarii to pay you, and the Temple will be grateful."`,
    at: q => `You have reached ${lower(q.mark)}. The pilgrims sang the whole way, and by now your men are singing with them.`,
    won: q => `The pilgrims go in to pray. One of them gives every fighter a small clay charm as thanks.`,
    after: (q, lines) => { fieldParty().forEach(g => evMor(g, 6)); lines.push('Your men are in better spirits for it: morale +6.'); } },
  simples: { type: 'fetch', givers: ['physician'], marks: ['The hot spring', 'The sacred grove', 'The bog oak', 'The bee garden', 'The great waterfall'], pay: 0.7, thing: 'the root',
    title: m => `A root that grows at ${lower(m)}`,
    ask: q => `"A healing root grows at ${lower(q.mark)}, and nowhere else near here. Boiled, it cures a wound fever in one night. I have none left, and the country is too dangerous for me to go myself. Bring me a sackful and I will pay ${q.pay} denarii. I will treat your own men with it first."`,
    at: q => `You have reached ${lower(q.mark)}. The physician drew you a picture of the plant: grey, with toothed leaves, growing close to the ground. It will take some finding.`,
    won: q => `You fill a sack with the root.`,
    after: (q, lines) => {
      const sick = G.roster.filter(g => g.injury > 0); sick.forEach(g => { g.injury = Math.max(0, g.injury - 2); });
      fieldParty().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.25); });
      lines.push(`<span class="gold">The physician boils some of the root for your men, and it works${sick.length ? `: ${namesOf(sick)} will recover two weeks sooner` : ''}. Every man with you gets back some health.</span>`); } },
  burial: { type: 'give', day: true, givers: ['veteran', 'priest'], marks: ['An old battlefield', 'The gallows', 'A burnt village', 'The causeway'], favor: ['temple', 4], fame: 1, pay: 0.7,
    title: m => `The unburied at ${lower(m)}`,
    ask: q => `"Dead men are lying unburied at ${lower(q.mark)}. I knew some of them, and I have dreamed of them every night this month. I am too old to dig. Go there and bury them properly. I can pay ${q.pay} denarii, which is all I have."`,
    at: q => `You have reached ${lower(q.mark)}. The bodies are easy to find.`,
    won: q => `By evening the dead are buried, each with a coin for the ferryman, and wine has been poured on the grave.`,
    after: (q, lines) => { fieldParty().forEach(g => evMor(g, 4)); lines.push('Your men feel better for having done it: morale +4.'); learn('gravewise', 0.3, lines); } },
  strayed: { type: 'rescue', givers: ['veteran'], marks: ['The fort', 'The watchtower', 'The ferry', 'The charcoal burners'], marks2: ['The old arena', 'The gallows', 'A burnt village', 'The unfinished columns', 'The broken aqueduct'], bg: 'camp', favor: ['magistrate', 3], fame: 2, pay: 1.2,
    title: m => `A boy gone from ${lower(m)}`, boss: 'outlaw', goal: { kind: 'clean', pay: 1.2, met: 'None of your men went down, and the boy was not hurt in the fight. The old soldier pays extra.', miss: '' },
    foes: q => [questBoss(q.tier, q.boss, { traits: ['killer'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 2))),
    lead: q => `The leader of the band is <b>${q.boss}</b>. He takes in runaway boys like this one, and gets them killed.`,
    ask: q => `"My sister's boy joined the army at sixteen, and deserted from ${lower(q.mark)} within the year. If the Magistrate's men catch him, he will be executed. Find out who he left with and bring him to me, not to them. I will pay ${q.pay} denarii, and I will owe you a favour."`,
    at: q => `You have reached ${lower(q.mark)}. Nobody admits to having seen a deserter, except a girl carrying water.`,
    clue: q => `"He left with the men who drink at the back. They told him there was easy money to be made at ${lower(q.mark2)}. He did not look as if he believed them."`,
    at2: q => `You have found them at ${lower(q.mark2)}: a band of outlaws round a fire. The boy is with them, still in his soldier's tunic, holding a spear he plainly does not know how to use.`,
    won: q => `The boy throws down his spear before anyone reaches him. You take him home hidden in the middle of your column.` },
};
// What comes after. These are never offered cold: only by somebody whose first errand you have done and come home from.
Object.assign(ERRANDS, {
  wolfden: { chain: true, type: 'fight', givers: ['shepherd'], marks: ['The eagle rock', "The giant's table", 'The wolf stone', 'The great waterfall', 'The hot spring'], bg: 'rock', fame: 4, pay: 1.5, boss: 'great', trophy: true, harder: 1,
    title: m => `What drove them down, at ${lower(m)}`, foes: q => [questBeast(greatKind(q.tier), q.tier, q.boss, 1.8)].concat(lesser('wolf', q.tier, 2)),
    ask: q => `"You killed the wolves, and I am grateful. But wolves do not come down to a sheepfold in summer unless something has driven them off their own ground. My grandfather used to talk about a creature at ${lower(q.mark)}. Kill it and I will pay ${q.pay} denarii. I have sold my wool early to raise the money."`,
    at: q => `You have reached ${lower(q.mark)}. Something here frightened the wolves away.`, lead: q => `The shepherd's grandfather was right. The creature is <b>${q.boss}</b>, and it has two wolves with it.`,
    won: q => `The creature is dead. It is the biggest any of your men has seen, and nothing will come down from the hills this year.` },
  paymaster: { chain: true, type: 'fight', givers: ['merchant', 'clerk'], marks: ['The old arch', 'A villa in its garden', 'The wine press', 'The mill', 'The lime kiln'], bg: 'camp', fame: 3, pay: 1.4, boss: 'outlaw', favor: ['magistrate', 6], harder: 1,
    title: m => `The man who paid them, at ${lower(m)}`, foes: q => [questBoss(q.tier, q.boss, { boost: 3, traits: ['duelist', 'ironwill'] })].concat(wildMen(q.tier, Math.max(2, wildCount(q.tier) - 1), 2)),
    ask: q => `"The robbers' leader was carrying a letter. Somebody at ${lower(q.mark)} was telling them which carts to rob, and taking a third of the plunder. I cannot accuse him to the Magistrate without the man himself. Capture him and I will pay ${q.pay} denarii."`,
    at: q => `You have reached ${lower(q.mark)}. It looks like a respectable house, but there are far too many armed men inside.`, lead: q => `The man you want has hired a captain to guard him: <b>${q.boss}</b>, a former soldier.`,
    won: q => `You capture him alive, along with his account books. The Magistrate will want to read them.` },
  slavemart: { chain: true, type: 'fight', givers: ['widow', 'shepherd', 'merchant'], marks: ['The ferry', 'The salt pans', 'A wreck on the strand', 'The beacon', 'The huts on stilts'], bg: 'camp', fame: 4, pay: 1.2, boss: 'slaver', favor: ['guild', 6], recruit: true, harder: 1,
    title: m => `Where they are sold, at ${lower(m)}`, foes: q => [questBoss(q.tier, q.boss, { boost: 4, traits: ['brute', 'ironhide'] })].concat(wildMen(q.tier, wildCount(q.tier), 2)),
    ask: q => `"My boy says other prisoners were taken before him, and were gone by the time you came. They were sent on to ${lower(q.mark)}, where a ship comes to collect them. He cannot sleep for thinking about them. Free them. I have ${q.pay} denarii left, and it is yours."`,
    at: q => `You have reached ${lower(q.mark)}. There is a pen full of prisoners, and a ship's boat on the shore. The slavers are loading them tonight.`, lead: q => `The slave buyer is here in person: <b>${q.boss}</b>, with his crew.`,
    won: q => `You break open the pen and free thirty people. The slavers' boat is burned on the beach.` },
  buried: { chain: true, type: 'fetch', givers: ['widow'], marks: ['The needle', "The giant's table", 'The old arch', 'The ring of stones', 'The great oak'], fame: 2, pay: 2.2, hard: true,
    title: m => `What he buried at ${lower(m)}`, thing: 'what he buried',
    ask: q => `"There is writing inside the ring. It says: <i>under the north side of ${lower(q.mark)}, a hand deep</i>. My husband was a soldier for twenty years, and I never saw any of his pay. I think he buried it there. Dig it up and half is yours: I reckon your share at ${q.pay} denarii."`,
    at: q => `You have reached ${lower(q.mark)}. The ring says to dig a hand deep on the north side, but forty years have passed and the ground has changed.`,
    won: q => `You dig up a soldier's belt, rotted through. Inside it is twenty years of pay, in silver.` },
  siege: { chain: true, type: 'fight', givers: ['clerk', 'veteran'], marks: ['The fort', 'The watchtower', 'The beacon'], bg: 'camp', fame: 5, pay: 1.1, boss: 'outlaw', relic: 'gladius', favor: ['magistrate', 5], harder: 1,
    title: m => `The siege of ${lower(m)}`, foes: q => [questBoss(q.tier, q.boss, { boost: 4, traits: ['ironhide', 'finisher'] })].concat(wildMen(q.tier, wildCount(q.tier), 3)),
    ask: q => `"The pay you carried has caused trouble. Word spread that there was money at ${lower(q.mark)}, and a band of deserters has surrounded it. Eight soldiers are trapped inside. Your school is the nearest help the Magistrate has. Drive the deserters off and I will pay ${q.pay} denarii, and the centurion will be grateful."`,
    at: q => `You have reached ${lower(q.mark)}. The deserters are camped all round it, and they are building a battering ram.`, lead: q => `They are trained soldiers who deserted. Their leader is <b>${q.boss}</b>.`,
    won: q => `The deserters run, and the soldiers open the gate. The centurion gives you his own sword as thanks.` },
});
ERRANDS.heirloom.next = 'buried'; ERRANDS.supplies.next = 'siege';

// A unique piece at a landmark: [relic, landmark, how it is won, the old soldier's tale, what is found there].
const RELIC_QUESTS = [
  ['kingsblade', 'The barrow of kings', 'men', 'The local tribes guard that burial mound, and will fight to keep it shut.', 'In the last chamber, on the knees of what was once a king', 'The barrow-warden'],
  ['tidemask', 'The drowned temple', 'beasts', 'Something lives in that marsh. People used to feed it, and it is still there.', 'Under the altar, in a foot of black water', 'The fed thing'],
  ['wolfmantle', 'The wolf stone', 'beasts', 'A wolf pack lives at that stone, and always has.', 'Folded in a hollow under the stone, dry as the day it was put there', 'The white wolf'],
  ['colossus', 'The fallen colossus', 'fetch', 'Nobody guards it, because nobody has thought to look inside the leg.', 'Inside the hollow bronze of the left shin'],
  ['cutlass', 'A wreck on the strand', 'men', 'Wreckers work that shore, and they think the wreck belongs to them.', "In the captain's locker, still shut", "The wreckers' captain"],
  ['oldhelm', 'The old arena', 'men', 'Fighters who call themselves his heirs train there. You will have to beat them first.', 'On a peg in the cell under the east gate', 'The best of his heirs'],
  ['eaglecrest', 'The eagle rock', 'fetch', 'It is a hard climb, and the eagles attack anyone who comes near.', 'In the nest itself, among the bones'],
  ['bracers', 'The great quarry', 'fetch', 'The old workings are flooded, and not safe.', 'On a skeleton pinned under a block in the lowest gallery'],
  ['bogiron', 'The bog oak', 'beasts', 'Some animal has its den in the roots of that tree.', 'Sunk in the peat between the roots', 'What lies in the roots'],
  ['girdle', 'The sacred grove', 'fetch', 'The priestess there will hand it over only to someone she thinks worthy.', 'From the hands of the priestess'],
  ['vinestaff', 'The great oak', 'fetch', 'He buried them under the tree himself, the day he was freed.', 'A hand deep, wrapped in oilcloth'],
];
RELIC_QUESTS.forEach(([k, mark, how, tale, where, keeper]) => {
  const R = RELICS[k];
  ERRANDS['relic_' + k] = { type: how === 'fetch' ? 'fetch' : 'fight', relic: k, givers: ['veteran', 'scholar'], marks: [mark], bg: how === 'beasts' ? 'forest' : 'ruin', fame: 4, pay: 0.4, thing: lower(R.name), hard: how === 'fetch',
    title: () => R.name, keeper: keeper || null,
    foes: q => how === 'beasts' ? [questBeast(k === 'wolfmantle' ? 'wolf' : greatKind(Math.max(3, q.tier)), q.tier, keeper, 1.6)].concat(lesser(k === 'wolfmantle' ? 'wolf' : 'boar', q.tier, 1 + Math.floor(q.tier / 2))) : [questBoss(q.tier, keeper, { boost: 3, traits: ['ironhide', 'finisher'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 1), 2)),
    lead: q => keeper ? `It is guarded by <b>${keeper}</b>.` : '',
    ask: q => `"I will tell you this for free, because I am too old to use it myself. <b>${R.name}</b> is at ${lower(mark)}. ${tale} Send your men, and whatever you find there is yours. ${q.pay ? 'All I ask is that you come back and tell me how it went, and I will pay you ' + q.pay + ' denarii for the story' : 'I ask nothing for it'}."`,
    at: q => `You have reached ${lower(mark)}. ${tale}`,
    won: q => `${where}: <b>${R.name}</b>.` };
});

const asksNow = () => G.asks || (G.asks = []);
const errands = () => G.errands || (G.errands = []);
const errandById = id => errands().find(q => q.id === id) || null;
const errandOf = sid => errandById(+String(sid).slice(1));
const errandSites = () => errands().map(q => {
  const T = ERRANDS[q.tpl], second = T.type === 'rescue' && q.step === 1;
  return { id: 'e' + q.id, kind: 'errand_' + (T.type === 'rescue' ? (second ? 'fight' : 'clue') : T.type), x: second ? q.x2 : q.x, y: second ? q.y2 : q.y, tier: q.tier, name: T.title(second ? q.mark2 : q.mark), fixed: true, errand: q.id };
}).concat(journeySites()).concat(taleSites());      // and the landmarks where your own men's journeys end, and where a story of the place stands
// How strong the school is, for the purpose of who comes asking: its best company as the men stand this week, at home or away.
const schoolMight = () => Math.round(G.roster.slice().sort((a, b) => power(b) - power(a)).slice(0, WILD.PARTY).reduce((n, g) => n + power(g), 0));
// What a piece of work would set against it: the strength of whoever is waiting at the end of it; or, where nobody is, of
// the kind of company that keeps the roads in that country.
const tierMight = t => Math.round(WILD_BUDGET[t - 1] * Math.max(2, wildCount(t) - 2));
const errandMight = q => { const T = ERRANDS[q.tpl]; return T.foes ? strength(T.foes(q)) : tierMight(q.tier); };
// The worst country the school could go into and expect to hold its own.
const fitTier = mine => { let t = 1; for (let k = 2; k <= 5; k++) if (tierMight(k) <= mine * SUIT_HARD) t = k; return t; };
// Work suits a school when what waits there is no stronger than "an even thing" (see sizeUp), and not so weak that it
// is no work at all; nothing is too slight for a school that has outgrown the worst there is.
const SUIT_HARD = 1.05, SUIT_EASY = 0.4;
const errandSuits = (need, tier, mine) => need <= mine * SUIT_HARD && (need >= mine * SUIT_EASY || tier >= 5 || tier >= fitTier(mine));
// A new matter for the fountain. Nobody brings a school work that is beyond it or beneath it: each is weighed against
// the school's strength, and only one that suits is brought (its weight is kept on it, as q.need). Null if nothing suits
// this week. A matter asked for by name (the next part of something begun, or one made for an event) always comes.
function errandNew(only, giver) {
  const mine = schoolMight(), want = clamp(fitTier(mine) - (chance(0.3) ? 1 : 0), 1, 5), taken = asksNow().concat(errands()).map(q => q.tpl), M = wildMap();
  const keys = Object.keys(ERRANDS).filter(k => (only ? k === only : !ERRANDS[k].chain && !ERRANDS[k].own) && !taken.includes(k) && !(ERRANDS[k].relic && (M.relics.includes(ERRANDS[k].relic) || G.armoury.some(it => it.relic === ERRANDS[k].relic))));
  // the unique pieces are spoken of less often than ordinary work, and only once the school can get there
  const pool = keys.filter(k => !ERRANDS[k].relic || only || (chance(0.3) && (landmarkAt(ERRANDS[k].marks[0]) ? wildTier(landmarkAt(ERRANDS[k].marks[0]).x, landmarkAt(ERRANDS[k].marks[0]).y) : 9) <= tier() + 3));
  if (!pool.length) return null;
  const make = (tpl, spot) => {
    const T = ERRANDS[tpl], kind = giver ? giver.kind : pick(T.givers), Gv = GIVERS[kind], t = spot.t;
    // a quest is paid by its country, and by what work pays a school of this standing (WORK_BASE)
    const q = { id: ++G.nextId, tpl, mark: spot.m, x: spot.p.x, y: spot.p.y, tier: t, giver: giver ? { kind: giver.kind, name: giver.name } : { kind, name: pick(Gv.names) }, step: 0,
      boss: T.keeper || (T.boss ? (L => { const free = L.filter(n => !G.roster.some(g => g.name === n)); return pick(free.length ? free : L); })(QUEST_NAMES[T.boss === 'great' ? greatKind(t) : T.boss]) : null),      // never the name of a man who has since sworn to you
      pay: round5(((80 + 60 * t) * rand(0.9, 1.2) + WORK_BASE[tier()]) * (T.pay || 1)), fame: t + (T.fame || 0), leaves: G.day + 3, days: 10 + t * 3, relic: T.relic || null };
    if (T.type === 'rescue') { const s2 = T.marks2.map(m => ({ m, p: landmarkAt(m) })).filter(o => o.p && o.m !== q.mark); if (!s2.length) return null; const o = pick(s2); q.mark2 = o.m; q.x2 = o.p.x; q.y2 = o.p.y; q.tier = clamp(Math.max(t, wildTier(o.p.x, o.p.y) - 1), 1, 5); }
    q.need = errandMight(q);
    return q;
  };
  // each kind of work in turn, in no order; and for each, the places it could be at, those of about the right weight first
  const order = pool.slice(); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let spare = null;
  for (const tpl of order) {
    const T = ERRANDS[tpl], aim = clamp(want + (T.harder || 0), 1, 5);
    const spots = T.marks.map(m => ({ m, p: landmarkAt(m) })).filter(o => o.p).map(o => Object.assign(o, { t: wildTier(o.p.x, o.p.y), r: Math.random() })).sort((a, b) => Math.abs(a.t - aim) - Math.abs(b.t - aim) || a.r - b.r);
    for (const spot of spots.slice(0, 6)) {
      const q = make(tpl, spot); if (!q) continue;
      if (errandSuits(q.need, q.tier, mine)) return q;
      if (!spare) spare = q;
    }
  }
  return only ? spare : null;
}
// Each morning: those who have waited three days go home, and now and then somebody new is at the fountain.
function rollAsks(force) {
  const A = asksNow();
  G.asks = A.filter(q => q.leaves >= G.day);
  for (const q of errands().slice()) if (q.until < G.day) { G.errands = errands().filter(e => e !== q); delete wildMap().marks['e' + q.id]; G.fame = Math.max(0, G.fame - 1); log(`${q.giver.name} waited ${q.days} weeks for word of ${lower(ERRANDS[q.tpl].title(q.mark))}, and has gone elsewhere. It is talked of.`, 'bad'); }
  for (const q of owed().slice()) if (G.day - q.done > 30) { G.owed = owed().filter(o => o !== q); const n = round5(q.owedPay * 0.8); G.denarii += n; G.fame += q.owedFame; log(`${q.giver.name} could wait no longer, and left ${n} denarii with your steward.`, 'gold'); }
  if (!force && (!gateOpen() || G.asks.length >= 2 || !chance(0.4))) return null;
  const q = errandNew(typeof force === 'string' ? force : null);
  if (!q) return null;
  G.asks.push(q);
  log(`${q.giver.name}, ${GIVERS[q.giver.kind].what}, is waiting by the fountain in the square and asking for you.`, 'gold');
  return q;
}
function errandTake(id) {
  const q = asksNow().find(a => a.id === id);
  if (!q || errands().length >= 3) return null;
  G.asks = asksNow().filter(a => a !== q);
  q.until = G.day + q.days; q.taken = G.day;
  errands().push(q);
  wildMark('e' + q.id, 'quest');
  return q;
}
// Done, out there. What was found is yours at once; the pay is at the fountain, with whoever asked, when you are home.
// `res` is how the fight went, where there was one.
function errandDone(q, lines, res) {
  const T = ERRANDS[q.tpl];
  lines.push(T.won(q));
  let pay = q.pay, fame = q.fame;
  if (T.goal && res) {
    const secs = typeof T.goal.secs === 'function' ? T.goal.secs(q) : T.goal.secs, [met] = QUEST_GOALS[T.goal.kind](q, res, secs);
    if (met) { pay = round5(pay * (T.goal.pay || 1)); fame += T.goal.fame || 0; if (T.goal.loot) { const n = coinFor(30, q.tier); G.denarii += n; lines.push(`${T.goal.met} <b class="gold num">${n}</b> denarii of it.`); } else lines.push(`<span class="gold">${T.goal.met}</span>`); q.well = true; }
    else { pay = round5(pay * (T.goal.missPay || 1)); if (T.goal.miss) lines.push(`<span class="bad">${T.goal.miss}</span>`); }
  }
  if (T.trophy) { const it = wildGear(Math.min(5, q.tier + 1)); lines.push(`The hide and sinew of it are worth working: ${itemName(it)} is in your armoury.`); }
  if (q.relic && !wildMap().relics.includes(q.relic)) {
    const best = fieldParty()[0], it = makeItem(RELICS[q.relic].slot, RELICS[q.relic].r, best ? best.cls : Object.keys(CLASSES)[0]);
    it.relic = q.relic; wildMap().relics.push(q.relic); G.armoury.push(it);
    lines.push(`<span class="gold"><b>${RELICS[q.relic].name}</b> is in your armoury${it.slot === 'weapon' ? `, and it suits the hand of a ${CLASSES[it.cls].name.toLowerCase()}` : ''}.</span> <span class="dim">${RELICS[q.relic].note}</span>`);
  }
  if (T.recruit && G.roster.length < capacity()) { const g = makeGladiator(WILD_RECRUIT[q.tier - 1] + 2); g.origin = 'a slaver\'s pen'; welcome(g); G.roster.push(g); lines.push(`<span class="gold">One of those freed was sold out of an arena in the east. <b>${g.name}</b>, ${CLASSES[g.cls].name.toLowerCase()}, asks to fight for the house that came for him.</span>`); }
  if (T.after) T.after(q, lines);
  G.errands = errands().filter(e => e !== q);
  delete wildMap().marks['e' + q.id];
  q.done = G.day; q.owedPay = pay; q.owedFame = fame;
  owed().push(q);
  lines.push(`<span class="gold">${q.giver.name} will be at the fountain when you are home, with <b class="num">${pay}</b> denarii.</span>`);
  G.questsDone = (G.questsDone || 0) + 1;
  log(`Done: ${lower(T.title(q.mark))}. ${q.giver.name} is owed the news.`, 'gold');
  if (res && res.dead && q.boss && res.dead.includes(q.boss)) q.bossDead = true;      // (their leader did not live through it: and what could only be settled with him alive is not raised)
  if (T.twist && G.field && !(T.twist.alive && q.bossDead) && chance(0.7)) errandTwist(q);      // and often there is something more to settle before you leave
  return lines;
}
// What is found when the work is done: a choice of your own, which may change what is waiting at the fountain.
function errandTwist(q) { raiseEvent('wAfter_' + q.tpl, { o: q.id }); }
const goalHint = T => !T.goal ? '' : T.goal.kind === 'clean' ? 'best done without a man of yours going down' : 'best done quickly';
const owed = () => G.owed || (G.owed = []);
// A matter taken on and given up: word is sent that it will not be done. It costs what letting it lapse would.
function errandDrop(id) {
  const q = errandById(id); if (!q) return false;
  G.errands = errands().filter(e => e !== q); delete wildMap().marks['e' + q.id]; G.fame = Math.max(0, G.fame - 1);
  log(`You send word to ${q.giver.name} that ${lower(ERRANDS[q.tpl].title(q.mark))} will not be done. It is talked of.`, 'bad');
  return true;
}
// Home again: the purse, the thanks, and sometimes something more. Returns what is said.
function errandPay(id, refuse) {
  const q = owed().find(o => o.id === id); if (!q) return ['Whoever it was has gone.'];
  const T = ERRANDS[q.tpl], lines = [];
  G.owed = owed().filter(o => o !== q);
  if (refuse) { G.fame += q.owedFame + 2; G.roster.forEach(g => { g.morale = clamp(g.morale + 3, 0, 100); }); lines.push(`You refuse the money and tell ${q.giver.name} to keep it. The whole town hears of it by nightfall: <b class="num">+${q.owedFame + 2}</b> fame. Your own men respect you for it: morale +3.`); }
  else { G.denarii += q.owedPay; G.fame += q.owedFame; lines.push(`You are paid <b class="gold num">${q.owedPay}</b> denarii, and gain <b class="num">+${q.owedFame}</b> fame.`); }
  if (T.favor) { favor(T.favor[0], T.favor[1]); lines.push(`${PATRONS[T.favor[0]].name} ${q.giver.kind === T.favor[0] ? 'is pleased' : 'hears of it'}: favour +${T.favor[1]}.`); }
  if (T.next && !asksNow().some(a => a.tpl === T.next) && !errands().some(e => e.tpl === T.next)) {      // and there is more
    const nx = errandNew(T.next, q.giver);
    if (nx) { if (nx.tier < q.tier) { nx.pay += 60 * (q.tier - nx.tier); nx.fame += q.tier - nx.tier; nx.tier = q.tier; }      // what follows is never easier than what came before, wherever it lies
      nx.leaves = G.day + 5; nx.from = q.tpl; asksNow().push(nx); lines.push(`<span class="gold">${q.giver.name} has another, harder quest for you. Ask at the fountain to hear it.</span>`); }
  }
  return lines;
}

Object.assign(SITE_EVENT, { errand_fight: 'wErrandFight', errand_fetch: 'wErrandFetch', errand_give: 'wErrandGive', errand_clue: 'wErrandClue' });
Object.assign(WILD_WINS, {
  errand(F) { const q = errandById(F.eid); return q ? errandDone(q, [], F.res) : ['Whoever asked for this is gone.']; },
  // the men who were waiting on the road are beaten: the delivery is made
  errandAmb(F) { const q = errandById(F.eid); return q ? errandDone(q, [ERRANDS[q.tpl].ambWon || 'The robbers expected a lone cart driver. They met a school of gladiators instead.']) : []; },
  // whatever was guarding it is dead: now it can be looked for in peace
  errandGuard(F) { const q = errandById(F.eid); if (!q) return []; q.clear = true; return [`Nothing else is going to come out of ${lower(q.mark)}. The men can search it properly now.`].concat(errandDone(q, [])); },
});
// For an event to be raised there must be such a matter in hand; if there is none, one is made (as the bounty is).
function errandEnsure(kind) {
  const find = () => errandSites().find(x => x.kind === 'errand_' + kind);
  if (!find()) { const key = Object.keys(ERRANDS).find(k => { const T = ERRANDS[k]; return !T.relic && !T.own && !errands().some(q => q.tpl === k) && (kind === 'clue' ? T.type === 'rescue' : T.type === kind); }), q = key && errandNew(key); if (q) { q.until = G.day + q.days; errands().push(q); wildMark('e' + q.id, 'quest'); } }
  const st = find(); return st ? { sid: st.id } : {};
}
const errandC = c => errandOf(c.sid) || { tpl: 'wolves', mark: 'this place', mark2: 'that place', tier: 1, pay: 0, fame: 0, giver: { name: 'Nobody', kind: 'shepherd' }, gone: true };
const bestWits = () => Math.max(0, ...fieldParty().map(g => g.stats.skl + g.stats.agi));
const ERRAND_EVENTS = {
  wErrandFight: {
    title: 'You have reached your quest', can: () => !!G.field, make: () => errandEnsure('fight'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `<b>${T.title(T.type === 'rescue' ? q.mark2 : q.mark)}</b> <span class="bad">${skulls(q.tier)}</span>. ${T.type === 'rescue' ? T.at2(q) : T.at(q)}${T.lead && q.boss ? ' ' + T.lead(q) : ''}${sizeUp(c, () => T.foes(q))} The fight will take the rest of the week.`; },
    opts: [
      { label: () => 'Fight', ok: c => canFightNow() && !errandC(c).gone, run: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return wildFight(T.title(T.type === 'rescue' ? q.mark2 : q.mark), T.foes(q), T.bg || 'forest', 'errand', { eid: q.id, tier: q.tier, day: true }); } },
      { label: () => 'Not this week', run: () => 'You pull back without fighting. You can return later, as long as the quest has not run out of time.' },
    ],
  },
  wErrandFetch: {
    title: 'The place you must search', can: () => !!G.field, make: () => errandEnsure('fetch'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `<b>${T.title(q.mark)}</b>. ${T.at(q)}${q.tries ? ` You have already searched here ${q.tries === 1 ? 'once' : q.tries + ' times'} without success. Each search makes the next more likely to succeed.` : ''}`; },
    opts: [
      { label: () => 'Search carefully (takes the week; may find nothing)', ok: c => !errandC(c).gone, run: c => {
        const q = errandC(c), T = ERRANDS[q.tpl]; aDay();
        if (chance(clamp((T.hard ? 0.3 : 0.5) + bestWits() * 0.012 + (q.tries || 0) * 0.15, 0.2, 0.95))) return errandDone(q, []).join(' ');
        q.tries = (q.tries || 0) + 1; return `You search all week and find nothing. But you have ruled out a good part of ${lower(q.mark)}, so the next search is more likely to succeed.`; } },
      { label: () => 'Search fast and roughly (certain to find it; risk of a fight or an injury)', ok: c => !errandC(c).gone, run: c => {
        const q = errandC(c), T = ERRANDS[q.tpl];
        if (T.guard && !q.clear && chance(0.5) && canFightNow()) return wildFight(T.title(q.mark), wildMen(q.tier, Math.max(2, wildCount(q.tier) - 1)), 'ruin', 'errandGuard', { eid: q.id, tier: q.tier, day: true });
        const lines = [];
        if (chance(T.hard ? 0.5 : 0.25)) { const g = pick(fieldParty()); if (g) { g.injury = Math.max(g.injury, rint(1, 3)); addScar(g, 'cut'); lines.push(`You find it within the hour, but <b>${g.name}</b> is hurt in the rush, and will be out for ${g.injury} week${g.injury === 1 ? '' : 's'}.`); } }
        return lines.concat(errandDone(q, [])).join(' '); } },
      { label: () => 'Not this week', run: () => 'You leave the search for another week.' },
    ],
  },
  wErrandGive: {
    title: 'You have arrived', can: () => !!G.field, make: () => errandEnsure('give'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `<b>${T.title(q.mark)}</b>. ${T.at(q)}${T.cost ? ` Your own gift will cost <b class="num">${T.cost}</b> denarii.` : ''}${T.day ? ' It will take the rest of the week.' : ''}`; },
    opts: [
      { label: c => { const T = ERRANDS[errandC(c).tpl]; return T.cost ? `Make the offering (${T.cost} denarii)` : T.day ? 'Stay for the week and do it' : T.verb || 'Hand it over'; }, ok: c => !errandC(c).gone && G.denarii >= (ERRANDS[errandC(c).tpl].cost || 0), run: c => {
        const q = errandC(c), T = ERRANDS[q.tpl];
        if (T.ambush && !q.amb && chance(0.35) && canFightNow()) { q.amb = true; return wildFight('Men on the road', wildMen(q.tier, Math.max(2, wildCount(q.tier) - 1)), 'camp', 'errandAmb', { eid: q.id, tier: q.tier, day: true }); }
        if (T.cost) G.denarii -= T.cost;
        if (T.day) aDay();
        return errandDone(q, []).join(' '); } },
      { label: () => 'Not this week', run: () => 'You do not finish the quest this week. You can return later.' },
    ],
  },
  wErrandClue: {
    title: 'A witness tells you where to go', can: () => !!G.field, make: () => errandEnsure('clue'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `<b>${T.title(q.mark)}</b>. ${T.at(q)} ${T.clue(q)}`; },
    opts: [
      { label: c => `Go after them, to ${lower(errandC(c).mark2)}`, ok: c => !errandC(c).gone, run: c => { const q = errandC(c); q.step = 1; wildMark('e' + q.id, 'quest'); return `<span class="gold">${q.mark2} is now marked on your map.</span> You have ${Math.max(0, q.until - G.day)} weeks left to finish this quest for ${q.giver.name}.`; } },
      { label: () => 'Not this week', run: () => 'You do not follow the trail yet. You can come back and ask again.' },
    ],
  },
  // in town: the one at the fountain says what is wanted
  errandOffer: {
    title: 'Someone asks for your help', can: () => true, make: () => { const q = asksNow()[0] || rollAsks(true); return { a: q ? q.id : 0 }; },
    text: c => { const q = asksNow().find(a => a.id === c.a); if (!q) return 'Whoever it was has gone.'; const T = ERRANDS[q.tpl], p = { x: q.x, y: q.y };
      return `<b>${q.giver.name}</b>, ${GIVERS[q.giver.kind].what}, is waiting by the fountain to speak to you. ${T.ask(q)}<br><br><small style="color:#5a4326">The place is ${lower(q.mark)}, in ${wildRegion(p.x, p.y)}, reached through the east gate. Danger: <span class="bad">${skulls(q.tier)}</span>. ${q.relic ? `<b>${RELICS[q.relic].name}</b>: ${RELICS[q.relic].note} ` : ''}It must be done within ${q.days} weeks${goalHint(T) ? ', and ' + goalHint(T) : ''}. You have accepted ${errands().length} of the 3 quests you can hold at once.</small>`; },
    opts: [
      { label: () => 'Accept the quest', ok: c => errands().length < 3 && !!asksNow().find(a => a.id === c.a), run: c => { const q = errandTake(c.a); return q ? `You accept. The place is now marked on your map of the province: <b>${q.mark}</b>. You have ${q.days} weeks to do it.` : 'The quest could not be agreed.'; } },
      { label: () => 'Not this week', run: c => { const q = asksNow().find(a => a.id === c.a); return q ? `You do not decide yet. ${q.giver.name} will wait at the fountain for ${Math.max(1, q.leaves - G.day + 1)} more week${q.leaves - G.day + 1 === 1 ? '' : 's'}, and will then ask somebody else.` : 'Nobody is there.'; } },
      { label: () => 'Refuse for good', run: c => { G.asks = asksNow().filter(a => a.id !== c.a); return 'You refuse. They leave to ask somebody else, and will not come back.'; } },
    ],
  },
};
ERRAND_EVENTS.errandThanks = {
  title: 'Your reward is waiting', can: () => true,
  make: () => { if (!owed().length) { const q = errandNew('wolves') || errandNew('bandits'); if (q) { q.done = G.day; q.owedPay = q.pay; q.owedFame = q.fame; owed().push(q); } } return { o: owed().length ? owed()[0].id : 0 }; },
  text: c => { const q = owed().find(o => o.id === c.o); if (!q) return 'Whoever it was has gone.'; const T = ERRANDS[q.tpl];
    return `<b>${q.giver.name}</b> has heard that the quest is done, and is waiting by the fountain to pay you. "${q.well ? 'They tell me it could not have been done better.' : 'So it is done.'} I promised <b class="num">${q.owedPay}</b> denarii, and here it is."${T.next ? ' But they seem to have something more to ask of you.' : ''}`; },
  opts: [
    { label: c => { const q = owed().find(o => o.id === c.o); return `Take the payment${q ? ' (+' + q.owedPay + ' denarii)' : ''}`; }, run: c => errandPay(c.o, false).join(' ') },
    { label: () => 'Refuse the payment (fame +2 extra, morale +3)', run: c => errandPay(c.o, true).join(' ') },
  ],
};
// Out there, with the work done: one such moment for each kind of quest that has one.
const owedById = id => owed().find(o => o.id === id) || null;
for (const k in ERRANDS) {
  const W = ERRANDS[k].twist; if (!W) continue;
  ERRAND_EVENTS['wAfter_' + k] = {
    title: W.title, can: () => !!G.field,
    make: () => { let q = owed().find(o => o.tpl === k); if (!q) { q = errandNew(k); if (q) { q.done = G.day; q.owedPay = q.pay; q.owedFame = q.fame; owed().push(q); } } return { o: q ? q.id : 0 }; },
    text: c => { const q = owedById(c.o); return q ? W.text(q) : 'The moment has passed.'; },
    opts: W.opts.map(o => ({
      label: c => { const q = owedById(c.o); return q ? o.label(q) : 'Go on'; },
      ok: c => { const q = owedById(c.o); return !q || !o.ok || o.ok(q); },
      run: c => { const q = owedById(c.o); return q ? o.run(q) : 'It is settled already.'; } })),
  };
}
for (const id in ERRAND_EVENTS) Object.assign(ERRAND_EVENTS[id], id === 'errandOffer' || id === 'errandThanks' ? { auto: true } : { auto: true, wild: true });
addEvents(ERRAND_EVENTS);

// ---------- the Magistrate's honey ----------
// The first games the school fights at, the Magistrate is waiting outside the arena when it comes out (villageLeft, in
// main.js; or, if it never comes out by that door, at the week's end), and wants a jar of honey from the bee garden:
// the first thing anybody asks of the school out in the province, and a short walk. Refused for the moment, he is at
// the fountain with the others for five weeks. It is asked once (G.honeyAsked: the week it was), and by him alone
// (own: nobody else brings it to the fountain).
GIVERS.magistrate = { what: 'who stages the games', names: ['The Magistrate'], tunic: '#7a2a8a', hair: '#8a8a8a', skin: '#e3b48f' };
ERRANDS.honey = { type: 'give', own: true, verb: 'Ask her for a jar, in his name', givers: ['magistrate'], marks: ['The bee garden'], favor: ['magistrate', 8], fame: 1, pay: 0.5,
  title: () => 'Honey for the Magistrate',
  ask: q => `"You will be taking them out into the country now. They all do, after their first games. Then you can do something for me on the way. The woman who keeps ${lower(q.mark)} sells her honey to the governor and to nobody else, and she has sent my steward home twice with an empty jar. She will not send away a man who walks in with a school of gladiators behind him. Bring me a jar of it. There are ${q.pay} denarii in it for you, and I remember who does me a kindness."`,
  at: q => `You have reached ${lower(q.mark)}. Albia the beekeeper hears whose table the honey is wanted for, and goes on with her work for some time before she answers. "So he sends gladiators now," she says. "Well. It is an improvement on the steward."`,
  won: () => 'She cuts a comb into a jar, ties a cloth over the mouth of it, and puts it into your hands. "Tell him it is the governor\'s honey, and that he may explain it to the governor."' };
function honeyAsk(outside) {
  if (G.honeyAsked || G.over || G.ruin || !isGamesDay() || !(G.bouts || []).some(b => b.res) || (outside && !G.field)) return false;
  const c = EVENTS.magistrateHoney.make();
  if (!c.a) return false;
  G.honeyAsked = G.day;
  raiseEvent('magistrateHoney', c);
  return true;
}
addEvents({ magistrateHoney: { title: 'Outside the arena', auto: true, can: () => true,
  make: () => { const q = asksNow().find(a => a.tpl === 'honey') || errandNew('honey', { kind: 'magistrate', name: 'The Magistrate' }); if (q && !asksNow().includes(q)) { q.leaves = G.day + 5; asksNow().push(q); } return { a: q ? q.id : 0 }; },
  text: c => { const q = asksNow().find(a => a.id === c.a); if (!q) return 'The Magistrate\'s litter has gone.'; const T = ERRANDS[q.tpl], won = (G.bouts || []).some(b => b.res && b.res.win);
    return `The crowd is still coming out past you when a litter is set down before the arena's door, and <b>the Magistrate</b> gets out of it, with a clerk at his elbow. He watched your men today${won ? ', and says they will do' : ', and is kind enough not to speak of it'}. ${T.ask(q)}<br><br><small style="color:#5a4326">The place is ${lower(q.mark)}, in ${wildRegion(q.x, q.y)}, out along the road from here. Danger: <span class="bad">${skulls(q.tier)}</span>. It must be done within ${q.days} weeks.</small>`; },
  opts: [
    { label: () => 'Tell him he shall have it', ok: c => errands().length < 3 && !!asksNow().find(a => a.id === c.a), run: c => { const q = errandTake(c.a); return q ? `He nods, as a man does who was not expecting any other answer, and gets back into his litter. The place is now marked on your map of the province: <b>${q.mark}</b>. You have ${q.days} weeks to do it.` : 'The matter could not be agreed.'; } },
    { label: () => 'Ask for time to think on it', run: () => 'He raises an eyebrow. "Think, then. You will find me by the fountain in the square, for the next five weeks. After that I shall have found somebody who thinks faster."' },
  ] } });
// What is said first when the lanista walks up to the fountain: the next person waiting.
// i: which of those standing there (as fountainFolk lists them); with none named, whoever is first.
function fountainTalk(i) {
  if (G.pendingEvent) return false;
  const f = fountainFolk()[i || 0]; if (!f) return false;
  if (f.owed) raiseEvent('errandThanks', { o: f.q.id }); else raiseEvent('errandOffer', { a: f.q.id });
  return true;
}
const fountainFolk = () => owed().map(q => ({ q, owed: true })).concat(asksNow().map(q => ({ q, owed: false }))).slice(0, 3);

// =====================================================================================================
// MORE THAT CAN HAPPEN: on the road, and at home
// =====================================================================================================
const ROAD_EVENTS = {
  wPedlar: {
    title: 'A pedlar on the road', can: () => !!G.field, make: () => ({ cost: 25 + 15 * wildTier(G.field.x, G.field.y) }),
    text: c => `A pedlar with a loaded mule has stopped by the road to let you pass. He sells healing ointment and lucky charms.`,
    opts: [
      { label: c => `Buy ointment for every man (${c.cost} denarii; restores health)`, ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; fieldParty().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.25); }); return 'The ointment smells terrible, but it works. Every man with you gets back a quarter of his health.'; } },
      { label: c => `Buy a lucky charm (${Math.round(c.cost / 2)} denarii; morale +6)`, ok: c => G.denarii >= Math.round(c.cost / 2), run: c => { G.denarii -= Math.round(c.cost / 2); fieldParty().forEach(g => evMor(g, 6)); return 'You buy a bronze charm for luck. The men pass it round, and feel better for it: morale +6.'; } },
      { label: () => 'Buy nothing', run: () => 'You buy nothing and march on.' },
    ],
  },
  wStorm: {
    title: 'A storm is coming', can: () => !!G.field, make: () => ({}),
    text: () => 'A heavy storm is coming in from the west, and hail has started to fall. There is a sheltered hollow nearby where your men could wait it out.',
    opts: [
      { label: () => 'Take shelter (loses the rest of the week; men rest)', run: () => { aDay(); fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue - 10, 0, 100); }); return 'You wait out the storm under cover. The week is lost, but your men are rested: a little less tired.'; } },
      { label: () => 'March through it (no time lost; tiring, morale -3)', run: () => { fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue + 14, 0, 100); evMor(g, -3); }); return 'You march on through the storm and lose no time. Every man is soaked and more tired: morale -3.'; } },
    ],
  },
  wShepherdBoy: {
    title: 'A boy offers to show you a short cut', can: () => !!G.field, make: () => ({}),
    text: () => 'A shepherd boy has been watching your men from the hillside. He comes down and says he knows a short cut that would save you half a week of marching. He will show you the way for five denarii.',
    opts: [
      { label: () => 'Pay him five denarii (usually saves half a week)', ok: () => G.denarii >= 5, run: () => { G.denarii -= 5; if (chance(0.8)) { G.field.march = Math.max(0, (G.field.march || 0) - marchDay() * 0.4); return 'The short cut is real, and better than the road. You have saved nearly half a week of marching.'; } fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue + 8, 0, 100); }); return 'The path ends at a marsh, and the boy has run off with your five denarii. Your men are a little more tired from the wasted walk.'; } },
      { label: () => 'Stay on the road', run: () => 'You stay on the road, and the boy goes back to his sheep.' },
    ],
  },
  wDeadMule: {
    title: 'An abandoned cart with its load', can: () => !!G.field, make: () => ({ tier: wildTier(G.field.x, G.field.y) }),
    text: () => 'A cart stands in the road with its mule lying dead in front of it. The driver is nowhere to be seen, and the load is still tied down on the cart.',
    opts: [
      { label: () => 'Take the load (coin; it may be a trap)', run: c => { if (chance(0.3) && canFightNow()) return wildFight('The men who left the cart', wildMen(c.tier, Math.max(2, wildCount(c.tier) - 2)), 'camp', 'ambush', { tier: c.tier }); const n = coinFor(18, c.tier); G.denarii += n; return `The load is jars of oil. You sell them at the next farm for <b class="gold num">${n}</b> denarii.`; } },
      { label: () => 'Find the driver and bury him (morale +4, fame +1)', run: () => { fieldParty().forEach(g => evMor(g, 4)); G.fame += 1; return 'You find the driver dead in the ditch, and your men bury him. They feel better for doing it: morale +4. People nearby hear of it: fame +1.'; } },
      { label: () => 'Leave it alone', run: () => 'You leave the cart alone and march on.' },
    ],
  },
  wOldSoldier: {
    title: 'An old soldier offers advice', can: () => !!G.field && fieldParty().length > 0, make: () => ({ g: pick(fieldParty()).id }),
    text: c => `An old soldier is sitting by the road. He watches <b>${gn(c.g)}</b> walk past, and remarks that he drops his shoulder when he moves, which is a fault in a fighter. He could show him how to correct it.`,
    opts: [
      { label: () => 'Stop and let him teach (loses the rest of the week; skill practice)', run: c => { const g = byId(c.g); aDay(); if (g) addProg(g, 'skl', 2); return `The lesson takes the rest of the week. ${gn(c.g)} corrects the fault, and gets a good deal of skill practice from it.`; } },
      { label: () => 'Give him some bread and march on (morale +2)', run: () => { fieldParty().forEach(g => evMor(g, 2)); return 'You give the old man some bread and march on. Your men approve: morale +2.'; } },
    ],
  },
  wWedding: {
    title: 'A village wedding', can: () => !!G.field, make: () => ({}),
    text: () => 'A village on your road is celebrating a wedding. The villagers insist that your men stop and join the feast.',
    opts: [
      { label: () => 'Stay for the feast (loses the rest of the week; morale +10)', run: () => { aDay(); fieldParty().forEach(g => { evMor(g, 10); g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.1); }); return 'Your men eat, drink and dance for the rest of the week. Morale +10, and they get back a little health.'; } },
      { label: () => 'Have one drink and march on (morale +3)', run: () => { fieldParty().forEach(g => evMor(g, 3)); return 'Your men have one cup of wine each, and march on. The villagers cheer them: morale +3.'; } },
    ],
  },
  wSpring: {
    title: 'A spring of clean water', can: () => !!G.field, make: () => ({}),
    text: () => 'A spring of cold, clean water flows out of the rock here into an old stone basin.',
    opts: [
      { label: () => 'Stop to drink and wash (less tired, a little health)', run: () => { fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue - 12, 0, 100); g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.08); }); return 'Your men stop to drink, wash and fill their water skins. They are less tired, and get back a little health. No time is lost.'; } },
      { label: () => 'March on without stopping', run: () => 'You take a quick drink and march on.' },
    ],
  },
  wToll: {
    title: 'Men demand a toll at a bridge', can: () => !!G.field, make: () => ({ toll: 15 + 10 * wildTier(G.field.x, G.field.y), tier: wildTier(G.field.x, G.field.y) }),
    text: c => `A chain has been stretched across the road at a bridge, and four men with clubs are guarding it. They say the landowner charges a toll here: <b class="num">${c.toll}</b> denarii for a group of your size.`,
    opts: [
      { label: c => `Pay the toll (${c.toll} denarii)`, ok: c => G.denarii >= c.toll, run: c => { G.denarii -= c.toll; return `You pay the ${c.toll} denarii, and they lower the chain.`; } },
      { label: () => 'Refuse, and threaten them (they may back down, or fight)', run: c => { if (chance(0.6)) { fieldParty().forEach(g => evMor(g, 4)); return 'The four men look at your gladiators and decide not to argue. They lower the chain, and you pay nothing. Your men enjoy it: morale +4.'; } return wildFight('The toll-men', wildMen(c.tier, Math.max(2, wildCount(c.tier) - 2)), 'camp', 'ambush', { tier: c.tier }); } },
    ],
  },
};
addEvents(ROAD_EVENTS, { auto: true, wild: true });
// What stops the column on the road: one of eleven things, and never the same one twice running.
function roadEventId() {
  const all = ['wAmbush', 'wAmbush', 'wTraveller', 'wFind', 'wFireside', 'wFireside'].concat(Object.keys(ROAD_EVENTS)).filter(id => EVENTS[id] && EVENTS[id].can());
  const seen = G.field.roadSeen || (G.field.roadSeen = []), fresh = all.filter(id => !seen.includes(id));
  const id = pick(fresh.length ? fresh : all);
  seen.push(id); if (seen.length > 5) seen.shift();
  return id;
}

const TOWN_EVENTS = {
  wallName: {
    title: 'A fighter\'s name painted on a wall', can: () => G.roster.some(g => g.wins >= 2), make: () => ({ g: pick(G.roster.filter(g => g.wins >= 2)).id }),
    text: c => `Somebody has painted <b>${gn(c.g)}</b>'s name in huge letters on a wall in town, with a drawing of him beside it.`,
    opts: [
      { label: () => 'Leave it there (fame +1, his morale +8)', run: c => { evMor(byId(c.g), 8); G.fame += 1; return `You leave it there. ${gn(c.g)} is proud of it: morale +8. Fame +1.`; } },
      { label: () => 'Pay to have it painted bigger (15 denarii; fame +3, his morale +10)', ok: () => G.denarii >= 15, run: c => { G.denarii -= 15; evMor(byId(c.g), 10); G.fame += 3; return 'You pay to have it painted even bigger, so that the whole town can read it. Fame +3, and his morale is +10.'; } },
      { label: () => 'Have it cleaned off (his morale -5)', run: c => { evMor(byId(c.g), -5); return 'You have it cleaned off. He is disappointed: morale -5.'; } },
    ],
  },
  gateDog: {
    title: 'A stray dog at the gate', can: () => home().length > 0, make: () => ({}),
    text: () => 'A stray dog has been lying at the school gate for three days. The men have been secretly feeding it.',
    opts: [
      { label: () => 'Let it stay (morale +4)', run: () => { evAllMor(4); return 'You let the dog stay. The men give it a name and a place by the kitchen fire. Morale +4 for everyone.'; } },
      { label: () => 'Drive it away (morale -3)', run: () => { evAllMor(-3); return 'You have the dog driven away. The men are sorry: morale -3 for everyone.'; } },
    ],
  },
  lostBet: {
    title: 'Two fighters quarrel over a gambling debt', can: () => home().length >= 2, make: () => { const h = home().slice(), a = h.splice(Math.floor(Math.random() * h.length), 1)[0], b = pick(h); return { a: a.id, b: b.id }; },
    text: c => `<b>${gn(c.a)}</b> lost eleven denarii to <b>${gn(c.b)}</b> at dice, and refuses to pay, saying that the dice were rigged. The two men are close to fighting over it.`,
    opts: [
      { label: () => 'Pay the debt yourself (11 denarii; morale +4 each)', ok: () => G.denarii >= 11, run: c => { G.denarii -= 11; evMor(byId(c.a), 4); evMor(byId(c.b), 4); return 'You pay the eleven denarii yourself. Both men are satisfied: morale +4 each.'; } },
      { label: () => 'Let them fight it out with wooden swords (skill practice)', run: c => { const a = byId(c.a), b = byId(c.b), w = evPower(a) >= evPower(b) ? a : b, l = w === a ? b : a; addProg(w, 'skl', 1); addProg(l, 'skl', 1); evMor(w, 5); evMor(l, -4); return `${w.name} wins the practice fight. Both men get some skill practice. The winner's morale is +5, and the loser's is -4.`; } },
      { label: () => 'Ban dice in the barracks (morale -4)', run: () => { evAllMor(-4); return 'You ban dice in the barracks. The men resent it: morale -4 for everyone.'; } },
    ],
  },
  versifier: {
    title: 'A poet offers to praise your best fighter', can: () => G.roster.some(g => g.wins >= 3), make: () => ({ g: G.roster.slice().sort((a, b) => b.wins - a.wins)[0].id, cost: 40 + tier() * 30 }),
    text: c => `A Greek poet offers to write a poem about the victories of <b>${gn(c.g)}</b> and recite it in the town square. He wants ${c.cost} denarii and a meal.`,
    opts: [
      { label: c => `Pay him (${c.cost} denarii; fame, his morale +8)`, ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; G.fame += 4 + tier() * 2; evMor(byId(c.g), 8); return `He recites the poem in the town square, and people enjoy it. Fame +${4 + tier() * 2}, and your fighter's morale is +8.`; } },
      { label: () => 'Give him a meal and send him away', run: () => 'You give him a meal and send him away. He eats a great deal and writes nothing.' },
    ],
  },
  ratCatcher: {
    title: 'Rats are eating your grain', can: () => true, make: () => ({ cost: 20 + tier() * 10 }),
    text: c => `The cook has found that rats are getting into the grain sacks. A rat-catcher with dogs will clear them out for ${c.cost} denarii.`,
    opts: [
      { label: c => `Hire the rat-catcher (${c.cost} denarii)`, ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return 'The rat-catcher and his dogs clear out the rats in an afternoon.'; } },
      { label: () => 'Have the men hunt them (morale +2, a little tiring)', run: () => { home().forEach(g => { g.fatigue = clamp(g.fatigue + 8, 0, 100); }); evAllMor(2); return 'The men make a game of hunting the rats, and kill most of them. They are a little more tired, and morale is +2.'; } },
      { label: () => `Do nothing (costs ${15 + tier() * 15} denarii in lost grain)`, run: () => { const n = 15 + tier() * 15; G.denarii -= Math.min(G.denarii, n); return `You do nothing, and the rats eat ${n} denarii worth of grain.`; } },
    ],
  },
  boyRuns: {
    title: 'A boy keeps coming to watch', can: () => G.roster.some(g => g.wins > 0), make: () => ({ g: pick(G.roster.filter(g => g.wins > 0)).id }),
    text: c => `The baker's son, who is about ten, has been caught in your training yard for the third time. He comes to copy <b>${gn(c.g)}</b>, using a stick for a sword.`,
    opts: [
      { label: () => 'Let him watch in the mornings (fame +1, the fighter\'s morale +6)', run: c => { evMor(byId(c.g), 6); G.fame += 1; return `You let the boy watch. ${gn(c.g)} enjoys having an admirer: morale +6. The baker is grateful, and people hear of it: fame +1.`; } },
      { label: () => 'Send him home', run: () => 'You send the boy home. He will probably be back.' },
    ],
  },
  physician: {
    title: 'A travelling physician', can: () => home().length > 0, make: () => ({ g: home().slice().sort((a, b) => (b.injury - a.injury) || (a.hp / maxHp(a) - b.hp / maxHp(b)))[0].id, cost: 50 + tier() * 30 }),
    text: c => `A skilled Greek physician is passing through town, and leaves next week. For ${c.cost} denarii he will treat <b>${gn(c.g)}</b>, the man who needs it most.`,
    opts: [
      { label: c => `Pay him (${c.cost} denarii)`, ok: c => G.denarii >= c.cost, run: c => { const g = byId(c.g); G.denarii -= c.cost; if (!g) return 'The man he came to see is gone.'; if (g.injury > 0) { g.injury = Math.max(0, Math.ceil(g.injury / 2) - 1); return `The physician treats the injury far better than your own man could. ${g.name} will now be fit again in ${g.injury} week${g.injury === 1 ? '' : 's'}, less than half the time.`; } g.hp = maxHp(g); g.fatigue = clamp(g.fatigue - 20, 0, 100); return `The physician finds no injury, but he treats ${g.name} all the same. He is back at full health, and less tired.`; } },
      { label: () => 'Refuse', run: () => 'You refuse, and the physician travels on.' },
    ],
  },
  hotDay: {
    title: 'The hottest day of the year', can: () => fit().length > 0, make: () => ({}),
    text: () => 'It is the hottest day of the year. By mid-morning the sand of the training yard is too hot to stand on, and your trainer is still working the men.',
    opts: [
      { label: () => 'Train only at dawn and dusk (less tired, morale +3)', run: () => { fit().forEach(g => { g.fatigue = clamp(g.fatigue - 8, 0, 100); evMor(g, 3); }); return 'The men rest in the shade through the heat of the day. They are less tired, and morale is +3.'; } },
      { label: () => 'Train as usual (strength practice, tiring)', run: () => { fit().forEach(g => { g.fatigue = clamp(g.fatigue + 12, 0, 100); addProg(g, 'str', 1); }); return 'The men train through the heat. It builds their strength, but they are much more tired.'; } },
    ],
  },
  taxMan: {
    title: 'The tax collector calls', can: () => G.denarii >= 100, make: () => ({ tax: round5(G.denarii * 0.08), bribe: round5(G.denarii * 0.03) + 10 }),
    text: c => `A tax collector from the treasury has come to count what your school owns. He says you owe <b class="num">${c.tax}</b> denarii in tax.`,
    opts: [
      { label: c => `Pay the tax (${c.tax} denarii; Magistrate favour +2)`, run: c => { G.denarii -= c.tax; favor('magistrate', 2); return `You pay the ${c.tax} denarii. Magistrate favour +2.`; } },
      { label: c => `Bribe him instead (${c.bribe} denarii; risky)`, ok: c => G.denarii >= c.bribe, run: c => { G.denarii -= c.bribe; if (chance(0.75)) return `He takes the bribe of ${c.bribe} denarii, and decides that you owe no tax.`; G.denarii -= Math.min(G.denarii, c.tax); favor('magistrate', -4); return `He takes your bribe of ${c.bribe} denarii, makes you pay the tax of ${c.tax} as well, and reports you to the Magistrate. Magistrate favour -4.`; } },
    ],
  },
  songbird: {
    title: 'Children are singing about your school', can: () => G.tally.wins > 0 || G.roster.some(g => g.wins > 0), make: () => ({}),
    text: () => 'The children in the street have made up a song about you and your school. It is cheeky, and not very respectful.',
    opts: [
      { label: () => 'Laugh along with it (fame +2)', run: () => { G.fame += 2; return 'You laugh about it in public, and people like you the better for it. Fame +2.'; } },
      { label: () => 'Have them chased away (fame -1)', run: () => { G.fame = Math.max(0, G.fame - 1); return 'You have the children chased away. They make up a new verse mocking you for it. Fame -1.'; } },
    ],
  },
  wineGift: {
    title: 'A patron sends you wine', can: () => home().length > 0, make: () => ({ p: pick(Object.keys(G.patrons)) }),
    text: c => `A barrel of good wine has been delivered to your gate, as a gift from ${PATRONS[c.p].name}.`,
    opts: [
      { label: () => 'Give it to the men (morale +8, a little tiring)', run: () => { evAllMor(8); home().forEach(g => { g.fatigue = clamp(g.fatigue + 6, 0, 100); }); return 'The men drink the wine and have a good night. Morale +8 for everyone, and they are a little more tired in the morning.'; } },
      { label: () => 'Send a better gift in return (40 denarii; favour +5)', ok: () => G.denarii >= 40, run: c => { G.denarii -= 40; favor(c.p, 5); return `You send a finer gift back, costing 40 denarii. ${PATRONS[c.p].name}: favour +5.`; } },
      { label: () => 'Sell it (+35 denarii)', run: () => { G.denarii += 35; return 'You sell the wine for 35 denarii.'; } },
    ],
  },
  sleepless: {
    title: 'A fighter cannot sleep', can: () => home().some(g => g.wins > 0), make: () => ({ g: (home().filter(g => g.kills > 0)[0] || pick(home().filter(g => g.wins > 0))).id }),
    text: c => `<b>${gn(c.g)}</b> has not been sleeping since the last games. He walks the yard at night, and the others say he talks to someone who is not there. He is troubled by what he did in the arena.`,
    opts: [
      { label: () => 'Sit up with him (his morale +10)', run: c => { evMor(byId(c.g), 10); return 'You sit up with him through the night. You say little, but having company helps him: morale +10.'; } },
      { label: () => 'Pay for a temple offering for the dead (20 denarii; his morale +14, Temple favour +2)', ok: () => G.denarii >= 20, run: c => { G.denarii -= 20; evMor(byId(c.g), 14); favor('temple', 2); return 'You pay for an offering at the temple in the name of the man he killed. He comes to watch it, and that night he sleeps: morale +14. Temple favour +2.'; } },
      { label: () => 'Work him to exhaustion (strength practice; very tiring, his morale -4)', run: c => { const g = byId(c.g); if (g) { g.fatigue = clamp(g.fatigue + 25, 0, 100); evMor(g, -4); addProg(g, 'str', 1); } return 'You train him until he is too exhausted to stay awake. He gets some strength practice, but he is much more tired, and no happier: morale -4.'; } },
    ],
  },
  rivalOffer: {
    title: 'A rival offers to buy a fighter', can: () => G.roster.length > 2 && G.roster.some(g => g.wins >= 3 && !g.away), make: () => { const g = pick(G.roster.filter(x => x.wins >= 3 && !x.away)), H = pick(G.houses); return { g: g.id, h: H.id, pay: round5(value(g) * 1.4) }; },
    text: c => `${houseDef(c.h).name} has sent a man with an offer: <b class="gold num">${c.pay}</b> denarii for <b>${gn(c.g)}</b>, which is well above his worth. The offer is for this week only, and the price is fixed.`,
    opts: [
      { label: c => `Sell him (+${c.pay} denarii; morale -5)`, run: c => { const g = byId(c.g); if (!g) return 'He is gone already.'; G.denarii += c.pay; G.roster = G.roster.filter(x => x !== g); evAllMor(-5); return `You sell ${g.name} for ${c.pay} denarii, and he leaves your school. The other men do not like seeing him sold: morale -5 for everyone.`; } },
      { label: () => 'Refuse (his morale +12, feud +3)', run: c => { evMor(byId(c.g), 12); feud(houseOf(c.h), 3); return `You refuse to sell. ${gn(c.g)} hears that you would not part with him, and is proud of it: morale +12. The rival school is offended: feud +3.`; } },
    ],
  },
  oldArmour: {
    title: 'An old chest found in the cellar', can: () => true, make: () => ({}),
    text: () => 'While clearing the cellar, your steward has found an old chest that nobody remembers. It is nailed shut, and marked with your father\'s seal.',
    opts: [
      { label: () => 'Open it (armour or coin)', run: () => { if (chance(0.6)) { const it = makeItem(pick(SLOTS.filter(s => s !== 'weapon')), clamp(tier() + rint(1, 2), 1, 5)); G.armoury.push(it); return `Inside is a well-kept piece of equipment: ${itemName(it)}. It is now in your armoury.`; } const n = 30 + tier() * 30; G.denarii += n; return `Inside are ${n} denarii in old coins, and a private letter of your father's.`; } },
      { label: () => 'Leave it shut (morale +2)', run: () => { evAllMor(2); return 'You leave the chest unopened, out of respect for your father. Your household approves: morale +2.'; } },
    ],
  },
  bathhouse: {
    title: 'Rich young men invite a fighter to the baths', can: () => fit().length > 0, make: () => ({ g: pick(fit()).id }),
    text: c => `Some of the town's rich young men have invited <b>${gn(c.g)}</b> to the public baths this afternoon. They want to meet a real gladiator and ask him questions.`,
    opts: [
      { label: () => 'Let him go (fame +2, his morale +6, less tired)', run: c => { const g = byId(c.g); G.fame += 2; if (g) { g.fatigue = clamp(g.fatigue - 10, 0, 100); evMor(g, 6); } return `${gn(c.g)} spends the afternoon at the baths being admired. He comes back rested and very pleased with himself: morale +6. Fame +2.`; } },
      { label: () => 'Keep him at training (skill practice)', run: c => { addProg(byId(c.g), 'skl', 1); return 'You keep him at his training, and he gets some skill practice from it.'; } },
    ],
  },
  cookQuits: {
    title: 'The cook threatens to leave', can: () => home().length > 0 && G.denarii >= 20, make: () => ({ cost: 20 + tier() * 15 }),
    text: c => `Your cook says he is not paid enough to feed so many men, and that the tavern has offered him a job. He will stay if you raise his wage by ${c.cost} denarii.`,
    opts: [
      { label: c => `Pay him more (${c.cost} denarii; morale +3)`, ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; evAllMor(3); return 'You pay him more, and he stays. The food improves: morale +3 for everyone.'; } },
      { label: () => 'Let him go (morale -8)', run: () => { evAllMor(-8); return 'You let him go, and the men have to cook for themselves, badly: morale -8 for everyone. After three days the cook comes back at his old wage.'; } },
    ],
  },
  omenBirds: {
    title: 'A bad omen before the games', can: () => daysToGames() <= 3 && fit().length > 0, make: () => ({}),
    text: () => 'Twelve crows have settled on the barracks roof and will not leave. The games are only weeks away, and the men take it as a sign of bad luck.',
    opts: [
      { label: () => 'Pay a priest to explain it (25 denarii; morale +8)', ok: () => G.denarii >= 25, run: () => { G.denarii -= 25; evAllMor(8); return 'The priest watches the crows for an hour, and then declares that they are a good sign from the god Mars. The men believe him: morale +8 for everyone.'; } },
      { label: () => 'Tell them it means nothing (each man: morale +3 or -5)', run: () => { fit().forEach(g => evMor(g, chance(0.5) ? 3 : -5)); return 'You tell the men that crows are only birds. About half of them believe you and feel better (morale +3). The rest go on worrying (morale -5).'; } },
    ],
  },
  apprentice: {
    title: 'The blacksmith\'s apprentice asks for shelter', can: () => fit().length > 0, make: () => ({}),
    text: () => 'The blacksmith\'s apprentice has come to your gate with his bag of tools. He says his master beats him, and he asks for a place to sleep. In return he will repair your equipment.',
    opts: [
      { label: () => 'Take him in (morale +3, agility practice; Guild favour -2)', run: () => { fit().forEach(g => { evMor(g, 3); addProg(g, 'agi', 1); }); favor('guild', -2); return 'You take him in, and within a week he has repaired all the straps and buckles in the school. Your men move more easily in their gear: morale +3, and some agility practice for every fit man. The smiths\' Guild hears where he went: favour -2.'; } },
      { label: () => 'Send him back, and speak to his master (Guild favour +2)', run: () => { favor('guild', 2); return 'You send the boy back, and speak to the smith about how he treats him. The smith behaves better, for a while. Guild favour +2.'; } },
    ],
  },
};
addEvents(TOWN_EVENTS);

// =====================================================================================================
// STORIES OF THE PLACES
// The landmarks are not only scenery and somewhere to be sent. At some of them somebody is waiting with a
// trouble of their own, and it never ends where it starts: the miller's wife wants her husband fetched home
// from the hot spring, and at the hot spring it turns out why he has not come. Each story is a few steps,
// each step at a landmark, each with three ways to answer; how it ends is remembered, and the place says so
// afterwards. wildMap().tales[id] = { step, end, done, wait, ...whatever the story itself keeps }.
// =====================================================================================================
const taleBook = () => { const M = wildMap(); return M.tales || (M.tales = {}); };
const taleOf = id => { const B = taleBook(); return B[id] || (B[id] = { step: 0 }); };
const taleTier = id => Math.max(1, ...TALES[id].steps.map(S => { const p = landmarkAt(S.mark); return p ? clamp(wildTier(p.x, p.y), 1, 5) : 1; }));
const taleCoin = (id, base) => { const n = coinFor(base, Math.max(2, taleTier(id))); G.denarii += n; return n; };
const taleTire = n => fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue + n, 0, 100); });
const taleCheer = n => G.roster.forEach(g => { if (!g.away) evMor(g, n); });
const taleLead = () => fieldParty()[0] || G.roster.find(g => !g.away) || G.roster[0] || { name: 'Your man', fatigue: 0, morale: 50, xp: 0 };
// How good a man out of a story is: as good as the country he was found in makes him (cap), but measured against the
// school he joins: no more than `over` beyond its best man. (A giant worth eight hundred denarii, to be had for a walk
// in the first week, was the quickest way through the whole campaign: see tools/race.js, the plan giant50.)
const taleBudget = (cap, over) => clamp(Math.max(0, ...G.roster.map(statSum)) + over, 16, cap);
// A man who comes into the school out of a story, not out of the market.
function taleRecruit(name, budget, cls, how) {
  const g = makeGladiator(budget, cls ? { cls } : null);
  g.name = name; g.morale = 60; welcome(g); G.roster.push(g); addStory(g, how);
  return g;
}

// THE MEN WORTH GOING OUT FOR. A few men of the province are like nobody the market sells: each has a name, a face, a
// thing only he can do (a trait of his own, in TRAITS) and one skill that will come to him faster than to anybody.
// None is to be had for a walk or for money: the town talks of him (townRumours), he is seen at his place (lands.js),
// and he comes to the school only when one man of it has beaten him alone, with blunted swords (a trial: see
// startWildFight, in main.js). He is no stronger than a story's man may be (taleBudget), and what he is when he is
// beaten is what he is when he joins: the same man, kept in the story's book (t.man) from the first sight of him.
// Statius, at the unfinished columns, is the first of them.
const COLUMN_LOOK = { skin: '#c9966c', hair: '#2a1c14' };
function columnMan(id) {
  const t = taleOf(id), want = taleBudget(28 + taleTier(id) * 4, 3);
  if (!t.man) {
    const g = makeGladiator(want, { cls: 'murmillo' });
    g.name = 'Statius'; g.origin = 'Hispania'; g.look = Object.assign({}, COLUMN_LOOK);
    g.traits = ['rooted']; g.pot = { str: 1.0, agi: 1.4, skl: 0.8 }; g.morale = 70;      // it is his feet: he will learn to move them faster than anybody, and a sword slowly
    t.man = g;
  } else if (statSum(t.man) < want) growStats(t.man, want - statSum(t.man));      // (he has been standing against the quarrymen all the while the school was getting better)
  t.man.hp = maxHp(t.man);
  return t.man;
}
// As he stands to be fought: himself, with what a man of that country fights in. A school that knows about his knee
// (t.edge: 1 told, 2 drilled in it) meets a man that much slower on his feet; the man who joins is not the slower for it.
function columnFoe(id) {
  const t = taleOf(id), g = JSON.parse(JSON.stringify(columnMan(id))), k = 0;      // (blunted swords, and no more on his back than his tunic)
  if (t.edge) { g.stats.agi = Math.max(2, g.stats.agi - 3 * t.edge); g.stats.skl = Math.max(2, g.stats.skl - 2 * t.edge); }
  g.weapon = k; g.armor = k; g.gear = null; g.boss = true; g.morale = 90; g.hp = maxHp(g);
  return g;
}
const columnCan = () => canFightNow() && G.roster.length < capacity();
// How the two of them stand, said before the school commits a man; and what has gone before.
function columnOdds(t, id) {
  const g = taleLead();
  return (canFightNow() ? ` Statius is of strength <b class="num">${Math.round(power(columnFoe(id)))}</b>; ${g.name}, your best man, is of strength <b class="num">${Math.round(power(g))}</b>.` : '')
    + (t.tries ? ` He has put a man of yours down ${t.tries === 1 ? 'once' : t.tries === 2 ? 'twice' : t.tries + ' times'} already.` : '')
    + (G.roster.length < capacity() ? '' : ' <span class="dim">There is no room in your school for another man.</span>');
}
function columnTrial(t, id) {
  const g = taleLead();
  wildFight('Statius', [columnFoe(id)], 'rock', 'tale', { tier: taleTier(id), solo: g.id, trial: true, story: ['Put Statius on his back at the unfinished columns, which nobody had done.', 'Was put on his back by Statius, at the unfinished columns.'] });
  return `The mason brings two blunted swords out of his box, and sits down on a block to watch. ${g.name} takes one, and Statius the other.`;
}
function columnWon(t, id, F) {
  const g = columnMan(id), by = G.roster.find(x => x.id === (F && F.solo)); delete t.man; t.end = 'oath';
  welcome(g); g.hp = maxHp(g); G.roster.push(g); G.fame += 2;
  addStory(g, `Stood on a fallen column for years, where the temple was never built, until ${by ? by.name : 'a man of this school'} put him on his back. He kept his word.`);
  const sworn = !!by && makeBond(by, g, 'friend');
  return `It takes a long time. Then Statius is sitting on the white ground, looking at his own feet as if they had told him a lie. He gets up, gives the blunted sword back to the mason, and picks up his cloak. "Well," he says. "That is that." <b>${g.name}</b> joins your school${sworn ? `. He will stand beside ${by.name} before anybody: the two are sworn friends` : ''}. The quarrymen will tell it at every feast: fame +2.`;
}
function columnLost(t, id, F) {
  const by = G.roster.find(x => x.id === (F && F.solo)); t.tries = (t.tries || 0) + 1;
  return `${by ? by.name : 'Your man'} is on his back among the marble chips. Statius steps up onto the shaft again and folds his arms. "Come back when he can stand," he says. He means it kindly.`;
}

const TALES = {
  // ---- the mill, and the hot spring ----
  miller: { name: "The miller's wife",
    lore: { stayed: { 'The mill': "The miller's wife runs the mill alone now, and the flour is better.", 'The hot spring': 'The miller is still here, sitting in the pool up to his chin.' },
      dragged: { 'The mill': 'The miller is home again. He will not talk about the hot spring.' }, home: { 'The mill': 'The miller is home again, and back at work.' } },
    steps: [
      { mark: 'The mill', who: "The miller's wife", title: 'The miller is missing',
        text: () => `A woman comes out of the mill, covered in flour and dragging a sack that is too heavy for her. She is <b>Varia</b>, the miller's wife. "My husband Gnaeus hurt his back. Three weeks ago he went up to the hot spring in the hills to soak it. He said he would be gone two days. I have run the mill alone ever since. Go to the hot spring and bring him home, and I will pay you well."`,
        opts: [
          { label: () => 'We will bring him home', run: () => 'She tells you the way to the hot spring, and what to say to her husband when you find him.' },
          { label: () => 'Carry her sacks in first, then go (tiring, better reward)', run: t => { t.kind = true; taleTire(6); return 'Your men carry the sacks in for her. It takes them an hour, and tires them a little. She is grateful, and promises to pay you extra when you come back.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'She goes back to her work without another word.' },
        ] },
      { mark: 'The hot spring', title: 'The miller at the hot spring',
        text: () => `You find Gnaeus the miller sitting in the hot pool up to his chest. His back plainly no longer hurts, and he says he is staying. "I have met someone. Her name is <b>Thalna</b>. She lives in the water, and she never asks me when the flour will be ready." Something moves under the steam at the far side of the pool: grey-green hair and a pale shoulder. It looks like a woman, but the rest of her stays under the water. Your men have gone very quiet.`,
        opts: [
          { label: () => 'Drag him out and take him home', run: t => { t.end = 'dragged'; taleTire(4); return 'It takes two men to pull him out, and he cries all the way down the first hill. Whatever was in the pool sinks out of sight.'; } },
          { label: () => 'Speak to the woman in the water', run: (t, id) => { t.end = 'stayed'; const n = taleCoin(id, 34); return `She comes to the edge of the steam but no closer, and says nothing. She holds out her hand under the water and gives you a large, warm pearl. She is paying you to leave Gnaeus with her, and you accept. A jeweller will give <b class="gold num">${n}</b> denarii for it. Gnaeus waves as you leave. A mile down the hill <b>${taleLead().name}</b> asks why you said yes. You open your mouth to tell him, and find that you do not know. You did not weigh it, or count what it would cost the woman at the mill. She held out her hand, and you had already agreed.`; } },
          { label: () => "Give him his wife's message, word for word", run: t => {
            if (chance(0.55)) { t.end = 'home'; return 'You repeat everything Varia told you to say, and it takes a while. Near the end he climbs out of the water by himself and asks where his boots are. He is coming home, and he does not look back at the pool.'; }
            t.end = 'stayed'; return 'He listens to all of it and nods. Then he asks you to tell her that the mill wheel needs greasing, and sinks back into the water up to his chin. He is staying. All you can take back to Varia is his answer.'; } },
        ] },
      { mark: 'The mill', title: 'Back at the mill',
        text: t => t.end === 'stayed' ? `You tell Varia that her husband is staying at the hot spring, with a woman who lives in the water. "With a tail, I suppose," she says. She looks at the mill wheel for a while. Then she takes his apron off its nail, throws it out, and puts on her own. "Then the mill is mine now. I owe you for bringing me the news."`
          : t.end === 'dragged' ? `You put Gnaeus down in his own yard. Varia checks that he is unhurt, and sends him straight back to work. "Three weeks," she says to you. "I counted every day."`
          : `Gnaeus walks into his own yard and picks up a sack without being asked. Varia watches him. She was ready to shout at him, but now she says nothing.`,
        opts: [
          { label: () => 'Take her money', go: 'end', run: (t, id) => { const n = taleCoin(id, t.end === 'stayed' ? 22 : 34) + (t.kind ? 15 : 0); if (t.kind) G.denarii += 15; return `She pays you <b class="gold num">${n}</b> denarii out of her savings${t.kind ? ', including extra for carrying the sacks' : ''}.`; } },
          { label: () => 'Ask for bread instead (rest, morale)', go: 'end', run: () => { taleTire(-15); taleCheer(5); return 'She bakes for your men, and they eat fresh bread sitting beside the mill stream. They are less tired, and morale is +5.'; } },
          { label: () => 'Refuse payment (fame, Guild favour)', go: 'end', run: t => { G.fame += t.kind ? 3 : 2; favor('guild', 2); return `She does not argue. But she tells every cart driver who stops for flour that your school went into the hills for her and would not be paid. Fame +${t.kind ? 3 : 2}, Guild favour +2.`; } },
        ] },
    ] },

  // ---- the beacon, and the wreck on the strand ----
  beacon: { name: 'The cold beacon',
    lore: { lit: { 'The beacon': 'The beacon is lit every night now. The keeper tells people who brought back his oil.' }, dark: { 'The beacon': 'The beacon is dark, and the keeper has left.', 'A wreck on the strand': 'A second ship has been wrecked here since the beacon went dark.' } },
    steps: [
      { mark: 'The beacon', who: 'The beacon keeper', title: 'The beacon is out',
        text: () => `The fire on the beacon has been out for four nights. The keeper, <b>old Mettius</b>, has a split lip and a bandaged hand. "Men came in a boat and stole every jar of my oil. Without it I cannot light the beacon, and a grain ship is due to pass here soon. In the dark she will hit the rocks. That is what they want. They are wreckers. They are camped in the old wreck on the beach, waiting to rob the next ship that breaks up."`,
        opts: [
          { label: () => 'We will get his oil back', run: () => 'He shows you the path down to the beach, and where the wreckers keep their lookout.' },
          { label: () => 'Give him your own lamp oil (30 denarii, Guild favour)', ok: () => G.denarii >= 30, go: 'end', run: t => { G.denarii -= 30; t.end = 'lit'; favor('guild', 3); return 'You give him your own lamp oil. It is enough to light the beacon for a week, and by then the Guild can send more. The beacon is lit again by evening. Guild favour +3.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He nods as if he expected nothing else, and goes back to watching the sea.' },
        ] },
      { mark: 'A wreck on the strand', danger: true, title: 'The wreckers',
        text: (t, id, c) => `The stolen oil jars are stacked inside the old wreck, under a sail. The wreckers who took them are standing round them, armed with boat-hooks and long knives, and their captain is counting your men. <span class="bad">${skulls(taleTier(id))}</span>${sizeUp(c, () => { const tr = taleTier(id); return [questBoss(tr, 'The wreckers\' captain')].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))); })}`,
        opts: [
          { label: () => 'Fight them for the oil', ok: canFightNow, run: (t, id) => { const tr = taleTier(id); return wildFight('The wreckers on the strand', [questBoss(tr, 'The wreckers\' captain')].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))), 'rock', 'tale', { tier: tr, day: true }); },
            won: () => 'The wreckers who are left run off down the beach. You load the oil jars onto your mule.' },
          { label: (t, id) => `Buy the oil back (${25 * taleTier(id)} denarii)`, ok: (t, id) => G.denarii >= 25 * taleTier(id), run: (t, id) => { G.denarii -= 25 * taleTier(id); t.bought = true; return 'The captain sells you the keeper\'s own oil at twice its price, and laughs about it. He is happy to let it go: he expects to steal it again some other night.'; } },
          { label: () => 'Take a bribe to leave them alone (coin, Guild favour -6)', go: 'end', run: (t, id) => { t.end = 'dark'; const n = taleCoin(id, 40); favor('guild', -6); return `The wreckers pay you <b class="gold num">${n}</b> denarii to go away. Three nights later a grain ship hits the rocks in the dark and is lost. The Guild owned part of her, and it is asking who was on the beach that week. Guild favour -6.`; } },
        ] },
      { mark: 'The beacon', title: 'The beacon is lit',
        text: () => `Mettius fills the fire-pan himself, bandaged hand and all, and will not let anyone help. By dark the beacon can be seen from far out at sea.`,
        opts: [
          { label: () => 'Ask him to tell the Guild (Guild favour, fame)', go: 'end', run: t => { t.end = 'lit'; favor('guild', 7); G.fame += 2; return 'The keeper writes in his log which school brought back the oil. The Guild reads those logs. Guild favour +7, fame +2.'; } },
          { label: () => 'Ask the keeper for payment (coin)', go: 'end', run: (t, id) => { t.end = 'lit'; const n = taleCoin(id, t.bought ? 38 : 28); return `He has saved his pay, since there is nothing out here to spend it on. He gives you <b class="gold num">${n}</b> denarii.`; } },
          { label: () => 'Rest the night by his fire (rest, health, morale)', go: 'end', run: t => { t.end = 'lit'; taleTire(-22); taleCheer(6); fieldParty().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.15); }); return 'Your men sleep the night beside the beacon fire. They wake rested: much less tired, some health back, and morale +6.'; } },
        ] },
    ] },

  // ---- the great oak, and the sacred grove ----
  oak: { name: 'The girl and the oak',
    lore: { stands: { 'The great oak': 'The oak still stands. A girl called Senna ties a ribbon round it every spring.' }, felled: { 'The great oak': "Its biggest branch was cut off for the governor's roof. The priests of the grove have not forgiven it." } },
    steps: [
      { mark: 'The great oak', who: 'A girl chained to the oak', title: 'The girl and the oak',
        text: () => `A girl of about fifteen has chained herself to the great oak, and has been there for days. Four woodcutters with a big saw are sitting in the grass, waiting for her to give up. Their foreman has a document: the Magistrate's clerk has sold the oak's biggest branches for the governor's new roof, and cutting them will kill the tree. The girl, <b>Senna</b>, says the oak belongs to the sacred grove, and that the priestess there can prove it.`,
        opts: [
          { label: () => 'Go to the sacred grove and ask the priestess', run: () => 'You leave the girl your bread. The foreman watches, says nothing, and moves his men a little further away.' },
          { label: () => 'Help the woodcutters remove her (coin, Temple favour -5)', go: 'end', run: (t, id) => { t.end = 'felled'; const n = taleCoin(id, 18); favor('temple', -5); favor('magistrate', 2); return `One of your men holds her while another cuts the chain. The foreman pays you <b class="gold num">${n}</b> denarii. She does not cry, but she looks hard at each of your men, to remember their faces. The priests will hear of it: Temple favour -5, Magistrate favour +2.`; } },
          { label: () => 'Leave them to it', go: 'wait', run: () => 'You walk on. The girl shouts something after you, and the woodcutters laugh.' },
        ] },
      { mark: 'The sacred grove', title: 'The priestess of the grove',
        text: () => `The priestess is very old, and she already knows about the oak. "That oak grew from an acorn of this grove, planted the year the town was founded. I have a document that proves it, under a seal older than the Magistrate's office." She fetches it out of a hollow tree. "But the grove expects a gift from those it helps."`,
        opts: [
          { label: () => 'Give silver (40 denarii)', ok: () => G.denarii >= 40, run: t => { G.denarii -= 40; t.gift = true; return 'You leave the silver. She presses her thumb into the wax beside the old seal, to show that the grove stands behind the document, and then touches your forehead. The document now carries her fresh mark.'; } },
          { label: () => 'Leave a man to keep watch all night (tires him)', run: t => { t.gift = true; const g = taleLead(); g.fatigue = clamp(g.fatigue + 25, 0, 100); evMor(g, 10); return `<b>${g.name}</b> stands all night under the trees holding a bowl of water, and must not spill it. He does not. He is very tired in the morning but in good spirits, and the priestess adds her own mark to the document.`; } },
          { label: () => 'Take the document and give nothing', run: () => 'She gives you the document anyway, but without her mark on it. "The oak is not the one who will remember this," she says.' },
        ] },
      { mark: 'The great oak', title: 'The document and the saw',
        text: t => `The girl is still chained to the oak, and thinner. The foreman reads the document slowly. ${t.gift ? "Then he sees the priestess's fresh mark in the wax beside the old seal, and he stops being so sure of himself." : 'He says his own document is newer, and counts for more.'}`,
        opts: [
          { label: t => t.gift ? "Show him the priestess's mark" : 'Insist the document is good (may fail)', go: 'end', run: t => {
            if (t.gift || chance(0.45)) { t.end = 'stands'; favor('temple', 6); G.fame += 3; return 'He hands the document back. The woodcutters pick up their saw and leave. One of your men has to unfasten the chain for Senna. The oak is saved: Temple favour +6, fame +3.'; }
            t.end = 'felled'; favor('temple', -2); return 'He will not accept it, and you have nothing else to persuade him with. They wait until you have gone, and then you hear the saw start. Temple favour -2.'; } },
          { label: () => 'Buy his document from him (60 denarii)', ok: () => G.denarii >= 60, go: 'end', run: t => { G.denarii -= 60; t.end = 'stands'; favor('temple', 4); G.fame += 2; return 'For sixty denarii the foreman agrees to cut some other tree. He gives you his document, which makes you the owner of the branches, and you give it to the girl. The oak is saved: Temple favour +4, fame +2.'; } },
          { label: () => 'Drive them off by force (Magistrate favour -4)', ok: canFightNow, go: 'end', run: () => wildFight('Woodmen at the great oak', wildMen(1, 4), 'forest', 'tale', { tier: 1, day: true }),
            won: t => { t.end = 'stands'; favor('temple', 4); favor('magistrate', -4); return 'They are woodcutters, not fighters, and they run, leaving their saw behind. The oak is saved. But the clerk who sold the timber must now explain himself to the governor, and he blames you. Temple favour +4, Magistrate favour -4.'; } },
        ] },
    ] },

  // ---- the ferry, and the drowned temple ----
  ferry: { name: 'The bell under the water',
    lore: { silent: { 'The ferry': 'The ferry crosses at any hour now.', 'The drowned temple': 'The bell is gone. The old priest still pulls the empty rope.' },
      noon: { 'The ferry': 'The ferry runs from noon, once the bell has rung.', 'The drowned temple': 'The old priest rings the bell at noon now.' },
      kept: { 'The ferry': 'The ferry stops at dusk, while the bell rings.', 'The drowned temple': 'The old priest rings the bell at dusk, and says the names of the drowned first.' } },
    steps: [
      { mark: 'The ferry', who: 'The ferryman', title: 'The bell under the water',
        text: () => `The ferryman, <b>Charax</b>, will only take people across by day. "There is a bell in the drowned temple, out in the marsh. It has started ringing again at dusk. Twice now, when it rang, a passenger stood up in my boat in the middle of the river and stepped into the water, as if somebody had called him. Both drowned. Nobody will cross in the evening now, and I cannot feed my children on half a day's fares. Go to the temple and make the bell stop."`,
        opts: [
          { label: () => 'Go and see who is ringing it', run: () => 'He draws you a map of the safe paths through the marsh.' },
          { label: () => 'Ask what he is not telling you', run: t => { t.knows = true; return 'He looks at the water for a while. Then he tells you: the second man who drowned was his brother. He draws you a map of the safe paths through the marsh.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He shrugs, and holds out his hand for the fare.' },
        ] },
      { mark: 'The drowned temple', title: 'The man who rings the bell',
        text: t => `The temple stands in black marsh water. On its one dry step sits a very old, nearly blind man, holding a bell-rope. He was a boy priest here when the marsh flooded the temple. The other priests left, and he stayed. Every evening since, he has rung the bell for his god. He has no idea that anyone can hear it${t.knows ? ', or that men have drowned because of it' : ''}.`,
        opts: [
          { label: () => 'Cut the bell down and sell it (coin, Temple favour -4)', go: 'end', run: (t, id) => { t.end = 'silent'; const n = taleCoin(id, 26); favor('temple', -4); return `You cut the bronze out of the bell and sell it for <b class="gold num">${n}</b> denarii. The bell is silent, and the ferry can cross at any hour. People say the old man still pulls the rope every evening, and listens. Temple favour -4.`; } },
          { label: () => 'Ask him to ring it at noon instead (Temple favour, fame)', go: 'end', run: t => { t.end = 'noon'; favor('temple', 5); G.fame += 2; return 'He thinks about it for a long time. Then he says his god never minded what hour the bell rang; only the old high priest did. He will ring it at noon. Nobody drowns in daylight, and the ferryman is delighted. Temple favour +5, fame +2.'; } },
          { label: () => 'Stay for his evening prayers (morale, experience)', go: 'end', run: t => { t.end = 'kept'; taleCheer(8); const g = taleLead(); g.xp = (g.xp || 0) + 3; return `The prayers are long, and in a language none of you knows. Your men are quiet afterwards, and in better spirits: morale +8. The old man asks who has drowned on the river, and you tell him${t.knows ? ", starting with the ferryman's brother" : ''}. From then on he says their names before he rings, and nobody else steps out of the boat.`; } },
        ] },
    ] },

  // ---- the watchtower, and the burnt village ----
  watch: { name: 'One man on a two-man watch',
    lore: { back: { 'The watchtower': 'Two soldiers keep watch here again. One of them is Rufio.', 'A burnt village': 'One of the graves here has a stone on it. Rufio buried his family.' },
      gone: { 'The watchtower': 'Only one soldier keeps watch here now. Rufio never came back.' }, oath: { 'The watchtower': 'Only one soldier keeps watch here now. Rufio joined your school.', 'A burnt village': 'One of the graves here has a stone on it. Rufio buried his family.' } },
    steps: [
      { mark: 'The watchtower', who: 'A soldier at the watchtower', title: 'One man on a two-man watch',
        text: () => `A soldier calls down from the top of the watchtower. "There should be two of us up here. Tonight there is only me. My partner <b>Rufio</b> ran off in the night. The centurion inspects this tower in three days. If he finds Rufio gone, he will have him hunted down and hanged as a deserter. I think he has gone to the burnt village. He was born there. Find him and bring him back before the centurion comes."`,
        opts: [
          { label: () => 'We will find him', run: () => 'He throws down a wineskin for your journey, and goes back to keeping watch alone.' },
          { label: () => 'Ask what he will give you for it (more Magistrate favour)', run: t => { t.paid = true; return 'He has not been paid for four months and has no money. Instead he promises to speak well of your school to his officers. You agree, and set out.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He does not answer. He goes back to keeping watch alone.' },
        ] },
      { mark: 'A burnt village', title: 'Why Rufio left',
        text: () => `You find Rufio in the burnt village. He is not hiding. He is digging graves in the ashes of a house, and beside him lies a row of bodies wrapped in pieces of his cloak. "My mother and my sisters," he says, without stopping. "Nobody ever buried the dead here. I asked for leave to do it eleven times, and was refused every time."`,
        opts: [
          { label: () => 'Help him dig, then take him back (tiring; Magistrate favour, fame)', go: 'end', run: t => { t.end = 'back'; taleTire(10); taleCheer(4); favor('magistrate', t.paid ? 6 : 4); G.fame += 2; return `With your men helping, the graves are finished by dark. Rufio walks back to the tower with you of his own accord, and the centurion finds two men on watch. Your men are tired, but glad to have done it. Magistrate favour +${t.paid ? 6 : 4}, fame +2, morale +4.`; } },
          { label: () => 'Give him money and let him run (20 denarii)', ok: () => G.denarii >= 20, go: 'end', run: t => { G.denarii -= 20; t.end = 'gone'; taleCheer(6); favor('magistrate', -2); return 'He finishes the last grave, takes the money, and leaves by the north road. Your men approve: morale +6. But the army has lost a soldier, and the Magistrate hears you helped: favour -2.'; } },
          { label: () => 'Offer him a place in your school', ok: () => G.roster.length < capacity(), go: 'end', run: (t, id) => { t.end = 'oath'; const g = taleRecruit('Rufio', taleBudget(22 + taleTier(id) * 3, 0), 'murmillo', 'A soldier who left his post to bury his dead, and joined the school rather than hang.'); return `He thinks it over, leaning on his spade. If he goes back he may hang, and a gladiator at least lives. "Let me finish here first," he says. <b>${g.name}</b> joins your school that night. He has a soldier's training, and nothing else.`; } },
        ] },
    ] },

  // ---- the giant's table, and the ring of stones ----
  giant: { name: "Supper on the giant's table",
    lore: { fed: { "The giant's table": 'Old Brica leaves a supper here every night for Buccio, and he washes the bowl.' }, oath: { "The giant's table": 'Old Brica still leaves a supper here, but only the foxes eat it now.' }, taken: { "The giant's table": 'Nobody leaves a supper here any more.' } },
    steps: [
      { mark: "The giant's table", who: 'An old woman at the stones', title: "Supper on the giant's table",
        text: () => `An old woman is setting out a meal on the flat top of the giant's table: bread, cheese, an onion and a bowl of milk. "It is for the giant," says <b>old Brica</b>. "My mother left a supper here every night, and her mother before her. Only the foxes ever ate it. But since the spring it is all gone every morning, and the bowl has been washed. Somebody is eating it. Find out who."`,
        opts: [
          { label: () => 'Keep watch tonight (tiring)', run: () => { taleTire(8); return 'Just before dawn a huge man comes out of the dark. He eats the supper standing up, wipes the bowl clean, and sets it down neatly. Then he walks away to the east, towards the ring of stones.'; } },
          { label: () => 'Follow the tracks by daylight', run: () => 'You find footprints in the dew, far bigger than any of your men would make. They lead east, towards the ring of stones, along a path that has been walked every night for months.' },
          { label: () => 'Refuse', go: 'wait', run: () => 'She shakes her head at you, and goes on setting out the supper.' },
        ] },
      { mark: 'The ring of stones', danger: true, title: 'The giant',
        text: () => `The man is sitting against the tallest stone of the ring. He is the biggest man any of you has ever seen, and his arm carries the scars of a gladiator. Your older men know him: he is <b>Buccio the Ox</b>. Twelve years ago, in the old arena, the crowd made him kill his own friend. He picked up the body, walked out of the gate, and was never seen again. He has been hiding here ever since, a runaway. He looks at your men for a long time. "Did Brica send you," he says, "or a lanista?"`,
        opts: [
          { label: () => 'Tell him Brica sent you, and leave him in peace (fame, morale)', go: 'end', run: t => { t.end = 'fed'; taleCheer(8); G.fame += 2; return 'You tell him that the old woman only wants to know how much to bake. He roars with laughter. "Tell her twice the bread, and no onion." You leave him where he is. Your men tell the story for a month: fame +2, morale +8.'; } },
          { label: () => 'Offer him a place in your school', ok: () => G.roster.length < capacity(), go: 'end', run: (t, id) => { t.end = 'oath'; const g = taleRecruit('Buccio the Ox', taleBudget(30 + taleTier(id) * 4, 6), 'murmillo', 'Hid for twelve years at the ring of stones, after the old arena. Came back to the sand of his own will.'); if (!g.traits.includes('ironhide')) g.traits.push('ironhide'); g.hp = maxHp(g); return `He looks at his hands. "I am forty years old," he says, "and for a year I have lived on an old woman's bread, because I could not think what else to do." <b>${g.name}</b> joins your school and walks back with you.`; } },
          { label: () => 'Capture him for the reward on runaways (a hard fight)', ok: canFightNow, go: 'end', run: (t, id) => { const tr = taleTier(id); return wildFight('Buccio the Ox', [questBoss(tr, 'Buccio the Ox', { cls: 'murmillo', boost: 6, traits: ['ironhide'] })], 'rock', 'tale', { tier: tr, day: true }); },
            won: (t, id, F) => { t.end = 'taken'; const n = taleCoin(id, 55); favor('magistrate', 3); taleCheer(-5); return `${F && F.slain ? 'He fights hard, and he will not be taken alive. He dies against the tallest stone, where he had sat for twelve years. The Magistrate pays' : 'He fights hard, but you take him. The Magistrate pays'} <b class="gold num">${n}</b> denarii for the runaway${F && F.slain ? ', dead or not' : ''}. Your men are ashamed of it: morale -5. Magistrate favour +3.`; } },
        ] },
    ] },

  // ---- the unfinished columns, and the charcoal burners: a man worth going out for (see columnMan) ----
  column: { name: 'The one who stands',
    lore: { oath: { 'The unfinished columns': 'Nobody stands on the fallen shaft now. The mason says it looks wrong without him.', 'The charcoal burners': 'Old Carbo asks after Statius, and whether he has learned to step back yet.' },
      stands: { 'The unfinished columns': 'Statius still stands on the fallen shaft. Nobody has put him on his back.' },
      sold: { 'The unfinished columns': 'Nobody stands on the fallen shaft now. A quarry lad put Statius down at the feast, in front of everybody.', 'The charcoal burners': 'Old Carbo will not speak to you.' } },
    steps: [
      { mark: 'The unfinished columns', who: 'A man standing on a fallen column', title: 'The one who stands',
        text: (t, id) => `A man is standing on the nearest of the fallen shafts with his arms folded, as if he had been set up there. The mason does not look round. "That is <b>Statius</b>. He was rope-man on the rollers: thirty years of standing where a shaft of marble wanted to go. When the money stopped there was no more marble to stand against, so now he stands against men. The quarrymen come up on feast days to put him on his back. Nobody has done it. He says he will work for the first man who does, and for nobody else."` + columnOdds(t, id),
        opts: [
          { label: () => `Send ${taleLead().name} against him, alone (blunted swords: a beating, not a death)`, ok: columnCan, go: 'end', run: columnTrial, won: columnWon, lost: columnLost },
          { label: () => 'Ask the mason how he could be beaten', run: () => 'The mason puts his chisel down. "Everybody tries to push him. You cannot push him: I have seen a shaft of nine tons try. If anybody knows another way it is old <b>Carbo</b>, who was rope-man before him and taught him to stand. He burns charcoal in the forest now."' },
          { label: () => 'Leave him standing', go: 'wait', run: () => 'He watches you go down the road, and does not unfold his arms.' },
        ] },
      { mark: 'The charcoal burners', title: 'The man who taught him',
        text: () => `<b>Carbo</b> is the oldest of the burners, and sits by the fire because he can no longer stand at the clamp all night. "Statius? I taught him. Feet apart, weight low, and never a step back. He was better at it than I was." He looks at your men. "I know why you ask. There is a thing about him that he has told nobody, and I am the one who was there when it happened."`,
        opts: [
          { label: () => 'Have him show your men, all afternoon (tiring)', run: t => { t.edge = 2; taleTire(8); return 'A roller went over his left knee, twenty years ago. It will not bend quickly, and so he cannot step back even when he ought to. Carbo walks your men round and round the fire, always to the left, until they are sick of it. "Go to his left, and keep going," he says. Your men are tired.'; } },
          { label: () => 'Hear it, and thank him', run: t => { t.edge = 1; return 'A roller went over his left knee, twenty years ago. It will not bend quickly, and so he cannot step back even when he ought to. "Go to his left, and keep going," Carbo says. "And do not tell him who told you."'; } },
          { label: () => 'Tell him to keep it: he will be beaten fairly or not at all (morale)', run: t => { t.edge = 0; taleCheer(4); return 'Carbo looks at you for a while, and then laughs until he coughs. "Then you will be a long time at it," he says. Your men heard what you said, and liked it: morale +4.'; } },
        ] },
      { mark: 'The unfinished columns', title: 'The left knee',
        text: (t, id) => `Statius is where you left him. He watches you come up the forest road, and he knows where you have been. "You have seen Carbo," he says. "${t.edge ? 'Then you know. Well, a man who goes that far to find out has earned the use of it.' : 'And he says you would not hear it. He sent a boy to tell me. I did not think there was a lanista like that.'}" He steps down off the marble.` + columnOdds(t, id),
        opts: [
          { label: () => `Send ${taleLead().name} against him, alone (blunted swords: a beating, not a death)`, ok: columnCan, go: 'end', run: columnTrial, won: columnWon, lost: columnLost },
          { label: () => 'Leave him his name, and ask him to teach your men to stand (experience, fame)', go: 'end', run: t => { t.end = 'stands'; fieldParty().forEach(g => { g.xp = (g.xp || 0) + 3; }); G.fame += 2; taleCheer(3); return 'He thinks about it, and then he laughs. He has your men up on the shaft one at a time for the rest of the day, and puts every one of them off it. They learn something each time. Then he gets back up and folds his arms. Each fit man gains 3 experience; fame +2, morale +3.'; } },
          { label: () => 'Sell what you know to the quarrymen (coin; morale -4)', ok: t => !!t.edge, go: 'end', run: (t, id) => { t.end = 'sold'; const n = taleCoin(id, 30); taleCheer(-4); return `The quarrymen have lost a great deal of money on Statius, and they pay <b class="gold num">${n}</b> denarii to get it back. At the next feast a lad of nineteen goes to his left, and keeps going, and puts him down in front of everybody. Statius is not seen on the column again. Your men do not like what you did: morale -4.`; } },
        ] },
    ] },

  // ---- the wine press, and the bee garden ----
  vintner: { name: 'Drunken bees',
    lore: { supper: { 'The wine press': 'The wine-maker and the beekeeper are courting, and still arguing.', 'The bee garden': 'The beekeeper sells her honey to the governor. The wine-maker comes to supper.' }, quits: { 'The wine press': 'The wine here tastes of honey. The wine-maker will not admit why.' } },
    steps: [
      { mark: 'The wine press', who: 'The vintner', title: 'Drunken bees',
        text: () => `The wine-maker, <b>Sergius</b>, shows you his pressing floor. It is covered in bees. "They are hers, from the bee garden. They drink my grape juice and drown in my vats, and I have paid a boy all month to fish them out. I want her to pay for the damage. You are going that way. Tell that woman she owes me forty denarii, or I will take her to the Magistrate."`,
        opts: [
          { label: () => 'Take his demand to the beekeeper', run: () => 'He makes you repeat the message, to be sure you have the amount right.' },
          { label: () => 'Taste his grape juice first', run: t => { t.tasted = true; taleCheer(2); return 'It is the best in the province, and it tastes of honey. The bees are plainly improving it. You say nothing, and take his demand to the beekeeper.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He goes back to shouting at the boy.' },
        ] },
      { mark: 'The bee garden', title: "The beekeeper's answer",
        text: t => `<b>Albia</b> the beekeeper listens to the demand without stopping her work. "Forty denarii? His wine was sour until my bees got into it${t.tasted ? ', as you know, since you have tasted it' : ''}. Tell him he owes me forty, for all the honey his vats have had from my bees these six years. And tell him" - she seems to be enjoying herself - "that he could come and say it to me himself, as he did last year, and the year before. Both times he stayed for supper."`,
        opts: [
          { label: () => 'Take her whole answer back to him (coin, morale)', go: 'end', run: (t, id) => { t.end = 'supper'; const n = taleCoin(id, 16); taleCheer(5); return `Sergius hears it, turns red, and calls for a clean tunic: he is going to supper. He gives you a jar of wine and <b class="gold num">${n}</b> denarii to keep quiet about it. Your men tell everybody: morale +5.`; } },
          { label: () => 'Rule that each owes the other forty (coin, Magistrate favour)', go: 'end', run: (t, id) => { t.end = 'quits'; const n = taleCoin(id, 20); favor('magistrate', 2); return `You rule that the two debts cancel out. It is fair, and both of them are furious. Together they pay you <b class="gold num">${n}</b> denarii to go away. The Magistrate is glad to be spared a court case about bees: favour +2.`; } },
          { label: () => 'Buy wine and honey from both (30 denarii; rest, morale)', ok: () => G.denarii >= 30, go: 'end', run: t => { G.denarii -= 30; t.end = 'supper'; taleTire(-12); taleCheer(8); return 'Your men eat honey on fresh bread and drink the wine. They are less tired, and morale is +8. As you leave, you see Sergius in a clean tunic, walking to the bee garden with a jar of wine.'; } },
        ] },
    ] },

  // ---- the fishers' huts, and the bones of a whale ----
  whale: { name: 'The jawbone',
    lore: { back: { 'The bones of a whale': 'The jawbone is back in its place. The fishers leave it the first fish of every catch.', "The fishers' huts": 'The fishing boats go out again.' },
      carted: { 'The bones of a whale': "Every bone has been taken away to the governor's garden. Only a hollow in the sand is left.", "The fishers' huts": 'Half the boats no longer go out.' },
      cast: { 'The bones of a whale': 'The jawbone is back in its place. The governor has a plaster copy.', "The fishers' huts": 'The fishing boats go out again.' } },
    steps: [
      { mark: "The fishers' huts", who: 'The fishers', title: 'The boats are not going out',
        text: () => `It is perfect fishing weather, but every boat is pulled up on the beach and the nets are dry. An old woman, <b>Mamma Tutia</b>, speaks for the whole village. "Somebody has taken the jawbone from the whale skeleton along the shore. We do not go out to sea unless the whale is whole. Do not ask me why: my grandmother did not know either. Go and see who took it."`,
        opts: [
          { label: () => 'Go and look at the whale', run: () => 'They give you dried fish for the journey. It is all they have until the boats go out again.' },
          { label: () => 'Ask why the whale matters', run: t => { t.asked = true; return 'She says the whale washed up in the year of the great storm, the only year the village lost no boats. Since then nobody has dared to fish without it. You go to look.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'She spits on the ground and turns away.' },
        ] },
      { mark: 'The bones of a whale', title: 'The man who took the jawbone',
        text: t => `A cart stands among the whale's ribs, with the huge jawbone packed in straw on it. A Greek in a clean tunic is measuring the rest of the skeleton. He is <b>Master Pollio</b>, and he has a letter from the governor: the whole skeleton is to be taken away and set up in the governor's garden. When you tell him the fishers will not go to sea without it, he shrugs. "They are fishermen. They will fish${t.asked ? '. A storm is only weather. It has nothing to do with a whale' : ''}."`,
        opts: [
          { label: () => 'Put the jawbone back (fame; Magistrate favour -3)', go: 'end', run: t => { t.end = 'back'; favor('magistrate', -3); taleCheer(4); G.fame += 2; return 'Your men lift the jawbone out of his cart while he shouts and waves the governor\'s letter. They put it back where it lay. By the time you pass the huts again, the boats are going out. The governor will hear who stopped him: Magistrate favour -3, fame +2, morale +4.'; } },
          { label: () => 'Help him load the rest (coin, tiring)', go: 'end', run: (t, id) => { t.end = 'carted'; const n = taleCoin(id, 30); taleTire(8); return `Your men spend the day loading the rest of the skeleton onto his carts. He pays <b class="gold num">${n}</b> denarii. The fishers will not go to sea now. You go home by a road that does not pass their huts.`; } },
          { label: () => 'Offer him a plaster copy instead (may fail)', go: 'end', run: (t, id) => {
            if (chance(clamp(0.35 + bestWits() * 0.03, 0.35, 0.9))) { t.end = 'cast'; const n = taleCoin(id, 18); G.fame += 2; return `Your men suggest making a plaster copy of the skeleton for the governor. Pollio objects, until they point out that plaster does not rot or smell. He takes the copy and pays <b class="gold num">${n}</b> denarii for the idea. The jawbone goes back, and the boats go out. Fame +2.`; }
            t.end = 'back'; taleTire(6); return 'The plaster will not set in the damp sea air, and by evening there is only white mud. Pollio goes off to town to buy better plaster. While he is gone your men put the jawbone back, and the boats go out. He will not return before winter.'; } },
        ] },
    ] },

  // ---- the gallows, and the fort ----
  gallows: { name: 'The man on the barrel',
    lore: { freed: { 'The gallows': 'The gallows is empty. Naso the clerk went free.', 'The fort': 'The fort has a new quartermaster. The old one was caught stealing.' },
      cut: { 'The gallows': 'A cut rope hangs here. The clerk you cut down was never caught.' }, hanged: { 'The gallows': 'Naso the clerk was hanged here. He said to the end that he was no thief.' } },
    steps: [
      { mark: 'The gallows', who: 'A man with a rope round his neck', title: 'The man on the barrel',
        text: () => `A man is standing on a barrel under the gallows, with his hands tied and the rope already round his neck. The hangman has gone to eat and left him there. "Please do not kick the barrel," he says. "I am <b>Naso</b>, the pay-clerk at the fort. The pay for forty soldiers was stolen from the chest, and I am to hang for it at sunset tomorrow. I did not take it. The quartermaster did. Go to the fort and make him show you his account book. It will prove it."`,
        opts: [
          { label: () => 'Go to the fort and ask', run: () => 'He thanks you as well as he can with a rope round his neck. You leave him standing on his barrel.' },
          { label: () => 'Cut him down and let him run (Magistrate favour -5)', go: 'end', run: t => { t.end = 'cut'; favor('magistrate', -5); taleCheer(5); return 'You cut the rope, and he runs off into the bushes. Now nobody will ever know whether he stole the pay. Your men like it: morale +5. The Magistrate, whose prisoner he was, does not: favour -5.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He watches you until you are out of sight.' },
        ] },
      { mark: 'The fort', title: 'The quartermaster',
        text: () => `The quartermaster of the fort is a well-fed man called <b>Sulca</b>, wearing new boots. He is friendly, but he will not talk about the stolen pay, and he says his account book is locked away by order of the centurion. As you leave, he walks beside you and offers a bribe: the fort buys a lot of oil, leather and wine, and your school could have the contract, if you forget about the clerk.`,
        opts: [
          { label: () => 'Accuse him in front of the centurion (surer with more fame)', run: t => {
            if (chance(clamp(0.4 + G.fame / 2000, 0.4, 0.85))) { t.proof = true; return 'The centurion does not like gladiators, but he likes being robbed even less, and the soldiers whose pay was stolen are listening. He has the strongbox opened. There are two account books in it, and they prove that Sulca took the money. Sulca is locked up, and you are given a sealed order telling the hangman to free Naso.'; }
            t.proof = false; return 'The centurion listens, and then has you shown out. But he has begun to doubt Sulca. A soldier catches up with you on the road, carrying a note for the hangman. It orders a delay of three days. It is not a pardon.'; } },
          { label: () => 'Steal the account book tonight (surer with a clever man)', run: t => {
            if (chance(clamp(0.3 + bestWits() * 0.035, 0.3, 0.9))) { t.proof = true; return `<b>${taleLead().name}</b> climbs in by the latrine window and finds the account book under Sulca's mattress. It shows, in Sulca's own handwriting, that he stole the pay a little at a time over two years. You have the proof.`; }
            t.proof = false; taleTire(10); return 'The window is too narrow. Your man is not caught, but he comes back with nothing, and by morning Sulca has doubled his guard. All you can take to the hangman is your own word.'; } },
          { label: () => 'Take the bribe and forget the clerk (coin, morale -4)', go: 'end', run: (t, id) => { t.end = 'hanged'; const n = taleCoin(id, 45); favor('magistrate', 2); taleCheer(-4); return `You accept the contract. Sulca pays <b class="gold num">${n}</b> denarii in advance, in coin that plainly came from the pay chest. Your men know what it was for: morale -4. At sunset the next day, Naso is hanged. Magistrate favour +2.`; } },
        ] },
      { mark: 'The gallows', title: 'Back at the gallows',
        text: t => t.proof ? `The hangman reads the order, grumbles about losing his fee, and takes the rope off. Naso sits down on the barrel, because his legs will not hold him. His wife and two brothers came to watch him die, and brought the money they had saved for his gravestone. They offer it to you instead.`
          : `The hangman reads what you have brought. It is not enough to free Naso, he says. But he is a poor man, and he could be paid to let him go. Naso is still on the barrel. His wife and two brothers are there, with the money they had saved for his gravestone.`,
        opts: [
          { label: t => t.proof ? "Take the family's money (coin)" : "Bribe the hangman with the family's money", go: 'end', run: (t, id) => { t.end = 'freed'; const n = t.proof ? taleCoin(id, 30) : 0; return t.proof ? `They give you <b class="gold num">${n}</b> denarii in small coins, and would be ashamed if you refused. Naso goes free.` : 'It takes all the family has. The hangman declares that the rope has rotted, and lets Naso go. By the time the fort finds out the truth about Sulca, Naso is far away.'; } },
          { label: t => t.proof ? 'Take nothing (fame, Temple favour)' : 'Bribe the hangman yourself (25 denarii; fame, Temple favour)', go: 'end', run: t => { t.end = 'freed'; if (!t.proof) G.denarii -= Math.min(G.denarii > 0 ? G.denarii : 0, 25); G.fame += 3; favor('temple', 2); return `${t.proof ? 'You let the family keep their money' : 'You pay the hangman twenty-five denarii yourself, and let the family keep their money'}. Naso goes free, and the story is all over town before you are home. Fame +3, Temple favour +2.`; } },
          { label: () => 'Take Naso into your school', ok: () => G.roster.length < capacity(), go: 'end', run: (t, id) => { t.end = 'freed'; const g = taleRecruit('Naso', taleBudget(18 + taleTier(id) * 2, -3), null, 'A pay-clerk taken down off the gallows barrel, who would not go back to the fort.'); g.morale = 85; return `Naso goes free, but he cannot go back to the fort: nobody there will forgive him for being right. <b>${g.name}</b> joins your school. He is no fighter yet, but he stood a day and a night on that barrel without falling, and that takes nerve.`; } },
        ] },
    ] },

  // ---- the lime kiln, and the great quarry ----
  kiln: { name: 'The fire that must not go out',
    lore: { round: { 'The great quarry': 'There is a face in the rock here. The quarrymen cut round it.', 'The lime kiln': 'The kiln fire has burned for years without going out. Once it nearly did.' },
      broken: { 'The great quarry': 'The face in the rock has been split. The quarrymen will not look at the place.', 'The lime kiln': 'The kiln fire has burned for years without going out.' },
      out: { 'The lime kiln': 'The kiln fire has gone out. They are waiting for a priest to light it again.', 'The great quarry': 'There is a face in the rock here. Nobody will cut near it.' } },
    steps: [
      { mark: 'The lime kiln', who: 'The lime burner', title: 'The fire that must not go out',
        text: () => `The lime burner, <b>Fuscus</b>, is burning his own fence rails to keep his kiln alight. "This fire has burned for nineteen years. My father lit it. If it goes out, the kiln is ruined, and I would have to build a new one. The quarry has sent me no stone for eight days, and no word why. I have two days of stone left, and I cannot leave the fire. Go to the quarry and find out what is wrong."`,
        opts: [
          { label: () => 'Go and ask at the quarry', run: () => 'He nods his thanks, without taking his eyes off the fire.' },
          { label: () => 'Leave two men to help him, and go (keeps the fire safer)', run: t => { t.help = true; taleTire(5); return 'He is not sure he trusts your men with his fire. Then he shows them exactly how to feed it. The rest of you go to the quarry.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He throws another rail on the fire.' },
        ] },
      { mark: 'The great quarry', title: 'The face in the rock',
        text: () => `Nobody is working at the quarry. The quarrymen are sitting and staring at the east wall, and the overseer, <b>Blaesus</b>, has shouted himself hoarse. Eight days ago a block of stone fell away and left the shape of a face in the rock behind it: closed eyes, a mouth, a beard, as tall as a door. Nobody carved it. The men think it is a god. The best stone in the quarry lies behind it, and they refuse to cut through it.`,
        opts: [
          { label: () => 'Tell them to cut round the face (Temple favour, fame)', go: 'end', run: t => { t.end = 'round'; favor('temple', 5); G.fame += 2; return 'Blaesus complains that it wastes forty feet of his best stone. But the men agree to it, and go back to work. The first cartload reaches the kiln with a day to spare, and the fire is saved. The priests send someone to look at the face. Temple favour +5, fame +2.'; } },
          { label: t => t.help ? 'Have your men carry stone to the kiln (coin, very tiring)' : 'Have your men carry stone to the kiln (coin, very tiring; may not be enough)', go: 'end', run: (t, id) => { t.end = t.help ? 'round' : 'out'; taleTire(14); const n = taleCoin(id, 26); return t.help ? `Your men carry loose stone on their backs, eight miles to the kiln. With your two men already helping there, it keeps the fire going for four more days. By then the quarrymen have agreed to cut somewhere else, and the fire is saved. Fuscus pays <b class="gold num">${n}</b> denarii.` : `Your men carry loose stone on their backs, eight miles to the kiln, and Fuscus pays <b class="gold num">${n}</b> denarii for it. But one load is not enough. The quarry is still idle when it is used up, and on the tenth night the fire goes out.`; } },
          { label: () => 'Split the face yourself (coin; Temple favour -5, morale -3)', go: 'end', run: (t, id) => { t.end = 'broken'; const n = taleCoin(id, 38); favor('temple', -5); taleCheer(-3); return `Blaesus pays you <b class="gold num">${n}</b> denarii to be the one who breaks the face. It splits along the mouth. The quarrymen go back to work, and the fire is saved, but they will not speak to you, and your own men are uneasy: morale -3. Temple favour -5.`; } },
        ] },
    ] },

  // ---- the huts on stilts, and the bog oak ----
  bog: { name: 'The bog man',
    lore: { buried: { 'The bog oak': "The man from the bog is buried here. A child's wooden horse lies on his grave." }, torc: { 'The bog oak': 'The peat here has been dug up and left open. The body is gone.' },
      kept: { 'The bog oak': 'The man from the bog still lies here in the peat. A child brings him milk.', 'The huts on stilts': 'The children here are not afraid of the marsh. Their mothers are.' } },
    steps: [
      { mark: 'The huts on stilts', who: 'The marsh people', title: 'The bog man',
        text: () => `The marsh people do not like strangers, but a woman comes straight to you in her boat. She is worried about her daughter, <b>Uisca</b>, who is seven. Every evening the girl goes out into the marsh and comes back at dawn, and will only say that she has been "looking after him". The other children say there is a man lying in the bog by the black oak, who never gets up. The men of the village are too afraid to go and see.`,
        opts: [
          { label: () => 'Go to the bog oak', run: () => 'She gives you a bundle of reeds to lay over the soft ground, so you can cross it safely.' },
          { label: () => 'Ask the child about him', run: t => { t.child = true; return 'Uisca looks you over and decides to trust you. "He is cold," she says. "He has been asleep a long time, and nobody tucked him in." She points the way, and tells you to be careful of his hair.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'She goes back in her boat without a word.' },
        ] },
      { mark: 'The bog oak', title: 'The man in the bog',
        text: t => `Under the roots of the black oak, a dead man lies on his side in the peat. The bog has preserved him: he is dark and hard as wood, with every hair of his red beard still in place and a cord round his neck. He was killed here long before the town was built. The child has put a blanket over him and a bowl of milk by his head${t.child ? ', and has combed his hair' : ''}. On his arm is a thick ring, black with peat, but gold where the blanket has rubbed it.`,
        opts: [
          { label: () => 'Bury him properly (Temple favour, fame)', go: 'end', run: t => { t.end = 'buried'; taleTire(6); favor('temple', 4); G.fame += 2; return 'You bury him on dry ground near the oak, with the gold ring still on his arm and the blanket over him. Uisca asks whether he will be warm now, and you tell her yes. She leaves her wooden horse on the grave. That night the marsh people send food to your fire, which they have never done for strangers. Temple favour +4, fame +2.'; } },
          { label: () => 'Take the gold ring (coin; morale -6, Temple favour -3)', go: 'end', run: (t, id) => { t.end = 'torc'; const n = taleCoin(id, 60); taleCheer(-6); favor('temple', -3); return `The ring will not come off over his hand, so you have to cut it free. None of your men will do it, and you do it yourself. A goldsmith pays <b class="gold num">${n}</b> denarii for it. The child is told that he woke up and went home, and she does not believe it. Your men are uneasy: morale -6. Temple favour -3.`; } },
          { label: () => 'Leave him, and tell the village he is harmless (morale)', go: 'end', run: t => { t.end = 'kept'; taleCheer(5); const g = taleLead(); g.xp = (g.xp || 0) + 2; return `You cover him with peat again, leaving his face clear as the child had it, and tell the village he is only a dead man and can hurt nobody. They are less afraid. Your men are pleased with how it ended: morale +5, and <b>${g.name}</b> gains a little experience.`; } },
        ] },
    ] },

  // ---- the old arena, and the old arch ----
  sweeper: { name: 'The last games',
    lore: { held: { 'The old arena': 'Old Hirpus still sweeps it every morning. Its last games were finished at last, by your men.' }, quiet: { 'The old arena': 'Nobody sweeps it any more. Grass is growing through the sand.' } },
    steps: [
      { mark: 'The old arena', who: 'An old man with a broom', title: 'The man who sweeps the sand',
        text: () => `An old man is sweeping the sand of the old arena, as if there were games next week. There have been no games here for forty years. His name is <b>Hirpus</b>, and he has worked here all his life. "The last games were never finished," he says. "The Magistrate's men broke them up during the seventh fight. The man who gave the games hid the winner's prizes, a palm branch and a purse of money, and buried them under the old arch. He died that winter. If I had the palm, I could finish the games properly. Dig it up and bring it to me."`,
        opts: [
          { label: () => 'Go and dig at the old arch', run: () => 'He tells you exactly where under the arch to dig, and then tells you again to be sure.' },
          { label: () => 'Ask who was winning the last fight', run: t => { t.asked = true; return 'A Thracian called Sagaris was fighting a murmillo whose name he has forgotten, which upsets him. Sagaris had the man down, but the fight was stopped before it was judged. He tells you exactly where under the arch to dig.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He goes back to his sweeping.' },
        ] },
      { mark: 'The old arch', title: 'Under the old arch',
        text: () => `Three feet down you find an old leather bag. Inside is a palm branch made of gilded bronze, as long as an arm, and under it a heavy purse of silver coins: the prize money from forty years ago. The old man asked only for the palm.`,
        opts: [
          { label: () => 'Take him the palm and the purse', run: t => { t.purse = 'his'; return 'You put everything back in the bag and carry it to the old arena.'; } },
          { label: () => 'Take him the palm, and keep the purse (coin)', run: (t, id) => { t.purse = 'yours'; const n = taleCoin(id, 40); return `You keep the purse: <b class="gold num">${n}</b> denarii in old coins. He asked only for the palm, and you carry that to the old arena.`; } },
          { label: () => 'Keep both and go home (coin, morale -3)', go: 'end', run: (t, id) => { t.end = 'quiet'; const n = taleCoin(id, 55); taleCheer(-3); return `You keep the purse and sell the bronze palm: <b class="gold num">${n}</b> denarii in all. The old man never gets his palm, and his games are never finished. Your men think less of it: morale -3.`; } },
        ] },
      { mark: 'The old arena', title: 'The last fight',
        text: t => `Hirpus takes the palm in both hands, and for a moment cannot speak. Then he explains what he needs. The seventh fight must be fought to the end before the games can be closed. He wants two of your men to fight it on his sand, with him as judge${t.asked ? ': one standing in for Sagaris, and one for the man whose name he has forgotten' : ''}. There will be no crowd, and he does not mind.`,
        opts: [
          { label: () => 'Two men fight it properly, with wooden swords (experience, fame)', go: 'end', run: t => { t.end = 'held'; const men = fieldParty().slice(0, 2); men.forEach(g => { g.xp = (g.xp || 0) + 4; g.fatigue = clamp(g.fatigue + 18, 0, 100); }); G.fame += 3; return `${men.length > 1 ? `<b>${men[0].name}</b> and <b>${men[1].name}</b>` : 'Your men'} fight as if the stands were full, and Hirpus judges it as if forty thousand people were watching. He awards the palm and declares the games closed. Both men gain experience, and are tired. The story spreads: fame +3.`; } },
          { label: () => 'Give him a full show with every man (morale, fame)', go: 'end', run: t => { t.end = 'held'; taleCheer(9); taleTire(8); G.fame += 2; return 'Your men put on a whole day of games for one old man: the parade, the salute, and every fight. They enjoy it enormously, and he weeps with happiness all through it. He closes the games at dusk. Morale +9, fame +2, and your men are a little tired.'; } },
          { label: t => t.purse === 'his' ? 'One fight, and he keeps the purse for the arena (most fame, Magistrate favour)' : 'One fight, and give him 30 denarii for the arena (most fame, Magistrate favour)', go: 'end', run: t => { t.end = 'held'; if (t.purse !== 'his') G.denarii -= Math.min(Math.max(0, G.denarii), 30); favor('magistrate', 3); G.fame += 4; return `The fight is fought and judged, and the games are closed. ${t.purse === 'his' ? 'He will not take the purse for himself, but he accepts it to look after the arena.' : 'You leave him thirty denarii to look after the arena.'} An arena that is cared for might hold games again one day, and the Magistrate sends a man to look at it. Fame +4, Magistrate favour +3.`; } },
        ] },
    ] },

  // ---- the shepherds' fold, and the wolf stone ----
  whitewolf: { name: 'The wolf that lies down with the sheep',
    lore: { dog: { "The shepherds' fold": 'An old white dog guards the flock here again.', 'The wolf stone': "Old Mato the shepherd is buried here. His dog visits the grave every evening." },
      left: { 'The wolf stone': "An old white dog lies here on his master's grave." }, killed: { 'The wolf stone': "A shepherd is buried here. His white dog was killed on the grave." } },
    steps: [
      { mark: "The shepherds' fold", who: 'The shepherds', title: 'The wolf that lies down with the sheep',
        text: () => `The shepherds have all gathered at the fold, and they are frightened. At last the youngest explains. Every night for a month, a white wolf has jumped the wall, walked in among the sheep, and lain down with them until dawn. It has never harmed one. When it leaves, the sheep follow it to the gate. "We understand wolves that kill," says the boy. "We do not understand this one. It goes back up to the wolf stone. Kill it for us, before we find out what it is."`,
        opts: [
          { label: () => 'Go up to the wolf stone', run: () => 'They give you a cheese for the journey, and watch you until you are out of sight.' },
          { label: () => 'Wait in the fold tonight and watch it (tiring)', run: t => { t.seen = true; taleTire(6); return 'It comes when the moon rises: a big white animal, lame in one back leg. It walks through the flock as if it were counting the sheep. When a shepherd coughs it turns its head, like an animal that is used to people. At dawn it goes back up the hill to the wolf stone, and you follow it.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'They look at one another. They have no other plan.' },
        ] },
      { mark: 'The wolf stone', danger: true, title: 'At the wolf stone',
        text: t => `The animal is lying at the foot of the wolf stone, on a grave with a shepherd's crook stuck in it. It does not get up. It is not a wolf${t.seen ? ', as you had begun to suspect' : ''}. It is a dog: one of the big white sheepdogs, old now, with a ragged coat and a worn collar. An old shepherd called Mato, who kept the sheep on this hill, died in the spring and was buried here. His dog ran away that night. It has been guarding his grave by day and his sheep by night ever since.`,
        opts: [
          { label: () => 'Take the dog back to the shepherds (coin, morale)', go: 'end', run: (t, id) => { t.end = 'dog'; const n = taleCoin(id, 20); taleCheer(6); return `The dog comes with you once he sees you are going to the sheep. The shepherds are ashamed of having been afraid, and then delighted to have their best sheepdog back. They give you <b class="gold num">${n}</b> denarii. The dog still goes up to the grave every evening, and is back in time to guard the flock. Morale +6.`; } },
          { label: () => 'Leave the dog at the grave, and tell them (fame, Temple favour)', go: 'end', run: t => { t.end = 'left'; favor('temple', 3); G.fame += 2; return 'You leave the dog some bread and go back to tell the shepherds what he is. They listen in silence. That night they leave the gate of the fold open for him, with a bowl of food beside it. Fame +2, Temple favour +3.'; } },
          { label: () => 'Kill it anyway, as they asked (coin, morale -6)', ok: canFightNow, go: 'end', run: (t, id) => { const tr = Math.min(3, taleTier(id)); return wildFight('The white dog of the wolf stone', [questBeast('wolf', tr, 'The white dog', 1.5)], 'rock', 'tale', { tier: tr, day: true }); },
            won: (t, id) => { t.end = 'killed'; const n = taleCoin(id, 32); taleCheer(-6); return `The dog would not leave the grave, so you killed him there. The shepherds pay the <b class="gold num">${n}</b> denarii they promised. One of the older ones recognises the collar, and says nothing. Your men hated doing it: morale -6.`; } },
        ] },
    ] },

  // ---- the broken aqueduct, and the great waterfall ----
  surveyor: { name: "The surveyor's mark",
    lore: { found: { 'The broken aqueduct': 'It is marked out for repair. The governor has been asked to pay for it.', 'The great waterfall': 'Behind the waterfall is a mark cut by the men who built the aqueduct.' },
      guessed: { 'The broken aqueduct': 'It is marked out for repair, from a number that was only a guess.' }, shared: { 'The great waterfall': 'Smugglers use the cave behind the waterfall.' } },
    steps: [
      { mark: 'The broken aqueduct', who: 'A man with a levelling-staff', title: "The surveyor's mark",
        text: () => `A thin man is walking along the broken aqueduct with a measuring staff, muttering numbers. He is <b>Strabo the surveyor</b>, and he has spent a year here at his own expense. "It can be repaired. Only eleven arches are broken. But the governor will not pay unless I can prove the water will still run downhill all the way, and for that I need one number. The men who built the aqueduct cut it into the rock behind the great waterfall. I am fifty-eight and cannot swim. Go there and read it for me. It is at about eye height."`,
        opts: [
          { label: () => 'Go and read it for him', run: () => 'He writes down what the mark will look like, so that you will know it when you see it.' },
          { label: () => 'Ask what your school gains (more Guild favour)', run: t => { t.paid = true; return 'He had not thought about that. Then he has an answer: the repair work would go to the Guild\'s builders, and the Guild remembers who finds it work. He promises to tell them it was you. He writes down what the mark will look like.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'He has gone back to his numbers before you have turned away.' },
        ] },
      { mark: 'The great waterfall', danger: true, title: 'Behind the waterfall',
        text: (t, id, c) => `Behind the waterfall there is a dry cave, as Strabo said. But it is in use. There is a fire in it, and bales and jars of untaxed goods, and the smugglers who own them. They carry goods up the river by night, and have hidden them here for years. The mark you need is cut into the back wall, behind their stores. <span class="bad">${skulls(taleTier(id))}</span>${sizeUp(c, () => { const tr = taleTier(id); return [questBoss(tr, 'The smugglers\' captain')].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))); })}`,
        opts: [
          { label: () => 'Fight the smugglers (coin, Guild and Magistrate favour)', ok: canFightNow, go: 'end', run: (t, id) => { const tr = taleTier(id); return wildFight('Smugglers behind the fall', [questBoss(tr, 'The smugglers\' captain')].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))), 'rock', 'tale', { tier: tr, day: true }); },
            won: (t, id) => { t.end = 'found'; const n = taleCoin(id, 40); favor('guild', t.paid ? 8 : 6); favor('magistrate', 3); return `With the smugglers beaten, you find the mark on the back wall: a line, a number, and the initials of the man who cut it. The goods the smugglers leave behind are worth <b class="gold num">${n}</b> denarii. Strabo has his number, and the aqueduct can be repaired. Guild favour +${t.paid ? 8 : 6}, Magistrate favour +3.`; } },
          { label: () => 'Pay the smugglers to let you read it (40 denarii; Guild favour)', ok: () => G.denarii >= 40, go: 'end', run: t => { G.denarii -= 40; t.end = 'found'; favor('guild', t.paid ? 7 : 5); G.fame += 1; return `The smugglers think it very funny that anyone would pay to read a number off a rock, but they take the money and even hold the torch for you. Strabo has his number, and the aqueduct can be repaired. Guild favour +${t.paid ? 7 : 5}, fame +1.`; } },
          { label: () => 'Go back and give him a guess (may fail)', go: 'end', run: (t, id) => {
            if (chance(clamp(0.3 + bestWits() * 0.03, 0.3, 0.8))) { t.end = 'guessed'; favor('guild', 3); return 'Your cleverest man measures the height of the waterfall by pacing it out, and works out a number. Strabo checks it three ways and finds that it agrees with his own figures. He accepts it. It may even be right. Guild favour +3.'; }
            t.end = 'shared'; favor('guild', -2); return 'He can tell at once that the number is a guess: after a year of measuring, he knows roughly what it should be. He thanks you politely and goes back to his work. The aqueduct stays broken. Guild favour -2.'; } },
        ] },
    ] },

  // ---- the villa, and the salt pans ----
  cook: { name: "The lady's cook",
    lore: { free: { 'A villa in its garden': 'The lady has a new cook, and buys her fish sauce from her old one.', 'The salt pans': 'Syrus, a free man now, makes the best fish sauce in the province here.' },
      taken: { 'A villa in its garden': 'Syrus the cook was brought back here by force. His cooking is not what it was.' }, jar: { 'The salt pans': 'Syrus the runaway cook makes fish sauce here, under another name.' } },
    steps: [
      { mark: 'A villa in its garden', who: 'The lady of the villa', title: "The lady's cook",
        text: () => `The lady of the villa, <b>Domitia</b>, speaks to you in her garden. The governor is coming to dinner in nine days, and she has no cook. "My cook Syrus worked in my kitchen for thirty years. A month ago he walked out, and took the recipe for his fish sauce with him. That sauce is the only reason important people dine here. I am told he is at the salt pans, making it for anyone who will pay. Go there and bring my cook back."`,
        opts: [
          { label: () => 'Go to the salt pans', run: () => 'She has your men given a meal before you go. It is cold, and not good.' },
          { label: () => 'Ask why he left', run: t => { t.asked = true; return '"I cannot imagine," she says, but she looks as if she knows very well. Your men are given a cold meal, and you set out.'; } },
          { label: () => 'Refuse', go: 'wait', run: () => 'She has already turned back to her roses.' },
        ] },
      { mark: 'The salt pans', title: 'The cook at the salt pans',
        text: t => `He is easy to find: a row of vats in the sun, and a strong smell of fish. <b>Syrus</b> is a small bald man, and he is perfectly happy here. "She set me free eleven years ago, in front of witnesses. But she has never given me the paper that proves it${t.asked ? ', and she knows that' : ''}. Without the paper I get no wages. I am a free man who is treated as a slave. Here I am paid for every jar. Tell her this: if she gives me my paper, I will supply her with sauce."`,
        opts: [
          { label: () => 'Take his terms to the lady (coin, Guild favour)', go: 'end', run: (t, id) => { t.end = 'free'; const n = taleCoin(id, 24); favor('guild', 3); return `It takes her a day to agree, but she signs the paper that makes Syrus legally free. She will not have him back in her house. But the governor gets his fish sauce, bought from Syrus at a fair price, and she pays you <b class="gold num">${n}</b> denarii for arranging it. Guild favour +3.`; } },
          { label: () => 'Take him back by force (more coin; morale -3, Magistrate favour -2)', go: 'end', run: (t, id) => { t.end = 'taken'; const n = taleCoin(id, 34); favor('magistrate', -2); taleCheer(-3); return `He does not resist. He packs his knives and comes. Domitia pays you <b class="gold num">${n}</b> denarii. But he cooks badly for her on purpose, and the governor's dinner is a disappointment. People also remember that she freed him in front of witnesses, and they talk. Your men dislike it: morale -3. Magistrate favour -2.`; } },
          { label: () => 'Buy her a jar, and say you could not find him (25 denarii; coin, morale)', ok: () => G.denarii >= 25, go: 'end', run: (t, id) => { G.denarii -= 25; t.end = 'jar'; const n = taleCoin(id, 26); taleCheer(4); return `You buy a jar of his sauce and tell Domitia that the cook could not be found. She does not believe you, but she tastes the sauce and decides not to argue. She pays <b class="gold num">${n}</b> denarii. Syrus gave you a second jar for nothing, and your men eat well all week: morale +4.`; } },
        ] },
    ] },
};

// The places where a story stands just now: somebody waiting, or the next place it leads.
function taleSites() {
  if (typeof G === 'undefined' || !G || !G.dynasty) return [];
  const B = taleBook(), out = [];
  for (const id in TALES) {
    const t = B[id] || { step: 0 };
    if (t.done || (t.wait && t.wait > G.day)) continue;
    if (TALES[id].saga && !(G.dynasty.saga && G.dynasty.saga.ch === TALES[id].saga)) continue;      // (a story of the main story stands open only at its chapter: saga.js)
    const S = TALES[id].steps[t.step], p = S && landmarkAt(S.mark);
    if (!p) continue;
    out.push({ id: 't_' + id, kind: 'tale', x: p.x, y: p.y, tier: clamp(wildTier(p.x, p.y), 1, 5), name: t.step ? S.mark : S.who, fixed: true, tale: id, waiting: !t.step, danger: S.danger ? taleTier(id) : 0 });
  }
  return out;
}
// The stories in hand: begun, and not ended.
const talesOpen = () => Object.keys(TALES).filter(id => { const t = taleBook()[id]; return t && t.step > 0 && !t.done; });
// What a landmark has to say for itself once a story has ended there.
function taleLore(name) {
  if (typeof G === 'undefined' || !G || !G.dynasty) return '';
  const B = taleBook();
  for (const id in TALES) { const t = B[id], L = t && t.done && TALES[id].lore && TALES[id].lore[t.end]; if (L && L[name]) return L[name]; }
  return '';
}
// Moves a story on: to its next place, to its end, or aside for a few days if the school would not hear it.
function taleMove(id, go) {
  const t = taleOf(id), T = TALES[id], sid = 't_' + id, M = wildMap();
  if (go === 'wait') { t.wait = G.day + 6; delete M.marks[sid]; return ''; }
  if (go === 'end' || (typeof go !== 'number' && t.step + 1 >= T.steps.length)) {
    t.done = G.day; delete M.marks[sid]; delete M.seen[sid];
    log(`${T.name}: the matter is closed.`, 'gold');
    return '';
  }
  t.step = typeof go === 'number' ? go : t.step + 1; delete t.wait;
  M.seen[sid] = 1; wildMark(sid, 'tale');
  return ` <span class="gold">${T.steps[t.step].mark} is marked on your map.</span>`;
}
const taleCtx = c => { const id = c && TALES[c.tid] ? c.tid : Object.keys(TALES)[0], t = taleOf(id), T = TALES[id]; return { id, t, T, S: T.steps[Math.min(t.step, T.steps.length - 1)] }; };
let taleTitle = 'A story of the place';
const TALE_EVENT = {
  auto: true, wild: true, can: () => !!G.field,
  make: () => ({ tid: Object.keys(TALES).find(id => !taleOf(id).done) || Object.keys(TALES)[0] }),
  text: c => { const { id, t, S } = taleCtx(c); return S.text(t, id, c); },
  opts: [0, 1, 2].map(i => ({
    label: c => { const { id, t, S } = taleCtx(c); return S.opts[i].label(t, id); },
    ok: c => { const { id, t, S } = taleCtx(c), o = S.opts[i]; return !o.ok || !!o.ok(t, id); },
    run: c => {
      const { id, t, S } = taleCtx(c), o = S.opts[i]; c.was = S.title; const out = o.run(t, id);
      if (G.field && G.field.fight && G.field.fight.win === 'tale') { G.field.fight.tid = id; G.field.fight.opt = i; return out; }      // it comes to blows: the story moves on if the school wins
      return out + taleMove(id, o.go);
    },
  })),
};
Object.defineProperty(TALE_EVENT, 'title', { enumerable: true, get() { const pe = typeof G !== 'undefined' && G && G.pendingEvent; if (pe && pe.id === 'wTale') taleTitle = pe.c.was || taleCtx(pe.c).S.title; return taleTitle; } });
addEvents({ wTale: TALE_EVENT });
SITE_EVENT.tale = 'wTale';
WILD_WINS.tale = F => {
  if (!TALES[F.tid]) return ['It is done.'];
  const t = taleOf(F.tid), o = TALES[F.tid].steps[t.step].opts[F.opt || 0], lines = [o.won ? o.won(t, F.tid, F) : 'It is done.'], more = taleMove(F.tid, o.go);
  if (more) lines.push(more.trim());
  return lines;
};
WILD_LOSSES.tale = F => { if (!TALES[F.tid]) return ''; const t = taleOf(F.tid), o = TALES[F.tid].steps[t.step].opts[F.opt || 0]; return o.lost ? o.lost(t, F.tid, F) : ''; };

// =====================================================================================================
// WHAT A PLACE IS GOOD FOR
// Every landmark has a use of its own, to be had by walking up to it: bread at the mill, a soak at the hot
// spring, a day's drill with the garrison at the fort, the long view from the eagle rock. Each can be had
// again after a while (cool, in weeks), some cost a few denarii, and some take the rest of the week (week: how
// the men spend it). How a story ended at a place changes what the place will do for you afterwards:
// alt['story.ending'] is laid over the use, and off says why there is nothing to be had there any more.
//   fx: rest (fatigue off), tire (fatigue on), heal (share of health), cheer (spirits), xp (each fit man),
//       mend (a day off one man's wound), coin [low, high], favor [patron, n], fame, see (how far the fog
//       lifts), bless (the temple's blessing, until the next games)
// =====================================================================================================
const taleEnd = id => { const t = (typeof G !== 'undefined' && G && G.dynasty && wildMap().tales || {})[id]; return t && t.done ? t.end || '' : ''; };
const LAND_USE = {
  'The great oak': { verb: 'Rest in its shade', what: 'An hour on your backs under the oldest tree in the province.', fx: { rest: 10, cheer: 2 },
    alt: { 'oak.stands': { what: 'An hour under the oak. Senna brings water from the spring, and will take nothing for it.', fx: { rest: 14, cheer: 5 } }, 'oak.felled': { what: 'There is less shade than there was, and the men look at the stump of the great limb.', fx: { rest: 6 } } } },
  'A villa in its garden': { verb: 'Dine in the yard', cost: 15, cool: 2, what: 'The lady does not have gladiators indoors, but her kitchen feeds them in the yard for a price.', fx: { rest: 8, cheer: 6, heal: 0.05 },
    alt: { 'cook.taken': { what: 'Syrus cooks it, without a word. It is correct in every particular.', fx: { rest: 8, cheer: 2, heal: 0.05 } }, 'cook.free': { cost: 20, what: 'The new cook is no Syrus, and the lady charges more to make up for the fish sauce she has to buy.', fx: { rest: 8, cheer: 4, heal: 0.05 } } } },
  'The old arch': { verb: 'Read the names cut in it', cool: 5, what: 'Legions, consuls, and under them forty years of gladiators who scratched their own.', fx: { cheer: 4 } },
  'The wine press': { verb: 'Buy wine for the men', cost: 12, cool: 2, what: 'New wine, from the vat, in whatever will hold it.', fx: { cheer: 8 },
    alt: { 'vintner.supper': { cost: 8, what: 'Sergius is in a generous temper these days. It tastes of thyme honey.', fx: { cheer: 10 } }, 'vintner.quits': { cost: 14, what: 'Sergius remembers who cost him forty denarii. He sells, at his price.', fx: { cheer: 8 } } } },
  'The fallen colossus': { verb: 'Train in its shadow', week: 'forage', cool: 6, what: 'A week of drill between the fingers of an emperor. It puts things in proportion.', fx: { xp: 2, tire: 10 } },
  'An old battlefield': { verb: 'Glean the field', week: 'forage', cool: 8, what: 'A week turning the furrows for what the plough has missed.', fx: { coin: [8, 26], cheer: -2 } },
  'The bee garden': { verb: 'Buy honey for the wounds', cost: 15, cool: 3, what: 'Nothing closes a cut like it. The keeper is never stung; your men are.', fx: { heal: 0.1, mend: 1 },
    alt: { 'vintner.supper': { cost: 10, what: 'Albia is in a generous temper these days.', fx: { heal: 0.12, mend: 1 } } } },
  'The mill': { verb: 'Buy bread', cost: 10, what: 'New bread from the mill oven, eaten on the mill-race wall.', fx: { rest: 12, cheer: 3 },
    alt: { 'miller.stayed': { cost: 5, what: 'Varia runs it alone now, and the bread is better. Half price, to the school that brought her the news.', fx: { rest: 15, cheer: 4 } },
      'miller.dragged': { cost: 5, what: 'Gnaeus serves you himself, at half price, and does not meet your eye.', fx: { rest: 12, cheer: 3 } }, 'miller.home': { cost: 5, what: 'Gnaeus serves you himself, at half price, and asks after nobody.', fx: { rest: 12, cheer: 4 } } } },
  'A wreck on the strand': { verb: 'Pick over the wreck', cool: 6, what: 'The sea brings something in on most tides.', fx: { coin: [3, 12] },
    alt: { 'beacon.dark': { what: 'There are two hulks now, and the second has hardly been touched.', fx: { coin: [10, 30], cheer: -3 } }, 'beacon.lit': { what: 'With the beacon lit, little comes ashore here any more.', fx: { coin: [1, 5] } } } },
  'The beacon': { verb: 'Warm yourselves at the keeper\'s fire', what: 'He is glad of anybody to talk to.', fx: { rest: 10 },
    alt: { 'beacon.lit': { what: 'Mettius will not hear of your passing without sitting down. There is no warmer place on the coast.', fx: { rest: 18, heal: 0.06, cheer: 3 } }, 'beacon.dark': { off: 'The beacon is cold, and the keeper has gone inland.' } } },
  'The bones of a whale': { verb: 'Take a sliver of bone for luck', cool: 5, what: 'Every fisherman on the coast carries one.', fx: { cheer: 4 },
    alt: { 'whale.carted': { off: 'There is nothing here now but a hollow in the sand.' }, 'whale.back': { what: 'The fishers have left the first fish of the catch between the ribs. They would want you to have it.', fx: { cheer: 5, heal: 0.04 } } } },
  "The fishers' huts": { verb: 'Buy fish', cost: 12, what: 'Off the boat, split and grilled on the shingle.', fx: { rest: 8, heal: 0.08 },
    alt: { 'whale.back': { cost: 6, what: 'The boats are out again, and they know whose doing that was.', fx: { rest: 10, heal: 0.1 } }, 'whale.cast': { cost: 6, what: 'The boats are out again, and they know whose doing that was.', fx: { rest: 10, heal: 0.1 } }, 'whale.carted': { cost: 18, what: 'Half the boats are drawn up for good. What fish there is, is dear.', fx: { rest: 8, heal: 0.06 } } } },
  'The charcoal burners': { verb: 'Sit at their fire', what: 'Black men, black dogs, and the best-kept fire in the forest.', fx: { rest: 8, cheer: 1 } },
  "The hunters' lodge": { verb: 'Buy game', cost: 15, cool: 2, what: 'Venison, hung a week. They will not sell the liver.', fx: { heal: 0.1, cheer: 4 } },
  'A burnt village': { verb: 'Search the ash', cool: 10, what: 'Somebody always buried something under the hearth.', fx: { coin: [4, 16], cheer: -3 },
    alt: { 'watch.back': { verb: 'Stand a moment at the grave', cool: 4, what: 'One grave in the ash has a stone on it. Your men put it there.', fx: { cheer: 4 } }, 'watch.oath': { verb: 'Stand a moment at the grave', cool: 4, what: 'One grave in the ash has a stone on it.', fx: { cheer: 4 } } } },
  'The great quarry': { verb: 'Lift stone with the quarrymen', week: 'forage', cool: 6, what: 'A week on the benches, paid by the block. It makes shoulders.', fx: { xp: 1, coin: [8, 18], tire: 16 },
    alt: { 'kiln.broken': { off: 'The quarrymen will not work beside the men who put the wedge in.' }, 'kiln.round': { what: 'A week on the benches, paid by the block, and the overseer adds something for old times.', fx: { xp: 1, coin: [12, 24], tire: 16 } } } },
  'The lime kiln': { verb: 'Dry out by the kiln', what: 'It has been alight for nineteen years, and it is warm for forty paces round.', fx: { rest: 10 },
    alt: { 'kiln.out': { off: 'The kiln is cold. They are waiting on a priest to light it again.' }, 'kiln.round': { what: 'Fuscus clears his own bench for you, and has bread sent for.', fx: { rest: 14, cheer: 3 } } } },
  'The unfinished columns': { verb: 'Wrestle among the columns', cool: 3, what: 'Flat drums of marble, the right height to throw a man over.', fx: { cheer: 5, tire: 5 } },
  'The watchtower': { verb: 'Ask what they have seen', cool: 4, what: 'Two men and a long view north: they know what has moved on every road for a week.', fx: { see: 320 },
    alt: { 'watch.back': { what: 'Rufio comes down the ladder himself, and tells you everything he has seen and a good deal he has guessed.', fx: { see: 460, cheer: 2 } }, 'watch.gone': { what: 'One man cannot watch every way at once. He tells you what he can.', fx: { see: 220 } }, 'watch.oath': { what: 'One man cannot watch every way at once. He tells you what he can.', fx: { see: 220 } } } },
  'The hot spring': { verb: 'Soak the road out of them', week: 'scout', cool: 3, what: 'The rest of the week in water as hot as a man can bear.', fx: { rest: 30, heal: 0.14, mend: 1 },
    alt: { 'miller.stayed': { what: 'The rest of the week in the hot water. Gnaeus the miller moves over to make room, and explains at length how happy he is.', fx: { rest: 30, heal: 0.14, mend: 1, cheer: 3 } } } },
  'The eagle rock': { verb: 'Climb it for the view', cool: 4, what: 'A hard hour up, and half the province laid out at the top.', fx: { see: 440, tire: 8 } },
  'The ring of stones': { verb: 'Sleep inside the ring', week: 'camp', cool: 4, what: 'Nothing has ever troubled anybody who slept inside it. The men sleep like the dead.', fx: { cheer: 5 },
    alt: { 'giant.taken': { what: 'The men would as soon not sleep here now. They do, and do not say much.', fx: { cheer: -2 } } } },
  "The giant's table": { verb: 'Leave something on the table', cost: 5, cool: 3, what: 'Bread, for the giant. Everybody does.', fx: { cheer: 4 },
    alt: { 'giant.fed': { cost: 0, verb: 'Eat with Brica', what: 'She bakes for three now: herself, the giant, and whoever is passing.', fx: { cheer: 5, heal: 0.05, rest: 6 } }, 'giant.taken': { off: 'Nobody sets a supper on it any more, and Brica will not speak to you.' } } },
  'The needle': { verb: 'Cut the school\'s mark on it', cool: 40, what: 'It is covered in them, to the height a man can reach. Yours goes higher.', fx: { fame: 1, cheer: 3 } },
  'The drowned temple': { verb: 'Throw a coin in the water', cost: 5, cool: 4, what: 'For whatever god it was.', fx: { cheer: 3 },
    alt: { 'ferry.silent': { off: 'The old priest pulls at a rope with nothing on it, and does not answer you.' }, 'ferry.noon': { cost: 0, verb: 'Hear the noon office', what: 'He rings at noon now, and is pleased to have a congregation.', fx: { cheer: 7 } }, 'ferry.kept': { cost: 0, verb: 'Hear the names read', what: 'He reads the names of the drowned at dusk, and yours stand to hear it.', fx: { cheer: 8 } } } },
  'The causeway': { verb: 'Set eel-lines from the causeway', cool: 2, what: 'The marsh is full of them, and they are better than they look.', fx: { heal: 0.06 } },
  'The bog oak': { verb: 'Cut peat for the fire', what: 'It burns slow and smells of the year it was laid down.', fx: { rest: 6 },
    alt: { 'bog.buried': { verb: 'Stand at the grave', cool: 4, what: 'A mound on the dry rise, with a wooden horse on it.', fx: { cheer: 5 } }, 'bog.torc': { off: 'The peat lies open where you dug. The men will not stop here.' } } },
  'The huts on stilts': { verb: 'Trade for smoked eel', cost: 10, what: 'They will not come out of their boats to do it.', fx: { heal: 0.08 },
    alt: { 'bog.buried': { cost: 4, what: 'They pole out to meet you now, and the price has come down to nearly nothing.', fx: { heal: 0.1, cheer: 2 } }, 'bog.torc': { off: 'The marsh people have taken up their ladders. Nobody will trade.' } } },
  'The wolf stone': { verb: 'Leave meat at the stone', cost: 8, cool: 6, what: 'For Mars, whose beast the wolf is. The priests hear who does.', fx: { favor: ['temple', 1], cheer: 2 },
    alt: { 'whitewolf.left': { what: 'The meat is for Mars. The old white dog on the grave gets it in the end, and nobody minds.', fx: { favor: ['temple', 1], cheer: 5 } }, 'whitewolf.killed': { what: 'The men leave more than they were told to.', fx: { favor: ['temple', 1] } } } },
  "The shepherds' fold": { verb: 'Buy a sheep for the pot', cost: 18, cool: 2, what: 'Mutton, and broth from the bones.', fx: { heal: 0.1, cheer: 5 },
    alt: { 'whitewolf.dog': { cost: 10, what: 'The old white dog counts you in at the gate. The shepherds take off nearly half.', fx: { heal: 0.1, cheer: 6 } }, 'whitewolf.left': { cost: 12, what: 'They leave the gate open for the dog at night, and are easier men for it.', fx: { heal: 0.1, cheer: 5 } } } },
  'The gallows': { verb: 'Read the notices', cool: 5, what: 'Who is wanted, and where they were last seen.', fx: { see: 200 },
    alt: { 'gallows.hanged': { off: 'Your men will not stop under it.' } } },
  'The broken aqueduct': { verb: 'Fill the skins at the leak', what: 'Mountain water, forty miles from the mountains.', fx: { rest: 6 },
    alt: { 'surveyor.found': { what: 'The masons have a cook-fire going under the fourth arch, and room at it for the men who found them the work.', fx: { rest: 12, cheer: 3 } } } },
  'The great waterfall': { verb: 'Stand under the fall', cool: 2, what: 'Cold enough to stop the breath. It takes a week off a man.', fx: { rest: 15, cheer: 4 } },
  'The salt pans': { verb: 'Buy salt meat', cost: 15, cool: 2, what: 'It keeps, which is the best that can be said for it.', fx: { heal: 0.06, rest: 8 },
    alt: { 'cook.free': { what: 'Salt meat, and Syrus throws in a ladle of the best garum in the province.', fx: { heal: 0.08, rest: 8, cheer: 6 } }, 'cook.jar': { what: 'Salt meat, and a man who is not called Syrus throws in a ladle of the best garum in the province.', fx: { heal: 0.08, rest: 8, cheer: 6 } } } },
  'The sacred grove': { verb: 'Make an offering', cost: 25, cool: 6, what: 'Silver on the stone, and no questions asked of the trees.', fx: { favor: ['temple', 2], cheer: 6 },
    alt: { 'oak.stands': { cost: 12, what: 'The priestess knows you. She takes less, and thumbs each man on the forehead.', fx: { favor: ['temple', 2], cheer: 8 } }, 'oak.felled': { off: 'The priestess looks through you. The grove does not want your silver.' } } },
  'The white temple': { verb: 'Have the priests bless the school', cost: 40, cool: 8, what: 'Fire and laurel. Until the next games the crowd will be slower to turn down its thumb on a man of yours.', fx: { bless: true, cheer: 8 } },
  'The barrow of kings': { verb: 'Pour wine for the kings', cost: 10, cool: 6, what: 'They were here before Rome. It does no harm to be civil.', fx: { cheer: 4 } },
  'The fort': { verb: 'Drill with the garrison', week: 'forage', cool: 6, what: 'A week on the parade ground under a centurion who does not like gladiators and means to prove why.', fx: { xp: 2, tire: 12 },
    alt: { 'gallows.freed': { what: 'A week on the parade ground. The men whose pay you found make sure yours are shown everything.', fx: { xp: 3, tire: 10, cheer: 3 } }, 'gallows.hanged': { verb: 'Collect on the quartermaster\'s contract', week: null, cool: 10, what: 'Oil, leather and wine. Sulca pays promptly, in coin out of the pay chest.', fx: { coin: [14, 22], cheer: -3 } } } },
  'The old arena': { verb: 'Train on the old sand', week: 'forage', cool: 6, what: 'A week of work where better men than yours once died.', fx: { xp: 2, tire: 10 },
    alt: { 'sweeper.held': { what: 'A week of work on sand swept that morning, with Hirpus in the editor\'s box calling the faults.', fx: { xp: 3, tire: 10, cheer: 3 } }, 'sweeper.quiet': { what: 'A week of work. The grass is coming up through the sand, and nobody sweeps it.', fx: { xp: 2, tire: 10, cheer: -2 } } } },
  'The ferry': { verb: 'Ask the ferryman for news', cost: 5, cool: 4, what: 'Everybody who crosses the river tells him something.', fx: { see: 300 } },
};
// The use of a place as it stands this week, with whatever a story has done to it.
function landUse(name) {
  const base = LAND_USE[name]; if (!base) return null;
  if (base.alt) for (const k in base.alt) { const [tid, end] = k.split('.'); if (taleEnd(tid) === end) return Object.assign({ changed: true }, base, base.alt[k], { alt: null }); }
  return base;
}
// Can it be had now? { u, cost, wait, why }: why is empty when it can.
function landUseState(name) {
  const u = landUse(name); if (!u) return null;
  const M = wildMap(), last = (M.used || {})[name], cool = u.cool || 1, wait = last ? Math.max(0, last + cool - G.day) : 0, cost = u.cost || 0;
  const why = u.off ? u.off : wait ? `Again in ${wait} week${wait === 1 ? '' : 's'}.` : G.denarii < cost ? `You are ${cost - G.denarii} denarii short.` : u.fx.xp && !fieldParty().length ? 'Nobody is fit for it.' : '';
  return { u, cost, wait, why };
}
// What it does, in a few words: before (what it would do) or after (what it did, with the coin counted).
function landUseWords(u, got) {
  const f = u.fx || {}, out = [];
  if (f.rest) out.push(`fatigue -${f.rest}`);
  if (f.tire) out.push(`fatigue +${f.tire}`);
  if (f.heal) out.push(`health +${Math.round(f.heal * 100)}%`);
  if (f.mend) out.push('a week off one wound');
  if (f.cheer) out.push(`morale ${f.cheer > 0 ? '+' : ''}${f.cheer}`);
  if (f.xp) out.push(`+${f.xp} experience for each fit man`);
  if (f.coin) out.push(got !== undefined ? `+${got} denarii` : 'a little silver');
  if (f.favor) out.push(`${PATRONS[f.favor[0]].name.replace(/^The /, '')} favour +${f.favor[1]}`);
  if (f.fame) out.push(`fame +${f.fame}`);
  if (f.see) out.push('the country round is made known');
  if (f.bless) out.push('blessed until the next games');
  if (u.week) out.push('takes the rest of the week');
  return out.join(', ');
}
// Has it. Returns what happened, in words, or null if it could not be had.
function landUseRun(name) {
  const st = landUseState(name); if (!st || st.why || !G.field) return null;
  const { u, cost } = st, f = u.fx || {}, M = wildMap(), tier = (() => { const p = landmarkAt(name); return p ? clamp(wildTier(p.x, p.y), 1, 5) : 1; })();
  G.denarii -= cost; (M.used || (M.used = {}))[name] = G.day;
  let got;
  if (u.week) { G.field.march = 0; fieldDay(u.week); if (!G.field) return u.what; M.used[name] = G.day; }      // the week is spent first; what the place gives is had at the end of it
  const now = G.roster.filter(g => !g.away);
  if (f.rest) now.forEach(g => { g.fatigue = clamp(g.fatigue - f.rest, 0, 100); });
  if (f.tire) now.forEach(g => { g.fatigue = clamp(g.fatigue + f.tire, 0, 100); });
  if (f.heal) now.forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * f.heal); });
  if (f.cheer) now.forEach(g => evMor(g, f.cheer));
  if (f.mend) { const g = now.filter(x => x.injury > 0).sort((a, b) => b.injury - a.injury)[0]; if (g) g.injury = Math.max(0, g.injury - f.mend); }
  if (f.xp) fieldParty().forEach(g => { g.xp = (g.xp || 0) + f.xp; });
  if (f.coin) { got = Math.round(rand(f.coin[0], f.coin[1]) * (0.6 + 0.4 * tier)); G.denarii += got; }
  if (f.favor) favor(f.favor[0], f.favor[1]);
  if (f.fame) G.fame += f.fame;
  if (f.see) { const r = f.see; for (let dy = -r; dy <= r; dy += 60) for (let dx = -r; dx <= r; dx += 60) if (Math.hypot(dx, dy) <= r) wildReveal(G.field.x + dx, G.field.y + dy); }
  if (f.bless) G.blessed = nextGames();
  const words = landUseWords(u, got);
  log(`${name}: ${u.verb.toLowerCase()}.`);
  return `${u.what}${words ? ` <span class="dim">${words.charAt(0).toUpperCase() + words.slice(1)}.</span>` : ''}`;
}
// The landmark the column is standing at, if it is at one.
function landmarkHere() {
  const F = G.field; if (!F) return null;
  const S = landmarkSpots(); let best = null, bd = 24;
  for (const n in S) { const d = Math.hypot(S[n].x - F.x, S[n].y - F.y); if (d < bd) { bd = d; best = n; } }
  return best;
}

// =====================================================================================================
// PLACES WITH A WAY THROUGH THEM
// A beasts' lair, an outlaw camp, a ruin, the ground of a bounty, One-Eye's stockade and the hill-king's
// barrow are not one question and one fight. Each is a handful of nodes joined by passages, from its mouth
// to its heart: three to nine of them, more the more skulls the place has (a bounty's hunt is always three).
// The column goes only deeper, or out. Every way reaches the heart, by a longer road or a shorter. Looking
// in at the mouth costs nothing; every node entered after it costs a week, in which the men mend as they do
// on the march, and what they have taken in one fight they carry into the next.
//
//   the shape (placeShape)   made once from the family's map and where the place stands: the same on every visit
//   the deal (placeDeal)     what waits at each node: a fight, a find, a choice, a hazard, a rest. Dealt again
//                            each time the column has been inside and has come out without the heart
//   the book (placeBook)     wildMap().places[sid] = { deal, seen, ways, taken, foes, word }: how often it has
//                            been dealt; the nodes and passages on the family's chart (walked, or shown by the
//                            scout or by word bought in town); the finds gone for good; who has been counted
//                            on this deal; and the deal that bought word was told of
//   the visit                G.field.place = { sid, at, path, met, carried, known, man }: where the column
//                            stands and how it came there, whether what waits here has been dealt with, what
//                            it has picked up, what is known of this deal, and the man a choice turns on
//
// Nothing is known ahead but the openings out of the node the column stands in, unless there is a scout on
// the staff (placeLook: more with each grade) or word of the place was bought (placeWord). Walking out costs
// a week for every two nodes of depth and keeps what was picked up. Being beaten costs those weeks, the men's
// spirits, and what was picked up, which goes back into the place. A find carried out is gone from the place
// for good; a fight comes back with every deal.
// It is all told through one event, wPlace, whose words and answers are whatever the node calls for.
// =====================================================================================================
const PLACE_KIND = { lair: 'lair', camp: 'camp', ruin: 'ruin', bounty: 'hunt', chief: 'hold', barrow: 'barrow' };      // the places that are like this, and what each is like inside
const PLACE_NODES = [[3, 4], [4, 5], [5, 7], [6, 8], [8, 9]];      // how many nodes a place has, the mouth and the heart among them, by its skulls
// A way through meets about half as many again as the one fight used to hold: the heart has what that fight had, with
// a named one at its head, and a fight on the way is two fifths of that number (PLACE_OUTLIERS), each a little weaker
// than its kind (PLACE_LESSER). The heart pays twice what the one fight paid (PLACE_RICH), and the finds are over that.
const PLACE_LESSER = 0.8, PLACE_OUTLIERS = 0.4, PLACE_RICH = 2;
const PLACE_TITLE = { lair: 'A den of wild beasts', camp: 'An outlaw camp', ruin: 'An old ruin', hunt: 'The bounty target', hold: 'The fort of Crixos One-Eye', barrow: 'The tomb of the hill-king' };
// What the openings out of a node are called, by the kind of place.
const PLACE_WAYS = {
  lair: ['the upper crack', 'the wet passage', 'the low crawl', 'the wide tunnel', 'the gully of bones', 'the root-hung cleft', 'the game trail', 'the dry stream bed'],
  camp: ['the cart track', 'the path through the thorn', 'the gully', 'the stream bed', 'the track behind the horse lines', 'the path under the palisade', 'the charcoal burners\' path', 'the way through the reeds'],
  ruin: ['the fallen stair', 'the dark doorway', 'the gap in the wall', 'the cellar steps', 'the long gallery', 'the broken arch', 'the robbers\' hole', 'the old drain'],
  hunt: ['the trail', 'the last of the trail'],
};
// What a node looks like once its business is done, by the kind of place: three of each, as there will be three pictures.
const PLACE_ROOMS = {
  lair: ['a low gallery, where the roof comes down to a man\'s shoulder', 'a chamber where water drips into a black pool', 'a ledge of rock above a drop, with a cold wind coming up it'],
  camp: ['a hollow of trampled bracken between the outer fires', 'a row of lean-tos beside a midden', 'the wagon park, under the trees'],
  ruin: ['a hall with its roof fallen in and a tree growing through the floor', 'a vaulted cellar, dry and cold', 'a painted room where the plaster still holds its colours'],
};
// Which kind of place the rooms of a place are like: its own; the fort and the tomb, the kind each is built on; and a
// hunt, a lair if it is a beast that is hunted and a camp if it is men.
const placeLike = kind => (kind === 'hunt' ? (G.bounty && G.bounty.kind !== 'beast' ? 'camp' : 'lair') : PLACE_MADE[kind] ? PLACE_MADE[kind].like : kind);
const placeIs = s => !!s && !!PLACE_KIND[s.kind];
const placeNow = () => (G.field && G.field.place) || null;
const placeBook = sid => { const M = wildMap(), B = M.places || (M.places = {}); return B[sid] || (B[sid] = { deal: 0, seen: {}, ways: {}, taken: [] }); };
const placeSeed = (s, salt) => (wildMap().seed + Math.floor(wildHash(Math.round(s.x), Math.round(s.y), 700 + salt) * 1e9)) >>> 0;
const placeDeep = P => P.path.length - 1;
const placeWayOut = P => Math.ceil(placeDeep(P) / 2);      // the weeks it takes to walk out from where the column stands
const weeksOf = n => n === 1 ? 'a week' : n + ' weeks';

// Lays a place out: n nodes, the mouth first and the heart last, in stretches. A stretch is two or three chains of
// nodes side by side (the ways part there, and meet again after it), or one node that every way passes. A chain is
// one node long or as many as three, so that one way through is shorter than another. Every passage leads to a
// node made after the one it leaves.
function placeLay(rnd, n, kind) {
  const to = [[]], row = [0]; let ends = [0], left = n - 2;
  const add = r => { to.push([]); row.push(r); return to.length - 1; };
  const stretch = lens => {
    const out = [];
    lens.forEach((len, j) => {
      let prev = -1;
      for (let i = 0; i < len; i++) { const id = add(j - (lens.length - 1) / 2); if (i) to[prev].push(id); else ends.forEach(e => to[e].push(id)); prev = id; }
      if (len) out.push(prev); else out.push(...ends);      // (a chain of none: the way runs straight on, past the others)
    });
    ends = out;
  };
  if (kind === 'hunt') stretch([1]);
  else if (left === 1) stretch([1, 0]);
  else while (left > 0) {
    const a = Math.min(left - 1, 1 + Math.floor(rnd() * 3)); let b = Math.min(left - a, 1 + Math.floor(rnd() * 2));
    if (b === a && b > 1 && rnd() < 0.6) b = 1;
    const lens = [a, b]; left -= a + b;
    if (left >= 3 && rnd() < 0.3) { lens.push(1); left--; }
    if (rnd() < 0.5) lens.reverse();
    stretch(lens);
    if (left === 1 || (left > 2 && rnd() < 0.4)) { stretch([1]); left--; }
  }
  const heart = add(0); ends.forEach(e => to[e].push(heart));
  const names = PLACE_WAYS[kind];
  const way = to.map((out, i) => { if (kind === 'hunt') return out.map(() => names[i]); const bag = names.slice(); return out.map(() => bag.splice(Math.floor(rnd() * bag.length), 1)[0]); });
  return { to, way, row, look: to.map(() => Math.floor(rnd() * 3)) };
}
// The shape of a place: { n, heart, to (where the passages out of each node lead), way (what each is called), col and
// row (where each node stands on the chart: how deep, and which of the ways side by side), look (which room it is) }.
let placeShapes = {};
function placeShape(s) {
  const key = [wildMap().seed, s.id, s.x, s.y].join(':');
  if (placeShapes[key]) return placeShapes[key];
  const kind = PLACE_KIND[s.kind], made = PLACE_MADE[kind], rnd = wildRng(placeSeed(s, 1)), [lo, hi] = PLACE_NODES[clamp(s.tier, 1, 5) - 1];
  const S = made ? { to: made.to.map(a => a.slice()), way: made.way.map(a => a.slice()), row: made.row.slice(), look: made.look.slice() }
    : placeLay(rnd, kind === 'hunt' ? 3 : lo + Math.floor(rnd() * (hi - lo + 1)), kind);
  S.n = S.to.length; S.heart = S.n - 1; S.col = S.to.map(() => 0);
  for (let a = 0; a < S.n; a++) for (const b of S.to[a]) S.col[b] = Math.max(S.col[b], S.col[a] + 1);
  if (!made) for (let b = 2; b < S.heart; b++) {      // (no room looks like one the column may just have come out of, where that can be helped)
    const used = new Set(); for (let a = 1; a < b; a++) if (S.to[a].includes(b)) used.add(S.look[a]);
    if (used.has(S.look[b])) { const free = [0, 1, 2].filter(k => !used.has(k)); if (free.length) S.look[b] = free[b % free.length]; }
  }
  return (placeShapes[key] = S);
}
// What the nodes between the mouth and the heart hold, in the order a place fills up: a place with one such node has
// the first of these and a place with seven has them all, so that a small place is not all fighting and a large one
// has somewhere to sleep. (A lair is mostly beasts and what they have left; a camp is mostly people; a ruin is
// mostly bad going and things to carry off.) Half the places of a kind have their first two the other way about.
const PLACE_FILL = {
  lair: ['choice', 'fight', 'find', 'hazard', 'rest', 'choice', 'fight'],
  camp: ['choice', 'fight', 'find', 'choice', 'rest', 'hazard', 'fight'],
  ruin: ['find', 'hazard', 'choice', 'find', 'fight', 'rest', 'choice'],
};
function placeFill(s) {
  const fill = PLACE_FILL[PLACE_KIND[s.kind]].slice(), rnd = wildRng(placeSeed(s, 9));
  if (rnd() < 0.5) fill.unshift(fill.splice(1, 1)[0]);
  return { fill: fill.slice(0, placeShape(s).n - 2), rnd };
}
// The finds a place holds, for as long as nobody has carried them out: each is one of its kind's (PLACE_FINDS).
function placeFinds(s) {
  const kind = PLACE_KIND[s.kind], made = PLACE_MADE[kind];
  if (made) return made.nodes.filter(N => N.k === 'find').map(N => ({ id: N.id }));
  if (!PLACE_FILL[kind]) return [];
  const F = placeFill(s), bag = PLACE_FINDS[kind].map((f, i) => i), out = [];
  for (const k of F.fill) if (k === 'find' && bag.length) out.push({ id: bag.splice(Math.floor(F.rnd() * bag.length), 1)[0] });
  return out;
}
// What waits at each node on this deal: [{ k: 'mouth' }, { k: 'fight' | 'find' | 'choice' | 'hazard' | 'rest' | 'quiet', id }, ..., { k: 'heart' }].
// A place holds the same kinds of thing every time (placeFill), but each deal puts them at different nodes and draws
// the choices and the bad going afresh; where a find has been carried out, there is something to be settled instead.
// The barrow and the stockade are as they were written (PLACE_MADE), every time.
let placeDealt = null;
function placeDeal(s) {
  const B = placeBook(s.id), key = [wildMap().seed, s.id, s.x, s.y, B.deal, B.taken.join('.')].join(':');
  if (placeDealt && placeDealt.key === key) return placeDealt.out;
  const kind = PLACE_KIND[s.kind], S = placeShape(s), made = PLACE_MADE[kind], out = S.to.map(() => ({ k: 'quiet' }));
  out[0] = { k: 'mouth' }; out[S.heart] = { k: 'heart' };
  if (made) made.nodes.forEach((N, i) => { if (i && i < S.heart) out[i] = N.k === 'find' && B.taken.includes(N.id) ? { k: 'quiet' } : { k: N.k, id: N.id }; });
  else if (kind === 'hunt') out[1] = { k: 'choice', id: G.bounty && G.bounty.kind === 'beast' ? 'spoor' : 'watchfire' };
  else {
    const rnd = wildRng(placeSeed(s, 2 + B.deal)), finds = placeFinds(s).filter(f => !B.taken.includes(f.id));
    const shuffled = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const sits = k => shuffled(Object.keys(PLACE_SITS).filter(id => PLACE_SITS[id].in === kind && PLACE_SITS[id].k === k));
    const pool = { choice: sits('choice'), hazard: sits('hazard') };
    const sit = k => { const id = pool[k].pop() || pool[k === 'choice' ? 'hazard' : 'choice'].pop(); return id ? { k: PLACE_SITS[id].k, id } : { k: 'quiet' }; };
    const bag = placeFill(s).fill.map(k => (k === 'find' ? (finds.length ? { k, id: finds.shift().id } : sit('choice')) : k === 'fight' || k === 'rest' ? { k } : sit(k)));
    shuffled(bag).forEach((N, i) => { out[i + 1] = N; });
  }
  placeDealt = { key, out };
  return out;
}
// Who waits at a node. Settled the first time anybody looks, and kept in the place's book until it is dealt again, so
// that those the scout counted, or a man in town told of, are those who are met.
function placeFoes(s, i) {
  const B = placeBook(s.id), F = B.foes || (B.foes = {});
  if (F[i]) return F[i];
  const kind = PLACE_KIND[s.kind], S = placeShape(s), made = PLACE_MADE[kind], heart = i === S.heart, t = clamp(s.tier, 1, 5);
  const some = (list, n) => { const bag = list.slice(), got = []; while (got.length < n && bag.length) got.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]); return got; };
  let foes;
  if (made) foes = made.nodes[i].foes();
  else if (kind === 'hunt') foes = bountyFoes(G.bounty);
  else if (kind === 'lair') {
    const kinds = beastKinds(t), great = ['wolf', 'boar', 'bear', 'lion', 'lion'][t - 1];
    if (heart) { kinds.splice(kinds.indexOf(great), 1); foes = [questBeast(great, t, pick(QUEST_NAMES[great]))].concat(kinds.map(k => makeBeast(k, WILD_BUDGET[t - 1]))); }
    else foes = some(kinds, Math.ceil(kinds.length * PLACE_OUTLIERS)).map(k => makeBeast(k, WILD_BUDGET[t - 1] * PLACE_LESSER));
  } else if (kind === 'camp' || t >= 3) {      // outlaws in their camp; or, in a ruin of the far country, the robbers who got there first
    const n = wildCount(t) - (kind === 'ruin' ? 1 : 0);
    foes = heart ? [questBoss(t, pick(QUEST_NAMES.outlaw))].concat(wildMen(t, n - 1)) : wildMen(t, Math.max(1, Math.round(n * PLACE_OUTLIERS)));
  } else foes = heart ? wildBeasts(t) : lesser('wolf', t, t);      // a ruin near the town: whatever dens in it
  return (F[i] = foes);
}
// How much is known of a node on this visit: 0 nothing, 1 what kind of thing waits there, 2 and how strong a fight is.
const placeKnown = (P, i) => { const B = placeBook(P.sid); return B.word === B.deal ? 2 : (P.known[i] || 0); };
// The column looks about it from where it stands. The node is on the family's chart from now on; and a scout goes
// ahead: at his first grade he says what kind of thing lies behind each opening, at his second how strong a fight is,
// and at his third he has been two nodes on.
function placeLook(P) {
  const s = siteById(P.sid), S = placeShape(s), B = placeBook(P.sid), L = staffLvl('scout');
  B.seen[P.at] = 1;
  let rim = [P.at];
  for (let d = 0; d < (L >= 3 ? 2 : L >= 1 ? 1 : 0); d++) {
    const next = [];
    for (const a of rim) for (const b of S.to[a]) { B.seen[b] = 1; B.ways[a + '-' + b] = 1; P.known[b] = Math.max(P.known[b] || 0, L >= 2 ? 2 : 1); next.push(b); }
    rim = next;
  }
}
// Word of a place, bought in town: what waits at every node of it as it stands, and the whole of its shape for the
// family's chart. It is good until the place is next dealt.
const placeWordCost = s => 20 + 20 * clamp(s.tier, 1, 5);
function placeWord(s) {
  if (!placeIs(s) || !siteLive(s) || G.denarii < placeWordCost(s)) return false;
  const B = placeBook(s.id), S = placeShape(s);
  if (B.word === B.deal) return false;
  G.denarii -= placeWordCost(s); B.word = B.deal;
  S.to.forEach((out, a) => { B.seen[a] = 1; out.forEach(b => { B.ways[a + '-' + b] = 1; }); });
  return true;
}
// Has word of it been bought, and does it still hold?
const placeHeard = s => { const B = (wildMap().places || {})[s.id]; return !!B && B.word === B.deal; };
// The places word can be bought about in town: each one with a way through it that is on the family's map and still
// stands, the nearest to the town first, with its price and whether it has been told already.
function placeWordList() {
  const far = s => Math.hypot(s.x - WILD.TOWN.x, s.y - WILD.TOWN.y);
  return wildSites().filter(s => placeIs(s) && siteLive(s) && siteShown(s)).sort((a, b) => far(a) - far(b)).map(s => ({ s, cost: placeWordCost(s), told: placeHeard(s) }));
}
// The family's chart of a place it is not in: as it would be read at the mouth, with nothing walked.
const placeChartOf = s => placeChart({ sid: s.id, at: 0, path: [0], met: true, carried: [], known: {} });
// What is known of the node behind an opening, in a few words; nothing if nothing is.
const PLACE_SAID = { fight: 'a fight', find: 'something to take', choice: 'something to be settled', hazard: 'bad going', rest: 'a place to rest', quiet: 'nothing', heart: 'the heart of the place' };
function placeHint(P, s, i) {
  const k = placeKnown(P, i), N = placeDeal(s)[i];
  if (!k) return '';
  return PLACE_SAID[N.k] + ((N.k === 'fight' || N.k === 'heart') && k >= 2 ? `, of strength ${strength(placeFoes(s, i))}` : '');
}
// And of what lies a node beyond each opening, where a scout has been that far or a man in town has told it.
function placeBeyond(P, s) {
  const S = placeShape(s), lines = [];
  S.to[P.at].forEach((b, j) => { const on = S.to[b].map(d => placeHint(P, s, d)).filter(Boolean); if (placeKnown(P, b) && on.length) lines.push(`Beyond ${S.way[P.at][j]}: ${on.join(', or ')}.`); });
  if (!lines.length) return '';
  return ` <span class="dim">${placeBook(P.sid).word === placeBook(P.sid).deal ? 'As you were told in town' : staffLvl('scout') >= 3 ? 'Your scout has been further' : 'Of what lies further on, this much is known'}: ${lines.join(' ')}</span>`;
}

// A piece of gear picked up inside: the column carries it until it is out.
const placeCoin = (base, s) => round5(base * clamp(s.tier, 1, 5) * rand(0.8, 1.25) * (PLACE_KIND[s.kind] === 'ruin' && G.roster.some(g => !g.away && g.traits.includes('gravewise')) ? 1.5 : 1));
// The column takes a find up. Says what it was.
function placeTake(P, s, id) {
  const f = PLACE_FINDS[PLACE_KIND[s.kind]][id], got = { id, coin: f.coin ? placeCoin(f.coin, s) : 0 };
  if (f.gear && chance(f.gear)) got.it = wildPiece(s.tier);
  P.carried.push(got);
  return `${f.text} ${got.coin ? `It is worth <b class="gold num">${got.coin}</b> denarii` : 'There is no coin in it'}${got.it ? `, and with it is ${itemName(got.it)}` : ''}. Your men carry it with them.`;
}
// What the column picked up inside comes home with it: the coin to the purse, the pieces to the armoury, a patron's
// thanks to the patron; and each find is gone from the place for good.
function placeBank(P) {
  const B = placeBook(P.sid), its = []; let coin = 0;
  for (const c of P.carried) {
    coin += c.coin || 0;
    if (c.it) { G.armoury.push(c.it); its.push(itemName(c.it)); }
    if (c.favor) favor(c.favor[0], c.favor[1]);
    if (c.id !== undefined) B.taken.push(c.id);
  }
  G.denarii += coin; P.carried = [];
  if (!coin && !its.length) return '';
  return `What your men picked up on the way in comes out with them: ${[coin ? `<b class="gold num">${coin}</b> denarii` : '', its.length ? `${its.join(' and ')}, now in your armoury` : ''].filter(Boolean).join(', and ')}.`;
}
// The visit ends: the heart has fallen ('won'), the column has walked out ('out') or it has been driven out ('rout').
// Returns what there is to say of it. The weeks of the way out are the caller's to spend (placeWayOut).
function placeEnd(P, how) {
  const B = placeBook(P.sid), lines = [];
  if (how === 'rout') { if (P.carried.length) lines.push('What your men had picked up on the way in is dropped on the way out, and lies where it fell.'); }
  else { const got = placeBank(P); if (got) lines.push(got); }
  if (how === 'won') delete wildMap().places[P.sid];      // nothing is left of it to remember
  else if (placeDeep(P) > 0) { B.deal++; delete B.foes; delete B.word; }      // whoever lives there will not be found where they were
  G.field.place = null;
  return lines;
}
// The column turns round and walks out.
function placeTurn(P) {
  const w = placeWayOut(P), lines = placeEnd(P, 'out');
  for (let i = 0; i < w && G.field && !G.ruin && !G.over; i++) fieldDay('march');
  return [`You turn the column round and walk out the way you came: ${weeksOf(w)} to open country.`, ...lines, 'Whatever lives here will not be where you left it when you come back.'].join(' ');
}
// The school walks up to the mouth of a place: nothing is spent by looking.
function placeOpen(s) {
  G.field.place = { sid: s.id, at: 0, path: [0], met: true, carried: [], known: {} };
  placeLook(G.field.place);
}
const placeRaise = P => raiseEvent('wPlace', { sid: P.sid, g: P.man });
// Through an opening, to the node behind it. A week goes by on the way; then whatever waits there is met.
function placeStep(P, to) {
  const s = siteById(P.sid), S = placeShape(s), kind = PLACE_KIND[s.kind], N = placeDeal(s)[to], way = S.way[P.at][S.to[P.at].indexOf(to)];
  placeBook(P.sid).ways[P.at + '-' + to] = 1;
  P.at = to; P.path.push(to); P.met = false; delete P.man;
  fieldDay(N.k === 'rest' ? 'camp' : 'march');
  if (!G.field || G.ruin || G.over) return 'The week ends badly, and not here.';
  if (!siteById(P.sid)) { G.field.place = null; return 'The trail has gone cold. Whoever was here is gone, and the offer with them.'; }
  placeLook(P);
  let said = `You take ${way}. A week goes by on it.`;
  if (N.k === 'find') { said += ' ' + placeTake(P, s, N.id); P.met = true; }
  else if (N.k === 'rest') { said = `You take ${way}, and it brings you to ${placeText(kind, 'rest', s)} Your men sleep the week out there: they mend and rest as they would in camp.`; P.met = true; }
  else if (N.k === 'quiet') { said += ' ' + placeText(kind, 'quiet', s); P.met = true; }
  else if (PLACE_SITS[N.id] && PLACE_SITS[N.id].who) { const g = PLACE_SITS[N.id].who(placeX(P, s)); if (g) P.man = g.id; }
  placeRaise(P);
  return said;
}
// What a fight inside a place is fought on, and under what name.
const placeGround = s => ({ lair: s.tier >= 3 ? 'rock' : 'forest', camp: 'camp', ruin: 'ruin', hunt: G.bounty && G.bounty.kind === 'beast' ? 'forest' : 'camp', hold: 'camp', barrow: 'rock', vault: 'ruin' })[PLACE_KIND[s.kind]];
const placeFight = (s, title, foes, o) => wildFight(title, foes, placeGround(s), 'place', Object.assign({ sid: s.id, day: false, tier: s.tier }, o || {}));
// What a situation is told about: the visit, the place and its skulls, and the man it turns on, if it has one.
const placeX = (P, s) => ({ P, s, t: clamp(s.tier, 1, 5), man: (P.man && byId(P.man)) || null });
// What the family's chart of a place shows, with the column standing in it: every node that has been seen and every
// passage that is known (the book), each node with where it stands (col, row) and what is known of it now. What a
// node holds is known where the column has been on this visit, and where the scout or bought word has told it
// (placeKnown); the mouth and the heart are known for what they are once they are on the chart. An opening out of the
// node the column stands in is on the chart too, though nothing may be known of where it leads (to: null).
//   nodes: [{ i, col, row, here, walked, done, kind (null: not known), strength (0: not known) }]
//   ways:  [{ a, b, walked }]      a passage between two nodes that are both on the chart
//   stubs: [{ a, j, name }]        an opening of the node the column stands in that leads off the chart: its j-th
function placeChart(P) {
  const s = siteById(P.sid), S = placeShape(s), B = placeBook(P.sid), D = placeDeal(s), walked = new Set(P.path), nodes = [], ways = [], stubs = [], on = new Set();
  for (let i = 0; i < S.n; i++) {
    if (!B.seen[i] && i !== P.at) continue;      // (where the column stands is on the chart, whatever else is)
    const k = walked.has(i) ? 2 : placeKnown(P, i), kind = i === 0 || i === S.heart || k ? D[i].k : null;
    on.add(i);
    nodes.push({ i, col: S.col[i], row: S.row[i], here: i === P.at, walked: walked.has(i), done: walked.has(i) && (i !== P.at || P.met), kind, strength: (kind === 'fight' || kind === 'heart') && k >= 2 ? strength(placeFoes(s, i)) : 0 });
  }
  S.to.forEach((out, a) => out.forEach((b, j) => {
    if (on.has(a) && on.has(b) && (B.ways[a + '-' + b] || a === P.at)) ways.push({ a, b, walked: P.path.some((x, q) => x === a && P.path[q + 1] === b) });
    else if (a === P.at) stubs.push({ a, j, name: S.way[a][j] });
  }));
  return { nodes, ways, stubs };
}
// The words of a kind of place for one of its moments: its own (PLACE_TEXT), or, in the barrow and the stockade, the node's.
function placeText(kind, what, s, P) {
  const made = PLACE_MADE[kind], N = made && P ? made.nodes[P.at] : null;
  if (N && N[what]) return typeof N[what] === 'function' ? N[what](s) : N[what];
  const T = PLACE_TEXT[made ? made.like : kind][what];
  return typeof T === 'function' ? T(s) : T;
}

// What the event shows as things stand: { title, text, opts }.
function placeView(c) {
  const P = placeNow(), s = P && siteById(P.sid);
  if (!P || !s || (c && c.sid !== P.sid)) return { title: 'A place in the wild', text: 'There is nothing here for you now.', opts: [{ label: () => 'March on', run: () => { if (G.field) G.field.place = null; return 'The column marches on.'; } }] };
  const kind = PLACE_KIND[s.kind], S = placeShape(s), N = placeDeal(s)[P.at], X = placeX(P, s), fight = N.k === 'fight' || N.k === 'heart';
  const turn = { out: true, label: () => `Turn back and walk out (${weeksOf(placeWayOut(P))} to open country, and the place will not be as you left it)`, run: () => placeTurn(P) };
  let title = PLACE_TITLE[kind], text, opts, phase = 'ways';
  if (!P.met && fight) {                      // somebody is in the way
    if (!c._foes) { c._foes = placeFoes(s, P.at); c._see = placeKnown(P, P.at) >= 2 || chance(seeOdds()); }
    text = `${placeText(kind, N.k, s, P)} <span class="bad">${skulls(s.tier)}</span>${sizeUp(c, () => placeFoes(s, P.at))}${N.k === 'heart' ? ' This is the heart of the place.' : ''}`;
    phase = 'fight';
    opts = [{ label: () => (N.k === 'heart' ? 'Attack' : 'Fight your way through'), ok: canFightNow, run: () => placeFight(s, s.name, placeFoes(s, P.at), { captive: N.k === 'heart' && kind === 'camp' }) }, turn];
  } else if (!P.met) {                        // something wants an answer
    const Q = PLACE_SITS[N.id];
    title = Q.title; phase = 'ask';
    text = Q.text(X);
    opts = Q.opts.map(o => ({ o, w: o.need ? o.need(X) : null })).filter(e => !e.o.need || e.w).map(e => ({
      label: () => e.o.label(X, e.w), ok: e.o.ok ? () => !!e.o.ok(X, e.w) : null,
      run: () => { const out = e.o.run(X, e.w); if (placeNow() === P && !G.field.fight) { P.met = true; placeRaise(P); } return out; },
    }));
    if (Q.k === 'hazard') opts.push(turn);
  } else {                                    // the mouth, or a node whose business is done: the ways on, and the way out
    const here = P.at === 0 ? placeText(kind, 'mouth', s, P) : `${placeText(kind, 'on', s, P) || `This is ${PLACE_ROOMS[placeLike(kind)][S.look[P.at]]}.`} ${S.to[P.at].length > 1 ? 'The way divides here.' : 'There is one way on.'}`;
    const got = P.carried.reduce((n, x) => n + (x.coin || 0), 0);
    text = `${P.at === 0 ? `<b>${s.name}</b> <span class="bad">${skulls(s.tier)}</span>. ` : ''}${here}${placeBeyond(P, s)}${P.at ? ` <span class="dim">You are ${weeksOf(placeDeep(P))} in${got ? `, and carrying ${got} denarii of what you have found` : ''}.</span>` : ` Every step inside takes a week${S.to[0].some(b => placeKnown(P, b)) ? '.' : ', and what waits there is not known until you stand before it.'}`}`;
    opts = S.to[P.at].map((b, j) => { const hint = placeHint(P, s, b); return { to: b, label: () => `Take ${S.way[P.at][j]}${hint ? ` (${hint})` : ''}`, ok: canFightNow, run: () => placeStep(P, b) }; });
    opts.push(P.at === 0 ? { out: true, label: leaveIt.label, run: () => { G.field.place = null; return leaveIt.run(); } } : turn);
  }
  return { title, text, phase, opts: opts.map(o => Object.assign({}, o, { ok: o.ok || undefined, run: cc => { cc.was = title; return o.run(cc); } })) };
}
const PLACE_EVENT = { auto: true, wild: true, can: () => !!placeNow(), make: () => ({ sid: placeNow().sid }), text: c => placeView(c).text };
const placePending = () => { const pe = typeof G !== 'undefined' && G && G.pendingEvent; return pe && pe.id === 'wPlace' ? pe : null; };
Object.defineProperty(PLACE_EVENT, 'title', { enumerable: true, get() { const pe = placePending(); return pe ? pe.c.was || placeView(pe.c).title : 'A place in the wild'; } });
Object.defineProperty(PLACE_EVENT, 'opts', { enumerable: true, get() { const pe = placePending(); return pe ? placeView(pe.c).opts : []; } });
addEvents({ wPlace: PLACE_EVENT });
for (const k in PLACE_KIND) SITE_EVENT[k] = 'wPlace';

// What the heart of a place gives up when it falls, by the kind of place. Each returns the lines of the report.
const PLACE_PRIZE = {
  lair(s) {
    const c = round5(coinFor(22, s.tier) * PLACE_RICH), f = 2 * s.tier * PLACE_RICH, lines = [`The hides and teeth will fetch <b class="gold num">${c}</b> denarii. Word of it is worth <b class="num">+${f}</b> fame.`];
    G.denarii += c; G.fame += f; learn('beastslayer', 0.35, lines); siteFinish(s.id); safeLine(lines);
    return lines;
  },
  camp(s) {
    const c = round5(coinFor(55, s.tier) * PLACE_RICH), lines = [`Their plunder comes to <b class="gold num">${c}</b> denarii. The Magistrate pays for outlaws' heads, and the Guild's carters will sleep easier.`];
    G.denarii += c; favor('magistrate', 2 + s.tier); favor('guild', 2); G.fame += 3 * s.tier * PLACE_RICH;
    if (chance(0.3 + 0.1 * s.tier)) { const it = wildGear(s.tier); lines.push(`In the leader's tent: ${itemName(it)}, now in your armoury.`); }
    learn('reaver', 0.3, lines); siteFinish(s.id); safeLine(lines);
    const M = wildMap();
    if (!M.chain.word && s.tier >= 2) { M.chain.word = 1; wildMark('cacheB', 'dig'); lines.push('<span class="gold">One of them, dying, buys a drink of water with a secret: where the band buried its strongbox, by the lower river road. It is marked on your map.</span>'); }
    return lines;
  },
  ruin(s) { const lines = ruinLoot(s, PLACE_RICH); siteFinish(s.id); return lines; },
  hunt() {
    const b = G.bounty, M = wildMap();
    if (!b) return ['The ground is yours.'];
    const f = 4 * b.tier * PLACE_RICH, lines = [`Proof enough for any magistrate. The bounty is <b class="gold num">${b.pay}</b> denarii, and the town will hear of it: <b class="num">+${f}</b> fame.`];
    G.denarii += b.pay; G.fame += f; favor('magistrate', 3 + b.tier); M.bounties = (M.bounties || 0) + 1;
    if (b.kind === 'outlaws' && chance(0.35)) { const it = wildGear(b.tier); lines.push(`Among their things: ${itemName(it)}, now in your armoury.`); }
    learn(b.kind === 'beast' ? 'beastslayer' : 'reaver', 0.3, lines);
    delete M.marks.bounty; G.bounty = null;
    return lines;
  },
  hold() {
    const M = wildMap(), c = 400 * PLACE_RICH; wildRelic('crest'); M.story = 4; siteFinish('chief'); wildMark('barrow', 'eagle');
    G.denarii += c; favor('magistrate', 10); G.fame += 20 * PLACE_RICH;
    return [`One-Eye is dead, and <b>the centurion's crest</b> is in your armoury with ${c} denarii of his hoard.`, 'Nailed over his chair was the eagle\'s bare staff. A prisoner in his cellar, once a standard-bearer\'s boy, says the tribes carried the eagle itself north as a grave-gift, to <b>the hill-king\'s barrow</b> at the end of the fell road.', '<span class="gold">The barrow is marked on your map. Nothing in this province is guarded harder.</span>'];
  },
  barrow() {
    const M = wildMap(); wildRelic('vambrace'); M.story = 5; siteFinish('barrow'); G.fame += 40 * PLACE_RICH;
    return ['Behind the last door, on the breast of a king dead forty years, lies <b>the eagle of the Seventeenth</b>: gilt gone green, one wing bent, the thunderbolt still in its claws.', 'The <b>hill-king\'s arm-ring</b> is in your armoury.', '<span class="gold">Carry the eagle home. What becomes of it is for you to say.</span>'];
  },
};
// A fight inside a place is won. At the heart the place falls, and the column is out of it with all it carried; on
// the way, the node is clear and the ways on are open. (A fight with no visit behind it is one an old save was in the
// middle of, when a place was one fight: it is the heart.)
WILD_WINS.place = F => {
  const P = placeNow(), s = siteById(F.sid);
  if (!s) return ['The ground is yours.'];
  if (P && P.sid === F.sid && P.at !== placeShape(s).heart) {
    const c = coinFor(6, s.tier); G.denarii += c; P.met = true; placeRaise(P);
    return [F.beasts ? `Pelts worth <b class="gold num">${c}</b> denarii. The way on is open.` : `Their purses hold <b class="gold num">${c}</b> denarii. The way on is open.`];
  }
  const lines = PLACE_PRIZE[PLACE_KIND[s.kind]](s, F);
  if (P && P.sid === F.sid) lines.push(...placeEnd(P, 'won'));
  return lines;
};
// And lost: the column is driven out. It is as far to open country as if it had walked, the men take it harder, and
// what they had picked up stays behind.
WILD_LOSSES.place = F => {
  const P = placeNow();
  if (!P || P.sid !== F.sid) return '';
  const w = placeWayOut(P), lines = placeEnd(P, 'rout');
  G.roster.forEach(g => { if (!g.away) g.morale = clamp(g.morale - 6, 0, 100); });
  F.day = w;      // (the weeks of the way out: spent when the fight has been reckoned, see applyWildResult)
  return `<span class="dim">You are driven out, and it is ${weeksOf(w)} back to open country. ${lines.join(' ')} The men will not forget it soon. Whatever lives here will not be where you left it when you come back.</span>`;
};

// A save made when a place was one pop-up and one fight. A pop-up that was waiting for its answer becomes the mouth of
// the place, and a fight that had begun is the fight for its heart (WILD_WINS.place takes a fight with no visit so).
const PLACE_OLD = { events: ['wLair', 'wCamp', 'wRuin', 'wBounty', 'wChief', 'wBarrow'], wins: { lair: 0, camp: 0, guardians: 0, bounty: 'bounty', chief: 'chief', barrow: 'barrow' } };
function placeUpgrade() {
  const old = e => !!e && PLACE_OLD.events.includes(e.id);
  G.eventQueue = (G.eventQueue || []).filter(e => !old(e));
  if (old(G.pendingEvent)) {
    const s = G.field ? siteById(G.pendingEvent.c && G.pendingEvent.c.sid) : null;
    G.pendingEvent = null;
    if (s && placeIs(s) && siteLive(s)) { placeOpen(s); G.pendingEvent = { id: 'wPlace', c: { sid: s.id } }; }
  }
  const F = G.field && G.field.fight;
  if (F && F.win in PLACE_OLD.wins) { F.sid = F.sid || PLACE_OLD.wins[F.win] || null; F.win = 'place'; }
}

// ---------- what a place says for itself ----------
// The words of each kind of place: at its mouth, where a fight stands in the way, at its heart, where there is rest
// to be had (it follows "it brings you to"), and where there is nothing.
const placeChief = s => placeFoes(s, placeShape(s).heart)[0].name;
const PLACE_TEXT = {
  lair: {
    mouth: 'Dangerous animals live here. They have been killing sheep, and lately people too. The ground before it is trodden bare, and there are bones in the grass.',
    fight: 'Not everything that lives here sleeps at the heart of it. What lies up in this part has your scent already.',
    heart: s => `This is where they sleep. The one the shepherds call <b>${placeChief(s)}</b> gets up from among the others without any hurry.`,
    rest: 'a dry shelf of rock above a spring, where nothing has trodden for a long time.',
    quiet: 'There is nothing here but old droppings and a draught.',
  },
  camp: {
    mouth: s => `About ${['two', 'three', 'five', 'six', 'eight'][clamp(s.tier, 1, 5) - 1]} armed outlaws keep their fire somewhere inside, with pickets out between you and it. They will not talk.`,
    fight: 'Their picket is posted here, across the only way on. There is no going round unseen.',
    heart: s => `The leader's fire. <b>${placeChief(s)}</b> is on his feet with a sword in his hand before your first man is out of the trees, and the rest of them with him.`,
    rest: 'a charcoal burners\' hut, long empty, out of sight and hearing of the camp.',
    quiet: 'Cold ashes and a broken wheel. Nobody is here.',
  },
  ruin: {
    mouth: 'Nobody has been here for a long time, or so it looks from outside. There may be valuables in it, and it is deeper than it seems.',
    fight: s => (s.tier >= 3 ? 'Men are at work here with crowbars by lamplight: tomb-robbers, and they do not mean to share.' : 'Something has made its den in this part of it, and it does not mean to be driven out.'),
    heart: s => (s.tier >= 3 ? `The last chamber, and it is not empty. <b>${placeChief(s)}</b> and his crew have been digging here for a month, and what is under the floor is theirs, they say.` : 'The innermost room. What lives in it has dragged its kills in here for years, and it comes for you out of the dark.'),
    rest: 'a small dry room with its door still on its hinges, that can be barred from inside.',
    quiet: 'Fallen plaster and bird droppings. Whatever was here was carried off long ago.',
  },
  hunt: {
    mouth: () => { const b = G.bounty || { kind: 'beast', pay: 0 }; return `${b.kind === 'beast' ? 'This is the country of the beast the Magistrate wants killed. It has been killing animals and people, and its trail begins here.' : 'This is the country of the outlaws the Magistrate wants dead. Their trail begins here.'} The Magistrate will pay <b class="gold num">${b.pay}</b> denarii when you bring proof.`; },
    heart: () => { const b = G.bounty || { kind: 'beast', name: 'The one you came for' }; return `<b>${b.name}</b>. ${b.kind === 'beast' ? 'It has heard you, and it has not run.' : 'They have seen you, and they know why you have come.'}`; },
  },
};
// What may be found lying at a node, by the kind of place: coin (a base, times the skulls) and, sometimes, a piece of gear.
const PLACE_FINDS = {
  lair: [
    { text: 'Under a ledge lie the bones of a pedlar, and his pack beside them, chewed but not emptied.', coin: 14, gear: 0.15 },
    { text: 'A hunter died here with his back to the rock. His purse is still on his belt, and his gear was good.', coin: 8, gear: 0.6 },
    { text: 'Shed antlers and old tusks lie in a drift against the wall, more than a man could carry. The carvers in town pay by weight.', coin: 16 },
    { text: 'Among the bones is a shepherd\'s horn bound in silver, and a dog\'s collar with a silver plate on it.', coin: 12 },
  ],
  camp: [
    { text: 'The store tent is unguarded: sacks of grain, a cask of oil, and three bales of dyed cloth with a merchant\'s seal still on them.', coin: 22 },
    { text: 'Under a cart, behind the axle, is a strongbox. The lock gives to a spear butt.', coin: 30 },
    { text: 'A lean-to holds what they have stripped from travellers: boots, cloaks, harness, and some of it soldier\'s kit.', coin: 8, gear: 0.7 },
    { text: 'A string of pack mules is hobbled here with their loads still on: salt, and a little pepper.', coin: 26 },
  ],
  ruin: [
    { text: 'A niche in the wall was plastered over and painted to match. Behind the plaster are a bronze lamp and a jar of coin.', coin: 24, gear: 0.15 },
    { text: 'An offering bowl of beaten silver stands on a ledge where the roof has kept the rain off it.', coin: 28 },
    { text: 'A soldier\'s chest lies under a fallen beam. The wood is rotten, and what is in it is not.', coin: 10, gear: 0.7 },
    { text: 'A woman was buried here with her rings on, and nobody has been before you.', coin: 34 },
    { text: 'Under the hearthstone is a jar of small silver, hidden in a hurry and never come back for.', coin: 30 },
  ],
  hold: [{ text: 'One-Eye\'s plunder shed: harness, bolts of cloth, and a rack of arms taken from better men.', coin: 20, gear: 1 }],
  barrow: [{ text: 'A side chamber, where the king\'s wife was laid. Her gold is thin and old, and there is a good deal of it.', coin: 30, gear: 0.3 }],
};

// ---------- what is met on the way ----------
// A situation is something at a node that wants an answer: a choice (somebody or something to be settled) or a hazard
// (bad going, which only costs). Each belongs to one kind of place (in), and has
//   title, text(X)     what is seen. X is { P: the visit, s: the place, t: its skulls, man: the man it turns on }
//   who(X)             the man it turns on, where it turns on one (his face is shown with it)
//   opts               { label(X, w), run(X, w), ok(X, w), need(X) }: an answer with a `need` is offered only when
//                      somebody with the column answers to it (a trait, a way of fighting, a homeland, a post on the
//                      staff), and w is that man. Its run says what came of it, and may start a fight (placeFight).
// The same few things are done by many of them, and are named here.
const withTrait = (...ts) => () => fieldParty().find(g => ts.some(t => g.traits.includes(t))) || null;
const withClass = cls => () => fieldParty().find(g => g.cls === cls) || null;
const withOrigin = (...os) => () => fieldParty().find(g => os.includes(g.origin)) || null;
const withStaff = role => () => (staffLvl(role) ? G.staff[role] : null);
const placeHurt = (g, share) => { if (g) g.hp = Math.max(1, Math.round(g.hp - maxHp(g) * share)); };
const placeWound = (g, weeks, scar) => { if (g) { g.injury = Math.max(g.injury, Math.round(weeks * (g.traits.includes('frail') ? 1.5 : 1))); addScar(g, scar || 'cut'); } };
const placeUnlucky = () => pick(fieldParty()) || taleLead();
const placeWeek = () => { if (G.field && !G.ruin && !G.over) fieldDay('march'); };      // a week spent where the column stands
const placeCarry = (X, base) => { const c = placeCoin(base, X.s); X.P.carried.push({ coin: c }); return c; };
const placeHeart = X => placeFoes(X.s, placeShape(X.s).heart);
// The heart is the weaker for something done on the way: every one of them begins hurt by this share of his health.
const placeSoften = (X, share) => placeHeart(X).forEach(f => { f.hp = Math.max(1, Math.round(f.hp * (1 - share))); });
// One of the heart's lesser ones will not be there (never the named one). Says whether there was one to spare.
const placeThin = X => { const H = placeHeart(X); if (H.length < 2) return false; H.pop(); return true; };
// And one more will: the heart has been warned.
const placeRouse = X => { const H = placeHeart(X), like = H[H.length - 1]; H.push(like.beast ? makeBeast(like.cls, WILD_BUDGET[X.t - 1]) : wildMen(X.t, 1)[0]); };
// Everything still ahead of the column is told: what kind of thing waits at each node (1), or how strong as well (2).
function placeTold(X, lvl) {
  const S = placeShape(X.s), B = placeBook(X.P.sid), on = new Set([X.P.at]);
  for (let a = X.P.at; a < S.n; a++) if (on.has(a)) for (const b of S.to[a]) { on.add(b); B.seen[b] = 1; B.ways[a + '-' + b] = 1; X.P.known[b] = Math.max(X.P.known[b] || 0, lvl); }
}
// A man met inside who comes over to the school: no better than the country he was found in makes him.
function placeRecruit(X, how) { const g = makeGladiator(WILD_RECRUIT[X.t - 1] + 2); g.morale = 60; welcome(g); G.roster.push(g); addStory(g, how); return g; }
// What lives in a lair, by its skulls: the beast, its plural, and its young.
const PLACE_BEAST = [['wolf', 'wolves', 'cubs'], ['boar', 'boars', 'striped young'], ['bear', 'bears', 'cubs'], ['lion', 'lions', 'cubs'], ['lion', 'lions', 'cubs']];

const PLACE_SITS = {
  // ---- bad going, in a lair ----
  badair: { in: 'lair', k: 'hazard', title: 'Bad air',
    text: () => 'The way dips, and at the bottom of the dip the torches burn low and blue. The air down there is bad, and the way on is through it.',
    opts: [
      { label: () => 'Go through at a run (every man is hurt a little, and tired)', run: () => { fieldParty().forEach(g => placeHurt(g, 0.1)); taleTire(6); return 'They go through at a run with their cloaks over their faces. Every man comes out the far side grey and retching, and the worse for it.'; } },
      { label: () => 'Wait for the wind to turn and clear it (a week)', run: () => { placeWeek(); return 'You wait at the top of the dip. On the fifth day the wind goes round and the torches burn yellow again. Nobody is hurt, and a week is gone.'; } },
      { need: withStaff('medicus'), label: (X, w) => `${w.name}, your medicus, soaks cloths in sour wine for their mouths (no harm)`, run: (X, w) => `${w.name} has every man tie a cloth soaked in sour wine over his mouth and nose, and sends them through two at a time. Nobody is the worse for it.` },
    ] },
  drop: { in: 'lair', k: 'hazard', title: 'A wet drop',
    text: () => 'The way on is down a wet face of rock, twice the height of a man, with nothing on it to hold.',
    opts: [
      { label: () => 'Climb down as you are (a man may fall)', run: () => { if (!chance(0.6)) return 'They go down one at a time, feeling for every hold, and every man reaches the bottom on his feet.'; const g = placeUnlucky(); placeHurt(g, 0.25); placeWound(g, rint(1, 2)); return `<b>${g.name}</b> loses his footing halfway and comes down on the rocks. He can walk, but he will not fight for ${g.injury} week${g.injury === 1 ? '' : 's'}.`; } },
      { label: () => 'Cut steps and rig a rope (a week)', run: () => { placeWeek(); return 'It takes the week to cut steps and hang a rope a man can trust. Nobody falls.'; } },
      { need: withClass('retiarius'), label: (X, g) => `${g.name} knots his net into a ladder (no harm)`, run: (X, g) => `${g.name} ties off his net at the top and shakes it down the face. It holds a man in armour as easily as it holds a man who does not want to be held, and they are all down inside the hour.` },
    ] },
  squeeze: { in: 'lair', k: 'hazard', title: 'A crack in the rock',
    text: () => 'The passage closes to a crack that a man must go through sideways, with his armour off and passed through after him.',
    opts: [
      { label: () => 'Strip, and pass the gear through by hand (tiring)', run: () => { taleTire(12); return 'It is slow, cold work, and every man is scraped raw by the end of it. They arm again on the far side, tired before anything has begun.'; } },
      { label: () => 'Send one man to look for a way round (a week)', run: () => { placeWeek(); return 'He is gone four days, and comes back with a way round that a mule could walk. A week is gone.'; } },
      { need: withTrait('brute'), label: (X, g) => `${g.name} puts his shoulder to the slab that blocks it (he strains himself)`, run: (X, g) => { placeHurt(g, 0.08); g.fatigue = clamp(g.fatigue + 20, 0, 100); return `${g.name} sets his back against one wall and his feet against the slab, and the slab moves. The others walk through upright. He is no use for anything for the rest of the day.`; } },
    ] },
  // ---- bad going, in a camp ----
  caltrops: { in: 'camp', k: 'hazard', title: 'The path is sown',
    text: () => 'Your first man stops with one foot in the air. Under the leaves the path is sown with iron caltrops, and further on there is a pit with a lid of hurdles.',
    opts: [
      { label: () => 'Walk it, and trust to luck (a man may be lamed)', run: () => { if (!chance(0.65)) return 'They walk it in each other\'s footprints, and luck holds.'; const g = placeUnlucky(); placeHurt(g, 0.1); placeWound(g, rint(1, 2)); return `<b>${g.name}</b> finds one with his heel. It goes through the boot. He will not fight for ${g.injury} week${g.injury === 1 ? '' : 's'}.`; } },
      { label: () => 'Probe every step with a spear (a week)', run: () => { placeWeek(); return 'You clear it a pace at a time, by night, and fill your helmets with their iron. A week is gone.'; } },
      { need: withTrait('watchful'), label: (X, g) => `${g.name} sees where the leaves have been laid, and leads them round (no harm)`, run: (X, g) => `${g.name} looks at the path for a long moment, and then walks off it to the left, through the nettles. Everyone follows him. Nobody treads on anything.` },
    ] },
  thorn: { in: 'camp', k: 'hazard', title: 'A hedge of cut thorn',
    text: () => 'A hedge of cut blackthorn, as high as a man and staked down, closes the way from bank to bank.',
    opts: [
      { label: () => 'Hack a way through it (tiring, and they bleed)', run: () => { taleTire(10); fieldParty().forEach(g => placeHurt(g, 0.05)); return 'It takes the afternoon, and every man is torn to the elbows by the end of it.'; } },
      { label: () => 'Burn it (those at the fire will see the smoke, and stand to)', run: X => { placeRouse(X); return 'It burns like a torch, and the smoke stands up over the trees for anyone to see. The way is open. They will be waiting for you, and they will have called in a man from the pickets.'; } },
      { need: withStaff('faber'), label: (X, w) => `${w.name}, your armourer, cuts the stakes and rolls it aside (no harm)`, run: (X, w) => `${w.name} has shears for wire and a saw for anything else. He cuts the stakes at the ground, and four men roll a length of the hedge aside like a carpet.` },
    ] },
  dogs: { in: 'camp', k: 'hazard', title: 'Dogs on a chain',
    text: () => 'Two big dogs are chained across the path. They are on their feet, and they have not barked yet.',
    opts: [
      { label: () => 'Kill them quickly (a man is bitten)', run: () => { const g = placeUnlucky(); placeHurt(g, 0.15); const bad = chance(0.4); if (bad) placeWound(g, 1, 'claw'); return `It is done in a moment, but not before one of them has <b>${g.name}</b> by the forearm.${bad ? ' It is a week before he can hold a shield.' : ' He binds it up and says nothing.'}`; } },
      { label: () => 'Go wide round them, through the bog (tiring)', run: () => { taleTire(14); return 'You go a long way round, to the knees in black water, and come back to the path beyond the reach of the chains. The dogs watch you the whole way and never make a sound.'; } },
      { need: withTrait('beastslayer'), label: (X, g) => `${g.name} walks up to them with the day's meat (no harm)`, run: (X, g) => `${g.name} goes forward alone, talking low, with his hands full of meat. When your men pass, the dogs are eating, and he is scratching one of them behind the ear.` },
    ] },
  // ---- bad going, in a ruin ----
  prop: { in: 'ruin', k: 'hazard', title: 'One rotten prop',
    text: () => 'The roof of the passage is held up by a single prop, black with rot, and the passage is the only way on.',
    opts: [
      { label: () => 'Go under it one at a time, and quickly (it may come down)', run: () => { if (!chance(0.35)) return 'They go under it one at a time, on their toes, holding their breath. It holds.'; const g = placeUnlucky(); placeHurt(g, 0.3); placeWound(g, rint(2, 4)); return `It comes down on the last man through. They dig <b>${g.name}</b> out alive. He is out for ${g.injury} weeks.`; } },
      { label: () => 'Shore it with timber from the fallen roof (a week)', run: () => { placeWeek(); return 'You drag beams from the hall behind you and build a frame under it that would hold a temple. A week is gone.'; } },
      { need: withStaff('faber'), label: (X, w) => `${w.name}, your armourer, wedges it in an hour (no harm)`, run: (X, w) => `${w.name} looks at it, sends for two spear shafts and a shield, and wedges the lot under the lintel. "Do not lean on it," he says, and walks through.` },
    ] },
  flood: { in: 'ruin', k: 'hazard', title: 'Black water',
    text: () => 'The stair goes down into black water. The way on is across a flooded cellar, chest deep, and nobody can see the floor of it.',
    opts: [
      { label: () => 'Wade it (cold, and tiring)', run: () => { taleTire(12); fieldParty().forEach(g => placeHurt(g, 0.05)); return 'They wade it with their swords held over their heads. It is colder than it looked, and it takes the heart out of them for a while.'; } },
      { label: () => 'Dam the stair with rubble and bale it (a week)', run: () => { placeWeek(); return 'It is a week of passing helmets full of water up a stair. At the end of it the floor is mud, and can be walked.'; } },
      { need: withTrait('travelled'), label: (X, g) => `${g.name} has crossed worse: he ropes them together and finds the steps with his feet (a little tiring)`, run: (X, g) => { taleTire(4); return `${g.name} ties them in a line and goes first, feeling for each step with his foot before he trusts it. Nobody goes under.`; } },
    ] },
  slab: { in: 'ruin', k: 'hazard', title: 'A slab that sits too low',
    text: () => 'One slab in the floor of the passage sits a hair lower than the rest. The men who built this place did not want visitors.',
    opts: [
      { label: () => 'Step over it and go on (there may be another)', run: () => { if (!chance(0.3)) return 'Every man steps over it. Nothing happens.'; const g = placeUnlucky(); placeHurt(g, 0.2); placeWound(g, rint(1, 3), 'deep'); return `There is a second one, further on. A block the size of a millstone comes out of the wall and takes <b>${g.name}</b> across the shoulder. He is out for ${g.injury} week${g.injury === 1 ? '' : 's'}.`; } },
      { label: () => 'Spring it from a distance (whoever is deeper in will hear)', run: X => { placeRouse(X); return 'A thrown stone does it. Half the wall comes down with a noise like a cart on a bridge, and the dust takes an hour to settle. The way is clear. Whoever is further in knows now that they have company.'; } },
      { need: withTrait('gravewise'), label: (X, g) => `${g.name} has seen its like, and wedges it (no harm)`, run: (X, g) => `${g.name} kneels, runs a knife round the edge of the slab and taps in three wedges. "They all did it the same way," he says. He walks across it to prove it.` },
    ] },

  // ---- to be settled, in a lair ----
  young: { in: 'lair', k: 'choice', title: 'The young of the place',
    text: X => `In a hollow lined with fur lie three ${PLACE_BEAST[X.t - 1][2]}, too small to run. They watch your men without any fear.`,
    opts: [
      { label: () => 'Leave them where they are', run: () => 'You leave them. One of them follows the column a little way, and then goes back.' },
      { label: () => 'Kill them (nothing will grow up here; their dam will fight the harder)', run: X => { const H = placeHeart(X)[0]; if (!H.traits.includes('lionheart')) H.traits.push('lionheart'); G.fame += 1; return 'It is quickly done. Somewhere further in, something that heard it begins to make a noise your men do not like. The shepherds will thank you for it: +1 fame.'; } },
      { label: () => 'Take them alive for the beast-dealers (heavy, slow work)', run: X => { taleTire(8); return `They go into a cloak tied at the corners, biting. A dealer in town will give <b class="gold num">${placeCarry(X, 18)}</b> denarii for them, if you get them there.`; } },
      { need: withTrait('beastslayer'), label: (X, g) => `${g.name} sets them crying, and waits where the dam will come (one of the heart's comes alone)`, run: (X, g) => { placeHurt(g, 0.05); return placeThin(X) ? `${g.name} pinches one until it squeals, and stands back in the dark with his spear low. What comes is not the great one, but it comes alone and in a hurry, and it does not go back.` : `${g.name} pinches one until it squeals, and waits. Nothing comes. Whatever is in there is not to be drawn.`; } },
    ] },
  herdboy: { in: 'lair', k: 'choice', title: 'A boy in the rocks',
    text: () => 'A shepherd\'s boy is wedged into a crack too narrow for anything with teeth to follow. He has been there two days. He says he has watched them go by, morning and evening, and counted.',
    opts: [
      { label: () => 'Hear what he counted, then send him home with bread (you learn what is ahead, and how strong)', run: X => { placeTold(X, 2); taleCheer(2); return 'He counts on his fingers, twice, to be sure. Then he takes the bread in both hands and goes down the hill without looking back. Your men are the better for having seen him go.'; } },
      { label: () => 'Send him home at once (his village will remember it)', run: () => { G.fame += 2; return 'He is gone before you have finished saying it. By the time you are home his whole village will know who pulled him out: +2 fame.'; } },
      { label: () => 'Leave him: there is no time', run: () => { taleCheer(-2); return 'You leave him in his crack. The men do not look at you for a while.'; } },
    ] },
  kill: { in: 'lair', k: 'choice', title: 'A fresh kill',
    text: () => 'A heifer lies half eaten across the way, still warm. They will come back to it tonight.',
    opts: [
      { label: () => 'Lie up by it and take them as they come (a week; one of the heart\'s will not go home)', run: X => { placeWeek(); const g = placeUnlucky(); placeHurt(g, 0.1); return placeThin(X) ? `You wait four nights. On the fifth one of them comes to the meat alone, and your men are on it before it can turn. <b>${g.name}</b> is clawed, not badly.` : 'You wait the week out. Nothing comes back to the meat.'; } },
      { label: () => 'Go on, and let them eat', run: () => 'You step over it and go on.' },
      { need: withStaff('medicus'), label: (X, w) => `${w.name}, your medicus, dresses the meat with hellebore (the heart is sick when you reach it)`, run: (X, w) => { placeSoften(X, 0.25); return `${w.name} opens his chest, puts on gloves, and works on the carcass for some time. "Do not touch your mouths," he says. Whatever eats here tonight will be sick and slow for days.`; } },
    ] },
  hunter: { in: 'lair', k: 'choice', title: 'A hunter under a ledge',
    text: () => 'A man lies under a ledge with his thigh laid open: a hunter, three days here by his own count. He asks for water. Then he asks you to finish what he came to do.',
    opts: [
      { label: () => 'Bind his leg and leave him food; he can crawl out behind you (a little tiring)', run: X => { taleTire(4); const it = wildPiece(X.t); X.P.carried.push({ it }); return `Your men do what they can for him. He gives you what he carried, since he will not need it this year: ${itemName(it)}.`; } },
      { label: () => 'Take his gear and leave him', run: X => { taleCheer(-4); const it = wildPiece(X.t); X.P.carried.push({ it }); return `You take ${itemName(it)} from beside him. He watches you do it and says nothing. Neither do your men.`; } },
      { need: withStaff('medicus'), label: (X, w) => `${w.name}, your medicus, sews him up; he tells where they lie (you learn what is ahead)`, run: (X, w) => { placeTold(X, 1); const it = wildPiece(X.t); X.P.carried.push({ it }); return `${w.name} sews him up by torchlight while he talks. He knows every turn of this place and what sleeps at each. He makes you take his gear: ${itemName(it)}.`; } },
    ] },
  bones: { in: 'lair', k: 'choice', title: 'A drift of bones',
    text: () => 'The floor is deep in bones, and they are not all sheep. Among them are things that were never a beast\'s: a belt, a boot, the hoops of a bucket.',
    opts: [
      { label: () => 'Turn the bones over for what the dead were carrying (noisy; something may be sleeping there)', run: X => { const c = placeCarry(X, 10); if (!chance(0.35)) return `It is ugly work. It turns up <b class="gold num">${c}</b> denarii in coin and buckles.`; const g = placeUnlucky(); placeHurt(g, 0.15); return `It turns up <b class="gold num">${c}</b> denarii in coin and buckles, and something that was asleep under the heap. <b>${g.name}</b> is bitten through the hand before it is dead.`; } },
      { label: () => 'Leave the dead alone', run: () => 'You go round by the wall, and nobody speaks until you are past.' },
      { need: withTrait('gravewise'), label: (X, g) => `${g.name} knows where a dead man keeps his money (no risk)`, run: (X, g) => `${g.name} goes straight to three places in the heap, as if he had put the things there himself, and comes back with <b class="gold num">${placeCarry(X, 14)}</b> denarii sewn into belts and boot linings.` },
    ] },
  outcast: { in: 'lair', k: 'choice', title: 'An old one, alone',
    text: X => `An old ${PLACE_BEAST[X.t - 1][0]}, grey at the muzzle and lame, lies by itself where the way widens. It lifts its head and looks at you. It does not get up.`,
    opts: [
      { label: () => 'Kill it and take the pelt', run: X => `It dies without a sound. The pelt is scarred, and worth <b class="gold num">${placeCarry(X, 6)}</b> denarii.` },
      { label: () => 'Walk round it', run: () => 'It watches you go by, and puts its head down again.' },
      { need: withTrait('beastslayer'), label: (X, g) => `${g.name} reads it (you learn how strong the heart is)`, run: (X, g) => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return `${g.name} squats and looks at it for a while: the old wounds, and which of them are new. "This was the one that led," he says. "The one that drove it out is half as big again, and it is not alone." You know now what is waiting.`; } },
    ] },
  pit: { in: 'lair', k: 'choice', title: 'A hunter\'s pit',
    text: () => 'Somebody dug a pit across the game trail years ago, and staked it. The cover has fallen in, but the stakes are sound.',
    opts: [
      { label: () => 'Cover it again, and drive the next of them onto it (tiring; one of the heart\'s will not be there)', run: X => { taleTire(10); return placeThin(X) ? 'You roof it with branches and leaves, and send two men round to make a noise. Something comes down the trail at a run and goes through the branches. It does not come out.' : 'You roof it and beat the cover behind it, but nothing comes down the trail.'; } },
      { label: () => 'Pull the stakes for their iron', run: X => `They are good iron, forged for the work. A smith will give <b class="gold num">${placeCarry(X, 5)}</b> denarii for them.` },
      { label: () => 'Leave it as it is', run: () => 'You go round it.' },
      { need: withClass('retiarius'), label: (X, g) => `${g.name} hangs his net over it in place of branches (one of the heart's will not be there)`, run: (X, g) => (placeThin(X) ? `${g.name} pegs his net across the mouth of the pit and strews it. What comes down the trail an hour later goes in with the net wrapped round it, and makes very little noise.` : `${g.name} pegs his net across the pit, but nothing comes down the trail.`) },
    ] },
  water: { in: 'lair', k: 'choice', title: 'Where they drink',
    text: () => 'A seep of water has made a pool here, and the mud round it is printed all over.',
    opts: [
      { label: () => 'Count the prints (you learn how strong the heart is)', run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return 'It takes a while to tell one from another. In the end you know how many drink here, and that one of them leaves a print a man could put both hands in.'; } },
      { label: () => 'Fill the skins and let the men sit an hour', run: () => { taleTire(-8); return 'They drink, and wash, and sit with their backs to the rock. They get up the better for it.'; } },
      { need: withOrigin('Numidia', 'Germania'), label: (X, g) => `${g.name} tracked for his living once: he follows the freshest line (you learn what is ahead)`, run: (X, g) => { placeTold(X, 1); return `${g.name} is gone most of the day, and comes back with mud to the knees and every turn of the place in his head: where they lie, where there is nothing, and where a man could sleep.`; } },
    ] },
  altar: { in: 'lair', k: 'choice', title: 'An altar in the rock',
    text: () => 'Long ago somebody cut a niche in the rock here and set a horned god in it. There are offerings: coins gone green, a knife, a string of teeth.',
    opts: [
      { label: () => 'Leave a coin of your own (10 denarii; the men go on easier)', ok: () => G.denarii >= 10, run: () => { G.denarii -= 10; taleCheer(4); return 'You put down ten denarii among the green ones. The men touch the rock as they pass.'; } },
      { label: () => 'Take what is there (the men will not like it)', run: X => { taleCheer(-3); return `It comes to <b class="gold num">${placeCarry(X, 8)}</b> denarii. Nobody will carry the string of teeth.`; } },
      { label: () => 'Touch nothing', run: () => 'You go by.' },
      { need: withTrait('blessed'), label: (X, g) => `${g.name}, whom the goddess watches, says the words`, run: (X, g) => { taleCheer(6); return `${g.name} stands before the niche with his head covered and says something none of the others know. The torches burn straight for a moment. Every man goes on as if he had slept.`; } },
    ] },
  fear: { in: 'lair', k: 'choice', title: 'The sound of it', who: () => fieldParty().slice().sort((a, b) => a.morale - b.morale)[0] || null,
    text: X => `From somewhere ahead comes a sound that is felt in the chest before it is heard. <b>${X.man ? X.man.name : 'One of your men'}</b> has stopped walking. He says he will not go on.`,
    opts: [
      { label: () => 'Tell him he may walk last, and be last through every gap', run: X => { evMor(X.man, -5); return 'He walks last. He does not thank you for it, and he does not run.'; } },
      { label: () => 'Shame him before the others (it may stiffen him, or break him)', run: X => { if (chance(0.5)) { evMor(X.man, 10); return 'He goes white, and then red, and then he pushes to the front and stays there.'; } evMor(X.man, -12); taleCheer(-2); return 'He takes it with his eyes on the ground. He goes on, but there is nothing in him, and the others have seen it.'; } },
      { need: X => fieldParty().find(g => g !== X.man && (g.traits.includes('lionheart') || g.traits.includes('steady'))) || null, label: (X, g) => `${g.name} takes him by the arm and says something nobody else hears`, run: (X, g) => { evMor(X.man, 8); const sworn = X.man && makeBond(g, X.man, 'friend'); return `${g.name} walks beside him the rest of the way.${sworn ? ' It is the beginning of something: the two are friends from this day.' : ' He is steadier for it.'}`; } },
    ] },
  smoke: { in: 'lair', k: 'choice', title: 'A chimney in the rock',
    text: () => 'A draught pulls steadily up a crack in the roof. Whatever lies ahead, this is its chimney, and the wind is behind you.',
    opts: [
      { label: () => 'Light green wood and smoke them (tiring; the heart is the weaker for it)', run: X => { taleTire(8); placeSoften(X, 0.15); return 'You cut green stuff until dark, and feed the fire all night. By morning the whole hill is coughing. They will come to you half blind.'; } },
      { label: () => 'Go on quietly', run: () => 'You leave the wind alone.' },
      { need: withOrigin('Britannia', 'Gaul'), label: (X, g) => `${g.name} knows which wood makes the sickening smoke (the heart is much the weaker)`, run: (X, g) => { placeSoften(X, 0.25); return `${g.name} will have nothing but yew and wet elder, and he will not let anybody stand downwind of it. What it does to a man, he says, it does to anything with lungs.`; } },
    ] },
  dog: { in: 'lair', k: 'choice', title: 'A shepherd\'s dog',
    text: () => 'A big rough-coated dog stands over a dead shepherd, and has stood there some days by the look of it. It shows its teeth, and it does not move.',
    opts: [
      { label: () => 'Feed it until it will be led (it knows where they lie: you learn what is ahead)', run: X => { placeTold(X, 1); taleCheer(2); return 'It takes half the day and most of the dried meat. After that it goes ahead of the column, and stops and looks back at every place where something is waiting.'; } },
      { label: () => 'Bury the man; the dog may do as it likes (a little tiring)', run: () => { taleTire(6); taleCheer(3); G.fame += 1; return 'You cover him with stones and put his crook on top. The dog lies down on the cairn. It will be told in his village who did it: +1 fame.'; } },
      { label: () => 'Go round', run: () => 'You go round. It turns to watch you until you are out of sight.' },
    ] },
};

Object.assign(PLACE_SITS, {
  // ---- to be settled, in a camp ----
  hostage: { in: 'camp', k: 'choice', title: 'A man tied to a wheel',
    text: () => 'A young man is tied to a cart wheel with his hands behind him: a carter\'s son, by his boots, kept for what his father will pay. He has seen you, and he has the sense to keep quiet.',
    opts: [
      { label: () => 'Cut him loose and send him down the track (the Guild will hear of it; he may be seen going)', run: X => { favor('guild', 3); if (!chance(0.25)) return 'He goes down the track bent double, and nobody sees him go. The Guild will know by tomorrow who sent him home.'; placeRouse(X); return 'He goes down the track at a run, and somebody at the fire sees him go. They will be standing to when you come, with a man called in from the pickets. The Guild will know who sent him home.'; } },
      { label: () => 'Leave him tied until it is over, and take him home yourself (his father pays, if you come out)', run: X => `You tell him to sit still and be patient. His father has <b class="gold num">${placeCarry(X, 25)}</b> denarii for the man who brings him to the door.` },
      { label: () => 'Ask him what he has seen from where he sits (you learn what is ahead)', run: X => { placeTold(X, 1); return 'He has had four days to watch them come and go, and nothing else to do. He tells you where the pickets stand and where nobody ever goes.'; } },
    ] },
  sleeper: { in: 'camp', k: 'choice', title: 'A lookout, asleep',
    text: () => 'Their lookout is asleep against a tree, with a horn across his knees.',
    opts: [
      { label: () => 'Cut his throat (the fire is not warned)', run: X => { placeSoften(X, 0.12); return 'Nobody blows that horn. The men at the fire will be caught sitting.'; } },
      { label: () => 'Bind and gag him, and bring him along (the Magistrate pays for a live one; he is slow company)', run: X => { placeSoften(X, 0.12); taleTire(5); return `He wakes with a hand over his mouth. The Magistrate will give <b class="gold num">${placeCarry(X, 15)}</b> denarii for him alive. Nobody blows the horn.`; } },
      { need: withTrait('reaver'), label: (X, g) => `${g.name} wakes him with a knife under his eye, and asks him things (you learn what is ahead, and how strong)`, run: (X, g) => { placeSoften(X, 0.12); placeTold(X, 2); return `${g.name} has done this before. The man tells him how many are at the fire, who leads them, and which way the pickets face. Then ${g.name} takes the horn, and the man is not seen again.`; } },
    ] },
  turncoat: { in: 'camp', k: 'choice', title: 'One who wants out',
    text: X => `A man steps out of the brush with his hands open. He is one of theirs, and he has had enough of it. For ${20 * X.t} denarii and a head start he will tell you all he knows, and he will not be at the fire when you come to it.`,
    opts: [
      { label: X => `Pay him (${20 * X.t} denarii; you learn what is ahead and how strong, and the heart is a man short)`, ok: X => G.denarii >= 20 * X.t, run: X => { G.denarii -= 20 * X.t; placeTold(X, 2); placeThin(X); return 'He counts the money twice, tells it all in a low quick voice, and goes down the hill without his spear.'; } },
      { label: () => 'Take him along at spear-point instead (he may lead true, or shout)', run: X => { if (chance(0.5)) { placeTold(X, 1); return 'He leads true, with a spear at his kidneys, and points out every picket. You let him go at the end of it.'; } placeRouse(X); return 'At the first bend he fills his lungs and shouts. He does not shout twice, but once is enough: they will be standing to, with a man called in.'; } },
      { label: () => 'Send him away', run: () => 'He shrugs and goes back into the brush.' },
    ] },
  horses: { in: 'camp', k: 'choice', title: 'The horse lines',
    text: () => 'Their horses and mules are picketed in a hollow, with one boy to mind them.',
    opts: [
      { label: () => 'Cut the lines and drive the beasts through the camp (the heart is caught among them)', run: X => { placeSoften(X, 0.15); return 'Thirty frightened animals go through the fire at a gallop. When you come up behind them, half the camp is trampled and the other half is chasing horses.'; } },
      { label: () => 'Lead two mules away quietly (they are worth money)', run: X => `The boy is looking the other way. Two good mules are worth <b class="gold num">${placeCarry(X, 20)}</b> denarii in any market.` },
      { label: () => 'Leave them: the boy has not seen you', run: () => 'You go by on the far side of the hollow.' },
      { need: withOrigin('Numidia', 'Thrace'), label: (X, g) => `${g.name} grew up among horses: he leads the whole string away without a sound (they are worth money, and nobody at the fire can ride for help)`, run: (X, g) => { placeSoften(X, 0.08); return `${g.name} walks in among them, clicking his tongue, and they follow him out of the hollow like dogs. The string is worth <b class="gold num">${placeCarry(X, 32)}</b> denarii, and the men at the fire are on foot.`; } },
    ] },
  wine: { in: 'camp', k: 'choice', title: 'The wine',
    text: () => 'A cart of wine jars, taken off the road and not yet broached, stands under an awning. They mean to drink it tonight.',
    opts: [
      { label: () => 'Let your men have a jar (their spirits rise; they are slower for it)', run: () => { taleCheer(6); taleTire(8); return 'One jar goes round, and then a second. They go on in good heart, and not very fast.'; } },
      { label: () => 'Leave it, and come at them late, when it is drunk (a week; they fight the worse)', run: X => { placeWeek(); placeSoften(X, 0.2); return 'You lie up in the bracken and listen to them drink it. It takes them most of a week. When you come down they can hardly find their swords.'; } },
      { need: withStaff('medicus'), label: (X, w) => `${w.name}, your medicus, has poppy in his chest: it goes into the jars (the heart fights much the worse)`, run: (X, w) => { placeSoften(X, 0.3); return `${w.name} lifts each seal with a hot knife and puts it back as he found it. By the time you reach the fire they are dull, slow and sick.`; } },
    ] },
  pen: { in: 'camp', k: 'choice', title: 'Villagers in a pen',
    text: () => 'Six villagers are penned in a fold of hurdles, with their hands tied: to be sold south, when the slavers\' agent comes.',
    opts: [
      { label: () => 'Break the pen now (they scatter; the camp will know something is wrong)', run: X => { G.fame += 2; favor('temple', 2); placeRouse(X); return 'They go in six directions, and one of them is seen. The fire will be standing to when you reach it, with a man called in. It will be told in their village who let them out: +2 fame, and the Temple hears of it.'; } },
      { label: () => 'Tell them to lie still until it is over (the Temple will hear how they were brought out)', run: X => { X.P.carried.push({ favor: ['temple', 3] }); return 'They lie down in the straw and do not make a sound. If you come out of this, you bring them with you, and their priest will know who did it.'; } },
      { need: () => (G.roster.length < capacity() ? { name: 'One of them' } : null), label: () => 'One of them, a smith\'s son, asks for a sword in place of the road home (he joins your school)', run: X => { const g = placeRecruit(X, 'Taken out of an outlaws\' slave pen, and asked for a sword in place of the road home.'); return `You cut him loose and put a dead man's sword in his hand. <b>${g.name}</b>, a ${CLASSES[g.cls].name} by build, is with your school from now on. The rest lie still.`; } },
    ] },
  cook: { in: 'camp', k: 'choice', title: 'The cook',
    text: () => 'An old woman is stirring a pot over a fire of her own. She looks up without surprise. "You will want to know how many," she says.',
    opts: [
      { label: X => `Give her silver (${10 * X.t} denarii; you learn what is ahead, and how strong)`, ok: X => G.denarii >= 10 * X.t, run: X => { G.denarii -= 10 * X.t; placeTold(X, 2); return 'She tells you how many, and who leads them, and where each of them sleeps, and puts the silver in the pot.'; } },
      { label: () => 'Eat what she offers, and say nothing', run: () => { taleTire(-6); return 'It is mutton, and it is good. They go on the better for it. She says nothing more.'; } },
      { label: () => 'Threaten her (she may talk, or scream)', run: X => { if (chance(0.5)) { placeTold(X, 1); return 'She looks at the sword and tells you where the pickets are. She does not tell you how many are at the fire.'; } placeRouse(X); return 'She screams like a kite. They will be standing to when you come, with a man called in.'; } },
      { need: withStaff('cook'), label: (X, w) => `${w.name}, your cook, tastes the pot and tells her what it wants (she tells him the rest for nothing)`, run: (X, w) => { placeTold(X, 2); taleTire(-4); return `${w.name} tastes it, makes a face, and finds her some thyme. By the time the pot is right she has told him how many they are, who leads them and where each one sleeps, and fed your men besides.`; } },
    ] },
  tallies: { in: 'camp', k: 'choice', title: 'Tally sticks',
    text: () => 'In a lean-to are bundles of tally sticks, each notched and tied with a carter\'s token: who has paid these men for the use of the road, and how much.',
    opts: [
      { label: () => 'Take them to the Magistrate (if you come out)', run: X => { X.P.carried.push({ favor: ['magistrate', 4] }); return 'They go into a sack. The Magistrate will be glad to know which of the town\'s carters have been paying robbers.'; } },
      { label: () => 'Take them to the Guild, who will pay to see them burned (if you come out)', run: X => `They go into a sack. The Guild will give <b class="gold num">${placeCarry(X, 25)}</b> denarii to have them, and no questions.` },
      { label: () => 'Burn them here', run: () => 'They burn well. Nobody will ever know who paid.' },
      { need: withStaff('dispensator'), label: (X, w) => `${w.name}, your steward, reads the notches (he knows whose mark is on the thickest bundle)`, run: (X, w) => `${w.name} runs his thumb down the notches and whistles. The thickest bundle carries the mark of the Guild's own factor. The Guild will give <b class="gold num">${placeCarry(X, 40)}</b> denarii to have that one, and will not haggle.` },
    ] },
  wounded: { in: 'camp', k: 'choice', title: 'One of theirs, hurt',
    text: () => 'A man lies in a lean-to with a spear wound gone bad. His own people have left him water, and nothing else.',
    opts: [
      { label: () => 'Finish him', run: () => 'It is a kindness, of a sort.' },
      { label: () => 'Ask him who leads here, and how many stand with him (you learn how strong the heart is)', run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return 'He owes them nothing. He tells you the leader\'s name, how he fights, and how many will stand with him.'; } },
      { need: X => (G.roster.length < capacity() ? withStaff('medicus')(X) : null), label: (X, w) => `${w.name}, your medicus, cleans the wound; the man swears he is done with them (he joins your school, hurt)`, run: (X, w) => { const g = placeRecruit(X, 'An outlaw left to die by his own people, and mended by the school\'s medicus.'); g.injury = 4; g.hp = Math.round(maxHp(g) * 0.4); g.morale = 45; return `${w.name} cuts and washes and binds. <b>${g.name}</b> will not fight for four weeks, but he will live, and he says he knows whom he owes it to.`; } },
    ] },
  laverna: { in: 'camp', k: 'choice', title: 'The thieves\' altar',
    text: () => 'They have set up a stone to the goddess of thieves, and hung it with what they could not sell: rings, a child\'s amulet, a priest\'s headband.',
    opts: [
      { label: () => 'Take it all (the men are uneasy)', run: X => { taleCheer(-2); return `It comes to <b class="gold num">${placeCarry(X, 14)}</b> denarii. The men who carry it keep it away from their skin.`; } },
      { label: () => 'Take only the priest\'s things, for the Temple (if you come out)', run: X => { X.P.carried.push({ favor: ['temple', 3] }); return 'You take the headband and the amulet, and leave her the rings.'; } },
      { label: () => 'Leave it', run: () => 'You leave her what is hers.' },
      { need: withTrait('blessed'), label: (X, g) => `${g.name}, whom the goddess watches, asks her leave first (it is all taken, and nobody is uneasy)`, run: (X, g) => { taleCheer(2); return `${g.name} pours a little wine at the foot of the stone and says that what was stolen is only being stolen back. Nobody minds carrying it after that: <b class="gold num">${placeCarry(X, 14)}</b> denarii.`; } },
    ] },
  ring: { in: 'camp', k: 'choice', title: 'A fight in a ring',
    text: () => 'In a hollow two of them are fighting with knives inside a ring of others, for a share of something. Nobody is watching the path.',
    opts: [
      { label: () => 'Go round while they are busy', run: () => 'You go round. Somebody wins, by the noise.' },
      { label: () => 'Rush them (a fight, here and now, with the watchers half drunk; they will not be at the fire)', run: X => { const foes = wildMen(X.t, Math.max(1, Math.round(wildCount(X.t) * PLACE_OUTLIERS))); foes.forEach(f => { f.hp = Math.round(f.hp * 0.8); }); placeThin(X); return placeFight(X.s, 'The men at the ring', foes); } },
      { need: withTrait('pitfighter', 'duelist'), label: (X, g) => `${g.name} walks into the ring and calls out the winner (he fights alone; their best man will not be at the fire)`, run: (X, g) => { placeThin(X); return placeFight(X.s, 'The winner of the ring', wildMen(X.t, 1, 3), { solo: g.id }); } },
    ] },
  soldier: { in: 'camp', k: 'choice', title: 'A soldier among them',
    text: X => `One of them wears a legionary's belt. He walks up to you alone and says he was of the garrison, that he is sick of mutton and thieves, and that he will come over to any man who pays a soldier's bounty: ${50 * X.t} denarii.`,
    opts: [
      { label: X => `Pay him (${50 * X.t} denarii; he joins your school, and the heart is a man short)`, ok: X => G.denarii >= 50 * X.t && G.roster.length < capacity(), run: X => { G.denarii -= 50 * X.t; placeThin(X); const g = placeRecruit(X, 'A deserter from the garrison, who sold his sword to the school for a soldier\'s bounty.'); return `He bites one coin, and falls in at the back of the column. <b>${g.name}</b> is yours now.`; } },
      { label: () => 'Take him to the Magistrate as a deserter (he pays for them, if you come out)', run: X => { const c = placeCarry(X, 15); X.P.carried.push({ favor: ['magistrate', 2] }); placeThin(X); return `He is bound before he understands. The Magistrate gives <b class="gold num">${c}</b> denarii for a deserter, and remembers who brought him.`; } },
      { label: () => 'Send him back to his fire', run: () => 'He spits, and goes back.' },
      { need: X => (G.roster.length < capacity() ? withTrait('disciplined', 'drillmaster')(X) : null), ok: X => G.denarii >= 25 * X.t, label: (X, g) => `${g.name} talks to him as one who has stood in a line (${25 * X.t} denarii: half the bounty; he joins your school, and the heart is a man short)`, run: (X, g) => { G.denarii -= 25 * X.t; placeThin(X); const m = placeRecruit(X, 'A deserter from the garrison, talked over to the school by a man who had stood in a line himself.'); makeBond(g, m, 'friend'); return `${g.name} asks him which century, and who his optio was, and whether the bread was as bad as they say. He comes over for half. <b>${m.name}</b> is yours now.`; } },
    ] },

  // ---- to be settled, in a ruin ----
  door: { in: 'ruin', k: 'choice', title: 'A sealed door',
    text: () => 'A side door has been sealed with lead, and somebody has cut a curse into the lead with a nail.',
    opts: [
      { label: () => 'Break it open (what is behind it is yours; the curse is somebody\'s)', run: X => { taleCheer(-3); return `Behind it is a closet of plate, wrapped in rotten linen: <b class="gold num">${placeCarry(X, 16)}</b> denarii. Nothing happens to the men who broke it, yet, and they do not stop thinking about it.`; } },
      { label: () => 'Leave it sealed', run: () => 'You leave it as it was meant to be left.' },
      { need: withTrait('gravewise'), label: (X, g) => `${g.name} knows how such doors were weighted, and opens it without breaking anything`, run: (X, g) => `${g.name} finds the pin in the lintel and draws it. The door swings in on its own weight, with the seal and the curse still whole. "Now it is not broken," he says, "so nobody is cursed." There is plate behind it: <b class="gold num">${placeCarry(X, 20)}</b> denarii.` },
    ] },
  trapped: { in: 'ruin', k: 'choice', title: 'A man under a lintel',
    text: () => 'A tomb-robber lies with his leg under a fallen lintel. He has been there two days, and his friends have not come back for him.',
    opts: [
      { label: () => 'Lift it off him; he can tell you what is ahead (tiring)', run: X => { taleTire(6); placeTold(X, 1); return 'It takes six men and a beam. He tells you every room of the place, crawling beside you, and then he crawls out.'; } },
      { label: () => 'Take his sack and leave him (the men do not like it)', run: X => { taleCheer(-3); return `There are <b class="gold num">${placeCarry(X, 12)}</b> denarii of somebody's grave goods in it. He curses you until you cannot hear him.`; } },
      { label: () => 'Leave him, and his sack', run: () => 'You step over him.' },
      { need: withTrait('brute'), label: (X, g) => `${g.name} lifts it alone; the man will tell him anything (you learn what is ahead, and how strong)`, run: (X, g) => { placeTold(X, 2); return `${g.name} takes the lintel in both arms and stands up with it. The robber looks at him as a man looks at a god, and tells him everything: the rooms, who is in them, and how many.`; } },
    ] },
  mosaic: { in: 'ruin', k: 'choice', title: 'A floor that is a map',
    text: () => 'The floor of this room is a mosaic of the house itself as it stood: every room and passage, with a word set in each.',
    opts: [
      { label: () => 'Copy it onto a tablet (you learn what is ahead)', run: X => { placeTold(X, 1); return 'It takes an hour to copy. Some of the rooms have a little skull set in them, and some a little jar.'; } },
      { label: () => 'Prise out the gilded pieces (the map is spoiled)', run: X => `The gilt pieces come up with a knife: <b class="gold num">${placeCarry(X, 12)}</b> denarii. What is left is a floor with holes in it.` },
      { need: withOrigin('Greece'), label: (X, g) => `${g.name} can read the words (you learn what is ahead, and how strong the heart is)`, run: (X, g) => { const S = placeShape(X.s); placeTold(X, 1); X.P.known[S.heart] = 2; return `${g.name} reads them aloud: the bath, the cold store, the master's strongroom. Beside the strongroom somebody has scratched, much later, how many men it takes to hold it.`; } },
    ] },
  legionary: { in: 'ruin', k: 'choice', title: 'A soldier, unburied',
    text: () => 'A man in a soldier\'s harness sits against the wall where he died, long ago, with his sword across his knees.',
    opts: [
      { label: () => 'Bury him as he would have wished (a little tiring; the men are easier)', run: () => { taleTire(5); taleCheer(4); return 'You lay him under stones, with a coin in his mouth and his face to the east. The men are quieter for it, and steadier.'; } },
      { label: () => 'Take what he carried (the men do not like it)', run: X => { taleCheer(-2); const it = wildPiece(X.t); X.P.carried.push({ it }); return `The leather is dust, but the metal is sound: ${itemName(it)}.`; } },
      { label: () => 'Leave him as he is', run: () => 'You go by, and nobody looks at him.' },
    ] },
  squatters: { in: 'ruin', k: 'choice', title: 'People living in the vault',
    text: () => 'A family is living in the vault: runaways, with a fire, a goat and three children. The man stands in front of them with a billhook, shaking.',
    opts: [
      { label: () => 'Let them be, and ask only what they know of the place (you learn what is ahead)', run: X => { placeTold(X, 1); return 'The woman answers for him. They have lived here two winters, and they know which rooms to keep out of, and why.'; } },
      { label: () => 'Give them bread, and go on', run: () => { taleCheer(2); return 'The children eat it before you are out of the room. Your men walk easier.'; } },
      { label: () => 'Take them to the Magistrate when you come out (he pays for runaways; the men do not like it)', run: X => { taleCheer(-4); return `They come along roped together. The Magistrate gives <b class="gold num">${placeCarry(X, 12)}</b> denarii for the five of them.`; } },
    ] },
  idol: { in: 'ruin', k: 'choice', title: 'A god in a niche',
    text: () => 'A household god of bronze, a hand high, stands in a niche with its silver eyes still in.',
    opts: [
      { label: () => 'Take it (it may sit badly with the men)', run: X => { const c = placeCarry(X, 14), bad = chance(0.3); if (bad) taleCheer(-3); return `It is worth <b class="gold num">${c}</b> denarii.${bad ? ' One of the men swears it turned its head as it went into the sack, and the others half believe him.' : ''}`; } },
      { label: () => 'Leave it an offering (5 denarii; the men are easier)', ok: () => G.denarii >= 5, run: () => { G.denarii -= 5; taleCheer(3); return 'Five denarii go into the niche. It is somebody\'s god, after all.'; } },
      { label: () => 'Leave it', run: () => 'It watches you go.' },
      { need: withTrait('blessed'), label: (X, g) => `${g.name}, whom the goddess watches, asks it to come with you`, run: (X, g) => { taleCheer(3); return `${g.name} speaks to it for a while, and then lifts it down with both hands, as one lifts a child. It rides in his pack, and is worth <b class="gold num">${placeCarry(X, 14)}</b> denarii to anyone who would sell it. The men are glad of it.`; } },
    ] },
  vintage: { in: 'ruin', k: 'choice', title: 'Wine forty years old',
    text: () => 'The cellar is dry, and one rack of jars is still sealed: forty years old, by the consul\'s name on the clay.',
    opts: [
      { label: () => 'Broach one (their spirits rise; a man may be sick)', run: () => { taleCheer(6); if (!chance(0.25)) return 'It has turned to something like honey and smoke. They drink it out of their helmets, and go on singing under their breath.'; const g = placeUnlucky(); placeHurt(g, 0.1); return `Most of it is like honey and smoke. The jar <b>${g.name}</b> opens is not, and he is on his knees for an hour.`; } },
      { label: () => 'Carry out what four men can lift (heavy; a wine merchant will pay)', run: X => { taleTire(8); return `Four jars, slung on spear shafts: <b class="gold num">${placeCarry(X, 20)}</b> denarii to the right buyer.`; } },
      { label: () => 'Leave it', run: () => 'You leave it for the next forty years.' },
      { need: withStaff('cook'), label: (X, w) => `${w.name}, your cook, knows by the seal which jars have kept (nobody is sick, and the best are carried out)`, run: (X, w) => { taleCheer(6); return `${w.name} taps each seal and smells the clay. Two jars he pours on the floor. One goes round the column, and the best four go out on spear shafts: <b class="gold num">${placeCarry(X, 20)}</b> denarii to the right buyer.`; } },
    ] },
  dome: { in: 'ruin', k: 'choice', title: 'A room that whispers',
    text: () => 'The room is round and domed, and a whisper at one wall is heard at the other. Voices come into it from deeper in: whoever holds the heart of this place is talking.',
    opts: [
      { label: () => 'Listen (you learn how strong the heart is)', run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return 'You stand a long time with your ear to the wall. In the end you have counted them, and you know which voice the others stop talking for.'; } },
      { label: () => 'Shout into it (it will sound like a hundred men: some may run, or all may stand to)', run: X => { if (chance(0.5) && placeThin(X)) return 'Your voice goes into the hill and comes back like an army. There is a silence, and then the sound of somebody running, and not towards you.'; placeRouse(X); return 'Your voice goes into the hill and comes back like an army. Nobody runs. They will be waiting, and one more with them than there was.'; } },
      { need: withTrait('watchful'), label: (X, g) => `${g.name} counts them by their voices, and hears where they keep their watch (you learn what is ahead, and how strong)`, run: (X, g) => { placeTold(X, 2); return `${g.name} listens with his eyes shut, moving his lips. He can tell you how many, how far, and behind which doors.`; } },
    ] },
  diggers: { in: 'ruin', k: 'choice', title: 'Others, digging',
    text: () => 'Three men from the town are digging here by lamplight: treasure-hunters, with a mule outside and a hole waist deep.',
    opts: [
      { label: () => 'Let them dig, for a share of what they have', run: X => `They pay to be left alone: <b class="gold num">${placeCarry(X, 10)}</b> denarii, out of the hole.` },
      { label: () => 'Drive them off (a fight, here and now)', run: X => placeFight(X.s, 'The diggers', wildMen(Math.max(1, X.t - 1), 2)) },
      { need: withTrait('travelled'), label: (X, g) => `${g.name} knows their leader from the road (you learn what is ahead)`, run: (X, g) => { placeTold(X, 1); return `${g.name} calls one of them by his name. They have been all through the upper rooms, and they tell him what is in each, and which they ran from.`; } },
    ] },
  chest: { in: 'ruin', k: 'choice', title: 'A box bolted to the floor',
    text: () => 'An iron-bound box is bolted to the floor, and beside the lock there is a small hole that is not a keyhole.',
    opts: [
      { label: () => 'Force it (whoever puts his hand to it may lose the use of it)', run: X => { const c = placeCarry(X, 18); if (!chance(0.5)) return `The lid comes up on the third blow: <b class="gold num">${c}</b> denarii. Whatever was in the little hole has rusted solid.`; const g = placeUnlucky(); placeWound(g, rint(1, 2), 'arm'); return `The lid comes up: <b class="gold num">${c}</b> denarii. So does a needle as long as a finger, through <b>${g.name}</b>'s hand. He will not hold a sword for ${g.injury} week${g.injury === 1 ? '' : 's'}.`; } },
      { label: () => 'Leave it', run: () => 'You leave it bolted to its floor.' },
      { need: withTrait('keen'), label: (X, g) => `${g.name} sees what the little hole is for, and stops it with a wad of leather`, run: (X, g) => `${g.name} plugs the hole before anybody touches the lock. The needle breaks off against the leather. There are <b class="gold num">${placeCarry(X, 18)}</b> denarii in the box.` },
    ] },
  cistern: { in: 'ruin', k: 'choice', title: 'Something in the water',
    text: () => 'A cistern lies open under a hole in the roof, and at the bottom of it, a spear\'s length down, something catches the light.',
    opts: [
      { label: () => 'Send a man down for it (cold; he may come up with nothing)', run: X => { const g = placeUnlucky(); placeHurt(g, 0.08); return chance(0.6) ? `<b>${g.name}</b> goes down three times, and comes up the third time blue, with a silver ewer worth <b class="gold num">${placeCarry(X, 14)}</b> denarii.` : `<b>${g.name}</b> goes down three times, and comes up blue with a handful of roof tile.`; } },
      { label: () => 'Leave it', run: () => 'Whatever it is, it can stay there.' },
      { need: withClass('retiarius'), label: (X, g) => `${g.name} drags the bottom with his net`, run: (X, g) => { const c = placeCarry(X, 14), it = chance(0.5) ? wildPiece(X.t) : null; if (it) X.P.carried.push({ it }); return `${g.name} casts three times and brings up everything on the floor of the cistern: a silver ewer worth <b class="gold num">${c}</b> denarii${it ? `, and ${itemName(it)}` : ''}.`; } },
    ] },
  lamp: { in: 'ruin', k: 'choice', title: 'A lamp, burning',
    text: () => 'In a room deep in the place a lamp is burning, and its wick was trimmed today. Whoever tends it is not here.',
    opts: [
      { label: () => 'Put it out, and wait in the dark for whoever comes (a week; one of the heart\'s will not go back)', run: X => { placeWeek(); return placeThin(X) ? 'On the fourth night somebody comes with a jar of oil, feeling along the wall. He does not go back.' : 'You wait the week out in the dark. Nobody comes.'; } },
      { label: () => 'Leave it burning, and go on quietly', run: () => 'You leave it as you found it.' },
      { need: withTrait('keen', 'watchful'), label: (X, g) => `${g.name} follows the drips of oil on the floor (you learn how strong the heart is)`, run: (X, g) => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return `${g.name} goes off bent double, with a torch held low, and comes back in an hour. He has looked through a crack at the ones who keep the lamp, and counted them.`; } },
    ] },

  // ---- how a bounty is come at ----
  spoor: { in: 'hunt', k: 'choice', title: 'The trail',
    text: () => `The trail is plain now: prints, a kill two days old, and a lie-up in the thorn ahead. <b>${G.bounty ? G.bounty.name : 'The beast'}</b> is close. How will you come at it?`,
    opts: [
      { label: () => 'Go straight in, in line, while the light lasts', run: () => 'You form them up and go in.' },
      { label: () => 'Bait a clearing and wait for it to come to you (a week; it comes hungry and careless)', run: X => { placeWeek(); placeSoften(X, 0.2); return 'You stake a goat in a clearing and lie up round it. For six nights nothing comes. On the seventh it comes, thin and bold.'; } },
      { need: withTrait('beastslayer'), label: (X, g) => `${g.name} finds where it lies up at noon, and brings you to it asleep`, run: (X, g) => { placeSoften(X, 0.3); return `${g.name} goes ahead alone, and comes back at noon with a finger to his lips. You are within a spear's cast of it before it lifts its head.`; } },
    ] },
  watchfire: { in: 'hunt', k: 'choice', title: 'Their fire',
    text: () => `From the ridge you can see their fire, and count the men who come and go from it: <b>${G.bounty ? G.bounty.name : 'the men you came for'}</b>. They do not know you are here. How will you come at them?`,
    opts: [
      { label: () => 'Go down now, openly, and call them out', run: () => 'You go down the hill in line, in plain sight.' },
      { label: () => 'Wait for the night they drink (a week; they fight the worse for it)', run: X => { placeWeek(); placeSoften(X, 0.2); return 'You watch them for six nights. On the seventh a cask comes up from the valley, and by midnight there is not a sober man at the fire.'; } },
      { need: withTrait('reaver'), label: (X, g) => `${g.name} knows how such men post a watch, and takes the sentry first (one of them will not be at the fire)`, run: (X, g) => { placeThin(X); placeSoften(X, 0.1); return `${g.name} is gone an hour, and comes back wiping his knife. Nobody at the fire has looked up.`; } },
    ] },
});

// ---------- the two places that were written, not dealt ----------
// One-Eye's stockade and the hill-king's barrow are the same every time: their passages (to, way), where each node
// stands on the chart (row), and what is at each node (nodes: its kind, its words, who holds it). `like` is the kind
// of place whose words and pictures they borrow where they have none of their own.
const barrowKin = n => { const men = wildMen(5, n, 6); men.forEach(f => { f.traits = [...new Set(f.traits.concat('lionheart'))]; }); return men; };
const barrowNoLions = X => [3, 8].forEach(i => { const F = placeFoes(X.s, i); for (let j = F.length - 1; j >= 0; j--) if (F[j].beast) F.splice(j, 1); });
const PLACE_MADE = {
  hold: { like: 'camp', look: [0, 0, 0, 2, 1, 1, 2, 0],
    to: [[1, 2], [3], [3, 4], [5, 6], [6], [7], [7], []],
    way: [['the causeway', 'the way through the reed beds'], ['the gate, into the yard'], ['the back of the yard', 'the gap by the store sheds'], ['the cellar hatch', 'the door of the hall'], ['the lane behind the hall'], ['the stair up into the hall'], ['the hall itself'], []],
    row: [0, -0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0],
    nodes: [
      { k: 'mouth', mouth: 'A wooden fort stands on an island in the marsh, reached by a single raised path. On the gate tower is a big man wearing a Roman officer\'s helmet: the outlaw chief, Crixos One-Eye. He has a dozen men behind those walls, and not all of them are at the gate.' },
      { k: 'fight', fight: 'The gate at the end of the causeway. Three of his men hold it from behind a hurdle, with javelins.', on: 'The gate is yours, and the causeway behind you is quiet.', foes: () => wildMen(4, 3, 4) },
      { k: 'hazard', id: 'holdReeds', on: 'You are under the palisade, wet to the waist, where nobody keeps a watch.' },
      { k: 'choice', id: 'holdPen', on: 'You are in the yard of the stockade, among the sheds.' },
      { k: 'find', id: 0, on: 'You are among the store sheds, behind the hall.' },
      { k: 'choice', id: 'holdCellar', on: 'You are in the cellar under the hall. Feet go to and fro over your head.' },
      { k: 'fight', fight: 'The door of the hall. His house-guard are here, the ones who eat at his table: three of them, in mail.', on: 'The door of the hall stands open, and nobody is left to shut it.', foes: () => wildMen(4, 3, 6) },
      { k: 'heart', heart: 'The hall. A long fire, a high seat with a bare staff nailed over it, and <b>Crixos One-Eye</b> getting up from the seat with the helmet on his head. The last of his men close round him.',
        foes: () => { const boss = makeEnemy(CHIEF_BUDGET, 4); boss.name = 'Crixos One-Eye'; boss.gear = null; boss.outlaw = true; boss.traits = ['brute', 'ironhide', 'killer', 'lionheart']; boss.hp = maxHp(boss); return [boss].concat(wildMen(4, 5, 4)); } },
    ] },
  barrow: { like: 'ruin', look: [0, 0, 1, 2, 3, 4, 5, 6, 0],
    to: [[1, 2], [3], [3, 4], [5], [6], [7], [7], [8], []],
    way: [['the path between the stones', 'the hollow behind the mound'], ['the door of the mound'], ['the way round to the door', 'the robbers\' shaft'], ['the passage into the hill'], ['the crawl at the bottom'], ['the inner door'], ['the gap into the hall'], ['the last door'], []],
    row: [0, -0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0, 0],
    nodes: [
      { k: 'mouth', mouth: 'At the end of the hill road stands a great burial mound, as big as a temple, ringed with standing stones. It is the tomb of the hill-king. His grandsons have guarded it all their lives, with fierce beasts they keep for the purpose. Nothing in this province is guarded harder.' },
      { k: 'fight', fight: 'Between the stones a fire is burning, and two of the grandsons sit at it with their spears across their knees. They get up when they see you. They do not call for help.', on: 'The watch-fire burns on, with nobody to feed it.', foes: () => barrowKin(2) },
      { k: 'choice', id: 'barrowPens', on: 'You are behind the mound, by the pens of stone and thorn.' },
      { k: 'fight', fight: 'The door of the mound: two stones and a lintel. Before it stand two more of the grandsons, and whatever they keep on a chain there.', on: 'The door of the mound stands open on the dark.', foes: () => barrowKin(2).concat(wildBeasts(5).slice(0, 1)) },
      { k: 'hazard', id: 'barrowShaft', on: 'You are at the bottom of the shaft, among the bones of the men who dug it.' },
      { k: 'hazard', id: 'barrowKings', on: 'You are at the end of the passage of the kings, before the inner door.' },
      { k: 'find', id: 0, on: 'You are in the side chamber, where the king\'s wife lies.' },
      { k: 'choice', id: 'barrowLamps', on: 'You are in the hall of shields, before the last door.' },
      { k: 'heart', heart: 'The king\'s chamber. He lies on a bier of stone with his arms on his breast, and between you and him stand the last of his grandsons, the eldest in front. <b>Cunomor</b> has waited for this all his life.',
        foes: () => [questBoss(5, 'Cunomor', { boost: 6, traits: ['lionheart'] })].concat(barrowKin(4), wildBeasts(5).slice(0, 2)) },
    ] },
};
Object.assign(PLACE_SITS, {
  holdReeds: { in: 'hold', k: 'hazard', title: 'The reed beds',
    text: () => 'There is another way onto the island than the causeway: through the reeds, where the eel-fishers go. The mud takes a man to the thigh, and there are things in it that bite.',
    opts: [
      { label: () => 'Wade it (tiring, and they bleed)', run: () => { taleTire(12); fieldParty().forEach(g => placeHurt(g, 0.06)); return 'It takes half the night. They come out under the palisade black to the chest, pulling leeches off each other.'; } },
      { label: () => 'Cut reeds and lay a path of bundles (a week)', run: () => { placeWeek(); return 'You cut and bind and lay by night, a few paces at a time, and nobody on the wall sees it. A week is gone.'; } },
      { need: withTrait('fleet'), label: (X, g) => `${g.name} finds the fishers' planks, a hand under the water (no harm)`, run: (X, g) => `${g.name} goes ahead, feeling with his feet, and finds what the eel-fishers walk on: a line of planks pegged a hand under the water. The column crosses dry to the knee.` },
    ] },
  holdPen: { in: 'hold', k: 'choice', title: 'The pen in the yard',
    text: () => 'In the middle of the yard is a pen of hurdles, and in it a dozen men and women taken off the roads, waiting for the slavers\' boat.',
    opts: [
      { label: () => 'Break it open, and let them take up whatever is lying about (one of the hall\'s will not be there; two of yours are caught up in it)', run: X => { placeThin(X); const a = placeUnlucky(), b = placeUnlucky(); placeHurt(a, 0.1); if (b !== a) placeHurt(b, 0.1); return 'They come out of the pen like dogs off a chain, and go for the nearest of the men who took them with mattocks and tent poles. It is over before you can stop it, and not without cost to your own.'; } },
      { label: () => 'Tell them to keep down until it is over (there are carters among them: the Guild will hear)', run: X => { X.P.carried.push({ favor: ['guild', 3] }); return 'They get down in the straw. If you walk out of here, they walk out with you.'; } },
      { label: () => 'Leave them: they are not what you came for', run: () => { taleCheer(-3); return 'You go past the pen. They watch you go, and so do your men.'; } },
    ] },
  holdCellar: { in: 'hold', k: 'choice', title: 'A man in the cellar',
    text: () => 'Under the hall is a cellar, and in it, chained by the ankle, a man of thirty who says he was a standard-bearer\'s boy the year the Seventeenth marched north. He has been One-Eye\'s potboy since. He knows the hall above: where each man sits, and where One-Eye keeps his back to the wall.',
    opts: [
      { label: () => 'Strike off his chain and hear him (you learn how strong the hall is, and come up where they do not look)', run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeSoften(X, 0.1); return 'He tells it all in a whisper, with his eyes on the hatch. Then he shows you the stair the potboy uses, which comes up behind the high seat.'; } },
      { label: () => 'Leave him chained until it is over', run: () => 'You tell him to wait. He has had practice.' },
    ] },
  barrowPens: { in: 'barrow', k: 'choice', title: 'The beast pens',
    text: () => 'Behind the mound are pens of stone and thorn, and in them the lions the grandsons keep for the door. A boy of ten is feeding them. He has not seen you.',
    opts: [
      { label: () => 'Kill the lions in their pens (the boy runs to warn the chamber, but there are no lions at the door or in it)', run: X => { barrowNoLions(X); placeRouse(X); return 'It is butcher\'s work, done with spears through the bars. The boy is gone before the first of them is dead. Whoever is inside the hill will know you are coming, and will have sent for another man; but they will have no lions.'; } },
      { label: () => 'Catch the boy, and go on quietly', run: () => 'He bites, and then he is quiet. The lions watch you pass.' },
      { need: withTrait('beastslayer'), label: (X, g) => `${g.name} opens the pens on the far side and drives them out onto the fell (no lions, and nobody is warned)`, run: (X, g) => { barrowNoLions(X); return `${g.name} lifts the hurdles on the side away from the mound and walks the lions out with a torch, as a man walks geese. By morning they are a day's run away. The boy is still asleep.`; } },
    ] },
  barrowShaft: { in: 'barrow', k: 'hazard', title: 'The robbers\' shaft',
    text: () => 'On the north side somebody once sank a shaft into the mound, and never came out of it: the rope is still there, rotten, and the bones are at the bottom. It goes down four times the height of a man.',
    opts: [
      { label: () => 'Go down on your own rope (a man may fall)', run: () => { if (!chance(0.5)) return 'They go down hand under hand, and every man reaches the bottom.'; const g = placeUnlucky(); placeHurt(g, 0.3); placeWound(g, rint(2, 3)); return `The rope holds. <b>${g.name}</b>'s hands do not. He lands among the men who dug the shaft, and will not fight for ${g.injury} weeks.`; } },
      { label: () => 'Timber it and build a ladder (a week)', run: () => { placeWeek(); return 'You cut pine on the fell and build a ladder a mule could climb. A week is gone.'; } },
      { need: withTrait('fleet'), label: (X, g) => `${g.name} goes down first, and makes the rope fast at the bottom (no harm)`, run: (X, g) => `${g.name} goes down like a spider, with the rope round his waist, and makes it fast to a stone at the bottom so that it cannot swing. The others come down it as down a stair.` },
    ] },
  barrowKings: { in: 'barrow', k: 'hazard', title: 'The passage of the kings',
    text: () => 'The passage runs straight into the hill between two rows of painted kings, each as tall as the roof, and each with his eyes on whoever walks between them. The torches gutter. The men have gone very quiet.',
    opts: [
      { label: () => 'March them through (their spirits fall)', run: () => { taleCheer(-6); return 'They go through with their eyes on the floor. Not one of them will say afterwards what he thought he saw.'; } },
      { label: () => 'Let them make their offerings, each to his own gods, and take their time (a week)', run: () => { placeWeek(); return 'It takes a week of small fires and muttering before the last of them will walk it. They walk it with their heads up.'; } },
      { need: withTrait('blessed', 'steady'), label: (X, g) => `${g.name} walks down the middle of it singing (their spirits rise)`, run: (X, g) => { taleCheer(3); return `${g.name} walks down the middle of the passage singing something from his own country, loudly and not well. The kings do nothing about it. The others follow him, grinning.`; } },
    ] },
  barrowLamps: { in: 'barrow', k: 'choice', title: 'The keeper of the lamps',
    text: () => 'In the hall of shields an old blind man is trimming lamps. He has kept them forty years. He says the king\'s grandsons are behind the last door, and that he will not stand in your way: he asks only that you swear to leave the king his bones.',
    opts: [
      { label: () => 'Swear it (the men go in easier, and he tells you how the grandsons stand)', run: X => { taleCheer(4); X.P.known[placeShape(X.s).heart] = 2; return 'You swear it on your own dead. He nods, and tells you how many are behind the door, which of them is the eldest, and which hand he fights with.'; } },
      { label: () => 'Swear nothing, and go past him', run: () => 'He goes on trimming his lamps.' },
      { label: () => 'Take the gold from the shields first (those behind the door will hear)', run: X => { placeRouse(X); return `The bosses come off with a knife: <b class="gold num">${placeCarry(X, 20)}</b> denarii of thin gold. The old man says nothing. Behind the last door, somebody has stopped talking.`; } },
    ] },
});

// ---------- the talk of the town ----------
// What people in the square are saying this week: a line for each thing worth saying, drawn from how the school, the town
// and the country outside the gate really stand. The village shows one when the mouse rests on two who are talking
// (village.js). Nothing here is made up: a den that is spoken of is a den that is out there, where they say it is.
const rumourWay = (x, y) => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][((Math.round(Math.atan2(y - WILD.TOWN.y, x - WILD.TOWN.x) / (Math.PI / 4)) % 8) + 8) % 8];
const rumourName = s => /^(The|A|An) /.test(s) ? lower(s) : s;      // "a wolf den", but "Brennos the Flayer"
function townRumours() {
  const out = [], say = s => { if (s && !out.includes(s)) out.push(s); };
  const far = s => Math.hypot(s.x - WILD.TOWN.x, s.y - WILD.TOWN.y), reg = s => rumourName(wildRegion(s.x, s.y)), at = s => `out in ${reg(s)}, ${rumourWay(s.x, s.y)} of the town`;
  const open = wildSites().filter(s => !s.fixed && s.kind !== 'bounty' && String(s.id)[0] === 's' && !siteDone(s)).sort((a, b) => far(a) - far(b));
  const risk = s => s.tier >= 4 ? ' Men who went to look have not come back.' : s.tier <= 1 ? ' It would not take many men.' : '';
  // the country outside the gate: the nearest dens and camps nobody has dealt with
  open.filter(s => s.kind === 'lair').slice(0, 2).forEach(s => say(`They talk of ${rumourName(s.name)} ${at(s)}. The shepherds will not graze near it.${risk(s)}`));
  open.filter(s => s.kind === 'camp').slice(0, 2).forEach(s => say(`The carters pay to get past ${rumourName(s.name)}, ${at(s)}. Somebody should burn it out.${risk(s)}`));
  open.filter(s => s.kind === 'ruin').slice(0, 2).forEach(s => say(`Nobody has been inside ${rumourName(s.name)}, ${at(s)}. There is said to be silver under it.`));
  const kind = (k, line) => { const s = open.find(q => q.kind === k); if (s) say(line(s)); };
  kind('healer', s => `There is a wise-woman ${at(s)}. She mends what a medicus cannot.`);
  kind('merchant', s => `A wandering merchant has pitched ${at(s)}. He sells what the market here never sees.`);
  kind('hermit', s => `A hermit keeps a cell ${at(s)}. He knows more than he says.`);
  kind('shrine', s => `There is an old shrine ${at(s)}. It still answers, they say, if you bring it something.`);
  kind('hamlet', s => `There is a hamlet ${at(s)}, that is on no tax roll. They keep to themselves there.`);
  // a man worth going out for, for as long as he is still out there
  { const t = (wildMap().tales || {}).column, spot = !(t && t.done) && (typeof document === 'undefined' || landmarkCache) ? landmarkAt('The unfinished columns') : null;
    if (spot) say(`There is a man up at the unfinished columns, ${at(spot)}, that nobody has ever put on his back. He says he will work for the first one who does.`); }
  // the Magistrate's bounty, the worst of the regions, and the ones the school has made safe
  if (bountyLive()) { const left = G.bounty.until - G.day; say(`The Magistrate will pay for ${rumourName(G.bounty.name)}, last seen in ${rumourName(G.bounty.region)}, ${rumourWay(G.bounty.x, G.bounty.y)} of the town. ${left > 0 ? `${left} more week${left === 1 ? '' : 's'} and the offer is gone.` : 'The offer ends this week.'}`); }
  { const tally = regionTally(), worst = Object.keys(tally).map(r => ({ r, left: tally[r].n - tally[r].done })).filter(o => o.left >= 2).sort((a, b) => b.left - a.left)[0];
    if (worst) say(`${worst.r} is the worst of it: ${worst.left} dens and camps, and nobody to clear them.`);
    safeRegions().slice(0, 2).forEach(r => say(`${r} is quiet since the school went through it. The carters go that way singing.`)); }
  // a landmark, a different one each day, if anybody has drawn the map
  { const name = LANDMARKS[(G.day * 7) % LANDMARKS.length], spot = typeof document === 'undefined' || landmarkCache ? landmarkAt(name) : null;
    if (spot) say(`Have you ever seen ${rumourName(name)}? It stands ${at(spot)}.`); }
  // the town itself: the games, the houses, the market, the school
  const dg = daysToGames(), F = G.festival;
  if (F && FESTIVALS[F.type] && F.day > G.day && F.day - G.day <= 6) say(`${FESTIVALS[F.type].name} in ${F.day - G.day} week${F.day - G.day === 1 ? '' : 's'}. My cousin is coming in from the country for it.`);
  say(dg === 0 ? 'Games this week. Half the town is at the arena already.' : dg === 1 ? 'Games next week. I have my seat, have you?' : '');
  { const holder = typeof titleHolder === 'function' ? titleHolder() : null;
    if (holder) say(G.title.house === null ? `${holder.name} holds the championship, and he is one of the lanista's own. Nobody wants to draw him.` : `${holder.name} still holds the championship. Nobody wants to draw him.`); }
  { const hot = (G.houses || []).slice().sort((a, b) => b.grudge - a.grudge)[0], hd = hot && houseDef(hot.id);
    if (hd && hot.grudge >= 25) say(`The men of ${hd.name} are saying in the tavern that they will have the lanista's best man on the sand.`);
    const top = (G.houses || []).slice().sort((a, b) => b.prestige - a.prestige)[0], td = top && houseDef(top.id);
    if (td) say(top.prestige > G.fame ? `${td.name} is still the house to beat. ${td.lanista} does not let anybody forget it.` : `${td.name} used to be the house to beat. Now it is the lanista's school they talk about.`); }
  { const best = (G.market || []).slice().sort((a, b) => b.price - a.price)[0];
    if (best && CLASSES[best.cls]) say(`Have you seen the ${CLASSES[best.cls].name.toLowerCase()} on the block this week? ${best.name}, from ${best.origin}. The dealer wants ${best.price} for him.`); }
  { const fine = ((G.smith && G.smith.stock) || []).slice().sort((a, b) => b.r - a.r)[0];
    if (fine && fine.r >= 3) say('The smith has a piece on his wall this week that is fit for a consul. He will not say where he got the steel.'); }
  if (G.denarii < 0) say('They say the lanista owes money all over town. The creditors were at his door this morning.');
  { const lost = (G.fallen || []).filter(x => G.day - x.day <= 5).slice(-1)[0]; if (lost && lost.name) say(`Poor ${lost.name}. I saw him fall. The sand was red for an hour.`); }
  if (G.won) say('He has fought before the Emperor, that one, and won. And he still walks to market like the rest of us.');
  else if (G.fame >= FINAL_FAME) say('Rome has sent for the lanista. They have hung the arena in purple for it.');
  else { const t = tier(), nx = TIERS[t + 1]; say(nx ? `The lanista's men fight in the ${TIERS[t].name} now. A little more of a name and it will be the ${nx.name}.` : 'The lanista\'s men fight in the Great Arena now. After that there is only Rome.'); }
  if (!gateOpen()) say('The gate-captain lets a lanista nobody has heard of no further than the arena and the tavern. One games, and the roads are his.');
  if (fountainFolk().length) say('Somebody has been waiting by the fountain all morning for the lanista. It will be about work.');
  if (!out.length) say('Nothing ever happens in this town.');
  return out;
}
