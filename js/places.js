'use strict';
// The picture beside the town. At your own school it is the yard (yard.js); at any other door, in the village or under its walls, it is
// that place: the market with the men who are really for sale, the forge with the smith's real stock on the wall,
// the tavern with the houses' shields hung in order of their renown, and so on. Each is drawn on the yard's canvas
// and its 590 by 190 grid, under the yard's sky and weather, and shows the state of the game as well as the place.

let placeLayer = null, placeMask = null, placeDepth = null, placeLake = null;
// What stands on the ground of a place (of the town, a landmark of the province, a room) says so as it is painted, and
// nothing else is written down of it for whoever walks there. The foot a thing is painted with (E.stands, E.at, or its
// place in a list painted in order of depth, E.byDepth) is where nobody may walk:
// the ground under it, as wide as what of it comes down to that foot, and a little way back from it (deep: further,
// for a thing that goes back along the ground as a cart does, or that stands against the wall; open: true, for what is
// walked through, a cat or a tuft of grass). Whoever stands still in the place is the same, and ground that is shut
// though nothing stands up from it, water or a bed of herbs, is said with E.shut. So what the painter is told of a
// thing is what the walker is told, and a thing with a foot can be neither walked through nor stood in. Each is kept
// as the box nobody's feet may be in, [x0, y0, x1, y1], from one picture to the next (drawPlace), with how far up the
// picture the thing stands after it (a fifth: none, for ground that is only shut).
const placeSolid = {};
// The ground of a place of the province or of a room, by the key of its picture (its walk: put here by lands.js and rooms.js).
const placeWalks = {};
const placeLit = {};      // each place's lamps, hearths and shafts of daylight, as it last said they were (drawPlace)
const RAR_COL = ['#8a8a8a', '#c2b79d', '#7fb85a', '#5aa0e0', '#b77be8', '#e8b545', '#f0705e'];
const PLACE_TIPS = {
  market: 'The slave market. The men on the block are for sale this week. The pen holds any man the dealer is keeping for you, and a man on a gold platform is the prize lot, sold by auction.',
  smith: 'The forge. The pieces hanging on the board are what the smith has for sale, each as the list shows it, with a tag in the colour of its grade. The smith heats his piece at the fire, hammers it out on the anvil and quenches it in the tub; a forge that can do fittings keeps a journeyman at the grindstone. Your armourer works at the bench, and a piece you have commissioned waits under a cloth.',
  arena: 'The arena, seen from the street. While it is shut the gates are barred, the flags furled and the bookmakers gone. It grows with your fame: first a log fence round the pits, then arches of timber, then stone, and finally the Emperor\'s purple down its walls. On games weeks the town queues at its gates. The statue is the champion, the wreaths are your festival crowns, and the bookmakers keep their board by the wall.',
  contracts: 'The forum. Each tablet on the board is an offer of work, and a gold one asks for you by name. The carriers tie their mules at the rail on the corner, and the packs by the road belong to your men who are away.',
  patrons: 'The temple. The three fires burn as high as each patron\'s favour. Your own shrine stands to the right of the steps.',
  rivals: 'The tavern. The shields on the wall are the schools of the province, the most renowned first: click one to read about that house. A crown marks the house that holds the championship, and a laurel marks the winner of the last tournament. The bookmaker, under the talk of the town, takes bets on the bouts the houses fight against each other, and there are dice in the corner.',
  facilities: 'Your own house. The people in the court are the staff you have hired, and those waiting by the wall are looking for work. The granary and its garden stand at the corner.',
  chronicle: 'The record house. The shelves fill as your chronicle grows. The urns are your dead, the busts are your family line, and the wreaths are the festival crowns the house has won.',
};

