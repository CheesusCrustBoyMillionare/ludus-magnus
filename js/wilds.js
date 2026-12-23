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
  { name: $t('wilds.WILD_REGIONS.name.the_salt_shore'), x: 300, y: 1300 }, { name: $t('wilds.WILD_REGIONS.name.greywood'), x: 900, y: 420 }, { name: $t('wilds.WILD_REGIONS.name.the_quarry_hills'), x: 1080, y: 170 },
  { name: $t('wilds.WILD_REGIONS.name.blackmere'), x: 1800, y: 1480 }, { name: $t('wilds.WILD_REGIONS.name.the_high_fells'), x: 2000, y: 420 }, { name: $t('wilds.WILD_REGIONS.name.the_home_fields'), x: 760, y: 900 },
  { name: $t('wilds.WILD_REGIONS.name.the_barrow_downs'), x: 2200, y: 110 }, { name: $t('wilds.WILD_REGIONS.name.the_long_meadows'), x: 1400, y: 1050 },
];
// Places that are always where they are. Journeys of your fighters, and the trail of the eagle.
const WILD_FIXED = [
  { id: 'quarry', kind: 'quarry', tx: 110, ty: 22, name: $t('wilds.WILD_FIXED.name.the_stone_quarries') },
  { id: 'slavers', kind: 'slavers', tx: 172, ty: 141, name: $t('wilds.WILD_FIXED.name.the_slavers_camp') },
  { id: 'vow', kind: 'vow', tx: 60, ty: 153, name: $t('wilds.WILD_FIXED.name.the_shrine_on_the_shore') },
  { id: 'master', kind: 'master', tx: 96, ty: 62, name: $t('wilds.WILD_FIXED.name.the_beekeepers_hut') },
  { id: 'deserter', kind: 'deserter', tx: 146, ty: 74, name: $t('wilds.WILD_FIXED.name.an_old_soldiers_hut') },
  { id: 'battlefield', kind: 'battlefield', tx: 186, ty: 64, name: $t('wilds.WILD_FIXED.name.the_field_of_the_seventeenth') },
  { id: 'chief', kind: 'chief', tx: 206, ty: 151, name: $t('wilds.WILD_FIXED.name.one_eyes_stockade') },
  { id: 'barrow', kind: 'barrow', tx: 230, ty: 12, name: $t('wilds.WILD_FIXED.name.the_hill_kings_barrow') },
  { id: 'cacheA', kind: 'cache', tx: 40, ty: 62, name: $t('wilds.WILD_FIXED.name.a_place_marked_on_the_robbers') },
  { id: 'cacheB', kind: 'cache', tx: 122, ty: 141, name: $t('wilds.WILD_FIXED.name.where_the_outlaw_said_to_dig') },
  { id: 'herb', kind: 'herb', tx: 188, ty: 128, name: $t('wilds.WILD_FIXED.name.mereswort_growing_in_the_black') },
];

// The four places of the town that stand outside its walls, a bowshot off, all on the side of the east gate: the
// tavern where the other houses' men drink, on the east road just outside the gate; the arena, beyond it on the same
// side of the road; the temple where the patrons are met, to the north of them; and the record house, to the south. Each: its screen (as the places inside the walls have,
// see village.js), its name on the map, what it is, and its doorstep (x, y): the building stands north of that, its
// door facing you, on a plot so wide (w) and so deep (h). The column goes in by walking up to the doorstep.
const OUT_PLACES = [
  { key: 'arena',     name: $t('wilds.OUT_PLACES.name.arena'),     what: $t('wilds.OUT_PLACES.what.the_arena'),        x: 862, y: 994,  w: 68, h: 44 },
  { key: 'patrons',   name: $t('wilds.OUT_PLACES.name.patrons'),   what: $t('wilds.OUT_PLACES.what.the_temple'),       x: 800, y: 958,  w: 32, h: 28 },
  { key: 'chronicle', name: $t('wilds.OUT_PLACES.name.chronicle'), what: $t('wilds.OUT_PLACES.what.the_record_house'), x: 788, y: 1058, w: 30, h: 26 },
  { key: 'rivals',    name: $t('wilds.OUT_PLACES.name.rivals'),    what: $t('wilds.OUT_PLACES.what.the_tavern'),       x: 805, y: 1006, w: 30, h: 24 },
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
  for (const id in M.tales || {}) { const t = M.tales[id]; if (t.wait) t.wait -= shift; if (t.due !== undefined) t.due -= shift; if (typeof t.done === 'number') t.done = Math.max(1, t.done - shift); }
}
const fogAt = (fx, fy) => { if (fx < 0 || fy < 0 || fx >= WILD.FW || fy >= WILD.FH) return false; const i = fy * WILD.FW + fx; return (wildMap().fog[i >> 3] & (1 << (i & 7))) !== 0; };
const wildSeen = (x, y) => fogAt(Math.floor(x / WILD.FOG), Math.floor(y / WILD.FOG));

// The places of this house's province: the fixed ones, and forty shuffled over the sites.
const SITE_DECK = ['ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'ruin', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair', 'lair',
  'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'camp', 'shrine', 'shrine', 'hermit', 'hermit', 'hamlet', 'hamlet', 'healer', 'healer', 'merchant', 'merchant'];
const SITE_NAMES = {
  ruin: [$t('wilds.SITE_NAMES.ruin.a_fallen_wayside_shrine'), $t('wilds.SITE_NAMES.ruin.a_burnt_out_villa'), $t('wilds.SITE_NAMES.ruin.a_tomb_robbed_long_ago'), $t('wilds.SITE_NAMES.ruin.a_sealed_tomb'), $t('wilds.SITE_NAMES.ruin.a_warlords_tomb')],
  lair: [$t('wilds.SITE_NAMES.lair.a_wolf_den'), $t('wilds.SITE_NAMES.lair.a_boar_wallow'), $t('wilds.SITE_NAMES.lair.a_bears_cave'), $t('wilds.SITE_NAMES.lair.the_lions_ridge'), $t('wilds.SITE_NAMES.lair.the_killing_ground')],
  camp: [$t('wilds.SITE_NAMES.camp.a_footpads_fire'), $t('wilds.SITE_NAMES.camp.a_robbers_camp'), $t('wilds.SITE_NAMES.camp.an_outlaw_stockade'), $t('wilds.SITE_NAMES.camp.a_deserters_fort'), $t('wilds.SITE_NAMES.camp.the_reavers_hold')],
  shrine: $t('wilds.SITE_NAMES.shrine.a_shrine_in_the_wild'), hermit: $t('wilds.SITE_NAMES.hermit.a_hermits_cell'), hamlet: $t('wilds.SITE_NAMES.hamlet.a_hidden_hamlet'), healer: $t('wilds.SITE_NAMES.healer.a_wise_womans_hut'), merchant: $t('wilds.SITE_NAMES.merchant.a_wandering_merchant'),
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
  outlaws: [$t('wilds.BOUNTY_NAMES.outlaws.brennos_the_flayer'), $t('wilds.BOUNTY_NAMES.outlaws.the_widow_makers_band'), $t('wilds.BOUNTY_NAMES.outlaws.old_three_fingers'), $t('wilds.BOUNTY_NAMES.outlaws.the_marsh_wolves'), $t('wilds.BOUNTY_NAMES.outlaws.dumnorix_the_red'), $t('wilds.BOUNTY_NAMES.outlaws.the_tax_collectors_murderers'), $t('wilds.BOUNTY_NAMES.outlaws.the_ferrymen')],
  beast: [$t('wilds.BOUNTY_NAMES.beast.the_grey_bear_of_the_fells'), $t('wilds.BOUNTY_NAMES.beast.a_man_eating_lion'), $t('wilds.BOUNTY_NAMES.beast.the_great_boar_of_the_downs'), $t('wilds.BOUNTY_NAMES.beast.the_pack_that_took_the_shepherds')],
};
// A quest or bounty can still be finished in the week it falls due.
function questTimeLeft(left) {
  return left <= 0 ? $t('wilds.questTimeLeft.due_this_week') : $t('main.questsHtml.mine.left_week_v_left', { left, v: left === 1 ? '' : 's' });
}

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
  log($t('wilds.postBounty.the_magistrate_posts_a_bounty', { pay: G.bounty.pay, name: G.bounty.name, region: G.bounty.region }), 'gold');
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
  G.field.note = { day: G.day, ok: true, text: found ? `${$t('wilds.campScout.text.from_the_high_ground_the_country', { found, v: found === 1 ? '' : 's' })}` : $t('wilds.campScout.text.from_the_high_ground_the_country_2') };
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
  const F = G.field, days = F.days, p = at ? outPlace(at) : null, where = p ? $t('wilds.wildLeave.where.at_what', { what: p.what }) : $t('wilds.wildLeave.where.through_the_east_gate');
  G.field = null;
  if (days) log($t('wilds.wildLeave.the_school_comes_home_where', { where, days, v: days === 1 ? '' : 's' }));
  else if (F.far) log($t('wilds.wildLeave.the_school_comes_back_in_where', { where }));
  if (!p && wildMap().story === 5) raiseEvent('eagleHome', {});
  save();
}
// The column has gone beyond the home ground: the school is on the march, and it is written down.
function wildFar() {
  const F = G.field;
  if (!F || F.far || homeGround(F.x, F.y)) return;
  F.far = true;
  log($t('wilds.wildFar.the_school_marches_out_into_the'));
}
// Wolves and outlaw patrols that roam where you can see them. A new lot each time you march out. Each has ground of its
// own (hx, hy) that it keeps to: wolves a wood or the hills, outlaws a stretch of country beside a road, where travellers
// pass. Neither is set down where it would be met before a place of the country is, nor so near another band that the
// two would tread on each other's ground.
const PACK_ROAM = 70, PACK_APART = 160, PACK_CLEAR = 45;
// Whether a band may stand at a spot, or be bound for it: ground reached on foot from the town, beyond the home ground,
// not the sand of a shore, clear of the places of the country (sites, a list of wildSites) and of the landmarks; and
// for wolves, off the road.
function packSpot(kind, x, y, sites) {
  const L = wildLand(), tx = Math.floor(x / 10), ty = Math.floor(y / 10), i = ty * WILD.TW + tx, k = L.t[i];
  if (tx < 2 || ty < 2 || tx >= WILD.TW - 2 || ty >= WILD.TH - 2 || !L.reach[i] || k >= T_WATER || k === T_SAND) return false;
  if (kind === 'wolves' && (k === T_ROAD || k === T_BRIDGE)) return false;
  if (Math.hypot(x - WILD.TOWN.x, y - WILD.TOWN.y) < HOME_REACH + 30) return false;
  return !sites.some(s => Math.hypot(s.x - x, s.y - y) < PACK_CLEAR) && !landmarkCrowds(x, y);
}
// Whether it is the ground the band would choose: wolves a wood or a hillside, outlaws within a stone's throw of a road.
function packLikes(kind, x, y) {
  const L = wildLand(), tx = Math.floor(x / 10), ty = Math.floor(y / 10), k = L.t[ty * WILD.TW + tx];
  if (kind === 'wolves') return k === T_FOREST || k === T_HILL;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const q = L.t[(ty + dy) * WILD.TW + tx + dx]; if (q === T_ROAD || q === T_BRIDGE) return true; }
  return false;
}
function wildPacks() {
  const L = wildLand(), rnd = Math.random, out = [], sites = wildSites();
  const roomy = (tx, ty) => { let n = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (L.t[(ty + dy) * WILD.TW + tx + dx] < T_WATER) n++; return n >= 60; };      // ground to roam, not a spit between waters
  for (let tries = 0; out.length < 14 && tries < 6000; tries++) {
    const tx = 4 + Math.floor(rnd() * (WILD.TW - 8)), ty = 4 + Math.floor(rnd() * (WILD.TH - 8)), x = tx * 10 + 5, y = ty * 10 + 5, kind = out.filter(p => p.kind === 'wolves').length < (out.length + 1) * 0.55 ? 'wolves' : 'patrol';      // about as many outlaws as wolves, though roads are fewer than woods
    if (Math.hypot(x - WILD.TOWN.x, y - WILD.TOWN.y) < 260 || out.some(p => Math.hypot(p.x - x, p.y - y) < PACK_APART)) continue;
    if (!packSpot(kind, x, y, sites) || L.t[ty * WILD.TW + tx] === T_ROAD || !roomy(tx, ty) || (tries < 4500 && !packLikes(kind, x, y))) continue;      // (a home on the road itself is no ambush; and late on, any ground will do)
    out.push({ id: ++G.nextId, kind, x, y, hx: x, hy: y, tx: x, ty: y, wait: 0, tier: wildTier(x, y) });
  }
  G.field.packs = out;
}
// Where a band goes next as it roams (p: the band): somewhere on its own ground worth the walk, that it may stand on,
// clear of the other bands, and the ground it likes where any such comes to hand; wolves keep off wherever the column
// is (they hold their ground, and do not come on). A band that has strayed from its ground (after a chase) goes back to
// it first (home: true). Null when nowhere will do just now.
function packGoal(p) {
  const F = G.field, sites = wildSites(), others = ((F && F.packs) || []).filter(q => q !== p);
  if (Math.hypot(p.x - p.hx, p.y - p.hy) > PACK_ROAM * 1.5) return { x: p.hx, y: p.hy, home: true };
  let fair = null;
  for (let k = 0; k < 24; k++) {
    const a = Math.random() * Math.PI * 2, r = PACK_ROAM * (0.3 + 0.7 * Math.random()), x = p.hx + Math.cos(a) * r, y = p.hy + Math.sin(a) * r;
    if (Math.hypot(x - p.x, y - p.y) < 20 || !packSpot(p.kind, x, y, sites)) continue;
    if (others.some(q => Math.hypot(q.x - x, q.y - y) < 50 || Math.hypot(q.hx - x, q.hy - y) < PACK_ROAM)) continue;
    if (p.kind === 'wolves' && F && Math.hypot(F.x - x, F.y - y) < 80) continue;
    if (packLikes(p.kind, x, y)) return { x, y };
    fair = fair || { x, y };
  }
  return fair;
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
  if (g.injury > 0) { g.injury -= 1; if (g.injury <= 0) { g.injury = 0; log($t('wilds.wildDayFor.name_is_fit_to_fight_again', { name: g.name })); } }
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
// Whoever is weaker than the company in the field leaves it be: a roaming band does not come after it or set on it (the
// column may still go for them: provStep), and no ambush is laid for it on the road. A band is judged once and remembered.
const packMight = p => p.might || (p.might = strength(packFoes(p)));
const packDares = p => packMight(p) >= yours();
// Who would set on the column where it walks: robbers or beasts no weaker than it is, or nobody (null).
let lurking = null;
function ambushHere() {
  const t = wildTier(G.field.x, G.field.y), mine = yours(), first = chance(0.4);
  for (const beasts of [first, !first]) {
    const foes = beasts ? wildBeasts(t) : wildMen(t, Math.max(2, wildCount(t) - 1));
    if (strength(foes) >= mine) return { tier: t, beasts, toll: 20 + 20 * t, _foes: foes };
  }
  return null;
}
// Sets a fight waiting; the map screen starts it. `win` names what victory brings (see WILD_WINS).
// How likely the school is to learn what it faces before it commits: a scout counts heads, and an eagle sees over walls.
const seeOdds = () => clamp(0.5 + 0.1 * staffLvl('scout') + 0.15 * facLvl('eagle'), 0, 0.95);
// Whoever is waiting at a place is settled the moment the school looks at it, so that what is counted is what is fought.
// Says, in a sentence, how the two sides stand; or, if they could not be counted, only how strong the school is.
function sizeUp(c, make) {
  c = c || {};
  if (!c._foes) { c._foes = make(); c._see = chance(seeOdds()); }
  const mine = yours(), th = Math.round(c._foes.reduce((n, e) => n + power(e), 0)), n = c._foes.length;
  if (!c._see) return ` ${$t('wilds.sizeUp.your_fit_men_come_to_strength', { mine, v: facLvl('eagle') ? '' : $t('wilds.sizeUp.a_bird_overhead_would_see_more') })}`;
  const word = th > mine * 1.25 ? $t('wilds.sizeUp.word.they_are_much_the_stronger') : th > mine * 1.05 ? $t('wilds.sizeUp.word.they_are_the_stronger') : th < mine * 0.6 ? $t('wilds.sizeUp.word.they_are_no_match_for_you') : th < mine * 0.9 ? $t('wilds.sizeUp.word.you_are_the_stronger') : $t('wilds.sizeUp.word.it_is_an_even_thing');
  return ` ${$t('wilds.sizeUp.v_v2_of_strength', { v: facLvl('eagle') ? $t('wilds.sizeUp.the_eagle_has_been_over_them') : $t('wilds.sizeUp.they_can_be_counted'), v2: n === 1 ? $t('wilds.sizeUp.one') : n })} <b class="num ${th > mine ? 'bad' : 'good'}">${th}</b> ${$t('wilds.sizeUp.against_your_mine_word', { mine, word })}`;
}
function wildFight(title, foes, backdrop, win, o) {
  { const pe = G.pendingEvent, held = pe && pe.c && pe.c._foes; if (held && held.length) { foes = held; delete pe.c._foes; } }      // those who were counted are those who are met
  G.field.fight = Object.assign({ title, foes, backdrop, win, sid: null, day: false, beasts: foes.every(f => f.beast) }, o || {});
  return $t('wilds.wildFight.to_arms');
}

// ---------- spoils ----------
const RELICS = {
  crest:   { name: $t('wilds.RELICS.crest.the_centurions_crest'), slot: 'head', r: 5, note: $t('wilds.RELICS.crest.worn_by_the_last_officer_of_the'), add: z => { z.critRes += 0.15; } },
  cuirass: { name: $t('wilds.RELICS.cuirass.a_legates_cuirass'), slot: 'chest', r: 6, note: $t('wilds.RELICS.cuirass.silvered_scale_made_for_a_man'), add: z => { z.ward += 0.08; } },
  pelt:    { name: $t('wilds.RELICS.pelt.pelt_of_the_fell_lion'), slot: 'shoulders', r: 5, note: $t('wilds.RELICS.pelt.lighter_than_any_pauldron_he'), add: z => { z.dodge += 0.046; } },
  greaves: { name: $t('wilds.RELICS.greaves.the_runners_greaves'), slot: 'legs', r: 5, note: $t('wilds.RELICS.greaves.bronze_beaten_thin_as_a_leaf_he'), add: z => { z.speed += 0.06; } },
  vambrace:{ name: $t('wilds.RELICS.vambrace.the_hill_kings_arm_ring'), slot: 'arms', r: 6, note: $t('wilds.RELICS.vambrace.gold_over_iron_a_further_6_block'), add: z => { z.block += 0.06; } },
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
  for (const g of fieldParty()) if (!g.traits.includes(trait) && chance(p)) { g.traits.push(trait); addStory(g, `Learned: ${TRAITS[trait].name}.`); lines.push(`<span class="gold">${$t('wilds.learn.name_has_learned_something_out', { name: g.name, name2: TRAITS[trait].name })}</span>`); return; }
}
function siteFinish(sid) {
  const M = wildMap();
  if (!sid || M.done[sid]) return;
  M.done[sid] = G.day; M.cleared++; delete M.marks[sid];
  const q = siteById(sid);
  if (q && HOSTILE_SITES.includes(q.kind)) {                 // the last of them in this country: its roads are safe
    const r = wildRegion(q.x, q.y), t = regionTally()[r];
    M.safe = M.safe || {};
    if (t && t.done >= t.n && !M.safe[r]) { M.safe[r] = G.day; M.justSafe = r; G.fame += 10; favor('guild', 5); log($t('wilds.siteFinish.r_is_made_safe_no_lair_or_outlaw', { r, SAFE_TOLL }), 'gold'); }
  }
}
// The line for the report when a region has just been made safe.
function safeLine(lines) { const M = wildMap(); if (M.justSafe) { lines.push(`<span class="gold">${$t('wilds.safeLine.justsafe_is_safe_nothing_that', { justSafe: M.justSafe, SAFE_TOLL })}</span>`); delete M.justSafe; } }

// What losing one leaves to be said, where it is not simply being driven off: the line for the report, or nothing.
const WILD_LOSSES = {};
// What winning a fight in the wild brings. Each returns the lines of the report.
const WILD_WINS = {
  // men who stopped the column and lost by it: what they carried is yours. (Two things on the road name their fight
  // this way; with no answer for it here, winning one stopped the game dead on the last screen of the fight.)
  ambush(F) { return WILD_WINS.pack(F); },
  pack(F) { const c = coinFor(8, F.tier || 1), lines = [F.beasts ? `${$t('wilds.WILD_WINS.pack.pelts_worth_c_denarii', { c })}` : `${$t('wilds.WILD_WINS.pack.their_purses_hold_c_denarii', { c })}`]; G.denarii += c; G.fame += F.tier || 1; return lines; },
  slavers(F) {
    const g = byId(F.g); siteFinish('slavers');
    if (g && g.quest) raiseEvent('questVillage', { g: g.id, cost: journeyCost(g) });
    return [$t('wilds.WILD_WINS.slavers.the_camp_is_ash')];
  },
  // a journey that ended in a fight at a landmark: now the choice
  journey(F) {
    const g = byId(F.g), Q = questDef(g);
    if (!Q) return [$t('wilds.WILD_WINS.journey.it_is_done_though_the_man_it_was')];
    raiseEvent(Q.finale, { g: g.id, cost: F.cost || journeyCost(g) });
    return [Q.won ? Q.won(g) : $t('wilds.WILD_WINS.journey.it_is_done')];
  },
  battlefield() {
    const M = wildMap(); M.story = 3; siteFinish('battlefield'); wildMark('chief', 'eagle');
    return [`${$t('wilds.WILD_WINS.battlefield.among_the_scavengers_loot_is_a')}`, `<span class="gold">${$t('wilds.WILD_WINS.battlefield.one_eyes_stockade_is_marked_on')}</span>`];
  },
};
// What a ruin or tomb gives up. `rich` is more for the bold.
function ruinLoot(s, rich) {
  const M = wildMap(), c = coinFor(40 * rich, s.tier), lines = [`${$t('wilds.ruinLoot.lines.grave_goods_and_old_silver_c', { c })}`];
  G.denarii += c;
  if (chance(0.25 + 0.1 * s.tier * rich)) { const it = wildGear(s.tier); lines.push($t('wilds.ruinLoot.and_itemname_in_better_state', { itemName: itemName(it) })); }
  if (s.tier >= 3 && chance(0.3 * rich)) { const it = wildRelic(); if (it) lines.push(`${$t('wilds.ruinLoot.wrapped_in_oiled_cloth_itemname', { itemName: itemName(it), note: RELICS[it.relic].note })}`); }
  if (M.story === 0 && (s.tier >= 2 || M.cleared >= 3)) {
    M.story = 1; wildMark('deserter', 'eagle');
    lines.push(`<span class="gold">${$t('wilds.ruinLoot.under_the_grave_goods_is_a')}</span>`, `<span class="gold">${$t('wilds.ruinLoot.an_old_soldiers_hut_is_marked_on')}</span>`);
  } else if (!M.chain.map && chance(0.4)) {
    M.chain.map = 1; wildMark('cacheA', 'dig');
    lines.push(`<span class="gold">${$t('wilds.ruinLoot.scratched_inside_the_lid_is_a')}</span>`);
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
    if (f.fate === 'dead') { dead.push(g); lines.push(`<span class="bad">${$t('wilds.applyWildResult.name_dies_out_here_a_long_way', { name: g.name })}</span>`); continue; }
    if (f.fate && F.trial) {              // blunted swords: he is bruised, and that is all
      g.hp = Math.max(1, Math.round(maxHp(g) * 0.4)); g.injury = 1;
      lines.push(`${$t('wilds.applyWildResult.name_gets_up_slowly_bruised', { name: g.name })}`);
    } else if (f.fate) {
      g.hp = Math.max(1, Math.round(maxHp(g) * 0.12));
      g.injury = Math.round(rint(3, 6) * (g.traits.includes('frail') ? 1.5 : 1)); addScar(g, F.beasts ? 'claw' : 'deep');
      lines.push(`${$t('wilds.applyWildResult.name_is_carried_from_the_field', { name: g.name, injury: g.injury })}`);
    } else {
      g.hp = Math.max(1, Math.round(f.hp));
      if (f.hamstrung || f.armWound) { g.injury = rint(1, 2); addScar(g, f.armWound ? 'arm' : 'cut'); lines.push(`${$t('wilds.applyWildResult.name_carries_a_wound_away', { name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' })}`); }
    }
    g.morale = clamp(g.morale + (win ? 6 : -8), 0, 100);
    addStory(g, F.story ? F.story[win ? 0 : 1] : win ? $t('wilds.applyWildResult.fought_in_the_wild_title', { title: F.title.toLowerCase() }) : $t('wilds.applyWildResult.was_beaten_in_the_wild_title', { title: F.title.toLowerCase() }));
  }
  for (const g of dead) {
    G.roster = G.roster.filter(x => x !== g); departed(g, 'dead');
    G.fallen.push({ name: g.name, cls: g.cls, wins: g.wins, day: G.day, by: F.beasts ? $t('wilds.applyWildResult.by.beasts_in_the_wild') : $t('wilds.applyWildResult.by.outlaws_in_the_wild') });
    log($t('wilds.applyWildResult.name_the_name2_died_in_the_wild', { name: g.name, name2: CLASSES[g.cls].name, wins: g.wins }), 'bad');
  }
  if (dead.length) G.roster.forEach(g => { g.morale = clamp(g.morale - 8, 0, 100); });
  for (const f of mine) if (G.roster.includes(f.g) && checkRank(f.g)) { addStory(f.g, $t('wilds.applyWildResult.rose_to_the_rank_of_name', { name: RANKS[f.g.rank].name })); lines.push(`<span class="gold">${$t('wilds.applyWildResult.name_rises_to_the_rank_of_name2', { name: f.g.name, name2: RANKS[f.g.rank].name })}</span>`); }
  if (win) {
    F.res = { time: B.time, down: mine.filter(f => f.fate).length, n: mine.length, dead: foes.filter(f => f.fate === 'dead').map(f => (f.g && f.g.name) || f.name || '') };      // how it went: some things are paid for by how well they were done
    F.slain = foes.length > 0 && foes.every(f => f.fate === 'dead');      // (whether any of them lived to be taken: a story may need to know)
    lines.push(...(WILD_WINS[F.win] || WILD_WINS.pack)(F));      // a fight is never left without an ending, whatever it was called
    // a beaten outlaw who lived may be worth keeping
    const live = foes.find(f => f.fate === 'spared' && f.g.outlaw);
    if (live && F.captive && G.roster.length < capacity()) raiseEvent('wCaptive', { g: live.g });
    log(F.trial ? $t('wilds.applyWildResult.the_trial_is_won_title', { title: F.title }) : $t('wilds.applyWildResult.victory_in_the_wild_title', { title: F.title.toLowerCase() }), 'good');
  } else {
    lines.push((WILD_LOSSES[F.win] && WILD_LOSSES[F.win](F)) || `<span class="dim">${$t('wilds.applyWildResult.you_are_driven_off_whatever_is')}</span>`);
    log(F.trial ? $t('wilds.applyWildResult.the_trial_is_lost_title', { title: F.title }) : $t('wilds.applyWildResult.driven_off_in_the_wild_title', { title: F.title.toLowerCase() }), 'bad');
  }
  if (F.pack) {                          // a roaming band, met in the open: win or lose, it is gone afterwards
    G.field.packs = G.field.packs.filter(p => p.id !== F.pack);
    if (!win && !F.beasts) { const loss = Math.min(Math.max(0, G.denarii), round5(Math.max(0, G.denarii) * 0.1)); G.denarii -= loss; if (loss) lines.push(`${$t('wilds.applyWildResult.they_go_through_the_baggage_and', { loss })}`); }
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
const site = c => siteById(c.sid) || { name: $t('wilds.site.name.this_place'), tier: 1, kind: '' };
const skulls = t => '☠'.repeat(t);
const canFightNow = () => fieldParty().length > 0;
const aDay = () => { fieldDay('march'); };
const leaveIt = { label: () => $t('wilds.leaveIt.label.leave_it_for_now'), run: () => $t('wilds.leaveIt.run.you_leave_it_alone_and_march_on') };
const wildCan = kind => () => !!G.field && wildSites().some(s => s.kind === kind);
const wildMake = kind => () => ({ sid: wildSites().find(s => s.kind === kind).id });
const strength = foes => Math.round(foes.reduce((n, f) => n + power(f), 0));
const yours = () => Math.round(fieldParty().reduce((n, g) => n + power(g), 0));

const WILD_EVENTS = {
  wShrine: {
    title: $t('wilds.WILD_EVENTS.wShrine.a_forgotten_shrine'), can: wildCan('shrine'), make: () => Object.assign(wildMake('shrine')(), { cost: 30 + 15 * wildTier(G.field.x, G.field.y) }),
    text: c => `${$t('wilds.WILD_EVENTS.wShrine.name_an_old_altar_stands_beside', { name: site(c).name, cost: c.cost })}`,
    opts: [
      { label: c => $t('wilds.WILD_EVENTS.wShrine.make_the_offering_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => {
        const s = site(c), men = G.roster.filter(g => !g.away), g = men.slice().sort((a, b) => a.morale - b.morale)[0];
        G.denarii -= c.cost; men.forEach(x => { x.morale = clamp(x.morale + 15, 0, 100); });
        if (g && !g.traits.includes('blessed')) { g.traits.push('blessed'); addStory(g, $t('wilds.WILD_EVENTS.wShrine.was_blessed_at_a_shrine_in_the')); }
        siteFinish(s.id); aDay();
        return $t('wilds.WILD_EVENTS.wShrine.you_make_the_offering_every_man', { v: g ? `${$t('wilds.WILD_EVENTS.wShrine.name_whose_morale_was_lowest', { name: g.name, name2: TRAITS.blessed.name })}` : '' });
      } },
      { label: () => $t('wilds.WILD_EVENTS.wShrine.let_the_men_pray_but_give'), run: c => { const s = site(c); G.roster.forEach(x => { if (!x.away) x.morale = clamp(x.morale + 6, 0, 100); }); siteFinish(s.id); aDay(); return $t('wilds.WILD_EVENTS.wShrine.your_men_pray_at_the_shrine_and'); } },
      leaveIt,
    ],
  },
  wHermit: {
    title: $t('wilds.WILD_EVENTS.wHermit.an_old_fighter_living_alone'), can: wildCan('hermit'), make: wildMake('hermit'),
    text: c => {
      const M = wildMap();
      if (M.chain.herb === 2 && M.chain.hermit === c.sid) return $t('wilds.WILD_EVENTS.wHermit.you_give_the_old_man_the');
      return `${$t('wilds.WILD_EVENTS.wHermit.name_a_thin_old_man_lives_here', { name: site(c).name })}`;
    },
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wHermit.let_him_train_your_men_takes_the'), run: c => {
        const s = site(c), M = wildMap(), men = G.roster.filter(g => !g.away && g.injury <= 0);
        if (M.chain.herb === 2 && M.chain.hermit === s.id) {
          men.forEach(g => { const k = STATS.slice().sort((a, b) => g.stats[a] - g.stats[b])[0]; if (g.stats[k] < STAT_CAP) g.stats[k]++; });
          M.chain.herb = 3; siteFinish(s.id); aDay();
          return `${$t('wilds.WILD_EVENTS.wHermit.he_trains_your_men_harder_than')}`;
        }
        men.forEach(g => STATS.forEach(k => addProg(g, k, 0.9 * g.pot[k])));
        if (!M.chain.herb) { M.chain.herb = 1; M.chain.hermit = s.id; wildMark('herb', 'herb'); wildMark(s.id, 'hermit'); aDay(); return `${$t('wilds.WILD_EVENTS.wHermit.he_trains_your_men_hard_for_the')}`; }
        siteFinish(s.id); aDay();
        return $t('wilds.WILD_EVENTS.wHermit.he_trains_your_men_hard_for_the_2');
      } },
      leaveIt,
    ],
  },
  wHamlet: {
    title: $t('wilds.WILD_EVENTS.wHamlet.a_hidden_village_of_runaways'), can: () => wildCan('hamlet')() && true, make: () => Object.assign(wildMake('hamlet')(), { g: makeGladiator(WILD_RECRUIT[wildTier(G.field.x, G.field.y) - 1] + 8), fee: 40 + 40 * wildTier(G.field.x, G.field.y) }),
    text: c => `${$t('wilds.WILD_EVENTS.wHamlet.name_runaway_slaves_and_their', { name: site(c).name, name2: c.g.name, origin: c.g.origin, name3: CLASSES[c.g.cls].name, fee: c.fee })}`,
    opts: [
      { label: c => $t('wilds.WILD_EVENTS.wHamlet.pay_and_take_him_into_your', { fee: c.fee }), ok: c => G.denarii >= c.fee && G.roster.length < capacity(), run: c => { const s = site(c); G.denarii -= c.fee; welcome(c.g); c.g.morale = 80; G.roster.push(c.g); addStory(c.g, $t('wilds.WILD_EVENTS.wHamlet.came_out_of_a_hidden_hamlet_in')); siteFinish(s.id); aDay(); return $t('wilds.WILD_EVENTS.wHamlet.you_pay_his_people_name_says', { name: c.g.name }); } },
      { label: () => $t('wilds.WILD_EVENTS.wHamlet.report_them_to_the_magistrate_60'), run: c => { const s = site(c); favor('magistrate', 8); G.denarii += 60; G.roster.forEach(x => { if (!x.away) x.morale = clamp(x.morale - 8, 0, 100); }); siteFinish(s.id); aDay(); return $t('wilds.WILD_EVENTS.wHamlet.you_send_word_to_the_magistrate'); } },
      { label: () => $t('wilds.WILD_EVENTS.wHamlet.leave_them_in_peace_morale_5'), run: c => { const s = site(c); G.roster.forEach(x => { if (!x.away) x.morale = clamp(x.morale + 5, 0, 100); }); siteFinish(s.id); return $t('wilds.WILD_EVENTS.wHamlet.you_leave_the_village_alone_and'); } },
    ],
  },
  wHealer: {
    title: $t('wilds.WILD_EVENTS.wHealer.a_country_healer'), can: wildCan('healer'), make: () => Object.assign(wildMake('healer')(), { cost: 25 + 15 * wildTier(G.field.x, G.field.y) }),
    text: c => `${$t('wilds.WILD_EVENTS.wHealer.name_a_woman_who_heals_with', { name: site(c).name, cost: c.cost })}`,
    opts: [
      { label: c => $t('wilds.WILD_EVENTS.wHealer.pay_her_cost_denarii_everyone', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const s = site(c); G.denarii -= c.cost; G.roster.forEach(g => { if (!g.away) { g.injury = 0; g.hp = maxHp(g); g.fatigue = Math.max(0, g.fatigue - 40); } }); siteFinish(s.id); fieldDay('camp'); return $t('wilds.WILD_EVENTS.wHealer.she_treats_every_man_by_morning'); } },
      leaveIt,
    ],
  },
  wMerchant: {
    title: $t('wilds.WILD_EVENTS.wMerchant.a_travelling_merchant'), can: wildCan('merchant'), make: () => { const s = wildSites().find(x => x.kind === 'merchant'), t = clamp(s.tier + 2, 2, 6), slot = pick(SLOTS); return { sid: s.id, slot, r: t, cls: G.roster.length ? pick(G.roster).cls : 'murmillo', cost: Math.round(ITEM_PRICE[t] * SLOT_INFO[slot].price * 0.8 / 5) * 5 }; },
    text: c => `${$t('wilds.WILD_EVENTS.wMerchant.name_sells_equipment_out_here', { name: site(c).name, MATERIAL: MATERIAL[c.r], v: c.slot === 'weapon' ? WEAPON_NAMES[c.cls] : SLOT_INFO[c.slot].piece, RARITY: RARITY[c.r], cost: c.cost })}`,
    opts: [
      { label: c => $t('wilds.WILD_EVENTS.wMerchant.buy_it_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const s = site(c); G.denarii -= c.cost; const it = makeItem(c.slot, c.r, c.cls); G.armoury.push(it); siteFinish(s.id); return $t('wilds.WILD_EVENTS.wMerchant.you_buy_it_itemname_is_now_in', { itemName: itemName(it) }); } },
      { label: () => $t('wilds.WILD_EVENTS.wMerchant.buy_nothing'), run: c => { siteFinish(site(c).id); return $t('wilds.WILD_EVENTS.wMerchant.you_buy_nothing_and_he_travels'); } },
    ],
  },
  wCache: {
    title: $t('wilds.WILD_EVENTS.wCache.the_buried_treasure'), can: wildCan('cache'), make: wildMake('cache'),
    text: c => `${$t('wilds.WILD_EVENTS.wCache.name_this_is_the_place_your_clue', { name: site(c).name })}`,
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wCache.dig'), run: c => {
        const s = site(c), M = wildMap(), big = s.id === 'cacheA', coin = round5((big ? 350 : 500) * rand(0.9, 1.2));
        G.denarii += coin; M.chain[big ? 'map' : 'word'] = 2; siteFinish(s.id);
        const it = big ? wildRelic() : null;
        aDay();
        return `${$t('wilds.WILD_EVENTS.wCache.a_little_way_down_you_find_a', { coin, v: it ? `${$t('wilds.WILD_EVENTS.wCache.and_under_the_coins_a_rare_piece', { itemName: itemName(it), note: RELICS[it.relic].note })}` : $t('wilds.WILD_EVENTS.wCache.in_old_coins') })}`;
      } },
      leaveIt,
    ],
  },
  wHerb: {
    title: $t('wilds.WILD_EVENTS.wHerb.where_the_mereswort_grows'), can: wildCan('herb'), make: wildMake('herb'),
    text: () => $t('wilds.WILD_EVENTS.wHerb.you_have_found_the_mereswort_the'),
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wHerb.wade_in_and_gather_it'), run: c => { const M = wildMap(); M.chain.herb = 2; siteFinish('herb'); G.roster.forEach(g => { if (!g.away) g.fatigue = clamp(g.fatigue + 8, 0, 100); }); aDay(); return `${$t('wilds.WILD_EVENTS.wHerb.your_men_wade_in_and_gather_a')}`; } },
      leaveIt,
    ],
  },
  // ---- the eagle of the Seventeenth ----
  wDeserter: {
    title: $t('wilds.WILD_EVENTS.wDeserter.an_old_soldier_who_was_there'), can: wildCan('deserter'), make: wildMake('deserter'),
    text: () => $t('wilds.WILD_EVENTS.wDeserter.a_man_of_seventy_is_chopping'),
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wDeserter.sit_down_and_listen_to_his_story'), run: () => {
        const M = wildMap(); M.story = 2; siteFinish('deserter'); wildMark('battlefield', 'eagle'); aDay();
        return `${$t('wilds.WILD_EVENTS.wDeserter.he_tells_you_that_the_legion')}`;
      } },
      leaveIt,
    ],
  },
  wBattlefield: {
    title: $t('wilds.WILD_EVENTS.wBattlefield.the_battlefield_of_the'), can: wildCan('battlefield'), make: wildMake('battlefield'),
    text: c => `${$t('wilds.WILD_EVENTS.wBattlefield.this_is_the_valley_where_the', { skulls: skulls(site(c).tier), sizeUp: sizeUp(c, () => wildMen(4, 6)) })}`,
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wBattlefield.attack_the_scavengers'), ok: canFightNow, run: c => wildFight($t('wilds.WILD_FIXED.name.the_field_of_the_seventeenth'), wildMen(4, 6), 'ruin', 'battlefield', { sid: 'battlefield', day: true }) },
      leaveIt,
    ],
  },
  eagleHome: {
    title: $t('wilds.WILD_EVENTS.eagleHome.what_to_do_with_the_legions'), auto: true, can: () => wildMap().story === 5, make: () => ({}),
    text: () => $t('wilds.WILD_EVENTS.eagleHome.you_have_brought_home_the_lost'),
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.eagleHome.return_it_to_rome_fame_250_1_500'), run: () => { const M = wildMap(); M.story = 6; questPast('eagle', $t('wilds.WILD_EVENTS.eagleHome.the_eagle_of_the_seventeenth'), '', 'done'); M.eagle = 'rome'; G.fame += 250; G.denarii += 1500; favor('magistrate', 100); log($t('wilds.WILD_EVENTS.eagleHome.the_eagle_of_the_seventeenth_is'), 'gold'); return `${$t('wilds.WILD_EVENTS.eagleHome.you_hand_the_eagle_to_the')}`; } },
      { label: () => $t('wilds.WILD_EVENTS.eagleHome.keep_it_over_your_gate_fame_80'), run: () => { const M = wildMap(); M.story = 6; questPast('eagle', $t('wilds.WILD_EVENTS.eagleHome.the_eagle_of_the_seventeenth'), '', 'done'); M.eagle = 'kept'; G.fame += 80; favor('magistrate', -25); G.roster.forEach(g => { g.morale = 100; if (!g.traits.includes('eaglesworn')) g.traits.push('eaglesworn'); }); log($t('wilds.WILD_EVENTS.eagleHome.the_eagle_of_the_seventeenth_is_2'), 'gold'); return `${$t('wilds.WILD_EVENTS.eagleHome.you_set_the_eagle_over_the_gate')}`; } },
      { label: () => $t('wilds.WILD_EVENTS.eagleHome.sell_it_to_the_dealer_4_000'), run: () => { const M = wildMap(); M.story = 6; questPast('eagle', $t('wilds.WILD_EVENTS.eagleHome.the_eagle_of_the_seventeenth'), '', 'done'); M.eagle = 'sold'; G.denarii += 4000; favor('magistrate', -30); favor('temple', -20); G.roster.forEach(g => { g.morale = clamp(g.morale - 15, 0, 100); }); log($t('wilds.WILD_EVENTS.eagleHome.the_eagle_of_the_seventeenth_is_3'), 'gold'); return $t('wilds.WILD_EVENTS.eagleHome.you_sell_the_eagle_to_the_dealer'); } },
    ],
  },
  // ---- your fighters' own journeys ----
  wJourney: {
    title: $t('wilds.WILD_EVENTS.wJourney.the_end_of_his_journey'), can: () => !!G.field && wildSites().some(s => (QUEST_SITE[s.kind] || s.journey) && questAt(s)),
    make: () => { const s = wildSites().find(x => (QUEST_SITE[x.kind] || x.journey) && questAt(x)); return { sid: s.id, g: questAt(s).id }; },
    text: c => {
      const g = byId(c.g), k = site(c).kind;
      if (!g) return $t('wilds.WILD_EVENTS.wJourney.there_is_nothing_here_for_you');
      const Q = questDef(g);
      if (Q && Q.marks) return $t('wilds.WILD_EVENTS.wJourney.v_it_will_take_the_rest_of_the', { v: Q.at(g) + (Q.foes ? ` <span class="bad">${skulls(site(c).tier)}</span>${sizeUp(c, () => Q.foes(g, clamp(site(c).tier || g.quest.tier || 1, 1, 5)))}` : '') });
      return {
        quarry: `${$t('wilds.WILD_EVENTS.wJourney.you_have_reached_the_stone', { name: g.name })}`,
        slavers: `${$t('wilds.WILD_EVENTS.wJourney.you_have_found_the_slavers_camp', { name: g.name, skulls: skulls(3), sizeUp: sizeUp(c, () => wildMen(3, 5)) })}`,
        vow: `${$t('wilds.WILD_EVENTS.wJourney.you_have_reached_the_shrine_of', { name: g.name })}`,
        master: `${$t('wilds.WILD_EVENTS.wJourney.you_have_found_the_old_champion', { name: g.name })}`,
      }[k];
    },
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wJourney.go_on_with_him'), ok: c => !journeyFight(c) || canFightNow(), run: c => {
        const g = byId(c.g), s = site(c);
        if (!g || !g.quest) return $t('wilds.WILD_EVENTS.wJourney.he_is_not_here_to_see_it');
        const cost = journeyCost(g), Q = questDef(g);
        if (Q && Q.marks) {
          if (Q.foes) return wildFight(Q.name, Q.foes(g, clamp(s.tier || g.quest.tier || 1, 1, 5)), Q.bg || 'forest', 'journey', { day: true, g: g.id, cost, tier: s.tier });
          aDay(); raiseEvent(Q.finale, { g: g.id, cost });
          return Q.after(g);
        }
        if (s.kind === 'slavers') return wildFight($t('wilds.WILD_FIXED.name.the_slavers_camp'), wildMen(3, 5), 'camp', 'slavers', { sid: s.id, day: true, g: g.id });
        siteFinish(s.id); aDay();
        raiseEvent(QUESTS[g.quest.id].finale, { g: g.id, cost });
        return { quarry: $t('wilds.WILD_EVENTS.wJourney.name_has_found_his_brother_alive', { name: g.name }), vow: $t('wilds.WILD_EVENTS.wJourney.name_prays_all_night_at_the', { name: g.name }), master: $t('wilds.WILD_EVENTS.wJourney.the_old_champion_tests_name_all', { name: g.name }) }[s.kind];
      } },
      { label: () => $t('wilds.WILD_EVENTS.wJourney.not_yet'), run: () => $t('wilds.WILD_EVENTS.wJourney.you_march_on_without_stopping_he') },
    ],
  },
  // ---- on the road ----
  wAmbush: {
    title: $t('wilds.WILD_EVENTS.wAmbush.an_ambush_on_the_road'), can: () => !!G.field && !!(lurking = ambushHere()), make: () => { const c = lurking || { tier: wildTier(G.field.x, G.field.y), beasts: chance(0.4), toll: 20 + 20 * wildTier(G.field.x, G.field.y) }; lurking = null; return c; },
    text: c => c.beasts ? `${$t('wilds.WILD_EVENTS.wAmbush.wild_animals_have_been_following', { skulls: skulls(c.tier) })}` : `${$t('wilds.WILD_EVENTS.wAmbush.armed_robbers_step_out_on_both', { skulls: skulls(c.tier), toll: c.toll })}`,
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wAmbush.fight'), ok: canFightNow, run: c => wildFight(c.beasts ? $t('wilds.WILD_EVENTS.wAmbush.beasts_on_the_road') : $t('wilds.WILD_EVENTS.wAmbush.an_ambush_on_the_road'), c.beasts ? wildBeasts(c.tier) : wildMen(c.tier, Math.max(2, wildCount(c.tier) - 1)), 'forest', 'pack', { tier: c.tier }) },
      { label: c => c.beasts ? $t('wilds.WILD_EVENTS.wAmbush.run_for_it_a_man_may_be_hurt') : $t('wilds.WILD_EVENTS.wAmbush.pay_them_toll_denarii', { toll: c.toll }), run: c => {
        if (!c.beasts) { G.denarii -= c.toll; return $t('wilds.WILD_EVENTS.wAmbush.you_pay_the_toll_denarii_and_the', { toll: c.toll }); }
        const g = pick(G.roster.filter(x => !x.away));
        if (g && chance(0.5)) { g.injury = Math.max(g.injury, rint(2, 3)); addScar(g, 'claw'); return `${$t('wilds.WILD_EVENTS.wAmbush.you_get_away_but_one_of_the', { name: g.name, injury: g.injury })}`; }
        return $t('wilds.WILD_EVENTS.wAmbush.you_run_for_a_mile_and_the');
      } },
    ],
  },
  wTraveller: {
    title: $t('wilds.WILD_EVENTS.wTraveller.a_travelling_pedlar'), can: () => !!G.field, make: () => ({ sid: (wildSites().filter(s => !siteDone(s) && !s.fixed && !wildMap().seen[s.id]).sort((a, b) => Math.hypot(a.x - G.field.x, a.y - G.field.y) - Math.hypot(b.x - G.field.x, b.y - G.field.y))[0] || { id: null }).id, cost: 15 }),
    text: c => $t('wilds.WILD_EVENTS.wTraveller.you_meet_a_pedlar_travelling_the', { cost: c.cost }),
    opts: [
      { label: c => $t('wilds.WILD_EVENTS.wTraveller.pay_him_cost_denarii_a_new_place', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const s = siteById(c.sid); G.denarii -= c.cost; if (!s) return $t('wilds.WILD_EVENTS.wTraveller.you_pay_him_but_he_has_nothing'); wildMark(s.id, 'told'); return `${$t('wilds.WILD_EVENTS.wTraveller.he_tells_you_where_to_find_name', { name: s.name.toLowerCase(), wildRegion: wildRegion(s.x, s.y) })}`; } },
      { label: () => $t('wilds.WILD_EVENTS.wTraveller.share_a_meal_with_him_and_ask'), run: () => { G.roster.forEach(g => { if (!g.away) g.morale = clamp(g.morale + 2, 0, 100); }); return $t('wilds.WILD_EVENTS.wTraveller.you_share_your_food_with_him_and'); } },
    ],
  },
  wFind: {
    title: $t('wilds.WILD_EVENTS.wFind.an_abandoned_cart'), can: () => !!G.field, make: () => ({ coin: round5(12 * wildTier(G.field.x, G.field.y) * rand(0.8, 1.6)) }),
    text: () => $t('wilds.WILD_EVENTS.wFind.an_abandoned_cart_lies_on_its'),
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wFind.have_your_men_search_it'), run: c => { G.denarii += c.coin; return `${$t('wilds.WILD_EVENTS.wFind.your_men_find_a_hidden', { coin: c.coin })}`; } },
    ],
  },
  wCaptive: {
    title: $t('wilds.WILD_EVENTS.wCaptive.one_of_the_outlaws_is_still'), auto: true, can: () => !!G.field, make: () => ({ g: wildMen(1, 1)[0] }),
    text: c => `${$t('wilds.WILD_EVENTS.wCaptive.after_the_fight_your_men_find', { name: c.g.name, origin: c.g.origin, name2: CLASSES[c.g.cls].name })}`,
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wCaptive.take_him_into_your_school'), ok: () => G.roster.length < capacity(), run: c => { const g = c.g; delete g.outlaw; g.gear = emptyGear(); g.weapon = 0; g.armor = 0; g.id = ++G.nextId; g.wins = g.losses = g.kills = 0; g.xp = 0; g.rank = 0; g.perkPending = 0; g.injury = 4; g.morale = 45; g.hp = Math.round(maxHp(g) * 0.4); g.story = []; g.scars = []; g.activity = 'rest'; welcome(g); G.roster.push(g); addStory(g, $t('wilds.WILD_EVENTS.wCaptive.an_outlaw_taken_alive_in_the')); return $t('wilds.WILD_EVENTS.wCaptive.name_swears_the_gladiators_oath', { name: g.name }); } },
      { label: () => $t('wilds.WILD_EVENTS.wCaptive.hand_him_to_the_magistrate_40'), run: () => { G.denarii += 40; favor('magistrate', 3); return $t('wilds.WILD_EVENTS.wCaptive.you_hand_him_over_to_the'); } },
      { label: () => $t('wilds.WILD_EVENTS.wCaptive.let_him_go_morale_3'), run: () => { G.roster.forEach(g => { if (!g.away) g.morale = clamp(g.morale + 3, 0, 100); }); return $t('wilds.WILD_EVENTS.wCaptive.you_let_him_go_free_to_his_great'); } },
    ],
  },
};
// ---- the night before: he says what it is, if he is asked ----
const firesideMan = () => G.roster.find(g => questDef(g) && !g.away && !g.quest.talked) || null;
WILD_EVENTS.wFireside = {
  title: $t('wilds.title.a_fighter_sits_alone_by_the_fire'), can: () => !!G.field && !!firesideMan(), make: () => ({ g: firesideMan().id }),
  text: c => `${$t('wilds.text.your_men_have_made_camp_for_the', { name: gn(c.g) })}`,
  opts: [
    { label: () => $t('wilds.opts.label.sit_with_him_and_ask_what'), run: c => { const g = byId(c.g), Q = questDef(g); if (!Q) return $t('wilds.opts.run.he_is_asleep_or_seems_to_be'); g.quest.talked = true; g.quest.heard = true; evMor(g, 8); return $t('wilds.opts.run.after_a_long_silence_he_tells', { v: Q.fire ? Q.fire(g) : $t('wilds.opts.run.it_is_nothing_it_is_just_a_thing') }); } },
    { label: () => $t('wilds.opts.label.send_him_food_and_wine_his'), run: c => { const g = byId(c.g); if (!g || !g.quest) return $t('wilds.opts.run.he_is_asleep_or_seems_to_be'); g.quest.talked = true; evMor(g, 4); return $t('wilds.opts.run.name_eats_and_later_he_joins_the', { name: g.name }); } },
    { label: () => $t('wilds.opts.label.leave_him_alone'), run: c => { const g = byId(c.g); if (g && g.quest) g.quest.talked = true; return $t('wilds.opts.run.you_leave_him_alone_with_his'); } },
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
  return ['', $t('wilds.eagleLead.a_dead_mans_letter_speaks_of_a'),
    $t('wilds.eagleLead.the_old_soldier_has_drawn_you'),
    $t('wilds.eagleLead.a_centurions_crest_is_worn_by'),
    $t('wilds.eagleLead.the_eagle_was_buried_with_the'),
    $t('wilds.eagleLead.you_have_the_eagle_of_the'),
    M.eagle === 'rome' ? $t('wilds.eagleLead.the_eagle_of_the_seventeenth') : M.eagle === 'kept' ? $t('wilds.eagleLead.the_eagle_of_the_seventeenth_2') : $t('wilds.eagleLead.the_eagle_of_the_seventeenth_was')][M.story];
}

// =====================================================================================================
// QUESTS FROM THE PEOPLE OF THE TOWN
// Some mornings somebody is waiting by the fountain with work that is not the Guild's or the Magistrate's:
// a shepherd with wolves in his fold, a widow whose husband's ring went down a hot spring, an old soldier
// who knows where a king was buried with his sword. Each sends the school to one of the landmarks of the
// province. G.asks are those waiting; G.errands are the ones you have taken on.
// =====================================================================================================
const LANDMARKS = [$t('wilds.LANDMARKS.the_great_oak'), $t('wilds.LANDMARKS.a_villa_in_its_garden'), $t('wilds.LANDMARKS.the_old_arch'), $t('wilds.LANDMARKS.the_wine_press'), $t('wilds.LANDMARKS.the_fallen_colossus'), $t('wilds.LANDMARKS.an_old_battlefield'), $t('wilds.LANDMARKS.the_bee_garden'), $t('wilds.LANDMARKS.the_mill'), $t('wilds.LANDMARKS.a_wreck_on_the_strand'), $t('wilds.LANDMARKS.the_beacon'), $t('wilds.LANDMARKS.the_bones_of_a_whale'), $t('wilds.LANDMARKS.the_fishers_huts'), $t('wilds.LANDMARKS.the_charcoal_burners'), $t('wilds.LANDMARKS.the_hunters_lodge'), $t('wilds.LANDMARKS.a_burnt_village'), $t('wilds.LANDMARKS.the_great_quarry'), $t('wilds.LANDMARKS.the_lime_kiln'), $t('wilds.LANDMARKS.the_unfinished_columns'), $t('wilds.LANDMARKS.the_watchtower'), $t('wilds.LANDMARKS.the_hot_spring'), $t('wilds.LANDMARKS.the_eagle_rock'), $t('wilds.LANDMARKS.the_ring_of_stones'), $t('wilds.LANDMARKS.the_giants_table'), $t('wilds.LANDMARKS.the_needle'), $t('wilds.LANDMARKS.the_drowned_temple'), $t('wilds.LANDMARKS.the_causeway'), $t('wilds.LANDMARKS.the_bog_oak'), $t('wilds.LANDMARKS.the_huts_on_stilts'), $t('wilds.LANDMARKS.the_wolf_stone'), $t('wilds.LANDMARKS.the_shepherds_fold'), $t('wilds.LANDMARKS.the_gallows'), $t('wilds.LANDMARKS.the_broken_aqueduct'), $t('wilds.LANDMARKS.the_great_waterfall'), $t('wilds.LANDMARKS.the_salt_pans'), $t('wilds.LANDMARKS.the_sacred_grove'), $t('wilds.LANDMARKS.the_white_temple'), $t('wilds.LANDMARKS.the_barrow_of_kings'), $t('wilds.LANDMARKS.the_fort'), $t('wilds.LANDMARKS.the_old_arena'), $t('wilds.LANDMARKS.the_ferry'), $t('wilds.LANDMARKS.the_silver_mine'), $t('wilds.LANDMARKS.the_posting_station'), $t('wilds.LANDMARKS.the_smugglers_cove')];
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
  kingsblade: { quest: true, name: $t('wilds.kingsblade.name.the_barrow_kings_sword'), slot: 'weapon', r: 5, note: $t('wilds.kingsblade.note.forty_years_in_the_dark_and_it'), add: z => { z.edge += 0.08; } },
  tidemask:   { quest: true, name: $t('wilds.tidemask.name.the_drowned_priests_mask'), slot: 'head', r: 5, note: $t('wilds.tidemask.note.bronze_green_with_the_marsh_with'), add: z => { z.stunRes += 0.2; } },
  wolfmantle: { quest: true, name: $t('wilds.wolfmantle.name.the_wolf_stone_mantle'), slot: 'shoulders', r: 5, note: $t('wilds.wolfmantle.note.a_grey_pelt_nobody_remembers'), add: z => { z.dodge += 0.046; z.bleedRes += 0.25; } },
  colossus:   { quest: true, name: $t('wilds.colossus.name.the_colossuss_greaves'), slot: 'legs', r: 6, note: $t('wilds.colossus.note.cast_for_a_statue_not_a_man_they'), add: z => { z.ward += 0.05; z.hamRes += 0.5; } },
  cutlass:    { quest: true, name: $t('wilds.cutlass.name.the_sea_captains_blade'), slot: 'weapon', r: 4, note: $t('wilds.cutlass.note.light_curved_and_quick_in_the'), add: z => { z.edge += 0.05; z.speed += 0.04; } },
  oldhelm:    { quest: true, name: $t('wilds.oldhelm.name.the_first_champions_helm'), slot: 'head', r: 6, note: $t('wilds.oldhelm.note.the_crest_is_gone_the_dents_are'), add: z => { z.critRes += 0.14; } },
  eaglecrest: { quest: true, name: $t('wilds.eaglecrest.name.the_eagle_feather_crest'), slot: 'head', r: 4, note: $t('wilds.eaglecrest.note.three_feathers_from_the_nest_on'), add: z => { z.speed += 0.06; } },
  bracers:    { quest: true, name: $t('wilds.bracers.name.the_quarry_masters_bracers'), slot: 'arms', r: 5, note: $t('wilds.bracers.note.iron_bands_made_to_turn_a'), add: z => { z.block += 0.06; z.armRes += 0.4; } },
  bogiron:    { quest: true, name: $t('wilds.bogiron.name.the_bog_iron_cuirass'), slot: 'chest', r: 5, note: $t('wilds.bogiron.note.black_pitted_and_harder_than'), add: z => { z.ward += 0.07; } },
  girdle:     { quest: true, name: $t('wilds.girdle.name.the_girdle_of_the_grove'), slot: 'chest', r: 4, note: $t('wilds.girdle.note.oak_bark_and_silver_wire_blessed'), add: z => { z.dodge += 0.036; z.stunRes += 0.12; } },
  gladius:    { quest: true, name: $t('wilds.gladius.name.a_centurions_gladius'), slot: 'weapon', r: 5, note: $t('wilds.gladius.note.given_not_found_the_fort_does'), add: z => { z.edge += 0.06; } },
  vinestaff:  { quest: true, name: $t('wilds.vinestaff.name.the_old_doctores_greaves'), slot: 'legs', r: 4, note: $t('wilds.vinestaff.note.worn_by_the_man_who_trained_the'), add: z => { z.speed += 0.04; } },
});

// ---------- who is waiting at the landmark ----------
// A quest is not a lair with another name. Whoever holds the place has a name, is a grade better than his country
// and has an edge of his own; and a great beast is half as strong again as its kind.
const QUEST_NAMES = {
  outlaw: [$t('wilds.QUEST_NAMES.outlaw.brennos_split_lip'), $t('wilds.QUEST_NAMES.outlaw.tall_marcus'), $t('wilds.QUEST_NAMES.outlaw.the_tanner'), $t('wilds.QUEST_NAMES.outlaw.cotta_the_deserter'), $t('wilds.QUEST_NAMES.outlaw.red_ursus'), $t('wilds.QUEST_NAMES.outlaw.one_hand_varus'), $t('wilds.QUEST_NAMES.outlaw.gallio_of_the_marsh')],
  slaver: [$t('wilds.QUEST_NAMES.slaver.the_syrian'), $t('wilds.QUEST_NAMES.slaver.milo_the_rope'), $t('wilds.QUEST_NAMES.slaver.old_scar_back'), $t('wilds.QUEST_NAMES.slaver.demos_the_buyer')],
  champion: [$t('wilds.QUEST_NAMES.champion.aquila_of_capua'), $t('wilds.QUEST_NAMES.champion.vintius_the_thracian'), $t('wilds.QUEST_NAMES.champion.leontes_called_the_lion'), $t('wilds.QUEST_NAMES.champion.iron_gallus'), $t('wilds.QUEST_NAMES.champion.corvus_twice_crowned')],
  wolf: [$t('wilds.QUEST_NAMES.wolf.the_old_grey'), 'Split-Ear', $t('wilds.QUEST_NAMES.wolf.the_black_bitch')], boar: [$t('wilds.QUEST_NAMES.boar.the_great_tusker'), $t('wilds.QUEST_NAMES.boar.old_ironside')], bear: [$t('wilds.QUEST_NAMES.bear.the_grey_bear'), $t('wilds.QUEST_NAMES.bear.mother_of_the_fells'), 'Scar-Shoulder'], lion: [$t('wilds.QUEST_NAMES.lion.the_man_eater'), $t('wilds.QUEST_NAMES.lion.the_pale_lion'), $t('wilds.QUEST_NAMES.lion.old_yellow_eye')],
};
function questBoss(tier, name, o) {
  const g = makeEnemy(WILD_BUDGET[tier - 1] + 5 + ((o && o.boost) || 0), clamp(tier, 0, 4), { cls: o && o.cls });
  g.name = name || pick(QUEST_NAMES.outlaw || [$t('wilds.questBoss.their_leader')]); g.outlaw = true; g.boss = true; g.gear = null;      // a quest taken before leaders had names still has one to fight
  for (const t of ((o && o.traits) || [])) if (TRAITS[t] && !g.traits.includes(t)) g.traits.push(t);
  g.morale = 90; g.hp = maxHp(g);
  return g;
}
function questBeast(kind, tier, name, mult) {
  const b = makeBeast(kind, WILD_BUDGET[tier - 1] * (mult || 1.5));
  b.name = name || pick(QUEST_NAMES.great || [$t('wilds.questBeast.the_great_one')]); b.boss = true; b.traits.push('ironhide'); b.hp = maxHp(b);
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
  shepherd:  { what: $t('wilds.GIVERS.shepherd.a_shepherd'), names: [$t('wilds.GIVERS.shepherd.old_tiro'), $t('wilds.GIVERS.shepherd.gaius_the_herd'), $t('wilds.GIVERS.shepherd.lame_marcus'), $t('wilds.GIVERS.shepherd.bodua')], tunic: '#8a6a4a', hair: '#8a8a8a', skin: '#c9966c' },
  widow:     { what: $t('wilds.GIVERS.widow.a_widow'), names: [$t('wilds.GIVERS.widow.aemilia'), $t('wilds.GIVERS.widow.the_widow_paulla'), $t('wilds.GIVERS.widow.old_fausta'), $t('wilds.GIVERS.widow.cornelia')], tunic: '#4a4a52', hair: '#3a2a1c', skin: '#d9a57c' },
  merchant:  { what: $t('wilds.GIVERS.merchant.a_merchant'), names: [$t('wilds.GIVERS.merchant.vibius_the_factor'), $t('wilds.GIVERS.merchant.sextus_quarta'), $t('wilds.GIVERS.merchant.a_greek_named_philon'), $t('wilds.GIVERS.merchant.rufus_the_oil_seller')], tunic: '#3f7a5a', hair: '#2a1c14', skin: '#c9966c' },
  hunter:    { what: $t('wilds.GIVERS.hunter.a_hunter'), names: [$t('wilds.GIVERS.hunter.brocc'), 'One-Ear', $t('wilds.GIVERS.hunter.vindex'), $t('wilds.GIVERS.hunter.the_boar_man')], tunic: '#5a6a3a', hair: '#6a4a2a', skin: '#8a5a3a' },
  priest:    { what: $t('wilds.GIVERS.priest.a_priest'), names: [$t('wilds.GIVERS.priest.the_flamen_lucius'), $t('wilds.GIVERS.priest.brother_sabinus'), $t('wilds.GIVERS.priest.the_grey_priest')], tunic: '#e8e2d2', hair: '#c9c2b2', skin: '#d9a57c' },
  veteran:   { what: $t('wilds.GIVERS.veteran.an_old_soldier'), names: [$t('wilds.GIVERS.veteran.decimus_of_the_ninth'), $t('wilds.GIVERS.veteran.crooked_quintus'), $t('wilds.GIVERS.veteran.the_standard_bearer'), $t('wilds.GIVERS.veteran.old_varro')], tunic: '#a8261c', hair: '#b4bec8', skin: '#c9966c' },
  clerk:     { what: $t('wilds.GIVERS.clerk.the_magistrates_clerk'), names: [$t('wilds.GIVERS.clerk.the_clerk_hilarus'), $t('wilds.GIVERS.clerk.a_man_of_the_magistrate'), $t('wilds.GIVERS.clerk.scribe_nicias')], tunic: '#7a2a8a', hair: '#2a1c14', skin: '#e3b48f' },
  scholar:   { what: $t('wilds.GIVERS.scholar.a_scholar'), names: [$t('wilds.GIVERS.scholar.strabo_the_surveyor'), $t('wilds.GIVERS.scholar.a_greek_with_instruments'), $t('wilds.GIVERS.scholar.master_pollio')], tunic: '#5a8a9a', hair: '#8a8a8a', skin: '#e3b48f' },
  physician: { what: $t('wilds.GIVERS.physician.a_physician'), names: [$t('wilds.GIVERS.physician.eudemos_the_greek'), $t('wilds.GIVERS.physician.the_surgeon_kleon'), $t('wilds.GIVERS.physician.old_scribonius')], tunic: '#b8b0a0', hair: '#5a5a5a', skin: '#c9966c' },
  noble:     { what: $t('wilds.GIVERS.noble.a_young_noble'), names: [$t('wilds.GIVERS.noble.young_flavius'), $t('wilds.GIVERS.noble.the_lady_sabina'), $t('wilds.GIVERS.noble.marcellus_minor')], tunic: '#c9a21e', hair: '#3a2a1c', skin: '#e3b48f' },
};

// ---------- what they ask ----------
// type: fight (go and beat something), fetch (find a thing), give (carry something there), rescue (a clue, then a fight).
const ERRANDS = {
  wolves: { type: 'fight', givers: ['shepherd'], marks: [$t('wilds.LANDMARKS.the_shepherds_fold'), $t('wilds.LANDMARKS.the_bee_garden'), $t('wilds.LANDMARKS.the_mill'), $t('wilds.LANDMARKS.the_wine_press'), $t('wilds.LANDMARKS.the_great_oak'), $t('wilds.LANDMARKS.the_charcoal_burners'), $t('wilds.LANDMARKS.the_hunters_lodge')], bg: 'forest',
    title: m => $t('wilds.ERRANDS.wolves.wolves_at_lower', { lower: lower(m) }), boss: 'wolf', next: 'wolfden', goal: { kind: 'clean', pay: 1.25, met: $t('wilds.ERRANDS.wolves.none_of_your_men_went_down_so'), miss: '' },
    foes: q => [questBeast('wolf', q.tier, q.boss, 1.35)].concat(lesser('wolf', q.tier, 2 + q.tier)),
    lead: q => `${$t('wilds.ERRANDS.wolves.it_is_a_big_pack_led_by_one', { boss: q.boss })}`,
    ask: q => $t('wilds.ERRANDS.wolves.wolves_come_down_to_lower_every', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.wolves.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.wolves.the_pack_is_dead_mark_is_safe', { mark: q.mark }),
    twist: { title: $t('wilds.ERRANDS.wolves.wolf_cubs'),
      text: q => `${$t('wilds.ERRANDS.wolves.behind_the_body_of_v_your_men', { v: q.boss || $t('wilds.ERRANDS.wolves.the_pack_leader') })}`,
      opts: [
        { label: () => $t('wilds.ERRANDS.wolves.sell_them_to_the_arena_coin'), run: q => { const n = coinFor(14, q.tier); G.denarii += n; return `${$t('wilds.ERRANDS.wolves.you_sell_the_cubs_to_the_arenas', { n })}`; } },
        { label: () => $t('wilds.ERRANDS.wolves.kill_them_too_more_pay'), run: q => { q.owedPay = round5(q.owedPay * 1.1); return `${$t('wilds.ERRANDS.wolves.you_kill_the_cubs_name_wanted', { name: q.giver.name, owedPay: q.owedPay })}`; } },
        { label: () => $t('wilds.ERRANDS.wolves.leave_them_alive_morale_temple'), run: () => { favor('temple', 2); fieldParty().forEach(g => evMor(g, 3)); return $t('wilds.ERRANDS.wolves.you_leave_the_cubs_alive_your'); } },
      ] } },
  bandits: { type: 'fight', givers: ['merchant', 'clerk'], marks: [$t('wilds.LANDMARKS.the_old_arena'), $t('wilds.LANDMARKS.a_burnt_village'), $t('wilds.LANDMARKS.the_gallows'), $t('wilds.LANDMARKS.the_old_arch'), $t('wilds.LANDMARKS.the_unfinished_columns'), $t('wilds.LANDMARKS.the_broken_aqueduct'), $t('wilds.LANDMARKS.the_causeway'), $t('wilds.LANDMARKS.the_posting_station'), $t('wilds.LANDMARKS.the_smugglers_cove')], bg: 'camp', fame: 1,
    title: m => $t('wilds.ERRANDS.bandits.robbers_at_lower', { lower: lower(m) }), boss: 'outlaw', next: 'paymaster', goal: { kind: 'swift', secs: q => 14 + q.tier * 1.5, loot: true, met: $t('wilds.ERRANDS.bandits.you_beat_them_before_any_could'), miss: $t('wilds.ERRANDS.bandits.two_of_them_escaped_with_the') },
    foes: q => [questBoss(q.tier, q.boss, { traits: ['brute'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 2))),
    lead: q => `${$t('wilds.ERRANDS.bandits.their_leader_is_boss_and_he_is', { boss: q.boss })}`,
    ask: q => $t('wilds.ERRANDS.bandits.robbers_have_taken_three_of_my', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.bandits.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.bandits.the_robbers_are_beaten_the_road', { lower: lower(q.mark) }),
    twist: { title: $t('wilds.ERRANDS.bandits.stolen_goods'),
      text: q => $t('wilds.ERRANDS.bandits.in_the_robbers_camp_you_find'),
      opts: [
        { label: () => $t('wilds.ERRANDS.bandits.return_it_to_the_merchants_guild'), run: q => { favor('guild', 5); q.owedFame += 2; return $t('wilds.ERRANDS.bandits.you_load_it_on_the_robbers_mules'); } },
        { label: () => $t('wilds.ERRANDS.bandits.sell_it_quietly_coin_some_risk'), run: q => { const n = coinFor(32, q.tier); G.denarii += n; if (chance(0.35)) { favor('guild', -4); return `${$t('wilds.ERRANDS.bandits.you_sell_it_at_a_farm_for_n', { n })}`; } return `${$t('wilds.ERRANDS.bandits.you_sell_it_at_a_farm_for_n_2', { n })}`; } },
        { label: () => $t('wilds.ERRANDS.bandits.let_your_men_keep_it_morale'), run: () => { fieldParty().forEach(g => evMor(g, 10)); return $t('wilds.ERRANDS.bandits.your_men_share_out_the_cloth_and'); } },
      ] } },
  beastking: { type: 'fight', givers: ['hunter'], marks: [$t('wilds.LANDMARKS.the_eagle_rock'), $t('wilds.LANDMARKS.the_hot_spring'), $t('wilds.LANDMARKS.the_great_waterfall'), $t('wilds.LANDMARKS.the_wolf_stone'), $t('wilds.LANDMARKS.the_giants_table')], bg: 'rock', fame: 3, pay: 1.3,
    title: m => $t('wilds.ERRANDS.beastking.the_beast_of_lower', { lower: lower(m) }), boss: 'great', trophy: true,
    foes: q => [questBeast(greatKind(q.tier), q.tier, q.boss, 1.7)].concat(q.tier >= 3 ? lesser(greatKind(q.tier), q.tier, q.tier - 2) : []),
    lead: q => `${$t('wilds.ERRANDS.beastking.the_hunters_call_it_boss_it_is', { boss: q.boss })}`,
    ask: q => $t('wilds.ERRANDS.beastking.there_is_a_beast_living_at_lower', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.beastking.you_have_reached_lower_a_very', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.beastking.the_beast_is_dead_it_takes_four') },
  champion: { type: 'fight', givers: ['noble'], marks: [$t('wilds.LANDMARKS.the_ring_of_stones'), $t('wilds.LANDMARKS.the_old_arena'), $t('wilds.LANDMARKS.the_needle')], bg: 'ruin', fame: 5, pay: 0.8,
    title: m => $t('wilds.ERRANDS.champion.a_challenge_at_lower', { lower: lower(m) }), boss: 'champion', goal: { kind: 'clean', fame: 4, met: $t('wilds.ERRANDS.champion.none_of_your_men_went_down_in'), miss: '' },
    foes: q => [questBoss(q.tier, q.boss, { boost: 4, traits: ['duelist', 'quickhands', 'ironwill'] })].concat(wildMen(q.tier, 2, 2)),
    lead: q => `${$t('wilds.ERRANDS.champion.he_is_called_boss_and_two_of_his', { boss: q.boss })}`,
    ask: q => $t('wilds.ERRANDS.champion.a_swordsman_has_set_himself_up', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.champion.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.champion.you_have_beaten_him_in_front_of'),
    twist: { alive: true, title: $t('wilds.ERRANDS.champion.he_asks_to_join_you'),
      text: q => `${$t('wilds.ERRANDS.champion.v_sits_beaten_with_his_head', { v: q.boss || $t('wilds.questBoss.their_leader') })}`,
      opts: [
        { label: () => $t('wilds.ERRANDS.champion.take_him_into_your_school_half'), ok: () => G.roster.length < capacity(), run: q => {
          const g = makeGladiator(WILD_RECRUIT[q.tier - 1] + 6); if (q.boss) g.name = q.boss; g.morale = 70; g.injury = 3; welcome(g); G.roster.push(g);
          addStory(g, $t('wilds.ERRANDS.champion.called_himself_the_best_blade_in', { lower: lower(q.mark) }));
          q.owedPay = round5(q.owedPay * 0.5);
          return $t('wilds.ERRANDS.champion.name_swears_the_oath_and_joins', { name: g.name, name2: q.giver.name }); } },
        { label: () => $t('wilds.ERRANDS.champion.send_him_away_in_disgrace_fame'), run: q => { q.owedFame += 2; return $t('wilds.ERRANDS.champion.you_break_his_sword_and_march', { name: q.giver.name }); } },
        { label: () => $t('wilds.ERRANDS.champion.let_him_go_with_honour_fame'), run: q => { fieldParty().forEach(g => evMor(g, 5)); G.fame += 2; q.owedPay = round5(q.owedPay * 0.8); return $t('wilds.ERRANDS.champion.you_hand_back_his_sword_and_let', { name: q.giver.name }); } },
      ] } },
  heirloom: { type: 'fetch', givers: ['widow'], marks: [$t('wilds.LANDMARKS.the_hot_spring'), $t('wilds.LANDMARKS.a_villa_in_its_garden'), $t('wilds.LANDMARKS.the_wine_press'), $t('wilds.LANDMARKS.the_salt_pans'), $t('wilds.LANDMARKS.the_bones_of_a_whale'), $t('wilds.LANDMARKS.the_great_oak')], pay: 0.8,
    title: m => $t('wilds.ERRANDS.heirloom.lost_at_lower', { lower: lower(m) }), thing: $t('wilds.ERRANDS.heirloom.her_husbands_ring'),
    ask: q => $t('wilds.ERRANDS.heirloom.my_husband_lost_his_ring_at', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.heirloom.you_have_reached_lower_the_ring', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.heirloom.you_find_the_ring_it_is_plain') },
  ledger: { type: 'fetch', guard: true, givers: ['merchant', 'clerk'], marks: [$t('wilds.LANDMARKS.the_lime_kiln'), $t('wilds.LANDMARKS.the_great_quarry'), $t('wilds.LANDMARKS.the_mill'), $t('wilds.LANDMARKS.the_fishers_huts'), $t('wilds.LANDMARKS.the_salt_pans')], pay: 1.1,
    title: m => $t('wilds.ERRANDS.ledger.the_strongbox_at_lower', { lower: lower(m) }), thing: $t('wilds.ERRANDS.ledger.the_strongbox'),
    ask: q => $t('wilds.ERRANDS.ledger.my_agent_at_lower_has_died_and', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.ledger.you_have_reached_lower_someone', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.ledger.you_find_the_strongbox_hidden'),
    twist: { title: $t('wilds.ERRANDS.ledger.the_box_is_open'),
      text: q => $t('wilds.ERRANDS.ledger.whoever_searched_the_hut_broke', { name: q.giver.name }),
      opts: [
        { label: () => $t('wilds.ERRANDS.ledger.shut_it_and_say_nothing_more_pay'), run: q => { q.owedPay = round5(q.owedPay * 1.15); workMove(3); return `${$t('wilds.ERRANDS.ledger.you_tie_the_box_shut_and_bring', { name: q.giver.name, owedPay: q.owedPay })}`; } },
        { label: () => $t('wilds.ERRANDS.ledger.demand_money_to_keep_quiet_much'), run: q => { q.owedPay = round5(q.owedPay * 1.7); G.fame = Math.max(0, G.fame - 2); workMove(-4); return `${$t('wilds.ERRANDS.ledger.you_send_word_that_you_have_read', { name: q.giver.name, owedPay: q.owedPay })}`; } },
        { label: () => $t('wilds.ERRANDS.ledger.give_the_tablets_to_the_guild'), run: q => { G.owed = owed().filter(o => o !== q); favor('guild', 9); const n = round5(q.owedPay * 0.5); G.denarii += n; return `${$t('wilds.ERRANDS.ledger.you_hand_the_tablets_to_the', { name: q.giver.name, n })}`; } },
      ] } },
  supplies: { type: 'give', ambush: true, givers: ['clerk', 'veteran'], marks: [$t('wilds.LANDMARKS.the_watchtower'), $t('wilds.LANDMARKS.the_beacon'), $t('wilds.LANDMARKS.the_fort'), $t('wilds.LANDMARKS.the_ferry'), $t('wilds.LANDMARKS.the_huts_on_stilts'), $t('wilds.LANDMARKS.the_charcoal_burners')], favor: ['magistrate', 4],
    title: m => $t('wilds.ERRANDS.supplies.supplies_for_lower', { lower: lower(m) }),
    ask: q => $t('wilds.ERRANDS.supplies.the_soldiers_at_lower_have_had', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.supplies.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.supplies.the_soldiers_count_their_pay_and'),
    twist: { title: $t('wilds.ERRANDS.supplies.an_offer_from_the_soldiers'),
      text: q => $t('wilds.ERRANDS.supplies.with_the_pay_handed_over_the', { lower: lower(q.mark) }),
      opts: [
        { label: () => $t('wilds.ERRANDS.supplies.train_with_the_soldiers'), run: () => { aDay(); fieldParty().forEach(g => { g.xp += 2; g.fatigue = clamp(g.fatigue + 12, 0, 100); }); return $t('wilds.ERRANDS.supplies.your_men_spend_the_week_fighting'); } },
        { label: () => $t('wilds.ERRANDS.supplies.drink_with_them_morale_rest'), run: () => { fieldParty().forEach(g => { evMor(g, 8); g.fatigue = clamp(g.fatigue - 8, 0, 100); }); return $t('wilds.ERRANDS.supplies.your_men_spend_the_evening'); } },
        { label: () => $t('wilds.ERRANDS.supplies.thank_him_and_leave'), run: () => $t('wilds.ERRANDS.supplies.you_thank_him_and_march_on') },
      ] } },
  offering: { type: 'give', cost: 40, givers: ['priest'], marks: [$t('wilds.LANDMARKS.the_sacred_grove'), $t('wilds.LANDMARKS.the_white_temple'), $t('wilds.LANDMARKS.the_needle'), $t('wilds.LANDMARKS.the_ring_of_stones')], favor: ['temple', 6], pay: 0.5,
    title: m => $t('wilds.ERRANDS.offering.an_offering_at_lower', { lower: lower(m) }),
    ask: q => $t('wilds.ERRANDS.offering.years_ago_in_a_plague_this_town', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.offering.you_have_reached_lower_it_is', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.offering.the_offering_is_made_your_men'),
    after: (q, lines) => { fieldParty().forEach(g => { g.morale = clamp(g.morale + 10, 0, 100); }); lines.push($t('wilds.ERRANDS.offering.every_man_with_you_is_in_better')); } },
  survey: { type: 'give', day: true, givers: ['scholar'], marks: [$t('wilds.LANDMARKS.the_great_quarry'), $t('wilds.LANDMARKS.the_broken_aqueduct'), $t('wilds.LANDMARKS.the_unfinished_columns'), $t('wilds.LANDMARKS.the_salt_pans'), $t('wilds.LANDMARKS.the_causeway'), $t('wilds.LANDMARKS.the_fallen_colossus')], pay: 0.9,
    title: m => $t('wilds.ERRANDS.survey.a_survey_of_lower', { lower: lower(m) }),
    ask: q => $t('wilds.ERRANDS.survey.the_governor_wants_lower', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.survey.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.survey.the_assistant_finishes_his'),
    after: (q, lines) => { const before = Object.keys(wildMap().seen).length; for (let dy = -260; dy <= 260; dy += 60) for (let dx = -260; dx <= 260; dx += 60) if (Math.hypot(dx, dy) <= 260) wildReveal(q.x + dx, q.y + dy); const n = Object.keys(wildMap().seen).length - before; if (n) lines.push(`<span class="gold">${$t('wilds.ERRANDS.survey.n_new_place_v_on_your_map', { n, v: n === 1 ? '' : 's' })}</span>`); } },
  rescue: { type: 'rescue', givers: ['widow', 'shepherd', 'merchant'], marks: [$t('wilds.LANDMARKS.the_fishers_huts'), $t('wilds.LANDMARKS.a_burnt_village'), $t('wilds.LANDMARKS.the_ferry'), $t('wilds.LANDMARKS.the_shepherds_fold'), $t('wilds.LANDMARKS.the_mill')], marks2: [$t('wilds.LANDMARKS.an_old_battlefield'), $t('wilds.LANDMARKS.the_bog_oak'), $t('wilds.LANDMARKS.the_gallows'), $t('wilds.LANDMARKS.the_causeway'), $t('wilds.LANDMARKS.the_drowned_temple'), $t('wilds.LANDMARKS.the_old_arena')], bg: 'camp', favor: ['guild', 4], fame: 3, pay: 1.4,
    title: m => $t('wilds.ERRANDS.rescue.taken_near_lower', { lower: lower(m) }), boss: 'slaver', next: 'slavemart', goal: { kind: 'swift', secs: q => 16 + q.tier * 1.5, pay: 1, missPay: 0.7, met: $t('wilds.ERRANDS.rescue.you_reached_the_captives_before'), miss: $t('wilds.ERRANDS.rescue.the_slavers_killed_two_of_the') },
    foes: q => [questBoss(q.tier, q.boss, { cls: CLASSES.retiarius ? 'retiarius' : undefined, traits: ['opener'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 1))),
    lead: q => `${$t('wilds.ERRANDS.rescue.their_leader_is_boss_win_quickly', { boss: q.boss })}`,
    ask: q => $t('wilds.ERRANDS.rescue.my_son_went_to_lower_nine_days', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.rescue.you_have_reached_lower_at_first', { lower: lower(q.mark) }),
    clue: q => $t('wilds.ERRANDS.rescue.slavers_took_him_there_were_six', { lower: lower(q.mark2) }),
    at2: q => $t('wilds.ERRANDS.rescue.you_have_found_the_slavers_they', { lower: lower(q.mark2) }),
    won: q => $t('wilds.ERRANDS.rescue.the_boy_is_among_the_prisoners'),
    twist: { alive: true, title: $t('wilds.ERRANDS.rescue.the_slaver_is_alive'),
      text: q => `${$t('wilds.ERRANDS.rescue.v_has_been_dragged_out_of_his', { v: q.boss || $t('wilds.questBoss.their_leader') })}`,
      opts: [
        { label: () => $t('wilds.ERRANDS.rescue.hand_him_to_the_magistrate_coin'), run: () => { favor('magistrate', 6); G.denarii += 40; return $t('wilds.ERRANDS.rescue.you_take_him_to_town_as_a'); } },
        { label: () => $t('wilds.ERRANDS.rescue.let_the_prisoners_deal_with_him'), run: q => { q.owedFame += 3; fieldParty().forEach(g => evMor(g, 4)); return $t('wilds.ERRANDS.rescue.you_look_away_and_the_people_he'); } },
        { label: () => $t('wilds.ERRANDS.rescue.make_him_show_you_the_silver'), run: q => { const n = coinFor(45, q.tier); G.denarii += n; q.owedFame = Math.max(0, q.owedFame - 2); fieldParty().forEach(g => evMor(g, -5)); return `${$t('wilds.ERRANDS.rescue.he_leads_you_to_the_silver_n', { n })}`; } },
      ] } },
  // ---- more that is asked at the fountain ----
  pilgrims: { type: 'give', ambush: true, verb: $t('wilds.ERRANDS.pilgrims.bring_them_to_the_door'), ambWon: $t('wilds.ERRANDS.pilgrims.the_robbers_expected_old_women'), givers: ['priest', 'widow'], marks: [$t('wilds.LANDMARKS.the_white_temple'), $t('wilds.LANDMARKS.the_sacred_grove'), $t('wilds.LANDMARKS.the_ring_of_stones'), $t('wilds.LANDMARKS.the_drowned_temple')], favor: ['temple', 5], pay: 0.8,
    title: m => $t('wilds.ERRANDS.pilgrims.pilgrims_for_lower', { lower: lower(m) }),
    ask: q => $t('wilds.ERRANDS.pilgrims.nine_of_us_have_promised_to_pray', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.pilgrims.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.pilgrims.the_pilgrims_go_in_to_pray_one'),
    after: (q, lines) => { fieldParty().forEach(g => evMor(g, 6)); lines.push($t('wilds.ERRANDS.pilgrims.your_men_are_in_better_spirits')); } },
  simples: { type: 'fetch', givers: ['physician'], marks: [$t('wilds.LANDMARKS.the_hot_spring'), $t('wilds.LANDMARKS.the_sacred_grove'), $t('wilds.LANDMARKS.the_bog_oak'), $t('wilds.LANDMARKS.the_bee_garden'), $t('wilds.LANDMARKS.the_great_waterfall')], pay: 0.7, thing: $t('wilds.ERRANDS.simples.the_root'),
    title: m => $t('wilds.ERRANDS.simples.a_root_that_grows_at_lower', { lower: lower(m) }),
    ask: q => $t('wilds.ERRANDS.simples.a_healing_root_grows_at_lower', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.simples.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.simples.you_fill_a_sack_with_the_root'),
    after: (q, lines) => {
      const sick = G.roster.filter(g => g.injury > 0); sick.forEach(g => { g.injury = Math.max(0, g.injury - 2); });
      fieldParty().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.25); });
      lines.push(`<span class="gold">${$t('wilds.ERRANDS.simples.the_physician_boils_some_of_the', { v: sick.length ? $t('wilds.ERRANDS.simples.namesof_will_recover_two_weeks', { namesOf: namesOf(sick) }) : '' })}</span>`); } },
  burial: { type: 'give', day: true, givers: ['veteran', 'priest'], marks: [$t('wilds.LANDMARKS.an_old_battlefield'), $t('wilds.LANDMARKS.the_gallows'), $t('wilds.LANDMARKS.a_burnt_village'), $t('wilds.LANDMARKS.the_causeway')], favor: ['temple', 4], fame: 1, pay: 0.7,
    title: m => $t('wilds.ERRANDS.burial.the_unburied_at_lower', { lower: lower(m) }),
    ask: q => $t('wilds.ERRANDS.burial.dead_men_are_lying_unburied_at', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.burial.you_have_reached_lower_the', { lower: lower(q.mark) }),
    won: q => $t('wilds.ERRANDS.burial.by_evening_the_dead_are_buried'),
    after: (q, lines) => { fieldParty().forEach(g => evMor(g, 4)); lines.push($t('wilds.ERRANDS.burial.your_men_feel_better_for_having')); learn('gravewise', 0.3, lines); } },
  strayed: { type: 'rescue', givers: ['veteran'], marks: [$t('wilds.LANDMARKS.the_fort'), $t('wilds.LANDMARKS.the_watchtower'), $t('wilds.LANDMARKS.the_ferry'), $t('wilds.LANDMARKS.the_charcoal_burners'), $t('wilds.LANDMARKS.the_posting_station')], marks2: [$t('wilds.LANDMARKS.the_old_arena'), $t('wilds.LANDMARKS.the_gallows'), $t('wilds.LANDMARKS.a_burnt_village'), $t('wilds.LANDMARKS.the_unfinished_columns'), $t('wilds.LANDMARKS.the_broken_aqueduct')], bg: 'camp', favor: ['magistrate', 3], fame: 2, pay: 1.2,
    title: m => $t('wilds.ERRANDS.strayed.a_boy_gone_from_lower', { lower: lower(m) }), boss: 'outlaw', goal: { kind: 'clean', pay: 1.2, met: $t('wilds.ERRANDS.strayed.none_of_your_men_went_down_and'), miss: '' },
    foes: q => [questBoss(q.tier, q.boss, { traits: ['killer'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 2))),
    lead: q => `${$t('wilds.ERRANDS.strayed.the_leader_of_the_band_is_boss', { boss: q.boss })}`,
    ask: q => $t('wilds.ERRANDS.strayed.my_sisters_boy_joined_the_army', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.ERRANDS.strayed.you_have_reached_lower_nobody', { lower: lower(q.mark) }),
    clue: q => $t('wilds.ERRANDS.strayed.he_left_with_the_men_who_drink', { lower: lower(q.mark2) }),
    at2: q => $t('wilds.ERRANDS.strayed.you_have_found_them_at_lower_a', { lower: lower(q.mark2) }),
    won: q => $t('wilds.ERRANDS.strayed.the_boy_throws_down_his_spear') },
};
// What comes after. These are never offered cold: only by somebody whose first errand you have done and come home from.
Object.assign(ERRANDS, {
  wolfden: { chain: true, type: 'fight', givers: ['shepherd'], marks: [$t('wilds.LANDMARKS.the_eagle_rock'), $t('wilds.LANDMARKS.the_giants_table'), $t('wilds.LANDMARKS.the_wolf_stone'), $t('wilds.LANDMARKS.the_great_waterfall'), $t('wilds.LANDMARKS.the_hot_spring')], bg: 'rock', fame: 4, pay: 1.5, boss: 'great', trophy: true, harder: 1,
    title: m => $t('wilds.wolfden.title.what_drove_them_down_at_lower', { lower: lower(m) }), foes: q => [questBeast(greatKind(q.tier), q.tier, q.boss, 1.8)].concat(lesser('wolf', q.tier, 2)),
    ask: q => $t('wilds.wolfden.ask.you_killed_the_wolves_and_i_am', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.wolfden.at.you_have_reached_lower_something', { lower: lower(q.mark) }), lead: q => `${$t('wilds.wolfden.lead.the_shepherds_grandfather_was', { boss: q.boss })}`,
    won: q => $t('wilds.wolfden.won.the_creature_is_dead_it_is_the') },
  paymaster: { chain: true, type: 'fight', givers: ['merchant', 'clerk'], marks: [$t('wilds.LANDMARKS.the_old_arch'), $t('wilds.LANDMARKS.a_villa_in_its_garden'), $t('wilds.LANDMARKS.the_wine_press'), $t('wilds.LANDMARKS.the_mill'), $t('wilds.LANDMARKS.the_lime_kiln')], bg: 'camp', fame: 3, pay: 1.4, boss: 'outlaw', favor: ['magistrate', 6], harder: 1,
    title: m => $t('wilds.paymaster.title.the_man_who_paid_them_at_lower', { lower: lower(m) }), foes: q => [questBoss(q.tier, q.boss, { boost: 3, traits: ['duelist', 'ironwill'] })].concat(wildMen(q.tier, Math.max(2, wildCount(q.tier) - 1), 2)),
    ask: q => $t('wilds.paymaster.ask.the_robbers_leader_was_carrying', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.paymaster.at.you_have_reached_lower_it_looks', { lower: lower(q.mark) }), lead: q => `${$t('wilds.paymaster.lead.the_man_you_want_has_hired_a', { boss: q.boss })}`,
    won: q => $t('wilds.paymaster.won.you_capture_him_alive_along_with') },
  slavemart: { chain: true, type: 'fight', givers: ['widow', 'shepherd', 'merchant'], marks: [$t('wilds.LANDMARKS.the_ferry'), $t('wilds.LANDMARKS.the_salt_pans'), $t('wilds.LANDMARKS.a_wreck_on_the_strand'), $t('wilds.LANDMARKS.the_beacon'), $t('wilds.LANDMARKS.the_huts_on_stilts')], bg: 'camp', fame: 4, pay: 1.2, boss: 'slaver', favor: ['guild', 6], recruit: true, harder: 1,
    title: m => $t('wilds.slavemart.title.where_they_are_sold_at_lower', { lower: lower(m) }), foes: q => [questBoss(q.tier, q.boss, { boost: 4, traits: ['brute', 'ironhide'] })].concat(wildMen(q.tier, wildCount(q.tier), 2)),
    ask: q => $t('wilds.slavemart.ask.my_boy_says_other_prisoners_were', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.slavemart.at.you_have_reached_lower_there_is', { lower: lower(q.mark) }), lead: q => `${$t('wilds.slavemart.lead.the_slave_buyer_is_here_in', { boss: q.boss })}`,
    won: q => $t('wilds.slavemart.won.you_break_open_the_pen_and_free') },
  buried: { chain: true, type: 'fetch', givers: ['widow'], marks: [$t('wilds.LANDMARKS.the_needle'), $t('wilds.LANDMARKS.the_giants_table'), $t('wilds.LANDMARKS.the_old_arch'), $t('wilds.LANDMARKS.the_ring_of_stones'), $t('wilds.LANDMARKS.the_great_oak')], fame: 2, pay: 2.2, hard: true,
    title: m => $t('wilds.buried.title.what_he_buried_at_lower', { lower: lower(m) }), thing: $t('wilds.buried.thing.what_he_buried'),
    ask: q => `${$t('wilds.buried.ask.there_is_writing_inside_the_ring', { lower: lower(q.mark), pay: q.pay })}`,
    at: q => $t('wilds.buried.at.you_have_reached_lower_the_ring', { lower: lower(q.mark) }),
    won: q => $t('wilds.buried.won.you_dig_up_a_soldiers_belt') },
  siege: { chain: true, type: 'fight', givers: ['clerk', 'veteran'], marks: [$t('wilds.LANDMARKS.the_fort'), $t('wilds.LANDMARKS.the_watchtower'), $t('wilds.LANDMARKS.the_beacon')], bg: 'camp', fame: 5, pay: 1.1, boss: 'outlaw', relic: 'gladius', favor: ['magistrate', 5], harder: 1,
    title: m => $t('wilds.siege.title.the_siege_of_lower', { lower: lower(m) }), foes: q => [questBoss(q.tier, q.boss, { boost: 4, traits: ['ironhide', 'finisher'] })].concat(wildMen(q.tier, wildCount(q.tier), 3)),
    ask: q => $t('wilds.siege.ask.the_pay_you_carried_has_caused', { lower: lower(q.mark), pay: q.pay }),
    at: q => $t('wilds.siege.at.you_have_reached_lower_the', { lower: lower(q.mark) }), lead: q => `${$t('wilds.siege.lead.they_are_trained_soldiers_who', { boss: q.boss })}`,
    won: q => $t('wilds.siege.won.the_deserters_run_and_the') },
});
ERRANDS.heirloom.next = 'buried'; ERRANDS.supplies.next = 'siege';

// A unique piece at a landmark: [relic, landmark, how it is won, the old soldier's tale, what is found there].
const RELIC_QUESTS = [
  ['kingsblade', $t('wilds.LANDMARKS.the_barrow_of_kings'), 'men', $t('wilds.RELIC_QUESTS.the_local_tribes_guard_that'), $t('wilds.RELIC_QUESTS.in_the_last_chamber_on_the_knees'), $t('wilds.RELIC_QUESTS.the_barrow_warden')],
  ['tidemask', $t('wilds.LANDMARKS.the_drowned_temple'), 'beasts', $t('wilds.RELIC_QUESTS.something_lives_in_that_marsh'), $t('wilds.RELIC_QUESTS.under_the_altar_in_a_foot_of'), $t('wilds.RELIC_QUESTS.the_fed_thing')],
  ['wolfmantle', $t('wilds.LANDMARKS.the_wolf_stone'), 'beasts', $t('wilds.RELIC_QUESTS.a_wolf_pack_lives_at_that_stone'), $t('wilds.RELIC_QUESTS.folded_in_a_hollow_under_the'), $t('wilds.RELIC_QUESTS.the_white_wolf')],
  ['colossus', $t('wilds.LANDMARKS.the_fallen_colossus'), 'fetch', $t('wilds.RELIC_QUESTS.nobody_guards_it_because_nobody'), $t('wilds.RELIC_QUESTS.inside_the_hollow_bronze_of_the')],
  ['cutlass', $t('wilds.LANDMARKS.a_wreck_on_the_strand'), 'men', $t('wilds.RELIC_QUESTS.wreckers_work_that_shore_and'), $t('wilds.RELIC_QUESTS.in_the_captains_locker_still'), $t('wilds.RELIC_QUESTS.the_wreckers_captain')],
  ['oldhelm', $t('wilds.LANDMARKS.the_old_arena'), 'men', $t('wilds.RELIC_QUESTS.fighters_who_call_themselves_his'), $t('wilds.RELIC_QUESTS.on_a_peg_in_the_cell_under_the'), $t('wilds.RELIC_QUESTS.the_best_of_his_heirs')],
  ['eaglecrest', $t('wilds.LANDMARKS.the_eagle_rock'), 'fetch', $t('wilds.RELIC_QUESTS.it_is_a_hard_climb_and_the'), $t('wilds.RELIC_QUESTS.in_the_nest_itself_among_the')],
  ['bracers', $t('wilds.LANDMARKS.the_great_quarry'), 'fetch', $t('wilds.RELIC_QUESTS.the_old_workings_are_flooded_and'), $t('wilds.RELIC_QUESTS.on_a_skeleton_pinned_under_a')],
  ['bogiron', $t('wilds.LANDMARKS.the_bog_oak'), 'beasts', $t('wilds.RELIC_QUESTS.some_animal_has_its_den_in_the'), $t('wilds.RELIC_QUESTS.sunk_in_the_peat_between_the'), $t('wilds.RELIC_QUESTS.what_lies_in_the_roots')],
  ['girdle', $t('wilds.LANDMARKS.the_sacred_grove'), 'fetch', $t('wilds.RELIC_QUESTS.the_priestess_there_will_hand_it'), $t('wilds.RELIC_QUESTS.from_the_hands_of_the_priestess')],
  ['vinestaff', $t('wilds.LANDMARKS.the_great_oak'), 'fetch', $t('wilds.RELIC_QUESTS.he_buried_them_under_the_tree'), $t('wilds.RELIC_QUESTS.a_hand_deep_wrapped_in_oilcloth')],
];
RELIC_QUESTS.forEach(([k, mark, how, tale, where, keeper]) => {
  const R = RELICS[k];
  ERRANDS['relic_' + k] = { type: how === 'fetch' ? 'fetch' : 'fight', relic: k, givers: ['veteran', 'scholar'], marks: [mark], bg: how === 'beasts' ? 'forest' : 'ruin', fame: 4, pay: 0.4, thing: lower(R.name), hard: how === 'fetch',
    title: () => R.name, keeper: keeper || null,
    foes: q => how === 'beasts' ? [questBeast(k === 'wolfmantle' ? 'wolf' : greatKind(Math.max(3, q.tier)), q.tier, keeper, 1.6)].concat(lesser(k === 'wolfmantle' ? 'wolf' : 'boar', q.tier, 1 + Math.floor(q.tier / 2))) : [questBoss(q.tier, keeper, { boost: 3, traits: ['ironhide', 'finisher'] })].concat(wildMen(q.tier, Math.max(1, wildCount(q.tier) - 1), 2)),
    lead: q => keeper ? `${$t('wilds.lead.it_is_guarded_by_keeper', { keeper })}` : '',
    ask: q => `${$t('wilds.ask.i_will_tell_you_this_for_free', { name: R.name, lower: lower(mark), tale, v: q.pay ? $t('wilds.ask.all_i_ask_is_that_you_come_back', { pay: q.pay }) : $t('wilds.ask.i_ask_nothing_for_it') })}`,
    at: q => $t('wilds.at.you_have_reached_lower_tale', { lower: lower(mark), tale }),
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
  for (const q of errands().slice()) if (q.until < G.day) { G.errands = errands().filter(e => e !== q); delete wildMap().marks['e' + q.id]; G.fame = Math.max(0, G.fame - 1); questPast('town', ERRANDS[q.tpl].title(q.mark), q.giver.name, 'lapsed'); log($t('wilds.rollAsks.name_waited_days_weeks_for_word', { name: q.giver.name, days: q.days, lower: lower(ERRANDS[q.tpl].title(q.mark)) }), 'bad'); }
  for (const q of owed().slice()) if (G.day - q.done > 30) { G.owed = owed().filter(o => o !== q); const n = round5(q.owedPay * 0.8); G.denarii += n; G.fame += q.owedFame; log($t('wilds.rollAsks.name_could_wait_no_longer_and', { name: q.giver.name, n }), 'gold'); }
  if (!force && (!gateOpen() || G.asks.length >= 2 || !chance(0.4))) return null;
  const q = errandNew(typeof force === 'string' ? force : null);
  if (!q) return null;
  G.asks.push(q);
  log($t('wilds.rollAsks.name_what_is_waiting_by_the', { name: q.giver.name, what: GIVERS[q.giver.kind].what }), 'gold');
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
    if (met) { pay = round5(pay * (T.goal.pay || 1)); fame += T.goal.fame || 0; if (T.goal.loot) { const n = coinFor(30, q.tier); G.denarii += n; lines.push(`${$t('wilds.errandDone.met_n_denarii_of_it', { met: T.goal.met, n })}`); } else lines.push(`<span class="gold">${T.goal.met}</span>`); q.well = true; }
    else { pay = round5(pay * (T.goal.missPay || 1)); if (T.goal.miss) lines.push(`<span class="bad">${T.goal.miss}</span>`); }
  }
  if (T.trophy) { const it = wildGear(Math.min(5, q.tier + 1)); lines.push($t('wilds.errandDone.the_hide_and_sinew_of_it_are', { itemName: itemName(it) })); }
  if (q.relic && !wildMap().relics.includes(q.relic)) {
    const best = fieldParty()[0], it = makeItem(RELICS[q.relic].slot, RELICS[q.relic].r, best ? best.cls : Object.keys(CLASSES)[0]);
    it.relic = q.relic; wildMap().relics.push(q.relic); G.armoury.push(it);
    lines.push(`${$t('wilds.errandDone.name_is_in_your_armoury_v_note', { name: RELICS[q.relic].name, v: it.slot === 'weapon' ? $t('wilds.errandDone.and_it_suits_the_hand_of_a_name', { name: CLASSES[it.cls].name.toLowerCase() }) : '', note: RELICS[q.relic].note })}`);
  }
  if (T.recruit && G.roster.length < capacity()) { const g = makeGladiator(WILD_RECRUIT[q.tier - 1] + 2); g.origin = $t('wilds.errandDone.a_slavers_pen'); welcome(g); G.roster.push(g); lines.push(`<span class="gold">${$t('wilds.errandDone.one_of_those_freed_was_sold_out', { name: g.name, name2: CLASSES[g.cls].name.toLowerCase() })}</span>`); }
  if (T.after) T.after(q, lines);
  G.errands = errands().filter(e => e !== q);
  delete wildMap().marks['e' + q.id];
  q.done = G.day; q.owedPay = pay; q.owedFame = fame;
  owed().push(q);
  lines.push(`<span class="gold">${$t('wilds.errandDone.name_will_be_at_the_fountain', { name: q.giver.name, pay })}</span>`);
  G.questsDone = (G.questsDone || 0) + 1;
  questPast('town', T.title(q.mark), q.giver.name, q.well ? 'well' : 'done', pay);
  log($t('wilds.errandDone.done_lower_name_is_owed_the_news', { lower: lower(T.title(q.mark)), name: q.giver.name }), 'gold');
  if (res && res.dead && q.boss && res.dead.includes(q.boss)) q.bossDead = true;      // (their leader did not live through it: and what could only be settled with him alive is not raised)
  if (T.twist && G.field && !(T.twist.alive && q.bossDead) && chance(0.7)) errandTwist(q);      // and often there is something more to settle before you leave
  return lines;
}
// What is found when the work is done: a choice of your own, which may change what is waiting at the fountain.
function errandTwist(q) { raiseEvent('wAfter_' + q.tpl, { o: q.id }); }
const goalHint = T => !T.goal ? '' : T.goal.kind === 'clean' ? $t('wilds.goalHint.best_done_without_a_man_of_yours') : $t('wilds.goalHint.best_done_quickly');
const owed = () => G.owed || (G.owed = []);
// What the school has finished with, oldest first, for the journal's list of quests done (main.js): what kind of thing
// it was (town, bounty, journey, tale, eagle), its title, for whom, the week, how it ended ('done', 'well', 'failed',
// 'dropped' or 'lapsed') and what it paid. The last forty are kept.
const QUESTS_KEPT = 40;
const questsPast = () => G.questsPast || (G.questsPast = []);
function questPast(k, t, who, end, pay) {
  const P = questsPast();
  P.push({ k, t, who: who || '', end, d: G.day, pay: pay || 0 });
  if (P.length > QUESTS_KEPT) P.splice(0, P.length - QUESTS_KEPT);
}
// A matter taken on and given up: word is sent that it will not be done. It costs what letting it lapse would.
function errandDrop(id) {
  const q = errandById(id); if (!q) return false;
  G.errands = errands().filter(e => e !== q); delete wildMap().marks['e' + q.id]; G.fame = Math.max(0, G.fame - 1);
  questPast('town', ERRANDS[q.tpl].title(q.mark), q.giver.name, 'dropped');
  log($t('wilds.errandDrop.you_send_word_to_name_that_lower', { name: q.giver.name, lower: lower(ERRANDS[q.tpl].title(q.mark)) }), 'bad');
  return true;
}
// Home again: the purse, the thanks, and sometimes something more. Returns what is said.
function errandPay(id, refuse) {
  const q = owed().find(o => o.id === id); if (!q) return [$t('wilds.errandPay.whoever_it_was_has_gone')];
  const T = ERRANDS[q.tpl], lines = [];
  G.owed = owed().filter(o => o !== q);
  if (refuse) { G.fame += q.owedFame + 2; G.roster.forEach(g => { g.morale = clamp(g.morale + 3, 0, 100); }); lines.push(`${$t('wilds.errandPay.you_refuse_the_money_and_tell', { name: q.giver.name, v: q.owedFame + 2 })}`); }
  else { G.denarii += q.owedPay; G.fame += q.owedFame; lines.push(`${$t('wilds.errandPay.you_are_paid_owedpay_denarii_and', { owedPay: q.owedPay, owedFame: q.owedFame })}`); }
  if (T.favor) { favor(T.favor[0], T.favor[1]); lines.push(`${PATRONS[T.favor[0]].name} ${q.giver.kind === T.favor[0] ? $t('wilds.errandPay.is_pleased') : $t('wilds.errandPay.hears_of_it')}: favour +${T.favor[1]}.`); }
  if (T.next && !asksNow().some(a => a.tpl === T.next) && !errands().some(e => e.tpl === T.next)) {      // and there is more
    const nx = errandNew(T.next, q.giver);
    if (nx) { if (nx.tier < q.tier) { nx.pay += 60 * (q.tier - nx.tier); nx.fame += q.tier - nx.tier; nx.tier = q.tier; }      // what follows is never easier than what came before, wherever it lies
      nx.leaves = G.day + 5; nx.from = q.tpl; asksNow().push(nx); lines.push(`<span class="gold">${$t('wilds.errandPay.name_has_another_harder_quest', { name: q.giver.name })}</span>`); }
  }
  return lines;
}

Object.assign(SITE_EVENT, { errand_fight: 'wErrandFight', errand_fetch: 'wErrandFetch', errand_give: 'wErrandGive', errand_clue: 'wErrandClue' });
Object.assign(WILD_WINS, {
  errand(F) { const q = errandById(F.eid); return q ? errandDone(q, [], F.res) : [$t('wilds.errand.whoever_asked_for_this_is_gone')]; },
  // the men who were waiting on the road are beaten: the delivery is made
  errandAmb(F) { const q = errandById(F.eid); return q ? errandDone(q, [ERRANDS[q.tpl].ambWon || $t('wilds.errandAmb.the_robbers_expected_a_lone_cart')]) : []; },
  // whatever was guarding it is dead: now it can be looked for in peace
  errandGuard(F) { const q = errandById(F.eid); if (!q) return []; q.clear = true; return [$t('wilds.errandGuard.nothing_else_is_going_to_come', { lower: lower(q.mark) })].concat(errandDone(q, [])); },
});
// For an event to be raised there must be such a matter in hand; if there is none, one is made (as the bounty is).
function errandEnsure(kind) {
  const find = () => errandSites().find(x => x.kind === 'errand_' + kind);
  if (!find()) { const key = Object.keys(ERRANDS).find(k => { const T = ERRANDS[k]; return !T.relic && !T.own && !errands().some(q => q.tpl === k) && (kind === 'clue' ? T.type === 'rescue' : T.type === kind); }), q = key && errandNew(key); if (q) { q.until = G.day + q.days; errands().push(q); wildMark('e' + q.id, 'quest'); } }
  const st = find(); return st ? { sid: st.id } : {};
}
const errandC = c => errandOf(c.sid) || { tpl: 'wolves', mark: $t('wilds.site.name.this_place'), mark2: $t('wilds.errandC.mark2.that_place'), tier: 1, pay: 0, fame: 0, giver: { name: $t('wilds.errandC.giver.nobody'), kind: 'shepherd' }, gone: true };
const bestWits = () => Math.max(0, ...fieldParty().map(g => g.stats.skl + g.stats.agi));
const ERRAND_EVENTS = {
  wErrandFight: {
    title: $t('wilds.ERRAND_EVENTS.wErrandFight.you_have_reached_your_quest'), can: () => !!G.field, make: () => errandEnsure('fight'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `${$t('wilds.ERRAND_EVENTS.wErrandFight.title_skulls_v_v2_sizeup_the', { title: T.title(T.type === 'rescue' ? q.mark2 : q.mark), skulls: skulls(q.tier), v: T.type === 'rescue' ? T.at2(q) : T.at(q), v2: T.lead && q.boss ? ' ' + T.lead(q) : '', sizeUp: sizeUp(c, () => T.foes(q)) })}`; },
    opts: [
      { label: () => $t('wilds.WILD_EVENTS.wAmbush.fight'), ok: c => canFightNow() && !errandC(c).gone, run: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return wildFight(T.title(T.type === 'rescue' ? q.mark2 : q.mark), T.foes(q), T.bg || 'forest', 'errand', { eid: q.id, tier: q.tier, day: true }); } },
      { label: () => $t('wilds.ERRAND_EVENTS.wErrandFight.not_this_week'), run: () => $t('wilds.ERRAND_EVENTS.wErrandFight.you_pull_back_without_fighting') },
    ],
  },
  wErrandFetch: {
    title: $t('wilds.ERRAND_EVENTS.wErrandFetch.the_place_you_must_search'), can: () => !!G.field, make: () => errandEnsure('fetch'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `<b>${T.title(q.mark)}</b>. ${T.at(q)}${q.tries ? $t('wilds.ERRAND_EVENTS.wErrandFetch.you_have_already_searched_here_v', { v: q.tries === 1 ? $t('wilds.ERRAND_EVENTS.wErrandFetch.once') : q.tries + ' times' }) : ''}`; },
    opts: [
      { label: () => $t('wilds.ERRAND_EVENTS.wErrandFetch.search_carefully_takes_the_week'), ok: c => !errandC(c).gone, run: c => {
        const q = errandC(c), T = ERRANDS[q.tpl]; aDay();
        if (chance(clamp((T.hard ? 0.3 : 0.5) + bestWits() * 0.012 + (q.tries || 0) * 0.15, 0.2, 0.95))) return errandDone(q, []).join(' ');
        q.tries = (q.tries || 0) + 1; return $t('wilds.ERRAND_EVENTS.wErrandFetch.you_search_all_week_and_find', { lower: lower(q.mark) }); } },
      { label: () => $t('wilds.ERRAND_EVENTS.wErrandFetch.search_fast_and_roughly_certain'), ok: c => !errandC(c).gone, run: c => {
        const q = errandC(c), T = ERRANDS[q.tpl];
        if (T.guard && !q.clear && chance(0.5) && canFightNow()) return wildFight(T.title(q.mark), wildMen(q.tier, Math.max(2, wildCount(q.tier) - 1)), 'ruin', 'errandGuard', { eid: q.id, tier: q.tier, day: true });
        const lines = [];
        if (chance(T.hard ? 0.5 : 0.25)) { const g = pick(fieldParty()); if (g) { g.injury = Math.max(g.injury, rint(1, 3)); addScar(g, 'cut'); lines.push(`${$t('wilds.ERRAND_EVENTS.wErrandFetch.you_find_it_within_the_hour_but', { name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' })}`); } }
        return lines.concat(errandDone(q, [])).join(' '); } },
      { label: () => $t('wilds.ERRAND_EVENTS.wErrandFight.not_this_week'), run: () => $t('wilds.ERRAND_EVENTS.wErrandFetch.you_leave_the_search_for_another') },
    ],
  },
  wErrandGive: {
    title: $t('wilds.ERRAND_EVENTS.wErrandGive.you_have_arrived'), can: () => !!G.field, make: () => errandEnsure('give'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `<b>${T.title(q.mark)}</b>. ${T.at(q)}${T.cost ? ` ${$t('wilds.ERRAND_EVENTS.wErrandGive.your_own_gift_will_cost_cost', { cost: T.cost })}` : ''}${T.day ? $t('wilds.ERRAND_EVENTS.wErrandGive.it_will_take_the_rest_of_the') : ''}`; },
    opts: [
      { label: c => { const T = ERRANDS[errandC(c).tpl]; return T.cost ? $t('wilds.ERRAND_EVENTS.wErrandGive.make_the_offering_cost_denarii', { cost: T.cost }) : T.day ? $t('wilds.ERRAND_EVENTS.wErrandGive.stay_for_the_week_and_do_it') : T.verb || $t('wilds.ERRAND_EVENTS.wErrandGive.hand_it_over'); }, ok: c => !errandC(c).gone && G.denarii >= (ERRANDS[errandC(c).tpl].cost || 0), run: c => {
        const q = errandC(c), T = ERRANDS[q.tpl];
        if (T.ambush && !q.amb && chance(0.35) && canFightNow()) { q.amb = true; return wildFight($t('wilds.ERRAND_EVENTS.wErrandGive.men_on_the_road'), wildMen(q.tier, Math.max(2, wildCount(q.tier) - 1)), 'camp', 'errandAmb', { eid: q.id, tier: q.tier, day: true }); }
        if (T.cost) G.denarii -= T.cost;
        if (T.day) aDay();
        return errandDone(q, []).join(' '); } },
      { label: () => $t('wilds.ERRAND_EVENTS.wErrandFight.not_this_week'), run: () => $t('wilds.ERRAND_EVENTS.wErrandGive.you_do_not_finish_the_quest_this') },
    ],
  },
  wErrandClue: {
    title: $t('wilds.ERRAND_EVENTS.wErrandClue.a_witness_tells_you_where_to_go'), can: () => !!G.field, make: () => errandEnsure('clue'),
    text: c => { const q = errandC(c), T = ERRANDS[q.tpl]; return `<b>${T.title(q.mark)}</b>. ${T.at(q)} ${T.clue(q)}`; },
    opts: [
      { label: c => $t('wilds.ERRAND_EVENTS.wErrandClue.go_after_them_to_lower', { lower: lower(errandC(c).mark2) }), ok: c => !errandC(c).gone, run: c => { const q = errandC(c); q.step = 1; wildMark('e' + q.id, 'quest'); return `${$t('wilds.ERRAND_EVENTS.wErrandClue.mark2_is_now_marked_on_your_map', { mark2: q.mark2, deadline: questTimeLeft(q.until - G.day), name: q.giver.name })}`; } },
      { label: () => $t('wilds.ERRAND_EVENTS.wErrandFight.not_this_week'), run: () => $t('wilds.ERRAND_EVENTS.wErrandClue.you_do_not_follow_the_trail_yet') },
    ],
  },
  // in town: the one at the fountain says what is wanted
  errandOffer: {
    title: $t('wilds.ERRAND_EVENTS.errandOffer.someone_asks_for_your_help'), can: () => true, make: () => { const q = asksNow()[0] || rollAsks(true); return { a: q ? q.id : 0 }; },
    text: c => { const q = asksNow().find(a => a.id === c.a); if (!q) return $t('wilds.errandPay.whoever_it_was_has_gone'); const T = ERRANDS[q.tpl], p = { x: q.x, y: q.y };
      return `${$t('wilds.ERRAND_EVENTS.errandOffer.name_what_is_waiting_by_the', { name: q.giver.name, what: GIVERS[q.giver.kind].what, ask: T.ask(q) })}<br><br><small style="color:#5a4326">${$t('wilds.ERRAND_EVENTS.errandOffer.the_place_is_lower_in_wildregion', { lower: lower(q.mark), wildRegion: wildRegion(p.x, p.y), skulls: skulls(q.tier), v: q.relic ? `<b>${RELICS[q.relic].name}</b>: ${RELICS[q.relic].note} ` : '', days: q.days, v2: goalHint(T) ? $t('wilds.ERRAND_EVENTS.errandOffer.and_goalhint', { goalHint: goalHint(T) }) : '', length: errands().length })}</small>`; },
    opts: [
      { label: () => $t('wilds.ERRAND_EVENTS.errandOffer.accept_the_quest'), ok: c => errands().length < 3 && !!asksNow().find(a => a.id === c.a), run: c => { const q = errandTake(c.a); return q ? `${$t('wilds.ERRAND_EVENTS.errandOffer.you_accept_the_place_is_now', { mark: q.mark, days: q.days })}` : $t('wilds.ERRAND_EVENTS.errandOffer.the_quest_could_not_be_agreed'); } },
      { label: () => $t('wilds.ERRAND_EVENTS.wErrandFight.not_this_week'), run: c => { const q = asksNow().find(a => a.id === c.a); return q ? $t('wilds.ERRAND_EVENTS.errandOffer.you_do_not_decide_yet_name_will', { name: q.giver.name, max: Math.max(1, q.leaves - G.day + 1), v: q.leaves - G.day + 1 === 1 ? '' : 's' }) : $t('wilds.ERRAND_EVENTS.errandOffer.nobody_is_there'); } },
      { label: () => $t('wilds.ERRAND_EVENTS.errandOffer.refuse_for_good'), run: c => { G.asks = asksNow().filter(a => a.id !== c.a); return $t('wilds.ERRAND_EVENTS.errandOffer.you_refuse_they_leave_to_ask'); } },
    ],
  },
};
ERRAND_EVENTS.errandThanks = {
  title: $t('wilds.title.your_reward_is_waiting'), can: () => true,
  make: () => { if (!owed().length) { const q = errandNew('wolves') || errandNew('bandits'); if (q) { q.done = G.day; q.owedPay = q.pay; q.owedFame = q.fame; owed().push(q); } } return { o: owed().length ? owed()[0].id : 0 }; },
  text: c => { const q = owed().find(o => o.id === c.o); if (!q) return $t('wilds.errandPay.whoever_it_was_has_gone'); const T = ERRANDS[q.tpl];
    return `${$t('wilds.text.name_has_heard_that_the_quest_is', { name: q.giver.name, v: q.well ? $t('wilds.text.they_tell_me_it_could_not_have') : $t('wilds.text.so_it_is_done'), owedPay: q.owedPay, v2: T.next ? $t('wilds.text.but_they_seem_to_have_something') : '' })}`; },
  opts: [
    { label: c => { const q = owed().find(o => o.id === c.o); return $t('wilds.opts.label.take_the_payment_v', { v: q ? $t('wilds.opts.label.owedpay_denarii', { owedPay: q.owedPay }) : '' }); }, run: c => errandPay(c.o, false).join(' ') },
    { label: () => $t('wilds.opts.label.refuse_the_payment_fame_2_extra'), run: c => errandPay(c.o, true).join(' ') },
  ],
};
// Out there, with the work done: one such moment for each kind of quest that has one.
const owedById = id => owed().find(o => o.id === id) || null;
for (const k in ERRANDS) {
  const W = ERRANDS[k].twist; if (!W) continue;
  ERRAND_EVENTS['wAfter_' + k] = {
    title: W.title, can: () => !!G.field,
    make: () => { let q = owed().find(o => o.tpl === k); if (!q) { q = errandNew(k); if (q) { q.done = G.day; q.owedPay = q.pay; q.owedFame = q.fame; owed().push(q); } } return { o: q ? q.id : 0 }; },
    text: c => { const q = owedById(c.o); return q ? W.text(q) : $t('wilds.text.the_moment_has_passed'); },
    opts: W.opts.map(o => ({
      label: c => { const q = owedById(c.o); return q ? o.label(q) : $t('wilds.opts.label.go_on'); },
      ok: c => { const q = owedById(c.o); return !q || !o.ok || o.ok(q); },
      run: c => { const q = owedById(c.o); return q ? o.run(q) : $t('wilds.opts.run.it_is_settled_already'); } })),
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
GIVERS.magistrate = { what: $t('wilds.what.who_stages_the_games'), names: [$t('wilds.names.the_magistrate')], tunic: '#7a2a8a', hair: '#8a8a8a', skin: '#e3b48f' };
ERRANDS.honey = { type: 'give', own: true, verb: $t('wilds.verb.ask_her_for_a_jar_in_his_name'), givers: ['magistrate'], marks: [$t('wilds.LANDMARKS.the_bee_garden')], favor: ['magistrate', 8], fame: 1, pay: 0.5,
  title: () => $t('wilds.title.honey_for_the_magistrate'),
  ask: q => $t('wilds.ask.you_will_be_taking_them_out_into', { lower: lower(q.mark), pay: q.pay }),
  at: q => $t('wilds.at.you_have_reached_lower_albia_the', { lower: lower(q.mark) }),
  won: () => $t('wilds.won.she_cuts_a_comb_into_a_jar_ties') };
function honeyAsk(outside) {
  if (G.honeyAsked || G.over || G.ruin || !isGamesDay() || !(G.bouts || []).some(b => b.res) || (outside && !G.field)) return false;
  const c = EVENTS.magistrateHoney.make();
  if (!c.a) return false;
  G.honeyAsked = G.day;
  raiseEvent('magistrateHoney', c);
  return true;
}
addEvents({ magistrateHoney: { title: $t('wilds.magistrateHoney.title.outside_the_arena'), auto: true, can: () => true,
  make: () => { const q = asksNow().find(a => a.tpl === 'honey') || errandNew('honey', { kind: 'magistrate', name: $t('wilds.names.the_magistrate') }); if (q && !asksNow().includes(q)) { q.leaves = G.day + 5; asksNow().push(q); } return { a: q ? q.id : 0 }; },
  text: c => { const q = asksNow().find(a => a.id === c.a); if (!q) return $t('wilds.magistrateHoney.text.the_magistrates_litter_has_gone'); const T = ERRANDS[q.tpl], won = (G.bouts || []).some(b => b.res && b.res.win);
    return `${$t('wilds.magistrateHoney.text.the_crowd_is_still_coming_out', { v: won ? $t('wilds.magistrateHoney.text.and_says_they_will_do') : $t('wilds.magistrateHoney.text.and_is_kind_enough_not_to_speak'), ask: T.ask(q) })}<br><br><small style="color:#5a4326">${$t('wilds.magistrateHoney.text.the_place_is_lower_in_wildregion', { lower: lower(q.mark), wildRegion: wildRegion(q.x, q.y), skulls: skulls(q.tier), days: q.days })}</small>`; },
  opts: [
    { label: () => $t('wilds.magistrateHoney.opts.tell_him_he_shall_have_it'), ok: c => errands().length < 3 && !!asksNow().find(a => a.id === c.a), run: c => { const q = errandTake(c.a); return q ? `${$t('wilds.magistrateHoney.opts.he_nods_as_a_man_does_who_was', { mark: q.mark, days: q.days })}` : $t('wilds.magistrateHoney.opts.the_matter_could_not_be_agreed'); } },
    { label: () => $t('wilds.magistrateHoney.opts.ask_for_time_to_think_on_it'), run: () => $t('wilds.magistrateHoney.opts.he_raises_an_eyebrow_think_then') },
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
    title: $t('wilds.ROAD_EVENTS.wPedlar.a_pedlar_on_the_road'), can: () => !!G.field, make: () => ({ cost: 25 + 15 * wildTier(G.field.x, G.field.y) }),
    text: c => $t('wilds.ROAD_EVENTS.wPedlar.a_pedlar_with_a_loaded_mule_has'),
    opts: [
      { label: c => $t('wilds.ROAD_EVENTS.wPedlar.buy_ointment_for_every_man_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; fieldParty().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.25); }); return $t('wilds.ROAD_EVENTS.wPedlar.the_ointment_smells_terrible_but'); } },
      { label: c => $t('wilds.ROAD_EVENTS.wPedlar.buy_a_lucky_charm_v_denarii', { v: Math.round(c.cost / 2) }), ok: c => G.denarii >= Math.round(c.cost / 2), run: c => { G.denarii -= Math.round(c.cost / 2); fieldParty().forEach(g => evMor(g, 6)); return $t('wilds.ROAD_EVENTS.wPedlar.you_buy_a_bronze_charm_for_luck'); } },
      { label: () => $t('wilds.WILD_EVENTS.wMerchant.buy_nothing'), run: () => $t('wilds.ROAD_EVENTS.wPedlar.you_buy_nothing_and_march_on') },
    ],
  },
  wStorm: {
    title: $t('wilds.ROAD_EVENTS.wStorm.a_storm_is_coming'), can: () => !!G.field, make: () => ({}),
    text: () => $t('wilds.ROAD_EVENTS.wStorm.a_heavy_storm_is_coming_in_from'),
    opts: [
      { label: () => $t('wilds.ROAD_EVENTS.wStorm.take_shelter_loses_the_rest_of'), run: () => { aDay(); fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue - 10, 0, 100); }); return $t('wilds.ROAD_EVENTS.wStorm.you_wait_out_the_storm_under'); } },
      { label: () => $t('wilds.ROAD_EVENTS.wStorm.march_through_it_no_time_lost'), run: () => { fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue + 14, 0, 100); evMor(g, -3); }); return $t('wilds.ROAD_EVENTS.wStorm.you_march_on_through_the_storm'); } },
    ],
  },
  wShepherdBoy: {
    title: $t('wilds.ROAD_EVENTS.wShepherdBoy.a_boy_offers_to_show_you_a_short'), can: () => !!G.field, make: () => ({}),
    text: () => $t('wilds.ROAD_EVENTS.wShepherdBoy.a_shepherd_boy_has_been_watching'),
    opts: [
      { label: () => $t('wilds.ROAD_EVENTS.wShepherdBoy.pay_him_five_denarii_usually'), ok: () => G.denarii >= 5, run: () => { G.denarii -= 5; if (chance(0.8)) { G.field.march = Math.max(0, (G.field.march || 0) - marchDay() * 0.4); return $t('wilds.ROAD_EVENTS.wShepherdBoy.the_short_cut_is_real_and_better'); } fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue + 8, 0, 100); }); return $t('wilds.ROAD_EVENTS.wShepherdBoy.the_path_ends_at_a_marsh_and_the'); } },
      { label: () => $t('wilds.ROAD_EVENTS.wShepherdBoy.stay_on_the_road'), run: () => $t('wilds.ROAD_EVENTS.wShepherdBoy.you_stay_on_the_road_and_the_boy') },
    ],
  },
  wDeadMule: {
    title: $t('wilds.ROAD_EVENTS.wDeadMule.an_abandoned_cart_with_its_load'), can: () => !!G.field, make: () => ({ tier: wildTier(G.field.x, G.field.y) }),
    text: () => $t('wilds.ROAD_EVENTS.wDeadMule.a_cart_stands_in_the_road_with'),
    opts: [
      { label: () => $t('wilds.ROAD_EVENTS.wDeadMule.take_the_load_coin_it_may_be_a'), run: c => { if (chance(0.3) && canFightNow()) return wildFight($t('wilds.ROAD_EVENTS.wDeadMule.the_men_who_left_the_cart'), wildMen(c.tier, Math.max(2, wildCount(c.tier) - 2)), 'camp', 'ambush', { tier: c.tier }); const n = coinFor(18, c.tier); G.denarii += n; return `${$t('wilds.ROAD_EVENTS.wDeadMule.the_load_is_jars_of_oil_you_sell', { n })}`; } },
      { label: () => $t('wilds.ROAD_EVENTS.wDeadMule.find_the_driver_and_bury_him'), run: () => { fieldParty().forEach(g => evMor(g, 4)); G.fame += 1; return $t('wilds.ROAD_EVENTS.wDeadMule.you_find_the_driver_dead_in_the'); } },
      { label: () => $t('wilds.ROAD_EVENTS.wDeadMule.leave_it_alone'), run: () => $t('wilds.ROAD_EVENTS.wDeadMule.you_leave_the_cart_alone_and') },
    ],
  },
  wOldSoldier: {
    title: $t('wilds.ROAD_EVENTS.wOldSoldier.an_old_soldier_offers_advice'), can: () => !!G.field && fieldParty().length > 0, make: () => ({ g: pick(fieldParty()).id }),
    text: c => `${$t('wilds.ROAD_EVENTS.wOldSoldier.an_old_soldier_is_sitting_by_the', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('wilds.ROAD_EVENTS.wOldSoldier.stop_and_let_him_teach_loses_the'), run: c => { const g = byId(c.g); aDay(); if (g) addProg(g, 'skl', 2); return $t('wilds.ROAD_EVENTS.wOldSoldier.the_lesson_takes_the_rest_of_the', { name: gn(c.g) }); } },
      { label: () => $t('wilds.ROAD_EVENTS.wOldSoldier.give_him_some_bread_and_march_on'), run: () => { fieldParty().forEach(g => evMor(g, 2)); return $t('wilds.ROAD_EVENTS.wOldSoldier.you_give_the_old_man_some_bread'); } },
    ],
  },
  wWedding: {
    title: $t('wilds.ROAD_EVENTS.wWedding.a_village_wedding'), can: () => !!G.field, make: () => ({}),
    text: () => $t('wilds.ROAD_EVENTS.wWedding.a_village_on_your_road_is'),
    opts: [
      { label: () => $t('wilds.ROAD_EVENTS.wWedding.stay_for_the_feast_loses_the'), run: () => { aDay(); fieldParty().forEach(g => { evMor(g, 10); g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.1); }); return $t('wilds.ROAD_EVENTS.wWedding.your_men_eat_drink_and_dance_for'); } },
      { label: () => $t('wilds.ROAD_EVENTS.wWedding.have_one_drink_and_march_on'), run: () => { fieldParty().forEach(g => evMor(g, 3)); return $t('wilds.ROAD_EVENTS.wWedding.your_men_have_one_cup_of_wine'); } },
    ],
  },
  wSpring: {
    title: $t('wilds.ROAD_EVENTS.wSpring.a_spring_of_clean_water'), can: () => !!G.field, make: () => ({}),
    text: () => $t('wilds.ROAD_EVENTS.wSpring.a_spring_of_cold_clean_water'),
    opts: [
      { label: () => $t('wilds.ROAD_EVENTS.wSpring.stop_to_drink_and_wash_less'), run: () => { fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue - 12, 0, 100); g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.08); }); return $t('wilds.ROAD_EVENTS.wSpring.your_men_stop_to_drink_wash_and'); } },
      { label: () => $t('wilds.ROAD_EVENTS.wSpring.march_on_without_stopping'), run: () => $t('wilds.ROAD_EVENTS.wSpring.you_take_a_quick_drink_and_march') },
    ],
  },
  wToll: {
    title: $t('wilds.ROAD_EVENTS.wToll.men_demand_a_toll_at_a_bridge'), can: () => !!G.field, make: () => ({ toll: 15 + 10 * wildTier(G.field.x, G.field.y), tier: wildTier(G.field.x, G.field.y) }),
    text: c => `${$t('wilds.ROAD_EVENTS.wToll.a_chain_has_been_stretched', { toll: c.toll })}`,
    opts: [
      { label: c => $t('wilds.ROAD_EVENTS.wToll.pay_the_toll_toll_denarii', { toll: c.toll }), ok: c => G.denarii >= c.toll, run: c => { G.denarii -= c.toll; return $t('wilds.ROAD_EVENTS.wToll.you_pay_the_toll_denarii_and', { toll: c.toll }); } },
      { label: () => $t('wilds.ROAD_EVENTS.wToll.refuse_and_threaten_them_they'), run: c => { if (chance(0.6)) { fieldParty().forEach(g => evMor(g, 4)); return $t('wilds.ROAD_EVENTS.wToll.the_four_men_look_at_your'); } return wildFight($t('wilds.ROAD_EVENTS.wToll.the_toll_men'), wildMen(c.tier, Math.max(2, wildCount(c.tier) - 2)), 'camp', 'ambush', { tier: c.tier }); } },
    ],
  },
};
addEvents(ROAD_EVENTS, { auto: true, wild: true });
// What stops the column on the road: one of eleven things, and never the same one twice running.
function roadEventId() {
  const open = {}, can = id => id in open ? open[id] : (open[id] = !!(EVENTS[id] && EVENTS[id].can()));      // (asked once each: who lies in wait is rolled as it is asked)
  const all = ['wAmbush', 'wAmbush', 'wTraveller', 'wFind', 'wFireside', 'wFireside'].concat(Object.keys(ROAD_EVENTS)).filter(can);
  const seen = G.field.roadSeen || (G.field.roadSeen = []), fresh = all.filter(id => !seen.includes(id));
  const id = pick(fresh.length ? fresh : all);
  seen.push(id); if (seen.length > 5) seen.shift();
  return id;
}

const TOWN_EVENTS = {
  wallName: {
    title: $t('wilds.TOWN_EVENTS.wallName.a_fighters_name_painted_on_a'), can: () => G.roster.some(g => g.wins >= 2), make: () => ({ g: pick(G.roster.filter(g => g.wins >= 2)).id }),
    text: c => `${$t('wilds.TOWN_EVENTS.wallName.somebody_has_painted_name_s_name', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.wallName.leave_it_there_fame_1_his_morale'), run: c => { evMor(byId(c.g), 8); G.fame += 1; return $t('wilds.TOWN_EVENTS.wallName.you_leave_it_there_name_is_proud', { name: gn(c.g) }); } },
      { label: () => $t('wilds.TOWN_EVENTS.wallName.pay_to_have_it_painted_bigger_15'), ok: () => G.denarii >= 15, run: c => { G.denarii -= 15; evMor(byId(c.g), 10); G.fame += 3; return $t('wilds.TOWN_EVENTS.wallName.you_pay_to_have_it_painted_even'); } },
      { label: () => $t('wilds.TOWN_EVENTS.wallName.have_it_cleaned_off_his_morale_5'), run: c => { evMor(byId(c.g), -5); return $t('wilds.TOWN_EVENTS.wallName.you_have_it_cleaned_off_he_is'); } },
    ],
  },
  gateDog: {
    title: $t('wilds.TOWN_EVENTS.gateDog.a_stray_dog_at_the_gate'), can: () => home().length > 0, make: () => ({}),
    text: () => $t('wilds.TOWN_EVENTS.gateDog.a_stray_dog_has_been_lying_at'),
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.gateDog.let_it_stay_morale_4'), run: () => { evAllMor(4); return $t('wilds.TOWN_EVENTS.gateDog.you_let_the_dog_stay_the_men'); } },
      { label: () => $t('wilds.TOWN_EVENTS.gateDog.drive_it_away_morale_3'), run: () => { evAllMor(-3); return $t('wilds.TOWN_EVENTS.gateDog.you_have_the_dog_driven_away_the'); } },
    ],
  },
  lostBet: {
    title: $t('wilds.TOWN_EVENTS.lostBet.two_fighters_quarrel_over_a'), can: () => home().length >= 2, make: () => { const h = home().slice(), a = h.splice(Math.floor(Math.random() * h.length), 1)[0], b = pick(h); return { a: a.id, b: b.id }; },
    text: c => `${$t('wilds.TOWN_EVENTS.lostBet.name_lost_eleven_denarii_to', { name: gn(c.a), name2: gn(c.b) })}`,
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.lostBet.pay_the_debt_yourself_11_denarii'), ok: () => G.denarii >= 11, run: c => { G.denarii -= 11; evMor(byId(c.a), 4); evMor(byId(c.b), 4); return $t('wilds.TOWN_EVENTS.lostBet.you_pay_the_eleven_denarii'); } },
      { label: () => $t('wilds.TOWN_EVENTS.lostBet.let_them_fight_it_out_with'), run: c => { const a = byId(c.a), b = byId(c.b), w = evPower(a) >= evPower(b) ? a : b, l = w === a ? b : a; addProg(w, 'skl', 1); addProg(l, 'skl', 1); evMor(w, 5); evMor(l, -4); return $t('wilds.TOWN_EVENTS.lostBet.name_wins_the_practice_fight', { name: w.name }); } },
      { label: () => $t('wilds.TOWN_EVENTS.lostBet.ban_dice_in_the_barracks_morale'), run: () => { evAllMor(-4); return $t('wilds.TOWN_EVENTS.lostBet.you_ban_dice_in_the_barracks_the'); } },
    ],
  },
  versifier: {
    title: $t('wilds.TOWN_EVENTS.versifier.a_poet_offers_to_praise_your'), can: () => G.roster.some(g => g.wins >= 3), make: () => ({ g: G.roster.slice().sort((a, b) => b.wins - a.wins)[0].id, cost: 40 + tier() * 30 }),
    text: c => `${$t('wilds.TOWN_EVENTS.versifier.a_greek_poet_offers_to_write_a', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('wilds.TOWN_EVENTS.versifier.pay_him_cost_denarii_fame_his', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; G.fame += 4 + tier() * 2; evMor(byId(c.g), 8); return $t('wilds.TOWN_EVENTS.versifier.he_recites_the_poem_in_the_town', { v: 4 + tier() * 2 }); } },
      { label: () => $t('wilds.TOWN_EVENTS.versifier.give_him_a_meal_and_send_him'), run: () => $t('wilds.TOWN_EVENTS.versifier.you_give_him_a_meal_and_send_him') },
    ],
  },
  ratCatcher: {
    title: $t('wilds.TOWN_EVENTS.ratCatcher.rats_are_eating_your_grain'), can: () => true, make: () => ({ cost: 20 + tier() * 10 }),
    text: c => $t('wilds.TOWN_EVENTS.ratCatcher.the_cook_has_found_that_rats_are', { cost: c.cost }),
    opts: [
      { label: c => $t('wilds.TOWN_EVENTS.ratCatcher.hire_the_rat_catcher_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('wilds.TOWN_EVENTS.ratCatcher.the_rat_catcher_and_his_dogs'); } },
      { label: () => $t('wilds.TOWN_EVENTS.ratCatcher.have_the_men_hunt_them_morale_2'), run: () => { home().forEach(g => { g.fatigue = clamp(g.fatigue + 8, 0, 100); }); evAllMor(2); return $t('wilds.TOWN_EVENTS.ratCatcher.the_men_make_a_game_of_hunting'); } },
      { label: () => $t('wilds.TOWN_EVENTS.ratCatcher.do_nothing_costs_v_denarii_in', { v: 15 + tier() * 15 }), run: () => { const n = 15 + tier() * 15; G.denarii -= Math.min(G.denarii, n); return $t('wilds.TOWN_EVENTS.ratCatcher.you_do_nothing_and_the_rats_eat', { n }); } },
    ],
  },
  boyRuns: {
    title: $t('wilds.TOWN_EVENTS.boyRuns.a_boy_keeps_coming_to_watch'), can: () => G.roster.some(g => g.wins > 0), make: () => ({ g: pick(G.roster.filter(g => g.wins > 0)).id }),
    text: c => `${$t('wilds.TOWN_EVENTS.boyRuns.the_bakers_son_who_is_about_ten', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.boyRuns.let_him_watch_in_the_mornings'), run: c => { evMor(byId(c.g), 6); G.fame += 1; return $t('wilds.TOWN_EVENTS.boyRuns.you_let_the_boy_watch_name', { name: gn(c.g) }); } },
      { label: () => $t('wilds.TOWN_EVENTS.boyRuns.send_him_home'), run: () => $t('wilds.TOWN_EVENTS.boyRuns.you_send_the_boy_home_he_will') },
    ],
  },
  physician: {
    title: $t('wilds.TOWN_EVENTS.physician.a_travelling_physician'), can: () => home().length > 0, make: () => ({ g: home().slice().sort((a, b) => (b.injury - a.injury) || (a.hp / maxHp(a) - b.hp / maxHp(b)))[0].id, cost: 50 + tier() * 30 }),
    text: c => `${$t('wilds.TOWN_EVENTS.physician.a_skilled_greek_physician_is', { cost: c.cost, name: gn(c.g) })}`,
    opts: [
      { label: c => $t('wilds.TOWN_EVENTS.physician.pay_him_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const g = byId(c.g); G.denarii -= c.cost; if (!g) return $t('wilds.TOWN_EVENTS.physician.the_man_he_came_to_see_is_gone'); if (g.injury > 0) { g.injury = Math.max(0, Math.ceil(g.injury / 2) - 1); return $t('wilds.TOWN_EVENTS.physician.the_physician_treats_the_injury', { name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' }); } g.hp = maxHp(g); g.fatigue = clamp(g.fatigue - 20, 0, 100); return $t('wilds.TOWN_EVENTS.physician.the_physician_finds_no_injury', { name: g.name }); } },
      { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), run: () => $t('wilds.TOWN_EVENTS.physician.you_refuse_and_the_physician') },
    ],
  },
  hotDay: {
    title: $t('wilds.TOWN_EVENTS.hotDay.the_hottest_day_of_the_year'), can: () => fit().length > 0, make: () => ({}),
    text: () => $t('wilds.TOWN_EVENTS.hotDay.it_is_the_hottest_day_of_the'),
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.hotDay.train_only_at_dawn_and_dusk_less'), run: () => { fit().forEach(g => { g.fatigue = clamp(g.fatigue - 8, 0, 100); evMor(g, 3); }); return $t('wilds.TOWN_EVENTS.hotDay.the_men_rest_in_the_shade'); } },
      { label: () => $t('wilds.TOWN_EVENTS.hotDay.train_as_usual_strength_practice'), run: () => { fit().forEach(g => { g.fatigue = clamp(g.fatigue + 12, 0, 100); addProg(g, 'str', 1); }); return $t('wilds.TOWN_EVENTS.hotDay.the_men_train_through_the_heat'); } },
    ],
  },
  taxMan: {
    title: $t('wilds.TOWN_EVENTS.taxMan.the_tax_collector_calls'), can: () => G.denarii >= 100, make: () => ({ tax: round5(G.denarii * 0.08), bribe: round5(G.denarii * 0.03) + 10 }),
    text: c => `${$t('wilds.TOWN_EVENTS.taxMan.a_tax_collector_from_the', { tax: c.tax })}`,
    opts: [
      { label: c => $t('wilds.TOWN_EVENTS.taxMan.pay_the_tax_tax_denarii', { tax: c.tax }), run: c => { G.denarii -= c.tax; favor('magistrate', 2); return $t('wilds.TOWN_EVENTS.taxMan.you_pay_the_tax_denarii', { tax: c.tax }); } },
      { label: c => $t('wilds.TOWN_EVENTS.taxMan.bribe_him_instead_bribe_denarii', { bribe: c.bribe }), ok: c => G.denarii >= c.bribe, run: c => { G.denarii -= c.bribe; if (chance(0.75)) return $t('wilds.TOWN_EVENTS.taxMan.he_takes_the_bribe_of_bribe', { bribe: c.bribe }); G.denarii -= Math.min(G.denarii, c.tax); favor('magistrate', -4); return $t('wilds.TOWN_EVENTS.taxMan.he_takes_your_bribe_of_bribe', { bribe: c.bribe, tax: c.tax }); } },
    ],
  },
  songbird: {
    title: $t('wilds.TOWN_EVENTS.songbird.children_are_singing_about_your'), can: () => G.tally.wins > 0 || G.roster.some(g => g.wins > 0), make: () => ({}),
    text: () => $t('wilds.TOWN_EVENTS.songbird.the_children_in_the_street_have'),
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.songbird.laugh_along_with_it_fame_2'), run: () => { G.fame += 2; return $t('wilds.TOWN_EVENTS.songbird.you_laugh_about_it_in_public_and'); } },
      { label: () => $t('wilds.TOWN_EVENTS.songbird.have_them_chased_away_fame_1'), run: () => { G.fame = Math.max(0, G.fame - 1); return $t('wilds.TOWN_EVENTS.songbird.you_have_the_children_chased'); } },
    ],
  },
  wineGift: {
    title: $t('wilds.TOWN_EVENTS.wineGift.a_patron_sends_you_wine'), can: () => home().length > 0, make: () => ({ p: pick(Object.keys(G.patrons)) }),
    text: c => $t('wilds.TOWN_EVENTS.wineGift.a_barrel_of_good_wine_has_been', { name: PATRONS[c.p].name }),
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.wineGift.give_it_to_the_men_morale_8_a'), run: () => { evAllMor(8); home().forEach(g => { g.fatigue = clamp(g.fatigue + 6, 0, 100); }); return $t('wilds.TOWN_EVENTS.wineGift.the_men_drink_the_wine_and_have'); } },
      { label: () => $t('wilds.TOWN_EVENTS.wineGift.send_a_better_gift_in_return_40'), ok: () => G.denarii >= 40, run: c => { G.denarii -= 40; favor(c.p, 5); return $t('wilds.TOWN_EVENTS.wineGift.you_send_a_finer_gift_back', { name: PATRONS[c.p].name }); } },
      { label: () => $t('wilds.TOWN_EVENTS.wineGift.sell_it_35_denarii'), run: () => { G.denarii += 35; return $t('wilds.TOWN_EVENTS.wineGift.you_sell_the_wine_for_35_denarii'); } },
    ],
  },
  sleepless: {
    title: $t('wilds.TOWN_EVENTS.sleepless.a_fighter_cannot_sleep'), can: () => home().some(g => g.wins > 0), make: () => ({ g: (home().filter(g => g.kills > 0)[0] || pick(home().filter(g => g.wins > 0))).id }),
    text: c => `${$t('wilds.TOWN_EVENTS.sleepless.name_has_not_been_sleeping_since', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.sleepless.sit_up_with_him_his_morale_10'), run: c => { evMor(byId(c.g), 10); return $t('wilds.TOWN_EVENTS.sleepless.you_sit_up_with_him_through_the'); } },
      { label: () => $t('wilds.TOWN_EVENTS.sleepless.pay_for_a_temple_offering_for'), ok: () => G.denarii >= 20, run: c => { G.denarii -= 20; evMor(byId(c.g), 14); favor('temple', 2); return $t('wilds.TOWN_EVENTS.sleepless.you_pay_for_an_offering_at_the'); } },
      { label: () => $t('wilds.TOWN_EVENTS.sleepless.work_him_to_exhaustion_strength'), run: c => { const g = byId(c.g); if (g) { g.fatigue = clamp(g.fatigue + 25, 0, 100); evMor(g, -4); addProg(g, 'str', 1); } return $t('wilds.TOWN_EVENTS.sleepless.you_train_him_until_he_is_too'); } },
    ],
  },
  rivalOffer: {
    title: $t('wilds.TOWN_EVENTS.rivalOffer.a_rival_offers_to_buy_a_fighter'), can: () => G.roster.length > 2 && G.roster.some(g => g.wins >= 3 && !g.away), make: () => { const g = pick(G.roster.filter(x => x.wins >= 3 && !x.away)), H = pick(G.houses); return { g: g.id, h: H.id, pay: round5(value(g) * 1.4) }; },
    text: c => `${$t('wilds.TOWN_EVENTS.rivalOffer.name_has_sent_a_man_with_an', { name: houseDef(c.h).name, pay: c.pay, name2: gn(c.g) })}`,
    opts: [
      { label: c => $t('wilds.TOWN_EVENTS.rivalOffer.sell_him_pay_denarii_morale_5', { pay: c.pay }), run: c => { const g = byId(c.g); if (!g) return $t('wilds.TOWN_EVENTS.rivalOffer.he_is_gone_already'); G.denarii += c.pay; G.roster = G.roster.filter(x => x !== g); evAllMor(-5); return $t('wilds.TOWN_EVENTS.rivalOffer.you_sell_name_for_pay_denarii', { name: g.name, pay: c.pay }); } },
      { label: () => $t('wilds.TOWN_EVENTS.rivalOffer.refuse_his_morale_12_feud_3'), run: c => { evMor(byId(c.g), 12); feud(houseOf(c.h), 3); return $t('wilds.TOWN_EVENTS.rivalOffer.you_refuse_to_sell_name_hears', { name: gn(c.g) }); } },
    ],
  },
  oldArmour: {
    title: $t('wilds.TOWN_EVENTS.oldArmour.an_old_chest_found_in_the_cellar'), can: () => true, make: () => ({}),
    text: () => $t('wilds.TOWN_EVENTS.oldArmour.while_clearing_the_cellar_your'),
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.oldArmour.open_it_armour_or_coin'), run: () => { if (chance(0.6)) { const it = makeItem(pick(SLOTS.filter(s => s !== 'weapon')), clamp(tier() + rint(1, 2), 1, 5)); G.armoury.push(it); return $t('wilds.TOWN_EVENTS.oldArmour.inside_is_a_well_kept_piece_of', { itemName: itemName(it) }); } const n = 30 + tier() * 30; G.denarii += n; return $t('wilds.TOWN_EVENTS.oldArmour.inside_are_n_denarii_in_old', { n }); } },
      { label: () => $t('wilds.TOWN_EVENTS.oldArmour.leave_it_shut_morale_2'), run: () => { evAllMor(2); return $t('wilds.TOWN_EVENTS.oldArmour.you_leave_the_chest_unopened_out'); } },
    ],
  },
  bathhouse: {
    title: $t('wilds.TOWN_EVENTS.bathhouse.rich_young_men_invite_a_fighter'), can: () => fit().length > 0, make: () => ({ g: pick(fit()).id }),
    text: c => `${$t('wilds.TOWN_EVENTS.bathhouse.some_of_the_towns_rich_young_men', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.bathhouse.let_him_go_fame_2_his_morale_6'), run: c => { const g = byId(c.g); G.fame += 2; if (g) { g.fatigue = clamp(g.fatigue - 10, 0, 100); evMor(g, 6); } return $t('wilds.TOWN_EVENTS.bathhouse.name_spends_the_afternoon_at_the', { name: gn(c.g) }); } },
      { label: () => $t('wilds.TOWN_EVENTS.bathhouse.keep_him_at_training_skill'), run: c => { addProg(byId(c.g), 'skl', 1); return $t('wilds.TOWN_EVENTS.bathhouse.you_keep_him_at_his_training_and'); } },
    ],
  },
  cookQuits: {
    title: $t('wilds.TOWN_EVENTS.cookQuits.the_cook_threatens_to_leave'), can: () => home().length > 0 && G.denarii >= 20, make: () => ({ cost: 20 + tier() * 15 }),
    text: c => $t('wilds.TOWN_EVENTS.cookQuits.your_cook_says_he_is_not_paid', { cost: c.cost }),
    opts: [
      { label: c => $t('wilds.TOWN_EVENTS.cookQuits.pay_him_more_cost_denarii_morale', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; evAllMor(3); return $t('wilds.TOWN_EVENTS.cookQuits.you_pay_him_more_and_he_stays'); } },
      { label: () => $t('wilds.TOWN_EVENTS.cookQuits.let_him_go_morale_8'), run: () => { evAllMor(-8); return $t('wilds.TOWN_EVENTS.cookQuits.you_let_him_go_and_the_men_have'); } },
    ],
  },
  omenBirds: {
    title: $t('wilds.TOWN_EVENTS.omenBirds.a_bad_omen_before_the_games'), can: () => daysToGames() <= 3 && fit().length > 0, make: () => ({}),
    text: () => $t('wilds.TOWN_EVENTS.omenBirds.twelve_crows_have_settled_on_the'),
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.omenBirds.pay_a_priest_to_explain_it_25'), ok: () => G.denarii >= 25, run: () => { G.denarii -= 25; evAllMor(8); return $t('wilds.TOWN_EVENTS.omenBirds.the_priest_watches_the_crows_for'); } },
      { label: () => $t('wilds.TOWN_EVENTS.omenBirds.tell_them_it_means_nothing_each'), run: () => { fit().forEach(g => evMor(g, chance(0.5) ? 3 : -5)); return $t('wilds.TOWN_EVENTS.omenBirds.you_tell_the_men_that_crows_are'); } },
    ],
  },
  apprentice: {
    title: $t('wilds.TOWN_EVENTS.apprentice.the_blacksmiths_apprentice_asks'), can: () => fit().length > 0, make: () => ({}),
    text: () => $t('wilds.TOWN_EVENTS.apprentice.the_blacksmiths_apprentice_has'),
    opts: [
      { label: () => $t('wilds.TOWN_EVENTS.apprentice.take_him_in_morale_3_agility'), run: () => { fit().forEach(g => { evMor(g, 3); addProg(g, 'agi', 1); }); favor('guild', -2); return $t('wilds.TOWN_EVENTS.apprentice.you_take_him_in_and_within_a'); } },
      { label: () => $t('wilds.TOWN_EVENTS.apprentice.send_him_back_and_speak_to_his'), run: () => { favor('guild', 2); return $t('wilds.TOWN_EVENTS.apprentice.you_send_the_boy_back_and_speak'); } },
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
const taleLead = () => fieldParty()[0] || G.roster.find(g => !g.away) || G.roster[0] || { name: $t('wilds.taleLead.name.your_man'), fatigue: 0, morale: 50, xp: 0 };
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
    g.name = $t('wilds.columnMan.statius'); g.origin = $t('wilds.columnMan.hispania'); g.look = Object.assign({}, COLUMN_LOOK);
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
  return (canFightNow() ? ` ${$t('wilds.columnOdds.statius_is_of_strength_power', { power: Math.round(power(columnFoe(id))), name: g.name, power2: Math.round(power(g)) })}` : '')
    + (t.tries ? $t('wilds.columnOdds.he_has_put_a_man_of_yours_down_v', { v: t.tries === 1 ? $t('wilds.ERRAND_EVENTS.wErrandFetch.once') : t.tries === 2 ? $t('wilds.columnOdds.twice') : t.tries + ' times' }) : '')
    + (G.roster.length < capacity() ? '' : ` <span class="dim">${$t('wilds.columnOdds.there_is_no_room_in_your_school')}</span>`);
}
function columnTrial(t, id) {
  const g = taleLead();
  wildFight($t('wilds.columnMan.statius'), [columnFoe(id)], 'rock', 'tale', { tier: taleTier(id), solo: g.id, trial: true, story: [$t('wilds.columnTrial.story.put_statius_on_his_back_at_the'), $t('wilds.columnTrial.story.was_put_on_his_back_by_statius')] });
  return $t('wilds.columnTrial.the_mason_brings_two_blunted', { name: g.name });
}
function columnWon(t, id, F) {
  const g = columnMan(id), by = G.roster.find(x => x.id === (F && F.solo)); delete t.man; t.end = 'oath';
  welcome(g); g.hp = maxHp(g); G.roster.push(g); G.fame += 2;
  addStory(g, $t('wilds.columnWon.stood_on_a_fallen_column_for', { v: by ? by.name : $t('wilds.columnWon.a_man_of_this_school') }));
  const sworn = !!by && makeBond(by, g, 'friend');
  return `${$t('wilds.columnWon.it_takes_a_long_time_then', { name: g.name, v: sworn ? $t('wilds.columnWon.he_will_stand_beside_name_before', { name: by.name }) : '' })}`;
}
function columnLost(t, id, F) {
  const by = G.roster.find(x => x.id === (F && F.solo)); t.tries = (t.tries || 0) + 1;
  return $t('wilds.columnLost.v_is_on_his_back_among_the', { v: by ? by.name : $t('wilds.taleLead.name.your_man') });
}

// THE MILLER COMES HOME (TALES.widower). A mermaid lives five years, and the miller who stayed with one at the hot
// spring did not know it. Two years to three after he stayed (WIDOW_WEEKS; the week is written down with his story as
// due) she is dead and he is on the bank, and his story says so (talesAge); the second one stands open from then.
const WIDOW_WEEKS = [104, 156];
const widowerDebt = id => 30 * taleTier(id);      // what he owes the charcoal burners
// Has the miller left his mill? (He went to the water and stayed there, and he has not been taken back since.)
const millerGone = () => ['stayed', 'widowed'].includes(taleEnd('miller')) && taleEnd('widower') !== 'taken';
// Where the second story stands: { step, end, done, ... }, or null while the miller is not on the bank yet.
const widowerTale = () => (taleEnd('miller') === 'widowed' ? wildMap().tales.widower || { step: 0 } : null);
// How it ends, and the telling of it (how: he asked her himself, the school gave its word for him, or he was taken
// away). She has him back if he has done enough about it himself; for one the school answers for, half as much will do.
function widowerEnds(t, id, how) {
  const good = t.good || 0, out = [];
  t.end = (how === 'asked' && good >= 2) || (how === 'pledged' && good >= 1) ? 'taken' : 'smith';
  if (t.end === 'taken') {
    out.push(how === 'pledged' ? $t('wilds.widowerEnds.you_tell_her_that_your_school') : $t('wilds.widowerEnds.he_does_not_make_a_speech_of_it'));
    out.push($t('wilds.widowerEnds.the_mill_is_mine_varia_says_it'));
    const n = taleCoin(id, 30); favor('guild', 2); if (how === 'asked') G.fame += 2;
    out.push(`${$t('wilds.widowerEnds.she_pays_you_n_denarii_for_your', { n, v: how === 'asked' ? ', fame +2' : '' })}`);
  } else {
    out.push(how === 'left' ? (t.step > 1 ? $t('wilds.widowerEnds.you_put_a_hand_on_his_shoulder') : $t('wilds.widowerEnds.gnaeus_looks_at_the_wheel_which'))
      : how === 'pledged' ? $t('wilds.widowerEnds.you_tell_her_that_your_school_2')
      : $t('wilds.widowerEnds.he_says_that_he_was_a_fool_that'));
    out.push($t('wilds.widowerEnds.you_take_him_on_to_the_town_the'));
  }
  if (t.debt !== 'comb') { const n = taleCoin(id, 34); out.push(`${$t('wilds.widowerEnds.before_you_go_gnaeus_gives_you', { n })}`); }
  return out.join(' ');
}
// What time does to a story that is over: called as each week begins (endDay, sim.js).
function talesAge() {
  const t = ((G.dynasty && G.dynasty.map && G.dynasty.map.tales) || {}).miller;
  if (!t || !t.done || t.end !== 'stayed') return;
  if (t.due === undefined) t.due = t.done + rint(WIDOW_WEEKS[0], WIDOW_WEEKS[1]);
  if (G.day < t.due) return;
  t.end = 'widowed';
  log($t('wilds.talesAge.carters_from_the_hills_say_that'), 'gold');
}

const TALES = {
  // ---- the mill, and the hot spring ----
  miller: { name: $t('wilds.TALES.miller.the_millers_wife'),
    lore: { stayed: { 'The mill': $t('wilds.TALES.miller.the_millers_wife_runs_the_mill'), 'The hot spring': $t('wilds.TALES.miller.the_miller_is_still_here_sitting') },
      dragged: { 'The mill': $t('wilds.TALES.miller.the_miller_is_home_again_he_will') }, home: { 'The mill': $t('wilds.TALES.miller.the_miller_is_home_again_and') },
      widowed: { 'The mill': $t('wilds.TALES.miller.the_millers_wife_runs_the_mill'), 'The hot spring': $t('wilds.TALES.miller.the_miller_sits_on_the_bank_now') } },      // (what "stayed" comes to in two years or three: talesAge)
    steps: [
      { mark: $t('wilds.LANDMARKS.the_mill'), who: $t('wilds.TALES.miller.the_millers_wife'), title: $t('wilds.TALES.miller.the_miller_is_missing'),
        text: () => `${$t('wilds.TALES.miller.a_woman_comes_out_of_the_mill')}`,
        opts: [
          { label: () => $t('wilds.TALES.miller.we_will_bring_him_home'), run: () => $t('wilds.TALES.miller.she_tells_you_the_way_to_the_hot') },
          { label: () => $t('wilds.TALES.miller.carry_her_sacks_in_first_then_go'), run: t => { t.kind = true; taleTire(6); return $t('wilds.TALES.miller.your_men_carry_the_sacks_in_for'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.miller.she_goes_back_to_her_work') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_hot_spring'), title: $t('wilds.TALES.miller.the_miller_at_the_hot_spring'),
        text: () => `${$t('wilds.TALES.miller.you_find_gnaeus_the_miller')}`,
        opts: [
          { label: () => $t('wilds.TALES.miller.drag_him_out_and_take_him_home'), run: t => { t.end = 'dragged'; taleTire(4); return $t('wilds.TALES.miller.it_takes_two_men_to_pull_him_out'); } },
          { label: () => $t('wilds.TALES.miller.speak_to_the_woman_in_the_water'), run: (t, id) => { t.end = 'stayed'; const n = taleCoin(id, 34); return `${$t('wilds.TALES.miller.she_comes_to_the_edge_of_the', { n, name: taleLead().name })}`; } },
          { label: () => $t('wilds.TALES.miller.give_him_his_wifes_message_word'), run: t => {
            if (chance(0.55)) { t.end = 'home'; return $t('wilds.TALES.miller.you_repeat_everything_varia_told'); }
            t.end = 'stayed'; return $t('wilds.TALES.miller.he_listens_to_all_of_it_and_nods'); } },
        ] },
      { mark: $t('wilds.LANDMARKS.the_mill'), title: $t('wilds.TALES.miller.back_at_the_mill'),
        text: t => t.end === 'stayed' ? $t('wilds.TALES.miller.you_tell_varia_that_her_husband')
          : t.end === 'dragged' ? $t('wilds.TALES.miller.you_put_gnaeus_down_in_his_own')
          : $t('wilds.TALES.miller.gnaeus_walks_into_his_own_yard'),
        opts: [
          { label: () => $t('wilds.TALES.miller.take_her_money'), go: 'end', run: (t, id) => { const n = taleCoin(id, t.end === 'stayed' ? 22 : 34) + (t.kind ? 15 : 0); if (t.kind) G.denarii += 15; return `${$t('wilds.TALES.miller.she_pays_you_n_denarii_out_of', { n, v: t.kind ? $t('wilds.TALES.miller.including_extra_for_carrying_the') : '' })}`; } },
          { label: () => $t('wilds.TALES.miller.ask_for_bread_instead_rest'), go: 'end', run: () => { taleTire(-15); taleCheer(5); return $t('wilds.TALES.miller.she_bakes_for_your_men_and_they'); } },
          { label: () => $t('wilds.TALES.miller.refuse_payment_fame_guild_favour'), go: 'end', run: t => { G.fame += t.kind ? 3 : 2; favor('guild', 2); return $t('wilds.TALES.miller.she_does_not_argue_but_she_tells', { v: t.kind ? 3 : 2 }); } },
        ] },
    ] },

  // ---- the beacon, and the wreck on the strand ----
  beacon: { name: $t('wilds.TALES.beacon.the_cold_beacon'),
    lore: { lit: { 'The beacon': $t('wilds.TALES.beacon.the_beacon_is_lit_every_night') }, dark: { 'The beacon': $t('wilds.TALES.beacon.the_beacon_is_dark_and_the'), 'A wreck on the strand': $t('wilds.TALES.beacon.a_second_ship_has_been_wrecked') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_beacon'), who: $t('wilds.TALES.beacon.the_beacon_keeper'), title: $t('wilds.TALES.beacon.the_beacon_is_out'),
        text: () => `${$t('wilds.TALES.beacon.the_fire_on_the_beacon_has_been')}`,
        opts: [
          { label: () => $t('wilds.TALES.beacon.we_will_get_his_oil_back'), run: () => $t('wilds.TALES.beacon.he_shows_you_the_path_down_to') },
          { label: () => $t('wilds.TALES.beacon.give_him_your_own_lamp_oil_30'), ok: () => G.denarii >= 30, go: 'end', run: t => { G.denarii -= 30; t.end = 'lit'; favor('guild', 3); return $t('wilds.TALES.beacon.you_give_him_your_own_lamp_oil'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.beacon.he_nods_as_if_he_expected') },
        ] },
      { mark: $t('wilds.LANDMARKS.a_wreck_on_the_strand'), danger: true, title: $t('wilds.TALES.beacon.the_wreckers'),
        text: (t, id, c) => `${$t('wilds.TALES.beacon.the_stolen_oil_jars_are_stacked', { skulls: skulls(taleTier(id)), sizeUp: sizeUp(c, () => { const tr = taleTier(id); return [questBoss(tr, $t('wilds.RELIC_QUESTS.the_wreckers_captain'))].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))); }) })}`,
        opts: [
          { label: () => $t('wilds.TALES.beacon.fight_them_for_the_oil'), ok: canFightNow, run: (t, id) => { const tr = taleTier(id); return wildFight($t('wilds.TALES.beacon.the_wreckers_on_the_strand'), [questBoss(tr, $t('wilds.RELIC_QUESTS.the_wreckers_captain'))].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))), 'rock', 'tale', { tier: tr, day: true }); },
            won: () => $t('wilds.TALES.beacon.the_wreckers_who_are_left_run') },
          { label: (t, id) => $t('wilds.TALES.beacon.buy_the_oil_back_v_denarii', { v: 25 * taleTier(id) }), ok: (t, id) => G.denarii >= 25 * taleTier(id), run: (t, id) => { G.denarii -= 25 * taleTier(id); t.bought = true; return $t('wilds.TALES.beacon.the_captain_sells_you_the'); } },
          { label: () => $t('wilds.TALES.beacon.take_a_bribe_to_leave_them_alone'), go: 'end', run: (t, id) => { t.end = 'dark'; const n = taleCoin(id, 40); favor('guild', -6); return `${$t('wilds.TALES.beacon.the_wreckers_pay_you_n_denarii', { n })}`; } },
        ] },
      { mark: $t('wilds.LANDMARKS.the_beacon'), title: $t('wilds.TALES.beacon.the_beacon_is_lit'),
        text: () => $t('wilds.TALES.beacon.mettius_fills_the_fire_pan'),
        opts: [
          { label: () => $t('wilds.TALES.beacon.ask_him_to_tell_the_guild_guild'), go: 'end', run: t => { t.end = 'lit'; favor('guild', 7); G.fame += 2; return $t('wilds.TALES.beacon.the_keeper_writes_in_his_log'); } },
          { label: () => $t('wilds.TALES.beacon.ask_the_keeper_for_payment_coin'), go: 'end', run: (t, id) => { t.end = 'lit'; const n = taleCoin(id, t.bought ? 38 : 28); return `${$t('wilds.TALES.beacon.he_has_saved_his_pay_since_there', { n })}`; } },
          { label: () => $t('wilds.TALES.beacon.rest_the_night_by_his_fire_rest'), go: 'end', run: t => { t.end = 'lit'; taleTire(-22); taleCheer(6); fieldParty().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.15); }); return $t('wilds.TALES.beacon.your_men_sleep_the_night_beside'); } },
        ] },
    ] },

  // ---- the great oak, and the sacred grove ----
  oak: { name: $t('wilds.TALES.oak.the_girl_and_the_oak'),
    lore: { stands: { 'The great oak': $t('wilds.TALES.oak.the_oak_still_stands_a_girl') }, felled: { 'The great oak': $t('wilds.TALES.oak.its_biggest_branch_was_cut_off') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_great_oak'), who: $t('wilds.TALES.oak.a_girl_chained_to_the_oak'), title: $t('wilds.TALES.oak.the_girl_and_the_oak'),
        text: () => `${$t('wilds.TALES.oak.a_girl_of_about_fifteen_has')}`,
        opts: [
          { label: () => $t('wilds.TALES.oak.go_to_the_sacred_grove_and_ask'), run: () => $t('wilds.TALES.oak.you_leave_the_girl_your_bread') },
          { label: () => $t('wilds.TALES.oak.help_the_woodcutters_remove_her'), go: 'end', run: (t, id) => { t.end = 'felled'; const n = taleCoin(id, 18); favor('temple', -5); favor('magistrate', 2); return `${$t('wilds.TALES.oak.one_of_your_men_holds_her_while', { n })}`; } },
          { label: () => $t('wilds.TALES.oak.leave_them_to_it'), go: 'wait', run: () => $t('wilds.TALES.oak.you_walk_on_the_girl_shouts') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_sacred_grove'), title: $t('wilds.TALES.oak.the_priestess_of_the_grove'),
        text: () => $t('wilds.TALES.oak.the_priestess_is_very_old_and'),
        opts: [
          { label: () => $t('wilds.TALES.oak.give_silver_40_denarii'), ok: () => G.denarii >= 40, run: t => { G.denarii -= 40; t.gift = true; return $t('wilds.TALES.oak.you_leave_the_silver_she_presses'); } },
          { label: () => $t('wilds.TALES.oak.leave_a_man_to_keep_watch_all'), run: t => { t.gift = true; const g = taleLead(); g.fatigue = clamp(g.fatigue + 25, 0, 100); evMor(g, 10); return `${$t('wilds.TALES.oak.name_stands_all_night_under_the', { name: g.name })}`; } },
          { label: () => $t('wilds.TALES.oak.take_the_document_and_give'), run: () => $t('wilds.TALES.oak.she_gives_you_the_document') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_great_oak'), title: $t('wilds.TALES.oak.the_document_and_the_saw'),
        text: t => $t('wilds.TALES.oak.the_girl_is_still_chained_to_the', { v: t.gift ? $t('wilds.TALES.oak.then_he_sees_the_priestesss') : $t('wilds.TALES.oak.he_says_his_own_document_is') }),
        opts: [
          { label: t => t.gift ? $t('wilds.TALES.oak.show_him_the_priestesss_mark') : $t('wilds.TALES.oak.insist_the_document_is_good_may'), go: 'end', run: t => {
            if (t.gift || chance(0.45)) { t.end = 'stands'; favor('temple', 6); G.fame += 3; return $t('wilds.TALES.oak.he_hands_the_document_back_the'); }
            t.end = 'felled'; favor('temple', -2); return $t('wilds.TALES.oak.he_will_not_accept_it_and_you'); } },
          { label: () => $t('wilds.TALES.oak.buy_his_document_from_him_60'), ok: () => G.denarii >= 60, go: 'end', run: t => { G.denarii -= 60; t.end = 'stands'; favor('temple', 4); G.fame += 2; return $t('wilds.TALES.oak.for_sixty_denarii_the_foreman'); } },
          { label: () => $t('wilds.TALES.oak.drive_them_off_by_force'), ok: canFightNow, go: 'end', run: () => wildFight($t('wilds.TALES.oak.woodmen_at_the_great_oak'), wildMen(1, 4), 'forest', 'tale', { tier: 1, day: true }),
            won: t => { t.end = 'stands'; favor('temple', 4); favor('magistrate', -4); return $t('wilds.TALES.oak.they_are_woodcutters_not'); } },
        ] },
    ] },

  // ---- the ferry, and the drowned temple ----
  ferry: { name: $t('wilds.TALES.ferry.the_bell_under_the_water'),
    lore: { silent: { 'The ferry': $t('wilds.TALES.ferry.the_ferry_crosses_at_any_hour'), 'The drowned temple': $t('wilds.TALES.ferry.the_bell_is_gone_the_old_priest') },
      noon: { 'The ferry': $t('wilds.TALES.ferry.the_ferry_runs_from_noon_once'), 'The drowned temple': $t('wilds.TALES.ferry.the_old_priest_rings_the_bell_at') },
      kept: { 'The ferry': $t('wilds.TALES.ferry.the_ferry_stops_at_dusk_while'), 'The drowned temple': $t('wilds.TALES.ferry.the_old_priest_rings_the_bell_at_2') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_ferry'), who: $t('wilds.TALES.ferry.the_ferryman'), title: $t('wilds.TALES.ferry.the_bell_under_the_water'),
        text: () => `${$t('wilds.TALES.ferry.the_ferryman_charax_will_only')}`,
        opts: [
          { label: () => $t('wilds.TALES.ferry.go_and_see_who_is_ringing_it'), run: () => $t('wilds.TALES.ferry.he_draws_you_a_map_of_the_safe') },
          { label: () => $t('wilds.TALES.ferry.ask_what_he_is_not_telling_you'), run: t => { t.knows = true; return $t('wilds.TALES.ferry.he_looks_at_the_water_for_a'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.ferry.he_shrugs_and_holds_out_his_hand') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_drowned_temple'), title: $t('wilds.TALES.ferry.the_man_who_rings_the_bell'),
        text: t => $t('wilds.TALES.ferry.the_temple_stands_in_black_marsh', { v: t.knows ? $t('wilds.TALES.ferry.or_that_men_have_drowned_because') : '' }),
        opts: [
          { label: () => $t('wilds.TALES.ferry.cut_the_bell_down_and_sell_it'), go: 'end', run: (t, id) => { t.end = 'silent'; const n = taleCoin(id, 26); favor('temple', -4); return `${$t('wilds.TALES.ferry.you_cut_the_bronze_out_of_the', { n })}`; } },
          { label: () => $t('wilds.TALES.ferry.ask_him_to_ring_it_at_noon'), go: 'end', run: t => { t.end = 'noon'; favor('temple', 5); G.fame += 2; return $t('wilds.TALES.ferry.he_thinks_about_it_for_a_long'); } },
          { label: () => $t('wilds.TALES.ferry.stay_for_his_evening_prayers'), go: 'end', run: t => { t.end = 'kept'; taleCheer(8); const g = taleLead(); g.xp = (g.xp || 0) + 3; return $t('wilds.TALES.ferry.the_prayers_are_long_and_in_a', { v: t.knows ? $t('wilds.TALES.ferry.starting_with_the_ferrymans') : '' }); } },
        ] },
    ] },

  // ---- the watchtower, and the burnt village ----
  watch: { name: $t('wilds.TALES.watch.one_man_on_a_two_man_watch'),
    lore: { back: { 'The watchtower': $t('wilds.TALES.watch.two_soldiers_keep_watch_here'), 'A burnt village': $t('wilds.TALES.watch.one_of_the_graves_here_has_a') },
      gone: { 'The watchtower': $t('wilds.TALES.watch.only_one_soldier_keeps_watch') }, oath: { 'The watchtower': $t('wilds.TALES.watch.only_one_soldier_keeps_watch_2'), 'A burnt village': $t('wilds.TALES.watch.one_of_the_graves_here_has_a') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_watchtower'), who: $t('wilds.TALES.watch.a_soldier_at_the_watchtower'), title: $t('wilds.TALES.watch.one_man_on_a_two_man_watch'),
        text: () => `${$t('wilds.TALES.watch.a_soldier_calls_down_from_the')}`,
        opts: [
          { label: () => $t('wilds.TALES.watch.we_will_find_him'), run: () => $t('wilds.TALES.watch.he_throws_down_a_wineskin_for') },
          { label: () => $t('wilds.TALES.watch.ask_what_he_will_give_you_for_it'), run: t => { t.paid = true; return $t('wilds.TALES.watch.he_has_not_been_paid_for_four'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.watch.he_does_not_answer_he_goes_back') },
        ] },
      { mark: $t('wilds.LANDMARKS.a_burnt_village'), title: $t('wilds.TALES.watch.why_rufio_left'),
        text: () => $t('wilds.TALES.watch.you_find_rufio_in_the_burnt'),
        opts: [
          { label: () => $t('wilds.TALES.watch.help_him_dig_then_take_him_back'), go: 'end', run: t => { t.end = 'back'; taleTire(10); taleCheer(4); favor('magistrate', t.paid ? 6 : 4); G.fame += 2; return $t('wilds.TALES.watch.with_your_men_helping_the_graves', { v: t.paid ? 6 : 4 }); } },
          { label: () => $t('wilds.TALES.watch.give_him_money_and_let_him_run'), ok: () => G.denarii >= 20, go: 'end', run: t => { G.denarii -= 20; t.end = 'gone'; taleCheer(6); favor('magistrate', -2); return $t('wilds.TALES.watch.he_finishes_the_last_grave_takes'); } },
          { label: () => $t('wilds.TALES.watch.offer_him_a_place_in_your_school'), ok: () => G.roster.length < capacity(), go: 'end', run: (t, id) => { t.end = 'oath'; const g = taleRecruit($t('wilds.TALES.watch.rufio'), taleBudget(22 + taleTier(id) * 3, 0), 'murmillo', $t('wilds.TALES.watch.a_soldier_who_left_his_post_to')); return `${$t('wilds.TALES.watch.he_thinks_it_over_leaning_on_his', { name: g.name })}`; } },
        ] },
    ] },

  // ---- the giant's table, and the ring of stones ----
  giant: { name: $t('wilds.TALES.giant.supper_on_the_giants_table'),
    lore: { fed: { "The giant's table": $t('wilds.TALES.giant.old_brica_leaves_a_supper_here') }, oath: { "The giant's table": $t('wilds.TALES.giant.old_brica_still_leaves_a_supper') }, taken: { "The giant's table": $t('wilds.TALES.giant.nobody_leaves_a_supper_here_any') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_giants_table'), who: $t('wilds.TALES.giant.an_old_woman_at_the_stones'), title: $t('wilds.TALES.giant.supper_on_the_giants_table'),
        text: () => `${$t('wilds.TALES.giant.an_old_woman_is_setting_out_a')}`,
        opts: [
          { label: () => $t('wilds.TALES.giant.keep_watch_tonight_tiring'), run: () => { taleTire(8); return $t('wilds.TALES.giant.just_before_dawn_a_huge_man'); } },
          { label: () => $t('wilds.TALES.giant.follow_the_tracks_by_daylight'), run: () => $t('wilds.TALES.giant.you_find_footprints_in_the_dew') },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.giant.she_shakes_her_head_at_you_and') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_ring_of_stones'), danger: true, title: $t('wilds.TALES.giant.the_giant'),
        text: () => `${$t('wilds.TALES.giant.the_man_is_sitting_against_the')}`,
        opts: [
          { label: () => $t('wilds.TALES.giant.tell_him_brica_sent_you_and'), go: 'end', run: t => { t.end = 'fed'; taleCheer(8); G.fame += 2; return $t('wilds.TALES.giant.you_tell_him_that_the_old_woman'); } },
          { label: () => $t('wilds.TALES.watch.offer_him_a_place_in_your_school'), ok: () => G.roster.length < capacity(), go: 'end', run: (t, id) => { t.end = 'oath'; const g = taleRecruit($t('wilds.TALES.giant.buccio_the_ox'), taleBudget(30 + taleTier(id) * 4, 6), 'murmillo', $t('wilds.TALES.giant.hid_for_twelve_years_at_the_ring')); if (!g.traits.includes('ironhide')) g.traits.push('ironhide'); g.hp = maxHp(g); return `${$t('wilds.TALES.giant.he_looks_at_his_hands_i_am_forty', { name: g.name })}`; } },
          { label: () => $t('wilds.TALES.giant.capture_him_for_the_reward_on'), ok: canFightNow, go: 'end', run: (t, id) => { const tr = taleTier(id); return wildFight($t('wilds.TALES.giant.buccio_the_ox'), [questBoss(tr, $t('wilds.TALES.giant.buccio_the_ox'), { cls: 'murmillo', boost: 6, traits: ['ironhide'] })], 'rock', 'tale', { tier: tr, day: true }); },
            won: (t, id, F) => { t.end = 'taken'; const n = taleCoin(id, 55); favor('magistrate', 3); taleCheer(-5); return `${$t('wilds.TALES.giant.v_n_denarii_for_the_runaway_v2', { v: F && F.slain ? $t('wilds.TALES.giant.he_fights_hard_and_he_will_not') : $t('wilds.TALES.giant.he_fights_hard_but_you_take_him'), n, v2: F && F.slain ? $t('wilds.TALES.giant.dead_or_not') : '' })}`; } },
        ] },
    ] },

  // ---- the unfinished columns, and the charcoal burners: a man worth going out for (see columnMan) ----
  column: { name: $t('wilds.TALES.column.the_one_who_stands'),
    lore: { oath: { 'The unfinished columns': $t('wilds.TALES.column.nobody_stands_on_the_fallen'), 'The charcoal burners': $t('wilds.TALES.column.old_carbo_asks_after_statius_and') },
      stands: { 'The unfinished columns': $t('wilds.TALES.column.statius_still_stands_on_the') },
      sold: { 'The unfinished columns': $t('wilds.TALES.column.nobody_stands_on_the_fallen_2'), 'The charcoal burners': $t('wilds.TALES.column.old_carbo_will_not_speak_to_you') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_unfinished_columns'), who: $t('wilds.TALES.column.a_man_standing_on_a_fallen'), title: $t('wilds.TALES.column.the_one_who_stands'),
        text: (t, id) => `${$t('wilds.TALES.column.a_man_is_standing_on_the_nearest', { columnOdds: columnOdds(t, id) })}`,
        opts: [
          { label: () => $t('wilds.TALES.column.send_name_against_him_alone', { name: taleLead().name }), ok: columnCan, go: 'end', run: columnTrial, won: columnWon, lost: columnLost },
          { label: () => $t('wilds.TALES.column.ask_the_mason_how_he_could_be'), run: () => `${$t('wilds.TALES.column.the_mason_puts_his_chisel_down')}` },
          { label: () => $t('wilds.TALES.column.leave_him_standing'), go: 'wait', run: () => $t('wilds.TALES.column.he_watches_you_go_down_the_road') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_charcoal_burners'), title: $t('wilds.TALES.column.the_man_who_taught_him'),
        text: () => `${$t('wilds.TALES.column.carbo_is_the_oldest_of_the')}`,
        opts: [
          { label: () => $t('wilds.TALES.column.have_him_show_your_men_all'), run: t => { t.edge = 2; taleTire(8); return $t('wilds.TALES.column.a_roller_went_over_his_left_knee'); } },
          { label: () => $t('wilds.TALES.column.hear_it_and_thank_him'), run: t => { t.edge = 1; return $t('wilds.TALES.column.a_roller_went_over_his_left_knee_2'); } },
          { label: () => $t('wilds.TALES.column.tell_him_to_keep_it_he_will_be'), run: t => { t.edge = 0; taleCheer(4); return $t('wilds.TALES.column.carbo_looks_at_you_for_a_while'); } },
        ] },
      { mark: $t('wilds.LANDMARKS.the_unfinished_columns'), title: $t('wilds.TALES.column.the_left_knee'),
        text: (t, id) => $t('wilds.TALES.column.statius_is_where_you_left_him_he', { v: t.edge ? $t('wilds.TALES.column.then_you_know_well_a_man_who') : $t('wilds.TALES.column.and_he_says_you_would_not_hear'), columnOdds: columnOdds(t, id) }),
        opts: [
          { label: () => $t('wilds.TALES.column.send_name_against_him_alone', { name: taleLead().name }), ok: columnCan, go: 'end', run: columnTrial, won: columnWon, lost: columnLost },
          { label: () => $t('wilds.TALES.column.leave_him_his_name_and_ask_him'), go: 'end', run: t => { t.end = 'stands'; fieldParty().forEach(g => { g.xp = (g.xp || 0) + 3; }); G.fame += 2; taleCheer(3); return $t('wilds.TALES.column.he_thinks_about_it_and_then_he'); } },
          { label: () => $t('wilds.TALES.column.sell_what_you_know_to_the'), ok: t => !!t.edge, go: 'end', run: (t, id) => { t.end = 'sold'; const n = taleCoin(id, 30); taleCheer(-4); return `${$t('wilds.TALES.column.the_quarrymen_have_lost_a_great', { n })}`; } },
        ] },
    ] },

  // ---- the wine press, and the bee garden ----
  vintner: { name: $t('wilds.TALES.vintner.drunken_bees'),
    lore: { supper: { 'The wine press': $t('wilds.TALES.vintner.the_wine_maker_and_the_beekeeper'), 'The bee garden': $t('wilds.TALES.vintner.the_beekeeper_sells_her_honey_to') }, quits: { 'The wine press': $t('wilds.TALES.vintner.the_wine_here_tastes_of_honey') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_wine_press'), who: $t('wilds.TALES.vintner.the_vintner'), title: $t('wilds.TALES.vintner.drunken_bees'),
        text: () => `${$t('wilds.TALES.vintner.the_wine_maker_sergius_shows_you')}`,
        opts: [
          { label: () => $t('wilds.TALES.vintner.take_his_demand_to_the_beekeeper'), run: () => $t('wilds.TALES.vintner.he_makes_you_repeat_the_message') },
          { label: () => $t('wilds.TALES.vintner.taste_his_grape_juice_first'), run: t => { t.tasted = true; taleCheer(2); return $t('wilds.TALES.vintner.it_is_the_best_in_the_province'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.vintner.he_goes_back_to_shouting_at_the') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_bee_garden'), title: $t('wilds.TALES.vintner.the_beekeepers_answer'),
        text: t => `${$t('wilds.TALES.vintner.albia_the_beekeeper_listens_to', { v: t.tasted ? $t('wilds.TALES.vintner.as_you_know_since_you_have') : '' })}`,
        opts: [
          { label: () => $t('wilds.TALES.vintner.take_her_whole_answer_back_to'), go: 'end', run: (t, id) => { t.end = 'supper'; const n = taleCoin(id, 16); taleCheer(5); return `${$t('wilds.TALES.vintner.sergius_hears_it_turns_red_and', { n })}`; } },
          { label: () => $t('wilds.TALES.vintner.rule_that_each_owes_the_other'), go: 'end', run: (t, id) => { t.end = 'quits'; const n = taleCoin(id, 20); favor('magistrate', 2); return `${$t('wilds.TALES.vintner.you_rule_that_the_two_debts', { n })}`; } },
          { label: () => $t('wilds.TALES.vintner.buy_wine_and_honey_from_both_30'), ok: () => G.denarii >= 30, go: 'end', run: t => { G.denarii -= 30; t.end = 'supper'; taleTire(-12); taleCheer(8); return $t('wilds.TALES.vintner.your_men_eat_honey_on_fresh'); } },
        ] },
    ] },

  // ---- the fishers' huts, and the bones of a whale ----
  whale: { name: $t('wilds.TALES.whale.the_jawbone'),
    lore: { back: { 'The bones of a whale': $t('wilds.TALES.whale.the_jawbone_is_back_in_its_place'), "The fishers' huts": $t('wilds.TALES.whale.the_fishing_boats_go_out_again') },
      carted: { 'The bones of a whale': $t('wilds.TALES.whale.every_bone_has_been_taken_away'), "The fishers' huts": $t('wilds.TALES.whale.half_the_boats_no_longer_go_out') },
      cast: { 'The bones of a whale': $t('wilds.TALES.whale.the_jawbone_is_back_in_its_place_2'), "The fishers' huts": $t('wilds.TALES.whale.the_fishing_boats_go_out_again') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_fishers_huts'), who: $t('wilds.TALES.whale.the_fishers'), title: $t('wilds.TALES.whale.the_boats_are_not_going_out'),
        text: () => `${$t('wilds.TALES.whale.it_is_perfect_fishing_weather')}`,
        opts: [
          { label: () => $t('wilds.TALES.whale.go_and_look_at_the_whale'), run: () => $t('wilds.TALES.whale.they_give_you_dried_fish_for_the') },
          { label: () => $t('wilds.TALES.whale.ask_why_the_whale_matters'), run: t => { t.asked = true; return $t('wilds.TALES.whale.she_says_the_whale_washed_up_in'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.whale.she_spits_on_the_ground_and') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_bones_of_a_whale'), title: $t('wilds.TALES.whale.the_man_who_took_the_jawbone'),
        text: t => `${$t('wilds.TALES.whale.a_cart_stands_among_the_whales', { v: t.asked ? $t('wilds.TALES.whale.a_storm_is_only_weather_it_has') : '' })}`,
        opts: [
          { label: () => $t('wilds.TALES.whale.put_the_jawbone_back_fame'), go: 'end', run: t => { t.end = 'back'; favor('magistrate', -3); taleCheer(4); G.fame += 2; return $t('wilds.TALES.whale.your_men_lift_the_jawbone_out_of'); } },
          { label: () => $t('wilds.TALES.whale.help_him_load_the_rest_coin'), go: 'end', run: (t, id) => { t.end = 'carted'; const n = taleCoin(id, 30); taleTire(8); return `${$t('wilds.TALES.whale.your_men_spend_the_day_loading', { n })}`; } },
          { label: () => $t('wilds.TALES.whale.offer_him_a_plaster_copy_instead'), go: 'end', run: (t, id) => {
            if (chance(clamp(0.35 + bestWits() * 0.03, 0.35, 0.9))) { t.end = 'cast'; const n = taleCoin(id, 18); G.fame += 2; return `${$t('wilds.TALES.whale.your_men_suggest_making_a', { n })}`; }
            t.end = 'back'; taleTire(6); return $t('wilds.TALES.whale.the_plaster_will_not_set_in_the'); } },
        ] },
    ] },

  // ---- the gallows, and the fort ----
  gallows: { name: $t('wilds.TALES.gallows.the_man_on_the_barrel'),
    lore: { freed: { 'The gallows': $t('wilds.TALES.gallows.the_gallows_is_empty_naso_the'), 'The fort': $t('wilds.TALES.gallows.the_fort_has_a_new_quartermaster') },
      cut: { 'The gallows': $t('wilds.TALES.gallows.a_cut_rope_hangs_here_the_clerk') }, hanged: { 'The gallows': $t('wilds.TALES.gallows.naso_the_clerk_was_hanged_here') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_gallows'), who: $t('wilds.TALES.gallows.a_man_with_a_rope_round_his_neck'), title: $t('wilds.TALES.gallows.the_man_on_the_barrel'),
        text: () => `${$t('wilds.TALES.gallows.a_man_is_standing_on_a_barrel')}`,
        opts: [
          { label: () => $t('wilds.TALES.gallows.go_to_the_fort_and_ask'), run: () => $t('wilds.TALES.gallows.he_thanks_you_as_well_as_he_can') },
          { label: () => $t('wilds.TALES.gallows.cut_him_down_and_let_him_run'), go: 'end', run: t => { t.end = 'cut'; favor('magistrate', -5); taleCheer(5); return $t('wilds.TALES.gallows.you_cut_the_rope_and_he_runs_off'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.gallows.he_watches_you_until_you_are_out') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_fort'), title: $t('wilds.TALES.gallows.the_quartermaster'),
        text: () => `${$t('wilds.TALES.gallows.the_quartermaster_of_the_fort_is')}`,
        opts: [
          { label: () => $t('wilds.TALES.gallows.accuse_him_in_front_of_the'), run: t => {
            if (chance(clamp(0.4 + G.fame / 2000, 0.4, 0.85))) { t.proof = true; return $t('wilds.TALES.gallows.the_centurion_does_not_like'); }
            t.proof = false; return $t('wilds.TALES.gallows.the_centurion_listens_and_then'); } },
          { label: () => $t('wilds.TALES.gallows.steal_the_account_book_tonight'), run: t => {
            if (chance(clamp(0.3 + bestWits() * 0.035, 0.3, 0.9))) { t.proof = true; return `${$t('wilds.TALES.gallows.name_climbs_in_by_the_latrine', { name: taleLead().name })}`; }
            t.proof = false; taleTire(10); return $t('wilds.TALES.gallows.the_window_is_too_narrow_your'); } },
          { label: () => $t('wilds.TALES.gallows.take_the_bribe_and_forget_the'), go: 'end', run: (t, id) => { t.end = 'hanged'; const n = taleCoin(id, 45); favor('magistrate', 2); taleCheer(-4); return `${$t('wilds.TALES.gallows.you_accept_the_contract_sulca', { n })}`; } },
        ] },
      { mark: $t('wilds.LANDMARKS.the_gallows'), title: $t('wilds.TALES.gallows.back_at_the_gallows'),
        text: t => t.proof ? $t('wilds.TALES.gallows.the_hangman_reads_the_order')
          : $t('wilds.TALES.gallows.the_hangman_reads_what_you_have'),
        opts: [
          { label: t => t.proof ? $t('wilds.TALES.gallows.take_the_familys_money_coin') : $t('wilds.TALES.gallows.bribe_the_hangman_with_the'), go: 'end', run: (t, id) => { t.end = 'freed'; const n = t.proof ? taleCoin(id, 30) : 0; return t.proof ? `${$t('wilds.TALES.gallows.they_give_you_n_denarii_in_small', { n })}` : $t('wilds.TALES.gallows.it_takes_all_the_family_has_the'); } },
          { label: t => t.proof ? $t('wilds.TALES.gallows.take_nothing_fame_temple_favour') : $t('wilds.TALES.gallows.bribe_the_hangman_yourself_25'), go: 'end', run: t => { t.end = 'freed'; if (!t.proof) G.denarii -= Math.min(G.denarii > 0 ? G.denarii : 0, 25); G.fame += 3; favor('temple', 2); return $t('wilds.TALES.gallows.v_naso_goes_free_and_the_story', { v: t.proof ? $t('wilds.TALES.gallows.you_let_the_family_keep_their') : $t('wilds.TALES.gallows.you_pay_the_hangman_twenty_five') }); } },
          { label: () => $t('wilds.TALES.gallows.take_naso_into_your_school'), ok: () => G.roster.length < capacity(), go: 'end', run: (t, id) => { t.end = 'freed'; const g = taleRecruit($t('wilds.TALES.gallows.naso'), taleBudget(18 + taleTier(id) * 2, -3), null, $t('wilds.TALES.gallows.a_pay_clerk_taken_down_off_the')); g.morale = 85; return `${$t('wilds.TALES.gallows.naso_goes_free_but_he_cannot_go', { name: g.name })}`; } },
        ] },
    ] },

  // ---- the lime kiln, and the great quarry ----
  kiln: { name: $t('wilds.TALES.kiln.the_fire_that_must_not_go_out'),
    lore: { round: { 'The great quarry': $t('wilds.TALES.kiln.there_is_a_face_in_the_rock_here'), 'The lime kiln': $t('wilds.TALES.kiln.the_kiln_fire_has_burned_for') },
      broken: { 'The great quarry': $t('wilds.TALES.kiln.the_face_in_the_rock_has_been'), 'The lime kiln': $t('wilds.TALES.kiln.the_kiln_fire_has_burned_for_2') },
      out: { 'The lime kiln': $t('wilds.TALES.kiln.the_kiln_fire_has_gone_out_they'), 'The great quarry': $t('wilds.TALES.kiln.there_is_a_face_in_the_rock_here_2') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_lime_kiln'), who: $t('wilds.TALES.kiln.the_lime_burner'), title: $t('wilds.TALES.kiln.the_fire_that_must_not_go_out'),
        text: () => `${$t('wilds.TALES.kiln.the_lime_burner_fuscus_is')}`,
        opts: [
          { label: () => $t('wilds.TALES.kiln.go_and_ask_at_the_quarry'), run: () => $t('wilds.TALES.kiln.he_nods_his_thanks_without') },
          { label: () => $t('wilds.TALES.kiln.leave_two_men_to_help_him_and_go'), run: t => { t.help = true; taleTire(5); return $t('wilds.TALES.kiln.he_is_not_sure_he_trusts_your'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.kiln.he_throws_another_rail_on_the') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_great_quarry'), title: $t('wilds.TALES.kiln.the_face_in_the_rock'),
        text: () => `${$t('wilds.TALES.kiln.nobody_is_working_at_the_quarry')}`,
        opts: [
          { label: () => $t('wilds.TALES.kiln.tell_them_to_cut_round_the_face'), go: 'end', run: t => { t.end = 'round'; favor('temple', 5); G.fame += 2; return $t('wilds.TALES.kiln.blaesus_complains_that_it_wastes'); } },
          { label: t => t.help ? $t('wilds.TALES.kiln.have_your_men_carry_stone_to_the') : $t('wilds.TALES.kiln.have_your_men_carry_stone_to_the_2'), go: 'end', run: (t, id) => { t.end = t.help ? 'round' : 'out'; taleTire(14); const n = taleCoin(id, 26); return t.help ? `${$t('wilds.TALES.kiln.your_men_carry_loose_stone_on', { n })}` : `${$t('wilds.TALES.kiln.your_men_carry_loose_stone_on_2', { n })}`; } },
          { label: () => $t('wilds.TALES.kiln.split_the_face_yourself_coin'), go: 'end', run: (t, id) => { t.end = 'broken'; const n = taleCoin(id, 38); favor('temple', -5); taleCheer(-3); return `${$t('wilds.TALES.kiln.blaesus_pays_you_n_denarii_to_be', { n })}`; } },
        ] },
    ] },

  // ---- the huts on stilts, and the bog oak ----
  bog: { name: $t('wilds.TALES.bog.the_bog_man'),
    lore: { buried: { 'The bog oak': $t('wilds.TALES.bog.the_man_from_the_bog_is_buried') }, torc: { 'The bog oak': $t('wilds.TALES.bog.the_peat_here_has_been_dug_up') },
      kept: { 'The bog oak': $t('wilds.TALES.bog.the_man_from_the_bog_still_lies'), 'The huts on stilts': $t('wilds.TALES.bog.the_children_here_are_not_afraid') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_huts_on_stilts'), who: $t('wilds.TALES.bog.the_marsh_people'), title: $t('wilds.TALES.bog.the_bog_man'),
        text: () => `${$t('wilds.TALES.bog.the_marsh_people_do_not_like')}`,
        opts: [
          { label: () => $t('wilds.TALES.bog.go_to_the_bog_oak'), run: () => $t('wilds.TALES.bog.she_gives_you_a_bundle_of_reeds') },
          { label: () => $t('wilds.TALES.bog.ask_the_child_about_him'), run: t => { t.child = true; return $t('wilds.TALES.bog.uisca_looks_you_over_and_decides'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.bog.she_goes_back_in_her_boat') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_bog_oak'), title: $t('wilds.TALES.bog.the_man_in_the_bog'),
        text: t => $t('wilds.TALES.bog.under_the_roots_of_the_black_oak', { v: t.child ? $t('wilds.TALES.bog.and_has_combed_his_hair') : '' }),
        opts: [
          { label: () => $t('wilds.TALES.bog.bury_him_properly_temple_favour'), go: 'end', run: t => { t.end = 'buried'; taleTire(6); favor('temple', 4); G.fame += 2; return $t('wilds.TALES.bog.you_bury_him_on_dry_ground_near'); } },
          { label: () => $t('wilds.TALES.bog.take_the_gold_ring_coin_morale_6'), go: 'end', run: (t, id) => { t.end = 'torc'; const n = taleCoin(id, 60); taleCheer(-6); favor('temple', -3); return `${$t('wilds.TALES.bog.the_ring_will_not_come_off_over', { n })}`; } },
          { label: () => $t('wilds.TALES.bog.leave_him_and_tell_the_village'), go: 'end', run: t => { t.end = 'kept'; taleCheer(5); const g = taleLead(); g.xp = (g.xp || 0) + 2; return `${$t('wilds.TALES.bog.you_cover_him_with_peat_again', { name: g.name })}`; } },
        ] },
    ] },

  // ---- the old arena, and the old arch ----
  sweeper: { name: $t('wilds.TALES.sweeper.the_last_games'),
    lore: { held: { 'The old arena': $t('wilds.TALES.sweeper.old_hirpus_still_sweeps_it_every') }, quiet: { 'The old arena': $t('wilds.TALES.sweeper.nobody_sweeps_it_any_more_grass') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_old_arena'), who: $t('wilds.TALES.sweeper.an_old_man_with_a_broom'), title: $t('wilds.TALES.sweeper.the_man_who_sweeps_the_sand'),
        text: () => `${$t('wilds.TALES.sweeper.an_old_man_is_sweeping_the_sand')}`,
        opts: [
          { label: () => $t('wilds.TALES.sweeper.go_and_dig_at_the_old_arch'), run: () => $t('wilds.TALES.sweeper.he_tells_you_exactly_where_under') },
          { label: () => $t('wilds.TALES.sweeper.ask_who_was_winning_the_last'), run: t => { t.asked = true; return $t('wilds.TALES.sweeper.a_thracian_called_sagaris_was'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.sweeper.he_goes_back_to_his_sweeping') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_old_arch'), title: $t('wilds.TALES.sweeper.under_the_old_arch'),
        text: () => $t('wilds.TALES.sweeper.three_feet_down_you_find_an_old'),
        opts: [
          { label: () => $t('wilds.TALES.sweeper.take_him_the_palm_and_the_purse'), run: t => { t.purse = 'his'; return $t('wilds.TALES.sweeper.you_put_everything_back_in_the'); } },
          { label: () => $t('wilds.TALES.sweeper.take_him_the_palm_and_keep_the'), run: (t, id) => { t.purse = 'yours'; const n = taleCoin(id, 40); return `${$t('wilds.TALES.sweeper.you_keep_the_purse_n_denarii_in', { n })}`; } },
          { label: () => $t('wilds.TALES.sweeper.keep_both_and_go_home_coin'), go: 'end', run: (t, id) => { t.end = 'quiet'; const n = taleCoin(id, 55); taleCheer(-3); return `${$t('wilds.TALES.sweeper.you_keep_the_purse_and_sell_the', { n })}`; } },
        ] },
      { mark: $t('wilds.LANDMARKS.the_old_arena'), title: $t('wilds.TALES.sweeper.the_last_fight'),
        text: t => $t('wilds.TALES.sweeper.hirpus_takes_the_palm_in_both', { v: t.asked ? $t('wilds.TALES.sweeper.one_standing_in_for_sagaris_and') : '' }),
        opts: [
          { label: () => $t('wilds.TALES.sweeper.two_men_fight_it_properly_with'), go: 'end', run: t => { t.end = 'held'; const men = fieldParty().slice(0, 2); men.forEach(g => { g.xp = (g.xp || 0) + 4; g.fatigue = clamp(g.fatigue + 18, 0, 100); }); G.fame += 3; return $t('wilds.TALES.sweeper.v_fight_as_if_the_stands_were', { v: men.length > 1 ? `${$t('wilds.TALES.sweeper.name_and_name2', { name: men[0].name, name2: men[1].name })}` : $t('wilds.TALES.sweeper.your_men') }); } },
          { label: () => $t('wilds.TALES.sweeper.give_him_a_full_show_with_every'), go: 'end', run: t => { t.end = 'held'; taleCheer(9); taleTire(8); G.fame += 2; return $t('wilds.TALES.sweeper.your_men_put_on_a_whole_day_of'); } },
          { label: t => t.purse === 'his' ? $t('wilds.TALES.sweeper.one_fight_and_he_keeps_the_purse') : $t('wilds.TALES.sweeper.one_fight_and_give_him_30'), go: 'end', run: t => { t.end = 'held'; if (t.purse !== 'his') G.denarii -= Math.min(Math.max(0, G.denarii), 30); favor('magistrate', 3); G.fame += 4; return $t('wilds.TALES.sweeper.the_fight_is_fought_and_judged', { v: t.purse === 'his' ? $t('wilds.TALES.sweeper.he_will_not_take_the_purse_for') : $t('wilds.TALES.sweeper.you_leave_him_thirty_denarii_to') }); } },
        ] },
    ] },

  // ---- the shepherds' fold, and the wolf stone ----
  whitewolf: { name: $t('wilds.TALES.whitewolf.the_wolf_that_lies_down_with_the'),
    lore: { dog: { "The shepherds' fold": $t('wilds.TALES.whitewolf.an_old_white_dog_guards_the'), 'The wolf stone': $t('wilds.TALES.whitewolf.old_mato_the_shepherd_is_buried') },
      left: { 'The wolf stone': $t('wilds.TALES.whitewolf.an_old_white_dog_lies_here_on') }, killed: { 'The wolf stone': $t('wilds.TALES.whitewolf.a_shepherd_is_buried_here_his') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_shepherds_fold'), who: $t('wilds.TALES.whitewolf.the_shepherds'), title: $t('wilds.TALES.whitewolf.the_wolf_that_lies_down_with_the'),
        text: () => $t('wilds.TALES.whitewolf.the_shepherds_have_all_gathered'),
        opts: [
          { label: () => $t('wilds.TALES.whitewolf.go_up_to_the_wolf_stone'), run: () => $t('wilds.TALES.whitewolf.they_give_you_a_cheese_for_the') },
          { label: () => $t('wilds.TALES.whitewolf.wait_in_the_fold_tonight_and'), run: t => { t.seen = true; taleTire(6); return $t('wilds.TALES.whitewolf.it_comes_when_the_moon_rises_a'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.whitewolf.they_look_at_one_another_they') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_wolf_stone'), danger: true, title: $t('wilds.TALES.whitewolf.at_the_wolf_stone'),
        text: t => $t('wilds.TALES.whitewolf.the_animal_is_lying_at_the_foot', { v: t.seen ? $t('wilds.TALES.whitewolf.as_you_had_begun_to_suspect') : '' }),
        opts: [
          { label: () => $t('wilds.TALES.whitewolf.take_the_dog_back_to_the'), go: 'end', run: (t, id) => { t.end = 'dog'; const n = taleCoin(id, 20); taleCheer(6); return `${$t('wilds.TALES.whitewolf.the_dog_comes_with_you_once_he', { n })}`; } },
          { label: () => $t('wilds.TALES.whitewolf.leave_the_dog_at_the_grave_and'), go: 'end', run: t => { t.end = 'left'; favor('temple', 3); G.fame += 2; return $t('wilds.TALES.whitewolf.you_leave_the_dog_some_bread_and'); } },
          { label: () => $t('wilds.TALES.whitewolf.kill_it_anyway_as_they_asked'), ok: canFightNow, go: 'end', run: (t, id) => { const tr = Math.min(3, taleTier(id)); return wildFight($t('wilds.TALES.whitewolf.the_white_dog_of_the_wolf_stone'), [questBeast('wolf', tr, $t('wilds.TALES.whitewolf.the_white_dog'), 1.5)], 'rock', 'tale', { tier: tr, day: true }); },
            won: (t, id) => { t.end = 'killed'; const n = taleCoin(id, 32); taleCheer(-6); return `${$t('wilds.TALES.whitewolf.the_dog_would_not_leave_the', { n })}`; } },
        ] },
    ] },

  // ---- the broken aqueduct, and the great waterfall ----
  surveyor: { name: $t('wilds.TALES.surveyor.the_surveyors_mark'),
    lore: { found: { 'The broken aqueduct': $t('wilds.TALES.surveyor.it_is_marked_out_for_repair_the'), 'The great waterfall': $t('wilds.TALES.surveyor.behind_the_waterfall_is_a_mark') },
      guessed: { 'The broken aqueduct': $t('wilds.TALES.surveyor.it_is_marked_out_for_repair_from') }, shared: { 'The great waterfall': $t('wilds.TALES.surveyor.smugglers_use_the_cave_behind') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_broken_aqueduct'), who: $t('wilds.TALES.surveyor.a_man_with_a_levelling_staff'), title: $t('wilds.TALES.surveyor.the_surveyors_mark'),
        text: () => `${$t('wilds.TALES.surveyor.a_thin_man_is_walking_along_the')}`,
        opts: [
          { label: () => $t('wilds.TALES.surveyor.go_and_read_it_for_him'), run: () => $t('wilds.TALES.surveyor.he_writes_down_what_the_mark') },
          { label: () => $t('wilds.TALES.surveyor.ask_what_your_school_gains_more'), run: t => { t.paid = true; return $t('wilds.TALES.surveyor.he_had_not_thought_about_that'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.surveyor.he_has_gone_back_to_his_numbers') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_great_waterfall'), danger: true, title: $t('wilds.TALES.surveyor.behind_the_waterfall'),
        text: (t, id, c) => `${$t('wilds.TALES.surveyor.behind_the_waterfall_there_is_a', { skulls: skulls(taleTier(id)), sizeUp: sizeUp(c, () => { const tr = taleTier(id); return [questBoss(tr, $t('wilds.TALES.surveyor.the_smugglers_captain'))].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))); }) })}`,
        opts: [
          { label: () => $t('wilds.TALES.surveyor.fight_the_smugglers_coin_guild'), ok: canFightNow, go: 'end', run: (t, id) => { const tr = taleTier(id); return wildFight($t('wilds.TALES.surveyor.smugglers_behind_the_fall'), [questBoss(tr, $t('wilds.TALES.surveyor.the_smugglers_captain'))].concat(wildMen(tr, Math.max(1, wildCount(tr) - 2))), 'rock', 'tale', { tier: tr, day: true }); },
            won: (t, id) => { t.end = 'found'; const n = taleCoin(id, 40); favor('guild', t.paid ? 8 : 6); favor('magistrate', 3); return `${$t('wilds.TALES.surveyor.with_the_smugglers_beaten_you', { n, v: t.paid ? 8 : 6 })}`; } },
          { label: () => $t('wilds.TALES.surveyor.pay_the_smugglers_to_let_you'), ok: () => G.denarii >= 40, go: 'end', run: t => { G.denarii -= 40; t.end = 'found'; favor('guild', t.paid ? 7 : 5); G.fame += 1; return $t('wilds.TALES.surveyor.the_smugglers_think_it_very', { v: t.paid ? 7 : 5 }); } },
          { label: () => $t('wilds.TALES.surveyor.go_back_and_give_him_a_guess_may'), go: 'end', run: (t, id) => {
            if (chance(clamp(0.3 + bestWits() * 0.03, 0.3, 0.8))) { t.end = 'guessed'; favor('guild', 3); return $t('wilds.TALES.surveyor.your_cleverest_man_measures_the'); }
            t.end = 'shared'; favor('guild', -2); return $t('wilds.TALES.surveyor.he_can_tell_at_once_that_the'); } },
        ] },
    ] },

  // ---- the villa, and the salt pans ----
  cook: { name: $t('wilds.TALES.cook.the_ladys_cook'),
    lore: { free: { 'A villa in its garden': $t('wilds.TALES.cook.the_lady_has_a_new_cook_and_buys'), 'The salt pans': $t('wilds.TALES.cook.syrus_a_free_man_now_makes_the') },
      taken: { 'A villa in its garden': $t('wilds.TALES.cook.syrus_the_cook_was_brought_back') }, jar: { 'The salt pans': $t('wilds.TALES.cook.syrus_the_runaway_cook_makes') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.a_villa_in_its_garden'), who: $t('wilds.TALES.cook.the_lady_of_the_villa'), title: $t('wilds.TALES.cook.the_ladys_cook'),
        text: () => `${$t('wilds.TALES.cook.the_lady_of_the_villa_domitia')}`,
        opts: [
          { label: () => $t('wilds.TALES.cook.go_to_the_salt_pans'), run: () => $t('wilds.TALES.cook.she_has_your_men_given_a_meal') },
          { label: () => $t('wilds.TALES.cook.ask_why_he_left'), run: t => { t.asked = true; return $t('wilds.TALES.cook.i_cannot_imagine_she_says_but'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.cook.she_has_already_turned_back_to') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_salt_pans'), title: $t('wilds.TALES.cook.the_cook_at_the_salt_pans'),
        text: t => `${$t('wilds.TALES.cook.he_is_easy_to_find_a_row_of_vats', { v: t.asked ? $t('wilds.TALES.cook.and_she_knows_that') : '' })}`,
        opts: [
          { label: () => $t('wilds.TALES.cook.take_his_terms_to_the_lady_coin'), go: 'end', run: (t, id) => { t.end = 'free'; const n = taleCoin(id, 24); favor('guild', 3); return `${$t('wilds.TALES.cook.it_takes_her_a_day_to_agree_but', { n })}`; } },
          { label: () => $t('wilds.TALES.cook.take_him_back_by_force_more_coin'), go: 'end', run: (t, id) => { t.end = 'taken'; const n = taleCoin(id, 34); favor('magistrate', -2); taleCheer(-3); return `${$t('wilds.TALES.cook.he_does_not_resist_he_packs_his', { n })}`; } },
          { label: () => $t('wilds.TALES.cook.buy_her_a_jar_and_say_you_could'), ok: () => G.denarii >= 25, go: 'end', run: (t, id) => { G.denarii -= 25; t.end = 'jar'; const n = taleCoin(id, 26); taleCheer(4); return `${$t('wilds.TALES.cook.you_buy_a_jar_of_his_sauce_and', { n })}`; } },
        ] },
    ] },
  // ---- the silver mine, and the smugglers' cove ----
  // A man condemned to the mines has got out of them. He was a gladiator once, before he killed a man in a wineshop,
  // and he has gone where a man with nothing goes: to the boats that put in under the cliffs and pay no harbour dues.
  runaway: { name: $t('wilds.TALES.runaway.the_runaway'),
    lore: { chained: { 'The silver mine': $t('wilds.TALES.runaway.draco_is_back_in_the_gallery_he'), "The smugglers' cove": $t('wilds.TALES.runaway.the_smugglers_remember_who_took') },
      sailed: { "The smugglers' cove": $t('wilds.TALES.runaway.the_smugglers_had_word_of_draco'), 'The silver mine': $t('wilds.TALES.runaway.bassus_has_written_draco_down_as') },
      sworn: { 'The silver mine': $t('wilds.TALES.runaway.bassus_keeps_a_page_in_his') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_silver_mine'), who: $t('wilds.TALES.runaway.bassus_the_overseer'), title: $t('wilds.TALES.runaway.a_man_missing_from_the_shafts'),
        text: () => $t('wilds.TALES.runaway.the_overseer_of_the_mine_a_heavy'),
        opts: [
          { label: () => $t('wilds.TALES.runaway.we_will_bring_him_back'), run: () => $t('wilds.TALES.runaway.bassus_tells_you_which_way_the') },
          { label: () => $t('wilds.TALES.runaway.go_down_the_shaft_with_him_first'), run: t => { t.seen = true; taleTire(4); taleCheer(3); return $t('wilds.TALES.runaway.bassus_takes_you_down_as_far_as'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.runaway.bassus_spits_on_the_spoil_heap') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_smugglers_cove'), title: $t('wilds.TALES.runaway.the_runaway_at_the_cove'),
        text: t => $t('wilds.TALES.runaway.draco_is_there_as_bassus_said_he', { v: t.seen ? $t('wilds.TALES.runaway.he_knows_your_men_they_were_down') : '' }),
        opts: [
          { label: () => $t('wilds.TALES.runaway.bind_him_and_take_him_back'), run: t => { t.end = 'chained'; taleTire(6); return $t('wilds.TALES.runaway.he_fights_and_it_takes_four_of'); } },
          { label: () => $t('wilds.TALES.runaway.pay_his_passage_30_denarii'), ok: () => G.denarii >= 30, go: 'end', run: t => { G.denarii -= 30; t.end = 'sailed'; G.fame += 1; taleCheer(4); return $t('wilds.TALES.runaway.the_smugglers_master_counts_the'); } },
          { label: () => $t('wilds.TALES.watch.offer_him_a_place_in_your_school'), ok: () => G.roster.length < capacity(), run: (t, id) => { t.end = 'sworn'; const g = taleRecruit($t('wilds.TALES.runaway.draco'), taleBudget(26 + taleTier(id) * 4, 2), 'murmillo', $t('wilds.TALES.runaway.a_gladiator_sent_to_the_mines')); return $t('wilds.TALES.runaway.name_laughs_at_that_the_first', { name: g.name }); } },
        ] },
      { mark: $t('wilds.LANDMARKS.the_silver_mine'), title: $t('wilds.TALES.runaway.back_at_the_mine'),
        text: t => t.end === 'sworn' ? $t('wilds.TALES.runaway.bassus_has_heard_already_the')
          : $t('wilds.TALES.runaway.bassus_has_draco_put_back_in_the'),
        opts: [
          { label: t => t.end === 'sworn' ? $t('wilds.TALES.runaway.buy_out_his_sentence_40_denarii') : $t('wilds.TALES.runaway.take_the_bounty'), ok: t => t.end !== 'sworn' || G.denarii >= 40, go: 'end', run: (t, id) => {
            if (t.end === 'sworn') { G.denarii -= 40; favor('magistrate', 2); return $t('wilds.TALES.runaway.bassus_counts_it_writes_draco'); }
            const n = taleCoin(id, 40); return $t('wilds.TALES.runaway.bassus_pays_you_n_denarii_out_of', { n }); } },
          { label: t => t.end === 'sworn' ? $t('wilds.TALES.runaway.let_the_magistrate_decide_it') : $t('wilds.TALES.runaway.ask_him_to_keep_draco_above'), go: 'end', run: (t, id) => {
            if (t.end === 'sworn') { G.fame += 2; favor('magistrate', -3); return $t('wilds.TALES.runaway.the_magistrate_hears_it_in_a'); }
            const n = taleCoin(id, 22); taleCheer(3); return $t('wilds.TALES.runaway.bassus_thinks_about_it_and_puts', { n }); } },
          { label: t => t.end === 'sworn' ? $t('wilds.TALES.runaway.tell_bassus_to_send_his_dogs') : $t('wilds.TALES.runaway.take_nothing_magistrate_favour'), go: 'end', run: t => {
            if (t.end === 'sworn') { favor('magistrate', -4); taleCheer(4); return $t('wilds.TALES.runaway.he_does_not_send_his_dogs_he'); }
            favor('magistrate', 3); return $t('wilds.TALES.runaway.you_will_not_be_paid_for'); } },
        ] },
    ] },

  // ---- the hot spring again, two years on or three: the miller out of it, and what becomes of him ----
  // Whether Varia has him back goes by what he has done about it himself, and not by what was done for him (t.good):
  // the grave he dug, the sacks he carried, the debt he worked off or gave up the last of Thalna to pay. Whoever
  // pays it for him saves a week, and does him no good at all with her. Otherwise he goes to the blacksmith.
  widower: { name: $t('wilds.TALES.widower.the_miller_comes_home'), after: { tale: 'miller', end: 'widowed' },
    lore: { taken: { 'The mill': $t('wilds.TALES.widower.varia_has_the_mill_and_gnaeus'), 'The hot spring': $t('wilds.TALES.widower.somebody_leaves_a_small_loaf_on') },
      smith: { 'The mill': $t('wilds.TALES.widower.varia_runs_the_mill_alone_her'), 'The hot spring': $t('wilds.TALES.widower.nobody_sits_on_the_bank_now_and') } },
    steps: [
      { mark: $t('wilds.LANDMARKS.the_hot_spring'), who: $t('wilds.TALES.widower.the_miller_on_the_bank'), title: $t('wilds.TALES.widower.the_miller_out_of_the_water'),
        text: () => $t('wilds.TALES.widower.gnaeus_the_miller_is_out_of_the'),
        opts: [
          { label: () => $t('wilds.TALES.widower.walk_him_down_to_the_mill'), run: () => $t('wilds.TALES.widower.he_has_to_look_for_his_boots') },
          { label: () => $t('wilds.TALES.widower.help_him_bury_her_first_tiring'), run: t => { t.good = 1; t.grave = true; taleTire(6); return $t('wilds.TALES.widower.she_weighs_no_more_than_a_child'); } },
          { label: () => $t('wilds.TOWN_EVENTS.physician.refuse'), go: 'wait', run: () => $t('wilds.TALES.widower.he_nods_as_if_he_had_expected_it') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_mill'), title: $t('wilds.TALES.widower.gnaeus_at_his_own_gate'),
        text: () => $t('wilds.TALES.widower.varia_sees_him_from_the_oven_she'),
        opts: [
          { label: () => $t('wilds.TALES.widower.take_him_to_the_charcoal_burners'), run: () => $t('wilds.TALES.widower.gnaeus_knows_the_way_he_says') },
          { label: () => $t('wilds.TALES.widower.have_him_carry_her_sacks_in'), run: t => { t.good = (t.good || 0) + 1; taleTire(6); return $t('wilds.TALES.widower.your_men_start_on_the_stack_and'); } },
          { label: () => $t('wilds.TALES.widower.tell_him_to_give_it_up_and_take'), go: 'end', run: (t, id) => widowerEnds(t, id, 'left') },
        ] },
      { mark: $t('wilds.LANDMARKS.the_charcoal_burners'), title: $t('wilds.TALES.widower.two_winters_of_charcoal'),
        text: (t, id) => `${$t('wilds.TALES.widower.the_burners_know_gnaeus_at_once', { widowerDebt: widowerDebt(id) })}`,
        opts: [
          { label: () => $t('wilds.TALES.widower.work_it_off_with_him_a_week'), run: t => { t.good = (t.good || 0) + 2; t.debt = 'worked'; taleTire(8); fieldDay('forage'); return $t('wilds.TALES.widower.it_takes_the_week_your_men_cut'); } },
          { label: (t, id) => $t('wilds.TALES.widower.pay_it_for_him_widowerdebt', { widowerDebt: widowerDebt(id) }), ok: (t, id) => G.denarii >= widowerDebt(id), run: (t, id) => { G.denarii -= widowerDebt(id); t.debt = 'paid'; return $t('wilds.TALES.widower.you_count_it_out_and_the_old_man'); } },
          { label: () => $t('wilds.TALES.widower.tell_him_to_sell_the_comb'), run: t => { t.good = (t.good || 0) + 2; t.debt = 'comb'; return $t('wilds.TALES.widower.he_is_a_long_time_about_it_then'); } },
        ] },
      { mark: $t('wilds.LANDMARKS.the_mill'), title: $t('wilds.TALES.widower.varias_answer'),
        text: t => $t('wilds.TALES.widower.the_charcoal_has_come_before_you', { v: t.debt === 'worked' ? $t('wilds.TALES.widower.varia_looks_at_gnaeuss_hands') : t.debt === 'comb' ? $t('wilds.TALES.widower.you_had_a_comb_varia_says_the') : $t('wilds.TALES.widower.and_who_paid_for_it_varia_says'), v2: (t.good || 0) >= 2 ? $t('wilds.TALES.widower.the_gate_is_open_she_has_taken') : (t.good || 0) === 1 ? $t('wilds.TALES.widower.the_gate_is_open_but_she_is') : $t('wilds.TALES.widower.the_gate_is_shut_she_has_not_put') }),
        opts: [
          { label: () => $t('wilds.TALES.widower.let_him_ask_her_himself'), go: 'end', run: (t, id) => widowerEnds(t, id, 'asked') },
          { label: () => $t('wilds.TALES.widower.give_her_your_own_word_for_him'), go: 'end', run: (t, id) => { G.fame = Math.max(0, G.fame - 2); return widowerEnds(t, id, 'pledged'); } },
          { label: () => $t('wilds.TALES.widower.take_him_to_the_blacksmith'), go: 'end', run: (t, id) => widowerEnds(t, id, 'left') },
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
    if (TALES[id].after && taleEnd(TALES[id].after.tale) !== TALES[id].after.end) continue;      // (a story that follows on another stands open only once that one has ended so)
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
  const B = taleBook(); let said = '';
  for (const id in TALES) { const t = B[id], L = t && t.done && TALES[id].lore && TALES[id].lore[t.end]; if (L && L[name] && (!said || TALES[id].after)) said = L[name]; }      // (one that follows on another has the last word)
  return said;
}
// Moves a story on: to its next place, to its end, or aside for a few days if the school would not hear it.
function taleMove(id, go) {
  const t = taleOf(id), T = TALES[id], sid = 't_' + id, M = wildMap();
  if (go === 'wait') { t.wait = G.day + 6; delete M.marks[sid]; return ''; }
  if (go === 'end' || (typeof go !== 'number' && t.step + 1 >= T.steps.length)) {
    t.done = G.day; delete M.marks[sid]; delete M.seen[sid];
    questPast('tale', T.name, T.steps[0].who, 'done');
    log($t('wilds.taleMove.name_the_matter_is_closed', { name: T.name }), 'gold');
    return '';
  }
  t.step = typeof go === 'number' ? go : t.step + 1; delete t.wait;
  M.seen[sid] = 1; wildMark(sid, 'tale');
  return ` <span class="gold">${$t('wilds.taleMove.mark_is_marked_on_your_map', { mark: T.steps[t.step].mark })}</span>`;
}
const taleCtx = c => { const id = c && TALES[c.tid] ? c.tid : Object.keys(TALES)[0], t = taleOf(id), T = TALES[id]; return { id, t, T, S: T.steps[Math.min(t.step, T.steps.length - 1)] }; };
let taleTitle = $t('wilds.taleTitle.a_story_of_the_place');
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
  if (!TALES[F.tid]) return [$t('wilds.WILD_WINS.journey.it_is_done')];
  const t = taleOf(F.tid), o = TALES[F.tid].steps[t.step].opts[F.opt || 0], lines = [o.won ? o.won(t, F.tid, F) : $t('wilds.WILD_WINS.journey.it_is_done')], more = taleMove(F.tid, o.go);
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
  'The great oak': { verb: $t('wilds.LAND_USE.verb.rest_in_its_shade'), what: $t('wilds.LAND_USE.what.an_hour_on_your_backs_under_the'), fx: { rest: 10, cheer: 2 },
    alt: { 'oak.stands': { what: $t('wilds.LAND_USE.alt.an_hour_under_the_oak_senna'), fx: { rest: 14, cheer: 5 } }, 'oak.felled': { what: $t('wilds.LAND_USE.alt.there_is_less_shade_than_there'), fx: { rest: 6 } } } },
  'A villa in its garden': { verb: $t('wilds.LAND_USE.verb.dine_in_the_yard'), cost: 15, cool: 2, what: $t('wilds.LAND_USE.what.the_lady_does_not_have'), fx: { rest: 8, cheer: 6, heal: 0.05 },
    alt: { 'cook.taken': { what: $t('wilds.LAND_USE.alt.syrus_cooks_it_without_a_word_it'), fx: { rest: 8, cheer: 2, heal: 0.05 } }, 'cook.free': { cost: 20, what: $t('wilds.LAND_USE.alt.the_new_cook_is_no_syrus_and_the'), fx: { rest: 8, cheer: 4, heal: 0.05 } } } },
  'The old arch': { verb: $t('wilds.LAND_USE.verb.read_the_names_cut_in_it'), cool: 5, what: $t('wilds.LAND_USE.what.legions_consuls_and_under_them'), fx: { cheer: 4 } },
  'The wine press': { verb: $t('wilds.LAND_USE.verb.buy_wine_for_the_men'), cost: 12, cool: 2, what: $t('wilds.LAND_USE.what.new_wine_from_the_vat_in'), fx: { cheer: 8 },
    alt: { 'vintner.supper': { cost: 8, what: $t('wilds.LAND_USE.alt.sergius_is_in_a_generous_temper'), fx: { cheer: 10 } }, 'vintner.quits': { cost: 14, what: $t('wilds.LAND_USE.alt.sergius_remembers_who_cost_him'), fx: { cheer: 8 } } } },
  'The fallen colossus': { verb: $t('wilds.LAND_USE.verb.train_in_its_shadow'), week: 'forage', cool: 6, what: $t('wilds.LAND_USE.what.a_week_of_drill_between_the'), fx: { xp: 2, tire: 10 } },
  'An old battlefield': { verb: $t('wilds.LAND_USE.verb.glean_the_field'), week: 'forage', cool: 8, what: $t('wilds.LAND_USE.what.a_week_turning_the_furrows_for'), fx: { coin: [8, 26], cheer: -2 } },
  'The bee garden': { verb: $t('wilds.LAND_USE.verb.buy_honey_for_the_wounds'), cost: 15, cool: 3, what: $t('wilds.LAND_USE.what.nothing_closes_a_cut_like_it_the'), fx: { heal: 0.1, mend: 1 },
    alt: { 'vintner.supper': { cost: 10, what: $t('wilds.LAND_USE.alt.albia_is_in_a_generous_temper'), fx: { heal: 0.12, mend: 1 } } } },
  'The mill': { verb: $t('wilds.LAND_USE.verb.buy_bread'), cost: 10, what: $t('wilds.LAND_USE.what.new_bread_from_the_mill_oven'), fx: { rest: 12, cheer: 3 },
    alt: { 'widower.taken': { cost: 0, what: $t('wilds.LAND_USE.alt.gnaeus_carries_it_out_to_you_and'), fx: { rest: 15, cheer: 5 } },      // (a story that follows on another before that one: the first that fits is taken)
      'miller.stayed': { cost: 5, what: $t('wilds.LAND_USE.alt.varia_runs_it_alone_now_and_the'), fx: { rest: 15, cheer: 4 } }, 'miller.widowed': { cost: 5, what: $t('wilds.LAND_USE.alt.varia_runs_it_alone_now_and_the'), fx: { rest: 15, cheer: 4 } },
      'miller.dragged': { cost: 5, what: $t('wilds.LAND_USE.alt.gnaeus_serves_you_himself_at'), fx: { rest: 12, cheer: 3 } }, 'miller.home': { cost: 5, what: $t('wilds.LAND_USE.alt.gnaeus_serves_you_himself_at_2'), fx: { rest: 12, cheer: 4 } } } },
  'A wreck on the strand': { verb: $t('wilds.LAND_USE.verb.pick_over_the_wreck'), cool: 6, what: $t('wilds.LAND_USE.what.the_sea_brings_something_in_on'), fx: { coin: [3, 12] },
    alt: { 'beacon.dark': { what: $t('wilds.LAND_USE.alt.there_are_two_hulks_now_and_the'), fx: { coin: [10, 30], cheer: -3 } }, 'beacon.lit': { what: $t('wilds.LAND_USE.alt.with_the_beacon_lit_little_comes'), fx: { coin: [1, 5] } } } },
  'The beacon': { verb: $t('wilds.LAND_USE.verb.warm_yourselves_at_the_keepers'), what: $t('wilds.LAND_USE.what.he_is_glad_of_anybody_to_talk_to'), fx: { rest: 10 },
    alt: { 'beacon.lit': { what: $t('wilds.LAND_USE.alt.mettius_will_not_hear_of_your'), fx: { rest: 18, heal: 0.06, cheer: 3 } }, 'beacon.dark': { off: $t('wilds.LAND_USE.alt.the_beacon_is_cold_and_the') } } },
  'The bones of a whale': { verb: $t('wilds.LAND_USE.verb.take_a_sliver_of_bone_for_luck'), cool: 5, what: $t('wilds.LAND_USE.what.every_fisherman_on_the_coast'), fx: { cheer: 4 },
    alt: { 'whale.carted': { off: $t('wilds.LAND_USE.alt.there_is_nothing_here_now_but_a') }, 'whale.back': { what: $t('wilds.LAND_USE.alt.the_fishers_have_left_the_first'), fx: { cheer: 5, heal: 0.04 } } } },
  "The fishers' huts": { verb: $t('wilds.LAND_USE.verb.buy_fish'), cost: 12, what: $t('wilds.LAND_USE.what.off_the_boat_split_and_grilled'), fx: { rest: 8, heal: 0.08 },
    alt: { 'whale.back': { cost: 6, what: $t('wilds.LAND_USE.alt.the_boats_are_out_again_and_they'), fx: { rest: 10, heal: 0.1 } }, 'whale.cast': { cost: 6, what: $t('wilds.LAND_USE.alt.the_boats_are_out_again_and_they'), fx: { rest: 10, heal: 0.1 } }, 'whale.carted': { cost: 18, what: $t('wilds.LAND_USE.alt.half_the_boats_are_drawn_up_for'), fx: { rest: 8, heal: 0.06 } } } },
  'The charcoal burners': { verb: $t('wilds.LAND_USE.verb.sit_at_their_fire'), what: $t('wilds.LAND_USE.what.black_men_black_dogs_and_the'), fx: { rest: 8, cheer: 1 } },
  "The hunters' lodge": { verb: $t('wilds.LAND_USE.verb.buy_game'), cost: 15, cool: 2, what: $t('wilds.LAND_USE.what.venison_hung_a_week_they_will'), fx: { heal: 0.1, cheer: 4 } },
  'A burnt village': { verb: $t('wilds.LAND_USE.verb.search_the_ash'), cool: 10, what: $t('wilds.LAND_USE.what.somebody_always_buried_something'), fx: { coin: [4, 16], cheer: -3 },
    alt: { 'watch.back': { verb: $t('wilds.LAND_USE.alt.stand_a_moment_at_the_grave'), cool: 4, what: $t('wilds.LAND_USE.alt.one_grave_in_the_ash_has_a_stone'), fx: { cheer: 4 } }, 'watch.oath': { verb: $t('wilds.LAND_USE.alt.stand_a_moment_at_the_grave'), cool: 4, what: $t('wilds.LAND_USE.alt.one_grave_in_the_ash_has_a_stone_2'), fx: { cheer: 4 } } } },
  'The great quarry': { verb: $t('wilds.LAND_USE.verb.lift_stone_with_the_quarrymen'), week: 'forage', cool: 6, what: $t('wilds.LAND_USE.what.a_week_on_the_benches_paid_by'), fx: { xp: 1, coin: [8, 18], tire: 16 },
    alt: { 'kiln.broken': { off: $t('wilds.LAND_USE.alt.the_quarrymen_will_not_work') }, 'kiln.round': { what: $t('wilds.LAND_USE.alt.a_week_on_the_benches_paid_by'), fx: { xp: 1, coin: [12, 24], tire: 16 } } } },
  'The lime kiln': { verb: $t('wilds.LAND_USE.verb.dry_out_by_the_kiln'), what: $t('wilds.LAND_USE.what.it_has_been_alight_for_nineteen'), fx: { rest: 10 },
    alt: { 'kiln.out': { off: $t('wilds.LAND_USE.alt.the_kiln_is_cold_they_are') }, 'kiln.round': { what: $t('wilds.LAND_USE.alt.fuscus_clears_his_own_bench_for'), fx: { rest: 14, cheer: 3 } } } },
  'The unfinished columns': { verb: $t('wilds.LAND_USE.verb.wrestle_among_the_columns'), cool: 3, what: $t('wilds.LAND_USE.what.flat_drums_of_marble_the_right'), fx: { cheer: 5, tire: 5 } },
  'The watchtower': { verb: $t('wilds.LAND_USE.verb.ask_what_they_have_seen'), cool: 4, what: $t('wilds.LAND_USE.what.two_men_and_a_long_view_north'), fx: { see: 320 },
    alt: { 'watch.back': { what: $t('wilds.LAND_USE.alt.rufio_comes_down_the_ladder'), fx: { see: 460, cheer: 2 } }, 'watch.gone': { what: $t('wilds.LAND_USE.alt.one_man_cannot_watch_every_way'), fx: { see: 220 } }, 'watch.oath': { what: $t('wilds.LAND_USE.alt.one_man_cannot_watch_every_way'), fx: { see: 220 } } } },
  'The hot spring': { verb: $t('wilds.LAND_USE.verb.soak_the_road_out_of_them'), week: 'scout', cool: 3, what: $t('wilds.LAND_USE.what.the_rest_of_the_week_in_water_as'), fx: { rest: 30, heal: 0.14, mend: 1 },
    alt: { 'miller.stayed': { what: $t('wilds.LAND_USE.alt.the_rest_of_the_week_in_the_hot'), fx: { rest: 30, heal: 0.14, mend: 1, cheer: 3 } } } },
  'The eagle rock': { verb: $t('wilds.LAND_USE.verb.climb_it_for_the_view'), cool: 4, what: $t('wilds.LAND_USE.what.a_hard_hour_up_and_half_the'), fx: { see: 440, tire: 8 } },
  'The ring of stones': { verb: $t('wilds.LAND_USE.verb.sleep_inside_the_ring'), week: 'camp', cool: 4, what: $t('wilds.LAND_USE.what.nothing_has_ever_troubled'), fx: { cheer: 5 },
    alt: { 'giant.taken': { what: $t('wilds.LAND_USE.alt.the_men_would_as_soon_not_sleep'), fx: { cheer: -2 } } } },
  "The giant's table": { verb: $t('wilds.LAND_USE.verb.leave_something_on_the_table'), cost: 5, cool: 3, what: $t('wilds.LAND_USE.what.bread_for_the_giant_everybody'), fx: { cheer: 4 },
    alt: { 'giant.fed': { cost: 0, verb: $t('wilds.LAND_USE.alt.eat_with_brica'), what: $t('wilds.LAND_USE.alt.she_bakes_for_three_now_herself'), fx: { cheer: 5, heal: 0.05, rest: 6 } }, 'giant.taken': { off: $t('wilds.LAND_USE.alt.nobody_sets_a_supper_on_it_any') } } },
  'The needle': { verb: $t('wilds.LAND_USE.verb.cut_the_schools_mark_on_it'), cool: 40, what: $t('wilds.LAND_USE.what.it_is_covered_in_them_to_the'), fx: { fame: 1, cheer: 3 } },
  'The drowned temple': { verb: $t('wilds.LAND_USE.verb.throw_a_coin_in_the_water'), cost: 5, cool: 4, what: $t('wilds.LAND_USE.what.for_whatever_god_it_was'), fx: { cheer: 3 },
    alt: { 'ferry.silent': { off: $t('wilds.LAND_USE.alt.the_old_priest_pulls_at_a_rope') }, 'ferry.noon': { cost: 0, verb: $t('wilds.LAND_USE.alt.hear_the_noon_office'), what: $t('wilds.LAND_USE.alt.he_rings_at_noon_now_and_is'), fx: { cheer: 7 } }, 'ferry.kept': { cost: 0, verb: $t('wilds.LAND_USE.alt.hear_the_names_read'), what: $t('wilds.LAND_USE.alt.he_reads_the_names_of_the'), fx: { cheer: 8 } } } },
  'The causeway': { verb: $t('wilds.LAND_USE.verb.set_eel_lines_from_the_causeway'), cool: 2, what: $t('wilds.LAND_USE.what.the_marsh_is_full_of_them_and'), fx: { heal: 0.06 } },
  'The bog oak': { verb: $t('wilds.LAND_USE.verb.cut_peat_for_the_fire'), what: $t('wilds.LAND_USE.what.it_burns_slow_and_smells_of_the'), fx: { rest: 6 },
    alt: { 'bog.buried': { verb: $t('wilds.LAND_USE.alt.stand_at_the_grave'), cool: 4, what: $t('wilds.LAND_USE.alt.a_mound_on_the_dry_rise_with_a'), fx: { cheer: 5 } }, 'bog.torc': { off: $t('wilds.LAND_USE.alt.the_peat_lies_open_where_you_dug') } } },
  'The huts on stilts': { verb: $t('wilds.LAND_USE.verb.trade_for_smoked_eel'), cost: 10, what: $t('wilds.LAND_USE.what.they_will_not_come_out_of_their'), fx: { heal: 0.08 },
    alt: { 'bog.buried': { cost: 4, what: $t('wilds.LAND_USE.alt.they_pole_out_to_meet_you_now'), fx: { heal: 0.1, cheer: 2 } }, 'bog.torc': { off: $t('wilds.LAND_USE.alt.the_marsh_people_have_taken_up') } } },
  'The wolf stone': { verb: $t('wilds.LAND_USE.verb.leave_meat_at_the_stone'), cost: 8, cool: 6, what: $t('wilds.LAND_USE.what.for_mars_whose_beast_the_wolf_is'), fx: { favor: ['temple', 1], cheer: 2 },
    alt: { 'whitewolf.left': { what: $t('wilds.LAND_USE.alt.the_meat_is_for_mars_the_old'), fx: { favor: ['temple', 1], cheer: 5 } }, 'whitewolf.killed': { what: $t('wilds.LAND_USE.alt.the_men_leave_more_than_they'), fx: { favor: ['temple', 1] } } } },
  "The shepherds' fold": { verb: $t('wilds.LAND_USE.verb.buy_a_sheep_for_the_pot'), cost: 18, cool: 2, what: $t('wilds.LAND_USE.what.mutton_and_broth_from_the_bones'), fx: { heal: 0.1, cheer: 5 },
    alt: { 'whitewolf.dog': { cost: 10, what: $t('wilds.LAND_USE.alt.the_old_white_dog_counts_you_in'), fx: { heal: 0.1, cheer: 6 } }, 'whitewolf.left': { cost: 12, what: $t('wilds.LAND_USE.alt.they_leave_the_gate_open_for_the'), fx: { heal: 0.1, cheer: 5 } } } },
  'The gallows': { verb: $t('wilds.LAND_USE.verb.read_the_notices'), cool: 5, what: $t('wilds.LAND_USE.what.who_is_wanted_and_where_they'), fx: { see: 200 },
    alt: { 'gallows.hanged': { off: $t('wilds.LAND_USE.alt.your_men_will_not_stop_under_it') } } },
  'The broken aqueduct': { verb: $t('wilds.LAND_USE.verb.fill_the_skins_at_the_leak'), what: $t('wilds.LAND_USE.what.mountain_water_forty_miles_from'), fx: { rest: 6 },
    alt: { 'surveyor.found': { what: $t('wilds.LAND_USE.alt.the_masons_have_a_cook_fire'), fx: { rest: 12, cheer: 3 } } } },
  'The great waterfall': { verb: $t('wilds.LAND_USE.verb.stand_under_the_fall'), cool: 2, what: $t('wilds.LAND_USE.what.cold_enough_to_stop_the_breath'), fx: { rest: 15, cheer: 4 } },
  'The salt pans': { verb: $t('wilds.LAND_USE.verb.buy_salt_meat'), cost: 15, cool: 2, what: $t('wilds.LAND_USE.what.it_keeps_which_is_the_best_that'), fx: { heal: 0.06, rest: 8 },
    alt: { 'cook.free': { what: $t('wilds.LAND_USE.alt.salt_meat_and_syrus_throws_in_a'), fx: { heal: 0.08, rest: 8, cheer: 6 } }, 'cook.jar': { what: $t('wilds.LAND_USE.alt.salt_meat_and_a_man_who_is_not'), fx: { heal: 0.08, rest: 8, cheer: 6 } } } },
  'The sacred grove': { verb: $t('wilds.LAND_USE.verb.make_an_offering'), cost: 25, cool: 6, what: $t('wilds.LAND_USE.what.silver_on_the_stone_and_no'), fx: { favor: ['temple', 2], cheer: 6 },
    alt: { 'oak.stands': { cost: 12, what: $t('wilds.LAND_USE.alt.the_priestess_knows_you_she'), fx: { favor: ['temple', 2], cheer: 8 } }, 'oak.felled': { off: $t('wilds.LAND_USE.alt.the_priestess_looks_through_you') } } },
  'The white temple': { verb: $t('wilds.LAND_USE.verb.have_the_priests_bless_the'), cost: 40, cool: 8, what: $t('wilds.LAND_USE.what.fire_and_laurel_until_the_next'), fx: { bless: true, cheer: 8 } },
  'The barrow of kings': { verb: $t('wilds.LAND_USE.verb.pour_wine_for_the_kings'), cost: 10, cool: 6, what: $t('wilds.LAND_USE.what.they_were_here_before_rome_it'), fx: { cheer: 4 } },
  'The fort': { verb: $t('wilds.LAND_USE.verb.drill_with_the_garrison'), week: 'forage', cool: 6, what: $t('wilds.LAND_USE.what.a_week_on_the_parade_ground'), fx: { xp: 2, tire: 12 },
    alt: { 'gallows.freed': { what: $t('wilds.LAND_USE.alt.a_week_on_the_parade_ground_the'), fx: { xp: 3, tire: 10, cheer: 3 } }, 'gallows.hanged': { verb: $t('wilds.LAND_USE.alt.collect_on_the_quartermasters'), week: null, cool: 10, what: $t('wilds.LAND_USE.alt.oil_leather_and_wine_sulca_pays'), fx: { coin: [14, 22], cheer: -3 } } } },
  'The old arena': { verb: $t('wilds.LAND_USE.verb.train_on_the_old_sand'), week: 'forage', cool: 6, what: $t('wilds.LAND_USE.what.a_week_of_work_where_better_men'), fx: { xp: 2, tire: 10 },
    alt: { 'sweeper.held': { what: $t('wilds.LAND_USE.alt.a_week_of_work_on_sand_swept'), fx: { xp: 3, tire: 10, cheer: 3 } }, 'sweeper.quiet': { what: $t('wilds.LAND_USE.alt.a_week_of_work_the_grass_is'), fx: { xp: 2, tire: 10, cheer: -2 } } } },
  'The ferry': { verb: $t('wilds.LAND_USE.verb.ask_the_ferryman_for_news'), cost: 5, cool: 4, what: $t('wilds.LAND_USE.what.everybody_who_crosses_the_river'), fx: { see: 300 } },
  'The silver mine': { verb: $t('wilds.LAND_USE.verb.walk_the_men_past_the_shafts'), cool: 6, what: $t('wilds.LAND_USE.what.they_watch_the_condemned_come_up'), fx: { cheer: 7, tire: 3 },
    alt: { 'runaway.chained': { what: $t('wilds.LAND_USE.alt.they_watch_the_condemned_come_up'), fx: { cheer: 4, tire: 3 } } } },
  'The posting station': { verb: $t('wilds.LAND_USE.verb.take_beds_for_the_night'), cost: 20, what: $t('wilds.LAND_USE.what.real_beds_a_bath_house_with_one'), fx: { rest: 18, heal: 0.06, cheer: 2 } },
  "The smugglers' cove": { verb: $t('wilds.LAND_USE.verb.buy_wine_that_paid_no_duty'), cost: 8, cool: 2, what: $t('wilds.LAND_USE.what.good_campanian_wine_at_half_what'), fx: { cheer: 8 },
    alt: { 'runaway.sailed': { cost: 4, what: $t('wilds.LAND_USE.alt.they_remember_who_paid_dracos'), fx: { cheer: 9 } }, 'runaway.chained': { cost: 14, what: $t('wilds.LAND_USE.alt.they_remember_who_took_a_man_off'), fx: { cheer: 7 } } } },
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
  const why = u.off ? u.off : wait ? $t('wilds.landUseState.why.again_in_wait_week_v', { wait, v: wait === 1 ? '' : 's' }) : G.denarii < cost ? $t('wilds.landUseState.why.you_are_v_denarii_short', { v: cost - G.denarii }) : u.fx.xp && !fieldParty().length ? $t('wilds.landUseState.why.nobody_is_fit_for_it') : '';
  return { u, cost, wait, why };
}
// What it does, in a few words: before (what it would do) or after (what it did, with the coin counted).
function landUseWords(u, got) {
  const f = u.fx || {}, out = [];
  if (f.rest) out.push(`fatigue -${f.rest}`);
  if (f.tire) out.push($t('wilds.landUseWords.fatigue_tire', { tire: f.tire }));
  if (f.heal) out.push($t('wilds.landUseWords.health_v', { v: Math.round(f.heal * 100) }));
  if (f.mend) out.push($t('wilds.landUseWords.a_week_off_one_wound'));
  if (f.cheer) out.push($t('wilds.landUseWords.morale_v_cheer', { v: f.cheer > 0 ? '+' : '', cheer: f.cheer }));
  if (f.xp) out.push($t('wilds.landUseWords.xp_experience_for_each_fit_man', { xp: f.xp }));
  if (f.coin) out.push(got !== undefined ? $t('wilds.landUseWords.got_denarii', { got }) : $t('wilds.landUseWords.a_little_silver'));
  if (f.favor) out.push($t('wilds.landUseWords.replace_favour_favor', { replace: PATRONS[f.favor[0]].name.replace(/^The /, ''), favor: f.favor[1] }));
  if (f.fame) out.push($t('wilds.landUseWords.fame_fame', { fame: f.fame }));
  if (f.see) out.push($t('wilds.landUseWords.the_country_round_is_made_known'));
  if (f.bless) out.push($t('wilds.landUseWords.blessed_until_the_next_games'));
  if (u.week) out.push($t('wilds.landUseWords.takes_the_rest_of_the_week'));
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
const PLACE_TITLE = { lair: $t('wilds.PLACE_TITLE.lair.a_den_of_wild_beasts'), camp: $t('wilds.PLACE_TITLE.camp.an_outlaw_camp'), ruin: $t('wilds.PLACE_TITLE.ruin.an_old_ruin'), hunt: $t('wilds.PLACE_TITLE.hunt.the_bounty_target'), hold: $t('wilds.PLACE_TITLE.hold.the_fort_of_crixos_one_eye'), barrow: $t('wilds.PLACE_TITLE.barrow.the_tomb_of_the_hill_king') };
// What the openings out of a node are called, by the kind of place.
const PLACE_WAYS = {
  lair: [$t('wilds.PLACE_WAYS.lair.the_upper_crack'), $t('wilds.PLACE_WAYS.lair.the_wet_passage'), $t('wilds.PLACE_WAYS.lair.the_low_crawl'), $t('wilds.PLACE_WAYS.lair.the_wide_tunnel'), $t('wilds.PLACE_WAYS.lair.the_gully_of_bones'), $t('wilds.PLACE_WAYS.lair.the_root_hung_cleft'), $t('wilds.PLACE_WAYS.lair.the_game_trail'), $t('wilds.PLACE_WAYS.lair.the_dry_stream_bed')],
  camp: [$t('wilds.PLACE_WAYS.camp.the_cart_track'), $t('wilds.PLACE_WAYS.camp.the_path_through_the_thorn'), $t('wilds.PLACE_WAYS.camp.the_gully'), $t('wilds.PLACE_WAYS.camp.the_stream_bed'), $t('wilds.PLACE_WAYS.camp.the_track_behind_the_horse_lines'), $t('wilds.PLACE_WAYS.camp.the_path_under_the_palisade'), $t('wilds.PLACE_WAYS.camp.the_charcoal_burners_path'), $t('wilds.PLACE_WAYS.camp.the_way_through_the_reeds')],
  ruin: [$t('wilds.PLACE_WAYS.ruin.the_fallen_stair'), $t('wilds.PLACE_WAYS.ruin.the_dark_doorway'), $t('wilds.PLACE_WAYS.ruin.the_gap_in_the_wall'), $t('wilds.PLACE_WAYS.ruin.the_cellar_steps'), $t('wilds.PLACE_WAYS.ruin.the_long_gallery'), $t('wilds.PLACE_WAYS.ruin.the_broken_arch'), $t('wilds.PLACE_WAYS.ruin.the_robbers_hole'), $t('wilds.PLACE_WAYS.ruin.the_old_drain')],
  hunt: [$t('wilds.PLACE_WAYS.hunt.the_trail'), $t('wilds.PLACE_WAYS.hunt.the_last_of_the_trail')],
};
// What a node looks like once its business is done, by the kind of place: three of each, as there will be three pictures.
const PLACE_ROOMS = {
  lair: [$t('wilds.PLACE_ROOMS.lair.a_low_gallery_where_the_roof'), $t('wilds.PLACE_ROOMS.lair.a_chamber_where_water_drips_into'), $t('wilds.PLACE_ROOMS.lair.a_ledge_of_rock_above_a_drop')],
  camp: [$t('wilds.PLACE_ROOMS.camp.a_hollow_of_trampled_bracken'), $t('wilds.PLACE_ROOMS.camp.a_row_of_lean_tos_beside_a'), $t('wilds.PLACE_ROOMS.camp.the_wagon_park_under_the_trees')],
  ruin: [$t('wilds.PLACE_ROOMS.ruin.a_hall_with_its_roof_fallen_in'), $t('wilds.PLACE_ROOMS.ruin.a_vaulted_cellar_dry_and_cold'), $t('wilds.PLACE_ROOMS.ruin.a_painted_room_where_the_plaster')],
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
const weeksOf = n => n === 1 ? $t('wilds.weeksOf.a_week') : $t('wilds.weeksOf.n_weeks', { n });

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
const PLACE_SAID = { fight: $t('wilds.PLACE_SAID.fight.a_fight'), find: $t('wilds.PLACE_SAID.find.something_to_take'), choice: $t('wilds.PLACE_SAID.choice.something_to_be_settled'), hazard: $t('wilds.PLACE_SAID.hazard.bad_going'), rest: $t('wilds.PLACE_SAID.rest.a_place_to_rest'), quiet: 'nothing', heart: $t('wilds.PLACE_SAID.heart.the_heart_of_the_place') };
function placeHint(P, s, i) {
  const k = placeKnown(P, i), N = placeDeal(s)[i];
  if (!k) return '';
  return PLACE_SAID[N.k] + ((N.k === 'fight' || N.k === 'heart') && k >= 2 ? $t('wilds.placeHint.of_strength_strength', { strength: strength(placeFoes(s, i)) }) : '');
}
// And of what lies a node beyond each opening, where a scout has been that far or a man in town has told it.
function placeBeyond(P, s) {
  const S = placeShape(s), lines = [];
  S.to[P.at].forEach((b, j) => { const on = S.to[b].map(d => placeHint(P, s, d)).filter(Boolean); if (placeKnown(P, b) && on.length) lines.push(`Beyond ${S.way[P.at][j]}: ${on.join(', or ')}.`); });
  if (!lines.length) return '';
  return ` <span class="dim">${placeBook(P.sid).word === placeBook(P.sid).deal ? $t('wilds.placeBeyond.as_you_were_told_in_town') : staffLvl('scout') >= 3 ? $t('wilds.placeBeyond.your_scout_has_been_further') : $t('wilds.placeBeyond.of_what_lies_further_on_this')}: ${lines.join(' ')}</span>`;
}

// A piece of gear picked up inside: the column carries it until it is out.
const placeCoin = (base, s) => round5(base * clamp(s.tier, 1, 5) * rand(0.8, 1.25) * (PLACE_KIND[s.kind] === 'ruin' && G.roster.some(g => !g.away && g.traits.includes('gravewise')) ? 1.5 : 1));
// The column takes a find up. Says what it was.
function placeTake(P, s, id) {
  const f = PLACE_FINDS[PLACE_KIND[s.kind]][id], got = { id, coin: f.coin ? placeCoin(f.coin, s) : 0 };
  if (f.gear && chance(f.gear)) got.it = wildPiece(s.tier);
  P.carried.push(got);
  return $t('wilds.placeTake.text_v_v2_your_men_carry_it_with', { text: f.text, v: got.coin ? `${$t('wilds.placeTake.it_is_worth_coin_denarii', { coin: got.coin })}` : $t('wilds.placeTake.there_is_no_coin_in_it'), v2: got.it ? $t('wilds.placeTake.and_with_it_is_itemname', { itemName: itemName(got.it) }) : '' });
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
  return $t('wilds.placeBank.what_your_men_picked_up_on_the', { join: [coin ? `${$t('wilds.placeBank.coin_denarii', { coin })}` : '', its.length ? $t('wilds.placeBank.join_now_in_your_armoury', { join: its.join(' and ') }) : ''].filter(Boolean).join(', and ') });
}
// The visit ends: the heart has fallen ('won'), the column has walked out ('out') or it has been driven out ('rout').
// Returns what there is to say of it. The weeks of the way out are the caller's to spend (placeWayOut).
function placeEnd(P, how) {
  const B = placeBook(P.sid), lines = [];
  if (how === 'rout') { if (P.carried.length) lines.push($t('wilds.placeEnd.what_your_men_had_picked_up_on')); }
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
  return [$t('wilds.placeTurn.you_turn_the_column_round_and', { weeksOf: weeksOf(w) }), ...lines, $t('wilds.placeTurn.whatever_lives_here_will_not_be')].join(' ');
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
  if (!G.field || G.ruin || G.over) return $t('wilds.placeStep.the_week_ends_badly_and_not_here');
  if (!siteById(P.sid)) { G.field.place = null; return $t('wilds.placeStep.the_trail_has_gone_cold_whoever'); }
  placeLook(P);
  let said = $t('wilds.placeStep.said.you_take_way_a_week_goes_by_on', { way });
  if (N.k === 'find') { said += ' ' + placeTake(P, s, N.id); P.met = true; }
  else if (N.k === 'rest') { said = $t('wilds.placeStep.you_take_way_and_it_brings_you', { way, placeText: placeText(kind, 'rest', s) }); P.met = true; }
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
  if (!P || !s || (c && c.sid !== P.sid)) return { title: $t('wilds.placeView.title.a_place_in_the_wild'), text: $t('wilds.WILD_EVENTS.wJourney.there_is_nothing_here_for_you'), opts: [{ label: () => $t('wilds.placeView.opts.march_on'), run: () => { if (G.field) G.field.place = null; return $t('wilds.placeView.opts.the_column_marches_on'); } }] };
  const kind = PLACE_KIND[s.kind], S = placeShape(s), N = placeDeal(s)[P.at], X = placeX(P, s), fight = N.k === 'fight' || N.k === 'heart';
  const turn = { out: true, label: () => $t('wilds.placeView.turn.turn_back_and_walk_out_weeksof', { weeksOf: weeksOf(placeWayOut(P)) }), run: () => placeTurn(P) };
  let title = PLACE_TITLE[kind], text, opts, phase = 'ways';
  if (!P.met && fight) {                      // somebody is in the way
    if (!c._foes) { c._foes = placeFoes(s, P.at); c._see = placeKnown(P, P.at) >= 2 || chance(seeOdds()); }
    text = `${placeText(kind, N.k, s, P)} <span class="bad">${skulls(s.tier)}</span>${sizeUp(c, () => placeFoes(s, P.at))}${N.k === 'heart' ? $t('wilds.placeView.this_is_the_heart_of_the_place') : ''}`;
    phase = 'fight';
    opts = [{ label: () => (N.k === 'heart' ? $t('wilds.placeView.label.attack') : $t('wilds.placeView.label.fight_your_way_through')), ok: canFightNow, run: () => placeFight(s, s.name, placeFoes(s, P.at), { captive: N.k === 'heart' && kind === 'camp' }) }, turn];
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
    const here = P.at === 0 ? placeText(kind, 'mouth', s, P) : `${placeText(kind, 'on', s, P) || $t('wilds.placeView.here.this_is_place_rooms', { PLACE_ROOMS: PLACE_ROOMS[placeLike(kind)][S.look[P.at]] })} ${S.to[P.at].length > 1 ? $t('wilds.placeView.here.the_way_divides_here') : $t('wilds.placeView.here.there_is_one_way_on')}`;
    const got = P.carried.reduce((n, x) => n + (x.coin || 0), 0);
    text = `${P.at === 0 ? `<b>${s.name}</b> <span class="bad">${skulls(s.tier)}</span>. ` : ''}${here}${placeBeyond(P, s)}${P.at ? ` <span class="dim">${$t('wilds.placeView.you_are_weeksof_in_v', { weeksOf: weeksOf(placeDeep(P)), v: got ? $t('wilds.placeView.and_carrying_got_denarii_of_what', { got }) : '' })}</span>` : $t('wilds.placeView.every_step_inside_takes_a_week_v', { v: S.to[0].some(b => placeKnown(P, b)) ? '.' : $t('wilds.placeView.and_what_waits_there_is_not') })}`;
    opts = S.to[P.at].map((b, j) => { const hint = placeHint(P, s, b); return { to: b, label: () => $t('wilds.placeView.label.take_way_v', { way: S.way[P.at][j], v: hint ? ` (${hint})` : '' }), ok: canFightNow, run: () => placeStep(P, b) }; });
    opts.push(P.at === 0 ? { out: true, label: leaveIt.label, run: () => { G.field.place = null; return leaveIt.run(); } } : turn);
  }
  return { title, text, phase, opts: opts.map(o => Object.assign({}, o, { ok: o.ok || undefined, run: cc => { cc.was = title; return o.run(cc); } })) };
}
const PLACE_EVENT = { auto: true, wild: true, can: () => !!placeNow(), make: () => ({ sid: placeNow().sid }), text: c => placeView(c).text };
const placePending = () => { const pe = typeof G !== 'undefined' && G && G.pendingEvent; return pe && pe.id === 'wPlace' ? pe : null; };
Object.defineProperty(PLACE_EVENT, 'title', { enumerable: true, get() { const pe = placePending(); return pe ? pe.c.was || placeView(pe.c).title : $t('wilds.placeView.title.a_place_in_the_wild'); } });
Object.defineProperty(PLACE_EVENT, 'opts', { enumerable: true, get() { const pe = placePending(); return pe ? placeView(pe.c).opts : []; } });
addEvents({ wPlace: PLACE_EVENT });
for (const k in PLACE_KIND) SITE_EVENT[k] = 'wPlace';

// What the heart of a place gives up when it falls, by the kind of place. Each returns the lines of the report.
const PLACE_PRIZE = {
  lair(s) {
    const c = round5(coinFor(22, s.tier) * PLACE_RICH), f = 2 * s.tier * PLACE_RICH, lines = [`${$t('wilds.PLACE_PRIZE.lair.the_hides_and_teeth_will_fetch_c', { c, f })}`];
    G.denarii += c; G.fame += f; learn('beastslayer', 0.35, lines); siteFinish(s.id); safeLine(lines);
    return lines;
  },
  camp(s) {
    const c = round5(coinFor(55, s.tier) * PLACE_RICH), lines = [`${$t('wilds.PLACE_PRIZE.camp.their_plunder_comes_to_c_denarii', { c })}`];
    G.denarii += c; favor('magistrate', 2 + s.tier); favor('guild', 2); G.fame += 3 * s.tier * PLACE_RICH;
    if (chance(0.3 + 0.1 * s.tier)) { const it = wildGear(s.tier); lines.push($t('wilds.PLACE_PRIZE.camp.in_the_leaders_tent_itemname_now', { itemName: itemName(it) })); }
    learn('reaver', 0.3, lines); siteFinish(s.id); safeLine(lines);
    const M = wildMap();
    if (!M.chain.word && s.tier >= 2) { M.chain.word = 1; wildMark('cacheB', 'dig'); lines.push(`<span class="gold">${$t('wilds.PLACE_PRIZE.camp.one_of_them_dying_buys_a_drink')}</span>`); }
    return lines;
  },
  ruin(s) { const lines = ruinLoot(s, PLACE_RICH); siteFinish(s.id); return lines; },
  hunt() {
    const b = G.bounty, M = wildMap();
    if (!b) return [$t('wilds.PLACE_PRIZE.hunt.the_ground_is_yours')];
    const f = 4 * b.tier * PLACE_RICH, lines = [`${$t('wilds.PLACE_PRIZE.hunt.proof_enough_for_any_magistrate', { pay: b.pay, f })}`];
    G.denarii += b.pay; G.fame += f; favor('magistrate', 3 + b.tier); M.bounties = (M.bounties || 0) + 1;
    if (b.kind === 'outlaws' && chance(0.35)) { const it = wildGear(b.tier); lines.push($t('wilds.PLACE_PRIZE.hunt.among_their_things_itemname_now', { itemName: itemName(it) })); }
    learn(b.kind === 'beast' ? 'beastslayer' : 'reaver', 0.3, lines);
    questPast('bounty', b.name, PATRONS.magistrate.name, 'done', b.pay);
    delete M.marks.bounty; G.bounty = null;
    return lines;
  },
  hold() {
    const M = wildMap(), c = 400 * PLACE_RICH; wildRelic('crest'); M.story = 4; siteFinish('chief'); wildMark('barrow', 'eagle');
    G.denarii += c; favor('magistrate', 10); G.fame += 20 * PLACE_RICH;
    return [`${$t('wilds.PLACE_PRIZE.hold.one_eye_is_dead_and_the', { c })}`, `${$t('wilds.PLACE_PRIZE.hold.nailed_over_his_chair_was_the')}`, `<span class="gold">${$t('wilds.PLACE_PRIZE.hold.the_barrow_is_marked_on_your_map')}</span>`];
  },
  barrow() {
    const M = wildMap(); wildRelic('vambrace'); M.story = 5; siteFinish('barrow'); G.fame += 40 * PLACE_RICH;
    return [`${$t('wilds.PLACE_PRIZE.barrow.behind_the_last_door_on_the')}`, `${$t('wilds.PLACE_PRIZE.barrow.the_hill_kings_arm_ring_is_in')}`, `<span class="gold">${$t('wilds.PLACE_PRIZE.barrow.carry_the_eagle_home_what')}</span>`];
  },
};
// A fight inside a place is won. At the heart the place falls, and the column is out of it with all it carried; on
// the way, the node is clear and the ways on are open. (A fight with no visit behind it is one an old save was in the
// middle of, when a place was one fight: it is the heart.)
WILD_WINS.place = F => {
  const P = placeNow(), s = siteById(F.sid);
  if (!s) return [$t('wilds.PLACE_PRIZE.hunt.the_ground_is_yours')];
  if (P && P.sid === F.sid && P.at !== placeShape(s).heart) {
    const c = coinFor(6, s.tier); G.denarii += c; P.met = true; placeRaise(P);
    return [F.beasts ? `${$t('wilds.top.pelts_worth_c_denarii_the_way_on', { c })}` : `${$t('wilds.top.their_purses_hold_c_denarii_the', { c })}`];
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
  return `<span class="dim">${$t('wilds.top.you_are_driven_out_and_it_is', { weeksOf: weeksOf(w), join: lines.join(' ') })}</span>`;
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
    mouth: $t('wilds.PLACE_TEXT.lair.dangerous_animals_live_here_they'),
    fight: $t('wilds.PLACE_TEXT.lair.not_everything_that_lives_here'),
    heart: s => `${$t('wilds.PLACE_TEXT.lair.this_is_where_they_sleep_the_one', { placeChief: placeChief(s) })}`,
    rest: $t('wilds.PLACE_TEXT.lair.a_dry_shelf_of_rock_above_a'),
    quiet: $t('wilds.PLACE_TEXT.lair.there_is_nothing_here_but_old'),
  },
  camp: {
    mouth: s => $t('wilds.PLACE_TEXT.camp.about_v_armed_outlaws_keep_their', { v: ['two', 'three', 'five', 'six', 'eight'][clamp(s.tier, 1, 5) - 1] }),
    fight: $t('wilds.PLACE_TEXT.camp.their_picket_is_posted_here'),
    heart: s => `${$t('wilds.PLACE_TEXT.camp.the_leaders_fire_placechief_is', { placeChief: placeChief(s) })}`,
    rest: $t('wilds.PLACE_TEXT.camp.a_charcoal_burners_hut_long'),
    quiet: $t('wilds.PLACE_TEXT.camp.cold_ashes_and_a_broken_wheel'),
  },
  ruin: {
    mouth: $t('wilds.PLACE_TEXT.ruin.nobody_has_been_here_for_a_long'),
    fight: s => (s.tier >= 3 ? $t('wilds.PLACE_TEXT.ruin.men_are_at_work_here_with') : $t('wilds.PLACE_TEXT.ruin.something_has_made_its_den_in')),
    heart: s => (s.tier >= 3 ? `${$t('wilds.PLACE_TEXT.ruin.the_last_chamber_and_it_is_not', { placeChief: placeChief(s) })}` : $t('wilds.PLACE_TEXT.ruin.the_innermost_room_what_lives_in')),
    rest: $t('wilds.PLACE_TEXT.ruin.a_small_dry_room_with_its_door'),
    quiet: $t('wilds.PLACE_TEXT.ruin.fallen_plaster_and_bird'),
  },
  hunt: {
    mouth: () => { const b = G.bounty || { kind: 'beast', pay: 0 }; return `${$t('wilds.PLACE_TEXT.hunt.v_the_magistrate_will_pay_pay', { v: b.kind === 'beast' ? $t('wilds.PLACE_TEXT.hunt.this_is_the_country_of_the_beast') : $t('wilds.PLACE_TEXT.hunt.this_is_the_country_of_the'), pay: b.pay })}`; },
    heart: () => { const b = G.bounty || { kind: 'beast', name: $t('wilds.PLACE_TEXT.hunt.the_one_you_came_for') }; return `<b>${b.name}</b>. ${b.kind === 'beast' ? $t('wilds.PLACE_TEXT.hunt.it_has_heard_you_and_it_has_not') : $t('wilds.PLACE_TEXT.hunt.they_have_seen_you_and_they_know')}`; },
  },
};
// What may be found lying at a node, by the kind of place: coin (a base, times the skulls) and, sometimes, a piece of gear.
const PLACE_FINDS = {
  lair: [
    { text: $t('wilds.PLACE_FINDS.lair.under_a_ledge_lie_the_bones_of_a'), coin: 14, gear: 0.15 },
    { text: $t('wilds.PLACE_FINDS.lair.a_hunter_died_here_with_his_back'), coin: 8, gear: 0.6 },
    { text: $t('wilds.PLACE_FINDS.lair.shed_antlers_and_old_tusks_lie'), coin: 16 },
    { text: $t('wilds.PLACE_FINDS.lair.among_the_bones_is_a_shepherds'), coin: 12 },
  ],
  camp: [
    { text: $t('wilds.PLACE_FINDS.camp.the_store_tent_is_unguarded'), coin: 22 },
    { text: $t('wilds.PLACE_FINDS.camp.under_a_cart_behind_the_axle_is'), coin: 30 },
    { text: $t('wilds.PLACE_FINDS.camp.a_lean_to_holds_what_they_have'), coin: 8, gear: 0.7 },
    { text: $t('wilds.PLACE_FINDS.camp.a_string_of_pack_mules_is'), coin: 26 },
  ],
  ruin: [
    { text: $t('wilds.PLACE_FINDS.ruin.a_niche_in_the_wall_was'), coin: 24, gear: 0.15 },
    { text: $t('wilds.PLACE_FINDS.ruin.an_offering_bowl_of_beaten'), coin: 28 },
    { text: $t('wilds.PLACE_FINDS.ruin.a_soldiers_chest_lies_under_a'), coin: 10, gear: 0.7 },
    { text: $t('wilds.PLACE_FINDS.ruin.a_woman_was_buried_here_with_her'), coin: 34 },
    { text: $t('wilds.PLACE_FINDS.ruin.under_the_hearthstone_is_a_jar'), coin: 30 },
  ],
  hold: [{ text: $t('wilds.PLACE_FINDS.hold.one_eyes_plunder_shed_harness'), coin: 20, gear: 1 }],
  barrow: [{ text: $t('wilds.PLACE_FINDS.barrow.a_side_chamber_where_the_kings'), coin: 30, gear: 0.3 }],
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
const PLACE_BEAST = [['wolf', 'wolves', 'cubs'], ['boar', 'boars', $t('wilds.PLACE_BEAST.striped_young')], ['bear', 'bears', 'cubs'], ['lion', 'lions', 'cubs'], ['lion', 'lions', 'cubs']];

const PLACE_SITS = {
  // ---- bad going, in a lair ----
  badair: { in: 'lair', k: 'hazard', title: $t('wilds.PLACE_SITS.badair.bad_air'),
    text: () => $t('wilds.PLACE_SITS.badair.the_way_dips_and_at_the_bottom'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.badair.go_through_at_a_run_every_man_is'), run: () => { fieldParty().forEach(g => placeHurt(g, 0.1)); taleTire(6); return $t('wilds.PLACE_SITS.badair.they_go_through_at_a_run_with'); } },
      { label: () => $t('wilds.PLACE_SITS.badair.wait_for_the_wind_to_turn_and'), run: () => { placeWeek(); return $t('wilds.PLACE_SITS.badair.you_wait_at_the_top_of_the_dip'); } },
      { need: withStaff('medicus'), label: (X, w) => $t('wilds.PLACE_SITS.badair.name_your_medicus_soaks_cloths', { name: w.name }), run: (X, w) => $t('wilds.PLACE_SITS.badair.name_has_every_man_tie_a_cloth', { name: w.name }) },
    ] },
  drop: { in: 'lair', k: 'hazard', title: $t('wilds.PLACE_SITS.drop.a_wet_drop'),
    text: () => $t('wilds.PLACE_SITS.drop.the_way_on_is_down_a_wet_face_of'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.drop.climb_down_as_you_are_a_man_may'), run: () => { if (!chance(0.6)) return $t('wilds.PLACE_SITS.drop.they_go_down_one_at_a_time'); const g = placeUnlucky(); placeHurt(g, 0.25); placeWound(g, rint(1, 2)); return `${$t('wilds.PLACE_SITS.drop.name_loses_his_footing_halfway', { name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' })}`; } },
      { label: () => $t('wilds.PLACE_SITS.drop.cut_steps_and_rig_a_rope_a_week'), run: () => { placeWeek(); return $t('wilds.PLACE_SITS.drop.it_takes_the_week_to_cut_steps'); } },
      { need: withClass('retiarius'), label: (X, g) => $t('wilds.PLACE_SITS.drop.name_knots_his_net_into_a_ladder', { name: g.name }), run: (X, g) => $t('wilds.PLACE_SITS.drop.name_ties_off_his_net_at_the_top', { name: g.name }) },
    ] },
  squeeze: { in: 'lair', k: 'hazard', title: $t('wilds.PLACE_SITS.squeeze.a_crack_in_the_rock'),
    text: () => $t('wilds.PLACE_SITS.squeeze.the_passage_closes_to_a_crack'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.squeeze.strip_and_pass_the_gear_through'), run: () => { taleTire(12); return $t('wilds.PLACE_SITS.squeeze.it_is_slow_cold_work_and_every'); } },
      { label: () => $t('wilds.PLACE_SITS.squeeze.send_one_man_to_look_for_a_way'), run: () => { placeWeek(); return $t('wilds.PLACE_SITS.squeeze.he_is_gone_four_days_and_comes'); } },
      { need: withTrait('brute'), label: (X, g) => $t('wilds.PLACE_SITS.squeeze.name_puts_his_shoulder_to_the', { name: g.name }), run: (X, g) => { placeHurt(g, 0.08); g.fatigue = clamp(g.fatigue + 20, 0, 100); return $t('wilds.PLACE_SITS.squeeze.name_sets_his_back_against_one', { name: g.name }); } },
    ] },
  // ---- bad going, in a camp ----
  caltrops: { in: 'camp', k: 'hazard', title: $t('wilds.PLACE_SITS.caltrops.the_path_is_sown'),
    text: () => $t('wilds.PLACE_SITS.caltrops.your_first_man_stops_with_one'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.caltrops.walk_it_and_trust_to_luck_a_man'), run: () => { if (!chance(0.65)) return $t('wilds.PLACE_SITS.caltrops.they_walk_it_in_each_others'); const g = placeUnlucky(); placeHurt(g, 0.1); placeWound(g, rint(1, 2)); return `${$t('wilds.PLACE_SITS.caltrops.name_finds_one_with_his_heel_it', { name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' })}`; } },
      { label: () => $t('wilds.PLACE_SITS.caltrops.probe_every_step_with_a_spear_a'), run: () => { placeWeek(); return $t('wilds.PLACE_SITS.caltrops.you_clear_it_a_pace_at_a_time_by'); } },
      { need: withTrait('watchful'), label: (X, g) => $t('wilds.PLACE_SITS.caltrops.name_sees_where_the_leaves_have', { name: g.name }), run: (X, g) => $t('wilds.PLACE_SITS.caltrops.name_looks_at_the_path_for_a', { name: g.name }) },
    ] },
  thorn: { in: 'camp', k: 'hazard', title: $t('wilds.PLACE_SITS.thorn.a_hedge_of_cut_thorn'),
    text: () => $t('wilds.PLACE_SITS.thorn.a_hedge_of_cut_blackthorn_as'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.thorn.hack_a_way_through_it_tiring_and'), run: () => { taleTire(10); fieldParty().forEach(g => placeHurt(g, 0.05)); return $t('wilds.PLACE_SITS.thorn.it_takes_the_afternoon_and_every'); } },
      { label: () => $t('wilds.PLACE_SITS.thorn.burn_it_those_at_the_fire_will'), run: X => { placeRouse(X); return $t('wilds.PLACE_SITS.thorn.it_burns_like_a_torch_and_the'); } },
      { need: withStaff('faber'), label: (X, w) => $t('wilds.PLACE_SITS.thorn.name_your_armourer_cuts_the', { name: w.name }), run: (X, w) => $t('wilds.PLACE_SITS.thorn.name_has_shears_for_wire_and_a', { name: w.name }) },
    ] },
  dogs: { in: 'camp', k: 'hazard', title: $t('wilds.PLACE_SITS.dogs.dogs_on_a_chain'),
    text: () => $t('wilds.PLACE_SITS.dogs.two_big_dogs_are_chained_across'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.dogs.kill_them_quickly_a_man_is'), run: () => { const g = placeUnlucky(); placeHurt(g, 0.15); const bad = chance(0.4); if (bad) placeWound(g, 1, 'claw'); return `${$t('wilds.PLACE_SITS.dogs.it_is_done_in_a_moment_but_not', { name: g.name, v: bad ? $t('wilds.PLACE_SITS.dogs.it_is_a_week_before_he_can_hold') : $t('wilds.PLACE_SITS.dogs.he_binds_it_up_and_says_nothing') })}`; } },
      { label: () => $t('wilds.PLACE_SITS.dogs.go_wide_round_them_through_the'), run: () => { taleTire(14); return $t('wilds.PLACE_SITS.dogs.you_go_a_long_way_round_to_the'); } },
      { need: withTrait('beastslayer'), label: (X, g) => $t('wilds.PLACE_SITS.dogs.name_walks_up_to_them_with_the', { name: g.name }), run: (X, g) => $t('wilds.PLACE_SITS.dogs.name_goes_forward_alone_talking', { name: g.name }) },
    ] },
  // ---- bad going, in a ruin ----
  prop: { in: 'ruin', k: 'hazard', title: $t('wilds.PLACE_SITS.prop.one_rotten_prop'),
    text: () => $t('wilds.PLACE_SITS.prop.the_roof_of_the_passage_is_held'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.prop.go_under_it_one_at_a_time_and'), run: () => { if (!chance(0.35)) return $t('wilds.PLACE_SITS.prop.they_go_under_it_one_at_a_time'); const g = placeUnlucky(); placeHurt(g, 0.3); placeWound(g, rint(2, 4)); return `${$t('wilds.PLACE_SITS.prop.it_comes_down_on_the_last_man', { name: g.name, injury: g.injury })}`; } },
      { label: () => $t('wilds.PLACE_SITS.prop.shore_it_with_timber_from_the'), run: () => { placeWeek(); return $t('wilds.PLACE_SITS.prop.you_drag_beams_from_the_hall'); } },
      { need: withStaff('faber'), label: (X, w) => $t('wilds.PLACE_SITS.prop.name_your_armourer_wedges_it_in', { name: w.name }), run: (X, w) => $t('wilds.PLACE_SITS.prop.name_looks_at_it_sends_for_two', { name: w.name }) },
    ] },
  flood: { in: 'ruin', k: 'hazard', title: $t('wilds.PLACE_SITS.flood.black_water'),
    text: () => $t('wilds.PLACE_SITS.flood.the_stair_goes_down_into_black'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.flood.wade_it_cold_and_tiring'), run: () => { taleTire(12); fieldParty().forEach(g => placeHurt(g, 0.05)); return $t('wilds.PLACE_SITS.flood.they_wade_it_with_their_swords'); } },
      { label: () => $t('wilds.PLACE_SITS.flood.dam_the_stair_with_rubble_and'), run: () => { placeWeek(); return $t('wilds.PLACE_SITS.flood.it_is_a_week_of_passing_helmets'); } },
      { need: withTrait('travelled'), label: (X, g) => $t('wilds.PLACE_SITS.flood.name_has_crossed_worse_he_ropes', { name: g.name }), run: (X, g) => { taleTire(4); return $t('wilds.PLACE_SITS.flood.name_ties_them_in_a_line_and', { name: g.name }); } },
    ] },
  slab: { in: 'ruin', k: 'hazard', title: $t('wilds.PLACE_SITS.slab.a_slab_that_sits_too_low'),
    text: () => $t('wilds.PLACE_SITS.slab.one_slab_in_the_floor_of_the'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.slab.step_over_it_and_go_on_there_may'), run: () => { if (!chance(0.3)) return $t('wilds.PLACE_SITS.slab.every_man_steps_over_it_nothing'); const g = placeUnlucky(); placeHurt(g, 0.2); placeWound(g, rint(1, 3), 'deep'); return `${$t('wilds.PLACE_SITS.slab.there_is_a_second_one_further_on', { name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' })}`; } },
      { label: () => $t('wilds.PLACE_SITS.slab.spring_it_from_a_distance'), run: X => { placeRouse(X); return $t('wilds.PLACE_SITS.slab.a_thrown_stone_does_it_half_the'); } },
      { need: withTrait('gravewise'), label: (X, g) => $t('wilds.PLACE_SITS.slab.name_has_seen_its_like_and', { name: g.name }), run: (X, g) => $t('wilds.PLACE_SITS.slab.name_kneels_runs_a_knife_round', { name: g.name }) },
    ] },

  // ---- to be settled, in a lair ----
  young: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.young.the_young_of_the_place'),
    text: X => $t('wilds.PLACE_SITS.young.in_a_hollow_lined_with_fur_lie', { PLACE_BEAST: PLACE_BEAST[X.t - 1][2] }),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.young.leave_them_where_they_are'), run: () => $t('wilds.PLACE_SITS.young.you_leave_them_one_of_them') },
      { label: () => $t('wilds.PLACE_SITS.young.kill_them_nothing_will_grow_up'), run: X => { const H = placeHeart(X)[0]; if (!H.traits.includes('lionheart')) H.traits.push('lionheart'); G.fame += 1; return $t('wilds.PLACE_SITS.young.it_is_quickly_done_somewhere'); } },
      { label: () => $t('wilds.PLACE_SITS.young.take_them_alive_for_the_beast'), run: X => { taleTire(8); return `${$t('wilds.PLACE_SITS.young.they_go_into_a_cloak_tied_at_the', { placeCarry: placeCarry(X, 18) })}`; } },
      { need: withTrait('beastslayer'), label: (X, g) => $t('wilds.PLACE_SITS.young.name_sets_them_crying_and_waits', { name: g.name }), run: (X, g) => { placeHurt(g, 0.05); return placeThin(X) ? $t('wilds.PLACE_SITS.young.name_pinches_one_until_it', { name: g.name }) : $t('wilds.PLACE_SITS.young.name_pinches_one_until_it_2', { name: g.name }); } },
    ] },
  herdboy: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.herdboy.a_boy_in_the_rocks'),
    text: () => $t('wilds.PLACE_SITS.herdboy.a_shepherds_boy_is_wedged_into_a'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.herdboy.hear_what_he_counted_then_send'), run: X => { placeTold(X, 2); taleCheer(2); return $t('wilds.PLACE_SITS.herdboy.he_counts_on_his_fingers_twice'); } },
      { label: () => $t('wilds.PLACE_SITS.herdboy.send_him_home_at_once_his'), run: () => { G.fame += 2; return $t('wilds.PLACE_SITS.herdboy.he_is_gone_before_you_have'); } },
      { label: () => $t('wilds.PLACE_SITS.herdboy.leave_him_there_is_no_time'), run: () => { taleCheer(-2); return $t('wilds.PLACE_SITS.herdboy.you_leave_him_in_his_crack_the'); } },
    ] },
  kill: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.kill.a_fresh_kill'),
    text: () => $t('wilds.PLACE_SITS.kill.a_heifer_lies_half_eaten_across'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.kill.lie_up_by_it_and_take_them_as'), run: X => { placeWeek(); const g = placeUnlucky(); placeHurt(g, 0.1); return placeThin(X) ? `${$t('wilds.PLACE_SITS.kill.you_wait_four_nights_on_the', { name: g.name })}` : $t('wilds.PLACE_SITS.kill.you_wait_the_week_out_nothing'); } },
      { label: () => $t('wilds.PLACE_SITS.kill.go_on_and_let_them_eat'), run: () => $t('wilds.PLACE_SITS.kill.you_step_over_it_and_go_on') },
      { need: withStaff('medicus'), label: (X, w) => $t('wilds.PLACE_SITS.kill.name_your_medicus_dresses_the', { name: w.name }), run: (X, w) => { placeSoften(X, 0.25); return $t('wilds.PLACE_SITS.kill.name_opens_his_chest_puts_on', { name: w.name }); } },
    ] },
  hunter: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.hunter.a_hunter_under_a_ledge'),
    text: () => $t('wilds.PLACE_SITS.hunter.a_man_lies_under_a_ledge_with'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.hunter.bind_his_leg_and_leave_him_food'), run: X => { taleTire(4); const it = wildPiece(X.t); X.P.carried.push({ it }); return $t('wilds.PLACE_SITS.hunter.your_men_do_what_they_can_for', { itemName: itemName(it) }); } },
      { label: () => $t('wilds.PLACE_SITS.hunter.take_his_gear_and_leave_him'), run: X => { taleCheer(-4); const it = wildPiece(X.t); X.P.carried.push({ it }); return $t('wilds.PLACE_SITS.hunter.you_take_itemname_from_beside', { itemName: itemName(it) }); } },
      { need: withStaff('medicus'), label: (X, w) => $t('wilds.PLACE_SITS.hunter.name_your_medicus_sews_him_up_he', { name: w.name }), run: (X, w) => { placeTold(X, 1); const it = wildPiece(X.t); X.P.carried.push({ it }); return $t('wilds.PLACE_SITS.hunter.name_sews_him_up_by_torchlight', { name: w.name, itemName: itemName(it) }); } },
    ] },
  bones: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.bones.a_drift_of_bones'),
    text: () => $t('wilds.PLACE_SITS.bones.the_floor_is_deep_in_bones_and'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.bones.turn_the_bones_over_for_what_the'), run: X => { const c = placeCarry(X, 10); if (!chance(0.35)) return `${$t('wilds.PLACE_SITS.bones.it_is_ugly_work_it_turns_up_c', { c })}`; const g = placeUnlucky(); placeHurt(g, 0.15); return `${$t('wilds.PLACE_SITS.bones.it_turns_up_c_denarii_in_coin', { c, name: g.name })}`; } },
      { label: () => $t('wilds.PLACE_SITS.bones.leave_the_dead_alone'), run: () => $t('wilds.PLACE_SITS.bones.you_go_round_by_the_wall_and') },
      { need: withTrait('gravewise'), label: (X, g) => $t('wilds.PLACE_SITS.bones.name_knows_where_a_dead_man', { name: g.name }), run: (X, g) => `${$t('wilds.PLACE_SITS.bones.name_goes_straight_to_three', { name: g.name, placeCarry: placeCarry(X, 14) })}` },
    ] },
  outcast: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.outcast.an_old_one_alone'),
    text: X => $t('wilds.PLACE_SITS.outcast.an_old_place_beast_grey_at_the', { PLACE_BEAST: PLACE_BEAST[X.t - 1][0] }),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.outcast.kill_it_and_take_the_pelt'), run: X => `${$t('wilds.PLACE_SITS.outcast.it_dies_without_a_sound_the_pelt', { placeCarry: placeCarry(X, 6) })}` },
      { label: () => $t('wilds.PLACE_SITS.outcast.walk_round_it'), run: () => $t('wilds.PLACE_SITS.outcast.it_watches_you_go_by_and_puts') },
      { need: withTrait('beastslayer'), label: (X, g) => $t('wilds.PLACE_SITS.outcast.name_reads_it_you_learn_how', { name: g.name }), run: (X, g) => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return $t('wilds.PLACE_SITS.outcast.name_squats_and_looks_at_it_for', { name: g.name }); } },
    ] },
  pit: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.pit.a_hunters_pit'),
    text: () => $t('wilds.PLACE_SITS.pit.somebody_dug_a_pit_across_the'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.pit.cover_it_again_and_drive_the'), run: X => { taleTire(10); return placeThin(X) ? $t('wilds.PLACE_SITS.pit.you_roof_it_with_branches_and') : $t('wilds.PLACE_SITS.pit.you_roof_it_and_beat_the_cover'); } },
      { label: () => $t('wilds.PLACE_SITS.pit.pull_the_stakes_for_their_iron'), run: X => `${$t('wilds.PLACE_SITS.pit.they_are_good_iron_forged_for', { placeCarry: placeCarry(X, 5) })}` },
      { label: () => $t('wilds.PLACE_SITS.pit.leave_it_as_it_is'), run: () => $t('wilds.PLACE_SITS.pit.you_go_round_it') },
      { need: withClass('retiarius'), label: (X, g) => $t('wilds.PLACE_SITS.pit.name_hangs_his_net_over_it_in', { name: g.name }), run: (X, g) => (placeThin(X) ? $t('wilds.PLACE_SITS.pit.name_pegs_his_net_across_the', { name: g.name }) : $t('wilds.PLACE_SITS.pit.name_pegs_his_net_across_the_pit', { name: g.name })) },
    ] },
  water: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.water.where_they_drink'),
    text: () => $t('wilds.PLACE_SITS.water.a_seep_of_water_has_made_a_pool'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.water.count_the_prints_you_learn_how'), run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return $t('wilds.PLACE_SITS.water.it_takes_a_while_to_tell_one'); } },
      { label: () => $t('wilds.PLACE_SITS.water.fill_the_skins_and_let_the_men'), run: () => { taleTire(-8); return $t('wilds.PLACE_SITS.water.they_drink_and_wash_and_sit_with'); } },
      { need: withOrigin($t('wilds.PLACE_SITS.water.numidia'), $t('wilds.PLACE_SITS.water.germania')), label: (X, g) => $t('wilds.PLACE_SITS.water.name_tracked_for_his_living_once', { name: g.name }), run: (X, g) => { placeTold(X, 1); return $t('wilds.PLACE_SITS.water.name_is_gone_most_of_the_day_and', { name: g.name }); } },
    ] },
  altar: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.altar.an_altar_in_the_rock'),
    text: () => $t('wilds.PLACE_SITS.altar.long_ago_somebody_cut_a_niche_in'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.altar.leave_a_coin_of_your_own_10'), ok: () => G.denarii >= 10, run: () => { G.denarii -= 10; taleCheer(4); return $t('wilds.PLACE_SITS.altar.you_put_down_ten_denarii_among'); } },
      { label: () => $t('wilds.PLACE_SITS.altar.take_what_is_there_the_men_will'), run: X => { taleCheer(-3); return `${$t('wilds.PLACE_SITS.altar.it_comes_to_placecarry_denarii', { placeCarry: placeCarry(X, 8) })}`; } },
      { label: () => $t('wilds.PLACE_SITS.altar.touch_nothing'), run: () => $t('wilds.PLACE_SITS.altar.you_go_by') },
      { need: withTrait('blessed'), label: (X, g) => $t('wilds.PLACE_SITS.altar.name_whom_the_goddess_watches', { name: g.name }), run: (X, g) => { taleCheer(6); return $t('wilds.PLACE_SITS.altar.name_stands_before_the_niche', { name: g.name }); } },
    ] },
  fear: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.fear.the_sound_of_it'), who: () => fieldParty().slice().sort((a, b) => a.morale - b.morale)[0] || null,
    text: X => `${$t('wilds.PLACE_SITS.fear.from_somewhere_ahead_comes_a', { v: X.man ? X.man.name : $t('wilds.PLACE_SITS.fear.one_of_your_men') })}`,
    opts: [
      { label: () => $t('wilds.PLACE_SITS.fear.tell_him_he_may_walk_last_and_be'), run: X => { evMor(X.man, -5); return $t('wilds.PLACE_SITS.fear.he_walks_last_he_does_not_thank'); } },
      { label: () => $t('wilds.PLACE_SITS.fear.shame_him_before_the_others_it'), run: X => { if (chance(0.5)) { evMor(X.man, 10); return $t('wilds.PLACE_SITS.fear.he_goes_white_and_then_red_and'); } evMor(X.man, -12); taleCheer(-2); return $t('wilds.PLACE_SITS.fear.he_takes_it_with_his_eyes_on_the'); } },
      { need: X => fieldParty().find(g => g !== X.man && (g.traits.includes('lionheart') || g.traits.includes('steady'))) || null, label: (X, g) => $t('wilds.PLACE_SITS.fear.name_takes_him_by_the_arm_and', { name: g.name }), run: (X, g) => { evMor(X.man, 8); const sworn = X.man && makeBond(g, X.man, 'friend'); return $t('wilds.PLACE_SITS.fear.name_walks_beside_him_the_rest', { name: g.name, v: sworn ? $t('wilds.PLACE_SITS.fear.it_is_the_beginning_of_something') : $t('wilds.PLACE_SITS.fear.he_is_steadier_for_it') }); } },
    ] },
  smoke: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.smoke.a_chimney_in_the_rock'),
    text: () => $t('wilds.PLACE_SITS.smoke.a_draught_pulls_steadily_up_a'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.smoke.light_green_wood_and_smoke_them'), run: X => { taleTire(8); placeSoften(X, 0.15); return $t('wilds.PLACE_SITS.smoke.you_cut_green_stuff_until_dark'); } },
      { label: () => $t('wilds.PLACE_SITS.smoke.go_on_quietly'), run: () => $t('wilds.PLACE_SITS.smoke.you_leave_the_wind_alone') },
      { need: withOrigin($t('wilds.PLACE_SITS.smoke.britannia'), $t('wilds.PLACE_SITS.smoke.gaul')), label: (X, g) => $t('wilds.PLACE_SITS.smoke.name_knows_which_wood_makes_the', { name: g.name }), run: (X, g) => { placeSoften(X, 0.25); return $t('wilds.PLACE_SITS.smoke.name_will_have_nothing_but_yew', { name: g.name }); } },
    ] },
  dog: { in: 'lair', k: 'choice', title: $t('wilds.PLACE_SITS.dog.a_shepherds_dog'),
    text: () => $t('wilds.PLACE_SITS.dog.a_big_rough_coated_dog_stands'),
    opts: [
      { label: () => $t('wilds.PLACE_SITS.dog.feed_it_until_it_will_be_led_it'), run: X => { placeTold(X, 1); taleCheer(2); return $t('wilds.PLACE_SITS.dog.it_takes_half_the_day_and_most'); } },
      { label: () => $t('wilds.PLACE_SITS.dog.bury_the_man_the_dog_may_do_as'), run: () => { taleTire(6); taleCheer(3); G.fame += 1; return $t('wilds.PLACE_SITS.dog.you_cover_him_with_stones_and'); } },
      { label: () => $t('wilds.PLACE_SITS.dog.go_round'), run: () => $t('wilds.PLACE_SITS.dog.you_go_round_it_turns_to_watch') },
    ] },
};

Object.assign(PLACE_SITS, {
  // ---- to be settled, in a camp ----
  hostage: { in: 'camp', k: 'choice', title: $t('wilds.hostage.title.a_man_tied_to_a_wheel'),
    text: () => $t('wilds.hostage.text.a_young_man_is_tied_to_a_cart'),
    opts: [
      { label: () => $t('wilds.hostage.opts.cut_him_loose_and_send_him_down'), run: X => { favor('guild', 3); if (!chance(0.25)) return $t('wilds.hostage.opts.he_goes_down_the_track_bent'); placeRouse(X); return $t('wilds.hostage.opts.he_goes_down_the_track_at_a_run'); } },
      { label: () => $t('wilds.hostage.opts.leave_him_tied_until_it_is_over'), run: X => `${$t('wilds.hostage.opts.you_tell_him_to_sit_still_and_be', { placeCarry: placeCarry(X, 25) })}` },
      { label: () => $t('wilds.hostage.opts.ask_him_what_he_has_seen_from'), run: X => { placeTold(X, 1); return $t('wilds.hostage.opts.he_has_had_four_days_to_watch'); } },
    ] },
  sleeper: { in: 'camp', k: 'choice', title: $t('wilds.sleeper.title.a_lookout_asleep'),
    text: () => $t('wilds.sleeper.text.their_lookout_is_asleep_against'),
    opts: [
      { label: () => $t('wilds.sleeper.opts.cut_his_throat_the_fire_is_not'), run: X => { placeSoften(X, 0.12); return $t('wilds.sleeper.opts.nobody_blows_that_horn_the_men'); } },
      { label: () => $t('wilds.sleeper.opts.bind_and_gag_him_and_bring_him'), run: X => { placeSoften(X, 0.12); taleTire(5); return `${$t('wilds.sleeper.opts.he_wakes_with_a_hand_over_his', { placeCarry: placeCarry(X, 15) })}`; } },
      { need: withTrait('reaver'), label: (X, g) => $t('wilds.sleeper.opts.name_wakes_him_with_a_knife', { name: g.name }), run: (X, g) => { placeSoften(X, 0.12); placeTold(X, 2); return $t('wilds.sleeper.opts.name_has_done_this_before_the', { name: g.name }); } },
    ] },
  turncoat: { in: 'camp', k: 'choice', title: $t('wilds.turncoat.title.one_who_wants_out'),
    text: X => $t('wilds.turncoat.text.a_man_steps_out_of_the_brush', { v: 20 * X.t }),
    opts: [
      { label: X => $t('wilds.turncoat.opts.pay_him_v_denarii_you_learn_what', { v: 20 * X.t }), ok: X => G.denarii >= 20 * X.t, run: X => { G.denarii -= 20 * X.t; placeTold(X, 2); placeThin(X); return $t('wilds.turncoat.opts.he_counts_the_money_twice_tells'); } },
      { label: () => $t('wilds.turncoat.opts.take_him_along_at_spear_point'), run: X => { if (chance(0.5)) { placeTold(X, 1); return $t('wilds.turncoat.opts.he_leads_true_with_a_spear_at'); } placeRouse(X); return $t('wilds.turncoat.opts.at_the_first_bend_he_fills_his'); } },
      { label: () => $t('wilds.turncoat.opts.send_him_away'), run: () => $t('wilds.turncoat.opts.he_shrugs_and_goes_back_into_the') },
    ] },
  horses: { in: 'camp', k: 'choice', title: $t('wilds.horses.title.the_horse_lines'),
    text: () => $t('wilds.horses.text.their_horses_and_mules_are'),
    opts: [
      { label: () => $t('wilds.horses.opts.cut_the_lines_and_drive_the'), run: X => { placeSoften(X, 0.15); return $t('wilds.horses.opts.thirty_frightened_animals_go'); } },
      { label: () => $t('wilds.horses.opts.lead_two_mules_away_quietly_they'), run: X => `${$t('wilds.horses.opts.the_boy_is_looking_the_other_way', { placeCarry: placeCarry(X, 20) })}` },
      { label: () => $t('wilds.horses.opts.leave_them_the_boy_has_not_seen'), run: () => $t('wilds.horses.opts.you_go_by_on_the_far_side_of_the') },
      { need: withOrigin($t('wilds.PLACE_SITS.water.numidia'), $t('wilds.horses.opts.thrace')), label: (X, g) => $t('wilds.horses.opts.name_grew_up_among_horses_he', { name: g.name }), run: (X, g) => { placeSoften(X, 0.08); return `${$t('wilds.horses.opts.name_walks_in_among_them', { name: g.name, placeCarry: placeCarry(X, 32) })}`; } },
    ] },
  wine: { in: 'camp', k: 'choice', title: $t('wilds.wine.title.the_wine'),
    text: () => $t('wilds.wine.text.a_cart_of_wine_jars_taken_off'),
    opts: [
      { label: () => $t('wilds.wine.opts.let_your_men_have_a_jar_their'), run: () => { taleCheer(6); taleTire(8); return $t('wilds.wine.opts.one_jar_goes_round_and_then_a'); } },
      { label: () => $t('wilds.wine.opts.leave_it_and_come_at_them_late'), run: X => { placeWeek(); placeSoften(X, 0.2); return $t('wilds.wine.opts.you_lie_up_in_the_bracken_and'); } },
      { need: withStaff('medicus'), label: (X, w) => $t('wilds.wine.opts.name_your_medicus_has_poppy_in', { name: w.name }), run: (X, w) => { placeSoften(X, 0.3); return $t('wilds.wine.opts.name_lifts_each_seal_with_a_hot', { name: w.name }); } },
    ] },
  pen: { in: 'camp', k: 'choice', title: $t('wilds.pen.title.villagers_in_a_pen'),
    text: () => $t('wilds.pen.text.six_villagers_are_penned_in_a'),
    opts: [
      { label: () => $t('wilds.pen.opts.break_the_pen_now_they_scatter'), run: X => { G.fame += 2; favor('temple', 2); placeRouse(X); return $t('wilds.pen.opts.they_go_in_six_directions_and'); } },
      { label: () => $t('wilds.pen.opts.tell_them_to_lie_still_until_it'), run: X => { X.P.carried.push({ favor: ['temple', 3] }); return $t('wilds.pen.opts.they_lie_down_in_the_straw_and'); } },
      { need: () => (G.roster.length < capacity() ? { name: $t('wilds.pen.opts.one_of_them') } : null), label: () => $t('wilds.pen.opts.one_of_them_a_smiths_son_asks'), run: X => { const g = placeRecruit(X, $t('wilds.pen.opts.taken_out_of_an_outlaws_slave')); return `${$t('wilds.pen.opts.you_cut_him_loose_and_put_a_dead', { name: g.name, name2: CLASSES[g.cls].name })}`; } },
    ] },
  cook: { in: 'camp', k: 'choice', title: $t('wilds.cook.title.the_cook'),
    text: () => $t('wilds.cook.text.an_old_woman_is_stirring_a_pot'),
    opts: [
      { label: X => $t('wilds.cook.opts.give_her_silver_v_denarii_you', { v: 10 * X.t }), ok: X => G.denarii >= 10 * X.t, run: X => { G.denarii -= 10 * X.t; placeTold(X, 2); return $t('wilds.cook.opts.she_tells_you_how_many_and_who'); } },
      { label: () => $t('wilds.cook.opts.eat_what_she_offers_and_say'), run: () => { taleTire(-6); return $t('wilds.cook.opts.it_is_mutton_and_it_is_good_they'); } },
      { label: () => $t('wilds.cook.opts.threaten_her_she_may_talk_or'), run: X => { if (chance(0.5)) { placeTold(X, 1); return $t('wilds.cook.opts.she_looks_at_the_sword_and_tells'); } placeRouse(X); return $t('wilds.cook.opts.she_screams_like_a_kite_they'); } },
      { need: withStaff('cook'), label: (X, w) => $t('wilds.cook.opts.name_your_cook_tastes_the_pot', { name: w.name }), run: (X, w) => { placeTold(X, 2); taleTire(-4); return $t('wilds.cook.opts.name_tastes_it_makes_a_face_and', { name: w.name }); } },
    ] },
  tallies: { in: 'camp', k: 'choice', title: $t('wilds.tallies.title.tally_sticks'),
    text: () => $t('wilds.tallies.text.in_a_lean_to_are_bundles_of'),
    opts: [
      { label: () => $t('wilds.tallies.opts.take_them_to_the_magistrate_if'), run: X => { X.P.carried.push({ favor: ['magistrate', 4] }); return $t('wilds.tallies.opts.they_go_into_a_sack_the'); } },
      { label: () => $t('wilds.tallies.opts.take_them_to_the_guild_who_will'), run: X => `${$t('wilds.tallies.opts.they_go_into_a_sack_the_guild', { placeCarry: placeCarry(X, 25) })}` },
      { label: () => $t('wilds.tallies.opts.burn_them_here'), run: () => $t('wilds.tallies.opts.they_burn_well_nobody_will_ever') },
      { need: withStaff('dispensator'), label: (X, w) => $t('wilds.tallies.opts.name_your_steward_reads_the', { name: w.name }), run: (X, w) => `${$t('wilds.tallies.opts.name_runs_his_thumb_down_the', { name: w.name, placeCarry: placeCarry(X, 40) })}` },
    ] },
  wounded: { in: 'camp', k: 'choice', title: $t('wilds.wounded.title.one_of_theirs_hurt'),
    text: () => $t('wilds.wounded.text.a_man_lies_in_a_lean_to_with_a'),
    opts: [
      { label: () => $t('wilds.wounded.opts.finish_him'), run: () => $t('wilds.wounded.opts.it_is_a_kindness_of_a_sort') },
      { label: () => $t('wilds.wounded.opts.ask_him_who_leads_here_and_how'), run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return $t('wilds.wounded.opts.he_owes_them_nothing_he_tells'); } },
      { need: X => (G.roster.length < capacity() ? withStaff('medicus')(X) : null), label: (X, w) => $t('wilds.wounded.opts.name_your_medicus_cleans_the', { name: w.name }), run: (X, w) => { const g = placeRecruit(X, $t('wilds.wounded.opts.an_outlaw_left_to_die_by_his_own')); g.injury = 4; g.hp = Math.round(maxHp(g) * 0.4); g.morale = 45; return `${$t('wilds.wounded.opts.name_cuts_and_washes_and_binds', { name: w.name, name2: g.name })}`; } },
    ] },
  laverna: { in: 'camp', k: 'choice', title: $t('wilds.laverna.title.the_thieves_altar'),
    text: () => $t('wilds.laverna.text.they_have_set_up_a_stone_to_the'),
    opts: [
      { label: () => $t('wilds.laverna.opts.take_it_all_the_men_are_uneasy'), run: X => { taleCheer(-2); return `${$t('wilds.laverna.opts.it_comes_to_placecarry_denarii', { placeCarry: placeCarry(X, 14) })}`; } },
      { label: () => $t('wilds.laverna.opts.take_only_the_priests_things_for'), run: X => { X.P.carried.push({ favor: ['temple', 3] }); return $t('wilds.laverna.opts.you_take_the_headband_and_the'); } },
      { label: () => $t('wilds.laverna.opts.leave_it'), run: () => $t('wilds.laverna.opts.you_leave_her_what_is_hers') },
      { need: withTrait('blessed'), label: (X, g) => $t('wilds.laverna.opts.name_whom_the_goddess_watches', { name: g.name }), run: (X, g) => { taleCheer(2); return `${$t('wilds.laverna.opts.name_pours_a_little_wine_at_the', { name: g.name, placeCarry: placeCarry(X, 14) })}`; } },
    ] },
  ring: { in: 'camp', k: 'choice', title: $t('wilds.ring.title.a_fight_in_a_ring'),
    text: () => $t('wilds.ring.text.in_a_hollow_two_of_them_are'),
    opts: [
      { label: () => $t('wilds.ring.opts.go_round_while_they_are_busy'), run: () => $t('wilds.ring.opts.you_go_round_somebody_wins_by') },
      { label: () => $t('wilds.ring.opts.rush_them_a_fight_here_and_now'), run: X => { const foes = wildMen(X.t, Math.max(1, Math.round(wildCount(X.t) * PLACE_OUTLIERS))); foes.forEach(f => { f.hp = Math.round(f.hp * 0.8); }); placeThin(X); return placeFight(X.s, $t('wilds.ring.opts.the_men_at_the_ring'), foes); } },
      { need: withTrait('pitfighter', 'duelist'), label: (X, g) => $t('wilds.ring.opts.name_walks_into_the_ring_and', { name: g.name }), run: (X, g) => { placeThin(X); return placeFight(X.s, $t('wilds.ring.opts.the_winner_of_the_ring'), wildMen(X.t, 1, 3), { solo: g.id }); } },
    ] },
  soldier: { in: 'camp', k: 'choice', title: $t('wilds.soldier.title.a_soldier_among_them'),
    text: X => $t('wilds.soldier.text.one_of_them_wears_a_legionarys', { v: 50 * X.t }),
    opts: [
      { label: X => $t('wilds.soldier.opts.pay_him_v_denarii_he_joins_your', { v: 50 * X.t }), ok: X => G.denarii >= 50 * X.t && G.roster.length < capacity(), run: X => { G.denarii -= 50 * X.t; placeThin(X); const g = placeRecruit(X, $t('wilds.soldier.opts.a_deserter_from_the_garrison_who')); return `${$t('wilds.soldier.opts.he_bites_one_coin_and_falls_in', { name: g.name })}`; } },
      { label: () => $t('wilds.soldier.opts.take_him_to_the_magistrate_as_a'), run: X => { const c = placeCarry(X, 15); X.P.carried.push({ favor: ['magistrate', 2] }); placeThin(X); return `${$t('wilds.soldier.opts.he_is_bound_before_he', { c })}`; } },
      { label: () => $t('wilds.soldier.opts.send_him_back_to_his_fire'), run: () => $t('wilds.soldier.opts.he_spits_and_goes_back') },
      { need: X => (G.roster.length < capacity() ? withTrait('disciplined', 'drillmaster')(X) : null), ok: X => G.denarii >= 25 * X.t, label: (X, g) => $t('wilds.soldier.opts.name_talks_to_him_as_one_who_has', { name: g.name, v: 25 * X.t }), run: (X, g) => { G.denarii -= 25 * X.t; placeThin(X); const m = placeRecruit(X, $t('wilds.soldier.opts.a_deserter_from_the_garrison')); makeBond(g, m, 'friend'); return `${$t('wilds.soldier.opts.name_asks_him_which_century_and', { name: g.name, name2: m.name })}`; } },
    ] },

  // ---- to be settled, in a ruin ----
  door: { in: 'ruin', k: 'choice', title: $t('wilds.door.title.a_sealed_door'),
    text: () => $t('wilds.door.text.a_side_door_has_been_sealed_with'),
    opts: [
      { label: () => $t('wilds.door.opts.break_it_open_what_is_behind_it'), run: X => { taleCheer(-3); return `${$t('wilds.door.opts.behind_it_is_a_closet_of_plate', { placeCarry: placeCarry(X, 16) })}`; } },
      { label: () => $t('wilds.door.opts.leave_it_sealed'), run: () => $t('wilds.door.opts.you_leave_it_as_it_was_meant_to') },
      { need: withTrait('gravewise'), label: (X, g) => $t('wilds.door.opts.name_knows_how_such_doors_were', { name: g.name }), run: (X, g) => `${$t('wilds.door.opts.name_finds_the_pin_in_the_lintel', { name: g.name, placeCarry: placeCarry(X, 20) })}` },
    ] },
  trapped: { in: 'ruin', k: 'choice', title: $t('wilds.trapped.title.a_man_under_a_lintel'),
    text: () => $t('wilds.trapped.text.a_tomb_robber_lies_with_his_leg'),
    opts: [
      { label: () => $t('wilds.trapped.opts.lift_it_off_him_he_can_tell_you'), run: X => { taleTire(6); placeTold(X, 1); return $t('wilds.trapped.opts.it_takes_six_men_and_a_beam_he'); } },
      { label: () => $t('wilds.trapped.opts.take_his_sack_and_leave_him_the'), run: X => { taleCheer(-3); return `${$t('wilds.trapped.opts.there_are_placecarry_denarii_of', { placeCarry: placeCarry(X, 12) })}`; } },
      { label: () => $t('wilds.trapped.opts.leave_him_and_his_sack'), run: () => $t('wilds.trapped.opts.you_step_over_him') },
      { need: withTrait('brute'), label: (X, g) => $t('wilds.trapped.opts.name_lifts_it_alone_the_man_will', { name: g.name }), run: (X, g) => { placeTold(X, 2); return $t('wilds.trapped.opts.name_takes_the_lintel_in_both', { name: g.name }); } },
    ] },
  mosaic: { in: 'ruin', k: 'choice', title: $t('wilds.mosaic.title.a_floor_that_is_a_map'),
    text: () => $t('wilds.mosaic.text.the_floor_of_this_room_is_a'),
    opts: [
      { label: () => $t('wilds.mosaic.opts.copy_it_onto_a_tablet_you_learn'), run: X => { placeTold(X, 1); return $t('wilds.mosaic.opts.it_takes_an_hour_to_copy_some_of'); } },
      { label: () => $t('wilds.mosaic.opts.prise_out_the_gilded_pieces_the'), run: X => `${$t('wilds.mosaic.opts.the_gilt_pieces_come_up_with_a', { placeCarry: placeCarry(X, 12) })}` },
      { need: withOrigin($t('wilds.mosaic.opts.greece')), label: (X, g) => $t('wilds.mosaic.opts.name_can_read_the_words_you', { name: g.name }), run: (X, g) => { const S = placeShape(X.s); placeTold(X, 1); X.P.known[S.heart] = 2; return $t('wilds.mosaic.opts.name_reads_them_aloud_the_bath', { name: g.name }); } },
    ] },
  legionary: { in: 'ruin', k: 'choice', title: $t('wilds.legionary.title.a_soldier_unburied'),
    text: () => $t('wilds.legionary.text.a_man_in_a_soldiers_harness_sits'),
    opts: [
      { label: () => $t('wilds.legionary.opts.bury_him_as_he_would_have_wished'), run: () => { taleTire(5); taleCheer(4); return $t('wilds.legionary.opts.you_lay_him_under_stones_with_a'); } },
      { label: () => $t('wilds.legionary.opts.take_what_he_carried_the_men_do'), run: X => { taleCheer(-2); const it = wildPiece(X.t); X.P.carried.push({ it }); return $t('wilds.legionary.opts.the_leather_is_dust_but_the', { itemName: itemName(it) }); } },
      { label: () => $t('wilds.legionary.opts.leave_him_as_he_is'), run: () => $t('wilds.legionary.opts.you_go_by_and_nobody_looks_at') },
    ] },
  squatters: { in: 'ruin', k: 'choice', title: $t('wilds.squatters.title.people_living_in_the_vault'),
    text: () => $t('wilds.squatters.text.a_family_is_living_in_the_vault'),
    opts: [
      { label: () => $t('wilds.squatters.opts.let_them_be_and_ask_only_what'), run: X => { placeTold(X, 1); return $t('wilds.squatters.opts.the_woman_answers_for_him_they'); } },
      { label: () => $t('wilds.squatters.opts.give_them_bread_and_go_on'), run: () => { taleCheer(2); return $t('wilds.squatters.opts.the_children_eat_it_before_you'); } },
      { label: () => $t('wilds.squatters.opts.take_them_to_the_magistrate_when'), run: X => { taleCheer(-4); return `${$t('wilds.squatters.opts.they_come_along_roped_together', { placeCarry: placeCarry(X, 12) })}`; } },
    ] },
  idol: { in: 'ruin', k: 'choice', title: $t('wilds.idol.title.a_god_in_a_niche'),
    text: () => $t('wilds.idol.text.a_household_god_of_bronze_a_hand'),
    opts: [
      { label: () => $t('wilds.idol.opts.take_it_it_may_sit_badly_with'), run: X => { const c = placeCarry(X, 14), bad = chance(0.3); if (bad) taleCheer(-3); return `${$t('wilds.idol.opts.it_is_worth_c_denarii_v', { c, v: bad ? $t('wilds.idol.opts.one_of_the_men_swears_it_turned') : '' })}`; } },
      { label: () => $t('wilds.idol.opts.leave_it_an_offering_5_denarii'), ok: () => G.denarii >= 5, run: () => { G.denarii -= 5; taleCheer(3); return $t('wilds.idol.opts.five_denarii_go_into_the_niche'); } },
      { label: () => $t('wilds.laverna.opts.leave_it'), run: () => $t('wilds.idol.opts.it_watches_you_go') },
      { need: withTrait('blessed'), label: (X, g) => $t('wilds.idol.opts.name_whom_the_goddess_watches', { name: g.name }), run: (X, g) => { taleCheer(3); return `${$t('wilds.idol.opts.name_speaks_to_it_for_a_while', { name: g.name, placeCarry: placeCarry(X, 14) })}`; } },
    ] },
  vintage: { in: 'ruin', k: 'choice', title: $t('wilds.vintage.title.wine_forty_years_old'),
    text: () => $t('wilds.vintage.text.the_cellar_is_dry_and_one_rack'),
    opts: [
      { label: () => $t('wilds.vintage.opts.broach_one_their_spirits_rise_a'), run: () => { taleCheer(6); if (!chance(0.25)) return $t('wilds.vintage.opts.it_has_turned_to_something_like'); const g = placeUnlucky(); placeHurt(g, 0.1); return `${$t('wilds.vintage.opts.most_of_it_is_like_honey_and', { name: g.name })}`; } },
      { label: () => $t('wilds.vintage.opts.carry_out_what_four_men_can_lift'), run: X => { taleTire(8); return `${$t('wilds.vintage.opts.four_jars_slung_on_spear_shafts', { placeCarry: placeCarry(X, 20) })}`; } },
      { label: () => $t('wilds.laverna.opts.leave_it'), run: () => $t('wilds.vintage.opts.you_leave_it_for_the_next_forty') },
      { need: withStaff('cook'), label: (X, w) => $t('wilds.vintage.opts.name_your_cook_knows_by_the_seal', { name: w.name }), run: (X, w) => { taleCheer(6); return `${$t('wilds.vintage.opts.name_taps_each_seal_and_smells', { name: w.name, placeCarry: placeCarry(X, 20) })}`; } },
    ] },
  dome: { in: 'ruin', k: 'choice', title: $t('wilds.dome.title.a_room_that_whispers'),
    text: () => $t('wilds.dome.text.the_room_is_round_and_domed_and'),
    opts: [
      { label: () => $t('wilds.dome.opts.listen_you_learn_how_strong_the'), run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return $t('wilds.dome.opts.you_stand_a_long_time_with_your'); } },
      { label: () => $t('wilds.dome.opts.shout_into_it_it_will_sound_like'), run: X => { if (chance(0.5) && placeThin(X)) return $t('wilds.dome.opts.your_voice_goes_into_the_hill'); placeRouse(X); return $t('wilds.dome.opts.your_voice_goes_into_the_hill_2'); } },
      { need: withTrait('watchful'), label: (X, g) => $t('wilds.dome.opts.name_counts_them_by_their_voices', { name: g.name }), run: (X, g) => { placeTold(X, 2); return $t('wilds.dome.opts.name_listens_with_his_eyes_shut', { name: g.name }); } },
    ] },
  diggers: { in: 'ruin', k: 'choice', title: $t('wilds.diggers.title.others_digging'),
    text: () => $t('wilds.diggers.text.three_men_from_the_town_are'),
    opts: [
      { label: () => $t('wilds.diggers.opts.let_them_dig_for_a_share_of_what'), run: X => `${$t('wilds.diggers.opts.they_pay_to_be_left_alone', { placeCarry: placeCarry(X, 10) })}` },
      { label: () => $t('wilds.diggers.opts.drive_them_off_a_fight_here_and'), run: X => placeFight(X.s, $t('wilds.diggers.opts.the_diggers'), wildMen(Math.max(1, X.t - 1), 2)) },
      { need: withTrait('travelled'), label: (X, g) => $t('wilds.diggers.opts.name_knows_their_leader_from_the', { name: g.name }), run: (X, g) => { placeTold(X, 1); return $t('wilds.diggers.opts.name_calls_one_of_them_by_his', { name: g.name }); } },
    ] },
  chest: { in: 'ruin', k: 'choice', title: $t('wilds.chest.title.a_box_bolted_to_the_floor'),
    text: () => $t('wilds.chest.text.an_iron_bound_box_is_bolted_to'),
    opts: [
      { label: () => $t('wilds.chest.opts.force_it_whoever_puts_his_hand'), run: X => { const c = placeCarry(X, 18); if (!chance(0.5)) return `${$t('wilds.chest.opts.the_lid_comes_up_on_the_third', { c })}`; const g = placeUnlucky(); placeWound(g, rint(1, 2), 'arm'); return `${$t('wilds.chest.opts.the_lid_comes_up_c_denarii_so', { c, name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' })}`; } },
      { label: () => $t('wilds.laverna.opts.leave_it'), run: () => $t('wilds.chest.opts.you_leave_it_bolted_to_its_floor') },
      { need: withTrait('keen'), label: (X, g) => $t('wilds.chest.opts.name_sees_what_the_little_hole', { name: g.name }), run: (X, g) => `${$t('wilds.chest.opts.name_plugs_the_hole_before', { name: g.name, placeCarry: placeCarry(X, 18) })}` },
    ] },
  cistern: { in: 'ruin', k: 'choice', title: $t('wilds.cistern.title.something_in_the_water'),
    text: () => $t('wilds.cistern.text.a_cistern_lies_open_under_a_hole'),
    opts: [
      { label: () => $t('wilds.cistern.opts.send_a_man_down_for_it_cold_he'), run: X => { const g = placeUnlucky(); placeHurt(g, 0.08); return chance(0.6) ? `${$t('wilds.cistern.opts.name_goes_down_three_times_and', { name: g.name, placeCarry: placeCarry(X, 14) })}` : `${$t('wilds.cistern.opts.name_goes_down_three_times_and_2', { name: g.name })}`; } },
      { label: () => $t('wilds.laverna.opts.leave_it'), run: () => $t('wilds.cistern.opts.whatever_it_is_it_can_stay_there') },
      { need: withClass('retiarius'), label: (X, g) => $t('wilds.cistern.opts.name_drags_the_bottom_with_his', { name: g.name }), run: (X, g) => { const c = placeCarry(X, 14), it = chance(0.5) ? wildPiece(X.t) : null; if (it) X.P.carried.push({ it }); return `${$t('wilds.cistern.opts.name_casts_three_times_and', { name: g.name, c, v: it ? $t('wilds.cistern.opts.and_itemname', { itemName: itemName(it) }) : '' })}`; } },
    ] },
  lamp: { in: 'ruin', k: 'choice', title: $t('wilds.lamp.title.a_lamp_burning'),
    text: () => $t('wilds.lamp.text.in_a_room_deep_in_the_place_a'),
    opts: [
      { label: () => $t('wilds.lamp.opts.put_it_out_and_wait_in_the_dark'), run: X => { placeWeek(); return placeThin(X) ? $t('wilds.lamp.opts.on_the_fourth_night_somebody') : $t('wilds.lamp.opts.you_wait_the_week_out_in_the'); } },
      { label: () => $t('wilds.lamp.opts.leave_it_burning_and_go_on'), run: () => $t('wilds.lamp.opts.you_leave_it_as_you_found_it') },
      { need: withTrait('keen', 'watchful'), label: (X, g) => $t('wilds.lamp.opts.name_follows_the_drips_of_oil_on', { name: g.name }), run: (X, g) => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeBook(X.P.sid).seen[S.heart] = 1; return $t('wilds.lamp.opts.name_goes_off_bent_double_with_a', { name: g.name }); } },
    ] },

  // ---- how a bounty is come at ----
  spoor: { in: 'hunt', k: 'choice', title: $t('wilds.spoor.title.the_trail'),
    text: () => `${$t('wilds.spoor.text.the_trail_is_plain_now_prints_a', { v: G.bounty ? G.bounty.name : $t('wilds.spoor.text.the_beast') })}`,
    opts: [
      { label: () => $t('wilds.spoor.opts.go_straight_in_in_line_while_the'), run: () => $t('wilds.spoor.opts.you_form_them_up_and_go_in') },
      { label: () => $t('wilds.spoor.opts.bait_a_clearing_and_wait_for_it'), run: X => { placeWeek(); placeSoften(X, 0.2); return $t('wilds.spoor.opts.you_stake_a_goat_in_a_clearing'); } },
      { need: withTrait('beastslayer'), label: (X, g) => $t('wilds.spoor.opts.name_finds_where_it_lies_up_at', { name: g.name }), run: (X, g) => { placeSoften(X, 0.3); return $t('wilds.spoor.opts.name_goes_ahead_alone_and_comes', { name: g.name }); } },
    ] },
  watchfire: { in: 'hunt', k: 'choice', title: $t('wilds.watchfire.title.their_fire'),
    text: () => `${$t('wilds.watchfire.text.from_the_ridge_you_can_see_their', { v: G.bounty ? G.bounty.name : $t('wilds.watchfire.text.the_men_you_came_for') })}`,
    opts: [
      { label: () => $t('wilds.watchfire.opts.go_down_now_openly_and_call_them'), run: () => $t('wilds.watchfire.opts.you_go_down_the_hill_in_line_in') },
      { label: () => $t('wilds.watchfire.opts.wait_for_the_night_they_drink_a'), run: X => { placeWeek(); placeSoften(X, 0.2); return $t('wilds.watchfire.opts.you_watch_them_for_six_nights_on'); } },
      { need: withTrait('reaver'), label: (X, g) => $t('wilds.watchfire.opts.name_knows_how_such_men_post_a', { name: g.name }), run: (X, g) => { placeThin(X); placeSoften(X, 0.1); return $t('wilds.watchfire.opts.name_is_gone_an_hour_and_comes', { name: g.name }); } },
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
    way: [[$t('wilds.PLACE_MADE.hold.the_causeway'), $t('wilds.PLACE_MADE.hold.the_way_through_the_reed_beds')], [$t('wilds.PLACE_MADE.hold.the_gate_into_the_yard')], [$t('wilds.PLACE_MADE.hold.the_back_of_the_yard'), $t('wilds.PLACE_MADE.hold.the_gap_by_the_store_sheds')], [$t('wilds.PLACE_MADE.hold.the_cellar_hatch'), $t('wilds.PLACE_MADE.hold.the_door_of_the_hall')], [$t('wilds.PLACE_MADE.hold.the_lane_behind_the_hall')], [$t('wilds.PLACE_MADE.hold.the_stair_up_into_the_hall')], [$t('wilds.PLACE_MADE.hold.the_hall_itself')], []],
    row: [0, -0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0],
    nodes: [
      { k: 'mouth', mouth: $t('wilds.PLACE_MADE.hold.a_wooden_fort_stands_on_an') },
      { k: 'fight', fight: $t('wilds.PLACE_MADE.hold.the_gate_at_the_end_of_the'), on: $t('wilds.PLACE_MADE.hold.the_gate_is_yours_and_the'), foes: () => wildMen(4, 3, 4) },
      { k: 'hazard', id: 'holdReeds', on: $t('wilds.PLACE_MADE.hold.you_are_under_the_palisade_wet') },
      { k: 'choice', id: 'holdPen', on: $t('wilds.PLACE_MADE.hold.you_are_in_the_yard_of_the') },
      { k: 'find', id: 0, on: $t('wilds.PLACE_MADE.hold.you_are_among_the_store_sheds') },
      { k: 'choice', id: 'holdCellar', on: $t('wilds.PLACE_MADE.hold.you_are_in_the_cellar_under_the') },
      { k: 'fight', fight: $t('wilds.PLACE_MADE.hold.the_door_of_the_hall_his_house'), on: $t('wilds.PLACE_MADE.hold.the_door_of_the_hall_stands_open'), foes: () => wildMen(4, 3, 6) },
      { k: 'heart', heart: `${$t('wilds.PLACE_MADE.hold.the_hall_a_long_fire_a_high_seat')}`,
        foes: () => { const boss = makeEnemy(CHIEF_BUDGET, 4); boss.name = $t('wilds.PLACE_MADE.hold.crixos_one_eye'); boss.gear = null; boss.outlaw = true; boss.traits = ['brute', 'ironhide', 'killer', 'lionheart']; boss.hp = maxHp(boss); return [boss].concat(wildMen(4, 5, 4)); } },
    ] },
  barrow: { like: 'ruin', look: [0, 0, 1, 2, 3, 4, 5, 6, 0],
    to: [[1, 2], [3], [3, 4], [5], [6], [7], [7], [8], []],
    way: [[$t('wilds.PLACE_MADE.barrow.the_path_between_the_stones'), $t('wilds.PLACE_MADE.barrow.the_hollow_behind_the_mound')], [$t('wilds.PLACE_MADE.barrow.the_door_of_the_mound')], [$t('wilds.PLACE_MADE.barrow.the_way_round_to_the_door'), $t('wilds.PLACE_MADE.barrow.the_robbers_shaft')], [$t('wilds.PLACE_MADE.barrow.the_passage_into_the_hill')], [$t('wilds.PLACE_MADE.barrow.the_crawl_at_the_bottom')], [$t('wilds.PLACE_MADE.barrow.the_inner_door')], [$t('wilds.PLACE_MADE.barrow.the_gap_into_the_hall')], [$t('wilds.PLACE_MADE.barrow.the_last_door')], []],
    row: [0, -0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0, 0],
    nodes: [
      { k: 'mouth', mouth: $t('wilds.PLACE_MADE.barrow.at_the_end_of_the_hill_road') },
      { k: 'fight', fight: $t('wilds.PLACE_MADE.barrow.between_the_stones_a_fire_is'), on: $t('wilds.PLACE_MADE.barrow.the_watch_fire_burns_on_with'), foes: () => barrowKin(2) },
      { k: 'choice', id: 'barrowPens', on: $t('wilds.PLACE_MADE.barrow.you_are_behind_the_mound_by_the') },
      { k: 'fight', fight: $t('wilds.PLACE_MADE.barrow.the_door_of_the_mound_two_stones'), on: $t('wilds.PLACE_MADE.barrow.the_door_of_the_mound_stands'), foes: () => barrowKin(2).concat(wildBeasts(5).slice(0, 1)) },
      { k: 'hazard', id: 'barrowShaft', on: $t('wilds.PLACE_MADE.barrow.you_are_at_the_bottom_of_the') },
      { k: 'hazard', id: 'barrowKings', on: $t('wilds.PLACE_MADE.barrow.you_are_at_the_end_of_the') },
      { k: 'find', id: 0, on: $t('wilds.PLACE_MADE.barrow.you_are_in_the_side_chamber') },
      { k: 'choice', id: 'barrowLamps', on: $t('wilds.PLACE_MADE.barrow.you_are_in_the_hall_of_shields') },
      { k: 'heart', heart: `${$t('wilds.PLACE_MADE.barrow.the_kings_chamber_he_lies_on_a')}`,
        foes: () => [questBoss(5, $t('wilds.PLACE_MADE.barrow.cunomor'), { boost: 6, traits: ['lionheart'] })].concat(barrowKin(4), wildBeasts(5).slice(0, 2)) },
    ] },
};
Object.assign(PLACE_SITS, {
  holdReeds: { in: 'hold', k: 'hazard', title: $t('wilds.holdReeds.title.the_reed_beds'),
    text: () => $t('wilds.holdReeds.text.there_is_another_way_onto_the'),
    opts: [
      { label: () => $t('wilds.holdReeds.opts.wade_it_tiring_and_they_bleed'), run: () => { taleTire(12); fieldParty().forEach(g => placeHurt(g, 0.06)); return $t('wilds.holdReeds.opts.it_takes_half_the_night_they'); } },
      { label: () => $t('wilds.holdReeds.opts.cut_reeds_and_lay_a_path_of'), run: () => { placeWeek(); return $t('wilds.holdReeds.opts.you_cut_and_bind_and_lay_by'); } },
      { need: withTrait('fleet'), label: (X, g) => $t('wilds.holdReeds.opts.name_finds_the_fishers_planks_a', { name: g.name }), run: (X, g) => $t('wilds.holdReeds.opts.name_goes_ahead_feeling_with_his', { name: g.name }) },
    ] },
  holdPen: { in: 'hold', k: 'choice', title: $t('wilds.holdPen.title.the_pen_in_the_yard'),
    text: () => $t('wilds.holdPen.text.in_the_middle_of_the_yard_is_a'),
    opts: [
      { label: () => $t('wilds.holdPen.opts.break_it_open_and_let_them_take'), run: X => { placeThin(X); const a = placeUnlucky(), b = placeUnlucky(); placeHurt(a, 0.1); if (b !== a) placeHurt(b, 0.1); return $t('wilds.holdPen.opts.they_come_out_of_the_pen_like'); } },
      { label: () => $t('wilds.holdPen.opts.tell_them_to_keep_down_until_it'), run: X => { X.P.carried.push({ favor: ['guild', 3] }); return $t('wilds.holdPen.opts.they_get_down_in_the_straw_if'); } },
      { label: () => $t('wilds.holdPen.opts.leave_them_they_are_not_what_you'), run: () => { taleCheer(-3); return $t('wilds.holdPen.opts.you_go_past_the_pen_they_watch'); } },
    ] },
  holdCellar: { in: 'hold', k: 'choice', title: $t('wilds.holdCellar.title.a_man_in_the_cellar'),
    text: () => $t('wilds.holdCellar.text.under_the_hall_is_a_cellar_and'),
    opts: [
      { label: () => $t('wilds.holdCellar.opts.strike_off_his_chain_and_hear'), run: X => { const S = placeShape(X.s); X.P.known[S.heart] = 2; placeSoften(X, 0.1); return $t('wilds.holdCellar.opts.he_tells_it_all_in_a_whisper'); } },
      { label: () => $t('wilds.holdCellar.opts.leave_him_chained_until_it_is'), run: () => $t('wilds.holdCellar.opts.you_tell_him_to_wait_he_has_had') },
    ] },
  barrowPens: { in: 'barrow', k: 'choice', title: $t('wilds.barrowPens.title.the_beast_pens'),
    text: () => $t('wilds.barrowPens.text.behind_the_mound_are_pens_of'),
    opts: [
      { label: () => $t('wilds.barrowPens.opts.kill_the_lions_in_their_pens_the'), run: X => { barrowNoLions(X); placeRouse(X); return $t('wilds.barrowPens.opts.it_is_butchers_work_done_with'); } },
      { label: () => $t('wilds.barrowPens.opts.catch_the_boy_and_go_on_quietly'), run: () => $t('wilds.barrowPens.opts.he_bites_and_then_he_is_quiet') },
      { need: withTrait('beastslayer'), label: (X, g) => $t('wilds.barrowPens.opts.name_opens_the_pens_on_the_far', { name: g.name }), run: (X, g) => { barrowNoLions(X); return $t('wilds.barrowPens.opts.name_lifts_the_hurdles_on_the', { name: g.name }); } },
    ] },
  barrowShaft: { in: 'barrow', k: 'hazard', title: $t('wilds.barrowShaft.title.the_robbers_shaft'),
    text: () => $t('wilds.barrowShaft.text.on_the_north_side_somebody_once'),
    opts: [
      { label: () => $t('wilds.barrowShaft.opts.go_down_on_your_own_rope_a_man'), run: () => { if (!chance(0.5)) return $t('wilds.barrowShaft.opts.they_go_down_hand_under_hand_and'); const g = placeUnlucky(); placeHurt(g, 0.3); placeWound(g, rint(2, 3)); return `${$t('wilds.barrowShaft.opts.the_rope_holds_name_s_hands_do', { name: g.name, injury: g.injury })}`; } },
      { label: () => $t('wilds.barrowShaft.opts.timber_it_and_build_a_ladder_a'), run: () => { placeWeek(); return $t('wilds.barrowShaft.opts.you_cut_pine_on_the_fell_and'); } },
      { need: withTrait('fleet'), label: (X, g) => $t('wilds.barrowShaft.opts.name_goes_down_first_and_makes', { name: g.name }), run: (X, g) => $t('wilds.barrowShaft.opts.name_goes_down_like_a_spider', { name: g.name }) },
    ] },
  barrowKings: { in: 'barrow', k: 'hazard', title: $t('wilds.barrowKings.title.the_passage_of_the_kings'),
    text: () => $t('wilds.barrowKings.text.the_passage_runs_straight_into'),
    opts: [
      { label: () => $t('wilds.barrowKings.opts.march_them_through_their_spirits'), run: () => { taleCheer(-6); return $t('wilds.barrowKings.opts.they_go_through_with_their_eyes'); } },
      { label: () => $t('wilds.barrowKings.opts.let_them_make_their_offerings'), run: () => { placeWeek(); return $t('wilds.barrowKings.opts.it_takes_a_week_of_small_fires'); } },
      { need: withTrait('blessed', 'steady'), label: (X, g) => $t('wilds.barrowKings.opts.name_walks_down_the_middle_of_it', { name: g.name }), run: (X, g) => { taleCheer(3); return $t('wilds.barrowKings.opts.name_walks_down_the_middle_of', { name: g.name }); } },
    ] },
  barrowLamps: { in: 'barrow', k: 'choice', title: $t('wilds.barrowLamps.title.the_keeper_of_the_lamps'),
    text: () => $t('wilds.barrowLamps.text.in_the_hall_of_shields_an_old'),
    opts: [
      { label: () => $t('wilds.barrowLamps.opts.swear_it_the_men_go_in_easier'), run: X => { taleCheer(4); X.P.known[placeShape(X.s).heart] = 2; return $t('wilds.barrowLamps.opts.you_swear_it_on_your_own_dead_he'); } },
      { label: () => $t('wilds.barrowLamps.opts.swear_nothing_and_go_past_him'), run: () => $t('wilds.barrowLamps.opts.he_goes_on_trimming_his_lamps') },
      { label: () => $t('wilds.barrowLamps.opts.take_the_gold_from_the_shields'), run: X => { placeRouse(X); return `${$t('wilds.barrowLamps.opts.the_bosses_come_off_with_a_knife', { placeCarry: placeCarry(X, 20) })}`; } },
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
  const far = s => Math.hypot(s.x - WILD.TOWN.x, s.y - WILD.TOWN.y), reg = s => rumourName(wildRegion(s.x, s.y)), at = s => $t('wilds.townRumours.at.out_in_reg_rumourway_of_the_town', { reg: reg(s), rumourWay: rumourWay(s.x, s.y) });
  const open = wildSites().filter(s => !s.fixed && s.kind !== 'bounty' && String(s.id)[0] === 's' && !siteDone(s)).sort((a, b) => far(a) - far(b));
  const risk = s => s.tier >= 4 ? $t('wilds.townRumours.risk.men_who_went_to_look_have_not') : s.tier <= 1 ? $t('wilds.townRumours.risk.it_would_not_take_many_men') : '';
  // the country outside the gate: the nearest dens and camps nobody has dealt with
  open.filter(s => s.kind === 'lair').slice(0, 2).forEach(s => say($t('wilds.townRumours.they_talk_of_rumourname_at_the', { rumourName: rumourName(s.name), at: at(s), risk: risk(s) })));
  open.filter(s => s.kind === 'camp').slice(0, 2).forEach(s => say($t('wilds.townRumours.the_carters_pay_to_get_past', { rumourName: rumourName(s.name), at: at(s), risk: risk(s) })));
  open.filter(s => s.kind === 'ruin').slice(0, 2).forEach(s => say($t('wilds.townRumours.nobody_has_been_inside', { rumourName: rumourName(s.name), at: at(s) })));
  const kind = (k, line) => { const s = open.find(q => q.kind === k); if (s) say(line(s)); };
  kind('healer', s => $t('wilds.townRumours.there_is_a_wise_woman_at_she', { at: at(s) }));
  kind('merchant', s => $t('wilds.townRumours.a_wandering_merchant_has_pitched', { at: at(s) }));
  kind('hermit', s => $t('wilds.townRumours.a_hermit_keeps_a_cell_at_he', { at: at(s) }));
  kind('shrine', s => $t('wilds.townRumours.there_is_an_old_shrine_at_it', { at: at(s) }));
  kind('hamlet', s => $t('wilds.townRumours.there_is_a_hamlet_at_that_is_on', { at: at(s) }));
  // a man worth going out for, for as long as he is still out there
  { const t = (wildMap().tales || {}).column, spot = !(t && t.done) && (typeof document === 'undefined' || landmarkCache) ? landmarkAt($t('wilds.LANDMARKS.the_unfinished_columns')) : null;
    if (spot) say($t('wilds.townRumours.there_is_a_man_up_at_the', { at: at(spot) })); }
  // the miller on the bank of the hot spring, until somebody walks him down from it
  { const w = widowerTale(); if (w && !w.step) say($t('wilds.townRumours.the_miller_has_come_out_of_the')); }
  // the Magistrate's bounty, the worst of the regions, and the ones the school has made safe
  if (bountyLive()) { const left = G.bounty.until - G.day; say($t('wilds.townRumours.the_magistrate_will_pay_for', { rumourName: rumourName(G.bounty.name), rumourName2: rumourName(G.bounty.region), rumourWay: rumourWay(G.bounty.x, G.bounty.y), v: left > 0 ? $t('wilds.townRumours.left_more_week_v_and_the_offer', { left, v: left === 1 ? '' : 's' }) : $t('wilds.townRumours.the_offer_ends_this_week') })); }
  { const tally = regionTally(), worst = Object.keys(tally).map(r => ({ r, left: tally[r].n - tally[r].done })).filter(o => o.left >= 2).sort((a, b) => b.left - a.left)[0];
    if (worst) say($t('wilds.townRumours.r_is_the_worst_of_it_left_dens', { r: worst.r, left: worst.left }));
    safeRegions().slice(0, 2).forEach(r => say($t('wilds.townRumours.r_is_quiet_since_the_school_went', { r }))); }
  // a landmark, a different one each day, if anybody has drawn the map
  { const name = LANDMARKS[(G.day * 7) % LANDMARKS.length], spot = typeof document === 'undefined' || landmarkCache ? landmarkAt(name) : null;
    if (spot) say($t('wilds.townRumours.have_you_ever_seen_rumourname_it', { rumourName: rumourName(name), at: at(spot) })); }
  // the town itself: the games, the houses, the market, the school
  const dg = daysToGames(), F = G.festival;
  if (F && FESTIVALS[F.type] && F.day > G.day && F.day - G.day <= 6) say($t('wilds.townRumours.name_in_v_week_v2_my_cousin_is', { name: FESTIVALS[F.type].name, v: F.day - G.day, v2: F.day - G.day === 1 ? '' : 's' }));
  say(dg === 0 ? $t('wilds.townRumours.games_this_week_half_the_town_is') : dg === 1 ? $t('wilds.townRumours.games_next_week_i_have_my_seat') : '');
  { const holder = typeof titleHolder === 'function' ? titleHolder() : null;
    if (holder) say(G.title.house === null ? $t('wilds.townRumours.name_holds_the_championship_and', { name: holder.name }) : $t('wilds.townRumours.name_still_holds_the', { name: holder.name })); }
  { const hot = (G.houses || []).slice().sort((a, b) => b.grudge - a.grudge)[0], hd = hot && houseDef(hot.id);
    if (hd && hot.grudge >= 25) say($t('wilds.townRumours.the_men_of_name_are_saying_in', { name: hd.name }));
    const top = (G.houses || []).slice().sort((a, b) => b.prestige - a.prestige)[0], td = top && houseDef(top.id);
    if (td) say(top.prestige > G.fame ? $t('wilds.townRumours.name_is_still_the_house_to_beat', { name: td.name, lanista: td.lanista }) : $t('wilds.townRumours.name_used_to_be_the_house_to', { name: td.name })); }
  { const best = (G.market || []).slice().sort((a, b) => b.price - a.price)[0];
    if (best && CLASSES[best.cls]) say($t('wilds.townRumours.have_you_seen_the_name_on_the', { name: CLASSES[best.cls].name.toLowerCase(), name2: best.name, origin: best.origin, price: best.price })); }
  { const fine = ((G.smith && G.smith.stock) || []).slice().sort((a, b) => b.r - a.r)[0];
    if (fine && fine.r >= 3) say($t('wilds.townRumours.the_smith_has_a_piece_on_his')); }
  if (G.denarii < 0) say($t('wilds.townRumours.they_say_the_lanista_owes_money'));
  { const lost = (G.fallen || []).filter(x => G.day - x.day <= 5).slice(-1)[0]; if (lost && lost.name) say($t('wilds.townRumours.poor_name_i_saw_him_fall_the', { name: lost.name })); }
  if (G.won) say($t('wilds.townRumours.he_has_fought_before_the_emperor'));
  else if (G.fame >= FINAL_FAME) say($t('wilds.townRumours.rome_has_sent_for_the_lanista'));
  else { const t = tier(), nx = TIERS[t + 1]; say(nx ? $t('wilds.townRumours.the_lanistas_men_fight_in_the', { name: TIERS[t].name, name2: nx.name }) : $t('wilds.townRumours.the_lanistas_men_fight_in_the_2')); }
  if (!gateOpen()) say($t('wilds.townRumours.the_gate_captain_lets_a_lanista'));
  if (fountainFolk().length) say($t('wilds.townRumours.somebody_has_been_waiting_by_the'));
  if (!out.length) say($t('wilds.townRumours.nothing_ever_happens_in_this'));
  return out;
}
