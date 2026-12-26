'use strict';
// The map of the province, shown over the whole window while the school is outside the walls.
// The rules of what is out there are in wilds.js; this file draws it and walks the column about it.
// The map is 2400 by 1800 units; the window shows 480 by 360 of it, at 2 canvas pixels per unit.

// FIG: how large a man is drawn out here, against the size he is drawn in the town (1). See provMan.
const PROV = { VW: 480, VH: 360, S: 2, SPEED: 88, FIG: 0.75 };
const WASH_K = 255;      // how freely the water of the map moves under the graphics card, of 255 (as the water of a place does: see provWash)
const CAMP_MS = 6800, CAMP_PITCH = 2400;      // how long camp is on the screen when it is made, in thousandths of a second, and how much of that at each end is the pitching of it and the striking of it
// How far up the camp is, 0 to 1 (and -1 when there is none): rising as it is pitched, whole through the night, and
// falling again as it is struck. The dark follows it, late enough that the work is seen, and the fire is the last thing lit.
function campUp() { const t = performance.now() - (prov.night || -1e9); return t >= 0 && t < CAMP_MS ? Math.min(1, t / CAMP_PITCH, (CAMP_MS - t) / CAMP_PITCH) : -1; }
function campNight() { const k = Math.max(0, Math.min(1, (campUp() - 0.3) / 0.7)); return k * k * (3 - 2 * k); }
function campFlame() { return Math.max(0, Math.min(1, (campUp() - 0.78) / 0.22)); }
// The eagle over the column: how fast she flies, how far behind the column's own movements she is (seconds), and how
// slowly she comes round to a new heading (the share of the old heading she still has after a second).
const EAGLE = { speed: 104, lag: 0.55, turn: 0.07 };
const prov = { land: null, raf: 0, last: 0, prev: 0, path: null, trail: [], face: 'down', walk: 0, moving: false, mini: 0, saved: 0, camX: 0, camY: 0, hint: 0, big: false, plan: null, night: -1e9, listed: null };

// ---------- the landmarks, as the land paints them ----------
// The pictures of the forty landmarks on the map are written here, outside the painting of the land (provLandSteps,
// below), which is long enough without them. It hands them what they are painted with, its brushes: R a block, sh2
// the shadow under a thing, tree, house (which says where a thing's foot is: house(foot) … house()), and the dabbed,
// soft and rocky shapes (lmDab, lmSoft, lmSdw, lmRock). And to find each its ground it hands over what it knows of the
// land: on (such ground, in such a country), byRoad, byWater, wet and at; the kinds of ground (GR grass, HL hill,
// SD sand, MS marsh, FO forest); and where the town stands (tx0, ty0).
// provMarks sets them down one after another (setDown: the seed of its dice, the ground it may stand on, how much
// room it takes, its name, its picture), in the order the land has always placed them: one that is placed takes its
// ground from those that come after it.
function provMarks(setDown, { R, sh2, tree, house }, { on, GR, HL, SD, MS, FO, byRoad, byWater, tx0, ty0, wet, at }) {
  // -- the Home Fields --
  setDown(1, on(GR, $t('province.provMarks.the_home_fields')), 20, $t('province.provMarks.the_great_oak'), (x, y) => {
    sh2(x - 1, y + 10, 32);
    for (let q = 0; q < 12; q++) R(x + 12 + q * 2, y + 7 + q, 31 - Math.abs(6 - q) * 3, 1, 'rgba(16,43,40,.36)');
    // The limbs fork out low above the roots. Leave the right one clear for the swing.
    for (let j = 0; j < 22; j++) {
      const a = Math.round(1.3 * Math.sin(j * 0.29)), w = j < 3 ? 8 - j : 5;
      for (const d of [-1, 1]) {
        const u = x + 15 + a + d * Math.max(0, j - 9), v = y + 9 - j;
        R(u - w + 2, v, w + 1, 1, '#36201b'); R(u - w + 2, v, 2, 1, '#9f5832'); R(u - 1, v, 1, 1, '#6a3425');
      }
    }
    for (const [u, v, r] of [[8,-12,9],[22,-12,9],[0,-16,8],[30,-16,8],[14,-16,10],[5,-21,8],[24,-21,9],[15,-25,8]]) {
      provBough(R, x + u, y + v, r, ['#163b21', '#366627', '#82a626', '#ffda55']);
      provBough(R, x + u - 3, y + v - 1, 4, ['#294e21', '#638521', '#bec638', '#fff398']);
    }

    R(x + 24, y - 6, 1, 9, '#c9b890'); R(x + 27, y - 6, 1, 9, '#c9b890'); R(x + 24, y + 3, 4, 1, '#6b4f2c');      // a swing
  });
  setDown(2, on(GR, $t('province.provMarks.the_home_fields')), 22, $t('province.provMarks.a_villa_in_its_garden'), (x, y) => {
    sh2(x - 2, y + 10, 42); R(x, y - 6, 38, 16, '#e8dcc0'); R(x, y - 6, 38, 1, '#f8f0dc'); R(x - 2, y - 13, 42, 7, '#b5522e'); R(x - 2, y - 13, 42, 1, '#d06a3e'); for (let q = 0; q < 42; q += 5) R(x - 2 + q, y - 13, 1, 7, '#963f22');
    R(x + 15, y, 8, 10, '#3a2416'); for (const wx of [4, 28]) { R(x + wx, y - 2, 5, 5, '#3a2a1c'); R(x + wx + 2, y - 2, 1, 5, '#8a6a3a'); }
    for (const cxx of [12, 24]) { R(x + cxx, y - 3, 2, 13, '#f0e8d6'); R(x + cxx - 1, y - 4, 4, 1, '#d6ccb8'); }
    tree(x - 6, y + 9, 'cypress', 4, 1); tree(x + 44, y + 9, 'cypress', 5, 1.05); R(x - 10, y + 10, 60, 1, '#b5aa94');
  });
  setDown(3, (tx, ty) => on(GR, $t('province.provMarks.the_home_fields'))(tx, ty) && byRoad(tx, ty), 16, $t('province.provMarks.the_old_arch'), (x, y) => {
    sh2(x - 1, y + 10, 26); for (const px of [0, 17]) { R(x + px, y - 14, 6, 24, '#d8d2c0'); R(x + px, y - 14, 1, 24, '#f0e8d6'); R(x + px + 5, y - 14, 1, 24, '#b5aa94'); }
    for (const u of [x, x + 17]) {
      R(u + 5, y - 14, 2, 22, '#854323'); R(u + 4, y - 14, 1, 22, '#cb9055');
      R(u, y - 14, 1, 22, '#fff2c4'); R(u + 1, y - 14, 1, 22, '#c89662');
      for (let j = -9; j < 8; j += 4) R(u, y + j, 6, 1, '#ac7958');
      R(u - 1, y - 9, 8, 2, '#ffe1a0'); R(u - 1, y - 7, 8, 1, '#754122');
    }
    for (let i = -5; i <= 5; i++) {
      const rise = Math.round(Math.sqrt(30 - i * i));
      R(x + 11 + i, y - 14, 1, 10 - rise, '#78442b');
      R(x + 11 + i, y - 14, 1, 8 - rise, '#e5b476');
      R(x + 11 + i, y - 7 - rise, 1, 1, '#fff0bc');
    }
    R(x - 2, y - 21, 28, 7, '#854424');
    R(x - 1, y - 21, 25, 7, '#d8d2c0'); R(x - 1, y - 21, 25, 1, '#f0e8d6'); R(x + 3, y - 18, 17, 1, '#8f8876'); R(x + 6, y - 14, 11, 2, '#c9c2ae'); R(x + 9, y - 25, 5, 4, '#b98a34'); R(x + 10, y - 27, 3, 2, '#dcae48');
  });
  setDown(4, on(GR, $t('province.provMarks.the_home_fields')), 16, $t('province.provMarks.the_wine_press'), (x, y) => {
    sh2(x, y + 10, 30); R(x + 2, y + 2, 14, 8, '#b8ab94'); R(x + 2, y + 2, 14, 1, '#d8cdb6'); R(x + 4, y + 4, 10, 4, '#7a2a4a'); R(x + 8, y - 8, 2, 12, '#6b4f2c'); R(x - 2, y - 8, 22, 2, '#7a5a34');
    for (const bx of [20, 26]) { R(x + bx, y + 3, 5, 7, '#7a5a34'); R(x + bx, y + 4, 5, 1, '#3a2a1c'); R(x + bx, y + 8, 5, 1, '#3a2a1c'); } R(x + 32, y + 4, 3, 6, '#b8703c'); R(x + 33, y + 2, 1, 2, '#b8703c');
  });
  // -- the Long Meadows --
  setDown(5, on(GR, $t('province.provMarks.the_long_meadows')), 22, $t('province.provMarks.the_fallen_colossus'), (x, y) => {
    sh2(x - 1, y + 10, 40); R(x, y - 2, 14, 12, '#c9c3ae'); R(x, y - 2, 14, 2, '#e4dfcd'); R(x + 12, y, 3, 8, '#b5af9b'); R(x + 3, y + 2, 2, 1, '#6d6858'); R(x + 3, y + 6, 2, 1, '#6d6858'); R(x + 6, y + 3, 1, 4, '#8f8a78'); R(x + 9, y + 2, 1, 6, '#8f8a78'); R(x - 1, y - 3, 6, 2, '#a8a290');
    R(x + 20, y + 3, 12, 6, '#c9c3ae'); R(x + 20, y + 3, 12, 1, '#e4dfcd'); for (let q = 0; q < 4; q++) R(x + 32, y + 3 + q * 2 - (q === 0 ? 1 : 0), 4, 1, '#b5af9b'); R(x + 16, y + 8, 3, 2, '#b5af9b');
    R(x + 2, y + 8, 3, 2, '#6f9a48'); R(x + 24, y + 7, 4, 2, '#6f9a48'); R(x + 10, y - 3, 2, 1, '#6f9a48');      // the grass coming over it
  });
  setDown(6, on(GR, $t('province.provMarks.the_long_meadows')), 22, $t('province.provMarks.an_old_battlefield'), (x, y) => {
    R(x - 2, y + 2, 40, 9, 'rgba(90,70,40,.14)');
    for (const [sx, sy, l] of [[2, 8, 9], [9, 9, 12], [18, 7, 8], [27, 9, 11], [34, 8, 7]]) { for (let q = 0; q < l; q++) R(x + sx + Math.round(q * 0.3), y + sy - q, 1, 1, '#6b4f2c'); R(x + sx + Math.round(l * 0.3), y + sy - l - 1, 1, 2, '#c1c7cc'); }
    R(x + 5, y + 6, 4, 4, '#8a2a20'); R(x + 6, y + 7, 2, 2, '#c9a21e'); R(x + 22, y + 5, 4, 4, '#2f5a8a'); R(x + 23, y + 6, 2, 2, '#c9c2ae'); R(x + 14, y + 8, 3, 2, '#b98a34'); R(x + 30, y + 7, 4, 1, '#e8e2d2'); R(x + 12, y + 5, 3, 1, '#e8e2d2');
    R(x + 9, y - 4, 2, 1, '#1c1310'); R(x + 27, y - 3, 2, 1, '#1c1310'); R(x + 20, y + 3, 2, 1, '#1c1310');      // crows
  });
  setDown(7, on([T_MEADOW], $t('province.provMarks.the_long_meadows')), 14, $t('province.provMarks.the_bee_garden'), (x, y) => {
    sh2(x, y + 10, 30); R(x, y + 7, 30, 2, '#7a5a34'); for (const px of [1, 13, 27]) R(x + px, y + 9, 2, 2, '#5e4426');
    for (let q = 0; q < 5; q++) { const hx = x + 1 + q * 6; R(hx, y + 2, 5, 5, '#d9b060'); R(hx + 1, y + 1, 3, 1, '#e6c478'); R(hx, y + 3, 5, 1, '#b89040'); R(hx, y + 5, 5, 1, '#b89040'); R(hx + 2, y + 6, 1, 1, '#2a1c14'); }
    for (let q = 0; q < 6; q++) R(x + 2 + q * 5, y - 2 - (q % 3), 1, 1, '#2a1c14');
  });
  setDown(8, (tx, ty) => on(GR)(tx, ty) && byWater(tx, ty) && ![$t('province.provMarks.the_salt_shore'), $t('province.provMarks.blackmere')].includes(wildRegion(tx * 10, ty * 10)), 18, $t('province.provMarks.the_mill'), (x, y) => {
    sh2(x - 1, y + 10, 32); R(x + 10, y - 6, 18, 16, '#d9c9a0'); R(x + 10, y - 6, 18, 1, '#efe2bc'); R(x + 8, y - 12, 22, 6, '#8a5a32'); R(x + 8, y - 12, 22, 1, '#a8703c'); R(x + 17, y + 2, 5, 8, '#3a2416'); R(x + 23, y - 2, 3, 3, '#3a2a1c');
    R(x - 2, y - 2, 12, 12, '#5e4426'); R(x, y, 8, 8, '#3d6d92'); R(x + 3, y - 2, 2, 12, '#7a5a34'); R(x - 2, y + 3, 12, 2, '#7a5a34'); R(x + 3, y + 3, 2, 2, '#c9a763'); R(x - 3, y + 10, 14, 1, '#8fc3e0');
  });
  // -- the Salt Shore --
  setDown(9, on(SD, $t('province.provMarks.the_salt_shore')), 18, $t('province.provMarks.a_wreck_on_the_strand'), (x, y) => {
    sh2(x, y + 9, 32); R(x, y + 6, 30, 2, '#5a4326'); for (let q = 0; q < 8; q++) { const hh = 4 + Math.round(Math.sin(q / 7 * Math.PI) * 7); R(x + 2 + q * 4, y + 6 - hh, 1, hh, '#6b4f2c'); R(x + 3 + q * 4, y + 6 - hh, 1, 1, '#8a6a3a'); }
    R(x + 4, y + 2, 12, 1, '#7a5a34'); R(x + 14, y - 1, 12, 1, '#7a5a34'); for (let q = 0; q < 12; q++) R(x + 18 + q, y + 5 - q, 1, 2, '#5a4326'); R(x + 28, y - 7, 5, 3, '#c9c0aa');
  });
  setDown(10, (tx, ty) => on([T_SAND, T_GRASS], $t('province.provMarks.the_salt_shore'))(tx, ty) && byWater(tx, ty), 14, $t('province.provMarks.the_beacon'), (x, y) => {
    sh2(x, y + 10, 18); R(x + 2, y + 6, 14, 4, '#8f8a80'); R(x + 2, y + 6, 14, 1, '#b5ad9c'); R(x + 4, y - 24, 9, 30, '#e8e2d2'); R(x + 11, y - 24, 2, 30, '#c9c2ae'); R(x + 4, y - 24, 1, 30, '#f8f4ea');
    R(x + 4, y - 14, 9, 3, '#a8452e'); R(x + 4, y - 4, 9, 3, '#a8452e'); R(x + 7, y + 1, 3, 5, '#3a2416'); R(x + 2, y - 27, 13, 3, '#8a6a3a'); R(x + 6, y - 32, 5, 5, '#f5c04a'); R(x + 7, y - 34, 3, 3, '#fff0b0');
  });
  setDown(11, on(SD, $t('province.provMarks.the_salt_shore')), 16, $t('province.provMarks.the_bones_of_a_whale'), (x, y) => {
    R(x, y + 5, 30, 2, '#e8e2d2'); R(x - 6, y + 1, 8, 6, '#f1ead8'); R(x - 6, y + 1, 8, 1, '#ffffff'); R(x - 4, y + 4, 2, 2, '#b5ad9c');
    for (let q = 0; q < 6; q++) { const hh = 6 + Math.round(Math.sin((q + 0.5) / 6 * Math.PI) * 6); R(x + 4 + q * 4, y + 5 - hh, 1, hh, '#f1ead8'); R(x + 5 + q * 4, y + 5 - hh, 2, 1, '#f1ead8'); } R(x + 1, y + 7, 28, 1, 'rgba(0,0,0,.16)');
  });
  setDown(12, on(SD, $t('province.provMarks.the_salt_shore')), 16, $t('province.provMarks.the_fishers_huts'), (x, y) => {
    sh2(x, y + 10, 36); for (const [hx, c] of [[0, '#d9c9a0'], [13, '#cdbd94']]) { R(x + hx, y + 2, 10, 8, c); R(x + hx - 1, y - 3, 12, 5, '#9a7a42'); R(x + hx, y - 4, 10, 1, '#b8964e'); R(x + hx + 4, y + 5, 3, 5, '#3a2416'); }
    R(x + 26, y + 6, 12, 3, '#7a5a34'); R(x + 26, y + 6, 12, 1, '#f1ead8'); R(x + 27, y + 9, 10, 1, '#5e4426'); R(x + 31, y - 2, 1, 8, '#6b4f2c');
    for (let q = 0; q < 4; q++) R(x + 24 + q * 2, y - 3 + q, 8 - q * 2, 1, '#a39a84');      // a net hung to dry
  });
  // -- Greywood --
  setDown(13, on(FO, $t('province.provMarks.greywood')), 18, $t('province.provMarks.the_charcoal_burners'), (x, y) => {
    R(x - 4, y, 34, 11, 'rgba(110,110,80,.5)'); R(x - 1, y - 3, 28, 3, 'rgba(110,110,80,.4)'); sh2(x, y + 10, 26); R(x + 2, y + 2, 16, 8, '#3a342c'); R(x + 4, y, 12, 2, '#3a342c'); R(x + 6, y - 2, 8, 2, '#4a443a'); R(x + 4, y + 4, 12, 1, '#2a2620');
    for (let q = 0; q < 4; q++) R(x + 9 + q * 2, y - 5 - q * 3, 3 + q, 2, `rgba(200,200,200,${(0.5 - q * 0.1).toFixed(2)})`);
    R(x + 20, y + 4, 8, 6, '#6b4f2c'); for (let q = 0; q < 3; q++) R(x + 20, y + 4 + q * 2, 8, 1, '#8a6a3a'); R(x + 22, y - 2, 6, 6, '#7a6a4a'); R(x + 21, y - 4, 8, 2, '#5e4c3a');
  });
  setDown(14, on(FO, $t('province.provMarks.greywood')), 16, $t('province.provMarks.the_hunters_lodge'), (x, y) => {
    R(x - 4, y, 32, 12, 'rgba(120,140,90,.5)'); R(x - 1, y - 4, 26, 4, 'rgba(120,140,90,.4)'); sh2(x, y + 10, 26); R(x + 2, y - 2, 20, 12, '#7a5a34'); for (let q = 0; q < 12; q += 3) R(x + 2, y - 2 + q, 20, 1, '#5e4426'); R(x, y - 8, 24, 6, '#5a4a3a'); R(x, y - 8, 24, 1, '#7a6a52');
    R(x + 9, y + 2, 5, 8, '#2a1c14'); R(x + 8, y - 1, 1, 2, '#e8e2d2'); R(x + 14, y - 1, 1, 2, '#e8e2d2'); R(x + 9, y, 5, 1, '#e8e2d2'); R(x + 18, y - 12, 3, 4, '#8f8a84');
    for (let q = 0; q < 3; q++) R(x + 23 + q, y + 6 - q * 2, 6 - q, 2, '#6b4f2c');
  });
  setDown(15, (tx, ty) => on(GR, $t('province.provMarks.greywood'))(tx, ty), 18, $t('province.provMarks.a_burnt_village'), (x, y) => {
    R(x - 3, y - 2, 42, 14, 'rgba(60,56,50,.35)');
    for (const [hx, hw] of [[0, 9], [13, 11], [28, 8]]) { R(x + hx, y + 3, hw, 7, '#2a241e'); R(x + hx, y + 1, 2, 2, '#2a241e'); R(x + hx + hw - 2, y - 1, 2, 4, '#2a241e'); R(x + hx + 3, y + 6, 3, 4, '#120c0a'); for (let q = 0; q < hw; q += 3) R(x + hx + q, y - 2 + (q % 2) * 2, 1, 5, '#3a322c'); }
    R(x + 10, y + 9, 2, 1, '#8f8a84'); R(x + 24, y + 8, 3, 1, '#8f8a84');
  });
  // -- the Quarry Hills --
  setDown(16, on(HL, $t('province.provMarks.the_quarry_hills')), 20, $t('province.provMarks.the_great_quarry'), (x, y) => {
    // A hill with its side taken out: three benches cut back into it one above another, the walls coming forward
    // either side, a floor of white dust with the cut stone standing on it, and everything needed to get it away.
    const v = (q, k2) => wildHash(q, 16, 1800 + k2), W0 = '#f1ead6', W1 = '#e2d9c0', W2 = '#cfc5a8', W3 = '#b9ae90', W4 = '#9c9278', W5 = '#7f775f', TURF = ['#a9a070', '#c3ba8c', '#7c7550'];
    // the dust of it lies on the ground all round, and has killed the grass
    for (let dy = -10; dy <= 10; dy++) { const w = Math.round(40 * Math.sqrt(1 - (dy * dy) / 110) + (v(dy + 20, 1) - 0.5) * 6); R(x + 21 - w + Math.round((v(dy + 20, 2) - 0.5) * 4), y + 7 + dy, w * 2, 1, 'rgba(232,226,208,.34)'); }
    // the hill it was cut from, standing behind and to either side
    R(x - 26, y + 9, 96, 2, 'rgba(0,0,0,.16)');
    for (let i = 0; i < 56; i++) { const fr = (i + 1) / 56, hw = Math.round(47 * Math.pow(fr, 0.42) + (v(i, 3) - 0.5) * 3), cx = x + 21 + Math.round((v(i >> 2, 4) - 0.5) * 2), lit = Math.round(hw * 0.75);
      R(cx - hw, y - 46 + i, hw + lit, 1, i < 3 ? TURF[1] : TURF[0]); R(cx + lit, y - 46 + i, hw - lit, 1, TURF[2]); if (i > 40) R(cx - hw, y - 46 + i, hw * 2, 1, 'rgba(60,54,30,.10)');
      if (i % 3 === 1) R(cx - hw + Math.floor(v(i, 5) * hw * 1.5), y - 46 + i, 3 + Math.floor(v(i, 6) * 5), 1, v(i, 7) > 0.5 ? TURF[1] : TURF[2]); }
    for (let q = 0; q < 8; q++) { const bx = x - 22 + Math.floor(v(q, 40) * 88), by = y - 30 + Math.floor(v(q, 41) * 34); if (bx > x - 12 && bx < x + 54) continue; R(bx, by, 3, 2, q % 2 ? '#d2cbb6' : '#b3ac98'); R(bx, by, 2, 1, '#e8e4d8'); }      // rock breaking through the turf of its flanks
    // the benches, from the top one down: each a face of cut stone and the shelf at its foot
    const tiers = [[-10, 62, -30], [-6, 54, -21], [-2, 46, -12]];
    tiers.forEach(([ox, w, top], k) => {
      const fx = x + ox, fy = y + top;
      R(fx, fy, w, 7, k === 0 ? W1 : k === 1 ? W2 : W3); R(fx, fy, w, 1, k === 2 ? W1 : W0); R(fx, fy + 6, w, 1, k === 2 ? W5 : W4); R(fx + w - 12, fy + 1, 12, 5, k === 0 ? W2 : k === 1 ? W3 : W4);      // each lower than the last and further from the light, and the east end of each in the shade of the wall
      for (let c = 3 + Math.floor(v(k, 8) * 4); c < w - 2; c += 4 + Math.floor(v(c + k * 40, 9) * 5)) { R(fx + c, fy + 1, 1, 5, k === 2 ? W5 : W4); if (v(c, 10 + k) > 0.6) R(fx + c + 1, fy + 2 + Math.floor(v(c, 11) * 2), 2, 1, W2); }      // the joints where each block came away
      for (let q = 0; q < 6; q++) R(fx + 2 + Math.floor(v(q + k * 9, 12) * (w - 6)), fy + 2 + Math.floor(v(q + k * 9, 13) * 3), 3, 1, q % 2 ? W0 : W3);                                                              // tool marks, and the beds of the rock
      if (k === 0) for (let q = 0; q < 4; q++) R(fx + 6 + Math.floor(v(q, 14) * (w - 14)), fy + 1, 1, 4 + Math.floor(v(q, 15) * 2), '#b89a6a');                                                                    // rust running down from the top
      R(fx + 2, fy + 7, w - 4, 2, k === 2 ? W1 : W2); R(fx + 2, fy + 7, w - 4, 1, W0);                                                                                                                              // the shelf
      // the walls coming forward at either end: the west one in the light, the east in shade
      R(fx, fy + 7, 4, y + 6 - fy - 7 + k, W2); R(fx, fy + 7, 1, y + 6 - fy - 7 + k, W1); R(fx + w - 4, fy + 7, 4, y + 6 - fy - 7 + k, W5); R(fx + w - 1, fy + 7, 1, y + 6 - fy - 7 + k, '#6f6a5c');
      for (let q = fy + 9; q < y + 4 + k; q += 3) { R(fx + 1, q, 3, 1, W3); R(fx + w - 4, q + 1, 3, 1, '#7d7868'); }
    });
    // turf hanging over the lip of the topmost cut, and bushes holding on above it
    R(x - 11, y - 32, 64, 2, TURF[0]); R(x - 11, y - 32, 64, 1, TURF[1]); R(x - 10, y - 30, 62, 1, '#6a6444'); for (let c = -10; c < 52; c += 3) if (v(c + 30, 16) > 0.45) R(x + c, y - 30, 1 + Math.floor(v(c + 30, 17) * 2), 2, TURF[2]);
    for (const [bx, by] of [[-4, -36], [14, -38], [33, -37], [47, -35]]) { R(x + bx, y + by, 4, 3, '#627a3e'); R(x + bx, y + by, 2, 1, '#86a05a'); R(x + bx + 1, y + by + 3, 1, 1, '#4a3320'); }
    // the floor: white dust, trodden and rutted, running out raggedly in front
    R(x + 2, y - 3, 38, 12, '#ddd5bd'); R(x + 30, y - 3, 10, 9, '#cfc7ae'); for (let c = 0; c < 38; c += 2) { const d = Math.floor(v(c, 18) * 4); R(x + 2 + c, y + 9, 2, d, '#ddd5bd'); if (d < 2) R(x + 2 + c, y + 9 + d, 2, 1, 'rgba(232,226,208,.6)'); }
    for (let q = 0; q < 14; q++) R(x + 4 + Math.floor(v(q, 19) * 33), y - 2 + Math.floor(v(q, 20) * 11), 2 + Math.floor(v(q, 21) * 3), 1, q % 3 === 0 ? W0 : q % 3 === 1 ? W2 : W3);
    R(x + 14, y + 4, 22, 1, W3); R(x + 16, y + 7, 22, 1, W3);                                                                   // the ruts of the sledge
    // a block half cut out of the lowest face, the wedges still in it, and the hole where the last one came from
    R(x + 8, y - 11, 9, 5, W0); R(x + 8, y - 11, 9, 1, '#ffffff'); R(x + 8, y - 7, 9, 1, W3); R(x + 7, y - 11, 1, 6, W5); R(x + 17, y - 11, 1, 6, W5); for (let q = 0; q < 3; q++) R(x + 9 + q * 3, y - 12, 1, 2, '#5a5a5a');
    R(x + 22, y - 10, 8, 5, W5); R(x + 22, y - 10, 8, 1, '#6f6a5c'); R(x + 23, y - 6, 6, 1, W4);
    // water standing in the lowest corner, the colour it only is in a quarry
    R(x + 3, y + 4, 9, 4, '#4fa6a0'); R(x + 4, y + 3, 7, 1, '#4fa6a0'); R(x + 4, y + 4, 5, 1, '#9fd8d0'); R(x + 5, y + 6, 4, 1, '#3a8a86'); R(x + 3, y + 8, 9, 1, W3);
    // cut stone waiting to go: squared blocks in their rows, and one column drum
    for (let r0 = 0; r0 < 2; r0++) for (let c = 0; c < 3; c++) { const bx = x + 20 + c * 6, by = y - 1 + r0 * 4; if (r0 === 1 && c === 2) continue; R(bx, by + 3, 6, 1, 'rgba(60,54,40,.3)'); R(bx, by, 5, 3, c % 2 ? W1 : W0); R(bx, by, 5, 1, '#ffffff'); R(bx + 4, by + 1, 1, 2, W3); }
    R(x + 24, y - 4, 5, 3, W0); R(x + 24, y - 4, 5, 1, '#ffffff'); R(x + 28, y - 3, 1, 2, W3);                                   // one stacked on the others
    R(x + 33, y + 3, 5, 5, W1); R(x + 33, y + 3, 5, 1, '#ffffff'); R(x + 34, y + 4, 3, 3, W2); R(x + 37, y + 4, 1, 4, W3); R(x + 33, y + 8, 6, 1, 'rgba(60,54,40,.3)');
    // the spoil: everything that broke, tipped down the slope to the west
    for (let i = 0; i < 10; i++) { const hw = 2 + i; R(x - 18 - Math.floor(i / 2) + (i > 6 ? 1 : 0), y + 1 + i, hw + 6, 1, i % 3 === 0 ? W1 : i % 3 === 1 ? W2 : W3); }
    for (let q = 0; q < 12; q++) R(x - 20 + Math.floor(v(q, 22) * 16), y + 3 + Math.floor(v(q, 23) * 9), 1 + Math.floor(v(q, 24) * 2), 1, q % 2 ? W0 : W4);
    R(x - 22, y + 11, 20, 1, 'rgba(60,54,40,.22)');
    // ladders from shelf to shelf, and a ramp of rubble up to the first of them
    for (const [lx, ly] of [[40, -21], [2, -12]]) { R(x + lx, y + ly - 1, 1, 10, '#6b4f2c'); R(x + lx + 2, y + ly - 1, 1, 10, '#6b4f2c'); for (let q = 0; q < 4; q++) R(x + lx, y + ly + 1 + q * 2, 3, 1, '#8a6a3a'); }
    for (let i = 0; i < 6; i++) R(x + 36 + i, y - 4 + i, 6 - i, 1, i % 2 ? W3 : W2);
    // the crane on the middle shelf: a mast, a jib braced off it, and the treadwheel that two men walk in
    R(x + 30, y - 40, 2, 21, '#6b4f2c'); R(x + 30, y - 40, 1, 21, '#8a6a3a'); for (let q = 0; q < 13; q++) R(x + 30 - q, y - 40 - Math.round(q * 0.45), 2, 1, '#7a5a34'); for (let q = 0; q < 8; q++) R(x + 31 - q, y - 30 - q, 1, 1, '#5a4326');
    R(x + 33, y - 40, 1, 14, '#c9b890');                                                                                         // the rope down to the wheel
    R(x + 33, y - 28, 7, 7, '#7a5a34'); R(x + 34, y - 27, 5, 5, '#4a3620'); R(x + 36, y - 28, 1, 7, '#8a6a3a'); R(x + 33, y - 25, 7, 1, '#8a6a3a'); R(x + 34, y - 21, 6, 1, 'rgba(60,54,40,.35)');
    // the masons' shed against the east wall, and the smith's hearth beside it for the tools
    R(x + 53, y - 2, 13, 9, '#cdbd94'); R(x + 53, y - 2, 2, 9, '#e0d2ac'); R(x + 52, y - 6, 15, 2, '#d06a3e'); R(x + 52, y - 4, 15, 2, '#b5522e'); R(x + 52, y - 6, 15, 1, '#e08a5e'); R(x + 57, y + 2, 3, 5, '#3a2416'); R(x + 62, y + 1, 2, 2, '#3a2a1c'); R(x + 52, y + 7, 15, 1, 'rgba(60,54,40,.3)');
    R(x + 68, y + 3, 4, 4, '#8f8a78'); R(x + 68, y + 3, 4, 1, '#b8b2a0'); R(x + 69, y + 2, 2, 1, '#e2702a');
    // the sledge at the mouth, loaded, and the oxen that will draw it down to the road
    R(x + 40, y + 12, 12, 1, 'rgba(60,54,40,.3)'); R(x + 40, y + 10, 11, 2, '#6b4f2c'); R(x + 41, y + 6, 8, 4, W0); R(x + 41, y + 6, 8, 1, '#ffffff'); R(x + 48, y + 7, 1, 3, W3);
    for (const oxn of [54, 62]) { R(x + oxn, y + 12, 7, 1, 'rgba(60,54,40,.3)'); R(x + oxn, y + 7, 6, 4, oxn === 54 ? '#c9b890' : '#a8834a'); R(x + oxn + 5, y + 6, 3, 3, oxn === 54 ? '#c9b890' : '#a8834a'); R(x + oxn + 7, y + 5, 1, 1, '#f0ece0'); R(x + oxn + 1, y + 11, 1, 1, '#3a2a1c'); R(x + oxn + 4, y + 11, 1, 1, '#3a2a1c'); }
    R(x + 51, y + 9, 3, 1, '#3a2a1c');
  });
  setDown(27, on(HL, $t('province.provMarks.the_quarry_hills')), 16, $t('province.provMarks.the_lime_kiln'), (x, y) => {
    sh2(x, y + 10, 22); R(x + 2, y - 4, 16, 14, '#b8ab94'); R(x + 4, y - 8, 12, 4, '#a39a84'); R(x + 6, y - 11, 8, 3, '#8f8676'); R(x + 2, y - 4, 2, 14, '#d8cdb6'); R(x + 7, y + 3, 6, 7, '#2a1c14'); R(x + 8, y + 6, 4, 4, '#e2702a'); R(x + 9, y + 7, 2, 2, '#f5c04a');
    for (let q = 0; q < 4; q++) R(x + 8 + q * 2, y - 15 - q * 3, 3 + q, 2, `rgba(230,230,225,${(0.55 - q * 0.11).toFixed(2)})`); R(x + 20, y + 6, 6, 4, '#f0ece0'); R(x + 21, y + 5, 4, 1, '#ffffff');
  });
  setDown(28, on(HL, $t('province.provMarks.the_quarry_hills')), 20, $t('province.provMarks.the_unfinished_columns'), (x, y) => {
    sh2(x - 1, y + 10, 38); for (const [cx, cy, l] of [[0, 4, 22], [6, 8, 26], [14, 0, 18]]) { R(x + cx, y + cy, l, 3, '#e8e4d8'); R(x + cx, y + cy, l, 1, '#f8f6ee'); for (let q = 3; q < l; q += 5) R(x + cx + q, y + cy, 1, 3, '#b8b2a0'); R(x + cx + l - 1, y + cy, 1, 3, '#c4bfae'); }
    R(x + 30, y - 10, 4, 20, '#e8e4d8'); R(x + 30, y - 10, 1, 20, '#f8f6ee'); R(x + 29, y - 11, 6, 1, '#d8d4c6'); for (let q = 0; q < 6; q++) R(x - 2 + q * 3, y + 9 - (q % 2), 2, 1, '#e0dccf');
  });
  // -- the High Fells --
  setDown(17, on(HL, $t('province.provMarks.the_high_fells')), 16, $t('province.provMarks.the_watchtower'), (x, y) => {
    sh2(x + 2, y + 10, 18); R(x + 4, y - 18, 12, 28, '#9a958a'); R(x + 4, y - 18, 2, 28, '#bdb8ac'); R(x + 14, y - 18, 2, 28, '#77736a'); for (let q = 0; q < 28; q += 5) R(x + 6, y - 16 + q, 8, 1, '#85817a');
    R(x + 4, y - 21, 3, 3, '#9a958a'); R(x + 9, y - 21, 3, 3, '#9a958a'); R(x + 13, y - 20, 3, 2, '#77736a'); R(x + 8, y + 3, 4, 7, '#2a241e'); R(x + 9, y - 10, 2, 3, '#2a241e');
    R(x - 2, y + 7, 4, 3, '#9a958a'); R(x + 18, y + 8, 3, 2, '#85817a');
  });
  setDown(18, on(HL, $t('province.provMarks.the_high_fells')), 14, $t('province.provMarks.the_hot_spring'), (x, y) => {
    R(x, y + 2, 22, 8, '#f2efe6'); R(x + 2, y, 18, 2, '#f2efe6'); R(x + 2, y + 3, 18, 6, '#7fd0c8'); R(x + 4, y + 2, 14, 1, '#a8e4dc'); R(x + 6, y + 5, 8, 2, '#5fb8b0'); R(x - 1, y + 10, 24, 1, '#d8d4c8');
    for (let q = 0; q < 5; q++) R(x + 4 + q * 3, y - 3 - (q % 3) * 3, 2 + (q % 2), 2, `rgba(255,255,255,${(0.5 - (q % 3) * 0.12).toFixed(2)})`);
  });
  setDown(19, on(HL, $t('province.provMarks.the_high_fells')), 14, $t('province.provMarks.the_eagle_rock'), (x, y) => {
    sh2(x, y + 10, 18); for (let q = 0; q < 30; q++) { const w = 2 + Math.round(q * 0.22 + (wildHash(q, 5, 702) - 0.5) * 2); R(x + 8 - w, y - 20 + q, w, 1, q % 6 === 5 ? '#8a929c' : '#a2aab4'); R(x + 8, y - 20 + q, w + 1, 1, '#646c78'); }
    R(x + 5, y - 22, 7, 2, '#6b4f2c'); R(x + 6, y - 23, 5, 1, '#8a6a3a'); R(x + 8, y - 26, 2, 3, '#e8e2d2'); R(x + 10, y - 25, 2, 1, '#e3b04a');
  });
  // -- the Barrow Downs --
  setDown(20, on([T_GRASS, T_HILL, T_MEADOW], $t('province.provMarks.the_barrow_downs')), 20, $t('province.provMarks.the_ring_of_stones'), (x, y) => {
    const cx = x + 16, cy = y + 3;
    for (let q = 0; q < 9; q++) { const an = q / 9 * Math.PI * 2 + 0.3, sx = Math.round(cx + Math.cos(an) * 15), sy = Math.round(cy + Math.sin(an) * 7), hh = 6 + (q * 3) % 4; R(sx - 1, sy + 1, 4, 1, 'rgba(0,0,0,.25)'); house(sy + 1); R(sx - 1, sy - hh, 3, hh + 1, '#a8a290'); R(sx - 1, sy - hh, 1, hh + 1, '#c9c3ae'); house(); }      // (each stone is walked behind by itself: see houses)
    house(cy + 3); R(cx - 4, cy, 8, 3, '#8f8876'); R(cx - 4, cy, 8, 1, '#b5af9b'); house(); house(cy - 2); R(cx + 11, cy - 13, 8, 2, '#a8a290'); house();
  });
  setDown(21, on([T_GRASS, T_HILL, T_MEADOW], $t('province.provMarks.the_barrow_downs')), 16, $t('province.provMarks.the_giants_table'), (x, y) => {
    sh2(x - 1, y + 10, 26); R(x + 2, y - 6, 5, 16, '#9a9484'); R(x + 2, y - 6, 1, 16, '#bdb8a8'); R(x + 16, y - 5, 5, 15, '#8a8474'); R(x + 9, y - 2, 4, 12, '#857f70');
    R(x - 2, y - 11, 28, 6, '#a8a290'); R(x - 2, y - 11, 28, 1, '#cfc9b6'); R(x - 1, y - 6, 26, 1, '#6d6858'); R(x + 6, y - 12, 12, 1, '#6f9a48');
  });
  setDown(22, on([T_GRASS, T_HILL, T_MEADOW], $t('province.provMarks.the_barrow_downs')), 12, $t('province.provMarks.the_needle'), (x, y) => {
    sh2(x + 1, y + 10, 10); R(x + 3, y - 22, 5, 32, '#a8a290'); R(x + 3, y - 22, 1, 32, '#cfc9b6'); R(x + 7, y - 22, 1, 32, '#6d6858'); R(x + 4, y - 24, 3, 2, '#a8a290');
    for (let q = 0; q < 5; q++) { R(x + 4 + (q % 2), y - 18 + q * 5, 2, 1, '#6d6858'); R(x + 5, y - 16 + q * 5, 1, 1, '#6d6858'); } R(x, y + 8, 3, 2, '#b8703c'); R(x + 9, y + 9, 2, 1, '#c23b2e');
  });
  // -- Blackmere --
  setDown(23, on(MS, $t('province.provMarks.blackmere')), 18, $t('province.provMarks.the_drowned_temple'), (x, y) => {
    R(x - 2, y + 4, 34, 7, '#2e4842'); R(x, y + 3, 30, 1, '#3d5a52');
    for (const [px, hh] of [[1, 16], [9, 11], [18, 18], [26, 8]]) { R(x + px, y + 6 - hh, 4, hh, '#d8d2c0'); R(x + px, y + 6 - hh, 1, hh, '#f0e8d6'); R(x + px + 3, y + 6 - hh, 1, hh, '#a8a290'); R(x + px - 1, y + 5 - hh, 6, 1, '#c9c2ae'); R(x + px - 1, y + 6, 6, 1, '#587a78'); }
    R(x + 16, y - 15, 14, 3, '#c9c2ae'); R(x + 16, y - 15, 14, 1, '#e8e2d2'); R(x + 6, y + 8, 6, 2, '#b5aa94'); R(x + 13, y - 2, 1, 5, '#8a9a4a'); R(x + 23, y, 1, 4, '#9aaa5a');
  });
  setDown(24, on(MS, $t('province.provMarks.blackmere')), 14, $t('province.provMarks.the_causeway'), (x, y) => {
    for (let q = 0; q < 9; q++) { const px = x + q * 4, py = y + 4 + Math.round(Math.sin(q * 0.9) * 2); R(px, py, 3, 3, q % 3 ? '#9a8866' : '#a89878'); R(px, py, 3, 1, '#c4b490'); R(px + 1, py + 3, 1, 4, '#4a4038'); }
    R(x + 34, y - 6, 1, 12, '#4a4038'); R(x + 33, y - 7, 3, 2, '#c9c0aa'); R(x - 3, y - 4, 1, 10, '#4a4038');
  });
  setDown(29, on(MS, $t('province.provMarks.blackmere')), 18, $t('province.provMarks.the_bog_oak'), (x, y) => {
    sh2(x + 4, y + 10, 22); R(x + 12, y - 16, 4, 26, '#3a322a'); R(x + 12, y - 16, 1, 26, '#57493c'); R(x + 9, y + 8, 10, 2, '#3a322a');
    for (const [bx, by, l, d] of [[12, -12, 9, -1], [16, -14, 10, 1], [12, -4, 7, -1], [16, -8, 8, 1], [13, -18, 5, -1], [15, -20, 6, 1]]) for (let q = 0; q < l; q++) R(x + bx + d * q, y + by - Math.round(q * 0.6), 1, q < l - 2 ? 2 : 1, '#3a322a');
    R(x + 1, y - 18, 2, 1, '#1c1310'); R(x + 24, y - 21, 2, 1, '#1c1310'); R(x + 13, y - 6, 2, 3, '#1c1410');
  });
  setDown(30, (tx, ty) => on(MS, $t('province.provMarks.blackmere'))(tx, ty) && byWater(tx, ty), 18, $t('province.provMarks.the_huts_on_stilts'), (x, y) => {
    for (const [hx, hy] of [[0, 0], [14, -3], [26, 1]]) { for (const lx of [1, 7]) R(x + hx + lx, y + hy + 4, 1, 7, '#4a4038'); R(x + hx - 1, y + hy + 3, 11, 2, '#6b5a44'); R(x + hx, y + hy - 3, 9, 6, '#8a7a5a'); R(x + hx - 1, y + hy - 6, 11, 3, '#6a5a3a'); R(x + hx, y + hy - 7, 9, 1, '#8a7a52'); R(x + hx + 3, y + hy, 3, 3, '#2a241e'); }
    R(x + 9, y + 3, 6, 1, '#6b5a44'); R(x + 23, y + 3, 4, 1, '#6b5a44'); R(x + 4, y + 9, 8, 2, '#5a4a34'); R(x + 5, y + 9, 6, 1, '#7a6a52');
  });
  setDown(31, on([T_GRASS, T_FOREST], $t('province.provMarks.greywood')), 14, $t('province.provMarks.the_wolf_stone'), (x, y) => {
    R(x - 3, y + 2, 26, 10, 'rgba(110,110,90,.35)'); sh2(x + 1, y + 10, 18); R(x + 3, y - 6, 12, 16, '#8a8a86'); R(x + 5, y - 10, 9, 4, '#8a8a86'); R(x + 3, y - 6, 2, 16, '#a8a8a2'); R(x + 13, y - 6, 2, 16, '#66665f');
    R(x + 12, y - 13, 3, 4, '#8a8a86'); R(x + 5, y - 12, 2, 3, '#8a8a86'); R(x + 7, y - 4, 2, 2, '#2a241e'); R(x + 10, y - 4, 2, 2, '#2a241e'); R(x + 7, y + 1, 5, 1, '#2a241e'); R(x + 6, y - 8, 3, 1, '#6f8a5a'); R(x - 2, y + 8, 3, 2, '#efe8d8');
  });
  setDown(32, on(GR, $t('province.provMarks.the_long_meadows')), 16, $t('province.provMarks.the_shepherds_fold'), (x, y) => {
    for (let q = 0; q < 26; q += 2) { R(x + q, y - 4 + (q % 4 ? 0 : 1), 2, 2, '#b5aa94'); R(x + q, y + 8 + (q % 4 ? 1 : 0), 2, 2, '#a39a84'); } for (let q = -4; q < 10; q += 2) { R(x - 1, y + q, 2, 2, '#b5aa94'); if (q < 2 || q > 5) R(x + 25, y + q, 2, 2, '#a39a84'); }
    for (const [sx, sy] of [[4, 0], [10, 3], [16, -1], [7, 5], [19, 4], [13, 1]]) { R(x + sx, y + sy, 3, 2, sx === 16 ? '#3a322c' : '#f1ead8'); R(x + sx + 3, y + sy, 1, 1, '#2a1c14'); }
    house(y + 2); R(x + 28, y - 6, 6, 8, '#cdbd94'); R(x + 27, y - 9, 8, 3, '#9a7a42'); R(x + 30, y - 2, 2, 4, '#3a2416'); house();      // (the hut is walked behind; the wall of the fold is stepped over: see houses)
  });
  // -- anywhere there is a road, far from the town --
  setDown(25, (tx, ty) => on(GR)(tx, ty) && byRoad(tx, ty) && Math.hypot(tx - tx0, ty - ty0) > 45, 14, $t('province.provMarks.the_gallows'), (x, y) => {
    sh2(x + 2, y + 10, 18); R(x + 4, y - 18, 2, 28, '#5a4326'); R(x + 4, y - 18, 15, 2, '#5a4326'); for (let q = 0; q < 5; q++) R(x + 6 + q, y - 12 + q, 1, 2, '#6b4f2c'); R(x + 16, y - 16, 1, 7, '#c9b890'); R(x + 15, y - 9, 3, 3, '#c9b890'); R(x + 16, y - 8, 1, 1, '#d9b877');
    R(x + 8, y - 20, 2, 1, '#1c1310'); R(x + 12, y - 20, 2, 1, '#1c1310'); R(x + 1, y + 8, 8, 2, '#6f8a4a');
  });
  setDown(26, (tx, ty) => on(GR)(tx, ty) && ![$t('province.provMarks.the_home_fields')].includes(wildRegion(tx * 10, ty * 10)), 22, $t('province.provMarks.the_broken_aqueduct'), (x, y) => {
    sh2(x - 1, y + 10, 44); for (const [px, top] of [[0, -16], [12, -16], [24, -16], [36, -4]]) { R(x + px, y + top, 4, 10 - top, '#c9c2ae'); R(x + px, y + top, 1, 10 - top, '#e4dfcd'); R(x + px + 3, y + top, 1, 10 - top, '#a39a84'); }
    R(x, y - 20, 28, 4, '#d8d2c0'); R(x, y - 20, 28, 1, '#f0e8d6'); R(x, y - 16, 28, 1, '#a39a84'); for (const ax of [4, 16]) { R(x + ax, y - 15, 8, 2, '#c9c2ae'); R(x + ax, y - 13, 1, 2, '#c9c2ae'); R(x + ax + 7, y - 13, 1, 2, '#c9c2ae'); }
    R(x + 28, y - 19, 3, 2, '#c9c2ae'); R(x + 30, y + 6, 4, 3, '#c9c2ae'); R(x + 40, y + 8, 3, 2, '#b5ad9c'); R(x + 2, y - 21, 3, 1, '#6f9a48'); R(x + 20, y - 21, 4, 1, '#6f9a48'); R(x + 13, y - 6, 2, 4, '#6f9a48');
  });
  // -- eight great ones, one to a country --
  setDown(41, (tx, ty) => on(HL, $t('province.provMarks.the_high_fells'))(tx, ty) && on(HL)(tx, ty - 1), 22, $t('province.provMarks.the_great_waterfall'), (x, y) => {
    // a mountain of its own, greater than any round it, with the water coming out of a cleft under the snow and down its face in two leaps
    const LIT = '#a2aab4', MID = '#7d8692', DARK = '#646c78', DEEP = '#4a515c', jg = (i, k) => wildHash(i, 41, k);
    const mass = (cx, by, mw, mh, lean, sr, k, pw) => {
      R(cx - (mw >> 1) - 1, by, mw + 5, 2, 'rgba(0,0,0,.22)');
      for (let i = 0; i < mh; i++) {
        const fr = (i + 1) / mh, half = Math.max(1, Math.round((mw / 2) * Math.pow(fr, pw) + (jg(i, k) - 0.5) * (2 + fr * 5))), px = Math.round(cx + lean * mw * (1 - fr)), yy = by - mh + i;
        const snL = i < sr + Math.round((jg(i, k + 1) - 0.5) * 4), snR = i < sr * 0.72 + Math.round((jg(i, k + 2) - 0.5) * 4);
        R(px - half, yy, half, 1, snL ? '#f4f6fa' : LIT); R(px, yy, half + 1, 1, snR ? '#c9d2de' : DARK);
        for (let q = 0; q < 3; q++) { if (!snL && jg(i * 7 + q, k + 8) > 0.45) R(px - half + Math.floor(jg(i * 5 + q, k + 9) * Math.max(1, half - 4)), yy, 2 + Math.floor(jg(i + q, k + 10) * 4), 1, MID); if (!snR && jg(i * 3 + q, k + 11) > 0.5) R(px + 1 + Math.floor(jg(i * 9 + q, k + 12) * Math.max(1, half - 4)), yy, 2 + Math.floor(jg(i + q, k + 13) * 4), 1, DEEP); }      // the beds of the rock, broken
        if (!snL && fr > 0.3 && jg(i, k + 3) > 0.6) R(px - Math.round(half * (0.25 + jg(i, k + 4) * 0.6)), yy, 2, 1, '#b8c0c8');      // ledges catching the light
        if (!snR && fr > 0.3 && jg(i, k + 5) > 0.6) R(px + Math.round(half * (0.25 + jg(i, k + 6) * 0.6)), yy, 2, 1, DEEP);           // gullies
        if (snL && !snR && jg(i, k + 7) > 0.5) R(px, yy, 2, 1, '#e2e8f0');
      }
    };
    mass(x + 44, y + 7, 44, 42, -0.1, 12, 10, 1.25);                    // the shoulder behind, to the east
    mass(x - 14, y + 8, 34, 30, 0.12, 6, 20, 1.2);                    // and a spur to the west
    mass(x + 15, y + 10, 78, 72, 0.04, 26, 30, 1.3);                  // the mountain itself
    mass(x + 37, y + 10, 30, 30, -0.15, 0, 40, 0.9); mass(x - 9, y + 10, 26, 22, 0.15, 0, 50, 0.9);      // its knees, either side of the fall
    // snow lying in the high gullies below the cap, and a streak of it down the lit face
    for (const [sx, sy, sw] of [[4, -30, 4], [1, -27, 3], [7, -33, 3], [25, -31, 3], [28, -27, 2], [-3, -20, 3]]) R(x + sx, y + sy, sw, 1, sx > 15 ? '#c9d2de' : '#f4f6fa');
    // the cleft the water has cut: dark rock either side of it, all the way down
    for (let q = 0; q < 34; q++) { const wd = 10 + (q > 17 ? 2 : 0) + (q % 6 === 0 ? 1 : 0); R(x + 15 - (wd >> 1), y - 29 + q, wd, 1, q % 4 === 1 ? DARK : DEEP); }
    R(x + 9, y - 30, 12, 1, '#2f343c'); R(x + 11, y - 31, 8, 1, '#2f343c');
    // the upper leap, narrow, out of the cleft's mouth; a shelf; then the lower leap, broader
    R(x + 14, y - 29, 4, 18, '#9ccbe8'); R(x + 15, y - 29, 2, 18, '#d8ecf6'); R(x + 17, y - 28, 1, 16, '#7fb6d8');
    R(x + 7, y - 11, 8, 2, '#b8c0c8'); R(x + 7, y - 9, 10, 1, DEEP); R(x + 18, y - 10, 4, 2, DARK); R(x + 12, y - 12, 7, 2, '#e6f3fa'); R(x + 13, y - 13, 4, 1, '#ffffff');
    R(x + 10, y - 10, 8, 15, '#9ccbe8'); R(x + 11, y - 10, 3, 15, '#d8ecf6'); R(x + 17, y - 9, 1, 13, '#7fb6d8');
    // a thread of meltwater high on the lit face
    for (let q = 0; q < 10; q++) R(x + 3 + Math.floor(q / 4), y - 40 + q, 1, 1, '#b4d6ea');
    // pines on the lower slopes, and scree
    for (const [px2, py2] of [[-14, 2], [-9, 5], [-4, -2], [1, 3], [29, 1], [34, 5], [38, -1], [43, 4], [-19, 6], [24, -4]]) { R(x + px2, y + py2 - 5, 1, 1, '#2d5236'); R(x + px2 - 1, y + py2 - 4, 3, 2, '#2d5236'); R(x + px2 - 2, y + py2 - 2, 5, 2, '#21402a'); R(x + px2 - 1, y + py2 - 4, 1, 2, '#3a6442'); R(x + px2, y + py2, 1, 2, '#3a2416'); }
    for (const [sx, sy] of [[-6, 8], [3, 9], [27, 9], [36, 8], [47, 9], [-16, 9]]) { R(x + sx, y + sy, 3, 2, MID); R(x + sx, y + sy, 3, 1, LIT); }
    // the pool it has dug at the foot, the rocks round it, and where it runs away
    R(x + 1, y + 4, 28, 7, '#4f86ae'); R(x + 3, y + 3, 24, 1, '#4f86ae'); R(x + 4, y + 11, 22, 1, '#3f7298'); R(x + 6, y + 7, 18, 2, '#8fc3e0'); R(x + 8, y + 4, 14, 3, '#e6f3fa'); R(x + 10, y + 3, 10, 1, '#ffffff');
    R(x - 3, y + 7, 6, 4, DARK); R(x - 3, y + 7, 6, 1, LIT); R(x + 27, y + 6, 6, 5, MID); R(x + 27, y + 6, 6, 1, LIT); R(x + 12, y + 12, 6, 3, '#4f86ae'); R(x + 13, y + 15, 5, 2, '#5a9cc6');
  });
  setDown(42, on(SD, $t('province.provMarks.the_salt_shore')), 21, $t('province.provMarks.the_salt_pans'), (x, y) => {
    R(x - 1, y - 6, 44, 17, '#b8a26a'); for (let r0 = 0; r0 < 2; r0++) for (let q = 0; q < 4; q++) { const c = ['#9ec4c8', '#cfe0e0', '#e8f0ee', '#f8f8f4'][(q + r0 * 2) % 4]; R(x + q * 11, y - 5 + r0 * 8, 10, 7, c); R(x + q * 11, y - 5 + r0 * 8, 10, 1, shade(c, 1.08)); if ((q + r0) % 2) R(x + q * 11 + 2, y - 3 + r0 * 8, 5, 1, '#ffffff'); }
    for (const [hx, hh] of [[46, 6], [52, 4], [57, 7]]) for (let q = 0; q < hh; q++) R(x + hx - Math.floor((q + 1) / 2), y + 10 - hh + q, 1 + q, 1, q % 2 ? '#f0f0ec' : '#ffffff');
    R(x + 44, y + 10, 18, 1, 'rgba(0,0,0,.16)'); R(x + 46, y - 8, 9, 7, '#cdbd94'); R(x + 45, y - 11, 11, 3, '#b8a85a'); R(x + 49, y - 4, 2, 3, '#3a2416'); R(x - 4, y + 2, 3, 1, '#6fa8c8'); R(x - 6, y + 3, 3, 1, '#6fa8c8');
  });
  setDown(43, on(FO, $t('province.provMarks.greywood')), 20, $t('province.provMarks.the_sacred_grove'), (x, y) => {
    R(x - 4, y - 8, 46, 20, 'rgba(120,140,90,.55)'); R(x, y - 12, 38, 4, 'rgba(120,140,90,.45)');
    for (const [ox, oy, sz] of [[0, 2, 6], [36, 0, 6], [8, -8, 5], [28, -9, 6], [18, -12, 5]]) tree(x + ox, y + oy, 'oak', sz, 0.92 + (ox % 7) * 0.02);
    sh2(x + 13, y + 9, 13); R(x + 14, y + 3, 11, 6, '#b8b0a0'); R(x + 14, y + 3, 11, 1, '#d8d2c0'); R(x + 13, y + 2, 13, 1, '#a39a84'); R(x + 23, y + 3, 2, 6, '#8f8676'); R(x + 17, y, 2, 2, '#b5522e'); R(x + 21, y + 1, 2, 1, '#c9a21e'); R(x + 19, y + 5, 2, 2, '#7a2a20');
    for (const [rx0, ry0, c] of [[3, -6, '#c23b2e'], [33, -8, '#f1ead8'], [11, -14, '#c9a21e'], [26, -15, '#c23b2e'], [20, -18, '#f1ead8']]) R(x + rx0, y + ry0, 1, 3, c);
    for (const lx of [9, 29]) { R(x + lx, y + 1, 1, 9, '#5a4326'); R(x + lx - 1, y - 1, 3, 2, '#3a2a1c'); }
  });
  setDown(44, on(HL, $t('province.provMarks.the_quarry_hills')), 20, $t('province.provMarks.the_white_temple'), (x, y) => {
    sh2(x - 2, y + 10, 44); for (let q = 0; q < 3; q++) { R(x - 2 + q * 2, y + 8 - q * 2, 40 - q * 4, 2, q % 2 ? '#e0dccf' : '#f0ece0'); R(x - 2 + q * 2, y + 8 - q * 2, 40 - q * 4, 1, '#ffffff'); }
    R(x + 4, y - 12, 28, 16, '#e8e4d8'); R(x + 8, y - 10, 20, 14, '#cfc9b8'); R(x + 16, y - 6, 5, 10, '#3a2a1c'); for (let q = 0; q < 6; q++) { R(x + 4 + q * 5 + (q > 2 ? 1 : 0), y - 12, 3, 16, '#f8f6ee'); R(x + 6 + q * 5 + (q > 2 ? 1 : 0), y - 12, 1, 16, '#c4bfae'); R(x + 3 + q * 5 + (q > 2 ? 1 : 0), y - 13, 5, 1, '#e0dccf'); }
    R(x + 2, y - 16, 32, 3, '#f0ece0'); R(x + 2, y - 16, 32, 1, '#ffffff'); for (let q = 0; q < 7; q++) R(x + 4 + q * 2, y - 17 - q, 28 - q * 4, 1, q === 0 ? '#e0dccf' : q < 5 ? '#b5522e' : '#f0ece0'); R(x + 6, y - 18, 24, 1, '#f0ece0'); R(x + 17, y - 25, 2, 2, '#e8b545'); R(x + 2, y - 18, 2, 2, '#e8b545'); R(x + 32, y - 18, 2, 2, '#e8b545');
    R(x + 15, y + 10, 6, 3, '#d8d4c6'); R(x + 15, y + 10, 6, 1, '#f8f6ee'); tree(x - 6, y + 9, 'cypress', 4, 1); tree(x + 42, y + 9, 'cypress', 4, 0.96);
  });
  setDown(45, on([T_GRASS, T_HILL, T_MEADOW], $t('province.provMarks.the_barrow_downs')), 24, $t('province.provMarks.the_barrow_of_kings'), (x, y) => {
    // The mound rises out of the down; it is not set on it. First its skirt, lying a long way out in the colour of the
    // ground; its shadow, falling away to the south-east; then the mound itself, in the down's own greens, lighter where
    // the light takes it and darker round the far shoulder, its edge ragged with grass and its foot fading into the turf.
    for (let q = 0; q < 5; q++) { const rw = 37 - q * 3, rh = 8 - q; for (let dy = -rh; dy <= rh; dy++) { const w = Math.round(rw * Math.sqrt(Math.max(0, 1 - (dy * dy) / (rh * rh)))); if (w > 0) R(x + 24 - w, y + 8 + dy - q, w * 2, 1, 'rgba(104,132,70,.13)'); } }
    for (let q = 0; q < 6; q++) R(x + 26 + q * 3, y + 9 + q, Math.max(2, 26 - q * 5), 1, 'rgba(20,30,10,.10)');
    for (let dy = -15; dy <= 2; dy++) {
      const w0 = Math.round(25 * Math.sqrt(Math.max(0, 1 - (Math.min(0, dy) * Math.min(0, dy)) / 232))), jl = dy > -13 ? Math.round(wildHash(x + dy, y, 3301) * 2) : 0, jr = dy > -13 ? Math.round(wildHash(y, x + dy, 3302) * 2) : 0;
      const l = x + 24 - w0 - jl + 1, w = w0 * 2 + jl + jr - 2, k = (dy + 15) / 17, col = k < 0.35 ? '#8ea864' : k < 0.7 ? '#7d9a56' : '#6f8c4c';
      if (dy > 0) { R(l - 1, y + 9 + dy, w + 2, 1, 'rgba(111,140,76,' + (dy === 1 ? '.6' : '.3') + ')'); continue; }      // the foot of it, going into the turf
      R(l, y + 9 + dy, w, 1, col);
      if (dy < -3) R(l + 2, y + 9 + dy, Math.max(1, Math.round(w * 0.42)), 1, 'rgba(178,204,128,.34)');                    // the light on the near shoulder
      R(l + w - Math.max(1, Math.round(w * 0.26)), y + 9 + dy, Math.max(1, Math.round(w * 0.26)), 1, 'rgba(36,58,22,.26)'); // and the far one in shade
    }
    for (let q = 0; q < 34; q++) {                // grass on it: tufts dark and light, and a few standing up along the skyline
      const h1 = wildHash(x + q, y, 3303), h2 = wildHash(y, x + q, 3304), dy = -14 + Math.floor(h2 * 14), w = Math.round(25 * Math.sqrt(1 - (dy * dy) / 232)) - 2; if (w < 2) continue;
      const gx = x + 24 - w + Math.floor(h1 * w * 2); R(gx, y + 9 + dy, 1 + (q % 3 === 0 ? 1 : 0), 1, q % 2 ? 'rgba(52,80,32,.5)' : 'rgba(190,212,140,.55)'); if (q % 7 === 0) R(gx, y + 8 + dy, 1, 1, 'rgba(52,80,32,.5)');
    }
    for (let q = 0; q < 9; q++) { const an = Math.PI * (0.12 + q * 0.095), gx = Math.round(x + 24 - Math.cos(an) * 25), gy = Math.round(y + 9 - Math.sin(an) * 15.2); R(gx, gy - 1, 1, 2, q % 2 ? '#5f7f3f' : '#7d9a56'); }
    // the kerb: what is left of it. Stones of no one size, some sunk, some gone, moss on the north side of them, grass grown up between
    for (let q = 0; q < 14; q++) { const h1 = wildHash(x + q * 3, y, 3305), h2 = wildHash(y, x + q * 3, 3306); if (h1 < 0.3 || (q > 4 && q < 8)) continue;
      const sx = x - 2 + q * 4 + Math.round(h2 * 2), sw = 2 + Math.round(h2 * 2), sh = h1 > 0.75 ? 2 : 1, sy = y + 9 - sh + (h2 > 0.6 ? 1 : 0), c = ['#9a9684', '#a8a390', '#8c8876'][q % 3];
      R(sx, sy, sw, sh + 1, c); R(sx, sy, sw, 1, '#c2bda8'); R(sx + sw - 1, sy + 1, 1, sh, '#77735f'); if (h1 > 0.6) R(sx, sy, 1, 1, '#6f8a4a'); R(sx, sy + sh + 1, sw + 1, 1, 'rgba(0,0,0,.14)'); }
    for (let q = 0; q < 16; q++) { const gx = x - 4 + Math.floor(wildHash(x + q, y + 5, 3307) * 56), tall = q % 4 === 0; R(gx, y + 10 - (tall ? 2 : 1), 1, tall ? 3 : 2, q % 2 ? '#5f7f3f' : '#84a05a'); }
    R(x + 18, y - 3, 3, 12, '#a8a290'); R(x + 18, y - 3, 1, 12, '#cfc9b6'); R(x + 28, y - 3, 3, 12, '#8f8876'); R(x + 16, y - 6, 17, 3, '#b8b2a0'); R(x + 16, y - 6, 17, 1, '#d8d2c0'); R(x + 21, y - 3, 7, 12, '#120c0a');
    R(x + 8, y - 6, 3, 15, '#a8a290'); R(x + 8, y - 6, 1, 15, '#cfc9b6'); R(x + 38, y - 4, 3, 13, '#a8a290'); R(x + 38, y - 4, 1, 13, '#cfc9b6'); R(x + 22, y - 9, 6, 1, '#6f8a4a'); R(x + 12, y - 5, 2, 1, '#f2e6a0'); R(x + 34, y - 8, 2, 1, '#f2e6a0');
  });
  setDown(46, (tx, ty) => on(GR)(tx, ty) && on(GR)(tx + 2, ty) && byRoad(tx, ty + 1) && Math.hypot(tx - tx0, ty - ty0) > 32, 24, $t('province.provMarks.the_fort'), (x, y) => {
    R(x - 2, y + 10, 52, 2, 'rgba(0,0,0,.22)'); R(x, y - 14, 48, 24, '#b8a47a'); for (let q = 0; q < 14; q++) R(x + 2 + Math.floor(wildHash(q, 9, 1340) * 44), y - 11 + Math.floor(wildHash(9, q, 1341) * 19), 2, 1, q % 2 ? '#a8946a' : '#c8b48a');
    for (let q = 0; q < 48; q += 2) { R(x + q, y - 17, 2, 4, q % 4 ? '#7a5a34' : '#6b4f2c'); R(x + q, y - 18, 1, 1, '#8a6a3a'); }
    for (let r0 = 0; r0 < 2; r0++) for (let q = 0; q < 4; q++) { const tx2 = x + 5 + q * 10, ty2 = y - 8 + r0 * 8; for (let i = 0; i < 4; i++) R(tx2 + 3 - i, ty2 + i, i * 2 + 1, 1, i % 2 ? '#8a6a4a' : '#9a7a56'); R(tx2 + 3, ty2 + 2, 1, 2, '#2a1d12'); }
    R(x + 23, y - 12, 1, 12, '#5a4326'); R(x + 22, y - 14, 3, 2, '#e8b545'); R(x + 24, y - 11, 4, 3, '#a8261c');
    R(x - 1, y - 16, 2, 28, '#6b4f2c'); R(x + 47, y - 16, 2, 28, '#5a4326'); for (let q = 0; q < 48; q += 2) if (q < 20 || q > 27) { R(x + q, y + 6, 2, 5, q % 4 ? '#7a5a34' : '#6b4f2c'); R(x + q, y + 5, 1, 1, '#8a6a3a'); }
    for (const gx2 of [17, 28]) { R(x + gx2, y, 4, 11, '#6b4f2c'); R(x + gx2, y, 1, 11, '#8a6a3a'); R(x + gx2 - 1, y - 2, 6, 2, '#5a4326'); } R(x + 17, y - 4, 15, 2, '#7a5a34');
  });
  setDown(47, on(GR, $t('province.provMarks.the_long_meadows')), 22, $t('province.provMarks.the_old_arena'), (x, y) => {
    const cx = x + 22, cy = y;
    for (let an = 0; an < Math.PI * 2; an += 0.05) { const gap = wildHash(Math.floor(an * 5), 3, 1342) < 0.28; if (gap) continue; const ex = Math.round(cx + Math.cos(an) * 22), ey = Math.round(cy + Math.sin(an) * 10), back = Math.sin(an) < 0, hh = back ? 5 + Math.floor(wildHash(Math.floor(an * 9), 4, 1343) * 4) : 3; house(ey + 1); R(ex - 1, ey - hh, 3, hh + 1, back ? '#d8d2c0' : '#c9c2ae'); R(ex - 1, ey - hh, 1, hh + 1, '#f0e8d6'); if (back && Math.floor(an * 20) % 4 === 0) R(ex, ey - hh + 2, 1, 3, '#6d6858'); house(); }      // (each piece of the wall is walked behind by itself, and the sand inside is ground: see houses)
    for (let dy = -6; dy <= 6; dy++) { const w = Math.round(15 * Math.sqrt(1 - (dy * dy) / 40)); R(cx - w, cy + dy, w * 2, 1, dy % 3 ? '#b8ac7c' : '#a89c6c'); }
    for (let q = 0; q < 7; q++) R(cx - 12 + Math.floor(wildHash(q, 5, 1344) * 24), cy - 4 + Math.floor(wildHash(5, q, 1345) * 8), 2, 1, q % 2 ? '#6f9a48' : '#8ab04a');
    R(x + 2, y + 9, 5, 3, '#c9c2ae'); R(x + 2, y + 9, 5, 1, '#e8e2d2'); R(x + 38, y + 10, 4, 2, '#b5ad9c'); R(x + 30, y - 12, 4, 1, '#6f9a48'); tree(cx + 9, cy + 3, 'birch', 3, 1);
  });
  setDown(48, (tx, ty) => on(GR)(tx, ty) && wet(at(tx + 3, ty)) && wet(at(tx + 4, ty)) && wet(at(tx + 5, ty)) && wildRegion(tx * 10, ty * 10) !== 'Blackmere', 16, $t('province.provMarks.the_ferry'), (x, y) => {
    sh2(x - 1, y + 10, 20); R(x, y - 2, 14, 12, '#d9c9a0'); R(x, y - 2, 14, 1, '#efe2bc'); R(x - 1, y - 8, 16, 6, '#8a5a32'); R(x - 1, y - 8, 16, 1, '#a8703c'); R(x + 5, y + 4, 4, 6, '#3a2416'); R(x + 10, y, 3, 3, '#3a2a1c');
    R(x + 18, y - 8, 1, 18, '#5a4326'); R(x + 18, y - 8, 5, 1, '#5a4326'); R(x + 21, y - 7, 2, 3, '#c9a21e'); R(x + 21, y - 4, 2, 1, '#8a6a1e');
    for (let q = 0; q < 9; q++) { R(x + 22 + q * 2, y + 6, 2, 4, q % 2 ? '#7a5a34' : '#8a6a3a'); if (q % 3 === 0) R(x + 22 + q * 2, y + 10, 1, 3, '#3a2a1c'); } R(x + 22, y + 6, 18, 1, '#a8834a');
  });
  // -- the three added last: each takes its ground after all the rest, so that none of the others moves for it --
  // the silver mine: the hillside opened, a mouth propped with timber, the spoil heap grey below it, and the windlass over the shaft
  setDown(49, on(HL, $t('province.provMarks.the_high_fells')), 20, $t('province.provMarks.the_silver_mine'), (x, y) => {
    sh2(x - 2, y + 10, 44);
    for (let q = 0; q < 22; q++) { const w = Math.round(6 + q * 1.1); R(x + 14 - w, y - 12 + q, w * 2, 1, q < 2 ? '#a9a070' : q % 4 === 3 ? '#8a8258' : '#9c9466'); R(x + 14 + w - Math.round(w * 0.35), y - 12 + q, Math.round(w * 0.35), 1, '#7c7550'); }      // the hill it is cut into
    R(x + 8, y - 2, 12, 12, '#1c1612'); R(x + 9, y - 1, 10, 11, '#2a201a'); R(x + 7, y - 4, 14, 2, '#6b4f2c'); R(x + 7, y - 4, 14, 1, '#8a6a3a'); R(x + 7, y - 2, 2, 12, '#6b4f2c'); R(x + 19, y - 2, 2, 12, '#5a4326');      // the mouth, and its timbers
    R(x + 13, y + 3, 2, 2, '#f5c04a');                                                                                                                   // a lamp inside
    for (let q = 0; q < 7; q++) R(x + 24 + q, y + 4 - Math.round(q * 0.6), 14 - q, 1, q % 2 ? '#8f8a84' : '#a39e96'); R(x + 24, y + 9, 16, 1, '#6d6858');           // the spoil heap
    R(x + 34, y - 12, 1, 14, '#5a4326'); R(x + 41, y - 12, 1, 14, '#5a4326'); R(x + 33, y - 13, 10, 2, '#6b4f2c'); R(x + 36, y - 11, 4, 3, '#7a5a34'); R(x + 38, y - 8, 1, 8, '#c9b890');      // the windlass over the shaft
    R(x - 2, y + 6, 8, 3, '#5e4426'); R(x - 1, y + 4, 6, 2, '#8f8a84'); R(x - 1, y + 9, 2, 1, '#2a1c14'); R(x + 4, y + 9, 2, 1, '#2a1c14');                            // a cart of ore
  });
  // the posting station: the inn by the road under its red roof, its yard wall, the stable, and the milestone at the gate
  setDown(50, (tx, ty) => on(GR, $t('province.provMarks.the_long_meadows'))(tx, ty) && byRoad(tx, ty), 22, $t('province.provMarks.the_posting_station'), (x, y) => {
    sh2(x - 2, y + 10, 48);
    R(x, y - 8, 26, 18, '#e2d4b4'); R(x, y - 8, 26, 1, '#f4ead0'); R(x - 2, y - 15, 30, 7, '#b5522e'); R(x - 2, y - 15, 30, 1, '#d06a3e'); for (let q = 0; q < 30; q += 4) R(x - 2 + q, y - 15, 1, 7, '#963f22');      // the inn
    R(x + 3, y - 5, 4, 3, '#3a2a1c'); R(x + 11, y - 5, 4, 3, '#3a2a1c'); R(x + 19, y - 5, 4, 3, '#3a2a1c'); R(x + 10, y + 2, 6, 8, '#3a2416'); R(x + 9, y + 1, 8, 1, '#c9b890');
    R(x + 28, y - 1, 16, 11, '#8a6a3a'); R(x + 28, y - 1, 16, 1, '#a8834a'); R(x + 27, y - 5, 18, 4, '#7a6a52'); R(x + 27, y - 5, 18, 1, '#9a8a6a'); R(x + 31, y + 2, 10, 8, '#2a1c14'); R(x + 33, y + 4, 6, 3, '#6b4a2e');      // the stable, a horse in it
    R(x + 44, y + 7, 6, 1, '#b5aa94'); R(x - 6, y + 7, 6, 1, '#b5aa94');                                                                                  // the yard wall either side
    R(x + 48, y + 1, 3, 9, '#d8d2c0'); R(x + 48, y + 1, 3, 1, '#f0e8d6'); R(x + 50, y + 2, 1, 8, '#b5aa94');                                                // the milestone
    R(x + 22, y - 19, 2, 4, '#8f8a84');                                                                                                                  // the chimney of the bath house
  });
  // the smugglers' cove: a shoulder of cliff come down to the beach, the cave in the foot of it, a boat drawn up and the casks
  setDown(51, (tx, ty) => on(SD)(tx, ty) && byWater(tx, ty) && wildRegion(tx * 10, ty * 10) !== $t('province.provMarks.blackmere'), 18, $t('province.provMarks.the_smugglers_cove'), (x, y) => {
    sh2(x, y + 10, 38);
    for (let q = 0; q < 26; q++) { const w = Math.round(4 + q * 0.75 + (wildHash(q, 3, 1951) - 0.5) * 2); R(x + 12 - w, y - 16 + q, w * 2, 1, q < 2 ? '#7a8a5a' : '#a89a80'); R(x + 12 + w - Math.round(w * 0.4), y - 16 + q, Math.round(w * 0.4), 1, '#857864'); if (q % 5 === 4) R(x + 12 - w, y - 16 + q, w * 2, 1, '#968a72'); }      // the cliff
    R(x + 6, y + 1, 11, 9, '#1c1612'); R(x + 7, y, 9, 1, '#1c1612'); R(x + 8, y - 1, 7, 1, '#2a201a');                                                         // the cave in its foot
    R(x + 24, y + 6, 14, 3, '#6b4f2c'); R(x + 24, y + 6, 14, 1, '#8a6a3a'); R(x + 23, y + 5, 2, 2, '#6b4f2c'); R(x + 37, y + 5, 2, 2, '#6b4f2c'); R(x + 30, y - 3, 1, 9, '#5a4326');      // a boat drawn up, her mast
    for (const [bx, by] of [[18, 6], [20, 3]]) { R(x + bx, y + by, 4, 4, '#7a5a34'); R(x + bx, y + by + 1, 4, 1, '#3a2a1c'); }                                // casks at the mouth
    R(x + 2, y + 7, 2, 3, '#b8703c'); R(x + 2, y + 6, 2, 1, '#d08a54');                                                                                  // an amphora
  });
}
// The way up to the great ones: trees, stones or figures set in pairs along the path to the door.
function provAvenue({ R, tree, house }) {
  return {
    'A villa in its garden': (x, y) => { for (const ay of [19, 28]) for (const ax of [11, 27]) tree(x + ax, y + ay, 'cypress', 3, 1); R(x + 17, y + 14, 5, 16, 'rgba(214,204,176,.5)'); },
    'The white temple': (x, y) => { for (const ay of [17, 25]) for (const ax of [8, 28]) { R(x + ax - 1, y + ay + 2, 4, 1, 'rgba(0,0,0,.2)'); house(y + ay + 2); R(x + ax, y + ay - 3, 2, 5, '#f0ece0'); R(x + ax, y + ay - 3, 1, 5, '#ffffff'); R(x + ax - 1, y + ay + 1, 4, 1, '#d8d4c6'); R(x + ax, y + ay - 5, 2, 2, '#e8b545'); house(); } R(x + 14, y + 13, 8, 16, 'rgba(240,236,224,.45)'); },
    'The barrow of kings': (x, y) => { for (const ay of [18, 26]) for (const ax of [16, 31]) { R(x + ax - 1, y + ay + 2, 4, 1, 'rgba(0,0,0,.2)'); house(y + ay + 2); R(x + ax, y + ay - 5, 2, 7, '#a8a290'); R(x + ax, y + ay - 5, 1, 7, '#cfc9b6'); house(); } },
    'The sacred grove': (x, y) => { for (const ay of [21, 28]) for (const ax of [12, 26]) { house(y + ay + 1); R(x + ax, y + ay - 6, 1, 7, '#5a4326'); R(x + ax - 1, y + ay - 8, 3, 2, '#3a2a1c'); R(x + ax, y + ay - 9, 1, 1, '#f5c04a'); house(); } },
    'The old arena': (x, y) => { for (const ax of [14, 28]) { house(y + 20); R(x + ax, y + 14, 2, 6, '#c9c2ae'); R(x + ax, y + 14, 1, 6, '#e8e2d2'); R(x + ax - 1, y + 13, 4, 1, '#d8d2c0'); house(); } },
    'The fort': (x, y) => { for (let q = 0; q < 5; q++) { R(x + 20 + (q % 2) * 7, y + 14 + q * 3, 2, 2, '#6b4f2c'); R(x + 20 + (q % 2) * 7, y + 13 + q * 3, 1, 1, '#c1c7cc'); } },
  };
}
// What a landmark is dressed with: under its picture (u: the ground it stands on, what lies about it) and over it (o).
function provDress({ R, house, lmSoft, lmDab, lmSdw }) {
  return {
    'The great oak': {
      u: (x, y) => { lmSoft(x + 18, y + 10, 21, 4, 'rgba(20,40,10,.16)', 5); lmDab(x - 2, y + 7, 36, 6, 9, ['#8a6a3a', '#b89040', '#6b4f2c'], 6); },
      o: (x, y) => {
        R(x + 10, y + 9, 3, 1, '#4a3320'); R(x + 18, y + 9, 4, 1, '#3a2818'); R(x + 14, y + 1, 1, 6, '#3a2818'); R(x + 15, y - 4, 2, 2, '#2a1c14');      // roots, the grain of the bark, a hollow
        R(x + 12, y - 5, 2, 4, '#4a3320'); R(x + 17, y - 6, 3, 2, '#4a3320'); R(x + 19, y - 8, 2, 2, '#4a3320');                                                                                   // the boughs going up into it
        R(x + 4, y + 6, 8, 1, '#a8834a'); R(x + 4, y + 7, 1, 2, '#6b4f2c'); R(x + 11, y + 7, 1, 2, '#6b4f2c');                                                                                      // a bench in its shade
      } },
    'A villa in its garden': {
      u: (x, y) => { lmSoft(x + 19, y + 13, 26, 4, 'rgba(214,204,176,.55)', 8); lmSdw(x + 38, y - 4, 5, 6);
        for (const bx of [-12, 43]) { R(x + bx, y + 1, 7, 8, '#4f7f38'); R(x + bx, y + 1, 7, 1, '#69a04a'); lmDab(x + bx, y + 2, 6, 6, 5, ['#c23b2e', '#f2e6a0', '#e8a0c0'], bx + 30); } },      // gravel before the door, and a bed of flowers at either end
      o: (x, y) => {
        R(x + 26, y - 13, 14, 7, 'rgba(60,20,10,.16)'); R(x - 2, y - 7, 42, 1, '#7a3018'); R(x, y - 5, 38, 1, 'rgba(60,40,20,.25)'); R(x + 30, y - 4, 8, 14, 'rgba(60,40,20,.10)');
        R(x + 14, y - 2, 10, 2, '#d6ccb8'); R(x + 16, y - 4, 6, 2, '#d6ccb8'); R(x + 18, y - 5, 2, 1, '#d6ccb8'); R(x + 13, y + 10, 12, 1, '#f0e8d6'); R(x + 18, y + 2, 1, 8, '#5a3a22');      // a pediment over the door, the step, the two leaves of it
        for (const wx of [4, 28]) { R(x + wx - 1, y - 2, 1, 5, '#5a8a6a'); R(x + wx + 5, y - 2, 1, 5, '#5a8a6a'); R(x + wx - 1, y + 3, 7, 1, '#d6ccb8'); }                                  // shutters
        for (const px of [10, 26]) { R(x + px, y + 8, 2, 2, '#b5522e'); R(x + px - 1, y + 5, 4, 3, '#4c7f38'); R(x + px, y + 4, 2, 1, '#69a04a'); }                                          // bay trees in pots
        R(x + 33, y - 17, 3, 5, '#d8cdb6'); R(x + 33, y - 17, 3, 1, '#8f8676'); for (let q = -10; q < 50; q += 6) R(x + q, y + 9, 1, 2, '#8f8676');                                            // a chimney, and the posts of the garden wall
      } },
    'The old arch': {
      u: (x, y) => { R(x + 3, y + 8, 18, 4, 'rgba(196,188,166,.55)'); lmSdw(x + 23, y + 2, 6, 8); lmSdw(x + 6, y + 9, 4, 3); },
      o: (x, y) => {
        R(x - 2, y - 22, 27, 1, '#f8f4ea'); R(x - 1, y - 15, 25, 1, '#b5aa94'); R(x + 4, y - 20, 15, 4, '#cfc8b4'); for (let q = 0; q < 6; q++) R(x + 5 + q * 2 + (q > 2 ? 1 : 0), y - 19 + (q % 2), 1, 2, '#8f8876');      // the cornice, and what is left of the words cut under it
        for (const px of [0, 17]) { R(x + px - 1, y + 8, 8, 2, '#c9c2ae'); R(x + px - 1, y + 8, 8, 1, '#e8e2d2'); R(x + px - 1, y - 15, 8, 1, '#f0e8d6'); R(x + px + 2, y - 9, 2, 6, '#c2baa4'); R(x + px + 2, y - 9, 1, 6, '#e8e2d2'); for (let q = -10; q < 8; q += 5) R(x + px, y + q, 6, 1, '#c2baa4'); }
        R(x + 6, y - 12, 11, 1, '#9a9280'); R(x + 6, y - 11, 1, 3, '#b5aa94'); R(x + 16, y - 11, 1, 3, '#9a9280'); R(x + 7, y - 12, 1, 1, '#d8d2c0'); R(x + 15, y - 12, 1, 1, '#d8d2c0');      // the soffit in shade, and the spring of the vault
        R(x + 21, y - 4, 2, 9, '#5f8f3a'); R(x + 22, y - 9, 1, 5, '#5f8f3a'); R(x + 20, y + 2, 1, 3, '#7aa84a'); R(x + 23, y - 13, 1, 4, '#4f7a30'); R(x + 3, y - 2, 1, 4, '#8f8876'); R(x + 2, y + 1, 1, 2, '#8f8876');      // ivy up one pier, a crack down the other
        R(x + 8, y - 26, 2, 1, '#8a6420'); R(x + 13, y - 26, 2, 1, '#8a6420'); R(x - 3, y + 9, 2, 1, '#6f9a48'); R(x + 24, y + 9, 3, 1, '#6f9a48');
      } },
    'The wine press': {
      u: (x, y) => { lmSoft(x + 14, y + 10, 22, 3, 'rgba(120,60,90,.16)', 9); for (let q = 0; q < 5; q++) { R(x - 8 + q * 9, y - 12, 1, 6, '#6b4f2c'); R(x - 10 + q * 9, y - 13, 6, 3, '#557a36'); R(x - 9 + q * 9, y - 11, 1, 1, '#6a3a7a'); R(x - 6 + q * 9, y - 12, 1, 1, '#6a3a7a'); } },      // the vines it serves, behind
      o: (x, y) => {
        R(x - 2, y - 8, 2, 18, '#6b4f2c'); R(x - 2, y - 8, 1, 18, '#8a6a3a'); R(x + 18, y - 8, 2, 11, '#5a4326'); R(x - 2, y - 9, 22, 1, '#94703f'); for (let q = 0; q < 5; q++) R(x + 8, y - 6 + q * 2, 2, 1, '#94703f');      // the frame, and the thread of the screw
        for (let q = 4; q < 16; q += 4) R(x + q, y + 3, 1, 7, '#9a8f7a'); R(x + 2, y + 9, 14, 1, '#8f8676'); R(x + 5, y + 4, 8, 1, '#9a3a5a'); R(x + 16, y + 8, 3, 1, '#7a2a4a'); R(x + 14, y + 2, 2, 8, 'rgba(0,0,0,.14)');      // the stones of the vat, the must in it, and where it runs out
        for (const bx of [20, 26]) { R(x + bx, y + 3, 5, 1, '#94703f'); R(x + bx + 4, y + 4, 1, 6, '#5e4426'); R(x + bx + 2, y + 6, 1, 1, '#2a1c14'); }
        for (const gx of [-9, -15]) { R(x + gx, y + 6, 5, 4, '#a8834a'); R(x + gx, y + 6, 5, 1, '#c9a763'); R(x + gx + 1, y + 5, 3, 1, '#5a2a4a'); R(x + gx + 2, y + 4, 1, 1, '#7a3a6a'); }      // baskets of grapes waiting
        R(x + 36, y + 5, 3, 5, '#b8703c'); R(x + 37, y + 3, 1, 2, '#b8703c'); R(x + 36, y + 5, 3, 1, '#d08a54'); lmDab(x + 2, y + 10, 18, 2, 5, ['#7a2a4a', '#5a2a4a'], 10);
      } },
    'The fallen colossus': {
      u: (x, y) => { lmSoft(x + 20, y + 10, 30, 3, 'rgba(0,0,0,.14)', 11); R(x + 42, y - 2, 14, 10, '#b5af9b'); R(x + 42, y - 2, 14, 1, '#e4dfcd'); R(x + 54, y - 1, 2, 9, '#8f8a78'); R(x + 41, y + 8, 16, 2, '#a8a290');      // the plinth it stood on
        R(x + 44, y - 8, 4, 6, '#c9c3ae'); R(x + 50, y - 6, 4, 4, '#c9c3ae'); R(x + 44, y - 8, 1, 6, '#e4dfcd'); R(x + 50, y - 6, 1, 4, '#e4dfcd'); R(x + 44, y - 9, 4, 1, '#8f8a78'); },      // and its feet, still on it
      o: (x, y) => {
        R(x, y - 4, 10, 2, '#b5af9b'); for (let q = 0; q < 5; q++) R(x + q * 2, y - 5 + (q % 2), 2, 1, '#d8d2c0');                                              // the curls of its hair
        R(x + 2, y + 1, 5, 1, '#8f8a78'); R(x + 5, y + 2, 1, 3, '#b5af9b'); R(x + 4, y + 5, 2, 1, '#8f8a78'); R(x + 3, y + 7, 4, 1, '#6d6858'); R(x + 10, y + 1, 2, 8, 'rgba(0,0,0,.14)');      // brow, nose, the line of the mouth
        R(x + 7, y - 1, 1, 5, '#6d6858'); R(x + 8, y + 3, 1, 3, '#6d6858'); R(x + 22, y + 5, 8, 1, '#a8a290'); R(x + 24, y + 4, 1, 4, '#8f8a78'); R(x + 20, y + 8, 12, 1, '#8f8a78');          // a crack through the face, and the folds of the robe
        R(x + 16, y - 2, 4, 4, '#c9c3ae'); R(x + 16, y - 2, 4, 1, '#e4dfcd'); R(x + 36, y + 7, 6, 3, '#b5af9b'); R(x + 36, y + 7, 6, 1, '#d8d2c0');
        lmDab(x, y - 2, 32, 11, 7, ['#9aa85a', '#c9b860', '#7a8a4a'], 12); R(x + 13, y + 9, 5, 1, '#6f9a48'); R(x + 30, y + 9, 5, 1, '#6f9a48'); R(x + 46, y + 9, 3, 1, '#6f9a48');
      } },
    'An old battlefield': {
      u: (x, y) => { lmSoft(x + 18, y + 6, 26, 6, 'rgba(90,70,40,.16)', 13); lmSoft(x + 20, y - 8, 12, 4, '#7fa850', 14); R(x + 12, y - 5, 16, 1, 'rgba(0,0,0,.16)'); for (let q = 0; q < 4; q++) R(x + 17 + q * 2 - (q > 1 ? 1 : 0), y - 13 + (q % 2), 3, 2, q % 2 ? '#a8a290' : '#b8b2a0'); },      // the mound where they were buried, and the cairn on it
      o: (x, y) => {
        R(x - 6, y - 12, 1, 22, '#5a4326'); R(x - 5, y - 12, 5, 4, '#8a2a20'); R(x - 5, y - 8, 3, 2, '#8a2a20'); R(x - 2, y - 9, 2, 1, '#6a1c16'); R(x - 6, y - 13, 1, 1, '#b98a34');      // a standard, what is left of it
        R(x + 38, y + 3, 6, 6, '#6b4f2c'); R(x + 39, y + 4, 4, 4, '#8f7a5a'); R(x + 40, y + 5, 2, 2, '#3a2a1c'); R(x + 41, y + 3, 1, 6, '#6b4f2c'); R(x + 38, y + 6, 6, 1, '#6b4f2c');      // a chariot wheel, sunk to the axle
        lmDab(x, y + 4, 36, 7, 8, ['#e8e2d2', '#c1c7cc', '#f1ead8'], 15); R(x + 16, y + 9, 2, 1, '#b98a34'); R(x + 8, y + 9, 3, 1, '#8f8a84'); R(x + 29, y + 4, 1, 3, '#8f8a84');
        lmDab(x - 4, y - 2, 44, 13, 12, ['#c23b2e', '#d8382a'], 16);                                                                                                                           // poppies
      } },
    'The bee garden': {
      u: (x, y) => { lmSoft(x + 15, y + 6, 24, 9, 'rgba(160,190,90,.22)', 17); lmDab(x - 24, y - 4, 58, 20, 30, ['#b9a0e0', '#f2e6a0', '#e8a0c0', '#f4f4f0', '#9a7ad0'], 18);
        for (let q = -26; q < 34; q += 4) { R(x + q, y - 5, 1, 6, '#8a6a3a'); } R(x - 26, y - 4, 60, 1, '#a8834a'); R(x - 26, y - 1, 60, 1, '#94703f'); },      // a wattle fence against the wind
      o: (x, y) => {
        for (let q = 0; q < 5; q++) { const hx = x + 1 + q * 6; R(hx + 1, y, 3, 1, '#c9a050'); R(hx + 2, y - 1, 1, 1, '#b89040'); R(hx, y + 2, 1, 5, '#e6c478'); R(hx + 4, y + 2, 1, 5, '#a88030'); R(hx, y + 4, 5, 1, '#c9a050'); }      // each skep bound in its rings of straw
        R(x, y + 7, 30, 1, '#94703f'); R(x - 22, y - 1, 9, 9, '#cdbd94'); R(x - 22, y - 1, 2, 9, '#e0d2ac'); R(x - 23, y - 5, 11, 4, '#9a7a42'); R(x - 23, y - 5, 11, 1, '#b8964e'); R(x - 19, y + 3, 3, 5, '#3a2416');      // the bee-man's hut
        for (let q = 0; q < 7; q++) { R(x - 4 + q * 6, y + 12, 4, 2, '#6f8a5a'); R(x - 3 + q * 6, y + 11, 2, 1, '#9a7ad0'); R(x - 4 + q * 6, y + 12, 1, 1, '#b9a0e0'); }                    // lavender, in a row before them
        R(x - 9, y + 5, 3, 4, '#b8703c'); R(x - 9, y + 5, 3, 1, '#d08a54');
      } },
    'The mill': {
      u: (x, y) => { for (let q = 0; q < 16; q++) { R(x - 18 + q, y + 10 - Math.round(q * 0.1), 1, 3, q % 3 ? '#5a9cc6' : '#8fc3e0'); } R(x - 18, y + 8, 16, 1, '#b5aa94'); R(x - 18, y + 12, 16, 1, '#8f8676'); lmSdw(x + 28, y - 4, 5, 7); },      // the race that brings the water to the wheel
      o: (x, y) => {
        for (let q = 9; q < 30; q += 3) R(x + q, y - 11, 1, 5, '#6f4424'); R(x + 8, y - 7, 22, 1, '#5e3a1e'); R(x + 24, y - 12, 6, 6, 'rgba(40,20,10,.18)'); R(x + 24, y - 16, 3, 5, '#b5aa94'); R(x + 24, y - 16, 3, 1, '#8f8676');      // the roof in its courses, and a chimney
        lmDab(x + 11, y - 4, 16, 13, 9, ['#c9b88c', '#e6d8b0', '#b8a67c'], 19); R(x + 24, y - 5, 4, 15, 'rgba(60,40,20,.12)'); R(x + 22, y - 3, 5, 1, '#8a6a3a'); R(x + 16, y + 1, 7, 1, '#8a6a3a');
        R(x - 2, y - 2, 12, 1, '#7a5a34'); R(x - 2, y + 9, 12, 1, '#3a2a1c'); for (const [px, py] of [[-3, 0], [9, 0], [-3, 7], [9, 7]]) R(x + px, y + py, 2, 2, '#94703f');                                                              // the paddles of the wheel
        R(x - 6, y + 10, 8, 2, '#e6f3fa'); R(x - 9, y + 12, 6, 1, '#cfe6f2');                                                                                                                                                             // white water off the tail of it
        for (const [sx, sy] of [[29, 6], [32, 7], [30, 3]]) { R(x + sx, y + sy, 4, 3, '#d8c9a0'); R(x + sx, y + sy, 4, 1, '#efe2bc'); R(x + sx + 1, y + sy - 1, 2, 1, '#b8a67c'); }                                                       // sacks of flour by the door
        R(x + 36, y + 4, 2, 6, '#b5ad9c'); R(x + 35, y + 5, 4, 4, '#b5ad9c'); R(x + 36, y + 6, 2, 2, '#6d6858'); R(x + 35, y + 5, 1, 4, '#d6cfbc');                                                                                      // a worn stone, leaned against the wall
      } },
    'A wreck on the strand': {
      u: (x, y) => { lmSoft(x + 15, y + 8, 22, 4, 'rgba(150,130,90,.3)', 20); R(x - 6, y + 10, 8, 2, '#8fc3e0'); R(x - 5, y + 10, 5, 1, '#cfe6f2'); },      // wet sand under her, and a pool the tide left
      o: (x, y) => {
        for (let q = 0; q < 3; q++) { R(x + 2, y + 3 - q * 2, 12 - q * 2, 1, q % 2 ? '#7a5a34' : '#6b4f2c'); R(x + 18 + q, y + 4 - q, 10 - q * 2, 1, '#5a4326'); }                    // what planking is still on her
        R(x - 2, y + 7, 10, 2, '#e2d2a0'); R(x + 20, y + 8, 12, 1, '#e2d2a0'); R(x - 2, y + 7, 10, 1, '#f0e2b4');                                                                    // sand drifted against the hull
        lmDab(x + 2, y - 3, 28, 9, 8, ['#5f7a4a', '#3d5a3a', '#8a9a6a'], 21); R(x + 6, y - 6, 1, 1, '#f4f4f0'); R(x + 14, y - 6, 1, 1, '#f4f4f0'); R(x + 22, y - 9, 1, 1, '#f4f4f0');      // weed on her timbers, gulls on her ribs
        R(x + 28, y - 4, 4, 1, '#a39a84'); R(x + 30, y - 3, 3, 3, '#b5ad9c');
        R(x - 8, y + 2, 1, 6, '#3a3a3a'); R(x - 10, y + 7, 5, 1, '#3a3a3a'); R(x - 10, y + 6, 1, 1, '#3a3a3a'); R(x - 6, y + 6, 1, 1, '#3a3a3a'); R(x - 9, y + 1, 3, 1, '#3a3a3a');      // her anchor, in the sand where it was let go
        for (const [ax, ay] of [[34, 6], [38, 8], [36, 3]]) { R(x + ax, y + ay, 2, 3, '#b8703c'); R(x + ax, y + ay, 2, 1, '#d08a54'); } R(x + 41, y + 6, 4, 3, '#7a5a34'); R(x + 41, y + 6, 4, 1, '#94703f');      // what she carried
      } },
    'The beacon': {
      u: (x, y) => { lmSdw(x + 14, y - 2, 6, 10); for (const [rx0, ry0, rw] of [[-4, 8, 5], [16, 9, 4], [-1, 10, 3]]) { R(x + rx0, y + ry0, rw, 2, '#8f8a80'); R(x + rx0, y + ry0, rw, 1, '#b5ad9c'); } },
      o: (x, y) => {
        for (let q = -21; q < 6; q += 4) { R(x + 5, y + q, 6, 1, '#d8d2c0'); R(x + 5 + ((q + 21) % 8 ? 2 : 4), y + q - 2, 1, 2, '#d8d2c0'); }                                         // the courses of the stone
        R(x + 4, y - 14, 9, 1, '#c25a3e'); R(x + 4, y - 4, 9, 1, '#c25a3e'); R(x + 11, y - 14, 2, 3, '#8a3622'); R(x + 11, y - 4, 2, 3, '#8a3622'); R(x + 7, y - 19, 2, 3, '#3a2a1c'); R(x + 7, y - 9, 2, 3, '#3a2a1c');
        R(x + 1, y - 28, 15, 1, '#a8834a'); for (let q = 1; q < 16; q += 2) R(x + q, y - 30, 1, 2, '#6b4f2c'); R(x + 1, y - 31, 15, 1, '#6b4f2c'); R(x + 3, y - 25, 11, 1, '#5e4426');      // the gallery round the lamp, and its rail
        R(x + 6, y, 5, 1, '#c9c2ae'); R(x + 2, y + 9, 14, 1, '#6d6860'); R(x + 5, y + 10, 8, 1, '#b5ad9c');
        R(x + 18, y + 1, 10, 9, '#e8e2d2'); R(x + 18, y + 1, 2, 9, '#f8f4ea'); R(x + 17, y - 3, 12, 4, '#b5522e'); R(x + 17, y - 3, 12, 1, '#d06a3e'); R(x + 21, y + 5, 3, 5, '#3a2416'); R(x + 25, y + 3, 2, 2, '#3a2a1c');      // the keeper's house
        for (let q = 0; q < 3; q++) R(x + 30, y + 8 - q * 2, 5 - q, 2, q % 2 ? '#7a5a34' : '#6b4f2c');                                                                                // and the wood he burns
      } },
    'The bones of a whale': {
      u: (x, y) => { for (let q = 0; q < 6; q++) { const hh = 6 + Math.round(Math.sin((q + 0.5) / 6 * Math.PI) * 6); for (let i = 0; i < hh; i += 2) R(x + 6 + q * 4 + i, y + 7 + Math.round(i * 0.4), 2, 1, 'rgba(60,40,10,.14)'); R(x + 6 + q * 4, y + 6 - hh + 2, 1, hh - 2, '#d8d0bc'); } },      // the far ribs, and the shadow of the near ones on the sand
      o: (x, y) => {
        for (let q = 0; q < 10; q++) R(x + 1 + q * 3, y + 4, 2, 1, '#ffffff'); for (const [tx2, ty2, tw] of [[30, 5, 4], [35, 6, 3], [39, 6, 2], [42, 7, 2]]) { R(x + tx2, y + ty2, tw, 2, '#e8e2d2'); R(x + tx2, y + ty2, tw, 1, '#ffffff'); }      // the knuckles of the spine, running out to the tail
        R(x - 12, y + 7, 12, 1, '#f1ead8'); R(x - 13, y + 6, 3, 1, '#f1ead8'); R(x - 11, y + 9, 10, 1, '#e0d8c4'); R(x - 3, y + 2, 2, 2, '#8f8676'); R(x - 6, y + 6, 6, 1, '#d8d0bc'); R(x + 1, y + 2, 1, 4, '#d8d0bc');      // the long jaws, and the socket of the eye
        for (let q = 0; q < 6; q++) R(x + 5 + q * 4, y + 5 - (6 + Math.round(Math.sin((q + 0.5) / 6 * Math.PI) * 6)), 1, 3, '#ffffff');
        R(x + 12, y + 8, 6, 1, '#e2d2a0'); R(x + 24, y + 8, 5, 1, '#e2d2a0'); R(x + 20, y + 9, 2, 1, '#c23b2e'); R(x + 8, y - 8, 2, 1, '#f4f4f0'); R(x + 9, y - 7, 1, 1, '#e3b04a');      // sand blown over it, a crab, a gull
      } },
    "The fishers' huts": {
      u: (x, y) => { lmSoft(x + 18, y + 10, 26, 3, 'rgba(120,100,60,.2)', 22); R(x - 14, y + 8, 12, 3, '#5e4426'); R(x - 14, y + 8, 12, 1, '#8a6a3a'); R(x - 15, y + 9, 1, 1, '#5e4426'); R(x - 2, y + 9, 1, 1, '#5e4426'); R(x - 12, y + 6, 8, 1, '#c9b890'); R(x - 13, y + 11, 12, 1, 'rgba(0,0,0,.2)'); },      // a second boat, hauled out, her oars laid across
      o: (x, y) => {
        for (const hx of [0, 13]) { for (let q = 0; q < 12; q += 2) R(x + hx - 1 + q, y - 2 + (q % 4 ? 0 : 1), 1, 3, '#7a5e30'); R(x + hx - 1, y + 1, 12, 1, '#6b5028'); R(x + hx + 7, y + 2, 3, 8, 'rgba(60,40,20,.14)'); R(x + hx + 1, y + 4, 2, 2, '#3a2a1c'); R(x + hx, y + 2, 1, 8, '#e6d8b0'); }      // thatch, and the shade down one side of each
        R(x + 27, y + 7, 10, 1, '#94703f'); R(x + 29, y + 5, 2, 1, '#d8d2c0'); R(x + 33, y + 5, 3, 1, '#8a6a3a'); R(x + 31, y - 3, 3, 2, '#c9c0aa');
        for (const px of [42, 52]) R(x + px, y - 2, 1, 12, '#6b4f2c'); R(x + 42, y - 1, 11, 1, '#8a6a3a'); R(x + 42, y + 3, 11, 1, '#8a6a3a'); for (let q = 0; q < 5; q++) { R(x + 43 + q * 2, y, 1, 2, q % 2 ? '#c1c7cc' : '#e8e2d2'); R(x + 44 + q * 2 - (q > 3 ? 2 : 0), y + 4, 1, 2, '#c1c7cc'); }      // fish, split and hung to dry
        for (const [bx, by] of [[9, 8], [24, 9], [38, 8]]) { R(x + bx, y + by, 3, 2, '#a8834a'); R(x + bx, y + by, 3, 1, '#c9a763'); } lmDab(x + 24, y + 10, 14, 2, 5, ['#c9a21e', '#c23b2e'], 23);      // baskets, and the floats of a net
      } },
    'The charcoal burners': {
      u: (x, y) => { lmSoft(x + 10, y + 7, 20, 6, 'rgba(30,26,22,.3)', 24); for (const [lx, ly] of [[-12, 3], [-12, 7]]) { R(x + lx, y + ly, 10, 3, '#7a5a34'); R(x + lx, y + ly, 10, 1, '#94703f'); for (let q = 0; q < 10; q += 3) R(x + lx + q, y + ly + 1, 2, 2, '#c9a763'); } },      // black ground, and the cordwood stacked ready
      o: (x, y) => {
        lmDab(x + 3, y, 14, 9, 9, ['#4a443a', '#2a2620', '#5a6a3a'], 25); R(x + 2, y + 2, 2, 8, '#4a443a'); R(x + 15, y + 3, 3, 7, '#241f1a'); R(x + 7, y - 3, 6, 1, '#5a5348');      // the turf it is clamped under
        for (const [vx, vy] of [[5, 7], [10, 8], [14, 6], [8, 3]]) { R(x + vx, y + vy, 1, 1, '#e2702a'); } R(x + 9, y - 3, 2, 1, '#8a8478');                                    // the vents, with the fire showing in them
        R(x + 21, y - 4, 8, 1, '#7a6a52'); R(x + 23, y + 5, 3, 5, '#2a1c14'); R(x + 27, y + 4, 1, 6, '#5e4426');
        for (const [sx, sy] of [[30, 6], [33, 7], [31, 3]]) { R(x + sx, y + sy, 3, 3, '#2a2620'); R(x + sx, y + sy, 3, 1, '#4a443a'); }                                          // sacks of what they make
        R(x - 4, y - 4, 4, 3, '#8a6a3a'); R(x - 4, y - 4, 4, 1, '#c9a763'); R(x - 2, y - 8, 1, 4, '#6b4f2c'); R(x - 3, y - 9, 3, 1, '#8f8a84'); R(x + 36, y + 2, 1, 8, '#6b4f2c'); R(x + 35, y + 1, 3, 1, '#8f8a84');      // an axe in a stump, a rake
      } },
    "The hunters' lodge": {
      u: (x, y) => { lmSoft(x + 12, y + 10, 22, 3, 'rgba(150,126,82,.4)', 26); lmSdw(x + 24, y - 4, 4, 6); },
      o: (x, y) => {
        for (const cx of [2, 21]) for (let q = -1; q < 10; q += 3) { R(x + cx - 1, y + q, 2, 2, '#94703f'); R(x + cx - 1, y + q, 2, 1, '#b8904f'); }                              // the ends of the logs at each corner
        for (let q = 1; q < 24; q += 3) R(x + q, y - 7, 1, 5, '#4a3c2e'); R(x, y - 3, 24, 1, '#3a2e22'); R(x + 16, y - 8, 8, 6, 'rgba(20,10,0,.16)'); R(x + 18, y - 12, 3, 1, '#b5aea4');
        R(x + 16, y + 1, 4, 4, '#2a1c14'); R(x + 17, y + 1, 1, 4, '#8a6a3a'); R(x + 15, y + 5, 6, 1, '#94703f'); R(x + 9, y + 2, 1, 8, '#4a3320'); R(x + 6, y - 3, 2, 1, '#e8e2d2'); R(x + 15, y - 3, 2, 1, '#e8e2d2');      // a window, and the spread of the antlers
        R(x - 10, y - 2, 1, 12, '#6b4f2c'); R(x - 3, y - 2, 1, 12, '#6b4f2c'); R(x - 10, y - 2, 8, 1, '#6b4f2c'); R(x - 8, y, 4, 7, '#b8905a'); R(x - 8, y, 4, 1, '#d0a870'); R(x - 7, y + 2, 2, 3, '#a07848');                 // a hide stretched on a frame
        R(x + 30, y - 6, 1, 16, '#6b4f2c'); R(x + 30, y - 6, 8, 1, '#6b4f2c'); R(x + 33, y - 5, 2, 5, '#8a6a4a'); R(x + 36, y - 5, 2, 4, '#b8a890'); R(x + 33, y, 2, 1, '#5e4426');                                         // game hung up out of reach
        R(x + 4, y + 9, 3, 2, '#7a6a52'); R(x + 3, y + 8, 2, 2, '#7a6a52'); R(x + 6, y + 10, 1, 1, '#3a2a1c');                                                                                                         // a dog asleep by the door
      } },
    'A burnt village': {
      u: (x, y) => { lmSoft(x + 18, y + 6, 28, 7, 'rgba(40,34,28,.22)', 27); lmDab(x - 4, y, 46, 12, 12, ['#8a8478', '#b5aea4', '#5a544c'], 28); },      // ash, lying where it fell
      o: (x, y) => {
        for (const [bx, by, l, d] of [[2, 2, 8, 1], [16, 0, 9, -1], [30, 3, 6, 1], [20, 5, 7, 1]]) for (let q = 0; q < l; q++) R(x + bx + q, y + by + Math.round(q * 0.5) * d + (d < 0 ? 4 : 0), 1, 2, '#1c1612');      // roof timbers, come down across the rooms
        R(x + 20, y - 9, 3, 12, '#6a645c'); R(x + 20, y - 9, 1, 12, '#8a8478'); R(x + 19, y - 10, 5, 1, '#5a544c'); R(x + 21, y + 1, 2, 2, '#120c0a');                                                              // one hearth and its chimney, still standing
        for (const [hx, hw] of [[0, 9], [13, 11], [28, 8]]) { R(x + hx, y + 9, hw, 1, '#4a443a'); R(x + hx + 1, y + 4, 1, 3, '#4a443a'); }
        R(x + 40, y + 3, 6, 5, '#8f8a80'); R(x + 40, y + 3, 6, 1, '#b5aea4'); R(x + 41, y + 4, 4, 3, '#1c2a30'); R(x + 39, y - 3, 1, 7, '#2a241e'); R(x + 46, y - 3, 1, 7, '#2a241e'); R(x + 39, y - 3, 8, 1, '#2a241e');      // the well
        R(x - 8, y - 8, 2, 18, '#1c1612'); R(x - 11, y - 6, 3, 1, '#1c1612'); R(x - 6, y - 10, 4, 1, '#1c1612'); R(x - 10, y - 2, 2, 1, '#1c1612');                                                                  // a tree that burned with it
        for (const [gx, gy] of [[5, 10], [18, 11], [33, 10], [-4, 9], [26, 11]]) { R(x + gx, y + gy, 1, 2, '#6f9a48'); R(x + gx + 1, y + gy, 1, 1, '#8ab04a'); }                                                    // and green coming up through it
      } },
    'The lime kiln': {
      u: (x, y) => { lmSoft(x + 12, y + 9, 24, 4, 'rgba(240,236,224,.4)', 29); for (let i = 0; i < 10; i++) R(x - 10 + i, y + 9 - i, 12 - i, 1, i % 2 ? '#a89a78' : '#b8a888'); R(x - 10, y + 10, 12, 1, 'rgba(0,0,0,.2)'); },      // lime dust on everything, and the ramp they charge it from
      o: (x, y) => {
        for (let q = -2; q < 10; q += 3) { R(x + 4, y + q, 14, 1, '#a39a84'); R(x + 6 + ((q + 2) % 6 ? 3 : 7), y + q - 2, 1, 2, '#a39a84'); } R(x + 15, y - 4, 3, 14, 'rgba(40,30,20,.16)'); R(x + 2, y + 1, 16, 1, '#5a5a5a'); R(x + 2, y - 4, 16, 1, '#d8cdb6');      // its courses, and an iron band round its belly
        R(x + 6, y + 2, 8, 1, '#8f8676'); R(x + 6, y + 3, 1, 7, '#8f8676'); R(x + 13, y + 3, 1, 7, '#8f8676'); R(x + 5, y - 12, 10, 1, '#6d6658'); R(x + 7, y - 11, 6, 1, '#2a1c14');                                                                            // the arch of the draw-hole, and the black of its throat
        for (const [cx, cy, cw] of [[-12, 4, 4], [-8, 6, 3], [-13, 7, 5]]) { R(x + cx, y + cy, cw, 3, '#d8d4c6'); R(x + cx, y + cy, cw, 1, '#f0ece0'); }                                                                                                    // stone waiting to be burned
        R(x + 20, y + 4, 4, 1, '#ffffff'); R(x + 26, y + 8, 5, 2, '#f0ece0'); R(x + 28, y + 5, 3, 4, '#8a6a3a'); R(x + 28, y + 5, 3, 1, '#a8834a'); R(x + 31, y + 6, 4, 1, '#6b4f2c'); R(x + 28, y + 9, 2, 2, '#3a2a1c');                                    // and a barrow for what comes out
      } },
    'The unfinished columns': {
      u: (x, y) => { lmSoft(x + 16, y + 9, 26, 3, 'rgba(232,226,208,.4)', 30); R(x - 10, y - 8, 22, 7, '#cfc5a8'); R(x - 10, y - 8, 22, 1, '#f1ead6'); R(x - 10, y - 2, 22, 1, '#9c9278'); R(x - 6, y - 6, 14, 3, '#e2d9c0'); R(x - 6, y - 6, 14, 1, '#ffffff'); for (let q = -4; q < 8; q += 4) R(x + q, y - 6, 1, 3, '#b9ae90'); lmSdw(x + 34, y - 2, 4, 8); },      // the bed of rock, with one still lying in it uncut
      o: (x, y) => {
        for (const [cx, cy, l] of [[0, 4, 22], [6, 8, 26], [14, 0, 18]]) { R(x + cx, y + cy + 1, l, 1, '#d8d4c6'); R(x + cx, y + cy + 2, l, 1, '#b8b2a0'); R(x + cx - 1, y + cy, 1, 3, '#c4bfae'); R(x + cx, y + cy + 3, l, 1, 'rgba(60,54,40,.25)'); }      // each drum round, with the light along the top of it
        R(x + 31, y - 9, 1, 18, '#d8d4c6'); R(x + 33, y - 10, 1, 20, '#b8b2a0'); R(x + 29, y - 13, 6, 3, '#e8e4d8'); R(x + 29, y - 13, 6, 1, '#ffffff'); R(x + 34, y - 13, 1, 3, '#b8b2a0'); R(x + 29, y + 8, 6, 2, '#d8d4c6'); R(x + 29, y + 8, 6, 1, '#f8f6ee');      // the one they stood up: its flutes, and the block left rough for the capital
        for (const lx of [8, 16, 24]) { R(x + lx, y + 11, 3, 1, '#6b4f2c'); R(x + lx, y + 11, 1, 1, '#94703f'); }                                                                                                                                               // the rollers it was moving on
        R(x + 38, y + 5, 5, 4, '#e8e4d8'); R(x + 38, y + 5, 5, 1, '#ffffff'); R(x + 42, y + 6, 1, 3, '#b8b2a0'); R(x + 37, y + 3, 1, 3, '#5a5a5a'); R(x + 36, y + 2, 3, 1, '#8f8a84'); lmDab(x - 4, y + 9, 40, 3, 8, ['#f8f6ee', '#c4bfae'], 31);                      // a mallet left on a block, and chips
      } },
    'The watchtower': {
      u: (x, y) => { lmSdw(x + 16, y - 6, 6, 14); for (let q = -8; q < 30; q += 4) if (q < 2 || q > 16) { R(x + q, y + 8, 3, 3, '#8f8a80'); R(x + q, y + 8, 3, 1, '#b5aea4'); } },      // a ring of wall round its foot
      o: (x, y) => {
        for (let q = -14; q < 10; q += 5) { R(x + 6 + ((q + 14) % 10 ? 2 : 5), y + q - 2, 1, 2, '#85817a'); R(x + 6 + ((q + 14) % 10 ? 6 : 1), y + q + 1, 1, 2, '#85817a'); } R(x + 12, y - 18, 2, 28, 'rgba(0,0,0,.10)');
        R(x + 3, y - 18, 14, 1, '#77736a'); R(x + 3, y - 19, 14, 1, '#bdb8ac'); R(x + 7, y - 21, 2, 2, '#77736a'); R(x + 12, y - 21, 1, 3, '#77736a');                                                            // the string course under the battlements
        R(x + 9, y - 3, 2, 3, '#2a241e'); R(x + 6, y - 12, 1, 3, '#2a241e'); R(x + 8, y + 2, 4, 1, '#bdb8ac'); R(x + 7, y + 3, 1, 7, '#85817a'); R(x + 12, y + 3, 1, 7, '#5a564e');                                  // more slits, and the frame of the door
        R(x + 14, y - 23, 3, 2, '#3a3a3a'); R(x + 15, y - 21, 1, 3, '#3a3a3a'); R(x + 14, y - 24, 3, 1, '#e2702a');                                                                                                  // the iron basket they light at night
        R(x + 18, y + 1, 10, 8, '#7a5a34'); R(x + 17, y - 2, 12, 3, '#5a4a3a'); R(x + 17, y - 2, 12, 1, '#7a6a52'); R(x + 20, y + 3, 6, 6, '#2a1c14'); R(x + 21, y + 5, 3, 2, '#8a6a4a'); R(x + 23, y + 4, 2, 2, '#8a6a4a');      // a lean-to for the horse
        R(x - 6, y + 2, 1, 7, '#5a4326'); R(x - 5, y + 2, 4, 1, '#5a4326'); R(x - 4, y + 3, 2, 3, '#c1c7cc');
      } },
    'The hot spring': {
      u: (x, y) => { lmSoft(x + 14, y + 7, 24, 6, 'rgba(236,232,220,.5)', 32); },
      o: (x, y) => {
        R(x, y + 2, 2, 8, '#fbfaf4'); R(x + 20, y + 4, 2, 6, '#d8d4c8'); lmDab(x, y, 22, 3, 6, ['#e0b070', '#c9d8a0', '#e8c890'], 33); R(x + 3, y + 8, 16, 1, '#4aa49c'); R(x + 8, y + 4, 5, 1, '#c8f0ea');      // the crust of it, stained by what is in the water
        for (const [px, py, pw] of [[22, 6, 7], [27, 9, 8], [33, 11, 6]]) { R(x + px - 1, y + py, pw + 2, 3, '#f2efe6'); R(x + px, y + py, pw, 2, '#7fd0c8'); R(x + px, y + py, pw - 2, 1, '#a8e4dc'); R(x + px - 1, y + py + 3, pw + 2, 1, '#d8d4c8'); }      // it runs off down the slope from basin to basin
        for (const [sx, sy] of [[-5, 7], [-2, 10], [24, 2]]) { R(x + sx, y + sy, 4, 3, '#a2aab4'); R(x + sx, y + sy, 4, 1, '#c8ced6'); }
        R(x - 8, y + 2, 1, 6, '#6b4f2c'); R(x - 8, y + 2, 5, 1, '#6b4f2c'); R(x - 7, y + 3, 3, 3, '#f1ead8'); R(x - 3, y + 2, 1, 6, '#6b4f2c');                                                                  // somebody's linen, on a rail
      } },
    'The eagle rock': {
      u: (x, y) => { lmSdw(x + 14, y - 2, 6, 12); for (let q = 0; q < 16; q++) { const w = 1 + Math.round(q * 0.3); R(x + 20 - w, y - 6 + q, w, 1, '#a2aab4'); R(x + 20, y - 6 + q, w + 1, 1, '#646c78'); } },      // a lesser crag beside the great one
      o: (x, y) => {
        for (let q = 4; q < 28; q += 5) { const w = 2 + Math.round(q * 0.22); R(x + 8 - w, y - 20 + q, Math.max(1, w - 2), 1, '#c8ced6'); R(x + 9, y - 19 + q, Math.max(1, w - 1), 1, '#4a515c'); }      // ledges in the light, and the cracks between them
        R(x + 7, y - 20, 1, 7, '#e8e2d2'); R(x + 6, y - 15, 1, 3, '#e8e2d2'); R(x + 4, y - 22, 9, 1, '#5e4426'); R(x + 3, y - 23, 2, 1, '#8a6a3a'); R(x + 12, y - 23, 2, 1, '#8a6a3a');                            // the white below the nest, and the sticks of it
        R(x + 2, y - 4, 4, 3, '#2d5236'); R(x + 3, y - 6, 2, 2, '#3a6442'); R(x + 4, y - 1, 1, 2, '#4a3320'); R(x + 13, y + 2, 3, 2, '#2d5236'); R(x + 14, y, 1, 2, '#3a6442');                                // a pine or two, holding on
        lmDab(x - 4, y + 7, 30, 4, 9, ['#a2aab4', '#7d8692', '#c8ced6'], 34); R(x + 1, y + 9, 3, 1, '#efe8d8'); R(x + 3, y + 8, 1, 1, '#efe8d8');                                                                  // scree, and what the eagles dropped
      } },
    'The ring of stones': {
      u: (x, y) => { lmSoft(x + 16, y + 3, 12, 5, 'rgba(160,150,100,.25)', 35); for (let an = 0; an < Math.PI * 2; an += 0.5) R(Math.round(x + 16 + Math.cos(an) * 9), Math.round(y + 4 + Math.sin(an) * 4), 1, 1, an % 1 ? '#f4f4f0' : '#c9a21e'); R(x + 36, y + 8, 9, 3, '#a8a290'); R(x + 36, y + 8, 9, 1, '#c9c3ae'); R(x + 36, y + 11, 10, 1, 'rgba(0,0,0,.2)'); },      // the ground trodden inside it, a ring of pale caps in the grass, and one stone long fallen
      o: (x, y) => {
        const cx = x + 16, cy = y + 3;
        for (let q = 0; q < 9; q++) { const an = q / 9 * Math.PI * 2 + 0.3, sx = Math.round(cx + Math.cos(an) * 15), sy = Math.round(cy + Math.sin(an) * 7), hh = 6 + (q * 3) % 4; R(sx + 1, sy - hh + 1, 1, hh, '#8a8474'); if (q % 2) R(sx - 1, sy - hh, 2, 1, '#8aa04a'); if (q % 3 === 0) R(sx, sy - hh + 3, 1, 2, '#6d6858'); for (let i = 0; i < 4; i++) R(sx + 2 + i, sy + 1 + Math.round(i * 0.4), 2, 1, 'rgba(0,0,0,.10)'); }
        R(cx + 11, cy - 14, 8, 1, '#c9c3ae'); R(cx + 11, cy - 11, 8, 1, '#6d6858'); R(cx - 4, cy + 2, 8, 1, '#6d6858'); R(cx - 2, cy - 1, 2, 1, '#c23b2e'); R(cx + 1, cy - 1, 2, 1, '#f2e6a0'); R(cx - 1, cy - 2, 1, 1, '#6f9a48');      // the lintel, and what was left on the altar this morning
      } },
    "The giant's table": {
      u: (x, y) => { lmSdw(x + 24, y - 8, 6, 10); for (let an = 0; an < Math.PI * 2; an += 0.45) { const sx = Math.round(x + 12 + Math.cos(an) * 22), sy = Math.round(y + 7 + Math.sin(an) * 5); R(sx, sy, 3, 2, an % 0.9 < 0.45 ? '#9a9484' : '#857f70'); R(sx, sy, 3, 1, '#bdb8a8'); } },      // the kerb of the cairn that once covered it
      o: (x, y) => {
        R(x + 7, y - 5, 9, 15, 'rgba(0,0,0,.3)'); R(x + 6, y - 6, 1, 16, '#6d6858'); R(x + 16, y - 5, 1, 15, '#a8a290'); R(x + 20, y - 5, 1, 15, '#5f5a4c');      // the dark of the chamber between the uprights
        R(x - 2, y - 7, 28, 1, '#8a8474'); R(x + 22, y - 11, 4, 6, 'rgba(0,0,0,.14)'); lmDab(x - 1, y - 11, 26, 4, 8, ['#c9a23a', '#8aa04a', '#d8d2c0', '#e0b050'], 36); R(x + 4, y - 12, 4, 1, '#6f9a48'); R(x + 19, y - 12, 3, 1, '#86b058');      // lichen, gold and grey, on the capstone
        R(x + 10, y - 9, 1, 1, '#6d6858'); R(x + 14, y - 8, 1, 1, '#6d6858'); R(x + 3, y + 2, 2, 1, '#bdb8a8'); R(x + 17, y + 4, 2, 1, '#6d6858'); lmDab(x - 8, y + 6, 40, 6, 12, ['#b070c0', '#9a5aa8', '#c890d0'], 37);                          // cups cut in it, and heather all round
      } },
    'The needle': {
      u: (x, y) => { for (let i = 0; i < 20; i++) R(x + 8 + i * 2, y + 9 + Math.round(i * 0.35), 3, 1, 'rgba(0,0,0,.10)'); R(x - 2, y + 7, 15, 4, '#8f8876'); R(x - 2, y + 7, 15, 1, '#b5af9b'); R(x, y + 5, 11, 2, '#a8a290'); R(x, y + 5, 11, 1, '#cfc9b6'); R(x + 9, y + 5, 2, 6, '#6d6858'); },      // its long shadow, and the steps it stands on
      o: (x, y) => {
        R(x + 5, y - 25, 1, 1, '#e8b545'); R(x + 4, y - 24, 3, 1, '#c9a23a'); R(x + 5, y - 21, 1, 30, '#b8b2a0'); R(x + 6, y - 21, 1, 26, '#8f8876');
        for (let q = 0; q < 5; q++) R(x + 4, y - 20 + q * 5, 1, 2, '#857f70'); lmDab(x + 3, y - 10, 4, 14, 4, ['#8aa04a', '#c9a23a'], 38);                              // more of what is cut on it, and lichen low down
        R(x + 2, y - 3, 7, 1, '#c23b2e'); R(x + 8, y - 2, 1, 4, '#c23b2e'); R(x + 2, y - 7, 7, 1, '#f1ead8'); R(x + 2, y - 6, 1, 3, '#f1ead8');                            // ribbons tied round it by those who came asking
        R(x - 1, y + 9, 3, 2, '#b8703c'); R(x - 1, y + 9, 3, 1, '#d08a54'); R(x + 10, y + 9, 2, 1, '#c23b2e'); R(x + 4, y + 10, 2, 1, '#f2e6a0'); R(x + 7, y + 10, 1, 1, '#e8a0c0');
      } },
    'The drowned temple': {
      u: (x, y) => { lmSoft(x + 15, y + 8, 26, 6, '#2e4842', 39); lmSoft(x + 15, y + 8, 20, 4, '#28403a', 40); },
      o: (x, y) => {
        for (const [px, hh] of [[1, 16], [9, 11], [18, 18], [26, 8]]) { for (let q = 0; q < Math.min(5, hh >> 1); q++) R(x + px + (q % 2), y + 7 + q, 3, 1, 'rgba(216,210,192,.28)'); R(x + px + 1, y + 7 - hh, 1, hh - 1, '#c2baa4'); R(x + px - 1, y + 6 - hh, 6, 1, '#a8a290'); R(x + px, y + 2, 4, 1, '#7a8a5a'); }      // each column again in the water, the flutes down it, and the green line where the water stands
        R(x + 16, y - 12, 14, 1, '#a8a290'); R(x + 20, y - 14, 1, 2, '#a8a290'); R(x + 25, y - 14, 1, 2, '#a8a290'); R(x + 9, y - 6, 4, 1, '#e8e2d2');
        R(x + 2, y + 10, 26, 1, '#587a78'); R(x + 5, y + 12, 20, 1, '#48686a'); R(x + 13, y + 7, 5, 2, '#b5aa94'); R(x + 13, y + 7, 5, 1, '#d8d2c0'); R(x + 32, y + 4, 6, 3, '#c9c2ae'); R(x + 32, y + 4, 6, 1, '#e8e2d2'); R(x + 33, y + 7, 5, 1, '#587a78');      // its steps, under water, and what has fallen
        for (const [rx0, ry0] of [[-4, 3], [-2, 5], [30, 8], [36, 9], [34, 1]]) { R(x + rx0, y + ry0 - 4, 1, 5, '#8a9a4a'); R(x + rx0 + 1, y + ry0 - 3, 1, 4, '#6a7a3a'); R(x + rx0, y + ry0 - 5, 1, 1, '#5a4326'); }                                              // reeds
        R(x + 6, y + 11, 3, 1, '#5f8f4a'); R(x + 21, y + 9, 3, 1, '#5f8f4a'); R(x + 22, y + 9, 1, 1, '#f4d0d8'); R(x + 34, y - 4, 1, 4, '#f4f4f0'); R(x + 35, y - 5, 2, 1, '#f4f4f0'); R(x + 34, y, 1, 3, '#3a3a3a');                                                // lilies, and a heron fishing off the fallen stone
      } },
    'The causeway': {
      u: (x, y) => { lmSoft(x + 16, y + 9, 24, 4, '#2e4842', 41); for (let q = 0; q < 9; q++) R(x + q * 4, y + 8 + Math.round(Math.sin(q * 0.9) * 2), 3, 1, 'rgba(0,0,0,.25)'); },
      o: (x, y) => {
        for (let q = 0; q < 9; q += 2) { const px = x + q * 4, py = y + 4 + Math.round(Math.sin(q * 0.9) * 2); R(px + 1, py - 5, 1, 5, '#4a4038'); R(px + 1, py - 6, 1, 1, '#7a6a52'); } for (let q = 0; q < 34; q += 2) R(x + 1 + q, y - 2 + Math.round(Math.sin(q * 0.22) * 2) + (q % 8 < 4 ? 1 : 0), 2, 1, '#8a7a5a');      // posts, and the rope from one to the next
        for (let q = 0; q < 9; q++) { const px = x + q * 4, py = y + 4 + Math.round(Math.sin(q * 0.9) * 2); R(px + 1, py + 1, 1, 1, '#7a6a4a'); R(px, py + 2, 3, 1, '#7a6a4a'); }
        R(x + 6, y + 12, 10, 2, '#3a322a'); R(x + 6, y + 12, 10, 1, '#5a4a3a'); R(x + 5, y + 12, 1, 1, '#3a322a'); R(x + 16, y + 11, 1, 2, '#3a322a'); R(x + 9, y + 10, 1, 2, '#8a7a5a');                                                                                // a punt tied under it
        for (const [rx0, ry0] of [[-6, 6], [-4, 9], [38, 8], [40, 5], [22, 13]]) { R(x + rx0, y + ry0 - 4, 1, 5, '#8a9a4a'); R(x + rx0 + 1, y + ry0 - 3, 1, 4, '#6a7a3a'); R(x + rx0, y + ry0 - 5, 1, 1, '#5a4326'); }
        R(x + 33, y - 8, 3, 1, '#4a4038'); R(x - 4, y - 5, 3, 2, '#7a2a20');
      } },
    'The bog oak': {
      u: (x, y) => { lmSoft(x + 14, y + 9, 20, 4, '#2e4842', 42); lmDab(x - 2, y + 7, 32, 5, 9, ['#5a7a3a', '#4a6a34', '#7a8a4a'], 43); },      // black water standing round its foot, and the green on it
      o: (x, y) => {
        for (const [rx0, rl, d] of [[9, 6, -1], [18, 7, 1], [12, 4, -1]]) for (let q = 0; q < rl; q++) R(x + rx0 + d * q, y + 9 + Math.round(q * 0.3), 1, 1, '#3a322a');                                                      // its roots, going out into the wet
        R(x + 14, y - 14, 1, 22, '#241e18'); R(x + 13, y - 2, 1, 4, '#57493c'); R(x + 15, y + 2, 1, 4, '#57493c');
        for (const [mx, my, ml] of [[6, -15, 4], [22, -18, 5], [8, -7, 3], [21, -11, 4], [10, -20, 3], [19, -22, 3]]) { R(x + mx, y + my, 1, ml, '#7a8a6a'); R(x + mx + 1, y + my, 1, ml - 1, '#5f6f52'); }            // grey moss hanging from every bough
        R(x + 4, y - 17, 1, 3, '#7a2a20'); R(x + 24, y - 20, 1, 3, '#d8d2c0'); R(x + 17, y - 12, 1, 3, '#c9a21e'); R(x + 11, y + 6, 2, 2, '#efe8d8'); R(x + 12, y + 7, 1, 1, '#2a1c14');                              // rags tied on it, and a skull set in the roots
      } },
    'The huts on stilts': {
      u: (x, y) => { lmSoft(x + 18, y + 9, 26, 5, '#2e4842', 44); for (const [hx, hy] of [[0, 0], [14, -3], [26, 1]]) for (let q = 0; q < 3; q++) R(x + hx + 1 + (q % 2), y + hy + 11 + q, 7, 1, 'rgba(138,122,90,.22)'); },      // the water under them, and the huts again in it
      o: (x, y) => {
        for (const [hx, hy] of [[0, 0], [14, -3], [26, 1]]) { for (let q = 0; q < 11; q += 2) R(x + hx - 1 + q, y + hy - 6 + (q % 4 ? 0 : 1), 1, 2, '#544628'); R(x + hx + 6, y + hy - 3, 3, 6, 'rgba(40,30,10,.16)'); R(x + hx, y + hy - 3, 1, 6, '#a39270'); R(x + hx + 4, y + hy + 4, 1, 7, '#3a322a'); R(x + hx - 1, y + hy + 4, 11, 1, '#8a7a5a'); }
        for (let q = 0; q < 6; q++) R(x + 10, y + 4 + q, 3, 1, q % 2 ? '#6b5a44' : '#8a7a5a'); R(x + 9, y + 4, 1, 7, '#4a4038'); R(x + 13, y + 4, 1, 7, '#4a4038');                                                // a ladder down to the water
        R(x + 9, y, 6, 1, '#8a7a5a'); R(x + 23, y + 1, 4, 1, '#8a7a5a'); for (let q = 0; q < 4; q++) R(x + 10 + q * 4 - (q > 1 ? 2 : 0), y - 1 + (q % 2), 1, 3, q % 2 ? '#c1c7cc' : '#e8e2d2');                    // a rail along the walk, and fish hung from it
        R(x + 38, y + 5, 4, 5, '#8a7a52'); R(x + 38, y + 5, 4, 1, '#a89a70'); R(x + 39, y + 7, 2, 1, '#544628'); R(x + 4, y + 10, 8, 1, '#8a7a5a'); R(x + 7, y + 7, 1, 3, '#a39270');                              // a trap of withies, and the pole of the canoe
        for (const [rx0, ry0] of [[-6, 8], [-3, 11], [40, 12], [44, 9]]) { R(x + rx0, y + ry0 - 4, 1, 5, '#8a9a4a'); R(x + rx0 + 1, y + ry0 - 3, 1, 4, '#6a7a3a'); }
      } },
    'The wolf stone': {
      u: (x, y) => { lmSdw(x + 14, y + 2, 5, 8); for (let an = 0; an < Math.PI * 2; an += 0.6) { const sx = Math.round(x + 9 + Math.cos(an) * 14), sy = Math.round(y + 8 + Math.sin(an) * 4); R(sx, sy, 2, 2, '#8a8a86'); R(sx, sy, 2, 1, '#a8a8a2'); } },      // small stones set round it by somebody
      o: (x, y) => {
        R(x + 5, y - 9, 8, 1, '#a8a8a2'); R(x + 11, y - 6, 2, 16, 'rgba(0,0,0,.14)'); R(x + 12, y - 13, 1, 4, '#66665f'); R(x + 5, y - 12, 1, 3, '#a8a8a2');
        R(x + 6, y - 1, 7, 1, '#66665f'); R(x + 7, y + 2, 1, 1, '#efe8d8'); R(x + 9, y + 2, 1, 1, '#efe8d8'); R(x + 11, y + 2, 1, 1, '#efe8d8'); R(x + 8, y - 2, 3, 1, '#4a4a46'); R(x + 9, y - 1, 1, 2, '#2a241e');      // the muzzle, and the teeth
        for (const [cx, cy] of [[4, 4], [5, 6], [4, 8]]) R(x + cx, y + cy, 3, 1, '#66665f'); for (let q = 0; q < 3; q++) R(x + 12 + (q % 2), y + 4 + q * 2, 2, 1, '#a8a8a2');                                                // old marks cut down its flanks
        lmDab(x + 3, y - 10, 11, 18, 6, ['#6f8a5a', '#8aa06a', '#5a7248'], 45); R(x + 1, y + 9, 4, 1, '#efe8d8'); R(x + 16, y + 9, 3, 1, '#efe8d8'); R(x + 18, y + 8, 1, 1, '#efe8d8'); R(x + 20, y + 6, 2, 3, '#7a2a20');      // moss, bones, and a rag on a stick
      } },
    "The shepherds' fold": {
      u: (x, y) => { R(x + 1, y - 2, 24, 10, 'rgba(150,126,82,.4)'); lmDab(x + 2, y - 1, 22, 8, 8, ['#8a6a3a', '#c9a763', '#6b4f2c'], 46); },      // the ground inside, trodden bare
      o: (x, y) => {
        for (let q = 0; q < 26; q += 2) { R(x + q, y + 7 + (q % 4 ? 1 : 0), 2, 1, '#d6ccb8'); R(x + q, y + 10, 2, 1, '#7d7566'); R(x + q, y - 5 + (q % 4 ? 0 : 1), 2, 1, '#d6ccb8'); } for (let q = -4; q < 10; q += 2) R(x - 2, y + q, 1, 2, '#d6ccb8');      // the wall, stone on stone, with the light along its top
        R(x + 25, y + 1, 1, 5, '#6b4f2c'); R(x + 25, y + 2, 2, 1, '#8a6a3a'); R(x + 25, y + 4, 2, 1, '#8a6a3a');                                                                                                                                          // a hurdle across the gap
        R(x + 2, y - 3, 6, 2, '#d9c070'); R(x + 2, y - 3, 6, 1, '#e6d088'); R(x + 3, y - 1, 1, 2, '#6b4f2c'); R(x + 6, y - 1, 1, 2, '#6b4f2c'); R(x + 18, y + 6, 5, 2, '#6b4f2c'); R(x + 19, y + 6, 3, 1, '#6fa8c8');                                      // a rack of hay, and the trough
        for (let q = 27; q < 35; q += 2) R(x + q, y - 8, 1, 2, '#7a5e30'); R(x + 27, y - 6, 8, 1, '#6b5028'); R(x + 32, y - 5, 2, 7, 'rgba(60,40,20,.14)'); R(x + 28, y - 6, 1, 8, '#e0d2ac');
        R(x + 36, y + 6, 4, 2, '#3a322c'); R(x + 39, y + 5, 2, 2, '#3a322c'); R(x + 40, y + 4, 1, 1, '#3a322c'); R(x + 36, y + 8, 1, 1, '#2a1c14'); R(x + 38, y + 8, 1, 1, '#2a1c14'); R(x + 35, y - 4, 1, 12, '#8a6a3a'); R(x + 35, y - 5, 2, 1, '#8a6a3a');      // the dog, and a crook leaned by the door
      } },
    'The gallows': {
      u: (x, y) => { lmSoft(x + 9, y + 9, 16, 3, 'rgba(110,90,60,.4)', 47); lmSdw(x + 6, y + 6, 14, 5); },
      o: (x, y) => {
        R(x - 2, y + 5, 16, 5, '#6b4f2c'); R(x - 2, y + 5, 16, 1, '#94703f'); for (let q = 0; q < 16; q += 4) R(x - 2 + q, y + 6, 1, 4, '#4a3620'); R(x - 2, y + 9, 16, 1, '#3a2a1c'); R(x + 14, y + 7, 3, 3, '#5a4326'); R(x + 17, y + 9, 3, 1, '#5a4326');      // the scaffold under it, and the steps up
        R(x + 4, y - 18, 1, 23, '#7a5a34'); R(x + 4, y - 19, 15, 1, '#7a5a34'); R(x + 18, y - 18, 1, 3, '#5a4326'); for (let q = 0; q < 4; q++) R(x + 3 - q, y + 1 + q, 1, 2, '#5a4326');                                                                    // a second brace, on the other side
        R(x + 15, y - 9, 3, 1, '#8a7a5a'); R(x + 15, y - 7, 3, 1, '#8a7a5a'); R(x + 14, y - 9, 1, 4, '#8a7a5a'); R(x + 18, y - 9, 1, 4, '#8a7a5a');                                                                                                          // the cage
        R(x + 22, y - 4, 1, 14, '#5a4326'); R(x + 20, y - 4, 6, 4, '#d8c9a0'); R(x + 21, y - 3, 4, 1, '#8a6a3a'); R(x + 21, y - 1, 3, 1, '#8a6a3a');                                                                                                        // a board, with what he did written on it
        R(x + 8, y + 10, 2, 1, '#efe8d8'); R(x + 11, y + 11, 3, 1, '#efe8d8'); R(x - 4, y + 10, 2, 2, '#efe8d8'); R(x - 4, y + 11, 1, 1, '#2a1c14');
      } },
    'The broken aqueduct': {
      u: (x, y) => { lmSdw(x + 28, y - 8, 5, 10); lmDab(x + 26, y + 5, 22, 6, 12, ['#c9c2ae', '#b5ad9c', '#e4dfcd'], 48); },
      o: (x, y) => {
        for (const [px, top] of [[0, -16], [12, -16], [24, -16], [36, -4]]) { for (let q = top + 4; q < 9; q += 4) R(x + px, y + q, 4, 1, '#b5ad9c'); R(x + px - 1, y + 9, 6, 1, '#b5ad9c'); if (top < -10) R(x + px - 1, y - 13, 6, 1, '#e4dfcd'); }      // the courses of each pier, its footing and its impost
        for (const ax of [4, 16]) { R(x + ax, y - 16, 8, 1, '#8f8676'); R(x + ax + 1, y - 15, 6, 1, '#b5ad9c'); R(x + ax + 2, y - 14, 4, 1, '#9a9280'); }                                                                                              // the arches, in shade underneath
        R(x + 1, y - 19, 27, 1, '#6fa8c8'); R(x + 3, y - 19, 3, 1, '#9ccbe8'); R(x + 14, y - 19, 4, 1, '#9ccbe8'); R(x, y - 21, 28, 1, '#f8f4ea'); R(x + 28, y - 20, 2, 1, '#6fa8c8');                                                                   // water still running in what is left of the channel
        for (const [bx, by, bw] of [[31, 3, 5], [35, 6, 6], [42, 5, 4], [45, 8, 5], [30, 8, 3]]) { R(x + bx, y + by, bw, 3, '#c9c2ae'); R(x + bx, y + by, bw, 1, '#e4dfcd'); R(x + bx + bw - 1, y + by + 1, 1, 2, '#a39a84'); }                           // where the rest of it lies
        R(x + 25, y - 12, 2, 9, '#5f8f3a'); R(x + 26, y - 16, 1, 4, '#5f8f3a'); R(x + 37, y - 6, 2, 3, '#7aa84a'); R(x + 1, y - 2, 1, 6, '#5f8f3a'); R(x + 28, y + 9, 6, 2, '#5a9cc6'); R(x + 29, y + 9, 3, 1, '#b4d6ea');                              // ivy, and the pool the leak has made
      } },
    'The salt pans': {
      u: (x, y) => { lmSoft(x + 22, y + 3, 30, 11, 'rgba(184,162,106,.5)', 49); R(x - 12, y - 1, 12, 2, '#6fa8c8'); R(x - 12, y - 1, 12, 1, '#b4d6ea'); R(x - 12, y - 2, 12, 1, '#a08a52'); R(x - 12, y + 1, 12, 1, '#a08a52'); },      // the channel that lets the sea in
      o: (x, y) => {
        for (let q = 1; q < 4; q++) { R(x + q * 11 - 1, y - 2, 1, 3, '#6b4f2c'); R(x + q * 11 - 1, y + 6, 1, 3, '#6b4f2c'); } R(x, y + 2, 43, 1, '#a08a52'); R(x - 1, y - 6, 44, 1, '#cdb87e'); R(x - 1, y + 10, 44, 1, '#94804a');      // the banks between the pans, and the sluices in them
        lmDab(x, y - 5, 43, 15, 14, ['#ffffff', '#f8f8f4', '#dfeaea'], 50); for (let q = 0; q < 4; q++) R(x + q * 11 + 1, y - 4 + (q % 2) * 8, 3, 1, 'rgba(255,255,255,.5)');                                                              // salt coming out white along the edges
        R(x - 8, y - 8, 7, 7, '#6b4f2c'); R(x - 7, y - 7, 5, 5, '#3a6a80'); R(x - 5, y - 8, 1, 7, '#8a6a3a'); R(x - 8, y - 5, 7, 1, '#8a6a3a'); R(x - 9, y - 1, 9, 1, '#5e4426');                                                           // the wheel that lifts the water
        R(x + 46, y - 4, 2, 3, '#e0d2ac'); R(x + 45, y - 11, 11, 1, '#d0c070'); R(x + 53, y - 8, 2, 7, 'rgba(60,40,20,.14)'); for (const [sx, sy] of [[57, -3], [60, -2], [58, -6]]) { R(x + sx, y + sy, 4, 3, '#d8c9a0'); R(x + sx, y + sy, 4, 1, '#efe2bc'); }      // sacks of it by the store
        R(x + 30, y + 11, 1, 5, '#8a6a3a'); R(x + 28, y + 11, 5, 1, '#8a6a3a'); R(x + 12, y + 11, 6, 1, '#8a6a3a'); R(x + 12, y + 12, 1, 2, '#6b4f2c');                                                                                      // a rake, and a board to scrape with
      } },
    'The sacred grove': {
      u: (x, y) => { lmSoft(x + 19, y + 6, 14, 5, 'rgba(196,188,166,.4)', 51); for (const [sx, sy] of [[17, 11], [20, 13], [17, 15], [21, 17]]) { R(x + sx, y + sy, 4, 2, '#b8b0a0'); R(x + sx, y + sy, 4, 1, '#d8d2c0'); } },      // the way in, stone by stone
      o: (x, y) => {
        R(x + 14, y + 4, 11, 1, '#8f8676'); R(x + 15, y + 5, 2, 3, '#a39a84'); R(x + 21, y + 5, 2, 3, '#a39a84'); R(x + 13, y + 9, 13, 1, '#8f8676'); for (let q = 0; q < 6; q++) R(x + 14 + q * 2, y + 2 + (q % 2), 1, 1, q % 2 ? '#c23b2e' : '#5f8f3a');      // the altar carved, and a garland laid along it
        R(x + 19, y - 8, 3, 9, '#d8d2c0'); R(x + 19, y - 8, 1, 9, '#f0e8d6'); R(x + 21, y - 8, 1, 9, '#a39a84'); R(x + 18, y - 11, 5, 3, '#d8d2c0'); R(x + 18, y - 11, 5, 1, '#f0e8d6'); R(x + 19, y - 10, 1, 1, '#6d6858'); R(x + 21, y - 10, 1, 1, '#6d6858'); R(x + 18, y - 12, 5, 1, '#5f8f3a');      // the god of the place, on his post, crowned with leaves
        for (const [bx, by] of [[11, 8], [27, 8]]) { R(x + bx, y + by, 3, 2, '#b8703c'); R(x + bx, y + by, 3, 1, '#d08a54'); R(x + bx + 1, y + by - 1, 1, 1, '#f1ead8'); }                                                                                    // bowls of milk
        lmDab(x + 2, y + 4, 36, 8, 8, ['#f4f4f0', '#c9a21e', '#b9a0e0'], 52); R(x + 6, y + 9, 2, 1, '#f4f4f0'); R(x + 7, y + 8, 1, 1, '#f4f4f0'); R(x + 31, y + 10, 2, 1, '#f4f4f0'); R(x + 5, y + 10, 1, 1, '#b5522e'); R(x + 33, y + 10, 1, 1, '#b5522e');      // flowers, and two white doves
      } },
    'The white temple': {
      u: (x, y) => { lmSoft(x + 18, y + 10, 30, 4, 'rgba(240,236,224,.5)', 53); lmSdw(x + 34, y - 10, 6, 12); },
      o: (x, y) => {
        R(x + 30, y - 12, 2, 16, 'rgba(60,54,40,.14)'); R(x + 8, y - 10, 20, 2, 'rgba(60,54,40,.22)'); R(x + 16, y - 6, 5, 1, '#b98a34'); R(x + 18, y - 5, 1, 9, '#5a3a22'); R(x + 17, y - 2, 1, 1, '#e8b545'); R(x + 19, y - 2, 1, 1, '#e8b545');      // the porch in shade behind its columns, and the bronze doors
        for (let q = 0; q < 6; q++) { const cxq = x + 4 + q * 5 + (q > 2 ? 1 : 0); R(cxq - 1, y + 3, 5, 1, '#e0dccf'); R(cxq + 1, y - 11, 1, 14, '#e0dccf'); }                                                                                    // each column on its base, with its flutes
        R(x + 12, y - 21, 12, 2, '#e8e4d8'); R(x + 16, y - 22, 4, 1, '#e8e4d8'); R(x + 14, y - 20, 2, 1, '#c4bfae'); R(x + 18, y - 21, 1, 2, '#c4bfae'); R(x + 21, y - 20, 2, 1, '#c4bfae'); R(x + 2, y - 14, 32, 1, '#c4bfae');                      // figures in the gable
        for (const sx of [-4, 37]) { R(x + sx, y + 4, 4, 6, '#e0dccf'); R(x + sx, y + 4, 4, 1, '#ffffff'); R(x + sx + 1, y - 3, 2, 7, '#f0ece0'); R(x + sx + 1, y - 5, 2, 2, '#f8f6ee'); R(x + sx + 3, y - 2, 1, 4, '#c4bfae'); }                    // a figure on a plinth to either side of the steps
        for (let q = 0; q < 3; q++) R(x + 14 + q, y + 4 + q * 2, 8 - q * 2, 1, '#c4bfae'); R(x + 14, y + 13, 8, 1, 'rgba(60,54,40,.25)'); R(x + 16, y + 9, 4, 1, '#7a2a20');
      } },
    'The barrow of kings': {
      u: (x, y) => { lmSoft(x + 24, y + 9, 34, 5, 'rgba(40,60,20,.22)', 54); lmSoft(x + 24, y + 13, 12, 3, 'rgba(196,188,166,.45)', 55); },      // the ditch round it, and the forecourt worn pale
      o: (x, y) => {
        for (let dy = -15; dy <= -2; dy++) { const w = Math.round(25 * Math.sqrt(1 - (dy * dy) / 232)); if (dy % 3 === 0) R(x + 24 - w + 3, y + 9 + dy, Math.max(1, w * 2 - 8), 1, 'rgba(40,70,20,.14)'); } lmDab(x + 4, y - 4, 40, 11, 10, ['#8ea864', '#5f7f3f', '#f4f4f0', '#f2e6a0', '#a2be74'], 56);      // the mound in its bands, with daisies on it
        R(x + 23, y - 12, 3, 7, '#a8a290'); R(x + 23, y - 12, 1, 7, '#cfc9b6'); R(x + 25, y - 11, 1, 6, '#6d6858');                                                                                                                                         // one stone set up on the crown of it
        R(x + 19, y, 1, 1, '#6d6858'); R(x + 19, y + 3, 1, 1, '#6d6858'); R(x + 29, y + 1, 1, 1, '#5f5a4c'); R(x + 29, y + 4, 1, 1, '#5f5a4c'); R(x + 20, y - 5, 2, 1, '#6d6858'); R(x + 24, y - 5, 2, 1, '#6d6858'); R(x + 28, y - 5, 2, 1, '#6d6858'); R(x + 16, y - 3, 17, 1, '#8f8876');      // what is cut on the door-stones and the lintel
        R(x + 22, y - 2, 5, 11, 'rgba(0,0,0,.35)'); R(x + 9, y - 5, 1, 14, '#8f8876'); R(x + 40, y - 3, 1, 12, '#6d6858');
        for (const [sx, sy] of [[20, 11], [25, 12], [22, 14], [27, 15]]) { R(x + sx, y + sy, 4, 2, '#b8b2a0'); R(x + sx, y + sy, 4, 1, '#d8d2c0'); } R(x + 17, y + 9, 2, 2, '#b8703c'); R(x + 30, y + 9, 2, 2, '#b8703c');                                    // flags laid up to the door, and jars left there
      } },
    'The fort': {
      u: (x, y) => { lmSoft(x + 24, y - 1, 34, 16, 'rgba(70,60,30,.22)', 57); lmSoft(x + 24, y - 1, 30, 14, 'rgba(110,96,60,.2)', 58); },      // the ditch dug round it
      o: (x, y) => {
        for (const [tx2, ty2] of [[-4, -22], [44, -22], [-4, 2], [44, 2]]) { R(x + tx2, y + ty2, 8, 9, '#7a5a34'); R(x + tx2, y + ty2, 8, 1, '#94703f'); R(x + tx2 + 6, y + ty2 + 1, 2, 8, '#5a4326'); for (let q = 0; q < 8; q += 2) R(x + tx2 + q, y + ty2 - 2, 1, 2, '#6b4f2c'); R(x + tx2 + 2, y + ty2 + 3, 3, 3, '#2a1c14'); }      // a tower at every corner
        for (let r0 = 0; r0 < 2; r0++) for (let q = 0; q < 4; q++) { const tx3 = x + 5 + q * 10, ty3 = y - 8 + r0 * 8; R(tx3 + 4, ty3 + 1, 3, 3, 'rgba(40,30,10,.18)'); R(tx3, ty3 + 4, 7, 1, 'rgba(0,0,0,.18)'); }                                                                                          // each tent with a dark side
        R(x + 22, y - 2, 4, 2, '#3a342c'); R(x + 23, y - 3, 2, 1, '#e2702a'); R(x + 20, y - 1, 1, 1, '#8f8a84'); R(x + 27, y - 1, 1, 1, '#8f8a84'); for (const sx of [8, 12, 36, 40]) { R(x + sx, y + 3, 2, 3, sx % 8 ? '#a8261c' : '#c9a21e'); R(x + sx, y + 3, 2, 1, '#e8e2d2'); }                          // the cook-fire, and shields stacked by the gate
        R(x + 17, y - 5, 15, 1, '#94703f'); R(x + 21, y + 1, 7, 9, '#5a4326'); R(x + 24, y + 1, 1, 9, '#3a2a1c'); for (let q = 2; q < 9; q += 3) R(x + 21, y + q, 7, 1, '#3a2a1c');                                                                                                                           // the gate itself, shut
        for (const [hx, c] of [[52, '#8a6a4a'], [59, '#6f5a48'], [55, '#b8a890']]) { const hy = hx === 55 ? 9 : 5; R(x + hx, y + hy + 4, 6, 1, 'rgba(0,0,0,.2)'); R(x + hx, y + hy, 5, 3, c); R(x + hx + 4, y + hy - 2, 2, 3, c); R(x + hx + 1, y + hy + 3, 1, 1, '#3a2a1c'); R(x + hx + 3, y + hy + 3, 1, 1, '#3a2a1c'); } R(x + 51, y + 3, 14, 1, '#6b4f2c');      // horses on a picket line outside
      } },
    'The old arena': {
      u: (x, y) => { lmSoft(x + 22, y + 2, 30, 13, 'rgba(120,110,70,.2)', 59); },
      o: (x, y) => {
        const cx = x + 22, cy = y;
        for (const [rr, ry, c] of [[19, 8.6, '#b5ad9c'], [17, 7.6, '#c9c2ae'], [16, 7, '#a39a84']]) for (let an = Math.PI * 1.08; an < Math.PI * 1.92; an += 0.07) { if (wildHash(Math.floor(an * 5), 3, 1342) < 0.28) continue; R(Math.round(cx + Math.cos(an) * rr), Math.round(cy + Math.sin(an) * ry), 2, 1, c); }      // the tiers of seats, where they still stand
        for (let an = 0.25; an < Math.PI - 0.2; an += 0.35) { if (wildHash(Math.floor(an * 5), 3, 1342) < 0.28) continue; R(Math.round(cx + Math.cos(an) * 22), Math.round(cy + Math.sin(an) * 10) - 1, 1, 2, '#3a342c'); }                                                                                     // the arches of the outer wall, each a dark mouth
        house(cy + 13); R(cx - 3, cy + 9, 7, 4, '#c9c2ae'); R(cx - 3, cy + 9, 7, 1, '#f0e8d6'); R(cx - 1, cy + 10, 3, 3, '#2a241e'); R(cx - 4, cy + 8, 9, 1, '#d8d2c0'); house();                                                                                                                                                       // the gate the men came in by
        lmDab(cx - 13, cy - 5, 26, 10, 10, ['#c8bc8c', '#98905c', '#6f9a48'], 60); R(cx - 6, cy - 1, 1, 4, '#8a6a3a'); R(cx - 7, cy - 1, 3, 1, '#8a6a3a'); R(cx + 3, cy + 2, 5, 2, '#f1ead8'); R(cx + 7, cy + 1, 2, 2, '#f1ead8'); R(cx + 3, cy + 4, 1, 1, '#2a1c14'); R(cx + 6, cy + 4, 1, 1, '#2a1c14');      // a post still in the sand, and a sheep grazing where men died
        for (const [bx, by] of [[-8, 11], [44, 6], [47, 9], [-6, -6]]) { R(x + bx, y + by, 4, 3, '#c9c2ae'); R(x + bx, y + by, 4, 1, '#e8e2d2'); } R(x + 12, y - 12, 3, 1, '#6f9a48'); R(x + 36, y - 9, 2, 3, '#5f8f3a');
      } },
    'The ferry': {
      u: (x, y) => { lmSoft(x + 8, y + 10, 16, 3, 'rgba(150,126,82,.4)', 61); lmSdw(x + 14, y, 4, 6); for (let q = 0; q < 9; q++) R(x + 23 + q * 2, y + 11, 2, 1, 'rgba(0,20,40,.25)'); },
      o: (x, y) => {
        for (let q = 0; q < 16; q += 3) R(x - 1 + q, y - 7, 1, 5, '#6f4424'); R(x - 1, y - 3, 16, 1, '#5e3a1e'); R(x + 10, y - 2, 4, 12, 'rgba(60,40,20,.12)'); R(x, y - 2, 1, 12, '#efe2bc'); R(x + 9, y - 1, 5, 1, '#8a6a3a'); R(x + 4, y + 3, 6, 1, '#8a6a3a'); R(x + 11, y - 12, 3, 5, '#b5aa94'); R(x + 11, y - 12, 3, 1, '#8f8676');      // the roof, the shade, a chimney
        R(x + 22, y + 5, 18, 1, '#c9a763'); for (const px of [22, 30, 39]) { R(x + px, y + 2, 1, 4, '#5a4326'); R(x + px, y + 1, 1, 1, '#8a6a3a'); } R(x + 22, y + 3, 18, 1, '#8a7a5a'); R(x + 39, y - 2, 1, 4, '#5a4326'); R(x + 38, y - 4, 3, 2, '#f5c04a');      // a rail along the jetty, and a lamp at the end of it
        for (const [bx, by] of [[24, 3], [27, 4]]) { R(x + bx, y + by, 3, 3, '#7a5a34'); R(x + bx, y + by, 3, 1, '#94703f'); R(x + bx, y + by + 1, 3, 1, '#3a2a1c'); } R(x - 6, y + 6, 6, 1, '#a8834a'); R(x - 6, y + 7, 1, 3, '#6b4f2c'); R(x - 1, y + 7, 1, 3, '#6b4f2c');      // casks waiting to cross, and a bench for those who are
        for (const [rx0, ry0] of [[16, 12], [20, 13], [14, 14]]) { R(x + rx0, y + ry0 - 4, 1, 5, '#8a9a4a'); R(x + rx0 + 1, y + ry0 - 3, 1, 4, '#6a7a3a'); R(x + rx0, y + ry0 - 5, 1, 1, '#5a4326'); } R(x + 17, y - 9, 3, 1, '#5a4326');
      } },
  };
}
// The ones that were still slight for what they are, made greater: more of the same thing behind and about the first of
// it (u, painted under everything else of the landmark; o, over everything).
function provGreater({ R, house, lmSoft, lmDab, lmRock }) {
  return {
    'The eagle rock': {
      u: (x, y) => { R(x - 14, y + 10, 46, 2, 'rgba(0,0,0,.2)'); house(y + 11); lmRock(x + 16, y - 16, y + 11, 3, 0.42, '#a2aab4', '#646c78', '#8a929c', 70); lmRock(x - 5, y - 6, y + 11, 2, 0.5, '#a2aab4', '#646c78', '#8a929c', 73); lmRock(x + 8, y - 12, y + 11, 6, 0.4, '#98a0aa', '#5a626e', '#8a929c', 76); house(); },      // the whole outcrop the pinnacle stands on
      o: (x, y) => { for (const [gx, gy, gw] of [[-8, 0, 4], [18, -9, 5], [10, 5, 4], [22, 3, 3]]) { R(x + gx, y + gy, gw, 1, '#7c9462'); R(x + gx + 1, y + gy - 1, gw - 2, 1, '#96ae78'); } R(x + 19, y - 15, 4, 1, '#f4f6fa'); R(x - 6, y - 5, 3, 1, '#f4f6fa'); R(x - 10, y + 9, 6, 2, '#7d8692'); R(x - 10, y + 9, 6, 1, '#a2aab4'); R(x + 26, y + 8, 5, 3, '#7d8692'); R(x + 26, y + 8, 5, 1, '#a2aab4'); },      // turf on its ledges, a little snow, and what has fallen from it
    },
    'The ring of stones': {
      u: (x, y) => { const cx = x + 16, cy = y + 3; lmSoft(cx, cy + 1, 26, 12, 'rgba(90,120,60,.18)', 79);
        for (let q = 0; q < 14; q++) { const an = q / 14 * Math.PI * 2 + 0.1; if (Math.sin(an) >= 0.15) continue; const sx = Math.round(cx + Math.cos(an) * 24), sy = Math.round(cy + Math.sin(an) * 11), hh = 10 + (q * 5) % 4; R(sx - 2, sy + 1, 6, 1, 'rgba(0,0,0,.25)'); house(sy + 1); R(sx - 2, sy - hh, 4, hh + 1, '#a8a290'); R(sx - 2, sy - hh, 1, hh + 1, '#c9c3ae'); R(sx + 1, sy - hh + 1, 1, hh, '#8a8474'); if (q % 3 === 0) R(sx - 2, sy - hh, 3, 1, '#8aa04a'); house(); }
        const a1 = 10 / 14 * Math.PI * 2 + 0.1, a2 = 11 / 14 * Math.PI * 2 + 0.1; house(Math.round(cy + Math.sin(a1) * 11) + 1); R(Math.round(cx + Math.cos(a1) * 24) - 3, Math.round(cy + Math.sin(a1) * 11) - 15, Math.round(Math.cos(a2) * 24 - Math.cos(a1) * 24) + 6, 3, '#b8b2a0'); R(Math.round(cx + Math.cos(a1) * 24) - 3, Math.round(cy + Math.sin(a1) * 11) - 15, Math.round(Math.cos(a2) * 24 - Math.cos(a1) * 24) + 6, 1, '#d8d2c0'); house(); },      // an outer ring of greater stones, the far half of it, and one lintel still up
      o: (x, y) => { const cx = x + 16, cy = y + 3; for (let q = 0; q < 14; q++) { const an = q / 14 * Math.PI * 2 + 0.1; if (Math.sin(an) < 0.15) continue; if (q === 2) continue; const sx = Math.round(cx + Math.cos(an) * 24), sy = Math.round(cy + Math.sin(an) * 11), hh = 9 + (q * 5) % 4; for (let i = 0; i < 5; i++) R(sx + 2 + i, sy + 1 + Math.round(i * 0.4), 3, 1, 'rgba(0,0,0,.10)'); house(sy + 1); R(sx - 2, sy - hh, 4, hh + 1, '#b0aa98'); R(sx - 2, sy - hh, 1, hh + 1, '#d0cab6'); R(sx + 1, sy - hh + 1, 1, hh, '#8a8474'); R(sx - 1, sy - hh + 3, 1, 2, '#8f8876'); if (q % 2) R(sx - 2, sy - hh, 2, 1, '#8aa04a'); house(); } },      // and the near half, in front of everything
    },
    'The barrow of kings': {
      u: (x, y) => { R(x - 12, y + 9, 72, 3, 'rgba(0,0,0,.18)'); for (let dy = -24; dy <= 0; dy++) { const w = Math.round(34 * Math.sqrt(1 - (dy * dy) / 590)); R(x + 24 - w, y + 9 + dy, w * 2, 1, dy % 4 === 0 ? '#648a40' : '#6c9246'); if (dy < -6) R(x + 24 - w + 2, y + 9 + dy, Math.round(w * 0.8), 1, '#86ac58'); R(x + 24 + w - Math.max(1, Math.round(w * 0.3)), y + 9 + dy, Math.max(1, Math.round(w * 0.3)), 1, '#4f7434'); } lmDab(x - 4, y - 12, 56, 18, 16, ['#98bc68', '#4f7434', '#f4f4f0', '#f2e6a0'], 82); },      // the whole hill of it, of which the chamber is only the door
      o: (x, y) => { for (let q = -2; q < 15; q++) if (q < 0 || q > 12) { R(x + q * 4, y + 8, 3, 2, q % 2 ? '#a8a290' : '#b8b2a0'); R(x + q * 4, y + 8, 3, 1, '#cfc9b6'); } R(x + 22, y - 18, 5, 8, '#a8a290'); R(x + 22, y - 18, 1, 8, '#cfc9b6'); R(x + 26, y - 17, 1, 7, '#6d6858'); R(x + 23, y - 19, 3, 1, '#8aa04a'); },
    },
    'The wolf stone': {
      u: (x, y) => { R(x + 14, y - 3, 9, 13, '#8a8a86'); R(x + 14, y - 3, 9, 1, '#a8a8a2'); R(x + 21, y - 1, 2, 11, '#66665f'); R(x + 23, y + 2, 4, 8, '#7a7a76'); R(x + 23, y + 2, 4, 1, '#a8a8a2'); R(x + 26, y + 4, 1, 6, '#66665f'); R(x + 27, y + 6, 4, 2, '#7a7a76'); R(x + 30, y + 4, 1, 3, '#7a7a76'); R(x, y + 10, 32, 2, 'rgba(0,0,0,.2)'); },      // the body of the beast behind its head: back, haunch and tail
      o: (x, y) => { R(x - 1, y - 2, 4, 5, '#8a8a86'); R(x - 1, y - 2, 4, 1, '#a8a8a2'); R(x - 2, y, 1, 2, '#2a241e'); R(x - 1, y + 3, 4, 1, '#66665f'); R(x, y + 2, 1, 1, '#efe8d8'); R(x + 2, y + 2, 1, 1, '#efe8d8'); R(x + 8, y + 4, 1, 6, '#66665f'); R(x + 4, y + 9, 4, 1, '#a8a8a2'); R(x + 9, y + 9, 4, 1, '#a8a8a2'); for (let q = 0; q < 4; q++) R(x + 16 + q * 2, y - 2 + (q % 2), 1, 2, '#66665f'); },      // the muzzle thrust out, the forelegs, and hackles cut along the back
    },
    'The old arena': {
      u: (x, y) => { const cx = x + 22, cy = y; for (let an = Math.PI * 1.02; an < Math.PI * 1.98; an += 0.05) { if (wildHash(Math.floor(an * 3), 6, 1346) < 0.42) continue; const ex = Math.round(cx + Math.cos(an) * 24), ey = Math.round(cy + Math.sin(an) * 11), hh = 11 + Math.floor(wildHash(Math.floor(an * 7), 7, 1347) * 5); house(ey + 1); R(ex - 1, ey - hh, 3, hh + 1, '#cfc8b4'); R(ex - 1, ey - hh, 1, hh + 1, '#ece6d4'); R(ex - 1, ey - hh, 3, 1, '#f0e8d6'); if (Math.floor(an * 20) % 3 === 0) { R(ex, ey - hh + 2, 1, 3, '#3a342c'); R(ex, ey - hh + 7, 1, 3, '#3a342c'); } house(); } R(x - 6, y + 11, 58, 2, 'rgba(0,0,0,.16)'); },      // the outer wall, two storeys of arches where it has not come down
      o: (x, y) => { const cx = x + 22, cy = y; for (const [bx, by, bw] of [[-10, 6, 5], [-13, 9, 4], [48, 2, 5], [51, 6, 4], [20, -16, 4]]) { R(x + bx, y + by, bw, 3, '#cfc8b4'); R(x + bx, y + by, bw, 1, '#ece6d4'); R(x + bx + bw - 1, y + by + 1, 1, 2, '#a39a84'); } R(cx - 9, cy - 3, 18, 1, 'rgba(120,100,60,.25)'); R(cx - 12, cy + 1, 24, 1, 'rgba(120,100,60,.2)'); R(x + 8, y - 13, 1, 5, '#5f8f3a'); R(x + 34, y - 15, 2, 4, '#5f8f3a'); },
    },
    'An old battlefield': {
      u: (x, y) => { for (let dy = -9; dy <= 0; dy++) { const w = Math.round(17 * Math.sqrt(1 - (dy * dy) / 86)); R(x + 20 - w, y - 4 + dy, w * 2, 1, dy % 3 === 0 ? '#6a9a44' : '#74a44c'); if (dy < -3) R(x + 20 - w + 2, y - 4 + dy, Math.round(w * 0.8), 1, '#8aba5c'); R(x + 20 + w - Math.max(1, Math.round(w * 0.3)), y - 4 + dy, Math.max(1, Math.round(w * 0.3)), 1, '#557f38'); } R(x + 3, y - 4, 36, 1, 'rgba(0,0,0,.2)'); },      // the mound they were all put under
      o: (x, y) => { for (let q = 0; q < 5; q++) R(x + 16 + q * 2 - (q > 2 ? 1 : 0), y - 15 + (q % 2), 3, 3, q % 2 ? '#a8a290' : '#b8b2a0'); R(x + 19, y - 22, 2, 8, '#a8a290'); R(x + 19, y - 22, 1, 8, '#cfc9b6'); R(x + 17, y - 20, 6, 1, '#a8a290'); lmDab(x + 6, y - 11, 28, 6, 8, ['#c23b2e', '#f4f4f0', '#8aba5c'], 85); R(x - 12, y + 6, 8, 3, '#6b4f2c'); R(x - 12, y + 6, 8, 1, '#8a6a3a'); R(x - 9, y + 4, 2, 2, '#b98a34'); R(x + 44, y - 2, 1, 10, '#6b4f2c'); R(x + 44, y - 3, 1, 2, '#c1c7cc'); },      // a cairn and a marker on it, a broken shield wall, one spear still upright
    },
    "The giant's table": {
      u: (x, y) => { R(x + 1, y - 17, 22, 5, '#8a8474'); R(x + 1, y - 17, 22, 1, '#b8b2a0'); R(x + 20, y - 16, 3, 4, '#6d6858'); R(x + 4, y - 12, 3, 6, '#857f70'); R(x + 17, y - 12, 3, 6, '#77716a'); R(x - 6, y + 10, 38, 2, 'rgba(0,0,0,.18)'); },      // a second chamber behind the first, its capstone still on
      o: (x, y) => { for (const [ux, uy, uh] of [[-5, 1, 9], [24, 2, 8], [-1, 5, 5], [21, 6, 4]]) { R(x + ux, y + uy, 4, uh, '#9a9484'); R(x + ux, y + uy, 1, uh, '#bdb8a8'); R(x + ux + 3, y + uy + 1, 1, uh - 1, '#6d6858'); R(x + ux, y + uy, 4, 1, '#cfc9b6'); } R(x + 8, y + 9, 7, 1, '#b8b2a0'); R(x + 8, y + 10, 7, 1, '#8a8474'); },      // the uprights of the passage that led in to it, and its threshold
    },
    'The causeway': {
      u: (x, y) => { lmSoft(x + 16, y + 9, 40, 5, '#2e4842', 88); for (const q of [-5, -4, -3, -2, -1, 9, 10, 11, 12, 13]) { const px = x + q * 4, py = y + 4 + Math.round(Math.sin(q * 0.9) * 2); R(px, py + 4, 3, 1, 'rgba(0,0,0,.25)'); R(px, py, 3, 3, q % 3 ? '#9a8866' : '#a89878'); R(px, py, 3, 1, '#c4b490'); R(px + 1, py + 3, 1, 4, '#4a4038'); if (q % 2) { R(px + 1, py - 5, 1, 5, '#4a4038'); } } R(x - 26, y + 4, 6, 6, '#6a8a52'); R(x - 26, y + 4, 6, 1, '#84a468'); R(x + 56, y + 3, 6, 6, '#6a8a52'); R(x + 56, y + 3, 6, 1, '#84a468'); },      // it runs on, bank to bank
    },
  };
}

// ---------- the country, painted once ----------
// In the order of WILD_REGIONS. Grass, hay, the floor of the wood, the open hill,
// the earth of the roads and the bare stone above the turf.
const PROV_SOIL = [
  ['#b5b458', '#c3cb67', '#526a35', '#b9a55c', '#c98956', '#ac9076'],      // Salt Shore
  ['#618e56', '#8bb760', '#35533a', '#838c5b', '#c08051', '#77736b'],      // Greywood
  ['#a1a251', '#b6bc62', '#596c36', '#b49d67', '#d9b28a', '#bba38a'],      // Quarry Hills
  ['#568456', '#77ac62', '#375840', '#6d8054', '#ae8051', '#76695a'],      // Blackmere
  ['#779060', '#92aa6a', '#406245', '#81866d', '#c9a27e', '#797b84'],      // High Fells
  ['#94ae42', '#b3c94e', '#406632', '#ab994f', '#d49555', '#9e8968'],      // Home Fields
  ['#7b9246', '#9db956', '#495e39', '#948555', '#c59860', '#756561'],      // Barrow Downs
  ['#7ba83f', '#a7ca49', '#346338', '#92a047', '#de9b57', '#a38d6a'],      // Long Meadows
];
// The road takes its dust from either side. Mix it in the same measure as
// the turf, even where a tile and its neighbours belong to different regions.
function provGroundMix(regT, regW) {
  const rgb = PROV_SOIL.map(row => row.map(c => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }));
  const mixed = PROV_SOIL[0].map(() => []);
  return (q, i) => {
    const own = regT[i];
    if (regW[own][i] >= 0.999) return PROV_SOIL[own][q];
    if (mixed[q][i]) return mixed[q][i];
    let r = 0, g = 0, b = 0;
    for (let n = 0; n < regW.length; n++) {
      const w = regW[n][i]; if (!w) continue;
      const p = rgb[n][q]; r += p[0] * w; g += p[1] * w; b += p[2] * w;
    }
    return (mixed[q][i] = '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1));
  };
}
// One bough, dark underneath, with broken edges where the light catches it. The same little clusters must
// come back when the tree is reflected or a traveller walks behind it, so their shape goes by the spot.
function provBough(R, x, y, r, tones) {
  const ry = Math.max(2, Math.round(r * 0.78));
  for (let j = -ry; j <= ry; j++) {
    const width = Math.round(r * Math.sqrt(1 - j * j / ((ry + 0.35) ** 2)));
    const edge = wildHash(x, y + j, 2931), left = x - width + (edge < 0.24 ? 1 : 0), right = x + width - (edge > 0.74 ? 1 : 0);
    const end = Math.min(right, Math.round(x + width * (0.42 - j / ry) + edge * 3 - 1));
    R(left, y + j, right - left + 1, 1, tones[0]);
    if (end >= left) R(left, y + j, end - left + 1, 1, tones[1]);
    if (j <= 0) {
      const sun = Math.max(1, Math.round((end - left) * (0.45 - j / ry * 0.25)));
      R(left, y + j, sun, 1, tones[2]);
      if (edge > 0.3) R(left + Math.floor(sun * edge), y + j, 1, 1, j < -ry * 0.4 ? tones[3] : tones[1]);
    }
    if (edge < 0.55) R(right, y + j, 1, 1, tones[j < 0 ? 1 : 0]);
    if (j < ry) {
      R(x + Math.floor(width * (edge * 2 - 1)), y + j, 1, 1, tones[j < 0 ? 3 : 2]);
      if (r > 4) R(left + Math.floor(width * edge), y + j, 2, 1, tones[j < 0 ? 1 : 2]);
    }
  }
}


// The crown and the leaves it sheds take their colours from the same tree.
// A stand may turn early. Its trees keep their species through the year.
const PROV_LEAF = {
  oak:      ['#163a22', '#377334', '#91b639', '#dfde6c'],
  beech:    ['#1d4628', '#518725', '#b4c83a', '#eff582'],
  chestnut: ['#323f1e', '#718029', '#c0ad42', '#ffe67d'],
  blossom:  ['#2e5328', '#5c923e', '#98ba47', '#e6ee91'],
  olive:    ['#243f30', '#507758', '#91a875', '#dedc9e'],
  yew:      ['#183024', '#2a5735', '#548745', '#adc261'],
  willow:   ['#294735', '#4f8047', '#91b647', '#d9e579'],
  birch:    ['#364d24', '#729a33', '#b4d352', '#f1f497'],
  pine:     ['#132e1f', '#2c5538', '#498544', '#a8bf55'],
  fir:      ['#163622', '#2b5236', '#498254', '#95b88d'],
  larch:    ['#21442b', '#4e7b2f', '#90ae43', '#d8dc7c'],
  stone:    ['#183323', '#2d5b2c', '#669437', '#b6bd52'],
  poplar:   ['#1a4224', '#477c25', '#92b834', '#d6dc61'],
  cypress:  ['#10291c', '#1b4725', '#46731e', '#91a73b']
};
const PROV_TURN = [null, ['#723c18', '#bb6d1e', '#edab22', '#ffe675'], ['#582520', '#a2391e', '#ed6327', '#ffb34c'],
  ['#642d1b', '#994820', '#cb7929', '#ffce62'], ['#664239', '#bf6266', '#f7a2a2', '#fff4de']];

const provEvergreen = kind => ['pine', 'fir', 'yew', 'cypress', 'stone', 'olive'].includes(kind);
function provTreeSeason(kind, se, turn, early) {
  if (kind === 'dead' || kind === 'burnt') return -1;
  if (provEvergreen(kind)) return 0;
  if (se === 3) return -1;
  if (se === 0 && kind === 'blossom') return 4;
  if (se !== 2) return 0;
  if (kind === 'birch' || kind === 'poplar' || kind === 'larch') return 1;
  return early || (turn < 0.3 ? 0 : turn < 0.58 ? 1 : turn < 0.84 ? 2 : 3);
}

// Bark, roots and the forks of the winter tree. The long shoots of a willow
// turn down at the tips. A poplar holds its arms close to its trunk.
function provTwigs(R, x, y, kind, sz, bare) {
  const snag = kind === 'dead' || kind === 'burnt', birch = kind === 'birch', narrow = kind === 'poplar' || kind === 'cypress';
  const bark = kind === 'burnt' ? '#2e2420' : birch ? '#b9a895' : kind === 'olive' ? '#4a362d' : '#40261e';
  const sun = snag ? '#705443' : birch ? '#fbf3da' : '#91502b';
  const tall = narrow ? 2 * sz + 5 : sz + (kind === 'larch' ? 6 : kind === 'burnt' ? 1 : 4);
  R(x, y - tall + 1, 1, tall, bark);
  if ((sz >= 4 && !narrow) || birch) {
    R(x - 1, y - tall + 3, 1, tall - 2, sun);
    R(x - 2, y, 5, 1, bark); R(x - 2, y, 1, 1, sun);
    if (birch) for (let q = 2; q < tall - 1; q += 3) R(x - 1, y - q, 1, 1, '#504039');
  }
  if (!bare) return;
  const side = wildHash(x, y, 3010) > 0.5 ? 1 : -1;
  if (snag) {
    const v = y - tall + 1, burnt = kind === 'burnt';
    R(x + side, v - 1, 1, 2, bark);
    if (!burnt) { R(x - side, v + 1, 1, 1, sun); R(x - side * 2, v, 1, 1, bark); }
    for (let j = 0; j < (burnt ? 1 : 2); j++) {
      const d = j ? -side : side, b = y - Math.floor(tall * (j ? 0.63 : 0.34));
      R(x + d, b, 1, 1, bark); R(x + 2 * d, b - 1, 1, 2, burnt ? bark : sun);
      if (!burnt) R(x + 3 * d, b - 2, 1, 2, bark);
    }
    return;
  }
  for (let q = 2, j = 0; q < tall - 1; q += 2, j++) {
    const d = j % 2 ? side : -side, reach = narrow ? 1 : Math.max(1, sz - j - (wildHash(x, y + q, 3013) < 0.38 ? 1 : 0));
    for (let u = 1; u <= reach; u++) {
      const v = y - q - Math.ceil(u / 2), a = x + u * d;
      R(a, v, 1, 1, d < 0 && u < reach ? sun : bark);
      if (u === reach) R(a, v - 1, 1, 1, bark);
      else if (u === 2) R(a, v - 2, 1, 2, bark);
    }
    if (kind === 'willow') R(x + d * reach, y - q - Math.floor(reach / 2), 1, Math.min(3, q), '#815e3b');
  }
}

// A fir carries dark skirts tipped with light. Leave little windows between
// the tiers, and vary the reach of the two sides with the place it grew.
function provNeedles(R, x, y, sz, tones) {
  const tiers = 2 + Math.floor(sz / 2), [dark, low, high, sun] = tones;
  for (let q = 0; q < tiers; q++) {
    const w = Math.max(1, sz - Math.round(q * sz / tiers)), v = y - 2 - 2 * q;
    const a = wildHash(x, y + q, 3011), left = w - (w > 2 && a < 0.26 ? 1 : 0), right = w - (w > 2 && a > 0.63 ? 1 : 0);
    R(x - left, v, left + right + 1, 1, dark);
    const lip = left > 3 ? 2 : 1;
    R(x - left + lip, v - 1, left + right + 1 - 2 * lip, 1, low);
    R(x - left, v, left, 1, low); R(x - left + lip, v - 1, left + 1 - lip, 1, high);
    if (w > 1) {
      R(x + right, v + 1, 1, 1, dark);
      if (left > 2) {
        R(x - left, v + 1, 1, 1, low); R(x - left + 1, v, 1, 1, high);
        R(x - 1, v - 1, 1, 1, a < 0.45 ? sun : low);
      }
      R(x - left, v, 1, 1, a < 0.6 ? sun : high);
      if (a < 0.52) R(x + 1, v - 1, 1, 1, high);
    }
  }
  R(x, y - 3 - tiers * 2, 1, 2, high); R(x, y - 3 - tiers * 2, 1, 1, sun);
}

// The box used for shadows, reflections and a traveller passing behind the tree.
function provTreeSize(kind, sz) {
  const spire = kind === 'cypress' || kind === 'poplar', needle = kind === 'pine' || kind === 'fir' || kind === 'larch', bare = kind === 'dead' || kind === 'burnt', broad = !spire && !needle && !bare && kind !== 'stone' && kind !== 'birch' && kind !== 'willow';
  const wd = spire ? 2 : bare ? 3 : broad ? Math.ceil(sz * 1.7) : sz + 1, up = spire ? sz * 2 + 8 : needle ? 6 + (2 + Math.floor(sz / 2)) * 2 : broad ? 5 + Math.ceil(sz * 1.8) : sz + 6;
  return { wd, up };
}

function provTreePaint(R, x, y, kind, sz, coat, C) {
  provTwigs(R, x, y, kind, sz, coat < 0);
  if (coat < 0) return;
  const tones = (PROV_TURN[coat] || PROV_LEAF[kind]).map(C), [dark, low, high, sun] = tones;
  const h = q => wildHash(x, y, 3012 + q);
  if (kind === 'pine' || kind === 'fir' || kind === 'larch') {
    provNeedles(R, x, y, sz, tones);
  } else if (kind === 'stone') {
    // A bare fork holds the broad umbrella of a stone pine.
    const r = Math.max(2, Math.ceil(sz * 0.45)), top = y - sz - 6 + Math.max(2, Math.round(r * 0.78));
    for (let u = 1; u <= sz; u++) for (const d of [-1, 1]) {
      R(x + d * u, top + 4 - Math.round(u * 3 / sz), 1, 2, d > 0 ? '#40261e' : '#72432a');
    }
    for (const d of [-1, 1]) provBough(R, x + d * (sz + 1 - r), top + (h(d) > 0.4 ? 1 : 0), r, tones);
    provBough(R, x, top, r, tones);
  } else if (kind === 'cypress' || kind === 'poplar') {
    const top = sz * 2 + (kind === 'poplar' ? 6 : 4);
    for (let q = 0; q < top; q++) {
      const w = !q || q >= top - 2 ? 0 : q < 3 || q >= top - 5 ? 1 : 2;
      const u = x - w + (w === 2 && h(q) < 0.24 ? 1 : 0), v = y - 2 - q;
      R(u, v, x + w - u + 1, 1, dark);
      R(u, v, Math.max(1, x - u + (q & 1)), 1, low);
      if (h(q + 31) > 0.4) R(u, v, 1, 1, q >= top - 4 ? sun : high);
    }
  } else if (kind === 'willow') {
    const top = y - sz - 2;
    for (let u = -sz - 1; u <= sz + 1; u++) {
      const v = top - Math.round(3 * (1 - Math.abs(u) / (sz + 1))) + (h(u) < 0.25 ? 1 : 0);
      const drape = Math.max(2, y - v - 1 - Math.floor(h(u + 23) * 4));
      R(x + u, v, 1, drape, u <= 0 ? low : dark);
      R(x + u, v, 1, Math.max(1, Math.ceil(drape * h(u + 10))), u <= 0 ? high : low);
      if (h(u) > 0.53) R(x + u, v, 1, 1, sun);
    }
  } else if (kind === 'birch') {
    const r = Math.max(2, Math.floor(sz * 0.63)), top = y - sz - 3;
    for (const d of [-1, 1]) provBough(R, x + d * (sz - r), top + (d < 0 ? 1 : 2), r, tones);
    provBough(R, x, top, Math.min(4, r), tones);
  } else {
    const r = Math.ceil(sz * 0.76), arm = Math.round(sz * 0.73), lean = h(4) > 0.5 ? 1 : -1;
    for (const d of [-1, 1]) {
      for (let u = 1; u <= arm; u++) R(x + d * u, y - 1 - u, 1, 2, '#492b1e');
      provBough(R, x + d * arm, y - sz - (d === lean ? 1 : 3), r, tones);
    }
    provBough(R, x, y - sz - 3, r + 1, tones);
    if (sz >= 5) provBough(R, x - 2, y - sz + 1, r - 1, tones);
    if (kind === 'blossom') {
      for (let q = 0; q < sz + 2; q++) {
        const a = x - sz + Math.floor(h(q + 20) * sz * 2), b = y - sz - 2 + Math.floor(h(q + 40) * r);
        if (coat === 4) { R(a - 1, b, 2, 1, '#ffdad1'); R(a, b - 1, 1, 1, '#fffce7'); }
        else if (q % 2) R(a, b, 1, 1, '#eb552a');
      }
    }
  }
}

// The turf on a verge and in a meadow. The lower blades stay dark. At the
// end of summer the stalks turn to straw and keep their seed heads.
function provTuft(R, x, y, d, se) {
  const dry = se >= 2, stem = dry ? '#88703f' : '#557432', point = dry ? '#dbb96c' : '#c4cf66';
  const long = wildHash(x, y, 3050) > 0.5, rise = long ? 3 : 2;
  R(x - 1, y, 3, 1, 'rgba(36,42,16,.25)');
  R(x, y - rise, 1, rise, stem); R(x + d, y - rise - 1, 1, 1, point);
  R(x - d, y - 2, 1, 2, dry ? '#b49152' : '#839b40'); R(x + d, y - 1, 1, 1, stem);
  if (long && se > 0) R(x + d, y - rise - 2, 1, 1, '#efd791');
}

// Poppies and daisies stand just above the short grass. In a taller drift
// the flowers climb the stem, with the palest buds at the tip.
function provFlower(R, x, y, colours, tall) {
  const d = wildHash(x, y, 3051) > 0.5 ? 1 : -1, v = y - (tall ? 4 : 2);
  R(x, v + 1, 1, y - v, '#557231'); R(x - d, y - 1, 1, 1, '#709339');
  R(x, v, 1, tall ? 3 : 1, colours[0]); R(x + d, v + (tall ? 1 : 0), 1, 1, colours[1]);
  if (tall) { R(x, v - 1, 1, 1, colours[1]); R(x - d, v + 2, 1, 1, colours[0]); }
}

// A low bush spreads in clumps from its woody heart. The thorn has white
// flowers in spring and little red haws once the leaves turn.
function provBush(R, x, y, w, h, form, se) {
  const middle = x + (w >> 1), lean = wildHash(x, y, 3052) > 0.5 ? 1 : -1;
  R(x, y, w, 1, 'rgba(27,30,15,.28)');
  R(middle, y - h, 1, h, '#563720');
  if (form === 5 || (se === 3 && form !== 6)) {
    for (const d of [-1, 1]) {
      R(middle + d, y - 2, 1, 1, '#58402b'); R(middle + d * 2, y - 3, 1, 1, '#715039');
    }
    if (form === 3) R(middle + lean, y - h, 1, 1, '#b53c26');
    return;
  }
  const high = form === 6, fruit = form === 1 || form === 3;
  const top = high ? '#8eaa55' : se === 2 ? '#d29937' : '#a3b947';
  for (let q = 0; q < w; q++) {
    const u = x + q, v = wildHash(u, y, 3053);
    const rise = Math.max(1, Math.round((h + (high ? 3 : 0)) * (1 - Math.abs(u - middle) / w) + v * 1.4));
    R(u, y - rise, 1, rise, u < middle ? '#427332' : '#204827');
    R(u, y - rise, 1, Math.max(1, rise >> 1), v > 0.4 ? '#679439' : '#578533');
    if (u < middle || v > 0.6) R(u, y - rise, 1, 1, top);
    if (v < 0.48 && fruit && se < 3) R(u, y - rise + 1, 1, 1, !se ? '#fff0dc' : se === 1 ? '#723651' : '#e14b2c');
    if (form === 2 && se < 2 && v > 0.55) R(u, y - rise, 1, 1, '#ffdf64');
  }
}

// A course of stones turns with the arch. Below the springing of the vault
// a wider foot breaks the water. The dark under the bridge is still water.
function provSpan(R, x, y, i, length, wide) {
  const arches = Math.max(1, Math.round(length / 15)), span = length / arches;
  const off = i - Math.round(i / span) * span, gap = Math.abs(off), pier = gap < 1.45;
  const block = (v, h, c) => wide ? R(x, y + v, 1, h, c) : R(x + v, y, h, 1, c);
  if (wide) {
    const rise = Math.sqrt(Math.max(0, gap * (span - gap))), depth = Math.round(13 - rise * 16 / span);
    block(6, 13, 'rgba(0,32,50,.48)');
    block(6, depth - 1, '#573226');
    block(6, depth - 3, i % 5 === 0 ? '#a46940' : '#c68c52');
    if (pier) {
      block(7, 10, off < -0.45 ? '#f4ca82' : off > 0.45 ? '#774129' : '#bb7a44');
      for (const v of [8, 12, 16]) block(v, 1, v === 16 ? '#634337' : '#995532');
      block(9, 1, '#ffdc95');
    } else {
      const key = span / 2 - gap < 0.9;
      block(3 + depth, 2, key ? '#f6c877' : i % 3 === 0 ? '#aa683d' : '#eab673');
      block(3 + depth, 1, key ? '#fff2b1' : off < 0 ? '#f3d196' : '#d39656');
    }
    if (gap < 2.4) {
      block(15, 3, off < 0 ? '#a77951' : '#684334'); block(15, 1, '#e7b977');
      block(17, 1, '#376a6c'); block(18, 1, gap < 1.6 ? '#94ded2' : '#5bb8ad');
    }
  } else {
    block(6, 4, 'rgba(0,31,44,.37)');
    if (gap < 2.4) { block(7, 2, '#77503a'); block(9, 1, '#91d8cc'); }
  }
  // The joints of the two courses fall between one another. Wheels wear
  // the middle light and leave the chips at the foot of each parapet.
  block(-7, 14, '#633d2a');
  for (const v of [-4, 0]) {
    const upper = v < 0, along = i + (upper ? 3 : 0), pale = along % 12 < 6;
    const stone = upper ? pale ? '#f6cf8a' : '#eec37b' : pale ? '#deb06d' : '#e8b875';
    const joint = along % 6 === 0;
    block(v, 4, joint ? '#ac7747' : stone);
    block(v, 1, joint ? '#956337' : upper ? '#ffedaf' : '#c5925e');
    if (!joint && wildHash(x, y, 3060 + v) < 0.72) block(v + (upper ? 1 : 2), 1, upper ? '#ffe2a0' : '#f3cd85');
  }
  for (const side of [-6, 4]) {
    block(side, 1, i % 4 ? '#ffebb0' : '#ce9761');
    block(side + 1, 1, side < 0 ? '#774432' : '#a1643a');
    if (pier) {
      block(side - 2, 4, off > 0.45 ? '#71452e' : off < -0.45 ? '#f5d598' : '#d59759');
      block(side - 2, 1, off > 0.45 ? '#e4b16d' : '#fff2bb');
    }
  }
}

// Two sorts of timber crossing, the sleepers of the broad one pinned to
// the stringers and the poles of the other lashed together. A ford has
// only the tops of a few flat stones above the current.
function provCrossing(R, x, y, i, length, wide, style, over) {
  if (style === 1) { provSpan(R, x, y, i, length, wide); return; }
  const block = (u, v, w, h, c) => wide ? R(x + u, y + v, w, h, c) : R(x + v, y + u, h, w, c);
  if (style === 3) {
    if (!over || i % 5 !== 2) return;
    const v = Math.floor(wildHash(x, y, 3061) * 3) - 2, pale = i % 10 === 2;
    block(-2, v - 2, 4, 6, 'rgba(13,61,68,.40)');
    block(-2, v - 2, 3, 1, '#b7efe0'); block(1, v + 3, 2, 1, '#7fdbd0');
    block(-2, v, 4, 3, '#695243'); block(-1, v - 1, 3, 3, pale ? '#c6ad87' : '#a7967b');
    block(-2, v, 1, 2, '#b49e7b'); block(-1, v - 1, 2, 1, '#fbe4ba');
    block(-1, v + 2, 2, 1, '#8a7359');
    if (pale) { block(0, v + 4, 2, 1, '#bdb395'); block(-1, v + 5, 2, 1, '#9fe4db'); }
    return;
  }
  const poles = style === 2, bay = length / Math.max(1, Math.round(length / 11));
  const off = i - Math.round(i / bay) * bay, gap = Math.round(Math.abs(off));
  const post = gap < 2, seam = i % (poles ? 2 : 3) === 0;
  if (over) {
    block(0, 4, 1, wide ? 6 : 4, 'rgba(0,28,38,.42)');
    if (post) {
      block(0, 4, 1, wide ? 6 : 3, gap ? '#493226' : '#91603a');
      block(0, wide ? 10 : 7, 1, 1, '#75c7bd');
    } else if (wide && gap <= 4) block(0, 9 - gap, 1, 2, '#533720');
  }
  block(0, -4, 1, 9, seam ? '#654127' : poles ? '#ac7a42' : i % 3 === 1 ? '#d89d58' : '#bc7a40');
  if (!seam) {
    block(0, -3, 1, 2, poles ? '#bd915c' : '#e9b970');
    block(0, 2, 1, 1, poles ? '#77542c' : '#9c5b2f');
    if (wildHash(x, y, 3062) < 0.42) block(0, -1, 1, 2, poles ? '#916031' : '#dda157');
  }
  if (length > 24 && i === Math.floor(length * 0.6)) block(0, -1, 1, 2, '#493021');
  for (const v of [-5, 4]) {
    block(0, v, 1, 2, '#4a301e'); block(0, v, 1, 1, poles ? '#906039' : '#ca8e49');
    if (post) {
      block(0, v - 1, 1, 4, off > 0.45 ? '#55361e' : off < -0.45 ? '#a26534' : '#824820');
      block(0, v - 1, 1, 1, '#fad086'); block(0, v, 1, 1, poles ? '#d2ac68' : '#36251e');
    }
  }
}


// A little stand of rushes, bent out on either side of the seed heads.
function provRushes(R, x, y) {
  const seed = wildHash(x, y, 2961), h = 3 + Math.floor(seed * 5);
  R(x - 3, y, 7, 1, '#34492c'); R(x - 1, y + 1, 4, 1, 'rgba(16,53,50,.46)');
  for (let i = -2; i <= 2; i++) {
    const f = wildHash(x + i, y, 2962), d = Math.sign(i);
    if (i && f < 0.23) continue;
    const n = h - Math.abs(i) + Math.floor(f * 3), bend = Math.floor(n / 2), u = x + i + d;
    R(x + i, y - bend, 1, bend + 1, '#44612c');
    R(u, y - n, 1, n - bend + 1, i > 0 ? '#79913b' : '#acb849');
    R(u + d, y - n, 1, 1, '#e4d364');
    if ((!i && seed > 0.18) || (i === 2 && seed > 0.6)) {
      R(u, y - n - 2, 1, 3, '#673b20'); R(u, y - n - 2, 1, 1, '#cd873b');
    }
  }
}

// Broken limestone on the edge of the river. For each stone find the bank as it was painted, including
// its bends within a tile. Leave both approaches to a bridge clear, and let the trees grow over the stones.
function provBanks(R, at, lie) {
  const river = wildFlow();
  for (const index of river.keys()) {
    const tx = index % WILD.TW, ty = (index - tx) / WILD.TW;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const land = at(tx + dx, ty + dy);
      if (land === T_WATER || land === T_BRIDGE || land === T_ROAD || land === T_MARSH) continue;
      for (let j = 0; j < 3; j++) {
        const f = wildHash(tx + dx, ty + dy, j + 2920);
        if (f < 0.27) continue;
        const along = 3 * j - 3, cx = tx * 10 + 5 + dy * along, cy = ty * 10 + 5 + dx * along;
        let n = 0;
        while (n < 10 && lie(cx + dx * n + 0.5, cy + dy * n + 0.5) > 0) n++;
        if (!n || n === 10) continue;
        const x = cx + dx * n, y = cy + dy * n, r = 1 + Math.round(f * 3);
        if (f < 0.43 && j === 1) { provRushes(R, x, y); continue; }
        R(x - r, y, 2 * r + 2, 2, '#174047');
        R(x - r, y + 1, r, 1, '#bcf1e4');
        for (let k = 0; k <= r; k++) {
          const w = r - Math.floor(k * 0.53);
          R(x - w, y - k, w * 2 + 1, 1, '#514037');
          R(x - w, y - k, w + 1, 1, k === r ? '#ffe3a3' : k >= r - 1 ? '#dcaa70' : '#95674a');
          if (k > 0) R(x - w, y - k, 1, 1, '#f4ce8f');
        }
      }
    }
  }
}


// Sun on a broken edge is warm even on the slate of the fells. Keep the blue
// in the shaded stone short of the blue by which provWet knows the river.
function provStone(light, shade) {
  const lit = mixHex(light, '#ffd28c', 0.14), dark = mixHex(shade, '#362b32', 0.42);
  return { edge: mixHex(lit, '#fff0c9', 0.53), lit, mid: mixHex(lit, dark, 0.43),
    dark, foot: mixHex(dark, '#251e29', 0.41), seam: mixHex(lit, dark, 0.73) };
}

// The slabs break along a slant, with the upper plane left in the sun and
// the joint between them dark. A tor has a second slab standing on the first.
function provOutcrop(R, x, y, w, h, stone) {
  const { edge, lit, mid, dark, foot } = stone, cut = Math.floor(w * (0.32 + wildHash(x, y, 2981) * 0.34));
  R(x, y, w + 1, 1, 'rgba(29,18,33,.27)');
  R(x + w - 1, y - 1, 1 + Math.floor(h / 2), 1, 'rgba(29,18,33,.18)');
  for (let q = 0; q < w; q++) {
    const high = q <= cut, rise = high ? h - (q === 0 && h > 2 ? 1 : 0) : Math.max(1, Math.round(h * 0.68) - (q === w - 1 ? 1 : 0));
    R(x + q, y - rise, 1, rise, q === cut ? foot : high ? mid : dark);
    R(x + q, y - rise, 1, 1, high ? edge : lit);
    if (q === 0 && rise > 2) R(x, y - rise + 1, 1, rise - 2, lit);
  }
}

// At a working the wall is taken down in steps. The lip catches the sun,
// the tool cuts run down the face, and the east return stands in shade.
function provBench(R, x, y, w, h, low) {
  const turn = w - Math.max(2, w >> 2);
  R(x, y, w, h, low ? '#bda281' : '#e2c49f');
  R(x + turn, y, w - turn, h, low ? '#705648' : '#957059');
  R(x, y, w, 1, low ? '#ffe6b9' : '#fff5d9');
  R(x, y + h - 1, w, 1, '#624738');
  for (let q = 1; q < turn; q += 2 + Math.floor(wildHash(x + q, y, 2983) * 3)) {
    R(x + q, y + 1, 1, h - 2, '#a07a58');
    if (q + 1 < turn) R(x + q + 1, y + 1, 1, h - 2, '#f8d9a6');
  }
}

// How far snow comes down from a summit. The high fells keep their snow in
// summer, the crags at the foot of the range lose theirs first.
function provPeakSnow(height, cold, se, drift) {
  const line = (cold ? 6 : 14) + [0, 9, 4, -5][se];
  return Math.max(0, Math.round((height - line) * (0.38 + drift * 0.18)));
}

// Draw from the crest down. Each shoulder has a fold of its own and the
// long faces divide at a winding spine. Snow collects on the sheltered
// side of each fold and runs down its gully in a tongue.
function provPeak(R, rows, stone, ground, creep, mx, mby, mw, mh, ml, sr, seed, shp) {
  const hw = Math.max(2, Math.round(mw / 2) + 1), hv = (q, k2) => wildHash(seed + q, seed * 3 + k2, 182), tops = [];
  const s1 = (hv(1, 1) > 0.5 ? 1 : -1) * (0.32 + hv(2, 1) * 0.3), s1h = 0.45 + hv(3, 1) * 0.3, s2 = -Math.sign(s1) * (0.45 + hv(4, 1) * 0.3), s2h = 0.25 + hv(5, 1) * 0.3, peakAt = clamp(ml * 0.9, -0.45, 0.45);
  let best = 0, cs = 0;
  for (let c = -hw; c <= hw; c++) {
    const t = c / hw, tt = (t - peakAt) / (t < peakAt ? 1 + peakAt : 1 - peakAt), d0 = Math.max(0, 1 - Math.abs(tt));
    let e = shp === 3 ? Math.min(1, d0 * 2.4) * (0.94 + hv(c >> 1, 2) * 0.06) : shp === 2 ? Math.pow(Math.max(0, 1 - tt * tt), 0.8) : shp === 1 ? Math.pow(d0, 1.72) : Math.pow(d0, 1.18);
    if (shp !== 3) { e = Math.max(e, s1h * Math.pow(Math.max(0, 1 - Math.abs(t - s1) / 0.6), 1.12), s2h * Math.pow(Math.max(0, 1 - Math.abs(t - s2) / 0.52), 1.16)); e = Math.max(e, 0.16 * Math.sqrt(Math.max(0, 1 - Math.abs(t)))); }      // the shoulders, and the swell of its foot
    e *= 0.9 + wildNoise((c + seed % 97) / 3.2, seed % 53, 1700) * 0.2;                                                    // the crest is not a ruled line
    const top = Math.max(Math.abs(t) > 0.97 ? 0 : 1, Math.round(mh * Math.min(1, e))); tops.push(top); if (top > best) { best = top; cs = c; }
  }
  // Keep the gaps between summits in the shadow. The sun moves these
  // strips in provRec, by the same height as the tree or tower beside them.
  if (rows) for (let up = 1; up <= best; up += 3) {
    let first = -1;
    for (let j = 0; j <= tops.length; j++) {
      if (tops[j] >= up) { if (first < 0) first = j; }
      else if (first >= 0) { rows.push(Math.min(best, up + 1), mx - hw + first, j - first); first = -1; }
    }
  }
  const { edge, lit, mid, seam, dark, foot } = stone, soil = mixHex(ground, foot, 0.42);
  const tilt = hv(6, 1) * 0.54 - 0.27, dip = hv(7, 1) < 0.5 ? -1 : 1;
  for (let j = -hw; j < hw; j += 2) {
    const chip = hv(j, 12);
    if (chip > 0.2) R(mx + j, mby, 2, chip > 0.8 ? 2 : 1, 'rgba(29,19,34,.18)');
  }
  for (let i = 0; i < best; i++) {
    const yy = mby - best + i, lvl = best - i, fr = i / best;
    const ridge = cs + Math.round((fr * tilt + 0.105 * Math.sin(fr * 7)) * hw + hv(i >> 1, 3) - 0.5);
    const left = ridge - Math.max(1, Math.round(hw * (0.14 + fr * 0.61)));
    const right = ridge + Math.max(1, Math.round(hw * (0.18 + fr * 0.45)));
    const step = 1 + Math.floor(fr * hw * 0.22);
    let run = 0, rc = '';
    for (let c = -hw; c <= hw + 1; c++) {
      let ink = '';
      if (tops[c + hw] >= lvl) {
        const depth = tops[c + hw] - lvl, day = c < ridge;
        const fold = day ? c - left : right - c, ledge = (i + Math.floor((c + hw) / 4) * dip + 80) % 7;
        const gully = fold >= 0 && fold < step, lip = !depth || c === ridge - 1;
        const snow = sr + Math.floor(sr * (hv((c + dip * (i >> 2)) >> 1, 7) - 0.5) * 0.42);
        if (sr && i < snow + (gully ? step * 2 : day ? -1 : 1) && (depth < snow || gully)) {
          ink = !depth ? '#fffdf1' : gully ? '#a2a7ae' : lip ? '#fff9e3' : day ? '#f4f4ef' : fold === -1 ? '#e1e4eb' : '#bcc2c8';
        } else {
          ink = day ? lip ? edge : gully ? seam : fold < 0 ? mid : lit
            : !depth || fold === -1 ? mid : gully ? foot : fold < 0 ? seam : dark;
          if (shp === 3 && depth && !ledge) ink = day ? seam : foot;
          else if (ledge === 1 && !gully && !lip && hv(c >> 2, i >> 2) > 0.43) ink = day ? edge : seam;
          // Chips and turf climb the foot in little fans below the clefts.
          if (fr > 1 - creep && hv(c >> 1, i + 19) < (fr + creep - 1) / creep) {
            ink = hv(c, 14) < 0.28 ? mid : day ? ground : soil;
          }
        }
      }
      if (ink !== rc) { if (rc) R(mx + run, yy, c - run, 1, rc); run = c; rc = ink; }
    }
  }
  // A few stones standing proud of the foot break the line of its shadow.
  for (let j = 0; j < Math.floor(mw / 5); j++) {
    const x = mx + Math.round((hv(j, 31) - 0.5) * (mw - 2)), y = mby - 1 - Math.floor(hv(j, 32) * 2);
    if (Math.min(tops[x - mx + hw], tops[x - mx + hw + 1]) < mby - y) continue;
    R(x, y, 2, 1, x < mx ? lit : mid);
    if (y + 1 < mby) R(x + 1, y + 1, 1, 1, x < mx ? seam : dark);
  }
  return tops;
}

// A traveller behind a mountain needs its outline alone. Take each column
// up to the very crest the painter saw, including the gaps between peaks.
function provPeakCut(R, x, y, tops) {
  const left = x - (tops.length >> 1);
  for (let i = 0; i < tops.length; i++) if (tops[i]) R(left + i, y - tops[i], 1, tops[i], '#000');
}

// The long drills run either way across a plot. A ridge has a sunward
// lip and a dark cut. Where the corn has been taken, short stalks catch
// the light in pairs along the line where the ears stood.
function provDrill(crop, row, along, v, edge) {
  const r = row % 4, i = along % 5;
  if (crop === 'plough') return r === 0 ? (v > 0.86 ? '#b89261' : '#a57c51') : r === 1 ? '#875c3e' : r === 2 ? (v < 0.2 ? '#69432c' : '#553925') : '#775239';
  if (crop === 'stubble') return r === 0 ? '#a88a50' : i < 2 && r === 2 ? '#f2da88' : i < 2 && r === 3 ? '#97713f' : v > 0.8 ? '#cfac68' : '#c39e5c';
  if (crop === 'beans') return i === 4 || !r ? '#82613c' : r === 3 ? '#405d29' : r === 1 && i < 3 ? '#a2c957' : v > 0.75 ? '#83a840' : '#548332';
  if (crop === 'green') return edge ? '#55722e' : !r ? '#8e7244' : r === 3 ? '#63852f' : r === 1 && v > 0.35 ? '#b4cf66' : '#8db14a';
  if (crop === 'barley') return edge ? '#a48a4a' : (row + (i >> 1)) % 4 === 0 ? '#f6e9aa' : r === 3 ? '#bdab66' : '#deca81';
  return edge ? '#997437' : v > 0.989 ? '#bb4322' : r === 3 ? '#bc913c' : !r && v > 0.3 ? '#ffe08a' : v > 0.7 ? '#edd06b' : '#deb34a';
}
// A break in the hedge has a worn sill and a post each side. The joints
// in the coping of a stone wall fall between those of the course below.
function provFieldEdge(along, foot, stone, gate) {
  if (gate) {
    if (along === gate - 1 || along === gate + 4) return foot ? '#58381f' : '#e2bc79';
    if (along >= gate && along < gate + 4) return foot ? '#ad8b55' : '#c5a571';
  }
  if (stone) return foot ? (along % 4 === 2 ? '#685744' : '#97896c') : along % 4 ? '#dfd3b2' : '#b4a78c';
  return foot ? (along % 5 === 3 ? '#496126' : '#354f22') : along % 7 < 2 ? '#88a84b' : along % 3 ? '#608336' : '#73943a';
}
function provStook(R, x, y) {
  R(x - 2, y + 1, 6, 1, 'rgba(50,25,5,.28)'); R(x - 2, y - 1, 5, 2, '#9f6828'); R(x - 1, y - 4, 3, 5, '#d99f38');
  R(x - 1, y - 4, 1, 2, '#ffe396'); R(x, y - 5, 1, 2, '#f4cc62'); R(x - 1, y - 2, 3, 1, '#77502b'); R(x - 1, y - 1, 1, 2, '#ffdd7a');
}
// Two withes hold a bale together. The top of the rick is combed up round a stake.
function provBale(R, x, y, rick) {
  if (rick) { R(x - 4, y + 1, 9, 1, 'rgba(50,25,5,.28)'); R(x, y - 7, 1, 3, '#65452c'); R(x - 1, y - 5, 3, 2, '#fedf87'); }
  R(x - 3, y - 3, 7, 4, '#a56929'); R(x - 3, y - 3, 6, 3, '#e7b54c'); R(x - 2, y - 4, 5, 1, '#ffe59a');
  R(x - 3, y - 3, 3, 1, '#f9d573'); R(x, y - 1, 2, 1, '#f5cd6b'); R(x + 3, y - 2, 1, 1, '#cc9134');
  for (const i of [-2, 2]) { R(x + i, y - 3, 1, 4, '#885527'); R(x + i, y - 4, 1, 1, '#c0873d'); }
}
// Each stock takes three dots along its wire. Bare spurs show above it
// in winter. The bunches always hang down, even on a north-running row.
function provVine(R, x, y, se, grape, post, north) {
  const v = wildHash(x, y, 3081);
  R(x, y + 1, north ? 1 : 3, north ? 3 : 1, '#74502e');
  if (post || se === 3) { R(x, y, 1, 4, '#56351f'); R(x, y, 1, 1, '#c99653'); }
  if (se === 3) { R(x + 1, y + 1, 1, 1, '#58402c'); R(x + 2, y, 1, 1, '#58402c'); return; }
  R(x + (post ? 1 : 0), y + 1, post ? 2 : 3, 2, se === 2 ? '#71441c' : '#355526');
  R(x + (post ? 1 : 0), y, 2, 2, se === 2 ? '#a66c21' : '#608c31');
  R(x + (v < 0.5 ? 1 : 2), y, 1, 1, se === 2 ? '#d7a33a' : '#99bd45');
  if ((se === 1 || se === 2) && v > 0.45) {
    R(x + 1, y + 2, 2, 1, grape); R(x + 1, y + 3, 1, 1, grape); R(x + 1, y + 2, 1, 1, grape === '#8b9026' ? '#e4d660' : '#c17291');
  }
}
function provVines(R, x, y, se, v) {
  const north = v * 7 % 1 < 0.5, grape = v > 0.6 ? '#73264c' : v > 0.3 ? '#8b9026' : '#4b1935';
  R(x, y, 10, 10, 'rgba(159,121,69,.78)');
  for (let r = 0; r < 10; r += 5) for (let i = 0; i <= 6; i += 3) provVine(R, x + (north ? r + 1 : i), y + (north ? i : r), se, grape, !i, north);
}
function provFruitTree(R, x, y, se, olive, pear) {
  const bark = '#513621', autumn = se === 2 && !olive, side = wildHash(x, y, 3082) > 0.5 ? 1 : -1;
  R(x - 2, y, 6, 1, 'rgba(30,20,5,.27)'); R(x, y - 4, 1, 5, bark); R(x - 1, y - 2, 1, 2, '#926938'); R(x - 2, y - 4, 2, 1, bark); R(x + 1, y - 3, 2, 1, bark);
  if (!olive && se === 3) { R(x - 2, y - 6, 1, 2, bark); R(x + 2, y - 5, 1, 2, bark); R(x, y - 6, 1, 2, bark); R(x + 1, y - 7, 1, 1, bark); return; }
  const dark = olive ? '#415638' : autumn ? '#78381d' : '#315528', leaf = olive ? '#718857' : autumn ? '#b36824' : '#558734', light = olive ? '#b3c391' : autumn ? '#eab23f' : '#96be52';
  R(x - 2, y - 6, 5, 4, dark); R(x - 3, y - 5, 7, 2, dark); R(x - 3, y - 5, 4, 2, leaf); R(x - 2, y - 6, 5, 2, leaf);
  R(x - 1, y - 7, 3, 1, leaf); R(x - 1, y - 7, 2, 1, light); R(x - 2, y - 6, 1, 2, light); R(x + 2, y - 5, 1, 1, light);
  if (olive) { R(x + side, y - 4, 1, 1, '#2c3921'); R(x - side, y - 5, 1, 1, light); return; }
  const fruit = !se ? '#ffced5' : pear ? '#ffcf43' : '#d42c21';
  R(x - side * 2, y - 4, 1, 1, fruit); R(x + side, y - 5, 1, 1, fruit); R(x, y - 3, 1, 1, fruit);
  if (!se) { R(x + side, y - 6, 1, 1, '#fff9ed'); R(x - side, y - 4, 1, 1, '#fff9ed'); }
}
function provPlot(R, x, y, c, se, pl, a, mid) {
  if (c <= 2 || c === 6) {
    const across = pl < 0.4 && c !== 2, crop = c === 2 ? 'plough' : c === 1 ? 'green' : se === 2 ? 'stubble' : c === 6 ? 'barley' : 'wheat';
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
      R(x + i, y + j, 1, 1, provDrill(crop, across ? x + i : y + j, across ? y + j : x + i, wildHash(x + i, y + j, 3083), false));
    }
    if (crop === 'stubble' && a > 0.72) provStook(R, x + 5, y + 8);
    if (crop === 'plough' && a > 0.92) { R(x + 3, y + 4, 2, 1, '#1c1310'); R(x + 6, y + 6, 2, 1, '#1c1310'); R(x + 4, y + 3, 1, 1, '#1c1310'); }
  } else if (c === 7) provVines(R, x, y, se, pl);
  else if (c === 8) { R(x, y, 10, 10, '#87a653'); provFruitTree(R, x + 3 + (y / 10 % 2) * 3, y + 8, se, false, pl > 0.5); }
  else if (c === 10) {
    R(x, y, 10, 10, '#8fb05a'); if (a > 0.6) { R(x + 4, y + 4, 1, 3, '#7a9840'); R(x + 5, y + 3, 1, 2, '#b5d270'); }
    if (mid) { R(x + 2, y + 5, 6, 3, '#67442a'); R(x + 2, y + 5, 6, 1, '#c1975b'); R(x + 3, y + 6, 4, 1, '#7da0ae'); }
  } else {
    R(x, y, 10, 10, c === 4 ? '#759942' : '#937040');
    for (let j = 1; j < 10; j += 3) for (let i = 1; i < 10; i += 3) {
      const u = x + i, v = y + j, n = wildHash(u, v, 3084);
      R(u - 1, v, 3, 2, '#3c612a'); R(u - 1, v, 2, 1, '#77a546'); R(u, v - 1, 1, 1, '#b6d65c');
      if (c === 4) R(u, v, 1, 1, n > 0.5 ? '#c1b2cc' : '#f7ebfc');      // flax in flower
      else if (c === 5) { R(u, v - 1, 1, 3, '#704624'); R(u + 1, v, 1, 1, '#a2c54e'); }      // beans on poles
      else if (c === 9 && n > 0.55) { R(u, v, 2, 2, '#d76a20'); R(u, v, 1, 1, '#ffbe44'); }      // gourds
    }
  }
}
// The little stock of the fields, seen over a rail or cropping the grass.
function provSmallStock(R, x, y, kind, left) {
  const pig = kind === 'pig', goat = kind === 'goat', head = left ? x - 2 : x + 1, dark = pig ? '#924c36' : '#402d20';
  R(x - 2, y, 5, 1, 'rgba(40,22,9,.26)'); R(x - 1, y - 1, 1, 2, dark); R(x + 1, y - 1, 1, 2, dark);
  R(x - 1, y - 3, 3, 3, pig ? '#c77862' : goat ? '#b59567' : '#cbb995'); R(x - 1, y - 3, 3, 2, pig ? '#f5ac91' : goat ? '#eed2a2' : '#fff6de');
  R(head, y - 3, 2, 2, dark); R(head + (left ? 0 : 1), y - 2, 1, 1, pig ? '#ffcab0' : '#7b5742');
  if (goat) R(head, y - 4, 1, 1, '#ead8b8');
  if (pig) { R(head + 1, y - 4, 1, 1, dark); R(x + (left ? 2 : -2), y - 3, 1, 1, '#ef9f84'); }
}
function provPen(R, x, y, pig, pair) {
  const rail = yy => {
    R(x, yy, 10, 1, '#6c4323'); R(x + 1, yy - 1, 8, 1, '#c59556');
    for (let i = 0; i <= 9; i += 3) { R(x + i, yy - 1, 1, 3, '#57351e'); R(x + i, yy - 2, 1, 1, '#e5bb75'); }
  };
  R(x, y + 2, 10, 7, pig ? '#a27b50' : '#ac9b58'); R(x, y + 2, 1, 7, '#67462a'); R(x + 9, y + 2, 1, 7, '#67462a'); rail(y + 2);
  if (pair) provSmallStock(R, x + 3, y + 6, pig ? 'pig' : 'goat', true);
  provSmallStock(R, x + (pair ? 6 : 5), y + 7, pig ? 'pig' : 'goat', false); rail(y + 9);
}
// The five farms by the town. The thatch is tied down over the eaves of
// the byre. The other roofs have half-round tiles along their ridges.
function provFarmstead(R, x, y, n) {
  const wing = (dx, dy, w, h, wall, thatch) => {
    const l = x + dx, b = y + dy, t = b - h, shade = thatch ? '#72502b' : '#803520';
    R(l - 1, b, w + 3, 1, 'rgba(38,22,10,.32)'); R(l, t, w, h, wall); R(l + w - 2, t, 2, h, 'rgba(72,42,19,.32)');
    R(l, b - 1, w, 1, '#9a7955'); R(l, t, w, 1, '#b79269'); R(l - 1, t - 1, w + 2, 1, '#542e1b');
    R(l - 1, t - 4, w + 2, 3, shade); R(l - 1, t - 4, w, 2, thatch ? '#c49647' : '#c35330'); R(l, t - 5, w - 1, 1, thatch ? '#efcc78' : '#ef9655');
    for (let i = 0; i < w; i += thatch ? 4 : 3) {
      R(l + i, t - 4, 1, 3, thatch ? '#926631' : '#9b3826'); R(l + i - 1, t - 3, 1, 1, thatch ? '#dbb761' : '#df7545');
    }
    const door = l + ((w - 3) >> 1);
    R(door - 1, b - 5, 5, 1, '#825032'); R(door, b - 4, 3, 4, '#382013'); R(door + 2, b - 4, 1, 4, '#75462a'); R(door, b, 3, 1, '#d6bb85');
    if (w > 8) { R(l + 1, t + 1, 2, 2, '#4c3123'); R(l + 1, t + 3, 2, 1, '#f2dcaa'); }
  };
  if (n === 0) {
    wing(0, 9, 11, 7, '#efdcb4'); provBale(R, x + 15, y + 8, true);
    R(x + 2, y - 5, 2, 3, '#8a4830'); R(x + 2, y - 5, 1, 3, '#d39362');
  } else if (n === 1) {
    wing(0, 9, 18, 6, '#dcc393', true); R(x + 12, y + 4, 5, 5, '#4b2d18'); R(x + 12, y + 7, 5, 1, '#ba8b4c'); R(x + 14, y + 4, 1, 5, '#966439');
    provPen(R, x + 20, y - 1, true, true);
  } else if (n === 2) {
    wing(0, 9, 10, 8, '#fff1d6'); wing(11, 9, 8, 5, '#efddbc');
    R(x + 22, y + 5, 6, 4, '#a38b6a'); R(x + 22, y + 5, 6, 1, '#e8dbc1'); R(x + 23, y + 6, 4, 1, '#504431');
    for (const i of [22, 27]) R(x + i, y + 1, 1, 5, '#5a311f');
    R(x + 21, y, 8, 1, '#84502d'); R(x + 22, y - 1, 6, 1, '#c57c3a'); R(x + 25, y + 1, 1, 4, '#a88046'); R(x + 24, y + 4, 2, 2, '#6f492c');
  } else if (n === 3) {
    wing(9, 9, 10, 6, '#b98b54', true); wing(0, 9, 7, 15, '#e8d9ba');
    for (let j = -4; j <= 2; j += 3) { R(x + 1, y + j, 5, 1, '#b79768'); for (const i of [1, 4]) R(x + i, y + j - 1, 1, 1, '#4d3224'); }
    R(x + 2, y - 12, 3, 1, '#f6f3d7'); R(x + 4, y - 13, 1, 1, '#f6f3d7');
  } else {
    wing(1, 5, 9, 6, '#efdab1'); wing(14, 5, 8, 5, '#fff0cd');
    R(x - 2, y + 9, 27, 1, 'rgba(38,22,10,.32)'); R(x - 2, y + 4, 26, 5, '#a88c6d'); R(x - 2, y + 4, 26, 1, '#eee0bb');
    for (let j = 5; j < 9; j += 2) for (let i = j - 6; i < 22; i += 4) R(x + i, y + j, 3, 1, '#d3bf9a');
    R(x + 8, y + 3, 6, 1, '#75341f'); R(x + 9, y + 4, 4, 5, '#55321e'); R(x + 10, y + 5, 1, 4, '#a56b39'); R(x + 12, y + 5, 1, 4, '#925129');
    R(x + 24, y - 2, 1, 11, '#4a3320'); R(x + 22, y - 6, 5, 6, '#2d5027'); R(x + 23, y - 8, 3, 7, '#477734'); R(x + 23, y - 7, 1, 5, '#789643');
  }
}

// Follow the actual edge of the road, including the places where the
// bends have been eased. The wheel runs two dots inside the shoulder.
// At a fork the ruts wear away in the press of feet.
function provRoadLight(band, w, x, y, paved, grain) {
  const i = y * w + x, lane = band[i] === 2;
  const near = !band[i - 1] || !band[i - w], far = !band[i + 1] || !band[i + w];
  if (lane) {
    if (near || far) return near ? -28 : -13;
    return grain < 0.08 ? -7 : 14;
  }
  if (near || far) return paved ? near ? 28 : -49 : near ? -32 : -18;
  if (paved) {
    // Stagger the courses. A chipped corner leaves a speck of dark mortar.
    const row = Math.floor(y / 4), u = x + (row % 2) * 3, col = Math.floor(u / 7);
    const a = u % 7, b = y % 4, tone = Math.round(wildHash(col, row, 3071) * 22) - 11;
    if (!a || !b || (a === 6 && b === 3 && grain < 0.3)) return -33;
    return tone + (b === 1 || a === 1 ? 33 : b === 3 ? -7 : 12);
  }
  const shoulder = !band[i - 2] || !band[i + 2] || !band[i - 2 * w] || !band[i + 2 * w];
  if (shoulder) return grain < 0.13 ? -4 : 16;
  const wheel = !band[i - 3] || !band[i + 3] || !band[i - 3 * w] || !band[i + 3 * w];
  if (wheel) return grain < 0.16 ? -8 : -32;
  return grain < 0.08 ? -9 : grain > 0.9 ? 27 : 8;
}

// A second, finer pass over the turf, paving and water, before anything stands on them. The big patches of
// sunlight break up into smaller drifts of grass and flowers. Work in strips like the snow, once a season.
function* provGround(land, band, se) {
  const ctx = land.getContext('2d'), W = land.width, H = land.height, rows = 60, strip = document.createElement('canvas');
  strip.width = W; strip.height = rows;
  const brush = strip.getContext('2d', { willReadFrequently: true });
  // Two rows of the light at a time. Interpolate along them once, then down between them for each blade of grass.
  const row = (y, step) => {
    const a = new Float32Array(W);
    for (let x = 0; x < W; x += step) {
      const l = wildHash(x, y, 2951 + step), r = wildHash(x + step, y, 2951 + step);
      for (let j = 0; j < step && x + j < W; j++) a[x + j] = l + (r - l) * j / step;
    }
    return a;
  };
  const drift = (step, height) => {
    let a, b = row(0, step);
    return y => {
      const v = y % height;
      if (!v) { a = b; b = row(y + height, step); }
      const f = v / height;
      return x => a[x] + (b[x] - a[x]) * f;
    };
  };
  const field = drift(53, 37), patch = drift(16, 9), tuft = drift(5, 3);
  for (let top = 0; top < H; top += rows) {
    const hh = Math.min(rows, H - top);
    brush.drawImage(land, 0, top, W, hh, 0, 0, W, hh);
    const slab = brush.getImageData(0, 0, W, hh), d = slab.data;
    for (let y = top; y < top + hh; y++) {
      const light = field(y), leaf = patch(y), tip = tuft(y);
      for (let x = 0, i = (y - top) * W * 4; x < W; x++, i += 4) {
        if (!d[i + 3]) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2], way = band[y * W + x];
        const grain = wildHash(x, y, 2910);
        if (way && r > g && g > b && r > 108) {
          const paved = Math.hypot(Math.floor(x / 10) - Math.floor(WILD.TOWN.x / 10), Math.floor(y / 10) - Math.floor(WILD.TOWN.y / 10)) < 9;
          const l = provRoadLight(band, W, x, y, paved, grain);
          d[i] = r + l + grain * 15; d[i + 1] = g + l + grain * 19; d[i + 2] = b + l * 0.8 + grain * 14;
        } else if (g > b + 18 && g > 66 && g > r - 45 && b <= r + 12) {
          // Keep the colours of the different soils in the shade. The same sun
          // falls on a whole bank at once, broken into shorter strokes of grass.
          const bank = light(x) - 0.5, sprig = leaf(x), tipLight = tip(x);
          const sun = bank * 1.18 + (sprig - 0.5) * 0.66 + (tipLight - 0.5) * 0.31;
          const step = Math.round(sun * 6 + (grain - 0.5) * 0.55), gold = Math.max(0, step - 1);
          const blade = grain > 0.96 ? 23 : grain < 0.06 ? -18 : (grain - 0.5) * 12;
          const a = (se === 3 ? 0.38 : 1) * Math.min(1, (g - b - 18) / 22, (g - r + 45) / 34, (g - 66) / 42);
          d[i] = r + (step * 10 + gold * 4 + blade) * a;
          d[i + 1] = g + (step * 9 + blade * 0.85 + 4) * a;
          // Dark turf by a pool must stay out of the colours provWet reads as water.
          d[i + 2] = Math.min(d[i] + 12, b + (step * 2 + blade * 0.45 - 3) * a);
          if (se < 2 && g > 140 && g > r + 6 && sprig > 0.6 && tipLight > 0.49 && grain < 0.075) {
            const red = bank + grain * 3 > 0.23;
            d[i] = red ? 240 : 255; d[i + 1] = red ? 89 : 236; d[i + 2] = red ? 48 : grain < 0.03 ? 107 : 197;
          }
        } else if (b > r + 30 && g > r + 35 && b >= g - 14) {
          const shine = (light(x) - 0.5) * 47 + (leaf(x) - 0.5) * 30 + (grain - 0.5) * 12;
          d[i] = r + shine * 0.28; d[i + 1] = g + shine; d[i + 2] = Math.max(d[i + 1] - 13, b + shine * 0.74);      // keep the shallows in the range provWet reads
        }
      }
    }
    ctx.putImageData(slab, 0, top);
    yield;
  }
}


// Painting it is a second's work. Done all at once, at the gate or the first time anybody at home asked where a
// landmark stands, that was a second in which nothing moved. So it is a job that can be put down and taken up again:
// it stops at each "yield" below, which is at the head of every row of the long loops and before each shorter piece.
// provLandAhead does it a little at a time while the browser has nothing else to do, from the moment the page is up;
// provLand, for whoever needs the map now, does whatever is left of it on the spot.
// Nothing of it can be seen half made. Everything it makes for the map (the picture, the landmarks, the herds, the
// birds, what stands tall) is kept in "fresh" and handed to prov only when the whole is done. And it does not stop
// between taking the mill road off the land and putting it back, so the rules never see the land without it.
function* provLandSteps(fresh, se) {
  const L = wildLand(), TW = WILD.TW, TH = WILD.TH, cv = document.createElement('canvas');
  cv.width = WILD.W; cv.height = WILD.H;
  let ctx = cv.getContext('2d'), solid = false;
  // The season (se: 0 spring, 1 summer, 2 autumn, 3 winter) is in the land itself, and the land is painted again when it
  // turns. What is green goes over to the colour of the season as it is laid down, the greener the more (seasonal):
  // a little toward gold in summer, toward brown in autumn, and to the dun of dead grass in winter. Water, stone, roofs
  // and whatever else is not green are left as they are; so is anything painted with "keep" set, which is how a tree
  // chooses its own colours for the season (see the tree) and an evergreen stays green.
  se = se | 0; fresh.landSe = se; fresh.work = []; fresh.shed = [];      // (shed: the trees that let their leaves go in autumn, and the blossom in spring: x, y at the roots, colour and height: see provLeaves) (work: where the fields can be worked at this season, and how: see drawFieldWork)
  let keep = false;
  const SEASON_TO = [null, [196, 178, 96, 0.16], [158, 126, 62, 0.42], [140, 130, 104, 0.78]], seasonOf = {};
  const seasonal = c => {
    let out = seasonOf[c]; if (out) return out;
    let r, g, b, al = null;
    if (c[0] === '#') { const n = parseInt(c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1), 16); r = n >> 16; g = (n >> 8) & 255; b = n & 255; }
    else { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return (seasonOf[c] = c); const q = m[1].split(','); r = +q[0]; g = +q[1]; b = +q[2]; al = q.length > 3 ? q[3].trim() : null; }
    const green = Math.max(0, Math.min(1, (g - Math.max(r, b)) / (se === 3 && g > b + 55 ? 10 : 40)));
    if (!green || b > r + 20) return (seasonOf[c] = c);      // not green; or the green of water
    const to = SEASON_TO[se], f = to[3] * green, ch = (v, t) => Math.max(0, Math.min(255, Math.round(v + (t - v) * f)));
    r = ch(r, to[0]); g = ch(g, to[1]); b = ch(b, to[2]);
    return (seasonOf[c] = al === null ? '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1) : 'rgba(' + r + ',' + g + ',' + b + ',' + al + ')');
  };
  // What stands, and is not a tree (fresh.firm: a mark to every dot of the land). The wind leans a tree by laying the
  // head of it down again a dot to the east with the ground about it (drawProvince), and a pier of the aqueduct, a
  // wall or a roof in that ground must not go with it. So while the things that stand are painted, from the back of
  // the picture to the front, every dot is marked as anything but a tree is painted on it, and unmarked when a tree is
  // painted over it. Only what stands is marked: a thing five dots tall or more. A bush, a stump, a log or a stone in
  // the grass is ground to the wind, and so is whatever is laid as ground (flat: see where they are painted).
  // (firmK: 0 nothing is being marked, 1 what is being painted may stand, 2 it is a tree. firmBuf: what one thing has
  // painted, kept until it is all there and its height is known.)
  const firm = fresh.firm = new Uint8Array(WILD.W * WILD.H), firmBuf = []; let firmK = 0, firmTop = 0, firmFoot = 0;
  const firmSet = (x, y, w, h, v) => { const x0 = Math.max(0, Math.round(x)), x1 = Math.min(WILD.W, Math.round(x + w)), y1 = Math.min(WILD.H, Math.round(y + h)); if (x1 > x0) for (let r = Math.max(0, Math.round(y)); r < y1; r++) firm.fill(v, r * WILD.W + x0, r * WILD.W + x1); };
  // What stands low and is walked behind all the same: a cottage, a hut, a kiln, a standing stone, the lodge or the
  // ferry house of a landmark. It is not kept to be painted again over whoever is behind it, as a tree or a tower is
  // (overs, below): the land stays as it was painted, and whoever stands north of the line of its foot is painted with
  // the outline of it left out of him (provRec.paint). So each is kept as that line and every block of it
  // (fresh.houses): whatever is painted between house(foot) and house() is one. One may be begun inside another, and
  // the other goes on when it is done. (Its shadow and whatever else is only a stain on the ground are no part of it,
  // nor is a tree painted meanwhile, which is kept its own way; and nothing is noted when it is painted a second time,
  // for the water.) A thing that is painted without saying where its foot is, is walked over.
  const houses = fresh.houses = [], houseWas = []; let houseNow = null;
  const house = foot => {
    if (solid) return;
    if (foot === undefined) { houseNow = houseWas.pop() || null; return; }
    houseWas.push(houseNow); houses.push(houseNow = { base: Math.round(foot), x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, at: [], mask: null });
  };
  const R = (x, y, w, h, c) => { if (solid && c[0] !== '#') return; ctx.fillStyle = se && !keep ? seasonal(c) : c; ctx.fillRect(x, y, w, h);
    if (houseNow && !solid && firmK !== 2 && c[0] === '#' && w > 0 && h > 0) { const hx = Math.round(x), hy = Math.round(y), H = houseNow; H.at.push(hx, hy, w, h); if (hx < H.x0) H.x0 = hx; if (hy < H.y0) H.y0 = hy; if (hx + w > H.x1) H.x1 = hx + w; if (hy + h > H.y1) H.y1 = hy + h; }
    if (firmK && !solid && c[0] === '#') { if (firmK === 2) firmSet(x, y, w, h, 0); else { firmBuf.push(x, y, w, h); if (y < firmTop) firmTop = y; if (y + h > firmFoot) firmFoot = y + h; } } };
  // What stands up tall enough to walk behind or under: an arch, the aqueduct, a tower, a great tree. Each is kept
  // with the line it stands on, so that the map can paint it again over a man who is north of that line
  // (drawProvince). Painted again it leaves out its shadow and anything else that is only a stain on the ground.
  const overs = [];
  const mirrors = [];      // what else is seen in the water it stands by, though nobody walks behind it: a cottage (where it stands: it is read off the land as painted), whatever else stands in its yard, and any place of the province that stands up from the ground (painted again, like a tree)
  const LOW = [$t('province.provMarks.an_old_battlefield'), $t('province.provMarks.the_salt_pans'), $t('province.provMarks.the_causeway'), $t('province.provMarks.the_hot_spring'), $t('province.provMarks.the_great_quarry'), $t('province.provMarks.the_great_waterfall')];      // (these lie on the ground, or are water themselves: nothing of them is seen in it)
  const AMONG = [$t('province.provMarks.the_ring_of_stones'), $t('province.provMarks.the_old_arena'), $t('province.provMarks.the_shepherds_fold'), $t('province.provMarks.the_barrow_of_kings')];      // (these are walked among, or over: each stone and hut of them says where its own foot is, and the hill of the barrow is ground. See houses.)
  fresh.overs = overs;
  // Where corn stands, for the wind to go over it (drawProvince): a mark to every five paces of the country each way,
  // 1 where it is young and green, 2 where it is tall and ripe; and 3 where the ground is under anything else that is
  // sown or planted, which the wind does not go over as it does over grass.
  const CORN_W = WILD.TW * 2, corn = fresh.corn = new Uint8Array(CORN_W * WILD.TH * 2);
  fresh.paintOver = (c2, d) => { const keep = ctx; ctx = c2; solid = true; try { d(); } finally { ctx = keep; solid = false; } };
  const TALL = [$t('province.provMarks.the_great_oak'), $t('province.provMarks.the_old_arch'), $t('province.provMarks.the_beacon'), $t('province.provMarks.the_unfinished_columns'), $t('province.provMarks.the_watchtower'), $t('province.provMarks.the_needle'), $t('province.provMarks.the_gallows'), $t('province.provMarks.the_broken_aqueduct'), $t('province.provMarks.the_wolf_stone'), $t('province.provMarks.the_giants_table'), $t('province.provMarks.the_mill'), $t('province.provMarks.the_white_temple')];
  const h = (x, y, k) => wildHash(x, y, 91 + k), at = (x, y) => (x < 0 || y < 0 || x >= TW || y >= TH ? T_PEAK : L.t[y * TW + x]);
  const wet = k => k === T_WATER;
  // broad light and dark across the country, so that no stretch of it is one flat colour
  // (in nine steps, so that a tint can be tinted again and the colours stay few)
  const tone = (tx, ty) => 0.92 + Math.round(wildNoise(tx / 13, ty / 13, 501) * 8) * 0.02;
  const tint = (hex, f) => {
    const n = parseInt(hex.slice(1), 16), ch = v => { v = f <= 1 ? v * f : v + (255 - v) * (f - 1); return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); };
    return '#' + ch(n >> 16) + ch((n >> 8) & 255) + ch(n & 255);
  };
  const north = (tx, ty) => (tx / TW + (1 - ty / TH)) / 2;
  const deep = (tx, ty) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!wet(at(tx + dx, ty + dy)) && at(tx + dx, ty + dy) !== T_BRIDGE) return false; return true; };
  const tx0 = Math.floor(WILD.TOWN.x / 10), ty0 = Math.floor(WILD.TOWN.y / 10);
  // farmland round the town: strips of wheat and green, cut into fields
  const townBox = (tx, ty, m) => tx * 10 + 5 > WILD.TOWN.x - 48 - (m || 0) && tx * 10 + 5 < WILD.TOWN.x + 23 + (m || 0) && ty * 10 + 5 > WILD.TOWN.y - 32 - (m || 0) && ty * 10 + 5 < WILD.TOWN.y + 17 + (m || 0);      // the ground the town stands on
  const inTown = (tx, ty, m) => townBox(tx, ty, m) || outPlot(tx * 10 + 5, ty * 10 + 5, 5 + (m || 0));      // and the ground of the four places under its walls (OUT_PLACES): nothing is sown, planted or built there either
  const farm = (tx, ty) => { const d = Math.hypot(tx - tx0, ty - ty0); if (d < 3 || d > 10.5 || inTown(tx, ty, 4)) return 0; const f = h(Math.floor(tx / 4), Math.floor(ty / 3), 70); return f > 0.4 ? (f > 0.72 ? 2 : 1) : 0; };
  // every crossing is one of four kinds, and all the tiles of one crossing agree on which
  const span = {}, crossings = [];
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    if (at(tx, ty) !== T_BRIDGE || span[ty * TW + tx]) continue;
    const todo = [[tx, ty]], got = []; let x0 = tx, x1 = tx, y0 = ty, y1 = ty;
    while (todo.length) { const [cx, cy] = todo.pop(), key = cy * TW + cx; if (span[key] || at(cx, cy) !== T_BRIDGE) continue; span[key] = 1; got.push(key); x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) todo.push([cx + dx, cy + dy]); }
    const info = { style: Math.floor(h(x0, y0, 600) * 4), across: x1 - x0 >= y1 - y0 };
    if (info.style === 0 && got.length >= 4) info.style = 1;      // masonry carries the long roads over the river
    if (info.style === 3 && got.length > 5) info.style = got.length > 12 ? 0 : 1;      // nobody fords a lake: a long crossing is built
    for (const key of got) span[key] = info;
    info.tiles = got.map(key => [key % TW, (key - key % TW) / TW]); crossings.push(info);
  }
  // what is grown on each plot, and what divides it from the next
  const crop = (tx, ty) => Math.floor(h(Math.floor(tx / 4), Math.floor(ty / 3), 71) * 11), walled = (tx, ty) => h(Math.floor(tx / 4), Math.floor(ty / 3), 72) > 0.6;
  // Give each tile a region with a ragged edge (regT). Mix the colours
  // across that edge (regW) so that one country runs into the next.
  const REG_NAMES = WILD_REGIONS.map(q => q.name), regT = new Uint8Array(TW * TH);
  for (let ty = 0; ty < TH; ty++) { if (!(ty & 15)) yield; for (let tx = 0; tx < TW; tx++) regT[ty * TW + tx] = REG_NAMES.indexOf(wildRegion(tx * 10 + 5 + (wildNoise(tx / 6, ty / 6, 801) - 0.5) * 220 + (wildNoise(tx / 2, ty / 2, 803) - 0.5) * 70 + (h(tx, ty, 805) - 0.5) * 50, ty * 10 + 5 + (wildNoise(tx / 6, ty / 6, 802) - 0.5) * 220 + (wildNoise(tx / 2, ty / 2, 804) - 0.5) * 70 + (h(ty, tx, 806) - 0.5) * 50)); }
  // How much of each country a tile is (regW, a list to each country): the countries of the tiles round it, taken over
  // five tiles every way, so that from one country to the next it goes over a little at a time, across a hundred paces.
  // The ground is coloured by it; and so is whatever a country lays over its ground, its water or its woods (shareOf),
  // so that nothing of a country's stops at a line.
  const regW = REG_NAMES.map(() => new Float32Array(TW * TH));
  { const rows = new Uint8Array(TW * TH), cl = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
    for (let r = 0; r < REG_NAMES.length; r++) {
      for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { let n = 0; for (let d = -5; d <= 5; d++) if (regT[ty * TW + cl(tx + d, TW)] === r) n++; rows[ty * TW + tx] = n; }
      for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { let n = 0; for (let d = -5; d <= 5; d++) n += rows[cl(ty + d, TH) * TW + tx]; regW[r][ty * TW + tx] = n / 121; }
      yield;
    } }
  // (the same for some of the countries together, read between the tiles: nothing where there is none of them, 1 where
  // there is nothing else, and between the two a little steeper in the middle than it is counted, so that it has two ends)
  const shareOf = names => {
    const W = new Float32Array(TW * TH); for (const n of names) { const src = regW[REG_NAMES.indexOf(n)]; for (let i = 0; i < W.length; i++) W[i] += src[i]; }
    const of = (ax, ay) => W[(ay < 0 ? 0 : ay >= TH ? TH - 1 : ay) * TW + (ax < 0 ? 0 : ax >= TW ? TW - 1 : ax)];
    const f = (X, Y) => { const u = X / 10 - 0.5, v = Y / 10 - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fu = u - x0, fv = v - y0, q = (of(x0, y0) * (1 - fu) + of(x0 + 1, y0) * fu) * (1 - fv) + (of(x0, y0 + 1) * (1 - fu) + of(x0 + 1, y0 + 1) * fu) * fv; return q <= 0.001 ? 0 : q >= 0.999 ? 1 : q * q * (3 - 2 * q); };
    f.of = of;
    return f;
  };
  const groundOf = provGroundMix(regT, regW);
  // which country's wood a tile of wood is: its own, or where countries meet, one or another of them by lot, as often
  // as the tile is of each; so that one wood thins out into the next, and its trees do not stop at a line either
  const woodReg = (tx, ty) => { const i = ty * TW + tx, own = regT[i]; if (regW[own][i] >= 0.999) return REG_NAMES[own]; let r = h(tx, ty, 1961), q = 0; for (; q < REG_NAMES.length - 1; q++) { r -= regW[q][i]; if (r < 0) break; } return REG_NAMES[q]; };
  // The ground under the mountains is not one grey from end to end. Along the edge of a range it is the turf of the hill
  // country it rises out of, and it goes over to bare rock, in the rock of its own country, only as the range deepens:
  // so the land round a range runs up into it, and there is no line where the green stops. How far in a tile is (in
  // tiles, from the nearest ground that is not mountain) is worked out once for the whole map, and taken over the tile
  // and its neighbours with a little noise, so that the change comes in drifts and not in rings.
  const pkIn = new Uint8Array(TW * TH);
  { const far = 9, d = (x, y) => (x < 0 || y < 0 || x >= TW || y >= TH ? far : pkIn[y * TW + x]);
    for (let i = 0; i < TW * TH; i++) pkIn[i] = L.t[i] === T_PEAK ? far : 0;
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { const i = ty * TW + tx; if (pkIn[i]) pkIn[i] = Math.min(pkIn[i], 1 + Math.min(d(tx - 1, ty), d(tx, ty - 1), d(tx - 1, ty - 1), d(tx + 1, ty - 1))); }
    for (let ty = TH - 1; ty >= 0; ty--) for (let tx = TW - 1; tx >= 0; tx--) { const i = ty * TW + tx; if (pkIn[i]) pkIn[i] = Math.min(pkIn[i], 1 + Math.min(d(tx + 1, ty), d(tx, ty + 1), d(tx + 1, ty + 1), d(tx - 1, ty + 1))); } }
  const bareOf = new Float32Array(TW * TH).fill(-1);
  const bareC = (tx, ty) => {                    // how much of it is rock: 0 all turf, 1 all rock
    tx = Math.max(0, Math.min(TW - 1, tx)); ty = Math.max(0, Math.min(TH - 1, ty));
    const i = ty * TW + tx; if (bareOf[i] >= 0) return bareOf[i];
    let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = tx + dx, y = ty + dy; s += x < 0 || y < 0 || x >= TW || y >= TH ? pkIn[i] : pkIn[y * TW + x]; }
    return (bareOf[i] = Math.max(0, Math.min(1, (s / 9 - 0.9) / 3 + (wildNoise(tx / 5, ty / 5, 1361) - 0.5) * 0.4)));
  };
  const bare = (tx, ty) => Math.round(bareC(tx, ty) * 5) / 5;      // and the same in six steps, for the one colour a tile is spoken of by
  // Where two countries meet in a range, neither their turf nor their rock stops at the border: the colours of a spot are
  // those of the country all round it, taken at nine places three tiles apart, so that one goes over to the other across
  // some six tiles. (what: the colours a tile would have of itself, as a list.)
  const blendOver = (tx, ty, what) => {
    const acc = []; let n = 0;
    for (const dy of [-3, 0, 3]) for (const dx of [-3, 0, 3]) { what(Math.max(0, Math.min(TW - 1, tx + dx)), Math.max(0, Math.min(TH - 1, ty + dy))).forEach((c, i) => { const v = parseInt(c.slice(1), 16), a = acc[i] || (acc[i] = [0, 0, 0]); a[0] += v >> 16; a[1] += (v >> 8) & 255; a[2] += v & 255; }); n++; }
    return acc.map(a => '#' + a.map(v => Math.round(v / n).toString(16).padStart(2, '0')).join(''));
  };
  const pairAt = {}, peakPairS = (tx, ty) => pairAt[ty * TW + tx] || (pairAt[ty * TW + tx] = blendOver(tx, ty, peakPair));
  const peakMix = {};
  const amongPeaks = (tx, ty) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = tx + dx, y = ty + dy; if (x >= 0 && y >= 0 && x < TW && y < TH && pkIn[y * TW + x]) return true; } return false; };
  const peakPair = (tx, ty) => { const g = PROV_SOIL[regT[ty * TW + tx]]; return [g[3], g[5]]; };
  const ground = (k, tx, ty) => {
    if (k === T_SAND) return '#eac782';
    if (k === T_MARSH) return '#587653';
    tx = Math.max(0, Math.min(TW - 1, tx)); ty = Math.max(0, Math.min(TH - 1, ty));
    if (k === T_PEAK) {
      const [turf, rock] = peakPairS(tx, ty);
      return mixHex(turf, rock, bare(tx, ty));
    }
    return groundOf(k === T_GRASS ? 0 : k === T_MEADOW ? 1 : k === T_FOREST ? 2 : 3, ty * TW + tx);
  };
  // The ground a road runs over is that of the country it crosses: turf in the fields, and where it climbs through the
  // hills, theirs. (The ribbon of the road cuts the corners of the squares it is reckoned in, and what shows in those
  // corners should be the hillside, not a patch of lawn: least of all in winter, when the one is white and the other green.)
  // The same through a marsh or a wood, over sand or a water meadow: where most of what lies round a stretch of road is
  // one of those, the road lies on that, and not on a row of squares of lawn laid through it.
  const underAt = new Int8Array(TW * TH).fill(-1);
  const roadUnder = (tx, ty) => { const i = ty * TW + tx; if (underAt[i] >= 0) return underAt[i]; const of = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = at(tx + dx, ty + dy); if ((!dx && !dy) || o === T_ROAD || o === T_BRIDGE || o === T_WATER) continue; n++; of[o === T_PEAK ? T_HILL : o]++; }
    let under = T_GRASS; for (const k of [T_HILL, T_MARSH, T_FOREST, T_SAND, T_MEADOW]) if (of[k] * 2 > n) under = k;
    return (underAt[i] = under); };
  const col = (k, tx, ty) => k === T_WATER ? (deep(tx, ty) ? '#306f98' : '#3b9eac') : k === T_BRIDGE ? '#3b9eac' : tint(ground(k === T_ROAD ? roadUnder(tx, ty) : k, tx, ty), tone(tx, ty));

  const alike = (c1, c2) => { const p = parseInt(c1.slice(1), 16), q = parseInt(c2.slice(1), 16); return Math.abs((p >> 16) - (q >> 16)) <= 2 && Math.abs(((p >> 8) & 255) - ((q >> 8) & 255)) <= 2 && Math.abs((p & 255) - (q & 255)) <= 2; };
  for (let ty = 0; ty < TH; ty++) { yield; for (let tx = 0; tx < TW; tx++) {
    const k = at(tx, ty), x = tx * 10, y = ty * 10, base = col(k, tx, ty);
    R(x, y, 10, 10, base);
    if (k === T_PEAK || ((k === T_HILL || (k === T_ROAD && roadUnder(tx, ty) === T_HILL)) && amongPeaks(tx, ty))) {      // turf going over to rock a little at a time across the tile, not a tile at a time: no squares of it. Hill country that lies in a range, or up against one, is painted the same way, so that a pocket of it does not show as a square of plainer ground
      // (and where two countries meet under the mountains, each bit of ground takes its turf and its rock from one side or the other, so that their colours run together too)
      // (and the broad light and dark of the country, which goes by the tile everywhere else, is taken the same way here: from one side or the other, so that it shades off and does not step)
      const cl = (v, n) => Math.max(0, Math.min(n - 1, v));
      for (let sy = 0; sy < 5; sy++) for (let sx = 0; sx < 5; sx++) {
        const jx = cl(Math.round(tx + (sx * 2 + 1) / 10 - 0.5 + (h(tx * 5 + sx, ty * 5 + sy, 1368) - 0.5) * 1.6), TW), jy = cl(Math.round(ty + (sy * 2 + 1) / 10 - 0.5 + (h(ty * 5 + sy, tx * 5 + sx, 1369) - 0.5) * 1.6), TH), tn = tone(jx, jy), pr = peakPairS(jx, jy), pk = pr[0] + pr[1] + tn;
        const mixes = peakMix[pk] || (peakMix[pk] = [0, 1, 2, 3, 4].map(q => tint(mixHex(pr[0], pr[1], q / 4), tn)));
        const u = tx + (sx * 2 + 1) / 10 - 0.5, v = ty + (sy * 2 + 1) / 10 - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fu = u - x0, fv = v - y0;
        const f = (bareC(x0, y0) * (1 - fu) + bareC(x0 + 1, y0) * fu) * (1 - fv) + (bareC(x0, y0 + 1) * (1 - fu) + bareC(x0 + 1, y0 + 1) * fu) * fv;
        R(x + sx * 2, y + sy * 2, 2, 2, mixes[Math.round(Math.max(0, Math.min(1, f + (h(tx * 5 + sx, ty * 5 + sy, 1367) - 0.5) * 0.45)) * 4)]);
      }
    }
    for (let i = 0; i < 3; i++) R(x + Math.floor(h(tx, ty, i) * 9), y + Math.floor(h(tx, ty, i + 5) * 10), 2, 1, tint(base, i % 2 ? 0.9 : 1.1));
    // a ragged edge where one kind of ground meets another
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy], n) => {
      const o = at(tx + dx, ty + dy);
      if (o === T_ROAD || o === T_BRIDGE || k === T_ROAD || k === T_BRIDGE) return;
      if (wet(o) !== wet(k)) return;      // where land meets water the line between them is drawn all in one piece, later (the shore, below)
      const oc = col(o, tx + dx, ty + dy);
      if (o === k) {                             // the same ground in another shade: the two run together
        if (oc === base || k === T_WATER || alike(oc, base)) return;      // (nor where the two can hardly be told apart, as where one country's ground is going over to the next's a little with every tile)
        for (let i = 0; i < 7; i++) { const q = Math.floor(h(tx + i, ty, 840 + n) * 9), inn = Math.floor(h(tx, ty + i, 844 + n) * h(tx + i, ty + n, 848) * 7), sw = 1 + Math.floor(h(tx + i, ty + i, 852 + n) * 3); R(dx ? x + (dx > 0 ? 9 - inn - (sw > 1 ? 1 : 0) : inn) : x + q, dy ? y + (dy > 0 ? 9 - inn : inn) : y + q, dx ? (sw > 1 ? 2 : 1) : sw, dx ? (sw > 2 ? 2 : 1) : 1, oc); }
        return;
      }
      // the neighbour's ground comes a little way in, further in some places than others, so that no border is a ruled line
      for (let i = 0; i < 11; i++) { const q = Math.floor(h(tx, ty, 20 + n * 5 + i) * 9), inn = Math.floor(h(tx + i, ty + n, 810) * h(tx, ty + i, 811) * 8); R(dx ? x + (dx > 0 ? 8 - inn : inn) : x + q, dy ? y + (dy > 0 ? 8 - inn : inn) : y + q, 2, 2, oc); }
    });
  } }
  // The small things lying about are made, not stamped: a stone is one of eight builds in the rock of its country, a
  // log one of eight, a bush one of seven, and each takes its size and place from the spot it lies in.
  const rockPal = reg => reg === 'The Quarry Hills' ? ['#d2cbb6', '#b3ac98', '#8f8876'] : reg === 'The High Fells' ? ['#a2aab4', '#7d8692', '#646c78'] : reg === 'The Barrow Downs' ? ['#b8b4a0', '#8c8676', '#5f5a4c'] : reg === 'Blackmere' ? ['#8a8a7a', '#6a6a5c', '#4a4a40'] : reg === 'The Salt Shore' ? ['#c8c0a8', '#a39a8a', '#7d7668'] : ['#bdb8ac', '#9a958a', '#6b665c'];
  // The winter sheet reads these colours back from the finished land.
  // A steep face shows through the snow even when the grass below is buried.
  const cliffInk = new Set();
  const rocks = (x, y, tx, ty, reg) => {
    const v = q => h(tx, ty, 1200 + q), [lt, md, dk] = rockPal(reg), form = Math.floor(v(0) * 8), w = 3 + Math.floor(v(1) * 4), cx = x + 1 + Math.floor(v(2) * (8 - w)), by = y + 6 + Math.floor(v(3) * 3);
    R(cx - 1, by, w + 2, 1, 'rgba(0,0,0,.18)');
    if (form === 0) { const hh = Math.max(2, Math.round(w * 0.7)); for (let i = 0; i < hh; i++) { const ww = Math.max(1, Math.round(w * Math.sqrt(1 - Math.pow((hh - 1 - i) / hh, 2)))), ox = cx + ((w - ww) >> 1); R(ox, by - hh + i, ww, 1, i === hh - 1 ? dk : md); R(ox, by - hh + i, Math.max(1, ww >> 1), 1, lt); } }      // a boulder
    else if (form === 1) { R(cx, by - 2, w + 1, 2, md); R(cx, by - 2, w, 1, lt); R(cx + w, by - 1, 1, 1, dk); }                                                                                              // a flat slab
    else if (form === 2) { const a2 = Math.max(1, w >> 1); R(cx, by - 3, a2, 3, md); R(cx, by - 3, a2, 1, lt); R(cx + a2 + 1, by - 2, w - a2, 2, md); R(cx + a2 + 1, by - 2, w - a2, 1, lt); R(cx + a2, by - 2, 1, 2, dk); }      // one split by frost
    else if (form === 3) for (let q = 0; q < 3; q++) { const sx = cx + q * 2, sy = by - 2 - (q % 2); R(sx, sy, 2, 2, q % 2 ? md : dk); R(sx, sy, 1, 1, lt); }                                                // three small ones
    else if (form === 4) { const hh = 4 + Math.floor(v(4) * 3); R(cx + 1, by - hh, 2, hh, md); R(cx + 1, by - hh, 1, hh, lt); R(cx + 1 + (v(5) > 0.5 ? 1 : 0), by - hh - 1, 1, 1, md); }                      // one standing on end
    else if (form === 5) { R(cx, by - 3, w, 3, md); R(cx + 1, by - 4, Math.max(1, w - 2), 1, md); R(cx, by - 3, Math.max(1, w >> 1), 1, lt); R(cx + (w >> 1), by - 4, Math.max(1, w >> 1), 2, '#6f8a4a'); R(cx + w - 1, by - 2, 1, 2, dk); }      // under moss
    else if (form === 6) { R(cx, by - 3, w, 3, md); R(cx + 1, by - 4, Math.max(1, w - 2), 1, lt); R(cx + w - 1, by - 3, 1, 3, dk); for (let q = 0; q < 2; q++) R(cx + 1 + Math.floor(v(6 + q) * (w - 1)), by - 3 + q, 1, 1, q ? '#d8a040' : '#d0d0a8'); }      // spotted with lichen
    else { R(cx, by - 2, w, 2, md); R(cx, by - 2, w - 1, 1, lt); R(cx + 1, by - 3, 2, 1, md); R(cx + w + 1, by - 1, 1, 1, dk); R(cx - 1, by - 1, 1, 1, md); }                                                 // broken small
  };
  const logs = (x, y, tx, ty, pal) => {
    const v = q => h(tx, ty, 1220 + q), [bk, lt, ct] = pal, form = Math.floor(v(0) * 8), len = 4 + Math.floor(v(1) * 5), lx = x + Math.floor(v(2) * (10 - len)), ly = y + 5 + Math.floor(v(3) * 3), end = v(4) > 0.5 ? len - 1 : 0;
    if (form === 1) { for (let q = 0; q < len; q++) R(lx + q, ly - Math.floor(q / 2), 1, 2, q % 3 ? bk : lt); R(lx, ly + 2, len, 1, 'rgba(0,0,0,.14)'); return; }                 // lying aslant
    if (form === 7) { R(lx, ly, len, 2, bk); R(lx, ly, len, 1, lt); for (let q = 0; q < 5; q++) R(lx + 1 + q, ly - 2 + q, 1, 2, q % 2 ? bk : lt); return; }                         // two, one across the other
    R(lx, ly + 2, len + 1, 1, 'rgba(0,0,0,.16)'); R(lx, ly, len, 2, bk); R(lx, ly, len, 1, lt); R(lx + end, ly, 1, 2, ct);
    if (form === 2) { R(lx + 2, ly - 2, 1, 2, bk); if (len > 5) R(lx + len - 3, ly - 1, 1, 1, bk); }                                                                                 // the stubs of its boughs still on it
    else if (form === 3) R(lx + end, ly, 1, 2, '#2a1c14');                                                                                                                             // hollow
    else if (form === 4) R(lx + 1, ly, Math.max(2, len - 3), 1, '#6f8a4a');                                                                                                           // mossed over
    else if (form === 5) for (let q = 0; q < 3; q++) R(lx + 1 + q * 2, ly + 1, 1, 1, q % 2 ? '#e8b060' : '#d8742a');                                                               // brackets of fungus along it
    else if (form === 6) { const sx = lx + len + 3 > x + 10 ? lx - 3 : lx + len + 1; R(sx, ly - 1, 2, 3, bk); R(sx, ly - 1, 2, 1, ct); }                                              // and the stump it came off
  };
  const shrub = (x, y, tx, ty) => {
    const v = q => h(tx, ty, 1240 + q), form = Math.floor(v(0) * 7), w = 3 + Math.floor(v(1) * 4), hh = 2 + Math.floor(v(2) * 3), bx = x + Math.floor(v(3) * (9 - w)), by = y + 8;
    provBush(R, bx, by, form === 4 ? w + 2 : w, hh, form, se);
  };
  // A hill: a rounded body lit from the north-west. The light is worked out along each row of it, so that the
  // brow is bright, the flank falls through two middle tones into shade on the south-east, and the foot is dark;
  // the lines between the tones are broken, not ruled. It throws a soft shadow down and to the right, and has
  // no outline: its foot runs out into the ground. sh is its build: dome 0, ridge 1, cone 2, tor 3, table 4, scarp 5.
  const hillMound = (cx, cy, rx, ry, sh, pal, rk, t, gc) => {
    // its colours are the ground's own, lifted where the light falls and lowered where it does not, with only a little of the hill country's hue: a hill is the same turf as the land it rises from
    const body = gc ? mixHex(tint(pal[0], t), gc, 0.52) : tint(pal[0], t), seed = cx * 7 + cy * 13;
    const hi = mixHex(body, '#ffeabc', 0.37), lt = mixHex(body, '#ffdd95', 0.17), md = body;
    const sd = mixHex(body, '#3b3340', 0.39), dk = mixHex(body, '#2e2736', 0.57);
    const stone = rk && sh >= 3 ? provStone(...rk) : null;
    const scar = h(cx, cy, 2984), breakAt = 3 + Math.floor(h(cx, cy, 2985) * 6);
    const sry = Math.max(2, Math.round(ry * 0.4));
    for (let dy = -sry; dy <= sry; dy++) {
      const w = Math.round(rx * 0.95 * Math.sqrt(1 - (dy * dy) / (sry * sry + 0.5)));
      if (w > 0) R(cx + Math.round(rx * 0.42) - w + Math.round(dy * 0.5), cy + 1 + dy, w * 2, 1, dy < 2 ? 'rgba(36,22,31,.22)' : 'rgba(36,22,31,.10)');
    }
    for (let dy = -ry; dy <= 0; dy++) {
      const fr = (dy + ry) / Math.max(1, ry), dome = Math.sqrt(1 - (dy * dy) / (ry * ry + 0.5)), prof = sh === 2 ? 0.45 * dome + 0.55 * Math.pow(fr * 0.9 + 0.1, 0.8) : sh === 4 ? 0.7 + 0.3 * fr : sh === 1 ? 0.28 + 0.72 * dome : dome;
      const w = Math.max(1, Math.round(rx * prof + (h(seed + dy, cy, 121) - 0.5) * 1.4)), up = (1 - fr) * 0.55, j = q => (h(seed + dy, q, 1350) - 0.5) * 0.14;
      const xa = cx - w, xb = cx + w, at2 = u => Math.max(xa, Math.min(xb, Math.round(cx + u * w)));
      const x1 = at2((up - 0.5) / 0.62 + j(1)), x2 = at2((up - 0.12) / 0.62 + j(2)), x3 = at2((up + 0.34) / 0.62 + j(3)), x4 = fr > 0.72 ? at2(0.45 + (1 - fr) * 1.6 + j(4)) : xb;
      R(xa, cy + dy, xb - xa, 1, md);
      if (x1 > xa) R(xa, cy + dy, x1 - xa, 1, hi);
      if (x2 > x1) R(x1, cy + dy, x2 - x1, 1, lt);
      if (xb > x3) R(x3, cy + dy, xb - x3, 1, sd);
      if (xb > x4) R(Math.max(x3, x4), cy + dy, xb - Math.max(x3, x4), 1, dk);
      if (dy < 0 && dy > -ry) { if (x2 > xa + 1 && (dy + seed) % 2) R(x2, cy + dy, 1, 1, lt); if (x3 < xb - 1 && (dy + seed) % 2 === 0) R(x3 - 1, cy + dy, 1, 1, sd); }      // the tones broken into each other
      if (gc && fr > 0.62) { const thin = (fr - 0.62) / 0.38 * 0.5; for (let px = xa; px < xb; px += 2) if (h(px, cy + dy, 1354) < thin) R(px, cy + dy, 2, 1, gc); }      // the lower slopes thin out into the ground they stand on
      if (gc && fr > 0.25) { const eg = 1 + Math.round(fr * 2); if (h(seed, dy, 1355) > 0.4) R(xa, cy + dy, eg, 1, gc); if (h(dy, seed, 1356) > 0.4) R(xb - eg, cy + dy, eg, 1, gc); }                    // and its sides are bitten into, not cut clean
      if (dy === -ry || (dy === -ry + 1 && w > 3)) R(xa, cy + dy, Math.max(1, Math.round((xb - xa) * 0.6)), 1, hi);                                                              // the brow catching the light
      // A long ridge folds down the flank. The light catches its upper edge.
      if (sh === 1 && fr < 0.77) {
        const fold = at2(0.32 - fr * 1.36 + j(5));
        R(fold - 1, cy + dy, 2, 1, hi);
        if (fr > 0.15) R(fold + 1, cy + dy, Math.min(xb - fold - 1, Math.ceil(fr * rx * 0.48)), 1, sd);
      }
      if (sh === 4 || sh === 5) {
        const table = sh === 4, lip = table ? 1 : Math.round(ry * 0.34), down = dy + ry - lip;
        if (down < 0 || dy === 0) continue;
        const front = table ? cx - Math.round(rx * (0.3 + 0.4 * scar)) : cx + Math.round(w * (0.72 - fr));
        // Along the scarp some beds stand proud and some have fallen away.
        // Keep each joint in the same place from one row to the next.
        for (let u = Math.max(xa, front); u < xb - 1; u++) {
          const cut = u - cx + rx + (down >> 2), band = Math.floor(cut / breakAt);
          const plane = h(seed, band, 914), depth = Math.round(ry * (table ? 0.18 + plane * 0.28 : 0.31 + plane * 0.32));
          if (down >= depth || plane < 0.12) continue;
          const split = cut % breakAt === 0 && plane > 0.4;
          const light = u < cx + rx * 0.22 || plane > 0.75;
          const face = light ? stone.mid : stone.seam;
          R(u, cy + dy, 1, 1, !down ? light ? stone.edge : stone.lit
            : split ? stone.dark : down === depth - 1 ? stone.seam : face);
        }
      }
    }
    for (let q = 0, n = Math.floor(rx * ry / 12); q < n; q++) { const fy = -Math.floor(h(seed, q, 1351) * ry * 0.85), fw = Math.round(rx * Math.sqrt(1 - (fy * fy) / (ry * ry + 0.5)) * 0.8), fx = cx - fw + Math.floor(h(q, seed, 1352) * fw * 2); R(fx, cy + fy, 1 + (q % 3 === 0 ? 1 : 0), 1, fx < cx ? 'rgba(255,255,220,.13)' : 'rgba(20,30,10,.13)'); }      // turf: flecks lighter on the lit side, darker on the other
    for (let q = -rx - 2; q < rx + 3; q += 2) { const hq = h(seed, q, 1353); if (hq > 0.55) R(cx + q, cy + 1 + (hq > 0.85 ? 1 : 0), 1 + (q % 4 === 0 ? 1 : 0), 1, q > rx * 0.2 ? sd : md); }                                                                                                                                  // the foot, ragged, running out into the ground
    if (sh === 3) {
      const w = Math.max(4, Math.min(9, rx >> 1)), top = cy - ry;
      provOutcrop(R, cx - (w >> 1), top + 2, w, 3, stone);
      provOutcrop(R, cx - (w >> 1) + 1, top - 1, w - 2, 2 + (w >> 2), stone);
    }
  };
  const hillDepth = (tx, ty) => { for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) { const o = at(tx + dx, ty + dy); if (o !== T_HILL && o !== T_PEAK) return r; } return 4; };      // how far into the high ground
  const lone = [], posts = [];                                // posts: the fingerposts at the meeting of roads, stood up with everything else that stands
  const shoreD = new Uint8Array(TW * TH).fill(255);
  yield;
  { let cur = []; for (let i = 0; i < TW * TH; i++) if (L.t[i] !== T_WATER && L.t[i] !== T_BRIDGE) { shoreD[i] = 0; cur.push(i); }
    for (let d = 1; d < 10 && cur.length; d++) { yield; const nx = []; for (const i of cur) { const cx = i % TW, cy = (i - cx) / TW; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ax = cx + dx, ay = cy + dy; if (ax < 0 || ay < 0 || ax >= TW || ay >= TH) continue; const j = ay * TW + ax; if (shoreD[j] === 255) { shoreD[j] = d; nx.push(j); } } } cur = nx; } }
  // which water is the sea: whatever open water can be reached from the western edge of the map without going up a river
  yield;
  const seaM = new Uint8Array(TW * TH);
  { let cur = []; for (let ty = 0; ty < TH; ty++) if (L.t[ty * TW] === T_WATER) { seaM[ty * TW] = 1; cur.push(ty * TW); }
    while (cur.length) { const nx = []; for (const i of cur) { const cx = i % TW, cy = (i - cx) / TW; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ax = cx + dx, ay = cy + dy; if (ax < 0 || ay < 0 || ax >= TW || ay >= TH) continue; const j = ay * TW + ax; if (!seaM[j] && L.t[j] === T_WATER && shoreD[j] >= 2) { seaM[j] = 1; nx.push(j); } } } cur = nx; } }
  // How deep the water lies at each tile, shelving: how far it is from the shore, taken over the tiles round about with
  // a little noise. It is kept for the whole map, so that the colour of the water can be shaded across a tile from its
  // own depth toward its neighbours', and no square of the sea is one blue and the next another.
  const sdS = new Float32Array(TW * TH), clT = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  for (let ty = 0; ty < TH; ty++) { if (!(ty & 15)) yield; for (let tx = 0; tx < TW; tx++) { let sum = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) sum += Math.min(9, shoreD[clT(ty + dy, TH) * TW + clT(tx + dx, TW)]); sdS[ty * TW + tx] = sum / 25 + (wildNoise(tx / 4, ty / 4, 1030) - 0.5) * 1.6; } }
  // (the same between tiles: u and v in tiles, a tile's own depth at the middle of it)
  const nzT = new Float32Array(TW * TH).fill(-1), nzOf = (ax, ay) => { const i = clT(ay, TH) * TW + clT(ax, TW); return nzT[i] >= 0 ? nzT[i] : (nzT[i] = wildNoise(clT(ax, TW) / 6, clT(ay, TH) / 6, 311)); };      // how light or dark a tile of water lies (see the water, below)
  const NZ_LT = [], NZ_DK = []; for (let q = 0; q <= 18; q++) { NZ_LT.push('rgba(255,255,255,' + (q / 250).toFixed(3) + ')'); NZ_DK.push('rgba(0,20,60,' + (q / 250).toFixed(3) + ')'); }
  const sdAt = (u, v) => { const x0 = Math.floor(u), y0 = Math.floor(v), fu = u - x0, fv = v - y0, g = (ax, ay) => sdS[clT(ay, TH) * TW + clT(ax, TW)]; return (g(x0, y0) * (1 - fu) + g(x0 + 1, y0) * fu) * (1 - fv) + (g(x0, y0 + 1) * (1 - fu) + g(x0 + 1, y0 + 1) * fu) * fv; };
  const seaAt = (tx, ty) => tx < 16 || !!seaM[ty * TW + tx] || wildRegion(tx * 10 + 5, ty * 10 + 5) === 'The Salt Shore';
  const COLD = [$t('province.provMarks.the_high_fells'), $t('province.provMarks.the_barrow_downs'), $t('province.provMarks.the_quarry_hills')];
  // What a country does to its water, its marsh and its wood does not stop at the line where the country ends: a stain
  // laid on every tile to one side of that line made a stair of the colour across a lake. It is laid by how much of the
  // country a spot is (shareOf, above: none of it well outside, all of it well inside, and going over between the two
  // across a hundred paces), and across a tile a little at a time, in squares of two dots (stainOn, washOn).
  const peatAt = shareOf([$t('province.provMarks.blackmere')]), coldAt = shareOf(COLD);
  // how much of such a stain a tile has: none of it (0), all of it (1), or so much at each of its twenty-five squares
  const stainOn = (fade, x, y) => {
    const tx = Math.floor((x + 5) / 10), ty = Math.floor((y + 5) / 10); let lo = 1, hi = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = fade.of(tx + dx, ty + dy); if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi <= 0.001) return 0; if (lo >= 0.999) return 1;
    const S = new Float32Array(25); lo = 1; hi = 0;
    for (let sy = 0; sy < 5; sy++) for (let sx = 0; sx < 5; sx++) { const v = S[sy * 5 + sx] = fade(x + sx * 2 + 1, y + sy * 2 + 1); if (v < lo) lo = v; if (v > hi) hi = v; }
    return hi <= 0 ? 0 : lo >= 1 ? 1 : S;
  };
  // and the stain laid on the tile, as strong at each square as that says: in sixteen strengths, a square here and there
  // a step up or down from what it should be, so that the steps do not show as bands
  const washStep = (S, x, y, sx, sy) => (S === 1 ? 16 : Math.max(0, Math.min(16, Math.round(S[sy * 5 + sx] * 16 + (h(x + sx * 2, y + sy * 2, 1933) - 0.5) * 0.9))));
  const washOn = (x, y, rgb, a0, S) => {
    if (S === 0) return;
    if (S === 1) { R(x, y, 10, 10, `rgba(${rgb},${a0})`); return; }
    for (let sy = 0; sy < 5; sy++) { let from = 0, was = 0;
      for (let sx = 0; sx <= 5; sx++) { const q = sx < 5 ? washStep(S, x, y, sx, sy) : 0; if (q !== was) { if (was) R(x + from * 2, y + sy * 2, (sx - from) * 2, 2, `rgba(${rgb},${(a0 * was / 16).toFixed(3)})`); from = sx; was = q; } } }
  };
  // A patch of something on the ground (mud in a marsh, a burn in a wood, shingle on a beach) is so many tiles of it, but
  // it is not laid by the tile. How much of it a spot has is taken between the middles of the tiles round it, a little
  // unevenly: so a patch is a blot with a soft edge, which keeps inside its own tiles, and two tiles of it side by side
  // run together. (has: whether a tile is one of the patch. It is laid on each tile for itself, the tile beside the
  // patch too, which has a corner of it where two of the patch's tiles meet round it.)
  const nineOf = (tx, ty, has) => { const g = []; let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = has(tx + dx, ty + dy) ? 1 : 0; g.push(v); n += v; } g.n = n; return g; };
  const amid = (g, px, py) => { const u = px / 10 + 0.5, v = py / 10 + 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fu = u - x0, fv = v - y0; return (g[y0 * 3 + x0] * (1 - fu) + g[y0 * 3 + x0 + 1] * fu) * (1 - fv) + (g[y0 * 3 + 3 + x0] * (1 - fu) + g[y0 * 3 + 4 + x0] * fu) * fv; };      // (px, py: a spot of the middle tile of the nine, 0 to 10 each way)
  const softIn = (x, y, tx, ty, has, rgb, a0, seed) => {
    const g = nineOf(tx, ty, has); if (!g.n) return;
    if (g.n === 9) { R(x, y, 10, 10, `rgba(${rgb},${a0})`); return; }
    for (let sy = 0; sy < 5; sy++) { let from = 0, was = 0;
      for (let sx = 0; sx <= 5; sx++) { let q = 0; if (sx < 5) { const t = Math.max(0, Math.min(1, (amid(g, sx * 2 + 1, sy * 2 + 1) + (wildNoise((x + sx * 2) / 5, (y + sy * 2) / 5, seed) - 0.5) * 0.3 - 0.5) / 0.3)); q = Math.round(t * t * (3 - 2 * t) * 8); }
        if (q !== was) { if (was) R(x + from * 2, y + sy * 2, (sx - from) * 2, 2, `rgba(${rgb},${(a0 * was / 8).toFixed(3)})`); from = sx; was = q; } } }
  };
  // (and the same for standing water, which has an edge: at each dot all of it or none, a darker rim to it, and lighter out in the middle. cols: rim, water, the middle.)
  const poolIn = (x, y, tx, ty, has, cols, seed) => {
    const g = nineOf(tx, ty, has); if (!g.n) return;
    for (let py = 0; py < 10; py++) { let from = 0, was = null;
      for (let px = 0; px <= 10; px++) { let c = null; if (px < 10) { const F = g.n === 9 ? 1 : amid(g, px + 0.5, py + 0.5) + (wildNoise((x + px) / 4, (y + py) / 4, seed) - 0.5) * 0.24; c = F > 0.84 ? cols[2] : F > 0.6 ? cols[1] : F > 0.5 ? cols[0] : null; }
        if (c !== was) { if (was) R(x + from, y + py, px - from, 1, was); from = px; was = c; } } }
  };
  // The colour of water so deep, in that country: blue, darker as it shelves, the bottom showing green through the
  // shallows, and going dark over the deeps. (pe, co: how much of Blackmere's peat is in it, and of the cold of the high
  // ground, from none to all: see shareOf. The peat hides the bottom. stained: with the two of them laid on as well; where
  // a whole tile of water is painted they are laid over it afterwards.)
  const waterRGB = (depth, sea, pe, co, stained) => {
    const dt = Math.max(0, Math.min(1, (depth - 1.7) / 2.4)), c = sea ? [33 - 18 * dt, 151 - 67 * dt, 175 - 43 * dt] : [20 - 10 * dt, 143 - 69 * dt, 154 - 50 * dt], mix = (r, g, b2, f) => { c[0] += (r - c[0]) * f; c[1] += (g - c[1]) * f; c[2] += (b2 - c[2]) * f; };
    if (depth < 1.6) { const f = Math.min(1, (1.6 - depth) / 1.2) * (sea ? 0.56 : 0.45) * (1 - pe); mix(120, 224, 203, f); }
    else if (depth > 2.6) mix(8, 24, 70, Math.min(0.26, (depth - 2.6) * 0.05));
    if (stained) { mix(58, 62, 28, 0.32 * pe); if (!sea) mix(214, 228, 242, 0.14 * co); }
    return c;
  };
  const hexOf = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const waterHexes = {};      // (in steps of a quarter, and of an eighth of the peat and the cold, so that the colours stay few)
  const waterHex = (depth, sea, pe, co, stained) => { const q = Math.round(Math.max(0, Math.min(9.5, depth)) * 4), p8 = Math.round(pe * 8), c8 = stained && !sea ? Math.round(co * 8) : 0, key = q + (sea ? 's' : 'f') + p8 + (stained ? 't' : 'u') + c8; return waterHexes[key] || (waterHexes[key] = hexOf(waterRGB(q / 4, sea, p8 / 8, c8 / 8, stained))); };
  // ---- the roads, each laid as one ribbon ----
  // A road is not a row of squares. The middle of each stretch is drawn a little toward its neighbours, so that a road
  // climbing across the grain of the map runs straight up the slant instead of in steps, and a corner is rounded; then
  // the whole is laid as one band of even width, with a darker verge where the wheels have not been.
  const isRd = k => k === T_ROAD || k === T_BRIDGE;
  // The dust of the road changes with the soil on either hand. The paving at the
  // gate and the timber where it reaches a bridge have colours of their own.
  const roadCol = (tx, ty) => {
    if (at(tx, ty) === T_BRIDGE) return '#946439';
    if (Math.hypot(tx - tx0, ty - ty0) < 9) return '#c4b398';
    return tint(groundOf(4, ty * TW + tx), 0.97 + h(tx, ty, 1081) * 0.06);
  };
  const midCache = new Map();
  const roadMid = (tx, ty) => {
    const key = ty * TW + tx; if (midCache.has(key)) return midCache.get(key);
    let sx = tx * 10 + 5, sy = ty * 10 + 5, n = 1, held = at(tx, ty) !== T_ROAD || Math.hypot(tx - tx0, ty - ty0) < 9;
    const nb = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isRd(at(tx + dx, ty + dy))) { nb.push([dx, dy]); if (at(tx + dx, ty + dy) === T_BRIDGE) held = true; }
    if (!held && nb.length >= 2) for (const [dx, dy] of nb) { sx += (tx + dx) * 10 + 5; sy += (ty + dy) * 10 + 5; n++; }      // it stays square to a bridge, in the paved streets, and at its own end
    const c = [Math.round(sx / n), Math.round(sy / n), held || nb.length < 2 ? 1 : 0]; midCache.set(key, c); return c;
  };
  const mid1 = roadMid, mid2Cache = new Map();
  // eased once more along the road: each stretch drawn toward where its neighbours have already been drawn to
  const roadMid2 = (tx, ty) => {
    const key = ty * TW + tx; if (mid2Cache.has(key)) return mid2Cache.get(key);
    const c0 = mid1(tx, ty); let sx = c0[0] * 2, sy = c0[1] * 2, n = 2;
    if (!c0[2]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isRd(at(tx + dx, ty + dy))) { const q = mid1(tx + dx, ty + dy); sx += q[0]; sy += q[1]; n++; }
    const c = [Math.round(sx / n), Math.round(sy / n)]; mid2Cache.set(key, c); return c;
  };
  const isLane = (tx, ty) => !!(L.lane && L.lane[ty * TW + tx]);
  yield;
  let roadBand = null;      // (kept for the snow, which lies thin on a road and must know where the road really runs: see the end of this function)
  { const PW = TW * 10, PH = TH * 10, band = roadBand = new Uint8Array(PW * PH);      // every pixel the roads cover: 1 a road, 2 a lane
    let thin = false;
    const px1 = (x, y, w, hh, c) => { R(x, y, w, hh, c); const v = thin ? 2 : 1; for (let yy = Math.max(0, y); yy < Math.min(PH, y + hh); yy++) for (let xx = Math.max(0, x); xx < Math.min(PW, x + w); xx++) band[yy * PW + xx] = v; };
    const stamp = (px, py, c) => { if (thin) { px1(px - 1, py - 2, 3, 4, c); px1(px - 2, py - 1, 4, 3, c); } else { px1(px - 3, py - 5, 6, 10, c); px1(px - 5, py - 3, 10, 6, c); } };
    const run = (ax, ay, bx, by, c1, c2) => { const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1); for (let i = 0; i <= n; i++) stamp(Math.round(ax + (bx - ax) * i / n), Math.round(ay + (by - ay) * i / n), i * 2 < n ? c1 : c2); };
    const shade = (tx, ty) => isLane(tx, ty) ? tint(roadCol(tx, ty), 0.92) : roadCol(tx, ty);
    for (let ty = 0; ty < TH; ty++) { yield; for (let tx = 0; tx < TW; tx++) {
      if (at(tx, ty) !== T_ROAD) continue;
      const A = roadMid2(tx, ty), laneA = isLane(tx, ty), cA = shade(tx, ty); let any = false;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]]) {
        const o = at(tx + dx, ty + dy); if (!isRd(o)) continue; any = true;
        if (o === T_BRIDGE) { if (!dx || !dy) { thin = false; run(A[0], A[1], A[0] + dx * 5, A[1] + dy * 5, cA, cA); } continue; }      // to the edge of its own tile, where the bridge takes it up
        if (dx < 0 && dy <= 0 || (dx === 0 && dy < 0) || (dx > 0 && dy < 0)) continue;                                               // each pair once
        const B = roadMid2(tx + dx, ty + dy); thin = laneA || isLane(tx + dx, ty + dy);
        run(A[0], A[1], B[0], B[1], cA, shade(tx + dx, ty + dy)); thin = false;
      }
      if (!any) { thin = laneA; stamp(A[0], A[1], cA); thin = false; }
    } }
    // The edge. No line is ruled between a road and the country it crosses: here the grass has crept a little way onto
    // it, there the dust has spread a little way off it, and now and then a tuft stands right at the wheel-mark. Paved
    // streets by the town keep a clean edge.
    const tileOf = (x, y) => [Math.floor(x / 10), Math.floor(y / 10)];
    const groundAt = (x, y) => { const [tx, ty] = tileOf(x, y), k = at(tx, ty); return col(k === T_BRIDGE ? T_GRASS : k, tx, ty); };
    for (let y = 1; y < PH - 1; y++) { if (!(y & 15)) yield; for (let x = 1; x < PW - 1; x++) {
      const i = y * PW + x, v = band[i];
      if (v) {
        if (band[i - 1] && band[i + 1] && band[i - PW] && band[i + PW]) continue;      // not on the edge
        const [tx, ty] = tileOf(x, y); if (Math.hypot(tx - tx0, ty - ty0) < 9 || wet(at(tx, ty)) || at(tx, ty) === T_BRIDGE) continue;
        const r = h(x, y, 1701);
        if (r < (v === 2 ? 0.31 : 0.29)) R(x, y, 1, 1, groundAt(x, y));
        else if (r > 0.95) {
          R(x, y, 1, 1, '#486331');
          R(x, y - 1, 1, 1, h(x, y, 1702) > 0.5 ? '#acc359' : '#8ba84c');
        } else if (r > 0.82) R(x, y, 1, 1, tint(roadCol(tx, ty), 0.89));
      } else if (band[i - 1] || band[i + 1] || band[i - PW] || band[i + PW]) {
        const [tx, ty] = tileOf(x, y), k = at(tx, ty); if (wet(k) || k === T_BRIDGE || Math.hypot(tx - tx0, ty - ty0) < 9) continue;
        const r = h(x, y, 1703), lane2 = (band[i - 1] | band[i + 1] | band[i - PW] | band[i + PW]) === 2;
        if (r < (lane2 ? 0.16 : 0.3)) { let rx = tx, ry = ty; if (!isRd(k)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (isRd(at(tx + dx, ty + dy))) { rx = tx + dx; ry = ty + dy; break; } R(x, y, 1, 1, tint(roadCol(rx, ry), r < 0.1 ? 0.9 : 0.97)); }      // dust beyond the edge of it
      }
    } }
  }
  const zq = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(((v - 0.5) * 2.4 + 0.5) * n)));      // which of n kinds a stretch of country is
  // The line the shore is drawn by (see the shore, below, where it is used: wv says how wet each tile is). It stands here
  // because the sand is painted before the shore, and lies wet along the same line.
  let lieX = NaN, lieY = NaN, lieU = 0, lieV = 0;      // (the spot last asked about, and where it was carried to: asked about again at once, of other ground, it is not worked out twice)
  const lieOf = wv => (px, py) => {      // more than nothing: water
    if (px !== lieX || py !== lieY) {
    // (It is carried aside by three swings together, a long one, a middling one and a short. They were two, and small:
    // the line was seldom more than a dot and a half from where the tiles had it, and a straight reach of coast, fifty
    // paces of it on the Salt Shore, stayed as good as ruled. They are larger now, two or three dots as a rule, and held
    // in as they grow: however the three fall together the line is never carried more than 0.37 of a tile, whichever
    // way. That is the most it can be for the middle of a tile never to come out on the wrong side of the line, even
    // at a corner with water on three sides of it; so nobody stands further into the water than its edge.)
    const wu = (wildNoise(px / 34, py / 34, 1901) - 0.5) * 0.88 + (wildNoise(px / 15, py / 15, 1905) - 0.5) * 0.64 + (wildNoise(px / 7, py / 7, 1903) - 0.5) * 0.32, wv2 = (wildNoise(px / 34, py / 34, 1902) - 0.5) * 0.88 + (wildNoise(px / 15, py / 15, 1906) - 0.5) * 0.64 + (wildNoise(px / 7, py / 7, 1904) - 0.5) * 0.32;
    // (And a fourth, which is not left to chance: a slow swell along the shore, some fifty paces from crest to crest, so
    // that where the other three all happen to lie flat together a straight reach still goes in and out.)
    const su = wu + 0.24 * Math.sin(py / 8 + px * 0.045), sv = wv2 + 0.24 * Math.sin(px / 8 + py * 0.045 + 2);      // (its crests lie a little aslant, so that they do not run in rows)
    const far = Math.hypot(su, sv), held = far > 1e-6 ? 0.37 * Math.tanh(far / 0.3) / far : 1;
    lieX = px; lieY = py; lieU = px / 10 - 0.5 + su * held; lieV = py / 10 - 0.5 + sv * held;
    }
    const u = lieU, v = lieV, x0 = Math.floor(u), y0 = Math.floor(v), fu = u - x0, fv = v - y0;
    return (wv(x0, y0) * (1 - fu) + wv(x0 + 1, y0) * fu) * (1 - fv) + (wv(x0, y0 + 1) * (1 - fu) + wv(x0 + 1, y0 + 1) * fu) * fv - 0.46;
  };
  // How wet the ground lies beside water: the share of the tiles round a tile that are water (wetB), read between the
  // tiles along that same wandering line (lieB). It is for the sand, which is dark where the last wave ran up it.
  const wetB = new Float32Array(TW * TH);
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (L.t[clT(ty + dy, TH) * TW + clT(tx + dx, TW)] === T_WATER) n++; wetB[ty * TW + tx] = n / 9; }
  const lieB = lieOf((ax, ay) => wetB[clT(ay, TH) * TW + clT(ax, TW)]);
  // What sort of marsh each tile of marsh is (as the marsh has it, below), known before any of it is painted: 0 a mere of
  // open water, 1 a reedbed, 2 a mudflat, 3 a carr, 4 a sedge moor, 5 a quaking bog, 6 a salting, 7 plain marsh (and what
  // is not marsh, -1). The meres are the marsh's own pools (mereT).
  const marshK = new Int8Array(TW * TH).fill(-1), mereT = new Uint8Array(TW * TH);
  for (let i = 0; i < TW * TH; i++) { if (L.t[i] !== T_MARSH) continue; const ax = i % TW, ay = (i - ax) / TW, salt = ax < 30 || wildRegion(ax * 10 + 5, ay * 10 + 5) === 'The Salt Shore'; marshK[i] = h(ax, ay, 1041) < 0.7 ? (salt ? 6 : zq(wildNoise(ax / 7, ay / 7, 1040), 6)) : 7; if (marshK[i] === 0) mereT[i] = 1; }
  const marshIs = q => (ax, ay) => marshK[clT(ay, TH) * TW + clT(ax, TW)] === q;
  const shingleAt = (ax, ay) => { if (at(ax, ay) !== T_SAND) return false; const v = h(ax, ay, 330), s2 = h(ax, ay, 986); return v <= 0.718 && v >= 0.07 && s2 < 0.75 && zq(wildNoise(ax / 6, ay / 6, 985), 5) === 1; };      // a tile of sand that is a beach of shingle (as the sand has it, below)
  // Their water is darker in Blackmere, and goes over to that across the border like everything else the country does
  // to its water (see shareOf). Three colours: the rim, the water, and the light on it.
  const POOLS = [['#3d5a52', '#4f7470', '#7a9a98'], ['#34504a', '#44665e', '#6a8a82']], poolSet = {};
  const poolCols = (x, y) => { const q = Math.round(peatAt(x + 5, y + 5) * 8); return poolSet[q] || (poolSet[q] = POOLS[0].map((c, i) => mixHex(c, POOLS[1][i], q / 8))); };
  // Where a pool lies against a lake or the river it is one water with it (the shore draws no line between them), and
  // the one colour goes over to the other across the join, half and half where they meet: not the pool's dark water up
  // to the side of a square and the lake's blue beyond it. (lakeShare: how much of the lake's colour a spot has, by how
  // far it is past the join, into the lake or back into the pool: never more than a tile either way.)
  let nearD = 0;
  const rgbOf = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255); };
  const roundOf = (tx, ty, ok) => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const ax = tx + dx, ay = ty + dy; if ((dx || dy) && ax >= 0 && ay >= 0 && ax < TW && ay < TH && ok(ay * TW + ax)) out.push(ay * TW + ax); } return out; };      // the tiles round a tile that will do
  const nearestOf = (list, cx, cy) => { let bj = -1; nearD = 1e9; for (const j of list) { const ax = (j % TW) * 10, ay = ((j - j % TW) / TW) * 10, d = Math.hypot(Math.max(ax - cx, 0, cx - ax - 10), Math.max(ay - cy, 0, cy - ay - 10)); if (d < nearD) { nearD = d; bj = j; } } return bj; };      // which of them is nearest a spot (and how far: nearD)
  const lakeShare = (past, cx, cy) => { const r = 8 + (wildNoise(cx / 12, cy / 12, 1942) - 0.5) * 4, t = Math.max(0, Math.min(1, (past + r) / (2 * r))); return t * t * (3 - 2 * t); };
  const lakeCols = new Map(), lakeCol = j => { let o = lakeCols.get(j); if (!o) { const ax = j % TW, ay = (j - ax) / TW, hex = hexOf(waterRGB(sdS[j], seaAt(ax, ay), peatAt(ax * 10 + 5, ay * 10 + 5), coldAt(ax * 10 + 5, ay * 10 + 5), true)); lakeCols.set(j, o = { hex, rgb: rgbOf(hex) }); } return o; };      // the colour of a tile of open water, taken as one
  const lakeInto = (tx, ty, x, y) => {      // on a pool: the lake's colour, coming a little way into it
    const waters = roundOf(tx, ty, j => L.t[j] === T_WATER); if (!waters.length) return;
    for (let sy = 0; sy < 5; sy++) for (let sx = 0; sx < 5; sx++) { const cx = x + sx * 2 + 1, cy = y + sy * 2 + 1, j = nearestOf(waters, cx, cy), q = Math.round(lakeShare(-nearD, cx, cy) * 16); if (q > 0) R(x + sx * 2, y + sy * 2, 2, 2, `rgba(${lakeCol(j).rgb},${(q / 16).toFixed(3)})`); }
  };
  const poolInto = (tx, ty, x, y) => {      // on the lake: the pool's colour, going a little way out into it
    const meres = roundOf(tx, ty, j => mereT[j]); if (!meres.length) return;
    for (let sy = 0; sy < 5; sy++) for (let sx = 0; sx < 5; sx++) { const cx = x + sx * 2 + 1, cy = y + sy * 2 + 1, j = nearestOf(meres, cx, cy), q = Math.round((1 - lakeShare(nearD, cx, cy)) * 16); if (q > 0) R(x + sx * 2, y + sy * 2, 2, 2, `rgba(${rgbOf(poolCols((j % TW) * 10, ((j - j % TW) / TW) * 10)[1])},${(q / 16).toFixed(3)})`); }
  };
  for (let ty = 0; ty < TH; ty++) { yield; for (let tx = 0; tx < TW; tx++) {
    const k = at(tx, ty), a = h(tx, ty, 40), b = h(tx, ty, 41); let x = tx * 10, y = ty * 10;
    if (k === T_ROAD || k === T_BRIDGE) {
      const dTown = Math.hypot(tx - tx0, ty - ty0), paved = k === T_ROAD && dTown < 9;
      const rreg = REG_NAMES[regT[ty * TW + tx]];
      const road = roadCol(tx, ty);
      if (k === T_BRIDGE) {                    // under a crossing the water runs on, and the bank comes raggedly down to it; the bridge itself is laid afterwards, in one piece
        for (let q = 0; q < 3; q++) R(x + Math.floor(h(tx, ty, 312 + q) * 7), y + 1 + Math.floor(h(tx, ty, 316 + q) * 8), 2 + Math.floor(h(tx, ty, 320 + q) * 3), 1, '#8fc3e0');
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy], sd) => {
          const o = at(tx + dx, ty + dy); if (o === T_WATER || o === T_BRIDGE) return;
          const oc = col(o === T_ROAD ? T_GRASS : o, tx + dx, ty + dy);
          for (let q = 0; q < 5; q++) { const at0 = q * 2, dep = 1 + Math.floor(h(tx, ty, 1520 + sd * 8 + q) * 3); if (dx) R(dx > 0 ? x + 10 - dep : x, y + at0, dep, 2, q % 3 === 2 ? '#bfae78' : oc); else R(x + at0, dy > 0 ? y + 10 - dep : y, 2, dep, q % 3 === 2 ? '#bfae78' : oc); }
        });
      } else {
      { const c = roadMid2(tx, ty); x += c[0] - (tx * 10 + 5); y += c[1] - (ty * 10 + 5); }      // the ribbon is laid already (below): what lies on it follows where it runs
      if (isLane(tx, ty)) {
        const u = x + 4 + Math.floor(b * 2);
        if (a > 0.72) { R(u, y + 5, 1, 1, '#626c32'); R(u, y + 4, 1, 1, '#98ad4e'); }
        else if (a < 0.26) { R(u, y + 5, 1, 1, tint(road, 0.79)); R(u, y + 4, 1, 1, tint(road, 1.32)); }
        continue;
      }
      if (!paved && dTown >= 9) {
        const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isRd(at(tx + dx, ty + dy))).length, lanes = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isLane(tx + dx, ty + dy));
        if (ways >= 3 && !lanes && h(tx, ty, 1601) > 0.25 && ![[1, 0], [0, 1]].some(([dx, dy]) => isRd(at(tx + dx, ty + dy)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([ex, ey]) => isRd(at(tx + dx + ex, ty + dy + ey))).length >= 3))
          posts.push({ y: ty * 10 + 9, d: () => { const sx = tx * 10 + (h(tx, ty, 1602) > 0.5 ? 9 : -1), sy = ty * 10; R(sx - 1, sy + 8, 4, 1, 'rgba(0,0,0,.2)'); R(sx, sy - 3, 1, 12, '#4a3620'); R(sx - 4, sy - 2, 5, 2, '#b89a64'); R(sx - 5, sy - 1, 1, 1, '#b89a64'); R(sx + 1, sy + 1, 5, 2, '#a88a54'); R(sx + 6, sy + 2, 1, 1, '#a88a54'); R(sx - 3, sy - 2, 3, 1, '#d4b884'); R(sx, sy - 4, 1, 1, '#6b4f2c'); } });      // a fingerpost where the ways part: one board to each
      }
      }
      if (k === T_ROAD && !paved) {
        const vert = at(tx, ty - 1) === T_ROAD || at(tx, ty + 1) === T_ROAD || at(tx, ty - 1) === T_BRIDGE || at(tx, ty + 1) === T_BRIDGE, r1 = h(tx, ty, 1082), r2 = h(tx, ty, 1083);
        if (rreg === 'Blackmere') {      // short logs across the road, their ends sunk in the mud
          const across = isRd(at(tx - 1, ty)) || isRd(at(tx + 1, ty));
          const slant = vert || across ? 0 : isRd(at(tx + 1, ty + 1)) || isRd(at(tx - 1, ty - 1)) ? 1 : -1;
          for (let i = 1; i < 10; i += slant ? 2 : 3) {
            const u = 1 + Math.floor(h(tx + i, ty, 3068) * 2);
            if (slant) {
              for (let q = -2; q <= 2; q++) {
                const px = x + (slant > 0 ? i : 9 - i) + q, py = y + i - slant * q;
                if (roadBand[py * TW * 10 + px] !== 1) continue;
                R(px, py - 1, 1, 1, q === -2 ? '#e0b371' : '#bc8c53'); R(px, py, 1, 1, '#69452a');
              }
            } else if (vert) { R(x + u, y + i, 9 - u, 1, '#65452b'); R(x + u, y + i - 1, 7 - u, 1, '#ba8852'); }
            else { R(x + i, y + u, 1, 9 - u, '#65452b'); R(x + i - 1, y + u, 1, 7 - u, '#ba8852'); }
          }
        }
        else if (rreg === 'The High Fells') { for (let q = 0; q < 2 + Math.floor(r1 * 2); q++) { const sx = x + 2 + Math.floor(h(tx, ty, 1084 + q) * 5), sy = y + 2 + Math.floor(h(tx, ty, 1088 + q) * 5); R(sx, sy, 2, 1, '#c4c8cc'); R(sx, sy + 1, 2, 1, '#7a7e84'); } }                                                                                          // a track over bare rock
        else if (rreg === 'The Long Meadows') { for (let i = 0; i < 10; i += 2) if (h(tx + i, ty, 1092) > 0.3) { if (vert) R(x + 4 + (i % 4 ? 1 : 0), y + i, 1, 2, '#8aa652'); else R(x + i, y + 4 + (i % 4 ? 1 : 0), 2, 1, '#8aa652'); } }                                                                              // two ruts, and grass down the middle
        else if (rreg === 'Greywood') { for (let q = 0; q < 3; q++) R(x + 2 + Math.floor(h(tx, ty, 1084 + q) * 6), y + 2 + Math.floor(h(tx, ty, 1088 + q) * 6), 1, 1, ['#b45f2c', '#d4a43a', '#6b4f2c'][q]); if (r1 > 0.85) R(x + 2, y + 4 + Math.floor(r2 * 2), 5, 1, '#5a4326'); }                                              // leaves down on it, and a root across
        else if (rreg === 'The Salt Shore') { R(x + 2 + Math.floor(r1 * 3), y + 3 + Math.floor(r2 * 4), 3, 1, '#ead8a4'); if (r1 > 0.7) R(x + 3 + Math.floor(r2 * 4), y + 5, 1, 1, '#f4ece0'); }                                                                                                                              // sand, and a shell trodden in
        else if (rreg === 'The Quarry Hills') { for (let q = 0; q < 3; q++) R(x + 2 + Math.floor(h(tx, ty, 1084 + q) * 6), y + 2 + Math.floor(h(tx, ty, 1088 + q) * 6), 1, 1, '#f2eee2'); }      // pale chippings from the stone carts
        else if (rreg === 'The Barrow Downs') { if (r1 > 0.5) { R(x + 2 + Math.floor(r2 * 3), y + 3 + Math.floor(r1 * 10) % 3, 3, 2, '#e6e2d2'); } }                                                                                                                                                                      // the chalk showing through
        const e = h(tx, ty, 45);
        if (e > 0.94) { R(x + 3, y + 4, 4, 2, '#8fa8b8'); R(x + 4, y + 4, 2, 1, '#b8ccd8'); }                                                           // a puddle
        else if (e > 0.88 && dTown > 40) { R(x + 4, y + 2 + Math.floor(b * 4), 1, 2, '#8a9a4a'); R(x + 5, y + 4 + Math.floor(a * 3), 1, 2, '#93a85c'); }      // grass coming up the middle, far from anywhere
        else if (e > 0.85) { R(x + 2 + Math.floor(b * 4), y + 3 + Math.floor(a * 3), 2, 1, '#a39a8a'); R(x + 5, y + 6, 1, 1, '#8f8676'); }                 // stones kicked loose
        if (h(tx, ty, 44) > 0.975) {            // a milestone: tall or stubby, square or round-topped, leaning, mossed, or down
          const m1 = h(tx, ty, 615), m2 = h(tx, ty, 616), mh = 3 + Math.floor(m1 * 3), side = m2 > 0.5 ? 8 : 0;
          if (m1 > 0.9) { R(x + side - (side ? 2 : 0), y + 5, 4, 2, '#c9c3ae'); R(x + side - (side ? 2 : 0), y + 5, 4, 1, '#e4dfcd'); }
          else { R(x + side, y + 6 - mh, 2, mh, '#c9c3ae'); R(x + side, y + 6 - mh, 1, mh, '#e4dfcd'); if (m2 > 0.75 || m2 < 0.25) R(x + side, y + 5 - mh, 2, 1, '#b5af9b'); if (m1 < 0.3) R(x + side, y + 5, 2, 1, '#6f8a4a'); if (m1 > 0.6) R(x + side + 1, y + 7 - mh, 1, 1, '#8f8876'); }
        }
        else if (h(tx, ty, 46) > 0.992) {       // a wayside altar: its own roof, its own god, something left on it
          const m1 = h(tx, ty, 617), m2 = h(tx, ty, 618), roof = m1 > 0.66 ? '#b8553a' : m1 > 0.33 ? '#8a6a3a' : '#c9c3ae';
          R(x, y + 2, 3, 5, '#d8d2c0'); R(x - 1, y + 1, 5, 1, roof); if (m1 > 0.5) R(x, y, 3, 1, roof);
          R(x + 1, y + 4, 1, 2, m2 > 0.6 ? '#e2702a' : m2 > 0.3 ? '#c9a21e' : '#5a8a46'); if (m2 > 0.5) R(x + 3, y + 6, 1, 1, '#c23b2e');
        }
      }
    } else if (k === T_WATER) {
      const dp = deep(tx, ty), nz = nzOf(tx, ty), reg = wildRegion(x + 5, y + 5), sea = tx < 16 || reg === 'The Salt Shore' || !!seaM[ty * TW + tx];
      const Sp = stainOn(peatAt, x, y), Sc = sea ? 0 : stainOn(coldAt, x, y), even = Sp === 0 || Sp === 1, peC = even ? Sp : Sp[12];      // how much of the peat and of the cold this water has, square by square (see shareOf)
      const sd = Math.min(9, shoreD[ty * TW + tx]);
      const sdA = sdS[ty * TW + tx];      // the depth, smoothed, so that it shelves and does not step
      // Its colour is shaded across the tile toward the depths of the tiles round it, a little at a time and unevenly, so
      // that the water darkens out from the shore and no square of it shows. (Where it is all one depth, it is one colour.)
      { let lo = 99, hi = -99; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = sdS[clT(ty + dy, TH) * TW + clT(tx + dx, TW)]; if (q < lo) lo = q; if (q > hi) hi = q; }
        if ((hi - lo < 0.2 || lo > 7.9) && (even || lo >= 1.6)) R(x, y, 10, 10, waterHex(sdA, sea, peC, 0, false));
        else for (let sy = 0; sy < 5; sy++) for (let sx = 0; sx < 5; sx++) R(x + sx * 2, y + sy * 2, 2, 2, waterHex(sdAt(tx + (sx * 2 + 1) / 10 - 0.5, ty + (sy * 2 + 1) / 10 - 0.5) + (h(tx * 5 + sx, ty * 5 + sy, 1931) - 0.5) * 0.35, sea, even ? Sp : Sp[sy * 5 + sx], 0, false)); }
      // light and dark, so that no reach of it is one flat blue: laid by quarters of the tile, each taken between this
      // tile and those round it, so that it goes from the one to the other by half-steps too small to show as squares
      { const qs = [0, 0, 0, 0]; let same = true;
        for (let n = 0; n < 4; n++) { const ox = n & 1 ? 1 : -1, oy = n & 2 ? 1 : -1; qs[n] = Math.round(((nz * 0.75 + nzOf(tx + ox, ty) * 0.25) * 0.75 + (nzOf(tx, ty + oy) * 0.75 + nzOf(tx + ox, ty + oy) * 0.25) * 0.25 - 0.5) * 35); if (qs[n] !== qs[0]) same = false; }
        if (same) { if (qs[0]) R(x, y, 10, 10, qs[0] > 0 ? NZ_LT[qs[0]] : NZ_DK[-qs[0]]); }
        else for (let n = 0; n < 4; n++) if (qs[n]) R(x + (n & 1 ? 5 : 0), y + (n & 2 ? 5 : 0), 5, 5, qs[n] > 0 ? NZ_LT[qs[n]] : NZ_DK[-qs[n]]); }
      for (let q = 0, n = 1 + Math.floor(a * 2); q < n; q++) R(x + Math.floor(h(tx, ty, 312 + q) * 7), y + 1 + Math.floor(h(tx, ty, 316 + q) * 8), 2 + Math.floor(h(tx, ty, 320 + q) * 4), 1, dp ? 'rgba(111,183,209,.53)' : 'rgba(167,228,222,.55)');
      washOn(x, y, '58,62,28', 0.32, Sp);             // peat water, brown as tea
      washOn(x, y, '214,228,242', 0.14, Sc);          // cold water off the high ground
      if (sdA < 1.6) { for (let q = 0; q < 3; q++) if (h(tx, ty, 1936 + q) >= peC) R(x + Math.floor(h(tx, ty, 987 + q) * 8), y + Math.floor(h(tx, ty, 990 + q) * 9), 2, 1, sea ? 'rgba(226,210,150,.3)' : 'rgba(190,200,150,.25)'); }      // the bottom showing through the shallows
      else if (sdA > 2.6) { for (let q = 0; q < 4; q++) R(x + Math.floor(h(tx, ty, 993 + q) * 8), y + Math.floor(h(tx, ty, 997 + q) * 9), 3, 2, q % 2 ? 'rgba(8,24,70,.05)' : 'rgba(120,170,210,.05)'); }      // and going dark over the deeps
      if (b > 0.8) R(x + 5, y + 7, 3, 1, '#35709c');
      poolInto(tx, ty, x, y);      // (a pool of the marsh beside it: one water with it)
      const e = h(tx, ty, 324), narrow = !sea && ((!wet(at(tx - 2, ty)) && !wet(at(tx + 2, ty))) || (!wet(at(tx, ty - 2)) && !wet(at(tx, ty + 2))));
      if (narrow && e > 0.9 && e <= 0.972) { for (let q = 0; q < 4; q++) R(x + 1 + Math.floor(h(tx, ty, 620 + q) * 6), y + 1 + q * 2 + Math.floor(h(tx, ty, 624 + q) * 2), 2 + Math.floor(h(tx, ty, 628 + q) * 3), 1, '#e6f3fa'); R(x + 3, y + 5, 2, 2, '#7d7a72'); }      // white water over stones
      else if (narrow && e < 0.05) { const bw = 4 + Math.floor(b * 4); R(x + 1, y + 4, bw, 3, '#d2c08a'); R(x + 2, y + 3, Math.max(1, bw - 2), 1, '#e0d09c'); R(x + 2, y + 5, 1, 1, '#a39a8a'); }                                                                              // a bar of gravel
      else if (!dp && e > 0.972) { const rw = 3 + Math.floor(b * 3); R(x + 2, y + 4, rw, 3, '#7d7a72'); R(x + 2, y + 4, rw - 1, 1, '#a8a498'); R(x + 1, y + 7, rw + 2, 1, '#e6f3fa'); }      // a rock breaking the surface
      else if (!dp && !sea && e > 0.9) provRushes(R, x + 5, y + 7);
      else if (!sea && e > 0.82 && e < 0.9 && (reg === 'Blackmere' || !dp)) { R(x + 2 + Math.floor(b * 5), y + 3 + Math.floor(a * 4), 3, 2, '#5f8f4a'); R(x + 3 + Math.floor(b * 5), y + 3 + Math.floor(a * 4), 1, 1, e > 0.86 ? '#f4d0d8' : '#f4f4f0'); }      // lily pads
      else if (sea && dp && e > 0.965) { for (let q = 0; q < 6; q++) { const wd = [3, 5, 7, 7, 5, 3][q] - Math.floor(h(tx, ty, 640 + q) * 2), ox = Math.floor((8 - wd) / 2 + (h(tx, ty, 646 + q) - 0.5) * 3); R(x + 1 + ox, y + 2 + q, wd, 1, 'rgba(20,50,40,.24)'); if (wd > 3) R(x + 2 + ox + Math.floor(h(tx, ty, 652 + q) * (wd - 3)), y + 2 + q, 2, 1, 'rgba(12,38,34,.2)'); } }      // weed on the sea bed: a ragged patch, row by row, and darker where it is thick
      else if (sea && e < 0.012) { R(x + 2, y + 4, 4, 1, '#e6f3fa'); R(x + 5, y + 3, 2, 1, '#e6f3fa'); R(x + 1, y + 5, 2, 1, '#e6f3fa'); }                                                                       // a breaking wave
      // each reach of open water is of one sort: a swell running, a bed of kelp, skerries, a shoal, or flat calm;
      // a lake has wind lanes, fish, an islet; a river shows which way it runs
      const e2 = h(tx, ty, 981), wz = zq(wildNoise(tx / 8, ty / 8, 980), 5), w1 = h(tx, ty, 982), w2 = h(tx, ty, 983);
      if (sea && sd >= 3) {
        if (wz === 0 && e2 < 0.3) { const sx = x + Math.floor(w1 * 4), sy = y + 1 + Math.floor(w2 * 7), sw = 5 + Math.floor(w1 * 20) % 5; R(sx, sy, sw, 1, 'rgba(232,246,252,.34)'); R(sx + 1, sy + 1, sw - 2, 1, 'rgba(10,40,90,.22)'); }
        else if (wz === 1 && e2 < 0.24) { for (let q = 0; q < 3; q++) { const kx = x + 1 + Math.floor(h(tx, ty, 984 + q) * 7), ky = y + Math.floor(h(tx, ty, 1001 + q) * 5); R(kx, ky, 1, 4 + (q % 2), 'rgba(28,66,38,.5)'); R(kx + 1, ky + 1, 1, 2, 'rgba(28,66,38,.4)'); } if (w1 > 0.6) R(x + 4, y + 2, 1, 1, '#b89a4a'); }
        else if (wz === 2 && e2 < 0.04) { const rw = 3 + Math.floor(w1 * 5), rx0 = x + Math.floor(w2 * (9 - rw)); R(rx0 - 1, y + 6, rw + 2, 2, '#e6f3fa'); R(rx0, y + 4, rw, 3, '#6e6a62'); R(rx0, y + 4, Math.max(1, rw - 2), 1, '#a8a498'); R(rx0 + 1, y + 3, Math.max(1, rw - 3), 1, '#8a867c'); if (w1 > 0.55 && rw > 4) { R(rx0 + 1, y + 3, 3, 1, '#3a342e'); R(rx0 + 3, y + 2, 1, 1, '#3a342e'); } }      // a skerry, and a seal hauled out on it
        else if (wz === 3 && e2 < 0.42) { const bw = 5 + Math.floor(w1 * 5), bx = x + Math.floor(w2 * (10 - bw)), by = y + 2 + Math.floor(w1 * 20) % 5; R(bx + 1 + Math.floor(w2 * 2), by - 1, bw - 3, 1, 'rgba(176,216,190,.15)'); R(bx, by, bw, 1, 'rgba(190,218,180,.24)'); R(bx + 1 + Math.floor(w1 * 2), by, bw - 3, 1, 'rgba(236,226,170,.16)'); R(bx + Math.floor(w1 * 3), by + 1, bw - 2, 1, 'rgba(176,216,190,.17)'); if (w2 > 0.5) R(bx + 2, by + 2, bw - 4, 1, 'rgba(176,216,190,.1)'); }      // a shoal: the sand of the bed, pale and green under little water, thinning to its ends
        else if (wz === 4 && e2 < 0.03) { R(x + 3, y + 4, 2, 1, '#f4f4f0'); R(x + 6 + Math.floor(w1 * 2), y + 6, 2, 1, '#f4f4f0'); R(x + 4, y + 5, 1, 1, 'rgba(10,40,90,.3)'); }      // gulls sat on the water
      } else if (!sea && !narrow && sd >= 2) {
        if (wz <= 1 && e2 < 0.26) R(x, y + 1 + Math.floor(w1 * 8), 10, 1, 'rgba(255,255,255,.1)');
        else if (wz === 2 && e2 < 0.07) for (let q = 0; q < 4; q++) R(x + 1 + q * 2 + Math.floor(w1 * 2), y + 3 + ((q * 3 + tx) % 4), 2, 1, 'rgba(16,36,56,.42)');      // a shoal, dark under the surface
        else if (wz === 3 && e2 < 0.02 && sd >= 3) { R(x, y + 5, 10, 4, '#e6f3fa'); R(x + 1, y + 4, 8, 4, '#d2c08a'); R(x + 2, y + 3, 6, 3, col(T_GRASS, tx, ty)); R(x + 3, y + 1, 3, 3, '#4c7f38'); R(x + 3, y + 1, 2, 1, '#69a04a'); R(x + 7, y + 3, 1, 3, '#8a9a4a'); }      // an islet
        else if (wz === 4 && e2 < 0.012) { R(x + 2, y + 5, 6, 2, '#6b4f2c'); R(x + 3, y + 4, 4, 1, '#8a6a3a'); R(x + 5, y + 2, 1, 3, '#3a2a1c'); R(x + 1, y + 7, 8, 1, 'rgba(0,20,40,.3)'); }      // a punt, and a man fishing from it
      } else if (narrow && e2 < 0.55) {
        if (wet(at(tx - 1, ty)) && wet(at(tx + 1, ty))) R(x + Math.floor(w1 * 5), y + 2 + Math.floor(w2 * 6), 4 + Math.floor(w1 * 20) % 3, 1, 'rgba(224,242,252,.3)');
        else R(x + 2 + Math.floor(w2 * 6), y + Math.floor(w1 * 5), 1, 4 + Math.floor(w1 * 20) % 3, 'rgba(224,242,252,.3)');
      }
      // (the surf along the shore is drawn with the shore itself, below)
    }
    else if (k === T_SAND) {
      const v = h(tx, ty, 330);
      if (a > 0.6) R(x + Math.floor(b * 8), y + Math.floor(a * 8), 2, 1, '#c2ad72');
      softIn(x, y, tx, ty, shingleAt, '120,120,116', 0.14, 1973);      // a beach of shingle is grey (its stones are set down below): a blot of it over the sand, not a square
      // wet from the last wave: darkest at the water's edge and drying out up the beach, along the shore as it is really
      // drawn; not a square of it to every tile that has water beside it
      { let by = false; for (let dy = -1; dy <= 1 && !by; dy++) for (let dx = -1; dx <= 1; dx++) if (wetB[clT(ty + dy, TH) * TW + clT(tx + dx, TW)] > 0) { by = true; break; }
        if (by) for (let sy = 0; sy < 5; sy++) { let from = 0, was = 0;
          for (let sx = 0; sx <= 5; sx++) { let q = 0; if (sx < 5) { const t = Math.max(0, Math.min(1, (lieB(x + sx * 2 + 1, y + sy * 2 + 1) + 0.4) / 0.4)); q = Math.max(0, Math.min(8, Math.round(t * t * (3 - 2 * t) * 8 + (h(x + sx * 2, y + sy * 2, 1935) - 0.5) * 0.8))); }
            if (q !== was) { if (was) R(x + from * 2, y + sy * 2, (sx - from) * 2, 2, `rgba(110,85,40,${(0.18 * was / 8).toFixed(3)})`); from = sx; was = q; } } }
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(tx + dx, ty + dy) === T_WATER)) R(x + Math.floor(b * 5), y + 2 + Math.floor(a * 6), 4, 1, 'rgba(255,255,255,.28)'); }
      if (v > 0.93) { const dw = 5 + Math.floor(b * 4), dx = x + Math.floor(a * (10 - dw)), dy = y + 4 + Math.floor(h(tx, ty, 331) * 3); R(dx, dy, dw, 2, '#e8d8a4'); R(dx + 1, dy - 1, dw - 2, 1, '#f0e2b4'); R(dx, dy + 2, dw + 1, 1, '#c2ad72'); if (b > 0.4) { R(dx + 2, dy - 3, 1, 2, '#9aa860'); R(dx + 4, dy - 2, 1, 1, '#9aa860'); } }      // a dune, with marram on it
      else if (v > 0.86) for (let q = 0; q < 2 + Math.floor(b * 3); q++) { const gx = x + 1 + Math.floor(h(tx, ty, 332 + q) * 8), gy = y + 3 + Math.floor(h(tx, ty, 336 + q) * 5); R(gx, gy, 1, 3, '#9aa860'); R(gx + (q % 2 ? 1 : -1), gy - 1, 1, 1, '#aab870'); }      // marram grass
      else if (v > 0.8) { const wy = y + 2 + Math.floor(b * 6); for (let q = 0; q < 10; q += 2) if (h(tx + q, ty, 340) > 0.3) R(x + q, wy + ((q >> 1) % 2), 2, 1, q % 4 ? '#6b6a3a' : '#57562e'); }      // wrack left by the tide
      else if (v > 0.76) for (let q = 0; q < 3; q++) R(x + 1 + Math.floor(h(tx, ty, 341 + q) * 8), y + 1 + Math.floor(h(tx, ty, 344 + q) * 8), 1, 1, q % 2 ? '#f1ead8' : '#f4d0d8');                          // shells
      else if (v > 0.73) logs(x, y, tx, ty, ['#a89878', '#c0b090', '#8a7a5c']);      // driftwood, no two pieces alike
      else if (v > 0.718) { R(x + 4, y + 5, 2, 1, '#c2503a'); R(x + 3, y + 6, 1, 1, '#c2503a'); R(x + 6, y + 6, 1, 1, '#c2503a'); }                                                                             // a crab
      else if (v < 0.04) for (let q = 0; q < 3; q++) R(x + 1 + Math.floor(h(tx, ty, 347 + q) * 7), y + 2 + Math.floor(h(tx, ty, 350 + q) * 6), 2, 1, q % 2 ? '#a39a8a' : '#b5ad9c');                          // shingle
      else if (v < 0.07) { R(x + 4, y + 5, 2, 1, '#f1ead8'); R(x + 5, y + 4, 1, 1, '#f1ead8'); }
      else {
        const bz = zq(wildNoise(tx / 6, ty / 6, 985), 5), s2 = h(tx, ty, 986), s3 = h(tx, ty, 1005);
        if (s2 > 0.988) { R(x + 1, y + 7, 9, 1, 'rgba(0,0,0,.18)'); R(x + 1, y + 4, 8, 3, '#6b4f2c'); R(x + 2, y + 3, 6, 1, '#7a5a34'); R(x + 1, y + 5, 8, 1, '#4a3320'); R(x + 4, y + 3, 1, 4, '#8a6a3a'); }      // a boat drawn up and turned over
        else if (s2 > 0.975) { R(x + 1, y + 2, 1, 6, '#6b4f2c'); R(x + 8, y + 2, 1, 6, '#6b4f2c'); R(x + 1, y + 3, 8, 1, '#8a7a5c'); for (let q = 0; q < 3; q++) R(x + 2 + q * 2, y + 4, 1, 2, q % 2 ? '#b8c0c8' : '#98a4b0'); }      // fish hung to dry
        else if (s2 > 0.96) for (let q = 0; q < 4; q++) R(x + 1 + q * 2, y + 2 + q * 2 + (q % 2), 1, 1, '#b39c60');                                                                // somebody walked here
        else if (bz === 0 && s2 < 0.6) for (let q = 0; q < 3; q++) { R(x + (q % 2) * 2 + Math.floor(s3 * 2), y + 1 + q * 3, 4, 1, '#c6b176'); R(x + 5 + (q % 2), y + 2 + q * 3, 3, 1, '#c6b176'); }      // sand in ripples
        else if (bz === 1 && s2 < 0.75) { for (let q = 0; q < 6; q++) R(x + Math.floor(h(tx, ty, 1006 + q) * 9), y + Math.floor(h(tx, ty, 1012 + q) * 9), 1 + (q % 2), 1, ['#a39a8a', '#e4dfcd', '#8a8478'][q % 3]); }      // a beach of shingle
        else if (bz === 2 && s2 < 0.32) { const dw = 7 + Math.floor(s3 * 3), dx0 = x + Math.floor(s3 * 30) % 3; R(dx0 + 1, y + 7, dw + 1, 1, '#bfa868'); R(dx0, y + 4, dw, 3, '#ecdca8'); R(dx0 + 1, y + 3, dw - 3, 1, '#f4e6b8'); R(dx0 + dw - 3, y + 4, 3, 3, '#d2be86'); if (s3 > 0.4) { R(dx0 + 2, y + 1, 1, 3, '#9aa860'); R(dx0 + 3, y + 2, 1, 1, '#aab870'); R(dx0 + 5, y + 2, 1, 2, '#9aa860'); } }      // a high dune
        else if (bz === 3 && s2 < 0.4) { const pw = 5 + Math.floor(s3 * 4), px = x + Math.floor(s3 * 30) % (10 - pw + 1); R(px, y + 3, pw, 4, '#efe9d8'); R(px + 1, y + 2, pw - 2, 1, '#efe9d8'); R(px + 1, y + 7, pw - 3, 1, '#efe9d8'); R(px + 2, y + 4, 1, 2, '#d6ceb6'); R(px + 3, y + 5, pw - 4, 1, '#d6ceb6'); }      // salt, dried white in a pan
        else if (bz === 4 && s2 < 0.14) { const pw = 4 + Math.floor(s3 * 3), px = x + 1 + Math.floor(s3 * 30) % 3; R(px - 1, y + 3, pw + 2, 5, '#b8a26a'); R(px, y + 4, pw, 3, '#5fa8b8'); R(px + 1, y + 4, pw - 2, 1, '#8fd0d8'); if (s3 > 0.5) R(px + pw - 2, y + 6, 1, 1, '#d8603a'); else R(px + 1, y + 6, 2, 1, '#3f7a5a'); }      // a pool the tide left
      }
    }
    else if (k === T_MEADOW) {
      const z = wildNoise(tx / 3.5, ty / 3.5, 401), zc = z < 0.32 ? ['#c23b2e', '#e06a5a'] : z < 0.5 ? ['#f2e6a0', '#e8d060'] : z < 0.68 ? ['#f4f4f0', '#f2e6a0'] : ['#b9a0e0', '#e8a0c0'];
      // Swathes of one colour, with tall stems toward the middle of a drift.
      if (se < 2) {
        const n = 1 + Math.floor(h(tx, ty, 402) * 3);
        for (let q = 0; q < n; q++) {
          const fx = x + 1 + Math.floor(h(tx, ty, 403 + q) * 8), fy = y + 3 + Math.floor(h(tx, ty, 409 + q) * 7);
          if (q === 0) provFlower(R, fx, fy, zc, z > 0.72);
          else R(fx, fy - 1, 1, 1, zc[q % 2]);
        }
      } else if (b > 0.62) provTuft(R, x + 2 + Math.floor(a * 6), y + 7, 1, se);
      if (a > 0.9) {
        for (let q = 0; q < 3; q++) provTuft(R, x + 1 + Math.floor(h(tx, ty, 415 + q) * 8), y + 5 + Math.floor(h(tx, ty, 418 + q) * 5), b > 0.5 ? 1 : -1, se);
      }
      else if (a > 0.84 && se < 2) provBush(R, x + 1 + Math.floor(b * 5), y + 7, 4, 2, 3, se);      // clover
      else if (a < 0.02) { R(x + 4, y + 3, 1, 1, '#f4f4f0'); R(x + 6, y + 3, 1, 1, '#f4f4f0'); R(x + 5, y + 4, 1, 1, '#2a1c14'); }                                                              // a butterfly
      else if (a < 0.035) rocks(x, y, tx, ty, wildRegion(x + 5, y + 5));
      else if (!farm(tx, ty)) {
        // A meadow is hay ground mown in swathes, a field of poppies, a stand of tall spires, a lawn of daisies and
        // buttercups, bee pasture, or rough ground gone to teasel.
        const dz = zq(wildNoise(tx / 8, ty / 8, 1050), 6), d1 = h(tx, ty, 1051), d2 = h(tx, ty, 1052), d3 = h(tx, ty, 1053), base = col(k, tx, ty);
        if (d1 > 0.994) { R(x + 2, y + 7, 7, 1, 'rgba(0,0,0,.18)'); R(x + 3, y + 3, 4, 4, '#c9a763'); R(x + 4, y + 2, 2, 1, '#c9a763'); R(x + 3, y + 4, 4, 1, '#a8853f'); R(x + 3, y + 6, 4, 1, '#a8853f'); R(x + 4, y + 6, 1, 1, '#2a1c14'); }      // a skep of bees
        else if (d1 > 0.988) { R(x + 3, y + 4, 4, 3, '#4f86ae'); R(x + 4, y + 3, 2, 1, '#4f86ae'); R(x + 4, y + 4, 2, 1, '#8fc0de'); R(x + 6, y + 6, 1, 4, '#4f86ae'); R(x + 2, y + 3, 1, 2, '#8a9a4a'); R(x + 3, y + 7, 2, 1, '#a39a8a'); }                        // a spring, and the trickle running off
        else if (dz === 0 && d1 < 0.7) { const mown = wildNoise(tx / 3, ty / 3, 1054) > 0.5; if (mown) { R(x, y + 1 + (ty % 2) * 2, 10, 1, tint(base, 0.9)); R(x, y + 6 + (ty % 2), 10, 1, tint(base, 0.9)); R(x + Math.floor(d2 * 6), y + 2 + (ty % 2) * 2, 4, 1, '#cdb866'); R(x + Math.floor(d3 * 6), y + 7 + (ty % 2), 3, 1, '#cdb866'); if (d2 > 0.86) { R(x + 3, y + 3, 4, 3, '#d9c070'); R(x + 4, y + 2, 2, 1, '#e6d088'); R(x + 3, y + 6, 5, 1, 'rgba(0,0,0,.16)'); } } else for (let q = 0; q < 5; q++) { const gx = x + q * 2 + Math.floor(d2 * 2), gy = y + 2 + Math.floor(h(tx, ty, 1055 + q) * 5); R(gx, gy, 1, 4, tint(base, q % 2 ? 0.86 : 1.1)); R(gx, gy - 1, 1, 1, '#d8c880'); } }      // hay: cut and lying in rows, or standing ready
        else if (dz === 1 && d1 < 0.75 && se < 2) for (let q = 0, n = 5 + Math.floor(d2 * 6); q < n; q++) { const fx = x + Math.floor(h(tx, ty, 1060 + q) * 10), fy = y + Math.floor(h(tx, ty, 1071 + q) * 10); R(fx, fy, 1 + (q % 3 === 0 ? 1 : 0), 1, q % 4 ? '#c4584a' : '#d8806a'); if (q % 3 === 0) R(fx, fy + 1, 1, 1, '#4f7a3a'); }                                                    // poppies, thick as a carpet (a soft red: the hard reds are kept for men's tunics and for what warns)
        else if (dz === 2 && d1 < 0.6 && se < 2) {      // foxglove, lupin, mullein
          const sp = [['#ab5097', '#efadc4'], ['#d65d73', '#ffccc6'], ['#8561af', '#c7a8de'], ['#edc557', '#fff4ae']][Math.floor(wildNoise(tx / 2.5, ty / 2.5, 1056) * 3.999)];
          for (let q = 0, n = 2 + Math.floor(d2 * 3); q < n; q++) provFlower(R, x + 1 + Math.floor(h(tx, ty, 1060 + q) * 8), y + 5 + Math.floor(h(tx, ty, 1071 + q) * 5), sp, true);
        }
        else if (dz === 3 && d1 < 0.7 && se < 2) {      // daisies and buttercups
          for (let q = 0; q < 5; q++) provFlower(R, x + 1 + Math.floor(h(tx, ty, 1060 + q) * 8), y + 2 + Math.floor(h(tx, ty, 1071 + q) * 8), ['#ffd954', q % 2 ? '#fffdf1' : '#ffe883'], false);
        }
        else if (dz === 4 && d1 < 0.4 && se < 2) { const bx = x + 1 + Math.floor(d2 * 5), by = y + 3 + Math.floor(d3 * 3), bc = d2 > 0.5 ? ['#b9a0e0', '#d8c8f0'] : ['#e8a0c0', '#f4d0e0']; R(bx, by + 3, 5, 1, 'rgba(0,0,0,.14)'); R(bx, by, 4, 3, '#5f8a4a'); R(bx + 1, by - 1, 2, 1, '#5f8a4a'); for (let q = 0; q < 4; q++) R(bx + (q % 2) * 2 + Math.floor(d3 * 2), by - 1 + q, 1, 1, bc[q % 2]); if (d3 > 0.7) R(bx + 5, by - 2, 1, 1, '#2a1c14'); }      // bee pasture: lavender and thyme in clumps, and a bee over them
        else if (dz === 5 && d1 < 0.45) for (let q = 0, n = 1 + Math.floor(d2 * 3); q < n; q++) { const fx = x + 1 + Math.floor(h(tx, ty, 1060 + q) * 8), fy = y + 2 + Math.floor(h(tx, ty, 1071 + q) * 4); R(fx, fy + 1, 1, 5, '#7a7a4a'); R(fx - 1, fy + 3, 1, 1, '#7a7a4a'); R(fx + 1, fy + 2, 1, 1, '#7a7a4a'); R(fx, fy, 1, 2, q % 2 ? '#8a6a4a' : '#a070b0'); }      // teasel and thistle, head high
      }
    }
    else if (k === T_MARSH) {
      const v = h(tx, ty, 220), mreg = wildRegion(x + 5, y + 5), salt = mreg === 'The Salt Shore' || tx < 30, mz = salt ? 6 : zq(wildNoise(tx / 7, ty / 7, 1040), 6), m1 = h(tx, ty, 1041), m2 = h(tx, ty, 1042), m3 = h(tx, ty, 1043);
      const pw0 = poolCols(x, y);
      softIn(x, y, tx, ty, marshIs(2), '96,84,58', 0.5, 1971);        // the mud of a mudflat, here or coming in from beside here: a blot of it, not a square (see softIn)
      softIn(x, y, tx, ty, marshIs(3), '84,122,58', 0.22, 1972);      // and the moss of a carr
      // A marsh is a mere of open water, a reedbed, a mudflat with a creek through it, a carr of stunted alder, a
      // sedge moor white with cotton-grass, a quaking bog of red and green moss, or by the sea a salting.
      if (m1 < 0.7) {
        if (mz === 0) { const mere = (ax, ay) => at(ax, ay) === T_WATER || (at(ax, ay) === T_MARSH && ax >= 30 && zq(wildNoise(ax / 7, ay / 7, 1040), 6) === 0 && h(ax, ay, 1041) < 0.7); const iw = mere(tx - 1, ty) ? 0 : 1 + Math.floor(m2 * 2), ie = mere(tx + 1, ty) ? 0 : 1 + Math.floor(m3 * 2), inn = mere(tx, ty - 1) ? 0 : 1 + Math.floor(m3 * 2), is = mere(tx, ty + 1) ? 0 : 1 + Math.floor(m2 * 2); R(x + iw, y + inn + (inn ? 1 : 0), 10 - iw - ie, 10 - inn - is - (inn ? 1 : 0) - (is ? 1 : 0), pw0[0]); R(x + iw + (iw ? 1 : 0), y + inn, 10 - iw - ie - (iw ? 1 : 0) - (ie ? 1 : 0), 10 - inn - is, pw0[0]); R(x + (iw ? iw + 1 : 0), y + (inn ? inn + 1 : 0), 10 - (iw ? iw + 1 : 0) - (ie ? ie + 1 : 0), 10 - (inn ? inn + 1 : 0) - (is ? is + 1 : 0), pw0[1]); lakeInto(tx, ty, x, y); R(x + 2 + Math.floor(m2 * 4), y + 3 + Math.floor(m3 * 3), 3, 1, pw0[2]); if (m3 > 0.8) { R(x + 5, y + 6, 3, 2, '#5f8f4a'); R(x + 6, y + 6, 1, 1, m2 > 0.5 ? '#f4d0d8' : '#f4f4f0'); } else if (m3 < 0.1) { R(x + 3, y + 5, 2, 1, '#6a5a3a'); R(x + 5, y + 5, 1, 1, '#2f6a3a'); R(x + 6, y + 6, 1, 1, '#6a5a3a'); } }      // open water, lilies on it, a duck and her young
        else if (mz === 1) for (let q = 0, n = 6 + Math.floor(m2 * 4); q < n; q++) { const rx0 = x + Math.floor(h(tx, ty, 1044 + q) * 10), ry0 = y + Math.floor(h(tx, ty, 1061 + q) * 4), hh = 4 + Math.floor(h(tx, ty, 1072 + q) * 4); R(rx0, ry0, 1, hh, ['#b8a85a', '#9aaa5a', '#c8b870'][q % 3]); if (q % 2) R(rx0, ry0 - 1, 1, 2, '#7a5a34'); }      // reeds, taller than a man, gone to gold
        else if (mz === 2) { let gx = x + 3 + Math.floor(wildNoise(tx / 2, ty / 2, 1045) * 4); for (let q = 0; q < 10; q++) { gx += h(tx + q, ty, 1046) > 0.62 ? 1 : h(tx, ty + q, 1047) > 0.62 ? -1 : 0; R(gx, y + q, 2, 1, pw0[1]); if (q % 4 === 0) R(gx, y + q, 1, 1, pw0[2]); } if (m2 > 0.6) for (let q = 0; q < 3; q++) { R(x + 1 + q * 2, y + 2 + q + Math.floor(m3 * 4), 1, 1, '#4a4030'); } }      // mud, a creek winding through it, and where a bird has walked
        else if (mz === 3) { if (m2 < 0.6) { const ax = x + 2 + Math.floor(m3 * 5), ay = y + 6 + Math.floor(m2 * 4); R(ax - 2, ay + 1, 6, 1, 'rgba(0,0,0,.2)'); R(ax, ay - 3, 1, 4, '#3a3028'); R(ax + 1, ay - 2, 1, 2, '#3a3028'); R(ax - 2, ay - 6, 5, 3, '#44663a'); R(ax - 1, ay - 7, 3, 1, '#44663a'); R(ax - 2, ay - 6, 2, 1, '#5c8250'); } else { R(x + 2 + Math.floor(m3 * 4), y + 5, 4, 2, pw0[0]); R(x + 1 + Math.floor(m3 * 4), y + 4, 2, 1, '#6f9a48'); } }      // a carr: alder standing in the wet, moss between
        else if (mz === 4) for (let q = 0, n = 2 + Math.floor(m2 * 3); q < n; q++) { const sx = x + 1 + Math.floor(h(tx, ty, 1044 + q) * 7), sy = y + 3 + Math.floor(h(tx, ty, 1061 + q) * 5); if (q % 2) { R(sx, sy, 3, 2, '#8a9a5a'); R(sx + 1, sy - 1, 1, 1, '#a4b472'); } else { R(sx, sy - 1, 1, 3, '#8a9a5a'); R(sx, sy - 2, 1, 1, '#f6f6f2'); R(sx + 1, sy - 2, 1, 1, '#e4e4dc'); } }      // sedge, and cotton-grass in its white tufts
        else if (mz === 5) { for (let q = 0; q < 4; q++) R(x + Math.floor(h(tx, ty, 1044 + q) * 7), y + Math.floor(h(tx, ty, 1061 + q) * 8), 3, 2, ['#8a4a3a', '#7a9a3a', '#b8a03a', '#a05a44'][q]); if (m2 > 0.7) { R(x + 3, y + 4, 4, 2, '#1e2622'); R(x + 4, y + 4, 2, 1, '#3a4a44'); } }      // a quaking bog: moss in red and green and yellow, and a black eye of water
        else { for (let q = 0, n = 3 + Math.floor(m2 * 5); q < n; q++) R(x + Math.floor(h(tx, ty, 1044 + q) * 10), y + Math.floor(h(tx, ty, 1061 + q) * 10), 1, 1, q % 3 ? '#a888c8' : '#c8b0e0'); if (m3 > 0.5) { let gx = x + 4 + Math.floor(m2 * 3); for (let q = 0; q < 10; q++) { gx += h(tx + q, ty, 1046) > 0.6 ? 1 : h(tx, ty + q, 1047) > 0.6 ? -1 : 0; R(gx, y + q, 1, 1, '#6fa8c8'); } } if (m3 < 0.15) { R(x + 2, y + 5, 5, 2, '#e8e2d0'); R(x + 3, y + 5, 3, 1, '#f6f2e6'); } }      // a salting: sea-lavender, a tidal creek, a crust of salt
        if (m3 > 0.994) { for (let q = 0; q < 3; q++) R(x + q * 3, y + 4 + (q % 2), 4, 2, q % 2 ? '#8a6a3a' : '#77592e'); }                                                                         // planks laid over the worst of it
        else if (m3 > 0.988) { for (let q = 0; q < 4; q++) R(x + 1 + q * 2, y + 3 + (q % 2), 1, 4, '#4a4030'); R(x + 1, y + 4, 7, 1, '#6a5a44'); }                                                    // stakes of an eel weir
      } else {
      if (v > 0.5) {                           // standing water: a pool with its own outline
        const rx = 2 + Math.floor(h(tx, ty, 221) * 5), ry = 1 + Math.floor(h(tx, ty, 222) * 3), cx = x + 2 + Math.floor(a * 6), cy = y + 3 + Math.floor(b * 5);
        for (let dy = -ry; dy <= ry; dy++) { const w = Math.max(1, Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry + 0.4)) + (h(cx, cy + dy, 223) - 0.5) * 1.5)); R(cx - w, cy + dy, w * 2 + 1, 1, dy === -ry ? '#34504a' : '#3d5a52'); }
        R(cx - Math.max(1, rx - 2), cy, Math.max(2, rx), 1, '#587a78');
        if (h(tx, ty, 224) > 0.6) { R(cx + 1, cy - 1, 2, 1, '#5f8f4a'); if (h(tx, ty, 225) > 0.5) R(cx + 1, cy - 1, 1, 1, '#f4f4f0'); }
      }
      else if (v > 0.38) { const mw = 3 + Math.floor(b * 4); R(x + Math.floor(a * (10 - mw)), y + 4 + Math.floor(h(tx, ty, 226) * 4), mw, 2, '#5a5038'); R(x + 1 + Math.floor(a * (9 - mw)), y + 4 + Math.floor(h(tx, ty, 226) * 4), Math.max(1, mw - 2), 1, '#6b6046'); }      // bare mud
      else if (v > 0.2) { const tw = 3 + Math.floor(b * 3), txx = x + Math.floor(a * (10 - tw)), tyy = y + 4 + Math.floor(h(tx, ty, 227) * 4); R(txx, tyy, tw, 2, '#7a925a'); R(txx + 1, tyy - 1, Math.max(1, tw - 2), 1, '#96ae6e'); R(txx, tyy + 2, tw, 1, 'rgba(0,0,0,.15)'); }      // a tussock to stand on
      for (let q = 0, n = Math.floor(h(tx, ty, 228) * 4); q < n; q++) {      // reeds, in clumps of every size, some in seed
        const rx0 = x + Math.floor(h(tx, ty, 229 + q) * 10), ry0 = y + 1 + Math.floor(h(tx, ty, 233 + q) * 5), hh = 3 + Math.floor(h(tx, ty, 237 + q) * 3);
        R(rx0, ry0, 1, hh, q % 2 ? '#8a9a4a' : '#9aaa5a'); if (h(tx, ty, 241 + q) > 0.55) R(rx0, ry0 - 1, 1, 2, '#6b4a2a');
      }
      if (v < 0.01) { R(x + 4, y + 1, 1, 5, '#f1ead8'); R(x + 5, y, 2, 1, '#f1ead8'); R(x + 7, y, 1, 1, '#e3b04a'); R(x + 4, y + 6, 1, 3, '#b89a5a'); R(x + 3, y + 3, 1, 2, '#d8d2c0'); }      // a heron, fishing
      else if (v < 0.03) logs(x, y, tx, ty, ['#4a4038', '#5e5448', '#3a3028']);      // a trunk going back into the bog
      }
    }
    else if (k === T_HILL) {
      // each stretch of high ground has its own colour, and each mound its own size and shape
      const reg = wildRegion(x + 5, y + 5), t = tone(tx, ty) * (0.94 + h(tx, ty, 120) * 0.12);
      const pal = reg === 'The Quarry Hills' ? ['#b9b083', '#cfc79c', '#8d8660', '#77704e'] : reg === 'The High Fells' ? ['#8f9a78', '#a6b08e', '#6c765a', '#5a634a'] : reg === 'The Barrow Downs' ? ['#86a05a', '#9ab56c', '#64803f', '#52692f'] : ['#a3a866', '#b9be7c', '#7f8548', '#6b703a'];
      const hillN = (at(tx - 1, ty) === T_HILL) + (at(tx + 1, ty) === T_HILL) + (at(tx, ty - 1) === T_HILL) + (at(tx, ty + 1) === T_HILL);
      const rk = reg === 'The Quarry Hills' ? ['#d2cbb6', '#8f8876'] : reg === 'The High Fells' ? ['#a2aab4', '#646c78'] : reg === 'The Barrow Downs' ? ['#e6e2d2', '#b4b09c'] : ['#aaa496', '#6b665c'];
      // a hill is a dome (0), a long ridge (1), a steep cone (2), a tor with rock on its crown (3), a flat-topped
      // table with a band of rock under the rim (4), or a scarp with a broken face to the south-east (5)
      const gcol = col(k, tx, ty), mound = (cx, cy, rx, ry, sh) => hillMound(cx, cy, rx, ry, sh, pal, rk, t, gcol);
      const hd = hillDepth(tx, ty), quiet = h(tx, ty, 1360) > 0.5;
      if (a > (hd === 1 ? 0.6 : hd === 2 ? 0.66 : hd === 3 ? 0.72 : 0.76)) {
        const form = h(tx, ty, 911) < 0.6 ? zq(wildNoise(tx / 8, ty / 8, 910), 6) : Math.floor(h(tx, ty, 912) * 6);
        let rx = hd === 1 ? 5 + Math.floor(b * 4) : hd === 2 ? 8 + Math.floor(b * 5) : hd === 3 ? 11 + Math.floor(b * 7) : 14 + Math.floor(b * 9), ry = Math.max(3, Math.round(rx * (0.5 + h(tx, ty, 122) * 0.28)));
        if (form === 1) { rx = Math.round(rx * 1.5); ry = Math.max(3, Math.round(rx * 0.3)); }
        else if (form === 2) ry = Math.round(rx * (0.8 + h(tx, ty, 122) * 0.3));
        else if (form === 4) ry = Math.max(3, Math.round(rx * 0.62));
        const cx = x + Math.floor(h(tx, ty, 123) * 10), cy = y + 2 + Math.floor(h(tx, ty, 124) * 10);
        if (h(tx, ty, 125) > 0.55) { const sdir = h(tx, ty, 1361) > 0.5 ? 1 : -1; mound(cx + sdir * Math.round(rx * 0.75), cy - 1 - Math.round(ry * 0.15), Math.max(3, Math.round(rx * 0.68)), Math.max(2, Math.round(ry * 0.72)), form === 1 ? 1 : 0); }      // a shoulder behind it, to one side or the other
        mound(cx, cy, rx, ry, form);
        const e = h(tx, ty, 126), top = cy - ry;
        if (e > 0.03 && e < 0.09) for (let q = 0, n = 1 + Math.floor(b * 3); q < n; q++) { const px = cx - 3 + q * 3, py = top + 1 + (q % 2); R(px, py, 1, 2, '#4a3320'); R(px - 1, py - 2, 3, 2, '#2c5230'); R(px, py - 4, 1, 2, '#2c5230'); R(px - 1, py - 2, 1, 1, '#437046'); }      // pines along the crown
        else if (e < 0.2 && form !== 4) { const hc = reg === 'The Quarry Hills' ? ['#b89a5a', '#cdb47a'] : ['#96689e', '#b488bc']; for (let q = 0; q < 4 + Math.floor(rx / 2); q++) { const hx = cx - Math.round(rx * 0.7) + Math.floor(h(tx + q, ty, 917) * rx * 1.2), hy = cy - 1 - Math.floor(h(tx, ty + q, 918) * ry * 0.7); R(hx, hy, 1 + (q % 2), 1, hc[q % 2]); } }      // heather in flower; on the dry hills, thorn
        else if (e < 0.26) for (let q = 0; q < rx; q++) R(cx - Math.round(rx * 0.6) + q, cy - 1 - Math.round(q * ry * 0.6 / rx), 1, 1, tint(pal[1], t * 1.12));      // a sheep track going up it
        else if (e < 0.3 && form !== 3) { R(cx - 1, top - 1, 3, 2, rk[1]); R(cx, top - 3, 1, 2, rk[0]); R(cx - 1, top - 1, 1, 1, rk[0]); }                              // a cairn
        else if (e < 0.34) for (let q = 0; q < 5; q++) R(cx + Math.floor(h(tx + q, ty, 919) * rx * 0.7), cy - 1 - Math.floor(h(tx, ty + q, 920) * ry * 0.5), 2, 1, q % 2 ? '#9a6a34' : '#b4803e');      // bracken, gone brown
        else if (e < 0.4 && reg === 'The Barrow Downs') { const sw = Math.max(2, rx >> 1); R(cx - sw + 1, cy - Math.round(ry * 0.5), sw, 2, '#eeeade'); R(cx - sw + 2, cy - Math.round(ry * 0.5) + 2, Math.max(1, sw - 1), 1, '#eeeade'); R(cx - sw + 1, cy - Math.round(ry * 0.5), 1, 1, '#cfcab8'); }      // a scar of chalk
        if (e > 0.93) { R(cx - 1, cy - ry - 1, 3, 2, '#9a958a'); R(cx - 1, cy - ry - 1, 2, 1, '#c4bfb2'); }                                            // a rock on the crown
        else if (e > 0.86) { R(cx - 3, cy - 2, 2, 1, '#55703a'); R(cx + 1, cy - 3, 2, 1, '#55703a'); R(cx - 1, cy - 1, 1, 1, '#6f8a4a'); }              // scrub
        else if (e > 0.82) for (let q = 0; q < 3 && rx > q * 2; q++) {      // terraces cut into it
          const w = rx - q * 2, l = cx - w + 1, bottom = cy + 1 - q * 2;
          R(l, bottom, w, 1, '#856f49'); R(l, bottom - 1, w, 1, tint(pal[1], t * 1.1));
          for (let i = 0; i < w; i += 3) R(l + i, bottom, Math.min(w - i, 2), 1, '#b9a579');
        }
        else if (e < 0.03) { R(cx, cy - ry - 5, 1, 5, '#4a3320'); R(cx - 2, cy - ry - 7, 5, 3, '#3f6a2c'); R(cx - 1, cy - ry - 8, 3, 1, '#57863a'); }  // a lone tree
      } else if (quiet) {                          // half of what lies between the hills is left as open turf
        if (b > 0.6) for (let q = 0; q < 2; q++) R(x + 1 + Math.floor(h(tx, ty, 1362 + q) * 8), y + 2 + Math.floor(h(tx, ty, 1364 + q) * 6), 2, 1, tint(pal[q ? 2 : 1], t));
      } else if (a < 0.1) {                        // bare ground between: stones, a goat track
        rocks(x, y, tx, ty, reg);
      } else if (a < 0.2) for (let q = 0; q < 5; q++) R(x + q * 2 + Math.floor(b * 2), y + 3 + Math.floor(h(tx + q, ty, 136) * 4), 2, 1, tint(pal[3], t));
      else if (a < 0.3) { const n = 2 + Math.floor(b * 3), gc = tint(pal[2], t); for (let q = 0; q < n; q++) { const gx = x + 1 + Math.floor(h(tx, ty, 137 + q) * 8), gy = y + 3 + Math.floor(h(tx, ty, 141 + q) * 5); R(gx, gy, 1, 2, gc); R(gx + 1, gy - 1, 1, 1, gc); } }      // heather and rough grass
      else if (a < 0.34) { R(x + 2 + Math.floor(b * 4), y + 5, 3, 2, '#55703a'); R(x + 3 + Math.floor(b * 4), y + 4, 2, 1, '#6f8a4a'); if (b > 0.5) R(x + 3 + Math.floor(b * 4), y + 5, 1, 1, '#e8d040'); }      // gorse
      else if (a < 0.346 && hillN === 4) { const pw = 5 + Math.floor(b * 4), px = x + Math.floor(h(tx, ty, 921) * (10 - pw)); R(px, y + 4, pw, 3, '#3f6f96'); R(px + 1, y + 3, pw - 2, 1, '#3f6f96'); R(px + 1, y + 7, pw - 2, 1, '#3f6f96'); R(px + 1, y + 4, pw - 3, 1, '#7fb0d0'); R(px, y + 7, pw, 1, 'rgba(0,0,0,.15)'); if (b > 0.6) { R(px + pw, y + 3, 1, 3, '#8a9a4a'); R(px + pw, y + 2, 1, 1, '#6b4a2a'); } }      // a tarn
      else if (a < 0.41) { for (let q = 0, n = 3 + Math.floor(b * 4); q < n; q++) { const sx = x + Math.floor(h(tx, ty, 922 + q) * 9), sy = y + 1 + Math.floor(h(tx, ty, 929 + q) * 8), sw = 1 + Math.floor(h(tx, ty, 936 + q) * 3); R(sx, sy, sw, 1 + (sw > 2 ? 1 : 0), q % 2 ? rk[1] : rk[0]); } }      // a field of broken rock
      else if (a < 0.44) { const sx = x + 1 + Math.floor(b * 3), sw = 5 + Math.floor(h(tx, ty, 943) * 4); provOutcrop(R, sx, y + 7, sw, 4, provStone(...rk)); if (b > 0.5) R(sx + 1, y + 4, 2, 1, '#6f8a4a'); }      // a slab of rock breaking the turf
      else if (a < 0.48) { let gx = x + 3 + Math.floor(b * 4); for (let q = 0; q < 10; q++) { gx += h(tx + q, ty, 944) > 0.6 ? 1 : h(tx, ty + q, 945) > 0.6 ? -1 : 0; R(gx, y + q, 1, 1, tint(pal[3], t * 0.9)); if (q % 3 === 0) R(gx + 1, y + q, 1, 1, '#7fb0d0'); } }      // a gully, water in the bottom of it
      else if (a < 0.52) { for (let q = 0, n = 2 + Math.floor(b * 3); q < n; q++) { const gx = x + 1 + Math.floor(h(tx, ty, 946 + q) * 8), gy = y + 3 + Math.floor(h(tx, ty, 951 + q) * 5); R(gx, gy, 1, 3, '#7a8a4a'); R(gx - 1, gy, 1, 1, '#7a8a4a'); R(gx + 1, gy + 1, 1, 1, '#7a8a4a'); if (q === 0) R(gx, gy - 1, 1, 1, '#b070c0'); } }      // thistles
    }
    else if (k === T_GRASS) {
      const f = farm(tx, ty);
      if (f) {                                 // a plot under crop or left to pasture
        // What a plot is under changes with the year: green corn in spring where the wheat and the barley will stand, and
        // nothing in flower or fruit that is out of its season; the corn cut by autumn; and in winter the corn land, the
        // flax, the beans and the gourds all turned over and lying fallow.
        const PLOT_TURN = [{ 0: 1, 6: 1, 9: 1 }, null, { 1: 6, 4: 10 }, { 0: 2, 1: 2, 6: 2, 4: 2, 5: 2, 9: 2 }][se], c0 = crop(tx, ty), c = PLOT_TURN && PLOT_TURN[c0] !== undefined ? PLOT_TURN[c0] : c0, mid = tx % 4 === 2 && ty % 3 === 1, pl = h(Math.floor(tx / 4), Math.floor(ty / 3), 73);
        if (ty % 3 === 1 && !(at(tx - 1, ty) === T_GRASS && farm(tx - 1, ty) && crop(tx - 1, ty) === c0)) {      // a row of the plot that can be worked along, from this end of it to the other
          let run = 1; while (run < 8 && at(tx + run, ty) === T_GRASS && farm(tx + run, ty) && crop(tx + run, ty) === c0) run++;
          const wk = c === 2 ? 'plough' : c === 1 || ((c === 3 || c === 5) && se < 3) ? 'hoe' : (c === 0 || c === 6) && se === 1 ? 'reap' : c === 6 && se === 2 ? 'glean' : null;
          if (wk && run >= (wk === 'plough' ? 3 : 2)) fresh.work.push({ x0: x + 4, x1: x + run * 10 - 5, y: y + 6, kind: wk, seed: tx * 131 + ty });
        }
        { const v = c === 1 ? 1 : (c === 0 || c === 6) && se === 1 ? 2 : c <= 9 ? 3 : 0, j = ty * 2 * CORN_W + tx * 2; if (v) corn[j] = corn[j + 1] = corn[j + CORN_W] = corn[j + CORN_W + 1] = v; }      // (standing corn, or a plot of something else: see corn, above)
        keep = c === 7 || c === 8; provPlot(R, x, y, c, se, pl, a, mid); keep = false;
        // the bounds of the plot: a hedge, or a wall of field stones with a gap for the gate
        if (tx % 4 === 0 || ty % 3 === 0) {
          const stone = walled(tx, ty);
          for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) {
            if (tx % 4 === 0) R(x + j, y + i, 1, 1, provFieldEdge(ty % 3 * 10 + i, j, stone, 0));
            if (ty % 3 === 0) R(x + i, y + j, 1, 1, provFieldEdge(tx % 4 * 10 + i, j, stone, 23));
          }
        }
        if (mid && pl > 0.84) { R(x + 4, y + 1, 1, 7, '#6b4f2c'); R(x + 2, y + 3, 5, 1, '#6b4f2c'); R(x + 3, y, 3, 2, '#c9b890'); R(x + 3, y + 3, 3, 3, '#8a4a3a'); }      // a scarecrow
        else if (mid && pl < 0.12) provBale(R, x + 5, y + 8, true);
      }
      else if (a > 0.94) shrub(x, y, tx, ty);      // a bush, grown to its own shape
      else if (a > 0.86) {                     // long grass, bending one way or the other
        const n = 2 + Math.floor(b * 3), lean = h(tx, ty, 144) > 0.5 ? 1 : -1;
        for (let q = 0; q < n; q++) provTuft(R, x + 1 + Math.floor(h(tx, ty, 145 + q) * 8), y + 5 + Math.floor(h(tx, ty, 150 + q) * 5), lean, se);
      }
      else if (a > 0.82 && se < 2) {           // a drift of flowers, in the colours of that part of the country (in spring and summer)
        const reg = wildRegion(x + 5, y + 5), fc = reg === 'The Long Meadows' ? ['#f2e6a0', '#f4f4f0'] : reg === 'The Home Fields' ? ['#c4584a', '#f2e6a0'] : reg === 'Greywood' ? ['#b9a0e0', '#f4f4f0'] : reg === 'The Salt Shore' ? ['#e8a0c0', '#f4f4f0'] : ['#e8a0a0', '#b9a0e0'];
        for (let q = 0; q < 2 + Math.floor(b * 3); q++) provFlower(R, x + 1 + Math.floor(h(tx, ty, 155 + q) * 8), y + 3 + Math.floor(h(tx, ty, 163 + q) * 7), fc, false);
      }
      else if (a < 0.012) {                    // a tree standing by itself
        lone.push([tx, ty]);
      }
      else if (a < 0.04) {                     // stones, singly or in a scatter
        rocks(x, y, tx, ty, wildRegion(x + 5, y + 5));
      }
      else if (a < 0.05) logs(x, y, tx, ty, ['#6b4f2c', '#8a6a3a', '#c9a763']);      // a fallen trunk
      else {
        // What is left is plain grass, and plain grass is of many sorts. Each stretch is one of them: a sea of long
        // grass, clover, dry ground, thistle and dock, mole-heaved turf, a damp hollow, or rabbit ground.
        const zone = zq(wildNoise(tx / 7, ty / 7, 960), 7), dense = wildNoise(tx / 3, ty / 3, 961), g1 = h(tx, ty, 962), g2 = h(tx, ty, 963), base = col(k, tx, ty);
        if (g1 < 0.06 + dense * 0.36) {
          if (zone === 0) {
            const lean = wildNoise(tx / 10, ty / 10, 964) > 0.5 ? 1 : -1;
            for (let q = 0, n = 2 + Math.floor(g2 * 3); q < n; q++) provTuft(R, x + 1 + Math.floor(h(tx, ty, 965 + q) * 8), y + 5 + Math.floor(h(tx, ty, 972 + q) * 5), lean, se);
          }
          else if (zone === 1 && se < 2) provBush(R, x + 1 + Math.floor(g2 * 4), y + 7, 5, 2, 3, se);      // clover
          else if (zone === 2) { const pw = 4 + Math.floor(g2 * 5), px = x + Math.floor(h(tx, ty, 965) * (10 - pw)), py = y + 2 + Math.floor(h(tx, ty, 966) * 4); R(px, py, pw, 3, '#a89a62'); R(px + 1, py - 1, Math.max(1, pw - 2), 1, '#a89a62'); R(px + 1, py + 3, Math.max(1, pw - 3), 1, '#a89a62'); R(px + 1, py + 1, Math.max(1, pw - 3), 1, '#8f8250'); if (g2 > 0.5) R(px + pw - 2, py, 1, 2, '#8f8250'); }      // the turf worn through to dry earth
          else if (zone === 3) { for (let q = 0, n = 1 + Math.floor(g2 * 3); q < n; q++) { const gx = x + 1 + Math.floor(h(tx, ty, 965 + q) * 8), gy = y + 3 + Math.floor(h(tx, ty, 972 + q) * 5); if (q % 2) { R(gx - 1, gy + 1, 3, 2, '#55803a'); R(gx, gy - 2, 1, 3, '#8a5a3a'); } else { R(gx, gy, 1, 3, '#6a8a4a'); R(gx - 1, gy + 1, 1, 1, '#6a8a4a'); R(gx + 1, gy, 1, 1, '#6a8a4a'); R(gx, gy - 1, 1, 1, '#b070c0'); } } }      // dock and thistle
          else if ((zone === 4 || zone === 6) && h(tx, ty, 979) > 0.18) { for (let q = 0, n = 1 + Math.floor(g2 * 2); q < n; q++) { const gx = x + 1 + Math.floor(h(tx, ty, 965 + q) * 8), gy = y + 3 + Math.floor(h(tx, ty, 972 + q) * 5); R(gx, gy, 1, 2, tint(base, q % 2 ? 0.86 : 1.12)); R(gx + (q % 2 ? 1 : -1), gy - 1, 1, 1, tint(base, 1.16)); } }      // mostly it is only rougher grass
          else if (zone === 4) { for (let q = 0, n = 1 + Math.floor(g2 * 1.4); q < n; q++) { const mx = x + 1 + Math.floor(h(tx, ty, 965 + q) * 7), my = y + 2 + Math.floor(h(tx, ty, 972 + q) * 6); R(mx, my, 3, 2, '#7a5a3a'); R(mx + 1, my - 1, 1, 1, '#7a5a3a'); R(mx, my, 2, 1, '#94704a'); R(mx, my + 2, 4, 1, 'rgba(0,0,0,.14)'); } }      // molehills
          else if (zone === 5) { if (g2 > 0.7) { const pw = 4 + Math.floor(g1 * 20) % 4, px = x + 1 + Math.floor(h(tx, ty, 965) * (8 - pw)); R(px, y + 4, pw, 2, '#4f86ae'); R(px + 1, y + 3, Math.max(1, pw - 2), 1, '#4f86ae'); R(px + 1, y + 4, Math.max(1, pw - 3), 1, '#8fc0de'); } for (let q = 0, n = 2 + Math.floor(g2 * 3); q < n; q++) { const rx0 = x + Math.floor(h(tx, ty, 967 + q) * 10), ry0 = y + 1 + Math.floor(h(tx, ty, 973 + q) * 6); R(rx0, ry0, 1, 3, q % 2 ? '#5f8a4a' : '#4f7a44'); if (q === 0) R(rx0, ry0 - 1, 1, 1, '#6b4a2a'); } }      // a damp hollow: rushes, and standing water
          else { for (let q = 0, n = 1 + Math.floor(g2 * 1.4); q < n; q++) { const bx = x + 1 + Math.floor(h(tx, ty, 965 + q) * 7), by = y + 3 + Math.floor(h(tx, ty, 972 + q) * 5); R(bx, by, 2, 1, '#3a2a1c'); R(bx - 1, by + 1, 4, 1, '#94805a'); } if (g2 > 0.8) { const bx = x + 2 + Math.floor(g1 * 30) % 5; R(bx, y + 1, 2, 1, '#b8a888'); R(bx + 2, y, 1, 1, '#b8a888'); R(bx, y, 1, 1, '#f4f4f0'); } }      // rabbit ground: burrows, spoil at their mouths, and one out
        }
      }
    }
  } }
  // ---- the fields lie in the land: each plot takes some of the colour of the ground it was cut from, and where
  // it ends against open ground the edge is ragged, the turf coming in and the crop straggling out ----
  const fray = (tx, ty, same) => {
    const x = tx * 10, y = ty * 10;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy], sd) => {
      const o = at(tx + dx, ty + dy);
      if ((o !== T_GRASS && o !== T_MEADOW) || same(tx + dx, ty + dy) || inTown(tx + dx, ty + dy, 4)) return;
      const oc = col(o, tx + dx, ty + dy);
      for (let q = 0; q < 4; q++) {            // turf, in over the edge
        const at0 = Math.floor(h(tx, ty, 1300 + sd * 8 + q) * 9), len = Math.min(10 - at0, 1 + Math.floor(h(tx, ty, 1340 + sd * 8 + q) * 3)), dep = 1 + Math.floor(h(tx, ty, 1380 + sd * 8 + q) * 2);
        if (dx) R(dx > 0 ? x + 10 - dep : x, y + at0, dep, len, oc); else R(x + at0, dy > 0 ? y + 10 - dep : y, len, dep, oc);
      }
      for (let q = 0; q < 3; q++) {            // and rank grass and weeds along the outside of it
        const at0 = Math.floor(h(tx, ty, 1420 + sd * 8 + q) * 9), out = Math.floor(h(tx, ty, 1460 + sd * 8 + q) * 3), wc = q === 0 ? tint(oc, 0.86) : q === 1 ? tint(oc, 1.08) : tint(oc, 0.93);
        if (dx) R(dx > 0 ? x + 10 + out : x - 1 - out, y + at0, 1, 2, wc); else R(x + at0, dy > 0 ? y + 10 + out : y - 2 - out, 2, 1 + (q === 0 ? 1 : 0), wc);
      }
    });
  };
  // what is planted on a tile out beyond the fields: 0 nothing, 1 olives, 2 vines, 3 an orchard
  const grove = (tx, ty) => { if (at(tx, ty) !== T_GRASS || wildRegion(tx * 10, ty * 10) !== 'The Home Fields' || farm(tx, ty) || Math.hypot(tx - tx0, ty - ty0) < 3 || inTown(tx, ty, 4)) return 0; const d = Math.hypot(tx - tx0, ty - ty0), plot = h(Math.floor(tx / 3), Math.floor(ty / 3), 93); return d > 10.5 && d < 17 && plot > 0.7 ? (plot > 0.9 ? 1 : plot > 0.78 ? 2 : 3) : 0; };
  yield;
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    if (at(tx, ty) !== T_GRASS || !farm(tx, ty)) continue;
    const x = tx * 10, y = ty * 10, gn = parseInt(col(T_GRASS, tx, ty).slice(1), 16), tn = tone(tx, ty);
    R(x, y, 10, 10, `rgba(${gn >> 16},${(gn >> 8) & 255},${gn & 255},.24)`);
    R(x, y, 10, 10, tn < 1 ? `rgba(20,30,10,${((1 - tn) * 0.9).toFixed(3)})` : `rgba(255,250,210,${((tn - 1) * 0.9).toFixed(3)})`);
    fray(tx, ty, farm);
  }
  // ---- depth: high ground throws its shade to the south and east, and the shore has a strand ----
  // (The shade at the foot of a hill or of a wood is deepest against it and runs out to nothing a little way off: it has
  // no far edge. And where the high ground stops, the shade stops on a slant and not on the side of the square.)
  const shadeN = (x, y, tx, ty, hi, rgb, a0, far) => { const lt = at(tx - 1, ty - 1) !== hi, rt = at(tx + 1, ty - 1) !== hi; for (let q = 0; q < far; q++) { const len = 10 - (lt ? q : 0) - (rt ? q : 0); if (len > 0) R(x + (lt ? q : 0), y + q, len, 1, 'rgba(' + rgb + ',' + (a0 * (1 - q / far)).toFixed(3) + ')'); } };
  const shadeW = (x, y, tx, ty, hi, rgb, a0, far) => { const tp = at(tx - 1, ty - 1) !== hi, bt = at(tx - 1, ty + 1) !== hi; for (let q = 0; q < far; q++) { const len = 10 - (tp ? q : 0) - (bt ? q : 0); if (len > 0) R(x + q, y + (tp ? q : 0), 1, len, 'rgba(' + rgb + ',' + (a0 * (1 - q / far)).toFixed(3) + ')'); } };
  for (let ty = 0; ty < TH; ty++) { yield; for (let tx = 0; tx < TW; tx++) {
    const k = at(tx, ty), x = tx * 10, y = ty * 10;
    if (k === T_PEAK) continue;
    const n = at(tx, ty - 1), w = at(tx - 1, ty), nw = at(tx - 1, ty - 1);
    if (!wet(k) && k !== T_HILL && (n === T_PEAK || w === T_PEAK || nw === T_PEAK)) {      // (not on hill country: that is high ground too, and a pocket of it in a range is not in shadow)      // under the mountains: deepest against them, and running out ragged, not a square of it laid on the tile
      const sh = 'rgba(18,20,40,.055)';
      if (n === T_PEAK) for (let q = 0; q < 5; q++) { const len = 3 + Math.floor(h(tx * 5 + q, ty, 1362) * 6); R(x + q * 2, y, 2, len, sh); R(x + q * 2, y, 2, len >> 1, sh); }
      if (w === T_PEAK) for (let q = 0; q < 5; q++) { const len = 2 + Math.floor(h(tx, ty * 5 + q, 1363) * 5); R(x, y + q * 2, len, 2, sh); R(x, y + q * 2, len >> 1, 2, sh); }
      if (n !== T_PEAK && w !== T_PEAK) for (let q = 0; q < 3; q++) R(x, y + q, 3 - q + (h(tx, ty, 1364 + q) > 0.5 ? 1 : 0), 1, sh);
    }
    else if ((k === T_GRASS || k === T_MEADOW || k === T_SAND || k === T_ROAD) && (n === T_HILL || w === T_HILL)) { if (n === T_HILL) shadeN(x, y, tx, ty, T_HILL, '18,20,40', 0.11, 7); if (w === T_HILL) shadeW(x, y, tx, ty, T_HILL, '18,20,40', 0.08, 7); }
    else if ((k === T_GRASS || k === T_MEADOW || k === T_ROAD) && (n === T_FOREST || w === T_FOREST)) { if (n === T_FOREST) shadeN(x, y, tx, ty, T_FOREST, '10,30,10', 0.15, 6); if (w === T_FOREST) shadeW(x, y, tx, ty, T_FOREST, '10,30,10', 0.1, 5); }
  } }
  // ---- the shore ----
  // Where land meets water, the line between them is not the sides of the squares the land is laid out in. It is drawn
  // here, over what the tiles have painted. How wet a spot is, is taken between the middles of the four tiles round it
  // (so that a coast running in steps is one slant, and a corner is rounded) from a place a little to one side of the
  // spot, further in some stretches than in others (so that a bank wanders, and a straight shore is not ruled). Where
  // that makes water of a corner of land it is painted as water, and where it makes land of a corner of water, as the
  // land beside it. Then the edge itself: a strand of sand or shingle on grass, wet sand, a dark bank under trees or
  // rock; and on the water white where the open sea breaks, and elsewhere only the water lying paler against the bank.
  // Nothing of this is known to the rules: the column walks by the tiles, and may have a foot in the water's edge.
  // A bridge and the road over it are left as they were painted, and so is the ground under the town.
  yield;
  const rushes = fresh.rushes = [];      // where a stand of rushes meets the dark water of a pool
  { const wetV = new Uint8Array(TW * TH), mereV = mereT, STRAND = [T_GRASS, T_MEADOW, T_HILL], openOf = new Map();      // (mereV: a pool of the marsh, as the marsh itself has it, above)
    for (let i = 0; i < TW * TH; i++) { const k = L.t[i]; wetV[i] = k === T_WATER || k === T_BRIDGE ? 1 : 0; }
    const wetSands = {}, wetSand = c => wetSands[c] || (wetSands[c] = mixHex(c, '#6e5528', 0.18));      // sand where the water has just been: see the sand, above
    const mixes = {}, mixedOf = (c1, c2, q) => mixes[c1 + c2 + q] || (mixes[c1 + c2 + q] = mixHex(c1, c2, q / 8));
    const wv = (ax, ay) => wetV[clT(ay, TH) * TW + clT(ax, TW)];
    const lie = lieOf(wv);      // more than nothing: water (lieOf: above, before the sand)
    const wm = (ax, ay) => { const j = clT(ay, TH) * TW + clT(ax, TW); return wetV[j] | mereV[j]; }, lieM = lieOf(wm);      // (the same, with the marsh's own pools counted as water: a pool lying against a lake is one water with it, and there is no shore between them)
    fresh.wetLie = lie;      // (kept: the chart of the whole province draws its coasts by it too)
    fresh.wetLieM = lieM;    // (and with the meres: for what is seen in the water, at the end of the painting, and the light on it)
    const surf = fresh.surf = [];      // where waves break, when they come and which way the water lies
    // Ground against ground, the same way and by the same wandering line, before the water's edge is drawn over it: where
    // sand, the floor of a wood or the marsh meets other dry ground, each lends the other a corner, and the border between
    // them is not the sides of squares. (Not on a road, among the fields, or under the town; nor against rock or water,
    // which have edges of their own.) A water meadow does the same against grass and the hillside, and only against
    // those: a small one lying in grass was a paler square. (Its borders with sand, wood and marsh are theirs, above.)
    { const dryAll = k => k < T_WATER && k !== T_ROAD && k !== T_BRIDGE, lush = k => k === T_MEADOW || k === T_GRASS || k === T_HILL;
      for (const K of [T_MEADOW, T_SAND, T_FOREST, T_MARSH]) {
        const dryK = K === T_MEADOW ? lush : dryAll;
        const lieK = lieOf((ax, ay) => (L.t[clT(ay, TH) * TW + clT(ax, TW)] === K ? 1 : 0));
        for (let ty = 0; ty < TH; ty++) { if (ty & 1) yield; for (let tx = 0; tx < TW; tx++) {
          const i = ty * TW + tx, k = L.t[i]; if (!dryK(k) || farm(tx, ty) || inTown(tx, ty, 4)) continue;
          const me = k === K; let edge = false;
          for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) { const o = L.t[clT(ty + dy, TH) * TW + clT(tx + dx, TW)]; if (dryK(o) && (o === K) !== me) { edge = true; break; } }
          if (!edge) continue;
          const x = tx * 10, y = ty * 10;
          const pick = (px, py) => {      // the nearest dry tile of the other sort to a spot of this one
            const sx = px < 5 ? -1 : 1, sy = py < 5 ? -1 : 1, byX = Math.min(px, 9 - px) <= Math.min(py, 9 - py);
            for (const [dx, dy] of byX ? [[sx, 0], [0, sy], [sx, sy], [-sx, 0], [0, -sy], [sx, -sy], [-sx, sy], [-sx, -sy]] : [[0, sy], [sx, 0], [sx, sy], [0, -sy], [-sx, 0], [-sx, sy], [sx, -sy], [-sx, -sy]]) { const j = clT(ty + dy, TH) * TW + clT(tx + dx, TW), o = L.t[j]; if (dryK(o) && (o === K) !== me) return j; }
            return -1;
          };
          for (let py = 0; py < 10; py++) {
            let from = 0, was = null;
            for (let px = 0; px <= 10; px++) {
              let c = null;
              if (px < 10 && (lieK(x + px + 0.5, y + py + 0.5) > 0) !== me) { const j = pick(px, py); if (j >= 0) c = col(L.t[j], j % TW, (j - j % TW) / TW); }
              if (c !== was) { if (was) R(x + from, y + py, px - from, 1, was); from = px; was = c; }
            }
          }
        } }
      } }
    // what is known of a tile of water: whether it is the sea, whether the sea is open there (land on one side of it at most), and its country
    const waterOf = j => {
      let o = openOf.get(j); if (o) return o;
      const ax = j % TW, ay = (j - ax) / TW, sea = seaAt(ax, ay);
      let open = sea, land = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!wv(ax + dx, ay + dy)) land++;
        else if (seaM[clT(ay + dy, TH) * TW + clT(ax + dx, TW)]) open = true;
      }
      o = { sea, open: open && land <= 2, pe: peatAt(ax * 10 + 5, ay * 10 + 5), co: coldAt(ax * 10 + 5, ay * 10 + 5) };
      openOf.set(j, o); return o;
    };
    for (let ty = 0; ty < TH; ty++) { yield; for (let tx = 0; tx < TW; tx++) {
      const i = ty * TW + tx, k = L.t[i], w = wetV[i];
      if (k === T_ROAD || k === T_BRIDGE || mereV[i] || inTown(tx, ty, 2)) continue;
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) if (wetV[clT(ty + dy, TH) * TW + clT(tx + dx, TW)] !== w) { edge = true; break; }
      if (!edge) continue;
      const x = tx * 10, y = ty * 10;
      // the nearest tile of the other kind (want: 1 water, 0 land) to a spot of this one
      const pick = (px, py, want) => {
        const sx = px < 5 ? -1 : 1, sy = py < 5 ? -1 : 1, byX = Math.min(px, 9 - px) <= Math.min(py, 9 - py);
        for (const [dx, dy] of byX ? [[sx, 0], [0, sy], [sx, sy], [-sx, 0], [0, -sy], [sx, -sy], [-sx, sy], [-sx, -sy]] : [[0, sy], [sx, 0], [sx, sy], [0, -sy], [-sx, 0], [-sx, sy], [sx, -sy], [-sx, -sy]]) { const j = clT(ty + dy, TH) * TW + clT(tx + dx, TW); if (wetV[j] === want && !(want === 0 && L.t[j] === T_BRIDGE)) return j; }
        return -1;
      };
      for (let py = 0; py < 10; py++) {
        let from = 0, was = null;
        for (let px = 0; px <= 10; px++) {
          let c = null;
          if (px < 10) {
            const X = x + px, Y = y + py, f = lieM(X + 0.5, Y + 0.5);
            if (f > 0) {                           // water here
              const j = w ? i : pick(px, py, 1), W = j < 0 ? null : waterOf(j);
              if (W) {
                if (W.open && f < 0.32 && (lie(X - 0.5, Y + 0.5) <= 0 || lie(X + 1.5, Y + 0.5) <= 0 || lie(X + 0.5, Y - 0.5) <= 0 || lie(X + 0.5, Y + 1.5) <= 0)) {
                  // Take the slope across a few dots so a whole wave follows the bend of the beach.
                  const gx = lie(X + 3.5, Y + 0.5) - lie(X - 2.5, Y + 0.5), gy = lie(X + 0.5, Y + 3.5) - lie(X + 0.5, Y - 2.5), gn = Math.hypot(gx, gy);
                  if (gn > 0.001) {
                    const phase = 1.8 * wildNoise(X / 95, Y / 95, 2301) + 0.11 * wildNoise(X / 12, Y / 12, 2303);
                    surf.push({ x: X, y: Y, nx: gx / gn, ny: gy / gn, phase, seed: wildHash(X, Y, 2302) });
                  }
                }
                if (f < 0.09 && W.open) c = h(X >> 2, Y >> 2, 1913) > 0.38 ? '#abefe9' : '#70cec8';
                else if (f < 0.18 && h(X, Y, 1914) > 0.3) c = w ? 'rgba(177,235,227,.36)' : hexOf(waterRGB(sdS[j], W.sea, W.pe, W.co, true).map((v, q) => v + ([177, 235, 227][q] - v) * 0.36));
                else if (!w) c = waterHex(sdS[j], W.sea, W.pe, W.co, true);
              }
            } else if (w || f > -0.14) {           // land here: come in over the water, or the edge of it
              const j = w ? pick(px, py, 0) : i;
              if (j >= 0) {
                const o = L.t[j], ax = j % TW, ay = (j - ax) / TW, near = f > -0.14;
                if (o === T_SAND && near) c = f > -0.06 ? '#a77d52' : h(X >> 1, Y >> 1, 1917) < 0.34 ? '#e3b87a' : '#cf995c';
                else if (STRAND.includes(o)) { if (near && h(X, Y, 1915) > 0.2) c = h(X >> 1, Y >> 1, 1916) > 0.5 ? '#d2c08a' : '#bfae78'; else if (w) c = col(o, ax, ay); }
                else if (near) c = tint(col(o, ax, ay), 0.84);
                else if (w) c = o === T_SAND ? wetSand(col(o, ax, ay)) : col(o, ax, ay);
              }
            }
          }
          if (c !== was) { if (was) R(x + from, y + py, px - from, 1, was); from = px; was = c; }
        }
      }
    } }
    // The marsh's own pools (a tile of marsh that is open water: see the marsh, above) are rounded the same way, in
    // their own dark water: marsh where the line cuts a corner off a pool, pool where it runs out into the ground beside
    // it, and a darker rim along it. A pool lying against a lake or the river is one water with it, and has no line there.
    for (let ty = 0; ty < TH; ty++) { if (ty & 1) yield; for (let tx = 30; tx < TW; tx++) {
      const i = ty * TW + tx, k = L.t[i], me = mereV[i];
      if (wetV[i] || k === T_ROAD || inTown(tx, ty, 2)) continue;
      let by = !!me; if (!by) for (let dy = -1; dy <= 1 && !by; dy++) for (let dx = -1; dx <= 1; dx++) if (mereV[clT(ty + dy, TH) * TW + clT(tx + dx, TW)]) { by = true; break; }
      if (!by) continue;
      const x = tx * 10, y = ty * 10, pw = poolCols(x, y), ground = col(k, tx, ty);
      // (and where the pool is one water with a lake, its colour goes over to the lake's toward it: see lakeShare)
      const waters = roundOf(tx, ty, j => L.t[j] === T_WATER), meres = me || !waters.length ? null : roundOf(tx, ty, j => mereV[j]);
      const poolAt = (px, py) => { if (!waters.length) return pw[1]; const cx = x + px + 0.5, cy = y + py + 0.5, j = nearestOf(waters, cx, cy), dW = nearD; let dM = 0; if (meres) { nearestOf(meres, cx, cy); dM = nearD; } const q = Math.round(lakeShare(dM - dW, cx, cy) * 8); return q ? mixedOf(pw[1], lakeCol(j).hex, q) : pw[1]; };
      const oW = me && !wm(tx - 1, ty), oE = me && !wm(tx + 1, ty), oN = me && !wm(tx, ty - 1), oS = me && !wm(tx, ty + 1);      // the sides on which the pool was painted with a margin of ground and a rim: those are painted out where the water now runs on past them
      for (let py = 0; py < 10; py++) {
        let from = 0, was = null;
        for (let px = 0; px <= 10; px++) {
          let c = null;
          if (px < 10) {
            const f = lieM(x + px + 0.5, y + py + 0.5);
            if (f <= 0) { if (me) c = ground; }
            else if (f < 0.12) {
              c = pw[0];
              if (k === T_MARSH && !(px % 3) && h(x + px, y + py, 2963) < 0.13) rushes.push(x + px, y + py);
            }
            else if (!me || (oW && px < 3) || (oE && px > 6) || (oN && py < 3) || (oS && py > 6)) c = poolAt(px, py);
          }
          if (c !== was) { if (was) R(x + from, y + py, px - from, 1, was); from = px; was = c; }
        }
      }
    } }
  }
  // ---- each part of the country has its own look ----
  const farmland = (tx, ty) => farm(tx, ty) || Math.hypot(tx - tx0, ty - ty0) < 3 || inTown(tx, ty, 4);
  fresh.boats = [];
  fresh.smokes = [];
  fresh.lights = [];
  // flocks and herds: each has a home with room to wander, and is drawn live, moving (see drawHerds)
  fresh.herds = [];
  const roomFor = (tx, ty, kinds, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!kinds.includes(at(tx + dx, ty + dy))) return false; return true; };
  const herd = (kind, tx, ty, n, kinds, far, room) => {
    const x = tx * 10 + 5, y = ty * 10 + 5;
    if (!roomFor(tx, ty, kinds, room || 3) || Math.hypot(tx - tx0, ty - ty0) < 12 || fresh.herds.some(q => Math.hypot(q.x - x, q.y - y) < far)) return;
    fresh.herds.push({ kind, x, y, n, seed: tx * 977 + ty * 131 });
  };
  // Blackmere's water is black. Its marsh and all its water are darkened: as far as the marsh and the water really go,
  // dot by dot where their edges wander (see the shore), not by the squares they are reckoned in; and less and less
  // across the border of the country (see shareOf), not up to a line.
  const marshLie = lieOf((ax, ay) => (L.t[clT(ay, TH) * TW + clT(ax, TW)] === T_MARSH ? 1 : 0)), waterLie = fresh.wetLieM;
  const landBy = (tx, ty, px, py) => {      // the nearest tile of land to a spot of a tile of water (as the shore picks it)
    const sx = px < 5 ? -1 : 1, sy = py < 5 ? -1 : 1, byX = Math.min(px, 9 - px) <= Math.min(py, 9 - py);
    for (const [dx, dy] of byX ? [[sx, 0], [0, sy], [sx, sy], [-sx, 0], [0, -sy], [sx, -sy], [-sx, sy], [-sx, -sy]] : [[0, sy], [sx, 0], [sx, sy], [0, -sy], [-sx, 0], [-sx, sy], [sx, -sy], [-sx, -sy]]) { const ax = clT(tx + dx, TW), ay = clT(ty + dy, TH), o = L.t[ay * TW + ax]; if (o !== T_WATER && o !== T_BRIDGE) return o === T_ROAD ? roadUnder(ax, ay) : o; }
    return -1;
  };
  const blackWash = (tx, ty, k, x, y) => {
    const road = k === T_ROAD; if (k === T_BRIDGE || (road && roadUnder(tx, ty) !== T_MARSH)) return;      // (a road through the marsh lies on marsh, and is darkened with it, all but the road itself)
    let marsh = 0, wetN = 0, other = 0;      // of the nine tiles: marsh, water (or a crossing), and other dry ground, which the marsh has a wandering edge against
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = at(tx + dx, ty + dy); if (o === T_MARSH) marsh++; else if (o === T_WATER || o === T_BRIDGE) wetN++; else if (o < T_WATER && o !== T_ROAD) other++; }
    if (!marsh && !wetN) return;
    const S = stainOn(peatAt, x, y); if (S === 0) return;
    if (k === T_MARSH ? !other : k === T_WATER && marsh + wetN === 9) { washOn(x, y, '14,26,30', 0.16, S); return; }      // all of it marsh or water
    for (let py = 0; py < 10; py++) { let from = 0, was = 0;
      for (let px = 0; px <= 10; px++) { let q = 0;
        if (px < 10) { const X = x + px + 0.5, Y = y + py + 0.5;
          if (road ? !roadBand[(y + py) * TW * 10 + x + px] : waterLie(X, Y) > 0 || (k === T_WATER ? landBy(tx, ty, px, py) === T_MARSH : k === T_MARSH ? marshLie(X, Y) > 0 : marsh > 0 && k < T_WATER && marshLie(X, Y) > 0)) q = washStep(S, x, y, px >> 1, py >> 1); }
        if (q !== was) { if (was) R(x + from, y + py, px - from, 1, `rgba(14,26,30,${(0.16 * was / 16).toFixed(3)})`); from = px; was = q; } } }
  };
  for (let ty = 1; ty < TH - 1; ty++) { yield; for (let tx = 1; tx < TW - 1; tx++) {
    const k = at(tx, ty), x = tx * 10, y = ty * 10, a = h(tx, ty, 90), b = h(tx, ty, 91), reg = wildRegion(x + 5, y + 5);
    const sh = (sx, sy, sw) => R(sx, sy, sw, 1, 'rgba(0,0,0,.2)');
    const v1 = h(tx, ty, 440), v2 = h(tx, ty, 441), v3 = h(tx, ty, 442), v4 = h(tx, ty, 443);
    blackWash(tx, ty, k, x, y);
    if (reg === 'The Barrow Downs' && (k === T_GRASS || k === T_HILL || k === T_MEADOW)) {
      if (a > 0.965) {                         // standing stones: tall, short, leaning on a neighbour, or long since fallen
        const hh = 4 + Math.floor(b * 5);
        if (v1 > 0.85) { sh(x + 1, y + 8, 8); R(x + 1, y + 6, 7, 2, '#a8a290'); R(x + 1, y + 6, 7, 1, '#c9c3ae'); R(x + 2, y + 5, 2, 1, '#6f8a4a'); }
        else {
          sh(x + 3, y + 8, v2 > 0.6 ? 8 : 5); R(x + 4, y + 8 - hh, 2 + (b > 0.6 ? 1 : 0), hh, '#a8a290'); R(x + 4, y + 8 - hh, 1, hh, '#c9c3ae');
          if (v2 > 0.6) { R(x + 8, y + 10 - hh, 2, hh - 2, '#9a9484'); R(x + 8, y + 10 - hh, 1, hh - 2, '#bdb8a8'); if (v3 > 0.6) R(x + 4, y + 7 - hh, 6, 1, '#b5af9b'); }
          if (v4 > 0.7) R(x + 4, y + 8 - hh, 2, 1, '#6f8a4a');
        }
      }
      else if (a > 0.945) {                    // barrows: great and small, some with a door, a kerb of stones, a marker on top
        const rx = 4 + Math.floor(b * 4), ry = 2 + Math.floor(v1 * 3), cx = x + 5, cy = y + 8;
        sh(cx - rx, cy, rx * 2 + 1);
        for (let dy = -ry; dy <= 0; dy++) { const w = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry + 0.5))); R(cx - w, cy + dy, w * 2, 1, dy < -ry * 0.5 ? '#8aa862' : '#6f8f48'); R(cx + w - 2, cy + dy, 2, 1, '#5a7a3a'); }
        if (v2 > 0.4) R(cx, cy - 1, 1, 2, '#2a1d12');
        if (v3 > 0.6) { R(cx - rx - 1, cy, 1, 1, '#c9c3ae'); R(cx + rx, cy, 1, 1, '#c9c3ae'); R(cx - 2, cy + 1, 1, 1, '#c9c3ae'); R(cx + 2, cy + 1, 1, 1, '#c9c3ae'); }
        if (v4 > 0.8) R(cx, cy - ry - 2, 1, 2, '#a8a290');
      }
    } else if (reg === 'Blackmere') {
      if (k === T_MARSH && a > 0.86) {         // drowned trees, each with its own branches
        const hh = 5 + Math.floor(b * 5), t1 = x + 2 + Math.floor(v1 * 5);
        sh(t1 - 1, y + 9, 4); R(t1, y + 9 - hh, 1, hh, '#4a4038');
        for (let q = 0, n = 2 + Math.floor(v2 * 3); q < n; q++) { const by = y + 10 - hh + q * 2, dir = (q + (v3 > 0.5 ? 1 : 0)) % 2 ? 1 : -1, len = 1 + Math.floor(h(tx + q, ty, 444) * 3); R(dir > 0 ? t1 + 1 : t1 - len, by, len, 1, '#4a4038'); R(dir > 0 ? t1 + len : t1 - len, by - 1, 1, 1, '#4a4038'); }
        if (v4 > 0.8) R(t1 - 1, y + 8 - hh, 2, 1, '#1c1310');
      }
    } else if (reg === 'The Quarry Hills' && k === T_HILL) {
      if (a > 0.972) {                         // cut blocks, left where they were dressed: one, or a stack
        sh(x + 1, y + 9, 9);
        for (let q = 0, n = 1 + Math.floor(v1 * 4); q < n; q++) { const bw = 3 + Math.floor(h(tx, ty, 445 + q) * 3), bx = x + Math.floor(h(tx, ty, 449 + q) * (10 - bw)), by = y + 6 - (q % 2) * 3 - Math.floor(q / 2); R(bx, by, bw, 3, q % 2 ? '#d8d4c6' : '#e8e4d8'); R(bx, by, bw, 1, '#f8f6ee'); R(bx + bw - 1, by + 1, 1, 2, '#b8b2a0'); }
      }
      else if (a > 0.955) {                    // a working in the hillside: a face cut back in a step or two, its floor white with dust, the turf hanging over it
        const cw = 7 + Math.floor(b * 6), cx = x + Math.floor(v1 * 3) - 1, deepc = v2 > 0.45;
        R(cx - 1, y + 9, cw + 3, 1, 'rgba(0,0,0,.16)'); R(cx - 2, y + 6, cw + 4, 4, 'rgba(232,226,208,.4)');
        provBench(R, cx, y, cw, 4, false);
        R(cx, y + 4, cw, 5, '#e4cea9');
        if (deepc) provBench(R, cx + 1, y + 4, cw - 2, 3, true);
        R(cx + 1, y + 7, cw - 2, 1, '#ffeac9');
        R(cx - 1, y - 1, cw + 2, 1, '#a9a070'); R(cx - 1, y, 1, 6, '#b9ae90'); R(cx + cw, y, 1, 6, '#7f775f');
        R(cx + 2, y + 6, 3, 2, '#f1ead6'); R(cx + 2, y + 6, 3, 1, '#ffffff'); if (cw > 9) { R(cx + 6, y + 7, 3, 2, '#e2d9c0'); R(cx + 6, y + 7, 3, 1, '#f8f6ee'); }
        if (v2 > 0.5) { R(cx + cw - 3, y - 1, 1, 8, '#6b4f2c'); R(cx + cw - 1, y - 1, 1, 8, '#6b4f2c'); for (let q = 0; q < 3; q++) R(cx + cw - 3, y + 1 + q * 2, 3, 1, '#8a6a3a'); }      // a ladder left against it
        else if (v3 > 0.6) { R(cx + cw - 2, y - 6, 1, 7, '#6b4f2c'); R(cx + cw - 5, y - 6, 4, 1, '#7a5a34'); R(cx + cw - 5, y - 5, 1, 3, '#c9b890'); }                        // or a sheer-legs to lift with
      }
      else if (a > 0.94) {                     // a spoil heap: broken stone tipped in a mound, the newest of it still white
        const mw = 6 + Math.floor(b * 4), mx0 = x + Math.floor(v1 * (10 - mw));
        R(mx0 - 1, y + 8, mw + 2, 1, 'rgba(0,0,0,.16)');
        for (let i = 0; i < 4; i++) R(mx0 + 3 - i, y + 4 + i, mw - 6 + i * 2, 1, i === 0 ? '#e2d9c0' : i % 2 ? '#cfc5a8' : '#b9ae90');
        for (let q = 0; q < 5; q++) R(mx0 + Math.floor(h(tx, ty, 453 + q) * mw), y + 5 + Math.floor(h(tx, ty, 458 + q) * 3), 1, 1, q % 2 ? '#f8f6ee' : '#9c9278');
        R(mx0 + mw - 2, y + 6, 2, 2, '#9c9278');
      }
    } else if (reg === 'The Salt Shore' && k === T_SAND) {
      // (Whatever lies on this beach was set at the same corner of its tile, and down a straight shore it stood in a rank.
      // Each is moved a little, its own way: toward the land where the sea is beside it, and not into the water.)
      const seaW = wet(at(tx - 1, ty)), seaE = wet(at(tx + 1, ty)), seaN = wet(at(tx, ty - 1)), seaS = wet(at(tx, ty + 1));
      let jx = Math.floor(h(tx, ty, 466) * 7) - 3, jy = Math.floor(h(tx, ty, 467) * 5) - 2;
      if (seaW && jx < 0) jx = -jx; if (seaE && jx > 0) jx = -jx; if (seaW && seaE) jx = 0; if (seaN && jy < 0) jy = -jy; if (seaS && jy > 0) jy = -jy; if (seaN && seaS) jy = 0;
      ((x, y) => {      // (the beach, drawn from where it has been moved to)
      if (a > 0.9) {                           // salt pans: a single pan, or a run of them
        const cols = 1 + Math.floor(v1 * 2), rows = 1 + Math.floor(v2 * 2), pw = Math.floor(8 / cols), ph = Math.floor(6 / rows);
        R(x + 1, y + 2, 8, 6, '#a39a7a');
        for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) { const dry = h(tx + cx, ty + cy, 463) > 0.5; R(x + 1 + cx * pw + 1, y + 2 + cy * ph + 1, pw - 1, ph - 1, dry ? '#ffffff' : '#cfe0e8'); }
        if (v3 > 0.6) { R(x + 8, y, 2, 2, '#ffffff'); R(x + 7, y + 1, 4, 1, '#eef0ee'); }
      }
      else if (a > 0.86) { const rl = 4 + Math.floor(b * 4), rx0 = x + 1; sh(rx0, y + 8, rl + 1); R(rx0, y + 3, 1, 5, '#6b4f2c'); R(rx0 + rl, y + 3, 1, 5, '#6b4f2c'); R(rx0, y + 3, rl + 1, 1, '#6b4f2c'); for (let q = 1; q < rl; q += 2) R(rx0 + q, y + 4, 1, 2 + Math.floor(h(tx + q, ty, 464) * 2), '#c9c3ae'); }      // fish drying on a rack
      else if (a > 0.83) { sh(x + 1, y + 8, 9); R(x + 1, y + 5, 8, 3, v1 > 0.5 ? '#7a5a34' : '#5e6a7a'); R(x + 2, y + 4, 6, 1, v1 > 0.5 ? '#94703f' : '#7a8696'); R(x + 1, y + 7, 8, 1, '#3a2a1c'); }      // a boat turned over above the tide
      else if (a > 0.81) { R(x + 1, y + 2, 1, 7, '#6b4f2c'); R(x + 8, y + 2, 1, 7, '#6b4f2c'); for (let q = 0; q < 4; q++) R(x + 2, y + 3 + q, 6, 1, q % 2 ? '#a39a84' : 'rgba(163,154,132,.5)'); }      // a net between two poles
      })(x + jx, y + jy);
    } else if (reg === 'The Long Meadows' && (k === T_MEADOW || k === T_GRASS) && !farmland(tx, ty)) {
      if (a > 0.972) { if (v2 > 0.6) provBale(R, x + 5, y + 8, true); else provStook(R, x + 4 + Math.floor(b * 3), y + 8); }
      else if (a > 0.94) herd('sheep', tx, ty, 3 + Math.floor(v1 * 5), [T_GRASS, T_MEADOW], 70);                       // a flock of sheep makes its home here
      else if (a > 0.925) herd('cattle', tx, ty, 2 + Math.floor(v1 * 3), [T_GRASS, T_MEADOW], 90);                     // or a few head of cattle
    } else if (reg === 'The High Fells' && k === T_HILL) {
      if (a > 0.9) {      // snow lying in the hollows
        if (se !== 1) for (let q = 0, n = 2 + Math.floor(v1 * 2); q < n; q++) { const sw = 3 + Math.floor(h(tx, ty, 494 + q) * 5), sx = x + Math.floor(h(tx, ty, 497 + q) * (10 - sw)), sy = y + 2 + q * 2; R(sx, sy, sw, 2, '#f2efe6'); R(sx + 1, sy + 2, Math.max(1, sw - 2), 1, '#d8d4c8'); }
      }
      else if (a > 0.84) { const bw = 3 + Math.floor(b * 4), bh = 2 + Math.floor(v1 * 3), bx = x + 1 + Math.floor(v2 * (8 - bw)); sh(bx, y + 8, bw + 1); R(bx, y + 8 - bh, bw, bh, '#8a8478'); R(bx + 1, y + 7 - bh, Math.max(1, bw - 2), 1, '#a39c88'); R(bx, y + 8 - bh, Math.max(1, bw >> 1), 1, '#bdb8ac'); if (v3 > 0.7) R(bx + 1, y + 6 - bh, 2, 1, '#6f8a5a'); }      // a boulder, some with moss
      else if (a > 0.82) { sh(x + 3, y + 8, 5); R(x + 3, y + 6, 5, 2, '#9a958a'); R(x + 4, y + 4, 3, 2, '#a8a398'); R(x + 5, y + 2, 1, 2, '#bdb8ac'); }      // a cairn, to mark the way
    } else if (reg === 'The Home Fields' && k === T_GRASS && !farmland(tx, ty)) {
      const d = Math.hypot(tx - tx0, ty - ty0), px = Math.floor(tx / 3), py = Math.floor(ty / 3), plot = h(px, py, 93), pv = h(px, py, 94);
      if (d > 10.5 && d < 17 && plot > 0.7) {                         // vineyards, olive groves and orchards beyond the fields
        if (plot > 0.9 ? se >= 2 : plot <= 0.78 && se === 2) { if ((tx * 3 + ty * 5) % 4 === 0) fresh.work.push({ x0: x + 5, x1: x + 5, y: y + 9, kind: plot > 0.9 ? 'olives' : 'gather', seed: tx * 173 + ty * 7 }); }      // (the olives are beaten down in autumn and on into the winter, and the orchards picked in autumn: see drawFieldWork)
        if (plot > 0.9) {                      // olives: old trees, each where it happened to grow
          R(x, y, 10, 10, pv > 0.5 ? 'rgba(150,150,96,.38)' : 'rgba(170,170,120,.38)'); fray(tx, ty, (ax, ay) => grove(ax, ay) === 1);
          keep = true;
          for (let q = 0; q < 2; q++) provFruitTree(R, x + 2 + q * 4 + Math.floor(h(tx, ty, 500 + q) * 2), y + 5 + q * 4, se, true);
          keep = false;
        } else if (plot > 0.78) {              // vines: the rows run one way on one plot and the other way on the next
          keep = true; provVines(R, x, y, se, pv); keep = false;
          fray(tx, ty, (ax, ay) => grove(ax, ay) === 2);
        } else {                               // an orchard, in blossom or in fruit
          if (se === 0 && (tx + ty) % 2 === 0) fresh.shed.push(x + 5, y + 8, 4, 7);
          R(x, y, 10, 10, 'rgba(120,160,70,.3)');
          keep = true;
          for (let q = 0, n = 1 + Math.floor(v1 * 2); q < n; q++) provFruitTree(R, x + 3 + Math.floor(h(tx, ty, 512 + q) * 4), y + (n === 1 ? 8 : 5 + q * 4), se, false, pv > 0.5);
          keep = false;
        }
      }
    }
    if (reg === 'The Home Fields' && k === T_GRASS && !farmland(tx, ty) && a > 0.985) herd('sheep', tx, ty, 3 + Math.floor(v1 * 3), [T_GRASS, T_MEADOW], 110);
    else if ((reg === 'The High Fells' || reg === 'The Quarry Hills') && k === T_HILL && a < 0.012) herd('goats', tx, ty, 2 + Math.floor(v1 * 4), [T_HILL, T_GRASS], 110);
    else if ((reg === 'Greywood' || reg === 'The Barrow Downs' || reg === 'The Long Meadows') && (k === T_GRASS || k === T_MEADOW) && a < 0.05 && [3, 4].some(q => at(tx - q, ty) === T_FOREST || at(tx + q, ty) === T_FOREST || at(tx, ty - q) === T_FOREST || at(tx, ty + q) === T_FOREST)) herd('deer', tx, ty, 2 + Math.floor(v1 * 3), [T_GRASS, T_MEADOW], 150, 2);
    else { const c1 = h(tx, ty, 1260), nearWood = [2, 3].some(q => at(tx - q, ty) === T_FOREST || at(tx + q, ty) === T_FOREST || at(tx, ty - q) === T_FOREST || at(tx, ty + q) === T_FOREST), nearWater = [2, 3].some(q => wet(at(tx - q, ty)) || wet(at(tx + q, ty)) || wet(at(tx, ty - q)) || wet(at(tx, ty + q)));
      if ((reg === 'The Long Meadows' || reg === 'The Home Fields' || reg === 'The Barrow Downs') && (k === T_MEADOW || k === T_GRASS) && !farmland(tx, ty) && c1 < 0.012) herd('horses', tx, ty, 2 + Math.floor(v1 * 4), [T_GRASS, T_MEADOW], 170);                 // horses running loose
      else if ((k === T_GRASS || k === T_MEADOW) && nearWood && !farmland(tx, ty) && c1 > 0.975 && reg !== 'The High Fells') herd('pigs', tx, ty, 3 + Math.floor(v1 * 4), [T_GRASS, T_MEADOW], 170, 1);                                                            // pigs put out under the trees
      else if ((k === T_GRASS || k === T_MEADOW) && nearWater && c1 > 0.94 && c1 <= 0.975) herd('geese', tx, ty, 3 + Math.floor(v1 * 5), [T_GRASS, T_MEADOW, T_SAND], 150, 1);                                                                                   // geese by the water
      else if (k === T_MARSH && c1 < 0.03) herd('cranes', tx, ty, 2 + Math.floor(v1 * 3), [T_MARSH], 140, 1);                                                                                                                                              // cranes standing in the marsh
    }
    // poplars along the roads near the town: a tall one, a short one, sometimes two together
    if (k === T_GRASS && !farmland(tx, ty) && b > 0.86 && Math.hypot(tx - tx0, ty - ty0) < 30 && (at(tx, ty + 1) === T_ROAD || at(tx, ty - 1) === T_ROAD || at(tx + 1, ty) === T_ROAD || at(tx - 1, ty) === T_ROAD)) {
      const poplar = (px, hh, c1, c2) => { sh(px - 1, y + 9, 5); R(px, y + 6, 1, 3, '#4a3320'); for (let q = 0; q < hh; q++) { const w2 = q < 2 || q > hh - 3 ? 1 : 2; R(px - (w2 >> 1), y + 6 - hh + q, w2 + 1, 1, q % 3 ? c1 : c2); } };
      poplar(x + 3 + Math.floor(v1 * 3), 6 + Math.floor(v2 * 6), '#3f6a2c', '#57863a');
      if (v3 > 0.7) poplar(x + 8, 5 + Math.floor(v4 * 4), '#356026', '#4c7a34');
    }
    // fishing boats lie off the Salt Shore (they are drawn live, bobbing): open water, a little way out
    if (reg === 'The Salt Shore' && wet(k) && a > 0.992 && wet(at(tx + 1, ty)) && wet(at(tx - 1, ty)) && fresh.boats.filter(q => !q[2]).length < 9) fresh.boats.push([x + 5, y + 5]);
    if (wet(k)) {                              // galleys and a warship out at sea, punts and rafts on the lakes, coracles on the mere
      const sdv = shoreD[ty * TW + tx], seaT = tx < 16 || reg === 'The Salt Shore' || !!seaM[ty * TW + tx], c2 = h(tx, ty, 1270), c3 = h(tx, ty, 1271), clear = r => !fresh.boats.some(q => Math.hypot(q[0] - x, q[1] - y) < r), count = kd => fresh.boats.filter(q => q[2] === kd).length;
      if (seaT && sdv >= 6 && c2 > 0.985 && count('galley') < 3 && clear(140)) fresh.boats.push([x + 5, y + 5, 'galley']);
      else if (seaT && sdv >= 7 && c2 < 0.01 && count('warship') < 1 && clear(140)) fresh.boats.push([x + 5, y + 5, 'warship']);
      else if (!seaT && sdv >= 2 && sdv < 250 && c2 > 0.9 && clear(70)) { const kd = reg === 'Blackmere' ? 'coracle' : c3 > 0.5 ? 'raft' : 'punt'; if (count(kd) < 4) fresh.boats.push([x + 5, y + 5, kd]); }
    }
  } }
  // The farms stand over the fields, and over whoever walks behind them.
  [[-6, -5], [7, 6], [-8, 4], [6, -7], [-3, 8]].forEach(([dx, dy], n) => {
    const tx = tx0 + dx, ty = ty0 + dy, k = at(tx, ty);
    if (k !== T_GRASS && k !== T_MEADOW) return;
    const x = tx * 10, y = ty * 10;
    posts.push({ y: y + 9, d: () => { house(y + 9); provFarmstead(R, x, y, n); house(); } });
    if (n !== 3) fresh.smokes.push({ x: tx * 10 + 3, y: ty * 10 - 5 });
  });
  // what stands up from the ground is gathered first and drawn from the back of the picture to the front, so that
  // each thing overlaps what is behind it. Nothing is stamped: every tree and every mountain is made for its own spot.
  const feats = posts.slice();
  // ---- the crossings: each is one bridge, laid straight from the road on one bank to the road on the other ----
  for (const B of crossings) {
    const ends = []; for (const [bx, by] of B.tiles) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(bx + dx, by + dy) === T_ROAD && !ends.some(e => e[0] === bx + dx && e[1] === by + dy)) ends.push([bx + dx, by + dy]);
    let A = null, Z = null, far = -1;
    for (const e1 of ends) for (const e2 of ends) { const d = Math.hypot(e1[0] - e2[0], e1[1] - e2[1]); if (d > far) { far = d; A = e1; Z = e2; } }
    if (!A || far < 1) { const xs = B.tiles.map(q => q[0]), ys = B.tiles.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (B.across) { A = [x0 - 1, (y0 + y1) >> 1]; Z = [x1 + 1, (y0 + y1) >> 1]; } else { A = [(x0 + x1) >> 1, y0 - 1]; Z = [(x0 + x1) >> 1, y1 + 1]; } }
    const bxs = B.tiles.map(q => q[0]), bys = B.tiles.map(q => q[1]), straight = Math.min(...bys) === Math.max(...bys) ? 'h' : Math.min(...bxs) === Math.max(...bxs) ? 'v' : '';
    if (straight === 'h') { A = [Math.min(...bxs) - 1, bys[0]]; Z = [Math.max(...bxs) + 1, bys[0]]; }
    else if (straight === 'v') { A = [bxs[0], Math.min(...bys) - 1]; Z = [bxs[0], Math.max(...bys) + 1]; }
    const legs = [[A, Z]]; if (!straight) for (const e of ends) if (e !== A && e !== Z && Math.min(Math.hypot(e[0] - A[0], e[1] - A[1]), Math.hypot(e[0] - Z[0], e[1] - Z[1])) > 2) legs.push([e, [Math.round((A[0] + Z[0]) / 2), Math.round((A[1] + Z[1]) / 2)]]);      // a third road coming onto it: a spur to the middle
    for (const [P, Q] of legs) {
      // from the edge of the one road tile to the edge of the other, so that it stands on both banks
      const ax = P[0] * 10 + 5, ay = P[1] * 10 + 5, zx = Q[0] * 10 + 5, zy = Q[1] * 10 + 5, wide = Math.abs(zx - ax) >= Math.abs(zy - ay), n = Math.max(Math.abs(zx - ax), Math.abs(zy - ay)), sx = Math.sign(zx - ax), sy = Math.sign(zy - ay);
      feats.push({ y: Math.min(ay, zy) - 6, d: () => {
        for (let i = 3; i <= n - 3; i++) {
          const u = wide ? ax + sx * i : Math.round(ax + (zx - ax) * i / n), v = wide ? Math.round(ay + (zy - ay) * i / n) : ay + sy * i, over = wet(at(Math.floor(u / 10), Math.floor(v / 10))) || at(Math.floor(u / 10), Math.floor(v / 10)) === T_BRIDGE;
          provCrossing(R, u, v, i - 3, n - 6, wide, B.style, over);
        }
      } });
    }
  }
  const WOOD = { blight: 0.14, thin: 0.72, old: 0.64, young: 0.28, turn: 0.885 };
  fresh.wood = WOOD;
  const peakDepth = (tx, ty) => { for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && at(tx + dx, ty + dy) !== T_PEAK) return r; return 5; };
  const tree = (cx, cy, kind, sz, f, early) => {
    const stood = firmK, was = keep;
    firmK = 2; keep = true;      // the tree has already taken its colours for the season
    try {
      const coat = provTreeSeason(kind, se, h(cx, cy, 2401), early);
      if (!solid) {
        const { wd, up } = provTreeSize(kind, sz);
        overs.push({ x0: cx - wd, x1: cx + wd + 1, y0: cy - up, base: cy + 1, tree: true, soft: true, kind, d: () => tree(cx, cy, kind, sz, f, early) });
        if (se === 2 && kind === 'blossom' && h(cx, cy, 2403) > 0.78) fresh.work.push({ x0: cx, x1: cx, y: cy + 1, kind: 'ladder', seed: cx * 31 + cy, wd, up });      // (a fruit tree, picked from a ladder)
        if (coat > 0) fresh.shed.push(cx, cy, coat, Math.round(up * 0.67));
        R(cx - sz, cy + 1, sz * 2 + 1, 1, coat < 0 ? 'rgba(0,0,0,.16)' : 'rgba(14,26,28,.37)');
      }
      const light = se === 0 && coat === 0 && !provEvergreen(kind) ? f * 1.05 : f;
      provTreePaint(R, cx, cy, kind, sz, coat, c => tint(c, light));
    } finally { keep = was; firmK = stood; }
  };
  // which trees grow where
  const species = (tx, ty, reg, r) => {
    const nn = north(tx, ty) + (r - 0.5) * 0.24;
    if (reg === 'Greywood') return r < 0.1 ? 'dead' : r < 0.4 ? 'fir' : r < 0.68 ? 'oak' : r < 0.84 ? 'birch' : 'yew';
    if (reg === 'Blackmere') return r < 0.25 ? 'dead' : r < 0.7 ? 'willow' : 'fir';
    if (reg === 'The Salt Shore') return r < 0.4 ? 'stone' : r < 0.58 ? 'cypress' : r < 0.84 ? 'olive' : 'oak';
    if (reg === 'The Quarry Hills') return r < 0.28 ? 'cypress' : r < 0.55 ? 'pine' : r < 0.8 ? 'olive' : 'oak';
    if (reg === 'The High Fells' || reg === 'The Barrow Downs') return r < 0.48 ? 'pine' : r < 0.68 ? 'fir' : r < 0.86 ? 'larch' : 'birch';
    if (reg === 'The Home Fields') return r < 0.15 ? 'blossom' : r < 0.45 ? 'beech' : r < 0.74 ? 'oak' : r < 0.88 ? 'chestnut' : 'poplar';
    if (nn > 0.6) return r < 0.52 ? 'pine' : r < 0.76 ? 'larch' : 'birch';
    return r < 0.34 ? 'oak' : r < 0.6 ? 'beech' : r < 0.78 ? 'chestnut' : r < 0.9 ? 'birch' : 'poplar';
  };
  // Places there is only one of. Each is set down where it belongs: on ground of the right kind, in its own part of
  // the country, clear of the town, of the places you can visit, and of each other. They are scenery: nothing is
  // found at them, and the column walks past.
  const marks = [];
  const siteTiles = L.sites.map(q => [q.tx, q.ty]).concat(WILD_FIXED.map(q => [q.tx, q.ty]));
  const sh2 = (sx, sy, sw) => R(sx, sy, sw, 2, 'rgba(0,0,0,.2)');
  const on = (kinds, reg) => (tx, ty) => kinds.includes(at(tx, ty)) && kinds.includes(at(tx + 1, ty)) && kinds.includes(at(tx + 2, ty)) && kinds.includes(at(tx + 1, ty - 1)) && (!reg || wildRegion(tx * 10 + 5, ty * 10 + 5) === reg);
  const byRoad = (tx, ty) => [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 2], [0, -2]].some(([dx, dy]) => at(tx + dx, ty + dy) === T_ROAD);
  const byWater = (tx, ty) => [[0, 1], [0, -1], [1, 0], [-1, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dy]) => wet(at(tx + dx, ty + dy)));
  // A landmark does not sit on untouched grass. The ground about it is trodden, paved, strewn or scorched according
  // to what it is, and where a road passes near, feet have worn a path across to it.
  const APRON = { 'The great oak': 'worn', 'The old arch': 'worn', 'The wine press': 'worn', 'The mill': 'worn', 'The bee garden': 'worn', "The shepherds' fold": 'worn', 'The gallows': 'worn', 'The needle': 'worn', "The giant's table": 'worn',
    'A villa in its garden': 'paved', 'The beacon': 'paved', 'The watchtower': 'paved', 'The great quarry': 'rubble', 'The unfinished columns': 'rubble', 'The broken aqueduct': 'rubble', 'The fallen colossus': 'rubble', 'The lime kiln': 'rubble',
    'A burnt village': 'scorch', 'The ring of stones': 'ring', 'The sacred grove': 'worn', 'The white temple': 'paved', 'The fort': 'worn', 'The old arena': 'rubble', 'The ferry': 'worn', 'The barrow of kings': 'worn' };
  const apron = (x, y, r, name, tx, ty) => {
    const kind = APRON[name], cx = x + r, cy = y + 8, v = q => wildHash(tx * 31 + ty, q, 1320);
    if (kind) {
      const rx = r + 7, ry = kind === 'ring' ? 12 : 6, c = kind === 'paved' ? 'rgba(196,188,166,.6)' : kind === 'rubble' ? 'rgba(190,184,164,.35)' : kind === 'scorch' ? 'rgba(40,34,28,.3)' : kind === 'ring' ? 'rgba(90,120,60,.3)' : 'rgba(150,126,82,.32)';
      for (let dy = -ry; dy <= ry; dy++) { const w = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry + 0.5)) + (v(dy + 20) - 0.5) * 4); if (w > 0) R(cx - w + Math.round((v(dy + 60) - 0.5) * 3), cy + dy - (kind === 'ring' ? 5 : 0), w * 2, 1, c); }
      for (let q = 0; q < 16; q++) { const an = q / 16 * Math.PI * 2 + v(q + 200), ex = Math.round(cx + Math.cos(an) * (rx + 1 + v(q + 220) * 4)), ey = Math.round(cy + Math.sin(an) * (ry + 1 + v(q + 240) * 2)) - (kind === 'ring' ? 5 : 0); R(ex, ey, 2 + Math.floor(v(q + 260) * 3), 1, c); }      // it frays into the grass at its edge
      if (kind === 'paved') for (let q = 0; q < 10; q++) { const fx = cx - rx + 3 + Math.floor(v(q) * (rx * 2 - 8)), fy = cy - 3 + Math.floor(v(q + 10) * 6); R(fx, fy, 3 + Math.floor(v(q + 30) * 3), 2, q % 2 ? 'rgba(226,220,200,.6)' : 'rgba(150,142,122,.5)'); }
      else if (kind === 'rubble') for (let q = 0; q < 12; q++) R(cx - rx + 2 + Math.floor(v(q) * (rx * 2 - 4)), cy - 4 + Math.floor(v(q + 12) * 9), 1 + (q % 3 === 0 ? 1 : 0), 1, q % 2 ? '#f0ece0' : '#b8b2a0');
      else if (kind === 'worn') for (let q = 0; q < 5; q++) R(cx - rx + 3 + Math.floor(v(q) * (rx * 2 - 6)), cy - 3 + Math.floor(v(q + 12) * 7), 2, 1, q % 2 ? 'rgba(120,98,60,.5)' : 'rgba(190,170,120,.5)');
      else if (kind === 'scorch') for (let q = 0; q < 8; q++) R(cx - rx + 3 + Math.floor(v(q) * (rx * 2 - 6)), cy - 4 + Math.floor(v(q + 12) * 8), 2, 1, q % 3 ? '#1c1814' : '#8a8478');
      else if (kind === 'ring') for (let an = 0; an < Math.PI * 2; an += 0.09) { R(Math.round(cx + Math.cos(an) * (rx + 3)), Math.round(cy - 5 + Math.sin(an) * (ry + 1)), 2, 1, Math.sin(an) > 0 ? 'rgba(40,60,30,.35)' : 'rgba(190,210,140,.3)'); }      // the bank and ditch thrown up round it
    }
    // the path: to the nearest road within reach, across open ground only
    let best = null, bd = 1e9;
    for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 12; dx++) if (at(tx + dx, ty + dy) === T_ROAD) { const d = Math.hypot(dx - 1, dy - 1); if (d < bd) { bd = d; best = [(tx + dx) * 10 + 5, (ty + dy) * 10 + 5]; } }
    if (best && bd > 1.5) { const n = Math.ceil(Math.hypot(best[0] - cx, best[1] - (cy + 2)) / 2); let wob = 0; for (let q = 0; q <= n; q++) { const f = q / n, px = cx + (best[0] - cx) * f, py = cy + 2 + (best[1] - cy - 2) * f, k2 = at(Math.floor(px / 10), Math.floor(py / 10)); wob += (v(q + 100) - 0.5) * 1.2; wob *= 0.9; if (k2 !== T_GRASS && k2 !== T_MEADOW && k2 !== T_HILL && k2 !== T_SAND) continue; if (v(q + 300) > 0.12) R(Math.round(px + wob * 3 * Math.sin(f * Math.PI)), Math.round(py), 2, 2, q % 3 ? 'rgba(158,134,88,.5)' : 'rgba(184,160,112,.5)'); } }
  };
  // ---- every landmark, dressed: what lies under it (u: a shadow thrown, the ground worn or stained) and what was
  // added over it (o: the light and dark of its form, what it is made of, and what stands about it). The thing
  // itself is drawn between the two, where it always was, so whatever moves on it still sits where it should. ----
  const lmV = (q, k2) => wildHash(q, k2, 2000);
  const lmDab = (x0, y0, w, hh, n, cols, sd) => { for (let q = 0; q < n; q++) R(x0 + Math.floor(lmV(q, sd) * w), y0 + Math.floor(lmV(q, sd + 1) * hh), 1 + Math.floor(lmV(q, sd + 2) * 2), 1, cols[q % cols.length]); };
  const lmSoft = (cx, cy, rx, ry, c, sd) => { for (let dy = -ry; dy <= ry; dy++) { const w = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry + 0.5)) + (lmV(dy + 40, sd || 3) - 0.5) * 3); if (w > 0) R(cx - w + Math.round((lmV(dy + 80, sd || 3) - 0.5) * 2), cy + dy, w * 2, 1, c); } };
  const lmSdw = (x0, y0, w, n) => { for (let i = 0; i < n; i++) R(x0 + i * 2, y0 + i, w, 1, 'rgba(0,0,0,.09)'); };      // a shadow lying away to the south and east
  // what the country does to anything that stands in it long enough: snow, moss, sand, reed, heather, flowers
  const lmWeather = (x, y, r, sd) => {
    const reg = wildRegion(x + r, y), w = r * 2 + 18, x0 = x - 9;
    if (reg === 'The High Fells') { lmDab(x0, y + 6, w, 7, 9, ['#f4f6fa', '#e2e8f0', '#f4f6fa'], 300 + sd); for (let q = 0; q < 3; q++) { const dx = x0 + Math.floor(lmV(q, 303 + sd) * (w - 6)); R(dx, y + 9 + (q % 2), 5, 2, '#f4f6fa'); R(dx + 1, y + 11 + (q % 2), 4, 1, '#c9d2de'); } }
    else if (reg === 'Greywood') { lmDab(x0, y + 5, w, 8, 8, ['#b45f2c', '#d4a43a', '#8f4422', '#6f8a5a'], 310 + sd); for (let q = 0; q < 3; q++) { const fx = x0 + Math.floor(lmV(q, 313 + sd) * w), fy = y + 8 + (q % 3); R(fx, fy, 1, 2, '#4f8a3a'); R(fx - 1, fy - 1, 1, 1, '#6faa4e'); R(fx + 1, fy - 1, 1, 1, '#6faa4e'); } }
    else if (reg === 'The Salt Shore') { lmDab(x0, y + 6, w, 7, 8, ['#f0e2b4', '#e2d2a0', '#f8f4ea'], 320 + sd); for (let q = 0; q < 3; q++) { const gx = x0 + Math.floor(lmV(q, 323 + sd) * w); R(gx, y + 7 + q, 1, 3, '#8a9a5a'); R(gx + 1, y + 8 + q, 1, 2, '#a8b472'); } }
    else if (reg === 'Blackmere') { for (const side of [x0 - 2, x0 + w - 2]) for (let q = 0; q < 3; q++) { R(side + q * 2, y + 4 + (q % 2) * 2, 1, 6, '#8a9a4a'); R(side + q * 2, y + 3 + (q % 2) * 2, 1, 1, '#5a4326'); } lmDab(x0, y + 8, w, 5, 6, ['#5a7a3a', '#3d5a52', '#7a8a4a'], 330 + sd); }
    else if (reg === 'The Barrow Downs') lmDab(x0, y + 4, w, 9, 12, ['#b070c0', '#9a5aa8', '#c890d0', '#86ac58'], 340 + sd);
    else if (reg === 'The Long Meadows') lmDab(x0, y + 4, w, 9, 12, ['#f2e6a0', '#f4f4f0', '#e8a0c0', '#b9a0e0'], 350 + sd);
    else if (reg === 'The Quarry Hills') lmDab(x0, y + 6, w, 7, 9, ['#e2d9c0', '#b9ae90', '#f1ead6'], 360 + sd);
    else lmDab(x0, y + 5, w, 8, 9, ['#f4f4f0', '#f0d840', '#c23b2e'], 370 + sd);
  };

  // ---- the ones that were still slight for what they are, made greater: more of the same thing behind and about
  // the first of it, so that a crag is a crag and a ring of stones a ring you could lose a cart in ----
  const lmRock = (cx, top, base, w0, grow, lit, dark, mid, sd) => { for (let i = 0; i < base - top; i++) { const w = Math.max(1, Math.round(w0 + i * grow + (lmV(i, sd) - 0.5) * 3)), sh = Math.round((lmV(i >> 2, sd + 1) - 0.5) * 2); R(cx - w + sh, top + i, w, 1, i % 6 === 5 ? mid : lit); R(cx + sh, top + i, w + 1, 1, i % 5 === 3 ? tint(dark, 0.86) : dark); if (lmV(i, sd + 2) > 0.7) R(cx - w + sh + 1, top + i, 2, 1, tint(lit, 1.12)); } };
  // The pictures of the landmarks, and what is added to them, are written above this function (provMarks, provAvenue,
  // provDress, provGreater), and are handed its brushes here.
  const BRUSH = { R, sh2, tree, house, lmSoft, lmDab, lmSdw, lmRock };
  const AVENUE = provAvenue(BRUSH), DRESS = provDress(BRUSH), GREATER = provGreater(BRUSH);
  const AQ = L.aqueduct || [], underAq = (px, py, room) => { for (let i = 0; i + 1 < AQ.length; i++) { const a = AQ[i], b = AQ[i + 1], vx = b[0] - a[0], vy = b[1] - a[1], k = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy || 1))); if (Math.hypot(px - a[0] - vx * k, py - a[1] - vy * k) < room) return true; } return false; };      // nothing is built under the arches
  // ---- the country a place makes round itself ----
  // A wine press stands among vines, a quarry among cut rock, a mill among corn. Round each such place the ground for a
  // good way out is what that place has made it. Each is laid before the place itself and before the trees, only on
  // ground that suits it, and never over a road, a farm plot, another place or another landmark.
  const setKinds = { base: [T_GRASS, T_MEADOW], hill: [T_GRASS, T_MEADOW, T_HILL], shore: [T_GRASS, T_MEADOW, T_SAND], wood: [T_GRASS, T_MEADOW, T_FOREST], bog: [T_GRASS, T_MEADOW, T_MARSH] };
  // (A mill grinds what the farms bring to it: the corn grows round the barns, not round the mills.)
  const SET_OF = { 'The wine press': 'vines', 'A vineyard house': 'vines', 'The great quarry': 'quarry', 'The lime kiln': 'quarry', 'The unfinished columns': 'quarry', 'A lime kiln': 'quarry',
    'A field barn': 'corn', 'The bee garden': 'flowers', "A beekeeper's cottage": 'flowers', "The shepherds' fold": 'pasture', "A shepherd's hut": 'pasture',
    'The charcoal burners': 'felled', "A charcoal burner's clamp": 'felled', "A woodcutter's cabin": 'felled', 'An old battlefield': 'battle', 'A burnt village': 'burnt', 'The barrow of kings': 'barrows', 'The fort': 'fort',
    'The hot spring': 'spring', 'A villa in its garden': 'garden', "The fishers' huts": 'fishers', "A fisherman's hut": 'fishers', "A peat cutter's hut": 'peat',
    'The eagle rock': 'moor', 'The wolf stone': 'moor', 'The needle': 'moor', "The giant's table": 'moor', 'The ring of stones': 'moor' };
  const SET_GROUND = { quarry: 'hill', barrows: 'hill', spring: 'hill', moor: 'hill', fishers: 'shore', felled: 'wood', burnt: 'wood', peat: 'bog' };
  const setting = (x, y, r, name, sd) => {
    const kind = SET_OF[name]; if (!kind) return;
    const big = kind === 'corn', kinds = setKinds[SET_GROUND[kind] || 'base'], cx = x + r, cy = y, RX = r + (big ? 66 : 40), RY = big ? 48 : 31, v = q => lmV(q, 3000 + sd);      // a farm's fields run a good deal further than a quarry's spoil
    const self = marks.find(m => m.name === name && m.x === x && m.y === y);
    const ok = (px, py, under) => {
      if (!under && px > x - 9 && px < x + 2 * r + 9 && py > y - 26 && py < y + 15) return false;             // not under the place itself (but what stains the ground lies there too, under it: wash, below)
      const dx = (px - cx) / RX, dy = (py - cy) / RY, e = dx * dx + dy * dy; if (e > 1 + (wildHash(Math.round(px / 6), Math.round(py / 6), 3100 + sd) - 0.5) * 0.35) return false;      // a ragged edge to it
      const ttx = Math.floor(px / 10), tty = Math.floor(py / 10), k = at(ttx, tty);
      if (!kinds.includes(k) || farm(ttx, tty) || inTown(ttx, tty, 4)) return false;
      for (const [ox, oy] of [[-6, 0], [6, 0], [0, -6], [0, 6]]) { const k2 = at(Math.floor((px + ox) / 10), Math.floor((py + oy) / 10)); if (k2 === T_ROAD || k2 === T_BRIDGE) return false; }      // and it keeps a little off the road
      if (siteTiles.some(([sx, sy]) => Math.abs(sx - ttx) < 3 && Math.abs(sy - tty) < 3)) return false;
      for (const m of marks) if (m !== self && Math.abs(m.x + m.r - px) < m.r + 14 && Math.abs(m.y - py) < 26) return false;
      return true;
    };
    const dot = (px, py, w, hh, c) => { if (ok(px, py)) R(px, py, w, hh, c); };
    // A stain on the ground of the place: strongest about its middle, and thinning out to nothing toward its rim and
    // toward wherever it must stop short (a road, another place, ground of another kind), so that it has no edge to it
    // and no straight side; and it lies under the place itself, which stands on it, and not round a square left bare.
    const wash = (c, k2) => {
      const m = /^rgba\((\d+),(\d+),(\d+),([.\d]+)\)$/.exec(c), rgb = m[1] + ',' + m[2] + ',' + m[3], a0 = +m[4], nx = RX + 1, ny = RY + 1, far = new Uint8Array(nx * ny), lim = Math.min(0.98, (k2 || 0.8) + 0.14);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const px = cx - RX + i * 2, py = cy - RY + j * 2, dx = (px - cx) / RX, dy = (py - cy) / RY; if (dx * dx + dy * dy < lim && ok(px, py, true)) far[j * nx + i] = 9; }
      for (let d = 1; d <= 5; d++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {      // how far in from where it stops each spot of it is, counted in spots, as far as five
        if (far[j * nx + i] !== 9) continue;
        let edge = i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
        for (let oy = -1; oy <= 1 && !edge; oy++) for (let ox = -1; ox <= 1; ox++) if (far[(j + oy) * nx + i + ox] === d - 1) { edge = true; break; }
        if (edge) far[j * nx + i] = d;
      }
      for (let j = 0; j < ny; j++) { const py = cy - RY + j * 2; let from = 0, was = 0;
        for (let i = 0; i <= nx; i++) { let q = 0; const d = i < nx ? far[j * nx + i] : 0;
          if (d) { const t = d > 5 ? 1 : Math.max(0, Math.min(1, (d - 0.5) / 5 + (wildNoise((cx - RX + i * 2) / 5, py / 5, 3200 + sd) - 0.5) * 0.3)); q = Math.round(t * t * (3 - 2 * t) * 8); }
          if (q !== was) { if (was) R(cx - RX + from * 2, py, (i - from) * 2, 2, 'rgba(' + rgb + ',' + (a0 * was / 8).toFixed(3) + ')'); from = i; was = q; } } }
    };
    const strew = (n, fn) => { for (let q = 0; q < n; q++) { const an = v(q * 3) * 6.283, rr = Math.sqrt(v(q * 3 + 1)), px = Math.round(cx + Math.cos(an) * RX * rr), py = Math.round(cy + Math.sin(an) * RY * rr); if (ok(px, py)) fn(px, py, v(q * 3 + 2), q); } };
    if (kind === 'vines') {                                  // rows of vines on their stakes, in blocks with a cart-way between
      for (let ry2 = -30; ry2 <= 28; ry2 += 5) for (let dx = -RX; dx <= RX; dx += 3) {
        const px = cx + dx, py = cy + ry2, col = Math.floor((dx + RX) / 3); if (col % 11 === 5 || !ok(px, py)) continue;
        if (!ok(px + 2, py)) continue;
        if (ry2 % 10 === 0 && ok(px, py + 3) && ok(px + 2, py + 3)) {      // stone lips to the terraces, with breaks for the carts
          R(px, py + 3, 3, 1, col % 2 ? '#8a704e' : '#9e855e'); R(px, py + 3, 2, 1, '#d1bd91');
        }
        keep = true; provVine(R, px, py - 1, se, sd % 3 ? '#5b1f40' : '#8b9026', col % 4 === 0, false); keep = false;
      }
    } else if (kind === 'quarry') {                          // the hill cut back in benches, spoil thrown down, blocks squared and waiting, the ruts of the stone carts
      wash('rgba(208,200,178,.4)', 0.85);
      for (let bch = 0; bch < 3; bch++) {
        const yy = cy - 12 - bch * 7, half = RX - 6 - bch * 9;
        for (let dx = -half; dx < half;) {
          const px = cx + dx, w = Math.min(half - dx, 6 + Math.floor(h(px, yy, 2970) * 7));
          if (w > 2) {
            const y0 = yy + Math.floor(h(px, yy, 2971) * 2);
            if (ok(px, y0) && ok(px + w - 1, y0) && ok(px, y0 + 4) && ok(px + w - 1, y0 + 4)) provBench(R, px, y0, w, 5, bch === 0);
          }
          dx += w;
        }
      }
      strew(9, (px, py, h2) => { if (py < cy + 6) return; R(px, py + 3, 5, 1, 'rgba(0,0,0,.16)'); R(px, py, 4, 3, '#e4dfcd'); R(px, py, 4, 1, '#f4f0e4'); R(px + 3, py + 1, 1, 2, '#a39a84'); });
      strew(26, (px, py, h2) => R(px, py, 1 + (h2 > 0.6 ? 1 : 0), 1, h2 > 0.5 ? '#f0ece0' : '#b8b2a0'));
      for (const off of [-2, 2]) for (let q = 16; q < RY + 6; q += 2) dot(cx + off + Math.round(Math.sin(q * 0.3) * 2), cy + q, 1, 1, 'rgba(120,104,74,.5)');
    } else if (kind === 'corn') {
      // A farm's fields. No two plots are the same size: the bounds were walked out by men, not ruled. Each plot has one
      // crop and one way its rows run; between plots a grass baulk is left, with a hedge along some and a gap for the
      // cart. Wheat and barley stand a little tall, so each plot throws a line of shade along its south and east side.
      const cols = [], rws = [];
      for (let xx = -RX - 20, i = 0; xx < RX + 20; i++) { const w = 20 + Math.floor(lmV(i, 940 + sd) * 20); cols.push([xx, w]); xx += w; }
      for (let yy = -RY - 14, i = 0; yy < RY + 14; i++) { const hh = 12 + Math.floor(lmV(i, 941 + sd) * 12); rws.push([yy, hh]); yy += hh; }
      const CROP = ['wheat', 'wheat', 'barley', 'stubble', 'plough', 'green', 'beans', 'ley'];
      const stand = [];                                      // what stands in the fields, set down after the crops
      rws.forEach(([y0, hh], ri) => cols.forEach(([x0, w], ci) => {
        // (and by the season: where wheat and barley stand in summer the corn is young and green in spring, cut to stubble by
        // autumn, and ploughed in for the winter; and so with the rest)
        const CROP_TURN = [{ wheat: 'green', barley: 'green', stubble: 'plough' }, null, { wheat: 'stubble', barley: 'stubble', green: 'plough' }, { wheat: 'plough', barley: 'plough', green: 'plough', beans: 'plough' }][se];
        const pl = ci + ri * 53, crop0 = CROP[Math.floor(lmV(pl, 942 + sd) * CROP.length)], crop = (CROP_TURN && CROP_TURN[crop0]) || crop0, hz = lmV(pl, 943 + sd) > 0.45, tone = 0.95 + lmV(pl, 944 + sd) * 0.1;
        const hedgeN = lmV(pl, 945 + sd) > 0.5, hedgeW = lmV(pl, 946 + sd) > 0.6, T2 = c => tint(c, tone);
        let any = false;
        for (let ly = 0; ly < hh; ly++) for (let lx = 0; lx < w; lx++) {
          const px = cx + x0 + lx, py = cy + y0 + ly; if (!ok(px, py)) continue; any = true;
          if (lx < 2 || ly < 2) {                            // the baulk, and the hedge on it
            const along = lx < 2 ? ly : lx, hedge = lx < 2 ? hedgeW : hedgeN;
            if (hedge) R(px, py, 1, 1, provFieldEdge(along, lx < 2 ? lx : ly, pl % 3 === 0, 6));
            else if ((px + py) % 5 === 0) R(px, py, 1, 1, 'rgba(150,134,92,.35)');
            continue;
          }
          const row = hz ? ly : lx, across = hz ? lx : ly, n1 = lmV(px * 13 + py * 7, 947 + sd), shade2 = (ly === hh - 1 || lx === w - 1) && (crop === 'wheat' || crop === 'barley' || crop === 'green');
          if (crop !== 'ley') { const j = Math.floor(py / 5) * CORN_W + Math.floor(px / 5); if (j >= 0 && j < corn.length) corn[j] = crop === 'green' ? 1 : crop === 'wheat' || crop === 'barley' ? 2 : 3; }
          if (crop === 'ley') { if (n1 > 0.9) R(px, py, 1, 1, n1 > 0.96 ? '#f4f4f0' : '#8fb85a'); continue; }      // grass put down to rest: clover, and daisies in it
          R(px, py, 1, 1, T2(provDrill(crop, row, across, n1, shade2)));
        }
        if (!any) return;
        { const wk = crop === 'wheat' || crop === 'barley' ? 'reap' : crop === 'stubble' ? 'glean' : crop === 'plough' ? (hz ? 'plough' : null) : crop === 'green' || (crop === 'beans' && se < 3) ? 'hoe' : crop === 'ley' && se === 1 ? 'mow' : null, wy = cy + y0 + 2 + (hh >> 1), wa = cx + x0 + (wk === 'plough' ? 3 : 6), wb = cx + x0 + w - (wk === 'plough' ? 2 : 4);      // and who works it (see drawFieldWork)
          if (wk && w >= 16 && ok(wa, wy) && ok(wb, wy) && ok((wa + wb) >> 1, wy)) fresh.work.push({ x0: wa, x1: wb, y: wy, kind: wk, seed: pl * 13 + sd * 7 + 5 });
          // (a ploughed plot whose furrows run up and down is ploughed up and down: the share goes from ya to yb along its
          // middle, and the oxen walk out onto the headland at either end to turn, as they must)
          if (crop === 'plough' && !hz && hh >= 18 && w >= 12) { const vx = cx + x0 + 2 + ((w - 2) >> 1), ya = cy + y0 + 6, yb = cy + y0 + hh - 2; if (ok(vx, ya - 6) && ok(vx, yb + 6) && ok(vx, (ya + yb) >> 1) && ok(vx - 4, (ya + yb) >> 1) && ok(vx + 4, (ya + yb) >> 1) && !fresh.work.some(q => q.kind === 'ploughV' && Math.abs(q.x0 - vx) < 30 && Math.abs(q.y - ((ya + yb) >> 1)) < 40)) fresh.work.push({ x0: vx, x1: vx, y: (ya + yb) >> 1, ya, yb, kind: 'ploughV', seed: pl * 13 + sd * 7 + 5 }); } }
        // one thing to a plot, by what grows there
        const mx = cx + x0 + 4 + Math.floor(lmV(pl, 948 + sd) * Math.max(1, w - 8)), my = cy + y0 + 5 + Math.floor(lmV(pl, 949 + sd) * Math.max(1, hh - 7)), pick2 = lmV(pl, 950 + sd);
        if (!ok(mx, my) || !ok(mx + 3, my) || !ok(mx - 3, my - 3)) return;
        if (crop === 'stubble') for (let q = 0; q < 3; q++) { const sx2 = cx + x0 + 4 + Math.floor(lmV(pl * 5 + q, 951 + sd) * Math.max(1, w - 8)), sy2 = cy + y0 + 5 + Math.floor(lmV(pl * 5 + q, 952 + sd) * Math.max(1, hh - 7)); if (ok(sx2, sy2)) stand.push({ y: sy2, d: () => provStook(R, sx2, sy2) }); }
        else if (crop === 'plough' && pick2 > 0.4) stand.push({ y: my, d: () => { for (const [ox, oy] of [[0, 0], [4, -2], [-3, 1]]) { R(mx + ox, my + oy, 2, 1, '#1c1310'); R(mx + ox + 1, my + oy - 1, 1, 1, '#1c1310'); } } });                                                                                             // crows after the plough
        else if (crop === 'green' && pick2 > 0.5) stand.push({ y: my, d: () => { R(mx - 2, my + 1, 5, 1, 'rgba(0,0,0,.2)'); R(mx, my - 7, 1, 8, '#6b4f2c'); R(mx - 3, my - 5, 7, 1, '#6b4f2c'); R(mx - 1, my - 6, 3, 4, '#a8452e'); R(mx - 3, my - 4, 1, 2, '#d9c9a0'); R(mx + 3, my - 4, 1, 2, '#d9c9a0'); R(mx, my - 9, 1, 2, '#e3c08c'); R(mx - 1, my - 10, 3, 1, '#8a6a3a'); } });      // a scarecrow, arms out
        else if ((crop === 'wheat' || crop === 'barley') && pick2 > 0.72) stand.push({ y: my, d: () => provBale(R, mx, my, true) });
        else if (crop === 'ley' && pick2 > 0.35) stand.push({ y: my, d: () => { for (const [ox, oy] of [[0, 0], [6, 2], [-5, 3]]) { if (!ok(mx + ox, my + oy)) continue; provSmallStock(R, mx + ox, my + oy + 2, 'sheep', ox > 0); } } });
      }));
      // a tree left standing where three or four bounds meet, here and there
      rws.forEach(([y0], ri) => cols.forEach(([x0], ci) => { const tx2 = cx + x0, ty2 = cy + y0; if (lmV(ci * 7 + ri * 13, 953 + sd) < 0.9 || !ok(tx2, ty2) || !ok(tx2 + 3, ty2) || !ok(tx2 - 3, ty2 - 6)) return;
        stand.push({ y: ty2 + 2, d: () => { R(tx2 - 3, ty2 + 2, 7, 1, 'rgba(0,0,0,.2)'); R(tx2, ty2 - 2, 1, 4, '#4a3320'); R(tx2 - 3, ty2 - 8, 7, 6, '#3f6a2e'); R(tx2 - 2, ty2 - 9, 5, 1, '#3f6a2e'); R(tx2 - 3, ty2 - 8, 3, 3, '#5f8f3a'); R(tx2 + 2, ty2 - 5, 2, 3, '#2f5226'); } }); }));
      stand.sort((u, w2) => u.y - w2.y).forEach(o => o.d());
    } else if (kind === 'flowers') {                         // a meadow thick with what bees want, and thyme in grey patches
      strew(150, (px, py, h2, q) => R(px, py, 1, 1, ['#e8a0c0', '#f4f4f0', '#f2e06a', '#b89ae0', '#e86a6a', '#f2e06a'][q % 6]));
      strew(14, (px, py) => { R(px - 1, py, 4, 2, 'rgba(150,170,140,.5)'); R(px, py - 1, 2, 1, '#b89ae0'); });
    } else if (kind === 'pasture') {                         // grass cropped short and pale, the walls of the sheepwalks, and the paths the flock has trodden
      wash('rgba(196,214,140,.2)', 0.9);
      for (const [x0, y0, x1, y1] of [[-RX + 6, -18, -8, -22], [-RX + 6, -18, -RX + 10, 16], [14, 20, RX - 6, 16], [RX - 6, 16, RX - 10, -12]]) {
        const north = Math.abs(y1 - y0) > Math.abs(x1 - x0), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let i = 0; i <= n; i++) {
          const px = Math.round(cx + x0 + (x1 - x0) * i / n), py = Math.round(cy + y0 + (y1 - y0) * i / n);
          if (!ok(px, py) || lmV((i & ~1) + x0, 96 + sd) > 0.92) continue;
          for (let j = 0; j < 2; j++) R(px + (north ? j : 0), py + (north ? 0 : j), 1, 1, provFieldEdge(i, j, true, 0));
        }
      }
      for (let tr2 = 0; tr2 < 3; tr2++) for (let q = -RX; q < RX; q += 2) dot(cx + q, cy + 8 + tr2 * 6 + Math.round(Math.sin(q * 0.12 + tr2) * 3), 1, 1, 'rgba(150,130,84,.4)');
      strew(6, (px, py, v2) => provSmallStock(R, px, py + 2, 'sheep', v2 > 0.5));
    } else if (kind === 'felled') {                          // a clearing of stumps, black earth where the clamps were, cordwood stacked to dry
      wash('rgba(44,38,30,.2)', 0.7);
      strew(22, (px, py, h2) => { R(px, py, 2, 2, '#6b4f2c'); R(px, py, 2, 1, '#c9a763'); if (h2 > 0.7) R(px + 2, py + 1, 3, 1, '#5a4326'); });
      strew(5, (px, py) => { R(px - 1, py + 3, 9, 1, 'rgba(0,0,0,.2)'); for (let q = 0; q < 3; q++) { R(px, py + q, 7, 1, q % 2 ? '#8a6a3a' : '#7a5a2e'); R(px, py + q, 1, 1, '#d2b884'); R(px + 6, py + q, 1, 1, '#d2b884'); } });
      strew(12, (px, py) => R(px, py, 2, 1, 'rgba(20,16,12,.5)'));
    } else if (kind === 'battle') {                          // ground that was churned and has not healed, and what the dead left on it
      strew(16, (px, py, h2) => { for (let q = 0; q < 3; q++) R(px - 3 + q, py + q, 7 - q * 2, 1, 'rgba(112,92,60,.28)'); });
      strew(20, (px, py, h2, q) => { if (q % 4 === 0) { R(px, py, 1, 5, '#6b4f2c'); R(px, py - 1, 1, 1, '#b8c0c8'); } else if (q % 4 === 1) { R(px, py, 3, 2, q % 8 === 1 ? '#7a3a30' : '#3a4a6a'); R(px + 1, py, 1, 1, '#b98a34'); } else if (q % 4 === 2) { R(px, py, 3, 1, '#ece6d4'); R(px + 1, py - 1, 1, 1, '#ece6d4'); } else { R(px, py, 2, 2, '#ece6d4'); R(px, py + 1, 1, 1, '#1c1310'); } });
      strew(4, (px, py) => { R(px, py, 3, 1, '#1c1310'); R(px + 2, py - 1, 1, 1, '#1c1310'); });
    } else if (kind === 'burnt') {                           // fields that went with the houses: black stubble, charred stumps, ash blown into the hollows
      wash('rgba(34,28,22,.22)', 0.85);
      for (let py = cy - RY; py <= cy + RY; py += 4) for (let px = cx - RX; px <= cx + RX; px += 3) if (lmV(px + py * 11, 97 + sd) > 0.45 && ok(px, py)) R(px, py, 1, 2, '#2a241e');
      strew(10, (px, py) => { R(px, py - 3, 2, 4, '#1c1612'); R(px, py - 4, 1, 1, '#3a342c'); });
      strew(10, (px, py) => { R(px - 2, py, 6, 2, 'rgba(204,200,190,.26)'); });
    } else if (kind === 'barrows') {                         // the lesser dead, in their own mounds, round the great one
      for (const [ox, oy, w] of [[-RX + 12, -6, 9], [-RX + 22, 14, 7], [RX - 14, -10, 8], [RX - 20, 12, 10], [-6, -27, 7]]) { const bx = cx + ox, by = cy + oy; if (!ok(bx, by) || !ok(bx - w, by) || !ok(bx + w, by)) continue;
        for (let dy = -Math.round(w * 0.6); dy <= 0; dy++) { const ww = Math.round(w * Math.sqrt(1 - (dy * dy) / (w * w * 0.36 + 0.5))); R(bx - ww, by + dy, ww * 2, 1, dy % 2 ? '#6a9a44' : '#74a44c'); R(bx - ww, by + dy, Math.max(1, Math.round(ww * 0.5)), 1, '#8aba5c'); R(bx + ww - Math.max(1, Math.round(ww * 0.3)), by + dy, Math.max(1, Math.round(ww * 0.3)), 1, '#557f38'); }
        R(bx - w, by + 1, w * 2, 1, 'rgba(0,0,0,.2)'); for (let q = -w + 1; q < w; q += 3) R(bx + q, by, 1, 1, '#b8b2a0'); }
    } else if (kind === 'fort') {                            // the ground kept bare for a spear's cast, a ditch, and stakes in it
      wash('rgba(170,150,104,.24)', 0.75);
      for (let an = 0; an < 6.283; an += 0.035) { const px = Math.round(cx + Math.cos(an) * (RX - 8)), py = Math.round(cy + Math.sin(an) * (RY - 6)); if (!ok(px, py)) continue; R(px, py, 2, 2, 'rgba(46,38,22,.4)'); R(px, py - 2, 2, 1, 'rgba(206,190,140,.4)'); if (Math.round(an * 28) % 5 === 0) { R(px, py - 4, 1, 4, '#5a4326'); R(px, py - 5, 1, 1, '#8a6a3a'); } }
    } else if (kind === 'spring') {                          // the rock stained white and ochre where the water has run, and pools standing in steps below
      wash('rgba(232,226,208,.28)', 0.6);
      strew(7, (px, py, h2) => { const w = 4 + Math.floor(h2 * 4); if (!ok(px + w, py)) return; R(px - 1, py - 1, w + 2, 4, '#e8e2d2'); R(px, py, w, 2, h2 > 0.5 ? '#7fc2d6' : '#8fd0dc'); R(px, py, w, 1, '#c8ecf2'); R(px, py + 3, w, 1, 'rgba(201,167,99,.6)'); R(px + 1, py + 4, w - 2, 1, 'rgba(201,167,99,.35)'); });
      strew(18, (px, py) => R(px, py, 2, 1, 'rgba(244,240,228,.6)'));
    } else if (kind === 'garden') {                          // fruit trees in rows behind, and clipped hedges laid out before the door
      for (let ry2 = -28; ry2 <= -8; ry2 += 9) for (let dx = -RX + 6; dx <= RX - 6; dx += 9) { const px = cx + dx, py = cy + ry2; if (!ok(px, py) || !ok(px, py - 6)) continue; R(px - 2, py + 1, 5, 1, 'rgba(0,0,0,.18)'); R(px, py - 2, 1, 3, '#5a4326'); R(px - 2, py - 6, 5, 4, '#4c7f38'); R(px - 2, py - 6, 2, 2, '#69a04a'); if (lmV(dx + ry2 * 5, 98 + sd) > 0.5) R(px + 1, py - 4, 1, 1, lmV(dx, 99 + sd) > 0.5 ? '#e86a4a' : '#f2e06a'); }
      for (const [ox, w] of [[-RX + 8, 18], [RX - 26, 18]]) for (const oy of [16, 24]) { const bx = cx + ox, by = cy + oy; if (!ok(bx, by) || !ok(bx + w, by)) continue; R(bx, by, w, 1, '#3f6a2e'); R(bx, by + 5, w, 1, '#3f6a2e'); R(bx, by, 1, 6, '#3f6a2e'); R(bx + w - 1, by, 1, 6, '#3f6a2e'); R(bx, by, w, 1, '#5a8a3e'); for (let q = 3; q < w - 3; q += 4) R(bx + q, by + 2, 2, 2, ['#e8a0c0', '#f4f4f0', '#f2e06a'][(q >> 2) % 3]); }
    } else if (kind === 'fishers') {                         // nets hung to dry, fish split on racks, boats drawn up above the tide
      strew(5, (px, py) => { if (!ok(px + 9, py)) return; R(px, py - 5, 1, 6, '#6b4f2c'); R(px + 9, py - 5, 1, 6, '#6b4f2c'); for (let q = 1; q < 9; q++) { const sag = q > 2 && q < 7 ? 1 : 0; R(px + q, py - 5 + sag, 1, 1, '#c9b890'); if (q % 2) R(px + q, py - 4 + sag, 1, 3, 'rgba(180,170,140,.55)'); } });
      strew(4, (px, py, h2) => { if (!ok(px + 8, py)) return; const hull = h2 > 0.5 ? '#6b4f2c' : '#3f5a6a'; R(px, py + 2, 10, 1, 'rgba(0,0,0,.2)'); R(px, py, 9, 2, hull); R(px + 1, py - 1, 7, 1, shade(hull, 1.3)); R(px - 1, py - 1, 1, 2, hull); R(px + 9, py - 1, 1, 2, hull); });
      strew(4, (px, py) => { R(px, py - 3, 1, 4, '#6b4f2c'); R(px + 5, py - 3, 1, 4, '#6b4f2c'); R(px, py - 3, 6, 1, '#8a6a3a'); for (let q = 1; q < 5; q++) R(px + q, py - 2, 1, 2, q % 2 ? '#c9c2ae' : '#b8a888'); });
    } else if (kind === 'peat') {                            // the turf stripped and the peat cut out in long black trenches, the sods stacked to dry beside them
      for (let q = 0; q < 6; q++) { const px = cx - RX + 10 + Math.floor(v(q + 300) * (RX * 2 - 34)), py = cy - RY + 8 + Math.floor(v(q + 320) * (RY * 2 - 16)), w = 12 + Math.floor(v(q + 340) * 10); if (!ok(px, py) || !ok(px + w, py + 3)) continue;
        R(px, py, w, 4, '#2a2018'); R(px, py, w, 1, '#3a2c20'); R(px, py + 3, w, 1, '#1c1510'); R(px + 2, py + 1, Math.floor(w / 3), 1, '#4a5a52');
        for (let s2 = 0; s2 < w - 2; s2 += 4) { R(px + s2, py - 3, 3, 2, '#4a3828'); R(px + s2, py - 3, 3, 1, '#5e4a36'); } }
    } else if (kind === 'moor') {                            // heather in drifts, and the stones the ice left
      strew(18, (px, py, h2) => { for (let q = 0; q < 3; q++) R(px - 4 + q, py + q, 9 - q * 2, 1, q === 0 ? 'rgba(138,88,128,.34)' : 'rgba(112,72,104,.3)'); if (h2 > 0.5) R(px, py, 1, 1, '#c89ac8'); });
      strew(9, (px, py, h2) => { const w = 2 + Math.floor(h2 * 3); R(px, py + 2, w + 1, 1, 'rgba(0,0,0,.2)'); R(px, py, w, 2, '#9a9484'); R(px, py, w, 1, '#c9c3b2'); R(px + w - 1, py + 1, 1, 1, '#6d6858'); });
    }
  };
  // A place that is found by a road, but wants room round it that the road would cut through, is set a little way back
  // from it: so many tiles east of where it would otherwise stand, if the ground there is as good.
  const SET_BACK = { 'The fort': 4 };
  const setDown = (seed, ok, r, name, draw) => {
    const tryAt = (tx, ty) => {
      if (!ok(tx, ty) || Math.hypot(tx - tx0, ty - ty0) < 13) return false;
      if (SET_BACK[name]) { const sx = tx + SET_BACK[name]; if (on(GR)(sx, ty) && on(GR)(sx + 2, ty) && !byRoad(sx, ty) && !byRoad(sx + 2, ty)) tx = sx; }
      if (underAq(tx * 10 + r, ty * 10 - 6, r + 20)) return false;
      if (siteTiles.some(([sx, sy]) => Math.hypot(sx - tx, sy - ty) < 5)) return false;
      const x = tx * 10, y = ty * 10;
      if (marks.some(m => Math.hypot(m.x - x, m.y - y) < 110)) return false;
      marks.push({ x, y, r, name });
      feats.push({ y: y - 61, flat: true, d: () => setting(x, y, r, name, seed) });      // the country round it, before the place and its trees
      feats.push({ y: y - 60, flat: true, d: () => apron(x, y, r, name, tx, ty) });
      // (The thing itself, and what was added over it, stand along one line: whoever is north of it is behind them. See houses.
      // The line is its foot. But where the sea is at its door the school halts in the doorway, a little way up the place
      // (landmarkHalt), and there the line is that: whoever stands in the door is before the place, as he was always painted.)
      const halt = landmarkHalt(L, x, y, r), foot = halt && halt.y > y && halt.y < y + 10 ? halt.y : y + 10;
      const dr = DRESS[name] || {}, d2 = GREATER[name] || {}, stands = !TALL.includes(name) && !LOW.includes(name) && !AMONG.includes(name), whole = () => { if (d2.u) d2.u(x, y); if (dr.u) dr.u(x, y); if (stands) house(foot); draw(x, y); if (dr.o) dr.o(x, y); if (d2.o) d2.o(x, y); if (stands) house(); lmWeather(x, y, r, seed); if (AVENUE[name]) AVENUE[name](x, y);
        for (let q = 0; q < 14; q++) { const px = x - 4 + Math.floor(lmV(q, 400 + seed) * (r * 2 + 8)), py = y + 12 + Math.floor(lmV(q, 401 + seed) * 8); if (at(Math.floor(px / 10), Math.floor(py / 10)) === T_WATER) R(px, py, 1, 2 + Math.floor(lmV(q, 402 + seed) * 2), q % 3 ? 'rgba(236,230,214,.2)' : 'rgba(30,50,70,.18)'); } };      // and where it stands over water, itself again in it, broken      // what lies under it, the thing itself, and what was added to it since
      feats.push({ y: y + 10, d: whole });
      if (TALL.includes(name)) overs.push({ x0: x - 12, x1: x + 56, y0: y - 34, base: y + 10, d: whole });
      else if (!LOW.includes(name)) mirrors.push({ x0: x - 12, x1: x + 56, y0: y - 34, base: y + 10, wide: true, d: whole });
      return true;
    };
    for (let n = 0; n < 9000; n++) if (tryAt(4 + Math.floor(wildHash(n, seed, 700) * (TW - 9)), 4 + Math.floor(wildHash(seed, n, 701) * (TH - 8)))) return true;
    for (let ty = 4; ty < TH - 4; ty++) for (let tx = 4; tx < TW - 5; tx++) if (tryAt(tx, ty)) return true;      // a rare kind of spot: look everywhere before giving up
    return false;
  };
  const GR = [T_GRASS, T_MEADOW], HL = [T_HILL], SD = [T_SAND], MS = [T_MARSH], FO = [T_FOREST];
  // The landmarks and dwellings are set out on the land as it was before the mill road was laid across it: otherwise
  // everything that likes to stand by a road would move to the new one, and push its neighbours about. The road is
  // put back as soon as they are all placed (their painting comes later, and sees it).
  yield;
  const laterRoad = L.under ? [...L.under].map(([k, was]) => [k, L.t[k], was]) : [];
  for (const [k, , was] of laterRoad) L.t[k] = was;
  provMarks(setDown, BRUSH, { on, GR, HL, SD, MS, FO, byRoad, byWater, tx0, ty0, wet, at });      // (the forty of them, each with its picture: above this function)
  // Where people live and work, out in the country. Every one is built up from parts for its own spot: its walls,
  // its roof, its size, which way it faces and what stands in its yard, so that no two are the same building.
  const dwell = (seed, ok, name, draw) => {
    for (let n = 0; n < 5000; n++) {
      const tx = 4 + Math.floor(wildHash(n, seed, 1110) * (TW - 9)), ty = 4 + Math.floor(wildHash(seed, n, 1111) * (TH - 8));
      if (!ok(tx, ty) || Math.hypot(tx - tx0, ty - ty0) < 13) continue;
      if (underAq(tx * 10 + 12, ty * 10 - 6, 32)) continue;
      if (siteTiles.some(([sx, sy]) => Math.hypot(sx - tx, sy - ty) < 5)) continue;
      const x = tx * 10, y = ty * 10;
      if (marks.some(m => Math.hypot(m.x - x, m.y - y) < 78)) continue;
      const flip = wildHash(seed, 3, 1112) > 0.5;
      marks.push({ x, y, r: 12, name, dw: true, fl: flip });
      const P = (px, py, w, hh, c) => R(flip ? 2 * x + 24 - px - w : px, py, w, hh, c), v = q => wildHash(seed, q, 1113);
      P.at = px => flip ? 2 * x + 24 - px : px;
      feats.push({ y: y - 61, flat: true, d: () => setting(x, y, 12, name, seed) });
      feats.push({ y: y - 60, flat: true, d: () => apron(x, y, 12, name, tx, ty) });      // a path worn from its door to the nearest road
      mirrors.push({ x0: x - 12, x1: x + 36, y0: y - 12, base: y + 10, wide: true, d: () => draw(x, y, P, v) });      // (what stands by the house is seen in the water with it: a mill's wheel, a kiln, nets on their poles. The house itself is not painted a second time: see cot.)
      { const regD = wildRegion(x, y), wet2 = regD === 'Blackmere' || at(tx, ty) === T_SAND, hill2 = at(tx, ty) === T_HILL, encl = v(74), nt = wet2 ? 0 : 1 + Math.floor(v(75) * 3);
        // an orchard tree or two behind it, of whatever grows there
        for (let q = 0; q < nt; q++) { const ox = x - 8 + Math.floor(v(76 + q) * 40), oy = y - 5 - Math.floor(v(79 + q) * 6), kd = hill2 ? 'pine' : regD === 'The Salt Shore' || regD === 'The Quarry Hills' ? 'olive' : v(82 + q) > 0.5 ? 'blossom' : 'oak'; feats.push({ y: oy, d: () => tree(ox, oy, kd, 2 + Math.floor(v(85 + q) * 2), 1) }); }
        // and round the front of it a hedge, a fence, or in the hills a wall of field stone, with a gap where the path goes in
        if (!wet2 && encl > 0.3) feats.push({ y: y + 19, d: () => { for (let q = -12; q < 38; q += 2) { if (q > 8 && q < 16) continue; const fy = y + 18 + (Math.abs(q - 12) > 20 ? -2 : 0);
          if (hill2) { R(x + q, fy, 2, 2, q % 4 ? '#b5aa94' : '#a39a84'); R(x + q, fy, 2, 1, '#d6ccb8'); }
          else if (encl > 0.65) { R(x + q, fy - 1, 2, 3, q % 4 ? '#4f7038' : '#5f7f3f'); R(x + q, fy - 2, 1, 1, '#6f9a48'); }
          else { if (q % 4 === 0) R(x + q, fy - 3, 1, 5, '#6b4f2c'); R(x + q, fy - 2, 2, 1, '#8a6a3a'); R(x + q, fy, 2, 1, '#8a6a3a'); } }
          for (const gx of [8, 16]) { R(x + gx, y + 14, 1, 5, '#5a4326'); R(x + gx, y + 13, 1, 1, '#8a6a3a'); } } }); }
      const YARD = [
        (ax, ay) => { R(ax - 1, ay + 2, 7, 1, 'rgba(0,0,0,.2)'); R(ax, ay - 1, 5, 3, '#b8ab94'); R(ax, ay - 1, 5, 1, '#d8cdb6'); R(ax + 1, ay, 3, 1, '#4f8fb8'); R(ax, ay - 6, 1, 5, '#6b4f2c'); R(ax + 4, ay - 6, 1, 5, '#6b4f2c'); R(ax, ay - 7, 5, 1, '#8a6a3a'); R(ax + 2, ay - 6, 1, 3, '#c9b890'); },      // a well under its windlass
        (ax, ay) => { R(ax - 1, ay + 2, 8, 1, 'rgba(0,0,0,.2)'); for (let q = 0; q < 3; q++) { R(ax + (q % 2), ay - q * 2, 6 - q, 2, q % 2 ? '#7a5a34' : '#6b4f2c'); for (let i = 0; i < 6 - q; i += 2) R(ax + (q % 2) + i, ay - q * 2, 1, 1, '#c9a763'); } },                                                  // wood cut and stacked
        (ax, ay) => { R(ax - 1, ay + 2, 8, 1, 'rgba(0,0,0,.2)'); for (let i = 0; i < 6; i++) { const w = 1 + i; R(ax + 3 - (w >> 1), ay - 4 + i, w, 1, i % 2 ? '#d9c070' : '#e6d088'); } R(ax + 3, ay - 6, 1, 2, '#6b4f2c'); },                                                                                  // a rick, round its pole
        (ax, ay) => { R(ax, ay - 6, 1, 8, '#6b4f2c'); R(ax + 8, ay - 6, 1, 8, '#6b4f2c'); R(ax, ay - 5, 9, 1, '#c9b890'); R(ax + 1, ay - 4, 2, 3, '#f1ead8'); R(ax + 4, ay - 4, 2, 4, '#8fa8c8'); R(ax + 7, ay - 4, 1, 2, '#c23b2e'); },                                                                         // washing on a line
        (ax, ay) => { for (let q = 0; q < 3; q++) { R(ax, ay - 3 + q * 2, 8, 1, '#6b4f2c'); for (let i = 0; i < 8; i += 2) R(ax + i + (q % 2), ay - 4 + q * 2, 1, 1, i % 4 ? '#5f9a4a' : '#7fbf6a'); } R(ax + 2, ay - 4, 1, 1, '#c23b2e'); R(ax + 6, ay, 1, 1, '#e8c040'); },                                    // a kitchen garden, in rows
        (ax, ay) => { R(ax - 1, ay + 2, 9, 1, 'rgba(0,0,0,.2)'); R(ax, ay - 2, 7, 3, '#8a6a3a'); R(ax, ay - 3, 7, 1, '#a8834a'); R(ax + 1, ay + 1, 2, 2, '#3a2a1c'); R(ax + 5, ay + 1, 2, 2, '#3a2a1c'); R(ax - 3, ay - 1, 3, 1, '#6b4f2c'); R(ax + 1, ay - 5, 5, 2, '#d9c070'); },                              // a cart, loaded
        (ax, ay) => { for (let q = 0; q < 3; q++) { R(ax + q * 3, ay - 2, 2, 4, '#d9b060'); R(ax + q * 3, ay - 1, 2, 1, '#b89040'); R(ax + q * 3, ay - 3, 2, 1, '#e6c478'); } R(ax - 1, ay + 2, 10, 1, '#7a5a34'); },                                                                                         // skeps on a bench
        (ax, ay) => { R(ax, ay - 1, 7, 3, '#6b4f2c'); R(ax + 1, ay - 1, 5, 1, '#6fa8c8'); R(ax, ay + 2, 1, 1, '#4a3620'); R(ax + 6, ay + 2, 1, 1, '#4a3620'); },                                                                                                                                      // a trough
        (ax, ay) => { for (let q = 0; q < 9; q += 2) R(ax + q, ay - 3, 1, 5, '#6b4f2c'); R(ax, ay - 2, 9, 1, '#8a6a3a'); R(ax, ay, 9, 1, '#8a6a3a'); R(ax + 2, ay - 1, 3, 2, '#e8c8b8'); R(ax + 5, ay - 1, 1, 1, '#e8c8b8'); },                                                                             // a sty, with a pig in it
      ];
      const y1 = Math.floor(v(70) * YARD.length), y2 = (y1 + 1 + Math.floor(v(71) * (YARD.length - 1))) % YARD.length, plot = v(72) > 0.45 && !/clamp|kiln|cell|mill|peat|fisher/.test(name) && ![$t('province.provMarks.blackmere'), $t('province.provMarks.the_salt_shore'), $t('province.provMarks.the_high_fells')].includes(wildRegion(x, y)) && at(tx, ty) !== T_HILL;
      feats.push({ y: y + 10, d: () => { lmSoft(x + 12, y + 9, 17, 4, 'rgba(150,126,82,.34)', 90 + (seed % 7));
        if (plot) { const fx = P.at ? (flip ? x + 30 : x - 22) : x - 22, fy = y - 3; R(fx + 1, fy, 14, 9, 'rgba(120,96,56,.3)'); R(fx, fy + 1, 16, 7, 'rgba(120,96,56,.2)'); for (let q = 0; q < 9; q += 2) { R(fx + (q % 4 ? 0 : 1), fy + q, 15, 1, 'rgba(104,80,48,.75)'); for (let i = 0; i < 16; i += 2) R(fx + i + (q % 4 ? 1 : 0), fy + q - 1, 1, 1, i % 4 ? '#5f9a4a' : '#7fb060'); } for (let q = 0; q < 5; q++) R(fx - 1 + Math.floor(v(80 + q) * 18), fy - 2 + (q % 2) * 11, 2, 1, '#6b8f3e'); R(fx - 1, fy - 1, 1, 11, '#6b4f2c'); R(fx + 16, fy + 2, 1, 8, '#6b4f2c'); }      // a plot of its own, tilled in rows, with a post at each corner
        YARD[y1](flip ? x + 27 : x - 11, y + 8); for (let q = 0; q < 6; q++) R(x - 3 + Math.floor(v(40 + q) * 30), y + 6 + Math.floor(v(46 + q) * 6), 2, 1, q % 2 ? 'rgba(110,90,56,.5)' : 'rgba(196,176,128,.5)'); draw(x, y, P, v); YARD[y2](x + 4 + Math.floor(v(73) * 10), y + 15); for (let q = 0; q < 4; q++) { const gx = x - 4 + Math.floor(v(52 + q) * 32), gy = y + 11 + Math.floor(v(56 + q) * 3); R(gx, gy, 1, 2, '#6b8f3e'); R(gx + 1, gy, 1, 1, '#8aa85a'); } } });      // the yard it stands in, trodden; then the place itself; then the grass coming back at its edges
      return;
    }
  };
  const WALLS = ['#e2d2a8', '#f0e8d6', '#cdbd94', '#b8ab94', '#a89c88', '#d8c4a0'], ROOFS = { tile: ['#a8482a', '#c2603a'], thatch: ['#9a7a42', '#b8964e'], turf: ['#5f7a3f', '#7a9a52'], slate: ['#5a606c', '#7a8290'], shingle: ['#6b4f2c', '#8a6a3a'], reed: ['#b8a85a', '#d0c070'] };
  const cot = (P, v, x, y, o) => {
    const w = o.w || 7 + Math.floor(v(11) * 5), hh = o.h || 5 + Math.floor(v(12) * 2), rh = 3 + Math.floor(v(13) * 2), BUILD = { 'The High Fells': [['#a89c88', '#b8ab94', '#9a958a'], ['slate', 'turf']], 'The Quarry Hills': [['#e2d9c0', '#d8d2c0', '#cdbd94'], ['tile', 'slate']], 'Greywood': [['#7a5a34', '#8a6a3a', '#a89c88'], ['shingle', 'thatch']], 'Blackmere': [['#6a5a44', '#8a7a5a'], ['reed', 'turf']], 'The Salt Shore': [['#f0e8d6', '#e2d2a8'], ['tile', 'reed']], 'The Home Fields': [['#f0e8d6', '#e2d2a8', '#d8c4a0'], ['tile', 'thatch']], 'The Long Meadows': [['#e2d2a8', '#cdbd94', '#d8c4a0'], ['thatch', 'shingle']], 'The Barrow Downs': [['#b8ab94', '#a89c88', '#cdbd94'], ['thatch', 'turf']] }[wildRegion(x, y)],
      wall = o.wall || (BUILD ? BUILD[0][Math.floor(v(14) * BUILD[0].length)] : WALLS[Math.floor(v(14) * WALLS.length)]), roof = ROOFS[o.roof || (BUILD ? BUILD[1][Math.floor(v(15) * BUILD[1].length)] : ['tile', 'thatch', 'slate', 'shingle'][Math.floor(v(15) * 4)])], timber = ['#7a5a34', '#8a6a3a', '#6a5a44', '#8a7a5a'].includes(wall);      // stone and slate in the fells, timber and shingle in the wood, whitewash and tile by the town: each country builds with what it has
    if (solid) return { w, hh, rh };      // (painted again for the water: the house is there already, read off the land)
    { const xa = P.at ? P.at(x - 1) : x - 1, xb = P.at ? P.at(x + w + 1) : x + w + 1; mirrors.push({ x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0: y - rh - 2, base: y + hh, copy: true }); }      // (seen in the water, if it stands by any: see the end of the painting)
    house(y + hh);      // (and whoever is north of the foot of its wall is behind it: see houses)
    for (let i = 0; i < 4; i++) P(x + w + i, y + 1 + i, 2, hh - 1, 'rgba(0,0,0,.08)');      // its shadow, thrown to the east
    P(x - 1, y + hh, w + 3, 2, 'rgba(0,0,0,.22)'); P(x, y, w, hh, wall); P(x, y, 1, hh, tint(wall, 1.08)); P(x + w - 1, y, 1, hh, tint(wall, 0.84));
    P(x + Math.round(w * 0.66), y, w - Math.round(w * 0.66), hh, 'rgba(40,26,10,.10)'); P(x, y + hh - 1, w, 1, tint(wall, 0.8));      // the east end of the wall in shade, and the footing
    for (let i = 0; i < 3; i++) P(x + 1 + Math.floor(v(30 + i) * Math.max(1, w - 3)), y + 1 + Math.floor(v(33 + i) * Math.max(1, hh - 2)), 2, 1, tint(wall, i % 2 ? 0.92 : 1.06));      // what it is built of, showing
    if (v(16) > 0.45) { for (let i = 0; i < rh; i++) { P(x - 1 + i, y - 1 - i, w + 2 - i * 2, 1, i === rh - 1 ? roof[1] : i % 2 ? tint(roof[0], 0.92) : roof[0]); P(x - 1 + i + Math.round((w + 2 - i * 2) * 0.6), y - 1 - i, (w + 2 - i * 2) - Math.round((w + 2 - i * 2) * 0.6), 1, 'rgba(30,16,6,.16)'); } }
    else { P(x - 1, y - rh, w + 2, rh, roof[0]); P(x, y - rh - 1, w, 1, roof[1]); P(x - 1, y - 1, w + 2, 1, tint(roof[0], 0.82)); for (let q = 1; q < w + 1; q += 3) P(x - 1 + q, y - rh + 1, 1, rh - 2, tint(roof[0], 0.88)); P(x - 1 + Math.round((w + 2) * 0.62), y - rh, (w + 2) - Math.round((w + 2) * 0.62), rh, 'rgba(30,16,6,.16)'); }
    if (timber) for (let q = 1; q < hh - 1; q += 2) P(x + 1, y + q, w - 2, 1, tint(wall, 0.82)); else if (['#a89c88', '#b8ab94', '#9a958a', '#e2d9c0', '#d8d2c0'].includes(wall)) for (let q = 2; q < hh - 1; q += 2) for (let i = (q % 4 ? 1 : 3); i < w - 1; i += 4) P(x + i, y + q, 1, 1, tint(wall, 0.84));      // logs laid one on another, or stone in its courses
    P(x, y, w, 1, 'rgba(30,16,6,.22)');      // the eaves, and their shade on the wall
    { const rg = wildRegion(x, y); if (rg === 'The High Fells') { P(x, y - rh - 1, w, 1, '#f4f6fa'); for (let q = 0; q < 3; q++) P(x + Math.floor(v(36 + q) * Math.max(1, w - 2)), y - rh + Math.floor(v(39 + q) * Math.max(1, rh - 1)), 2, 1, '#e8eef6'); P(x - 1, y + hh, 3, 1, '#f4f6fa'); }      // snow on the ridge and against the wall
      else if (rg === 'Blackmere' || rg === 'Greywood') for (let q = 0; q < 3; q++) P(x + Math.floor(v(36 + q) * Math.max(1, w - 2)), y - rh + Math.floor(v(39 + q) * Math.max(1, rh)), 2, 1, q % 2 ? '#6f8a5a' : '#5a7248');      // moss on the roof
      else if (rg === 'The Salt Shore') P(x, y + hh - 1, w, 1, '#e2d2a0'); }      // sand drifted along the foot of the wall
    const dx = x + 1 + Math.floor(v(17) * (w - 3)); P(dx, y + hh - 3, 2, 3, '#3a2416'); P(dx, y + hh - 4, 2, 1, tint(wall, 0.78)); P(dx, y + hh, 2, 1, tint(wall, 1.1));      // the door, its lintel and its step
    if (w > 8) { const wx2 = dx > x + w / 2 ? x + 1 : x + w - 3; P(wx2, y + 1, 2, 2, '#3a2a1c'); P(wx2, y + 3, 2, 1, tint(wall, 0.8)); }
    else if (w > 5 && hh > 4) { const wx2 = dx > x + w / 2 ? x + 1 : x + w - 2; P(wx2, y + 2, 1, 1, '#3a2a1c'); }
    if (w >= 7 && v(20) > 0.5) { const lw = 3 + Math.floor(v(21) * 2), lx = x + w; P(lx, y + 2, lw, hh - 2, tint(wall, 0.9)); P(lx + lw - 1, y + 2, 1, hh - 2, tint(wall, 0.74)); for (let i = 0; i < 2; i++) P(lx, y + i, lw + 1 - i, 1, i ? tint(roof[0], 0.9) : roof[1]); P(lx + 1, y + hh - 3, lw - 2, 3, '#2a1c14'); P(lx - 1, y + hh, lw + 2, 1, 'rgba(0,0,0,.2)'); }      // a lean-to against its east end: a byre, or a store
    if (hh >= 5) { const fx = dx > x + w / 2 ? x + 1 : x + w - 4; for (let i = 0; i < 3; i++) P(fx + i, y + hh, 1, 1, ['#c23b2e', '#f2e6a0', '#e8a0c0', '#b9a0e0'][Math.floor(v(22 + i) * 4)]); P(fx, y + hh + 1, 3, 1, '#5f8f3a'); }      // flowers under the window
    if (v(25) > 0.6 && hh >= 5) { const vx = x + (v(26) > 0.5 ? 0 : w - 1); for (let i = 0; i < hh; i++) if (v(27 + i) > 0.25) P(vx + (i % 2 && vx === x ? 1 : 0), y + i, 1, 1, i % 3 ? '#5f8f3a' : '#7aa84a'); }      // a vine up one corner
    if (v(28) > 0.45) { const tx2 = dx > x + w / 2 ? dx - 3 : dx + 3; P(tx2, y + hh - 5, 1, 6, '#6b4f2c'); P(tx2 - 1, y + hh - 6, 3, 1, v(29) > 0.5 ? '#c1c7cc' : '#6b4f2c'); }      // a rake or a scythe leaned by the door
    if (w >= 10 && hh >= 7) { for (let q = 2; q < w - 2; q += 3) { P(x + q, y + 1, 1, 2, '#3a2a1c'); P(x + q, y + 3, 1, 1, tint(wall, 0.8)); } P(x, y + 4, w, 1, tint(wall, 0.9)); }      // a great house has an upper floor, and a row of windows to it
    if (P.at && o.smoke !== false) fresh.lights.push({ x: P.at(dx + 1), y: y + hh - 2 });
    if (o.smoke !== false && v(18) > 0.4) { const ch = x + 1 + Math.floor(v(19) * (w - 3)); P(ch, y - rh - 2, 2, 3, '#8a8478'); if (P.at) fresh.smokes.push({ x: P.at(ch + 1), y: y - rh - 3 }); }
    house();
    return { w, hh, rh };
  };
  const inReg =(kinds, regs) => (tx, ty) => on(kinds)(tx, ty) && regs.includes(wildRegion(tx * 10 + 5, ty * 10 + 5));
  const edgeOfWood = (tx, ty) => on(GR)(tx, ty) && [[0, -1], [0, -2], [-1, 0], [3, 0], [1, -2]].some(([dx, dy]) => at(tx + dx, ty + dy) === T_FOREST);
  const DWELL = [
    [5, $t('province.provLandSteps.DWELL.a_shepherds_hut'), (tx, ty) => on([T_HILL, T_GRASS])(tx, ty) && at(tx, ty) === T_HILL, (x, y, P, v) => { cot(P, v, x + 1, y + 3, { w: 5 + Math.floor(v(1) * 2), h: 4, roof: 'turf', wall: '#a89c88' }); const pw = 8 + Math.floor(v(2) * 4); P(x + 10, y + 2, pw, 1, '#a8a090'); P(x + 10, y + 9, pw, 1, '#a8a090'); P(x + 10, y + 2, 1, 8, '#c8c2b2'); P(x + 9 + pw, y + 2, 1, 4 + Math.floor(v(3) * 2), '#a8a090'); for (let q = 0; q < 1 + Math.floor(v(4) * 3); q++) { P(x + 12 + q * 2, y + 5 + (q % 2) * 2, 2, 1, '#f1ead8'); P(x + 12 + q * 2, y + 5 + (q % 2) * 2, 1, 1, '#3a2a1c'); } }],
    [5, $t('province.provLandSteps.DWELL.a_woodcutters_cabin'), edgeOfWood, (x, y, P, v) => { const c = cot(P, v, x + 2, y + 3, { wall: '#7a5a34', roof: v(1) > 0.5 ? 'shingle' : 'turf' }); for (let q = 1; q < c.hh; q += 2) P(x + 3, y + 3 + q, c.w - 2, 1, '#5a4326'); const px = x + 5 + c.w; P(px, y + 6, 5 + Math.floor(v(2) * 3), 3, '#8a6a3a'); for (let q = 0; q < 3; q++) P(px + 1 + q * 2, y + 7, 1, 1, '#c9a763'); P(px + 2, y + 10, 2, 2, '#6b4f2c'); P(px + 2, y + 10, 2, 1, '#c9a763'); if (v(3) > 0.5) { P(px + 4, y + 8, 1, 3, '#8a6a3a'); P(px + 4, y + 8, 2, 1, '#b8c0c8'); } }],
    [3, $t('province.provLandSteps.DWELL.a_charcoal_burners_clamp'), (tx, ty) => on(FO)(tx, ty) || edgeOfWood(tx, ty), (x, y, P, v) => { const rw = 5 + Math.floor(v(1) * 2); P(x + 3 - 1, y + 9, rw * 2 + 3, 2, 'rgba(0,0,0,.25)'); house(y + 9); for (let i = 0; i < 6; i++) { const w = Math.round(rw * Math.sqrt(1 - (i * i) / 40)); P(x + 3 + rw - w, y + 8 - i, w * 2, 1, i % 3 === 2 ? '#4a4038' : '#3a322c'); } P(x + 3 + rw - 1, y + 8, 2, 1, '#d8742a'); house(); if (!solid) fresh.smokes.push({ x: P.at(x + 3 + rw), y: y + 2 }); P(x + 6 + rw * 2, y + 6, 6, 3, '#6b4f2c'); P(x + 6 + rw * 2, y + 6, 6, 1, '#8a6a3a'); if (v(2) > 0.4) cot(P, v, x + 14 + rw, y + 1, { w: 5, h: 3, roof: 'turf', wall: '#7a5a34', smoke: false }); }],
    [4, $t('province.provLandSteps.DWELL.a_fishermans_hut'), (tx, ty) => on([T_SAND, T_GRASS])(tx, ty) && at(tx, ty) === T_SAND, (x, y, P, v) => { const c = cot(P, v, x + 2, y, { w: 6 + Math.floor(v(1) * 2), h: 4, roof: 'reed', wall: '#b89a6a', smoke: false }); P(x + 2, y + 4, 1, 4, '#5a4326'); P(x + 1 + c.w, y + 4, 1, 4, '#5a4326'); P(x + 4, y + 4, 1, 3, '#5a4326'); const nx = x + 5 + c.w; P(nx, y + 2, 1, 7, '#6b4f2c'); P(nx + 7, y + 2, 1, 7, '#6b4f2c'); for (let q = 0; q < 3; q++) P(nx + 1, y + 3 + q * 2, 6, 1, 'rgba(232,226,208,.7)'); for (let q = 0; q < 3; q++) P(nx + 2 + q * 2, y + 3, 1, 5, 'rgba(232,226,208,.5)'); if (v(2) > 0.4) { P(x + 3, y + 10, 8, 2, '#6b4f2c'); P(x + 4, y + 9, 6, 1, '#8a6a3a'); } }],
    [3, $t('province.provLandSteps.DWELL.a_mill_on_the_water'), (tx, ty) => on(GR)(tx, ty) && wet(at(tx + 3, ty)) && !wet(at(tx + 3, ty - 3)), (x, y, P, v) => { const c = cot(P, v, x + 2, y, { w: 10 + Math.floor(v(1) * 3), h: 7 }); const wx = x + 3 + c.w; house(y + 8); P(wx, y, 8, 8, '#5a4326'); P(wx + 1, y + 1, 6, 6, '#6fa8c8'); P(wx + 3, y, 2, 8, '#7a5a34'); P(wx, y + 3, 8, 2, '#7a5a34'); P(wx + 3, y + 3, 2, 2, '#3a2a1c'); house(); P(wx, y + 8, 8, 1, '#e6f3fa'); if (v(2) > 0.5) { P(x - 2, y + 6, 4, 3, '#e8dcc0'); P(x - 2, y + 6, 4, 1, '#f4ecd8'); } }],
    [3, $t('province.provLandSteps.DWELL.a_windmill'), (tx, ty) => on([T_HILL, T_GRASS])(tx, ty) && [[0, 1], [1, 1], [-1, 0], [3, 0]].some(([dx, dy]) => at(tx + dx, ty + dy) === T_HILL), (x, y, P, v) => { const tw = v(1) > 0.5 ? '#d8cdb6' : '#b8ab94'; P(x + 3, y + 9, 12, 2, 'rgba(0,0,0,.22)'); house(y + 9); for (let i = 0; i < 15; i++) { const w = 5 + Math.floor(i / 5); P(x + 9 - w + (w >> 1), y - 6 + i, w, 1, tw); P(x + 9 - w + (w >> 1), y - 6 + i, 1, 1, tint(tw, 1.1)); } P(x + 6, y - 9, 6, 3, v(2) > 0.5 ? '#a8482a' : '#6b4f2c'); P(x + 8, y + 6, 2, 3, '#3a2416'); const hx = x + 8, hy = y - 5; P(hx - 1, hy - 1, 3, 3, '#5a4326'); P(hx, hy, 1, 1, '#3a2a1c'); house(); }],
    [4, $t('province.provLandSteps.DWELL.a_field_barn'), inReg(GR, [$t('province.provMarks.the_long_meadows'), $t('province.provMarks.the_home_fields'), $t('province.provMarks.the_barrow_downs')]), (x, y, P, v) => { const c = cot(P, v, x + 1, y + 1, { w: 12 + Math.floor(v(1) * 4), h: 6, roof: v(2) > 0.5 ? 'thatch' : 'shingle', wall: v(3) > 0.5 ? '#8a6a3a' : '#b8ab94', smoke: false }); P(x + 4, y + 3, 4, 4, '#3a2416'); P(x + 5, y + 3, 1, 4, '#5a4326'); const rx = x + 4 + c.w; if (v(4) > 0.5) { P(rx, y + 3, 6, 5, '#d9c070'); P(rx + 1, y + 2, 4, 1, '#e6d088'); P(rx, y + 8, 7, 1, 'rgba(0,0,0,.18)'); } else { P(rx, y + 5, 7, 2, '#8a6a3a'); P(rx + 7, y + 6, 3, 1, '#6b4f2c'); P(rx + 1, y + 7, 2, 2, '#3a2a1c'); P(rx + 4, y + 7, 2, 2, '#3a2a1c'); P(rx + 1, y + 3, 5, 2, '#d9c070'); } }],
    [3, $t('province.provLandSteps.DWELL.a_peat_cutters_hut'), inReg(MS, [$t('province.provMarks.blackmere')]), (x, y, P, v) => { cot(P, v, x + 1, y + 2, { w: 6, h: 4, roof: 'turf', wall: '#6a5a44' }); const px = x + 10; P(px, y + 6, 9 + Math.floor(v(1) * 4), 3, '#241c16'); P(px + 1, y + 7, 6, 1, '#3d5a52'); for (let q = 0; q < 2 + Math.floor(v(2) * 3); q++) { P(px + q * 4, y + 1, 3, 4, '#3a2e24'); P(px + q * 4, y + 1, 3, 1, '#5a4a3a'); P(px + q * 4, y + 3, 3, 1, '#2a2018'); } }],
    [3, $t('province.provLandSteps.DWELL.a_lime_kiln'), inReg(HL, [$t('province.provMarks.the_quarry_hills')]), (x, y, P, v) => { P(x + 1, y + 9, 12, 2, 'rgba(0,0,0,.22)'); house(y + 9); P(x + 2, y - 1, 9, 10, '#b8b0a0'); P(x + 2, y - 1, 2, 10, '#d0c8b8'); P(x + 3, y - 2, 7, 1, '#8f8876'); P(x + 5, y + 5, 3, 4, '#2a1c14'); P(x + 5, y + 7, 3, 2, '#e2702a'); P(x + 6, y + 6, 1, 1, '#f0c040'); house(); if (!solid) fresh.smokes.push({ x: P.at(x + 6), y: y - 3 }); for (let q = 0; q < 2 + Math.floor(v(1) * 3); q++) { P(x + 13 + q * 3, y + 6 - (q % 2) * 2, 3, 3, '#f0ece0'); P(x + 13 + q * 3, y + 8 - (q % 2) * 2, 3, 1, '#c8c2b2'); } if (v(2) > 0.5) cot(P, v, x + 14, y - 4, { w: 6, h: 4, roof: 'slate', wall: '#b8ab94', smoke: false }); }],
    [4, $t('province.provLandSteps.DWELL.a_wayside_inn'), (tx, ty) => on(GR)(tx, ty) && byRoad(tx, ty), (x, y, P, v) => {
      const c = cot(P, v, x - 4, y - 6, { w: 21, h: 13, roof: 'tile', wall: '#ffdc9d' });
      house(y + 7);
      for (let i = 0; i < 5; i++) {
        const u = x - 5 + i * 5;
        P(u, y - 10, 4, 4, '#b53415'); P(u, y - 10, 1, 4, '#f57821');
        P(u, y - 10, 4, 1, '#ffb749'); P(u, y - 6, 5, 1, '#713321');
        P(u + 1, y - 4, 2, 3, '#412419'); P(u, y - 1, 4, 1, '#cd915a');
        P(u, y + 1, 5, 6, '#401d13'); P(u, y + 2, 1, 5, '#ffcf80');
        P(u, y, 5, 2, i % 2 ? '#98201a' : '#cf321c'); P(u, y + 2, 5, 1, '#ff8542');
      }
      P(x - 6, y + 7, 26, 1, '#ebbf83');
      house();
      const sx = x + 3 + c.w; P(sx, y - 3, 1, 10, '#5a4326'); P(sx, y - 3, 5, 1, '#5a4326'); P(sx + 2, y - 2, 3, 3, ['#c23b2e', '#3a6ea8', '#c9a21e', '#35602b'][Math.floor(v(3) * 4)]); P(sx + 3, y - 1, 1, 1, '#f1ead8'); P(sx + 2, y + 6, 6, 2, '#6b4f2c'); P(sx + 3, y + 6, 4, 1, '#6fa8c8'); if (v(4) > 0.5) { P(sx + 9, y + 3, 5, 3, '#7a5234'); P(sx + 13, y + 1, 2, 3, '#7a5234'); P(sx + 9, y + 6, 1, 2, '#5a3a24'); P(sx + 13, y + 6, 1, 2, '#5a3a24'); } }],
    [2, $t('province.provLandSteps.DWELL.a_hermits_cell'), (tx, ty) => on([T_HILL, T_GRASS])(tx, ty) && [[0, -2], [1, -2], [2, -2], [1, -3]].some(([dx, dy]) => at(tx + dx, ty + dy) === T_PEAK) && ![1, 2, 3, 4].some(dy => [-2, -1, 0, 1, 2, 3, 4].some(dx => at(tx + dx, ty + dy) === T_PEAK)), (x, y, P, v) => { const c = cot(P, v, x + 3, y + 3, { w: 5, h: 4, roof: 'slate', wall: '#a8a090', smoke: false }); P(x + 5, y - 3 - c.rh + 3, 1, 3, '#d8d2c0'); P(x + 4, y - 2 - c.rh + 3, 3, 1, '#d8d2c0'); P(x + 10, y + 5, 6, 4, '#6a5a3a'); for (let q = 0; q < 3; q++) P(x + 11 + q * 2, y + 6 + (q % 2), 1, 2, '#55803a'); P(x + 17, y + 7, 2, 2, '#8a8478'); }],
    [3, $t('province.provLandSteps.DWELL.a_beekeepers_cottage'), (tx, ty) => on([T_MEADOW, T_GRASS])(tx, ty) && at(tx, ty) === T_MEADOW, (x, y, P, v) => { const c = cot(P, v, x + 1, y + 1, { roof: 'thatch' }); const bx = x + 4 + c.w; for (let q = 0; q < 3 + Math.floor(v(1) * 3); q++) { P(bx + q * 4, y + 5, 3, 4, '#c9a763'); P(bx + q * 4 + 1, y + 4, 1, 1, '#c9a763'); P(bx + q * 4, y + 6, 3, 1, '#a8853f'); P(bx + q * 4 + 1, y + 8, 1, 1, '#2a1c14'); } P(bx, y + 9, 16, 1, '#8a6a3a'); for (let q = 0; q < 4; q++) P(bx + Math.floor(v(5 + q) * 14), y + Math.floor(v(9 + q) * 4), 1, 1, '#2a1c14'); }],
    [3, $t('province.provLandSteps.DWELL.a_vineyard_house'), inReg(GR, [$t('province.provMarks.the_salt_shore'), $t('province.provMarks.the_quarry_hills'), $t('province.provMarks.the_home_fields')]), (x, y, P, v) => { const c = cot(P, v, x + 1, y, { roof: 'tile', wall: '#f0e8d6' }); const vx = x + 4 + c.w; for (let r0 = 0; r0 < 3; r0++) { P(vx, y + 1 + r0 * 4, 14, 1, '#6b4f2c'); for (let q = 0; q < 14; q += 3) { P(vx + q, y - 1 + r0 * 4, 2, 2, '#4f7a3a'); if (v(q + r0 * 5) > 0.5) P(vx + q + 1, y + 1 + r0 * 4, 1, 1, '#6a3a7a'); } } if (v(2) > 0.5) { P(x + 2, y + 8, 4, 3, '#8a5a34'); P(x + 2, y + 9, 4, 1, '#5a3a24'); } }],
    [4, $t('province.provLandSteps.DWELL.a_house_fallen_in'), on(GR), (x, y, P, v) => { const w = 9 + Math.floor(v(1) * 5), wc = v(2) > 0.5 ? '#b8ab94' : '#cdbd94'; P(x + 1, y + 8, w + 2, 2, 'rgba(0,0,0,.2)'); house(y + 9); P(x + 2, y + 2 + Math.floor(v(3) * 3), 1, 7, wc); P(x + 1 + w, y + 4 + Math.floor(v(4) * 3), 1, 5, wc); P(x + 2, y + 8, w, 1, wc); for (let q = 0; q < w; q += 2) if (v(5 + q) > 0.35) P(x + 2 + q, y + 2 + Math.floor(v(20 + q) * 4), 2, 6 - Math.floor(v(20 + q) * 4), tint(wc, 0.9)); P(x + 4, y + 6, 2, 3, '#2a1d12'); house(); for (let q = 0; q < 4; q++) P(x + 2 + Math.floor(v(30 + q) * w), y + 3 + Math.floor(v(34 + q) * 4), 2, 2, '#4c7f38'); for (let q = 0; q < 3; q++) P(x + 4 + w + q * 2, y + 8 - (q % 2), 2, 1, '#a39a8a'); if (v(6) > 0.5) { P(x + 3 + (w >> 1), y - 2, 1, 5, '#5a5046'); P(x + 4 + (w >> 1), y - 1, 2, 1, '#5a5046'); } }],
  ];
  DWELL.forEach(([count, name, ok, draw], kn) => { for (let q = 0; q < count; q++) dwell(4000 + kn * 37 + q * 11, ok, name, draw); });
  // The aqueduct that waters the town. It takes its water where the river comes out of the mountains, far to the
  // north-east, and brings it the whole way on arches: straight across the country, over road and river, through the
  // woods, to the town's north wall.
  { const ax = WILD.TOWN.x - 36, top = WILD.TOWN.y - 30;
    let src = null, bd = 1e9;                    // the nearest place where the river runs between peaks
    for (let ty = 2; ty < TH - 2; ty++) for (let tx = 2; tx < TW - 2; tx++) {
      if (at(tx, ty) !== T_WATER) continue;
      let pk = 0, wt = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = at(tx + dx, ty + dy); if (k === T_PEAK) pk++; else if (k === T_WATER) wt++; }
      const d = Math.hypot(tx * 10 - WILD.TOWN.x, ty * 10 - WILD.TOWN.y);
      if (pk >= 3 && wt <= 12 && d < bd) { bd = d; src = [tx * 10 + 5, ty * 10 + 5]; }
    }
    const pts = L.aqueduct && L.aqueduct.length ? L.aqueduct.map(q => q.slice()) : [[ax + 2, top - 6], [ax + 2, top - 84]].concat(src ? [src] : []);      // north out of the town, then straight for the source (the line is settled with the land, in wilds.js)
    if (pts.length > 2) src = pts[2];
    let run = 0;
    for (let q = 0; q < pts.length - 1; q++) {
      const [x0, y0] = pts[q], [x1, y1] = pts[q + 1], len = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(len);
      for (let i2 = 0; i2 < n; i2++, run++) {
        const px = Math.round(x0 + (x1 - x0) * i2 / n), py = Math.round(y0 + (y1 - y0) * i2 / n), k = at(Math.floor(px / 10), Math.floor(py / 10)), pier = run % 9 === 0, wet = k === T_WATER, open = k === T_ROAD || k === T_BRIDGE, r2 = run;
        const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0) * 1.5;      // a stretch running north and south is seen end on: its deck, and its shadow thrown to the east
        const slice = () => {
          if (pier && !open) { R(px - 2, py + 6, 8, 2, 'rgba(0,0,0,.2)'); R(px - 2, py - 6, 4, 12, '#c9c2ae'); R(px - 2, py - 6, 1, 12, '#e4dfcd'); R(px + 1, py - 6, 1, 12, '#a39a84'); R(px - 2, py + 5, 4, 1, '#8f8876');
            if (wet) { R(px - 2, py + 6, 8, 2, '#4f86ae'); R(px - 3, py + 3, 6, 3, '#8f8876'); R(px - 3, py + 3, 6, 1, '#b8b09a'); R(px - 4, py + 6, 8, 1, '#b4d6ea'); R(px - 2, py + 2, 4, 1, '#7f8a6a'); } }      // standing in the river: a wider foot, green at the waterline, and the current breaking white on it
          else if (steep) R(px + 3, py + 2, 4, 1, 'rgba(0,0,0,.13)');
          else if (r2 % 3 === 0) R(px - 1, py + 1, 3, 1, 'rgba(0,0,0,.10)');                                                  // the shadow of the channel across the ground
          // the channel: its far wall, the bed, its near wall with the light on the coping, and the face of the stone below
          R(px - 2, py - 11, 4, 1, '#f0e8d6'); R(px - 2, py - 10, 4, 1, '#b8b09a'); R(px - 2, py - 9, 4, 1, '#e4dfcd'); R(px - 2, py - 8, 4, 1, r2 % 5 === 2 ? '#c2baa4' : '#cdc6b2'); R(px - 2, py - 7, 4, 1, '#a39a84');
          R(px - 2, py - 11, 1, 5, '#e9e3d0'); R(px + 1, py - 11, 1, 5, '#a8a08a');                                            // and its two walls, where it runs away from you
          if (!pier && r2 % 9 >= 3 && r2 % 9 <= 5) R(px - 2, py - 6, 4, 1, 'rgba(60,50,40,.45)');                              // the head of each arch, in shade
          if (!pier && (r2 % 9 === 1 || r2 % 9 === 8)) R(px - 2, py - 6, 4, 2, '#b8b09a');                                     // the spring of the arch off its pier
          if (open && pier) { R(px - 2, py - 6, 4, 3, '#c9c2ae'); }                                                            // a longer span where it crosses a road or the river
          if (r2 % 61 === 30 && !open) { R(px - 2, py - 3, 1, 5, '#7f8a6a'); R(px - 1, py - 1, 1, 3, '#7f8a6a'); }             // a stain where it leaks
        };
        // the water in it, laid after the stone of the stretch beyond so that it shows the whole way along
        const water = () => { R(px - 1, py - 10, 2, 1, r2 % 7 < 3 ? '#5a9cc6' : '#6fa8c8'); if (r2 % 11 === 4) R(px - 1, py - 10, 1, 1, '#9ccbe8'); };
        feats.push({ y: py + 6, d: slice }); feats.push({ y: py + 11.5, d: water }); overs.push({ x0: px - 2, x1: px + 2, y0: py - 11, base: py + 6, d: slice }); overs.push({ x0: px - 2, x1: px + 2, y0: py - 11, base: py + 11.5, d: water, wet: true });
      }
    }
    if (src) feats.push({ y: src[1] + 8, d: () => { const [sx, sy] = src; R(sx - 7, sy + 5, 16, 2, 'rgba(0,0,0,.22)'); R(sx - 6, sy - 8, 13, 13, '#d8d2c0'); R(sx - 6, sy - 8, 13, 1, '#f0e8d6'); R(sx - 6, sy - 8, 1, 13, '#e4dfcd'); R(sx + 6, sy - 8, 1, 13, '#a39a84'); R(sx - 4, sy - 6, 9, 6, '#4f86ae'); R(sx - 3, sy - 6, 6, 1, '#b4d6ea'); R(sx - 2, sy + 1, 5, 4, '#3a2a1c'); R(sx - 7, sy - 10, 15, 2, '#b5522e'); R(sx - 7, sy - 10, 15, 1, '#d06a3e'); } });      // the water-house at the source: a tank under a tiled roof, and the sluice
    fresh.aqueduct = src; fresh.aqLine = pts;
  }
  const low = f => Object.assign(f, { low: true });      // (what lies low: it is walked over, and not behind. See houses.)
  const OUT = [
    (x, y, P, v) => cot(P, v, x + 1, y + 4, { w: 5 + Math.floor(v(1) * 3), h: 4 }),
    (x, y, P, v) => { const c = [['#c23b2e', '#f1ead8'], ['#3a6ea8', '#f1ead8'], ['#c9a21e', '#8a4a2a'], ['#35602b', '#e8d8a0'], ['#8a4a8a', '#f1ead8']][Math.floor(v(1) * 5)]; P(x + 1, y + 9, 9, 1, 'rgba(0,0,0,.2)'); P(x + 1, y + 2, 1, 7, '#5a4326'); P(x + 8, y + 2, 1, 7, '#5a4326'); for (let i = 0; i < 8; i += 2) { P(x + 1 + i, y + 1, 2, 2, c[(i >> 1) % 2]); P(x + 1 + i, y + 3, 2, 1, tint(c[(i >> 1) % 2], 0.8)); } P(x + 1, y + 6, 8, 2, '#8a6a3a'); for (let q = 0; q < 3; q++) P(x + 2 + q * 2, y + 5, 1, 1, ['#d8382a', '#e8c040', '#55803a', '#b5522e'][Math.floor(v(2 + q) * 4)]); },      // a stall under its awning
    (x, y, P, v) => { const c = ['#e8dcc0', '#c9b890', '#b89a6a', '#d8c4a0'][Math.floor(v(1) * 4)]; P(x, y + 9, 10, 1, 'rgba(0,0,0,.2)'); for (let i = 0; i < 6; i++) P(x + 4 - i, y + 3 + i, i * 2 + 2, 1, i % 3 === 2 ? tint(c, 0.86) : c); P(x + 4, y + 6, 2, 3, '#2a1d12'); P(x + 4, y + 1, 1, 2, '#5a4326'); },      // a tent
    (x, y, P, v) => { P(x + 1, y + 9, 8, 1, 'rgba(0,0,0,.2)'); for (let i = 0; i < 5; i++) { const w = 2 + Math.min(2, i); P(x + 4 - w, y + 4 + i, w * 2, 1, i % 2 ? '#a8482a' : '#b5522e'); } P(x + 3, y + 7, 2, 2, '#2a1c14'); P(x + 3, y + 8, 2, 1, '#e2702a'); P(x + 4, y + 2, 1, 1, 'rgba(216,212,204,.7)'); for (let q = 0; q < 2 + Math.floor(v(1) * 2); q++) { P(x + 8 + q * 2, y + 7, 1, 2, '#b5522e'); P(x + 8 + q * 2, y + 6, 1, 1, '#8a3a22'); } },      // a potter's kiln, and what came out of it
    (x, y, P, v) => { P(x + 2, y + 9, 7, 1, 'rgba(0,0,0,.2)'); P(x + 2, y + 6, 6, 3, '#b8ab94'); P(x + 2, y + 6, 6, 1, '#d8cdb6'); P(x + 3, y + 7, 4, 1, '#4f8fb8'); P(x + 2, y + 2, 1, 4, '#6b4f2c'); P(x + 7, y + 2, 1, 4, '#6b4f2c'); P(x + 1, y + 1, 8, 1, v(1) > 0.5 ? '#a8482a' : '#6b4f2c'); P(x + 5, y + 2, 1, 3, '#8a7a5c'); },      // a well
    (x, y, P, v) => { P(x + 1, y + 9, 9, 1, 'rgba(0,0,0,.2)'); P(x + 1, y + 5, 7, 2, '#8a6a3a'); P(x + 8, y + 6, 3, 1, '#6b4f2c'); P(x + 2, y + 7, 2, 2, '#3a2a1c'); P(x + 5, y + 7, 2, 2, '#3a2a1c'); if (v(1) > 0.5) provBale(P, x + 4, y + 4, false); else for (let q = 0; q < 3; q++) { P(x + 2 + q * 2, y + 2, 1, 3, '#b5522e'); P(x + 2 + q * 2, y + 1, 1, 1, '#8a3a22'); } },      // a cart, loaded
    low((x, y, P, v) => provPen(P, x, y, v(2) > 0.5, v(1) > 0.33)),      // a pen, pigs or goats in it
    (x, y, P, v) => { P(x + 1, y + 2, 1, 8, '#6b4f2c'); P(x + 9, y + 2, 1, 8, '#6b4f2c'); P(x + 1, y + 3, 9, 1, '#c8c0a8'); for (let q = 0; q < 3; q++) P(x + 2 + q * 2 + Math.floor(v(1) * 2), y + 4, 2, 2 + Math.floor(v(2 + q) * 2), ['#f1ead8', '#c23b2e', '#3a6ea8', '#c9a21e', '#e8d8a0'][Math.floor(v(5 + q) * 5)]); },      // washing out to dry
    low((x, y, P, v) => { P(x + 1, y + 2, 9, 7, '#7a6a48'); for (let r0 = 0; r0 < 3; r0++) for (let q = 0; q < 4; q++) { P(x + 2 + q * 2, y + 3 + r0 * 2, 1, 1, r0 === Math.floor(v(1) * 3) ? '#8fb865' : '#4f7a3a'); } P(x + 1, y + 2, 9, 1, '#6b4f2c'); P(x + 1, y + 2, 1, 7, '#6b4f2c'); if (v(2) > 0.5) P(x + 8, y + 4, 1, 3, '#d8382a'); }),      // a kitchen garden
    (x, y, P, v) => { P(x + 1, y + 9, 9, 1, 'rgba(0,0,0,.2)'); for (let q = 0; q < 3 + Math.floor(v(1) * 3); q++) { const ax = x + 1 + (q % 3) * 3, ay = y + 6 - Math.floor(q / 3) * 3; P(ax, ay, 2, 3, q % 2 ? '#b5522e' : '#a8482a'); P(ax, ay - 1, 2, 1, '#8a3a22'); P(ax, ay + 1, 1, 1, '#c8683e'); } },      // jars stacked for the wine ships
    (x, y, P, v) => { P(x, y + 9, 10, 1, 'rgba(0,0,0,.2)'); P(x + 1, y + 3, 1, 6, '#5a4326'); P(x + 8, y + 3, 1, 6, '#5a4326'); P(x, y + 2, 10, 2, '#3a322c'); P(x, y + 2, 10, 1, '#5a5046'); P(x + 2, y + 6, 3, 3, '#6e6a62'); P(x + 3, y + 7, 1, 1, '#e2702a'); P(x + 6, y + 7, 2, 1, '#3a3a40'); P(x + 6, y + 8, 1, 1, '#3a3a40'); },      // a smithy under a lean-to
    (x, y, P, v) => { P(x + 2, y + 9, 6, 1, 'rgba(0,0,0,.2)'); P(x + 3, y + 4, 4, 5, '#e8e2d2'); P(x + 6, y + 4, 1, 5, '#c9c2ae'); P(x + 2, y + 3, 6, 1, '#d8d2c0'); P(x + 2, y + 8, 6, 1, '#d8d2c0'); P(x + 4, y + 2, 2, 1, v(1) > 0.5 ? '#e2702a' : '#5a8a46'); P(x + 4, y + 6, 1, 1, '#c23b2e'); },      // an altar by the way in
  ];
  for (let dy = -7; dy <= 6; dy++) for (let dx = -9; dx <= 6; dx++) {
    const tx = tx0 + dx, ty = ty0 + dy, k = at(tx, ty);
    if (inTown(tx, ty, 5) || !townBox(tx, ty, 30) || (k !== T_GRASS && k !== T_MEADOW) || farm(tx, ty) || h(tx, ty, 1150) > 0.62) continue;
    const kind = Math.floor(h(tx, ty, 1151) * OUT.length), x = tx * 10, y = ty * 10, flip = h(tx, ty, 1152) > 0.5, P = (px, py, w, hh, c) => R(flip ? 2 * x + 10 - px - w : px, py, w, hh, c), v = q => h(tx, ty, 1153 + q);
    P.at = px => flip ? 2 * x + 10 - px : px;
    feats.push({ y: y + 9, d: () => { const up = !OUT[kind].low; if (up) house(y + 9); OUT[kind](x, y, P, v); if (up) house(); } });
  }
  for (const [k, now] of laterRoad) L.t[k] = now;      // the mill road, back where it runs
  fresh.marks = marks;
  // The landmarks stand where they will stand, and are told at once to whoever asks (landmarkSpots, in wilds.js). The
  // fishing places below ask where every site is, and some sites are at landmarks: left to ask for the finished land,
  // that asking began the painting again from nothing while this one was still at work, and on a machine that took
  // more than a second to come back to this line it was begun again for ever, and the page never came up.
  if (!prov.marks) prov.marks = marks;
  // each road, as the run of its own tiles from one end to the other, so that travellers keep to it
  const wayOf = poly => {
    const pts = [];
    for (let i = 0; i + 1 < poly.length; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[i + 1], n = Math.max(1, Math.abs(bx - ax), Math.abs(by - ay));
      for (let q = 0; q <= n; q++) {
        const tx = Math.round(ax + (bx - ax) * q / n), ty = Math.round(ay + (by - ay) * q / n);
        let best = null, bd = 9;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const o = at(tx + dx, ty + dy); if ((o === T_ROAD || o === T_BRIDGE) && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = [tx + dx, ty + dy]; } }
        if (!best) continue;
        const pt = [best[0] * 10 + 5, best[1] * 10 + 5], last = pts[pts.length - 1];
        if (!last || last[0] !== pt[0] || last[1] !== pt[1]) pts.push(pt);
      }
    }
    return pts;
  };
  fresh.ways = WILD_ROADS.filter(q => q.length >= 3).map(wayOf).filter(w => w.length > 12);
  // the mill road, from the first mill on it to the barns at its end: the miller's cart goes up and down it
  { const way = wayOf(WILD_BYROAD); let from = 1e9;
    for (const m of marks) if (m.name === 'The mill') { let bi = -1, bd = 90; way.forEach((p, i) => { const d = Math.hypot(p[0] - m.x - m.r, p[1] - m.y); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) from = Math.min(from, bi); }
    if (from > way.length) from = 0;
    fresh.millWay = way.length - from > 12 ? way.slice(from) : way.length > 12 ? way : null; }
  fresh.birds = [];
  for (const m of marks) {
    if (m.name === 'An old battlefield' || m.name === 'The gallows') fresh.birds.push({ x: m.x + m.r, y: m.y - 14, kind: 'crow', n: 3, r: 16 });
    else if (m.name === 'The eagle rock') fresh.birds.push({ x: m.x + 8, y: m.y - 30, kind: 'eagle', n: 1, r: 34 });
    else if (m.name === 'The beacon' || m.name === 'A wreck on the strand' || m.name === 'The fishers\' huts') fresh.birds.push({ x: m.x + m.r, y: m.y - 18, kind: 'gull', n: 3, r: 20 });
    else if (m.name === 'The drowned temple' || m.name === 'The bog oak') fresh.birds.push({ x: m.x + m.r, y: m.y - 16, kind: 'crow', n: 2, r: 12 });
  }
  fresh.boats.filter(q => !q[2]).slice(0, 5).forEach(([bx, by]) => fresh.birds.push({ x: bx, y: by - 16, kind: 'gull', n: 2, r: 14 }));
  for (let ty = 3; ty < TH - 3; ty++) for (let tx = 3; tx < TW - 3; tx++) {      // a hawk hanging over the hills, swallows over the water, starlings over the fields, duck on the lakes, a heron in the marsh
    const c1 = h(tx, ty, 1280); if (c1 < 0.9965) continue;
    const k = at(tx, ty), x = tx * 10 + 5, y = ty * 10 + 5, c2 = h(tx, ty, 1281), sdv = shoreD[ty * TW + tx];
    if (fresh.birds.length > 60 || fresh.birds.some(q => Math.hypot(q.x - x, q.y - y) < 130)) continue;
    if (k === T_HILL) { if (c2 > 0.55) fresh.birds.push({ x, y: y - 22, kind: 'kestrel', n: 1, r: 30 }); }
    else if (k === T_WATER && sdv <= 2) fresh.birds.push({ x, y: y - 6, kind: 'swallow', n: 2 + Math.floor(c2 * 3), r: 18 });
    else if (k === T_WATER && sdv >= 3 && tx > 16 && !seaM[ty * TW + tx]) fresh.birds.push({ x, y: y - 14, kind: 'duck', n: 3 + Math.floor(c2 * 4), r: 40 });
    else if (k === T_MEADOW || k === T_GRASS) { if (c2 > 0.72) fresh.birds.push({ x, y: y - 26, kind: 'starling', n: 10 + Math.floor(c2 * 10), r: 34 }); }
    else if (k === T_MARSH) fresh.birds.push({ x, y: y - 16, kind: 'heron', n: 1, r: 36 });
  }
  { const LB = { 'The beacon': ['gull', 4, 26], 'A wreck on the strand': ['gull', 3, 22], 'The bones of a whale': ['gull', 2, 20], "The fishers' huts": ['gull', 4, 26], 'The salt pans': ['gull', 3, 30], 'The ferry': ['swallow', 3, 20],
      'The gallows': ['crow', 3, 18], 'An old battlefield': ['crow', 4, 24], 'A burnt village': ['crow', 3, 24], 'The bog oak': ['crow', 2, 16], 'The barrow of kings': ['crow', 2, 26], 'The wolf stone': ['crow', 1, 16],
      'The eagle rock': ['eagle', 2, 30], 'The great waterfall': ['eagle', 1, 40], 'The watchtower': ['kestrel', 1, 26], 'The fallen colossus': ['kestrel', 1, 28], "The giant's table": ['kestrel', 1, 26],
      'The white temple': ['swallow', 4, 24], 'The sacred grove': ['swallow', 3, 22], 'The mill': ['swallow', 4, 22], 'The old arena': ['swallow', 4, 26], 'The old arch': ['swallow', 2, 18], 'A villa in its garden': ['swallow', 3, 24], 'The broken aqueduct': ['swallow', 3, 24],
      'The drowned temple': ['heron', 1, 26], 'The causeway': ['heron', 1, 30], 'The huts on stilts': ['duck', 4, 30], 'The great oak': ['starling', 14, 26], 'The bee garden': ['swallow', 2, 20], 'The great quarry': ['kestrel', 1, 34] };
    for (const m of marks) { const b = LB[m.name]; if (b) fresh.birds.push({ x: m.x + m.r, y: m.y - (b[0] === 'duck' ? 4 : 26), kind: b[0], n: b[1], r: b[2] }); } }      // gulls over the beacon, crows over the gallows, an eagle over its rock
  // nothing grows wild in a ploughed field or between the vines: the farm's own trees are set down with its plots
  const inFields = (cx, cy) => marks.some(m => { const k = SET_OF[m.name]; if (k !== 'corn' && k !== 'vines') return false; const rx = m.r + (k === 'corn' ? 66 : 40), ry = k === 'corn' ? 48 : 31, dx = (cx - m.x - m.r) / rx, dy = (cy - m.y) / ry; return dx * dx + dy * dy < 0.92; });
  const nearMark = (cx, cy) => marks.some(m => cx > m.x - 6 && cx < m.x + m.r * 2 + 4 && cy > m.y - m.r * 1.6 && cy < m.y + 16) || inFields(cx, cy);

  // what has befallen a tile of wood: 0 nothing, 1 burnt, 2 blown down, 3 drowned (as the wood has it, below; known for any tile, so that a tile knows of those beside it)
  const blightOf = new Int8Array(TW * TH).fill(-1);
  const woodEdge = (ax, ay) => at(ax - 1, ay) !== T_FOREST || at(ax + 1, ay) !== T_FOREST || at(ax, ay - 1) !== T_FOREST || at(ax, ay + 1) !== T_FOREST;
  const blightAt = (ax, ay) => {
    if (ax < 0 || ay < 0 || ax >= TW || ay >= TH) return 0;
    const i = ay * TW + ax; if (blightOf[i] >= 0) return blightOf[i];
    return (blightOf[i] = at(ax, ay) !== T_FOREST || woodEdge(ax, ay) || wildNoise(ax / 4, ay / 4, 77) < 0.13 || !(wildNoise(ax / 5, ay / 5, 874) < WOOD.blight) ? 0 : woodReg(ax, ay) === 'Blackmere' ? 3 : wildNoise(ax / 22, ay / 22, 877) > 0.5 ? 1 : 2);
  };
  // where the canopy is open and the light comes down to the floor of the wood (as the wood has it, below; known for any tile, for the same reason)
  const openOf = new Int8Array(TW * TH).fill(-1);
  const openAt = (ax, ay) => {
    if (ax < 0 || ay < 0 || ax >= TW || ay >= TH) return false;
    const i = ay * TW + ax; if (openOf[i] < 0) openOf[i] = at(ax, ay) === T_FOREST && !woodEdge(ax, ay) && !(wildNoise(ax / 4, ay / 4, 77) < 0.13) && !(wildNoise(ax / 5, ay / 5, 874) < WOOD.blight) && wildNoise(ax / 6, ay / 6, 875) > WOOD.thin ? 1 : 0;
    return openOf[i] === 1;
  };
  for (let ty = 0; ty < TH; ty++) { yield; for (let tx = 0; tx < TW; tx++) {
    const k = at(tx, ty), x = tx * 10, y = ty * 10, a = h(tx, ty, 60), b = h(tx, ty, 61);
    if (k === T_FOREST) {
      const reg = woodReg(tx, ty), edge = woodEdge(tx, ty);
      const glade = !edge && wildNoise(tx / 4, ty / 4, 77) < 0.13;
      { let any = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) any |= 1 << blightAt(tx + dx, ty + dy);      // a burn, a windfall or drowned ground, here or beside here: laid as a blot, not as a square (softIn, poolIn)
        if (any & 2) feats.push({ y: y - 14, d: () => softIn(x, y, tx, ty, (ax, ay) => blightAt(ax, ay) === 1, '34,26,20', 0.42, 1974) });
        if (any & 4) feats.push({ y: y - 14, d: () => softIn(x, y, tx, ty, (ax, ay) => blightAt(ax, ay) === 2, '120,110,60', 0.18, 1975) });
        if (any & 8) feats.push({ flat: true, y: y - 14, d: () => poolIn(x, y, tx, ty, (ax, ay) => blightAt(ax, ay) === 3, ['#34504a', '#3d5a52', '#4f7470'], 1976) }); }
      { let lit = false; for (let dy = -1; dy <= 1 && !lit; dy++) for (let dx = -1; dx <= 1; dx++) if (openAt(tx + dx, ty + dy)) { lit = true; break; }      // light on the floor of the wood, here or beside here: the same way
        if (lit) feats.push({ y: y - 14, d: () => softIn(x, y, tx, ty, openAt, '240,240,170', 0.07, 1977) }); }
      if (glade) {                               // a clearing: stumps, a log, toadstools, sun on the grass
        feats.push({ y: y + 5, d: () => {
          if (a > 0.86) { R(x + 3, y + 5, 3, 2, '#6b4f2c'); R(x + 3, y + 5, 3, 1, '#c9a763'); }                                         // a stump
          else if (a > 0.74) logs(x, y, tx, ty, ['#5a4326', '#7a5a34', '#c9a763']);          // a log
          else if (a > 0.68) { R(x + 4, y + 6, 1, 2, '#f1ead8'); R(x + 3, y + 5, 3, 1, '#c23b2e'); }                                     // a toadstool
          else if (a > 0.4) for (let q = 0; q < 3; q++) R(x + Math.floor(h(tx, ty, 78 + q) * 9), y + Math.floor(h(tx, ty, 82 + q) * 9), 1, 1, q % 2 ? '#f2e6a0' : '#f4f4f0');      // flowers in the sun
        } });
        continue;
      }
      // A wood is not one thing all through. It grows in stands, each led by one kind of tree; here it is old and
      // the trees are few and great, there it is a thicket; in places the leaf has turned, the canopy opens over
      // fern and bluebell, or a patch has burned, blown down or drowned.
      const stand = Math.max(0, Math.min(0.999, (wildNoise(tx / 9, ty / 9, 871) - 0.5) * 2.4 + 0.5)), lead = species(tx, ty, reg, (Math.floor(stand * 7) + 0.5) / 7);
      const age = wildNoise(tx / 7, ty / 7, 872), turn = wildNoise(tx / 11, ty / 11, 873), blight = wildNoise(tx / 5, ty / 5, 874), thin = wildNoise(tx / 6, ty / 6, 875);
      if (!edge && blight < WOOD.blight) {
        const what = reg === 'Blackmere' ? 'drowned' : wildNoise(tx / 22, ty / 22, 877) > 0.5 ? 'burnt' : 'blown', c1 = h(tx, ty, 886), c2 = h(tx, ty, 887);
        feats.push({ flat: true, y: y - 14, d: () => {      // (the burn itself, the standing water and the litter of the windfall are laid already: above)
          if (what === 'burnt') { for (let q = 0; q < 3; q++) R(x + Math.floor(h(tx, ty, 888 + q) * 9), y + Math.floor(h(tx, ty, 891 + q) * 9), 2, 1, q % 2 ? '#1e1a16' : '#8a8478'); }
          else if (what === 'drowned') R(x + 3 + Math.floor(c1 * 3), y + 4 + Math.floor(c2 * 2), 3, 1, '#7a9a98');
        } });
        const cx = x + 2 + Math.floor(c1 * 6), cy = y + 4 + Math.floor(c2 * 5);
        if (what === 'burnt') {
          if (a < 0.4) feats.push({ y: cy, d: () => tree(cx, cy, 'burnt', 2 + Math.floor(b * 4), 1) });
          else if (a < 0.62) feats.push({ y: cy, d: () => { R(cx, cy - 2, 2, 3, '#2a2420'); R(cx, cy - 2, 2, 1, '#4a4038'); } });                                 // a charred stump
          else if (a < 0.78) feats.push({ y: cy, d: () => { R(cx - 3, cy, 7, 2, '#241f1b'); R(cx - 3, cy, 7, 1, '#3a322c'); if (b > 0.5) R(cx + 1, cy - 1, 1, 1, '#d8742a'); } });   // a fallen trunk, an ember in it yet
          else if (a > 0.9) feats.push({ y: cy, d: () => { for (let q = 0; q < 3; q++) { R(cx - 3 + q * 3, cy - 2 - (q % 2), 1, 3, '#5f9a46'); R(cx - 3 + q * 3, cy - 3 - (q % 2), 1, 1, '#d070a0'); } } });      // fireweed, first to come back
        } else if (what === 'drowned') {
          if (a < 0.5) feats.push({ y: cy, d: () => { tree(cx, cy, 'dead', 2 + Math.floor(b * 4), 1); R(cx - 2, cy + 1, 5, 1, '#7a9a98'); } });
          else if (a < 0.75) feats.push({ y: cy, d: () => { for (let q = 0; q < 3; q++) R(cx - 3 + q * 2 + Math.floor(b * 2), cy - 3 - (q % 2), 1, 4 + (q % 2), q % 2 ? '#8a9a4a' : '#9aaa5a'); R(cx - 3 + Math.floor(b * 2), cy - 4, 1, 2, '#6b4a2a'); } });
          else if (a > 0.9) feats.push({ y: cy, d: () => { R(cx - 3, cy, 7, 2, '#4a4030'); R(cx - 3, cy, 7, 1, '#6f8a4a'); } });                                    // a trunk gone over, green with moss
        } else {                                 // blown down: the trunks all lie one way, root plates in the air
          const dir = wildNoise(tx / 22, ty / 22, 879) > 0.5 ? 1 : -1;
          if (a < 0.55) feats.push({ y: cy, d: () => { const len = 6 + Math.floor(b * 5); for (let q = 0; q < len; q++) R(cx + dir * q, cy - Math.floor(q / 4), 1, 2, q % 4 === 3 ? '#5a4326' : '#7a5a34'); R(cx - dir, cy - 3, 2, 5, '#4a3320'); R(cx - dir * 2, cy - 2, 1, 3, '#6b4f2c'); for (let q = 0; q < 3; q++) R(cx + dir * (len - 1 + q), cy - 3 - Math.floor(len / 4) + q * 2, 2, 2, '#4c7f38'); } });
          else if (a < 0.72) feats.push({ y: cy, d: () => tree(cx, cy, lead === 'dead' ? 'oak' : lead, 2, 1.05) });                                                   // what came up in the light
          else if (a < 0.84) feats.push({ y: cy, d: () => { R(cx, cy - 4, 2, 5, '#6b4f2c'); R(cx, cy - 5, 1, 1, '#c9a763'); R(cx + 1, cy - 6, 1, 2, '#c9a763'); } });      // a trunk snapped off short
        }
        continue;
      }
      const open = !edge && thin > WOOD.thin, old = !edge && !open && age > WOOD.old, young = !open && age < WOOD.young, fall = turn > WOOD.turn;
      if (open) {                                // light on the floor of the wood
        const fl = wildNoise(tx / 3, ty / 3, 878), c1 = h(tx, ty, 894), c2 = h(tx, ty, 895);
        feats.push({ y: y - 14, d: () => {      // (the light itself is laid already: above)
          if (a > 0.93) { const bx = x + 2 + Math.floor(c1 * 4), by = y + 4 + Math.floor(c2 * 3); R(bx - 1, by + 2, 6, 1, 'rgba(0,0,0,.2)'); R(bx, by, 4, 2, '#8a8478'); R(bx + 1, by - 1, 2, 1, '#a39a8a'); R(bx, by - 1 + (c1 > 0.5 ? 1 : 0), 2 + Math.floor(c2 * 2), 1, '#6f8a4a'); }      // a boulder under moss
          else if (a > 0.86) { const lx = x + Math.floor(c1 * 3); R(lx, y + 6, 7, 2, '#5a4326'); R(lx, y + 6, 3 + Math.floor(c2 * 4), 1, '#6f8a4a'); R(lx + 6, y + 6, 1, 2, '#c9a763'); }                                                 // a mossed log
          else if (a > 0.8) { const mx = x + 5, my = y + 5; for (let q = 0; q < 6; q++) R(mx + Math.round(Math.cos(q * 1.05 + c1) * 3), my + Math.round(Math.sin(q * 1.05 + c1) * 2), 1, 1, q % 2 ? '#e8dcc0' : '#c8a878'); }          // a ring of mushrooms
          else if (fall) for (let q = 0; q < 5; q++) R(x + Math.floor(h(tx, ty, 896 + q) * 9), y + Math.floor(h(tx, ty, 901 + q) * 9), 1 + (q % 2), 1, ['#b45f2c', '#d4a43a', '#8f4422'][q % 3]);                                      // leaves down
          else if (fl > 0.56) for (let q = 0; q < 6; q++) R(x + Math.floor(h(tx, ty, 896 + q) * 10), y + Math.floor(h(tx, ty, 901 + q) * 10), 1, 1, reg === 'Greywood' ? (q % 2 ? '#e8e4f0' : '#c8c0e0') : q % 3 ? '#7a8ad8' : '#a0acf0');   // bluebells; in the old wood, windflowers
          else if (fl < 0.44) for (let q = 0; q < 3; q++) { const fx = x + 1 + Math.floor(h(tx, ty, 896 + q) * 7), fy = y + 3 + Math.floor(h(tx, ty, 901 + q) * 6); R(fx, fy, 1, 2, '#4f8a3a'); R(fx - 1, fy - 1, 1, 1, '#6faa4e'); R(fx + 1, fy - 1, 1, 1, '#6faa4e'); if (q % 2) R(fx + 2, fy, 1, 1, '#4f8a3a'); }      // fern
          else if (a < 0.3) { const bx = x + 1 + Math.floor(c1 * 4); R(bx, y + 5, 5, 3, '#3f6a34'); R(bx + 1, y + 4, 3, 1, '#4c7f38'); R(bx + 1 + Math.floor(c2 * 3), y + 5, 1, 1, '#7a2a4a'); R(bx + Math.floor(c1 * 4), y + 7, 1, 1, '#2a1a3a'); }                                // bramble, in fruit
        } });
      }
      const n = open ? (b > 0.6 ? 1 : 0) : edge ? (young ? 2 : 1) + (b > 0.6 ? 1 : 0) : old ? 1 + (b > 0.78 ? 1 : 0) : young ? 3 + (b > 0.5 ? 1 : 0) : 1 + (b > 0.35 ? 1 : 0) + (b > 0.8 ? 1 : 0);
      for (let q = 0; q < n; q++) {
        const cx = x + 1 + Math.floor(h(tx, ty, 63 + q) * 9), cy = y + 2 + Math.floor(h(tx, ty, 66 + q) * 8), f = 0.86 + h(tx, ty, 75 + q) * 0.26;
        const kind = h(tx, ty, 860 + q) < 0.66 ? lead : species(tx, ty, reg, h(tx, ty, 69 + q));
        const early = fall && h(tx, ty, 864 + q) < 0.6 ? h(tx, ty, 868 + q) > 0.5 ? 1 : 2 : 0;
        const sz = edge ? 2 + Math.floor(h(tx, ty, 72 + q) * 2) : old ? 5 + Math.floor(h(tx, ty, 72 + q) * 3) : young ? 2 + Math.floor(h(tx, ty, 72 + q) * 2) : 3 + Math.floor(h(tx, ty, 72 + q) * 3);
        if (!nearMark(cx, cy) && !siteTiles.some(([sx, sy]) => Math.abs(cx - (sx * 10 + 5)) < 24 && cy > sy * 10 - 9 && cy < sy * 10 + 24)) feats.push({ y: cy, d: () => tree(cx, cy, kind, sz, f, early) });      // nor where a place stands: there the wood has been cut back
      }
      if (edge && a > 0.45) {                    // along the wood's edge: bramble, fern, a felled strip, thorn in blossom, flowers at its foot, or plain brush
        const ez = zq(wildNoise(tx / 6, ty / 6, 1130), 6), e1 = h(tx, ty, 1131), e2 = h(tx, ty, 1132), bx = x + 1 + Math.floor(b * 5);
        feats.push({ flat: true, y: y + 9, d: () => {
          if (ez === 0) provBush(R, bx - 1, y + 9, 7, 4, 1, se);
          else if (ez === 1) for (let q = 0; q < 3 + Math.floor(e1 * 3); q++) provTuft(R, x + 1 + Math.floor(h(tx, ty, 1133 + q) * 8), y + 5 + Math.floor(h(tx, ty, 1139 + q) * 4), q % 2 ? 1 : -1, se);
          else if (ez === 2) { if (e1 > 0.5) { R(bx, y + 6, 2, 3, '#6b4f2c'); R(bx, y + 6, 2, 1, '#c9a763'); if (e2 > 0.5) { R(bx + 4, y + 7, 2, 2, '#6b4f2c'); R(bx + 4, y + 7, 2, 1, '#c9a763'); } } else { R(bx - 1, y + 7, 7, 2, '#7a5a34'); R(bx, y + 5, 5, 2, '#8a6a3a'); for (let q = 0; q < 3; q++) R(bx + q * 2, y + 7, 1, 1, '#c9a763'); R(bx - 1, y + 9, 8, 1, 'rgba(0,0,0,.16)'); } }
          else if (ez === 3) provBush(R, bx - 1, y + 9, 6, 5, 3, se);
          else if (ez === 4 && se < 2) {
            const flowers = wildNoise(tx / 3, ty / 3, 1145) > 0.5 ? ['#ba63aa', '#f0a7c3'] : ['#da726c', '#ffdeb4'];
            for (let q = 0; q < 3 + Math.floor(e1 * 3); q++) provFlower(R, x + 1 + Math.floor(h(tx, ty, 1133 + q) * 8), y + 5 + Math.floor(h(tx, ty, 1139 + q) * 5), flowers, q % 2 === 0);
          }
          else provBush(R, bx, y + 9, 5, 3, 0, se);
        } });
      }
    } else if (k === T_PEAK) {
      const d = peakDepth(tx, ty), reg = wildRegion(x + 5, y + 5), r = h(tx, ty, 80);
      // the rock of its country; and near a border, something of the rock of the country over it, so that brown mountains do not stand hard against grey ones
      const rock = blendOver(tx, ty, (qx, qy) => { const rg = REG_NAMES[regT[qy * TW + qx]]; return rg === 'The High Fells' ? ['#a2aab4', '#646c78', '#7d8692'] : rg === 'The Quarry Hills' ? ['#d2cbb6', '#8f8876', '#b3ac98'] : rg === 'The Barrow Downs' ? ['#8c8676', '#4f4a3c', '#6d6858'] : ['#aaa496', '#6b665c', '#8a8478']; });
      const stone = provStone(rock[0], rock[1]);
      // scree and broken rock on the ground between
      feats.push({ flat: true, y: y, d: () => {
        // A fan of scree. Chips lie farther out than the slab they fell from.
        const left = h(tx, ty, 81) > 0.5, fx = x + (left ? 6 : 2), fy = y + Math.floor(h(tx, ty, 84) * 3);
        for (let q = 0; q < 4; q++) {
          const sx = fx + (left ? -1 : 1) * Math.floor(h(tx, ty, 85 + q) * (q + 2)), sy = fy + q * 2;
          R(sx, sy, q ? 1 : 3, 1, q < 2 ? stone.lit : stone.mid);
          if (q < 2) R(sx + 1, sy + 1, q ? 1 : 2, 1, stone.seam);
        }
        if (d >= 2) {                           // the high valleys: snow lying, a tarn, pines, a great boulder
          const g = h(tx, ty, 1025), g2 = h(tx, ty, 1026), cold = reg === 'The High Fells' || north(tx, ty) > 0.62;
          if (cold && g < 0.26) {
            const sw = 4 + Math.floor(g2 * 7), sh2 = 2 + Math.floor(h(tx, ty, 1027) * 3), sx = x - 2 + Math.floor(h(tx, ty, 1028) * (13 - sw)), sy = y + Math.floor(h(tx, ty, 1029) * 6), lean2 = h(tx, ty, 1030) > 0.5 ? 1 : -1;      // (a drift of its own shape, lying where it happens to: they were all one shape at one corner of the tile, and stood in rows)
            if (se !== 1) {
              R(sx, sy + 1, sw, sh2, '#eef2f8'); R(sx + 1 + lean2, sy, Math.max(1, sw - 3), 1, '#eef2f8'); R(sx + 1 - lean2, sy + sh2 + 1, Math.max(1, sw - 2), 1, '#cdd3d9'); if (sw > 7) R(sx + sw - 1, sy + 2, 2, Math.max(1, sh2 - 1), '#eef2f8'); if (g2 > 0.7) R(x + 3, y + 4, 2, 1, '#c3c9ce');
            }
          }
          else if (g >= 0.34 && g < 0.4) { R(x + 2, y + 4, 6, 3, cold ? '#6f9fc0' : '#4f86ae'); R(x + 3, y + 3, 4, 1, cold ? '#6f9fc0' : '#4f86ae'); R(x + 3, y + 4, 3, 1, '#b4d6ea'); R(x + 2, y + 7, 6, 1, 'rgba(0,0,0,.2)'); }
          else if (g < 0.5) for (let q = 0, n = 1 + Math.floor(g2 * 3); q < n; q++) { const px = x + 2 + q * 3, py = y + 5 + (q % 2) * 2; R(px, py, 1, 2, '#4a3320'); R(px - 1, py - 2, 3, 2, '#27483a'); R(px, py - 4, 1, 2, '#27483a'); R(px - 1, py - 2, 1, 1, '#3c6450'); }
          else if (g < 0.56) { const bw = 4 + Math.floor(g2 * 4); R(x + 1, y + 7, bw + 2, 1, 'rgba(0,0,0,.22)'); R(x + 2, y + 3, bw, 4, rock[1]); R(x + 2, y + 3, bw >> 1, 4, rock[0]); R(x + 3, y + 2, Math.max(1, bw - 2), 1, rock[0]); }
        }
        if (d === 1) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const o = at(tx + dx, ty + dy);
          if (o === T_PEAK || wet(o)) continue;
          const oc = col(o, tx + dx, ty + dy);
          for (let q = 0; q < 9; q++) { const along = Math.floor(h(tx + q, ty + dx, 106 + dy) * 9), inn = Math.floor(h(tx, ty + q, 108 + dx) * h(tx + q, ty, 109) * 8); R(dx ? x + (dx > 0 ? 8 - inn : inn) : x + along, dy ? y + (dy > 0 ? 8 - inn : inn) : y + along, 2, 2, oc); }
        }
      } });
      // the deeper into the range, the greater the mountain; along its edge, crags
      const p = d >= 4 ? 0.2 : d === 3 ? 0.3 : d === 2 ? 0.48 : 0.75;
      if (r > p) continue;
      const w = d >= 4 ? 26 + Math.floor(a * 20) : d === 3 ? 18 + Math.floor(a * 12) : d === 2 ? 12 + Math.floor(a * 9) : 7 + Math.floor(a * 6);
      const hgt = Math.round(w * (d === 1 ? 0.55 + b * 0.4 : 0.75 + b * 0.6)), cx = x + Math.floor(h(tx, ty, 87) * 10), by = y + 6 + Math.floor(h(tx, ty, 88) * 4), lean = (h(tx, ty, 89) - 0.5) * 0.6;
      const gc = col(T_PEAK, tx, ty), creep = d <= 1 ? 0.5 : d === 2 ? 0.4 : 0.3;
      const rows = [], peaks = [];
      if (se === 3) for (const ink of Object.values(stone)) cliffInk.add(parseInt(ink.slice(1), 16));
      const mountain = (mx, mby, mw, mh, ml, sr, seed, shp) => {
        const tops = provPeak(R, solid ? null : rows, stone, gc, creep, mx, mby, mw, mh, ml, sr, seed, shp);
        if (!solid) peaks.push({ mx, mby, tops });
      };
      const seed = tx * 131 + ty * 17;
      // a mountain is a plain peak (0), a horn (1), a dome (2), a table with its top cut off (3), or twin summits (4)
      const shp = d === 1 ? (h(tx, ty, 1021) > 0.7 ? 1 : 0) : h(tx, ty, 1022) < 0.6 ? zq(wildNoise(tx / 7, ty / 7, 1020), 5) : Math.floor(h(tx, ty, 1023) * 5);
      const hg = Math.round(hgt * (shp === 1 ? 1.25 : shp === 2 ? 0.78 : shp === 3 ? 0.8 : 1));
      const snowRows = provPeakSnow(hg, reg === 'The High Fells' || north(tx, ty) > 0.6, se, h(tx, ty, 90));
      const whole = (outline = false) => {
        if (outline) {
          for (const p of peaks) provPeakCut(R, p.mx, p.mby, p.tops);
        } else {
          if (w > 14 && h(tx, ty, 98) > 0.45) { const side = h(tx, ty, 99) > 0.5 ? 1 : -1; mountain(cx + side * Math.round(w * 0.42), by - 1, Math.round(w * 0.62), Math.round(hg * 0.62), -lean, Math.round(snowRows * 0.4), seed + 7, shp === 4 ? 0 : shp); }      // a shoulder
          if (shp === 4) mountain(cx + Math.round(w * 0.36), by, Math.round(w * 0.85), Math.round(hg * 0.86), lean, Math.round(snowRows * 0.8), seed + 3, 0);
          mountain(cx, by, w, hg, lean, snowRows, seed, shp === 4 ? 0 : shp);
        }
        const m1 = h(tx, ty, 1024);
        if (w > 14 && m1 > 0.93) { const fx = cx + Math.round(w * 0.12), fh = Math.round(hg * 0.5); for (let i = 0; i < fh; i++) R(fx + (i > fh * 0.6 ? 1 : 0), by - fh + i, 1, 1, i % 3 ? '#e4f2fb' : '#a4d0ea'); R(fx - 1, by, 4, 1, '#7fb6d8'); R(fx, by - 1, 2, 1, '#e4f2fb'); }      // water coming down it
        else if (w > 11 && m1 < 0.06) { const kx = cx - Math.round(w * 0.15); R(kx, by - 3, 3, 3, '#1c1814'); R(kx + 1, by - 4, 1, 1, '#1c1814'); R(kx - 1, by, 5, 1, rock[2]); }                                                                    // the mouth of a cave
        if (w > 20 && h(tx, ty, 100) > 0.6) { const px = cx - Math.round(w * 0.3); for (let q = 0; q < 3; q++) R(px + q * 2, by - 2 - q * 2, 2, 2, '#35543a'); }                                                              // pines at its foot
      };
      feats.push({ y: by, d: whole });
      overs.push({ x0: cx - w, x1: cx + w + 1, y0: by - Math.round(hg * 1.3) - 2, base: by, soft: true, rows, cut: () => whole(true), d: whole });      // kept, like a tree or a tower: its outline is kept off whoever is behind it, and its shadow goes round with the sun (provRec)
    }
  } }
  // ---- the trees of the woods, out over the whole country: the same kinds that make each region's forest, standing
  // singly and in twos and threes on open ground, thicker in some stretches than others and nowhere thick ----
  for (let ty = 2; ty < TH - 2; ty++) { yield; for (let tx = 2; tx < TW - 2; tx++) {
    const k = at(tx, ty);
    if (k !== T_GRASS && k !== T_MEADOW && k !== T_HILL) continue;
    const x = tx * 10, y = ty * 10, r0 = h(tx, ty, 1601), drift = wildNoise(tx / 8, ty / 8, 1600), want = k === T_HILL ? 0.02 + Math.max(0, drift - 0.45) * 0.14 : 0.03 + Math.max(0, drift - 0.45) * 0.22;
    if (r0 > want) continue;
    if (farm(tx, ty) || grove(tx, ty) || inTown(tx, ty, 6) || nearMark(x + 5, y + 7) || siteTiles.some(([sx, sy]) => Math.hypot(sx - tx, sy - ty) < 3)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const o = at(tx + dx, ty + dy); return o === T_ROAD || o === T_BRIDGE; })) continue;      // not on the verge of a road
    const reg = wildRegion(x + 5, y + 5), n = h(tx, ty, 1602) > 0.72 ? 2 : 1;
    for (let q = 0; q < n; q++) {
      let kind = species(tx, ty, reg, h(tx, ty, 1603 + q)); if (kind === 'dead' && h(tx, ty, 1606 + q) > 0.25) kind = reg === 'Blackmere' ? 'willow' : 'oak';
      const sz = (k === T_HILL ? 3 : 5) + Math.floor(h(tx, ty, 1609 + q) * 4), f = 0.88 + h(tx, ty, 1612 + q) * 0.24, cx = x + 2 + Math.floor(h(tx, ty, 1615 + q) * 6) + q * 5, cy = y + 6 + Math.floor(h(tx, ty, 1618 + q) * 3) - q * 2;
      feats.push({ y: cy, d: () => tree(cx, cy, kind, sz, f) });
    }
  } }
  for (const [tx, ty] of lone) {
    const x = tx * 10, y = ty * 10, reg = wildRegion(x + 5, y + 5), kind = species(tx, ty, reg, h(tx, ty, 101)), sz = 4 + Math.floor(h(tx, ty, 102) * 5), f = 0.88 + h(tx, ty, 103) * 0.24, cx = x + 2 + Math.floor(h(tx, ty, 104) * 6), cy = y + 7;
    feats.push({ y: cy, d: () => tree(cx, cy, kind === 'dead' && h(tx, ty, 105) > 0.3 ? 'oak' : kind, sz, f) });
  }
  // No kind of ground stops dead at the edge of its tile. Saplings and brush stand out from a wood, foothills run
  // down from high ground, reeds and standing water creep out of a marsh, boulders lie below a range, and sand
  // blows inland. Only what is drawn: the ground underfoot is what it was.
  const nearKind = (tx, ty, kind) => { for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && at(tx + dx, ty + dy) === kind) return r; return 0; };
  for (let ty = 2; ty < TH - 2; ty++) { yield; for (let tx = 2; tx < TW - 2; tx++) {
    const k = at(tx, ty);
    if (k !== T_GRASS && k !== T_MEADOW && k !== T_HILL) continue;
    if (k !== T_HILL && farmland(tx, ty)) continue;
    const x = tx * 10, y = ty * 10, e1 = h(tx, ty, 820), e2 = h(tx, ty, 821), e3 = h(tx, ty, 822), reg = wildRegion(x + 5, y + 5);
    if (nearMark(x + 5, y + 5)) continue;
    const dPeak = nearKind(tx, ty, T_PEAK);
    if (dPeak && e1 < (dPeak === 1 ? 0.5 : 0.22)) {              // rock come down off the range
      const rock = reg === 'The High Fells' ? ['#a2aab4', '#646c78'] : reg === 'The Quarry Hills' ? ['#d2cbb6', '#8f8876'] : reg === 'The Barrow Downs' ? ['#8c8676', '#4f4a3c'] : ['#aaa496', '#6b665c'];
      const w = 3 + Math.floor(e2 * 5), hh = 2 + Math.floor(e3 * (dPeak === 1 ? 6 : 3)), cx = x + 1 + Math.floor(e3 * (9 - w)), cy = y + 5 + Math.floor(e2 * 4);
      feats.push({ y: cy, d: () => provOutcrop(R, cx, cy, w, hh, provStone(...rock)) });
      continue;
    }
    if (k === T_HILL) continue;
    // A road has something beside it for a stretch, then something else: an avenue of trees, a hedge, a wall of
    // field stones, a ditch, a flowering verge, a fence of posts and rails; or nothing.
    const side = at(tx, ty - 1) === T_ROAD ? 'n' : at(tx, ty + 1) === T_ROAD ? 's' : at(tx - 1, ty) === T_ROAD ? 'w' : at(tx + 1, ty) === T_ROAD ? 'e' : '';
    if (side && Math.hypot(tx - tx0, ty - ty0) < 17) {
      // No one is buried inside the walls; the tombs stand along the roads, each family's of its own making.
      const t1 = h(tx, ty, 1140), t2 = h(tx, ty, 1141), t3 = h(tx, ty, 1142), t4 = h(tx, ty, 1143);
      if (t1 < 0.5) {
        const st = ['#d8d2c0', '#e8e2d2', '#c9c3ae', '#b8b0a0'][Math.floor(t3 * 4)], sd = tint(st, 0.8), cx = x + (side === 'w' ? 2 : side === 'e' ? 5 : 2 + Math.floor(t4 * 5)), by = y + (side === 'n' ? 6 : side === 's' ? 9 : 5 + Math.floor(t4 * 4));
        feats.push({ y: by, d: () => {
          R(cx - 1, by, 6, 1, 'rgba(0,0,0,.2)');
          if (t2 < 0.24) { const hh = 4 + Math.floor(t4 * 3); R(cx, by - hh, 3, hh, st); R(cx + 2, by - hh, 1, hh, sd); R(cx + 1, by - hh - 1, 1, 1, st); R(cx, by - hh + 2, 2, 1, sd); if (t4 > 0.6) R(cx, by - 1, 1, 1, '#c23b2e'); }                                              // a slab set upright, a wreath left at it
          else if (t2 < 0.44) { R(cx - 1, by - 3, 6, 3, st); R(cx + 3, by - 3, 2, 3, sd); R(cx - 2, by - 4, 8, 1, tint(st, 1.06)); R(cx, by - 2, 3, 1, sd); if (t4 > 0.5) { R(cx + 1, by - 6, 2, 2, '#b5522e'); R(cx + 1, by - 6, 1, 1, '#d8742a'); } }                                    // a chest tomb, a jar on its lid
          else if (t2 < 0.6) { R(cx - 2, by - 6, 8, 6, st); R(cx + 4, by - 6, 2, 6, sd); for (let i = 0; i < 3; i++) R(cx - 2 + i, by - 7 - i, 8 - i * 2, 1, tint(st, 1.05)); R(cx + 1, by - 4, 2, 4, '#3a2a1c'); R(cx - 1, by - 6, 1, 6, tint(st, 1.1)); R(cx + 4, by - 6, 1, 6, tint(st, 1.1)); }      // a house for the dead, with its own door
          else if (t2 < 0.74) { const hh = 7 + Math.floor(t4 * 3); R(cx, by - 1, 4, 1, st); R(cx + 1, by - hh, 2, hh, st); R(cx + 2, by - hh, 1, hh, sd); R(cx, by - hh - 1, 4, 1, st); R(cx + 1, by - hh - 3, 2, 2, t4 > 0.5 ? '#b5522e' : st); }                                         // a column, an urn on it
          else if (t2 < 0.88) { R(cx + 3, by - 2, 3, 2, st); R(cx + 5, by - 2, 1, 2, sd); tree(cx, by, 'cypress', 2 + Math.floor(t4 * 2), 0.95); }                                                                                                                                  // a plain stone, and a cypress planted by it
          else { R(cx, by - 3, 2, 3, sd); R(cx + 2, by - 1, 4, 1, st); R(cx + 3, by - 2, 2, 1, st); R(cx, by - 4, 1, 1, '#4c7f38'); R(cx + 1, by - 3, 1, 2, '#4c7f38'); }                                                                                                             // an old one, broken and under ivy
        } });
      }
      continue;
    }
    if (side) {
      const rz = zq(wildNoise(tx / 9, ty / 9, 1090), 7), r1 = h(tx, ty, 1091), r2 = h(tx, ty, 1092), along = side === 'n' || side === 's';
      const band = (th, d) => { const o = side === 'n' || side === 'w' ? 1 : 9 - th; if (along) d(x, y + o, 10, th); else d(x + o, y, th, 10); };      // a strip along the road's side of the tile
      if (rz === 0) { if ((tx + ty) % 2 === 0) { const kind = reg === 'The Home Fields' || reg === 'The Long Meadows' ? 'poplar' : reg === 'The Salt Shore' || reg === 'The Quarry Hills' ? 'cypress' : species(tx, ty, reg, r2), cx = x + (side === 'w' ? 2 : side === 'e' ? 7 : 4 + Math.floor(r1 * 2)), cy = y + (side === 'n' ? 4 : side === 's' ? 8 : 5 + Math.floor(r1 * 2)); feats.push({ y: cy, d: () => tree(cx, cy, kind === 'dead' ? 'oak' : kind, 3, 0.94 + r1 * 0.14) }); } continue; }
      if (rz === 1 && r1 > 0.12) { feats.push({ y: y + (side === 's' ? 9 : 3), d: () => band(3, (bx, by, bw, bh) => { R(bx, by, bw, bh, r2 > 0.5 ? '#4f7038' : '#5a7a3c'); if (along) { R(bx, by, bw, 1, '#6f9648'); R(bx, by + bh, bw, 1, 'rgba(0,0,0,.16)'); R(bx + Math.floor(r1 * 8), by + 1, 1, 1, r2 > 0.6 ? '#f4f4f0' : '#c23b2e'); } else { R(bx, by, 1, bh, '#6f9648'); R(bx + 1, by + Math.floor(r1 * 8), 1, 1, r2 > 0.6 ? '#f4f4f0' : '#c23b2e'); } }) }); continue; }      // a hedge, in flower or in berry, with a gap now and then
      if (rz === 2 && r1 > 0.1) { feats.push({ y: y + (side === 's' ? 9 : 3), d: () => band(2, (bx, by, bw, bh) => { R(bx, by, bw, bh, '#a8a090'); if (along) { R(bx, by, bw, 1, '#c8c2b2'); for (let i = 1; i < 10; i += 3) R(bx + i + (ty % 2), by + 1, 1, 1, '#7d7668'); R(bx, by + bh, bw, 1, 'rgba(0,0,0,.18)'); } else { R(bx, by, 1, bh, '#c8c2b2'); for (let i = 1; i < 10; i += 3) R(bx + 1, by + i + (tx % 2), 1, 1, '#7d7668'); } if (r1 < 0.2) R(bx + (along ? 4 : -1), by + (along ? 2 : 4), 2, 1, '#a8a090'); }) }); continue; }      // a wall of field stones, a stone or two fallen from it
      if (rz === 3) { feats.push({ flat: true, y: y, d: () => band(2, (bx, by, bw, bh) => { R(bx, by, bw, bh, 'rgba(40,60,50,.35)'); if (along) R(bx + Math.floor(r1 * 5), by, 4, 1, '#6fa8c8'); else R(bx, by + Math.floor(r1 * 5), 1, 4, '#6fa8c8'); if (r2 > 0.6) { R(bx + (along ? Math.floor(r2 * 9) : 0), by + (along ? -2 : Math.floor(r2 * 7)), 1, 3, '#8a9a4a'); } }) }); continue; }      // a ditch, water standing in it
      if (rz === 4) { const fc = reg === 'The Long Meadows' ? ['#f2e6a0', '#f4f4f0'] : reg === 'Greywood' ? ['#b9a0e0', '#f4f4f0'] : reg === 'The Salt Shore' ? ['#e8a0c0', '#f4f4f0'] : ['#c23b2e', '#6f80d8']; feats.push({ flat: true, y: y, d: () => band(4, (bx, by, bw, bh) => { for (let q = 0; q < 6; q++) R(bx + Math.floor(h(tx, ty, 1093 + q) * bw), by + Math.floor(h(tx, ty, 1099 + q) * bh), 1, 1, fc[q % 2]); R(bx + Math.floor(r1 * (bw - 1)), by + Math.floor(r2 * (bh - 2)), 1, 2, '#93b055'); }) }); continue; }      // a verge left to flower
      if (rz === 5) { feats.push({ y: y + (side === 's' ? 9 : 3), d: () => band(3, (bx, by, bw, bh) => { if (along) { R(bx, by + 1, bw, 1, '#8a6a3a'); for (let i = 1; i < 10; i += 4) { R(bx + i, by, 1, 3, '#6b4f2c'); } if (r1 < 0.15) R(bx + 3, by + 1, 4, 1, col(k, tx, ty)); } else { R(bx + 1, by, 1, bh, '#8a6a3a'); for (let i = 1; i < 10; i += 4) R(bx, by + i, 3, 1, '#6b4f2c'); } }) }); continue; }      // posts and a rail, a rail down here and there
    }
    const dFor = nearKind(tx, ty, T_FOREST), dHill = nearKind(tx, ty, T_HILL), dMarsh = nearKind(tx, ty, T_MARSH), dSand = nearKind(tx, ty, T_SAND);
    if (dFor && e1 < (dFor === 1 ? 0.6 : 0.26)) {                // the wood's outliers: young trees, and brush
      const cx = x + 1 + Math.floor(e2 * 8), cy = y + 3 + Math.floor(e3 * 6);
      if (e2 < 0.6) { const kind = species(tx, ty, reg, h(tx, ty, 823)), f = 0.9 + h(tx, ty, 824) * 0.22; feats.push({ y: cy, d: () => tree(cx, cy, kind === 'dead' ? 'oak' : kind, dFor === 1 && e3 > 0.5 ? 3 : 2, f) }); }
      else feats.push({ y: cy, d: () => { R(cx - 2, cy + 1, 5, 1, 'rgba(0,0,0,.18)'); R(cx - 2, cy - 2, 4 + Math.floor(e3 * 2), 3, '#4c7f38'); R(cx - 1, cy - 3, 2, 1, '#69a04a'); } });
    } else if (dHill && e1 < (dHill === 1 ? 0.5 : 0.2)) {        // foothills
      const pal = reg === 'The Quarry Hills' ? ['#b9b083', '#cfc79c', '#8d8660'] : reg === 'The High Fells' ? ['#8f9a78', '#a6b08e', '#6c765a'] : reg === 'The Barrow Downs' ? ['#86a05a', '#9ab56c', '#64803f'] : ['#a3a866', '#b9be7c', '#7f8548'];
      const rx = 3 + Math.floor(e2 * (dHill === 1 ? 5 : 3)), ry = Math.max(2, Math.round(rx * 0.55)), cx = x + Math.floor(e3 * 10), cy = y + 3 + Math.floor(e2 * 7), t = tone(tx, ty);
      const gcol = col(k, tx, ty);
      feats.push({ flat: true, y: cy - 6, d: () => hillMound(cx, cy, rx + 1, ry + 1, 0, pal, null, t, gcol) });
    } else if (dMarsh && e1 < (dMarsh === 1 ? 0.55 : 0.2)) {     // wet ground at the marsh's edge
      feats.push({ flat: true, y: y, d: () => {
        if (e2 > 0.5) { const pw = 3 + Math.floor(e3 * 4), px = x + Math.floor(e2 * (10 - pw)); R(px, y + 5, pw, 2, '#3d5a52'); R(px + 1, y + 4, Math.max(1, pw - 2), 1, '#3d5a52'); R(px + 1, y + 5, Math.max(1, pw - 2), 1, '#587a78'); }
        for (let q = 0, n = 1 + Math.floor(e3 * 3); q < n; q++) { const rx0 = x + Math.floor(h(tx, ty, 825 + q) * 10), ry0 = y + 1 + Math.floor(h(tx, ty, 828 + q) * 5); R(rx0, ry0, 1, 3 + (q % 2), q % 2 ? '#8a9a4a' : '#9aaa5a'); if (q === 0) R(rx0, ry0 - 1, 1, 2, '#6b4a2a'); }
      } });
    } else if (dSand === 1 && e1 < 0.5) {                        // sand blown in over the grass
      feats.push({ flat: true, y: y, d: () => { for (let q = 0, n = 2 + Math.floor(e2 * 3); q < n; q++) { const sw = 2 + Math.floor(h(tx, ty, 831 + q) * 4); R(x + Math.floor(h(tx, ty, 834 + q) * (10 - sw)), y + 1 + Math.floor(h(tx, ty, 837 + q) * 8), sw, 1 + (q % 2), q % 2 ? '#d8c48a' : '#cdb97e'); } if (e3 > 0.6) { R(x + 4, y + 3, 1, 3, '#9aa860'); R(x + 5, y + 2, 1, 1, '#aab870'); } } });
    }
  } }
  yield;
  yield* provGround(cv, roadBand, se);
  provBanks(R, at, fresh.wetLie);
  for (let j = 0; j < rushes.length; j += 2) provRushes(R, rushes[j], rushes[j + 1]);
  feats.sort((p1, p2) => p1.y - p2.y);
  { let n = 0; for (const ft of feats) {
    firmK = ft.flat ? 0 : 1; firmBuf.length = 0; firmTop = 1e9; firmFoot = -1e9; ft.d(); firmK = 0;      // (flat: ground, or what grows low on it)
    if (firmFoot - firmTop >= 5) for (let i = 0; i < firmBuf.length; i += 4) firmSet(firmBuf[i], firmBuf[i + 1], firmBuf[i + 2], firmBuf[i + 3], 1);
    if (!(++n & 31)) yield; } }
  // An old wood, gone grey: a haze over Greywood's trees. It thins out where the wood ends and where the country ends,
  // a little at a time (see shareOf), and stops at the side of a square on neither. (It lies a little above the ground
  // the trees stand on, which is where their heads are.)
  { const greyAt = shareOf([$t('province.provMarks.greywood')]), woodV = (ax, ay) => (L.t[clT(ay, TH) * TW + clT(ax, TW)] === T_FOREST ? 1 : 0);
    const wood = (X, Y) => { const u = X / 10 - 0.5, v = Y / 10 - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), fu = u - x0, fv = v - y0; return (woodV(x0, y0) * (1 - fu) + woodV(x0 + 1, y0) * fu) * (1 - fv) + (woodV(x0, y0 + 1) * (1 - fu) + woodV(x0 + 1, y0 + 1) * fu) * fv; };      // how much wood there is at a spot, taken between the tiles
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
      let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += woodV(tx + dx, ty + dy);
      if (!n) continue;
      const x = tx * 10, y = ty * 10 - 3, S = stainOn(greyAt, x, y + 3); if (S === 0) continue;
      if (n === 9 && S === 1) { R(x, y, 10, 10, 'rgba(128,132,136,.18)'); continue; }
      for (let sy = 0; sy < 5; sy++) { let from = 0, was = 0;
        for (let sx = 0; sx <= 5; sx++) { let q = 0; if (sx < 5) { const t = Math.max(0, Math.min(1, (wood(x + sx * 2 + 1, y + sy * 2 + 4) - 0.15) / 0.5)); q = Math.max(0, Math.min(16, Math.round(t * t * (3 - 2 * t) * (S === 1 ? 1 : S[sy * 5 + sx]) * 16 + (h(x + sx * 2, y + sy * 2, 1958) - 0.5) * 0.9))); }
          if (q !== was) { if (was) R(x + from * 2, y + sy * 2, (sx - from) * 2, 2, `rgba(128,132,136,${(0.18 * was / 16).toFixed(3)})`); from = sx; was = q; } } }
    } }
  // What stands at the water's edge is seen in it. Every tree, tower and pier with water at its foot is painted once
  // more upside down below itself, shorter than it stands (the water is looked at from above), paler and bluer, broken
  // by the ripple into lines, and only where there is water to hold it: not on the strand, nor on the surf at its edge.
  // It is done last, and once, into the land itself: it costs nothing while the map is shown.
  // The corn, looked at again now that everything is painted: a barn, a farmhouse or a road may stand where a plot was
  // marked, and the wind does not go over a roof. Where the paint is no longer the colour of corn the mark is taken off.
  if (typeof document !== 'undefined') {
    let ax = 1e9, ay = 1e9, bx = -1, by = -1;
    for (let j = 0; j < corn.length; j++) if (corn[j] === 1 || corn[j] === 2) { const qx = j % CORN_W, qy = (j - qx) / CORN_W; if (qx < ax) ax = qx; if (qx > bx) bx = qx; if (qy < ay) ay = qy; if (qy > by) by = qy; }
    if (bx >= ax) {
      // (It is read off a copy of that corner of the land, not off the land itself: a canvas that has once been read from
      // is kept where it is slow to draw from, and the land is drawn from at every frame.)
      const iw = (bx - ax + 1) * 5, ih = (by - ay + 1) * 5, copy = Object.assign(document.createElement('canvas'), { width: iw, height: ih }), cc = copy.getContext('2d', { willReadFrequently: true }), whole = cv;
      cc.drawImage(whole, ax * 5, ay * 5, iw, ih, 0, 0, iw, ih);
      const D = cc.getImageData(0, 0, iw, ih).data;
      for (let qy = ay; qy <= by; qy++) for (let qx = ax; qx <= bx; qx++) {
        const v = corn[qy * CORN_W + qx]; if (v !== 1 && v !== 2) continue;
        let hit = 0;
        for (let py = 0; py < 5; py++) for (let px = 0; px < 5; px++) { const k = (((qy - ay) * 5 + py) * iw + (qx - ax) * 5 + px) * 4, r = D[k], g = D[k + 1], b = D[k + 2]; if (v === 2 ? r >= g && g > r * 0.75 && r - b > 60 && r > 140 : g > r && g - b > 40) hit++; }
        if (hit < 17) corn[qy * CORN_W + qx] = 3;
      }
    }
    yield;
  }
  if (typeof document !== 'undefined') {
    const SW = 96, SH = 56, SQ = 0.6, sc = Object.assign(document.createElement('canvas'), { width: SW, height: SH }), s2 = sc.getContext('2d'), wet = fresh.wetLieM;
    let n = 0; fresh.mirrorAt = []; const land0 = cv; s2.imageSmoothingEnabled = false;
    for (const o of overs.concat(mirrors)) {
      const base = Math.round(o.base), mx = (o.x0 + o.x1) >> 1, pad = o.copy ? 0 : 2;
      const x0 = Math.round(o.x0) - pad, w = Math.min(SW, Math.round(o.x1) - Math.round(o.x0) + pad * 2), rh = Math.min(SH, Math.ceil(Math.min(90, base - o.y0) * SQ) + 1), y0 = base + 1;
      if (o.wet) continue;
      { let near = false; for (const at of o.wide ? [0.2, 0.5, 0.8] : [0.5]) { const ax = o.x0 + (o.x1 - o.x0) * at; for (let r = o.copy ? 1 : 3; r < rh && !near; r += o.copy ? 1 : 3) near = wet(ax + 0.5, base + r + 0.5) > 0.13; } if (!near) continue; }      // (a tree a little way back from the water shows the top of itself in it, and no more; a place that is wide is looked for at each end of it as well as the middle)
      s2.globalCompositeOperation = 'source-over'; s2.globalAlpha = 1; s2.clearRect(0, 0, SW, SH);
      const mir = { fillStyle: '#000', globalAlpha: 1, fillRect(x, y, ww, hh) {      // a slate that sets down whatever is painted on it the other way up
        x = Math.round(x); y = Math.round(y);
        const r0 = Math.max(0, Math.round((base - y - hh) * SQ)), r1 = Math.round((base - y) * SQ);
        if (r1 > r0) { s2.globalAlpha = this.globalAlpha; s2.fillStyle = this.fillStyle; s2.fillRect(x - x0, r0, ww, r1 - r0); }
      } };
      if (o.copy) { const sh = base - Math.round(o.y0); s2.setTransform(1, 0, 0, -1, 0, rh); s2.drawImage(land0, x0, base - sh, w, sh, 0, 0, w, rh); s2.setTransform(1, 0, 0, 1, 0, 0); }      // a cottage: as it stands on the land, the other way up and shorter
      else try { fresh.paintOver(mir, o.d); } catch (e) { continue; }      // (something in it that is not plain paint: it is not seen in the water)
      if (o.copy || mirrors.includes(o)) fresh.mirrorAt.push(mx, base);      // (kept: where a building is seen in the water)
      s2.globalAlpha = 1; s2.globalCompositeOperation = 'source-atop'; s2.fillStyle = 'rgba(40,84,124,.3)'; s2.fillRect(0, 0, w, rh);
      s2.globalCompositeOperation = 'destination-out'; s2.fillStyle = '#000';
      for (let r = 0; r < rh; r++) {
        if ((y0 + r) % 3 === 0) { s2.globalAlpha = 0.5; s2.fillRect(0, r, w, 1); s2.globalAlpha = 1; }
        for (let q = 0; q < w; q++) if (!(wet(x0 + q + 0.5, y0 + r + 0.5) > 0.13) || at(Math.floor((x0 + q) / 10), Math.floor((y0 + r) / 10)) === T_BRIDGE) s2.fillRect(q, r, 1, 1);      // (nor on the planks of a bridge)
      }
      s2.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.62; ctx.drawImage(sc, 0, 0, w, rh, x0, y0, w, rh); ctx.globalAlpha = 1;
      if (!(++n & 15)) yield;
    }
  }
  // Where the land's water lies, dot by dot (fresh.wash), for the graphics card, which moves it (provWash; shadeWash in
  // shade.js). It is read off the land as painted, off a copy like the corn above: on a tile of water, on a tile beside
  // one and in the marsh, a dot that is the colour of water (provWet) is water. So a rock, a reed, a lily, a pier and
  // the planks of a bridge are not, and hold still while the water moves round them; and what is seen in the water,
  // which is painted in the water's own colours, moves with it. (At each dot of water, how freely it moves: WASH_K.)
  fresh.wash = null;
  if (typeof document !== 'undefined') {
    const W = cv.width, H = cv.height, STRIP = 120, wash = fresh.wash = new Uint8Array(W * H), near = new Uint8Array(TW * TH), whole = cv;
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { const k = L.t[ty * TW + tx];
      if (k === T_MARSH) near[ty * TW + tx] = 2;      // (2: the marsh, whose pools are greener than open water)
      else if (k === T_WATER || k === T_BRIDGE) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = clT(ty + dy, TH) * TW + clT(tx + dx, TW); if (!near[j]) near[j] = 1; } }
    const strip = Object.assign(document.createElement('canvas'), { width: W, height: STRIP }), st = strip.getContext('2d', { willReadFrequently: true });
    for (let y0 = 0; y0 < H; y0 += STRIP) {
      const hh = Math.min(STRIP, H - y0);
      st.clearRect(0, 0, W, STRIP); st.drawImage(whole, 0, y0, W, hh, 0, 0, W, hh);
      const D = st.getImageData(0, 0, W, hh).data;
      for (let yy = 0; yy < hh; yy++) { const Y = y0 + yy, row = Math.min(TH - 1, Math.floor(Y / 10)) * TW;
        for (let tx = 0; tx < TW; tx++) { const nr = near[row + tx]; if (!nr) continue;
          for (let X = tx * 10, x1 = X + 10; X < x1; X++) { const k = (yy * W + X) * 4, r = D[k], g = D[k + 1], b = D[k + 2];
            if (provWet(r, g, b, nr === 2)) wash[Y * W + X] = WASH_K; } } }
      yield;
    }
  }
  // Snow. In winter a second sheet is made the size of the land: where snow lies when it has fallen, and how deep. It
  // lies deep on open ground and on tiled roofs, and along the top of every evergreen bough; thin on a trodden road;
  // hardly at all on a trunk, a bare branch or in a doorway, which stay dark and give the white its shape; and not on
  // water. It is deeper in some stretches of country than in others, so that it comes patchily and goes patchily. What
  // is under it is read from the land as painted, dot by dot (off a copy: see the corn, above), and the snow keeps a
  // little of the shade of what it covers, so that a furrow or a tussock still shows through. See drawProvince.
  // How damp the ground lies, tile by tile (damp, 0 to 255): water and marsh wholly, and the land beside them less with
  // every tile further off; water meadows of themselves; the hills hardly, and the peaks not at all. It is where the
  // mist lies of a morning (provMist).
  { const damp = fresh.damp = new Uint8Array(TW * TH), N = TW * TH;
    for (let i = 0; i < N; i++) { const k = L.t[i]; damp[i] = k === T_WATER || k === T_MARSH || k === T_BRIDGE ? 255 : 0; }
    for (let i = 0; i < N; i++) { const tx = i % TW; let m = damp[i]; if (tx > 0) m = Math.max(m, damp[i - 1] - 50); if (i >= TW) m = Math.max(m, damp[i - TW] - 50); damp[i] = m; }
    for (let i = N - 1; i >= 0; i--) { const tx = i % TW; let m = damp[i]; if (tx < TW - 1) m = Math.max(m, damp[i + 1] - 50); if (i < N - TW) m = Math.max(m, damp[i + TW] - 50); damp[i] = m; }
    for (let i = 0; i < N; i++) { const k = L.t[i]; damp[i] = k === T_PEAK ? 0 : k === T_HILL ? damp[i] * 0.35 : k === T_MEADOW ? Math.max(damp[i], 120) : k === T_FOREST ? damp[i] * 0.7 : damp[i]; }
    for (let pass = 0; pass < 3; pass++) { const raw = damp.slice();      // (and each tile evened with those round it, three times over, so that a meadow's mist has no square edge)
      for (let ty = 1; ty < TH - 1; ty++) for (let tx = 1; tx < TW - 1; tx++) { const i = ty * TW + tx; damp[i] = (raw[i] * 2 + raw[i - 1] + raw[i + 1] + raw[i - TW] + raw[i + TW] + ((raw[i - TW - 1] + raw[i - TW + 1] + raw[i + TW - 1] + raw[i + TW + 1]) >> 1)) >> 3; } } }
  // A fruit tree is picked only where whoever picks it can be seen: not one with another tree standing in front of it
  // (which would be painted over him: see overs), and no two of them close together. Known only now, with every
  // tree set down.
  fresh.work = fresh.work.filter((W, i, all) => W.kind !== 'ladder' || (!overs.some(o => o.tree && o.base > W.y + 1 && o.base < W.y + 44 && o.x0 < W.x0 + W.wd + 4 && o.x1 > W.x0 - W.wd - 4 && o.y0 < W.y - 4)
    && !all.some((q, j) => j < i && q.kind === 'ladder' && Math.hypot(q.x0 - W.x0, q.y - W.y) < 30)));
  // Where somebody can fish from the bank (fresh.fish: his feet, which way the water lies from him, and whether it is
  // running water: see drawAnglers). Open grass or sand at the edge of a lake or the river, not the sea; the spot is
  // walked out to the shore as it is really drawn (wetLie), with clear water beyond it for the float to lie in; no two
  // are close together, none is by a place or under a tree, and there is one at the end of the ferry's jetty. In winter
  // the still water is under ice: the river is fished from its bank as ever, and the lakes through a hole in the ice.
  { const fish = fresh.fish = [], lie = fresh.wetLie, flow = wildFlow(), places = wildSites(), lms = fresh.marks || [];
    const clear = (px, py) => !fish.some(f => Math.hypot(f.x - px, f.y - py) < 70) && !places.some(s => Math.hypot(s.x - px, s.y - py) < 40) && Math.hypot(WILD.TOWN.x - px, WILD.TOWN.y - py) > 110
      && !lms.some(mk => px > mk.x - 14 && px < mk.x + mk.r * 2 + 14 && py > mk.y - mk.r * 1.6 - 6 && py < mk.y + 20) && !overs.some(o => px + 6 > o.x0 && px - 6 < o.x1 && py + 4 > o.y0 && py - 14 < o.base);
    if (lie) {
      for (const mk of lms) if (mk.name === 'The ferry' && se !== 3 && lie(mk.x + 46, mk.y + 7) > 0 && lie(mk.x + 50, mk.y + 7) > 0) fish.push({ x: mk.x + 36, y: mk.y + 5, d: 1, run: 0, seed: mk.x * 7 + mk.y, pier: true });
      for (let ty = 3; ty < TH - 3; ty++) for (let tx = 18; tx < TW - 3; tx++) {
        const k = L.t[ty * TW + tx]; if ((k !== T_GRASS && k !== T_MEADOW && k !== T_SAND) || h(tx, ty, 2420) > 0.7 || farm(tx, ty) || grove(tx, ty)) continue;
        for (const d of h(tx, ty, 2421) > 0.5 ? [1, -1] : [-1, 1]) {
          const j = ty * TW + tx + d; if (L.t[j] !== T_WATER || L.t[j + d] !== T_WATER || seaAt(tx + d, ty) || seaAt(tx + d * 2, ty)) continue;
          const run = flow.has(j) || flow.has(j + d) ? 1 : 0;
          const py = ty * 10 + 6; let px = tx * 10 + 5, n = 0; while (n < 12 && !(lie(px + d * 3 + 0.5, py + 0.5) > 0)) { px += d; n++; }
          if (n >= 12 || lie(px + 0.5, py + 0.5) > 0 || lie(px + 0.5, py - 2.5) > 0 || !(lie(px + d * 10 + 0.5, py + 1.5) > 0.2 && lie(px + d * 14 + 0.5, py + 1.5) > 0.2) || !clear(px, py)) continue;
          if (se === 3 && !run) continue;      // (still water, in winter: nobody on its bank. Whoever fishes it is out on the ice: see where the ice is laid, below.)
          fish.push({ x: px, y: py, d, run, seed: tx * 211 + ty * 13 }); break;
        }
      }
    }
  }
  // And the cold has the still water. A pond is frozen across, and the pools of the marsh; a lake carries a shelf of
  // ice out from its shore, ragged at the edge, and is open beyond it. The river runs and the sea is salt: neither
  // freezes. The ice is painted into the winter's land itself (it is there whether or not snow is lying), in the same
  // pass, and when snow does lie it lies on the ice too.
  fresh.snowLie = null;
  if (se === 3 && typeof document !== 'undefined') {
    const W = cv.width, H = cv.height, STRIP = 120, whole = cv;
    const iceCv = Object.assign(document.createElement('canvas'), { width: W, height: STRIP }), ix = iceCv.getContext('2d'), runs = wildFlow();
    const IR = [204, 188, 222], IG = [220, 206, 232], IB = [233, 224, 240];      // (grey-blue, not white: it is ice, and the snow that lies on it is another thing)
    // How far out a tile of water is from the land, and how far from water that does not freeze (the sea, and wherever
    // the river runs), each counted in tiles from one to the next; read between the tiles, they give every dot of a
    // lake its distance from the bank, and the shelf of ice is as wide as that says.
    const fromLand = new Float32Array(TW * TH), fromOpen = new Float32Array(TW * TH).fill(9);
    { const wetT = i => L.t[i] === T_WATER || L.t[i] === T_BRIDGE, spread = (D, far) => { for (let pass = 0; pass < far; pass++) { let any = false; for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { const i = ty * TW + tx; if (!wetT(i)) continue; let m = D[i]; if (tx > 0) m = Math.min(m, D[i - 1] + 1); if (tx < TW - 1) m = Math.min(m, D[i + 1] + 1); if (ty > 0) m = Math.min(m, D[i - TW] + 1); if (ty < TH - 1) m = Math.min(m, D[i + TW] + 1); if (m < D[i]) { D[i] = m; any = true; } } if (!any) break; } };
      for (let i = 0; i < TW * TH; i++) { const tx = i % TW, ty = (i - tx) / TW; if (wetT(i)) { fromLand[i] = 9; if (seaAt(tx, ty) || runs.has(i)) fromOpen[i] = 0; } }
      spread(fromLand, 9); spread(fromOpen, 9); }
    const between = (D, X, Y) => { const u = Math.max(0, Math.min(TW - 1.001, X / 10 - 0.5)), v = Math.max(0, Math.min(TH - 1.001, Y / 10 - 0.5)), i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, k = j0 * TW + i0; return (D[k] * (1 - fu) + D[k + 1] * fu) * (1 - fv) + (D[k + TW] * (1 - fu) + D[k + TW + 1] * fu) * fv; };
    const snow = Object.assign(document.createElement('canvas'), { width: W, height: H }), sx = snow.getContext('2d');
    const strip = Object.assign(document.createElement('canvas'), { width: W, height: STRIP + 1 }), st = strip.getContext('2d', { willReadFrequently: true });
    const sA = new Float32Array(W), cA = new Float32Array(W), sB = new Float32Array(W), cB = new Float32Array(W);
    for (let X = 0; X < W; X++) { sA[X] = Math.sin(X * 0.043); cA[X] = Math.cos(X * 0.043); sB[X] = Math.sin(X * 0.019 + 1.3); cB[X] = Math.cos(X * 0.019 + 1.3); }
    const SR = [250, 240, 222], SG = [251, 244, 231], SB = [254, 250, 243];
    // Whoever fishes a lake in winter does it through the ice (fresh.fish, those marked ice: see drawAnglers). He is
    // set down a little way out from the bank, where there is ice under him, under his hole and all round him, and well
    // back from its edge (shelf: how far inside the edge of the ice a dot is, in tiles, as the shelf is reckoned below);
    // no two of them near each other, none by a place, and none where a tree on the bank would stand over him.
    { const shelf = (X, Y) => { X = Math.max(0, Math.min(W - 1, Math.round(X))); Y = Math.max(0, Math.min(H - 1, Math.round(Y))); if (L.t[Math.min(TH - 1, Math.floor(Y / 10)) * TW + Math.min(TW - 1, Math.floor(X / 10))] !== T_WATER) return -1; const open = between(fromOpen, X, Y); if (!(open > 0.8)) return -1;
        return (1.63 + 0.4 * (sA[X] * Math.cos(Y * 0.027) + cA[X] * Math.sin(Y * 0.027)) + 0.25 * (sB[X] * Math.cos(Y * 0.051) - cB[X] * Math.sin(Y * 0.051))) * Math.min(1, (open - 0.8) / 2) - between(fromLand, X, Y); };
      const fish = fresh.fish || (fresh.fish = []), places = wildSites();
      for (let ty = 3; ty < TH - 3; ty++) for (let tx = 18; tx < TW - 3; tx++) {
        const i = ty * TW + tx; if (L.t[i] !== T_WATER || fromLand[i] > 2 || h(tx, ty, 2425) > 0.6) continue;
        const X = tx * 10 + 5, Y = ty * 10 + 5, d = fromLand[i + 1] >= fromLand[i - 1] ? 1 : -1;
        if (![[0, 0], [d * 6, 1], [-d * 4, 0], [d * 3, -5], [d * 3, 5]].every(([ox, oy]) => shelf(X + ox, Y + oy) > 0.2)) continue;
        if (fish.some(f => Math.hypot(f.x - X, f.y - Y) < 130) || places.some(st => Math.hypot(st.x - X, st.y - Y) < 40) || overs.some(o => X + 6 > o.x0 && X - 6 < o.x1 && Y + 4 > o.y0 && Y - 14 < o.base)) continue;
        fish.push({ x: X, y: Y, d, run: 0, ice: true, seed: tx * 211 + ty * 13 });
      } }
    const hashOf = (x, y) => { let v = Math.imul(x, 374761393) + Math.imul(y, 668265263); v = Math.imul(v ^ (v >>> 13), 1274126177); return (v ^ (v >>> 16)) >>> 0; };      // (a grain to it, with no pattern in it)
    // How deep the snow lies on each kind of ground (a road's squares counted as the ground the road runs over), and
    // which tiles have a neighbour it lies otherwise on: there it is read between the tiles, so that it thins from the
    // hillside to the grass, or into a wood, a little at a time and not along the sides of the squares.
    const lieDeep = new Float32Array(TW * TH), lieMix = new Uint8Array(TW * TH);
    for (let i = 0; i < TW * TH; i++) { const k0 = L.t[i], tk = k0 === T_ROAD ? roadUnder(i % TW, (i - i % TW) / TW) : k0; lieDeep[i] = tk === T_SAND ? 0.5 : tk === T_FOREST || tk === T_MARSH ? 0.6 : tk === T_PEAK || tk === T_HILL ? 0.85 : 0.74; }
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { const i = ty * TW + tx; for (let dy = -1; dy <= 1 && !lieMix[i]; dy++) for (let dx = -1; dx <= 1; dx++) if (lieDeep[clT(ty + dy, TH) * TW + clT(tx + dx, TW)] !== lieDeep[i]) { lieMix[i] = 1; break; } }
    for (let y0 = 0; y0 < H; y0 += STRIP) {
      const hh = Math.min(STRIP, H - y0), top = y0 > 0 ? 1 : 0;      // (with the row above it, to know what is over each dot)
      st.clearRect(0, 0, W, STRIP + 1); st.drawImage(whole, 0, y0 - top, W, hh + top, 0, 0, W, hh + top);
      const D = st.getImageData(0, 0, W, hh + top).data, out = sx.createImageData(W, hh), O = out.data, ice = ix.createImageData(W, hh), I = ice.data; let iced = false;
      for (let yy = 0; yy < hh; yy++) {
        const Y = y0 + yy, row = Math.min(TH - 1, Math.floor(Y / 10)) * TW, sa = Math.sin(Y * 0.027), ca = Math.cos(Y * 0.027), sb = Math.sin(Y * 0.051), cb = Math.cos(Y * 0.051);
        for (let X = 0; X < W; X++) {
          const k = ((yy + top) * W + X) * 4, r = D[k], g = D[k + 1], b = D[k + 2];
          const lum = (r * 3 + g * 5 + b * 2) / 10, tX = Math.min(TW - 1, Math.floor(X / 10)), tk0 = L.t[row + tX], pool = tk0 === T_MARSH && g > r + 15 && b > r + 12;
          if (pool || (b > r + 22 && b >= g - 4)) {                                               // water: left as it is, but for the ice
            let f = 0;
            if (pool) { const t = Math.min(1, between(fromLand, X, Y) * 2); f = t <= 0 ? 0.74 : 0.74 + 0.12 * t * t * (3 - 2 * t); }      // (thicker toward a lake it lies against, whose shelf is as thick as that at the bank: the two are one ice, with no line across it at the sides of the squares)
            else if (tk0 !== T_BRIDGE) { const open = between(fromOpen, X, Y);
              if (open > 0.8) { const v = between(fromLand, X, Y), edge = (1.7 + 0.4 * (sA[X] * ca + cA[X] * sa) + 0.25 * (sB[X] * cb - cB[X] * sb) + ((hashOf(X >> 1, Y >> 1) & 7) - 3.5) * 0.02) * Math.min(1, (open - 0.8) / 2); f = v < edge ? Math.min(0.86, (edge - v) / 0.3 + 0.4) : 0; } }
            if (f > 0) { const o = (yy * W + X) * 4, gr = hashOf(X, Y) & 31, sh = gr === 0 ? 2 : gr < 8 ? 1 : 0; fresh.wash[Y * W + X] = 0; I[o] = IR[sh]; I[o + 1] = IG[sh]; I[o + 2] = IB[sh]; I[o + 3] = Math.round(f * 255); iced = true;      // (a darker fleck in it, and here and there a white one where it has cracked)
              const a = f * 0.62 * (0.72 + 0.18 * (sA[X] * ca + cA[X] * sa)); O[o] = SR[0]; O[o + 1] = SG[0]; O[o + 2] = SB[0]; O[o + 3] = Math.round(a * 255); }
            continue; }
          let d;
          // (Green well clear of red, which the winter's ground never is: its turf and the floor of its marsh are a
          // dull green that stood just on the old line, a tile of it over and the next under, and took thin snow in squares.)
          if (g > r + 14 && g > b + 8) { const ka = k - W * 4; d = (yy + top > 0) && !(D[ka + 1] > D[ka] + 14 && D[ka + 1] > D[ka + 2] + 8) ? 0.8 : 0.28; }      // an evergreen: white along the top of each bough
          else if (lum < 62) d = 0.12;                                                            // trunk, bough, doorway, shadow
          else if (firm[Y * W + X] && cliffInk.has((r << 16) | (g << 8) | b)) d = lum > 170 ? 0.42 : 0.14;      // ledges take a dusting, little sticks to a cliff
          else if (r > 130 && r > g * 1.45 && r > b * 1.6) d = 0.92;                              // a tiled roof
          // (A road is thin under snow where the road itself runs, which is not the squares it is reckoned in: the ribbon
          // cuts the corners of those, and at a bend or on a slant most of a square is the grass beside it. That grass is
          // as white as any other (or, in the hills, as the hillside: roadUnder); and the ribbon is as thin where it has
          // strayed onto the square next door.)
          else { const way = tk0 === T_BRIDGE || (roadBand ? roadBand[Y * W + X] > 0 : tk0 === T_ROAD); d = way ? 0.34 : lieMix[row + tX] ? between(lieDeep, X, Y) : lieDeep[row + tX]; if (lum < 96) d *= 0.62; }      // (less on what is dark: ploughland in its furrows, a hedge, a fence, so that the fields keep their lines)
          const patch = 0.72 + 0.18 * (sA[X] * ca + cA[X] * sa) + 0.1 * (sB[X] * cb - cB[X] * sb), grain = (hashOf(X, Y) & 15) / 16;
          const a = d * patch + (grain - 0.5) * 0.16; if (a <= 0.02) continue;
          const o = (yy * W + X) * 4, sh = lum > 150 ? 0 : lum > 105 ? 1 : 2;
          O[o] = SR[sh]; O[o + 1] = SG[sh]; O[o + 2] = SB[sh]; O[o + 3] = a >= 1 ? 255 : Math.round(a * 255);
        }
      }
      sx.putImageData(out, 0, y0);
      if (iced) { ix.clearRect(0, 0, W, STRIP); ix.putImageData(ice, 0, 0); ctx.drawImage(iceCv, 0, 0, W, hh, 0, y0, W, hh); }
      yield;
    }
    fresh.snowLie = snow;
  }
  // What only the painting needed is let go. Whatever stands tall is painted again in every frame by a function made
  // in here (overs), and those keep all that is in here alive with them: the band of the roads is four million numbers
  // and the list of what was set down twenty thousand entries, and neither is looked at again.
  roadBand = null; feats.length = 0;
  fresh.land = cv;
  return fresh;
}
// One more piece of the painting. When the last is done, what was made is handed over.
// (For the season it is: and when the season turns the land is out of date, and is painted again behind what is showing.)
const provLandStale = () => !prov.land || prov.landSe !== sceneSeason();
function provLandStep() {
  if (prov.stepping) throw new Error('the land is asked for by its own painting');      // (what is being painted is left to go on: it is not thrown away and begun again)
  const it = prov.making || (prov.making = provLandSteps({}, sceneSeason()));
  let r;
  prov.stepping = true;
  try { r = it.next(); } catch (e) { prov.making = null; throw e; }      // begun again from nothing, if it is asked for again
  finally { prov.stepping = false; }
  if (r.done) {
    prov.making = null;
    // (The land of the season before is kept a few moments, and the new comes up through it: see drawProvince.)
    if (prov.land && r.value.land !== prov.land && typeof performance !== 'undefined') { prov.landWas = prov.land; prov.landTurn = performance.now(); }
    Object.assign(prov, r.value);
  }
}
function provLand() {
  while (!prov.land) provLandStep();
  return prov.land;
}
// Six to ten thousandths of a second of it whenever the browser is idle, which is once a frame, and every so often even
// when it never is: so the map is ready a few seconds after the page is up, before anyone can walk to the gate.
function provLandAhead() {
  if (!provLandStale() || prov.aheadOn || prov.aheadErr || typeof document === 'undefined') return;
  prov.aheadOn = true;
  const idle = typeof requestIdleCallback === 'function';
  const wait = () => { if (idle) requestIdleCallback(more, { timeout: 400 }); else setTimeout(more, 40); };
  const more = dl => {
    // A new season's land is painted behind the old one, which goes on showing until it is done. Not while the column is
    // on the march, though: some pieces of the painting are long ones, and it would stumble. It waits for a halt.
    if (prov.land && typeof G !== 'undefined' && G && G.field && prov.moving) return wait();
    const until = performance.now() + clamp(dl && dl.timeRemaining ? dl.timeRemaining() : 0, 6, 10);      // six at least: some browsers own to almost no idle time, and the job must still get done
    try { while (provLandStale()) { provLandStep(); if (performance.now() >= until) break; } }      // (it may have been finished at the gate meanwhile)
    catch (e) { console.error(e); prov.aheadOn = false; prov.aheadErr = true; return; }      // not tried again here: provLand will, and will say why, when the map is wanted
    if (!provLandStale()) { prov.aheadOn = false; const soon = () => { try { provChart(FOG_CHART, true); } catch (e) { console.error(e); } }; if (idle) requestIdleCallback(soon, { timeout: 2000 }); else setTimeout(soon, 200); }      // and the chart that lies under the fog, while nobody is waiting for it
    else wait();
  };
  wait();
}

// ---------- whatever moves, painted in one turn ----------
// Beasts, travellers, carts, boats, roaming bands and the column do not paint themselves on the map as each is come
// to. Each draws on a slate (provRec.ctx, which takes the few orders a canvas is given by them, and provRec.R), saying
// first where it stands (provAt). When all have drawn, provRec.paint puts them on the map from the north of the view
// to the south, so that whoever is nearer is in front, whatever kind of thing he is, and whatever stands tall (an
// arch, the aqueduct) is painted again over those behind it; and whoever is behind a house is painted with the outline
// of the house left out of him (layBehind). Before any of them it lays every shadow on the ground,
// pointing away from the sun, short at noon and long when the sun is low. And it goes round
// those that must be picked out at a glance (the column, a roaming band) with a dark line.
//   kind: 'ink' to be gone round with the line; 'flat' to throw no shadow (a boat, a bee); 'sign' for both.
// provAt hands back what it has opened, so that whoever carries a light after dark can say so (lamp).
const PROV_INK = '#1a110b', PROV_SHADE = '#0e0a06', PROV_THIN = 0.45;      // (PROV_THIN: how much of a tree, or of a house, is laid over the column or a band behind it)
const provRec = (() => {
  const X = [], Y = [], W = [], H = [], A = [], C = [], D = [], groups = [], stack = [];      // every rectangle drawn this frame, and whose it is
  let n = 0, gn = 0, cur = null, tx = 0, ty = 0, sc = 1, alpha = 1, dim = 1, style = '#000', clip = null, path = null;
  const open = (x, y, wide, kind) => {
    const g = groups[gn] || (groups[gn] = {});
    g.i = gn++; g.x = x; g.y = y; g.wide = wide || 6; g.ink = kind === 'ink' || kind === 'sign'; g.flat = kind === 'flat' || kind === 'sign'; g.from = g.to = n; g.over = null; g.lamp = 0; g.folk = false; g.afloat = false; g.behind = null; g.cover = null; g.box = null;
    return (cur = g);
  };
  const ctx = {
    get fillStyle() { return style; }, set fillStyle(v) { style = v; },
    get globalAlpha() { return alpha; }, set globalAlpha(v) { alpha = v; },
    fillRect(x, y, w, h) {
      if (!cur) return;
      if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
      x = x * sc + tx; y = y * sc + ty; w *= sc; h *= sc;
      if (clip) { const x1 = Math.min(x + w, clip[2]), y1 = Math.min(y + h, clip[3]); x = Math.max(x, clip[0]); y = Math.max(y, clip[1]); w = x1 - x; h = y1 - y; }
      if (!(w > 0 && h > 0)) return;
      if (sc !== 1) {      // growing small in a gateway: under the wall, and its shadow with it. Made small, it is still set down in whole dots, as everything on the map is, and not smeared across them
        cur.flat = true; const x1 = Math.round(x + w), y1 = Math.round(y + h); x = Math.round(x); y = Math.round(y); w = Math.max(1, x1 - x); h = Math.max(1, y1 - y); }
      X[n] = x; Y[n] = y; W[n] = w; H[n] = h; A[n] = alpha * dim; D[n] = dim; C[n] = style; cur.to = ++n;
    },
    save() { stack.push({ tx, ty, sc, alpha, style, clip }); },
    restore() { const s = stack.pop(); if (s) ({ tx, ty, sc, alpha, style, clip } = s); },
    translate(a, b) { tx += a * sc; ty += b * sc; },
    scale(a) { sc *= a; },
    beginPath() { path = null; },
    rect(x, y, w, h) { path = [x * sc + tx, y * sc + ty, (x + w) * sc + tx, (y + h) * sc + ty]; },
    clip() { if (path) clip = clip ? [Math.max(clip[0], path[0]), Math.max(clip[1], path[1]), Math.min(clip[2], path[2]), Math.min(clip[3], path[3])] : path; },
  };
  const solid = i => A[i] >= D[i] && D[i] > 0 && C[i].charCodeAt(0) === 35;      // paint, and not a stain or a glint (what is fading, D, is paint still)
  // one of them put on the map, or on a slip: the dark line round it first, if it has one, and then all that it drew
  const lay = (c, g) => {
    let al = 1; c.globalAlpha = 1;
    if (g.ink) { c.fillStyle = PROV_INK; for (let i = g.from; i < g.to; i++) if (solid(i)) { c.fillRect(X[i] - 1, Y[i], W[i] + 2, H[i]); c.fillRect(X[i], Y[i] - 1, W[i], H[i] + 2); } }
    for (let i = g.from; i < g.to; i++) { if (A[i] !== al) c.globalAlpha = al = A[i]; c.fillStyle = C[i]; c.fillRect(X[i], Y[i], W[i], H[i]); }
    c.globalAlpha = 1;
  };
  // the box of all that one of them drew, in whole dots (with the line round it, if it has one)
  const boxOf = g => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = g.from; i < g.to; i++) { if (X[i] < x0) x0 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (X[i] + W[i] > x1) x1 = X[i] + W[i]; if (Y[i] + H[i] > y1) y1 = Y[i] + H[i]; }
    const m = g.ink ? 1 : 0; return [Math.floor(x0) - m, Math.floor(y0) - m, Math.ceil(x1) + m, Math.ceil(y1) + m];
  };
  // whether any block of a house comes inside a box: the box of the whole of a place is far wider than its walls
  const touches = (hs, b) => { const at = hs.at; for (let i = 0; i < at.length; i += 4) if (at[i] < b[2] && at[i] + at[i + 2] > b[0] && at[i + 1] < b[3] && at[i + 1] + at[i + 3] > b[1]) return true; return false; };
  // the outline of a house (see houses, in provLandSteps): every dot of it, on a slip its own size, made when it is first wanted
  const maskOf = hs => {
    if (!hs.mask) { const cv = hs.mask = Object.assign(document.createElement('canvas'), { width: hs.x1 - hs.x0, height: hs.y1 - hs.y0 }), c = cv.getContext('2d'); c.fillStyle = '#000'; for (let i = 0; i < hs.at.length; i += 4) c.fillRect(hs.at[i] - hs.x0, hs.at[i + 1] - hs.y0, hs.at[i + 2], hs.at[i + 3]); }
    return hs.mask;
  };
  // A crown can be made of many overlapping dabs. Take its shape once, in the wind
  // it has this frame, so that even a whole wood takes only one share of a man's colour.
  const swayAt = (o, y) => !o.sway ? 0 : y < o.crownEnd ? o.sway : y < o.boughEnd && o.sway > 1 ? 1 : 0;
  const cover = (ax, o, x0, y0) => {
    prov.paintOver({ fillStyle: '#000', fillRect(x, y, w, height) {
      if (!o.sway) { ax.fillRect(x - x0, y - y0, w, height); return; }
      for (let r = y; r < y + height; r++) ax.fillRect(x + swayAt(o, r) - x0, r - y0, w, 1);
    } }, o.cut || o.d);
  };
  // Whoever goes behind a house, a tree or a mountain is painted on a slip his own size.
  // Cut the shapes in front of him out of it. Leave more than half the ink of the column
  // or a roaming band so that neither can be lost.
  const layBehind = (to, g) => {
    const S = PROV.S, [x0, y0, x1, y1] = g.box, w = x1 - x0, h = y1 - y0, pw = Math.ceil(w * S), ph = Math.ceil(h * S);
    const slip = prov.slipCv || (prov.slipCv = document.createElement('canvas')), sx = slip.getContext('2d');
    if (slip.width < pw || slip.height < ph) { slip.width = Math.max(slip.width, pw, 128); slip.height = Math.max(slip.height, ph, 128); }
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalCompositeOperation = 'source-over'; sx.globalAlpha = 1; sx.imageSmoothingEnabled = false; sx.clearRect(0, 0, pw, ph);
    sx.setTransform(S, 0, 0, S, -x0 * S, -y0 * S);
    lay(sx, g);
    sx.globalCompositeOperation = 'destination-out'; sx.globalAlpha = g.ink ? PROV_THIN : 1;
    if (g.cover || g.ink && g.behind.length > 1) {      // (behind several that lie over one another, the pieces of one wall: they are put together first, so that he is thinned once and not once for each)
      const all = prov.slipAll || (prov.slipAll = document.createElement('canvas')), ax = all.getContext('2d');
      if (all.width < w || all.height < h) { all.width = Math.max(all.width, w, 64); all.height = Math.max(all.height, h, 64); }
      ax.clearRect(0, 0, w, h);
      if (g.behind) for (const hs of g.behind) ax.drawImage(maskOf(hs), hs.x0 - x0, hs.y0 - y0);
      if (g.cover) for (const o of g.cover) cover(ax, o, x0, y0);
      sx.drawImage(all, 0, 0, w, h, x0, y0, w, h);
    } else for (const hs of g.behind) sx.drawImage(maskOf(hs), hs.x0, hs.y0);
    sx.globalCompositeOperation = 'source-over'; sx.globalAlpha = 1;
    to.globalAlpha = 1; to.drawImage(slip, 0, 0, pw, ph, x0, y0, w, h);
  };
  return {
    ctx, at: open,
    R: (x, y, w, h, c) => { style = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); },
    begin() { n = gn = 0; cur = null; tx = ty = 0; sc = 1; alpha = dim = 1; clip = path = null; stack.length = 0; },
    // Whoever is about by day is not put out like a lamp when the day ends: he is lost in the dusk by degrees. What is drawn
    // from here on is laid on so much fainter (1: as it is), and throws so much less of a shadow.
    fade(k) { dim = k; },
    here: () => cur,
    // whoever carries a light after dark (lamp: how far it reaches), for it to be lit once they are all painted
    lamps(fn) { for (let i = 0; i < gn; i++) if (groups[i].lamp) fn(groups[i]); },
    // one of several things that go together (the mule of a cart, the man behind it): standing so far from the first
    sub(base, dx, dy, kind) { const g = open(base.x + dx, base.y + dy, 8, kind); g.ink = g.ink || base.ink; return g; },
    // sun: how far a shadow runs across and down for each unit of height (kx, ky), and how dark it lies (a)
    paint(to, camX, camY, sun, T = 0) {
      const list = []; for (let i = 0; i < gn; i++) if (groups[i].to > groups[i].from) list.push(groups[i]);
      // Whatever has a man in it (provMan) is brought to the size men are drawn at out here, about the spot it stands on:
      // the man, what he carries, the horse under him. It is done here, to what was drawn, so that nothing that draws a
      // man has to know of it; and in whole dots, as at a gate.
      if (PROV.FIG !== 1) for (const g of list) {
        if (!g.folk) continue;
        const k = PROV.FIG, gx = Math.round(g.x), gy = Math.round(g.y);
        for (let i = g.from; i < g.to; i++) { const x0 = Math.round(gx + (X[i] - gx) * k), y0 = Math.round(gy + (Y[i] - gy) * k), x1 = Math.round(gx + (X[i] + W[i] - gx) * k), y1 = Math.round(gy + (Y[i] + H[i] - gy) * k); X[i] = x0; Y[i] = y0; W[i] = Math.max(1, x1 - x0); H[i] = Math.max(1, y1 - y0); }
      }
      const order = list.slice();
      if (prov.overs && prov.paintOver) for (const o of provNear(camX, camY)) {
        if (o.x1 < camX - 40 || o.x0 > camX + PROV.VW + 40 || o.base < camY - 40 || o.y0 > camY + PROV.VH + 40) continue;
        for (const g of list) {
          if (g.y >= o.base || g.y <= o.y0 - 2 || g.x + g.wide < o.x0 || g.x - g.wide > o.x1 + 2) continue;
          if (!o.soft) { order.push({ y: o.base, i: 1e9, over: o }); break; }
          if (g.flat) continue;
          const b = g.box || (g.box = boxOf(g));
          if (b[0] < o.x1 + (o.sway || 0) && b[2] > o.x0 && b[3] > o.y0) (g.cover || (g.cover = [])).push(o);
        }
      }
      order.sort((a, b) => a.y - b.y || a.i - b.i);
      // Who is behind a house (prov.houses: see houses, in provLandSteps): whoever stands on the ground north of the line
      // of its foot, with anything of his over its box. The house is not painted again over him, as an arch is: it is left
      // out of him as he is painted (layBehind), so that it stays as the land has it, with its snow and with whatever
      // stands before it. Whoever throws no shadow (a bird, a boat, a mark over a place) is not on the ground, and is
      // behind nothing.
      let housed = null;
      if (prov.houses) for (const hs of prov.houses) {
        if (hs.x1 < camX - 40 || hs.x0 > camX + PROV.VW + 40 || hs.y1 < camY - 40 || hs.y0 > camY + PROV.VH + 40) continue;
        for (const g of list) {
          if (g.flat || !(g.y < hs.base)) continue;
          const b = g.box || (g.box = boxOf(g));
          if (b[0] < hs.x1 && b[2] > hs.x0 && b[1] < hs.y1 && b[3] > hs.y0 && touches(hs, b)) { (g.behind || (g.behind = [])).push(hs); if (!housed) housed = [hs]; else if (!housed.includes(hs)) housed.push(hs); }
        }
      }
      if (sun && sun.a > 0.01) {      // the shadows: all on one sheet, so that where two cross it is no darker, and the sheet laid on the ground
        const pad = 40, lw = PROV.VW + pad * 2, lh = PROV.VH + pad * 2, ox = camX - pad, oy = camY - pad, fat = Math.max(0, Math.ceil(Math.abs(sun.kx)) - 1);
        const sheet = prov.shadeCv || (prov.shadeCv = Object.assign(document.createElement('canvas'), { width: lw, height: lh })), sh = sheet.getContext('2d');
        sh.clearRect(0, 0, lw, lh);
        let faint = 1;
        const shade = g => {      // the shadow of one of them
          const foot = Math.round(g.y);
          for (let i = g.from; i < g.to; i++) {
            if (!solid(i)) continue;
            if (D[i] !== faint) sh.globalAlpha = faint = D[i];
            const x = Math.round(X[i]), w = Math.ceil(W[i]) + fat, bot = Math.min(foot, Math.round(Y[i] + H[i]));
            for (let yy = Math.round(Y[i]); yy < bot; yy++) { const up = foot - yy; sh.fillRect(x + Math.round(up * sun.kx) - ox - (sun.kx < 0 ? fat : 0), foot + Math.round(up * sun.ky) - oy, w, 1); }
          }
        };
        // Whoever is behind a house throws his shadow on ground that the house hides: theirs are laid first, and the
        // houses rubbed out of them.
        if (housed) {
          sh.fillStyle = PROV_SHADE; for (const g of list) if (g.behind) shade(g);
          sh.globalAlpha = faint = 1; sh.globalCompositeOperation = 'destination-out'; for (const hs of housed) sh.drawImage(maskOf(hs), hs.x0 - ox, hs.y0 - oy); sh.globalCompositeOperation = 'source-over';
        }
        // What stands tall throws its shadow by the hour too, as whoever walks does: every tree, the towers, the piers of
        // the aqueduct. Thinner than a man's, since a wood is all shadow at dusk and should not go black.
        // (All of them are laid as one stroke of the brush, which is far quicker than a stroke each; and where the hour puts
        // two bands of a tree on the same line of the ground they are laid as one.)
        if (prov.overs && prov.paintOver) { sh.fillStyle = 'rgba(14,10,6,.6)'; sh.beginPath();
          const tall = Math.max(2, Math.round(3 * sun.ky) + 1), spread = fat + Math.round(2 * Math.abs(sun.kx)), left = sun.kx < 0 ? spread : 0;
          for (const o of provNear(camX, camY)) {
            if (o.wet || o.x1 < ox - 90 || o.x0 > ox + lw + 90 || o.base < oy - 50 || o.y0 > oy + lh) continue;
            const rows = provRows(o), foot = Math.round(o.base);
            for (let q = 0; q < rows.length; q += 3) { const up = rows[q]; sh.rect(rows[q + 1] + swayAt(o, foot - up) + Math.round(up * sun.kx) - ox - left, foot + Math.round((up - 1) * sun.ky) - oy, rows[q + 2] + spread, tall); }
          }
          sh.fill(); }
        sh.fillStyle = PROV_SHADE;
        for (const g of list) if (!g.flat && !g.behind) shade(g);
        sh.globalAlpha = 1;
        to.globalAlpha = sun.a; to.drawImage(sheet, ox, oy); to.globalAlpha = 1;
      }
      // What floats is seen in the water under it: hull, mast and sail the other way up below the waterline, shorter than
      // they stand, pale, and shaken a dot from side to side by the ripple. On a sheet of its own first, like the shadows,
      // so that where the sail lies over the mast it is no stronger.
      if (list.some(g => g.afloat)) {
        const pad = 40, lw = PROV.VW + pad * 2, lh = PROV.VH + pad * 2, ox = camX - pad, oy = camY - pad, SQ = 0.6;
        const sheet = prov.mirrorCv || (prov.mirrorCv = Object.assign(document.createElement('canvas'), { width: lw, height: lh })), mr = sheet.getContext('2d');
        mr.clearRect(0, 0, lw, lh);
        const shake = Math.floor(T * 6);
        for (const g of list) {
          if (!g.afloat) continue;
          const line = Math.round(g.y) + 2;      // her waterline
          for (let i = g.from; i < g.to; i++) {
            if (!solid(i)) continue;
            const yb = Math.round(Y[i]), r0 = Math.max(0, Math.round((line - yb - H[i]) * SQ)), r1 = Math.round((line - yb) * SQ);
            for (let r = r0; r < r1; r++) {
              const wave = Math.sin((line + r) * 1.7 - shake * 0.65), drift = Math.round(wave * (r < 4 ? 1 : 2));
              const a = (r + shake) % 5 === 0 ? 0.24 : 1 - r * 0.035;
              provRipple(mr, X[i] + drift, line + 1 + r, W[i], C[i], a, ox, oy);
            }
          }
        }
        mr.globalAlpha = 1;
        to.globalAlpha = 0.42; to.drawImage(sheet, ox, oy); to.globalAlpha = 1;
      }
      for (const g of order) {
        if (g.over) { to.globalAlpha = 1; prov.paintOver(to, g.over.d); }
        else if (g.behind || g.cover) layBehind(to, g);
        else lay(to, g);
      }
      to.globalAlpha = 1;
    },
  };
})();
const provAt = (x, y, wide, kind) => provRec.at(x, y, wide, kind);
// A man, out in the province. He is the figure of the town (vilPerson), and in the town he is the measure of everything;
// out here he stood twice the height of a house and three times that of a cow. Whatever he is drawn into on the slate
// is marked, and is painted at PROV.FIG of its size (provRec.paint): three-quarters, which sets him beside a mule, a
// cart and a farmhouse door about as he should be.
// The sun on whoever is out in the province: an edge of it down the side of him it is on, and along the top of him at
// noon (provLit: set by drawProvince at each frame from the hour and the cloud, and nothing after dark; the same
// light as on the people of the town, see drawVillage).
let provLit = null;
function provMan(ctx, x, y, o) { const g = provRec.here(); if (g && ctx === provRec.ctx) g.folk = true; vilPerson(ctx, x, y, provLit && !o.light ? Object.assign({ light: provLit }, o) : o); provBreath(ctx, x, y, o); }
// Breath, in the cold: in winter whoever is out in the province breathes a little cloud (vilBreath, in village.js:
// the same that the people of the town breathe).
function provBreath(ctx, x, y, o) { if (prov.landSe === 3 && typeof vilBreath === 'function') vilBreath(ctx, x, y, o); }
// What stands tall on the land is thirteen thousand things, and three loops of every frame asked every one of them
// whether it is in view: where each is painted again over whoever is behind it, where its shadow is laid, and where
// the wind leans the trees. Those near the view are kept as a list of their own (prov.nearAt), in the order they are
// in, and the three loops go over that: each still asks its own question of every one in it. The list takes in the
// widest of the three questions (the shadows reach in from 130 dots either side, 90 north and 40 south) and
// PROV_NEAR dots more each way, and is made again when the view has gone further than that from where it was made,
// or the land is another.
const PROV_NEAR = 32;
function provNear(camX, camY) {
  const k = prov.nearAt, m = PROV_NEAR, all = prov.overs;
  if (k && k.overs === all && k.n === all.length && Math.abs(k.x - camX) <= m && Math.abs(k.y - camY) <= m) return k.list;
  const list = all.filter(o => o.x1 >= camX - 130 - m && o.x0 <= camX + PROV.VW + 130 + m && o.base >= camY - 90 - m && o.y0 <= camY + PROV.VH + 40 + m);
  prov.nearAt = { overs: all, n: all.length, x: camX, y: camY, list };
  return list;
}
// The outline of something that stands tall (a tree, a tower, a pier of the aqueduct: see overs, in provLand), for its
// shadow: how far it reaches to left and right at each height above its foot, three numbers to a height. It is found the
// first time it is wanted, by having the thing painted once on a slate that only takes note of where the paint went.
function provRows(o) {
  if (o.rows) return o.rows;
  const lo = [], hi = [], base = Math.round(o.base);
  const note = { fillStyle: '#000', globalAlpha: 1, fillRect(x, y, w, h) { x = Math.round(x); y = Math.round(y); for (let yy = y; yy < y + h; yy++) { const up = base - yy; if (up < 1 || up > 90) continue; if (lo[up] === undefined || x < lo[up]) lo[up] = x; if (hi[up] === undefined || x + w > hi[up]) hi[up] = x + w; } } };
  try { prov.paintOver(note, o.d); } catch (e) { /* something in it that is not plain paint: it throws no shadow */ }
  const rows = [];      // (taken three heights at a time: a shadow is not looked at so closely, and there are a great many trees)
  for (let up = 1; up < lo.length; up += 3) { let a = 1e9, b = -1e9; for (let q = up; q < up + 3; q++) if (lo[q] !== undefined) { if (lo[q] < a) a = lo[q]; if (hi[q] > b) b = hi[q]; } if (b > a) rows.push(up + 1, a, b - a); }
  return (o.rows = rows);
}
// The wind. It crosses the province from the west in fronts, a gust and then a lull, the fronts bowed a little and
// never quite the same way twice; and this is how hard it blows at a spot, from 0 (still) to 1. On a windy day (gust:
// see yardWeather) the gusts come faster, last longer, and leave less lull between them. Whatever the wind moves asks
// here: the trees, the grass and the corn (drawProvince).
// (How fast the fronts cross is a running sum, provRun, and not the clock multiplied by the gust: that product runs
// away while a wind rises or falls, the more the longer the game has been open, and the whole country thrashed.)
let provRunT = -1, provRun = 0;
function provWind(x, y, T, gust) {
  if (T > provRunT) { if (provRunT >= 0) provRun += Math.min(0.25, T - provRunT) * gust; provRunT = T; } else if (T < provRunT - 1) provRunT = T;
  const s = 0.86 * Math.sin(x * 0.016 + y * 0.006 - T * 0.8 - provRun * 0.9 + 2.2 * Math.sin(y * 0.011 - x * 0.003 + T * 0.05)) + 0.14 * Math.sin(x * 0.047 - y * 0.019 - T * 2.3);
  const lull = 0.6 - gust * 0.7;
  return s > lull ? Math.min(1, (s - lull) / (1 - lull)) : 0;
}
// Rain over the country (the picture is at 0, 0: see drawProvince). It comes down on the wind, which is out of the
// west: every streak leans east, and leans further where a front is passing, so that the rain and the trees under it
// show the same gust. Each drop is seen a little way over where it lands, and where it lands there is a splash on
// the ground or a ring in the water (drawProvince, with the ground): the same drops, by rainDrops (yard.js).
const PROV_RAIN = { w: PROV.VW, h: PROV.VH, gy: 0, bottom: PROV.VH, vx: 95, drop: 160, dur: 0.25, seed: 5 };
function provRain(ctx, camX, camY, T, amt, gust) {
  if (!(amt > 0)) return;
  ctx.fillStyle = `rgba(200,215,235,${(0.5 * amt).toFixed(3)})`;
  rainDrops(T, amt, 170, PROV_RAIN, (x, y, s) => {      // (x, y: the foot of the streak)
    if (s >= 0) return;
    if (provWind(camX + x, camY + y, T, gust) > 0.12) { ctx.fillRect(x - 2, y - 6, 1, 2); ctx.fillRect(x - 1, y - 4, 1, 2); ctx.fillRect(x, y - 2, 1, 2); }
    else { ctx.fillRect(x - 1, y - 6, 1, 4); ctx.fillRect(x, y - 2, 1, 2); }
  });
}
// Mist, of a morning. It lies where the ground is damp (prov.damp: on the water and the marsh, in the meadows, and a
// little way up from any bank), in long low banks that drift and thin and close again; thickest as the column sets
// out, and burnt off before the morning is far on (k: how much of it is left, 0 to 1).
function provMist(ctx, T, camX, camY, k) {
  const damp = prov.damp; if (!damp || !(k > 0.03)) return;
  const TW = WILD.TW, TH = WILD.TH, CW = 8, CH = 4, drift = T * 2.2;
  for (let gy = Math.floor(camY / CH) * CH; gy < camY + PROV.VH; gy += CH) {
    const v = Math.max(0, Math.min(TH - 1.001, (gy + 2) / 10 - 0.5)), j0 = Math.floor(v), fv = v - j0, row = j0 * TW, sy = Math.sin(gy * 0.019 + T * 0.03) * 2.1, cy = Math.cos(gy * 0.043);
    for (let gx = Math.floor(camX / CW) * CW - ((gy / CH) & 1) * (CW / 2); gx < camX + PROV.VW; gx += CW) {      // (each line of it set half a piece along from the one above, as bricks are laid: so that no edge of it stands upright through more than one line)
      const u = Math.max(0, Math.min(TW - 1.001, (gx + 4) / 10 - 0.5)), i0 = Math.floor(u), fu = u - i0, q = row + i0;
      const dm = (damp[q] * (1 - fu) + damp[q + 1] * fu) * (1 - fv) + (damp[q + TW] * (1 - fu) + damp[q + TW + 1] * fu) * fv; if (dm < 8) continue;      // (how damp, read between the tiles, so that a bank has no corners)
      // banks of it, with clear air between: whole where it is thick, and thinning to shreds at its edges
      const f = 0.5 + 0.5 * Math.sin((gx - drift) * 0.021 + sy) * Math.cos((gx - drift) * 0.009) * cy, a = Math.min(0.44, k * (dm / 255) * Math.max(0, f * 1.7 - 0.5) * 0.6); if (a < 0.025) continue;
      if (a < 0.1 && wildHash(gx, gy, 2410) > a * 10) continue;
      ctx.fillStyle = 'rgba(234,238,236,' + (Math.round(a * 40) / 40).toFixed(3) + ')'; ctx.fillRect(gx, gy, CW, CH);
    }
  }
}
// A spire holds still in a light air. A willow or a birch gives first.
// The whole crown moves a dot at a time and the lower boughs follow it.
function provSway(o, T, gust) {
  if (o.kind === 'dead' || o.kind === 'burnt') return 0;
  const g = provWind(o.x0, o.base, T, gust);
  if (g <= 0.12) return 0;
  const bend = o.kind === 'willow' || o.kind === 'birch' || o.kind === 'poplar' ? 1.24 : provEvergreen(o.kind) ? 0.78 : 1;
  const wave = Math.sin(T * 4.6 + o.x0 * 0.73 + o.base * 0.14);
  const lean = (g + 0.12 * wave) * bend;
  return lean > 0.78 && gust > 0.25 ? 2 : lean > 0.35 ? 1 : 0;
}

// A leaf turns as it falls. Count from the crown all the way down to the
// roots, then let the leaf lie a moment. Blossom is lighter and flies farther.
function provLeaves(ctx, T, camX, camY, gust) {
  const sh = prov.shed; if (!sh || !sh.length) return;
  const x1 = camX + PROV.VW + 10, y1 = camY + PROV.VH + 26;
  for (let i = 0; i < sh.length; i += 4) {
    const x = sh[i], y = sh[i + 1];
    if (x < camX - 60 || x > x1 || y < camY - 2 || y > y1 || !wildSeen(x, y)) continue;
    const coat = sh[i + 2], height = sh[i + 3], tones = PROV_TURN[coat], petals = coat === 4;
    const hs = wildHash(x, y, 3056), blow = provWind(x, y, T, gust);
    for (let q = 0; q < (gust > 0.36 ? 2 : 1); q++) {
      const t = T / (4 + 4 * hs) + hs * 7 + q * 0.47, round = Math.floor(t), age = t - round;
      const seed = wildHash(x + round, y + q, 3057);
      if (age > 0.83 || seed > 0.3 + gust * 0.59) continue;
      const p = Math.min(1, age / 0.68), lift = Math.sin(p * Math.PI), turn = p * 16 + seed * 23;
      const reach = (petals ? 1.25 : 1) * (4 + gust * (22 + hs * 12));
      const u = Math.round(x + (hs - 0.5) * 5 + reach * p + lift * (2.6 * Math.sin(turn * 0.56) + 4 * blow));
      const v = Math.round(y - (1 - p) * height - lift * (2 + gust * 4 + 1.5 * Math.cos(turn)));
      if (u < 0 || u >= WILD.W || v < 0 || v >= WILD.H || !wildSeen(u, v)) continue;
      const flat = Math.sin(turn) > 0 || p === 1;
      ctx.globalAlpha = Math.min(1, age * 20, (0.83 - age) * 8);
      ctx.fillStyle = tones[flat ? 2 : 1]; ctx.fillRect(u, v, flat && u + 1 < WILD.W && wildSeen(u + 1, v) ? 2 : 1, 1);
      if (flat && p < 1) { ctx.fillStyle = tones[3]; ctx.fillRect(u, v, 1, 1); }
    }
  }
  ctx.globalAlpha = 1;
}
// Which way a flag or a ribbon lies this moment, 0 or 1, by the wind that is on it: still in a lull, flapping when a
// front comes over, and fast in a gale (see provWind, and the flags of the town).
function provFlap(x, y, T) { const g0 = prov.gustNow || 0, bl = provWind(x, y, T, g0) + g0 * 0.4; return bl < 0.06 ? 0 : Math.sin(T * (bl > 0.6 ? 11 : 5) + x) > 0 ? 1 : 0; }
// ---------- lettering ----------
// The names on the map are cut in letters of its own grain, not set in the type of whatever machine it is read on:
// capitals only, as an inscription is. Two hands: a small one, three dots by five (LETTER.small), for the names of
// places; and a tall one, five by seven (LETTER.tall), spaced wide, for the names of the regions written across the
// country. Each letter is its rows, top to bottom, a 1 where there is ink.
const LETTER = {
  small: { w: 3, h: 5, gap: 1, glyphs: {
    A: '010/101/111/101/101', B: '110/101/110/101/110', C: '011/100/100/100/011', D: '110/101/101/101/110', E: '111/100/110/100/111', F: '111/100/110/100/100', G: '011/100/101/101/011',
    H: '101/101/111/101/101', I: '111/010/010/010/111', J: '001/001/001/101/010', K: '101/101/110/101/101', L: '100/100/100/100/111', M: '10001/11011/10101/10001/10001', N: '1001/1101/1011/1001/1001',
    O: '010/101/101/101/010', P: '110/101/110/100/100', Q: '010/101/101/111/011', R: '110/101/110/101/101', S: '011/100/010/001/110', T: '111/010/010/010/010', U: '101/101/101/101/111',
    V: '101/101/101/101/010', W: '10001/10001/10101/11011/10001', X: '101/101/010/101/101', Y: '101/101/010/010/010', Z: '111/001/010/100/111',
    0: '111/101/101/101/111', 1: '010/110/010/010/111', 2: '110/001/010/100/111', 3: '110/001/010/001/110', 4: '101/101/111/001/001', 5: '111/100/110/001/110', 6: '011/100/111/101/111', 7: '111/001/010/010/010', 8: '111/101/111/101/111', 9: '111/101/111/001/110',
    '-': '000/000/111/000/000', '.': '000/000/000/000/010', ',': '000/000/000/010/100', "'": '010/010/000/000/000', ':': '000/010/000/010/000', '!': '010/010/010/000/010', '?': '110/001/010/000/010', '/': '001/001/010/100/100', '+': '000/010/111/010/000',
    ';': '000/010/000/010/100', '(': '001/010/010/010/001', ')': '100/010/010/010/100', '"': '101/101/000/000/000', '&': '010/101/010/101/011', '%': '101/001/010/100/101', '=': '000/111/000/111/000', '\u2019': '010/010/000/000/000', '\u25cf': '000/111/111/111/000', '\u25cb': '000/111/101/111/000' } },      // (the last two: a level reached, and one not yet: the pips on a sign in the yard)
  tall: { w: 5, h: 7, gap: 3, glyphs: {
    A: '01110/10001/10001/11111/10001/10001/10001', B: '11110/10001/10001/11110/10001/10001/11110', C: '01110/10001/10000/10000/10000/10001/01110', D: '11110/10001/10001/10001/10001/10001/11110',
    E: '11111/10000/10000/11110/10000/10000/11111', F: '11111/10000/10000/11110/10000/10000/10000', G: '01110/10001/10000/10111/10001/10001/01111', H: '10001/10001/10001/11111/10001/10001/10001',
    I: '01110/00100/00100/00100/00100/00100/01110', J: '00111/00010/00010/00010/00010/10010/01100', K: '10001/10010/10100/11000/10100/10010/10001', L: '10000/10000/10000/10000/10000/10000/11111',
    M: '10001/11011/10101/10101/10001/10001/10001', N: '10001/11001/10101/10011/10001/10001/10001', O: '01110/10001/10001/10001/10001/10001/01110', P: '11110/10001/10001/11110/10000/10000/10000',
    Q: '01110/10001/10001/10001/10101/10010/01101', R: '11110/10001/10001/11110/10100/10010/10001', S: '01111/10000/10000/01110/00001/00001/11110', T: '11111/00100/00100/00100/00100/00100/00100',
    U: '10001/10001/10001/10001/10001/10001/01110', V: '10001/10001/10001/10001/10001/01010/00100', W: '10001/10001/10001/10101/10101/11011/10001', X: '10001/10001/01010/00100/01010/10001/10001',
    Y: '10001/10001/01010/00100/00100/00100/00100', Z: '11111/00001/00010/00100/01000/10000/11111', '-': '00000/00000/00000/11111/00000/00000/00000', "'": '00100/00100/00000/00000/00000/00000/00000' } } };
// How wide a line of it comes out, in the units it is drawn in.
// (o, where it is given: k, how many units across each dot of a letter is; track, how much further apart the letters
// are set than the hand sets them; fat, how much wider every stroke is laid than one dot.)
// (A letter is as wide as its rows are long: in the small hand an M and a W want five dots and an N four, or the
// three of them cannot be told apart, and the rest have three. letterOf: a letter's runs of ink, kept once worked out,
// with its width set after them.)
function letterOf(L, ch) {
  const kept = L.runs || (L.runs = {}); let r = kept[ch];
  if (!r) { r = kept[ch] = []; const g = L.glyphs[ch], rows = g ? g.split('/') : []; rows.forEach((row, ry) => { for (let cx = 0; cx < row.length; cx++) if (row[cx] === '1') { let e = cx; while (e + 1 < row.length && row[e + 1] === '1') e++; r.push(cx, ry, e - cx + 1); cx = e; } }); r.wide = g ? rows[0].length : L.w; }
  return r;
}
function provTextW(text, hand, o) { const L = LETTER[hand || 'small'], s = String(text).toUpperCase(), k = (o && o.k) || 1, sp = L.gap + ((o && o.track) || 0); let w = 0; for (let i = 0; i < s.length; i++) w += letterOf(L, s[i]).wide + sp; return Math.max(0, w - sp) * k + ((o && o.fat) || 0); }
// And the line itself, its top left corner at x, y, in one colour (each letter laid down as runs of ink, row by row).
// (Where the canvas may have it (sceneKeeps, in yard.js) and the colour is a solid one, a line is written once on a slip
// of its own and the slip laid down whole after that: the same dots, in one block and not one for each run of ink. The
// names over the yard and the map are the same few lines frame after frame, and were a sixth of all their blocks.)
const provTextKept = new Map();
function provText(ctx, text, x, y, col, hand, o) {
  const L = LETTER[hand || 'small'], s = String(text).toUpperCase(), k = (o && o.k) || 1, fat = (o && o.fat) || 0, sp = L.gap + ((o && o.track) || 0); ctx.fillStyle = col;
  if (typeof shadeWord === 'function') shadeWord(ctx, Math.round(x), Math.round(y), provTextW(text, hand, o) + fat, L.h * k);      // (so that a pass that smooths the picture leaves the letters be: yard.js)
  const S = typeof sceneKeeps === 'function' && typeof col === 'string' && /^#[0-9a-f]{6}$/i.test(col) ? sceneKeeps(ctx) : 0;
  if (S) {
    const key = s + '|' + (hand || 'small') + '|' + k + '|' + fat + '|' + sp + '|' + col + '|' + S;
    let slip = provTextKept.get(key);
    if (!slip) {
      const w = provTextW(text, hand, o), h = L.h * k;
      if (provTextKept.size > 600) provTextKept.clear();      // (lines that are written no more: let go now and then)
      slip = w > 0 && h > 0 ? sceneKeep(w, h, S)[0] : null;
      if (slip) { const c = slip.getContext('2d'); c.fillStyle = col; provInk(c, L, s, 0, 0, k, fat, sp); }
      provTextKept.set(key, slip);
    }
    if (slip) sceneLay(ctx, slip, Math.round(x), Math.round(y), S);
    return;
  }
  provInk(ctx, L, s, Math.round(x), Math.round(y), k, fat, sp);
}
// The runs of ink of a line, in the hand L, from px, py, in whatever colour ctx has.
function provInk(ctx, L, s, px, py, k, fat, sp) {
  for (let i = 0; i < s.length; i++) {
    const r = letterOf(L, s[i]);
    for (let q = 0; q < r.length; q += 3) ctx.fillRect(px + r[q] * k, py + r[q + 1] * k, r[q + 2] * k + fat, k);
    px += (r.wide + sp) * k;
  }
}
// A sentence broken into lines of no more than so many letters, at its spaces (a card is no wider than it need be).
function provWrap(text, max) {
  const out = []; let line = '';
  for (const word of String(text).split(' ')) { if (line && line.length + 1 + word.length > max) { out.push(line); line = word; } else line = line ? line + ' ' + word : word; }
  if (line || !out.length) out.push(line);
  return out;
}
const SEASON_TURN = 5000;      // how long the land of one season takes to give way to the next, in thousandths of a second

// Lay a line only where the painted water shows. A ripple may pass under
// a span, but it cannot cross a pier, a shelf of ice or the edge of the survey.
// A reflection on the boat sheet has its own origin.
function provRipple(ctx, x, y, w, colour, alpha, ox = 0, oy = 0) {
  const a = Math.round(alpha * 16) / 16;
  y = Math.round(y); if (a <= 0 || y < 0 || y >= WILD.H || !prov.wash) return;
  x = Math.round(x);
  const end = Math.min(WILD.W, x + Math.round(w)), row = y * WILD.W;
  let start = -1;
  for (let u = Math.max(0, x); u <= end; u++) {
    if (u < end && prov.wash[row + u] && wildSeen(u, y)) {
      if (start < 0) start = u;
    } else if (start >= 0) {
      ctx.globalAlpha = a; ctx.fillStyle = colour; ctx.fillRect(start - ox, y - oy, u - start, 1);
      start = -1;
    }
  }
}

// Both arms of the wake follow the course already sailed. On a bend the
// stern is still drawing a line from the last reach of water.
function provWake(ctx, T, along, half) {
  const here = along(0), tail = along(-2), sideways = Math.abs(here.x - tail.x) / 2;
  // The waterline is broadside. When she sails north the wake starts close in.
  const stern = 2 + (half - 2) * sideways * sideways * sideways, n = half > 9 ? 10 : 6;
  for (let i = 0; i < n; i++) {
    const p = (i + (T * 2.4) % 1) / n, back = stern + p * n * 2.2;
    const a = along(-back), b = along(-back - 2), dx = a.x - b.x, dy = a.y - b.y;
    const spread = 0.52 + p * n * 0.26, fade = (1 - p) * 0.85;
    for (const d of [-1, 1]) {
      const x = a.x + d * dy * spread, y = a.y + 2 - d * dx * spread;
      provRipple(ctx, x - 1, y + 1, 3, '#113858', fade * 0.58);
      provRipple(ctx, x - 1, y, p < 0.65 ? 3 : 2, d < 0 ? '#d1ffff' : '#fffce1', fade);
    }
  }
  ctx.globalAlpha = 1;
}

// The curl comes up behind a darker face and thins into a lace of foam.
// The beach is followed dot for dot, with the outer line broken in the gaps.
function provSurf(ctx, T, camX, camY, wind) {
  for (const point of prov.surf) {
    const { x, y } = point;
    if (x < camX - 22 || y < camY - 22 || x > camX + PROV.VW + 22 || y > camY + PROV.VH + 22) continue;
    const { nx, ny, seed } = point, p = (T * 0.24 + point.phase) % 1;
    const run = (1 - p) * (10 + 3 * wind), breaking = Math.sin(p * Math.PI);
    const u = x + nx * run, v = y + ny * run, w = Math.abs(ny) > 0.55 ? 2 : 1;
    if (seed < 0.6) provRipple(ctx, u + nx * 2, v + ny * 2, w + 1, '#136c86', 0.32 * breaking);
    provRipple(ctx, u, v, w, '#f4fff3', breaking * (0.65 + 0.35 * seed));
    if (seed < 0.72) provRipple(ctx, u - nx, v - ny, w, '#b1ffed', 0.6 * breaking);
    if (seed > 0.32) provRipple(ctx, x, y, w, '#fff8dd', 0.8 - 0.55 * breaking);
    if (seed < 0.52 + wind * 0.24) provRipple(ctx, u + nx * 9, v + ny * 9, w, '#99edea', 0.48 * breaking);
  }
  ctx.globalAlpha = 1;
}

// The streaks run along the current, including where a reach lies on a slant.
// Give them a longer tail in the narrows and a flash of sky at the head.
function provCurrent(ctx, T, tx, ty, dir, narrow) {
  const [ux, uy] = dir, speed = narrow ? 0.85 : 0.6;
  for (let q = 0; q < 4; q++) {
    const seed = wildHash(ty, tx, 1760 + q), p = (T * speed * (0.8 + seed * 0.4) + wildHash(tx, ty, 1750 + q)) % 1;
    const along = (p - 0.5) * 11, across = (seed - 0.5) * 8;
    const x = tx * 10 + 5 + along * ux - across * uy, y = ty * 10 + 5 + along * uy + across * ux;
    const a = Math.sin(p * Math.PI);
    if (q === 3) {
      const flash = 1 - Math.abs(p - 0.5) * 6;
      if (flash <= 0) continue;
      provRipple(ctx, x - 2, y, 5, '#fff4ae', flash);
      provRipple(ctx, x, y - 1, 1, '#ffffef', flash);
      provRipple(ctx, x, y + 1, 1, '#ffffef', flash);
    } else {
      const n = narrow ? 5 : 4;
      for (let j = 0; j < n; j++) {
        provRipple(ctx, x - j * ux, y - j * uy, 1, q === 2 ? '#104769' : j ? '#b1e9ed' : '#fcfff5', a * (q === 2 ? 0.48 : 0.79) * (1 - j / n));
      }
    }
  }
  ctx.globalAlpha = 1;
}

// At a pool the ripples spread out from the rushes, a pair of broken rings.
function provPools(ctx, T, camX, camY) {
  const beds = prov.rushes;
  for (let i = 0; i < beds.length; i += 2) {
    const x = beds[i], y = beds[i + 1];
    if (x < camX - 8 || y < camY - 8 || x > camX + PROV.VW + 8 || y > camY + PROV.VH + 8) continue;
    const p = (T * 0.23 + wildHash(x, y, 2980)) % 1;
    if (p > 0.6) continue;
    const r = 2 + Math.floor(p * 9), a = 0.54 * Math.sin(p * 5.2);
    for (const d of [-1, 1]) {
      provRipple(ctx, x + d * r, y + 1, 2, '#a4ded0', a);
      provRipple(ctx, x - 1, y + 1 + d * Math.ceil(r * 0.4), 4, '#8ed5bf', a * 0.8);
    }
  }
  ctx.globalAlpha = 1;
}

// The sun's road on the water, and the moon's. Open water throws the light back at whoever looks across it toward the
// light: a road of sparks from where he stands to under the sun, which goes with him as he walks. Faint and white at
// noon, when the sun is overhead, long and the colour of the sun when it is low, silver under the moon.
// East is the light's bearing from -1 in the north-west to 1 in the north-east. k is how bright it is.
function provGlitter(ctx, T, camX, camY, F, east, col, k) {
  if (!(k > 0.04)) return;
  const wet = prov.wetLieM, HALF = 56;
  for (let y = camY - (camY & 1); y < camY + PROV.VH; y += 2) {
    const up = F.y - y, mid = F.x + up * 2 * east; if (mid < camX - HALF || mid > camX + PROV.VW + HALF) continue;
    const fade = up >= 0 ? 1 : 1 + up / 18; if (fade <= 0) continue;      // (to his feet, and a step past them, and then no more)
    for (let q = 0; q < 9; q++) {
      const u = T * 2.4 + q * 0.37 + (y % 7) * 0.13, slot = Math.floor(u), p = u - slot, off = wildHash(y, q + slot * 7, 2350) * 2 - 1;
      const x = Math.round(mid + off * Math.abs(off) * HALF);
      if (x < camX || x >= camX + PROV.VW || wildTile(x, y) !== T_WATER || !wildSeen(x, y) || (wet && !(wet(x + 0.5, y + 0.5) > 0.2))) continue;
      const a = Math.min(1, Math.sin(p * Math.PI) * 1.25) * k * fade * (1 - Math.abs(off) * 0.4), w = off * off < 0.03 ? 5 : off * off < 0.2 ? 3 : 2;      // (longest and brightest down the middle of the road)
      provRipple(ctx, x, y, w, col, a);
      if (a > 0.5) provRipple(ctx, x + 1, y, w - 2 || 1, '#ffffff', a);
    }
  }
  ctx.globalAlpha = 1;
}
// All the shadows turn together, pointing away from the sun on the dial. How far the sun
// is from noon also gives the direction of the glitter on open water and the shafts of light.
function provSun(sky, wx) {
  const lean = sky.sun ? (295 - sky.sun[0]) / 255 : 0, low = 1 - Math.cos(lean * Math.PI / 2);
  const day = sky.sun ? sky.up * clamp(1 - provGloom(sky) * 3, 0, 1) : 0;
  return { lean, kx: 1.12 * lean, ky: 0.16 + low * 0.38, a: 0.36 * (1 - (wx.over || 0) * 0.6) * day };
}

// ---------- the dark, and what lifts it ----------
// After dusk, and through the short night when camp is made, the dark is laid over the country as a sheet (provNight),
// and lifted in a round about every light: a lamp in a window, a hearth, a watch fire, the brand the lanista carries,
// the lantern of a man still on the road. Whoever lights anything says so with provGlow, which lays its warmth on the
// ground and remembers where it is (prov.lit: x, y and how far it reaches, three numbers to a light) for the sheet.
// A light is round, in steps, wider than it is tall as it lies on the ground.
function provDisc(ctx, x, y, rx, ry) {
  for (let dy = -ry; dy <= ry; dy++) { const hw = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry + 0.5))); if (hw > 0) ctx.fillRect(x - hw, y + dy, hw * 2, 1); }
}
function provGlow(ctx, x, y, r, rgb, a) {
  if (prov.lit) prov.lit.push(x, y, r);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(${rgb},${a})`;
  for (let q = 0; q < 3; q++) { const rr = r - q * (r / 3.5); provDisc(ctx, Math.round(x), Math.round(y), Math.round(rr), Math.round(rr * 0.7)); }
  ctx.globalCompositeOperation = 'source-over';
}
// How dark the sheet lies at this hour, 0 to 1: a little at dawn, deepening through dusk, and nearly whole in the night.
function provGloom(sky) { return Math.max(sky.night * 1.7, campNight() * 0.86); }
function provNight(ctx, camX, camY, a, T) {
  if (a < 0.02) return;
  const W = PROV.VW, H = PROV.VH, veil = prov.veil || (prov.veil = Object.assign(document.createElement('canvas'), { width: W, height: H })), v = veil.getContext('2d'), L = prov.lit || [];
  v.globalCompositeOperation = 'source-over'; v.globalAlpha = 1; v.fillStyle = '#080a1e'; v.fillRect(0, 0, W, H);
  v.globalCompositeOperation = 'destination-out'; v.fillStyle = '#000';
  for (let i = 0; i < L.length; i += 3) {
    const x = Math.round(L[i] - camX), y = Math.round(L[i + 1] - camY), r = L[i + 2] * 1.5 + 6 + (Math.sin(T * 9 + L[i] * 0.7) > 0.3 ? 1 : 0);      // it reaches further than its warmth does, and wavers
    if (x < -r || y < -r || x > W + r || y > H + r) continue;
    for (let q = 0; q < 4; q++) { const rr = Math.round(r * (1 - q * 0.22)); v.globalAlpha = 0.3 + q * 0.1; provDisc(v, x, y, rr, Math.round(rr * 0.75)); }
  }
  v.globalAlpha = 1; v.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = a; ctx.drawImage(veil, camX, camY); ctx.globalAlpha = 1;
}

// The colour of water, as the land is painted: the blues of the sea, of a lake and of the river, the foam on them, and
// the pools of the marsh; and in the marsh itself (marsh) the green that a pool goes where weed lies on it. Not the grey
// of a rock, the sand of a bar, a reed, the pad of a lily or a plank.
function provWet(r, g, b, marsh) {
  return (b > r + 12 && b >= g - 14) || (marsh && g > r + 15 && b > r + 12);
}
// The water in view, for the graphics card, which moves it (shade.js, shadeWash): that piece of the sheet the land keeps
// of its water (prov.wash: see the end of provLandSteps), a dot of it to a dot of the picture. Not under the fog: what
// lies there is ink on a chart, and holds still. (prov.washed: it has been handed over for this frame. See provDry.)
function provWash(ctx, camX, camY) {
  const sheet = prov.wash; if (!sheet || !shadeBends(ctx)) return;
  const VW = PROV.VW, VH = PROV.VH, W = WILD.W, Fg = WILD.FOG, out = prov.washNow || (prov.washNow = new Uint8Array(VW * VH));
  for (let y = 0; y < VH; y++) { const i = (camY + y) * W + camX; out.set(sheet.subarray(i, i + VW), y * VW); }
  // (Under the fog nothing is handed over. The squares of fog in one row that lie side by side are taken out as one,
  // and where they run from one side of the view to the other, the whole band of it at once.)
  const fx1 = Math.floor((camX + VW - 1) / Fg);
  for (let fy = Math.floor(camY / Fg); fy <= Math.floor((camY + VH - 1) / Fg); fy++) {
    const y0 = Math.max(0, fy * Fg - camY), y1 = Math.min(VH, (fy + 1) * Fg - camY);
    for (let fx = Math.floor(camX / Fg); fx <= fx1; fx++) {
      if (fogAt(fx, fy)) continue;
      let e = fx; while (e < fx1 && !fogAt(e + 1, fy)) e++;
      const x0 = Math.max(0, fx * Fg - camX), x1 = Math.min(VW, (e + 1) * Fg - camX);
      if (x0 === 0 && x1 === VW) out.fill(0, y0 * VW, y1 * VW); else for (let y = y0; y < y1; y++) out.fill(0, y * VW + x0, y * VW + x1);
      fx = e;
    }
  }
  shadeWash(ctx, out, VW, VH, camX, camY); prov.washed = true;
}
// What is written on the glass is not water, though water may lie under it: the plate of a name, the dial, a line
// along the foot. Its place in the picture (x, y, w wide and h high, in the painter's own measure as it stands) is
// taken out of the water handed over for this frame, so that the plate holds as still as the letters on it (which are
// kept by shadeWord). A plate is one dark colour, and laid half clear over the sea it is near enough the sea's that the
// card would otherwise take it for more water.
function provDry(ctx, x, y, w, h) {
  if (!prov.washed) return;
  const m = ctx.getTransform(), S = PROV.S, VW = PROV.VW, VH = PROV.VH, out = prov.washNow;
  const x0 = Math.max(0, Math.floor((m.a * x + m.e) / S)), x1 = Math.min(VW, Math.ceil((m.a * (x + w) + m.e) / S)), y1 = Math.min(VH, Math.ceil((m.d * (y + h) + m.f) / S));
  if (x1 > x0) for (let yy = Math.max(0, Math.floor((m.d * y + m.f) / S)); yy < y1; yy++) out.fill(0, yy * VW + x0, yy * VW + x1);
}

// ---------- what the column does to those it passes ----------
// A flock opens to let the column through, and closes again behind it: each beast stands off from it, the further the
// nearer the column is, and runs while the column is moving. (Deer do more than that: see drawHerds.) Where a beast
// stands is still worked out and not remembered: this is how far the column, where it is now, has put it from there.
const HERD_ROOM = { sheep: 30, goats: 30, geese: 26, pigs: 22, cattle: 16, horses: 38, cranes: 34 };
function herdShy(kind, x, y) {
  const F = G.field, room = HERD_ROOM[kind]; if (!F || !room) return null;
  const dx = x - F.x, dy = y - F.y, d = Math.hypot(dx, dy); if (d >= room) return null;
  const k = (room - d) / room, u = d || 1;
  return { x: dx / u * k * room * 0.6, y: dy / u * k * room * 0.45, right: dx >= 0, run: !!prov.moving };
}
// Whoever is on a road draws to the side of it as the column comes by, and back when it has gone: C is where the road
// has him (shuttleAt, millCartAt), and is given back moved over. Not where there is no side to draw to (a bridge).
const WAY_ROOM = 30;
function giveWay(C) {
  const F = G.field; if (!F || !C || !C.along) return C;
  const d = Math.hypot(C.x - F.x, C.y - F.y); if (d >= WAY_ROOM) return C;
  const a = C.along(-6), b = C.along(6), hx = b.x - a.x, hy = b.y - a.y, n = Math.hypot(hx, hy) || 1, px = -hy / n, py = hx / n;
  const side = (C.x - F.x) * px + (C.y - F.y) * py >= 0 ? 1 : -1, k = Math.min(1, (WAY_ROOM - d) / (WAY_ROOM * 0.5));
  const nx = Math.round(C.x + px * side * 7 * k), ny = Math.round(C.y + py * side * 5 * k);
  if (!wildWalk(nx, ny)) return C;
  C.x = nx; C.y = ny; return C;
}
// Follow the bend behind the column's cart. Beyond the last mark still
// kept for it, carry on in the direction of the last few steps.
function provCartBack(tr, ci, back) {
  for (let j = Math.min(ci, tr.length - 2); j < tr.length - 1; j++) {
    const a = tr[j], b = tr[j + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 0.01) continue;
    if (j < ci) back += d;
    if (back <= d || j === tr.length - 2) return { x: a.x + dx * back / d, y: a.y + dy * back / d };
    back -= d;
  }
  return tr[ci];
}

// The foot throws up a few grains. The dust opens out as it rises,
// warm underneath and lit on top, and drifts a little to the east.
function provDust(R, along, tail, T, quick) {
  const p0 = along(-tail);
  provAt(p0.x, p0.y - 0.5, 6, 'flat');
  for (let i = 0; i < 5; i++) {
    const q = (T * 0.84 * quick + i / 5) % 1, p = along(-tail - q * 14 * quick);
    if (wildTile(p.x, p.y) !== T_ROAD || !wildSeen(p.x, p.y) || inTownWalls(p.x, p.y)) continue;
    const x = Math.round(p.x + Math.sin(q * 5 + i * 2) * 2 + q * q * 4), y = Math.round(p.y - q * (i % 2 ? 7 : 10));
    const w = 1 + Math.round(q * 3), a = Math.round(16 * (1 - q)) / 16;
    if (!a || !wildSeen(x - w, y - 2) || !wildSeen(x + w, y - 2) || !wildSeen(x - w, y + 1) || !wildSeen(x + w, y + 1)) continue;
    R(x - w, y, 2 * w, 1, 'rgba(235,190,114,' + a * 0.65 + ')');
    R(x - w, y - 1, w + 1, 1, 'rgba(255,245,213,' + a * 0.88 + ')');
    if (q > 0.22) R(x, y - 2, w, 1, 'rgba(255,233,193,' + a * 0.5 + ')');
    if (q < 0.45) R(x + w, y + 1, 1, 1, 'rgba(140,88,42,' + a * 0.8 + ')');
  }
}
// Birds put up by the column as it goes: out of a wood, a covey out of the long grass, duck off the marsh. They are
// remembered (prov.flush) for the few seconds they are in sight: where they rose, when, and which way they went.
function provFlush(x, y) {
  const list = prov.flush || (prov.flush = []); if (list.length > 5) return;
  for (let tries = 0; tries < 6; tries++) {
    const fx = x + (Math.random() - 0.5) * 56, fy = y + (Math.random() - 0.5) * 40, k = wildTile(fx, fy);
    const kind = k === T_FOREST ? 'wood' : k === T_MEADOW ? 'covey' : k === T_MARSH ? 'duck' : null; if (!kind) continue;
    list.push({ x: fx, y: fy, t: performance.now() / 1000, kind, n: kind === 'wood' ? 4 + Math.floor(Math.random() * 4) : kind === 'covey' ? 3 + Math.floor(Math.random() * 3) : 2, seed: Math.floor(Math.random() * 1000), away: fx >= x ? 1 : -1 });
    return;
  }
}

// ---------- at the water ----------
// Somebody fishing from the bank, here and there along a lake or the river, and one at the end of the ferry's jetty
// (prov.fish: where, set down as the land is painted). He stands with his rod out over the water and his creel by
// him; the float lies and nods, and on the river goes down with the stream until it is cast again. At the end of
// each cast it goes under, the rod comes up, and there is a fish on the line or there is not. Not every bank is
// fished on a given day, and nobody is out after dark or in the rain. In winter the lakes are fished through the ice.
function drawAnglers(ctx, T, R, inView) {
  const fish = prov.fish; if (!fish || !fish.length || (prov.darkNow || 0) > 0.3 || prov.rainy) return;
  const day = Math.floor((typeof G !== 'undefined' && G.day) || 0), wood = '#6b4f2c', gut = 'rgba(240,240,228,.62)', summer = typeof sceneSeason === 'function' && sceneSeason() === 1;
  for (let j = 0; j < fish.length; j++) {
    const A = fish[j], hv = q => wildHash(A.seed, q + day * 7, 1950);
    if (hv(1) > (A.pier ? 0.75 : 0.6) || !inView(A.x, A.y, 30) || !wildSeen(A.x, A.y)) continue;
    if (A.ice) {      // in winter, on a lake: out on the ice with a hole cut in it, a short stick and a line down the hole; hooded against the cold, and what he has caught lying by him
      if (prov.landSe !== 3) continue;
      const x = A.x, y = A.y, d = A.d, hx = x + d * 6, u = T / (15 + hv(2) * 12) + hv(3) * 9, cast = Math.floor(u), f = u - cast, luck = wildHash(A.seed, cast, 1951), up = f > 0.88, jig = !up && Math.sin(T * 2.6 + A.seed) > 0.5 ? 1 : 0;
      const wool = ['#6a5a4a', '#5a5046', '#7a6a52', '#4f5a5a'][Math.floor(hv(4) * 4)];
      provAt(x, y + 1, 7);
      R(hx - 3, y - 1, 7, 4, '#f4f8fb'); R(hx - 4, y, 1, 2, '#f4f8fb'); R(hx + 4, y, 1, 2, '#f4f8fb'); R(hx - 2, y, 5, 2, '#27425c'); R(hx - 1, y, 2, 1, '#4f7396'); R(hx - 3, y + 3, 7, 1, '#b9cbdb');      // the hole, and the ice chipped out of it heaped round
      for (let q = 0, n = hv(6) > 0.65 ? 2 : hv(6) > 0.3 ? 1 : 0; q < n; q++) { const fx = x - d * (7 + q * 4); R(fx, y + q, 3, 1, '#6f8496'); R(fx + 1, y + q, 1, 1, '#b9c6d2'); R(fx + (d > 0 ? -1 : 3), y + q, 1, 1, '#46586a'); }      // his catch, on the ice behind him (dark, to be seen on it)
      provMan(ctx, x, y + 1, { face: d > 0 ? 'right' : 'left', t: T, walk: 0, moving: false, tunic: wool, hair: hv(5) > 0.5 ? '#8a8a8a' : '#3a2a1c', hood: shade(wool, 0.68) });
      R(x + d * 3, y - 8 - jig, 1, 1, wood); R(x + d * 4, y - 9 - jig, 1, 1, wood); R(x + d * 5, y - 10 - jig, 1, 1, wood);      // the stick
      const cord = 'rgba(58,66,78,.7)';      // (a dark line: a pale one would not show against the ice)
      if (up) { for (let q = 0; q < 5; q++) R(hx, y - 10 + q, 1, 1, cord); if (luck > 0.4) { const wag = Math.sin(T * 18) > 0 ? 1 : 0; R(hx - (d > 0 ? 0 : 1), y - 5, 2, 3, '#6f8496'); R(hx - (d > 0 ? 0 : 1), y - 5, 1, 3, '#b9c6d2'); R(hx - 1 + wag, y - 2, 2, 1, '#46586a'); } }      // drawn up, and what is on it
      else for (let q = 0; q < 10 + jig; q++) R(hx, y - 10 - jig + q, 1, 1, cord);
      continue;
    }
    const x = A.x, y = A.y, d = A.d, u = T / (13 + hv(2) * 12) + hv(3) * 9, cast = Math.floor(u), f = u - cast, luck = wildHash(A.seed, cast, 1951), bite = f > 0.86, up = f > 0.9;
    const tunic = ['#8a6a4a', '#5a6a7a', '#7a6a4a', '#6a7a4a', '#9a8a6a'][Math.floor(hv(4) * 5)], hair = hv(5) > 0.6 ? '#8a8a8a' : hv(5) > 0.3 ? '#3a2a1c' : '#6a4a2a';
    provAt(x, y, 6);
    R(x - d * 6 - 1, y - 2, 4, 3, '#c9a763'); R(x - d * 6 - 1, y - 2, 4, 1, '#a8853f');                                   // his creel
    provMan(ctx, x, y, { face: d > 0 ? 'right' : 'left', t: T, walk: 0, moving: false, tunic, hair });
    if (summer) { R(x - 3, y - 18, 7, 1, '#d9c070'); R(x - 2, y - 19, 5, 1, '#e6d088'); }
    if (up) {      // the rod brought up, the line in to his hand, and what is on it
      for (let q = 0; q < 13; q++) R(x + d * (2 + (q >> 2)), y - 8 - q, 1, 1, wood);
      for (let q = 0; q < 7; q++) R(x + d * 6, y - 20 + q, 1, 1, gut);
      if (luck > 0.45) { const wag = Math.sin(T * 18) > 0 ? 1 : 0; R(x + d * 6 - (d > 0 ? 0 : 1), y - 13, 2, 3, '#cfdae2'); R(x + d * 6 - (d > 0 ? 0 : 1), y - 13, 1, 3, '#f1f5f8'); R(x + d * 6 - 1 + wag, y - 10, 2, 1, '#8fa0ac'); }
    } else {      // the rod out, and the float on the water
      for (let q = 0; q < 10; q++) R(x + d * (2 + q), y - 8 - q, 1, 1, wood);
      const fx = x + d * 15, fy = y + 2 + (A.run ? Math.floor(f * 7) : 0), nod = !bite && Math.sin(T * 2.3 + A.seed) > 0.72 ? 1 : 0, drop = fy - (y - 17);
      for (let q = 1; q < drop; q++) R(x + d * (11 + Math.round(4 * q / drop)), y - 17 + q, 1, 1, gut);
      if (bite) R(fx - 2, fy, 5, 1, 'rgba(255,255,255,.42)');                                                               // gone under: a ring where it was
      else { R(fx, fy - 1 + nod, 1, 1, '#c23b2e'); R(fx, fy + nod, 1, 1, '#f1ead8'); if (nod) R(fx - 1, fy + 1, 3, 1, 'rgba(255,255,255,.3)'); }
    }
  }
}
// ---------- the work of the fields ----------
// The land shows what each plot is under at this season; here are the people who make it so (prov.work: where a plot
// can be worked along, and what is done there, set down as the land is painted). By the season: the plough going up
// and down the fallow behind a yoke of oxen, crows after it; hoers in the young corn and among the beans; reapers in
// a line through the standing corn, in straw hats; a mower in the hay; and at the stubble a cart being loaded, and a
// gleaner after it. And beyond the fields: the orchards picked in autumn, from the ground and from ladders set into
// the fruit trees, and the olives beaten down onto cloths. Not every plot is worked on a given day, nobody is out after dark or in the rain, and the plough
// does not go in snow. Each steps by the ground he covers, as the beasts do.
// The same ox takes the plough and the harvest cart. At rest he puts
// his head down to the stubble.
function provFarmOx(R, x, y, d, coat, gait) {
  const dark = shade(coat, 0.6), front = x + d * 4, head = y - 8 + (gait < 0 ? 4 : gait & 1);
  R(x - 5, y + 1, 12, 1, 'rgba(0,0,0,.22)');
  beastLegs(R, x - d * 4, x + d * 3, y - 2, 3, dark, d, gait, shade(coat, 0.42));
  R(x - 4, y - 6, 9, 4, coat); R(x - 4, y - 6, 8, 1, shade(coat, 1.15)); R(x - 4, y - 3, 9, 1, shade(coat, 0.82));
  R(x - d * 5, y - 5, 1, 3, dark); R(front, y - 7, 1, 5, coat);
  R(d > 0 ? front : front - 3, head, 4, 4, coat); R(front + d, head - 2, 1, 3, '#fff2ca'); R(front + d * 3, head - 1, 1, 2, '#ded3b0');
  R(front + d * 2, head + 1, 1, 1, '#352316'); R(d > 0 ? front + 1 : front - 3, head + 3, 3, 1, dark);
}
function drawFieldWork(ctx, T, R, inView) {
  const work = prov.work; if (!work || !work.length || (prov.darkNow || 0) > 0.3 || prov.rainy) return;
  const day = Math.floor((typeof G !== 'undefined' && G.day) || 0), snow = (prov.white || 0) > 0.25, wood = '#6b4f2c', steel = '#c1c7cc', straw = '#d9c070', strawL = '#e6d088', summer = typeof sceneSeason === 'function' && sceneSeason() === 1;
  const hat = (x, y) => { R(x - 4, y - 15, 9, 1, '#986231'); R(x - 4, y - 16, 9, 1, strawL); R(x - 2, y - 18, 5, 2, straw); R(x - 2, y - 17, 5, 1, '#b27c39'); R(x - 2, y - 18, 3, 1, '#ffec9a'); };
  const basket = (x, y, fruit) => {
    R(x - 2, y - 2, 5, 3, wood); R(x - 2, y - 2, 4, 2, '#c38c42'); R(x - 3, y - 3, 7, 1, strawL);
    R(x - 1, y - 2, 1, 2, '#8a5525'); R(x + 1, y - 2, 1, 2, '#8a5525');
    R(x - 2, y - 4, 2, 1, fruit); R(x, y - 5, 2, 2, fruit); R(x, y - 5, 1, 1, '#ffd888'); R(x + 2, y - 4, 1, 1, '#7e4124');
  };
  for (let j = 0; j < work.length; j++) {
    const W = work[j], hv = q => wildHash(W.seed, q + day * 7, 1900), k = W.kind;
    if (hv(1) > (k === 'plough' ? 0.7 : 0.6) || (snow && k !== 'glean') || (k === 'plough' && W.x1 - W.x0 < 24) || !inView((W.x0 + W.x1) / 2, W.y, 40) || !wildSeen((W.x0 + W.x1) / 2, W.y)) continue;
    if (k === 'ploughV') {      // a plot whose furrows run up and down: the same team seen end on, going away up the plot and coming back down it
      const x = W.x0, span = W.yb - W.ya; if (span < 8) continue;
      const u = (T * 3.2 / span + hv(2) * 2) % 2, away = u >= 1, yf = W.ya + span * (away ? 2 - u : u), y = Math.round(yf), dv = away ? -1 : 1, ph = Math.floor(yf * 1.1) & 3;
      const c1 = hv(5) > 0.5 ? '#d8d0b8' : '#8a6444', c2 = hv(6) > 0.5 ? '#8a6444' : '#e8e2d2', tunic = ['#8a6a4a', '#7a6a4a', '#9a8a6a', '#6a5a3a', '#b8a888'][Math.floor(hv(3) * 5)], hair = hv(4) > 0.6 ? '#8a8a8a' : hv(4) > 0.3 ? '#3a2a1c' : '#6a4a2a';
      const ox = (bx, by, c, lift) => { const dk = shade(c, 0.6); R(bx - 3, by, 7, 1, 'rgba(0,0,0,.22)'); R(bx - 2, by - 2, 1, 2 - (lift === 1 ? 1 : 0), dk); R(bx + 2, by - 2, 1, 2 - (lift === 3 ? 1 : 0), dk);
        R(bx - 2, by - 7, 5, 5, c); R(bx - 2, by - 7, 5, 1, shade(c, 1.12));
        if (away) { R(bx, by - 6, 1, 4, dk); R(bx - 1, by - 8, 3, 1, shade(c, 0.85)); }                                                             // from behind: the tail, and the top of the head beyond the back
        else { R(bx - 1, by - 9, 3, 4, shade(c, 0.9)); R(bx - 3, by - 10, 1, 2, '#f1ead8'); R(bx + 3, by - 10, 1, 2, '#f1ead8'); R(bx - 1, by - 6, 3, 1, shade(c, 0.6)); R(bx - 1, by - 8, 1, 1, '#1c1310'); R(bx + 1, by - 8, 1, 1, '#1c1310'); } };      // from in front: the head, the horns, the muzzle
      const oy = y + dv * 8, my = y - dv * 5;
      const beasts = () => { provAt(x, oy, 9); R(x - 5, oy - 8, 11, 1, wood); ox(x - 3, oy, c1, ph); ox(x + 3, oy, c2, (ph + 2) & 3); };      // the yoke across the two of them, on their necks
      const share = () => { provAt(x, y, 4); R(x, Math.min(y, oy) - (away ? 0 : 2), 1, Math.abs(oy - y) - (away ? 1 : 4), wood); R(x - 1, y - 1, 2, 2, steel); R(x, y - 5, 1, 4, wood); for (let q = 0; q < 3; q++) R(x - 1 + (q & 1), y - dv * (2 + q * 2), 2, 1, q & 1 ? '#62492e' : '#94744c'); };      // the beam, the share in the ground, the stilt, and the earth turned over behind it
      const man = () => { provAt(x, my, 6); provMan(ctx, x, my, { face: away ? 'up' : 'down', t: T, walk: yf * 1.5, moving: true, tunic, hair }); };
      if (away) { beasts(); share(); man(); } else { man(); share(); beasts(); }
      for (let q = 0; q < 3; q++) { const cy2 = y - dv * (13 + q * 5 + Math.floor(hv(8 + q) * 4)), cx2 = x + (q - 1) * 4, hop = Math.sin(T * 5 + q * 2 + W.seed) > 0.7 ? 1 : 0; if (cy2 < W.ya || cy2 > W.yb) continue; provAt(cx2, cy2, 3); R(cx2, cy2 - 1 - hop, 2, 1, '#1c1310'); R(cx2 + 2, cy2 - 2 - hop, 1, 1, '#1c1310'); }      // crows after the plough
      continue;
    }
    if (k === 'ladder' || k === 'gather' || k === 'olives') {      // the fruit harvest, which stays where the tree is
      const x = W.x0, y = W.y, d = hv(2) > 0.5 ? 1 : -1, face = d > 0 ? 'right' : 'left', tunic = ['#8a6a4a', '#b8703c', '#7a6a4a', '#3f7a5a', '#9a8a6a'][Math.floor(hv(3) * 5)], hair = hv(4) > 0.5 ? '#3a2a1c' : '#6a4a2a', skin = '#d9a57c', fruit = hv(5) > 0.5 ? '#c23b2e' : '#e3b04a';
      if (k === 'ladder') {      // a ladder set into the tree, somebody up it, and a basket filling at its foot
        // (only the taller trees want a ladder: a short one, its rails either side of whoever stands on it. The rest are picked from the ground.)
        const tall = W.up >= 12, lx = x + d * Math.max(3, W.wd - 2), rise = tall ? 4 : 0, reach = Math.sin(T * 1.7 + W.seed) > 0;
        if (tall) { provAt(lx, y, 6); for (let q = 0; q < 10; q++) { R(lx - 2, y - q, 1, 1, wood); R(lx + 2, y - q, 1, 1, wood); if (q % 2) R(lx - 1, y - q, 3, 1, '#8a6a3a'); } }
        provAt(lx, y + 1, 6); provMan(ctx, lx, y - rise, { face: d > 0 ? 'left' : 'right', t: T, walk: 0, moving: false, tunic, hair }); if (reach) { R(lx - d * 4, y - rise - 17, 1, 9, skin); R(lx - d * 4, y - rise - 18, 2, 2, fruit); }
        provAt(lx + d * 5, y + 1, 4); basket(lx + d * 5, y + 1, fruit);
      } else if (k === 'gather') {      // under the trees of an orchard: one reaching up into a tree, a basket by her, and a full one stood ready
        const reach = Math.sin(T * 1.9 + W.seed) > -0.2;
        provAt(x, y, 6); provMan(ctx, x, y, { face, t: T, walk: 0, moving: false, tunic, hair, long: true }); if (reach) { R(x + d * 4, y - 17, 1, 9, skin); R(x + d * 4, y - 18, 2, 2, fruit); }
        provAt(x - d * 5, y + 1, 4); basket(x - d * 5, y + 1, fruit); if (hv(6) > 0.4) { provAt(x - d * 12, y + 2, 4); basket(x - d * 12, y + 2, fruit); }
      } else {      // the olives: a cloth spread under the tree, and two with long poles beating the fruit down onto it
        provAt(x, y - 1, 12, 'flat'); R(x - 7, y - 1, 15, 3, '#d8d2c0'); R(x - 7, y - 1, 15, 1, '#ece6d6'); for (let q = 0; q < 6; q++) R(x - 6 + Math.floor(hv(10 + q) * 13), y - 1 + Math.floor(hv(16 + q) * 3), 1, 1, q % 2 ? '#3a3a22' : '#5a6a2a');
        for (const sd of [-1, 1]) {
          const mx = x + sd * 9, beat = T * 3.4 + W.seed + sd, sw = Math.round(1.5 + 1.5 * Math.cos(beat));
          provAt(mx, y + 1, 8); provMan(ctx, mx, y + 1, { face: sd > 0 ? 'left' : 'right', t: T, walk: 0, moving: false, tunic: sd > 0 ? tunic : '#9a8a6a', hair });
          for (let i = 0; i < 15; i++) R(mx - sd * (4 + Math.round(i * sw / 14)), y - 7 - i, 1, 1, wood);
          R(mx - sd * 4, y - 9, 1, 2, skin);
          const fall = (beat / (Math.PI * 2)) % 1;
          if (fall < 0.65) R(x + sd * (2 + Math.round(fall * 4)), y - 20 + Math.round(44 * fall * fall), 1, 1, '#353722');
        }
      }
      continue;
    }
    const team = k === 'plough' ? 9 : 0, span = W.x1 - W.x0 - team * 2, sp = k === 'plough' ? 3.2 : k === 'reap' ? 1.1 : k === 'mow' ? 1.4 : 0.7, u = (T * sp / span + hv(2) * 2) % 2, out = u < 1, d = out ? 1 : -1, xf = W.x0 + team + span * (out ? u : 2 - u) - d * (team - 3), x = Math.round(xf), y = W.y, face = out ? 'right' : 'left';      // (the plough team is as long as a small plot is wide: it is the middle of it that goes from one headland to the other, and it turns about where it stands)
    const tunic = ['#8a6a4a', '#7a6a4a', '#9a8a6a', '#6a5a3a', '#b8a888'][Math.floor(hv(3) * 5)], hair = hv(4) > 0.6 ? '#8a8a8a' : hv(4) > 0.3 ? '#3a2a1c' : '#6a4a2a';
    const man = (mx, my, o) => provMan(ctx, mx, my, Object.assign({ face, t: T, walk: xf * 1.5, moving: true, tunic, hair }, o));
    if (k === 'plough') {
      // the yoke: two oxen side by side, the far one a little ahead and darker; the beam back from the yoke to the share
      const ph = Math.floor(xf * 1.1) & 3, ox = x + d * 12, c1 = hv(5) > 0.5 ? '#d8d0b8' : '#8a6444', c2 = hv(6) > 0.5 ? '#8a6444' : '#e8e2d2';
      provAt(ox + d, y - 2, 12); provFarmOx(R, ox + d, y - 2, d, c2, (ph + 2) & 3);
      provAt(ox, y, 12); provFarmOx(R, ox, y, d, c1, ph); R(ox + d * 3 - 1, y - 8, 2, 2, wood);
      provAt(x, y, 8);
      R(d > 0 ? x + 1 : ox + 4, y - 5, Math.abs(ox - x) - 5, 1, wood);                                                 // the beam
      R(x - d, y - 5, 1, 5, wood); R(x, y - 1, 2, 1, steel); R(x + (d > 0 ? 0 : -1), y, 2, 1, '#3a2a1c');            // the sheath and the share, in the ground
      R(x - d * 2, y - 8, 1, 4, wood); R(x - d * 3, y - 9, 1, 2, wood);                                              // the stilt he holds it by
      for (let q = 0; q < 8; q++) {      // the light lip and the dark cut left by the share
        R(x - d * q, y + 1, 1, 1, '#5c3924'); R(x - d * q, y + 2, 1, 1, (x - d * q) % 3 ? '#b88b52' : '#926538');
      }
      provAt(x - d * 6, y + 1, 6); man(x - d * 6, y + 1, {});
      for (let q = 0; q < 3; q++) { const cxq = x - d * (15 + q * 6 + Math.floor(hv(8 + q) * 4)), hop = Math.sin(T * 5 + q * 2 + W.seed) > 0.7 ? 1 : 0; provAt(cxq, y + 2 + (q & 1) * 3, 3); R(cxq, y + 1 + (q & 1) * 3 - hop, 2, 1, '#1c1310'); R(cxq + (d > 0 ? 2 : -1), y + (q & 1) * 3 - hop, 1, 1, '#1c1310'); }      // crows after the plough
    } else if (k === 'hoe') {
      for (let q = 0, n = span > 30 && hv(7) > 0.4 ? 2 : 1; q < n; q++) {
        const mx = x - d * q * 9, my = y + q * 3, swing = T * 3.2 + q * 2.4 + W.seed, down = Math.sin(swing), reach = Math.round(6 * Math.abs(Math.cos(swing)));
        provAt(mx + d * 2, my, 10); man(mx, my, { moving: down < 0 }); if (summer) hat(mx, my);
        for (let i = 0; i <= 7; i++) R(mx + d * (4 + Math.round(i * reach / 7)), my - 8 + Math.round(i * down), 1, 1, wood);
        const blade = mx + d * (4 + reach), by = my - 8 + Math.round(7 * down);
        R(blade - 1, by, 3, 1, steel); R(blade + d, by + 1, 1, 1, '#e8e3d4');
        if (down > 0.9) R(blade - d * 2, my - 2, 1, 1, '#6d4426');
      }
    } else if (k === 'reap') {
      for (let q = 0, n = span < 16 ? 1 : span < 22 ? 2 : 3; q < n; q++) {      // (as many as the plot has room for)
        const mx = x - d * q * 7, my = y - 3 + q * 3, swing = T * 4 + q * 2.1 + W.seed, sw = Math.round(2 * Math.sin(swing));
        provAt(mx, my, 9); man(mx, my, { tunic: ['#b8a888', '#9a8a6a', '#c9b890'][q] }); hat(mx, my);
        R(mx + d * 4, my - 8 + Math.min(0, sw), 1, 2 + Math.abs(sw), wood);
        R(mx + (d > 0 ? 4 : -6), my - 9 + sw, 3, 1, steel); R(mx + d * 7, my - 8 + sw, 1, 2, '#f5eee1'); R(mx + d * 6, my - 6 + sw, 1, 1, steel);
        if (sw > 0) { R(mx + d * 6, my - 4 + sw, 1, 2, strawL); R(mx + d * 8, my - 5 + sw, 1, 1, straw); }
        if (q === n - 1) provStook(R, mx - d * 5, my);
      }
    } else if (k === 'mow') {
      const sw = Math.round(Math.sin(T * 2.6 + W.seed) * 4);
      provAt(x, y, 10); man(x, y, {}); hat(x, y);
      for (let i = -3; i <= 6; i++) R(x + d * (4 + Math.round(i * sw / 6)), y - 8 + i, 1, 1, wood);
      const tip = x + d * (4 + sw);
      R(tip - 2, y - 2, 5, 1, steel); R(tip - d * 3, y - 1, 1, 1, '#f6ead4');
      for (let q = 1; q < 4; q++) { const hx2 = x - d * q * 7; if (d > 0 ? hx2 > W.x0 : hx2 < W.x1) { R(hx2, y + 1, 5, 1, '#8b913c'); R(hx2 + 1, y, 3, 1, '#d0d074'); } }
    } else {                                   // carrying the corn: a cart standing in the stubble with its ox, a man pitching sheaves up to it, and a gleaner
      const cxx = Math.round((W.x0 + W.x1) / 2) + (hv(5) > 0.5 ? 6 : -6), cd = hv(6) > 0.5 ? 1 : -1;
      if (span >= 24) {      // the cart only where there is room to bring it in
        provAt(cxx, y, 12); R(cxx - 6, y + 1, 13, 2, 'rgba(0,0,0,.25)'); R(cxx - 5, y - 6, 10, 5, '#8a6a3a'); R(cxx - 5, y - 7, 10, 1, '#cca060'); provBale(R, cxx, y - 8, false);
        R(cxx - 5, y - 4, 10, 1, wood); cartWheel(R, cxx - 4, y - 2, 0, 1); cartWheel(R, cxx + 1, y - 2, 2, 1);
        const bx = cxx + cd * 12; provAt(bx, y, 10); provFarmOx(R, bx, y, cd, '#9a6444', -1);
        R(cd > 0 ? cxx + 5 : bx + 5, y - 4, 3, 1, wood);
        // The fork swings from the stubble to the cart, then comes down empty.
        const px = cxx - cd * 12, beat = T * 2.2 + W.seed, lift = Math.sin(beat), reach = Math.abs(Math.cos(beat));
        provAt(px, y + 2, 16); man(px, y + 2, { face: cd > 0 ? 'right' : 'left', moving: false, walk: 0 });
        const fx = px + cd * (4 + Math.round(7 * reach)), fy = y - 6 - Math.round(7 * lift);
        for (let i = -3; i <= 7; i++) R(px + cd * (4 + Math.round(i * reach)), y - 6 - Math.round(i * lift), 1, 1, wood);
        R(fx - 1, fy, 3, 1, wood); R(fx - 1, fy - 2, 1, 2, steel); R(fx + 1, fy - 2, 1, 2, steel);
        if (Math.cos(beat) > 0) provBale(R, fx, fy - 1, false);
      }
      const gy = y + (span >= 24 ? 10 : 5);
      provAt(x, gy, 8); man(x, gy, { tunic: ['#b8703c', '#8a2a6a', '#3f7a5a'][Math.floor(hv(7) * 3)], long: true, moving: Math.sin(T * 1.3 + W.seed) > -0.2 }); basket(x - d * 4, gy - 5, straw);
    }
  }
}
// ---------- flocks, herds and birds: alive on the map ----------
// A herd wanders round its home, slowly, by a path that is the same for everyone and for every time it is looked at:
// where it stands is worked out from the clock, not remembered. Sheep graze and drift, with a shepherd and his dog
// to some of them; cattle hardly move; goats keep to the hills; deer run from the column.
// A coat of its own for one beast: the colour of its kind, a little lighter or darker (a, 0 to 1) and a little redder
// or duller (b, 0 to 1). In a few steps each way, so that there are not endless colours to keep.
const _coats = {};
function coatOf(base, a, b) {
  const la = Math.floor(clamp(a, 0, 0.999) * 7), wb = Math.floor(clamp(b, 0, 0.999) * 5), k = base + la + wb;
  if (_coats[k]) return _coats[k];
  const n = parseInt(base.slice(1), 16), f = 0.8 + la * 0.065, w = (wb - 2) * 7, ch = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return (_coats[k] = '#' + ch((n >> 16) * f + w) + ch(((n >> 8) & 255) * f) + ch((n & 255) * f - w));
}
// How far a herd of each kind wanders from its home, and how briskly.
function herdRoam(K) { return [K === 'cattle' ? 12 : K === 'deer' ? 22 : K === 'horses' ? 36 : K === 'pigs' ? 14 : K === 'geese' ? 13 : K === 'cranes' ? 8 : 28, K === 'cattle' ? 0.8 : K === 'goats' ? 2.4 : K === 'deer' ? 1.6 : K === 'horses' ? 2 : K === 'pigs' ? 1.2 : K === 'geese' ? 1.6 : K === 'cranes' ? 0.5 : 2.4]; }
// What the herds leave in lying snow: each beast's own track, where it has been this last quarter of a minute, by the
// same clock that says where it is now (prov.herdT: see drawHerds, whose reckoning of where a beast stands this is).
// A dot at each half second of that, to one side and the other as its feet fall, fainter the older it is; so where it
// has gone on the dots are strung out, and where it has stood to graze the snow is trodden dark. It is painted on the
// ground with the other tracks (provRuts), under everything that moves. (Not the cranes, who stand in the marsh. And
// when the deer start away from the column their track is let go, for they are not where their clock has them.)
function herdTracks(ctx, R, inView) {
  const deep = (prov.white || 0) > 0.2 ? Math.min(1, prov.white * 1.6) * 0.75 : 0, Th = prov.herdT, F = G.field; if (!deep || Th === undefined) return;
  const DT = 0.5, N = 30, n0 = Math.floor(Th / DT);
  for (const H of (prov.herds || [])) {
    const K = H.kind; if (K === 'cranes' || !inView(H.x, H.y, 60) || !wildSeen(H.x, H.y)) continue;
    const hv = n => wildHash(H.seed, n, 670), [roam, pace] = herdRoam(K), w1 = (0.035 + hv(1) * 0.02) * pace, w2 = (0.061 + hv(2) * 0.03) * pace, p1 = hv(3) * 9, p2 = hv(4) * 9, spread = K === 'cattle' ? 12 : 9, heavy = K === 'cattle' || K === 'horses';
    const hx = th => H.x + roam * (Math.sin(th * w1 + p1) * 0.65 + Math.sin(th * w2 + p2) * 0.35), hy = th => H.y + roam * 0.7 * (Math.cos(th * w1 * 0.9 + p2) * 0.65 + Math.cos(th * w2 * 1.1 + p1) * 0.35);
    let bolt = 0; if (K === 'deer' && F) { const d = Math.hypot(F.x - hx(Th), F.y - hy(Th)); if (d < 70) bolt = (70 - d) / 70; }
    const fade = deep * (1 - bolt * 4) * (K === 'geese' ? 0.6 : 1); if (!(fade > 0)) continue;
    for (let i = 0; i < H.n; i++) {
      const b1 = hv(10 + i), b2 = hv(30 + i), a1 = 0.22 + hv(50 + i) * 0.16, a2 = 0.19 + b1 * 0.14;
      let wx = 0, wy = 0;
      for (let j = N + 1; j >= 1; j--) {      // (the oldest first, so that each is known to have come from the one before)
        const n = n0 - j, th = n * DT, tx = hx(th) + (b1 - 0.5) * 2 * spread + Math.sin(th * a1 + b1 * 20) * 5, ty = hy(th) + (b2 - 0.5) * 2 * spread * 0.7 + Math.cos(th * a2 + b2 * 20) * 3.5;
        if (j <= N) {
          const dx = tx - wx, dy = ty - wy, d = Math.hypot(dx, dy), side = n & 1 ? 1 : -1, ox = d > 0.3 ? Math.round(-dy / d * side) : 0, oy = d > 0.3 ? Math.round(dx / d * side) : 0, k = wildTile(tx, ty);
          ctx.globalAlpha = Math.round((1 - j / (N + 1)) * fade * 16) / 16;
          if (ctx.globalAlpha && k !== T_WATER && k !== T_BRIDGE && wildSeen(tx, ty)) {
            const col = k === T_ROAD ? '#3e2e20' : '#46587a';
            R(Math.round(tx) + ox, Math.round(ty) + 1 + oy, 1, 1, col); if (heavy) R(Math.round(tx) - ox, Math.round(ty) + 1 - oy, 1, 1, col);
          }
        }
        wx = tx; wy = ty;
      }
    }
  }
  ctx.globalAlpha = 1;
}
function drawHerds(ctx, T, R, inView) {
  const F = G.field;
  // After dark they lie down where they are. A herd wanders by a clock of its own, which stops while it is abed and goes
  // on from the same place in the morning, so that it wakes where it slept.
  const abed = (prov.darkNow || 0) > 0.36, since = clamp(T - (prov.herdSeen === undefined ? T : prov.herdSeen), 0, 0.25);
  prov.herdSeen = T; if (prov.herdT === undefined) prov.herdT = T; if (!abed) prov.herdT += since;
  const Th = prov.herdT;
  for (const H of (prov.herds || [])) {
    if (!inView(H.x, H.y, 60) || !wildSeen(H.x, H.y)) continue;
    const hv = n => wildHash(H.seed, n, 670), K = H.kind, [roam, pace] = herdRoam(K);
    const w1 = (0.035 + hv(1) * 0.02) * pace, w2 = (0.061 + hv(2) * 0.03) * pace, p1 = hv(3) * 9, p2 = hv(4) * 9;
    let cx = H.x + roam * (Math.sin(Th * w1 + p1) * 0.65 + Math.sin(Th * w2 + p2) * 0.35), cy = H.y + roam * 0.7 * (Math.cos(Th * w1 * 0.9 + p2) * 0.65 + Math.cos(Th * w2 * 1.1 + p1) * 0.35);
    const vx = abed ? 0 : roam * (Math.cos(Th * w1 + p1) * 0.65 * w1 + Math.cos(Th * w2 + p2) * 0.35 * w2);      // which way the herd as a whole is drifting
    let bolt = 0;
    if (K === 'deer' && F) { const d = Math.hypot(F.x - cx, F.y - cy); if (d < 70) { bolt = (70 - d) / 70; cx += (cx - F.x) / (d || 1) * bolt * 46; cy += (cy - F.y) / (d || 1) * bolt * 46; } }
    const vy = abed ? 0 : -roam * 0.7 * (Math.sin(Th * w1 * 0.9 + p2) * 0.65 * w1 * 0.9 + Math.sin(Th * w2 * 1.1 + p1) * 0.35 * w2 * 1.1);      // (and up the map or down it)
    // A beast steps by the ground it covers, not by the clock: so many beats to a pace of country (RATE), four beats to
    // a stride, so that it goes faster when it goes further, stands when it stands, and never treads on the spot. And
    // it turns the way it is going: side on when that is across the map, and end on when it is up it or down it.
    const beasts = [], RATE = K === 'cattle' ? 1.2 : K === 'horses' || K === 'deer' ? 1.0 : 1.6;
    for (let i = 0; i < H.n; i++) {
      const b1 = hv(10 + i), b2 = hv(30 + i), b3 = hv(50 + i), spread = K === 'cattle' ? 12 : 9, a1 = 0.22 + b3 * 0.16, a2 = 0.19 + b1 * 0.14;
      const x = cx + (b1 - 0.5) * 2 * spread + Math.sin(Th * a1 + b1 * 20) * 5, y = cy + (b2 - 0.5) * 2 * spread * 0.7 + Math.cos(Th * a2 + b2 * 20) * 3.5;
      const own = Math.cos(Th * a1 + b1 * 20), bvx = vx + 5 * a1 * own, bvy = vy - 3.5 * a2 * Math.sin(Th * a2 + b2 * 20);      // which way this one is going: the herd's drift, and its own
      const moving = bolt > 0.1 || (!abed && Math.hypot(bvx, bvy) > 0.9);
      const right = bolt > 0.1 ? (F ? cx > F.x : true) : moving ? bvx > 0 : own > 0;
      const end = K === 'cranes' ? 0 : bolt > 0.1 ? (F && Math.abs(cy - F.y) > Math.abs(cx - F.x) * 1.2 ? (cy > F.y ? 1 : -1) : 0) : moving && Math.abs(bvy) > Math.abs(bvx) * 1.15 ? (bvy > 0 ? 1 : -1) : 0;      // 1: coming down the map, its face toward you; -1: going up it, its tail toward you
      const graze = !moving && Math.sin(T * 0.45 + b2 * 30) > 0.1;
      const shy = K === 'deer' ? null : herdShy(K, x, y);      // the column among them: they give it room
      const fx = shy ? x + shy.x : x, fy = shy ? y + shy.y : y, ph = (shy ? shy.run : moving) ? Math.floor((fx * 1.3 + fy * 1.7) * RATE) & 3 : -1, step = ph >= 0 && (ph & 1) ? 1 : 0;
      if (shy) beasts.push({ x: Math.round(fx), y: Math.round(fy), right: shy.right, graze: false, step, moving: shy.run, ph, end: 0, b1, b2, b3, i });
      else beasts.push({ x: Math.round(x), y: Math.round(y), right, graze: graze || (abed && !moving), step, moving, ph, end, b1, b2, b3, i, down: abed && !moving });      // (down: lying, its head on the ground)
    }
    beasts.sort((p, q) => p.y - q.y);
    let bk = 0;      // (the beast being drawn, for its breath: see endOn, and each kind below)
    // Its legs, side on (hind and fore where they stand at rest, the top of them, how long): in four moments, the hind
    // foot lifted and set forward, the fore foot following, each drawn back under the beast as it goes over it. The
    // larger beasts show the pair on the far side too (far: their colour), half a stride behind.
    const OFF_H = [0, 1, 1, 0], OFF_F = [0, 0, -1, -1];
    const legs = (hx, fx, top, lg, c, d, ph, far) => {
      const leg = (lx, pk, fore, col) => R(lx + (ph < 0 ? 0 : (fore ? OFF_F : OFF_H)[pk] * d), top, 1, lg - (ph >= 0 && lg > 1 && pk === (fore ? 0 : 1) ? 1 : 0), col);
      if (far) { leg(hx + d, (ph + 2) & 3, false, far); leg(fx - d, (ph + 2) & 3, true, far); }
      leg(hx, ph & 3, false, c); leg(fx, ph & 3, true, c);
    };
    // And end on: narrower than it is long, two legs showing and lifted in turn, the barrel of it, and its head: from in
    // front its face (and a muzzle: nose), from behind the poll of its head beyond its rump, and its tail. (o: the colour
    // of its legs; horn: horns or ears at the corners of its head; neck: how far its head is carried above its back;
    // rise: how far it is off the ground, hopping or leaping.)
    const endOn = (x, y, w, h, lg, c, up, ph, o) => {
      const x0 = x - (w >> 1), rise = o.rise || 0, top = y - lg - h + 1 - rise, ft = y - lg + 1 - rise, fw = Math.max(1, w - 2), hx0 = x0 + ((w - fw) >> 1), hy0 = top - 1 - (o.neck || 0), fh = o.faceH || 2;
      R(x0, y + 1, w + 1, 1, 'rgba(0,0,0,.2)');
      if (lg > 1 || ph !== 0) R(x0, ft, 1, lg - (ph === 0 && lg > 1 ? 1 : 0), o.leg); if (lg > 1 || ph !== 2) R(x0 + w - 1, ft, 1, lg - (ph === 2 && lg > 1 ? 1 : 0), o.leg);
      R(x0, top, w, h, c); if (w > 2) R(x0 + w - 1, top, 1, h, shade(c, 0.76));
      if (up) { R(hx0, hy0, fw, top - hy0, o.poll || c); if (o.rump) R(x0 + 1, top + 1, w - 2, 2, o.rump); if (o.tail) R(x0 + ((w - 1) >> 1), top + 1, 1, o.tailLen || Math.max(1, h - 1), o.tail); }
      else { R(hx0, hy0, fw, Math.max(fh, top - hy0 + 1), o.face || c); if (o.nose) R(hx0, hy0 + fh - 1, fw, 1, o.nose); beastBreath(R, hx0 + fw, hy0 + fh - 1, 0, bk); }      // (and its breath, in the cold, to one side of its face)
      if (o.horn) { R(hx0 - 1, hy0 - 1, 1, 1, o.horn); R(hx0 + fw, hy0 - 1, 1, 1, o.horn); }
    };
    for (const B of beasts) {
      // A beast lying down is the same beast set lower, by the length of its legs, and cut off at the ground. (A horse sleeps on its feet, and so does a crane.)
      const low = B.down ? (K === 'cattle' || K === 'goats' ? 2 : K === 'deer' ? 3 : K === 'horses' || K === 'cranes' ? 0 : 1) : 0;
      const { x, right, graze, step, moving, ph, end } = B, d = right ? 1 : -1, y = B.y + low, up = end < 0;
      provAt(x, B.y, 6); bk = H.seed % 97 + B.i * 31;
      // (Each of them breathes in the cold, as the beasts of the roads do: beastBreath, from its muzzle, wherever its
      // head is, up or down at the grass. Not the birds.)
      if (low) { ctx.save(); ctx.beginPath(); ctx.rect(x - 14, B.y - 30, 28, 31); ctx.clip(); }
      if (K === 'sheep') {
        const black = B.b3 > 0.88, lamb = B.b3 < 0.16, wool = black ? '#3a322c' : B.b1 > 0.5 ? '#f1ead8' : '#e6dcc4', w = lamb ? 3 : 5, hh = lamb ? 2 : 3, lying = !moving && B.b2 > 0.82, dark = black ? '#1c1614' : '#2a1c14';
        if (end) endOn(x, y, lamb ? 2 : 4, hh, 1, wool, up, ph, { leg: '#2a1c14', face: dark, poll: dark });
        else {
          R(x - (w >> 1), y + 1, w + 1, 1, 'rgba(0,0,0,.2)'); R(x - (w >> 1), y - hh, w, hh, wool); R(x - (w >> 1) + 1, y - hh - 1, w - 2, 1, wool);
          R(right ? x + (w >> 1) + 1 : x - (w >> 1) - 2, y - hh + (graze ? 2 : 0), 2, 2, dark);
          if (!lying) { if (lamb) { R(x - 1, y, 1, 1, '#2a1c14'); R(x + 1 - step, y, 1, 1, '#2a1c14'); } else legs(x - 2 * d, x + 2 * d, y, 1, '#2a1c14', d, ph); }
          beastBreath(R, x + d * ((w >> 1) + 3), y - hh + (graze ? 2 : 0) + 1, d, bk);
        }
      } else if (K === 'cattle') {
        const c = B.b1 > 0.6 ? '#8a5a32' : B.b1 > 0.3 ? '#e8e2d2' : '#3a2a22', patch = c === '#e8e2d2' ? '#3a2a22' : '#e8e2d2';
        if (end) { endOn(x, y, 6, 4, 2, c, up, ph, { leg: '#2a1c14', horn: '#e8e2d2', faceH: 3, nose: c === '#e8e2d2' ? '#c9a898' : '#d8c8b8', tail: shade(c, 0.7) }); if (up && B.b2 > 0.5) R(x, y - 4, 2, 2, patch); }
        else {
          const hy = (graze ? 2 : 0) + (ph === 1 || ph === 3 ? 1 : 0);      // (its head nods as it walks)
          R(x - 4, y + 1, 9, 1, 'rgba(0,0,0,.22)'); legs(d > 0 ? x - 3 : x + 2, d > 0 ? x + 2 : x - 3, y - 1, 2, '#2a1c14', d, ph, '#4a3a2c');
          R(x - 4, y - 5, 8, 4, c); R(x - 2 + (B.b2 > 0.5 ? 2 : 0), y - 5, 2, 2, patch); R(x - 3, y - 2, 2, 1, patch);
          R(right ? x + 4 : x - 6, y - 5 + hy, 2, 3, c); R(right ? x + 4 : x - 6, y - 6 + hy, 1, 1, '#e8e2d2'); R(right ? x + 5 : x - 5, y - 6 + hy, 1, 1, '#e8e2d2');
          R(right ? x - 5 : x + 4, y - 4, 1, 3, shade(c, 0.8));
          beastBreath(R, right ? x + 6 : x - 7, y - 3 + hy, d, bk);
        }
      } else if (K === 'goats') {
        const c = B.b1 > 0.5 ? '#c9c2ae' : B.b1 > 0.25 ? '#8a7a66' : '#e8e2d2', hop = moving && Math.sin(T * 6 + B.i) > 0.6 ? 1 : 0;
        if (end) endOn(x, y, 3, 2, 2, c, up, ph, { leg: '#3a2a22', horn: '#5a4a3a', rise: hop });
        else {
          R(x - 2, y + 1, 5, 1, 'rgba(0,0,0,.2)'); R(x - 2, y - 3 - hop, 4, 2, c); R(right ? x + 2 : x - 3, y - 4 - hop + (graze ? 1 : 0), 2, 2, c); R(right ? x + 2 : x - 2, y - 5 - hop + (graze ? 1 : 0), 1, 1, '#5a4a3a'); R(right ? x + 3 : x - 4, y - 3 - hop + (graze ? 1 : 0), 1, 1, c);
          legs(d > 0 ? x - 2 : x + 1, d > 0 ? x + 1 : x - 2, y - 1 - hop, 2, '#3a2a22', d, ph);
          beastBreath(R, right ? x + 4 : x - 5, y - 3 - hop + (graze ? 1 : 0), d, bk);
        }
      } else if (K === 'horses') {
        // five coats, and no two horses of a coat quite the same: each a little lighter or darker than the next, and a little redder or duller
        const base = ['#7a4a2a', '#2a2220', '#c9c2ae', '#a8642e', '#c8a868'][Math.floor(B.b1 * 5)], c = coatOf(base, B.b2, B.b3), dk = shade(c, 0.6), foal = B.b3 < 0.2, w = foal ? 5 : 8, bh = foal ? 3 : 4, lg = foal ? 2 : 3, hw = w >> 1, hx = right ? x + hw - 1 : x - hw - 1, trot = ph === 1 || ph === 3 ? 1 : 0;      // (it rises a dot between the pairs, as the horses of the column do)
        if (end) endOn(x, y - 1, foal ? 3 : 5, bh + 1, lg, c, up, ph, { leg: dk, tail: dk, horn: c, neck: 2, faceH: 4, nose: dk, rise: trot });
        else {
          R(x - hw, y + 1, w + 1, 1, 'rgba(0,0,0,.22)'); legs(d > 0 ? x - hw : x + hw - 1, d > 0 ? x + hw - 1 : x - hw, y - lg, lg, dk, d, ph, foal ? null : shade(c, 0.42));
          R(x - hw, y - lg - bh - trot, w, bh, c); if (B.b2 > 0.7 && base !== '#c9c2ae') R(x - 1, y - lg - bh - trot, 2, 2, '#e8e2d2');
          if (graze) { R(hx, y - lg - bh + 1, 2, bh, c); R(right ? hx + 1 : hx - 1, y - lg, 2, 2, c); } else { R(hx, y - lg - bh - 3 - trot, 2, 4, c); R(right ? hx + 1 : hx - 2, y - lg - bh - 3 - trot, 3, 2, c); R(right ? hx - 1 : hx + 2, y - lg - bh - 2 - trot, 1, 3, dk); }
          R(right ? x - hw - 1 : x + hw, y - lg - bh + 1 - trot, 1, 3, dk);
          if (graze) beastBreath(R, right ? hx + 3 : hx - 2, y - lg + 1, d, bk); else beastBreath(R, right ? hx + 4 : hx - 3, y - lg - bh - 2 - trot, d, bk);
        }
      } else if (K === 'pigs') {
        const c = B.b1 > 0.6 ? '#e0a8a0' : B.b1 > 0.3 ? '#5a4a44' : '#c8907c', piglet = B.b3 < 0.25, w = piglet ? 3 : 5;
        if (end) endOn(x, y, piglet ? 2 : 4, 3, 1, c, up, ph, { leg: '#3a2a22', nose: shade(c, 0.8), tail: shade(c, 0.8), tailLen: 1 });
        else {
          R(x - (w >> 1), y + 1, w + 1, 1, 'rgba(0,0,0,.2)'); R(x - (w >> 1), y - 3, w, 3, c); if (B.b2 > 0.6 && !piglet) R(x - 1, y - 3, 2, 2, c === '#5a4a44' ? '#e0a8a0' : '#5a4a44');
          R(right ? x + (w >> 1) + 1 : x - (w >> 1) - 2, y - 3 + (graze ? 1 : 0), 2, 2, c); R(right ? x + (w >> 1) + 3 : x - (w >> 1) - 3, y - 2 + (graze ? 1 : 0), 1, 1, shade(c, 0.8)); R(right ? x - (w >> 1) - 1 : x + (w >> 1) + 1, y - 3, 1, 1, c);
          if (piglet) { R(x - 1, y, 1, 1, '#3a2a22'); R(x + 1 - step, y, 1, 1, '#3a2a22'); } else legs(x - 2 * d, x + 2 * d, y, 1, '#3a2a22', d, ph);
          beastBreath(R, x + d * ((w >> 1) + 4), y - 2 + (graze ? 1 : 0), d, bk);
        }
      } else if (K === 'geese') {
        const c = B.b1 > 0.3 ? '#f4f4f0' : '#a8a498', headUp = !graze, wad = moving && Math.sin(T * 10 + B.i) > 0 ? 1 : 0;
        if (end) {      // end on: its neck straight up out of the middle of it, and its feet going one and then the other
          R(x - 1, y + 1, 4, 1, 'rgba(0,0,0,.18)'); R(x - 1, y - 2, 3, 2, c); R(x + 1, y - 2, 1, 2, shade(c, 0.86)); R(x, y - 5, 1, 3, c); if (!up) R(x, y - 4, 1, 1, '#e8902a');
          if (!wad) R(x - 1, y, 1, 1, '#e8902a'); else R(x + 1, y, 1, 1, '#e8902a');
        } else {
          R(x - 1, y + 1, 4, 1, 'rgba(0,0,0,.18)'); R(x - 1, y - 2, 3, 2, c); R(right ? x - 2 : x + 2, y - 2, 1, 1, c);
          if (headUp) { R(right ? x + 2 : x - 2, y - 4, 1, 3, c); R(right ? x + 3 : x - 3, y - 4, 1, 1, '#e8902a'); } else { R(right ? x + 2 : x - 2, y - 1, 1, 2, c); R(right ? x + 3 : x - 3, y, 1, 1, '#e8902a'); }
          R(x - 1 + wad, y, 1, 1, '#e8902a'); R(x + 1 - wad, y, 1, 1, '#e8902a');
        }
      } else if (K === 'cranes') {
        const c = B.b1 > 0.5 ? '#c8ccd0' : '#e8e8e4', down = graze;
        R(x - 2, y + 1, 5, 1, 'rgba(0,0,0,.16)'); R(x - 1, y - 4, 1, 4, '#3a3a40'); R(x + 1, y - 4 + (moving && step ? 1 : 0), 1, 4 - (moving && step ? 1 : 0), '#3a3a40'); R(x - 2, y - 6, 5, 2, c); R(right ? x - 3 : x + 3, y - 5, 1, 2, '#3a3a40');
        if (down) { R(right ? x + 3 : x - 3, y - 5, 1, 4, c); R(right ? x + 4 : x - 5, y - 2, 2, 1, '#c8a040'); } else { R(right ? x + 3 : x - 3, y - 10, 1, 5, c); R(right ? x + 3 : x - 3, y - 11, 1, 1, '#c23b2e'); R(right ? x + 4 : x - 5, y - 10, 2, 1, '#c8a040'); }
      } else {                                   // deer
        const stag = B.i === 0, c = B.b1 > 0.5 ? '#a8764a' : '#96683e', headUp = !graze || bolt > 0.1, leap = bolt > 0.1 && Math.sin(T * 10 + B.i) > 0 ? 2 : 0;
        if (end) { endOn(x, y, 4, 3, 3, c, up, ph, { leg: '#5a3f26', horn: c, neck: 2, nose: '#3a2a1c', rump: '#f1ead8', rise: leap });      // (its white scut is what you see of a deer going away)
          if (stag) { const ay = y - 12 - leap; R(x - 3, ay, 1, 3, '#d8c9a2'); R(x + 2, ay, 1, 3, '#d8c9a2'); R(x - 4, ay + 1, 1, 1, '#d8c9a2'); R(x + 3, ay + 1, 1, 1, '#d8c9a2'); } }
        else {
          R(x - 3, y + 1, 7, 1, 'rgba(0,0,0,.2)'); R(x - 3, y - 5 - leap, 6, 3, c); R(right ? x - 4 : x + 3, y - 5 - leap, 1, 2, '#f1ead8');
          R(right ? x + 3 : x - 4, y - (headUp ? 8 : 4) - leap, 1, headUp ? 3 : 2, c); R(right ? x + 3 : x - 5, y - (headUp ? 9 : 3) - leap, 2, 2, c);
          if (stag && headUp) { R(right ? x + 3 : x - 5, y - 12 - leap, 1, 3, '#d8c9a2'); R(right ? x + 5 : x - 3, y - 12 - leap, 1, 3, '#d8c9a2'); R(right ? x + 2 : x - 6, y - 11 - leap, 1, 1, '#d8c9a2'); R(right ? x + 6 : x - 2, y - 11 - leap, 1, 1, '#d8c9a2'); }
          legs(d > 0 ? x - 2 : x + 1, d > 0 ? x + 1 : x - 2, y - 2 - leap, 3, '#5a3f26', d, ph);
          beastBreath(R, right ? x + 5 : x - 6, y - (headUp ? 9 : 3) - leap + 1, d, bk);
        }
      }
      if (low) ctx.restore();
    }
    // the shepherd and his dog, with the larger flocks
    if ((K === 'sheep' || K === 'pigs' || K === 'geese') && hv(5) > 0.45 && H.n >= 4) {
      const sx = Math.round(cx - (vx >= 0 ? 16 : -16)), sy = Math.round(cy + 6), mv = Math.abs(vx) > 0.9;
      provAt(sx, sy, 6).lamp = abed ? 9 : 0;      // he watches by a lantern
      provMan(ctx, sx, sy, { face: vx >= 0 ? 'right' : 'left', t: T, walk: T * 6, moving: mv && !abed, tunic: ['#8a6a4a', '#6a5a3a', '#7a4a3a'][Math.floor(hv(6) * 3)], hair: hv(7) > 0.5 ? '#8a8a8a' : '#2a1c14', hood: prov.rainy ? '#5a4a38' : null });
      R(sx + (vx >= 0 ? 5 : -5), sy - 16, 1, 16, '#6b4f2c'); R(sx + (vx >= 0 ? 5 : -6), sy - 17, 2, 1, '#6b4f2c');      // his crook
      if (K === 'sheep' && hv(8) > 0.35) { const an = Th * 0.5 + hv(9) * 6, dx = Math.round(cx + Math.cos(an) * 15), dy = Math.round(cy + Math.sin(an) * 9), dr = -Math.sin(an) > 0; provAt(dx, dy, 5); R(dx - 2, dy + 1, 5, 1, 'rgba(0,0,0,.2)'); R(dx - 2, dy - 2, 4, 2, '#2a241e'); R(dr ? dx + 2 : dx - 3, dy - 3, 2, 2, '#2a241e'); R(dr ? dx - 3 : dx + 2, dy - 3, 1, 1, '#f1ead8'); R(dx - 2 + (Math.sin(T * 12) > 0 ? 1 : 0), dy, 1, 1, '#1c1614'); R(dx + 1, dy, 1, 1, '#1c1614'); }
    }
  }
}
// What is on the wing: over everything that goes on the ground, and painted after it.
function drawBirds(ctx, T, R, inView) {
  if (prov.flush && prov.flush.length) {         // what the column has just put up: away low and fast, or up over the trees, and gone
    const now = performance.now() / 1000; prov.flush = prov.flush.filter(f => now - f.t < 2.6);
    for (const f of prov.flush) {
      if (!inView(f.x, f.y, 90)) continue;
      const age = now - f.t, low = f.kind === 'covey', c = f.kind === 'wood' ? '#2a2118' : low ? '#7a5a3a' : '#3f5a48';
      for (let i = 0; i < f.n; i++) {
        const h1 = wildHash(i, f.seed, 2990), h2 = wildHash(f.seed, i, 2991), a = age - h1 * 0.3; if (a < 0) continue;
        const gx = f.x + (h2 - 0.5) * 12 + f.away * (14 + h2 * 22) * (low ? 2 : 1) * a, gy = f.y + (h1 - 0.5) * 6, up = (low ? 9 : 24 + h1 * 14) * a * (1 - a * 0.1) + 5;
        const x = Math.round(gx), y = Math.round(gy - up + Math.sin(a * 9 + i) * 1.5), flap = Math.sin(now * (low ? 34 : 24) + i * 2) > 0 ? 1 : 0;
        ctx.globalAlpha = clamp((2.6 - age) / 0.6, 0, 1);
        R(x - 1, y - flap, 1, 1, c); R(x + 1, y - flap, 1, 1, c); R(x, y, 1, 1, c); if (f.kind !== 'wood') { R(x - 2, y - flap, 1, 1, c); R(x + 2, y - flap, 1, 1, c); R(x + f.away, y, 1, 1, low ? '#c9a763' : '#2f6a3a'); }
        R(x - 1, Math.round(gy), 3, 1, 'rgba(0,0,0,.10)');
      }
    }
    ctx.globalAlpha = 1;
  }
  { const span = WILD.W + 400, run = T * 16, lap = Math.floor(run / span), gx = (run % span) - 200, gy = 150 + wildHash(lap, 7, 694) * (WILD.H - 300) + Math.sin(T * 0.2) * 20;      // wild geese going over, high up, from one side of the province to the other
    if (inView(gx, gy, 60)) for (let i = 0; i < 9; i++) { const k2 = Math.abs(i - 4), x = Math.round(gx - k2 * 5), y = Math.round(gy + (i - 4) * 4), fl = Math.sin(T * 6 + i) > 0 ? 1 : 0; if (!wildSeen(Math.max(5, Math.min(WILD.W - 5, x)), Math.max(5, Math.min(WILD.H - 5, y)))) continue; R(x - 2, y - fl, 2, 1, '#8a8478'); R(x + 1, y - fl, 2, 1, '#8a8478'); R(x, y, 2, 1, '#5a544a'); R(x + 2, y, 1, 1, '#3a342e'); R(x - 1, y + 34, 3, 1, 'rgba(0,0,0,.08)'); } }
  // birds on the wing over the places that draw them
  for (const Bd of (prov.birds || [])) {
    if (!inView(Bd.x, Bd.y, 60) || !wildSeen(Bd.x, Bd.y)) continue;
    if (Bd.kind === 'kestrel') {                 // it hangs on the wind, slides a little way, hangs again; now and then it drops
      const cyc = (T * 0.12 + Bd.x) % 3, slide = Math.floor(T * 0.12 + Bd.x), hx = Math.round(Bd.x + (wildHash(slide, Bd.y, 692) - 0.5) * Bd.r * 2), stoop = cyc > 2.7 ? (cyc - 2.7) / 0.3 : 0, hy = Math.round(Bd.y + (wildHash(Bd.x, slide, 693) - 0.5) * 12 + stoop * 20), fl = stoop ? 0 : Math.sin(T * 22) > 0 ? 1 : 0;
      R(hx - 2, hy - fl, 2, 1, '#a8643a'); R(hx + 1, hy - fl, 2, 1, '#a8643a'); R(hx, hy, 1, 2, '#8a4a2a'); R(hx, hy + 2, 1, 1, '#3a2a22'); R(hx - 1, hy + 22 - stoop * 20, 3, 1, 'rgba(0,0,0,.12)');
      continue;
    }
    if (Bd.kind === 'starling') {                // a flock that moves as one thing, stretching and folding
      const cx = Bd.x + Math.cos(T * 0.23 + Bd.y) * Bd.r, cy = Bd.y + Math.sin(T * 0.31 + Bd.x) * Bd.r * 0.5, sq = 0.6 + 0.4 * Math.sin(T * 0.5 + Bd.x);
      for (let i = 0; i < Bd.n; i++) { const an = T * 1.1 + i * 0.7, x = Math.round(cx + Math.cos(an + Math.sin(T * 0.4 + i) * 0.8) * (5 + (i % 5) * 2.4) * (1.6 - sq)), y = Math.round(cy + Math.sin(an * 1.3 + i) * (3 + (i % 4) * 1.6) * sq); R(x, y, 1, 1, '#1c1614'); if (i % 3 === 0) R(x + 1, y, 1, 1, '#1c1614'); }
      R(Math.round(cx) - 4, Math.round(cy) + 24, 9, 2, 'rgba(0,0,0,.07)');
      continue;
    }
    if (Bd.kind === 'duck') {                    // a skein in a line or a V, down the lake and back
      const ph = T * 0.11 + Bd.x, cx = Bd.x + Math.sin(ph) * Bd.r, d = Math.cos(ph) > 0 ? 1 : -1, mid = (Bd.n - 1) / 2;
      for (let i = 0; i < Bd.n; i++) { const x = Math.round(cx - d * Math.abs(i - mid) * 4), y = Math.round(Bd.y + (i - mid) * 3 + Math.sin(T * 0.7 + i) * 1), fl = Math.sin(T * 12 + i * 1.3) > 0 ? 1 : 0; R(x - 1, y - fl, 1, 1, '#5a4a3a'); R(x + 1, y - fl, 1, 1, '#5a4a3a'); R(x, y, 1, 1, '#3a2a22'); R(x + d, y, 1, 1, '#2f6a3a'); R(x, y + 12, 2, 1, 'rgba(0,20,40,.12)'); }
      continue;
    }
    for (let i = 0; i < Bd.n; i++) {
      const sp = Bd.kind === 'eagle' ? 0.25 : Bd.kind === 'gull' ? 0.6 : Bd.kind === 'swallow' ? 1.7 : Bd.kind === 'heron' ? 0.14 : 0.8, an = T * sp * (i % 2 ? -1 : 1) + i * 2.1 + Bd.x, r = Bd.r * (0.7 + (i % 3) * 0.2);
      const x = Math.round(Bd.x + Math.cos(an) * r), y = Math.round(Bd.y + Math.sin(an) * r * 0.5), flap = Math.sin(T * (Bd.kind === 'eagle' ? 2 : Bd.kind === 'heron' ? 3 : Bd.kind === 'swallow' ? 14 : 7) + i) > 0 ? 1 : 0, c = Bd.kind === 'gull' ? '#f4f4f0' : Bd.kind === 'eagle' ? '#4a3a2a' : Bd.kind === 'swallow' ? '#2a3a5a' : Bd.kind === 'heron' ? '#c8ccd0' : '#1c1614', w = Bd.kind === 'eagle' || Bd.kind === 'heron' ? 4 : 2;
      R(x - w, y - flap, w, 1, c); R(x + 1, y - flap, w, 1, c); R(x, y, 1, 1, c); if (Bd.kind === 'eagle') { R(x - w - 1, y - flap - 1, 1, 1, c); R(x + w + 1, y - flap - 1, 1, 1, c); R(x, y - 1, 1, 1, '#e8e2d2'); }
      R(x - 1, y + 14, 3, 1, 'rgba(0,0,0,.12)');
    }
  }
}

// The town. It is drawn live, as what stands about it is. A wall with towers and a gate wherever a road comes in;
// inside, two great streets crossing at the forum, the baths, houses in rows, and in the south-west corner your own
// school under its red flag. (The arena and the temple are outside the walls: see drawOutPlace.)
// (The school's stables stand in its own yard, inside the walls: see yard.js. Nothing of them is out here.)
// The foot of an arch is the very spot where traffic shrinks away into
// the town. The gates on the side roads are narrower than the others.
function provTownGate(R, gate) {
  const { x, y } = gate, w = gate.ax === 'x' ? 3 : 5, high = y < WILD.TOWN.y ? 8 : 10;
  R(x - w, y - high + 1, 2 * w + 1, high, '#89735a'); R(x - w, y - high + 1, 2, high, '#d5bd91');
  R(x - w, y - high, 2 * w + 1, 2, '#c3aa82'); R(x - w, y - high, 2 * w + 1, 1, '#f5e0b0');
  for (let i = -w; i <= w; i += 2) { R(x + i, y - high - 2, 1, 2, '#c4ac85'); R(x + i, y - high - 2, 1, 1, '#f6e4b8'); }
  R(x - w, y - high + 2, 2 * w + 1, 1, '#705139');
  R(x - 3, y - 4, 7, 5, '#ccb48a'); R(x - 2, y - 5, 5, 2, '#f0d5a0');
  R(x - 2, y - 3, 5, 4, '#362319'); R(x - 1, y - 4, 3, 2, '#241915');
  R(x - 1, y, 4, 1, '#764e30'); R(x, y - 6, 1, 2, '#ffe5a9');
  for (const dx of [-3, 3]) { R(x + dx, y - 3, 1, 4, dx < 0 ? '#efdaac' : '#a58c68'); R(x + dx, y - 4, 1, 1, '#876442'); }
  if (w > 3) for (const dx of [-5, 4]) { R(x + dx, y - high + 3, 2, 4, '#9b2c20'); R(x + dx, y - high + 3, 2, 1, '#eaad49'); }
}
// A vent belongs to a roof. The pale steam is from the hot room of the baths.
const TOWN_HEARTHS = [[-20, 2], [-9, -23], [13, 2, true]];
function provTownBlocks(R, tx, ty, tr, lit) {
  const X0 = tx - 44, X1 = tx + 19, Y0 = ty - 26, Y1 = ty + 12, W = X1 - X0, hv = q => wildHash(q, 77, 1400);
  const P = (x, y, w, h, c) => R(tx + x, ty + y, w, h, c);
  const stone = lit ? '#827263' : '#b8a286', light = lit ? '#bcac8d' : '#eddbb8', shade = lit ? '#59494a' : '#8b775f', dark = '#513d2e', slit = lit ? '#ffdb60' : '#46322a';
  const tower = (x, y) => {
    P(x - 1, y + 11, 9, 2, 'rgba(45,27,13,.29)'); P(x, y, 7, 12, stone); P(x, y, 2, 11, light); P(x + 5, y, 2, 11, shade);
    P(x - 1, y, 9, 1, '#f7e8c4'); P(x, y + 1, 7, 1, '#998065');
    for (let i = 0; i < 7; i += 2) { P(x + i, y - 2, 1, 2, stone); P(x + i, y - 2, 1, 1, light); }
    P(x + 3, y + 3, 2, 4, lit ? '#543326' : '#9f8769'); P(x + 3, y + 3, 1, 3, slit); P(x + 2, y + 6, 3, 1, light);
    P(x + 1, y + 8, 2, 1, stone); P(x + 4, y + 9, 2, 1, '#a68c69'); P(x, y + 10, 7, 1, '#cdb893'); P(x, y + 11, 7, 1, '#776146');
  };
  const wall = (y, h) => {
    P(-46, y, 67, h, stone); P(-46, y + h - 1, 67, 1, shade);
    for (let j = 1; j < h - 1; j += 2) for (let i = -45 + (j & 2); i < 19; i += 5) {
      P(i, y + j, 3, 1, hv(i + 80 * j) > 0.5 ? '#cbb799' : '#aa9475'); P(i + 3, y + j, 1, 1, '#9c8568');
    }
    P(-46, y - 1, 67, 1, light); P(-46, y, 67, 1, '#927b5c');
    for (let i = -46; i < 20; i += 4) { P(i, y - 3, 2, 2, '#cdb693'); P(i, y - 3, 2, 1, '#fae6bf'); P(i + 2, y - 2, 1, 1, shade); }
  };
  // Warm plaster on the sunny side. Each ridge throws a dark line
  // over the door. The smaller houses against the walls have thatch.
  const house = (x, y, w, i) => {
    const straw = i >= 60, wc = ['#ead5a6', '#fff0d1', '#e6c896', '#f2dfb9'][Math.floor(hv(i) * 4)];
    const roof = straw ? '#a48046' : ['#ad4025', '#c35530', '#a14123', '#b8482a'][Math.floor(hv(i + 40) * 4)];
    R(x, y + 4, w + 1, 1, 'rgba(64,37,19,.31)'); R(x, y, w, 4, lit ? '#ac8c70' : wc); R(x + w - 1, y, 1, 4, lit ? '#735042' : '#aa8d66');
    R(x, y, w, 1, lit ? '#754833' : '#c69768'); R(x + 1, y + 2, 1, 2, '#4b2c1e');
    if (lit && hv(i + 120) > 0.22) {
      R(x + w - 3, y, 3, 3, '#774331'); R(x + w - 2, y + 1, 1, 2, '#ffae32'); R(x + w - 2, y + 1, 1, 1, '#fff08e');
    } else R(x + w - 2, y + 1, 1, 1, dark);
    R(x - 1, y - 1, w + 2, 1, '#642f22'); R(x - 1, y - 3, w + 2, 2, roof);
    R(x, y - 4, w, 1, straw ? '#d7b66a' : '#e7864c'); R(x + w, y - 3, 1, 2, straw ? '#8a6a3a' : '#8d3020');
    for (let k = 0; k < w - 1; k += 3) R(x + k, y - 3, 1, 2, straw ? '#c39e5e' : '#d96838');
  };
  const tree = (x, y) => {
    P(x, y - 2, 1, 3, dark); P(x - 1, y - 5, 3, 4, '#264528'); P(x, y - 7, 1, 5, '#56823a'); P(x - 1, y - 5, 1, 3, '#759944');
  };
  P(-44, -26, 63, 38, lit ? '#9a816a' : '#cdbfa0'); wall(-28, 5);
  // Worn flagstones on the two streets meet by the forum.
  P(-44, -2, 64, 5, lit ? '#897365' : '#b3a688'); P(-2, -24, 5, 37, lit ? '#897365' : '#b3a688');
  for (let x = -43; x < 16; x += 4) { P(x, -1, 3, 1, '#d8cbae'); P(x + 2, 1, 2, 1, '#a39678'); }
  for (let y = -22; y < 9; y += 4) { P(-1, y, 1, 3, '#d8cbae'); P(1, y + 1, 1, 2, '#a39678'); }
  // The aqueduct pours into a stone basin under the north wall.
  P(-36, -31, 4, 10, shade); P(-35, -31, 2, 11, '#5092b9'); P(-35, -26, 1, 6, '#a3dbed');
  P(-38, -20, 8, 4, shade); P(-38, -20, 8, 1, light); P(-37, -19, 6, 2, '#407797'); P(-37, -19, 4, 1, '#95cee0');
  house(tx - 28, ty - 18, 6, 1); house(tx - 20, ty - 19, 7, 2); house(tx - 11, ty - 18, 6, 3);
  house(tx - 41, ty - 9, 6, 20); house(tx - 33, ty - 10, 6, 21); house(tx - 25, ty - 9, 5, 22);
  tree(-40, -14); tree(-18, -5); tree(-30, -15);
  // The forum. A row of columns in front of the shaded arcade, awnings
  // over two stalls and the statue and fountain between them.
  P(-16, -12, 13, 9, '#d8cbae'); P(-16, -12, 13, 4, '#73503e'); P(-17, -14, 15, 2, '#ab3e26'); P(-16, -15, 13, 1, '#de7640');
  for (let x = -16; x <= -4; x += 3) { P(x, -12, 1, 4, '#fff1d6'); P(x + 1, -11, 1, 3, '#bda17b'); }
  P(-16, -8, 13, 1, light); P(-11, -6, 3, 2, shade); P(-10, -9, 1, 4, '#ffefcd'); P(-10, -10, 1, 2, tr >= 3 ? '#ffcf4a' : '#ac7629');
  for (const x of [-16, -6]) { P(x, -5, 3, 2, '#84502d'); P(x, -6, 3, 2, x === -16 ? '#bc3222' : '#365578'); P(x + 1, -6, 1, 2, '#fff0c5'); }
  P(-9, -5, 3, 2, shade); P(-9, -5, 3, 1, '#529fc0');
  // The crowded east quarter and its granary.
  house(tx + 4, ty - 18, 6, 40); house(tx + 12, ty - 17, 5, 41);
  P(5, -12, 6, 8, lit ? '#886853' : '#edcf9d'); P(5, -9, 6, 1, '#b88863'); P(4, -14, 8, 2, '#a63826'); P(5, -15, 6, 1, '#db7343');
  for (const x of [6, 9]) { P(x, -11, 1, 2, slit); P(x, -7, 1, 2, dark); }
  P(12, -9, 4, 5, '#c3a37c'); P(12, -10, 5, 1, '#76482c'); P(13, -8, 1, 3, '#89613e'); tree(15, -10);
  house(tx - 24, ty + 7, 7, 30); house(tx - 9, ty + 7, 5, 32);
  // The tiled dome of the baths flanks the road to the south.
  P(6, 6, 11, 5, '#e6ce9e'); P(7, 7, 9, 3, shade); P(6, 5, 11, 1, '#843926'); P(7, 4, 9, 1, '#b9492a'); P(8, 3, 7, 1, '#cc6132'); P(9, 2, 5, 1, '#e48348');
  P(9, 3, 2, 1, '#f49552'); P(8, 4, 1, 1, '#df713f');
  for (let i = 7; i < 16; i += 3) { P(i, 6, 1, 4, light); P(i + 1, 7, 1, 2, slit); }
  for (const [x, y] of TOWN_HEARTHS) { P(x, y, 2, 3, '#83452d'); P(x, y, 1, 3, '#d59460'); P(x, y, 2, 1, dark); }
  // The red flag of the school flies over its own sand.
  P(-42, 3, 16, 7, '#d9b877'); P(-42, 3, 16, 2, '#9c3222'); P(-42, 3, 16, 1, '#d96838');
  P(-42, 5, 3, 5, '#e5cd9a'); P(-41, 6, 1, 4, lit ? '#ffcb55' : '#8a4a30'); P(-27, 5, 1, 5, shade);
  P(-34, 6, 1, 3, dark); P(-35, 6, 3, 1, dark);
  // The close wall hides the feet of the buildings behind it.
  P(-46, -29, 3, 42, stone); P(-46, -29, 1, 42, light); P(18, -29, 3, 42, stone); P(20, -29, 1, 42, shade);
  for (let y = -24; y < 10; y += 4) { P(-46, y, 2, 2, '#ffebc5'); P(18, y, 2, 2, '#e2ceb0'); }
  wall(11, 5);
  tower(-48, -31); tower(17, -31); tower(-48, 5); tower(17, 5); tower(-16, 5);
  // Outside the walls: the poor live against them. A few hovels with a patch of beans each, a hayrick, a well with its
  // sweep; none of it on a road. And the wall itself has stood a long time: darker courses, ivy, weeds at its foot.
  { const dry = (px, py) => { const k = wildTile(px, py); return k !== T_ROAD && k !== T_BRIDGE && k < T_WATER; };
    const hovel = (hx, hy, i) => { if (!dry(hx + 3, hy + 2) || !dry(hx + 3, hy + 8) || outPlot(hx + 3, hy + 4, 10)) return; house(hx, hy + 1, 5 + (i % 2), 60 + i);
      for (let q = 0; q < 3; q++) { R(hx - 1 + (i % 2 ? 8 : -7), hy + 2 + q * 2, 6, 1, q % 2 ? '#6a8a3e' : '#7a9a48'); } R(hx - 2 + (i % 2 ? 8 : -7), hy + 1, 8, 1, '#6b4f2c'); };
    hovel(X0 - 15, ty - 14, 0); hovel(X0 - 13, ty + 15, 1); hovel(X1 + 9, Y0 - 2, 2); hovel(tx - 2, Y1 + 12, 3); hovel(X0 + 6, Y1 + 13, 4);
    if (dry(X1 + 12, Y0 + 14) && !outPlot(X1 + 12, Y0 + 14, 10)) provBale(R, X1 + 13, Y0 + 16, true);
    if (dry(X0 - 8, Y1 + 9)) { const wx2 = X0 - 9, wy2 = Y1 + 8; R(wx2, wy2 + 3, 5, 1, 'rgba(0,0,0,.2)'); R(wx2, wy2, 4, 3, '#a39a84'); R(wx2, wy2, 4, 1, '#c9c2ae'); R(wx2 + 1, wy2 + 1, 2, 1, '#3a5a7a'); R(wx2 + 5, wy2 - 6, 1, 9, '#6b4f2c'); R(wx2 + 1, wy2 - 6, 7, 1, '#8a6a3a'); R(wx2 + 1, wy2 - 5, 1, 4, '#4a3620'); }      // the well, and its sweep
    for (let q = 0; q < W + 4; q += 3) { const hq = hv(q + 800); if (hq > 0.45) R(X0 - 2 + q, Y1 + 4 - (hq > 0.8 ? 1 : 0), 1, hq > 0.8 ? 2 : 1, hq > 0.7 ? '#6f9a48' : '#8aa652'); }                // weeds along the foot of the south wall
    for (const [ix, n] of [[X0 + 9, 5], [X1 - 14, 4], [tx - 30, 3]]) for (let q = 0; q < n; q++) { R(ix + (q % 2), Y1 + 3 - q, 2 - (q % 2 && q > 2 ? 1 : 0), 1, q % 2 ? '#3f7032' : '#4c8a3a'); }      // ivy climbing it
    for (let q = 0; q < Y1 - Y0; q += 4) { const hq = hv(q + 900); if (hq > 0.5) R(X1 + 2, Y0 + 2 + q, 1, 1, '#6f9a48'); if (hq < 0.4) R(X0 - 3, Y0 + 3 + q, 1, 1, '#8aa652'); }      // and along the side walls
  }
  for (const gate of townGates()) provTownGate(R, gate);
}
// A round of the long street takes as long as two of the short one.
// At each end they cross to the other side, pausing by the gates on
// the short street. The two streams pass the forum in turn.
const TOWN_COATS = ['#98332a', '#fff0d3', '#345875', '#965828', '#515d2a', '#733453'];
function provTownWalk(i, T) {
  const across = i < 4, start = across ? -39 : -20, length = across ? 52 : 22, half = across ? 56 : 28;
  const step = T * 4, u = (Math.floor(step) + i * 28 + (across ? 2 : 0)) % (2 * half), n = u % half, d = u < half ? 1 : -1;
  const pos = start + (d > 0 ? Math.min(n, length) : Math.max(0, length - n)), side = across ? 2 : 1;
  const lane = d * clamp(side - Math.max(0, n - length), -side, side);
  return { x: across ? pos : lane, y: across ? lane : pos, d, stride: n < length ? Math.floor(step * 1.5 + i) & 1 : 0 };
}
function provTownLife(R, T, tx, ty, lit) {
  const gust = prov.gustNow || 0, P = (x, y, w, h, c) => R(tx + x, ty + y, w, h, c);
  const flag = (x, y, c) => {
    const wind = provWind(tx + x, ty + y, T, gust) + gust * 0.4;
    P(x, y - 7, 1, 7, '#654428'); P(x, y - 8, 1, 1, '#f6bf54');
    if (wind < 0.06) { P(x + 1, y - 7, 2, 4, c); P(x + 2, y - 6, 1, 4, '#822322'); return; }
    const n = wind > 0.6 ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const wave = Math.sin(T * (wind > 0.6 ? 11 : 5) - i * 0.8 + x), py = y - 7 + (i && wave > 0 ? 1 : 0);
      P(x + 1 + i, py, 1, i === n - 1 ? 2 : 3, wave > 0.4 ? '#942220' : c); P(x + 1 + i, py, 1, 1, wave > 0.4 ? c : '#ef6243');
    }
  };
  // The fall of water into the basin and the jet in the forum.
  P(-35, -25 + Math.floor(T * 6 % 6), 1, 2, '#e3f5ff'); P(-35 + (Math.floor(T * 4) & 1), -19, 2, 1, '#daf1ea');
  const sp = Math.floor(T * 5) & 1; P(-8, -7 + sp, 1, 2 - sp, '#b9e4f4'); P(-8 - sp, -5, 1, 1, '#e7f5fa');
  // At practice a pair take turns at the post while the rest look on.
  if (!lit) {
    const home = (G.roster || []).filter(g => !g.away).length, sw = Math.floor(T * 2) & 1;
    for (let i = 0; i < Math.min(5, home - 2); i++) { P(-38 + i * 2, 5, 1, 1, '#e7b581'); P(-38 + i * 2, 6, 1, 1, i % 2 ? '#713926' : '#644831'); }
    for (let i = 0; i < Math.min(2, home); i++) {
      const d = i ? 1 : -1, strike = sw === i, x = -34 + d * (strike ? 2 : 3);
      P(x, 6, 1, 1, '#f6c48d'); P(x, 7, 1, 2, i ? '#27477d' : '#942226');
      P(x - d, strike ? 7 : 5, 1, 2, '#f8efd2');
    }
  }
  // Only the late walkers are abroad by lamplight.
  for (let i = 0; i < TOWN_COATS.length; i++) {
    if (lit && i !== 1 && i !== 5) continue;
    const { x, y, d, stride } = provTownWalk(i, T), left = x - ((i < 4 ? d > 0 : d < 0) ? 1 : 0);
    P(x - 1, y, 3, 1, 'rgba(45,23,9,.32)'); P(left, y - 3, 2, 1, '#4e3122');
    P(left, y - 2, 2, 2, TOWN_COATS[i]); P(x, y - 2, 1, 1, '#f7bc82'); P(left + stride, y, 1, 1, '#563721');
    if (lit) { const lamp = x + (x === left ? -1 : 1); P(lamp, y - 2, 1, 2, '#c16c26'); P(lamp, y - 2, 1, 1, '#ffef83'); }
    else if (i === 2) P(x - d, y - 2, 1, 1, '#c58c41');
  }
  flag(-29, 4, '#cb3322'); flag(20, -32, '#b62521'); flag(-45, 4, '#b62521');
  // Spears at the east gate. A lamp burns on each gate after sundown.
  for (const y of [-4, 6]) {
    P(23, y - 5, 1, 1, '#c1c7cc'); P(23, y - 4, 1, 1, '#e0a06a'); P(23, y - 3, 1, 3, '#95211a');
    P(24, y - 6, 1, 6, '#643921'); P(24, y - 7, 1, 1, '#e7e2d3'); P(22, y - 3, 1, 2, '#da9c37');
  }
  if (lit) for (const { x, y } of townGates()) for (const dx of [-3, 3]) {
    const f = Math.sin(T * 11 + x + dx) > 0 ? 1 : 0;
    R(x + dx, y - 3, 1, 2, '#60301a'); R(x + dx, y - 5 - f, 1, 2 + f, '#ff8d16'); R(x + dx, y - 4, 1, 1, '#fff8ab');
  }
}
// The first wisp comes straight out of the flue. Each one spreads and
// thins as it rises, lying low over the tiles when the wind is up.
function provTownSmoke(R, T, tx, ty, gust) {
  for (const [dx, dy, steam] of TOWN_HEARTHS) {
    const x = tx + dx, y = ty + dy, wind = Math.min(1, gust * 0.5 + provWind(x, y, T, gust) * (0.35 + 0.5 * gust));
    const n = steam ? 7 : 6;
    for (let i = 0; i < n; i++) {
      const u = (T * (steam ? 0.43 : 0.32) + i / n + (dx + 30) / 29) % 1;
      const w = 2 + Math.floor(u * (steam ? 5 : 3)), h = 2 + Math.floor(u * 2);
      const drift = u * (3 + 19 * wind + 3 * Math.sin(7 * u + i + dx)), rise = u * (steam ? 12 : 17) * (1 - wind * 0.6);
      const px = x + Math.round(drift) - (w >> 1) + 1, py = y - Math.round(rise) - h;
      R(px, py, w, h, 'rgba(' + (steam ? '251,248,239,' : '188,172,157,') + ((1 - u) * (steam ? 0.68 : 0.57)).toFixed(3) + ')');
      R(px, py, w - 1, 1, 'rgba(255,251,243,' + ((1 - u) * 0.46).toFixed(3) + ')');
    }
  }
}
// The masonry and roofs hold still. Keep them at the scale of the
// picture. The snow lies on them and the citizens walk over it.
function drawTown(ctx, T, R, tx, ty, tr, night, snow) {
  const X0 = tx - 44, X1 = tx + 19, Y0 = ty - 26, Y1 = ty + 12, W = X1 - X0, hv = q => wildHash(q, 77, 1400), lit = night > 0.3;
  // The ground about it. A town does not stand on a lawn: for a bowshot round the walls the grass is worn to earth by
  // carts, cattle and feet, raggedly, barest by the gates and greening again further off; stones lie where the masons
  // left them, and weeds have the foot of the wall.
  { const mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2 + 2, rx = W / 2 + 17, ry = (Y1 - Y0) / 2 + 13, bare = prov.landSe === 3 ? 1 - 0.6 * Math.min(1, (prov.white || 0) * 1.5) : 1;      // (under snow less of it shows)
    for (let dy = -ry; dy <= ry; dy++) {
      const k = 1 - (dy * dy) / (ry * ry); if (k <= 0) continue;
      const w = Math.round(rx * Math.sqrt(k) + (hv(dy + 500) - 0.5) * 8), cx = Math.round(mx + (hv(dy + 560) - 0.5) * 5), w2 = w - 7 - Math.floor(hv(dy + 620) * 5), w3 = w2 - 8 - Math.floor(hv(dy + 680) * 4);
      R(cx - w, my + dy, w * 2, 1, 'rgba(160,146,96,' + (0.26 * bare).toFixed(3) + ')');
      if (w2 > 0) R(cx - w2, my + dy, w2 * 2, 1, 'rgba(184,164,116,' + (0.34 * bare).toFixed(3) + ')');
      if (w3 > 0) R(cx - w3, my + dy, w3 * 2, 1, 'rgba(198,180,134,' + (0.32 * bare).toFixed(3) + ')');
    }
    for (let q = 0; q < 34; q++) { const an = hv(q + 700) * 6.283, rr = 0.72 + hv(q + 740) * 0.3, px = Math.round(mx + Math.cos(an) * rx * rr), py = Math.round(my + Math.sin(an) * ry * rr);
      if (px > X0 - 4 && px < X1 + 4 && py > Y0 - 6 && py < Y1 + 6) continue;
      if (q % 3 === 0) { R(px, py, 2, 1, '#a39a84'); R(px, py - 1, 1, 1, '#c9c2ae'); } else if (q % 3 === 1) { R(px, py, 1, 2, '#6f9a48'); R(px + 1, py + 1, 1, 1, '#8aa652'); } else R(px, py, 3, 1, 'rgba(120,100,60,.35)'); }
  }
  { const sn = prov.sunNow, dim = sn ? sn.a / 0.36 : 1, south = sn ? Math.round(sn.ky * 18) : 3, dx = sn ? Math.round(sn.kx * 15) : 4;
    if (south > 0) R(X0 - 1 + Math.min(0, dx), Y1 + 3, W + 3 + Math.abs(dx), south, 'rgba(0,0,0,' + (0.2 * dim).toFixed(3) + ')');
    if (dx) R(dx < 0 ? X0 - 2 + dx : X1 + 2, Y0 + 1, Math.abs(dx), Y1 - Y0 + 2 + south, 'rgba(0,0,0,' + (0.13 * dim).toFixed(3) + ')'); }
  const scale = typeof sceneKeeps === 'function' && sceneKeeps(ctx), ox = tx - 72, oy = ty - 44;
  if (scale) {
    let saved = prov.townWalls;
    if (!saved || saved.scale !== scale || saved.tr !== tr || saved.lit !== lit) {
      const [cv, c] = sceneKeep(124, 88, scale);
      provTownBlocks((x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x - ox, y - oy, w, h); }, tx, ty, tr, lit);
      saved = prov.townWalls = { cv, scale, tr, lit };
    }
    sceneLay(ctx, saved.cv, ox, oy, scale);
  } else provTownBlocks(R, tx, ty, tr, lit);
  if (snow > 0.03) { ctx.globalAlpha = snow; ctx.drawImage(townSnow(tx, ty, tr), ox, oy); ctx.globalAlpha = 1; }
  provTownLife(R, T, tx, ty, lit);
}

// ---------- the places under the walls ----------
// The arena, the temple, the record house and the tavern (OUT_PLACES, in wilds.js) stand outside the town, a bowshot
// from its east gate. Like the town they are drawn live, because they change: the arena is as great as the school's
// name has made the games (arenaLevel, in village.js: a pit, a ring of timber, an amphitheatre of stone, the great
// arena, and that arena dressed for the Emperor), full on a games week and barred in a month without any; your own
// shrine stands in the temple's precinct as you have built it; and the lamps are lit after dark.
// Each is drawn from its doorstep (p.x, p.y), which is where the column goes in. o: what the day is (games, shut,
// lit: lamps showing), and which arena (L) and shrine (shrine) stand.
function drawOutPlace(p, T, R, o) {
  const x = Math.round(p.x), y = Math.round(p.y) - 2, lit = !!o.lit, fl = Math.sin(T * 11 + x) > 0 ? 1 : 0, hv = q => wildHash(q, x, 1700);
  const torch = (qx, qy) => { R(qx, qy - 3, 1, 4, '#3a2a1c'); if (lit) { R(qx, qy - 5 - fl, 1, 2 + fl, '#f5c04a'); R(qx, qy - 6 - fl, 1, 1, '#fff0b0'); } };
  const flag = (fx, fy, c, h) => { const g0 = prov.gustNow || 0, bl = provWind(fx, fy, T, g0) + g0 * 0.4; R(fx, fy - (h || 7), 1, h || 7, '#5a4326');
    if (bl < 0.06) { R(fx + 1, fy - (h || 7), 2, 4, c); return; }
    const wv = Math.sin(T * (bl > 0.6 ? 11 : 5) + fx) > 0 ? 1 : 0; R(fx + 1, fy - (h || 7) + wv, 3, 3, c); R(fx + 4, fy - (h || 7) + 1 - wv + 1, 2, 2, shade(c, 0.85)); };
  // The ground about it: worn to earth by feet and carts, raggedly, as it is round the town.
  { const rx = p.w / 2 + 5, ry = p.h / 2 + 4, mx = x, my = y - p.h / 2 + 5, bare = prov.landSe === 3 ? 1 - 0.6 * Math.min(1, (prov.white || 0) * 1.5) : 1;
    for (let dy = -ry; dy <= ry; dy++) {
      const k = 1 - (dy * dy) / (ry * ry); if (k <= 0) continue;
      const w = Math.round(rx * Math.sqrt(k) + (hv(dy + 500) - 0.5) * 6), cx = Math.round(mx + (hv(dy + 560) - 0.5) * 4), w2 = w - 5 - Math.floor(hv(dy + 620) * 4);
      R(cx - w, my + dy, w * 2, 1, 'rgba(160,146,96,' + (0.3 * bare).toFixed(3) + ')');
      if (w2 > 0) R(cx - w2, my + dy, w2 * 2, 1, 'rgba(190,170,122,' + (0.4 * bare).toFixed(3) + ')');
    } }
  if (p.key === 'arena') {
    // ----- the arena -----
    const L = o.L, K = [[18, 8, 0], [22, 10, 3], [26, 12, 6], [31, 14, 9], [31, 14, 9]][L], rx = K[0], ry = K[1], wh = K[2], cy = y - wh - ry - 1;
    const purple = '#7a2a8a', gold = '#e8b545';
    const hw = (dy, a, b) => Math.round(a * Math.sqrt(Math.max(0, 1 - (dy * dy) / (b * b + 0.4))));
    const ring = (a, b, far, near, oy) => { for (let dy = -b; dy <= b; dy++) { const w = hw(dy, a, b); R(x - w, cy + dy + (oy || 0), w * 2 + 1, 1, dy < 0 ? far : near); } };
    const on = (an, k) => [x + Math.cos(an) * rx * k, cy + Math.sin(an) * ry * k];
    if (L === 0) {
      // the village pits: a hole dug in a field, the earth thrown up round it for people to stand on, and a rail
      ring(rx, ry, 'rgba(0,0,0,.2)', 'rgba(0,0,0,.2)', 2);
      ring(rx, ry, '#86a658', '#6a8a44'); ring(rx - 4, ry - 2, '#a68c5a', '#8f7748'); ring(rx - 8, ry - 4, '#cfae6f', '#d6b87c');
      for (let q = 0; q < 16; q++) { const [sx, sy] = on(q / 16 * 6.283 + 0.3, 0.62); if (Math.abs(sx - x) < 3 && sy > cy) continue; R(sx, sy - 1, 1, 2, '#5e4426'); }      // the rail, on its posts
      R(x - 3, cy + ry - 1, 6, y - cy - ry + 3, '#b59a64');                                                    // the track down to it from the road
      R(x - rx - 9, cy + 1, 7, 4, '#d8cca8'); R(x - rx - 9, cy + 1, 7, 1, '#efe6cf'); R(x - rx - 6, cy - 1, 1, 2, '#5a4326'); R(x - rx - 7, cy + 3, 2, 2, '#3a2a1c');      // the tent where the men wait
      R(x + rx + 3, cy + 3, 6, 3, '#8a6a3a'); R(x + rx + 3, cy + 2, 6, 1, '#a8834a'); R(x + rx + 4, cy + 5, 2, 2, '#3a2a1c');                                          // and a cart
    } else if (L === 1) {
      // a ring of timber: a palisade, with benches inside it
      ring(rx, ry, 'rgba(0,0,0,.22)', 'rgba(0,0,0,.22)', wh + 1);
      for (let dy = 0; dy <= ry; dy++) { const w = hw(dy, rx, ry); R(x - w, cy + dy + 1, w * 2 + 1, wh, dy % 2 ? '#6b4f2c' : '#7a5a34'); }
      ring(rx, ry, '#a8834a', '#8a6a3a'); ring(rx - 3, ry - 1, '#c9a763', '#a8894f'); ring(rx - 6, ry - 3, '#8a6a3a', '#7a5a34'); ring(rx - 9, ry - 4, '#cfae6f', '#d6b87c');
      for (let q = -rx + 2; q < rx - 1; q += 3) R(x + q, cy + hw(0, 1, 1) + ry - Math.round((q * q) / (rx * rx) * ry) + 1, 1, wh, '#5e4426');      // its posts
      R(x - 3, y - wh - 1, 7, wh + 1, o.shut ? '#5e4426' : '#2a1a12'); R(x - 4, y - wh - 2, 9, 1, '#94703f');
      if (!o.shut) { flag(x - rx + 2, cy - ry + 3, o.games ? '#c23b2e' : '#c9a21e'); flag(x + rx - 3, cy - ry + 3, o.games ? '#c23b2e' : '#c9a21e'); }
    } else {
      // stone: an amphitheatre, and then the great arena, its wall in arcades below the seats
      const rim = L === 2 ? '#cfc4a4' : '#e0d6c4', face = L === 2 ? '#b8ab8c' : '#c9bca8', deep = L === 2 ? '#8f846e' : '#a39a84';
      ring(rx + 1, ry, 'rgba(0,0,0,.22)', 'rgba(0,0,0,.22)', wh + 2);
      for (let dy = 0; dy <= ry; dy++) { const w = hw(dy, rx, ry); R(x - w, cy + dy + 1, w * 2 + 1, wh, face); }                    // the wall, following the curve of the seats
      for (let q = -rx + 1; q <= rx - 1; q++) { const dy = Math.round(ry * Math.sqrt(Math.max(0, 1 - (q * q) / (rx * rx)))), top = cy + dy + 1;
        if ((q + rx) % 4 < 2) { R(x + q, top + 1, 1, wh > 7 ? 3 : wh - 2, '#3a2e24'); if (wh > 7) R(x + q, top + 5, 1, wh - 6, '#3a2e24'); }      // its arches: one row, and two in the great arena
        if (L === 4 && (q + rx) % 8 === 6) R(x + q, top, 1, 4, purple); }
      for (let q = -rx; q <= rx; q++) { const dy = Math.round(ry * Math.sqrt(Math.max(0, 1 - (q * q) / (rx * rx)))); R(x + q, cy + dy + wh, 1, 1, deep); }
      ring(rx, ry, rim, shade(rim, 0.92)); ring(rx - 3, ry - 1, '#b8a888', '#a89a7c'); ring(rx - 6, ry - 3, shade(rim, 0.97), shade(rim, 0.88)); ring(rx - 9, ry - 4, '#b8a888', '#a89a7c');
      ring(rx - 12, ry - 6, '#5a4a3a', '#5a4a3a'); ring(rx - 13, ry - 7, '#d9b877', '#cfae6f');                                         // the wall round the sand, and the sand
      if (L >= 3 && !o.shut) for (let q = -rx + 3; q <= rx - 3; q++) { const dy = -Math.round((ry - 1) * Math.sqrt(Math.max(0, 1 - (q * q) / (rx * rx)))); R(x + q, cy + dy, 1, 3, L === 4 ? ((q + rx) % 4 < 2 ? purple : gold) : (q + rx) % 4 < 2 ? '#e8dcc0' : '#c23b2e'); }      // the awning, drawn out over the far seats
      R(x - 4, y - wh, 9, wh + 1, face); R(x - 3, y - wh + 1, 7, wh, o.shut ? '#5e4426' : '#2a1a12'); R(x - 4, y - wh - 1, 9, 1, rim); if (L >= 3) { R(x - 3, y - wh - 2, 7, 1, rim); R(x - 1, y - wh - 3, 3, 1, rim); R(x, y - wh - 3, 1, 1, L === 4 ? gold : rim); }      // the gate
      if (o.shut) { R(x, y - wh + 1, 1, wh, '#3a2a1c'); R(x - 3, y - 4, 7, 1, '#8a6a3a'); }
      if (L === 4) { R(x - 6, y - wh, 2, wh, purple); R(x + 5, y - wh, 2, wh, purple); R(x - 2, y, 5, 2, purple); }                    // the Emperor's colours at the gate, and purple laid on the step
      if (!o.shut) for (const q of L === 2 ? [-rx + 2, rx - 3] : [-rx + 2, -Math.round(rx / 2), Math.round(rx / 2) - 1, rx - 3]) flag(x + q, cy - Math.round(ry * Math.sqrt(Math.max(0, 1 - (q * q) / (rx * rx)))) + 2, L === 4 ? (o.games ? gold : purple) : o.games ? '#c23b2e' : '#c9a21e', 6);
      if (L >= 3) for (const sx of [-10, 9]) { R(x + sx, y - 1, 2, 2, '#a39d8a'); R(x + sx, y - 5, 2, 4, L === 4 ? gold : '#d9d2bd'); R(x + sx, y - 6, 2, 1, L === 4 ? '#fff0b0' : '#e4ddc8'); }      // a statue to either side of the gate
    }
    // What is in it. On a games week the seats fill (the bank of a pit holds few; the great arena, the town) and two
    // men fight on the sand; on other days a man rakes it. In a month without games nothing stirs.
    if (!o.shut) {
      const sand = L === 0 ? 0.3 : L === 1 ? 0.3 : 0.4;
      if (o.games) {
        for (let q = 0, n = [22, 46, 80, 130, 130][L]; q < n; q++) { const an = hv(q + 40) * 6.283, k = (L === 0 ? 0.8 : L >= 3 ? 0.66 : 0.62) + hv(q + 90) * (L === 0 ? 0.17 : L >= 3 ? 0.3 : 0.33), [sx, sy] = on(an, k), up = Math.sin(T * 3 + an * 2) > 0.8 ? 1 : 0; R(sx, sy - up, 1, 1, ['#8a2a20', '#2f6db8', '#e8dcc0', '#c9a21e', '#3f7a5a', '#f1ead8'][q % 6]); }
        const sw = Math.sin(T * 5) > 0 ? 1 : 0; R(x - 2 + sw, cy - 1, 1, 2, '#d9a57c'); R(x - 2 + sw, cy, 1, 1, '#8a2a20'); R(x + 1 - sw, cy - 1, 1, 2, '#d9a57c'); R(x + 1 - sw, cy, 1, 1, '#2f5a8a'); if (sw) R(x - 1, cy - 1, 2, 1, '#c1c7cc');
      } else if (o.night < 0.5) { const u = (T * 0.05) % 2, k = u < 1 ? u : 2 - u, off = clamp((o.night - 0.3) / 0.2, 0, 1), [sx, sy] = on(0, ((k * 2 - 1) * (1 - off) + off) * sand);      // (at dusk he makes for the edge of it, and is gone when he gets there)
        R(sx, sy - 2, 1, 2, '#d9a57c'); R(sx, sy - 1, 1, 1, '#8a6a4a'); R(sx + (u < 1 ? 1 : -1), sy, 2, 1, '#6b4f2c'); }
      if (o.games) for (let i = 0; i < 7; i++) { R(x - 10 + i * 3, y - wh - 4 - (i === 3 ? 1 : 0), 3, 1, '#3a2a1c'); R(x - 9 + i * 3, y - wh - 3 - (i === 3 ? 1 : 0), 2, 1 + (Math.sin(T * 5 + i) > 0 ? 1 : 0), ['#c23b2e', '#e3b04a', '#2f6db8'][i % 3]); }      // bunting over the gate
    }
    if (L >= 2) { torch(x - 7, y - 1); torch(x + 7, y - 1); }
    if (o.works) { const kx = x + rx - 2, ky = y, sw = Math.round(Math.sin(T * 0.6) * 2); R(kx, ky - 30, 1, 30, '#6b4f2c'); R(kx - 12, ky - 30, 13, 1, '#7a5a34'); R(kx - 11 + sw, ky - 29, 1, 9, '#3a2a1c'); R(kx - 12 + sw, ky - 20, 3, 2, '#d8cca8'); for (let q = 0; q < 4; q++) { R(x - rx + 3 + q * 8, y - 12, 1, 12, '#8a6a3a'); if (q < 3) { R(x - rx + 3 + q * 8, y - 8, 8, 1, '#a8834a'); R(x - rx + 3 + q * 8, y - 4, 8, 1, '#a8834a'); } } }      // a greater arena going up: a crane, swinging a block, and scaffolding against the wall
  } else if (p.key === 'patrons') {
    // ----- the temple: marble on a podium, six columns across its front, gold at the gable -----
    R(x - 11, y + 1, 26, 2, 'rgba(0,0,0,.2)');
    R(x - 12, y - 3, 24, 4, '#c9c2ae'); R(x - 12, y - 3, 24, 1, '#e4ddc8'); R(x + 11, y - 3, 1, 4, '#a39d8a');                              // the podium
    for (let q = 0; q < 3; q++) { R(x - 5 - q, y - 2 + q, 10 + q * 2, 1, q % 2 ? '#d8d2c0' : '#efe9da'); }                                  // its steps
    R(x - 10, y - 14, 20, 11, '#b8b09a'); R(x - 2, y - 11, 4, 8, '#3a2416'); R(x - 2, y - 12, 4, 1, '#e3b04a'); if (lit) R(x - 1, y - 7, 2, 3, '#f5c04a');      // the cella, its bronze door, and the lamp within
    for (let q = 0; q < 6; q++) { const cx = x - 10 + q * 4 - (q > 2 ? 1 : 0) + (q > 2 ? 0 : 0); if (q === 2 || q === 3) { R(x - 10 + (q === 2 ? 7 : 12), y - 14, 2, 11, '#f1ecdc'); R(x - 10 + (q === 2 ? 8 : 13), y - 14, 1, 11, '#cfc8b4'); continue; } R(cx, y - 14, 2, 11, '#f1ecdc'); R(cx + 1, y - 14, 1, 11, '#cfc8b4'); }
    R(x - 11, y - 15, 22, 1, '#efe9da'); R(x - 11, y - 4, 22, 1, '#e4ddc8');
    R(x - 11, y - 22, 22, 6, '#b5522e'); R(x - 11, y - 22, 22, 1, '#d06a3e'); for (let q = 1; q < 22; q += 3) R(x - 11 + q, y - 21, 1, 5, '#9a4228');     // the roof, tiled, running back from the gable
    for (let q = 0; q < 5; q++) R(x - 11 + q * 2, y - 16 - q, 22 - q * 4, 1, q % 2 ? '#ebe5d2' : '#e2dbc6');                                // the pediment
    R(x - 1, y - 22, 2, 2, '#e8b545'); R(x - 12, y - 16, 1, 1, '#e8b545'); R(x + 11, y - 16, 1, 1, '#e8b545'); R(x - 3, y - 18, 6, 1, '#c9a763');
    torch(x - 8, y + 1); torch(x + 8, y + 1);
    for (const sx of [-16, 14]) { R(x + sx, y - 2, 1, 3, '#4a3320'); R(x + sx - 1, y - 9, 3, 7, '#2f5234'); R(x + sx, y - 11, 1, 2, '#3f6844'); }       // a cypress to either side
    // your shrine in the precinct: an altar, then a little house for the god, then a greater one with gold on it
    { const l = o.shrine | 0, sx = x + 19, sy = y + 1;
      if (l === 1) { R(sx, sy - 4, 4, 4, '#d8d2c0'); R(sx - 1, sy - 5, 6, 1, '#f0ebde'); R(sx + 1, sy - 7 - fl, 2, 2 + fl, '#e2702a'); }
      else if (l >= 2) { const w2 = l === 2 ? 6 : 8, h2 = l === 2 ? 6 : 8; R(sx, sy - h2, w2, h2, '#e8e2d2'); R(sx + 1, sy - h2 + 2, w2 - 2, h2 - 2, '#3a2a1c'); R(sx, sy - h2 + 2, 1, h2 - 2, '#f8f4ea'); R(sx + w2 - 1, sy - h2 + 2, 1, h2 - 2, '#c9c2ae');
        for (let q = 0; q < 3; q++) R(sx - 1 + q, sy - h2 - q, w2 + 2 - q * 2, 1, q ? '#efe9da' : '#d8d2c0'); R(sx + (w2 >> 1) - 1, sy - h2 - 4, 2, 2, l === 3 ? '#e8b545' : '#d8d2c0'); R(sx + (w2 >> 1) - 1, sy - 3 - fl, 2, 2 + fl, '#e2702a'); }
      if (o.shrineWork) for (let q = 0; q < 2; q++) { R(sx - 1 + q * 8, sy - 10, 1, 10, '#8a6a3a'); R(sx - 1, sy - 7 + q * 4, 9, 1, '#a8834a'); } }
  } else if (p.key === 'chronicle') {
    // ----- the record house: grey stone under a dome, and the stone by its door where the names are cut -----
    R(x - 11, y + 1, 26, 2, 'rgba(0,0,0,.2)');
    R(x - 12, y - 11, 24, 12, '#d6d0c0'); R(x - 12, y - 11, 1, 12, '#e8e2d2'); R(x + 10, y - 11, 2, 12, '#b8b2a2'); R(x - 12, y, 24, 1, '#a8a292');
    for (let q = 0; q < 12; q += 3) R(x - 11 + hv(q) * 18, y - 9 + q % 8, 3, 1, '#c8c2b2');
    R(x - 13, y - 13, 26, 2, '#8f97a0'); R(x - 13, y - 13, 26, 1, '#aab2ba');                                                               // the cornice
    for (let dy = -7; dy <= 0; dy++) { const w = Math.round(9 * Math.sqrt(1 - (dy * dy) / 56)); R(x - w, y - 13 + dy, w * 2, 1, dy < -4 ? '#b8c0c8' : '#a0a8b0'); if (w > 3) R(x - w + 1, y - 13 + dy, 3, 1, '#ccd4da'); if (w > 2) R(x + w - 2, y - 13 + dy, 2, 1, '#7d858e'); }      // the dome
    R(x - 1, y - 22, 2, 2, '#e3b04a');
    R(x - 3, y - 8, 6, 9, '#5a4326'); R(x - 2, y - 7, 4, 8, '#3a2416'); R(x - 3, y - 9, 6, 1, '#8f97a0'); if (lit) R(x - 1, y - 4, 2, 3, '#f5c04a');
    for (const q of [-9, 6]) { R(x + q, y - 8, 3, 4, '#3a2e24'); R(x + q, y - 8, 3, 1, '#8a7a5a'); if (lit) R(x + q + 1, y - 7, 1, 2, '#f5c04a'); }
    R(x - 4, y + 1, 8, 1, '#b8b2a2');
    R(x + 15, y - 7, 4, 8, '#c9c2ae'); R(x + 15, y - 7, 1, 8, '#e4ddc8'); R(x + 15, y - 8, 4, 1, '#e4ddc8'); for (let q = 0; q < 3; q++) R(x + 16, y - 5 + q * 2, 2, 1, '#8a8478');      // the stone of names
    torch(x - 6, y + 1);
  } else {
    // ----- the tavern: timber and plaster under brown tile, a vine over its yard, and its sign out -----
    R(x - 11, y + 1, 26, 2, 'rgba(0,0,0,.2)');
    R(x - 12, y - 9, 22, 10, '#e2d2a8'); R(x - 12, y - 9, 1, 10, '#f0e2bc'); R(x + 8, y - 9, 2, 10, '#c4b48c'); R(x - 12, y, 22, 1, '#b8a67c');
    for (const q of [-12, -5, 3, 9]) R(x + q, y - 9, 1, 10, '#5a3c20'); R(x - 12, y - 5, 22, 1, '#5a3c20');                                 // its timbers
    R(x - 13, y - 16, 24, 7, '#7a5232'); R(x - 13, y - 16, 24, 1, '#9a6a42'); for (let q = 0; q < 24; q += 3) R(x - 13 + q, y - 15, 1, 6, '#684428'); R(x - 13, y - 13, 24, 1, '#9a6a42'); R(x - 13, y - 10, 24, 1, '#55361e');
    R(x + 4, y - 20, 3, 5, '#8f8a84'); R(x + 4, y - 20, 3, 1, '#b5b0a8');                                                                    // the chimney
    R(x - 2, y - 6, 4, 7, '#5a4326'); R(x - 1, y - 5, 2, 6, lit ? '#f5c04a' : '#3a2416');
    for (const q of [-9, 5]) { R(x + q, y - 8, 2, 2, lit ? '#f5c04a' : '#3a2e24'); R(x + q, y - 4, 2, 3, lit ? '#ffd98a' : '#3a2e24'); }
    R(x - 5, y - 9, 1, 3, '#3a2a1c'); R(x - 7, y - 6, 4, 4, '#8a2a20'); R(x - 6, y - 5, 2, 2, '#e3b04a');                                    // the sign
    R(x + 11, y - 9, 1, 10, '#5a3c20'); R(x + 18, y - 9, 1, 10, '#5a3c20'); R(x + 10, y - 10, 10, 1, '#5a3c20'); for (let q = 0; q < 9; q += 2) R(x + 10 + q, y - 11 + (q % 4 ? 0 : 1), 2, 2, prov.landSe === 3 ? '#6b5a3a' : prov.landSe === 2 ? '#a8742a' : '#4c7f38');      // the vine, on its poles
    R(x + 12, y - 2, 6, 1, '#8a6a3a'); R(x + 12, y - 1, 1, 2, '#5a4326'); R(x + 17, y - 1, 1, 2, '#5a4326');                                // a table under it
    R(x - 17, y - 4, 4, 5, '#7a5a2a'); R(x - 17, y - 4, 4, 1, '#3a2a1c'); R(x - 17, y - 2, 4, 1, '#3a2a1c'); R(x - 16, y - 7, 3, 3, '#7a5a2a'); R(x - 16, y - 7, 3, 1, '#3a2a1c');      // barrels by the wall
    torch(x + 2, y - 1);
  }
}
// What each of them shows this week.
function outLook(p) {
  const key = p.key, W = (G && G.works) || {};
  return { L: typeof arenaLevel === 'function' ? arenaLevel() : 2, games: isGamesDay(), shut: key === 'arena' && arenaShut(), shrine: (G.fac && G.fac.shrine) | 0, works: key === 'arena' && (W.arena !== undefined || arenaShut()), shrineWork: W.shrine !== undefined };
}
// All four, on the map: each with the snow that lies on it in winter (provSnowCap), and its lamps after dark.
function drawOutPlaces(ctx, T, R, inView, night, lamps, snowOn) {
  if (typeof arenaRaised === 'function') arenaRaised();
  for (const p of OUT_PLACES) {
    if (!inView(p.x, p.y - p.h / 2, 60)) continue;
    const o = Object.assign(outLook(p), { lit: night > 0.3, night });
    drawOutPlace(p, T, R, o);
    if (snowOn > 0.03) { const ox = Math.round(p.x) - 50, oy = Math.round(p.y) - 60;
      const cap = provSnowCap('out:' + p.key + ':' + o.L + o.shrine + (o.shut ? 's' : ''), 100, 76, (c, t) => drawOutPlace(p, t, (px, py, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(px) - ox, Math.round(py) - oy, w, h); }, Object.assign({}, o, { lit: false, games: false, works: false, shrineWork: false, night: 1 })), (r, g, b) => (r === 0xd9 && g === 0xb8 && b === 0x77) || (r === 0xcf && g === 0xae && b === 0x6f) || (r === 0xd6 && g === 0xb8 && b === 0x7c) ? 0.6 : 0);
      ctx.globalAlpha = snowOn; ctx.drawImage(cap, ox, oy); ctx.globalAlpha = 1; }
    if (lamps) provGlow(ctx, p.x, p.y - 3, p.key === 'arena' ? 28 : 13, '255,180,90', (0.05 * lamps).toFixed(3));
  }
}
// Whoever is about them, standing for himself among the travellers and the column (provRec): the school's own men at
// liberty outside the tavern, a priest on the temple steps, the town going in at the arena on a games week and an old
// watchman at its gate in a month without any, a clerk at the record house door.
function drawOutFolk(ctx, T, inView, night) {
  if (night > 0.6) return;
  provRec.fade(clamp((0.6 - night) / 0.22, 0, 1));      // (they are not all there one moment and gone the next)
  const man = (mx, my, o) => { if (!inView(mx, my, 20)) return; provAt(mx, my, 6); provMan(ctx, mx, my, Object.assign({ face: 'down', t: T, walk: 0, moving: false, tunic: '#8a6a4a', hair: '#3a2a1c', hood: prov.rainy ? '#5a4a38' : null }, o)); };
  const A = outPlace('arena'), Tp = outPlace('patrons'), Ch = outPlace('chronicle'), Tv = outPlace('rivals');
  if (arenaShut()) man(A.x + 9, A.y + 2, { tunic: '#6b6b74', hair: '#8a8478', face: Math.sin(T * 0.2) > 0.6 ? 'left' : 'down' });
  else if (isGamesDay()) for (let i = 0; i < 4; i++) { const u = (T * 0.06 + i * 0.25) % 1; man(A.x + (i % 2 ? 1 : -1) * (3 + (i >> 1) * 5) * (1 - u * 0.6), A.y + 16 - u * 15, { face: 'up', moving: true, walk: T * 8 + i * 2, tunic: ['#8a4a3a', '#4a6a8a', '#7a7a3a', '#6a4a7a', '#a8763a', '#3f7a5a'][i], hair: i % 2 ? '#2a1c14' : '#6a4a2a', skin: i % 2 ? '#c9966c' : '#e3b48f' }); }
  { const u = (T * 0.04) % 2, k = u < 1 ? u : 2 - u; man(Tp.x - 7 + k * 14, Tp.y + 3, { tunic: '#f1ead8', hair: '#c9c2b2', skin: '#d9a57c', face: u < 1 ? 'right' : 'left', moving: true, walk: T * 4 }); }
  man(Ch.x + 8, Ch.y + 2, { tunic: '#e8dcc0', hair: '#8a8a8a', face: Math.sin(T * 0.3) > 0.5 ? 'right' : 'down' });
  G.roster.filter(g => !g.away && g.injury <= 0 && g.activity === 'rest').slice(0, 3).forEach((g, i) => man(Tv.x + 13 + i * 5, Tv.y + 3 + (i % 2) * 2, { tunic: '#c23b2e', hair: g.look.hair, skin: g.look.skin, face: i % 2 ? 'left' : 'right' }));
  man(Tv.x - 9, Tv.y + 3, { tunic: '#7a7a3a', hair: '#2a1c14', face: Math.sin(T * 0.4) > 0 ? 'right' : 'down' });
  provRec.fade(1);
}

// What moves at the landmarks. The land is painted once; these are drawn over it each frame: the beacon's fire, the
// mill wheel going round, steam off the hot spring, a flag on the watchtower, men at their work. After dark the
// windows of every house out in the country show a light.
// It draws on the slate (provRec), with everything else that moves. Whoever goes about a landmark stands for himself
// there (man, beast): he is put in his turn among the travellers and the column, throws a shadow, and puts his hood up
// in the rain. The rest of a landmark's dressing (a flag, a window, a wheel) is one thing, standing just south of where
// its people walk, so that it is painted after them as it always was. Its lamps are lit on the map itself (light).
function drawMarks(ctx, T, R, inView, night, smoke, light) {
  const air = { gust: prov.gustNow || 0, rain: prov.rainNow || 0 }, burn = (bx, by, w, h, tip) => { const cl = sceneLeanOf(T, bx, air), hh = Math.max(1, Math.round(h * (1 - 0.35 * air.rain) * (1 - 0.22 * Math.min(1, cl)))); sceneLean(ctx, bx, by - hh, w, hh, '#f5c04a', by, cl); return [cl, hh]; };      // (a fire out of doors: it leans from a wind and burns low in rain. burn says how far over and how high, for what is drawn on it)
  const stir = (sx, sy) => { const bl = provWind(sx, sy, T, air.gust) + air.gust * 0.4; return bl < 0.06 ? 0 : bl > 0.6 ? 1 + (Math.sin(T * 4.3 + sx) > 0 ? 1 : 0) : Math.sin(T * 1.2) > 0 ? 1 : 0; };      // (a net hung to dry: still in a calm, stirring in a breeze, and blown out and shaking in a gale)
  const lit = night > 0.3, fl = Math.sin(T * 11) > 0 ? 1 : 0, glow = (gx, gy, r, c, a) => provGlow(light || ctx, gx, gy, r, c, a);
  // Men at their work, children, hens: there by day. As the lamps are lit they are lost in the dusk (provRec.fade), and in the morning come out of it.
  const day = clamp((0.36 - night) / 0.22, 0, 1), byDay = f => { if (day <= 0) return; provRec.fade(day); f(); provRec.fade(1); };
  const apart = (x, y, wide, draw) => { const back = provRec.here(); provAt(x, y, wide); draw(); if (back) provAt(back.x, back.y, back.wide, 'flat'); };      // one of them, and then the dressing goes on
  const man = (mx, my, o) => apart(mx, my, 6, () => provMan(ctx, mx, my, Object.assign({ face: 'right', t: T, walk: T * 6, moving: true, tunic: '#8a6a4a', hair: '#3a2a1c', hood: prov.rainy ? '#5a4a38' : null }, o)));
  const pace = (x0, x1, sp, ph) => { const u = (T * sp + ph) % 2, f = u < 1 ? u : 2 - u; return { x: Math.round(x0 + (x1 - x0) * f), face: (u < 1) === (x1 > x0) ? 'right' : 'left' }; };
  // more that moves, and what is lit after dark, for the landmarks that had little of either
  const beast = (bx, by, c, d) => apart(bx + 2, by + 4, 5, () => { R(bx - 1, by + 3, 6, 1, 'rgba(0,0,0,.2)'); R(bx, by, 5, 3, c); R(d > 0 ? bx + 4 : bx - 2, by - 1 + (Math.sin(T * 1.7 + bx) > 0.3 ? 2 : 0), 3, 2, c); R(bx + 1, by + 3, 1, 1, '#2a1c14'); R(bx + 3, by + 3, 1, 1, '#2a1c14'); });
  const win = (wx, wy, w, hh) => { if (!lit) return; R(wx, wy, w, hh, '#f5c04a'); glow(wx + 1, wy + 1, 9, '255,180,90', 0.06); };
  const MORE = {
    'The fallen colossus': (x, y) => { const pc = pace(x + 8, x + 34, 0.03, 0.2); beast(pc.x, y + 13, '#f1ead8', pc.face === 'right' ? 1 : -1); beast(x + 44, y + 12, '#e8e0cc', -1); const dz = Math.floor(T * 0.4) % 3; R(x + 3 + dz * 4, y - 3, 2, 1, '#5f8f3a'); R(x + 5 + dz * 4, y - 3, 1, 1, '#7aa84a'); for (let q = 0; q < 2; q++) { const an = T * 1.6 + q * 3; R(x + 24 + Math.cos(an) * 6, y + Math.sin(an * 1.4) * 4, 1, 1, q ? '#f4f4f0' : '#e8c040'); } },      // sheep grazing round it, a lizard on its brow, butterflies
    'The bones of a whale': (x, y) => { const rib = Math.floor(T * 0.35) % 6, hh = 6 + Math.round(Math.sin((rib + 0.5) / 6 * Math.PI) * 6), hop = Math.sin(T * 6) > 0.7 ? 1 : 0; R(x + 4 + rib * 4, y + 3 - hh - hop, 2, 2, '#f4f4f0'); R(x + 6 + rib * 4, y + 3 - hh - hop, 1, 1, '#e3b04a'); const pc = pace(x + 2, x + 30, 0.06, 0.4); R(pc.x, y + 9, 2, 1, '#c23b2e'); R(pc.x - 1, y + 9 + (Math.floor(T * 8) % 2), 1, 1, '#c23b2e'); R(pc.x + 2, y + 9 + (Math.floor(T * 8 + 1) % 2), 1, 1, '#c23b2e'); },      // a gull going from rib to rib, and a crab
    "The fishers' huts": (x, y) => { smoke(x + 5, y - 5, 3); const sw = stir(x + 24, y); R(x + 24 + sw, y + 2, 6, 1, '#b5ad9c'); const pc = pace(x + 26, x + 38, 0.05, 0.1); man(pc.x, y + 15, { face: pc.face, tunic: '#4a6a8a' }); win(x + 1, y + 4, 2, 2); win(x + 14, y + 4, 2, 2); for (let q = 0; q < 2; q++) { const an = T * 0.5 + q * 3; R(x + 30 + Math.cos(an) * 16, y - 14 + Math.sin(an) * 5, 3, 1, '#f4f4f0'); } },      // smoke, a net stirring, a man at his boat, gulls over it
    "The hunters' lodge": (x, y) => { smoke(x + 19, y - 13, 3); const tw = Math.sin(T * 7) > 0 ? 1 : 0; R(x + 2 - tw, y + 8, 1, 1, '#7a6a52'); const sg = Math.round(Math.sin(T * 0.9) * 1); R(x + 33 + sg, y, 2, 1, '#5e4426'); win(x + 16, y + 1, 4, 4); const pc = pace(x + 26, x + 40, 0.04, 0.6); man(pc.x, y + 14, { face: pc.face, tunic: '#5a6a3a' }); },      // smoke, the dog's tail, a hunter about the yard
    'The unfinished columns': (x, y) => { const hit = Math.sin(T * 4.4) > 0.3; man(x + 46, y + 12, { face: 'left', moving: false, tunic: '#7a6a4a' }); R(x + 41, y + (hit ? 5 : 2), 3, 1, '#6b4f2c'); R(x + 40, y + (hit ? 4 : 1), 2, 2, '#8f8a84'); if (hit) { R(x + 38, y + 3, 1, 1, '#ffffff'); R(x + 36, y + 5, 1, 1, '#f0ece0'); } for (let q = 0; q < 2; q++) { const p2 = (T * 0.2 + q / 2) % 1; ctx.globalAlpha = 0.3 * (1 - p2); R(x + 34 + q * 4 + Math.sin(p2 * 4) * 2, y + 4 - p2 * 8, 3, 2, '#f4f0e4'); } ctx.globalAlpha = 1; },      // one mason still at it
    "The giant's table": (x, y) => { const u = (T * 0.08) % 1; if (u < 0.8) { const hp = Math.floor(T * 0.7) % 4; R(x + 4 + hp * 5, y - 13 - (Math.sin(T * 5) > 0.8 ? 1 : 0), 2, 1, '#1c1310'); R(x + 6 + hp * 5, y - 13, 1, 1, '#1c1310'); } else { const f = (u - 0.8) / 0.2; R(x + 12 + f * 30, y - 14 - f * 22, 3, 1, '#1c1310'); R(x + 13 + f * 30, y - 15 - f * 22 + (Math.sin(T * 14) > 0 ? 1 : 0), 1, 1, '#1c1310'); } if (lit) { glow(x + 11, y + 2, 9, '150,180,255', 0.035 + 0.02 * Math.sin(T * 1.3)); } },      // a crow on the capstone, that goes; and something in the chamber after dark
    'The needle': (x, y) => { const wv = provFlap(x, y, T); R(x + 8, y - 3, 2 + wv, 1, '#c23b2e'); R(x + 9 + wv, y - 2, 1, 2 + wv, '#c23b2e'); R(x, y - 7 + wv, 2, 1, '#f1ead8'); R(x + 5, y + 4 - fl, 1, 1 + fl, lit ? '#f5c04a' : '#c9a21e'); if (lit) glow(x + 5, y + 5, 8, '255,190,100', 0.05); const pc = pace(x + 14, x + 26, 0.03, 0.8); man(pc.x, y + 14, { face: pc.face, tunic: '#d8c9a0', hair: '#8a8a8a' }); },      // the ribbons in the wind, a lamp at its foot, an old man who has come to ask
    "The shepherds' fold": (x, y) => { for (const [sx, sy, ph] of [[4, 0, 0], [10, 3, 2], [7, 5, 4], [19, 4, 1]]) { const dn = Math.sin(T * 0.9 + ph) > 0.2 ? 1 : 0; R(x + sx + 3, y + sy + dn, 1, 1, '#2a1c14'); } const tw = Math.sin(T * 8) > 0 ? 1 : 0; R(x + 35, y + 5 + tw, 1, 1, '#3a322c'); smoke(x + 31, y - 10, 2); win(x + 30, y - 4, 2, 2); const pc = pace(x + 38, x + 50, 0.03, 0.4); man(pc.x, y + 13, { face: pc.face, tunic: '#8a7a5a', hair: '#c9c2b2' }); R(pc.x + (pc.face === 'right' ? 3 : -3), y + 1, 1, 12, '#8a6a3a'); },      // the sheep with their heads down, the dog, the shepherd with his crook
    'The beacon': (x, y) => { if (taleEnd('beacon') === 'dark') return; win(x + 25, y + 3, 2, 2); smoke(x + 26, y - 4, 2); },
    'The fort': (x, y) => { R(x + 23, y - 3 - fl, 2, 1 + fl, '#f5c04a'); smoke(x + 24, y - 5, 2); if (lit) glow(x + 24, y - 2, 12, '255,160,80', 0.07); for (const [hx, ph] of [[52, 0], [59, 2]]) R(x + hx - 1, y + 6 + (Math.sin(T * 3 + ph) > 0.5 ? 1 : 0), 1, 2, '#3a2a1c'); const pc = pace(x - 2, x + 6, 0.08, 0.3); R(pc.x, y - 25, 1, 1, '#d9a57c'); R(pc.x, y - 24, 1, 2, '#a8261c'); R(pc.x + 1, y - 27, 1, 4, '#c1c7cc'); },      // the cook-fire, the horses, a sentry on the corner tower
    'The ferry': (x, y) => { R(x + 38, y - 4 - (lit ? fl : 0), 3, 2 + (lit ? fl : 0), lit ? '#fff0b0' : '#f5c04a'); if (lit) glow(x + 39, y - 3, 12, '255,190,100', 0.07); win(x + 10, y, 3, 3); smoke(x + 12, y - 13, 2); },
    'The watchtower': (x, y) => { if (lit) { const [cl, hh] = burn(x + 14, y - 24, 3, 2 + fl); sceneLean(ctx, x + 15, y - 25 - hh, 1, 1, '#fff0b0', y - 24, cl); glow(x + 15, y - 25, 16, '255,160,80', 0.08); } const tl = Math.sin(T * 3) > 0.5 ? 1 : 0; R(x + 20, y + 6 + tl, 1, 2, '#3a2a1c'); },
    'The salt pans': (x, y) => { const ph = Math.floor(T * 2) % 2; R(x - 7, y - 7, 5, 5, '#3a6a80'); if (ph) { R(x - 5, y - 8, 1, 7, '#8a6a3a'); R(x - 8, y - 5, 7, 1, '#8a6a3a'); } else { for (let q = 0; q < 6; q++) { R(x - 8 + q, y - 8 + q, 1, 1, '#8a6a3a'); R(x - 3 - q + 1, y - 8 + q, 1, 1, '#8a6a3a'); } } const p2 = (T * 1.2) % 1; R(x - 2, y - 2 + p2 * 3, 1, 1, '#e6f3fa'); win(x + 49, y - 6, 2, 2); },      // the wheel turning, and water falling from it
    'The drowned temple': (x, y) => { const dip = Math.sin(T * 0.6) > 0.85 ? 2 : 0; R(x + 34, y - 4 + dip, 1, 4 - dip, '#f4f4f0'); R(x + 35, y - 5 + dip, 2, 1, '#f4f4f0'); R(x + 37, y - 5 + dip, 1, 1, '#e3b04a'); for (let q = 0; q < 2; q++) { const rp = (T * 0.4 + q * 0.5) % 1; ctx.globalAlpha = 0.4 * (1 - rp); R(x + 10 + q * 12 - rp * 4, y + 9 + q * 2, 3 + Math.round(rp * 8), 1, '#9ab8b4'); } ctx.globalAlpha = 1; },      // the heron striking, and rings going out on the water
    'The white temple': (x, y) => { const pc = pace(x + 4, x + 32, 0.03, 0.7); man(pc.x, y + 16, { face: pc.face, tunic: '#f1ead8', hair: '#8a8a8a' }); if (lit) glow(x + 18, y + 6, 18, '255,200,120', 0.05); },
    'The lime kiln': (x, y) => { const pc = pace(x + 22, x + 34, 0.06, 0.2); man(pc.x, y + 14, { face: pc.face, tunic: '#d8d4c6' }); },
    'A villa in its garden': (x, y) => { win(x + 5, y - 1, 3, 3); win(x + 29, y - 1, 3, 3); smoke(x + 34, y - 18, 2); },
    'The bee garden': (x, y) => { win(x - 18, y + 1, 2, 2); },
    'The great oak': (x, y) => { const sq = (T * 0.15) % 1, up = sq < 0.5; R(x + 17, y + 6 - Math.round((up ? sq : 1 - sq) * 20), 2, 1, '#a8703c'); R(x + 18, y + 5 - Math.round((up ? sq : 1 - sq) * 20), 1, 1, '#a8703c'); },      // a squirrel, up the trunk and down again
  };
  // who is to be found at each by day, where there was nobody: they go in when the lamps are lit
  const FOLK = {
    'The mill': (x, y) => { const pc = pace(x + 18, x + 36, 0.05, 0.3); man(pc.x, y + 15, { face: pc.face, tunic: '#e8e2d2' }); R(pc.x - 2, y + 2, 4, 3, '#d8c9a0'); },      // the miller, with a sack on his shoulder
    'A villa in its garden': (x, y) => { const pc = pace(x - 12, x + 4, 0.03, 0.1); man(pc.x, y + 17, { face: pc.face, tunic: '#5a8a46', hair: '#c9c2b2' }); const p2 = pace(x + 30, x + 46, 0.025, 0.7); man(p2.x, y + 18, { face: p2.face, tunic: '#f1ead8', stripe: '#7a2a8a' }); },      // the gardener, and the master walking
    'The hot spring': (x, y) => { const bob = Math.sin(T * 1.1) > 0 ? 1 : 0; R(x + 9, y + 3 + bob, 2, 2, '#d9a57c'); R(x + 9, y + 2 + bob, 2, 1, '#3a2a1c'); R(x + 14, y + 5, 2, 2, '#d9a57c'); R(x + 14, y + 4, 2, 1, '#c9c2b2'); },      // two of them up to their necks in it
    'The ring of stones': (x, y) => { const an = T * 0.12, px = Math.round(x + 16 + Math.cos(an) * 10), py = Math.round(y + 12 + Math.sin(an) * 4); man(px, py, { face: Math.sin(an) > 0 ? 'left' : 'right', tunic: '#f1ead8', hair: '#c9c2b2' }); },      // an old man walking the round of it
    'The sacred grove': (x, y) => { const pc = pace(x + 6, x + 32, 0.03, 0.5); man(pc.x, y + 19, { face: pc.face, tunic: '#f1ead8', hair: '#3a2a1c', laurel: true }); },
    'A wreck on the strand': (x, y) => { const pc = pace(x - 6, x + 40, 0.035, 0.2); man(pc.x, y + 16, { face: pc.face, tunic: '#6a5a3a' }); R(pc.x - 3, y + 6, 3, 4, '#8a6a3a'); },      // somebody picking over what the sea left
    'The broken aqueduct': (x, y) => { const pc = pace(x + 2, x + 30, 0.03, 0.6); man(pc.x, y + 17, { face: pc.face, tunic: '#8a7a5a', hair: '#6a4a2a' }); for (let q = 0; q < 3; q++) { const gx = pc.x + (pc.face === 'right' ? -10 - q * 6 : 10 + q * 6), gy = y + 15 + (q % 2) * 2; R(gx - 2, gy + 1, 5, 1, 'rgba(0,0,0,.2)'); R(gx - 2, gy - 3, 4, 2, q === 1 ? '#8a7a66' : '#e8e2d2'); R(pc.face === 'right' ? gx + 2 : gx - 3, gy - 4, 2, 2, q === 1 ? '#8a7a66' : '#e8e2d2'); } },      // a goatherd, bringing his goats through under it
    'The huts on stilts': (x, y) => { const pc = pace(x + 10, x + 26, 0.04, 0.3); R(pc.x, y - 4, 2, 2, '#d9a57c'); R(pc.x, y - 2, 2, 3, '#6a7a5a'); R(pc.x, y - 5, 2, 1, '#3a2a1c'); },      // one of them going along the walk
    'The causeway': (x, y) => { const u = (T * 0.02) % 2, f = u < 1 ? u : 2 - u, px = Math.round(x - 14 + f * 62); man(px, y + 6 + Math.round(Math.sin((px - x) / 4 * 0.9) * 2), { face: u < 1 ? 'right' : 'left', tunic: '#7a6a4a' }); },      // somebody crossing
    'The old arch': (x, y) => { R(x + 27, y + 6, 2, 2, '#d9a57c'); R(x + 27, y + 8, 3, 2, '#8a4a3a'); R(x + 27, y + 5, 2, 1, '#3a2a1c'); R(x + 31, y + 2, 1, 8, '#6b4f2c'); },      // a traveller sat down in its shade, his staff beside him
    'The barrow of kings': (x, y) => { const pc = pace(x + 4, x + 14, 0.02, 0.4); man(pc.x, y + 18, { face: pc.face, tunic: '#5a4a6a', hair: '#c9c2b2' }); },
    'The great oak': (x, y) => { const sw = Math.round(Math.sin(T * 2) * 2); R(x + 25 + sw, y - 1, 2, 2, '#d9a57c'); R(x + 25 + sw, y + 1, 2, 2, '#c23b2e'); R(x + 24 + sw, y + 3, 4, 1, '#6b4f2c'); },      // a child on the swing
  };
  // What a story left behind it: drawn where the school stood when it ended, a little to one side.
  const AFTER = {
    'The hot spring': (sx, sy, m) => { const w = widowerTale(); if (w && !w.step) man(m.x + 2, m.y + 11, { face: 'right', moving: false, tunic: '#b8a888', hair: '#8a8a8a' });      // (out of it, years on, and on the bank by himself)
      if (taleEnd('miller') !== 'stayed') return; const bob = Math.sin(T * 0.9) > 0 ? 1 : 0, up = (T * 0.06) % 1;
      R(m.x + 13, m.y + 4 + bob, 2, 2, '#e8a58c'); R(m.x + 13, m.y + 3 + bob, 2, 1, '#f0c0a8');                                        // the miller, to his chin
      if (up < 0.22) { R(m.x + 17, m.y + 2, 2, 2, '#d8e6da'); R(m.x + 16, m.y + 1, 4, 1, '#6f9a8a'); R(m.x + 16, m.y + 2, 1, 2, '#6f9a8a'); R(m.x + 19, m.y + 2, 1, 3, '#6f9a8a'); } },      // and now and then, somebody else
    'The mill': (sx, sy) => { if (!millerGone()) return; R(sx - 13, sy - 4, 1, 7, '#6b4f2c'); R(sx - 12, sy - 3 + (Math.sin(T * 2) > 0.6 ? 1 : 0), 3, 4, '#f1ead8'); R(sx - 12, sy - 3, 3, 1, '#d8d2c0'); },      // his apron on the fence, for the birds
    'The beacon': (sx, sy, m) => { if (taleEnd('beacon') !== 'lit') return; R(m.x + 25, m.y - 6 - fl, 3, 3 + fl, '#f5a040'); R(m.x + 26, m.y - 7 - fl, 1, 2, '#fff0b0'); glow(m.x + 26, m.y - 5, lit ? 22 : 9, '255,170,80', lit ? 0.1 : 0.05); },
    'The great oak': (sx, sy) => { if (taleEnd('oak') !== 'stands') return; const wv = provFlap(sx, sy, T); R(sx - 12, sy - 1, 4, 1, 'rgba(0,0,0,.2)'); R(sx - 11, sy - 5, 3, 4, '#7a9a5a'); R(sx - 11, sy - 8, 3, 3, '#d9a57c'); R(sx - 11, sy - 9, 3, 1, '#6a4a2a'); R(sx - 8, sy - 6, 2 + wv, 1, '#c23b2e'); R(sx - 7 + wv, sy - 5, 1, 2, '#c23b2e'); },      // Senna, with her ribbon
    'A burnt village': (sx, sy) => { const e = taleEnd('watch'); if (e !== 'back' && e !== 'oath') return; R(sx + 8, sy, 8, 2, '#5a4a3a'); R(sx + 9, sy - 1, 6, 1, '#6a5a48'); R(sx + 11, sy - 5, 3, 5, '#b8b0a0'); R(sx + 11, sy - 5, 3, 1, '#d8d2c0'); R(sx + 9, sy - 1, 1, 1, '#e8c040'); R(sx + 15, sy, 1, 1, '#f1ead8'); },      // one grave with a stone on it
    "The giant's table": (sx, sy) => { if (taleEnd('giant') !== 'fed') return; R(sx + 9, sy, 8, 1, 'rgba(0,0,0,.22)'); R(sx + 10, sy - 7, 6, 7, '#8a6a4a'); R(sx + 10, sy - 7, 1, 7, '#a8834a'); R(sx + 11, sy - 11, 4, 4, '#d9a57c'); R(sx + 11, sy - 12, 4, 1, '#6a5a4a'); R(sx + 17, sy - 2, 2, 1, '#f1ead8'); R(sx + 16, sy - 3 - (Math.sin(T * 1.4) > 0.7 ? 1 : 0), 1, 2, '#d9a57c'); },      // Buccio, at his supper
    'The bog oak': (sx, sy) => { if (taleEnd('bog') !== 'buried') return; R(sx + 8, sy, 9, 2, '#4a3e2c'); R(sx + 9, sy - 1, 7, 1, '#5e5038'); R(sx + 11, sy - 3, 3, 1, '#c9a763'); R(sx + 13, sy - 4, 1, 1, '#c9a763'); R(sx + 11, sy - 2, 1, 1, '#8a6a34'); R(sx + 13, sy - 2, 1, 1, '#8a6a34'); },      // a mound, and a wooden horse
    'The old arena': (sx, sy) => { if (taleEnd('sweeper') !== 'held') return; const pc = pace(sx - 16, sx + 12, 0.035, 0.2), d = pc.face === 'right' ? 1 : -1; man(pc.x, sy + 5, { face: pc.face, tunic: '#b8b0a0', hair: '#e8e2d2' }); R(pc.x + d * 5, sy - 3, 1, 8, '#6b4f2c'); R(pc.x + d * 4, sy + 4, 3, 1, '#c9a763'); },      // Hirpus, sweeping
    "The shepherds' fold": (sx, sy) => { if (taleEnd('whitewolf') !== 'dog') return; const pc = pace(sx - 14, sx + 10, 0.05, 0.4); beast(pc.x, sy + 3, '#f1ead8', pc.face === 'right' ? 1 : -1); },
    'The wolf stone': (sx, sy) => { if (taleEnd('whitewolf') !== 'left') return; R(sx + 7, sy + 1, 9, 1, 'rgba(0,0,0,.2)'); R(sx + 8, sy - 1, 6, 2, '#f1ead8'); R(sx + 13, sy - 2, 2, 2, '#f1ead8'); R(sx + 14, sy - 3 + (Math.sin(T * 0.8) > 0.8 ? 1 : 0), 1, 1, '#d8d2c0'); R(sx + 7, sy - 1, 1, 1, '#d8d2c0'); },      // the old dog, lying on the grave
    'The broken aqueduct': (sx, sy) => { if (taleEnd('surveyor') !== 'found') return; for (let q = 0; q < 4; q++) { R(sx - 14 + q * 9, sy + 1, 1, 4, '#6b4f2c'); R(sx - 13 + q * 9, sy + 1 + (Math.sin(T * 5 + q) > 0 ? 1 : 0), 2, 1, '#c23b2e'); } },      // the masons' pegs
    'The salt pans': (sx, sy) => { const e = taleEnd('cook'); if (e !== 'free' && e !== 'jar') return; for (const q of [0, 6]) { R(sx + 8 + q, sy - 2, 5, 4, '#6b4f2c'); R(sx + 8 + q, sy - 2, 5, 1, '#8a5a34'); R(sx + 9 + q, sy - 1, 3, 1, '#5a3a22'); } man(sx + 23, sy + 3, { face: 'left', moving: false, tunic: '#e8e2d2', hair: '#d9a57c' }); R(sx + 20, sy - 6 + (Math.sin(T * 2) > 0 ? 1 : 0), 1, 5, '#8a6a3a'); },      // Syrus, his vats and his ladle
    'The bee garden': (sx, sy) => { if (taleEnd('vintner') !== 'supper') return; const pc = pace(sx - 18, sx + 6, 0.03, 0.5); man(pc.x, sy + 7, { face: pc.face, tunic: '#f4f0e4', hair: '#5a4326' }); R(pc.x + (pc.face === 'right' ? 4 : -5), sy - 1, 2, 3, '#8a4a3a'); },      // the vintner, in a clean tunic, with a jar
    'The watchtower': (sx, sy) => { if (taleEnd('watch') !== 'back') return; const pc = pace(sx + 6, sx + 20, 0.05, 0.1); man(pc.x, sy + 3, { face: pc.face, tunic: '#a8261c', hair: '#2a1c14' }); },      // two men again
  };
  for (const m of (prov.marks || [])) {
    if (!inView(m.x, m.y, 70) || !wildSeen(m.x + m.r, m.y)) continue;
    provAt(m.x + m.r, m.y + 20, m.r + 20, 'flat');      // its dressing: see above
    if (!m.dw && AFTER[m.name]) AFTER[m.name](m.x + m.r, m.y + 14, m);
    if (m.dw) {                                // somebody about the yard, or the hens, or the dog: each dwelling has its own
      if (m.name === 'A windmill') {             // the sails, going round as fast as the wind over that hill
        const hx = m.fl ? m.x + 15 : m.x + 8, hy = m.y - 5, an0 = T * (0.5 + wildHash(m.x, m.y, 1960) * 0.5) + provRun * 1.8;
        for (let q = 0; q < 4; q++) { const an = an0 + q * Math.PI / 2, ca = Math.cos(an), sa = Math.sin(an); for (let i = 1; i < 9; i++) { R(Math.round(hx + ca * i), Math.round(hy + sa * i), 1, 1, '#6b4f2c'); if (i > 2) R(Math.round(hx + ca * i - sa * 1.4), Math.round(hy + sa * i + ca * 1.4), 1, 1, '#f1ead8'); } }
        R(hx, hy, 1, 1, '#3a2a1c');
      }
      const g0 = prov.gustNow || 0, pw = provWind(m.x, m.y, T, g0), bl = pw + g0 * 0.4, blow = Math.min(1, g0 * 0.5 + pw * (0.35 + 0.5 * g0));      // (the wind at this house: for the lamp at the inn, and the sparks of the hearth)
      if (m.name === 'A wayside inn') { const sw = bl < 0.06 ? 0 : bl > 0.6 ? 1 + (Math.sin(T * 4.1 + m.x) > 0 ? 1 : 0) : Math.sin(T * 1.3 + m.x) > 0 ? 1 : 0; R(m.x + (m.fl ? 6 : 18) + sw, m.y + 3, 1, 1, lit ? '#f5c04a' : '#8a6a3a'); if (lit) glow(m.x + 12, m.y + 4, 14, '255,180,90', 0.06); }      // a lamp hung out at the inn
      if (night > 0.15 && night < 0.6 && wildHash(m.x, m.y, 1961) > 0.4) { provRec.fade(Math.min(clamp((night - 0.15) / 0.1, 0, 1), clamp((0.6 - night) / 0.15, 0, 1))); R(m.x + 9, m.y + 6, 2, 2, '#d9a57c'); R(m.x + 9, m.y + 8, 2, 3, '#8a6a4a'); provRec.fade(1); }      // at dusk, somebody stood in the yard looking at the sky
      if (lit && wildHash(m.x, m.y, 1962) > 0.3) for (let q = 0; q < 2; q++) { const p2 = (T * 0.5 + q * 0.5 + m.x) % 1; ctx.globalAlpha = 1 - p2; R(m.x + 8 + q * 5 + Math.sin(p2 * 6) * 2 * (1 - 0.6 * blow) + p2 * blow * 16, m.y - 6 - p2 * (12 - 6 * blow), 1, 1, '#f5a040'); ctx.globalAlpha = 1; }      // and sparks going up from the hearth after dark
      const dv = wildHash(m.x, m.y, 1950), d2 = wildHash(m.y, m.x, 1951);
      if (dv < 0.4) byDay(() => { const pc = pace(m.x - 4, m.x + 26, 0.03 + d2 * 0.03, d2); man(pc.x, m.y + 15, { face: pc.face, tunic: ['#8a6a4a', '#7a6a4a', '#5a6a8a', '#8a4a3a', '#b8a888'][Math.floor(d2 * 5)], hair: d2 > 0.6 ? '#c9c2b2' : '#3a2a1c' }); });
      else if (dv < 0.7 && !prov.rainy) byDay(() => { for (let q = 0; q < 3; q++) { const pk = Math.sin(T * 5 + q * 2 + dv * 9) > 0 ? 1 : 0, hx = m.x + 2 + q * 5 + Math.round(Math.sin(T * 0.2 + q) * 2); R(hx, m.y + 12 + (q % 2), 2, 2, q % 2 ? '#8a5a32' : '#f1ead8'); R(hx + 2, m.y + 12 + (q % 2) + pk, 1, 1, '#c23b2e'); } });
      else if (dv >= 0.88) { const gz = Math.sin(T * 0.7 + dv * 9) > 0 ? 1 : 0, gx = m.x - 6; R(gx - 1, m.y + 15, 6, 1, 'rgba(0,0,0,.2)'); R(gx, m.y + 12, 4, 2, '#e8e2d2'); R(gx + 4, m.y + 11 + gz, 2, 2, '#e8e2d2'); R(gx, m.y + 14, 1, 1, '#3a2a1c'); R(gx + 3, m.y + 14, 1, 1, '#3a2a1c'); R(gx - 4, m.y + 9, 1, 5, '#6b4f2c'); }      // a goat on its tether
      if (d2 > 0.75 && !(prov.rainNow > 0.25)) byDay(() => { for (let q = 0; q < 2; q++) { const an = T * 1.4 + q * Math.PI, cx2 = Math.round(m.x + 14 + Math.cos(an) * 6), cy2 = Math.round(m.y + 20 + Math.sin(an) * 2); R(cx2, cy2 - 3, 2, 2, '#d9a57c'); R(cx2, cy2 - 1, 2, 2, q ? '#c23b2e' : '#4a6a8a'); R(cx2, cy2 + 1, 2, 1, '#3a2a1c'); } });      // children, running round each other
      if (dv >= 0.7 && dv < 0.88) { const tw = Math.sin(T * 8) > 0 ? 1 : 0, gx = m.x + 20; R(gx - 1, m.y + 14, 6, 1, 'rgba(0,0,0,.2)'); R(gx, m.y + 11, 4, 3, '#7a6a52'); R(gx + 4, m.y + 10, 2, 2, '#7a6a52'); R(gx - 1, m.y + 10 + tw, 1, 2, '#7a6a52'); }
      continue;
    }
    const x = m.x, y = m.y, n = m.name;
    if (MORE[n]) MORE[n](x, y);
    if (FOLK[n]) byDay(() => FOLK[n](x, y));
    { const reg = wildRegion(x + m.r, y);
      if (reg === 'Blackmere') for (let q = 0; q < 3; q++) { const mg = prov.gustNow || 0, span = m.r * 2 + 70, px = x - 30 + ((T * (3 + q) + provRun * (12 + q * 4) + q * 37 + x) % span); ctx.globalAlpha = 0.12 * (1 - 0.6 * mg); R(px, y + 1 + q * 4, 16 + q * 4, 3, '#dce8e4'); ctx.globalAlpha = 1; }      // mist lying over anything in the marsh, and moving
      const PEN = { 'A villa in its garden': [19, -14, '#a8261c'], 'The mill': [12, -13, '#c9a21e'], 'The ferry': [3, -9, '#2f6db8'], "The hunters' lodge": [5, -9, '#35602b'], "The fishers' huts": [5, -5, '#2f6db8'], 'The white temple': [18, -26, '#e8b545'] }[n];
      if (PEN) { const px = x + PEN[0], py = y + PEN[1], g0 = prov.gustNow || 0, bl = provWind(px, py, T, g0) + g0 * 0.4, pw = Math.sin(T * (bl > 0.6 ? 11 : 5) + x) > 0 ? 1 : 0; R(px, py - 7, 1, 8, '#5a4326');
        if (bl < 0.06) { R(px + 1, py - 7, 2, 4, PEN[2]); R(px + 1, py - 3, 1, 1, shade(PEN[2], 0.82)); }
        else { R(px + 1, py - 7 + pw, 3, 3, PEN[2]); R(px + 4, py - 6 - pw + 1, 2, 2, shade(PEN[2], 0.82)); if (bl > 0.6) R(px + 6, py - 6 + pw, 1, 1, shade(PEN[2], 0.82)); } }      // a pennant on the ridge
      const duck = (dx2, dy2, ph) => { const sw = Math.round(Math.sin(T * 0.3 + ph) * 5), up = Math.sin(T * 0.9 + ph) > 0.85; R(x + dx2 + sw, y + dy2, 3, 2, up ? '#f4f4f0' : '#8a6a4a'); R(x + dx2 + sw + (Math.cos(T * 0.3 + ph) > 0 ? 3 : -1), y + dy2 - 1, 1, 2, up ? '#8a6a4a' : '#35602b'); R(x + dx2 + sw - 2, y + dy2 + 2, 6, 1, 'rgba(214,236,248,.4)'); };
      if (n === 'The mill') { duck(-14, 11, 0); duck(-8, 12, 2); } else if (n === 'The ferry') { duck(30, 14, 1); duck(36, 13, 4); } else if (n === 'The drowned temple') duck(6, 11, 3);
      else if (n === 'The eagle rock') { const gz = Math.sin(T * 0.6) > 0 ? 1 : 0; R(x + 18, y - 12, 4, 2, '#e8e2d2'); R(x + 22, y - 13 + gz, 2, 2, '#e8e2d2'); R(x + 18, y - 10, 1, 1, '#3a2a1c'); R(x + 21, y - 10, 1, 1, '#3a2a1c'); }      // a goat, where no goat should be able to stand
      else if (n === 'A villa in its garden') beast(x + 52, y + 13, '#5a3a26', -1);
      if (lit && [$t('province.provMarks.an_old_battlefield'), $t('province.provMarks.the_gallows'), $t('province.provMarks.a_burnt_village'), $t('province.provMarks.the_barrow_of_kings'), $t('province.provMarks.the_drowned_temple'), $t('province.provMarks.the_bog_oak')].includes(n)) {      // and at these, after dark, somebody who is not there by day
        const u = (T * 0.05 + x * 0.01) % 2, f = u < 1 ? u : 2 - u, gx = Math.round(x + 2 + f * (m.r * 2 - 4)), gy = y + 6 + Math.round(Math.sin(T * 0.7) * 1);
        ctx.globalAlpha = 0.22 + 0.14 * Math.sin(T * 1.7 + x); R(gx, gy - 8, 2, 2, '#dfeaff'); R(gx - 1, gy - 6, 4, 4, '#cfe0ff'); R(gx, gy - 2, 2, 2, '#b8ccf0'); R(gx, gy, 1, 2, '#a8bce0'); ctx.globalAlpha = 1; }
    }
    if (n === 'The beacon') { const [cl, hh] = burn(x + 6, y - 28, 5, 5 + fl); sceneLean(ctx, x + 7, y - 30 - hh, 3, 3, '#fff0b0', y - 28, cl); sceneLean(ctx, x + 8 - fl, y - 32 - hh + fl, 1, 2, '#e2702a', y - 28, cl); if (lit) { glow(x + 8, y - 31, 30, '255,190,90', 0.08); const an = T * 0.6; ctx.fillStyle = 'rgba(255,230,160,.10)'; for (let q = 4; q < 60; q += 3) ctx.fillRect(Math.round(x + 8 + Math.cos(an) * q), Math.round(y - 31 + Math.sin(an) * q * 0.5), 3 + (q >> 3), 2 + (q >> 4)); } }
    else if (n === 'The mill') { const ph = Math.floor(T * 3) % 4, cx = x + 4, cy = y + 4; R(x, y, 8, 8, '#3d6d92'); for (let q = 0; q < 4; q++) { const an = (q + ph / 4) * Math.PI / 2 + 0.2; for (let rr = 1; rr < 6; rr++) R(Math.round(cx + Math.cos(an) * rr), Math.round(cy + Math.sin(an) * rr), 1, 1, rr === 5 ? '#c9a763' : '#7a5a34'); } R(cx, cy, 1, 1, '#c9a763'); for (let q = 0; q < 3; q++) { const p2 = (T * 1.5 + q * 0.33) % 1; R(x - 3 + q * 5 + p2 * 3, y + 10 - Math.sin(p2 * Math.PI) * 3, 2, 1, '#e6f3fa'); } if (lit) R(x + 23, y - 2, 3, 3, '#f5c04a'); smoke(x + 26, y - 13, 3); }
    else if (n === 'The hot spring') { const g0 = prov.gustNow || 0, bl = Math.min(1, g0 * 0.5 + provWind(x, y, T, g0) * (0.35 + 0.5 * g0)); for (let q = 0; q < 6; q++) { const p2 = (T * 0.25 + q * 0.17) % 1; ctx.globalAlpha = 0.55 * (1 - p2) * (1 - 0.35 * bl); R(x + 4 + q * 3 + Math.sin(p2 * 6 + q) * 2 * (1 - 0.6 * bl) + p2 * 26 * bl, y + 2 - p2 * (16 - 9 * bl), 2 + Math.round(p2 * 3), 2, '#ffffff'); } ctx.globalAlpha = 1; if (Math.sin(T * 2) > 0.6) R(x + 8 + Math.floor(T) % 5, y + 5, 1, 1, '#d8f4f0'); }
    else if (n === 'The lime kiln') { const ks = kilnState();      // fed, it roars; with no stone coming it is kept in on fence rails, and smokes thin; and out is out
      if (ks === 'burning') { const cl = sceneLeanOf(T, x + 8, air), hh = Math.max(1, Math.round((4 + fl) * (1 - 0.35 * air.rain) * (1 - 0.22 * Math.min(1, cl)))), ct = Math.max(y + 7, y + 10 - hh); sceneLean(ctx, x + 8, y + 10 - hh, 4, hh, '#e2702a', y + 10, cl); sceneLean(ctx, x + 9, ct, 2, y + 9 - ct, fl ? '#fff0b0' : '#f5c04a', y + 10, cl); smoke(x + 10, y - 12, 4); if (lit) glow(x + 10, y + 8, 14, '255,150,70', 0.09); }
      else if (ks === 'low') { R(x + 9, y + 8, 2, 2, fl ? '#e2702a' : '#a8452e'); smoke(x + 10, y - 12, 1); if (lit) glow(x + 10, y + 8, 7, '255,150,70', 0.05); } }
    else if (n === 'The charcoal burners') { smoke(x + 10, y - 3, 4); if (lit) { R(x + 9, y + 9, 2, 1, '#e2702a'); glow(x + 10, y + 6, 12, '255,130,60', 0.06); } const pc = pace(x + 20, x + 30, 0.12, 0.3); man(pc.x, y + 12, { face: pc.face, tunic: '#5a4a3a' }); }
    else if (n === 'The watchtower') { const wv = provFlap(x, y, T); R(x + 10, y - 30, 1, 10, '#5a4326'); R(x + 11, y - 30 + wv, 4, 3, '#a8261c'); R(x + 15, y - 29 - wv + 1, 2, 2, '#8a2018'); if (lit) { R(x + 9, y - 10, 2, 3, '#f5c04a'); R(x + 6, y - 22 - fl, 1, 2 + fl, '#f5c04a'); glow(x + 6, y - 22, 12, '255,180,90', 0.07); } const pc = pace(x + 5, x + 13, 0.1, 0); R(pc.x, y - 22, 1, 1, '#d9a57c'); R(pc.x, y - 21, 1, 2, '#a8261c'); R(pc.x + (pc.face === 'right' ? 1 : -1), y - 24, 1, 4, '#c1c7cc'); }
    else if (n === 'The bee garden') { for (let q = 0; q < 8; q++) { const an = T * (2 + q % 3) + q * 1.7; R(x + 3 + q * 3.4 + Math.cos(an) * 3, y - 1 + Math.sin(an * 1.3) * 3, 1, 1, q % 3 ? '#2a1c14' : '#e8c040'); } const pc = pace(x - 4, x + 32, 0.05, 0.5); man(pc.x, y + 14, { face: pc.face, tunic: '#e8e2d2', hair: '#c9c2b2' }); }
    else if (n === 'The great oak') { for (let q = 0; q < 2; q++) { const p2 = (T * 0.14 + q * 0.5) % 1.5; if (p2 < 1) R(x + 6 + q * 14 + Math.sin(p2 * 9) * 4, y - 12 + p2 * 22, Math.sin(p2 * 18) > 0 ? 2 : 1, 1, q ? '#8ab04a' : '#b8a040'); } const sw = Math.round(Math.sin(T * 1.6) * 2); R(x + 24 + sw, y + 2, 4, 2, '#8a4a3a'); R(x + 25 + sw, y, 2, 2, '#d9a57c'); }      // somebody on the swing
    else if (n === 'A villa in its garden') { const sp = Math.sin(T * 6) > 0 ? 1 : 0; R(x + 17, y + 13, 5, 2, '#b8ab94'); R(x + 18, y + 13, 3, 1, '#6fa8c8'); R(x + 19, y + 10 + sp, 1, 3 - sp, '#cfe6f2'); R(x + 18 - sp, y + 11, 1, 1, '#cfe6f2'); R(x + 20 + sp, y + 11, 1, 1, '#cfe6f2'); if (lit) { for (const wx of [4, 28]) R(x + wx, y - 2, 5, 5, '#f5c04a'); glow(x + 19, y, 26, '255,200,110', 0.05); } smoke(x + 32, y - 15, 3); const pc = pace(x - 2, x + 12, 0.08, 0.2); man(pc.x, y + 16, { face: pc.face, tunic: '#6a5a3a' }); }
    else if (n === 'The wine press') { const st = Math.sin(T * 4) > 0 ? 1 : 0; R(x + 6, y - 2 - st, 2, 2, '#d9a57c'); R(x + 6, y - st, 2, 4, '#8a6a4a'); R(x + 10, y - 2 - (1 - st), 2, 2, '#d9a57c'); R(x + 10, y - (1 - st), 2, 4, '#6a5a3a'); if (Math.sin(T * 3) > 0.5) R(x + 16, y + 6, 1, 3, '#7a2a4a'); }      // two men treading the grapes
    else if (n === 'The great quarry') {
      // the crane taking a block up off the top shelf, the wheel going round under the men's feet
      const up = (Math.sin(T * 0.5) + 1) / 2, by = y - 40 + Math.round(up * 9), tip = x + 18;
      R(tip, y - 45, 1, by - (y - 45), '#c9b890'); R(tip - 2, by, 5, 4, '#f0ece0'); R(tip - 2, by, 5, 1, '#ffffff'); R(tip + 2, by + 1, 1, 3, '#c4bfae');
      const sp = Math.floor(T * 3) % 2; R(x + 34, y - 27, 5, 5, '#4a3620'); if (sp) { R(x + 34, y - 27, 1, 1, '#8a6a3a'); R(x + 38, y - 23, 1, 1, '#8a6a3a'); R(x + 36, y - 25, 1, 1, '#8a6a3a'); } else { R(x + 38, y - 27, 1, 1, '#8a6a3a'); R(x + 34, y - 23, 1, 1, '#8a6a3a'); R(x + 36, y - 25, 1, 1, '#8a6a3a'); }
      R(x + 35, y - 26 + sp, 2, 3, '#7a6a4a'); R(x + 35, y - 27 + sp, 2, 1, '#d9a57c');
      // a mason at the half-cut block, driving the wedges; another dressing a block on the floor
      const hit = Math.sin(T * 5) > 0.3, hit2 = Math.sin(T * 4.1 + 2) > 0.4;
      man(x + 13, y + 1, { face: 'up', moving: false, tunic: '#7a6a4a' }); R(x + 12, y - (hit ? 12 : 15), 2, 2, '#8f8a84'); R(x + 13, y - (hit ? 10 : 13), 1, 3, '#6b4f2c'); if (hit) { R(x + 10, y - 14, 1, 1, '#ffffff'); R(x + 15, y - 15, 1, 1, '#ffffff'); }
      man(x + 17, y + 8, { face: 'right', moving: false, tunic: '#8a5a3a' }); R(x + 20, y + (hit2 ? 1 : -2), 2, 1, '#6b4f2c'); R(x + 21, y + (hit2 ? 0 : -3), 2, 2, '#8f8a84'); if (hit2) { R(x + 23, y - 2, 1, 1, '#ffffff'); R(x + 25, y - 1, 1, 1, '#f0ece0'); }
      // dust hanging over the floor, an ox shaking its head, and light on the standing water
      for (let q = 0; q < 3; q++) { const p2 = (T * 0.22 + q / 3) % 1; ctx.globalAlpha = 0.35 * (1 - p2); R(x + 12 + q * 8 + Math.sin(p2 * 4 + q) * 3, y - 2 - p2 * 10, 4 + Math.round(p2 * 3), 2, '#f4f0e4'); } ctx.globalAlpha = 1;
      if (Math.sin(T * 1.3) > 0.8) R(x + 69, y + 5, 1, 1, '#f0ece0');
      R(x + 5 + Math.floor((T * 2) % 5), y + 5, 2, 1, '#cfeee8');
      if (lit) { R(x + 54, y - 8, 1, 2 + fl, '#f5c04a'); glow(x + 58, y, 16, '255,190,100', 0.05); }
    }
    else if (n === "The fishers' huts") { smoke(x + 5, y - 5, 3); if (lit) { R(x + 4, y + 5, 3, 5, '#f5c04a'); R(x + 17, y + 5, 3, 5, '#e8a040'); glow(x + 12, y + 6, 18, '255,190,100', 0.05); } const sw = stir(x + 24, y); R(x + 24 + sw, y + 1, 2, 1, '#c8c0a8'); }
    else if (n === 'The huts on stilts') { smoke(x + 18, y - 10, 3); if (lit) { for (const [hx, hy] of [[0, 0], [14, -3], [26, 1]]) R(x + hx + 3, y + hy, 3, 3, '#f5c04a'); glow(x + 16, y, 22, '255,190,100', 0.05); for (const [hx, hy] of [[0, 0], [14, -3], [26, 1]]) R(x + hx + 3, y + hy + 12, 3, 1, 'rgba(245,192,74,.35)'); } }
    else if (n === "The hunters' lodge") { smoke(x + 19, y - 14, 3); if (lit) { R(x + 9, y + 2, 5, 8, '#e8a040'); glow(x + 11, y + 6, 14, '255,170,90', 0.06); } }
    else if (n === 'A burnt village') { for (let q = 0; q < 3; q++) { const p2 = (T * 0.12 + q * 0.33) % 1; ctx.globalAlpha = 0.3 * (1 - p2); R(x + 4 + q * 13 + Math.sin(p2 * 5 + q) * 3, y - p2 * 20, 2, 2, '#b8b4ac'); } ctx.globalAlpha = 1; if (lit) for (let q = 0; q < 4; q++) if (Math.sin(T * 3 + q * 2.2) > 0.2) R(x + 3 + q * 9, y + 7 + (q % 2), 1, 1, '#e2702a'); }
    else if (n === 'The drowned temple') { if (lit) for (let q = 0; q < 3; q++) { const wx = x + 6 + q * 9 + Math.sin(T * 0.4 + q * 2) * 6, wy = y - 2 + Math.cos(T * 0.3 + q) * 4; if (Math.sin(T * 1.7 + q * 2.4) > -0.2) { R(wx, wy, 2, 2, '#b8f0d8'); glow(wx + 1, wy + 1, 7, '150,240,200', 0.07); } } else { const p2 = (T * 0.4) % 1; ctx.globalAlpha = 0.5 * (1 - p2); R(x + 10 - p2 * 4, y + 7, 4 + Math.round(p2 * 8), 1, '#7a9a98'); ctx.globalAlpha = 1; } }
    else if (n === 'The ring of stones') { if (lit) { glow(x + 16, y + 3, 18, '170,190,255', 0.045); if (Math.sin(T * 0.8) > 0.3) R(x + 15, y + 1, 2, 1, '#d8e0ff'); } }
    else if (n === 'The wolf stone') { if (lit) { R(x + 7, y - 4, 2, 2, '#e23a2a'); R(x + 10, y - 4, 2, 2, '#e23a2a'); glow(x + 9, y - 3, 8, '255,70,50', 0.08); } }
    else if (n === "The shepherds' fold") { smoke(x + 31, y - 10, 3); if (lit) R(x + 30, y - 2, 2, 4, '#f5c04a'); for (let q = 0; q < 3; q++) { const bob = Math.sin(T * 1.3 + q * 2) > 0.5 ? 1 : 0; R(x + [4, 10, 19][q] + 3, y + [0, 3, 4][q] + bob, 1, 1, '#2a1c14'); } }
    else if (n === 'The causeway') { if (lit) { R(x + 33, y - 7 - fl, 3, 2 + fl, '#f5c04a'); glow(x + 34, y - 6, 12, '255,190,100', 0.07); } }
    else if (n === 'The broken aqueduct') { for (let q = 0; q < 4; q++) { const p2 = (T * 0.9 + q * 0.25) % 1; R(x + 29, y - 17 + p2 * 24, 1, 2, '#9ccbe8'); } R(x + 26, y + 8, 7, 2, '#5a9cc6'); R(x + 27, y + 8, 4, 1, '#b4d6ea'); const sp = Math.sin(T * 9) > 0 ? 1 : 0; R(x + 28 - sp, y + 7, 1, 1, '#e6f3fa'); R(x + 30 + sp, y + 7, 1, 1, '#e6f3fa'); }
    else if (n === 'A wreck on the strand') { const p2 = (T * 0.3) % 1; ctx.globalAlpha = 0.6 * Math.sin(p2 * Math.PI); R(x - 4 + p2 * 4, y + 11, 36, 1, '#e6f3fa'); ctx.globalAlpha = 1; const sw = Math.sin(T * 2) > 0 ? 1 : 0; R(x + 28 + sw, y - 7, 5, 3, '#c9c0aa'); }
    else if (n === 'An old battlefield') { for (const [bx, by, ph] of [[9, -4, 0], [27, -3, 2], [20, 3, 4]]) { const peck = Math.sin(T * 3 + ph) > 0.4 ? 1 : 0; R(x + bx + 2, y + by + peck, 1, 1, '#1c1310'); } const wv = provFlap(x, y, T); R(x + 11 + wv, y - 3, 3, 2, '#8a2a20'); }
    else if (n === 'The gallows') { const sw = Math.round(Math.sin(T * 1.1) * 1); R(x + 15 + sw, y - 9, 3, 3, '#c9b890'); R(x + 16 + sw, y - 6, 1, 3, '#8a7a5c'); }
    else if (n === 'The old arch') { if (lit) { for (const px of [-2, 24]) { R(x + px, y + 2 - fl, 1, 2 + fl, '#f5c04a'); R(x + px, y + 4, 1, 5, '#5a4326'); } glow(x + 11, y + 2, 20, '255,190,100', 0.04); } const pc = pace(x - 14, x + 36, 0.03, 0.7); if (Math.floor(T * 0.03 + 0.7) % 3 === 0) man(pc.x, y + 12, { face: pc.face, tunic: '#9a9a8a' }); }
    else if (n === 'The great waterfall') { for (let q = 0; q < 8; q++) { const p2 = (T * 1.3 + q / 8) % 1; R(x + 11 + (q * 3) % 7, y - 26 + p2 * 30, 1, 3, q % 2 ? '#ffffff' : '#d8ecf6'); } for (let q = 0; q < 5; q++) { const p2 = (T * 0.5 + q * 0.2) % 1; ctx.globalAlpha = 0.5 * (1 - p2); R(x + 8 + q * 3 + Math.sin(p2 * 5 + q) * 2, y + 4 - p2 * 9, 3, 2, '#ffffff'); } ctx.globalAlpha = 1; const rp = (T * 0.6) % 1; ctx.globalAlpha = 0.5 * (1 - rp); R(x + 9 - rp * 5, y + 8, 12 + Math.round(rp * 10), 1, '#e6f3fa'); ctx.globalAlpha = 1; }
    else if (n === 'The salt pans') { const pc = pace(x + 2, x + 38, 0.04, 0.1); man(pc.x, y + 14, { face: pc.face, tunic: '#e8e2d2' }); R(pc.x + (pc.face === 'right' ? 4 : -6), y + 8, 3, 1, '#8a6a3a'); for (let q = 0; q < 4; q++) if (Math.sin(T * 2.3 + q * 1.9) > 0.8) R(x + 4 + q * 11, y - 2 + (q % 2) * 8, 1, 1, '#ffffff'); smoke(x + 50, y - 12, 3); }
    else if (n === 'The sacred grove') { for (const lx of [9, 29]) { R(x + lx, y - 3 - fl, 1, 2 + fl, '#f5c04a'); if (lit) glow(x + lx, y - 2, 11, '255,190,100', 0.07); } const pc = pace(x + 4, x + 34, 0.035, 0.6); man(pc.x, y + 15, { face: pc.face, tunic: '#f4f0e4', hair: '#c9c2b2' }); for (let q = 0; q < 3; q++) { const p2 = (T * 0.13 + q * 0.4) % 1.4; if (p2 < 1) R(x + 6 + q * 12 + Math.sin(p2 * 8) * 4, y - 14 + p2 * 24, 1, 1, q % 2 ? '#b45f2c' : '#d4a43a'); } for (const [rx0, ry0] of [[3, -6], [33, -8], [20, -18]]) if (Math.sin(T * 2 + rx0) > 0) R(x + rx0 + 1, y + ry0 + 1, 1, 2, '#f1ead8'); }
    else if (n === 'The white temple') { const [cl, hh] = burn(x + 17, y + 10, 2, 2 + fl); sceneLean(ctx, x + 17, y + 9 - hh, 1, 1, '#fff0b0', y + 10, cl); smoke(x + 18, y + 5, 2); if (lit) { R(x + 16, y - 6, 5, 10, '#e8a040'); glow(x + 18, y - 1, 24, '255,200,120', 0.05); } }
    else if (n === 'The barrow of kings') { if (lit) { const pu = 0.5 + 0.5 * Math.sin(T * 1.2); ctx.globalAlpha = 0.35 + pu * 0.4; R(x + 22, y - 1, 5, 9, '#a8c8ff'); ctx.globalAlpha = 1; glow(x + 24, y + 3, 14, '150,190,255', (0.04 + pu * 0.04).toFixed(3)); } }
    else if (n === 'The fort') { const wv = provFlap(x, y, T); R(x + 24, y - 11 + wv, 4, 3, '#a8261c'); R(x + 28, y - 10 - wv + 1, 2, 2, '#8a2018'); R(x + 36, y - 2 - fl, 2, 2 + fl, '#e2702a'); R(x + 36, y - 3 - fl, 1, 1, '#f5c04a'); smoke(x + 37, y - 4, 2); if (lit) glow(x + 37, y - 1, 12, '255,160,80', 0.07);
      for (let q = 0; q < 2; q++) { const pc = pace(x + 2 + q * 30, x + 14 + q * 30, 0.09, q * 0.5); man(pc.x, y + 16, { face: pc.face, tunic: '#a8261c', hair: '#2a1c14' }); R(pc.x + (pc.face === 'right' ? 4 : -4), y - 2, 1, 14, '#6b4f2c'); R(pc.x + (pc.face === 'right' ? 4 : -4), y - 4, 1, 2, '#c1c7cc'); } }
    else if (n === 'The old arena') { for (let q = 0; q < 3; q++) { const an = T * 0.5 + q * 2.1, bx = x + 22 + Math.cos(an) * 16, by = y - 14 + Math.sin(an) * 5, f2 = Math.sin(T * 9 + q) > 0 ? 1 : 0; R(bx - 1, by - f2, 1, 1, '#c8ccd0'); R(bx, by, 1, 1, '#8a8e94'); R(bx + 1, by - f2, 1, 1, '#c8ccd0'); } }
    else if (n === 'The ferry') { const bob = Math.sin(T * 1.4) > 0 ? 1 : 0, u = (T * 0.03) % 2, f = u < 1 ? u : 2 - u, fx = x + 42 + Math.round(f * 14); R(fx - 6, y + 9 + bob, 13, 1, 'rgba(20,40,60,.3)'); R(fx - 6, y + 6 + bob, 12, 3, '#6b4f2c'); R(fx - 6, y + 6 + bob, 12, 1, '#8a6a3a'); R(fx - 1, y + 1 + bob, 2, 2, '#d9a57c'); R(fx - 1, y + 3 + bob, 2, 3, '#6a5a3a'); R(fx + 2, y - 2 + bob, 1, 10, '#8a7a5c'); R(fx - 5, y + 3 + bob, 3, 3, '#c9b890'); const sw = Math.round(Math.sin(T * 2.2)); R(x + 21 + sw, y - 4, 2, 1, '#e8c040'); smoke(x + 11, y - 9, 3); if (lit) { R(x + 10, y, 3, 3, '#f5c04a'); R(x + 19, y - 9 - fl, 1, 2, '#f5c04a'); } }
    else if (n === 'The eagle rock') { if (Math.sin(T * 0.7) > 0.6) R(x + 7, y - 26, 4, 1, '#e8e2d2'); }
    else if (n === 'The bog oak') { if (lit && Math.sin(T * 0.9) > 0) { R(x + 13, y - 6, 1, 1, '#e8d040'); R(x + 14, y - 5, 1, 1, '#e8d040'); } }
  }
  if (lit) {                                     // lights in the windows, out in the country
    const la = Math.min(1, (night - 0.3) * 3);
    provAt(0, -1e6, 0, 'flat');      // under whoever is abroad
    for (const l of (prov.lights || [])) { if (!inView(l.x, l.y, 20) || !wildSeen(l.x, l.y) || wildHash(l.x, l.y, 1330) < 0.2) continue; ctx.globalAlpha = la; R(l.x - 1, l.y - 1, 2, 2, wildHash(l.y, l.x, 1331) > 0.5 ? '#f5c04a' : '#e8a040'); ctx.globalAlpha = 1; glow(l.x, l.y, 9, '255,180,90', (0.05 * la).toFixed(3)); }
  }
}

// ---- the rainbow, and who is at the end of it ----
const BOW_R = PROV.VH * 0.78, BOW_A0 = Math.PI * 1.08, BOW_A1 = Math.PI * 1.92;
// Where a bow that is just showing stands, for a view whose corner is here. By default it is in the quarter of the sky
// away from the sun, as it was; but if a clearing in a wood is anywhere about, one foot of it comes down there.
function bowPlace(camX, camY) {
  const fx = Math.cos(BOW_A1) * BOW_R, fy = Math.sin(BOW_A1) * BOW_R;          // from its centre to its right foot
  const midX = camX + PROV.VW / 2, midY = camY + PROV.VH / 2, F = G && G.field;
  const near = (typeof wildClearings === 'function' ? wildClearings() : [])
    .filter(c => Math.abs(c.x - midX) < PROV.VW * 0.9 && Math.abs(c.y - midY) < PROV.VH * 0.9 && (!F || Math.hypot(c.x - F.x, c.y - F.y) > LEP_SHY + 30))
    .sort((a, b) => Math.hypot(a.x - midX, a.y - midY) - Math.hypot(b.x - midX, b.y - midY));
  if (!near.length) return { cx: camX + PROV.VW * 0.72, cy: camY + PROV.VH * 0.95, lep: null };
  const c = near[0], right = c.x >= midX;                                       // the foot nearer that side of the view lands on it
  return { cx: c.x - (right ? fx : -fx), cy: c.y - fy, lep: { x: c.x, y: c.y, hx: c.x, hy: c.y, state: 'sit', t: 0, a: 1, last: 0 } };
}
// He sits by his pot until somebody comes near or the bow begins to go; then he is up, the pot under his arm, and into
// the trees by the shortest way that is not toward you. Nobody has ever caught one.
const LEP_SHY = 46, LEP_SPEED = 70;
// The coin he lets fall. It lies in the grass where the pot stood until the school walks over it, however long the bow
// has been gone: one gold piece, worth more the further from the town it was dropped.
const lepCoin = (x, y) => 10 + 5 * wildTier(x, y);
function coinTake(coin) {
  const F = G && G.field;
  if (!coin || !F || Math.hypot(F.x - coin.x, F.y - coin.y) > 9) return false;
  G.denarii += coin.v;
  log($t('province.coinTake.a_single_gold_coin_lying_in_the', { v: coin.v }), 'gold');
  return true;
}
function drawCoin(ctx, T, coin, camX, camY) {
  if (coinTake(coin)) { prov.coin = null; if (typeof SFX !== 'undefined') SFX.ui('coin'); if (typeof save === 'function') save(); if (typeof renderWilds === 'function') renderWilds(); return; }
  if (!wildSeen(coin.x, coin.y) || coin.x < camX - 4 || coin.y < camY - 4 || coin.x > camX + PROV.VW + 4 || coin.y > camY + PROV.VH + 4) return;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const age = T - coin.t, fall = age < 0.35 ? Math.round(Math.sin(age / 0.35 * Math.PI) * 5) : 0, x = Math.round(coin.x), y = Math.round(coin.y) - fall;      // it bounces once
  R(x - 1, Math.round(coin.y) + 1, 3, 1, 'rgba(0,0,0,.22)');
  R(x - 1, y - 1, 3, 2, '#e8b545'); R(x - 1, y - 1, 3, 1, '#f5d584'); R(x - 1, y, 1, 1, '#b8862a');
  if (Math.sin(T * 4 + coin.x) > 0.75) { R(x, y - 3, 1, 1, '#fffbe0'); R(x - 2, y - 1, 1, 1, '#fffbe0'); R(x + 2, y - 1, 1, 1, '#fffbe0'); }      // so that it can be found
}
function lepStep(lep, dt, fading) {
  const F = G && G.field;
  if (lep.state === 'sit') {
    if (fading || (F && Math.hypot(F.x - lep.x, F.y - lep.y) < LEP_SHY)) {
      // the nearest trees, counting it against a way that it leads toward whoever is coming
      let best = null, bs = 1e9;
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        const x = lep.x + dx * 10, y = lep.y + dy * 10;
        if (wildTile(x, y) !== T_FOREST) continue;
        const d = Math.hypot(dx, dy) * 10, toward = F ? Math.max(0, 60 - Math.hypot(x - F.x, y - F.y)) * 3 : 0, s = d + toward + (d < 18 ? 40 : 0);
        if (s < bs) { bs = s; best = { x, y }; }
      }
      lep.tx = best ? best.x : lep.x + 60; lep.ty = best ? best.y : lep.y; lep.state = 'run'; lep.t = 0; lep.drop = true;      // and in his hurry, one coin goes over the rim
    }
    return;
  }
  if (lep.state !== 'run') return;
  lep.t += dt;
  if (lep.t < 0.25) return;                                // a moment to snatch up the pot
  const dx = lep.tx - lep.x, dy = lep.ty - lep.y, d = Math.hypot(dx, dy), step = LEP_SPEED * dt;
  if (d > step) { lep.x += dx / d * step; lep.y += dy / d * step; lep.face = dx < 0 ? -1 : 1; }
  if (d <= step || wildTile(lep.x, lep.y) === T_FOREST) lep.a = Math.max(0, lep.a - dt * 3);      // the wood takes him, a little at a time
  if (lep.a <= 0) lep.state = 'gone';
}
function drawLeprechaun(ctx, T, lep, fading, camX, camY) {
  const dt = lep.last ? Math.min(0.1, Math.max(0, T - lep.last)) : 0; lep.last = T;
  lepStep(lep, dt, fading);
  if (lep.drop) { lep.drop = false; prov.coin = { x: lep.hx + 3, y: lep.hy + 2, v: lepCoin(lep.hx, lep.hy), t: T }; }
  if (lep.state === 'gone' || !wildSeen(lep.hx, lep.hy)) return;
  if (lep.x < camX - 12 || lep.y < camY - 16 || lep.x > camX + PROV.VW + 12 || lep.y > camY + PROV.VH + 12) return;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const run = lep.state === 'run' && lep.t >= 0.25, f = lep.face || 1, x = Math.round(lep.x), y = Math.round(lep.y);
  const pot = (px, py) => {                                // black iron, three stub legs, and more gold than it should hold
    R(px - 3, py - 4, 7, 4, '#1c1a1c'); R(px - 4, py - 5, 9, 1, '#2e2a2e'); R(px - 3, py, 1, 1, '#1c1a1c'); R(px + 3, py, 1, 1, '#1c1a1c'); R(px - 3, py - 4, 1, 3, '#3a363a');
    R(px - 3, py - 6, 7, 1, '#e8b545'); R(px - 2, py - 7, 5, 1, '#f5d584'); R(px, py - 8, 2, 1, '#e8b545');
    if (Math.sin(T * 5 + px) > 0.6) R(px - 1 + Math.round(Math.sin(T * 3) * 2), py - 8, 1, 1, '#fffbe0');      // a glint off it
  };
  ctx.globalAlpha = lep.a;
  if (!run) { R(x - 5, y + 1, 13, 1, 'rgba(0,0,0,.2)'); pot(x + 6, y); }
  else R(x - 3, y + 1, 7, 1, 'rgba(0,0,0,.2)');
  const bob = run ? (Math.sin(T * 22) > 0 ? 1 : 0) : 0, by = y - bob;
  // legs: striding when he runs
  if (run) { const s = Math.sin(T * 22) > 0 ? 1 : -1; R(x - 1 + s, by - 2, 1, 2, '#2a4a22'); R(x + 1 - s, by - 2, 1, 2, '#2a4a22'); R(x - 1 + s * 2, by, 1, 1, '#1c1310'); R(x + 1 - s * 2, by, 1, 1, '#1c1310'); }
  else { R(x - 1, by - 2, 1, 2, '#2a4a22'); R(x + 1, by - 2, 1, 2, '#2a4a22'); R(x - 2, by, 2, 1, '#1c1310'); R(x + 1, by, 2, 1, '#1c1310'); }
  R(x - 2, by - 6, 5, 4, '#3f8f3a'); R(x - 2, by - 6, 1, 4, '#2f6f2c'); R(x - 2, by - 3, 5, 1, '#1c1310'); R(x, by - 3, 1, 1, '#e8b545');      // the green coat, its belt and buckle
  R(x - 1, by - 9, 3, 3, '#e3b48f'); R(x - 1, by - 7, 3, 2, '#c8551e'); R(x + (f > 0 ? 1 : -1), by - 8, 1, 1, '#1c1310');                          // face, and the red beard
  R(x - 3, by - 10, 7, 1, '#2f6f2c'); R(x - 2, by - 13, 5, 3, '#3f8f3a'); R(x - 2, by - 11, 5, 1, '#1c1310'); R(x, by - 11, 1, 1, '#e8b545');     // the hat
  if (run) pot(x + f * 5, by - 3);                                                                                                                // the pot goes with him
  else if (Math.sin(T * 0.7) > 0.4) R(x + 3, by - 5, 2, 1, '#e3b48f');                                                                              // counting it, now and then
  ctx.globalAlpha = 1;
}

// ---------- the shadows of the clouds ----------
// The clouds themselves are never seen: the map looks down through them. What is seen is where they keep the sun off
// the ground. One sheet of cloud is made for the whole sky (provCloudField): CLOUD_N squares each way, a square of it to
// two dots of the land, its right edge running on into its left and its foot into its top, so that it can be laid
// beside itself with no seam; and at each square, how thick the cloud is there. It lies in great soft masses with
// thinner sky between, and is ragged at every size down to a few dots: five layers of the same thing, each half as
// large as the last and half as strong.
const CLOUD_N = 512, CLOUD_SOFT = 0.07, CLOUD_RUN = [8, 1.3];      // (CLOUD_SOFT: over how much of the cloud's whole range of thickness the edge of a shadow goes from nothing to whole; CLOUD_RUN: how fast the sky goes over, east and south, in dots a second)
function provCloudField() {
  if (prov.cloudF) return prov.cloudF;
  const N = CLOUD_N, v = new Float32Array(N * N);
  for (let o = 0, cells = 5, amp = 1; o < 5; o++, cells *= 2, amp *= 0.5) {
    const lat = new Float32Array(cells * cells), step = N / cells;
    for (let i = 0; i < lat.length; i++) lat[i] = wildHash(i % cells, Math.floor(i / cells), 2600 + o) * amp;
    for (let y = 0; y < N; y++) { const gy = y / step, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < N; x++) { const gx = x / step, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), c0 = x0 % cells, c1 = (x0 + 1) % cells;
        const a = lat[r0 + c0], b = lat[r0 + c1], c = lat[r1 + c0], d = lat[r1 + c1];
        v[y * N + x] += a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; } }
  }
  // (over: how thick the cloud must be at a square for only so much of the sky to be thicker, found by counting)
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < v.length; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
  const BINS = 1024, count = new Uint32Array(BINS); for (let i = 0; i < v.length; i++) count[Math.min(BINS - 1, Math.floor((v[i] - lo) / (hi - lo) * BINS))]++;
  const over = share => { let n = v.length * share, b = BINS - 1; while (b > 0 && n > count[b]) n -= count[b--]; return lo + (b + 1 - (count[b] ? Math.min(1, n / count[b]) : 0)) / BINS * (hi - lo); };
  return (prov.cloudF = { v, over, span: hi - lo });
}
// The shadow that sheet throws when so much of the sky is cloud (cover, 0 to 1): the squares where the cloud is
// thicker than that leaves room for, whole under the body of a mass and thinning to nothing over the last of its
// edge, in three strengths, a square here and there a strength up so that the steps do not show as bands (as a stain
// on the land is laid: see stainOn). It is painted again only when the sky has changed.
function provCloudSheet(cover) {
  const key = Math.round(clamp(cover, 0, 1) * 24);
  if (prov.cloudCv && prov.cloudKey === key) return prov.cloudCv;
  const N = CLOUD_N, F = provCloudField(), cv = prov.cloudCv || (prov.cloudCv = Object.assign(document.createElement('canvas'), { width: N, height: N })), c = cv.getContext('2d'), im = c.createImageData(N, N), D = im.data;
  const thr = F.over(key / 24), soft = CLOUD_SOFT * F.span, v = F.v, STEP = [0.125, 0.625, 0.875, 0.375];
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const k = (v[i] - thr) / soft; if (k <= 0) continue;
    const s = Math.min(3, k * 3), whole = Math.floor(s), n = whole + (s - whole > STEP[(x & 1) + (y & 1) * 2] ? 1 : 0); if (!n) continue;
    const o = i * 4; D[o] = 14; D[o + 1] = 20; D[o + 2] = 40; D[o + 3] = n * 85;
  }
  c.putImageData(im, 0, 0); prov.cloudKey = key;
  return cv;
}
// And it is laid over the country, going east and a little south on the wind: more of the sky cloud, and its shadow
// darker, when the sky is heavy; fainter as the light goes, and none after dark or in the night of a camp.
function provClouds(ctx, T, camX, camY, sky, wx) {
  const over = Math.min(1, wx.over || 0), a = (0.15 + 0.05 * over) * (1 - sky.night) * clamp((0.6 - sky.night) / 0.2, 0, 1) * (1 - campNight());
  if (a < 0.01 || typeof document === 'undefined') return;
  const sheet = provCloudSheet(0.3 + 0.35 * over), P = CLOUD_N * 2, VW = PROV.VW, VH = PROV.VH;
  const ox = (((camX - Math.floor(T * CLOUD_RUN[0])) % P) + P) % P, oy = (((camY - Math.floor(T * CLOUD_RUN[1])) % P) + P) % P;
  ctx.globalAlpha = a;
  for (let y = 0; y < VH;) { const sy = (oy + y) % P, h = Math.min(P - sy, VH - y);
    for (let x = 0; x < VW;) { const sx = (ox + x) % P, w = Math.min(P - sx, VW - x); ctx.drawImage(sheet, sx / 2, sy / 2, w / 2, h / 2, camX + x, camY + y, w, h); x += w; }
    y += h; }
  ctx.globalAlpha = 1;
}

// What passes overhead. (The shadows of the clouds are laid before this, under the fog: provClouds.) When rain stops
// there is a rainbow for a while; in heavy rain, lightning.
function drawSky(ctx, T, camX, camY, sky, wx) {
  if (prov.coin) drawCoin(ctx, T, prov.coin, camX, camY);
  // The bow. It stands over one piece of country from the moment it shows until it has faded: the school can march
  // toward it, under it and past it. If there is a clearing in a wood near by, that is where it comes down, and
  // somebody is sitting there with what is always said to be at the end of one.
  if (wx.wet > 0.15 && wx.rain < 0.25 && sky.night < 0.2) {
    const bow = prov.bow || (prov.bow = bowPlace(camX, camY));
    const a0 = Math.min(0.3, wx.wet * 0.3), bands = ['220,60,50', '236,150,50', '240,220,80', '90,180,90', '70,130,210', '130,90,190'];
    if (bow.cx + BOW_R + 4 > camX && bow.cx - BOW_R - 4 < camX + PROV.VW && bow.cy - BOW_R - 4 < camY + PROV.VH && bow.cy > camY - 4)
      bands.forEach((c, bi) => { ctx.fillStyle = `rgba(${c},${a0.toFixed(3)})`; const r = BOW_R - bi * 2; for (let an = BOW_A0; an < BOW_A1; an += 0.012) ctx.fillRect(Math.round(bow.cx + Math.cos(an) * r), Math.round(bow.cy + Math.sin(an) * r), 2, 2); });
    if (bow.lep) drawLeprechaun(ctx, T, bow.lep, wx.wet < 0.3, camX, camY);      // the bow is going: so is he
  } else prov.bow = null;
  if (wx.rain > 0.7) {                                               // lightning: the whole country white for an instant, and the stroke itself
    const tick = Math.floor(T * 8), hit = wildHash(tick, 3, 1310) > 0.975, after = wildHash(tick - 1, 3, 1310) > 0.975;
    if (hit || after) { ctx.fillStyle = `rgba(236,240,255,${hit ? 0.22 : 0.08})`; ctx.fillRect(camX, camY, PROV.VW, PROV.VH); }
    if (hit) { const seed = tick; let bx = camX + 30 + wildHash(seed, 4, 1311) * (PROV.VW - 60), by = camY; ctx.fillStyle = '#f4f6ff'; for (let q = 0; q < 26 && by < camY + PROV.VH * (0.35 + wildHash(seed, 5, 1312) * 0.4); q++) { const st = 3 + Math.floor(wildHash(seed, q, 1313) * 5), dx = Math.round((wildHash(q, seed, 1314) - 0.5) * 10); ctx.fillRect(Math.round(Math.min(bx, bx + dx)), Math.round(by), Math.abs(dx) + 1, 1); bx += dx; ctx.fillRect(Math.round(bx), Math.round(by), 1, st); by += st; } }
  }
}

// The small life of the country, each kind where it belongs: butterflies over the meadows, mist lying on the mere,
// fish rising, snow blowing off the high peaks, a bird crossing a wood. After dark, fireflies in the woods and
// over the marsh. Each has its own spot in the world and stays near it; nothing is remembered.
function drawAmbient(ctx, T, R, camX, camY, night) {
  const G0 = 40;
  for (let gy = Math.floor(camY / G0) * G0 - G0; gy < camY + PROV.VH + G0; gy += G0) for (let gx = Math.floor(camX / G0) * G0 - G0; gx < camX + PROV.VW + G0; gx += G0) {
    const a = wildHash(gx, gy, 690), b = wildHash(gy, gx, 691), x0 = gx + a * 30, y0 = gy + b * 30;
    if (x0 < 5 || y0 < 5 || x0 > WILD.W - 5 || y0 > WILD.H - 5 || !wildSeen(x0, y0)) continue;
    const k = wildTile(x0, y0);
    if (night) {
      if ((k === T_FOREST || k === T_MARSH) && a > 0.35) for (let q = 0; q < 3; q++) {      // fireflies
        const ph = a * 20 + q * 2.3, fx = x0 + Math.sin(T * 0.5 + ph) * 12 + q * 5, fy = y0 + Math.cos(T * 0.37 + ph) * 8 - q * 3;
        if (Math.sin(T * 2.1 + ph * 3) > 0.2) { R(fx, fy, 1, 1, '#f8f0a0'); ctx.fillStyle = 'rgba(248,240,160,.25)'; ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 3, 3); }
      }
      continue;
    }
    const reg = wildRegion(x0, y0);
    if (reg === 'The High Fells' && (k === T_PEAK || k === T_HILL) && b > 0.35) {      // snow in the air over the fells, whatever the weather below
      for (let q = 0; q < 4; q++) { const p2 = (T * 0.22 + a * 7 + q * 0.27) % 1; ctx.fillStyle = `rgba(246,248,252,${(0.75 * Math.sin(p2 * Math.PI)).toFixed(2)})`; ctx.fillRect(Math.round(x0 + q * 9 - p2 * 14 + Math.sin(T * 1.3 + q) * 2), Math.round(y0 - 20 + p2 * 34), 1, 1); }
    } else if (reg === 'Greywood' && k === T_FOREST && b > 0.6) {                        // a leaf coming down through the old wood
      const p2 = (T * 0.16 + a * 9) % 1.6; if (p2 < 1) { ctx.fillStyle = ['#b45f2c', '#d4a43a', '#8f4422'][Math.floor(b * 30) % 3]; ctx.fillRect(Math.round(x0 + Math.sin(p2 * 9) * 4), Math.round(y0 - 16 + p2 * 22), Math.sin(p2 * 18) > 0 ? 2 : 1, 1); }
    } else if (reg === 'The Long Meadows' && k === T_MEADOW && b > 0.7) {                // seed on the wind
      for (let q = 0; q < 3; q++) { const p2 = (T * 0.12 + a * 5 + q * 0.33) % 1; ctx.fillStyle = `rgba(250,250,244,${(0.7 * Math.sin(p2 * Math.PI)).toFixed(2)})`; ctx.fillRect(Math.round(x0 + p2 * 40 + q * 6), Math.round(y0 - 4 - p2 * 14 + Math.sin(T * 0.9 + q * 2) * 3), 1, 1); }
    } else if (reg === 'The Quarry Hills' && k === T_HILL && b > 0.9) {                  // a dust devil crossing the dry hills
      const cyc = (T * 0.1 + a * 6) % 3; if (cyc < 1) { const dx0 = x0 - 20 + cyc * 40; for (let q = 0; q < 7; q++) { const an = T * 7 + q * 0.9, rr = 1 + q * 0.7; ctx.fillStyle = `rgba(214,200,160,${(0.55 * Math.sin(cyc * Math.PI) * (1 - q / 9)).toFixed(2)})`; ctx.fillRect(Math.round(dx0 + Math.cos(an) * rr), Math.round(y0 - q * 3), 2, 1); } }
    } else if (reg === 'The Barrow Downs' && (k === T_GRASS || k === T_HILL || k === T_MEADOW) && b > 0.55) {      // fog lying in the hollows of the downs, thick at either end of the day
      const thick = 0.05 + Math.min(0.12, Math.abs(dayPart() - 0.5) * 0.3), mx = x0 + Math.sin(T * 0.07 + a * 9) * 24, w = 26 + Math.floor(a * 30);
      ctx.fillStyle = `rgba(232,236,236,${thick.toFixed(3)})`; ctx.fillRect(Math.round(mx - w / 2), Math.round(y0), w, 4); ctx.fillRect(Math.round(mx - w / 2 + 6), Math.round(y0 - 2), w - 12, 2); ctx.fillRect(Math.round(mx - w / 2 + 4), Math.round(y0 + 4), w - 10, 2);
    } else if (reg === 'The Salt Shore' && k === T_SAND && b > 0.5 && wildTile(x0 - 10, y0) === T_WATER) {      // spray thrown up where the sea comes in
      const p2 = (T * 0.5 + a * 4) % 1; for (let q = 0; q < 4; q++) { ctx.fillStyle = `rgba(240,248,252,${(0.8 * (1 - p2)).toFixed(2)})`; ctx.fillRect(Math.round(x0 - 6 + q * 2 + p2 * 3), Math.round(y0 + q * 3 - Math.sin(p2 * Math.PI) * (4 + q)), 1, 1); }
    }
    if (k === T_MEADOW && a > 0.45 && sceneSeason() < 2) {      // a butterfly, going from flower to flower (while there are flowers)
      const ph = a * 30, bx = x0 + Math.sin(T * 0.8 + ph) * 12 + Math.sin(T * 2.7 + ph) * 3, by = y0 + Math.cos(T * 0.6 + ph) * 8 + Math.sin(T * 3.3 + ph) * 2, open = Math.sin(T * 14 + ph) > 0, c = ['#f4f4f0', '#f2d060', '#e8a0c0', '#a8c0f0'][Math.floor(b * 4)];
      R(bx, by, 1, 1, '#2a1c14'); if (open) { R(bx - 1, by - 1, 1, 2, c); R(bx + 1, by - 1, 1, 2, c); } else R(bx, by - 1, 1, 1, c);
    } else if (k === T_MARSH && a > 0.3) {           // mist lying low and moving
      const mx = x0 + Math.sin(T * 0.12 + a * 9) * 18, w = 18 + Math.floor(b * 22);
      ctx.fillStyle = 'rgba(220,230,225,.10)'; ctx.fillRect(Math.round(mx - w / 2), Math.round(y0), w, 3); ctx.fillRect(Math.round(mx - w / 2 + 5), Math.round(y0 - 2), w - 10, 2); ctx.fillRect(Math.round(mx - w / 2 + 3), Math.round(y0 + 3), w - 8, 1);
    } else if (k === T_WATER && a > 0.55) {          // a fish rising: a ring that widens and is gone
      const cyc = (T * 0.35 + a * 7) % 4;
      if (cyc < 1) { const r = 1 + Math.floor(cyc * 4); ctx.fillStyle = `rgba(230,243,250,${(0.7 * (1 - cyc)).toFixed(2)})`; ctx.fillRect(Math.round(x0 - r), Math.round(y0), r * 2 + 1, 1); ctx.fillRect(Math.round(x0 - r + 1), Math.round(y0 - 1), Math.max(1, r * 2 - 1), 1); if (cyc < 0.2) { ctx.fillStyle = '#c9d2de'; ctx.fillRect(Math.round(x0), Math.round(y0 - 2), 1, 2); } }
    } else if (k === T_PEAK && a > 0.5) {            // snow blowing off the tops
      for (let q = 0; q < 4; q++) { const p2 = (T * 0.5 + a * 5 + q * 0.25) % 1; ctx.fillStyle = `rgba(244,246,250,${(0.6 * (1 - p2)).toFixed(2)})`; ctx.fillRect(Math.round(x0 + p2 * 26 + q * 3), Math.round(y0 - 14 - q * 4 + p2 * 6), 2, 1); }
    } else if (k === T_FOREST && a > 0.7) {          // a bird going over the trees
      const cyc = (T * 0.2 + a * 11) % 6;
      if (cyc < 1) { const bx = x0 - 30 + cyc * 60, by = y0 - 10 - Math.sin(cyc * Math.PI) * 8, fl = Math.sin(T * 16 + a * 9) > 0 ? 1 : 0, c = b > 0.5 ? '#3a2a22' : '#5a6a8a'; R(bx - 1, by - fl, 1, 1, c); R(bx, by, 1, 1, c); R(bx + 1, by - fl, 1, 1, c); }
    } else if (k === T_SAND && a > 0.75) {           // sandpipers, running at the water's edge
      const run = Math.sin(T * 0.9 + a * 12) * 14;
      for (let q = 0; q < 2 + Math.floor(b * 2); q++) { const sx = x0 + run + q * 4, sy = y0 + (q % 2) * 2; R(sx, sy, 2, 1, '#e8e2d2'); R(sx + (Math.cos(T * 0.9 + a * 12) > 0 ? 2 : -1), sy, 1, 1, '#3a2a22'); R(sx + (Math.sin(T * 18 + q) > 0 ? 0 : 1), sy + 1, 1, 1, '#3a2a22'); }
    } else if ((k === T_GRASS || k === T_HILL) && a > 0.93) {      // a hare, sitting up, then off
      const cyc = (T * 0.15 + a * 13) % 5, mv = cyc > 4, hx = x0 + (mv ? (cyc - 4) * 40 * (b > 0.5 ? 1 : -1) : 0), hop = mv && Math.sin(T * 14) > 0 ? 1 : 0;
      R(hx, y0 - 2 - hop, 3, 2, '#9a8466'); R(hx + (b > 0.5 ? 3 : -1), y0 - 3 - hop, 1, 2, '#9a8466'); R(hx + (b > 0.5 ? 3 : -1), y0 - 5 - hop, 1, 2, '#8a7456'); R(hx + (b > 0.5 ? -1 : 3), y0 - 1 - hop, 1, 1, '#e8e2d2');
    }
  }
}

// Those who use the roads: carters, pilgrims, a file of soldiers, a merchant with his donkey, a man in a hurry on a
// horse. Each keeps to one road and goes up and down it for ever; where he is comes from the clock, like the herds.
const TRAVEL_HALT = 5;      // seconds a traveller stands at the end of his road before he turns back
const TRAVEL_SPEED = { rider: 3.4, runner: 2.8, cart: 1.1, oxwagon: 0.8, litter: 1.2, soldiers: 1.8, wedding: 1, funeral: 0.7, rite: 0.8 };      // road tiles a second; anybody else, 1.4 (see drawTraffic, and provRuts)
const TRAVELLERS = ['cart', 'pilgrim', 'soldiers', 'merchant', 'rider', 'herdsman', 'litter', 'mules', 'woodman', 'oxwagon', 'runner', 'family'];
// The town's gates, as doorways. Whoever comes up a road to the town goes in at a gate as the lanista goes in at a door
// in the town itself (village.js): up to the arch, growing small in it (a little smaller than the gateway), and gone;
// and whoever leaves comes out of it the same way. A gate stands only where a road comes in, as the town is drawn.
const GATE = { reach: 18, small: 0.42, side: 9 };
function townGates() {
  if (prov.gates) return prov.gates;
  const tx = WILD.TOWN.x, ty = WILD.TOWN.y, gx = Math.floor(tx / 10) * 10 + 5, road = (x, y) => { const k = wildTile(x, y); return k === T_ROAD || k === T_BRIDGE; };
  const g = [{ x: tx + 20, y: ty + 3, ax: 'x' }];                                    // the east gate is always there
  if (road(gx, ty + 20)) g.push({ x: gx, y: ty + 15, ax: 'y' });
  if (road(gx, ty - 35)) g.push({ x: gx, y: ty - 24, ax: 'y' });
  if (road(tx - 52, ty)) g.push({ x: tx - 45, y: ty + 3, ax: 'x' });
  return (prov.gates = g);
}
// Inside the walls, where nobody on the roads is drawn.
const inTownWalls = (x, y) => x >= WILD.TOWN.x - 45 && x <= WILD.TOWN.x + 20 && y >= WILD.TOWN.y - 24 && y <= WILD.TOWN.y + 15;
// How far into a gateway something at (x, y) is: 0 out on the road, 1 under the arch; and which gate.
function gateDepth(x, y) {
  let k = 0, at = null;
  for (const g of townGates()) {
    const along = g.ax === 'x' ? Math.abs(x - g.x) : Math.abs(y - g.y), off = g.ax === 'x' ? Math.abs(y - g.y) : Math.abs(x - g.x);
    if (off <= GATE.side && 1 - along / GATE.reach > k) { k = 1 - along / GATE.reach; at = g; }
  }
  return { k, g: at };
}
// Before drawing something on the road at (x, y): -1 if it is gone in and not to be drawn at all, 0 if it is out on the
// road and drawn as it is, and otherwise how far in it is, with the canvas set to draw it small and drawn in to the
// middle of the gateway. Whatever this returns is handed to gateLeave when the drawing is done.
function gateEnter(ctx, x, y) {
  const { k, g } = gateDepth(x, y);
  if (k <= 0) return 0;
  if (k >= 0.97) return -1;
  const s = 1 - GATE.small * k, px = g.ax === 'x' ? x : x + (g.x - x) * k, py = g.ax === 'y' ? y : y + (g.y - y) * k;
  ctx.save(); if (k > 0.8) ctx.globalAlpha = (1 - k) / 0.2;
  ctx.translate(px, py); ctx.scale(s, s); ctx.translate(-x, -y);
  return k;
}
function gateLeave(ctx, k) { if (k > 0) ctx.restore(); }
// A string of things on a road (a carter, his beast, his cart) goes one behind another along the way it is going. Each
// is drawn where it would stand on a road running across the map, so many pixels ahead of the leader (off, less than
// nothing for behind); on a road running up or down the map the same things are set out up and down it instead, each
// clear of the one above by most of its own height (h), and the further ones drawn first.
// Given the way itself (along: where on it a point so far ahead of the leader lies), each thing is set on the way at
// its own place, as the men of the column follow the lanista: so a cart comes round a bend behind its mule, and does
// not swing out over the grass. How far apart they go is what it would be across the map where the way runs across,
// what it would be up and down where it runs up and down, and between the two on a slant.
// What joins two of them (the shafts of a cart, the pole of a litter, a drag rope) is given as a link: an end on each,
// where it would be on a road running across the map. It is drawn from the one to the other wherever the way has
// put them, and under them both.
const ROW_REACH = 16;
// How such a row lies on its way: for each of them (off: its place on a road across the map; h: its height), how far
// along the way it is put from the leader (far), and on a road straight up or down how far below him (down). What comes
// back is how much the way runs up and down just here: 0 across the map, 1 straight up or down it. (Kept apart from the
// drawing, since whoever lays a cart's ruts must know where on the road the cart is: provRuts.)
function rowFar(parts, along, face) {
  const on = along && along(ROW_REACH), back = along && along(-ROW_REACH), hx = on ? on.x - back.x : 0, hy = on ? on.y - back.y : 0;
  const vert = along ? (Math.abs(hx) + Math.abs(hy) > 0.01 ? Math.abs(hy) / (Math.abs(hx) + Math.abs(hy)) : 0) : (face === 'up' || face === 'down' ? 1 : 0);
  if (!vert && !along) return 0;
  const v = along ? (hy >= 0 ? 1 : -1) : face === 'down' ? 1 : -1;
  parts.sort((a, b) => v * (a.off - b.off));
  let yy = 0; parts.forEach((q, i) => { if (i) yy += Math.round(q.h * 0.75) + 2; q.y = yy; });
  const ref = parts.reduce((m, q) => Math.abs(q.off) < Math.abs(m.off) ? q : m, parts[0]).y;
  parts.forEach(q => { q.down = q.y - ref; q.far = q.off + (v * q.down - q.off) * vert; });
  return vert;
}
function rowOf(ctx, d, face, along) {
  const parts = [], links = [];
  return {
    part(off, fn, h) { parts.push({ off, fn, h: h || 12 }); return this; },
    link(offA, xa, ya, offB, xb, yb, c) { links.push({ offA, xa, ya, offB, xb, yb, c }); return this; },
    draw() {
      if (!parts.length) return;
      // which way the way runs here is taken over a long stretch of it, before the leader and behind: a road that goes
      // down the map in steps is then one slant, and they do not close up and open out again at every step of it
      const lead = along && along(0), vert = rowFar(parts, along, face);
      if (!vert && !along) parts.forEach(q => { q.tx = 0; q.ty = 0; });
      else if (!along) parts.forEach(q => { q.tx = -d * q.off; q.ty = q.down; });
      else {
        parts.forEach(q => { const at = along(q.far); q.tx = Math.round(at.x - lead.x) - d * q.off; q.ty = Math.round(at.y - lead.y); });
        parts.sort((a, b) => a.ty - b.ty);
      }
      // on the slate each of them stands for itself, to be put in its turn among whatever else is on the road; and what
      // joins them goes down before the first of them
      const rec = ctx === provRec.ctx ? provRec : null, base = rec && rec.here();
      if (base && links.length) rec.sub(base, 0, Math.min(...parts.map(q => q.ty)) - 0.01, 'flat');
      for (const l of links) {
        const a = parts.find(q => q.off === l.offA), b = parts.find(q => q.off === l.offB); if (!a || !b) continue;
        const x0 = l.xa + a.tx, y0 = l.ya + a.ty, x1 = l.xb + b.tx, y1 = l.yb + b.ty, n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
        ctx.fillStyle = l.c; for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1);
      }
      parts.forEach(q => { if (base) rec.sub(base, q.tx + d * q.off, q.ty); ctx.save(); ctx.translate(q.tx, q.ty); q.fn(); ctx.restore(); });
    },
  };
}
// A road as it was laid (a list of tile centres), measured: its points, how far along each is, and how long it is.
function lineOf(way) {
  if (way.line) return way.line;
  const pts = way.map(q => ({ x: q[0], y: q[1] })), len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return (way.line = { pts, len, total: len[len.length - 1] });
}
// Where along a way, so far from its start; and past either end of it, straight on as it was going there.
function wayOn(W, d) {
  if (d >= 0 && d <= W.total) return wayAt(W, d);
  const n = W.pts.length, a = d < 0 ? W.pts[0] : W.pts[n - 1], b = d < 0 ? W.pts[1] : W.pts[n - 2], seg = Math.hypot(a.x - b.x, a.y - b.y) || 1, over = d < 0 ? -d : d - W.total;
  return { x: a.x + (a.x - b.x) / seg * over, y: a.y + (a.y - b.y) / seg * over };
}
// How a beast on the road steps, and how a wheel turns: by the ground covered, not by the clock (as the herds do: see
// drawHerds), so that a mule going slowly steps slowly, one standing stands, and a cart's wheels roll as far as the
// cart has come. gaitOf: which of the four moments of a stride (-1 standing); rollOf: how far round the wheel is.
// (run: how far it has come along its road, where that is known: see shuttleAt. Else it is told from where it stands.)
const wentOf = C => C.run !== undefined ? C.run : C.x * 1.3 + C.y * 1.7, gaitOf = C => C.moving ? Math.floor(wentOf(C) * 0.9) & 3 : -1, rollOf = C => Math.floor(wentOf(C) / 2.2);
const GAIT_H = [0, 1, 1, 0], GAIT_F = [0, 0, -1, -1];
// Its legs, side on (hind and fore where they stand at rest, the top of them, how long): the hind foot lifted and set
// forward, the fore foot following, each drawn back under the beast as it goes over it; and the pair on the far side
// (far: their colour) half a stride behind.
function beastLegs(R, hx, fx, top, lg, c, d, ph, far) {
  const leg = (lx, pk, fore, col) => R(lx + (ph < 0 ? 0 : (fore ? GAIT_F : GAIT_H)[pk] * d), top, 1, lg - (ph >= 0 && lg > 1 && pk === (fore ? 0 : 1) ? 1 : 0), col);
  if (far) { leg(hx + d, (ph + 2) & 3, false, far); leg(fx - d, (ph + 2) & 3, true, far); }
  leg(hx, ph & 3, false, c); leg(fx, ph & 3, true, c);
}
// A cart wheel, with a pale spoke that goes round it as it rolls (turn: see rollOf; d: which way the cart is going).
function cartWheel(R, x, y, turn, d) {
  R(x, y, 4, 4, '#3a2a1c'); R(x + 1, y + 1, 2, 2, '#8a6a3a');
  const q = ((d > 0 ? turn : -turn) % 4 + 4) % 4, sp = [[1, 0], [3, 1], [2, 3], [0, 2]][q]; R(x + sp[0], y + sp[1], 1, 1, '#b89a5e');
}
// A beast of burden going up the map or down it, seen end on: from behind (up), its rump and tail and its ears beyond;
// from in front, its face. Narrow, as the horses of the column are when they go that way.
function beastEnd(R, bx, by, c, up, big, step) {
  const w = big ? 7 : 5, h = big ? 6 : 5, x0 = bx - (w >> 1), top = by - h - 2, dk = shade(c, 0.6), lt = shade(c, 1.15);
  R(x0, by + 1, w + 1, 1, 'rgba(0,0,0,.22)');
  R(x0, by - 2, 1, 3 - (step === 1 ? 1 : 0), dk); R(x0 + w - 1, by - 2, 1, 3 - (step === 2 ? 1 : 0), dk);      // two legs showing, lifted in turn
  R(x0, top, w, h, c); R(x0, top, 1, h, lt); R(x0 + w - 1, top, 1, h, dk);                      // the barrel of it
  R(x0, top - 2, 1, 2, c); R(x0 + w - 1, top - 2, 1, 2, c);                                     // ears
  if (up) { R(x0 + 1, top - 1, w - 2, 1, c); R(bx, top + 2, 1, h - 1, dk); }                    // the poll between them; the tail toward you
  else { R(x0 + 1, top, w - 2, h - 1, lt); R(x0 + 1, top + 1, 1, 1, '#1c1310'); R(x0 + w - 2, top + 1, 1, 1, '#1c1310'); R(x0 + 1, top + h - 2, w - 2, 1, dk); beastBreath(R, x0 + w, top + h - 2, 0, bx); }      // its face: eyes, and a dark muzzle; and its breath, in the cold, to one side of it (from behind there is none to be seen, as with a man)
}
// ---------- occasions on the roads ----------
// Not everybody on a road is going to market. On about two days in five one road of the province has an occasion on
// it, the same one all that day: a wedding party bringing the bride home, a funeral going out to the tombs, or a
// procession taking a white ox to be sacrificed. (provOccasion: which, and on which road; nothing of it is kept in the
// save, and nothing comes of it: it is there to be met.) There is no wedding in winter.
function provOccasion() {
  const ways = prov.ways; if (!ways || !ways.length) return null;
  const day = Math.floor((typeof G !== 'undefined' && G && G.day) || 0);
  if (prov.occ && prov.occ.day === day && prov.occ.n === ways.length) return prov.occ.it;
  let it = null;
  if (wildHash(day, 3, 1710) < 0.42) {
    const k = wildHash(day, 5, 1711), winter = typeof sceneSeason === 'function' && sceneSeason() === 3;
    const kind = k < 0.4 ? (winter ? 'rite' : 'wedding') : k < 0.7 ? 'funeral' : 'rite';
    // It sets out from the town, so it has a road that starts there; and it is going somewhere: a rite to a shrine if a
    // road leads to one, a funeral to the tombs, and a wedding anywhere but the tombs.
    // (A shrine is a shrine, whatever is asked of whoever comes to it: the one on the shore is where vows are paid.)
    const sites = typeof wildSites === 'function' ? wildSites() : [], ends = ways.map((way, wi) => { const W = lineOf(way), a = W.pts[0], b = W.pts[W.pts.length - 1]; let what = ''; for (const st of sites) if (Math.hypot(st.x - b.x, st.y - b.y) < 80 && (st.kind === 'shrine' || st.kind === 'vow' || st.kind === 'barrow')) what = st.kind === 'barrow' ? 'barrow' : 'shrine'; return { wi, town: inTownWalls(a.x, a.y), what }; }).filter(e => e.town);
    const want = kind === 'rite' ? 'shrine' : kind === 'funeral' ? 'barrow' : '', fit = ends.filter(e => want ? e.what === want : e.what !== 'barrow'), from = fit.length ? fit : ends;
    if (from.length) it = { kind, wi: from[Math.floor(wildHash(day, 7, 1712) * from.length) % from.length].wi, phase: wildHash(day, 9, 1713), seed: day };
  }
  prov.occ = { day, n: ways.length, it };
  return it;
}
// Where an occasion is on its road. It does not turn about where it stands, as a carter does. It goes out from the
// town until the last of it has gone in at the far end (to the tomb, the shrine, the house), is not seen for a while,
// and then comes home the same way, and in at the gate. (len: how long the file is. d: how far along the road its
// leader is, which is more than the road is long, or less than nothing, while he is out of sight. home: coming back.)
const OCCASION_LEN = 130, OCCASION_STAY = 40;
function occasionAt(W, T, speed, phase) {
  const go = (W.total + OCCASION_LEN) / speed, cyc = (go + OCCASION_STAY) * 2, t = (((T + phase * cyc) % cyc) + cyc) % cyc, home = t >= go + OCCASION_STAY;
  return { home, moving: t < go || (home && t < go * 2 + OCCASION_STAY), d: t < go ? t * speed : !home ? W.total + OCCASION_LEN : Math.max(-OCCASION_LEN, W.total - (t - go - OCCASION_STAY) * speed) };
}
// And the occasion itself. Everybody in it is set on the road at his own place behind whoever leads, as the men of
// the column follow the lanista, so that it goes round a bend as a file, each of them facing the way the road runs
// where he is, and behind a tree or before it for himself. Whoever has not yet come out at the gate, or has gone in
// at the far end, is not drawn. Coming home it is not what it was going out: the dead man is left at the tomb, the
// ox at the altar, and the bride and her husband where they were going. W: the road. P: where on it (occasionAt).
function drawOccasion(ctx, T, R, W, P, kind, seed, inView) {
  const home = P.home, fl = Math.sin(T * 13) > 0 ? 1 : 0, skin = '#d9a57c', wood = '#6b4f2c', sg = home ? -1 : 1;
  let d = 1, face = 'right', side = true, gait = -1;      // of whoever is being drawn now (see at)
  const hv = q => wildHash(seed, q, 1720), pick = (list, q) => list[Math.floor(hv(q) * list.length) % list.length];
  // one of them, so far along the road from the leader (behind him: less than nothing); fn draws him with his feet at px, py
  const mid = Math.max(8, Math.min(W.total - 8, P.d)), ahead = wayOn(W, mid + 8), behind = wayOn(W, mid - 8), run = Math.abs(ahead.x - behind.x) + Math.abs(ahead.y - behind.y), apart = 1 + 0.4 * (run > 0.01 ? Math.abs(ahead.y - behind.y) / run : 0);      // (on a road that runs up or down the map they go further apart, a man being taller than he is wide)
  const at = (off, wide, fn, lamp) => {
    const dm = P.d + sg * off * apart; if (dm < 0 || dm > W.total) return;      // (not out at the gate yet, or gone in at the far end)
    const p = wayAt(W, dm), px = Math.round(p.x), py = Math.round(p.y); if (!inView(px, py, 24) || inTownWalls(px, py) || !wildSeen(px, py)) return;
    const on = wayOn(W, dm + sg * FACE_REACH), was = wayOn(W, dm - sg * FACE_REACH), dx = on.x - was.x, dy = on.y - was.y;
    face = Math.abs(dy) > Math.abs(dx) * 1.25 ? (dy >= 0 ? 'down' : 'up') : (dx >= 0 ? 'right' : 'left'); side = face === 'left' || face === 'right'; d = Math.abs(dx) > Math.abs(dy) * 0.2 ? (dx >= 0 ? 1 : -1) : 1; gait = P.moving ? Math.floor(dm * 0.9) & 3 : -1;
    const g = provAt(px, py, wide), gk = gateEnter(ctx, px, py); if (gk < 0) return;      // (in at the gate, or coming out of it: drawn small, as everybody on the roads is there)
    g.folk = lamp !== 'beast'; if (lamp === true && !gk) g.lamp = 10;      // (a beast is drawn at its own size, as the herds are; whoever walks, at the size men are out here)
    fn(px, py); gateLeave(ctx, gk);
  };
  const man = (px, py, tunic, hair, extra) => provMan(ctx, px, py, Object.assign({ face, t: T, walk: T * 7 + px * 0.9 + py * 0.6, moving: P.moving, tunic, hair: hair || '#3a2a1c', hood: prov.rainy ? shade(tunic, 0.62) : null }, extra));
  const hairs = ['#3a2a1c', '#6a4a2a', '#2a1c14', '#8a8a8a'];
  const pipes = (px, py) => { if (face === 'up') return; R(px + (side ? d * 3 : -1), py - 12, side ? 4 : 1, side ? 1 : 4, '#c9a763'); R(px + (side ? d * 3 : 1), py - 11, side ? 3 : 1, side ? 1 : 4, '#a8853f'); };      // the double pipe, at his mouth
  const basket = (px, py, c) => { R(px - 2, py - 20, 5, 3, '#c9a763'); R(px - 2, py - 20, 5, 1, '#a8853f'); R(px - 1, py - 21, 3, 1, c); };      // carried on the head
  if (kind === 'wedding') {
    // a piper before them, a boy with the torch of whitethorn, the bride under her flame-coloured veil with the groom beside
    // her in a wreath, and the guests after, in whatever they have that is bright, throwing nuts and flowers
    const gay = ['#b93a2e', '#2f6db8', '#c9a21e', '#7a2a8a', '#3f7a5a', '#d8763a'];
    at(0, 6, (px, py) => { man(px, py, '#3f7a5a', '#3a2a1c'); pipes(px, py); }, true);
    at(-9, 6, (px, py) => { man(px, py, '#e8e2d2', '#6a4a2a'); const tx = px + (side ? d * 4 : 4); R(tx, py - 19, 1, 10, wood); R(tx - (fl ? 1 : 0), py - 22 - fl, 2, 3 + fl, '#e2702a'); R(tx, py - 21, 1, 2, '#f5c04a'); }, true);
    if (!home) at(-19, 6, (px, py) => { man(px, py, '#f6f1e4', '#3a2a1c', { hood: '#e8792e' });
      for (let q = 0; q < 9; q++) { const p = (T * 0.7 + q / 9) % 1; ctx.globalAlpha = 1 - p * p; R(px - 10 + ((q * 7 + Math.floor(T * 0.7 + q / 9) * 5) % 21), py - 28 + p * 24, q % 2 ? 2 : 1, 1, q % 3 === 0 ? '#ffffff' : q % 3 === 1 ? '#f4c0cc' : '#e8d070'); } ctx.globalAlpha = 1; });      // what is thrown over her, coming down
    if (!home) at(-27, 6, (px, py) => { man(px, py, '#f1ead8', '#3a2a1c', { stripe: '#7a2a8a' }); R(px - 2, py - 15, 5, 1, '#6f9a4a'); R(px - 1, py - 15, 1, 1, '#f4c0cc'); R(px + 2, py - 15, 1, 1, '#ffffff'); });
    for (let q = 0; q < 5; q++) at((home ? -19 : -37) - q * 8, 6, (px, py) => { const c = gay[(q + Math.floor(hv(3) * 6)) % 6], up = !home && Math.sin(T * 3.1 + q * 1.9) > 0.3; man(px, py, c, hairs[(q + 1) % 4]);
      if (q === 2 && !home) basket(px, py, '#f4c0cc'); else if (up) { R(px + (side ? d * 3 : 3), py - 17, 1, 5, skin); if (q % 2) R(px - (side ? d * 3 : 3), py - 16, 1, 4, skin); } });      // an arm up, throwing
  } else if (kind === 'funeral') {
    // the horn before; the women who are paid to wail, their arms up; the bier on four shoulders, the dead under a
    // white cloth with a wreath on it; and the household after, in dark wool with their heads covered
    const dark = ['#3a3836', '#4a4642', '#2e2c2a', '#55504a'], veil = '#242220';
    at(0, 6, (px, py) => { man(px, py, dark[0], '#8a8a8a'); if (face !== 'up') { const hx = px + (side ? d * 3 : 2); R(hx, py - 12, 2, 1, '#c9a21e'); R(hx + (side ? d : 1), py - 16, 1, 4, '#c9a21e'); R(hx + (side ? 0 : 0), py - 17, 2, 1, '#e3b04a'); } }, true);
    for (let q = 0; q < 2; q++) at(-9 - q * 7, 6, (px, py) => { man(px, py, dark[1 + q], '#3a2a1c', { hood: veil }); if (!home && Math.sin(T * 2.2 + q * 2.4) > -0.2) { R(px - 3, py - 18, 1, 5, skin); R(px + 3, py - 18, 1, 5, skin); } });
    if (home) for (let q = 0; q < 4; q++) at(-25 - q * 7, 6, (px, py) => man(px, py, dark[(q + 2) % 4], hairs[q % 4]));      // the four who carried him, walking home with nothing on their shoulders
    else at(-34, 12, (px, py) => {      // (and a light goes with it after dark, as one goes before)
      if (side) { for (const o of [9, -9]) man(px + d * o, py, dark[o > 0 ? 0 : 3], hairs[o > 0 ? 0 : 2]); R(px - 11, py - 12, 23, 1, wood); R(px - 7, py - 13, 15, 1, '#8a6a3a'); R(px - 6, py - 16, 13, 3, '#efe8d8'); R(px - 6, py - 16, 13, 1, '#ffffff'); R(px + d * 4 - 1, py - 17, 3, 1, '#efe8d8'); R(px - d * 2 - 1, py - 17, 3, 1, '#4f7a3a'); R(px - d * 2, py - 17, 1, 1, '#c23b2e'); }
      else { man(px - 4, py - 7, dark[0], hairs[0]); man(px + 4, py - 7, dark[3], hairs[2]); R(px - 4, py - 13, 9, 1, '#8a6a3a'); R(px - 3, py - 19, 7, 6, '#efe8d8'); R(px - 3, py - 19, 7, 1, '#ffffff'); R(px - 1, py - (face === 'down' ? 15 : 19), 3, 1, '#4f7a3a'); man(px - 4, py + 4, dark[1], hairs[1]); man(px + 4, py + 4, dark[2], hairs[3]); }
    }, true);
    for (let q = 0; q < 5; q++) at(-54 - q * 8, 6, (px, py) => { man(px, py, dark[q % 4], hairs[q % 4], q % 2 ? { hood: veil } : null); if (q === 4) R(px + (side ? d * 4 : 4), py - 14, 1, 14, wood); });      // (the last of them old, on a stick)
  } else {
    // a rite: the god's image carried before on a pole, the priest with his head covered, the white ox with gilded
    // horns and a garland on its neck, the man with the axe behind it, a piper, and the worshippers in wreaths
    at(10, 6, (px, py) => { man(px, py, '#e8e2d2', '#6a4a2a'); const sx = px + (side ? d * 4 : 4); R(sx, py - 27, 1, 21, wood); R(sx - 2, py - 33, 5, 6, '#e3b04a'); R(sx - 1, py - 32, 3, 4, '#f5d584'); R(sx, py - 31, 1, 2, '#a8782a'); R(sx - 2, py - 27, 5, 1, '#a02d22'); }, true);
    at(0, 6, (px, py) => man(px, py, '#f4f0e6', '#c9c2b2', { hood: '#f4f0e6', stripe: '#7a2a8a' }));
    if (!home) at(-12, 9, (px, py) => { roadBeast(R, px, py, '#f1ead8', true, d, face, gait); if (side) { R(d > 0 ? px + 3 : px - 5, py - 7, 3, 1, '#c23b2e'); R(d > 0 ? px + 2 : px - 3, py - 6, 2, 1, '#4f7a3a'); R(d > 0 ? px + 4 : px - 5, py - 6, 2, 1, '#f2e06a'); R(d > 0 ? px + 5 : px - 6, py - 12, 2, 1, '#e3b04a'); } else { R(px - 3, py - (face === 'down' ? 7 : 9), 7, 1, '#c23b2e'); R(px - 1, py - (face === 'down' ? 6 : 8), 3, 1, '#4f7a3a'); } }, 'beast');
    at(home ? -10 : -25, 6, (px, py) => { man(px, py, '#8a6a4a', '#2a1c14'); const ax = px + (side ? d * 4 : 4); R(ax, py - 20, 1, 12, wood); R(ax - (side && d < 0 ? 2 : 0), py - 21, 3, 3, '#c1c7cc'); });
    at(home ? -19 : -33, 6, (px, py) => { man(px, py, '#3f7a5a', '#3a2a1c'); pipes(px, py); });
    for (let q = 0; q < 5; q++) at((home ? -28 : -42) - q * 8, 6, (px, py) => { man(px, py, pick(['#e8e2d2', '#d8cfb8', '#c9b890', '#e8d8b0'], 10 + q), hairs[q % 4]); R(px - 2, py - 15, 5, 1, '#6f9a4a'); if (home) return; if (q === 1) basket(px, py, '#c23b2e'); else if (q === 3) { R(px + (side ? d * 3 : 3), py - 9, 3, 2, '#b8703c'); R(px + (side ? d * 3 : 3), py - 10, 3, 1, '#8a4a22'); } });      // a wreath on every head; one with a basket of fruit, one with a jar of wine
  }
}
// A beast of the roads, feet at bx, by: a mule or an ox (big), from the side or end on, stepping by the ground it covers.
function roadBeast(R, bx, by, c, big, d, face, gait) { if (face === 'up' || face === 'down') return beastEnd(R, bx, by, c, face === 'up', big, gait === 0 ? 1 : gait === 2 ? 2 : 0); const w = big ? 9 : 7; R(bx - (w >> 1), by + 1, w + 1, 1, 'rgba(0,0,0,.22)'); R(bx - (w >> 1), by - (big ? 6 : 5), w, big ? 4 : 3, c); R(d > 0 ? bx + (w >> 1) : bx - (w >> 1) - 2, by - (big ? 9 : 7), 2, 4, c); R(d > 0 ? bx + (w >> 1) + 1 : bx - (w >> 1) - 3, by - (big ? 9 : 7), 2, 2, c); R(d > 0 ? bx + (w >> 1) : bx - (w >> 1) - 1, by - (big ? 11 : 9), 1, 2, shade(c, 0.7)); beastLegs(R, d > 0 ? bx - (w >> 1) : bx + (w >> 1) - 1, d > 0 ? bx + (w >> 1) - 1 : bx - (w >> 1), by - 2, 3, shade(c, 0.6), d, gait, big ? shade(c, 0.42) : null); R(d > 0 ? bx - (w >> 1) - 1 : bx + (w >> 1) + 1, by - (big ? 5 : 4), 1, 3, shade(c, 0.6)); beastBreath(R, d > 0 ? bx + (w >> 1) + 3 : bx - (w >> 1) - 4, by - (big ? 7 : 5), d, bx);
}
// A beast's breath, in the cold, as a man has his (provBreath): a small cloud from its muzzle, at mx, my, that grows
// as it goes up and away the way the beast faces (d: 1 right, -1 left, 0 where it comes toward you, end on) and is
// gone, and comes again. key: something of its own, so that two beasts in a team do not breathe together.
function beastBreath(R, mx, my, d, key) {
  if (prov.landSe !== 3) return;
  const u = performance.now() / 2600 + key * 0.017, p = (u - Math.floor(u)) / 0.45; if (p >= 1) return;
  const qw = p < 0.25 ? 1 : p < 0.6 ? 2 : 3, qh = p < 0.25 ? 1 : 2, a = 1 - p * p, qx = Math.round(d > 0 ? mx + p * 3 : d < 0 ? mx - p * 3 : mx + p * 2) - (d < 0 ? qw - 1 : 0), qy = Math.round(my - p * 3);
  R(qx, qy - qh + 2, qw, qh, 'rgba(125,144,170,' + (0.7 * a).toFixed(2) + ')'); R(qx, qy - qh + 1, qw, qh, 'rgba(255,255,255,' + (0.9 * a).toFixed(2) + ')');
}
function drawTraffic(ctx, T, R, inView) {
  const occ = provOccasion();
  (prov.ways || []).forEach((way, wi) => {
    const len = way.length - 1, n0 = len > 60 ? 3 : 2, n = n0 + (occ && occ.wi === wi ? 1 : 0);
    for (let j = 0; j < n; j++) {
      const feast = j === n0, hv = q => wildHash(wi * 17 + j, q, 680), kind = feast ? occ.kind : TRAVELLERS[Math.floor(hv(1) * TRAVELLERS.length)];      // (feast: the day's occasion, which has this road: see provOccasion)
      const speed = TRAVEL_SPEED[kind] || 1.4;      // road tiles a second
      if (feast) { const W = lineOf(way), P = occasionAt(W, T, speed * 10, occ.phase), lead = wayOn(W, Math.max(0, Math.min(W.total, P.d))); if (inView(lead.x, lead.y, 190)) drawOccasion(ctx, T, R, W, P, kind, occ.seed, inView); continue; }
      const C = giveWay(shuttleAt(lineOf(way), T, speed * 10, TRAVEL_HALT, hv(2))), x = C.x, y = C.y;      // up the road and down it, with a halt at each end
      if (!inView(x, y, 30) || !wildSeen(x, y) || inTownWalls(x, y)) continue;
      const lead = provAt(x, y, 8);
      const gk = gateEnter(ctx, x, y); if (gk < 0) continue;      // in at the gate, or coming out of it
      if (!gk) lead.lamp = 10;      // a lantern, for the road after dusk
      const face = C.face, d = C.dir, walk = T * 9 + j * 3, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0, roll = rollOf(C);
      const row = rowOf(ctx, d, face, C.along);
      const man = (ox, oy, tunic, hair, extra) => provMan(ctx, x + ox, y + oy, Object.assign({ face, t: T, walk: walk + ox, moving: C.moving, tunic, hair: hair || '#3a2a1c', hood: prov.rainy ? shade(tunic, 0.62) : null }, extra));
      const beast = (bx, by, c, big) => roadBeast(R, bx, by, c, big, d, face, gait);
      if (kind === 'cart') {
        const cx = x - d * 12; row.link(-12, cx + d * 5, y - 4, 0, x - d * 3, y - 4, '#6b4f2c'); row.part(-12, () => { R(cx - 6, y + 1, 13, 2, 'rgba(0,0,0,.25)'); R(cx - 5, y - 6, 10, 5, '#8a6a3a'); R(cx - 5, y - 7, 10, 1, '#a8834a'); R(cx - 4, y - 10, 8, 3, hv(3) > 0.5 ? '#d9c9a0' : '#b8703c'); cartWheel(R, cx - 4, y - 2, roll, d); cartWheel(R, cx + 1, y - 2, roll + 2, d); }, 14);
        row.part(0, () => beast(x, y, hv(4) > 0.5 ? '#8a6a4a' : '#6f5a48'), 10); row.part(8, () => man(d * 8, 1, hv(5) > 0.5 ? '#7a6a4a' : '#8a4a3a'), 20);
      } else if (kind === 'pilgrim') { man(0, 0, hv(3) > 0.5 ? '#e8e2d2' : '#9a9a8a', hv(4) > 0.5 ? '#c9c2b2' : '#3a2a1c'); R(x + d * 5, y - 18, 1, 18, '#6b4f2c'); if (hv(5) > 0.5) row.part(-8, () => man(-d * 8, 2, '#b8b0a0', '#8a8a8a'), 20); }
      else if (kind === 'soldiers') { for (let q = 0; q < 2 + Math.floor(hv(3) * 2); q++) { row.part(-q * 8, () => { man(-d * q * 8, (q % 2) * 2, '#a8261c', '#2a1c14'); R(x - d * q * 8 + d * 4, y + (q % 2) * 2 - 20, 1, 16, '#6b4f2c'); R(x - d * q * 8 + d * 4, y + (q % 2) * 2 - 22, 1, 2, '#c1c7cc'); R(x - d * q * 8 - d * 4, y + (q % 2) * 2 - 12, 3, 6, '#8a2a20'); R(x - d * q * 8 - d * 4 + 1, y + (q % 2) * 2 - 10, 1, 2, '#c9a21e'); }, 20); } }
      else if (kind === 'merchant') { row.part(-10, () => { beast(x - d * 10, y, '#9a8a72'); R(x - d * 10 - 3, y - 9, 7, 4, hv(3) > 0.5 ? '#b93a2e' : '#2f6db8'); R(x - d * 10 - 3, y - 9, 7, 1, '#f1ead8'); }, 10); row.part(0, () => man(0, 0, hv(4) > 0.5 ? '#7a2a8a' : '#3f7a5a'), 20); }
      else if (kind === 'rider') { beast(x, y, hv(3) > 0.5 ? '#5a3a26' : '#c9c2ae', true); R(x - 1, y - 12, 3, 6, hv(4) > 0.5 ? '#a8261c' : '#4a6a8a'); R(x - 1, y - 15, 3, 3, '#d9a57c'); R(x - 1, y - 16, 3, 1, '#3a2a1c'); R(x - d * 2, y - 11, 2, 3, '#7a2a20'); provBreath(ctx, x, y - 3, { face: face === 'up' || face === 'down' ? face : d > 0 ? 'right' : 'left', t: T, moving: C.moving, tunic: 'rider', hair: String(wi * 17 + j) }); }      // (a man on a horse breathes as one on foot does, from where his head is)
      else if (kind === 'litter') {            // somebody of account, carried: a couch under a canopy on four posts, on two poles, a bearer before and one behind
        const lc = ['#8a2a6a', '#a8261c', '#2f6db8', '#c9a21e'][Math.floor(hv(3) * 4)], lcL = shade(lc, 1.25), lcD = shade(lc, 0.78), wood = '#6b4f2c', woodL = '#8a6a3a', gilt = '#e3b04a', vert = face === 'up' || face === 'down';
        row.part(12, () => man(d * 12, 0, '#8a6a4a'), 20); row.part(-12, () => man(-d * 12, 0, '#8a6a4a'), 20);
        for (const o of [-12, 12]) for (const s of [-4, 4]) row.link(0, x + s, y - 9, o, x + d * o + s, y - 9, wood);      // the poles: one to each shoulder
        row.part(0, () => {
          if (!vert) {                             // from the side: open, with the curtain tied back at the rear post, and whoever it is lying along it on an elbow
            R(x - 6, y + 1, 13, 1, 'rgba(0,0,0,.2)');
            R(x - 7, y - 16, 1, 7, wood); R(x + 7, y - 16, 1, 7, wood);
            R(x - 8, y - 10, 17, 2, wood); R(x - 8, y - 10, 17, 1, woodL);
            R(x - 6, y - 11, 13, 1, lcL);                                                              // the cushions
            R(x - d * 3 - 3, y - 13, 7, 2, '#f1ead8'); R(x + d * 3 - 1, y - 15, 2, 2, '#d9a57c'); R(x + d * 3 - 1, y - 16, 2, 1, '#3a2a1c'); R(x + d * 2 - 1, y - 13, 2, 1, '#d9a57c');      // the one carried: gown, head, a hand
            R(x - d * 6 - 1, y - 16, 2, 6, lcD); R(x - d * 6 - 1, y - 13, 2, 1, gilt);                 // the curtain, tied
            R(x - 8, y - 18, 17, 2, lc); R(x - 8, y - 18, 17, 1, lcL); for (let q = -7; q <= 7; q += 2) R(x + q, y - 16, 1, 1, gilt);      // the canopy and its fringe
          } else {                                 // end on: narrow. Coming toward you it is open and its rider looks out; going away its curtain is down
            R(x - 4, y + 1, 9, 1, 'rgba(0,0,0,.2)');
            R(x - 5, y - 10, 11, 2, wood); R(x - 5, y - 10, 11, 1, woodL);
            if (face === 'down') { R(x - 4, y - 16, 9, 6, shade(lc, 0.45)); R(x - 2, y - 12, 5, 2, '#f1ead8'); R(x - 1, y - 15, 3, 3, '#d9a57c'); R(x - 1, y - 16, 3, 1, '#3a2a1c'); R(x - 1, y - 14, 1, 1, '#1c1310'); R(x + 1, y - 14, 1, 1, '#1c1310'); R(x - 4, y - 16, 1, 6, lcD); R(x + 4, y - 16, 1, 6, lcD); }
            else { R(x - 4, y - 16, 9, 6, lc); for (const q of [-2, 1, 3]) R(x + q, y - 16, 1, 6, lcD); R(x - 4, y - 11, 9, 1, gilt); }
            R(x - 5, y - 16, 1, 7, wood); R(x + 5, y - 16, 1, 7, wood);
            R(x - 6, y - 18, 13, 2, lc); R(x - 6, y - 18, 13, 1, lcL); for (let q = -5; q <= 5; q += 2) R(x + q, y - 16, 1, 1, gilt);
          }
        }, 18);
        if (hv(4) > 0.5) row.part(-22, () => man(-d * 22, 2, '#e8e2d2'), 20);      // and sometimes a servant walking behind
      }
      else if (kind === 'mules') { for (let q = 0, n2 = 2 + Math.floor(hv(3) * 2); q < n2; q++) { const mx = x - d * (10 + q * 11); row.part(-(10 + q * 11), () => { beast(mx, y + (q % 2), ['#9a8a72', '#6f5a48', '#b8a888'][q % 3]); R(mx - 3, y - 9 + (q % 2), 7, 4, ['#b93a2e', '#c9b25a', '#5a6a4a', '#8a6a3a'][Math.floor(hv(5 + q) * 4)]); R(mx - 3, y - 9 + (q % 2), 7, 1, '#3a2a1c'); }, 13); } row.part(0, () => man(0, 0, hv(4) > 0.5 ? '#6a5a3a' : '#7a4a3a'), 20); }      // a string of pack mules
      else if (kind === 'woodman') { man(0, 0, '#6a5a3a', hv(3) > 0.5 ? '#8a8a8a' : '#3a2a1c'); R(x - d * 4 - 1, y - 17, 4, 7, '#6b4f2c'); R(x - d * 4 - 2, y - 18, 6, 1, '#8a6a3a'); R(x - d * 4, y - 16, 1, 6, '#8a6a3a'); R(x - d * 4 - 1, y - 14, 4, 1, '#c8b890'); if (hv(4) > 0.5) { R(x + d * 5, y - 9, 1, 6, '#6b4f2c'); R(x + d * 5, y - 10, 2, 2, '#b8c0c8'); } }      // a man under a load of sticks
      else if (kind === 'oxwagon') { const wx = x - d * 20, load = hv(3); row.link(-20, wx + d * 8, y - 4, -6, x - d * 10, y - 4, '#5e4426'); row.part(-20, () => { R(wx - 9, y + 1, 19, 2, 'rgba(0,0,0,.25)'); R(wx - 8, y - 6, 16, 5, '#7a5a34'); R(wx - 8, y - 7, 16, 1, '#a8834a'); if (load > 0.6) { R(wx - 6, y - 12, 12, 5, '#d8d2c0'); R(wx - 6, y - 12, 12, 1, '#f0ece0'); R(wx + 4, y - 12, 2, 5, '#b8b0a0'); } else if (load > 0.3) for (let q = 0; q < 3; q++) { R(wx - 6 + q * 4, y - 11, 3, 4, '#8a5a34'); R(wx - 6 + q * 4, y - 10, 3, 1, '#3a2a1c'); } else { R(wx - 7, y - 11, 14, 4, '#d9c070'); R(wx - 5, y - 12, 10, 1, '#e6d088'); } for (const o of [-6, 3]) cartWheel(R, wx + o, y - 2, roll + (o > 0 ? 1 : 0), d); }, 16); row.part(-6, () => beast(x - d * 6, y, '#e8e2d2', true), 12); row.part(4, () => beast(x + d * 4, y + 1, hv(4) > 0.5 ? '#8a6a4a' : '#d8d0b8', true), 12); row.part(12, () => man(d * 12, 1, '#7a6a4a'), 20); }      // oxen, and a wagon of stone, wine or hay
      else if (kind === 'runner') { man(0, 0, hv(3) > 0.5 ? '#e8e2d2' : '#c9a21e', '#2a1c14'); R(x - d * 3, y - 10, 3, 3, '#6b4f2c'); R(x - d * 2, y - 13, 1, 3, '#6b4f2c'); }      // a runner with a satchel of letters
      else if (kind === 'family') { row.part(0, () => man(0, 0, ['#7a6a4a', '#5a6a8a', '#8a4a3a'][Math.floor(hv(3) * 3)]), 20); row.part(-8, () => { man(-d * 8, 1, ['#b8703c', '#8a2a6a', '#3f7a5a', '#c9b25a'][Math.floor(hv(4) * 4)], hv(5) > 0.5 ? '#6a4a2a' : '#2a1c14'); R(x - d * 8 - 2, y - 21, 5, 3, '#c9a763'); }, 23); const dg = x - d * 16; row.part(-16, () => { R(dg - 2, y + 3, 5, 1, 'rgba(0,0,0,.2)'); R(dg - 2, y, 4, 2, hv(6) > 0.5 ? '#8a6a4a' : '#e8e2d2'); R(d > 0 ? dg + 2 : dg - 3, y - 1, 2, 2, hv(6) > 0.5 ? '#8a6a4a' : '#e8e2d2'); R(dg - 2 + step, y + 2, 1, 1, '#2a1c14'); R(dg + 1, y + 2, 1, 1, '#2a1c14'); }, 6); }      // a man and a woman with a basket on her head, and their dog
      else { row.part(0, () => { man(0, 0, '#8a6a4a', '#6a4a2a'); R(x + d * 5, y - 14, 1, 14, '#6b4f2c'); }, 20); for (let q = 0; q < 3; q++) { const gx = x + d * (9 + q * 5), gy = y + (q % 2) * 3; row.part(9 + q * 5, () => { R(gx - 2, gy + 1, 5, 1, 'rgba(0,0,0,.2)'); R(gx - 2, gy - 3, 4, 2, q === 1 ? '#8a7a66' : '#e8e2d2'); R(d > 0 ? gx + 2 : gx - 3, gy - 4, 2, 2, q === 1 ? '#8a7a66' : '#e8e2d2'); R(gx - 2 + step, gy - 1, 1, 2, '#3a2a22'); R(gx + 1 - step, gy - 1, 1, 2, '#3a2a22'); }, 6); } }      // a herdsman driving goats to market
      row.draw();
      if (prov.dry && C.moving && !gk && wildTile(x, y) === T_ROAD) { const tail = kind === 'cart' ? 20 : kind === 'oxwagon' ? 30 : kind === 'mules' ? 34 : kind === 'rider' ? 5 : 0; if (tail) provDust(R, C.along, tail, T + j, kind === 'rider' ? 1.6 : 1); }
      gateLeave(ctx, gk);
    }
  });
}

// The miller's cart. It stands at the barns while the grain is thrown up, goes down the mill road under brown sacks,
// stands at the mill while they are ground, and comes back under white ones, the carter as white as his load.
const MILL_CART = { speed: 1.0, wait: 7 };
function millCartAt(T) {
  const way = prov.millWay; if (!way) return null;
  const len = way.length - 1, go = len / MILL_CART.speed, w = MILL_CART.wait, t = T % ((go + w) * 2);
  // 0: loading at the barns  1: to the mill with grain  2: at the mill  3: home with flour
  const leg = t < w ? 0 : t < w + go ? 1 : t < w * 2 + go ? 2 : 3;
  const idx = leg === 0 ? len : leg === 1 ? len - (t - w) * MILL_CART.speed : leg === 2 ? 0 : (t - w * 2 - go) * MILL_CART.speed;
  const i0 = Math.max(0, Math.min(len - 1, Math.floor(idx))), fr = Math.max(0, Math.min(1, idx - i0)), a = way[i0], b = way[i0 + 1];
  const dir = leg === 1 || leg === 2 ? -1 : 1, dx = (b[0] - a[0]) * dir, dy = (b[1] - a[1]) * dir;
  const L = lineOf(way), far = L.len[i0] + (L.len[i0 + 1] - L.len[i0]) * fr;
  return { x: Math.round(a[0] + (b[0] - a[0]) * fr), y: Math.round(a[1] + (b[1] - a[1]) * fr), leg, moving: leg === 1 || leg === 3, flour: leg === 3 || (leg === 2 && t - w - go > w / 2), run: dir < 0 ? 1e5 - far : far, along: off => wayOn(L, far + dir * off),
    since: leg === 1 ? L.total - far : leg === 3 ? far : 1e9, total: L.total,      // (how far it has come since it last stood, and how long its road is: for the track it leaves in snow, provRuts)
    full: leg === 0 ? t / w : leg === 2 ? Math.abs((t - w - go) / w - 0.5) * 2 : 1,
    face: Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'down' : 'up') };
}
function drawMillCart(ctx, T, R, inView) {
  const C = giveWay(millCartAt(T)); if (!C) return;
  const { x, y } = C;
  if (!inView(x, y, 30) || !wildSeen(x, y)) return;
  const d = C.face === 'left' ? -1 : 1, walk = T * 8, gait = gaitOf(C), roll = rollOf(C), jog = C.moving && (roll % 5 === 0) ? 1 : 0;      // (it jolts now and then, by the road)
  provAt(x, y, 8).lamp = C.moving ? 10 : 0;
  const cx = x - d * 12, cy = y - jog, row = rowOf(ctx, d, C.face, C.along);
  row.part(-12, () => {
  R(cx - 7, y + 1, 15, 2, 'rgba(0,0,0,.25)');
  R(cx - 6, cy - 6, 12, 5, '#8a6a3a'); R(cx - 6, cy - 7, 12, 1, '#a8834a'); R(cx - 6, cy - 2, 12, 1, '#6b4f2c');      // the bed, and its rails
  R(cx - 6, cy - 10, 1, 4, '#6b4f2c'); R(cx + 5, cy - 10, 1, 4, '#6b4f2c');
  const sack = C.flour ? ['#f2eee2', '#d8d2c0', '#b8b0a0'] : ['#c9a763', '#a8853f', '#8a6a34'], n = Math.max(0, Math.min(5, Math.round(C.full * 5)));
  const spots = [[-5, -10], [-1, -10], [3, -10], [-3, -13], [1, -13]];
  for (let q = 0; q < n; q++) { const [ox, oy] = spots[q]; R(cx + ox, cy + oy, 3, 3, sack[0]); R(cx + ox, cy + oy + 2, 3, 1, sack[1]); R(cx + ox + 1, cy + oy - 1, 1, 1, sack[2]); }      // sacks, tied at the neck
  cartWheel(R, cx - 5, y - 2, roll, d); cartWheel(R, cx + 2, y - 2, roll + 2, d);      // the wheels, going round
  if (C.flour && C.moving && Math.floor(T * 3) % 4 === 0) R(cx - d * 8, cy - 9 - Math.floor(T * 6) % 3, 1, 1, 'rgba(255,255,255,.7)');      // flour, shaken out of the weave
  }, 18);
  row.link(-12, cx + d * 6, cy - 5, 0, x - d * 3, y - 5, '#6b4f2c');                                                 // the shafts
  const mc = '#9a8a72', bx = x;                                                                                      // the mule
  row.part(0, () => {
  if (C.face === 'up' || C.face === 'down') { beastEnd(R, bx, y, mc, C.face === 'up', false, gait === 0 ? 1 : gait === 2 ? 2 : 0); return; }
  R(bx - 3, y + 1, 8, 1, 'rgba(0,0,0,.22)'); R(bx - 3, y - 5, 7, 3, mc); R(d > 0 ? bx + 3 : bx - 5, y - 7, 2, 4, mc); R(d > 0 ? bx + 4 : bx - 6, y - 7, 2, 2, mc);
  R(d > 0 ? bx + 3 : bx - 4, y - 9, 1, 2, '#6a5c4a'); beastLegs(R, d > 0 ? bx - 3 : bx + 3, d > 0 ? bx + 3 : bx - 3, y - 2, 3, '#5c5244', d, gait); R(d > 0 ? bx - 4 : bx + 4, y - 4, 1, 3, '#5c5244');
  beastBreath(R, d > 0 ? bx + 6 : bx - 7, y - 5, d, bx);      // (its breath, in the cold)
  }, 10);
  row.part(8, () => provMan(ctx, x + d * 8, y + 1, { face: C.face, t: T, walk, moving: C.moving, tunic: C.flour ? '#ece6d6' : '#b8a888', hair: C.flour ? '#d8d2c4' : '#3a2a1c', hood: prov.rainy ? '#8a7c62' : null }), 20);
  row.draw();
}

// ---------- vessels under way ----------
// A course for a vessel: from where she lies, a few legs over open water, each as far as the water runs clear; then
// the same way home. Worked out once for each. room: how many tiles of water she wants on every side.
function boatCourse(i, x0, y0, room, reach) {
  const C = prov.courses || (prov.courses = {}); if (i in C) return C[i];
  const L = wildLand(), wetT = (tx, ty) => tx >= 0 && ty >= 0 && tx < WILD.TW && ty < WILD.TH && L.t[ty * WILD.TW + tx] === T_WATER;
  const open = (x, y) => { const tx = Math.floor(x / 10), ty = Math.floor(y / 10); for (let dy = -room; dy <= room; dy++) for (let dx = -room; dx <= room; dx++) if (!wetT(tx + dx, ty + dy)) return false; return true; };
  const pts = [{ x: x0, y: y0 }]; let cur = pts[0], last = null;
  for (let k = 0; k < 5; k++) {
    let best = null;
    for (let q = 0; q < 10; q++) {               // of ten headings, the one that runs furthest before the shore
      const an = wildHash(i * 7 + k, q, 2801) * Math.PI * 2; if (last !== null && Math.cos(an - last) < -0.3) continue;      // she does not double straight back
      let far = 0; for (let r = 8; r <= reach; r += 8) { if (open(cur.x + Math.cos(an) * r, cur.y + Math.sin(an) * r)) far = r; else break; }
      if (far >= 40 && (!best || far > best.far)) best = { an, far };
    }
    if (!best) break;
    const go = best.far * (0.6 + wildHash(k, i, 2802) * 0.4); cur = { x: cur.x + Math.cos(best.an) * go, y: cur.y + Math.sin(best.an) * go }; pts.push(cur); last = best.an;
  }
  if (pts.length < 2) return (C[i] = null);
  const all = pts.concat(pts.slice(0, -1).reverse()), len = [0];
  for (let q = 1; q < all.length; q++) len.push(len[q - 1] + Math.hypot(all[q].x - all[q - 1].x, all[q].y - all[q - 1].y));
  return (C[i] = { pts: all, len, total: len[len.length - 1] });
}
// Where she is on it now, and which way she heads.
function boatAt(W, T, speed, phase) {
  const d = (T * speed + phase * W.total) % W.total, at = wayAt(W, d), on = wayAt(W, Math.min(W.total, d + 4)), dx = on.x - at.x;
  return { x: Math.round(at.x), y: Math.round(at.y), d: Math.abs(dx) < 0.3 ? 0 : dx > 0 ? 1 : -1,
    along: off => wayAt(W, (d + off + W.total) % W.total) };
}

// ---------- the trade of the country ----------
// The places do business with one another, and it can be seen on the roads between them: stone from the quarry to the
// lime kiln; fish from the huts to the salt pans, and salt fish from there to the town; the flock out from the fold
// to the hill in the morning and home at night; and the fishers' boats out with the day and in with the dusk. How a
// story ended shows here too: a quarry on strike sends no wagon, and a shore that has lost its whale sends one boat.
const kilnState = () => { const t = (wildMap().tales || {}).kiln; return !t ? 'burning' : t.done ? (t.end === 'out' ? 'out' : 'burning') : t.step >= 1 ? 'low' : 'burning'; };
function tradeWays() {
  if (prov.trade) return prov.trade;
  const L = wildLand(), wetAt = (x, y) => { const tx = Math.floor(x / 10), ty = Math.floor(y / 10); return tx >= 0 && ty >= 0 && tx < WILD.TW && ty < WILD.TH && L.t[ty * WILD.TW + tx] === T_WATER; };
  const line = (a, b) => {
    if (!a || !b) return null;
    const r = wildRoute(a.x, a.y, b.x, b.y); if (!r || !r.length) return null;
    const pts = [{ x: a.x, y: a.y }].concat(r), len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return len[len.length - 1] > 30 ? { pts, len, total: len[len.length - 1] } : null;
  };
const toTown = a => { const w = line(a, { x: WILD.TOWN.x + 30, y: WILD.TOWN.y }); if (!w) return null;      // to the town, and in under the arch of a gate
    let n = w.pts.findIndex(q => inTownWalls(q.x, q.y)); if (n < 0) n = w.pts.length; if (n < 1) return w;      // the road may run on through the town: it is left at the first gate it comes to
    const pts = w.pts.slice(0, n), e = pts[n - 1], g = townGates().slice().sort((g1, g2) => Math.hypot(g1.x - e.x, g1.y - e.y) - Math.hypot(g2.x - e.x, g2.y - e.y))[0], len = [0];
    pts.push({ x: g.x, y: g.y }); for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return { pts, len, total: len[len.length - 1] }; };
  const W = { stone: line(landmarkAt($t('province.provMarks.the_great_quarry')), landmarkAt($t('province.provMarks.the_lime_kiln'))), fish: line(landmarkAt($t('province.provMarks.the_fishers_huts')), landmarkAt($t('province.provMarks.the_salt_pans'))), salt: toTown(landmarkAt($t('province.provMarks.the_salt_pans'))) };
  // the flock: from the fold to the nearest shepherd's hut on the hill, or failing that to the first high ground it can reach
  const fold = landmarkAt($t('province.provMarks.the_shepherds_fold'));
  if (fold) {
    const huts = (prov.marks || []).filter(m => m.name === "A shepherd's hut").map(m => ({ x: m.x + 14, y: m.y + 18, d: Math.hypot(m.x - fold.x, m.y - fold.y) })).filter(h => h.d > 70 && h.d < 420).sort((a, b) => a.d - b.d);
    for (const h of huts.slice(0, 3)) { W.flock = line(fold, h); if (W.flock) break; }
    if (!W.flock) for (let q = 0; q < 12 && !W.flock; q++) { const an = -Math.PI / 2 + (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 0.5; W.flock = line(fold, { x: fold.x + Math.cos(an) * 110, y: fold.y + Math.sin(an) * 110 }); }
  }
  // the sea off the fishers' huts: whichever way the open water runs furthest
  const huts = landmarkAt($t('province.provMarks.the_fishers_huts'));
  if (huts) {
    let best = null;
    for (let q = 0; q < 24; q++) { const an = q / 24 * Math.PI * 2, dx = Math.cos(an), dy = Math.sin(an); let shore = -1, run = 0;
      for (let r = 10; r <= 260; r += 10) { const wt = wetAt(huts.x + dx * r, huts.y + dy * r); if (shore < 0) { if (wt) shore = r; else if (r > 70) break; } else if (wt) run++; else break; }
      if (shore >= 0 && (!best || run > best.run)) best = { dx, dy, shore, run }; }
    if (best && best.run >= 6) W.sea = { x: huts.x + best.dx * (best.shore + 8), y: huts.y + best.dy * (best.shore + 8), dx: best.dx, dy: best.dy, far: Math.min(150, best.run * 10 - 20) };
  }
  // charcoal to the town, and logs from the nearest woodcutter to the clamps; grapes down from the vineyard houses to the
  // press, and jars from the press to the town; and the road the watch walks, between the fort and its tower
  const door = m => [[14, 18], [6, 20], [22, 20], [14, 26], [14, 12]].map(([ox, oy]) => ({ x: m.x + ox, y: m.y + oy }));
  const from = (name, to, lo, hi, n) => { const out = []; if (!to) return out;
    const near = (prov.marks || []).filter(m => m.name === name).map(m => ({ m, d: Math.hypot(m.x - to.x, m.y - to.y) })).filter(o => o.d > lo && o.d < hi).sort((a, b) => a.d - b.d);
    for (const o of near) { let w = null; for (const q of door(o.m)) { w = line(q, to); if (w) break; } if (w) out.push(w); if (out.length >= n) break; }
    return out; };
  const burners = landmarkAt($t('province.provMarks.the_charcoal_burners')), press = landmarkAt($t('province.provMarks.the_wine_press'));
  W.coal = toTown(burners); W.logs = from($t('province.provLandSteps.DWELL.a_woodcutters_cabin'), burners, 50, 520, 1)[0] || null;
  W.pick = from($t('province.provLandSteps.DWELL.a_vineyard_house'), press, 40, 420, 2); W.jars = toTown(press);
  W.watch = line(landmarkAt($t('province.provMarks.the_fort')), landmarkAt($t('province.provMarks.the_watchtower')));
  const straight = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y); return d > 12 ? { pts: [a, b], len: [0, d], total: d } : null; };
  // the ferry: over the river from the landing, on a slant
  { const fy = landmarkAt($t('province.provMarks.the_ferry')); let best = null;
    if (fy) for (let q = 0; q < 24; q++) { const an = q / 24 * Math.PI * 2, dx = Math.cos(an), dy = Math.sin(an); let shore = -1, far = -1;
      for (let r = 4; r <= 220; r += 4) { const wt = wetAt(fy.x + dx * r, fy.y + dy * r); if (shore < 0) { if (wt) shore = r; else if (r > 60) break; } else if (!wt) { far = r; break; } }
      if (shore >= 0 && far >= shore + 16 && far - shore <= 110 && (!best || Math.abs(far - shore - 50) < Math.abs(best.w - 50))) best = { w: far - shore, a: { x: fy.x + dx * (shore + 3), y: fy.y + dy * (shore + 3) }, b: { x: fy.x + dx * (far - 4), y: fy.y + dy * (far - 4) } }; }      // a slanting crossing of fifty paces or so, for choice: the river is narrow here
    W.ferry = best ? straight(best.a, best.b) : null; }
  // the bees' road, as a bee goes: straight from the garden to the press; and the way a man would walk it
  { const bg = landmarkAt($t('province.provMarks.the_bee_garden')); if (bg && press && Math.hypot(bg.x - press.x, bg.y - press.y) < 900) { W.bees = straight({ x: bg.x, y: bg.y - 10 }, { x: press.x, y: press.y - 10 }); W.court = line(press, bg); } }
  // the hunters: from the lodge to the nearest deep wood it can reach
  { const lodge = landmarkAt($t('province.provMarks.the_hunters_lodge')), tileAt = (x, y) => L.t[clamp(Math.floor(y / 10), 0, WILD.TH - 1) * WILD.TW + clamp(Math.floor(x / 10), 0, WILD.TW - 1)];
    if (lodge) for (const r of [170, 130, 210, 100]) { for (let q = 0; q < 12 && !W.hunt; q++) { const an = q / 12 * Math.PI * 2, x = lodge.x + Math.cos(an) * r, y = lodge.y + Math.sin(an) * r; if (tileAt(x, y) === T_FOREST) W.hunt = line(lodge, { x: Math.floor(x / 10) * 10 + 5, y: Math.floor(y / 10) * 10 + 5 }); } if (W.hunt) break; } }
  // the marsh people's punts: by water from under the stilt huts to the peat cutters', if water joins them; else up and down their own mere
  { const stilts = landmarkAt($t('province.provMarks.the_huts_on_stilts')), TW = WILD.TW, TH = WILD.TH, wetT = i => L.t[i] === T_WATER;
    const nearWet = (x, y, rad) => { let b = -1, bd = 1e9; const tx0 = Math.floor(x / 10), ty0 = Math.floor(y / 10); for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const tx = tx0 + dx, ty = ty0 + dy; if (tx < 1 || ty < 1 || tx >= TW - 1 || ty >= TH - 1) continue; const i = ty * TW + tx, d = dx * dx + dy * dy; if (wetT(i) && d < bd) { bd = d; b = i; } } return b; };
    if (stilts) { const a = nearWet(stilts.x, stilts.y, 8);
      const peat = (prov.marks || []).filter(m => m.name === "A peat cutter's hut").map(m => ({ m, d: Math.hypot(m.x - stilts.x, m.y - stilts.y) })).filter(o => o.d < 700).sort((x, y) => x.d - y.d);
      if (a >= 0) { const prev = new Int32Array(TW * TH).fill(-2), q = [a]; prev[a] = -1;      // every water tile that can be reached from the huts, and how
        for (let h = 0; h < q.length; h++) { const c = q[h], cx = c % TW, cy = (c - cx) / TW; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 1 || ny < 1 || nx >= TW - 1 || ny >= TH - 1) continue; const n = ny * TW + nx; if (prev[n] === -2 && wetT(n)) { prev[n] = c; q.push(n); } } }
        for (const o of peat) { const b = nearWet(o.m.x + 12, o.m.y + 12, 7); if (b < 0 || prev[b] === -2 || b === a) continue;
          const pts = []; for (let c = b; c !== -1; c = prev[c]) pts.push({ x: (c % TW) * 10 + 5, y: Math.floor(c / TW) * 10 + 5 }); pts.reverse();
          const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
          if (len[len.length - 1] > 40) { W.punt = { pts, len, total: len[len.length - 1] }; break; } }
        if (!W.punt) { const far = q[q.length - 1]; if (q.length > 12) { const pts = []; for (let c = far; c !== -1; c = prev[c]) pts.push({ x: (c % TW) * 10 + 5, y: Math.floor(c / TW) * 10 + 5 }); pts.reverse(); const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + 10); W.punt = { pts, len, total: len[len.length - 1], idle: true }; } } } } }
  return (prov.trade = W);
}
// Where along a way, so far from its start.
function wayAt(W, d) {
  d = clamp(d, 0, W.total); let i = 1; while (i < W.len.length - 1 && W.len[i] < d) i++;
  const a = W.pts[i - 1], b = W.pts[i], seg = W.len[i] - W.len[i - 1] || 1, f = clamp((d - W.len[i - 1]) / seg, 0, 1);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}
// Something that goes up a way and down it for ever, standing a while at each end.
// leg: 0 standing at the near end, 1 going, 2 standing at the far end, 3 coming back.
const FACE_REACH = 9;
function shuttleAt(W, T, speed, wait, phase) {
  const go = W.total / speed, cyc = (go + wait) * 2, t = (T + (phase || 0) * cyc) % cyc;
  const leg = t < wait ? 0 : t < wait + go ? 1 : t < wait * 2 + go ? 2 : 3;
  const d = leg === 0 ? 0 : leg === 1 ? (t - wait) * speed : leg === 2 ? W.total : W.total - (t - wait * 2 - go) * speed, back = leg === 3 || leg === 0;
  // Which way it faces is taken over a stretch of the way, behind it and before, and it is taken to be going across the
  // map unless it is plainly going up or down it: so on a slant, or a road that runs in steps, it does not turn about
  // from one moment to the next. Going up or down, what it carries stays on the one side of it.
  const at = wayAt(W, d), sg = back ? -1 : 1, on = wayOn(W, d + sg * FACE_REACH), was = wayOn(W, d - sg * FACE_REACH), dx = on.x - was.x, dy = on.y - was.y;
  const face = Math.abs(dy) > Math.abs(dx) * 1.25 ? (dy >= 0 ? 'down' : 'up') : (dx >= 0 ? 'right' : 'left');
  return { x: Math.round(at.x), y: Math.round(at.y), d, run: back ? W.total * 2 - d : d, leg, moving: leg === 1 || leg === 3, face, dir: Math.abs(dx) > Math.abs(dy) * 0.2 ? (dx >= 0 ? 1 : -1) : 1,
    along: off => wayOn(W, d + (back ? -off : off)) };
}
// The trade of the province, each on its own way (tradeWays): how fast it goes, how long it stands at each end, and
// where in its round it begins. tradeAt: where the hour has one of them. (Asked by whoever draws them, drawTrade,
// and by whoever draws what they leave in snow, provRuts: so the track is always under the cart.)
const TRADE_RUN = { stone: [6, 12, 0.3], fish: [9, 12, 0.1], salt: [11, 16, 0.55], coal: [11, 14, 0.8], logs: [7, 10, 0.45], jars: [9, 18, 0.65], watch: [10, 22, 0.05] };
function tradeAt(k, T) { const r = TRADE_RUN[k]; return shuttleAt(tradeWays()[k], T, r[0], k === 'fish' && taleEnd('whale') === 'carted' ? 60 : r[1], r[2]); }      // (fewer loads of fish when half the boats are drawn up)
// The year, such as it is out here: a hundred and twenty days, and the vintage in the third quarter of them.
const VINTAGE = { year: 120, from: 60, to: 90 };
const isVintage = () => { const d = ((G.day % VINTAGE.year) + VINTAGE.year) % VINTAGE.year; return d >= VINTAGE.from && d < VINTAGE.to; };
// The watch on the tower is relieved every third day: the relief goes out in the morning, and the old watch comes in after noon.
const WATCH_EVERY = 3;
const watchRelief = () => G.day % WATCH_EVERY === 0;
const FLOCK_PACE = 24;      // a flock goes at the pace of an outlaw band walking its round (see the packs in provStep)
// How far out the day has taken them: 0 at home at dawn and dusk, 1 through the middle of the day.
const dayOut = () => { const u = dayPart(); return u < 0.1 ? 0 : u < 0.36 ? (u - 0.1) / 0.26 : u < 0.66 ? 1 : u < 0.92 ? 1 - (u - 0.66) / 0.26 : 0; };
function drawTrade(ctx, T, R, inView) {
  const W = tradeWays();
  const shown = (x, y) => inView(x, y, 36) && wildSeen(x, y) && !inTownWalls(x, y), rowC = C => { tface = C.face; return rowOf(ctx, C.dir, C.face, C.along); };
  let tface = 'right';      // which way whoever is being drawn is going: a beast going up or down the map is drawn end on
  const man = (x, y, face, moving, tunic, hair, long) => provMan(ctx, x, y, { face, t: T, walk: T * 8 + x, moving, tunic, hair: hair || '#3a2a1c', long: !!long, hood: prov.rainy ? shade(tunic, 0.62) : null });
  const beast = (bx, by, c, d, big, gait) => { if (tface === 'up' || tface === 'down') return beastEnd(R, bx, by, c, tface === 'up', big, gait === 0 ? 1 : gait === 2 ? 2 : 0); const w = big ? 10 : 7, h = big ? 5 : 3; R(bx - (w >> 1), by + 1, w + 1, 1, 'rgba(0,0,0,.22)'); R(bx - (w >> 1), by - h - 2, w, h, c); R(d > 0 ? bx + (w >> 1) : bx - (w >> 1) - 3, by - h - 4, 3, 4, c);
    beastLegs(R, d > 0 ? bx - (w >> 1) : bx + (w >> 1) - 1, d > 0 ? bx + (w >> 1) - 1 : bx - (w >> 1), by - 2, 3, shade(c, 0.6), d, gait, big ? shade(c, 0.42) : null); R(d > 0 ? bx - (w >> 1) - 1 : bx + (w >> 1), by - h, 1, 3, shade(c, 0.6));
    if (big) { R(d > 0 ? bx + (w >> 1) + 2 : bx - (w >> 1) - 4, by - h - 6, 2, 1, '#f1ead8'); R(d > 0 ? bx + (w >> 1) : bx - (w >> 1) - 2, by - h - 6, 2, 1, '#f1ead8'); }
    beastBreath(R, d > 0 ? bx + (w >> 1) + 3 : bx - (w >> 1) - 4, by - h - 2, d, bx); };      // (and its breath, in the cold)
  // ---- the stone wagon, quarry to kiln
  if (W.stone) {
    const struck = kilnState() !== 'burning', C = struck ? Object.assign(shuttleAt(W.stone, 0, 6, 1e9, 0), { moving: false, leg: 0 }) : giveWay(tradeAt('stone', T));
    if (shown(C.x, C.y)) { provAt(C.x, C.y, 8).lamp = C.moving ? 10 : 0; const d = C.dir, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0, wx = C.x - d * 17, loaded = C.leg === 1 || C.leg === 2;
      const row = rowC(C); row.part(-17, () => { R(wx - 9, C.y + 1, 19, 2, 'rgba(0,0,0,.25)'); R(wx - 8, C.y - 6, 17, 5, '#7a5a34'); R(wx - 8, C.y - 7, 17, 1, '#a8834a'); R(wx - 8, C.y - 2, 17, 1, '#5e4426');
      if (loaded) { R(wx - 6, C.y - 12, 6, 5, '#d6ccb8'); R(wx - 6, C.y - 12, 6, 1, '#f0e8d6'); R(wx + 1, C.y - 11, 6, 4, '#c9c0aa'); R(wx + 1, C.y - 11, 6, 1, '#e4dcc8'); R(wx - 3, C.y - 16, 6, 4, '#d6ccb8'); R(wx - 3, C.y - 16, 6, 1, '#f0e8d6'); }
      for (const ox of [-6, 3]) { R(wx + ox, C.y - 3, 5, 5, '#3a2a1c'); R(wx + ox + 1, C.y - 2, 3, 3, '#8a6a3a'); R(wx + ox + 2, C.y - 1, 1, 1, '#3a2a1c'); const q = (((d > 0 ? 1 : -1) * (rollOf(C) + (ox > 0 ? 1 : 0))) % 4 + 4) % 4, sp = [[2, 1], [3, 2], [2, 3], [1, 2]][q]; R(wx + ox + sp[0], C.y - 3 + sp[1], 1, 1, '#b89a5e'); } }, 20);      // (its wheels: bigger than a cart's, with the same pale spoke going round as they roll)
      row.link(-17, wx + d * 9, C.y - 5, 0, C.x - d * 4, C.y - 5, '#5e4426');
      row.part(0, () => beast(C.x, C.y, '#8a6444', d, true, gait), 12);
      row.part(10, () => { if (!struck) man(C.x + d * 10, C.y + 1, C.face, C.moving, '#8a7a5a'); else { R(C.x + d * 9, C.y - 3, 4, 3, '#8a7a5a'); R(C.x + d * 9, C.y - 6, 3, 3, '#d9a57c'); } }, 20); row.draw();      // on strike, the carter sits by his ox
      }
  }
  // ---- fish in a handcart, huts to salt pans; fewer loads when half the boats are drawn up
  if (W.fish) {
    const C = giveWay(tradeAt('fish', T));
    if (shown(C.x, C.y)) { provAt(C.x, C.y, 8); const d = C.dir, loaded = C.leg === 1 || C.leg === 2, cx = C.x + d * 7;
      const row = rowC(C); row.part(7, () => { R(cx - 5, C.y + 1, 11, 2, 'rgba(0,0,0,.22)'); R(cx - 4, C.y - 6, 9, 4, '#8a6a3a'); R(cx - 4, C.y - 7, 9, 1, '#a8834a'); cartWheel(R, cx - 1, C.y - 3, rollOf(C), d); R(cx - d * 5, C.y - 6, -d * 4, 1, '#6b4f2c');
      if (loaded) { R(cx - 3, C.y - 9, 7, 3, '#b8c6d0'); R(cx - 2, C.y - 9, 2, 1, '#e6f0f6'); R(cx + 1, C.y - 8, 2, 1, '#8fa2b0'); if (Math.sin(T * 3) > 0.8) R(cx + 2, C.y - 10, 1, 1, '#ffffff'); } }, 14);
      row.part(-3, () => man(C.x - d * 3, C.y + 1, C.face, C.moving, '#4a6a8a'), 20); row.draw();
      }
  }
  // ---- salt fish on a mule, salt pans to the town gate
  if (W.salt) {
    const C = giveWay(tradeAt('salt', T));
    if (shown(C.x, C.y)) { const lead = provAt(C.x, C.y, 8); const gk = gateEnter(ctx, C.x, C.y); if (gk >= 0) { lead.lamp = !gk && C.moving ? 10 : 0; const d = C.dir, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0, loaded = C.leg === 1 || C.leg === 2, mx = C.x - d * 9;
      const row = rowC(C); row.part(-9, () => { beast(mx, C.y, '#9a8a72', d, false, gait);
      if (loaded) { R(mx - 3, C.y - 9, 7, 4, '#e8e2d2'); R(mx - 3, C.y - 9, 7, 1, '#fbf6ea'); R(mx - 3, C.y - 6, 7, 1, '#b8b0a0'); R(mx, C.y - 9, 1, 4, '#6b4f2c'); } else { R(mx - 2, C.y - 7, 5, 1, '#6b4f2c'); } }, 13);
      row.part(0, () => man(C.x, C.y, C.face, C.moving, '#b8b0a0', '#5a4326'), 20); row.draw();
      gateLeave(ctx, gk); } }
  }
  // ---- the flock, out to the hill with the morning and home with the evening, the dog behind
  if (W.flock) {
    // Where the day would have them, and where they have got to: they go at a walk (the pace of a band on the road, FLOCK_PACE),
    // however fast the day itself is going by.
    const want = dayOut() * W.flock.total, st = prov.flock || (prov.flock = { d: want, t: T, sgn: 1 }), fdt = clamp(T - st.t, 0, 0.25), gap = want - st.d;
    st.t = T; if (Math.abs(gap) > 0.5) { st.sgn = gap > 0 ? 1 : -1; st.d += clamp(gap, -FLOCK_PACE * fdt, FLOCK_PACE * fdt); }
    const d0 = st.d, sgn = st.sgn, moving = Math.abs(gap) > 0.5, grazing = d0 > W.flock.total - 3;
    if (d0 > 2) {
      const lead = wayAt(W.flock, d0), white = taleEnd('whitewolf') === 'dog';
      if (shown(lead.x, lead.y)) {
        const ahead = wayAt(W.flock, d0 + sgn * 6), dir = (ahead.x - lead.x) * 1 >= 0 ? 1 : -1, face = dir > 0 ? 'right' : 'left';
        for (let i = 0; i < 8; i++) {               // the sheep: strung out behind on the way, spread about when they are let graze
          const h1 = wildHash(i, 3, 2710), h2 = wildHash(3, i, 2711);
          let sx, sy;
          if (!grazing) { const at = wayAt(W.flock, d0 - sgn * (9 + i * 5)); sx = at.x + (h1 - 0.5) * 10; sy = at.y + (h2 - 0.5) * 8 + 2; }
          else { sx = lead.x + (h1 - 0.5) * 46 + Math.sin(T * 0.11 + i * 2) * 4; sy = lead.y + (h2 - 0.5) * 26 + 4; }
          { const shy = herdShy('sheep', sx, sy); if (shy) { sx += shy.x; sy += shy.y; } }
          sx = Math.round(sx); sy = Math.round(sy); provAt(sx, sy, 5);
          const bob = moving && Math.sin(T * 7 + i) > 0 ? 1 : 0, graze = !moving && Math.sin(T * 0.8 + i * 1.7) > 0.2 ? 1 : 0, sd = !grazing ? dir : (h1 > 0.5 ? 1 : -1);
          R(sx - 2, sy + 1, 6, 1, 'rgba(0,0,0,.2)'); R(sx - 2, sy - 3 - bob, 5, 3, i === 5 ? '#8a7a66' : '#f1ead8'); R(sx - 1, sy - 4 - bob, 3, 1, i === 5 ? '#9a8a76' : '#fbf6ea');
          R(sd > 0 ? sx + 3 : sx - 4, sy - 3 - bob + graze, 2, 2, '#3a322c'); R(sx - 1, sy, 1, 1, '#3a322c'); R(sx + 1, sy, 1, 1, '#3a322c');
        }
        const sh = !grazing ? wayAt(W.flock, d0 + sgn * 9) : { x: lead.x + 26, y: lead.y - 6 };      // the shepherd goes in front, and stands off on his crook while they graze
        provAt(Math.round(sh.x), Math.round(sh.y), 6); man(Math.round(sh.x), Math.round(sh.y), face, moving, '#8a6a4a', '#8a8a8a'); R(Math.round(sh.x) + dir * 4, Math.round(sh.y) - 15, 1, 15, '#6b4f2c'); R(Math.round(sh.x) + dir * 4, Math.round(sh.y) - 16, 2, 1, '#6b4f2c');
        { const at = !grazing ? wayAt(W.flock, d0 - sgn * 54) : { x: lead.x - 28, y: lead.y + 8 }, wv = moving ? Math.sin(T * 2.2) * 8 : 0, gx = Math.round(at.x + wv * 0.4), gy = Math.round(at.y + wv), c = white ? '#f1ead8' : '#8a6a4a', run = moving && Math.sin(T * 9) > 0 ? 1 : 0, wag = Math.sin(T * 8) > 0 ? 1 : 0;      // the dog behind, working from side to side
          provAt(gx, gy, 5); R(gx - 3, gy + 1, 7, 1, 'rgba(0,0,0,.2)'); R(gx - 3, gy - 3, 6 + (white ? 1 : 0), white ? 3 : 2, c); R(dir > 0 ? gx + 3 : gx - 5, gy - 5, 2, 3, c); R(dir > 0 ? gx - 4 : gx + 3, gy - 4 - wag, 1, 2, c);
          R(gx - 2 + run, gy - 1, 1, 2, shade(c, 0.7)); R(gx + 2 - run, gy - 1, 1, 2, shade(c, 0.7)); if (!moving) R(dir > 0 ? gx + 4 : gx - 5, gy - 4, 1, 1, '#1c1310'); }
      }
    }
  }
  // ---- charcoal for the town's hearths and forges, on a mule
  if (W.coal) {
    const C = giveWay(tradeAt('coal', T));
    if (shown(C.x, C.y)) { const lead = provAt(C.x, C.y, 8); const gk = gateEnter(ctx, C.x, C.y); if (gk >= 0) { lead.lamp = !gk && C.moving ? 10 : 0; const d = C.dir, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0, loaded = C.leg === 1 || C.leg === 2, mx = C.x - d * 9;
      const row = rowC(C); row.part(-9, () => { beast(mx, C.y, '#6f5a48', d, false, gait);
      if (loaded) { R(mx - 4, C.y - 10, 4, 6, '#2a2420'); R(mx + 1, C.y - 10, 4, 6, '#2a2420'); R(mx - 4, C.y - 10, 4, 1, '#4a4038'); R(mx + 1, C.y - 10, 4, 1, '#4a4038'); R(mx - 3, C.y - 11, 2, 1, '#8a6a3a'); R(mx + 2, C.y - 11, 2, 1, '#8a6a3a'); } else R(mx - 2, C.y - 7, 5, 1, '#6b4f2c'); }, 13);
      row.part(0, () => man(C.x, C.y, C.face, C.moving, '#4a4038', '#2a1c14'), 20); row.draw();
      gateLeave(ctx, gk); } }
  }
  // ---- a log dragged in from the woodcutter's, to be stacked and burned
  if (W.logs) {
    const C = giveWay(tradeAt('logs', T));
    if (shown(C.x, C.y)) { provAt(C.x, C.y, 8); const d = C.dir, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0, loaded = C.leg === 1, mx = C.x - d * 9;
      const row = rowC(C); if (loaded) row.link(-9, mx - d * 4, C.y - 1, -24, mx - d * 10, C.y - 1, '#6b4f2c'); row.part(-24, () => { if (loaded) { const lx = mx - d * 15; R(lx - 6, C.y - 2, 12, 3, '#7a5a34'); R(lx - 6, C.y - 2, 12, 1, '#94703f'); R(d > 0 ? lx - 6 : lx + 5, C.y - 2, 1, 3, '#d8c090'); R(lx - 6, C.y + 1, 13, 1, 'rgba(0,0,0,.2)'); if (C.moving && Math.sin(T * 9) > 0.4) R(lx - d * 8, C.y, 1, 1, '#c8b078'); } }, 8);
      row.part(-9, () => beast(mx, C.y, '#8a6a4a', d, false, gait), 10);
      row.part(0, () => { man(C.x, C.y, C.face, C.moving, '#6a5a3a', '#6a4a2a'); R(C.x - d * 4, C.y - 14, 1, 8, '#6b4f2c'); R(C.x - d * 4 - (d > 0 ? 2 : 0), C.y - 15, 3, 2, '#b8c0c8'); }, 20); row.draw();      // his axe over his shoulder
      }
  }
  // ---- the vintage: pickers down from the vineyard houses with their baskets, for the month it lasts
  if (isVintage()) (W.pick || []).forEach((way, wi) => { for (let k = 0; k < 2; k++) {
    const C = giveWay(shuttleAt(way, T, 9, 6, 0.2 + wi * 0.31 + k * 0.5));
    if (!shown(C.x, C.y)) continue;
    const d = C.dir, full = C.leg === 1 || C.leg === 2;
    provAt(C.x, C.y, 8);
    man(C.x, C.y, C.face, C.moving, k ? '#8a4a6a' : '#7a7a4a', k ? '#3a2a1c' : '#6a4a2a');
    R(C.x - d * 4 - 2, C.y - 15, 5, 4, '#b89a5a'); R(C.x - d * 4 - 2, C.y - 15, 5, 1, '#d0b46e'); if (full) { R(C.x - d * 4 - 2, C.y - 17, 5, 2, '#6a2a6a'); R(C.x - d * 4 - 1, C.y - 18, 2, 1, '#8a4a8a'); R(C.x - d * 4 + 1, C.y - 17, 1, 1, '#4a8a3a'); }      // the basket on the shoulder, heaped going down and empty coming back
  } });
  // ---- wine for the town, in jars bedded in straw
  if (W.jars) {
    const C = giveWay(tradeAt('jars', T));
    if (shown(C.x, C.y)) { const lead = provAt(C.x, C.y, 8); const gk = gateEnter(ctx, C.x, C.y); if (gk >= 0) { lead.lamp = !gk && C.moving ? 10 : 0; const d = C.dir, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0, loaded = C.leg === 1 || C.leg === 2, cx = C.x - d * 14;
      const row = rowC(C); row.part(-14, () => { R(cx - 7, C.y + 1, 15, 2, 'rgba(0,0,0,.25)'); R(cx - 6, C.y - 6, 12, 5, '#8a6a3a'); R(cx - 6, C.y - 7, 12, 1, '#a8834a'); R(cx - 6, C.y - 2, 12, 1, '#6b4f2c');
      if (loaded) { R(cx - 5, C.y - 8, 10, 2, '#d9c070'); for (let q = 0; q < 3; q++) { const jx = cx - 5 + q * 4; R(jx, C.y - 12, 3, 5, '#b8703c'); R(jx + 1, C.y - 14, 1, 2, '#b8703c'); R(jx, C.y - 12, 1, 5, '#d08a54'); R(jx + 1, C.y - 15, 1, 1, '#6b4f2c'); } }
      for (const ox of [-5, 2]) cartWheel(R, cx + ox, C.y - 2, rollOf(C) + (ox > 0 ? 2 : 0), d); }, 18);
      row.link(-14, cx + d * 6, C.y - 5, 0, C.x - d * 3, C.y - 5, '#6b4f2c'); row.part(0, () => beast(C.x, C.y, '#9a8a72', d, false, gait), 10);
      row.part(8, () => man(C.x + d * 8, C.y + 1, C.face, C.moving, '#7a4a6a'), 20); row.draw();
      gateLeave(ctx, gk); } }
  }
  // ---- the watch: a supply mule to the tower, and every third day the relief out in the morning and the old watch home after noon
  if (W.watch) {
    { const C = giveWay(tradeAt('watch', T));
      if (shown(C.x, C.y)) { provAt(C.x, C.y, 8); const d = C.dir, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0, loaded = C.leg === 1 || C.leg === 2, mx = C.x - d * 9;
        const row = rowC(C); row.part(-9, () => { beast(mx, C.y, '#8a6a4a', d, false, gait);
        if (loaded) { R(mx - 4, C.y - 9, 4, 4, '#b8703c'); R(mx + 1, C.y - 9, 4, 4, '#c9a763'); R(mx - 4, C.y - 9, 9, 1, '#3a2a1c'); } else R(mx - 2, C.y - 7, 5, 1, '#a8261c'); }, 13);
        row.part(0, () => man(C.x, C.y, C.face, C.moving, '#8a3a2a', '#2a1c14'), 20); row.draw();
        } }
    if (watchRelief()) {
      const u = dayPart(), e = taleEnd('watch'), n = e === 'gone' || e === 'oath' ? 1 : 2;      // one man short, if Rufio never came back to it
      // Where the hour would have them on the road, and where they have got to: they march at a walk (FLOCK_PACE, the pace of
      // a band on its round) however fast the day goes by, and are seen only while they are on the way.
      const total = W.watch.total, want = u < 0.08 ? 0 : u < 0.46 ? (u - 0.08) / 0.38 * total : u < 0.54 ? total : u < 0.92 ? (1 - (u - 0.54) / 0.38) * total : 0;
      const st = prov.relief && prov.relief.day === G.day ? prov.relief : (prov.relief = { day: G.day, d: want, t: T, sgn: 1 }), wdt = clamp(T - st.t, 0, 0.25), gap = want - st.d;
      st.t = T; if (Math.abs(gap) > 0.5) { st.sgn = gap > 0 ? 1 : -1; st.d += clamp(gap, -FLOCK_PACE * wdt, FLOCK_PACE * wdt); }
      const f = st.d > 3 && st.d < total - 3 ? st.d / total : -1;
      if (f >= 0) { const sgn = st.sgn, onRoad = Math.abs(gap) > 0.5;
        for (let k = 0; k < n; k++) {
          const d0 = clamp(f * W.watch.total - sgn * k * 9, 0, W.watch.total), at = wayAt(W.watch, d0), on = wayAt(W.watch, d0 + sgn * 5), dx = on.x - at.x, dy = on.y - at.y, x = Math.round(at.x), y = Math.round(at.y) + (k % 2);
          if (!shown(x, y)) continue;
          const face = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'down' : 'up'), d = dx >= 0 ? 1 : -1;
          provAt(x, y, 8); man(x, y, face, onRoad, '#a8261c', '#2a1c14');
          R(x + d * 4, y - 21, 1, 17, '#6b4f2c'); R(x + d * 4, y - 23, 1, 2, '#c1c7cc'); R(x - d * 4 - 1, y - 13, 3, 7, '#8a2a20'); R(x - d * 4, y - 11, 1, 2, '#c9a21e'); R(x - 1, y - 20, 3, 1, '#c1c7cc');      // spear, shield and helmet
        } }
    }
  }
  // ---- the ferry: over and back all day; and tied up when the bell story says it is
  if (W.ferry) {
    const e = taleEnd('ferry'), u = dayPart(), runs = e === 'silent' ? true : e === 'noon' ? u >= 0.45 : u < 0.8;      // any hour, once the bell is cut down; from noon, where it rings at noon; and by day only, otherwise
    const go = W.ferry.total / 7, cyc = (go + 9) * 2, trip = Math.floor(T / cyc), C = runs ? shuttleAt(W.ferry, T, 7, 9, 0) : Object.assign(shuttleAt(W.ferry, 0, 7, 1e9, 0), { moving: false, leg: 0 });
    if (inView(C.x, C.y, 30) && wildSeen(C.x, C.y)) {
      const bob = Math.sin(T * 1.5) > 0 ? 1 : 0, x = C.x, y = C.y + bob, d = C.dir, fares = runs && (C.leg === 1 || C.leg === 3) ? 1 + Math.floor(wildHash(trip, C.leg, 2901) * 2.2) : 0, dip = C.moving && Math.sin(T * 1.6) > 0 ? 1 : 0;
      provAt(x, y, 10, 'flat').afloat = true;
      if (C.moving) provWake(ctx, T, C.along, 8);
      R(x - 8, y + 2, 17, 1, 'rgba(20,40,60,.3)'); R(x - 8, y - 1, 16, 3, '#6b4f2c'); R(x - 8, y - 1, 16, 1, '#8a6a3a'); R(x - 9, y - 2, 1, 2, '#5e4426'); R(x + 8, y - 2, 1, 2, '#5e4426'); R(x - 7, y - 4, 1, 3, '#5e4426'); R(x + 6, y - 4, 1, 3, '#5e4426'); R(x - 7, y - 4, 14, 1, '#7a5a34');
      R(x - d * 5 - 1, y - 8, 2, 3, '#d9a57c'); R(x - d * 5 - 1, y - 5, 2, 4, '#5a6a8a'); R(x - d * 7 - (d > 0 ? 0 : 0), y - 11 + dip, 1, 13, '#8a7a5c');      // the ferryman at his pole
      for (let q = 0; q < fares; q++) { const px = x + d * (1 + q * 4); R(px, y - 7, 2, 2, '#d9a57c'); R(px, y - 5, 2, 4, ['#8a4a3a', '#7a7a3a', '#e8e2d2'][(trip + q) % 3]); }
      if (!runs) { R(x - d * 9, y - 1, -d * 5, 1, '#c9b890'); R(x - d * 14, y - 4, 1, 5, '#5e4426'); }      // made fast to its post
    }
  }
  // ---- bees, between the garden and the press all the daylight hours
  if (W.bees && dayPart() > 0.06 && dayPart() < 0.9) {
    provAt(0, 1e6, 0, 'flat');      // in the air, over whatever is on the ground
    for (let q = 0; q < 14; q++) { const sp = 26 + (q % 4) * 5, back = q % 2, f = ((T * sp + q * 97) % W.bees.total) / W.bees.total, at = wayAt(W.bees, (back ? 1 - f : f) * W.bees.total);
      const x = Math.round(at.x + Math.sin(T * 5 + q * 1.9) * 3 + (q % 3 - 1) * 5), y = Math.round(at.y + Math.cos(T * 6.3 + q * 2.3) * 3 + ((q >> 1) % 3 - 1) * 4);
      if (!inView(x, y, 6) || !wildSeen(x, y)) continue;
      R(x, y, 1, 1, q % 3 ? '#2a1c14' : '#e8c040'); if (Math.sin(T * 30 + q) > 0) R(x, y - 1, 1, 1, 'rgba(255,255,255,.5)'); }
  }
  // ---- and, where it ended in a supper, the vintner himself going over in the evening with a jar
  if (W.court && taleEnd('vintner') === 'supper') { const u = dayPart(), f = (u - 0.62) / 0.3;
    if (f > 0 && f < 1) { const d0 = f * W.court.total, at = wayAt(W.court, d0), on = wayAt(W.court, d0 + 5), dx = on.x - at.x, dy = on.y - at.y, x = Math.round(at.x), y = Math.round(at.y);
      if (shown(x, y)) { const face = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'down' : 'up'), d = dx >= 0 ? 1 : -1; provAt(x, y, 8); man(x, y, face, true, '#f4f0e4', '#5a4326'); R(x + d * 4, y - 9, 2, 4, '#8a4a3a'); R(x + d * 4, y - 10, 2, 1, '#b8703c'); } } }
  // ---- the hunters: out with spears and dogs, home with a deer on a pole
  if (W.hunt) {
    const C = giveWay(shuttleAt(W.hunt, T, 12, 22, 0.35));
    if (shown(C.x, C.y) && C.leg !== 2) {      // in the wood, they are not to be seen
      const d = C.dir, home = C.leg === 3, gait = gaitOf(C), step = gait >= 0 && (gait & 1) ? 1 : 0;
      const dog = (gx, gy, c) => { R(gx - 3, gy + 1, 6, 1, 'rgba(0,0,0,.2)'); R(gx - 2, gy - 3, 5, 2, c); R(d > 0 ? gx + 3 : gx - 4, gy - 4, 2, 2, c); R(d > 0 ? gx - 3 : gx + 3, gy - 4, 1, 2, c); R(gx - 2 + step, gy - 1, 1, 2, shade(c, 0.7)); R(gx + 2 - step, gy - 1, 1, 2, shade(c, 0.7)); };
      const a = { x: C.x, y: C.y }, b = { x: C.x - d * 12, y: C.y + 1 };
      provAt(C.x, C.y, 8);
      const row = rowC(C);
      if (home) row.link(-12, b.x, C.y - 13, 0, a.x, C.y - 13, '#6b4f2c').part(-6, () => { const mx = Math.round((a.x + b.x) / 2); R(mx - 4, C.y - 12, 8, 4, '#a8703c'); R(mx - 4, C.y - 9, 8, 1, '#8a5a2c'); R(mx - 3, C.y - 14, 1, 2, '#a8703c'); R(mx + 2, C.y - 14, 1, 2, '#a8703c'); R(d > 0 ? mx - 6 : mx + 4, C.y - 11, 2, 3, '#a8703c'); R(d > 0 ? mx - 7 : mx + 5, C.y - 13, 1, 2, '#d8c8a0'); }, 8);      // the deer, slung by its feet
      row.part(-12, () => { man(b.x, b.y, C.face, C.moving, '#5a6a3a', '#6a4a2a'); if (!home) { R(b.x - d * 3, b.y - 16, 1, 9, '#6b4f2c'); R(b.x - d * 4, b.y - 15, 1, 7, '#c9b890'); } }, 20);      // a bow
      row.part(0, () => { man(a.x, a.y, C.face, C.moving, '#6a5a3a', '#2a1c14'); if (!home) { R(a.x + d * 4, a.y - 20, 1, 16, '#6b4f2c'); R(a.x + d * 4, a.y - 22, 1, 2, '#c1c7cc'); } }, 20);      // a boar-spear
      const o1 = home ? -26 : 14, o2 = home ? -32 : 20; row.part(o1, () => dog(C.x + d * o1, C.y + 3, '#8a6a4a'), 6); row.part(o2, () => dog(C.x + d * o2, C.y - 2, '#3a2e24'), 6); row.draw();
    }
  }
  // ---- the marsh people's punts, poled between the huts and the peat
  if (W.punt) for (let k = 0; k < 2; k++) {
    const C = shuttleAt(W.punt, T, 6, 12, k * 0.5);
    if (!inView(C.x, C.y, 24) || !wildSeen(C.x, C.y)) continue;
    const x = C.x, y = C.y + (Math.sin(T * 1.4 + k) > 0 ? 1 : 0), d = C.dir, dip = C.moving && Math.sin(T * 1.2 + k) > 0 ? 1 : 0, laden = !W.punt.idle && (C.leg === 3 || C.leg === 0);
    provAt(x, y, 8, 'flat'); R(x - 5, y + 1, 11, 1, 'rgba(20,40,60,.3)'); R(x - 5, y - 1, 10, 2, '#4a3a2a'); R(x - 5, y - 1, 10, 1, '#6b5a40'); R(x - 6, y - 1, 1, 1, '#4a3a2a'); R(x + 5, y - 1, 1, 1, '#4a3a2a');
    R(x - d * 3, y - 7, 2, 3, '#b8946c'); R(x - d * 3, y - 4, 2, 3, k ? '#5a6a4a' : '#6a5a3a'); R(x - d * 5, y - 9 + dip, 1, 11, '#8a7a5c');
    if (laden) { R(x + d * 0 - 1, y - 4, 5, 3, '#3a2c20'); R(x - 1, y - 4, 5, 1, '#5a4630'); R(x, y - 6, 3, 2, '#3a2c20'); }      // peat, cut and stacked amidships
  }
  // ---- market: the day before the games and the day of them, the whole country is on the road to town
  if (typeof daysToGames === 'function' && daysToGames() <= 1) (prov.ways || []).forEach((way, wi) => {
    const len = way.length - 1; if (len < 14) return;
    const townEnd = Math.hypot(way[0][0] - WILD.TOWN.x, way[0][1] - WILD.TOWN.y) < Math.hypot(way[len][0] - WILD.TOWN.x, way[len][1] - WILD.TOWN.y) ? 0 : len, n = len > 60 ? 4 : 3;
    for (let j = 0; j < n; j++) {
      const hv = q => wildHash(wi * 23 + j, q, 2950), kind = Math.floor(hv(1) * 4), speed = kind === 0 ? 1.1 : kind === 1 ? 0.9 : 1.5;
      const along = (T * speed + hv(2) * len) % len, idx = townEnd === 0 ? len - along : along, i0 = clamp(Math.floor(idx), 0, len - 1), fr = idx - i0, a = way[i0], b = way[i0 + 1];
      const x = Math.round(a[0] + (b[0] - a[0]) * fr), y = Math.round(a[1] + (b[1] - a[1]) * fr);
      if (!shown(x, y)) continue;
      const lead = provAt(x, y, 8);
      const gk = gateEnter(ctx, x, y); if (gk < 0) continue;
      if (!gk) lead.lamp = 10;
      const sg = townEnd === 0 ? -1 : 1, dx = (b[0] - a[0]) * sg, dy = (b[1] - a[1]) * sg, face = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'down' : 'up'), d = face === 'left' ? -1 : 1, ML = lineOf(way), far = ML.len[i0] + (ML.len[i0 + 1] - ML.len[i0]) * fr, gait = Math.floor(far * 0.9) & 3, step = gait & 1, roll = Math.floor(sg * far / 2.2), row = (tface = face, rowOf(ctx, d, face, off => wayOn(ML, far + sg * off)));
      if (kind === 0) {                             // a cart of stuff to sell, under a cloth
        const cx = x - d * 12, cloth = ['#b93a2e', '#2f6db8', '#c9b25a', '#5a8a4a'][Math.floor(hv(3) * 4)];
        row.link(-12, cx + d * 5, y - 4, 0, x - d * 3, y - 4, '#6b4f2c');
        row.part(-12, () => { R(cx - 6, y + 1, 13, 2, 'rgba(0,0,0,.25)'); R(cx - 5, y - 6, 10, 5, '#8a6a3a'); R(cx - 5, y - 7, 10, 1, '#a8834a'); R(cx - 4, y - 11, 8, 4, cloth); R(cx - 4, y - 11, 8, 1, shade(cloth, 1.25)); cartWheel(R, cx - 4, y - 2, roll, d); cartWheel(R, cx + 1, y - 2, roll + 2, d); }, 16);
        row.part(0, () => beast(x, y, hv(4) > 0.5 ? '#8a6a4a' : '#6f5a48', d, false, gait), 10); row.part(8, () => man(x + d * 8, y + 1, face, true, hv(5) > 0.5 ? '#7a6a4a' : '#8a4a3a'), 20);
      } else if (kind === 1) {                      // a drover, and what he means to sell on the hoof
        row.part(-4, () => { man(x - d * 4, y, face, true, '#8a6a4a', '#6a4a2a'); R(x - d * 8, y - 13, 1, 13, '#6b4f2c'); }, 20);
        for (let q = 0; q < 3; q++) row.part(8 + q * 10, () => beast(x + d * (8 + q * 10), y + (q % 2) * 3, ['#e8e2d2', '#8a6444', '#3a2e24'][Math.floor(hv(6 + q) * 3)], d, hv(9) > 0.5, (gait + q) & 3), 10);
      } else if (kind === 2) {                      // a woman with a basket on her head, and a child
        man(x, y, face, true, ['#b8703c', '#8a2a6a', '#3f7a5a'][Math.floor(hv(3) * 3)], '#2a1c14', true); R(x - 2, y - 22, 5, 3, '#c9a763'); R(x - 2, y - 22, 5, 1, '#e0c488'); R(x - 1, y - 23, 3, 1, ['#d8382a', '#e8c040', '#55803a'][Math.floor(hv(4) * 3)]);
        row.part(-7, () => { R(x - d * 7 - 1, y - 7, 2, 2, '#d9a57c'); R(x - d * 7 - 1, y - 5, 2, 3, '#c9b25a'); R(x - d * 7 - 1 + step, y - 2, 1, 2, '#3a2a1c'); }, 22);
      } else {                                      // a man with fowls slung on a stick
        man(x, y, face, true, '#6a5a3a', '#3a2a1c'); R(x - 5, y - 15, 11, 1, '#6b4f2c'); for (const ox of [-5, 4]) { R(x + ox, y - 14, 2, 4, '#f1ead8'); R(x + ox, y - 10, 1, 1, '#c23b2e'); }
      }
      row.draw();
      gateLeave(ctx, gk);
    }
  });
  // ---- the fishers' boats: out with the day, in with the dusk
  if (W.sea) {
    const S = W.sea, bk = taleEnd('beacon'), u0 = dayPart(), home = bk === 'lit' ? [0.8, 0.99] : bk === 'dark' ? [0.5, 0.7] : [0.66, 0.92];      // with a light to come home by they stay out till dark; with none, they are in by mid-afternoon
    const out = u0 < 0.1 ? 0 : u0 < 0.36 ? (u0 - 0.1) / 0.26 : u0 < home[0] ? 1 : u0 < home[1] ? 1 - (u0 - home[0]) / (home[1] - home[0]) : 0, n = taleEnd('whale') === 'carted' ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const an = (i - (n - 1) / 2) * 0.34, ca = Math.cos(an), sa = Math.sin(an), dx = S.dx * ca - S.dy * sa, dy = S.dx * sa + S.dy * ca, far = 6 + i * 9 + out * (S.far * (0.55 + i * 0.2));
      const bx = Math.round(S.x + dx * far + Math.sin(T * 0.09 + i * 2) * 3), by = Math.round(S.y + dy * far + Math.sin(T * 1.5 + i) * 1);
      if (!inView(bx, by, 30) || !wildSeen(bx, by)) continue;
      const hull = ['#6b4f2c', '#4a5a6a', '#7a4a3a'][i], sail = out > 0.05 && out < 1, g0 = prov.gustNow || 0, bl = provWind(bx, by, T, g0) + g0 * 0.4, tilt = bl > 0.6 && Math.sin(T * 6 + i) > 0 ? 1 : 0;
      provAt(bx, by, 8, 'flat'); R(bx - 5, by + 1, 11, 1, 'rgba(20,40,60,.3)'); R(bx - 5, by - 2, 10, 3, hull); R(bx - 4, by + 1, 8, 1, shade(hull, 0.7)); R(bx - 5, by - 2, 10, 1, shade(hull, 1.25));
      R(bx - 2, by - 4, 2, 2, '#d9a57c'); R(bx - 2, by - 3, 2, 2, '#4a6a8a');
      R(bx + 1, by - 10, 1, 8, '#3a2a1c'); if (sail && bl < 0.06) { R(bx + 2, by - 9, 3, 6, '#e8dcc0'); R(bx + 2, by - 9, 3, 1, '#fbf6ea'); R(bx + 3, by - 8, 1, 5, '#c9bfa8'); } else if (sail) { R(bx + 2, by - 9 + tilt, 5, 6, '#e8dcc0'); R(bx + 2, by - 9 + tilt, 5, 1, '#fbf6ea'); if (bl > 0.6) R(bx + 7, by - 8 + tilt, 1, 4, '#e8dcc0'); } else R(bx + 1, by - 9, 2, 5, '#c9bfa8');      // sail set on the way out and home; furled at the nets and at the mooring
      if (out >= 1) for (let q = 0; q < 5; q++) R(bx - 8 - q * 3, by + 1 + (q % 2), 1, 1, '#d8d2c0');      // the floats of the net, astern
    }
  }
}

// ---------- the column, mounted ----------
// With no stables the school goes on foot. With stables it rides, and the horses show what the stables are:
//   1  a plain beast with a blanket over its back and a rope halter
//   2  a proper saddle on a red saddle-cloth, a bridle with bronze on it, a crupper
//   3  a war-horse: a caparison in the house's colours edged with gold, a bronze face-plate, a plume
// who: 0 the lanista (his horse is the best of them), 1.. the men, each on a beast of a different coat.
const HORSE_COATS = ['#d8d2c4', '#7a4a2a', '#5a3a22', '#8a5a34', '#3a2a22', '#a8703c'];
function provRider(ctx, X, Y, o, lvl, who) {
  if (!lvl) { vilPerson(ctx, X, Y, typeof provLit !== 'undefined' && provLit && !o.light ? Object.assign({ light: provLit }, o) : o); if (o.kit) provKit(ctx, X, Y, o); if (typeof provBreath === 'function') provBreath(ctx, X, Y, o); return; }      // (drawn straight: the column marks its own groups as men, where it sets them down)
  // The sun on the horse, and then on the man: what is painted of the beast is written down as it goes (as vilPerson
  // writes a man down), and lit along its edge before he is set on it; he has his own light after.
  const lit = typeof provLit !== 'undefined' && provLit && !o.light && typeof sprPut === 'function' && typeof sprLight === 'function' ? provLit : null; let rec = !!lit; if (rec) _spr.n = 0;
  const R = (x, y, w, h, c) => { const px = Math.round(X + x), py = Math.round(Y + y); if (rec && !(c[0] === 'r' && c[3] === 'a')) sprPut(px, py, w, h, c, 1); ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
  const coat = HORSE_COATS[who % HORSE_COATS.length], dk = shade(coat, 0.72), lt = shade(coat, 1.18), mane = who === 0 ? '#f4f0e6' : '#2a1c14';
  // A horse walks in four beats, as a man now walks in four moments (vilPerson): near hind, near fore, off hind, off fore,
  // each lifted and set a little forward in its turn, and the beast rising a dot between the pairs. Standing, it flicks
  // its tail now and then (given the time, o.t).
  const ph = o.moving ? Math.floor((((o.walk % 6.2832) + 6.2832) % 6.2832) / 1.5708) & 3 : -1, bob = ph === 1 || ph === 3 ? 1 : 0, f = o.face, side = f === 'left' || f === 'right', d = f === 'left' ? -1 : 1;
  const flick = ph < 0 && o.t !== undefined && Math.sin(o.t * 1.3 + who * 2.1) > 0.92 ? 1 : 0;
  const cloth = who === 0 ? '#7a2a8a' : '#a8261c', gold = '#e8b545', leather = '#6b4424';
  R(-7, 0, 15, 2, typeof vilDim === 'undefined' || vilDim >= 1 ? 'rgba(0,0,0,.26)' : 'rgba(0,0,0,' + (0.26 * vilDim).toFixed(3) + ')');
  if (side) {
    const F = (x, y, w, h, c) => R(d > 0 ? x : -x - w, y, w, h, c);
    // legs, two and two, stepping
    F(-5 + (ph === 0 ? 1 : 0), -4 + (ph === 0 ? -1 : 0), 1, 4, dk); F(-3 + (ph === 2 ? 1 : 0), -4 + (ph === 2 ? -1 : 0), 1, 4, coat); F(3 + (ph === 1 ? 1 : 0), -4 + (ph === 1 ? -1 : 0), 1, 4, dk); F(5 + (ph === 3 ? 1 : 0), -4 + (ph === 3 ? -1 : 0), 1, 4, coat);
    F(-6, -9 - bob, 12, 5, coat); F(-6, -9 - bob, 12, 1, lt); F(-6, -5 - bob, 12, 1, dk);                         // the barrel of it
    F(5, -12 - bob, 3, 4, coat); F(7, -13 - bob, 3, 3, coat); F(9, -12 - bob, 1, 1, dk); F(7, -14 - bob, 1, 1, dk);      // neck, head, an ear
    F(5, -13 - bob, 1, 4, mane); F(-7 - flick, -8 - bob, 1 + flick, 4 + bob - flick, mane);                              // mane and tail
    if (lvl === 1) { F(-3, -9 - bob, 6, 3, '#b8a67c'); F(-3, -9 - bob, 6, 1, '#d8c9a0'); F(7, -12 - bob, 2, 1, '#8a6a3a'); }      // a blanket, a rope halter
    if (lvl >= 2) { F(-4, -9 - bob, 8, 4, cloth); F(-4, -6 - bob, 8, 1, shade(cloth, 0.7)); F(-2, -10 - bob, 5, 2, leather); F(-2, -10 - bob, 1, 1, '#8a6a3a'); F(2, -11 - bob, 1, 2, leather);      // saddle-cloth, saddle, pommel
      F(6, -11 - bob, 1, 3, leather); F(8, -12 - bob, 2, 1, leather); F(8, -11 - bob, 1, 1, gold); F(-6, -8 - bob, 2, 1, leather); }                                                                // bridle with its bronze, and the crupper
    if (lvl >= 3) { F(-6, -9 - bob, 12, 5, cloth); F(-6, -5 - bob, 12, 1, gold); F(-6, -9 - bob, 12, 1, shade(cloth, 1.25)); for (let q = -5; q < 6; q += 3) F(q, -4 - bob, 1, 1, gold);              // the caparison, edged and tasselled
      F(-2, -10 - bob, 5, 2, leather); F(2, -11 - bob, 1, 2, gold); F(7, -13 - bob, 2, 2, '#c9a23a'); F(7, -13 - bob, 2, 1, '#f5d584'); F(6, -16 - bob, 1, 3, who === 0 ? '#f4f0e6' : '#c23b2e'); }      // gilded pommel, face-plate, plume
  } else {
    const up = f === 'up';
    R(-3, -4 + (ph === 0 ? -1 : 0), 1, 4, dk); R(2, -4 + (ph === 2 ? -1 : 0), 1, 4, dk);                    // seen end on: two legs showing
    R(-3, -10 - bob, 7, 7, coat); R(-3, -10 - bob, 1, 7, lt); R(3, -10 - bob, 1, 7, dk);
    if (up) { R(-1 + flick, -6 - bob, 2, 4 + bob, mane); }                                               // its tail toward you
    else { R(-2, -8 - bob, 5, 5, lt); R(0, -8 - bob, 1, 4, who === 0 ? '#ffffff' : shade(coat, 1.45)); R(-2, -10 - bob, 1, 2, dk); R(2, -10 - bob, 1, 2, dk); R(-1, -5 - bob, 1, 1, '#1c1310'); R(1, -5 - bob, 1, 1, '#1c1310'); R(-1, -8 - bob, 3, 1, mane); }      // its head toward you
    if (lvl === 1) { R(-3, -10 - bob, 7, 2, '#b8a67c'); }
    if (lvl >= 2) { R(-4, -10 - bob, 9, 3, cloth); R(-4, -8 - bob, 9, 1, shade(cloth, 0.7)); if (!up) { R(-2, -7 - bob, 5, 1, leather); R(0, -7 - bob, 1, 1, gold); } }
    if (lvl >= 3) { R(-4, -10 - bob, 9, 6, cloth); R(-4, -5 - bob, 9, 1, gold); R(-4, -10 - bob, 9, 1, shade(cloth, 1.25)); if (!up) { R(-1, -8 - bob, 3, 3, '#c9a23a'); R(-1, -8 - bob, 3, 1, '#f5d584'); R(0, -11 - bob, 1, 2, who === 0 ? '#f4f0e6' : '#c23b2e'); } }
  }
  // the rider, sitting it: drawn from the hips up and set down into the horse's back, so that no leg shows under him to
  // stand on; and his legs drawn again where a rider's are: one down the near side, bent at the knee, when the horse is
  // seen from the side, and one down each flank when it is seen end on
  if (rec) { sprLight(ctx, lit); rec = false; }
  const sit = side ? 5 : 6, leg = o.skin || '#d9a57c', shin = lvl >= 3 ? '#c9a23a' : leg, shoe = '#4a3320';      // on a war-horse he rides in greaves
  if (o.empty) return;      // (a horse with nobody up: tethered, at the camp)
  ctx.save(); ctx.beginPath(); ctx.rect(Math.round(X - 8), Math.round(Y - 30), 16, 26 - sit - bob); ctx.clip();
  vilPerson(ctx, X + (side ? -d : 0), Y - sit - bob, Object.assign(lit ? { light: lit } : {}, o, { moving: false }));
  ctx.restore();
  if (typeof provBreath === 'function') provBreath(ctx, X + (side ? -d : 0), Y - sit - bob, o);      // (a man on a horse breathes as one on foot does)
  if (o.kit) provKit(ctx, X + (side ? -d : 0), Y - sit - bob, Object.assign({}, o, { moving: false }));
  if (side) {
    const F = (x, y, w, h, c) => R(d > 0 ? x : -x - w, y, w, h, c);
    F(-1, -9 - bob, 3, 2, leg); F(1, -7 - bob, 2, 2, shin); F(1, -5 - bob, 3, 1, shoe);            // thigh forward, shin down, a foot
    if (lvl >= 2) F(2, -11 - bob, 1, 2, lvl >= 3 ? gold : leather);                               // the pommel, in front of him
    F(3, -11 - bob, 3, 1, leather);                                                               // the rein, from his hand to its neck
  } else {
    for (const s of [-1, 1]) { const lx = s < 0 ? -5 : 4; R(lx, -10 - bob, 2, 2, leg); R(lx, -8 - bob, 2, 2, shin); R(lx, -6 - bob, 2, 1, shoe); }      // astride: a leg down each flank
  }
}

// What each man of the school carries on the road, by what he fights as (CLASSES, in data.js), so that the column is
// the school and not five men in red: the murmillo his crested helmet, the great red shield slung on his back; the
// thraex his griffin helmet and small blue shield; the hoplomachus a plume, a round bronze shield and his spear in his
// hand; the retiarius bareheaded, the trident upright and the net over his shoulder; the dimachaerus a band round his
// brow and the hilts of two swords behind his shoulders. Drawn over the man (vilPerson) at the same spot, and rising
// with him as he steps. With his hood up against the rain the helmet is under it.
const KIT = { bronze: '#c9a23a', bright: '#f5d584', steel: '#c1c7cc', wood: '#6b4f2c' };
function provKit(ctx, X, Y, o) {
  const f = o.face, side = f === 'left' || f === 'right', d = f === 'left' ? -1 : 1, k = o.kit;
  const ph = o.moving ? Math.floor((((o.walk % 6.2832) + 6.2832) % 6.2832) / 1.5708) & 3 : -1, up = ph === 1 || ph === 3 ? 1 : 0;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X + x), Math.round(Y + y - up), w, h); };
  const S = (x, y, w, h, c) => R(d > 0 ? x : -(x + w - 1), y, w, h, c);      // the same, turned to the way he faces (x: toward his front)
  const helm = (crest, cc) => {
    if (o.hood) return;
    R(-2, -15, 5, f === 'up' ? 4 : 2, KIT.bronze); R(-2, -15, 5, 1, KIT.bright);
    if (side) S(-2, -13, 2, 2, KIT.bronze); else if (f === 'down') { R(-2, -13, 1, 2, KIT.bronze); R(2, -13, 1, 2, KIT.bronze); }      // the neck-guard; the cheek-pieces
    if (crest === 'crest') { if (side) R(-2, -16, 5, 1, cc); else R(-1, -17, 3, 2, cc); }
    else if (crest === 'griffin') { if (side) { S(1, -17, 1, 2, KIT.bronze); S(-1, -16, 2, 1, KIT.bronze); } else { R(0, -17, 1, 2, KIT.bronze); R(-1, -16, 3, 1, KIT.bronze); } }
    else if (crest === 'plume') { R(0, -18, 1, 3, cc); if (side) S(-1, -17, 1, 2, cc); else R(1, -17, 1, 1, cc); }
  };
  const shield = (w, h, c, boss) => {      // slung on his back for the road
    if (f === 'up') { R(-(w >> 1), -10, w, h, c); R(-(w >> 1), -10, w, 1, shade(c, 1.25)); R(0, -10 + (h >> 1), 1, 1, boss); }
    else if (side) { S(-5, -10, 2, h, c); S(-5, -10, 2, 1, shade(c, 1.25)); }
    else { R(-5, -10, 2, h, c); R(4, -10, 1, h, shade(c, 0.8)); }
  };
  const pole = tip => { const px = side ? (d > 0 ? 5 : -5) : 5; R(px, -19, 1, 17, KIT.wood); tip(px); };      // carried upright in his hand
  if (k === 'murmillo') { shield(5, 6, '#a8261c', '#e8b545'); helm('crest', '#c23b2e'); }
  else if (k === 'thraex') { shield(3, 4, '#2f6db8', '#e8b545'); helm('griffin'); }
  else if (k === 'hoplomachus') { shield(4, 4, KIT.bronze, KIT.bright); helm('plume', '#f1ead8'); pole(px => R(px, -21, 1, 2, KIT.steel)); }
  else if (k === 'retiarius') {
    pole(px => { R(px - 1, -20, 3, 1, KIT.steel); R(px - 1, -22, 1, 2, KIT.steel); R(px + 1, -22, 1, 2, KIT.steel); R(px, -21, 1, 1, KIT.steel); });
    if (side) { S(-3, -10, 2, 3, '#b8a67c'); S(-3, -9, 1, 1, '#7a6a4a'); S(-2, -7, 1, 2, '#b8a67c'); } else { R(-3, -10, 2, 3, '#b8a67c'); R(-3, -9, 1, 1, '#7a6a4a'); R(-2, -7, 1, 2, '#b8a67c'); }      // the net over his shoulder
  }
  else if (k === 'dimachaerus') {
    if (!o.hood) R(-2, -14, 5, 1, '#a8261c');
    if (side) { S(-3, -12, 1, 3, KIT.steel); S(-3, -9, 1, 1, KIT.wood); } else { R(-3, -12, 1, 2, KIT.steel); R(3, -12, 1, 2, KIT.steel); }
  }
}

// ---------- the column on the move ----------
// The way to a spot: by the roads where they serve, round woods and bogs, never through water (wildRoute, in wilds.js).
function provPath(x0, y0, x1, y1) { return wildRoute(x0, y0, x1, y1); }
function provClick(cv, e) {
  if (!G.field) return;
  const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
  const x = prov.big ? u * WILD.W : prov.camX + u * PROV.VW, y = prov.big ? v * WILD.H : prov.camY + v * PROV.VH;
  const door = !prov.big && outAt(x, y);
  if (door) { provBound(door.key); return; }
  const F = G.field, on = provOn(x, y), order = provOrder(F, x, y, on);
  if (prov.big) prov.plan = order;
  else provMarch(order);
}

// The chart can try a march without giving the order. Only the close view shows the individual doors by the gate.
function provOrder(F, x, y, on) {
  const home = !!(on && on.home), site = on && !on.out && !home && !on.landmark ? on : null;
  const band = !on && F.packs.find(k => wildSeen(k.x, k.y) && Math.hypot(k.x - x, k.y - y) < 24);
  let tx = x, ty = y, dest = null, land = null;
  if (home) { tx = WILD.TOWN.x + 12; ty = WILD.TOWN.y; dest = 'Home'; }
  else if (site) { tx = site.x; ty = site.y; dest = site.name; land = typeof landSiteHere === 'function' ? landSiteHere(site) : null; }      // (a lair, a camp or a bounty's ground beside a landmark is gone into itself, and not the landmark: as provStep has it)
  else if (band && prov.big) { tx = band.x; ty = band.y; }
  else if (on && on.dw && on.foot) { tx = on.x; ty = on.foot; dest = on.name; }
  else if (on && on.landmark && !on.dw) {
    const sp = landmarkSpots()[on.name];
    if (sp && Math.hypot(sp.x - on.x, sp.y - on.y - 20) < 110) { tx = sp.x; ty = sp.y; dest = on.name; land = typeof LAND_SCENES !== 'undefined' && LAND_SCENES[on.name] ? on.name : null; }
  }
  const tied = !wildFree() && !homeGround(tx, ty);
  const path = tied ? null : provPath(F.x, F.y, tx, ty) || (home ? provPath(F.x, F.y, WILD.TOWN.x + 22, WILD.TOWN.y) : null);
  return { x: tx, y: ty, on, site, home, band, land, dest, path, tied };
}
function provMarch(order) {
  const F = G.field, { on, site, band, land, dest, path, tied } = order;
  if (tied) { provTied(); return; }
  if (!path) { prov.hint = performance.now() + 1600; return; }
  prov.path = path; prov.dest = dest; prov.bound = land ? { land } : null; prov.hunt = band ? band.id : null;
  // Go in even if the column has only just come out, or stands on the very place chosen.
  if (on && on.home) F.armed = true;
  if (site && !land && F.at === site.id) F.at = null;
}
// Which of the places outside the walls stands at a spot on the map (m: how much room to give a careless hand).
function outAt(x, y, m) { m = m || 0; return OUT_PLACES.find(p => x > p.x - p.w / 2 - m && x < p.x + p.w / 2 + m && y > p.y - p.h - m && y < p.y + 6 + m) || null; }
// The column is sent to a place that is not to be had by walking to a spot: to the door of one of the places under the
// walls, and in at it; or home by the gate, and on to a door in the town (prov.bound: its key, and what to do there;
// or, for a landmark that was clicked, its name as land: provClick).
function provBound(key, then) {
  const F = G.field; if (!F) return;
  const p = outPlace(key), gx = p ? p.x : WILD.TOWN.x + 12, gy = p ? p.y : WILD.TOWN.y;
  const path = provPath(F.x, F.y, gx, gy) || (p ? null : provPath(F.x, F.y, WILD.TOWN.x + 22, WILD.TOWN.y));
  if (!path) { prov.hint = performance.now() + 1600; return; }
  prov.path = path; prov.dest = p ? p.what : 'Home'; prov.bound = { key, then: then || null }; prov.hunt = null;
}
// A school that may not yet march where it likes (wildFree, in wilds.js) is turned back at the edge of the home ground.
function provTied() { prov.path = null; prov.tied = performance.now() + 3200; }
const tiedWord = () => !gateOpen() ? $t('province.tiedWord.the_gate_captain_lets_you_no') : $t('province.tiedWord.you_have_nobody_to_march_out');
// In at the door of one of the places outside the walls: the school is home, as it is inside them, and the place's
// own screen opens, with the master walking about its picture (villagePlace in village.js; places.js).
function provDoor(p) {
  const to = prov.bound && prov.bound.key === p.key ? prov.bound : null;
  prov.bound = null; prov.path = null; prov.trail = []; villageStill();
  wildLeave(p.key);
  villagePlace(p.key);
  ui.tab = p.key;
  SFX.ui('door'); SFX.music('ludus');
  render();
  if (to && to.then) to.then();
  if (G.pendingEvent) showEvent();
}

// ---------- roaming bands on the move ----------
// A band finds its way as the column does (wildRoute): round a pond, not up against it. Outlaws go as men leading
// mules would, by the road where one serves and slower over rough ground; wolves keep to the woods and the hills for
// choice, and shun a road. Where it goes next is the rules' (packGoal). What a band is doing from one moment to the
// next (its way, and the trail its leader has left for the rest to follow) is kept here and not in the save: a band
// that is loaded again picks a new way.
const PACK = { far: 240, near: 95, leash: 180, plan: 0.5, trail: 16, sight: 150, scent: 70 };      // leash: how far from their own ground outlaws will follow you      // sight, scent: how far off outlaws, and wolves, show that they have marked you (they do nothing about it until you are nearer)
const packCost = kind => { if (kind !== 'wolves') return null; if (!PACK.wolf) { const c = []; c[T_GRASS] = 1; c[T_MEADOW] = 1.1; c[T_SAND] = 1.2; c[T_FOREST] = 0.7; c[T_HILL] = 0.85; c[T_MARSH] = 1.6; c[T_ROAD] = 1.8; c[T_BRIDGE] = 1.3; PACK.wolf = c; } return PACK.wolf; };
function packMind(p) {
  const M = prov.minds || (prov.minds = new Map());
  let m = M.get(p.id);
  if (!m) { m = { path: null, plan: 0, chasing: false, moving: false, dir: 1, trail: [] }; for (let k = 0; k < PACK.trail; k++) m.trail.push({ x: p.x - k * 4, y: p.y + (k % 3) }); M.set(p.id, m); }      // they begin in a loose file
  return m;
}
function packStep(p, dt) {
  const F = G.field, m = packMind(p), near = Math.hypot(p.x - F.x, p.y - F.y), chase = p.kind === 'patrol' && near < PACK.near && !homeGround(F.x, F.y) && Math.hypot(p.x - p.hx, p.y - p.hy) < PACK.leash && packDares(p);      // (under the walls of the town nobody is hunted, nobody is followed far from where the band keeps, and a weaker band lets you be)
  m.moving = false;
  if (chase) {                                 // after you: and the way is looked at again as you move
    p.wait = 0; m.plan -= dt;
    if (!m.chasing || m.plan <= 0 || !m.path) { m.plan = PACK.plan; m.path = wildRoute(p.x, p.y, F.x, F.y); p.tx = F.x; p.ty = F.y; }
    m.chasing = true;
  } else {
    if (m.chasing) { m.chasing = false; m.path = null; p.tx = p.x; p.ty = p.y; p.wait = rand(1, 2); }      // you have got clear: they stand, and then go back to their round
    if (p.wait > 0) { p.wait -= dt; return; }
    if (!m.path) {
      if (Math.hypot(p.tx - p.x, p.ty - p.y) < 2) {      // somewhere new on their own ground, after a halt
        const g = packGoal(p);
        if (!g) { p.wait = rand(2, 4); return; }
        p.tx = g.x; p.ty = g.y; m.home = !!g.home; p.wait = g.home ? 0 : rand(1, 5); return;
      }
      const way = wildRoute(p.x, p.y, p.tx, p.ty, packCost(p.kind));
      if (!way && m.home) { p.hx = p.x; p.hy = p.y; }      // no way back to their old ground: where they are is theirs now
      if (!way || (!m.home && pathLength(p.x, p.y, way) > PACK.far)) { p.tx = p.x; p.ty = p.y; p.wait = rand(0.5, 1.5); return; }      // the far side of the water: they think again
      m.path = way;
    }
  }
  if (!m.path) return;
  const x0 = p.x, y0 = p.y;
  let left = (p.kind === 'wolves' ? 34 : chase ? 52 : 24) * (p.kind === 'wolves' ? 1 : wildPace(p.x, p.y)) * dt;
  while (m.path.length && left > 0) {
    const t = m.path[0], dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy);
    if (d > 0.01) { p.face = faceOf(dx, dy, p.face || 'down'); if (Math.abs(dx) > 0.3) m.dir = dx > 0 ? 1 : -1; }
    if (d <= left) { p.x = t.x; p.y = t.y; left -= d; m.path.shift(); } else { p.x += dx / d * left; p.y += dy / d * left; left = 0; }
  }
  if (!m.path.length) { m.path = null; if (!chase) { p.tx = p.x; p.ty = p.y; } }
  if (Math.hypot(p.x - x0, p.y - y0) > 0.001) {
    m.moving = true; p.walk = (p.walk || 0) + dt * 9;
    const last = m.trail[0];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 4) { m.trail.unshift({ x: p.x, y: p.y }); if (m.trail.length > PACK.trail) m.trail.pop(); }
  }
}
function pathLength(x, y, path) { let c = 0; for (const q of path) { c += Math.hypot(q.x - x, q.y - y); x = q.x; y = q.y; } return c; }

function provStep(dt) {
  const F = G.field, k = vil.keys, kx = (k.r ? 1 : 0) - (k.l ? 1 : 0), ky = (k.d ? 1 : 0) - (k.u ? 1 : 0);
  const camped = performance.now() - (prov.night || -1e9) < CAMP_MS - 300;                    // night has fallen: nobody walks until it lifts
  const x0 = F.x, y0 = F.y, sp = camped ? 0 : PROV.SPEED * wildPace(F.x, F.y) * dt;
  const tied = !wildFree(), may = (x, y) => wildWalk(x, y) && (!tied || homeGround(x, y) || !homeGround(F.x, F.y));      // (a school that may not go further is held to the home ground; one that is somehow beyond it may always come back)
  if (kx || ky) {
    prov.path = null; prov.bound = null;
    const n = Math.hypot(kx, ky), dx = kx / n * sp, dy = ky / n * sp;
    if (tied && wildWalk(F.x + dx, F.y + dy) && !may(F.x + dx, F.y + dy)) prov.tied = performance.now() + 3200;
    if (may(F.x + dx, F.y)) F.x += dx;
    if (may(F.x, F.y + dy)) F.y += dy;
    prov.face = faceOf(kx, ky, prov.face);
  } else if (prov.path && !F.fight && !G.pendingEvent) {
    let left = sp;
    while (prov.path && prov.path.length && left > 0) {
      const t = prov.path[0], dx = t.x - F.x, dy = t.y - F.y, d = Math.hypot(dx, dy);
      if (tied && !may(t.x, t.y)) { provTied(); break; }
      prov.face = faceOf(dx, dy, prov.face);
      if (d <= left) { F.x = t.x; F.y = t.y; left -= d; prov.path.shift(); } else { F.x += dx / d * left; F.y += dy / d * left; left = 0; }
    }
    if (prov.path && !prov.path.length) prov.path = null;
  }
  const moved = Math.hypot(F.x - x0, F.y - y0);
  prov.moving = moved > 0.01;
  prov.still = prov.moving ? 0 : (prov.still || 0) + dt;      // how long it has stood
  if (moved > 0 && !homeGround(F.x, F.y) && wildMarched(moved, wildPace(F.x, F.y))) {            // a day's march done: night, and next week they go on (a walk under the walls, between the gate and the arena, is no part of a march)
    prov.night = performance.now(); SFX.ui('camp'); save();
    fieldDayDone();
    if (!G.field) return;
    if (G.pendingEvent || !document.getElementById('modal').hidden) villageStill();      // it halts for whatever the morning brings, and goes on along its way after
  }
  if (prov.moving) {
    prov.walk += dt * 10;
    wildFar();
    const last = prov.trail[0];
    if (!last || Math.hypot(last.x - F.x, last.y - F.y) > 5) { prov.trail.unshift({ x: F.x, y: F.y }); if (prov.trail.length > 16) prov.trail.pop(); }
    const knew = prov.known;
    wildReveal(F.x, F.y);
    prov.known = Object.keys(wildMap().seen).length;
    if (knew !== undefined && prov.known > knew) SFX.ui('discover');
    prov.stepT = (prov.stepT || 0) - dt; if (prov.stepT <= 0) { prov.stepT = 0.34; SFX.ui('march'); }
    { const tk = prov.tracks || (prov.tracks = []), was = tk[tk.length - 1];      // and leaves its track behind it (provTracks)
      if (!was || Math.hypot(was.x - F.x, was.y - F.y) > 4) { tk.push({ x: F.x, y: F.y, t: performance.now(), step: was ? was.step + 1 : 0, snow: (prov.white || 0) > 0.2, wet: (prov.wetNow || 0) > 0.3 }); if (tk.length > 520) tk.shift(); } }
    prov.flushIn = (prov.flushIn === undefined ? 30 : prov.flushIn) - moved; if (prov.flushIn <= 0) { prov.flushIn = 50 + Math.random() * 70; provFlush(F.x, F.y); }      // every so often it puts something up
  }
  // roaming bands: they wander their own ground; outlaws stronger than the column come for it if it strays close
  for (const p of F.packs) packStep(p, dt);
  // a band the column was sent after (provClick) is followed as it moves, until the way there is given up
  const hunted = prov.hunt && F.packs.find(p => p.id === prov.hunt);
  if (kx || ky) prov.hunt = null;
  else if (hunted && prov.path) { const end = prov.path[prov.path.length - 1]; if (Math.hypot(end.x - hunted.x, end.y - hunted.y) > 8) prov.path = provPath(F.x, F.y, hunted.x, hunted.y) || prov.path; }
  if (G.pendingEvent || F.fight) return;
  const town = Math.hypot(F.x - WILD.TOWN.x, F.y - WILD.TOWN.y);
  if (town > 44) F.armed = true;
  if (town < 15 && F.armed) { provHome(); return; }
  // The doors of the places under the walls. A door opens to the column when it stops on the doorstep, or walks at the
  // door from it; marching by does not. Having come out at a door, it does not go straight in again unless it is sent.
  { const dp = OUT_PLACES.find(p => Math.hypot(p.x - F.x, p.y - F.y) < DOOR_REACH), sent = dp && prov.bound && prov.bound.key === dp.key;
    if (!dp) F.door = null;
    else if (!prov.path && (sent || (F.door !== dp.key && (kx || ky ? ky < 0 : true)))) { provDoor(dp); return; } }
  // (a weaker band is fought only if the column goes for it: sent after it, or walked into it by the keys)
  const pack = F.packs.find(p => Math.hypot(p.x - F.x, p.y - F.y) < 12 && (packDares(p) || p.id === prov.hunt || ((kx || ky) && prov.moving)));
  if (pack && fieldParty().length && !homeGround(F.x, F.y)) {
    wildFight(pack.kind === 'wolves' ? $t('province.provStep.a_wolf_pack') : $t('province.provStep.an_outlaw_patrol'), packFoes(pack), 'forest', 'pack', { tier: pack.tier, pack: pack.id });
    villageStill(); startWildFight();      // the way it was going is kept: it goes on when the fight is done
    return;
  }
  if (!prov.path) prov.hunt = null;
  const here = tied ? null : wildSites().find(s => Math.hypot(s.x - F.x, s.y - F.y) < 13);
  // (what waits at a landmark that has a picture of its own is not sprung on the column as it comes up: the place is gone up to, below, and whoever it is stands there with a mark over him until he is spoken to: lands.js)
  const pictured = here && typeof landSiteHere === 'function' ? landSiteHere(here) : null;      // (a lair, a camp or a ruin has pictures of its own, of its inside: rooms.js; unless the landmark it is at has the way into it in its picture)
  if (here && !pictured && F.at !== here.id) { F.at = here.id; if (wildVisit(here)) { villageStill(); save(); showEvent(); return; } }
  else if (!here) F.at = null;
  // A landmark that has a picture of its own (lands.js): the column stopping at it goes up to it, as it goes in at a
  // door; marching by does not. Having come away, it does not go straight back unless it is sent (the button beside the
  // map, or a click on the place: prov.bound.land).
  { const lm = typeof LAND_SCENES !== 'undefined' ? landmarkHere() || pictured : null, sent = lm && prov.bound && prov.bound.land === lm;
    if (!lm) F.spot = null;
    else if (LAND_SCENES[lm] && (sent || F.spot !== lm) && !prov.path && !kx && !ky && !camped) { landEnter(lm); return; } }
  if (moved && !tied && wildWalked(moved)) { villageStill(); save(); showEvent(); }      // something on the road: when it is settled the column goes on to where it was bound
}
// Back through the gate: and, if the column was sent to a door in the town, on to it.
function provHome() {
  const to = prov.bound; prov.bound = null;
  prov.path = null; prov.trail = []; villageStill();
  wildLeave();
  vil.out = null; vil.inside = null; vil.enter = null; vil.leaving = null; vil.bound = null;
  vil.x = VIL_GATE.x - 16; vil.y = VIL_GATE.y; vil.at = null; vil.path = null; vil.then = null; vil.face = 'left';
  SFX.music('ludus');
  render();
  if (to && to.key && !outPlace(to.key)) villageWalkTo(to.key, to.then);
  if (G.pendingEvent) showEvent();
}

// What is said of each landmark, and of the kinds of place where people live.
const LORE = {
  'The great oak': $t('province.LORE.older_than_the_town_children'), 'A villa in its garden': $t('province.LORE.a_senator_comes_here_for_the'), 'The old arch': $t('province.LORE.raised_for_a_victory_nobody_now'), 'The wine press': $t('province.LORE.the_whole_valley_treads_its'),
  'The fallen colossus': $t('province.LORE.an_emperor_some_say_the_face_is'), 'An old battlefield': $t('province.LORE.the_plough_still_turns_up_iron'), 'The bee garden': $t('province.LORE.honey_for_the_governor_the'), 'The mill': $t('province.LORE.it_has_ground_this_country_its'),
  'A wreck on the strand': $t('province.LORE.a_grain_ship_driven_in_by_a'), 'The beacon': $t('province.LORE.lit_every_night_for_the_ships'), 'The bones of a whale': $t('province.LORE.it_came_ashore_in_the_year_of'), "The fishers' huts": $t('province.LORE.they_sell_at_the_town_gate'),
  'The charcoal burners': $t('province.LORE.they_watch_the_clamp_day_and'), "The hunters' lodge": $t('province.LORE.boar_on_the_wall_and_room_for_a'), 'A burnt village': $t('province.LORE.raiders_came_nobody_has_gone'), 'The great quarry': $t('province.LORE.half_the_town_was_cut_from_this'),
  'The lime kiln': $t('province.LORE.its_fire_has_not_been_let_go_out'), 'The unfinished columns': $t('province.LORE.ordered_for_a_temple_that_was'), 'The watchtower': $t('province.LORE.two_men_a_fire_and_a_long_view'), 'The hot spring': $t('province.LORE.the_water_comes_up_warm_and'),
  'The eagle rock': $t('province.LORE.a_pair_nests_here_every_spring'), 'The ring of stones': $t('province.LORE.raised_before_the_legions_came'), "The giant's table": $t('province.LORE.three_stones_and_a_roof_a_grave'), 'The needle': $t('province.LORE.travellers_leave_a_coin_at_its'),
  'The drowned temple': $t('province.LORE.the_marsh_took_it_lights_are'), 'The causeway': $t('province.LORE.keep_to_the_stones_men_have_not'), 'The bog oak': $t('province.LORE.black_as_iron_and_as_hard'), 'The huts on stilts': $t('province.LORE.marsh_folk_they_trade_eels_for'),
  'The wolf stone': $t('province.LORE.carved_by_no_one_living_it_is'), "The shepherds' fold": $t('province.LORE.the_flocks_are_counted_in_here'), 'The gallows': $t('province.LORE.the_governor_sets_his_justice_by'), 'The broken aqueduct': $t('province.LORE.it_ran_to_the_town_once_now_it'),
  'The great waterfall': $t('province.LORE.it_can_be_heard_a_mile_off'), 'The salt pans': $t('province.LORE.sea_water_in_salt_out_the_oldest'), 'The sacred grove': $t('province.LORE.no_axe_is_laid_to_these_trees'), 'The white temple': $t('province.LORE.built_of_the_hill_it_stands_on'),
  'The barrow of kings': $t('province.LORE.whoever_lies_here_was_buried'), 'The fort': $t('province.LORE.a_cohort_keeps_the_road_from'), 'The old arena': $t('province.LORE.men_fought_here_before_your'), 'The ferry': $t('province.LORE.ring_the_bell_and_wait'),
  "A shepherd's hut": $t('province.LORE.one_man_one_dog_a_summer_of'), "A woodcutter's cabin": $t('province.LORE.he_sells_by_the_cartload_at_the'), "A charcoal burner's clamp": $t('province.LORE.wood_goes_in_a_week_later'), "A fisherman's hut": $t('province.LORE.nets_out_to_dry_and_a_boat_drawn'),
  'A mill on the water': $t('province.LORE.the_stream_does_the_work'), 'A windmill': $t('province.LORE.up_where_the_wind_never_drops'), 'A field barn': $t('province.LORE.hay_under_cover_till_winter'), "A peat cutter's hut": $t('province.LORE.he_cuts_the_bog_into_bricks_to'), 'A lime kiln': $t('province.LORE.stone_burnt_to_lime_for_the'),
  'A wayside inn': $t('province.LORE.a_bed_a_stable_and_watered_wine'), "A hermit's cell": $t('province.LORE.he_wants_nothing_and_is_brought'), "A beekeeper's cottage": $t('province.LORE.a_row_of_skeps_along_the_wall'), 'A vineyard house': $t('province.LORE.the_rows_run_right_up_to_the'), 'A house fallen in': $t('province.LORE.whoever_lived_here_is_long_gone'),
};

// ---------- what is known of a place ----------
const SITE_WHAT = {
  bounty: $t('province.SITE_WHAT.bounty.the_magistrate_pays_for_this_a'), lair: $t('province.SITE_WHAT.lair.beasts_live_here_a_fight'), camp: $t('province.SITE_WHAT.camp.outlaws_a_fight_and_what_they'), ruin: $t('province.SITE_WHAT.ruin.old_stones_there_may_be'),
  shrine: $t('province.SITE_WHAT.shrine.a_god_keeps_this_place'), hermit: $t('province.SITE_WHAT.hermit.a_man_who_lives_alone_and_knows'), hamlet: $t('province.SITE_WHAT.hamlet.a_few_families_who_want_no'), healer: $t('province.SITE_WHAT.healer.she_mends_what_the_road_has_done'),
  merchant: $t('province.SITE_WHAT.merchant.he_buys_and_sells_far_from_any'), quarry: $t('province.SITE_WHAT.quarry.where_men_are_worked_to_death'), slavers: $t('province.SITE_WHAT.slavers.men_who_deal_in_people_a_hard'), vow: $t('province.SITE_WHAT.vow.a_promise_made_is_kept_here'),
  master: $t('province.SITE_WHAT.master.an_old_fighter_keeps_bees_here'), deserter: $t('province.SITE_WHAT.deserter.he_served_under_the_eagle'), battlefield: $t('province.SITE_WHAT.battlefield.where_the_seventeenth_died'), chief: $t('province.SITE_WHAT.chief.the_outlaw_kings_own_hold_the'),
  barrow: $t('province.SITE_WHAT.barrow.a_king_lies_here_and_does_not'), vault: $t('province.SITE_WHAT.vault.where_glycon_buried_his_account'), cache: $t('province.SITE_WHAT.cache.something_is_buried_here'), herb: $t('province.SITE_WHAT.herb.it_grows_nowhere_else'), errand_journey: $t('province.SITE_WHAT.errand_journey.one_of_your_own_men_asked_to_be'), tale: $t('province.SITE_WHAT.tale.somebody_here_has_a_trouble_of'),
};
const SITE_QUIET = ['shrine', 'hermit', 'hamlet', 'healer', 'merchant', 'cache', 'herb', 'deserter', 'quarry', 'vow', 'master'];
// Skulls of danger: nought for a place where nobody will fight you.
function siteDanger(s) {
  if (!siteLive(s) || SITE_QUIET.includes(s.kind)) return 0;
  if (s.kind === 'tale') return s.danger || 0;
  return s.kind === 'chief' || s.kind === 'barrow' ? 5 : s.kind === 'slavers' ? 3 : s.kind === 'battlefield' ? 4 : s.tier;
}
const siteKnown = s => (!!wildMap().marks[s.id] && !siteDone(s)) || (!!wildMap().seen[s.id] && siteShown(s));
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const daysWord = n => n < 0 ? $t('province.daysWord.no_way_there') : n === 0 ? $t('province.daysWord.there_this_week') : $t('province.daysWord.n_week_v_march', { n, v: n === 1 ? "'s" : "s'" });
// Roughly how long to somewhere, and which way: as the crow flies, so the road may prove longer.
const wayTo = (x, y) => { const F = G.field, d = Math.hypot(x - F.x, y - F.y), n = marchDays(d); return d < 40 ? $t('province.wayTo.close_by') : `${n === 0 ? $t('province.wayTo.this_week') : $t('province.wayTo.about_n_week_v', { n, v: n === 1 ? '' : 's' })} ${COMPASS[Math.round(Math.atan2(y - F.y, x - F.x) / (Math.PI / 4) + 8) % 8]}`; };
// ---------- the hour, out in the country ----------
// Out here the light keeps time with the week's march: dawn when the column sets out fresh, dusk as the march runs
// out, dark when it is spent and camp is made. It stands for the week going by, not for one day of it, and the dial
// says so: it names how far on the week is, not the hour. dayPart is 0 as the week opens and 1 at its end.
const dayPart = () => clamp(((G.field && G.field.march) || 0) / marchDay(), 0, 1);
const HOURS = [[0.1, $t('province.HOURS.setting_out')], [0.38, $t('province.HOURS.early_week')], [0.6, 'MIDWEEK'], [0.86, $t('province.HOURS.late_week')], [2, $t('province.HOURS.weeks_end')]];
const hourWord = () => HOURS.find(h => dayPart() < h[0])[1];
// The light for that hour, from the same sky as the yard's (its day runs dawn to dusk over the first 0.7 of its clock).
// How dark it is out there, 0 to 1. The day on the march runs dawn to dusk, so lamps are lit as dusk comes on, and
// again in the short night when camp is made.
function provDark() { return Math.max(provSky().night * 2.4, campNight()); }
function provSky() { return yardSky((((0.05 + dayPart() * 0.6) - 0.2 + 1) % 1) * YARD_DAY); }
// The same edge for names, the week and the word of the march. Keep the gold still over running water.
function provPlate(ctx, x, y, w, h, bg, rim) {
  provDry(ctx, x, y, w, h);
  ctx.fillStyle = '#291509'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = rim || '#b38346'; ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = bg || '#21160f'; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#ffda88';
  for (const u of [x + 1, x + w - 2]) for (const v of [y + 1, y + h - 2]) ctx.fillRect(u, v, 1, 1);
}

// A brass wind rose in the corner, with a red point to the north. It stays the same at every hour.
function provRose(ctx, x, y) {
  if (!prov.rose) {
    const cv = prov.rose = document.createElement('canvas'); cv.width = cv.height = 39;
    const c = cv.getContext('2d');
    c.translate(19.5, 19.5);
    for (const [r, col] of [[17, '#23140b'], [16, '#d8a963'], [15, '#291910']]) {
      c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = '#af8245';
    for (let i = 0; i < 32; i++) { c.fillRect(-0.5, -14, 1, i % 4 ? 1 : 5); c.rotate(Math.PI / 16); }
    for (let i = 0; i < 4; i++) {
      for (const d of [-1, 1]) {
        c.fillStyle = i ? d < 0 ? '#ffe397' : '#b6823d' : d < 0 ? '#ffac67' : '#d64525';
        c.beginPath(); c.moveTo(0, -19); c.lineTo(d * 4, -4); c.lineTo(0, 0); c.fill();
      }
      c.rotate(Math.PI / 2);
    }
    c.fillStyle = '#fff3b0'; c.fillRect(-1.5, -1.5, 3, 3);
  }
  provDry(ctx, x, y, 39, 39); ctx.drawImage(prov.rose, x, y);
}


// A small standard to pick the lanista out among the trees. His figure, and the men walking behind him,
// stay where they are. The crossbar is fixed, but the tail of the cloth goes with the same wind as the trees.
function provStandard(ctx, R, F, T) {
  const x = Math.round(F.x), y = Math.round(F.y), flap = provFlap(x, y, T);
  provDry(ctx, x - 9, y - 39, 19, 23);
  R(x - 1, y - 36, 3, 20, '#421d0a'); R(x, y - 38, 1, 22, '#ffd773');
  R(x - 1, y - 37, 3, 2, '#ffe9a0'); R(x - 9, y - 34, 19, 3, '#48220d');
  R(x - 9, y - 34, 19, 1, '#ffdc83');
  for (let j = -7; j <= 7; j++) {
    const h = 15 - Math.round(Math.abs(j) * 0.5) + (j > 2 ? flap : 0);
    R(x + j, y - 32, 1, h + 1, '#4f1509'); R(x + j, y - 32, 1, h, '#f6b74a');
    if (Math.abs(j) < 7) R(x + j, y - 32, 1, h - 1, j % 4 ? '#ac2413' : '#8b130b');
  }
  for (const d of [-1, 1]) for (let j = 1; j <= 5; j++) R(x + j * d, y - 27 - Math.floor(j / 2), 1, 5 - Math.floor(j / 2), '#ffdf85');
  R(x - 1, y - 29, 2, 1, '#fff3b0'); R(x, y - 28, 1, 8, '#ffe79a');
}

// The light high over the land crosses the view more slowly than the ground underfoot.
// The shafts repeat in the east and west. Paint the ones that cross the seam on both sides,
// keeping their sheet through a turn of the camera. Only the shade at the edges stays put.
function provDaylight(ctx, T, camX, camY, sky, wx) {
  const sun = (1 - Math.min(1, provGloom(sky) * 3)) * (1 - (wx.over || 0));
  if (!sky.sun || sun <= 0.03) return;
  const w = PROV.VW, h = PROV.VH, lean = Math.round(prov.sunNow.lean * 128) / 128, time = Math.floor(T * 8) / 8;
  const sheet = () => Object.assign(document.createElement('canvas'), { width: w / 2, height: h / 2 });
  if (!prov.rays) {
    prov.rays = { cv: sheet(), rim: sheet() };
    const rim = prov.rays.rim.getContext('2d'), shade = rim.createRadialGradient(w / 4, h / 4, 65, w / 4, h / 4, 152);
    shade.addColorStop(0, 'rgba(9,24,23,0)'); shade.addColorStop(1, 'rgba(6,18,21,.44)');
    rim.fillStyle = shade; rim.fillRect(0, 0, w / 2, h / 2);
  }
  const rays = prov.rays;
  if (rays.time !== time || rays.lean !== lean) {
    rays.time = time; rays.lean = lean;
    const brush = rays.cv.getContext('2d');
    brush.setTransform(0.5, 0, 0, 0.5, 0, 0); brush.clearRect(0, 0, w, h);
    const light = brush.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, mixHex('#ffeaa0', '#ffad55', Math.abs(lean)));
    light.addColorStop(0.85, 'rgba(255,209,93,0)');
    brush.fillStyle = light;
    for (let i = 0; i < 5; i++) {
      const x = 26 + i * 96 + 29 * Math.sin(i * 19 + time * 0.065), foot = x + lean * 372;
      const breadth = 9 + 21 * wildHash(i, 7, 2972);
      const a = (0.12 + 0.14 * Math.sin(time * 0.37 + i) ** 2) * (0.32 + Math.abs(lean));
      for (let shift = -w; shift <= w; shift += w) {
        if (Math.max(x, foot) + shift < -96 || Math.min(x, foot) + shift > w + 96) continue;
        for (const n of [0, 5, 12, 23]) {
          brush.globalAlpha = a * (n ? 0.19 : 0.36);
          brush.beginPath(); brush.moveTo(x + shift - n, 0); brush.lineTo(x + shift + breadth + n, 0);
          brush.lineTo(foot + shift + breadth + 18 + n * 2, h); brush.lineTo(foot + shift - 18 - n * 2, h); brush.fill();
        }
      }
    }
    brush.globalAlpha = 1;
  }
  const offset = Math.round((camX - (camY - WILD.H / 2) * prov.sunNow.lean) * 0.4), first = camX - ((offset % w) + w) % w;
  ctx.save(); ctx.globalAlpha = sun * sky.up;
  ctx.drawImage(rays.cv, first, camY, w, h);
  if (first < camX) ctx.drawImage(rays.cv, first + w, camY, w, h);
  ctx.drawImage(rays.rim, camX, camY, w, h);
  ctx.restore();
}

// High swifts. The nearer pair passes faster than its shadows when the view moves.
// A few strokes of the wing, a long glide, then a bank as the two change height.
function provSwifts(R, T, camX, camY, wx) {
  const sun = prov.sunNow;
  if (sun.a < 0.05 || wx.rain > 0.25 || wx.snow > 0.25) return;
  const span = WILD.W + 280, across = camX + PROV.VW / 2, down = camY + PROV.VH / 2;
  for (let i = 0; i < 7; i++) {
    const d = i % 2 ? -1 : 1, run = i * 617 + T * (31 + i * 2), lap = Math.floor(run / span);
    const x = (d > 0 ? run % span : span - run % span) - 140;
    if (Math.abs(x - across) > PROV.VW / 2 + 96) continue;
    const y = 120 + (i * 371 + 619 * lap) % (WILD.H - 240) + Math.sin(T * 0.62 + i) * 32;
    if (Math.abs(y - down) > PROV.VH / 2 + 96) continue;
    for (let j = 0; j < 2; j++) {
      const t = T + i * 0.7 - j * 0.32, bank = Math.cos(t * 0.62 + i), high = 29 + 8 * Math.sin(t * 1.3);
      const gx = x - j * d * 18, gy = y + j * (12 + bank * 6), sx = gx + high * sun.kx, sy = gy + high * sun.ky;
      const bx = gx + (gx - across) * 0.12, by = gy + (gy - down) * 0.12 - high;
      const beat = t % 2.6 < 0.9 ? Math.sin(t * 19) : 0, dark = '#27212a';
      const shade = 'rgba(20,19,18,.24)';
      R(sx - 2, sy, 5, 1, shade);
      R(bx - 2, by, 5, 1, dark); R(bx - (d < 0 ? 2 : 0), by - 1, 2, 2, dark);
      for (const side of [-1, 1]) {
        const spread = 4 + Math.round(side * bank - Math.abs(beat));
        let prev = 1;
        for (let k = 1; k <= spread; k++) {
          const at = 1 - Math.round(k * k * 0.19 + beat * k * 0.4);
          const w = Math.max(k < spread ? 2 : 1, prev - at);
          R(bx + at * d - (d < 0 ? w - 1 : 0), by + side * k, w, 1, dark);
          prev = at;
        }
        R(bx - 3 * d, by + side, 1, 1, dark);
        R(sx, sy + side, 2, 1, shade); R(sx - d, sy + side * 2, 1, 1, shade);
      }
      R(bx + d, by, 1, 1, '#ffedbd');
    }
  }
}

// The dial: the sun on its arc as the week goes by, how far on the week is in a word, the week, and what is left of its march.
function provDial(ctx, x, y) {
  const p = dayPart(), camped = performance.now() - (prov.night || -1e9) < CAMP_MS - 300;
  provPlate(ctx, x, y, 96, 27);
  // the sky's arc, with the ground under it
  const cx = x + 20, cy = y + 20, r = 14;
  ctx.fillStyle = '#6b5f50'; ctx.fillRect(x + 4, cy, 32, 1);
  for (let k = 0; k <= 12; k++) { const a = Math.PI * (1 - k / 12); ctx.fillStyle = k / 12 <= p ? '#8a7a55' : '#4a4034'; ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy - Math.sin(a) * r), 1, 1); }
  const a = Math.PI * (1 - p), sx = Math.round(cx + Math.cos(a) * r), sy = Math.round(cy - Math.sin(a) * r);
  if (camped) { ctx.fillStyle = '#cfd8e8'; ctx.fillRect(cx - 2, cy - 12, 5, 5); ctx.fillStyle = 'rgba(24,16,10,.82)'; ctx.fillRect(cx, cy - 12, 3, 4); }      // a moon, while they sleep
  else { ctx.fillStyle = p > 0.86 ? '#f08a4a' : '#ffd24a'; ctx.fillRect(sx - 2, sy - 2, 5, 5); ctx.fillStyle = '#fff0b0'; ctx.fillRect(sx - 1, sy - 1, 3, 3); }
  provText(ctx, camped ? $t('province.provDial.in_camp') : hourWord(), x + 40, y + 3, p > 0.86 ? '#f0a070' : '#f2e6cc');      // (in the map's own letters, as every word on it is: see LETTER)
  provText(ctx, $t('province.provDial.week_day', { day: G.day }), x + 40, y + 11, '#a8947a');
  provText(ctx, 'MARCH', x + 40, y + 19, '#c9b9a0');
  ctx.fillStyle = '#2a2418'; ctx.fillRect(x + 64, y + 19, 28, 5); ctx.fillStyle = p > 0.86 ? '#e2695c' : '#e0aa3e'; ctx.fillRect(x + 64, y + 19, Math.round(28 * (1 - p)), 5);
}

// What the march to wherever the mouse is would take, by the way the column would really go. Worked out a few times a second.
function provPeek() {
  const m = prov.mouse, F = G.field;
  if (!m || !F) { prov.peek = null; return null; }
  const now = performance.now();
  if (!prov.peek || now - prov.peek.at > 220) {
    const x = prov.camX + m.u * PROV.VW, y = prov.camY + m.v * PROV.VH;
    const sign = provSignAt(x, y);
    const aim = sign && sign.landmark && !sign.dw ? landmarkSpots()[sign.name] : sign;
    const path = aim ? provPath(F.x, F.y, aim.x, aim.foot || aim.y) : provPath(F.x, F.y, x, y);
    prov.peek = { at: now, days: path ? marchDays(pathCost(F.x, F.y, path)) : -1 };
  }
  return prov.peek;
}
// The word on the march now under way: where to, how long, and whether the games will be missed.
function marchWord() {
  const F = G.field;
  if (!prov.path || !prov.path.length) return null;
  const n = marchDays(pathCost(F.x, F.y, prov.path)), miss = daysToGames() <= n && n > 0;
  return { text: `${(prov.dest || $t('province.marchWord.text.your_mark')).toUpperCase()}: ${n === 0 ? $t('province.marchWord.text.there_this_week') : $t('province.marchWord.text.n_week_v_to_go_arriving_week_v2', { n, v: n === 1 ? '' : 'S', v2: G.day + n })}${miss ? $t('province.marchWord.text.the_games_will_be_held_without') : ''}`, miss };
}
// Whatever the mouse is resting on: a known place, the town, or nothing. Off the map, the place it rests on in the
// list beside it.
function provHover() {
  const m = prov.mouse;
  if (!G.field) return null;
  if (!m) { const st = prov.listed && siteById(prov.listed); return st && siteKnown(st) ? st : null; }
  return provOn(prov.big ? m.u * WILD.W : prov.camX + m.u * PROV.VW, prov.big ? m.v * WILD.H : prov.camY + m.v * PROV.VH);
}
// Only name a handful of landmarks at once. Keep a clear space round the party and the town, and never
// uncover the name of a place hidden on the chart. A click on a name goes to the place it belongs to.
function provSigns(F, sites, u, tag) {
  const boards = prov.signs = [], path = prov.path, end = path && path[path.length - 1];
  const visible = (x, y) => x > prov.camX && y > prov.camY && x < prov.camX + PROV.VW && y < prov.camY + PROV.VH;
  const local = sites.filter(s => visible(s.x, s.y) && siteKnown(s));
  const place = (target, x, y, pips, selected) => {
    const half = (provTextW(target.name) + 12 + (pips ? pips * 5 + 2 : 0)) * u / 2, x0 = x - half, x1 = x + half, y0 = y - 10 * u, y1 = y + 5 * u;
    const close = (px, py, w, h) => px + w >= x0 && px - w <= x1 && py + h >= y0 && py - h <= y1;
    if (x0 < prov.camX + 4 || x1 > prov.camX + PROV.VW - 4 || y0 < prov.camY + 4 || y1 > prov.camY + PROV.VH - 36 * u) return;
    if (x0 < prov.camX + 140 * u && y0 < prov.camY + 48 * u) return;
    if (x1 > prov.camX + PROV.VW - 50 && y0 < prov.camY + 50) return;
    if (close(F.x, F.y - 15, 14, 26) || close(WILD.TOWN.x, WILD.TOWN.y, 75, 52)) return;
    if (OUT_PLACES.some(p => close(p.x, p.y, 56 * u, p.h + 20)) || local.some(s => s !== target && close(s.x, s.y, 40 * u, 20 * u))) return;
    if (boards.some(b => x0 < b.x1 + 6 && x1 > b.x0 - 6 && y0 < b.y1 + 4 && y1 > b.y0 - 4)) return;
    boards.push({ x0, x1, y0, y1, target });
    tag(x, y, target.name.toUpperCase(), selected ? '#ffdf84' : '#ffe8bd', selected ? '#711f10' : null, pips);
  };
  if (end) {
    const s = local.find(q => q.x === end.x && q.y === end.y);
    if (s && wildSeen(s.x, s.y) && !siteDone(s) && !wildMap().marks[s.id] && Math.hypot(s.x - F.x, s.y - F.y) >= 90) place(s, s.x, s.y - 23, siteDanger(s), true);
  }
  const inn = $t('province.provLandSteps.DWELL.a_wayside_inn');
  for (const m of prov.marks || []) {
    if (boards.length >= 4) break;
    if (m.dw && m.name !== inn) continue;
    const x = m.x + m.r;
    if (!visible(x, m.y) || !wildSeen(x, m.y)) continue;
    place({ landmark: true, name: m.name, dw: m.dw, x, y: m.y - 6, foot: m.y + 8 }, x, m.y + 17 + 9 * u, 0, end && prov.dest === m.name);
  }
}

function provSignAt(x, y) {
  const labels = prov.big ? prov.labels : prov.signs;
  if (!labels) return null;
  const hit = labels.find(b => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1);
  return hit ? hit.target : null;
}

// And whatever stands at a spot of the map: what the mouse is told of, and what a click there sends the column to.
function provOn(x, y) {
  const sign = provSignAt(x, y); if (sign) return sign;
  const reach = prov.big ? 46 : 15;
  if (!prov.big) { const op = outAt(x, y, 0); if (op) return { out: op, x: op.x, y: op.y }; }
  let best = null, bd = reach;
  for (const st of wildSites()) { if (!siteKnown(st)) continue; const d = Math.hypot(st.x - x, st.y - y); if (d < bd) { bd = d; best = st; } }
  if (!best && (Math.hypot(WILD.TOWN.x - x, WILD.TOWN.y - y) < reach + 8 || (x > WILD.TOWN.x - 46 && x < WILD.TOWN.x + 21 && y > WILD.TOWN.y - 30 && y < WILD.TOWN.y + 14))) return { home: true, x: WILD.TOWN.x, y: WILD.TOWN.y };
  if (!best && !prov.big) {                     // a landmark, once it has been seen
    const m = (prov.marks || []).find(q => x > q.x - 4 && x < q.x + q.r * 2 + 4 && y > q.y - q.r * 1.6 && y < q.y + 14 && wildSeen(q.x + q.r, q.y));
    if (m) return { landmark: true, name: m.name, dw: m.dw, x: m.x + m.r, y: m.y - 6 };
  }
  return best;
}
// A small card by the mouse. u is the size of one unit of text (1 on the close view, 2 on the whole map).
// It is written in the map's own letters (LETTER), and a line too long for it is carried over to the next.
function provCard(ctx, px, py, lines, skulls, u, W, H) {
  const rows = []; for (const [t, c] of lines) for (const part of provWrap(t, 58)) rows.push([part, c]);
  const w = Math.max(...rows.map(l => provTextW(l[0])), skulls * 6) + 8, h = rows.length * 8 + (skulls ? 11 : 3);      // (laid out a dot to a unit, and grown u times about its corner)
  const x = Math.round(clamp(px + 10 * u, 2, W - w * u - 2)), y = Math.round(clamp(py - h * u - 6 * u, 2, H - h * u - 2));
  ctx.save(); ctx.translate(x, y); ctx.scale(u, u);
  ctx.fillStyle = 'rgba(16,10,6,.92)'; ctx.fillRect(0, 0, w, h); provDry(ctx, 0, 0, w, h);
  ctx.fillStyle = '#e0aa3e'; ctx.fillRect(0, 0, w, 1); ctx.fillRect(0, h - 1, w, 1);
  rows.forEach(([t, c], i) => provText(ctx, t, 4, 3 + i * 8, c));
  for (let i = 0; i < skulls; i++) { const sx = 4 + i * 6, sy = rows.length * 8 + 2; ctx.fillStyle = '#e2695c'; ctx.fillRect(sx, sy, 5, 4); ctx.fillRect(sx + 1, sy + 4, 3, 2); ctx.fillStyle = '#2a1a0c'; ctx.fillRect(sx + 1, sy + 1, 1, 1); ctx.fillRect(sx + 3, sy + 1, 1, 1); }
  ctx.restore();
}
const loreOf = n => taleLore(n) || LORE[n];
function hoverLines(hv) {
  if (hv.kind === 'tale') { const T = TALES[hv.tale], dz = siteDanger(hv);
    return [[[hv.name.toUpperCase(), '#f5d584'], [hv.waiting ? $t('province.hoverLines.waiting_for_anybody_who_will') : $t('province.hoverLines.name_the_story_leads_here', { name: T.name }), '#d8c8a8']].concat(dz ? [] : [[$t('province.hoverLines.no_fight_is_looked_for'), '#9fce86']], [[prov.big ? $t('province.chart.preview') : $t('province.hoverLines.wayto_click_to_march_there', { wayTo: wayTo(hv.x, hv.y).toUpperCase() }), '#a8947a']]), dz]; }
  if (hv.out) { const info = PLACE_INFO[hv.out.key].split(': '), here = G.field.door === hv.out.key && Math.hypot(hv.x - G.field.x, hv.y - G.field.y) < DOOR_REACH + 2;
    return [[[info[0], '#f5d584'], [info[1].charAt(0) + info[1].slice(1).toLowerCase() + '.', '#f2e6cc'], [typeof villageStatus === 'function' ? villageStatus(hv.out.key) : '', '#d8c8a8'], [here ? $t('province.hoverLines.you_are_at_its_door_click_to_go') : $t('province.hoverLines.click_to_go_in_it_costs_no_time'), '#a8947a']], 0]; }
  if (hv.home) return [[['HOME', '#f5d584'], [$t('province.hoverLines.walk_in_at_the_gate_to_go_home'), '#f2e6cc'], [wayTo(hv.x, hv.y).toUpperCase(), '#a8947a']], 0];
  if (hv.landmark) return [[[hv.name.toUpperCase(), '#f2e6cc']].concat(loreOf(hv.name) ? [[loreOf(hv.name), taleLore(hv.name) ? '#f5d584' : '#f2e6cc']] : [], [[(hv.dw ? $t('province.hoverLines.it_stands_in') : $t('province.hoverLines.a_landmark_of')) + wildRegion(hv.x, hv.y) + '.', '#d8c8a8']], !hv.dw && landUse(hv.name) && !landUse(hv.name).off ? [[$t('province.hoverLines.here') + landUse(hv.name).verb.toLowerCase() + (landUse(hv.name).cost ? $t('province.hoverLines.cost_denarii', { cost: landUse(hv.name).cost }) : '') + '.', '#c9b47e']] : []), 0];
  const done = siteDone(hv), mark = wildMap().marks[hv.id] && !done, dz = siteDanger(hv);
  const lines = [[hv.name.toUpperCase(), mark ? '#f5d584' : '#f2e6cc']];
  if (done) lines.push([doneWord(hv) + (wildMap().done[hv.id] > 1 ? $t('province.hoverLines.on_week_done', { done: wildMap().done[hv.id] }) : '') + '.' + (SITE_GONE.includes(hv.kind) ? $t('province.hoverLines.nothing_is_left_here') : $t('province.hoverLines.the_school_has_been_here_there')), SITE_GONE.includes(hv.kind) ? '#a8947a' : '#c9b47e']);
  else { lines.push([SITE_WHAT[hv.kind] || '', '#d8c8a8']); if (mark) lines.push([$t('province.hoverLines.marked_something_sent_you_here'), '#f5d584']); if (!dz) lines.push([$t('province.hoverLines.no_danger_known'), '#9fce86']); }
  lines.push([prov.big ? $t('province.chart.preview') : $t('province.hoverLines.wayto_click_to_march_there', { wayTo: wayTo(hv.x, hv.y).toUpperCase() }), '#a8947a']);
  return [lines, done ? 0 : dz];
}

// ---------- drawing ----------
// What becomes of a place once it is dealt with. A camp, a lair or a hold that was fought for is laid waste: burnt,
// empty, the colour gone out of it. But a hamlet that was only visited is a hamlet still, a shrine is still kept, and
// a ruin that was searched is the same ruin with one more hole in it: those stay as they were, with a mark to say
// the school has been there.
const SITE_GONE = ['camp', 'slavers', 'chief', 'bounty', 'lair', 'battlefield', 'barrow'];
const DONE_WORD = { camp: $t('province.DONE_WORD.camp.burnt_out'), slavers: $t('province.DONE_WORD.camp.burnt_out'), chief: $t('province.DONE_WORD.chief.taken'), bounty: $t('province.DONE_WORD.chief.taken'), lair: $t('province.DONE_WORD.lair.cleared'), battlefield: $t('province.DONE_WORD.lair.cleared'), barrow: $t('province.DONE_WORD.barrow.broken_open'), vault: $t('province.DONE_WORD.barrow.broken_open'), ruin: $t('province.DONE_WORD.ruin.searched'), cache: $t('province.DONE_WORD.cache.dug_up'), herb: $t('province.DONE_WORD.herb.gathered'),
  hamlet: $t('province.DONE_WORD.hamlet.visited'), healer: $t('province.DONE_WORD.hamlet.visited'), merchant: $t('province.DONE_WORD.hamlet.visited'), hermit: $t('province.DONE_WORD.hamlet.visited'), deserter: $t('province.DONE_WORD.deserter.heard_out'), shrine: $t('province.DONE_WORD.shrine.honoured'), vow: $t('province.DONE_WORD.vow.vow_paid'), quarry: $t('province.DONE_WORD.quarry.settled'), master: $t('province.DONE_WORD.quarry.settled') };
const doneWord = s => DONE_WORD[s.kind] || $t('province.doneWord.dealt_with');
// A colour with the life burnt out of it: mostly ash, a little of what it was, darker.
function ashOf(c, x, y) {
  if (c[0] !== '#' || c.length < 7) return c;
  const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16), grey = 0.3 * r + 0.59 * g + 0.11 * b, k = 0.66 + (((x + y) % 3) + 3) % 3 * 0.05;
  const mix = v => Math.max(0, Math.min(255, Math.round((grey * 0.78 + v * 0.22) * k)));
  return 'rgb(' + mix(r * 1.04) + ',' + mix(g) + ',' + mix(b * 0.94) + ')';
}
function provIcon(ctx, s, T, done) {
  const gone = done && SITE_GONE.includes(s.kind);
  // each place has a number of its own, from its name: it decides which way the picture faces and how it is tinted
  const sd0 = [...String(s.id || s.kind)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), flip = !['cache', 'herb', 'bounty'].includes(s.kind) && sd0 % 2 === 1, hue = 0.9 + (sd0 % 9) * 0.025;
  const R = (x, y, w, h, c) => { ctx.fillStyle = gone ? ashOf(c, x, y) : c[0] === '#' ? shade(c, hue) : c; ctx.fillRect(Math.round(s.x + (flip ? -x - w : x)), Math.round(s.y + y), w, h); };
  const hut = (ox, oy) => { R(ox - 4, oy - 3, 8, 5, '#d9c9a0'); R(ox - 4, oy - 3, 1, 5, '#eadcb6'); R(ox + 2, oy - 3, 2, 5, '#b8a67c'); R(ox - 4, oy + 1, 8, 1, '#b8a67c'); R(ox - 5, oy - 6, 10, 3, '#8a5a32'); R(ox - 4, oy - 7, 8, 1, '#a8703c'); R(ox + 1, oy - 6, 4, 3, '#6f4424'); R(ox - 5, oy - 3, 10, 1, '#5e3a1e'); R(ox - 1, oy - 1, 2, 3, '#3a2416'); R(ox - 1, oy - 2, 2, 1, '#8a6a3a'); R(ox - 3, oy - 1, 1, 1, '#3a2a1c'); R(ox + 2, oy - 9, 2, 3, '#8a8478'); R(ox + 2, oy - 9, 2, 1, '#a39c88'); };      // a wall with a light and a dark end, a roof with a ridge, a door under its lintel, a window, a chimney
  const tent = (ox, oy, c) => { for (let i = 0; i < 6; i++) { R(ox - i, oy - 6 + i, i * 2 + 1, 1, i % 4 < 2 ? c : shade(c, 0.9)); if (i) R(ox + 1, oy - 6 + i, i, 1, shade(c, 0.76)); } R(ox, oy - 8, 1, 2, '#3a2a1c'); R(ox - 1, oy - 2, 2, 3, '#2a1d12'); R(ox - 2, oy - 2, 1, 3, shade(c, 1.15)); R(ox - 7, oy, 1, 1, '#c9b890'); R(ox + 7, oy, 1, 1, '#c9b890'); };      // the pole through its peak, one side in shade, the flap tied back, and its pegs
  if (!gone) { const kk = s.kind, gc = kk === 'camp' || kk === 'slavers' || kk === 'chief' || kk === 'bounty' ? '120,96,60' : kk === 'lair' ? '70,58,34' : kk === 'ruin' || kk === 'battlefield' || kk === 'shrine' || kk === 'vow' ? '200,192,170' : kk === 'quarry' ? '232,226,208' : '150,126,82';
    const bare = prov.landSe === 3 ? 1 - 0.75 * Math.min(1, (prov.white || 0) * 1.5) : 1;      // (under snow the ground about it is white with the rest: only a little of it shows, where it is walked on)
    const rg0 = wildRegion(s.x, s.y), gc2 = rg0 === 'The Salt Shore' ? '226,208,156' : rg0 === 'The High Fells' ? '226,230,238' : rg0 === 'Blackmere' ? '52,76,66' : rg0 === 'The Quarry Hills' && gc === '150,126,82' ? '206,196,168' : gc;
    if (!['cache', 'herb'].includes(kk) && !kk.startsWith('errand') && kk !== 'tale' && kk !== 'vault') for (let dy = -6; dy <= 6; dy++) { const w = Math.round(20 * Math.sqrt(1 - (dy * dy) / 43)); R(-w, 3 + dy, w * 2, 1, `rgba(${gc2},${(0.16 * bare).toFixed(3)})`); }
    if (!['cache', 'herb'].includes(kk) && !kk.startsWith('errand') && kk !== 'tale' && kk !== 'vault') for (let dy = -5; dy <= 5; dy++) { const w = Math.round(17 * Math.sqrt(1 - (dy * dy) / 30)) + (((sd0 >> (dy + 5)) & 1) ? 1 : -1); R(-w, 3 + dy, w * 2, 1, `rgba(${gc},${(0.3 * bare).toFixed(3)})`); }      // the ground about it: trodden, fouled, paved or white with dust
    for (let i = 0; i < 5; i++) R(-6 + i * 2, 4 + i, 15, 1, 'rgba(0,0,0,.09)'); }      // and its shadow, lying away to the south-east
  R(-7, 3, 15, 2, 'rgba(0,0,0,.22)');
  const k = s.kind, tr = s.tier || 1;
  // a number from the place's own name, so that two of a kind are still not two of a picture
  const sd = [...String(s.id || s.kind)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), v = n => ((sd * (n * 2 + 3) * 7919) % 1000) / 1000;
  const pick = (n, list) => list[Math.floor(v(n) * list.length) % list.length];
  if (k === 'tale' || k === 'vault') {      // (a story, and the cellar the main story leads to: a flag at the landmark it stands at)
    const wv = provFlap(s.x, s.y, T);
    if (s.waiting) { const up = Math.sin(T * 3) > 0.2 ? 1 : 0, bob = Math.sin(T * 2) > 0 ? 1 : 0;
      R(-2, 3, 5, 1, 'rgba(0,0,0,.25)'); R(-1, -3, 3, 5, '#8a6a9a'); R(-1, -6, 3, 3, '#d9a57c'); R(-1, -7, 3, 1, '#5a4326'); R(-1, 2, 1, 2, '#3a2a1c'); R(1, 2, 1, 2, '#3a2a1c');
      if (up) { R(2, -6, 1, 3, '#d9a57c'); R(2, -7, 1, 1, '#d9a57c'); } else R(2, -3, 1, 3, '#d9a57c');
      R(-1, -15 - bob, 3, 5, '#f5d584'); R(0, -14 - bob, 1, 2, '#2a1a0c'); R(0, -11 - bob, 1, 1, '#2a1a0c'); R(0, -10 - bob, 1, 1, '#f5d584'); }      // and over their head, the sign that they have something to say
    else { R(-1, -12, 1, 16, '#5a4326'); R(0, -12 + wv, 6, 4, '#4a7ab8'); R(0, -12 + wv, 6, 1, '#b4d6ea'); R(2, -11 + wv, 2, 2, '#f1ead8'); R(6, -11 - wv + 1, 2, 2, '#3a5a8a'); R(-3, 3, 5, 2, '#8f8a80'); }
  }
  else if (k.startsWith('errand')) { const wv = provFlap(s.x, s.y, T); R(-1, -12, 1, 16, '#5a4326'); R(0, -12 + wv, 6, 4, '#e8b545'); R(0, -12 + wv, 6, 1, '#fff0b0'); R(2, -11 + wv, 2, 2, '#a8261c'); R(6, -11 - wv + 1, 2, 2, '#c9952e'); R(-3, 3, 5, 2, '#8f8a80'); }      // a gold pennon set up where somebody's errand lies
  else if (k === 'bounty') { tent(-3, 4, '#8a3a2a'); R(4, -8, 1, 12, '#5a4326'); R(5, -8, 5, 4, '#c23b2e'); R(6, -7, 2, 2, '#f1ead8'); R(-8, 2, 3, 2, '#efe8d8'); R(-7, 1, 1, 1, '#efe8d8'); }
  else if (k === 'lair') {
    if (tr === 1) { R(-7, -2, 14, 6, '#7a6a4a'); R(-5, -4, 10, 2, '#8a7a56'); R(-2, -1, 5, 5, '#1a1410'); R(-1, -2, 3, 1, '#1a1410'); R(5, 3, 2, 1, '#efe8d8'); R(-7, 3, 1, 1, '#efe8d8'); R(v(1) > 0.5 ? -6 : 3, -5, 3, 1, '#6f8a4a'); }                       // a den dug into a bank
    else if (tr === 2) { R(-8, -1, 16, 6, '#5a4a34'); R(-6, 0, 12, 4, '#3d3426'); R(-3, 1, 6, 2, '#57492f'); R(-9, -4, 1, 4, '#8a9a4a'); R(7, -5, 1, 5, '#8a9a4a'); R(-7, -5, 1, 4, '#9aaa5a'); R(3, 3, 3, 2, '#efe8d8'); R(6, 3, 1, 1, '#efe8d8'); }                 // a wallow, churned to mud
    else if (tr === 3) { R(-8, -6, 16, 11, '#77705f'); R(-7, -8, 13, 2, '#8f8a78'); R(-5, -10, 8, 2, '#8f8a78'); R(-3, -3, 7, 8, '#1a1410'); R(-2, -4, 5, 1, '#1a1410'); R(5, 3, 2, 1, '#efe8d8'); R(-8, 2, 2, 3, '#6a6352'); R(6, -6, 2, 2, '#a39c88'); }               // a cave in the rock
    else if (tr === 4) { R(-9, 0, 18, 5, '#8f8a78'); R(-7, -3, 12, 3, '#a39c88'); R(-9, 0, 18, 1, '#b5ae9a'); R(-3, -6, 7, 3, '#c9a05a'); R(3, -7, 3, 3, '#c9a05a'); R(-4, -7, 3, 2, '#a8803c'); R(-5, -5, 2, 1, '#c9a05a'); R(6, 2, 2, 1, '#efe8d8'); R(-6, 3, 3, 1, '#efe8d8'); }      // a ridge, and what lies sunning on it
    else { R(-8, 0, 16, 5, 'rgba(120,30,20,.35)'); for (let q = 0; q < 5; q++) R(-6 + q * 3, -5 + Math.abs(q - 2), 1, 6 - Math.abs(q - 2), '#efe8d8'); R(-7, 1, 14, 1, '#e0d8c4'); R(-9, -1, 3, 3, '#efe8d8'); R(-8, 0, 1, 1, '#1a1410'); R(6, 2, 3, 2, '#efe8d8'); R(3, 4, 4, 1, '#efe8d8'); }      // a killing ground: what is left of everything that came here
  }
  else if (k === 'camp') {
    const c1 = pick(1, ['#b8a880', '#a89868', '#9a8a70', '#b09a7a']), c2 = pick(2, ['#a89868', '#8a7a5a', '#b8a880']);
    if (tr === 1) { R(-6, -3, 7, 1, '#6b4f2c'); for (let q = 0; q < 5; q++) R(-6 + q, -2 + q, 7 - q, 1, c1); R(2, 2, 2, 2, '#e2702a'); R(2, 1, 1, 1, '#f5c04a'); R(5, 3, 4, 1, '#5a4326'); R(-8, 4, 2, 1, '#8f8a84'); }                                                // a fire and a lean-to
    else if (tr === 2) { tent(-4, 3, c1); tent(4, 4, c2); R(0, 2, 2, 2, '#e2702a'); R(0, 1, 1, 1, '#f5c04a'); if (v(3) > 0.5) { R(8, -2, 1, 6, '#5a4326'); R(6, -1, 5, 1, '#5a4326'); } }                                                                           // two tents round a fire
    else if (tr === 3) { for (let q = -9; q <= 8; q += 2) { R(q, -3 + (q % 4 ? 0 : -1), 2, 7, '#6b4f2c'); R(q, -4 + (q % 4 ? 0 : -1), 2, 1, '#8a6a3a'); } R(-2, -1, 4, 5, '#2a1d12'); tent(-5, 1, c1); R(4, -8, 1, 6, '#3a2a1c'); R(5, -8, 4, 3, '#5a5a4a'); }          // a stockade
    else if (tr === 4) { R(-9, -5, 18, 10, '#8a7a5a'); R(-9, -5, 18, 2, '#a8966e'); for (let q = -9; q < 9; q += 4) R(q, -7, 2, 2, '#8a7a5a'); R(-2, 0, 4, 5, '#2a1d12'); R(-7, -2, 3, 3, '#6a5a44'); R(4, -2, 3, 3, '#6a5a44'); R(0, -13, 1, 7, '#3a2a1c'); R(1, -13, 5, 3, '#8a2a20'); R(2, -12, 2, 1, '#c9a21e'); }      // a fort, under a stolen standard
    else { R(-10, -2, 20, 7, '#5e4c3a'); for (let q = -10; q < 10; q += 3) R(q, -4, 2, 3, '#6b4f2c'); R(-4, -12, 8, 12, '#6a6052'); R(-4, -12, 2, 12, '#857a68'); R(-5, -14, 10, 2, '#4a4038'); R(-1, -5, 2, 5, '#1a1410'); R(-2, -9, 1, 2, '#1a1410'); R(1, -9, 1, 2, '#1a1410');
      for (const px of [-9, 8]) { R(px, -9, 1, 7, '#3a2a1c'); R(px - 1, -11, 3, 2, '#efe8d8'); } }                                                                                                                                                                  // a hold: a tower, a palisade, and skulls on poles
  }
  else if (k === 'slavers') { tent(-4, 3, '#a05a48'); tent(4, 4, '#8a4a3a'); R(0, 2, 2, 2, '#e2702a'); R(0, 1, 1, 1, '#f5c04a'); R(7, -8, 1, 8, '#3a2a1c'); R(8, -8, 4, 3, '#8a2a20'); for (let q = 0; q < 4; q++) R(-10 + q * 2, -2, 1, 6, '#3a2a1c'); R(-10, -2, 7, 1, '#3a2a1c'); }
  else if (k === 'chief') { for (let i = -8; i <= 7; i += 3) { R(i, -4 + ((i + 8) % 6 ? 0 : -1), 2, 8, '#6b4f2c'); R(i, -5 + ((i + 8) % 6 ? 0 : -1), 2, 1, '#8a6a3a'); } R(-3, -1, 6, 5, '#2a1d12'); R(-1, -11, 1, 7, '#3a2a1c'); R(0, -11, 5, 3, '#8a2a20'); }
  else if (k === 'ruin') {
    if (tr === 1) { R(-5, 1, 10, 3, '#b5af9b'); R(-3, -5, 2, 6, '#c9c3ae'); R(-4, -6, 4, 1, '#e4dfcd'); R(2, -1, 5, 2, '#c9c3ae'); R(2, -1, 5, 1, '#e4dfcd'); R(-7, 3, 2, 1, '#a39c88'); R(5, 3, 3, 1, '#a39c88'); R(-1, 0, 2, 1, '#6f8a4a'); }                           // a wayside shrine, its column down
    else if (tr === 2) { R(-8, -4, 16, 8, '#8f8676'); R(-8, -4, 2, 8, '#c9bca8'); R(-8, -7, 3, 3, '#c9bca8'); R(5, -6, 3, 2, '#b5aa94'); R(-5, -2, 10, 6, '#2a241e'); R(-3, -5, 1, 4, '#3a322c'); R(1, -6, 1, 5, '#3a322c'); R(-6, 4, 12, 1, '#57504a'); R(3, 1, 2, 3, '#120c0a'); }      // a villa, burnt out
    else if (tr === 3) { R(-6, -5, 12, 9, '#c9c3ae'); R(-6, -5, 2, 9, '#e4dfcd'); R(-7, -7, 14, 2, '#b5af9b'); R(-4, -9, 8, 2, '#c9c3ae'); R(-2, -2, 4, 6, '#1a1410'); R(3, 2, 3, 2, '#b5af9b'); R(4, 1, 2, 1, '#d9d2bd'); R(-8, 3, 2, 1, '#a39c88'); }                 // a tomb, its door broken in
    else if (tr === 4) { R(-7, -5, 14, 9, '#d9d2bd'); R(-7, -5, 2, 9, '#f0ead8'); R(5, -5, 2, 9, '#b5af9b'); R(-8, -7, 16, 2, '#c9c3ae'); for (let q = 0; q < 4; q++) R(-6 + q, -8 - q, 12 - q * 2, 1, '#d9d2bd'); R(-2, -2, 4, 6, '#a39c88'); R(-2, -2, 4, 1, '#c9c3ae'); R(-1, 0, 2, 1, '#8a2a20'); }      // a tomb still sealed
    else { for (let q = 0; q < 5; q++) R(-10 + q * 2, 2 - q * 3, 20 - q * 4, 3, q % 2 ? '#a39c88' : '#b5af9b'); R(-10, 2, 20, 1, '#c9c3ae'); R(-2, -1, 4, 4, '#1a1410'); R(-3, -2, 6, 1, '#d9d2bd'); R(-1, -13, 2, 3, '#b98a34'); for (const px of [-11, 10]) { R(px, -3, 1, 8, '#5a4326'); R(px - 1, -5, 3, 2, '#8a2a20'); } }      // a warlord's tomb, stepped, with his trophies
  }
  else if (k === 'battlefield') { R(-6, -6, 3, 9, '#c9c3ae'); R(-7, -7, 5, 1, '#e4dfcd'); R(1, -2, 3, 5, '#c9c3ae'); R(5, -4, 3, 7, '#b5af9b'); R(-2, 2, 6, 2, '#b5af9b'); R(-1, -10, 1, 9, '#5a4326'); R(0, -10, 4, 3, '#7e241c'); R(-5, 4, 3, 1, '#efe8d8'); }
  else if (k === 'barrow') { for (let i = 0; i < 6; i++) R(-9 + i, -1 - i, 18 - i * 2, 1, i < 2 ? '#5f7f3f' : '#6f8f48'); R(-9, 0, 18, 3, '#5f7f3f'); R(-2, -1, 4, 4, '#1a1410'); R(-3, -2, 6, 1, '#c9c3ae'); for (const ox of [-11, -7, 7, 10]) R(ox, 1, 2, 4, '#a8a290'); }
  else if (k === 'shrine' || k === 'vow') {
    const fl = pick(1, ['#e2702a', '#f0e0a0', '#7fd0c8']);
    R(-8, -8, 16, 10, '#744633'); R(-3, -6, 6, 8, '#432419');
    for (const u of [-8, -4, 2, 6]) {
      R(u, -8, 2, 10, '#d09c67'); R(u, -8, 1, 10, '#fff5cf');
      R(u - 1, -8, 4, 1, '#ffdf9a'); R(u - 1, 1, 4, 1, '#ffe9b1');
    }
    for (let j = 0; j < 3; j++) R(-8 - j, 2 + j, 16 + j * 2, 1, j === 1 ? '#a8734c' : '#ffefbe');
    for (let j = 0; j < 5; j++) {
      R(-10 + j * 2, -10 - j, 20 - j * 4, 2, '#bc3818');
      R(-9 + j * 2, -9 - j, 18 - j * 4, 1, '#ffc769');
    }
    R(-1, -1, 2, 2, fl); R(-1, -2, 1, 1, '#f5c04a'); if (k === 'vow') R(5, -1, 2, 2, '#8a2a20');
  }
  else if (k === 'hamlet') {
    const roofs = ['#8a5a32', '#9a7a42', '#a8482a', '#7a6a4a'], cot = (ox, oy, n) => { R(ox - 4, oy - 3, 8, 5, pick(n, ['#d9c9a0', '#cdbd94', '#e2d2a8'])); R(ox - 5, oy - 6, 10, 3, roofs[Math.floor(v(n + 4) * 4)]); R(ox - 4, oy - 7, 8, 1, '#a8703c'); R(ox - 1, oy - 1, 2, 3, '#3a2416'); };
    cot(-5, 2, 1); cot(5, 3, 2); if (v(3) > 0.35) cot(0, -3, 3); if (v(7) > 0.5) { R(9, -2, 1, 6, '#6b4f2c'); R(-10, 1, 1, 4, '#6b4f2c'); R(-10, 2, 5, 1, '#6b4f2c'); } else { R(-9, 3, 3, 2, '#d9c070'); R(-8, 2, 1, 1, '#e6d088'); }
  }
  else if (k === 'merchant') { const awn = pick(1, ['#c9a25a', '#b93a2e', '#2f6db8', '#7a2a8a']); R(-6, -2, 7, 4, '#8a6a4a'); R(-7, -4, 3, 3, '#8a6a4a'); R(-5, 2, 1, 2, '#5a4326'); R(-1, 2, 1, 2, '#5a4326'); R(-4, -5, 5, 3, awn); R(3, -5, 3, 6, pick(2, ['#7a2a8a', '#3f7a5a', '#a8763a'])); R(3, -8, 3, 3, '#d9a57c'); if (v(3) > 0.5) { R(7, 0, 3, 3, '#b8703c'); R(8, -1, 1, 1, '#b8703c'); } }
  else if (k === 'quarry') {                 // a quarry worked by chained men: the cut face in two steps, blocks on the floor, a hoist, and the overseer's post
    R(-10, 5, 21, 2, 'rgba(0,0,0,.2)'); R(-10, 1, 20, 5, 'rgba(232,226,208,.5)');
    R(-9, -9, 18, 5, '#cfc5a8'); R(-9, -9, 18, 1, '#f1ead6'); R(-9, -5, 18, 1, '#9c9278'); R(3, -8, 6, 3, '#b9ae90'); for (const c of [-5, -1, 4]) R(c, -8, 1, 3, '#9c9278');
    R(-7, -4, 14, 4, '#b9ae90'); R(-7, -4, 14, 1, '#e2d9c0'); R(-7, -1, 14, 1, '#7f775f'); R(-10, -10, 20, 1, '#a9a070');
    R(-9, -4, 2, 8, '#cfc5a8'); R(7, -4, 2, 8, '#7f775f'); R(-7, 0, 14, 5, '#ddd5bd');
    R(-5, 1, 4, 3, '#f1ead6'); R(-5, 1, 4, 1, '#ffffff'); R(0, 2, 3, 2, '#e2d9c0'); R(0, 2, 3, 1, '#f8f6ee');
    R(5, -13, 1, 13, '#6b4f2c'); R(1, -13, 5, 1, '#7a5a34'); R(1, -12, 1, 4, '#c9b890'); R(0, -8, 3, 2, '#f1ead6');
    R(-13, -6, 1, 11, '#3a2a1c'); R(-12, -6, 3, 2, '#7a2a20');
  }
  else if (k === 'cache') { for (let i = -4; i <= 4; i++) { R(i, i, 2, 2, '#8a2a20'); R(i, -i, 2, 2, '#8a2a20'); } }
  else if (k === 'herb') { R(-1, -2, 2, 6, '#3f6a2a'); R(-4, -5, 3, 3, '#7fbf6a'); R(1, -6, 3, 3, '#7fbf6a'); R(-1, -8, 2, 2, '#c9e8a0'); }
  else if (k === 'healer') { hut(0, 2); for (let q = 0; q < 4; q++) R(-9 + q * 2, 3 + (q % 2), 1, 2, q % 2 ? '#7fbf6a' : '#5f9a4a'); R(6, 1, 1, 4, '#6b4f2c'); R(5, 0, 3, 1, '#7fbf6a'); R(7, 2, 1, 1, '#c9e8a0'); { const g0 = prov.gustNow || 0, bl = Math.min(1, g0 * 0.5 + provWind(s.x, s.y, T, g0) * (0.35 + 0.5 * g0)); for (let q = 0; q < 3; q++) { const p = (T * 0.25 + q / 3 + sd0 * 0.1) % 1; R(2 + Math.round(Math.sin(p * 5 + q) * 1.5 * (1 - 0.6 * bl)) + (flip ? -1 : 1) * Math.round(p * (2 + 20 * bl)), -9 - Math.round(p * (11 - 6 * bl)), 2 + Math.round(p), 1 + Math.round(p), 'rgba(230,230,225,' + (0.6 * (1 - p) * (1 - 0.3 * bl)).toFixed(2) + ')'); } } }      // herbs in rows, a bunch hung to dry, smoke from the roof
  else if (k === 'hermit') { R(-6, -3, 12, 7, '#8a8478'); R(-5, -5, 9, 2, '#a39c88'); R(-2, -1, 4, 5, '#1a1410'); R(6, -6, 1, 10, '#6b4f2c'); R(5, -4, 3, 1, '#6b4f2c'); R(-8, 3, 2, 1, '#efe8d8'); }      // a cell in the rock, and his staff outside it
  else if (k === 'deserter') { hut(0, 2); R(6, -4, 1, 8, '#6b4f2c'); R(7, -4, 3, 2, '#8a2a20'); R(-8, 1, 3, 3, '#6b4f2c'); R(-8, 1, 3, 1, '#8a6a3a'); }      // an old soldier's hut: a faded pennant, and wood split and stacked
  else if (k === 'master') { hut(0, 2); for (let q = 0; q < 3; q++) { R(6 + q * 3, 1, 2, 3, '#d9b060'); R(6 + q * 3, 2, 2, 1, '#b89040'); } R(-8, 3, 4, 1, '#6f9a48'); }      // the beekeeper's: skeps by the door
  else hut(0, 2);
  {
    const hostile = k === 'camp' || k === 'slavers' || k === 'chief' || k === 'bounty', wild = k === 'lair', old = k === 'ruin' || k === 'battlefield' || k === 'barrow', skip = k === 'cache' || k === 'herb';
    const P = hostile ? [
      (x, y) => { R(x, y - 4, 1, 6, '#6b4f2c'); R(x + 3, y - 4, 1, 6, '#6b4f2c'); R(x, y - 3, 4, 1, '#6b4f2c'); R(x + 1, y - 6, 1, 6, '#c1c7cc'); R(x + 2, y - 5, 1, 5, '#c1c7cc'); },      // a rack of spears
      (x, y) => { R(x + 1, y - 6, 1, 8, '#3a2a1c'); R(x, y - 8, 3, 2, '#efe8d8'); },                                                                                                  // a skull on a pole
      (x, y) => { R(x, y - 1, 4, 3, '#2e2a28'); R(x - 1, y - 2, 6, 1, '#4a4440'); R(x + 1, y - 4, 1, 1, 'rgba(230,230,225,.6)'); },                                                   // a pot on the boil
      (x, y) => { R(x, y - 3, 3, 5, '#7a5a34'); R(x, y - 2, 3, 1, '#3a2a1c'); R(x, y + 1, 3, 1, '#3a2a1c'); },                                                                        // a barrel
      (x, y) => { R(x - 1, y - 3, 6, 3, '#6f5a48'); R(x + 4, y - 5, 2, 3, '#6f5a48'); R(x, y, 1, 2, '#3a2a22'); R(x + 3, y, 1, 2, '#3a2a22'); },                                    // a tethered horse
      (x, y) => { for (let q = 0; q < 3; q++) R(x + q % 2, y - q * 2, 5 - q, 2, q % 2 ? '#7a5a34' : '#6b4f2c'); },                                                                  // split wood
      (x, y) => { R(x + 1, y - 9, 1, 11, '#5a4326'); R(x, y - 9, 3, 1, '#5a4326'); R(x - 1, y - 12, 5, 3, '#6b4f2c'); },                                                             // a lookout's perch
      (x, y) => { R(x, y - 2, 5, 4, '#6b4526'); R(x, y - 2, 5, 1, '#b98a34'); R(x + 2, y - 1, 1, 1, '#e8b545'); },                                                                   // a chest of what they took
    ] : wild ? [
      (x, y) => { R(x, y, 4, 1, '#efe8d8'); R(x + 1, y - 1, 1, 3, '#efe8d8'); R(x + 3, y + 1, 2, 1, '#efe8d8'); },                                                                    // bones
      (x, y) => { R(x + 1, y - 7, 1, 9, '#4a4038'); R(x - 1, y - 5, 2, 1, '#4a4038'); R(x + 2, y - 6, 2, 1, '#4a4038'); },                                                            // a dead tree
      (x, y) => { R(x, y - 2, 5, 4, '#8a8478'); R(x + 1, y - 3, 3, 1, '#a39c88'); },                                                                                                  // a boulder
      (x, y) => { R(x, y - 2, 3, 4, '#6b4f2c'); R(x, y - 2, 3, 1, '#c9a763'); R(x + 1, y, 1, 1, '#efe8d8'); },                                                                        // a stump, clawed
      (x, y) => { R(x - 1, y - 1, 6, 3, '#7a4a3a'); R(x, y - 2, 3, 1, '#8a2a20'); R(x + 4, y + 1, 2, 1, '#efe8d8'); },                                                                // what it killed last
      (x, y) => { R(x, y - 7, 2, 1, '#1c1310'); R(x + 3, y - 5, 2, 1, '#1c1310'); R(x + 1, y, 3, 1, '#1c1310'); },                                                                    // crows waiting
      (x, y) => { for (let q = 0; q < 3; q++) R(x + q * 2, y - 3 + q, 1, 3, '#6b8f3e'); },                                                                                          // rank grass
      (x, y) => { R(x, y, 2, 1, '#3d3426'); R(x + 3, y - 2, 2, 1, '#3d3426'); R(x + 1, y + 2, 2, 1, '#3d3426'); },                                                                    // tracks
    ] : old ? [
      (x, y) => { R(x - 1, y, 7, 2, '#c9c3ae'); R(x - 1, y, 7, 1, '#e4dfcd'); R(x + 1, y, 1, 2, '#a39c88'); R(x + 4, y, 1, 2, '#a39c88'); },                                          // a column, down
      (x, y) => { R(x, y - 3, 4, 5, '#4f7a3a'); R(x + 1, y - 4, 2, 1, '#6f9a48'); },                                                                                                  // ivy
      (x, y) => { R(x + 1, y - 3, 3, 4, '#b8703c'); R(x + 1, y - 4, 1, 1, '#b8703c'); R(x + 3, y - 3, 1, 2, '#1a1410'); },                                                            // a broken urn
      (x, y) => { R(x, y, 6, 2, '#b5af9b'); R(x + 2, y, 1, 2, '#8f8876'); R(x + 4, y + 1, 2, 1, '#8f8876'); },                                                                        // old paving
      (x, y) => { R(x + 1, y - 8, 1, 10, '#4a3320'); for (let q = 0; q < 7; q++) R(x + (q < 1 || q > 5 ? 1 : 0), y - 9 + q, q < 1 || q > 5 ? 1 : 3, 1, q % 3 ? '#2f5234' : '#3f6844'); },      // a cypress, planted when it was new
      (x, y) => { R(x, y, 3, 2, '#a39c88'); R(x + 3, y + 1, 2, 1, '#b5af9b'); R(x + 1, y - 1, 1, 1, '#c9c3ae'); },                                                                    // rubble
      (x, y) => { R(x, y - 2, 4, 4, '#d9d2bd'); R(x, y - 2, 4, 1, '#f0ead8'); R(x + 1, y - 4, 2, 2, '#d9d2bd'); },                                                                    // a plinth, its statue gone
      (x, y) => { for (let q = 0; q < 3; q++) R(x + q * 2, y - 2 + (q % 2), 1, 3, '#7a9a4b'); R(x + 2, y - 3, 1, 1, '#e8a0a0'); },                                                    // weeds in flower
    ] : [
      (x, y) => { R(x, y - 1, 4, 3, '#b8ab94'); R(x + 1, y, 2, 1, '#4f8fb8'); R(x + 1, y - 5, 1, 4, '#6b4f2c'); R(x, y - 5, 4, 1, '#6b4f2c'); },                                      // a well
      (x, y) => { for (let q = 0; q < 6; q += 2) R(x + q, y - 2, 1, 4, '#6b4f2c'); R(x, y - 1, 6, 1, '#6b4f2c'); },                                                                  // a fence
      (x, y) => { R(x, y - 2, 4, 4, '#d9c070'); R(x + 1, y - 3, 2, 1, '#e6d088'); },                                                                                                  // a rick
      (x, y) => { R(x, y - 6, 1, 8, '#6b4f2c'); R(x + 5, y - 6, 1, 8, '#6b4f2c'); R(x, y - 5, 6, 1, '#c9b890'); R(x + 1, y - 4, 2, 2, '#f1ead8'); R(x + 3, y - 4, 2, 3, '#8fa8c8'); },      // washing on a line
      (x, y) => { R(x, y, 2, 2, '#f1ead8'); R(x + 3, y + 1, 2, 2, '#8a5a32'); R(x, y - 1, 1, 1, '#c23b2e'); R(x + 4, y, 1, 1, '#c23b2e'); },                                          // hens
      (x, y) => { for (let q = 0; q < 3; q++) { R(x, y - 2 + q * 2, 6, 1, '#6b4f2c'); R(x + 1 + q, y - 3 + q * 2, 1, 1, '#5f9a4a'); R(x + 4 - q, y - 3 + q * 2, 1, 1, '#7fbf6a'); } },      // a kitchen garden
      (x, y) => { R(x, y - 2, 6, 3, '#8a6a3a'); R(x, y - 3, 6, 1, '#a8834a'); R(x + 1, y + 1, 2, 2, '#3a2a1c'); R(x + 4, y + 1, 2, 2, '#3a2a1c'); },                                  // a handcart
      (x, y) => { R(x + 1, y - 6, 1, 8, '#4a3320'); R(x - 1, y - 9, 5, 4, '#4c7f38'); R(x, y - 10, 3, 1, '#69a04a'); R(x, y - 7, 1, 1, '#c23b2e'); },                                // an apple tree
    ];
    if (!skip) { const a = Math.floor(v(11) * P.length) % P.length, b = (a + 1 + Math.floor(v(12) * (P.length - 1))) % P.length; P[a](-15, 2); if (v(13) > 0.25) P[b](11, 3); }
  }
  if (!gone) {                                 // ---- what was added to each since: the light and dark of it, what it is made of, and what moves there ----
    const fl = Math.sin(T * 11 + sd) > 0 ? 1 : 0, wv = Math.sin(T * 5 + sd) > 0 ? 1 : 0;
    const puff = (ox, oy, n) => { for (let i = 0; i < n; i++) { const q = (T * 0.28 + i / n + sd * 0.01) % 1; ctx.globalAlpha = 0.5 * (1 - q); R(ox + Math.round(Math.sin(q * 5 + i) * 2 + q * 4), oy - Math.round(q * 12), 2 + Math.round(q * 2), 2, '#d8d4cc'); } ctx.globalAlpha = 1; };
    const fire = (ox, oy) => { R(ox - 1, oy, 4, 1, '#3a342c'); R(ox, oy - 1 - fl, 2, 2 + fl, '#e2702a'); R(ox + fl, oy - 2 - fl, 1, 1, '#f5c04a'); };
    const eyes = (ox, oy) => { if (Math.sin(T * 0.8 + sd) > -0.3) { R(ox, oy, 1, 1, '#e8c040'); R(ox + 2, oy, 1, 1, '#e8c040'); } };
    const flag = (ox, oy, c) => { R(ox, oy + wv, 3, 3, c); R(ox + 3, oy + 1 - wv, 2, 2, shade(c, 0.85)); };
    // ---- what every site of a kind has in common: how dangerous it is, the country it lies in, the hour, who is there ----
    const reg = wildRegion(s.x, s.y), nightNow = typeof provDark === 'function' ? provDark() : 0, lit2 = nightNow > 0.3;
    const hostile2 = k === 'camp' || k === 'slavers' || k === 'chief' || k === 'bounty', homely2 = ['hamlet', 'healer', 'deserter', 'master', 'merchant'].includes(k) || !['lair', 'camp', 'slavers', 'chief', 'bounty', 'ruin', 'battlefield', 'barrow', 'shrine', 'vow', 'quarry', 'cache', 'herb', 'hermit'].includes(k) && !k.startsWith('errand');
    const glowAt = (ox, oy, r) => provGlow(ctx, s.x + (flip ? -ox : ox), s.y + oy, r, '255,170,80', 0.07);
    const dayK = clamp((0.36 - nightNow) / 0.22, 0, 1), byDay = f => { if (dayK <= 0) return; const was = ctx.globalAlpha; ctx.globalAlpha = was * dayK; f(); ctx.globalAlpha = was; };      // (whoever is about by day: lost in the dusk by degrees, as at the landmarks)
    const fig = (ox, oy, tunic, spear) => { R(ox, oy + 1, 3, 1, 'rgba(0,0,0,.22)'); R(ox, oy - 5, 2, 2, '#d9a57c'); R(ox, oy - 6, 2, 1, '#3a2a1c'); R(ox, oy - 3, 2, 3, tunic); R(ox, oy, 1, 1, '#3a2a1c'); R(ox + 1, oy, 1, 1, '#3a2a1c'); if (spear) { R(ox + 2, oy - 8, 1, 9, '#6b4f2c'); R(ox + 2, oy - 9, 1, 1, '#c1c7cc'); } };
    const beat = (x0, x1, sp) => { const u = (T * sp + sd * 0.13) % 2; return Math.round(x0 + (x1 - x0) * (u < 1 ? u : 2 - u)); };
    // the way in: a track worn to it from the south
    if (!['cache', 'herb'].includes(k) && !k.startsWith('errand')) for (let q = 0; q < 4; q++) R(-1 + Math.round(Math.sin(q * 1.3 + sd) * 2), 6 + q * 2, 3, 1, q % 2 ? 'rgba(170,148,100,.55)' : 'rgba(128,106,66,.5)');
    if (hostile2) {
      // the more dangerous the place, the more it is dug in: a ditch, then stakes set in it, then heads on poles and a second fire
      if (tr >= 2) for (let q = -14; q <= 13; q += 2) R(q, 7 + Math.round(Math.abs(q) * 0.12), 2, 1, 'rgba(40,30,16,.4)');
      if (tr >= 3) for (let q = -13; q <= 12; q += 3) { R(q, 5 + Math.round(Math.abs(q) * 0.12), 1, 3, '#5a4326'); R(q, 5 + Math.round(Math.abs(q) * 0.12), 1, 1, '#94703f'); }
      if (tr >= 4) { for (const px of [-15, 14]) { R(px, -2, 1, 8, '#3a2a1c'); R(px - 1, -4, 3, 2, '#efe8d8'); R(px, -3, 1, 1, '#2a1c14'); } fire(-11, 4); }
      if (tr >= 5) { R(-17, 1, 1, 6, '#3a2a1c'); R(-17, 0, 3, 1, '#3a2a1c'); R(-16, 1, 1, 3, '#8a7a66'); R(16, 0, 1, 7, '#3a2a1c'); R(15, -1, 3, 1, '#3a2a1c'); R(16, 0, 1, 3, '#8a7a66'); }      // and a man hung up at either end, to say whose ground it is
      // a sentry walking his beat in front of it, and at night the fires show a long way
      fig(beat(-12, 9, 0.07), 6, tr >= 4 ? '#7a2a20' : '#6a5a3a', true); if (tr >= 3) fig(beat(10, -10, 0.05), 8, '#5a4a3a', true);
      if (lit2) { glowAt(k === 'bounty' ? -8 : k === 'camp' && tr === 1 ? 2 : k === 'camp' && tr >= 3 ? 6 : k === 'chief' ? 6 : 0, 2, 13); if (tr >= 4) glowAt(-11, 3, 10); }
    } else if (k === 'lair') {
      // the worse the beast, the more it has killed: bones, a carcass, the ground torn
      for (let q = 0; q < tr * 2; q++) R(-13 + Math.floor(v(20 + q) * 26), 4 + Math.floor(v(30 + q) * 4), 1 + Math.floor(v(40 + q) * 2), 1, q % 3 ? '#efe8d8' : '#d8d0bc');
      if (tr >= 3) { R(9, 3, 5, 2, '#7a4a3a'); R(9, 3, 5, 1, '#9a5a4a'); R(13, 2, 2, 1, '#efe8d8'); R(10, 5, 1, 1, '#8a2a20'); for (let q = 0; q < 3; q++) R(-13 + q, 1 + q * 2, 1, 2, '#3d3426'); }
      if (tr >= 4) { R(-14, 4, 3, 2, '#efe8d8'); R(-13, 3, 1, 1, '#efe8d8'); R(-14, 4, 1, 1, '#2a1c14'); const cw = Math.floor(T * 0.5 + sd) % 2; R(11 + cw, 1, 2, 1, '#1c1310'); }
      if (lit2 && (tr === 1 || tr === 3)) { R(-1, tr === 1 ? 1 : 0, 1, 1, '#fff0a0'); R(1, tr === 1 ? 1 : 0, 1, 1, '#fff0a0'); }
    } else if (k === 'ruin' || k === 'battlefield' || k === 'barrow') {
      for (let q = 0; q < 1 + tr; q++) { const fx = -14 + Math.floor(v(50 + q) * 28), fy = 4 + Math.floor(v(60 + q) * 4); R(fx, fy, 3, 2, q % 2 ? '#b5af9b' : '#c9c3ae'); R(fx, fy, 3, 1, '#e4dfcd'); }      // the greater it was, the further its stones lie
      if (tr >= 4) { R(-14, -3, 2, 7, '#c9c3ae'); R(-14, -3, 1, 7, '#e4dfcd'); R(-15, -4, 4, 1, '#d9d2bd'); R(12, -1, 2, 5, '#b5af9b'); R(11, -2, 4, 1, '#c9c3ae'); }
      if (lit2 && k !== 'battlefield' && v(70) > 0.5) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(T * 1.4 + sd); R(-1, 0, 2, 2, '#b8d8ff'); ctx.globalAlpha = 1; }                                             // and after dark, sometimes, a light in it that is not a lamp
    } else if (k === 'shrine' || k === 'vow') {
      if (Math.floor(T * 0.03 + v(71) * 4) % 3 === 0) fig(beat(-10, -5, 0.04), 5, '#f1ead8');      // a priest, some of the time
      if (lit2) glowAt(0, 0, 11);
      for (let q = -9; q <= 8; q += 5) R(q, 6, 3, 1, '#c9c3ae');
    } else if (k === 'quarry') {
      fig(-11, 5, '#7a2a20', true); fig(beat(2, 7, 0.06), 6, '#8a7a66'); for (let q = 0; q < 5; q++) R(-12 + q * 5, 7 + (q % 2), 2, 1, q % 2 ? '#f1ead6' : '#cfc5a8');      // the overseer, a man carrying, and chips everywhere
    } else if (k === 'hermit') {
      R(8, 2, 2, 2, '#d9a57c'); R(8, 4, 3, 2, '#8a7a66'); R(8, 1, 2, 1, '#c9c2b2'); for (let q = 0; q < 3; q++) R(-11 + q * 2, 4 + (q % 2), 1, 2, '#5f9a4a'); if (lit2) glowAt(-1, 1, 8);      // the man himself, sat outside; a few herbs he grows
    } else if (homely2) {
      // people who live there: a fence round the back of it, somebody about by day, the window lit at night
      for (const px of [-14, -12, -10, 10, 12, 14]) R(px, -3 + Math.abs(Math.abs(px) - 12), 1, 4, '#6b4f2c'); R(-14, -1, 5, 1, '#8a6a3a'); R(10, -1, 5, 1, '#8a6a3a');
      byDay(() => { fig(beat(-11, -5, 0.05), 7, ['#8a6a4a', '#5a6a8a', '#8a4a3a', '#b8a888'][Math.floor(v(72) * 4)]); if (k === 'hamlet') fig(beat(11, 6, 0.04), 8, '#b8703c'); });
      if (lit2) { R(k === 'hamlet' ? -8 : -3, k === 'hamlet' ? 1 : 1, 1, 1, '#f5c04a'); if (k === 'hamlet') R(2, 2, 1, 1, '#f5c04a'); glowAt(k === 'hamlet' ? -5 : 0, 1, 9); }
      if (k === 'merchant') { fig(-9, 5, '#7a2a8a'); R(2, 3, 2, 2, '#c9a21e'); R(5, 4, 2, 1, '#b93a2e'); }
    }
    // ---- more of the place the greater it is: tents beyond the first, cots beyond the two, columns beyond the wall ----
    if (k === 'camp' || k === 'slavers' || k === 'chief') {
      const c3 = ['#b8a880', '#a89868', '#9a8a70'][sd % 3];
      if (tr >= 2) tent(-22, 5, c3); if (tr >= 3) tent(22, 6, shade(c3, 0.92)); if (tr >= 4) { tent(-28, 1, shade(c3, 0.86)); R(26, -3, 6, 5, '#6a5a44'); R(25, -5, 8, 2, '#4a4038'); R(28, -1, 2, 3, '#1a1410'); }      // and at the last a store, built to stay
      if (tr >= 5) { tent(30, 6, c3); R(-34, 2, 1, 6, '#3a2a1c'); R(-35, 0, 3, 2, '#efe8d8'); }
      for (let q = 0, n = Math.min(3, tr - 1); q < n; q++) { const hx = 17 + q * 7 - (tr >= 3 ? 34 + q * 14 : 0), hy = 9 + (q % 2), c = ['#6f5a48', '#8a6a4a', '#b8a890'][q % 3], tl = Math.sin(T * 3 + q + sd) > 0.5 ? 1 : 0; R(hx - 1, hy + 3, 7, 1, 'rgba(0,0,0,.2)'); R(hx, hy, 5, 3, c); R(hx + 4, hy - 2, 2, 3, c); R(hx - 1, hy + tl, 1, 2, '#3a2a22'); R(hx + 1, hy + 3, 1, 1, '#3a2a22'); R(hx + 3, hy + 3, 1, 1, '#3a2a22'); }      // their horses, picketed: one for every rank of danger past the first
    } else if (k === 'hamlet') {
      if (v(160) > 0.3) hut(-20, 4); if (v(161) > 0.45) hut(21, 5); if (v(162) > 0.6) hut(-12, -8);
      const tl = Math.sin(T * 2.5 + sd) > 0.5 ? 1 : 0; R(14, 8, 6, 3, '#c9b890'); R(19, 6, 3, 3, '#c9b890'); R(13, 8 + tl, 1, 2, '#8a7a5a'); R(15, 11, 1, 1, '#3a2a1c'); R(18, 11, 1, 1, '#3a2a1c'); R(16, 8, 2, 2, '#f1ead8');      // a cow, in the lane
      const dg = beat(-8, 0, 0.09); R(dg, 9, 3, 2, '#7a6a52'); R(dg + 3, 8, 1, 2, '#7a6a52');
    } else if (k === 'ruin') {
      if (tr >= 2) { R(-20, -2, 2, 7, '#c9c3ae'); R(-20, -2, 1, 7, '#e4dfcd'); R(-21, -3, 4, 1, '#d9d2bd'); }
      if (tr >= 3) { R(18, -5, 2, 10, '#c9c3ae'); R(18, -5, 1, 10, '#e4dfcd'); R(17, -6, 4, 1, '#d9d2bd'); R(22, 3, 6, 2, '#b5af9b'); R(22, 3, 6, 1, '#d9d2bd'); }
      if (tr >= 4) { R(-26, 0, 2, 5, '#b5af9b'); R(-27, -1, 4, 1, '#c9c3ae'); R(-24, -4, 8, 1, '#c9c3ae'); R(-24, -4, 8, 1, '#c9c3ae'); R(24, -8, 2, 13, '#d9d2bd'); R(24, -8, 1, 13, '#f0ead8'); R(18, -9, 9, 2, '#c9c3ae'); R(18, -9, 9, 1, '#e4dfcd'); }      // a second range of columns, with its beam still across two of them
    } else if (k === 'shrine' || k === 'vow') {
      const hp = Math.floor(T * 0.8 + sd) % 3; R(-4 + hp * 3, -9, 1, 1, '#f4f4f0'); R(2 - hp, -9, 1, 1, '#f4f4f0'); R(-16, 3, 1, 5, '#4a3320'); R(-18, -1, 5, 5, '#3f6844'); R(-17, -3, 3, 2, '#2f5234'); R(15, 4, 1, 4, '#4a3320'); R(13, 0, 5, 5, '#3f6844'); R(14, -2, 3, 2, '#2f5234');      // doves on its roof, a dark tree to either side
    } else if (k === 'lair') {
      if (tr <= 2 && Math.sin(T * 0.5 + sd) > 0) { R(3, 2, 3, 2, tr === 1 ? '#8a8a8e' : '#5a4a34'); R(6, 1, 2, 2, tr === 1 ? '#8a8a8e' : '#5a4a34'); R(7, 1, 1, 1, '#1a1410'); }      // the young of it, out in front, some of the time
    } else if (homely2) {
      const tl = Math.sin(T * 7 + sd) > 0 ? 1 : 0; R(-8, 6, 3, 2, '#7a6a52'); R(-5, 5, 2, 2, '#7a6a52'); R(-9, 5 + tl, 1, 2, '#7a6a52');                                              // a dog by the door
      R(16, 6, 4, 2, '#e8e2d2'); R(19, 5, 2, 2, '#e8e2d2'); R(16, 8, 1, 1, '#3a2a1c'); R(19, 8, 1, 1, '#3a2a1c'); R(20, 4, 1, 1, '#8a8478');                                           // a goat on a tether
    }
    // ---- twenty passes on: the beast itself, what a camp holds, who trades, what walks ----
    if (k === 'lair') {
      // rock piled about it, more of it the worse the beast
      for (let q = 0; q < tr; q++) { const bx = (q % 2 ? 17 : -22) + (q >> 1) * (q % 2 ? 5 : -5), by = 3 + (q % 3); R(bx, by + 3, 6, 1, 'rgba(0,0,0,.2)'); R(bx, by, 5, 3, '#8a8478'); R(bx + 1, by - 1, 3, 1, '#a39c88'); R(bx, by, 2, 1, '#b5ae9a'); R(bx + 3, by + 1, 2, 2, '#6a6352'); }
      // and the beast, out in front of its den for part of every while: wolf, boar, bear, lion
      const out = Math.sin(T * 0.11 + sd) > -0.25;
      if (out) { const bx = beat(-15, 13, 0.045), dirR = ((T * 0.045 + sd * 0.13) % 2) < 1, c = tr === 1 ? '#77777a' : tr === 2 ? '#5a4a34' : tr === 3 ? '#4a3a2c' : '#c9a05a', big = tr >= 3 ? 1 : 0, st = Math.sin(T * 6) > 0 ? 1 : 0, by = 9;
        R(bx - 1, by + 3 + big, 8 + big * 2, 1, 'rgba(0,0,0,.25)'); R(bx, by - big, 6 + big * 2, 3 + big, c); R(dirR ? bx + 5 + big * 2 : bx - 3, by - 1 - big, 3, 3, shade(c, 1.1)); R(dirR ? bx + 7 + big * 2 : bx - 3, by - big, 1, 1, '#1a1410');
        R(bx + 1, by + 3, 1, 1 + st, shade(c, 0.7)); R(bx + 4 + big, by + 3, 1, 2 - st, shade(c, 0.7)); R(dirR ? bx - 1 : bx + 6 + big * 2, by - big + (tr >= 4 ? -1 : 0), 1, 2, shade(c, 0.8));
        if (tr >= 4) R(dirR ? bx + 4 + big * 2 : bx - 2, by - 2 - big, 3, 2, '#a8803c'); if (tr === 2) { R(dirR ? bx + 8 : bx - 4, by, 1, 1, '#efe8d8'); }      // a mane; tusks
      }
    } else if (hostile2) {
      if (lit2) { const tx3 = beat(-12, 9, 0.07); R(tx3 + 3, 0 - fl, 1, 2 + fl, '#f5c04a'); glowAt(tx3 + 3, 1, 7); }                                              // the sentry carries a torch at night
      if (k === 'slavers') { R(19, 4, 10, 6, '#5a4326'); for (let q = 0; q < 10; q += 2) R(19 + q, 4, 1, 6, '#2a1d12'); R(19, 4, 10, 1, '#7a5a34'); R(20, 10, 3, 3, '#3a2a1c'); R(26, 10, 3, 3, '#3a2a1c'); R(22, 6, 1, 2, '#d9a57c'); R(25, 7, 1, 2, '#d9a57c'); }      // the cage wagon, with two more in it
      if (k === 'chief') { R(-3, -6, 6, 2, '#c9a21e'); R(-2, -7, 4, 1, '#e8c040'); R(12, 4, 4, 3, '#6b4526'); R(12, 4, 4, 1, '#b98a34'); R(13, 5, 1, 1, '#e8b545'); }       // gilt over his gate, and what he has taken
      if (k === 'bounty') { for (let q = 0; q < 3; q++) R(9 + q * 2 - (q === 2 ? 3 : 0), 5 - (q === 2 ? 2 : 0), 2, 2, '#efe8d8'); R(-12, 1, 1, 8, '#5a4326'); R(-14, 1, 5, 3, '#d8c9a0'); R(-13, 2, 3, 1, '#8a2a20'); }      // skulls, and the notice of what is offered for him
    } else if (k === 'quarry') {
      const cg = beat(-9, 3, 0.03); for (let q = 0; q < 3; q++) { fig(cg + q * 4, 9, '#8a7a66'); if (q) R(cg + q * 4 - 2, 8, 2, 1, '#3a3a3a'); } R(12, 6, 7, 4, '#6b4f2c'); R(13, 3, 5, 3, '#f1ead6'); R(13, 3, 5, 1, '#ffffff'); R(13, 10, 2, 2, '#3a2a1c'); R(17, 10, 2, 2, '#3a2a1c');      // men in a chain, and a wagon loaded
    } else if (k === 'merchant') {
      R(8, 6, 9, 4, '#8a2a20'); R(8, 6, 9, 1, '#b93a2e'); for (let q = 0; q < 4; q++) R(9 + q * 2, 7 + (q % 2), 1, 1, ['#e8b545', '#f1ead8', '#3f7a5a', '#c9a21e'][q]); byDay(() => { fig(beat(18, 13, 0.03), 10, '#5a6a8a'); fig(6, 11, '#8a6a4a'); });      // his goods laid out on a cloth, and somebody looking
    } else if (k === 'healer') {
      for (let r0 = 0; r0 < 3; r0++) { R(11, 3 + r0 * 2, 9, 1, '#6b4f2c'); for (let q = 0; q < 9; q += 2) R(11 + q + (r0 % 2), 2 + r0 * 2, 1, 1, ['#7fbf6a', '#c9e8a0', '#b9a0e0', '#f2e6a0'][(q + r0) % 4]); } R(-16, -3, 1, 9, '#6b4f2c'); R(-10, -3, 1, 9, '#6b4f2c'); R(-16, -2, 7, 1, '#6b4f2c'); for (let q = 0; q < 3; q++) R(-15 + q * 2, -1, 1, 3, q % 2 ? '#7fbf6a' : '#5f9a4a');      // her beds of simples, and a rack of them drying
    } else if (k === 'deserter') {
      R(-16, -4, 1, 11, '#6b4f2c'); R(-17, -1, 3, 4, '#a8261c'); R(-17, -1, 3, 1, '#c9a21e'); R(-17, -5, 3, 1, '#6b4f2c'); R(13, 2, 1, 7, '#c1c7cc'); R(12, 3, 3, 1, '#8a6a3a'); R(15, 6, 4, 3, '#8f8a84'); R(15, 6, 4, 1, '#c1c7cc');      // the post he still practises at, his sword in the ground, his helmet on a stone
    } else if (k === 'master') {
      for (let q = 0; q < 4; q++) { R(-21 + q * 3, 3, 2, 3, '#d9b060'); R(-21 + q * 3, 4, 2, 1, '#b89040'); R(-21 + q * 3, 2, 2, 1, '#e6c478'); } R(-22, 6, 13, 1, '#7a5a34'); for (let q = 0; q < 6; q++) R(-20 + q * 2, 8 + (q % 2), 1, 1, q % 2 ? '#b9a0e0' : '#f2e6a0');      // a second row of skeps, and what the bees work
    } else if (k === 'hermit') {
      for (let q = 0; q < 4; q++) R(-15 + (q % 2), 6 - q * 2, 4 - (q > 1 ? 1 : 0), 2, q % 2 ? '#8a8478' : '#a39c88'); R(-17, 5, 1, 4, '#5f9a4a'); R(13, 5, 3, 2, '#d8c9a0'); R(13, 5, 3, 1, '#f1ead8');      // a cairn he builds a stone at a time, and what he is reading
    } else if (k === 'cache') {
      const tw = Math.floor(T * 3 + sd) % 5; if (tw < 2) { R(-1 + tw * 2, -1 + tw, 1, 1, '#fff0b0'); R(-2 + tw * 2, -1 + tw, 3, 1, 'rgba(255,240,176,.4)'); }      // something in it catching the light
    } else if (k === 'herb') {
      for (let q = 0; q < 2; q++) { const an = T * 1.5 + q * 3 + sd; R(Math.round(Math.cos(an) * 6), -4 + Math.round(Math.sin(an * 1.3) * 3), 1, 1, q ? '#f4f4f0' : '#e8c040'); }
    } else if (k === 'shrine' || k === 'vow') {
      if (k === 'vow') { R(-20, -2, 1, 9, '#4a3320'); R(-22, -6, 5, 5, '#4c7f38'); for (let q = 0; q < 4; q++) R(-22 + q, -3 + (q % 2) + (wv && q % 2 ? 1 : 0), 1, 2, ['#c23b2e', '#f1ead8', '#c9a21e', '#2f6db8'][q]); }      // a tree hung with what people have promised
    }
    if (lit2 && (k === 'battlefield' || k === 'barrow' || (k === 'ruin' && tr >= 3))) { const u = (T * 0.05 + sd) % 2, f = u < 1 ? u : 2 - u, gx = -10 + Math.round(f * 20); ctx.globalAlpha = 0.2 + 0.14 * Math.sin(T * 1.7 + sd); R(gx, -2, 2, 2, '#dfeaff'); R(gx - 1, 0, 4, 4, '#cfe0ff'); R(gx, 4, 2, 2, '#b8ccf0'); ctx.globalAlpha = 1; }      // and in the old places, at night, the dead
    if (wildTile(s.x, s.y) === T_FOREST) for (const [sx2, sy2] of [[-19, 7], [17, 9], [-14, -7], [24, -2]]) { R(sx2, sy2, 3, 2, '#6b4f2c'); R(sx2, sy2, 3, 1, '#c9a763'); }      // in a wood: the stumps of what was cut to make room
    // the country it lies in shows on it
    if (reg === 'The High Fells') { for (let q = 0; q < 6; q++) R(-9 + Math.floor(v(80 + q) * 18), -9 + Math.floor(v(86 + q) * 3), 2 + Math.floor(v(92 + q) * 2), 1, '#f4f6fa'); R(-13, 5, 4, 1, '#f4f6fa'); R(9, 6, 5, 1, '#e2e8f0'); }                 // snow lying on it
    else if (reg === 'Blackmere') { R(-15, 5, 6, 2, '#2e4842'); R(-14, 5, 4, 1, '#48686a'); R(10, 6, 5, 2, '#2e4842'); for (const rx of [-16, -12, 13, 16]) { R(rx, 1, 1, 5, '#8a9a4a'); R(rx, 0, 1, 1, '#5a4326'); } }                                  // standing water and reeds
    else if (reg === 'The Salt Shore') { for (let q = 0; q < 4; q++) R(-13 + Math.floor(v(98 + q) * 26), 5 + Math.floor(v(102 + q) * 3), 2, 1, q % 2 ? '#f0e2b4' : '#f8f4ea'); R(12, 3, 1, 4, '#6f8a4a'); R(11, 2, 3, 1, '#8aa85a'); }                  // sand blown against it, sea-grass
    else if (reg === 'Greywood') { for (let q = 0; q < 5; q++) R(-9 + Math.floor(v(106 + q) * 18), -6 + Math.floor(v(111 + q) * 9), 2, 1, q % 2 ? '#6f8a5a' : '#5a7248'); R(-13, 4, 1, 2, '#4f8a3a'); R(-14, 3, 1, 1, '#6faa4e'); R(12, 5, 1, 2, '#4f8a3a'); }      // moss on it, fern at its foot
    else if (reg === 'The Quarry Hills') { for (let q = 0; q < 5; q++) R(-13 + Math.floor(v(116 + q) * 26), 5 + Math.floor(v(121 + q) * 3), 2, 1, q % 2 ? '#e2d9c0' : '#b9ae90'); }
    else if (reg === 'The Barrow Downs') { for (let q = 0; q < 6; q++) R(-14 + Math.floor(v(126 + q) * 28), 4 + Math.floor(v(132 + q) * 4), 1, 1, q % 2 ? '#b070c0' : '#c890d0'); }
    else if (reg === 'The Long Meadows') { for (let q = 0; q < 6; q++) R(-14 + Math.floor(v(138 + q) * 28), 4 + Math.floor(v(144 + q) * 4), 1, 1, ['#f2e6a0', '#f4f4f0', '#e8a0c0'][q % 3]); }
    if (k === 'lair') {
      if (tr === 1) { R(-7, -2, 14, 1, '#a39468'); R(3, -1, 4, 5, 'rgba(0,0,0,.16)'); R(-3, -2, 1, 3, '#5a4a34'); R(1, -2, 1, 2, '#5a4a34'); eyes(-1, 1); R(-9, 2, 3, 2, '#6f8a4a'); R(-8, 1, 1, 1, '#8aa85a'); R(7, 1, 3, 2, '#5f7a3e'); }      // roots over the mouth of it, and something looking out
      else if (tr === 2) { R(-6, 0, 12, 1, '#4a3f2c'); R(-2, 2, 4, 1, '#6a5a3a'); for (const rx of [-9, -7, 7]) R(rx + wv, -6, 1, 2, '#aaba6a'); R(-4, 1, 2, 1, '#7a5a3a'); R(0, 2, 3, 1, '#3a2e20'); R(5, 0, 2, 1, '#8a9a4a'); }                // the wallow churned, and the rushes moving
      else if (tr === 3) { R(-8, -6, 2, 11, '#928a76'); R(4, -6, 4, 11, 'rgba(0,0,0,.2)'); R(-7, -8, 13, 1, '#a8a290'); R(-5, -10, 8, 1, '#a8a290'); R(-6, -5, 3, 1, '#6f8a4a'); R(2, -9, 3, 1, '#6f8a4a'); eyes(-1, 0); R(-4, 4, 8, 1, '#3a342c'); R(7, 3, 2, 2, '#8f8a78'); }      // a cave: the dark side of the rock, moss, and eyes in it
      else if (tr === 4) { R(-9, 4, 18, 1, '#77705f'); R(4, -3, 5, 3, 'rgba(0,0,0,.14)'); R(-7, -3, 12, 1, '#c2bba6'); R(-6 - wv, -5, 2, 1, '#a8803c'); R(4, -6, 1, 1, '#2a1c14'); R(-8, 1, 3, 1, '#6f8a4a'); R(1, 2, 4, 1, '#8a2a20'); }           // the ledge in the sun, the tail flicking, and what was eaten there
      else { R(-8, 1, 16, 1, 'rgba(60,10,10,.3)'); const hp = Math.floor(T * 0.6 + sd) % 3; R(-5 + hp * 4, -7, 2, 1, '#1c1310'); R(-3 + hp * 4, -7, 1, 1, '#1c1310'); R(-9, 3, 4, 1, '#e0d8c4'); R(4, 4, 5, 1, '#e0d8c4'); R(-1, -6, 1, 2, '#ffffff'); }      // crows going from rib to rib
    }
    else if (k === 'camp') {
      if (tr === 1) { fire(2, 3); puff(2, 0, 2); R(-7, 3, 5, 1, '#8a7a5a'); R(-6, -3, 1, 6, '#5a4326'); R(6, 2, 2, 2, '#7a5a34'); }
      else if (tr === 2) { fire(0, 3); puff(0, 0, 2); R(-1, 0, 2, 4, 'rgba(0,0,0,.14)'); R(7, 1, 2, 4, 'rgba(0,0,0,.14)'); R(-9, 3, 3, 2, '#7a5a34'); R(-9, 3, 3, 1, '#94703f'); }
      else if (tr === 3) { for (let q = -9; q <= 8; q += 4) R(q + 1, -2, 1, 6, '#4a3620'); R(-9, 3, 18, 1, '#4a3620'); flag(5, -8, '#7a2a20'); R(-3, -2, 6, 1, '#8a6a3a'); fire(6, 2); puff(-5, -6, 2); }                                             // the stakes of the stockade, the bar over its gate, their colours
      else if (tr === 4) { R(5, -5, 4, 10, 'rgba(0,0,0,.16)'); for (let q = -8; q < 9; q += 3) R(q, -1, 2, 1, '#77684a'); R(-9, 4, 18, 1, '#5e5038'); flag(1, -13, '#8a2a20'); R(-4, 1, 1, 2 + fl, '#f5c04a'); R(3, 1, 1, 2 + fl, '#f5c04a'); puff(5, -4, 2); }      // a stone hold: its courses, torches by the gate
      else { R(1, -12, 3, 12, 'rgba(0,0,0,.18)'); R(-4, -8, 8, 1, '#857a68'); R(-4, -4, 8, 1, '#4a4038'); R(-2, -9, 1, 2, fl ? '#f5c04a' : '#e2702a'); R(1, -9, 1, 2, '#f5c04a'); flag(-1, -18, '#1c1310'); R(-1, -18, 1, 5, '#3a2a1c'); for (let q = -10; q < 10; q += 3) R(q, -1, 2, 1, '#4a3c2e'); puff(-7, -4, 2); }      // the keep: lit windows, a black flag
    }
    else if (k === 'slavers') { fire(0, 3); puff(0, 0, 2); flag(8, -8, '#8a2a20'); R(-10, -3, 7, 1, '#3a2a1c'); R(-10, 3, 7, 1, '#3a2a1c'); for (const [hx, hy] of [[-9, 0], [-7, 1], [-5, 0]]) { R(hx, hy, 1, 1, '#d9a57c'); R(hx, hy + 1, 1, 2, '#8a7a66'); } R(-1, 0, 2, 4, 'rgba(0,0,0,.14)'); }      // the pen, with people in it
    else if (k === 'chief') { for (let i = -8; i <= 7; i += 3) R(i + 1, -3, 1, 7, '#4a3620'); R(-8, 3, 17, 1, '#4a3620'); flag(0, -11, '#8a2a20'); R(-4, -2, 8, 1, '#8a6a3a'); R(-10, -6, 1, 8, '#3a2a1c'); R(-11, -8, 3, 2, '#efe8d8'); R(9, -6, 1, 8, '#3a2a1c'); R(8, -8, 3, 2, '#efe8d8'); fire(6, 3); puff(-5, -6, 2); }      // skulls on poles either side of his gate
    else if (k === 'bounty') { flag(5, -8, '#c23b2e'); fire(-8, 4); R(-4, 0, 2, 4, 'rgba(0,0,0,.14)'); }
    else if (k === 'ruin') {
      R(3, -5, 4, 9, 'rgba(0,0,0,.12)'); R(-9, 3, 4, 1, '#b5af9b'); R(6, 4, 4, 1, '#a39c88'); R(-8, 1, 2, 2, '#5f8f3a'); R(-7, 0, 1, 1, '#7aa84a');
      if (tr >= 3) { R(-6, -3, 1, 6, '#b5af9b'); R(4, -3, 1, 6, '#8f8876'); R(-5, 1, 2, 1, '#6f8a4a'); R(-3, -4, 6, 1, '#8f8876'); }
      if (tr >= 4) { R(-9, 4, 18, 1, '#b5af9b'); R(-8, 5, 16, 1, '#8f8876'); R(-1, -1, 1, 1, '#e8b545'); }
      const bat = (T * 0.5 + sd) % 6; if (bat < 1) R(-2 + Math.round(bat * 14), -9 - Math.round(Math.sin(bat * 9) * 2), 2, 1, '#1c1310');      // something flying out of it now and then
    }
    else if (k === 'battlefield') { flag(0, -10, '#7e241c'); R(-8, 3, 4, 1, '#efe8d8'); R(4, 4, 3, 1, '#c1c7cc'); R(-3, 3, 1, 2, '#5a4326'); const hp = Math.floor(T * 0.5 + sd) % 2; R(6 + hp * 2, -5, 2, 1, '#1c1310'); R(-6, -8, 2, 1, '#1c1310'); }
    else if (k === 'barrow') { for (let i = 1; i < 6; i += 2) R(-7 + i, -1 - i, 6, 1, '#86a85a'); R(4, -4, 4, 4, 'rgba(0,0,0,.14)'); R(-3, -1, 1, 4, '#c9c3ae'); R(2, -1, 1, 4, '#8f8876'); R(-5, -4, 1, 1, '#f4f4f0'); R(5, -2, 1, 1, '#f2e6a0'); R(-1, -8, 2, 3, '#a8a290'); R(-1, -8, 1, 3, '#cfc9b6'); }
    else if (k === 'shrine' || k === 'vow') { R(-7, 3, 14, 1, '#b5af9b'); R(-6, -7, 12, 1, '#f0ead8'); R(3, -5, 3, 6, 'rgba(0,0,0,.10)'); R(-1, -1 - fl, 2, 1 + fl, '#f5c04a'); R(-8, 1, 2, 3, '#b8703c'); R(-8, 1, 2, 1, '#d08a54'); R(7, 2, 2, 2, '#b8703c'); R(-4, 4, 2, 1, '#c23b2e'); R(2, 4, 2, 1, '#f2e6a0'); }      // the lamp alight, jars and flowers left on the step
    else if (k === 'hamlet') { puff(-5, -6, 2); R(-2, -1, 2, 4, 'rgba(0,0,0,.12)'); R(8, 0, 2, 4, 'rgba(0,0,0,.12)'); const pk = Math.sin(T * 6 + sd) > 0 ? 1 : 0; R(-1, 5 + pk, 1, 1, '#f1ead8'); R(2, 5 + (1 - pk), 1, 1, '#8a5a32'); R(-1, 4, 1, 1, '#c23b2e'); R(-9, 4, 4, 1, '#6f9a48'); R(6, 5, 4, 1, '#6f9a48'); }      // a hearth lit, hens in the lane
    else if (k === 'merchant') { R(-4, -5, 1, 3, '#f1ead8'); R(-2, -5, 1, 3, '#f1ead8'); R(0, -5, 1, 3, '#f1ead8'); R(-7 + wv, -5, 1, 1, '#6f5a48'); flag(6, -9, '#c9a21e'); R(6, -9, 1, 10, '#5a4326'); R(-1, 3, 3, 2, '#b8703c'); R(3, 3, 2, 2, '#7a5a34'); }      // the awning in stripes, the mule's ear, his pennant
    else if (k === 'quarry') { const hit = Math.sin(T * 4.5 + sd) > 0.3; R(-4, hit ? 0 : -2, 1, 2, '#8f8a84'); if (hit) R(-2, -1, 1, 1, '#ffffff'); for (let i = 0; i < 2; i++) { const q = (T * 0.2 + i / 2) % 1; ctx.globalAlpha = 0.3 * (1 - q); R(-3 + i * 5, 0 - Math.round(q * 8), 3, 2, '#f4f0e4'); } ctx.globalAlpha = 1; }
    else if (k === 'cache') { R(-5, 3, 10, 2, '#7a5a34'); R(-5, 3, 10, 1, '#94703f'); R(-2, 1, 4, 2, '#8a8478'); R(-2, 1, 4, 1, '#a39c88'); R(6, -4, 1, 8, '#6b4f2c'); R(5, 3, 3, 2, '#8f8a84'); }      // turned earth, a stone set on it, and a spade left standing
    else if (k === 'herb') { R(-5 + wv, -6, 2, 1, '#9fd88a'); R(2 - wv, -7, 2, 1, '#9fd88a'); R(-6, 3, 3, 2, '#5f9a4a'); R(4, 2, 3, 2, '#5f9a4a'); R(-5, 2, 1, 1, '#e8a0c0'); R(5, 1, 1, 1, '#f2e6a0'); R(-1, -9, 2, 1, '#e8f4c8'); }
    else if (k === 'hermit') { R(3, -3, 3, 7, 'rgba(0,0,0,.16)'); R(-5, -5, 9, 1, '#b5ae9a'); R(-1, 1, 1, 1 + fl, '#f5c04a'); R(-7, -4, 2, 1, '#6f8a4a'); R(7, -7, 2, 1, '#1c1310'); R(-9, 4, 3, 1, '#6f9a48'); }      // a light in the cell, a bird on his staff
    else if (k === 'deserter') { puff(1, -6, 2); flag(7, -4, '#8a2a20'); R(2, -1, 2, 4, 'rgba(0,0,0,.12)'); R(-8, 2, 3, 1, '#c9a763'); }
    else if (k === 'master') { puff(1, -6, 2); for (let q = 0; q < 4; q++) { const an = T * (2 + q % 3) + q * 1.7 + sd; R(9 + Math.round(Math.cos(an) * 4), -1 + Math.round(Math.sin(an * 1.3) * 3), 1, 1, q % 2 ? '#2a1c14' : '#e8c040'); } R(2, -1, 2, 4, 'rgba(0,0,0,.12)'); }
    else if (k === 'healer') { R(2, -1, 2, 4, 'rgba(0,0,0,.12)'); R(-3, -8, 1, 3, '#7fbf6a'); R(-1, -8, 1, 2, '#c9e8a0'); R(1, -8, 1, 3, '#5f9a4a'); R(-10, 2, 9, 1, '#6b4f2c'); }      // bundles hung under the eaves to dry
    else if (!k.startsWith('errand')) { puff(1, -6, 2); R(2, -1, 2, 4, 'rgba(0,0,0,.12)'); }
  }
  if (done && !gone) {                         // been to, and still standing: a small gold mark beside it, and whatever the visit left behind
    const P = (ox, oy, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(s.x + ox), Math.round(s.y + oy), w, hh); };
    if (k === 'ruin') { P(-3, 5, 6, 2, '#3a2a1c'); P(-2, 5, 4, 1, '#1c1310'); P(4, 5, 3, 2, '#8a7450'); P(5, 4, 1, 1, '#a08860'); }                          // the hole the men dug, and the spoil beside it
    else if (k === 'cache') { P(-3, 2, 7, 3, '#3a2a1c'); P(-2, 2, 5, 1, '#1c1310'); P(-6, 3, 3, 2, '#8a7450'); P(4, 3, 3, 2, '#8a7450'); P(1, 0, 1, 3, '#6b4f2c'); }      // dug, the spade left standing
    else if (k === 'herb') { for (let q = 0; q < 4; q++) P(-4 + q * 3, 2, 1, 2, '#8a9a52'); }                                                             // cut stalks
    const mx = 12, my = -3;                                                                                                                               // the mark: a gold tick on a dark tablet
    P(mx - 1, my - 1, 9, 8, 'rgba(18,12,8,.62)'); P(mx - 1, my - 1, 9, 1, 'rgba(232,181,69,.55)');
    for (const [dx, dy] of [[1, 3], [2, 4], [3, 5], [4, 4], [5, 3], [6, 2]]) { P(mx + dx - 1, my + dy - 1, 1, 2, '#e8b545'); }
    P(mx + 5, my + 1, 1, 1, '#fff0b0');
  }
  if (gone) {                                  // laid waste: nobody there, the fire cold, and the grass already coming up through it
    const G2 = (ox, oy, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(s.x + (flip ? -ox - w : ox)), Math.round(s.y + oy), w, hh); };
    const age = typeof wildMap === 'function' && G && G.dynasty && wildMap().done[s.id] ? G.day - wildMap().done[s.id] : 99;
    if (age <= 3 && k !== 'lair' && k !== 'battlefield') {                                                                                                 // it smokes for some days after, and glows the first night
      const g0 = prov.gustNow || 0, bl = Math.min(1, g0 * 0.5 + provWind(s.x, s.y, T, g0) * (0.35 + 0.5 * g0));      // (its smoke goes flat downwind, as the smoke of the chimneys does)
      for (let i = 0; i < 3; i++) { const q = (T * 0.22 + i / 3 + sd * 0.1) % 1, a = (0.34 * (1 - q) * (1 - age / 5) * (1 - 0.3 * bl)).toFixed(3); G2(-3 + i * 3 + Math.round(Math.sin(T * 0.8 + i * 2) * 2 * q * (1 - 0.6 * bl)) + (flip ? -1 : 1) * Math.round(q * 28 * bl), -3 - Math.round(q * (15 - 9 * bl)), 3 + Math.round(q * 2), 2, 'rgba(74,70,66,' + a + ')'); }
      if (age <= 1) for (let i = 0; i < 3; i++) if (Math.sin(T * 6 + i * 2.1 + sd) > 0.2) G2(-5 + i * 4, 3 + (i % 2), 1, 1, i % 2 ? '#e2702a' : '#f5c04a');
    }
    for (let q = 0; q < 7; q++) { const gx = -12 + Math.floor(v(150 + q) * 24), gy = -2 + Math.floor(v(157 + q) * 8); G2(gx, gy, 1, 2, '#6b8f3e'); G2(gx + 1, gy, 1, 1, '#8aa85a'); }
    G2(-9, 4, 2, 1, '#f2e6a0'); G2(7, 3, 1, 1, '#e8a0c0'); G2(1, 3, 3, 1, '#3a342c'); G2(2, 2, 1, 1, '#6a645c');
    const cw = Math.floor(T * 0.4 + sd) % 3; G2(-5 + cw * 4, -8, 2, 1, '#1c1310'); G2(-3 + cw * 4, -8, 1, 1, '#1c1310');
    if (k === 'camp' || k === 'slavers' || k === 'chief' || k === 'bounty') { for (let dy = -3; dy <= 3; dy++) { const w = Math.round(13 * Math.sqrt(1 - (dy * dy) / 12)); G2(-w, 4 + dy, w * 2, 1, 'rgba(24,18,14,.3)'); } for (const [bx, d] of [[-9, 1], [6, -1], [-2, 1]]) for (let q = 0; q < 6; q++) G2(bx + q * d, 3 - q, 1, 2, '#1c1612'); G2(-12, 5, 4, 1, '#8a8478'); G2(8, 6, 3, 1, '#b5aea4'); }      // burnt: the poles of the tents, black, and ash
    else if (k === 'lair') { G2(-6, 5, 9, 2, '#8a7a66'); for (let q = 0; q < 4; q++) G2(-5 + q * 2, 2, 1, 3, '#efe8d8'); G2(3, 4, 3, 2, '#efe8d8'); G2(4, 5, 1, 1, '#1a1410'); }      // what is left of the beast
  }
}

// The season over the country (the map itself is painted once, in spring green): a wash of the season's colour over
// the land in view, and something lying on it: leaves in the woods in autumn, snow on the high ground in winter and
// frost on the low; and snow lying everywhere while it is falling. Drawn under the fog and under everything that moves.
function provSeason(ctx, x0, y0, w, h, step, wx) {
  const se = typeof sceneSeason === 'function' ? sceneSeason() : 0, white = (wx && wx.white) || 0;
  if (!se && !white) return;
  // The season is in the land itself now (provLand paints it so), and close to there is no wash of colour laid over the
  // country for it: only what lies on the ground, leaves and frost, and the snow when there is snow. The chart of the
  // whole province (step 14 and over) is not painted by the season, and still takes its colour here.
  if (step >= 14) { ctx.fillStyle = se === 1 ? 'rgba(214,196,96,.07)' : se === 2 ? 'rgba(190,118,36,.17)' : se === 3 ? 'rgba(232,238,244,.26)' : 'rgba(0,0,0,0)'; ctx.fillRect(x0, y0, w, h); }
  if (white > 0 && !(step < 14 && se === 3 && prov.snowLie && prov.landSe === 3)) { ctx.fillStyle = 'rgba(244,248,252,' + (0.3 * white).toFixed(3) + ')'; ctx.fillRect(x0, y0, w, h); }      // (close to, the snow lies where snow would: prov.snowLie, laid in drawProvince. This is for the chart, and for a land not yet painted for winter.)
  if (se < 2) return;
  for (let y = Math.floor(y0 / step) * step; y < y0 + h; y += step) for (let x = Math.floor(x0 / step) * step; x < x0 + w; x += step) {
    const v = wildHash(x, y, 1700), k = wildTile(x, y), px = x + Math.floor(v * 97) % step, py = y + Math.floor(v * 53) % step;
    if (se === 2) { if (k === T_FOREST ? v > 0.3 : (k === T_GRASS || k === T_MEADOW) && v > 0.9) { ctx.fillStyle = ['#c9822e', '#a8562a', '#d9a23a'][Math.floor(v * 30) % 3]; ctx.fillRect(px, py, k === T_FOREST ? 2 : 1, 1); } }
    else if (k === T_PEAK || k === T_HILL ? v > 0.25 : k === T_FOREST ? v > 0.6 : (k === T_GRASS || k === T_MEADOW || k === T_ROAD) && v > 0.82) { ctx.fillStyle = k === T_PEAK || k === T_HILL ? 'rgba(250,252,255,.8)' : 'rgba(244,248,252,.6)'; ctx.fillRect(px, py, k === T_PEAK || k === T_HILL ? 3 : 2, 1); }
  }
}
// A wheel can be over the bank while its fellow is still on the bridge.
// Test the ground at the mark, right out to the rim of each wheel.
function provTrackDot(R, u, v, col) {
  const x = Math.round(u), y = Math.round(v);
  if (!wildSeen(x, y) || inTownWalls(x, y)) return;
  const k = wildTile(x, y);
  if (k !== T_BRIDGE && k !== T_WATER) R(x, y, 1, 1, col);
}

// A boot leaves heel and toe in line with the stride. A hoof leaves
// two points abreast and the round of its toe ahead of them.
function provPrint(R, x, y, dx, dy, col, hoof) {
  const u = Math.round(dx), v = Math.round(dy);
  x = Math.round(x); y = Math.round(y);
  provTrackDot(R, x + u, y + v, col);
  if (hoof && u && v) {
    provTrackDot(R, x + u, y, col); provTrackDot(R, x, y + v, col);
  } else if (hoof) {
    provTrackDot(R, x - v, y + u, col); provTrackDot(R, x + v, y - u, col);
  } else provTrackDot(R, x, y, col);
}

// Where the column has gone, for a while: two files of feet and the ruts of its cart. Dark in snow, and plain there;
// plain too in sand, in the long grass it has trodden down, in the marsh and on wet ground; hardly to be seen on turf;
// and nothing on a dry road or under trees. It fades in half a minute. (prov.tracks: where it was, when, and whether
// there was snow lying or the ground was wet. Nothing of it is kept in the save.)
const TRACK_LIFE = 30000;
function provTracks(ctx, R, inView) {
  const tk = prov.tracks; if (!tk || !tk.length) return;
  const now = performance.now(); while (tk.length && now - tk[0].t > TRACK_LIFE) tk.shift();
  if (!tk.length) return;
  // The feet are the lanista's and the men's, and begin where he stands. The ruts are the cart's, and the cart comes
  // last: they begin under it and not under him (cartBack: how far behind him it is, by the way the column came).
  // Each rut is one unbroken line, drawn from each point of the track to the next so that it goes round a turn as the
  // wheel did; the two are as far apart as the cart's wheels when it is seen end on, and closer when it goes across.
  // The marks between the wheels are kept narrow. The foot stays where it
  // fell when the oldest part of the trail fades out of sight.
  const mounts = G.fac && G.fac.stables;
  const tr = prov.trail || [], F = G.field, head = tk[tk.length - 1], men = Math.min(4, G.roster.filter(g => !g.away).length), ci = Math.min(tr.length - 1, 4 + men * 2);
  let cartBack = (4 + men * 2) * 5.5;
  if (tr.length > 3) { cartBack = Math.hypot(F.x - tr[0].x, F.y - tr[0].y); for (let j = 0; j < ci; j++) cartBack += Math.hypot(tr[j].x - tr[j + 1].x, tr[j].y - tr[j + 1].y); }
  const join = (a, b, col) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dy));
    if (n > 14) return;
    for (let s = 1; s < n; s++) provTrackDot(R, a[0] + dx * s / n, a[1] + dy * s / n, col);
  };
  let ahead = Math.hypot(F.x - head.x, F.y - head.y), A = null, B = null;      // (ahead: how far the lanista has gone on from this point of the track. A, B: where each rut was at the point after this one)
  for (let i = tk.length - 1; i >= 1; i--) {
    const p = tk[i], q = tk[i - 1], dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy), on = ahead;
    if (d > 12) { ahead = 1e9; A = B = null; continue; }      // (it was set down somewhere else between the two: what lies before that, the cart has long since gone over)
    ahead += d;
    if (d < 0.01) continue;
    if (!inView(p.x, p.y, 8) || !wildSeen(p.x, p.y)) { A = B = null; continue; }
    const k = wildTile(p.x, p.y), age = 1 - (now - p.t) / TRACK_LIFE;
    // (in snow, on the road itself, the snow is trodden thin and what shows is the wet earth; off it, the blue of a hollow in snow: as for everyone else's track, rutTrail)
    const [col, strong, ruts] = k === T_BRIDGE || k === T_WATER || inTownWalls(p.x, p.y) ? [null, 0, false] : p.snow && k !== T_FOREST ? [k === T_ROAD ? '#3e2e20' : '#46587a', 0.6, true] : k === T_SAND ? ['#7a6032', 0.5, true] : k === T_MEADOW ? ['#2c4c22', 0.4, false] : k === T_MARSH ? ['#22302a', 0.45, true] : p.wet && (k === T_ROAD || k === T_GRASS || k === T_HILL) ? ['#3c2c1a', 0.4, true] : k === T_GRASS || k === T_HILL ? ['#2c4c22', 0.2, false] : [null, 0, false];
    if (!col) { A = B = null; continue; }
    const px = -dy / d, py = dx / d, side = p.step & 1 ? 1 : -1, x = Math.round(p.x), y = Math.round(p.y);
    ctx.globalAlpha = Math.round(age * strong * 16) / 16;
    const carted = ruts && on >= cartBack;
    if (carted) provTrackDot(R, x + px * side, y + 0.5 + py * 0.5 * side, col);
    else {
      provPrint(R, x + px * 2 * side, y + py * 2 * side, py, -px, col, mounts);
      if (p.step % 3 === 0) provTrackDot(R, x - px * 3 * side, y - py * 3 * side + 1, col);
    }
    if (!carted) { A = B = null; continue; }
    const a = [Math.ceil(x + px * 3.5 - 0.5), Math.round(y + 0.5 + py * 1.5)], b = [Math.ceil(x - px * 3.5 - 0.5), Math.round(y + 0.5 - py * 1.5)];
    provTrackDot(R, a[0], a[1], col); provTrackDot(R, b[0], b[1], col);
    if (p.snow) {
      const wheel = side > 0 ? a : b;
      provTrackDot(R, wheel[0] + px * side, wheel[1] + py * side, '#f6f4de');
    }
    if (A) { join(a, A, col); join(b, B, col); }
    A = a; B = b;
  }
  ctx.globalAlpha = 1;
}
// And whoever else is on the roads leaves a track in lying snow, as the column does: the ruts of a cart or a wagon
// with the beast's feet between them, the feet of a string of mules or a file of soldiers, one man's steps. Nobody
// out there is remembered from one moment to the next (each is where the hour puts him: drawTraffic), so the track is
// not kept either. It is reckoned: the stretch of his road behind him, fainter the further back, and no further back
// than he has come since he last turned round; and when he turns, what he left coming in lies before him for a few
// seconds more and goes, as he drives back over it.
const RUT_REACH = 84, RUT_FADE = 9;
const RUT_ROW = { cart: [[-12, 14], [0, 10], [8, 20]], oxwagon: [[-20, 16], [-6, 12], [4, 12], [12, 20]], mill: [[-12, 18], [0, 10], [8, 20]], stone: [[-17, 20], [0, 12], [10, 20]], fish: [[7, 14], [-3, 20]], jars: [[-14, 18], [0, 10], [8, 20]] };      // the row each wheeled thing goes in, as drawTraffic, drawMillCart and drawTrade set it out (how far ahead of the leader, how tall), the wheels first
function provRuts(ctx, T, R, inView) {
  const white = prov.white || 0; if (!(white > 0.2)) return;
  const deep = Math.min(1, white * 1.6) * 0.75;
  const occ = provOccasion();
  (prov.ways || []).forEach((way, wi) => {
    const W = lineOf(way), n0 = way.length - 1 > 60 ? 3 : 2, n = n0 + (occ && occ.wi === wi ? 1 : 0);
    for (let j = 0; j < n; j++) {
      const feast = j === n0, hv = q => wildHash(wi * 17 + j, q, 680), kind = feast ? occ.kind : TRAVELLERS[Math.floor(hv(1) * TRAVELLERS.length)], sp = (TRAVEL_SPEED[kind] || 1.4) * 10;
      let C;
      if (feast) { const P = occasionAt(W, T, sp, occ.phase); if (P.d < 0 || P.d > W.total) continue; const at = wayAt(W, P.d); C = { x: at.x, y: at.y, d: P.d, leg: P.home ? 3 : 1, moving: false, along: off => wayOn(W, P.d + (P.home ? -off : off)) }; }      // (an occasion goes its own way: see occasionAt. No track while whoever leads it is out of sight.)
      else C = shuttleAt(W, T, sp, TRAVEL_HALT, hv(2));
      rutTrail(ctx, R, inView, deep, C, C.leg === 1 ? C.d : C.leg === 3 ? W.total - C.d : 1e9, W.total, sp, RUT_ROW[kind] ? { row: RUT_ROW[kind] } : { hoof: kind === 'rider' || kind === 'mules', many: feast || kind === 'mules' || kind === 'soldiers' || kind === 'herdsman' || kind === 'litter' || kind === 'family' });
    }
  });
  // The miller's cart, on the mill road; and whoever carries the trade of the province (drawTrade), each where the
  // hour has him on his own way: the stone wagon unless the kiln is on strike and it has stood so long that the snow
  // has covered what it left, the fish cart that is pushed and so goes before the man, the wine cart, the mules and
  // their men, and the log, which is dragged, and ploughs a furrow while there is a log.
  { const M = millCartAt(T); if (M) rutTrail(ctx, R, inView, deep, M, M.since, M.total, MILL_CART.speed * 10, { row: RUT_ROW.mill }); }
  const TW = tradeWays();
  for (const k in TRADE_RUN) {
    if (!TW[k] || (k === 'stone' && kilnState() !== 'burning')) continue;
    const C = tradeAt(k, T), o = RUT_ROW[k] ? { row: RUT_ROW[k], gauge: k === 'fish' ? 2 : 3 } : { many: true, drag: k !== 'logs' ? 0 : C.leg === 1 || C.leg === 2 ? -1 : C.leg === 3 ? 1 : 0 };
    rutTrail(ctx, R, inView, deep, C, C.leg === 1 ? C.d : C.leg === 3 ? TW[k].total - C.d : 1e9, TW[k].total, TRADE_RUN[k][0], o);
  }
  // And the flock, on its own way between the fold and the hill (drawTrade keeps how far it has got, prov.flock):
  // the feet of the sheep, the man and the dog, trodden wider than a file of men leaves. The shepherd goes in front,
  // so it begins behind him; while they graze it is the way they came up, and at night the way they came home.
  // (It is reckoned from the dog, who comes last: all of it under the flock is fresh, and it fades behind him.)
  if (TW.flock && prov.flock) {
    const F = TW.flock, st = prov.flock, sgn = st.sgn || 1, last = st.d - sgn * 54, at = wayAt(F, last);
    rutTrail(ctx, R, inView, deep, { x: at.x, y: at.y, moving: Math.abs(dayOut() * F.total - st.d) > 0.5, along: off => wayAt(F, last + sgn * off) }, Math.max(0, (sgn > 0 ? st.d : F.total - st.d) - 54), F.total, FLOCK_PACE, { many: true, wide: true, ahead: 63 });
  }
  ctx.globalAlpha = 1;
}
// One of them, and what he leaves. C: where his road has him (shuttleAt, millCartAt). since: how far he has come since
// he last stood. total: how long his road is. sp: his pace. o: what he is. o.row, the row a wheeled thing goes in
// (RUT_ROW), with o.gauge, how far each wheel is from the middle of it; or o.many, more feet than one man's (o.wide: a flock's, and o.ahead, how far in front of C the first of it walks); and
// o.drag, a log on a chain, behind him (less than nothing) or left where he came by with it (more).
function rutTrail(ctx, R, inView, deep, C, since, total, sp, o) {
  if (!inView(C.x, C.y, RUT_REACH + 16)) return;
  const old = C.moving ? Math.max(0, 1 - since / sp / RUT_FADE) : 0, wheels = !!o.row, many = wheels || !!o.many, g = o.gauge || 3;
  // A cart's ruts begin under the cart, which is some way behind the beast that leads it; and on a slant they are
  // brought down to its wheels, which stand a little below the middle of the road as it is drawn (dip), and go
  // back to the road's own line within a few steps.
  let cartAt = 0, dip = 0;
  if (wheels) { const row = o.row.map(([off, h]) => ({ off, h })), slant = rowFar(row, C.along); cartAt = row.find(q => q.off === o.row[0][0]).far; dip = 2 * Math.min(1, slant * 2); }
  const mark = (off, a, step, back) => {
    const p = C.along(off), q = C.along(off + (back ? 2 : -2)), dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy); if (d < 0.01 || !inView(p.x, p.y, 6) || inTownWalls(p.x, p.y) || !wildSeen(p.x, p.y)) return;
    const k = wildTile(p.x, p.y); if (k === T_BRIDGE || k === T_WATER) return;
    const col = k === T_ROAD ? '#3e2e20' : '#46587a';      // (on the road itself the snow is trodden thin, and what shows in a rut is the wet earth; off it, the blue of a hollow in snow)
    const px = -dy / d, py = dx / d, x = Math.round(p.x), y = Math.round(p.y), side = step & 1 ? 1 : -1;
    ctx.globalAlpha = Math.round(a * deep * 16) / 16; if (!ctx.globalAlpha) return;
    if (wheels) {      // (the ruts unbroken: a dot at each step and one between. Ahead of the cart there are only the beast's feet, unless it is what he left coming the other way.)
      if (off <= cartAt || off > 0) {
        const low = off > 0 ? 0 : Math.round(dip * Math.max(0, 1 - (cartAt - off) / 14));
        for (const half of [0, 0.5]) for (const s of [-g, g]) provTrackDot(R, x - dx * half + px * s, y + low - dy * half + py * s, col);
      }
      if (step % 2 === 0) {
        const foot = step % 4 ? 1 : -1;
        provPrint(R, x + px * foot, y + py * foot, py, -px, col, true);
      }
    }
    else if (many) {
      provPrint(R, x + px * 2 * side, y + py * 2 * side, py, -px, col, o.hoof || o.wide);
      if (step % 3 === 0) provTrackDot(R, x - px * 2 * side, y - py * 2 * side, col);
      if (o.wide) { provTrackDot(R, x - px * 4 * side, y - py * 4 * side, col); if (step % 2 === 0) provTrackDot(R, x + px * 5 * side, y + py * 5 * side, col); }
      if (o.drag && (o.drag < 0 ? off <= -24 : off > 0)) for (const half of [0, 0.5]) provTrackDot(R, x - dx * half, y - dy * half, col);
    }
    else if (step % 2 === 0) {
      const foot = step % 4 ? 1 : -1;
      provPrint(R, x + px * foot, y + py * foot, py, -px, col, o.hoof);
    }
  };
  // Count the steps from the start of the journey. A heel stays planted
  // as its owner walks on. The older prints face the way he came.
  const walked = Math.min(since, total), front = Math.max(0, cartAt, o.ahead || 0);
  for (let step = Math.floor((walked + front) / 2); step >= 0; step--) {
    const off = step * 2 - walked;
    if (off <= -RUT_REACH) break;
    mark(off, 1 + Math.min(0, off) / RUT_REACH, step, false);
  }
  if (old > 0) for (let step = Math.ceil((total - since) / 2) - 1; step >= 0; step--) {
    const was = total - step * 2;
    if (was >= RUT_REACH) break;
    mark(was - since, (1 - was / RUT_REACH) * old, step, true);
  }
}
// Snow on what is not part of the painted land: the town, and the places you have found. Each is drawn afresh every
// frame, so the snow painted into the winter's land (snowLie) cannot lie on it. Instead its picture is drawn once on
// a slip of its own, at two moments, and wherever it is the same at both (so not on a flag, a fire or a man walking)
// the snow is found dot by dot: on a tiled roof, on whatever bare ground the caller names (ground: red, green and
// blue to how deep), and along the top of anything pale that stands against the open. It is kept, and laid over the
// picture by how much snow is lying (see drawProvince).
function provSnowCap(key, W, H, draw, ground) {
  const kept = prov.caps || (prov.caps = new Map()); let cap = kept.get(key); if (cap) return cap;
  const slip = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = slip.getContext('2d', { willReadFrequently: true }), lit = prov.lit;
  const take = T => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); prov.lit = null;      // (its lamps are counted when it is painted in earnest, not here)
    try { draw(c, T); } finally { prov.lit = lit; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    return c.getImageData(0, 0, W, H).data; };
  const A = take(3.1), B = take(7.45), on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && A[(y * W + x) * 4 + 3] > 200;
  cap = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const cc = cap.getContext('2d'), out = cc.createImageData(W, H), O = out.data;
  // (what takes it along its top: stone, plaster, thatch, timber, canvas. Not what is dark, nor bright cloth or flame, nor a face.)
  const takes = (x, y) => { const k = (y * W + x) * 4, r = A[k], g = A[k + 1], b = A[k + 2]; return (r * 3 + g * 5 + b * 2) / 10 >= 62 && Math.max(r, g, b) - Math.min(r, g, b) <= 125 && !(b > g + 20) && !(r > g + 30 && g > b + 20 && b > 95); };
  const crown = (x, y) => on(x, y) && !on(x, y - 1) && (on(x - 1, y) || on(x + 1, y)) && takes(x, y);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4, r = A[k], g = A[k + 1], b = A[k + 2];
    if (A[k + 3] <= 200 || B[k + 3] <= 200 || r !== B[k] || g !== B[k + 1] || b !== B[k + 2]) continue;
    let d = 0;
    if (b > r + 22 && b >= g - 4) d = 0;                                                               // water in a basin
    else if (r > 130 && r > g * 1.45 && r < g * 2.7 && r > b * 1.6) d = 0.9;                             // a tiled roof (and not a red flag, which is redder than any tile)
    else if (ground && ground(r, g, b) > 0) d = ground(r, g, b);
    else if (crown(x, y)) d = 0.88;                                                                    // the top of a wall, a thatch, a tent, a stone
    else if (y > 0 && crown(x, y - 1) && on(x - 1, y) && on(x + 1, y) && takes(x, y)) d = 0.42;          // and thinner under that, where it is broad
    if (d > 0) { O[k] = 250; O[k + 1] = 251; O[k + 2] = 254; O[k + 3] = Math.round(d * 255); }
  }
  cc.putImageData(out, 0, 0); kept.set(key, cap);
  return cap;
}
// Snow on the paving is trodden down and thins along the ridge tiles.
const TOWN_SNOW = { '#cdbfa0': 0.72, '#d8cbae': 0.52, '#b3a688': 0.36, '#a39678': 0.36, '#d9b877': 0.6, '#a48046': 0.85, '#c39e5e': 0.72, '#d7b66a': 0.75, '#eddbb8': 0.58, '#fae6bf': 0.86, '#f6e4b8': 0.88 };
function townSnow(tx, ty, tr) {
  const ox = tx - 72, oy = ty - 44, deep = townSnow.deep || (townSnow.deep = new Map(Object.entries(TOWN_SNOW).map(([c, d]) => [parseInt(c.slice(1), 16), d])));
  return provSnowCap('town:' + tr, 124, 88, c => provTownBlocks((x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x - ox, y - oy, w, h); }, tx, ty, tr, false), (r, g, b) => deep.get(r << 16 | g << 8 | b) || 0);
}
function iconSnow(s, T) {
  const done = siteDone(s);
  return provSnowCap(s.id + (done ? ':done' : ''), 80, 80, (c, t) => { c.translate(40 - Math.round(s.x), 50 - Math.round(s.y)); provIcon(c, s, t, done); });
}
// A place that is marked for you is gone round with the dark line the column has, so that it is picked out among the
// rest at a glance. Its picture is not made of plain paint as a man is (it has lamps that add their light, and stains),
// so the line is found another way: the picture is drawn once on a slip of its own, and wherever there is nothing next
// to something the line goes.
function provIconEdge(s, T) {      // the line, as strokes: where each begins from the middle of the place, and how long it is, three numbers to a stroke. Found once for a place (and again when it is dealt with, and its picture changes).
  const kept = prov.edges || (prov.edges = new Map()), done = siteDone(s), key = s.id + (done ? ':done' : '');
  let runs = kept.get(key); if (runs) return runs;
  const N = 80, ox = 40, oy = 50, slip = prov.inkCv || (prov.inkCv = Object.assign(document.createElement('canvas'), { width: N, height: N })), c = slip.getContext('2d', { willReadFrequently: true }), lit = prov.lit;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, N, N);
  prov.lit = null;      // its lamps are counted when it is painted in earnest, not here
  try { c.translate(ox - Math.round(s.x), oy - Math.round(s.y)); provIcon(c, s, T, done); }
  finally { prov.lit = lit; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  const d = c.getImageData(0, 0, N, N).data, on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && d[(y * N + x) * 4 + 3] > 200;
  runs = [];
  for (let y = 0; y < N; y++) { let from = -1; for (let x = 0; x <= N; x++) { const edge = x < N && !on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)); if (edge) { if (from < 0) from = x; } else if (from >= 0) { runs.push(from - ox, y - oy, x - from); from = -1; } } }
  kept.set(key, runs);
  return runs;
}
function provInkIcon(ctx, s, T, big) {      // (big: how many times life size the picture is to be, as on the chart)
  const runs = provIconEdge(s, T), X0 = Math.round(s.x), Y0 = Math.round(s.y), k = big || 1;
  ctx.fillStyle = PROV_INK;
  for (let q = 0; q < runs.length; q += 3) ctx.fillRect(X0 + runs[q] * k, Y0 + runs[q + 1] * k, runs[q + 2] * k, k);
}
// Everything that moves, set down on the slate (see provRec) for drawProvince to paint in one turn: the boats, the
// herds, whoever is on the roads, the roaming bands and the column.
function provMovers(ctx, T, R, inView) {
  const F = G.field;
  // boats off the Salt Shore, riding the swell: each its own hull and sail, some under oars, one or two with a net out
  (prov.boats || []).forEach(([hx, hy, bk], bi) => {
    // some lie at their nets; the ships, and most of the fishing boats, are under way
    const ship = bk === 'galley' || bk === 'warship', sails = ship || (!bk && wildHash(hx, hy, 662) > 0.35);
    const way = sails ? boatCourse(bi, hx, hy, ship ? 2 : 1, ship ? 420 : 260) : null, U = way ? boatAt(way, T, bk === 'warship' ? 8 : ship ? 6.5 : 4.5, wildHash(hy, hx, 663)) : null;
    if (U && U.d) (prov.heads || (prov.heads = {}))[bi] = U.d;
    const bx0 = U ? U.x : hx, by0 = U ? U.y : hy, hd = (prov.heads && prov.heads[bi]) || 1;
    if (!inView(bx0, by0, 60) || !wildSeen(bx0, by0)) return;
    { const bg = provAt(bx0, by0, 16, 'flat'); bg.lamp = ship && U ? 12 : 0; bg.afloat = true; }      // a ship under way shows a lamp after dark; and whatever floats is seen in the water (provRec.paint)
    if (bk) {
      const sd = wildHash(hx, hy, 660), s2 = wildHash(hy, hx, 661), bob = Math.sin(T * 1.4 + hx) > 0 ? 1 : 0;
      if (bk === 'galley' || bk === 'warship') {            // a ship under oar and sail, beating up and down the coast
        const war = bk === 'warship', ph = T * 0.05 + sd * 9, bx = U ? bx0 : bx0 + Math.round(Math.sin(ph * 0.7) * 8), by = U ? by0 + bob : by0 + Math.round(Math.sin(ph) * 30) + bob, d = U ? hd : Math.cos(ph) > 0 ? 1 : -1, len = war ? 26 : 20 + Math.floor(s2 * 5), half = len >> 1;
        const hull = war ? '#3a2a22' : ['#6b4f2c', '#5a3a2a', '#7a5a34'][Math.floor(sd * 3)], sail = war ? '#a8261c' : ['#e8dcc0', '#d8b860', '#b85a48', '#e8dcc0'][Math.floor(s2 * 4)], F = (px, py, w, hh, c) => R(d > 0 ? px : 2 * bx - px - w, py, w, hh, c);
        if (U) provWake(ctx, T, U.along, half);
        F(bx - half, by + 2, len + 2, 1, 'rgba(20,40,60,.3)'); F(bx - half, by - 3, len, 4, hull); F(bx - half + 1, by + 1, len - 2, 1, shade(hull, 0.7)); F(bx - half, by - 3, len, 1, shade(hull, 1.3));
        F(bx - half - 1, by - 6, 2, 4, hull); F(bx - half - 2, by - 7, 2, 1, hull); F(bx + half, by - 4, 2, 3, hull);                                   // the stern curling up, and the stem
        if (war) { F(bx + half + 2, by, 3, 1, '#c1c7cc'); for (let q = 0; q < 6; q++) F(bx - half + 3 + q * 3, by - 2, 2, 2, q % 2 ? '#c9a21e' : '#a8261c'); }      // a ram at the bow, and shields along the rail
        const pull = Math.sin(T * 2.4 + sd * 6) > 0 ? 1 : 0; for (let q = 0; q < (war ? 8 : 6); q++) F(bx - half + 3 + q * 3 - pull, by + 1, 1, 2 + pull, '#c9b890');      // the oars, all together
        { const g0 = prov.gustNow || 0, bl = provWind(bx, by, T, g0) + g0 * 0.4, sw = bl < 0.06 ? 9 : 11, s0 = bx - (sw >> 1);      // her sail: slack in a lull, and bellied to leeward in a gale
          F(bx, by - 15, 1, 12, '#3a2a1c'); F(s0, by - 14 + bob, sw, 8, sail); F(s0, by - 14 + bob, sw, 1, shade(sail, 1.2)); F(s0, by - 7 + bob, sw, 1, shade(sail, 0.8));
          if (bl < 0.06) { F(s0 + 2, by - 13 + bob, 1, 6, shade(sail, 0.85)); F(s0 + 6, by - 13 + bob, 1, 6, shade(sail, 0.85)); } else if (bl > 0.6) R(bx + 6, by - 13 + bob, 1, 6, sail); }
        if (war) { F(bx - 1, by - 12 + bob, 3, 4, '#c9a21e'); F(bx, by - 11 + bob, 1, 2, '#a8261c'); } else if (s2 > 0.4) { F(bx - 2, by - 14 + bob, 2, 8, shade(sail, 0.8)); F(bx + 2, by - 14 + bob, 2, 8, shade(sail, 0.8)); }
        F(bx - half + 2, by - 6, 2, 3, '#d9a57c'); F(bx - half + 2, by - 5, 2, 2, war ? '#a8261c' : '#4a6a8a');                                           // the steersman
      } else {
        const bx = bx0 + Math.round(Math.sin(T * 0.06 + sd * 9) * 6), by = by0 + bob, d = Math.cos(T * 0.06 + sd * 9) > 0 ? 1 : -1, tun = ['#8a4a3a', '#4a6a8a', '#7a7a3a', '#6a5a3a'][Math.floor(s2 * 4)];
        if (bk === 'punt') { R(bx - 4, by + 1, 9, 1, 'rgba(20,40,60,.3)'); R(bx - 4, by - 1, 8, 2, '#6b4f2c'); R(bx - 4, by - 1, 8, 1, '#8a6a3a'); R(bx + d * 2, by - 7, 2, 3, '#d9a57c'); R(bx + d * 2, by - 4, 2, 3, tun); const dip = Math.sin(T * 1.1 + sd * 5) > 0 ? 1 : 0; R(bx + d * 4 + (d > 0 ? 0 : -1), by - 9 + dip, 1, 11, '#8a7a5c'); if (s2 > 0.5) R(bx - d * 3, by - 3, 2, 2, '#c9a763'); }      // a punt, poled along
        else if (bk === 'raft') { R(bx - 5, by + 1, 11, 1, 'rgba(20,40,60,.3)'); for (let q = 0; q < 5; q++) R(bx - 5 + q * 2, by - 1, 2, 2, q % 2 ? '#7a5a34' : '#8a6a3a'); R(bx - 5, by - 1, 10, 1, '#a8834a'); R(bx - 1, by - 7, 2, 3, '#d9a57c'); R(bx - 1, by - 4, 2, 3, tun); R(bx + 2, by - 4, 3, 3, s2 > 0.5 ? '#8a5a34' : '#c9b890'); R(bx - 4, by - 8, 1, 8, '#6b4f2c'); if (sd > 0.5) R(bx - 3, by - 8, 3, 2, ['#c23b2e', '#e8dcc0'][Math.floor(s2 * 2)]); }      // a raft of logs, a load on it
        else { R(bx - 3, by + 1, 6, 1, 'rgba(20,40,60,.3)'); R(bx - 2, by - 1, 5, 2, '#3a2e24'); R(bx - 3, by - 1, 1, 1, '#3a2e24'); R(bx + 3, by - 1, 1, 1, '#3a2e24'); R(bx - 2, by - 1, 5, 1, '#5a4a3a'); R(bx, by - 6, 2, 3, '#d9a57c'); R(bx, by - 3, 2, 2, tun); const side = Math.sin(T * 1.6 + sd * 5) > 0 ? 1 : -1; R(bx + side * 3, by - 3, 1, 5, '#8a7a5c'); R(bx + side * 3, by + 1, 2, 1, '#8a7a5c'); }      // a coracle of hide, paddled from one side then the other
      }
      return;
    }
    const sd = wildHash(hx, hy, 660), s2 = wildHash(hy, hx, 661), bx = U ? bx0 : bx0 + Math.round(Math.sin(T * 0.07 + sd * 9) * 5), by = by0 + Math.round(Math.sin(T * 1.6 + hx) * 1), g0 = prov.gustNow || 0, bl = provWind(bx0, by0, T, g0) + g0 * 0.4, tilt = bl > 0.6 && Math.sin(T * 6 + hx) > 0 ? 1 : 0;      // (bl: how hard it blows on her. Her sail hangs in a lull, fills as a front comes over, and strains and shakes in a gale.)
    const hull = ['#6b4f2c', '#5a3a2a', '#4a5a6a', '#7a6a4a'][Math.floor(sd * 4)], len = 8 + Math.floor(s2 * 5), half = len >> 1;
    if (U) provWake(ctx, T, U.along, half);
    R(bx - half, by + 1, len + 1, 1, 'rgba(20,40,60,.3)'); R(bx - half, by - 2, len, 3, hull); R(bx - half + 1, by + 1, len - 2, 1, shade(hull, 0.7)); R(bx - half, by - 2, len, 1, shade(hull, 1.25)); R(bx + half, by - 3, 1, 2, hull);
    R(bx - 2, by - 4, 2, 2, '#d9a57c'); R(bx - 2, by - 3, 2, 2, ['#8a4a3a', '#4a6a8a', '#7a7a3a'][Math.floor(s2 * 3)]);      // the man in it
    if (sd > 0.3) { const sail = ['#e8dcc0', '#b85a48', '#d8b860', '#e8dcc0'][Math.floor(s2 * 4)]; R(bx, by - 10, 1, 8, '#3a2a1c'); if (bl < 0.06) { R(bx + 1, by - 9, 3, 6, sail); R(bx + 1, by - 9, 3, 1, shade(sail, 1.2)); R(bx + 2, by - 8, 1, 5, shade(sail, 0.8)); } else { R(bx + 1, by - 9 + tilt, 5, 6, sail); R(bx + 1, by - 9 + tilt, 5, 1, shade(sail, 1.2)); R(bx + 5, by - 7 + tilt, 1, 3, shade(sail, 0.8)); if (s2 > 0.6) R(bx + 2, by - 6 + tilt, 3, 1, shade(sail, 0.75)); if (bl > 0.6) R(bx + 6, by - 8 + tilt, 1, 4, sail); } }
    else { const pull = Math.sin(T * 2.2 + sd * 6) > 0 ? 1 : 0; R(bx - 4 - pull, by, 3, 1, '#c9b890'); R(bx + 2 + pull, by, 3, 1, '#c9b890'); }      // under oars
    if (s2 < 0.3) for (let q = 0; q < 4; q++) R(bx - half - 2 - q * 2, by + 1 + (q % 2), 1, 1, '#d8d2c0');                                              // the floats of a net astern
  });
  drawHerds(ctx, T, R, inView);
  drawFieldWork(ctx, T, R, inView);
  drawAnglers(ctx, T, R, inView);
  drawTraffic(ctx, T, R, inView);
  drawMillCart(ctx, T, R, inView);
  drawTrade(ctx, T, R, inView);
  // roaming bands: each of them gone round with a line, as the column is, so that they are seen for what they are
  for (const p of F.packs) {
    if (!inView(p.x, p.y, 20) || !wildSeen(p.x, p.y)) continue;
    // each of them where the leader was a little while ago, as the men of the column follow the lanista, and a step to one side of it
    // A band that has seen the column shows it before anything comes of it: its mark turns to a question, and standing, it
    // turns to face you. When outlaws come on (packStep) the mark is the cry itself. Wolves do not come on: they hold their
    // ground, and it is for you to keep off it.
    const pv = n => wildHash(p.id, n, 640), pm = packMind(p), near = Math.hypot(p.x - F.x, p.y - F.y), wary = !pm.chasing && near < (p.kind === 'wolves' ? PACK.scent : PACK.sight), eyes = wary && !pm.moving;
    const pface = eyes ? (F.x < p.x ? 'left' : 'right') : pm.dir < 0 ? 'left' : 'right';
    const n = packSize(p), spots = [...Array(n).keys()].map(q => { if (!q) return [0, 0]; const t = pm.trail[Math.min(pm.trail.length - 1, q * 2 + (p.kind === 'wolves' ? 0 : 1))]; return [Math.round(t.x - p.x) + (q % 2 ? 2 : -2), Math.round(t.y - p.y) + (q % 2 ? 2 : -1)]; });
    if (p.kind === 'wolves') {                 // as many as will be fought, grey, black or brown, one bigger than the rest
      const coats = [['#77777a', '#8a8a8e', '#55555a'], ['#3a3a40', '#4a4a52', '#26262a'], ['#7a6a52', '#8f7e62', '#57493a'], ['#9a9a9e', '#b0b0b4', '#6a6a70']];
      const kinds = packBeasts(p).slice().sort((a, b) => (a === 'wolf' ? 0 : 1) - (b === 'wolf' ? 0 : 1));      // what will be fought: the wolves in front, and any boars that run with them behind
      for (const q of [...Array(n).keys()].sort((a, b) => spots[a][1] - spots[b][1])) { const [ox, oy] = spots[q], c = coats[Math.floor(pv(10 + q) * (q ? 4 : 3))], big = q === 0 ? 1 : 0, b = pm.moving && Math.sin((p.walk || 0) + q * 1.9) > 0 ? 1 : 0;
        provAt(p.x + ox, p.y + oy, 6, 'ink');
        if (kinds[q] === 'boar') {             // a boar: low and thick, dark, a ridge of bristles down its back and a tusk showing
          const X = p.x + ox, Y = p.y + oy, lf = pface === 'left', hide = pv(40 + q) > 0.5 ? '#4a3a2c' : '#3e3430', dk = '#2a211a';
          R(X - 4, Y - 1, 9, 2, 'rgba(0,0,0,.25)'); R(X - 4, Y - 6, 8, 4, hide); R(X - 3, Y - 7, 5, 1, dk); R(X - 4, Y - 3, 8, 1, shade(hide, 0.8));
          R(X + (lf ? -7 : 4), Y - 5, 3, 3, shade(hide, 0.85)); R(X + (lf ? -8 : 7), Y - 4, 1, 2, '#6a5444'); R(X + (lf ? -7 : 6), Y - 3, 1, 1, '#f1ead8'); R(X + (lf ? -5 : 4), Y - 6, 1, 1, dk);
          R(X + (lf ? 4 : -5), Y - 6, 1, 2, dk); R(X - 3, Y - 2, 1, 2 - b, dk); R(X + 2, Y - 2, 1, 1 + b, dk);
          continue;
        }
        R(p.x + ox - 4, p.y + oy - 1, 8 + big, 2, 'rgba(0,0,0,.25)'); R(p.x + ox - 4, p.y + oy - 5 - big, 7 + big, 3 + big, c[0]); R(p.x + ox + (pface === 'left' ? -6 : 3 + big), p.y + oy - 6 - big, 3, 3, c[1]); R(p.x + ox + (pface === 'left' ? 3 + big : -5), p.y + oy - 5 - big, 2, 1, c[2]);
        R(p.x + ox - 3, p.y + oy - 2, 1, 2 - b, c[2]); R(p.x + ox + 2, p.y + oy - 2, 1, 1 + b, c[2]); }
    } else {                                   // as many men as will be fought, each in what he stole, and one carrying their rag of a banner
      const tun = ['#6a3a2a', '#4a4a3a', '#5a3a3a', '#3a4a5a', '#6a5a2a', '#4a3a4a'], hair = ['#2a1c14', '#6a4a2a', '#8a8a8a', '#1c1c1c'];
      for (const q of [...Array(n).keys()].sort((a, b) => spots[a][1] - spots[b][1])) { const [ox, oy] = spots[q]; provAt(p.x + ox, p.y + oy, 6, 'ink').lamp = q ? 0 : 12; provMan(ctx, p.x + ox, p.y + oy, { face: eyes ? faceOf(F.x - p.x, F.y - p.y, p.face || 'down') : p.face || 'down', t: T, walk: (p.walk || 0) + q * 1.7, moving: pm.moving, tunic: tun[Math.floor(pv(20 + q) * 6)], hair: hair[Math.floor(pv(30 + q) * 4)] }); }
      if (pv(3) > 0.4) { const [ox, oy] = spots[n - 1]; provAt(p.x + ox + 4, p.y + oy + 0.1, 6, 'ink'); R(p.x + ox + 4, p.y + oy - 20, 1, 14, '#3a2a1c'); R(p.x + ox + 5, p.y + oy - 20, 5, 3, ['#5a5a4a', '#7a2a20', '#2a3a5a'][Math.floor(pv(4) * 3)]); R(p.x + ox + 5, p.y + oy - 17, 2, 1, '#3a2a1c'); }
    }
    provAt(p.x, p.y + 0.2, 6, 'sign');      // the mark over them
    if (pm.chasing) { const b = Math.sin(T * 14) > 0 ? 1 : 0; R(p.x - 1, p.y - 28 - b, 2, 6, '#ff4a36'); R(p.x - 1, p.y - 28 - b, 1, 5, '#ffb09a'); R(p.x - 1, p.y - 21 - b, 2, 2, '#ff4a36'); }      // they are coming
    else if (wary) { const c = '#f5c04a', y0 = p.y - 27 + (Math.sin(T * 4) > 0 ? 1 : 0); R(p.x - 1, y0, 3, 1, c); R(p.x - 2, y0 + 1, 1, 1, c); R(p.x + 2, y0 + 1, 1, 2, c); R(p.x + 1, y0 + 3, 1, 1, c); R(p.x, y0 + 4, 1, 1, c); R(p.x, y0 + 6, 1, 1, c); }      // they have seen you
    else { R(p.x - 1, p.y - 22, 3, 3, '#c23b2e'); R(p.x, p.y - 18, 1, 1, '#c23b2e'); }
  }
  // the column: the men strung out behind, the mule cart last, you in front
  const men = G.roster.filter(g => !g.away).slice(0, 4), tr = prov.trail, easy = !prov.moving && (prov.still || 0) > 2.5;      // (easy: halted long enough that the men stop facing the way they were going, and look about them; the lanista turns to you)
  const ci = Math.min(tr.length - 1, 4 + men.length * 2), cart = tr[ci] || { x: F.x - 14, y: F.y };
  const folk = [];
  if (tr.length > 3) folk.push({ x: cart.x, y: cart.y, wide: 8, draw: () => { R(cart.x - 6, cart.y + 1, 13, 2, 'rgba(0,0,0,.25)'); R(cart.x - 5, cart.y - 6, 10, 5, '#8a6a3a'); R(cart.x - 5, cart.y - 7, 10, 1, '#a8834a'); R(cart.x - 4, cart.y - 10, 8, 3, '#d9c9a0'); R(cart.x - 5, cart.y - 1, 3, 3, '#3a2a1c'); R(cart.x + 2, cart.y - 1, 3, 3, '#3a2a1c'); } });
  const mounts = (G.fac && G.fac.stables) | 0;      // with stables the school rides: and the better the stables, the better the horses are turned out
  men.forEach((g, i) => { const p = tr[Math.min(tr.length - 1, 2 + i * (mounts ? 3 : 2))]; if (p) folk.push({ x: p.x + (i % 2 ? 3 : -3), y: p.y, wide: mounts ? 8 : 5, draw: () => provRider(ctx, p.x + (i % 2 ? 3 : -3), p.y, { face: easy ? ['down', 'left', 'right'][Math.floor(T * 0.13 + i * 0.6 + wildHash(g.id | 0, 3, 77) * 3) % 3] : prov.face, t: T, walk: prov.walk + i * 1.7, moving: prov.moving, tunic: g.injury > 0 ? '#8a8a8a' : '#c23b2e', hair: g.look.hair, skin: g.look.skin, kit: g.cls, hood: prov.rainy ? (g.injury > 0 ? '#5e5e5e' : '#7a2018') : null }, mounts, 1 + i) }); });
  folk.push({ x: F.x, y: F.y + 0.1, wide: mounts ? 8 : 5, draw: () => provRider(ctx, F.x, F.y, { face: easy ? 'down' : prov.face, t: T, walk: prov.walk, moving: prov.moving, tunic: '#f1ead8', stripe: '#7a2a8a', hair: '#4a3320', laurel: true }, mounts, 0) });
  // The column goes out at the gate and in at it as everybody on the roads does (gateEnter): small in the arch, and its
  // full size a few steps out. A man does not stand as tall as the temple under the town's own wall.
  // Camp. When night is made (prov.night) the column is not standing in the road in the dark: it has pitched. The
  // lanista's tent with his pennon on it and one to every two men, the arms stacked, the cart with its shafts down, the
  // horses tethered if the school rides, a fire with the men sitting round it, and the lanista on his feet before his
  // tent. It is there for as long as the night is on the screen (CAMP_MS), and in the morning the column is standing
  // where it halted. (The dark, and the fire's light in it, are laid by drawProvince.)
  const up = campUp();
  if (up >= 0 && !inTownWalls(F.x, F.y)) {
    const fx = Math.round(F.x) + 10, fy = Math.round(F.y) + 2, fl = Math.sin(T * 14) > 0 ? 1 : 0, campSnow = prov.landSe === 3 && (prov.white || 0) > 0.25;      // (campSnow: snow is lying, and lies on the tents and the cart as on everything else)
    // The camp is not there all at once. As the light goes the column walks off the road to its places, the cart is
    // drawn up, the tents are raised from their rolls, the arms are stacked spear by spear, one man lays the fire and
    // strikes it, and they sit. In the morning the same is done the other way, and they walk back into column.
    // (st: how far along one piece of that work is; back: it is morning; go: a walk from one place to another)
    const st = (a, b) => clamp((up - a) / (b - a), 0, 1), back = performance.now() - prov.night > CAMP_MS / 2, flame = campFlame(), turn = back ? -1 : 1;
    const go = (ax, ay, bx, by, k) => ({ x: Math.round(ax + (bx - ax) * k), y: Math.round(ay + (by - ay) * k), face: faceOf((bx - ax) * turn, (by - ay) * turn, 'down'), moving: k > 0 && k < 1 });
    const col = men.map((g, i) => { const p = tr[Math.min(tr.length - 1, 2 + i * (mounts ? 3 : 2))] || F; return { x: p.x + (i % 2 ? 3 : -3), y: p.y }; });      // where each man stood in the column, and stands again
    const tent = (x, y, c, big, k) => {
      const h = big ? 13 : 11, hh = Math.round(h * k); provAt(x, y, h);
      if (hh < 2) { R(x - 3, y - 1, 7, 2, c); R(x - 3, y, 7, 1, shade(c, 0.74)); R(x - 4, y - 2, 9, 1, '#5a4326'); return; }      // not up yet, or down again: the canvas rolled on the ground with its pole across it
      R(x - h, y + 1, h * 2 + 1, 1, 'rgba(0,0,0,.22)');
      for (let j = 0; j < hh; j++) { const i = Math.round(j * (h - 1) / (hh - 1)), yy = y - hh + j + 1; R(x - i, yy, i * 2 + 1, 1, i % 4 < 2 ? c : shade(c, 0.92)); if (i) R(x + 1, yy, i, 1, shade(c, 0.74)); }      // (pegged out to its full width from the first, and the ridge going up)
      R(x, y - hh - 1, 1, 2, '#5a4326');
      if (hh < h) return;
      if (campSnow) { for (let i = 0; i < 3; i++) { R(x - i, y - h + i + 1, i + 1, 1, '#f6f8fb'); if (i) R(x + 1, y - h + i + 1, i, 1, '#c9d2de'); } for (let i = 3; i < h; i++) R(x - i, y - h + i + 1, i % 3 ? 1 : 2, 1, '#eef1f6'); }      // snow lying on it: a cap at the peak, and a line of it down the slope the weather comes from
      R(x - 1, y - 4, 3, 5, '#2a1c14'); if (big) R(x + 1, y - h - 1, 3, 2, '#7a2a8a');
    };
    if (up > 0.14) {
      tent(fx - 19, fy - 9, '#d9c9a0', true, st(0.22, 0.6));
      for (let i = 0; i < Math.ceil(men.length / 2); i++) tent(fx + 14 + i * 18, fy - 9 + i * 5, i ? '#b8a67c' : '#c9b890', false, st(0.26 + i * 0.04, 0.66 + i * 0.04));
    }
    { const k = st(0.45, 0.62), ax = fx - 2, ay = fy - 12; if (k > 0) { provAt(ax, ay, 4); R(ax - 2, ay + 1, 5, 1, 'rgba(0,0,0,.2)'); R(ax - 2, ay - 9, 1, 10, KIT.wood); if (k > 0.33) R(ax + 2, ay - 9, 1, 10, KIT.wood); if (k > 0.66) { R(ax, ay - 11, 1, 12, KIT.wood); R(ax, ay - 13, 1, 2, KIT.steel); } if (k >= 1) { R(ax - 2, ay - 3, 5, 4, '#a8261c'); R(ax - 2, ay - 3, 5, 1, '#c23b2e'); R(ax, ay - 2, 1, 1, '#e8b545'); } } }      // the arms, stacked: a spear, another, a third, and a shield leaning on them
    { const k = st(0, 0.3), cx = Math.round(cart.x + (fx - 43 - cart.x) * k), cy = Math.round(cart.y + (fy + 2 - cart.y) * k); provAt(cx, cy, 8); R(cx - 6, cy + 1, 13, 2, 'rgba(0,0,0,.25)'); R(cx - 5, cy - 6, 10, 5, '#8a6a3a'); R(cx - 5, cy - 7, 10, 1, '#a8834a'); R(cx - 4, cy - 10, 8, 3, '#d9c9a0'); if (campSnow && k >= 1) R(cx - 4, cy - 10, 8, 1, '#f6f8fb'); R(cx - 5, cy - 1, 3, 3, '#3a2a1c'); R(cx + 2, cy - 1, 3, 3, '#3a2a1c'); if (k >= 1) { R(cx + 5, cy - 3, 4, 1, '#6b4f2c'); R(cx + 8, cy - 2, 1, 3, '#6b4f2c'); } }      // the cart, drawn up off the road, and its shafts on the ground
    for (let i = 0, n = mounts ? Math.min(3, men.length + 1) : 0; i < n; i++) { const from = i ? col[i - 1] : F, m = go(from.x, from.y, fx - 32 + i * 3, fy + 13 + i * 7, st(0, 0.3)); provAt(m.x, m.y, 8, 'ink').folk = true; provRider(ctx, m.x, m.y, { face: m.moving ? m.face : i % 2 ? 'right' : 'left', t: T + i * 3, moving: m.moving, walk: T * 8 + i, empty: true, tunic: '#000000' }, mounts, i); }      // the horses, led off and tethered
    const air = { gust: prov.gustNow || 0, rain: prov.rainNow || 0 }, laid = up > 0.64;
    if (laid || back) provAt(fx, fy, 5, 'flat');                                                                       // the fire
    if (laid) { R(fx - 4, fy, 8, 2, '#3a2a1c'); R(fx - 4, fy - 1, 2, 1, '#5a4326'); R(fx + 2, fy - 1, 2, 1, '#5a4326'); } else if (back) R(fx - 3, fy, 6, 1, '#2a2420');      // (laid; and in the morning, when the wood is taken up, the black where it was)
    if (laid && !flame && !back && fl) R(fx, fy - 1, 1, 1, '#f5c04a');                                                // a spark struck into it
    if (flame > 0) {
      const cl = sceneLeanOf(T, fx, air), ch = Math.max(1, Math.round((5 + fl) * flame * (1 - 0.35 * air.rain) * (1 - 0.22 * Math.min(1, cl))));      // (the fire leans from a wind and burns low in rain, as every other fire does)
      sceneLean(ctx, fx - 2, fy - ch, 4, ch, '#e2702a', fy, cl); sceneLean(ctx, fx - 1, fy - Math.min(3, ch) - fl, 2, Math.min(3, ch), '#f5c04a', fy, cl); if (ch > 3) sceneLean(ctx, fx - 1 + fl, fy - ch - 2, 1, 2, '#e2702a', fy, cl);
      if (flame > 0.6) { for (let q = 0; q < (air.rain > 0.3 ? 1 : 3); q++) { const p = (T * 0.9 + q / 3) % 1; ctx.globalAlpha = (1 - p) * (1 - air.rain * 0.5); R(fx - 2 + ((q * 3 + Math.floor(T * 0.9 + q / 3)) % 5) + cl * ch + p * air.gust * 18, fy - 8 - p * (12 - air.gust * 7 - air.rain * 4), 1, 1, '#f5c04a'); } ctx.globalAlpha = 1; }
    }
    const reek = Math.max(flame, back && up > 0.3 ? 0.9 : 0);      // (smoke while it burns, and more of it when it is put out)
    if (reek > 0) { for (let q = 0; q < 3; q++) { const p = (T * 0.3 + q / 3) % 1; ctx.globalAlpha = 0.4 * reek * (1 - p) * (1 - 0.3 * air.gust); R(fx - 1 + Math.sin(p * 5 + q) * 2 * (1 - 0.6 * air.gust) + p * (5 + air.gust * 30), fy - 10 - p * (18 - air.gust * 11), 2 + Math.round(p * 2), 2, '#b8b4ac'); } ctx.globalAlpha = 1; }
    const seat = [[-10, -1, 'right'], [10, 0, 'left'], [-8, 6, 'right'], [8, 7, 'left']];      // (to either side of the fire, so that it is seen between them)
    const fa = (0.42 + 0.1 * fl) * (1 - 0.35 * air.rain) * flame, fc = '255,176,90', byFire = (left, k) => flame > 0 && typeof sprLight === 'function' ? (left ? { la: 0, lc: fc, ra: fa * k, rc: fc, ta: 0, tc: fc } : { la: fa * k, lc: fc, ra: 0, rc: fc, ta: 0, tc: fc }) : null;      // (the fire is the light on them once it burns: an edge of it down the side of each man that is to it, and his shadow thrown away from it)
    // Each man: off the road to his tent, at work on it with his mate, then to his place by the fire, and down. The
    // first of them leaves the tent early, for the fire is his to lay and light.
    men.forEach((g, i) => {
      const j = i >> 1, ax = fx + 14 + j * 18 + (i % 2 ? 12 : -12), ay = fy - 8 + j * 5, sx = fx + seat[i][0], sy = fy + seat[i][1], t1 = i ? 0.7 : 0.5, t2 = i ? 0.86 : 0.64;
      const m = up < 0.22 ? go(col[i].x, col[i].y, ax, ay, st(0, 0.22)) : go(ax, ay, sx, sy, st(t1, t2)), busy = !m.moving && up >= 0.22 && up < 0.86, atFire = up >= t2, left = m.x < fx;
      const down = Math.round(4 * st(0.88, 0.96)) || (busy && Math.sin(T * 10 + i * 2) > 0 ? 1 : 0);      // (sitting, set down into the ground to the hips; at work, stooping to it and up again)
      provAt(m.x, m.y, 5, 'ink').folk = true;
      if (down >= 4 && flame > 0.5) R(m.x - 3 + (left ? -3 - fl : 2), m.y - 1, 8 + fl, 2, 'rgba(0,0,0,.28)');
      ctx.save(); ctx.beginPath(); ctx.rect(m.x - 12, m.y - 34, 24, 34); ctx.clip();
      provRider(ctx, m.x, m.y + down, { face: m.moving ? m.face : atFire ? seat[i][2] : i % 2 ? 'left' : 'right', t: T, moving: m.moving, walk: T * 8 + i * 1.7, tunic: g.injury > 0 ? '#8a8a8a' : '#c23b2e', hair: g.look.hair, skin: g.look.skin, kit: up < 0.45 ? g.cls : null, hood: prov.rainy ? (g.injury > 0 ? '#5e5e5e' : '#7a2018') : null, light: byFire(left, 1) }, 0, 1 + i);
      ctx.restore();
    });
    { const m = go(F.x, F.y, fx - 28, fy - 5, st(0, 0.22)); provAt(m.x, m.y, 5, 'ink').folk = true; provRider(ctx, m.x, m.y, { face: m.moving ? m.face : 'right', t: T, moving: m.moving, walk: T * 8, tunic: '#f1ead8', stripe: '#7a2a8a', hair: '#4a3320', laurel: true, light: byFire(true, 0.6) }, 0, 0); }      // the lanista, on his feet by the door of his tent
    return;
  }
  for (const f of folk) { provAt(f.x, f.y, f.wide, 'ink').folk = true; const gk = gateEnter(ctx, f.x, f.y); if (gk >= 0) { f.draw(); gateLeave(ctx, gk); } }      // (its cart is of a size with its men)
  if (prov.dry && prov.moving && tr.length > 3 && wildTile(cart.x, cart.y) === T_ROAD) provDust(R, off => provCartBack(tr, ci, -off), 8, T, 1);
}
// The runs of a piece of the land that the wind may move: in each row of it, every stretch of dots with nothing firm
// in it (firm: see provLandSteps), as the row, where the stretch begins and where it ends, three numbers to each. Null
// when nothing in the piece is firm, which is nearly always, and the piece can be moved whole.
function provRuns(firm, x, y, w, h) {
  if (!firm) return null;
  const x0 = Math.max(0, x), x1 = Math.min(WILD.W, x + w), y0 = Math.max(0, y), y1 = Math.min(WILD.H, y + h);
  let any = false;
  for (let r = y0; r < y1 && !any; r++) for (let c = x0; c < x1; c++) if (firm[r * WILD.W + c]) { any = true; break; }
  if (!any) return null;
  const runs = [];
  for (let r = y0; r < y1; r++) for (let c = x0, from = -1; c <= x1; c++) { const f = c === x1 || firm[r * WILD.W + c]; if (!f && from < 0) from = c; else if (f && from >= 0) { if (c - from > 1) runs.push(r, from, c); from = -1; } }
  return runs;
}

// The eagle and her shadow pass under the names on the map. The more training she
// has had, the wider she turns and the higher she flies.
function provEagle(R, F, T, el) {
  // She follows where the column was a moment ago. She can overtake a mounted column,
  // overshoot when it stops and bank back into her circle.
  const E = prov.eagleAt && Math.hypot(prov.eagleAt.x - F.x, prov.eagleAt.y - F.y) < 420 ? prov.eagleAt : (prov.eagleAt = { x: F.x, y: F.y, vx: 0, vy: 0, t: T, was: [], head: 1 });
  const edt = clamp(T - E.t, 0, 0.1); E.t = T;
  E.was.push([T, F.x, F.y]); while (E.was.length > 2 && E.was[1][0] <= T - EAGLE.lag) E.was.shift();
  const gx = E.was[0][1] - E.x, gy = E.was[0][2] - E.y, gd = Math.hypot(gx, gy), want = Math.min(EAGLE.speed, gd * 1.6), turn = 1 - Math.pow(EAGLE.turn, edt);
  E.vx += ((gd > 0.5 ? gx / gd * want : 0) - E.vx) * turn; E.vy += ((gd > 0.5 ? gy / gd * want : 0) - E.vy) * turn;
  E.x += E.vx * edt; E.y += E.vy * edt;
  const going = clamp(Math.hypot(E.vx, E.vy) / EAGLE.speed, 0, 1);
  E.wing = (E.wing === undefined ? T * 2.2 : E.wing) + edt * (2.2 + going * 5);      // (her wingbeat, kept as a running sum: the clock multiplied by her speed runs away whenever her speed changes, and her wings flickered)
  const speed = 0.55 - el * 0.05, an = T * speed, rr = (22 + el * 9) * (1 - 0.75 * going);
  const dx = E.vx - Math.sin(an) * speed * rr;
  if (Math.abs(dx) > 2) E.head = dx > 0 ? 1 : -1;
  // At the edge of the province she circles inland, with room for both wingtips and her shadow.
  const cx = clamp(E.x, 14 + rr, WILD.W - 19 - rr), cy = clamp(E.y, 80 + rr * 0.45, WILD.H - 8 - rr * 0.45);
  const x = Math.round(cx + Math.cos(an) * rr), y = Math.round(cy + Math.sin(an) * rr * 0.45);
  eagleFlight(R, x, y, el, E.head, E.wing, going, Math.cos(an) * (1 - going));
}

function eagleFlight(R, x, ground, el, d, beat, going, bank) {
  const { ink, pinion, back, mantle, neck, bill, red } = EAGLE_COAT;
  // She holds her wings out for a glide between strokes until she has to catch up.
  const lift = Math.min(1 + going * 3, Math.sin(beat) * (2 + 2 * going)), span = 4 + el * 2 - Math.round(Math.abs(lift) / 3);
  // Even on the near side of her circle she clears the standard over a halted column.
  const y = ground - 56 - el * 4, sx = x + 6, sy = ground + 4, shade = 'rgba(0,0,0,.19)';
  R(sx - span, sy, span * 2 + 1, 1, shade); R(sx - 1, sy - 1, 3, 1, shade);
  R(sx - 2, sy + 1, 5, 1, shade); R(sx - d - 1, sy + 2, 3, 1, shade);
  // A raised wrist and long, parted pinions. The inside wing drops on the turn.
  for (const side of [-1, 1]) {
    const rise = lift + 2 * side * bank;
    R(sx + side * (span + 1), sy - (rise > 0 ? 1 : 0), 1, 2, shade);
    for (let i = 2; i <= span; i++) {
      const u = x + i * side, v = y - 2 - Math.round(rise * (i - 1) / span);
      R(u, v, 1, i === span ? 3 : 4 + i % 2, ink);
      R(u, v, 1, 3, i > span - 2 ? pinion : back);
      R(u, v, 1, 1, i > span - 2 ? back : mantle);
      if (i === span - 2) R(u, v + 1, 1, 1, neck);
      if (i === span) {
        R(u, v - 1, 1, 1, pinion);
        R(u + side, v - 2, 1, 2, ink); R(u + side, v + 1, 1, 1, ink); R(u + 2 * side, v + 1, 1, 1, ink);
      }
    }
  }
  // The pale head, hooked bill and barred fan of the tail.
  const P = (u, v, w, h, c) => R(x + (d > 0 ? u : 1 - u - w), y + v, w, h, c);
  P(-2, 1, 3, 3, pinion); P(-3, 3, 5, 1, ink); P(-2, 4, 3, 1, ink); P(-2, 3, 3, 1, neck);
  P(-2, -2, 5, 4, ink); P(-1, -2, 3, 5, back); P(-1, -1, 1, 3, mantle);
  P(0, -4, 3, 4, ink); P(0, -3, 4, 4, ink); P(0, -3, 3, 3, neck);
  P(1, -4, 2, 1, '#fff8db'); P(2, -3, 1, 1, ink);
  P(3, -2, 2, 1, bill); P(4, -1, 1, 1, bill); P(4, 0, 1, 1, ink);
  if (el > 1) P(0, 1, 1, 1, bill);
  if (el === 3) { P(1, 2, 1, 2, red); P(Math.cos(beat) > 0 ? 0 : 1, 4, 1, 2, red); }
}

// Look a little way along the march. Follow the distance actually walked, so a man pushing
// against a wall has a still view. Only the final crop is in whole dots. The water, names,
// clicks and little map all use that same corner, whatever the size of the canvas.
function provFollow(F, T) {
  const last = prov.look, dt = last ? T - last.t : 0;
  let leadX = 0, leadY = 0;
  if (last && last.field === F && dt >= 0 && dt <= 0.4) {
    const dx = F.x - last.x, dy = F.y - last.y, distance = Math.hypot(dx, dy);
    if (distance <= dt * PROV.SPEED * 2 + 0.01) {
      const k = 1 - Math.exp(-6 * dt), ahead = Math.min(0.34 / (dt || 1), 32 / (distance || 1));
      leadX = last.leadX + (dx * ahead - last.leadX) * k;
      leadY = last.leadY + (dy * ahead - last.leadY) * k;
      if (!distance && Math.hypot(leadX, leadY) < 0.1) leadX = leadY = 0;
    }
  }
  prov.look = { field: F, t: T, x: F.x, y: F.y, leadX, leadY };
  prov.camX = clamp(Math.round(F.x + leadX - PROV.VW / 2), 0, WILD.W - PROV.VW);
  prov.camY = clamp(Math.round(F.y + leadY - PROV.VH / 2), 0, WILD.H - PROV.VH);
}

function drawProvince(cv, T) {
  provLandAhead();      // (the season may have turned: the land is painted again for it, behind this one)
  (prov.lit || (prov.lit = [])).length = 0;      // the lights of this frame: see provNight
  prov.washed = false;                           // (and no water handed to the graphics card yet: see provWash)
  if (prov.big) { prov.look = null; prov.signs = null; return drawOverview(cv, T); }
  const F = G.field, ctx = cv.getContext('2d'), S = PROV.S = cv.width / PROV.VW;      // a whole number, chosen for the screen (see fitScenes in main.js)
  provFollow(F, T);
  const { camX, camY } = prov;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(provLand(), camX, camY, PROV.VW, PROV.VH, 0, 0, PROV.VW * S, PROV.VH * S);
  ctx.setTransform(S, 0, 0, S, -camX * S, -camY * S);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // How large the words on this map must be written to be read: as they are on a wide screen, larger on a small one.
  const LU = clamp(10 / (6 * ((cv.clientWidth || PROV.VW * 2) / PROV.VW)), 1, 2);
  // the same hour and the same weather as over the town
  const sky = provSky(), wx = yardWeather(sceneClock());
  prov.sunNow = provSun(sky, wx);      // how the sun throws a shadow at this hour: for the town's walls, and for everything that is painted by provRec
  if (typeof vilDimOf === 'function') vilDim = vilDimOf(sky, wx);
  if (typeof shadeMood === 'function') shadeMood(Math.min(1, provGloom(sky)), wx.over, wx.rain, wx.white, typeof sceneSeason === 'function' ? sceneSeason() : 0, false);      // (the hour and the weather of the country, for the graphics card: shade.js)
  if (typeof shadeWash === 'function') provWash(ctx, camX, camY);      // (and its water, which the card moves)
  provLit = sky.sun && typeof sprLight === 'function' && typeof mixHex === 'function' ? (() => { const low = clamp((sky.shadow.len - 2) / 12, 0, 1), over = Math.min(1, wx.over || 0), dayK = clamp(1 - sky.night * 3, 0, 1), a = Math.min(0.3, (0.18 + 0.3 * low) * (1 - over * 0.85)) * dayK, c = [1, 3, 5].map(i => parseInt(mixHex(sky.sunCol, '#ffffff', 0.45).slice(i, i + 2), 16)).join(','), top = 0.2 * (1 - low) * (1 - over * 0.7) * dayK; return a < 0.02 && top < 0.02 ? null : sky.sun[0] > 295 ? { la: 0, lc: c, ra: a, rc: c, ta: top, tc: c } : { la: a, lc: c, ra: 0, rc: c, ta: top, tc: c }; })() : null;
  // The wind in the trees. Where it is blowing (provWind) the head of every tree leans a dot downwind, two in a gale,
  // and comes back when the gust has gone by; at the edge of a gust it shivers. It is done with the land as it was
  // painted: the top of the tree, with the ground about it, is laid down again a dot to the east, and the eye takes
  // that for the tree giving. The trunk stays where it is. Nothing else that stands goes with it: where a pier, a wall
  // or a roof is in that piece of the land (prov.firm), only the runs of leaf and ground between them are moved, each
  // within itself (provRuns).
  if (prov.overs) { const land = provLand(), gust = wx.gust || 0, x1 = camX + PROV.VW + 4, y1 = camY + PROV.VH + 2;
    for (const o of provNear(camX, camY)) {
      if (!o.tree || o.x1 < camX - 4 || o.x0 > x1 || o.base < camY - 2 || o.y0 > y1) continue;
      const lean = o.sway = provSway(o, T, gust); if (!lean) continue;
      const h = o.base - o.y0, top = Math.max(2, Math.round(h * 0.55)), x = o.x0 - 2, w = o.x1 - o.x0 + 4, y = o.y0 - 1;
      const mid = Math.max(1, Math.round(h * 0.2));
      o.crownEnd = y + top; o.boughEnd = o.crownEnd + mid;      // the shadow and the cut round a traveller follow the same branches
      if (o.runs === undefined) o.runs = provRuns(prov.firm, x, y, w + 2, top + mid);
      if (!o.runs) { ctx.drawImage(land, x, y, w, top, x + lean, y, w, top); if (lean > 1) ctx.drawImage(land, x, y + top, w, mid, x + 1, y + top, w, mid); continue; }
      for (let i = 0, q = o.runs; i < q.length; i += 3) { const d = q[i] < y + top ? lean : lean > 1 ? 1 : 0, n = Math.min(q[i + 2] - d, x + w) - q[i + 1]; if (d && n > 0) ctx.drawImage(land, q[i + 1], q[i], n, 1, q[i + 1] + d, q[i], n, 1); }
    } }
  // When the season turns, the land that was shows a few moments longer and the new one comes up through it.
  if (prov.landWas) { const k = (performance.now() - prov.landTurn) / SEASON_TURN;
    if (!(k < 1)) prov.landWas = null;
    else { ctx.globalAlpha = 1 - k * k * (3 - 2 * k); ctx.drawImage(prov.landWas, camX, camY, PROV.VW, PROV.VH, camX, camY, PROV.VW, PROV.VH); ctx.globalAlpha = 1; } }
  // Snow lying (prov.snowLie: see the end of provLand). It is laid on once, twice, three times as more of it has
  // fallen, so that where it lies deep it is white almost at once and where it lies thin it comes last and goes first.
  if (prov.snowLie && wx.white > 0.02 && prov.landSe === 3) {
    for (let q = 0, n = wx.white * 2.3; q < 3 && n - q > 0; q++) { ctx.globalAlpha = Math.min(1, n - q); ctx.drawImage(prov.snowLie, camX, camY, PROV.VW, PROV.VH, camX, camY, PROV.VW, PROV.VH); }
    ctx.globalAlpha = 1; }
  provSeason(ctx, camX, camY, PROV.VW, PROV.VH, 7, wx);
  const inView =(x, y, m) => x > camX - m && x < camX + PROV.VW + m && y > camY - m && y < camY + PROV.VH + m;
  const M = wildMap();

  // After rain the ground is dark with it, and water stands in the roads and the low places until it dries.
  if (wx.wet > 0.05 && !(wx.white > 0.3)) {
    ctx.fillStyle = 'rgba(20,30,44,' + (0.14 * wx.wet).toFixed(3) + ')'; ctx.fillRect(camX, camY, PROV.VW, PROV.VH);
    const pa = clamp((wx.wet - 0.25) / 0.6, 0, 1);
    if (pa > 0) for (let ty2 = Math.floor(camY / 10); ty2 <= Math.floor((camY + PROV.VH) / 10); ty2++) for (let tx2 = Math.floor(camX / 10); tx2 <= Math.floor((camX + PROV.VW) / 10); tx2++) {
      const v = wildHash(tx2, ty2, 2320); if (v > 0.11) continue;
      const kk = wildTile(tx2 * 10 + 5, ty2 * 10 + 5); if (!(kk === T_ROAD || kk === T_GRASS || kk === T_MEADOW) || (kk !== T_ROAD && v > 0.05) || !wildSeen(tx2 * 10 + 5, ty2 * 10 + 5)) continue;
      const px = tx2 * 10 + 1 + Math.floor(wildHash(ty2, tx2, 2321) * 5), py = ty2 * 10 + 2 + Math.floor(v * 60);
      ctx.globalAlpha = 0.55 * pa; R(px, py, 4, 1, '#5a7c96'); R(px + 1, py + 1, 3, 1, '#4c6c86'); if (Math.sin(T * 1.7 + tx2 * 3 + ty2) > 0.6) R(px + 1, py, 1, 1, '#dcecf6'); ctx.globalAlpha = 1;
    }
  }
  provTracks(ctx, R, inView);
  provRuts(ctx, T, R, inView);
  herdTracks(ctx, R, inView);
  // The wind going over the open ground. It comes across in fronts (provWind), and where a front is passing the grass
  // shows it: blades here and there turned to the light, each for as long as the gust is on it, so that the eye follows
  // the front over the meadow. Standing corn shows it far more, and all of it: a pale line where the ears are bent over
  // and a dark one behind, where they stand again (prov.corn: young corn in its own green, ripe corn in its gold). Not
  // under snow.
  if (!(wx.white > 0.3)) { const gust = wx.gust || 0, CW = 12, CH = 6, corn = prov.corn, cornW = WILD.TW * 2;
    for (let gy = Math.floor(camY / CH) * CH; gy < camY + PROV.VH; gy += CH) for (let gx = Math.floor(camX / CW) * CW; gx < camX + PROV.VW; gx += CW) {
      const g = provWind(gx + 6, gy + 3, T, gust); if (g <= 0.06) continue;      // (asked first, and of the middle of the square: most of the country is in a lull at any moment)
      const hs = wildHash(gx, gy, 2340), x = gx + Math.floor(hs * (CW - 4)), y = gy + Math.floor(wildHash(gy, gx, 2341) * CH);
      const cn = corn ? corn[Math.floor(y / 5) * cornW + Math.floor(x / 5)] : 0;
      if (cn === 3) continue;
      if (cn) { if (!wildSeen(x, y)) continue;
        const xs = Math.floor(x / 5) * 5;      // (the width of the mark, and within it)
        ctx.globalAlpha = Math.round(g * 0.6 * 16) / 16; R(xs, y, 5, 1, cn > 1 ? '#f8ecb0' : '#cfe890');
        if (y % 5 < 4) { ctx.globalAlpha = Math.round(g * 0.4 * 16) / 16; R(xs, y + 1, 5, 1, cn > 1 ? '#8f7a30' : '#5a7a34'); } continue; }
      if (hs > 0.5) continue;
      const kk = wildTile(x, y); if ((kk !== T_MEADOW && kk !== T_GRASS) || !wildSeen(x, y)) continue;
      const len = 4 + Math.floor(hs * 6); if (prov.firm && provRuns(prov.firm, x, y, len, 1)) continue;      // (nor over a pier or a wall that stands in the grass)
      const bend = Math.floor(g * (len - 1));
      ctx.globalAlpha = Math.round(g * (kk === T_MEADOW ? 0.46 : 0.32) * 16) / 16;
      R(x, y, Math.max(1, bend), 1, '#52642f');
      R(x + bend, y, len - bend, 1, '#fff5af');
    }
    ctx.globalAlpha = 1; }
  // Light on the reaches of the river, and the long swell coming in from the west.
  { const flow = wildFlow();
    for (let ty = Math.max(0, Math.floor(camY / 10) - 1); ty <= Math.min(WILD.TH - 1, Math.floor((camY + PROV.VH) / 10) + 1); ty++) {
      for (let tx = Math.max(0, Math.floor(camX / 10) - 1); tx <= Math.min(WILD.TW - 1, Math.floor((camX + PROV.VW) / 10) + 1); tx++) {
        const i = ty * WILD.TW + tx, dir = flow.get(i);
        if (dir) provCurrent(ctx, T, tx, ty, dir, !flow.has(i - 1) || !flow.has(i + 1));
      }
    }
    const wind = wx.gust || 0;
    for (let gy = Math.floor(camY / 8) * 8; gy < camY + PROV.VH; gy += 8) for (let gx = Math.floor(camX / 16) * 16 - 16; gx < camX + PROV.VW; gx += 16) {
      const hs = wildHash(gx, gy, 2330), x = gx + Math.floor(hs * 12), y = gy + Math.floor(wildHash(gy, gx, 2331) * 8);
      if (wildTile(x, y) !== T_WATER || wildTile(x - 7, y) !== T_WATER || wildTile(x + 9, y) !== T_WATER || wildTile(x, y - 6) !== T_WATER || wildTile(x, y + 6) !== T_WATER) continue;
      if (flow.has(Math.floor(y / 10) * WILD.TW + Math.floor(x / 10)) || !wildSeen(x, y)) continue;
      const crest = Math.sin(x * 0.064 + y * 0.032 - T * 0.85 + wildNoise(x / 100, y / 75, 2332) * 4);
      if (crest > 0.25) {
        const a = (crest - 0.25) * 0.82, u = x + Math.round(crest * 3), w = 3 + Math.floor(hs * 5);
        provRipple(ctx, u, y + 1, w + 1, '#0b3854', a * 0.62);
        provRipple(ctx, u, y, w, '#9cdee6', a);
        if (crest > 0.77) provRipple(ctx, u + 2, y - 1, w - 2, '#f0ffff', (crest - 0.77) * 3);
      } else if (crest < -0.42) provRipple(ctx, x, y + 1, 4 + Math.floor(hs * 3), '#062852', (-crest - 0.42) * 0.59);
      if (wind > 0.2 && crest > -0.1) {
        const gust = provWind(x, y, T, wind), p = (T * 1.3 + hs * 7) % 1;
        if (gust < 0.25) continue;
        const u = x + p * 6, a = Math.min(1, wind * gust * 1.5) * (1 - p);
        provRipple(ctx, u, y - 1, 4, '#ffffff', a);
        provRipple(ctx, u + 2, y - 2, 2, '#ffffff', a);
        provRipple(ctx, u - 3, y, 3, '#c3f5ff', a);
      }
    }
    ctx.globalAlpha = 1;
    // and the sun's road across it (provGlitter): by how low the sun stands, and how much of it the sky lets through
    { const low = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0; provGlitter(ctx, T, camX, camY, G.field, -prov.sunNow.lean, sky.sunCol || '#fbeab0', Math.min(1, (prov.sunNow.a / 0.36) * (0.4 + 0.9 * low))); }
  }

  provSurf(ctx, T, camX, camY, wx.gust || 0);
  provPools(ctx, T, camX, camY);
  // Rain: a ring where each drop goes into water, and a splash where it strikes the ground.
  if (wx.rain > 0) { ctx.fillStyle = '#e6f0fa';
    rainDrops(T, wx.rain, 170, PROV_RAIN, (lx, ly, s) => {
      if (s < 0) return; const x = camX + lx, y = camY + ly; if (!wildSeen(x, y)) return;
      ctx.globalAlpha = Math.round((1 - s) * 5) / 8;
      if (wildTile(x, y) === T_WATER) {
        const r = 1 + Math.floor(s * 3), a = ctx.globalAlpha;
        for (const d of [-1, 1]) {
          provRipple(ctx, x + d * r, y, 1, '#e6f0fa', a);
          provRipple(ctx, x - r + 1, y + d, r * 2 - 1, '#e6f0fa', a);
        }
      }
      else if (s < 0.6) { ctx.fillRect(x, y, 1, 1); ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1); }
    });
    ctx.globalAlpha = 1; }
  // the town, with its gate facing you
  const tx = WILD.TOWN.x, ty = WILD.TOWN.y;
  const dark = prov.darkNow = provDark(), lamps = dark > 0.3 ? Math.min(1, (dark - 0.3) * 3) : 0;      // how dark it is, and how far the lamps are lit (as the windows are: see drawMarks)
  const gustNow = prov.gustNow = wx.gust || 0;      // how hard it is blowing this week: for the smoke, and for the flags on the town
  const snowOn = prov.landSe === 3 && typeof document !== 'undefined' ? Math.min(1, (wx.white || 0) * 1.5) : 0;      // how far the snow has come on what is drawn afresh (provSnowCap), as it has on the land
  if (inView(tx, ty, 70)) {
    drawTown(ctx, T, R, tx, ty, tier(), dark, snowOn);
    if (lamps) {
      for (const [lx, ly, lr] of [[-32, -12, 15], [-11, -12, 12], [-30, 5, 10], [10, -6, 12]]) provGlow(ctx, tx + lx, ty + ly, lr, '255,175,82', (0.031 * lamps).toFixed(3));
      for (const g of townGates()) provGlow(ctx, g.x, g.y - 4, 7, '255,166,64', ((0.044 + 0.008 * Math.sin(T * 9 + g.y)) * lamps).toFixed(3));
    }
  }
  drawOutPlaces(ctx, T, R, inView, dark, lamps, snowOn);      // the arena, the temple, the record house and the tavern, under its walls
  // places: the ones you have come upon, and anything a clue has marked
  const sites = wildSites();
  for (const s of sites) { if (!inView(s.x, s.y, 30) || !siteShown(s) || !wildSeen(s.x, s.y)) continue; if (M.marks[s.id] && !siteDone(s)) provInkIcon(ctx, s, T); provIcon(ctx, s, T, siteDone(s));
    if (snowOn > 0.03) { ctx.globalAlpha = snowOn; ctx.drawImage(iconSnow(s, T), Math.round(s.x) - 40, Math.round(s.y) - 50); ctx.globalAlpha = 1; } }
  // Everything that moves: north to south, so that whoever is nearer is in front, each with its shadow under it, and
  // whatever stands tall painted again over those behind it (provRec).
  // smoke: from the town's hearths, and from any hearth or camp you can see
  // (It goes with the wind, as the trees do: nearly straight up in a lull, leaning over as a front comes across, and on
  // a windy day laid flat along the roofs and torn off short.)
  const smoke = (sx, sy, n) => { const blow = Math.min(1, gustNow * 0.5 + provWind(sx, sy, T, gustNow) * (0.35 + 0.5 * gustNow));
    for (let i = 0; i < n; i++) { const q = (T * 0.28 + i / n) % 1; ctx.globalAlpha = 0.5 * (1 - q) * (1 - 0.35 * blow); R(sx + Math.sin(q * 5 + i) * 3 * (1 - 0.6 * blow) + q * (6 + 30 * blow), sy - q * (22 - 13 * blow), 3 + Math.round(q * 3), 2 + Math.round(q * 2), '#d8d4cc'); } ctx.globalAlpha = 1; };
  prov.white = wx.white || 0; prov.wetNow = wx.wet || 0;      // (for the track the column leaves: see provStep)
  prov.rainy = wx.rain > 0.25 || wx.snow > 0.25; prov.rainNow = wx.rain || 0; prov.dry = !prov.rainy && !(wx.wet > 0.25) && !(wx.white > 0.2);      // hoods go up in the one, and dust rises off the roads in the other
  provRec.begin(); provMovers(provRec.ctx, T, provRec.R, inView); drawMarks(provRec.ctx, T, provRec.R, inView, dark, smoke, ctx); drawOutFolk(provRec.ctx, T, inView, dark);
  provRec.paint(ctx, camX, camY, prov.sunNow, T);
  if (lamps) provRec.lamps(g => {      // those who carry a light: the flame of it, and its round on the ground
    const fk = g.folk ? PROV.FIG : 1, lx = Math.round(g.x) + Math.round(4 * fk), ly = Math.round(g.y) - Math.round(11 * fk), fl = Math.sin(T * 11 + g.x) > 0 ? 1 : 0;
    if (!inView(lx, ly, 30)) return;
    ctx.globalAlpha = lamps; R(lx, ly - fl, 1, 2 + fl, '#f5c04a'); R(lx, ly - 1 - fl, 1, 1, '#fff0b0'); ctx.globalAlpha = 1;
    provGlow(ctx, lx, ly + 4, g.lamp, '255,180,90', (0.06 * lamps).toFixed(3));
  });
  provLeaves(ctx, T, camX, camY, wx.gust || 0);
  drawBirds(ctx, T, R, inView);
  drawAmbient(ctx, T, R, camX, camY, false);
  // the morning's mist over the low ground: most in autumn and least in summer, and none in wind or rain
  provMist(ctx, T, camX, camY, clamp(1 - dayPart() / 0.22, 0, 1) * [0.8, 0.45, 1, 0.9][typeof sceneSeason === 'function' ? sceneSeason() : 0] * (1 - (wx.gust || 0)) * (1 - (wx.rain || 0)) * (1 - (wx.snow || 0) * 0.6));
  if (prov.path && prov.path.length) {         // alternate the arrows with gold studs, counted from the destination
    for (let i = prov.path.length - 2; i >= 0; i -= 2) {
      const a = prov.path[i];
      if (!inView(a.x, a.y, 4) || Math.hypot(a.x - F.x, a.y - F.y) < 7) continue;
      R(a.x - 2, a.y - 1, 5, 3, '#57230b'); R(a.x - 1, a.y - 2, 3, 5, '#57230b');
      R(a.x - 1, a.y - 1, 3, 3, '#ffcd50'); R(a.x - 1, a.y - 1, 2, 2, '#fff6b3');
    }
    const e = prov.path[prov.path.length - 1];
    wayArrows(R, prov.path, 2);
    ctx.globalAlpha = 0.5 + 0.4 * Math.sin(T * 6); R(e.x - 3, e.y - 1, 7, 2, '#f5d584'); R(e.x - 1, e.y - 3, 2, 7, '#f5d584'); ctx.globalAlpha = 1;
  }
  // smoke from the town's hearths, and from any camp you can see
  if (inView(tx, ty, 70)) provTownSmoke(R, T, tx, ty, gustNow);
  { const tv = outPlace('rivals'); if (inView(tv.x, tv.y, 40)) smoke(tv.x + 5, tv.y - 23, 3); }      // and from the tavern's
  // the water running in the aqueduct, down from the hills to the town: light travelling along the channel
  if (prov.aqLine) { const L2 = prov.aqLine, lens = []; let tot = 0; for (let q = 0; q < L2.length - 1; q++) { lens.push(Math.hypot(L2[q + 1][0] - L2[q][0], L2[q + 1][1] - L2[q][1])); tot += lens[q]; }
    const n = Math.max(1, Math.floor(tot / 13));
    for (let q = 0; q < n; q++) {
      let d = tot - ((T * 22 + q * 13 + wildHash(q, 7, 1500) * 6) % tot), sg = 0; while (sg < lens.length - 1 && d > lens[sg]) { d -= lens[sg]; sg++; }
      const f = d / lens[sg], gx = Math.round(L2[sg][0] + (L2[sg + 1][0] - L2[sg][0]) * f), gy = Math.round(L2[sg][1] + (L2[sg + 1][1] - L2[sg][1]) * f);
      if (!inView(gx, gy, 6) || !wildSeen(gx, gy)) continue;
      const steep = Math.abs(L2[sg + 1][1] - L2[sg][1]) > Math.abs(L2[sg + 1][0] - L2[sg][0]) * 1.5;
      R(gx - 1, gy - 10, steep ? 1 : 2, steep ? 2 : 1, q % 3 ? '#b4d6ea' : '#e6f3fa'); if (q % 4 === 0) R(steep ? gx : gx + 2, steep ? gy - 8 : gy - 10, 1, 1, '#9ccbe8');
    }
  }
  for (const sm of (prov.smokes || [])) if (inView(sm.x, sm.y, 30) && wildSeen(sm.x, sm.y)) smoke(sm.x, sm.y, 3);      // every hearth out in the country
  // the smoke of a place stands up over it and can be seen a long way: thin and pale from a hearth, thick and dark
  // from the fires of a camp, and the more men in the camp the higher it goes
  for (const s of sites) { if (!inView(s.x, s.y, 80) || !wildSeen(s.x, s.y) || !siteShown(s) || siteDone(s)) continue;
    const host = s.kind === 'camp' || s.kind === 'chief' || s.kind === 'slavers', home = ['hamlet', 'healer', 'deserter', 'master', 'merchant'].includes(s.kind);
    if (!host && !home) continue;
    const n = host ? 4 + (s.tier || 1) : 3, rise = host ? 30 + (s.tier || 1) * 7 : 24, lean = Math.sin(T * 0.13 + s.x) * 5 + 6;
    for (let i = 0; i < n; i++) { const q = (T * 0.2 + i / n + s.x * 0.01) % 1; ctx.globalAlpha = (host ? 0.5 : 0.42) * (1 - q); R(s.x + Math.sin(q * 5 + i) * 3 + q * lean, s.y - 6 - q * rise, 3 + Math.round(q * (host ? 6 : 3)), 2 + Math.round(q * (host ? 4 : 2)), host ? '#a8a49c' : '#dcd8d0'); } ctx.globalAlpha = 1; }
  // the shadows of the clouds, on the country and all that stands on it: under the birds, and under the chart of what
  // has not been walked, which is ink on a table and has no weather
  provClouds(ctx, T, camX, camY, sky, wx);
  provSwifts(R, T, camX, camY, wx);

  provDaylight(ctx, T, camX, camY, sky, wx);
  // Fog. Over whatever you have not walked lies what the old maps say of it: the chart of the province itself (provChart),
  // close to and faint, where there used to be the same few marks set out in rows. At the edge of what you have walked it
  // frays: each quarter of a square is whole, half or nearly gone. The shape of it is laid down first on a sheet of its
  // own, the chart is let through that shape and nowhere else, and the sheet is laid over the country.
  // (The sheet is kept, and made again only when the map has moved or the fog has: what it is made of is where the map
  // is and which squares of it are walked, and nothing else. It was a fifth of the blocks of every frame of the map. The
  // stand-in for the page that the tests paint on is made it afresh every time, as it always was.)
  { const Fg = WILD.FOG, sheet = prov.fogCv || (prov.fogCv = Object.assign(document.createElement('canvas'), { width: PROV.VW, height: PROV.VH })), fc = sheet.getContext('2d'); let any = false;
    const fx0 = Math.floor(camX / Fg), fx1 = Math.floor((camX + PROV.VW) / Fg), fy0 = Math.floor(camY / Fg), fy1 = Math.floor((camY + PROV.VH) / Fg), fw = fx1 - fx0 + 3;
    const seen = new Uint8Array(fw * (fy1 - fy0 + 3));      // (each square the sheet is made from, and those round them, and whether it is walked)
    for (let fy = fy0 - 1, i = 0; fy <= fy1 + 1; fy++) for (let fx = fx0 - 1; fx <= fx1 + 1; fx++, i++) seen[i] = fogAt(fx, fy) ? 1 : 0;
    const was = prov.fogWas, keeps = typeof CanvasRenderingContext2D === 'function' && fc instanceof CanvasRenderingContext2D;
    const same = keeps && was && was.camX === camX && was.camY === camY && was.seen.length === seen.length && was.seen.every((v, i) => v === seen[i]) && (!was.any || was.chart === provChart(FOG_CHART, true));
    if (same) { if (was.any) ctx.drawImage(sheet, camX, camY); }
    else {
      prov.fogWas = null;
      fc.globalCompositeOperation = 'source-over'; fc.clearRect(0, 0, PROV.VW, PROV.VH); fc.fillStyle = '#000';
      for (let fy = Math.floor(camY / Fg); fy <= Math.floor((camY + PROV.VH) / Fg); fy++) for (let fx = Math.floor(camX / Fg); fx <= Math.floor((camX + PROV.VW) / Fg); fx++) {
        if (fogAt(fx, fy)) continue;
        any = true;
        const cl = fogAt(fx - 1, fy), cr = fogAt(fx + 1, fy), cu = fogAt(fx, fy - 1), cd = fogAt(fx, fy + 1), x = fx * Fg - camX, y = fy * Fg - camY;
        if (!(cl || cr || cu || cd)) { fc.fillRect(x, y, Fg, Fg); continue; }
        for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
          const open = (qx ? cr : cl ? 1 : 0) + (qy ? cd : cu ? 1 : 0), X = x + qx * 10, Y = y + qy * 10;
          if (!open) { fc.fillRect(X, Y, 10, 10); continue; }
          for (let py = 0; py < 10; py += 2) for (let px = 0; px < 10; px += 2) {
            const near = Math.min(qx ? (cr ? 8 - px : 99) : (cl ? px : 99), qy ? (cd ? 8 - py : 99) : (cu ? py : 99));       // how far in from the open side
            if (wildHash(X + camX + px, Y + camY + py, 3) * 9 < near + (open > 1 ? -1 : 1.5)) fc.fillRect(X + px, Y + py, 2, 2);
          }
        }
      }
      if (any) {
        const chart = provChart(FOG_CHART, true), q = chart.width / WILD.W;
        fc.imageSmoothingEnabled = false; fc.globalCompositeOperation = 'source-in';
        fc.drawImage(chart, camX * q, camY * q, PROV.VW * q, PROV.VH * q, 0, 0, PROV.VW, PROV.VH);
        fc.globalCompositeOperation = 'source-atop'; fc.fillStyle = 'rgba(220,202,162,.32)'; fc.fillRect(0, 0, PROV.VW, PROV.VH);      // old ink, gone pale
        fc.globalCompositeOperation = 'source-over';
        ctx.drawImage(sheet, camX, camY);
      }
      if (keeps) prov.fogWas = { camX, camY, seen, any, chart: any ? provChart(FOG_CHART, true) : null };
    }
  }
  ctx.globalAlpha = 1;

  // the hour and the weather on all of it: the colour of the light, a brand in the dark, rain
  drawSky(ctx, T, camX, camY, sky, wx);
  if (sky.tint !== '#ffffff') { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = sky.tint; ctx.fillRect(camX, camY, PROV.VW, PROV.VH); ctx.globalCompositeOperation = 'source-over'; }
  if (wx.over > 0) { ctx.fillStyle = `rgba(40,45,60,${(0.12 * wx.over).toFixed(3)})`; ctx.fillRect(camX, camY, PROV.VW, PROV.VH); }
  // The column's own light: the brand the lanista carries once the lamps are lit, and the fire when camp is made.
  const camped = campUp() >= 0, flame = campFlame(), fl = Math.sin(T * 11) > 0 ? 1 : 0;
  if (camped) { if (flame > 0.15) provGlow(ctx, Math.round(F.x) + 10, Math.round(F.y) + 1, Math.round(36 * flame), '255,150,60', (0.1 * flame).toFixed(3)); }
  else if (lamps) provGlow(ctx, F.x, F.y - Math.round(8 * PROV.FIG), 24, '255,170,80', (0.08 * lamps).toFixed(3));
  provNight(ctx, camX, camY, provGloom(sky), T);
  if (dark > 0.3 && !(wx.over > 0.6)) provGlitter(ctx, T * 0.6, camX, camY, F, 1, '#dbe6f6', Math.min(0.7, (dark - 0.3) * 1.4) * (1 - (wx.over || 0)));      // the moon's road on the water: over the dark, which it is the one thing to break
  if (dark > 0.3) drawAmbient(ctx, T, (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }, camX, camY, true);      // what shows only in the dark
  if (lamps && !camped) { const fk = PROV.FIG, bx = F.x + (prov.face === 'left' ? -1 : 1) * Math.round(5 * fk); ctx.globalAlpha = lamps; R(bx, F.y - Math.round(13 * fk) - fl, 2, 3 + fl, '#e2702a'); R(bx, F.y - Math.round(10 * fk), 1, Math.round(4 * fk), '#3a2a1c'); ctx.globalAlpha = 1; }
  ctx.save(); ctx.translate(camX, camY); provRain(ctx, camX, camY, T, wx.rain, wx.gust || 0); if (typeof sceneSnow === 'function') { sceneSnow(ctx, PROV.VW, PROV.VH, T, wx.snow, 140); sceneStorm(ctx, PROV.VW, PROV.VH, T, wx); } sceneVignette(ctx, PROV.VW, PROV.VH, 0.26); ctx.restore();

  if (!camped && F.y > camY + 44) provStandard(ctx, R, F, T);
  const el = facLvl('eagle');
  if (el > 0) provEagle(R, F, T, el);
  // names, and marks that show even through the fog
  // a name on the map, with a red pip for each skull of danger
  const tag0 = (x, y, text, col, bg, pips) => { const tw = provTextW(text), w = tw + 6 + (pips ? pips * 5 + 2 : 0), x0 = Math.round(x - w / 2); x = x0 + w / 2; provPlate(ctx, x0 - 2, y - 9, w + 4, 13, bg); provText(ctx, text, x0 + 3, y - 5, col || '#f2e6cc'); for (let i = 0; i < (pips || 0); i++) { R(x - w / 2 + tw + 6 + i * 5, y - 5, 4, 4, '#e2695c'); R(x - w / 2 + tw + 7 + i * 5, y - 2, 2, 2, '#e2695c'); R(x - w / 2 + tw + 7 + i * 5, y - 4, 1, 1, '#2a1a0c'); R(x - w / 2 + tw + 9 + i * 5, y - 4, 1, 1, '#2a1a0c'); } };
  const tag = (x, y, ...rest) => { if (LU <= 1) return tag0(x, y, ...rest); ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(LU, LU); tag0(0, 0, ...rest); ctx.restore(); };      // the same, grown about the spot it names
  if (inView(tx, ty, 70)) tag(tx - 12, ty - 38, 'HOME', '#2a1a0c', '#f5d584');
  // The places under the walls are always named, as the doors of the town are: the arena with the day of its games,
  // and how many bouts wait there. Whichever the mouse is on, or the column is bound for, is in gold; and the
  // steward's arrow stands over the one he wants you at.
  { const marks = typeof villageMarks === 'function' ? villageMarks() : {}, dg = daysToGames(), hot = prov.hot;
    for (const p of OUT_PLACES) {
      if (!inView(p.x, p.y, 60)) continue;
      const on = hot === p.key || (prov.bound && prov.bound.key === p.key);
      const text = p.key !== 'arena' ? p.name.toUpperCase() : dg === 0 ? $t('province.drawProvince.text.arena_this_week') : arenaShut() ? $t('province.drawProvince.text.arena_shut') : $t('province.drawProvince.text.arena_dg_week_v', { dg, v: dg === 1 ? '' : 'S' });
      tag(p.x, p.y + 14, text, on ? '#2a1a0c' : p.key === 'arena' && dg === 0 ? '#f5d584' : '#f2e6cc', on ? '#f5d584' : null);
      if (marks[p.key]) { const m = String(marks[p.key]), w0 = provTextW(text) + 6, bx = Math.round(p.x - w0 / 2) + w0 + 1; const box = () => { R(0, -7, provTextW(m) + 4, 9, '#c23b2e'); provText(ctx, m, 2, -5, '#fff'); };
        ctx.save(); ctx.translate(LU <= 1 ? bx : Math.round(p.x) + (bx - Math.round(p.x)) * LU, p.y + 14); ctx.scale(LU, LU); box(); ctx.restore(); }
      if (typeof ui !== 'undefined' && ui.wayTo === p.key) { const ay = p.y - p.h - 14 + Math.round(Math.sin(T * 6) * 2); R(p.x - 1, ay, 3, 6, '#f5d584'); R(p.x - 3, ay + 6, 7, 1, '#f5d584'); R(p.x - 2, ay + 7, 5, 1, '#f5d584'); R(p.x - 1, ay + 8, 3, 1, '#f5d584'); R(p.x, ay + 9, 1, 1, '#f5d584'); }
    } }
  for (const s of sites) {
    if (!inView(s.x, s.y, 40)) continue;
    const seen = wildSeen(s.x, s.y), mark = M.marks[s.id] && !siteDone(s);
    if (mark) { const b = Math.round(Math.sin(T * 5) * 2); ctx.globalAlpha = 0.9; R(s.x - 1, s.y - 26 + b, 3, 7, '#f5d584'); R(s.x - 1, s.y - 17 + b, 3, 2, '#f5d584'); ctx.globalAlpha = 1; if (!seen) for (let i = -3; i <= 3; i++) { R(s.x + i, s.y + i, 2, 2, '#8a2a20'); R(s.x + i, s.y - i, 2, 2, '#8a2a20'); } }
    if (!(seen && siteShown(s)) && !mark) continue;
    const near = Math.hypot(s.x - F.x, s.y - F.y) < 90;
    if (siteDone(s)) { if (near) tag(s.x, s.y + 16, s.name.toUpperCase() + '  -  ' + doneWord(s).toUpperCase(), SITE_GONE.includes(s.kind) ? '#a8947a' : '#c9b47e'); continue; }
    if (near || mark) tag(s.x, s.y + 16, s.name.toUpperCase(), mark ? '#f5d584' : '#f2e6cc', null, siteDanger(s));
  }
  provSigns(F, sites, LU, tag);
  // the regions' names, written across the country in old ink
  // ink with a pale edge, so a name reads over forest and fell as it does over open ground
  for (const r of WILD_REGIONS) if (inView(r.x, r.y, 120)) { const nm = r.name.toUpperCase(), nx = Math.round(r.x - provTextW(nm, 'tall') / 2), ny = Math.round(r.y) - 7, dim = 1 - 0.8 * Math.min(1, provGloom(sky)); ctx.globalAlpha = dim * 0.5; for (const [ox, oy] of [[-1, 0], [2, 0], [0, -1], [1, -1], [0, 1], [1, 1]]) provText(ctx, nm, nx + ox, ny + oy, '#ecdcb4', 'tall'); ctx.globalAlpha = dim * 0.92; provText(ctx, nm, nx, ny, '#3a2610', 'tall'); provText(ctx, nm, nx + 1, ny, '#3a2610', 'tall'); ctx.globalAlpha = 1; }      // (each stroke two dots thick, as ink is; and the pale edge round it)

  // on the glass: where you are, and how to move
  ctx.setTransform(S * LU, 0, 0, S * LU, 0, 0);
  const where = wildRegion(F.x, F.y).toUpperCase(), ww = provTextW(where, 'tall', { track: -2 }), danger = wildTier(F.x, F.y);
  provPlate(ctx, 4, 4, Math.max(96, ww + 14 + danger * 6), 14, '#381a11', '#f7cf78');
  provText(ctx, where, 9, 7, '#ffe7ad', 'tall', { track: -2 });
  for (let i = 0; i < danger; i++) { ctx.fillStyle = '#e2695c'; ctx.fillRect(ww + 14 + i * 6, 7, 5, 4); ctx.fillRect(ww + 15 + i * 6, 11, 3, 2); ctx.fillStyle = '#2a1a0c'; ctx.fillRect(ww + 15 + i * 6, 8, 1, 1); ctx.fillRect(ww + 17 + i * 6, 8, 1, 1); }
  provDial(ctx, 4, 18);
  ctx.setTransform(S, 0, 0, S, 0, 0);
  if (LU <= 1.25 && (F.x - camX < PROV.VW - 55 || F.y - camY > 90)) provRose(ctx, PROV.VW - 46, 7);
  // at the edge of the view: which way home is, and which way to anything a clue has marked
  const point = (wx, wy, label, col, bg) => {
    if (wx > camX + 10 && wx < camX + PROV.VW - 10 && wy > camY + 10 && wy < camY + PROV.VH - 10) return;
    const cx = PROV.VW / 2, cy = PROV.VH / 2, dx = wx - (camX + cx), dy = wy - (camY + cy), k = Math.min((cx - 26) / Math.abs(dx || 0.01), (cy - 22) / Math.abs(dy || 0.01));
    const px = Math.round(cx + dx * k), py = Math.round(cy + dy * k), d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d, w = Math.ceil(provTextW(label) * LU) + 6, x0 = Math.round(px - w / 2);
    ctx.fillStyle = bg; ctx.fillRect(x0, py - Math.round(5 * LU), w, Math.round(9 * LU)); provDry(ctx, x0, py - Math.round(5 * LU), w, Math.round(9 * LU));
    for (let i = 0; i < 5; i++) ctx.fillRect(Math.round(px + ux * (w / 2 + 1 + i) - (4 - i) * Math.abs(uy)), Math.round(py + uy * (6 + i) - (4 - i) * Math.abs(ux)), 1 + Math.round((4 - i) * 2 * Math.abs(uy)), 1 + Math.round((4 - i) * 2 * Math.abs(ux)));
    ctx.save(); ctx.translate(x0 + 3, py - Math.round(5 * LU) + Math.round(2 * LU)); ctx.scale(LU, LU); provText(ctx, label, 0, 0, col); ctx.restore();
  };
  for (const s of sites) if (M.marks[s.id] && !siteDone(s) && siteLive(s)) point(s.x, s.y, s.kind === 'cache' ? 'DIG' : s.kind === 'herb' ? 'HERB' : QUEST_SITE[s.kind] || s.journey ? 'JOURNEY' : s.kind === 'tale' || s.kind === 'vault' ? 'STORY' : ['deserter', 'battlefield', 'chief', 'barrow'].includes(s.kind) ? 'EAGLE' : 'MARKED', '#2a1a0c', '#f5d584');
  point(tx, ty, 'HOME', '#2a1a0c', '#f1ead8');
  // whatever the mouse is on says what it is
  const hv = provHover();
  if (hv) {
    const [lines, sk] = hoverLines(hv), hx = hv.x - camX, hy = hv.y - camY, ex = clamp(hx, 14, PROV.VW - 14), ey = clamp(hy, 22, PROV.VH - 14);
    ctx.strokeStyle = 'rgba(245,213,132,.8)'; ctx.lineWidth = 1;
    if (ex !== hx || ey !== hy) {      // (a place in the list that is off the map as it is shown: an arrow at the edge points the way to it, with its card)
      const a = Math.atan2(hy - ey, hx - ex), c = Math.cos(a), s = Math.sin(a), pt = (f, g) => [Math.round(ex + c * f - s * g) + 0.5, Math.round(ey + s * f + c * g) + 0.5];
      provCard(ctx, ex - c * 16, ey - s * 16 - 6, lines, sk, LU, PROV.VW, PROV.VH);
      ctx.fillStyle = '#e0aa3e'; ctx.strokeStyle = '#100a06'; ctx.beginPath(); ctx.moveTo(...pt(9, 0)); ctx.lineTo(...pt(-6, -8)); ctx.lineTo(...pt(-2, 0)); ctx.lineTo(...pt(-6, 8)); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      if (hv.out) ctx.strokeRect(Math.round(hx - hv.out.w / 2) - 1.5, Math.round(hy - hv.out.h) - 1.5, hv.out.w + 3, hv.out.h + 6); else ctx.strokeRect(Math.round(hx) - 11.5, Math.round(hy) - 12.5, 23, 20);
      provCard(ctx, hx, hy - (hv.out ? hv.out.h : 8), lines, sk, LU, PROV.VW, PROV.VH);
    }
  }
  // night falls when camp is made, and lifts again
  if (campUp() >= 0) {
    const a = campNight();
    const fx = F.x - camX + 10, fy = F.y - camY + 2, fl = Math.sin(T * 14) > 0 ? 1 : 0;      // (the dark itself, and the fire's light in it, are laid with the rest: provNight)
    ctx.globalAlpha = a;
    // (the fire is the camp's own now, with the tents and the men about it: see provMovers)
    { const nx = Math.round(PROV.VW / 2 - provTextW($t('province.drawProvince.nx.the_week_ends'), 'tall', { fat: 1 }) / 2); provText(ctx, $t('province.drawProvince.nx.the_week_ends'), nx, 32, '#e8dcc0', 'tall', { fat: 1 }); }      // (in the tall hand, as the regions are named)
    ctx.globalAlpha = 1;
  }
  const mw = marchWord(), pk = hv && hv.out ? null : !hv && !mw ? provPeek() : (hv ? provPeek() : null);      // (a place under the walls says for itself that it costs no time)
  // Keep the words at the foot centred where they fit, shifting a long line clear of the little map at the left.
  const foot = (w, f) => {
    const left = PROV.VW / 4, s = Math.min(LU, (PROV.VW - left - 6) / w);
    const x = Math.max(PROV.VW / 2, left + w * s / 2);
    ctx.save(); ctx.translate(x, PROV.VH); ctx.scale(s, s); ctx.translate(-PROV.VW / 2, -PROV.VH); f(); ctx.restore();
  };
  const slip = (text, y, col, bg) => { const w = provTextW(text) + 12, x0 = Math.round(PROV.VW / 2 - w / 2); foot(w, () => { provPlate(ctx, x0, y - 1, w, 13, bg); provText(ctx, text, x0 + 6, y + 3, col); }); };
  if (mw) slip(mw.text, PROV.VH - 31, mw.miss ? '#f08a7c' : '#f5d584', 'rgba(24,16,10,.88)');
  if (pk && prov.mouse) {                    // by the mouse: what the march there would take
    const t = daysWord(pk.days).toUpperCase(), w = provTextW(t) + 8, mx = Math.round(clamp(prov.mouse.u * PROV.VW + 8, 2, PROV.VW - w - 2)), my = Math.round(clamp(prov.mouse.v * PROV.VH + (hv ? 16 : 10), 12, PROV.VH - 36));
    ctx.fillStyle = 'rgba(24,16,10,.88)'; ctx.fillRect(mx, my, w, 9); provDry(ctx, mx, my, w, 9); provText(ctx, t, mx + 4, my + 2, pk.days < 0 ? '#f08a7c' : pk.days === 0 ? '#9fce86' : '#f5d584');
  }
  prov.hot = hv && hv.out ? hv.out.key : null;
  const tip = prov.tied > performance.now() ? tiedWord() : prov.hint > performance.now() ? $t('province.drawProvince.tip.you_cannot_walk_there') : homeGround(F.x, F.y) && !mw ? $t('province.drawProvince.tip.w_a_s_d_or_click_to_walk_click_a', { v: wildFree() ? $t('province.drawProvince.tip.m_for_the_whole_map') : '' }) : '';
  if (tip) slip(tip, PROV.VH - 17, '#f5d584', 'rgba(24,16,10,.8)');
}
const town = F => Math.hypot(F.x - WILD.TOWN.x, F.y - WILD.TOWN.y);

// ---------- the chart ----------
// A chart is 960 dots across. Its marks, its letters and the measure of a march all use this scale.
const CHART_K = 960 / WILD.W;

// On the big sheet the high ground is a run of ridges with the light on the western face.
// Keep the ink clear of the line of the water. The close chart under the fog has its own,
// smaller marks, since there it is seen a tile at a time.
function chartRelief(k, tx, ty, a, b, G1) {
  if (k === T_HILL) {
    if (a > 0.14) return;
    const c = '#865838';
    G1(-4, 0, 2, 1, c); G1(-3, -1, 2, 1, c); G1(-1, -2, 3, 1, c); G1(2, -1, 1, 1, c); G1(3, 0, 2, 1, c);
    G1(-1, -1, 2, 1, '#ffedbe'); G1(1, -1, 1, 2, '#b7824d'); G1(2, 0, 1, 1, '#c69459');
    if (b > 0.55) { G1(3, -2, 2, 1, c); G1(5, -1, 2, 1, c); }
  } else if (k === T_PEAK) {
    if (a > 0.15) return;
    const n = 5 + Math.floor(b * 5), snow = n >= 7 && wildRegion(tx * 10 + 5, ty * 10 + 5) === $t('wilds.WILD_REGIONS.name.the_high_fells');
    for (let i = 0; i < n; i++) {
      const y = i - n, ridge = Math.floor(i / 3), right = Math.ceil(i * 0.8);
      if (i) {
        G1(1 - i, y, i + ridge, 1, snow && i < 4 ? '#fffbee' : '#f5daac');
        G1(ridge, y, right - ridge, 1, snow && i < 3 ? '#c9d4cb' : i % 3 === 2 ? '#b38f70' : '#93725b');
        if (i > 4) G1(2 - i, y, 1, 1, '#c39665');
      }
      G1(-i, y, 1, 1, '#694c38'); G1(right, y, 1, 1, '#563f32');
    }
  } else if (k === T_FOREST) {
    if (a > 0.32) return;
    const fir = b > 0.66 || wildRegion(tx * 10 + 5, ty * 10 + 5) === $t('wilds.WILD_REGIONS.name.greywood');
    G1(0, -1, 1, 2, '#59402d');
    G1(1, 0, 3, 1, 'rgba(74,63,31,.32)');
    if (fir) {
      G1(0, -6, 1, 2, '#344638'); G1(-1, -4, 3, 2, '#344638'); G1(-2, -2, 5, 1, '#344638');
      G1(0, -4, 1, 2, '#81945a'); G1(-1, -2, 1, 1, '#81945a');
    } else {
      G1(-1, -5, 3, 4, '#3e502c'); G1(-2, -4, 5, 2, '#3e502c');
      G1(-1, -4, 2, 2, '#829345'); G1(-1, -4, 1, 1, '#c9c271');
    }
  } else {
    if (a > 0.22) return;
    G1(-3, 0, 6, 1, '#4d7366'); G1(-1, 2, 4, 1, '#82977e');
    G1(-2, -2, 1, 2, '#667440'); G1(0, -3, 1, 3, '#495636'); G1(1, -4, 1, 1, '#495636'); G1(2, -1, 1, 1, '#667440');
  }
}

// The whole province is not the country itself made small. It is a chart of it, drawn in ink on parchment as the old
// maps are that show through the fog: the sea a pale wash with the coast inked and lined again offshore, woods a scatter
// of small trees, hills and mountains drawn as hills and mountains, the marsh in tufts, the roads in brown ink, a rose
// for the north and a bar for a day's march. The terrain is drawn once at each size (w: across, in the canvas's
// own dots) and kept; the coast is the same wandering line the country itself has (prov.wetLie).
// (bare: the country and nothing else, as it lies under the fog close to: no border, no rose, and none of what stands
// in the country, which is for whoever goes there to find.)
function provChart(w, bare) {
  const key = bare ? w + ':bare' : w, kept = prov.charts || (prov.charts = {});
  if (kept[key]) return kept[key];
  provLand();
  const L = wildLand(), TW = WILD.TW, TH = WILD.TH, p = Math.max(2, Math.round(w / TW)), W = TW * p, H = TH * p, g = Math.max(1, Math.round(p / 4));      // p: dots to a tile; g: how thick a line of ink is
  const chart = document.createElement('canvas'); chart.width = W; chart.height = H;
  const c = chart.getContext('2d'), R = (x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(x, y, ww, hh); };
  const cl = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v), at = (tx, ty) => L.t[cl(ty, TH) * TW + cl(tx, TW)], wetK = k => k === T_WATER || k === T_BRIDGE, hh = (x, y, n) => wildHash(x, y, 2100 + n);
  const INK = '#4a3520', lie = prov.wetLie;
  // what is water, dot by dot: by the tile where it is all one thing, and by the line of the shore where land and water meet
  const wet = new Uint8Array(W * H);
  // The river is laid out in straight reaches, and on a sheet this size it showed: a ruled line from the fells to the bay.
  // The old maps draw a river winding, more than it does, and so does this one: on the chart of the whole province (not
  // under the fog close to, where it must meet the river itself) its line is carried a little to one side and the other
  // as it goes. Not where a road crosses it, nor where it comes to a lake or the sea: there it is where it is. The
  // country itself is not changed by this, and neither is the way anybody walks.
  let bend = null;
  if (!bare && lie && typeof wildFlow === 'function') {
    const flow = wildFlow(), calm = new Uint8Array(TW * TH).fill(9); let cur = [];
    for (let i = 0; i < TW * TH; i++) { const k = L.t[i]; if (k === T_BRIDGE || (k === T_WATER && !flow.has(i))) { calm[i] = 0; cur.push(i); } }      // how far each tile is from a crossing, or from water that is not the river
    for (let d = 1; d < 7 && cur.length; d++) { const nx = []; for (const i of cur) { const cx = i % TW, cy = (i - cx) / TW; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const ax = cx + dx, ay = cy + dy; if (ax < 0 || ay < 0 || ax >= TW || ay >= TH) continue; const j = ay * TW + ax; if (calm[j] > d) { calm[j] = d; nx.push(j); } } } cur = nx; }
    const a0 = WILD_RIVER[0], a1 = WILD_RIVER[WILD_RIVER.length - 1], an = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
    bend = { flow, calm, ux: (a1[0] - a0[0]) / an, uy: (a1[1] - a0[1]) / an };
  }
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    const k0 = wetK(at(tx, ty)); let mixed = false;
    if (lie) for (let dy = -1; dy <= 1 && !mixed; dy++) for (let dx = -1; dx <= 1; dx++) if (wetK(at(tx + dx, ty + dy)) !== k0) { mixed = true; break; }
    let bx = 0, by = 0, sway = 0;      // which way the river is carried here, and how far at the most
    if (mixed && bend) { let key = -1; for (let r = 0; r <= 2 && key < 0; r++) for (let dy = -r; dy <= r && key < 0; dy++) for (let dx = -r; dx <= r; dx++) { const j = cl(ty + dy, TH) * TW + cl(tx + dx, TW); if (bend.flow.has(j)) { key = j; break; } }
      if (key >= 0) { const dir = bend.flow.get(key); sway = 10 * Math.max(0, Math.min(1, (bend.calm[key] - 1) / 4)); bx = -dir[1]; by = dir[0]; } }
    for (let py = 0; py < p; py++) for (let px = 0; px < p; px++) {
      let wx = (tx * p + px + 0.5) * 10 / p, wy = (ty * p + py + 0.5) * 10 / p;
      if (sway) { const al = wx * bend.ux + wy * bend.uy, off = sway * Math.sin(al / 36 + 1.4 * Math.sin(al / 95)); wx -= bx * off; wy -= by * off; }
      wet[(ty * p + py) * W + tx * p + px] = mixed ? (lie(wx, wy) > 0 ? 1 : 0) : (k0 ? 1 : 0);
    }
  }
  // how far each dot is from the shore, in thirds of a dot: over the water, and (far enough for the inked line) over the land
  const far = (inWater) => {
    const d = new Uint16Array(W * H), BIG = 60000;
    for (let i = 0; i < W * H; i++) d[i] = (wet[i] === 1) === inWater ? BIG : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = d[i]; if (!v) continue; if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) { v = Math.min(v, d[i - W] + 3); if (x > 0) v = Math.min(v, d[i - W - 1] + 4); if (x < W - 1) v = Math.min(v, d[i - W + 1] + 4); } d[i] = v; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = d[i]; if (!v) continue; if (x < W - 1) v = Math.min(v, d[i + 1] + 3); if (y < H - 1) { v = Math.min(v, d[i + W] + 3); if (x < W - 1) v = Math.min(v, d[i + W + 1] + 4); if (x > 0) v = Math.min(v, d[i + W - 1] + 4); } d[i] = v; }
    return d;
  };
  const off = far(true), inl = far(false);
  // the parchment: not one colour from edge to edge
  R(0, 0, W, H, bare ? '#dccaa2' : '#edcf92');
  for (let y = 0; y < H; y += 6 * g) for (let x = 0; x < W; x += 6 * g) { const n = wildNoise(x / (70 * g), y / (70 * g), 2101) + (wildNoise(x / (17 * g), y / (17 * g), 2102) - 0.5) * 0.5 - 0.5; if (Math.abs(n) > 0.06) R(x, y, 6 * g, 6 * g, n > 0 ? 'rgba(255,246,220,' + Math.min(0.16, n * 0.4).toFixed(3) + ')' : 'rgba(120,90,50,' + Math.min(0.12, -n * 0.3).toFixed(3) + ')'); }
  // a wash of colour under each kind of country
  const WASH = []; WASH[T_FOREST] = 'rgba(86,112,58,.22)'; WASH[T_HILL] = 'rgba(160,124,64,.15)'; WASH[T_PEAK] = 'rgba(124,112,100,.24)'; WASH[T_MARSH] = 'rgba(70,112,104,.20)'; WASH[T_SAND] = 'rgba(236,208,132,.40)'; WASH[T_MEADOW] = 'rgba(150,170,80,.10)';
  if (!bare) { WASH[T_FOREST] = 'rgba(66,106,54,.38)'; WASH[T_HILL] = 'rgba(182,107,38,.22)'; WASH[T_PEAK] = 'rgba(112,91,78,.33)'; WASH[T_MARSH] = 'rgba(67,119,113,.38)'; WASH[T_MEADOW] = 'rgba(159,167,58,.20)'; }
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) { const wash = WASH[at(tx, ty)]; if (wash) R(tx * p, ty * p, p, p, wash); }
  // the water: darker against the land, and the line of the coast drawn again and again offshore, fainter each time
  const e1 = 2 * g + 1, e2 = 5 * g + 2, e3 = 9 * g + 3, SEA = bare ? ['#9cbcbc', '#5f8a94', '#a8c4c0', '#7ea4a8', '#b2cac4', '#98b8b6'] : ['#84c4bf', '#346776', '#6aaca9', '#b4d6bd', '#548d9a', '#80b2ad', INK, '#fce3ac', '#3e7889'];
  const kindAt = i => {
    if (!wet[i]) return inl[i] <= g * 3 ? 6 : !bare && inl[i] <= 8 ? 7 : -1;
    const d = Math.floor(off[i] / 3); if (!bare && d > 28) return 8;
    return d < e1 ? 0 : d < e1 + g ? 1 : d < e2 ? 2 : d < e2 + g ? 3 : d >= e3 && d < e3 + g ? 5 : 4;
  };
  for (let y = 0; y < H; y++) { let from = 0, was = -1; for (let x = 0; x <= W; x++) { const kd = x < W ? kindAt(y * W + x) : -1; if (kd !== was) { if (was >= 0) R(from, y, x - from, 1, was === 6 ? INK : SEA[was]); from = x; was = kd; } } }
  for (let ty = 2; ty < TH - 2; ty++) for (let tx = 2; tx < TW - 2; tx++) {      // and out on the open water, here and there, a wave
    if (hh(tx, ty, 1) > 0.045) continue; const x = tx * p, y = ty * p; if (!wet[y * W + x] || off[y * W + x] < (e3 + 3 * g) * 3) continue;
    const wave = bare ? 'rgba(60,96,108,.5)' : '#8dc0ac';
    R(x, y, 2 * g, g, wave); R(x + 2 * g, y - g, 2 * g, g, wave); R(x + 4 * g, y, 2 * g, g, wave);
  }
  // the relief: each kind of country in its own sign, the nearer drawn over the further
  const dryAt = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !wet[y * W + x];
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    const k = at(tx, ty), a = hh(tx, ty, 2), b = hh(tx, ty, 3), ax = tx * p + Math.floor(a * p), ay = ty * p + Math.floor(b * p * 0.6) + Math.floor(p / 2);
    if (k >= T_WATER && k !== T_PEAK) continue; if (k === T_ROAD || k === T_BRIDGE || !dryAt(ax, ay)) continue;
    const G1 = (ux, uy, uw, uh, col) => R(ax + ux * g, ay + uy * g, uw * g, uh * g, col);
    if (!bare && (k === T_HILL || k === T_PEAK || k === T_FOREST || k === T_MARSH)) {
      if (inl[ay * W + ax] > (k === T_PEAK ? 25 : 14)) chartRelief(k, tx, ty, a, b, G1);
      continue;
    }
    if (k === T_PEAK) {
      if ((tx + ty * 2) % 3 && a > 0.2) continue;
      const n = 3 + Math.floor(b * 3), snow = n >= 4 && wildRegion(tx * 10 + 5, ty * 10 + 5) === 'The High Fells';
      for (let i = 0; i < n; i++) { const y = -n + i; if (i) { G1(-i + 1, y, i, 1, snow && i < 3 ? '#fbf8f0' : 'rgba(255,250,236,.8)'); if (i > 1) G1(1, y, i - 1, 1, snow && i < 2 ? '#e4e0d8' : 'rgba(96,70,44,.55)'); } G1(-i, y, 1, 1, INK); G1(i, y, 1, 1, INK); }
    } else if (k === T_HILL) {
      if ((tx * 2 + ty) % 3 && a > 0.25) continue;
      G1(-1, -1, 3, 1, 'rgba(74,53,32,.8)'); G1(-2, 0, 1, 1, 'rgba(74,53,32,.8)'); G1(2, 0, 1, 1, 'rgba(74,53,32,.8)'); G1(1, 0, 1, 1, 'rgba(96,70,44,.4)');
    } else if (k === T_FOREST) {
      if (a > 0.62) continue;
      const old = wildRegion(tx * 10 + 5, ty * 10 + 5) === 'Greywood', ink = old ? '#4a5048' : '#3f5230';
      if (old || b > 0.7) { G1(0, -3, 1, 1, ink); G1(-1, -2, 3, 1, ink); G1(0, -1, 1, 1, ink); G1(-1, -1, 1, 1, 'rgba(63,82,48,.5)'); G1(1, -1, 1, 1, 'rgba(63,82,48,.5)'); G1(0, 0, 1, 1, INK); }      // a fir
      else { G1(-1, -2, 3, 2, ink); G1(0, -3, 1, 1, ink); G1(-1, -2, 1, 1, 'rgba(120,150,80,.9)'); G1(0, 0, 1, 1, INK); }      // a round tree
    } else if (k === T_MARSH) {
      if (a > 0.5) continue;
      G1(-2, 0, 4, 1, 'rgba(52,84,84,.75)'); G1(-1, -1, 1, 1, 'rgba(74,84,48,.9)'); G1(1, -2, 1, 2, 'rgba(74,84,48,.9)');
    } else if (k === T_SAND) {
      if (a > 0.5) continue; G1(0, 0, 1, 1, 'rgba(140,110,60,.6)'); G1(2, 1, 1, 1, 'rgba(140,110,60,.6)');
    } else if (k === T_MEADOW) {
      if (a > 0.16) continue; G1(-1, -1, 1, 1, 'rgba(84,104,52,.7)'); G1(0, 0, 1, 1, 'rgba(84,104,52,.7)'); G1(1, -1, 1, 1, 'rgba(84,104,52,.7)');
    } else if (a < 0.02) { G1(-1, -2, 3, 2, '#3f5230'); G1(0, 0, 1, 1, INK); }      // open ground: a tree standing by itself, now and then
  }
  // the roads, in brown ink: each stretch drawn a little toward its neighbours, so that a road across the grain runs straight
  const dots = (x0, y0, x1, y1, t, col) => { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); c.fillStyle = col; const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx - dy; for (;;) { c.fillRect(x0, y0, t, t); if (x0 === x1 && y0 === y1) break; const e = 2 * err; if (e > -dy) { err -= dy; x0 += sx; } if (e < dx) { err += dx; y0 += sy; } } };
  const road = (tx, ty) => tx >= 0 && ty >= 0 && tx < TW && ty < TH && (L.t[ty * TW + tx] === T_ROAD || L.t[ty * TW + tx] === T_BRIDGE);
  const ways = [];
  const mid = (tx, ty) => { let sx = tx + 0.5, sy = ty + 0.5, n = 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && road(tx + dx, ty + dy)) { sx += tx + dx + 0.5; sy += ty + dy + 0.5; n++; } return [sx / n * p, sy / n * p]; };
  for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
    if (!road(tx, ty)) continue;
    const m0 = mid(tx, ty), over = L.t[ty * TW + tx] === T_BRIDGE;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      if (!road(tx + dx, ty + dy) || (dx && dy && (road(tx + dx, ty) || road(tx, ty + dy)))) continue;
      const m1 = mid(tx + dx, ty + dy), bridge = over || L.t[(ty + dy) * TW + tx + dx] === T_BRIDGE;
      if (!bare) { dots(m0[0] - 1, m0[1] - 1, m1[0] - 1, m1[1] - 1, bridge ? 4 : 3, bridge ? '#4e3220' : '#fbe4ac'); ways.push([m0, m1, bridge]); }
      else dots(m0[0], m0[1], m1[0], m1[1], bridge ? g + 1 : g, bridge ? '#3a2412' : '#7a4a22');
    }
  }
  // Lay the ink over all the pale edges at once so that it runs unbroken across a junction.
  for (const [a, b, bridge] of ways) dots(a[0], a[1], b[0], b[1], bridge ? 2 : 1, bridge ? '#edac57' : '#823b1c');
  // the aqueduct, a dotted line down from the hills
  if (prov.aqLine) for (let q = 0; q < prov.aqLine.length - 1; q++) { const A = prov.aqLine[q], B = prov.aqLine[q + 1], n = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 10 * p / (3 * g))); for (let i = 0; i <= n; i++) R(Math.round((A[0] + (B[0] - A[0]) * i / n) / 10 * p), Math.round((A[1] + (B[1] - A[1]) * i / n - 8) / 10 * p), g, g + 1, '#6a5648'); }
  return (kept[key] = chart);
}
// The chart as it lies under the fog in the country itself: a dot of it to two of the country's, so that its ink is of
// a weight with everything else there.
const FOG_CHART = 1200;

// The edge of the parchment, its folds, compass, measure and the rings of danger belong
// to the sheet, so they keep their ink even where the country has yet to be walked.
function chartBorder() {
  const len = Math.round(marchDay() * CHART_K);
  if (prov.borderCv && prov.borderLen === len) return prov.borderCv;
  const cv = prov.borderCv = Object.assign(document.createElement('canvas'), { width: 960, height: 720 });
  prov.borderLen = len;
  const c = cv.getContext('2d'), ink = '#482617', red = '#933a23', gold = '#e8b45d', vellum = '#ffe8b1';
  const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const tx = WILD.TOWN.x * CHART_K, ty = WILD.TOWN.y * CHART_K;
  [330, 600, 900, 1250].forEach((rad, n) => {
    for (let a = 0; a < 360; a += rad < 500 ? 4 : 2) {
      const x = tx + Math.cos(a * Math.PI / 180) * rad * CHART_K, y = ty + Math.sin(a * Math.PI / 180) * rad * CHART_K;
      if (x > 10 && x < 950 && y > 10 && y < 710) R(Math.round(x) - 1, Math.round(y) - 1, 2, 2, 'rgba(130,39,29,.56)');
    }
    const x = Math.round(tx + rad * CHART_K * 0.72), y = Math.round(ty - rad * CHART_K * 0.72) - 8;
    for (let q = 0; q <= n + 1; q++) {
      const sx = x + q * 10;
      R(sx + 1, y, 5, 8, red); R(sx, y + 1, 7, 5, red); R(sx + 1, y + 2, 2, 2, vellum); R(sx + 4, y + 2, 2, 2, vellum); R(sx + 3, y + 6, 1, 2, vellum);
    }
  });
  for (let i = 0; i < 7200; i++) R(Math.floor(wildHash(i, 1, 2151) * 960), Math.floor(wildHash(i, 2, 2151) * 720), 1 + i % 4, 1, i % 3 ? 'rgba(90,43,14,.06)' : 'rgba(255,249,200,.16)');
  for (let q = 0; q < 4; q++) {
    c.save(); c.translate(q === 1 || q === 2 ? 960 : 0, q >= 2 ? 720 : 0); c.rotate(q * Math.PI / 2);
    const w = q % 2 ? 720 : 960;
    for (let j = 0; j < 12; j++) R(0, j * 3, w, 3, 'rgba(96,46,12,' + (0.25 * (1 - j / 12) ** 2).toFixed(3) + ')');
    if (q < 2) for (let x = 240; x < w; x += 240) {
      R(x - 5, 0, 5, 960, 'rgba(108,66,20,.04)'); R(x - 1, 0, 1, 960, 'rgba(108,66,20,.13)'); R(x, 0, 2, 960, 'rgba(255,245,203,.25)');
    }
    R(0, 0, w, 7, ink); R(1, 1, w - 2, 1, gold); R(3, 3, w - 6, 2, vellum);
    for (let x = 10; x < w - 10; x += 20) R(x, 3, 10, 2, red);
    R(0, 7, w, 1, gold); R(0, 9, w, 1, ink);
    c.restore();
  }
  for (const x of [0, 960]) for (const y of [0, 720]) {
    c.save(); c.translate(x, y); c.scale(x ? -1 : 1, y ? -1 : 1);
    R(2, 2, 15, 15, ink); R(3, 3, 13, 13, gold); R(4, 4, 11, 11, red);
    for (let i = -4; i <= 4; i++) R(5 + Math.abs(i), 9 + i, 9 - 2 * Math.abs(i), 1, gold);
    R(8, 8, 3, 3, ink); R(17, 11, 15, 1, ink); R(11, 17, 1, 15, ink); R(18, 18, 2, 2, ink);
    c.restore();
  }
  // A north point in cinnabar and the other three in dark ink.
  c.save(); c.translate(57, 611);
  for (const r of [26, 24, 18]) {
    c.strokeStyle = ink; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2);
    if (r === 26) { c.fillStyle = '#edd29a'; c.fill(); } c.stroke();
  }
  for (let i = 0; i < 32; i++) { R(-0.5, -24, 1, i % 4 ? 2 : 5, ink); c.rotate(Math.PI / 16); }
  for (let q = 0; q < 8; q++) {
    const small = q < 4;
    c.save(); c.rotate((q % 4) * Math.PI / 2 + (small ? Math.PI / 4 : 0));
    for (const side of [-1, 1]) {
      c.fillStyle = side < 0 ? vellum : q === 4 ? '#bb3220' : ink;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(side * (small ? 3 : 6), -5); c.lineTo(0, small ? -17 : -33); c.closePath(); c.fill(); c.stroke();
    }
    c.restore();
  }
  R(-3, -3, 6, 6, ink); R(-2, -2, 4, 4, gold);
  c.restore();
  provText(c, 'N', 52, 561, ink, 'tall', { k: 2 });
  const label = $t('province.provChart.a_weeks_march'), w = Math.max(len, provTextW(label, 'small', { k: 2 }));
  R(15, 675, w + 14, 29, ink); R(16, 676, w + 12, 27, '#f2d69a');
  provText(c, label, 22, 680, ink, 'small', { k: 2 });
  R(21, 694, len + 2, 6, ink);
  for (let i = 0; i < 4; i += 2) R(22 + Math.round(len * i / 4), 695, Math.round(len * (i + 1) / 4) - Math.round(len * i / 4), 4, vellum);
  return cv;
}

// The unexplored part of a chart fades into the parchment. Keep the veil until a bit
// of it changes. Two campaigns with the same number of squares walked can know quite
// different parts of the province.
function provVeil() {
  const FW = WILD.FW, FH = WILD.FH, W = FW * 2, H = FH * 2, fog = wildMap().fog;
  if (prov.veilFog && fog.every((v, i) => prov.veilFog[i] === v)) return prov.veilCv;
  const sheet = prov.veilCv || (prov.veilCv = Object.assign(document.createElement('canvas'), { width: W, height: H })), c = sheet.getContext('2d'), img = c.createImageData(W, H), d = img.data;
  const land = wildLand(), un = new Float32Array(W * H), mid = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) un[y * W + x] = fogAt(x >> 1, y >> 1) ? 0 : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let q = -2; q <= 2; q++) sum += un[y * W + Math.max(0, Math.min(W - 1, x + q))]; mid[y * W + x] = sum / 5; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let q = -2; q <= 2; q++) sum += mid[Math.max(0, Math.min(H - 1, y + q)) * W + x];
    const i = y * W + x, v = sum / 5;
    if (un[i]) {      // The old ink is pale. A line of umber runs along the edge of the fresh survey.
      const edge = clamp((0.95 - v) * 2, 0, 1);
      const tile = land.t[Math.floor(y * WILD.TH / H) * WILD.TW + Math.floor(x * WILD.TW / W)], sea = tile === T_WATER || tile === T_BRIDGE;
      d[i * 4] = (sea ? 202 : 238) - 99 * edge; d[i * 4 + 1] = 211 - 119 * edge; d[i * 4 + 2] = (sea ? 188 : 158) - 105 * edge;
      d[i * 4 + 3] = 139 - 50 * edge;
    } else {
      d[i * 4] = 255; d[i * 4 + 1] = 238; d[i * 4 + 2] = 156; d[i * 4 + 3] = Math.min(132, v * 260);
    }
  }
  c.putImageData(img, 0, 0); prov.veilFog = fog.slice();
  return sheet;
}
// The whole province on the table: everything you have walked, everything marked, and a click to set out for it.
// Use the same road on both maps, with a dark edge where it crosses the pale parts of the chart.
function chartRoad(ctx, path, width) {
  if (!path || !path.length) return;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(G.field.x, G.field.y);
  for (const point of path) ctx.lineTo(point.x, point.y);
  ctx.lineWidth = width * 2; ctx.strokeStyle = '#452440'; ctx.stroke();
  ctx.lineWidth = width; ctx.strokeStyle = '#ffdf85'; ctx.stroke();
  ctx.restore();
}
function chartTarget(ctx, point, blocked) {
  if (!point) return;
  ctx.save(); ctx.translate(point.x, point.y);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.moveTo(-48, -20); ctx.lineTo(-48, -48); ctx.lineTo(-20, -48);
    ctx.rotate(Math.PI / 2);
  }
  ctx.lineWidth = 13; ctx.strokeStyle = '#281517'; ctx.stroke();
  ctx.lineWidth = 6; ctx.strokeStyle = blocked ? '#ff7055' : '#fff5b6'; ctx.stroke();
  ctx.restore();
}

// The purple standard has a foot at the column's exact position. Fold the pennon back
// from the edge of the sheet and put the pole below the foot in the far north.
function chartStandard(c, F, T) {
  const x = Math.round(F.x * CHART_K), y = Math.round(F.y * CHART_K), down = y < 43;
  const dark = '#301532', gold = '#ffcf58';
  c.save(); c.translate(x, y); c.scale(x > 921 ? -1 : 1, 1);
  const R = (u, v, w, h, col) => { c.fillStyle = col; c.fillRect(u, v, w, h); };
  const top = down ? 14 : -29;
  R(-2, down ? 0 : top - 2, 5, down ? top + 16 : 32, dark); R(0, down ? 0 : top, 2, 29, '#fff6c4');
  R(-3, top - 4, 7, 5, dark); R(-1, top - 5, 3, 7, dark); R(-1, top - 3, 3, 3, gold);
  for (let i = 0; i < 10; i++) {
    const dy = top + Math.round(Math.sin(T * 4.5 - i * 0.55) * i / 6), dx = 2 + i * 2;
    R(dx, dy, 2, 16, dark); R(dx, dy + 1, 2, 14, gold);
    R(dx, dy + 2, 2, 12, i < 3 || i > 6 ? '#9e46be' : '#672074');
    if (i >= 2 && i <= 7) {
      const d = Math.min(i - 2, 7 - i);
      R(dx, dy + 5 + d, 2, 3 + d, '#fff1a3');
    }
    if (i === 9) R(dx, dy, 2, 16, dark);
  }
  for (let i = -6; i <= 6; i++) {
    const n = 6 - Math.abs(i);
    R(-n, i, n * 2 + 1, 1, dark);
    if (n >= 2) R(-n + 2, i, n * 2 - 3, 1, gold);
  }
  R(-1, -1, 3, 3, '#fffbea');
  c.restore();
}

// A little gate with the roofs rising behind it, as on a coin of the town.
function chartHome(c, x, y) {
  const ink = '#402515', stone = '#f1d59a';
  const R = (u, v, w, h, col) => { c.fillStyle = col; c.fillRect(x + u, y + v, w, h); };
  R(-18, 7, 37, 3, 'rgba(74,42,25,.45)');
  for (let i = 0; i < 7; i++) {
    R(-i * 2, -15 + i, i * 4 + 1, 1, ink);
    if (i > 1) { R(2 - i * 2, -15 + i, i * 4 - 3, 1, '#a2381c'); R(2 - i * 2, -15 + i, i * 2 - 2, 1, '#e57d3b'); }
  }
  R(-14, -9, 29, 18, ink); R(-10, -8, 21, 15, stone); R(-9, -4, 19, 1, '#ad8250');
  for (const dx of [-17, 9]) {
    R(dx, -10, 9, 19, ink); R(dx + 1, -8, 7, 15, stone);
    for (let i = 0; i < 3; i++) R(dx + i * 3, -12, 3, 3, i === 1 ? stone : ink);
    R(dx + 6, -8, 2, 15, '#9c6745'); R(dx + 3, -5, 2, 5, ink); R(dx + 1, 3, 7, 1, '#b88d57');
  }
  R(-5, -1, 11, 9, ink); R(-3, -3, 7, 3, ink); R(-2, 1, 5, 7, '#995037'); R(-2, 1, 2, 7, '#d58d50');
}

// The faint roofs in the countryside are cottages. A place with a scene of its own
// gets a small lozenge in gold. Both are recorded only once the ground is known.
function chartPlaces(c) {
  const ink = '#593318';
  for (const m of prov.marks || []) {
    if (!wildSeen(m.x + m.r, m.y)) continue;
    const x = Math.round((m.x + m.r) * CHART_K), y = Math.round((m.y - 6) * CHART_K);
    c.fillStyle = ink;
    if (m.dw) {
      c.fillRect(x - 2, y - 1, 5, 4); c.fillRect(x - 1, y - 2, 3, 1);
      c.fillStyle = '#ecbd73'; c.fillRect(x - 1, y, 3, 2);
    } else {
      for (let i = -4; i <= 4; i++) c.fillRect(x - 4 + Math.abs(i), y + i, 9 - 2 * Math.abs(i), 1);
      c.fillStyle = '#ffce56'; c.fillRect(x - 2, y - 1, 5, 3); c.fillRect(x - 1, y - 2, 3, 5);
      c.fillStyle = ink; c.fillRect(x, y, 1, 1);
    }
  }
}

// Lay out the plates before writing the regions. A plate can be clicked, so keep
// it clear of the places themselves. The name of a region can give way a little.
function chartNames(c, sites, F, plan, end, path) {
  const occupied = [], labels = prov.labels = [], m = CHART_K;
  const keep = (x, y, w, h) => occupied.push([x, y, x + w, y + h]);
  const hits = (x, y, w, h) => occupied.reduce((n, b) => n + (x < b[2] + 2 && x + w > b[0] - 2 && y < b[3] + 2 && y + h > b[1] - 2 ? 1 : 0), 0);
  const overRoad = (x, y, w, h) => path && path.some(p => p.x * m > x - 4 && p.x * m < x + w + 4 && p.y * m > y - 4 && p.y * m < y + h + 4);
  const home = { x: WILD.TOWN.x, y: WILD.TOWN.y, home: true, name: $t('province.chart.home') };
  for (const s of [home, ...sites]) keep(s.x * m - 19, s.y * m - 19, 38, 38);
  for (const p of F.packs) if (wildSeen(p.x, p.y)) keep(p.x * m - 6, p.y * m - 14, 20, 18);
  if (end) keep(end.x * m - 21, end.y * m - 21, 42, 42);
  keep(F.x * m - (F.x * m > 921 ? 23 : 6), F.y * m - (F.y * m < 43 ? 6 : 35), 30, 42);
  keep(19, 556, 76, 95); keep(14, 672, Math.max(196, prov.borderLen + 16), 34);
  const plate = (target, col) => {
    const t = target.name.toUpperCase(), w = provTextW(t, 'small', { k: 2 }) + 16;
    const at = Math.round(target.y * m), centre = Math.round(target.x * m - w / 2);
    let best = Infinity, x, y;
    for (const dx of [0, Math.round(w / 3), -Math.round(w / 3)]) {
      const left = clamp(centre + dx, 12, 948 - w);
      for (const dy of [24, -43, 45, -64]) {
        const top = at + dy;
        if (top < 12 || top > 690 || hits(left, top, w, 18)) continue;
        const cost = (overRoad(left, top, w, 18) ? 100 : 0) + (dx ? 2 : 0) + (dy === 45 || dy === -64 ? 4 : 0);
        if (cost < best) { best = cost; x = left; y = top; }
      }
      if (!best) break;
    }
    if (!isFinite(best)) return;
    labels.push({ target, t, col, x0: x / m, y0: y / m, x1: (x + w) / m, y1: (y + 18) / m });
    keep(x, y, w, 18);
  };
  if (plan && plan.site) plate(plan.site, '#fff5b6');
  plate(home, '#fff0cd');
  for (const s of sites) if (wildMap().marks[s.id] && !siteDone(s) && !(plan && plan.site && plan.site.id === s.id)) plate(s, '#f5d584');

  // The lettering, with its pale wash and two strokes of red ochre, is kept on slips.
  const names = prov.chartNames || (prov.chartNames = new Map());
  for (const r of WILD_REGIONS) {
    const nm = r.name.toUpperCase(), hand = { k: 2, track: 1 };
    let slip = names.get(nm);
    if (!slip) {
      const w = provTextW(nm, 'small', hand) + 26;
      slip = Object.assign(document.createElement('canvas'), { width: w, height: 24 });
      const nx = slip.getContext('2d'), wash = nx.createLinearGradient(0, 0, 0, 24);
      wash.addColorStop(0, 'rgba(250,228,178,0)'); wash.addColorStop(0.28, 'rgba(250,228,178,.88)');
      wash.addColorStop(0.72, 'rgba(250,228,178,.88)'); wash.addColorStop(1, 'rgba(250,228,178,0)');
      nx.fillStyle = wash; nx.fillRect(4, 0, w - 8, 24);
      for (const x of [5, w - 6]) {
        nx.fillStyle = '#873d21'; nx.fillRect(x - 2, 11, 5, 2); nx.fillRect(x - 1, 10, 3, 4); nx.fillRect(x, 9, 1, 6);
      }
      provText(nx, nm, 13, 8, '#fff0c6', 'small', hand);
      provText(nx, nm, 13, 7, '#4c2c1a', 'small', hand);
      names.set(nm, slip);
    }
    let best = Infinity, x, y;
    for (const dx of [0, -48, 48, -96, 96]) {
      const left = clamp(Math.round(r.x * m - slip.width / 2) + dx, 13, 947 - slip.width);
      for (const dy of [0, -24, 24, -48, 48, -72, 72]) {
        const top = Math.round(r.y * m) - 12 + dy;
        if (top < 12 || top > 684) continue;
        const cost = Math.abs(dy) + Math.abs(dx) + 200 * hits(left, top, slip.width, 24) + (overRoad(left, top, slip.width, 24) ? 650 : 0);
        if (cost < best) { x = left; y = top; best = cost; }
        if (!best) break;
      }
      if (!best) break;
    }
    c.drawImage(slip, x, y); keep(x, y, slip.width, 24);
  }
}

function drawOverview(cv, T) {
  const F = G.field, ctx = cv.getContext('2d'), M = wildMap(), k = cv.width / WILD.W;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(provChart(960), 0, 0, cv.width, cv.height);      // the chart (see provChart): the country in ink, not the country itself made small
  ctx.setTransform(k, 0, 0, k, 0, 0);
  provSeason(ctx, 0, 0, WILD.W, WILD.H, 14, typeof yardWeather === 'function' ? yardWeather(sceneClock()) : null);      // the season lies over the chart as it does over the country: its colour, and the snow
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // What you have not walked is only what the old maps say of it: the chart shows faint there, under a veil of bare
  // parchment (provVeil), thinner along the edge of what you know.
  ctx.imageSmoothingEnabled = true; ctx.drawImage(provVeil(), 0, 0, WILD.W, WILD.H); ctx.imageSmoothingEnabled = false;
  // Every word on the chart is in the map's own letters (LETTER), two dots of the table to a dot of a letter. They
  // are set on the glass and not in the country, so that a letter's dots fall square: glass(f) does f there, and m is
  // what a length in the country comes to on it.
  const U = cv.width / 960, m = CHART_K, glass = f => { ctx.save(); ctx.setTransform(U, 0, 0, U, 0, 0); f(); ctx.restore(); };
  const plan = prov.plan, path = plan ? plan.path : prov.path, end = plan || (path && path[path.length - 1]);
  const sites = wildSites().filter(siteKnown);
  glass(() => {
    chartPlaces(ctx);
    ctx.drawImage(chartBorder(), 0, 0);
    chartNames(ctx, sites, F, plan, end, path);
  });
  chartRoad(ctx, path, 7);
  // Widely spaced arrows for a proposal, the close-set ones for a march already under way.
  if (plan && plan.path) wayArrows(R, plan.path, 7, 3);
  else if (!plan && prov.path && prov.path.length) wayArrows(R, prov.path, 2, 3);
  const hv = provHover();
  for (const s of sites) {
    const mark = M.marks[s.id] && !siteDone(s), unseen = mark && !M.seen[s.id];
    if (mark) {
      const b = Math.sin(T * 5) > 0 ? 3 : 0;
      ctx.strokeStyle = '#523216'; ctx.lineWidth = 10; ctx.strokeRect(s.x - 40 - b, s.y - 42 - b, 80 + b * 2, 74 + b * 2);
      ctx.strokeStyle = '#f5d584'; ctx.lineWidth = 5; ctx.strokeRect(s.x - 40 - b, s.y - 42 - b, 80 + b * 2, 74 + b * 2);
    }
    if (hv && s.id === hv.id) { ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 3; ctx.strokeRect(s.x - 36, s.y - 38, 72, 66); }
    if (unseen) { for (let q = -14; q <= 14; q += 2) { R(s.x + q - 3, s.y + q - 3, 7, 7, '#8a2a20'); R(s.x + q - 3, s.y - q - 3, 7, 7, '#8a2a20'); } }
    else { provInkIcon(ctx, s, T, 2.5); ctx.save(); ctx.translate(s.x, s.y); ctx.scale(2.5, 2.5); ctx.translate(-Math.round(s.x), -Math.round(s.y)); provIcon(ctx, s, T, siteDone(s)); ctx.restore(); }      // its picture, as it is in the country, gone round with ink as a map-maker would set it down
    if (siteDone(s)) { R(s.x + 12, s.y - 34, 22, 22, '#281913'); R(s.x + 15, s.y - 31, 16, 16, '#ada798'); }
  }
  for (const pk of F.packs) if (wildSeen(pk.x, pk.y)) {      // a roaming band: outlaws under their rag of a banner, wolves by their track; and it jumps when they are after you
    const x = Math.round(pk.x), y = Math.round(pk.y) - (packMind(pk).chasing && Math.sin(T * 12) > 0 ? 6 : 0), ink = '#371817', red = '#d74827';
    if (pk.kind === 'wolves') {
      R(x - 11, y - 3, 22, 15, ink); R(x - 7, y - 1, 14, 10, red);
      for (const ox of [-13, -5, 3, 11]) { const v = y - (Math.abs(ox) < 7 ? 16 : 11); R(x + ox - 2, v - 2, 9, 11, ink); R(x + ox, v, 5, 7, red); }
    } else {
      R(x - 4, y - 35, 8, 39, ink); R(x - 1, y - 33, 2, 33, '#f1ead8');
      for (let i = 0; i < 5; i++) {
        const h = 18 + Math.abs(i - 2) * 4;
        R(x + 3, y - 32 + i * 4, h, 4, ink); if (i && i < 4) R(x + 3, y - 32 + i * 4, h - 3, 4, red);
      }
    }
  }
  glass(() => {
    chartHome(ctx, WILD.TOWN.x * m, WILD.TOWN.y * m);
    for (const b of prov.labels) {
      const x = Math.round(b.x0 * m), y = Math.round(b.y0 * m), w = Math.round((b.x1 - b.x0) * m);
      ctx.fillStyle = '#372017'; ctx.fillRect(x, y, w, 18);
      ctx.fillStyle = '#dfa853'; ctx.fillRect(x + 1, y + 1, w - 2, 1); ctx.fillRect(x + 1, y + 16, w - 2, 1);
      ctx.fillRect(x + 3, y + 8, 2, 2); ctx.fillRect(x + w - 5, y + 8, 2, 2);
      provText(ctx, b.t, x + 8, y + 4, b.col, 'small', { k: 2 });
    }
  });
  chartTarget(ctx, end, plan && !path);
  glass(() => chartStandard(ctx, F, T));
  ctx.setTransform(U, 0, 0, U, 0, 0);
  if (hv && !(plan && ((plan.site && plan.site.id === hv.id) || (plan.home && hv.home)))) {
    const [lines, sk] = hoverLines(hv);
    provCard(ctx, hv.x * m, hv.y * m - 14, lines, sk, 2, 960, 720);
  }
}

// The whole province on a hand's breadth. One dot to a tile, lit from the west.
// Keep this ink separate from the survey. A march clears the same veil here and
// on the large chart without having to paint either piece of country again.
const MINI_WASH = [[236, 203, 139], [77, 110, 53], [199, 131, 63], [99, 140, 103], [249, 218, 144], [127, 62, 29], [86, 48, 29], [186, 183, 96], [43, 109, 126], [135, 104, 82]];      // in the order of the T_ kinds in wilds.js
function provMiniBase() {
  const L = wildLand(), w = WILD.TW, h = WILD.TH;
  if (prov.miniLand === L) return prov.miniCv;
  const sheet = prov.miniCv || (prov.miniCv = Object.assign(document.createElement('canvas'), { width: w, height: h }));
  const c = sheet.getContext('2d'), img = c.createImageData(w, h), d = img.data;
  const wet = k => k === T_WATER || k === T_BRIDGE;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, k = L.t[i], west = x ? L.t[i - 1] : k, east = x < w - 1 ? L.t[i + 1] : k;
    const north = y ? L.t[i - w] : k, south = y < h - 1 ? L.t[i + w] : k;
    const grain = wildHash(x, y, 2180);
    let col = MINI_WASH[k], light = (grain - 0.5) * 13;
    if (k === T_WATER) {
      if (!wet(west) || !wet(east) || !wet(north) || !wet(south)) col = [104, 176, 173];
      else if (y % 4 === 1 && wildHash(x >> 2, y, 2181) < 0.17) light += 26;
    } else if (k !== T_ROAD && k !== T_BRIDGE) {
      if (wet(west) || wet(east) || wet(north) || wet(south)) col = [104, 76, 43];
      else if (k === T_HILL || k === T_PEAK) {
        const ridge = wildNoise(x / 4, y / 3, 2182);
        light += west !== k || north !== k ? 49 : east !== k || south !== k ? -35 : (ridge - 0.5) * 94;
        if (k === T_PEAK && north !== k && y < h / 3) col = [205, 192, 161];
      } else if (k === T_FOREST) light += west !== k || north !== k ? 35 : grain < 0.36 ? -20 : 4;
      else if (k === T_MARSH && y % 3 === 0) light += 32;
      else if (west === T_ROAD || north === T_ROAD) light += 21;
    }
    d[i * 4] = col[0] + light; d[i * 4 + 1] = col[1] + light; d[i * 4 + 2] = col[2] + light; d[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0); prov.miniLand = L;
  return sheet;
}

// The four brass corners are just inside the bit of country on the screen, even
// hard against a coast. Use the same crop as the travelling view, including its lead.
function miniFrame(R, x, y) {
  const w = PROV.VW / WILD.TILE, h = PROV.VH / WILD.TILE;
  R(x, y, w, h, 'rgba(255,243,173,.18)');
  for (const [i, col] of [[0, '#351d18'], [1, '#351d18'], [2, '#fff3c0']]) {
    R(x + i, y + i, w - i * 2, 1, col); R(x + i, y + h - i - 1, w - i * 2, 1, col);
    R(x + i, y + i, 1, h - i * 2, col); R(x + w - i - 1, y + i, 1, h - i * 2, col);
  }
  for (const dx of [0, 1]) for (const dy of [0, 1]) {
    const u = x + dx * (w - 4), v = y + dy * (h - 4);
    R(u - dx * 5, v, 9, 4, '#381810'); R(u, v - dy * 5, 4, 9, '#381810');
    R(u - dx * 5 + 1, v + 1, 7, 2, '#ffc440'); R(u + 1, v - dy * 5 + 1, 2, 7, '#ffc440');
  }
}

// The standard turns inwards at the edge of the sheet. Its foot stays on the
// party, even at the gate where the white towers stand just to the west.
function miniParty(R, x, y) {
  const ink = '#24152a', left = x > WILD.TW - 16 ? x - 12 : x, top = y < 18 ? y + 7 : y - 15;
  R(x - 1, top < y ? top - 2 : y, 3, 17, ink);
  R(left, top, 13, 9, ink); R(left + 2, top + 1, 9, 6, '#a230ca');
  R(left + 4, top + 3, 5, 2, '#fff0ad'); R(left + 6, top + 5, 2, 1, '#fff0ad');
  R(x - 3, y - 4, 7, 9, ink); R(x - 4, y - 3, 9, 7, ink);
  R(x - 2, y - 2, 5, 5, '#d159ff'); R(x - 1, y - 1, 3, 3, '#fff5cf');
}
function drawMini(cv, between) {
  const F = G.field, w = WILD.TW, h = WILD.TH, tile = WILD.TILE;
  const X = x => clamp(Math.round(x / tile), 0, w - 1), Y = y => clamp(Math.round(y / tile), 0, h - 1);
  const x = X(F.x), y = Y(F.y), cx = X(prov.camX), cy = Y(prov.camY), last = cv._mini;
  // Between updates of the list, follow the march as soon as the column or the
  // camera crosses a dot. A new road or a cancelled one shows at once too.
  if (between && last && last.x === x && last.y === y && last.cx === cx && last.cy === cy && last.path === prov.path) return;
  cv._mini = { x, y, cx, cy, path: prov.path };
  if (typeof dotPlace === 'function' && dotPlace(cv)) dotFit(cv, w, h);
  const ctx = cv.getContext('2d'), M = wildMap(), ink = '#281819', cream = '#fff9dc';
  const R = (u, v, a, b, col) => { ctx.fillStyle = col; ctx.fillRect(u, v, a, b); };
  ctx.save(); ctx.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(provMiniBase(), 0, 0);
  ctx.drawImage(provVeil(), 0, 0, w, h);
  miniFrame(R, cx, cy);
  ctx.save(); ctx.scale(1 / tile, 1 / tile); chartRoad(ctx, prov.path, 24); ctx.restore();
  // A blue bead for a place found, a red shield for a band on seen ground.
  // Keep the gold lozenges for unfinished business above the others.
  const marks = [];
  for (const st of wildSites()) if (siteKnown(st) && !siteDone(st)) {
    if (M.marks[st.id]) { marks.push(st); continue; }
    const x = X(st.x), y = Y(st.y);
    R(x - 2, y - 3, 5, 7, ink); R(x - 3, y - 2, 7, 5, ink); R(x - 2, y - 2, 5, 5, '#1474b5'); R(x - 1, y - 1, 3, 3, '#73e9ff');
  }
  for (const band of F.packs) if (wildSeen(band.x, band.y)) {
    const x = X(band.x), y = Y(band.y);
    R(x - 2, y - 3, 4, 7, ink); R(x - 3, y - 2, 7, 5, ink);
    R(x - 2, y - 2, 5, 3, '#ff4322'); R(x - 1, y + 1, 3, 1, '#e32f1b'); R(x, y + 2, 1, 1, '#e32f1b');
  }
  for (const st of marks) {
    const x = X(st.x), y = Y(st.y);
    for (let q = -5; q <= 5; q++) {
      const r = 5 - Math.abs(q);
      R(x - r, y + q, r * 2 + 1, 1, ink);
      if (r >= 2) R(x - r + 2, y + q, r * 2 - 3, 1, '#ffcb12');
    }
    R(x - 1, y - 1, 3, 2, '#fff6a5');
  }
  const tx = X(WILD.TOWN.x), ty = Y(WILD.TOWN.y);
  R(tx - 11, ty - 8, 14, 11, ink); R(tx - 10, ty - 6, 12, 7, cream);
  for (const dx of [-11, -2]) {
    R(tx + dx, ty - 11, 5, 5, ink); R(tx + dx + 1, ty - 9, 3, 4, cream);
  }
  R(tx - 6, ty - 3, 4, 6, ink); R(tx - 5, ty - 4, 2, 1, ink);
  if (prov.path && prov.path.length) {
    const end = prov.path[prov.path.length - 1];
    ctx.save(); ctx.translate(X(end.x), Y(end.y)); ctx.scale(0.16, 0.16);
    chartTarget(ctx, { x: 0, y: 0 }, false); ctx.restore();
  }
  miniParty(R, x, y);
  ctx.restore();
}

// The places you know of and have not dealt with, to set out for with a click: first what you were sent for or gave
// your word on, then the rest, nearest first. Each says what kind of matter it is, and a man's journey says whose.
// Every one of them is listed: the list scrolls in the room the camp's column leaves it (style.css).
const TIER_WORD = ['slight', 'some', 'real', 'grave', 'deadly'];
function placeRows() {
  const F = G.field, M = wildMap();
  return wildSites().filter(st => siteKnown(st) && !siteDone(st)).map(st => {
    const man = st.journey || QUEST_SITE[st.kind] ? questAt(st) : null, q = st.errand ? errandById(st.errand) : null;
    const tag = man ? $t('province.placeRows.tag.journey') : q ? $t('province.placeRows.tag.quest') : (st.kind === 'tale' && !st.waiting) || st.kind === 'vault' ? $t('province.placeRows.tag.story') : st.kind === 'bounty' ? $t('province.placeRows.tag.bounty') : ['deserter', 'battlefield', 'chief', 'barrow'].includes(st.kind) && M.marks[st.id] ? $t('province.placeRows.tag.eagle') : M.marks[st.id] ? $t('province.placeRows.tag.marked') : '';
    const task = q || (st.kind === 'bounty' && G.bounty), left = task && task.until - G.day;
    const sub = task ? `<b class="gold num">${task.pay}</b> &middot; <span class="${left <= 3 ? 'bad' : ''}">${questTimeLeft(left)}</span>` : '';
    return { st, tag, sub, d: Math.hypot(st.x - F.x, st.y - F.y), name: man ? `${man.name}: ${lower(st.name)}` : st.name,
      what: man ? $t('province.placeRows.what.name_asked_to_be_brought_here', { name: man.name }) : q ? `For ${q.giver.name}. ${SITE_WHAT[st.kind] || $t('province.placeRows.what.somebody_in_town_asked_this_of')}` : st.kind === 'tale' && !st.waiting ? $t('province.hoverLines.name_the_story_leads_here', { name: TALES[st.tale].name }) : SITE_WHAT[st.kind] || '' };
  }).sort((x, y) => (!!y.tag - !!x.tag) || x.d - y.d);
}
// Small gilt signs on the expedition panel. Each stands beside the words it illustrates.
const CAMP_SIGNS = {
  temple: '<path fill-rule="evenodd" d="M0 7 12 1 24 7V8H0ZM7 6H17L12 3.4ZM2 9H22V10H2ZM3 10H6V18H3ZM8 10H11V18H8ZM13 10H16V18H13ZM18 10H21V18H18ZM2 19H22V20H2ZM0 21H24V23H0Z"/>',
  oak: '<path d="M11 2Q15-1 17 4Q21 3 21 9Q26 11 22 14L18 15L15 14L13 17L14 21L18 23H6L10 21L11 16L7 14Q0 17 1 11L3 9Q1 4 7 4Q8 2 11 2M12 15L18 9L13 12L13 6L11 12L6 9Z" fill-rule="evenodd"/>',
  arch: '<path d="M2 22V6h20V22h-6v-8a4 4 0 0 0-8 0v8ZM0 5V2H24V5ZM0 23V21H9V23ZM15 23V21H24V23Z" fill-rule="evenodd"/><path d="M3 8h4m10 0h4M4 14v5m15-5v5" stroke="#543524"/>',
  map: '<g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="M1.5 5.5 8.5 3 15.5 5.5 22.5 3V18.5L15.5 21 8.5 18.5 1.5 21ZM8.5 3v15.5m7-13V21"/></g>',
  home: '<path d="M0 11 12 1 24 11 22 13 12 5 2 13ZM4 13 12 7 20 13V22H14V16H10V22H4Z"/>',
  book: '<g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M5 8l4 .7m6 0 4-.7M5 12l4 .7m6 0 4-.7"/></g>',
  camp: '<path d="M1 22 10.3 6 7.9 2.2 9.8 1 12 4.6 14.2 1 16.1 2.2 13.7 6 23 22H15L12 11 9 22ZM0 21H8V23H0ZM16 21H24V23H16Z"/>',
  eye: '<g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="M1 12Q12 -2 23 12Q12 26 1 12Z"/><circle cx="12" cy="12" r="3.6" fill="currentColor"/></g>',
  menu: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M2 5h20M2 12h20M2 19h20"/></g>',
  help: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M9 9a3.2 3.2 0 1 1 4.6 3q-1.6.5-1.6 2M12 17v.4"/></g>',
  route: '<g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="M6 19h11a4 4 0 0 0 0-8H7a3 3 0 0 1 0-6h5m0-3 4 3-4 3"/><circle cx="4" cy="19" r="2.5" fill="currentColor"/></g>',
  boot: '<path d="M1 16 5 3 15 5 13 10Q17 15 22 16L23 19H11L7 16L6 18ZM1 18 6 20 5 22 0 20ZM10 20H23L22 22H11Z"/><path d="M11 6.5 14 7M10 9 14 10M11 12 14 11.5M13 14.5l2-2" stroke="#372512"/>',
  coin: '<defs><linearGradient id="au" x1=".25" y1="0" x2=".8" y2="1"><stop stop-color="#fff4af"/><stop offset=".36" stop-color="#efb94e"/><stop offset=".7" stop-color="#a65b20"/><stop offset="1" stop-color="#ffca69"/></linearGradient></defs><circle cx="18" cy="19" r="16" stroke="#672b11" stroke-width="1" fill="#9d5724"/><circle cx="17" cy="17" r="15.5" fill="url(#au)" stroke="#f9d683"/><circle cx="17" cy="17" r="12.5" stroke="#834513" stroke-width="2" stroke-dasharray="1.2 1.7" fill="#b67226"/><path d="M9 26 14 21 11 17 10 12 14 7 20 7 23 11 22 13 25 17 23 17 23 20 19 20 19 22 22 25 16 27Z" fill="url(#au)" stroke="#93551e"/><path d="M11 19Q7 13 16 9L10 13 8 10 8 16Z" fill="#fff0aa"/>',
  arena: '<path d="M2 12L15 3 24 2 24 11 35 13V30Q21 37 2 31Z" fill="#97643a"/><path d="M2 12 15 3 24 2V6L15 7 2 15ZM2 17 15 11 24 10 35 13V15L24 13 15 14 2 19ZM2 21 15 17 25 17 35 18V31L26 33H15L2 31Z" fill="currentColor"/><path stroke="#604125" stroke-width="3.1" fill="none" d="M5 30v-4m5 5v-6m5 7V22m6 10V21m6 11v-9m5 8v-7M8 20v-3m5 2v-4m5 2v-3m5 3v-3m5 3v-2"/>',
  swords: '<path d="M2 1L6 3L18 16L21 13L23 15L20 18L23 21L21 23L18 20L15 23L13 21L16 18L3 6ZM22 1L21 6L15 12L12 9L18 3ZM9 12L12 15L8 18L11 21L9 23L6 20L3 23L1 21L4 18L1 15L3 13L6 16Z"/>',
  purse: '<path d="M6 2Q9 0 12 2T18 2L15 7H9ZM8 8H16V10H8ZM8 11H16Q28 23 12 23Q-4 23 8 11"/><circle fill="#392514" cx="12" cy="17" r="3"/>',
  paw: '<ellipse cx="4" cy="10" rx="2.5" ry="3.5"/><ellipse cx="9" cy="6" rx="2.5" ry="4"/><ellipse cx="15" cy="6" rx="2.5" ry="4"/><ellipse cx="20" cy="10" rx="2.5" ry="3.5"/><path d="M4 18Q12 4 20 18Q22 24 12 21Q2 24 4 18"/>',
  pin: '<path fill-rule="evenodd" d="M12 23Q4 15 4 9a8 8 0 0 1 16 0Q20 15 12 23M12 5a4 4 0 0 0 0 8a4 4 0 0 0 0-8"/>'
};
function campSign(kind) {
  const side = kind === 'coin' || kind === 'arena' ? 36 : 24;
  return `<svg aria-hidden="true" viewBox="0 0 ${side} ${side}" fill="currentColor">${CAMP_SIGNS[kind]}</svg>`;
}
const SITE_SIGN = { shrine: 'temple', vow: 'temple', lair: 'paw', ruin: 'arch', vault: 'arch', barrow: 'arch', hamlet: 'home', hermit: 'home', master: 'home', healer: 'home', merchant: 'purse', camp: 'camp', chief: 'camp', slavers: 'camp', herb: 'oak', tale: 'book', bounty: 'swords', battlefield: 'swords', deserter: 'swords', cache: 'map' };
// The needle points from the column to the place. The distance is an estimate until the road is chosen.
function compassHtml(x, y, d) {
  if (d < 40) return `<small>${$t('province.compassHtml.here')}</small>`;
  const F = G.field, deg = Math.round((Math.atan2(y - F.y, x - F.x) * 180 / Math.PI + 90) / 5) * 5;
  return `<i class="needle" aria-hidden="true" style="transform:rotate(${deg}deg)"></i>`;
}
const campWeeks = n => `${n} ${n === 1 ? $t('province.compassHtml.week') : $t('province.compassHtml.weeks')}`;
function placesHtml() {
  const all = placeRows(), F = G.field, path = prov.big && prov.plan ? prov.plan.path : prov.path;
  const end = path && path[path.length - 1];
  const choice = prov.big && prov.plan && prov.plan.site;
  const destination = end && all.find(r => choice ? choice.id === r.st.id : r.st.x === end.x && r.st.y === end.y);
  const weeks = destination && marchDays(pathCost(F.x, F.y, path));
  const when = !destination ? all.length : weeks === 0 ? $t('province.placesHtml.when.this_week') : campWeeks(weeks);
  const count = destination && all.length > 4 ? `<em>${all.length}</em>` : '';
  const heading = $t('province.placesHtml.head.known_places_when', { count, when });
  if (!all.length) return { heading, rows: `<div class="listnote">${$t('province.placesHtml.no_place_is_known_yet_walk_on_or')}</div>` };
  const names = new Set(), same = new Set();
  for (const r of all) { if (names.has(r.name)) same.add(r.name); names.add(r.name); }
  const rows = all.map(row => {
    const { st, tag, sub, name, what, d } = row, dz = siteDanger(st), chosen = destination === row;
    const region = wildRegion(st.x, st.y), n = chosen ? weeks : marchDays(d);
    const time = !chosen && n > 0 ? campWeeks(n) : '';
    const info = [tag, sub, same.has(name) ? region : '', time].filter(Boolean).join(' &middot; ');
    const danger = dz ? $t('province.placesHtml.danger_dz_of_5', { dz }) : $t('province.placesHtml.no_danger_known');
    const where = `${name} · ${region} · ${wayTo(st.x, st.y)}`;
    const note = prov.big ? [what, danger, $t('province.chart.preview')].filter(Boolean).join('\n') : $t('province.placesHtml.v_v2_click_to_set_out_for_it', { v: what ? what + '\n' : '', v2: danger });
    return `<button class="place" data-act="${prov.big ? 'chartpick' : 'wildgo'}" data-v="${st.id}" aria-description="${esc(where)}"${chosen ? ' aria-current="true"' : ''}${tip(where + '\n' + note)}>
      ${campSign(SITE_SIGN[st.kind] || (tag ? 'route' : 'pin'))}<span class="placeword"><span>${name}</span>${info ? `<small>${info}</small>` : ''}</span>
      ${dz ? `<span class="skulls" role="img" aria-label="${esc(danger)}">${'<i></i>'.repeat(dz)}</span>` : ''}${compassHtml(st.x, st.y, d)}</button>`;
  }).join('');
  return { heading, rows };
}
function campNowHtml() {
  const F = G.field, allowance = marchDay(), left = pct(allowance - (F.march || 0), allowance);
  return `<h2${tip($t('province.campNowHtml.how_much_of_this_weeks_march_is'))}>${campSign('boot')}${$t('province.campNowHtml.weeks_march')}<span>${$t('province.campNowHtml.left_percent_left', { left })}</span></h2>
    <div class="marchbar${left < 20 ? ' low' : ''}"><i style="width:${left}%"></i></div>`;
}

// Refresh just the parts that change as the column walks. Keep the keyboard on the same destination as the list reorders.
function campUpdate() {
  const update = (id, html) => {
    const el = document.getElementById(id);
    if (!el || el.dataset.h === html) return;
    const focus = document.activeElement, keep = focus && focus.parentNode === el && focus.dataset.v;
    el.innerHTML = html; el.dataset.h = html;
    if (keep) { const row = Array.from(el.children).find(b => b.dataset.v === keep); if (row) row.focus({ preventScroll: true }); }
  };
  update('campNow', campNowHtml());
  if (prov.big) {
    update('chartRoute', chartRouteHtml());
    const march = document.getElementById('chartMarch');
    if (march) march.disabled = !(prov.plan && prov.plan.path);
  } else update('campHere', hereHtml());
  if (!prov.scene) {
    const { heading, rows } = placesHtml();
    update('placesTitle', heading);
    update('placeList', rows);
  }
  const home = document.getElementById('campHome'), way = wayTo(WILD.TOWN.x, WILD.TOWN.y);
  if (home && !home.disabled && home.dataset.way !== way) {
    home.dataset.way = way;
    home.dataset.tip = way + '\n' + $t('province.renderWilds.body.sends_the_column_back_to_the');
  }
}

// At the roadside or inside the picture, an action has the same price, effects and reason for waiting.
function landOffer(st, brief) {
  if (!st) return '';
  const { u, cost, why } = st;
  if (u.off) return `<div class="landwhy">${u.off}</div>`;
  const words = landUseWords(u), price = cost ? `<span class="num">${$t('main.market.denarii', { n: cost })}</span>` : '';
  const hint = why || (u.cool > 1 ? $t('province.hereHtml.you_can_use_it_again_after_cool', { cool: u.cool }) : $t('province.hereHtml.you_can_use_it_once_a_week'));
  return `<div class="landoffer${u.changed ? ' changed' : ''}">
    ${brief ? '' : `<div>${u.what}</div>`}${words ? `<div class="landgain">${words.charAt(0).toUpperCase() + words.slice(1)}.</div>` : ''}
    <button data-act="landuse" aria-keyshortcuts="F" class="primary"${why ? ' disabled' : ''}${tip(hint)}>${u.verb}${price}<span class="key">F</span></button>
    ${why ? `<div class="landwhy">${why}</div>` : ''}</div>`;
}
function hereHtml() {
  const n = !prov.scene && landmarkHere();
  if (!n) return '';
  const st = landUseState(n), pic = typeof LAND_SCENES !== 'undefined' && !!LAND_SCENES[n];
  if (!st && !pic) return '';
  const lore = taleLore(n) || LORE[n];
  return `<div class="here">
    <div class="heretop"><h2>${campSign('pin')}${n}</h2>
      ${pic ? `<button class="landvisit" data-act="landenter" aria-keyshortcuts="V"${tip($t('province.hereHtml.go_up_to_it_the_place_itself_and'))}>${$t('province.hereHtml.go_up_to_it_v')}</button>` : ''}</div>
    ${lore ? `<div class="herelore">${lore}</div>` : ''}
    ${landOffer(st, pic)}</div>`;
}

function provFrame(ts) {
  const cv = document.getElementById('wildCanvas');
  if (!cv || !G || !G.field) { prov.raf = 0; return; }
  const arena = document.getElementById('arena'), modal = document.getElementById('modal');
  const busy = (arena && !arena.hidden) || (modal && !modal.hidden) || !!G.ruin || !!ui.man;      // (ui.man: a man's page is up over the map, and the column waits)
  if (ts - prov.last > 15) {
    const T = ts / 1000, dt = Math.min(0.25, Math.max(0, T - (prov.prev || T)));
    prov.last = ts; prov.prev = T;
    try {
      if (busy || prov.big) villageStill(); else if (prov.scene) landStep(dt); else provStep(dt);      // (prov.scene: a place is being looked at, lands.js; nothing moves on the map meanwhile, and the keys walk the lanista about the place)
      if (G.field && !(arena && !arena.hidden)) {
        if (prov.scene && typeof landDraw === 'function') landDraw(T); else { drawProvince(cv, T); if (!prov.big && typeof sceneShade === 'function') sceneShade(cv, cv.width / PROV.VW); }      // (the graphics card goes over the country, shade.js; not over the chart of it, which is ink on a table)
        const tick = ts - prov.mini > 400, mini = document.getElementById('wildMini');
        if (mini) drawMini(mini, !tick);
        if (tick) {
          prov.mini = ts;
          SFX.mood({ danger: wildTier(G.field.x, G.field.y) });
          campUpdate();
        }
        if (ts - prov.saved > 6000 && !busy) { prov.saved = ts; save(); }
      }
    } catch (e) { console.error(e); prov.raf = 0; return; }
  }
  prov.raf = requestAnimationFrame(provFrame);
}

// ---------- the quests: everything the school has been asked to do, in one place (the first page of the journal, main.js) ----------
// What was taken on at the fountain, what the Magistrate has posted, what was promised to a man of yours, and the
// trail of the eagle: each with who asked, where it is, how far, how dangerous, how long is left and what it pays,
// and a button to set out for it; and, last, what has been finished with.
function questsPage() {
  const F = G.field, M = wildMap(), dn = n => `${n} week${n === 1 ? '' : 's'}`, from = F ? [F.x, F.y] : [WILD.TOWN.x + 22, WILD.TOWN.y];
  // how long the march is, by the way the column would actually take
  const march = (x, y) => { const path = wildRoute(from[0], from[1], x, y); return path ? marchDays(pathCost(from[0], from[1], path)) : null; };
  const far = (x, y, n) => { const dir = F ? wayTo(x, y).replace(/^(this week|about \d+ weeks?) ?/, '') : ''; return n === null ? $t('province.questsModal.far.no_way_there_on_foot') : `${n === 0 ? $t('province.daysWord.there_this_week') : n === 1 ? $t('province.questsModal.far.a_week_s_march') : $t('province.questsModal.far.n_weeks_march', { n })}${dir && dir !== 'close by' ? ' ' + dir : ''}${F ? '' : $t('province.questsModal.far.from_the_gate')}`; };
  const go = id => F && siteById(id) ? `<button class="primary" data-act="questgo" data-v="${id}">${$t('province.questsModal.go.set_out')}</button>` : '';
  const chip = (txt, cls, t) => `<span class="qchip ${cls || ''}"${t ? tip(t) : ''}>${txt}</span>`;
  const danger = t => t ? chip(campSign('swords') + $t('province.questsModal.sk.danger_t_of_5', { t }), 'risk') : '';
  const travel = (x, y, n) => chip(campSign('boot') + far(x, y, n));
  // time: what is left against what the road takes
  const clock = (left, n) => { const tight = n !== null && n >= left, close = n !== null && !tight && left - n <= 2;
    return chip(questTimeLeft(left), tight ? 'bad' : close || left <= 3 ? 'warn' : '', tight ? $t('province.questsModal.clock.the_march_alone_takes_as_long_as') : close ? $t('province.questsModal.clock.there_is_little_time_to_spare') : $t('province.questsModal.clock.how_long_they_will_wait_for_word')); };
  const drop = (q, armed) => armed
    ? `<span class="bad">${$t('province.questsPage.forfeit')}</span><button class="primary" data-act="questdrop" data-v="${q.id}">${$t('province.questsPage.confirm')}</button><button data-act="qcancel">${$t('main.saveActions.cancel')}</button>`
    : `<button data-act="questdrop" data-v="${q.id}"${tip($t('province.questsModal.rows.give_up_this_quest_you_lose_1'))}>${$t('province.questsModal.rows.give_it_up')}</button>`;
  const card = (cls, title, sub, chips, body, btns, info) => ({ cls, title, sub, chips, body, btns, ...info });
  const groups = [];
  // ---- from the town ----
  { const rows = errands().map(q => {
      const T = ERRANDS[q.tpl], second = T.type === 'rescue' && q.step === 1, mark = second ? q.mark2 : q.mark, x = second ? q.x2 : q.x, y = second ? q.y2 : q.y, left = Math.max(0, q.until - G.day), n = march(x, y), hint = goalHint(T), armed = ui.dropArm === q.id;
      const what = T.type === 'rescue' ? (second ? $t('province.questsModal.rows.the_trail_leads_here_there_will') : $t('province.questsModal.rows.ask_here_which_way_they_were')) : T.type === 'fight' ? $t('province.questsModal.rows.there_will_be_a_fight') : T.type === 'fetch' ? $t('province.questsModal.rows.search_for_v_v2', { v: T.thing || $t('province.questsModal.rows.what_was_lost'), v2: q.tries ? $t('province.questsModal.rows.looked_v_already', { v: q.tries === 1 ? $t('province.questsModal.rows.once') : q.tries + ' times' }) : '' }) : T.cost ? $t('province.questsModal.rows.carry_the_offering_there_and_add', { cost: T.cost }) : T.day ? $t('province.questsModal.rows.it_will_take_a_week_there') : $t('province.questsModal.rows.carry_it_there');
      const chips = clock(left, n) + travel(x, y, n) + danger(q.tier) + chip(campSign('purse') + $t('province.questsModal.rows.pay_denarii', { pay: q.pay }), 'gold', $t('province.questsModal.rows.paid_at_the_fountain_in_the')) + (q.fame ? chip($t('province.questsModal.rows.fame_fame', { fame: q.fame })) : '') + (T.favor ? chip(`${PATRONS[T.favor[0]].name.replace(/^The /, '')} +${T.favor[1]}`, '', $t('province.questsModal.rows.favour_when_it_is_paid')) : '')
        + (q.relic ? chip(RELICS[q.relic].name, 'gold', RELICS[q.relic].note) : '') + (hint ? chip(hint, 'gold', $t('province.questsModal.rows.doing_it_this_way_earns_extra')) : '') + (T.type === 'rescue' ? chip(second ? $t('province.questsModal.rows.second_of_two_places') : $t('province.questsModal.rows.first_of_two_places')) : '');
      return card('quest', T.title(mark), $t('province.questsModal.rows.for_name_what_mark_wildregion', { name: q.giver.name, what: GIVERS[q.giver.kind].what, mark, wildRegion: wildRegion(x, y) }), chips, `${T.ask(q)}<div class="qnote">${what}${q.boss && T.lead ? ' ' + T.lead(q) : ''}</div>`,
        (armed ? '' : go('e' + q.id)) + drop(q, armed),
        { id: 'e' + q.id, mark, left, pay: q.pay, urgent: left <= 3 || (n !== null && n >= left), brief: questTimeLeft(left), icon: T.type === 'fight' ? 'swords' : T.type === 'rescue' ? 'eye' : 'route' });
    }).sort((u, v) => u.left - v.left);
    const owe = owed().map(q => card('done', ERRANDS[q.tpl].title(q.mark), $t('province.questsModal.owe.name_is_waiting_at_the_fountain', { name: q.giver.name }), chip(`${$t('province.questsModal.owe.owedpay_denarii_to_collect', { owedPay: q.owedPay })}`, 'gold') + (q.owedFame ? chip($t('province.questsModal.owe.owedfame_fame', { owedFame: q.owedFame })) : '') + (q.well ? chip($t('province.questsModal.owe.done_well'), 'gold') : '') + (ERRANDS[q.tpl].next ? chip($t('province.questsModal.owe.has_more_to_say'), 'warn', $t('province.questsModal.owe.the_same_person_has_something')) : '') + chip($t('province.questsModal.owe.sends_it_round_in_dn', { dn: dn(Math.max(0, 30 - (G.day - q.done))) }), '', $t('province.questsModal.owe.if_you_do_not_collect_it_within')), '', F ? `<button class="primary" data-act="questgo" data-v="home">${$t('province.questsModal.owe.go_home')}</button>` : '',
      { id: 'due' + q.id, scene: 'square', icon: 'purse', brief: $t('province.questsModal.owe.owedpay_denarii_to_collect', { owedPay: q.owedPay }) }));
    const ask = asksNow().map(q => card('asking', q.giver.name, $t('province.questsModal.ask.what_waiting_by_the_fountain_in', { what: GIVERS[q.giver.kind].what }), chip($t('province.questsModal.ask.waits_dn_more', { dn: dn(Math.max(1, q.leaves - G.day + 1)) }), q.leaves - G.day <= 0 ? 'warn' : '') + chip($t('province.questsModal.ask.walk_up_to_the_fountain_to_hear')), '', '',
      { id: 'ask' + q.id, scene: 'square', icon: 'home', brief: $t('province.questsPage.at_fountain') }));
    if (rows.length || owe.length || ask.length) groups.push(['town', $t('province.questsModal.from_the_town_length_of_3_in', { length: rows.length }), rows.concat(owe, ask)]); }
  // ---- the Magistrate's bounty ----
  if (bountyLive()) { const b = G.bounty, n = march(b.x, b.y), left = b.until - G.day;
    groups.push(['bounty', $t('province.questsModal.the_magistrate'), [card('bounty', b.name, $t('province.questsModal.a_price_on_their_heads_region', { region: b.region }), clock(left, n) + travel(b.x, b.y, n) + danger(b.tier) + chip(campSign('purse') + $t('province.questsModal.rows.pay_denarii', { pay: b.pay }), 'gold', $t('province.questsModal.paid_by_the_magistrate_when_it')), $t('province.questsModal.take_the_school_there_and_deal'), go('bounty'),
      { id: 'bounty', pay: b.pay, brief: questTimeLeft(left), urgent: left <= 3 || (n !== null && n >= left), icon: 'swords' })]]); }
  // ---- journeys promised to your own men ----
  { const rows = G.roster.filter(x => x.quest && QUESTS[x.quest.id]).map(g => { const Q = QUESTS[g.quest.id], id = questMarkId(g), st = siteById(id), waited = G.day - g.quest.since, n = st ? march(st.x, st.y) : null, next = 15 - (waited % 15);
      return card('journey', `${g.name}: ${lower(Q.name)}`, questWhere(g), chip($t('province.questsModal.rows.promised_dn_ago', { dn: dn(waited) }), waited >= 10 ? 'warn' : '') + (st ? travel(st.x, st.y, n) + (siteDanger(st) ? danger(siteDanger(st)) : chip($t('province.questsModal.rows.no_fight_expected'))) : chip($t('province.questsModal.rows.the_place_is_not_yet_found'), 'warn')) + chip($t('province.questsModal.rows.loses_heart_in_dn', { dn: dn(next) }), next <= 3 ? 'warn' : '', $t('province.questsModal.rows.every_fifteen_weeks_he_is_kept')) + (g.quest.heard ? chip($t('province.questsModal.rows.he_has_told_you_what_it_is'), 'gold', $t('province.questsModal.rows.every_cost_at_the_end_of_his')) : '') + (g.away ? chip($t('province.questsModal.rows.away_on_contract'), 'bad') : '') + chip($t('province.questsModal.rows.never_deserts_once_it_is_done'), 'gold'),
        Q.ask(g, g.quest.mark || $t('province.questsModal.rows.the_place')), st && !g.away ? go(id) : '',
        { id: 'j' + g.id, mark: g.quest.mark, brief: $t('province.questsModal.rows.loses_heart_in_dn', { dn: dn(next) }), urgent: next <= 3, icon: 'boot', scene: 'ludus' }); });
    if (rows.length) groups.push(['journey', $t('province.questsModal.promised_to_your_men'), rows]); }
  // ---- stories of the places ----
  { const rows = talesOpen().map(id => { const T = TALES[id], t = taleOf(id), S = T.steps[t.step], st = siteById('t_' + id), n = st ? march(st.x, st.y) : null, dz = st ? siteDanger(st) : 0;
      return card('tale', T.name, st ? `${S.mark}, ${wildRegion(st.x, st.y)}` : S.mark, (st ? travel(st.x, st.y, n) : '') + (dz ? danger(dz) : chip($t('province.questsModal.rows.no_fight_looked_for'))) + chip($t('province.questsModal.rows.part_v_of_length', { v: t.step + 1, length: T.steps.length })) + chip($t('province.questsModal.rows.no_time_limit')),
        `${$t('province.questsModal.rows.it_began_at_lower_with_lower2', { lower: lower(T.steps[0].mark), lower2: lower(T.steps[0].who) })}<div class="qnote">${$t('province.questsModal.rows.the_story_leads_to_lower_walk_up', { lower: lower(S.mark) })}</div>`, st ? go('t_' + id) : '',
        { id: 't_' + id, mark: S.mark, brief: S.mark, icon: 'oak' }); });
    const told = Object.keys(TALES).filter(id => taleOf(id).done).length;
    if (rows.length) groups.push(['tales', $t('province.questsModal.stories_of_the_province_told_of', { told, length: Object.keys(TALES).length }), rows]); }
  // ---- the eagle ----
  { const lead = eagleLead(); if (lead) { const st = wildSites().find(s => ['deserter', 'battlefield', 'chief', 'barrow'].includes(s.kind) && siteLive(s) && M.marks[s.id]), n = st ? march(st.x, st.y) : null;
      groups.push(['tales', $t('province.questsModal.the_lost_eagle'), [card('eagle', $t('province.questsModal.the_eagle_of_the_seventeenth'), st ? `${st.name}, ${wildRegion(st.x, st.y)}` : $t('province.questsModal.the_trail_of_a_lost_legion'), (st ? travel(st.x, st.y, n) + danger(siteDanger(st)) : '') + chip($t('province.questsModal.step_min_of_5', { min: Math.min(5, M.story) })) + chip($t('province.questsModal.rows.no_time_limit')), lead, st ? go(st.id) : '',
        { id: 'eagle', brief: $t('province.questsModal.step_min_of_5', { min: Math.min(5, M.story) }), icon: 'temple', scene: 'chronicle' })]]); } }
  // ---- what has been finished with, newest first ----
  { const P = (G.questsPast || []).slice().reverse(), END = { done: [$t('province.questsPage.done'), 'good'], well: [$t('province.questsModal.owe.done_well'), 'gold'], failed: [$t('province.questsPage.failed'), 'bad'], dropped: [$t('province.questsPage.END.given_up'), 'bad'], lapsed: [$t('province.questsPage.END.let_lapse'), 'bad'] },
      KIND = { town: $t('province.questsPage.KIND.for_the_town'), bounty: $t('province.questsPage.KIND.a_bounty'), journey: $t('province.questsPage.KIND.a_journey'), tale: $t('province.questsPage.KIND.a_story_of_the_province'), eagle: $t('province.questsPage.KIND.the_lost_eagle') };
    const rows = P.map((x, i) => {
      const E = END[x.end] || END.done, week = $t('province.questsPage.week', { d: x.d });
      const sub = [x.who, KIND[x.k], week].filter(Boolean).join(' &middot; ');
      return card('past', x.t, sub, chip(E[0], E[1]) + (x.pay ? chip($t('province.questsPage.rows.pay_denarii', { pay: x.pay }), 'gold') : ''), '', '',
        { id: 'past' + i, pay: x.pay, brief: `${E[0]} &middot; ${week}`, icon: 'book', scene: 'chronicle' });
    });
    if (rows.length) groups.push(['history', $t('province.questsPage.finished_the_last_length', { length: rows.length }), rows]); }
  // ---- the head of it: what presses ----
  const urgent = errands().filter(q => q.until - G.day <= 3).length + (bountyLive() && G.bounty.until - G.day <= 3 ? 1 : 0), toCollect = owed().reduce((s2, q) => s2 + q.owedPay, 0), promised = errands().reduce((s2, q) => s2 + q.pay, 0) + (bountyLive() ? G.bounty.pay : 0);
  const head = `<div class="qsum">${$t('province.questsModal.head.v_v2_v3_v4_done_so_far', { v: urgent ? `<span class="bad">${$t('province.questsModal.head.urgent_will_not_wait_three_weeks', { urgent })}</span>` : `<span>${$t('province.questsModal.head.nothing_presses')}</span>`, v2: promised ? `<span>${$t('province.questsModal.head.promised_denarii_promised_for', { promised })}</span>` : '', v3: toCollect ? `<span class="gold">${$t('province.questsModal.head.tocollect_waiting_at_the', { toCollect })}</span>` : '', v4: G.questsDone || 0 })}</div>`;
  // Keep the choices in sight, even when all the work fits on one page. The selection belongs to the
  // journal only: picking a destination must never change the column's orders.
  const tabs = { all: $t('province.questsPage.all'), town: $t('province.questsPage.town'), bounty: $t('province.placeRows.tag.bounty'),
    journey: $t('province.questsPage.journeys'), tales: $t('province.questsPage.tales'), history: $t('province.questsPage.history') };
  const entries = groups.flatMap(([tab, heading, rows]) => rows.map(r => ({ ...r, tab, heading })));
  const at = entries.some(r => r.tab === ui.qtab) ? ui.qtab : 'all';
  const rows = at === 'all' ? entries : entries.filter(r => r.tab === at);
  const pick = rows.find(r => r.id === ui.qpick) || rows[0];
  const filters = Object.keys(tabs).map(k => {
    const count = k === 'all' ? entries.length : entries.filter(r => r.tab === k).length;
    return `<button class="${at === k ? 'on' : ''}" data-act="qtab" data-v="${k}" aria-pressed="${at === k}"${!count && k !== 'all' ? ' disabled' : ''}>${tabs[k]} <span class="num">${count}</span></button>`;
  }).join('');
  const art = scene => `<canvas aria-hidden="true" data-evart="${scene}" width="590" height="190"></canvas>`;
  if (!pick) return `<div class="qempty">${art('square')}<p>${$t('province.questsModal.you_have_no_quests_at_the_moment')}</p></div>`;

  const list = rows.map(r => `<button class="qcard ${r.cls}${r === pick ? ' on' : ''}${r.urgent ? ' urgent' : ''}" data-act="qpick" data-v="${r.id}" aria-pressed="${r === pick}">
    <span class="qseal">${campSign(r.icon)}</span><span class="${r.cls === 'past' ? 'qpast' : 'qt'}"><b>${r.title}</b><small>${r.brief}${r.pay ? ` &middot; <span class="gold">${$t('province.questsModal.rows.pay_denarii', { pay: r.pay })}</span>` : ''}</small></span></button>`).join('');
  const place = pick.mark && typeof LAND_SCENES !== 'undefined' && LAND_SCENES[pick.mark];
  const scene = place ? place.key : pick.scene || 'contracts';
  return `<div class="qtabs">${filters}</div>${head}
    <div class="qboard">
      <div class="qlist">${list}</div>
      <section class="qdetail">
        <div class="qview">${art(scene)}<div class="qcaption"><div>${pick.heading}</div><h3>${pick.title}</h3></div></div>
        <div class="qsub">${pick.sub}</div>
        <div class="qchips">${pick.chips}</div>
        ${pick.body ? `<div class="qbody">${pick.body}</div>` : ''}
        ${pick.btns ? `<div class="qbtns">${pick.btns}</div>` : ''}
      </section>
    </div>
    ${F || pick.cls === 'past' || pick.cls === 'asking' ? '' : `<small class="qfoot">${$t('province.questsModal.once_you_are_out_through_the')}</small>`}`;
}
// How many matters are in hand, for the tab of the journal that lists them.
const questsInHand = () => errands().length + owed().length + (bountyLive() ? 1 : 0) + talesOpen().length + G.roster.filter(g => g.quest && QUESTS[g.quest.id]).length + (eagleLead() && wildMap().story < 6 ? 1 : 0);

// ---------- the camp: who is with you, and what can be done without going home ----------
function campRow(g) {
  const injury = g.injury > 0, tired = g.fatigue > 75, perk = g.perkPending > 0;
  const state = injury ? campWeeks(g.injury) : tired ? $t('province.campRow.short.spent') : perk ? $t('province.campRow.state.perk') : '';
  const note = $t('province.campRow.name_name2_power_rating_v_health', { name: g.name, name2: CLASSES[g.cls].name, rating: rating(g), v: injury ? $t('province.campRow.wounded_for_injury_more_week_v', { injury: g.injury, v: g.injury === 1 ? '' : 's' }) : tired ? $t('province.campRow.exhausted') : perk ? $t('province.campRow.has_a_perk_to_choose') : '', hp: Math.round(g.hp), maxHp: maxHp(g), fatigue: Math.round(g.fatigue), morale: Math.round(g.morale) });
  return `<button class="campfighter" data-act="manopen" data-v="${g.id}"${tip(note)} aria-label="${esc(note.split('\n').slice(0, 2).join(' '))}">
    <span class="campface"><canvas width="48" height="56" data-portrait="${g.id}"></canvas>${state ? `<small class="${injury || tired ? 'bad' : 'gold'}">${state}</small>` : ''}</span>
    <span class="camplife"><i style="width:${pct(g.hp, maxHp(g))}%"></i></span><span class="campname">${esc(g.name)}</span>
  </button>`;
}
function campParty(men) {
  const fit = fieldParty().length, hurt = men.filter(g => g.injury > 0).length, perks = men.filter(g => g.perkPending > 0).length;
  const status = [hurt ? $t('province.renderWilds.body.length_hurt', { length: hurt }) : '', perks === 1 ? $t('province.renderWilds.body.perk_name', { name: men.find(g => g.perkPending > 0).name }) : perks ? $t('province.renderWilds.body.length_perks_to_choose', { length: perks }) : ''].filter(Boolean).join(' · ');
  return `<div class="campparty">
    <h2${tip($t('province.campNowHtml.the_combined_strength_of_your'))}>${$t('province.campParty.gladiators_fit_fit_campsign', { fit, campSign: campSign('swords'), yours: yours() })}</h2>
    ${status ? `<div class="campstatus">${status}</div>` : ''}
    <div class="campstrip">
      ${men.length > 5 ? `<button data-act="campturn" data-v="-1" aria-label="${$t('province.campParty.previous_gladiators')}">‹</button>` : ''}
      <div class="campmen">${men.map(campRow).join('') || `<div class="listnote">${$t('province.renderWilds.body.nobody_is_with_you')}</div>`}</div>
      ${men.length > 5 ? `<button data-act="campturn" data-v="1" aria-label="${$t('province.campParty.next_gladiators')}">›</button>` : ''}
    </div>
  </div>`;
}
// A gold eagle between two sprays of laurel on the expedition's standard.
function campStandard() {
  const leaf = '<path d="M0 0Q-6 -6 0 -15Q5 -6 0 0M0 -1Q-1 -5 0 -10Q1 -5 0 -1" fill-rule="evenodd"/>';
  const half = '<path d="M55 94Q13 82 15 43Q15 24 34 9Q17 24 17 43Q16 80 56 91Z"/>' + Array.from({ length: 9 }, (_, i) => {
    const a = (115 + i * 13) * Math.PI / 180;
    return `<g transform="translate(${Math.round(57 + 41 * Math.cos(a))} ${Math.round(47 + 44 * Math.sin(a))}) rotate(${-65 + i * 13})"><g transform="rotate(-38)">${leaf}</g><g transform="rotate(33) scale(.85)">${leaf}</g></g>`;
  }).join('') + '<g transform="translate(30 15) rotate(43)">' + leaf + '</g><path d="M50 45L39 38L16 27L19 34L33 43L20 39L25 47L36 50L25 50L32 56L41 55L33 59L39 62L46 57L41 68L38 67L37 71L43 72L46 66L43 77L49 74L50 62Z"/>';
  return `<div class="campflag"><svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${half}<g transform="translate(100) scale(-1 1)">${half}</g><path d="M43 45L49 35L45 34L42 36L42 31L54 30L59 48L52 65L52 79L48 79L47 65Z"/></svg></div>`;
}
function campHeading(days) {
  return `<div class="campheading"${tip('day')}>${campStandard()}<div><h1>${$t('province.campHeading.expedition')}</h1>
    <div>${$t('province.campHeading.week_day_v', { day: G.day, v: days === 1 ? $t('province.campHeading.1_week_out') : $t('province.campHeading.days_weeks_out', { days }) })}</div></div></div>`;
}
function campFunds() {
  const dg = daysToGames(), net = stipend() - upkeep(), amount = G.denarii.toLocaleString(LANG);
  const games = dg === 0 ? $t('province.renderWilds.head.this_week') : `<strong>${dg}</strong> ${dg === 1 ? $t('province.compassHtml.week') : $t('province.compassHtml.weeks')}`;
  return `<div class="campfunds">
    <div${tip('denarii')}>${campSign('coin')}<div><strong class="${G.denarii < 0 ? 'bad' : ''}">${amount}</strong> ${$t('province.campFunds.denarii_v_net_per_week', { v: net >= 0 ? '+' : '', net })}</div></div>
    <div${tip('awaygames')}>${campSign('arena')}<div class="${dg <= 1 ? 'bad' : ''}">${games}<small>${dg === 0 ? $t('province.renderWilds.head.games_at_the_arena') : $t('province.campFunds.until_the_games')}</small></div></div>
  </div>`;
}
function chartRouteHtml() {
  const plan = prov.plan, path = plan ? plan.path : prov.path, end = plan || (path && path[path.length - 1]);
  const title = plan ? $t('province.chart.plan') : end ? $t('province.chart.underway') : $t('province.chart.paused');
  let words = `<strong>${$t('province.chart.choose')}</strong><div>${$t('province.chart.how')}</div>`;
  if (end) {
    const region = wildRegion(end.x, end.y), band = plan ? plan.band : G.field.packs.find(b => b.id === prov.hunt);
    const home = plan ? plan.home : prov.dest === 'Home';
    const name = home ? $t('province.chart.home') : band ? (band.kind === 'wolves' ? $t('province.chart.wolves') : $t('province.chart.outlaws')) : (plan ? plan.dest : prov.dest) || region;
    const site = plan ? plan.site : wildSites().find(s => s.x === end.x && s.y === end.y && siteKnown(s));
    const danger = home ? 0 : site ? siteDanger(site) : wildTier(end.x, end.y);
    const risk = danger ? $t('province.placesHtml.danger_dz_of_5', { dz: danger }) : $t('province.placesHtml.no_danger_known');
    words = `<strong>${esc(name)}</strong>`;
    if (!path) words += `<div class="bad">${end.tied ? tiedWord() : $t('province.drawProvince.tip.you_cannot_walk_there')}</div>`;
    else {
      const n = marchDays(pathCost(G.field.x, G.field.y, path));
      words += `<div>${name === region ? '' : esc(region) + ' &middot; '}${risk}</div>
        <div class="gold">${n ? $t('province.chart.arrival', { duration: campWeeks(n), week: G.day + n }) : $t('province.placesHtml.when.this_week')}</div>`;
      if (n > 0 && daysToGames() <= n) words += `<div class="bad">${$t('province.chart.games')}</div>`;
      if (!plan) words += `<div>${$t('province.chart.resume')}</div>`;
    }
  }
  return `<h2>${campSign('route')}${title}</h2>${words}`;
}

function chartPanel(places) {
  const M = wildMap();
  return `<div class="charthead"><h1>${$t('province.chart.title')}</h1>
    <button data-act="bigmap">${$t('province.renderWilds.body.close_map')}<span class="key">M</span></button></div>
    <div class="chartweek">${$t('province.provDial.week_day', { day: G.day })} &middot; ${hourWord()}</div>
    <div id="campNow"></div>
    <div id="chartRoute" role="status" aria-atomic="true"></div>
    <div class="campbtns chartorders">
      <button data-act="chartpick" data-v="home">${campSign('home')}${$t('province.chart.home')}<span class="key">R</span></button>
      <button id="chartMarch" class="primary" data-act="chartmarch" disabled>${campSign('boot')}${$t('province.chart.march')}</button>
    </div>
    ${places}
    <div class="chartkey">
      <span><i class="standard"></i>${$t('province.chart.column')}</span>
      <span><i class="marked"></i>${$t('province.chart.clue')}</span>
      <span><i class="standard enemy"></i>${$t('province.chart.outlaws')}</span>
      <span>${campSign('paw')}${$t('province.chart.wolves')}</span>
      <span><i class="settled"></i>${$t('province.chart.done')}</span>
      <span><span class="skulls" aria-hidden="true"><i></i></span>${$t('province.chart.danger')}</span>
    </div>
    <div class="listnote"${tip('fieldrules')}>${$t('province.renderWilds.body.v_walked_cleared_places_dealt', { v: Math.round(wildExplored() * 100), cleared: M.cleared })} <span class="${safeRegions().length ? 'gold' : ''}"${tip($t('province.renderWilds.body.a_region_is_safe_when_every_lair', { SAFE_TOLL, join: Object.entries(regionTally()).map(([r, t]) => `${r}: ${t.done} of ${t.n}${t.done >= t.n ? ' - safe' : ''}`).join('\n') }))}>${$t('province.renderWilds.body.length_of_length2_regions_safe_v', { length: safeRegions().length, length2: Object.keys(regionTally()).length, v: safeRegions().length ? $t('province.renderWilds.body.v_a_week', { v: SAFE_TOLL * safeRegions().length }) : '' })}</span>${M.bounties ? $t('province.renderWilds.body.bounties_bount_v_taken', { bounties: M.bounties, v: M.bounties === 1 ? 'y' : $t('province.renderWilds.body.ies') }) : ''}</div>`;
}

function campOrders() {
  const inside = placeNow(), waiting = prov.scene && !inside && landNeedsAnswer(), lock = inside || waiting ? ' disabled' : '';
  const why = waiting && $t('lands.landOutHtml.this_must_be_answered_first');
  return `<div class="campbtns${prov.scene ? ' four' : ''}">
    <button class="primary" data-act="makecamp"${lock}${tip(why || (inside ? $t('province.renderWilds.body.not_inside_a_place_the_column') : 'makecamp'))}>${campSign('camp')}${$t('province.renderWilds.body.make_camp_e')}</button>
    <button data-act="scout"${lock}${tip(why || $t('province.renderWilds.body.spend_the_week_scouting_from', { v: staffLvl('scout') ? $t('province.renderWilds.body.further_for_your_scout') : $t('province.renderWilds.body.a_scout_would_see_further') }))}>${campSign('eye')}${$t('province.renderWilds.body.scout')}</button>
    <button id="campHome" data-act="wildgo" data-v="home"${lock}${why ? tip(why) : ''}>${campSign('home')}${$t('province.renderWilds.body.go_home_r')}</button>
    ${prov.scene ? `<button data-act="bigmap"${lock}${tip(why || 'bigmap')}>${campSign('map')}${$t('province.renderWilds.body.whole_map')}<span class="key">M</span></button>` : ''}
  </div>
  <div class="campfoot">
    <button data-act="quests"${tip($t('province.renderWilds.head.everything_the_school_has_been'))}>${campSign('book')}${$t('province.renderWilds.head.quests')}${questsInHand() ? '<i></i>' : ''}</button>
    <button data-act="help"${tip($t('province.renderWilds.head.help_how_the_game_works_and_the'))}>${campSign('help')}${$t('province.renderWilds.head.help')}</button>
    <button data-act="menu"${tip($t('province.renderWilds.head.settings_saves_statistics_of', { v: typeof escFree === 'function' && !escFree() ? '' : $t('province.renderWilds.head.key_esc') }))}>${campSign('menu')}${$t('province.renderWilds.head.menu')}</button>
  </div>`;
}
function campMap() {
  return `<button data-act="bigmap"${placeNow() ? ' disabled' : ''}${tip('bigmap')}>
    <canvas id="wildMini" width="240" height="180"${tip('minimap')}></canvas>
    <span>${campSign('map')}${$t('province.renderWilds.body.whole_map')}<span class="key">M</span></span>
  </button>`;
}
function renderWilds() {
  const el = $('#wilds');
  if (!el) return;
  const out = !!(G && G.field && !G.ruin);
  el.hidden = !out;
  provLandAhead();
  if (!out) return;
  const F = G.field, M = wildMap(), men = G.roster.filter(g => !g.away);
  const unseen = men.filter(g => g.quest && QUESTS[g.quest.id] && !wildSites().some(st => (st.journey || QUEST_SITE[st.kind]) && questAt(st) === g && siteKnown(st)));      // a journey whose place is not yet on the list below
  const lead = eagleLead();
  const map = $('#mapOrder');
  if (map) map.innerHTML = prov.scene || prov.big ? '' : campMap();
  const panel = $('#camp'), strip = panel.querySelector('.campmen'), scroll = strip ? strip.scrollLeft : 0;
  const places = panel.querySelector('#placeList'), top = places ? places.scrollTop : 0;
  const list = prov.scene ? '' : '<div class="campplaces"><h2 id="placesTitle"></h2><div id="placeList"></div></div>';
  panel.innerHTML = prov.big ? chartPanel(list) : `${campHeading(F.days)}${campFunds()}
    <div id="campNow"></div>${campParty(men)}
    <div class="campnotes">
      <div id="campHere"></div>
      ${F.note && F.note.day === G.day && !prov.scene ? `<div class="dealmsg ${F.note.ok ? '' : 'bad'}" style="margin:0 0 6px">${F.note.text}</div>` : ''}
      ${lead && M.story < 6 ? `<div class="lead"${tip(`${lead}\n${TIPS.eagle || ''}`)}>${$t('province.renderWilds.body.the_eagle_lead', { lead })}</div>` : ''}
      ${unseen.length ? `<div class="lead"${tip($t('province.renderWilds.body.a_journey_you_promised_one_of', { join: unseen.map(g => `${g.name}: ${questWhere(g)}.`).join('\n') }))}>${$t('province.renderWilds.body.promised_join', { join: unseen.map(g => `<b>${g.name}</b>: ${questWhere(g)}.`).join(' ') })}</div>` : ''}
    </div>
    ${list}
    ${campOrders()}`;
  if (scroll && !prov.big) panel.querySelector('.campmen').scrollLeft = scroll;
  campUpdate();
  if (top && !prov.scene) panel.querySelector('#placeList').scrollTop = top;
  if (typeof landRender === 'function') landRender();      // the place the column has gone up to, if it has: its picture, and what is to be done there
  if (!prov.raf) { prov.last = 0; prov.prev = 0; prov.raf = requestAnimationFrame(provFrame); }
  const m = document.getElementById('wildMini'); if (m) drawMini(m);
  paintPortraits();
}