// Snow on the top of whatever stands in a place. A place is painted afresh at every frame, by a painter of its own,
// and none of them knows anything of snow; so the picture itself is looked at. It is looked at twice, a moment apart,
// a dot of it to each of the picture's own dots, down as far as the ground: whatever is the same both times is
// standing still (not a flag, nor smoke, nor anybody walking). Of that, whatever has the open sky directly over it
// is a top, and takes snow; and so do the upper courses of a tiled roof or an awning, wherever they are. It is found
// once for a place on a given day, and kept (placeCaps), and until it is found nothing is laid.
let placeCaps = null;
function placeSnowCaps(layer, key, T) {
  let P = placeCaps; if (!P || P.key !== key) P = placeCaps = { key, was: null, at: 0, sheet: null };
  if (P.sheet) return P.sheet;
  if (P.was && T - P.at < 1.2 && T >= P.at) return null;
  const W = 590, H = 119, look = Object.assign(document.createElement('canvas'), { width: W, height: H }), lc = look.getContext('2d', { willReadFrequently: true });
  lc.imageSmoothingEnabled = false; lc.drawImage(layer, 0, 0, layer.width, Math.round(layer.height * H / 190), 0, 0, W, H);
  const B = lc.getImageData(0, 0, W, H).data;
  if (!P.was || T < P.at) { P.was = B; P.at = T; return null; }
  const A = P.was, same = i => A[i + 3] > 250 && B[i + 3] > 250 && A[i] === B[i] && A[i + 1] === B[i + 1] && A[i + 2] === B[i + 2], open = i => A[i + 3] < 40 && B[i + 3] < 40;
  const tile = i => { const r = A[i], g = A[i + 1], b = A[i + 2]; return r > 140 && r < 236 && r > g * 1.6 && g > b * 1.12; };
  const sheet = Object.assign(document.createElement('canvas'), { width: W, height: H }), sc = sheet.getContext('2d'), img = sc.createImageData(W, H), D = img.data;
  const put = (i, r, g, b, a) => { D[i] = r; D[i + 1] = g; D[i + 2] = b; D[i + 3] = a; };
  for (let y = 1; y < H - 1; y++) for (let x = 3; x < W - 3; x++) {
    const i = (y * W + x) * 4; if (!same(i)) continue;
    if (open(i - W * 4)) { put(i, 252, 253, 255, 245); if (same(i + W * 4) && wildHash(x, y, 1670) < 0.6) put(i + W * 4, 228, 235, 244, 215); }
    else if (tile(i) && same(i - 12) && tile(i - 12) && same(i + 12) && tile(i + 12) && y >= 3 && !(same(i - W * 12) && tile(i - W * 12)) && wildHash(x, y, 1671) < 0.86) { if (!D[i + 3]) put(i, 244, 247, 251, 235); }
  }
  sc.putImageData(img, 0, 0); P.was = null;
  return (P.sheet = sheet);
}
// Where the ground of a place lies, for the rain (sceneRain, yard.js). Where it strikes is painted with the wet of
// the ground (part 2), under whoever stands there; the streaks of the same rain last, over everything (part 1).
const PLACE_RAIN = part => ({ gy: 130, bottom: 189, part });
function drawPlace(cv, T, tab) {
  const S = cv.width / 590, main = cv.getContext('2d'), scene = PLACE_SCENES[tab];
  if (!placeLayer || placeLayer.width !== cv.width) {
    placeLayer = document.createElement('canvas'); placeMask = document.createElement('canvas');
    placeLayer.width = placeMask.width = cv.width; placeLayer.height = placeMask.height = cv.height;
  }
  yardHits = [];                                // nothing here is clickable as the yard's fighters and buildings are
  sceneBodies = [];                             // (everybody drawn in it, for what is written over it to be cut round: signsBegin, in yard.js)
  let ctx = main;
  // painted without being written down: the ground itself, what lies flat on it (a rug, a blanket), and the school that has
  // come to the place. None of it is in anybody's way. (quiet: how deep in such painting the painter is.)
  let quiet = 0;
  const bare = f => { quiet++; try { return f(); } finally { quiet--; } };
  // What stands on the ground of a place is painted before whoever walks about in it: left at that, a man who has gone
  // round behind a spear stuck in the ground would be painted over the spear. So a place says how far down the picture a
  // thing stands as it paints it (E.stands(y): whatever is painted from here on has its foot at y, until E.stands() says
  // that is the end of it), every dot of the thing is written down with that foot (depth), and whoever is painted
  // after it with his feet further up the picture is not painted on those dots: he is behind it (behind). Whatever is
  // painted in one go with him (what he holds, the stripe on his tunic) goes by where he stands. A thing painted out of
  // its turn, a goat inside a fence that is already there, is painted the same way and written down too (E.at). People painted from a
  // list in order of depth (E.byDepth) are never taken for further up the picture than the place the list gives them: so
  // a man who stands on a thing, a tower or a wheel, is given the foot of the thing for his place, and is not hidden by it.
  // Whoever is painted is written down in the same way, with the place where he stands, as he is painted (behind, with
  // body): so of two people the nearer is over the further whichever of them is painted first, and the master of the
  // house, who is painted after everybody, is behind whoever stands nearer than he does.
  // (placeDepth is kept from one picture to the next only so as not to be made afresh; deep: the lowest foot written
  // down in this picture, and dx0 to dy1 the box of the dots that have one.)
  const depth = placeDepth || (placeDepth = new Uint8Array(590 * 190)); depth.fill(0);
  let footNow = 0, deep = 0, dx0 = 590, dy0 = 190, dx1 = 0, dy1 = 0, clipOn = false, clipY = 0, clipKey = 0, clipTo = null, bodyNow = 0;
  const stood = (x, y, w, h) => {
    const x0 = Math.max(0, x), x1 = Math.min(590, Math.round(x + w)), y0 = Math.max(0, y), y1 = Math.min(190, Math.round(y + h)); if (x1 <= x0 || y1 <= y0) return;
    const v = footNow > 0 ? footNow : 0;
    for (let yy = y0; yy < y1; yy++) { const r = yy * 590; if (clipOn) { for (let xx = x0; xx < x1; xx++) if (depth[r + xx] <= clipY) depth[r + xx] = v; } else depth.fill(v, r + x0, r + x1); }      // (what is itself behind something is written down only where it shows)
    if (x0 < dx0) dx0 = x0; if (x1 > dx1) dx1 = x1; if (y0 < dy0) dy0 = y0; if (y1 > dy1) dy1 = y1; if (footNow > deep) deep = footNow; };
  const wrote = (x0, y0, x1, y1) => { if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > 590) x1 = 590; if (y1 > 190) y1 = 190; if (x1 <= x0 || y1 <= y0) return;      // (so much of somebody has been painted: it is his)
    for (let yy = y0; yy < y1; yy++) depth.fill(bodyNow, yy * 590 + x0, yy * 590 + x1);
    if (x0 < dx0) dx0 = x0; if (x1 > dx1) dx1 = x1; if (y0 < dy0) dy0 = y0; if (y1 > dy1) dy1 = y1; if (bodyNow > deep) deep = bodyNow; };
  const clipFill = function (x, y, w, h) {      // (the layer's fillRect while somebody is painted who may be behind something: only what of each block shows; and what shows of a body, in a solid colour, is written down)
    const X0 = Math.max(dx0, Math.floor(x)), X1 = Math.min(dx1, Math.ceil(x + w)), Y0 = Math.max(dy0, Math.floor(y)), Y1 = Math.min(dy1, Math.ceil(y + h));
    const st = bodyNow > 0 && w > 0 && h > 0 && this.globalAlpha > 0.9 ? this.fillStyle : null, body = typeof st === 'string' && (st[0] === '#' || st[3] === '(');      // (the colour is asked for once: a canvas is slow to say what it was told)
    let hid = false;
    for (let yy = Y0; yy < Y1 && !hid; yy++) for (let xx = X0, r = yy * 590; xx < X1; xx++) if (depth[r + xx] > clipY) { hid = true; break; }
    if (!hid || !(w > 0) || !(h > 0)) { clipTo.call(this, x, y, w, h); if (body) wrote(Math.floor(x), Math.floor(y), Math.ceil(x + w), Math.ceil(y + h)); return; }
    if (Y0 > y) { clipTo.call(this, x, y, w, Y0 - y); if (body) wrote(Math.floor(x), Math.floor(y), Math.ceil(x + w), Y0); }
    for (let yy = Y0; yy < Y1; yy++) { const top = Math.max(y, yy), hh = Math.min(y + h, yy + 1) - top, r = yy * 590, xa = Math.floor(x), xb = Math.ceil(x + w); let run = -1;
      for (let xx = xa; xx <= xb; xx++) { const open = xx < xb && !(xx >= dx0 && xx < dx1 && depth[r + xx] > clipY);
        if (open) { if (run < 0) run = xx; } else if (run >= 0) { const l = Math.max(x, run); clipTo.call(this, l, top, Math.min(x + w, xx) - l, hh); if (body) wrote(run, yy, xx, yy + 1); run = -1; } } }
    if (Y1 < y + h) { clipTo.call(this, x, Y1, w, y + h - Y1); if (body) wrote(Math.floor(x), Y1, Math.ceil(x + w), Math.ceil(y + h)); }
  };
  const bodyAt = y => Math.max(1, Math.min(255, Math.floor(y)));
  // Water. A place says where it has just painted some (E.water), and that is written down a dot to a dot (lake: how
  // freely it moves there; lakeWas: what stood at the dot then). Whatever is painted over it afterwards in a solid colour
  // is not water (dry), nor is a dot where somebody or something has come to stand since: so a rock in the sea, a jetty
  // over the river and a man in front of either need say nothing. What is left when the picture is done is handed to the
  // graphics card, which has it slide in its bed (shadeWater, in shade.js). And still water mirrors what stands over it:
  // so the card is handed the feet as well (depth), and a sheet that says of each dot whether it is water yet (pool: 0
  // where there was never any, 1 and upward where something has been painted over it or has come to stand in it, and
  // at a dot of water what shadeMirror asks for: 128, with 64 more where it moves freely, and how many rows down it
  // lies from its far shore, where it has one that is seen in it). A thing painted over the water with no foot said, a
  // hut on stilts or a stone on two posts, stands in the water where the lowest of it is: each dot of it is told how
  // many rows under itself that is (and one more), so that the hut is seen in the water under the feet of its stilts
  // and not under its floor. And what is painted higher up the picture than the water after the water was laid, the
  // wall of that hut or the top of a tower, is nearer than the far shore and no part of it (127): the sky and the hills
  // were there before.
  const lake = placeLake || (placeLake = [new Uint8Array(590 * 190), new Uint8Array(590 * 190), new Uint8Array(590 * 190)]), lakeWas = lake[1], pool = lake[2]; lake[0].fill(0); pool.fill(0);
  let lx0 = 590, ly0 = 190, lx1 = 0, ly1 = 0;      // (the box of the dots that are water)
  const dry = (x, y, w, h) => { const x0 = Math.max(lx0, x), x1 = Math.min(lx1, Math.round(x + w)), y1 = Math.min(ly1, Math.round(y + h)); if (x1 > x0) for (let yy = Math.max(0, y); yy < y1; yy++) { if (yy >= ly0) lake[0].fill(0, yy * 590 + x0, yy * 590 + x1); else pool.fill(127, yy * 590 + x0, yy * 590 + x1); } };
  const behind = (y, f, body) => {              // (body: it is somebody that is painted, and he is written down)
    if (clipOn) { clipY = Math.max(y, clipKey); if (!body) return f(); const was = bodyNow; bodyNow = bodyAt(clipY); try { return f(); } finally { bodyNow = was; } }      // (one of several painted in one go: from here on by where this one stands, if that is nearer than their place in the list)
    if (!deep && !body) return f();             // nothing in this picture that anybody could be behind
    const own = Object.prototype.hasOwnProperty.call(layerCtx, 'fillRect'); clipTo = layerCtx.fillRect; layerCtx.fillRect = clipFill; clipOn = true; clipY = clipKey = y; bodyNow = body ? bodyAt(y) : 0;
    try { return f(); } finally { clipOn = false; bodyNow = 0; if (own) layerCtx.fillRect = clipTo; else delete layerCtx.fillRect; }
  };
  // (thing: the one that is being painted, with its foot and how much of the picture's width has come down to it so
  // far; solid: the boxes of those that are done: placeSolid, above.)
  const solid = []; let thing = null;
  const low = placeWalks[tab] ? placeWalks[tab].foot : GUEST_FOOT, before = y => y + 2 >= low - 1 ? low + 1 : y + 2;      // (how far toward you its box comes: what stands at the very front of the ground leaves no line before it to be sent to)
  const thingEnd = () => { const t = thing; thing = null; if (t && !t.open && t.x1 > t.x0) solid.push([t.x0, t.y - t.deep, t.x1, before(t.y), t.top]); };      // (and how far up the picture it stands: whoever is behind it is hidden as high as that)
  const thingBegin = (y, o) => { thingEnd(); if (y > 0) thing = { y, deep: (o && o.deep) || 3, open: !!(o && o.open), list: !!(o && o.list), x0: 590, x1: 0, top: y }; };
  const at = (y, f, o) => behind(y, () => { const was = footNow, t = thing; footNow = y > 0 ? Math.min(255, Math.round(y)) : 0; thing = null; thingBegin(footNow, o); try { return f(); } finally { thingEnd(); thing = t; footNow = was; } });      // a thing that stands at y, painted now: behind whatever is nearer, and written down
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h);
    if (lx1 > lx0 && typeof c === 'string' && (c[0] === '#' || c[3] === '(') && ctx.globalAlpha > 0.9) dry(Math.round(x), Math.round(y), w, h);      // (painted over water: it is water no longer)
    if ((footNow || thing) && typeof c === 'string' && (c[0] === '#' || c[3] === '(') && ctx.globalAlpha > 0.9) { if (footNow) stood(Math.round(x), Math.round(y), w, h);      // (a solid colour, '#...' or 'rgb(...)': a shadow or a light laid over the ground is not a thing standing on it)
      if (thing && !quiet && footNow >= 0) { if (Math.round(y) < thing.top) thing.top = Math.round(y);
        if (Math.round(y) + h >= thing.y - 3 && Math.round(y) <= thing.y + 3) { if (Math.round(x) < thing.x0) thing.x0 = Math.round(x); if (Math.round(x) + w > thing.x1) thing.x1 = Math.round(x) + w; } } }      // (and it comes down to the foot of the thing: the thing is as wide as this on the ground)
  };
  const sky = yardSky(T), wx = yardWeather(T), late = [], lamps = [], fires = [], shafts = [], glows = [], eaves = [];
  sceneCold = !scene.indoor && sceneSeason() === 3;      // (winter, and out of doors: whoever is in the picture breathes a cloud: see sceneBreath, in yard.js)
  const snowK = scene.indoor ? 0 : Math.min(1, (wx.white || 0) * 1.5);      // snow lying out of doors: on the ground (see paving, below), on the hills, and on the top of whatever stands there (placeSnowCaps)
  if (typeof shadeMood === 'function') shadeMood(sky.night, wx.over, wx.rain, wx.white, sceneSeason(), scene.indoor);      // (the hour and the weather of the picture, for the graphics card: shade.js)
  sceneFoot = scene.indoor ? 0 : footOf(wx, snowK);      // (what a foot raises there as he walks: dust under a roof whatever the day, and out of doors water or snow when that is what lies)
  if (wx.over > 0) {
    const grey = mixHex('#8d98a3', '#1a2030', sky.night);
    sky.bands = sky.bands.map(c => mixHex(c, grey, wx.over * 0.8));
    sky.tint = mixHex(sky.tint, mixHex('#aab2c0', '#59669c', sky.night), wx.over * 0.75);
  }
  ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false;
  if (scene.indoor) R(0, 0, 590, 190, '#1c1410');
  else {                                        // the sky, with the sun or the moon on its way across
    sky.cloud = mixHex(sky.cloud, mixHex('#7f8894', '#2a3248', sky.night), wx.over * 0.7);
    sceneSkyDraw(ctx, T, sky, wx, 122); sceneBirds(ctx, T, sky, wx, 122, tab.length);
  }
  // everything under the sky goes on its own layer, so the light of the hour stains the place and not the sky
  ctx = placeLayer.getContext('2d');
  if (Object.prototype.hasOwnProperty.call(ctx, 'fillRect')) delete ctx.fillRect;      // (the watch kept on it while a place is drawn, below: never left on, whatever went wrong last time)
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false;

  // Everybody drawn in the place is written down as he is drawn (where his feet are, which way he faces, what he is):
  // the wet of the ground is not laid over whoever stands on it (sceneWet).
  // Whoever is standing about on the ground of the place (not walking by, not at work, not a statue up on its plinth)
  // turns to the master of the house when he comes near.
  const host = typeof vil !== 'undefined' && vil.inside === tab && !vil.leaving && sceneGuests[tab] && sceneGuests[tab].x !== undefined ? sceneGuests[tab] : null;
  // The light on whoever is in the place, as on the people of the yard (yardPerson, and sprLight in combat.js). Out
  // of doors by day it is the sun, an edge of it down the side it is on, and it is laid on him as he is drawn. After
  // dark out of doors, and at any hour under a roof, it is the lamps and the hearth, and outside the moon as well:
  // that is laid on when the picture is done and the dark of the hour is over it (below, with the lamps), since a
  // place does not say where its lamps are until it has drawn its people, and the dark would take the colour out of
  // it. But much in a place is painted over the people in it: a table before a clerk, a man before another. So while
  // that light is wanted, whatever is painted is watched (the layer's fillRect, for as long as the place is being
  // drawn): each of them keeps the part of himself that something solid has since been painted over (lit: m), and no
  // light is laid there.
  const litOver = Math.min(1, wx.over || 0), litLow = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0, canLight = typeof sprLight === 'function';
  const sunL = canLight && !scene.indoor && sky.sun ? (() => { const a = (0.22 + 0.4 * litLow) * (1 - litOver * 0.85) * sky.up, c = [1, 3, 5].map(i => parseInt(mixHex(sky.sunCol, '#ffffff', 0.45).slice(i, i + 2), 16)).join(','), top = 0.24 * (1 - litLow) * (1 - litOver * 0.7) * sky.up; return sceneSun > 0 ? { la: a, lc: c, ra: 0, rc: c, ta: top, tc: c } : { la: 0, lc: c, ra: a, rc: c, ta: top, tc: c }; })() : null;
  const la = scene.indoor ? Math.max(0.55, sky.night) : Math.min(1, Math.max(0, (sky.night - 0.2) * 2));      // how far the lamps are alight: when it grows dark, and always under a roof
  const inShaft = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  // Under a roof there is no sun to throw a shadow: a man's shadow there is thrown by whatever lights him most, away
  // from it. Long from the hearth or the forge, which is down on the floor; short from a lamp overhead, and longer
  // the further to one side of it he stands; and from the daylight at a door or a window while he stands in it.
  // With nothing near to light him he has only what is dark under his feet. (A place says where its lights are as
  // it is drawn, after its people: so they are known from the last time it was drawn, placeLit.)
  const castOf = (x, y) => {
    const L = placeLit[tab], none = { dir: 1, ext: 0, a: 0 }; if (!L) return none;
    let best = 0, dir = 1, low = 0;
    const day = (1 - sky.night) * (1 - litOver * 0.6);
    for (const pts of L.shafts) if (inShaft(pts, x, y - 1) || inShaft(pts, x, y - 20)) { const a = day > 0.15 ? 0.45 * day : 0.24 * sky.night * (1 - litOver); if (a > best) { best = a; dir = (pts[0][0] + pts[1][0]) / 2 > (pts[2][0] + pts[3][0]) / 2 ? -1 : 1; low = 0.7; } }
    for (const [lx, ly] of L.lamps) { const a = Math.min(0.6, 0.8 * la * clamp(1 - Math.hypot(lx - x, (ly - y) * 0.6) / 115, 0, 1)); if (a > best) { best = a; dir = lx < x ? 1 : -1; low = clamp(Math.abs(lx - x) / 70, 0, 1) * 0.5; } }
    for (const [fx, fy, fr] of L.fires) { const a = Math.min(0.6, 0.8 * clamp(1 - Math.hypot(fx - x, (fy - y) * 1.1) / (60 + fr * 1.2), 0, 1)); if (a > best) { best = a; dir = fx < x ? 1 : -1; low = 1; } }
    return best < 0.04 ? none : { dir, ext: Math.round(11 + (3 + 20 * low) * Math.min(1, best / 0.35)), a: +(0.07 + 0.12 * best).toFixed(3) };
  };
  const lit = [], LW = 28, LH = 50, watch = canLight && (scene.indoor || sky.night > 0.2);
  const hid = p => { if (deep > p.z) for (let yy = Math.max(0, dy0 - p.by); yy < LH && p.by + yy < dy1; yy++) for (let xx = Math.max(0, dx0 - p.bx); xx < LW && p.bx + xx < dx1; xx++) if (depth[(p.by + yy) * 590 + p.bx + xx] > p.z) p.m[yy * LW + xx] = 1; };      // (nor any on what of him is behind a thing that stands nearer: see behind, above)
  const seen = (x, y, d, o) => { if (watch) { const p = { x, y, z: clipOn ? Math.max(y, clipY) : y, d, o, bx: x - 14, by: y - 48, m: new Uint8Array(LW * LH) }; hid(p); lit.push(p); } };
  const layerCtx = ctx, fill0 = layerCtx.fillRect;
  if (watch) layerCtx.fillRect = function (x, y, w, h) {
    fill0.call(this, x, y, w, h);
    let solid = -1;
    for (let i = 0; i < lit.length; i++) {
      const p = lit[i], x0 = Math.max(0, Math.floor(x) - p.bx), x1 = Math.min(LW, Math.ceil(x + w) - p.bx), y0 = Math.max(0, Math.floor(y) - p.by), y1 = Math.min(LH, Math.ceil(y + h) - p.by);
      if (x1 <= x0 || y1 <= y0) continue;
      if (solid < 0) solid = this.globalAlpha > 0.9 && typeof this.fillStyle === 'string' && this.fillStyle[0] === '#' ? 1 : 0;      // (a shadow or a wash laid over him hides nothing)
      if (!solid) return;
      for (let yy = y0; yy < y1; yy++) p.m.fill(1, yy * LW + x0, yy * LW + x1);
    }
  };
  // In rain and in snow whoever is out in a street of the town has his hood up, as on the map of it: all but the
  // master, who is not drawn here, a man of stone, and whoever says he has none (hood: false: a man up for sale).
  // So have the people at a landmark out in the country; in the wilds and on the road nobody is dressed for it.
  const hoodsUp = !scene.indoor && (!scene.wild || String(tab).indexOf('land_') === 0) && ((wx.rain || 0) > 0.25 || (wx.snow || 0) > 0.25);
  const folk = [], person = (x, y, d, o) => {
    if (hoodsUp && o.hood === undefined && o.tunic && o.skin !== o.tunic) o = Object.assign({}, o, { hood: shade(o.tunic, 0.62) });
    if (host && y >= 140 && !o.moving && o.swing === undefined && o.sweep === undefined && o.hand === undefined && Math.abs(host.x - x) < 46 && Math.abs(host.x - x) > 3 && Math.abs(host.y - y) < 30) { d = host.x > x ? 1 : -1; if (o.face) { o = Object.assign({}, o); delete o.face; } }
    if (sunL) o = Object.assign({ light: sunL }, o);
    if (scene.indoor) o = Object.assign({}, o, { cast: castOf(x, y) });
    if ((!thing || thing.list) && !quiet && !o.moving) solid.push([x - 4, y - 3, x + 4, before(y), y - 38]);      // (he stands still, and is not part of a thing that answers for the ground he is on, nor of the school: nobody walks through him)
    folk.push([x, y, d, o]); behind(y, () => yardPerson(ctx, x, y, d, o), true); seen(x, y, d, o); };
  const SE = sceneSeason();
  // The wet on the ground of a place out of doors, from y down: the ground dark with it, its sheen, and the puddles
  // (sceneWetGround, yard.js). It is painted with the ground, as soon as that is down and before anything stands on
  // it, so that the puddles lie behind the people, the trees and the rest: paving does it, and a place that paints
  // its own ground (lands.js) asks for it (E.wet). A place that did neither has it last, over everything.
  let wetDone = false;
  const wetGround = y => { wetDone = true; if (scene.indoor) return; if (wx.wet > 0) R(0, y, 590, 190 - y, `rgba(60,45,30,${(0.16 * wx.wet).toFixed(3)})`); sceneWetGround(ctx, T, sky, wx, 128, true); sceneRain(ctx, 590, 190, T, wx.rain, 110, PLACE_RAIN(2)); };
  // Somebody walking by along y: where a table, a fountain or a cart stands in his way he bears round the front of it.
  const inWay = typeof guestRects === 'function' ? guestRects(tab) : [];
  // Those who walk through a place go round the front of whatever stands in their way (walkY), so they are painted when
  // the place has painted everything that stands in it (walkers: below, after scene.draw), the furthest of them first,
  // and not where the place happened to ask for them: or a fountain they are walking in front of would be over them.
  const walkers = [];
  const walkY = (x, y) => { let out = y; for (const r of inWay) { if (y < r[1] || y >= r[3]) continue; const dx = x < r[0] - 6 ? r[0] - 6 - x : x > r[2] + 6 ? x - r[2] - 6 : 0; if (dx < 26) { const k = 1 - dx / 26, e = k * k * (3 - 2 * k); out = Math.max(out, Math.round(y + (Math.min(186, r[3] + 1) - y) * e)); } } return out; };
  const E = {
    T, R, sky, wx, night: sky.night, games: isGamesDay(), snow: snowK, season: SE, key: tab,
    P0: (x, y, d, o) => { if (sunL) o = Object.assign({ light: sunL }, o); if (scene.indoor) o = Object.assign({}, o, { cast: castOf(Math.round(x), Math.round(y)) }); behind(Math.round(y), () => yardPerson(ctx, Math.round(x), Math.round(y), d, o), true); seen(Math.round(x), Math.round(y), d, o); },      // one who is not among the people of the place: the master himself
    ctx: () => ctx,
    bare,
    // what is painted from here on stands with its foot at y, and whoever is further up the picture is behind it; E.stands() ends it (see depth, above)
    // (the ground at that foot is nobody's to walk on: o is { deep, open }, see placeSolid)
    stands: (y, o) => { footNow = y > 0 ? Math.min(255, Math.round(y)) : 0; thingBegin(footNow, o); },
    // what is painted from here on is what shows through such a thing (the ground between the spokes of a wheel): whoever is behind the thing shows there too
    through: () => { footNow = -1; },
    // ground that nobody walks on though nothing stands up from it: water, a bed of herbs, the top of a platform
    shut: (x0, y0, x1, y1) => { solid.push([x0, y0, x1, y1]); },
    // the water that has just been painted there, w wide and h high from x, y: it is written down (lake, above), and the graphics card has what is left of it slide in its bed. o is { round: true } for a pond as wide and as high as that, { k: n } for water that moves less (1 is the sea, or a stream), { far: true } for water that goes back to the end of the ground, so that the shore beyond it and what is over that are seen in it (a pond mirrors only what stands in it or behind it)
    water: (x, y, w, h, o) => { const k = Math.max(1, Math.min(255, Math.round(((o && o.k) || 1) * 255))), x0 = Math.max(0, Math.round(x)), x1 = Math.min(590, Math.round(x + w)), y0 = Math.max(0, Math.round(y)), y1 = Math.min(190, Math.round(y + h));
      for (let yy = y0; yy < y1; yy++) { let xa = x0, xb = x1; if (o && o.round) { const t = (yy + 0.5 - (y + h / 2)) / (h / 2), half = t * t < 1 ? Math.sqrt(1 - t * t) * w / 2 : 0; xa = Math.max(x0, Math.round(x + w / 2 - half)); xb = Math.min(x1, Math.round(x + w / 2 + half)); }
        if (xb > xa) { lake[0].fill(k, yy * 590 + xa, yy * 590 + xb); pool.fill(o && o.far ? 2 : 1, yy * 590 + xa, yy * 590 + xb); lakeWas.set(depth.subarray(yy * 590 + xa, yy * 590 + xb), yy * 590 + xa); } }
      if (x1 > x0 && y1 > y0) { if (x0 < lx0) lx0 = x0; if (x1 > lx1) lx1 = x1; if (y0 < ly0) ly0 = y0; if (y1 > ly1) ly1 = y1; } },
    // a fire that is painted by hand and not with E.flame: the air over it swims (shadeHeat, in shade.js). x is its middle and y its foot, and the hot air stands w wide and h high over that; k is how hot, 1 a great fire
    heat: (x, y, w, h, k) => { if (typeof shadeHeat === 'function') shadeHeat(ctx, x, y, w, h, k); },
    // whoever and whatever is in the list, each as [how far down the picture it stands, what paints it]: the furthest first, and none of it over a thing that stands nearer
    at,
    // (each of them stands where the list says: what of it comes down to that foot is the ground nobody walks on, as with a thing painted by E.stands; and whoever of them is a man standing still is in the way by himself)
    // (a third, { deep: n } or { open: true }, says of one of them what E.stands would be told)
    byDepth: list => { footNow = 0; list.sort((a, b) => a[0] - b[0]).forEach(p => { thingBegin(Math.round(p[0]), Object.assign({}, p[2], { list: true })); try { behind(p[0], p[1]); } finally { thingEnd(); } }); },
    // a person on the street, feet at x, y; d is 1 facing right, -1 left
    P: (x, y, d, o) => person(Math.round(x), Math.round(y), d, Object.assign({ tunic: '#8a4a3a' }, o)),
    // someone walking the length of the picture and coming round again
    walker: (i, y, speed, o) => { const ph = (((i * 137 + T * speed) % 660) + 660) % 660, dark = yardSky(T - (speed > 0 ? ph : 660 - ph) / (Math.abs(speed) || 1)).night > 0.6; if (dark && i > 0) return; const x = ph - 35, lap = Math.floor((i * 137 + T * speed) / 660), k = Math.abs(i * 5 + lap * 3) % 8, carry = (o && o.item) || dark ? {} : k === 1 ? { item: 'basket' } : k === 3 ? { item: 'jar' } : k === 5 ? { item: 'sack' } : {}; walkers.push([Math.round(x), walkY(x, y), speed > 0 ? 1 : -1, Object.assign({ tunic: '#8a4a3a', moving: true, walk: T * 9 + i }, o, carry)]); },      // some of them are carrying something home, and not the same thing each time they come by. After dark all but one have gone in, as on the map of the town, and he carries nothing: it is the hour at which each came into the street that says so, and whoever was on his way when night fell goes on to the end of it
    sign: (x, y, text, gold) => { if (!(typeof cineOn === 'function' && cineOn())) late.push(() => sceneSign(ctx, x, y, text, gold)); },      // (shown in a run of pictures, intro.js, a place has nothing written over it)
    lamp: (x, y, foot) => lamps.push([x, y, foot === undefined ? y : foot]),      // (foot: how far down the picture the thing that carries it stands, if that is lower than the flame: a lamp on a post)
    glow: (x, y, r) => glows.push([x, y, r]),            // a lit window or doorway out of doors: the dark of the hour is laid over the whole place, and takes the light out of it; this is its glow, put back over the dark
    fire: (x, y, r) => fires.push([x, y, r]),            // a hearth: it lights the room about it, and flickers
    shaft: pts => shafts.push(pts),                      // daylight (or the moon) coming in: the four corners of where it falls, from the opening round to the floor
    flame: (x, y, h, col) => sceneFlame(ctx, T, x, y, h, col, scene.indoor ? null : wx),      // (out of doors the wind and the rain are on it)
    column: (x, y, h) => { R(x, y, 7, h, '#e8e2d2'); R(x + 5, y, 2, h, '#c9c2ae'); R(x + 2, y, 1, h, '#f8f4ea'); R(x + 3, y + 2, 1, h - 4, '#d6cfbc'); R(x - 2, y - 3, 11, 3, '#d8d2c0'); R(x - 3, y - 4, 13, 1, '#f0ebde'); R(x - 2, y, 11, 1, 'rgba(0,0,0,.14)'); R(x - 2, y + h, 11, 3, '#c9c2ae'); R(x - 3, y + h + 2, 13, 1, '#b5ad98'); },
    tiles: (x, y, w, h) => { R(x, y, w, h, '#b5522e'); for (let i = 0; i < w; i += 6) { R(x + i, y, 1, h, '#963f22'); R(x + i + 1, y, 1, h, '#c66444'); if (i + 3 < w) R(x + i + 2, y + h, 3, 1, '#c9684a'); } R(x, y, w, 1, '#d87650'); if (h > 4) R(x, y + (h >> 1), w, 1, 'rgba(60,20,8,.18)'); R(x, y + h + 1, w, 1, 'rgba(0,0,0,.22)');
      if (SE === 3) for (let i = 0; i < w; i += 7) R(x + i + (i * 3) % 4, y + (i % 2), 4, 1, 'rgba(250,252,255,.5)'); },      // frost along the tiles in winter
    // the ground: stones laid in courses that widen toward you, their joints faint, worn pale down the middle where feet go
    paving: (y, c, d) => bare(() => {
      R(0, y, 590, 190 - y, c);
      for (let yy = y + 3, hr = 4, r = 0; yy < 190; yy += hr, hr += 2, r++) { R(0, yy, 590, 1, 'rgba(40,24,8,.10)'); R(0, yy + 1, 590, 1, 'rgba(255,244,214,.05)'); const pitch = 26 + r * 7; for (let x = ((r % 2) * pitch) / 2 + (r * 13) % 9; x < 590; x += pitch) R(x, yy + 1, 1, hr - 1, 'rgba(40,24,8,.08)'); }
      for (let i = 0; i < 110; i++) R((i * 97) % 588, y + 3 + (i * 53) % (186 - y), 3 + (i % 3) * 2, 1, d);
      for (let i = 0; i < 9; i++) { const ox = 30 + (i * 149) % 520, oy = y + 10 + (i * 37) % Math.max(6, 170 - y), rx = 30 + (i % 4) * 12; for (let dy = -3; dy <= 3; dy++) { const w = Math.round(rx * Math.sqrt(1 - (dy * dy) / 12)); R(ox - w, oy + dy, w * 2, 1, i % 3 ? 'rgba(255,244,205,.06)' : 'rgba(60,40,14,.06)'); } }
      R(0, y, 590, 2, 'rgba(40,24,8,.3)'); R(0, y + 2, 590, 3, 'rgba(40,24,8,.10)');
      for (let i = 0; i < 40; i++) { const wx2 = (i * 131 + 17) % 586, tall = i % 5 === 0; R(wx2, y - (tall ? 3 : 1), 1, tall ? 4 : 2, '#5f7f3f'); R(wx2 + 1, y - 1, 1, 2, '#7a9a4b'); if (tall) R(wx2, y - 4, 1, 1, i % 2 ? '#e8a0a0' : '#f2e6a0'); }      // PASS 34: weeds where the wall meets the ground
      if (SE >= 2) for (let i = 0; i < 40; i++) { const wx2 = (i * 131 + 17) % 586, tall = i % 5 === 0, wc = SE === 2 ? '#8a7a3a' : '#7a745a'; R(wx2, y - (tall ? 3 : 1), 1, tall ? 4 : 2, wc); R(wx2 + 1, y - 1, 1, 2, shade(wc, 1.2)); if (tall) R(wx2, y - 4, 1, 1, shade(wc, 0.8)); }      // gone brown in autumn, and to stubble in winter
      sceneLitter(ctx, T, y, SE);
      for (let i = 0; i < 14; i++) { const wx2 = (i * 211 + 60) % 580, wy = y + 12 + (i * 37) % Math.max(6, 170 - y); R(wx2, wy, 1, 2, '#6f8a4a'); R(wx2 + 1, wy + 1, 1, 1, '#84a05a'); }                                                                              // and coming up between the stones
      yardSnow(ctx, R, y, 190 - y, snowK);      // and snow over it, when snow is lying: drifted at the foot of the wall, trodden along the way people go
      wetGround(y);                             // and the wet, when it has rained
    }),
    wet: y => wetGround(y),
    // an eave the rain runs off, from x for w along it at the height y: water falls from it to the ground while it rains
    eave: (x, w, y) => { eaves.push([x, w, y]); },
    // (and again on ground that was laid later, over what was wet already: a road or a strand painted in front of the
    // rest. Only from y down, and between x0 and x1 where the rest is water: so that nothing behind it is wetted twice.)
    wetOn: (y, x0, x1) => { if (scene.indoor) return; const first = !wetDone; wetDone = true; const xa = x0 === undefined ? 0 : x0, xb = x1 === undefined ? 590 : x1;
      ctx.save(); ctx.beginPath(); ctx.rect(xa, y, xb - xa, 190 - y); ctx.clip(); if (wx.wet > 0) R(xa, y, xb - xa, 190 - y, `rgba(60,45,30,${(0.16 * wx.wet).toFixed(3)})`); sceneWetGround(ctx, T, sky, wx, 128, true); ctx.restore();
      if (first) sceneRain(ctx, 590, 190, T, wx.rain, 110, PLACE_RAIN(2)); },
    // PASS 25. the floor of a room: stone flags, boards or tiles, laid so that they widen toward you
    floor: (y, c, d, kind) => bare(() => {
      R(0, y, 590, 190 - y, c);
      for (let yy = y + 2, hr = 5, r = 0; yy < 190; yy += hr, hr += 3, r++) {
        R(0, yy, 590, 1, d); R(0, yy + 1, 590, 1, 'rgba(255,240,210,.05)');
        const pitch = kind === 'boards' ? 70 + r * 22 : kind === 'tiles' ? 24 + r * 9 : 34 + r * 12;
        for (let x = ((r * 37) % pitch) - pitch; x < 590; x += pitch) { if (x > 0) R(x, yy + 1, 1, hr - 1, d); const v = wildHash(Math.round(x), r, 1602); if (v > 0.7) R(Math.max(0, x + 1), yy + 1, pitch - 1, hr - 1, 'rgba(255,240,210,.05)'); else if (v < 0.25) R(Math.max(0, x + 1), yy + 1, pitch - 1, hr - 1, 'rgba(0,0,0,.07)'); if (kind === 'tiles' && (Math.round(x / pitch) + r) % 2) R(Math.max(0, x + 1), yy + 1, pitch - 1, hr - 1, 'rgba(0,0,0,.06)'); }
      }
      R(0, y, 590, 2, shade(d, 0.7)); R(0, y + 2, 590, 4, 'rgba(0,0,0,.12)');
    }),
    // the shade a building throws on the ground before it: deeper and longer when the sun is low
    shade: (x, y, w) => {
      const len = 3 + Math.round(sky.shadow.len * 0.9), dx = x <= 0 && w >= 590 ? 0 : sceneSun * Math.round(len * (0.5 + sceneLow * 1.4)), c2 = ctx;
      c2.fillStyle = `rgba(40,24,8,${((0.13 + sky.shadow.len * 0.008) * (sky.sun ? 1 : 0.5) * (1 - wx.over * 0.5)).toFixed(3)})`;
      c2.beginPath(); c2.moveTo(x, y); c2.lineTo(x + w, y); c2.lineTo(x + w + dx, y + len); c2.lineTo(x + dx, y + len); c2.closePath(); c2.fill();      // slanting away from the sun; a wall right across the picture throws a straight band
    },
    pips: (l, n) => '●'.repeat(Math.max(0, Math.min(n, l))) + '○'.repeat(Math.max(0, n - l)),
    // courses of brick or dressed stone across a wall
    brick: (x, y, w, h, c) => { for (let r = 0; r * 6 < h; r++) { for (let q = (r % 2) * 9 + 4 - 18, k = 0; q < w; q += 18, k++) { const v = wildHash(x + q, y + r, 1600); if (v > 0.72) R(Math.max(x, x + q + 1), y + r * 6, Math.min(17, x + w - Math.max(x, x + q + 1)), 5, 'rgba(255,244,214,.07)'); else if (v < 0.24) R(Math.max(x, x + q + 1), y + r * 6, Math.min(17, x + w - Math.max(x, x + q + 1)), 5, 'rgba(40,24,8,.07)'); } R(x, y + r * 6, w, 1, 'rgba(255,248,224,.08)'); R(x, y + r * 6 + 5, w, 1, c); for (let q = (r % 2) * 9 + 4; q < w; q += 18) R(x + q, y + r * 6, 1, 5, c); } },      // each stone a shade of its own, lit along its top
    wreath: (x, y, c) => { R(x - 3, y - 4, 6, 1, c); R(x - 4, y - 3, 1, 5, c); R(x + 3, y - 3, 1, 5, c); R(x - 3, y + 2, 6, 1, c); R(x - 1, y + 3, 2, 2, '#a02d22'); },
    barrel: (x, y) => { R(x - 6, y - 1, 14, 2, 'rgba(0,0,0,.2)'); R(x - 5, y - 12, 10, 12, '#7a5a34'); R(x - 4, y - 11, 1, 10, '#94703f'); R(x - 5, y - 12, 10, 1, '#94703f'); R(x - 5, y - 9, 10, 1, '#3a2a1c'); R(x - 5, y - 4, 10, 1, '#3a2a1c'); R(x + 3, y - 12, 2, 12, '#5e4426'); },
    crate: (x, y, w, h) => { R(x - 1, y - 1, w + 4, 2, 'rgba(0,0,0,.2)'); R(x, y - h, w, h, '#8a6a3a'); R(x + w - 1, y - h, 1, h, '#6e5230'); R(x, y - h, 1, h, '#9c7c48'); R(x, y - h, w, 1, '#a8834a'); R(x, y - 1, w, 1, '#5e4426'); R(x + Math.floor(w / 2), y - h, 1, h, '#5e4426'); },
    sack: (x, y, c) => { R(x - 5, y - 1, 11, 2, 'rgba(0,0,0,.2)'); R(x - 4, y - 7, 8, 7, c || '#c9b48a'); R(x - 3, y - 6, 1, 5, 'rgba(255,255,255,.18)'); R(x - 3, y - 9, 6, 2, c || '#c9b48a'); R(x - 1, y - 10, 2, 1, '#8a6a3a'); R(x - 4, y - 1, 8, 1, '#a8956a'); },
    // a cypress. In a wind it bends from the foot, its top furthest over and never still, and the taller the tree the
    // further it goes; with snow lying on it it stands as it is (its cap of snow is found once, where it stood).
    cypress: (x0, y, h) => { const g = snowK > 0.03 ? 0 : wx.gust || 0, bend = g > 0.02 ? g * h * 0.15 * (0.5 + 0.34 * Math.sin(T * 2.3 + x0 * 0.21) + 0.16 * Math.sin(T * 5.3 + x0)) : 0;
      R(x0 - 4, y - 1, 11, 2, 'rgba(0,0,0,.18)'); R(x0, y - 3, 2, 3, '#3a2a1c'); for (let q = 0; q < h; q++) { const w = Math.round(Math.sin(q / h * Math.PI) * 4) + 1, x = x0 + Math.round(bend * (q / h) * (q / h)); R(x + 1 - w, y - 3 - q, w * 2, 1, q % 3 ? '#35543a' : '#416446'); if (w > 1) { R(x + 1 - w, y - 3 - q, 1, 1, '#527a56'); R(x + w, y - 3 - q, 1, 1, '#294430'); } if (q % 4 === 1 && w > 2) R(x, y - 3 - q, 1, 1, '#294430'); } },
    // a mule, feet at x, y; d is 1 facing right
    mule: (x, y, d, c) => at(y, () => { const b = c || '#8a6a4a', k = shade(b, 0.7); R(x - 8, y - 13, 16, 7, b); R(x - 8, y - 13, 16, 1, shade(b, 1.2)); R(x - 7, y - 6, 2, 6, k); R(x - 3, y - 6, 2, 6, k); R(x + 3, y - 6, 2, 6, k); R(x + 6, y - 6, 2, 6, k);
      R(x + d * 7 - (d < 0 ? 3 : 0), y - 18, 4, 7, b); R(x + d * 9 - (d < 0 ? 5 : 0), y - 20, 6, 4, b); R(x + d * 9 - (d < 0 ? 0 : 0), y - 23, 1, 3, k); R(x + d * 12 - (d < 0 ? 0 : 0), y - 23, 1, 3, k); R(x - d * 9, y - 12, 1, 5 + (Math.sin(T * 3 + x) > 0.6 ? 1 : 0), k); R(x + d * 13 - (d < 0 ? 1 : 0), y - 18, 2, 2, '#e8dcc0'); }),
    amphora: (x, y, c) => { R(x - 3, y, 8, 1, 'rgba(0,0,0,.2)'); R(x - 2, y - 9, 5, 8, c || '#b8703c'); R(x - 1, y - 8, 1, 6, 'rgba(255,255,255,.2)'); R(x - 1, y - 12, 3, 3, c || '#b8703c'); R(x - 3, y - 11, 1, 3, '#8a5028'); R(x + 3, y - 11, 1, 3, '#8a5028'); R(x - 1, y - 1, 3, 2, '#8a5028'); },
  };
  if (!scene.indoor) {                          // the country beyond the town: two ranges of hills, cypresses, a roof or two
    sceneHills(ctx, 100, sky, 28, /^(land|room)_/.test(String(tab)) ? 2 + [...tab].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 251, 7) : 2 + tab.length, T);      // (a landmark has a skyline of its own, and so has a room that is out of doors: no two of them are looked at with the same hills behind)
    if (snowK > 0.03) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(240,245,251,' + (0.5 * snowK).toFixed(3) + ')'; ctx.fillRect(0, 0, 590, 124); ctx.globalCompositeOperation = 'source-over'; }      // snow on the hills: laid on what has been painted here so far, which is the hills and nothing else
    if (!scene.wild) {                          // (a place out in the country, lands.js, has no town behind it: it paints its own distance)
      sceneTown(ctx, 122, tab.length, T);
      for (const [cx, ch] of [[18, 34], [44, 26], [556, 30], [578, 38], [300, 22]]) E.cypress(cx, 122, ch);
    }
  }
  scene.draw(E); footNow = 0; thingEnd();
  walkers.sort((a, b) => a[1] - b[1]);
  for (const [wx0, wy0, wd, wo] of walkers) person(wx0, wy0, wd, wo);      // (behind whoever stands nearer than he passes)
  placeSolid[tab] = solid;            // (before the master of the house is asked where he is: he comes in round what stands there)
  if (snowK > 0.03) { const caps = placeSnowCaps(placeLayer, [tab, cv.width, G.day, typeof tier === 'function' ? tier() : 0].join(), T); if (caps) { ctx.globalAlpha = snowK; ctx.drawImage(caps, 0, 0, 590, caps.height); ctx.globalAlpha = 1; } }
  // and the master of the house, if he has come in. He is drawn where he stands in the depth of the picture: over
  // whoever is further off, behind whoever is nearer; and so are the cat, and the dog, the children and the pigeons
  // that go along the foot of it (each is written down as it is painted: see behind, above).
  // PASS 17: a cat, sat where it can see everything; its eyes show in the dark.
  const cat = () => {
    if (scene.wild) return;      // (no cat at a place out in the country)
    const cx = tab.length % 2 ? 22 + (tab.length * 7) % 30 : 540 + (tab.length * 5) % 30, cy = 150, d = cx < 295 ? 1 : -1, c = ['#3a322c', '#c98a4a', '#e8e2d2', '#8a8478'][tab.length % 4], tail = Math.sin(T * 1.3) > 0.3 ? 1 : 0, F = (px, py, w, hh, col) => R(d > 0 ? cx + px : cx - px - w, cy + py, w, hh, col);
    R(cx - 4, cy, 9, 1, 'rgba(0,0,0,.2)'); F(-3, -6, 6, 6, c); F(0, -10, 4, 5, c); F(0, -11, 1, 1, c); F(3, -11, 1, 1, c); F(-4 - tail, -2, 2, 1, c); F(-5 - tail, -3 - tail, 1, 2, c); F(-3, -6, 1, 6, shade(c, 0.8));
    if (sky.night > 0.4) { F(1, -8, 1, 1, '#c8f060'); F(3, -8, 1, 1, '#c8f060'); } else if (Math.sin(T * 0.7) > 0.96) F(1, -8, 3, 1, shade(c, 0.6));
  };
  const guest = placeGuest(E, tab), town = !scene.indoor && !scene.wild;      // (town: the cat, the dog, the children and the pigeons of a street; none of them out in the country)
  if (!scene.indoor) behind(150, cat, true);
  if (guest) { guest.marks(); behind(guest.y, () => guest.draw(), true); }
  if (town && wx.rain < 0.4) {      // a dog with business of its own goes through, now and then: by day, and one that set out by day gets where it was going
    const cyc = ((T + tab.length * 17) % 61) / 14;
    if (cyc < 1 && yardSky(T - cyc * 14).night < 0.6) { const d = tab.length % 2 ? 1 : -1, dx = Math.round(d > 0 ? -20 + cyc * 640 : 610 - cyc * 640), dy = 184, st = Math.sin(T * 14) > 0 ? 1 : 0, c = ['#8a6a4a', '#c9b48a', '#3a322c'][tab.length % 3], F = (px, py, w, hh, col) => R(d > 0 ? dx + px : dx - px - w, dy + py, w, hh, col);
      behind(dy, () => { R(dx - 6, dy, 13, 2, 'rgba(0,0,0,.2)'); F(-5, -7, 10, 4, c); F(4, -10, 4, 4, c); F(7, -8, 2, 2, c); F(5, -11, 1, 2, shade(c, 0.7)); F(8, -8, 1, 1, '#1c1310'); F(-6, -9 - (Math.sin(T * 9) > 0 ? 1 : 0), 1, 3, c); F(-4 + st, -3, 1, 3, shade(c, 0.75)); F(-1 - st, -3, 1, 3, shade(c, 0.75)); F(2 + st, -3, 1, 3, shade(c, 0.75)); F(4 - st, -3, 1, 3, shade(c, 0.75)); }, true); }
  }
  if (town && wx.rain < 0.3) {     // PASS 16: two children, one after the other, right across the picture: none sets out in the dusk, and those who have run on
    const cyc = ((T + tab.length * 29) % 47) / 9;
    if (cyc < 1 && yardSky(T - cyc * 9).night < 0.45) { const d = tab.length % 2 ? -1 : 1, cx = d > 0 ? -20 + cyc * 640 : 610 - cyc * 640; behind(178, () => sceneChild(ctx, cx, 178, d, T * 14, '#b85a48'), true); behind(181, () => sceneChild(ctx, cx - d * (16 + Math.sin(T * 2) * 5), 181, d, T * 14 + 2, '#5a8a9a'), true); }
  }
  if (town && sky.night < 0.5 && wx.rain < 0.3) {      // pigeons, wherever people are
    const up = ((T + tab.length * 17) % 61) / 14, fl = up > 0.05 && up < 0.5 ? (up - 0.05) / 0.45 : 0, roost = clamp((sky.night - 0.36) / 0.14, 0, 1), rk = roost * roost * (3 - 2 * roost);      // PASS 35: they go up together when the dog comes through, wheel, and settle again. In the dusk they go up to the roofs to roost, and come down from them in the morning
    for (let i = 0; i < 6; i++) { const px = 60 + ((i * 163 + tab.length * 37) % 470), py = 176 + (i % 2) * 6, peck = Math.sin(T * 5 + i * 1.7) > 0.5 ? 1 : 0; if (fl > 0 || rk > 0) { const a = Math.sin(fl * Math.PI) * (1 - rk), fx = px + Math.sin(fl * 6 + i) * 40 * a + (i % 2 ? 1 : -1) * rk * (50 + i * 8), fy = py - a * (70 + i * 6) - rk * (py + 6), wg = Math.sin(T * 20 + i) > 0 ? 1 : 0; R(fx, fy - 1, 3, 2, i % 2 ? '#8f97a0' : '#c9d1d9'); R(fx - 2, fy - 1 - wg, 2, 1, '#6f7780'); R(fx + 3, fy - 1 - wg, 2, 1, '#6f7780'); } else behind(py, () => { R(px, py - 2, 3, 2, i % 2 ? '#8f97a0' : '#c9d1d9'); R(px + 2, py - 3 + peck, 1, 1, '#6f7780'); R(px, py, 1, 1, '#c98a4a'); R(px - 1, py, 5, 1, 'rgba(0,0,0,.14)'); }, true); }
  }

  if (watch) delete layerCtx.fillRect;      // (nothing more is painted over anybody)

  // the light of the hour: full out of doors, a little of it under a roof
  const tint = scene.indoor ? mixHex('#ffffff', sky.tint, 0.35) : sky.tint;
  if (tint !== '#ffffff') {
    const m = placeMask.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.fillStyle = tint; m.fillRect(0, 0, cv.width, cv.height);
    // A place that asks for it (lit: true) is not darkened flat after dark: the dark is a sheet with a warm hole let into
    // it at each of its lamps and at whatever glows there, so that the wall by a lamp, the ground under it and whoever
    // stands near keep their own colours. Each lamp has one hole about its flame, one down the wall under it, and one
    // lying flat on the ground at the foot of what carries it.
    if (scene.lit && !scene.indoor && la > 0) { m.setTransform(S, 0, 0, S, 0, 0);
      const hole = (x, y, r, a, flat) => { const g = m.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(255,224,168,${a.toFixed(3)})`); g.addColorStop(0.5, `rgba(255,208,144,${(a * 0.6).toFixed(3)})`); g.addColorStop(1, 'rgba(255,196,124,0)'); m.save(); m.translate(x, y); m.scale(1, flat); m.fillStyle = g; m.fillRect(-r, -r, r * 2, r * 2); m.restore(); };
      for (const [lx, ly, lf] of lamps) { const fl = 1 + Math.sin(T * 7 + lx) * 0.04; hole(lx, ly - 3, 24 * fl, 0.9 * la, 1); hole(lx, ly + 12, 20, 0.5 * la, 1.3); hole(lx, Math.max(lf, ly) + 7, 44 * fl, 0.85 * la, 0.42); }
      for (const [gx, gy, gr] of glows) hole(gx, gy, gr * 1.4, 0.7 * la, 1);
      m.setTransform(1, 0, 0, 1, 0, 0); }
    m.globalCompositeOperation = 'destination-in'; m.drawImage(placeLayer, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(placeMask, 0, 0); ctx.globalCompositeOperation = 'source-over';
  }
  ctx = main;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(placeLayer, 0, 0);
  ctx.setTransform(S, 0, 0, S, 0, 0);
  // lamps and torches: lit when it grows dark, and always under a roof
  // (The flame is set down after the dark of the hour, so that it is not dimmed by it; so whoever stands nearer than
  // the lamp, and across its flame, is cut out of it, as he is out of what is written over the picture: signsBegin.)
  if (la > 0) for (const [lx, ly, lf] of lamps) {
    const near = (sceneBodies || []).filter(([bx, by]) => by > lf && by - 40 < ly && Math.abs(bx - lx) < 11);
    if (near.length) { ctx = signsBegin(main); ctx.globalAlpha = la; E.flame(lx, ly, 5); ctx.globalAlpha = 1; ctx = signsEnd(main, ctx, near); }
    else { ctx.globalAlpha = la; E.flame(lx, ly, 5); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter';
    ctx.globalCompositeOperation = 'source-over'; sceneGlow(ctx, lx, ly - 4, 30, '255,170,80', (scene.lit ? 0.22 : 0.4) * la); if (!scene.indoor) sceneMoths(ctx, T, lx, ly - 6, la);
    if (scene.indoor) for (let q = 0; q < 4; q++) { const an = T * (0.25 + q * 0.07) + lx + q * 1.7, mx = lx + Math.cos(an) * (8 + q * 5), my = ly - 6 + Math.sin(an * 1.3) * (6 + q * 3); ctx.fillStyle = `rgba(255,236,190,${(0.25 + 0.2 * Math.sin(T * 1.1 + q + lx)).toFixed(3)})`; ctx.fillRect(Math.round(mx), Math.round(my), 1, 1); }      // dust turning in the lamplight
  }
  if (la > 0 && !scene.indoor) for (const [gx, gy, gr] of glows) sceneGlow(ctx, gx, gy, gr, '255,196,110', (scene.lit ? 0.3 : 0.5) * la);      // (less of it where the dark has been let through already: above)
  if (scene.indoor) {
    const fy = scene.floor || 142, day = (1 - sky.night) * (1 - wx.over * 0.6);
    const cg = ctx.createLinearGradient(0, 0, 0, 74); cg.addColorStop(0, 'rgba(10,6,4,.4)'); cg.addColorStop(1, 'rgba(10,6,4,0)'); ctx.fillStyle = cg; ctx.fillRect(0, 0, 590, 74);      // the roof timbers lost in the dark
    for (const side of [0, 1]) { const eg = ctx.createLinearGradient(side ? 590 : 0, 0, side ? 520 : 70, 0); eg.addColorStop(0, 'rgba(10,6,4,.3)'); eg.addColorStop(1, 'rgba(10,6,4,0)'); ctx.fillStyle = eg; ctx.fillRect(side ? 520 : 0, 0, 70, 190); }
    for (const [lx] of lamps) scenePool(ctx, lx, fy + 14, 46, '255,170,80', 0.15 * la);
    for (const [fx, fy2, fr] of fires) { const k = 0.82 + 0.18 * Math.sin(T * 9 + fx) * Math.sin(T * 5.3 + 1); sceneGlow(ctx, fx, fy2, fr, '255,140,60', 0.3 * k); scenePool(ctx, fx, fy + 16, fr * 1.3, '255,150,70', 0.2 * k); }
    for (const pts of shafts) {
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = day > 0.15 ? `rgba(255,240,200,${(0.13 * day).toFixed(3)})` : `rgba(150,170,255,${(0.06 * sky.night * (1 - wx.over)).toFixed(3)})`;
      ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(pts[3][0], pts[3][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[2][0] + 6, pts[2][1]); ctx.lineTo(pts[3][0] + 14, pts[3][1] - 10); ctx.closePath(); ctx.fill();      // brighter where it lands
      ctx.globalCompositeOperation = 'source-over';
      if (day > 0.15) for (let q = 0; q < 9; q++) { const u = (q * 0.37 + 0.1) % 1, v = (T * (0.02 + (q % 3) * 0.008) + q * 0.19) % 1, ax = pts[0][0] + (pts[1][0] - pts[0][0]) * u, ay = pts[0][1] + (pts[1][1] - pts[0][1]) * u, bx = pts[3][0] + (pts[2][0] - pts[3][0]) * u, by = pts[3][1] + (pts[2][1] - pts[3][1]) * u; ctx.fillStyle = `rgba(255,248,220,${(0.5 * day * Math.sin(v * Math.PI)).toFixed(3)})`; ctx.fillRect(Math.round(ax + (bx - ax) * v + Math.sin(T + q) * 2), Math.round(ay + (by - ay) * v), 1, 1); }      // dust, seen only where the light is
    }
  }
  // And that light on the people: from each lamp and from the hearth, warm, on the side of him it is on and by how
  // near he is to it, the hearth's never quite steady; and out of doors a little from the moon, cold.
  // (It is laid on after the dark of the roof and the corners of a room, and after the daylight that comes in: it is light, and it is on them.)
  if (lit.length) {
    const FIRE = '255,168,84', MOON = '150,172,240', moonA = !scene.indoor && sky.moon ? 0.34 * sky.night * (1 - litOver) * sky.up : 0;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of lit) {
      let a1 = 0, c1 = FIRE, a2 = 0, c2 = FIRE, ta = 0, tc = FIRE;      // (on his left, on his right, from above)
      if (moonA > 0) { if (sceneSun > 0) { a1 = moonA; c1 = MOON; } else { a2 = moonA; c2 = MOON; } ta = moonA * 0.35; tc = MOON; }
      // (up: how much of the way up the picture between him and it counts as distance. A lamp hangs over the room, or
      // on a wall over the street, and lights whoever is under it, his head and shoulders most; a hearth is down on the floor.)
      const flame = (fx, fy, reach, k, up) => {
        const dx = fx - p.x, a = Math.min(0.6, 0.8 * k * clamp(1 - Math.hypot(dx, (fy - p.y) * up) / reach, 0, 1)); if (a < 0.04) return;
        if (dx < 0) { if (a > a1) { a1 = a; c1 = FIRE; } } else if (a > a2) { a2 = a; c2 = FIRE; }
        const top = a * (fy < p.y - 60 ? 0.8 : 0.5); if (top > ta) { ta = top; tc = FIRE; }
      };
      // Daylight coming in at a door or a window (a shaft: its four corners, the opening first and then where it
      // falls on the floor) is on whoever stands in it: on the side of him the opening is on, and on his head and
      // shoulders; by night it is the moon that comes in, and cold. He is in it if his feet or his chest are.
      for (const pts of shafts) {
        if (!inShaft(pts, p.x, p.y - 1) && !inShaft(pts, p.x, p.y - 20)) continue;
        const day = (1 - sky.night) * (1 - litOver * 0.6), a = day > 0.15 ? 0.45 * day : 0.24 * sky.night * (1 - litOver), col = day > 0.15 ? '255,240,200' : MOON; if (a < 0.04) continue;
        const from = (pts[0][0] + pts[1][0]) / 2 - (pts[2][0] + pts[3][0]) / 2;      // (which side of where it falls the opening is on)
        if (from > 8) { if (a > a2) { a2 = a; c2 = col; } } else if (from < -8) { if (a > a1) { a1 = a; c1 = col; } }
        if (a * 0.6 > ta) { ta = a * 0.6; tc = col; }
      }
      if (la > 0) for (const [lx, ly] of lamps) flame(lx, ly, 115, la, 0.6);
      for (const [fx, fy2, fr] of fires) flame(fx, fy2, 60 + fr * 1.2, 0.82 + 0.18 * Math.sin(T * 9 + fx) * Math.sin(T * 5.3 + 1), 1.1);
      if (a1 < 0.04 && a2 < 0.04 && ta < 0.04) continue;
      yardPerson(ctx, p.x, p.y, p.d, Object.assign({}, p.o, { lightOnly: true, light: { la: a1, lc: c1, ra: a2, rc: c2, ta, tc, mask: { x: p.bx, y: p.by, w: LW, h: LH, m: p.m } } }));
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  if (!scene.indoor) { if (!wetDone) wetGround(120); sceneWhite(ctx, 590, 122, 68, wx.white * 0.2); sceneRain(ctx, 590, 190, T, wx.rain, 110, PLACE_RAIN(1)); sceneSnow(ctx, 590, 190, T, wx.snow); sceneStorm(ctx, 590, 190, T, wx); sceneAir(ctx, T, sky, wx, 128, true); sceneWet(ctx, T, sky, wx, 128, lamps, eaves, true, folk); }
  if (town && tab !== 'arena' && E.games) sceneBunting(ctx, T, 40, 550, 44, wx);
  if (!scene.indoor) sceneGrade(ctx, sky, wx);
  { const bodies = sceneBodies || []; sceneBodies = null; if (late.length) { ctx = signsBegin(main); late.forEach(f => f()); ctx = signsEnd(main, ctx, bodies); } }      // (what is written over the place, behind whoever stands in it; a place with nothing written over it, as a landmark or a room, has no sheet to cut and lay)
  sceneVignette(ctx, 590, 190, scene.indoor ? 0.42 : 0.3);
  if (lx1 > lx0 && typeof shadeWater === 'function') { for (let yy = ly0; yy < ly1; yy++) {      // what is still water, a run of dots at a time, for the graphics card
    for (let xx = lx0, run = lx0, was = 0; xx <= lx1; xx++) { const i = yy * 590 + xx, k = xx < lx1 && depth[i] === lakeWas[i] ? lake[0][i] : 0; if (xx < lx1 && pool[i]) pool[i] = k ? 128 + (k > 200 ? 64 : 0) + (pool[i] > 1 ? 63 : 0) : pool[i]; if (k !== was) { if (was) shadeWater(ctx, run, yy, xx - run, 1, false, was / 255); run = xx; was = k; } } }
    for (let xx = lx0; xx < lx1; xx++) for (let yy = ly0, top = -1; yy < ly1; yy++) {      // water that has a far shore: how far down from it each dot lies, counted down the picture from where that water begins (and one more; nothing at 62 rows and over, where no more of it is seen)
      const i = yy * 590 + xx, v = pool[i];
      if (v !== 2 && !(v >= 128 && (v & 63))) { top = -1; continue; }
      if (top < 0) top = yy;
      pool[i] = v === 2 ? 1 : (v & 192) + (yy - top < 62 ? yy - top + 1 : 0); }
    const dryAt = i => pool[i] > 0 && pool[i] < 127 && !depth[i];      // (something with no foot said is painted over the water there)
    for (let yy = ly1 - 2; yy >= ly0; yy--) for (let xx = lx0; xx < lx1; xx++) {      // a row of such a thing at a time, from the bottom: it stands as low as the lowest of what is under any dot of the row
      if (!dryAt(yy * 590 + xx)) continue;
      let x2 = xx, v = 1; for (; x2 < lx1 && dryAt(yy * 590 + x2); x2++) { const b = (yy + 1) * 590 + x2; if (pool[b] >= v && dryAt(b) && ((x2 > 0 && dryAt(b - 1)) || (x2 < 589 && dryAt(b + 1)))) v = Math.min(126, pool[b] + 1); }      // (a leg of it, two dots wide at the least: a reed that has grown up against it is no leg)
      pool.fill(v, yy * 590 + xx, yy * 590 + x2); xx = x2; }
    shadeMirror(ctx, depth, pool, 590, 190); }      // (and what is seen in it)
  placeLit[tab] = { lamps, fires, shafts };      // (where its lights are, for the shadows of its people the next time it is drawn: castOf)
}

// A row of townsfolk in assorted tunics, for wherever a crowd is wanted.
const TOWN_TUNICS = ['#8a4a3a', '#4a6a8a', '#7a7a3a', '#6a4a7a', '#3f7a5a', '#a8763a', '#8a8a8a', '#b06a8a', '#5a8a9a'];
const TOWN_SKINS = ['#d9a57c', '#c9966c', '#8a5a3a', '#e3b48f'];
const townsman = i => ({ tunic: TOWN_TUNICS[i % 9], skin: TOWN_SKINS[i % 4], hair: i % 2 ? '#2a1c14' : '#6a4a2a' });

// The lanista, in the picture of whatever place he has gone into (vil.inside, see village.js). He comes in at the side
// the door is on, goes to whatever is being read in the list beside the picture, and points it out; with nothing of
// the place's chosen, he waits where a visitor would. Sent somewhere else (vil.leaving, see village.js) he goes back to the door at a good pace, and only then comes out on the map of the town. For each place: where he comes in, the line he walks, where he
// waits, and (point) what he should be pointing at just now: { x, y } of the thing, and frame: [w, h] to ring it.
// One piece of the smith's stock as the list beside the picture draws it (drawItemArt, in art.js), its corner at x, y:
// 32 dots square. It is drawn once, on a sheet of its own at the picture's scale, and set down from that at every frame.
// (Nothing, and false, where there is no page to make a sheet on.)
const forgeSheets = new Map();
function forgeArt(ctx, it, x, y) {
  if (typeof drawItemArt !== 'function' || typeof document === 'undefined' || !ctx.getTransform) return false;
  const k = Math.round(ctx.getTransform().a) || 1, key = [k, it.slot, it.r, it.cls || '', it.fit || '', it.mw ? 1 : 0, it.relic || '', it.id || 0].join(':');
  let sheet = forgeSheets.get(key);
  if (!sheet) {
    if (forgeSheets.size > 80) forgeSheets.clear();      // (stock long sold)
    sheet = document.createElement('canvas'); sheet.width = sheet.height = 32 * k;
    const c = sheet.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.imageSmoothingEnabled = false;
    drawItemArt(c, it.slot, it.r, it.cls, { fit: it.fit || '', mw: !!it.mw, relic: it.relic || '', seed: it.id || 0 });
    forgeSheets.set(key, sheet);
  }
  ctx.drawImage(sheet, x, y, 32, 32);
  return true;
}
const sceneGuests = {};
const GUEST = {
  smith: () => { const stock = G.smith.stock.slice(0, 12), i = stock.findIndex(it => it.id === ui.isel);
    return { door: 568, y: 160, wait: 524, point: i >= 0 ? { x: 308 + (i % 6) * 40, y: 57 + Math.floor(i / 6) * 38, frame: [36, 38] } : null }; },
  contracts: () => { const offers = (G.contracts || []).slice(0, 8), i = offers.findIndex(c => c.id === ui.csel);
    return { door: 20, y: 150, wait: 150, point: i >= 0 ? { x: 221 + (i % 4) * 34, y: 87 + Math.floor(i / 4) * 21 } : null }; },
  market: () => { const men = (G.market || []).slice(0, 6), i = men.findIndex(m => m.id === ui.msel);
    return { door: 570, y: 182, wait: 430, point: i >= 0 ? { x: 238 + i * (men.length > 4 ? 27 : 36), y: 104, frame: [24, 50] } : null }; },
  rivals: () => { const rows = G.houses.map(H => ({ id: H.id, p: H.prestige })).concat([{ p: G.fame, you: true }]).sort((a, b) => b.p - a.p), i = rows.findIndex(h => h.id !== undefined && h.id === ui.hsel);
    return { door: 14, y: 162, wait: 130, point: i >= 0 ? { x: 196 + i * 62, y: 47 } : null }; },
  patrons: () => ({ door: 20, y: 176, wait: 330, point: null }),
  arena: () => ({ door: 20, y: 176, wait: 250, point: null }),
  facilities: () => ({ door: 20, y: 176, wait: 300, point: null }),
  chronicle: () => ({ door: 20, y: 162, wait: 300, point: null }),
};
// How far up the picture he may walk: to the foot of the wall, where the ground of the place begins (guestTop), round
// whatever stands on it (guestRects, below).
// Every place is left by the foot of its picture, and not by the door he came in at: he walks straight down from where
// he stands, and on until the whole of him is off it (GUEST_OFF: where his feet are by then).
const GUEST_OFF = 234;
const guestTop = tab => ((PLACE_SCENES[tab] && PLACE_SCENES[tab].floor) || 124) + 2, GUEST_FOOT = 188;
// A click on the picture of the place he is in, where nothing in it was clicked: he walks to that spot (Gs.goal), and
// stays there until he is sent somewhere else in it, something is chosen in the list for him to point at, or he leaves.
// Called back while on his way to the door, he does not go. True if there was anybody there to send.
// What stands on the ground of a place where he might otherwise walk: each as the box of ground nobody's feet may be
// in, [x0, y0, x1, y1]. None of it is written down here: it is what the place said of itself the last time it was
// painted, a thing by the foot it was painted with (placeSolid, above), and the yard of the school likewise (yardSolid,
// yard.js: the well, the posts, the rack of arms, the brazier, the dog and the rest). So he is never stood with his
// feet in a thing, where he would be drawn over what he is behind: he keeps before it or clear of it, and goes round it.
const guestRects = tab => (tab === 'ludus' ? yardSolid : placeSolid[tab] || []).slice();
const guestIn = (rects, x, y) => x < 12 || x > 578 || rects.some(r => x > r[0] - 6 && x < r[2] + 6 && y >= r[1] && y < r[3]);
// The nearest spot to x, y that he can stand on.
function guestFree(tab, o, x, y) {
  const top = guestTop(tab, o), rects = guestRects(tab);
  x = clamp(x, 12, 578); y = clamp(y, top, GUEST_FOOT);
  if (!guestIn(rects, x, y)) return { x, y };
  let best = null, bd = 1e9;
  for (let yy = top; yy <= GUEST_FOOT; yy += 2) for (let xx = 12; xx <= 578; xx += 2) { if (guestIn(rects, xx, yy)) continue; const d = Math.hypot(xx - x, (yy - y) * 1.4); if (d < bd) { bd = d; best = { x: xx, y: yy }; } }
  return best || { x, y };
}
// The way over the ground of a place from one spot to another, as the points to walk through: straight if nothing is
// between, and otherwise round whatever is, by the shortest way over a grid laid on the ground (shut(x, y): nobody may
// stand there; g: where the grid lies, from x0 to x1 and from top to foot, a square every C dots). Only the corners are
// kept. What comes back says whether the spot can be come at (there): where it cannot, the way goes as near to it as it can.
// This is the one way-finder: the master's in a place of the town (guestRoute, below) and the column's at a place of
// the province and in a room (landRoute, lands.js).
function floorRoute(shut, g, x0, y0, x1, y1) {
  const end = { x: x1, y: y1 };
  const clear = (ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2); for (let i = 1; i < n; i++) if (shut(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true; };
  if (clear(x0, y0, x1, y1)) return Object.assign([end], { there: true });
  const C = g.C, w = Math.floor((g.x1 - g.x0) / C) + 1, h = Math.floor((g.foot - g.top) / C) + 1, at = (cx, cy) => ({ x: g.x0 + cx * C, y: g.top + cy * C });
  const cell = (x, y) => clamp(Math.round((y - g.top) / C), 0, h - 1) * w + clamp(Math.round((x - g.x0) / C), 0, w - 1), mid = c => at(c % w, Math.floor(c / w)), off = c => { const p = mid(c); return shut(p.x, p.y); };
  // The grid is coarser than a thing may be thin, so the way begins only at a square he can walk straight to the middle of
  // from where he stands, and ends only at one from the middle of which he can walk straight to where he is going:
  // neither his first step nor his last is through a thing that lies between two squares.
  const by = (x, y) => { const c = cell(x, y), cx = c % w, cy = (c - cx) / w, near = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = cx + dx, ny = cy + dy, n = ny * w + nx; if (nx < 0 || ny < 0 || nx >= w || ny >= h || off(n)) continue; const p = at(nx, ny); if (clear(x, y, p.x, p.y)) near.push(n); }
    return near; };
  const from = new Int32Array(w * h).fill(-1), q = by(x0, y0), last = new Set(by(x1, y1));
  if (!q.length) { let bd = 1e9, c0 = -1; for (let c = 0; c < w * h; c++) { if (off(c)) continue; const p = mid(c), d = Math.hypot(p.x - x0, (p.y - y0) * 1.4); if (d < bd) { bd = d; c0 = c; } } if (c0 < 0) return [end]; q.push(c0); }      // (shut in where he stands, by somebody who has come to stand by him: he steps out to the nearest open square, and goes on from there)
  for (const c of q) from[c] = c;
  let b = -1;
  for (let i = 0; i < q.length && b < 0; i++) { const c = q[i], cx = c % w, cy = (c - cx) / w;
    if (last.has(c)) { b = c; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = cx + dx, ny = cy + dy, n = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || from[n] >= 0 || off(n)) continue;
      if (dx && dy && (off(cy * w + nx) || off(ny * w + cx))) continue;      // (never across the corner of anything)
      { const p = at(cx, cy), np = at(nx, ny); if (!clear(p.x, p.y, np.x, np.y)) continue; }      // (nor is any step of it through a thing that lies between the two squares)
      from[n] = c; q.push(n); } }
  // Nowhere he can come at it from: he goes as near to it as he can get, and stops there.
  const there = b >= 0, pts = there ? [end] : []; if (!there) { let bd = 1e9; for (const c of q) { const p = mid(c), d = Math.hypot(p.x - x1, (p.y - y1) * 1.4); if (d < bd) { bd = d; b = c; } } }
  for (let c = b; ; c = from[c]) { pts.push(mid(c)); if (from[c] === c) break; }
  pts.reverse();
  const out = []; let px = x0, py = y0;                                 // only the corners are kept: from each point, the furthest one that can be seen
  for (let i = 0; i < pts.length;) { let j = i; for (let k = pts.length - 1; k > i; k--) if (clear(px, py, pts[k].x, pts[k].y)) { j = k; break; } out.push(pts[j]); px = pts[j].x; py = pts[j].y; i = j + 1; }
  return Object.assign(out, { there });
}
// The master's way about a place of the town, from where he is to the nearest spot he can stand on to where he was sent.
function guestRoute(tab, o, x0, y0, x1, y1) {
  const rects = guestRects(tab), end = guestFree(tab, o, x1, y1);
  if (Math.hypot(end.x - x0, end.y - y0) <= 1) return [];
  return floorRoute((x, y) => guestIn(rects, x, y), { x0: 2, x1: 590, top: guestTop(tab, o), foot: GUEST_FOOT, C: 4 }, x0, y0, end.x, end.y);
}
// How far a way is, from where he stands.
const routeLength = (Gs, way) => way.reduce((s, p, i) => s + Math.hypot(p.x - (i ? way[i - 1].x : Gs.x), p.y - (i ? way[i - 1].y : Gs.y)), 0);
// Where in the picture of a place a click at x, y would send him: the nearest spot to it that he can stand on.
function sceneSpot(tab, x, y) {
  if (tab === 'ludus') return guestFree(tab, YARD_GUEST, x, clamp(y, YARD.GY + 6, YARD.H - 6));
  const o = GUEST[tab] && GUEST[tab]();
  return o ? guestFree(tab, o, x, y) : null;
}
function sceneWalk(tab, x, y) {
  if (typeof vil === 'undefined' || vil.inside !== tab || typeof ui === 'undefined') return false;
  const goal = sceneSpot(tab, x, y); if (!goal) return false;
  const Gs = tab === 'ludus' ? yardGuest : sceneGuests[tab] || (sceneGuests[tab] = { token: 0 });
  if (vil.leaving && vil.leaving.key === tab) { vil.path = null; vil.then = null; vil.bound = null; }
  Gs.goal = goal;
  return true;
}
// His footfalls, while he is walking where he was sent in the picture.
function guestSteps(Gs, dt) { Gs.stepT = (Gs.stepT || 0) - dt; if (Gs.stepT <= 0) { Gs.stepT = 0.3; if (typeof SFX !== 'undefined') SFX.ui('step'); } }
function placeGuest(E, tab) {
  if (typeof vil === 'undefined' || vil.inside !== tab || !GUEST[tab] || typeof ui === 'undefined') return null;
  const { R, T } = E, o = GUEST[tab](), Gs = sceneGuests[tab] || (sceneGuests[tab] = { token: 0 }), pt = o.point;
  if (Gs.token !== vil.insideT) { const in0 = guestFree(tab, o, o.door, o.y); Gs.token = vil.insideT; Gs.x = in0.x; Gs.y = in0.y; Gs.d = o.door > 295 ? -1 : 1; Gs.t = T; Gs.walk = 0; Gs.goal = null; Gs.sel = null; Gs.rk = null; }      // just in: he starts at the door
  if (Gs.y === undefined) Gs.y = o.y;
  const sel = pt ? pt.x + ':' + pt.y : ''; if (Gs.sel !== sel) { if (Gs.sel !== null) Gs.goal = null; Gs.sel = sel; }      // something new chosen in the list: he leaves where he was sent and goes to it
  const dt = clamp(T - Gs.t, 0, 0.1); Gs.t = T;
  const lv = vil.leaving && vil.leaving.key === tab ? vil.leaving : null;      // sent elsewhere: he makes for the foot of the picture
  const goal = lv ? null : Gs.goal || null;                                    // sent to a spot in the picture: he goes there
  const side = pt ? (pt.x > 40 ? -1 : 1) : 0, tx = goal ? goal.x : pt ? pt.x + side * 13 : o.wait, ty = goal ? goal.y : o.y;
  // the way there, round whatever stands between (worked out afresh only when where he is going changes)
  const foot = !!lv, rk = foot ? 'foot' : Math.round(tx) + ':' + Math.round(ty); if (Gs.rk !== rk) { Gs.rk = rk; Gs.route = foot ? guestRoute(tab, o, Gs.x, Gs.y, Gs.x, GUEST_FOOT) : guestRoute(tab, o, Gs.x, Gs.y, tx, ty); if (foot) { const end = Gs.route[Gs.route.length - 1] || Gs; Gs.route.push({ x: end.x, y: GUEST_OFF }); } }
  const way = Gs.route || [], to = way[0] || { x: Gs.x, y: Gs.y }, gx = to.x - Gs.x, gy = to.y - Gs.y, gap = Math.hypot(gx, gy), moving = way.length > 0;
  if (lv) { vil.sceneT = performance.now(); if (!lv.pace) { lv.pace = 62 * LEAVE_PACE; lv.need = routeLength(Gs, way) / lv.pace; } if (!moving) lv.out = true; }      // half as fast again as he walks about the place, and the map waits for him
  if (moving) { const step = (lv ? lv.pace : 62) * dt; if (gap <= step) { Gs.x = to.x; Gs.y = to.y; way.shift(); } else { Gs.x += gx / gap * step; Gs.y += gy / gap * step; } if (Math.abs(gx) > 0.5) Gs.d = gx > 0 ? 1 : -1; Gs.walk += dt * 11 * (lv ? LEAVE_PACE : 1); if (goal) guestSteps(Gs, dt); }
  else if (!goal) Gs.d = pt && !lv ? -side : (o.door > 295 ? -1 : 1);
  const X = Math.round(Gs.x), Y = Math.round(Gs.y), d = Gs.d * (!moving && !lv && !(pt && !goal) && guestGlance(T) ? -1 : 1);      // with nothing to point at he looks about him now and then
  return { x: X, y: Y, marks() {
  if (goal && moving) E.at(0, () => { E.ctx().globalAlpha = 0.45 + 0.35 * Math.sin(T * 6); R(goal.x - 4, goal.y - 1, 9, 2, '#f5d584'); R(goal.x - 2, goal.y - 2, 5, 4, '#f5d584'); E.ctx().globalAlpha = 1; });      // where he has been sent, marked on the floor: under whoever and whatever stands there
  if (pt && pt.frame && !lv) { const [fw, fh] = pt.frame, c = '#f5d584'; E.ctx().globalAlpha = 0.55 + 0.35 * Math.sin(T * 5); R(pt.x - fw / 2, pt.y - fh / 2, fw, 1, c); R(pt.x - fw / 2, pt.y + fh / 2, fw, 1, c); R(pt.x - fw / 2, pt.y - fh / 2, 1, fh, c); R(pt.x + fw / 2 - 1, pt.y - fh / 2, 1, fh + 1, c); E.ctx().globalAlpha = 1; }      // the thing in question, ringed
  }, draw() {
  E.P0(X, Y, d, { tunic: '#f1ead8', hair: '#4a3320', moving, walk: Gs.walk, item: 'lanista' });
  R(d > 0 ? X : X - 1, Y - 27, 2, 16, '#7a2a8a');                                                   // the purple stripe, and the laurel
  R(X - 3, Y - 37, 6, 1, '#6f8f48'); R(d > 0 ? X + 2 : X - 3, Y - 36, 1, 1, '#6f8f48'); R(d > 0 ? X - 3 : X + 2, Y - 37, 1, 1, '#e8b545');
  if (!moving && pt && !lv && !goal) {                                                              // his arm up, and his stick to reach what his arm cannot: gold at the tip
    const sx = X + d * 3, sy = Y - 26, ax = pt.x - d * 8 - sx, ay = pt.y - sy, n = Math.hypot(ax, ay) || 1, reach = 11 + (Math.sin(T * 2.2) > 0.6 ? 1 : 0);
    for (let q = 0; q <= reach; q += 2) R(Math.round(sx + ax / n * q) - (d > 0 ? 0 : 1), Math.round(sy + ay / n * q), 2, 2, q > reach - 3 ? '#e3b48f' : '#d9a57c');
    const far = Math.max(reach + 2, Math.min(n - 16, reach + 30)); for (let q = reach + 1; q <= far; q++) R(Math.round(sx + ax / n * q), Math.round(sy + ay / n * q), 1, 1, q > far - 2 ? '#e8b545' : '#7a5a2a');
  }
  } };
}
const PLACE_SCENES = {
  // ---- the slave market: stalls, and the block with this week's men on it ----
  market: { draw(E) {
    const { R, T } = E;
    // the back of the square: not one wall but a row of houses, each its own height and plaster. A low one at the left
    // with a cypress behind it; a tall one with a balcony; the long front the block stands against; an arch through
    // to a lane; a house with green shutters and a temple's gable over its roof; and the dealer's own, of stone, behind the pen.
    const day = E.night < 0.5 ? (E.sky.sun ? 1 : 0.5) * (1 - (E.wx.over || 0) * 0.6) : 0, dark = E.night > 0.4;
    E.cypress(74, 62, 34); E.cypress(86, 62, 24);
    R(456, 30, 64, 24, '#9a927e'); for (let i = 0; i < 5; i++) { R(456 + i * 15, 30, 5, 24, '#e8e2d2'); R(459 + i * 15, 30, 2, 24, '#c9c2ae'); } R(452, 26, 72, 4, '#d8d2c0'); R(452, 26, 72, 1, '#f0ebde'); for (let q = 0; q < 8; q++) R(452 + q * 4, 25 - q, 72 - q * 8, 1, q % 3 ? '#e8e2d2' : '#f0ebde');
    const house = (x0, x1, top, col, wins, wy, shut) => { const w = x1 - x0;
      R(x0, top, w, 122 - top, col); R(x0, top, w, 2, shade(col, 1.12)); E.brick(x0, top + 4, w, 110 - top, shade(col, 0.95)); R(x0, 114, w, 6, shade(col, 0.89)); R(x1 - 1, top, 1, 120 - top, shade(col, 0.82)); E.tiles(x0, top - 8, w, 8);
      wins.forEach((x, i) => { const lit = dark && (x + i) % 3 === 0; R(x, wy, 8, 12, lit ? '#e8b060' : '#3a2a1c'); R(x, wy, 8, lit ? 3 : 1, lit ? '#ffd88a' : '#8a6a3a'); R(x - 1, wy + 12, 10, 1, shade(col, 0.8)); if (lit) { R(x + 3, wy, 1, 12, '#8a5a2a'); E.glow(x + 4, wy + 5, 12); } if (shut) { R(x - 3, wy, 3, 12, shut); R(x + 8, wy, 3, 12, shut); R(x - 3, wy + 4, 3, 1, shade(shut, 0.7)); R(x + 8, wy + 4, 3, 1, shade(shut, 0.7)); } }); };
    house(0, 98, 62, '#c9b48a', [14, 76], 76);
    house(186, 412, 62, '#c4ae84', [202, 232, 262, 322, 352, 382], 78);
    house(442, 530, 58, '#d2a888', [450, 476, 502], 64, '#4a7a5a');
    house(530, 590, 46, '#b3a07c', [554], 56);
    house(98, 186, 40, '#d6b684', [108, 168], 48);
    { R(134, 50, 14, 22, '#3a2416'); R(134, 50, 14, 1, '#8a6a3a'); R(140, 50, 1, 22, '#5a3c20'); R(120, 70, 44, 3, '#8a6a3a'); R(120, 70, 44, 1, '#a8834a'); for (let x = 121; x < 164; x += 5) R(x, 62, 1, 8, '#6b4f2c'); R(120, 61, 44, 1, '#6b4f2c'); R(124, 73, 2, 4, '#6b4f2c'); R(158, 73, 2, 4, '#6b4f2c');      // the balcony, and a pot of something green on it
      R(152, 64, 5, 6, '#b8703c'); R(151, 60, 7, 4, '#5f8a3f'); R(153, 58, 3, 2, '#7aa04b'); if (dark) { R(135, 51, 12, 20, '#e8b060'); R(140, 51, 1, 20, '#8a5a2a'); E.glow(141, 60, 14); } }
    for (const x of [200, 300]) { R(x, 94, 14, 26, '#3a2416'); R(x - 2, 91, 18, 3, '#8a6a3a'); R(x + 6, 94, 1, 26, '#5a3c20'); R(x + 10, 106, 1, 2, '#c9a21e'); }      // doors along the back of the square
    // the arch, and the lane beyond it: a strip of sunlit wall and paving, a doorway far down it
    { R(412, 62, 30, 60, '#bfa87c'); R(412, 62, 30, 2, '#e0cfa6'); E.tiles(412, 54, 30, 8); R(416, 84, 22, 36, '#6a5a44'); R(418, 80, 18, 4, '#6a5a44'); R(420, 78, 14, 2, '#6a5a44');
      R(420, 88, 14, 26, dark ? '#4a4a5a' : '#e4d4ac'); R(420, 88, 14, 2, dark ? '#3a3a4a' : '#f0e4c0'); R(420, 114, 14, 6, dark ? '#3a3640' : '#d4b884'); R(425, 100, 5, 14, '#5a4630'); R(420, 88, 3, 32, 'rgba(40,24,8,.3)');
      for (let q = 0; q < 5; q++) { R(414, 86 + q * 7, 2, 6, q % 2 ? '#d8c8a0' : '#a8946a'); R(438, 86 + q * 7, 2, 6, q % 2 ? '#a8946a' : '#d8c8a0'); } R(416, 78, 4, 3, '#d8c8a0'); R(434, 78, 4, 3, '#d8c8a0'); R(422, 75, 10, 3, '#d8c8a0'); R(425, 74, 4, 2, '#e8dcc0'); }
    if (day) { R(0, 64, 590, 8, `rgba(255,240,200,${(0.1 * day).toFixed(3)})`); R(0, 104, 590, 16, `rgba(40,24,8,${(0.07 * day).toFixed(3)})`); R(0, 112, 590, 8, `rgba(40,24,8,${(0.07 * day).toFixed(3)})`); }      // the sun on the top of the wall, and the foot of it in shade
    E.paving(120, '#cdae78', '#bf9f6a'); E.shade(0, 120, 590);
    // the ground: flags laid round the block, the ruts of the carts across the square, straw trodden out of the pen
    for (let x = 168; x < 424; x += 16) R(x, 146, 15, 7, (x / 16) % 2 ? 'rgba(255,244,214,.24)' : 'rgba(255,244,214,.12)'); for (let x = 160; x < 432; x += 18) R(x, 154, 17, 8, (x / 18) % 2 ? 'rgba(255,244,214,.1)' : 'rgba(255,244,214,.22)'); R(160, 162, 272, 1, 'rgba(40,24,8,.2)'); R(160, 153, 272, 1, 'rgba(40,24,8,.12)');
    for (let x = 0; x < 590; x += 6) { const y = 175 + Math.round(Math.sin(x * 0.018) * 2.5); R(x, y, 5, 2, 'rgba(40,24,8,.16)'); R(x, y + 8, 5, 2, 'rgba(40,24,8,.16)'); R(x, y + 2, 5, 1, 'rgba(255,244,214,.1)'); R(x, y + 10, 5, 1, 'rgba(255,244,214,.1)'); }
    for (let i = 0; i < 22; i++) R(500 + (i * 37) % 88, 133 + (i * 11) % 12, 3 + (i % 2), 1, i % 3 ? '#d8c070' : '#c0a858');
    for (let i = 0; i < 7; i++) R(150 + (i * 23) % 44, 136 + (i * 7) % 8, 2, 2, ['#c23b2e', '#6f9a3a', '#e3b04a'][i % 3]);      // and what has rolled off the fruit stall
    for (const x of [22, 266, 382]) { R(x, 70, 1, 8, '#6b573c'); R(x + 40, 70, 1, 8, '#6b573c'); R(x, 72, 41, 1, '#8a7a5a'); for (let q = 0; q < 5 && (E.wx.rain || 0) < 0.15 && (E.wx.snow || 0) < 0.15 && E.night < 0.6; q++) sceneCloth(E.ctx(), x + 4 + q * 8, 73, 5, 5 + (q % 2), ['#e8dcc0', '#b85a48', '#8fa8c8', '#e8dcc0', '#c9a21e'][q], sceneSwing(T, x + q * 8, E.wx.gust || 0, 0.8), 73); }      // washing, strung between the windows, and blown about when there is a wind; taken in for rain, for snow and for the night
    const stall = (x, c, goods) => {
      R(x, 86, 2, 46, '#6b4f2c'); R(x + 62, 86, 2, 46, '#6b4f2c');
      { const g = E.wx.gust || 0;      // the awning: in a wind its free edge lifts and bellies, a ripple running along the cloth
        for (let i = 0; i < 8; i++) { const lift = g > 0.02 ? Math.round(Math.sin(T * 7 - i * 0.9 + x * 0.1) * g * 1.5) : 0; R(x - 4 + i * 9, 80, 9, 9 + lift, i % 2 ? '#f1ead8' : c); R(x - 4 + i * 9, 89 + lift, 9, 2, shade(c, 0.7)); } }
      R(x - 2, 118, 68, 14, '#8a6a3a'); R(x - 2, 118, 68, 2, '#a8834a');
      goods(x);
      if (day) { R(x, 91, 62, 27, `rgba(40,24,8,${(0.22 * day).toFixed(3)})`); R(x - 2, 118, 68, 14, `rgba(40,24,8,${(0.12 * day).toFixed(3)})`); E.shade(x - 4, 132, 72); }      // the awning's shade on the goods under it, and the stall's on the ground
    };
    // the potter's: jars along the counter, small ware on a shelf behind, jugs hung from the pole, and his big jars stood on the ground at the end of it
    E.stands(132, { deep: 7 }); stall(22, '#b93a2e', x => { R(x + 2, 105, 60, 2, '#6b4f2c'); for (let i = 0; i < 7; i++) { const c = i % 3 ? '#b8703c' : '#d09a5a'; R(x + 4 + i * 8, 100, 5, 5, c); R(x + 5 + i * 8, 99, 3, 1, shade(c, 0.75)); R(x + 4 + i * 8, 100, 1, 4, 'rgba(255,255,255,.2)'); }
      for (let i = 0; i < 3; i++) { R(x + 12 + i * 20, 91, 1, 3, '#6b573c'); R(x + 10 + i * 20, 94, 5, 5, '#9a5a30'); R(x + 15 + i * 20, 95, 1, 3, '#7a4424'); }
      for (let i = 0; i < 5; i++) E.amphora(x + 8 + i * 12, 118, i % 2 ? '#b8703c' : '#c98a4a'); }); E.stands();
    E.at(140, () => { for (const [x, h, c] of [[4, 18, '#b8703c'], [16, 14, '#c98a4a']]) { R(x - 1, 139, 12, 2, 'rgba(0,0,0,.2)'); R(x, 140 - h, 10, h, c); R(x + 1, 138 - h, 8, 2, c); R(x + 2, 136 - h, 6, 2, shade(c, 0.8)); R(x + 1, 141 - h, 1, h - 3, 'rgba(255,255,255,.2)'); R(x + 8, 140 - h, 2, h, shade(c, 0.8)); } });
    // the draper's: lengths of cloth hung from a rail under the awning, stirring when there is a wind, and folded bolts on the counter
    E.stands(132, { deep: 7 }); stall(452, '#2f6db8', x => { const dye = ['#c23b2e', '#e3b04a', '#3f7a5a', '#7a2a8a', '#e8dcc0', '#2f6db8']; R(x + 2, 92, 60, 1, '#6b573c');
      for (let i = 0; i < 6; i++) sceneCloth(E.ctx(), x + 4 + i * 10, 93, 7, 12 + (i % 3) * 3, dye[i], sceneSwing(T, x + i * 10, E.wx.gust || 0, 0.2), 93);
      for (let i = 0; i < 6; i++) { R(x + 4 + i * 10, 113, 8, 5, dye[(i + 2) % 6]); R(x + 4 + i * 10, 113, 8, 1, '#f1ead8'); R(x + 4 + i * 10, 115, 8, 1, shade(dye[(i + 2) % 6], 0.75)); } }); E.stands();
    E.P(52, 150, 1, { tunic: '#b93a2e', hair: '#2a1c14', apron: '#e8dcc0' }); E.P(486, 150, -1, { tunic: '#2f6db8', hair: '#6a4a2a' });
    // the block: a platform of dressed stone with steps up the end of it, and a striped awning on four posts over it;
    // on it whoever the dealer has brought, each as he is (his own face and build, and whatever he was sold with: the
    // painter of the sand draws him), with his price chalked on a board hung from the awning over him. The one being read stands a step
    // forward in the light, and his board is gold. The dealer is up there with them, calling the sale.
    E.shut(178, 126, 396, 147);      // (the block and its steps: nobody but the men for sale and the dealer goes up on it)
    R(190, 145, 214, 3, 'rgba(0,0,0,.25)'); R(196, 124, 200, 21, '#a18b64'); R(194, 122, 204, 4, '#dccba2'); R(194, 126, 204, 2, '#7d6a48');
    for (let y = 134; y < 145; y += 6) R(196, y, 200, 1, '#86724e'); for (let i = 0; i < 12; i++) R(204 + i * 17 + (i % 2) * 8, 128 + (i % 2) * 6, 1, 6, '#86724e');
    for (let q = 0; q < 3; q++) { R(178 + q * 6, 127 + q * 6, 18 - q * 6, 6, '#a18b64'); R(178 + q * 6, 127 + q * 6, 18 - q * 6, 1, '#dccba2'); R(178 + q * 6, 132 + q * 6, 18 - q * 6, 1, '#7d6a48'); }      // the steps
    for (const x of [196, 394]) { R(x, 62, 3, 62, '#6b4f2c'); R(x, 62, 1, 62, '#8a6a3a'); }
    { const g = E.wx.gust || 0; for (let i = 0; i < 14; i++) { const lift = g > 0.02 ? Math.round(Math.sin(T * 7 - i * 0.9) * g * 1.5) : 0; R(190 + i * 15, 58, 15, 7 + lift, i % 2 ? '#f1ead8' : '#8a2a3a'); R(190 + i * 15, 65 + lift, 15, 2, i % 2 ? '#c9c0aa' : '#5e1c28'); } R(190, 58, 210, 1, '#6b4f2c'); }
    if (day) { R(199, 67, 195, 55, `rgba(40,24,10,${(0.24 * day).toFixed(3)})`); R(199, 67, 195, 6, `rgba(40,24,10,${(0.12 * day).toFixed(3)})`); R(194, 122, 204, 3, `rgba(40,24,10,${(0.12 * day).toFixed(3)})`); E.shade(190, 145, 214); }      // the shade of the awning on the wall behind them and on the stone they stand on, and the block's on the ground
    // a torch on each post of the awning, and a brazier by the clerk's table: lit when the light goes
    for (const x of [192, 399]) { R(x, 92, 3, 2, '#3a2a1c'); R(x + 1, 86, 1, 8, '#5e4426'); R(x, 85, 3, 2, '#2a1c14'); if (dark) { E.flame(x + 1, 85, 6, '#f08a3a'); E.lamp(x + 1, 82, 124); } }
    E.at(152, () => { R(441, 150, 12, 2, 'rgba(0,0,0,.22)'); R(443, 138, 1, 13, '#3a342e'); R(450, 138, 1, 13, '#3a342e'); R(446, 140, 2, 11, '#2a2420'); R(440, 134, 14, 4, '#4a423a'); R(440, 134, 14, 1, '#6a6058'); R(442, 133, 10, 1, dark ? '#ff9a4a' : '#7a2414'); for (let i = 0; i < 4; i++) R(442 + i * 3, 132, 2, 1, i % 2 ? '#2a1410' : dark ? '#ffb040' : '#5a1c12'); if (dark) E.flame(447, 132, 8, '#f08a3a'); });
    if (dark) E.lamp(447, 128, 152);
    const men = (G.market || []).slice(0, 6), step = men.length > 4 ? 27 : 36;
    men.forEach((m, i) => {
      const x = 238 + i * step, on = typeof ui !== 'undefined' && m.id === ui.msel, y = 125 + (on ? 3 : 0), d = i % 2 ? -1 : 1;
      if (on) sceneGlow(E.ctx(), x, y - 20, 26, '255,236,170', 0.3);
      if (typeof drawSprite === 'function') drawSprite(E.ctx(), { x, y, facing: d, g: m, team: 0, moving: false, walk: 0, clock: T + m.id, atkAnim: 0, flash: 0, down: false, snare: 0 });
      else E.P(x, y, d, { hood: false, tunic: '#b8a888', skin: m.look ? m.look.skin : '#c9966c', hair: m.look ? m.look.hair : '#2a1c14' });
    });
    { const call = Math.sin(T * 2.2) > 0.2;      // the dealer, his staff in one hand and the other up as he calls a price
      E.P(212, 125, 1, { tunic: '#7a2a8a', hair: '#3a2a1c', item: 'staff' }); if (call) { R(216, 93, 2, 6, '#d9a57c'); R(216, 91, 3, 2, '#d9a57c'); } }
    men.forEach((m, i) => {
      const x = 238 + i * step, t = String(m.price || ''), w = provTextW(t) + 6, x0 = Math.round(x - w / 2), gold = !!(m.held || m.kept || (typeof ui !== 'undefined' && m.id === ui.msel));
      R(x0 + 1, 67, 1, 5, '#8a7a5a'); R(x0 + w - 2, 67, 1, 5, '#8a7a5a'); R(x0 - 1, 71, w + 2, 11, '#2a1c14'); R(x0, 72, w, 9, gold ? '#e8b545' : '#8a6a3a'); R(x0 + 1, 73, w - 2, 7, '#1c1310');
      provText(E.ctx(), t, x0 + 3, 74, gold ? '#ffe9a0' : '#f2e6cc');
    });

    E.sign(296, 54, men.length ? `ON THE BLOCK THIS WEEK: ${G.market.length}` : 'THE BLOCK IS EMPTY', men.length > 0);
    for (let i = 0; i < 4; i++) E.walker(i, 168 + (i % 2) * 10, i % 2 ? -14 : 17, townsman(i + 2));
    // a third stall, of fruit; a clerk at his table taking the money; and buyers come to look at the block
    E.at(132, () => stall(110, '#c9a21e', x => { for (let i = 0; i < 7; i++) { R(x + 3 + i * 9, 113, 7, 5, '#8a6a3a'); R(x + 4 + i * 9, 111, 5, 3, ['#c23b2e', '#e3b04a', '#6f9a3a'][i % 3]); R(x + 5 + i * 9, 110, 2, 1, ['#e06a5a', '#f2d06a', '#8ab04a'][i % 3]); }
      for (let i = 0; i < 4; i++) { R(x + 8 + i * 15, 91, 1, 9, '#c9b48a'); for (let q = 0; q < 3; q++) R(x + 7 + i * 15 + (q % 2), 94 + q * 3, 3, 2, i % 2 ? '#e8dcc0' : '#b05a8a'); } }), { deep: 7 });      // (strings of garlic and onions hung from its pole)
    E.at(143, () => { for (const [x, y, c, c2] of [[176, 141, '#c23b2e', '#e06a5a'], [164, 143, '#6f9a3a', '#8ab04a']]) { E.crate(x, y, 11, 6); for (let i = 0; i < 4; i++) { R(x + 1 + i * 3 - (i % 2), y - 8 - (i % 2), 3, 2, c); R(x + 2 + i * 3 - (i % 2), y - 9 - (i % 2), 1, 1, c2); } } });      // and its baskets set out on the ground before it      // (behind the dealer, who was painted before it and stands in front of the end of it)
    E.P(140, 150, -1, { tunic: '#c9a21e', hair: '#6a4a2a' });
    E.stands(150); R(404, 132, 30, 4, '#6b4f2c'); R(407, 136, 3, 14, '#5e4426'); R(428, 136, 3, 14, '#5e4426'); R(410, 128, 10, 4, '#f1ead8'); for (let i = 0; i < 4; i++) R(422 + (i % 2) * 3, 130 - Math.floor(i / 2) * 2, 2, 2, '#e8b545'); E.stands();
    E.P(420, 152, -1, { tunic: '#e8dcc0', hair: '#8a8a8a', item: 'scroll' });
    // the buyers, in knots before the block and not in a row: three who are bidding, one or another of them with a hand
    // up; two who talk it over between themselves; and the lanista of the house that likes you least, with his man behind him
    { const n = Math.min(5, (G.market || []).length + 1), hand = (x, y, d, skin) => E.at(y, () => { R(x + d * 4 - (d < 0 ? 1 : 0), y - 38, 2, 9, skin); R(x + d * 4 - (d < 0 ? 2 : 0), y - 40, 3, 2, skin); });
      const knot = [[236, 164, 1], [250, 170, 1], [224, 172, 1], [306, 166, 1], [322, 168, -1]];
      for (let i = 0; i < n; i++) { const [x, y, d] = knot[i], o = townsman(i + 6), up = i < 3 && men.length && Math.floor(T * 0.5 + i * 0.37) % 3 === i;
        E.P(x, y, d, Object.assign(o, { face: i < 3 ? 'up' : undefined })); if (up) hand(x, y, d, o.skin); }
      if (men.length && (G.houses || []).length) { const H = G.houses.slice().sort((a, b) => (b.grudge || 0) - (a.grudge || 0))[0], hc = (houseDef(H.id) || {}).col || '#7a2a2a';
        E.P(360, 168, -1, { tunic: hc, hair: '#2a1c14', skin: '#c9966c', face: 'up' }); E.at(168, () => { R(355, 141, 10, 2, '#e8dcc0'); R(355, 143, 2, 12, '#e8dcc0'); });      // (a cloak over his shoulder)
        E.P(374, 172, -1, { tunic: shade(hc, 0.6), hair: '#1c1310', skin: '#8a5a3a', item: 'staff' }); } }
    // a cook at his griddle on the near side of the square, the smoke of it going up; and the well, with its bucket on the rope
    E.at(182, () => { R(69, 181, 32, 2, 'rgba(0,0,0,.2)'); R(70, 169, 30, 3, '#6b4f2c'); R(70, 169, 30, 1, '#8a6a3a'); R(72, 172, 2, 10, '#5e4426'); R(96, 172, 2, 10, '#5e4426'); R(75, 165, 16, 4, '#3a342e'); R(75, 165, 16, 1, '#55504a'); R(77, 166, 12, 1, Math.sin(T * 5) > 0 ? '#ff9a4a' : '#e8641e');
      for (let i = 0; i < 4; i++) R(77 + i * 3, 164, 2, 1, '#8a3a22'); R(93, 164, 5, 5, '#b8703c'); R(94, 163, 3, 1, '#8a5028');
      for (let i = 0; i < 4; i++) { const p = (T * 0.25 + i / 4) % 1; E.ctx().globalAlpha = 0.5 * (1 - p) * Math.min(1, p * 5); R(80 + Math.sin(p * 5 + i) * 3 + p * 6 * (E.wx.gust || 0), 162 - p * 26, 5 + Math.round(p * 4), 3, '#d8d4cc'); } E.ctx().globalAlpha = 1; });
    E.P(108, 181, -1, { tunic: '#8a6a4a', hair: '#2a1c14', skin: '#c9966c', apron: '#e8dcc0', item: 'ladle' });
    E.at(178, () => { R(489, 177, 28, 2, 'rgba(0,0,0,.22)'); R(491, 164, 24, 14, '#b0a284'); R(491, 164, 24, 1, '#8f8268'); for (let q = 0; q < 2; q++) R(491, 169 + q * 5, 24, 1, '#978a6e'); for (let i = 0; i < 4; i++) R(495 + i * 6 + (i % 2) * 2, 165, 1, 4, '#978a6e'); R(489, 161, 28, 3, '#d4c8a8'); R(489, 161, 28, 1, '#e8dcc0'); R(493, 162, 20, 1, '#2a3a4a');
      R(491, 142, 2, 20, '#6b4f2c'); R(513, 142, 2, 20, '#6b4f2c'); R(489, 140, 28, 3, '#5e4426'); R(489, 140, 28, 1, '#8a6a3a'); R(502, 143, 1, 11, '#c9b48a'); R(499, 154, 7, 6, '#7a5a34'); R(499, 154, 7, 1, '#94703f'); R(499, 157, 7, 1, '#3a2a1c'); }, { deep: 9 });      // (the ring of it goes back along the ground: nobody stands in the well)
    // and trade at the stalls: a woman choosing fruit, a man with a jar he has bought, one counting his coin at the cloth
    E.P(126, 153, 1, { tunic: '#7a9a8a', hair: '#2a1c14', skin: '#e3b48f', item: 'basket' }); E.P(78, 153, -1, { tunic: '#8a6a9a', hair: '#6a4a2a', skin: '#c9966c', item: 'jar' }); E.P(470, 153, 1, { tunic: '#a8834a', hair: '#2a1c14', skin: '#d9a57c', item: 'bag' });
    E.stands(126); R(200, 119, 194, 1, '#c9b48a'); for (let x = 200; x < 396; x += 32) { R(x, 113, 2, 11, '#5e4426'); R(x, 113, 2, 1, '#8a6a3a'); } E.stands();      // a rope along the front of the block
    // the pen at the end of the square: men the dealer is keeping back for you
    // (a cage of timber under a roof of its own against the dealer's house: the men held for you in it, and with them
    // whoever he has brought that the block has no room for; straw under them, a gate with its lock, and his man on guard)
    { const kept = (G.market || []).filter(m => m.held || m.kept).length, inside = Math.min(4, kept + Math.max(0, (G.market || []).length - 6));
      R(530, 86, 60, 48, '#241810'); for (let i = 0; i < 12; i++) R(532 + (i * 7) % 54, 128 + (i % 3), 4, 1, '#d8c070');
      for (let i = 0; i < inside; i++) E.P(554 + i * 10, 132 - (i % 2) * 2, i % 2 ? 1 : -1, { hood: false, tunic: '#b8a888', skin: TOWN_SKINS[i % 4], hair: '#2a1c14' });
      E.stands(134, { deep: 9 }); for (let x = 549; x < 590; x += 5) { R(x, 88, 2, 44, '#6b4f2c'); R(x, 88, 1, 44, '#8a6a3a'); }
      R(530, 88, 3, 46, '#4a3520'); R(546, 88, 3, 46, '#4a3520'); for (let x = 535; x < 546; x += 4) R(x, 92, 1, 40, '#7a5a34'); R(533, 92, 13, 2, '#5e4426'); R(533, 110, 13, 2, '#5e4426'); R(533, 130, 13, 2, '#5e4426'); R(543, 108, 3, 5, '#c9a21e'); R(544, 106, 1, 2, '#8d9094');      // the gate
      R(528, 86, 62, 3, '#5e4426'); R(549, 108, 41, 2, '#5e4426'); R(528, 132, 62, 3, '#5e4426'); R(528, 132, 62, 1, '#8a6a3a'); E.tiles(524, 78, 66, 8); R(524, 86, 66, 1, 'rgba(0,0,0,.25)'); E.stands();
      E.P(520, 142, -1, { tunic: '#7a2a2a', hair: '#2a1c14', skin: '#c9966c', item: 'staff' }); E.at(142, () => { R(516, 105, 7, 3, '#8d9094'); R(517, 104, 5, 1, '#c1c7cc'); R(519, 102, 2, 2, '#a8261c'); });      // (in a cap of iron)
      E.stands(140); R(580, 134, 7, 6, '#7a5a34'); R(580, 134, 7, 1, '#94703f'); R(581, 135, 5, 1, '#2f6a96'); E.stands();
      E.sign(559, 74, kept ? `HELD FOR YOU: ${kept}` : 'THE PEN', kept > 0); }
    // a prize lot stands apart, on a dais hung with gold, with the rival who wants him looking on
    if (G.auction && !G.auction.done && !G.auction.won) {
      const lot = G.auction.g, hc = houseDef(G.auction.h).col;
      R(398, 122, 22, 8, '#e8b545'); R(398, 122, 22, 2, '#fff0b0'); for (let q = 0; q < 4; q++) R(400 + q * 6, 130, 3, 3, '#b6832c');
      E.P(409, 122, -1, { hood: false, tunic: '#e8dcc0', skin: lot.look ? lot.look.skin : '#c9966c', hair: lot.look ? lot.look.hair : '#2a1c14' });
      E.P(446, 168, -1, { tunic: hc, hair: '#2a1c14', item: 'bag' });
      E.sign(409, 76, 'THE PRIZE LOT: ONE BID', true);
    }
    if (G.marketOrder && CLASSES[G.marketOrder]) E.sign(180, 106, `SENT FOR: A ${CLASSES[G.marketOrder].name.toUpperCase()}`, true);
    if (typeof festToday === 'function' && festToday('triumph')) {      // the general's standard over the block, and his prisoners cheap under it
      R(294, 30, 2, 40, '#8a6230'); R(286, 32, 18, 14, '#a8261c'); R(286, 32, 18, 2, '#e8b545'); R(292, 37, 6, 4, '#e8b545'); R(292, 26, 6, 5, '#e8b545');
      E.sign(296, 62, 'SPOILS OF THE TRIUMPH', true);
    }
    if (G.staff.scout) { E.P(170, 172, 1, { tunic: '#3f7a5a', hair: '#6a4a2a', item: 'scroll' }); E.sign(170, 186, `YOUR SCOUT ${E.pips(G.staff.scout.skill, 3)}`); }
    { const free = capacity() - G.roster.length; E.sign(60, 48, free > 0 ? `YOUR CELLS: ${free} FREE` : 'YOUR CELLS ARE FULL', free > 0); }
    // a cart come in from the country, and the dealer's dog under it
    E.stands(181, { deep: 8 }); R(8, 166, 34, 9, '#7a5a34'); R(8, 166, 34, 2, '#94703f'); R(4, 170, 6, 2, '#5e4426'); for (const wx of [14, 34]) { R(wx - 4, 173, 8, 8, '#3a2a1c'); R(wx - 2, 175, 4, 4, '#8a6a3a'); R(wx - 1, 176, 2, 2, '#3a2a1c'); }
    for (let q = 0; q < 3; q++) E.sack(16 + q * 9, 166, q % 2 ? '#c9b48a' : '#b8a070'); E.stands();
    { const wag = Math.sin(T * 6) > 0 ? 1 : 0; E.stands(185); R(46, 178, 9, 4, '#8a6a4a'); R(54, 176, 4, 4, '#8a6a4a'); R(54, 175, 1, 1, '#5e4426'); R(47, 182, 1, 3, '#5e4426'); R(53, 182, 1, 3, '#5e4426'); R(44, 177 - wag, 2, 1, '#8a6a4a'); E.stands(); }
    E.lamp(104, 110); E.lamp(446, 104);
  } },

  // ---- the forge: fire, anvil, and the smith's real stock on the wall ----
  smith: { indoor: true, floor: 140, draw(E) {
    const { R, T } = E, lv = G.smith.level;
    // The smith's round, the same every time: he hammers the piece out on the anvil while it cools, sixteen blows; turns
    // and quenches it in the tub at his back; carries it to the fire and heats it, the boy blowing the coals up for
    // him; and brings it back white. (part: which of these he is at; k: how far through it, 0..1; t: in seconds)
    const round = (() => { let t = T % 20.6; for (const [part, len] of [['forge', 10.8], ['quench', 2.6], ['back', 1.8], ['heat', 3.6], ['carry', 1.8]]) { if (t < len) return { part, k: t / len, t }; t -= len; } return { part: 'forge', k: 0, t: 0 }; })();
    const hard = round.part === 'heat' ? 0.5 + 0.5 * Math.min(1, round.k * 6, (1 - round.k) * 6) : 0.5;      // (how hard the bellows are worked: gently, and with a will while the piece is in the fire)
    E.fire(76, 116, 124); E.shaft([[552, 140], [590, 140], [590, 188], [478, 188]]);
    R(0, 0, 590, 140, '#3a3430'); for (let r = 0; r < 14; r++) { R(0, r * 10 + 9, 590, 1, '#2a2522'); for (let x = (r % 2) * 14; x < 590; x += 28) R(x, r * 10, 1, 9, '#2a2522'); }
    E.floor(140, '#4a3f36', '#3a312a', 'flags'); for (let i = 0; i < 30; i++) R((i * 89) % 588, 146 + (i * 37) % 42, 3, 1, '#2e2722');      // stone flags, black with scale and coal dust
    for (let i = 0; i < 18; i++) R(10 + (i * 53) % 160, 142 + (i * 29) % 30, 10 + (i % 4) * 7, 2 + (i % 2), 'rgba(12,8,6,.15)');      // soot trodden out from the hearth
    for (let i = 0; i < 16; i++) R(188 + (i * 37) % 100, 146 + (i * 23) % 36, 1 + (i % 3), 1, i % 5 === 0 ? (Math.sin(T * 2 + i) > 0 ? '#ff9a4a' : '#c8622a') : i % 2 ? '#8d9094' : '#6f7478');      // offcuts and scale round the anvil, some of it still hot
    // the hearth, its hood, and the fire
    R(24, 84, 104, 56, '#6b5a4c'); R(24, 84, 104, 3, '#85735f'); for (let i = 0; i < 5; i++) R(24, 96 + i * 10, 104, 1, '#55473b');
    for (let q = 0; q < 5; q++) R(30 - q * 4, 4 + q * 5, 92 + q * 8, 6, 'rgba(0,0,0,.07)');      // soot up the wall over the hood
    R(40, 30, 72, 54, '#2a2420'); R(40, 30, 3, 54, '#3a332e'); R(34, 76, 84, 8, '#3a322c'); R(34, 76, 84, 1, '#4a423a'); R(44, 100, 64, 30, '#170f0b');
    for (let i = 0; i < 6; i++) { const p = (T * 0.18 + i / 6) % 1; E.ctx().globalAlpha = 0.34 * (1 - p) * Math.min(1, p * 5); R(48 + (i * 13) % 40 + Math.sin(p * 5 + i) * 3, 74 - p * 42, 8 + Math.round(p * 6), 4, '#a89c90'); }      // the smoke, drawn up the hood
    for (let i = 0; i < 3; i++) { const p = (T * 0.05 + i / 3) % 1; E.ctx().globalAlpha = 0.09 * (1 - p) * Math.min(1, p * 6); R(36 + p * 170, 8 + i * 3, 34, 2, '#a89c90'); } E.ctx().globalAlpha = 1;      // and what the hood does not take, along under the beams
    const blow = Math.max(0, -Math.cos(T * 3)) * hard, flick =0.72 + 0.28 * Math.sin(T * 9 + 1) * Math.sin(T * 5.3) + 0.1 * Math.sin(T * 23);      // (flick: the fire's light on the room, never twice the same)
    // the fire: one body of flame over a bed of coals, its edge torn into tongues that lean and climb, red at the edge and
    // white at the heart of it, taller in the middle of the hearth and taller again at each breath of the bellows
    { const c2 = E.ctx(), ft = Math.floor(T * 12) / 12, hot = 0.75 + 0.25 * blow;
      R(44, 100, 2, 30, `rgba(255,120,50,${(0.22 * flick).toFixed(2)})`); R(106, 100, 2, 30, `rgba(255,120,50,${(0.22 * flick).toFixed(2)})`); for (let i = 0; i < 4; i++) R(46, 100 + i * 5, 60, 5, `rgba(255,110,40,${((0.04 + i * 0.035) * flick).toFixed(3)})`);      // its light on the inside of the hearth
      for (let x = 46; x < 106; x += 2) {
        const e = 1 - Math.pow(Math.abs(x - 76) / 34, 2), n = 0.5 + 0.28 * Math.sin(x * 0.42 + ft * 7) + 0.14 * Math.sin(x * 0.17 - ft * 4.3) + 0.08 * Math.sin(x * 1.3 + ft * 13);
        const h = Math.max(2, Math.round((7 + 15 * n) * e * hot + blow * 3)), y = 125;
        R(x, y - h, 2, h, '#b8321a'); const h2 = Math.round(h * 0.76); R(x, y - h2, 2, h2, '#e8641e'); const h3 = Math.round(h * 0.52); R(x, y - h3, 2, h3, '#ffa02c'); const h4 = Math.round(h * 0.3); R(x, y - h4, 2, h4, '#ffd65a'); const h5 = Math.round(h * 0.14); if (e > 0.5) R(x, y - h5, 2, h5, '#fff4c8');
        if (n > 0.78 && e > 0.4) { const up = Math.floor((ft * 9 + x) % 5); R(x, y - h - 3 - up, 2, 2, up > 2 ? '#b8321a' : '#e8641e'); }      // a tongue torn off the top of it
      }
      // the coals under it: black lumps, the gaps between them white-hot, brighter when the bellows blow
      R(46, 125, 60, 2, '#ffb040'); R(46, 127, 60, 2, '#d8501c'); R(46, 129, 60, 1, '#7a2414'); R(46, 125, 60, 1, `rgba(255,244,200,${(0.5 + 0.5 * blow).toFixed(2)})`);
      for (let i = 0; i < 20; i++) { const x = 46 + i * 3 + (i * 5) % 2, y = 126 + (i * 3) % 3; R(x, y, 2, 2, '#2a1410'); R(x, y, 2, 1, (i + Math.floor(ft * 4)) % 5 ? '#5a1c12' : '#ff8a3a'); }
      c2.globalCompositeOperation = 'lighter'; for (let q = 0; q < 3; q++) R(50 - q * 2, 112 - q * 3, 52 + q * 4, 16 + q * 3, `rgba(255,130,40,${(0.05 * hot).toFixed(3)})`); c2.globalCompositeOperation = 'source-over'; E.heat(76, 123, 64, 28, 0.6 + 0.4 * blow); }      // and the bloom of it, and the air swimming in the mouth of the hearth
    // the bellows, on a trestle against the hearth with their pipe into the side of it: a bag of leather between two
    // boards, hinged at the pipe, and a boy at the pole of the upper one. As it comes down the fire jumps (blow, above)
    const open = 0.5 + 0.5 * hard * Math.sin(T * 3); let pole = 0;
    E.stands(141); R(138, 128, 2, 13, '#4a3520'); R(154, 128, 2, 13, '#4a3520'); R(134, 127, 26, 2, '#5e4426'); R(124, 123, 12, 2, '#55504a'); R(124, 123, 12, 1, '#6f7478'); R(134, 124, 26, 3, '#6b4526'); R(134, 124, 26, 1, '#8a6230');
    for (let c = 0; c < 13; c++) { const x = 134 + c * 2; pole = 122 - Math.round((1 + 9 * open) * (c + 1) / 13); R(x, pole + 2, 2, 122 - pole, c % 2 ? '#2a1f18' : '#3f2f22'); R(x, pole, 2, 2, '#7a5530'); R(x, pole, 2, 1, '#9a7038'); }
    R(160, pole, 7, 2, '#6b4f2c'); R(160, pole, 7, 1, '#8a6a3a'); E.stands();
    E.P(171, 143, -1, { tunic: '#7a6a4a', hair: '#6a4a2a', skin: '#d9a57c', hand: [5, pole - 143] });
    for (let i = 0; i < 9; i++) { const p = (T * 0.22 + i / 9) % 1, ex = 52 + (i * 13) % 48 + Math.sin(p * 7 + i) * 4 + p * 14, ey = 116 - p * (40 + (i % 3) * 16); E.ctx().globalAlpha = (1 - p) * 0.9; R(ex, ey, 1, 1, i % 3 ? '#ffb060' : '#ffe9a0'); } E.ctx().globalAlpha = 1;      // embers going up out of it
    // a small barred window over the tools, for the day to come in at
    R(138, 22, 30, 26, '#241a14'); R(140, 24, 26, 22, E.night > 0.6 ? '#1a2234' : '#9fc4dc'); R(140, 24, 26, 3, E.night > 0.6 ? '#141a28' : '#c4dcea'); for (let x = 146; x < 166; x += 7) R(x, 24, 1, 22, '#3a2a1c'); R(136, 48, 34, 2, '#55402a');
    // the slack tub, in reach of the anvil
    E.stands(144); R(180, 127, 16, 17, '#6b4f2c'); R(179, 126, 18, 2, '#7a5a34'); R(181, 126, 14, 1, '#5aa0d0'); R(180, 134, 16, 1, '#4a3520'); R(180, 140, 16, 1, '#4a3520'); R(180, 128, 1, 16, '#55402a'); E.stands();
    // the anvil, with a horn to it, and what lies on its face: the piece while he works it, his hammer while he is away
    const blowAt = (round.t / 0.675 + 0.9) % 1, heat = 1 - round.k, struck = round.part === 'forge' && blowAt >= 0.5 && blowAt < 0.64;      // (blowAt: how far through one blow he is, as the hammer in yardPerson counts it)
    const glowing = h => h > 0.8 ? '#fff4c8' : h > 0.6 ? '#ffd65a' : h > 0.42 ? '#ffa02c' : h > 0.25 ? '#e8641e' : h > 0.1 ? '#b8321a' : '#7a2c1c';      // (the colour of iron as hot as that)
    E.stands(144); R(212, 128, 34, 3, '#7d8288'); R(212, 128, 34, 1, '#a3a6aa'); R(246, 128, 3, 2, '#7d8288'); R(249, 128, 2, 1, '#7d8288'); R(216, 131, 26, 3, '#5a5e64'); R(222, 134, 14, 7, '#44484d'); R(218, 141, 22, 3, '#2e3135');
    R(212, 128, 2, 3, `rgba(255,170,90,${(0.5 * flick).toFixed(2)})`); R(216, 131, 1, 3, `rgba(255,150,70,${(0.4 * flick).toFixed(2)})`); R(222, 134, 1, 7, `rgba(255,140,60,${(0.3 * flick).toFixed(2)})`);      // the fire on the side of the anvil that faces it
    if (round.part === 'forge') R(214, 126, 12, 2, glowing(heat + (struck ? 0.15 : 0))); else { R(231, 127, 6, 1, '#7a5a2a'); R(237, 125, 3, 3, '#8d9094'); R(237, 125, 3, 1, '#c1c7cc'); }
    E.stands();
    // and the smith, wherever his round has him
    const halo = (x, y, a) => { const c2 = E.ctx(); c2.globalCompositeOperation = 'lighter'; for (let q = 0; q < 4; q++) R(x - 8 - q * 3, y - 3 - q * 2, 16 + q * 6, 5 + q * 3, `rgba(255,140,50,${a.toFixed(3)})`); c2.globalCompositeOperation = 'source-over'; };      // (the light of a hot piece on the air round it)
    const SMITH = { tunic: '#5a4a3a', apron: '#3a2a1c', hair: '#2a1c14', skin: '#c9966c' }, TONGS = '#3a3532';
    if (round.part === 'forge') {              // at the anvil: the piece held on it in his tongs, and the hammer coming down on the piece
      halo(220, 125, 0.02 + 0.06 * heat + (struck ? 0.05 * heat + 0.01 : 0));      // (brighter under the hammer)
      E.P(206, 146, 1, Object.assign({ item: 'hammer', swing: blowAt, hit: [12, -20], tongs: 8 }, SMITH));
      if (struck) for (let i = 0; i < 2 + Math.round(5 * heat); i++) R(218 + Math.cos(i * 1.1) * (blowAt - 0.5) * 90, 125 - Math.abs(Math.sin(i * 1.7)) * (blowAt - 0.5) * 80, 1, 1, '#ffe9a0');      // sparks off it at every blow, and fewer as it cools
    } else if (round.part === 'quench') {      // he has turned to the tub: the piece over it, down into it, and out again grey
      const dip = round.k > 0.15 && round.k < 0.8;
      E.P(206, 146, -1, Object.assign({ hand: [5, dip ? -22 : -23], held: { to: dip ? [16, -19] : [15, -23], c: TONGS, tip: dip ? null : round.k < 0.5 ? '#7a2c1c' : '#6f7478' } }, SMITH));
    } else if (round.part === 'heat') {        // at the fire: the piece in the coals, and drawn out when it is white
      const out = round.k > 0.9, h = Math.min(1, round.k * 1.25);
      E.P(118, 146, -1, Object.assign({ hand: [5, out ? -24 : -22], held: { to: out ? [15, -25] : [17, -20], c: TONGS, tip: h < 0.12 ? '#6f7478' : glowing(h) } }, SMITH));
      if (out) halo(101, 121, 0.07);
    } else {                                   // on his way between the two, the piece held out before him
      const go = round.part === 'carry', x = Math.round(go ? 118 + 88 * round.k : 206 - 88 * round.k), y = 146 + Math.round(3 * Math.sin(Math.PI * round.k));
      E.P(x, y, go ? 1 : -1, Object.assign({ hand: [5, -22], held: { to: [13, -23], c: TONGS, tip: go ? '#fff4c8' : '#6f7478' }, moving: true, walk: T * 8 }, SMITH));
      if (go) halo(x + 15, y - 23, 0.07);
    }
    // steam off the tub: a roar of it as the piece goes in, and wisps for a while after
    { const since = round.part === 'quench' ? round.t - 0.39 : round.part === 'back' ? 2.21 + round.t : round.part === 'heat' ? 4.01 + round.t : 99, c2 = E.ctx();
      if (since >= 0 && since < 2.2) { for (let i = 0; i < 7; i++) { const p = Math.min(1, since / 2 + i * 0.05); c2.globalAlpha = 0.5 * (1 - p); R(181 + (i * 5) % 12 + Math.sin(p * 6 + i) * 5, 124 - p * (30 + i * 4), 5 + Math.round(p * 5), 4, '#e8e4dc'); } if (since < 0.5) { c2.globalAlpha = 1 - since * 2; R(183, 126, 9, 1, '#ff9a4a'); } }
      if (since >= 0.6 && since < 7.6) for (let i = 0; i < 3; i++) { const p = (T * 0.4 + i / 3) % 1; c2.globalAlpha = 0.4 * (1 - p) * (1 - (since - 0.6) / 7); R(185 + Math.sin(p * 5 + i) * 3, 124 - p * 22, 4 + Math.round(p * 3), 3, '#d8d4cc'); }
      c2.globalAlpha = 1; }
    // the wall: a board of planks, and on it every piece he has to sell, drawn as the list beside the picture draws it
    // (forgeArt), each on its peg with a tag under it in the colour of its grade
    const stock = G.smith.stock.slice(0, 12), bh = stock.length > 6 ? 80 : 42;      // (the board: as tall as the rows he has to hang)
    R(286, 32, 260, bh + 4, '#2a1e16'); R(288, 34, 256, bh, '#46362a'); for (let x = 288; x < 544; x += 16) R(x, 34, 1, bh, '#3a2c22'); R(288, 34, 256, 2, '#5a4634'); for (let y = 73; y < 34 + bh; y += 39) R(288, y, 256, 2, '#33261c');
    stock.forEach((it, i) => {
      const x = 308 + (i % 6) * 40, y = 40 + Math.floor(i / 6) * 38, c = RAR_COL[it.r];
      R(x - 1, y - 3, 2, 3, '#8a6a3a');
      if (!forgeArt(E.ctx(), it, x - 16, y)) { R(x - 8, y + 6, 16, 20, c); R(x - 8, y + 6, 16, 2, shade(c, 1.3)); }      // (where there is no page to draw it on: a block of its colour)
      R(x - 3, y + 30, 6, 3, c); R(x - 3, y + 30, 6, 1, shade(c, 1.3));
    });
    E.sign(416, 30, stock.length ? `${G.smith.stock.length} PIECE${G.smith.stock.length === 1 ? '' : 'S'} FOR SALE` : 'SOLD OUT');
    R(552, 60, 34, 80, '#e8dcc0'); R(552, 60, 34, 80, 'rgba(255,240,200,.25)'); R(550, 58, 38, 3, '#6b4f2c'); R(550, 58, 3, 82, '#6b4f2c');      // the door, and daylight
    // tools on the wall by the hearth, coal, a bench, and your own spare pieces in a crate by the door
    R(136, 58, 34, 2, '#6b4f2c'); for (let i = 0; i < 5; i++) { const tx = 140 + i * 6; R(tx, 60, 1, 14 + (i % 2) * 4, '#7d8288'); R(tx - 1, 60 + 14 + (i % 2) * 4, 3, 3, i % 2 ? '#5a5e64' : '#8d9094'); }
    for (let i = 0; i < 14; i++) R(8 + (i * 7) % 20, 136 - (i % 4), 4, 3, i % 3 ? '#1c1614' : '#2e2a28'); R(6, 138, 26, 3, '#1c1614');
    // the bench, out from the wall so that whoever works at it stands clear of the board over it: a helmet that is done, a blade laid by, the plate that is being worked at the end of it, and sacks of charcoal under it
    E.stands(152);    R(340, 136, 50, 4, '#6b4f2c'); R(340, 136, 50, 1, '#8a6a3a'); R(343, 140, 4, 12, '#5e4426'); R(383, 140, 4, 12, '#5e4426'); R(346, 128, 10, 8, '#b98a34'); R(346, 128, 10, 2, '#dcae48'); R(348, 132, 6, 2, '#1c1310'); R(361, 135, 12, 1, '#c1c7cc'); R(359, 134, 3, 2, '#6b4526'); R(377, 134, 10, 2, '#b98a34'); R(377, 134, 10, 1, '#dcae48');
    R(350, 143, 13, 9, '#c9b48a'); R(350, 143, 13, 1, '#e0cfa6'); R(350, 151, 13, 1, '#a8956a'); R(363, 146, 2, 3, '#a8956a'); R(366, 145, 13, 7, '#bfa97e'); R(366, 145, 13, 1, '#d6c49a'); R(366, 151, 13, 1, '#a8956a'); R(379, 147, 2, 3, '#a8956a'); E.stands();
    const spare = Math.min(8, G.armoury.length);
    E.stands(144);    R(488, 126, 60, 18, '#7a5a34'); R(488, 126, 60, 2, '#94703f'); for (let x = 494; x < 548; x += 8) R(x, 128, 1, 16, '#5e4426'); E.stands();
    for (let i = 0; i < spare; i++) { R(494 + i * 6, 116 - (i % 2) * 3, 2, 10, i % 3 ? '#c1c7cc' : '#b98a34'); R(493 + i * 6, 125 - (i % 2) * 3, 4, 1, '#6b4526'); }
    if (spare) E.sign(518, 140, `YOUR RACKS: ${G.armoury.length}`);      // (its name on the front of it, under the pieces and not over them)
    { const c = E.ctx(); c.save(); c.beginPath(); c.rect(0, 140, 590, 50); c.clip(); c.translate(124, 140); c.scale(1, 0.22); sceneGlow(c, 0, 0, 200, '255,150,60', 0.3 * flick); c.restore(); }      // firelight across the floor, moving as the fire moves: brightest at the foot of the hearth, and dying away along the boards and toward the front of them
    // beams, posts and what hangs from them
    R(0, 0, 590, 6, '#241a14'); R(0, 6, 590, 1, '#3a2a1c'); for (const x of [182, 288]) E.at(140, () => { R(x, 6, 5, 134, '#3a2a1c'); R(x, 6, 1, 134, '#55402a'); R(x - 4, 6, 13, 4, '#3a2a1c'); });      // (the posts behind whoever is at work in front of them)
    for (let i = 0; i < 3; i++) { const hx = 204 + i * 26, hy = 62 + (i % 2) * 6; R(hx, hy, 2, 9, '#7d8288'); R(hx + 8, hy, 2, 9, '#7d8288'); R(hx, hy, 10, 2, '#8d9094'); R(hx + 4, hy - 4, 2, 4, '#6b4f2c'); }      // horseshoes
    R(236, 6, 1, 26, '#55504a'); R(232, 32, 9, 5, '#b98a34'); R(233, 31, 7, 1, '#dcae48'); E.lamp(236, 33);
    E.sign(76, 22, `THE FORGE ${E.pips(lv, 4)}`, lv >= 4);
    // the grindstone, where fittings are put on, out from the wall as the bench is: it stands still in a village smithy, and in a better one a journeyman turns it and lays a blade to it
    { const a = lv >= 1 ? T * 5 : 0.6, gx = 440, gy = 146;
      E.stands(155); R(gx - 12, gy + 6, 24, 3, '#5e4426'); R(gx - 10, gy - 4, 3, 12, '#6b4f2c'); R(gx + 7, gy - 4, 3, 12, '#6b4f2c');
      R(gx - 7, gy - 10, 14, 14, '#8d9094'); R(gx - 5, gy - 12, 10, 18, '#8d9094'); R(gx - 9, gy - 8, 18, 10, '#8d9094'); R(gx - 5, gy - 8, 10, 10, '#a3a6aa'); R(gx - 1, gy - 4, 2, 2, '#3a2a1c');
      R(gx + Math.round(Math.cos(a) * 6), gy - 3 + Math.round(Math.sin(a) * 6), 2, 2, '#6f7478'); E.stands();
      if (lv >= 1) { const draw = Math.round(Math.sin(T * 1.7));      // (he draws the blade to and fro across the stone)
        E.P(420, 156, 1, { tunic: '#5a6a5a', apron: '#3a2a1c', hair: '#6a4a2a', skin: '#d9a57c', hand: [6 + draw, -22], held: { to: [18 + draw, -23], c: '#c1c7cc' } });
        for (let i = 0; i < 7; i++) { const p = ((T * 2.4 + i / 7) % 1); R(gx - 2 + p * (14 + (i % 3) * 6), gy - 13 - p * (5 + (i % 4) * 3) + p * p * 16, 1, 1, p < 0.5 ? '#ffe9a0' : '#ff9a4a'); } } }      // sparks thrown off it the way it turns, falling as they go
    // your own armourer, at the end of the bench, if you keep one: he taps the plate out, and stops to look at it
    if (G.staff.faber) {
      const c = T % 5, sw2 = c < 3.0833 ? (c * 1.2 + 0.9) % 1 : 0.6;      // (four blows, and the hammer left lying on the plate while he looks)
      E.P(396, 154, -1, { tunic: '#6a5a4a', apron: '#3a2a1c', hair: '#8a8a8a', skin: '#c9966c', item: 'hammer', swing: sw2, hit: [12, -20], tap: true });
      E.sign(374, 166, `YOUR ARMOURER ${E.pips(G.staff.faber.skill, 3)}`, G.staff.faber.skill >= 3);      // (on the floor before him)
    } else if ((G.hires || []).some(h => h.role === 'faber')) {
      E.P(558, 147, -1, { tunic: '#6a5a4a', apron: '#3a2a1c', hair: '#2a1c14', item: 'bag' }); E.sign(534, 172, 'AN ARMOURER SEEKS A PLACE', true);      // (just inside the door, clear of your racks and of where the master of the house waits)
    }
    // a commission, under its cloth until the next games: on a stand of its own, beyond the anvil
    if (G.smith.order) { E.stands(142); R(259, 140, 14, 2, '#4a3520'); R(265, 116, 2, 24, '#5e4426'); R(258, 108, 16, 2, '#5e4426');
      R(256, 102, 20, 20, '#a8261c'); R(261, 96, 10, 6, '#a8261c'); R(262, 95, 8, 1, '#d0463a'); R(261, 96, 1, 6, '#c23b2e'); R(256, 102, 5, 1, '#d0463a'); R(271, 102, 5, 1, '#d0463a'); R(256, 103, 1, 19, '#c23b2e'); R(262, 105, 1, 15, '#8a1c14'); R(269, 104, 1, 17, '#8a1c14'); R(275, 103, 1, 19, '#8a1c14');
      R(256, 122, 4, 3, '#a8261c'); R(263, 122, 5, 2, '#a8261c'); R(271, 122, 5, 4, '#a8261c'); E.stands(); E.sign(252, 90, 'YOUR COMMISSION', true); }      // (its name over it, and clear of the board)
    // ingots stacked by the wall, and a barrel of quenching oil
    for (let i = 0; i < 3 + lv * 2; i++) R(300 + (i % 4) * 9 + (Math.floor(i / 4) % 2) * 4, 136 - Math.floor(i / 4) * 4, 8, 3, i % 3 ? '#8d9094' : '#b98a34');
    E.stands(146); E.barrel(468, 144); E.barrel(480, 146); E.stands();
    E.lamp(280, 76);
    // on the floor nearer you, by the fire: the coal heap with its shovel, and the long trough the big pieces are quenched in
    E.at(180, () => { for (let dy = 0; dy < 12; dy++) { const w = 6 + dy * 2; R(40 - w, 167 + dy, w * 2, 1, dy % 3 ? '#1c1614' : '#241d1a'); } for (let i = 0; i < 16; i++) R(20 + (i * 11) % 40, 169 + (i * 5) % 9, 3, 2, i % 4 === 0 ? '#5a534e' : i % 2 ? '#3a3532' : '#4a4440'); for (let dy = 0; dy < 12; dy += 2) R(40 + 5 + dy * 2, 167 + dy, 2, 1, 'rgba(255,150,70,.35)');      // (lumps that catch the light, and the fire along the side of it that faces the hearth)
      R(62, 150, 2, 26, '#6b4f2c'); R(62, 150, 1, 26, '#8a6a3a'); R(59, 174, 8, 6, '#7d8288'); R(59, 174, 8, 1, '#a3a6aa'); R(14, 179, 54, 1, 'rgba(0,0,0,.25)'); });
    E.at(182, () => { R(224, 168, 56, 12, '#5a4a3c'); R(224, 168, 56, 2, '#75624f'); R(224, 178, 56, 2, '#3f342a'); R(227, 170, 50, 3, '#2f6a96'); R(227, 170, 50, 1, '#4a8cba'); R(230 + Math.floor((T * 5) % 36), 171, 6, 1, '#7fb4d8'); R(226, 180, 4, 2, '#3a2a1c'); R(274, 180, 4, 2, '#3a2a1c');
      R(282, 152, 1, 28, '#55504a'); R(285, 154, 1, 26, '#6f7478'); R(281, 150, 3, 3, '#55504a'); R(284, 152, 3, 3, '#6f7478'); R(224, 182, 64, 1, 'rgba(0,0,0,.25)'); });      // (and the tongs, leaning on the end of it)
    // the boy who fetches: a sack of charcoal from under the bench to the heap by the hearth, and back with nothing, with a breath at either end.
    // He goes down to the front of the floor and along it, before the rack and the trough, and so never walks across the work at the anvil
    { const ph = (T / 27) % 1, out = ph < 0.5, k = Math.min(1, (out ? ph * 2 : ph * 2 - 1) / 0.85), s = (out ? k : 1 - k) * 284, down = s < 28;      // (s: how far he is from the bench, of 284 dots)
      E.P(down ? 344 - s * 12 / 28 : 360 - s, down ? 160 + s * 26 / 28 : 186, out ? -1 : 1, { tunic: '#6a5038', hair: '#3a2a1c', skin: '#d9a57c', item: out && k < 1 ? 'sack' : undefined, moving: k < 1, walk: T * 7 }); }
    // and at the far end: spears in a rack, shields leaning on a rail, and a harness on its stand
    E.at(184, () => { R(298, 150, 30, 2, '#5e4426'); R(298, 176, 30, 2, '#5e4426'); R(299, 150, 2, 34, '#4a3520'); R(325, 150, 2, 34, '#4a3520'); for (let i = 0; i < 4; i++) { const x = 304 + i * 6; R(x, 124 - (i % 2) * 4, 1, 58 + (i % 2) * 4, '#8a6a3a'); R(x - 1, 118 - (i % 2) * 4, 3, 6, '#c1c7cc'); R(x, 116 - (i % 2) * 4, 1, 2, '#eef2f5'); } R(298, 184, 30, 1, 'rgba(0,0,0,.25)'); });
    E.at(186, () => { R(414, 168, 44, 2, '#5e4426'); R(416, 168, 2, 18, '#4a3520'); R(454, 168, 2, 18, '#4a3520');
      R(420, 156, 11, 28, '#a8261c'); R(420, 156, 11, 1, '#d0463a'); R(420, 156, 1, 28, '#d0463a'); R(430, 156, 1, 28, '#7a1a14'); R(424, 168, 3, 4, '#dcae48'); R(425, 162, 1, 16, '#dcae48');
      R(433, 160, 10, 24, '#2f5f9a'); R(433, 160, 10, 1, '#4a80c0'); R(442, 160, 1, 24, '#1f4270'); R(437, 170, 2, 3, '#c1c7cc');
      R(445, 168, 8, 16, '#b98a34'); R(443, 170, 12, 12, '#b98a34'); R(445, 168, 8, 1, '#dcae48'); R(448, 174, 2, 3, '#6b4526'); R(414, 186, 44, 1, 'rgba(0,0,0,.25)'); });
    E.at(184, () => { const x = 470; R(x - 7, 182, 16, 2, '#3a2a1c'); R(x, 150, 2, 32, '#5e4426'); R(x - 9, 156, 20, 2, '#5e4426');
      R(x - 7, 156, 16, 15, '#b98a34'); R(x - 7, 156, 16, 2, '#dcae48'); R(x, 158, 2, 11, '#8a6a2a'); R(x - 7, 156, 2, 15, '#dcae48'); R(x + 7, 156, 2, 15, '#8a6a2a'); for (let i = 0; i < 4; i++) R(x - 7 + i * 4, 171, 3, 5, i % 2 ? '#6b4526' : '#7a5230');
      R(x - 4, 143, 10, 8, '#b98a34'); R(x - 4, 143, 10, 2, '#dcae48'); R(x - 4, 149, 2, 4, '#8a6a2a'); R(x - 2, 147, 6, 1, '#1c1310'); R(x - 1, 138, 4, 5, '#a8261c'); R(x - 1, 138, 4, 1, '#d0463a'); R(x - 7, 184, 16, 1, 'rgba(0,0,0,.25)'); });
    // the far end of the room is out of the fire's reach: cooler, and a little darker
    for (let i = 0; i < 8; i++) R(330 + i * 30, 0, 260 - i * 30, 190, 'rgba(60,80,125,.022)');
  } },

  // ---- the arena, from the street ----
  arena: { lit: true, draw(E) {
    const { R, T } = E, t = tier(), imperial = G.won || G.fame >= FINAL_FAME, shut = arenaShut(), W = [{ c: '#7a5a34', d: '#5e4426', l: '#94703f' }, { c: '#a88f66', d: '#8f7650', l: '#c4ab7c' }, { c: '#b89b6e', d: '#a3875c', l: '#d8c08e' }, { c: '#d6ccb8', d: '#b5aa94', l: '#f0e8d6' }][Math.min(3, t)];
    E.paving(124, '#cdae78', '#bf9f6a');
    const sunlit = E.sky.sun && E.night < 0.3 && !(E.wx.over > 0.6);      // the sun is on the place: the tops of things catch it, and the wall throws the shape of itself on the ground
    for (let y = 130; y < 190; y += 2) { const half = Math.round(36 + (y - 130) * 0.9); R(295 - half, y, half * 2, 2, 'rgba(255,244,214,.09)'); R(295 - half + 8, y, half * 2 - 16, 2, 'rgba(255,244,214,.06)'); if (y % 6 === 0) R(295 - half + ((y * 37) % (half * 2 - 6)), y, 5, 1, 'rgba(40,24,8,.12)'); }      // the way up to the gate, trodden pale by everyone who has come to the games
    // the street along the foot of the picture: the ruts of the carts that bring the sand and the beasts, and the marks of hooves between them
    for (let x = 0; x < 590; x += 3) { const y = 180 + Math.round(Math.sin(x / 80) * 2); if ((x * 7) % 11 < 8) { R(x, y, 3, 1, 'rgba(60,38,14,.26)'); R(x, y + 1, 3, 1, 'rgba(255,244,214,.14)'); R(x, y + 5, 3, 1, 'rgba(60,38,14,.26)'); R(x, y + 6, 3, 1, 'rgba(255,244,214,.09)'); } if (x % 21 === 0) { R(x + 2, y + 2, 2, 1, 'rgba(60,38,14,.22)'); R(x + 9, y + 3, 2, 1, 'rgba(60,38,14,.22)'); } }
    // the weather on that ground. In the wet the ruts stand full of water, ringed where the rain strikes it, and the street
    // between them is mud, as it is before the steps and under the mule at the rail; under snow the ruts are two dark
    // lines cut through it and the way up to the gate is trodden grey.
    if (E.wx.wet > 0.1) { const a = E.wx.wet, pc = mixHex('#8a7a62', E.sky.bands[2], 0.6), mud = `rgba(70,44,18,${(0.22 * a).toFixed(3)})`, c = E.ctx();
      for (let x = 0; x < 590; x += 3) { const y = 180 + Math.round(Math.sin(x / 80) * 2); R(x, y + 2, 3, 3, mud); if ((x * 7) % 11 < 8 && wildHash(x, 3, 1540) < 0.5 + a * 0.4) { c.globalAlpha = a; R(x, y, 3, 1, pc); R(x, y + 5, 3, 1, pc); c.globalAlpha = 1;
        if (E.wx.rain > 0.1 && Math.floor(T * 6 + x * 0.37) % 19 === 0) R(x, y + (x % 2 ? 0 : 5), 3, 1, 'rgba(236,244,252,.6)'); } }
      for (const [mx, my, mr] of [[295, 134, 44], [528, 186, 26], [198, 154, 30]]) for (let dy = -2; dy <= 2; dy++) { const hw = Math.round(mr * Math.sqrt(1 - dy * dy / 6)); R(mx - hw + Math.round(wildHash(mx, dy, 1541) * 5), my + dy, hw * 2 - 4, 1, mud); } }
    if (E.snow > 0.3) { const tr = 'rgba(132,146,178,.16)';
      for (let x = 0; x < 590; x += 3) { const y = 180 + Math.round(Math.sin(x / 80) * 2); if ((x * 7) % 11 < 9) { R(x, y, 3, 1, 'rgba(96,110,142,.42)'); R(x, y + 5, 3, 1, 'rgba(96,110,142,.42)'); } }
      for (let y = 130; y < 178; y += 2) { const half = Math.round(30 + (y - 130) * 0.8); R(295 - half + (y % 4), y, half * 2 - 6, 2, tr); R(295 - half + 10, y, half * 2 - 24, 2, tr); if (y % 6 === 0) { R(295 - half + ((y * 37) % (half * 2 - 8)), y + 1, 3, 1, 'rgba(96,110,142,.4)'); R(295 + ((y * 23) % (half - 4)), y, 3, 1, 'rgba(96,110,142,.4)'); } } }
    // the light of the day on it: what stands in the street throws its shadow along the ground, away from the sun and the
    // longer the lower the sun is (the wall's own is laid below, with its edge); and toward evening the gate is gold with it (further down)
    if (sunlit) { const k = 0.25 + sceneLow * 0.9, cast = (x, y, w, h) => { const len = Math.round(h * k), n = Math.max(2, Math.round(len * 0.3)); for (let r = 0; r < n; r++) R(x + Math.round(sceneSun * len * (r + 1) / n), y + r, w, 1, 'rgba(40,24,8,.17)'); };
      cast(166, 151, 64, 26); cast(190, 151, 16, 60); cast(120, 133, 48, 44); cast(78, 128, 40, 34); cast(444, 124, 50, 48); cast(376, 124, 2, 28); cast(426, 124, 2, 28); cast(230, 134, 13, 23); cast(348, 134, 13, 23);
      cast(500, 158, 2, 26); cast(572, 158, 2, 26); cast(496, 184, 2, 12); cast(562, 184, 2, 12); cast(512, 185, 18, 14); cast(538, 185, 22, 6); cast(212, 126, 18, 7); cast(19, 127, 7, 40); cast(571, 127, 7, 40); }
    const rows = Math.min(4, 2 + t);                      // a greater arena stands taller
    if (t === 0) {                                        // the village pits: no arches, only a fence of split logs round a hole in a field
      // and over the fence, the back of the stands that go round the pit: a scaffold of poles and braces with the boards
      // of the top benches along it, lower where it turns away at each end; on a day of games the town is along the top of it
      for (const [x0, n] of [[44, 8], [356, 8]]) for (let b = 0; b < n; b++) { const x = x0 + b * 24, end = x0 < 200 ? b === 0 : b === n - 1, ty = 58 + (end ? 8 : 0);
        R(x, ty + 12, 24, 30, 'rgba(30,20,12,.55)'); R(x, ty, 2, 34, '#4a3520'); R(x, ty, 1, 34, W.l); for (let q = 0; q < 10; q++) R(x + 2 + q * 2, ty + 14 + q * 2, 3, 1, '#5e4426'); for (let q = 0; q < 10; q++) R(x + 21 - q * 2, ty + 14 + q * 2, 3, 1, '#4a3520');
        R(x, ty, 24, 12, shade(W.c, 0.88)); for (let q = 0; q < 3; q++) R(x, ty + 3 + q * 4, 24, 1, W.d); R(x, ty, 24, 1, W.l); R(x + 12 + (b % 2) * 5, ty + 1, 1, 11, W.d); if (b === n - 1) R(x + 22, ty, 2, 34, '#4a3520');
        if (E.games) for (let q = 0; q < 3; q++) { if ((b * 3 + q) % 5 === 0) continue; const up = Math.sin(T * 3 + b * 1.3 + q) > 0.5 ? 1 : 0, hx = x + 3 + q * 7; R(hx, ty - 4 - up, 3, 3, TOWN_SKINS[(b + q) % 4]); R(hx - 1, ty - 1 - up, 5, 2 + up, TOWN_TUNICS[(b * 3 + q) % 9]); } }
      for (let x = 30; x < 560; x += 6) { const hgt = 40 + ((x * 7) % 5) - (x % 18 === 0 ? 4 : 0), c = (x / 6) % 3 ? W.c : shade(W.c, 0.9); R(x, 124 - hgt, 6, hgt, c); R(x, 124 - hgt, 1, hgt, W.l); R(x + 5, 124 - hgt, 1, hgt, W.d); R(x + 1, 124 - hgt - 2, 4, 2, c); R(x + 2, 124 - hgt - 4, 2, 2, c); if ((x * 13) % 7 === 0) R(x + 2, 124 - hgt + 12 + (x % 11), 2, 3, W.d); }
      R(30, 96, 530, 3, W.d); R(30, 96, 530, 1, W.l); R(30, 112, 530, 3, W.d); R(30, 112, 530, 1, W.l);      // the rails the logs are pegged to
      if (sunlit) for (let x = 30; x < 560; x += 6) { const hgt = 40 + ((x * 7) % 5) - (x % 18 === 0 ? 4 : 0); R(x + 2, 120 - hgt, 2, 1, 'rgba(255,240,200,.55)'); R(x + (sceneSun > 0 ? 1 : 4), 122 - hgt, 1, 3, 'rgba(255,240,200,.3)'); }      // the sun on the point of every log, and down the side of it that faces the sun
    }
    for (let r = 0; r < (t === 0 ? 0 : rows); r++) {
      const y = 124 - (r + 1) * 26, inset = r * 8;
      R(30 + inset, y, 530 - inset * 2, 26, r % 2 ? shade(W.c, 0.94) : W.c); R(30 + inset, y, 530 - inset * 2, 2, W.l); R(30 + inset, y + 24, 530 - inset * 2, 2, W.d);
      for (let x = 46 + inset; x < 546 - inset; x += 30) { R(x, y + 8, 16, 18, '#1c1410'); R(x + 2, y + 6, 12, 2, '#1c1410'); R(x + 4, y + 4, 8, 2, '#1c1410'); R(x - 3, y + 4, 2, 22, W.d); }
    }
    const top = t === 0 ? 58 : 124 - rows * 26;
    if (sunlit && t > 0) R(30 + (rows - 1) * 8, top, 530 - (rows - 1) * 16, 1, 'rgba(255,248,224,.5)');      // (and along the top of a wall of stone)
    // after dark, while the place is open, there is fire inside it, and the glow of it stands over the wall: more of it on a night of games
    if (!shut && E.night > 0.5) for (const [x, rr] of [[150, 30], [440, 30], [295, 22]]) E.glow(x, top + 2, rr + (E.games ? 10 : 0) + (Math.sin(T * 6 + x) > 0.4 ? 1 : 0));
    // On a day of games it can be told from the street what is going on inside. A line of pennants is strung from pole to
    // pole along the top; by day and in the dry the dust of the sand stands over the wall, drifting off downwind; and every
    // so often the place roars, and what the benches throw up shows over the top for a moment: caps, cushions, flowers.
    if (E.games) { const c = E.ctx(), g = E.wx.gust || 0;
      for (let i = 0; i < 6; i++) for (let q = 1; q < 12; q++) { const x = 71 + i * 75 + q * 6, sag = Math.round(Math.sin(q / 12 * Math.PI) * 5), y = top - 11 + sag, fl = Math.sin(T * 5 + x * 0.3) > 0 ? 1 : 0; R(x - 3, y - (q === 1 ? 1 : 0), 6, 1, '#3a2a1c'); R(x, y + 1, 3, 2 + fl, ['#c23b2e', '#e3b04a', '#2f6db8', '#f1ead8'][(i * 3 + q) % 4]); R(x + 1, y + 3 + fl, 1, 1, ['#c23b2e', '#e3b04a', '#2f6db8', '#f1ead8'][(i * 3 + q) % 4]); }
      if (E.night < 0.5 && !(E.wx.rain > 0.3) && !(E.snow > 0.3)) { for (let i = 0; i < 11; i++) { const p = (T * 0.16 + i * 0.091) % 1, x = 120 + (i * 97) % 350 + Math.round(Math.sin(T * 0.4 + i) * 4 + p * (10 + g * 60)), y = top - 1 - Math.round(p * 20), s = 7 + Math.round(p * 9);
          c.globalAlpha = 0.42 * (1 - p) * (p < 0.15 ? p / 0.15 : 1); R(x, y - 3, s, 4, '#ead9ae'); R(x + 2, y - 5, s - 4, 2, '#f2e6c4'); } c.globalAlpha = 1; }
      { const rp = ((T + 3) % 11) / 1.5; if (rp < 1) { const up = Math.sin(rp * Math.PI); for (let i = 0; i < 16; i++) { const x = 60 + (i * 131) % 470 + Math.round((rp - 0.5) * ((i % 5) - 2) * 6), y = top - 3 - Math.round(up * (5 + (i * 7) % 9)); R(x, y, 2, 1 + (i % 2), ['#c23b2e', '#f1ead8', '#e3b04a', '#8a9a5a', '#e8a0a0'][i % 5]); } } } }
    if (E.games && t > 0) for (let r = 1; r < rows; r++) { const y = 124 - (r + 1) * 26, inset = r * 8; let n = 0;      // the town in the upper arches, on its feet
      for (let x = 46 + inset; x < 546 - inset; x += 30, n++) { if ((n * 7 + r * 3) % 4 === 0) continue; const up = Math.sin(T * 3 + n * 1.3 + r) > 0.5 ? 1 : 0;
        R(x + 3, y + 17 - up, 3, 3, TOWN_SKINS[(n + r) % 4]); R(x + 2, y + 20 - up, 5, 6 + up, TOWN_TUNICS[(n * 3 + r) % 9]); R(x + 9, y + 18, 3, 3, TOWN_SKINS[(n + r + 1) % 4]); R(x + 8, y + 21, 5, 5, TOWN_TUNICS[(n * 5 + r + 2) % 9]); } }
    for (let i = 0; i < 7; i++) { const x = 70 + i * 75; R(x, top - 14, 1, 14, '#5a4326'); if (shut) { R(x + 1, top - 13, 1, 7, imperial ? '#7a3a8e' : '#8a7a5a'); continue; } const fc = imperial ? (i % 2 ? '#e8b545' : '#7a3a8e') : ['#8a2a20', '#c9a21e', '#2f6db8'][i % 3], fy = top - 14 + (Math.sin(T * 4 + i) > 0 ? 0 : 1), g = E.wx.gust || 0;
      if (g < 0.02) R(x + 1, fy, 7, 4, fc); else { const L = 7 + Math.round(g * 3); for (let q = 0; q < L; q++) R(x + 1 + q, fy + Math.round(Math.sin(T * 10 - q * 0.9 + i * 1.7) * g * 1.7 * (q / L)), 1, 4, fc); } }      // (in a wind a flag stands out longer, and a wave runs down it from the pole)
    // the gate: a gatehouse, wider and taller than any arch of the wall. Of logs at the village pits, two towers of them
    // with a beam between; of stone anywhere greater, two piers under an attic with its panel for the name. The way in
    // goes back dark under the seats to the light on the sand at the far end of it, and the grating is drawn up over it.
    const g0 = t === 0 ? 84 : 86, sand = E.night > 0.5 ? '#3a3640' : E.games ? '#e0c48a' : '#b89a66';
    if (t === 0) { for (const x0 of [248, 328]) { for (let x = x0; x < x0 + 14; x += 7) { const h = 62 + ((x * 3) % 4); R(x, 124 - h, 7, h, (x / 7) % 2 ? W.c : shade(W.c, 0.9)); R(x, 124 - h, 1, h, W.l); R(x + 6, 124 - h, 1, h, W.d); R(x + 1, 122 - h, 5, 2, W.c); R(x + 2, 120 - h, 3, 2, W.c); } R(x0 - 1, 80, 16, 2, W.d); R(x0 - 1, 100, 16, 2, W.d); R(x0 - 1, 116, 16, 2, W.d); } R(244, 76, 102, 8, W.d); R(244, 76, 102, 1, W.l); R(244, 83, 102, 1, '#3a2a1c'); }
    else { R(246, 64, 98, 60, W.c); R(246, 64, 98, 14, shade(W.c, 1.06)); R(244, 62, 102, 3, W.l); R(244, 76, 102, 2, W.d);
      for (const x0 of [248, 330]) { R(x0, 78, 12, 46, W.l); R(x0 + 9, 78, 3, 46, W.c); R(x0 + 3, 80, 1, 42, shade(W.l, 1.06)); R(x0 - 2, 78, 16, 3, W.l); R(x0 - 2, 81, 16, 1, W.d); R(x0 - 2, 120, 16, 4, W.c); } }
    // toward evening the sun is gold on the gate: on the attic and the piers of a stone one and along the top course of
    // the wall, or on the two towers of the pits; and down whichever corner faces it, brighter
    if (sunlit && sceneLow > 0.3) { const a = (sceneLow - 0.3) * 0.5, gold = `rgba(255,196,110,${a.toFixed(3)})`, pale = `rgba(255,226,170,${(a * 0.9).toFixed(3)})`;
      if (t === 0) for (const x0 of [248, 328]) { R(x0, 62, 14, 62, gold); R(sceneSun > 0 ? x0 : x0 + 12, 62, 2, 62, pale); }
      else { R(246, 64, 98, 12, gold); for (const x0 of [248, 330]) R(x0, 78, 12, 46, `rgba(255,196,110,${(a * 0.7).toFixed(3)})`); R(sceneSun > 0 ? 246 : 342, 64, 2, 60, pale); R(30 + (rows - 1) * 8, top, 530 - (rows - 1) * 16, 26, `rgba(255,196,110,${(a * 0.4).toFixed(3)})`); } }
    R(262, g0 + (t ? 8 : 0), 66, 124 - g0 - (t ? 8 : 0), '#120c0a'); if (t) { R(266, g0 + 4, 58, 4, '#120c0a'); R(272, g0 + 1, 46, 3, '#120c0a'); R(280, g0 - 1, 30, 2, '#120c0a'); }
    if (!shut) { R(272, 96, 46, 28, '#1c1410'); R(280, 102, 30, 22, '#2a1e16'); R(286, 108, 18, 16, sand); R(286, 108, 18, 2, shade(sand, 0.7)); R(286, 120, 18, 4, shade(sand, 1.08)); R(272, 96, 1, 28, '#0c0806'); R(317, 96, 1, 28, '#0c0806');
      if (E.games) { R(292, 113, 2, 7, '#3a2a1c'); R(298, 114, 2, 6, '#3a2a1c'); }      // (somebody already out on it)
      R(262, g0 + (t ? 9 : 2), 66, 1, '#55504a'); for (let x = 266; x < 328; x += 7) { R(x, g0 + (t ? 6 : 0), 2, 9, '#3a342e'); R(x, g0 + (t ? 15 : 9), 2, 1, '#8d9094'); } }
    else {                                                 // shut for the month: the doors closed, a beam across them, and a chain
      R(262, g0 + (t ? 8 : 0), 66, 124 - g0 - (t ? 8 : 0), '#5e4426'); for (let i = 0; i < 11; i++) R(262 + i * 6, g0 + (t ? 8 : 0), 1, 124 - g0 - (t ? 8 : 0), i % 2 ? '#4a3520' : '#6b4f2c'); R(294, g0 + (t ? 8 : 0), 2, 124 - g0 - (t ? 8 : 0), '#2a1c14');
      R(262, 98, 66, 2, '#3a3a40'); R(262, 118, 66, 2, '#3a3a40'); for (let i = 0; i < 8; i++) { R(266 + i * 8, 98, 2, 2, '#8d9094'); R(266 + i * 8, 118, 2, 2, '#8d9094'); }
      R(258, 107, 74, 5, '#7a5a34'); R(258, 107, 74, 1, '#a8834a'); R(258, 111, 74, 1, '#4a3520'); R(256, 105, 3, 9, '#3a3a40'); R(331, 105, 3, 9, '#3a3a40');
      for (let i = 0; i < 5; i++) R(288 + i * 3, 112 + (i % 2), 2, 2, '#8d9094'); R(293, 114, 4, 5, '#c9a21e'); R(294, 113, 2, 1, '#8d9094');
    }
    if (t === 0) {       // an ox skull nailed to the beam over the way in: the horns out and up from a broad brow, the sockets wide apart, and the long nose hanging down over the beam
      const bone = '#e8e2d2', boneD = '#c4bca6', horn = '#d2c8aa', hole = '#1c1410';
      // (the sign of the place hangs just above it: so the horns go out level from the brow and turn up only at their tips, and the nose hangs down into the gateway)
      R(283, 77, 7, 2, horn); R(282, 76, 3, 2, horn); R(282, 76, 1, 1, '#8a7a5a'); R(284, 79, 5, 1, boneD);
      R(300, 77, 7, 2, horn); R(305, 76, 3, 2, horn); R(307, 76, 1, 1, '#8a7a5a'); R(301, 79, 5, 1, boneD);
      R(290, 76, 10, 1, '#f4efe2'); R(289, 77, 12, 5, bone); R(290, 82, 10, 3, bone); R(292, 85, 6, 4, bone); R(293, 89, 4, 2, bone);
      R(294, 78, 2, 9, '#f4efe2'); R(289, 81, 1, 1, boneD); R(300, 81, 1, 1, boneD); R(299, 82, 1, 3, boneD); R(297, 85, 1, 4, boneD); R(296, 89, 1, 2, boneD);
      R(290, 79, 3, 2, hole); R(297, 79, 3, 2, hole); R(291, 81, 1, 1, hole); R(298, 81, 1, 1, hole); R(293, 89, 1, 1, hole); R(295, 89, 1, 1, hole); R(294, 77, 1, 1, '#4a4a4e'); }
    if (imperial) {                                       // the Emperor's colours down the gate and along the wall, and gold on the cornice
      R(30, top, 530, 2, '#e8b545'); R(244, 76, 102, 2, '#e8b545'); R(244, 62, 102, 3, '#e8b545'); R(244, 62, 102, 1, '#fff0b0');
      for (const x of [224, 350, 120, 454]) { const w = Math.sin(T * 2.4 + x) > 0 ? 1 : 0, sw = sceneSwing(T, x, E.wx.gust || 0, 0.17), C = (x2, y2, w2, h2, c2) => sceneCloth(E.ctx(), x2, y2, w2, h2, c2, sw, top + 7);      // (long heavy cloth: in a wind its foot swings out from the wall)
        R(x, top + 6, 16, 1, '#5a4326'); C(x + 1, top + 7, 14, 40 + w, '#7a3a8e'); C(x + 1, top + 7, 14, 2, '#9a5aaa'); C(x + 1, top + 7, 2, 40 + w, '#5a2a6a'); C(x + 5, top + 18, 6, 6, '#e8b545'); C(x + 3, top + 20, 10, 2, '#e8b545'); C(x + 1, top + 45 + w, 14, 2, '#e8b545'); }
      R(288, 124, 14, 30, '#7a3a8e'); R(288, 124, 1, 30, '#e8b545'); R(301, 124, 1, 30, '#e8b545');
    }
    // the notice of the games: a board on two posts by the gate, with what is written on it painted there
    const notice = (text, gold) => { R(376, 96, 2, 28, '#5e4426'); R(426, 96, 2, 28, '#5e4426'); R(372, 122, 10, 2, 'rgba(0,0,0,.2)'); R(422, 122, 10, 2, 'rgba(0,0,0,.2)'); E.sign(402, 106, text, gold); };
    // the colours on the gate: the school's at one side of it, and at the other the house it meets next (on a day of
    // games), or the house that likes it least
    { const nextB = (G.bouts || []).find(b => !b.done && HOUSES.some(h => h.name === b.house || h.id === b.house)), grudge = (G.houses || []).slice().sort((a, b) => (b.grudge || 0) - (a.grudge || 0))[0];
      const H = nextB ? HOUSES.find(h => h.name === nextB.house || h.id === nextB.house) : grudge ? houseDef(grudge.id) : null;
      const hang = (x, c, cd, mark) => { const sw = sceneSwing(T, x, E.wx.gust || 0, 0.15), C = (x2, y2, w2, h2, c2) => sceneCloth(E.ctx(), x2, y2, w2, h2, c2, sw, 88); R(x - 1, 87, 10, 1, '#3a2a1c'); C(x, 88, 8, 24, c); C(x, 88, 1, 24, cd); C(x + 7, 88, 1, 24, cd); C(x, 110, 8, 2, cd); C(x + 2, 95, 4, 4, mark); C(x + 3, 93, 2, 8, mark); };
      if (!shut) { hang(251, '#a8261c', '#7a1a14', '#e8b545'); if (H) hang(331, H.col, H.colD || shade(H.col, 0.6), '#f1ead8'); } }
    // The way out. When a man of the school has won here this week there is a garland on its colours at the gate: a wreath
    // at the head of the cloth and a string of leaves and flowers looped down either side of it.
    const wonHere = !shut && (G.bouts || []).some(b => b.done && b.res && b.res.win), deadHere = (G.bouts || []).some(b => b.done && (b.death || (b.res && b.res.dead && b.res.dead.length)));
    if (wonHere) { E.wreath(255, 91, '#6f8f48'); for (let q = 0; q < 6; q++) { const gy = 96 + q * 3, in2 = q < 3 ? q : 5 - q; R(250 - in2 + 1, gy, 2, 2, q % 2 ? '#5d7f3f' : '#6f8f48'); R(258 + in2 - 1, gy, 2, 2, q % 2 ? '#6f8f48' : '#5d7f3f'); if (q % 2) { R(250 - in2 + 1, gy, 1, 1, '#e8a0a0'); R(259 + in2 - 1, gy + 1, 1, 1, '#f2e6a0'); } } }
    // And there is a small door in the wall, toward the end of it, that the crowd does not use: iron-bound, with a lamp
    // over it. It is the door the dead are carried out by (the bearers and what they carry: below).
    R(523, 97, 16, 27, t === 0 ? '#3a2a1c' : W.d); R(525, 99, 12, 25, '#2a1c14'); for (let q = 0; q < 3; q++) R(525 + q * 4, 99, 1, 25, '#3a2a1c'); R(525, 104, 12, 1, '#55504a'); R(525, 116, 12, 1, '#55504a'); R(534, 110, 2, 2, '#8d9094'); R(523, 96, 16, 1, t === 0 ? W.l : W.c);
    if (deadHere) { R(525, 99, 12, 25, '#120c0a'); R(535, 99, 3, 25, '#3a2a1c'); R(537, 99, 1, 25, '#55504a'); }      // (it stands open while they are at their work)
    R(530, 92, 1, 3, '#3a342e'); if (!shut) E.lamp(530, 95, 124);
    if (E.games) {
      for (let i = 0; i < 13; i++) { const bx = 250 + i * 7, by = (t ? 78 : 86) + Math.round(Math.sin(i / 12 * Math.PI) * 4); R(bx, by, 7, 1, '#3a2a1c'); sceneCloth(E.ctx(), bx + 1, by + 1, 5, 3 + (Math.sin(T * 5 + i) > 0 ? 1 : 0), ['#c23b2e', '#e3b04a', '#2f6db8'][i % 3], sceneSwing(T, bx, E.wx.gust || 0, 0.9), by + 1); }      // (and blown out sideways from its cord when there is a wind)
      for (let i = 0; i < 12; i++) E.P(330 + i * 17 + (i % 2) * 3, 150 + (i % 3) * 8, -1, townsman(i));          // the queue
      E.P(250, 156, 1, { tunic: '#e3b04a', hair: '#2a1c14', apron: '#f1ead8', item: 'ladle' });                  // someone selling hot sausage to it
      // (and his grill beside him: an iron trough of coals on four legs with the sausages over it, the smoke of it going up
      // and off downwind, and a jar of something to wash them down with at its foot)
      E.at(157, () => { const c = E.ctx(), g = E.wx.gust || 0; R(259, 156, 14, 2, 'rgba(0,0,0,.2)'); R(260, 147, 1, 10, '#2a2420'); R(271, 147, 1, 10, '#2a2420'); R(259, 144, 14, 4, '#3a342e'); R(259, 144, 14, 1, '#5a524a'); R(260, 145, 12, 1, Math.sin(T * 9) > 0 ? '#f5a03a' : '#d9742a');
        for (let q = 0; q < 4; q++) { R(261 + q * 3, 143, 2, 1, '#7a3a24'); R(261 + q * 3, 142, 2, 1, '#a8553a'); } R(275, 151, 4, 6, '#b5653a'); R(275, 151, 4, 1, '#d98a5a'); R(276, 149, 2, 2, '#b5653a');
        if (!(E.wx.rain > 0.5)) { for (let q = 0; q < 6; q++) { const p = (T * 0.35 + q / 6) % 1, x = 264 + Math.round(p * p * (6 + g * 50) + Math.sin(T * 1.3 + q * 2) * 2), y = 141 - Math.round(p * 30); c.globalAlpha = 0.55 * (1 - p); R(x, y, 3 + Math.round(p * 5), 2 + Math.round(p * 3), '#e8e4dc'); } c.globalAlpha = 1; }
        if (E.night > 0.4) E.glow(266, 146, 9); });
      [[114, 142], [104, 148], [111, 156]].forEach(([x, y], i) => E.P(x, y, 1, Object.assign(townsman(i + 13), { item: i === 1 ? null : 'bag' })));      // and men with their money at the bookmakers' table
      notice('GAMES THIS WEEK', true);
    } else {
      // nobody sweeps the street or whitewashes a wall in the rain or after dark: the ladder and the pail are left where they stand. As the light
      // goes the sweeper shoulders his broom and goes off down the street, and the other comes down his ladder and goes the other way.
      const dry = !(E.wx.rain > 0.3), going = (limit, x) => typeof landGo === 'function' ? landGo(E, E.night, limit, x) : { k: E.night < limit ? 0 : 1, out: true }, goS = going(0.6, 410), goW = going(0.59, 0), atWork = dry && !goW.k;
      if (dry && goS.k < 1) E.P(Math.round(410 - 444 * goS.k), 156, goS.k && goS.out ? -1 : 1, goS.k ? { tunic: '#8a8a8a', hair: '#6a6a6a', item: 'broom', moving: true, walk: T * 8 } : { tunic: '#8a8a8a', hair: '#6a6a6a', item: 'broom', sweep: Math.sin(T * 3) > 0 });
      if (shut) { const lx = 40, lh = t === 0 ? 30 : 44, dab = atWork && Math.sin(T * 2.2) > 0 ? 1 : 0;
        R(lx + 12, 124 - lh - 8, 20, 16, 'rgba(255,250,235,.16)'); R(lx + 14, 124 - lh - 6, 12 + dab * 3, 10, 'rgba(255,250,235,.14)');      // the patch he has done
        R(lx, 124 - lh, 2, lh, '#6b4f2c'); R(lx + 8, 124 - lh, 2, lh, '#6b4f2c'); for (let q = 4; q < lh; q += 6) R(lx, 124 - q, 10, 1, '#8a6a3a');
        if (atWork) { E.P(lx + 5, 124 - lh + 20, 1, { tunic: '#c9b48a', hair: '#2a1c14', skin: TOWN_SKINS[1], item: 'bucket' }); R(lx + 12, 124 - lh - 2 - dab * 3, 2, 5, '#f4f0e4'); }
        else if (dry && goW.k < 1) { const dn = Math.min(1, goW.k / 0.25), on = Math.max(0, (goW.k - 0.25) / 0.75); E.P(Math.round(lx + 5 + (626 - lx) * on), Math.round(144 - lh + (lh - 18) * dn), on && !goW.out ? -1 : 1, { tunic: '#c9b48a', hair: '#2a1c14', skin: TOWN_SKINS[1], item: 'bucket', moving: on > 0, walk: T * 8 }); }
        R(lx + 16, 118, 6, 6, '#7a5a34'); R(lx + 16, 118, 6, 1, '#f4f0e4'); }
      for (let i = 0; i < 3; i++) E.walker(i, 164 + i * 8, i % 2 ? -13 : 16, townsman(i + 4));
      // who else is here in a week without games, by day and in the dry, while the place is open: a man laying a wager, two talking
      // over the card, a hawker with his basket going up and down, more at the token seller as the games come near, and now
      // and then a fighter brought in between two guards, along the street and up to the gate
      if (!shut && dry && E.night < 0.5) { const near = daysToGames();
        E.P(114, 142, 1, Object.assign(townsman(13), { item: 'bag' })); E.P(56, 158, 1, townsman(9)); E.P(67, 158, -1, townsman(10));
        E.walker(5, 160, 9, { tunic: '#c9803a', hair: '#2a1c14', apron: '#f1ead8', item: 'basket' });
        for (let i = 0; i < (near <= 1 ? 4 : near <= 2 ? 2 : 0); i++) E.P(443 - i, 130 + i * 9, 1, townsman(i + 15));
        const d = (T % 70) / 22 * 337; if (d < 361) { const at = q => { const e = Math.max(0, d - q); return e < 292 ? [Math.round(-30 + e), Math.round(178 - e * 10 / 292)] : [Math.round(262 + 28 * Math.min(1, (e - 292) / 45)), Math.round(168 - 35 * Math.min(1, (e - 292) / 45))]; };
          [[0, { tunic: '#7a2a20', hair: '#8d9094', item: 'staff' }], [12, { tunic: '#8a6a4a', hair: '#2a1c14', skin: TOWN_SKINS[2] }], [24, { tunic: '#7a2a20', hair: '#8d9094', item: 'staff' }]].forEach(([q, o]) => { if (d - q >= 337) return; const [x, y] = at(q); E.P(x, y, 1, Object.assign(o, { moving: true, walk: T * 8 })); }); } }
      const dg = daysToGames(); notice(`${shut ? 'SHUT: ' : ''}GAMES IN ${dg} WEEK${dg === 1 ? '' : 'S'}`);
    }
    // After a bout to the death, or one a man did not come back from, two bearers bring the stretcher out of that door
    // by day: down past the rail, and off along the street with it between them, a cloth over what is on it. Then the
    // door is a while without them, and they come again.
    if (deadHere && E.night < 0.6) { const cyc = ((T + 11) % 52) / 30;
      if (cyc < 1) { const down = Math.min(1, cyc / 0.12), on = Math.max(0, (cyc - 0.12) / 0.88), sx = Math.round(531 - 590 * on), sy = Math.round(128 + 44 * down), look = { tunic: '#4a4038', hair: '#1c1410', skin: TOWN_SKINS[1], moving: true, walk: T * 7 };
        E.P(sx - 11, sy, -1, look); E.P(sx + 11, sy, -1, Object.assign({}, look, { skin: TOWN_SKINS[3], walk: T * 7 + 2 }));
        E.at(sy + 0.2, () => { const bob = Math.sin(T * 7) > 0 ? 1 : 0; R(sx - 12, sy - 17 - bob, 24, 1, '#5e4426'); R(sx - 8, sy - 20 - bob, 16, 3, '#d8cfb8'); R(sx - 8, sy - 20 - bob, 16, 1, '#efe8d4'); R(sx - 6, sy - 21 - bob, 4, 1, '#efe8d4'); R(sx + 4, sy - 21 - bob, 3, 1, '#d8cfb8'); R(sx - 8, sy - 17 - bob, 16, 2, '#b8ad94'); R(sx - 2, sy - 19 - bob, 3, 1, '#8a3424'); R(sx + 7, sy - 16 - bob, 1, 2, '#c9966c'); }); } }
    // The beasts' side. When there are beasts on the card (a hunt among the week's bouts, or the festival of the hunt a
    // week off) the cart they came in is drawn up at the end of the street: a cage of bars on a low bed, straw on its
    // floor and under it, its pole down on the ground, and the handler by it with his prod and a pail. Whatever is still
    // to be loosed walks up and down behind the bars, and lies down after dark; when the last of them has gone to the
    // sand the cage stands empty with its door swung open.
    { const hunts = (G.bouts || []).filter(b => b.hunt), wait = hunts.find(b => !b.done), soon = !hunts.length && G.festival && G.festival.type === 'hunt' && G.festival.day - G.day >= 0 && G.festival.day - G.day <= 1;
      if (hunts.length || soon) { const kind = wait && wait.enemies && wait.enemies[0] ? wait.enemies[0].cls : soon ? 'lion' : null, fy = 183;
        E.at(fy, () => { const B = { lion: ['#c9973f', '#8a5a24', 15, 7], bear: ['#7a5636', '#553a24', 16, 9], boar: ['#8a7460', '#5e4e40', 13, 7], wolf: ['#7a7a80', '#55555c', 13, 6] }[kind] || null;
          R(10, fy - 1, 62, 3, 'rgba(0,0,0,.22)'); for (let q = 0; q < 9; q++) R(12 + (q * 23) % 54, fy - (q % 2), 3, 1, q % 3 ? '#d9c070' : '#b89a4a');
          R(16, 153, 50, 19, 'rgba(18,12,8,.5)');                                  // the dark inside it
          for (let q = 0; q < 12; q++) R(17 + (q * 13) % 46, 170 + (q % 2), 3, 1, q % 3 ? '#d9c070' : '#e6d088');      // straw on its floor
          if (B) { const [bc, bd, bw, bh] = B, asleep = E.night > 0.5, ph = (T * 0.22) % 2, f = asleep ? 0.3 : ph < 1 ? ph : 2 - ph, d = asleep ? 1 : ph < 1 ? 1 : -1, bx = Math.round(19 + f * (44 - bw)), by = 171, st = !asleep && Math.sin(T * 6) > 0 ? 1 : 0, low = asleep ? 3 : 0;
            const P = (x, y, w, h, col) => R(d > 0 ? bx + x : bx + bw - x - w, y, w, h, col);
            P(0, by - bh - 3 + low, bw, bh - low, bc); P(0, by - bh - 3 + low, bw, 1, bd); if (!asleep) { P(1, by - 4, 2, 4 - st, bd); P(4, by - 4, 2, 3 + st, bc); P(bw - 5, by - 4, 2, 3 + st, bc); P(bw - 2, by - 4, 2, 4 - st, bd); }
            P(bw - 1, by - bh - 4 + low * 2, 5, 5, bc); P(bw + 3, by - bh - 2 + low * 2, 2, 2, bd); P(bw, by - bh - 5 + low * 2, 1, 1, bd); P(bw + 2, by - bh - 5 + low * 2, 1, 1, bd); P(bw + 2, by - bh - 3 + low * 2, 1, 1, asleep ? bd : '#1c1410');
            if (kind === 'lion') { P(bw - 3, by - bh - 5 + low, 4, bh, bd); P(-3, by - bh - 1 + low, 3, 1, bc); P(-4, by - bh + low, 1, 2, bd); } else if (kind === 'boar') { P(bw + 4, by - bh + low * 2, 1, 2, '#e8e2d2'); P(2, by - bh - 4 + low, bw - 5, 1, bd); } else if (kind === 'wolf') P(-3, by - bh - 2 + low, 3, 2, bd); else P(-1, by - bh - 1 + low, 1, 2, bd);
            if (asleep) P(bw + 2, by - bh - 3 + low * 2, 1, 1, bd); else if (E.night > 0.3) P(bw + 2, by - bh - 3, 1, 1, '#ffe89a'); }
          R(14, 150, 54, 3, '#4a3520'); R(14, 150, 54, 1, '#6b4f2c'); for (let x = 16; x < 66; x += 4) { R(x, 153, 1, 19, '#3a342e'); if (x % 8 === 0) R(x, 153, 1, 1, '#8d9094'); } R(14, 150, 2, 23, '#4a3520'); R(66, 150, 2, 23, '#3a2a1c'); R(14, 161, 54, 1, '#3a342e');
          if (!wait && hunts.length) { R(68, 152, 9, 20, 'rgba(18,12,8,.25)'); for (let x = 70; x < 78; x += 3) R(x, 152, 1, 20, '#3a342e'); R(68, 152, 10, 1, '#4a3520'); R(68, 171, 10, 1, '#4a3520'); }      // (its door, swung open on nothing)
          else { R(60, 159, 4, 4, '#8d9094'); R(61, 160, 2, 2, '#3a3a40'); }                                                                        // (or shut, on its lock)
          R(10, 172, 62, 3, '#6b4f2c'); R(10, 172, 62, 1, '#94703f'); R(10, 174, 62, 1, '#4a3520');
          for (const wx0 of [22, 58]) { R(wx0 - 4, 174, 9, 9, '#3a2a1c'); R(wx0 - 5, 176, 11, 5, '#3a2a1c'); R(wx0 - 3, 175, 7, 7, '#7a5a34'); R(wx0, 175, 1, 7, '#3a2a1c'); R(wx0 - 3, 178, 7, 1, '#3a2a1c'); R(wx0 - 1, 177, 3, 3, '#8d9094'); }
          for (let q = 0; q < 12; q++) R(72 + q, 173 + Math.round(q * 0.75), 2, 1, '#6b4f2c');                                                    // its pole, down on the ground
          R(88, 179, 5, 4, '#6b4f2c'); R(88, 179, 5, 1, '#8d9094'); R(89, 180, 3, 1, '#7a2a1c'); });                                                // and the pail the meat comes in
        if (E.night < 0.6) E.P(98, 178, -1, { tunic: '#6a4a2a', hair: '#1c1410', skin: TOWN_SKINS[2], item: 'staff' });
        E.sign(40, 144, kind ? `${BEASTS[kind].name.toUpperCase()} FOR THE HUNT` : 'THE BEASTS ARE LOOSED'); } }
    E.shade(30, 124, 530);
    // the edge of that shadow is the top of the wall: toothed with the points of the logs at the pits, and longer before the gate, which stands taller
    if (sunlit) { const len = 3 + Math.round(E.sky.shadow.len * 0.9), dx = sceneSun * Math.round(len * (0.5 + sceneLow * 1.4)), col = 'rgba(40,24,8,.14)';
      if (t === 0) for (let x = 30; x < 560; x += 6) { R(x + dx + 1, 124 + len, 4, 1, col); R(x + dx + 2, 125 + len, 2, 1, col); }
      for (let k = 0, more = Math.max(2, Math.round(len * 0.6)); k < more; k++) R(244 + Math.round(dx * (len + k) / len) + (t === 0 ? 0 : k), 124 + len + k, 102 - (t === 0 ? 0 : k * 2), 1, col); }
    // old notices of games gone by, pasted to the wall and coming away from it: a corner of each lifts in a wind
    for (const [x, y, c] of [[185, 100, '#a8261c'], [215, 98, '#2f6db8'], [515, 100, '#a8261c']]) { const lift = (E.wx.gust || 0) > 0.02 && Math.sin(T * 9 + x) > 0 ? 1 : 0; R(x, y, 8, 10, '#d8cfb8'); R(x, y, 8, 1, '#efe8d4'); R(x + 1, y + 2, 6, 2, c); R(x + 1, y + 5, 5, 1, '#6b573c'); R(x + 1, y + 7, 4, 1, '#6b573c'); R(x + 6 - lift, y + 8 - lift, 2 + lift, 2 + lift, shade(W.c, 0.8)); R(x + 5 - lift, y + 8 - lift, 1, 2 + lift, '#b8ab94'); }
    // the sand of the last games, raked out through the gate and left in a heap by the wall, dark where it was bled on, with the rake leant by it
    R(211, 124, 20, 2, 'rgba(0,0,0,.18)'); R(212, 121, 18, 4, '#c9ab74'); R(214, 119, 13, 2, '#c9ab74'); R(217, 117, 7, 2, '#d6ba84'); R(214, 119, 9, 1, '#d6ba84'); R(216, 121, 4, 2, '#7a2a1c'); R(222, 119, 3, 1, '#8a3424'); R(225, 122, 3, 1, '#7a2a1c'); R(219, 123, 2, 1, '#8a3424');
    R(229, 103, 1, 21, '#6b4f2c'); R(227, 102, 5, 1, '#4a3520'); R(227, 103, 1, 2, '#4a3520'); R(229, 103, 1, 2, '#4a3520'); R(231, 103, 1, 2, '#4a3520');
    // boys at the wall where there is a way to see in: a gap between two logs of the pits, the dark of an arch anywhere greater; one of them up on his toes
    if (!shut && E.night < 0.5) { const bx = t === 0 ? 54 : 48, tip = Math.sin(T * 1.3) > 0.3 ? 1 : 0; if (t === 0) R(bx + 5, 98, 2, 26, '#1c1410');
      const boy = (x, h, c, sk) => { R(x - 1, 124, 6, 1, 'rgba(0,0,0,.2)'); R(x, 124 - h, 4, 3, '#3a2a1c'); R(x - 1, 127 - h, 6, h - 6, c); R(x - 1, 127 - h, 1, h - 6, shade(c, 0.75)); R(x, 121, 1, 3, sk); R(x + 3, 121, 1, 3, sk); R(x - 2, 126 - h, 1, 3, sk); R(x + 5, 126 - h, 1, 3, sk); };
      boy(bx, 13 + tip, '#8a9a5a', TOWN_SKINS[1]); boy(bx + 9, 11, '#b86a4a', TOWN_SKINS[3]); }
    // a mule at the hitching rail by the street, its panniers on, and the trough it is watered at
    E.at(184, () => { const mx = 506, my = 184, nod = Math.sin(T * 0.7) > 0.6 ? 1 : 0, flick = Math.sin(T * 3.1) > 0.75 ? 1 : 0, coat = '#6b5a48', dk = '#4a3c30';
      R(496, 172, 2, 12, '#5e4426'); R(562, 172, 2, 12, '#5e4426'); R(494, 173, 72, 2, '#6b4f2c'); R(494, 173, 72, 1, '#94703f');
      R(538, 178, 22, 6, '#a39a84'); R(538, 178, 22, 1, '#c9c2ae'); R(540, 179, 18, 2, '#5a8aa8'); R(542 + (Math.floor(T * 1.5) % 3) * 5, 179, 3, 1, '#9ac0d6'); R(538, 184, 22, 1, 'rgba(0,0,0,.2)');
      R(mx + 3, my, 22, 2, 'rgba(0,0,0,.2)'); for (let q = 0; q < 5; q++) R(mx - 3 + q * 7, my - (q % 2), 3, 1, '#d8c070'); R(mx + 28, my - 1, 3, 2, '#4a3c24');
      R(mx + 7, my - 6, 2, 6, coat); R(mx + 10, my - 6, 2, 6, dk); R(mx + 17, my - 6, 2, 6, dk); R(mx + 20, my - 6, 2, 6, coat); for (const q of [7, 10, 17, 20]) R(mx + q, my - 1, 2, 1, '#2a2018');
      R(mx + 6, my - 13, 16, 7, coat); R(mx + 6, my - 13, 16, 1, dk); R(mx + 7, my - 7, 14, 1, '#8a7862'); R(mx + 22 + flick, my - 12, 1, 6, '#3a2e24');
      R(mx + 3, my - 16 + nod, 4, 6, coat); R(mx + 5, my - 16 + nod, 2, 4, '#3a2e24'); R(mx - 1, my - 17 + nod, 5, 4, coat); R(mx - 2, my - 15 + nod, 2, 3, '#b8a890'); R(mx + 1, my - 16 + nod, 1, 1, '#1c1410'); R(mx + 3, my - 20 + nod, 1, 3, dk); R(mx + 5, my - 19 + nod, 1, 2, dk);
      R(mx + 11, my - 15, 7, 7, '#8a6a3a'); R(mx + 11, my - 15, 7, 1, '#a8834a'); R(mx + 14, my - 8, 1, 2, '#3a2a1c'); R(mx - 2, my - 12, 1, 2, '#c9b48a'); R(mx - 2, my - 11, 3, 1, '#c9b48a'); });
    if (t >= 2) for (let x = 53; x < 540; x += 60) { if (x > 236 && x < 346) continue; const y = 124 - rows * 26 + 12, sc = imperial ? '#e8b545' : '#e8e2d2'; R(x, y + 6, 4, 10, sc); R(x + 1, y + 3, 2, 3, sc); R(x - 1, y + 16, 6, 2, imperial ? '#b6832c' : '#c9c2ae'); }      // statues in the upper arches of a great arena
    R(250, 124, 90, 3, '#b8a888'); R(250, 124, 90, 1, '#d0c4a4'); R(244, 127, 102, 3, '#a39a84'); R(244, 127, 102, 1, '#b8a888');                               // steps up to the gate
    // a brazier on its stand at either side of them: coals by day, and lit when the light goes or the games are on
    for (const x of [236, 354]) { E.at(134, () => { R(x - 6, 133, 13, 2, 'rgba(0,0,0,.22)'); R(x - 4, 116, 1, 18, '#3a342e'); R(x + 4, 116, 1, 18, '#3a342e'); R(x, 118, 1, 16, '#2a2420'); R(x - 5, 124, 11, 1, '#3a342e'); R(x - 6, 111, 13, 5, '#4a423a'); R(x - 6, 111, 13, 1, '#6a6058'); R(x - 5, 110, 11, 1, '#7a2414'); for (let i = 0; i < 4; i++) R(x - 4 + i * 3, 109, 2, 1, i % 2 ? '#2a1410' : '#c8421c'); if (E.games && E.night <= 0.4) E.flame(x, 109, 7, '#f08a3a'); }); E.lamp(x, 107, 134); }
    // the card, on a board by the wall. On a day of games, a line to a bout: the school's men in red against the
    // colour of the house they meet, as many a side as fight, a black mark where it is to the death, and a line through
    // a bout that is over. Any other week, the standing of the houses: each its colour, and a stroke for every bout it
    // has won here (pale) or lost (dark), the school's own at the head of them.
    { R(78, 94, 40, 30, '#4a3520'); R(80, 96, 36, 26, shut ? '#d8cfb8' : '#f1ead8'); R(76, 92, 44, 2, '#6b4f2c'); R(82, 124, 2, 4, '#4a3520'); R(112, 124, 2, 4, '#4a3520');
      if (!shut) { const live = E.games && (G.bouts || []).length, colOf = b => { const h = HOUSES.find(q => q.name === b.house || q.id === b.house); return h ? h.col : '#6b573c'; };
        if (live) G.bouts.slice(0, 5).forEach((b, i) => { const y = 98 + i * 5, n = Math.min(3, b.size || 1); for (let q = 0; q < n; q++) { R(95 - q * 4, y, 3, 3, '#a8261c'); R(100 + q * 4, y, 3, 3, colOf(b)); } R(98, y + 1, 1, 1, '#6b573c'); if (b.death) R(112, y, 2, 3, '#1c1310'); if (b.done) R(82, y + 1, 32, 1, '#3a2a1c'); });
        else { const rowsOf = [{ col: '#a8261c', w: (G.tally || {}).wins || 0, l: (G.tally || {}).losses || 0 }].concat((G.houses || []).slice(0, 4).map(h => ({ col: houseDef(h.id).col, w: h.won || 0, l: h.lost || 0 })));
          rowsOf.forEach((h, i) => { const y = 98 + i * 5; R(82, y, 4, 3, h.col); R(82, y, 4, 1, shade(h.col, 1.3)); const w = Math.min(8, h.w), l = Math.min(13 - w, h.l); for (let q = 0; q < w; q++) R(88 + q * 2, y, 1, 3, '#3a2a1c'); for (let q = 0; q < l; q++) R(88 + (w + q) * 2, y + 1, 1, 2, '#b8a888'); }); } } }
    // where the tokens are sold: a booth raised on two steps of stone, with a counter, a striped awning on posts over it and a
    // token painted on its front; the seller stands up in it behind the counter, and it is boarded up while the arena is shut
    R(444, 121, 50, 3, '#a39a84'); R(444, 121, 50, 1, '#b8ab94'); R(447, 118, 44, 3, '#b8ab94'); R(447, 118, 44, 1, '#d0c4a4');
    R(450, 76, 2, 42, '#5e4426'); R(486, 76, 2, 42, '#5e4426'); R(452, 82, 34, 26, shut ? '#5e4426' : '#2a1c14'); if (shut) { for (let i = 0; i < 6; i++) R(452 + i * 6, 82, 1, 26, '#4a3520'); R(452, 94, 34, 1, '#3a3a40'); } else { R(454, 86, 5, 1, '#e8e2d2'); R(454, 89, 7, 1, '#e8e2d2'); R(454, 92, 4, 1, '#e8e2d2'); R(479, 86, 4, 1, '#e8b545'); R(478, 89, 5, 1, '#e8b545'); R(480, 92, 3, 1, '#e8b545'); }
    for (let i = 0; i < 7; i++) { R(448 + i * 6, 74, 6, 7, i % 2 ? '#f1ead8' : '#b93a2e'); R(449 + i * 6, 81, 4, 1, i % 2 ? '#d8cfb8' : '#8a2a20'); } R(448, 74, 42, 1, 'rgba(255,255,255,.25)'); R(450, 82, 38, 2, 'rgba(0,0,0,.25)');
    E.eave(448, 42, 81); E.eave(76, 44, 93); if (!shut) E.eave(120, 48, 91); if (t > 0) { E.eave(244, 18, 78); E.eave(328, 18, 78); }      // where the rain comes off: the two awnings, the head of the card, and the cornice of a stone gate at either side of the way in
    if (!shut) E.P(469, 118, -1, { tunic: '#a8763a', hair: '#2a1c14' });
    E.at(119, () => { R(450, 107, 38, 11, '#7a5a34'); R(449, 106, 40, 2, '#94703f'); for (let i = 1; i < 6; i++) R(450 + i * 6, 108, 1, 10, '#5e4426'); R(465, 109, 8, 7, '#d8b890'); R(466, 108, 6, 9, '#d8b890'); R(467, 111, 4, 3, '#8a5a3a'); if (!shut) for (let i = 0; i < 4; i++) R(455 + i * 3, 104 + (i % 2), 2, 2, '#c98a5a'); });
    R(446, 84, 2, 1, '#3a342e'); R(446, 85, 1, 2, '#3a342e'); if (!shut) { E.lamp(446, 88, 121); if (E.night > 0.5) E.glow(469, 100, 16); }
    // the name of the place, on its gate: painted on a board between the towers of the pits, cut in the attic of a
    // greater one. (The Emperor's games are too long a name for either, and have a sign of their own in gold.)
    if (imperial) E.sign(295, Math.max(11, top - 20), 'THE GREAT ARENA: THE EMPEROR\'S GAMES', true);
    else { const name = TIERS[Math.min(3, t)].name.toUpperCase(), w = provTextW(name), x0 = 295 - Math.round(w / 2);
      if (t === 0) { R(x0 - 5, 63, w + 10, 12, '#2a1c14'); R(x0 - 4, 64, w + 8, 10, '#4a3520'); R(x0 - 4, 64, w + 8, 1, '#6b4f2c'); R(x0 - 3, 62, 1, 2, '#8d9094'); R(x0 + w + 2, 62, 1, 2, '#8d9094'); provText(E.ctx(), name, x0, 66, '#f2e6cc'); }
      else { R(x0 - 5, 65, w + 10, 10, shade(W.c, 0.86)); R(x0 - 5, 65, w + 10, 1, W.d); R(x0 - 5, 74, w + 10, 1, W.l); provText(E.ctx(), name, x0, 67, t >= 3 ? '#8a6a1e' : shade(W.d, 0.5)); } }
    if (G.fame >= FINAL_FAME && !G.won) {      // the eagle over the gate: the Emperor has sent for you
      R(294, 44, 2, 12, '#8a6230'); R(288, 38, 14, 6, '#e8b545'); R(284, 40, 4, 3, '#e8b545'); R(302, 40, 4, 3, '#e8b545'); R(293, 35, 4, 3, '#e8b545'); E.sign(295, Math.max(23, top - 32), 'THE EMPEROR SUMMONS YOU', true); }
    // the champion, in stone on his plinth; gilded if he is yours
    { const holder = typeof titleHolder === 'function' ? titleHolder() : null, yours = holder && G.title.house === null;
      E.stands(151, { deep: 25 });      R(166, 150, 64, 2, 'rgba(0,0,0,.2)'); R(168, 138, 60, 12, '#b8ab94'); R(166, 136, 64, 3, '#d8cdb6'); R(166, 149, 64, 2, '#a39a84'); R(188, 126, 20, 10, '#b8ab94'); R(186, 124, 24, 3, '#d8cdb6'); E.stands();      // (it stands against the wall: there is no going behind it)
      if (holder) { const c = yours ? '#e8b545' : '#d8d2c0'; E.at(151, () => E.P(198, 124, 1, { tunic: c, skin: c, hair: yours ? '#b6832c' : '#c9c2ae', item: 'sword' })); E.wreath(198, 90, yours ? '#fff0b0' : '#5d7f3f'); }
      else { R(194, 122, 8, 2, '#a39a84'); R(193, 123, 2, 1, '#8f866f'); }      // (nobody on it yet: only the sockets his feet will stand in)
      E.sign(198, 148, holder ? holder.name.toUpperCase() : t >= 1 ? 'THE TITLE IS EMPTY' : 'NO CHAMPION', !!yours); }
    // the bookmakers' stall, against the wall: the board with the odds chalked on it, under an awning on two posts, and the
    // counter before it with the stakes in piles and the strongbox at the end; the man who keeps the book stands behind it
    R(122, 86, 2, 38, '#5e4426'); R(166, 86, 2, 38, '#5e4426'); R(126, 94, 22, 26, '#2a2a2a'); R(125, 93, 24, 1, '#6b4f2c');
    if (!shut) for (let i = 0; i < 5; i++) { R(128, 97 + i * 4, 6 + (i % 2) * 3, 1, '#e8e2d2'); R(139, 97 + i * 4, 2, 1, '#e8e2d2'); R(142, 97 + i * 4, 1, 1, '#8d9094'); R(144, 97 + i * 4, 3 - (i % 2), 1, i === 0 ? '#e8b545' : '#e8e2d2'); } else { R(129, 100, 12, 1, 'rgba(232,226,210,.25)'); R(131, 108, 10, 1, 'rgba(232,226,210,.18)'); }
    if (shut) { R(120, 85, 48, 3, '#c9c2ae'); R(120, 87, 48, 1, '#a39a84'); }      // (the awning rolled up while there is no book)
    else { for (let i = 0; i < 8; i++) { R(120 + i * 6, 85, 6, 6, i % 2 ? '#f1ead8' : '#3f7a4a'); R(121 + i * 6, 91, 4, 1, i % 2 ? '#d8cfb8' : '#2f5a38'); } R(120, 85, 48, 1, 'rgba(255,255,255,.25)'); R(124, 92, 42, 2, 'rgba(0,0,0,.25)'); E.P(156, 128, -1, { tunic: '#4a6a8a', hair: '#2a1c14', item: 'scroll' }); }
    E.at(133, () => { R(120, 131, 48, 2, 'rgba(0,0,0,.2)'); R(122, 122, 44, 10, '#7a5a34'); R(121, 121, 46, 2, '#94703f'); for (let i = 1; i < 6; i++) R(122 + i * 7, 123, 1, 9, '#5e4426');
      if (!shut) { R(126, 119, 2, 2, '#e8b545'); R(129, 118, 2, 3, '#e8b545'); R(132, 120, 2, 1, '#e8b545'); R(129, 118, 2, 1, '#fff0b0'); R(137, 115, 9, 6, '#4a3520'); R(137, 115, 9, 1, '#8d9094'); R(137, 120, 9, 1, '#8d9094'); R(139, 115, 1, 6, '#3a3a40'); R(143, 115, 1, 6, '#3a3a40'); R(141, 117, 1, 2, '#e8b545'); } }, { deep: 8 });      // (the booth is shut behind its counter, to the wall)
    R(124, 92, 1, 3, '#3a342e'); if (!shut) { E.lamp(124, 97, 124); if (E.night > 0.5) E.glow(144, 108, 16); }
    E.sign(144, 82, shut ? 'NO BOOK TILL IT OPENS' : (G.streak || 0) >= 2 ? `WAGERS - ${G.streak} WON RUNNING` : 'WAGERS', !shut && (G.streak || 0) >= 2);
    // the festival crowns the house has won, hung on a rail by the wall
    { const n = typeof trophies === 'function' ? trophies() : 0;
      E.stands(158); R(500, 132, 2, 26, '#5e4426'); R(572, 132, 2, 26, '#5e4426'); R(498, 130, 78, 3, '#6b4f2c');
      for (let i = 0; i < Math.min(8, n); i++) E.wreath(508 + i * 9, 146 + (i % 2) * 2, i % 2 ? '#5d7f3f' : '#6f8f48');
      E.stands();
      E.sign(537, 135, n ? `FESTIVAL CROWNS: ${n}` : 'NO CROWNS YET', n > 0); }
    // what the heralds are crying
    if (G.festival && G.festival.day >= G.day && G.festival.day - G.day <= 5) { const left = G.festival.day - G.day, F = FESTIVALS[left === 0 && G.festival.shown ? G.festival.shown : G.festival.type];
      E.sign(295, 46, `${F.name.toUpperCase()} ${left === 0 ? 'THIS WEEK' : left === 1 ? 'NEXT WEEK' : 'IN ' + left + ' WEEKS'}`, true);
      if (left > 0) E.P(372, 158, 1, { tunic: '#a8261c', hair: '#2a1c14', item: 'scroll' }); }
    // The small life of the place. Pigeons along the head of the gate and on the champion's plinth, by day and in the
    // dry, nodding and turning about; the bookmakers' dog asleep at the foot of their counter, who lifts his head when
    // the place roars; and on a week of games a man with a long horn on the step by the gate, who puts it up and sounds it
    // every so often.
    if (E.night < 0.5 && !(E.wx.rain > 0.3) && !(E.snow > 0.3)) { const bird = (x, y, i) => { const d = Math.sin(T * 0.3 + i * 2.4) > 0 ? 1 : -1, nod = Math.sin(T * 4 + i * 1.9) > 0.6 ? 1 : 0, c = i % 2 ? '#8a8a92' : '#a8a8b0', F = (px, py, w, h, col) => R(d > 0 ? x + px : x - px - w, y + py, w, h, col);
        F(-2, -3, 5, 3, c); F(-4, -3, 2, 1, shade(c, 0.75)); F(2, -5 + nod, 2, 2, c); F(4, -4 + nod, 1, 1, '#e3b04a'); F(-1, -2, 3, 1, shade(c, 0.8)); F(0, 0, 1, 1, '#c9684a'); };
      E.at(124, () => { for (const [x, i] of [[268, 0], [276, 1], [318, 2]]) bird(x, t === 0 ? 62 : 61, i); }); E.at(150, () => { bird(172, 135, 3); bird(222, 135, 4); }); }
    if (!shut) E.at(139, () => { const dx = 148, dy = 139, up = E.games && ((T + 3) % 11) < 2.4, c = '#6b5a48', dk = '#4a3c30', wag = up && Math.sin(T * 8) > 0 ? 1 : 0;
      R(dx - 8, dy - 1, 18, 2, 'rgba(0,0,0,.2)'); R(dx - 6, dy - 5, 12, 4, c); R(dx - 6, dy - 2, 12, 1, dk); R(dx - 5, dy - 6, 9, 1, shade(c, 1.15)); R(dx - 9, dy - 4 - wag, 3, 1, c);
      R(dx + 5, dy - (up ? 9 : 5), 5, 4, c); R(dx + 9, dy - (up ? 7 : 3), 2, 2, dk); R(dx + 5, dy - (up ? 10 : 6), 2, 2, dk); if (up) R(dx + 8, dy - 8, 1, 1, '#1c1310'); R(dx + 4, dy - 2, 4, 1, shade(c, 1.15)); });
    if (E.games && E.night < 0.6) { const hx = 344, hy = 129, play = ((T + 7) % 13) < 4; E.P(hx, hy, -1, { tunic: '#a8261c', hair: '#2a1c14', apron: '#e3b04a' });
      E.at(hy + 0.2, () => { if (play) { for (let q = 0; q < 12; q++) R(hx - 5 - q, hy - 27 - Math.round(q * 0.7), 2, 1, q % 4 === 3 ? '#b6832c' : '#e8b545'); R(hx - 19, hy - 38, 3, 5, '#e8b545'); R(hx - 20, hy - 39, 1, 7, '#fff0b0'); R(hx - 4, hy - 26, 2, 2, '#d9a57c'); }
        else { for (let q = 0; q < 12; q++) R(hx - 4 - Math.round(q * 0.3), hy - 20 + q, 1, 2, q % 4 === 3 ? '#b6832c' : '#e8b545'); R(hx - 9, hy - 8, 3, 3, '#e8b545'); } }); }
    for (const x of [22, 574]) E.cypress(x, 126, 40);
  } },

  // ---- the forum: the board where work is posted ----
  contracts: { draw(E) {
    const { R, T } = E;
    R(30, 46, 530, 8, '#d8d2c0'); R(30, 46, 530, 2, '#f8f4ea'); R(24, 38, 542, 8, '#c9c2ae'); E.tiles(20, 30, 550, 8);
    R(30, 54, 530, 66, '#5a4a3e'); for (let x = 40; x < 560; x += 44) R(x + 9, 60, 26, 60, '#463a30');
    R(30, 54, 530, 5, 'rgba(0,0,0,.22)'); R(30, 116, 530, 4, '#3a3028');      // the shade under the eaves, and the floor of the walk behind the columns
    // what is in the bays of the colonnade, back in its shade: the magistrate's door under his colours, a niche behind the
    // statue, the money-changer at his bench, a stair up, a rack of rolls, the doors of the Guild and of the temple under
    // theirs, and a scribe at his desk in the last
    { const door = (x, trim) => { R(x, 86, 18, 34, '#2a2018'); R(x + 1, 88, 8, 32, '#5e4426'); R(x + 9, 88, 8, 32, '#52391f'); R(x + 1, 88, 16, 1, '#7a5a34'); R(x + 8, 102, 1, 2, '#c9a21e'); R(x + 10, 102, 1, 2, '#c9a21e'); R(x - 1, 84, 20, 2, trim); for (let q = 0; q < 2; q++) { R(x + 2, 92 + q * 13, 5, 9, 'rgba(0,0,0,.18)'); R(x + 11, 92 + q * 13, 5, 9, 'rgba(0,0,0,.18)'); } };
      door(53, '#7a2a8a'); door(449, '#c9a21e'); door(493, '#d8d2c0');
      R(96, 64, 20, 56, '#6a5a4c'); R(98, 62, 16, 2, '#6a5a4c'); R(101, 60, 10, 2, '#6a5a4c'); R(96, 64, 1, 56, '#52443a');
      R(140, 64, 20, 14, '#2a2018'); for (let q = 0; q < 4; q++) R(140, 66 + q * 3, 20, 1, '#5e4426'); R(139, 78, 22, 1, '#7a5a34');      // (a shuttered window over the bench)
      E.P(150, 117, 1, { tunic: '#6a7a4a', hair: '#8a8a8a' });
      E.at(119, () => { R(138, 106, 24, 13, '#6b4f2c'); R(137, 105, 26, 2, '#94703f'); for (let q = 0; q < 3; q++) R(141 + q * 3, 103 - (q % 2), 2, 2 + (q % 2), '#e8b545'); R(155, 98, 1, 7, '#8d9094'); R(151, 98, 9, 1, '#8d9094'); R(151, 99, 1, 2, '#8d9094'); R(159, 99, 1, 2, '#8d9094'); R(150, 101, 3, 1, '#c9a21e'); R(158, 101, 3, 1, '#c9a21e'); });
      R(372, 84, 11, 36, '#2a2018'); for (let q = 0; q < 5; q++) { R(372, 116 - q * 5, 11 - q * 2, 5, '#6a5a4c'); R(372, 116 - q * 5, 11 - q * 2, 1, '#8a7a68'); }
      for (const x0 of [402, 534]) { R(x0, 62, 24, 26, '#4a3520'); for (let q = 0; q < 3; q++) for (let p = 0; p < 4; p++) { R(x0 + 1 + p * 6, 63 + q * 8, 5, 7, '#2a2018'); if ((p + q * 3 + x0) % 4) { R(x0 + 2 + p * 6, 66 + q * 8, 3, 3, '#e8dcc0'); R(x0 + 3 + p * 6, 67 + q * 8, 1, 1, '#a02d22'); } } }
      R(404, 112, 20, 2, '#7a5a34'); R(406, 114, 2, 6, '#5e4426'); R(420, 114, 2, 6, '#5e4426');      // (a bench under the rack)
      E.P(541, 117, 1, { tunic: '#e8dcc0', hair: '#2a1c14', item: 'scroll' }); E.at(119, () => { R(546, 104, 12, 2, '#94703f'); R(547, 106, 10, 13, '#6b4f2c'); R(548, 102, 7, 2, '#f1ead8'); R(556, 100, 1, 4, '#3a2a1c'); });
      E.P(124, 123, 1, townsman(21)); }      // (and somebody with money to change, waiting on the step)
    for (let x = 40; x <= 550; x += 44) if (x !== 172 && x !== 348) E.column(x, 57, 60);
    E.paving(120, '#d8c9a8', '#c4b490');
    // the steps: the whole colonnade stands on two of them and the porch on three, broader; their treads are worn pale in
    // the middle, where everybody goes up, there is grass in the joints at the ends of them, and snow lies on them
    R(26, 120, 538, 2, '#e8e2d2'); R(22, 122, 546, 2, '#d8cdb6'); R(22, 124, 546, 1, 'rgba(40,24,8,.22)');
    R(158, 120, 226, 2, '#efeadc'); R(154, 122, 234, 2, '#e0d8c4'); R(150, 124, 242, 2, '#cfc6b0'); R(150, 126, 242, 1, 'rgba(40,24,8,.22)');
    for (let x = 34; x < 560; x += 30) { R(x, 120, 1, 2, 'rgba(40,24,8,.14)'); R(x + 15, 122, 1, 2, 'rgba(40,24,8,.14)'); } for (let x = 165; x < 390; x += 30) R(x, 124, 1, 2, 'rgba(40,24,8,.14)');
    R(244, 120, 54, 1, '#f8f4ea'); R(238, 122, 66, 1, '#ece5d2'); R(232, 124, 78, 1, '#ddd5c0'); R(262, 121, 9, 1, 'rgba(40,24,8,.1)'); R(280, 123, 12, 1, 'rgba(40,24,8,.1)');
    for (const [x, y] of [[24, 123], [31, 121], [561, 121], [565, 123], [152, 125], [389, 125]]) { R(x, y - 2, 1, 3, E.season >= 2 ? '#8a7a3a' : '#5f7f3f'); R(x + 1, y - 1, 1, 2, E.season >= 2 ? '#a08e48' : '#7a9a4b'); }
    if (E.snow > 0.03) { const sn = 'rgba(246,249,253,' + (0.85 * E.snow).toFixed(3) + ')'; R(26, 120, 538, 1, sn); R(22, 122, 546, 1, sn); R(150, 124, 242, 1, sn); }
    // the light of the day on it: what stands in the square throws its shadow along the paving, away from the sun and the
    // longer the lower the sun is; and toward evening the stone of the gable and of the frieze is gold with it (below)
    const sunlit = E.sky.sun && E.night < 0.3 && !(E.wx.over > 0.6);
    if (sunlit) { const k = 0.25 + sceneLow * 0.9, cast = (x, y, w, h) => { const len = Math.round(h * k), n = Math.max(2, Math.round(len * 0.3)); for (let r = 0; r < n; r++) R(x + Math.round(sceneSun * len * (r + 1) / n), y + r, w, 1, 'rgba(40,24,8,.13)'); };
      cast(92, 124, 28, 50); cast(130, 172, 56, 26); cast(172, 126, 12, 70); cast(358, 126, 12, 70); cast(426, 152, 2, 46); cast(498, 152, 2, 46); cast(570, 168, 12, 20); cast(202, 172, 18, 9); cast(14, 164, 2, 14); cast(58, 164, 2, 14); }
    // the porch in the middle of it, over the board: two columns taller and thicker than the rest, standing forward on a
    // step, with the name of the place cut in the frieze they carry and a gable over that, joined to the roof
    R(184, 49, 174, 9, '#3a3028');
    for (const x of [172, 358]) { R(x, 52, 12, 68, '#e8e2d2'); R(x, 52, 3, 68, '#f8f4ea'); R(x + 9, 52, 3, 68, '#c9c2ae'); R(x + 5, 52, 1, 68, '#d8d2c0'); R(x - 2, 49, 16, 3, '#f8f4ea'); R(x - 1, 52, 14, 1, '#c9c2ae'); R(x - 2, 117, 16, 3, '#d8d2c0'); R(x - 3, 119, 18, 2, '#c9c2ae'); }
    R(164, 30, 214, 3, '#f8f4ea'); R(166, 33, 210, 12, '#e8e2d2'); R(166, 44, 210, 1, '#c9c2ae'); R(164, 45, 214, 4, '#d8d2c0'); R(164, 45, 214, 1, '#f8f4ea'); for (const x of [170, 178, 358, 366]) { R(x, 35, 1, 8, '#c9c2ae'); R(x + 2, 35, 1, 8, '#c9c2ae'); R(x + 4, 35, 1, 8, '#c9c2ae'); }
    provText(E.ctx(), 'THE FORUM', 271 - Math.round(provTextW('THE FORUM') / 2), 35, '#8f866f');
    for (let i = 0; i < 10; i++) { const x0 = 166 + i * 10, y = 28 - i * 2, w = 210 - i * 20; R(x0, y, w, 2, i % 2 ? '#e8e2d2' : '#ddd6c4'); if (w > 28) R(x0 + 14, y, w - 28, 2, i % 2 ? '#c9c2ae' : '#c2baa6'); R(x0, y, 10, 1, '#c0553a'); R(x0 + w - 10, y, 10, 1, '#c0553a'); }
    R(265, 16, 12, 6, '#e8b545'); R(267, 18, 8, 2, '#b6832c'); R(269, 5, 4, 5, '#e8b545'); R(270, 3, 2, 2, '#e8b545');
    if (sunlit && sceneLow > 0.15) { const g = 'rgba(255,196,110,' + (0.2 * sceneLow).toFixed(3) + ')'; R(164, 30, 214, 19, g); for (let q = 0; q < 10; q++) R(166 + q * 10, 28 - q * 2, 210 - q * 20, 2, g); }
    if (sunlit && Math.sin(T * 1.7) > 0.6) R(267, 17, 2, 1, '#fff6c8');      // (and the sun on the gilt of the boss)
    // the board of work: planks in a frame on two stout posts, under a little roof of tiles, with how much is posted painted
    // along its head (in gold when one of the offers asks for you by name)
    const offers = (G.contracts || []).slice(0, 8), SEAL = { magistrate: '#7a2a8a', guild: '#c9a21e', temple: '#f1ead8' };
    R(190, 124, 162, 2, 'rgba(0,0,0,.2)'); R(190, 60, 5, 65, '#4a3520'); R(347, 60, 5, 65, '#4a3520'); R(190, 60, 1, 65, '#6b4f2c'); R(347, 60, 1, 65, '#6b4f2c');
    R(195, 72, 152, 50, '#8a6a3a'); for (let x = 195; x < 347; x += 13) { R(x, 72, 1, 50, '#7a5a34'); if ((x * 7) % 5 < 2) R(x + 4, 78 + (x % 31), 5, 1, 'rgba(60,38,14,.25)'); } R(195, 72, 152, 2, 'rgba(0,0,0,.22)'); R(195, 120, 152, 3, '#6b4f2c'); R(195, 120, 152, 1, '#a8834a');
    R(194, 62, 154, 10, '#3a2a1c'); R(195, 63, 152, 8, '#4a3520'); R(195, 63, 152, 1, '#6b4f2c'); E.tiles(184, 55, 174, 6); R(186, 61, 170, 1, 'rgba(0,0,0,.3)');
    { const head = offers.length ? `${offers.length} OFFER${offers.length === 1 ? '' : 'S'} OF WORK` : 'NO WORK POSTED'; provText(E.ctx(), head, 271 - Math.round(provTextW(head) / 2), 64, offers.some(c => c.asked) ? '#f0c04a' : '#f2e6cc'); }
    // what was posted before and taken down: a nail in each empty place, with a scrap of the old sheet still under some of them
    for (let i = offers.length; i < 8; i++) { const x = 208 + (i % 4) * 34, y = 79 + Math.floor(i / 4) * 21, k = (i * 5 + 3) % 4; R(x + 12, y - 2, 2, 2, '#5a5a60');
      if (k === 0) { R(x + 6, y, 14, 6, '#b8a888'); R(x + 6, y + 6, 9, 2, '#b8a888'); R(x + 6, y + 8, 4, 1, '#b8a888'); R(x + 8, y + 3, 8, 1, '#8f866f'); }
      else if (k === 1) { R(x + 9, y, 8, 4, '#a39a84'); R(x + 11, y + 4, 4, 1, '#a39a84'); }
      else if (k === 2) { R(x + 2, y + 3, 20, 11, 'rgba(255,244,214,.07)'); } }      // (or only the paler wood where a sheet hung a long time)
    // a tablet for every offer, gold for one that asks for you by name. On each: a mark for the kind of work (blades where
    // there is danger in it, a wheel where it is on the road, a wreath where it is neither), a line the longer for the days
    // it takes, a pip for each man it wants, and the seal of the patron who posts it, in his colour
    offers.forEach((c, i) => { const x = 208 + (i % 4) * 34, y = 79 + Math.floor(i / 4) * 21, D = (typeof CONTRACTS !== 'undefined' && CONTRACTS[c.type]) || {}, ink = '#6b573c';
      yardHits.push({ x0: x - 2, y0: y - 3, x1: x + 28, y1: y + 18, offer: c.id });
      if (typeof ui !== 'undefined' && ui.csel === c.id) { R(x - 2, y - 2, 30, 20, '#e8b545'); R(x - 1, y - 1, 28, 18, '#6b4f2c'); }
      R(x + 1, y + 16, 26, 1, 'rgba(0,0,0,.25)'); R(x, y, 26, 16, c.asked ? '#e8b545' : '#f1ead8'); R(x, y, 26, 1, c.asked ? '#fff0b0' : '#ffffff'); R(x, y + 15, 26, 1, c.asked ? '#b6832c' : '#d8cfb8'); R(x + 12, y - 2, 2, 3, '#a02d22');
      if (D.danger >= 0.3) { for (let q = 0; q < 6; q++) { R(x + 2 + q, y + 3 + q, 1, 1, '#5a5a60'); R(x + 7 - q, y + 3 + q, 1, 1, '#5a5a60'); } R(x + 2, y + 8, 2, 1, '#8a2a20'); R(x + 6, y + 8, 2, 1, '#8a2a20'); }
      else if (D.travel) { R(x + 3, y + 3, 4, 1, ink); R(x + 3, y + 8, 4, 1, ink); R(x + 2, y + 4, 1, 4, ink); R(x + 7, y + 4, 1, 4, ink); R(x + 4, y + 5, 2, 2, ink); }
      else { R(x + 3, y + 3, 1, 5, '#5d7f3f'); R(x + 6, y + 3, 1, 5, '#5d7f3f'); R(x + 4, y + 8, 2, 1, '#5d7f3f'); R(x + 2, y + 5, 1, 2, '#6f8f48'); R(x + 7, y + 5, 1, 2, '#6f8f48'); }
      R(x + 11, y + 4, Math.max(5, Math.min(13, (c.days || 3) * 2)), 1, ink); R(x + 11, y + 7, 9, 1, ink);
      for (let q = 0; q < Math.min(4, c.size || 1); q++) R(x + 2 + q * 3, y + 12, 2, 2, '#3a2a1c');
      R(x + 19, y + 10, 5, 5, '#3a2a1c'); R(x + 20, y + 11, 3, 3, SEAL[c.patron] || '#a02d22'); R(x + 21, y + 15, 1, 2, SEAL[c.patron] || '#a02d22'); });
    const asked = offers.find(c => c.asked);
    if (asked) { E.P(362, 150, -1, { tunic: asked.patron === 'temple' ? '#f1ead8' : asked.patron === 'guild' ? '#c9a21e' : '#7a2a8a', hair: '#2a1c14', item: 'scroll' }); E.P(375, 153, -1, { tunic: '#7a2a20', hair: '#8d9094', item: 'staff' }); }      // a patron's man, waiting on you, and the guard he came with
    // the statue before its niche: somebody of the town in stone, a gilt wreath held up in his hand, on a plinth with a
    // bronze plate that says who he was; a garland laid at the foot of it, a lamp that is lit there after dark, and by
    // day a pigeon on his head
    E.at(124, () => { R(90, 120, 32, 4, '#b5ad98'); R(90, 120, 32, 1, '#d8d2c0'); R(95, 98, 22, 22, '#c9c2ae'); R(95, 98, 2, 22, '#e0dacb'); R(114, 98, 3, 22, '#a39a84'); R(92, 95, 28, 3, '#d8d2c0'); R(92, 95, 28, 1, '#f0ebde'); R(93, 98, 26, 1, 'rgba(0,0,0,.16)');
      R(99, 103, 14, 9, '#8a6a2a'); R(100, 104, 12, 7, '#b6832c'); R(102, 105, 8, 1, '#6b4f2c'); R(102, 107, 6, 1, '#6b4f2c'); R(102, 109, 8, 1, '#6b4f2c');
      R(96, 117, 7, 2, '#5d7f3f'); R(97, 116, 1, 1, '#e8a0a0'); R(100, 116, 1, 1, '#f2e6a0'); R(102, 117, 1, 1, '#e8a0a0'); R(111, 116, 3, 3, '#b98a34'); R(112, 115, 1, 1, '#3a2a1c'); });
    E.P(106, 95, 1, { tunic: '#d8d2c0', skin: '#d8d2c0', hair: '#c9c2ae', hood: false });
    E.at(96, () => { R(111, 76, 2, 6, '#d8d2c0'); R(112, 73, 2, 4, '#c9c2ae'); E.wreath(113, 70, '#e8b545'); if (E.night < 0.5) { R(104, 66, 4, 2, '#8f97a0'); R(107, 65, 2, 1, '#6f7780'); } });
    if (E.night > 0.4) { E.at(125, () => E.flame(112, 115, 2)); E.glow(112, 113, 11); }
    // the clerk's station: a desk under an awning on two posts, with his counting frame, his ink and a pile of tablets on it,
    // a rack of rolls behind him and the strongbox the pay comes out of at the end of it
    R(424, 150, 80, 2, 'rgba(0,0,0,.16)'); E.stands(152); R(426, 106, 2, 46, '#5e4426'); E.stands(152); R(498, 106, 2, 46, '#5e4426'); E.stands();
    for (let i = 0; i < 13; i++) { R(424 + i * 6, 104, 6, 6, i % 2 ? '#f1ead8' : '#4a6a8a'); R(425 + i * 6, 110, 4, 1, i % 2 ? '#d8cfb8' : '#3a5068'); } R(424, 104, 78, 1, 'rgba(255,255,255,.25)');
    E.at(147, () => { R(472, 116, 18, 31, '#4a3520'); for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) { R(473 + p * 6, 117 + q * 9, 4, 8, '#2a2018'); if ((p + q * 2) % 3) { R(474 + p * 6, 120 + q * 9, 3, 3, '#e8dcc0'); R(475 + p * 6, 121 + q * 9, 1, 1, '#a02d22'); } } });
    E.P(456, 150, -1, { tunic: '#e8dcc0', hair: '#8a8a8a', item: 'scroll' });
    E.at(151, () => { R(434, 133, 50, 3, '#94703f'); R(434, 133, 50, 1, '#a8834a'); R(436, 136, 46, 14, '#6b4f2c'); for (let q = 1; q < 6; q++) R(436 + q * 8, 137, 1, 13, '#5e4426'); R(436, 136, 46, 1, 'rgba(0,0,0,.25)');
      R(437, 126, 11, 7, '#4a3520'); R(438, 127, 9, 5, '#d8c9a8'); for (let q = 0; q < 3; q++) { R(438, 128 + q * 2 - (q ? 1 : 0), 9, 1, '#5e4426'); R(439 + ((q * 3 + Math.floor(T / 3)) % 6), 127 + q * 2 - (q ? 1 : 0), 2, 1, q % 2 ? '#a02d22' : '#2f6db8'); }      // (the counting frame: its beads are moved now and then)
      R(470, 130, 8, 3, '#f1ead8'); R(471, 128, 8, 2, '#e8dcc0'); R(470, 130, 8, 1, '#ffffff'); R(480, 130, 2, 3, '#2a2a2a'); R(481, 126, 1, 4, '#e8e2d2');
      R(487, 141, 11, 9, '#4a3520'); R(487, 141, 11, 1, '#8d9094'); R(487, 149, 11, 1, '#8d9094'); R(489, 141, 1, 9, '#3a3a40'); R(495, 141, 1, 9, '#3a3a40'); R(492, 144, 1, 2, '#e8b545'); });
    // who is here for work, by day: men come to sign on, in a line before the clerk (the more of them the more is posted);
    // one or two reading the board; a carrier loading the mule at the rail; two hired swords idling on the step of the
    // porch; and the crier up on his block, calling what is posted
    if (E.night < 0.5) {
      for (let i = 0; i < Math.min(3, 1 + offers.length); i++) E.P(420 - i * 11, 152 + (i % 2) * 3, 1, Object.assign(townsman(i + 24), { item: i === 1 ? 'sack' : i === 2 ? 'staff' : null }));
      if (offers.length) { E.P(238, 148, 1, Object.assign(townsman(27), { face: 'up', hood: false })); if (offers.length > 2) E.P(304, 146, -1, Object.assign(townsman(28), { face: 'up', hood: false })); }
      E.P(72, 168, -1, { tunic: '#8a6a4a', hair: '#2a1c14', item: 'sack' }); E.stands(172); R(78, 166, 9, 6, '#b89a66'); R(78, 166, 9, 1, '#d0b47e'); R(84, 163, 8, 5, '#a88a58'); R(84, 163, 8, 1, '#c4a670'); R(77, 172, 16, 1, 'rgba(0,0,0,.18)'); E.stands();
      E.P(379, 126, 1, { tunic: '#6b4a3a', hair: '#2a1c14', skin: TOWN_SKINS[2], item: 'sword' }); E.P(390, 128, -1, { tunic: '#5a6a4a', hair: '#8a5a2a', skin: TOWN_SKINS[0], item: 'staff' });
      E.at(171, () => { R(203, 164, 16, 7, '#c9c2ae'); R(202, 163, 18, 2, '#d8d2c0'); R(203, 170, 16, 1, '#a39a84'); R(202, 171, 18, 1, 'rgba(0,0,0,.18)'); }); E.P(211, 164, 1, { tunic: '#a8261c', hair: '#2a1c14', item: 'scroll' }); }
    // men of yours already out on a job: their packs by the road
    (G.jobs || []).slice(0, 4).forEach((J, i) => { E.stands(168); R(520 + i * 14, 160, 9, 8, '#8a6a3a'); R(520 + i * 14, 160, 9, 2, '#a8834a'); R(523 + i * 14, 156, 3, 4, '#c23b2e'); E.stands(); });
    for (let i = 0; i < 4; i++) E.walker(i, 164 + (i % 2) * 10, i % 2 ? -12 : 15, townsman(i + 1));
    E.shade(30, 120, 530);
    // each patron's colours hang in the colonnade, bright or faded as his favour stands
    [['magistrate', 62, '#7a2a8a'], ['guild', 458, '#c9a21e'], ['temple', 502, '#f1ead8']].forEach(([k, x, c]) => {
      const f = G.patrons[k], col = f >= 35 ? c : mixHex(c, '#8a8478', 0.55), w = Math.sin(T * 3 + x) > 0 ? 1 : 0;
      const sw = sceneSwing(T, x, E.wx.gust || 0, 0.3), C = (x2, y2, w2, h2, c2) => sceneCloth(E.ctx(), x2, y2, w2, h2, c2, sw, 63);      // (heavy cloth, as on the arena: in a wind its foot swings out)
      R(x, 62, 16, 1, '#5a4326'); C(x + 1, 63, 14, 24 + w, col); C(x + 1, 63, 14, 2, shade(col, 1.25)); C(x + 6, 72, 4, 4, '#e8b545'); C(x + 1, 86 + w, 5, 3, col); C(x + 10, 86 + w, 5, 3, col);
    });
    for (let i = 0; i < 5; i++) { const px = 120 + i * 78, on = Math.min(px, 542 - px) - 166, py = on < 0 ? 28 : 26 - Math.min(9, Math.floor(on / 10)) * 2; R(px, py, 3, 2, i % 2 ? '#8f97a0' : '#c9d1d9'); R(px + 2, py - 1, 1, 1, '#6f7780'); }      // pigeons along the roof, and up the slope of the gable
    // the fountain
    E.stands(172, { deep: 14 });      // (the basin goes back along the ground as far as its rim)
    R(128, 172, 60, 1, 'rgba(0,0,0,.18)'); R(130, 169, 56, 3, '#a39a84'); R(130, 169, 56, 1, '#c9c2ae');      // (the step round it)
    R(136, 160, 44, 10, '#b8ab94'); R(136, 160, 2, 10, '#cfc4ad'); R(176, 160, 4, 10, '#9c907a'); R(136, 167, 44, 1, 'rgba(0,0,0,.14)'); R(134, 158, 48, 3, '#d8cdb6'); R(134, 158, 48, 1, '#f0ebde'); R(139, 161, 38, 5, '#4f8fb8'); R(139, 161, 38, 1, '#3f7aa0');
    R(138, 168, 5, 1, '#6f8a4a'); R(171, 167, 3, 2, '#6f8a4a'); R(156, 146, 4, 14, '#c9c2ae'); R(156, 146, 1, 14, '#e0dacb'); R(150, 144, 16, 2, '#d8d2c0'); R(150, 144, 16, 1, '#f0ebde'); R(152, 146, 12, 2, '#b8ab94');      // (moss on the basin; and the bowl on its stem)
    // In winter it is frozen, as it is on the map of the town: ice in the basin, and ice hanging where the water ran.
    // Otherwise it plays: in a wind its jet is bent over and its spray carried to the lee side, and rain rings the basin.
    if (E.season === 3) { R(139, 161, 38, 5, '#c6d9e6'); R(139, 161, 38, 1, '#eef5f9'); R(146, 163, 12, 1, '#a9c3d6'); R(164, 164, 8, 1, '#a9c3d6'); R(160, 162, 9, 1, '#f6fafc'); R(153, 147, 1, 4, '#e4eef4'); R(162, 147, 1, 3, '#e4eef4'); R(157, 147, 1, 2, '#e4eef4'); }
    else { E.water(139, 161, 38, 5, { k: 0.5 }); const fg = E.wx.gust || 0, fb = fg > 0.02 ? fg * (0.6 + 0.4 * Math.sin(T * 5.3)) : 0;
      for (let i = 0; i < 6; i++) { const q = (T * 1.4 + i / 6) % 1; R(157 + Math.round((i % 2 ? 1 : -1) * q * 9 + q * fb * 9), 144 - Math.round(Math.sin(q * Math.PI) * 7 * (1 - 0.3 * fb)), 1, 2, '#d6ecf8'); } for (let i = 0; i < 3; i++) R(142 + ((i * 13 + Math.floor(T * 6)) % 30), 163, 4, 1, '#d6ecf8');
      if (E.wx.rain > 0.1) { for (let i = 0; i < 3; i++) { const rp = (T * 1.6 + i * 0.37) % 1; E.ctx().globalAlpha = 0.7 * (1 - rp); R(Math.round(145 + i * 12 - rp * 3), 162 + (i % 2) * 2, Math.round(2 + rp * 6), 1, '#ecf4fc'); } E.ctx().globalAlpha = 1; } }
    if (E.season !== 3) { for (const fx of [150, 165]) for (let q = 0; q < 3; q++) R(fx, 146 + ((Math.floor(T * 9) + q * 5 + fx) % 14), 1, 2, '#d6ecf8'); if (Math.sin(T * 2.1) > 0.3) R(147, 164, 1, 1, '#e8b545'); if (Math.sin(T * 1.3 + 2) > 0.5) R(169, 163, 1, 1, '#e8b545'); }      // the water falling from the lip of the bowl, and a coin or two that somebody has thrown in
    E.stands();
    if (E.night < 0.5 && E.wx.rain < 0.3) { E.P(127, 171, 1, Object.assign(townsman(31), { item: 'jar' })); if (E.season !== 3) { R(176, 155, 3, 2, '#8f97a0'); R(175, 154 + (Math.sin(T * 2) > 0 ? 1 : 0), 2, 1, '#6f7780'); } }      // somebody come for water, and a pigeon drinking at the rim
    // a rail at the corner of the square, where the carriers tie up their mules (your own stables are in the yard of the school)
    E.stands(164); R(14, 150, 2, 14, '#5e4426'); R(58, 150, 2, 14, '#5e4426'); R(12, 152, 50, 2, '#7a5a34'); E.stands(); E.mule(30, 166, 1);
    // the name the school has for work, on a board along the head of the awning of the clerk who keeps it
    { const rep = workRep(); E.sign(463, 102, `YOUR NAME FOR WORK: ${workWord(rep).toUpperCase()}`, rep >= 35); }
    if ((G.jobs || []).length) E.sign(546, 150, `${G.jobs.length} OF YOUR OUTINGS AWAY`);
    E.stands(168);    R(572, 150, 8, 18, '#c9c2ae'); R(570, 148, 12, 3, '#d8d2c0'); R(574, 154, 4, 1, '#8a8478'); R(574, 158, 4, 1, '#8a8478'); E.stands();      // the milestone on the east road
    // its light after dark: the two lamps of the board, one on a bracket at each end of the walk and one hung under the
    // clerk's awning, each with what it throws on the stone under it; and lamplight through the slats of the shutter
    // over the bench, under the magistrate's door and down the stair
    for (const x of [42, 526]) { R(x, 97, 5, 1, '#b98a34'); R(x + 2, 98, 1, 2, '#8a6a2a'); } R(431, 110, 1, 4, '#3a2a1c'); R(429, 118, 5, 2, '#b98a34');
    E.lamp(186, 108); E.lamp(356, 108); E.lamp(44, 96, 120); E.lamp(528, 96, 120); E.lamp(431, 118, 152);
    for (const [x, y, r] of [[186, 124, 20], [356, 124, 20], [44, 122, 16], [528, 122, 16], [431, 148, 16], [377, 90, 10]]) E.glow(x, y, r);
    if (E.night > 0.4) { for (let q = 0; q < 4; q++) R(141, 65 + q * 3, 18, 1, '#e8b060'); E.glow(150, 71, 13); R(54, 119, 16, 1, '#e8b060'); E.glow(62, 117, 8); }
  } },

  // ---- the temple: three fires, as high as each patron's favour ----
  patrons: { draw(E) {
    const { R, T } = E, P = G.patrons;
    E.paving(124, '#d8c9a8', '#c4b490');
    R(180, 112, 230, 4, '#e8e2d2'); R(172, 116, 246, 4, '#d8d2c0'); R(164, 120, 262, 4, '#c9c2ae');       // the steps
    R(200, 52, 190, 60, '#3a322c'); R(270, 70, 50, 42, '#1c1410');
    for (let i = 0; i < 6; i++) E.column(202 + i * 36, 55, 57);
    R(192, 44, 206, 8, '#d8d2c0'); R(192, 44, 206, 2, '#f8f4ea');
    for (let i = 0; i < 9; i++) R(196 + i * 11, 44 - (i + 1) * 3, 198 - i * 22, 3, i % 2 ? '#e8e2d2' : '#ddd6c4');      // the pediment
    // the fires: the Magistrate's, the goddess's own on the altar, and the Guild's
    const fire = (x, col, f, name) => {
      E.stands(146);      R(x - 8, 126, 16, 20, '#b8ab94'); R(x - 10, 124, 20, 3, '#d8cdb6'); R(x - 7, 118, 14, 6, '#5a4a3e'); R(x - 9, 116, 18, 3, '#7a6a5a'); E.stands();
      E.flame(x, 117, 4 + Math.round(f / 6), col);
      E.sign(x, 160, `${name} ${Math.round(f)}`, f >= 60);
    };
    fire(96, '#b05ad0', P.magistrate, 'MAGISTRATE'); fire(295, '#f0e0a0', P.temple, 'TEMPLE'); fire(494, '#e8b545', P.guild, 'GUILD');
    E.P(262, 112, 1, { hood: false, tunic: '#f1ead8', hair: '#c9c2b2' });             // the priest (under the porch, as those at their prayers are: no hood up in the rain)
    E.P(72, 150, 1, { tunic: '#7a2a8a', hair: '#3a2a1c' }); E.P(520, 150, -1, { tunic: '#c9a21e', hair: '#2a1c14', item: 'bag' });      // the Magistrate's man, and the Guild's
    for (let i = 0; i < 3; i++) E.walker(i, 170 + (i % 2) * 8, i % 2 ? -10 : 12, townsman(i + 5));
    E.shade(164, 124, 262);
    R(192, 48, 206, 3, '#e8b545'); for (let x = 198; x < 394; x += 12) R(x, 49, 6, 1, '#b6832c');          // a gilded frieze
    for (let i = 0; i < 4; i++) { const q = (T * 0.25 + i / 4) % 1; E.ctx().globalAlpha = 0.4 * (1 - q); R(294 + Math.sin(q * 5 + i) * 4 + q * (E.wx.gust || 0) * 46, 106 - q * (50 - (E.wx.gust || 0) * 20), 3 + Math.round(q * 4), 3, '#e8e2d2'); } E.ctx().globalAlpha = 1;      // incense from the altar, carried off downwind when it blows
    if (G.patrons.temple >= 35) for (let i = 0; i < 5; i++) for (let q = 2; q < 34; q += 2) R(208 + i * 36 + q, 60 + Math.round(Math.sin(q / 36 * Math.PI) * 4), 2, 2, q % 4 ? '#4f7a3a' : '#c23b2e');      // garlands between the columns, when she favours you
    const gifts = Math.min(6, (G.gifts ? G.gifts.magistrate + G.gifts.guild + G.gifts.temple : 0));
    for (let i = 0; i < gifts; i++) E.amphora(318 + i * 8, 124, i % 2 ? '#c98a4a' : '#b8703c');          // what you have brought them so far
    // bronze doors, acroteria, and tripods smoking either side of the steps
    R(282, 76, 12, 36, '#8a6230'); R(296, 76, 12, 36, '#8a6230'); R(282, 76, 26, 1, '#b98a34'); for (let q = 0; q < 4; q++) { R(286, 80 + q * 8, 2, 2, '#e8b545'); R(302, 80 + q * 8, 2, 2, '#e8b545'); }
    R(292, 8, 6, 9, '#e8b545'); R(290, 12, 10, 2, '#e8b545'); R(190, 36, 6, 8, '#e8e2d2'); R(394, 36, 6, 8, '#e8e2d2');
    for (const x of [176, 414]) { R(x - 1, 100, 1, 12, '#8a6230'); R(x + 5, 100, 1, 12, '#8a6230'); R(x + 2, 100, 1, 12, '#8a6230'); R(x - 3, 96, 11, 4, '#b98a34'); E.flame(x + 2, 96, 4, '#e2702a'); }
    for (const [x, h] of [[142, 46], [448, 46], [128, 34], [462, 34]]) E.cypress(x, 124, h);
    // your own shrine, to the right of the steps: a stone, an altar, the goddess, a roof over her
    { const sh = G.fac.shrine || 0, x = 446;
      E.stands(144); R(x - 12, 140, 24, 4, '#b8ab94'); R(x - 12, 140, 24, 1, '#d8cdb6');
      if (sh >= 1) { R(x - 7, 126, 14, 14, '#d8d2c0'); R(x - 9, 124, 18, 3, '#e8e2d2'); R(x - 9, 137, 18, 3, '#c9c2ae'); E.flame(x, 124, 3 + sh, '#f0e0a0'); }
      if (sh >= 2) { R(x + 12, 116, 10, 24, '#c9c2ae'); R(x + 10, 114, 14, 3, '#d8d2c0'); E.at(144, () => E.P(x + 17, 114, -1, { tunic: '#e8e2d2', skin: '#e8e2d2', hair: '#c9c2ae' })); R(x + 9, 92, 4, 8, '#e8e2d2'); R(x + 22, 92, 4, 8, '#e8e2d2'); }      // Nemesis, winged
      if (sh >= 3) { E.column(x - 16, 100, 40); E.column(x + 27, 100, 40); R(x - 20, 92, 58, 5, '#d8d2c0'); for (let q = 0; q < 4; q++) R(x - 16 + q * 7, 92 - (q + 1) * 3, 50 - q * 14, 3, q % 2 ? '#e8e2d2' : '#ddd6c4'); R(x - 20, 95, 58, 2, '#e8b545'); }
      E.stands();
      E.sign(x + 6, 176, `YOUR SHRINE ${E.pips(sh, 3)}`, sh >= 3); }
    // what is being asked of you, and what has been granted
    if (G.request && !G.request.done) { const k = G.request.patron, hx = k === 'magistrate' ? 124 : k === 'guild' ? 546 : 330, c = k === 'magistrate' ? '#7a2a8a' : k === 'guild' ? '#c9a21e' : '#f1ead8';
      E.P(hx, 168, k === 'guild' ? -1 : 1, { tunic: c, hair: '#2a1c14', item: 'scroll' }); E.sign(hx, 184, 'A REQUEST FOR YOU', true); }
    if (G.blessed && G.blessed >= G.day) { for (let i = 0; i < 14; i++) if (Math.sin(T * 4 + i * 2.3) > 0.2) R(206 + (i * 37) % 180, 20 + (i * 23) % 80, 1, 1, '#fff0b0'); E.sign(295, 30, 'THE SCHOOL IS BLESSED', true); }
    // those who have come to pray
    E.P(238, 122, 1, Object.assign(townsman(3), { face: 'up', hood: false })); E.P(352, 120, -1, Object.assign(townsman(6), { face: 'up', hood: false })); E.P(366, 124, -1, Object.assign(townsman(1), { face: 'up', hood: false }));
    E.lamp(190, 108); E.lamp(400, 108);
  } },

  // ---- the tavern: the schools' shields, hung in order of renown ----
  rivals: { indoor: true, floor: 142, draw(E) {
    const { R, T } = E;
    E.fire(560, 124, 84);
    R(0, 0, 590, 142, '#b89868'); R(0, 96, 590, 46, '#7a5a34'); for (let x = 0; x < 590; x += 20) R(x, 96, 1, 46, '#5e4426'); R(0, 94, 590, 3, '#94703f');
    for (let i = 0; i < 46; i++) R(6 + (i * 131) % 576, 12 + (i * 47) % 78, 6 + (i % 4) * 4, 2 + (i % 3), i % 2 ? 'rgba(255,240,200,.07)' : 'rgba(80,50,20,.07)');      // plaster gone patchy with smoke and years
    for (let x = 30; x < 590; x += 110) { R(x, 0, 8, 96, '#5e4426'); R(x, 0, 2, 96, '#7a5a34'); R(x + 6, 0, 2, 96, '#4a3520'); R(x + 8, 8, 3, 88, 'rgba(0,0,0,.12)'); } R(0, 0, 590, 8, '#4a3520'); R(0, 8, 590, 3, 'rgba(0,0,0,.18)');
    E.floor(142, '#6b4f2c', '#573f22', 'boards');
    // the wall of shields: every school in the province, the most renowned first, yours among them
    const rows = G.houses.map(H => ({ id: H.id, called: H.called, name: houseDef(H.id).name, col: houseDef(H.id).col, p: H.prestige, feud: H.grudge })).concat([{ name: 'YOU', col: '#c23b2e', p: G.fame, you: true }]).sort((a, b) => b.p - a.p);
    rows.forEach((h, i) => {
      const x = 196 + i * 62, y = 30;
      if (!h.you) { yardHits.push({ x0: x - 16, y0: y - 12, x1: x + 16, y1: y + 56, house: h.id }); if (typeof ui !== 'undefined' && ui.hsel === h.id) { R(x - 9, y + 37, 18, 1, '#e8b545'); R(x - 1, y + 38, 2, 2, '#e8b545'); } }      // click a shield to read that house
      R(x - 13, y, 26, 34, '#2a1c14'); R(x - 11, y + 2, 22, 30, h.col); R(x - 11, y + 2, 22, 3, shade(h.col, 1.35)); R(x - 11, y + 2, 3, 30, shade(h.col, 0.7)); R(x - 3, y + 13, 6, 6, h.you ? '#f5d584' : '#d8cdb6');
      if (h.you) { R(x - 15, y - 2, 30, 1, '#f5d584'); R(x - 15, y + 35, 30, 1, '#f5d584'); R(x - 15, y - 2, 1, 38, '#f5d584'); R(x + 14, y - 2, 1, 38, '#f5d584'); }
      if (h.feud >= 40) for (let k = -8; k <= 8; k++) { R(x + k, y + 17 + k, 2, 2, '#1c1310'); R(x + k, y + 17 - k, 2, 2, '#1c1310'); }      // an open feud: a blade scored across it
      E.sign(x, 80, `${i + 1}. ${h.p}`, h.you);
      // a crown over the house that holds the championship, a laurel for the last tournament, a dagger where you have called them out
      const T0 = G.title, lastL = G.laurels && G.laurels[G.laurels.length - 1];
      if (T0 && (h.you ? T0.house === null : T0.house === h.id) && titleHolder()) { R(x - 7, y - 9, 14, 4, '#e8b545'); for (let q = 0; q < 4; q++) R(x - 7 + q * 4, y - 12, 2, 3, '#e8b545'); R(x - 1, y - 8, 2, 2, '#a02d22'); }
      if (lastL && (h.you ? !lastL.hid : lastL.hid === h.id)) E.wreath(x + 13, y + 30, '#5d7f3f');
      if (h.called) { R(x + 8, y - 2, 2, 12, '#c1c7cc'); R(x + 6, y - 4, 6, 2, '#6b4526'); R(x + 8, y - 8, 2, 4, '#3a2a1c'); }
    });
    // the bar, the man behind it, and what he pours
    R(14, 108, 150, 34, '#5e4426'); R(10, 104, 158, 5, '#8a6a3a'); R(18, 60, 140, 3, '#4a3520'); R(18, 84, 140, 3, '#4a3520');
    for (let i = 0; i < 9; i++) { E.amphora(28 + i * 15, 60, i % 3 ? '#b8703c' : '#8a5028'); E.amphora(28 + i * 15, 84, i % 2 ? '#c98a4a' : '#b8703c'); }
    E.P(84, 108, 1, { tunic: '#7a7a3a', apron: '#e8dcc0', hair: '#2a1c14' }); R(60, 108, 60, 34, '#5e4426'); R(60, 104, 60, 5, '#8a6a3a');
    // tables, with men of the other houses drinking at them
    G.houses.slice(0, 3).forEach((H, i) => {
      const x = 230 + i * 92, c = houseDef(H.id).col, lift = Math.sin(T * 1.3 + i * 2) > 0.7 ? 2 : 0;
      E.P(x - 14, 160, 1, { tunic: c, hair: '#2a1c14', skin: TOWN_SKINS[i % 4] }); E.P(x + 16, 160, -1, { tunic: mixHex(c, '#000000', 0.2), hair: '#6a4a2a', skin: TOWN_SKINS[(i + 1) % 4] });
      E.stands(166); R(x - 22, 146, 46, 4, '#8a6a3a'); R(x - 22, 146, 46, 1, '#a8834a'); R(x - 18, 150, 3, 16, '#5e4426'); R(x + 17, 150, 3, 16, '#5e4426');
      R(x - 9, 142 - lift, 4, 4, '#c9c2ae'); R(x + 6, 142, 4, 4, '#c9c2ae'); R(x - 1, 144, 2, 2, '#f1ead8'); E.stands();
    });
    R(540, 86, 40, 56, '#3a322c'); R(546, 100, 28, 42, '#170f0b'); for (let i = 0; i < 3; i++) E.flame(552 + i * 8, 140, 9 + ((i * 5 + Math.floor(T * 6)) % 5));      // the hearth
    for (const x of [250, 360, 470]) { R(x, 8, 1, 14, '#3a2a1c'); R(x - 3, 22, 7, 4, '#b98a34'); R(x - 2, 21, 5, 1, '#dcae48'); E.flame(x, 22, 4); }      // lamps hung from the beams
    R(176, 84, 14, 9, '#7a5a34'); R(178, 80, 10, 5, '#6b4526'); R(176, 86, 3, 2, '#f2ecd8'); R(187, 86, 3, 2, '#f2ecd8'); R(181, 83, 1, 1, '#1c1310'); R(185, 83, 1, 1, '#1c1310');      // a boar's head over the bar
    const cy = 176 + Math.round(Math.sin(T * 0.6));                                                                // the tavern cat
    E.stands(cy, { open: true }); R(196, cy - 3, 9, 3, '#3a3a3a'); R(204, cy - 5, 4, 4, '#3a3a3a'); R(204, cy - 6, 1, 1, '#3a3a3a'); R(207, cy - 6, 1, 1, '#3a3a3a'); R(193, cy - 4 - (Math.sin(T * 2) > 0 ? 1 : 0), 3, 1, '#3a3a3a'); R(206, cy - 4, 1, 1, '#e8c84a'); E.stands();
    E.stands(164); R(152, 150, 10, 2, '#6b4f2c'); R(155, 152, 2, 12, '#5e4426'); E.stands(164); R(174, 150, 10, 2, '#6b4f2c'); R(177, 152, 2, 12, '#5e4426'); E.stands();      // stools at the bar
    E.sign(88, 24, 'THE CROSSED SWORDS');
    R(64, 28, 1, 12, '#c1c7cc'); R(112, 28, 1, 12, '#c1c7cc');
    // crossed swords over the hearth, barrels by the bar, and the girl who carries the wine
    for (let k = 0; k < 12; k++) { R(548 + k * 2, 62 + k * 2, 2, 2, '#c1c7cc'); R(572 - k * 2, 62 + k * 2, 2, 2, '#c1c7cc'); } R(546, 60, 4, 4, '#8a6230'); R(572, 60, 4, 4, '#8a6230');
    E.stands(178); E.barrel(24, 176); E.barrel(38, 178); E.barrel(31, 164); E.stands();      // (two on the floor and one on top of them: one thing, with the foot of the nearer)
    E.walker(2, 182, 11, { tunic: '#b06a8a', hair: '#3a2a1c', skin: '#d9a57c', apron: '#e8dcc0', item: 'pot', long: true });
    // the talk of the town, pinned up by the door
    { const news = Math.min(6, (G.rivalNews || []).length);
      R(496, 100, 36, 30, '#5e4426'); R(498, 102, 32, 26, '#8a6a3a');
      for (let i = 0; i < news; i++) { const nx = 500 + (i % 3) * 10, ny = 104 + Math.floor(i / 3) * 12; R(nx, ny, 8, 9, '#f1ead8'); R(nx + 1, ny + 2, 5, 1, '#6b573c'); R(nx + 1, ny + 5, 4, 1, '#6b573c'); R(nx + 3, ny - 1, 2, 2, '#a02d22'); }
      E.sign(514, 96, news ? 'TOWN TALK' : 'NO NEWS'); }
    // the man who keeps the book, at his own small table under the town's talk, with his tablet and his strongbox
    { const tv = G.tavern || {}, bet = tv.bet;
      yardHits.push({ x0: 484, y0: 132, x1: 534, y1: 190, tavern: 'book' });
      E.P(520, 160, -1, { tunic: '#4a5a6a', hair: '#8a8478', skin: TOWN_SKINS[2], item: 'scroll' });
      E.stands(166); R(488, 146, 30, 4, '#8a6a3a'); R(488, 146, 30, 1, '#a8834a'); R(491, 150, 3, 16, '#5e4426'); R(512, 150, 3, 16, '#5e4426');
      R(492, 141, 9, 5, '#5e4426'); R(492, 141, 9, 1, '#8a6a3a'); R(496, 143, 2, 2, '#c9a21e');                    // the strongbox
      R(504, 144, 8, 2, '#f1ead8'); R(505, 144, 5, 1, '#6b573c');                                                  // the tablet
      if (bet) for (let k = 0; k < 3; k++) R(503 + k * 3, 142 - (k % 2), 2, 2, '#e8b545');                          // your money on the table
      E.stands();
      E.sign(504, 178, bet ? 'YOUR STAKE IS DOWN' : 'THE BOOK', !!bet);
      // your own men, the night they are stood one
      if (tv.nightDay === G.day) { const lift = Math.sin(T * 1.7) > 0.5 ? 2 : 0;
        E.P(94, 170, 1, { tunic: '#c23b2e', hair: '#2a1c14', skin: TOWN_SKINS[1] }); E.P(124, 170, -1, { tunic: '#a8261c', hair: '#6a4a2a', skin: TOWN_SKINS[3] });
        R(100, 148 - lift, 4, 4, '#c9c2ae'); R(114, 149, 4, 4, '#c9c2ae'); E.sign(109, 184, 'YOUR MEN, AT LIBERTY', true); } }
    // a game of dice in the corner
    yardHits.push({ x0: 132, y0: 150, x1: 200, y1: 192, tavern: 'dice' });
    E.stands(185); R(150, 172, 30, 3, '#8a6a3a'); R(153, 175, 3, 10, '#5e4426'); R(174, 175, 3, 10, '#5e4426'); { const roll = Math.floor(T * 1.5) % 3; R(160 + roll * 3, 169, 3, 3, '#f1ead8'); R(168 - roll, 169, 3, 3, '#f1ead8'); R(161 + roll * 3, 170, 1, 1, '#1c1310'); } E.stands();
    E.P(142, 186, 1, townsman(4)); E.P(190, 186, -1, townsman(7));
    E.lamp(176, 70); E.lamp(400, 100);
  } },

  // ---- your own house: the court, and the household you have hired ----
  facilities: { draw(E) {
    const { R, T } = E, st = G.staff;
    R(50, 58, 490, 66, '#e8dcc0'); R(50, 58, 490, 2, '#f8f0dc'); R(50, 116, 490, 8, '#c9b890'); E.tiles(42, 46, 506, 12);
    for (const x of [80, 142, 204, 372, 434, 496]) { R(x, 72, 14, 20, '#3a2a1c'); R(x, 72, 14, 2, '#8a6a3a'); R(x + 6, 72, 1, 20, '#8a6a3a'); }      // three windows to each side of the door, and none behind it
    // the door: a stone surround under the balcony, and two leaves of oak in it, each of two panels, with a rail of
    // bronze studs across the middle, a ring to each leaf, and a worn step
    R(266, 76, 58, 48, '#cfc3a4'); R(266, 76, 1, 48, '#e6dcc2'); R(323, 76, 1, 48, '#ada083'); R(264, 73, 62, 3, '#ddd2b6'); R(264, 73, 62, 1, '#f4ecd8'); R(264, 76, 62, 1, '#a39679');
    R(270, 79, 50, 45, '#24160d');
    for (const lx of [271, 296]) { R(lx, 80, 23, 44, '#6e4827'); R(lx, 80, 1, 44, '#87592f'); R(lx + 22, 80, 1, 44, '#553619'); R(lx, 80, 23, 2, '#4a2e17');
      for (const py of [85, 105]) { R(lx + 3, py, 17, 14, '#573719'); R(lx + 3, py, 17, 1, '#3c2511'); R(lx + 3, py, 1, 14, '#3c2511'); R(lx + 3, py + 13, 17, 1, '#8a5e33'); R(lx + 19, py, 1, 14, '#8a5e33'); }
      for (let i = 0; i < 4; i++) R(lx + 3 + i * 5, 101, 2, 2, '#d0a648'); }
    R(290, 108, 2, 4, '#d0a648'); R(298, 108, 2, 4, '#d0a648'); R(290, 111, 2, 1, '#8f6e2a'); R(298, 111, 2, 1, '#8f6e2a');
    R(264, 122, 62, 2, '#b3a584'); R(264, 122, 62, 1, '#d2c6a8');
    for (const x of [238, 346]) E.column(x, 73, 47);      // the two columns of the porch: they carry the beam the balcony stands on (below)
    R(233, 66, 125, 3, '#ddd2b6'); R(233, 66, 125, 1, '#f4ecd8'); R(233, 69, 125, 1, 'rgba(0,0,0,.18)');
    E.paving(124, '#d8c9a8', '#c4b490');
    E.shut(250, 150, 340, 168); R(250, 150, 90, 18, '#b8ab94');
    if (sceneSeason() === 3) { R(254, 153, 82, 12, '#c6d9e6'); R(254, 153, 82, 1, '#eef5f9'); R(262, 157, 22, 1, '#a9c3d6'); R(283, 158, 9, 1, '#a9c3d6'); R(306, 161, 18, 1, '#a9c3d6'); R(296, 155, 12, 1, '#f6fafc'); R(270, 162, 9, 1, '#f6fafc'); }      // in winter it is frozen over, as the town's pond is: grey ice, a crack or two, and where the light lies on it
    else { R(254, 153, 82, 12, '#4f8fb8'); E.water(254, 153, 82, 12, { k: 0.5 }); for (let i = 0; i < 4; i++) R(260 + ((i * 23 + Math.floor(T * 6)) % 70), 156 + (i % 2) * 4, 5, 1, '#d6ecf8'); if (E.wx.rain > 0.1) { for (let i = 0; i < 5; i++) { const rp = (T * 1.6 + i * 0.37) % 1; E.ctx().globalAlpha = 0.7 * (1 - rp); R(Math.round(262 + i * 16 - rp * 4), 155 + (i * 3) % 8, Math.round(2 + rp * 8), 1, '#ecf4fc'); } E.ctx().globalAlpha = 1; } }        // the pool in the court
    for (const x of [70, 150, 440, 520]) { E.stands(140); R(x - 8, 132, 16, 8, '#7a5a34');      // the shrubs in their tubs turn with the year: in flower in spring and summer, rust in autumn, bare twigs in winter
      if (E.season === 3) { R(x - 1, 121, 1, 11, '#6b4f2c'); R(x - 4, 124, 3, 1, '#6b4f2c'); R(x - 5, 122, 1, 2, '#6b4f2c'); R(x, 126, 4, 1, '#6b4f2c'); R(x + 4, 123, 1, 3, '#6b4f2c'); R(x + 1, 122, 2, 1, '#7a5f3a'); R(x - 3, 128, 2, 1, '#7a5f3a'); }
      else { R(x - 7, 124, 14, 9, seasonHex('#5d7f3f', E.season)); R(x - 4, 120, 8, 5, seasonHex('#6f8f48', E.season)); if (E.season < 2) R(x - 2, 122, 2, 2, '#e8a0a0'); } E.stands(); }
    // the household: whoever you have taken on, each at his work
    let n = 0;
    const post = (role, x, o, word) => { if (!st[role]) return; const k = n++; E.P(x, 150 + (k % 2) * 6, x < 295 ? 1 : -1, o); E.sign(x, k % 2 ? 185 : 174, `${word} ${E.pips(st[role].skill, 3)}`, st[role].skill >= 3); };
    post('medicus', 104, { tunic: '#f1ead8', hair: '#3a2a1c', item: 'bag' }, 'MEDICUS');
    post('unctor', 196, { tunic: '#5a8a9a', hair: '#2a1c14', item: 'bucket' }, 'UNCTOR');
    post('cook', 376, { tunic: '#a8763a', apron: '#f1ead8', hair: '#2a1c14', item: Math.sin(T * 2) > 0 ? 'ladle' : 'pot' }, 'COOK');
    post('dispensator', 440, { tunic: '#8a8a8a', hair: '#c9c2b2', item: 'scroll' }, 'DISPENSATOR');
    post('scout', 504, { tunic: '#3f7a5a', hair: '#6a4a2a', item: 'scroll' }, 'SCOUT');
    if (!n) E.sign(295, 178, 'NO HOUSEHOLD HIRED YET');
    // the strongbox by the door: fuller the richer you are, and men waiting for it when you owe
    R(336, 112, 22, 12, '#5e4426'); R(336, 112, 22, 2, '#8a6a3a'); R(346, 116, 2, 3, '#e0aa3e');
    for (let i = 0, c = Math.min(14, Math.floor(Math.max(0, G.denarii) / 120)); i < c; i++) R(338 + (i % 7) * 3, 110 - Math.floor(i / 7) * 2, 2, 2, '#e8b545');
    if (G.denarii < 0) { E.P(366, 126, -1, { tunic: '#3a3a44', hair: '#2a1c14', item: 'scroll' }); E.P(380, 128, -1, { tunic: '#4a3a3a', hair: '#8a8a8a' }); E.sign(372, 100, 'THE CREDITORS', true); }
    E.shade(50, 124, 490);
    // what you have built: a plaque on the wall for each, with its pips
    for (let gy = 132; gy < 148; gy += 4) for (let gx = 258 + (gy % 8 ? 0 : 3); gx < 336; gx += 6) R(gx, gy, 3, 2, (gx + gy) % 3 ? '#c9b890' : '#a8452e');      // a mosaic walk up to the door
    R(52, 60, 6, 64, '#d8cdb6'); R(532, 60, 6, 64, '#d8cdb6'); R(52, 60, 1, 64, '#f0e8d6'); R(537, 60, 1, 64, '#b5aa94');
    for (let i = 0; i < 3; i++) { const q = (T * 0.25 + i / 3) % 1; E.ctx().globalAlpha = 0.4 * (1 - q); R(470 + Math.sin(q * 5 + i) * 3 + q * (8 + (E.wx.gust || 0) * 26), 44 - q * (30 - (E.wx.gust || 0) * 10), 3 + Math.round(q * 4), 3, '#d8d4cc'); } E.ctx().globalAlpha = 1; R(468, 40, 6, 8, '#8f8a84');      // the kitchen chimney
    // antefixes along the eaves, a vine up the corner, a balcony over the door
    for (let x = 46; x < 546; x += 18) R(x, 57, 3, 3, '#d06a3e');
    for (let q = 0; q < 26; q++) { const vx = 60 + Math.round(Math.sin(q * 0.9) * 3); if (E.season === 3) { R(vx, 122 - q * 2, 1, 2, '#6b4f2c'); continue; } R(vx, 122 - q * 2, 2, 2, seasonHex(q % 3 ? '#4f7a3a' : '#6f8f48', E.season)); if (q % 5 === 2 && E.season >= 1) R(vx + 2, 121 - q * 2, 2, 2, '#7a2a8a'); }      // (the vine: in leaf from spring, its grapes in summer and autumn, a bare stem in winter)
    R(233, 63, 125, 3, '#8a6a3a'); for (let x = 235; x < 357; x += 6) R(x, 60, 1, 3, '#6b4f2c'); R(233, 59, 125, 1, '#a8834a');      // (the balcony: from column to column, on the beam they carry)
    // those looking for a place wait along the wall
    { const seek = (G.hires || []).filter(h => h.role !== 'faber' && h.role !== 'doctore').length;
      E.stands(127); R(108, 122, 60, 3, '#7a5a34'); R(112, 125, 2, 5, '#5e4426'); R(162, 125, 2, 5, '#5e4426'); E.stands();      // (its foot is said a little behind its legs: whoever waits there stands before it)
      for (let i = 0; i < Math.min(4, seek); i++) E.P(118 + i * 14, 128, 1, townsman(i + 3));
      E.sign(138, 104, seek ? `${seek} SEEKING A PLACE` : 'THE HALL IS EMPTY', seek > 0); }
    // the granary at the corner: sacks, then a store on its staddles, then a garden, then a pig
    { const gl = G.fac.stores || 0, x = 546;
      if (!gl) { E.stands(150); for (let q = 0; q < 2; q++) E.sack(x + 8 + q * 10, 150); E.stands(); }
      else {
        E.stands(152, { deep: 26 });      // (it stands against the wall: there is no going behind it)
        for (const px of [x + 2, x + 16, x + 30]) { R(px, 146, 3, 6, '#8f8a84'); R(px - 1, 144, 5, 2, '#b5aa94'); }
        R(x - 2, 124, 40, 21, '#c9a66a'); R(x - 2, 124, 40, 2, '#dcc08a'); for (let q = 0; q < 6; q++) R(x + 2 + q * 6, 126, 1, 19, '#a8864e'); R(x + 13, 130, 10, 15, '#5e4426');
        if (gl >= 3) E.tiles(x - 6, 114, 48, 10); else { R(x - 6, 116, 48, 8, '#b89a5a'); R(x - 6, 116, 48, 1, '#d0b46e'); for (let q = 0; q < 48; q += 5) R(x - 6 + q, 116, 1, 8, '#9a7e44'); }
        E.stands(152); for (let q = 0; q < gl; q++) E.sack(x - 8 - q * 8, 152); E.stands();
      }
      if (gl >= 2) E.shut(542, 158, 590, 178);      // (nobody walks on the beds)
      if (gl >= 2) for (let r = 0; r < 3; r++) for (let q = 0; q < 6; q++) { R(x - 4 + q * 7, 160 + r * 6, 5, 2, '#6b4f2c'); if (E.season === 3) { if ((q + r) % 2) R(x - 2 + q * 7, 159 + r * 6, 1, 1, '#7a745a'); } else R(x - 3 + q * 7, 158 + r * 6, 3, 2, seasonHex((q + r) % 3 ? '#5d7f3f' : '#8ab04a', E.season)); }      // the kitchen garden
      if (gl >= 3) { const sn = Math.sin(T * 2) > 0.7 ? 1 : 0; E.stands(179); R(x - 28, 170, 12, 6, '#e0a8a0'); R(x - 18 , 171 + sn, 5, 4, '#e0a8a0'); R(x - 14, 173 + sn, 2, 2, '#c98880'); R(x - 27, 176, 2, 3, '#c98880'); R(x - 20, 176, 2, 3, '#c98880'); R(x - 29, 169, 1, 2, '#c98880'); E.stands(); }
      E.sign(x + 14, 110, `GRANARY ${E.pips(gl, 3)}`, gl >= 3); }
    E.sign(470, 28, `THE TABLE: ${RATIONS[G.ration].name.toUpperCase()}`);
    if (G.denarii >= 0) { const net = stipend() - upkeep(); E.sign(392, 108, `${net >= 0 ? '+' : ''}${net} A WEEK`, net >= 0); }
    for (const tx of [228, 362]) { R(tx - 1, 106, 3, 8, '#2e2620'); R(tx, 99, 2, 10, '#6b4a28'); R(tx, 99, 1, 10, '#8a6234'); R(tx - 2, 104, 5, 1, '#2e2620'); R(tx - 2, 97, 5, 3, '#3a2e26'); R(tx - 2, 97, 5, 1, '#5a4a3e'); E.lamp(tx + 1, 97); }      // a torch in an iron bracket on the wall to each side of the door, lit at dusk
  } },

  // ---- the record house: shelves that fill as your chronicle grows ----
  chronicle: { indoor: true, floor: 142, draw(E) {
    const { R, T } = E;
    E.shaft([[440, 54], [510, 54], [452, 188], [350, 188]]);
    R(0, 0, 590, 142, '#8a7a66'); E.brick(0, 6, 590, 136, '#7a6b58'); R(0, 116, 590, 26, 'rgba(60,40,20,.16)'); R(0, 115, 590, 1, '#a39078'); R(0, 0, 590, 6, '#5e4c3a'); E.floor(142, '#6b5a48', '#57483a', 'tiles');
    // the shelves: a scroll for every few entries, so a long history fills the wall
    R(24, 22, 372, 104, '#4a3520'); for (let r = 0; r <= 4; r++) R(24, 22 + r * 26, 372, 3, '#6b4f2c'); for (let c = 0; c <= 12; c++) R(24 + c * 31, 22, 2, 104, '#6b4f2c');
    const scrolls = Math.min(144, Math.floor(G.log.length / 2) + G.day);
    for (let i = 0; i < scrolls; i++) { const cell = i % 48, k = Math.floor(i / 48), cx = 28 + (cell % 12) * 31 + k * 8, cy = 40 - k * 5 + Math.floor(cell / 12) * 26; R(cx, cy, 7, 6, '#f1ead8'); R(cx, cy, 7, 1, '#ffffff'); R(cx + 2, cy + 2, 3, 2, i % 5 ? '#c9c0aa' : '#a02d22'); }
    E.sign(210, 16, `WEEK ${G.day}  -  ${G.tally.wins} WON, ${G.tally.losses} LOST`);
    // the dead of the house: an urn each, on the shelf by the window
    R(416, 70, 120, 3, '#6b4f2c');
    G.fallen.slice(-9).forEach((f, i) => { const x = 424 + i * 13; R(x - 3, 60, 7, 10, '#5a5e64'); R(x - 2, 57, 5, 3, '#7d8288'); R(x - 3, 63, 7, 1, '#3a3d42'); });
    if (G.fallen.length) E.sign(476, 84, `${G.fallen.length} FALLEN`);
    R(440, 20, 70, 34, E.sky.bands[1]); R(438, 18, 74, 3, '#5e4c3a'); R(438, 54, 74, 3, '#5e4c3a'); R(474, 20, 2, 34, '#5e4c3a'); R(438, 36, 74, 2, '#5e4c3a');      // the window
    if (G.won) { for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; R(560 + Math.cos(a) * 9, 40 + Math.sin(a) * 9, 4, 3, '#5d7f3f'); } R(558, 50, 6, 2, '#e8b545'); }      // the laurel, if you have won it
    // the keeper of the rolls, writing
    E.stands(157); R(430, 128, 70, 5, '#6b4f2c'); R(434, 133, 4, 22, '#5e4426'); R(492, 133, 4, 22, '#5e4426'); R(444, 124, 30, 4, '#f1ead8'); R(446, 126, 20 + Math.round((T * 3) % 8), 1, '#6b573c'); E.stands();
    E.P(466, 156, -1, { tunic: '#e8dcc0', hair: '#c9c2b2', item: 'scroll' }); E.stands(157); R(430, 128, 70, 5, '#6b4f2c'); R(444, 124, 30, 4, '#f1ead8'); E.stands();
    // a ladder to the high shelves, and on the far wall a map of the province, coloured in as far as you have walked it
    R(150, 30, 2, 112, '#8a6a3a'); R(166, 30, 2, 112, '#8a6a3a'); for (let y = 40; y < 140; y += 12) R(150, y, 18, 2, '#a8834a');
    R(524, 88, 56, 42, '#5e4c3a'); R(527, 91, 50, 36, '#d7c59c');
    const seen = typeof wildExplored === 'function' ? wildExplored() : 0;
    for (let i = 0; i < 60; i++) { const mx = 529 + (i * 7) % 46, my = 93 + (i * 11) % 32; if (i / 60 < seen) R(mx, my, 4, 3, i % 3 ? '#7e9a4b' : '#5d7f3f'); }
    R(540, 108, 3, 3, '#a02d22'); E.sign(552, 84, `THE PROVINCE: ${Math.round(seen * 100)}%`);
    E.stands(153, { open: true });    R(420, 148, 12, 5, '#c98a4a'); R(430, 145, 5, 5, '#c98a4a'); R(430, 144, 1, 1, '#c98a4a'); R(434, 144, 1, 1, '#c98a4a'); R(417, 150 - (Math.sin(T * 1.5) > 0.6 ? 1 : 0), 4, 1, '#c98a4a'); E.stands();      // the keeper's cat, asleep in the warm
    // a rug under the keeper's table, and a column where the shelves end
    E.bare(() => { R(412, 160, 112, 12, '#7a2a2a'); R(412, 160, 112, 1, '#e8b545'); R(412, 171, 112, 1, '#e8b545'); for (let x = 418; x < 520; x += 12) R(x, 165, 6, 2, '#c9a21e'); });
    R(400, 8, 8, 134, '#b5a894'); R(400, 8, 2, 134, '#d0c4b0'); R(397, 6, 14, 4, '#c9bca8'); R(397, 138, 14, 4, '#9a8e7c');
    // the line of the house: a bust for each generation, on top of the shelves
    { const gen = Math.min(5, G.dynasty ? G.dynasty.gen : 1);
      for (let i = 0; i < gen; i++) { const bx = 34 + i * 22, last = i === gen - 1; R(bx, 14, 10, 8, last ? '#e8e2d2' : '#b5aa94'); R(bx + 2, 8, 6, 7, last ? '#e8e2d2' : '#b5aa94'); R(bx + 2, 8, 6, 2, last ? '#c9c2ae' : '#8f8a84'); R(bx + 3, 11, 1, 1, '#5a4a3a'); R(bx + 6, 11, 1, 1, '#5a4a3a'); } }
    // the festival crowns of the house, hung over the map
    { const n = typeof trophies === 'function' ? trophies() : 0;
      R(524, 78, 56, 2, '#6b4f2c'); if (n) R(524, 58, 56, 20, '#5e4c3a');
      for (let i = 0; i < Math.min(10, n); i++) E.wreath(530 + (i % 5) * 11, 64 + Math.floor(i / 5) * 9, i % 2 ? '#5d7f3f' : '#6f8f48');
      if (n) E.sign(552, 58, `FESTIVAL CROWNS: ${n}`, true); }
    // the champion's cup, while a man of yours holds the title; and the laurels your men have taken
    if (typeof titleYours === 'function' && titleYours()) { E.stands(164); R(540, 150, 12, 14, '#8a7a66'); R(538, 148, 16, 3, '#a39a84'); R(542, 138, 8, 7, '#e8b545'); R(542, 138, 8, 2, '#fff0b0'); R(545, 145, 2, 3, '#b6832c'); R(540, 139, 2, 4, '#e8b545'); R(550, 139, 2, 4, '#e8b545'); E.stands(); E.sign(546, 176, `THE TITLE: ${G.title.name.toUpperCase()}`, true); }
    { const mine = (G.laurels || []).filter(x => !x.hid).length; for (let i = 0; i < Math.min(4, mine); i++) E.wreath(424 + i * 10, 96, '#6f8f48'); if (mine) E.sign(440, 110, `${mine} LAUREL${mine === 1 ? '' : 'S'}`, true); }
    if ((G.bestStreak || 0) >= 3) E.sign(210, 136, `LONGEST RUN OF VICTORIES: ${G.bestStreak}`);
    E.lamp(486, 126); E.lamp(404, 60);
  } },
};
