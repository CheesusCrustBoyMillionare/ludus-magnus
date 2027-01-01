'use strict';
// The picture beside the town. At your own school it is the yard (yard.js); at any other door, in the village or under its walls, it is
// that place: the market with the men who are really for sale, the forge with the smith's real stock on the wall,
// the tavern with the houses' shields hung in order of their renown, and so on. Each is drawn on the yard's canvas
// and its 590 by 190 grid, under the yard's sky and weather, and shows the state of the game as well as the place.

let placeLayer = null, placeMask = null, placeDepth = null, placeLake = null, placeFlesh = null;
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
  market: $t('places.PLACE_TIPS.market.the_slave_market_the_men_on_the'),
  smith: $t('places.PLACE_TIPS.smith.the_forge_the_pieces_hanging_on'),
  arena: $t('places.PLACE_TIPS.arena.the_arena_seen_from_the_street'),
  contracts: $t('places.PLACE_TIPS.contracts.the_forum_each_tablet_on_the'),
  patrons: $t('places.PLACE_TIPS.patrons.the_temple_of_nemesis_the_three'),
  rivals: $t('places.PLACE_TIPS.rivals.the_tavern_the_shields_on_the'),
  facilities: $t('places.PLACE_TIPS.facilities.your_own_house_the_people_in_the'),
  chronicle: $t('places.PLACE_TIPS.chronicle.the_record_house_the_shelves'),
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
function drawPlace(cv, T, tab, plain) {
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
  // What the place paints after somebody goes by the same sheet, and not by which of the two it happened to paint
  // first: who stands in a place changes with the week, and nobody has looked at every week of it. So the dots of
  // whoever has been painted are kept, with the dark line round him and how near he stands (flesh), and what the place paints afterwards is kept off them (spare) unless
  // it stands as near as he does or nearer: a thing that says its foot by that foot, and what says none, the ground
  // or a wall, always, since whoever is in the place stands before those. What hangs in the air before him all the
  // same, a spark, steam, the mark over a spot, says so (E.air). And one who stands behind what the place goes on
  // to paint, a keeper behind his counter, says that of himself (behind: true): he is not kept, and the counter is
  // painted over him. Of two things the later is over the earlier.
  // (placeDepth is kept from one picture to the next only so as not to be made afresh; deep: the lowest foot written
  // down in this picture, and dx0 to dy1 the box of the dots that have one.)
  const depth = placeDepth || (placeDepth = new Uint8Array(590 * 190)); depth.fill(0);
  const flesh = placeFlesh || (placeFlesh = new Uint8Array(590 * 190)); flesh.fill(0);      // (how near he stands whose dot it is, his own or of the line round him, while nothing has been painted over it since; fx0 to fy1: the box of such dots)
  let footNow = 0, deep = 0, dx0 = 590, dy0 = 190, dx1 = 0, dy1 = 0, clipOn = false, clipY = 0, clipKey = 0, clipTo = null, bodyNow = 0;
  let thru = 0, air = 0, drawing = false, shy = false, fx0 = 590, fy0 = 190, fx1 = 0, fy1 = 0;      // (thru: the foot of the thing that is seen through, E.through; air: how deep in E.air the painter is; drawing: the place is painting itself; shy: whoever is being painted says he is behind what comes next)
  const stood = (x, y, w, h) => {
    const x0 = Math.max(0, x), x1 = Math.min(590, Math.round(x + w)), y0 = Math.max(0, y), y1 = Math.min(190, Math.round(y + h)); if (x1 <= x0 || y1 <= y0) return;
    const v = footNow > 0 ? footNow : 0, lim = v || thru, kept = !clipOn && drawing && !air && fx1 > fx0 && deep > lim;      // (kept: somebody nearer may be under it, and he is left as he is written)
    for (let yy = y0; yy < y1; yy++) { const r = yy * 590;
      if (clipOn) { for (let xx = x0; xx < x1; xx++) if (depth[r + xx] <= clipY) { depth[r + xx] = v; flesh[r + xx] = 0; } }      // (what is itself behind something is written down only where it shows)
      else if (kept) { for (let xx = x0; xx < x1; xx++) if (!(flesh[r + xx] > lim)) { depth[r + xx] = v; flesh[r + xx] = 0; } }
      else { depth.fill(v, r + x0, r + x1); if (fx1 > fx0) flesh.fill(0, r + x0, r + x1); } }
    if (x0 < dx0) dx0 = x0; if (x1 > dx1) dx1 = x1; if (y0 < dy0) dy0 = y0; if (y1 > dy1) dy1 = y1; if (footNow > deep) deep = footNow; };
  const wrote = (x0, y0, x1, y1) => { if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > 590) x1 = 590; if (y1 > 190) y1 = 190; if (x1 <= x0 || y1 <= y0) return;      // (so much of somebody has been painted: it is his)
    for (let yy = y0; yy < y1; yy++) { depth.fill(bodyNow, yy * 590 + x0, yy * 590 + x1); flesh.fill(shy ? 0 : bodyNow, yy * 590 + x0, yy * 590 + x1); }
    if (x0 < dx0) dx0 = x0; if (x1 > dx1) dx1 = x1; if (y0 < dy0) dy0 = y0; if (y1 > dy1) dy1 = y1; if (bodyNow > deep) deep = bodyNow;
    if (!shy) { if (x0 < fx0) fx0 = x0; if (x1 > fx1) fx1 = x1; if (y0 < fy0) fy0 = y0; if (y1 > fy1) fy1 = y1; } };
  const lined = (x0, y0, x1, y1) => { if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > 590) x1 = 590; if (y1 > 190) y1 = 190; if (x1 <= x0 || y1 <= y0) return;      // (so much of the dark line round him: his too, though what is behind it shows through it and may yet be painted behind it)
    for (let yy = y0; yy < y1; yy++) flesh.fill(shy ? 0 : bodyNow, yy * 590 + x0, yy * 590 + x1);
    if (!shy) { if (x0 < fx0) fx0 = x0; if (x1 > fx1) fx1 = x1; if (y0 < fy0) fy0 = y0; if (y1 > fy1) fy1 = y1; } };
  const clipFill = function (x, y, w, h) {      // (the layer's fillRect while somebody is painted who may be behind something: only what of each block shows; and what shows of a body, in a solid colour, is written down)
    const X0 = Math.max(dx0, Math.floor(x)), X1 = Math.min(dx1, Math.ceil(x + w)), Y0 = Math.max(dy0, Math.floor(y)), Y1 = Math.min(dy1, Math.ceil(y + h));
    const st = bodyNow > 0 && w > 0 && h > 0 && this.globalAlpha > 0.9 ? this.fillStyle : null, body = typeof st === 'string' && (st[0] === '#' || st[3] === '('), note = body ? wrote : st === SPRITE_INK ? lined : null;      // (the colour is asked for once: a canvas is slow to say what it was told)
    let hid = false;
    for (let yy = Y0; yy < Y1 && !hid; yy++) for (let xx = X0, r = yy * 590; xx < X1; xx++) if (depth[r + xx] > clipY) { hid = true; break; }
    if (!hid || !(w > 0) || !(h > 0)) { clipTo.call(this, x, y, w, h); if (note) note(Math.floor(x), Math.floor(y), Math.ceil(x + w), Math.ceil(y + h)); return; }
    if (Y0 > y) { clipTo.call(this, x, y, w, Y0 - y); if (note) note(Math.floor(x), Math.floor(y), Math.ceil(x + w), Y0); }
    for (let yy = Y0; yy < Y1; yy++) { const top = Math.max(y, yy), hh = Math.min(y + h, yy + 1) - top, r = yy * 590, xa = Math.floor(x), xb = Math.ceil(x + w); let run = -1;
      for (let xx = xa; xx <= xb; xx++) { const open = xx < xb && !(xx >= dx0 && xx < dx1 && depth[r + xx] > clipY);
        if (open) { if (run < 0) run = xx; } else if (run >= 0) { const l = Math.max(x, run); clipTo.call(this, l, top, Math.min(x + w, xx) - l, hh); if (note) note(run, yy, xx, yy + 1); run = -1; } } }
    if (Y1 < y + h) { clipTo.call(this, x, Y1, w, y + h - Y1); if (note) note(Math.floor(x), Y1, Math.ceil(x + w), Math.ceil(y + h)); }
  };
  const bodyAt = y => Math.max(1, Math.min(255, Math.floor(y)));
  // A block the place paints when somebody has been painted: all of it but what would lie on one who stands nearer
  // than f, the foot it says (0: none, and then on nobody).
  const spare = (x, y, w, h, f) => {
    const xb = Math.ceil(x + w), X0 = Math.max(fx0, x), X1 = Math.min(fx1, xb), Y0 = Math.max(fy0, y), Y1 = Math.min(fy1, Math.ceil(y + h)); let hid = false;
    for (let yy = Y0; yy < Y1 && !hid; yy++) for (let xx = X0, r = yy * 590; xx < X1; xx++) if (flesh[r + xx] > f) { hid = true; break; }
    if (!hid) return ctx.fillRect(x, y, w, h);
    if (Y0 > y) ctx.fillRect(x, y, w, Y0 - y);
    for (let yy = Y0; yy < Y1; yy++) { const top = Math.max(y, yy), hh = Math.min(y + h, yy + 1) - top, r = yy * 590; let run = -1;
      for (let xx = x; xx <= xb; xx++) { const open = xx < xb && !(xx >= fx0 && xx < fx1 && flesh[r + xx] > f);
        if (open) { if (run < 0) run = xx; } else if (run >= 0) { ctx.fillRect(run, top, Math.min(x + w, xx) - run, hh); run = -1; } } }
    if (Y1 < y + h) ctx.fillRect(x, Y1, w, y + h - Y1);
  };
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
  const R = (x, y, w, h, c) => { const X = Math.round(x), Y = Math.round(y), hard = typeof c === 'string' && (c[0] === '#' || c[3] === '(') && ctx.globalAlpha > 0.9; ctx.fillStyle = c;      // (hard: a solid colour, '#...' or 'rgb(...)': a shadow or a light laid over the ground is not a thing standing on it)
    // (while the place paints itself, and somebody has been painted: a thing with a foot is kept off whoever stands nearer, the shadow that goes with it too; and what has no foot, off everybody)
    if (!drawing || clipOn || air || fx1 <= fx0 || !(w > 0) || !(h > 0)) ctx.fillRect(X, Y, w, h);
    else if (footNow) { const f = footNow > 0 ? footNow : thru; if (deep > f) spare(X, Y, w, h, f); else ctx.fillRect(X, Y, w, h); }
    else if (hard) spare(X, Y, w, h, 0); else ctx.fillRect(X, Y, w, h);
    if (lx1 > lx0 && hard) dry(X, Y, w, h);      // (painted over water: it is water no longer)
    if ((footNow || thing) && hard) { if (footNow) stood(X, Y, w, h);
      if (thing && !quiet && footNow >= 0) { if (Y < thing.top) thing.top = Y;
        if (Y + h >= thing.y - 3 && Y <= thing.y + 3) { if (X < thing.x0) thing.x0 = X; if (X + w > thing.x1) thing.x1 = X + w; } } }      // (and it comes down to the foot of the thing: the thing is as wide as this on the ground)
  };
  // A picture behind a question or in the opening has no labels or prices.
  const signs = !plain && !(typeof cineOn === 'function' && cineOn());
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
  // (kind: it is an animal, yardAnimal, and the box that is kept of it is as wide as a horse and as high as its rider)
  const lit = [], watch = canLight && (scene.indoor || sky.night > 0.2);
  const hid = p => { if (deep > p.z) for (let yy = Math.max(0, dy0 - p.by); yy < p.h && p.by + yy < dy1; yy++) for (let xx = Math.max(0, dx0 - p.bx); xx < p.w && p.bx + xx < dx1; xx++) if (depth[(p.by + yy) * 590 + p.bx + xx] > p.z) p.m[yy * p.w + xx] = 1; };      // (nor any on what of him is behind a thing that stands nearer: see behind, above)
  const seen = (x, y, d, o, kind, z) => { if (watch) { const w = kind ? 72 : 28, h = kind ? 60 : 50; if (z === undefined) z = y; const p = { x, y, z: clipOn ? Math.max(z, clipY) : z, d, o, kind, bx: x - (w >> 1), by: y - h + 2, w, h, m: new Uint8Array(w * h) }; hid(p); lit.push(p); } };      // (z: how near it is, where that is not where its feet are)
  const layerCtx = ctx, fill0 = layerCtx.fillRect;
  if (watch) layerCtx.fillRect = function (x, y, w, h) {
    fill0.call(this, x, y, w, h);
    let solid = -1;
    for (let i = 0; i < lit.length; i++) {
      const p = lit[i], x0 = Math.max(0, Math.floor(x) - p.bx), x1 = Math.min(p.w, Math.ceil(x + w) - p.bx), y0 = Math.max(0, Math.floor(y) - p.by), y1 = Math.min(p.h, Math.ceil(y + h) - p.by);
      if (x1 <= x0 || y1 <= y0) continue;
      if (solid < 0) solid = this.globalAlpha > 0.9 && typeof this.fillStyle === 'string' && this.fillStyle[0] === '#' ? 1 : 0;      // (a shadow or a wash laid over him hides nothing)
      if (!solid) return;
      for (let yy = y0; yy < y1; yy++) p.m.fill(1, yy * p.w + x0, yy * p.w + x1);
    }
  };
  // In rain and in snow whoever is out in a street of the town has his hood up, as on the map of it: all but the
  // master, who is not drawn here, a man of stone, and whoever says he has none (hood: false: a man up for sale).
  // So have the people at a landmark out in the country; in the wilds and on the road nobody is dressed for it.
  const hoodsUp = !scene.indoor && (!scene.wild || String(tab).indexOf('land_') === 0) && ((wx.rain || 0) > 0.25 || (wx.snow || 0) > 0.25);
  const folk = [], person = (x, y, d, o) => {
    if (hoodsUp && o.hood === undefined && o.tunic) o = Object.assign({}, o, { hood: shade(o.tunic, 0.62) });
    if (host && y >= 140 && !o.moving && o.swing === undefined && o.sweep === undefined && o.hand === undefined && !o.sit && Math.abs(host.x - x) < 46 && Math.abs(host.x - x) > 3 && Math.abs(host.y - y) < 30) { d = host.x > x ? 1 : -1; if (o.face) { o = Object.assign({}, o); delete o.face; } }
    if (sunL) o = Object.assign({ light: sunL }, o);
    if (scene.indoor) o = Object.assign({}, o, { cast: castOf(x, y) });
    if ((!thing || thing.list) && !quiet && !o.moving) solid.push([x - 4, y - 3, x + 4, before(y), y - 38]);      // (he stands still, and is not part of a thing that answers for the ground he is on, nor of the school: nobody walks through him)
    folk.push([x, y, d, o]); shy = !!o.behind; behind(y, () => yardPerson(ctx, x, y, d, o), true); shy = false; seen(x, y, d, o); };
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
  const walkers = []; let visit = null;
  const walkY = (x, y) => { let out = y; for (const r of inWay) { if (y < r[1] || y >= r[3]) continue; const dx = x < r[0] - 6 ? r[0] - 6 - x : x > r[2] + 6 ? x - r[2] - 6 : 0; if (dx < 26) { const k = 1 - dx / 26, e = k * k * (3 - 2 * k); out = Math.max(out, Math.round(y + (Math.min(186, r[3] + 1) - y) * e)); } } return out; };
  const E = {
    T, R, sky, wx, night: sky.night, games: isGamesDay(), snow: snowK, season: SE, key: tab,
    P0: (x, y, d, o) => { if (sunL) o = Object.assign({ light: sunL }, o); if (scene.indoor) o = Object.assign({}, o, { cast: castOf(Math.round(x), Math.round(y)) }); shy = !!o.behind; behind(Math.round(y), () => yardPerson(ctx, Math.round(x), Math.round(y), d, o), true); shy = false; seen(Math.round(x), Math.round(y), d, o); },      // one who is not among the people of the place: the master himself
    ctx: () => ctx,
    bare,
    // what hangs in the air before whoever is in the place, and is painted on him too: a spark, bees, the mark over a spot. It stands on nobody's ground
    air: f => { air++; quiet++; try { return f(); } finally { air--; quiet--; } },
    // what is painted from here on stands with its foot at y, and whoever is further up the picture is behind it; E.stands() ends it (see depth, above)
    // (the ground at that foot is nobody's to walk on: o is { deep, open }, see placeSolid)
    stands: (y, o) => { footNow = y > 0 ? Math.min(255, Math.round(y)) : 0; thingBegin(footNow, o); },
    // what is painted from here on is what shows through such a thing (the ground between the spokes of a wheel): whoever is behind the thing shows there too
    through: () => { if (footNow > 0) thru = footNow; footNow = -1; },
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
    // a person on the street, feet at x, y; d is 1 facing right, -1 left (o.behind: he stands behind what the place goes on to paint, and that is painted over him)
    P: (x, y, d, o) => person(Math.round(x), Math.round(y), d, Object.assign({ tunic: '#8a4a3a' }, o)),
    // An animal, its feet at x, y and the middle of its body over them; d is 1 facing right (yardAnimal, in yard.js:
    // kind and o are its). It is written down as it is painted and is lit as the people of the place are; and one
    // that stands still is in the way as they are, as long as its body (and its legs out before and behind it, if
    // it lies) and three dots back (o.deep: further), unless it says it is walked through (o.open: a cat, a dog at
    // somebody's heel; o.behind: it is behind what the place goes on to paint, a lion behind its bars). One that is painted while a thing is (between E.stands(y) and E.stands(): the sheep in a
    // fold, a cat on a heap of sacks) is of that thing, as near as its foot and no more in the way than it is; one
    // that is up on a thing painted before it says the foot of that (o.foot: a goat on a ledge).
    animal: (kind, x, y, d, o) => { x = Math.round(x); y = Math.round(y); o = Object.assign({ T }, o); if (sunL) o.light = sunL; if (scene.indoor) o.cast = castOf(x, y);
      const of = thing && !thing.list && footNow > y, z = o.foot || (of ? footNow : y);
      if (!o.open && !o.moving && !o.foot && (!thing || thing.list) && !quiet) { const K = BEAST_ART[kind] || ANIMALS[kind], half = (K.bw >> 1) + (o.lie ? 5 : 0); solid.push([x - half, y - (o.deep || 3), x + half, before(y), y - (K.lh || 0) - (K.bh || 8)]); }
      shy = !!o.behind; behind(z, () => yardAnimal(ctx, kind, x, y, d, o), true); shy = false; seen(x, y, d, o, kind, z); },
    // someone walking the length of the picture and coming round again
    walker: (i, y, speed, o) => { const ph = (((i * 137 + T * speed) % 660) + 660) % 660, dark = yardSky(T - (speed > 0 ? ph : 660 - ph) / (Math.abs(speed) || 1)).night > 0.6; if (dark && i > 0) return; const x = ph - 35, lap = Math.floor((i * 137 + T * speed) / 660), k = Math.abs(i * 5 + lap * 3) % 8, carry = (o && o.item) || dark ? {} : k === 1 ? { item: 'basket' } : k === 3 ? { item: 'jar' } : k === 5 ? { item: 'sack' } : {}; walkers.push([Math.round(x), walkY(x, y), speed > 0 ? 1 : -1, Object.assign({ tunic: '#8a4a3a', moving: true, walk: T * 9 + i }, o, carry)]); },      // some of them are carrying something home, and not the same thing each time they come by. After dark all but one have gone in, as on the map of the town, and he carries nothing: it is the hour at which each came into the street that says so, and whoever was on his way when night fell goes on to the end of it
    passer: (x, y, d, o) => { walkers.push([Math.round(x), Math.round(y), d, Object.assign({ tunic: '#8a4a3a' }, o)]); },      // one who crosses the place by a way of his own: painted with the walkers, once everything that stands in it is, so that he cuts nothing he passes before out of what is known of it
    visit: (x, y, o, goods) => { visit = () => townVisit(E, walkY, x, y, o, goods); },
    sign: (x, y, text, gold) => { if (signs) late.push(() => sceneSign(ctx, x, y, text, gold)); },
    price: (x, y, amount) => { if (signs) late.push(() => townPrice(E, x, y, amount)); },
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
  drawing = true; scene.draw(E); drawing = false; footNow = 0; thingEnd();
  if (visit) visit();
  walkers.sort((a, b) => a[1] - b[1]);
  for (const [wx0, wy0, wd, wo] of walkers) person(wx0, wy0, wd, wo);      // (behind whoever stands nearer than he passes)
  placeSolid[tab] = solid;            // (before the master of the house is asked where he is: he comes in round what stands there)
  if (snowK > 0.03) { const caps = placeSnowCaps(placeLayer, [tab, cv.width, G.day, typeof tier === 'function' ? tier() : 0].join(), T); if (caps) { ctx.globalAlpha = snowK; ctx.drawImage(caps, 0, 0, 590, caps.height); ctx.globalAlpha = 1; } }
  // and the master of the house, if he has come in. He is drawn where he stands in the depth of the picture: over
  // whoever is further off, behind whoever is nearer; and so are the cat, and the dog, the children and the pigeons
  // that go along the foot of it (each is written down as it is painted: see behind, above).
  const guest = placeGuest(E, tab), town = !scene.indoor && !scene.wild;      // (town: the cat, the dog, the children and the pigeons of a street; none of them out in the country)
  // PASS 17: a cat, sat where it can see everything; its eyes show in the dark. (No cat at a place out in the country.
  // scene.cat: where it sits and which way it looks, in a place that has something standing where it would.)
  if (town) { const at = scene.cat || [tab.length % 2 ? 22 + (tab.length * 7) % 30 : 540 + (tab.length * 5) % 30, 150, tab.length % 2 ? 1 : -1]; E.animal('cat', at[0], at[1], at[2], { c: ['#3a322c', '#c98a4a', '#e8e2d2', '#8a8478'][tab.length % 4], seed: tab.length, eyes: sky.night > 0.4 ? '#c8f060' : null, open: true }); }
  if (guest) { guest.marks(); behind(guest.y, () => guest.draw(), true); }
  if (town && wx.rain < 0.4) {      // a dog with business of its own goes through, now and then: by day, and one that set out by day gets where it was going
    const cyc = ((T + tab.length * 17) % 61) / 14, d = tab.length % 2 ? 1 : -1;
    if (cyc < 1 && yardSky(T - cyc * 14).night < 0.6) E.animal(tab.length % 3 ? 'dog' : 'hound', d > 0 ? -20 + cyc * 640 : 610 - cyc * 640, 184, d, { c: ['#8a6a4a', '#c9b48a', '#3a322c'][tab.length % 3], seed: tab.length, moving: true, walk: T * 12, wag: true, open: true });
  }
  if (town && wx.rain < 0.3) {     // PASS 16: two children, one after the other, right across the picture: none sets out in the dusk, and those who have run on
    const cyc = ((T + tab.length * 29) % 47) / 9;
    if (cyc < 1 && yardSky(T - cyc * 9).night < 0.45) { const d = tab.length % 2 ? -1 : 1, cx = d > 0 ? -20 + cyc * 640 : 610 - cyc * 640; behind(178, () => sceneChild(ctx, cx, 178, d, T * 14, '#b85a48'), true); behind(181, () => sceneChild(ctx, cx - d * (16 + Math.sin(T * 2) * 5), 181, d, T * 14 + 2, '#5a8a9a'), true); }
  }
  if (town && sky.night < 0.5 && wx.rain < 0.3) {      // pigeons, wherever people are
    const up = ((T + tab.length * 17) % 61) / 14, fl = up > 0.05 && up < 0.5 ? (up - 0.05) / 0.45 : 0, roost = clamp((sky.night - 0.36) / 0.14, 0, 1), rk = roost * roost * (3 - 2 * roost);      // PASS 35: they go up together when the dog comes through, wheel, and settle again. In the dusk they go up to the roofs to roost, and come down from them in the morning
    for (let i = 0; i < 6; i++) {
      const px = 60 + ((i * 163 + tab.length * 37) % 470), py = 176 + (i % 2) * 6, d = i % 2 ? 1 : -1;
      if (fl > 0 || rk > 0) {
        const a = Math.sin(fl * Math.PI) * (1 - rk), x = px + Math.sin(fl * 6 + i) * 40 * a + d * rk * (50 + i * 8), y = py - a * (70 + i * 6) - rk * (py + 6);
        yardPigeon(R, { x, y, d: rk ? d : Math.cos(fl * 6 + i) > 0 ? 1 : -1, state: 'fly', p: 0, t: rk ? 0 : fl }, i % 4, false, T + i);
      } else behind(py, () => yardPigeon(R, { x: px, y: py, d, state: 'sit' }, i % 4, true, T + i), true);
    }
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
      const own = Object.assign({}, p.o, { lightOnly: true, light: { la: a1, lc: c1, ra: a2, rc: c2, ta, tc, mask: { x: p.bx, y: p.by, w: p.w, h: p.h, m: p.m } } });
      if (p.kind) yardAnimal(ctx, p.kind, p.x, p.y, p.d, own); else yardPerson(ctx, p.x, p.y, p.d, own);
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
const TOWN_SHAWLS = ['#dbb66a', null, '#a44630', null, '#ece1bd', null, '#505e84'];
const townsman = i => ({ tunic: TOWN_TUNICS[i % 9], skin: TOWN_SKINS[i % 4], hair: i % 2 ? '#2a1c14' : '#6a4a2a', shawl: TOWN_SHAWLS[i % TOWN_SHAWLS.length] });

// The horn sounds at the gate. The player holds the brass at his mouth with one hand
// and supports it with the other. Between calls he lowers the bell to his knee.
function arenaHorn(play) {
  return { staff: 1, tunic: '#a8261c', hair: '#2a1c14', stripe: '#e3b04a', shawl: '#f4c260',
    hand: play ? [5, -30] : [4, -21], far: play ? [10, -32] : null, face: play ? 'up' : undefined,
    on(P, A) {
      const gold = '#e8b545', light = '#fff0b0', dark = '#91411d';
      if (play) {
        for (let i = 0; i < 5; i++) {
          const x = 3 + i * 3, y = -31 - i;
          P(x, y, 3, 2, gold); A(x, y, 3, 1, light); A(x + 2, y + 1, 1, 1, dark);
        }
        P(16, -36, 3, 4, gold); P(18, -37, 2, 6, '#b56924'); P(19, -38, 1, 8, light);
        A(16, -36, 3, 1, light); A(18, -34, 1, 3, dark);
        A(5, -31, 2, 2, '#d9a57c'); A(5, -31, 1, 1, '#ffcf9e'); A(10, -32, 2, 1, '#bb8054');
      } else {
        for (let i = 0; i < 4; i++) {
          const x = 4 + i, y = -23 + i * 3;
          P(x, y, 2, 3, gold); A(x + 1, y, 1, 2, light); A(x, y + 2, 1, 1, dark);
        }
        P(6, -11, 4, 3, gold); P(5, -9, 6, 2, '#b56924'); P(4, -8, 8, 1, light);
        A(8, -11, 1, 3, light); A(4, -21, 2, 1, '#d9a57c');
      }
    } };
}

// Someone with business here walks in, shows what he has in hand and takes the same way home.
// He can finish an errand after dark. Even while stopped he is a passer-by, so he never shuts a path.
function townVisit(E, walkY, stop, y, o, goods) {
  const t = E.T % 22;
  if (t < 0 || t >= 16 || yardSky(E.T - t).night > 0.6) return;
  const from = stop < 295 ? -18 : 608, d = from < stop ? 1 : -1, leg = Math.min(t, 6, 16 - t);
  const x = Math.round(from + (stop - from) * leg / 6), lift = clamp(Math.min(t - 6, 10 - t), 0, 1);
  const hx = 4 + Math.round(4 * lift), hy = -19 - Math.round(8 * lift);
  E.passer(x, walkY(x, y), t < 10 ? d : -d, Object.assign(o, {
    moving: true, walk: leg === 6 ? 0 : Math.abs(x - from) * 0.24, hand: [hx, hy],
    face: lift > 0.8 ? 'up' : undefined, on: (P, A) => goods(P, A, hx + 2, hy)
  }));
}

function townRoll(P, A, x, y) {
  P(x, y - 2, 9, 4, '#c99b60'); A(x, y - 2, 9, 2, '#fff0bd'); A(x + 7, y - 1, 2, 2, '#926439');
  P(x + 3, y - 3, 2, 6, '#9b2822'); A(x + 3, y - 1, 2, 2, '#f4bf54');
}
function townBlade(P, A, x, y) {
  P(x, y - 15, 2, 15, '#839099'); A(x, y - 15, 1, 13, '#f5f1de'); P(x, y - 16, 1, 1, '#fff7cf');
  P(x - 2, y - 2, 6, 2, '#b17a32'); A(x - 2, y - 2, 6, 1, '#f8ce63'); P(x, y, 2, 4, '#733e25'); A(x, y + 3, 2, 1, '#edb246');
}
function townBasket(P, A, x, y) {
  P(x + 1, y - 3, 7, 3, '#829338'); P(x + 3, y - 4, 3, 4, '#b52c22'); A(x + 4, y - 4, 2, 1, '#ffb565');
  P(x, y, 9, 4, '#9b6032'); A(x, y, 9, 1, '#f4c76d'); A(x + 1, y + 2, 7, 1, '#c38c42'); P(x + 1, y + 4, 7, 1, '#774425');
}
function townWine(P, A, x, y) {
  P(x + 1, y - 6, 4, 10, '#a74b2c'); P(x, y - 3, 6, 6, '#ba6034'); P(x, y - 7, 6, 2, '#e18347');
  A(x, y - 2, 6, 1, '#edbd67'); A(x + 1, y - 1, 1, 3, '#eb9656'); A(x + 5, y - 3, 1, 6, '#873a27');
}
function townToken(P, A, x, y) {
  P(x, y - 3, 4, 4, '#aa6127'); A(x, y - 3, 4, 1, '#ffdf85'); A(x + 1, y - 2, 2, 2, '#edaf39'); A(x + 1, y - 2, 1, 1, '#fffcd6');
}

// The selected price has a bright denarius. When the purse falls short the coin is split and the figures turn red.
function townPrice(E, x, y, price) {
  const { R, T } = E, short = G.denarii < price, rim = short ? '#cb593a' : '#d99c35', light = short ? '#ffad8a' : '#ffe9a0';
  R(x + 1, y, 3, 5, rim); R(x, y + 1, 5, 3, rim); R(x + 1, y + 1, 3, 3, light);
  if (short) { for (let i = 0; i < 5; i++) R(x + i, y + 4 - i, 1, 1, '#401719'); }
  else { R(x + 2, y + 1, 1, 3, rim); R(x + 1 + Math.round(1 + Math.sin(T * 4)), y, 1, 2, '#fffddd'); }
  provText(E.ctx(), String(price), x + 7, y, light);
}

// The lanista, in the picture of whatever place he has gone into (vil.inside, see village.js). He comes in at the side
// the door is on, goes to whatever is being read in the list beside the picture, and points it out; with nothing of
// the place's chosen, he waits where a visitor would. Sent somewhere else (vil.leaving, see village.js) he goes back to the door at a good pace, and only then comes out on the map of the town. For each place: where he comes in, the line he walks, where he
// waits, and (point) what he should be pointing at just now: { x, y } of the thing, and frame: [w, h] to ring it.
// One piece of the smith's stock as the list beside the picture draws it (drawItemArt, in art.js), but as big as it is on
// a man: the list's 32 dots taken down to the size the piece has on whoever stands in the picture (forgeSize), with the
// dark line and the shadow of the list's drawing put round it again at that size. It hangs from its top middle at x, y.
// It is made once, on a sheet of its own at the picture's scale, and set down from that at every frame. Gives the size
// it was hung at ([w, h]), or nothing where there is no page to make a sheet on.
const forgeSheets = new Map();
function forgeSize(it) {      // (dots across its longer side: a man stands 38)
  if (it.slot === 'weapon') return ['trident', 'spear'].includes(WEAPON_NAMES[it.cls]) ? 22 : 15;
  return { head: 10, chest: 13, arms: 12, legs: 12, shoulders: 9 }[it.slot] || 12;
}
function forgeSheet(ctx, it, hook) {
  if (typeof drawItemArt !== 'function' || typeof document === 'undefined' || !ctx.getTransform) return null;
  const k = Math.round(ctx.getTransform().a) || 1, key = itemSaid(it) + '@' + k + (hook ? 'h' : '');
  let sheet = forgeSheets.get(key);
  if (sheet === undefined) {
    if (forgeSheets.size > 80) forgeSheets.clear();      // (stock long sold)
    sheet = forgeSmall(it, k, hook); forgeSheets.set(key, sheet);
  }
  return sheet;
}
function forgeHang(ctx, sheet, x, y) {
  ctx.drawImage(sheet, x - Math.floor(sheet.w / 2) - 1, y - 1, sheet.w + 2, sheet.h + 2);
}
function forgeArt(ctx, it, x, y) {
  const sheet = forgeSheet(ctx, it);
  if (!sheet) return null;
  forgeHang(ctx, sheet, x, y);
  return [sheet.w, sheet.h];
}
// The cloth takes the whole drawing. For a peg or a hook, take the colours before the outline and shadow go on.
// A black eye slit belongs to the helm just as much as the shine on its nose.
function forgeSmall(it, k, hook) {
  const N = ITEM_N, dots = [], big = document.createElement('canvas'); big.width = big.height = N;
  const b = big.getContext('2d'); if (!b) return null;
  drawItemArt(b, it.slot, it.r, it.cls, { fit: it.fit, mw: it.mw, relic: it.relic, seed: it.id, dots });
  let x0 = N, y0 = N, x1 = -1, y1 = -1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (dots[j * N + i] !== undefined) {
    x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j);
  }
  if (x1 < 0) return null;
  // A hook has twelve dots, two of them for the line. The pegs leave room for the selection frame.
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, size = hook ? 10 : forgeSize(it);
  const f = Math.min(1, (FORGE_PEG.step - 4) / bw, size / Math.max(bw, bh)), w = Math.max(1, Math.round(bw * f)), h = Math.max(1, Math.round(bh * f));
  const cells = [], S = 4;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let n = 0, r = 0, g = 0, bl = 0, light = -1, bright;
    for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
      const sx = x0 + Math.floor((i + (u + 0.5) / S) * bw / w), sy = y0 + Math.floor((j + (v + 0.5) / S) * bh / h);
      const c = dots[sy * N + sx]; if (c === undefined) continue;
      const red = c >> 16, green = (c >> 8) & 255, blue = c & 255, sum = red + green + blue;
      if (sum > light) { light = sum; bright = c; }
      n++; r += red; g += green; bl += blue;
    }
    // A narrow shaft can fill as little as a quarter of a dot. Give a bright edge a little more of the dot it shares.
    if (n < S * S / 4) continue;
    const gleam = light > 480 && light * n > r + g + bl + 120 * n ? n / 2 : 0;
    cells[j * w + i] = [(r + (bright >> 16) * gleam) / (n + gleam), (g + ((bright >> 8) & 255) * gleam) / (n + gleam), (bl + (bright & 255) * gleam) / (n + gleam)];
  }
  const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? null : cells[j * w + i]);
  const sheet = document.createElement('canvas'); sheet.width = (w + 2) * k; sheet.height = (h + 2) * k; sheet.w = w; sheet.h = h;
  const c = sheet.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0);
  const hex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const rim = [];      // (the line round it as the list draws it: ink under it and on the right, its own colour gone dark on the lit side)
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const own = at(i, j); if (own) { rim.push([i, j, hex(own)]); continue; }
    const lit = at(i + 1, j) || at(i, j + 1), dark = at(i - 1, j) || at(i, j - 1);
    if (lit || dark) rim.push([i, j, dark ? '#1c1310' : mixHex(hex(lit), '#1c1310', 0.6)]);
  }
  c.fillStyle = 'rgba(0,0,0,.4)'; for (const [i, j] of rim) if (i < w && j < h) c.fillRect(i + 2, j + 2, 1, 1);
  for (const [i, j, col] of rim) { c.fillStyle = col; c.fillRect(i + 1, j + 1, 1, 1); }
  sheet.original = big;
  return sheet;
}
// Where the pieces hang: the first peg, and how far each is from the next.
const FORGE_PEG = { x: 338, y: 94, step: 20 };

// The flue widens into an iron hood above the brick arch. The smith binds another pair of ribs in brass as the forge grows.
function forgeHearth(R, lv, flick) {
  R(24, 84, 104, 56, '#573d32');
  for (let i = 0; i < 7; i++) {
    const y = 84 + i * 8;
    for (let a = 24 - (i % 2) * 8; a < 128; a += 16) {
      const x = Math.max(24, a), w = Math.min(128, a + 16) - x - 1;
      if (i >= 2 && i < 6 && x >= 44 && x + w <= 108) continue;
      R(x, y, w, 7, ['#905a41', '#854d39', '#754332'][(a / 8 + i * 2) % 3]); R(x, y, w, 1, '#a46b4a');
    }
  }
  R(22, 81, 108, 5, '#6b5442'); R(22, 81, 108, 1, '#b79772'); R(24, 86, 104, 2, '#4b3429');
  R(56, 6, 40, 35, '#292525'); R(58, 6, 3, 35, '#50413a'); R(90, 6, 4, 35, '#1d1918');
  for (let i = 0; i < 10; i++) {
    const x = 54 - 2 * i, y = 36 + 4 * i, w = 152 - 2 * x;
    R(x, y, w, 4, '#342d29'); R(x, y, 6 + i, 4, '#483b34'); R(x + w - 8 - i, y, 8 + i, 4, '#241e1a');
    for (const d of [-1, 1]) {
      const a = 75 + d * (16 + 2 * i), b = 75 + d * (6 + i);
      R(a, y, 3, 4, lv >= 1 ? '#bc8142' : '#655446'); R(b, y, 2, 4, lv >= 3 ? '#c28b46' : '#52463d');
      if (i % 3 === 1) { R(a, y + 1, 1, 1, '#efcf94'); R(b, y + 1, 1, 1, '#caab83'); }
    }
  }
  for (const [x, y] of [[52, 33], [30, 75]]) {
    const w = 152 - x * 2;
    R(x, y, w, 6, '#211c19'); R(x, y, w, 1, lv >= 2 ? '#be8648' : '#725f4c');
    for (let a = x + 3; a < x + w - 2; a += 8) R(a, y + 2, 2, 2, lv >= 4 ? '#f0c46a' : '#8d7766');
  }
  for (let q = 0; q < 5; q++) R(30 - q * 4, 4 + q * 5, 92 + q * 8, 6, 'rgba(0,0,0,.07)');
  R(44, 100, 64, 30, '#170f0b');
  for (const d of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const a = 72 + d * (7 + i * 8), y = 91 + i * (i + 1) / 2;
      R(a, y, 7, 9, '#594030'); R(a, y, 7, 6, '#b6946d'); R(a, y, 7, 1, '#dec094');
      R(a, y + 7, 7, 2, '#763a20');
    }
    const x = d < 0 ? 36 : 108;
    for (let i = 0; i < 4; i++) { R(x, 104 + i * 6, 8, 5, '#997450'); R(x, 104 + i * 6, 8, 1, '#b9936c'); }
    R(d < 0 ? 42 : 108, 104, 2, 26, `rgba(255,146,68,${(0.65 * flick).toFixed(2)})`);
  }
  R(72, 89, 8, 11, '#c49a69'); R(71, 89, 10, 2, '#ebcd92'); R(74, 94, 4, 4, '#925831');
  R(34, 130, 84, 4, '#482e22'); R(34, 130, 84, 1, '#cc8452'); R(39, 131, 73, 1, '#885239');
}

// The piece the smith lets go cheap is pictured on the cloth above the rail, from the same sheet as its peg.
// When it sells, the hammer and anvil of the shop show there again.
function forgeCloth(E, pride) {
  const { R } = E, sheet = pride && forgeSheet(E.ctx(), pride);
  for (const x of [334, 478]) {
    R(x, 6, 2, 51, '#211d1b');
    for (let y = 8; y < 56; y += 5) { R(x - 1, y, 4, 3, '#756450'); R(x, y, 2, 2, '#2a2420'); }
    R(x - 6, 57, 14, 3, '#925b2b'); R(x - 6, 57, 14, 1, '#e6b15c'); R(x - 3, 60, 8, 2, '#5b3721'); E.lamp(x + 1, 57);
  }
  R(360, 16, 92, 4, '#704728'); R(360, 16, 92, 1, '#cf9951');
  for (const x of [362, 446]) { R(x, 13, 4, 9, '#985b2c'); R(x, 13, 4, 2, '#edbf6b'); }
  for (let i = 0; i < 7; i++) { const x = 371 + i * 10; R(x, 15, 6, 5, '#923328'); R(x, 15, 1, 5, '#d96040'); }
  R(369, 20, 74, 40, '#832a24'); R(369, 20, 74, 3, '#591f1d');
  for (let i = 0; i < 9; i++) {
    const x = 369 + i * 4, w = 74 - i * 8;
    R(x, 60 + i, w, 1, '#832a24'); R(x, 61 + i, w, 1, '#e0aa4b');
  }
  for (const d of [-1, 1]) {
    const x = 405 + d * 33;
    R(x, 20, 2, 40, '#d59739'); R(x - 1, 20, 1, 40, '#571e1d');
    for (let i = 0; i < 6; i++) {
      const a = 405 + d * (19 + Math.round(7 * Math.sin(i * 0.5))), y = 56 - i * 4;
      R(a, y, 2, 4, '#e0ac48'); R(a - 2 * d, y - 1, 2, 3, '#f9ce68'); R(a + 2 * d, y - 1, 2, 2, '#cc8035');
    }
  }
  if (sheet) E.ctx().drawImage(sheet.original, 390, 26, 32, 32);
  else {
    R(393, 45, 26, 3, '#efbf64'); R(397, 48, 18, 3, '#d59038'); R(401, 51, 10, 4, '#d59038'); R(398, 55, 16, 2, '#efbf64');
    for (let i = 0; i < 9; i++) R(396 + i * 2, 41 - i, 3, 2, '#f0c263');
    for (let i = 0; i < 6; i++) R(406 + i, 26 + i * 2, 9, 2, i === 0 || i === 5 ? '#fff0a2' : '#dea64a');
  }
}

// The sparks leave the point of the blow in a fan, turning down under their own weight and fading to red.
function forgeSparks(E, age, heat) {
  E.air(() => {
    for (let i = 0; i < 2 + Math.round(5 * heat); i++) {
      const p = age / 0.14, dx = (i % 2 ? -1 : 1) * (7 + i * 2), dy = 19 + (i * 5) % 13;
      const x = 218 + dx * p, y = 125 - dy * p + 26 * p * p;
      if (p > 0.12) E.R(x - Math.sign(dx), y + Math.sign(dy - 52 * p), 1, 1, p < 0.6 ? '#ff9a4a' : '#c55a28');
      E.R(x, y, 1, 1, p < 0.75 ? '#ffe9a0' : '#ff9a4a');
    }
  });
}

const sceneGuests = {};
const GUEST = {
  smith: () => { const stock = G.smith.stock.slice(0, 8), i = stock.findIndex(it => it.id === ui.isel);
    return { door: 568, y: 160, wait: 338, point: i >= 0 ? { x: FORGE_PEG.x + i * FORGE_PEG.step, y: 107, frame: [20, 30] } : null }; },      // he waits by the end of the bench, clear of the rack and the notice at the door
  contracts: () => { const offers = (G.contracts || []).slice(0, 8), i = offers.findIndex(c => c.id === ui.csel);
    return { door: 20, y: offers.length > 4 && i >= 0 ? 158 : 150, wait: 150, point: i >= 0 ? { x: 221 + (i % 4) * 34, y: 87 + Math.floor(i / 4) * 21 } : null }; },
  market: () => { const men = (G.market || []).slice(0, 6), i = men.findIndex(m => m.id === ui.msel);
    return { door: 570, y: 182, wait: 430, point: i >= 0 ? { x: 238 + i * (men.length > 4 ? 27 : 36), y: 104, frame: [24, 50] } : null }; },
  rivals: () => { const rows = G.houses.map(H => ({ id: H.id, p: H.prestige })).concat([{ p: G.fame, you: true }]).sort((a, b) => b.p - a.p), i = rows.findIndex(h => h.id !== undefined && h.id === ui.hsel);
    return { door: 14, y: 162, wait: 130, point: i >= 0 ? { x: 196 + i * 62, y: 47 } : null }; },
  patrons: () => ({ door: 20, y: 176, wait: 330, point: null }),
  arena: () => ({ door: 20, y: 176, wait: 250, point: null }),
  facilities: () => ({ door: 20, y: 176, wait: 248, point: null }),
  chronicle: () => ({ door: 20, y: 162, wait: 214, point: null }),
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
  if (Gs.token !== vil.insideT) { const in0 = guestFree(tab, o, o.door, o.y); Gs.token = vil.insideT; Gs.x = in0.x; Gs.y = in0.y; Gs.d = o.door > 295 ? -1 : 1; Gs.t = T; Gs.entered = T; Gs.walk = 0; Gs.goal = null; Gs.sel = null; Gs.rk = null; }      // just in: he starts at the door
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
  if (pt && pt.frame && !lv) {
    const [fw, fh] = pt.frame, l = pt.x - fw / 2, top = pt.y - fh / 2;
    for (const a of [0, 1]) for (const b of [0, 1]) {
      const x = l + a * (fw - 1), y = b ? top + fh : top + (tab === 'market' ? 5 : 0);      // below the price, even on the taller frame
      R(x - a * 5 - 1, y - 1, 8, 3, '#472918'); R(x - 1, y - b * 5 - 1, 3, 8, '#472918');
      R(x - a * 5, y, 6, 1, '#f5d584'); R(x, y - b * 5, 1, 6, '#f5d584');
      if (Math.sin(T * 4) > 0) R(x - a, y - b, 2, 2, '#fff6c1');
    }
  }
  }, draw() {
    // His greeting at the door and his pointer are part of his figure, in the same light as his hand.
    const age = T - Gs.entered, look = { tunic: '#f1ead8', hair: '#4a3320', moving, walk: Gs.walk, item: 'lanista', stripe: '#7a2a8a', laurel: true, staff: true,
      on(P, A) {
        P(-3, -27, 3, 3, '#a36b24'); A(-3, -27, 2, 2, '#ffda66'); A(-3, -27, 1, 1, '#fff1b2');
        P(-5, -18, 5, 5, '#633a26'); A(-5, -18, 5, 2, '#a56535'); A(-3, -17, 1, 2, '#ffcc57');
      }
    };
    if (!moving && pt && !lv && !goal) {
      const ax = (pt.x - X) * d - 2, ay = pt.y - Y + 26, n = Math.hypot(ax, ay) || 1;
      const reach = clamp(n - (pt.frame ? 18 : 11), 12, 30) + Math.round(Math.sin(T * 2.2));
      look.face = 'up'; look.hand = [5 + Math.round(6 * ax / n), -26 + Math.round(8 * ay / n)];
      look.held = { to: [2 + Math.round(reach * ax / n), -26 + Math.round(reach * ay / n)], c: '#a47536', tip: '#ffd465' };
    } else if (!lv && !goal && age >= 0 && age < 1.2) {
      const wave = Math.sin(age * Math.PI / 1.2);
      look.hand = [3 + Math.round(6 * wave), -17 - Math.round(16 * wave)];
    }
    E.P0(X, Y, d, look);
  } };
}
// The dealer and the three traders stretch striped canvas over their stands. Each scallop lifts with its stripe.
function marketAwning(E, x, y, n, w, h, dye) {
  const { R, T, wx } = E, g = wx.gust || 0;
  for (let i = 0; i < n; i++) {
    const a = x + w * i, c = i % 2 ? '#f6ecd2' : dye, fold = shade(c, 0.72);
    const hem = y + h + (g > 0.02 ? Math.round(Math.sin(T * 7 - i * 0.9 + x * 0.1) * g * 1.5) : 0);
    R(a, y, w, hem - y, c); R(a, y, 1, hem - y, fold); R(a + 1, y + 1, w - 2, 1, shade(c, 1.18));
    R(a, hem - 2, w, 2, fold); R(a + 1, hem, w - 2, 1, fold); R(a + 2, hem + 1, w - 4, 1, shade(c, 0.54));
    R(a + 1, hem - 2, w - 2, 1, i % 2 ? '#c99750' : '#f3cc76');
  }
  R(x, y, n * w, 1, '#644329');
}

// A man in the pen or on the little dais wears the dealer's colours but keeps the face he has on the block.
function marketMan(g, tunic, stripe) {
  return { seed: faceSeed(g), tunic, stripe, skin: g.look ? g.look.skin : '#c9966c', hair: g.look ? g.look.hair : '#2a1c14' };
}

// A bay of the street wall. The dark opening is set back from the face of the arch. The city's piers carry a
// carved capital, and the Great Arena has a gilded key and a red band of running squares under the cornice.
function arenaBay(R, x, y, W, t, upper) {
  const hollow = '#21181a', reveal = '#51382b', joint = W.d, gold = t >= 3 ? '#ca8b31' : W.l;
  R(x - 3, y + 6, 21, 20, joint); R(x, y + 8, 16, 18, hollow); R(x + 2, y + 6, 12, 2, hollow); R(x + 4, y + 4, 8, 2, hollow);
  R(x + 13, y + 9, 3, 17, reveal); R(x + 11, y + 7, 3, 2, reveal); R(x + 5, y + 5, 7, 1, reveal);
  for (const d of [-1, 1]) {
    const edge = x + 8 + d * 9;
    R(edge - 1, y + 9, 2, 17, W.l); R(edge - d * 2 - 1, y + 6, 3, 2, W.l); R(edge - d * 4 - 1, y + 4, 3, 2, W.l);
    R(edge - 2, y + 10, 4, 1, joint);
  }
  R(x + 6, y + 3, 4, 3, gold); R(x + 7, y + 6, 2, 1, gold);
  R(x - 10, y + 3, 6, 23, W.l); R(x - 6, y + 3, 2, 23, joint);
  if (t > 1) {
    R(x - 9, y + 7, 1, 15, W.c); R(x - 11, y + 6, 8, 1, joint); R(x - 12, y + 4, 10, 2, W.l);
    R(x - 11, y + 22, 8, 2, W.l); R(x - 12, y + 24, 10, 1, joint);
  }
  if (t >= 3) {
    R(x - 11, y + 2, 30, 2, '#88352d'); for (let q = 0; q < 5; q++) R(x - 10 + q * 6, y + 2, 3, 1, '#f4c56a');
  }
  if (upper) { R(x, y + 21, 16, 5, W.c); R(x, y + 21, 16, 1, W.l); R(x, y + 25, 16, 1, joint); }
}

// Small figures of victory on the ledge of the upper gallery, with a palm raised beside each head.
function arenaVictory(R, x, y, imperial) {
  const c = imperial ? '#ffdb73' : '#f3e8cd', d = imperial ? '#ad6c2c' : '#ab936b';
  R(x - 3, y + 5, 6, 10, d); R(x - 2, y + 4, 4, 10, c); R(x - 1, y, 3, 4, c); R(x + 1, y + 2, 1, 1, d);
  R(x + 2, y + 6, 3, 2, c); R(x + 4, y + 1, 1, 8, c); R(x + 5, y, 1, 4, c);
  R(x - 4, y + 14, 8, 2, c); R(x - 4, y + 16, 8, 1, d);
}

// Only heads and shoulders are seen above the rail. A few hands go up together when the stands roar.
function arenaBench(E, x, y, i) {
  const call = (E.T + 3) % 11 < 1.5, lift = Math.sin(E.T * 3 + i * 1.3) > 0.5 ? 1 : 0;
  const R = E.R, skin = TOWN_SKINS[i % 4], tunic = TOWN_TUNICS[(i * 5) % 9], h = y - 5 - lift;
  R(x - 1, h, 3, 3, skin); R(x - 1, h - 1, 3, 1, i % 4 ? '#44261b' : '#c6a16c');
  R(x - 2, h + 3, 5, 2 + lift, tunic); R(x - 2, h + 3, 1, 2 + lift, shade(tunic, 0.68));
  if (call && i % 3) { const dx = i % 2 ? -3 : 3; R(x + dx, h, 1, 4, skin); R(x + dx, h - 1, 1, 1, '#ebc7a0'); }
}

// The bookmaker and the token seller tie their awnings to a spar. The stitched edge hangs in scallops.
function arenaStallRoof(R, x, y, n, col) {
  const dark = shade(col, 0.65), lit = shade(col, 1.24);
  R(x, y + 6, n * 6, 3, 'rgba(31,16,12,.35)');
  for (let i = 0; i < n; i++) {
    const u = x + i * 6, c = i % 2 ? '#f1e4bf' : col, hem = i % 2 ? '#bd9f6d' : dark;
    R(u, y, 6, 6, c); R(u, y + 1, 6, 1, i % 2 ? '#fff4d8' : lit); R(u + 5, y + 2, 1, 4, hem);
    R(u, y + 5, 6, 1, hem); R(u + 1, y + 6, 4, 1, c); R(u + 2, y + 7, 2, 1, hem);
  }
}

// The eagle over the gate has a short hooked bill, spread wings and a thunderbolt in its talons.
function arenaEagle(R, x, y) {
  const gold = '#efb63e', shadow = '#985322', light = '#fff0a1';
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const u = x + d * (3 + i * 2), v = y + 1 - i;
      R(u - 1, v, 2, 7 - i, shadow); R(u - 1, v, 2, 4 - (i >> 1), gold); R(u - 1, v, 2, 1, light);
    }
    R(x + d * 2 - 1, y + 7, 2, 4, shadow);
  }
  R(x - 2, y, 5, 7, gold); R(x - 1, y - 3, 4, 4, light); R(x + 3, y - 2, 2, 2, gold); R(x + 1, y - 2, 1, 1, '#522218');
  R(x, y + 1, 1, 4, light); R(x - 1, y + 7, 3, 5, gold); R(x - 7, y + 8, 15, 1, gold); R(x - 6, y + 9, 13, 1, shadow);
}

// The herald's two standards and the colours on the cord over the gate. Each device fits a square nine dots across.
const ARENA_SILKS = {
  hunt:       ['#44623d', '#efd097', ['..#...#..', '.##...##.', '.##.#.##.', '....#....', '..#####..', '.#######.', '.#######.', '.##...##.', '.........']],
  melee:      ['#295075', '#ede6d3', ['##.....##', '.##...##.', '..##.##..', '...###...', '....#....', '.#.###.#.', '..##.##..', '.#.#.#.#.', '#.......#']],
  funeral:    ['#39313d', '#dcd2be', ['..#####..', '...###...', '.#######.', '#.#####.#', '.#######.', '..#####..', '...###...', '...###...', '..#####..']],
  tourney:    ['#285949', '#fed46c', ['.........', '..#...#..', '.##...##.', '#.#...#.#', '##.....##', '.#.#.#.#.', '.##...##.', '...###...', '..#...#..']],
  triumph:    ['#882532', '#ffdc7f', ['....#....', '#...#...#', '.#..#..#.', '...###...', '##.###.##', '...###...', '.#..#..#.', '#...#...#', '....#....']],
  saturnalia: ['#773557', '#ffefd4', ['..#####..', '.#######.', '.##...##.', '##....###', '##.....#.', '####.....', '######...', '.........', '########.']],
  mars:       ['#972a20', '#ffcd60', ['..#####..', '.#######.', '###...###', '#..###..#', '..#####..', '..#######', '..##..#..', '..##..#..', '...#.....']]
};
function festivalStandard(E, x, y, silk) {
  const { R, T } = E, [cloth, trim, rows] = silk, sw = sceneSwing(T, x, E.wx.gust, 0.14);
  const lay = (u, v, w, h, c) => sceneCloth(E.ctx(), x + u, y + v, w, h, c, sw, y);
  R(x - 3, y - 1, 21, 2, '#593920'); R(x - 3, y - 1, 21, 1, '#c49347');
  for (const dx of [-4, 17]) R(x + dx, y - 2, 2, 3, trim);
  lay(0, 0, 15, 21, cloth); lay(0, 0, 2, 21, shade(cloth, 0.65)); lay(12, 0, 2, 21, shade(cloth, 1.22));
  for (const v of [2, 18]) lay(0, v, 15, 1, trim);
  for (let u = 0; u < 15; u += 2) lay(u, 21, 1, 1 + (u % 4 ? 1 : 0), trim);
  rows.forEach((line, v) => { for (let u = 0; u < line.length; u++) if (line[u] === '#') lay(3 + u, 6 + v, 1, 1, trim); });
}

// The gilt boss between two sprays of laurel is the one seen from the square. Behind it the plaster is
// painted red, with a little of the old colour left between the teeth of the cornice.
function forumPorch(R) {
  for (const [x, n] of [[26, 17], [379, 23]]) {
    const length = n * 8 + 1;
    R(x, 39, length, 6, '#8c3a28'); R(x, 39, length, 1, '#56271c');
    for (let q = 0; q < n; q++) {
      const u = x + q * 8 + 1;
      R(u, 41, 6, 1, '#edbe78'); R(u, 42, 1, 2, '#edbe78'); R(u + 3, 43, 4, 1, '#edbe78'); R(u + 5, 42, 1, 1, '#edbe78');
    }
  }
  R(164, 46, 214, 2, '#aa8160');
  for (let x = 165; x < 376; x += 5) { R(x, 46, 3, 2, '#fff2cd'); R(x, 48, 3, 1, '#c7b192'); }
  for (const x of [172, 358]) {
    R(x - 3, 49, 18, 1, '#f9edd4'); R(x - 1, 53, 14, 2, '#b49b6d');
    for (const dx of [-1, 9]) {
      R(x + dx, 50, 4, 4, '#916747'); R(x + dx + 1, 50, 3, 3, '#edc682'); R(x + dx + 1, 51, 2, 1, '#926133');
    }
    R(x, 55, 12, 1, '#fff3cf'); R(x + 2, 57, 1, 57, '#d6c8ac'); R(x + 7, 57, 1, 57, '#fff5d6');
    R(x - 1, 115, 14, 2, '#b6a98e'); R(x - 1, 115, 14, 1, '#fff5db');
  }
  for (let i = 0; i < 10; i++) {
    const x = 166 + i * 10, y = 28 - i * 2, w = 210 - i * 20;
    R(x, y, w, 2, '#f3ead3'); R(x, y, 10, 1, '#ae462d'); R(x + w - 10, y, 10, 1, '#ae462d');
    R(x + 8, y + 1, w - 16, 1, '#c1a987');
    if (w > 44) { R(x + 17, y, w - 34, 2, '#77271f'); R(x + 22, y + 1, w - 44, 1, '#923722'); }
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const x = 270 + d * (11 + 5 * i), y = 26 - Math.floor(i * i / 20);
      R(x - 2, y, 5, 1, '#f6d182'); R(x - 1, y - 2, 3, 2, '#c68632'); R(x + d, y - 3, 2, 2, '#ffdc82');
      if (i < 7) R(x, y + 1, 3, 1, '#dc9b40');
    }
    for (let i = 0; i < 3; i++) {
      const x = 270 + d * (34 + i * 11);
      R(x - 4, 38, 9, 2, '#b49b6d'); R(x - 2, 36, 5, 6, '#b49b6d'); R(x - 1, 37, 3, 4, '#f7ecd1');
    }
  }
  R(264, 18, 14, 7, '#713721'); R(267, 15, 8, 12, '#87471b'); R(265, 18, 12, 6, '#e5a23e'); R(267, 16, 8, 10, '#e5a23e');
  R(267, 18, 8, 6, '#b67324'); R(268, 18, 6, 4, '#ffdb74'); R(268, 18, 3, 1, '#fff3b6'); R(267, 17, 6, 1, '#fbe59e');
  R(266, 9, 10, 1, '#985726'); R(268, 6, 6, 3, '#e8b545'); R(270, 3, 2, 4, '#ffe493'); R(268, 8, 6, 1, '#ac6930');
}

// The tablet and its company's pack carry the same colour of wax. The wheel and the crossed swords can occur together.
function forumTablet(R, x, y, c, seal, selected) {
  const D = (typeof CONTRACTS !== 'undefined' && CONTRACTS[c.type]) || {}, blades = D.danger >= 0.3;
  const paper = c.asked ? '#efb743' : '#f5e7c3', edge = c.asked ? '#ffed9f' : '#fff8e3', ink = '#51351f';
  if (selected) {
    R(x - 2, y - 2, 30, 20, '#ffdb70'); R(x - 1, y - 1, 28, 18, '#422412');
    for (const u of [x - 3, x + 26]) for (const v of [y - 2, y + 15]) R(u, v, 3, 3, '#fff0a4');
  } else R(x + 1, y + 2, 26, 16, 'rgba(36,19,9,.44)');
  R(x, y, 26, 16, paper); R(x, y, 26, 1, edge); R(x, y, 1, 15, edge); R(x, y + 15, 26, 1, c.asked ? '#ae631e' : '#bca878');
  R(x + 11, y - 2, 4, 3, '#733121'); R(x + 12, y - 2, 2, 2, '#cd4830'); R(x + 12, y - 2, 1, 1, '#ffa453');
  R(x + 2, y + 2, 9, 9, blades ? '#872f22' : '#3d613c');
  if (blades) {
    for (let q = 0; q < 7; q++) { R(x + 3 + q, y + 3 + q, 1, 1, '#fff3cf'); R(x + 9 - q, y + 3 + q, 1, 1, '#fff3cf'); }
    for (const dx of [3, 7]) R(x + dx, y + 8, 3, 1, '#ffc463');
  } else {
    for (const dx of [3, 8]) { R(x + dx, y + 4, 2, 3, '#cfdf8a'); R(x + (dx === 3 ? 4 : 7), y + 7, 2, 2, '#ecdd84'); }
    R(x + 6, y + 9, 1, 1, '#ffdf72');
  }
  if (D.travel) {
    R(x + 13, y + 2, 4, 6, ink); R(x + 12, y + 3, 6, 4, ink); R(x + 13, y + 3, 4, 4, paper); R(x + 14, y + 4, 2, 2, ink);
  }
  const start = D.travel ? 19 : 12;
  R(x + start, y + 3, 24 - start, 1, ink); R(x + start, y + 6, 22 - start, 1, '#976c43');
  // A cut for each week of work and a dark stud for each man wanted.
  for (let q = 0; q < Math.min(8, c.days || 1); q++) R(x + 12 + (q % 4) * 2, y + 9 + Math.floor(q / 4) * 2, 1, 1, ink);
  for (let q = 0; q < Math.min(4, c.size || 1); q++) R(x + 2 + q * 4, y + 12, 3, 2, '#39281b');
  R(x + 20, y + 12, 2, 5, '#a22e21'); R(x + 23, y + 12, 1, 5, '#b54522');
  R(x + 20, y + 9, 4, 6, ink); R(x + 19, y + 10, 6, 4, ink);
  R(x + 20, y + 10, 4, 4, seal); R(x + 20, y + 10, 2, 1, shade(seal, 1.6)); R(x + 22, y + 12, 2, 2, shade(seal, 0.7));
}

// Packs beside the milestone. One bound roll per job. As each week passes the gold thread goes further
// along the braid. The pack is taken away when the men come home.
function forumPack(E, x, J, seal) {
  const R = E.R, gone = clamp((G.day - J.start) / Math.max(1, J.end - J.start), 0, 1);
  E.stands(168);
  R(x, 159, 9, 9, '#4c2b1a'); R(x + 1, 160, 7, 6, '#a97239'); R(x, 165, 9, 1, '#754523');
  R(x, 156, 9, 4, '#733425'); R(x + 1, 156, 7, 3, '#b7432b'); R(x + 1, 156, 7, 1, '#f79a58');
  for (const dx of [1, 7]) { R(x + dx, 156, 1, 9, '#412516'); R(x + dx, 159, 1, 2, '#d09c57'); }
  R(x + 2, 160, 5, 5, '#4c2b1a'); R(x + 3, 161, 3, 3, seal);
  R(x, 159, 9, 1, '#352114'); if (gone > 0) R(x, 159, Math.ceil(9 * gone), 1, '#ffdf78');
  E.stands();
}

// The changer weighs a coin, waits for the beam to settle and takes it back. The pans hang straight
// from the ends of the beam, even when the coin has pulled one of them down.
function forumScales(E) {
  const { R, T } = E, beat = T % 5, on = beat >= 1 && beat < 4, reach = beat < 1.4 || beat > 3.6;
  const tilt = on ? (beat < 1.6 && Math.sin((beat - 1) * 11) < 0 ? 0 : 1) : 0;
  E.P(150, 117, 1, { tunic: '#6a7a4a', hair: '#8a8a8a', hood: false, face: 'down', apron: '#cfbc92', hand: reach ? [1, -17 + tilt] : [4, -24] });
  E.at(119, () => {
    R(138, 106, 24, 13, '#6b4f2c'); R(137, 105, 26, 2, '#94703f'); R(137, 105, 26, 1, '#c79051');
    R(140, 108, 20, 7, '#473023'); R(141, 109, 18, 5, '#815332');
    for (const u of [144, 154]) { R(u, 110, 2, 2, '#d8ae5b'); R(u, 112, 2, 1, '#442a19'); }
    for (let q = 0; q < 3; q++) {
      const h = q === 1 ? 4 : q === 2 && on ? 1 : 2;
      R(139 + q * 3, 105 - h, 3, h, '#b37528'); R(139 + q * 3, 105 - h, 3, 1, '#ffe58e');
    }
    R(155, 98, 2, 7, '#b17b37'); R(153, 104, 6, 1, '#e6bc67');
    for (let q = -5; q <= 5; q++) R(155 + q, 99 - Math.round(tilt * q / 5), 1, 1, '#f1ce80');
    R(155, 98, 2, 2, '#fff1b0');
    for (const d of [-1, 1]) {
      const x = 155 + d * 5, y = 99 - tilt * d;
      R(x, y + 1, 1, 2, '#bca76f'); R(x - 2, y + 3, 5, 1, '#f2c454'); R(x - 1, y + 4, 3, 1, '#965b23');
      if (d > 0) R(x, y + 1, 2, 2, '#8c9397');
      else if (on) R(x - 1, y + 2, 3, 1, '#ffefab');
    }
  });
}

// The scribe fills two lines with the reed in his hand, then reaches for the inkwell.
function forumScribe(E) {
  const { R, T } = E, step = Math.floor(T * 4) % 16, dip = step >= 12;
  const tip = dip ? 556 : 548 + step % 6, row = dip ? 100 : step < 6 ? 102 : 103;
  E.P(541, 117, 1, { tunic: '#e8dcc0', hair: '#2a1c14', hood: false, face: 'down', stripe: '#783430',
    hand: [tip - 545, row - 121], on: P => {
      for (let i = 0; i < 7; i++) P(tip - 541 - Math.floor(i / 2), row - 117 - i, 1, 1, i < 2 ? '#291b16' : '#eac26d');
    } });
  E.at(119, () => {
    R(546, 104, 12, 2, '#b58247'); R(547, 106, 10, 13, '#6b4f2c'); R(548, 107, 8, 10, '#533322');
    R(547, 102, 8, 2, '#f9eac9'); R(547, 101, 1, 3, '#dbc79d');
    if (step) R(548, 102, Math.min(6, step), 1, '#674831');
    if (step > 6) R(548, 103, Math.min(5, step - 6), 1, '#896546');
    R(555, 101, 3, 3, '#211e22'); R(556, 100, 1, 1, '#5f6570');
  });
}

// The school has a small copy of the goddess in the doorway. Its wings belong to the stone figure.
function templeWings(R, mid, light, shadow) {
  const pair = (x, y, w, h, c) => { R(x, y, w, h, c); R(-x - w, y, w, h, c); };
  for (let i = 0; i < 4; i++) {
    const x = 11 - i * 2, y = -12 + i * 3;
    pair(x, y, 2, 9, shadow); pair(x, y, 1, 8, mid);
    pair(x - 1, y + 2, 2, 4, mid); pair(x, y, 2, 1, light); pair(x - 1, y + 2, 1, 2, light);
  }
}
function templeWheel(R, x, y, g, gl, gd) {
  R(x - 2, y - 4, 5, 1, gl); R(x - 2, y + 4, 5, 1, gd);
  for (const d of [-1, 1]) {
    R(x + d * 4, y - 2, 1, 5, d < 0 ? gl : g);
    R(x + d * 3, y - 3, 1, 1, gl); R(x + d * 3, y + 3, 1, 1, g);
  }
  R(x - 3, y, 7, 1, g); R(x, y - 3, 1, 7, g); R(x, y, 1, 1, gl);
}

// The eagle and the measure of corn on the standards are struck again on the faces of the altars.
function templeSeal(R, x, y, eagle, c) {
  if (eagle) {
    R(x - 1, y - 2, 2, 5, c); R(x, y - 3, 2, 1, c); R(x - 2, y + 2, 4, 1, c);
    for (let i = 0; i < 3; i++) { R(x - 2 - i, y - 1 - i, 1, 2, c); R(x + 1 + i, y - 1 - i, 1, 2, c); }
  } else {
    R(x - 4, y, 8, 1, c); R(x - 3, y + 1, 6, 2, c);
    for (let i = -1; i <= 1; i++) { const h = i ? 3 : 4; R(x + i * 2, y - h, 1, h, c); R(x + i * 2 - 1, y - h + 1, 1, 1, c); }
  }
}

function templeShrine(E, x, sh) {
  const { R } = E;
  E.stands(144);
  R(x - 13, 143, 27, 2, 'rgba(0,0,0,.16)'); R(x - 12, 140, 24, 4, '#b8ab94'); R(x - 12, 140, 24, 1, '#e2d7bd'); R(x - 12, 143, 24, 1, '#9c907a');
  if (!sh) {      // the stone that marks the place
    R(x - 4, 135, 8, 5, '#a89d86'); R(x - 4, 135, 8, 1, '#ddd4bd'); R(x + 2, 136, 2, 4, '#87796a'); R(x - 2, 137, 3, 1, '#837564');
    for (const u of [-9, 6]) { R(x + u, 138, 3, 2, '#667c42'); R(x + u + 1, 136, 1, 3, '#96ab5b'); }
  }
  if (sh >= 3) {      // the two columns carry a blue gable high enough to clear the tips of her wings
    R(x - 11, 69, 42, 69, '#56312d'); R(x - 10, 73, 40, 59, '#713533');
    for (let i = -7; i < 31; i += 6) { R(x + i, 73, 2, 59, '#8b4237'); R(x + i + 2, 73, 1, 59, '#622b2a'); }
    for (const u of [x - 16, x + 27]) { E.column(u, 74, 66); R(u - 1, 74, 9, 1, '#b37c32'); R(u - 1, 139, 9, 1, '#ac7632'); }
    R(x - 20, 65, 58, 5, '#d8d2c0'); R(x - 20, 65, 58, 1, '#fffaed'); R(x - 20, 68, 58, 2, '#ba7b28'); R(x - 20, 68, 58, 1, '#f6cd62');
    for (let q = 0; q < 7; q++) {
      const w = 28 - q * 4, y = 63 - q * 2;
      R(x + 9 - w, y, w * 2, 2, '#f9f1de'); R(x + 9 - w, y + 1, w * 2, 1, '#c9bfaa');
      if (w > 5) R(x + 14 - w, y, w * 2 - 10, 2, '#415b7b');
    }
    templeWheel(R, x + 9, 60, '#f4b444', '#ffeb86', '#c48735');
  }
  if (sh >= 2) {
    R(x + 8, 139, 18, 1, '#948670'); R(x + 7, 140, 21, 2, 'rgba(41,25,19,.21)');
    // A bronze disc catches the light behind her head, also when she stands in the open.
    R(x + 11, 78, 12, 8, '#ad6a28'); R(x + 13, 75, 8, 13, '#d18f32'); R(x + 14, 75, 6, 1, '#ffe48b');
    R(x + 12, 77, 10, 9, '#efb94d'); E.glow(x + 17, 81, 14);
    R(x + 12, 116, 10, 24, '#c9c2ae'); R(x + 12, 116, 2, 24, '#eee6d1'); R(x + 20, 116, 2, 24, '#a79a86');
    R(x + 10, 114, 14, 3, '#bbab93'); R(x + 10, 114, 14, 1, '#f9f0dd'); R(x + 10, 138, 14, 2, '#aa9e8b');
    R(x + 13, 120, 8, 10, '#99703a'); R(x + 14, 121, 6, 8, '#dbaa49');
    for (let i = 0; i < 3; i++) R(x + 15, 123 + 2 * i, 4 - i, 1, '#7e5027');
    E.at(144, () => E.P(x + 17, 114, -1, { stone: '#e8e2d2', hair: '#c9c2ae', long: true, hood: false, hand: [8, -21],
      on: (P, A) => {
        templeWings((u, v, w, h, c) => P(u + 1, v - 25, w, h, c), '#dcd6c5', '#fff9ea', '#a89e91');
        P(9, -28, 1, 28, '#c69032'); P(8, -29, 3, 2, '#efc25c'); A(8, -29, 2, 1, '#fff3b0');
      } }));
  }
  if (sh >= 1) {      // the school's red and gold below its offering bowl
    R(x - 7, 126, 14, 14, '#d8d2c0'); R(x - 7, 126, 2, 14, '#f8f1e0'); R(x + 5, 126, 2, 14, '#b6ab96');
    R(x - 9, 124, 18, 4, '#c1b59b'); R(x - 9, 124, 18, 2, '#f8f4ea'); R(x - 9, 137, 18, 3, '#b5a991'); R(x - 9, 137, 18, 1, '#eee6d2');
    R(x - 4, 128, 8, 7, '#862e29'); R(x - 3, 128, 6, 8, '#bf3e28'); R(x - 2, 131, 4, 2, '#e8b545'); R(x - 1, 130, 2, 4, '#ffd563');
    R(x - 5, 121, 10, 2, '#704021'); R(x - 3, 123, 6, 1, '#b57b32'); R(x - 5, 121, 10, 1, '#eeaf48');
    E.flame(x, 121, 3 + sh, '#f0e0a0'); E.glow(x, 117, 12 + sh * 2);
  }
  E.stands();
}

// Keep each piece of fixed ornament at the scale of the picture. Its key says which pattern to use.
const placeKept = new Map();
function placePanel(E, key, x, y, w, h, paint) {
  const ctx = E.ctx(), S = sceneKeeps(ctx);
  if (!S) return paint((u, v, a, b, c) => E.R(x + u, y + v, a, b, c));
  let sheet = placeKept.get(key);
  if (!sheet || sheet.width !== w * S) {
    const [cv, p] = sceneKeep(w, h, S);
    paint((u, v, a, b, c) => { p.fillStyle = c; p.fillRect(u, v, a, b); });
    sheet = cv; placeKept.set(key, sheet);
  }
  sceneLay(ctx, sheet, x, y, S);
}

// The devices are those on the banners behind the five lanistae in their portraits.
function tavernShield(R, house) {
  const c = house.col, hi = shade(c, 1.35), lo = shade(c, 0.64), rim = house.you ? '#ffcf54' : '#cc8939', edge = house.you ? '#fff19e' : '#ffe291';
  const iron = '#43291c', gold = '#ffc653', ink = '#1d1721', bone = '#fff1cc';
  // A curved scutum, bound with bronze. The two middle rivets hold the grip to the back.
  R(3, 0, 22, 34, iron); R(0, 3, 28, 28, iron); R(1, 1, 26, 32, iron);
  R(3, 1, 22, 31, rim); R(1, 3, 26, 28, rim); R(2, 2, 24, 1, edge); R(1, 3, 1, 27, edge);
  R(2, 30, 24, 1, '#865329'); R(25, 4, 2, 26, '#935525');
  R(3, 4, 22, 26, c); R(5, 3, 18, 28, c); R(3, 4, 3, 25, hi); R(6, 4, 17, 1, hi);
  R(22, 4, 3, 26, lo); R(6, 29, 16, 1, lo); R(6, 6, 16, 2, lo); R(6, 26, 16, 2, lo);
  for (const v of [6, 26]) {
    R(8, v, 12, 1, rim); R(13, v, 2, 2, edge);
    for (const u of [4, 22]) { R(u, v, 2, 2, iron); R(u, v, 1, 1, edge); }
  }
  if (house.id === 'corvinus') {      // the raven, with a gilt beak and a folded wing
    R(7, 16, 11, 5, ink); R(10, 14, 9, 6, ink); R(14, 11, 6, 5, ink); R(15, 10, 4, 1, ink);
    R(19, 12, 3, 2, gold); R(22, 13, 1, 1, gold); R(17, 12, 1, 1, bone);
    R(6, 20, 4, 2, ink); R(5, 22, 3, 1, ink); R(10, 16, 5, 1, '#676782'); R(8, 18, 5, 1, '#4a465e');
    for (const u of [12, 16]) { R(u, 21, 1, 3, ink); R(u, 23, 3, 1, ink); }
    R(8, 24, 13, 1, gold);
  } else if (house.id === 'vespa') {      // black bands on yellow, and the wasp itself
    for (const v of [10, 16, 22]) R(3, v, 22, 2, ink);
    for (const d of [-1, 1]) {
      const u = 12 + 6 * d;
      R(u, 12, 4, 2, bone); R(u - 2 * d, 14, 4, 2, '#e7e2c1');
      R(u, 18, 3, 1, bone); R(u - d, 19, 3, 1, '#e7e2c1');
    }
    R(12, 10, 4, 11, ink); R(11, 14, 6, 6, ink); R(13, 21, 2, 3, ink);
    R(11, 16, 6, 1, gold); R(12, 19, 4, 1, gold); R(12, 11, 1, 1, bone); R(15, 11, 1, 1, bone);
  } else if (house.id === 'ferox') {      // three hooked claws
    for (let i = 0; i < 3; i++) {
      const u = 6 + i * 5, v = 9 + i;
      for (let j = 0; j < 4; j++) {
        R(u + j + 1, v + j * 3 + 1, 3, 4, '#1c412b'); R(u + j, v + j * 3, 3, 3, '#dbc794');
        R(u + j, v + j * 3, 2, 3, bone);
      }
      R(u + 4, v + 12, 2, 1, bone); R(u + 5, v + 13, 1, 1, bone);
    }
  } else if (house.id === 'dis') {      // the skull
    R(9, 11, 11, 10, ink); R(7, 13, 14, 7, ink); R(10, 20, 9, 5, ink);
    R(8, 12, 12, 7, '#d7bf97'); R(10, 10, 8, 11, bone); R(8, 12, 10, 6, bone); R(11, 20, 6, 4, '#e6d6b1');
    R(9, 15, 4, 3, ink); R(15, 15, 4, 3, ink); R(13, 18, 2, 2, ink);
    R(12, 22, 1, 2, ink); R(15, 22, 1, 2, ink);
  } else if (house.id === 'aquila') {      // the eagle, wings spread
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) {
      const u = 13 + d * (3 + i * 2), v = 14 - i;
      R(u, v, 2, 7 - i, '#9e5822'); R(u, v, 2, 5 - i, gold); R(u, v, 2, 1, bone);
    }
    R(12, 11, 4, 10, gold); R(13, 10, 4, 3, bone); R(17, 11, 2, 2, gold); R(15, 11, 1, 1, ink);
    R(13, 14, 1, 5, bone); R(11, 20, 6, 2, gold); R(10, 22, 2, 2, gold); R(16, 22, 2, 2, gold);
  } else {      // the sword and the laurel of your school
    R(12, 11, 4, 8, '#deac5c'); R(13, 9, 2, 10, bone); R(12, 11, 1, 8, '#fff5cb'); R(15, 11, 1, 8, '#764524');
    R(9, 18, 10, 2, ink); R(9, 18, 10, 1, gold); R(13, 20, 2, 4, ink); R(12, 23, 4, 1, gold);
    for (const d of [-1, 1]) for (let i = 0; i < 5; i++) {
      const u = 13 + d * (8 - Math.max(0, i - 1)), v = 12 + i * 2;
      R(u, v, 2, 3, gold); R(u + d, v, 2, 1, bone);
    }
  }
}

// Two shelves in the shadow of the loft. The wine jars have seals on their necks and bands of slip on their bellies.
function tavernShelves(R) {
  R(16, 33, 122, 50, '#52301e'); R(18, 34, 118, 46, '#62311f'); R(18, 34, 118, 3, '#43241b');
  for (let i = 0; i < 7; i++) {
    const x = 28 + i * 16, c = ['#d56332', '#efaa5a', '#ad3f24'][i % 3], line = i % 3 === 1 ? '#823422' : '#ffdb96';
    R(x - 3, 39, 6, 17, '#502419'); R(x - 6, 44, 12, 8, '#502419'); R(x - 5, 42, 10, 12, '#502419');
    R(x - 5, 44, 10, 7, c); R(x - 4, 43, 8, 10, c); R(x - 2, 40, 4, 15, c); R(x + 3, 44, 2, 7, '#76351e');
    for (const u of [x - 6, x + 3]) { R(u, 40, 3, 1, '#e9a34e'); R(u < x ? u : u + 2, 41, 1, 4, '#cb773b'); }
    R(x - 3, 38, 6, 2, c); R(x - 2, 37, 4, 1, '#5a3223'); R(x - 3, 38, 6, 1, '#ffb964');
    R(x - 1, 40, 2, 3, i % 2 ? '#983125' : '#e5b05a'); R(x - 4, 46, 8, 1, line); R(x - 4, 49, 8, 1, line);
    R(x - 3, 44, 2, 4, '#ffba62'); R(x - 3, 44, 1, 2, '#ffeda7'); R(x, 47, 2, 2, line); R(x - 3, 55, 6, 1, '#b96436');
  }
  for (const y of [56, 80]) {
    R(15, y, 124, 3, '#4a2b1c'); R(15, y, 124, 1, '#b37642'); R(18, y + 3, 118, 2, '#412418');
    for (const u of [19, 74, 130]) R(u, y + 1, 2, 1, '#dcaa62');
  }
  for (const x of [18, 73, 132]) { R(x, 61, 4, 19, '#57311d'); R(x, 61, 1, 19, '#b77b4a'); }
  for (const x of [27, 62, 83, 118]) {
    R(x, 71, 7, 9, '#cb733a'); R(x, 71, 1, 8, '#ffbb71'); R(x + 5, 71, 2, 9, '#934523'); R(x + 1, 68, 4, 4, '#d28043');
    R(x, 68, 6, 1, '#f6b05b'); R(x + 7, 72, 2, 4, '#e9a24e'); R(x, 76, 7, 1, '#7e321f');
  }
  for (const x of [40, 51, 96, 107]) for (let j = 0; j < (x % 2 ? 1 : 3); j++) {
    const y = 76 - j * 3;
    R(x, y, 8, 3, '#b49872'); R(x, y, 8, 1, '#fff6db'); R(x + 1, y + 1, 4, 1, '#ece0c5'); R(x + 2, y + 3, 4, 1, '#e9c892');
  }
  // A string of sausages, a ham on the bone and three salami, bound in twine.
  for (let i = 0; i < 7; i++) {
    const x = 11 + i * 3, y = 11 + Math.round(Math.sin(i / 6 * Math.PI) * 9);
    R(x + 1, y, 1, 7, '#deb477'); R(x, y + 1, 3, 5, i % 2 ? '#7f251d' : '#ab3826'); R(x, y + 2, 1, 2, '#ee7843');
  }
  R(40, 10, 2, 6, '#64442c'); R(40, 14, 2, 5, '#fff0c4'); R(38, 17, 5, 4, '#893422');
  R(34, 20, 11, 10, '#67251c'); R(36, 18, 8, 13, '#b84e30'); R(33, 22, 12, 6, '#c96643');
  R(34, 24, 9, 4, '#f3bc85'); R(35, 25, 7, 3, '#b84331'); R(37, 25, 2, 2, '#ffd998'); R(36, 21, 2, 3, '#ee9560');
  for (let i = 0; i < 3; i++) {
    const x = 133 + 8 * i, y = 14 + (i % 2) * 3;
    R(x + 2, 10, 1, y - 10, '#d3ad74'); R(x, y, 5, 11, '#76251c'); R(x + 1, y - 1, 3, 13, '#a83927');
    R(x + 1, y, 1, 10, '#d65e34'); R(x, y + 2, 5, 1, '#e8a96b'); R(x, y + 8, 5, 1, '#e8a96b');
  }
}

function tavernLamp(E, x, y, hanging) {
  const { R } = E;
  if (hanging) {
    R(x, 8, 1, 6, '#38221b'); R(x - 1, 12, 3, 2, '#bd7d37');
    for (const d of [-1, 1]) for (let i = 0; i < 6; i++) R(x + d * (i + 1), 14 + i * 2, 1, 3, i % 2 ? '#563523' : '#976032');
  } else { R(x - 6, y + 4, 13, 2, '#32211c'); R(x - 3, y + 6, 7, 2, '#4a2a1a'); }
  R(x - 7, y, 15, 2, '#78411c'); R(x - 7, y, 15, 1, '#ffdc76'); R(x - 5, y + 2, 11, 2, '#a76125');
  R(x - 4, y + 2, 4, 1, '#efb449'); R(x - 2, y + 4, 5, 1, '#693c20'); R(x, y + 4, 1, 1, '#ffc44e');
  E.lamp(x, y);
}

// The hand goes to the lip and the cup goes with it. The seated figure's upper body rests six dots lower.
function tavernCup(lift, sit) {
  const f = clamp((lift - 0.42) * 2.5, 0, 1), x = Math.round((sit ? 11 : 7) * (1 - f) + 4 * f), y = Math.round((sit ? -19 : -21) * (1 - f) + (sit ? -25 : -31) * f);
  return { hand: [x, y], cup: false, on: (P, A) => {
    const v = y - (sit ? 6 : 0);
    P(x + 1, v - 2, 4, 4, '#c0a57e'); P(x, v - 2, 6, 1, '#fff1ca'); A(x + 1, v - 2, 4, 1, '#8d2524'); A(x + 1, v - 1, 2, 2, '#f8ddb1');
  } };
}
function tavernTable(R, x, y) {
  R(x - 20, y, 40, 3, '#96532b'); R(x - 20, y, 40, 1, '#e8a95a'); R(x - 20, y + 3, 40, 1, '#452319');
  R(x - 9, y + 10, 18, 2, '#422517'); R(x - 9, y + 10, 18, 1, '#7b4424');
  for (const u of [x - 12, x + 9]) {
    R(u, y + 4, 3, 13, '#4a261b'); R(u, y + 5, 1, 11, '#a66b35'); R(u - 1, y + 4, 5, 2, '#65371f');
    R(u, y + 6, 3, 1, '#bc7940'); R(u + 1, y + 1, 1, 1, '#ffca6c');
  }
}
function tavernMeal(R, x, c, i) {
  R(x - 7, 149, 14, 7, shade(c, 0.78)); R(x - 7, 149, 14, 1, shade(c, 1.3)); R(x - 7, 154, 14, 1, '#e5b24e');
  for (let j = 0; j < 5; j++) R(x - 7 + j * 3, 156, 2, 1, c);
  R(x - 4, 142, 7, 6, '#bf612b'); R(x - 3, 148, 5, 1, '#6c331b'); R(x - 3, 142, 1, 5, '#ef9854');
  R(x - 2, 139, 3, 3, '#b75a29'); R(x - 3, 139, 5, 1, '#ffb951'); R(x + 2, 141, 3, 1, '#dd924b');
  R(x + 4, 142, 1, 3, '#bb6329'); R(x + 3, 145, 2, 1, '#7e381e'); R(x - 4, 144, 7, 1, '#69351c');
  R(x + 4, 148, 5, 1, '#e8cfac');
  if (i === 1) { R(x + 5, 146, 4, 2, '#462337'); R(x + 6, 145, 2, 2, '#ac7397'); R(x + 7, 144, 2, 1, '#8aa749'); }
  else { R(x + 5, 146, 4, 2, '#e69b3e'); R(x + 6, 145, 2, 1, '#ffd17a'); R(x + 7, 146, 1, 1, '#9c5228'); }
}

// A course of flat tiles with a round cover over each joint. The wings and the gallery have the same pitch.
function villaRoof(E, x, y, w) {
  placePanel(E, 'villaRoof' + w, x, y - 7, w, 21, R => {
    R(10, 0, w - 20, 3, '#883e2b'); R(10, 0, w - 20, 1, '#ef9961');
    for (let r = 0; r < 4; r++) {
      const u = 9 - 3 * r, v = 2 + r * 4;
      R(u, v, w - 2 * u, 4, '#803823');
      for (let a = u; a < w - u; a += 6) {
        R(a, v, Math.min(5, w - u - a), 3, ['#c15b35', '#ae4e30', '#c7673e', '#b95733'][((a - u) / 6 + r * 3) % 4]);
        R(a, v, 2, 4, '#df7a46'); R(a, v, 1, 3, '#f09a60');
      }
    }
    R(0, 18, w, 2, '#6d3424'); R(0, 18, w, 1, '#d8804a');
    for (let a = 2; a + 4 <= w; a += 18) { R(a, 17, 4, 4, '#a74d33'); R(a + 1, 16, 2, 4, '#edaa64'); R(a + 1, 18, 2, 1, '#753824'); }
  });
  if (E.season === 3) { E.R(x + 10, y - 8, w - 20, 2, '#edf2ee'); for (let i = 6; i < w - 12; i += 24) E.R(x + i, y + 9, 11, 1, '#d7e4e5'); }
}

// The tools on the shutters are those on the walls of the empty portraits. When a man takes the post his
// colours hang there instead, with as many gold studs on the rail as he has marks of skill.
const VILLA_POSTS = {
  medicus: { x: 104, cloth: '#46786b', tunic: '#f2ecd8', cloak: '#899e8a',
    tool: ['   ##  ', '   #   ', '  #### ', ' # #  #', '  ##   ', '   ### ', '   #  #', '  #### ', ' # #   ', '  ##   ', '   #   '] },
  unctor: { x: 196, cloth: '#356685', tunic: '#4a8192',
    tool: ['  ###  ', '  ###  ', '   #   ', '   #   ', '  ###  ', '   ##  ', '    ## ', '    ## ', '    ## ', '   ##  ', ' ##    '] },
  cook: { x: 388, cloth: '#a4422d', tunic: '#a0623a', apron: '#f2ecd8',
    tool: ['     ##', '     ##', '    ## ', '    ## ', '   ##  ', '   ##  ', '  ##   ', '#####  ', '#####  ', '#####  ', ' ###   '] },
  dispensator: { x: 440, cloth: '#624367', tunic: '#c9bda6', stripe: '#563b68',
    tool: ['#######', '#     #', '# ### #', '#     #', '# ### #', '#     #', '# ### #', '#     #', '# ##  #', '#     #', '#######'] },
  scout: { x: 504, cloth: '#59632d', tunic: '#8a7a5a', cloak: '#546434', boots: '#4b3324',
    tool: ['  ###  ', ' ## ## ', ' #  ## ', '    ## ', '   ##  ', '   ##  ', '   ##  ', '   ##  ', '   ##  ', '   ##  ', '   ##  '] }
};
function villaGallery(E, dark) {
  const { R } = E;
  R(237, 37, 116, 22, '#c4aa85'); R(239, 38, 112, 21, dark ? '#b8743a' : '#54291d');
  if (dark) E.glow(295, 48, 42);
  Object.keys(VILLA_POSTS).forEach((role, i) => {
    const x = 251 + i * 22, s = G.staff[role], post = VILLA_POSTS[role];
    placePanel(E, 'villa.' + role + (s ? '.held' : '.shut'), x - 8, 39, 16, 15, B => {
      B(0, 0, 16, 15, s ? post.cloth : '#a4774d');
      if (s) { B(0, 0, 1, 15, '#e1b365'); B(15, 0, 1, 15, '#e1b365'); B(0, 13, 16, 1, '#e1b365'); }
      else for (let a = 0; a < 16; a += 4) { B(a, 0, 1, 15, '#8f633f'); B(a + 1, 0, 1, 15, '#b78b5d'); }
      B(0, 0, 16, 1, '#673821');
      post.tool.forEach((row, v) => { for (let a = 0; a < row.length; a++) if (row[a] === '#') B(4 + a, 2 + v, 1, 1, s ? '#fff1bc' : '#4a2b1b'); });
    });
    R(x - 9, 54, 18, 5, '#583423'); R(x - 9, 54, 18, 1, '#b98446');
    for (let j = 0; j < 3; j++) R(x - 6 + j * 5, 56, 2, 2, s && s.skill > j ? '#ffda65' : '#331e16');
  });
  for (let x = 240; x <= 350; x += 22) { R(x - 1, 39, 3, 20, '#efe6d0'); R(x + 1, 39, 1, 20, '#c6b898'); R(x - 2, 38, 5, 2, '#fff3d5'); R(x - 2, 53, 5, 2, '#ddd2b6'); }
}

// The lozenges in the pavement are laid in the same four stones.
function villaMosaic(R) {
  R(0, 0, 70, 22, '#372e2a'); R(1, 1, 68, 20, '#f2e7c3'); R(2, 2, 66, 18, '#a74630'); R(3, 3, 64, 16, '#f2e7c3');
  for (let x = 5; x < 66; x += 4) for (const v of [4, 17]) R(x, v, 2, 1, '#372e2a');
  for (const x of [10, 22, 35, 48, 60]) for (let j = 0; j < 5; j++) {
    const w = j + 1;
    for (const y of [6 + j, 15 - j]) {
      R(x - w, y, w * 2, 1, x === 35 ? '#372e2a' : '#36645d');
      if (j > 1) R(x - w + 2, y, 2 * w - 4, 1, '#f2e7c3');
      if (j > 2) R(x - w + 3, y, 2 * w - 6, 1, '#a74630');
    }
  }
  for (const x of [15, 27, 41, 53]) for (let j = 0; j < 3; j++) {
    R(x + j, 6 + j, 2, 1, '#a74630'); R(x + j, 15 - j, 2, 1, '#a74630');
  }
}

// A candidate on the bench keeps his face and dress when he comes to work in the court.
function villaPerson(role, man, T) {
  const post = VILLA_POSTS[role], face = typeof folkFace === 'function' && (man.saga && FOLK_SAGA[man.saga] || folkFace(man.name, role));
  const o = { staff: true, tunic: post.tunic, cloak: post.cloak, boots: post.boots, apron: post.apron, stripe: post.stripe, hair: face && face.hair, skin: face && face.skin };
  if (role === 'cook') o.on = (P, A) => {
    P(-3, -38, 6, 3, '#dfd5b8'); P(-4, -36, 8, 2, '#f8efd3'); P(-5, -35, 2, 4, '#dfd5b8'); A(-3, -35, 7, 1, '#b8936c');
  };
  if (role === 'scout') o.on = strawHat;
  if (role === 'unctor') o.on = (P, A) => {
    P(-4, -27, 6, 2, '#ede8d0'); P(-3, -26, 2, 10, '#ede8d0'); A(-3, -18, 2, 1, '#4a8192');
  };
  if (T == null) return o;
  if (role === 'cook') {
    const hat = o.on, spoon = yardLadle(T);
    Object.assign(o, spoon, { far: [8, -15], on(P, A) {
      hat(P, A); P(6, -15, 10, 2, '#543324'); P(7, -13, 8, 4, '#934624'); A(7, -15, 8, 1, '#edb455'); A(8, -13, 2, 3, '#c47742');
      spoon.on(P, A);
    } });
  } else if (role === 'medicus') {
    const h = Math.sin(T * 2.3) > 0.4 ? -28 : -22;
    Object.assign(o, { item: 'bag', hand: [6, h], face: 'down', held: { to: [11, h - 6], c: '#507030' }, on(P, A) {
      P(8, h - 5, 3, 2, '#789540'); P(11, h - 4, 3, 2, '#507030'); P(10, h - 7, 3, 2, '#aa7aba'); A(10, h - 7, 2, 1, '#f6ceef');
    } });
  } else if (role === 'dispensator') {
    const x = 6 + Math.round(Math.sin(T * 5));
    Object.assign(o, { face: 'down', hand: [x, -19], far: [9, -23], on(P, A) {
      P(7, -26, 7, 9, '#704125'); A(8, -25, 5, 7, '#d9aa61'); A(8, -24, 4, 1, '#77502c'); A(8, -22, 3, 1, '#77502c');
      for (let i = 0; i < 5; i++) P(x + i, -17 - i, 1, 1, '#41281a');
    } });
  } else if (role === 'scout') { o.item = 'scroll'; o.far = Math.sin(T * 1.6) > 0 ? [6, -34] : [6, -21]; }
  else { o.item = 'bucket'; o.far = [7, -18 + Math.round(3 * Math.sin(T * 2))]; }
  return o;
}

// The press runs from the door to the column. Each pigeonhole has a cedar back and a little bronze label
// on the lip, and each pair of doors below it has two ring pulls.
function archivePress(R) {
  R(4, 3, 374, 120, '#432617'); R(4, 3, 374, 104, '#251914');
  for (let r = 0; r < 4; r++) {
    const y = 6 + 26 * r;
    R(6, y, 370, 23, '#3f2b1f'); R(6, y, 370, 4, '#261912'); R(6, y + 4, 370, 2, '#332116');
    R(6, y + 18, 370, 5, '#573820'); R(6, y + 19, 370, 1, '#6e4b2d');
    for (let c = 0; c < 12; c++) {
      const x = 6 + c * 31;
      R(x, y, 2, 23, '#281b14'); R(x + 2, y + 4, 2, 14, '#322017');
      for (let i = 0; i < 2; i++) { R(x + 10 + i * 9, y + 3, 1, 15, '#342217'); R(x + 11 + i * 9, y + 6, 1, 12, '#483022'); }
      R(x + 5, y + 20, 21, 1, '#8a5c37');
    }
  }
  for (let c = 0; c <= 12; c++) {
    const x = 4 + 31 * c;
    R(x, 4, 2, 104, '#87522d'); R(x, 4, 1, 104, '#b27b44');
    if (c === 12) break;
    R(x + 2, 112, 28, 9, '#301d14');
    for (const a of [x + 3, x + 17]) {
      R(a, 113, 12, 7, '#79482a'); R(a, 113, 12, 1, '#99623a'); R(a + 1, 114, 10, 5, '#54301e'); R(a + 1, 118, 10, 1, '#663d24');
      const u = a === x + 3 ? a + 8 : a + 2;
      R(u, 115, 3, 3, '#c28b3c'); R(u + 1, 116, 1, 1, '#422819'); R(u, 115, 2, 1, '#f2cd75');
    }
  }
  for (let r = 1; r <= 4; r++) {
    const y = 3 + 26 * r;
    R(3, y, 376, 3, '#794425'); R(3, y, 376, 1, '#c78d55'); R(3, y + 2, 376, 1, '#402318');
    for (let c = 0; c < 12; c++) {
      const x = 17 + 31 * c;
      R(x, y, 7, 3, '#aa7132'); R(x, y, 7, 1, '#e6b862'); R(x + 2, y + 1, 3, 1, '#5d3921');
    }
  }
  R(1, 0, 378, 6, '#582f1b'); R(1, 0, 378, 1, '#edb770'); R(2, 1, 376, 2, '#995a30');
  for (let x = 5; x < 377; x += 6) { R(x, 2, 3, 3, '#c7894c'); R(x, 2, 2, 1, '#ffc775'); }
  R(3, 121, 376, 2, '#332117'); R(3, 121, 376, 1, '#95613a');
}

// The lattice doors slide back as the rolls reach them.
function archiveDoor(R) {
  R(0, 0, 31, 101, '#5a2e1e'); R(1, 0, 29, 101, '#934325'); R(2, 0, 27, 101, '#b67037');
  for (const v of [2, 54]) {
    R(3, v, 25, 45, '#57311c'); R(4, v + 1, 23, 43, '#295044'); R(5, v + 2, 21, 41, '#1f3830');
    for (let y = 0; y <= 40; y += 2) {
      const dx = Math.abs(y % 16 - 8);
      for (const x of [5, 15]) { R(x + dx, v + y + 2, 2, 2, '#886132'); R(x + 8 - dx, v + y + 2, 2, 2, '#af8144'); }
    }
    for (const x of [4, 25]) for (const y of [v + 1, v + 42]) R(x, y, 2, 2, '#e5bc68');
  }
  R(1, 48, 29, 5, '#853e29'); R(11, 47, 9, 7, '#61321b'); R(12, 48, 7, 5, '#c7903d'); R(13, 48, 5, 1, '#ffe096'); R(14, 50, 3, 2, '#70451e');
}

// Rolls seen end on, long deeds tied round the middle, and little stacks of wax tablets among them.
// The number of the shelf fixes the binding so the older bundles stay put as the register grows.
function archiveBundle(R, kind, layers) {
  const cord = ['#a53b26', '#2c7262', '#a3362c', '#795278', '#3b6680', '#9c4c22'][kind];
  for (let k = 0; k < layers; k++) {
    const y = 17 - k * 6, wide = (kind + k * 2) % 6;
    const end = (x, j) => {
      const col = ['#e8c68a', '#eee0bc', '#cfa86d'][(j + kind + k) % 3];
      R(x + 1, y + 1, 4, 5, '#301b13'); R(x + 1, y, 3, 5, col); R(x, y + 1, 5, 3, col);
      R(x + 1, y, 2, 1, '#fff1ce'); R(x + 1, y + 4, 3, 1, '#a77b47'); R(x + 1, y + 2, 3, 1, '#a47a4c'); R(x + 2, y + 2, 1, 1, '#58361e');
    };
    if (wide === 1 || wide === 4) {
      const x = wide === 1 ? 1 : 8;
      end(x === 1 ? 23 : 1, 2);
      R(x, y + 1, 20, 5, '#714e2d'); R(x, y, 19, 4, '#e5c285'); R(x + 1, y, 17, 1, '#fff0c3'); R(x + 1, y + 3, 18, 1, '#b6864b');
      for (const u of [x + 5, x + 14]) R(u, y, 2, 5, cord);
      R(x + 9, y + 1, 3, 4, '#fff2c6'); R(x + 9, y + 2, 2, 1, '#734229');
    } else if (wide === 3) {
      end(1, 0); end(7, 1);
      R(13, y + 2, 15, 4, cord); R(13, y + 2, 15, 1, '#ffcb76'); R(14, y, 13, 2, '#bb7043'); R(16, y, 2, 5, '#653820'); R(25, y, 1, 5, '#693721');
    } else {
      for (let j = 0; j < 5 - k; j++) end(3 * k + j * 6, j);
      const tag = 3 * k + ((kind + k) % (5 - k)) * 6 + 1;
      R(tag, y + 2, 3, 4, cord); R(tag + 1, y + 2, 1, 2, '#ffd677');
    }
  }
}
function archiveShelves(E) {
  placePanel(E, 'archive.press', 20, 19, 380, 123, archivePress);
  // From the keeper's end, a row at the height of his hand first, then above, below and at the very top.
  const count = Math.min(144, G.day + Math.floor(G.log.length / 2)), rows = [2, 1, 3, 0];
  for (let cell = 0; cell < Math.min(48, count); cell++) {
    const col = 11 - cell % 12, row = rows[Math.floor(cell / 12)], layers = 1 + Math.floor((count - cell - 1) / 48);
    const kind = Math.floor(wildHash(col, row, 77) * 6);
    placePanel(E, 'archive.rolls.' + kind + '.' + layers, 26 + 31 * col, 25 + 26 * row, 29, 23, R => archiveBundle(R, kind, layers));
  }
  for (const col of [0, 1, 6, 7]) if (count < 12 - col) placePanel(E, 'archive.door', 25 + col * 31, 25, 31, 101, archiveDoor);
}

// Each generation keeps its likeness as the marble weathers. The newest still has the red of the house
// on its drape. When the first ledge fills, the older cases make way on the other side of the record.
function archiveBust(R, n, fresh) {
  const light = fresh ? '#fff9e7' : '#f2ead2', m = fresh ? '#fff0d8' : '#c5c1ac', d = fresh ? '#b6a788' : '#8b8a78', deep = fresh ? '#60452d' : '#4d493d';
  const hair = n % 5, beard = [0, 3, 6, 7, 9].includes(n);
  R(2, 16, 12, 2, deep); R(2, 16, 12, 1, light); R(5, 17, 6, 1, '#c49143');
  R(1, 12, 14, 3, d); R(3, 11, 10, 5, m); R(6, 9, 4, 4, d); R(9, 11, 3, 2, deep);
  R(1, 12, 4, 1, light); R(3, 11, 3, 1, light); R(12, 12, 3, 1, m);
  for (let i = 0; i < 4; i++) { R(3 + 2 * i, 12 + i, 3, 1, fresh ? '#b0402b' : d); R(3 + 2 * i, 13 + i, 2, 1, i === 3 ? m : light); }
  R(3, 12, 2, 2, fresh ? '#edb742' : deep); R(3, 12, 1, 1, fresh ? '#ffe9a0' : light);
  // The cheek, eye sockets and nose turned a little to the light.
  R(5, 2, 7, 7, m); R(6, 1, 5, 1, light); R(4, 5, 1, 3, d); R(11, 4, 1, 5, d); R(6, 9, 5, 1, d);
  R(6, 3, 4, 2, light); R(6, 5, 5, 1, d); R(7, 5, 1, 1, deep); R(10, 5, 1, 1, deep);
  R(9, 5, 1, 3, light); R(10, 6, 1, 2, d); R(8, 8, 2, 1, deep); R(8, 9, 2, 1, light);
  if (beard) { R(5, 7, 2, 2, d); R(6, 8, 2, 2, deep); R(7, 9, 4, 2, d); R(8, 9, 1, 1, m); }
  if (hair !== 2) {
    R(5, 1, 7, 2, d); R(4, 2, 2, 4, d); R(5, 1, 2, 1, m); R(7, 0, 4, 1, m);
    if (hair === 0 || hair === 3) for (const x of [5, 8, 11]) { R(x, 1, 2, 3, d); R(x, 1, 1, 1, light); }
    if (hair === 3 || hair === 4) { R(3, 3, 2, 6, d); R(3, 4, 1, 3, m); R(6, 2, 3, 2, d); }
    if (hair === 1) R(6, 1, 6, 1, light);
  } else { R(4, 3, 2, 3, d); R(6, 2, 4, 1, light); }
}
function archiveLine(E) {
  const { R } = E, gen = G.dynasty ? G.dynasty.gen : 1, shown = Math.min(10, gen);
  for (let i = 0; i < 10; i++) {
    const x = (i < 5 ? 26 : 293) + (i % 5) * 21;
    if (i < shown) {
      const n = (gen - shown + i) % 10, last = i === shown - 1;
      placePanel(E, 'archive.bust.' + n + (last ? '.new' : '.old'), x, 1, 16, 18, B => archiveBust(B, n, last));
    } else if (i >= 5) {
      const c = ['#813d2b', '#4a6146', '#844e27', '#85302a', '#615139'][i - 5], y = 8 - i % 3;
      R(x + 1, y, 14, 19 - y, c); R(x + 2, y, 2, 19 - y, shade(c, 1.3)); R(x + 12, y, 3, 19 - y, shade(c, 0.65));
      R(x, y, 16, 2, '#8d5e36'); R(x, y, 16, 1, '#c39b5a'); R(x + 1, 17, 14, 1, '#c08c3c');
      R(x + 7, y + 2, 2, 4, '#4f311f'); R(x + 6, y + 5, 4, 2, '#d6ac53'); R(x + 7, y + 5, 1, 1, '#ffe18a');
    }
  }
}

// The rails lean one dot in every rung. The keeper's assistant goes up four rungs, reaches into a
// pigeonhole with a tied roll and comes back down. His feet and his shadow are off the floor.
function archiveLadder(E, dark) {
  placePanel(E, 'archive.ladder', 148, 27, 34, 115, R => {
    for (let i = 0; i < 10; i++) {
      const x = 1 + i, y = 109 - 12 * i, h = i ? 12 : 6;
      R(x + 3, y, 17, 4, '#25160f'); R(x + 3, y, 17, 2, '#ab6e35'); R(x + 3, y, 17, 1, '#e9b365');
      for (const u of [x, x + 18]) {
        R(u - 1, y, 6, h, '#28180e'); R(u, y, 3, h, '#ae6229'); R(u, y, 1, h, '#ffc466');
        R(u, y, 3, 2, '#66402b'); R(u + 1, y, 1, 1, '#ffc96b');
        if (!i) { R(u - 1, y + 3, 5, 3, '#704122'); R(u - 1, y + 3, 5, 1, '#da9d47'); }
        if (i === 9) { R(u, y - 1, 4, 4, '#ad792f'); R(u + 1, y, 2, 2, '#ffe599'); }
      }
    }
  });
  if (dark) return;
  const t = E.T % 10, step = clamp(Math.min(t - 1.5, 8.5 - t) / 0.65, 0, 4), p = step % 1;
  const rise = Math.floor(step) + p * p * (3 - 2 * p), reach = clamp(1.5 - Math.abs(t - 5) * 2, 0, 1);
  const x = 160 + Math.round(rise), y = 124 - Math.round(12 * rise);
  const hx = 5 + Math.round(8 * reach), hy = -21 - Math.round(11 * reach);
  E.P(x, y, 1, { staff: true, aloft: true, moving: true, walk: step * Math.PI, tunic: '#4d8a80', stripe: '#edb960', hair: '#2a1c14', skin: TOWN_SKINS[1],
    face: t < 5.8 ? 'up' : 'down', hand: [hx, hy], far: [9, -36 + Math.round(12 * (p - clamp((p - 0.65) / 0.35, 0, 1)))],
    on(P, A) {
      P(hx + 1, hy - 2, 10, 4, '#d7ad71'); A(hx + 1, hy - 2, 10, 1, '#fff0bf'); A(hx + 4, hy - 2, 2, 4, '#922819');
      A(hx + 9, hy - 1, 2, 2, '#775531'); P(hx + 5, hy + 1, 2, 3, '#fee6ab'); A(hx + 5, hy + 2, 1, 1, '#85301b');
    }
  });
}

// Two sprigs tied with a red ribbon, one wreath to each victory.
function archiveWreath(R, x, y, c) {
  for (const d of [-1, 1]) {
    R(x + d * 3 - 1, y - 3, 2, 5, '#566533');
    for (const [a, b] of [[1, -4], [3, -3], [4, -1], [3, 1], [1, 2]]) {
      R(x + d * a - 1, y + b, 2, 2, c); R(x + d * a - 1, y + b, 1, 1, '#dada76');
    }
    R(x + (d > 0 ? 0 : -2), y + 4, 2, 1, '#a13420');
  }
  R(x - 1, y + 3, 2, 1, '#ebb553');
}

// The keeper draws his reed along the last line, lifts it and brings it back. He sits six dots lower
// than he stands, so the reed in his hand is raised by as much.
function archiveKeeper(E) {
  const { R, T } = E, t = T % 4, q = Math.floor(Math.min(1, t / 3) * 9), back = clamp(t - 3, 0, 1);
  const hand = 16 - q + Math.round(9 * back), lift = Math.round(4 * Math.sin(Math.PI * back));
  R(418, 161, 54, 2, 'rgba(0,0,0,.2)');
  E.stands(162);
  R(416, 145, 56, 3, '#844428'); R(416, 145, 56, 1, '#dc9a58'); R(416, 147, 56, 1, '#4c2a19'); R(418, 148, 52, 3, '#71381a');
  R(422, 157, 44, 2, '#502c1c');
  for (const u of [420, 465]) {
    R(u, 150, 3, 12, '#582d1c'); R(u, 150, 1, 12, '#b37744'); R(u, 151, 3, 2, '#cb9b4a'); R(u, 160, 3, 1, '#cb9b4a');
  }
  // The roll, an ink pot and a stack of tablets at the other end of the table.
  R(441, 138, 27, 7, '#eddaaa'); R(442, 138, 25, 1, '#fff1cc');
  for (const x of [440, 466]) {
    R(x, 137, 4, 8, '#b4885e'); R(x, 137, 2, 8, '#fdf0c6'); R(x, 137, 4, 2, '#d3a566'); R(x + 1, 137, 2, 1, '#805937');
  }
  for (const y of [139, 141, 143]) { R(445, y, 2, 1, '#a63b28'); R(448, y, 4, 1, '#917055'); R(453, y, 2, 1, '#917055'); }
  R(457, 139, 7, 1, '#917055'); R(457, 141, 5, 1, '#917055');
  if (q) R(457, 143, q, 1, '#382719');
  R(435, 141, 4, 4, '#302522'); R(436, 140, 2, 2, '#4a4038'); R(435, 142, 4, 1, '#a67b3c'); R(435, 136, 1, 5, '#d5ac67');
  for (let i = 0; i < 3; i++) {
    R(417 + i % 2, 143 - i * 2, 10, 2, i % 2 ? '#5b321e' : '#833a2b'); R(417 + i % 2, 143 - i * 2, 9, 1, '#d59d59'); R(419, 143 - i * 2, 1, 2, '#4f2b1b');
  }
  R(428, 143, 6, 2, '#c9a04a'); R(428, 143, 6, 1, '#f3c878'); R(433, 142, 2, 1, '#c9a04a'); E.stands(); E.lamp(434, 141, 162);
  E.P(478, 162, -1, { sit: true, staff: true, tunic: '#e8dcc0', hair: '#c9c2b2', skin: TOWN_SKINS[0], face: lift > 2 ? 'up' : 'down', hand: [hand, -23 - lift], cup: false,
    on(P, A) {
      P(-3, -26, 2, 8, '#79403e'); A(-3, -25, 1, 7, '#b85f3b');
      for (let i = 0; i <= 10; i++) P(hand + 4 - Math.floor(i / 2), -25 - i - lift, 1, 1, i < 2 ? '#241c16' : '#9c682f');
    }
  });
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
      R(x + 2, 88, 60, 30, 'rgba(50,27,15,.34)');
      for (const a of [x, x + 62]) { R(a, 86, 2, 46, '#52341f'); R(a, 87, 1, 43, '#ac7942'); R(a, 94, 2, 2, '#e0ba7b'); }
      marketAwning(E, x - 4, 80, 8, 9, 9, c);
      R(x - 2, 118, 68, 14, '#664027'); R(x - 2, 118, 68, 2, '#c89858');
      for (let i = 0; i < 8; i++) { const a = x + i * 8; R(a, 121, 7, 10, i % 2 ? '#916036' : '#99693c'); R(a, 121, 7, 1, '#744827'); R(a + 1, 123, 1, 6, '#b77c41'); }
      for (const a of [x, x + 60]) { R(a, 120, 4, 12, '#573920'); R(a + 1, 121, 2, 2, '#cea160'); R(a + 1, 129, 2, 1, '#bd8749'); }
      goods(x);
      if (day) { R(x, 91, 62, 27, `rgba(40,24,8,${(0.22 * day).toFixed(3)})`); R(x - 2, 118, 68, 14, `rgba(40,24,8,${(0.12 * day).toFixed(3)})`); E.shade(x - 4, 132, 72); }      // the awning's shade on the goods under it, and the stall's on the ground
    };
    // the potter's: jars along the counter, small ware on a shelf behind, jugs hung from the pole, and his big jars stood on the ground at the end of it
    E.stands(132, { deep: 7 }); stall(22, '#b93a2e', x => {
      R(x + 2, 105, 60, 2, '#50311f'); R(x + 2, 105, 60, 1, '#b28955');
      for (let i = 0; i < 7; i++) { const a = x + 5 + i * 8, c = i % 3 ? '#c87443' : '#e1ac6a';
        R(a, 101, 5, 3, c); R(a + 1, 104, 3, 1, '#80422a'); R(a - 1, 100, 7, 1, '#f3c47a'); R(a + 1, 101, 1, 2, '#f2d099'); }
      for (let i = 0; i < 3; i++) { const a = x + 12 + i * 20;
        R(a, 91, 1, 3, '#503420'); R(a - 1, 93, 3, 6, '#ac5c35'); R(a - 2, 95, 5, 3, '#d58148');
        R(a - 1, 95, 1, 2, '#ffd38a'); R(a + 2, 94, 2, 1, '#70361f'); R(a + 3, 95, 1, 2, '#70361f'); }
      for (let i = 0; i < 5; i++) { const a = x + 8 + i * 12;
        E.amphora(a, 118, i % 2 ? '#bd6536' : '#e09452'); R(a - 2, 106, 5, 1, '#65321f'); R(a - 2, 111, 5, 1, '#ffe3a3'); R(a - 2, 113, 5, 1, '#69332a'); }
    }); E.stands();
    E.at(140, () => { for (const [x, h, c] of [[9, 18, '#bd6036'], [21, 14, '#d68b4b']]) {
      const y = 140 - h;
      R(x - 6, 139, 12, 2, 'rgba(0,0,0,.2)'); R(x - 3, y - 4, 6, 4, '#844225'); R(x - 4, y - 4, 8, 1, '#efb56b');
      R(x - 4, y - 1, 8, h - 1, c); R(x - 5, y + 1, 10, h - 4, c); R(x - 3, 138, 6, 2, '#834025');
      for (const a of [x - 5, x + 4]) { R(a, y - 2, 1, 4, '#8d492a'); R(a === x - 5 ? a : a - 1, y - 3, 2, 1, '#ad5e34'); }
      R(x + 2, y, 2, h - 2, shade(c, 0.74)); R(x - 5, y + 3, 10, 3, '#653728'); R(x - 5, y + 4, 10, 1, '#ffcf81'); R(x - 3, y, 1, h - 5, 'rgba(255,240,190,.45)');
    } });
    // the draper's: lengths of cloth hung from a rail under the awning, stirring when there is a wind, and folded bolts on the counter
    E.stands(132, { deep: 7 }); stall(452, '#2f6db8', x => { const dye = ['#c23b2e', '#e3b04a', '#3f7a5a', '#7a2a8a', '#e8dcc0', '#2f6db8']; R(x + 2, 92, 60, 1, '#6b573c');
      const hang = (a, h, c, swing, top) => {      // the selvedge and the band above the fringe blow with the length
        const strip = (dx, dy, w, height, col) => sceneCloth(E.ctx(), a + dx, top + dy, w, height, col, swing, top);
        strip(0, 0, 7, h, c); strip(0, 0, 1, h, shade(c, 0.58)); strip(2, 0, 1, h - 2, shade(c, 1.26)); strip(0, h - 3, 7, 1, '#ffe4a4');
        for (let q = 0; q < 7; q += 2) strip(q, h, 1, 1, c);
      };
      for (let i = 0; i < 6; i++) hang(x + 4 + i * 10, 12 + (i % 3) * 3, dye[i], sceneSwing(T, x + i * 10, E.wx.gust || 0, 0.2), 93);
      for (let i = 0; i < 6; i++) { const a = x + 4 + i * 10, c = dye[(i + 2) % 6];
        R(a, 113, 8, 5, c); R(a, 113, 8, 1, shade(c, 1.3)); R(a, 115, 8, 1, shade(c, 0.6)); R(a + 5, 113, 1, 5, '#ffe7ac'); }
    }); E.stands();
    const offer = Math.sin(T * 1.6) > 0;
    E.P(52, 150, 1, { tunic: '#b93a2e', hair: '#2a1c14', apron: '#e8dcc0', hand: offer ? [8, -23] : [5, -18] });
    E.P(486, 150, -1, { tunic: '#2f6db8', hair: '#6a4a2a', stripe: '#f3c568', shawl: '#a8436c', hand: [5, offer ? -19 : -23], held: { to: [9, offer ? -19 : -23], c: '#994771', tip: '#f5d48a' } });
    // the block: a platform of dressed stone with steps up the end of it, and a striped awning on four posts over it;
    // on it whoever the dealer has brought, each as he is (his own face and build, and whatever he was sold with: the
    // painter of the sand draws him), with his price chalked on a board hung from the awning over him. The one being read stands a step
    // forward in the light, and his board is gold. The dealer is up there with them, calling the sale.
    E.shut(178, 126, 396, 147);      // (the block and its steps: nobody but the men for sale and the dealer goes up on it)
    R(190, 145, 214, 3, 'rgba(0,0,0,.25)'); R(196, 124, 200, 21, '#a18b64'); R(194, 122, 204, 4, '#dccba2'); R(194, 126, 204, 2, '#7d6a48');
    for (let y = 134; y < 145; y += 6) R(196, y, 200, 1, '#86724e'); for (let i = 0; i < 12; i++) R(204 + i * 17 + (i % 2) * 8, 128 + (i % 2) * 6, 1, 6, '#86724e');
    for (let q = 0; q < 3; q++) { R(178 + q * 6, 127 + q * 6, 18 - q * 6, 6, '#a18b64'); R(178 + q * 6, 127 + q * 6, 18 - q * 6, 1, '#dccba2'); R(178 + q * 6, 132 + q * 6, 18 - q * 6, 1, '#7d6a48'); }      // the steps
    // Vermilion panels let into the stone, each with a bronze boss between two sprays of laurel.
    R(196, 142, 200, 3, '#826847'); R(196, 142, 200, 1, '#cfb886'); R(194, 122, 204, 1, '#fff1c4');
    for (let x = 216; x < 396; x += 40) {
      R(x - 17, 129, 34, 12, '#d7bf90'); R(x - 17, 129, 33, 11, '#61422b'); R(x - 16, 130, 32, 10, '#842f28'); R(x - 15, 131, 30, 8, '#ad4033');
      R(x - 3, 133, 7, 5, '#753120'); R(x - 2, 132, 5, 5, '#dfa642'); R(x - 1, 133, 3, 1, '#fff0a8'); R(x, 134, 1, 2, '#a86529');
      for (const d of [-1, 1]) for (let q = 0; q < 3; q++) {
        const a = x + d * (5 + q * 3), b = 136 - q;
        R(a - 1, b, 3, 1, '#e3ab57'); R(a, b - 2, 1, 2, '#f3cc76'); R(a + d, b + 1, 2, 1, '#cc8b39');
      }
    }
    for (const x of [196, 394]) {
      R(x, 62, 3, 62, '#54331c'); R(x, 62, 1, 62, '#b58147');
      for (const y of [67, 115]) { R(x - 1, y, 5, 4, '#723824'); R(x - 1, y, 5, 1, '#f0c478'); R(x - 1, y + 2, 5, 1, '#c18536'); }
    }
    marketAwning(E, 190, 58, 14, 15, 7, '#a62e3a');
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
      else E.P(x, y, d, marketMan(m, '#b8a888'));
    });
    { const call = men.length && Math.sin(T * 2.2) > 0.2;      // the dealer, his staff in one hand and the other up as he calls a price
      E.P(212, 125, 1, { tunic: '#7a2a8a', hair: '#3a2a1c', item: 'staff', stripe: '#e7b054', far: call ? [8, -34] : null }); }
    men.forEach((m, i) => {
      const x = 238 + i * step, selected = typeof ui !== 'undefined' && m.id === ui.msel, t = String(m.price ?? ''), w = provTextW(t) + (selected && t ? 11 : 6), x0 = Math.round(x - w / 2), gold = m.held || m.kept || selected;
      R(x0 + 1, 67, 1, 5, '#8a7a5a'); R(x0 + w - 2, 67, 1, 5, '#8a7a5a'); R(x0 - 1, 71, w + 2, 11, '#2a1c14'); R(x0, 72, w, 9, gold ? '#e8b545' : '#8a6a3a'); R(x0 + 1, 73, w - 2, 7, '#1c1310');
      // A red tie with a gilt seal marks a hold, even while the gold frame has moved on to another man.
      if (m.held || m.kept) {
        R(x - 3, 66, 7, 6, '#862327'); R(x - 2, 66, 4, 5, '#c5382e'); R(x - 1, 68, 3, 3, '#efb243'); R(x, 68, 1, 1, '#fff5ba');
      }
      if (selected) {
        R(x0, 72, w, 1, '#fff3b6'); R(x0, 80, w, 1, '#ffce58');
        for (const a of [x0 - 1, x0 + w - 2]) R(a, 71, 3, 2, '#ffe9a0');
        if (dark) E.glow(x - 6, 111, 22);
      }
      if (selected && t) E.price(x0 + 2, 74, m.price);
      else provText(E.ctx(), t, x0 + 3, 74, gold ? '#ffe9a0' : '#f2e6cc');
    });

    const triumph = typeof festToday === 'function' && festToday('triumph');
    E.sign(296, triumph ? 49 : 54, men.length ? $t('places.PLACE_SCENES.market.on_the_block_this_week_length', { length: G.market.length }) : $t('places.PLACE_SCENES.market.the_block_is_empty'), men.length > 0);
    for (let i = 0; i < 3; i++) E.walker(i, 168 + (i % 2) * 10, i % 2 ? -14 : 17, townsman(i + 2));
    if (men.length) E.visit(453, 166, townsman(5), townBasket);
    // a third stall, of fruit; a clerk at his table taking the money; and buyers come to look at the block
    E.at(132, () => stall(110, '#c9a21e', x => {
      for (let i = 0; i < 5; i++) {
        const a = x + 3 + i * 12, c = ['#bb3723', '#ebad32', '#678736'][i % 3];
        R(a, 114, 11, 4, '#734527'); R(a, 114, 11, 1, '#e1b363'); R(a + 1, 116, 9, 1, '#b68343');
        for (const [dx, y] of [[3, 109], [6, 109], [1, 111], [4, 111], [7, 111]]) { R(a + dx, y, 3, 3, c); R(a + dx, y, 2, 1, shade(c, 1.4)); }
        R(a + 5, 108, 1, 1, '#373c21'); R(a + 6, 107, 2, 1, '#739c38');
      }
      for (let i = 0; i < 4; i++) { const a = x + 8 + i * 15;
        R(a, 91, 1, 9, '#c9b48a'); for (let q = 0; q < 4; q++) { const b = a + q % 2 * 2 - 2;
          R(b, 94 + q * 2, 3, 2, i % 2 ? '#ead5a7' : '#9a4169'); R(b, 94 + q * 2, 1, 1, i % 2 ? '#fff5d2' : '#eb9b98'); }
      }
    }), { deep: 7 });
    E.at(143, () => { for (const [x, y, c, c2] of [[176, 141, '#c23b2e', '#e06a5a'], [164, 143, '#6f9a3a', '#8ab04a']]) { E.crate(x, y, 11, 6); for (let i = 0; i < 4; i++) { R(x + 1 + i * 3 - (i % 2), y - 8 - (i % 2), 3, 2, c); R(x + 2 + i * 3 - (i % 2), y - 9 - (i % 2), 1, 1, c2); } } });      // and its baskets set out on the ground before it      // (behind the dealer, who was painted before it and stands in front of the end of it)
    E.P(140, 150, -1, { tunic: '#c9a21e', hair: '#6a4a2a', shawl: '#a03f2c', on: strawHat, hood: false, hand: [5, offer ? -18 : -22] });
    E.stands(150); R(404, 132, 30, 4, '#6b4f2c'); R(407, 136, 3, 14, '#5e4426'); R(428, 136, 3, 14, '#5e4426'); R(410, 128, 10, 4, '#f1ead8'); for (let i = 0; i < 4; i++) R(422 + (i % 2) * 3, 130 - Math.floor(i / 2) * 2, 2, 2, '#e8b545'); E.stands();
    E.P(420, 152, -1, { tunic: '#e8dcc0', hair: '#8a8a8a', item: 'scroll' });
    // the buyers, in knots before the block and not in a row: three who are bidding, one or another of them with a hand
    // up; two who talk it over between themselves; and the lanista of the house that likes you least, with his man behind him
    { const n = Math.min(5, (G.market || []).length + 1);
      const knot = [[236, 164, 1], [250, 170, 1], [224, 172, 1], [306, 166, 1], [322, 168, -1]];
      for (let i = 0; i < n; i++) { const [x, y, d] = knot[i], o = townsman(i + 6), up = i < 3 && men.length && Math.floor(T * 0.5) % Math.min(3, n) === i;
        if (i >= 3 && offer === (i === 3)) o.hand = [5, -23];
        if (up) o.on = (P, A) => townToken(P, A, 5, -40);
        E.P(x, y, d, Object.assign(o, { face: i < 3 ? 'up' : undefined, hand: up ? [4, -40] : o.hand })); }
      if (men.length && (G.houses || []).length) { const H = G.houses.slice().sort((a, b) => (b.grudge || 0) - (a.grudge || 0))[0], hc = (houseDef(H.id) || {}).col || '#7a2a2a';
        E.P(360, 168, -1, { staff: 1, tunic: hc, hair: '#2a1c14', skin: '#c9966c', face: 'up', cloak: '#e8dcc0' });      // (a cloak over his shoulder)
        E.P(374, 172, -1, { tunic: shade(hc, 0.6), hair: '#1c1310', skin: '#8a5a3a', item: 'staff' }); } }
    // a cook at his griddle on the near side of the square, the smoke of it going up; and the well, with its bucket on the rope
    E.at(182, () => { R(69, 181, 32, 2, 'rgba(0,0,0,.2)'); R(70, 169, 30, 3, '#6b4f2c'); R(70, 169, 30, 1, '#8a6a3a'); R(72, 172, 2, 10, '#5e4426'); R(96, 172, 2, 10, '#5e4426'); R(75, 165, 16, 4, '#3a342e'); R(75, 165, 16, 1, '#55504a'); R(77, 166, 12, 1, Math.sin(T * 5) > 0 ? '#ff9a4a' : '#e8641e');
      for (let i = 0; i < 4; i++) R(77 + i * 3, 164, 2, 1, '#8a3a22'); R(93, 164, 5, 5, '#b8703c'); R(94, 163, 3, 1, '#8a5028');
      for (let i = 0; i < 4; i++) { const p = (T * 0.25 + i / 4) % 1; E.ctx().globalAlpha = 0.5 * (1 - p) * Math.min(1, p * 5); R(80 + Math.sin(p * 5 + i) * 3 + p * 6 * (E.wx.gust || 0), 162 - p * 26, 5 + Math.round(p * 4), 3, '#d8d4cc'); } E.ctx().globalAlpha = 1; });
    E.P(108, 181, -1, { tunic: '#8a6a4a', hair: '#2a1c14', skin: '#c9966c', apron: '#e8dcc0', item: 'ladle' });
    E.at(178, () => { R(489, 177, 28, 2, 'rgba(0,0,0,.22)'); R(491, 164, 24, 14, '#b0a284'); R(491, 164, 24, 1, '#8f8268'); for (let q = 0; q < 2; q++) R(491, 169 + q * 5, 24, 1, '#978a6e'); for (let i = 0; i < 4; i++) R(495 + i * 6 + (i % 2) * 2, 165, 1, 4, '#978a6e'); R(489, 161, 28, 3, '#d4c8a8'); R(489, 161, 28, 1, '#e8dcc0'); R(493, 162, 20, 1, '#2a3a4a');
      R(491, 142, 2, 20, '#6b4f2c'); R(513, 142, 2, 20, '#6b4f2c'); R(489, 140, 28, 3, '#5e4426'); R(489, 140, 28, 1, '#8a6a3a'); R(502, 143, 1, 11, '#c9b48a'); R(499, 154, 7, 6, '#7a5a34'); R(499, 154, 7, 1, '#94703f'); R(499, 157, 7, 1, '#3a2a1c'); }, { deep: 9 });      // (the ring of it goes back along the ground: nobody stands in the well)
    // and trade at the stalls: a woman choosing fruit, a man with a jar he has bought, one counting his coin at the cloth
    E.P(126, 153, 1, { tunic: '#7a9a8a', hair: '#2a1c14', skin: '#e3b48f', item: 'basket' }); E.P(78, 153, -1, { tunic: '#8a6a9a', hair: '#6a4a2a', skin: '#c9966c', item: 'jar' }); E.P(470, 153, 1, { tunic: '#a8834a', hair: '#2a1c14', skin: '#d9a57c', item: 'bag', hand: [4, offer ? -20 : -24], held: { to: [6, offer ? -20 : -24], c: '#ffe39a', tip: '#e8b545' } });
    E.stands(126); R(200, 119, 194, 1, '#c9b48a'); for (let x = 200; x < 396; x += 32) { R(x, 113, 2, 11, '#5e4426'); R(x, 113, 2, 1, '#8a6a3a'); } E.stands();      // a rope along the front of the block
    // the pen at the end of the square: men the dealer is keeping back for you
    // (a cage of timber under a roof of its own against the dealer's house: the men held for you in it, and with them
    // whoever he has brought that the block has no room for; straw under them, a gate with its lock, and his man on guard)
    { const heldMen = (G.market || []).filter(m => m.held || m.kept), kept = heldMen.length, inside = Math.min(4, kept + Math.max(0, (G.market || []).length - 6));
      R(530, 86, 60, 48, '#241810'); for (let i = 0; i < 12; i++) R(532 + (i * 7) % 54, 128 + (i % 3), 4, 1, '#d8c070');
      const waiting = heldMen.concat((G.market || []).slice(6).filter(m => !m.held && !m.kept));
      waiting.slice(0, inside).forEach((m, i) => {
        const held = m.held || m.kept;
        E.P(554 + i * 10, 132 - (i % 2) * 2, i % 2 ? 1 : -1, marketMan(m, held ? '#b84a38' : '#b8a888', held ? '#efbf5d' : null));
      });
      E.stands(134, { deep: 9 }); for (let x = 549; x < 590; x += 5) { R(x, 88, 2, 44, '#6b4f2c'); R(x, 88, 1, 44, '#8a6a3a'); }
      R(530, 88, 3, 46, '#4a3520'); R(546, 88, 3, 46, '#4a3520'); for (let x = 535; x < 546; x += 4) R(x, 92, 1, 40, '#7a5a34'); R(533, 92, 13, 2, '#5e4426'); R(533, 110, 13, 2, '#5e4426'); R(533, 130, 13, 2, '#5e4426'); R(543, 108, 3, 5, '#c9a21e'); R(544, 106, 1, 2, '#8d9094');      // the gate
      R(528, 86, 62, 3, '#5e4426'); R(549, 108, 41, 2, '#5e4426'); R(528, 132, 62, 3, '#5e4426'); R(528, 132, 62, 1, '#8a6a3a'); E.tiles(524, 78, 66, 8); R(524, 86, 66, 1, 'rgba(0,0,0,.25)');
      for (const y of [96, 125]) { R(533, y, 13, 2, '#3d3226'); R(534, y, 1, 1, '#c6af81'); R(543, y, 1, 1, '#c6af81'); }
      if (kept) {      // the same red ties as on the boards, knotted round the lintel of the pen
        for (let i = 0; i < Math.min(kept, inside); i++) { const a = 553 + i * 10;
          R(a - 2, 87, 5, 6, '#a92b23'); R(a - 1, 87, 1, 5, '#e65a36'); R(a - 1, 89, 3, 2, '#ffc95a'); }
      }
      E.stands();
      E.P(520, 142, -1, { tunic: '#7a2a2a', hair: '#2a1c14', skin: '#c9966c', item: 'staff', on: soldierKit({ knob: '#a8261c' }) });      // (in a cap of iron)
      E.stands(140); R(580, 134, 7, 6, '#7a5a34'); R(580, 134, 7, 1, '#94703f'); R(581, 135, 5, 1, '#2f6a96'); E.stands();
      E.sign(559, 74, kept ? $t('places.PLACE_SCENES.market.held_for_you_kept', { kept }) : $t('places.PLACE_SCENES.market.the_pen'), kept > 0); }
    // a prize lot stands apart, on a dais hung with gold, with the rival who wants him looking on
    if (G.auction && !G.auction.done && !G.auction.won) {
      const lot = G.auction.g, hc = houseDef(G.auction.h).col;
      E.stands(133); R(398, 122, 22, 8, '#c6852d'); R(398, 122, 22, 2, '#fff0b0');
      for (let q = 0; q < 4; q++) { const a = 400 + q * 6; R(a - 1, 124, 3, 6, '#ffce58'); R(a, 130, 3, 3, '#b6832c'); R(a, 130, 1, 2, '#f0c86a'); }
      R(404, 124, 10, 6, '#8e2f36'); R(405, 130, 8, 2, '#722337'); R(406, 132, 6, 1, '#f5ce6c');
      R(408, 125, 2, 5, '#ffc645'); R(407, 126, 4, 3, '#ffc645'); R(408, 126, 2, 1, '#fff1a0'); E.stands();
      E.P(409, 122, -1, Object.assign(marketMan(lot, '#e8dcc0', '#e7ad46'), { cloak: '#9b3039' }));
      E.P(446, 168, -1, { tunic: hc, hair: '#2a1c14', item: 'bag' });
      E.sign(409, 76, $t('places.PLACE_SCENES.market.the_prize_lot_one_bid'), true);
    }
    if (G.marketOrder && CLASSES[G.marketOrder]) E.sign(180, 106, $t('places.PLACE_SCENES.market.sent_for_a_name', { name: CLASSES[G.marketOrder].name.toUpperCase() }), true);
    if (triumph) {      // the general's standard over the block, and his prisoners cheap under it
      R(294, 30, 2, 40, '#8a6230'); R(286, 32, 18, 14, '#a8261c'); R(286, 32, 18, 2, '#e8b545'); R(292, 37, 6, 4, '#e8b545'); R(292, 26, 6, 5, '#e8b545');
      E.sign(296, 62, $t('places.PLACE_SCENES.market.spoils_of_the_triumph'), true);
    }
    if (G.staff.scout) { E.P(170, 172, 1, { tunic: '#3f7a5a', hair: '#6a4a2a', item: 'scroll' }); E.sign(170, 186, $t('places.PLACE_SCENES.market.your_scout_pips', { pips: E.pips(G.staff.scout.skill, 3) })); }
    { const free = capacity() - G.roster.length; E.sign(60, 48, free > 0 ? $t('places.PLACE_SCENES.market.your_cells_free_free', { free }) : $t('places.PLACE_SCENES.market.your_cells_are_full'), free > 0); }
    // a cart come in from the country, and the dealer's dog under it
    E.stands(181, { deep: 8 });
    R(8, 179, 36, 3, 'rgba(40,24,8,.23)'); R(4, 170, 6, 2, '#5e4426');
    for (let q = 0; q < 3; q++) E.sack(16 + q * 9, 166, q % 2 ? '#c9b48a' : '#b8a070');
    R(8, 166, 34, 9, '#543a25'); for (const y of [166, 170]) { R(8, y, 34, 3, '#966236'); R(8, y, 34, 1, '#c78c4c'); }
    for (const x of [9, 24, 39]) { R(x, 164, 2, 10, '#633d25'); R(x, 164, 1, 9, '#b17a3f'); R(x, 167, 1, 1, '#303038'); R(x, 171, 1, 1, '#303038'); }
    for (const x of [14, 34]) {      // the iron tyre, the spokes and the pin through the end of the axle
      for (const dx of [-4, 3]) R(x + dx, 174, 1, 5, '#32271f');
      for (const y of [172, 180]) R(x - 2, y, 4, 1, '#32271f');
      for (const y of [173, 179]) { R(x - 3, y, 6, 1, '#32271f'); R(x - 2, y, 4, 1, '#996330'); }
      for (const dx of [-3, 2]) R(x + dx, 174, 1, 5, '#78502d');
      R(x - 1, 173, 1, 7, '#b68346'); R(x - 3, 176, 6, 1, '#b68346'); R(x - 2, 175, 4, 3, '#4a3020'); R(x - 1, 176, 2, 1, '#e8c276');
    }
    E.stands();
    E.animal('dog', 51, 185, 1, { c: '#8a6a4a', seed: 3, wag: true });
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
    const blow = Math.max(0, -Math.cos(T * 3)) * hard, flick = 0.72 + 0.28 * Math.sin(T * 9 + 1) * Math.sin(T * 5.3) + 0.1 * Math.sin(T * 23);      // (flick: the fire's light on the room, never twice the same)
    forgeHearth(R, lv, flick);
    for (let i = 0; i < 6; i++) { const p = (T * 0.18 + i / 6) % 1; E.ctx().globalAlpha = 0.34 * (1 - p) * Math.min(1, p * 5); R(48 + (i * 13) % 40 + Math.sin(p * 5 + i) * 3, 74 - p * 42, 8 + Math.round(p * 6), 4, '#a89c90'); }      // the smoke, drawn up the hood
    for (let i = 0; i < 3; i++) { const p = (T * 0.05 + i / 3) % 1; E.ctx().globalAlpha = 0.09 * (1 - p) * Math.min(1, p * 6); R(36 + p * 170, 8 + i * 3, 34, 2, '#a89c90'); } E.ctx().globalAlpha = 1;      // and what the hood does not take, along under the beams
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
      for (let i = 0; i < 20; i++) { const x = 46 + i * 3 + (i * 5) % 2, y = 126 + (i * 7) % 3; R(x, y, 2, 2, '#2a1410'); R(x, y, 2, 1, (i + Math.floor(ft * 4)) % 5 ? '#5a1c12' : '#ff8a3a'); }
      c2.globalCompositeOperation = 'lighter'; for (let q = 0; q < 3; q++) R(50 - q * 2, 112 - q * 3, 52 + q * 4, 16 + q * 3, `rgba(255,130,40,${(0.05 * hot).toFixed(3)})`); c2.globalCompositeOperation = 'source-over'; E.heat(76, 123, 64, 28, 0.6 + 0.4 * blow); }      // and the bloom of it, and the air swimming in the mouth of the hearth
    // the bellows, on a trestle against the hearth with their pipe into the side of it: a bag of leather between two
    // boards, hinged at the pipe, and a boy at the pole of the upper one. As it comes down the fire jumps (blow, above)
    const open = 0.5 + 0.5 * hard * Math.sin(T * 3); let pole = 0;
    E.stands(141); R(138, 128, 2, 13, '#4a3520'); R(154, 128, 2, 13, '#4a3520'); R(134, 127, 26, 2, '#5e4426'); R(124, 123, 12, 2, '#55504a'); R(124, 123, 12, 1, '#6f7478'); R(134, 124, 26, 3, '#6b4526'); R(134, 124, 26, 1, '#8a6230');
    for (let c = 0; c < 13; c++) {
      const x = 134 + c * 2;
      pole = 122 - Math.round((1 + 9 * open) * (c + 1) / 13);
      const fold = Math.floor((pole + 124) / 2);
      R(x, pole + 2, 2, 122 - pole, '#753320'); R(x, fold, 2, 1, '#b46332');
      if (pole < 118) R(x, fold + 1, 2, 1, '#482315');
      R(x, pole, 2, 2, '#6c411e'); R(x, pole, 2, 1, '#d09850');
      if (c % 5 === 1) { R(x, pole, 1, 2, '#c1c7cc'); R(x, 124, 1, 2, '#a29982'); }
    }
    R(128, 122, 4, 4, '#49362b'); R(128, 122, 4, 1, '#c09457'); R(133, 121, 3, 5, '#433025'); R(134, 122, 1, 2, '#f8c476');
    R(160, pole, 7, 2, '#6b4f2c'); R(160, pole, 7, 1, '#c4924c'); R(162, pole, 1, 2, '#5b3520'); E.stands();
    const miller = mapOf().tales && taleEnd('widower') === 'smith';      // (the boy, or Gnaeus the miller, if his wife would not have him back: TALES.widower in wilds.js)
    E.P(171, 143, -1, Object.assign({ hand: [5, pole - 143] }, miller ? { staff: 1, tunic: '#b8a888', apron: '#3a2a1c', hair: '#8a8a8a', skin: '#c9966c' } : { tunic: '#7a6a4a', apron: '#654329', face: open < 0.4 ? 'down' : undefined, hair: '#6a4a2a', skin: '#d9a57c' }));
    if (miller) E.sign(170, 92, $t('places.PLACE_SCENES.smith.gnaeus_5_off'), true);
    for (let i = 0; i < 9; i++) { const p = (T * 0.22 + i / 9) % 1, ex = 52 + (i * 13) % 48 + Math.sin(p * 7 + i) * 4 + p * 14, ey = 116 - p * (40 + (i % 3) * 16); E.ctx().globalAlpha = (1 - p) * 0.9; R(ex, ey, 1, 1, i % 3 ? '#ffb060' : '#ffe9a0'); } E.ctx().globalAlpha = 1;      // embers going up out of it
    // a small barred window over the tools, for the day to come in at
    R(138, 22, 30, 26, '#241a14'); R(140, 24, 26, 22, E.night > 0.6 ? '#1a2234' : '#9fc4dc'); R(140, 24, 26, 3, E.night > 0.6 ? '#141a28' : '#c4dcea'); for (let x = 146; x < 166; x += 7) R(x, 24, 1, 22, '#3a2a1c'); R(136, 48, 34, 2, '#55402a');
    // the slack tub, in reach of the anvil
    E.stands(144); R(180, 127, 16, 17, '#6b4f2c');
    for (let x = 181; x < 196; x += 3) { R(x, 129, 2, 14, x < 188 ? '#a26838' : '#86532d'); R(x, 129, 1, 14, x < 188 ? '#c48845' : '#9b673d'); }
    for (const y of [130, 139]) { R(180, y, 16, 2, '#353438'); R(181, y, 11, 1, '#72757a'); R(182, y, 2, 1, '#deb280'); R(190, y, 1, 1, '#c1c7cc'); }
    R(179, 126, 18, 3, '#c4874a'); R(179, 128, 18, 1, '#4a2d20'); R(181, 126, 14, 2, '#386989'); R(182, 126, 9, 1, '#6aacc2');
    R(182 + Math.round(2 + 2 * Math.sin(T * 3)), 127, 4, 1, '#e3bd85'); E.water(181, 126, 14, 2, { k: 0.4 }); E.stands();
    // the anvil, with a horn to it, and what lies on its face: the piece while he works it, his hammer while he is away
    const blowAt = (round.t / 0.675 + 0.9) % 1, heat = 1 - round.k, struck = round.part === 'forge' && blowAt >= 0.5 && blowAt < 0.64;      // (blowAt: how far through one blow he is, as the hammer in yardPerson counts it)
    const glowing = h => h > 0.8 ? '#fff4c8' : h > 0.6 ? '#ffd65a' : h > 0.42 ? '#ffa02c' : h > 0.25 ? '#e8641e' : h > 0.1 ? '#b8321a' : '#7a2c1c';      // (the colour of iron as hot as that)
    E.stands(144);
    R(218, 140, 22, 4, '#402a1c'); R(218, 140, 22, 1, '#956136'); R(219, 141, 20, 2, '#674024');
    for (const x of [220, 236]) { R(x, 141, 2, 3, '#3a3431'); R(x, 141, 1, 1, '#bda17a'); }
    R(222, 134, 14, 5, '#43474c'); R(223, 134, 3, 5, '#666b71'); R(232, 134, 4, 5, '#303238');
    R(220, 138, 18, 2, '#343538'); R(221, 138, 16, 1, '#74787b');
    R(216, 131, 26, 3, '#595e64'); R(219, 134, 20, 1, '#47484a'); R(216, 131, 26, 1, '#343237');
    R(212, 128, 31, 3, '#7d8288'); R(212, 128, 31, 1, '#d3d7d8'); R(237, 128, 3, 1, '#393632');
    for (let i = 0; i < 4; i++) { R(243 + i * 2, 128, 2, 4 - i, '#818890'); R(243 + i * 2, 128, 2, 1, '#b7c2c6'); }
    R(212, 128, 2, 3, `rgba(255,170,90,${(0.5 * flick).toFixed(2)})`); R(216, 131, 1, 3, `rgba(255,150,70,${(0.4 * flick).toFixed(2)})`); R(222, 134, 1, 7, `rgba(255,140,60,${(0.3 * flick).toFixed(2)})`);      // the fire on the side of the anvil that faces it
    if (round.part === 'forge') {
      const h = heat + (struck ? 0.15 : 0);
      R(214, 126, 12, 2, glowing(h)); R(215, 126, 10, 1, glowing(h + 0.16));
      R(214, 128, 12, 1, `rgba(255,164,74,${(0.8 * h).toFixed(2)})`);
    } else {
      R(230, 126, 8, 2, '#4b2e20'); R(231, 127, 6, 1, '#7a5a2a'); R(232, 126, 4, 1, '#c98b43');
      R(237, 125, 4, 3, '#8d9094'); R(237, 125, 4, 1, '#c1c7cc'); R(239, 126, 1, 1, '#514437');
    }
    E.stands();
    // and the smith, wherever his round has him
    const halo = (x, y, a) => { const c2 = E.ctx(); c2.globalCompositeOperation = 'lighter'; for (let q = 0; q < 4; q++) R(x - 8 - q * 3, y - 3 - q * 2, 16 + q * 6, 5 + q * 3, `rgba(255,140,50,${a.toFixed(3)})`); c2.globalCompositeOperation = 'source-over'; };      // (the light of a hot piece on the air round it)
    const SMITH = { tunic: '#5a4a3a', apron: '#683821', hair: '#2a1c14', skin: '#c9966c', on(P, A) {
      P(-4, -36, 7, 2, '#9e3226'); P(-5, -35, 2, 4, '#74291c'); A(-3, -36, 5, 1, '#d96034');      // the cloth at his brow, knotted behind him
      A(0, -24, 1, 1, '#e7bd76'); A(-3, -18, 7, 2, '#38281b'); A(1, -18, 2, 2, '#c18c42'); A(0, -12, 4, 1, '#9e5b30');
    } }, TONGS = '#3a3532';
    if (round.part === 'forge') {              // at the anvil: the piece held on it in his tongs, and the hammer coming down on the piece
      halo(220, 125, 0.02 + 0.06 * heat + (struck ? 0.05 * heat + 0.01 : 0));      // (brighter under the hammer)
      E.P(206, 146, 1, Object.assign({ item: 'hammer', swing: blowAt, hit: [12, -20], tongs: 8 }, SMITH));
      if (struck) forgeSparks(E, blowAt - 0.5, heat);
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
      // A splash when the tongs break the water. The rings reach the rim before the steam clears.
      if (since >= 0 && since < 0.7) E.air(() => {
        const p = since / 0.7;
        for (const d of [-1, 1]) {
          const x = 188 + d * Math.round(5 * p);
          R(x - 1, 126, 3, 1, '#cae6e9');
          for (let i = 0; i < 3; i++) {
            const u = p * (1.5 + i * 0.45);
            if (u < 1) R(189 + d * (1 + (4 + i) * u), 125 - (36 - i * 8) * u * (1 - u), 1, 2, i % 2 ? '#bfe8fa' : '#70b7d2');
          }
        }
      });
      if (since >= 0 && since < 2.2) { for (let i = 0; i < 7; i++) { const p = Math.min(1, since / 2 + i * 0.05); c2.globalAlpha = 0.5 * (1 - p); R(181 + (i * 5) % 12 + Math.sin(p * 6 + i) * 5, 124 - p * (30 + i * 4), 5 + Math.round(p * 5), 4, '#e8e4dc'); } if (since < 0.5) { c2.globalAlpha = 1 - since * 2; R(183, 126, 9, 1, '#ff9a4a'); } }
      if (since >= 0.6 && since < 7.6) for (let i = 0; i < 3; i++) { const p = (T * 0.4 + i / 3) % 1; c2.globalAlpha = 0.4 * (1 - p) * (1 - (since - 0.6) / 7); R(185 + Math.sin(p * 5 + i) * 3, 124 - p * 22, 4 + Math.round(p * 3), 3, '#d8d4cc'); }
      c2.globalAlpha = 1; }
    // the wall: a board of planks low on it, and on it every piece he has to sell, drawn as the list beside the picture
    // draws it (forgeArt) and as big as it is on a man, each on its peg at the height of whoever stands before it, with a
    // tag in the colour of its grade on the rail under it
    const stock = G.smith.stock.slice(0, 8), P0 = FORGE_PEG;
    forgeCloth(E, stock.find(it => it.pride));
    R(326, 86, 164, 44, '#211914'); R(327, 87, 162, 42, '#694529');
    for (let i = 0; i < 8; i++) {
      const x = P0.x + i * P0.step, it = stock[i], chosen = it && typeof ui !== 'undefined' && it.id === ui.isel;
      R(x - 10, 88, 20, 40, '#2c1c15'); R(x - 9, 89, 18, 38, chosen ? '#815127' : '#49372b');
      R(x - 9, 89, 18, 1, '#a67742'); R(x - 9, 91, 18, 27, chosen ? '#69402b' : (i % 2 ? '#352823' : '#3b2a24'));
      // A brass hook carries the armour by its neck. A loop of hide reaches down to a blade.
      R(x - 9, 91, 2, 27, '#291c18'); R(x + 8, 91, 1, 27, '#271b18');
      for (const d of [-6, 5]) {
        const grain = 96 + ((i * 7 + d + 6) % 12);
        R(x + d, grain, 1, 7, '#261813'); R(x + d + 1, grain + 2, 1, 4, '#714927');
        R(x + d, 89, 1, 1, '#f6cb73'); R(x + d, 90, 1, 1, '#362317');
      }
      if (it && it.slot === 'weapon') {
        R(x - 1, 93, 2, 9, '#241715'); R(x - 1, 93, 1, 8, '#996238'); R(x, 100, 1, 2, '#ba8549');
      }
      R(x - 2, 90, 4, 4, '#241715'); R(x - 1, 91, 2, 4, it ? '#ac804a' : '#66452b');
      R(x - 1, 91, 2, 1, it ? '#f6cb73' : '#9e7546'); R(x - 1, 92, 1, 2, it ? '#ffe39a' : '#9e7546');
      R(x - 9, 124, 18, 3, '#68452d'); R(x - 9, 124, 18, 1, '#906237');
      if (chosen) R(x - 8, 126, 16, 1, '#f7cd70');
    }
    stock.forEach((it, i) => {
      const x = P0.x + i * P0.step, y = P0.y, c = RAR_COL[it.r];
      if (!forgeArt(E.ctx(), it, x, y)) { R(x - 5, y, 10, 14, c); R(x - 5, y, 10, 2, shade(c, 1.3)); }      // (where there is no page to draw it on: a block of its colour)
      // The grade is enamel between two pins. The anvil above it is the smith's own stamp.
      R(x - 7, y + 25, 14, 5, '#211614'); R(x - 4, y + 26, 8, 3, c); R(x - 4, y + 26, 8, 1, shade(c, 1.3));
      R(x - 4, y + 28, 8, 1, shade(c, 0.7));
      for (const a of [x - 6, x + 5]) { R(a, y + 26, 1, 3, '#825431'); R(a, y + 26, 1, 1, '#edbe75'); }
      if (it.mw) {
        R(x - 3, y + 20, 6, 1, '#fff0a6'); R(x - 3, y + 21, 4, 1, '#e7a438');
        R(x - 2, y + 22, 1, 1, '#cb812c'); R(x - 3, y + 23, 3, 1, '#ffcf60');
      }
      if (it.pride) { R(x + 4, y - 7, 4, 7, '#b83329'); R(x + 3, y - 6, 6, 3, '#edb946'); R(x + 5, y - 7, 2, 5, '#ffdf79'); }
    });
    const notice = stock.length ? $t('places.PLACE_SCENES.smith.length_piece_v_for_sale', { length: G.smith.stock.length, v: G.smith.stock.length === 1 ? '' : 'S' }) : $t('places.PLACE_SCENES.smith.sold_out');
    const chosen = typeof ui !== 'undefined' && stock.find(it => it.id === ui.isel);
    if (stock.length) E.visit(416, 172, townsman(8), townBlade);
    if (chosen) {
      const price = buyPrice(chosen, true), w = provTextW(String(price)) + 13, x = 406 + Math.round((provTextW(notice) + 8 - w) / 2) + 3;
      R(x - 1, 73, w + 2, 13, '#211914'); R(x, 74, w, 11, '#bc8639'); R(x, 74, w, 1, '#fbe599'); R(x + 1, 75, w - 2, 9, '#251917');
      E.price(x + 3, 77, price);
      E.sign(406 - Math.round(w / 2) - 3, 82, notice);
    } else E.sign(406, 82, notice);
    R(552, 60, 34, 80, '#e8dcc0'); R(552, 60, 34, 80, 'rgba(255,240,200,.25)'); R(550, 58, 38, 3, '#6b4f2c'); R(550, 58, 3, 82, '#6b4f2c');      // the door, and daylight
    // tools on the wall by the hearth, coal, a bench, and your own spare pieces in a crate by the door
    R(136, 58, 34, 3, '#633d24'); R(136, 58, 34, 1, '#bc8d50');
    for (const x of [140, 151, 162]) {
      R(x, 59, 2, 17, '#875530'); R(x, 60, 1, 14, '#c18b52'); R(x - 1, 59, 4, 2, '#2c2420');
      if (x === 151) { R(x - 1, 69, 4, 12, '#7e8185'); R(x, 69, 1, 12, '#d8d6c9'); R(x - 1, 72, 4, 1, '#393332'); }
      else { const w = x === 140 ? 8 : 6;
        R(x - 3, 73, w, 5, '#555962'); R(x - 3, 73, w, 1, '#bfc3c4'); R(x - 3, 74, 2, 4, '#939697'); R(x - 2, 78, w - 2, 1, '#2c2522'); }
    }
    for (let i = 0; i < 14; i++) R(8 + (i * 7) % 20, 136 - (i % 4), 4, 3, i % 3 ? '#1c1614' : '#2e2a28'); R(6, 138, 26, 3, '#1c1614');
    // the bench, out from the wall so that whoever works at it stands clear of the board over it: a helmet that is done, a blade laid by, the plate that is being worked at the end of it, and sacks of charcoal under it
    E.stands(152);    R(340, 136, 50, 4, '#6b4f2c'); R(340, 136, 50, 1, '#8a6a3a'); R(343, 140, 4, 12, '#5e4426'); R(383, 140, 4, 12, '#5e4426'); R(346, 128, 10, 8, '#b98a34'); R(346, 128, 10, 2, '#dcae48'); R(348, 132, 6, 2, '#1c1310'); R(361, 135, 12, 1, '#c1c7cc'); R(359, 134, 3, 2, '#6b4526'); R(377, 134, 10, 2, '#b98a34'); R(377, 134, 10, 1, '#dcae48');
    R(350, 143, 13, 9, '#c9b48a'); R(350, 143, 13, 1, '#e0cfa6'); R(350, 151, 13, 1, '#a8956a'); R(363, 146, 2, 3, '#a8956a'); R(366, 145, 13, 7, '#bfa97e'); R(366, 145, 13, 1, '#d6c49a'); R(366, 151, 13, 1, '#a8956a'); R(379, 147, 2, 3, '#a8956a'); E.stands();
    const spare = Math.min(8, G.armoury.length);
    if (spare) {      // the school's spare pieces on hooks above its chest
      R(489, 92, 58, 34, '#291e19'); R(490, 93, 56, 33, '#4e3a2a');
      for (const y of [94, 110]) { R(490, y, 56, 2, '#30251c'); R(490, y, 56, 1, '#986438'); }
      const chosen = typeof ui !== 'undefined' ? G.armoury.findIndex(it => it.id === ui.isel) : -1;
      const start = chosen >= spare ? Math.floor(chosen / spare) * spare : 0;
      G.armoury.slice(start, start + spare).forEach((it, i) => {
        const x = 497 + i % 4 * 14, y = 97 + Math.floor(i / 4) * 16, sheet = forgeSheet(E.ctx(), it, true);
        const on = start + i === chosen;
        R(x - 6, y, 12, 12, on ? '#794322' : '#33231e');
        R(x - 6, y, 1, 12, on ? '#efbc60' : '#291a17');
        R(x - 1, y - 2, 2, it.slot === 'weapon' ? 8 : 4, '#85532d'); R(x - 1, y - 2, 2, 1, '#eac077');
        R(x - 4, y + 12, 8, 1, it.relic ? '#fbe08a' : RAR_COL[it.r]);
        if (on) { R(x - 6, y + 12, 12, 1, '#f7cd70'); R(x + 5, y, 1, 12, '#efbc60'); }
        if (sheet) forgeHang(E.ctx(), sheet, x, y + 1);
        else R(x - 3, y, 6, 10, RAR_COL[it.r]);
      });
    }
    E.stands(144); R(488, 126, 60, 18, '#7a5a34'); R(488, 126, 60, 2, '#af824a');
    for (let x = 494; x < 548; x += 8) R(x, 128, 1, 16, '#5e4426');
    for (const x of [491, 542]) { R(x, 126, 3, 18, '#393333'); R(x + 1, 126, 1, 15, '#70675a'); R(x + 1, 130, 1, 1, '#d1b68b'); }
    R(515, 128, 6, 5, '#452f21'); R(516, 128, 4, 4, '#c29446'); R(517, 129, 2, 2, '#59361d'); E.stands();
    if (spare) E.sign(518, 140, $t('places.PLACE_SCENES.smith.your_racks_length', { length: G.armoury.length }));      // (its name on the front of it, under the pieces and not over them)
    { const c = E.ctx(); c.save(); c.beginPath(); c.rect(0, 140, 590, 50); c.clip(); c.translate(124, 140); c.scale(1, 0.22); sceneGlow(c, 0, 0, 200, '255,150,60', 0.3 * flick); c.restore(); }      // firelight across the floor, moving as the fire moves: brightest at the foot of the hearth, and dying away along the boards and toward the front of them
    // beams, posts and what hangs from them
    R(0, 0, 590, 6, '#241a14'); R(0, 6, 590, 1, '#3a2a1c'); for (const x of [182, 288]) E.at(140, () => { R(x, 6, 5, 134, '#3a2a1c'); R(x, 6, 1, 134, '#55402a'); R(x - 4, 6, 13, 4, '#3a2a1c'); });      // (the posts behind whoever is at work in front of them)
    for (let i = 0; i < 3; i++) {
      const hx = 204 + i * 26, hy = 62 + (i % 2) * 6;
      R(hx + 4, hy - 4, 2, 6, '#ac7841'); R(hx + 2, hy, 6, 2, '#a7abad'); R(hx + 1, hy + 1, 8, 1, '#797879');
      for (const x of [hx, hx + 8]) { R(x, hy + 2, 2, 7, '#8c9297'); R(x, hy + 3, 1, 1, '#373537'); R(x, hy + 6, 1, 1, '#373537'); R(x, hy + 8, 2, 1, '#d3d1c8'); }
    }
    R(236, 6, 1, 26, '#55504a'); R(232, 32, 9, 5, '#b98a34'); R(233, 31, 7, 1, '#dcae48'); E.lamp(236, 33);
    E.sign(76, 22, $t('places.PLACE_SCENES.smith.the_forge_pips', { pips: E.pips(lv, 4) }), lv >= 4);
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
      E.sign(374, 166, $t('places.PLACE_SCENES.smith.your_armourer_pips', { pips: E.pips(G.staff.faber.skill, 3) }), G.staff.faber.skill >= 3);      // (on the floor before him)
    } else if ((G.hires || []).some(h => h.role === 'faber')) {
      E.P(558, 147, -1, { tunic: '#6a5a4a', apron: '#3a2a1c', hair: '#2a1c14', item: 'bag' }); E.sign(534, 156, $t('places.PLACE_SCENES.smith.an_armourer_seeks_a_place'), true);      // (just inside the door, clear of your racks and of where the master of the house waits)
    }
    // a commission, under its cloth until the next games: on a stand of its own, beyond the anvil
    if (G.smith.order) { E.stands(142); R(259, 140, 14, 2, '#4a3520'); R(265, 116, 2, 24, '#5e4426'); R(258, 108, 16, 2, '#5e4426');
      R(256, 102, 20, 20, '#a8261c'); R(261, 96, 10, 6, '#a8261c'); R(262, 95, 8, 1, '#d0463a'); R(261, 96, 1, 6, '#c23b2e'); R(256, 102, 5, 1, '#d0463a'); R(271, 102, 5, 1, '#d0463a'); R(256, 103, 1, 19, '#c23b2e'); R(262, 105, 1, 15, '#8a1c14'); R(269, 104, 1, 17, '#8a1c14'); R(275, 103, 1, 19, '#8a1c14');
      R(256, 122, 4, 3, '#a8261c'); R(263, 122, 5, 2, '#a8261c'); R(271, 122, 5, 4, '#a8261c'); E.stands(); E.sign(252, 90, $t('places.PLACE_SCENES.smith.your_commission'), true); }      // (its name over it, and clear of the board)
    // ingots stacked by the wall, and a barrel of quenching oil
    for (let i = 0; i < 3 + lv * 2; i++) R(300 + (i % 4) * 9 + (Math.floor(i / 4) % 2) * 4, 136 - Math.floor(i / 4) * 4, 8, 3, i % 3 ? '#8d9094' : '#b98a34');
    E.stands(146); E.barrel(468, 144); E.barrel(480, 146); E.stands();
    E.lamp(280, 76);
    // on the floor nearer you, by the fire: the coal heap with its shovel, and the long trough the big pieces are quenched in
    E.at(180, () => { for (let dy = 0; dy < 12; dy++) { const w = 6 + dy * 2; R(40 - w, 167 + dy, w * 2, 1, dy % 3 ? '#1c1614' : '#241d1a'); } for (let i = 0; i < 16; i++) R(20 + (i * 11) % 40, 169 + (i * 5) % 9, 3, 2, i % 4 === 0 ? '#5a534e' : i % 2 ? '#3a3532' : '#4a4440'); for (let dy = 0; dy < 12; dy += 2) R(40 + 5 + dy * 2, 167 + dy, 2, 1, 'rgba(255,150,70,.35)');      // (lumps that catch the light, and the fire along the side of it that faces the hearth)
      R(62, 150, 2, 26, '#6b4f2c'); R(62, 150, 1, 26, '#8a6a3a'); R(59, 174, 8, 6, '#7d8288'); R(59, 174, 8, 1, '#a3a6aa'); R(14, 179, 54, 1, 'rgba(0,0,0,.25)'); });
    E.at(182, () => { R(224, 168, 56, 12, '#5a4a3c'); R(224, 168, 56, 2, '#75624f'); R(224, 178, 56, 2, '#3f342a'); R(227, 170, 50, 3, '#2f6a96'); R(227, 170, 50, 1, '#4a8cba'); R(230 + Math.floor((T * 5) % 36), 171, 6, 1, '#7fb4d8'); E.water(227, 170, 50, 3, { k: 0.4 }); R(226, 180, 4, 2, '#3a2a1c'); R(274, 180, 4, 2, '#3a2a1c');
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
    const left = G.festival ? G.festival.day - G.day : -1;
    const festival = left >= 0 && left <= 5 ? (left === 0 && G.festival.shown ? G.festival.shown : G.festival.type) : null, silk = !shut && ARENA_SILKS[festival];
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
        // Lashings hold the cross braces against the upright. The split ends of the boards are dark with pitch.
        R(x, ty + 2, 3, 13, '#49301d'); R(x, ty + 1, 1, 13, '#bf8d50');
        for (const v of [3, 5, 11]) R(x - 1, ty + v, 5, 1, '#d4ad6d');
        R(x + 5, ty + 2, 4 + (b % 5), 1, W.l); R(x + 15, ty + 9, 5, 1, W.d);
        if (b % 2) {      // a round shield hung from the rail
          const c = (b + x0 / 4) % 4 ? '#973428' : '#31505a';
          R(x + 9, ty + 1, 8, 12, '#442a18'); R(x + 7, ty + 3, 12, 8, '#442a18');
          R(x + 10, ty + 1, 6, 10, '#d5a555'); R(x + 8, ty + 3, 10, 6, '#d5a555');
          R(x + 11, ty + 2, 4, 8, c); R(x + 9, ty + 4, 8, 4, c); R(x + 12, ty + 5, 2, 2, '#ffe5a1');
        }
        if (E.games) for (let q = 0; q < 3; q++) if ((b * 3 + q) % 5) arenaBench(E, x + 4 + q * 7, ty, b * 3 + q);
      }
      for (let x = 30; x < 560; x += 6) { const hgt = 40 + ((x * 7) % 5) - (x % 18 === 0 ? 4 : 0), c = (x / 6) % 3 ? W.c : shade(W.c, 0.9); R(x, 124 - hgt, 6, hgt, c); R(x, 124 - hgt, 1, hgt, W.l); R(x + 5, 124 - hgt, 1, hgt, W.d); R(x + 1, 124 - hgt - 2, 4, 2, c); R(x + 2, 124 - hgt - 4, 2, 2, c); if ((x * 13) % 7 === 0) R(x + 2, 124 - hgt + 12 + (x % 11), 2, 3, W.d); }
      R(30, 96, 530, 3, W.d); R(30, 96, 530, 1, W.l); R(30, 112, 530, 3, W.d); R(30, 112, 530, 1, W.l);      // the rails the logs are pegged to
      for (let x = 32; x < 560; x += 12) {
        for (const y of [96, 112]) R(x, y + 1, 2, 2, '#382514');
        R(x, 88 + x % 5, 1, 6, '#987143'); R(x + 6, 101 + x % 3, 1, 7, '#62401f');
      }
      if (sunlit) for (let x = 30; x < 560; x += 6) { const hgt = 40 + ((x * 7) % 5) - (x % 18 === 0 ? 4 : 0); R(x + 2, 120 - hgt, 2, 1, 'rgba(255,240,200,.55)'); R(x + (sceneSun > 0 ? 1 : 4), 122 - hgt, 1, 3, 'rgba(255,240,200,.3)'); }      // the sun on the point of every log, and down the side of it that faces the sun
    }
    for (let r = 0; t && r < rows; r++) {
      const y = 124 - (r + 1) * 26, inset = r * 8, bays = 17 - Math.ceil(r / 2);
      R(30 + inset, y, 530 - inset * 2, 26, r % 2 ? shade(W.c, 0.94) : W.c); R(30 + inset, y, 530 - inset * 2, 2, W.l); R(30 + inset, y + 24, 530 - inset * 2, 2, W.d);
      for (let i = 0; i < bays; i++) {
        const x = 287 + (i - (bays - 1) / 2) * 30;
        arenaBay(R, x, y, W, t, r > 0);
        if (r === 3 && (i === 0 || i === 3 || i === 11 || i === 14)) arenaVictory(R, x + 8, y + 7, imperial);
        else if (E.games && r && (i + r) % 4) {
          arenaBench(E, x + 4, y + 21, 2 * i + r); arenaBench(E, x + 10, y + 21, 2 * i + r + 1);
        }
        if (i === bays - 1) { R(x + 20, y + 3, 6, 23, W.l); R(x + 24, y + 3, 2, 23, W.d); }
      }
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
    if (t >= 2 && !shut) {      // the sails over the upper benches, drawn in toward the sand
      const red = imperial ? '#63285c' : t >= 3 ? '#952d28' : '#98442e';
      for (let i = 0; i < 6; i++) {
        const x = 70 + i * 75;
        for (let j = 0; j < 5; j++) {
          const u = x + j * 15, c = (i + j) % 2 ? red : '#f0d49a', drop = j === 2 ? 2 : j % 2;
          R(u, top - 5 + drop, 15, 5 - drop, c); R(u, top - 5 + drop, 15, 1, shade(c, 1.22)); R(u, top - 1, 15, 1, shade(c, 0.65));
        }
        R(x, top - 5, 1, 5, '#644725'); R(x + 74, top - 5, 1, 5, '#644725');
      }
    }
    for (let i = 0; i < 7; i++) { const x = 70 + i * 75; R(x, top - 14, 1, 14, '#5a4326'); if (shut) { R(x + 1, top - 13, 1, 7, imperial ? '#7a3a8e' : '#8a7a5a'); continue; } const fc = imperial ? (i % 2 ? '#e8b545' : '#7a3a8e') : ['#8a2a20', '#c9a21e', '#2f6db8'][i % 3], fy = top - 14 + (Math.sin(T * 4 + i) > 0 ? 0 : 1), g = E.wx.gust || 0;
      if (g < 0.02) R(x + 1, fy, 7, 4, fc); else { const L = 7 + Math.round(g * 3); for (let q = 0; q < L; q++) R(x + 1 + q, fy + Math.round(Math.sin(T * 10 - q * 0.9 + i * 1.7) * g * 1.7 * (q / L)), 1, 4, fc); } }      // (in a wind a flag stands out longer, and a wave runs down it from the pole)
    // the gate: a gatehouse, wider and taller than any arch of the wall. Of logs at the village pits, two towers of them
    // with a beam between; of stone anywhere greater, two piers under an attic with its panel for the name. The way in
    // goes back dark under the seats to the light on the sand at the far end of it, under a portcullis of oak.
    const g0 = t === 0 ? 84 : 86, sand = E.night > 0.5 ? '#3a3640' : E.games ? '#e0c48a' : '#b89a66';
    if (t === 0) { for (const x0 of [248, 328]) { for (let x = x0; x < x0 + 14; x += 7) { const h = 62 + ((x * 3) % 4); R(x, 124 - h, 7, h, (x / 7) % 2 ? W.c : shade(W.c, 0.9)); R(x, 124 - h, 1, h, W.l); R(x + 6, 124 - h, 1, h, W.d); R(x + 1, 122 - h, 5, 2, W.c); R(x + 2, 120 - h, 3, 2, W.c); } R(x0 - 1, 80, 16, 2, W.d); R(x0 - 1, 100, 16, 2, W.d); R(x0 - 1, 116, 16, 2, W.d); } R(244, 76, 102, 8, W.d); R(244, 76, 102, 1, W.l); R(244, 83, 102, 1, '#3a2a1c'); }
    else { R(246, 64, 98, 60, W.c); R(246, 64, 98, 14, shade(W.c, 1.06)); R(244, 62, 102, 3, W.l); R(244, 76, 102, 2, W.d);
      for (const x0 of [248, 330]) { R(x0, 78, 12, 46, W.l); R(x0 + 9, 78, 3, 46, W.c); R(x0 + 3, 80, 1, 42, shade(W.l, 1.06)); R(x0 - 2, 78, 16, 3, W.l); R(x0 - 2, 81, 16, 1, W.d); R(x0 - 2, 120, 16, 4, W.c); } }
    if (!t) {
      for (const x of [248, 328]) {
        for (const y of [67, 71, 100, 116]) {
          R(x - 1, y, 16, 3, '#493626'); R(x, y, 14, 1, '#c39659');
          for (const u of [1, 11]) R(x + u, y + 1, 2, 1, '#d6b980');
        }
        R(x - 1, 77, 16, 5, '#493f37'); R(x, 77, 14, 1, '#847867');
        for (const u of [2, 10]) R(x + u, 79, 2, 2, '#b3a58b');
      }
    } else {
      for (const x of [248, 330]) {
        R(x + 1, 82, 1, 38, W.d); R(x + 7, 82, 1, 38, W.c); R(x - 2, 119, 16, 2, W.l);
        R(x - 2, 121, 16, 1, W.d); R(x - 3, 123, 18, 1, W.d);
        for (const dx of [0, 8]) { R(x + dx, 79, 4, 3, W.d); R(x + dx + 1, 79, 2, 2, W.l); }
      }
      // Wedge stones turn the passage into the dark. The centre stone stands proud of its neighbours.
      for (const d of [-1, 1]) for (const [u, y, w] of [[5, 80, 9], [15, 82, 7], [23, 85, 6], [29, 89, 4]]) {
        const x = d === 1 ? 295 + u : 295 - u - w;
        R(x, y, w, 6, W.d); R(x, y, w - 1, 5, W.l);
      }
      R(290, 79, 10, 5, W.d); R(292, 83, 6, 4, W.d); R(291, 79, 8, 4, W.l); R(293, 83, 4, 3, W.l);
    }
    // toward evening the sun is gold on the gate: on the attic and the piers of a stone one and along the top course of
    // the wall, or on the two towers of the pits; and down whichever corner faces it, brighter
    if (sunlit && sceneLow > 0.3) { const a = (sceneLow - 0.3) * 0.5, gold = `rgba(255,196,110,${a.toFixed(3)})`, pale = `rgba(255,226,170,${(a * 0.9).toFixed(3)})`;
      if (t === 0) for (const x0 of [248, 328]) { R(x0, 62, 14, 62, gold); R(sceneSun > 0 ? x0 : x0 + 12, 62, 2, 62, pale); }
      else { R(246, 64, 98, 12, gold); for (const x0 of [248, 330]) R(x0, 78, 12, 46, `rgba(255,196,110,${(a * 0.7).toFixed(3)})`); R(sceneSun > 0 ? 246 : 342, 64, 2, 60, pale); R(30 + (rows - 1) * 8, top, 530 - (rows - 1) * 16, 26, `rgba(255,196,110,${(a * 0.4).toFixed(3)})`); } }
    R(262, g0 + (t ? 8 : 0), 66, 124 - g0 - (t ? 8 : 0), '#120c0a'); if (t) { R(266, g0 + 4, 58, 4, '#120c0a'); R(272, g0 + 1, 46, 3, '#120c0a'); R(280, g0 - 1, 30, 2, '#120c0a'); }
    // The portcullis: a grid of oak beams, studded where they cross and shod with iron at the foot, filling the way in up
    // into the steps of its arch. Its foot is where it hangs: drawn up with its shoes over the heads of whoever goes in,
    // or let down to the street.
    const portcullis = foot => {
      const top = x => !t ? g0 : x >= 280 && x < 310 ? g0 - 1 : x >= 272 && x < 318 ? g0 + 1 : x >= 266 && x < 324 ? g0 + 4 : g0 + 8, rail0 = g0 + (t ? 10 : 4);
      for (let y = rail0; y < foot - 4; y += 8) { R(262, y, 66, 3, '#6b4a2a'); R(262, y, 66, 1, '#8a6440'); R(262, y + 3, 66, 1, 'rgba(0,0,0,.4)'); }
      for (let x = 264; x < 326; x += 9) { const y0 = Math.max(top(x), top(x + 3));
        R(x, y0, 4, foot - y0 - 2, '#6b4a2a'); R(x, y0, 1, foot - y0 - 2, '#8a6440'); R(x + 3, y0, 1, foot - y0 - 2, '#4a3220');
        R(x, foot - 3, 4, 2, '#3a342e'); R(x + 1, foot - 1, 2, 1, '#8d9094');
        for (let y = rail0; y < foot - 4; y += 8) R(x + 1, y + 1, 2, 1, '#8d9094'); }
    };
    if (!shut) { R(272, 96, 46, 28, '#1c1410'); R(280, 102, 30, 22, '#2a1e16'); R(286, 108, 18, 16, sand); R(286, 108, 18, 2, shade(sand, 0.7)); R(286, 120, 18, 4, shade(sand, 1.08)); R(272, 96, 1, 28, '#0c0806'); R(317, 96, 1, 28, '#0c0806');
      for (const x of [263, 319]) {
        R(x, 105, 8, 19, '#36241d'); R(x + 1, 106, 6, 18, '#513629');
        for (const y of [110, 116, 122]) R(x, y, 8, 1, '#251814');
      }
      for (let i = 0; i < 4; i++) {
        R(285 - i * 3, 120 + i, 20 + i * 6, 1, shade(sand, 0.78));
        R(286 - i * 2, 120 + i, 18 + i * 4, 1, sand);
      }
      R(287, 110, 16, 3, shade(sand, 1.18)); R(289, 116, 6, 1, shade(sand, 0.86));
      if (E.games) { R(292, 113, 2, 7, '#3a2a1c'); R(298, 114, 2, 6, '#3a2a1c'); }      // (somebody already out on it)
      portcullis(t ? 106 : 102); }
    else { R(272, 96, 46, 28, '#1c1410'); R(280, 102, 30, 22, '#160f0c'); portcullis(124); }      // shut for the month: the portcullis let down to the street
    if (t === 0) {       // an ox skull nailed to the beam over the way in: the horns out and up from a broad brow, the sockets wide apart, and the long nose hanging down over the beam
      const bone = '#e8e2d2', boneD = '#c4bca6', horn = '#d2c8aa', hole = '#1c1410';
      // (the sign of the place hangs just above it: so the horns go out level from the brow and turn up only at their tips, and the nose hangs down into the gateway)
      R(283, 77, 7, 2, horn); R(282, 76, 3, 2, horn); R(282, 76, 1, 1, '#8a7a5a'); R(284, 79, 5, 1, boneD);
      R(300, 77, 7, 2, horn); R(305, 76, 3, 2, horn); R(307, 76, 1, 1, '#8a7a5a'); R(301, 79, 5, 1, boneD);
      R(290, 76, 10, 1, '#f4efe2'); R(289, 77, 12, 5, bone); R(290, 82, 10, 3, bone); R(292, 85, 6, 4, bone); R(293, 89, 4, 2, bone);
      R(294, 78, 2, 9, '#f4efe2'); R(289, 81, 1, 1, boneD); R(300, 81, 1, 1, boneD); R(299, 82, 1, 3, boneD); R(297, 85, 1, 4, boneD); R(296, 89, 1, 2, boneD);
      R(290, 79, 3, 2, hole); R(297, 79, 3, 2, hole); R(291, 81, 1, 1, hole); R(298, 81, 1, 1, hole); R(293, 89, 1, 1, hole); R(295, 89, 1, 1, hole); R(294, 77, 1, 1, '#4a4a4e'); }
    if (imperial) {                                       // the Emperor's colours down the gate and along the wall, and gold on the cornice
      R(30 + (rows - 1) * 8, top, 530 - (rows - 1) * 16, 2, '#e8b545'); R(244, 76, 102, 2, '#e8b545'); R(244, 62, 102, 3, '#e8b545'); R(244, 62, 102, 1, '#fff0b0');
      // The eagle in a pediment above the purple tablet, with two gold wreaths while the summons stands.
      R(250, 65, 90, 11, '#512245'); R(251, 66, 88, 9, '#6c305e');
      for (const u of [254, 272, 278, 308, 314, 332]) {
        R(u, 68, 4, 4, '#d4943b'); R(u + 1, 69, 2, 2, '#6c305e'); R(u, 68, 4, 1, '#ffdf75');
      }
      for (let j = 0; j < 6; j++) {
        R(289 - j * 3, 51 + j * 2, 12 + j * 6, 2, '#592340');
        R(289 - j * 3, 51 + j * 2, 3, 2, '#efb63e'); R(298 + j * 3, 51 + j * 2, 3, 2, '#efb63e');
      }
      arenaEagle(R, 295, 60);
      for (const x of [224, 350, 120, 454]) { const w = Math.sin(T * 2.4 + x) > 0 ? 1 : 0, sw = sceneSwing(T, x, E.wx.gust || 0, 0.17), C = (x2, y2, w2, h2, c2) => sceneCloth(E.ctx(), x2, y2, w2, h2, c2, sw, top + 7);      // (long heavy cloth: in a wind its foot swings out from the wall)
        R(x, top + 6, 16, 1, '#5a4326'); C(x + 1, top + 7, 14, 40 + w, '#7a3a8e'); C(x + 1, top + 7, 14, 2, '#9a5aaa'); C(x + 1, top + 7, 2, 40 + w, '#5a2a6a');
        C(x + 12, top + 9, 1, 35, '#95449b'); C(x + 3, top + 9, 1, 35, '#6a2e77');
        for (const d of [-1, 1]) for (let j = 0; j < 4; j++) {
          const u = x + 7 + d * (5 - j), y = top + 24 + j * 3;
          C(u, y, 2, 3, '#d89739'); C(u, y, 1, 2, '#ffe398');
        }
        C(x + 6, top + 18, 4, 8, '#e8b545'); C(x + 3, top + 18, 10, 3, '#e8b545'); C(x + 2, top + 17, 12, 1, '#ffdc74'); C(x + 7, top + 15, 2, 2, '#ffe699');
        C(x + 1, top + 43 + w, 14, 1, '#e8b545'); C(x + 1, top + 45 + w, 14, 2, '#e8b545');
        for (let q = 0; q < 5; q++) C(x + 1 + q * 3, top + 47 + w, 2, 2, '#d89835');
      }
      E.bare(() => { R(288, 124, 14, 30, '#7a3a8e'); R(288, 124, 1, 30, '#e8b545'); R(301, 124, 1, 30, '#e8b545'); });      // (the purple laid down from the gate: it lies flat, and is walked on)
    }
    // the notice of the games: a board on two posts by the gate, with what is written on it painted there
    const notice = (text, gold) => {
      for (const x of [376, 426]) {
        R(x, 83, 3, 41, '#563720'); R(x, 83, 1, 41, '#ad7d43'); R(x - 4, 122, 10, 2, 'rgba(0,0,0,.2)');
      }
      R(374, 84, 57, 20, '#422915'); R(375, 85, 55, 18, '#7a5531'); R(373, 83, 59, 2, '#b48147');
      R(378, 86, 49, 16, '#ecddb5'); R(380, 88, 45, 2, shut ? '#665843' : '#973428');
      for (let i = 0; i < 3; i++) R(381, 92 + i * 3, 31 - i * 4, 1, '#8b6c47');
      R(417, 94, 5, 6, gold ? '#ae281e' : '#806543'); R(418, 94, 3, 1, '#efbd60');
      E.sign(402, 92, text, gold);
    };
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
    if (silk) for (const x of [193, 382]) festivalStandard(E, x, t ? 51 : 60, silk);
    if (E.games) {
      for (let i = 0; i < 13; i++) { const bx = 250 + i * 7, by = (t ? 78 : 86) + Math.round(Math.sin(i / 12 * Math.PI) * 4); R(bx, by, 7, 1, '#3a2a1c'); sceneCloth(E.ctx(), bx + 1, by + 1, 5, 3 + (Math.sin(T * 5 + i) > 0 ? 1 : 0), silk ? silk[i % 2] : ['#c23b2e', '#e3b04a', '#2f6db8'][i % 3], sceneSwing(T, bx, E.wx.gust || 0, 0.9), by + 1); }      // (and blown out sideways from its cord when there is a wind)
      // The queue cheers in turn as the stands roar. Those with a purse in one hand raise the other.
      for (let i = 0; i < 12; i++) {
        const cheer = (T + 14 - i * 0.1) % 11 < 1.4, o = townsman(i);
        if (i % 4 === 1) o.item = 'bag';
        if (cheer) { o.face = 'up'; o.far = [5, -40]; }
        if (i % 3 === 0 && !o.item) {
          const h = cheer ? -32 : -22;
          o.hand = [7, h]; o.on = (P, A) => townToken(P, A, 8, h);
        }
        E.P(330 + i * 14 + (i % 2) * 3, 150 + (i % 3) * 8, -1, o);
      }
      if (!shut) E.visit(88, 161, townsman(16), townToken);
      E.P(250, 156, 1, { tunic: '#e3b04a', hair: '#2a1c14', apron: '#f1ead8', item: 'ladle' });                  // someone selling hot sausage to it
      // (and his grill beside him: an iron trough of coals on four legs with the sausages over it, the smoke of it going up
      // and off downwind, and a jar of something to wash them down with at its foot)
      E.at(157, () => { const c = E.ctx(), g = E.wx.gust || 0; R(259, 156, 14, 2, 'rgba(0,0,0,.2)'); R(260, 147, 1, 10, '#2a2420'); R(271, 147, 1, 10, '#2a2420'); R(259, 144, 14, 4, '#3a342e'); R(259, 144, 14, 1, '#5a524a'); R(260, 145, 12, 1, Math.sin(T * 9) > 0 ? '#f5a03a' : '#d9742a');
        for (let q = 0; q < 4; q++) { R(261 + q * 3, 143, 2, 1, '#7a3a24'); R(261 + q * 3, 142, 2, 1, '#a8553a'); } R(275, 151, 4, 6, '#b5653a'); R(275, 151, 4, 1, '#d98a5a'); R(276, 149, 2, 2, '#b5653a');
        R(259, 148, 14, 1, '#271d19'); R(258, 144, 1, 2, '#81746a'); R(273, 144, 1, 2, '#81746a');
        for (let q = 0; q < 4; q++) {
          R(261 + q * 3, 145, 1, 2, '#2c241e'); R(261 + q * 3, 142, 1, 1, '#edb468');
          R(262 + q * 3, 146, 1, 1, '#ffd069');
        }
        R(276, 152, 1, 3, '#e99956'); R(275, 149, 4, 1, '#f0b47a'); R(279, 150, 1, 3, '#994930');
        if (!(E.wx.rain > 0.5)) { for (let q = 0; q < 6; q++) { const p = (T * 0.35 + q / 6) % 1, x = 264 + Math.round(p * p * (6 + g * 50) + Math.sin(T * 1.3 + q * 2) * 2), y = 141 - Math.round(p * 30); c.globalAlpha = 0.55 * (1 - p); R(x, y, 3 + Math.round(p * 5), 2 + Math.round(p * 3), '#e8e4dc'); } c.globalAlpha = 1; }
        if (E.night > 0.4) E.glow(266, 146, 9); });
      [[114, 142], [104, 148], [111, 156]].forEach(([x, y], i) => E.P(x, y, 1, Object.assign(townsman(i + 13), { item: i === 1 ? null : 'bag' })));      // and men with their money at the bookmakers' table
      notice($t('places.PLACE_SCENES.arena.games_this_week'), true);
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
          [[0, { tunic: '#7a2a20', hair: '#8d9094', item: 'staff' }], [12, { tunic: '#8a6a4a', hair: '#2a1c14', skin: TOWN_SKINS[2] }], [24, { tunic: '#7a2a20', hair: '#8d9094', item: 'staff' }]].forEach(([q, o]) => { if (d - q >= 337) return; const [x, y] = at(q); E.passer(x, y, 1, Object.assign(o, { moving: true, walk: T * 8 })); }); } }
      const dg = daysToGames(); notice($t('places.PLACE_SCENES.arena.v_games_in_dg_week_v2', { v: shut ? 'SHUT: ' : '', dg, v2: dg === 1 ? '' : 'S' }));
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
        E.sign(40, 144, kind ? $t('places.PLACE_SCENES.arena.name_for_the_hunt', { name: BEASTS[kind].name.toUpperCase() }) : $t('places.PLACE_SCENES.arena.the_beasts_are_loosed')); } }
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
    if (!shut && E.night < 0.5) { const bx = t === 0 ? 54 : 48, tip = Math.sin(T * 1.3) > 0.3 ? 1 : 0; 
      const boy = (x, h, c, sk) => { R(x - 1, 124, 6, 1, 'rgba(0,0,0,.2)'); R(x, 124 - h, 4, 3, '#3a2a1c'); R(x - 1, 127 - h, 6, h - 6, c); R(x - 1, 127 - h, 1, h - 6, shade(c, 0.75)); R(x, 121, 1, 3, sk); R(x + 3, 121, 1, 3, sk); R(x - 2, 126 - h, 1, 3, sk); R(x + 5, 126 - h, 1, 3, sk); };
      E.at(124, () => { if (t === 0) R(bx + 5, 98, 2, 26, '#1c1410'); boy(bx, 13 + tip, '#8a9a5a', TOWN_SKINS[1]); boy(bx + 9, 11, '#b86a4a', TOWN_SKINS[3]); }); }      // (they are at the wall, and whoever stands in the street is before them)
    // a mule at the hitching rail by the street, its panniers on, and the trough it is watered at
    E.at(184, () => {
      R(496, 172, 2, 12, '#5e4426'); R(562, 172, 2, 12, '#5e4426'); R(494, 173, 72, 2, '#6b4f2c'); R(494, 173, 72, 1, '#94703f');
      R(538, 178, 22, 6, '#a39a84'); R(538, 178, 22, 1, '#c9c2ae'); R(540, 179, 18, 2, '#5a8aa8'); R(542 + (Math.floor(T * 1.5) % 3) * 5, 179, 3, 1, '#9ac0d6'); R(538, 184, 22, 1, 'rgba(0,0,0,.2)');
      for (let q = 0; q < 5; q++) R(500 + q * 7, 184 - (q % 2), 3, 1, '#d8c070'); R(497, 183, 3, 2, '#4a3c24');
      E.animal('mule', 516, 184, 1, { c: '#6b5a48', seed: 2, load: 'panniers', graze: Math.sin(T * 0.23) > -0.3, over: 5 }); });      // (it has its head down to the water most of the time)
    R(250, 124, 90, 3, '#b8a888'); R(250, 124, 90, 1, '#d0c4a4'); R(244, 127, 102, 3, '#a39a84'); R(244, 127, 102, 1, '#b8a888');                               // steps up to the gate
    // a brazier on its stand at either side of them: coals by day, and lit when the light goes or the games are on
    for (const x of [236, 354]) { E.at(134, () => { R(x - 6, 133, 13, 2, 'rgba(0,0,0,.22)'); R(x - 4, 116, 1, 18, '#3a342e'); R(x + 4, 116, 1, 18, '#3a342e'); R(x, 118, 1, 16, '#2a2420'); R(x - 5, 124, 11, 1, '#3a342e'); R(x - 6, 111, 13, 5, '#4a423a'); R(x - 6, 111, 13, 1, '#6a6058'); R(x - 5, 110, 11, 1, '#7a2414'); for (let i = 0; i < 4; i++) R(x - 4 + i * 3, 109, 2, 1, i % 2 ? '#2a1410' : '#c8421c'); if (E.games && E.night <= 0.4) E.flame(x, 109, 7, '#f08a3a'); }); E.lamp(x, 107, 134); }
    // the card, on a board by the wall. On a day of games, a line to a bout: the school's men in red against the
    // colour of the house they meet, as many a side as fight, a black mark where it is to the death, and a line through
    // a bout that is over. Any other week, the standing of the houses: each its colour, and a stroke for every bout it
    // has won here (pale) or lost (dark), the school's own at the head of them.
    E.at(128, () => { R(78, 94, 40, 30, '#4a3520'); R(80, 96, 36, 26, shut ? '#d8cfb8' : '#f1ead8'); R(76, 92, 44, 2, '#6b4f2c'); R(82, 124, 2, 4, '#4a3520'); R(112, 124, 2, 4, '#4a3520');
      R(76, 92, 44, 1, '#b88647'); R(79, 94, 38, 2, '#8c3322');
      for (const x of [78, 116]) { R(x, 93, 2, 2, '#e6ba5d'); R(x, 122, 2, 2, '#bf853d'); }
      for (let y = 101; y <= 116; y += 5) R(81, y, 34, 1, '#d8c7a2');
      if (!shut) { const live = E.games && (G.bouts || []).length, colOf = b => { const h = HOUSES.find(q => q.name === b.house || q.id === b.house); return h ? h.col : '#6b573c'; };
        if (live) G.bouts.slice(0, 5).forEach((b, i) => { const y = 98 + i * 5, n = Math.min(3, b.size || 1); for (let q = 0; q < n; q++) { R(95 - q * 4, y, 3, 3, '#a8261c'); R(100 + q * 4, y, 3, 3, colOf(b)); } R(98, y + 1, 1, 1, '#6b573c'); if (b.death) R(112, y, 2, 3, '#1c1310'); if (b.done) R(82, y + 1, 32, 1, '#3a2a1c'); });
        else { const rowsOf = [{ col: '#a8261c', w: (G.tally || {}).wins || 0, l: (G.tally || {}).losses || 0 }].concat((G.houses || []).slice(0, 4).map(h => ({ col: houseDef(h.id).col, w: h.won || 0, l: h.lost || 0 })));
          rowsOf.forEach((h, i) => { const y = 98 + i * 5; R(82, y, 4, 3, h.col); R(82, y, 4, 1, shade(h.col, 1.3)); const w = Math.min(8, h.w), l = Math.min(13 - w, h.l); for (let q = 0; q < w; q++) R(88 + q * 2, y, 1, 3, '#3a2a1c'); for (let q = 0; q < l; q++) R(88 + (w + q) * 2, y + 1, 1, 2, '#b8a888'); }); } } });      // (it stands on its two legs by the wall: whoever reads it stands before it)
    // where the tokens are sold: a booth raised on two steps of stone, with a counter, a striped awning on posts over it and a
    // token painted on its front; the seller stands up in it behind the counter, and it is boarded up while the arena is shut
    R(444, 121, 50, 3, '#a39a84'); R(444, 121, 50, 1, '#b8ab94'); R(447, 118, 44, 3, '#b8ab94'); R(447, 118, 44, 1, '#d0c4a4');
    R(450, 76, 2, 42, '#5e4426'); R(486, 76, 2, 42, '#5e4426'); R(452, 82, 34, 26, shut ? '#5e4426' : '#2a1c14'); if (shut) { for (let i = 0; i < 6; i++) R(452 + i * 6, 82, 1, 26, '#4a3520'); R(452, 94, 34, 1, '#3a3a40'); } else { R(454, 86, 5, 1, '#e8e2d2'); R(454, 89, 7, 1, '#e8e2d2'); R(454, 92, 4, 1, '#e8e2d2'); R(479, 86, 4, 1, '#e8b545'); R(478, 89, 5, 1, '#e8b545'); R(480, 92, 3, 1, '#e8b545'); }
    arenaStallRoof(R, 448, 74, 7, shut ? '#887358' : '#b93a2e');
    E.eave(448, 42, 81); E.eave(76, 44, 93); if (!shut) E.eave(120, 48, 91); if (t > 0) { E.eave(244, 18, 78); E.eave(328, 18, 78); }      // where the rain comes off: the two awnings, the head of the card, and the cornice of a stone gate at either side of the way in
    if (!shut) E.P(469, 118, -1, { tunic: '#a8763a', hair: '#2a1c14', apron: '#eee0be', hand: [7, Math.sin(T * 2) > 0 ? -17 : -21] });
    E.at(119, () => { R(450, 107, 38, 11, '#7a5a34'); R(449, 106, 40, 2, '#94703f'); for (let i = 1; i < 6; i++) R(450 + i * 6, 108, 1, 10, '#5e4426'); R(465, 109, 8, 7, '#d8b890'); R(466, 108, 6, 9, '#d8b890'); R(467, 111, 4, 3, '#8a5a3a'); if (!shut) for (let i = 0; i < 4; i++) R(455 + i * 3, 104 + (i % 2), 2, 2, '#c98a5a'); });
    R(446, 84, 2, 1, '#3a342e'); R(446, 85, 1, 2, '#3a342e'); if (!shut) { E.lamp(446, 88, 121); if (E.night > 0.5) E.glow(469, 100, 16); }
    // the name of the place, on its gate: painted on a board between the towers of the pits, cut in the attic of a
    // greater one. (The Emperor's games are too long a name for either, and have a sign of their own in gold.)
    if (imperial) E.sign(295, Math.max(11, top - 20), $t('places.PLACE_SCENES.arena.the_great_arena_the_emperors'), true);
    else { const name = TIERS[Math.min(3, t)].name.toUpperCase(), w = provTextW(name), x0 = 295 - Math.round(w / 2);
      if (t === 0) { R(x0 - 5, 63, w + 10, 12, '#2a1c14'); R(x0 - 4, 64, w + 8, 10, '#4a3520'); R(x0 - 4, 64, w + 8, 1, '#6b4f2c'); R(x0 - 3, 62, 1, 2, '#8d9094'); R(x0 + w + 2, 62, 1, 2, '#8d9094'); provText(E.ctx(), name, x0, 66, '#f2e6cc'); }
      else { R(x0 - 5, 65, w + 10, 10, shade(W.c, 0.86)); R(x0 - 5, 65, w + 10, 1, W.d); R(x0 - 5, 74, w + 10, 1, W.l); provText(E.ctx(), name, x0, 67, t >= 3 ? '#8a6a1e' : shade(W.d, 0.5)); } }
    if (G.fame >= FINAL_FAME && !G.won) {
      for (const x of [265, 325]) E.wreath(x, 70, '#f4c364');
      E.sign(295, Math.max(23, top - 32), $t('places.PLACE_SCENES.arena.the_emperor_summons_you'), true); }
    // the champion, in stone on his plinth; gilded if he is yours
    { const holder = typeof titleHolder === 'function' ? titleHolder() : null, yours = holder && G.title.house === null;
      E.stands(151, { deep: 25 });      R(166, 150, 64, 2, 'rgba(0,0,0,.2)'); R(168, 138, 60, 12, '#b8ab94'); R(166, 136, 64, 3, '#d8cdb6'); R(166, 149, 64, 2, '#a39a84'); R(188, 126, 20, 10, '#b8ab94'); R(186, 124, 24, 3, '#d8cdb6'); E.stands();      // (it stands against the wall: there is no going behind it)
      if (holder) { const c = yours ? '#e8b545' : '#d8d2c0', w = yours ? '#fff0b0' : '#5d7f3f';      // (the wreath on his head is of him, as whatever is on anybody is)
        E.at(151, () => E.P(198, 124, 1, { stone: c, hair: yours ? '#b6832c' : '#c9c2ae', item: 'sword', on: P => { P(-3, -38, 6, 1, w); P(-4, -37, 1, 5, w); P(3, -37, 1, 5, w); P(-3, -32, 6, 1, w); P(-1, -31, 2, 2, '#a02d22'); } })); }
      else { R(194, 122, 8, 2, '#a39a84'); R(193, 123, 2, 1, '#8f866f'); }      // (nobody on it yet: only the sockets his feet will stand in)
      E.sign(198, 148, holder ? holder.name.toUpperCase() : t >= 1 ? $t('places.PLACE_SCENES.arena.the_title_is_empty') : $t('places.PLACE_SCENES.arena.no_champion'), !!yours); }
    // the bookmakers' stall, against the wall: the board with the odds chalked on it, under an awning on two posts, and the
    // counter before it with the stakes in piles and the strongbox at the end; the man who keeps the book stands behind it
    R(122, 86, 2, 38, '#5e4426'); R(166, 86, 2, 38, '#5e4426'); R(126, 94, 22, 26, '#2a2a2a'); R(125, 93, 24, 1, '#6b4f2c');
    if (!shut) for (let i = 0; i < 5; i++) { R(128, 97 + i * 4, 6 + (i % 2) * 3, 1, '#e8e2d2'); R(139, 97 + i * 4, 2, 1, '#e8e2d2'); R(142, 97 + i * 4, 1, 1, '#8d9094'); R(144, 97 + i * 4, 3 - (i % 2), 1, i === 0 ? '#e8b545' : '#e8e2d2'); } else { R(129, 100, 12, 1, 'rgba(232,226,210,.25)'); R(131, 108, 10, 1, 'rgba(232,226,210,.18)'); }
    if (shut) { R(120, 85, 48, 3, '#c9c2ae'); R(120, 87, 48, 1, '#a39a84'); }      // (the awning rolled up while there is no book)
    else { arenaStallRoof(R, 120, 85, 8, '#3f7a4a'); E.P(156, 128, -1, { tunic: '#4a6a8a', hair: '#2a1c14', item: 'scroll' }); }
    E.at(133, () => { R(120, 131, 48, 2, 'rgba(0,0,0,.2)'); R(122, 122, 44, 10, '#7a5a34'); R(121, 121, 46, 2, '#94703f'); for (let i = 1; i < 6; i++) R(122 + i * 7, 123, 1, 9, '#5e4426');
      if (!shut) { R(126, 119, 2, 2, '#e8b545'); R(129, 118, 2, 3, '#e8b545'); R(132, 120, 2, 1, '#e8b545'); R(129, 118, 2, 1, '#fff0b0'); R(137, 115, 9, 6, '#4a3520'); R(137, 115, 9, 1, '#8d9094'); R(137, 120, 9, 1, '#8d9094'); R(139, 115, 1, 6, '#3a3a40'); R(143, 115, 1, 6, '#3a3a40'); R(141, 117, 1, 2, '#e8b545'); } }, { deep: 8 });      // (the booth is shut behind its counter, to the wall)
    R(124, 92, 1, 3, '#3a342e'); if (!shut) { E.lamp(124, 97, 124); if (E.night > 0.5) E.glow(144, 108, 16); }
    E.sign(144, 82, shut ? $t('places.PLACE_SCENES.arena.no_book_till_it_opens') : (G.streak || 0) >= 2 ? $t('places.PLACE_SCENES.arena.wagers_streak_won_running', { streak: G.streak }) : 'WAGERS', !shut && (G.streak || 0) >= 2);
    // the festival crowns the house has won, hung on a rail by the wall
    { const n = typeof trophies === 'function' ? trophies() : 0;
      E.at(158, () => { R(500, 132, 2, 26, '#5e4426'); R(572, 132, 2, 26, '#5e4426'); R(498, 130, 78, 3, '#6b4f2c');      // (behind the mule at the rail, which is painted before it)
        for (let i = 0; i < Math.min(8, n); i++) E.wreath(508 + i * 9, 146 + (i % 2) * 2, i % 2 ? '#5d7f3f' : '#6f8f48'); });
      E.sign(537, 135, n ? $t('places.PLACE_SCENES.arena.festival_crowns_n', { n }) : $t('places.PLACE_SCENES.arena.no_crowns_yet'), n > 0); }
    // what the heralds are crying
    if (festival) { const F = FESTIVALS[festival];
      E.sign(295, 46, `${F.name.toUpperCase()} ${left === 0 ? $t('places.PLACE_SCENES.arena.this_week') : left === 1 ? $t('places.PLACE_SCENES.arena.next_week') : $t('places.PLACE_SCENES.arena.in_left_weeks', { left })}`, true);
      if (left > 0) E.P(372, 158, 1, { tunic: '#a8261c', hair: '#2a1c14', item: 'scroll' }); }
    // The small life of the place. Pigeons along the head of the gate and on the champion's plinth, by day and in the
    // dry, nodding and turning about; the bookmakers' dog asleep at the foot of their counter, who lifts his head when
    // the place roars; and on a week of games a man with a long horn on the step by the gate, who puts it up and sounds it
    // every so often.
    if (E.night < 0.5 && !(E.wx.rain > 0.3) && !(E.snow > 0.3)) { const bird = (x, y, i) => { const d = Math.sin(T * 0.3 + i * 2.4) > 0 ? 1 : -1, nod = Math.sin(T * 4 + i * 1.9) > 0.6 ? 1 : 0, c = i % 2 ? '#8a8a92' : '#a8a8b0', F = (px, py, w, h, col) => R(d > 0 ? x + px : x - px - w, y + py, w, h, col);
        F(-2, -3, 5, 3, c); F(-4, -3, 2, 1, shade(c, 0.75)); F(2, -5 + nod, 2, 2, c); F(4, -4 + nod, 1, 1, '#e3b04a'); F(-1, -2, 3, 1, shade(c, 0.8)); F(0, 0, 1, 1, '#c9684a'); };
      E.at(124, () => { for (const [x, i] of [[268, 0], [276, 1], [318, 2]]) bird(x, t === 0 ? 62 : 61, i); }); E.at(150, () => { bird(172, 135, 3); bird(222, 135, 4); }); }
    if (!shut) E.animal('dog', 148, 139, 1, { c: '#6b5a48', seed: 6, lie: true, up: E.games && ((T + 3) % 11) < 2.4, wag: E.games && ((T + 3) % 11) < 2.4 });
    if (E.games && E.night < 0.6) { const hx = 344, hy = 129, play = ((T + 7) % 13) < 4; E.P(hx, hy, -1, arenaHorn(play)); }
    for (const x of [22, 574]) E.cypress(x, 126, 40);
  } },

  // ---- the forum: the board where work is posted ----
  contracts: { cat: [104, 150, 1], draw(E) {      // (the mule at the rail stands where its cat would sit)
    const { R, T } = E;
    R(30, 46, 530, 8, '#d8d2c0'); R(30, 46, 530, 2, '#f8f4ea'); R(24, 38, 542, 8, '#c9c2ae'); E.tiles(20, 30, 550, 8);
    R(30, 54, 530, 66, '#5a4a3e'); for (let x = 40; x < 560; x += 44) R(x + 9, 60, 26, 60, '#463a30');
    R(30, 54, 530, 5, 'rgba(0,0,0,.22)'); R(30, 116, 530, 4, '#3a3028');      // the shade under the eaves, and the floor of the walk behind the columns
    for (const x of [49, 93, 137, 401, 445, 489, 533]) {
      R(x, 59, 26, 3, '#2f231e'); R(x, 62, 2, 54, '#36271e'); R(x + 24, 62, 2, 54, '#796047');
      R(x + 2, 62, 4, 3, '#34261d'); R(x + 20, 62, 4, 3, '#39291f');
      R(x - 2, 118, 30, 1, '#705543');
    }
    // what is in the bays of the colonnade, back in its shade: the magistrate's door under his colours, a niche behind the
    // statue, the money-changer at his bench, a stair up, a rack of rolls, the doors of the Guild and of the temple under
    // theirs, and a scribe at his desk in the last
    { const door = (x, trim) => { R(x, 86, 18, 34, '#2a2018'); R(x + 1, 88, 8, 32, '#5e4426'); R(x + 9, 88, 8, 32, '#52391f'); R(x + 1, 88, 16, 1, '#7a5a34'); R(x + 8, 102, 1, 2, '#c9a21e'); R(x + 10, 102, 1, 2, '#c9a21e'); R(x - 1, 84, 20, 2, trim); for (let q = 0; q < 2; q++) { R(x + 2, 92 + q * 13, 5, 9, 'rgba(0,0,0,.18)'); R(x + 11, 92 + q * 13, 5, 9, 'rgba(0,0,0,.18)'); } };
      door(53, '#7a2a8a'); door(449, '#c9a21e'); door(493, '#d8d2c0');
      R(96, 64, 20, 56, '#6a5a4c'); R(98, 62, 16, 2, '#6a5a4c'); R(101, 60, 10, 2, '#6a5a4c'); R(96, 64, 1, 56, '#52443a');
      R(97, 65, 18, 31, '#443530'); R(99, 63, 14, 3, '#443530'); R(102, 61, 8, 2, '#443530');
      R(97, 65, 1, 30, '#9e7950'); R(114, 65, 1, 30, '#8e6740');
      R(140, 64, 20, 14, '#2a2018'); for (let q = 0; q < 4; q++) R(140, 66 + q * 3, 20, 1, '#5e4426'); R(139, 78, 22, 1, '#7a5a34');      // (a shuttered window over the bench)
      forumScales(E);
      R(372, 84, 11, 36, '#2a2018'); for (let q = 0; q < 5; q++) { R(372, 116 - q * 5, 11 - q * 2, 5, '#6a5a4c'); R(372, 116 - q * 5, 11 - q * 2, 1, '#8a7a68'); }
      for (const x0 of [402, 534]) { R(x0, 62, 24, 26, '#4a3520'); for (let q = 0; q < 3; q++) for (let p = 0; p < 4; p++) { R(x0 + 1 + p * 6, 63 + q * 8, 5, 7, '#2a2018'); if ((p + q * 3 + x0) % 4) { R(x0 + 2 + p * 6, 66 + q * 8, 3, 3, '#e8dcc0'); R(x0 + 3 + p * 6, 67 + q * 8, 1, 1, '#a02d22'); } } }
      R(404, 112, 20, 2, '#7a5a34'); R(406, 114, 2, 6, '#5e4426'); R(420, 114, 2, 6, '#5e4426');      // (a bench under the rack)
      forumScribe(E);
      E.P(121, 123, 1, Object.assign(townsman(21), { item: 'bag', hand: [7, Math.sin(T * 2) > 0 ? -19 : -22] })); }
    for (let x = 40; x <= 550; x += 44) if (x !== 172 && x !== 348) E.column(x, 57, 60);
    for (const x of [40, 84, 128, 392, 436, 480, 524]) {
      R(x - 1, 57, 9, 2, '#b49463'); R(x - 1, 59, 9, 1, '#fbf0d4'); R(x, 60, 7, 2, 'rgba(53,35,19,.16)');
      for (const u of [x - 2, x + 6]) { R(u, 54, 3, 3, '#ab9779'); R(u + 1, 54, 2, 2, '#f0dfba'); }
      R(x, 114, 7, 1, '#b5aa96'); R(x - 1, 115, 9, 2, '#efeadc');
    }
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
    provText(E.ctx(), $t('places.PLACE_SCENES.contracts.the_forum'), 271 - Math.round(provTextW($t('places.PLACE_SCENES.contracts.the_forum')) / 2), 35, '#8f866f');
    forumPorch(R);
    if (sunlit && sceneLow > 0.15) { const g = 'rgba(255,196,110,' + (0.2 * sceneLow).toFixed(3) + ')'; R(164, 30, 214, 19, g); for (let q = 0; q < 10; q++) R(166 + q * 10, 28 - q * 2, 210 - q * 20, 2, g); }
    if (sunlit && Math.sin(T * 1.7) > 0.6) R(267, 17, 2, 1, '#fff6c8');      // (and the sun on the gilt of the boss)
    // the board of work: planks in a frame on two stout posts, under a little roof of tiles, with how much is posted painted
    // along its head (in gold when one of the offers asks for you by name)
    const offers = (G.contracts || []).slice(0, 8), SEAL = { magistrate: '#7a2a8a', guild: '#c9a21e', temple: '#f1ead8' };
    R(190, 124, 162, 2, 'rgba(0,0,0,.2)'); R(190, 60, 5, 65, '#4a3520'); R(347, 60, 5, 65, '#4a3520'); R(190, 60, 1, 65, '#6b4f2c'); R(347, 60, 1, 65, '#6b4f2c');
    R(195, 72, 152, 50, '#8a6a3a'); for (let x = 195; x < 347; x += 13) { R(x, 72, 1, 50, '#7a5a34'); if ((x * 7) % 5 < 2) R(x + 4, 78 + (x % 31), 5, 1, 'rgba(60,38,14,.25)'); } R(195, 72, 152, 2, 'rgba(0,0,0,.22)'); R(195, 120, 152, 3, '#6b4f2c'); R(195, 120, 152, 1, '#a8834a');
    // Two rails of darker wood, bronze straps at the corners and iron nails in the planks.
    for (const x of [190, 347]) {
      for (const y of [64, 111]) { R(x, y, 5, 7, '#47321c'); R(x, y, 5, 5, '#a8672e'); R(x, y, 5, 1, '#f1c375'); R(x + 2, y + 2, 1, 1, '#ffdb83'); }
      R(x, 121, 5, 3, '#43362c');
    }
    for (const y of [74, 95]) {
      R(195, y, 152, 2, '#5f3b23'); R(195, y, 152, 1, '#bc9057');
      for (let x = 199; x < 347; x += 34) R(x, y, 1, 2, '#382615');
    }
    for (let i = 0; i < 11; i++) { const x = 200 + i * 13; R(x, 78 + i % 4, 1, 5 + i % 6, '#97734a'); R(x + 4, 102 + i % 7, 1, 7, '#79512b'); }
    R(194, 62, 154, 10, '#3a2a1c'); R(195, 63, 152, 8, '#4a3520'); R(195, 63, 152, 1, '#6b4f2c'); E.tiles(184, 55, 174, 6); R(186, 61, 170, 1, 'rgba(0,0,0,.3)');
    { const head = offers.length ? $t('places.PLACE_SCENES.contracts.length_offer_v_of_work', { length: offers.length, v: offers.length === 1 ? '' : 'S' }) : $t('places.PLACE_SCENES.contracts.no_work_posted'); provText(E.ctx(), head, 271 - Math.round(provTextW(head) / 2), 64, offers.some(c => c.asked) ? '#f0c04a' : '#f2e6cc'); }
    // what was posted before and taken down: a nail in each empty place, with a scrap of the old sheet still under some of them
    for (let i = offers.length; i < 8; i++) { const x = 208 + (i % 4) * 34, y = 79 + Math.floor(i / 4) * 21, k = (i * 5 + 3) % 4; R(x + 12, y - 2, 2, 2, '#5a5a60');
      if (k === 0) { R(x + 6, y, 14, 6, '#b8a888'); R(x + 6, y + 6, 9, 2, '#b8a888'); R(x + 6, y + 8, 4, 1, '#b8a888'); R(x + 8, y + 3, 8, 1, '#8f866f'); }
      else if (k === 1) { R(x + 9, y, 8, 4, '#a39a84'); R(x + 11, y + 4, 4, 1, '#a39a84'); }
      else if (k === 2) { R(x + 2, y + 3, 20, 11, 'rgba(255,244,214,.07)'); } }      // (or only the paler wood where a sheet hung a long time)
    // The tablets hang in two rows. The master and the hand that picks one both go by its centre.
    offers.forEach((c, i) => {
      const x = 208 + (i % 4) * 34, y = 79 + Math.floor(i / 4) * 21;
      yardHits.push({ x0: x - 2, y0: y - 3, x1: x + 28, y1: y + 18, offer: c.id });
      forumTablet(R, x, y, c, SEAL[c.patron] || '#a02d22', typeof ui !== 'undefined' && ui.csel === c.id);
    });
    const asked = offers.find(c => c.asked);
    if (asked) { E.P(362, 150, -1, { tunic: SEAL[asked.patron] || '#7a2a8a', stripe: asked.patron === 'temple' ? '#a02d22' : '#ffe1a0', far: [7, -27], hair: '#2a1c14', item: 'scroll' }); E.P(375, 153, -1, { tunic: '#7a2a20', cloak: '#482221', hair: '#8d9094', item: 'staff' }); }      // a patron's man, waiting on you, and the guard he came with
    // the statue before its niche: somebody of the town in stone, a gilt wreath held up in his hand, on a plinth with a
    // bronze plate that says who he was; a garland laid at the foot of it, a lamp that is lit there after dark, and by
    // day a pigeon on his head
    E.at(124, () => { R(90, 120, 32, 4, '#b5ad98'); R(90, 120, 32, 1, '#d8d2c0'); R(95, 98, 22, 22, '#c9c2ae'); R(95, 98, 2, 22, '#e0dacb'); R(114, 98, 3, 22, '#a39a84'); R(92, 95, 28, 3, '#d8d2c0'); R(92, 95, 28, 1, '#f0ebde'); R(93, 98, 26, 1, 'rgba(0,0,0,.16)');
      R(99, 103, 14, 9, '#8a6a2a'); R(100, 104, 12, 7, '#b6832c'); R(102, 105, 8, 1, '#6b4f2c'); R(102, 107, 6, 1, '#6b4f2c'); R(102, 109, 8, 1, '#6b4f2c');
      R(96, 100, 20, 1, '#f2e6d1'); R(96, 113, 20, 1, '#a8977c'); R(96, 114, 20, 1, '#e2d6bc');
      for (const x of [99, 111]) { R(x, 102, 2, 1, '#f9d778'); R(x, 111, 2, 1, '#efb64d'); }
      R(96, 117, 7, 2, '#5d7f3f'); R(97, 116, 1, 1, '#e8a0a0'); R(100, 116, 1, 1, '#f2e6a0'); R(102, 117, 1, 1, '#e8a0a0'); R(111, 116, 3, 3, '#b98a34'); R(112, 115, 1, 1, '#3a2a1c'); });
    E.P(106, 95, 1, { stone: '#ddd7c4', hair: '#c9c2ae', hand: [7, -22], on: (P, A) => {
      P(-5, -25, 3, 19, '#b6aa96'); P(-5, -11, 9, 7, '#d8d2c0');
      for (let q = 0; q < 6; q++) { P(-4 + q, -26 + q, 3, 2, '#f4f0df'); A(-4 + q, -25 + q, 2, 1, '#b4a38b'); }
      A(-4, -11, 1, 7, '#a99b84'); A(-1, -10, 1, 5, '#b6aa96'); A(2, -10, 1, 5, '#f4f0df');
      P(-5, -27, 3, 3, '#ad782e'); A(-4, -27, 2, 2, '#ffe184');
    } });
    E.at(96, () => {
      E.wreath(113, 70, '#e8b545');
      for (const u of [109, 116]) { R(u, 67, 1, 2, '#ffea9b'); R(u, 71, 1, 1, '#a66d28'); }
      if (E.night < 0.5) {
        const nod = Math.sin(T * 3.6) > 0.65 ? 1 : 0;
        R(102, 54, 6, 3, '#9397a1'); R(100, 55, 5, 1, '#656775'); R(104, 54, 2, 1, '#caccc9');
        R(107, 52 + nod, 2, 3, '#677575'); R(109, 53 + nod, 2, 1, '#e8ae4d'); R(105, 57, 2, 1, '#b06040');
      }
    });
    if (E.night > 0.4) { E.at(125, () => E.flame(112, 115, 2)); E.glow(112, 113, 11); }
    // the clerk's station: a desk under an awning on two posts, with his counting frame, his ink and a pile of tablets on it,
    // a rack of rolls behind him and the strongbox the pay comes out of at the end of it
    R(424, 150, 80, 2, 'rgba(0,0,0,.16)'); E.stands(152); R(426, 106, 2, 46, '#5e4426'); E.stands(152); R(498, 106, 2, 46, '#5e4426'); E.stands();
    R(424, 106, 78, 7, 'rgba(31,22,15,.24)');
    for (let i = 0; i < 13; i++) {
      const x = 424 + i * 6, c = i % 2 ? '#f5e3be' : '#3b6180', d = i % 2 ? '#b7925b' : '#234458';
      R(x, 104, 6, 6, c); R(x, 104, 6, 1, shade(c, 1.22)); R(x + 5, 106, 1, 4, d);
      R(x, 109, 6, 1, '#c7974b'); R(x + 1, 110, 4, 2, c); R(x + 2, 112, 2, 1, d);
    }
    E.at(147, () => { R(472, 116, 18, 31, '#4a3520'); for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) { R(473 + p * 6, 117 + q * 9, 4, 8, '#2a2018'); if ((p + q * 2) % 3) { R(474 + p * 6, 120 + q * 9, 3, 3, '#e8dcc0'); R(475 + p * 6, 121 + q * 9, 1, 1, '#a02d22'); } } });
    const bead = Math.floor(T / 3) % 6;
    E.P(456, 150, -1, { tunic: '#e8dcc0', stripe: '#425378', hair: '#8a8a8a', hood: false, face: 'down', hand: [12 - bead, -22] });
    E.at(151, () => { R(434, 133, 50, 3, '#94703f'); R(434, 133, 50, 1, '#a8834a'); R(436, 136, 46, 14, '#6b4f2c'); for (let q = 1; q < 6; q++) R(436 + q * 8, 137, 1, 13, '#5e4426'); R(436, 136, 46, 1, 'rgba(0,0,0,.25)');
      for (let x = 440; x < 482; x += 8) { R(x, 139, 4, 8, '#59381e'); R(x, 139, 4, 1, '#a2733b'); }
      R(436, 148, 46, 2, '#4e321c'); R(436, 148, 46, 1, '#ab8047');
      R(437, 126, 11, 7, '#4a3520'); R(438, 127, 9, 5, '#d8c9a8'); for (let q = 0; q < 3; q++) { R(438, 128 + q * 2 - (q ? 1 : 0), 9, 1, '#5e4426'); R(439 + ((q * 3 + bead) % 6), 127 + q * 2 - (q ? 1 : 0), 2, 1, q % 2 ? '#a02d22' : '#2f6db8'); }      // (the counting frame: its beads are moved now and then)
      R(470, 130, 8, 3, '#f1ead8'); R(471, 128, 8, 2, '#e8dcc0'); R(470, 130, 8, 1, '#ffffff'); R(480, 130, 2, 3, '#2a2a2a'); R(481, 126, 1, 4, '#e8e2d2');
      R(487, 141, 11, 9, '#4a3520'); R(487, 141, 11, 1, '#8d9094'); R(487, 149, 11, 1, '#8d9094'); R(489, 141, 1, 9, '#3a3a40'); R(495, 141, 1, 9, '#3a3a40'); R(492, 144, 1, 2, '#e8b545'); });
    // who is here for work, by day: men come to sign on, in a line before the clerk (the more of them the more is posted);
    // one or two reading the board; a carrier loading the mule at the rail; two hired swords idling on the step of the
    // porch; and the crier up on his block, calling what is posted
    if (E.night < 0.5) {
      for (let i = 0; i < Math.min(3, 1 + offers.length); i++) E.P(420 - i * 11, 152 + (i % 2) * 3, 1, Object.assign(townsman(i + 24), { hand: i === 0 ? [7, Math.sin(T * 2.1) > 0 ? -18 : -24] : null, item: i === 1 ? 'sack' : i === 2 ? 'staff' : null }));
      // With two rows to read, they stand a step further back so the seals remain visible.
      if (offers.length) {
        const back = offers.length > 4;
        E.P(238, back ? 158 : 148, 1, Object.assign(townsman(27), { face: 'up', hood: false, hand: [5, Math.sin(T * 1.7) > 0.4 ? -34 : -18] }));
        if (offers.length > 2) E.P(304, back ? 158 : 146, -1, Object.assign(townsman(28), { face: 'up', hood: false }));
      }
      E.P(72, 168, -1, { tunic: '#8a6a4a', hair: '#2a1c14', item: 'sack' }); E.stands(172); R(78, 166, 9, 6, '#b89a66'); R(78, 166, 9, 1, '#d0b47e'); R(84, 163, 8, 5, '#a88a58'); R(84, 163, 8, 1, '#c4a670'); R(77, 172, 16, 1, 'rgba(0,0,0,.18)'); E.stands();
      E.P(379, 126, 1, { tunic: '#6b4a3a', hair: '#2a1c14', skin: TOWN_SKINS[2], item: 'sword' }); E.P(390, 128, -1, { tunic: '#5a6a4a', hair: '#8a5a2a', skin: TOWN_SKINS[0], item: 'staff' });
      E.at(171, () => { R(203, 164, 16, 7, '#c9c2ae'); R(202, 163, 18, 2, '#d8d2c0'); R(203, 170, 16, 1, '#a39a84'); R(202, 171, 18, 1, 'rgba(0,0,0,.18)'); }); E.P(211, 164, 1, { tunic: '#a8261c', hair: '#2a1c14', item: 'scroll' }); }
    // Their patron's seal and how far they have gone, on the packs left by the road.
    (G.jobs || []).slice(0, 4).forEach((J, i) => forumPack(E, 520 + i * 14, J, SEAL[J.patron] || '#a02d22'));
    for (let i = 0; i < 3; i++) E.walker(i, 164 + (i % 2) * 10, i % 2 ? -12 : 15, townsman(i + 1));
    if (offers.length) E.visit(433, 172, townsman(4), townRoll);
    E.shade(30, 120, 530);
    // A set of scales, an ear of wheat and the flame on the altar move with the cloth of the three patrons.
    for (const [k, centre] of [['magistrate', 62], ['guild', 458], ['temple', 502]]) {
      const x = centre - 7, bright = G.patrons[k] >= 35, col = bright ? SEAL[k] : mixHex(SEAL[k], '#8a8478', 0.55);
      const w = Math.sin(T * 3 + x) > 0 ? 1 : 0, sw = sceneSwing(T, x, E.wx.gust, 0.21);
      const lay = (u, v, width, height, c) => sceneCloth(E.ctx(), x + u, 63 + v, width, height, c, sw, 63);
      const trim = k === 'magistrate' ? '#ffdd86' : k === 'guild' ? '#673717' : '#9d3325';
      R(x - 3, 62, 20, 1, '#aa7836'); R(x - 3, 61, 2, 3, '#f2c566'); R(x + 15, 61, 2, 3, '#f2c566');
      lay(0, 0, 14, 22 + w, col); lay(0, 0, 2, 22 + w, shade(col, 0.7)); lay(11, 0, 2, 22 + w, shade(col, 1.14));
      lay(0, 1, 14, 1, trim); lay(0, 19 + w, 14, 1, trim); lay(0, 22 + w, 5, 2, col); lay(9, 22 + w, 5, 2, col);
      if (k === 'magistrate') {
        lay(6, 5, 2, 10, trim); lay(2, 7, 10, 1, trim); lay(4, 15, 6, 1, trim);
        for (const u of [3, 10]) { lay(u, 8, 1, 3, trim); lay(u - 1, 11, 3, 2, trim); }
      } else if (k === 'guild') {
        lay(6, 5, 2, 12, trim);
        for (let i = 0; i < 3; i++) { lay(4, 6 + 3 * i, 2, 2, trim); lay(8, 7 + 3 * i, 2, 2, trim); }
      } else {
        lay(6, 5, 1, 6, trim); lay(5, 7, 3, 4, trim); lay(8, 8, 1, 3, trim); lay(3, 12, 8, 1, trim); lay(5, 13, 4, 3, trim);
      }
    }
    for (let i = 0; i < 5; i++) { const px = 120 + i * 78, on = Math.min(px, 542 - px) - 166, py = on < 0 ? 28 : 26 - Math.min(9, Math.floor(on / 10)) * 2; R(px, py, 3, 2, i % 2 ? '#8f97a0' : '#c9d1d9'); R(px + 2, py - 1, 1, 1, '#6f7780'); }      // pigeons along the roof, and up the slope of the gable
    // the fountain
    E.stands(172, { deep: 14 });      // (the basin goes back along the ground as far as its rim)
    R(128, 172, 60, 1, 'rgba(0,0,0,.18)'); R(130, 169, 56, 3, '#a39a84'); R(130, 169, 56, 1, '#c9c2ae');      // (the step round it)
    R(136, 160, 44, 10, '#b8ab94'); R(136, 160, 2, 10, '#cfc4ad'); R(176, 160, 4, 10, '#9c907a'); R(136, 167, 44, 1, 'rgba(0,0,0,.14)'); R(134, 158, 48, 3, '#d8cdb6'); R(134, 158, 48, 1, '#f0ebde'); R(139, 161, 38, 5, '#4f8fb8'); R(139, 161, 38, 1, '#3f7aa0');
    R(138, 168, 5, 1, '#6f8a4a'); R(171, 167, 3, 2, '#6f8a4a');      // (moss on the basin)
    // In winter it is frozen, as it is on the map of the town: ice in the basin, and ice hanging where the water ran.
    // Otherwise it plays: in a wind its jet is bent over and its spray carried to the lee side, and rain rings the basin.
    if (E.season === 3) { R(139, 161, 38, 5, '#c6d9e6'); R(139, 161, 38, 1, '#eef5f9'); R(146, 163, 12, 1, '#a9c3d6'); R(164, 164, 8, 1, '#a9c3d6'); R(160, 162, 9, 1, '#f6fafc'); }
    else { E.water(139, 161, 38, 5, { k: 0.5 }); for (let i = 0; i < 3; i++) R(142 + ((i * 13 + Math.floor(T * 6)) % 30), 163, 4, 1, '#d6ecf8');
      if (E.wx.rain > 0.1) { for (let i = 0; i < 3; i++) { const rp = (T * 1.6 + i * 0.37) % 1; E.ctx().globalAlpha = 0.7 * (1 - rp); R(Math.round(145 + i * 12 - rp * 3), 162 + (i % 2) * 2, Math.round(2 + rp * 6), 1, '#ecf4fc'); } E.ctx().globalAlpha = 1; } }
    if (E.season !== 3) { if (Math.sin(T * 2.1) > 0.3) R(147, 164, 1, 1, '#e8b545'); if (Math.sin(T * 1.3 + 2) > 0.5) R(169, 163, 1, 1, '#e8b545'); }      // a coin or two that somebody has thrown in
    // the bowl on its stem, which stands in the water at the back of it, so that it is seen in the pool turned over;
    // and while the fountain plays, its jet and the water falling from the lip of the bowl, which are seen there too
    E.stands(161); R(156, 146, 4, 14, '#c9c2ae'); R(156, 146, 1, 14, '#e0dacb'); R(150, 144, 16, 2, '#d8d2c0'); R(150, 144, 16, 1, '#f0ebde'); R(152, 146, 12, 2, '#b8ab94');
    if (E.season !== 3) { const fg = E.wx.gust || 0, fb = fg > 0.02 ? fg * (0.6 + 0.4 * Math.sin(T * 5.3)) : 0;
      for (let i = 0; i < 6; i++) { const q = (T * 1.4 + i / 6) % 1; R(157 + Math.round((i % 2 ? 1 : -1) * q * 9 + q * fb * 9), 144 - Math.round(Math.sin(q * Math.PI) * 7 * (1 - 0.3 * fb)), 1, 2, '#d6ecf8'); }
      for (const fx of [150, 165]) for (let q = 0; q < 3; q++) R(fx, 146 + ((Math.floor(T * 9) + q * 5 + fx) % 14), 1, 2, '#d6ecf8'); }
    else { R(153, 147, 1, 4, '#e4eef4'); R(162, 147, 1, 3, '#e4eef4'); R(157, 147, 1, 2, '#e4eef4'); }      // (the ice hanging from the lip of the bowl)
    E.stands();
    if (E.night < 0.5 && E.wx.rain < 0.3) { E.P(127, 171, 1, Object.assign(townsman(31), { item: 'jar' })); if (E.season !== 3) { R(176, 155, 3, 2, '#8f97a0'); R(175, 154 + (Math.sin(T * 2) > 0 ? 1 : 0), 2, 1, '#6f7780'); } }      // somebody come for water, and a pigeon drinking at the rim
    // a rail at the corner of the square, where the carriers tie up their mules (your own stables are in the yard of the school)
    E.stands(164); R(14, 150, 2, 14, '#5e4426'); R(58, 150, 2, 14, '#5e4426'); R(12, 152, 50, 2, '#7a5a34'); E.stands(); E.animal('mule', 34, 166, 1, { seed: 4, load: 'pack' });
    // the name the school has for work, on a board along the head of the awning of the clerk who keeps it
    { const rep = workRep(); E.sign(463, 102, $t('places.PLACE_SCENES.contracts.your_name_for_work_workword', { workWord: workWord(rep).toUpperCase() }), rep >= 35); }
    if ((G.jobs || []).length) E.sign(546, 150, $t('places.PLACE_SCENES.contracts.length_of_your_outings_away', { length: G.jobs.length }));
    E.stands(168);    R(572, 150, 8, 18, '#c9c2ae'); R(570, 148, 12, 3, '#d8d2c0'); R(574, 154, 4, 1, '#8a8478'); R(574, 158, 4, 1, '#8a8478'); E.stands();      // the milestone on the east road
    // its light after dark: the two lamps of the board, one on a bracket at each end of the walk and one hung under the
    // clerk's awning, each with what it throws on the stone under it; and lamplight through the slats of the shutter
    // over the bench, under the magistrate's door and down the stair
    for (const x of [42, 526]) { R(x, 97, 5, 1, '#b98a34'); R(x + 2, 98, 1, 2, '#8a6a2a'); } R(431, 110, 1, 4, '#3a2a1c'); R(429, 118, 5, 2, '#b98a34');
    E.lamp(186, 108); E.lamp(356, 108); E.lamp(44, 96, 120); E.lamp(528, 96, 120); E.lamp(431, 118, 152);
    for (const [x, y, r] of [[186, 124, 20], [356, 124, 20], [44, 122, 16], [528, 122, 16], [431, 148, 16], [377, 90, 10]]) E.glow(x, y, r);
    if (E.night > 0.4) { for (let q = 0; q < 4; q++) R(141, 65 + q * 3, 18, 1, '#e8b060'); E.glow(150, 71, 13); R(54, 119, 16, 1, '#e8b060'); E.glow(62, 117, 8); }
  } },

  // ---- the temple of Nemesis: three fires, as high as each patron's favour ----
  patrons: { lit: true, draw(E) {
    const { R, T } = E, P = G.patrons, TX = 295, FIELD = '#587290';      // (the blue that the field of her gable is painted)
    const dark = E.night > 0.4, sunlit = E.sky.sun && E.night < 0.3 && !(E.wx.over > 0.6), gust = E.wx.gust || 0;
    const faded = (c, f) => f >= 35 ? c : mixHex(c, '#8a8478', 0.55);      // a patron's colour, bright or faded as his favour stands
    // the precinct: a low wall of pale stone with the sacred cypresses behind it; and over it at either end the mark of a
    // patron on a column of its own, the Magistrate's eagle over his purple and the Grain Guild's measure of corn over its gold
    for (const [x, h] of [[150, 52], [134, 40], [166, 30], [110, 24], [440, 50], [456, 42], [424, 30], [482, 24]]) E.cypress(x, 121, h);
    const mark = (x, k, col, top) => { const c = faded(col, P[k]), sw = sceneSwing(T, x, gust, 0.3), C = (x2, y2, w2, h2, c2) => sceneCloth(E.ctx(), x2, y2, w2, h2, c2, sw, 72);
      R(x - 3, 68, 6, 42, '#e3dccb'); R(x - 3, 68, 1, 42, '#f6f1e4'); R(x + 2, 68, 1, 42, '#c5bda8'); R(x - 5, 65, 10, 2, '#efe9da'); R(x - 5, 64, 10, 1, '#f8f4ea'); R(x - 4, 67, 8, 1, '#c9c2ae');
      top(x, '#c9992e', '#f0cf6a', '#8f6a1e');
      R(x - 10, 71, 20, 1, '#6b4f2c'); R(x - 10, 70, 20, 1, '#d6a13a');
      for (const u of [x - 11, x + 9]) { R(u, 70, 2, 3, '#9c6727'); R(u, 69, 2, 2, '#f7d575'); }
      C(x - 8, 72, 16, 21, c); C(x - 8, 72, 16, 2, shade(c, 1.25)); C(x - 7, 74, 2, 19, shade(c, 0.73)); C(x + 5, 74, 2, 19, shade(c, 0.8));
      C(x - 8, 90, 16, 1, '#f1c75d');
      for (let u = -8; u < 8; u += 4) { C(x + u, 93, 3, 2, c); C(x + u + 1, 95, 1, 2, '#e7b549'); }
      templeSeal(C, x, 82, k === 'magistrate', k === 'magistrate' ? '#ffdc76' : '#674222'); };
    mark(60, 'magistrate', '#7a2a8a', (x, g, gl, gd) => {      // the eagle, its wings up
      R(x - 2, 56, 5, 8, g); R(x - 2, 56, 1, 8, gl); R(x + 1, 53, 3, 4, g); R(x + 4, 55, 2, 1, gd); R(x + 2, 54, 1, 1, '#1c1310'); R(x - 2, 63, 2, 1, gd); R(x + 1, 63, 2, 1, gd);
      R(x - 8, 55, 6, 3, g); R(x - 10, 52, 4, 3, g); R(x - 11, 49, 2, 3, g); R(x - 8, 55, 5, 1, gl); R(x - 7, 58, 5, 1, gd); R(x + 3, 57, 5, 2, g); R(x + 6, 54, 4, 3, g); R(x + 9, 51, 2, 3, g); R(x + 4, 59, 4, 1, gd); });
    mark(530, 'guild', '#c9a21e', (x, g, gl, gd) => {          // the measure, and three ears of corn standing in it
      R(x - 4, 58, 9, 6, g); R(x - 5, 57, 11, 1, gl); R(x - 4, 60, 9, 1, gd); R(x - 4, 63, 9, 1, gd); R(x - 4, 58, 1, 6, gl); R(x + 4, 58, 1, 6, gd);
      for (const [dx, h] of [[-3, 5], [0, 8], [3, 6]]) { R(x + dx, 57 - h, 1, h, '#b8902a'); R(x + dx - 1, 55 - h, 3, 4, '#e8c45a'); R(x + dx, 54 - h, 1, 1, '#f6e08a'); } });
    const wall = (x0, x1) => { const w = x1 - x0, col = '#d6ccb2';
      R(x0, 110, w, 14, col); E.brick(x0, 110, w, 14, shade(col, 0.88)); R(x0, 107, w, 3, '#e6dec9'); R(x0, 107, w, 1, '#f6f1e2'); R(x0, 110, w, 1, 'rgba(40,24,8,.22)'); R(x0, 120, w, 4, 'rgba(40,24,8,.08)');
      for (let x = x0 + 18; x < x1 - 8; x += 58) { R(x, 106, 7, 18, '#ddd3ba'); R(x, 106, 1, 18, '#f0e9d6'); R(x + 6, 106, 1, 18, '#b9ae94'); R(x - 1, 104, 9, 2, '#efe8d6'); R(x - 1, 104, 9, 1, '#fbf7ec'); R(x + 2, 101, 3, 3, '#d6ccb2'); R(x + 3, 100, 1, 1, '#e6dec9'); } };
    wall(0, 190); wall(400, 590);
    for (const cx of [30, 172, 418, 562]) for (let i = 0; i < 7; i++) { const px = cx - 9 + i * 3, len = 3 + (i * 7 + cx) % 9;      // ivy over the top of it, in leaf from spring and a bare stem in winter
      if (E.season === 3) { R(px, 108, 1, len, '#6b4f2c'); continue; } for (let q = 0; q < len; q += 2) R(px + ((q >> 1) % 2), 108 + q, 2, 2, seasonHex(q % 4 ? '#4f7a3a' : '#6f8f48', E.season)); }
    // the temple: on a podium, with a stair up the front of it between two cheeks; six columns across, fluted, the two
    // in the middle standing wider apart before the door; her name in gilt letters along the frieze, and in the gable
    // over it the goddess herself, winged, between her two griffins, with the arms of those she has judged in the corners
    const COLS = [196, 230, 264, 318, 352, 386];
    R(190, 51, 210, 57, '#51463b');                                                                 // the wall of her house, back in the shade of the porch
    for (let r = 0; r < 7; r++) { R(190, 58 + r * 8, 210, 1, '#453b31'); for (let x = 198 + (r % 2) * 13; x < 400; x += 26) R(x, 51 + r * 8, 1, 7, '#453b31'); }
    R(190, 51, 210, 5, 'rgba(0,0,0,.3)'); R(190, 56, 210, 6, 'rgba(0,0,0,.16)'); R(190, 104, 210, 4, '#3b3229');
    for (const x of [251, 339]) { R(x - 3, 61, 7, 9, '#a87a3a'); R(x - 4, 62, 9, 7, '#a87a3a'); R(x - 3, 62, 2, 2, '#d9a54a'); R(x - 1, 64, 3, 3, '#e8b545'); R(x + 2, 67, 2, 2, '#7a5628'); }      // a bronze shield hung on it to either side, given by somebody who lived
    // her door, which stands open: the leaves of bronze folded back inside it, and at the back of the dark the goddess in
    // gilt, winged, her rod in her hand and her wheel at her foot, with the lamps that burn before her on the gold
    R(272, 62, 46, 46, '#9a917c'); R(272, 62, 46, 1, '#c2b9a2'); R(270, 59, 50, 3, '#b0a690'); R(270, 59, 50, 1, '#d0c7b0'); R(272, 62, 1, 46, '#b7ae98'); R(317, 62, 1, 46, '#7d7563');
    R(276, 66, 38, 42, '#120c0a');
    { const g = dark ? '#e7ac36' : '#cc8a25', gl = dark ? '#fff0a0' : '#ffda65', gd = '#865025';
      sceneGlow(E.ctx(), TX, 88, 24, '255,196,110', 0.16 + 0.22 * E.night);
      for (const x of [276, 308]) {      // each leaf is three sunken panels of green bronze with a ring on the middle one
        R(x, 66, 6, 42, '#553620'); R(x, 66, 1, 42, '#bb823b'); R(x + 4, 66, 1, 42, '#97642d');
        for (let y = 66; y < 108; y += 14) {
          R(x, y, 5, 2, '#ad7535'); R(x + 1, y, 1, 1, '#ffda75'); R(x + 3, y, 1, 1, '#efb74d');
          R(x + 1, y + 3, 3, 10, '#283432'); R(x + 2, y + 4, 2, 9, '#486054'); R(x + 1, y + 12, 3, 1, '#ae7937');
        }
        R(x + 1, 86, 4, 4, '#d19538'); R(x + 2, 87, 2, 2, '#382421'); R(x + 2, 85, 2, 2, '#ffe084');
      }
      R(287, 102, 16, 6, '#4a3f34'); R(286, 101, 18, 2, '#62564a'); R(286, 101, 18, 1, '#ad8752');
      templeWings((x, y, w, h, c) => R(TX + x, 83 + y, w, h, c), g, gl, gd);
      R(292, 76, 6, 7, gd); R(293, 74, 4, 7, g); R(293, 77, 3, 4, gl); R(294, 78, 1, 1, gd);
      R(291, 75, 8, 1, gl); R(294, 73, 2, 2, gl); R(291, 82, 8, 7, g); R(291, 83, 2, 5, gl);
      R(291, 89, 8, 12, g); R(290, 96, 10, 5, g); R(291, 88, 8, 2, gd); R(294, 88, 2, 2, gl);
      for (let i = 0; i < 3; i++) { const x = 292 + 2 * i; R(x, 90 + i, 1, 10 - i, i ? gd : gl); R(x - 1, 98, 1, 3, i ? g : gl); }
      R(292, 100, 8, 1, gl); R(287, 79, 1, 22, gl); R(286, 79, 3, 2, g); R(287, 78, 1, 2, gl);
      R(287, 86, 5, 2, g); R(287, 86, 2, 1, gl); R(298, 84, 2, 5, g); R(299, 88, 3, 2, gl);
      templeWheel(R, 303, 96, g, gl, gd);
    }
    E.glow(TX, 90, 26); if (dark) E.glow(TX, 116, 22);
    for (const x of [217, 373]) { R(x, 51, 1, 9, '#3a2a1c'); R(x - 2, 60, 5, 2, '#b98a34'); R(x - 1, 62, 3, 1, '#8a6a2a'); E.lamp(x, 60, 108); }      // a lamp of bronze on its chain in the porch, to either side
    E.P(251, 108, 1, { staff: 1, hood: false, tunic: '#f1ead8', hair: '#c9c2b2', robe: '#9c3026', shawl: '#a93829', laurel: true });      // the priest (under the porch, as those at their prayers are: no hood up in the rain)
    const column = x => { R(x, 56, 8, 49, '#e6e0d0'); R(x, 56, 1, 49, '#f8f4ea'); R(x + 2, 56, 1, 49, '#d6cfbd'); R(x + 4, 56, 1, 49, '#d2cbb8'); R(x + 6, 56, 1, 49, '#c4bca8'); R(x + 7, 56, 1, 49, '#b3ab96');
      R(x - 2, 51, 12, 2, '#f2eee2'); R(x - 2, 51, 12, 1, '#fbf8ef'); R(x, 53, 8, 2, '#e2dccb'); R(x, 55, 8, 1, '#cfc8b5');
      for (const u of [x - 3, x + 7]) { R(u, 53, 4, 3, '#b59865'); R(u, 53, 3, 2, '#f5e8ce'); R(u + 1, 54, 1, 1, '#ae8043'); }
      R(x, 56, 8, 1, '#916634'); R(x, 57, 8, 1, '#eec567'); R(x, 58, 8, 2, 'rgba(54,32,20,.24)');
      R(x, 103, 8, 1, '#b5955a'); R(x, 104, 8, 1, '#ffefcd');
      R(x - 1, 105, 10, 1, '#dcd6c5'); R(x - 2, 106, 12, 2, '#c9c2ae'); R(x - 2, 106, 12, 1, '#e8e2d2'); };
    COLS.forEach(column);
    if (P.temple >= 35) for (let i = 0; i < 5; i++) { const a = COLS[i] + 8, n = COLS[i + 1] - a; for (let q = 0; q < n; q += 2) R(a + q, 57 + Math.round(Math.sin(q / n * Math.PI) * (i === 2 ? 6 : 4)), 2, 2, q % 6 === 2 ? '#c23b2e' : q % 4 ? '#4f7a3a' : '#6f9a4a'); }      // garlands from column to column, when she favours you
    R(188, 46, 214, 5, '#e2dccb'); R(188, 46, 214, 1, '#f4f0e4'); R(188, 50, 214, 1, '#bdb5a1');
    R(188, 48, 214, 2, '#425c79'); for (const x of COLS) { R(x - 2, 47, 12, 3, '#b48944'); R(x - 1, 47, 10, 2, '#e8bc56'); R(x + 3, 47, 2, 2, '#fff0a0'); }
    R(188, 39, 214, 7, '#ece6d6'); R(188, 45, 214, 1, '#d2cbb8'); for (let x = 190; x < 400; x += 4) R(x, 38, 2, 1, '#c2baa6');
    R(184, 35, 222, 3, '#f0ebde'); R(184, 35, 222, 1, '#fbf8ef'); R(186, 37, 218, 1, '#d0c9b6');
    { const name = $t('places.PLACE_SCENES.patrons.the_temple_of_nemesis'), nx = TX - Math.round(provTextW(name) / 2); provText(E.ctx(), name, nx, 40, '#b6832c'); if (sunlit && Math.sin(T * 1.3) > 0.5) R(nx + 6 + Math.floor((T * 0.7) % 9) * 12, 41, 1, 1, '#fff6c8'); }
    for (let r = 0; r < 23; r++) { const y = 34 - r, half = Math.round(111 - r * 4.83), x0 = TX - half, w = half * 2;
      R(x0, y, w, 1, r % 2 ? '#e8e2d2' : '#e2dccb'); if (w > 30) { R(x0 + 12, y, w - 24, 1, FIELD); R(x0 + 12, y, 5, 1, '#465d78'); R(x0 + w - 17, y, 5, 1, '#4d6682'); } R(x0, y, 5, 1, '#f8f4ea'); R(x0 + w - 5, y, 5, 1, '#d8d2c0'); }
    R(196, 34, 198, 1, '#6d87a3');
    { const lit = '#f6f1e4', mid = '#d6cfbb', sh = '#3d526b', gilt = '#e0ad3c', both = (x, y, w, h, c) => { R(x, y, w, h, c); R(2 * TX - x - w, y, w, h, c); };
      R(293, 17, 4, 3, lit); R(292, 20, 6, 5, lit); R(292, 25, 6, 9, lit); R(291, 30, 8, 4, lit); R(296, 21, 2, 13, mid); R(293, 34, 10, 1, sh);      // the goddess
      both(287, 20, 5, 2, lit); both(284, 18, 5, 2, lit); both(282, 17, 3, 1, lit); both(284, 20, 2, 4, mid); both(287, 22, 2, 4, mid); both(290, 22, 1, 3, mid);      // her wings, lifted
      R(300, 29, 5, 5, gilt); R(301, 30, 3, 3, FIELD); R(302, 31, 1, 1, gilt); R(288, 23, 1, 11, gilt); R(289, 25, 3, 1, lit);      // her wheel, and her rod
      both(261, 28, 7, 6, lit); both(266, 27, 7, 4, lit); both(271, 24, 4, 10, lit); both(275, 32, 2, 2, lit); both(272, 21, 4, 4, lit); both(276, 23, 2, 1, gilt); both(272, 20, 1, 1, lit); both(274, 22, 1, 1, sh);      // a griffin to either side of her, sitting up,
      both(267, 21, 4, 2, lit); both(264, 22, 4, 2, lit); both(262, 24, 3, 2, mid); both(265, 24, 5, 1, mid); both(259, 27, 1, 5, mid); both(259, 26, 2, 1, mid); both(263, 31, 1, 3, mid); both(261, 34, 17, 1, sh);      // its wing laid back and its tail up
      both(232, 28, 6, 6, lit); both(234, 30, 2, 2, gilt); both(240, 26, 1, 8, mid); both(239, 28, 3, 1, gilt); both(243, 30, 5, 4, lit); both(244, 29, 3, 1, gilt); both(232, 34, 17, 1, sh);      // arms heaped: a shield, a sword stood up, a helmet
      both(207, 33, 18, 1, mid); for (let q = 0; q < 6; q++) both(209 + q * 3, 32 - (q % 2), 2, 1, lit); }                    // and a palm laid along in each corner
    R(289, 10, 12, 2, '#e2dccb'); R(289, 10, 12, 1, '#f8f4ea'); R(294, 1, 2, 9, '#e8b545'); R(294, 1, 1, 9, '#f6d878');      // a palmette on the point of the gable, its heart gilt
    for (const s of [-1, 1]) { R(TX + s * 3 - (s > 0 ? 0 : 1), 3, 1, 7, '#efe9da'); R(TX + s * 5 - (s > 0 ? 0 : 1), 5, 1, 5, '#e2dccb'); R(TX + s * 6 - (s > 0 ? 0 : 1), 4, 1, 2, '#e2dccb'); R(TX + s * 2 - (s > 0 ? 0 : 1), 2, 1, 2, '#efe9da'); }
    for (const s of [-1, 1]) { const x = TX + s * 111, g = '#c9992e', gl = '#f0cf6a', gd = '#8f6a1e', F = (dx, y, w, h, c) => R(s > 0 ? x - dx - w : x + dx, y, w, h, c);      // and a griffin in gilt bronze on each corner of it, looking out
      F(-2, 33, 14, 2, '#d8d2c0'); F(-2, 33, 14, 1, '#f0ebde');
      F(6, 28, 5, 5, g); F(5, 26, 4, 3, g); F(2, 25, 4, 4, g); F(2, 29, 2, 4, g); F(1, 32, 1, 1, g); F(0, 21, 4, 4, g); F(-2, 23, 2, 1, gd); F(2, 20, 1, 1, g); F(1, 22, 1, 1, '#1c1310');
      F(5, 23, 2, 3, gl); F(6, 21, 2, 3, g); F(8, 19, 2, 4, g); F(8, 19, 2, 1, gl); F(11, 25, 1, 4, gd); F(10, 29, 1, 1, gd); F(0, 21, 3, 1, gl); F(2, 25, 1, 7, gl); F(8, 30, 3, 3, gd); }
    if (sunlit && sceneLow > 0.15) { const g = 'rgba(255,196,110,' + (0.2 * sceneLow).toFixed(3) + ')'; R(184, 35, 222, 16, g); for (let r = 0; r < 23; r++) { const half = Math.round(111 - r * 4.83); R(TX - half, 34 - r, half * 2, 1, g); } }      // toward evening the stone of the gable is gold
    if (E.night < 0.5 && E.wx.rain < 0.3) [[42, 1], [100, -1], [158, 1], [448, -1], [504, 1], [558, -1]].forEach(([px, f], i) => { const peck = Math.sin(T * 3 + i * 2.1) > 0.7 ? 1 : 0, c = i % 3 ? '#e8e6e0' : '#aab2bb';      // her doves along the wall
      R(px, 105, 4, 2, c); R(px + (f > 0 ? 3 : 0), 104 + peck, 1, 1, c); R(px + (f > 0 ? 4 : -1), 104 + peck, 1, 1, '#c98a3a'); R(px + (f > 0 ? -1 : 4), 106, 1, 1, shade(c, 0.8)); });
    R(188, 108, 214, 16, '#d2c9b2'); R(186, 108, 218, 2, '#ebe5d4'); R(186, 108, 218, 1, '#f8f4ea'); R(186, 110, 218, 1, 'rgba(40,24,8,.18)'); R(186, 121, 218, 3, '#bdb49d'); R(186, 121, 218, 1, '#d6cdb6');
    for (let x = 200; x < 400; x += 24) R(x, 111, 1, 10, 'rgba(40,24,8,.12)'); R(188, 116, 214, 1, 'rgba(40,24,8,.1)');
    // The middle treads are worn smooth. Two bands of porphyry and blue stone lead up to the doors.
    for (let i = 0; i < 8; i++) {
      const y = 108 + i * 2;
      R(248, y, 94, 1, '#f8f3e7'); R(248, y + 1, 94, 1, '#b6ab97'); R(284, y + 1, 22, 1, '#d8ccb6');
      for (const x of [255, 327]) R(x + i % 2 * 7, y, 1, 2, '#ad9f8d');
      for (const x of [277, 309]) {
        R(x, y, 4, 2, '#813426'); R(x, y, 4, 1, '#c46040'); R(x + 1, y, 2, 1, i % 2 ? '#edc260' : FIELD);
      }
    }
    if (E.snow > 0.03) { const sn = 'rgba(246,249,253,' + (0.85 * E.snow).toFixed(3) + ')'; for (let i = 0; i < 8; i += 2) { R(248, 108 + i * 2, 30, 1, sn); R(312, 108 + i * 2, 30, 1, sn); } }
    for (const x of [236, 342]) E.at(124, () => { R(x, 106, 12, 18, '#dbd3bd'); R(x, 106, 1, 18, '#f0ebde'); R(x + 11, 106, 1, 18, '#b5ad98'); R(x - 1, 104, 14, 2, '#f0ebde'); R(x - 1, 104, 14, 1, '#fbf8ef'); R(x - 1, 122, 14, 2, '#c2b9a2'); R(x + 3, 110, 6, 9, 'rgba(40,24,8,.08)');      // its cheeks, and on each a tripod of bronze that is never let go out
      R(x + 4, 111, 4, 6, '#9d8970'); R(x + 5, 110, 2, 8, '#ad7c39'); R(x + 5, 111, 2, 3, '#e6bd58');
      R(x + 1, 92, 11, 1, '#f5cf6a'); R(x + 2, 93, 9, 1, '#ab6e2a'); R(x + 3, 94, 7, 1, '#5e3b28');
      R(x + 3, 95, 1, 9, '#7a5628'); R(x + 9, 95, 1, 9, '#7a5628'); R(x + 6, 95, 1, 9, '#bd913d'); R(x + 3, 99, 7, 1, '#6b4a22');
      E.flame(x + 6, 92, 4, '#e2702a'); E.glow(x + 6, 88, 13); });      // (they stand at the foot of the stair: the priest at the top of it is behind the one he is beside)
    const gifts = Math.min(6, (G.gifts ? G.gifts.magistrate + G.gifts.guild + G.gifts.temple : 0));
    for (let i = 0; i < gifts; i++) E.amphora(330 + i * 9, 108, i % 2 ? '#c98a4a' : '#b8703c');          // what you have brought them so far, set down along the porch
    if (E.night < 0.5) { E.P(266, 120, 1, Object.assign(townsman(3), { face: 'up', hood: false })); E.P(320, 122, -1, Object.assign(townsman(6), { face: 'up', hood: false })); E.P(332, 116, -1, Object.assign(townsman(1), { face: 'up', hood: false })); }      // those who have come to pray, on her stair
    E.paving(124, '#d8c9a8', '#c4b490');
    // the court before it: the sacred way, of broader slabs, from the foot of the stair to the gate, worn pale down the
    // middle and edged with a darker stone; and what stands in the court throws its shadow along the paving by day
    for (let y = 124; y < 190; y++) { const half = Math.round(49 + (y - 124) * 0.8); R(TX - half, y, half * 2, 1, 'rgba(255,250,232,.13)'); R(TX - half, y, 3, 1, 'rgba(120,70,40,.16)'); R(TX + half - 3, y, 3, 1, 'rgba(120,70,40,.16)'); R(TX - (half >> 1), y, half, 1, 'rgba(255,250,232,.07)'); }
    for (let y = 132, hr = 7; y < 190; y += hr, hr += 3) { const half = Math.round(49 + (y - 124) * 0.8); R(TX - half + 3, y, half * 2 - 6, 1, 'rgba(40,24,8,.1)'); }
    E.shade(186, 124, 218);
    if (sunlit) { const k = 0.25 + sceneLow * 0.9, cast = (x, y, w, h) => { const len = Math.round(h * k), n = Math.max(2, Math.round(len * 0.3)); for (let r = 0; r < n; r++) R(x + Math.round(sceneSun * len * (r + 1) / n), y + r, w, 1, 'rgba(40,24,8,.13)'); };
      cast(72, 146, 24, 24); cast(494, 146, 24, 24); cast(283, 150, 24, 26); cast(216, 131, 12, 16); cast(362, 131, 12, 16); cast(424, 144, 24, (G.fac.shrine || 0) >= 3 ? 50 : 20); cast(383, 140, 18, 14); if (E.wx.rain < 0.3) cast(136, 148, 32, 12); }
    // a bay tree in a stone tub to either side of the foot of the stair: in leaf the year round, and in flower in spring
    for (const x of [222, 368]) { E.stands(132); R(x - 6, 131, 13, 2, 'rgba(0,0,0,.18)'); R(x - 5, 124, 10, 8, '#b8ab94'); R(x - 5, 124, 2, 8, '#cfc4ad'); R(x + 3, 124, 2, 8, '#9c907a'); R(x - 6, 123, 12, 2, '#d8cdb6'); R(x, 114, 1, 9, '#5e4426');
      R(x - 5, 106, 11, 9, seasonHex('#4a7340', E.season, 0.4)); R(x - 3, 103, 7, 4, seasonHex('#5d8a4a', E.season, 0.4)); R(x - 6, 109, 2, 4, seasonHex('#3d6236', E.season, 0.4)); R(x + 5, 108, 2, 5, seasonHex('#35562f', E.season, 0.4)); R(x - 4, 105, 3, 2, seasonHex('#7aa35a', E.season, 0.4)); if (E.season === 0) { R(x - 2, 108, 1, 1, '#f2e6a0'); R(x + 3, 105, 1, 1, '#f2e6a0'); R(x + 1, 111, 1, 1, '#f2e6a0'); } E.stands(); }
    // the fires: the Magistrate's, the goddess's own on the altar before her stair, and the Guild's. Each burns on an
    // altar of stone with bolsters at the ends of it and its patron's mark on the face, and lights the court round it after dark
    const fire = (x, y, col, f, name, face) => {
      E.stands(y); R(x - 13, y - 1, 27, 2, 'rgba(0,0,0,.18)'); R(x - 12, y - 3, 24, 3, '#a89d86'); R(x - 12, y - 3, 24, 1, '#c4baa2');
      R(x - 9, y - 19, 18, 16, '#c9bfa6'); R(x - 9, y - 19, 2, 16, '#ddd4bd'); R(x + 6, y - 19, 3, 16, '#aea48c'); R(x - 9, y - 5, 18, 2, '#b3a990');
      R(x - 11, y - 22, 22, 3, '#ded5be'); R(x - 11, y - 22, 22, 1, '#f2ecdc'); R(x - 10, y - 19, 20, 1, 'rgba(0,0,0,.16)');
      R(x - 9, y - 18, 18, 1, '#978976'); R(x - 9, y - 6, 18, 1, '#f3ebd5'); R(x - 10, y - 4, 20, 1, '#897a66');
      for (const u of [x - 11, x + 6]) {
        R(u, y - 25, 5, 3, '#a69880'); R(u, y - 25, 5, 1, '#fff6dc'); R(u + 1, y - 24, 2, 1, '#766551');
      }
      R(x - 7, y - 23, 14, 1, '#58341d'); R(x - 9, y - 25, 18, 2, '#a2642c'); R(x - 9, y - 25, 18, 1, '#efb74d');
      R(x - 5, y - 25, 10, 1, '#46261f');
      for (let q = -5; q < 5; q += 2) R(x + q, y - 25, 1, 1, Math.sin(T * 5 + x + q) > 0 ? '#ffab33' : '#c84b26');
      face(x, y - 12); E.stands();
      E.flame(x, y - 24, 4 + Math.round(f / 6), col); E.glow(x, y - 30, 18 + f / 6); E.glow(x, y + 2, 20 + f / 5);
      E.sign(x, x === TX ? y + 14 : 40, `${name} ${Math.round(f)}`, f >= 60); };
    const seal = (x, y, eagle, c) => {
      R(x - 6, y - 4, 12, 8, '#856432'); R(x - 5, y - 5, 10, 10, '#dea947'); R(x - 5, y - 4, 10, 8, c);
      templeSeal(R, x, y, eagle, eagle ? '#ffdc76' : '#53321c');
    };
    fire(84, 146, '#b05ad0', P.magistrate, 'MAGISTRATE', (x, y) => seal(x, y, true, faded('#7a2a8a', P.magistrate)));
    fire(TX, 150, '#f0e0a0', P.temple, 'TEMPLE', (x, y) => {
      R(x - 5, y - 5, 11, 10, '#3d526b'); templeWheel(R, x, y, '#dfa43b', '#fff2a2', '#b98939');
      for (const d of [-1, 1]) { R(x + d * 7, y - 3, 1, 4, '#50723c'); R(x + d * 6, y, 1, 3, '#698642'); R(x + d * 6, y + 3, 1, 1, '#ba4231'); }
    });
    fire(506, 146, '#e8b545', P.guild, 'GUILD', (x, y) => seal(x, y, false, faded('#c9a21e', P.guild)));
    // Thin strands of incense above the bowl spread and drift away from her face in the wind.
    for (let i = 0; i < 2; i++) for (let j = 0; j < 20; j++) {
      const t = j / 20, w = Math.sin(T * 2.5 - t * 10 + i * 2.8), x = TX + (i ? 3 : -3) + w * (1 + t * 4) + t * gust * 46;
      R(x, 123 - j * (2 - gust), 1 + Math.round(t * 3), 2, 'rgba(235,231,223,' + ((0.47 + 0.17 * w) * (1 - t)).toFixed(3) + ')');
    }
    E.P(60, 150, 1, { tunic: '#7a2a8a', hair: '#3a2a1c' }); E.P(530, 150, -1, { tunic: '#c9a21e', hair: '#2a1c14', item: 'bag' });      // the Magistrate's man, and the Guild's
    // by day somebody sells garlands and doves for the altar at the gate of the precinct: her table, a cage of withies on it
    if (E.night < 0.5 && E.wx.rain < 0.3) { const x = 136; E.at(148, () => { R(x - 1, 147, 34, 2, 'rgba(0,0,0,.18)'); R(x, 136, 32, 3, '#8a6a3a'); R(x, 136, 32, 1, '#a8834a'); R(x + 2, 139, 2, 9, '#5e4426'); R(x + 28, 139, 2, 9, '#5e4426');
        for (let i = 0; i < 3; i++) { R(x + 3 + i * 6, 133, 4, 3, i % 2 ? '#6f8f48' : '#4f7a3a'); R(x + 4 + i * 6, 134, 2, 1, '#8a6a3a'); R(x + 3 + i * 6, 132, 1, 1, i % 2 ? '#e8a0a0' : '#f2e6a0'); }
        R(x + 20, 128, 10, 8, '#b8904a'); for (let q = 0; q < 4; q++) R(x + 21 + q * 3, 129, 1, 6, '#5e4426'); R(x + 20, 128, 10, 1, '#d8b06a'); R(x + 23, 132, 4, 3, '#e8e2d2'); R(x + 26, 131 + (Math.sin(T * 2.3) > 0.6 ? 1 : 0), 2, 2, '#c9d1d9'); });
      E.P(x + 12, 134, 1, { tunic: '#8a6a9a', hair: '#8a8478', skin: '#c9966c', long: true, apron: '#e8dcc0' }); }
    // and on the other side of the stair the basin where hands are washed before going up to her
    { const ice = E.season === 3; E.stands(140); R(383, 139, 19, 2, 'rgba(0,0,0,.16)'); R(387, 137, 10, 3, '#bdb49d'); R(387, 137, 10, 1, '#d6cdb6'); R(389, 130, 6, 7, '#cfc6b0'); R(389, 130, 1, 7, '#e6dfcc'); R(394, 130, 1, 7, '#aaa28d'); R(388, 129, 8, 1, '#c2b9a2');
      R(383, 124, 18, 2, '#e6dfcc'); R(383, 124, 18, 1, '#f8f4ea'); R(384, 126, 16, 2, '#d2cab5'); R(386, 128, 12, 1, '#b9b19c'); R(384, 126, 2, 2, '#e2dbc8'); R(385, 124, 14, 1, ice ? '#e6f0f6' : '#6fa9cc'); R(387, 124, 4, 1, ice ? '#f6fafc' : '#a6d0e6'); E.stands(); }
    for (let i = 0; i < 2; i++) E.walker(i, 172 + (i % 2) * 8, i % 2 ? -10 : 12, townsman(i + 5));
    E.visit(134, 150, townsman(7), G.request && !G.request.done ? townRoll : townBasket);
    // your own shrine, to the right of the stair: a stone, an altar, the goddess, a roof over her
    { const sh = G.fac.shrine || 0, x = 436;
      templeShrine(E, x, sh);
      E.sign(x + 6, 178, $t('places.PLACE_SCENES.patrons.your_shrine_pips', { pips: E.pips(sh, 3) }), sh >= 3); }
    // what is being asked of you, and what has been granted
    if (G.request && !G.request.done) { const k = G.request.patron, hx = k === 'magistrate' ? 118 : k === 'guild' ? 546 : 336, c = k === 'magistrate' ? '#7a2a8a' : k === 'guild' ? '#c9a21e' : '#f1ead8';
      E.P(hx, 170, k === 'guild' ? -1 : 1, { tunic: c, hair: '#2a1c14', item: 'scroll' }); E.sign(k === 'guild' ? 506 : hx, k === 'guild' ? 54 : 186, $t('places.PLACE_SCENES.patrons.a_request_for_you'), true); }
    if (G.blessed && G.blessed >= G.day) { for (let i = 0; i < 14; i++) if (Math.sin(T * 4 + i * 2.3) > 0.2) R(206 + (i * 37) % 180, 12 + (i * 23) % 90, 1, 1, '#fff0b0'); E.sign(TX, 62, $t('places.PLACE_SCENES.patrons.the_school_is_blessed'), true); }
  } },

  // ---- the tavern: the schools' shields, hung in order of renown ----
  rivals: { indoor: true, floor: 142, draw(E) {
    const { R, T } = E, dark = E.night > 0.6;
    const flick = 0.78 + 0.22 * Math.sin(T * 9 + 1) * Math.sin(T * 5.3) + 0.08 * Math.sin(T * 23);      // (the light of the hearth on what is near it, never twice the same)
    E.fire(567, 126, 88); E.shaft([[0, 144], [12, 144], [74, 188], [0, 188]]);
    // the wall, painted as the town paints one: ochre above, in panels, and a red dado under a black band with a row of
    // pale dots along it; the posts that carry the floor over, and the ends of its joists along under the ceiling
    R(0, 0, 590, 142, '#b08c58');
    for (let i = 0; i < 64; i++) R(4 + (i * 131) % 578, 12 + (i * 47) % 76, 8 + (i % 4) * 6, 2 + (i % 3), i % 2 ? 'rgba(255,236,190,.07)' : 'rgba(70,40,14,.07)');      // the plaster gone patchy with smoke and years,
    for (let i = 0; i < 6; i++) { const x = 190 + (i * 83) % 330, y = 20 + (i * 29) % 44; for (let q = 0; q < 6; q++) R(x + q + (q % 2), y + q * 2, 1, 2, 'rgba(60,34,12,.22)'); }      // and cracked
    R(0, 96, 590, 46, '#7a3729'); R(0, 96, 590, 1, '#964a38');
    for (let i = 0; i < 44; i++) R((i * 97) % 584, 100 + (i * 29) % 34, 6 + (i % 5) * 5, 1 + (i % 2), i % 3 ? 'rgba(40,12,6,.16)' : 'rgba(255,200,160,.07)');      // the dado scuffed by backs and benches
    R(0, 91, 590, 5, '#241812'); R(0, 90, 590, 1, '#dcc998'); for (let x = 3; x < 590; x += 6) R(x, 93, 2, 1, '#c9b480');
    R(0, 135, 590, 7, '#33190f'); R(0, 135, 590, 1, '#4f281c');
    for (const x of [176, 300, 424]) { R(x, 15, 104, 73, 'rgba(255,230,170,.06)'); for (const [dx, dy, w, h, c] of [[0, 0, 104, 1, '#7a3729'], [0, 72, 104, 1, '#7a3729'], [0, 0, 1, 73, '#7a3729'], [103, 0, 1, 73, '#7a3729'], [2, 2, 100, 1, '#dcc998'], [2, 70, 100, 1, '#c9b480'], [2, 2, 1, 69, '#dcc998'], [101, 2, 1, 69, '#c9b480']]) R(x + dx, 15 + dy, w, h, c); }
    { const g = 'rgba(236,214,170,.42)';      // what has been scratched in the red with a nail: two men fighting, and somebody's score
      for (const [x, y, w, h] of [[269, 106, 3, 3], [270, 109, 1, 7], [269, 116, 1, 5], [271, 116, 1, 5], [271, 111, 4, 1], [275, 107, 1, 5], [266, 110, 2, 5], [280, 106, 3, 3], [281, 109, 1, 7], [280, 116, 1, 5], [282, 116, 1, 5], [277, 112, 4, 1], [276, 109, 1, 4], [284, 110, 2, 5], [366, 114, 13, 1]]) R(x, y, w, h, g);
      for (let q = 0; q < 5; q++) R(368 + q * 2, 111, 1, 7, g); }
    for (const x of [164, 286, 410, 534]) { R(x, 0, 7, 142, '#4a3520'); R(x, 0, 2, 142, '#644a2c'); R(x + 5, 0, 2, 142, '#33241a'); R(x + 7, 12, 3, 130, 'rgba(0,0,0,.13)'); for (let q = 0; q < 6; q++) R(x + 2 + (q % 2) * 2, 20 + q * 21, 1, 9, '#3a2a1c'); }
    R(0, 0, 590, 8, '#3a2818'); R(0, 7, 590, 1, '#241812'); R(0, 8, 590, 3, 'rgba(0,0,0,.2)');
    for (let x = 8; x < 590; x += 22) { R(x, 3, 7, 8, '#4a3520'); R(x, 3, 7, 1, '#644a2c'); R(x + 1, 5, 5, 5, '#33241a'); R(x, 11, 8, 2, 'rgba(0,0,0,.18)'); }
    // the door to the street, at the end of the wall: the day stands in it, or the night, and comes in across the floor
    { const out = dark ? '#161d36' : E.night > 0.3 ? '#d8a070' : E.wx.over > 0.6 ? '#aab2ba' : '#dfe6dc', ground = dark ? '#0f121c' : E.night > 0.3 ? '#a8754a' : '#c9b990';
      R(0, 36, 13, 106, '#33241a'); R(0, 40, 10, 102, out); R(0, 104, 10, 14, dark ? '#131828' : shade(ground, 1.12)); R(0, 118, 10, 24, ground); R(4, 96, 6, 8, dark ? '#1a2038' : '#b5522e'); R(10, 40, 1, 102, '#644a2c'); R(0, 36, 13, 1, '#644a2c');
      if (!dark) for (let q = 0; q < 3; q++) R(0, 40 + q * 20, 10 - q * 3, 20, 'rgba(255,255,255,.12)'); }
    // behind the bar: the wine on the upper shelf and the cups on the lower, with garlic, herbs and onions hung under
    // that; sausages and a ham from the joists by the door; and what the wine costs, on a whitened board
    placePanel(E, 'shelves', 0, 0, 162, 85, tavernShelves);
    for (let i = 0; i < 4; i++) R(101 + (i % 2) * 2, 85 + i * 4, 3, 3, i % 2 ? '#e8e2d2' : '#d6cfbc');
    R(115, 85, 1, 3, '#c9b48a'); R(112, 88, 8, 9, '#5f7f3f'); R(113, 90, 2, 6, '#7a9a4b'); R(117, 92, 2, 5, '#4a6a34');
    for (let i = 0; i < 3; i++) { R(126 + (i % 2) * 2, 86 + i * 5, 4, 4, '#b8703c'); R(126 + (i % 2) * 2, 86 + i * 5, 1, 2, '#d89060'); }
    R(139, 28, 22, 27, '#3a2818'); R(140, 29, 20, 25, '#e8dcc0'); R(140, 29, 20, 1, '#f6efd8'); for (let q = 0; q < 5; q++) { R(142, 33 + q * 4, 8 + (q * 5) % 6, 1, '#7a2c22'); R(155, 33 + q * 4, 3, 1, '#3a2a1c'); }
    E.sign(88, 24, $t('places.PLACE_SCENES.rivals.the_crossed_swords'));
    // the man who keeps the house, behind his counter with a cup and a cloth. The counter is of masonry, as they are in
    // any street: its front plastered and painted (a dog on his chain, the swords of the house in a wreath, a cock by a
    // jar), a slab of grey stone on top, and let into that the jars of the day's wine and of the stew that is kept hot
    { const wipe = Math.round(2 * Math.sin(T * 4)), lift = Math.round(Math.sin(T * 2));
      E.P(84, 122, 1, { tunic: '#7a7a3a', apron: '#e8dcc0', hair: '#2a1c14', behind: true, face: 'down', hand: [7 + wipe, -24 + lift], far: [10, -21 + lift],
        on: (P, A) => {
          P(9, -25 + lift, 5, 5, '#cf792e'); P(8, -26 + lift, 7, 1, '#ffd597'); A(12, -25 + lift, 1, 4, '#873725');
          P(7 + wipe, -25 + lift, 5, 3, '#fff3d9'); P(7 + wipe, -24 + lift, 3, 4, '#dcd0ae'); A(7 + wipe, -22 + lift, 3, 1, '#ae4230');
        } }); }
    R(14, 108, 152, 34, '#a08660'); R(14, 108, 152, 2, 'rgba(0,0,0,.28)'); R(14, 137, 152, 5, '#57432f'); R(14, 137, 152, 1, '#6e5840'); R(163, 108, 3, 34, '#7c6548');
    for (const u of [16, 64, 112, 160]) { R(u, 110, 4, 27, '#683821'); R(u + 1, 110, 1, 26, '#d5974a'); for (let v = 113; v < 136; v += 5) R(u + 1, v, 2, 2, '#e8bb6a'); }
    R(12, 103, 156, 5, '#8c8c84'); R(12, 103, 156, 1, '#c6c6bc'); R(12, 107, 156, 1, '#62625c'); for (let q = 0; q < 11; q++) R(20 + q * 14, 104 + (q % 2), 6, 1, 'rgba(255,255,255,.16)');
    [20, 68, 116].forEach((x, i) => { const ink = '#221611';
      R(x, 111, 44, 24, '#5f241b'); R(x + 1, 112, 42, 22, i === 1 ? ink : '#c7a04a'); R(x + 1, 112, 42, 1, 'rgba(255,255,255,.14)'); R(x + 5, 131, 34, 1, i === 1 ? '#4a3520' : '#8f6f2a');
      if (i === 0) { R(x + 13, 123, 14, 5, ink); R(x + 26, 120, 5, 5, ink); R(x + 27, 119, 1, 1, ink); R(x + 30, 119, 1, 1, ink); R(x + 31, 122, 2, 2, ink); R(x + 14, 128, 2, 3, ink); R(x + 18, 128, 2, 3, ink); R(x + 23, 128, 2, 3, ink); R(x + 11, 120, 2, 4, ink); R(x + 25, 123, 1, 3, '#c23b2e'); for (let q = 0; q < 4; q++) R(x + 9 - q * 2, 121 - q * 2, 1, 1, '#5a5a54'); }
      if (i === 1) { for (let k = 0; k < 8; k++) { R(x + 14 + k * 2, 114 + k * 2, 2, 2, '#e8dcc0'); R(x + 28 - k * 2, 114 + k * 2, 2, 2, '#e8dcc0'); } R(x + 12, 129, 4, 2, '#e8b545'); R(x + 28, 129, 4, 2, '#e8b545'); for (let q = 0; q < 6; q++) { R(x + 5 + Math.round(q * 0.6), 116 + q * 2, 2, 2, q % 2 ? '#5d7f3f' : '#7a9a4b'); R(x + 37 - Math.round(q * 0.6), 116 + q * 2, 2, 2, q % 2 ? '#5d7f3f' : '#7a9a4b'); } }
      if (i === 2) { R(x + 16, 121, 9, 7, '#a02d22'); R(x + 10, 117, 6, 8, '#2f5a3a'); R(x + 9, 120, 2, 6, '#3f7a4a'); R(x + 23, 117, 4, 6, '#c9642a'); R(x + 25, 114, 4, 4, '#c9642a'); R(x + 26, 112, 3, 2, '#c23b2e'); R(x + 29, 116, 2, 1, '#8a5a1a'); R(x + 27, 115, 1, 1, ink); R(x + 19, 128, 1, 3, '#8a5a1a'); R(x + 22, 128, 1, 3, '#8a5a1a'); R(x + 33, 124, 5, 7, '#5f241b'); R(x + 34, 122, 3, 2, '#5f241b'); } });
    for (const x of [20, 26, 32, 38]) { R(x, 99, 4, 4, '#d8c5a6'); R(x - 1, 99, 6, 1, '#fff3d9'); R(x + 3, 100, 1, 3, '#92724a'); }
    for (const [x, hot] of [[54, true], [134, false]]) {
      R(x - 8, 101, 16, 2, '#562b1e'); R(x - 6, 100, 12, 2, '#df984f'); R(x - 5, 100, 10, 1, hot ? '#8f4124' : '#791c29');
      R(x - 4, 100, 3, 1, hot ? '#e4a544' : '#cd4751'); R(x + 4, 95, 1, 6, '#562b1e');
      if (hot) for (let i = 0; i < 3; i++) { const p = (T * 0.32 + i / 3) % 1; R(x - 2 + Math.sin(p * 5 + i) * 3, 98 - p * 15, 2 + Math.round(p * 2), 2, 'rgba(255,242,210,' + (0.48 * (1 - p)).toFixed(3) + ')'); }
    }
    R(106, 98, 14, 5, '#b8904a'); R(106, 98, 14, 1, '#d8b06a'); R(106, 101, 14, 1, '#8a6a30'); R(107, 95, 5, 3, '#d8a860'); R(113, 94, 6, 4, '#c9964a'); R(113, 94, 6, 1, '#e0b870');
    R(148, 93, 6, 10, '#8a5028'); R(149, 90, 4, 3, '#8a5028'); R(148, 93, 1, 10, '#a8683a'); R(154, 94, 1, 5, '#6b3c1c'); R(148, 90, 5, 1, '#a8683a');
    R(161, 67, 13, 3, '#38291f'); tavernLamp(E, 167, 63, false);
    // the wall of shields: every school in the province, the most renowned first, yours among them. Each is a shield as
    // it is carried on the sand, in the colours of its house, hung from a peg by its grip
    const rows = G.houses.map(H => ({ id: H.id, called: H.called, col: houseDef(H.id).col, p: H.prestige, feud: H.grudge })).concat([{ col: '#c23b2e', p: G.fame, you: true }]).sort((a, b) => b.p - a.p);
    const title = titleHolder() ? G.title : null, last = G.laurels && G.laurels[G.laurels.length - 1];
    rows.forEach((h, i) => {
      const x = 196 + i * 62, y = 30, selected = !h.you && typeof ui !== 'undefined' && ui.hsel === h.id;
      if (!h.you) yardHits.push({ x0: x - 16, y0: y - 12, x1: x + 16, y1: y + 56, house: h.id });
      if (selected) {
        sceneGlow(E.ctx(), x, y + 17, 30, '255,214,120', 0.42);
        R(x - 12, y + 38, 24, 1, '#ffdb76'); R(x - 2, y + 39, 4, 1, '#ffdb76'); R(x - 1, y + 40, 2, 1, '#ffdb76');
        for (const d of [-1, 1]) for (let j = 0; j < 3; j++) R(x + d * (18 - j), y + 14 + j, 1, 6 - 2 * j, '#ffe594');
      }
      R(x - 10, y + 4, 26, 33, 'rgba(30,14,4,.28)'); R(x - 1, y - 5, 2, 6, '#241812'); R(x - 2, y - 6, 4, 2, '#3a2a1c');
      placePanel(E, h.id || 'school', x - 14, y, 28, 34, paint => tavernShield(paint, h));
      if (h.you) for (const d of [-1, 1]) for (const v of [y - 3, y + 36]) {
        R(x + (d < 0 ? -17 : 11), v, 6, 1, '#fff19e'); R(x + (d < 0 ? -17 : 16), v < y ? v : v - 5, 1, 6, '#fff19e');
      }
      // The cuts cross low on the shield so that the device can still be read.
      if (h.feud >= 40) for (let k = -7; k <= 7; k++) for (const d of [-1, 1]) {
        R(x + k - 1, y + 26 + d * k, 2, 2, '#24151b'); R(x + k, y + 26 + d * k, 1, 1, '#e95838');
      }
      E.sign(x, 80, `${i + 1}. ${h.p}`, h.you);
      // The champion, the last tournament winner and a house called out can be the same school.
      if (title && (h.you ? title.house === null : title.house === h.id)) {
        R(x - 7, y - 9, 14, 4, '#8a491e'); R(x - 7, y - 9, 14, 2, '#ffce54');
        for (let q = -6; q <= 6; q += 4) { R(x + q - 1, y - 12, 2, 3, '#ffcd56'); R(x + q - 1, y - 12, 2, 1, '#fff4b6'); }
        R(x - 1, y - 9, 2, 3, '#af2c26'); R(x - 1, y - 9, 1, 1, '#ff9f6a');
      }
      if (last && (h.you ? !last.hid : last.hid === h.id)) {
        R(x + 11, y + 33, 2, 4, '#a02d22'); R(x + 14, y + 33, 2, 3, '#d44d30');
        E.wreath(x + 13, y + 30, '#314b2d');
        for (const d of [-1, 1]) for (let q = 0; q < 4; q++) R(x + 12 + d * (q === 0 || q === 3 ? 2 : 4), y + 26 + q * 2, 2, 2, q % 2 ? '#739c43' : '#b2c76b');
      }
      if (h.called) {
        R(x + 10, y - 2, 3, 13, '#544536'); R(x + 10, y - 2, 2, 12, '#a3b4cd'); R(x + 10, y - 2, 1, 12, '#fff7db');
        R(x + 7, y - 4, 8, 2, '#683b24'); R(x + 7, y - 4, 8, 1, '#ffcb60'); R(x + 10, y - 9, 2, 5, '#3a2a1c'); R(x + 9, y - 10, 4, 2, '#ffcb60');
      }
    });
    for (const x of [227, 351, 475]) tavernLamp(E, x, 26, true);
    // the talk of the town, pinned up by the hearth
    { const news = Math.min(6, (G.rivalNews || []).length);
      R(495, 99, 38, 32, '#33241a'); R(497, 101, 34, 28, '#8a6a3a'); R(497, 101, 34, 1, '#a8834a'); for (let q = 0; q < 3; q++) R(497, 108 + q * 7, 34, 1, 'rgba(0,0,0,.1)');
      for (let i = 0; i < news; i++) { const nx = 500 + (i % 3) * 10, ny = 104 + Math.floor(i / 3) * 12; R(nx + 1, ny + 1, 8, 9, 'rgba(0,0,0,.2)'); R(nx, ny, 8, 9, i % 2 ? '#f1ead8' : '#e6dcc0'); R(nx + 1, ny + 2, 5, 1, '#6b573c'); R(nx + 1, ny + 4, 6, 1, '#6b573c'); R(nx + 1, ny + 6, 4, 1, '#6b573c'); R(nx + 3, ny - 1, 2, 2, '#a02d22'); }
      E.sign(514, 96, news ? $t('places.PLACE_SCENES.rivals.town_talk') : $t('places.PLACE_SCENES.rivals.no_news')); }
    // the hearth at the end of the room: stone, and a hood of plaster over it gone dark with the smoke, with the swords
    // the house is named for crossed on it; a pot on its chain over the fire, and what is kept on the mantel
    R(546, 10, 44, 86, '#8c7050'); E.brick(546, 10, 44, 86, 'rgba(50,28,10,.3)'); R(546, 10, 1, 86, '#a88c62'); R(546, 10, 44, 86, 'rgba(20,10,4,.12)');
    for (let q = 0; q < 6; q++) R(550 + q * 3, 84 - q * 12, 40 - q * 3, 12, 'rgba(20,10,4,.07)');      // the smoke that has gone up the face of it
    for (let k = 0; k < 12; k++) { R(557 + k * 2, 61 - k * 2, 2, 2, '#d0d6da'); R(579 - k * 2, 61 - k * 2, 2, 2, '#b4bbc1'); R(557 + k * 2, 61 - k * 2, 1, 1, '#f4f7f9'); }
    R(555, 62, 4, 3, '#c9a24a'); R(553, 65, 3, 3, '#6b4526'); R(551, 68, 2, 2, '#c9a24a'); R(579, 62, 4, 3, '#c9a24a'); R(582, 65, 3, 3, '#6b4526'); R(585, 68, 2, 2, '#c9a24a');
    R(540, 96, 50, 5, '#4a3520'); R(540, 96, 50, 1, '#644a2c'); R(540, 101, 50, 2, 'rgba(0,0,0,.25)');
    R(548, 91, 4, 5, '#d8cdb6'); R(548, 91, 4, 1, '#f1ead8'); R(555, 88, 5, 8, '#8a5028'); R(556, 86, 3, 2, '#8a5028'); R(555, 88, 1, 8, '#a8683a'); R(566, 92, 7, 4, '#8f8f84'); R(566, 92, 7, 1, '#b3b3a6'); R(578, 90, 3, 6, '#c9a24a'); R(577, 89, 5, 1, '#e0bc5c');
    R(542, 103, 48, 39, '#6e6258'); R(542, 103, 48, 1, '#8a7d70'); R(542, 103, 1, 39, '#85786c'); for (let q = 0; q < 4; q++) { R(542, 112 + q * 9, 8, 1, '#554a42'); R(586, 108 + q * 9, 4, 1, '#554a42'); } R(546, 104, 44, 4, '#7a6e62'); for (let q = 0; q < 5; q++) R(554 + q * 8, 104, 1, 4, '#554a42');
    R(550, 108, 36, 34, '#150e0a'); R(550, 108, 36, 2, '#2a201a'); R(550, 108, 2, 34, '#241a14');
    for (let q = 0; q < 4; q++) R(552, 112 + q * 6, 32, 6, `rgba(255,110,40,${((0.09 + q * 0.07) * flick).toFixed(3)})`);      // its light on the back of the hearth
    R(554, 136, 28, 4, '#3a2a1c'); R(556, 134, 12, 3, '#4a3520'); R(568, 135, 12, 3, '#33241a'); R(554, 139, 28, 1, '#7a2414'); for (let i = 0; i < 7; i++) R(555 + i * 4, 137 + (i % 2), 2, 1, (i + Math.floor(T * 4)) % 3 ? '#ff8a3a' : '#ffd65a');
    for (let i = 0; i < 4; i++) E.flame(557 + i * 7, 136, 8 + ((i * 5 + Math.floor(T * 6)) % 5));
    R(568, 108, 1, 6, '#6a645c'); R(567, 110, 3, 1, '#6a645c'); R(561, 116, 14, 8, '#34302c'); R(560, 114, 16, 2, '#5a544e'); R(560, 114, 16, 1, '#7a746c'); R(562, 124, 12, 1, '#26221f'); R(561, 116, 2, 8, '#4a4540'); R(562, 122, 12, 2, `rgba(255,140,60,${(0.55 * flick).toFixed(2)})`);
    R(542, 103, 2, 39, `rgba(255,150,70,${(0.12 * flick).toFixed(3)})`);
    E.floor(142, '#6e4a30', '#573924', 'flags');
    for (let i = 0; i < 70; i++) R((i * 89 + 13) % 586, 146 + (i * 37) % 42, 2 + (i % 3), 1, i % 4 ? 'rgba(222,196,120,.3)' : 'rgba(40,20,8,.2)');      // straw trodden about,
    for (let i = 0; i < 5; i++) { const x = 60 + (i * 173) % 470, y = 150 + (i * 31) % 34; R(x, y, 9 + (i % 3) * 3, 2, 'rgba(90,24,20,.16)'); R(x + 2, y + 2, 6, 1, 'rgba(90,24,20,.12)'); }      // and what has been spilt
    // the cat, asleep in the warm, and the logs for the night
    E.animal('cat', 556, 153, 1, { c: '#4a443e', seed: 7, lie: true, open: true });
    E.stands(158); R(571, 157, 19, 2, 'rgba(0,0,0,.2)'); for (const [x, y] of [[572, 152], [578, 152], [584, 152], [575, 146], [581, 146]]) { R(x + 1, y, 4, 6, '#6b4f2c'); R(x, y + 1, 6, 4, '#6b4f2c'); R(x + 1, y + 1, 4, 4, '#c9a468'); R(x + 2, y + 2, 2, 2, '#a8834a'); } E.stands();
    // somebody of the town at the counter with his cup, and the stools nobody is on
    E.P(66, 154, 1, Object.assign({}, townsman(2), tavernCup(Math.sin(T * 0.9 + 1))));
    for (const x of [140, 158]) { E.stands(160); R(x - 6, 159, 12, 2, 'rgba(0,0,0,.18)'); R(x - 5, 150, 10, 2, '#6b4f2c'); R(x - 5, 150, 10, 1, '#8a6a3a'); R(x - 4, 152, 2, 8, '#4a3520'); R(x + 2, 152, 2, 8, '#4a3520'); E.stands(); }
    // tables, with men of the other houses drinking at them: two to a table, a jug between them
    G.houses.slice(0, 3).forEach((H, i) => {
      const x = 232 + i * 92, c = houseDef(H.id).col;
      R(x - 22, 165, 44, 2, 'rgba(0,0,0,.2)');
      E.P(x - 26, 166, 1, Object.assign({ sit: true, tunic: c, hair: '#2a1c14', skin: TOWN_SKINS[i % 4] }, tavernCup(Math.sin(T * 1.3 + i * 2), true)));
      E.P(x + 26, 166, -1, Object.assign({ sit: true, tunic: mixHex(c, '#000000', 0.2), hair: '#6a4a2a', skin: TOWN_SKINS[(i + 1) % 4] }, tavernCup(Math.sin(T * 1.1 + i * 3 + 2), true)));
      E.stands(166); tavernTable(R, x, 149); tavernMeal(R, x, c, i); E.stands();
    });
    // the man who keeps the book, at a table of his own under the town's talk, with his tablet, his scales and his strongbox
    { const tv = G.tavern || {}, bet = tv.bet, x = 500, write = Math.sin(T * 5) > 0 ? 1 : 0;
      yardHits.push({ x0: 478, y0: 130, x1: 534, y1: 190, tavern: 'book' });
      R(x - 22, 165, 44, 2, 'rgba(0,0,0,.2)');
      E.P(x + 26, 166, -1, { sit: true, tunic: '#4a5a6a', hair: '#8a8478', skin: TOWN_SKINS[2], hand: [12 + write, -19], cup: false });
      E.stands(166); tavernTable(R, x, 149);
      R(x - 18, 142, 11, 7, '#5e4426'); R(x - 18, 142, 11, 1, '#8a6a3a'); R(x - 18, 145, 11, 1, '#3a3532'); R(x - 14, 144, 3, 3, '#c9a21e');                    // the strongbox
      R(x - 2, 141, 1, 8, '#6f5222'); R(x - 6, 141, 9, 1, '#a8803a'); R(x - 6, 142, 1, 3, '#6f5222'); R(x + 2, 142, 1, 3, '#6f5222'); R(x - 8, 145, 5, 1, '#c9a24a'); R(x, 145, 5, 1, '#c9a24a');      // the scales
      R(x + 6, 147, 9, 2, '#3a2818'); R(x + 7, 147, 7, 1, '#e8dcc0'); R(x + 8, 147, 4, 1, '#6b573c');                                                              // the tablet
      if (bet) for (let k = 0; k < 4; k++) R(x - 5 + k * 3, 147 - (k % 2), 2, 2, '#e8b545');                                                                       // your money on the table
      E.stands();
      E.sign(504, 178, bet ? $t('places.PLACE_SCENES.rivals.your_stake_is_down') : $t('places.PLACE_SCENES.rivals.the_book'), !!bet);
      // your own men, the night they are stood one
      if (tv.nightDay === G.day) { const up = Math.sin(T * 1.7);
        E.P(84, 170, 1, Object.assign({ tunic: '#c23b2e', hair: '#2a1c14', skin: TOWN_SKINS[1] }, tavernCup(up))); E.P(112, 170, -1, Object.assign({ tunic: '#a8261c', hair: '#6a4a2a', skin: TOWN_SKINS[3] }, tavernCup(-up)));
        E.sign(86, 186, $t('places.PLACE_SCENES.rivals.your_men_at_liberty'), true); } }
    E.stands(178); E.barrel(24, 176); E.barrel(38, 178); E.barrel(31, 164); E.stands();      // barrels by the door (two on the floor and one on top of them: one thing, with the foot of the nearer)
    // a game of dice in the corner: the two who are at it, what is staked, and the dice as they fall
    yardHits.push({ x0: 130, y0: 148, x1: 200, y1: 192, tavern: 'dice' });
    { const x = 165, roll = Math.floor(T * 1.5) % 3, t = (T * 1.5) % 1, cast = t < 0.42;
      R(x - 22, 184, 44, 2, 'rgba(0,0,0,.2)');
      E.P(x - 26, 185, 1, Object.assign({ sit: true }, townsman(4), { hand: cast ? [10, -24] : [11, -19], cup: false })); E.P(x + 26, 185, -1, Object.assign({ sit: true }, townsman(7)));
      E.stands(185); tavernTable(R, x, 168);
      // Two lips on the tray. The dice land apart, one on each side of the middle.
      R(x - 9, 165, 1, 3, '#b37e3a'); R(x + 8, 165, 1, 3, '#b37e3a');
      for (const d of [-1, 1]) {
        const u = x + d * (4 + roll) - 2, v = 165 - (cast ? Math.round((4 + d) * Math.sin(Math.PI * t / 0.42)) : 0);
        const die = () => {
          R(u, v, 4, 3, '#fff2cc'); R(u, v + 2, 4, 1, '#c0aa86'); R(u, v, 1, 1, '#3f201c'); R(u + 3, v + 1, 1, 1, '#3f201c');
          if (roll + d > 0) R(u + 2, v, 1, 1, '#3f201c');
        };
        if (cast) E.air(die); else die();
      }
      for (let k = 0; k < 3; k++) R(x - 14 + k * 2, 167 - (k % 2), 2, 1, '#e8b545'); E.stands(); }
    E.visit(211, 182, { tunic: '#b06a8a', hair: '#3a2a1c', skin: '#d9a57c', apron: '#e8dcc0', long: true }, townWine);      // the girl who carries the wine
    for (let i = 0; i < 4; i++) { const p = (T * 0.012 + i / 4) % 1; R(-80 + p * 720, 13 + i * 5, 70, 2, `rgba(226,214,190,${(0.07 * Math.sin(p * Math.PI)).toFixed(3)})`); }      // the smoke of the lamps and the hearth, hanging under the joists
  } },

  // ---- your own house: the court, and the household you have hired ----
  facilities: { lit: true, draw(E) {
    const { R, T } = E, st = G.staff, dark = E.night > 0.4, sunlit = E.sky.sun && E.night < 0.3 && !(E.wx.over > 0.6), gust = E.wx.gust || 0;
    const WALL = '#e8dcc0', STONE = '#cfc3a4', SOCLE = '#a4573f', BLIND = '#4f7f78';
    // the garden wall to either side of the house, tiled along its top; the gate of the court in it on the left, under a
    // stone pine that stands in the garden behind
    R(25, 56, 3, 42, '#5e4426'); R(25, 56, 1, 42, '#7a5a34'); R(22, 62, 4, 2, '#5e4426'); R(28, 66, 5, 2, '#5e4426');
    [9, 15, 20, 23, 24, 24, 22, 19, 14, 8].forEach((w, q) => { const y = 38 + q * 2, sway = Math.round(gust * (10 - q) * 0.3 * Math.sin(T * 2.1 + q)); R(26 - w + sway, y, w * 2, 2, q % 2 ? '#35543a' : '#3f6244'); R(26 - w + sway, y, Math.max(2, w >> 1), 1, '#527a56'); if (q > 5) R(26 + sway + (w >> 2), y, w >> 1, 2, '#294430'); });
    for (const x of [0, 540]) { R(x, 98, 50, 26, '#ddd0b0'); E.brick(x, 98, 50, 26, 'rgba(60,40,14,.13)'); R(x, 94, 50, 4, '#b5522e'); R(x, 94, 50, 1, '#d87650'); for (let q = 2; q < 50; q += 6) R(x + q, 95, 1, 3, '#963f22'); R(x, 98, 50, 1, 'rgba(0,0,0,.2)'); }
    R(7, 99, 30, 25, STONE); R(7, 99, 30, 1, '#e6dcc2'); R(10, 102, 24, 22, '#241812'); R(12, 100, 20, 2, '#241812'); R(10, 102, 11, 22, '#6e4827'); R(10, 102, 1, 22, '#87592f'); for (let q = 0; q < 3; q++) R(13 + q * 3, 104, 1, 18, '#553619'); R(10, 108, 11, 1, '#3a3532'); R(10, 118, 11, 1, '#3a3532'); R(32, 102, 2, 22, '#553619');
    // the house: a wing to either side, one floor high under its tiles, the foot of the wall painted red as the town
    // paints it; windows with their shutters folded back and bars across, lit after dark
    R(50, 62, 490, 62, WALL); for (let i = 0; i < 40; i++) R(54 + (i * 131) % 478, 66 + (i * 47) % 38, 8 + (i % 4) * 6, 2 + (i % 3), i % 2 ? 'rgba(255,248,230,.14)' : 'rgba(120,90,40,.06)');
    R(50, 108, 490, 16, SOCLE); R(50, 108, 490, 1, shade(SOCLE, 1.22)); R(50, 121, 490, 3, shade(SOCLE, 0.78)); for (let i = 0; i < 30; i++) R(52 + (i * 97) % 480, 110 + (i * 29) % 11, 5 + (i % 4) * 4, 1, i % 3 ? 'rgba(60,20,10,.14)' : 'rgba(255,220,190,.1)');
    R(50, 62, 5, 62, STONE); R(50, 62, 1, 62, '#e6dcc2'); R(535, 62, 5, 62, STONE); R(539, 62, 1, 62, '#ada083'); for (let q = 0; q < 8; q++) { R(50, 68 + q * 8, 5, 1, '#ada083'); R(535, 64 + q * 8, 5, 1, '#ada083'); }
    villaRoof(E, 42, 50, 178); villaRoof(E, 370, 50, 178); R(50, 64, 490, 3, 'rgba(40,24,8,.2)');
    [76, 130, 184, 392, 446, 500].forEach((x, i) => { const lit = dark && i % 3 !== 1;
      R(x - 2, 72, 18, 24, STONE); R(x - 2, 72, 18, 1, '#e6dcc2'); R(x - 3, 95, 20, 2, '#ddd2b6'); R(x - 3, 97, 20, 1, 'rgba(0,0,0,.18)');
      R(x, 74, 14, 20, lit ? '#f0c060' : '#2e2118'); if (lit) { R(x + 2, 76, 10, 16, '#ffdf8a'); E.glow(x + 7, 84, 17); } else R(x, 74, 14, 3, 'rgba(0,0,0,.3)');
      R(x + 4, 74, 1, 20, '#2a1c14'); R(x + 9, 74, 1, 20, '#2a1c14'); R(x, 80, 14, 1, '#2a1c14'); R(x, 87, 14, 1, '#2a1c14');
      for (const sx of [x - 8, x + 16]) { R(sx, 74, 6, 20, BLIND); R(sx, 74, 1, 20, shade(BLIND, 1.25)); R(sx + 5, 74, 1, 20, shade(BLIND, 0.7)); for (let q = 0; q < 6; q++) R(sx + 1, 76 + q * 3, 4, 1, shade(BLIND, 0.78)); } });
    // Linen on the line by the hall, and bunches of herbs drying under the kitchen eaves.
    if (!dark && E.wx.rain < 0.1 && E.season !== 3) {
      R(96, 82, 80, 1, '#92673f');
      for (const x of [102, 156]) {
        const sw = sceneSwing(T, x, gust, 0.21), lay = (u, v, w, h, c) => sceneCloth(E.ctx(), x + u, 82 + v, w, h, c, sw, 82);
        lay(0, 0, 17, 20, '#fff2cf'); lay(13, 0, 4, 20, '#dbcbab'); lay(2, 1, 2, 19, '#ece1c9'); lay(0, 16, 17, 2, '#aa543d');
        for (const a of [2, 12]) R(x + a, 80, 2, 4, '#8c5933');
      }
    }
    for (const x of [419, 427, 474, 483]) {
      const y = 76 + x % 5, leaf = x % 2 ? '#a8442b' : '#636b37';
      R(x, 65, 1, y - 65, '#885c34'); R(x - 1, y - 2, 3, 2, '#c69255');
      for (let i = -1; i <= 1; i++) { R(x + 2 * i - 1, y + 3 - Math.abs(i), 2, 6, leaf); R(x + i - 1, y, 2, 4, leaf); R(x + i * 2 - 1, y + 3, 1, 3, shade(leaf, 1.35)); }
    }
    // The gallery over the porch stands a storey higher than the two wings.
    R(218, 32, 154, 92, WALL); R(218, 32, 3, 92, '#f4ecd8'); R(369, 32, 3, 92, '#c9b890'); for (let q = 0; q < 11; q++) { R(218, 38 + q * 8, 5, 1, '#c9b890'); R(367, 34 + q * 8, 5, 1, '#b5aa94'); }
    R(218, 108, 154, 16, SOCLE); R(218, 108, 154, 1, shade(SOCLE, 1.22)); R(218, 121, 154, 3, shade(SOCLE, 0.78));
    villaRoof(E, 212, 20, 166); R(216, 33, 158, 2, STONE); R(216, 33, 158, 1, '#e6dcc2'); R(218, 35, 154, 2, 'rgba(40,24,8,.2)');
    villaGallery(E, dark);
    R(233, 59, 125, 3, '#ddd2b6'); R(233, 59, 125, 1, '#f4ecd8'); R(233, 62, 125, 1, 'rgba(0,0,0,.22)'); for (let x = 240; x < 352; x += 12) R(x, 62, 4, 4, '#c9bd9e');
    R(233, 69, 125, 55, 'rgba(40,24,8,.13)');      // (the shade of the gallery on the wall under it)
    // the door: a stone surround under the gallery, and two leaves of oak in it, each of two panels, with a rail of
    // bronze studs across the middle, a ring to each leaf, and a worn step
    R(266, 76, 58, 48, STONE); R(266, 76, 1, 48, '#e6dcc2'); R(323, 76, 1, 48, '#ada083'); R(264, 73, 62, 3, '#ddd2b6'); R(264, 73, 62, 1, '#f4ecd8'); R(264, 76, 62, 1, '#a39679');
    R(270, 79, 50, 45, '#24160d');
    for (const lx of [271, 296]) { R(lx, 80, 23, 44, '#6e4827'); R(lx, 80, 1, 44, '#87592f'); R(lx + 22, 80, 1, 44, '#553619'); R(lx, 80, 23, 2, '#4a2e17');
      for (const py of [85, 105]) { R(lx + 3, py, 17, 14, '#573719'); R(lx + 3, py, 17, 1, '#3c2511'); R(lx + 3, py, 1, 14, '#3c2511'); R(lx + 3, py + 13, 17, 1, '#8a5e33'); R(lx + 19, py, 1, 14, '#8a5e33'); }
      for (let i = 0; i < 4; i++) R(lx + 3 + i * 5, 101, 2, 2, '#d0a648'); }
    R(290, 108, 2, 4, '#d0a648'); R(298, 108, 2, 4, '#d0a648'); R(290, 111, 2, 1, '#8f6e2a'); R(298, 111, 2, 1, '#8f6e2a');
    R(264, 122, 62, 2, '#b3a584'); R(264, 122, 62, 1, '#d2c6a8');
    for (const x of [238, 346]) E.column(x, 73, 47);      // the two columns of the porch: they carry the beam the gallery stands on
    R(233, 66, 125, 3, '#ddd2b6'); R(233, 66, 125, 1, '#f4ecd8'); R(233, 69, 125, 1, 'rgba(0,0,0,.18)');
    // A pair of laurel branches painted on the red plaster inside the porch.
    for (const x of [256, 334]) {
      R(x - 6, 77, 12, 29, '#993e29'); R(x - 5, 78, 10, 27, '#dc9751'); R(x - 4, 79, 8, 25, '#853827'); R(x - 1, 82, 2, 21, '#c58543');
      for (let q = 0; q < 5; q++) for (const d of [-1, 1]) {
        R(x + (d < 0 ? -3 : 1), 83 + q * 4, 2, 2, '#ffdb88'); R(x + (d < 0 ? -2 : 0), 85 + q * 4, 2, 1, '#dba357');
      }
    }
    if (sunlit && sceneLow > 0.15) { const g = 'rgba(255,196,110,' + (0.16 * sceneLow).toFixed(3) + ')'; R(50, 62, 490, 46, g); R(218, 32, 154, 30, g); }      // toward evening the plaster is gold
    E.paving(124, '#d8c9a8', '#c4b490');
    // the court: a walk of mosaic from the door to the pool, and a bed of flowers to either side of the water, edged with box
    E.bare(() => placePanel(E, 'villaCourt', 260, 127, 70, 22, villaMosaic));
    for (const [x, w] of [[208, 36], [346, 28]]) {
      E.shut(x, 151, x + w, 167);
      E.bare(() => {
        const box = seasonHex('#527638', E.season, 0.3);
        R(x, 152, w, 14, '#493d28'); R(x, 151, w, 13, box); R(x + 2, 153, w - 4, 9, '#61462e'); R(x, 151, w, 1, E.season === 3 ? '#e6ecea' : shade(box, 1.4));
        for (let j = 0; j < 2; j++) for (let i = 0; i < (w - 4) / 4; i++) {
          const u = x + 3 + i * 4, v = 155 + 4 * j + (i % 2);
          R(u, v - 2, 1, 3, '#989041');
          if (E.season === 3) { R(u + 1, v, 2, 1, '#b5b7a0'); continue; }
          R(u - 1, v, 4, 1, seasonHex('#73983b', E.season)); R(u + 1, v - 1, 2, 1, seasonHex('#97af50', E.season));
          R(u - 1, v - 3, 3, 2, E.season === 2 ? '#b75123' : ['#e87572', '#f8d262', '#faf4e8', '#ca4551'][(i + j * 2) % 4]); R(u, v - 3, 1, 1, '#fff6d8');
        }
      });
    }
    E.shut(250, 150, 340, 168); R(250, 150, 90, 18, '#c4b8a0'); R(250, 150, 90, 1, '#e6dcc8'); R(250, 166, 90, 2, '#9c907a'); R(250, 150, 1, 18, '#d6ccb4'); R(339, 150, 1, 18, '#a89c84');
    if (E.season === 3) { R(254, 153, 82, 12, '#c6d9e6'); R(254, 153, 82, 1, '#eef5f9'); R(262, 157, 22, 1, '#a9c3d6'); R(283, 158, 9, 1, '#a9c3d6'); R(306, 161, 18, 1, '#a9c3d6'); R(296, 155, 12, 1, '#f6fafc'); R(270, 162, 9, 1, '#f6fafc'); }      // in winter it is frozen over, as the town's pond is: grey ice, a crack or two, and where the light lies on it
    else {
      R(254, 153, 82, 12, '#418599'); R(254, 153, 82, 2, '#285669'); R(254, 162, 82, 3, '#62abaf');
      for (let i = 0; i < 9; i++) R(257 + i * 9, 156 + (i % 3) * 3, 5, 1, '#5299a7');
      E.water(254, 153, 82, 12, { k: 0.5 });
      for (let i = 0; i < 4; i++) R(260 + ((i * 23 + Math.floor(T * 6)) % 70), 156 + (i % 2) * 4, 5, 1, '#d6ecf8');
      if (E.wx.rain > 0.1) {
        for (let i = 0; i < 5; i++) { const rp = (T * 1.6 + i * 0.37) % 1; E.ctx().globalAlpha = 0.7 * (1 - rp); R(Math.round(262 + i * 16 - rp * 4), 155 + (i * 3) % 8, Math.round(2 + rp * 8), 1, '#ecf4fc'); }
        E.ctx().globalAlpha = 1;
      }
    }
    for (let x = 251; x < 338; x += 9) { R(x, 165, 7, 1, '#fff2d4'); R(x + 7, 165, 1, 3, '#91836f'); }
    // A bronze lion spills water into the pool until it freezes.
    E.stands(152); R(291, 140, 8, 12, '#cfc6b0'); R(291, 140, 2, 12, '#e6dfcc'); R(297, 140, 2, 12, '#998568');
    R(289, 139, 12, 2, '#f0e7ce'); R(289, 141, 12, 6, '#734321'); R(291, 140, 8, 9, '#ac7030'); R(292, 141, 6, 6, '#e2a646');
    for (const x of [289, 299]) { R(x, 139, 2, 3, '#a56425'); R(x, 139, 2, 1, '#f0bc62'); R(x, 144, 2, 2, '#bc8536'); }
    R(293, 141, 4, 1, '#ffdb80'); R(292, 143, 2, 1, '#382317'); R(296, 143, 2, 1, '#382317'); R(294, 144, 2, 1, '#784023'); R(293, 146, 4, 3, '#351909'); E.stands();
    if (E.season !== 3) {
      R(294, 149, 2, 9, '#74b8cf');
      for (let q = 0; q < 9; q++) if ((q + Math.floor(T * 10)) % 3) R(294, 149 + q, 1, 1, '#e0f8ff');
      const rp = (T * 1.4) % 1, a = Math.round(3 + rp * 5);
      R(292, 157, 6, 1, '#dbf7ff'); R(295 - a, 159, a * 2, 1, 'rgba(236,244,252,' + (0.8 * (1 - rp)).toFixed(2) + ')');
    }
    // The shrubs in their tubs turn with the year. By winter there is only the fork of the branches.
    for (const x of [70, 150, 440, 520]) {
      E.stands(140); R(x - 8, 139, 17, 2, 'rgba(0,0,0,.16)'); R(x - 7, 132, 14, 8, '#b5623c'); R(x - 8, 131, 16, 2, '#c9764a');
      R(x - 7, 132, 2, 8, '#d58250'); R(x + 4, 133, 3, 7, '#8f4a2c'); R(x - 6, 135, 10, 1, '#e5aa61'); R(x - 6, 138, 10, 1, '#893b24');
      R(x - 6, 130, 12, 2, '#61381f');
      // Keep the flowers by the bench and behind the steward below their shoulders.
      if (x === 150 || x === 440) {
        if (E.season === 3) R(x - 6, 130, 12, 1, '#e8f1f2');
        else {
          R(x - 7, 126, 14, 5, seasonHex('#466134', E.season));
          for (let i = -1; i <= 1; i++) {
            const a = x + i * 5, b = 122 + Math.abs(i) * 2;
            R(a - 2, b + 1, 4, 4, seasonHex('#779341', E.season));
            R(a - 1, b, 3, 2, E.season === 2 ? '#c75e29' : '#f0c65e'); R(a, b, 1, 1, '#fff4cd');
          }
        }
        E.stands(); continue;
      }
      R(x - 1, 117, 2, 14, '#614527'); R(x - 5, 121, 5, 2, '#614527'); R(x - 5, 118, 1, 3, '#614527'); R(x, 124, 5, 1, '#614527'); R(x + 4, 120, 1, 4, '#614527');
      if (E.season === 3) { R(x - 7, 130, 6, 1, '#e8f1f2'); R(x + 1, 130, 6, 1, '#e8f1f2'); }
      else {
        const c = seasonHex('#587638', E.season), hi = shade(c, 1.36);
        R(x - 5, 114, 10, 14, shade(c, 0.7)); R(x - 8, 117, 16, 9, shade(c, 0.7)); R(x - 7, 116, 12, 9, c); R(x - 5, 114, 9, 3, c);
        R(x - 4, 114, 5, 2, hi); R(x - 7, 117, 4, 3, hi); R(x - 5, 120, 3, 1, hi); R(x + 2, 118, 3, 1, hi);
        if (E.season < 2) for (const [a, b] of [[-2, 117], [4, 121], [-5, 123]]) {
          R(x + a - 1, b, 3, 2, E.season ? '#da5657' : '#f3b4a2'); R(x + a, b - 1, 1, 2, '#fff2b8');
        }
      }
      E.stands();
    }
    // The order across the gallery is the order of the posts in the court.
    let n = 0;
    for (const role of Object.keys(VILLA_POSTS)) if (st[role]) {
      const x = VILLA_POSTS[role].x, s = st[role];
      E.P(x, 150 + (n % 2) * 6, x < 295 ? 1 : -1, villaPerson(role, s, T));
      E.sign(role === 'scout' && G.fac.stores >= 3 ? x - 13 : x, n % 2 ? 185 : 174, STAFF_ROLES[role].name.toUpperCase() + ' ' + E.pips(s.skill, 3), s.skill >= 3);
      n++;
    }
    if (!n) E.sign(295, 180, $t('places.PLACE_SCENES.facilities.no_household_hired_yet'));
    // the strongbox by the door: fuller the richer you are, and men waiting for it when you owe
    R(336, 112, 22, 12, '#5e4426'); R(336, 112, 22, 2, '#8a6a3a'); R(336, 117, 22, 1, '#3a3532'); R(346, 116, 2, 3, '#e0aa3e');
    for (let i = 0, c = Math.min(14, Math.floor(Math.max(0, G.denarii) / 120)); i < c; i++) R(338 + (i % 7) * 3, 110 - Math.floor(i / 7) * 2, 2, 2, '#e8b545');
    if (G.denarii < 0) { E.P(366, 126, -1, { tunic: '#3a3a44', hair: '#2a1c14', item: 'scroll' }); E.P(380, 128, -1, { tunic: '#4a3a3a', hair: '#8a8a8a' }); E.sign(372, 86, $t('places.PLACE_SCENES.facilities.the_creditors'), true); }
    E.shade(50, 124, 490);
    for (let i = 0; i < 3; i++) { const q = (T * 0.25 + i / 3) % 1; E.ctx().globalAlpha = 0.4 * (1 - q); R(470 + Math.sin(q * 5 + i) * 3 + q * (8 + gust * 26), 44 - q * (30 - gust * 10), 3 + Math.round(q * 4), 3, '#d8d4cc'); } E.ctx().globalAlpha = 1; R(468, 40, 6, 10, '#8f8a84'); R(468, 40, 1, 10, '#aaa59e'); R(467, 39, 8, 2, '#75706a');      // the kitchen chimney
    // a vine up the corner of the house: in leaf from spring, its grapes in summer and autumn, a bare stem in winter
    for (let q = 0; q < 26; q++) { const vx = 60 + Math.round(Math.sin(q * 0.9) * 3); if (E.season === 3) { R(vx, 122 - q * 2, 1, 2, '#6b4f2c'); continue; } R(vx, 122 - q * 2, 2, 2, seasonHex(q % 3 ? '#4f7a3a' : '#6f8f48', E.season)); if (q % 3 === 1) R(vx + (q % 2 ? 2 : -2), 122 - q * 2, 2, 2, seasonHex('#5d8a44', E.season)); if (q % 5 === 2 && E.season >= 1) R(vx + 2, 121 - q * 2, 2, 2, '#7a2a8a'); }
    // those looking for a place wait along the wall
    { const waiting = (G.hires || []).filter(h => VILLA_POSTS[h.role]), seek = waiting.length;
      E.stands(127); R(108, 122, 60, 3, '#7a5a34'); R(108, 122, 60, 1, '#94703f'); R(112, 125, 2, 5, '#5e4426'); R(162, 125, 2, 5, '#5e4426'); E.stands();      // (its foot is said a little behind its legs: whoever waits there stands before it)
      waiting.slice(0, 4).forEach((h, i) => E.P(118 + i * 14, 128, 1, villaPerson(h.role, h)));
      if (seek) E.visit(97, 156, townsman(12), townRoll);
      E.sign(138, 71, seek ? $t('places.PLACE_SCENES.facilities.seek_seeking_a_place', { seek }) : $t('places.PLACE_SCENES.facilities.the_hall_is_empty'), seek > 0); }
    // the granary at the corner: sacks, then a store on its staddles, then a garden, then a pig
    { const gl = G.fac.stores || 0, x = 546;
      if (!gl) { E.stands(150); for (let q = 0; q < 2; q++) E.sack(x + 8 + q * 10, 150); E.stands(); }
      else {
        E.stands(152, { deep: 26 });      // (it stands against the wall: there is no going behind it)
        for (const px of [x + 2, x + 16, x + 30]) { R(px, 146, 3, 6, '#8f8a84'); R(px - 1, 144, 5, 2, '#b5aa94'); }
        R(x - 2, 124, 40, 21, '#c9a66a'); R(x - 2, 124, 40, 2, '#dcc08a'); for (let q = 0; q < 6; q++) R(x + 2 + q * 6, 126, 1, 19, '#a8864e'); R(x + 13, 130, 10, 15, '#5e4426'); R(x + 13, 130, 1, 15, '#7a5a34'); R(x + 17, 137, 2, 2, '#3a3532');
        if (gl >= 3) E.tiles(x - 6, 114, 48, 10); else { R(x - 6, 116, 48, 8, '#b89a5a'); R(x - 6, 116, 48, 1, '#d0b46e'); for (let q = 0; q < 48; q += 5) R(x - 6 + q, 116, 1, 8, '#9a7e44'); }
        E.stands(152); for (let q = 0; q < gl; q++) E.sack(x - 8 - q * 8, 152); E.stands();
      }
      if (gl >= 2) E.shut(542, 158, 590, 178);      // (nobody walks on the beds)
      if (gl >= 2) for (let r = 0; r < 3; r++) for (let q = 0; q < 6; q++) {
        const u = x - 3 + q * 8, v = 160 + r * 6;
        R(u - 1, v, 7, 3, '#795533'); R(u, v + 2, 6, 1, '#523820');
        if (E.season === 3) { R(u, v, 5, 1, '#d0d8d5'); continue; }
        R(u, v - 1, 5, 2, seasonHex('#4d682e', E.season)); R(u + (q + r) % 2, v - 2, 2, 2, seasonHex('#97ae52', E.season)); R(u + 3, v - 2, 1, 2, seasonHex('#769235', E.season));
        if (E.season === 1 && !((q + r) % 3)) R(u + 2, v, 2, 2, '#c84a2b');
      }
      if (gl >= 3) E.animal('pig', x - 20, 179, 1, { seed: 2, graze: !dark && Math.sin(T * 2.4) > 0.5 });
      E.sign(x + 14, 110, $t('places.PLACE_SCENES.facilities.granary_pips', { pips: E.pips(gl, 3) }), gl >= 3); }
    E.sign(470, 28, $t('places.PLACE_SCENES.facilities.the_table_name', { name: RATIONS[G.ration].name.toUpperCase() }));
    if (G.denarii >= 0) { const net = stipend() - upkeep(); E.sign(412, 108, $t('places.PLACE_SCENES.facilities.v_net_a_week', { v: net >= 0 ? '+' : '', net }), net >= 0); }
    for (const tx of [228, 362]) { R(tx - 1, 106, 3, 8, '#2e2620'); R(tx, 99, 2, 10, '#6b4a28'); R(tx, 99, 1, 10, '#8a6234'); R(tx - 2, 104, 5, 1, '#2e2620'); R(tx - 2, 97, 5, 3, '#3a2e26'); R(tx - 2, 97, 5, 1, '#5a4a3e'); E.lamp(tx + 1, 97, 124); }      // a torch in an iron bracket on the wall to each side of the door, lit at dusk
  } },

  // ---- the record house: shelves that fill as your chronicle grows ----
  chronicle: { indoor: true, floor: 142, draw(E) {
    const { R, T } = E, dark = E.night > 0.6, WOOD = '#6b4f2c', LIGHT = '#8a6a3a', DEEP = '#4a3520', GILT = '#c9a04a', ROLL = '#e2d7b8';
    E.shaft([[440, 54], [510, 54], [452, 188], [350, 188]]); E.shaft([[0, 144], [12, 144], [58, 188], [0, 188]]);
    // the wall: painted green over a black foot, with thin lines of gold round its fields, and a pale band under the
    // beams where the shelves leave it bare
    R(0, 0, 590, 142, '#4c6a5e'); for (let i = 0; i < 46; i++) R((i * 131) % 580, 8 + (i * 47) % 100, 8 + (i % 4) * 7, 2 + (i % 3), i % 2 ? 'rgba(255,255,230,.05)' : 'rgba(0,20,10,.08)');
    R(408, 5, 182, 9, '#d9cfb4'); R(408, 13, 182, 1, '#a39a80'); for (let x = 412; x < 588; x += 12) { R(x, 8, 5, 1, '#a8452e'); R(x + 2, 7, 1, 3, '#a8452e'); R(x + 7, 9, 2, 1, '#4c6a5e'); }
    R(408, 116, 182, 26, '#2b2724'); R(408, 115, 182, 1, GILT); R(408, 139, 182, 3, '#1c1a18'); for (let i = 0; i < 12; i++) R(410 + (i * 53) % 172, 119 + (i * 7) % 18, 6 + (i % 3) * 5, 1, i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(120,150,130,.12)');
    for (const [x0, x1] of [[414, 518], [522, 586]]) { const g = 'rgba(226,190,110,.42)'; R(x0, 19, x1 - x0, 1, g); R(x0, 110, x1 - x0, 1, g); R(x0, 19, 1, 92, g); R(x1 - 1, 19, 1, 92, g); R(x0 + 2, 21, 2, 2, g); R(x1 - 4, 21, 2, 2, g); R(x0 + 2, 107, 2, 2, g); R(x1 - 4, 107, 2, 2, g); }
    R(0, 0, 590, 5, '#33261a'); for (let x = 6; x < 590; x += 22) { R(x, 1, 12, 4, '#4a3828'); R(x, 1, 12, 1, '#5e4832'); } R(0, 5, 590, 1, 'rgba(0,0,0,.35)');
    // the door to the street, at the end of the wall: the day stands in it, or the night, and a column of the porch outside
    { const out = dark ? '#161d36' : E.night > 0.3 ? '#d8a070' : E.wx.over > 0.6 ? '#aab2ba' : '#dfe6dc', ground = dark ? '#0f121c' : E.night > 0.3 ? '#a8754a' : '#c9b990';
      R(0, 36, 14, 106, '#b8ad94'); R(0, 40, 10, 102, out); R(0, 114, 10, 28, ground); R(0, 112, 10, 2, dark ? '#131828' : shade(ground, 1.12)); R(3, 40, 4, 73, dark ? '#2a3048' : '#f4efe2'); R(6, 40, 1, 73, dark ? '#1c2238' : '#c9c2ae'); R(2, 112, 6, 2, dark ? '#2a3048' : '#d8d2c0');
      R(10, 40, 2, 102, '#8f8570'); R(12, 36, 2, 106, '#d6ccb4'); R(0, 36, 14, 2, '#d6ccb4'); R(0, 38, 12, 2, '#8f8570'); }
    archiveShelves(E);
    archiveLine(E);
    archiveLadder(E, dark);
    E.sign(210, 14, $t('places.PLACE_SCENES.chronicle.week_day_wins_won_losses_lost', { day: G.day, wins: G.tally.wins, losses: G.tally.losses }));
    // a column where the shelves end, with a lamp on a bracket
    E.column(400, 12, 127); R(399, 62, 10, 1, '#6b5020'); R(402, 60, 6, 2, GILT); R(402, 60, 6, 1, '#e8c870');
    // the window: an arch of pale stone with a lattice in it, the day in it or the night, the roofs of the town beyond,
    // and a pot of herbs on its sill
    { const sky = E.sky.bands[1], far = c => mixHex(c, sky, dark ? 0.75 : 0.35);
      R(437, 19, 76, 36, '#cfc5aa'); R(440, 18, 70, 1, '#cfc5aa'); R(445, 17, 60, 1, '#cfc5aa'); R(451, 16, 48, 1, '#e6dcc2'); R(437, 19, 2, 36, '#e6dcc2'); R(445, 17, 6, 1, '#e6dcc2'); R(440, 18, 5, 1, '#e6dcc2'); R(511, 19, 2, 36, '#a89e84'); R(472, 15, 6, 5, '#e6dcc2'); R(472, 19, 6, 1, '#a89e84');
      R(440, 22, 70, 32, sky); R(443, 21, 64, 1, sky); R(448, 20, 54, 1, sky); R(454, 19, 18, 1, sky); R(478, 19, 18, 1, sky);
      R(440, 50, 70, 4, far('#7e9a6b')); R(440, 46, 30, 8, far('#b5522e')); R(440, 46, 30, 1, far('#d87650')); R(446, 42, 14, 4, far('#d8cdb6')); R(446, 41, 14, 1, far('#b5522e')); for (const [cx, h] of [[488, 20], [497, 14]]) { R(cx, 54 - h, 5, h, far('#2f4a33')); R(cx + 1, 51 - h, 3, 3, far('#2f4a33')); }
      if (dark) { R(452, 22, 1, 1, '#e8e8f0'); R(481, 18, 1, 1, '#e8e8f0'); R(500, 29, 1, 1, '#c8c8d8'); R(466, 32, 1, 1, '#c8c8d8'); }
      R(440, 22, 2, 32, 'rgba(0,0,0,.25)'); R(443, 21, 64, 1, 'rgba(0,0,0,.2)');
      R(474, 20, 2, 34, '#5e4c3a'); R(440, 36, 70, 2, '#5e4c3a'); R(457, 20, 1, 34, '#5e4c3a'); R(492, 20, 1, 34, '#5e4c3a'); R(440, 45, 70, 1, '#5e4c3a'); R(440, 28, 70, 1, '#5e4c3a');
      R(445, 49, 7, 5, '#b5623c'); R(445, 49, 2, 5, '#c9764a'); R(444, 48, 9, 1, '#c9764a'); R(444, 43, 9, 5, '#4f7a3a'); R(446, 41, 5, 2, '#5d8a44'); R(444, 44, 2, 2, '#6f9a52');
      R(434, 54, 82, 3, '#ddd3b8'); R(434, 54, 82, 1, '#f0e8d0'); R(436, 57, 78, 1, 'rgba(0,0,0,.25)'); }
    // Each of the last nine has a lidded urn with two handles and a fillet. The shelf ends short of
    // the board of crowns, so even the ninth is visible.
    R(416, 71, 108, 3, WOOD); R(416, 71, 108, 1, LIGHT); R(416, 74, 108, 1, 'rgba(0,0,0,.3)');
    for (const x of [420, 469, 518]) { R(x, 74, 3, 4, DEEP); R(x, 78, 2, 2, DEEP); R(x, 74, 2, 1, GILT); }
    G.fallen.slice(-9).forEach((f, i) => {
      const x = 422 + i * 12, c = i % 2 ? '#504247' : '#384456', hi = i % 2 ? '#94614b' : '#74868c';
      for (const u of [x - 5, x + 3]) { R(u, 62, 3, 4, '#c59754'); R(u + 1, 63, 1, 2, '#43322c'); }
      R(x - 2, 61, 5, 10, c); R(x - 3, 63, 7, 5, c); R(x - 2, 63, 2, 5, hi); R(x + 2, 64, 2, 3, '#282733');
      R(x - 3, 60, 7, 2, hi); R(x - 1, 58, 3, 2, GILT); R(x - 3, 61, 7, 1, '#e4b966');
      R(x - 3, 65, 7, 1, GILT); R(x, 65, 1, 3, '#f1d596'); R(x - 3, 70, 7, 1, '#312622');
    });
    if (G.fallen.length) E.sign(476, 84, $t('places.PLACE_SCENES.chronicle.length_fallen', { length: G.fallen.length }));
    { const mine = (G.laurels || []).filter(x => !x.hid).length; for (let i = 0; i < Math.min(4, mine); i++) archiveWreath(R, 423 + i * 11, 96, '#a8c860'); if (mine) E.sign(440, 110, $t('places.PLACE_SCENES.chronicle.mine_laurel_v', { mine, v: mine === 1 ? '' : 'S' }), true); }      // the laurels your men have taken
    // on the far wall a map of the province, coloured in as far as you have walked it: the sea down one side of it, the
    // town a red dot, and the country green outward from there
    // This picture also appears in the guides. Reading them before the first expedition must not create a map.
    { const seen = mapOf().fog && typeof wildExplored === 'function' ? wildExplored() : 0;
      R(524, 92, 56, 42, DEEP); R(524, 92, 56, 1, LIGHT); R(524, 92, 1, 42, LIGHT); R(527, 95, 50, 36, '#d7c59c'); R(527, 95, 50, 1, '#e8dab4'); for (const [cx, cy] of [[524, 92], [578, 92], [524, 132], [578, 132]]) R(cx, cy, 2, 2, GILT);
      for (let y = 0; y < 36; y++) { const w = 7 + Math.round(Math.sin(y * 0.5) * 2 + Math.sin(y * 0.21 + 1) * 3); R(527, 95 + y, w, 1, '#8fb4c4'); R(527 + w, 95 + y, 1, 1, '#f1e8cc'); }
      for (let i = 0; i < 60; i++) { const a = i * 2.4, r = Math.sqrt(i + 0.5) * 3.4, mx = Math.round(550 + Math.cos(a) * r * 1.25), my = Math.round(112 + Math.sin(a) * r * 0.85); if (mx < 540 || mx > 573 || my < 96 || my > 127) continue; if (i / 60 < seen) R(mx, my, 4, 3, i % 3 ? '#7e9a4b' : '#5d7f3f'); else R(mx + 1, my + 1, 1, 1, 'rgba(90,70,40,.3)'); }
      for (let q = 0; q < 9; q++) R(540 + q * 3, 122 - Math.round(Math.sin(q * 0.7) * 2) - (q >> 1), 3, 1, '#8fb4c4');
      for (const [hx, hy] of [[566, 100], [560, 104], [570, 107]]) { R(hx, hy, 3, 2, '#a08a5c'); R(hx + 1, hy - 1, 1, 1, '#a08a5c'); }
      R(549, 111, 3, 3, '#a02d22'); R(550, 110, 1, 1, '#a02d22');
      E.sign(552, 88, $t('places.PLACE_SCENES.chronicle.the_province_v', { v: Math.round(seen * 100) })); }
    // the festival crowns of the house, hung on a board over the map
    { const n = typeof trophies === 'function' ? trophies() : 0;
      R(524, 77, 56, 2, WOOD); R(524, 77, 56, 1, LIGHT); if (n) { R(524, 55, 56, 22, '#33241a'); R(524, 55, 56, 1, LIGHT); R(524, 55, 1, 22, LIGHT); }
      for (let i = 0; i < Math.min(10, n); i++) archiveWreath(R, 530 + (i % 5) * 11, 61 + Math.floor(i / 5) * 10, i % 2 ? '#8ab04a' : '#a8c860');
      if (n) E.sign(552, 51, $t('places.PLACE_SCENES.arena.festival_crowns_n', { n }), true); }
    if (G.won) { for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + 0.26; R(Math.round(497 + Math.cos(a) * 9) - 2, Math.round(99 + Math.sin(a) * 9) - 1, 4, 3, k % 2 ? '#8ab04a' : '#b8d070'); } R(494, 108, 6, 2, '#e8b545'); R(493, 110, 2, 4, '#a02d22'); R(499, 110, 2, 4, '#a02d22'); }      // the laurel, if you have won it
    E.floor(142, '#806a50', '#665038', 'tiles');
    // a rug under the keeper's table
    E.bare(() => { R(404, 152, 126, 24, '#7a2a2a'); R(404, 152, 126, 1, '#e8b545'); R(404, 175, 126, 1, '#e8b545'); R(406, 154, 122, 1, '#5a1c1c'); R(406, 173, 122, 1, '#5a1c1c'); for (let x = 412; x < 524; x += 12) { R(x, 163, 6, 2, '#c9a21e'); R(x + 2, 161, 2, 6, '#c9a21e'); R(x + 6, 157, 2, 2, '#d9cfb4'); R(x + 6, 169, 2, 2, '#d9cfb4'); } for (let y = 153; y < 176; y += 2) { R(402, y, 2, 1, '#d9cfb4'); R(530, y, 2, 1, '#d9cfb4'); } });
    // The dark rim of each bronze lamp stands out even against a full shelf of papyrus.
    for (const x of [92, 250]) {
      E.stands(152); R(x - 5, 151, 12, 2, 'rgba(0,0,0,.2)'); R(x - 4, 150, 10, 2, '#6b5020'); R(x - 2, 148, 6, 2, '#bc8636');
      R(x - 1, 92, 4, 56, '#452b17'); R(x, 92, 2, 56, '#986221'); R(x, 92, 1, 56, '#daa044');
      for (const y of [104, 122, 138]) { R(x - 2, y, 6, 3, '#4e301d'); R(x - 1, y, 4, 2, GILT); R(x - 1, y, 4, 1, '#ffe5a1'); }
      R(x - 3, 90, 8, 4, '#4e311e'); R(x - 5, 88, 12, 3, '#382118'); R(x - 4, 88, 10, 2, '#ba762e'); R(x - 4, 88, 9, 1, '#ffe396');
      R(x - 2, 90, 6, 2, '#9e682b'); R(x - 2, 90, 2, 2, '#efb449'); R(x - 1, 86, 4, 2, '#794525'); E.stands(); E.lamp(x + 1, 87, 152);
    }
    archiveKeeper(E);
    // the champion's cup on a block of stone, while a man of yours holds the title
    if (typeof titleYours === 'function' && titleYours()) {
      E.stands(164); R(538, 163, 16, 2, 'rgba(0,0,0,.2)'); R(540, 150, 12, 14, '#b8ad94'); R(540, 150, 2, 14, '#d6ccb4'); R(550, 150, 2, 14, '#8f8570');
      R(538, 148, 16, 3, '#d6ccb4'); R(538, 150, 16, 1, '#a39a80'); R(539, 162, 14, 2, '#a39a80'); R(542, 153, 8, 6, '#7c6139'); R(543, 154, 6, 1, '#e0b352'); R(544, 156, 4, 1, '#d1ae6a');
      for (const x of [538, 550]) { R(x, 138, 4, 1, '#ffd769'); R(x, 142, 4, 1, '#bd8030'); R(x === 538 ? x : x + 3, 139, 1, 3, '#e7aa42'); }
      R(541, 137, 10, 6, '#e8b545'); R(541, 137, 10, 1, '#fff0b0'); R(548, 138, 3, 5, '#b6832c'); R(542, 138, 2, 4, '#ffdf73');
      R(543, 143, 6, 2, '#db9c2a'); R(545, 139, 2, 3, '#aa3521'); R(545, 145, 2, 3, '#e8b545'); R(542, 147, 8, 1, '#ffdc69');
      E.stands();
      // At the foot of the rug the champion's name stays clear of the way out.
      E.sign(456, 184, $t('places.PLACE_SCENES.chronicle.the_title_name', { name: G.title.name.toUpperCase() }), true);
    }
    // a box of rolls by the table, and the keeper's cat asleep where the sun falls on the floor
    { const x = 404; E.stands(166); R(x - 6, 165, 13, 2, 'rgba(0,0,0,.2)'); for (const [dx, dy] of [[-4, 0], [0, -2], [3, 1]]) { R(x + dx, 148 + dy, 3, 6 - dy, ROLL); R(x + dx, 148 + dy, 3, 1, '#fbf6e6'); R(x + dx + 1, 149 + dy, 1, 1, WOOD); } R(x - 5, 153, 11, 13, '#7a4a2a'); R(x - 5, 153, 2, 13, '#94603a'); R(x + 4, 153, 2, 13, '#5a341c'); R(x - 5, 156, 11, 1, GILT); R(x - 5, 163, 11, 1, GILT); E.stands(); }
    E.animal('cat', 374, 178, 1, { c: '#c98a4a', seed: 8, lie: true, open: true });
    // dust in the light of the window, by day
    if (E.night < 0.5 && !(E.wx.over > 0.6)) for (let i = 0; i < 14; i++) { const q = (T * 0.03 + i * 0.0714) % 1, y = 60 + q * 122, x = 475 - (y - 54) * 0.55 + Math.sin(T * 0.4 + i * 2.1) * (14 + (i % 5) * 4); R(Math.round(x), Math.round(y), 1, 1, 'rgba(255,244,214,' + (0.55 * Math.sin(q * Math.PI)).toFixed(2) + ')'); }
    if ((G.bestStreak || 0) >= 3) E.sign(322, 136, $t('places.PLACE_SCENES.chronicle.longest_run_of_victories', { bestStreak: G.bestStreak }));
    if (G.log.length) E.visit(500, 170, townsman(11), townRoll);
    E.lamp(404, 59);
  } },
};
