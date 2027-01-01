'use strict';
// Interface art drawn in code: small pixel icons for stats and gear slots, and a picture for every
// piece of equipment. Icons become CSS classes (.ic-health and so on); item pictures are painted
// onto <canvas data-item="slot:rarity:style"> elements after each render.

const ART_PAL = {
  k: '#1c1310', w: '#f2e6cc', r: '#c23b2e', R: '#ef7a66', g: '#e0aa3e', G: '#f8dc88',
  b: '#5aa0e0', B: '#c8e8f8', s: '#c1c7cc', S: '#8d9094', n: '#7a5a2a', e: '#6fa34a', E: '#3f8a3a',
};

// 11x11 pixel maps; '.' is transparent
const ICONS = {
  health: ['...........', '..kk...kk..', '.krrk.krrk.', 'krRrrkrrrrk', 'krRrrrrrrrk', 'krrrrrrrrrk', '.krrrrrrrk.', '..krrrrrk..', '...krrrk...', '....krk....', '.....k.....'],
  fatigue: ['.....k.....', '....kbk....', '....kbk....', '...kbbbk...', '...kbbbk...', '..kbbbbbk..', '..kbBbbbk..', '..kbBbbbk..', '..kbbbbbk..', '...kbbbk...', '....kkk....'],
  morale: ['.....k.....', '....kgk....', '....kgk.k..', '...kgrgkgk.', '..kgrrgkgk.', '..kgrrrgrk.', '.kgrrGrrgk.', '.kgrGGGrgk.', '.kgrGGGrgk.', '..kgrGrgk..', '...kkkkk...'],
  str: ['...........', '...........', '.kk.....kk.', 'kSSk...kSSk', 'kSsskkksSSk', 'kSssssssSSk', 'kSsskkksSSk', 'kSSk...kSSk', '.kk.....kk.', '...........', '...........'],
  agi: ['......kkk..', '.....kgGk..', '....kgGk...', '...kgGk....', '..kgGGkkk..', '..kkkgGGk..', '....kgGk...', '...kgGk....', '..kgGk.....', '..kgk......', '..kk.......'],
  end: ['.kkkkkkkkk.', '.keeeEeeek.', '.keeeEeeek.', '.keeeEeeek.', '.kEEEEEEEk.', '.keeeEeeek.', '.keeeEeeek.', '..keeEeek..', '..keeEeek..', '...keEek...', '....kkk....'],
  skl: ['...kkkkk...', '..kwwwwwk..', '.kwrrrrrwk.', 'kwrwwwwwrwk', 'kwrwrrrwrwk', 'kwrwrkrwrwk', 'kwrwrrrwrwk', 'kwrwwwwwrwk', '.kwrrrrrwk.', '..kwwwwwk..', '...kkkkk...'],
  coin: ['...kkkkk...', '..kgGGGgk..', '.kgGgggGgk.', 'kgGgkkkgGgk', 'kgGgkgkgGgk', 'kgGgkgkgGgk', 'kgGgkgkgGgk', 'kgGgkkkgGgk', '.kgGgggGgk.', '..kgGGGgk..', '...kkkkk...'],
  fame: ['...........', '..kk...kk..', '.kek...kek.', 'kek.....kek', 'kek.....kek', 'kEk.....kEk', 'kek.....kek', '.kek...kek.', '.kEek.keEk.', '..kkekekk..', '....kkk....'],
  day: ['.....g.....', '.g...g...g.', '..g.....g..', '...kkkkk...', '..kgGGGgk..', 'ggkgGGGgkgg', '..kgGGGgk..', '...kkkkk...', '..g.....g..', '.g...g...g.', '.....g.....'],
  games: ['k.........k', 'sk.......ks', '.sk.....ks.', '..sk...ks..', '...sk.ks...', '....sks....', '...ksksk...', '.nnk.s.knn.', '.nnk...knn.', 'nk.......kn', 'k.........k'],
};

const RARITY_COL = ['#8a8a8a', '#c2b79d', '#7fb85a', '#5aa0e0', '#b77be8', '#e8b545', '#f0705e'];

// ---------- pictures of equipment ----------
// Every piece is built in layers on a 32x32 grid of letters, and only turned into colours at the end:
//   shape     which drawing: the slot, and how well made the piece is. Grades come in four bands, and each band
//             of a slot is a different object: scrap and leather (F, E), a soldier's plain kit (D, C), an officer's
//             fine work (B, A), and parade armour (S). The better grade of each pair has a step up of its own, and
//             relics each have a drawing to themselves.
//   material  the letters h, l, m, d, D stand for the grade's metal from shine to deep shade, and t, T for its trim.
//   fitting   what the smith has done to it since: studs, splints, padding, piping, weight on the pommel.
//   marks     what is this piece's alone: a dent, a scratch, the tone of its leather and the dye of its cloth.
// Nothing is drawn pixel by pixel from a map. Blades, shafts and straps are strokes of a given width, shaded
// across it; plates are rows of a given span, shaded as a rounded thing lit from the upper left. The outline is
// added last, round whatever has been drawn, so no shape has to carry its own.
// Letters: h l m d D metal · t T trim · w W wood · e c C leather (light, main, dark) · G g y gold · J j gem ·
// n N cloth · r R crest red · s S skin · f F fur · q laurel · k ink · x rust on the two worst grades · p a pit on the
// worst · v a rivet from iron upward · o O a stud and its shadow.
// b i I the cool faces of lead and splint steel · a A the lip and shade of an oiled lining.
const ITEM_BAND = [0, 0, 1, 1, 2, 2, 3];
const ITEM_N = 32;

// Colour helpers that keep to #rrggbb, so that their results can be mixed again.
const tone = (hex, f) => (f <= 1 ? mixHex(hex, '#000000', 1 - f) : mixHex(hex, '#ffffff', f - 1));
function hueTurn(hex, deg) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return hex;
  const c = d, m = l - c / 2;
  const h = ((((mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + deg) % 360) + 360) % 360;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const out = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + out.map(v => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0')).join('');
}
// A run of numbers from 0 to 1 that is always the same for the same seed.
function artRng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Three feathers from the eagle rock, seen from the front both on the rack and on a man.
// The rack takes the letters of its palette and a portrait takes the colours themselves.
const EAGLE_PLUMES = [
  '............vV............',
  '...........vvVU...........',
  'vvVU......VvuvVU......VvvV',
  'VuvvVU....uVuvvu....UVvuvU',
  '.Vvuuvuv..VuuvVU..vuuvuvU.',
  '..VUvuuVv.UvuuvU.vVuuvVU..',
  '...UVvUuuV.vuVU.VuuVvvU...',
  '.....UVvvuuVuVUuuvvVU.....',
  '.......UVvuuuVuuuVU.......',
];
function plumeTones() {
  const { pinion, back, mantle, neck } = EAGLE_COAT;
  return { U: pinion, V: back, v: mantle, u: neck };
}
function eaglePlumes(R, x, y, tones) {
  EAGLE_PLUMES.forEach((row, j) => {
    for (let i = 0, end; i < row.length; i = end) {
      const c = row[i];
      end = i + 1;
      while (row[end] === c) end++;
      if (c !== '.') R(x - 13 + i, y + j, end - i, 1, tones ? tones[c] : c);
    }
  });
}

function drawItemArt(ctx, slot, r, cls, o) {
  o = o || {};
  const relic = o.relic && (RELIC_MAT[o.relic] !== undefined || o.relic === 'oldhelm' || o.relic === 'eaglecrest') ? o.relic : '';
  const kingsblade = slot === 'weapon' && o.relic === 'kingsblade', cutlass = slot === 'weapon' && o.relic === 'cutlass';
  const centurion = slot === 'weapon' && o.relic === 'gladius', namedWeapon = kingsblade || cutlass || centurion;
  const band = ITEM_BAND[r], M = ITEM_MAT[RELIC_MAT[relic] ?? r], fit = namedWeapon ? '' : o.fit || '';
  const hi = !relic && r < 6 && r % 2 === 1;      // the better grade of the two that share a drawing: it gets a step up in shape
  const N = ITEM_N, cells = new Array(N * N).fill('');
  let flip = false, under = false;
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? '' : cells[y * N + x]);
  const put = (x, y, c) => {
    if (flip) x = N - 1 - x;
    if (!c || x < 0 || y < 0 || x >= N || y >= N || (under && cells[y * N + x])) return;
    cells[y * N + x] = c;
  };
  const wipe = (x, y, w, h) => { for (let j = 0; j < (h || 1); j++) for (let i = 0; i < (w || 1); i++) if (x + i >= 0 && x + i < N && y + j >= 0 && y + j < N) cells[(y + j) * N + (flip ? N - 1 - x - i : x + i)] = ''; };
  const R = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c); };
  const P = (pts, c) => { for (const [x, y] of pts) put(x, y, c); };
  const both = (pts, c, c2) => { for (const [x, y] of pts) { put(x, y, c); put(N - 1 - x, y, c2 || c); } };

  // ---- the two ways of drawing ----
  // A stroke from one point to another, r0 wide at the start and r1 at the end (half-widths). pal(u, t, w) names the
  // letter for a place across it: u runs from 1 on the lit edge to -1 on the shaded one, t from 0 to 1 along it.
  const limb = (x0, y0, x1, y1, r0, r1, pal) => {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    let nx = uy, ny = -ux;
    if (nx + ny > 0) { nx = -nx; ny = -ny; }       // the normal that faces the light, which is up and to the left
    const pad = Math.max(r0, r1) + 1;
    for (let y = Math.floor(Math.min(y0, y1) - pad); y <= Math.ceil(Math.max(y0, y1) + pad); y++) for (let x = Math.floor(Math.min(x0, x1) - pad); x <= Math.ceil(Math.max(x0, x1) + pad); x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0, t = (px * ux + py * uy) / len;
      if (t < 0 || t > 1) continue;
      const w = r0 + (r1 - r0) * t, s = px * nx + py * ny;
      if (Math.abs(s) <= w) put(x, y, pal(w ? s / w : 0, t, w));
    }
  };
  const disc = (cx, cy, rad, pal) => {
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
      const px = x + 0.5 - cx, py = y + 0.5 - cy;
      if (px * px + py * py <= rad * rad) put(x, y, pal(-(px + py) / (rad * 1.4142), 0, rad));
    }
  };
  // Rows of a shape, each [first, last] or nothing, shaded as a rounded thing: round is how much the light falls
  // off from the top of it to the bottom.
  const METAL = { h: 'h', l: 'l', m: 'm', d: 'd', D: 'D' }, HIDE = { h: 'e', l: 'e', m: 'c', d: 'C', D: 'C' };
  const DYED = { h: 't', l: 't', m: 't', d: 'T', D: 'T' }, RED = { h: 'R', l: 'R', m: 'r', d: 'r', D: 'r' }, FUR = { h: 'f', l: 'f', m: 'f', d: 'F', D: 'F' };
  const tone5 = v => (v > 0.8 ? 'h' : v > 0.32 ? 'l' : v > -0.42 ? 'm' : v > -0.86 ? 'd' : 'D');
  const mass = (y0, rows, pal, round) => rows.forEach((row, j) => {
    if (!row) return;
    const [x0, x1] = row, w = x1 - x0, g = rows.length > 1 ? j / (rows.length - 1) : 0.4;
    for (let x = x0; x <= x1; x++) put(x, y0 + j, pal[tone5(-((w ? (x - x0) / w : 0.4) - 0.42) * 1.9 - (g - 0.4) * (round === undefined ? 0.7 : round))]);
  });
  const sym = hws => hws.map(h => (h ? [16 - h, 15 + h] : null));
  const M3 = u => (u > 0.4 ? 'l' : u < -0.4 ? 'd' : 'm');                                   // bright metal
  const I3 = u => (u > 0.3 ? 'm' : u < -0.4 ? 'D' : 'd');                                   // dull iron fittings
  const W3 = u => (u > 0.15 ? 'w' : 'W'), L3 = u => (u > 0.5 ? 'e' : u < -0.3 ? 'C' : 'c'), G3 = u => (u > 0.4 ? 'G' : u < -0.4 ? 'y' : 'g'), T3 = u => (u > -0.25 ? 't' : 'T');

  // ---- weapons: drawn along the diagonal, hilt at the bottom left. a counts steps along it from the corner, and s
  // is how far off to the side, toward the light ----
  const A = (a, s) => [3 + a - (s || 0) * 0.7071, 29 - a - (s || 0) * 0.7071];
  const seg = (a0, s0, a1, s1, r0, r1, pal) => limb(...A(a0, s0), ...A(a1, s1), r0, r1, pal);
  const dot = (a, s, c) => { const [x, y] = A(a, s); put(Math.floor(x), Math.floor(y), c); };
  const rust = spots => { if (r <= 1) spots.forEach(([a, s], i) => dot(a, s, i < 2 ? 'x' : r === 0 ? 'p' : '')); };      // two of rust, and the rest pits
  // The same lead weight is pinned to a pommel or a shaft. Its faces stay grey whatever the blade is made of.
  const weight = a => {
    disc(...A(a), 3.1, u => u > 0.42 ? 'b' : u < -0.22 ? 'I' : 'i');
    seg(a - 0.85, 0, a + 0.85, 0, 2.8, 2.8, u => u > 0.55 ? 'o' : u < -0.52 ? 'k' : 'I');
    disc(...A(a), 1.45, G3);
    dot(a, 0.7, 'G');
  };
  // Pale linen winds under the hand on a light weapon, tied off with leather at each end.
  const linen = end => {
    seg(0, 0, end, 0, 1.6, 1.6, u => u > 0.32 ? 'o' : u < -0.3 ? 'N' : 'n');
    for (let a = 1; a < end; a += 2) seg(a - 0.4, 1.6, a + 0.4, -1.6, 0.48, 0.48, a === 1 || a + 2 >= end ? L3 : u => u > 0 ? 'N' : 'C');
  };
  const pommel = finish => {
    const [px, py] = A(1.1);
    if (kingsblade) {
      disc(px, py, 2.8, G3);
      disc(px, py, 1.6, u => u > 0 ? 'D' : 'T');
      put(3, 26, 'h'); put(4, 28, 'j');
    } else if (cutlass) {
      disc(4.5, 27.5, 2.75, G3); disc(4.5, 27.5, 1.55, T3); put(4, 27, 'u'); put(3, 26, 'h');
    } else if (centurion) {
      disc(4.5, 27.5, 2.85, G3); disc(4.5, 27.5, 1.85, T3);
      put(3, 26, 'h'); put(4, 27, 'G'); put(5, 28, 'y');
    } else if (fit === 'weighted') weight(1);
    else if (fit === 'balanced') {
      disc(px, py, 3.15, G3);
      disc(px, py, 2.25, u => u > 0 ? 'y' : 'G');
      disc(px, py, 1.65, () => 'k');
      put(2, 26, 'o');
    } else if (fit === 'quick') {
      seg(0, 0, 0.8, 0, 1.25, 1.6, G3);
      dot(0.5, 0, 'o');
    } else if (finish) {
      disc(px, py, [2.1, 2.5, 2.7, 2.8][band], finish);
      put(3, 27, band >= 2 ? 'G' : 'l');
      if (band === 3) put(4, 28, 'j');
    } else if (band === 0) disc(px, py, 1.6, I3);
    else if (band === 1) disc(px, py, 2, M3);
    else if (band === 2) { disc(px, py, 2.2, T3); put(Math.floor(px), Math.floor(py), 'l'); }
    else { disc(px, py, 2.4, G3); put(Math.floor(px), Math.floor(py), 'j'); put(Math.floor(px) - 1, Math.floor(py) - 1, 'J'); }
  };
  // The sword from the barrow has a bright edge, a gold leaf in the fuller and a red stone in the guard.
  // The king's work goes on the weapon of the man who brings it home. The journal shows the straight sword.
  const kingStone = a => {
    disc(...A(a), 3, u => u > 0.45 ? 'o' : u > 0 ? 'G' : u > -0.55 ? 'g' : 'y');
    disc(...A(a), 2.15, () => 'D');
    disc(...A(a), 1.65, u => u > 0.25 ? 'J' : u > -0.18 ? 'j' : 'T');
    dot(a, 1.4, 'h');
  };
  const kingLeaf = (a, end, w = 2.35) => {
    seg(a, 0, a + 2, 0, 0.75, w, () => 'D');
    seg(a + 2, 0, end, 0, w, 0.55, () => 'D');
    for (let p = a + 1.5; p < end - 1; p++) dot(p, 0, 'G');
    for (const d of [-1, 1]) dot(a + 2.5, d * 0.8, d > 0 ? 'o' : 'g');
    dot(a + 2.5, 0, 'h');
  };
  const kingSword = () => {
    // The blade narrows at the waist and opens out again below the point.
    const edge = u => u > 0.7 ? 'h' : u > 0.5 ? 'l' : u > 0.08 ? 'm' : u > -0.1 ? 'o' : u > -0.72 ? 'd' : 'b';
    seg(8, 0, 15, 0, 4.5, 3.25, edge);
    seg(15, 0, 20, 0, 3.25, 4.05, edge);
    seg(20, 0, 25.5, 0, 4.05, 0, edge);
    for (let a = 21.5; a <= 25.5; a++) dot(a, 0, 'h');
    kingLeaf(10, 21.5);
    // Red leather bound in gold wire. Both ends of the guard turn up towards the blade.
    seg(1.5, 0, 8.5, 0, 1.8, 1.8, u => u > 0.4 ? 'R' : u < -0.3 ? 'T' : 't');
    for (const a of [3, 4.5, 6]) seg(a - 0.45, 1.6, a + 0.45, -1.6, 0.45, 0.45, G3);
    for (const d of [-1, 1]) {
      seg(8.5, 0, 7.6, d * 6.6, 2.45, 1.65, G3);
      seg(7.6, d * 6, 11, d * 8, 1.8, 0.25, G3);
      disc(...A(7.6, d * 6.3), 1.6, G3);
      dot(7.5, d * 6.3, 'T'); dot(9.5, d * 7.4, 'h');
      seg(9.7, 0, 8.5, d * 5.4, 0.65, 0.44, () => 'o');
    }
    kingStone(8.5);
    pommel();
  };
  // The eye on the bow of the wreck is set in brass on the guard, or at the socket of a spear.
  const seaEye = a => {
    const [x, y] = A(a).map(Math.floor);
    disc(x + 0.5, y + 0.5, 3.5, G3);
    R(x - 2, y - 1, 5, 3, 'D'); R(x - 1, y - 2, 3, 5, 'D');
    R(x - 2, y, 5, 1, 'o'); R(x - 1, y - 1, 3, 3, 'o');
    R(x, y - 1, 1, 3, 'U'); put(x, y - 1, 'h'); put(x, y + 1, 't');
    put(x - 2, y - 2, 'h'); put(x - 1, y - 3, 'G');
  };
  // A streak the colour of the sea runs out towards the point.
  const seaLine = (a, end) => {
    seg(a, 0, end, 0, 1.45, 0.45, u => u > 0 ? 'v' : 't');
    for (let p = a + 0.5; p < end; p++) dot(p, 0, p === a + 1.5 ? 'h' : 'u');
    dot(a + 1.5, 1.4, 'v'); dot(a + 2.5, -1.4, 't');
  };
  // Pale cord winds round a blue grip.
  const seaGrip = () => {
    seg(1, 0, 8, 0, 1.8, 1.8, T3);
    for (const a of [2.5, 4, 5.5]) seg(a - 0.55, 1.75, a + 0.55, -1.75, 0.5, 0.5, u => u > 0 ? 'o' : 'n');
  };
  const seaSword = () => {
    // The spine bends back from the hilt. The wide bevel comes to a single bright point above it.
    const blade = [[27, 27], [27, 28], [26, 28], [26, 28], [25, 28], [25, 28], [24, 28], [23, 28], [22, 27], [21, 27], [20, 26], [18, 26], [17, 25], [15, 24], [13, 23], [11, 21], [10, 20], [9, 18], [11, 17], [12, 15], [13, 14]];
    blade.forEach(([l, r], i) => {
      const y = i + 2, w = r - l, dark = Math.floor(w * 0.35);
      R(l, y, w + 1, 1, 'm');
      put(l, y, 'l');
      if (w > 3) R(r - dark, y, dark, 1, 'd');
      put(r, y, 'h');
    });
    P([[14, 17], [16, 16], [18, 15], [19, 14], [20, 13], [21, 12], [22, 11], [23, 10], [24, 9], [25, 8]], 't');
    P([[15, 17], [17, 16], [19, 15], [20, 14], [21, 13], [22, 12], [23, 11]], 'v');
    P([[14, 18], [16, 17], [18, 16], [20, 15], [22, 13], [23, 12], [25, 10], [26, 8]], 'u');
    P([[16, 15], [17, 14], [18, 14], [19, 13], [26, 6], [27, 5]], 'h');
    // A brass bow guards the knuckles all the way back to the pommel.
    seaGrip();
    seg(8.5, 6, 8.5, -6, 1.6, 1.5, G3);
    disc(7.5, 16.5, 2.2, G3); put(7, 16, 't'); put(6, 15, 'h');
    mass(24, [[14, 16], [14, 16], [13, 16], [11, 15], [5, 14], [5, 12]], { h: 'G', l: 'g', m: 'g', d: 'y', D: 'D' });
    P([[14, 25], [14, 26], [13, 27], [12, 27], [11, 28], [10, 28], [9, 28], [8, 28]], 'G');
    pommel();
    put(15, 25, 'h'); put(11, 28, 'h');
    seaEye(8.5);
  };
  // The fort's standard has a gold diamond on red, and three discs below it (fortStandard).
  // The diamond is on the guard of a sword or at the socket of a pole arm.
  const fortBadge = a => {
    const [x, y] = A(a).map(Math.floor);
    disc(x + 0.5, y + 0.5, 4.1, G3);
    R(x - 2, y - 3, 5, 7, 'T'); R(x - 3, y - 2, 7, 5, 't');
    R(x - 2, y - 3, 5, 1, 't'); R(x + 2, y, 2, 3, 'T');
    for (let j = -2; j <= 2; j++) {
      const w = 2 - Math.abs(j);
      R(x - w, y + j, w * 2 + 1, 1, 'g'); put(x - w, y + j, j > 0 ? 'g' : 'G');
    }
    put(x, y, 'o'); put(x - 2, y - 2, 'R'); put(x - 3, y - 2, 'G');
  };
  const fortDiscs = (a, step) => {
    seg(a - 1.5, 0, a + 2 * step + 1.5, 0, step === 3 ? 2.4 : 1.5, 1.3, () => 'D');
    for (let i = 0; i < 3; i++) {
      const p = a + i * step;
      if (step === 3) disc(...A(p), 1.35, u => u > 0 ? 'G' : 'g');
      dot(p, 0, 'o');
    }
  };
  // A grip of bone with dark grooves for the fingers.
  const fortGrip = () => {
    seg(0, 0, 8, 0, 1.9, 1.9, u => u > 0.3 ? 'o' : u < -0.3 ? 'N' : 'n');
    for (const a of [2.5, 4, 5.5]) seg(a, -1.9, a, 1.9, 0.44, 0.44, u => u > 0 ? 'y' : 'D');
  };
  const fortGladius = () => {
    // The straight sides meet a long point. A sliver of white runs along the honed edge.
    const bevel = u => u > 0.8 ? 'h' : u > 0.52 ? 'l' : u > 0 ? 'm' : u > -0.5 ? 'd' : u > -0.82 ? 'y' : 'G';
    seg(9, 0, 20, 0, 4.25, 4.25, bevel);
    seg(20, 0, 25.5, 0, 4.25, 0, bevel);
    for (let a = 21.5; a <= 25.5; a++) dot(a, 0, 'h');
    fortDiscs(13.5, 3);
    fortGrip();
    // The two wings of the eagle spread across the guard.
    for (const d of [-1, 1]) {
      seg(8, 0, 9.5, d * 6.5, 2.7, 1.6, G3);
      seg(9.5, d * 6, 11, d * 8.2, 1.7, 0.6, G3);
      for (const a of [3, 5, 7]) {
        seg(9.5, d * a, 7.5, d * (a + 1), 0.95, 0.3, u => u > 0 ? 'g' : 'D');
        dot(9.5, d * a, 'G');
      }
      dot(10.5, d * 7.5, 'h');
    }
    pommel();
    fortBadge(8.5);
  };
  const twin = () => {
    const quick = fit === 'quick', w = [2.15, 2.3, 2.5, 2.6][band] - (quick ? 0.7 : 0);
    const tip = [21.5, 22.5, 23.5, 24.5][band] + (hi ? 1 : 0), shoulder = tip - (band ? 4.5 : 3.5);
    const shine = band || o.mw ? 'h' : 'l';
    // The swords cross at the middle of the tile. The one on top casts a narrow shadow on its mate.
    const flat = u => u > 0.78 ? 'l' : u > 0.1 ? 'm' : u > -0.1 ? 'l' : u < -0.78 ? 'm' : 'd';
    seg(7, 0, 16, 0, w, w, (u, t) => {
      const a = 7 + 9 * t;
      if (!flip && Math.abs(a - 13) * Math.SQRT2 <= w + Math.SQRT1_2) return 'k';
      return flat(u);
    });
    // The blade widens a little below the point.
    const broad = w + (band ? 0.65 : 0.4);
    seg(16, 0, shoulder, 0, w, broad, flat);
    seg(shoulder, 0, tip, 0, broad, 0, flat);
    for (let a = 16.5; a <= tip; a++) dot(a, 0, shine);
    if (band === 3) for (const a of [9.5, 17.5, 19.5]) { dot(a, 0, 'G'); dot(a, -1.4, 'g'); dot(a, 1.4, 'g'); }
    rust([[9.5, 0], [17, 0.7], [10, -0.7], [16.5, 0]]);
    if (!r) { const [x, y] = quick ? A(9.5, -1.4) : A(9, -2.1); wipe(Math.floor(x), Math.floor(y)); }
    // The guards turn back over the two grips.
    const trim = [I3, M3, T3, G3][band], span = [3, 3.5, 4, 4.5][band] + (hi ? 0.6 : 0);
    if (cutlass) seaGrip();
    else if (centurion) fortGrip();
    else if (quick) linen(7);
    else {
      seg(1.5, 0, 7, 0, 1.5, 1.5, L3);
      for (const a of [3.5, 5]) seg(a, -1.5, a, 1.5, 0.45, 0.45, band ? trim : W3);
    }
    for (const s of [span, -span]) {
      seg(7, 0, 6, s, 1.25, 1, trim);
      if (band >= 2) disc(...A(6, s), 1.15, G3);
    }
    seg(7.5, -span * 0.72, 7.5, span * 0.72, 0.5, 0.5, band >= 2 ? G3 : M3);
    dot(6.5, 0, band === 3 ? 'j' : 'l');
    pommel();
    if (kingsblade) { kingLeaf(17, 22); kingStone(6.5); }
    if (cutlass) { seaLine(17, 22); seaEye(6.5); }
    if (centurion) { fortDiscs(17.5, 2); fortBadge(6.5); }
  };
  // A pole arm is drawn close: the head fills the picture and the shaft runs out of the bottom corner of the frame.
  const shaft = a1 => {
    limb(-1, 33, ...A(a1), 1.3, 1.3, W3);
    if (band >= 1) for (const a of [4.6, 8.8]) seg(a, -1.35, a, 1.35, 0.5, 0.5, () => (band === 3 ? 'g' : 'd'));      // iron bands
    if (cutlass) { seaGrip(); return; }
    if (centurion) { fortGrip(); return; }
    if (fit === 'quick') { linen(9); return; }
    if (kingsblade) for (const a of [5, 6.5, 8]) seg(a, -1.8, a, 1.8, 0.5, 0.5, G3);
    seg(0, 0, 4, 0, 1.6, 1.6, L3);
    for (const a of [0.5, 2, 3.5]) seg(a, -1.6, a, 1.6, 0.4, 0.4, [W3, I3, T3, G3][band]);
    if (fit === 'weighted') weight(6);
    if (fit === 'balanced') {
      // Two raised gold bands flank the dark waist of the collar.
      seg(4.5, 0, 8.5, 0, 1.8, 1.8, I3);
      for (const a of [5, 7.5]) seg(a - 0.65, 0, a + 0.65, 0, 2.65, 2.65, G3);
    }
  };
  const draw = {
    gladius: () => {
      if (kingsblade) return kingSword();
      if (cutlass) return seaSword();
      if (centurion) return fortGladius();
      // A broad, double-edged blade. The two flats meet in a ridge that runs right out to the point.
      const quick = fit === 'quick', tip = [22.5, 24.5, 25.5, 25.5][band] + (hi && band < 2 ? 1 : 0);
      const shoulder = tip - [4, 5, 5, 6][band], width = [2.3, 2.9, 3, 3.6][band], w = width - (quick ? 0.7 : 0);
      const bevel = u => u > 0.77 ? 'l' : u > 0.12 ? 'm' : u > -0.12 ? 'l' : u > -0.8 ? 'd' : 'm';
      seg(9, 0, shoulder, 0, w, w, bevel);
      seg(shoulder, 0, tip, 0, w, 0, bevel);
      for (let a = shoulder - 1; a <= tip; a++) dot(a, 0, band || o.mw ? 'h' : 'l');
      if (band >= 2) for (let a = 11.5; a <= 14.5; a++) dot(a, 0, 'h');
      if (band === 3) for (const a of [12.5, 15.5, 18.5]) {
        dot(a, 0, 'G'); dot(a - 0.5, -0.7, 'g'); dot(a - 0.5, 0.7, 'g');
      }
      rust([[12, 0.8], [17, -0.8], [14.5, 0], [11.5, -1.3]]);
      if (!r) { const [x, y] = quick ? A(15.5, -1.4) : A(15, -2.1); wipe(Math.floor(x), Math.floor(y)); }
      // Finger grooves, a domed guard with a flat lip against the blade, and a round pommel.
      const trim = [I3, M3, T3, G3][band], span = width + (hi ? 2.1 : 1.4);
      if (quick) linen(8);
      else {
        seg(2, 0, 8, 0, 1.6, 1.6, L3);
        for (const a of [3.5, 5, 6.5]) seg(a, -1.7, a, 1.7, 0.42, 0.42, band >= 2 ? trim : W3);
      }
      seg(6.8, 0, 9, 0, 1.7, span, trim);
      seg(9, -span, 9, span, 0.8, 0.8, band >= 2 ? G3 : M3);
      if (band >= 2) for (const s of [span, -span]) disc(...A(9, s), 1.1, trim);
      dot(8, 0, band === 3 ? 'j' : 'l');
      pommel(band ? trim : W3);
    },
    'twin blades': () => { twin(); flip = true; twin(); flip = false; },
    sica: () => {
      // The back rises straight from the guard, levels out, then turns down into the point.
      const quick = fit === 'quick', bend = 16 + band + (hi ? 0.5 : 0);
      const w = [2.6, 3.1, 3.6, 4][band] - (quick ? 1 : 0), shine = band || o.mw ? 'h' : 'l';
      for (let x = 9; x <= 29; x++) {
        // Past the bend, t runs from the end of the straight back to the single dot of the point.
        const t = Math.max(0, (x - bend) / (29 - bend)), centre = 31 - x + 6 * t * t * (1 + t);
        const width = w * (1 - t) * (1 + 0.4 * t), back = Math.round(centre - width), edge = Math.round(centre + width);
        // The bright cutting edge is inside the hook, with a dark bevel just above it.
        for (let y = back; y <= edge && y <= x + 10; y++) {
          const c = y === edge ? (t > 0.5 ? shine : 'l') : y === back ? 'l' : y > centre ? 'd' : y < centre - 1.5 && x >= bend - 1 && x < bend + 4 ? shine : 'm';
          put(x, y, c);
        }
      }
      if (band === 3) for (const a of [10.5, 13.5, 16.5]) { dot(a, 0, 'G'); dot(a, 1.3, 'g'); }
      rust([[11, 0.8], [15, -0.8], [12.5, 0], [14, 0.7]]);
      if (!r) wipe(16, quick ? 13 : 12);      // a nick out of the back
      // Bound leather and a short guard. One end curls up along the blade.
      const trim = [I3, M3, T3, G3][band], span = [3.1, 3.8, 4.3, 4.7][band] + (hi ? 0.5 : 0);
      if (cutlass) seaGrip();
      else if (centurion) fortGrip();
      else if (quick) linen(8);
      else {
        seg(1.5, 0, 8, 0, 1.6, 1.6, L3);
        for (const a of [3.5, 5, 6.5]) seg(a, -1.6, a, 1.6, 0.45, 0.45, trim);
      }
      seg(8, span, 8, -span, 1, 1, trim);
      seg(8, -span, 9.7, -span - 0.6, 1, 0.6, trim);
      if (band) disc(...A(9.7, -span - 0.6), 1.1, band > 1 ? G3 : M3);
      disc(...A(8), band === 3 ? 2.2 : 1.7, band >= 2 ? G3 : M3);
      if (band === 3) { dot(8, 0.7, 'J'); dot(8, -0.7, 'j'); }
      else dot(8.5, 0, 'l');
      pommel();
      if (kingsblade) { kingLeaf(10, 16); kingStone(8.5); }
      if (cutlass) { seaLine(11, 17); seaEye(8.5); }
      if (centurion) { fortDiscs(12.5, 2); fortBadge(8.5); }
    },
    spear: () => {
      const root = [12, 11.5, 11, 11][band], tip = [22.5, 24.5, 25.5, 25.5][band] + (hi && band < 2 ? 1 : 0);
      const width = [2.8, 3.6, 4.6, 5.3][band] + (hi ? 0.5 : 0), shine = band || o.mw ? 'h' : 'l';
      shaft(root);
      // Two ends of the tassel hang from the socket of a fine spear.
      if (band >= 2) {
        mass(20, [[13, 14], [13, 15], [14, 16], [15, 18], [17, 20], [18, 21], [20, 22], [22, 22]], RED);
        mass(22, [[13, 15], [14, 15], [14, 15], [13, 15], [13, 15], [13, 15], [13, 14], [12, 13]], RED);
        P([[16, 23], [18, 24], [20, 25], [21, 26]], 'R');
        if (band === 3) P([[13, 27], [14, 27], [15, 27], [20, 24], [19, 25]], 'G');
        R(13, 21, 3, 1, 'g'); put(13, 21, 'G');
      }
      // Hide lashings give way to a metal socket with rings at the neck and foot.
      const trim = [L3, I3, T3, G3][band], ring = band === 3 ? G3 : band ? M3 : W3;
      seg(9, 0, root + 0.5, 0, 1.7, 2, trim);
      for (const a of [9, root - 0.4]) seg(a, -2.1, a, 2.1, 0.55, 0.55, ring);
      if ((hi && band) || band === 3) for (const d of [-1, 1]) seg(root - 0.5, d, root + 0.5, d * 4.6, 1.1, 0.45, ring);
      // A leaf swells above the neck, with a raised rib between the two faces and a ground edge on each.
      const face = (u, t, w) => {
        if (Math.abs(u * w) < 0.5) return shine;
        if (u > 0) return u > 0.8 || u < 0.25 ? 'l' : 'm';
        return u > -0.75 ? 'd' : 'm';
      };
      seg(root, 0, root + 2.2, 0, 1.35, width * 0.8, face);
      seg(root + 2.2, 0, root + 5.2, 0, width * 0.8, width, face);
      seg(root + 5.2, 0, tip - 3.1, 0, width, width * 0.4, face);
      seg(tip - 3.1, 0, tip, 0, width * 0.4, 0, face);
      dot(tip, 0, shine);
      if (band === 3) for (const a of [13.5, 16.5, 19.5]) for (const d of [-1, 1]) seg(a, 0, a + 1, d * 2.4, 0.6, 0.35, G3);
      if (!r) wipe(17, 11);      // a nick out of the edge
      rust([[15, 0.7], [19, -0.7], [16.5, -1.4], [13.5, 0]]);
      if (kingsblade) { kingLeaf(13, 21); kingStone(10.5); }
      if (cutlass) { seaLine(13, 21); seaEye(10.5); }
      if (centurion) { fortDiscs(14.5, 2); fortBadge(10.5); }
    },
    trident: () => {
      const trim = [L3, I3, T3, G3][band], shine = band || o.mw ? 'h' : 'l';
      const spread = [6.4, 7.8, 8.5, 9.2][band], point = 22.5 + band + (hi ? 1 : 0);
      shaft(11.5);
      // The arms sweep out from the socket. All but the roughest have barbs facing inwards.
      const end = [19.5, 20.5, 21.5, 21.5][band];
      for (const d of [-1, 1]) {
        const s = d * spread, shoulder = s * 0.7, hook = s - d * (band ? 1.5 : 0.7);
        seg(11, 0, 12, shoulder, 1.7, 1.45, band === 3 ? G3 : M3);
        disc(...A(12, shoulder), 1.5, M3);
        seg(12, shoulder, 14, s, 1.5, 1.4, M3);
        disc(...A(14, s), 1.45, M3);
        seg(14, s, end - 3, s, 1.35, 1.55, M3);
        disc(...A(end - 3, s), 1.55, M3);
        if (r) seg(end - 2.8, s, end - 5.3, s - d * (band ? 3 : 2), 1.15, 0.35, M3);
        seg(end - 3, s, end, hook, 1.65, 0.2, M3);
        if (band >= 2) seg(14, s + 0.75, end - 3, s + 0.75, 0.36, 0.36, () => 'h');
        dot(end, hook, shine);
      }
      // A higher point with a bevel on each side and a bright rib between them.
      const wide = [1.6, 2.1, 2.6, 2.9][band], base = point - 5;
      seg(10, 0, base, 0, 1.7, 1.2, M3);
      if (band) for (const d of [-1, 1]) seg(base + 1, 0, base - 1.5, d * (wide + 0.7), 1.7, 0.25, M3);
      seg(base, 0, point, 0, wide, 0, u => u > 0 ? 'l' : 'd');
      for (let a = base; a <= point; a++) dot(a, 0, shine);
      // A binding of hide gives way to an iron socket, enamel and finally a stone set in gold.
      seg(9, 0, 12, 0, 1.75, 2.2, trim);
      seg(9, -1.9, 9, 1.9, 0.55, 0.55, M3);
      disc(...A(11.5), band >= 2 ? 2.2 : 1.6, band >= 2 ? G3 : M3);
      if (band >= 2) disc(...A(11.5), 1.25, band === 3 ? (u => u > 0 ? 'J' : 'j') : T3);
      dot(11.5, 1.4, shine);
      rust([[15, 0.6], [15, -spread], [16, spread], [11.5, 0]]);
      if (kingsblade) { kingLeaf(19, 23, 1.5); kingStone(11.5); }
      if (cutlass) { seaLine(15, 22); seaEye(11.5); }
      if (centurion) { fortDiscs(15.5, 2); fortBadge(11.5); }
    },
  };

  // ---- armour ----
  const strips = (y, n, c, cd, tip) => {         // the skirt of straps under a cuirass
    for (const [a, b] of [[6, 8], [10, 12], [14, 17], [19, 21], [23, 25]]) {
      R(a, y, b - a + 1, n, c); R(b, y, 1, n, cd); R(a + 1, y + n, b - a - 1 || 1, 1, cd);
      if (tip) R(a, y + n - 2, b - a + 1, 2, tip);
    }
  };
  const shoulderRim = x => 19 - Math.round((x - 11) * (x - 11) / 34);
  const armour = {
    head: () => {
      if (relic === 'eaglecrest') {
        eaglePlumes(R, 16, 1);
        // The three quills meet in a gold socket on the crown.
        R(11, 9, 10, 2, 'y'); R(12, 9, 8, 1, 'g'); R(12, 9, 3, 1, 'G');
        R(13, 10, 6, 2, 'g'); R(14, 10, 2, 1, 'G');
        mass(11, sym([5, 8, 10, 11, 11, 12, 12, 12]), METAL, 0.8);
        R(15, 11, 1, 6, 'l'); R(16, 11, 1, 6, 'd');
        both([[12, 12], [11, 13], [10, 14], [9, 14]], 'h', 'm');
        both([[13, 12], [12, 13], [11, 14], [10, 15]], 'm', 'D');
        // A blue fillet under a pair of wings that meet over the nose.
        R(4, 16, 24, 3, 'T'); R(5, 16, 21, 2, 't'); R(6, 16, 7, 1, 'b');
        both([[5, 14], [6, 15], [7, 16], [8, 16], [9, 17], [10, 17], [11, 17], [12, 18], [13, 18], [14, 18]], 'y', 'D');
        both([[5, 13], [6, 14], [7, 15], [8, 15], [9, 16], [10, 16], [11, 16], [12, 17], [13, 17], [14, 17]], 'G', 'g');
        both([[6, 13], [7, 14], [8, 14], [9, 15], [10, 15], [12, 16], [13, 16]], 'g', 'y');
        both([[10, 15], [11, 15], [13, 16], [14, 16]], 'G', 'g');
        // The plates are hinged high. Their lower edges turn under the jaw.
        mass(19, sym([11, 11, 10, 10, 9, 7]), { h: 'D', l: 'k', m: 'k', d: 'k', D: 'D' });
        const cheek = [[4, 8], [4, 8], [4, 8], [5, 9], [5, 10], [6, 11], [7, 12], [8, 12], [9, 13], [10, 13], [12, 13]];
        mass(19, cheek, METAL, 0.55); mass(19, cheek.map(([a, b]) => [31 - b, 31 - a]), METAL, 0.55);
        both([[5, 22], [6, 23], [6, 24], [7, 25], [8, 26], [9, 27], [10, 28], [11, 28], [12, 29]], 't', 'T');
        both([[8, 23], [9, 24], [10, 25], [11, 26], [12, 27]], 'D');
        both([[8, 24], [9, 25], [10, 26], [11, 27]], 'h', 'l');
        both([[8, 22], [9, 23], [10, 24], [11, 25]], 'g', 'y');
        mass(18, sym([14]), METAL, 0); R(3, 19, 26, 1, 'D');
        for (const x of [6, 25]) {
          disc(x + 0.5, 20.5, 2.2, G3);
          disc(x + 0.5, 20.5, 1.25, T3); put(x, 20, 'b');
        }
        // The gold beak comes to a point between the eyes.
        mass(16, sym([1, 2, 3, 2, 2, 1, 1, 1]), { h: 'G', l: 'G', m: 'g', d: 'y', D: 'y' });
        put(15, 17, 'h'); put(15, 21, 'G'); put(16, 23, 'D');
        return;
      }
      if (relic === 'oldhelm') {
        // Two broken lugs are all that is left of the champion's crest.
        R(11, 4, 10, 2, 'D'); R(12, 4, 8, 1, 'g');
        R(12, 2, 2, 2, 'y'); put(12, 2, 'G'); put(12, 3, 'g');
        R(17, 3, 3, 1, 'y'); put(18, 2, 'g'); put(17, 3, 'G');
        mass(5, sym([5, 7, 9, 10, 11, 11, 12, 12, 12, 12, 12]), METAL, 0.6);
        R(15, 5, 1, 9, 'l'); R(16, 5, 1, 9, 'd');
        P([[11, 5], [10, 6], [11, 6], [12, 6], [9, 7], [8, 8], [7, 9], [6, 10]], 'h');
        P([[18, 6], [19, 6], [20, 7], [21, 8], [22, 9], [24, 11]], 'd');
        // Each hollow is dark at the top and catches the light on the lip below it.
        P([[8, 9], [9, 8], [10, 8], [11, 8], [12, 9], [13, 9]], 'D');
        R(9, 9, 3, 1, 'd'); R(10, 10, 2, 1, 'm');
        P([[9, 10], [10, 11], [11, 11], [12, 10]], 'h');
        P([[19, 9], [20, 9], [21, 9], [22, 10], [20, 10], [21, 10]], 'D');
        P([[20, 11], [21, 11], [22, 11]], 'l'); put(21, 11, 'h');
        // The leaves of a gold wreath point inwards to the stud above the nose.
        both([[4, 11], [5, 12], [6, 13], [7, 14], [8, 14], [9, 15], [10, 15], [11, 15], [12, 15], [13, 15], [14, 15]], 'y', 'D');
        both([[4, 10], [5, 11], [6, 12], [7, 13], [8, 13], [9, 14], [10, 14], [11, 14], [12, 14], [13, 14], [14, 14]], 'G', 'g');
        both([[5, 10], [7, 11], [8, 12], [10, 12], [11, 13], [13, 12], [14, 13]], 'g', 'y');
        both([[4, 9], [7, 10], [10, 11], [13, 11]], 'G', 'g');
        // A wide brim shades the eyes. The two cheek pieces turn under the jaw.
        mass(16, sym([12, 11, 10, 10, 10, 9, 9, 8, 7, 6, 4]), { h: 'D', l: 'k', m: 'k', d: 'k', D: 'D' });
        const cheek = [[4, 8], [4, 8], [4, 8], [4, 9], [5, 10], [5, 11], [6, 12], [6, 12], [7, 13], [8, 13], [9, 13], [10, 12]];
        mass(18, cheek, METAL, 0.55); mass(18, cheek.map(([a, b]) => [31 - b, 31 - a]), METAL, 0.55);
        both([[8, 19], [8, 20], [9, 21], [10, 22], [11, 23], [12, 24], [12, 25], [13, 26], [13, 27], [13, 28]], 'g', 'G');
        both([[5, 22], [5, 23], [6, 24], [6, 25], [7, 26], [8, 27], [9, 28], [10, 29], [11, 29], [12, 29]], 'g', 'y');
        both([[7, 22], [8, 24], [10, 25], [10, 27]], 'D');
        both([[7, 23], [8, 25], [10, 26]], 'h', 'l');
        P([[22, 22], [23, 22], [23, 23], [24, 23]], 'D'); P([[22, 23], [23, 24]], 'l');
        mass(15, sym([13, 14, 14, 11]), METAL, 1);
        R(3, 16, 23, 1, 'g'); R(4, 16, 10, 1, 'G'); R(3, 17, 26, 1, 'D');
        R(15, 16, 2, 7, 'd'); R(15, 16, 1, 6, 'l'); R(14, 22, 4, 1, 'm'); put(14, 22, 'h');
        disc(16, 14.5, 2.4, G3); R(15, 14, 2, 2, 'y'); put(15, 14, 'h');
        for (const x of [6, 25]) {
          disc(x + 0.5, 19.5, 2.2, G3);
          disc(x + 0.5, 19.5, 1.35, I3); put(x, 19, 'G');
        }
        return;
      }
      if (relic === 'tidemask') {
        // Blackmere has turned the bronze green. The high places still catch the light.
        const green = { h: 'u', l: 'v', m: 'v', d: 'V', D: 'U' };
        mass(3, sym([4, 7, 9, 10, 11, 11, 11, 11, 11, 11, 11, 11, 11, 10, 10, 10, 10, 9, 9, 9, 8, 8, 7, 6, 5, 3]), green, 0.7);
        // The hammered sun of the temple stands above a fillet with two raised edges.
        mass(2, sym([1, 2, 3, 4, 5, 4, 3, 2, 1]), { h: 'l', l: 'm', m: 'd', d: 'D', D: 'U' });
        mass(3, sym([1, 2, 3, 4, 3, 2, 1]), { h: 'G', l: 'l', m: 'm', d: 'd', D: 'D' });
        R(15, 5, 2, 3, 'G'); R(14, 6, 4, 1, 'G'); put(15, 5, 'h'); put(15, 6, 'h');
        both([[14, 9], [13, 8], [12, 7]], 'D', 'U');
        both([[5, 7], [6, 6], [7, 5], [8, 4], [9, 4], [10, 3], [11, 3], [12, 3]], 'm', 'd');
        both([[9, 6], [10, 7]], 'l', 'm');
        both([[6, 8], [7, 8], [8, 8], [9, 8], [10, 9], [11, 9], [12, 9], [13, 10], [14, 10], [15, 11]], 'G', 'm');
        both([[6, 9], [7, 9], [8, 9], [9, 9], [10, 10], [11, 10], [12, 10], [13, 11], [14, 11], [15, 12]], 'd', 'D');
        both([[8, 6], [9, 5], [10, 4], [11, 7], [12, 8]], 'u', 'V');
        // Deep openings under the brows. The bridge comes out to a point between them.
        for (const x of [5, 26]) {
          disc(x + 0.5, 13.5, 2.7, G3);
          disc(x + 0.5, 13.5, 1.65, u => u > 0 ? 'v' : 'U');
          put(x, 13, 'u');
          // A drop of bronze hangs from the pin.
          const p = x < 16 ? x - 2 : x + 2;
          R(p, 15, 1, 4, 'm'); put(p, 17, 'G');
          disc(p + 0.5, 20.5, 1.7, u => u > 0.4 ? 'G' : u < -0.4 ? 'd' : 'm');
          put(p, 19, 'l'); put(p, 20, 'v'); put(p, 22, 'd');
        }
        both([[8, 11], [9, 11], [10, 11], [11, 11], [12, 12], [13, 12], [14, 13]], 'l', 'm');
        both([[7, 13], [11, 12], [13, 13], [14, 14]], 'V', 'U');
        for (const x of [8, 18]) R(x, 14, 6, 2, 'k');
        both([[8, 13], [9, 13], [10, 13], [10, 16], [11, 16], [12, 16]], 'k');
        both([[13, 14], [8, 15]], 'U');
        both([[8, 16], [9, 16], [10, 17], [11, 17], [12, 17], [13, 16]], 'u', 'v');
        both([[7, 12], [8, 12], [9, 12], [10, 12], [11, 13], [12, 13]], 'G', 'm');
        mass(12, sym([1, 1, 1, 1, 1, 2, 2, 3, 2]), METAL);
        R(15, 13, 1, 7, 'l'); R(16, 14, 1, 6, 'd'); put(15, 19, 'G');
        both([[13, 20], [14, 20], [15, 21]], 'U');
        // The face is cast shut from the nose to the chin. Water has run down both cheeks.
        mass(22, sym([3, 4, 5, 5, 4, 3, 2]), green);
        both([[7, 17], [8, 18], [9, 19], [10, 19], [11, 20], [12, 21]], 'l', 'm');
        both([[7, 18], [8, 19], [9, 20], [10, 20], [11, 21], [12, 22]], 'm', 'd');
        both([[9, 21], [10, 22], [10, 23], [11, 24], [11, 25]], 'V', 'U');
        both([[8, 22], [9, 23], [9, 24], [10, 25], [11, 26], [12, 27], [13, 28]], 'G', 'm');
        P([[11, 18], [12, 18], [12, 19], [13, 22], [13, 23], [14, 24], [14, 25], [15, 26]], 'u');
        both([[9, 17], [9, 18], [10, 18], [11, 19], [11, 20]], 'v', 'V');
        both([[7, 20], [8, 21], [9, 22]], 'u', 'V');
        both([[6, 16], [6, 17], [7, 19]], 'm', 'd');
        both([[11, 22], [12, 23], [12, 24]], 'u', 'v');
        P([[7, 7], [8, 5], [9, 8], [8, 11], [9, 11], [15, 15], [14, 19], [8, 18], [13, 27]], 'G');
        P([[7, 10], [11, 8], [12, 10], [18, 18], [20, 20], [20, 22], [22, 19], [24, 17]], 'v');
        P([[19, 22], [19, 23], [18, 24], [18, 25], [17, 26], [17, 27]], 'V');
        return;
      }
      const B = relic ? 1 : band, lea = B === 0, pal = lea ? HIDE : METAL;
      if (relic) {
        // The centurion's horsehair fans out across the helm. Each lock leans away from the middle of the comb.
        mass(1, sym([5, 9, 11, 12, 13, 14, 14, 14, 14, 13]), { h: 'R', l: 'j', m: 'r', d: 'r', D: 'A' }, 0.9);
        both([[6, 3], [10, 2], [14, 1]], 'r', 'A');
        both([[2, 9], [3, 10], [4, 10], [5, 9], [6, 8], [7, 8], [8, 7], [9, 7], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [15, 6]], 'A');
        both([[2, 6], [3, 7], [4, 8], [5, 8], [5, 5], [6, 6], [7, 7], [8, 3], [9, 4], [10, 5], [11, 2], [12, 3], [12, 4], [15, 3], [15, 4]], 'r', 'A');
        both([[3, 8], [4, 9], [4, 5], [5, 6], [7, 4], [8, 5], [10, 3], [11, 4], [14, 2], [14, 3]], 'R', 'j');
        P([[7, 2], [8, 2], [9, 3], [12, 1], [13, 2], [16, 1], [16, 2], [19, 2], [18, 3], [22, 3], [21, 4], [25, 4], [24, 5], [28, 6]], 'R');
        R(11, 7, 10, 1, 'g'); R(11, 7, 5, 1, 'G');
        both([[8, 8], [9, 8], [6, 9], [7, 9], [5, 10], [6, 10]], 'G', 'g');
        both([[10, 7], [6, 11]], 'y');
      } else if (B >= 2) {
        // A hank of horsehair caught in a socket. The loose ends sweep back over the crown.
        mass(1, [[14, 20], [12, 22], [11, 23], [11, 18], [12, 17], [13, 17], [14, 17]], DYED, 0.3);
        P([[12, 4], [13, 3], [14, 2], [19, 4], [20, 4], [21, 4], [22, 4], [21, 5], [22, 5], [23, 5]], 'T');
        P([[13, 4], [14, 3], [15, 3], [16, 2], [17, 2]], B === 3 ? 'G' : 'l');
        P([[19, 2], [20, 2], [21, 3], [22, 3], [23, 4], [24, 5], [24, 6], [25, 6]], 't');
        if (B === 3) {
          R(22, 4, 3, 1, 'G'); R(23, 5, 3, 1, 'g'); R(24, 6, 3, 1, 'y');
          P([[10, 3], [9, 4], [10, 4], [10, 5], [11, 5], [11, 6]], 'G');
        }
        R(13, 7, 6, 1, 'g'); R(13, 7, 2, 1, 'G'); R(17, 7, 2, 1, 'y');
      }
      const top = B >= 2 || relic ? 8 : 5;
      mass(top, sym(top === 8 ? [6, 8, 9, 10, 10, 11, 11, 11, 11] : [3, 5, 7, 8, 9, 10, 10, 11, 11, 11, 11, 11]), pal, 0.9);
      if (lea) {
        // Two pieces of stitched hide under an iron band. The better cap has a strip over the seam.
        for (let y = 5; y < 14; y++) {
          put(15, y, hi ? 'l' : y % 2 ? 'e' : 'c'); put(16, y, hi ? 'd' : 'C');
        }
        if (hi) { R(14, 4, 4, 1, 'd'); R(15, 3, 2, 1, 'l'); }
        both([[12, 7], [11, 8], [10, 9], [9, 11], [9, 13]], 'C', 'c');
        R(5, 14, 22, 1, 'l'); R(5, 15, 22, 1, 'm'); R(5, 16, 22, 1, 'd'); R(21, 15, 6, 1, 'd');
        both([[7, 15], [15, 15]], 'h', 'l');
        P([[9, 15], [19, 15]], 'x'); if (!r) P([[13, 15], [24, 14]], 'p');
        R(10, 17, 12, 6, 'k');
        const flap = [[5, 10], [5, 10], [5, 9], [5, 9], [5, 9], [6, 10], [6, 10], [7, 11], [8, 11], [9, 10]];
        mass(17, flap, HIDE, 0.3); mass(17, flap.map(([a, b]) => [31 - b, 31 - a]), HIDE, 0.3);
        both([[7, 18], [8, 18], [7, 19], [8, 19]], 'C');
        both([[7, 18]], 'h', 'l'); both([[6, 21], [7, 23], [9, 25]], 'c', 'e');
        both([[10, 27], [11, 27], [11, 28]], 'c', 'C');
      } else if (B === 1) {
        // A soldier's helmet. The cheek plates swing inwards on pins just below the brim.
        if (!relic) {
          R(14, 4, 4, 1, 'd'); R(15, 3, 2, 1, 'l');
          if (hi) { R(15, 1, 2, 2, 'm'); put(15, 1, 'h'); }
          R(15, 5, 1, 9, 'l'); R(16, 5, 1, 9, 'd');
          both([[11, 8], [10, 9], [9, 10], [9, 11], [8, 12], [8, 13]], 'h', 'm');
        }
        const G = relic ? ['G', 'g', 'y'] : ['l', 'm', 'd'];
        R(5, 14, 22, 1, G[0]); R(5, 15, 22, 1, G[1]); R(5, 16, 22, 1, G[2]); R(22, 15, 5, 1, G[2]);
        P([[8, 15], [13, 15], [18, 15], [23, 15]], relic ? 'G' : 'v');
        const bw = hi ? 14 : 13;
        mass(17, sym([bw]), METAL, 0); R(16 - bw + 1, 18, bw * 2 - 2, 1, 'D');
        R(10, 18, 12, 6, 'k');
        const cheek = [[5, 9], [5, 9], [5, 9], [5, 9], [5, 9], [6, 9], [6, 10], [7, 10], [8, 10], [9, 10]];
        mass(18, cheek, METAL, 0.4); mass(18, cheek.map(([a, b]) => [31 - b, 31 - a]), METAL, 0.4);
        both([[5, 18], [6, 18], [7, 18], [8, 18], [9, 18]], 'd', 'D');
        if (relic) {
          // A chased brow with a blue glass boss. The hinged plates below it turn in under the jaw.
          R(10, 8, 12, 1, 'D'); R(11, 8, 4, 1, 'd');
          both([[12, 9], [11, 10], [10, 11]], 'h', 'l');
          both([[13, 9], [12, 10], [11, 11]], 'm', 'D');
          both([[7, 11], [8, 12], [9, 13], [12, 14], [13, 14]], 'D');
          both([[8, 11], [9, 11], [10, 12], [11, 12], [12, 13], [13, 13]], 'G', 'g');
          both([[9, 12], [10, 13], [11, 13]], 'g', 'y');
          both([[6, 15], [11, 15], [13, 15]], 'y'); both([[7, 15], [12, 15]], 'G', 'g');
          R(14, 12, 4, 5, 'y'); R(14, 12, 3, 4, 'G'); R(15, 11, 2, 6, 'g'); put(15, 12, 'G');
          R(15, 13, 2, 2, 't'); put(15, 13, 'b'); put(16, 14, 'T');
          R(4, 17, 10, 1, 'h'); R(18, 17, 9, 1, 'd');
          both([[10, 18], [11, 18], [12, 18], [13, 18]], 'D');
          both([[5, 19], [5, 20], [5, 21], [5, 22], [6, 23], [6, 24], [7, 25], [8, 26], [9, 27], [10, 28]], 'g', 'y');
          both([[6, 20], [7, 19], [7, 21], [8, 20]], 'y'); both([[7, 20]], 'G', 'g');
          both([[6, 22], [7, 23], [8, 24], [9, 25], [10, 26], [11, 27]], 'l', 'm');
          both([[7, 22], [8, 23], [9, 24], [10, 25], [11, 26], [11, 28]], 'm', 'd');
        } else {
          R(4, 17, 10, 1, 'h'); R(18, 17, 9, 1, 'm');
          both([[6, 19], [7, 19], [8, 19], [6, 20], [8, 20], [7, 21]], 'd', 'D');
          both([[7, 20]], 'h', 'l');
          both([[6, 22], [7, 23], [8, 24], [9, 25], [10, 26]], 'l', 'm');
          both([[10, 24], [11, 25], [11, 26], [11, 27], [10, 28]], 'm', 'l');
          if (hi) { R(15, 18, 2, 5, 'd'); R(15, 18, 1, 4, 'l'); }
        }
      } else {
        // The closed helm has a turned rim, a raised nose and vents cut in the cheeks.
        const imperial = B === 3, trim = imperial ? 'g' : 't', shade = imperial ? 'y' : 'T';
        both([[11, 10], [10, 11], [9, 12], [9, 13]], 'h', 'm');
        R(5, 14, 22, 1, 'l'); R(5, 15, 22, 1, trim); R(5, 16, 22, 1, shade);
        if (imperial) {
          // Two sprigs of laurel meet under a stone set in gold.
          for (let x = 6; x < 15; x += 3) { both([[x, 14], [x + 1, 15]], 'q'); both([[x + 1, 14]], 'G'); }
          R(14, 10, 4, 3, 'g'); R(15, 9, 2, 5, 'g'); R(15, 10, 2, 2, 'j'); put(15, 10, 'J');
        } else { R(15, 8, 1, 6, 'l'); R(16, 8, 1, 6, 'd'); }
        if (hi || imperial) {
          // Small wings rise from the pins at the temples.
          both([[5, 16], [4, 15], [4, 14], [3, 13], [3, 12], [2, 11], [2, 10]], trim, shade);
          both([[4, 16], [3, 15], [3, 14], [2, 13], [2, 12], [4, 12], [4, 13]], 'G', 'g');
          if (imperial) both([[2, 9], [2, 8], [3, 10], [3, 11], [4, 11]], 'G', 'g');
        }
        mass(17, sym([13]), METAL, 0);
        const mask = sym([11, 11, 11, 11, 11, 10, 10, 9, 8, 7, 6, 4]);
        mass(18, mask, METAL, 0.5);
        mask.forEach(([a, b], j) => { put(a, 18 + j, trim); put(b, 18 + j, shade); });
        R(12, 29, 8, 1, shade);
        R(6, 18, 20, 1, 'd'); R(8, 19, 6, 1, 'D'); R(18, 19, 6, 1, 'D');
        R(8, 20, 6, 2, 'k'); R(18, 20, 6, 2, 'k');
        both([[13, 20], [8, 21], [8, 22], [9, 22], [10, 22], [11, 22], [12, 22]], 'l', 'm');
        R(15, 18, 1, 8, 'h'); R(16, 18, 1, 8, 'd');
        both([[14, 26], [15, 26]], 'l', 'm');
        both([[14, 23], [14, 24], [13, 25], [12, 26], [11, 27]], 'm', 'D');
        both([[9, 24], [11, 24], [10, 26], [13, 27]], 'k');
        both([[6, 20], [7, 23], [8, 25], [10, 27]], 'G', 'g');
      }
    },
    chest: () => {
      if (relic === 'girdle') {
        // The shaded inside of the band, seen through the opening above the clasp.
        for (let x = 2; x < 30; x++) {
          const end = Math.min(x, 31 - x), y = 3 + Math.round((14 - end) ** 2 / 24);
          R(x, y, 1, 6, end < 6 ? 'C' : 'd');
          put(x, y, x < 14 ? 'b' : 'i'); put(x, y + 1, x % 5 === 0 ? 'l' : 'm');
          if (x % 4 === 0) R(x, y + 2, 1, 3, 'C');
          if (end < 6) R(x, y + 3, 1, 5, 'C');
        }
        P([[8, 7], [9, 7], [11, 5], [14, 7], [15, 7], [18, 6], [23, 8], [25, 10]], 'm');
        P([[7, 6], [17, 4], [18, 4], [23, 6]], 'l');
        // The two ends of the green knot hang behind the bark.
        limb(13, 19, 8, 28, 2.5, 2.1, u => u > 0.35 ? 'q' : u < -0.48 ? 'T' : 't');
        limb(18, 19, 22, 26, 2.6, 2.1, u => u > 0.4 ? 'q' : u < -0.5 ? 'T' : 't');
        P([[7, 26], [8, 26], [9, 27], [10, 27], [20, 25], [21, 25], [22, 24], [23, 24]], 'b');
        // A wire runs along either edge. Between them the ridges of bark stand across the band.
        for (let x = 2; x < 30; x++) {
          const end = Math.min(x, 31 - x), y = 14 - Math.round((14 - end) ** 2 / 26);
          const face = x < 4 || x > 25 ? 'd' : x < 12 ? 'c' : 'm';
          R(x, y, 1, 10, face);
          R(x, y + 1, 1, 1, x < 13 ? 'l' : 'c'); put(x, y + 8, 'd');
          if (x % 3 === 0) R(x, y + 2 + x % 2, 1, 4, end < 6 ? 'C' : 'd');
          if (x % 3 === 1) R(x, y + 3, 1, 3 + x % 2, x < 16 ? 'e' : 'c');
          put(x, y, end < 4 ? 'i' : x < 14 ? 'h' : 'b');
          put(x, y + 9, end < 4 ? 'I' : x < 16 ? 'b' : 'i');
        }
        // Crossed turns of silver wire hold the pieces of bark together.
        both([[4, 12], [5, 14], [6, 16], [7, 18], [8, 20], [9, 21]], 'b', 'i');
        both([[4, 13], [5, 15], [6, 17], [7, 19], [8, 21]], 'i', 'I');
        both([[4, 18], [5, 17], [6, 16], [7, 15], [8, 14], [9, 13]], 'h', 'b');
        both([[4, 19], [9, 22]], 'h', 'b');
        P([[22, 13], [25, 16], [23, 20], [27, 18], [20, 23]], 'h');
        P([[3, 13], [3, 14], [6, 19], [8, 17], [23, 16], [25, 19], [28, 14]], 'C');
        // A lobed oak leaf fastens the ends. Its stem passes through the silver ring.
        mass(10, sym([2, 4, 5, 6, 6, 6, 6, 6, 6, 6, 5, 4, 3, 2, 1]), { h: 'h', l: 'b', m: 'i', d: 'I', D: 'd' });
        mass(11, sym([2, 4, 5, 5, 5, 5, 5, 5, 5, 4, 3, 2]), { h: 'C', l: 'C', m: 'C', d: 'C', D: 'C' });
        const leaf = [1, 2, 2, 4, 4, 3, 5, 5, 3, 4, 3, 2];
        leaf.forEach((w, j) => {
          const y = 10 + j;
          R(16 - w, y, w, 1, 'q'); R(16, y, w, 1, 't');
          put(16 - w, y, j < 8 ? 'f' : 't'); put(15 + w, y, 'T');
        });
        R(15, 13, 1, 10, 'b'); R(16, 14, 1, 8, 'T');
        both([[12, 13], [13, 14], [14, 15], [12, 17], [13, 18], [14, 19]], 'f', 'q');
        P([[15, 12], [15, 13], [15, 16], [15, 20], [15, 23], [11, 12], [10, 15], [20, 13], [21, 17], [19, 21]], 'h');
        P([[19, 12], [21, 16], [20, 20], [17, 22]], 'b');
        return;
      }
      if (relic === 'bogiron') {
        // The black breastplate from under the bog oak. The high fold down the middle is worn to bare iron.
        const black = { h: 'l', l: 'v', m: 'm', d: 'd', D: 'p' };
        const shoulder = [[7, 11], [6, 11], [5, 11], [4, 11], [3, 12], [3, 12]];
        mass(2, shoulder, black); mass(2, shoulder.map(([a, b]) => [31 - b, 31 - a]), black);
        mass(8, sym([13, 12, 11, 10, 10, 10, 10, 9, 9, 9, 9, 10, 10]), black);
        wipe(13, 8, 6, 1); wipe(14, 9, 4, 1);
        // The leather shoulder straps turn through copper loops. The same copper binds the neck.
        both([[7, 2], [6, 3], [5, 4], [4, 5], [3, 6], [3, 7], [4, 8], [5, 9], [6, 10]], 'h', 'l');
        both([[11, 3], [11, 4], [11, 5], [12, 6], [12, 7], [13, 8], [13, 9], [14, 10], [15, 10]], 's', 't');
        for (const x of [7, 22]) {
          R(x, 2, 3, 6, 'C'); R(x, 2, 2, 6, 'c'); R(x, 2, 1, 3, 'e');
          put(x + 1, 3, 't'); put(x + 1, 4, 'C');
          R(x - 1, 5, 5, 3, 't'); R(x - 1, 5, 5, 1, 's'); R(x, 6, 3, 1, 'p'); put(x + 1, 6, 's');
          R(x, 8, 3, 1, 'd'); put(x + 1, 8, 't');
        }
        // Light bends round the breast and dies under the rim of the plate.
        both([[7, 11], [8, 12], [9, 13], [10, 13], [11, 14], [12, 14], [13, 14], [14, 14]], 'l', 'v');
        both([[6, 12], [7, 13], [8, 14], [9, 14], [10, 15], [11, 15], [12, 15], [13, 15], [14, 15]], 'd', 'p');
        R(8, 10, 5, 2, 'v'); R(8, 10, 4, 1, 'l'); put(8, 10, 'h');
        R(18, 10, 5, 2, 'm'); R(18, 10, 3, 1, 'v');
        R(15, 11, 1, 8, 'l'); R(16, 11, 1, 9, 'd'); R(15, 14, 1, 2, 'h');
        both([[7, 15], [7, 16], [7, 17], [7, 18]], 'l', 'v');
        both([[8, 16], [9, 17], [10, 17], [11, 18], [12, 18], [13, 18], [14, 19]], 'v', 'm');
        // The lower lip of each pit catches the light.
        for (const [x, y, w] of [[5, 7, 1], [10, 11, 2], [13, 12, 1], [19, 11, 1], [22, 9, 2], [9, 15, 1], [12, 17, 1], [20, 16, 2], [18, 17, 1]]) {
          R(x, y, w, 1, 'p'); put(x, y + 1, x < 16 ? 'l' : 'v');
        }
        // Two flared plates at the hips, with a pointed tongue between them.
        const hip = [[6, 11], [6, 11], [5, 11], [5, 10], [4, 10], [6, 10], [9, 10]];
        mass(22, hip, black); mass(22, hip.map(([a, b]) => [31 - b, 31 - a]), black);
        both([[6, 22], [7, 22], [8, 22], [9, 22], [10, 22], [11, 22], [5, 24], [4, 26]], 'l', 'v');
        both([[7, 23], [10, 23]], 's', 't');
        both([[5, 26], [6, 26], [7, 27], [8, 27], [9, 27]], 't', 'c');
        both([[8, 24], [9, 25]], 'd', 'p');
        mass(22, sym([3, 3, 3, 3, 3, 3, 2, 1]), black);
        R(15, 24, 1, 4, 'l'); R(16, 24, 1, 4, 'd');
        both([[13, 26], [14, 27], [15, 28]], 't', 'c');
        R(6, 19, 20, 3, 'C'); R(6, 19, 20, 1, 'c'); R(6, 21, 20, 1, 'p');
        both([[7, 20], [11, 20]], 's', 't');
        R(13, 19, 6, 4, 't'); R(13, 19, 6, 1, 's'); R(14, 20, 4, 2, 'p');
        R(15, 20, 2, 1, 't'); put(15, 20, 's'); put(13, 20, 's'); put(18, 22, 'c');
        return;
      }
      const lea = !relic && !band, pal = lea ? HIDE : METAL;
      const yoke = relic ? [[8, 10], [7, 11], [6, 12], [5, 12]] : [[7, 10], [6, 11], [6, 11], [5, 12]];
      mass(3, yoke, pal, 0.3); mass(3, yoke.map(([a, b]) => [31 - b, 31 - a]), pal, 0.3);
      const body = [[5, 26], [4, 27], [4, 27], [5, 26], [6, 25], [6, 25], [6, 25], [7, 24], [7, 24], [7, 24], [7, 24], [7, 24], [6, 25], [6, 25]];
      mass(7, body, pal, 0.5);
      wipe(13, 7, 6, 1); wipe(14, 8, 4, 1);                                                // the neck
      if (relic) {
        // The next row of silver scales shows between the rounded ends of the row above.
        const scales = [['llmd', 'hlmd', 'DlmD'], ['lmmd', 'lmmd', 'DmmD'], ['mmdD', 'mmdD', 'DmdD']];
        body.forEach(([a, b], j) => {
          const y = j + 7, shift = 2 * (Math.floor(j / 3) % 2);
          for (let x = a; x <= b; x++) if (at(x, y)) {
            const shade = x + Math.floor(j / 4);
            put(x, y, scales[shade < 15 ? 0 : shade < 24 ? 1 : 2][j % 3][(x + shift) % 4]);
          }
        });
        P([[8, 10], [9, 10], [11, 12], [17, 17], [21, 14]], 'h');
        // The neck and the armholes are bound in gold.
        both([[9, 3], [10, 3], [11, 3], [3, 7]], 'm', 'd');
        both([[7, 3], [8, 3], [6, 4], [5, 5], [4, 6]], 'h', 'l');
        both([[11, 4], [12, 5], [12, 6], [12, 7], [13, 8], [14, 9], [15, 9]], 'g', 'G');
        both([[4, 7], [5, 6], [6, 5], [7, 4], [8, 4]], 'g', 'y');
        both([[3, 8], [4, 9], [5, 10], [6, 11], [6, 12], [6, 13], [7, 14], [7, 15], [7, 16], [7, 17], [7, 18]], 'g', 'y');
        both([[4, 8], [5, 9], [6, 10], [7, 11], [7, 12]], 'h', 'd');
        // Gold shoes on the five tabs. The middle one hangs a little lower than the others.
        strips(22, 6, 'r', 'A');
        for (const x of [6, 10, 14, 19, 23]) {
          const w = x === 14 ? 4 : 3, y = x === 14 ? 28 : 26;
          R(x, 22, 1, 3, 'R'); put(x + 1, 23, 'G');
          R(x, y, w, 1, 'g'); put(x, y, 'G'); R(x, y + 1, w, 1, 'y');
        }
        R(6, 19, 20, 1, 'g'); R(6, 20, 20, 1, 'C'); R(6, 21, 20, 1, 'y');
        both([[8, 20], [11, 20]], 'G', 'g');
        R(13, 19, 6, 4, 'y'); R(13, 19, 6, 1, 'G'); R(13, 20, 1, 2, 'g');
        R(14, 20, 4, 2, 'k'); R(15, 20, 2, 2, 't'); put(15, 20, 'b');
        // The sash passes over the belt. Its loose ends fall outside the skirt.
        const silk = u => u > 0.48 ? 'R' : u < -0.48 ? 'A' : 'r';
        limb(23, 8, 7, 21, 2.3, 1.7, () => 'D');
        limb(23, 7, 7, 20, 2.3, 1.7, silk);
        P([[19, 10], [18, 11], [14, 14], [13, 15], [9, 18]], 'R');
        limb(7, 19, 2, 21, 1.4, 1.3, silk); limb(7, 20, 3, 27, 1.5, 1, silk);
        disc(7.5, 19.5, 2.6, silk);
        P([[5, 18], [6, 19], [7, 20], [8, 21], [5, 22], [4, 21]], 'A');
        P([[5, 19], [6, 20], [7, 21]], 'R'); put(6, 18, 'G'); P([[7, 19], [8, 20]], 'g');
        P([[2, 20], [2, 21], [2, 26], [3, 27]], 'g');
        for (const x of [9, 22]) {
          disc(x + 0.5, 6.5, 2.1, G3);
          disc(x + 0.5, 6.5, 1.2, u => u > 0 ? 't' : 'T'); put(x, 6, 'b');
        }
        return;
      }
      // Two straps come down over the turned edge of the neck. Each has a tongue through a square buckle.
      const fine = band >= 2, imperial = band === 3, bright = fine ? 'G' : 'l', dark = fine ? 'y' : 'D';
      const edge = imperial ? 'g' : fine ? 't' : lea ? 'C' : 'l', shade = imperial ? 'y' : fine ? 'T' : lea ? 'C' : 'd';
      both([[12, 7], [12, 8], [13, 8], [13, 9], [14, 9], [15, 9]], edge, shade);
      if (!lea) {
        const lip = hi || imperial ? 3 : 4;
        for (let x = lip; x <= 6; x++) both([[x, 7], [x, 8], [x, 9]], 'l', 'd');
        both([[5, 7], [6, 7]], 'h', 'm');
        both([[lip, 8], [lip + 1, 9], [lip + 2, 10], [6, 11], [6, 12], [7, 13]], edge, shade);
        if (fine) {
          both([[5, 6], [4, 5], [5, 5], [6, 4]], 'l', 'm');
          both([[4, 6], [5, 7], [6, 8]], 'h', 'l');
          if (imperial) both([[3, 4], [3, 5], [4, 4], [5, 4], [6, 3]], 'G', 'g');
        }
      }
      for (const x of [8, 21]) {
        R(x, 3, 3, 3, 'c'); R(x, 3, 1, 3, 'e'); R(x + 2, 3, 1, 3, 'C');
        put(x + 1, 4, 'C');
        R(x - 1, 6, 5, 3, dark); R(x - 1, 6, 5, 1, bright); R(x - 1, 7, 1, 1, bright);
        R(x, 7, 3, 1, 'k'); put(x + 1, 7, fine ? 'g' : 'm'); put(x + 1, 9, 'C');
      }
      if (lea) {
        // Stitches hold the sides of the jerkin. The iron plate comes to a point over the belly.
        for (let y = 11; y < 19; y += 2) both([[8, y], [9, y + 1]], 'C', 'e');
        mass(10, sym([5, 6, 6, 6, 6, 5, 4, 2]), METAL, 0.7);
        both([[10, 14], [11, 15], [12, 16], [14, 17], [15, 17]], 'd', 'D');
        both([[12, 11], [12, 15]], 'h', 'l');
        P([[20, 10], [21, 11], [21, 12], [21, 13], [20, 14]], 'm');
        P([[14, 12], [17, 14]], 'x');
        if (hi) { R(15, 10, 1, 7, 'l'); R(16, 10, 1, 7, 'd'); }
        else P([[13, 14], [18, 11]], 'p');
      } else {
        // A raised ridge between two rounded plates. Light catches the lips of the plates below them.
        R(15, 10, 1, 9, 'l'); R(16, 10, 1, 9, 'd');
        both([[7, 12], [8, 13], [9, 14], [10, 14], [11, 14], [12, 14], [13, 14], [14, 13]], 'd', 'D');
        both([[8, 10], [9, 10], [10, 10], [11, 11]], 'h', 'l');
        P([[21, 11], [22, 11], [23, 11], [22, 12], [21, 12], [20, 12], [19, 12]], 'm');
        both([[9, 15], [10, 15], [11, 15], [12, 15], [13, 15]], 'l', 'm');
        both([[7, 15], [8, 16], [9, 17], [10, 18]], 'm', 'D');
        both([[8, 18], [9, 18]], 'd', 'm');
        if (fine) {
          both([[11, 17], [12, 17], [13, 17], [14, 16]], 'd', 'D');
          both([[12, 18], [13, 18]], 'l', 'm');
          if (imperial) both([[8, 9], [9, 10], [10, 10], [11, 11], [12, 11], [13, 12], [12, 12]], 'g', 'G');
          if (hi || imperial) {
            R(14, 10, 4, 3, edge); R(15, 9, 2, 5, edge);
            R(15, 10, 2, 2, imperial ? 'j' : 'T'); put(15, 10, imperial ? 'J' : 'G');
          }
        }
      }
      // Five tabs hang from the belt. The wider one in the middle hangs lowest.
      if (hi || imperial) for (const x of [9, 13, 18, 22]) R(x, 22, 1, 4, fine ? 'T' : 'C');
      const n = hi || imperial ? 6 : 5;
      strips(22, n, fine ? 't' : 'c', fine ? 'T' : 'C');
      const tip = imperial ? 'G' : fine ? 'g' : 'e';
      both([[7, 23], [11, 23]], bright, fine ? 'g' : 'e');
      both([[7, 21 + n], [11, 21 + n]], tip);
      R(14, 22 + n, 4, 1, fine ? 'T' : 'C'); R(15, 23 + n, 2, 1, fine ? 'T' : 'C');
      R(15, 22 + n, 2, 1, tip);
      R(15, 23, 2, 1, bright); R(14, 24, 1, n - 2, fine ? 'T' : 'C');
      R(6, 19, 20, 3, 'C'); R(6, 20, 20, 1, 'c'); R(6, 19, 7, 1, lea ? 'c' : fine ? edge : 'd'); R(19, 19, 7, 1, shade);
      both([[8, 20], [11, 20]], bright, fine ? 'g' : 'm');
      R(13, 19, 6, 4, dark); R(13, 19, 6, 1, bright); R(13, 20, 1, 2, bright);
      R(14, 20, 4, 2, 'k'); R(15, 20, 3, 1, fine ? 'g' : 'm'); R(14, 22, 4, 1, fine ? 'g' : 'm');
      put(13, 19, fine ? 'h' : 'l');
    },
    legs: () => {
      const pair = (y, rows, colours, round) => {
        mass(y, rows, colours, round);
        mass(y, rows.map(([a, b]) => [31 - b, 31 - a]), colours, round);
      };
      if (relic === 'vinestaff') {
        // A fold down each shin catches the light. The iron is scored where it has turned a blow.
        pair(9, [[3, 13], [3, 13], [3, 13], [3, 13], [3, 13], [4, 13], [4, 13], [4, 12], [5, 12], [5, 12], [5, 12], [6, 12], [6, 12], [6, 12]], METAL, 0.45);
        for (const x of [8, 23]) {
          R(x, 12, 1, 10, 'l'); R(x + 1, 12, 1, 10, 'D');
          R(x, 14, 1, 4, 'h'); R(x - 1, 15, 1, 3, 'm');
          put(x + 1, 20, 'd'); put(x + 2, 17, 'm');
        }
        both([[5, 14], [5, 15], [6, 17], [7, 19]], 'l', 'D');
        both([[12, 14], [12, 15], [11, 16], [11, 17]], 'D', 'l');
        P([[5, 17], [6, 16], [7, 16], [24, 19], [25, 18]], 'D');
        P([[6, 17], [7, 17], [24, 20], [25, 19]], 'h');
        // The doctore buried them under the great oak on the day he was freed. A brass leaf lies on each knee.
        pair(2, [[6, 10], [4, 12], [3, 13], [3, 13], [3, 13], [3, 13], [3, 13], [4, 12], [5, 11], [6, 10], [7, 9]], METAL);
        pair(3, [[6, 10], [5, 11], [4, 12], [4, 12], [4, 12], [4, 12], [5, 11], [6, 10], [7, 9]], { h: 'r', l: 'r', m: 't', d: 'T', D: 'T' });
        for (const x of [8, 23]) {
          R(x, 6, 1, 6, 'y'); put(x + 1, 5, 'g'); put(x + 1, 8, 'g');
          for (const y of [5, 8]) {
            put(x - 3, y, 'G'); put(x + 3, y, 'g');
            R(x - 3, y + 1, 3, 1, 'g'); R(x + 1, y + 1, 2, 1, 'g'); put(x + 3, y + 1, 'y');
            put(x - 1, y + 2, 'g'); put(x + 1, y + 2, 'y');
          }
          P([[x, 4], [x - 1, 5], [x - 2, 6], [x - 1, 8], [x - 2, 9], [x, 10]], 'G');
          P([[x, 5], [x - 3, 5], [x - 1, 9]], 'o');
        }
        both([[3, 6], [4, 9], [5, 10], [6, 11]], 'h', 'd');
        both([[12, 9], [11, 10], [10, 11]], 'd', 'l');
        // Two buckles on the outside, with a tongue of red leather loose below the lower one.
        for (const [x, y] of [[2, 11], [4, 20]]) {
          for (let j = 0; j < 2; j++) {
            both([[x + j, y], [x + j, y + 2]], 't', 'T');
            both([[x + j, y + 1]], 'r', 't');
          }
          both([[x + 3, y], [x + 2, y + 1]], 'G', 'g');
          both([[x + 3, y + 1], [x + 3, y + 2], [x + 2, y + 2]], 'y');
          both([[x + 2, y]], 'o', 'G');
        }
        both([[4, 22], [3, 23], [3, 24], [2, 25]], 'r', 't');
        both([[4, 23], [4, 24], [3, 25], [3, 26]], 'T');
        // Linen at the ankle and narrow leather straps over the foot.
        pair(23, [[5, 13], [6, 12], [6, 12]], { h: 'o', l: 'n', m: 'n', d: 'N', D: 'C' });
        both([[6, 23], [7, 23], [10, 24], [11, 24]], 'o', 'N');
        both([[7, 25], [8, 24], [9, 24], [10, 23]], 'N', 'C');
        pair(26, [[5, 12], [4, 13], [3, 13], [3, 13]], HIDE, 0.3);
        both([[6, 26], [7, 27], [9, 27], [10, 26]], 's', 'e');
        both([[5, 27], [6, 28], [8, 26], [10, 28], [11, 27]], 'C');
        both([[8, 28]], 'G', 'g');
        R(3, 29, 11, 1, 'W'); R(18, 29, 11, 1, 'W');
        return;
      }
      if (relic === 'colossus') {
        // The flutes down the shin keep their green. The ribs between them are worn back to bronze.
        const old = { h: 'u', l: 'v', m: 'V', d: 'U', D: 'U' };
        pair(10, [[3, 13], [3, 13], [3, 13], [3, 13], [3, 13], [4, 13], [4, 13], [4, 12], [5, 12], [5, 12]], old, 0.45);
        for (let y = 12; y <= 19; y++) {
          const a = y < 15 ? 3 : y < 18 ? 4 : 5, b = y < 17 ? 13 : 12;
          both([[a, y]], 'm', 'D'); both([[b, y]], 'D', 'm');
          both([[a + 1, y]], 'u', 'V'); both([[b - 1, y]], 'V', 'u');
          both([[a + 2, y]], 'v', 'U'); both([[b - 2, y]], 'U', 'v');
        }
        for (const x of [8, 22]) {
          R(x - 1, 14, 1, 6, 'm'); R(x, 14, 1, 6, 'G'); R(x + 1, 14, 1, 6, 'd');
          R(x, 14, 1, 2, 'h'); put(x, 19, 'l');
        }
        both([[3, 12], [4, 15], [4, 16], [5, 19]], 'G', 'm');
        both([[4, 12], [5, 13], [5, 14], [6, 17], [12, 12]], 'v', 'V');
        // A cast of the emperor's face sits over each knee. The curls turn in above the brow.
        pair(2, [[5, 11], [3, 13], [2, 14], [2, 14], [2, 14], [2, 14], [2, 14], [3, 13], [4, 12], [5, 11], [6, 10], [7, 9]], old);
        for (const x of [8, 23]) {
          mass(4, [[x - 3, x + 3], [x - 4, x + 4], [x - 4, x + 4], [x - 4, x + 4], [x - 4, x + 4], [x - 3, x + 3], [x - 3, x + 3], [x - 2, x + 2], [x - 1, x + 1]], METAL);
          for (const dx of [-4, 0, 4]) {
            const a = x + dx, y = dx ? 4 : 3;
            disc(a + 0.5, y + 0.5, 1.8, M3); R(a - 1, y - 1, 2, 1, 'G');
            put(a - 1, y, 'l'); put(a, y, 'D'); put(a, y + 1, 'm'); put(a + 1, y, 'g');
          }
          R(x - 3, 6, 3, 1, 'G'); R(x + 1, 6, 3, 1, 'l');
          R(x - 3, 7, 3, 1, 'D'); R(x + 1, 7, 3, 1, 'D');
          put(x - 2, 7, 'k'); put(x + 2, 7, 'k');
          R(x, 6, 1, 2, 'G'); put(x, 8, 'h'); put(x + 1, 8, 'd');
          put(x - 2, 8, 'G'); put(x + 2, 8, 'l'); put(x, 9, 'd');
          R(x - 1, 10, 3, 1, 'k'); R(x - 1, 11, 2, 1, 'l'); R(x - 1, 12, 3, 1, 'm');
        }
        both([[3, 5], [3, 6], [3, 7], [4, 9], [5, 10], [6, 11]], 'G', 'd');
        both([[13, 5], [13, 6], [13, 7], [12, 9], [11, 10], [10, 11]], 'd', 'l');
        both([[3, 8], [5, 11], [6, 12], [7, 13], [8, 13], [9, 13], [10, 12], [11, 11], [13, 8]], 'U');
        both([[2, 6], [4, 10], [5, 12], [7, 14], [14, 5], [14, 6]], 'u', 'v');
        P([[10, 3], [9, 4], [10, 5], [26, 5], [27, 6]], 'D');
        P([[9, 3], [10, 4], [27, 4], [26, 6]], 'l');
        // Two bands at the ankle and crossed straps over the instep, as on the feet left on the plinth.
        for (const y of [20, 23]) {
          pair(y, [[4, 13], [4, 13]], METAL, 0.8);
          both([[4, y], [5, y], [6, y], [7, y], [8, y]], 'G', 'm');
          both([[5, y + 1], [12, y + 1]], 'h', 'G'); both([[9, y + 1]], 'D');
        }
        R(5, 22, 8, 1, 'U'); R(19, 22, 8, 1, 'U');
        pair(25, [[5, 12], [4, 12], [3, 13], [2, 13], [2, 13]], old);
        both([[5, 25], [11, 25], [6, 26], [10, 26], [7, 27], [9, 27], [6, 28], [10, 28]], 'G', 'l');
        both([[6, 25], [10, 25], [7, 26], [9, 26], [7, 28], [9, 28]], 'd', 'D');
        both([[4, 28], [12, 28]], 'l', 'm'); both([[8, 27]], 'h', 'G');
        R(2, 29, 12, 1, 'D'); R(18, 29, 12, 1, 'D');
        return;
      }
      if (relic) {
        // A narrow fold stiffens the leaf of bronze. It turns in towards the ankle with the shin.
        pair(7, [[6, 12], [5, 13], [5, 13], [5, 13], [5, 13], [5, 13], [6, 13], [6, 13], [7, 13], [7, 13], [7, 13], [8, 13], [8, 13], [8, 13], [8, 13], [7, 13], [7, 13], [8, 12]], METAL, 0.5);
        for (let y = 10; y < 21; y++) {
          const x = y < 15 ? 9 : 10;
          const light = y === 11 || y === 12 || y === 17 ? 'h' : 'G';
          both([[x, y]], light, 'd'); both([[x + 1, y]], 'd', light);
        }
        both([[6, 11], [6, 12], [7, 13], [7, 14], [8, 15]], 'l', 'D');
        both([[12, 11], [12, 12], [11, 13], [11, 14]], 'D', 'l');
        // A turned rim follows the point of the knee. A red binding runs behind it.
        pair(2, [[8, 10], [7, 11], [6, 12], [6, 12], [6, 12], [7, 11], [8, 10], [9, 9]], METAL, 0.8);
        both([[7, 4], [8, 3], [9, 2], [10, 3], [11, 4]], 'G', 'g');
        both([[7, 5], [8, 6], [9, 7], [10, 6], [11, 5]], 'd', 'D');
        both([[8, 5], [9, 6], [10, 5]], 'G', 'g'); both([[9, 4], [9, 5]], 'h', 'G');
        both([[6, 7], [7, 8], [8, 9], [9, 10], [10, 9], [11, 8], [12, 7]], 'D');
        both([[6, 6], [7, 7], [8, 8], [9, 9], [10, 8], [11, 7], [12, 6]], 'g', 'G');
        both([[5, 8], [6, 9], [7, 10], [11, 10], [12, 9], [13, 8]], 't');
        both([[5, 9], [13, 9]], 'o', 'G');
        // Three ivory feathers rise from the outside of each ankle, each with a cool edge below it.
        under = true;
        const feather = { h: 'h', l: 'o', m: 'b', d: 'i', D: 'I' };
        pair(12, [[2, 2], [2, 3], [2, 4], [3, 5], [4, 6], [5, 7], [6, 8], [7, 8]], feather, 0.5);
        pair(16, [[2, 2], [2, 3], [2, 4], [3, 6], [4, 7], [5, 7]], feather, 0.5);
        pair(20, [[2, 2], [2, 3], [3, 5], [4, 6]], feather, 0.5);
        under = false;
        both([[2, 12], [3, 13], [4, 14], [5, 15], [6, 16], [7, 17], [2, 16], [3, 17], [4, 18], [5, 19], [2, 20], [3, 21]], 'o', 'h');
        both([[8, 21], [9, 21], [10, 21], [11, 21], [12, 21], [13, 21]], 't');
        for (const x of [8, 23]) {
          disc(x + 0.5, 21.5, 2.1, G3);
          disc(x + 0.5, 21.5, 1.1, u => u > 0 ? 'j' : 't'); put(x, 21, 'J');
        }
        // The straps cross on the sandal below the flared lip.
        both([[8, 23], [9, 24], [10, 24], [11, 24], [12, 24], [13, 23]], 'G', 'g');
        pair(25, [[7, 12], [5, 12], [4, 13], [3, 13]], HIDE, 0.4);
        both([[5, 27], [6, 26], [7, 25], [8, 26], [9, 27], [10, 26], [11, 25]], 'e');
        both([[7, 27], [9, 25], [11, 27]], 'C');
        both([[8, 26]], 'G', 'g');
        R(3, 28, 11, 1, 'W'); R(18, 28, 11, 1, 'W');
        return;
      }
      // The calves bow outwards. Both plates catch the light on the left.
      const lea = !band, fine = band >= 2, imperial = band === 3, pal = lea ? HIDE : METAL;
      const shin = [[4, 12], [3, 12], [3, 12], [3, 12], [3, 12], [3, 12], [3, 12], [4, 12], [4, 12], [4, 12], [5, 12], [5, 11], [5, 11], [5, 11], [6, 11], [6, 11], [5, 12], [4, 12], [5, 11]];
      pair(8, shin, pal, 0.4);
      both([[12, 13], [12, 14], [12, 15], [12, 16], [12, 17], [11, 18]], lea ? 'c' : 'm', lea ? 'e' : 'l');
      P([[28, 13], [28, 14], [27, 15], [27, 16], [27, 17], [26, 18], [26, 19]], lea ? 'c' : 'm');
      // Leather wraps the cheaper pair. A narrow splint over the ties gives way to a ridge beaten into the metal.
      if (lea) {
        for (const y of [13, 17]) {
          both([[4, y], [5, y], [6, y + 1], [7, y + 1], [10, y + 2], [11, y + 2]], 'C');
          both([[6, y], [7, y], [10, y + 1], [11, y + 1]], 'e');
        }
      } else {
        both([[5, 13], [5, 14], [6, 15], [6, 16], [7, 17]], 'm', 'd');
        both([[11, 12], [11, 13], [11, 14], [10, 15], [10, 16]], 'D', 'm');
      }
      for (const x of [8, 22]) {
        R(x, 11, 1, 13, imperial ? 'G' : fine || hi ? 'h' : 'l');
        R(x + 1, 11, 1, 13, imperial ? 'g' : 'd');
      }
      if (lea) { both([[8, 13], [9, 20]], 'x'); if (!r) both([[8, 16]], 'p'); }
      else both([[7, 13], [10, 22]], 'h', 'l');

      // The knee sits under a rounded cap with a turned lip.
      const trim = imperial ? 'g' : fine ? 't' : lea ? 'C' : 'l', shade = imperial ? 'y' : fine ? 'T' : lea ? 'C' : 'D';
      const cap = [[5, 11], [4, 12], [4, 12], [4, 12], [5, 11], [7, 10]];
      if (!lea) cap.unshift([6, 10]);
      if (hi || imperial) { cap[0] = [5, 11]; cap.unshift([7, 9]); }
      pair(10 - cap.length, cap, pal, 0.9);
      if (!lea && (hi || imperial)) both([[3, 5], [3, 6], [13, 5], [13, 6]], trim, shade);
      if (fine) both([[3, 7], [3, 8], [13, 7], [13, 8]], trim);
      both([[4, 7], [5, 8], [6, 8], [7, 9], [8, 9], [9, 9], [10, 9], [11, 8], [12, 7]], trim);
      both([[5, 7], [6, 7], [7, 8], [8, 8], [9, 8], [10, 8], [11, 7]], lea ? 'e' : 'm', lea ? 'c' : 'd');
      both([[5, 9], [6, 9], [7, 10], [8, 10], [9, 10], [10, 10], [11, 9]], lea ? 'C' : 'D');
      if (fine) {
        both([[5, 5], [6, 4], [7, 4], [8, 3], [9, 4], [10, 4], [11, 5]], trim);
        both([[8, 8], [9, 8]], 'G', 'g');
        if (imperial) {
          both([[3, 3], [3, 4], [4, 4], [12, 4], [13, 4], [13, 3]], 'G', 'g');
          both([[7, 6], [8, 5], [9, 5], [10, 6], [8, 7], [9, 7]], 'g');
          both([[8, 6]], 'J', 'j'); both([[9, 6]], 'j', 'J');
        }
      } else if (lea) {
        both([[6, 5], [7, 6], [9, 6], [10, 5]], 'C');
        both([[8, 6]], 'h', 'l');
        if (hi) both([[6, 4], [7, 4], [8, 4], [9, 4], [10, 4]], 'l', 'm');
      } else both([[6, 4], [7, 4], [5, 5]], 'h', 'l');

      // Two leather bindings buckle on the outside, one below the knee and one above the ankle.
      for (const [x, y] of [[2, 11], [4, 20]]) {
        both([[x + 3, y]], 'e', 'c');
        both([[x + 1, y + 1], [x + 3, y + 1]], 'C');
        both([[x, y], [x + 1, y], [x + 2, y], [x, y + 1]], fine ? 'G' : 'l', fine ? 'g' : 'l');
        both([[x + 2, y + 1]], 'k');
        both([[x + 1, y + 2], [x + 2, y + 2]], 'c', 'e');
      }
      // The plate flares over the top of the sandal.
      both([[5, 24], [6, 24], [7, 25], [8, 25], [9, 25], [10, 25], [11, 24], [12, 24]], trim);
      both([[6, 25], [7, 26], [8, 26], [9, 26], [10, 26], [11, 25]], shade);
      pair(27, [[5, 11], [3, 11], [2, 11]], HIDE, 0.3);
      both([[3, 28], [4, 28], [5, 27], [6, 27], [8, 28], [9, 27]], 'e');
      both([[6, 28], [7, 27], [10, 27]], 'C');
      R(2, 29, 10, 1, 'W'); R(20, 29, 10, 1, 'W');
    },
    arms: () => {
      if (relic === 'bracers') {
        // A pair of iron guards, wide at the elbow and bound with leather at the wrist.
        const guard = (x, y, side) => {
          const bar = (u, v, w, h, c) => R(x + u, y + v, w, h, c);
          const dot = (u, v, c) => put(x + u, y + v, c);
          // The far lip and the hollow inside the rolled leather lining.
          mass(y, [[x - 3, x + 3], [x - 5, x + 5], [x - 6, x + 6], [x - 6, x + 6]], HIDE);
          bar(-3, 0, 6, 1, 'e'); bar(-5, 1, 3, 1, 'e'); bar(-3, 1, 7, 1, 'C');
          bar(-4, 2, 9, 2, 'k'); bar(-3, 2, 4, 1, 'W'); dot(-5, 2, 'g');
          dot(-2, 0, 's'); dot(2, 0, 'c'); dot(4, 1, 'a'); dot(5, 2, 'c');
          // Each hoop bows down in front. The upper edge catches the light on the left.
          const hoop = (v, r, h) => {
            for (let u = -r; u <= r; u++) {
              const edge = r - Math.abs(u), z = v + (edge === 0 ? 0 : edge < 3 ? 1 : 2);
              const face = u === -r ? 'd' : u < -1 ? 'l' : u < 2 ? 'm' : u < r - 1 ? 'd' : 'D';
              bar(u, z, 1, h, face);
              dot(u, z, u < -1 ? 'h' : u < r - 1 ? 'l' : 'm');
              dot(u, z + h - 1, u < 0 ? 'd' : 'D');
            }
          };
          bar(-5, 4, 11, 6, 'C'); bar(-4 + side, 9, 9, 11, 'W');
          hoop(3, 6, 4);
          // Brass studs fasten the ends of the band to the hide.
          for (const d of [-1, 1]) {
            bar(d * 5 - 1, 5, 2, 2, 'y'); dot(d * 5 - 1, 5, 'G'); dot(d * 5, 5, 'g');
          }
          dot(-2, 6, 'h'); dot(1, 5, 'm'); dot(3, 7, 'l');
          bar(-4, 8, 3, 1, 'e'); bar(-1, 9, 5, 1, 'c');
          x += side;
          hoop(8, 5, 7);
          // The cutters' red marks are still on the blocks in the great quarry.
          bar(-1, 11, 1, 5, 'r'); bar(-3, 12, 5, 1, 'r'); bar(2, 11, 1, 4, 'r');
          if (side < 0) bar(-1, 15, 4, 1, 'r');
          dot(-4, 10, 'h'); dot(-4, 14, 'h'); dot(4, 12, 'm');
          dot(0, 10, 'h'); dot(-3, 13, 'm'); dot(3, 14, 'D');
          // A short strap comes through the buckle and hangs clear of the wrist.
          bar(-4, 16, 9, 3, 'C'); bar(-3, 17, 7, 1, 'c'); bar(-3, 17, 3, 1, 'e');
          bar(-5 * side, 16, 1, 6, 'c'); bar(-6 * side, 17, 1, 4, 'C');
          dot(-5 * side, 16, 'e'); dot(-5 * side, 18, 'g'); dot(-5 * side, 20, 'W');
          bar(-2, 16, 4, 3, 'y'); bar(-2, 16, 4, 1, 'G'); bar(-2, 17, 1, 2, 'g');
          bar(-1, 17, 2, 1, 'C'); dot(0, 17, 'g');
          x += side;
          hoop(17, 4, 4);
          bar(-2, 22, 5, 2, 'C'); bar(-2, 22, 3, 1, 'c'); dot(-2, 22, 'e'); dot(0, 21, 'l');
          dot(-2, 20, 'D'); dot(2, 20, 'D'); dot(-2, 19, 'G'); dot(2, 19, 'g');
        };
        guard(23, 2, -1); guard(8, 6, 1);
        return;
      }
      if (relic) {
        // The hill-king's ring winds three times round the arm. Inside the gold lip the iron is bare.
        const bend = [4, 3, 2, 2, 1, 1, 1, 1, 0, 0, 0, 0, 0];
        for (const y of [3, 10, 17]) {
          for (let x = 3; x <= 28; x++) {
            const u = Math.min(x, 31 - x), z = y + bend[u - 3];
            if (y > 3 && u >= 10) continue;      // Only the ends of the lower turns show behind the arm.
            const light = x < 12 || (x >= 19 && x <= 21);
            put(x, z, y === 3 ? (light ? 'G' : 'g') : 'D');
            put(x, z + 1, y === 3 ? (light ? 'g' : 'y') : 'd');
            put(x, z + 2, x > 19 ? 'm' : 'd');
            put(x, z + 3, 'D');
          }
        }
        P([[8, 4], [9, 4], [10, 4], [11, 3]], 'h');
        P([[21, 6], [22, 6], [23, 7]], 'l');
        // The nearer turns cross the far ones. A lozenge is cut into the middle of each.
        for (const y of [11, 18, 25]) {
          for (let x = 3; x <= 28; x++) {
            const u = Math.min(x, 31 - x), z = y - bend[u - 3];
            const light = x < 9 || x === 12 || x === 13;
            put(x, z, light ? 'o' : x < 25 ? 'G' : 'g');
            put(x, z + 1, light ? 'G' : x < 24 ? 'g' : 'y');
            put(x, z + 2, x < 16 ? 'g' : 'y');
            put(x, z + 3, x < 15 ? 'y' : 'F');
          }
          both([[14, y + 1], [15, y]], 'D');
          both([[14, y + 2]], 'F');
          both([[15, y + 1]], 'o', 'G'); both([[15, y + 2]], 'g', 'F');
          both([[11, y + 1], [12, y]], 'h', 'G');
          both([[10, y], [11, y - 1]], 'G', 'g');
          both([[13, y + 2]], 'y', 'F');
          // Iron collars with gold edges bind the turns where they come into the light.
          both([[6, y - 1], [7, y - 2]], 'h', 'G');
          both([[6, y], [7, y - 1], [8, y - 2]], 'm', 'd');
          both([[6, y + 1], [7, y], [8, y - 1], [9, y - 2]], 'D');
          both([[7, y + 1], [8, y], [9, y - 1], [10, y - 2]], 'G', 'g');
          both([[4, y - 5], [5, y - 4], [5, y - 3], [6, y - 3]], 'G', 'y');
          P([[4, y - 4], [4, y - 3], [5, y - 2]], 'h');
          P([[26, y - 3], [27, y - 4]], 'g'); put(27, y - 3, 'G');
        }
        // A violet stone sits in a stepped gold setting on the last turn.
        disc(24.5, 24.5, 3.7, G3);
        R(23, 22, 3, 5, 'I'); R(22, 23, 5, 3, 'I');
        R(23, 23, 3, 3, 'j');
        P([[22, 24], [24, 22], [25, 22], [26, 23]], 'j');
        P([[23, 24], [24, 23], [25, 25]], 'J'); put(23, 23, 'h');
        P([[21, 23], [22, 22], [23, 21]], 'o');
        P([[26, 26], [25, 27], [27, 25]], 'g');
        P([[23, 27], [24, 27]], 'F');
        return;
      }
      // The arm bends from the shoulder on the left to the elbow below and back up to a closed hand.
      const lea = !band, fine = band >= 2, imperial = band === 3;
      const trim = imperial ? 'g' : fine ? 't' : lea ? 'c' : 'm', shade = imperial ? 'y' : fine ? 'T' : lea ? 'C' : 'D';
      const pin = fine ? 'G' : 'l', rim = fine ? 'g' : 'd';
      // Each plate overlaps the next. The joins curve round the arm and dip into shadow underneath.
      const plates = (u, t) => {
        const a = t * (imperial ? 5 : 4) + u * u * 0.25 + 0.08, j = Math.floor(a), seam = a - j;
        const hide = lea && j % 2 === 1;
        if (seam < 0.27) return u < -0.45 ? 'k' : lea ? 'C' : 'D';
        if (seam < 0.49) return fine ? (u > -0.3 ? trim : shade) : hide ? 'e' : u > 0 ? 'h' : 'm';
        return (hide ? HIDE : METAL)[tone5(u - 0.12)];
      };
      limb(5, 10, 21, 23, 5.2, 4.6, plates);
      limb(23.5, 8, 22, 23, 3.6, 5.4, plates);
      P([[18, 14], [18, 15], [18, 16], [17, 17], [17, 18], [17, 19]], 'k');
      if (lea) { P([[9, 14], [16, 19], [23, 10]], 'x'); if (!r) P([[15, 20], [21, 11]], 'p'); }

      // The shoulder cap sits over a band with the two ends of its tie hanging free.
      const cap = [[5, 8], [4, 10], [3, 11], [2, 12], [2, 12], [2, 11], [2, 10], [2, 9], [3, 8], [4, 7]];
      if (hi || imperial) cap.unshift([6, 9]);
      if (fine) { cap[1] = [3, 11]; cap[2] = [2, 12]; }
      mass(14 - cap.length, cap, lea ? HIDE : METAL, 0.8);
      P([[2, 10], [3, 11], [4, 12], [5, 12], [6, 12], [7, 11], [8, 11], [9, 10], [10, 9], [11, 8], [12, 8]], trim);
      P([[3, 12], [4, 13], [5, 13], [6, 13], [7, 12], [8, 12], [9, 11], [10, 10], [11, 9], [12, 9]], shade);
      if (hi || imperial) P([[3, 6], [4, 5], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 5], [11, 6]], fine ? 'G' : 'l');
      if (imperial) P([[4, 3], [5, 3], [6, 2], [7, 2], [8, 2], [9, 2], [10, 3], [11, 4]], 'g');
      disc(6.5, 8.5, 2, fine ? G3 : I3);
      put(6, 8, imperial ? 'j' : pin);
      P([[2, 14], [2, 15], [1, 16], [4, 14], [4, 15], [5, 16], [5, 17]], fine ? 't' : 'e');
      P([[3, 14], [3, 15], [2, 16], [1, 17], [4, 16], [4, 17], [5, 18]], fine ? 'T' : 'C');
      R(3, 12, 3, 2, 'C'); R(3, 12, 2, 1, pin); put(4, 13, rim);

      // The fingers curl into the palm and the thumb closes across them.
      R(19, 2, 7, 4, 's'); R(20, 1, 5, 1, 's'); R(20, 6, 6, 2, 'S');
      for (const x of [20, 22, 24]) R(x, 2, 1, 2, 'S');
      R(26, 3, 1, 3, 'S'); R(23, 5, 3, 1, 'S'); R(20, 4, 5, 1, 'S');
      R(18, 4, 2, 2, 's'); R(19, 6, 3, 1, 's');
      P([[21, 4], [22, 4], [23, 5], [22, 6]], 'C');
      R(19, 8, 9, 2, shade); R(19, 8, 7, 1, trim); R(20, 9, 6, 1, 'C');
      R(21, 8, 2, 1, pin); put(22, 9, rim);

      // The elbow turns under a leather patch or a domed plate with a pin in the middle.
      const radius = [5, 5.5, 6, 6.5][band] + (hi ? 0.5 : 0);
      if (hi || imperial) {
        mass(21, [[24, 27], [24, 28], [24, 29], [24, 29], [24, 28], [24, 28], [24, 26]], lea ? HIDE : METAL);
        P([[28, 23], [28, 24]], trim);
      }
      disc(22, 23, radius, u => u > 0.81 || u < -0.81 ? shade : (lea ? HIDE : METAL)[tone5(u * 1.3)]);
      disc(22, 23, fine ? 4.5 : 3.5, u => u > 0 ? trim : shade);
      disc(22, 23, fine ? 3.4 : 2.5, lea ? L3 : M3);
      disc(22, 23, imperial ? 2.4 : 1.5, imperial ? (u => u > 0 ? 'J' : 'j') : fine ? G3 : I3);
      put(21, 22, imperial ? 'J' : 'h');
      if (!lea) P([[18, 21], [19, 20], [20, 19]], 'h');
    },
    shoulders: () => {
      if (relic === 'wolfmantle') {
        // The winter coat falls in two long points. The pale underfur shows where the locks part.
        const grey = { h: 'b', l: 'f', m: 'm', d: 'F', D: 'I' };
        const mantle = [[7, 13], [5, 14], [4, 15], [3, 15], [2, 14], [3, 13], [2, 12], [2, 11], [2, 10], [3, 9], [3, 10], [3, 9], [4, 9], [4, 8], [5, 7], [5, 5]];
        mass(14, mantle, grey); mass(14, mantle.map(([a, b]) => [31 - b, 31 - a]), grey);
        both([[3, 18], [5, 18], [4, 19], [3, 20], [2, 21], [7, 21], [6, 22], [5, 23], [5, 24], [4, 25]], 'h', 'f');
        both([[6, 18], [5, 19], [4, 20], [3, 21], [2, 22], [8, 21], [7, 22], [6, 23], [6, 24], [5, 25], [5, 26], [5, 27]], 'f', 'm');
        both([[6, 19], [6, 20], [5, 21], [5, 22], [4, 23], [9, 22], [8, 23], [8, 24], [7, 25], [6, 26], [6, 27], [5, 28], [7, 28]], 'F', 'I');
        both([[8, 20], [7, 20], [10, 21], [10, 22], [9, 23], [9, 24], [8, 25], [7, 26], [6, 28]], 'I', 'U');
        both([[9, 25], [8, 26], [8, 27], [5, 29]], 'm', 'F');
        both([[2, 20], [3, 19], [4, 18], [5, 17], [7, 18], [8, 19], [9, 19], [11, 20]], 'I', 'U');
        // Tufts of pale hair rise inside the pointed ears.
        const ear = [[6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [6, 11], [7, 12], [7, 11], [7, 10]];
        mass(2, ear, grey); mass(2, ear.map(([a, b]) => [31 - b, 31 - a]), grey);
        both([[6, 2], [6, 3], [7, 3], [6, 4], [8, 4], [9, 5], [10, 6]], 'f', 'b');
        both([[7, 4], [7, 5], [8, 5], [7, 6], [9, 6], [7, 7]], 'U');
        both([[8, 6], [8, 7], [9, 7]], 'u');
        both([[7, 8], [8, 8]], 'f', 'm');
        // The wolf of the stone looks straight out. The cheeks flare into a pointed ruff.
        mass(5, sym([3, 5, 6, 7, 8, 9, 9, 10, 11, 12, 10, 11, 9, 7, 5, 3]), grey);
        both([[14, 5], [12, 6], [13, 6], [14, 7], [10, 7], [11, 7], [12, 8], [13, 9], [14, 10], [14, 11]], 'F', 'I');
        both([[7, 11], [6, 12], [5, 13], [9, 12], [8, 13], [7, 14], [10, 13], [9, 14], [8, 15], [7, 15], [6, 16], [5, 16], [10, 16], [11, 15], [11, 14]], 'b', 'm');
        both([[6, 14], [7, 13], [8, 12], [10, 14], [9, 15], [8, 16], [7, 16], [6, 17], [9, 16], [8, 17], [10, 17], [9, 18], [5, 14], [6, 13], [7, 12]], 'h', 'f');
        both([[7, 17], [8, 18], [10, 18], [11, 19], [10, 19]], 'F', 'I');
        // The black under the brows sweeps down the sides of the long muzzle.
        both([[8, 10], [9, 10], [10, 10], [11, 10], [12, 11], [13, 12], [14, 13], [13, 13], [12, 13], [11, 12], [10, 12], [9, 11]], 'k');
        both([[9, 9], [10, 9], [11, 9], [12, 10], [13, 11]], 'h', 'f');
        both([[10, 11]], 'G'); both([[11, 11], [12, 12]], 'g');
        both([[13, 14], [12, 15], [11, 16], [11, 17]], 'I', 'U');
        R(15, 7, 1, 6, 'f'); R(16, 7, 1, 6, 'm'); put(15, 9, 'b');
        mass(14, sym([2, 3, 4, 4, 4, 3, 2]), { h: 'h', l: 'h', m: 'f', d: 'b', D: 'm' });
        both([[11, 13], [12, 14], [12, 17], [13, 19]], 'b', 'm');
        R(14, 15, 4, 2, 'k'); R(15, 17, 2, 1, 'k'); put(14, 15, 'F'); put(15, 15, 'I');
        R(12, 18, 8, 1, 'k'); both([[12, 19], [12, 20]], 'o', 'n'); R(14, 20, 4, 1, 'I');
        // Two short chains run to the iron clasp below the jaw.
        both([[9, 20], [11, 21]], 'G', 'g'); both([[10, 20], [12, 21]], 'g', 'y');
        both([[9, 21], [10, 21], [11, 22], [12, 22]], 'y', 'U');
        disc(16, 23.5, 3.2, M3); disc(16, 23.5, 2.6, G3);
        R(15, 23, 2, 2, 't'); put(14, 21, 'h'); put(15, 22, 'J'); put(16, 22, 'j'); put(15, 23, 'r');
        return;
      }
      if (relic) {
        // The paws of the fell lion hang over the shoulders. The middle claws reach a little further.
        const arm = [[6, 14], [4, 14], [3, 13], [2, 12], [2, 11], [2, 10], [2, 9], [3, 9], [3, 8], [3, 8], [3, 8], [2, 9], [2, 9]];
        mass(12, arm, FUR, 0.5); mass(12, arm.map(([a, b]) => [31 - b, 31 - a]), FUR, 0.5);
        both([[4, 14], [3, 15], [3, 16], [3, 17], [4, 18], [4, 19], [5, 17], [5, 20], [4, 21], [6, 21], [7, 20]], 'l', 'f');
        both([[2, 18], [3, 19], [4, 20], [6, 19], [7, 18], [3, 22], [4, 23], [6, 23], [7, 22], [8, 21]], 'F', 'C');
        both([[9, 18], [8, 19], [8, 20], [7, 21], [8, 22]], 'C', 'O');
        for (const x of [2, 4, 6, 8]) {
          const y = x === 4 || x === 6 ? 27 : 26;
          both([[x, y - 2]], 'l', 'f'); both([[x + 1, y - 2]], 'f', 'F'); both([[x, y - 1]], 'f');
          both([[x + 1, y - 1], [x + 1, y]], 'C', 'O'); both([[x, y]], 'o', 'n');
        }
        both([[4, 24], [6, 24]], 'G', 'l');
        // Locks of mane sweep out from the temples and turn in under the chin.
        mass(2, sym([2, 6, 8, 9, 10, 10, 10, 11, 10, 11, 11, 10, 10, 9, 7, 6, 4, 3, 1]), { h: 'e', l: 'c', m: 'F', d: 'C', D: 'O' }, 0.55);
        both([[10, 2], [11, 3], [12, 4], [14, 4], [13, 2], [14, 2], [15, 3]], 'e', 'c');
        both([[8, 8], [7, 9], [6, 10], [7, 12], [6, 13], [8, 15], [7, 16], [12, 17], [13, 18]], 'f', 'e');
        both([[6, 8], [5, 9], [9, 9], [8, 10], [7, 11], [6, 11], [8, 13], [7, 14], [6, 15], [9, 15], [9, 16], [10, 17], [11, 18]], 'C', 'O');
        both([[5, 11], [4, 12], [5, 14], [4, 15], [6, 17], [7, 17], [8, 18], [11, 19], [13, 17], [14, 19]], 'c', 'C');
        both([[10, 14], [11, 15], [11, 16], [12, 18], [12, 19], [13, 20]], 'C', 'O');
        P([[12, 3], [13, 4], [15, 2], [16, 2], [18, 3], [7, 8], [6, 9], [5, 12], [4, 13]], 'f');
        for (const x of [9, 22]) {
          disc(x + 0.5, 5.5, 2.2, u => u > 0 ? 'l' : 'F');
          disc(x + 0.5, 5.5, 1.3, u => u > 0 ? 'C' : 'k');
        }
        // A heavy brow over amber eyes, a broad nose and two pale pads for the whiskers.
        mass(5, sym([3, 5, 6, 6, 6, 6, 6, 5, 5, 4, 3]), { h: 'G', l: 'l', m: 'f', d: 'f', D: 'F' }, 0.6);
        both([[12, 5], [13, 5], [14, 6]], 'c', 'C'); both([[15, 5]], 'F');
        both([[10, 7], [11, 7], [12, 7], [13, 8]], 'G', 'l');
        both([[10, 8], [11, 8], [12, 8], [11, 9], [13, 9], [13, 10], [14, 11]], 'k');
        both([[12, 9]], 'g'); both([[11, 10], [12, 10]], 'G', 'l');
        R(15, 9, 1, 3, 'l'); R(16, 9, 1, 3, 'f');
        both([[11, 13], [12, 13], [14, 13], [12, 14], [13, 14]], 'n', 'N');
        both([[11, 12], [12, 12], [13, 12], [13, 13], [14, 14]], 'o', 'n');
        both([[8, 12], [9, 12], [10, 13], [8, 14], [9, 14]], 'n', 'N');
        R(14, 12, 4, 1, 'k'); R(15, 13, 2, 1, 'k'); R(15, 14, 2, 1, 'C'); put(15, 12, 'A'); R(13, 15, 6, 1, 'k');
        both([[12, 15], [12, 16]], 'o', 'n'); R(14, 16, 4, 1, 'n'); R(15, 17, 2, 1, 'N');
        // A bronze clasp holds the two sides of the pelt together.
        both([[9, 19], [11, 20], [13, 21]], 'm', 'd'); both([[10, 19], [12, 20]], 'l', 'm');
        disc(16, 21.5, 2.5, M3); put(14, 20, 'o'); R(15, 21, 2, 2, 't'); put(15, 21, 'J');
        return;
      }
      // A strap goes under the arm and buckles just below the high guard at the neck.
      const lea = band === 0, fine = band >= 2, imperial = band === 3, pal = lea ? HIDE : METAL;
      const trim = imperial ? 'g' : fine ? 't' : lea ? 'e' : 'l', shade = imperial ? 'y' : fine ? 'T' : lea ? 'C' : 'd';
      const pin = fine ? 'G' : 'h';
      mass(14, [[23, 27], [23, 28], [24, 28], [25, 28], [26, 28], [26, 28], [27, 29], [27, 29], [27, 29], [26, 29], [25, 28], [24, 28], [22, 27], [19, 26], [12, 24], [15, 21]], HIDE, 0.4);
      R(12, 26, 4, 2, 'C');
      P([[28, 21], [27, 24], [25, 26], [22, 28]], 'k');
      P([[27, 21], [27, 22], [26, 23], [25, 24], [24, 25], [23, 26], [22, 26], [21, 27], [20, 27]], 'e');
      R(24, 15, 6, 5, fine ? 'y' : 'd'); R(24, 15, 5, 4, fine ? 'g' : 'l');
      R(25, 16, 3, 3, 'C'); R(26, 16, 2, 2, 'c'); R(27, 17, 2, 1, pin); put(24, 15, pin);

      // The turned lip flares out beside the neck. Its back edge falls into shadow.
      const lip = [6, 5, 5, 4, 4, 3, 2][r];
      const neck = [[21, 24], [20, 24], [19, 24], [18, 24], [17, 23], [16, 23], [16, 24], [16, 25], [16, 25], [16, 25], [16, 25], [16, 25], [16, 25]];
      mass(lip, neck.slice(lip - 2), pal, 0.6);
      for (let y = lip; y <= 14; y++) put(neck[y - 2][1], y, shade);
      const x0 = neck[lip - 2][0];
      R(x0, lip, 25 - x0, 1, trim); R(x0 + 1, lip + 1, 23 - x0, 1, shade);
      if (hi || imperial) {
        R(21, lip - 1, 4, 1, trim); put(21, lip - 1, pin);
        P([[21, 6], [21, 7], [22, 8]], trim);
      }
      if (imperial) { R(20, 2, 3, 1, pin); put(21, 5, 'j'); }
      R(24, 12, 1, 3, 'k'); put(23, 9, pin);

      // The plates below the shoulder overlap, each a little narrower than the one above.
      const n = fine ? 3 : 2, h = fine ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const a = 3 + i, b = 22 - i * 2, c = lea && !i ? HIDE : METAL;
        for (let x = a; x <= b; x++) {
          const y = shoulderRim(x) + i * h;
          put(x, y + 1, 'k');
          for (let j = 2; j < h; j++) put(x, y + j, c[tone5(0.95 - (x - a) * 0.115 - (j - 2) * 0.5)]);
          put(x, y + h, fine ? (x < 14 ? trim : shade) : c.d);
          if (x === a + 1 || x === b - 1) put(x, y + 2, pin);
        }
      }

      // The cap swells out over the arm. A patch of riveted iron gives way to a boss on the better ones.
      mass(7, [[12, 18], [9, 20], [7, 21], [6, 22], [5, 22], [4, 23], [4, 23], [3, 23], [3, 23], [2, 20], [3, 18], [6, 16]], pal, 1.1);
      for (let x = 2; x <= 23; x++) {
        const y = shoulderRim(x);
        put(x, y - 1, x < 15 ? trim : shade); put(x, y, lea ? 'C' : 'D');
        if ((x - 3) % 4 === 0) put(x, y - 2, lea ? 'C' : pin);
      }
      P([[5, 13], [6, 12], [7, 11], [8, 10], [9, 10], [10, 9], [11, 9], [12, 8], [13, 8], [14, 8]], lea ? 'e' : 'h');
      if (lea) {
        P([[4, 15], [6, 16], [9, 17], [12, 17], [16, 16], [19, 15], [22, 13]], 'n');
        mass(10, [[12, 16], [10, 17], [10, 17], [10, 17], [11, 16], [13, 15]], METAL, 1.2);
        P([[11, 12], [16, 12], [13, 14]], 'n'); put(14, 11, 'x'); if (!r) put(13, 12, 'p');
      } else {
        if (fine) {
          P([[7, 13], [8, 12], [9, 11], [10, 10], [11, 9], [12, 9], [13, 8], [14, 8], [15, 8], [16, 8]], trim);
          P([[17, 8], [18, 9], [19, 10], [20, 11], [21, 12]], shade);
        }
        disc(14, 13, fine ? 4 : 3, u => u > 0 ? trim : shade);
        disc(14, 13, fine ? 3 : 2.4, u => u > 0 ? 'd' : 'D');
        disc(14, 13, fine ? 2 : 1.5, imperial ? (u => u > 0 ? 'J' : 'j') : fine ? G3 : M3);
        put(13, 12, imperial ? 'J' : pin);
      }
    },
  };
  if (slot === 'weapon' && !relic) draw[WEAPON_NAMES[cls] || 'gladius']();
  else (armour[slot] || armour.chest)();

  const metal = c => c === 'm' || c === 'l' || c === 'd' || c === 'h' || c === 'v' || c === 'D';
  const inside = (x, y) => at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1);
  // ---- what is this piece's alone: no two are quite alike. Each item's number picks its marks of use (a dent or a
  // scratch, and on poor work a nick out of the edge), and further down the tone of its leather, wood and metal
  // and the dye of its cloth. Relics, parade pieces and master-wrought work carry no marks.
  const seed = relic || namedWeapon ? 0 : o.seed | 0;
  if (seed && !o.mw && band < 3) {
    const rw = artRng(seed ^ 0x51ed27), spots = [], edges = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = at(x, y);
      if ((c === 'm' || c === 'c') && inside(x, y)) spots.push([x, y]);
      if ((c === 'm' || c === 'd' || c === 'D') && at(x - 1, y) && at(x, y - 1) && (!at(x + 1, y) || !at(x, y + 1)) && at(x - 1, y - 1)) edges.push([x, y]);
    }
    const marks = band === 0 ? 3 : band === 1 ? 2 : rw() < 0.5 ? 1 : 0;
    for (let i = 0; i < marks && spots.length; i++) {
      const [x, y] = spots[Math.floor(rw() * spots.length)], dk = at(x, y) === 'c' ? 'C' : 'd', n = 1 + Math.floor(rw() * 3);
      for (let k = 0; k < n; k++) if (k === 0 || ((at(x + k, y - k) === 'm' || at(x + k, y - k) === 'c') && inside(x + k, y - k))) cells[(y - k) * N + x + k] = dk; else break;      // drawn out into a scratch
    }
    if (edges.length && (band === 0 || (band === 1 && rw() < 0.5))) { const [x, y] = edges[Math.floor(rw() * edges.length)]; cells[y * N + x] = ''; }
  }
  // ---- the smith's fittings. Only a weapon has its fitting drawn with the piece itself. ----
  if (fit && slot !== 'weapon' && !relic) {
    // A fitting ends where the plate does, even at a nick in the rim. The two greaves are fitted alike.
    const set = (x, y, c) => { if (at(x, y)) put(x, y, c); };
    const paired = slot === 'head' || slot === 'chest' || slot === 'legs';
    const across = (x, w, fn) => { fn(x); if (paired) fn(N - w - x); };
    if (fit === 'studded') {
      // Rounded brass heads sit proud of the plate, with a glint at the top left and shade beneath.
      const stud = (x, y) => across(x, 2, a => {
        set(a, y, 'o'); set(a + 1, y, 'g');
        set(a, y + 1, 'y'); set(a + 1, y + 1, 'O');
      });
      if (slot === 'head') {
        for (const x of [5, 9, 13]) stud(x, 14);
        stud(6, 20); stud(8, 24);
      } else if (slot === 'chest') {
        for (const y of [10, 14, 17]) stud(8, y);
        stud(12, 10); stud(7, 24); stud(11, 24);
      } else if (slot === 'legs') {
        for (const x of [5, 10]) { stud(x, 6); stud(x, 14); stud(x, 24); }
      } else if (slot === 'arms') {
        for (const [x, y] of [[4, 7], [8, 10], [12, 13], [15, 17], [19, 12], [24, 12], [19, 17], [24, 17], [17, 23], [24, 23]]) stud(x, y);
      } else if (slot === 'shoulders') {
        for (const x of [4, 8, 12, 16, 20]) stud(x, shoulderRim(x) - 2);
        for (const x of [5, 9, 13, 17]) stud(x, shoulderRim(x) + 2);
      }
    } else if (fit === 'braced') {
      // A cold steel splint has a bright edge, a shadow where it stands off the plate and a pin at either end.
      const splint = (x, y, i, last, along) => across(x, 3, a => {
        const pin = i === 0 || i === last;
        const strip = pin ? 'ogy' : i === 1 || i === last - 1 ? 'iIk' : 'biI';
        const width = slot === 'shoulders' && a === 8 ? 2 : 3;      // beside the boss
        for (let k = 0; k < width; k++) set(a + (along ? 0 : k), y + (along ? k : 0), strip[k]);
      });
      if (slot === 'head') {
        for (let i = 0; i <= 6; i++) splint(10 - Math.floor(i / 2), 9 + i, i, 6);
        for (let i = 0; i <= 5; i++) splint(i < 3 ? 5 : i < 5 ? 6 : 7, 19 + i, i, 5);
      } else if (slot === 'chest') {
        for (let i = 0; i <= 8; i++) splint(i < 4 ? 8 : 9, 10 + i, i, 8);
      } else if (slot === 'legs') {
        for (let i = 0; i <= 9; i++) splint(i < 3 ? 8 : 7, 13 + i, i, 9);
      } else if (slot === 'arms') {
        for (let i = 0; i <= 8; i++) splint(8 + i, 13 + Math.round(i * 0.75), i, 8, true);
        for (let i = 0; i <= 6; i++) splint(22, 10 + i, i, 6);
      } else if (slot === 'shoulders') {
        for (const x of [8, 19]) for (let i = 0; i <= 11; i++) splint(x - Math.floor(i / 4), 11 + i, i, 11);
      }
    } else if (fit === 'lightened') {
      // Light falls on the lip inside each cut. Those in the sleeve slant with the arm.
      const vent = (x, y, n, slant) => across(x, 1, a => {
        for (let i = 0; i < n; i++) {
          const u = slant ? a + i : a, v = slant ? y - i : y + i;
          const lip = slot === 'head' && u < 16 ? u - 1 : u + 1;      // clear of the stone in the crown
          set(u, v, 'k'); set(lip, v, i === n - 1 ? 'o' : 'b');
        }
      });
      if (slot === 'head') { vent(10, 11, 3); vent(13, 11, 3); }
      else if (slot === 'chest') { for (const y of [11, 16]) { vent(9, y, 3); vent(12, y, 3); } }
      else if (slot === 'legs') { for (const y of [13, 17]) { vent(6, y, 3); vent(10, y, 3); } }
      else if (slot === 'arms') {
        for (const [x, y] of [[9, 16], [12, 18], [14, 20]]) vent(x, y, 3, true);
        vent(21, 12, 4); vent(24, 12, 4);
      } else if (slot === 'shoulders') for (const x of [6, 8, 19, 21]) vent(x, 12, 3);
    } else if (fit === 'padded' || fit === 'lined') {
      // The seam draws a roll of linen into tufts. The oiled red hide has a narrow lip sewn with light thread.
      const pad = fit === 'padded';
      const hem = (x, y, i) => across(x, 1, a => {
        const seam = i % 4 === 3;
        set(a, y - 2, pad ? (seam ? 'C' : 'N') : 'A');
        set(a, y - 1, pad ? (seam ? 'N' : i % 4 === 0 ? 'o' : 'n') : (i % 3 === 1 ? 'n' : 'a'));
        set(a, y, pad ? (seam ? 'C' : 'N') : 'A');
      });
      if (slot === 'head') {
        // Under the cheek guards, leaving the eyes and nose free.
        for (let x = 5; x <= 11; x++) hem(x, 17 + x, x - 5);
      } else if (slot === 'chest') {
        for (let x = 6; x <= 15; x++) if (x !== 9 && x !== 13) hem(x, x < 14 ? 27 : 28, x - 6);
        for (let x = 7; x <= 15; x++) hem(x, 18, x - 7);
      } else if (slot === 'legs') {
        for (let x = 4; x <= 12; x++) {
          hem(x, x < 6 || x > 10 ? 9 : 10, x - 4);
          hem(x, x < 6 || x > 10 ? 26 : 27, x - 4);
        }
      } else if (slot === 'arms') {
        for (let x = 6; x <= 15; x++) hem(x, 15 + Math.round((x - 6) * 0.8), x - 6);
        for (let x = 17; x <= 26; x++) hem(x, 27 - Math.floor(Math.abs(x - 21) / 3), x - 17);
      } else if (slot === 'shoulders') {
        for (let x = 5; x <= 18; x++) hem(x, shoulderRim(x) + (band >= 2 ? 9 : 8), x - 5);
      }
    }
  }
  // ---- the outline, then colour (a master-wrought piece shines white where a plain one only catches the light) ----
  const ink = '#1c1310', top = r >= 4 || relic || o.mw;
  // Light is warm and shade is cool: every material's dark leans toward indigo and its light toward straw, so a
  // piece has weight where tones of one hue would lie flat.
  const cool = (c, t) => mixHex(c, '#2b2a5c', t === undefined ? 0.22 : t), warm = (c, t) => mixHex(c, '#ffe9b0', t === undefined ? 0.24 : t);
  let V = M, leather = 1, wood = 1, dye = null;
  if (seed) {
    const rc = artRng(seed), mf = 0.94 + rc() * 0.12, turn = [-26, 0, 0, 22][Math.floor(rc() * 4)];
    leather = 0.84 + rc() * 0.3; wood = 0.84 + rc() * 0.3;
    dye = [null, ['#2f6db8', '#7fb0e8'], ['#4f8a3a', '#8fc35a'], ['#d8a030', '#f8dc88']][Math.floor(rc() * 4)];
    V = { m: tone(M.m, mf), d: tone(M.d, mf), l: tone(M.l, mf), t: r < 6 ? hueTurn(M.t, turn) : M.t };
  }
  if (relic) dye = null;
  const C = {
    m: V.m, d: cool(V.d), D: cool(tone(V.d, 0.74), 0.34), l: warm(V.l), h: top ? '#ffffff' : warm(tone(V.l, 1.14), 0.34), t: V.t, T: cool(tone(V.t, 0.68)),
    w: tone('#7a5a2a', wood), W: cool(tone('#5e4222', wood)), c: tone('#8a5a34', leather), e: warm(tone('#a87244', leather), 0.2), C: cool(tone('#5e3a22', leather)),
    g: '#e8b545', G: warm('#fbe08a', 0.3), y: cool('#a87a26', 0.18),
    b: '#c4dbe5', i: '#8296ab', I: '#41465e', a: tone('#d36e38', leather), A: tone('#752e23', leather),
    j: r === 6 ? '#b77be8' : '#d8402e', J: r === 6 ? '#f0e0ff' : '#ff9a8a', n: '#d8c8a0', N: cool('#a89870', 0.16),
    r: dye ? dye[0] : '#c23b2e', R: dye ? dye[1] : warm('#ef7a66', 0.16), s: '#d9a57c', S: cool('#a87450', 0.14), f: '#c8913c', F: cool('#8a6226'), q: '#8fc35a', k: ink,
    o: '#fff6d8', O: mixHex(cool(M.d), ink, 0.4),
    x: r <= 1 ? '#a0522d' : V.m, p: r === 0 ? '#3a1c10' : V.m, v: r >= 3 ? cool(V.d) : V.m,
  };
  const rusted = r === 0 && !o.relic, worn = r === 1 && !o.relic, bronze = r === 2 && !o.relic, forged = r === 3 && !o.relic, steel = r === 4 && !o.relic, gilded = r === 5 && !o.relic, imperial = r === 6 && !o.relic;
  if (centurion) {
    // The red cloth of the cohort and the three tones of its gold.
    C.t = '#b62c1d'; C.T = '#83231e'; C.R = '#ff8151';
    C.g = '#dc9a37'; C.G = '#ffe289'; C.y = '#784124'; C.D = '#442421'; C.l = '#fff3ba'; C.d = '#b2712d';
  } else if (cutlass) {
    // The water on the strand, the dark paint round the eye and the white of the sail.
    C.t = '#38668a'; C.T = '#1f3954'; C.v = '#609e9a'; C.u = '#cde6eb'; C.U = '#252532';
    C.R = '#91d8cd'; C.r = '#327b82'; C.o = '#f1d8ac'; C.n = '#bcaa89'; C.D = '#3e3031'; C.l = '#deeff6'; C.d = '#637997';
  } else if (relic === 'girdle') {
    Object.assign(C, GROVE_GIRDLE); C.C = '#34221f'; C.e = '#d89959';
  } else if (relic === 'bogiron') {
    Object.assign(C, BOG_IRON); C.h = M.l;
  } else if (relic === 'bracers') {
    C.r = QUARRY_RED;
  } else if (relic === 'eaglecrest') {
    Object.assign(C, plumeTones());
  } else if (relic === 'vinestaff') {
    C.h = '#f6f6eb'; C.D = '#313343'; C.r = '#b53c2a'; C.T = '#461a21'; C.y = '#a06228';
  } else if (relic === 'colossus') {
    // The green bronze of the broken shin in the meadow and the sandal in the vault.
    C.u = '#91c6a1'; C.v = '#61a58a'; C.V = '#477465'; C.U = '#1e3837';
  } else if (relic === 'wolfmantle') {
    // The grey coat, pale cheeks and yellow eyes of the wolf on the sand.
    C.f = '#d3d6dc'; C.b = '#b9c2cb'; C.F = '#5a5d66'; C.I = '#3a3c50'; C.U = '#1a1c30'; C.u = '#6a4a52'; C.g = '#e8c84a';
  } else if (relic === 'tidemask') {
    // The verdigris of the bell at the drowned temple.
    C.u = '#94c49b'; C.v = '#54957b'; C.V = '#315e50'; C.U = '#203d39';
  } else if (kingsblade) {
    // The high bevel has just been honed. The cuts in the old gold are still dark.
    C.l = '#fff4c6'; C.d = '#a26029'; C.D = '#4b2933';
  } else if (rusted) {
    // Cold iron shows through the red scale. The leather beside it stays dull.
    C.m = mixHex(V.m, '#b34526', 0.64); C.d = mixHex(C.d, '#713025', 0.7);
    C.l = mixHex(C.l, '#a6b6bf', 0.78); C.h = o.mw ? '#ffffff' : '#e5dcc7';
    C.x = '#ee843d'; C.c = tone('#785131', leather); C.e = warm(tone('#a27549', leather), 0.16);
  } else if (worn) {
    // The high spots on the leather have been rubbed smooth. The iron is dull between the edges.
    C.m = mixHex(V.m, '#617575', 0.66); C.d = mixHex(C.d, '#3b4146', 0.72);
    C.D = mixHex(C.D, '#2e2931', 0.58); C.l = mixHex(C.l, '#c4cec2', 0.64);
    C.h = o.mw ? '#ffffff' : '#f4e5bf'; C.x = '#96512e';
    C.c = tone('#87482c', leather); C.e = warm(tone('#ad673a', leather), 0.32);
    C.C = cool(tone('#4e281c', leather), 0.16);
  } else if (bronze) {
    // Polished bronze is pale at the lip and red in the turn of the plate.
    C.m = mixHex(V.m, '#aa5527', 0.65); C.d = mixHex(C.d, '#76321e', 0.72);
    C.D = mixHex(C.D, '#47292a', 0.78); C.l = mixHex(C.l, '#f99a51', 0.66);
    C.h = o.mw ? '#ffffff' : '#ffe3a0'; C.v = '#ffe3a0';
  } else if (forged) {
    // The iron is blue black in the hollows, almost white at the very edge.
    C.m = mixHex(V.m, '#677e92', 0.7); C.d = mixHex(C.d, '#37485f', 0.73);
    C.D = mixHex(C.D, '#232639', 0.78); C.l = mixHex(C.l, '#b4cedc', 0.7);
    C.h = o.mw ? '#ffffff' : '#fff3d6'; C.v = '#394456';
  } else if (steel) {
    // The polished steel takes the blue of the sky and the violet of the shade.
    C.m = mixHex(V.m, '#98b8d5', 0.72); C.d = mixHex(C.d, '#56669d', 0.74);
    C.D = mixHex(C.D, '#363052', 0.8); C.l = mixHex(C.l, '#dcf6ff', 0.72);
    C.v = '#596591';
  } else if (gilded) {
    // The gold leaf is pale on the high points and red where the plate turns under.
    C.m = mixHex(V.m, '#f3ac25', 0.68); C.d = mixHex(C.d, '#a3471d', 0.85);
    C.D = mixHex(C.D, '#562134', 0.78); C.l = mixHex(C.l, '#ffe77b', 0.75);
  } else if (imperial) {
    // The gold stands out against the violet depths of the polished metal.
    C.m = mixHex(V.m, '#bdb0f8', 0.72); C.d = mixHex(C.d, '#64439e', 0.8);
    C.D = mixHex(C.D, '#352555', 0.85); C.l = mixHex(C.l, '#f8eaff', 0.8);
    C.g = '#f4af31'; C.G = '#fff1a2'; C.y = '#9b4927';
    C.j = '#a852ef'; C.J = '#f8dfff';
  }
  // A pit catches light on its lower lip and scale runs down from a rust spot.
  // The bare flecks along the edge follow the same pattern on a pair of blades.
  const iron = (x, y, c) => {
    if (forged) {
      // Shallow flats left by the hammer catch light on one side. A score breaks the honed edge.
      const u = Math.min(x, N - 1 - x), id = seed >>> 0;
      if (c === 'l') {
        const edge = (u + 3 * y + id) % 17;
        if (!o.mw && edge === 0) return '#526674';
        if (edge < 5) return '#e1f5fb';
      }
      if (c === 'm' && !o.mw) {
        const mark = (((u + (y & 2)) >> 1) * 5 + (y >> 1) * 7 + id) % 13;
        if (mark < 3) return '#94acbc';
        if (mark === 3) return '#586b81';
      }
      return C[c];
    }
    if (worn) {
      // Short bright runs where the whetstone passed, broken by a dark score.
      if (o.mw) return C[c];
      const rub = (Math.min(x, N - 1 - x) + 2 * y + (seed >>> 0)) % 11;
      if (c === 'l') {
        if (rub < 3) return '#f4dfae';
        if (rub === 3) return '#796956';
      }
      if (c === 'm' && rub === 1) return '#c3b490';
      return C[c];
    }
    const above = at(x, y - 1), left = at(x - 1, y);
    if (above === 'p' || left === 'p') return '#d5622c';
    if (above === 'x' || left === 'x') return '#893320';
    if (c === 'l' && !o.mw) {
      const fleck = (Math.min(x, N - 1 - x) * 3 + y + seed) % 7;
      if (fleck === 0 || (fleck === 1 && !inside(x, y))) return '#e0d6ba';
    }
    return C[c];
  };
  // The ridge takes a streak of light. Verdigris gathers on the shaded side of the edge.
  const bronzeTone = (x, y, c) => {
    const u = Math.min(x, N - 1 - x), glint = (u + 2 * y) % 17;
    if (c === 'l' && glint < 5) return '#ffdc8d';
    if (c === 'm' && glint < 2) return '#ed9a4f';
    if (!o.mw && (c === 'd' || c === 'D')) {
      const stain = ((u >> 1) * 7 + (y >> 1) * 11 + (seed >>> 0)) % 19;
      if (stain < 3) return c === 'D' || (u + y) % 3 === 0 ? '#345649' : '#589782';
    }
    return C[c];
  };
  // A broad reflection and a thin one cross the steel. A fine score dulls a spot on the bright edge.
  const steelTone = (x, y, c) => {
    const u = cls === 'dimachaerus' || slot === 'legs' ? Math.min(x, N - 1 - x) : x;
    const light = 2 * y - u;
    if (c === 'l' && !o.mw && (u * 7 + y * 3 + (seed >>> 0)) % 23 === 0) return '#8095b6';
    if ((light >= 5 && light <= 11) || light === 16 || light === 17) {
      if (c === 'l') return '#fff6dd';
      if (c === 'm') return o.mw ? '#eafaff' : '#cce4f6';
      if (c === 'd') return '#8296ba';
    } else if (light >= 12 && light < 16 && c === 'm') return '#7389aa';
    return C[c];
  };
  // A thread of light follows the ridge. Where the leaf has rubbed away the steel shows through.
  const goldTone = (x, y, c) => {
    const u = Math.min(x, N - 1 - x);
    if (c === 'l' && !o.mw && (5 * u + 3 * y + (seed >>> 0)) % 19 === 0) return '#b3c6d9';
    if (c === 'm' && (at(x, y - 1) === 'l' || at(x - 1, y) === 'h')) return o.mw ? '#fff8bd' : '#ffd052';
    if (c === 'l' && (at(x, y + 1) === 'm' || at(x + 1, y) === 'm')) return '#fff5ba';
    if (c === 'd' && (!at(x - 1, y) || !at(x, y - 1))) return '#d47a23';
    return C[c];
  };
  // A pearly reflection curves across a parade piece. The smith keeps its edge free of marks.
  const pearlTone = (x, y, c) => {
    const arc = y + (Math.min(x, N - 1 - x) >> 2);
    if (arc >= 11 && arc <= 16) {
      if (c === 'm') return o.mw ? '#f4ffff' : '#cdf5f6';
      if (c === 'd') return '#9484dc';
    }
    if (c === 'l' && !inside(x, y)) return '#fff4d5';
    if (c === 'm' && arc === 17) return '#aa8cd9';
    return C[c];
  };
  // The outline is ink underneath and on the right, but on the lit side it is only the piece's own colour gone
  // dark; and the whole casts a shadow one pixel down and across.
  const rim = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = at(x, y);
    if (c) {
      let col = C[c] || V.m;
      if ((rusted || worn || forged) && (c === 'l' || c === 'm' || c === 'd')) col = iron(x, y, c);
      if (worn && c === 'e' && !inside(x, y)) col = '#e8b875';
      if (bronze && metal(c)) col = bronzeTone(x, y, c);
      if (steel && metal(c)) col = steelTone(x, y, c);
      if (gilded && metal(c)) col = goldTone(x, y, c);
      if (imperial && metal(c)) col = pearlTone(x, y, c);
      if (o.dots) o.dots[y * N + x] = parseInt(col.slice(1), 16);      // the smith hangs a smaller copy with a line of its own
      rim.push([x, y, col]); continue;
    }
    const lit = at(x + 1, y) || at(x, y + 1), dark = at(x - 1, y) || at(x, y - 1);
    if (lit || dark) rim.push([x, y, dark ? ink : mixHex(C[lit] || V.m, ink, 0.6)]);
  }
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  for (const [x, y] of rim) ctx.fillRect(x + 1, y + 1, 1, 1);
  for (const [x, y, c] of rim) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); }
}

// Paints a <canvas data-item="slot:rarity:style:fitting:master:relic:number">: a dark plate framed in the grade's colour,
// 36 units square with the picture in the middle 32. Canvases are sized in whole multiples of 36.
// The picture of a piece on its canvas (which says what the piece is: data-item, written by itemArt). It is painted
// once for each size it is shown at, on a sheet of its own, and set down from that every time the screen is laid out
// again: the glow behind a good piece alone is a thousand dots, and one rack at the smith's holds thirty pieces.
// The canvas is fitted to the place it has on the page first, as a face is (dotFit): a piece shown a pixel to the dot
// had a frame one pixel thick on one side and two on the other wherever the page was enlarged by a fraction.
const itemSheets = new Map();
function paintItem(cv) {
  if (dotPlace(cv)) dotFit(cv, ITEM_N + 4, ITEM_N + 4);
  const key = cv.dataset.item + '@' + cv.width;
  let sheet = itemSheets.get(key);
  if (!sheet) {
    if (itemSheets.size > 300) itemSheets.clear();      // (pieces long sold)
    sheet = document.createElement('canvas'); sheet.width = sheet.height = cv.width;
    paintItemOn(sheet, cv.dataset.item);
    itemSheets.set(key, sheet);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(sheet, 0, 0);
}
// (said: what data-item says of the piece)
function paintItemOn(cv, said) {
  const [slot, r0, cls, fit, mw, relic, seed] = said.split(':'), r = +r0, ctx = cv.getContext('2d'), U = ITEM_N + 4, s = cv.width / U;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  ctx.setTransform(s, 0, 0, s, 0, 0); ctx.imageSmoothingEnabled = false;
  const fc = relic ? '#d8a657' : RARITY_COL[r], e = U - 1;
  R(0, 0, U, U, fc); R(1, 1, U - 2, U - 2, '#17110f'); R(2, 2, U - 4, U - 4, relic ? '#182326' : r === 0 ? '#221d1c' : '#2c211c');
  if (r === 1 && !relic) {
    // A shaft of light falls across the upper left of the dark plate.
    for (let y = 0; y < 14; y++) R(2, y + 2, 30 - 2 * y, 1, 'rgba(255,229,183,.055)');
  } else if (r === 2 && !relic) {
    // A warm light from the upper left and a cool reflection below the bronze.
    for (let i = 0; i < 8; i++) {
      R(2, 2 + i * 2, U - 4 - 3 * i, 2, 'rgba(244,182,103,.075)');
      R(2 + 3 * i, U - 3 - i, U - 4 - 3 * i, 1, 'rgba(45,102,80,.12)');
    }
  } else if (r === 3 && !relic) {
    // A slant of daylight falls across the iron. The forge lights the foot of the plate.
    for (let i = 0; i < 8; i++) {
      R(2, 2 + 2 * i, U - 4 - 4 * i, 2, 'rgba(139,197,235,.105)');
      R(2 + 2 * i, U - 3 - i, U - 4 - 2 * i, 1, 'rgba(233,129,64,.075)');
    }
  } else if (r === 4 && !relic) {
    // The same two shafts of light fall on the velvet under the steel.
    for (let i = 0; i < U - 4; i += 2) {
      R(2 + i, 5 + i / 2, 2, 3, 'rgba(180,198,252,.075)');
      R(2 + i, 10 + i / 2, 2, 1, 'rgba(180,198,252,.055)');
    }
  } else if (r === 5 && !relic) {
    // The gold casts a warm light across the folds of the red cloth.
    R(2, 2, U - 4, U - 4, '#32171d');
    for (let i = 0; i < 8; i++) {
      R(2, 2 + i * 2, U - 4 - i * 3, 2, 'rgba(255,178,76,.08)');
      R(2 + i * 4, 2, 2, U - 4, 'rgba(101,35,42,.14)');
    }
  } else if (r === 6 && !relic) {
    // Light fans out from the top of the purple cloth.
    R(2, 2, U - 4, U - 4, '#20132e');
    for (let i = 0; i < 8; i++) {
      R(10 - i, 2 + 2 * i, 16 + 2 * i, 2, 'rgba(215,169,244,.08)');
      R(15 - i, 2 + 2 * i, 6 + 2 * i, 2, 'rgba(250,216,183,.05)');
    }
  } else R(2, 2, U - 4, 14, 'rgba(255,255,255,.05)');
  if (r >= 3 || relic) {                         // a glow behind the better pieces, in the colour of their grade
    const n = parseInt(fc.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
    const peak = 0.22 + (relic ? 2 : r - 3) * 0.06;                                         // round, and fading out to nothing at the frame
    for (let y = 2; y < U - 2; y++) for (let x = 2; x < U - 2; x++) { const d = Math.hypot(x + 0.5 - U / 2, y + 0.5 - U / 2) / 16.5; if (d < 1) R(x, y, 1, 1, `rgba(${rgb},${(peak * Math.pow(1 - d, 1.4)).toFixed(3)})`); }
  }
  if (relic) {
    // A dark groove divides the two bands of old gold. The inner one passes behind the piece.
    R(0, 0, U, 1, '#f4cd72'); R(0, 1, 1, e, '#da9a40');
    R(1, e, e, 1, '#b37432'); R(e, 1, 1, e - 1, '#c98a37');
    for (const a of [2, e - 2]) {
      const gold = a === 2 ? '#a87637' : '#e4b45a';
      R(2, a, U - 4, 1, gold); R(a, 2, 1, U - 4, gold);
    }
    // A square of blue glass is set into the gold at each corner.
    for (const x of [0, e - 3]) for (const y of [0, e - 3]) {
      R(x, y, 4, 4, '#8e5029'); R(x, y, 4, 1, '#ffe59b'); R(x, y, 1, 4, '#f1ba54');
      R(x + 1, y + 1, 2, 2, '#225263'); R(x + 1, y + 1, 1, 1, '#b9ffff');
      R(x + 2, y + 1, 1, 1, '#4ab6bc'); R(x + 3, y + 3, 1, 1, '#fbe08a');
    }
    for (const a of [0, e]) {
      const inner = a ? e - 1 : 1;
      R(15, a, 6, 1, '#ffeb9a'); R(17, inner, 2, 1, '#c2863b');
      R(a, 15, 1, 6, '#ffeb9a'); R(inner, 17, 1, 2, '#c2863b');
    }
  } else if (r >= 5) {
    for (const [x, y] of [[0, 0], [e, 0], [0, e], [e, e]]) R(x, y, 1, 1, '#fff6d8');
    const c = shade(fc, 1.3); R(1, 0, 5, 1, c); R(0, 1, 1, 5, c); R(e - 5, e, 5, 1, c); R(e, e - 5, 1, 5, c);
  }
  if (r === 0 && !relic) {
    // A dull iron frame, rubbed bare above and eaten into at the foot.
    R(0, 1, 1, e, '#776e68'); R(1, e, e, 1, '#655350'); R(e, 1, 1, e - 1, '#696263');
    R(0, 0, 7, 1, '#aba49a'); R(0, 1, 1, 4, '#948b81');
    R(7, 0, 3, 1, '#885337'); R(8, 0, 1, 1, '#483837');
    R(0, 12, 1, 5, '#8e4d30'); R(0, 13, 1, 1, '#c07945'); R(0, 16, 1, 1, '#46302b');
    R(e, 22, 1, 7, '#82442c'); R(e, 24, 1, 2, '#b06238');
    R(6, e, 12, 1, '#8c482c'); R(9, e, 3, 1, '#b76539'); R(13, e, 2, 1, '#402927');
    R(2, 26, U - 4, 8, 'rgba(140,58,32,.10)'); R(2, 31, U - 4, 3, 'rgba(140,58,32,.12)');
    // The rust gathers in the lower corners. A pale lip catches the light above the deepest pits.
    for (const [x, y] of [[3, 32], [5, 31], [6, 33], [10, 33], [28, 32], [31, 30], [32, 32]]) {
      R(x - 1, y, 2, 1, '#532f26'); R(x, y - 1, 1, 1, '#995035'); R(x, y, 1, 1, '#281d1d');
    }
    R(0, e, 5, 1, '#482c27'); R(e - 4, e, 5, 1, '#773b26'); R(e - 2, e - 1, 2, 1, '#bf6335');
  } else if (r === 1 && !relic) {
    // The raised edge of the frame is rubbed smooth at the top. Two scores cross its lip.
    R(0, 1, 1, e, '#a39579'); R(1, e, e, 1, '#78654d'); R(e, 1, 1, e - 1, '#867760');
    R(0, 0, 12, 1, '#e0cda1'); R(0, 1, 1, 7, '#c9b88f');
    R(9, 0, 2, 1, '#80694d'); R(8, 1, 2, 1, '#534436'); R(11, 0, 2, 1, '#efdeb7');
    R(0, 19, 1, 1, '#63503f'); R(1, 18, 1, 1, '#554331'); R(0, 20, 1, 2, '#d7bd8e');
    R(e, 14, 1, 4, '#b6a68a'); R(e, 18, 1, 1, '#514232');
    R(19, e, 6, 1, '#aa9370'); R(24, e, 1, 1, '#d7bd8e');
  } else if (r === 2 && !relic) {
    // A green rim with the bronze showing at the joints.
    R(0, 1, 1, e, '#719c59'); R(1, e, e, 1, '#466742'); R(e, 1, 1, e - 1, '#52774a');
    R(0, 0, 9, 1, '#abc979'); R(0, 1, 1, 6, '#94bd6b');
    for (const a of [5, e - 6]) {
      R(a, 0, 2, 1, '#d5914e'); R(a, e, 2, 1, '#96532d');
      R(0, a, 1, 2, '#ce8842'); R(e, a, 1, 2, '#ac6636');
      R(a, 0, 1, 1, '#ffce78'); R(a, 1, 2, 1, '#693c2c');
      R(0, a, 1, 1, '#ffd78c'); R(1, a, 1, 2, '#693c2c');
    }
  } else if (r === 3 && !relic) {
    // A blued frame held by four square iron rivets.
    R(0, 1, 1, e, '#548db7'); R(1, e, e, 1, '#35567c'); R(e, 1, 1, e - 1, '#41668f');
    R(2, 0, 9, 1, '#89c6ed'); R(0, 2, 1, 5, '#6eadde');
    for (const x of [0, e - 1]) for (const y of [0, e - 1]) {
      R(x, y, 2, 2, '#495768'); R(x, y, 2, 1, '#a2b9c9');
      R(x, y, 1, 2, '#778ca2'); R(x, y, 1, 1, '#f5e6c7');
    }
  } else if (r === 4 && !relic) {
    // A silver clasp at the middle of each side of the violet frame.
    R(0, 1, 1, e, '#a478d6'); R(1, e, e, 1, '#684593'); R(e, 1, 1, e - 1, '#7950ab');
    R(0, 0, 9, 1, '#deb7ff'); R(0, 1, 1, 6, '#c998f3');
    for (const a of [0, e]) {
      const b = a ? e - 1 : 1, edge = a ? '#8793bd' : '#c4d9eb';
      R(15, a, 6, 1, edge); R(16, b, 4, 1, '#514469'); R(17, b, 2, 1, edge);
      R(a, 15, 1, 6, edge); R(b, 16, 1, 4, '#514469'); R(b, 17, 1, 2, edge);
      R(17, a, 2, 1, '#fff5de'); R(a, 17, 1, 2, '#fff5de');
    }
  } else if (r === 5 && !relic) {
    // Red enamel lies between two beads of gold at each end of the frame.
    R(0, 6, 1, e - 6, '#e8a839'); R(1, e, e - 6, 1, '#a85823'); R(e, 1, 1, e - 6, '#bd6a23');
    for (const a of [0, e]) for (const b of [5, e - 8]) {
      const inner = a ? e - 1 : 1;
      R(b, a, 4, 1, '#ffea94'); R(b + 1, a, 2, 1, '#dc4431');
      R(a, b, 1, 4, '#ffea94'); R(a, b + 1, 1, 2, '#dc4431');
      R(b + 1, inner, 2, 1, '#802533'); R(inner, b + 1, 1, 2, '#802533');
    }
  }
  // The folded corners take the colour of the metal. On iron they turn under the rivets.
  if (!relic && r >= 1 && r <= 5) {
    const light = ['#dec293', '#efae63', '#a2b9c9', '#cce4f6', '#fff2a3'][r - 1];
    const low = ['#70543f', '#9d552f', '#495768', '#716098', '#b36224'][r - 1];
    for (const x of [0, e]) for (const y of [0, e]) {
      const u = x ? e - 1 : 1, v = y ? e - 1 : 1;
      if (r !== 3) { R(x, y, 1, 1, light); R(u, v, 1, 1, low); }
      R(x ? e - 3 : 2, v, 2, 1, y ? low : light);
      R(u, y ? e - 3 : 2, 1, 2, x ? low : light);
    }
  }
  if (r === 6 && !relic) {
    // Pinpoints of light on the purple cloth disappear where the piece covers them.
    for (const [x, y] of [[6, 7], [30, 29]]) {
      R(x - 1, y, 3, 1, '#ba7397'); R(x, y - 1, 1, 3, '#f4af31'); R(x, y, 1, 1, '#fff9cf');
    }
    R(31, 7, 1, 1, '#ffffff'); R(5, 29, 1, 1, '#fbe08a');
  }
  ctx.translate(2, 2);
  drawItemArt(ctx, slot, r, cls, { fit, mw: mw === '1', relic, seed: +seed || 0 });
  ctx.translate(-2, -2);
  if (r === 6 && !relic) {
    // The gold corners of the scarlet frame stand clear of the shadow of the piece.
    R(0, 6, 1, e - 6, '#e05755'); R(1, e, e - 6, 1, '#a33148'); R(e, 1, 1, e - 6, '#bc4153');
    for (const a of [0, e]) {
      const inner = a ? e - 1 : 1;
      for (const b of [1, e - 7]) {
        const end = b === 1 ? b + 5 : b;
        R(b, a, 7, 1, '#f4af31'); R(a, b, 1, 7, '#f4af31');
        R(b, inner, 7, 1, '#8a4327'); R(inner, b, 1, 7, '#8a4327');
        R(end, inner, 2, 1, '#ffdb71'); R(inner, end, 1, 2, '#ffdb71');
      }
      R(a, inner, 1, 1, '#fff4d5'); R(inner, a, 1, 1, '#fff4d5');
    }
  }
  if (mw === '1') {
    // The anvil fits above the piece, clear of the pommel and the straps.
    R(2, 2, 6, 2, '#271715'); R(2, 4, 3, 2, '#271715');
    R(2, 2, 6, 1, '#fff0a6'); R(2, 3, 4, 1, '#e7a438');
    R(3, 4, 1, 1, '#cb812c'); R(2, 5, 3, 1, '#ffcf60');
    // A white point glints on the opposite corner, just where a blade comes to its tip.
    R(28, 3, 6, 1, '#fcb747'); R(31, 1, 1, 5, '#ffcf60');
    R(30, 2, 3, 3, '#ab6129'); R(30, 3, 3, 1, '#fff6d8'); R(31, 2, 1, 3, '#fff6d8');
    R(30, 4, 1, 1, '#fff6d8'); R(31, 3, 1, 1, '#ffffff');
  }
}
// The inventory and the pegs at the smith’s know the same piece by the same marks.
function itemSaid(it) { return `${it.slot}:${it.r}:${it.cls || ''}:${it.fit || ''}:${it.mw ? 1 : ''}:${it.relic || ''}:${it.id || 0}`; }
// size: how wide it is on the page, all 36 dots of it: 36, 72 or 108 is one, two or three of the page's pixels to
// the dot, and a full rack at the smith's has less. It is written as the width of the canvas on the page as well,
// since the canvas is given other pixels of its own where the screen has more or fewer (paintItem); its height
// follows its width, so that a piece can give way with a column that is too narrow for it.
// A relic or an imperial piece is never quite still: its frame breathes light, each in its own time.
function itemArt(it, size) { const lit = it.relic || it.r === 6; return `<canvas class="itemart${lit ? (it.relic ? $t('art.itemArt.shim_relic') : ' shim') : ''}" style="width:${size}px${lit ? `;animation-delay:-${((it.id || 0) * 617) % (it.relic ? 4800 : 3600)}ms` : ''}" width="${size}" height="${size}" data-item="${itemSaid(it)}"></canvas>`; }
const ic = name => `<i class="ic ic-${name}"></i>`;

// Turns the icon maps, and a neutral picture of each gear slot, into CSS classes.
(function buildIcons() {
  if (typeof document === 'undefined') return;
  const rules = [];
  const cv = document.createElement('canvas');
  for (const name of Object.keys(ICONS)) {
    cv.width = cv.height = 11;
    const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, 11, 11);
    ICONS[name].forEach((row, y) => { for (let x = 0; x < 11; x++) { const c = ART_PAL[row[x]]; if (c) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); } } });
    rules.push(`.ic-${name}{background-image:url(${cv.toDataURL()})}`);
  }
  for (const slot of ['weapon', 'head', 'chest', 'legs', 'arms', 'shoulders']) {
    cv.width = cv.height = ITEM_N;
    const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, ITEM_N, ITEM_N);
    drawItemArt(ctx, slot, 4, 'murmillo');
    rules.push(`.ic-slot-${slot}{background-image:url(${cv.toDataURL()});width:32px;height:32px}`);
  }
  const st = document.createElement('style');
  st.textContent = rules.join('\n');
  document.head.appendChild(st);
})();

// ---------- small pictures in whole dots ----------
// A face, a figure, a piece of kit: a small picture of the interface is painted in dots, and a dot is to come out the
// same size wherever it falls on the screen. A picture stretched or squeezed by an uneven amount with hard edges has
// dots of two sizes, and one squeezed small loses whole rows and columns of them: a face in a list was 48 dots across
// in 34 pixels. So such a canvas is fitted to the place it has on the page before it is painted (dotFit): it has a
// size in the styles, or one written into it, and it is painted once it is on the page.

// How many pixels of its own a canvas has to the dot, where the screen shows px of its pixels to one (the page is
// enlarged for a big window, and a machine may have more pixels than the page counts), and whether the browser is
// then to shrink it smoothly: the smallest whole number that is at least what the screen shows, as a scene has it
// (fitScene in main.js), so that every dot comes out the same size on any screen. Where that is what the screen shows
// already, nothing is shrunk and the edges stay hard.
function dotPx(px) { const S = clamp(Math.ceil(px - 0.04), 1, 8); return [S, S - px >= 0.04]; }
// The same for a picture of flat colours with nothing fine in it: a face, a figure, a piece. It keeps its hard edges where
// the screen has a pixel and a half to the dot or more: it is then enlarged from fewer pixels of its own, a dot comes
// out a pixel wider than its neighbour at most, and that is seen less than soft edges are. Under a pixel and a half a
// dot would be one pixel or two as it fell, a face with one eye twice the other, and it is shrunk smoothly as above.
function dotPxHard(px) { const [S, soft] = dotPx(px); return soft && px >= 1.5 ? [Math.floor(px + 0.04), false] : [S, soft]; }
// The place a canvas has on the page, in the page's pixels across and down (what is inside its border). Nothing where
// the page has not laid it out, and in a test with no page: it is then painted as it was written.
function dotPlace(cv) { const w = cv.clientWidth, h = cv.clientHeight; return w > 0 && h > 0 ? [w, h] : null; }
// A canvas that is to show W dots across and H down in its place is given its pixels for this screen. → how many
// of them go to the dot. (How much the page is enlarged where the canvas is, the browser says of the canvas itself
// where it can: a slot of the dossier shows its piece at half size.)
function dotFit(cv, W, H) {
  const zoom = cv.currentCSSZoom > 0 ? cv.currentCSSZoom : typeof ui !== 'undefined' && ui.z || 1, dense = typeof devicePixelRatio === 'number' && devicePixelRatio || 1;
  const [S, soft] = dotPxHard(cv.clientWidth / W * zoom * dense), look = soft ? 'auto' : 'pixelated';
  if (cv.width !== W * S || cv.height !== H * S) { cv.width = W * S; cv.height = H * S; }
  if (cv.style.imageRendering !== look) cv.style.imageRendering = look;
  return S;
}

// ---------- close-up portraits ----------
// A bust drawn on a 48x56 grid, a whole number of pixels to the dot whatever canvas it is given. Where the canvas
// has not the room for all of it, it shows the part about his head, and never the whole of it made small (drawPortrait).
// The face is built from the fighter himself: features from his id, expression from his morale, fatigue and injuries,
// scars from the wounds he has taken, and each piece of kit he wears drawn in its own material.

// What his face is doing this week. The worst thing wins.
function moodOf(g) {
  if (g.injury > 0) return 'hurt';
  if (g.traits.includes('embittered') || (g.wish && g.wish.type === 'avenge')) return 'angry';
  if (g.fatigue >= 70) return 'weary';
  if (g.morale < 35) return 'low';
  if (g.morale >= 75) return 'proud';
  return 'grim';
}
// Give a man with no written history a first scar on his face, and the rest in the order he
// would earn them. They go by his likeness, so another number in another school leaves them alone.
function scarsOf(g) {
  if (g.scars) return g.scars;
  const n = Math.min(3, Math.floor(((g.losses || 0) + (g.rank || 0)) / 2)), out = [], seed = faceSeed(g);
  for (let i = 0; i < n; i++) {
    const kinds = i ? SCAR_KINDS : ['cut', 'deep'];
    const k = kinds[Math.floor(wildHash(seed, i, 41) * kinds.length)];
    out.push({ k, p: (Math.floor(wildHash(seed, 4, 42) * 6) + 5 * i) % 6 });
  }
  return out;
}

// A scar belongs to the skin under the harness. Paint the body before the straps go on,
// then the face before the hair, linen or helmet. A claw can catch either cheek or the breast.
function bustScars(R, scars, SK, hurt, face, width) {
  scars.forEach(({ k, p }, i) => {
    const cheek = k === 'claw' && p >= 4;
    if (face !== (k === 'cut' || k === 'deep' || cheek)) return;
    // A second blow to the same spot opens the seam a little wider. Only the last wound
    // colours up while he is hurt. The raised lip catches the light even on dark skin.
    let hits = 0;
    for (let j = 0; j < i; j++) if (scars[j].k === k && scars[j].p === p) hits++;
    const sore = hurt && i === scars.length - 1;
    const red = mixHex(SK[6], sore ? '#a02a20' : '#733432', sore ? 0.74 : 0.32);
    const seam = hits ? mixHex(red, '#30131a', hits * 0.09) : red;
    const lip = mixHex(SK[1], sore ? '#fa9870' : '#ffddbd', sore ? 0.56 : 0.25);
    const edge = mixHex(SK[4], sore ? '#c44a30' : '#a15442', sore ? 0.66 : 0.34);
    const dot = (x, y, c) => {
      if (k !== 'cut' && p % 2) x = 47 - x;
      const w = width(y);
      if (x >= 24 - w && x < 24 + w) R(x, y, 1, 1, c);
    };
    // One column for each row of the cut. It tapers at either end. A deep one has
    // the little cross marks of the thread that held it shut.
    const line = (y, xs, sewn) => xs.forEach((x, j) => {
      const end = !j || j === xs.length - 1;
      const stitch = sewn && j % 4 === 2;
      if (stitch || (hits && !end)) dot(x - 1, y + j, stitch || hits > 1 ? seam : edge);
      dot(x, y + j, end && !hits ? edge : seam);
      if (!end) dot(x + 1, y + j, stitch ? edge : lip);
    });
    if (k === 'cut') {
      if (p === 0) line(26, [16, 17, 18, 18, 19]);
      if (p === 1) line(26, [30, 29, 29, 28, 27]);
      if (p === 2) line(15, [26, 27, 28, 29, 29]);
      if (p === 3) {                                      // across the bridge of the nose
        for (let x = 21; x < 27; x++) {
          const y = x < 24 ? 26 : 25;
          dot(x, y, x === 21 || x === 26 ? edge : seam);
          if (x > 21 && x < 26) dot(x, y + 1, hits ? edge : lip);
        }
      }
      if (p === 4) line(31, [19, 20, 20, 21, 22]);
      if (p === 5) line(16, [21, 20, 19, 18, 17]);
    } else if (k === 'deep') {
      if (p < 2) {                                      // through the brow, clear of the eye
        line(16, [17, 17, 18, 18, 18, 19, 19], true);
        line(26, [19, 19, 20, 20, 20, 21], true);
      } else if (p < 4) {
        line(16, [22, 21, 20, 20, 19, 18, 17], true);
        line(25, [15, 16, 16, 17, 17, 18], true);
      } else line(26, [16, 17, 18, 18, 19, 19, 20, 20, 21], true);
    } else if (k === 'claw') {
      for (let t = 0; t < 3; t++) {
        const x = (cheek ? 16 : p < 2 ? 10 : 12) + t * (cheek ? 2 : 3);
        const y = !cheek && p >= 2 ? 46 - t : (cheek ? 26 : 46) + (t === 1 ? 0 : 1);
        if (cheek) line(y, [x, x, x + 1, x + 1]);
        else if (p < 2) line(y, [x, x, x + 1, x + 1, x + 2, x + 3, x + 4]);
        else line(y, [x, x - 1, x - 1, x - 2, x - 2, x - 2, x - 3]);
      }
    } else if (k === 'arm') {
      const x = 25 - width(46);
      if (p < 2) line(45, [x + 2, x + 1, x + 1, x, x, x]);
      else if (p < 4) line(47, [x, x, x + 1, x + 1, x + 2, x + 2, x + 2], true);
      else line(51, [x + 3, x + 2, x + 1, x + 1, x]);
    }
  });
}

// The same courses of stone behind a portrait and a figure on its plinth.
function stoneCourses(R, W, H) {
  R(0, 0, W, H, '#55443b');
  const stone = ['#59483d', '#604d40', '#503f38', '#5c493f'];
  for (let row = 0, y = -2; y < H; row++, y += 8) {
    const top = Math.max(0, y), h = Math.min(H, y + 7) - top;
    for (let x = row % 2 ? -8 : -2, i = 0; x < W; x += 15, i++) {
      const a = Math.max(x, 0), b = Math.min(W, x + 14), w = b - a;
      R(a, top, w, h, stone[(i + 3 * row) % 4]);
      if (b < W) R(b, top, 1, h, '#42332d');
      if (y >= 0) R(a, y, w, 1, '#695548');
      if (w > 5 && h >= 5) {
        R(a, top, 1, h - 1, '#635044');
        R(b - 2, top + h - 1, 2, 1, '#493831');
        R(a + 2, top + 2 + ((row + i) & 1), 2, 1, '#665144');
      }
    }
    if (y + 7 < H) R(0, y + 7, W, 1, '#41312c');
  }
}

// The wall is the same behind every sitter. A recessed arch catches the light from his right.
// Darken the edges of the part that will be seen, even when that is only his head.
function bustWall(R, wx, wy, ww, wh) {
  stoneCourses(R, 48, 56);
  // The light inside the arch, and the shadow of its stone lip against the recess.
  for (const [x, y, w, h] of [[5, 12, 35, 30], [8, 7, 27, 5], [13, 4, 20, 3], [8, 12, 20, 25]]) R(x, y, w, h, 'rgba(255,198,122,.09)');
  const arch = [15, 12, 10, 9, 8, 7, 6, 6, 5, 5];
  arch.forEach((x, i) => {
    const y = i + 2, w = (i ? arch[i - 1] : 24) - x + 1;
    R(x, y, w, 1, '#876b4f'); R(48 - x - w, y, w, 1, '#584135');
    R(x + 1, y + 1, w, 1, '#433129'); R(47 - x - w, y + 1, w, 1, '#372822');
  });
  R(5, 12, 1, 30, '#84664c'); R(6, 13, 1, 29, '#46342c');
  R(41, 13, 1, 29, '#34251f'); R(42, 12, 1, 30, '#6b5040');
  R(35, 13, 6, 25, 'rgba(28,12,18,.31)'); R(33, 17, 2, 19, 'rgba(28,12,18,.18)');
  R(0, 44, 48, 12, 'rgba(0,0,0,.14)');
  const e = ww >= 40 ? 2 : 1;
  R(wx, wy, ww, e, 'rgba(0,0,0,.39)'); R(wx, wy + e, ww, e, 'rgba(0,0,0,.16)');
  R(wx, wy, e, wh, 'rgba(0,0,0,.27)'); R(wx + ww - e, wy, e, wh, 'rgba(0,0,0,.32)');
  R(wx + e, wy, e, wh, 'rgba(0,0,0,.12)'); R(wx + ww - 2 * e, wy, e, wh, 'rgba(0,0,0,.16)');
}

// A strip of his school's cloth hung opposite his weapon, behind the second blade where he carries two.
function bustPennant(R, team, teamD, teamL, pair, drop = 14) {
  const x = pair ? 36 : 38, hem = 6 + drop;
  R(x + 1, 7, 8, drop + 5, 'rgba(22,9,8,.42)');
  R(x - 1, 5, 10, 1, '#c38a43'); R(x - 1, 6, 10, 1, '#56321c'); R(x, 5, 3, 1, '#ffdc86');
  R(x, 7, 8, drop, teamD); R(x, 7, 5, drop, team); R(x + 1, 8, 1, drop - 2, teamL); R(x + 3, 7, 1, drop, teamD);
  R(x + 6, 8, 1, drop - 2, team); R(x, 7, 8, 1, 'rgba(20,8,5,.32)');
  for (let i = 0; i < 4; i++) {
    R(x + i, hem, 1, 5 - i, i === 1 ? teamL : team);
    R(x + 7 - i, hem, 1, 5 - i, teamD);
    R(x + i, hem + 2 - i, 1, 1, '#e7b45d'); R(x + 7 - i, hem + 2 - i, 1, 1, '#ad7236');
  }
}

// A niche for the whole figure. The arch springs from two fluted piers, with the light on the left.
function figureNiche(R, w, h, col, colD) {
  const mid = w / 2, spring = w > h ? 19 : 15, floor = h - 11;
  stoneCourses(R, w, floor);
  R(0, 0, w, floor, 'rgba(29,17,21,.31)');
  R(8, 7, w - 18, floor - 10, 'rgba(239,166,95,.08)');
  R(12, 10, w - 27, floor - 15, 'rgba(255,198,122,.06)');
  R(0, floor - 4, w, 4, '#30231f'); R(0, floor - 4, w, 1, '#70533e');
  R(0, floor - 2, w, 1, '#4d392d');

  // Each course of the arch runs from the outside of the curve to the lip over the recess.
  const edge = (y, inset) => mid - Math.round((mid - inset) * Math.sqrt(Math.max(0, 1 - ((spring - y) / (spring - inset + 1)) ** 2)));
  for (const right of [false, true]) {
    const side = (x, y, a, b, c) => R(right ? w - x - a : x, y, a, b, c);
    const lit = right ? '#946d49' : '#c09361', face = right ? '#745239' : '#98714e', dark = right ? '#493227' : '#604431';
    let prev = mid;
    for (let y = 0; y < spring; y++) {
      const outer = edge(y, 1), inner = edge(y, 5);
      side(0, y, outer, 1, '#33251f');
      if (inner > outer) {
        side(outer, y, inner - outer, 1, face);
        side(outer, y, Math.max(1, prev - outer), 1, lit);
        side(inner - 1, y, 1, 1, dark);
      }
      if (inner < mid) side(inner, y, Math.min(right ? 3 : 2, mid - inner), 1, '#2a1d1b');
      prev = outer;
    }
    for (const a of [0.42, 0.82, 1.21]) for (let i = 1; i <= 4; i++) {
      const x = mid - Math.round((mid - i) * Math.sin(a)), y = spring - Math.round((spring + 1 - i) * Math.cos(a));
      side(x, y, 1, 1, dark);
    }
    side(0, spring - 1, 6, floor - spring + 1, '#2d201c');
    side(0, spring, 6, 1, lit); side(1, spring + 1, 4, 1, face);
    side(1, spring + 3, 4, floor - spring - 6, face);
    side(right ? 4 : 1, spring + 3, 1, floor - spring - 6, lit);
    side(right ? 2 : 3, spring + 4, 1, floor - spring - 8, dark);
    side(1, floor - 3, 4, 1, lit); side(0, floor - 2, 6, 2, dark); side(0, floor - 2, 6, 1, face);
  }
  R(mid - 3, 0, 6, 2, '#735035'); R(mid - 2, 1, 4, 2, '#b7874e');
  R(mid - 3, 0, 6, 1, '#d1a66c'); R(mid - 1, 1, 2, 1, '#ffdb86');
  if (col) {
    // His own school's colours, hung high enough to clear the spear point.
    bustPennant((x, y, a, b, c) => R(x + w - 48, y - 2, a, b, c), col, colD, shade(col, 1.3), false, 7);
  } else {
    // Over the beasts a bronze roundel between two sprays of laurel.
    R(mid - 3, 8, 6, 4, '#271a16'); R(mid - 2, 7, 4, 6, '#322019');
    R(mid - 2, 8, 4, 4, '#906037'); R(mid - 2, 8, 4, 1, '#d7a258'); R(mid - 1, 9, 2, 2, '#e9b95d');
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = mid + d * (5 + i * 2) - 1, y = 13 - Math.round(i * i / 2);
      R(x, y, 2, 1, '#976637'); R(x, y - 2, 1, 2, '#bf904e'); R(x + d, y - 1, 2, 1, '#745031');
    }
  }

  // The top catches the light. A rolled gold rim stands proud of the dark bronze foot.
  R(0, floor, w, 11, '#291913');
  for (let i = 0; i < 6; i++) {
    const cut = Math.max(0, 4 - i);
    R(cut, floor + i, w - 2 * cut, 1, i ? '#b48a52' : '#8b623a');
  }
  R(6, floor + 1, w - 12, 1, '#ca9e60');
  R(2, floor + 4, w - 4, 1, '#c39857');
  R(0, h - 5, w, 1, '#f3ca74'); R(3, h - 5, 9, 1, '#ffe8a4');
  R(1, h - 4, w - 2, 1, '#99572a'); R(2, h - 3, w - 4, 1, '#57321e');
  R(1, h - 2, w - 2, 1, '#ac7134'); R(0, h - 1, w, 1, '#654020');
  for (const x of [4, mid - 1, w - 6]) { R(x, h - 4, 2, 3, '#d49640'); R(x, h - 4, 2, 1, '#ffe297'); }
}

// ---------- the faces of the beasts ----------
// A beast's portrait: its head from the front, on the 48 dots by 56 of a man's and with its eyes where his are, so
// that whatever shows a man's head shows a beast's (faceWindow), before the same wall and lit as he is, from the
// left and above. It is built of round shapes laid over one another on a sheet, each lit as a round thing is, in
// the tones of one of the beast's coats: the one it wears on the sand (BEAST_ART), the pale of its underside, and a
// third (a lion's mane, a boar's bristles, the inside of an ear). The coat is then roughened as fur is, and its
// eyes, its nose and its mouth are painted over it dot by dot. No two beasts are quite alike: by its own number
// one has a torn ear, one an old scar, one a muzzle gone grey, and the great one of its kind has them all.
// (how.alone: without the wall, as a man's. how.snarl: its mouth open and its teeth showing, as when it strikes.)
function beastBust(ctx, g, win, how) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const M2 = (x, y, w, h, c) => { R(x, y, w, h, c); R(48 - x - w, y, w, h, c); };            // both sides of its face
  const kind = g.cls, art = BEAST_ART[kind], seed = faceSeed(g), snarl = !!how && !!how.snarl, ink = '#1c1310';
  // a coat in six tones, from where the light lies on it to where none reaches, going over to its own dark as it deepens
  const tones = (c, dark, fs) => [null].concat((fs || [1.5, 1.24, 1, 0.8, 0.62, 0.46]).map((f, i) => mixHex(shade(c, f), dark, i * 0.06)));
  const soft = [1.55, 1.28, 1, 0.86, 0.72, 0.58];
  const PAL = {
    wolf: [null, tones(art.col, '#1a1c30'), tones('#d3d6dc', '#3a3c50', soft), tones('#8a6468', '#2a1418')],
    lion: [null, tones(art.col, '#4a1c08'), tones('#e3c486', '#6a3c14', soft), tones(art.mane, '#160a04')],
    bear: [null, tones(art.col, '#0e0806'), tones('#a8845c', '#3a2414', soft), tones('#3a2618', '#0a0604')],
    boar: [null, tones(art.col, '#0c0806'), tones('#a07868', '#3a1c18', soft), tones('#4a3a30', '#060404')],
  }[kind];
  // The sheet: which coat a dot is of and which of its tones, or nothing.
  const S = new Uint8Array(48 * 56);
  const put = (x, y, c, t) => { if (x >= 0 && x < 48 && y >= 0 && y < 56) S[y * 48 + x] = c * 8 + clamp(t, 1, 6); };
  const tone = (i, d) => { const s = S[i]; S[i] = (s & ~7) | clamp((s & 7) + d, 1, 6); };
  // ball: a round shape of one coat about cx, cy, rx to either side and ry up and down, lit as a ball is: from tone lo
  // where the light falls on it, up and to the left of its middle, to hi round its far edge. (o.teeth, o.jag: its edge
  // stands out in so many tufts, each that far, and o.ph turns them; a second, slower wave goes over them, so that no
  // two tufts are the same length.)
  const wave = q => 1 - 4 * Math.abs(q - Math.round(q));
  const ball = (cx, cy, rx, ry, c, lo, hi, o) => {
    const teeth = o && o.teeth || 0, jag = o && o.jag || 0, ph = o && o.ph || 0, out = 1 + jag * 1.5;
    for (let y = Math.max(0, Math.floor(cy - ry * out)); y <= Math.min(55, Math.ceil(cy + ry * out)); y++) for (let x = Math.max(0, Math.floor(cx - rx * out)); x <= Math.min(47, Math.ceil(cx + rx * out)); x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, d2 = u * u + v * v, q = teeth ? Math.atan2(v, u) / (2 * Math.PI) : 0;
      if (Math.sqrt(d2) > (teeth ? 1 + jag * wave(q * teeth + ph) + jag * 0.5 * wave(q * Math.round(teeth * 0.37) + ph * 3 + seed / 97) : 1)) continue;
      put(x, y, c, lo + Math.round(clamp((0.95 + u * 0.5 + v * 0.55 - Math.sqrt(Math.max(0, 1 - d2)) * 0.67) / 1.45, 0, 1) * (hi - lo)));
    }
  };
  // tri: three corners, lighter at its left than at its right (an ear)
  const tri = (p, c, lo, hi) => {
    const [x0, y0, x1, y1, x2, y2] = p, a = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), xa = Math.min(x0, x1, x2), xb = Math.max(x0, x1, x2);
    for (let y = Math.floor(Math.min(y0, y1, y2)); y <= Math.ceil(Math.max(y0, y1, y2)); y++) for (let x = Math.floor(xa); x <= Math.ceil(xb); x++) {
      const px = x + 0.5, py = y + 0.5, w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / a, w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / a;
      if (w0 < 0 || w1 < 0 || w0 + w1 > 1) continue;
      put(x, y, c, lo + Math.round(clamp((px - xa) / (xb - xa), 0, 1) * (hi - lo)));
    }
  };
  // taper: a shape about the middle of the picture that is hw0 to either side at row y0 and hw1 at row y1, lighter at
  // its left than at its right. (o.jag, o.per: its sides hang in tufts, each that far out and so many rows long.)
  const taper = (y0, y1, hw0, hw1, c, lo, hi, o) => { for (let y = y0; y <= y1; y++) { const q = o ? (y - y0) / o.per : 0, hw = hw0 + (hw1 - hw0) * (y - y0) / (y1 - y0) + (o ? o.jag * (q - Math.floor(q)) : 0); for (let x = Math.ceil(23.5 - hw); x <= Math.floor(23.5 + hw); x++) put(x, y, c, lo + Math.round(clamp(0.5 + (x + 0.5 - 24) / hw * 0.5, 0, 1) * (hi - lo))); } };
  // tint: whatever is there already within a round (of one coat, where one is named), so many tones darker or lighter
  const tint = (cx, cy, rx, ry, d, only) => { for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(55, Math.ceil(cy + ry)); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(47, Math.ceil(cx + rx)); x++) { const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, s = S[y * 48 + x]; if (s && u * u + v * v <= 1 && (!only || s >> 3 === only)) tone(y * 48 + x, d); } };
  // rough: fur. Here and there a dot of a coat is a tone darker, and the dot under it with it; where, goes by the
  // beast's own number.
  const chance = (x, y) => { let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) % 100; };
  const rough = (c, p) => { for (let y = 54; y >= 0; y--) for (let x = 0; x < 48; x++) { const i = y * 48 + x; if (S[i] >> 3 === c && chance(x, y) < p) { tone(i, 1); if (S[i + 48] >> 3 === c) tone(i + 48, 1); } } };
  const fur = () => { for (let y = 0; y < 56; y++) for (let x = 0, x0 = 0, run = 0; x <= 48; x++) { const s = x < 48 ? S[y * 48 + x] : 0; if (s !== run) { if (run) R(x0, y, x - x0, 1, PAL[run >> 3][run & 7]); run = s; x0 = x; } } };
  // an eye either side: three dots by two of its colour, the black of it down the middle and a light in it, at x, y on the left
  const eyes = (x, y, iris, light) => { M2(x, y, 3, 2, iris); M2(x + 1, y, 1, 2, '#0c0808'); R(x, y, 1, 1, light); R(45 - x, y, 1, 1, light); };
  const white = '#fbf6e6', tooth = '#e6dcc0', maw = '#4e120e', tongue = '#b4463c', old = !!g.boss;
  const C1 = PAL[1], C2 = PAL[2];

  if (kind === 'wolf') {
    taper(31, 55, 11, 20, 1, 3, 6, { jag: 2.6, per: 5 });                                          // the ruff of its neck, hanging in tufts
    taper(35, 55, 4, 8.5, 2, 2, 4, { jag: 1.4, per: 4 });                                          // and the pale of its chest
    tri([9, 1, 7, 19, 20, 13], 1, 2, 5); tri([39, 1, 28, 13, 41, 19], 1, 3, 6);                    // ears pricked, dark within
    tri([11, 5, 9, 16, 18, 13], 3, 3, 6); tri([37, 5, 30, 13, 39, 16], 3, 4, 6);
    tri([9, 12, 12, 16, 15, 10], 2, 2, 4); tri([39, 12, 33, 10, 36, 16], 2, 3, 5);                  // the tufts in them
    ball(24, 19.5, 12.5, 11.5, 1, 2, 6);                                                           // its skull
    tint(24, 11, 9, 5.5, 1, 1);                                                                    // (darker over the crown)
    tri([11.5, 15.5, 4.5, 30, 18.5, 34.5], 1, 2, 4); tri([36.5, 15.5, 29.5, 34.5, 43.5, 30], 1, 4, 6);      // its cheeks, which flare out and down into points
    tri([9.5, 23.5, 5.5, 30.5, 18.5, 34.5], 2, 2, 4); tri([38.5, 23.5, 29.5, 34.5, 42.5, 30.5], 2, 3, 5);   // pale along their lower edge
    tri([8.5, 30, 7, 36, 16, 34.5], 2, 3, 5); tri([39.5, 30, 32, 34.5, 41, 36], 2, 4, 5);                    // with a second tuft under the first
    tri([12, 17, 21, 21, 18, 31], 1, 4, 6); tri([36, 17, 30, 31, 27, 21], 1, 5, 6);              // the dark from the temples through the eyes
    taper(20, 32, 2, 7, 2, 2, 5);
    taper(13, 30, 4.5, 1.5, 1, 3, 5);                                                              // the bridge of its nose
    // A blaze between the eyes, narrower on a dark wolf.
    taper(12, 21, 1 + seed % 3, 0.5, 1, 2, 4);
    for (const x of [12, 36]) tint(x, 24, 4, 2, -1, 1);
    ball(24, snarl ? 41 : 37, 5, 3, 2, 3, 5);                                                       // its chin
    for (const x of [20, 28]) ball(x, snarl ? 31 : 32, 4.5, 4.5, 2, x < 24 ? 1 : 2, 5);              // the pads of its muzzle
    if (old || seed % 5 === 0) for (let i = 0; i < 4; i++) for (const x of [15 + i, 32 - i]) {       // the hairs gone white beside it
      put(x, 26 + i, 2, 2); put(x, 27 + i, 2, 1);
    }
  } else if (kind === 'lion') {
    ball(24, 26, 21, 25, 3, 2, 6, { teeth: 17, jag: 0.12, ph: 0.4 });                            // the mane, dark close about its face
    ball(24, 48, 20, 14, 3, 2, 6, { teeth: 11, jag: 0.14 });
    tint(24, 26, 15, 18, 1, 3);
    // Locks fan out from the temples and hang over the chest. The edge of each catches the light.
    for (const [x, y, w, tx, ty] of [[12, 9, 10, 6, 4], [16, 11, 9, 15, 0], [19, 11, 11, 22, 1], [9, 12, 9, 2, 17],
      [9, 17, 7, 0, 25], [8, 22, 8, 3, 34], [9, 26, 8, 5, 42], [6, 37, 8, 3, 51], [11, 30, 8, 11, 48],
      [12, 42, 9, 15, 56], [16, 34, 8, 21, 53], [18, 46, 7, 23, 56]]) {
      tri([x, y, x + w, y, tx, ty], 3, 2, 6); tri([48 - x, y, 48 - x - w, y, 48 - tx, ty], 3, 3, 6);
    }
    ball(12.5, 9.5, 3.6, 3.6, 1, 2, 5); ball(35.5, 9.5, 3.6, 3.6, 1, 3, 6);                        // its ears, round, out of the mane
    ball(12.9, 10.1, 1.8, 2, 3, 4, 6); ball(35.1, 10.1, 1.8, 2, 3, 5, 6);
    ball(24, 22.5, 11, 12.5, 1, 1, 5);                                                             // its face
    tri([16, 9, 29, 9, 22, 14], 3, 2, 5); tri([22, 9, 31, 9, 25, 12], 3, 3, 5);
    for (const x of [17, 31]) tint(x, 20, 4, 3 + seed % 2, 1, 1);
    const lip = snarl ? 30 : 31;
    ball(19.5, lip, 5.6, 4.6, 2, 1, 4); ball(28.5, lip, 5.6, 4.6, 2, 2, 5);                           // the pads its whiskers stand in
    ball(24, snarl ? 41 : 36, 5.5, 3, 2, 1, 4);                                                     // its chin
    if (old || seed % 5 === 0) for (let i = 0; i < 4; i++) for (const x of [14 + i, 33 - i]) {        // pale hairs climbing into its mane
      put(x, 26 + i, 2, 2); put(x, 27 + i, 2, 3);
    }
    for (let y = 15; y <= 26; y++) { tone(y * 48 + 21, -1); tone(y * 48 + 26, 1); }                // the broad bridge of its nose: light down one edge of it, dark down the other
    for (let x = 15; x <= 19; x++) { put(x, 23, 2, 3); put(47 - x, 23, 2, 4); }                    // (pale under its eyes)
  } else if (kind === 'bear') {
    // The shoulders rise behind the ears. The long hair lies out over them and turns in under the chin.
    ball(24, 53, 32, 31, 1, 3, 6, { teeth: 23, jag: 0.07 });
    ball(24, 45, 16, 18, 3, 3, 6, { teeth: 17, jag: 0.12 });
    for (const [x, y, w, tx, ty] of [[8, 24, 10, 0, 31], [6, 27, 9, 1, 37], [10, 29, 8, 5, 42],
      [6, 34, 7, 0, 46], [9, 35, 8, 6, 49], [13, 32, 8, 12, 45], [15, 34, 7, 18, 47], [19, 35, 5, 22, 44]]) {
      tri([x, y, x + w, y, tx, ty], 1, 2, 6); tri([48 - x, y, 48 - x - w, y, 48 - tx, ty], 1, 3, 6);
    }
    ball(11, 10, 4.8, 5, 1, 2, 5); ball(37, 10, 4.8, 5, 1, 3, 6);                                 // round ears with a dark hollow
    ball(11.5, 10.5, 3, 3, 3, 3, 5); ball(36.5, 10.5, 3, 3, 3, 4, 6);
    ball(24, 22, 15.5, 14.5, 1, 2, 6, { teeth: 17, jag: 0.07 });
    for (const x of [14, 34]) ball(x, 26, 6, 8, 1, x < 24 ? 2 : 3, 6, { teeth: 9, jag: 0.13 });
    tint(18.5, 19.5, 4, 3.5, 2, 1); tint(29.5, 19.5, 4, 3.5, 2, 1);
    ball(24, snarl ? 36 : 33, 6, 4, 2, 3, 6);
    ball(24, 28, 7.5, 7, 2, 1, 5);
    // A pair of lighter patches above the eyes, with the dark of the brow beneath.
    for (const x of [17, 31]) tint(x, 16, 3 + seed % 3, 1.5, -1, 1);
    if (old || seed % 5 === 0) for (let i = 0; i < 4; i++) for (const x of [13 + i, 34 - i]) {
      put(x, 26 + i, 2, 3); put(x, 27 + i, 2, 2);
    }
  } else {
    ball(24, 54, 27, 25, 1, 3, 6, { teeth: 29, jag: 0.07 });                                       // its shoulders and the ridge of its back, all bristles
    ball(24, 10, 8, 5, 3, 2, 6);                                                                   // the ridge between its ears
    for (const [x, y] of [[14, 5], [17, 2], [21, 0], [25, 1], [29, 4]]) tri([x, y, x - 1, 11, x + 5, 11], 3, 2, 6);
    tri([7.5, 4.5, 10.5, 18, 19, 12], 1, 2, 5); tri([40.5, 4.5, 29, 12, 37.5, 18], 1, 3, 6);      // its ears, pointed and standing out
    tri([9.5, 8, 11.5, 16, 16, 12.5], 3, 3, 5); tri([38.5, 8, 32, 12.5, 36.5, 16], 3, 4, 6);
    ball(12.5, 30, 5.5, 7, 1, 3, 6, { teeth: 7, jag: 0.16 }); ball(35.5, 30, 5.5, 7, 1, 4, 6, { teeth: 7, jag: 0.16, ph: 0.4 });      // the bristles of its jowls
    ball(24, 16.5, 13, 7, 1, 2, 6);                                                                // its brow
    taper(16, 22, 13, 13.5, 1, 2, 6); taper(22, 39, 13.5, 8, 1, 2, 6);                             // its long face, narrowing to the snout
    tint(24, 24, 3.2, 11, -1, 1);                                                                  // (lighter down the ridge of it)
    tint(15.5, 21, 3, 2.6, 1, 1); tint(31.5, 21, 3, 2.6, 1, 1);                                    // (its eyes in their hollows)
    for (const y of (snarl ? [23, 25, 27] : [25, 28])) for (let x = 18; x <= 29; x++) {                                      // the folds across the ridge of its snout
      const i = (y + (x > 20 && x < 27 ? 1 : 0)) * 48 + x;
      tone(i, 1); if (x > 19 && x < 25) tone(i + 48, -1);
    }
    // The snout lifts clear of the jaw when it bares its teeth.
    const nose = snarl ? 33 : 35;
    ball(24, snarl ? 43 : 41, 7.5, 3.5, 1, 4, 6);
    ball(24, nose + 0.5, 9, 6, 2, 2, 6);
    ball(24, nose, 8, 5, 2, 1, 5);
    if (old || seed % 5 === 0) for (let i = 0; i < 4; i++) for (const x of [16 + i, 31 - i]) {
      put(x, 27 + i, 2, 3); put(x, 28 + i, 2, 2); put(x, 29 + i, 2, 3);
    }
  }
  if (old || seed % 5 === 0) tint(24, 31, 7, 7, -1, 2);                                            // a muzzle gone grey
  rough(1, kind === 'boar' ? 7 : 4); if (kind === 'lion' || kind === 'boar') rough(3, 9);
  // a torn ear: a bite out of the edge of it, the left ear or the right
  if (old || seed % 4 < 2) { const [nx, ny] = { wolf: [9, 9], boar: [8, 9], lion: [9, 8], bear: [6, 8] }[kind], right = !old && seed % 4 === 1; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]]) { const x = right ? 47 - nx - dx : nx + dx; S[(ny + dy) * 48 + x] = 0; } }

  if (!(how && how.alone)) bustWall(R, win ? win.x : 0, win ? win.y : 0, win ? win.w : 48, win ? win.h : 56);
  fur();

  if (kind === 'wolf') {
    M2(12, 16, 3, 1, C1[5]); M2(19, 18, 2, 1, C1[5]);
    M2(13, 17, 4, 1, C2[3]); M2(15, 18, 4, 1, C2[2]); M2(18, 19, 2, 1, C1[4]);                  // the slant of the brow
    eyes(16, 21, '#e8c84a', '#fff6c0');
    M2(14, 19, 2, 1, C1[5]); M2(15, 20, 4, 1, ink); M2(15, 21, 1, 1, ink); M2(19, 21, 1, 2, ink); M2(16, 23, 3, 1, C1[6]); M2(20, 23, 1, 1, C1[5]);      // its lids: high at the outer end, low at the inner
    R(21, 29, 6, 1, '#28232a'); R(20, 30, 8, 2, ink); R(21, 32, 6, 1, ink); R(22, 33, 4, 1, ink);   // its wet nose
    R(21, 30, 3, 1, '#68636a'); M2(21, 31, 2, 1, '#09090d'); M2(21, 32, 1, 1, '#09090d');
    M2(17, 31, 1, 1, C2[5]); M2(19, 32, 1, 1, C2[5]); M2(17, 33, 1, 1, C2[5]);                     // where its whiskers stand
    R(23, 34, 2, 1, C1[6]);
    if (!snarl) { M2(17, 34, 2, 1, C1[5]); M2(19, 35, 4, 1, C1[6]); R(21, 37, 6, 1, C2[2]); }
    else {
      M2(14, 24, 2, 1, C1[5]); M2(15, 25, 2, 1, C1[4]); M2(15, 32, 2, 1, ink);
      M2(20, 25, 3, 1, C1[5]); M2(19, 27, 3, 1, C2[5]);                                            // its nose wrinkled and the lip drawn up
      M2(16, 33, 2, 1, ink); R(16, 34, 16, 3, ink); R(18, 37, 12, 4, ink); R(20, 41, 8, 1, ink);
      R(18, 35, 12, 2, maw); R(19, 37, 10, 3, maw); R(21, 38, 6, 2, tongue); R(23, 38, 1, 1, shade(tongue, 0.7));
      M2(18, 35, 2, 2, tooth); M2(19, 35, 1, 4, white); R(22, 35, 4, 1, tooth);                     // the long fangs close outside the lower pair
      M2(21, 38, 1, 3, white); M2(20, 40, 1, 1, tooth); R(22, 40, 4, 1, tooth);
    }
  } else if (kind === 'lion') {
    eyes(16, 20, '#e8a83a', '#fff0b0');
    M2(15, 19, 5, 1, ink); M2(15, 20, 1, 1, ink); M2(19, 20, 1, 2, ink); M2(20, 22, 1, 1, C1[6]); M2(16, 22, 3, 1, C1[5]);      // its lids, and the dark that runs from the inner corner
    M2(14, 17, 4, 1, C1[4]); M2(17, 18, 3, 1, C1[4]); M2(14, 16, 4, 1, C1[2]);                     // its brow, heavy
    M2(20, 23, 1, 2, C1[5]); M2(19, 25, 1, 1, C1[4]);
    R(20, 27, 8, 2, '#8a4a3a'); R(21, 29, 6, 1, '#8a4a3a'); R(22, 30, 4, 1, '#7a3e30'); R(21, 27, 3, 1, '#a8625a'); R(20, 28, 1, 1, '#3a1c16'); R(27, 28, 1, 1, '#3a1c16');      // its nose, broad and flat
    R(23, 31, 2, 2, C1[6]);
    M2(17, 30, 1, 1, C2[5]); M2(19, 31, 1, 1, C2[5]); M2(17, 32, 1, 1, C2[5]);                     // where its whiskers stand
    M2(9, 30, 5, 1, 'rgba(255,244,214,.5)'); M2(8, 33, 6, 1, 'rgba(255,244,214,.4)');              // and the whiskers, pale across the mane
    if (!snarl) { R(19, 33, 10, 1, C1[6]); R(22, 35, 4, 1, C2[5]); }
    else {
      R(19, 32, 10, 1, ink); R(19, 33, 10, 6, maw); R(20, 39, 8, 1, maw);                          // it roars
      M2(19, 33, 2, 2, tooth); M2(20, 33, 1, 4, white); R(22, 33, 4, 1, tooth);
      R(22, 36, 4, 3, tongue); R(22, 36, 4, 1, shade(tongue, 0.8));
      M2(21, 37, 1, 3, white); R(22, 39, 4, 1, tooth);
      M2(21, 24, 2, 1, C1[5]); M2(20, 26, 1, 1, C1[5]);
      M2(17, 31, 2, 1, C1[6]); M2(18, 32, 1, 4, ink); M2(18, 33, 1, 1, tooth);
      M2(12, 27, 4, 1, 'rgba(255,244,214,.6)'); M2(14, 28, 2, 1, C2[2]);
    }
  } else if (kind === 'bear') {
    M2(18, 19, 2, 2, '#120c08'); R(18, 19, 1, 1, '#c9ac81'); R(28, 19, 1, 1, '#c9ac81');          // a point of light under each brow
    M2(14, 17, 4, 1, C1[2]); M2(16, 18, 4, 1, C1[6]); M2(20, 19, 2, 1, C1[6]);
    M2(21, 15, 1, 3, C1[4]); M2(22, 17, 1, 2, C1[5]);
    R(21, 24, 6, 1, '#16110f'); R(20, 25, 8, 2, '#16110f'); R(22, 27, 4, 1, '#16110f');
    R(21, 25, 4, 1, '#4c4648'); M2(20, 26, 2, 1, '#000000'); R(23, 28, 2, 3, C2[6]);
    M2(18, 27, 1, 1, C2[5]); M2(20, 29, 1, 1, C2[5]);
    if (!snarl) { R(19, 31, 10, 1, C2[6]); M2(18, 32, 2, 1, C2[6]); R(22, 33, 4, 1, C2[5]); }
    else {
      M2(15, 25, 2, 1, C1[6]); M2(16, 26, 2, 1, C2[5]); M2(17, 29, 2, 1, C2[6]);
      M2(17, 30, 1, 4, ink); M2(18, 34, 1, 2, ink);
      R(18, 30, 12, 1, ink); R(18, 31, 12, 4, maw); R(19, 35, 10, 2, maw);
      M2(19, 31, 2, 2, tooth); M2(20, 31, 1, 4, white); R(22, 31, 4, 1, tooth);
      R(22, 34, 4, 2, tongue); R(22, 34, 4, 1, shade(tongue, 0.8)); M2(21, 35, 1, 2, white); R(22, 36, 4, 1, tooth);
    }
  } else {
    M2(15, 20, 2, 2, ink); M2(16, 20, 1, 1, '#c23b2e'); R(15, 20, 1, 1, '#e8a090');                // its eyes, small and red
    M2(13, 17, 4, 1, C1[2]); M2(14, 18, 4, 1, C1[4]); M2(16, 19, 4, 1, C1[6]);
    M2(17, 20, 1, 2, C1[6]); M2(15, 22, 2, 1, C1[5]);
    const y = snarl ? 32 : 34;
    M2(19, y, 3, 4, C2[5]); M2(19, y, 2, 3, ink); M2(20, y + 2, 2, 2, ink);
    M2(19, y - 1, 2, 1, C2[1]); M2(18, y, 1, 2, C2[1]); R(21, y - 3, 5, 1, C2[1]);
    if (!snarl) { R(18, 41, 12, 1, ink); R(21, 42, 6, 1, C1[3]); }
    else {
      R(17, 38, 14, 5, ink); R(19, 38, 10, 5, maw); M2(19, 38, 2, 2, tooth);
      M2(21, 38, 2, 1, white); R(21, 41, 6, 2, tongue); R(20, 43, 8, 1, tooth);
    }
    // The tusks rise from the lower jaw, broad at the root and hooked back at the tip.
    for (const [x, y, w, h] of [[12, 27, 1, 1], [11, 28, 2, 2], [10, 30, 3, 3], [10, 33, 5, 2], [11, 35, 6, 3], [13, 38, 6, 2], [15, 40, 4, 2]]) {
      M2(x - 1, y, w + 2, h, C1[6]); M2(x, y, w, h, tooth); M2(x, y, Math.max(1, Math.floor(w / 2)), h, white);
      if (w > 2) M2(x + w - 1, y, 1, h, '#b69c78');
    }
  }
  // The old scar crosses the brow. On a great beast it shows again under the eye, even in the smallest frame.
  if (old || seed % 3 === 0) {
    const scar = mixHex(C2[2], '#c87a70', 0.55);
    for (let i = 0; i < 5; i++) { R(28 + i, 12 + i, 1, 1, scar); if (i % 2) R(29 + i, 12 + i, 1, 1, C1[6]); }
    if (old) for (let i = 0; i < 4; i++) {
      const x = 32 - i, y = 23 + i;
      R(x + 1, y, 1, 1, C1[6]); R(x, y, 1, 1, scar);
    }
  }
}

// Half the width of the skull, row 11 down to the temples, and the jaw from
// below the cheekbones. The ears and the eyes stay on the same rows in all of them.
const BUST_CROWN = [
  [5, 7, 8, 9, 9, 9, 9, 9, 9, 9, 9],
  [6, 8, 9, 10, 10, 10, 10, 10, 10, 10, 9],
  [4, 6, 7, 8, 8, 8, 8, 8, 8, 9, 9],
  [5, 8, 9, 9, 10, 10, 10, 9, 9, 9, 9]
];
const BUST_JAW = [
  [9, 9, 8, 8, 7, 6, 5], [9, 8, 8, 7, 6, 5, 4], [8, 8, 7, 6, 5, 4, 3],
  [10, 10, 10, 9, 9, 8, 6], [9, 9, 9, 8, 8, 6, 4], [8, 7, 7, 7, 6, 5, 3]
];

// The three crests are those of the men on the sand, seen from the front. The metal
// belongs to the piece, the horsehair and the dyed ends of the feathers to the school.
function bustHelm(R, cls, H, team, teamD, teamL, relic) {
  const fin = cls === 'murmillo', griffin = cls === 'thraex', fine = ITEM_MAT.indexOf(H) >= 4;
  const dark = shade(H.d, 0.66), glint = mixHex(H.l, '#fff7d9', 0.57), trim = shade(H.t, 1.4);
  const full = mixHex(H.m, H.l, 0.47), turn = mixHex(H.m, H.d, 0.55);
  const root = shade(teamD, 0.7), tip = mixHex(teamL, '#ffe3ae', 0.34);
  if (relic === 'eaglecrest') {
    eaglePlumes(R, 24, 0, plumeTones());
    R(20, 6, 8, 1, '#e8b545'); R(21, 6, 3, 1, '#fce395');
  } else if (relic === 'oldhelm') {
    // Both lugs are broken, one a little higher than the other.
    R(21, 5, 2, 2, H.t); R(21, 5, 1, 1, trim); R(25, 6, 2, 1, H.t);
  } else if (fin) {
    // A fan of horsehair combed back from the high fin.
    for (let y = 0; y < 8; y++) {
      const x = [19, 17, 17, 18, 19, 20, 20, 21][y], end = [26, 29, 30, 30, 29, 28, 28, 27][y];
      R(x, y, end - x, 1, teamD); R(x + 1, y, end - x - 4, 1, y === 0 ? teamL : team);
      R(x + 1, y, y < 4 ? 2 : 1, 1, teamL);
    }
    R(18, 1, 3, 1, tip); R(22, 0, 1, 3, teamD); R(23, 3, 1, 3, teamD); R(23, 1, 1, 2, teamL);
    R(26, 1, 1, 3, team); R(25, 4, 1, 3, team); R(28, 2, 1, 2, root);
  } else if (griffin) {
    // The plume falls behind the neck of the griffin. Its beak hooks down past the eye.
    R(15, 2, 8, 4, teamD); R(13, 4, 4, 5, team); R(12, 7, 3, 5, teamD); R(12, 11, 1, 3, root);
    R(17, 1, 6, 1, teamL); R(16, 2, 6, 2, team); R(15, 2, 4, 1, teamL); R(14, 3, 2, 2, teamL);
    R(13, 5, 1, 3, teamL); R(15, 5, 2, 2, teamD); R(16, 6, 1, 3, root); R(19, 3, 3, 1, root);
    R(21, 0, 2, 2, H.m); R(22, 1, 6, 4, H.m); R(21, 4, 5, 5, H.d); R(22, 4, 2, 4, H.l);
    R(24, 0, 3, 1, H.l); R(22, 1, 4, 1, glint); R(23, 2, 2, 1, H.l); R(26, 2, 1, 1, '#1c1310');
    R(27, 3, 3, 1, H.l); R(28, 4, 2, 1, H.d); R(29, 5, 1, 1, dark); R(25, 4, 3, 1, dark);
    R(22, 6, 3, 1, H.m); R(21, 7, 1, 1, H.l);
  } else {
    // Three white feathers spreading from a single socket.
    for (let d = -1; d <= 1; d++) {
      const top = d ? 2 : 0;
      for (let y = top; y < 9; y++) {
        const x = 23 + d * (6 - (y >> 1));
        R(x, y, 2, 1, y < top + 3 ? team : '#f4e6c9');
        R(x + 1, y, 1, 1, y < top + 3 ? teamD : '#c1ab91');
        if (y > top && y < top + 4) R(x - 1, y, 1, 1, y === top + 3 ? '#fff7e8' : teamL);
      }
    }
  }
  R(20, 7, 8, 2, dark); R(21, 7, 6, 1, H.m); R(21, 7, 2, 1, H.l);
  // The dome turns away from the light. The ridge down its centre widens into a nose guard.
  const dome = fin ? [5, 7, 9, 10, 10, 11, 11, 11, 11, 11] : griffin ? [4, 6, 7, 8, 9, 10, 10, 10, 10, 10] : [4, 6, 8, 9, 9, 10, 10, 10, 10, 10];
  dome.forEach((w, i) => {
    const y = i + 8, x = 24 - w;
    R(x, y, 2 * w, 1, H.m); R(x, y, 1, 1, H.d); R(x + 1, y, 2, 1, full);
    R(24 + (w >> 1), y, w - (w >> 1), 1, turn); R(22 + w, y, 2, 1, H.d);
    if (i < 6) R(x + 2, y, i < 3 ? 4 : 3, 1, H.l);
  });
  R(17, 11, 2, 2, glint); R(16, 13, 2, 1, glint); R(16, 15, 2, 1, H.l); R(29, 11, 1, 2, H.m);
  R(23, 8, 2, 9, H.d); R(23, 9, 1, 7, H.l); R(25, 9, 1, 6, turn);
  if (relic === 'eaglecrest') {
    // The same wings and gold beak as on the rack.
    for (let i = 0; i < 4; i++) {
      R(14 + 2 * i, 12 + i, 3, 1, '#fce395'); R(31 - 2 * i, 12 + i, 3, 1, '#e8b545');
      R(15 + 2 * i, 13 + i, 2, 1, '#e8b545'); R(31 - 2 * i, 13 + i, 2, 1, '#926c30');
    }
    R(22, 15, 4, 2, '#e8b545'); R(23, 14, 2, 2, '#fce395');
  } else if (relic === 'oldhelm') {
    // A pair of old dents with a light on the lower edge of each.
    R(17, 10, 4, 1, dark); R(18, 11, 3, 1, H.d); R(18, 12, 2, 1, glint);
    R(26, 11, 3, 1, dark); R(27, 12, 2, 1, H.d); R(27, 13, 2, 1, H.l);
    for (let i = 0; i < 4; i++) {
      const y = 13 + Math.min(i, 2);
      R(14 + i * 2, y, 1, 2, trim); R(15 + i * 2, y + 1, 1, 1, H.t);
      R(33 - i * 2, y, 1, 2, H.t); R(32 - i * 2, y + 1, 1, 1, H.t);
    }
    R(22, 15, 4, 2, H.t); R(23, 15, 1, 1, glint);
  } else if (fine) {
    // A bound rim, a pair of wings, or raised ribs, still visible when the crest is out of the picture.
    if (fin) {
      R(14, 14, 20, 2, turn); R(14, 14, 19, 1, H.t); R(16, 14, 5, 1, trim);
      R(22, 13, 4, 3, H.d); R(22, 13, 3, 2, H.t); R(23, 15, 2, 1, H.t);
    } else if (griffin) {
      for (let i = 0; i < 4; i++) {
        const y = 15 - i;
        R(20 - i, y, 3, 1, H.t); R(25 + i, y, 3, 1, H.t);
        R(20 - i, y, 1, 1, trim); R(27 + i, y, 1, 1, H.d);
      }
    } else {
      R(19, 11, 1, 3, trim); R(18, 14, 1, 3, H.t); R(20, 11, 1, 3, H.m); R(19, 14, 1, 3, H.l);
      R(28, 11, 1, 3, H.t); R(29, 14, 1, 3, H.t); R(29, 11, 1, 3, H.d); R(30, 14, 1, 3, H.d);
    }
    R(23, 10, 1, 4, glint);
  }
  R(14, 17, 20, 1, H.t); R(15, 17, 7, 1, trim);
  for (const x of [16, 20, 27, 31]) R(x, 17, 1, 1, x < 24 ? glint : H.m);
  // The broad brim of a murmillo and a thraex flares at the ends. It shades his brows but leaves the eyes clear.
  const brim = fin || griffin ? 10 : 13;
  R(15, 20, 18, 2, 'rgba(0,0,0,.3)'); R(16, 22, 16, 1, 'rgba(0,0,0,.14)');
  R(brim, 19, 48 - 2 * brim, 2, dark); R(brim, 19, 33 - brim, 1, H.m); R(brim + 1, 19, 8, 1, H.l);
  R(15, 18, 17, 1, H.m); R(17, 18, 5, 1, full); R(29, 18, 4, 1, H.d);
  if (fin || griffin) { R(9, 20, 4, 1, H.m); R(35, 20, 4, 1, H.d); }
  if (relic === 'eaglecrest') {
    R(22, 17, 4, 3, '#e8b545'); R(23, 17, 1, 6, '#fce395'); R(24, 19, 1, 4, '#926c30');
  } else {
    R(22, 17, 4, 3, H.d); R(22, 17, 3, 2, H.l); R(23, 18, 2, 1, H.m);
    R(23, 19, 1, 4, H.l); R(24, 19, 1, 4, turn);
  }
  // Hinged cheek plates curve back in towards his jaw. The far one is in shade.
  for (let y = 21; y < 34; y++) {
    const x = y < 29 ? 12 : 12 + ((y - 27) >> 1), end = y < 27 || y > 30 || fin ? 17 : 16;
    const w = end - x;
    R(x, y, w, 1, H.m); R(x, y, 1, 1, y < 30 ? H.l : H.d); R(end - 1, y, 1, 1, H.d);
    R(48 - end, y, w, 1, H.d); R(48 - end, y, 1, 1, turn); R(47 - x, y, 1, 1, dark);
  }
  R(13, 21, 3, 2, H.d); R(14, 21, 1, 1, glint); R(32, 21, 3, 2, dark); R(33, 21, 1, 1, H.l);
  R(13, 24, 1, 4, H.l); R(14, 29, 1, 2, H.l); R(32, 24, 1, 4, H.m); R(33, 28, 1, 2, H.m);
  if (fin) {
    for (const y of [24, 26, 28]) { R(14, y, 1, 1, dark); R(33, y, 1, 1, dark); }
  } else if (griffin) {
    R(15, 24, 1, 3, H.t); R(14, 27, 1, 2, H.t); R(32, 24, 1, 3, H.t); R(33, 27, 1, 2, H.t);
    R(17, 19, 5, 1, H.l); R(26, 19, 5, 1, turn);
  } else {
    R(14, 24, 1, 5, full); R(33, 24, 1, 5, turn); R(23, 23, 1, 2, H.l); R(24, 23, 1, 2, H.d);
  }
}

// (win: the part of the picture that will be seen, where it is not all of it: x, y, w, h in its dots. The dark of the
// frame and the marks of his standing are then laid round that part, and the weapon on the wall beside him is left
// out where only a sliver of it would show.)
// (A beast is handed to the painter of the beasts: beastBust.)
// (how: for a close-up in a fight, which lays him on a ground of its own. alone: the man and what he holds, without
// the wall behind him, the shade of his weapon on it and the marks of his standing round the frame. bare: his head
// as it is under the helmet he owns, which has been struck from it. left: of two weapons, the one at his left alone,
// where another man stands close at his right and the second would be across that man's face.)
function drawBust(ctx, g, col, colD, win, how) {
  if (g.beast) return beastBust(ctx, g, win, how);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const wx = win ? win.x : 0, wy = win ? win.y : 0, ww = win ? win.w : 48, wh = win ? win.h : 56;
  const M2 = (x, y, w, h, c) => { R(x, y, w, h, c); R(48 - x - w, y, w, h, c); };            // both sides of the face
  // (F: one who is no fighter says of himself what a fighter's number, his people and his kit say of him: folkMan.)
  const F = g.folk || null, say = (k, v) => F && F[k] !== undefined ? F[k] : v;
  const seed = faceSeed(g), mood = say('mood', moodOf(g)), look = gearLook(g);
  // His skin in six tones, from where the light lies on it to where none reaches: the shade goes a little red as it
  // deepens, as flesh does. The light is from the left and above, in every portrait.
  const skin = g.look.skin, tone = (f, w) => mixHex(shade(skin, f), '#7a2e20', w);
  const SK = F ? [null, tone(1.2, 0), tone(1.09, 0), skin, tone(0.88, 0.07), tone(0.74, 0.12), tone(0.58, 0.18)]
    : [null, mixHex(skin, '#ffedbb', 0.35), mixHex(skin, '#ffdaa0', 0.18), skin, tone(0.84, 0.12), tone(0.69, 0.18), mixHex(shade(skin, 0.46), '#441e29', 0.33)];
  const skinD = SK[4], skinDD = SK[5];
  // (fair hair goes brown in the shade, not green, as a yellow simply darkened does)
  const hair = g.look.hair, hc = colourOf(hair), fair = !!hc && hc[0] + hc[1] + hc[2] > 285, ink = '#1c1310';
  const grey = !!F && fair && Math.max(hc[0], hc[1], hc[2]) - Math.min(hc[0], hc[1], hc[2]) < 34;      // (and hair gone grey or white, which only they have, goes grey)
  const hairD = grey ? mixHex(shade(hair, 0.7), '#3c3a46', 0.22) : fair ? mixHex(hair, '#6a3410', 0.5) : mixHex(shade(hair, 0.66), '#0c0806', 0.15), hairL = mixHex(shade(hair, 1.22), '#ecd8ae', 0.22);
  const team = col || TEAM_COL[0], teamD = colD || shade(team, 0.7), teamL = shade(team, 1.3);
  const wood = '#7a5a2a', woodD = '#5e4222', leather = '#6b4526', leatherD = '#4a2f1a', leatherL = '#8f6a3e';
  const hurt = mood === 'hurt', alone = !!how && !!how.alone;
  const mHead = hurt || how && how.bare ? null : slotMat(g, 'head', look), mChest = slotMat(g, 'chest', look);
  const mArms = slotMat(g, 'arms', look), mSh = slotMat(g, 'shoulders', look), mWep = slotMat(g, 'weapon', look);
  const build = g.stats.str >= 14 ? 2 : g.stats.str >= 8 ? 1 : 0;
  const jaw = say('jaw', Math.floor(seed / 3) % 3);       // 0 square, 1 even, 2 narrow (not counted as his hair is, or one jaw would go with one head of hair)
  const style = say('style', seed % 3);                   // his hair: 0 cropped, 1 shaved close, 2 worn long (as the arena draws him)
  const fall = say('fall', Math.floor(seed / 9) % 3);              // and worn long, it hangs down either side of his face (0), is pushed back behind his ears (1), or is drawn up into a knot (2)
  const bearded = F ? F.beard > 0 && F.beard < 4 : seed % 5 < 2, origin = g.origin, bouts = (g.wins || 0) + (g.losses || 0);
  const veteran = F ? F.age > 0 : bouts >= 10 || (g.rank || 0) >= 3, seasoned = !F && bouts >= 25;
  // Pick these separately. Two men with the same haircut and jaw need not have the same temples or ears.
  const crown = BUST_CROWN[F ? 0 : Math.floor(wildHash(seed, 7, 2) * 4)];
  const chin = BUST_JAW[jaw + (!F && wildHash(seed, 3, 8) < 0.5 ? 3 : 0)];
  const high = !F && wildHash(seed, 2, 5) < 0.46, ear = F ? 0 : Math.floor(wildHash(seed, 8, 3) * 3);

  // Flesh is laid on a sheet of its own first, a tone to a dot, so that the light can be worked over the whole shape
  // of it, and the sheet is then painted in runs. (lay: flesh, here. lit: a tone, wherever there is flesh already.)
  const S = new Uint8Array(48 * 56);
  const lay = (x, y, w, h, t) => { for (let j = Math.max(0, y); j < Math.min(56, y + h); j++) for (let i = Math.max(0, x); i < Math.min(48, x + w); i++) S[j * 48 + i] = t; };
  const lit = (x, y, w, h, t) => { for (let j = Math.max(0, y); j < Math.min(56, y + h); j++) for (let i = Math.max(0, x); i < Math.min(48, x + w); i++) if (S[j * 48 + i]) S[j * 48 + i] = t; };
  const flesh = () => { for (let y = 0; y < 56; y++) for (let x = 0, x0 = 0, run = 0; x <= 48; x++) { const t = x < 48 ? S[y * 48 + x] : 0; if (t !== run) { if (run) R(x0, y, x - x0, 1, SK[run]); run = t; x0 = x; } } S.fill(0); };

  if (!alone) bustWall(R, wx, wy, ww, wh);
  // (a man a mod has given a portrait of his own is that picture, before the same wall and in the same frame: mods.js)
  const own = g.art && typeof modBust === 'function' ? modBust(g, how) : null;
  if (own) { const k = own.naturalWidth / 48; ctx.drawImage(own, wx * k, wy * k, ww * k, wh * k, wx, wy, ww, wh); bustRank(R, g, alone, team, wx, wy, ww, wh); return; }

  // his weapon, held upright behind the shoulder, and its shade on the wall beside it
  const weapon = (x, flip, dark) => {
    const W = mWep || { m: '#a07a44', d: woodD, l: '#c49a5c', t: woodD };       // no item: a wooden practice piece
    const F = (dx, y, w, h, c) => R(flip ? x + 3 - dx - w + 1 : x + dx, y, w, h, dark ? 'rgba(0,0,0,.2)' : c);
    if (g.cls === 'retiarius') {
      F(1, 16, 2, 30, wood); F(2, 16, 1, 30, woodD); F(-2, 14, 8, 2, W.d);
      F(-2, 5, 1, 9, W.m); F(1, 3, 2, 11, W.m); F(5, 5, 1, 9, W.m); F(1, 3, 1, 8, W.l); F(-2, 4, 1, 1, W.l); F(5, 4, 1, 1, W.l);
    } else if (g.cls === 'hoplomachus') {
      F(1, 15, 2, 31, wood); F(2, 15, 1, 31, woodD); F(0, 13, 4, 2, W.t);
      F(1, 3, 2, 10, W.m); F(0, 6, 4, 5, W.m); F(1, 3, 1, 9, W.l); F(3, 7, 1, 4, W.d);
    } else if (g.cls === 'thraex') {
      F(0, 12, 4, 26, W.m); F(0, 12, 1, 26, W.l); F(3, 12, 1, 26, W.d);
      F(1, 8, 4, 4, W.m); F(3, 5, 3, 3, W.m); F(5, 3, 2, 2, W.m); F(1, 8, 1, 4, W.l);
      F(-2, 38, 8, 2, W.t); F(0, 40, 4, 6, leather);
    } else {
      F(0, 10, 4, 28, W.m); F(0, 10, 1, 28, W.l); F(3, 10, 1, 28, W.d); F(1, 7, 2, 3, W.m); F(1, 5, 1, 2, W.l); F(2, 14, 1, 20, W.d);
      F(-2, 38, 8, 2, W.t); F(0, 40, 4, 6, leather);
    }
  };
  // A vacant post shows its tool from end to end. Centre the tool in the opening,
  // shortening it where a crop about a face would leave just the shaft in sight.
  if (F && F.empty) {
    const top = F.wall === 'staff' ? 3 : F.wall === 'snake' || F.wall === 'strigil' ? 4 : 5;
    const end = F.wall === 'tablets' ? 32 : F.wall === 'strigil' ? 37 : 46;
    const h = Math.min(end - top, wh - 4), y0 = wy + Math.floor((wh - h) / 2);
    const row = y => y0 + Math.round((y - top) * h / (end - top));
    const hang = (x, y, w, height, c) => R(x, row(y), w, Math.max(1, row(y + height) - row(y)), c);
    if (!alone) {
      folkRail(R, 16, y0 + Math.floor(h / 2), 16);
      folkWall(hang, F, 22, true, team);
    }
    folkWall(hang, F, 21, false, team);
    return;
  }
  if (!alone && !F && (!win || wx <= 1)) bustPennant(R, team, teamD, teamL, g.cls === 'dimachaerus');
  if (F) {
    // The fittings and everything hung from them stay on the wall when the sitter is cut out.
    if (!alone && (!win || wx <= 1)) {
      if (F.rail) folkRail(R, 1, F.rail, 11);
      folkWall(R, F, 4, true, team);
      folkWall(R, F, 3, false, team);
    }
  } else if (!win || wx <= 1) {
    if (!alone) weapon(4, false, true);
    weapon(3, false);
    if (g.cls === 'dimachaerus' && !(how && how.left)) { if (!alone) weapon(42, true, true); weapon(41, true); }
  }
  if (F) folkBack(R, F, hair, hairD, team);

  // long hair falls behind the neck, the lock on the side of the light the brighter
  if (style === 2 && fall < 2) {
    for (let y = mHead ? 20 : 13; y < 42; y++) {
      const x0 = fall ? (y < 16 ? 14 : y < 29 ? 13 : y < 38 ? 12 : 13) : y < 16 ? 13 : y < 21 ? 12 : y < 34 ? 11 : y < 39 ? 12 : 13, x1 = fall ? 24 : 17;
      R(x0, y, x1 - x0, 1, hair); R(x0 + 2, y, x1 - x0 - 2, 1, hairD); R(48 - x1, y, x1 - x0, 1, hairD);
      if (y > 16 && y < 37 && y !== 24 && y !== 31) R(x0 + 1, y, 1, 1, hairL);
      if (y > 20 && y % 4 === 1) R(35, y, 1, 1, hair);
    }
  }

  // ---- neck and shoulders ----
  // The neck comes down thick into the slope of the shoulders, which round out into the arms: broader the stronger he is.
  const slim = F && F.woman ? 2 : 0;                      // (a woman is narrower in the neck and across the shoulders)
  const nk = F ? (build === 2 ? 6 : 5) - (slim ? 1 : 0) : 4 + build;
  const shw = y => {
    if (y < 37) return nk;
    if (y >= 44) return 19 + build - slim;
    if (F) return [6, 7, 9, 12, 15, 17, 18][y - 37] + (y >= 41 ? build : y === 40 ? Math.min(1, build) : 0) - (y > 38 ? slim : slim >> 1);
    return [5, 6, 8, 11, 14, 16, 18][y - 37] + build + (build === 2 && y <= 41 ? 1 : 0);
  };
  for (let y = 33; y < 56; y++) {
    const w = shw(y); lay(24 - w, y, w * 2, 1, 3);
    if (y < 37) lit(24 + w - 3, y, 3, 1, 4); else { lit(24 + w - 6, y, 6, 1, 4); lit(24 + w - 2, y, 2, 1, 5); lit(24 - w, y, 1, 1, 4); }
  }
  lit(18, 33, 12, 3, 5); lit(18, 36, 12, 1, 4); lit(25, 36, 5, 2, 5);                              // the shade of his jaw on his neck
  lit(20, 37, 1, 1, 2); lit(21, 38, 1, 2, 2); lit(22, 40, 1, 2, 2); lit(27, 38, 1, 1, 5); lit(26, 39, 1, 2, 5); lit(23, 39, 2, 3, 4); lit(23, 42, 2, 1, 5);      // the cords of it, down to the hollow of the throat
  for (let y = 38; y < 44; y++) lit(24 - shw(y) + 1, y, y < 41 ? 2 : 3, 1, 2);                     // the light along the top of the near shoulder
  lit(24 - shw(44) + 1, 44, 3, 2, 2); lit(24 - shw(44) + 1, 44, 2, 1, 1);
  for (let i = 0; i < 9; i++) { const y = 43 - Math.round(i * 0.22); lit(21 - i, y, 1, 1, 2); lit(21 - i, y + 1, 1, 1, 4); lit(26 + i, y, 1, 1, 3); lit(26 + i, y + 1, 1, 1, 5); }      // the collar bones
  lit(13, 46, 6, 2, 2); lit(14, 48, 4, 1, 2); lit(27, 46, 4, 2, 3);                                // the swell of the breast
  lit(23, 45, 1, 10, 4); lit(24, 45, 1, 10, 5);                                                    // the breastbone
  for (let i = 0; i < 12; i++) { const y = 53 - Math.round(i * i * 0.025); lit(22 - i, y, 1, 1, i < 3 ? 5 : 4); lit(25 + i, y, 1, 1, i < 4 ? 6 : 5); if (i > 1 && i < 10) lit(25 + i, y + 1, 1, 1, 5); }      // and the line of shade under each
  lit(9, 47, 1, 9, 4); lit(8, 48, 1, 8, 2); lit(37, 47, 1, 9, 5); lit(38, 47, 1, 9, 4);            // where the arms lie against him
  if (!F) {
    // The hollow under the jaw, then the cords of the neck as they go out to the collar bones.
    lit(17, 35, 14, 2, 5); lit(21, 36, 8, 1, 6); lit(23, 37, 4, 1, 4);
    lit(24 - nk, 37, 2, 2, 2); lit(21, 38, 1, 2, 1); lit(25, 38, 1, 2, 5);
    // Each shoulder turns in under its rounded cap. The near one catches the window.
    for (let y = 41; y < 56; y++) {
      const edge = 24 - shw(y), pit = y < 50 ? 9 : 10;
      lit(edge, y, 1, 1, 5); lit(47 - edge, y, 1, 1, 6);
      if (y < 48) {
        lit(edge + 1, y, 3, 1, 2); lit(edge + 2, y, y < 46 ? 3 : 1, 1, 1);
        lit(43 - edge, y, 3, 1, 3);
      } else {
        lit(edge + 1, y, 2, 1, 2); lit(44 - edge, y, 3, 1, 5);
      }
      if (y >= 45) {
        lit(pit, y, 1, 1, 4); lit(47 - pit, y, 1, 1, 5);
        if (y < 51) lit(46 - pit, y, 1, 1, 4);
      }
    }
    // Shade beneath the collar bones and the light across the top of the chest.
    for (let i = 0; i < 11; i++) {
      const y = 45 - Math.round(i / 4), x = 25 + i;
      lit(x, y, 1, 1, 4); lit(x, y - 1, 1, 1, 2);
      lit(x, y + 1, 1, 1, i < 3 ? 4 : 3);
      if (build) lit(x + 1, y + 3, 1, build, 2);
    }
    lit(23, 43, 2, 2, 5); lit(25, 49, 2, 3, 4); lit(15, 47, 4, 1, 1);
    lit(12, 52, 6, 1, 4); lit(34, 47, 2, 3, 4);
    if (build === 2) {
      lit(7, 46, 2, 3, 1); lit(9, 49, 2, 2, 5); lit(36, 49, 2, 2, 6);
      lit(12, 51, 3, 1, 5); lit(13, 49, 6, 1, 2); lit(31, 46, 3, 1, 1);
      lit(7, 53, 1, 3, 4); lit(40, 53, 1, 3, 5);
    }
  } else if (build === 2) { lit(6, 47, 1, 6, 2); lit(40, 48, 2, 6, 5); }
  flesh();

  const scars = scarsOf(g), scarC = SK[6], scarL = SK[1];
  bustScars(R, scars, SK, hurt, false, shw);

  // The cuirass is beaten out over the breast. The rim turns in under it and leaves
  // three dots of bare arm on either side even on a man with the narrowest shoulders.
  if (mChest && groveGirdle(g)) {
    // The upper edge of the girdle comes just under the breast. Its leaf rises above the wire.
    const B = GROVE_GIRDLE;
    for (let x = 10; x < 38; x++) {
      const y = x < 14 || x > 33 ? 50 : x < 18 || x > 29 ? 51 : 52;
      R(x, y, 1, 56 - y, x % 4 === 0 ? B.d : x < 18 ? B.c : B.m);
      R(x, y, 1, 1, x < 24 ? B.h : B.b);
    }
    for (let j = 0; j < 4; j++) {
      M2(13 + j, 51 + j, 1, 1, B.b); M2(13 + j, 54 - j, 1, 1, B.h);
    }
    M2(19, 52, 1, 3, B.d); M2(20, 51, 2, 1, B.b); M2(20, 55, 2, 1, B.b);
    for (const [j, w] of [1, 2, 3, 2, 4, 3, 2].entries()) {
      R(24 - w, 49 + j, w, 1, B.q); R(24, 49 + j, w, 1, B.t);
    }
    R(23, 51, 1, 5, B.h); R(21, 51, 1, 1, B.f); R(20, 53, 2, 1, B.f);
  } else if (mChest) {
    const C = bogIron(g) ? BOG_IRON : mChest, grade = ITEM_MAT.indexOf(mChest), dark = shade(C.d, 0.71), turn = mixHex(C.d, C.m, 0.48), full = mixHex(C.m, C.l, 0.42);
    for (let y = 43; y < 56; y++) {
      const w = Math.min(16 + build, 10 + (y - 42) * 2);
      R(24 - w, y, w * 2, 1, C.m); R(24 - w, y, 1, 1, C.d); R(25 - w, y, 1, 1, C.l);
      R(17 + w, y, 7, 1, turn); R(21 + w, y, 3, 1, C.d); R(23 + w, y, 1, 1, dark);
    }
    R(20, 43, 8, 1, skinD); R(21, 44, 6, 1, skinDD); R(22, 45, 4, 1, skinDD);
    for (let i = 0; i < 4; i++) {
      const x = 19 + i, y = 43 + i;
      M2(x, y, 2, 1, C.t); M2(x, y + 1, 1, 1, C.d);
    }
    R(22, 46, 4, 1, C.t);
    // The straps of the cheaper pieces go right down to the buckles.
    for (const x of [13, 31]) {
      R(x, 42, 4, 4, grade < 2 ? leatherD : C.d); R(x, 42, 3, 3, grade < 2 ? leather : C.m);
      R(x, 42, 1, 3, grade < 2 ? leatherL : C.l); R(x, 44, 3, 1, C.t); R(x + 1, 44, 1, 1, C.l);
    }
    R(13, 47, 8, 2, full); R(11, 48, 5, 3, full); R(13, 47, 5, 1, C.l); R(12, 48, 3, 2, C.l);
    R(27, 47, 5, 1, full); R(26, 48, 2, 2, full); R(34, 46, 2, 4, C.m);
    for (let i = 0; i < 12; i++) {
      const y = 52 - Math.round(i * i * 0.025);
      R(22 - i, y, 1, 1, turn); R(22 - i, y + 1, 1, 1, C.d);
      R(25 + i, y, 1, 1, C.d); R(25 + i, y + 1, 1, 1, dark);
    }
    R(23, 47, 1, 9, full); R(24, 47, 1, 9, C.d);
    if (C === BOG_IRON) {
      // The same pits as on the rack. The deepest one is just under his right collarbone.
      for (const [x, y, w] of [[15, 48, 2], [19, 49, 1], [28, 48, 1], [32, 46, 2], [14, 52, 1], [18, 54, 1], [30, 52, 2], [27, 54, 1]]) {
        R(x, y, w, 1, C.p); R(x, y + 1, 1, 1, x < 24 ? C.l : full);
      }
      R(23, 49, 1, 4, C.l); M2(14, 44, 2, 1, C.s);
    } else if (grade >= 4) {                              // a raised boss on an officer's breastplate
      R(21, 48, 6, 6, dark); R(20, 49, 8, 4, C.d); R(21, 48, 6, 5, C.t); R(22, 47, 4, 7, C.t);
      R(22, 48, 4, 1, C.l); R(21, 49, 1, 2, C.l); R(23, 49, 2, 3, C.l); R(22, 50, 4, 1, C.l);
      R(25, 51, 1, 1, C.d); R(24, 52, 1, 1, C.d);
    }
  } else if (F) folkDress(R, F, shw, team, teamD);
  else {
    for (let i = 0; i < 14; i++) {                            // the strap of it, down across him to the foot of the picture, with its studs and its shade on his skin
      const x = 10 + i * 2, y = 42 + i;
      [leatherL, leather, leatherD, 'rgba(60,20,10,.28)'].forEach((c, k) => { if (y + k < 56) R(x, y + k, 3, 1, c); });
      if (i % 3 === 1 && i !== 7 && y < 55) R(x + 1, y + 1, 1, 1, '#c8913c');
    }
    R(23, 48, 4, 4, '#8a6226'); R(23, 48, 3, 3, '#c8913c'); R(23, 48, 2, 1, '#e8b860'); R(23, 49, 1, 1, '#fbe08a');
  }
  // Overlapping hoops bound to a leather sleeve. The school's own guard is wrapped linen.
  const xArm = 24 - shw(46);
  if (mArms) {
    const A = mArms, edge = shade(A.d, 0.7);
    R(xArm, 45, 10 - xArm, 11, edge); R(xArm + 1, 45, 9 - xArm, 1, A.t);
    for (let y = 46; y < 56; y += 3) {
      const h = Math.min(2, 56 - y);
      R(xArm, y, 9 - xArm, h, A.m); R(xArm, y, 1, h, A.d); R(xArm + 1, y, 7 - xArm, 1, A.l);
      R(8, y, 1, h, A.d); R(9, y, 1, 1, A.t);
    }
    if (quarryBracers(g)) {
      // The red mark of the stonecutters on the broad middle hoop.
      R(xArm + 1, 49, 8 - xArm, 4, A.m); R(xArm + 1, 49, 1, 4, A.l);
      R(7, 49, 1, 4, QUARRY_RED); R(6, 50, 3, 1, QUARRY_RED);
      R(8, 47, 1, 1, '#fce395'); R(8, 54, 1, 1, '#e8b545');
    }
  } else if (!F && (g.cls === 'murmillo' || g.cls === 'thraex' || g.cls === 'retiarius')) {
    R(xArm, 46, 10 - xArm, 10, '#a2977a'); R(xArm + 1, 46, 8 - xArm, 10, '#cfc4a6');
    for (let y = 46; y < 55; y += 3) {
      R(xArm, y + 1, 2, 1, '#e5ddc3'); R(xArm + 2, y, 7 - xArm, 1, '#a2977a');
    }
  }
  if (!F && g.cls === 'retiarius') {
    // The high guard rises beside the cheek on the same shoulder as it does on the sand.
    // His school lends him plain bronze. His own bears the trim of its metal.
    const A = mSh || MAT_SCHOOL, dark = shade(A.d, 0.68), x = xArm + 1;
    for (let y = 32; y <= 46; y++) {
      const left = y < 39 ? x + 2 : y < 41 ? x + 1 : x - 1;
      const right = y < 35 ? 12 : y < 39 ? 13 : y < 43 ? 14 : 13;
      R(left, y, right - left, 1, A.m); R(left, y, 1, 1, A.l); R(right - 2, y, 2, 1, A.d); R(right - 1, y, 1, 1, dark);
    }
    R(x + 1, 32, 12 - x, 1, A.l); R(x + 2, 33, 10 - x, 1, A.d); R(x + 3, 35, 1, 4, A.l);
    R(x - 1, 42, 13 - x, 1, A.l); R(x - 1, 45, 14 - x, 1, A.d); R(x, 43, 1, 1, dark); R(11, 43, 1, 1, dark);
    if (mSh) { R(x + 2, 35, 2, 1, A.t); R(x + 3, 36, 2, 1, A.t); R(x + 4, 37, 1, 3, A.t); R(x, 44, 12 - x, 1, A.t); }
  }
  // A fold of his school's cloth catches the light. The ends tuck into the knot on his left.
  if (!F) {
    const hem = shade(teamD, 0.69);
    R(17, 39, 14, 2, teamD); R(18, 41, 12, 1, teamD); R(20, 42, 8, 1, hem); R(22, 43, 4, 1, hem);
    R(17, 38, 3, 1, team); R(18, 39, 5, 1, teamL); R(17, 40, 10, 1, team); R(19, 41, 6, 1, team);
    R(18, 40, 3, 1, teamL); R(21, 41, 2, 1, teamL); R(23, 42, 3, 1, teamD);
    R(26, 39, 4, 1, team); R(28, 38, 3, 1, teamD); R(29, 39, 3, 2, hem);
    R(29, 38, 2, 2, team); R(29, 38, 1, 1, teamL); R(31, 40, 2, 2, teamD); R(32, 41, 2, 1, team);
  }

  // ---- head ----
  const hw = y => y < 22 ? crown[y - 11] : y <= 28 ? (high && y >= 25 ? 10 : 9) : chin[y - 29];
  lay(13, 23, 1, 4, 3); lay(14, 22, 1, 6, 4); lit(14, 24, 1, 2, 5); lay(34, 23, 1, 4, 5); lay(33, 22, 1, 6, 5); lit(33, 24, 1, 2, 6);
  if (!F) {
    // The turned rim, the hollow and the lobe. Some have the thick, folded ear of a wrestler.
    if (ear === 1) { lay(12, 23, 2, 4, 4); lay(34, 23, 2, 4, 5); lay(13, 22, 1, 1, 3); lay(34, 22, 1, 1, 4); }
    if (ear === 2) { lay(13, 27, 2, 2, 4); lay(33, 27, 2, 2, 5); }
    lit(12, 23, 3, 1, 1); lit(13, 24, 1, 2, ear === 1 ? 5 : 2); lit(14, 24, 1, 2, 6);
    lit(13, 26, 1, 2, 2); lit(34, 23, 2, 1, 3); lit(34, 26, 1, 2, 4);
  }
  for (let y = 11; y <= 35; y++) {
    const w = hw(y); lay(24 - w, y, w * 2, 1, 3); lit(24 + w - 3, y, 2, 1, 4); lit(24 + w - 1, y, 1, 1, 5);
    if (y > 19) lit(24 - w, y, 1, 1, 4);
    if (y > 28) { lit(24 + w - 4, y, 2, 1, 4); lit(24 + w - 2, y, 2, 1, 5); }                       // the jaw turns under, away from the light
  }
  lit(17, 15, 5, 3, 2); lit(18, 15, 2, 1, 1); lit(19, 12, 3, 2, 2);                                 // light on the brow, and on the crown where it is bare
  if (!F) {
    // Light down the near temple, across the cheek and the slope of the far one.
    for (let y = 15; y <= 28; y++) {
      const w = hw(y), edge = 24 + w;
      lit(edge - (y < 20 ? 4 : 5), y, 3, 1, 4); lit(edge - 2, y, 1, 1, 5);
      if (y < 20) lit(25 - w, y, y < 18 ? 4 : 2, 1, 2);
    }
    lit(18, 18, 5, 1, 2); lit(18, 16, 3, 1, 1); lit(22, 20, 2, 2, 2);
    lit(16, 25, 1, 2, 2); lit(17, 26, 4, high ? 2 : 1, 2); lit(16, 27, 2, 1, 1);
    lit(28, 26, 4, 1, 3); lit(27, 27, 3, 1, 3);
    lit(29, 28, 3, 1, 5); lit(28, 29, 3, 2, 4); lit(27, 31, 2, 1, 4);
    if (high) { lit(15, 28, 4, 1, 4); lit(16, 29, 4, 1, 4); lit(28, 29, 4, 1, 5); }
    for (let y = 29; y <= 35; y++) {
      const w = hw(y);
      lit(23 + w, y, 1, 1, 6); lit(24 - w, y, 1, 1, y < 32 ? 4 : 5);
    }
  }
  lit(16, 22, 6, 1, 4); lit(26, 22, 4, 1, 4); lit(30, 22, 2, 1, 5); lit(21, 23, 1, 2, 4); lit(26, 23, 1, 2, 4);      // the sockets of the eyes, under the ridge of the brow
  lit(17, 25, 4, 1, 4); lit(27, 25, 3, 1, 4);
  lit(16, 26, 3, 2, 2); lit(17, 26, 1, 1, 1); lit(28, 26, 2, 1, 2);                                 // light on the cheekbones
  if (jaw === 2) { lit(16, 29, 1, 1, 4); lit(17, 30, 1, 2, 4); lit(18, 32, 1, 1, 4); lit(30, 29, 1, 2, 5); lit(29, 31, 1, 2, 5); }      // a lean face is hollow under them
  else if (jaw === 1) { lit(17, 30, 1, 1, 4); lit(18, 31, 1, 1, 4); }
  else { lit(16, 30, 2, 2, 2); }                                                                    // and a square one has the muscle of the jaw standing out
  // nose
  const nose = say('nose', seed % 4);
  lit(23, 22, 1, 6, 2); lit(23, 24, 1, 3, 1); lit(25, 24, 1, 5, 4); lit(22, 28, 4, 1, 3); lit(23, 28, 1, 1, 2); lit(25, 28, 1, 1, 4);
  lit(22, 29, 1, 1, 6); lit(23, 29, 2, 1, 4); lit(25, 29, 1, 1, 6); lit(24, 30, 1, 1, 4);
  if (nose === 0) { lit(21, 28, 1, 1, 3); lit(26, 28, 1, 1, 4); lit(21, 29, 1, 1, 5); lit(26, 29, 1, 1, 5); }      // broad
  if (nose === 1) { lit(23, 24, 1, 2, 3); lit(24, 24, 1, 2, 1); lit(25, 24, 1, 2, 5); }                           // broken once
  if (nose === 3) { lit(22, 28, 1, 1, 4); lit(24, 27, 1, 1, 2); }                                                 // thin and high
  lit(21, 34, 6, 1, 4); if (jaw < 2) lit(22, 35, 3, 1, 2); else lit(23, 35, 1, 1, 2);                             // the shade under the lip, and the light on the chin
  if (!F) {
    // One edge of the bridge catches the light. The other casts its shade across the cheek.
    lit(24, 22, 2, 2, 4); lit(25, 26, 1, 2, 5); lit(26, 27, 1, 2, 4);
    lit(22, 27, 2, 1, 1); lit(23, 28, 2, 1, 2); lit(25, 28, 1, 1, 5);
    if (!nose) { lit(21, 28, 2, 1, 2); lit(22, 26, 1, 1, 2); lit(26, 28, 1, 1, 5); lit(27, 29, 1, 1, 4); }
    if (nose === 1) { lit(24, 26, 1, 1, 2); lit(25, 25, 2, 1, 5); lit(22, 28, 1, 1, 2); }
    if (nose === 3) { lit(22, 27, 1, 1, 3); lit(24, 24, 1, 4, 4); lit(23, 28, 1, 1, 1); lit(22, 29, 1, 1, 4); }
    lit(22, 30, 1, 1, 2); lit(25, 30, 1, 1, 5); lit(20, 34, 1, 1, 2);
    lit(22, 35, 2, 1, 1); lit(25, 35, 2, 1, 4);
    if (seasoned) { lit(20, 30, 1, 2, 4); lit(19, 32, 1, 2, 4); lit(27, 30, 1, 2, 5); lit(28, 32, 1, 2, 5); }
  }
  flesh();
  R(13, 23, 2, 4, 'rgba(190,60,40,.16)'); R(33, 23, 2, 4, 'rgba(150,40,30,.14)'); R(16, 27, 3, 2, 'rgba(200,70,50,.1)'); R(29, 27, 3, 2, 'rgba(200,70,50,.1)'); R(22, 27, 4, 2, 'rgba(200,70,50,.08)');      // the blood under the skin: ears, cheeks, the end of the nose

  const lip = mixHex(shade(skin, 0.56), '#7a1e1a', 0.3), lipL = mixHex(skin, '#b8483a', 0.3);
  const proud = mood === 'proud', low = mood === 'low', angry = mood === 'angry', weary = mood === 'weary';
  // The townsfolk keep their own expressions. A fighter's mouth is painted after his beard.
  if (F) {
    if (proud) { R(20, 32, 8, 1, lip); R(19, 31, 1, 1, lip); R(28, 31, 1, 1, lip); R(22, 33, 4, 1, lipL); }
    else if (low) { R(20, 32, 8, 1, lip); R(19, 33, 1, 1, lip); R(28, 33, 1, 1, lip); R(22, 33, 4, 1, lipL); }
    else if (angry) { R(20, 32, 8, 1, lip); R(20, 33, 1, 1, lip); R(27, 33, 1, 1, lip); R(21, 31, 6, 1, skinD); }
    else if (hurt) { R(20, 31, 8, 3, lip); R(21, 32, 6, 1, '#efe6d2'); R(23, 32, 1, 1, lip); R(25, 32, 1, 1, lip); }
    else if (weary) { R(21, 32, 6, 1, lip); R(22, 33, 4, 1, shade(skin, 0.45)); }
    else if (say('mouth', (seed >> 1) % 2)) { R(21, 32, 6, 1, lip); R(22, 33, 4, 1, lipL); }           // a small mouth, or a wide one
    else { R(20, 32, 8, 1, lip); R(22, 33, 4, 1, lipL); }
  }

  // eyes and brows
  // (the colour of his eyes, with the dark of them in it: two dots of the one colour, so that both eyes are still alike where a portrait is shown small and a column of it is left out)
  const iris = mixHex(['#3a2412', '#241408', '#3f6a8a', '#4a6a3a', '#5a3a1a', '#8fa0a8'][say('eyes', Math.floor(seed / 5) % 5)], ink, 0.25);      // (the last and palest of them no fighter has)
  const lid = mixHex(shade(skin, 0.4), ink, 0.3), white = mixHex('#f2ead8', skin, 0.22), whiteD = mixHex('#f2ead8', skin, 0.42), brow = mixHex(fair ? hairD : shade(hair, 0.6), ink, 0.25);
  const eye = (x, far) => {
    const wh = far ? whiteD : white, corner = far ? x + 4 : x - 1;
    if (hurt && far) {
      // The swollen lid closes in a crooked line. Keep the white of the other eye.
      const bruise = mixHex(skinDD, '#622944', 0.53), rim = mixHex(skinD, '#a4535b', 0.42);
      R(27, 22, 4, 5, rim); R(26, 23, 6, 3, bruise); R(27, 26, 3, 1, bruise);
      R(27, 23, 3, 1, rim); R(26, 24, 4, 1, ink); R(30, 23, 2, 1, lid); R(28, 25, 3, 1, rim);
      return;
    }
    if (weary) {
      // Heavy lids and a pocket of cool shade under each eye.
      const hollow = mixHex(skinDD, '#493543', 0.34);
      R(x, 22, 4, 2, skinD); R(x, 23, 3, 1, far ? skinDD : skin); R(x, 24, 4, 1, lid);
      R(x, 25, 4, 1, mixHex(wh, skin, 0.4)); R(x + 1, 25, 2, 1, iris);
      R(corner, 25, 1, 1, skinDD); R(x, 26, 4, 1, hollow); R(x + 1, 27, 3, 1, hollow);
      return;
    }
    const y = low ? 25 : 24;
    R(x, y - 1, 4, 1, lid); R(x, y, 4, 1, wh); R(x + 1, y, 2, 1, iris);
    R(corner, y, 1, 1, far ? skinDD : skinD);
    if (F) return;
    if (low) {
      // The outer corners droop as he looks down.
      R(x, 23, 4, 1, far ? skinDD : skinD); R(corner, 25, 1, 1, lid);
      R(x, 26, 4, 1, skinDD); R(x + 1, 22, 2, 1, skinD);
    } else if (proud) {
      // A lifted cheek and a glint at the corner of the eye under the raised brow.
      R(x, 22, 4, 1, far ? skin : SK[2]); R(x, 24, 1, 1, far ? white : '#fff5db');
      R(x, 25, 4, 1, far ? skin : SK[2]); R(corner, 23, 1, 1, lid);
      R(x, 26, 3, 1, far ? SK[2] : SK[1]); R(corner, 26, 1, 1, skinD);
    } else if (angry) {
      R(x, 22, 4, 1, skinDD); R(far ? x : x + 3, 24, 1, 1, lid);
      R(x, 25, 4, 1, skinDD); R(corner, 23, 1, 1, lid);
    } else if (hurt) {
      R(x, 22, 3, 1, skinDD); R(x, 25, 4, 1, skinDD); R(x + 3, 24, 1, 1, lid);
    } else {
      R(corner, 23, 1, 1, skinDD); R(x, 22, 4, 1, far ? skinDD : skinD);
      R(x + 1, 25, 3, 1, far ? skinDD : skinD);
      if (seed % 4 < 2) R(far ? x + 3 : x, 24, 1, 1, mixHex(wh, skinD, 0.5));
      if (high) R(corner, 24, 1, 1, lid);
      else R(x + 1, 22, 2, 1, far ? skinD : skin);
    }
  };
  eye(17, false); eye(27, true);
  // The inner ends of the brows stay below a helmet brim, where a frown can be read even in a list.
  if (angry) {
    M2(16, 20, 3, 1, brow); M2(18, 21, 4, 1, brow); M2(21, 22, 1, 1, brow); R(23, 21, 2, 1, skinD);
    if (!F) {
      M2(17, 21, 2, 1, brow); M2(19, 22, 3, 1, brow); M2(21, 23, 2, 1, lid);
      M2(22, 20, 1, 2, skinDD); M2(21, 27, 1, 2, skinD);
      M2(16, 27, 4, 2, 'rgba(190,46,20,.23)'); M2(20, 29, 1, 2, skinDD);
    }
  } else if (hurt) {
    R(16, 22, 3, 1, brow); R(18, 21, 3, 1, brow); R(20, 20, 2, 1, brow);
    R(26, 21, 4, 1, brow); R(29, 20, 3, 1, brow); R(26, 22, 2, 1, lid); R(26, 20, 2, 1, skinDD);
    R(20, 27, 1, 2, skinDD); R(21, 28, 1, 1, skinDD);
  } else if (low) {
    M2(16, 22, 2, 1, brow); M2(17, 21, 3, 1, brow); M2(19, 20, 3, 1, brow);
    M2(20, 21, 2, 1, skinDD); M2(21, 19, 1, 1, skinD); M2(16, 23, 1, 1, brow);
  } else if (proud) {
    if (F) { M2(16, 20, 6, 1, brow); M2(16, 21, 1, 1, brow); }
    else {
      M2(16, 21, 2, 1, brow); M2(17, 20, 5, 1, brow); R(26, 21, 3, 1, brow);
      M2(17, 27, 3, 1, 'rgba(218,92,47,.18)'); M2(19, 29, 1, 2, skinD);
    }
  } else if (weary) {
    M2(16, 21, 2, 1, brow); M2(17, 22, 5, 1, brow); M2(19, 21, 3, 1, skinDD);
    R(20, 18, 7, 1, skinD); R(18, 19, 3, 1, skinD);
  } else if (say('brow', (seed >> 2) % 3) === 0) { M2(16, 21, 6, 1, brow); M2(18, 20, 4, 1, brow); }  // a heavy brow
  else if (say('brow', (seed >> 2) % 3) === 1) M2(16, 20, 6, 1, brow);                               // one set high
  else if (!F) { M2(16, 21, 2, 1, brow); M2(17, 20, 3, 1, brow); M2(19, 21, 3, 1, brow); }
  else M2(16, 21, 6, 1, brow);

  // beard, by the same rule the arena sprite uses: worn full, or kept short along the jaw, or on the lip and the chin only
  const cut = F ? F.beard - 1 : (seed >> 3) % 3;
  if (bearded && !cut) {
    for (let y = 28; y <= 35; y++) {                          // it comes in along the cheek to the mouth, and is full from there down
      const w = hw(y), n = y === 28 ? 3 : y === 29 ? 5 : w;
      R(24 - w, y, n, 1, hair); R(24 + w - n, y, n, 1, y < 30 ? hairD : hair); if (y > 29) R(24 + w - 5, y, 5, 1, hairD);
      R(24 - w + 1, y, 1, 1, hairL);
    }
    R(25 - hw(35), 36, hw(35) * 2 - 2, 1, hairD);
    for (const [x, y] of [[19, 31], [20, 33], [22, 35], [25, 34], [18, 34], [23, 34]]) R(x, y, 1, 1, hairD);      // the lie of it
    for (const [x, y] of [[18, 32], [21, 34], [19, 30], [20, 30], [22, 31], [17, 30]]) R(x, y, 1, 1, hairL);
    if (F) { R(20, 32, 8, 1, hairD); R(21, 32, 6, 1, hurt ? '#efe6d2' : lip); R(21, 33, 6, 1, skinD); R(22, 33, 4, 1, hurt ? lip : lipL); }
    R(24 - hw(27), 25, 1, 3, hair); R(23 + hw(27), 25, 1, 3, hairD);                                // and it goes up before the ears
  } else if (bearded) {
    if (cut === 1) for (let y = 25; y <= 33; y++) { const w = hw(y), n = y < 29 ? 1 : 2; R(24 - w, y, n, 1, hair); R(24 + w - n, y, n, 1, hairD); }      // a strap of it along the jaw, from the ears down
    const c4 = cut === 1 ? hw(34) : Math.min(4, hw(34)), c5 = cut === 1 ? hw(35) : Math.min(3, hw(35));
    R(24 - c4, 34, c4 * 2, 1, hair); R(25, 34, c4 - 1, 1, hairD); R(24 - c5, 35, c5 * 2, 1, hair); R(24, 35, c5, 1, hairD); R(25 - c5, 36, c5 * 2 - 2, 1, hairD); R(25 - c4, 34, 1, 1, hairL);      // the chin
    R(20, 30, 8, 1, hair); R(25, 30, 3, 1, hairD); R(21, 30, 2, 1, hairL); R(23, 30, 2, 1, skinD);      // the lip, parted under the nose
    R(19, 31, 3, 1, hair); R(26, 31, 3, 1, hairD); R(19, 32, 1, 2, hair); R(28, 32, 1, 2, hairD); R(20, 33, 1, 1, hair); R(27, 33, 1, 1, hairD);      // and round the mouth to the chin
  } else if (F ? F.beard === 4 : seed % 5 === 2) {
    // a day's stubble: a shade over the jaw and the lip, kept clear of the mouth, and a darker dot where it falls
    for (let y = 29; y <= 35; y++) {
      const w = hw(y), open = y >= 31 && y <= 33;
      ctx.globalAlpha = 0.13; if (open) { R(24 - w, y, w - 4, 1, hairD); R(28, y, w - 4, 1, hairD); } else R(24 - w, y, w * 2, 1, hairD);
      ctx.globalAlpha = 0.24; for (let x = 24 - w; x < 24 + w; x++) if (!(open && x > 19 && x < 28) && wildHash(x, y, seed) > 0.6) R(x, y, 1, 1, hairD);
    }
    ctx.globalAlpha = 1;
  }

  if (!F && bearded) {
    // Short locks turning under the chin, streaked with grey on an old hand.
    const streak = seasoned ? '#c4bba7' : hairL;
    R(22, 34, 1, 2, streak); R(24, 34, 1, 1, hairD); R(26, 34, 1, 1, hair);
    if (cut !== 2) for (let y = 29; y < 34; y += 2) {
      R(25 - hw(y), y, 1, 1, streak); R(22 + hw(y), y, 1, 1, seasoned ? '#968779' : hair);
    }
    if (!cut) { R(20, 31, 2, 1, hairL); R(23, 30, 2, 1, hairD); R(26, 31, 2, 1, hair); }
  }

  // ---- where he comes from, and how long he has been at this ----
  if (veteran) {                                 // the years: lines across the brow, and at the corners of the eyes
    R(19, 17, 10, 1, skinD); R(21, 19, 6, 1, skinD); R(15, 25, 1, 1, skinDD); R(32, 25, 1, 1, skinDD); R(16, 26, 1, 1, skinDD); R(31, 26, 1, 1, skinDD);
    M2(17, 26, 4, 1, skinD);
  }
  if (F ? F.nick : seed % 7 === 0) { R(29, 18, 1, 2, scarC); R(29, 20, 1, 2, scarL); R(30, 22, 1, 1, scarC); }      // an old scar through one brow, which the arena shows on him too
  if (F ? F.mole : seed % 11 === 0) R(seed % 2 ? 29 : 18, 30, 1, 1, shade(skin, 0.5));            // a mole
  if (F && F.freckled && F.feature !== 'copper') for (let i = 0; i < 6; i++) R(17 + (i * 5) % 14, 26 + (i * 3) % 4, 1, 1, shade(skin, 0.82));
  if (!F && seed % 13 < 2 && origin !== 'Numidia') {
    // Each cheek has its own scattering of freckles, clear of the eyes and beard.
    const freckle = mixHex(skinDD, '#873c1d', 0.35);
    for (const x of [17, 19, 21, 27, 29, 31]) R(x, wildHash(x, seed, 4) < 0.5 ? 26 : 27, 1, 1, freckle);
    if (seed % 2) R(20, 28, 1, 1, skinDD); else R(28, 28, 1, 1, skinDD);
  }
  if (origin === 'Thrace') {                     // tattooed, as his people are: a mark on the brow and a line of dots down the cheek
    const tat = '#3f5a7a';
    R(23, 16, 2, 1, tat); R(24, 15, 1, 3, tat); R(17, 27, 1, 1, tat); R(18, 29, 1, 1, tat); R(17, 31, 1, 1, tat); R(30, 27, 1, 1, tat); R(29, 29, 1, 1, tat);
  } else if (origin === 'Gaul') {                // a long moustache, and a torc of twisted gold
    if (!bearded) { R(20, 31, 8, 1, hair); R(19, 32, 2, 3, hair); R(27, 32, 2, 3, hairD); R(21, 31, 3, 1, hairL); R(19, 35, 1, 1, hairD); R(28, 35, 1, 1, hairD); }
    R(19, 39, 10, 1, '#e8b545'); R(18, 38, 1, 1, '#e8b545'); R(29, 38, 1, 1, '#b6832c'); R(21, 39, 1, 1, '#fff0b0'); R(22, 40, 1, 1, '#b6832c'); R(25, 40, 1, 1, '#b6832c'); R(26, 39, 3, 1, '#b6832c');
  } else if (origin === 'Germania') {            // his beard in a plait, or his hair in one down the side of his face
    if (bearded) { R(23, 37, 2, 5, hair); R(23, 38, 2, 1, hairD); R(23, 40, 2, 1, hairD); R(23, 42, 2, 1, '#8a2a20'); }
    else { R(14, 20, 2, 15, hair); R(14, 20, 1, 15, hairL); R(14, 23, 2, 1, hairD); R(14, 27, 2, 1, hairD); R(14, 31, 2, 1, hairD); R(14, 35, 2, 1, '#8a2a20'); }
  } else if (origin === 'Numidia') {             // a ring of gold in his ear
    R(13, 27, 1, 2, '#e8b545'); R(14, 28, 1, 1, '#fff0b0'); R(34, 27, 1, 2, '#b6832c');
  } else if (origin === 'Hispania') {            // long at the sides, and a bronze charm at his throat
    if (style !== 1) { R(15, 21, 1, 7, hair); R(32, 21, 1, 7, hairD); } R(22, 42, 4, 1, leather); R(23, 43, 2, 2, '#c8913c'); R(23, 43, 1, 1, '#e8b860');
  } else if (origin === 'Greece' && !bearded) {  // clean-shaven, with a cleft in his chin
    R(24, 34, 1, 2, skinD);
  } else if (origin === 'Britannia') {           // painted with woad: three strokes across each cheek
    const woad = '#4a6a9a';
    for (let i = 0; i < 3; i++) { R(16, 26 + i * 2, 3 - (i & 1), 1, woad); R(29 + (i & 1), 26 + i * 2, 3 - (i & 1), 1, shade(woad, 0.82)); }
    R(22, 13, 4, 1, woad);
  } else if (origin === 'Syria') {               // eyes lined with kohl, and a ring in one ear
    const kohl = mixHex(skin, '#241812', 0.6), ky = weary || low ? 26 : 25;      // a lowered gaze takes the kohl with it
    R(17, ky, 3, 1, kohl); if (!hurt) R(28, ky, 3, 1, kohl); R(16, ky - 1, 1, 1, '#241812'); R(31, ky - 1, 1, 1, '#241812'); R(34, 27, 1, 2, '#c9d1d9');
  }

  // Part the beard where his lips are. The bend of the mouth stays inside the cheek pieces.
  if (!F) {
    const full = bearded && !cut, framed = bearded || origin === 'Gaul';
    const line = mixHex(lip, ink, 0.48), lower = mixHex(lipL, SK[1], 0.38), tooth = mixHex('#fff1cf', skin, 0.18);
    if (full) { R(20, 32, 8, 1, hairD); R(21, 33, 6, 1, skinD); }
    if (proud) {
      // One corner just higher than the other, still visible under a moustache.
      R(20, 31, 2, 1, line); R(26, 31, 2, 1, line); R(27, 30, 1, 1, line);
      R(21, 32, 6, 1, line); R(22, 31, 4, 1, mixHex(tooth, lipL, 0.31)); R(22, 33, 4, 1, lower);
    } else if (low) {
      R(21, 31, 6, 1, line); M2(20, 32, 2, 1, line); M2(20, 33, 1, 1, line);
      R(22, 32, 4, 1, lipL); R(22, 33, 4, 1, skinDD);
    } else if (weary) {
      R(21, 32, 6, 1, line); R(22, 33, 4, 1, line); R(22, 31, 4, 1, lip);
      R(21, 33, 1, 1, lipL); R(26, 33, 1, 1, lipL);
    } else if (angry) {
      // Teeth just showing between pressed lips.
      R(20, 31, 8, 2, line); R(21, 32, 6, 1, tooth); M2(20, 33, 1, 1, line);
      R(22, 33, 4, 1, lip); R(24, 32, 1, 1, mixHex(skin, tooth, 0.48));
    } else if (hurt) {
      // His mouth is pulled up on the side that took the blow.
      R(20, 32, 2, 2, line); R(21, 31, 7, 2, line); R(24, 30, 3, 1, line);
      R(22, 32, 2, 1, tooth); R(24, 31, 3, 1, tooth); R(23, 33, 3, 1, lipL);
    } else {
      const x = framed || (seed >> 1) % 2 ? 21 : 20;
      R(x, 32, 48 - x * 2, 1, line); R(22, 33, 4, 1, lipL);
      if (!framed && wildHash(seed, 1, 6) > 0.33) { M2(21, 31, 2, 1, skinD); R(22, 33, 2, 1, lower); }
      else M2(x - 1, 32, 1, 1, skinDD);
    }
  }

  bustScars(R, scars, SK, hurt, true, hw);

  // The hair at the nape and temples still shows under a helmet.
  if (mHead) {
    if (style !== 1) {
      R(11, 21, 1, 3, hair); R(36, 21, 1, 3, hairD);
      if (style === 2) { R(11, 23, 1, 6, hairL); R(36, 23, 1, 6, hairD); }
    }
    bustHelm(R, g.cls, mHead, team, teamD, teamL, helmRelic(g));
  } else {
    const curly = style !== 1 && (F ? !!F.curly : origin === 'Numidia' || origin === 'Greece' || seed % 7 === 3), back = style !== 1 && (F ? !!F.back : veteran && seed % 4 === 0);
    if (F && F.bald) {                                         // bare on the crown, with what is left of it standing out over his ears
      R(13, 17, 3, 5, hair); R(13, 17, 1, 4, hairL); R(15, 16, 1, 1, hair); R(14, 22, 1, 1, hairD); R(32, 17, 3, 5, hairD); R(32, 16, 1, 1, hairD); R(34, 18, 1, 3, mixHex(hairD, '#0c0806', 0.3));
    } else if (!F && style === 1) {
      // The shadow of a close shave follows his skull all the way to the ears.
      ctx.globalAlpha = 0.42;
      for (let y = 11; y <= 20; y++) {
        const w = hw(y);
        if (y < (seasoned ? 14 : 15)) {
          R(24 - w, y, 2 * w, 1, hair); R(24 + w - 3, y, 3, 1, ink);
          if (y === 13) R(26 - w, y, 3, 1, SK[1]);
        } else M2(24 - w, y, y < 17 ? 2 : 1, 1, hairD);
      }
      for (let x = 18; x <= 29; x += 2) R(x, seasoned ? 14 : 15, 1, 1, hair);
      ctx.globalAlpha = 1;
    } else if (style === 1) {                                  // shaved close: the shape of his skull, and the shadow of what would grow there
      ctx.globalAlpha = 0.42;
      R(19, 11, 10, 1, hair); R(17, 12, 14, 1, hair); R(15, 13, 18, 2, hair); for (let x = 15; x < 33; x += 2) R(x + (x > 23 ? 1 : 0), 15, 1, 1, hair);
      R(15, 15, 2, 1, hair); R(31, 15, 2, 1, hair); R(15, 16, 1, 5, hair); R(32, 16, 1, 5, hair);
      ctx.globalAlpha = 0.3; R(26, 11, 3, 1, ink); R(27, 12, 4, 1, ink); R(28, 13, 5, 2, ink);
      ctx.globalAlpha = 1;
    } else {
      // The hair of his head: a cap of it rounded over the skull, the light on it from the left, and the line it
      // makes on his brow one of four (level, parted to one side, down to a point in the middle, or in tufts).
      const line = back ? 4 : style === 2 && fall ? 2 : say('line', (seed >> 1) % 4);         // (hair that is pushed or drawn back leaves the point of it on the brow)
      R(20, 8, 8, 1, hairD); R(18, 9, 12, 1, hair); R(16, 10, 16, 1, hair); R(15, 11, 18, 1, hair); R(14, 12, 20, 3, hair);
      R(27, 9, 3, 1, hairD); R(27, 10, 5, 1, hairD); R(28, 11, 5, 4, hairD); R(31, 12, 3, 3, mixHex(hairD, '#0c0806', 0.3));
      M2(14, 15, 2, 5, hair); R(32, 15, 2, 5, hairD); R(14, 20, 1, 1, hair); R(33, 20, 1, 1, hairD);                    // down before the ears
      if (line === 0) { R(16, 15, 16, 1, hair); R(26, 15, 6, 1, hairD); for (const x of [19, 24, 28]) R(x, 15, 1, 1, SK[4]); for (const x of [17, 22, 30]) R(x, 16, 1, 1, x > 26 ? hairD : hair); }      // (combed forward in locks)
      else if (line === 1) { R(16, 15, 9, 1, hair); R(16, 16, 5, 1, hair); R(29, 15, 3, 1, hairD); }
      else if (line === 2) { R(16, 15, 3, 1, hair); R(21, 15, 6, 1, hair); R(23, 16, 2, 1, hair); R(25, 15, 2, 1, hairD); R(29, 15, 3, 1, hairD); }
      else if (line === 3) { R(16, 15, 4, 1, hair); R(22, 15, 3, 1, hair); R(28, 15, 4, 1, hairD); }
      else { R(18, 12, 12, 3, SK[3]); R(18, 12, 6, 2, SK[2]); R(19, 11, 10, 1, SK[3]); R(26, 12, 4, 3, SK[4]); R(19, 12, 3, 1, SK[1]); }      // gone back from the brow, with the years
      if (!F && !curly && !back) {
        // The light follows his part. A close crop breaks it up into short tufts.
        const gleam = mixHex(hairL, '#ffda90', fair ? 0.44 : 0.2);
        R(16, 12, 3, 1, hairL); R(15, 13, 2, 2, hairL); R(27, 11, 1, 2, hairD);
        R(28, 12, 2, 1, hair); R(30, 13, 1, 2, hair);
        if (line === 1) {
          R(20, 9, 5, 1, hairL); R(18, 10, 4, 1, hairL); R(17, 11, 3, 1, gleam);
          R(25, 10, 2, 1, hairD); R(23, 11, 3, 1, hairD); R(20, 12, 4, 1, hairD);
          R(22, 13, 4, 1, hairL); R(21, 14, 3, 1, hairD); R(17, 15, 3, 1, hairL);
        } else if (line === 2 || style === 2) {
          R(18, 10, 5, 1, hairL); R(17, 11, 2, 1, gleam); R(16, 12, 1, 1, gleam);
          R(20, 12, 3, 1, hairL); R(19, 13, 1, 1, hairD); R(22, 14, 1, 1, hairD);
          R(24, 9, 1, 4, hairD); R(25, 10, 2, 1, hairL); R(26, 12, 1, 2, hairD);
        } else for (let x = 17; x <= 27; x += 3) {
          const y = 10 + (wildHash(x, seed, 6) < 0.5 ? 0 : 1);
          R(x, y, 2, 1, x < 21 ? gleam : hairL); R(x - 1, y + 1, 1, 2, hairL); R(x + 1, y + 2, 1, 2, hairD);
          if (line === 3) R(x + 1, y - 2, 2, 1, hair);
        }
        if (style === 2 && !fall) { R(13, 17, 1, 5, hair); R(15, 21, 1, 6, hairD); R(33, 16, 1, 8, hair); }
      } else {
        R(18, 10, 5, 1, hairL); R(16, 12, 3, 1, hairL); R(17, 11, 2, 1, hairL); R(21, 9, 3, 1, hairL); R(15, 14, 2, 1, hairL);
        if (line !== 4) { R(21, 12, 3, 1, hairL); R(24, 11, 1, 3, hairD); R(21, 13, 1, 2, hairD); R(19, 13, 1, 1, hairD); }
      }
      if (style === 2 && !fall) { R(14, 14, 2, 17, hair); R(14, 16, 1, 13, hairL); R(32, 14, 2, 17, hairD); if (line !== 4) { R(23, 9, 2, 5, hairD); R(22, 10, 1, 3, hairL); } }      // long: it hangs down past the face either side, parted in the middle
      if (style === 2 && fall === 2) { R(22, 4, 5, 4, hair); R(21, 5, 1, 2, hair); R(22, 4, 2, 2, hairL); R(25, 5, 2, 3, hairD); R(22, 7, 5, 1, leather); R(15, 21, 1, 8, hair); R(32, 21, 1, 8, hairD); }      // or it is drawn up into a knot on his crown, and what is too short for the knot hangs before his ears
      if (curly) {                                             // tight curls
        for (let y = 8; y <= 14; y++) for (let x = y < 9 ? 20 : y < 10 ? 18 : y < 11 ? 16 : 14; x < 48 - (y < 9 ? 21 : y < 10 ? 19 : y < 11 ? 17 : 15); x++) {      // one here and one there, never in rows
          if ((x + y * 2) % 4 || wildHash(x, y, seed + 40) > 0.82 || (line === 4 && y > 10 && x > 17 && x < 30)) continue;
          R(x, y, 1, 1, x > 26 ? hair : hairL); R(x + 1, y + 1, 1, 1, x > 26 ? mixHex(hairD, '#0c0806', 0.3) : hairD);
        }
        R(13, 13, 1, 2, hair); R(34, 13, 1, 2, hairD); R(19, 7, 2, 1, hair); R(23, 7, 3, 1, hair); R(28, 8, 2, 1, hairD); R(16, 9, 1, 1, hair);
      }
      if (F && F.woman) {                                      // a woman's: parted in the middle, and drawn down over her ears and back, or up tight into the knot of it
        R(23, 9, 2, 6, hairD); R(22, 10, 1, 4, hairL);
        if (style === 2 && fall === 2) { R(14, 15, 2, 8, hair); R(14, 16, 1, 5, hairL); R(32, 15, 2, 8, hairD); R(33, 16, 1, 6, mixHex(hairD, '#0c0806', 0.3)); }
        else { R(13, 15, 3, 13, hair); R(13, 16, 1, 10, hairL); R(15, 19, 1, 9, hairD); R(32, 15, 3, 13, hairD); R(34, 17, 1, 10, mixHex(hairD, '#0c0806', 0.3)); }
        R(16, 15, 3, 1, hair); R(16, 16, 2, 1, hair); R(29, 15, 3, 1, hairD); R(30, 16, 2, 1, hairD);
      }
    }
    if (veteran && style !== 1) for (const [x, y] of [[14, 15], [15, 17], [14, 18], [15, 14], [16, 12], [14, 20]]) { R(x, y, 1, 1, '#c4c0b6'); R(47 - x, y + (x & 1), 1, 1, '#8f8b82'); }      // grey coming in at the temples, a hair at a time
    if (seasoned && style !== 1) { R(14, 15, 1, 5, '#c4c0b6'); R(15, 13, 2, 1, '#a8a091'); R(32, 16, 1, 4, '#8f8b82'); }
    if ((F ? F.fillet : origin === 'Greece') && style !== 1) { R(14, 12, 20, 1, '#f1ead8'); R(27, 12, 7, 1, '#cfc8b4'); R(14, 13, 20, 1, 'rgba(0,0,0,.18)'); }      // a white fillet round the hair
    if (g.cls === 'retiarius') {
      // The net fighter ties his hair clear of the cast.
      R(14, 14, 20, 2, teamD); R(14, 13, 4, 2, team); R(17, 14, 11, 1, team); R(29, 13, 5, 1, teamD);
      R(15, 13, 3, 1, teamL); R(18, 14, 4, 1, teamL); R(30, 13, 2, 1, team);
      R(12, 14, 3, 3, teamD); R(12, 14, 2, 2, team); R(12, 14, 1, 1, teamL);
      R(11, 16, 2, 4, teamD); R(11, 16, 1, 3, team); R(10, 19, 2, 3, teamD); R(10, 22, 1, 2, teamD);
    }
    if (g.traits.includes('laureate')) {                       // the tournament's laurel
      const leaf = '#5a9a3a', leafL = '#8fc35a';
      for (let i = 0; i < 5; i++) { R(14 + i * 2, 13 - (i >> 1), 2, 2, i % 2 ? leaf : leafL); R(32 - i * 2, 13 - (i >> 1), 2, 2, i % 2 ? '#467a2c' : leaf); }
      R(23, 10, 2, 1, '#e8b545');
    }
    if (hurt) {
      // A second turn of linen crosses the first. Its loose end hangs beside the bruised eye.
      for (let x = 14; x < 34; x++) {
        const y = 13 + ((x - 14) >> 3);
        R(x, y, 1, 3, x < 22 ? '#f3ead4' : x < 30 ? '#ded2bb' : '#c6b99c');
        R(x, y + 3, 1, 1, 'rgba(44,17,11,.38)');
        R(x, y + (x < 19 ? 2 : x < 25 ? 1 : 0), 1, 1, '#bcae96');
      }
      R(16, 13, 5, 1, '#fff7df'); R(23, 15, 3, 1, '#efe5cd');
      R(26, 15, 4, 1, '#96392b'); R(27, 16, 2, 1, '#78261e'); R(28, 14, 1, 1, '#b2634f');
      R(32, 16, 3, 3, '#c8b99d'); R(32, 16, 2, 1, '#f5e9d0'); R(33, 18, 1, 4, '#ded0b7'); R(34, 19, 1, 2, '#998975');
    }
  }
  if (F) folkHead(R, F, { skin, skinD, skinDD, lid }, team);
  if (weary) {
    // Beads of sweat on bare skin, below the rim of a helmet.
    if (!mHead) { R(16, 18, 1, 2, '#c8e8f8'); R(16, 20, 1, 1, '#8fc0e0'); }
    R(31, 27, 1, 2, '#c8e8f8'); R(31, 29, 1, 1, '#7496a8');
  }
  bustRank(R, g, alone, team, wx, wy, ww, wh);
}
// Fit the metalwork to the part of the picture being shown. A narrow crop
// keeps the school colours at the top and a sprig of the victor's wreath at the foot.
function bustRank(R, g, alone, team, wx, wy, ww, wh) {
  if (alone || ww < 12 || wh < 14) return;
  const rk = clamp(g.rank || 0, 0, 6), wide = wx <= 1, small = ww < 26;
  const metal = ['#81573d', '#b98a34', '#c9d1d9', '#e8b545', '#e8b545', '#ffd678', '#ffe29a'][rk];
  const light = mixHex(metal, '#fff8d4', rk ? 0.56 : 0.25), shadeC = mixHex(metal, '#311712', 0.61);
  const n = (small ? 3 : wide ? 6 : 4) + (rk >= 3 ? 1 : 0) + (rk >= 5 && !small ? 2 : 0);
  const right = wx + ww, bottom = wy + wh;
  // Count inwards from each corner. A dot on his brow or his lip must never become a leaf.
  for (let side = 0; side < 2; side++) {
    const lay = (x, y, w, h, c) => R(side ? right - x - w : wx + x, wy + y, w, h, c);
    const foot = (x, y, w, h, c) => lay(x, wh - y - h, w, h, c);
    for (const put of [lay, foot]) {
      put(0, 0, n + 1, 2, '#2d1b16'); put(0, 1, 2, n, '#2d1b16');
      put(1, 1, n - 1, 1, shadeC); put(1, 1, 1, n - 1, shadeC);
      if (rk === 2) { put(2, 2, 1, 1, shadeC); put(1, 1, 1, 1, light); }
      if (rk >= 3) {
        put(1, 1, 2, 2, shadeC); put(1, 1, 1, 1, light);
        if (!small) { put(1, 2, 1, 1, metal); put(2, 1, 1, 1, metal); }
      }
    }
    // Even in a list the colour belongs to the school, independently of the metal of the frame.
    if (!wide) {
      lay(0, 3, 2, small ? 3 : 4, '#291a16');
      lay(0, 3, 2, small ? 2 : 3, team);
      lay(1, 3, 1, small ? 1 : 2, shade(team, 1.4));
    }
    if (rk >= 4) {
      // Green laurel for the champion, gold on red for Invictus and ivory on purple for a legend.
      const enamel = rk === 4 ? '#38603b' : rk === 5 ? '#a32c21' : '#743a94';
      const leaf = rk === 4 ? '#99c45c' : rk === 5 ? '#ffd564' : '#fff1be';
      const stem = rk === 4 ? '#60853a' : rk === 5 ? '#d58632' : '#cf9948';
      const count = small ? 1 : wide ? 4 : 2;
      foot(1, 1, small ? 3 : 4, 2, enamel); foot(1, 2, 2, small ? 1 : 3, enamel);
      for (let i = 0; i < count; i++) {
        const x = 2 + 2 * i, y = 2 + i;
        if (!small) {
          foot(x, y - 1, 3, 2, '#432a1d'); foot(x + 1, y, 1, 3, '#432a1d');
          foot(x, y + 1, 1, 2, leaf); foot(x + 1, y - 1, 2, 1, stem);
        }
        foot(x, y, 2, 1, stem); foot(x + 1, y + 1, 1, 1, leaf);
      }
      if (rk >= 5) {
        lay(1, 1, small ? 2 : 3, 2, enamel); lay(1, 1, 1, 1, light);
        if (!small) {
          lay(2, 3, 2, 1, enamel); lay(3, 2, 1, 1, metal);
          lay(4, 1, 2, 1, enamel); lay(4, 2, 1, 1, metal);
        }
      }
      if (rk === 6) {
        lay(n, 0, 1, 1, light); lay(n + 1, 0, 1, 1, enamel);
        if (!small) {
          lay(n + 1, 1, 1, 1, light); lay(n + 2, 0, 1, 1, light);
          foot(1, 1, 1, 1, light); foot(2, 2, 1, 1, metal);
          if (wide) {
            lay(1, 3, 2, 4, enamel); lay(2, 4, 1, 2, light);
            lay(4, 2, 3, 1, enamel); lay(4, 2, 2, 1, light);
          }
        }
      }
    }
  }
  // The raised edges and the light along the two sides facing the window.
  for (const [x, y, w, h] of [[wx, wy, n, 1], [wx, wy, 1, n], [right - n, wy, n, 1], [right - 1, wy, 1, n], [wx, bottom - 1, n, 1], [wx, bottom - n, 1, n], [right - n, bottom - 1, n, 1], [right - 1, bottom - n, 1, n]]) R(x, y, w, h, metal);
  const glint = small ? 1 : 2;
  R(wx, wy, glint, 1, light); R(wx, wy, 1, glint, light); R(right - glint, wy, glint, 1, light); R(wx, bottom - glint, 1, glint, light);
}

// The part of the bust that a picture of W dots by H shows, where that is not all of it: about his head, which is in
// the middle of the picture from side to side and has his eyes on its row 23. So a picture some 34 dots by 40 is his
// head and neck with his neck cloth, one of 24 by 28 his face with his hair, and the smallest of all his face alone,
// set a dot lower so that it still has the whole of his mouth. (g: whose face it is. A beast's eyes are where a man's
// are, but its muzzle goes lower than his chin, the boar's to its snout and its tusks: its window is let down until
// a dot below its open mouth (chin) is in it, though never past its brow. The same window shows it at rest
// and with its teeth bared, so its eyes stay put as its jaws open.)
const BEAST_FRAME = {
  wolf: { brow: 17, chin: 40 }, lion: { brow: 17, chin: 39 }, bear: { brow: 17, chin: 36 }, boar: { brow: 19, chin: 43 }
};
function faceWindow(W, H, g) {
  const frame = g && g.beast && BEAST_FRAME[g.cls], top = Math.round((H <= 24 ? 23.5 : 22.5) - H / 2);
  const y = frame ? Math.max(top, Math.min(frame.brow, frame.chin + 2 - H)) : top;
  return { x: clamp(Math.round((48 - W) / 2), 0, Math.max(0, 48 - W)), y: clamp(y, 0, Math.max(0, 56 - H)), w: W, h: H };
}

// Paints a fighter onto any portrait canvas: a man's bust, or a beast's head. (Nothing, of a man with no look of his own.)
// The canvas is fitted to its place on the page first, and what it shows goes by the room it has there. A place that
// gives the whole bust a pixel and a half of the page to the dot or more (72 by 84, 96 by 112, 192 by 224) has all of
// it. A smaller one has as much of it about his head as it has room for at a whole number of the page's pixels to
// the dot: in a list his head, a pixel to the dot, where the bust was once squeezed whole into 34 pixels and lost
// every third column of its dots.
function drawPortrait(canvas, g, team, col, colD) {
  if (!g.beast && !g.look) return;
  const at = dotPlace(canvas), all = !at || at[0] >= 70, n = all ? 0 : Math.max(1, Math.ceil(at[0] / 48 - 0.05));
  const W = all ? 48 : Math.min(48, Math.round(at[0] / n)), H = all ? 56 : Math.min(56, Math.round(at[1] / n));
  const s = at ? dotFit(canvas, W, H) : Math.max(1, Math.floor(Math.min(canvas.width / 48, canvas.height / 56))), ctx = canvas.getContext('2d');
  const win = W < 48 || H < 56 ? faceWindow(W, H, g) : null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#3a2d26'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (win) ctx.setTransform(s, 0, 0, s, -win.x * s, -win.y * s);
  else ctx.setTransform(s, 0, 0, s, Math.floor((canvas.width - 48 * s) / 2), Math.floor((canvas.height - 56 * s) / 2));
  ctx.imageSmoothingEnabled = false;
  if (win) drawBust(ctx, g, col || TEAM_COL[team || 0], colD, win); else drawBust(ctx, g, col || TEAM_COL[team || 0], colD);
}

// Each thing on the table is drawn from the middle of its foot. A pot and a cup
// take the same light on the left rim and a little of the table on the right.
function eventPiece(ctx, kind, offer) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const ink = '#23141a', dark = '#58291c', red = '#ac2826', gold = '#e7a03a', light = '#fff1ac';
  const brass = ['#75331e', '#b76221', gold, light], clay = ['#67221c', '#a93d1d', '#d96c32', '#ffa963'];
  const blue = ['#16293c', '#24516a', '#528a9a', '#bce3d4'], pale = ['#804f34', '#c68d4a', '#edc77d', '#fff1c2'];
  const band = (y, r, h, p) => {
    const a = Math.ceil(r / 3);
    R(-r, y, 2 * r, h, ink); R(1 - r, y, 2 * r - 2, h, p[0]); R(2 - r, y, 2 * r - a - 2, h, p[1]);
    R(2 - r, y, r, h, p[2]); R(2 - r + Math.floor(r / 4), y, Math.max(1, a - 1), h, p[3]);
  };
  const flame = (x, y) => {
    const glow = ctx.createRadialGradient(x, y - 6, 1, x, y - 6, 19);
    glow.addColorStop(0, 'rgba(255,184,44,.62)'); glow.addColorStop(1, 'rgba(255,103,12,0)');
    R(x - 19, y - 25, 38, 38, glow);
    for (let i = 0; i < 13; i++) {
      const u = x + (i > 7 ? 1 - Math.floor((i - 7) / 2) : 0), w = i < 2 ? 2 : i < 6 ? 3 : Math.floor((13 - i) / 3);
      R(u - w, y - i, w * 2 + 1, 1, i < 9 ? '#fb6120' : '#ffc140');
      if (w) R(u - w + 1, y - i, 2 * w - 1, 1, '#ffcf3c');
      if (i < 6) R(u - 1, y - i, i < 4 ? 3 : 2, 1, '#fff8c2');
    }
  };
  const stone = ['#382937', '#675462', '#a89187', '#f5dabc'];
  switch (kind) {
    case 'rudis':
      band(-11, 3, 11, clay); band(-3, 4, 3, brass); band(-13, 8, 3, brass);
      for (let y = -33; y < -13; y++) band(y, Math.min(4, y + 35), 1, pale);
      R(-3, -25, 6, 2, red); R(3, -25, 7, 2, red); R(8, -24, 3, 12, red); R(9, -22, 1, 7, '#e65727'); break;
    case 'gear': case 'helm': case 'blade': {
      const [slot, rank, cls] = kind === 'gear' && offer ? offer.split(':') : [kind === 'helm' ? 'head' : 'weapon', 3, 'murmillo'];
      R(-13, -3, 26, 4, dark); R(-12, -3, 24, 1, gold);
      if (slot !== 'head') {
        for (const x of [-7, 7]) { R(x, -19, 3, 16, dark); R(x, -18, 1, 15, '#ad6a33'); }
        R(-9, -17, 20, 3, dark); R(-9, -17, 20, 1, gold);
      }
      ctx.save(); ctx.translate(-16, -31); drawItemArt(ctx, slot, +rank, cls); ctx.restore();
      break;
    }
    case 'coin':
      for (const [x, y, n] of [[-8, -2, 5], [3, -2, 8], [10, 0, 2], [-3, 0, 3]]) {
        ctx.save(); ctx.translate(x, y);
        for (let i = 1; i <= n; i++) { band(-i * 3, 6, 2, brass); R(-5, 2 - i * 3, 10, 1, dark); }
        R(-5, -n * 3 - 1, 10, 1, light); R(-3, -n * 3, 6, 1, '#c77c24'); ctx.restore();
      }
      break;
    case 'wine': case 'jug': {
      const p = kind === 'wine' ? clay : blue;
      for (const d of [-1, 1]) {
        R(d * 9 - 4, -29, 9, 3, ink); R(d * 12 - 2, -28, 4, 13, ink);
        R(d * 9 - 3, -28, 7, 1, p[2]); R(d * 12 - 1, -27, 2, 11, p[1]); R(d * 12 - 1, -27, 1, 6, p[3]);
      }
      band(-31, 6, 10, p); band(-32, 8, 3, brass);
      for (const [y, r, h] of [[-23, 8, 2], [-21, 10, 2], [-19, 12, 8], [-11, 11, 3], [-8, 9, 3], [-5, 7, 4]]) band(y, r, h, p);
      for (const y of [-19, -12]) band(y, 12, 1, brass);
      R(-11, -18, 22, 6, '#302027');
      for (let x = -8; x <= 8; x += 4) { R(x, -17, 1, 4, gold); R(x - 1, -16, 3, 2, x < 2 ? light : gold); }
      band(-2, 9, 2, brass); break;
    }
    case 'cup':
      for (const x of [-16, 9]) {
        R(x, -22, 7, 12, ink); R(x + 1, -21, 5, 10, gold); R(x + 2, -19, 3, 6, dark); R(x + 1, -21, 5, 1, light);
      }
      for (const [y, r, h] of [[-24, 13, 4], [-20, 12, 5], [-15, 10, 3], [-12, 8, 2], [-10, 4, 7], [-8, 5, 3], [-4, 6, 2], [-3, 9, 3]]) band(y, r, h, brass);
      R(-11, -24, 22, 1, light); R(-10, -23, 20, 2, '#621226'); R(-8, -23, 8, 1, '#d74746');
      for (const x of [-7, 0, 7]) { R(x - 2, -19, 5, 4, dark); R(x - 1, -18, 3, 2, red); R(x - 1, -18, 1, 1, '#ffd587'); }
      break;
    case 'venom': case 'herb': {
      const poison = kind === 'venom';
      const p = poison ? ['#112728', '#184432', '#448437', '#bfe755'] : blue;
      band(-23, 5, 11, p); band(-24, 7, 3, brass); band(-17, 8, 2, p); band(-15, 10, 13, p); band(-2, 8, 2, p);
      R(-9, -12, 18, 7, '#cda669'); R(-8, -12, 11, 7, '#f7dd9a');
      if (poison) {
        band(-28, 5, 5, clay); R(-3, -11, 6, 4, ink); R(-2, -7, 4, 1, ink);
        for (const x of [-2, 1]) R(x, -10, 1, 2, light);
      } else for (const d of [-1, 1]) for (let i = 0; i < 10; i++) {
        R(d * i, -24 - i, 2, 2, '#394522');
        if (i % 3 === 1) { R(d * i - 1, -26 - i, 3, 4, '#728637'); R(d * i - 1, -26 - i, 2, 2, '#b4bf56'); }
      }
      break;
    }
    case 'lamp':
      band(-4, 8, 4, brass); band(-9, 11, 6, clay); band(-11, 8, 2, brass);
      R(-16, -11, 9, 6, dark); R(-15, -10, 8, 3, gold); R(-15, -13, 4, 4, ink);
      R(9, -16, 6, 10, dark); R(10, -15, 4, 8, gold); R(11, -13, 2, 4, dark);
      flame(-14, -13); break;
    case 'torch':
      band(-17, 4, 17, clay); band(-22, 7, 8, stone); band(-24, 8, 3, brass); band(-17, 7, 2, brass);
      flame(-3, -21); flame(3, -22); flame(0, -24); break;
    case 'scroll':
      R(-12, -29, 24, 28, dark); R(-11, -28, 22, 26, pale[1]); R(-10, -27, 19, 24, pale[3]); R(-10, -26, 19, 3, pale[2]);
      for (const y of [-29, -5]) {
        R(-16, y, 32, 5, ink); R(-15, y + 1, 30, 3, pale[1]); R(-14, y + 1, 27, 1, light);
        R(-14, y + 2, 2, 2, dark); R(11, y + 1, 2, 3, gold);
      }
      for (let i = 0; i < 6; i++) R(-8, -21 + i * 2, 15 - i * 7 % 5, 1, '#945535');
      R(-11, -12, 22, 2, red); R(2, -13, 2, 12, red); R(6, -13, 2, 10, red);
      R(0, -15, 10, 8, dark); R(1, -16, 8, 10, dark); R(1, -14, 8, 6, red); R(2, -15, 6, 7, '#d83323');
      R(3, -13, 4, 4, '#8e1818'); R(3, -14, 3, 1, '#ff9464'); break;
    case 'quill':
      for (let i = 0; i < 23; i++) {
        const x = Math.floor(i * 0.66) - 4, y = -10 - i, w = Math.min(i + 1, 5, 23 - i);
        R(x - w, y, 2 * w + 2, 1, dark); R(x - w + 1, y, w, 1, pale[3]); R(x + 1, y, w, 1, i % 4 ? pale[2] : pale[1]); R(x, y, 1, 1, '#9f693d');
      }
      band(-10, 9, 10, blue); band(-12, 6, 3, brass); band(-3, 9, 1, brass); break;
    case 'hammer':
      band(-26, 4, 26, clay); band(-6, 4, 4, brass);
      for (let y = -28; y <= -19; y++) {
        const x = Math.round((y + 28) * 0.9);
        R(x - 15, y, 29 - x, 1, ink); R(x - 13, y, 26 - x, 1, y < -25 ? stone[2] : stone[1]);
      }
      R(-3, -27, 5, 6, stone[0]); R(-2, -27, 3, 5, dark); R(9, -30, 7, 13, ink); R(10, -29, 5, 11, stone[2]); R(11, -29, 1, 9, light); break;
    case 'dice':
      for (const [x, y, n] of [[-14, -15, 5], [0, -12, 3]]) {
        R(x - 1, y - 2, 15, 14, ink); R(x, y - 1, 13, 12, pale[1]); R(x, y, 11, 11, pale[3]);
        for (const i of [1, 5, 9]) { R(x + i - 1, y + i - 1, 2, 2, ink); if (n === 5) R(x + 9 - i, y + i - 1, 2, 2, ink); }
      }
      break;
    case 'chest':
      R(-16, -20, 32, 20, ink); R(-14, -22, 28, 3, ink); R(-15, -19, 30, 18, dark);
      for (let i = -19; i < -1; i += 3) R(-14, i, 28, 2, i < -12 ? '#bc5e27' : '#893619');
      R(-15, -13, 30, 2, ink);
      for (const x of [-12, 9]) { R(x, -20, 3, 19, gold); R(x, -20, 1, 19, pale[3]); for (const y of [-18, -10, -4]) R(x + 1, y, 1, 1, dark); }
      R(-4, -15, 8, 9, ink); R(-3, -14, 6, 7, gold); R(-1, -12, 2, 4, dark); break;
    case 'grain':
      band(-24, 7, 4, pale); band(-21, 6, 3, clay);
      for (let i = 0; i < 18; i++) band(-18 + i, Math.min(12, 7 + i, 27 - i), 1, pale);
      for (let i = 0; i < 13; i++) {
        R(0, -3 - i, 1, 1, dark);
        if (i % 3 === 1) { R(-2, -4 - i, 2, 2, dark); R(1, -5 - i, 2, 2, dark); }
      }
      for (let i = 0; i < 13; i++) R(-13 + i * 9 % 28, -2 + i % 4, 2, 1, i % 3 ? gold : light);
      break;
    case 'bread':
      for (const [y, r, h] of [[-13, 7, 2], [-11, 12, 3], [-8, 15, 6], [-2, 13, 2]]) band(y, r, h, clay);
      for (let x = -8; x <= 8; x += 4) {
        for (let i = 0; i < 6; i++) { R(x + i - 3, -11 + i, 3, 1, dark); R(x + i - 3, -11 + i, 1, 1, pale[3]); }
      }
      R(-14, -5, 28, 1, gold); break;
    case 'fish':
      for (let i = 0; i < 28; i++) {
        const x = i - 14, r = i < 21 ? Math.min(6, 2 + i, 22 - i) : i - 19;
        R(x, -8 - r, 1, 2 * r, ink); R(x, -7 - r, 1, 2 * r - 2, blue[1]);
        R(x, -8, 1, r - 1, blue[3]); if (i % 3 === 1) R(x, -10, 1, 2, blue[2]);
      }
      R(-11, -11, 3, 3, ink); R(-11, -11, 1, 1, light); break;
    case 'bone':
      for (let i = 0; i < 20; i++) {
        const y = -6 - Math.floor(i * 0.6);
        R(i - 10, y, 1, 6, dark); R(i - 10, y + 1, 1, 3, pale[3]);
      }
      for (const [x, y] of [[-14, -9], [-11, -6], [5, -21], [9, -17]]) {
        R(x, y, 7, 7, dark); R(x + 1, y + 1, 5, 5, pale[2]); R(x + 1, y + 1, 4, 3, pale[3]);
      }
      break;
    case 'chain':
      for (let i = 0; i < 5; i++) {
        const x = i * 5 - 15, y = -9 - Math.abs(2 - i) * 3;
        R(x, y, 10, 8, ink); R(x + 1, y + 1, 8, 6, stone[2]); R(x + 2, y + 2, 6, 4, stone[0]);
        R(x + 2, y + 1, 5, 1, stone[3]); if (i) R(x - 3, y + 3, 6, 2, stone[1]);
      }
      band(-15, 7, 14, brass); R(-2, -12, 4, 4, ink); R(-1, -8, 2, 3, ink); break;
    case 'crown':
      for (const d of [-1, 1]) for (let i = 0; i < 11; i++) {
        const x = d * Math.round(11 * Math.sin(i * 0.24)), y = -4 - Math.round(11 * (1 - Math.cos(i * 0.24)));
        R(x - 1, y - 2, 3, 5, '#3c371a');
        for (const k of [-1, 1]) {
          R(x + 3 * k - 2, y - 4, 5, 5, '#373319'); R(x + 3 * k - 2, y - 4, 4, 3, k === d ? '#889533' : '#657224');
          R(x + 3 * k - 2, y - 4, 3, 1, k === d ? '#eecc58' : '#aeb349');
        }
      }
      R(-5, -6, 10, 5, red); R(-2, -7, 4, 6, gold); break;
    case 'rain':
      // A bronze bucket catching the leak.
      for (let i = 0; i < 17; i++) band(-17 + i, 12 - Math.floor(i / 6), 1, clay);
      for (const y of [-17, -5]) band(y, y === -17 ? 13 : 11, 2, brass);
      R(-11, -18, 22, 2, blue[2]); R(-9, -18, 7, 1, blue[3]);
      for (const [x, y] of [[-7, -30], [2, -25], [8, -33]]) {
        R(x, y, 2, 5, blue[1]); R(x - 1, y + 3, 4, 3, blue[2]); R(x, y + 2, 1, 3, '#e1ffff');
      }
      break;
  }
}

// The cloth hangs over the near edge. The object behind stands a little higher.
function eventTable(ctx, pair, offer) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const [front, back] = pair.split('.');
  for (let i = 0; i < 8; i++) {
    R(-31 - i, -14 + i, 62 + 2 * i, 1, '#311820');
    if (i) R(-30 - i, -14 + i, 60 + 2 * i, 1, i % 3 ? '#ad602d' : '#8d4421');
  }
  R(-38, -6, 76, 6, '#2b1618'); R(-37, -6, 74, 1, '#efae57'); R(-36, -5, 72, 2, '#74301d');
  R(-24, -13, 48, 13, '#621222'); R(-23, -13, 46, 7, '#b43022'); R(-22, -6, 44, 1, '#ef6731');
  for (const x of [-22, 20]) R(x, -13, 2, 13, '#f8ae45');
  for (let i = -18; i < 20; i += 6) { R(i, -4, 4, 1, '#db8632'); R(i + 1, -3, 2, 2, '#ffcf64'); }
  for (const [x, y, k] of [[-14, -11, back], [10, -8, front]]) {
    R(x - 11, y - 1, 26, 2, 'rgba(38,12,14,.6)'); R(x - 9, y + 1, 20, 1, 'rgba(38,12,14,.3)');
    ctx.save(); ctx.translate(x, y);
    eventPiece(ctx, k, offer); ctx.restore();
  }
}

// The hour and weather of the telling belong to the illustration alone.
// A garland is caught up at the ends. Its leaves hang from the cord in pairs.
function eventAir(ctx, id) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const tint = (a, b) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 190);
    grad.addColorStop(0, a); grad.addColorStop(1, b); R(0, 0, 590, 190, grad);
  };
  switch (id) {
    case 'rain': case 'roof': case 'washout': case 'wStorm': case 'wFlood': case 'wHarvest':
      tint('rgba(28,36,64,.71)', 'rgba(60,93,125,.18)');
      for (let i = 0; i < 98; i++) {
        const x = i * 157 % 590, y = i * i * 31 % 173;
        for (let j = 0; j < 4; j++) R(x - j, y + j * 3, 1, 3, i % 3 ? 'rgba(196,221,252,.38)' : 'rgba(230,241,255,.7)');
        if (i % 3 === 1) R(x, 152 + y % 36, 5, 1, '#adc9de');
      }
      break;
    case 'nightmare': case 'sleepless': case 'spy': case 'wLights': case 'wGraveThieves':
      tint('rgba(18,16,53,.79)', 'rgba(27,22,53,.35)'); break;
    case 'arson': case 'sagaPyre': case 'wBurntFarm': case 'wFireside':
      tint('rgba(38,17,32,.75)', 'rgba(191,53,9,.35)');
      for (let i = 0; i < 46; i++) {
        const x = i * 37 % 590, y = 39 + i * i * 13 % 151;
        R(x - 1, y, 4, 4, 'rgba(255,93,9,.38)'); R(x, y + 1, 2, i % 3 + 1, i % 2 ? '#ffb238' : '#ff7331');
      }
      break;
    case 'heat': case 'hotDay': case 'wDryWell':
      tint('rgba(255,194,76,.47)', 'rgba(255,149,32,.08)'); break;
    case 'feast': case 'dinner': case 'sagaFeast': case 'foundersDay': case 'rites': case 'wFlora': case 'wWedding': case 'wSaturnalia':
      for (let i = 0; i < 3; i++) for (let j = 0; j < 99; j++) {
        const x = i * 197 + j * 2, y = Math.round(22 * Math.sin(j * Math.PI / 98));
        R(x, y, 3, 4, '#452810'); R(x, y, 3, 1, '#f4c755');
        if (j % 3 === 0) {
          R(x - 2, y + 2, 4, 6, '#2c3117'); R(x - 2, y + 2, 3, 4, '#779336'); R(x - 1, y + 2, 2, 2, '#bfd558');
          R(x + 2, y + 3, 3, 3, '#4c6321');
        }
        if (j % 14 === 7) {
          R(x - 3, y + 3, 7, 5, '#661a13'); R(x - 2, y + 2, 5, 7, '#c22e21'); R(x - 1, y + 3, 3, 3, '#ffe892');
        }
      }
      break;
  }
}

// The picture of a question is on the glass, like the likenesses over a fight.
// The ground behind has already had its light, heat and water. Keep the figures
// and the table at the foot even when a narrow window crops the sky.
function eventIllustration(cv, pair, faces) {
  const ctx = cv.getContext('2d'), w = cv.width, h = cv.height, u = w / 320;
  const shown = cv.clientWidth && cv.clientHeight ? Math.min(h, w * cv.clientHeight / cv.clientWidth) : h;
  const d = Math.max(1, Math.floor(shown / 60)), two = faces.length > 1, B = { col: TEAM_COL.slice(), colD: [] };
  ctx.save();
  try {
    ctx.setTransform(w / 590, 0, 0, w / 590, 0, 0);
    eventAir(ctx, cv.dataset.matter);
    ctx.setTransform(u, 0, 0, u, 0, 0); ctx.imageSmoothingEnabled = false;
    const dusk = ctx.createLinearGradient(0, h / u, 0, (h - shown * 0.65) / u);
    dusk.addColorStop(0, 'rgba(30,10,15,.72)'); dusk.addColorStop(1, 'rgba(38,17,13,0)');
    ctx.fillStyle = dusk; ctx.fillRect(0, 0, 320, h / u);
    let solo = false;
    for (let i = 0; i < Math.min(2, faces.length); i++) {
      const f = faces[i], team = f.speaks ? 1 : 0, g = f.speaks ? f.speaks[0] : f;
      if (f.speaks) { B.col[1] = f.speaks[1] || TEAM_COL[1]; B.colD[1] = f.speaks[2]; }
      const bust = closeUp(B, { g, team }, true);
      if (!bust) continue;
      const x = (i ? w - 52 * d : 4 * d) / u, y = (h - 56 * d) / u;
      layBust(ctx, bust, x + d / u, y, d / u, { as: 'dark', a: 0.65 });
      layBust(ctx, bust, x - d / u, y - d / u, d / u, { as: 'lit', a: 0.42 });
      layBust(ctx, bust, x, y, d / u);
      solo = faces.length === 1;
    }
    if (pair) {
      const s = Math.max(1, Math.round(shown / 71));
      ctx.setTransform(s, 0, 0, s, two ? Math.round(w / 2) : w - 42 * s, h);
      eventTable(ctx, pair, cv.dataset.offer);
    }
    return solo;
  } finally { ctx.restore(); }
}

// ---------- those who are not fighters ----------
// The lanista of another school, the three powers of the town and whoever holds a post of the household, or asks for
// one, are painted by the hand that paints the fighters (drawBust), on the same 48 dots by 56 and in the same light.
// Each is a stand-in for a man (folkMan), whose folk says of him what a fighter's number, his people and his kit say
// of a fighter: his face, by design (FOLK) or out of his name (folkFace); what he wears; what he has on his head; and
// what stands on the wall behind his shoulder where a fighter's weapon stands, which is the tool of his trade or the
// banner of his house.
//   skin, hair, str     his colours, and how broad he is
//   woman, age          (age: 0 young, 1 with the years on his face, 2 old)
//   jaw, nose, brow, mouth, eyes, style, fall, line, beard, curly, back, bald, fillet, nick, mole, freckled
//                       his face and his hair, as drawBust counts them (beard: 0 none, 1 full, 2 along the jaw,
//                       3 on the lip and the chin, 4 a day's growth)
//   mood                what his face is doing, where it is not what a man's week makes of it
//   dress, cloth, under, edge, pin, stripe, fur, chain, shawl
//                       what he wears ('house' for a colour is the colour of his house, 'dusk' that colour gone dark)
//   head, headCol       what he has on his head
//   wall, sign          what stands behind his shoulder, and the device on a banner
//   kohl, rings, pins, ash, soot, flush, jowl, stylus   small things about his face

// A colour he wears, where it goes by the colour of his house (team).
const folkCol = (c, team) => c === 'house' ? team : c === 'dusk' ? mixHex(team, '#140c1c', 0.52) : c;
// A cloth in four tones, from where the light lies on it to the dark of its deepest fold.
const clothOf = c => ({ m: c, l: mixHex(shade(c, 1.2), '#fff0cc', 0.14), d: mixHex(shade(c, 0.76), '#24121c', 0.12), x: mixHex(shade(c, 0.56), '#160a12', 0.2) });

// The five who keep the other schools, each by the name of his house, and the three powers of the town.
const FOLK = {
  // Decimus Corvinus, who came up off the sand himself and has the face to show for it
  corvinus: { skin: '#c9966c', hair: '#1e1612', str: 13, age: 1, jaw: 0, nose: 1, brow: 0, mouth: 0, eyes: 1, style: 0, line: 2, beard: 4, scars: [{ k: 'cut', p: 0 }], nick: true,
    dress: 'cloak', cloth: 'house', under: '#2c2826', pin: '#c8913c', wall: 'banner', sign: 'raven' },
  // Vibia Vespa, in the black and yellow of her house
  vespa: { woman: true, skin: '#d6a47a', hair: '#1a1410', str: 4, age: 0, jaw: 2, nose: 3, brow: 1, mouth: 1, eyes: 0, style: 2, fall: 2, beard: 0, mood: 'proud', mole: true, kohl: true, rings: true, pins: true,
    dress: 'stola', cloth: '#262020', shawl: 'house', pin: '#e8b545', wall: 'banner', sign: 'wasp' },
  // Titus Ferox, twenty years on the northern frontier, in the skin of something he killed there
  ferox: { skin: '#e3b48f', hair: '#a8452a', str: 16, age: 1, jaw: 0, nose: 0, brow: 0, mouth: 0, eyes: 2, style: 2, fall: 1, beard: 1,
    dress: 'cloak', cloth: 'house', under: '#5a4632', pin: '#b98a34', fur: true, wall: 'banner', sign: 'claws' },
  // Charun, the priest of the god below, with the ash of the pyres about his eyes
  dis: { skin: '#cdbba8', hair: '#2a1c14', str: 5, age: 2, jaw: 2, nose: 3, brow: 2, mouth: 1, eyes: 5, style: 1, beard: 0, ash: true,
    dress: 'robe', cloth: 'dusk', head: 'hood', headCol: 'dusk', wall: 'banner', sign: 'skull' },
  // Senator Marcus Aquila, who has never had to raise his voice
  aquila: { skin: '#e3b48f', hair: '#d9d5ca', str: 6, age: 2, jaw: 2, nose: 3, brow: 1, mouth: 1, eyes: 2, style: 0, back: true, beard: 0, mood: 'proud',
    dress: 'drape', cloth: '#ece6d6', under: '#e2dccb', edge: 'house', stripe: 3, wall: 'banner', sign: 'eagle' },
  // the Magistrate, in the bordered toga of his office, with the rods and the axe behind him
  magistrate: { skin: '#d9a57c', hair: '#8f8b82', str: 12, age: 2, jaw: 0, nose: 0, brow: 0, mouth: 0, eyes: 0, style: 1, bald: true, beard: 0, jowl: true,
    dress: 'drape', cloth: '#ece6d6', under: '#e2dccb', edge: '#7a2a5a', stripe: 1, wall: 'fasces' },
  // the master of the Grain Guild, who was a slave once and is nobody's now
  guild: { skin: '#c9966c', hair: '#2a1c14', str: 15, age: 1, jaw: 1, nose: 0, brow: 2, mouth: 0, eyes: 4, style: 0, line: 0, curly: true, beard: 2, flush: true,
    dress: 'tunic', cloth: '#7d2b3c', chain: true, wall: 'sheaf' },
  // the priestess of Nemesis, veiled, with the wheel of the goddess
  temple: { woman: true, skin: '#ecc6a6', hair: '#3a2a1c', str: 4, age: 1, jaw: 2, nose: 3, brow: 1, mouth: 1, eyes: 3, style: 0, line: 5, beard: 0,
    dress: 'stola', cloth: '#2c3458', pin: '#c9d1d9', head: 'veil', headCol: '#efe9da', wall: 'wheel' },
};
// Those who speak in the main story and are nobody else's (saga.js, SAGA_PEOPLE), by the same hand.
const FOLK_SAGA = {
  // Phileros, steward to Senator Aquila: a Greek freedman in his master's blue, with the sealed note and accounts on the wall behind him
  phileros: { skin: '#d6a47a', hair: '#2a1c14', str: 6, age: 1, jaw: 2, nose: 3, brow: 1, mouth: 1, eyes: 3, style: 0, line: 1, curly: true, beard: 3,
    dress: 'cloak', cloth: 'house', under: '#e2dccb', pin: '#e8b545', wall: 'note' },
  // Glycon, who was physician to House Aquila: an old Greek gone grey in the marsh, in a cloak the colour of reeds, with the snake of his god
  glycon: { skin: '#d9ae86', hair: '#c9c4b8', str: 3, age: 2, jaw: 0, nose: 2, brow: 2, mouth: 2, eyes: 1, style: 1, line: 3, beard: 4,
    dress: 'drape', cloth: '#7d8a6a', under: '#d8d0b8', wall: 'serpent' },
  // Brennus the Gaul, who was the uncle's champion: big still, gone white, with an old cut over one eye, in undyed wool
  // and with the wooden sword of a freed man behind him
  brennus: { skin: '#e0b08a', hair: '#e4e0d6', str: 17, age: 2, jaw: 0, nose: 0, brow: 0, mouth: 0, eyes: 1, style: 2, fall: 1, beard: 4, scars: [{ k: 'cut', p: 0 }],
    dress: 'tunic', cloth: '#878279', wall: 'sword' },
};
// The posts of the household: what the holder of each wears and carries, whoever he is, and what the post makes of
// his face (own: f is his face as his name gave it, n(k) the next number out of his name, 0 to k - 1).
const FOLK_POST = {
  doctore: { dress: 'tunic', cloth: '#8a3a2a', edge: '#d79c47', wall: 'rudis', rail: 25,      // an old fighter, in the strap of one still
    own: (f, n) => { f.age = n(3) ? 1 : 2; f.style = n(2); f.beard = n(2) ? 4 : 0; f.str = 12 + n(5); f.scars = [{ k: n(3) ? 'cut' : 'deep', p: n(6) }]; f.nick = !n(3); } },
  medicus: { dress: 'drape', cloth: '#899e8a', under: '#f2ecd8', edge: '#46786b', wall: 'snake', rail: 39, from: [$t('art.FOLK_POST.medicus.greece'), $t('art.FOLK_POST.medicus.syria'), $t('art.FOLK_POST.medicus.thrace')],      // out of the east, in a Greek's cloak, with the staff and the snake of his god
    own: (f, n) => { f.age = n(3) ? 1 : 2; f.beard = 1 + n(2); f.style = 0; f.curly = true; f.fillet = true; f.str = 5 + n(5); } },
  cook: { dress: 'apron', cloth: '#f2ecd8', edge: '#a4422d', under: '#a0623a', head: 'cloth', headCol: '#dfd5b8', wall: 'ladle', rail: 17, flush: true,      // red from his fires
    own: (f, n) => { f.jaw = n(2); f.str = 13 + n(5); f.beard = n(3) ? 0 : 4; if (f.style === 2) f.style = 0; } },
  scout: { dress: 'cloak', cloth: '#546434', under: '#8a7a5a', pin: '#b98a34', head: 'hat', headCol: '#d8c070', wall: 'staff', rail: 26,      // a man of the roads, in a traveller's hat
    own: (f, n) => { f.beard = n(2) ? 4 : n(2) ? 3 : 0; f.str = 7 + n(6); } },
  unctor: { dress: 'towel', cloth: '#ede8d0', under: '#4a8192', edge: '#356685', wall: 'strigil',      // the towel over the blue tunic he wears in the yard
    own: (f, n) => { f.style = n(3) ? 1 : 0; f.beard = 0; f.str = 9 + n(7); } },
  dispensator: { dress: 'tunic', cloth: '#c9bda6', edge: '#563b68', wall: 'tablets', stylus: true,      // thin, with his pen behind his ear
    own: (f, n) => { f.jaw = 1 + n(2); f.str = 3 + n(5); if (f.style === 2) f.style = 0; f.beard = n(4) ? 0 : 3; } },
  faber: { dress: 'apron', cloth: '#3c2720', under: '#784630', head: 'cap', headCol: '#8a7a62', wall: 'hammer', rail: 14, soot: true,      // in a smith's cap and his leather, black from the forge
    own: (f, n) => { f.beard = 1 + n(2); f.str = 14 + n(5); f.jaw = n(2); } },
};
// What a name says of the man who has it, where it says anything: Rufus is red-haired, Niger dark, Macer thin.
const FOLK_NAMED = {
  Rufus: { skin: '#ecc6a6', hair: '#a8452a', freckled: true, feature: 'copper' },
  Niger: { skin: '#8a5a3a', hair: '#15100d', feature: 'streak' },
  Syrus: { skin: '#b98660', hair: '#18120e', feature: 'waves' },
  Glaucus: { eyes: 2, feature: 'sea' },
  Macer: { jaw: 2, lean: true, feature: 'hollow' },
  Priscus: { old: true, feature: 'silver' },
};
// One of the household: his face out of his name and his post, so that the man who asks for a post is the man who
// holds it after, whatever he has been raised to since.
function folkFace(name, role) {
  let h = 2166136261;
  for (const c of role + ':' + name) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const n = k => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return (h >>> 9) % k; };
  const P = FOLK_POST[role] || {}, N = FOLK_NAMED[name] || {}, from = P.from ? ORIGINS.filter(o => P.from.includes(o.name)) : ORIGINS;
  const O = from[n(from.length)], grown = O.hair[n(O.hair.length)], f = Object.assign({ skin: O.skin, hair: grown, str: 5 + n(11), age: [0, 0, 1, 1, 2][n(5)], jaw: n(3), nose: n(4), brow: n(3), mouth: n(2), eyes: n(5),
    style: n(3), fall: n(3), line: n(4), beard: [0, 0, 1, 2, 3, 4][n(6)], curly: !n(4), back: !n(3), nick: !n(9), mole: !n(8), freckled: !n(9), n: n(97) }, P);
  if (P.own) P.own(f, n);
  Object.assign(f, N);
  if (N.old) f.age = 2;
  if (N.lean) f.str = Math.min(f.str, 6);
  if (f.age > 1) f.hair = mixHex(f.hair, '#cfcbc0', 0.72);      // an old man's hair has gone grey
  if (!f.age) f.back = false;
  for (const k of ['own', 'from', 'old', 'lean']) delete f[k];
  return f;
}
// A post that nobody holds: its wall and its tool, with nobody before them.
const folkVacant = role => Object.assign({ empty: true, skin: '#c9966c', hair: '#2a1c14', str: 8 }, FOLK_POST[role]);
// The stand-in for a man that the portrait painter is handed: a face as above, with his name and, of the household,
// the grade he holds, which is shown on his frame as a fighter's standing is. (mood: what his face is to do, if the
// caller knows: a patron who is pleased, a lanista in a feud.)
function folkMan(f, name, grade, mood) {
  return { name: name || '', folk: mood ? Object.assign({}, f, { mood }) : f, look: { skin: f.skin, hair: f.hair }, stats: { str: f.str }, face: f.n || 0, id: 0,
    traits: [], gear: {}, origin: '', cls: '', wins: 0, losses: 0, rank: grade || 0, injury: 0, fatigue: 0, morale: 50, scars: f.scars || [] };
}

// The winged wasp of the tavern banner, small enough for the clasp of Vibia's shawl.
function folkWasp(R, x, y) {
  const ink = '#17120f';
  for (const [tip, root, lower] of [[0, 1, 0], [6, 5, 5]]) {
    R(x + tip, y + 1, 2, 1, '#ece4ca'); R(x + root, y + 2, 2, 1, '#fff6d4');
    R(x + root, y + 3, 2, 1, '#c9b991'); R(x + lower, y + 4, 3, 1, '#e7e2c1');
    R(x + lower + 1, y + 5, 1, 1, '#b69867');
  }
  R(x + 3, y, 2, 7, ink); R(x + 2, y + 4, 4, 3, ink); R(x + 3, y + 1, 1, 1, '#ead6a6');
  R(x + 2, y + 5, 4, 1, '#ffcf47'); R(x + 3, y + 7, 1, 1, ink);
}

// The sign of Dis is sewn to the banner and carved in bone at the priest's throat.
function disSkull(R, x, y) {
  const bone = '#e6dcc4', light = '#fff4d6', ivory = '#b69d7c', hollow = '#25172a';
  R(x + 2, y, 4, 8, bone); R(x + 1, y + 1, 6, 5, bone); R(x, y + 2, 8, 3, bone);
  R(x + 2, y, 3, 1, light); R(x + 1, y + 1, 1, 2, light);
  R(x + 6, y + 1, 1, 1, ivory); R(x + 7, y + 2, 1, 3, ivory); R(x + 6, y + 5, 1, 1, ivory);
  R(x + 1, y + 3, 2, 2, hollow); R(x + 5, y + 3, 2, 2, hollow); R(x + 3, y + 5, 2, 1, hollow);
  R(x + 3, y + 7, 2, 1, '#876e60'); R(x + 5, y + 7, 1, 1, ivory);
}

// The brass studs at the ends of the wooden rail catch the light. When the post is filled,
// there is room for a short rail beside his head, at the height of the shaft.
function folkRail(R, x, y, w) {
  R(x, y, w, 3, '#41281d'); R(x, y, w, 1, '#a16f43'); R(x, y + 1, w, 1, '#755038');
  for (const i of [x + 1, x + w - 3]) { R(i, y, 2, 2, '#ab7936'); R(i, y, 1, 1, '#fed181'); }
}

// What stands on the wall behind his shoulder (x: where, as a fighter's weapon has it; dark: its shade on the wall,
// for which only the shape of it is laid, each dot once).
function folkWall(R, F, x, dark, team) {
  const B = (dx, y, w, h, c) => R(x + dx, y, w, h, dark ? 'rgba(0,0,0,.2)' : c), D = (dx, y, w, h, c) => { if (!dark) R(x + dx, y, w, h, c); };
  const wood = '#7a5a2a', woodD = '#5e4222', woodL = '#a07a44', gold = '#e8b545', goldL = '#fff0b0', goldD = '#b6832c', iron = '#9aa3ad', ironD = '#5e6670', ironL = '#d0d6dc', red = '#a3261b';
  const what = F.wall;
  if (what === 'rudis') {
    // The doctore's wooden blade has a blunt end and the cuts of other practice swords in its grain.
    // It hangs a little higher behind his shoulder so that the whole grip shows.
    const y = F.empty ? 32 : 28, ash = '#cf8e4f', light = '#ffe1a0', grain = '#98552a', end = '#4b291c';
    B(2, 5, 2, 2, light); B(1, 7, 4, 1, ash); B(0, 8, 6, y - 8, grain);
    D(1, 7, 2, 1, light); D(4, 7, 1, 1, grain);
    D(0, 8, 4, y - 8, ash); D(0, 9, 1, y - 10, light); D(5, 8, 1, y - 8, woodD);
    D(2, 8, 1, 7, '#edb86a'); D(3, 14, 1, 5, grain); D(2, 19, 1, y - 21, grain);
    D(1, 23, 1, y - 24, '#edb86a'); D(3, y - 5, 1, 4, '#edb86a');
    D(0, 12, 1, 2, grain); D(1, 13, 1, 1, grain); D(1, 14, 1, 1, light);
    D(4, 19, 1, 1, end); D(3, 20, 1, 1, grain); D(4, 20, 1, 1, ash);
    B(-1, y, 8, 1, grain); B(-2, y + 1, 10, 2, end); B(0, y + 3, 6, 1, end);
    D(-1, y, 5, 1, light); D(-2, y + 1, 8, 1, ash); D(-1, y + 2, 7, 1, grain);
    D(2, y + 1, 2, 2, goldD); D(2, y + 1, 1, 1, goldL);
    // A leather thong wound around the grip and a turned wooden pommel.
    B(1, y + 4, 4, 6, end);
    for (let j = y + 4; j < y + 10; j += 2) {
      D(1, j, 1, 1, '#edb86a'); D(2, j, 2, 1, '#ad5731'); D(1, j + 1, 2, 1, '#80391e');
    }
    B(0, y + 10, 6, 2, grain); D(0, y + 10, 4, 1, ash); D(1, y + 10, 2, 1, light);
    D(1, y + 11, 2, 1, ash); B(1, y + 12, 4, 2, end); D(1, y + 12, 2, 1, grain);
  } else if (what === 'banner') {                       // the banner of his house, hung from a bar on its pole, with the sign of the house on it
    const K = clothOf(team), sign = F.sign, ink = '#17120f', bone = '#e6dcc4';
    B(1, 2, 2, 2, gold); B(1, 4, 2, 2, wood); B(-2, 6, 8, 1, woodD); B(-2, 7, 8, 13, K.m); for (let i = 0; i < 4; i++) B(-2 + i * 2, 20, 1, 2, gold); B(1, 22, 2, 24, wood);
    D(1, 2, 1, 1, goldL); D(2, 4, 1, 2, woodD); D(-2, 6, 3, 1, woodL); D(2, 22, 1, 24, woodD);
    D(-2, 7, 8, 1, K.d); D(4, 8, 2, 12, K.d); D(-2, 8, 1, 12, K.l); D(1, 10, 1, 10, K.l); D(-1, 19, 7, 1, K.d);
    // A knot below the fringe, with two ends of the house ribbon hanging either side of the pole.
    B(-1, 23, 2, 3, K.m); B(3, 23, 2, 3, K.d); D(0, 23, 4, 2, K.l); D(1, 24, 2, 1, K.d);
    B(-1, 26, 2, 3, K.m); B(-2, 29, 2, 6, K.m); B(-2, 35, 1, 2, K.d);
    D(-1, 26, 1, 4, K.l); D(-2, 30, 1, 3, K.l); D(-2, 33, 2, 1, gold);
    B(3, 26, 2, 2, K.d); B(4, 28, 2, 4, K.m); B(5, 32, 1, 2, K.d);
    D(4, 28, 1, 2, K.l); D(4, 30, 2, 1, goldD);
    D(1, 23, 2, 2, goldD); D(1, 23, 1, 1, goldL); D(1, 26, 1, 10, woodL);
    if (sign === 'raven') {
      // A hooked bill above the folded wing. The tail hangs below the perch.
      D(-1, 9, 6, 9, K.l); D(-2, 18, 8, 1, goldD); D(-2, 18, 3, 1, goldL);
      D(1, 9, 3, 3, ink); D(2, 10, 3, 3, ink); D(4, 11, 2, 1, gold); D(5, 12, 1, 1, goldD); D(3, 10, 1, 1, goldL);
      D(0, 12, 4, 3, ink); D(0, 15, 3, 1, ink); D(-1, 13, 2, 4, ink); D(-2, 16, 2, 2, ink); D(0, 13, 2, 1, K.d); D(-1, 15, 2, 1, K.d);
      D(1, 16, 1, 2, ink); D(3, 15, 1, 2, ink); D(1, 17, 1, 1, goldD); D(3, 17, 1, 1, goldD);
    }
    else if (sign === 'wasp') {
      folkWasp(D, -2, 9);
      // The middle band passes between the two pairs of wings.
      for (const y of [9, 12, 17]) D(-2, y, 8, 1, ink);
    }
    else if (sign === 'claws') {
      // The three hooked claws of the tavern banner. Each tapers at its tip.
      for (let i = 0; i < 3; i++) {
        const u = -2 + i * 2, v = 11 - i;
        D(u + 1, v, 1, 3, K.x); D(u + 2, v + 3, 1, 3, K.x); D(u + 3, v + 6, 1, 2, K.x);
        D(u, v, 1, 3, '#fff4d3'); D(u + 1, v + 3, 1, 3, bone);
        D(u + 2, v + 6, 1, 1, bone); D(u + 3, v + 7, 1, 1, '#dbc794');
      }
    }
    else if (sign === 'skull') {
      D(-1, 9, 6, 9, K.d); D(-2, 18, 8, 1, goldD); D(-2, 18, 3, 1, goldL);
      disSkull(D, -2, 9);
    }
    else if (sign === 'eagle') {
      // The eagle of the tavern wall, with its wings spread and its head turned to the right.
      D(-2, 9, 8, 9, K.d); D(-2, 18, 8, 1, goldD); D(-2, 18, 3, 1, goldL);
      for (let i = 0; i < 3; i++) for (const x of [-2 + i, 5 - i]) {
        D(x, 10 + i, 1, 2, gold); D(x, 10 + i, 1, 1, goldL); D(x, 12 + i, 1, i === 1 ? 2 : 1, goldD);
      }
      D(1, 8, 2, 8, gold); D(1, 8, 2, 3, bone); D(3, 9, 2, 1, gold); D(2, 9, 1, 1, ink);
      D(1, 11, 1, 3, goldL); D(0, 15, 4, 1, gold); D(0, 16, 1, 1, goldD); D(3, 16, 1, 1, goldD);
    }
  } else if (what === 'fasces') {                // the rods and the axe of a man who may have another beaten, or killed
    // Three pairs of rods about the axe haft. The cut ends stand at different heights.
    B(1, 3, 1, 43, wood); D(1, 3, 1, 2, '#d8aa63');
    for (const [x, top] of [[-2, 7], [-1, 5], [0, 6], [2, 5], [3, 7], [4, 6]]) {
      B(x, top, 1, 46 - top, x % 2 ? woodD : woodL);
      D(x, top, 1, 1, x % 2 ? woodL : '#e4ba77');
    }
    // An iron socket and a bright, curved edge.
    B(5, 10, 2, 4, ironD); B(7, 9, 1, 6, iron); B(8, 7, 1, 10, iron); B(9, 8, 1, 8, iron); B(10, 10, 1, 4, ironL);
    D(5, 10, 1, 1, ironL); D(6, 11, 1, 2, iron); D(7, 13, 1, 2, ironD); D(8, 15, 1, 2, ironD);
    D(8, 7, 1, 2, ironL); D(9, 9, 1, 6, ironL); D(10, 10, 1, 3, '#fff9e4');
    // The red leather crosses in front of the bundle and turns twice round it.
    for (const y of [10, 21, 32]) {
      D(-2, y, 7, 2, red); D(-2, y + 7, 7, 2, red);
      for (const v of [y, y + 7]) {
        D(-2, v, 2, 1, '#e2693e'); D(3, v, 2, 2, '#681b1b'); D(0, v + 1, 3, 1, '#781e18');
      }
      for (let i = 0; i < 7; i++) {
        D(i - 2, y + 1 + i, 1, 1, '#781e18');
        D(i - 2, y + 7 - i, 1, 1, i < 4 ? '#d64729' : red);
      }
    }
  } else if (what === 'sheaf') {                 // a sheaf of the corn his guild buys and sells
    // Three ears at different heights. The grains tilt out from the stem in pairs.
    for (const [x, y] of [[-1, 7], [3, 2], [7, 5]]) {
      B(x, y, 1, 21 - y, goldD); D(x, y, 1, 2, goldL);
      for (let j = y + 2; j < y + 12; j += 3) {
        B(x - 1, j, 1, 2, gold); B(x + 1, j + 1, 1, 2, goldD);
        D(x - 1, j, 1, 1, goldL); D(x, j, 1, 1, wood); D(x, j + 1, 1, 2, gold); D(x + 1, j + 1, 1, 1, gold);
      }
    }
    B(0, 21, 1, 4, gold); B(3, 21, 1, 4, goldD); B(6, 21, 1, 4, goldD);
    B(1, 16, 1, 4, gold); B(2, 20, 1, 5, goldD); B(5, 18, 1, 3, goldD); B(4, 21, 1, 4, woodL);
    B(-2, 20, 1, 2, goldD); B(-1, 22, 1, 2, goldD); B(8, 20, 1, 2, woodL); B(7, 22, 1, 2, woodL);
    B(1, 23, 1, 2, gold); B(5, 23, 1, 2, goldD);
    B(1, 25, 5, 7, goldD); B(0, 32, 7, 7, goldD);
    for (let i = 0; i < 7; i++) B(i, 39, 1, 1 + i % 3, i % 2 ? wood : gold);
    D(1, 28, 1, 11, gold); D(3, 29, 1, 10, gold); D(5, 28, 1, 11, wood);
    B(0, 26, 1, 4, red); B(6, 26, 1, 3, red); D(1, 26, 5, 3, red);
    D(0, 26, 4, 1, '#f0723e'); D(2, 27, 2, 2, '#d64729'); D(4, 28, 3, 1, '#741d16');
    B(-1, 29, 1, 3, red); D(0, 29, 2, 1, red); D(1, 30, 1, 2, red); D(2, 32, 1, 2, '#741d16');
  } else if (what === 'wheel') {                 // the wheel of Nemesis, which turns, on its staff
    // Eight spokes, with daylight between them. The light catches the upper rim and the end of the axle.
    for (const d of [-1, 1]) {
      const rim = d < 0 ? gold : goldD;
      B(1, 7 + d * 5, 5, 1, rim); B(3, 7 + (d < 0 ? -4 : 1), 1, 4, goldD);
      B(3 + d * 5, 5, 1, 5, rim); B(3 + (d < 0 ? -4 : 1), 7, 4, 1, goldD);
      for (const e of [-1, 1]) {
        B(3 + e * 3, 7 + d * 4, 1, 1, rim); B(3 + e * 4, 7 + d * 3, 1, 1, e < 0 ? gold : goldD);
        for (let i = 1; i < 4; i++) B(3 + i * e, 7 + i * d, 1, 1, i === 1 ? gold : goldD);
      }
    }
    B(3, 7, 1, 1, goldL); D(1, 2, 3, 1, goldL); D(0, 3, 1, 1, goldL); D(-2, 5, 1, 2, goldL);
    D(2, 6, 1, 1, goldL); D(4, 8, 1, 1, woodD); D(6, 11, 1, 1, gold); D(8, 5, 1, 2, gold); D(4, 12, 2, 1, gold);
    B(1, 13, 5, 2, goldD); D(1, 13, 3, 1, goldL); D(2, 14, 2, 1, gold);
    B(2, 15, 3, 31, woodD); D(2, 15, 1, 31, woodL); D(4, 15, 1, 31, '#33231a');
    for (const y of [16, 28, 30]) { D(2, y, 3, 1, goldD); D(2, y, 1, 1, goldL); }
    // The wool tied to the staff is the red and white of the band about her hair.
    B(1, 18, 1, 3, red); B(5, 18, 1, 3, red); D(2, 18, 3, 3, red); D(1, 18, 3, 1, '#e45b40');
    D(1, 19, 1, 2, '#791b17'); D(2, 19, 1, 1, '#efe6d2'); D(3, 20, 1, 1, '#cebba1'); D(5, 19, 1, 2, '#791b17');
    B(0, 20, 1, 3, '#efe6d2'); B(-1, 23, 1, 6, '#cebba1'); B(-2, 29, 1, 3, '#efe6d2');
    B(1, 21, 1, 5, red); B(0, 26, 1, 8, red); B(-1, 34, 1, 2, '#7a1a12'); D(0, 26, 1, 3, '#d64729');
  } else if (what === 'serpent') {
    // The snake on Glycon's staff lifts its head clear of the coils.
    const bark = '#985a31', cut = '#e2a55b', green = '#61964e', leaf = '#a6c962', shade = '#264d3b', belly = '#e9d983';
    B(1, 3, 3, 1, cut); B(0, 4, 5, 2, bark); B(1, 6, 3, 40, bark);
    D(0, 4, 2, 1, cut); D(3, 5, 2, 1, woodD); D(1, 6, 1, 40, cut); D(3, 6, 1, 40, woodD);
    D(2, 19, 1, 3, woodD); D(2, 34, 1, 5, woodD); D(1, 38, 1, 2, bark);
    for (const y of [6, 39, 41]) { D(1, y, 3, 1, goldD); D(1, y, 1, 1, goldL); }
    B(4, 7, 3, 1, leaf); B(4, 8, 4, 2, green); B(4, 10, 3, 1, shade);
    D(2, 7, 2, 1, leaf); D(1, 8, 4, 2, green); D(2, 9, 2, 1, shade);
    D(6, 8, 1, 1, goldL); D(5, 8, 1, 1, '#17120f'); D(4, 9, 4, 1, belly);
    B(8, 10, 1, 2, '#df482e'); B(9, 11, 1, 1, red);
    B(0, 9, 1, 2, leaf); B(-1, 10, 1, 2, green); B(-2, 11, 1, 1, leaf);
    // Each turn passes behind the wood on its way back to the light.
    for (const y of [12, 20, 28]) {
      B(-2, y, 3, 3, green); D(-2, y, 1, 2, leaf); D(-2, y + 2, 2, 1, shade); D(-1, y + 1, 1, 1, belly);
      B(4, y + 3, 2, 3, shade); B(6, y + 4, 1, 2, shade);
      D(4, y + 3, 2, 2, green); D(5, y + 3, 1, 1, leaf);
      for (let i = 0; i < 3; i++) {
        D(1 + i, y + 1 + i, 1, 3, shade); D(1 + i, y + 1 + i, 1, 1, leaf); D(1 + i, y + 2 + i, 1, 1, i === 1 ? belly : green);
      }
      B(4, y + 6, 2, 1, shade); D(4, y + 4, 1, 1, leaf);
      B(-1, y + 7, 2, 1, shade);
    }
    B(-1, 36, 1, 1, green); B(0, 36, 1, 1, leaf);
    D(1, 37, 2, 1, green); D(1, 37, 1, 1, leaf); D(3, 38, 1, 1, shade);
  } else if (what === 'snake') {                 // the staff of the god of healing, with his snake about it
    const bark = '#995331', cut = '#e19c58', scale = '#36907b', light = '#92d99b', shade = '#16463f', belly = '#ffda79';
    B(1, 7, 3, 39, bark); D(1, 7, 1, 37, cut); D(3, 7, 1, 39, '#522b20');
    for (const y of [8, 42]) { D(1, y, 3, 2, goldD); D(1, y, 2, 1, goldL); }
    // Its head is up above the staff, its throat in the light.
    B(2, 4, 5, 3, scale); B(7, 5, 1, 2, scale); B(0, 5, 2, 2, light);
    B(-2, 7, 3, 6, scale); D(-2, 8, 1, 4, light); D(0, 8, 1, 4, shade);
    D(2, 4, 4, 1, light); D(5, 5, 1, 1, '#17120f'); D(6, 5, 1, 1, goldL);
    D(4, 6, 4, 1, belly); B(8, 7, 1, 2, '#e44e31');
    // Twice round the staff. On the far side only the dark of the back shows.
    for (const y of [12, 24]) {
      B(-1, y + 1, 2, 2, scale);
      B(4, y + 2, 2, 8, shade); B(6, y + 3, 1, 6, scale);
      for (let i = 0; i < 3; i++) {
        D(2 * i, y + i, 2, 1, light); D(2 * i, y + i + 1, 2, 1, scale); D(2 * i, y + i + 2, 2, 1, belly);
      }
      B(-2, y + 9, 3, 4, scale); D(-2, y + 9, 3, 1, shade); D(-2, y + 11, 1, 2, light);
    }
    D(0, 36, 2, 1, light); D(1, 37, 3, 2, shade); D(2, 37, 2, 1, scale);
    B(4, 37, 2, 1, scale); B(6, 36, 1, 1, light);
  } else if (what === 'ladle') {                 // his ladle, the bowl of it up
    // The light on the lip and the deep copper of the bowl are those of the ladle in the yard.
    const copper = '#da9142', gleam = '#ffe193', dark = '#694037', bright = '#ffbf69', shaft = '#8c5328';
    B(0, 5, 6, 1, copper); B(-1, 6, 8, 1, bright); B(-2, 7, 10, 5, dark);
    B(-1, 12, 8, 2, dark); B(0, 14, 6, 1, dark); B(1, 15, 4, 2, copper);
    D(0, 5, 4, 1, gleam); D(0, 6, 6, 1, dark); D(-1, 7, 8, 2, '#40201b');
    D(-2, 7, 1, 2, gleam); D(-1, 7, 1, 1, bright); D(7, 7, 1, 2, copper); D(2, 8, 4, 1, '#994322');
    D(-2, 9, 10, 1, copper); D(-1, 9, 3, 1, gleam); D(0, 10, 6, 1, bright);
    D(-1, 10, 1, 3, '#aa552d'); D(0, 11, 5, 2, '#b75f30'); D(1, 13, 3, 1, '#8d452a');
    D(0, 11, 2, 1, bright); D(1, 12, 1, 1, copper); D(6, 10, 1, 2, '#8d452a');
    D(1, 15, 2, 1, gleam); D(4, 15, 1, 2, '#8d452a');
    // Two rivets hold the wooden handle in its socket.
    B(1, 17, 3, 23, shaft); D(1, 21, 1, 19, '#d48b49'); D(3, 21, 1, 19, '#502919');
    D(1, 17, 3, 4, dark); D(1, 17, 1, 4, copper); D(2, 17, 1, 1, gleam); D(2, 19, 1, 1, bright);
    D(1, 26, 1, 3, '#b97139'); D(2, 29, 1, 3, '#65301c');
    for (const y of [32, 35, 38]) {
      D(1, y, 3, 2, '#64291d'); D(1, y, 2, 1, '#ae4724'); D(1, y, 1, 1, '#ed9860');
    }
    B(0, 40, 5, 4, dark); B(1, 44, 3, 2, dark);
    D(0, 40, 4, 1, copper); D(0, 40, 2, 1, gleam); D(1, 41, 3, 3, shaft);
    D(1, 41, 1, 2, '#d48b49'); D(2, 42, 1, 1, gleam); D(1, 44, 2, 1, copper);
  } else if (what === 'staff') {                 // the staff he walks the roads with
    const oak = '#a36232', sun = '#edb766', grain = '#58301e', hide = '#733421', thong = '#c46634';
    // A crooked bough, worn pale where his hand goes over the bend.
    B(1, 3, 5, 1, sun); B(0, 4, 7, 2, oak); B(0, 6, 2, 5, oak);
    B(5, 6, 3, 3, oak); B(4, 9, 3, 1, oak); B(3, 10, 3, 1, oak); B(2, 11, 3, 32, oak);
    D(0, 4, 2, 1, goldL); D(0, 5, 1, 5, sun); D(1, 7, 1, 4, grain); D(2, 5, 3, 1, grain);
    D(5, 4, 1, 1, sun); D(6, 5, 1, 3, sun); D(7, 6, 1, 3, grain); D(6, 9, 1, 1, grain); D(5, 10, 1, 1, grain);
    D(4, 9, 1, 1, sun); D(3, 10, 1, 1, sun); D(2, 11, 1, 2, sun); D(4, 11, 1, 2, grain);
    D(2, 25, 1, 18, sun); D(4, 25, 1, 18, grain);
    // A loop for his wrist and a grip bound in leather.
    B(0, 13, 2, 2, hide); B(-1, 14, 1, 9, hide); B(0, 22, 2, 1, hide);
    D(0, 13, 2, 1, thong); D(-1, 14, 1, 5, thong); D(0, 22, 1, 1, thong);
    B(5, 13, 1, 12, grain); D(2, 13, 3, 12, hide);
    for (const y of [13, 23]) { D(2, y, 4, 2, goldD); D(2, y, 2, 1, goldL); }
    for (const y of [15, 18, 21]) { D(2, y, 2, 1, thong); D(4, y + 1, 1, 1, thong); D(2, y + 1, 1, 1, grain); }
    D(3, 27, 1, 4, grain); D(2, 30, 1, 2, oak); D(3, 35, 1, 3, '#814525');
    B(2, 43, 3, 3, ironD); D(2, 43, 1, 2, ironL); D(3, 43, 1, 2, iron);
  } else if (what === 'strigil') {               // what he works with, hung on its ring: the flask of oil, and the scraper
    const bronze = '#bf7834', lip = '#f4be58', hollow = '#874524', leather = '#643423', clay = '#b64d25', glaze = '#f89b43';
    B(1, 4, 4, 1, lip); B(0, 5, 1, 4, goldL); B(5, 5, 1, 4, bronze); B(1, 9, 4, 1, bronze);
    B(1, 5, 1, 1, goldL); B(4, 5, 1, 1, bronze);
    if (!F.empty) { B(2, 5, 2, 2, ironD); D(2, 5, 1, 1, ironL); }      // A peg through the ring.
    D(1, 4, 2, 1, goldL); D(1, 9, 1, 1, lip);
    // A stopper in the little flask, and a band of blue glaze round its belly.
    B(0, 9, 1, 4, leather); B(-1, 13, 4, 2, hollow); B(0, 15, 2, 1, bronze);
    B(-1, 16, 4, 1, glaze); B(-2, 17, 6, 5, clay); B(-1, 22, 4, 1, hollow);
    D(-1, 14, 4, 1, lip); D(0, 13, 2, 1, '#49271a'); D(-2, 17, 3, 2, glaze); D(-1, 17, 1, 1, goldL);
    D(3, 17, 1, 5, hollow); D(-2, 19, 6, 2, '#194757'); D(-2, 19, 4, 1, '#77c4c7'); D(0, 19, 1, 2, goldL);
    D(-1, 21, 2, 1, glaze); D(1, 16, 2, 1, clay);
    // His hand goes round the leather. The bright edge turns back under the flask.
    B(5, 9, 1, 2, leather); B(5, 11, 3, 10, leather);
    for (const y of [11, 19]) { D(5, y, 3, 2, bronze); D(5, y, 2, 1, goldL); }
    for (const y of [13, 16]) { D(5, y, 2, 1, '#cf7240'); D(6, y + 1, 2, 1, '#9a4927'); }
    B(5, 21, 3, 3, lip); B(6, 24, 3, 6, bronze); B(5, 30, 3, 3, bronze);
    B(3, 33, 4, 2, bronze); B(-1, 35, 6, 2, bronze); B(-2, 34, 2, 1, lip);
    D(6, 21, 1, 3, bronze); D(7, 21, 1, 3, hollow); D(6, 24, 1, 6, goldL); D(8, 24, 1, 6, hollow);
    D(5, 30, 1, 3, lip); D(7, 30, 1, 3, hollow); D(3, 33, 2, 1, goldL); D(5, 34, 2, 1, hollow);
    D(-1, 35, 4, 1, lip); D(0, 36, 4, 1, hollow); D(-2, 34, 1, 1, goldL);
  } else if (what === 'sword') {
    // The wooden sword from the box, with red wool knotted about the blade and cuts in the grip.
    const ash = '#e3bf81', edge = '#ffe4ad', grain = '#b47b41', knot = '#711c17';
    B(2, 4, 1, 1, edge); B(1, 5, 3, 2, ash); B(0, 7, 5, 22, ash);
    D(1, 5, 1, 2, edge); D(0, 7, 1, 22, edge); D(3, 6, 1, 1, grain); D(4, 7, 1, 22, grain);
    D(2, 6, 1, 4, grain); D(1, 15, 1, 6, grain); D(2, 20, 1, 5, grain); D(3, 17, 1, 3, edge); D(3, 25, 1, 3, woodL);
    B(-1, 11, 1, 2, red); B(5, 10, 2, 4, red); D(0, 11, 5, 2, red);
    D(0, 11, 4, 1, '#e65727'); D(2, 12, 4, 1, knot); D(5, 10, 1, 2, '#ff9551');
    B(7, 12, 1, 5, knot); B(8, 15, 1, 7, red); B(7, 17, 1, 8, red); B(6, 23, 1, 4, knot);
    B(6, 14, 1, 3, knot); D(7, 13, 1, 3, '#e65727'); D(8, 16, 1, 4, '#e65727'); D(7, 22, 1, 2, knot);
    B(-1, 29, 7, 1, gold); B(-2, 30, 9, 2, goldD); B(0, 32, 5, 1, woodD);
    D(-2, 30, 4, 1, goldL); D(1, 29, 2, 1, goldL); D(2, 30, 3, 1, gold); D(4, 31, 3, 1, woodD);
    B(1, 33, 3, 7, '#9a4c2e'); D(3, 33, 1, 7, '#522619'); D(1, 34, 1, 6, '#cb7645');
    for (const y of [33, 36, 38]) { D(1, y, 1, 1, ash); D(2, y + 1, 1, 1, woodD); }
    B(0, 40, 5, 2, goldD); B(1, 42, 3, 1, woodD); D(0, 40, 2, 1, goldL); D(2, 40, 2, 1, gold);
  } else if (what === 'tablets') {
    // A loop of red cord over the nail. Two brass hinges join the leaves of his account book.
    const rim = '#704125', lip = '#e49b56', wax = '#d9aa61', cut = '#77502c';
    B(1, 5, 3, 2, goldD); D(1, 5, 2, 1, goldL);
    for (let i = 0; i < 2; i++) {
      B(-i, 7 + i, 2, 1, '#f2623c'); B(3 + i, 7 + i, 2, 1, red);
    }
    for (const y of [9, 21]) {
      B(-2, y, 9, 11, rim);
      D(-2, y, 9, 1, lip); D(-2, y + 1, 1, 9, '#bb6d37'); D(6, y + 1, 1, 10, '#46201a');
      D(-1, y + 1, 7, 9, wax); D(-1, y + 1, 7, 1, '#c6924a'); D(-1, y + 9, 7, 1, '#ffda83');
      // Names on the left, what each man is owed on the right.
      D(0, y + 2, y === 9 ? 3 : 2, 1, cut); D(4, y + 2, 1, 1, cut);
      D(0, y + 5, y === 9 ? 2 : 3, 1, cut); D(4, y + 5, 1, 1, cut);
      D(0, y + 8, 5, 1, y === 9 ? cut : red);
    }
    for (const x of [-1, 4]) {
      B(x, 20, 2, 1, goldD); D(x, 19, 1, 3, gold); D(x, 19, 1, 1, goldL); D(x + 1, 21, 1, 1, goldD);
    }
    // When he is here the stylus is behind his ear.
    if (F.empty) {
      B(8, 13, 1, 16, '#e6dcc4'); B(7, 13, 1, 2, ironL);
      D(8, 13, 1, 1, ironD); D(8, 16, 1, 2, goldD); D(8, 25, 1, 3, '#cfc4a2'); D(8, 28, 1, 1, ironD);
    }
  } else if (what === 'note') {
    B(2, 5, 1, 1, ironD); B(1, 6, 1, 2, '#6b4526'); B(0, 8, 1, 2, '#6b4526'); B(3, 6, 1, 2, '#6b4526'); B(4, 8, 1, 2, '#6b4526'); B(-2, 10, 8, 11, wood); B(6, 12, 1, 9, '#e6dcc4');
    D(-1, 11, 6, 9, '#3a2a1c'); D(-2, 15, 8, 1, woodD); D(-2, 10, 8, 1, woodL); D(-2, 10, 1, 11, woodL); D(5, 11, 1, 10, woodD);
    D(0, 12, 4, 1, '#c8b07a'); D(0, 13, 3, 1, '#a8905e'); D(0, 17, 4, 1, '#c8b07a'); D(0, 18, 2, 1, '#a8905e'); D(6, 20, 1, 1, ironD);
    // The steward keeps the note of debt below his accounts. The seal of the Magistrate hangs from it.
    const paper = '#e5c785', light = '#fff1bd', edge = '#b0884d', ink = '#815329';
    D(2, 5, 1, 1, goldL); D(-1, 15, 1, 1, gold); D(4, 15, 1, 1, goldD);
    D(6, 12, 1, 2, gold); D(6, 18, 1, 2, woodL);
    for (const x of [0, 4]) B(x, 21, 1, 2, woodL);
    B(-1, 26, 8, 9, paper); D(-1, 26, 1, 9, light); D(6, 26, 1, 9, edge);
    for (const y of [23, 35]) {
      B(-2, y, 10, 3, paper); D(-2, y, 9, 1, light); D(7, y, 1, 3, ink);
      D(-2, y + 2, 9, 1, edge); D(-1, y + 1, 1, 1, ink); D(6, y + 1, 1, 1, edge);
    }
    D(0, 27, 5, 1, ink); D(0, 29, 3, 1, ink); D(4, 29, 1, 1, ink); D(0, 31, 4, 1, ink);
    D(4, 32, 1, 1, ink); D(2, 33, 4, 1, ink);
    D(0, 34, 1, 4, red); D(4, 34, 1, 4, red);
    B(0, 38, 5, 3, red); B(1, 41, 3, 1, '#731d17'); D(1, 37, 3, 1, '#d94028');
    D(0, 38, 1, 2, '#ed6035'); D(1, 38, 1, 1, '#ff9961'); D(2, 39, 2, 1, '#731d17'); D(4, 39, 1, 2, '#731d17');
  } else if (what === 'hammer') {                // the hammer of his forge
    // The flat face on the left, the narrow peen on the right and the warm light of the forge underneath.
    if (!F.empty) x += 2;      // Keep the striking face clear of the corner that shows his grade.
    const steel = '#8d9094', glint = '#f0f6f4', scale = '#363441', ash = '#d18a48', grain = '#884427';
    B(-3, 6, 3, 7, steel); B(0, 7, 1, 5, ironD); B(1, 5, 4, 9, scale);
    B(5, 6, 1, 7, ironD); B(6, 7, 2, 5, ironD); B(8, 8, 1, 3, iron);
    D(-3, 6, 3, 1, ironL); D(-3, 7, 1, 4, glint); D(-1, 7, 1, 5, ironD);
    D(-3, 11, 2, 1, '#ec9956'); D(-3, 12, 3, 1, scale); D(0, 7, 1, 1, ironL);
    D(1, 5, 4, 1, glint); D(1, 6, 4, 6, steel); D(1, 6, 1, 4, ironL);
    D(2, 8, 2, 3, scale); D(2, 8, 2, 1, grain); D(2, 8, 1, 1, ash);
    D(1, 12, 4, 1, '#c3663e'); D(1, 12, 2, 1, '#ffbe65');
    D(5, 6, 1, 1, ironL); D(6, 7, 2, 1, ironL); D(8, 8, 1, 1, glint);
    D(5, 12, 1, 1, scale); D(6, 11, 2, 1, scale); D(8, 10, 1, 1, ironD);
    // A strip of leather wound round the ash handle. The heel clears his shoulder.
    const grip = F.empty ? 30 : 23;
    B(1, 14, 3, grip - 14, grain); D(1, 15, 2, grip - 15, ash); D(1, 16, 1, 5, '#ffce85');
    D(2, 19, 1, 3, '#aa5c2e');
    B(1, grip, 4, 13, '#4b201a');
    for (let y = grip; y < grip + 12; y += 3) {
      D(1, y, 2, 2, '#963e26'); D(1, y, 1, 1, '#eb8842'); D(3, y + 1, 1, 2, '#782919');
    }
    B(0, grip + 13, 5, 2, grain); B(1, grip + 15, 3, 1, woodD);
    D(0, grip + 13, 4, 1, ash); D(1, grip + 13, 1, 1, '#ffce85');
  }
}

// What of the thing on his head is behind his head and his neck, and a woman's hair where it is gathered at her
// nape: laid before the neck, which is in front of it.
function folkBack(R, F, hair, hairD, team) {
  if (F.head === 'hood' || F.head === 'veil') {
    const K = clothOf(folkCol(F.headCol, team)), far = F.head === 'veil' ? 1 : 0;
    for (let y = 4; y < 41; y++) { const w = folkHoodW(y) + (y > 9 ? far : 0); R(24 - w, y, w * 2, 1, K.x); }
    if (far) {      // the folds of her veil in the shadow of her chin
      R(13, 24, 22, 16, '#514841'); R(13, 27, 1, 12, K.d); R(14, 31, 1, 8, K.x);
      R(16, 33, 1, 6, K.x); R(31, 33, 1, 6, '#3b332f'); R(34, 26, 1, 12, K.x);
    }
  } else if (F.woman && !(F.style === 2 && F.fall === 2)) { R(12, 25, 6, 9, hair); R(12, 26, 1, 6, hairD); R(30, 25, 6, 9, hairD); R(13, 34, 4, 1, hairD); R(31, 34, 4, 1, hairD); }
}
// How far a hood stands out either side of the middle of his head, on each row from its point down.
const folkHoodW = y => y < 5 ? 3 : y < 6 ? 6 : y < 7 ? 8 : y < 8 ? 10 : y < 12 ? 11 : y < 37 ? 12 : 13;

// Corvinus gathers the cloth over one shoulder. The dark border dips under its own weight.
function corvinusCloak(R, C, U, edge, pin) {
  const brass = shade(pin, 0.7), bright = mixHex(pin, '#fff8bc', 0.75);
  R(18, 40, 12, 3, U.m); R(21, 40, 6, 1, U.l); R(24, 41, 5, 1, U.d);
  R(15, 37, 4, 2, C.d); R(16, 37, 3, 1, C.l); R(13, 39, 6, 2, C.m); R(14, 39, 3, 1, C.l);
  R(29, 37, 5, 2, edge); R(30, 37, 3, 1, C.l); R(33, 38, 3, 2, C.d);
  for (let i = 0; i < 10; i++) {
    const x = 17 + i * 2, y = 42 - Math.floor(i * i / 17);
    R(x, y, 2, 3, i > 7 ? C.d : C.m); R(x, y, 2, 1, i > 7 ? C.m : C.l);
    R(x, y + 3, 2, 1, i > 6 ? edge : C.d);
  }
  for (let i = 0; i < 10; i++) {
    const y = 46 + i, x = 12 - (i >> 2);
    R(x, y, 2, 1, edge); R(x - 1, y, 1, 1, C.l);
    R(15, y, 1, 1, C.l); R(16, y, 1, 1, C.d);
    R(17 + i, y, 2, 1, C.d); R(19 + i, y, 1, 1, C.l);
  }
  R(27, 45, 5, 1, C.l); R(32, 44, 3, 1, C.l); R(35, 43, 2, 1, C.l);
  R(32, 45, 4, 1, C.d); R(36, 44, 2, 1, edge); R(38, 43, 2, 1, edge);
  R(9, 43, 2, 1, C.l); R(7, 44, 2, 1, C.l); R(6, 45, 3, 1, C.d);
  for (let i = 0; i < 26; i++) {
    const x = 17 + i, y = 44 + Math.round(i * (31 - i) / 35);
    R(x, y - 1, 1, 1, i > 19 ? C.m : C.l);
    R(x, y, 1, 3, edge); R(x, y + 1, 1, 1, i > 17 ? brass : pin);
    R(x, y + 3, 1, 1, C.x);
  }
  // A boss of black glass set in bronze, worn bright at the top.
  R(13, 41, 4, 7, C.x); R(11, 43, 8, 3, C.x); R(12, 42, 6, 5, U.x);
  R(13, 40, 3, 7, brass); R(12, 41, 5, 5, pin); R(11, 42, 7, 3, pin);
  R(13, 41, 3, 5, brass); R(12, 42, 5, 3, brass); R(13, 42, 3, 3, U.x);
  R(13, 40, 3, 1, bright); R(12, 41, 1, 1, bright); R(11, 42, 1, 2, bright);
  R(13, 42, 1, 1, C.l); R(14, 42, 1, 1, edge); R(15, 44, 1, 1, C.d);
  R(16, 45, 1, 1, brass); R(13, 45, 2, 1, pin); R(17, 44, 1, 1, bright);
}

// The green wool falls in folds from the weight of the pelt. The long locks lie out over its edge.
function feroxFur(R, C, U, deep, pin) {
  const hide = '#35221e', bone = '#e6dcc4';
  R(20, 40, 8, 4, U.m); R(23, 40, 5, 4, U.d);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const shadeC = side ? C.x : deep, lit = side ? C.m : C.l;
    for (let i = 0; i < 12; i++) {
      const y = 44 + i, x = 18 - Math.floor(i * 0.8);
      put(x, y, 2, 1, deep); put(x - 1, y, 1, 1, lit);
      put(6 + (i >> 2), y, 1, 1, shadeC); put(19 - (i >> 2), y, 1, 1, shadeC);
      put(21 - (i >> 2), y, 1, 1, lit); put(23, y, 1, 1, shadeC);
    }
    // Dark undercoat, then the lighter, sharp ends of the fur. The far shoulder is in shadow.
    const fur = side ? ['#472e23', '#69442e', '#906644', '#b68b59'] : ['#60402b', '#895d38', '#b68b59', '#e0bf88'];
    for (let x = 1; x < 22; x++) {
      const y = 36 + Math.floor(Math.abs(x - 16) / 2), end = 47 - Math.floor(x / 5) + (x + side) % 3;
      put(x, y + 1, 1, end - y - 1, hide); put(x, y, 1, end - y - 1, fur[0]);
    }
    for (const [x, y, n, lean] of [[3, 43, 5, 2], [6, 42, 6, 3], [8, 43, 4, 1], [11, 41, 6, 2], [14, 42, 4, 2], [15, 40, 5, 1], [18, 40, 4, -1], [20, 40, 5, 1],
      [6, 41, 3, 3], [9, 40, 4, 2], [12, 38, 4, 3], [14, 38, 5, 2], [16, 36, 4, 1], [19, 38, 3, -1]]) {
      const length = n + (side ? x % 3 - 1 : 0);
      for (let i = 0; i < length; i++) {
        const u = x - Math.round(lean * i / n), tip = i === length - 1;
        put(u, y + i, 1, 1, fur[tip ? 1 : i ? 2 : 3]);
        if (!tip) put(u + 1, y + i, 1, 1, i ? fur[1] : fur[2]);
        if (i === 1 || i === 2 && n > 4) put(u - 1, y + i, 1, 1, fur[1]);
      }
    }
    put(17, 41, 4, 2, hide); put(20, 42, 4, 2, hide);
    put(17, 41, 2, 1, pin); put(19, 42, 2, 1, '#af7951'); put(21, 43, 2, 1, '#81522d');
  }
  R(24, 47, 3, 3, deep); R(26, 49, 2, 2, C.x);
  // The tooth holding the two thongs together is capped in bronze.
  R(21, 43, 6, 4, hide); R(22, 42, 4, 3, pin); R(22, 42, 2, 1, '#ffe399'); R(24, 43, 2, 2, '#865328');
  R(22, 45, 4, 3, '#b49b74'); R(22, 45, 3, 3, bone); R(22, 45, 1, 2, '#fff4d3');
  R(23, 43, 1, 1, hide); R(23, 48, 3, 1, '#b49b74'); R(23, 48, 2, 1, bone); R(24, 49, 2, 1, bone); R(26, 49, 1, 1, '#b49b74');
}

// The heavy folds of Charun's hood fall across his shoulders. A bronze rim holds the bone.
function charunRobe(R, C, team, deep) {
  const light = clothOf(team).l;
  R(19, 37, 10, 3, C.x); R(17, 40, 14, 2, C.d); R(21, 40, 6, 1, C.m);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const lit = side ? C.m : C.l, cloth = side ? C.d : C.m, band = side ? deep : team;
    // The turned edge of the hood, down to the clasp.
    for (let i = 0; i < 10; i++) {
      const x = 12 + i, y = 36 + i;
      put(x, y, 1, 5, cloth); put(x, y, 1, 2, band); put(x, y + 2, 1, 1, side ? team : light);
      put(x, y + 5, 1, 2, C.x);
    }
    put(11, 38, 1, 3, lit); put(10, 41, 3, 1, lit); put(12, 42, 2, 1, lit); put(14, 43, 1, 1, lit);
    put(8, 44, 4, 1, cloth); put(9, 45, 5, 1, C.d); put(14, 46, 3, 1, C.x);
    put(8, 46, 2, 1, lit); put(7, 47, 1, 3, lit); put(6, 50, 1, 3, cloth);
    // A broad stripe on each of the two ends of the cloth.
    for (let y = 47; y < 56; y++) {
      const x = 14 - ((y - 47) >> 2);
      put(x - 3, y, 1, 1, C.x); put(x - 2, y, 2, 1, lit); put(x, y, 4, 1, band);
      put(x + 1, y, 1, 1, side ? team : light); put(x + 4, y, 1, 1, C.x);
    }
    put(20, 45, 4, 10, C.x); put(19, 47, 1, 6, side ? '#764421' : '#d49b50');
    put(20, 46, 1, 1, '#ebc47d'); put(20, 53, 1, 1, '#9c6336');
  }
  R(21, 45, 6, 1, '#d49b50'); R(21, 45, 2, 1, '#ffe7a6'); R(21, 54, 6, 1, '#97572e');
  disSkull(R, 20, 46);
}

// The steward's cloak gathers on a small gold eagle, in the blue of the Senator's house.
function philerosCloak(R, C, U, pin) {
  const light = '#fff0b0', bronze = '#a76d2a';
  R(20, 41, 8, 1, U.m); R(22, 40, 4, 1, U.l); R(21, 42, 6, 1, U.d);
  R(24, 41, 3, 1, U.d); R(24, 42, 1, 1, U.x);
  R(30, 39, 3, 1, C.l); R(29, 40, 3, 1, C.l); R(27, 41, 3, 1, C.m);
  R(33, 40, 2, 1, C.d); R(35, 41, 2, 2, C.d); R(37, 43, 1, 4, C.d); R(38, 47, 1, 5, C.d); R(39, 52, 1, 4, C.d);
  // The upper fold comes back up to the far shoulder. The narrow border falls across his chest.
  for (let i = 0; i < 20; i++) {
    const x = 17 + i, y = 42 + Math.min(i >> 1, Math.floor((19 - i) * 0.4)), hem = 45 + (i >> 1);
    R(x, y, 1, 1, i < 11 ? C.l : C.m); R(x, y + 1, 1, 1, i < 11 ? C.d : C.x);
    R(x, hem - 1, 1, 1, C.d); R(x, hem, 1, 1, i < 10 ? i % 6 === 2 ? light : pin : i % 4 === 0 ? pin : bronze); R(x, hem + 1, 1, 1, C.x);
  }
  R(37, 54, 2, 1, C.d); R(37, 55, 2, 1, bronze);
  for (let i = 0; i < 10; i++) {
    const x = 11 - (i >> 2);
    R(x, 46 + i, 1, 1, C.d); R(x + 1, 46 + i, 1, 1, C.l);
    R(14 + (i >> 2), 46 + i, 1, 1, C.x); R(15 + (i >> 2), 46 + i, 1, 1, C.m);
    R(17 + i, 46 + i, 1, 1, C.d);
  }
  R(15, 39, 3, 1, C.l); R(10, 42, 2, 1, C.l); R(8, 43, 2, 1, C.l);
  R(11, 41, 9, 4, C.x); R(12, 40, 7, 6, C.x); R(13, 45, 5, 2, C.x);
  R(12, 42, 7, 1, pin); R(13, 43, 5, 1, bronze); R(14, 44, 3, 1, pin);
  R(12, 41, 1, 1, light); R(18, 41, 1, 1, light); R(15, 41, 1, 4, light);
  R(14, 40, 2, 2, U.l); R(15, 41, 1, 1, '#21160f'); R(16, 41, 1, 1, pin);
  R(14, 45, 1, 1, bronze); R(16, 45, 1, 1, bronze);
}

// The scout keeps his roll of names on the strap that crosses his cloak.
function scoutCloak(R, C, U, pin) {
  const light = '#fff0b0', bronze = '#8c5727', leather = '#754026', seam = '#c68449';
  R(21, 41, 6, 2, U.m); R(22, 40, 4, 1, U.l); R(25, 41, 2, 2, U.d);
  R(17, 39, 2, 1, C.l); R(19, 40, 2, 1, C.l); R(28, 40, 3, 1, C.l);
  // The cloth falls away from the ring on his shoulder.
  for (let i = 0; i < 10; i++) {
    const x = 12 - (i >> 2), y = 46 + i;
    R(x, y, 1, 1, C.d); R(x + 1, y, 1, 1, C.l);
    R(15 + (i >> 2), y, 1, 1, C.x); R(16 + (i >> 2), y, 1, 1, C.l);
    R(18 + i, y, 2, 1, C.d); R(18 + 2 * i, 43 + (i >> 1), 2, 1, C.l);
    R(18 + 2 * i, 44 + (i >> 1), 2, 1, C.x);
  }
  R(35, 45, 1, 5, C.d); R(36, 50, 1, 6, C.d); R(37, 48, 1, 6, C.x);
  R(12, 41, 7, 4, C.x); R(13, 40, 5, 6, C.x);
  R(13, 41, 5, 3, pin); R(14, 40, 3, 5, pin); R(14, 41, 3, 3, C.d);
  R(14, 40, 3, 1, light); R(13, 41, 1, 2, light); R(14, 44, 3, 1, bronze);
  R(13, 43, 2, 1, light); R(15, 42, 1, 1, light); R(16, 41, 1, 1, light);
  for (let y = 40; y < 56; y++) {
    const x = 31 - Math.round((y - 40) * 0.8);
    R(x, y, 5, 1, '#40251b'); R(x + 1, y, 3, 1, leather); R(x + 1, y, 1, 1, seam);
    if (y % 3 === 0) R(x + 3, y, 1, 1, '#da9a55');
  }
  // The coiled end of the scroll and the red thread round it.
  for (let i = 0; i < 7; i++) {
    const x = 28 + (i >> 1), y = 41 + i;
    R(x - 1, y, 6, 1, '#58301e'); R(x + 2, y, 2, 1, '#c9c0aa'); R(x, y, 2, 1, '#f2ecd8');
  }
  R(28, 40, 4, 1, '#fff5ce'); R(29, 41, 3, 2, '#bb8c56'); R(30, 41, 2, 1, '#765032');
  R(29, 44, 3, 1, '#9c3120'); R(32, 43, 2, 1, '#9c3120'); R(29, 44, 2, 1, '#ea7040');
  R(32, 44, 1, 2, '#b64020'); R(33, 45, 1, 1, '#9c3120'); R(34, 46, 2, 1, '#9c3120');
}

// What he wears, over the shoulders as they are painted. (shw: how far his shoulders go either side of his middle
// on a row; team: the colour of his house.)
function folkDress(R, F, shw, team, teamD) {
  const col = c => folkCol(c, team), kind = F.dress, gold = '#e8b545', goldL = '#fff0b0', goldD = '#b6832c';
  const C = clothOf(col(F.cloth)), U = F.under ? clothOf(col(F.under)) : C;
  // one row of a cloth lying on him, from x0 as far as x1: lit as he is, from the left (grow: how far it stands out from him)
  const row = (y, x0, x1, K, grow) => {
    const w = shw(y) + (grow || 0), a = 24 - w, b = 24 + w, S = (p, q, c) => { p = Math.max(p, x0, a); q = Math.min(q, x1, b); if (q > p) R(p, y, q - p, 1, c); };
    S(a, b, K.m); S(a, a + 1, K.d); S(b - 6, b, K.d); S(b - 2, b, K.x);
    // The light follows the turn of the near shoulder. A pleat opens as the cloth falls down the arm.
    if (y < 46) {
      const rise = shw(y) - shw(y - 1);
      S(a + 1, a + 3 + rise, K.l); S(b - 4 - rise, b - 1, K.m);
    } else {
      const turn = Math.min(3, (y - 45) >> 1);
      S(a + 1, a + 3, K.l);
      S(a + 7 - turn, a + 8 - turn, K.d); S(a + 6 - turn, a + 7 - turn, K.l);
      S(b - 7 + turn, b - 4 + turn, K.d); S(b - 8 + turn, b - 7 + turn, K.x);
      if (y < 53) S(b - 6 + turn, b - 5 + turn, K.m);
    }
  };
  // a garment from the row y0 down, with a neck cut in it: open(y) is how far either side of his middle his skin shows on a row
  const body = (K, y0, open, grow) => { for (let y = y0; y < 56; y++) { const o = Math.max(0, open(y)); if (o) { row(y, 0, 24 - o, K, grow); row(y, 24 + o, 48, K, grow); R(24 - o - 1, y, 1, 1, K.d); R(24 + o, y, 1, 1, K.x); } else row(y, 0, 48, K, grow); } };
  // the folds of it: lines of shade falling from the shoulders, each with the light beside it on the side of the light
  const folds = (K, y0) => {
    for (let i = 0; y0 + i < 56; i++) { const y = y0 + i; R(13 + (i >> 2), y, 1, 1, K.d); R(12 + (i >> 2), y, 1, 1, K.l); R(34 - (i >> 2), y, 1, 1, K.x); if (i > 1) { R(18 + (i >> 3), y, 1, 1, K.d); R(29 - (i >> 3), y, 1, 1, K.x); } }
  };
  // a great cloth over his left shoulder and down across him (from the right of the picture), its edge in a colour of
  // its own if it has one, and its folds fanning down from where it is gathered on the shoulder
  const drape = (K, edge, x0, slope) => {
    const xd = y => Math.round(x0 - (y - 38) * slope), ray = (y, to) => Math.round(35 - (35 - to) * (y - 37) / 18);
    R(30, 37, 4, 1, K.l); R(33, 37, 2, 1, K.m);                                                    // (it lies thick on the shoulder)
    for (let y = 38; y < 56; y++) {
      const x = xd(y), w = shw(y) + 1, a = 24 - w, b = 24 + w;
      row(y, Math.max(x, a), 48, K, 1);
      if (x >= a) { R(x - 1, y, 1, 1, U.x); if (edge) { R(x, y, 3, 1, edge); R(x, y, 1, 1, mixHex(edge, '#ffffff', 0.25)); R(x + 3, y, 1, 1, K.l); } else { R(x, y, 2, 1, K.l); R(x + 2, y, 1, 1, K.d); } }
      if (y > 40) for (const [to, c, lit] of [[17, K.d, 1], [26, K.d, 0], [33, K.x, 0]]) { const fx = ray(y, to); if (fx > x + 4 && fx < b - 1 && (to < 30 || y > 43)) { R(fx, y, 1, 1, c); if (lit) R(fx - 1, y, 1, 1, K.l); } }
      if (F.wall === 'fasces' && y > 41) {
        R(x + 3, y, 1, 1, F.edge); R(x + 4, y, 1, 1, '#511a3a'); R(x + 5, y, 1, 1, K.l);
        R(x + 7, y, 1, 1, '#ad7291');
      }
      if (F.wall === 'snake' && y > 40) {
        // A white cord sewn down the green border of the medicus's cloak.
        R(x + 1, y, 4, 1, '#224a43'); R(x + 2, y, 2, 1, edge);
        R(x + 2 + (y % 4 < 2 ? 1 : 0), y, 1, 1, U.m); R(x + 5, y, 1, 1, K.l);
      }
      // A band of paired leaves woven into the hem.
      if (F.wall === 'serpent' && y >= 40) {
        R(x + 1, y, 4, 1, K.x);
        R(x + 2, y, 2, 1, K.d); R(x + 5, y, 1, 1, K.l);
        if (y % 4 !== 3) R(x + 2 + (y & 1), y, 1, 1, y % 4 ? '#d6bd76' : '#f7df96');
        if (y > 44) R(x + 8, y, 1, 1, K.d);
      }
      if (F.sign === 'eagle' && y > 39) {
        // A thread of gold runs along the blue border of Aquila's toga.
        R(x + 3, y, 1, 1, teamD); R(x + 4, y, 2, 1, y % 4 ? gold : goldL);
        R(x + 6, y, 1, 1, K.l);
      }
      // Two black bands on Vibia's yellow hem, a few stitches picking up the light.
      if (F.sign === 'wasp' && y > 43) {
        R(x + 4, y, 2, 1, team); R(x + 6, y, 1, 1, C.m); R(x + 7, y, 1, 1, teamD);
        if (y % 3 === 0) R(x + 1, y, 1, 1, K.l);
      }
    }
  };
  const tunicNeck = y => y < 39 ? 99 : y < 44 ? [8, 6, 5, 4, 2][y - 39] : 0, highNeck = y => y < 38 ? 99 : y < 42 ? [7, 6, 5, 3][y - 38] : 0;

  if (kind === 'tunic') {
    body(C, 39, tunicNeck); R(22, 44, 4, 1, C.d); folds(C, 44);
    if (F.wall === 'sword') {
      // The grey wool of the White Temple, turned under at the neck and darned at the shoulder.
      const yarn = '#dbd1b8';
      for (let side = 0; side < 2; side++) {
        const put = (x, y, w, h, tone) => R(side ? 48 - x - w : x, y, w, h, tone);
        for (let y = 39; y <= 44; y++) {
          const x = 24 - tunicNeck(y);
          put(x - 2, y, 2, 1, C.x); put(x - 3, y + 1, 2, 1, side ? C.m : C.l);
          put(x - 4, y + 2, 2, 1, C.d);
        }
        put(10, 42, 2, 1, C.l); put(8, 43, 2, 1, C.l); put(7, 44, 1, 3, C.d);
        put(6, 47, 1, 5, C.d); put(9, 45, 1, 3, side ? C.d : C.l);
        for (let y = 47; y < 56; y++) {
          const x = 21 - ((y - 47) >> 1);
          put(x, y, 1, 1, C.d); put(x - 1, y, 1, 1, side ? C.m : C.l);
        }
      }
      R(22, 45, 4, 1, C.l); R(22, 46, 4, 1, C.d); R(23, 47, 2, 3, C.x); R(23, 47, 1, 2, yarn);
      R(10, 48, 1, 2, C.l); R(11, 49, 1, 1, C.d); R(9, 50, 1, 1, C.d);
      R(15, 45, 2, 1, C.l); R(17, 46, 1, 1, C.l); R(20, 54, 1, 2, C.d);
      R(31, 45, 6, 5, C.d); R(32, 46, 4, 3, C.m); R(33, 47, 3, 1, C.d);
      for (const x of [31, 33, 35]) { R(x, 45, 1, 2, C.l); R(x + 1, 49, 1, 2, C.l); }
    }
    if (F.edge) { const e = col(F.edge); for (let y = 39; y < 44; y++) { const o = tunicNeck(y); R(24 - o - 2, y, 2, 1, e); R(24 + o, y, 2, 1, shade(e, 0.75)); } R(21, 44, 6, 1, e); R(24, 44, 3, 1, shade(e, 0.75)); }      // a band of colour at the neck of it
    if (F.wall === 'tablets') {
      // The purple stripes on his linen turn with the folds. Gold stitches pick out the middle of each.
      const silk = clothOf(F.edge);
      for (let side = 0; side < 2; side++) {
        const put = (x, y, w, h, c) => R(side ? 48 - x - w : x, y, w, h, c);
        put(10, 42, 2, 1, side ? C.d : C.l); put(9, 43, 1, 4, C.d);
        put(8, 47, 1, 5, C.d); put(10, 46, 1, 3, side ? C.d : C.l);
        for (let y = 40; y < 56; y++) {
          const x = y < 42 ? 14 : y < 46 ? 13 : y < 52 ? 12 : 11;
          put(x - 1, y, 1, 1, side ? C.d : C.l);
          put(x, y, 3, 1, side ? silk.d : silk.m); put(x, y, 1, 1, side ? silk.m : silk.l);
          put(x + 2, y, 1, 1, side ? silk.x : silk.d);
          put(x + 3, y, 1, 1, side ? C.d : C.l);
          if (y % 5 === 2) put(x + 1, y, 1, 1, side ? '#b0825e' : '#efc576');
        }
        put(17, 43, 2, 1, C.l); put(19, 44, 2, 1, C.d);
        put(20, 46, 1, 4, C.l); put(21, 47, 1, 3, C.d);
        put(21, 51, 1, 3, C.l); put(22, 50, 1, 5, C.d);
      }
      R(21, 45, 6, 1, C.d); R(23, 44, 2, 3, goldD); R(23, 44, 2, 1, goldL); R(23, 45, 1, 1, gold);
    }
    if (F.wall === 'rudis') {
      // The red tunic with its gold stripe is the one he wears out among the posts of the yard.
      const brass = '#ba7730', glint = '#ffdb88', leather = '#61301f', dark = '#321b18';
      R(11, 41, 3, 1, C.l); R(9, 42, 2, 1, C.l); R(8, 43, 1, 3, C.l);
      R(7, 46, 1, 6, C.d); R(8, 50, 1, 6, C.l); R(11, 51, 1, 4, C.d);
      R(14, 46, 2, 1, C.d); R(16, 47, 1, 4, C.l); R(19, 50, 1, 5, C.d);
      R(36, 42, 2, 1, C.m); R(37, 43, 1, 3, C.d); R(38, 46, 1, 6, C.x);
      R(37, 48, 1, 5, C.d); R(36, 46, 1, 4, C.l); R(35, 50, 1, 3, C.d);
      R(22, 45, 4, 1, C.x); R(20, 44, 2, 1, C.d); R(26, 44, 2, 1, C.d);
      for (let y = 40; y < 56; y++) {
        const x = 32 - ((y - 40) >> 3);
        R(x - 1, y, 5, 1, C.x); R(x, y, 3, 1, brass); R(x, y, 2, 1, F.edge);
        if (y % 4 < 2) R(x, y, 1, 1, glint);
      }
      // He still wears a fighter's strap, with studs on either side of the crossed swords of the school.
      const strap = [dark, '#af683a', leather, leather, dark, C.x];
      for (let i = 0; i < 15; i++) {
        const x = 10 + i * 2, y = 41 + i;
        for (let j = 0; j < strap.length && y + j < 56; j++) R(x, y + j, 3, 1, strap[j]);
      }
      for (const [x, y] of [[11, 43], [16, 46], [30, 53]]) {
        R(x, y, 2, 2, brass); R(x, y, 1, 1, glint);
      }
      R(18, 48, 13, 6, dark); R(20, 46, 9, 9, dark); R(22, 45, 5, 11, dark);
      R(19, 48, 11, 5, brass); R(20, 47, 9, 7, brass); R(22, 46, 5, 9, brass);
      R(22, 46, 5, 1, glint); R(20, 47, 2, 1, glint); R(19, 48, 1, 4, glint);
      R(20, 49, 9, 3, dark); R(21, 48, 7, 5, dark); R(22, 47, 5, 7, dark);
      for (let side = 0; side < 2; side++) {
        const d = side ? -1 : 1;
        for (let j = -3; j <= 1; j++) R(24 + d * j, 50 + j, 1, 1, side ? '#ffeec8' : '#beb9ae');
        R(24 + d * 3, 51, 1, 1, F.edge); R(24 + d * 2, 52, 1, 1, gold); R(24 + d, 53, 1, 1, F.edge);
        R(24 + d * 3, 53, 1, 1, goldL);
      }
    }
  } else if (kind === 'drape') {
    body(U, 39, tunicNeck); R(22, 44, 4, 1, U.d);
    if (F.stripe) { const p = '#7a2a5a'; for (let y = 41; y < 56; y++) { R(17 - (y > 47 ? 1 : 0), y, F.stripe, 1, p); R(17 - (y > 47 ? 1 : 0), y, 1, 1, mixHex(p, '#ffffff', 0.22)); } }      // the purple down his tunic: broad, of a senator
    for (let i = 0; i < 10; i++) R(12 + (i >> 2), 45 + i, 1, 1, U.d);
    if (F.wall === 'snake') {
      R(13, 41, 4, 1, U.l); R(11, 42, 3, 1, U.l); R(9, 43, 2, 1, U.l);
      for (let i = 0; i < 7; i++) {
        R(14 + (i >> 1), 42 + i, 1, 1, U.d); R(13 + (i >> 1), 42 + i, 1, 1, U.l);
        R(10 - (i >> 2), 44 + i, 1, 1, U.d); R(9 - (i >> 2), 44 + i, 1, 1, U.l);
      }
    }
    const brass = '#c18d48';
    if (F.wall === 'serpent') {
      // The strap of his bag of instruments crosses the linen and disappears under the green cloak.
      const leather = '#81452b', seam = '#c4834a';
      for (let i = 0; i < 10; i++) {
        const x = 10 + (i >> 1), y = 41 + i;
        R(x, y, 5, 1, '#502f22'); R(x + 1, y, 3, 1, leather); R(x + 1, y, 1, 1, seam);
      }
      R(11, 44, 5, 1, brass); R(11, 44, 2, 1, goldL); R(15, 45, 1, 3, goldD);
      R(12, 45, 1, 3, brass); R(12, 47, 4, 1, goldD); R(14, 44, 1, 2, goldL);
      R(17, 41, 1, 3, U.d); R(18, 43, 2, 1, U.l); R(19, 44, 2, 1, U.d);
      R(8, 44, 1, 4, U.l); R(9, 47, 1, 3, U.d); R(7, 49, 1, 5, U.l);
    }
    drape(C, F.edge ? col(F.edge) : null, 31, 1.35);
    if (F.wall === 'snake') {
      // A sprig of the same flowering herb he holds in the villa, tucked through a brass ring.
      R(35, 42, 1, 5, C.d); R(36, 46, 1, 6, C.x); R(35, 49, 1, 7, C.l);
      R(28, 42, 6, 4, C.x); R(29, 41, 4, 6, C.x);
      R(28, 42, 6, 3, brass); R(29, 41, 4, 5, gold); R(29, 41, 3, 1, goldL); R(28, 42, 1, 2, goldL);
      R(29, 42, 4, 3, '#203c2d'); R(30, 41, 1, 5, '#789540'); R(31, 43, 2, 1, '#b8d677');
      R(27, 40, 2, 2, '#507030'); R(28, 41, 2, 2, '#789540'); R(27, 40, 2, 1, '#b8d677');
      R(31, 40, 3, 2, '#507030'); R(32, 40, 2, 1, '#b8d677'); R(31, 41, 2, 1, '#789540');
      R(29, 38, 3, 3, '#66375d'); R(28, 39, 5, 1, '#aa7aba'); R(29, 38, 3, 1, '#e2a5dd');
      R(29, 39, 1, 1, '#f6ceef'); R(30, 39, 1, 1, goldL);
    }
    if (F.wall === 'serpent') {
      // A green stone in a brass clasp gathers the cloth at his shoulder.
      R(30, 38, 3, 1, C.l); R(34, 40, 2, 1, C.d); R(36, 41, 1, 3, C.d);
      R(37, 44, 1, 4, C.x); R(36, 48, 1, 5, C.d); R(34, 50, 1, 6, C.l);
      R(28, 42, 6, 6, C.x); R(27, 43, 8, 4, C.x); R(29, 41, 4, 1, goldD);
      R(28, 42, 6, 4, brass); R(29, 46, 4, 1, goldD); R(29, 41, 3, 1, goldL);
      R(28, 42, 1, 3, goldL); R(29, 43, 4, 2, '#244742'); R(30, 42, 2, 4, '#244742');
      R(30, 43, 2, 2, '#558d74'); R(30, 43, 1, 1, '#b4edbc'); R(32, 45, 1, 1, gold);
    }
    if (F.wall === 'fasces') {
      // The toga lies in a roll on his shoulder, with the scales of the court in gold on the purple.
      R(13, 43, 3, 1, U.d); R(11, 44, 3, 1, U.l); R(9, 45, 2, 1, U.l); R(8, 46, 1, 4, U.d);
      R(9, 47, 1, 4, U.l); R(10, 51, 1, 2, U.l); R(15, 44, 1, 4, U.l); R(16, 42, 1, 5, U.d);
      R(29, 38, 5, 2, F.edge); R(33, 39, 3, 2, '#511a3a'); R(36, 41, 2, 1, C.l);
      R(37, 43, 2, 2, C.d); R(38, 45, 2, 3, C.m); R(37, 48, 1, 5, C.l); R(36, 53, 1, 3, C.l);
      R(27, 43, 11, 5, C.x); R(29, 41, 7, 9, C.x);
      R(26, 42, 11, 5, goldD); R(27, 41, 9, 7, gold); R(28, 40, 7, 9, goldD); R(29, 39, 5, 1, goldL);
      R(27, 42, 9, 5, '#541638'); R(28, 41, 7, 7, '#541638'); R(29, 40, 5, 1, F.edge);
      R(26, 42, 1, 3, goldL); R(28, 40, 1, 1, goldL); R(36, 45, 1, 2, '#713b22'); R(28, 48, 7, 1, '#a2682b');
      R(31, 41, 1, 6, gold); R(28, 42, 7, 1, goldL); R(30, 47, 3, 1, gold);
      for (const x of [28, 34]) {
        R(x, 43, 1, 2, goldD); R(x - 1, 45, 3, 1, goldL); R(x, 46, 1, 1, gold);
      }
    }
    if (F.sign === 'eagle') {
      // The tunic gathers on one shoulder. The broad purple stripe disappears beneath the toga.
      R(15, 40, 3, 1, U.l); R(14, 41, 3, 1, U.l); R(11, 42, 5, 1, U.l); R(10, 43, 2, 1, U.d);
      R(9, 44, 1, 4, U.d); R(10, 44, 1, 5, U.l); R(11, 49, 1, 2, U.l);
      R(15, 44, 1, 4, U.l); R(16, 41, 1, 5, U.d); R(19, 41, 1, 5, '#511c3c');
      R(30, 38, 4, 1, teamD); R(30, 38, 2, 1, team); R(29, 39, 5, 1, team); R(32, 39, 3, 1, teamD);
      R(35, 40, 2, 1, C.l); R(37, 41, 1, 2, C.l); R(38, 43, 1, 3, C.d);
      R(39, 46, 1, 4, C.d); R(36, 47, 1, 6, C.l); R(35, 53, 1, 3, C.l);
    }
  } else if (kind === 'cloak' || kind === 'robe') {
    const robe = kind === 'robe', neck = robe ? y => y < 37 ? 99 : y < 40 ? [5, 4, 2][y - 37] : 0 : highNeck;
    body(C, robe ? 37 : 38, neck, 1);
    if (robe) charunRobe(R, C, team, teamD);
    else if (F.sign === 'raven') corvinusCloak(R, C, U, teamD, F.pin);
    else if (F.fur) feroxFur(R, C, U, teamD, F.pin || gold);
    else if (F.wall === 'note') philerosCloak(R, C, U, F.pin);
    else if (F.wall === 'staff') scoutCloak(R, C, U, F.pin);
  } else if (kind === 'stola') {
    const neck = y => y < 40 ? 99 : y < 47 ? [9, 8, 7, 6, 5, 3, 1][y - 40] : 0;
    body(C, 40, neck); folds(C, 46); R(23, 47, 2, 1, C.d);
    const p = F.pin || gold;
    if (F.head !== 'veil') for (const x of [24 - shw(42) + 2, 24 + shw(42) - 4]) { R(x, 41, 2, 2, p); R(x, 41, 1, 1, mixHex(p, '#ffffff', 0.5)); }      // pinned on either shoulder
    if (F.shawl) {
      const wasp = F.sign === 'wasp';
      drape(clothOf(col(F.shawl)), wasp ? C.m : null, 30, 1.2);
      if (wasp) {
        // The clasp on one shoulder and a small gold button on the other.
        R(29, 40, 6, 1, teamD); R(28, 42, 9, 2, teamD); R(31, 45, 3, 2, teamD);
        folkWasp(R, 28, 39);
        R(11, 41, 4, 4, C.x); R(11, 41, 3, 3, goldD); R(11, 41, 2, 2, p); R(11, 41, 1, 1, goldL);
        R(12, 42, 1, 1, C.m); R(13, 43, 1, 1, p);
        R(14, 46, 1, 6, C.d); R(11, 46, 1, 8, C.l);
        for (let i = 0; i < 6; i++) R(15 + i, 40 + i, 1, 1, i % 2 ? goldD : goldL);
      }
    }
    if (F.head === 'veil') {
      const V = clothOf(col(F.headCol));
      for (let y = 37; y < 56; y++) {
        const a = Math.min(11, 23 - shw(y)), n = y < 44 ? 14 : y < 50 ? 16 : 15;
        R(a, y, n - a, 1, V.m); R(a, y, 1, 1, V.l); R(n - 1, y, 1, 1, V.d);
        R(48 - n, y, n - a, 1, V.d); R(48 - n, y, 1, 1, V.x); R(46 - a, y, 2, 1, V.x);
        if (y < 41) { R(13, y, 1, 1, V.l); R(34, y, 1, 1, V.d); }
        if (y > 43) {
          const fold = a + 3 + ((y - 44) >> 3);
          R(fold, y, 1, 1, V.d); R(fold + 1, y, 2, 1, V.l); R(46 - fold, y, 1, 1, V.m);
          // The gold thread turns round each little red stitch below the pins.
          const stitch = y % 4 === 2;
          R(n - 3, y, 1, 1, stitch ? '#ba3629' : '#bc9258'); R(50 - n, y, 1, 1, stitch ? '#911e1b' : '#86653e');
          if (stitch) { R(n - 4, y, 1, 1, '#bc9258'); R(51 - n, y, 1, 1, '#86653e'); }
        }
      }
      // The veil is pinned over the blue stola. The silver wings rise as they do in the temple gable.
      for (let side = 0; side < 2; side++) {
        const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
        const silver = side ? '#8d9ab4' : p, gleam = side ? p : '#fffdf0';
        put(11, 42, 5, 3, C.x); put(12, 41, 3, 5, C.x);
        put(11, 42, 5, 2, silver); put(12, 41, 3, 4, silver); put(12, 41, 2, 1, gleam);
        put(13, 42, 1, 2, C.m); put(12, 43, 1, 1, gleam); put(14, 43, 1, 1, C.l);
        for (let y = 41; y < 47; y++) put(23 - neck(y), y, 1, 1, C.l);
        put(17, 45, 1, 6, C.d); put(18, 52, 1, 4, C.l);
        put(17, 47, 3, 1, silver); put(18, 48, 3, 1, silver); put(20, 49, 2, 1, silver);
        put(18, 50, 2, 1, silver); put(20, 51, 2, 1, silver);
      }
      R(22, 49, 4, 4, C.d); R(23, 49, 2, 1, goldL); R(22, 50, 1, 2, gold);
      R(25, 50, 1, 2, goldD); R(23, 52, 2, 1, goldD);
    }
  } else if (kind === 'apron') {
    const linen = F.wall === 'ladle', top = linen ? 43 : 45;
    if (F.under) { body(U, 39, tunicNeck); folds(U, 44); }
    for (let y = top; y < 56; y++) { R(14, y, 20, 1, y === top ? C.l : C.m); R(28, y, 6, 1, C.d); R(14, y, 1, 1, C.d); if (y > top) R(15, y, 2, 1, C.l); R(33, y, 1, 1, C.x); }      // the bib of it
    for (let y = top - 1; y >= 38; y--) {
      const d = Math.round((44 - y) * 0.6);
      R(15 + d, y, 2, 1, C.m); R(15 + d, y, 1, 1, C.l); R(31 - d, y, 2, 1, C.d); R(32 - d, y, 1, 1, C.x);
    }
    if (linen) {
      // The straps are buttoned to the bib. A red check runs between the buttons.
      R(19, 44, 10, 2, '#e4af85');
      for (let x = 19; x < 29; x += 2) R(x, x % 4 === 3 ? 44 : 45, 2, 1, F.edge);
      for (const x of [16, 30]) {
        R(x - 1, 42, 4, 4, C.x); R(x - 1, 42, 3, 3, C.m);
        R(x, 43, 2, 2, '#9e542a'); R(x, 43, 2, 1, gold); R(x, 43, 1, 1, goldL);
      }
      R(15, 48, 13, 1, F.edge); R(28, 48, 5, 1, '#742d1d');
      R(19, 50, 1, 4, C.d); R(20, 51, 1, 4, C.l); R(26, 51, 2, 1, C.d); R(27, 52, 1, 4, C.d);
      R(30, 50, 1, 5, C.x); R(31, 50, 1, 3, C.m);
      // Flour on the shoulder of his tunic.
      R(11, 42, 3, 1, U.l); R(9, 43, 2, 1, U.l); R(9, 46, 1, 6, U.d); R(8, 45, 1, 5, U.l);
      R(11, 43, 2, 1, C.m); R(10, 44, 1, 1, C.m); R(12, 46, 1, 1, C.m); R(10, 48, 1, 1, C.d);
      R(35, 43, 2, 1, U.l); R(37, 44, 1, 4, U.d); R(38, 48, 1, 5, U.x);
    } else {
      // Thick hide over his yard tunic. Two copper rivets hold the straps to the turned edge.
      const leather = '#855039', worn = '#bd7947', copper = '#d77335';
      R(10, 42, 4, 1, U.l); R(8, 43, 2, 1, U.l); R(7, 44, 1, 5, U.l);
      R(8, 46, 1, 8, U.d); R(11, 48, 1, 5, U.l); R(12, 49, 1, 7, U.d);
      R(35, 42, 2, 1, U.d); R(37, 43, 1, 5, U.d); R(38, 47, 1, 7, U.x);
      R(22, 44, 4, 1, U.d); R(14, 45, 20, 2, leather); R(17, 45, 13, 1, worn);
      for (let i = 0; i < 7; i++) {
        const x = 18 - (i >> 1);
        R(x, 38 + i, 1, 1, leather); R(47 - x, 38 + i, 1, 1, C.l);
      }
      for (const x of [15, 30]) {
        R(x - 1, 44, 5, 5, C.x); R(x, 44, 3, 4, leather); R(x, 45, 3, 2, copper); R(x + 1, 44, 1, 1, copper);
        R(x, 45, 2, 1, '#ffca78'); R(x, 45, 1, 1, goldL); R(x + 2, 46, 1, 1, '#903f22'); R(x + 1, 47, 1, 1, '#903f22');
      }
      // The leather is scored where the hot scale has flown off the iron.
      for (let x = 19; x < 29; x += 3) R(x, 47, 2, 1, worn);
      R(15, 49, 1, 7, leather); R(32, 49, 1, 7, C.l);
      R(18, 50, 1, 3, C.l); R(19, 52, 1, 4, C.x); R(27, 49, 1, 6, C.x); R(28, 51, 1, 4, C.m);
      R(21, 51, 3, 1, C.x); R(22, 50, 2, 1, leather); R(24, 49, 1, 1, worn);
      R(25, 53, 1, 1, leather); R(23, 55, 1, 1, C.l); R(30, 50, 1, 2, C.x);
    }
  } else if (kind === 'towel') {
    body(U, 38, highNeck, 1);
    // The neck and the short folds at the shoulders of his blue tunic.
    R(20, 42, 8, 1, U.d); R(21, 43, 6, 1, U.l);
    R(22, 45, 1, 4, U.l); R(23, 45, 1, 5, U.d); R(24, 50, 1, 4, U.d); R(25, 48, 1, 3, U.l);
    R(10, 42, 4, 1, U.l); R(8, 43, 3, 1, U.l); R(34, 42, 3, 1, U.d);
    for (let i = 0; i < 10; i++) {
      const x = 11 - (i >> 2);
      R(x, 45 + i, 1, 1, U.d); R(x - 1, 45 + i, 1, 1, U.l); R(47 - x, 45 + i, 1, 1, U.x);
    }
    // A towel across the nape, pulled a little lower on the far side.
    for (let side = 0; side < 2; side++) {
      const put = (x, y, w, h, c) => R(side ? 48 - x - w : x, y, w, h, c);
      const linen = side ? C.d : C.m, light = side ? C.m : C.l, dark = side ? C.x : C.d;
      const blue = side ? U.d : F.edge, end = side ? 53 : 48;
      for (let y = 38; y <= 42; y++) {
        const x = 17 - (y - 38), h = y < 42 ? 1 : end - y;
        put(x, y, 20 - x, h, linen);
        put(side ? 19 : x, y, 1, h, light); put(side ? x : 19, y, 1, h, dark);
        if (y > 39) put(side ? x - 1 : 20, y, 1, h, U.x);
      }
      put(16, 40, 2, 1, light); put(15, 41, 2, 2, light); put(17, 42, 1, 2, dark);
      put(14, 43, 1, 2, light); put(15, 44, 1, 2, dark); put(18, 43, 1, 3, light);
      if (side) { put(16, 45, 2, 4, light); put(15, 47, 1, 2, dark); put(19, 45, 1, 3, linen); }
      // A woven band of blue and a short fringe follow the fall of the cloth.
      for (const y of [end - 4, end - 2]) { put(14, y, 3, 1, blue); put(17, y + 1, 2, 1, blue); }
      put(15, end - 3, 1, 1, blue); put(17, end, 3, 1, linen);
      put(13, end, 1, 2, light); put(15, end, 1, 2, linen);
      put(17, end + 1, 1, 1, linen); put(19, end + 1, 1, 2, side ? light : dark);
    }
  }
  if (F.chain) {
    // The ears of corn are woven into the tunic. The links of his chain stand out from it.
    for (let side = 0; side < 2; side++) {
      const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
      const thread = side ? '#b4773f' : '#e5a45e', glint = side ? gold : goldL;
      put(10, 42, 5, 14, C.d); put(10, 42, 1, 14, side ? C.x : C.l);
      put(12, 43, 1, 12, thread); put(12, 44, 1, 9, C.m);
      for (let y = 45; y < 54; y += 3) {
        put(11, y, 1, 2, thread); put(13, y, 1, 2, thread); put(12, y + 2, 1, 1, thread);
      }
      put(15, 43, 1, 6, C.l); put(16, 49, 1, 7, C.d); put(8, 45, 1, 5, C.d);
      for (let i = 0; i < 4; i++) {
        const x = 15 + 2 * i, y = 40 + 2 * i;
        put(x, y + 1, 3, 3, C.x); put(x, y, 3, 1, goldD); put(x, y, 1, 3, gold);
        put(x, y + 2, 2, 1, goldD); put(x + 2, y + 1, 1, 2, gold); put(x, y, 1, 1, glint);
      }
    }
    // A garnet in a hammered rim.
    R(21, 49, 6, 6, C.x); R(22, 48, 4, 6, goldD); R(21, 49, 6, 4, gold);
    R(22, 48, 3, 1, goldL); R(21, 49, 1, 2, goldL); R(26, 51, 1, 2, goldD);
    R(22, 50, 4, 2, '#621826'); R(23, 49, 2, 4, '#941c2a'); R(22, 50, 2, 1, '#ef503d'); R(23, 49, 1, 1, '#ffb592');
  }
}

// His nose set crooked. A nick divides one brow and the cut on the other cheek still pulls at his lip.
function corvinusFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, light = shade(skin, 1.18), grey = '#928e83';
  const ink = shade(F.hair, 0.7), fold = mixHex(skinDD, lid, 0.45);
  // The hair is black still except over his ears. The left ear has thickened where it took blows.
  R(19, 10, 4, 1, '#55453b'); R(22, 9, 5, 1, '#43362f'); R(25, 11, 3, 1, '#473730');
  R(15, 13, 3, 1, grey); R(14, 14, 2, 1, '#cdc4af'); R(14, 16, 1, 4, grey);
  R(32, 14, 1, 4, '#69625e'); R(33, 17, 1, 3, '#544c47'); R(31, 13, 2, 1, grey);
  R(12, 23, 2, 4, skinDD); R(12, 22, 2, 2, skin); R(12, 22, 1, 3, light); R(13, 24, 1, 2, fold);
  R(13, 26, 1, 2, skinD); R(14, 27, 1, 2, skinDD);
  R(22, 25, 2, 1, skinD); R(24, 25, 1, 2, light); R(25, 25, 1, 2, skinDD);
  R(23, 27, 2, 1, light); R(22, 28, 1, 1, light); R(21, 28, 1, 1, skinD); R(26, 28, 1, 1, skinDD);
  R(22, 29, 1, 1, fold); R(25, 29, 2, 1, fold); R(27, 30, 1, 1, skinDD);
  R(28, 27, 3, 1, skinD); R(30, 28, 2, 1, skinDD); R(20, 35, 3, 1, skinD); R(24, 35, 2, 1, skinDD);
  R(16, 31, 1, 1, grey); R(18, 33, 1, 1, grey); R(21, 34, 1, 1, fold); R(29, 33, 1, 1, fold);
  R(30, 16, 2, 1, skinDD); R(31, 17, 1, 2, skinDD); R(28, 16, 1, 1, skinD);
  if (F.mood === 'angry') {
    // The brows draw in, the lids narrow and he shows his teeth on the side of the cut.
    for (const x of [17, 27]) {
      R(x, 22, 4, 1, skinDD); R(x, 23, 4, 1, lid); R(x, 25, 4, 1, fold);
    }
    R(20, 22, 3, 1, ink); R(25, 22, 3, 1, ink); R(21, 23, 2, 1, lid); R(25, 23, 2, 1, lid);
    R(21, 19, 1, 2, skinDD); R(22, 20, 1, 2, fold); R(25, 20, 1, 2, fold); R(26, 19, 1, 1, skinDD);
    R(23, 19, 1, 1, light); R(20, 27, 1, 2, skinDD); R(27, 27, 1, 2, skinDD);
    R(19, 31, 8, 2, lid); R(20, 31, 6, 1, '#dfc7a4'); R(23, 31, 1, 1, skinDD);
    R(27, 32, 2, 1, fold); R(28, 33, 1, 1, lid); R(21, 33, 5, 1, skinDD);
  } else {
    R(17, 19, 3, 1, ink); R(16, 21, 2, 1, ink); R(26, 21, 3, 1, ink);
    R(17, 25, 3, 1, skinDD); R(28, 25, 3, 1, skinDD); R(19, 31, 2, 1, lid);
    R(20, 32, 1, 1, skinD); R(26, 32, 2, 1, lid); R(28, 33, 1, 1, fold);
  }
}

// Vibia wears her hair in two plaits swept back from the part. One brow is raised until the feud opens.
function vespaFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, ink = F.hair, light = shade(skin, 1.16);
  const lip = mixHex(skin, '#901c39', 0.74), line = mixHex(lip, '#2b1119', 0.6);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const lock = side ? '#41302a' : '#695244', glint = side ? '#614b3e' : '#9c7760';
    for (let i = 0; i < 4; i++) {
      const x = 21 - 2 * i, y = 10 + [0, 1, 2, 4][i];
      put(x - 1, y, 3, 2, ink); put(x, y, 2, 1, lock); put(x - 1, y + 1, 2, 1, lock);
      put(x, y + 1, 1, 1, glint); put(x + 1, y + 2, 1, 1, '#0d0a0b');
    }
    put(15, 17, 2, 2, ink); put(15, 17, 1, 1, lock); put(16, 19, 1, 1, ink);
    put(15, 22, 2, 1, ink); put(16, 23, 4, 1, ink); put(17, 26, 3, 1, side ? skin : light);
    put(17, 27, 3, 2, 'rgba(175,47,52,.19)'); put(18, 29, 3, 1, 'rgba(175,47,52,.12)');
  }
  R(22, 26, 1, 2, light); R(24, 25, 1, 3, skinD); R(25, 27, 1, 2, skinDD);
  R(23, 28, 1, 1, light); R(24, 29, 2, 1, skinDD); R(23, 35, 2, 1, light);
  if (F.mood === 'angry') {
    R(19, 22, 3, 1, ink); R(26, 22, 3, 1, ink);
    R(22, 20, 1, 2, skinDD); R(25, 20, 1, 2, skinDD); R(24, 19, 1, 2, skinD);
    R(20, 23, 2, 1, lid); R(26, 23, 2, 1, lid); R(17, 25, 4, 1, lid); R(27, 25, 4, 1, lid);
    R(20, 26, 1, 1, skinD); R(27, 26, 1, 1, skinD);
    R(21, 31, 6, 1, lip); R(20, 32, 8, 1, line); R(22, 33, 4, 1, lip);
    R(19, 33, 2, 1, line); R(27, 33, 1, 1, line); R(22, 34, 4, 1, skinDD);
  } else {
    R(16, 20, 6, 1, skin); R(17, 19, 4, 1, ink); R(16, 20, 1, 1, ink); R(21, 20, 1, 1, ink);
    R(17, 21, 4, 1, light); R(27, 21, 3, 1, skin); R(18, 27, 1, 1, light); R(28, 31, 1, 1, skin);
    R(19, 31, 2, 1, line); R(20, 32, 7, 1, line);
    R(21, 31, 2, 1, lip); R(24, 31, 2, 1, lip); R(27, 32, 2, 1, skinD);
    R(22, 33, 4, 1, lip); R(23, 33, 1, 1, '#ed9d81');
  }
}

// Twenty years on the frontier. His hair is still red under the grey, and his beard parts below the lip.
function feroxFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, angry = F.mood === 'angry';
  const dark = '#51231b', light = '#eb9864', grey = '#d6c4ab', red = F.hair;
  R(20, 36, 8, 3, dark); R(21, 39, 6, 1, dark); R(20, 36, 4, 2, red);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const curl = side ? '#7f301e' : red, streak = side ? red : light, ash = side ? '#9e8975' : grey;
    // A lock over each temple and long waves behind the ears.
    put(20, 10, 3, 1, streak); put(18, 11, 3, 1, streak); put(16, 12, 3, 2, curl);
    put(15, 14, 3, 1, streak); put(15, 15, 1, 4, ash); put(14, 18, 1, 2, ash);
    put(13, 27, 2, 6, curl); put(14, 29, 1, 5, streak); put(13, 33, 1, 3, streak);
    put(15, 34, 2, 4, dark); put(16, 37, 1, 2, curl);
    // The whiskers run down either side of his mouth. A few white hairs are coming in low on the jaw.
    put(16, 29, 2, 2, curl); put(17, 30, 1, 2, streak); put(18, 32, 1, 3, ash);
    put(19, 34, 1, 2, streak); put(20, 35, 1, 2, curl); put(21, 36, 1, 2, ash);
    put(22, 35, 1, 4, curl); put(22, 35, 1, 2, streak); put(23, 37, 1, 2, dark);
    put(20, 30, 3, 1, curl); put(19, 31, 3, 1, streak); put(19, 32, 1, 2, curl);
    put(17, 25, 3, 1, skinDD); put(16, 26, 2, 1, skinD);
    put(17, 27, 4, 2, angry ? 'rgba(185,41,23,.4)' : 'rgba(187,58,32,.19)');
    if (angry) {
      put(16, 20, 3, 1, dark); put(17, 21, 4, 1, dark); put(19, 22, 4, 1, dark);
      put(22, 19, 1, 3, skinDD); put(21, 23, 2, 1, lid); put(17, 23, 4, 1, dark);
      put(17, 25, 4, 1, lid); put(20, 26, 1, 2, skinDD); put(21, 29, 2, 1, lid);
      put(19, 32, 1, 2, dark); put(18, 33, 1, 1, streak);
    } else {
      put(16, 20, 3, 1, red); put(17, 21, 4, 1, dark); put(20, 21, 2, 1, curl);
      put(16, 23, 2, 1, skinDD); put(19, 26, 2, 1, skin); put(21, 29, 1, 1, skinDD);
    }
  }
  R(22, 27, 4, 2, angry ? 'rgba(193,46,22,.38)' : 'rgba(196,64,36,.2)'); R(22, 27, 2, 1, shade(skin, 1.14));
  R(23, 30, 2, 1, skinDD);
  R(29, 12, 2, 1, '#722a1a'); R(23, 12, 1, 3, dark); R(19, 15, 2, 1, light);
  if (angry) {
    // The moustache lifts clear of his teeth.
    R(20, 31, 8, 3, '#35161a'); R(21, 31, 6, 1, '#fff0ce'); R(25, 31, 1, 1, '#ab865e');
    R(21, 33, 6, 1, '#973639'); R(20, 31, 1, 1, red); R(27, 31, 1, 1, dark); R(22, 33, 3, 1, '#da7260'); R(21, 34, 6, 1, dark); R(23, 34, 2, 1, '#35161a');
  } else {
    R(21, 32, 6, 1, '#53231b'); R(22, 33, 4, 1, '#ba6448'); R(22, 34, 4, 1, dark);
  }
}

// The ash of the pyres lies deepest in the sockets. His eyes stay pale even in a feud.
function charunFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, angry = F.mood === 'angry';
  const ash = '#514451', soot = '#302634', black = '#1e1622', chalk = '#e5d3ba';
  R(23, 13, 2, 6, ash); R(22, 14, 4, 3, ash); R(23, 15, 2, 1, '#aa9190'); R(24, 17, 1, 3, soot);
  R(23, 34, 2, 3, ash); R(24, 35, 1, 2, soot);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const ridge = side ? skinD : chalk, hollow = side ? '#756058' : skinDD;
    put(16, 19, 3, 2, skinD); put(18, 18, 4, 1, ridge);
    put(15, 21, 7, 3, ash); put(15, 24, 1, 1, ash); put(21, 24, 1, 1, ash);
    put(16, 25, 6, 1, ash); put(17, 26, 3, 1, ash);
    put(16, 23, 6, 1, soot); put(16, 24, 1, 1, soot); put(17, 25, 4, 1, soot);
    put(17, 27, 1, 2, ash); put(19, 27, 1, 1, hollow);
    // High cheekbones, and the shadow down to the jaw.
    put(15, 26, 2, 2, ridge); put(18, 28, 2, 1, ridge); put(16, 29, 3, 1, hollow);
    put(17, 30, 2, 2, hollow); put(18, 32, 1, 1, hollow); put(20, 30, 1, 1, hollow);
    if (angry) {
      put(15, 20, 3, 2, black); put(18, 21, 3, 2, black); put(21, 22, 2, 2, black);
      put(21, 19, 1, 1, hollow); put(22, 20, 1, 2, lid); put(18, 26, 3, 1, soot);
      put(19, 31, 2, 1, hollow); put(19, 33, 2, 1, '#382328'); put(19, 34, 1, 1, hollow);
    } else {
      put(16, 21, 6, 1, black); put(17, 20, 4, 1, hollow); put(17, 22, 4, 1, '#857278');
    }
  }
  R(23, 23, 1, 5, chalk); R(24, 24, 1, 5, skinDD); R(22, 28, 2, 1, chalk); R(23, 29, 3, 1, lid);
  if (angry) {
    R(20, 32, 8, 1, '#382328'); R(22, 31, 4, 1, lid); R(22, 33, 4, 1, skinDD);
  } else {
    R(21, 32, 6, 1, '#604348'); R(22, 33, 4, 1, skin);
  }
}

// A violet binding follows the arch of the hood and turns out over the robe.
function charunHood(R, K, team) {
  const light = clothOf(team).l;
  R(21, 5, 4, 1, K.l); R(19, 6, 3, 1, K.l); R(17, 7, 3, 1, K.l);
  R(21, 9, 6, 1, K.x); R(21, 10, 6, 2, team); R(21, 10, 4, 1, light); R(21, 12, 6, 1, K.x);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const band = side ? K.m : team, edge = side ? team : light;
    put(18, 9, 3, 1, K.d); put(16, 10, 2, 1, K.d); put(15, 11, 1, 1, K.d);
    put(18, 11, 3, 2, band); put(16, 12, 2, 2, band); put(14, 13, 2, 2, band);
    put(18, 11, 3, 1, edge); put(16, 12, 2, 1, edge); put(14, 13, 2, 1, edge);
    put(13, 15, 1, 22, band); put(14, 15, 1, 22, K.x);
    put(13, 16, 1, 4, edge); put(13, 31, 1, 4, edge);
    put(14, 32, 1, 3, band); put(15, 34, 1, 2, band); put(16, 35, 1, 2, band); put(17, 36, 1, 2, band);
  }
}

// Aquila wears his white hair brushed back off a high brow. Even in a feud he keeps his voice down.
function aquilaFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, angry = F.mood === 'angry';
  const white = '#fff7df', silver = F.hair, grey = '#aaa69f', dark = '#706660';
  const light = shade(skin, 1.14), crease = mixHex(skinDD, lid, 0.45);
  // A wave over the crown and white locks swept back from either temple.
  R(19, 8, 9, 2, silver); R(21, 7, 5, 1, grey); R(19, 8, 5, 1, white);
  R(17, 9, 4, 1, white); R(21, 10, 6, 1, grey); R(22, 9, 5, 1, white);
  R(22, 11, 4, 1, silver); R(22, 12, 2, 1, grey); R(26, 11, 3, 1, skinD);
  R(27, 8, 2, 1, grey); R(27, 9, 3, 1, silver); R(26, 10, 4, 1, white); R(28, 11, 4, 1, grey);
  R(18, 11, 3, 1, white); R(20, 12, 2, 1, silver); R(24, 13, 1, 1, skinD); R(27, 12, 3, 1, silver);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const lock = side ? grey : silver, shine = side ? silver : white, root = side ? dark : grey;
    put(16, 10, 3, 1, shine); put(15, 11, 3, 1, lock); put(14, 12, 3, 1, shine);
    put(13, 13, 3, 1, lock); put(13, 14, 2, 1, shine); put(14, 15, 3, 1, root);
    put(13, 15, 1, 5, root); put(14, 16, 1, 4, shine); put(15, 17, 1, 5, lock);
    put(16, 13, 2, 1, root); put(15, 14, 2, 1, lock); put(16, 16, 1, 2, shine);
    put(14, 20, 1, 3, root); put(15, 22, 1, 1, root);
    // The lines at the corners of his eyes, the cheekbone and the fold under it.
    put(16, 23, 1, 1, skinDD); put(15, 24, 1, 1, skinDD);
    put(17, 25, 4, 1, side ? crease : skinDD); put(18, 26, 3, 1, side ? skinD : skin);
    put(16, 27, 3, 1, side ? skinD : light); put(15, 28, 2, 1, side ? skinDD : skinD);
    put(17, 29, 2, 1, side ? skinDD : skinD);
    put(18, 30, 1, 2, skinDD); put(19, 32, 1, 2, side ? crease : skinDD);
    if (angry) {
      put(16, 20, 3, 1, lock); put(16, 21, 4, 1, dark); put(19, 21, 3, 1, lock);
      put(19, 22, 4, 1, lid); put(21, 23, 2, 1, crease);
      put(20, 18, 2, 1, light); put(21, 19, 1, 1, skinDD); put(22, 20, 1, 2, crease); put(20, 26, 1, 2, skinDD);
      put(20, 30, 1, 1, crease); put(19, 31, 1, 1, crease);
    } else {
      const y = side ? 20 : 19;
      put(16, 20, 6, 1, side ? skinD : skin); put(16, y + 1, 6, 1, dark);
      put(17, y, 4, 1, shine); put(16, y, 1, 1, lock); put(21, y, 1, 1, lock);
      put(16, y + 2, 1, 1, skinDD);
    }
  }
  // A high, hooked nose. His mouth turns up at one corner until he has cause to close it tight.
  R(23, 22, 1, 6, light); R(25, 24, 1, 4, skinDD); R(22, 27, 2, 2, light);
  R(24, 28, 1, 1, skinD); R(22, 29, 2, 1, skinD); R(24, 29, 1, 1, skinDD); R(25, 29, 2, 1, crease);
  R(23, 30, 1, 1, skinDD); R(21, 35, 5, 1, skinD); R(22, 36, 3, 1, light);
  R(21, 37, 5, 1, skinDD); R(20, 38, 1, 2, light); R(27, 38, 1, 2, skinDD);
  if (angry) {
    R(20, 32, 8, 1, '#532b23'); R(22, 31, 4, 1, skinDD); R(21, 33, 6, 1, skinD);
    R(20, 33, 1, 1, lid); R(27, 33, 1, 1, lid); R(22, 34, 4, 1, skinDD);
  } else {
    R(19, 31, 2, 1, lid); R(20, 32, 7, 1, '#773e31'); R(27, 32, 1, 1, skinDD);
    R(21, 33, 4, 1, '#de916e'); R(22, 34, 3, 1, skinD);
  }
}

// The Magistrate is bald, with a fringe of grey and a heavy jaw. His cheeks rise when he smiles.
function magistrateFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, proud = F.mood === 'proud';
  const light = shade(skin, 1.15), crease = mixHex(skinDD, lid, 0.45), grey = F.hair, ink = '#49352e';
  R(19, 12, 5, 1, light); R(17, 13, 4, 1, light); R(18, 14, 1, 1, '#ffe1ab');
  R(23, 13, 5, 1, skin); R(28, 14, 2, 1, skinD); R(29, 15, 2, 2, skinD);
  R(20, 16, 6, 1, light); R(22, 35, 4, 1, light); R(21, 37, 6, 1, skinDD);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const lock = side ? '#625752' : grey, silver = side ? grey : '#d5cbb4', fold = side ? skinDD : skinD;
    put(14, 16, 3, 1, lock); put(13, 17, 3, 1, silver); put(12, 18, 4, 2, lock);
    put(13, 19, 2, 1, silver); put(12, 20, 1, 1, '#514842'); put(13, 20, 1, 2, lock); put(14, 21, 2, 1, silver); put(15, 22, 1, 1, lock);
    // The weight of his cheeks comes down below his mouth.
    put(15, 30, 1, 3, fold); put(16, 30, 1, 1, fold); put(17, 33, 1, 1, fold); put(19, 34, 1, 1, fold);
    put(17, 31, 1, 2, side ? skinD : light); put(18, 34, 1, 1, skinDD);
    put(16, 23, 1, 1, crease); put(17, 25, 4, 1, fold); put(15, 26, 1, 1, skinDD);
    if (proud) {
      put(16, 20, 6, 2, side ? skinD : skin); put(16, 20, 2, 1, ink);
      put(17, 19, 4, 1, ink); put(18, 18, 3, 1, grey); put(21, 20, 1, 1, ink); put(17, 20, 4, 1, lock);
      put(16, 25, 4, 1, crease); put(16, 26, 4, 2, side ? '#d2825d' : '#ec9767');
      put(17, 26, 2, 1, side ? skin : light); put(20, 28, 1, 1, skinDD);
      put(19, 29, 1, 1, crease); put(18, 30, 1, 2, crease);
    } else {
      put(16, 21, 6, 1, ink); put(17, 20, 4, 1, lock); put(20, 22, 3, 1, lid);
      put(16, 26, 4, 1, fold); put(17, 27, 3, 1, side ? skinD : light);
      put(19, 30, 1, 2, skinDD); put(18, 32, 1, 1, crease);
    }
  }
  R(22, 25, 2, 3, light); R(21, 28, 5, 1, '#ce8057'); R(24, 27, 1, 2, skinD); R(22, 28, 1, 1, skin);
  R(21, 29, 2, 1, crease); R(25, 29, 2, 1, crease); R(23, 29, 2, 1, skinD);
  if (proud) {
    R(19, 30, 1, 1, skinDD); R(28, 30, 1, 1, skinDD); R(19, 31, 10, 1, '#652b23');
    R(20, 32, 8, 1, '#652b23'); R(21, 31, 6, 1, '#f2d7ac'); R(22, 33, 4, 1, '#b75c43');
  } else {
    R(20, 32, 8, 1, '#67342c'); R(21, 31, 6, 1, skinD); R(22, 33, 4, 1, '#bb6b51');
    R(19, 33, 2, 1, crease); R(27, 33, 2, 1, crease);
  }
}

// The master of the Guild fought nine years for Mamercus. His ear is split and the grey has come into his beard.
function guildFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, proud = F.mood === 'proud';
  const curl = F.hair, dark = '#160e0c', warm = '#69402d', light = shade(skin, 1.16);
  R(12, 22, 2, 2, skin); R(12, 23, 1, 1, skinDD); R(13, 24, 1, 2, light);
  R(22, 25, 1, 3, light); R(22, 28, 2, 1, '#ec996b'); R(23, 29, 2, 1, '#b86545');
  R(20, 17, 4, 1, light); R(27, 18, 3, 1, skinD);
  for (const [x, y] of [[15, 12], [18, 10], [21, 12], [22, 8], [25, 10], [28, 12], [30, 10]]) {
    R(x, y, 3, 1, x > 25 ? '#4b2e21' : warm); R(x, y + 1, 1, 1, curl);
    R(x + 1, y + 1, 2, 2, dark); R(x + 2, y + 1, 1, 1, curl);
  }
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const grey = side ? '#796554' : '#ae9173', brown = side ? curl : warm;
    put(14, 17, 1, 5, brown); put(15, 19, 1, 4, curl); put(14, 20, 1, 1, grey);
    put(16, 29, 1, 3, curl); put(17, 31, 1, 2, brown); put(18, 33, 2, 2, curl);
    put(18, 33, 1, 1, grey); put(19, 34, 1, 1, brown); put(21, 36, 2, 1, brown);
    put(16, 23, 1, 1, lid); put(16, 25, 2, 1, skinDD);
    // His moustache lifts at the corners when he smiles.
    if (proud) {
      put(16, 20, 6, 2, side ? skinD : skin); put(16, 20, 2, 1, curl);
      put(17, 19, 5, 1, dark); put(18, 18, 3, 1, brown); put(20, 20, 2, 1, curl);
      put(17, 25, 4, 1, lid); put(16, 26, 4, 3, side ? '#bd6548' : '#df7952');
      put(17, 26, 2, 1, side ? skin : light); put(20, 28, 1, 1, skinDD); put(19, 29, 1, 1, skinDD);
      put(18, 29, 1, 2, brown); put(19, 30, 1, 1, dark); put(19, 31, 2, 1, dark);
      put(18, 31, 1, 1, skinDD); put(20, 30, 2, 1, skinD); put(20, 29, 2, 1, brown);
    } else {
      put(16, 21, 6, 1, dark); put(17, 20, 4, 1, brown); put(20, 22, 2, 1, lid);
      put(17, 26, 3, 1, side ? skinD : light); put(20, 30, 3, 1, brown);
      put(18, 31, 4, 1, curl); put(18, 32, 2, 1, curl); put(19, 31, 1, 1, grey);
    }
  }
  if (proud) {
    R(20, 31, 8, 1, '#d29b77'); R(21, 31, 6, 1, '#ffe3bb'); R(20, 32, 8, 1, '#522521');
    R(22, 32, 4, 1, '#9b4232'); R(22, 33, 4, 1, '#da7556');
  } else {
    R(21, 32, 6, 1, '#612a21'); R(22, 33, 4, 1, '#ba6149');
  }
}

// Glycon's hair has gone thin on top. The curls at his ears and the short beard under his chin are still thick.
function glyconFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, sun = shade(skin, 1.12), crease = mixHex(skinDD, lid, 0.45);
  const grey = F.hair, silver = '#f3e9d3', low = '#91887c', ash = '#625651', dark = '#433934';
  R(19, 13, 8, 2, skin); R(20, 12, 5, 1, sun); R(18, 14, 4, 1, sun);
  R(19, 16, 9, 1, skinD); R(19, 17, 6, 1, sun); R(22, 18, 5, 1, skinD);
  R(18, 19, 4, 1, skin); R(22, 19, 2, 1, skinDD); R(24, 19, 3, 1, skin);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const light = side ? grey : silver, hair = side ? low : grey, deep = side ? dark : ash, fold = side ? crease : skinDD;
    put(13, 17, 2, 5, hair); put(14, 16, 2, 6, hair); put(15, 19, 1, 5, low); put(14, 26, 2, 4, deep);
    put(15, 30, 2, 3, hair); put(17, 31, 2, 5, low); put(19, 34, 2, 4, hair);
    for (const [x, y] of [[16, 13], [14, 15], [13, 17], [13, 20], [14, 26], [15, 29], [16, 32], [18, 34], [20, 36]]) {
      put(x, y, 3, 1, light); put(x - 1, y + 1, 3, 2, hair);
      put(x + 1, y + 2, 2, 1, low); put(x, y + 3, 2, 1, deep); put(x + 1, y + 1, 1, 1, deep);
      put(x - 1, y + 1, 1, 1, light);
    }
    // Deep sockets, a fold under the lower lid and two lines running out towards the ear.
    put(16, 20, 6, 2, side ? skinD : skin); put(17, 20, 4, 1, deep); put(16, 21, 2, 1, deep);
    put(17, 19, 3, 1, hair); put(20, 20, 2, 1, hair); put(20, 21, 2, 1, ash); put(22, 20, 1, 2, fold);
    put(16, 23, 1, 1, fold); put(16, 25, 1, 1, crease); put(17, 26, 4, 1, fold);
    put(17, 25, 3, 1, side ? skinDD : skinD); put(17, 27, 2, 1, side ? skinD : sun);
    put(19, 28, 1, 2, fold); put(18, 29, 1, 2, fold);
    put(19, 34, 5, 3, hair); put(21, 36, 3, 3, low); put(21, 39, 3, 1, deep);
    put(18, 31, 2, 3, hair); put(19, 30, 3, 2, hair); put(20, 30, 3, 1, light);
    put(18, 32, 2, 1, light); put(19, 33, 2, 1, deep); put(18, 35, 1, 1, light);
    put(20, 36, 2, 1, light); put(19, 37, 1, 1, deep); put(20, 38, 1, 1, hair);
  }
  R(14, 17, 1, 2, silver); R(16, 15, 1, 1, low); R(32, 16, 1, 2, low);
  R(17, 20, 1, 1, silver); R(21, 21, 1, 1, low); R(28, 18, 2, 1, low);
  R(23, 22, 1, 6, sun); R(24, 25, 1, 3, skinD); R(22, 28, 3, 1, sun);
  R(21, 29, 2, 1, crease); R(23, 29, 2, 1, skinD); R(25, 28, 2, 1, crease);
  R(22, 31, 4, 1, low); R(21, 32, 5, 1, '#6a3628'); R(26, 31, 1, 1, ash);
  R(21, 33, 5, 1, '#b76c52'); R(22, 34, 4, 1, ash); R(22, 35, 3, 1, silver);
  R(22, 36, 2, 2, grey); R(24, 37, 2, 1, ash); R(22, 38, 2, 1, grey); R(22, 39, 1, 1, low); R(23, 40, 2, 1, ash); R(26, 37, 1, 1, grey);
}

// Brennus wears his hair long. It and the two ends of his moustache have gone white.
function brennusFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, white = F.hair, light = '#fff5df', silver = '#bdbbb5', grey = '#827e7a', ash = '#575052';
  const sun = shade(skin, 1.1), crease = mixHex(skinDD, lid, 0.42);
  // The hair sweeps back from a high brow and lies in heavy locks behind his ears.
  R(18, 12, 11, 3, skin); R(21, 11, 5, 1, skin);
  R(20, 8, 7, 1, white); R(18, 9, 10, 1, white); R(19, 9, 5, 1, light);
  R(17, 10, 4, 1, light); R(22, 10, 4, 1, silver); R(26, 10, 4, 1, white); R(25, 11, 3, 1, grey);
  R(18, 17, 11, 1, skin); R(20, 15, 7, 1, skinD); R(22, 14, 4, 1, sun);
  R(19, 17, 5, 1, sun); R(24, 17, 4, 1, skinD); R(22, 18, 4, 1, skinD);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const top = side ? silver : light, hair = side ? grey : white, low = side ? ash : grey, fold = side ? crease : skinDD;
    put(16, 11, 3, 1, top); put(14, 12, 3, 1, hair); put(15, 13, 3, 1, low);
    put(14, 14, 2, 1, low); put(13, 15, 2, 4, hair); put(13, 16, 2, 1, top);
    put(14, 18, 1, 5, low); put(13, 20, 1, 2, hair); put(15, 15, 1, 2, hair);
    put(13, 27, 1, 9, low); put(12, 28, 1, 8, top); put(11, 32, 1, 5, hair);
    put(14, 30, 1, 5, hair); put(15, 33, 1, 4, low); put(13, 36, 2, 3, hair);
    put(12, 36, 1, 3, low); put(15, 37, 1, 2, hair); put(16, 35, 1, 2, hair);
    put(11, 36, 1, 2, low); put(12, 38, 2, 1, hair); put(12, 39, 1, 1, low); put(13, 33, 1, 2, hair);
    // The hood of the eye and the lines fanning out from it.
    put(16, 21, 5, 1, low); put(17, 20, 4, 1, hair); put(16, 20, 2, 1, top);
    put(21, 21, 1, 2, low); put(22, 19, 1, 2, fold); put(16, 23, 1, 1, fold);
    put(15, 25, 2, 1, fold); put(17, 26, 4, 1, fold); put(16, 27, 3, 1, side ? skinD : sun);
    put(20, 28, 1, 1, fold); put(19, 29, 1, 1, fold); put(17, 30, 1, 2, fold);
    put(19, 31, 2, 2, low); put(20, 30, 3, 1, hair); put(19, 31, 3, 1, hair); put(20, 31, 2, 1, top);
    put(18, 32, 2, 3, hair); put(18, 32, 1, 4, top); put(17, 34, 1, 3, hair); put(19, 34, 1, 2, low);
    put(20, 35, 2, 1, low); put(21, 36, 3, 1, hair); put(21, 37, 3, 1, low);
  }
  // The old cut breaks the brow over the white eye.
  R(16, 16, 1, 3, '#b16a54'); R(17, 18, 1, 5, '#9a5643'); R(18, 19, 1, 4, sun);
  R(17, 23, 4, 1, crease); R(17, 24, 4, 1, light); R(18, 24, 2, 1, '#c2cfcc');
  R(18, 25, 1, 3, '#b16a54'); R(19, 26, 1, 2, sun); R(19, 28, 1, 1, skinDD);
  R(22, 24, 1, 4, sun); R(23, 27, 1, 2, sun); R(21, 29, 2, 1, crease); R(25, 29, 2, 1, crease);
  R(20, 32, 8, 1, '#61332a'); R(21, 33, 6, 1, '#b06b55'); R(22, 34, 4, 1, skinDD);
  R(22, 30, 2, 1, light); R(25, 30, 1, 1, silver); R(24, 31, 2, 1, grey);
  R(23, 35, 2, 1, silver); R(22, 36, 2, 1, white);
}

// Phileros keeps the beard on his chin to a point. One brow is raised as he takes the measure of the school.
function philerosFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, curl = F.hair, dark = '#180f0d', brown = '#67432d';
  const light = shade(skin, 1.1), crease = mixHex(skinDD, lid, 0.4);
  // Short curls brushed back from his brow, with a little grey above his ears.
  for (const [x, y] of [[14, 12], [16, 10], [19, 8], [19, 12], [22, 9], [25, 8], [24, 12], [28, 10], [31, 12]]) {
    const gloss = x > 24 ? '#53321e' : '#866043';
    R(x, y, 3, 1, gloss); R(x, y + 1, 1, 2, brown); R(x + 1, y + 1, 2, 2, dark); R(x + 3, y + 1, 1, 1, curl);
    R(x + 1, y + 3, 2, 1, curl);
  }
  R(17, 10, 1, 1, brown); R(22, 8, 1, 1, curl); R(27, 10, 1, 1, brown);
  R(18, 17, 10, 1, skin); R(18, 16, 6, 1, light); R(21, 18, 4, 1, skinD); R(28, 18, 2, 1, skinD);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const fold = side ? skinDD : skinD, hair = side ? dark : curl;
    put(14, 15, 2, 6, hair); put(15, 20, 1, 3, hair); put(14, 17, 1, 2, side ? '#866a56' : '#bea68c');
    put(15, 16, 1, 1, brown); put(15, 19, 1, 1, side ? brown : '#9b8268');
    put(16, 20, 6, 2, side ? skinD : skin);
    put(16, 23, 1, 1, lid); put(17, 25, 4, 1, fold); put(16, 26, 2, 1, fold);
    put(16, 27, 3, 1, side ? skinD : light); put(17, 29, 1, 2, fold);
    put(20, 29, 1, 1, fold); put(19, 30, 1, 1, crease);
    put(19, 31, 2, 1, hair); put(20, 30, 3, 1, hair); put(18, 32, 1, 2, fold);
    put(19, 33, 1, 1, hair); put(20, 34, 2, 1, hair); put(21, 35, 3, 2, hair);
  }
  R(16, 20, 2, 1, curl); R(17, 19, 4, 1, dark); R(21, 20, 1, 1, curl);
  R(26, 21, 3, 1, dark); R(28, 20, 4, 1, dark); R(30, 21, 2, 1, skinDD);
  R(22, 24, 1, 4, light); R(23, 27, 1, 2, light); R(24, 28, 1, 1, skinD);
  R(21, 29, 2, 1, crease); R(25, 29, 2, 1, crease);
  R(20, 30, 2, 1, brown); R(22, 31, 4, 1, skinD); R(20, 32, 7, 1, '#683329');
  R(27, 31, 1, 1, crease); R(22, 33, 3, 1, '#c87859');
  R(20, 34, 1, 1, brown); R(21, 35, 1, 1, brown); R(22, 36, 1, 1, brown); R(23, 34, 2, 1, curl); R(22, 37, 4, 1, dark); R(23, 38, 2, 1, dark);
}

// The priestess of Nemesis wears her hair parted under the wool. Her smile is a quiet one.
function priestessFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, proud = F.mood === 'proud';
  const light = shade(skin, 1.09), dark = '#261915', lip = '#873c38', rose = '#c86f61';
  R(18, 17, 11, 1, skin); R(20, 16, 6, 1, light); R(25, 18, 2, 1, skinD);
  R(21, 34, 4, 1, light); R(24, 35, 3, 1, skinD);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const lock = side ? F.hair : '#79533a', fold = side ? skinDD : skinD;
    put(14, 14, 4, 3, F.hair); put(17, 13, 4, 2, F.hair); put(20, 12, 4, 2, dark);
    put(19, 13, 3, 1, lock); put(16, 15, 3, 1, lock); put(15, 16, 2, 2, F.hair);
    put(14, 17, 1, 3, lock); put(15, 18, 1, 3, F.hair); put(14, 21, 1, 3, lock); put(14, 24, 1, 4, F.hair); put(15, 27, 1, 2, dark);
    put(16, 18, 6, 1, side ? skinD : skin); put(16, 20, 6, 2, side ? skinD : skin);
    put(16, 23, 3, 1, dark); put(15, 22, 1, 1, F.hair); put(19, 23, 2, 1, lid);
    put(16, 25, 2, 1, fold); put(17, 29, 1, 2, fold);
    if (proud) {
      put(16, 20, 1, 1, F.hair); put(17, 19, 4, 1, F.hair); put(21, 20, 1, 1, lock);
      put(17, 25, 3, 1, skinDD); put(16, 26, 4, 2, side ? '#d39680' : '#f2b399');
      put(17, 26, 2, 1, side ? skin : light); put(19, 28, 1, 1, fold);
      put(19, 30, 1, 1, fold); put(20, 31, 2, 1, lip); put(19, 31, 1, 1, fold);
    } else {
      put(16, 20, 5, 1, F.hair); put(21, 21, 1, 1, F.hair); put(19, 21, 2, 1, fold);
      put(17, 26, 3, 1, fold); put(17, 27, 2, 1, side ? skinD : light);
      put(20, 32, 2, 1, lip); put(19, 32, 1, 1, fold);
    }
  }
  R(22, 24, 1, 4, light); R(23, 28, 1, 1, light); R(23, 29, 2, 1, skinD);
  R(22, 31, 4, 1, proud ? '#e9a795' : rose); R(21, 32, 6, 1, lip);
  R(22, 33, 4, 1, rose); R(23, 33, 2, 1, proud ? '#f0aa90' : '#dc8978');
}

// The veil falls away from the band in folds, with a thread of gold along the edge.
function priestessVeil(R, K) {
  R(21, 5, 3, 1, K.l); R(18, 6, 4, 1, K.l); R(16, 7, 3, 1, K.l);
  R(24, 5, 2, 1, K.d); R(26, 6, 3, 1, K.d); R(29, 7, 2, 1, K.d);
  for (let side = 0; side < 2; side++) {
    const put = (x, y, w, h, col) => R(side ? 48 - x - w : x, y, w, h, col);
    const lit = side ? K.d : K.l, mid = side ? K.x : K.d, thread = side ? '#86653e' : '#bc9258';
    put(19, 8, 5, 1, mid); put(16, 9, 3, 1, mid); put(14, 10, 2, 1, mid);
    put(19, 9, 5, 1, lit); put(16, 10, 3, 1, lit); put(14, 11, 2, 1, lit);
    put(19, 10, 5, 1, thread); put(16, 11, 3, 1, thread); put(14, 12, 2, 1, thread);
    put(13, 13, 1, 9, mid); put(12, 22, 1, 8, mid); put(13, 30, 1, 7, lit);
    put(12, 13, 1, 9, lit); put(12, 30, 1, 7, mid); put(11, 32, 1, 5, lit);
    put(13, 28, 1, 4, lit); put(14, 32, 1, 5, mid);
    // The border follows the long fold from the band of wool down to the silver pin.
    put(12, 14, 1, 8, thread); put(11, 22, 1, 11, thread); put(12, 33, 1, 8, thread);
    for (const y of [17, 25, 33]) put(y === 25 ? 11 : 12, y, 1, 1, side ? '#bc9258' : '#fbe0a4');
    for (let x = 14; x < 24; x++) {
      const y = x < 16 ? 13 : x < 19 ? 12 : 11;
      put(x, y, 1, 1, x % 3 === 0 ? '#fff6df' : side ? '#911e1b' : '#ba3629');
      put(x, y + 1, 1, 1, x % 3 === 1 ? '#d5bda1' : '#671714');
    }
  }
}

// The same small likeness goes with a name whatever post he asks for. Keep it in the window about the eyes.
function namedFace(R, F, c) {
  const { skin, skinD, skinDD, lid } = c, light = mixHex(skin, '#ffedc6', 0.34);
  const hair = F.hair, dark = shade(hair, 0.65);
  if (F.feature === 'copper') {
    // A copper tuft under the brim and freckles across the bridge of the nose.
    R(16, 15, 4, 1, dark); R(16, 16, 3, 1, hair); R(15, 16, 2, 3, hair); R(15, 19, 1, 1, dark);
    R(16, 16, 1, 2, mixHex(hair, '#ffbe66', 0.44)); R(19, 16, 1, 1, dark);
    R(17, 21, 4, 1, dark); R(17, 20, 2, 1, hair); R(27, 21, 4, 1, dark); R(29, 20, 2, 1, hair);
    for (const [x, y] of [[16, 27], [18, 26], [20, 28], [17, 29], [22, 26], [25, 27], [27, 26], [29, 28], [31, 27]])
      R(x, y, 1, 1, y === 26 ? '#ad5b3a' : '#c88960');
  } else if (F.feature === 'streak') {
    // One pale lock at the temple, and a break in the near brow.
    R(15, 15, 3, 3, hair); R(15, 18, 2, 2, dark);
    R(17, 15, 2, 1, '#f1dbaf'); R(16, 16, 2, 2, '#bbb1a1'); R(16, 16, 1, 2, '#fff0ce');
    R(15, 18, 2, 1, '#b4a89b'); R(15, 19, 1, 2, '#887d75'); R(16, 19, 1, 1, '#b4a89b');
    R(17, 20, 4, 1, dark); R(16, 21, 6, 1, dark); R(18, 20, 1, 1, light); R(19, 21, 1, 1, skin);
    R(27, 20, 4, 1, hair); R(26, 21, 6, 1, dark);
    R(17, 26, 3, 1, light); R(16, 27, 2, 1, light); R(29, 26, 2, 1, skin);
  } else if (F.feature === 'waves') {
    // A wave over his right eye, and the long arches of his brows.
    R(16, 15, 8, 1, hair); R(18, 16, 5, 1, dark); R(22, 17, 2, 1, hair);
    R(21, 18, 2, 1, dark); R(22, 16, 1, 1, mixHex(hair, '#d69d65', 0.2)); R(20, 15, 3, 1, mixHex(hair, '#d69d65', 0.36));
    R(15, 16, 2, 4, dark); R(17, 16, 1, 2, hair); R(31, 15, 2, 4, dark); R(30, 16, 1, 1, hair);
    for (const x of [16, 26]) {
      R(x, 20, 6, 2, x === 16 ? skin : skinD); R(x + 1, 20, 4, 1, dark);
      R(x, 21, 2, 1, hair); R(x + 4, 21, 2, 1, hair);
    }
    R(16, 23, 1, 1, lid); R(31, 23, 1, 1, lid);
  } else if (F.feature === 'sea') {
    // Light under the blue of each eye. The two dots of the iris stay alike.
    for (const x of [17, 27]) {
      R(x, 22, 4, 1, skinDD); R(x, 23, 4, 1, '#273844');
      R(x + 1, 24, 2, 1, '#317292'); R(x + 1, 25, 2, 1, mixHex(skinD, '#91b9bb', 0.42));
      R(x, 26, 3, 1, x === 17 ? light : skin);
    }
    R(16, 24, 1, 1, lid); R(31, 24, 1, 1, lid);
    R(22, 21, 1, 4, light); R(25, 21, 1, 3, skinD);
  } else if (F.feature === 'hollow') {
    // The light catches his high cheekbones and leaves a hollow under each.
    R(16, 26, 3, 1, light); R(18, 27, 2, 1, light); R(16, 28, 3, 1, skinDD);
    R(17, 29, 3, 1, skinD); R(18, 30, 2, 1, skinDD); R(19, 31, 1, 1, skinD);
    R(29, 26, 3, 1, skin); R(27, 27, 3, 1, skin); R(29, 28, 3, 1, skinDD);
    R(28, 29, 3, 1, skinDD); R(28, 30, 1, 1, lid); R(28, 31, 1, 1, skinDD);
    R(22, 20, 1, 3, skinD); R(23, 23, 1, 5, light); R(25, 22, 1, 5, skinDD);
  } else if (F.feature === 'silver') {
    // White tufts at the brows, and the little fans of lines at the eyes.
    for (const x of [16, 26]) {
      R(x, 21, 6, 1, skinDD); R(x + 1, 20, 4, 1, '#d8c9ae');
      R(x + 2, 19, 2, 1, '#b6a38b'); R(x + 1, 20, 2, 1, '#fff3d8'); R(x + 3, 21, 1, 1, '#d9c9b6');
      R(x + 2, 26, 3, 1, skinDD); R(x + 1, 28, 2, 1, x === 16 ? light : skin);
    }
    R(16, 23, 1, 1, skinDD); R(15, 22, 1, 1, skinD); R(31, 23, 1, 1, skinDD); R(32, 22, 1, 1, skinD);
    R(15, 16, 1, 4, '#cfc5af'); R(16, 15, 1, 3, '#eee3cd'); R(32, 15, 1, 4, '#ae9e8d');
    R(19, 17, 6, 1, skinDD); R(20, 18, 5, 1, light); R(23, 19, 1, 3, skinD);
  }
}

// What he has on his head, over his hair, and the small things about his face. (c: his colours, as his portrait has
// them; team: the colour of his house.)
function folkHead(R, F, c, team) {
  const gold = '#e8b545', goldL = '#fff0b0', goldD = '#b6832c';
  // ---- his face ----
  if (F.sign === 'raven') corvinusFace(R, F, c);
  if (F.sign === 'claws') feroxFace(R, F, c);
  if (F.age > 1) {                               // old: the folds from his nose to the corners of his mouth, the hollows under his eyes, a neck gone to cords
    R(20, 29, 1, 2, c.skinD); R(19, 31, 1, 1, c.skinD); R(27, 29, 1, 2, c.skinDD); R(28, 31, 1, 1, c.skinDD); R(17, 27, 3, 1, c.skinD); R(28, 27, 3, 1, c.skinDD); R(22, 36, 1, 3, c.skinD); R(26, 36, 1, 3, c.skinDD);
  }
  if (F.jowl) { R(16, 31, 1, 3, c.skinD); R(17, 34, 2, 1, c.skinD); R(31, 31, 1, 3, c.skinDD); R(29, 34, 2, 1, c.skinDD); R(20, 36, 8, 1, c.skinD); }      // heavy about the jaw, and under the chin
  if (F.wall === 'fasces') magistrateFace(R, F, c);
  if (F.flush) { R(16, 27, 4, 3, 'rgba(205,60,40,.2)'); R(28, 27, 4, 3, 'rgba(205,60,40,.2)'); R(22, 27, 4, 3, 'rgba(205,60,40,.16)'); }
  if (F.wall === 'sheaf') guildFace(R, F, c);
  if (F.woman) {                                 // her lashes, and her mouth
    const rose = mixHex(c.skin, '#b03a3a', 0.5);
    R(16, 23, 1, 1, c.lid); R(31, 23, 1, 1, c.lid); R(22, 31, 4, 1, rose); R(22, 33, 4, 1, mixHex(c.skin, '#c85a52', 0.45));
  }
  if (F.kohl) { const k = mixHex(c.skin, '#241812', 0.6); R(17, 25, 3, 1, k); R(28, 25, 3, 1, k); R(16, 24, 1, 1, '#241812'); R(31, 24, 1, 1, '#241812'); }
  if (F.wall === 'wheel') priestessFace(R, F, c);
  if (F.sign === 'wasp') vespaFace(R, F, c);
  if (F.ash) charunFace(R, F, c);
  if (F.sign === 'eagle') aquilaFace(R, F, c);
  if (F.wall === 'note') philerosFace(R, F, c);
  if (F.wall === 'serpent') glyconFace(R, F, c);
  if (F.wall === 'sword') brennusFace(R, F, c);
  if (F.feature) namedFace(R, F, c);
  if (F.soot) { R(17, 28, 2, 1, 'rgba(20,16,12,.38)'); R(28, 19, 3, 1, 'rgba(20,16,12,.3)'); R(20, 17, 2, 1, 'rgba(20,16,12,.3)'); R(29, 30, 1, 2, 'rgba(20,16,12,.3)'); }
  // ---- what is on his head ----
  const what = F.head, K = what ? clothOf(folkCol(F.headCol, team)) : null;
  if (what === 'hood' || what === 'veil') {
    const veil = what === 'veil', top = veil ? 10 : 13;
    for (let y = 4; y < top; y++) { const w = folkHoodW(y) + (veil && y > 9 ? 1 : 0); R(24 - w, y, w * 2, 1, K.m); if (w > 4) R(24 - w + 1, y, 3, 1, K.l); R(24 + w - Math.min(5, w), y, Math.min(5, w), 1, K.d); R(24 + w - 2, y, 2, 1, K.x); R(24 - w, y, 1, 1, K.d); }
    // its edge about his face, in an arch, and down either side of it
    for (let y = top; y < 37; y++) {
      const w = folkHoodW(y) + (veil ? 1 : 0), in0 = y === top ? (veil ? 7 : 6) : y === top + 1 ? (veil ? 10 : 8) : veil ? 11 : 9;
      R(24 - w, y, w - in0, 1, K.m); R(24 - w, y, 1, 1, K.l); R(24 - in0 - 1, y, 1, 1, K.x); R(24 + in0, y, w - in0, 1, K.d); R(24 + in0, y, 1, 1, K.x); R(24 + w - 1, y, 1, 1, K.x);
    }
    if (veil) priestessVeil(R, K);
    else {
      R(18, 13, 12, 1, 'rgba(0,0,0,.34)'); R(16, 14, 16, 2, 'rgba(0,0,0,.26)'); R(15, 16, 18, 3, 'rgba(0,0,0,.12)');
      if (F.ash) charunHood(R, K, team);
    }
  } else if (what === 'hat') {                   // his broad hat of straw, as he wears it in the yard
    const straw = '#e8d48a', weave = '#b89a50', band = '#5e4829';
    for (let y = 5; y < 10; y++) {
      const w = y === 5 ? 6 : y === 6 ? 8 : 9;
      R(24 - w, y, w * 2, 1, K.m); R(24 - w, y, 4, 1, K.l); R(19, y, 4, 1, straw);
      R(24 + w - 5, y, 4, 1, weave); R(24 + w - 1, y, 1, 1, K.x);
      for (let x = 17 + (y & 1) * 2; x < 31; x += 4) if (x > 24 - w && x < 23 + w) R(x, y, 1, 1, x < 23 ? K.m : K.d);
    }
    R(15, 10, 18, 2, band); R(16, 10, 7, 1, '#9b7235'); R(28, 11, 5, 1, '#362216');
    R(11, 13, 16, 1, K.d); R(12, 11, 4, 1, straw); R(32, 11, 4, 1, weave);
    R(19, 12, 11, 1, K.m); R(10, 12, 9, 1, K.l); R(30, 12, 8, 1, weave); R(27, 13, 10, 1, K.x);
    for (let x = 11; x < 32; x += 4) R(x, 13, 2, 1, x < 21 ? K.m : weave);
    // Two leaves tucked into the band.
    R(30, 9, 2, 2, '#455525'); R(28, 6, 2, 1, '#a5b858'); R(29, 7, 2, 3, '#73913c'); R(29, 7, 1, 2, '#b6ca64');
    R(32, 7, 2, 3, '#455525'); R(33, 6, 2, 3, '#73913c'); R(34, 5, 2, 2, '#9eb455'); R(35, 4, 1, 1, '#cee080');
    R(33, 7, 1, 1, '#bed76c'); R(30, 10, 3, 2, band); R(30, 10, 2, 1, F.pin); R(30, 10, 1, 1, goldL);
    // The stitched brim turns up a little at each end.
    R(10, 11, 2, 1, weave); R(36, 11, 2, 1, K.d);
    for (let x = 12; x < 37; x += 3) R(x, 12, 1, 1, x < 26 ? weave : K.d);
    R(15, 14, 18, 2, 'rgba(0,0,0,.3)'); R(15, 16, 18, 1, 'rgba(0,0,0,.14)');
  } else if (what === 'cap') {                   // a smith's cap of felt
    for (let y = 4; y < 13; y++) { const w = y < 5 ? 2 : y < 6 ? 4 : y < 7 ? 6 : y < 8 ? 7 : y < 9 ? 8 : 9; R(24 - w, y, w * 2, 1, K.m); R(24 - w + 1, y, Math.min(3, w), 1, K.l); R(24 + w - Math.min(4, w), y, Math.min(4, w), 1, K.d); R(24 + w - 1, y, 1, 1, K.x); }
    // The felt is pressed in at the crown and turned up in a heavy band.
    R(22, 5, 3, 1, K.d); R(21, 6, 3, 1, K.l); R(24, 6, 2, 1, K.x);
    R(25, 7, 3, 1, K.d); R(27, 8, 2, 2, K.d); R(26, 9, 1, 2, K.l);
    R(16, 9, 3, 1, K.m); R(19, 8, 1, 2, K.l); R(16, 10, 2, 1, K.d);
    R(14, 11, 20, 2, K.d); R(15, 11, 12, 1, K.l); R(14, 12, 8, 1, K.m);
    R(27, 11, 5, 1, K.m); R(32, 11, 2, 2, K.x);
    // A diagonal tear darned with the same waxed thread as his apron.
    R(19, 10, 2, 1, '#68402b'); R(21, 9, 2, 1, K.x); R(23, 8, 1, 1, K.d);
    R(19, 9, 1, 1, '#ebbf82'); R(21, 8, 1, 1, '#bd7947');
    for (const x of [17, 19, 21]) { R(x, 11, 1, 2, '#68402b'); R(x, 11, 1, 1, '#ebbf82'); }
    R(14, 13, 20, 1, K.d); R(14, 13, 7, 1, K.m); R(28, 13, 6, 1, K.x); R(15, 14, 18, 1, 'rgba(0,0,0,.2)');
  } else if (what === 'cloth') {                 // a cloth tied over his hair, the knot of it at one side
    const band = '#f8efd3', fold = '#b8936c', widths = [4, 7, 9, 9, 10, 10];
    for (let y = 6; y < 12; y++) {
      const w = widths[y - 6];
      R(24 - w, y, w * 2, 1, K.m); R(25 - w, y, 3, 1, K.l);
      R(24 + w - 4, y, 4, 1, K.d); R(24 + w - 1, y, 1, 1, K.x);
    }
    // The folds pull round to the knot above his ear.
    R(20, 6, 6, 1, band); R(18, 8, 5, 1, band); R(17, 9, 3, 1, band);
    R(24, 7, 3, 1, fold); R(27, 8, 2, 1, fold); R(29, 9, 2, 1, fold);
    R(19, 10, 5, 1, K.l); R(24, 9, 4, 1, K.l); R(28, 10, 4, 1, K.x);
    R(14, 12, 20, 3, fold); R(14, 12, 15, 2, band); R(15, 11, 8, 1, K.l);
    R(23, 11, 9, 1, K.m); R(29, 12, 4, 2, K.d); R(15, 15, 18, 1, 'rgba(0,0,0,.16)');
    R(32, 11, 4, 4, K.x); R(33, 10, 2, 1, K.m); R(32, 11, 3, 2, band); R(33, 12, 2, 2, fold);
    R(34, 14, 2, 2, fold); R(34, 16, 3, 3, K.x); R(35, 15, 2, 3, K.m); R(36, 17, 2, 3, K.d); R(36, 17, 1, 2, band);
    // The red check from the edge of his apron runs round the knot and down the free end.
    for (let x = 15; x < 32; x += 4) { R(x, 13, 2, 1, F.edge); R(x + 2, 14, 2, 1, '#e4af85'); }
    R(33, 12, 2, 1, F.edge); R(35, 16, 1, 2, F.edge); R(36, 19, 2, 1, F.edge); R(37, 20, 1, 1, band);
  }
  // ---- and what is put in it, or hung from it ----
  if (F.pins) {
    // The two pins go into the knot from opposite sides.
    R(20, 4, 8, 3, F.hair); R(21, 3, 6, 1, F.hair); R(19, 5, 10, 1, F.hair);
    R(21, 4, 4, 1, '#67544a'); R(20, 5, 3, 1, '#47362b'); R(24, 5, 2, 1, '#47362b');
    R(21, 7, 6, 1, gold); R(22, 7, 2, 1, goldL);
    for (let i = 0; i < 4; i++) { R(18 + i, 2 + i, 1, 1, gold); R(29 - i, 2 + i, 1, 1, goldD); }
    for (const x of [17, 29]) { R(x, 1, 2, 2, gold); R(x, 1, 1, 1, goldL); }
  }
  if (F.rings) for (const x of [13, 34]) {
    R(x, 27, 1, 2, gold); R(x - 1, 29, 1, 2, goldL); R(x + 1, 29, 1, 2, goldD);
    // The dark beads pick up the black of her stola between the gold hoops and pearl drops.
    R(x, 29, 1, 2, F.cloth); R(x, 31, 1, 1, gold);
    R(x - 1, 32, 3, 1, goldD); R(x, 33, 1, 1, gold); R(x, 32, 1, 1, '#fff4ce');
  }
  if (F.stylus) { R(13, 15, 1, 8, '#e6dcc4'); R(13, 20, 1, 3, '#cfc4a2'); R(13, 14, 1, 1, '#5e6670'); R(12, 15, 1, 2, '#e6dcc4'); }      // his pen, behind his ear
}

// ---------- the four pictures of the bar at the side ----------
// Over each of the four figures of the bar at the side (the week, the purse, the fame of the house, the games to
// come) there is a small picture of what the figure counts, wherever the bar has the height for one (the styles say
// when). They are painted as the pictures of the places are, in dots, W across and H down and two screen pixels to
// the dot, and the foot of each is its ground: a taller one has only more sky over it, or more wall. Each is told
// what it is to show (s), so that any state of it can be asked for; what the campaign has it show is read off the
// campaign by sidePaint (main.js).

// A colour as the light of the hour leaves it: each of its three parts by the same part of the tint (the pictures
// of the places lay their tint over themselves to multiply, which comes to the same).
const sideTints = new Map();
function sideLit(c, tint) {
  if (tint === '#ffffff') return c;
  const key = c + tint; let v = sideTints.get(key);
  if (!v) {
    const a = colourOf(c), b = colourOf(tint);
    v = a && b ? '#' + [0, 1, 2].map(i => Math.round(a[i] * b[i] / 255).toString(16).padStart(2, '0')).join('') : c;
    if (sideTints.size > 4000) sideTints.clear();
    sideTints.set(key, v);
  }
  return v;
}

// The sky of a small picture, from its top down to the row gy: the colours of the hour, the stars, the sun or the
// moon on its way across (unless it is to be bare of them), and the clouds going over. (air: the sky and the
// weather, as sidePaint gives them.)
function sideHeaven(R, W, gy, T, air, bare) {
  const sky = air.sky, wx = air.wx, n = sky.bands.length, night = sky.night, over = Math.min(1, wx.over || 0);
  for (let y = 0; y < gy; y += 2) { const p = y / Math.max(1, gy - 1) * (n - 1), i = Math.min(n - 2, Math.floor(p)); R(0, y, W, 2, mixHex(sky.bands[i], sky.bands[i + 1], p - i)); }
  const sk = clamp((night - 0.42) / 0.5, 0, 1), starry = sk * sk * (3 - 2 * sk) * (1 - over * 0.85);
  if (starry > 0.05) for (let i = 0; i < 16; i++) {
    const x = (i * 23 + 5) % W, y = (i * 11 + 2) % Math.max(4, gy - 5), tw = 0.5 + 0.5 * Math.sin(T * (1.1 + (i % 5) * 0.35) + i * 2.1);
    R(x, y, 1, 1, `rgba(244,246,255,${(starry * (i % 4 ? 0.3 + 0.5 * tw : 0.6 + 0.4 * tw)).toFixed(2)})`);
  }
  const at = p => [Math.round(5 + (p[0] - 40) / 510 * (W - 10)), Math.round(3 + (p[1] - 12) / (SKY_SET - 12) * (gy - 1))];
  if (sky.sun && over < 0.75 && !bare) {
    const [sx, sy] = at(sky.sun), low = clamp((sky.shadow.len - 2) / 12, 0, 1), rim = sky.sunCol, hot = mixHex(rim, '#fffdf0', 0.75 * (1 - low * 0.7));
    if (low > 0.25) { const a = (low - 0.25) * 0.5 * (1 - over) * (0.25 + 0.75 * sky.up); R(sx - 16, gy - 3, 32, 3, `rgba(255,190,120,${(a * 0.5).toFixed(3)})`); R(sx - 9, gy - 6, 18, 6, `rgba(255,200,130,${(a * 0.45).toFixed(3)})`); }      // the land's edge lit where it is going down or coming up
    for (const [w, h] of [[11, 5], [9, 9], [5, 11]]) R(sx - (w >> 1), sy - (h >> 1), w, h, `rgba(255,236,170,${(0.09 * (1 - over)).toFixed(3)})`);      // its glare
    R(sx - 1, sy - 3, 3, 7, rim); R(sx - 3, sy - 1, 7, 3, rim); R(sx - 2, sy - 2, 5, 5, rim);
    R(sx - 1, sy - 2, 3, 5, hot); R(sx - 2, sy - 1, 5, 3, hot);
  }
  if (sky.moon && over < 0.9 && !bare) {
    const [mx, my] = at(sky.moon), c = mixHex('#e8ecf4', sky.bands[0], over * 0.6);
    R(mx - 1, my - 3, 3, 7, c); R(mx - 3, my - 1, 7, 3, c); R(mx - 2, my - 2, 5, 5, c);
    R(mx - 1, my - 1, 2, 1, '#c3cad8'); R(mx + 1, my + 1, 1, 1, '#c3cad8'); R(mx - 2, my + 1, 1, 1, '#c3cad8');
  }
  const nC = 2 + Math.round(over * 3), drift = T * 0.5 + (typeof sceneRun === 'function' ? sceneRun('side', T, wx.gust || 0) * 2.5 : 0);
  const body = sky.cloud, top = mixHex(body, '#ffffff', 0.5 * (1 - night)), under = mixHex(body, '#5c6472', 0.22 + over * 0.3);
  for (let i = 0; i < nC; i++) {
    const w = 8 + Math.floor(wildHash(i, 1, 77) * 7), y = 1 + Math.floor(wildHash(i, 2, 77) * Math.max(1, gy - 13));
    const x = Math.round((wildHash(i, 3, 77) * (W + 26) + drift * (0.5 + wildHash(i, 4, 77))) % (W + 26)) - 16;
    R(x + 2, y, w - 5, 1, top); R(x, y + 1, w, 1, body); R(x + 1, y + 2, w - 3, 1, under);
  }
}
// What falls out of it, over the whole of a picture: rain, slanting, or snow, drifting down.
function sideFall(R, W, H, T, wx) {
  for (let i = 0, n = Math.round((wx.rain || 0) * 16); i < n; i++) R((Math.round(wildHash(i, 1, 91) * W - T * 9) % W + W) % W, Math.round(wildHash(i, 2, 91) * H + T * 46) % H, 1, 2, 'rgba(206,222,240,.6)');
  for (let i = 0, n = Math.round((wx.snow || 0) * 14); i < n; i++) R(Math.round(wildHash(i, 3, 91) * W + Math.sin(T * 0.8 + i) * 2 + W) % W, Math.round(wildHash(i, 4, 91) * H + T * 5 * (0.6 + wildHash(i, 5, 91))) % H, 1, 1, '#ffffff');
}

// The week: the country round the school at this hour of this season. Hills, a farm among its cypresses on the
// nearer one, a path up to it, and a tree in the near field that is in blossom in spring, in full leaf and fruit in
// summer, red and letting go of its leaves in autumn and bare in winter, with snow on everything when snow lies.
// (s: season, 0 to 3 from spring; air, the sky and the weather.)
function sideSky(R, W, H, T, s) {
  const air = s.air, sky = air.sky, wx = air.wx, se = s.season, gy = H - 9, night = sky.night, gust = wx.gust || 0;
  const white = Math.min(1, (wx.white || 0) * 1.5), SNOW = '#eef3f8';
  const L = (c, lies) => sideLit(lies && white > 0.04 ? mixHex(c, SNOW, white * lies) : c, sky.tint);
  sideHeaven(R, W, gy + 1, T, air);
  // the far hills and the nearer one
  const h1 = x => 4 + Math.round(2.2 * Math.sin(x * 0.11 + 0.6) + 1.3 * Math.sin(x * 0.27 + 2)), h2 = x => Math.max(0, 2 + Math.round(2 * Math.sin(x * 0.07 + 3.4) + 0.8 * Math.sin(x * 0.23 + 1)));
  const far = L(['#8fb3a4', '#9fb59a', '#b0a58c', '#a3aeb0'][se], 0.8), farD = L(['#7da293', '#8ea389', '#9e937b', '#929d9f'][se], 0.8);
  const near = L(['#7da858', '#97a350', '#a48c4c', '#8d9074'][se], 1), nearD = L(['#6a9549', '#838f42', '#8f783f', '#7a7d63'][se], 0.9);
  for (let x = 0; x < W; x++) { const h = h1(x); R(x, gy - h, 1, h + 1, far); if (h1(x + 1) < h) R(x, gy - h, 1, 2, farD); }
  for (let x = 0; x < W; x++) { const h = h2(x); R(x, gy - h, 1, h + 1, near); if (h2(x + 1) < h || wildHash(x, 7, 31) < 0.14) R(x, gy - h + 1, 1, 1, nearD); }
  // the farm, and its cypresses
  { const by = gy - h2(47) + 1, lamp = night > 0.4;
    for (const cx of [40, 55]) { const cb = gy - h2(cx) + 1; R(cx, cb - 7, 2, 7, L('#2f5a3a', 0.25)); R(cx, cb - 6, 1, 5, L('#40754a', 0.25)); R(cx, cb - 8, 1, 1, L('#2f5a3a', 1)); }
    R(44, by - 4, 9, 4, L('#eadfc6')); R(51, by - 4, 2, 4, L('#cdbfa2'));
    R(43, by - 6, 11, 2, L('#b8523a', 0.9)); R(43, by - 6, 11, 1, L('#d2704e', 1));
    R(47, by - 2, 1, 2, L('#4a3324')); R(45, by - 3, 1, 1, lamp ? '#ffd27a' : L('#5a4634')); R(49, by - 3, 1, 1, lamp ? '#ffc86a' : L('#5a4634'));
    if (se >= 2) for (let q = 0; q < 3; q++) { const k = (T * 0.35 + q / 3) % 1; R(52 + Math.round(k * 2 + gust * k * 4), by - 7 - Math.round(k * 5), 1, 1, `rgba(226,226,230,${(0.6 * (1 - k)).toFixed(2)})`); }      // the hearth is lit when the year turns cold
  }
  // the near field, the path across it, and what the season has put in it
  const g0 = ['#86b257', '#b3a655', '#a58f50', '#9c9b78'][se];
  for (let r = 0; r < 9; r++) R(0, gy + r, W, 1, L(shade(g0, 1.04 - r * 0.028), 1));
  for (let x = 0; x < W; x++) for (let r = 1; r < 9; r++) { const k = wildHash(x, r, 33); if (k < 0.1) R(x, gy + r, 1, 1, L(shade(g0, k < 0.05 ? 0.88 : 1.12), 1)); }
  for (let r = 0; r < 9; r++) R(Math.round(47 - r * 1.7 - (r > 4 ? (r - 4) * 0.8 : 0)), gy + r, 2 + (r > 3 ? 1 : 0) + (r > 6 ? 1 : 0), 1, L('#d8c69a', 0.85));
  if (se === 0) for (let i = 0; i < 9; i++) R(Math.floor(wildHash(i, 1, 35) * W), gy + 2 + Math.floor(wildHash(i, 2, 35) * 7), 1, 1, L(['#f4e04a', '#f29a9a', '#ffffff'][i % 3], 0.6));
  if (se === 1) { const sway = Math.round(Math.sin(T * 1.6) * gust);      // a strip of wheat, and poppies along it
    R(44, gy + 4, 21, 5, L('#d2b146')); for (let x = 44; x < W; x++) { R(x + sway, gy + 3 + (x % 2), 1, 1, L('#eed670')); if (x % 3 === 0) R(x, gy + 6, 1, 3, L('#b3923a')); }
    for (let i = 0; i < 4; i++) R(40 + i * 7 - (i % 2) * 3, gy + 5 + (i % 3), 1, 1, L('#d8452e')); }
  if (se === 2) for (let i = 0; i < 11; i++) R(4 + Math.floor(wildHash(i, 1, 37) * 26), gy + 2 + Math.floor(wildHash(i, 2, 37) * 7), 1, 1, L(['#c9782c', '#9c4c24', '#e0a03a'][i % 3], 0.9));
  if (white > 0.3) for (let i = 0; i < 6; i++) R(Math.floor(wildHash(i, 1, 39) * (W - 5)), gy + 2 + Math.floor(wildHash(i, 2, 39) * 7), 4, 1, L('#d5dfec'));      // the blue in the hollows of the snow
  // the tree
  { const tx = 14, cx = tx + 1, top = gy - 15, lean = i => Math.round((1 - i / 8) * gust * 1.6 * Math.sin(T * 2.4 + i * 0.3));
    R(tx + 2, gy + 3, 8, 1, 'rgba(20,16,10,.2)');
    R(tx, gy - 6, 2, 10, L('#5a3d24')); R(tx, gy - 6, 1, 10, L('#7a5634')); R(tx - 1, gy + 3, 4, 1, L('#4a3220'));
    if (se === 3) {      // bare: a fork of boughs, and snow along the top of each when it lies
      const B = [[cx - 1, gy - 10, 1, 4], [cx - 3, gy - 12, 1, 3], [cx - 2, gy - 10, 1, 1], [cx - 5, gy - 13, 2, 1], [cx + 1, gy - 9, 1, 3], [cx + 2, gy - 12, 1, 4], [cx + 3, gy - 13, 1, 1], [cx + 4, gy - 14, 2, 1], [cx, gy - 14, 1, 5], [cx - 1, gy - 16, 1, 2], [cx + 4, gy - 10, 2, 1], [cx - 4, gy - 9, 2, 1]];
      for (const [x, y, w, h] of B) R(x, y, w, h, L('#5a3d24'));
      if (white > 0.3) for (const [x, y, w] of B) R(x, y - 1, w, 1, L(SNOW));
    } else {
      const C = [['#6faa4a', '#8fc866', '#55893c'], ['#3f7a34', '#5a9a44', '#2c5a2a'], ['#c9782c', '#e9aa3c', '#9c4c24']][se], hw = [2, 4, 5, 6, 6, 6, 5, 4, 2];
      hw.forEach((w, i) => { const x = cx - w + lean(i), y = top + i; R(x, y, w * 2 + 1, 1, L(C[0])); if (i < 5) R(x + 1, y, Math.max(1, w - 1), 1, L(C[1])); else R(cx + 1 + lean(i), y, w, 1, L(C[2])); });
      for (let i = 0; i < 12; i++) { const r = 1 + Math.floor(wildHash(i, 1, 41) * 7), x = cx - hw[r] + 1 + Math.floor(wildHash(i, 2, 41) * (hw[r] * 2 - 1)) + lean(r);
        if (se === 0) R(x, top + r, 1, 1, L(i % 3 ? '#fbd3dc' : '#ffffff'));
        else if (se === 1 && i < 4) R(x, top + r, 1, 1, L('#d8452e'));
        else if (se === 2 && i < 5) R(x, top + r, 1, 1, L('#f4cf5a')); }
      if (se === 2) for (let i = 0; i < 5; i++) { const k = (T * 0.16 + i * 0.21) % 1; R(Math.round(cx - 6 + wildHash(i, 3, 41) * 13 + Math.sin(T * 1.3 + i * 2) * 2 + gust * k * 8), Math.round(top + 6 + k * 12), 1, 1, L(i % 2 ? '#e9aa3c' : '#c9782c')); }      // and a leaf or two on its way down
      if (white > 0.3) R(cx - 3, top - 1, 7, 1, L(SNOW));
    }
  }
  sideFall(R, W, H, T, wx);
}

// The purse: the strongbox of the house on its table, by lamplight. What is in it is seen as it grows: coin laid by
// coin in stacks beside the box (n of them, for the purse p), gold heaped over the rim once the box is filling, a
// bag of it and then a cup beside. With the house in debt the box stands open and empty, a web in its lid, and the
// tally of what is owed lies where the coin was.
function sidePurse(R, W, H, T, s) {
  const p = s.purse, ty = H - 6, debt = p < 0;
  const n = debt ? 0 : clamp(Math.round(7 * Math.log10(1 + p / 12)), 0, 38), full = debt ? 0 : clamp(Math.log10(1 + p / 300) / 2.2, 0, 1);
  const fl = Math.sin(T * 9) * 0.5 + Math.sin(T * 23) * 0.5, lit = debt ? 0.5 : 1;
  // the wall, in courses, a window high in it with the sky of the hour beyond its bars, and the light of the lamp on it
  R(0, 0, W, H, '#2b2019');
  for (let y = (H - 6) % 6, r = 0; y < ty; y += 6, r++) { R(0, y, W, 1, '#231913'); for (let x = (r % 2) * 7 + 3; x < W; x += 14) R(x, y - 5, 1, 5, '#251b15'); }
  const lx = 42, ly = Math.max(7, ty - 20);      // (the lamp, which hangs from the roof on its chain: its light is round on the wall)
  { const wx0 = W - 13, wy = 2 + ((ly - 7) >> 1), c = s.air ? s.air.sky.bands[1] : '#a9cfdc'; R(wx0 - 1, wy, 9, 8, '#17100c'); R(wx0, wy + 1, 7, 6, c); R(wx0 + 2, wy + 1, 1, 6, '#17100c'); R(wx0 + 4, wy + 1, 1, 6, '#17100c'); R(wx0 - 1, wy + 8, 9, 1, '#3a2d24'); }
  for (const [r, a] of [[17, 0.035], [13, 0.045], [9, 0.06], [5, 0.08]]) for (let dy = -r; dy <= r; dy++) { const hw = Math.round(Math.sqrt(r * r - dy * dy) * 1.25); if (ly + dy >= 0 && ly + dy < ty) R(lx - hw, ly + dy, hw * 2 + 1, 1, `rgba(255,186,104,${(a * lit).toFixed(3)})`); }
  // the table
  R(0, ty, W, 1, '#a07a48'); R(0, ty + 1, W, 1, '#7a5634'); R(0, ty + 2, W, 4, '#3e2a1c'); for (let x = 9; x < W; x += 17) R(x, ty + 2, 1, 4, '#33221a'); R(0, ty + 2, W, 1, '#2e2018');
  // the box: its lid thrown back, its body bound with iron
  const bx = 4, bw = 24, bt = ty - 11, IR = '#4a4a52', IRL = '#74747e', WD = '#6e4c2c', WDL = '#8a6238', WDD = '#523820';
  R(bx, bt - 8, bw, 7, WDD); R(bx, bt - 8, bw, 1, WD); R(bx + 1, bt - 6, bw - 2, 4, '#3a2618'); for (const x of [bx + 3, bx + bw - 5]) { R(x, bt - 8, 2, 7, IR); R(x, bt - 8, 1, 7, IRL); }
  R(bx + 1, bt - 1, bw - 2, 1, '#17100c');
  if (debt) { for (let i = 0; i < 5; i++) R(bx + bw - 3 - i, bt - 7 + i, 1, 1, 'rgba(210,210,214,.5)'); R(bx + bw - 6, bt - 6, 1, 3, 'rgba(210,210,214,.35)'); R(bx + bw - 5, bt - 4, 3, 1, 'rgba(210,210,214,.35)'); }      // a web in the corner of the lid
  const G0 = '#e0aa3e', GL = '#f8dc88', GD = '#a87a26', GS = '#c4902e';
  if (full > 0.3) {      // the heap over the rim
    const mh = 1 + Math.round((full - 0.3) / 0.7 * 5);
    for (let r = 0; r < mh; r++) { const w = bw - 4 - r * 3, x = bx + 2 + Math.round(r * 1.5); if (w < 2) break; R(x, bt - 1 - r, w, 1, r % 2 ? GS : G0); R(x + 1 + (r * 5) % Math.max(1, w - 3), bt - 1 - r, 2, 1, GL); if (w > 6) R(x + w - 3 - (r * 3) % 4, bt - 1 - r, 1, 1, GD); }
  }
  R(bx, bt, bw, 11, WD); R(bx, bt, bw, 1, WDL); for (let y = bt + 3; y < ty; y += 4) R(bx, y, bw, 1, WDD); R(bx + bw - 1, bt, 1, 11, WDD);
  for (const x of [bx + 3, bx + bw - 5]) { R(x, bt, 2, 11, IR); R(x, bt, 1, 11, IRL); R(x, bt + 5, 2, 1, '#2e2e34'); }
  R(bx, ty - 1, bw, 1, IR); R(bx + 10, bt + 3, 4, 5, IR); R(bx + 10, bt + 3, 4, 1, IRL); R(bx + 11, bt + 5, 2, 2, '#17100c'); R(bx - 1, ty - 1, 2, 1, IR); R(bx + bw - 1, ty - 1, 2, 1, IR);
  // the stacks: each coin goes on whichever of them is furthest from as high as it is to be
  const SX = [31, 36, 41, 46, 51, 56], MAXH = [7, 9, 6, 8, 5, 3], hs = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) { let b = 0; for (let k = 1; k < 6; k++) if (hs[k] / MAXH[k] < hs[b] / MAXH[b]) b = k; hs[b]++; }
  hs.forEach((h, k) => { const x = SX[k];
    for (let q = 0; q < h; q++) { R(x, ty - 1 - q, 4, 1, q % 2 ? GS : G0); R(x + 3, ty - 1 - q, 1, 1, GD); }
    if (h) { R(x, ty - h, 4, 1, GL); R(x + 3, ty - h, 1, 1, G0); } });
  if (n > 2) { R(27, ty - 1, 3, 1, G0); R(28, ty - 1, 1, 1, GL); }
  if (n > 9) { R(60, ty - 1, 3, 1, G0); R(61, ty - 1, 1, 1, GL); }
  if (p >= 1500) { const x = 59, y = ty - (n > 9 ? 2 : 1); R(x - 1, y - 4, 6, 5, '#8a5c3a'); R(x - 1, y - 4, 2, 5, '#a8744c'); R(x, y - 6, 4, 2, '#8a5c3a'); R(x, y - 5, 4, 1, '#3a2618'); R(x + 1, y - 7, 2, 1, G0); }      // a bag, its neck tied, a coin showing
  if (p >= 12000) { const x = 21, y = bt - 1 - Math.round((full - 0.3) / 0.7 * 5); R(x, y - 5, 5, 3, G0); R(x, y - 5, 5, 1, GL); R(x + 1, y - 2, 3, 1, GS); R(x + 2, y - 1, 1, 1, GD); R(x - 1, y - 5, 1, 2, GS); R(x + 5, y - 5, 1, 2, GS); R(9, y - 1, 2, 2, '#c23b2e'); R(9, y - 1, 1, 1, '#ef7a66'); }      // a cup on the heap, and a red stone
  if (debt) { R(34, ty - 2, 12, 2, '#5a3a22'); R(34, ty - 2, 12, 1, '#7a5634'); R(35, ty - 2, 10, 1, '#2a1c14'); for (let i = 0; i < 4; i++) R(36 + i * 2, ty - 2, 1, 1, '#c23b2e'); R(48, ty - 1, 5, 1, '#8a8a90'); R(52, ty - 2, 1, 1, '#8a8a90'); }      // the tablet of what is owed, and the stylus by it
  // the lamp, and a glint going from stack to stack
  for (let y = 0; y < ly - 1; y += 2) R(lx, y, 1, 1, '#6a5a3a');
  R(lx - 3, ly + 1, 7, 1, '#c49a3e'); R(lx - 2, ly + 2, 5, 1, '#8a6a2a'); R(lx - 1, ly + 3, 3, 1, '#6a4a1a'); R(lx - 4, ly, 2, 1, '#8a6a2a'); R(lx + 3, ly, 1, 1, '#8a6a2a');
  { const up = fl > 0.2 && !debt ? 1 : 0; R(lx + 2, ly - 1 - up, 1, 2 + up, debt ? '#d9903a' : '#ffd27a'); R(lx + 2, ly, 1, 1, '#fff2c0'); if (!debt && fl > -0.3) R(lx + 2, ly - 2 - up, 1, 1, '#f0903a'); }
  if (n > 0) { const gi = Math.floor(T / 1.7), ph = (T / 1.7) % 1, live = hs.map((h, k) => (h ? k : -1)).filter(k => k >= 0), k = live[Math.floor(wildHash(gi, 3, 55) * live.length)];
    if (ph < 0.2) { const x = SX[k] + 1, y = ty - hs[k]; R(x, y, 1, 1, '#ffffff'); if (ph > 0.05 && ph < 0.15) { R(x - 1, y, 3, 1, '#fff6d8'); R(x, y - 1, 1, 3, '#fff6d8'); } } }
  if (debt) R(0, 0, W, H, 'rgba(10,8,20,.28)');
}

// The fame of the house: its laurels. A wreath hangs on a red cloth, and it comes into leaf as the fame goes from what
// opened this arena to what opens the next (part, 0 to 1): leaf after leaf from the knot of the ribbon up both sides,
// and what is still to be won only the shadow of a leaf. In the middle of it is the mark of the arena the house fights
// in (tier): the wooden swords of the pits, a shield, a helmet, a gilded one, and at Rome the eagle.
function sideLaurel(R, W, H, T, s) {
  const part = clamp(s.part, 0, 1), tierNo = s.tier, cx = W >> 1, ry = Math.min(12, (H >> 1) - 5), rx = 13, cy = Math.round(H / 2) - 1;
  const CL = '#4c1b1d', CLD = '#3e1517', CLL = '#5a2224', GO = '#a87a26', GOL = '#d9a441';
  R(0, 0, W, H, CL);
  for (const x of [8, 21, 44, 57]) { R(x, 0, 1, H, CLD); R(x + 1, 0, 2, H, CLL); R(x + 3, 0, 1, H, CLD); }
  for (let y = 3; y < H - 3; y += 2) for (let x = (y % 4) * 2; x < W; x += 8) R(x, y, 1, 1, 'rgba(0,0,0,.1)');      // the weave of it
  R(0, 0, W, 2, GO); R(0, 0, W, 1, GOL); for (let x = 1; x < W; x += 4) R(x, 1, 2, 1, '#6a4a1a');
  R(0, H - 2, W, 2, GO); R(0, H - 2, W, 1, GOL); for (let x = 2; x < W; x += 3) R(x, H - 1, 1, 1, '#6a4a1a');
  // the wreath
  const N = 11, won = Math.round(part * N * 2), gold = tierNo >= 4 && part >= 1, at = (side, th) => [cx + side * rx * Math.sin(th), cy + ry * Math.cos(th)];
  for (const side of [-1, 1]) for (let q = 0; q <= 44; q++) { const th = (0.06 + q / 44 * 0.86) * Math.PI, [x, y] = at(side, th); R(Math.round(x), Math.round(y), 1, 1, q / 44 * N * 2 < won + (side > 0 ? 0 : 1) ? '#7a6a32' : '#33181a'); }
  const sheen = (T * 0.22) % 1.6;
  for (let k = 0; k < N; k++) for (const side of [-1, 1]) {
    const j = k * 2 + (side > 0 ? 1 : 0), th = (0.1 + (k + 0.5) / N * 0.82) * Math.PI, out = k % 2 ? -1.2 : 1.2;
    const tx = side * rx * Math.cos(th), ty = -ry * Math.sin(th), tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl;
    const [px, py] = at(side, th), bx = Math.round(px + side * Math.sin(th) * out), by = Math.round(py + Math.cos(th) * out), ex = Math.round(px + side * Math.sin(th) * out + ux * 2), ey = Math.round(py + Math.cos(th) * out + uy * 2);
    if (j >= won) { R(bx, by, 2, 2, '#3a1a1c'); R(ex, ey, 2, 1, '#3a1a1c'); continue; }
    const lit = Math.abs(k / N - sheen) < 0.09, newest = j === won - 1 && part < 1, pulse = newest ? 0.5 + 0.5 * Math.sin(T * 3) : 0;
    const base = gold ? '#c4902e' : '#3f7334', mid = gold ? '#e0aa3e' : '#5f9a44', tip = gold ? '#f8dc88' : lit ? '#c8e88a' : '#9ccc62';
    R(bx, by, 2, 2, base); R(ex, ey, 2, 2, mid); R(ex + (ux > 0.3 ? 1 : 0), ey + (uy > 0.3 ? 1 : 0), 1, 1, newest ? mixHex(tip, '#fff6c8', pulse) : tip);
  }
  { const y = cy + ry; R(cx - 1, y, 3, 2, '#c23b2e'); R(cx - 1, y, 3, 1, '#ef7a66'); R(cx - 4, y + 1, 3, 1, '#c23b2e'); R(cx - 5, y + 2, 2, 2, '#a02c24'); R(cx + 2, y + 1, 3, 1, '#c23b2e'); R(cx + 4, y + 2, 2, 2, '#a02c24'); }
  // the mark of the arena
  const ST = '#c1c7cc', STD = '#8d9094', WD = '#a8834a', WDD = '#6e4c2c';
  if (tierNo <= 0) { for (let i = 0; i < 9; i++) { R(cx - 4 + i, cy - 4 + i, 2, 1, i < 2 ? WDD : WD); R(cx + 3 - i, cy - 4 + i, 2, 1, i < 2 ? WDD : '#c9a763'); } R(cx - 4, cy - 2, 3, 1, WDD); R(cx + 2, cy - 2, 3, 1, WDD); }
  else if (tierNo === 1) { for (const [dy, w] of [[-5, 5], [-4, 7], [-3, 9], [-2, 9], [-1, 11], [0, 11], [1, 11], [2, 9], [3, 9], [4, 7], [5, 5]]) R(cx - (w >> 1), cy + dy, w, 1, Math.abs(dy) > 3 ? '#8a3a2e' : '#a8452e'); for (const [dy, w] of [[-5, 5], [5, 5]]) R(cx - (w >> 1), cy + dy, w, 1, '#c49a3e'); R(cx - 5, cy - 1, 1, 3, '#c49a3e'); R(cx + 5, cy - 1, 1, 3, '#c49a3e'); R(cx - 1, cy - 1, 3, 3, ST); R(cx - 1, cy - 1, 2, 1, '#ffffff'); R(cx, cy - 4, 1, 3, '#d9a441'); R(cx, cy + 2, 1, 3, '#d9a441'); }
  else if (tierNo < 4) { const g = tierNo === 3, M = g ? '#e0aa3e' : ST, MD = g ? '#a87a26' : STD, ML = g ? '#f8dc88' : '#eef1f4';
    R(cx - 2, cy - 5, 5, 1, M); R(cx - 3, cy - 4, 7, 3, M); R(cx - 3, cy - 4, 2, 2, ML); R(cx - 5, cy - 1, 11, 1, MD); R(cx - 5, cy - 1, 4, 1, M);
    R(cx - 3, cy, 7, 4, MD); R(cx - 2, cy + 1, 2, 1, '#17100c'); R(cx + 1, cy + 1, 2, 1, '#17100c'); R(cx, cy, 1, 4, M); R(cx - 3, cy + 4, 2, 1, MD); R(cx + 2, cy + 4, 2, 1, MD);
    R(cx - 1, cy - 7 - (g ? 1 : 0), 3, 2 + (g ? 1 : 0), '#c23b2e'); R(cx - 3, cy - 6, 2, 1, '#c23b2e'); R(cx + 2, cy - 6, 2, 1, '#a02c24'); R(cx - 1, cy - 7 - (g ? 1 : 0), 1, 1, '#ef7a66'); }
  else { const G0 = '#e0aa3e', GL = '#f8dc88', GD = '#a87a26';
    R(cx - 1, cy - 2, 3, 5, G0); R(cx, cy - 4, 2, 2, G0); R(cx, cy - 4, 1, 1, GL); R(cx + 2, cy - 3, 1, 1, GD); R(cx - 1, cy + 3, 1, 1, GD); R(cx + 1, cy + 3, 1, 1, GD);
    for (const [dx, dy, w] of [[2, -3, 3], [2, -2, 5], [2, -1, 6], [2, 0, 4], [2, 1, 2]]) { R(cx + dx, cy + dy, w, 1, dy < -1 ? GL : G0); R(cx - dx - w + 1, cy + dy, w, 1, dy < -1 ? GL : G0); }
    R(cx - 6, cy + 5, 13, 1, GD); R(cx - 4, cy + 4, 9, 1, G0); }
}

// The games to come: the arena at this hour, seen from before its gate and a little from above, so that it is round:
// its near wall, and over the rim of that the far side of it from within. It is the arena the house fights in (tier),
// as the fights have it: the fence of logs round the pits with the bank the village stands on, the rough stone of a
// provincial arena, a city's two storeys of arches, marble under its awning, and (4) the Emperor's, under purple with
// his eagle over the gate. With the games far off it stands shut and empty, a dog asleep by the gate; three weeks out
// the banners are hung and a man is painting the day on the wall; in the week of the games (dg 0) the gate is open,
// the flags are out, the seats are full and the town is still going in. And shut for the building (shut), half of it
// has only its lower storey, behind scaffolding. (s: dg, weeks to the games; shut; tier; air.)
function sideGames(R, W, H, T, s) {
  const air = s.air, sky = air.sky, wx = air.wx, night = sky.night, dg = s.dg, shut = !!s.shut, t = clamp(s.tier, 0, 4), th = THEMES[t];
  const L = c => sideLit(c, sky.tint), on = !shut && dg === 0, soon = !shut && dg <= 3, cx = W >> 1, gust = wx.gust || 0, DK = '#2a1c14';
  // (the ring: a to either side of the gate, its rim an oval b deep; its wall wh high, and less in a low picture, which
  // keeps the sky over it; of that the lower storey h1 and the upper h2)
  const a = [24, 27, 29, 30, 30][t], b = 4, gy = H - 9, wh = clamp(H - 18, 6, [6, 10, 13, 14, 14][t]), ecy = gy - wh;
  const h1 = t === 0 ? wh : t === 1 ? Math.max(6, wh - 2) : clamp(Math.round(wh * 0.6), 6, 8), h2 = wh - h1;
  const k = x => Math.sqrt(Math.max(0, 1 - Math.pow((x - cx) / a, 2)));
  const less = x => (shut && x > cx + 4 + Math.sin(x) * 1.5 ? h2 : 0);      // (building: so far along, only the lower storey stands)
  const back = x => Math.round(ecy - b * k(x)) + less(x), front = x => Math.round(ecy + b * k(x)) + less(x), foot = x => Math.round(ecy + b * k(x)) + wh;
  const drum = x => 1.04 - 0.3 * Math.pow((x - cx) / a, 2);      // (lightest before the gate, darker as the wall goes round)
  const gfy = foot(cx);
  sideHeaven(R, W, gy + 1, T, air, true);
  // the hills behind, and the ground it stands on, with the way worn to its gate
  for (let x = 0; x < W; x++) { const h = 5 + Math.round(2.2 * Math.sin(x * 0.12 + 2.2) + 1.2 * Math.sin(x * 0.31)); R(x, gy - h, 1, h + 1, L('#8fa88a')); if (wildHash(x, 3, 67) < 0.2) R(x, gy - h + 1, 1, 1, L('#7d9679')); }
  const sand = t === 0 ? '#b9a06a' : '#cfb47c';
  for (let r = 0; r < 9; r++) R(0, gy + r, W, 1, L(shade(sand, 0.93 + r * 0.018)));
  for (let x = 0; x < W; x++) for (let r = 1; r < 9; r++) { const q = wildHash(x, r, 61); if (q < 0.08) R(x, gy + r, 1 + (q < 0.02 ? 1 : 0), 1, L(shade(sand, q < 0.04 ? 0.86 : 1.1))); }
  for (let r = 0; r < 5; r++) R(cx - 5 - r, gfy + r, 11 + r * 2, 1, L(shade(sand, 1.07)));
  if (t === 0) {      // the pits are out among the fields: grass, and a tree either side
    for (let x = 0; x < W; x += 3) if (wildHash(x, 2, 63) < 0.5) R(x, gy + (x % 2), 2, 1, L('#7f9a4b'));
    for (const [x, h] of [[1, 9], [4, 6], [W - 6, 7], [W - 3, 10]]) { R(x + 1, gy - 2, 1, 3, L('#5a3d24')); R(x, gy - h, 3, h - 2, L('#3f6e3a')); R(x, gy - h, 1, h - 3, L('#5a8a48')); R(x + 1, gy - h - 1, 1, 1, L('#3f6e3a')); }
  }
  // the far side of it, from within: the seats and who is on them, or the cloth of the awning with the open middle of it
  const FOLK = ['#b8452e', '#3f6e8a', '#e8dcc0', '#7a5a8a', '#5a8a48', '#d9a441', '#c9966c', '#8a5a3a'];
  for (let x = cx - a; x <= cx + a; x++) {
    const y0 = back(x), n = front(x) - y0, far = 0.84 + 0.16 * Math.round(k(x) * 4) / 4;      // (and it too is darker as it goes round)
    for (let r = 0; r < n; r++) {
      const y = y0 + r, f = r / n, q = wildHash(x, r, 71), up = on && Math.sin(T * 5 + x * 1.7 + r * 2.3) > 0.75; let c, seat = false;
      if (t === 0) { c = f < 0.4 ? (r === 0 && (x >> 1) % 2 ? null : shade('#7a5a34', 0.78 + wildHash(x >> 1, 1, 73) * 0.3)) : f < 0.7 ? '#7d7446' : th.sand; seat = f >= 0.25 && f < 0.7; }
      else if (th.cloth && !shut) { const hole = Math.pow((x - cx) / (a * 0.55), 2) + Math.pow((y - ecy) / 2, 2) < 1; c = hole ? th.stands : shade(th.cloth[((x - cx + 64) >> 2) % 2], r < 2 ? 0.88 : 1.02); seat = hole; }
      else { c = r === 0 ? th.wallTop : shade(r % 2 ? th.wallTop : th.wall, 0.9 - f * 0.14); seat = r > 0; }
      if (on && seat && q < 0.72) c = up ? '#f2e2c4' : FOLK[Math.floor(q * 97) % 8];
      if (c) R(x, y, 1, 1, L(far < 1 ? shade(c, far) : c));
    }
    if (on && night > 0.45 && n > 0) R(x, y0, 1, n, 'rgba(255,190,110,.16)');      // by night it is lit from within
  }
  if (t === 0) { const y = back(cx) - 3; R(cx - 7, y, 15, 2, L('#e8d7b0')); for (let x = cx - 7; x < cx + 8; x += 6) R(x, y, 3, 2, L('#b8452e')); R(cx - 8, y, 1, 4, L('#5e4426')); R(cx + 8, y, 1, 4, L('#5e4426')); }      // the sail over the editor's stand
  if (th.cloth && !shut) for (const d of [-26, -19, -11, -4, 4, 11, 19, 26]) { const x = cx + d; R(x, back(x) - 2, 1, 2, L('#3a2a1c')); R(x, front(x) - 1, 1, 1, L('#3a2a1c')); }      // the masts of the awning
  // the near wall
  for (let x = cx - a; x <= cx + a; x++) {
    const top = front(x), ft = foot(x), d = drum(x);
    if (t === 0) {
      const lg = x >> 1, c = shade('#8a6a3e', (0.86 + wildHash(lg, 1, 65) * 0.3) * d), tall = wildHash(lg, 2, 65) < 0.7 ? 1 : 0;
      R(x, top - tall, 1, ft - top + tall, L(x % 2 ? shade(c, 0.78) : c)); if (!(x % 2)) R(x, top - tall, 1, 1, L('#c9a763'));
      R(x, top + 2, 1, 1, L('#5e4426')); R(x, ft - 2, 1, 1, L('#6e5230'));
    } else {
      R(x, top, 1, ft - top, L(shade(th.wall, d)));
      if (less(x)) R(x, top - (wildHash(x, 4, 69) < 0.35 ? 1 : 0), 1, 1, L(shade(th.wall, d * 0.88)));      // (its top is as the masons left it last night)
      else { R(x, top, 1, 1, L(shade(th.wallTop, d))); if (h2 > 2) R(x, top + 1, 1, 1, L(shade(th.wallLine, d))); R(x, ft - h1, 1, 1, L(shade(th.wallTop, d))); }
      R(x, ft - 1, 1, 1, L(shade(th.wallLine, d)));
      const q = wildHash(x, 5, 69); if (q < 0.3) R(x, ft - 2 - Math.floor(q / 0.3 * (h1 - 3)), 1, 1, L(shade(th.wallLine, d)));
    }
    R(x, ft, 1, 1, 'rgba(0,0,0,.16)');
  }
  if (t > 0) for (const [dd, w] of [[10, 5], [18, 3], [24, 3], [27, 1]]) for (const side of [-1, 1]) {      // the arches of each storey, closer as the wall goes round
    if (dd > a - 2) continue;
    const ax = cx + side * dd, x = ax - (w >> 1), ft = foot(ax), top = front(ax), ah = Math.max(1, h1 - 4);
    R(x, ft - ah, w, ah, DK); R(w > 1 ? x + 1 : x, ft - ah - 1, Math.max(1, w - 2), 1, DK);
    if (w > 1) R(side < 0 ? x : x + w - 1, ft - ah, 1, ah, L(shade(th.wall, 0.62)));
    if (less(ax)) continue;
    if (h2 >= 4) { const u = w > 3 ? 3 : 1; R(ax - (u >> 1), top + 2, u, h2 - 3, DK); if (u > 1 && th.marble && h2 > 4) R(ax, top + 3, 1, h2 - 4, L('#b9b4a6')); }      // (a statue in each, where it is marble)
    else if (h2 > 1) R(ax, top + 1, 1, 1, DK);
  }
  // the gate: shut, or open on the light of the sand
  const gw = t === 0 ? 7 : 9, gx = cx - (gw >> 1), gh = t === 0 ? wh - 1 : h1 - 1, gyt = gfy - gh;
  if (t > 0) { R(gx - 1, gyt - 1, gw + 2, gh + 1, L(shade(th.wallTop, 1.05))); R(gx + 1, gyt - 2, gw - 2, 1, L(th.wallTop)); R(gx - 1, gyt - 1, 1, gh + 1, L(th.wallLine)); }
  else { R(gx - 2, gyt - 2, 2, gh + 2, L('#5e4426')); R(gx + gw, gyt - 2, 2, gh + 2, L('#5e4426')); R(gx - 2, gyt - 3, gw + 4, 1, L('#6e5230')); }
  if (on) { R(gx, gyt, gw, gh, '#3a2618'); R(gx + 1, gyt + 2, gw - 2, gh - 2, '#7a5a34'); R(gx + 2, gyt + gh - Math.max(1, gh - 4), gw - 4, Math.max(1, gh - 4), '#c9a35a'); R(gx, gyt, gw, 1, '#1c120c'); }
  else { R(gx, gyt, gw, gh, L('#6e4c2c')); for (let x = gx + 1; x < gx + gw; x += 2) R(x, gyt, 1, gh, L('#523820')); R(gx, gyt + 1, gw, 1, L('#3a3a40')); R(gx, gyt + gh - 2, gw, 1, L('#3a3a40')); R(cx, gyt, 1, gh, L('#2a1c14')); }
  if (t === 4 && !shut) { const y = front(cx) + 2, G0 = '#e0aa3e', GL = '#f8dc88'; R(cx - 1, y, 3, 3, G0); R(cx, y - 1, 1, 1, GL); R(cx - 5, y, 4, 1, GL); R(cx + 2, y, 4, 1, GL); R(cx - 3, y + 1, 2, 1, G0); R(cx + 2, y + 1, 2, 1, G0); R(cx - 1, y + 3, 1, 1, '#a87a26'); R(cx + 1, y + 3, 1, 1, '#a87a26'); }      // the eagle over it
  // shut for the building: the scaffold round the half that is going up, the crane on the wall, and the masons
  if (shut) {
    const PO = '#8a6a3e', POD = '#5e4426';
    for (let x = cx + 6; x < cx + a; x++) for (const up of [4, 8]) if (up <= h1 + 1) R(x, foot(x) - up, 1, 1, L(POD));
    for (let x = cx + 7; x < cx + a; x += 6) R(x, front(x) - 2, 1, foot(x) - front(x) + 2, L(PO));
    for (let i = 0; i < 4; i++) R(cx + 9 + i, foot(cx + 10) - 1 - i, 1, 1, L(PO));
    const px = cx + 20, py = front(px), sw = Math.round(Math.sin(T * 0.9) * 1.5), hm = Math.sin(T * 7) > 0 ? 1 : 0;
    R(px, py - 7, 1, 7, L(POD)); for (let i = 0; i < 9; i++) R(px - i, py - 7 + (i >> 2), 1, 1, L(PO)); R(px - 8 + sw, py - 5, 1, 4, 'rgba(40,28,18,.8)'); R(px - 9 + sw, py - 1, 3, 2, L(th.wallTop));
    { const x = cx + 14, y = foot(x) - 8; R(x, y - 5, 2, 2, L('#d9a57c')); R(x, y - 3, 2, 3, L('#7a5a8a')); R(x + 2, y - 4 + hm, 2, 1, L('#d9a57c')); R(x + 4, y - 5 + hm * 2, 1, 2, L('#3a3a40')); }
    { const x = cx + 25, y = front(x); R(x, y - 5, 2, 2, L('#c9966c')); R(x, y - 3, 2, 3, L('#8a5a3a')); }
    for (let i = 0; i < 4; i++) { R(5 + i * 4, gy + 5 + (i % 2), 3, 2, L(shade(th.wall, 0.95 + (i % 2) * 0.1))); R(5 + i * 4, gy + 5 + (i % 2), 3, 1, L(th.wallTop)); }      // dressed blocks waiting on the ground
  }
  // the banners, three weeks out and after; and the flags over the far side, in the week itself
  const post = soon && !on ? (t === 0 ? 11 : 14) : 0;      // (where the notice of the games is: no banner hangs there)
  if (soon) for (const d of t === 0 ? [-18, -11, 11, 18] : [-21, -14, 14, 21]) {
    if (d === post) continue;
    const x = cx + d - 1, y = t === 0 ? front(x + 1) + 1 : foot(x + 1) - h1 + 1, f = Math.round(Math.sin(T * 2 + x) * gust);
    R(x, y, 3, 1, L('#6a4a1a')); R(x + f, y + 1, 3, 3, L('#b8452e')); R(x + 1 + f, y + 2, 1, 1, L('#e8b545')); R(x + f, y + 4, 1, 1, L('#b8452e')); R(x + 2 + f, y + 4, 1, 1, L('#b8452e'));
  }
  if (on) for (const d of [-22, -9, 9, 22]) {
    const x = cx + Math.round(d * a / 30), by = back(x), pole = clamp(by - 1, 3, 5), y = by - pole; R(x, y, 1, pole, L('#3a2a1c'));
    for (let i = 0; i < 5; i++) { const dy = Math.round(Math.sin(T * 6 - i * 0.9 + x) * (0.5 + gust) * (i / 4)); R(x + 1 + i, y + dy, 1, 2, L(i % 2 ? '#d9a441' : '#b8452e')); }
  }
  // who is about
  const man = (x, y, skin, tunic, step) => { R(x, y - 5, 2, 2, L(skin)); R(x, y - 3, 2, 2, L(tunic)); R(x, y - 1, 1, 1, L(step ? tunic : '#3a2a1c')); R(x + 1, y - 1, 1, 1, L(step ? '#3a2a1c' : tunic)); };
  const SK = ['#d9a57c', '#c9966c', '#8a5a3a', '#e3b48f'];
  if (on) {
    for (let i = 0; i < 9; i++) { const q = (T * 0.07 + i * 0.123) % 1, from = i % 2 ? W + 2 : -3, x = Math.round(from + (cx - 1 - from) * q), y = gfy + 1 + Math.round((1 - q) * (1 + (i % 3) * 1.4)); if (q < 0.94) man(x, y, SK[i % 4], FOLK[i % 6], Math.floor(T * 5 + i) % 2); }
    man(gx - 3, gfy + 1, SK[0], '#8a2a22', 0); R(gx - 4, gfy - 6, 1, 7, L('#c1c7cc')); man(gx + gw + 1, gfy + 1, SK[1], '#8a2a22', 0); R(gx + gw + 3, gfy - 6, 1, 7, L('#c1c7cc'));
  } else if (soon) {
    // the notice of the games: painted on the wall from a ladder, or on a board by the gate of the pits; a mark more each week
    const nx = cx + post - 2, fy = foot(cx + post), ny = t === 0 ? fy - 6 : fy - h1 + 1, arm = Math.sin(T * 2.5) > 0 ? 1 : 0, py = Math.min(fy + 1, ny + 7);
    if (t === 0) R(nx + 2, ny + 2, 1, fy - ny - 1, L('#5e4426'));
    else { R(nx, ny + 2, 1, fy - ny - 1, L('#8a6a3e')); R(nx + 4, ny + 2, 1, fy - ny - 1, L('#8a6a3e')); for (let y = ny + 3; y < fy + 1; y += 2) R(nx, y, 5, 1, L('#a8834a')); }
    R(nx, ny, 5, 2, L('#efe6d2')); for (let i = 0; i < 4 - dg; i++) R(nx + i + (i > 1 ? 1 : 0), ny + (i % 2), 1, 1, L('#b8322a'));
    man(nx + (t === 0 ? 4 : 1), t === 0 ? fy + 1 : py, SK[0], '#e8dcc0', 0); R(nx + (t === 0 ? 3 : 3), (t === 0 ? fy + 1 : py) - 5 - arm, 1, 2, L('#d9a57c'));
    man(nx + 9, gfy + 2, SK[2], FOLK[1], 0); if (dg <= 1) { man(nx + 13, gfy + 3, SK[3], FOLK[4], 0); man(cx - 20, gfy + 2, SK[1], FOLK[3], 0); man(cx - 16, gfy + 3, SK[0], FOLK[5], 0); }
  } else if (!shut) {
    const br = Math.sin(T * 1.2) > 0 ? 1 : 0;      // nobody: a dog asleep by the gate, and a pigeon or two
    R(gx - 9, gfy + 2 - br, 5, 2 + br, L('#8a6a4a')); R(gx - 5, gfy + 2, 2, 2, L('#7a5a3e')); R(gx - 10, gfy + 3, 1, 1, L('#7a5a3e'));
    for (const [x, ph] of [[cx + 12, 0], [cx + 17, 2]]) { const hop = Math.sin(T * 0.9 + ph) > 0.92 ? 1 : 0; R(x, gfy + 3 - hop, 2, 1, L('#9aa0a8')); R(x + (Math.sin(T * 0.5 + ph) > 0 ? 2 : -1), gfy + 2 - hop, 1, 1, L('#7a8088')); }
  }
  // the torches by the gate, after dark
  if (night > 0.45 && !shut) for (const x of [gx - 3, gx + gw + 2]) { const fl = Math.sin(T * 11 + x) > 0 ? 1 : 0; R(x - 4, gfy - 10, 9, 9, 'rgba(255,170,90,.1)'); R(x - 2, gfy - 9, 5, 6, 'rgba(255,180,100,.14)'); R(x, gfy - 6, 1, 3, '#3a2a1c'); R(x, gfy - 8 - fl, 1, 2 + fl, '#ffb347'); R(x, gfy - 7, 1, 1, '#fff2c0'); }
  sideFall(R, W, H, T, wx);
}

// One of the four, painted on ctx as it is set (to a dot of the picture).
const SIDE_PICS = { day: sideSky, purse: sidePurse, fame: sideLaurel, games: sideGames };
function sidePic(ctx, kind, W, H, T, s) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  SIDE_PICS[kind](R, W, H, T, s);
}
