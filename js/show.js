'use strict';
// The life of the arena around the fight: spectators who stand, wave, throw things and vote on a
// fallen man; the editor of the games in his box, who gives the verdict; banners in the wind; dust,
// heat haze, and blood that soaks into the sand. Everything here is for show. It reads the battle
// and never changes it, and it keeps its own state on B.show, stepped from the drawing code.
// Coordinates are sprite pixels (428x240), the same as the backdrop.

const SHOW_GIFTS = {
  petal: ['#e06a8a', '#f2ecd8', '#e8b545', '#d94a3a', '#f0c0d0'],
  scrap: ['#6f9a3a', '#8ab04a', '#c9a763', '#7a5a2a'],
  palm: ['#5a9a3a', '#8fc35a'], coin: ['#e8b545', '#fff0b0'],
};

function showInit(B) {
  const S = B.show = { t: B.clock, exc: B.exc, thrown: [], litter: [], puffs: [], motes: [], bored: 0, nextThrow: 0, steps: {}, fell: {}, at: {}, tracks: [], fill: 0, rings: [] };
  // Each of them has a side: the red's people sit mostly under the red banner and the blue's under the blue, with some who
  // have come only for the show. One in five has brought a cloth in his side's colour, and each side has its flags.
  B.crowd.forEach((p, i) => {
    p.h = (i * 0.61803) % 1; p.stand = 0; p.slump = 0;
    const r = (i * 0.754877) % 1, red = clamp(0.8 - p.x / 428 * 0.6, 0.2, 0.8);
    p.side = r < 0.12 ? -1 : (r - 0.12) / 0.88 < red ? 0 : 1;
    p.fan = p.side >= 0 && i % 5 === 0 ? p.side : -1;
    p.cloth = p.fan >= 0 ? B.col[p.fan] : null;
  });
  S.joy = [0, 0]; S.logN = 0; S.shouts = []; S.hot = 0; S.wave = null; S.wasIntro = B.intro > 0; S.said = {};
  S.lamps = B.crowd.filter((p, i) => i % (B.crowdWx && (B.crowdWx.rain || B.crowdWx.snow) ? 30 : 15) === 6);      // those who have brought a lamp for the dark: fewer where the weather would put it out
  S.flags = [0, 1].flatMap(side => B.crowd.filter(p => p.side === side && p.y >= 31 && p.y <= 49 && (side ? p.x > 250 : p.x < 178)).filter((p, i) => i % 23 === 7).slice(0, 3).map(p => ({ p, side })));
  // and there are men working the stairs with trays: wine, sausage, cushions
  // the men with trays, one to a stair (man: the figure each is painted as, one of the crowd on his feet)
  S.sellers = B.crowd.length > 60 ? ARENA_AISLES.map((a, i) => ({ x: a + 3, y: 30 + i * 9, dir: i % 2 ? 1 : -1, wait: i * 1.3,
    man: { x: a + 3, y: 0, garb: 'tunic', col0: ['#c9a763', '#8a6a4a', '#b8452e', '#6f8fb5'][i], trim0: '#6b4f2c', skin0: ORIGINS[(i * 3 + 1) % ORIGINS.length].skin, hair0: ['#2a1c14', '#5a3a22', '#15100d', '#8a5a2a'][i], bald: i === 1, beard: i === 2, turn: 0 } })).filter((_, i) => i !== 1 || B.crowd.length > 200) : [];
  for (let i = 0; i < 26; i++) S.motes.push({ x: rand(0, 428), y: rand(92, 236), sp: rand(5, 14), ph: rand(0, 6.28) });
  return S;
}

// ---- the crowd and the weather ----
// They come dressed for the day, and on a bad one some of them do not come. It is settled once, as the fight is
// first drawn (drawBattle), before the stands are painted with them in their seats: so nobody changes his clothes
// when the weather turns in the middle of a bout. In rain or snow, where there is no awning over the seats, about
// a third stay at home; of those who come, half are in a cloak when it is wet and three in four when it is cold,
// and most of those have it over their heads while anything is coming down. Nobody wears a straw hat against a sun
// that is not there. After dark some bring a lamp (showInit; they are lit in drawBattle, with the torches).
// (This is the one place the show changes what the battle holds: who is in B.crowd, which only the show uses.)
const SHOW_CLOAKS = ['#6b5a48', '#5a5f66', '#7a6a52', '#4f4a44', '#6a4a3a', '#59604e'];
function showDress(B) {
  B.dressed = true;
  if (B.wild || typeof yardWeather !== 'function' || typeof sceneClock !== 'function') return;
  const wx = yardWeather(sceneClock()), sky = typeof yardSky === 'function' ? yardSky(sceneClock()) : null, open = !B.theme.awning;
  const falling = open && (wx.rain > 0.1 || wx.snow > 0.1), rain = wx.rain > 0.1 || wx.wet > 0.3, snow = wx.snow > 0.1 || wx.white > 0.15;
  const cold = snow || (typeof sceneSeason === 'function' && sceneSeason() === 3), dark = B.light !== 'dusk' && !!sky && sky.night > 0.5;
  B.crowdWx = { rain: rain && open, snow: snow && open, cold, dark };
  if (!rain && !cold && !dark) return;
  const away = Math.max(open && rain ? 0.35 : 0, open && snow ? 0.3 : 0, cold ? 0.12 : 0);
  if (away > 0) B.crowd = B.crowd.filter(() => Math.random() >= away);
  const cloaked = cold ? 0.75 : rain ? 0.5 : 0.2, hooded = falling ? 0.7 : cold ? 0.3 : 0.15;
  for (const p of B.crowd) {
    p.hat = false;
    if (Math.random() >= cloaked) continue;
    p.col0 = pick(SHOW_CLOAKS); p.garb = 'cloak'; p.long = false; p.veil = Math.random() < hooded;      // (the hood of it up)
    crowdTones(B, p);
  }
}

// Something leaves a spectator's hand and lands on the sand, where it stays.
function showThrow(B, tx, ty, kind, from) {
  const S = B.show, front = B.crowd.filter(p => p.y >= 40 && Math.abs(p.x - tx) < 150);
  const p = from || (front.length ? pick(front) : null);
  if (!p) return;
  p.stand = Math.max(p.stand, 0.7);
  const dur = rand(0.7, 1.15), col = pick(SHOW_GIFTS[kind]);
  if (kind === 'scrap') kind = SHOW_GIFTS.scrap.indexOf(col) < 2 ? 'leaf' : 'bread';
  S.thrown.push({ x0: p.x + 2, y0: p.y - 9, x1: clamp(tx, 6, 420), y1: clamp(ty, 92, 232), t: 0, dur, col, kind, arc: rand(26, 44) });
}

// Face on, turning, edge on and at rest. A scrap is a torn leaf or the heel of a loaf.
const SHOW_DEBRIS = {
  petal: [
    ['.h.h.', 'hcccd', '.ccd.', '..d..'],
    ['..hc', '.hcd', 'ccd.', '.d..'],
    ['.h', '.c', 'cd', 'd.'],
    ['.h.c.', 'dcccd'],
  ],
  leaf: [
    ['..h.h.', 'h.chcd', 'hchcd.', '.dhd..', '.d....'],
    ['..h.', 'h.ch', 'chcd', '.hd.', 'd...'],
    ['.h.', 'ch.', '.cd', '.c.', '.d.'],
    ['..hc.h.', '.cchccd', 'ddcd.d.'],
  ],
  bread: [
    ['.hhh.', 'hcchc', 'dchc.', '.ddd.'],
    ['.hh.', 'hchc', 'chc.', 'dc..', '.d..'],
    ['hc', 'ch', 'cc', 'dc', 'd.'],
    ['.hhc.', 'hcccd', 'dd.d.'],
  ],
  palm: [
    ['......hh', '....h.hc', '..h.ccd.', '..c.hccc', '.hchdd..', '.chccc..', '.hd.....', 'd.......'],
    ['...h.', '.h.ch', '.chcd', 'h.hc.', 'cch.h', '.hcc.', '.hd..', '.d...'],
    ['..h.', '.ch.', '..cc', '.ch.', '..c.', '.hd.', '.d..'],
    ['...h.h.h.', '..c.c.cch', '.dhhcccd.', 'd..dd.d..'],
  ],
  coin: [
    ['.hhh.', 'hcchd', 'hchcd', 'dcccd', '.ddd.'],
    ['.hh.', 'hccd', 'hchd', 'dcd.', '.dd.'],
    ['.h', 'hc', 'hc', 'cd', 'd.'],
    ['.hhc.', 'hcccd', '.ddd.'],
  ],
};
// One sheet for each way a thing turns in the air. Its last picture lies flat on the sand.
const showDebris = new Map();
function showGift(kind, col, turn) {
  // Turn the slant the other way once past the edge. A negative turn is one of the two ways it can lie.
  const edge = turn & 3, pose = turn < 0 ? 3 : edge === 3 ? 1 : edge;
  const flip = turn < 0 ? turn === -2 : !!(turn & 4) !== (edge === 3);
  const key = kind + col + pose + Number(flip);
  if (showDebris.has(key)) return showDebris.get(key);
  const rows = SHOW_DEBRIS[kind][pose], cv = Object.assign(document.createElement('canvas'), { width: rows[0].length, height: rows.length });
  const gold = kind === 'coin', Q = [];
  showFig(Q, rows, 0, 0, { c: col, h: gold ? '#fff9cd' : hexShade(col, 1.47), d: gold ? '#9a521d' : hexShade(col, 0.54) }, flip);
  showLay(cv.getContext('2d'), Q, true);
  showDebris.set(key, cv);
  return cv;
}
// A gust catches the light things broadside. The flutter dies away at either end of the flight.
function showFlight(B, o, T) {
  const t = o.t, lift = 4 * t * (1 - t), x = o.x0 + (o.x1 - o.x0) * t, y = o.y0 + (o.y1 - o.y0) * t - lift * o.arc;
  const light = o.kind === 'petal' || o.kind === 'leaf', phase = o.x0 + o.arc + t * (light ? 14 : 19);
  const drift = light ? lift * (Math.sin(phase) * 4 + showWind(B, x, y, T) * 9) : 0;
  return { x: Math.round(x + drift), y: Math.round(y + (light ? lift * Math.cos(phase) * 2 : 0)), turn: Math.floor(phase) };
}
function showLitter(ctx, S, T) {
  for (const l of S.litter) {
    const { x, y, col, kind } = l;
    if (!kind) {      // the folds of the starter's white cloth
      ctx.fillStyle = col; ctx.fillRect(x, y, 2, 1); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, y + 1, 2, 1);
      continue;
    }
    // A coin hops on its rim, a crust once on its heel. The rest settle where they fall.
    const t = (T - l.at) / 0.22, hop = t > 0 && t < 1 ? Math.round(4 * t * (1 - t) * (kind === 'coin' ? 4 : kind === 'bread' ? 2 : 0)) : 0;
    const piece = showGift(kind, col, hop ? Math.floor(6 * t) : -1 - (x & 1));
    ctx.fillStyle = '#3c201d55'; ctx.fillRect(x - 1, y + 1, kind === 'palm' ? 6 : 4, 1);
    ctx.drawImage(piece, x - (piece.width >> 1), y + 1 - piece.height - hop);
  }
}

// ---- snow under their feet ----
// Where snow lies on the ground of a fight, it keeps what was done on it. The sheet of it that is shown (B._snow:
// see drawBattle) is marked as they go: a print to every stride, blue as a hollow in snow is, the heel of it darker;
// and where many feet have been the snow is worn through to whatever is under it (B._wear: how worn, a figure to
// every eight pixels by four). A mark falls only where there is snow to take it, so on ground already trodden bare
// there is nothing to see. A man who is driven back ploughs a furrow with his heels, and one who falls leaves the
// shape of himself. While snow is falling it all fills again, slowly (showStep).
const SNOW_PRINT = '#93a4c2', SNOW_HEEL = '#5f7298';
function snowWear(B, x, y, by) { const W = B._wear, i = (clamp(y | 0, 0, 239) >> 2) * 54 + (clamp(x | 0, 0, 427) >> 3); return W[i] = Math.min(1, W[i] + by); }
// The heel is separate from the ball of the foot, the toes of a paw from the pad. The near lip catches the light.
function treadPrint(c, x, y, ux, uy, beast, low, mid, light) {
  const flat = Math.abs(ux) >= Math.abs(uy), d = (flat ? ux : uy) < 0 ? -1 : 1;
  const dot = (u, v, w, h, col) => {
    c.fillStyle = col;
    if (flat) c.fillRect(x + (d > 0 ? u : 1 - u - w), y + v, w, h);
    else c.fillRect(x + v, y + (d > 0 ? u : 1 - u - w), h, w);
  };
  if (beast) {
    dot(-1, -1, 2, 2, mid); dot(-1, -1, 1, 1, low);
    dot(1, -2, 1, 1, low); dot(2, -1, 1, 1, low); dot(1, 0, 1, 1, low);
  } else {
    dot(-2, -1, 1, 2, low); dot(0, -1, 2, 2, mid);
    dot(0, -1, 2, 1, low); dot(2, 0, 1, 1, mid);
  }
  c.fillStyle = light; c.fillRect(x - 1, y + (flat ? 1 : 3), 2, 1);
}
// On snow the same stride wears the hollow down to the ground beneath it.
function snowPrint(B, x, y, ux, uy, side, beast) {
  const c = B._snow.getContext('2d'), flat = Math.abs(ux) >= Math.abs(uy);
  const w = beast ? 2 : flat ? 4 : 3, h = beast ? 1 : flat ? 2 : 3, px = Math.round(x - uy * side * 3) - (w >> 1), py = Math.round(y + ux * side * 2) - (flat ? 1 : 2);
  const worn = snowWear(B, px + 1, py, beast ? 0.03 : 0.05);
  // Even where the snow has worn through, it is the shape of the foot that shows bare ground.
  const sx = px + (w >> 1), sy = py + (flat ? 1 : 2);
  c.globalCompositeOperation = worn > 0.55 ? 'destination-out' : 'source-atop';
  treadPrint(c, sx, sy, ux, uy, beast, worn > 0.25 ? '#70665b' : SNOW_HEEL, worn > 0.25 ? '#ae9b85' : SNOW_PRINT, '#f9fcff');
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
  if (worn > 0.55) {
    if (!beast) c.fillRect(sx - (flat ? 2 : 0), sy - (flat ? 0 : 2), flat ? 4 : 1, flat ? 1 : 4);
  } else if (!beast && Math.random() < worn * 1.4) c.fillRect(px + 1, py + h - 1, 2, 1);
  c.globalCompositeOperation = 'source-over';
}
// Where a man went down: the length of him pressed into it, and bare in the middle.
function snowHollow(B, x, y, d) {
  const c = B._snow.getContext('2d'); x = Math.round(x) + d; y = Math.round(y) - 1;
  c.globalCompositeOperation = 'source-atop'; c.fillStyle = SNOW_PRINT;
  for (let r = -4; r <= 4; r++) { const hw = Math.round(25 * Math.sqrt(1 - r * r / 16.5)); c.fillRect(x - hw, y + r, hw * 2, 1); }
  c.fillStyle = SNOW_HEEL; c.fillRect(x - 11, y - 4, 18, 1); c.fillRect(x + d * 15 - 4, y - 3, 8, 1);
  c.fillStyle = '#f9fcff'; c.fillRect(x - 8, y + 4, 16, 1); c.fillRect(x + d * 17 - 3, y + 3, 7, 1);
  for (let i = 0; i < 8; i++) c.fillRect(x - 18 + i * 5, y + (i % 3 ? 5 : -5), i % 2 + 1, 1);
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
  for (let r = -2; r <= 2; r++) { const hw = Math.round(21 * Math.sqrt(1 - r * r / 7)) - (Math.random() < 0.5 ? 1 : 0); c.fillRect(x - hw, y + r, hw * 2, 1); }
  c.globalCompositeOperation = 'source-over';
  for (let q = -16; q <= 16; q += 8) snowWear(B, x + q, y, 0.5);
}
// Where one was driven back on his heels (a scuff: see fxScuff in combat.js): a furrow, bare along the middle of it.
function snowDrag(B, s) {
  const c = B._snow.getContext('2d'), len = Math.round(s.len * 2), x = Math.round(s.x * 2), y = Math.round(s.y * 2), x0 = s.dir > 0 ? x - len : x;
  if (!len) return;
  c.globalCompositeOperation = 'source-atop'; c.fillStyle = SNOW_PRINT; c.fillRect(x0, y - 1, len, 3);
  c.fillStyle = SNOW_HEEL; c.fillRect(x0, y - 1, len, 1); c.fillRect(x - 1, y - 2, 3, 1);
  c.fillStyle = '#f9fcff'; c.fillRect(x0, y + 1, len, 1);
  for (let i = 1; i < len; i += 5) c.fillRect(x0 + i, y + (i % 3 ? 2 : -2), 2, 1);
  c.fillRect(x + s.dir * 2 - 1, y, 3, 2); c.fillRect(x + s.dir * 5, y - 2, 1, 1);
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
  if (len > 2) c.fillRect(x0 + 1, y, len - 2, 1);
  c.globalCompositeOperation = 'source-over';
}
// Each of them, as far as he has come since his last print. He is followed where he is drawn, which in the middle of
// an ability is not yet where the rules have put him (poseOf), and while he is off the ground he leaves nothing.
function groundTread(B, S, f, i, snowy) {
  const P = poseOf(f), x = f.x * 2 + (P ? P.ox : 0), y = f.y * 2 + (P ? P.oy : 0), a = S.at[i] || (S.at[i] = { x, y, side: 1 });
  if (out(f) || (P && P.lift > 2)) { a.x = x; a.y = y; return; }
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy), stride = f.g.beast ? 4 : 6; if (d < stride) return;
  const n = Math.floor(d / stride); if (n > 30) { a.x = x; a.y = y; return; }
  for (let q = 1; q <= n; q++) {
    const ux = dx / d, uy = dy / d, px = a.x + ux * stride * q, py = a.y + uy * stride * q, beast = !!f.g.beast;
    a.side = -a.side;
    if (snowy) { a.mud = 0; snowPrint(B, px, py, ux, uy, a.side, beast); continue; }
    // Crossing a puddle leaves mud on the sole for the next few strides.
    const sx = Math.round(px - uy * a.side * 3), sy = Math.round(py + ux * a.side * 2);
    if (poolAt(B, sx, sy)) { a.mud = 4; continue; }
    S.tracks.push({ x: sx, y: sy, ux, uy, beast, mud: a.mud || 0, wet: B.wet > 0.3, t: S.t });
    if (a.mud) a.mud--;
  }
  a.x += dx / d * stride * n; a.y += dy / d * stride * n;
}
// Keep the four directions of a print as they are asked for, in sand and in mud.
const treadSheets = new Map();
function treadSheet(p) {
  const flat = Math.abs(p.ux) >= Math.abs(p.uy), d = (flat ? p.ux : p.uy) < 0 ? -1 : 1;
  const key = (p.wet ? 8 : 0) + (p.beast ? 4 : 0) + (flat ? 2 : 0) + (d < 0 ? 1 : 0);
  if (!treadSheets.has(key)) {
    const cv = Object.assign(document.createElement('canvas'), { width: 5, height: 6 });
    treadPrint(cv.getContext('2d'), 2, 2, p.ux, p.uy, p.beast, p.wet ? '#402b21' : '#70401e', p.wet ? '#9b6b45' : '#9a632d', p.wet ? '#e2bc86' : '#fff0bb');
    treadSheets.set(key, cv);
  }
  return treadSheets.get(key);
}
function showTracks(ctx, B, S, T) {
  const tracks = S.tracks;
  if (!tracks.length) return;
  let first = Math.max(0, tracks.length - 96);
  while (first < tracks.length && T - tracks[first].t >= 12) first++;
  if (first) tracks.splice(0, first);
  for (const p of tracks) {
    const life = p.wet ? 12 : 8, age = T - p.t;
    if (age >= life || poolAt(B, p.x, p.y)) continue;
    ctx.globalAlpha = (p.wet ? 0.5 + p.mud * 0.1 : 0.36) * Math.min(1, 2 * (1 - age / life));
    ctx.drawImage(treadSheet(p), p.x - 2, p.y - 2);
  }
  ctx.globalAlpha = 1;
}

// ---- wet ground ----
// Where it is raining on a fight, or has been, the ground is wet as the yard is in rain (sceneWet, in yard.js), by
// how wet the day has made it. Water stands in the low places: a few pools, laid out once for the fight (wetPools),
// small when the rain has just come on and at their widest when it has rained a while; each holds the colour of the
// sky over it, with a pale place where it is brightest and a dark edge of soaked ground. While rain falls a pool is
// ringed where drops strike it and the open ground jumps with them; a man who goes through one leaves a ring behind
// each step (S.rings: showStep). The ground has a sheen. After dark every torch on the wall lies drawn out long
// across the wet under it, and a pool in its way has the fire in it; a camp's fire the same, at any hour
// (showWetFire). Where snow lies there is none of it. All but the fire is drawn under the blood and the men.
// (A pool: x, y its middle, w how wide at its widest, s what shapes its edge; and rx, ry, what it measures now.)
function wetPools(B, S) {
  const pools = [], seed = B.wild ? B.wseed || 1 : 1 + Math.floor(Math.random() * 900);
  // Out in the province a pool lies only on open ground (wildOpen, in combat.js, which knows the ground as it was
  // painted): a place is passed over if a stone, a log or a fallen drum is in it.
  const open = (x, y, rx, ry) => {
    if (!B.wild) return true;
    let n = 0, ok = 0;
    for (let yy = y - ry - 1; yy <= y + ry + 1; yy++) for (let xx = x - rx - 2; xx <= x + rx + 2; xx += 2) { n++; if (wildOpen(B, xx, yy)) ok++; }
    return ok >= n * 0.9;
  };
  for (let q = 0; q < 60 && pools.length < (B.wild ? 8 : 9); q++) {
    const w = 18 + Math.round(wildHash(q, 3, seed) * 30), rx = w >> 1, ry = 2 + Math.round(w / 14), x = Math.round(26 + rx + wildHash(q, 1, seed) * (376 - w)), y = Math.round(106 + wildHash(q, 2, seed) * 112);
    if (B.wild === 'camp' && Math.abs(x - WILD_CAMP.fire[0]) < rx + 16 && y < WILD_CAMP.fire[1] + 22) continue;      // (the fire)
    if (pools.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 10 && Math.abs(p.y - y) < 12) || !open(x, y, rx, ry)) continue;
    pools.push({ x, y, w, s: wildHash(q, 4, seed) * 6.28, rx: 0, ry: 0 });
  }
  return S.pools = pools;
}
// Half of how wide a pool is, so many rows above or below its middle: nothing, where the row is clear of it.
function poolHalf(p, yy) { const q = 1 - (yy * yy) / (p.ry * p.ry + 0.5); return q <= 0 || p.rx < 3 ? 0 : Math.max(0, Math.round(p.rx * Math.sqrt(q) + Math.sin(p.s + yy * 1.7) * Math.min(2, p.rx * 0.16))); }
// The pool that is under a place in the picture, if one is.
function poolAt(B, x, y) {
  const S = B.show; if (!S || !S.pools || !((B.wet || 0) > 0) || (B.lying || 0) > 0.4) return null;
  for (const p of S.pools) { const yy = Math.round(y) - p.y; if (Math.abs(yy) <= p.ry && Math.abs(x - p.x) < poolHalf(p, yy)) return p; }
  return null;
}
// o.sky: the colour of the sky over the fight; o.night: how dark it is, 0 to 1; o.lit: how far the torches are
// alight; o.lying: how much snow lies.
function showWet(ctx, B, T, wx, o) {
  const S = B.show || showInit(B), rain = wx.rain || 0, wet = Math.min(1, Math.max(wx.wet || 0, rain * 0.6)), dry = clamp(1 - (o.lying || 0) * 2.5, 0, 1);
  S.wetF = null;
  if (!(wet > 0.02) || !(dry > 0) || typeof mixHex !== 'function') { if (S.rings) S.rings.length = 0; return; }
  const gy = B.wild ? 98 : 88, night = o.night || 0, lit = B.wild ? 0 : o.lit || 0, pools = S.pools || wetPools(B, S);
  const ground = B.wild ? B._ground || '#6f8a45' : B.theme.sand;
  const sky = mixHex(o.sky, '#9aa4b4', night * 0.6);      // (after dark the whole picture is darkened once it is drawn, the water with it: so it is not painted as dark as the sky it holds)
  const body = mixHex(mixHex(ground, '#33261a', 0.56), sky, 0.65), far = mixHex(body, '#292331', 0.39), near = mixHex(body, sky, 0.42), pale = mixHex(sky, '#ffffff', 0.47 * (1 - night * 0.6));
  // the sheen of it
  ctx.fillStyle = `rgba(${night > 0.5 ? '120,140,200' : '236,240,246'},${(0.07 * wet * dry).toFixed(3)})`;
  for (let i = 0; i < 18; i++) ctx.fillRect((i * 149 + 20) % 396, gy + 8 + (i * 31) % (230 - gy), 18 + (i % 4) * 10, 1);
  // (the fires there are to lie on it: each torch, if they are lit, or a camp's fire. Kept for showWetFire.)
  S.wetF = { k: wet * dry, fires: lit > 0 ? ARENA_TORCHES.map(x => [x + 1, 88, lit]) : B.wild === 'camp' ? [[214, 100, 0.35 + 0.65 * night]] : [] };
  // The pools.
  ctx.globalAlpha = dry;
  pools.forEach((p, i) => {
    const w = Math.round(p.w * (0.4 + 0.6 * wet)); p.rx = w >> 1; p.ry = w < 7 ? 0 : Math.max(1, Math.round((2 + Math.round(p.w / 14)) * (0.5 + 0.5 * wet)));
    if (w < 7) { p.rx = 0; return; }
    for (let yy = -p.ry; yy <= p.ry; yy++) {
      const hw = poolHalf(p, yy); if (hw < 1) continue;
      const x = p.x - hw, y = p.y + yy;
      ctx.fillStyle = '#39251470'; ctx.fillRect(x - 1, y, hw * 2 + 2, 1);
      ctx.fillStyle = yy < -p.ry * 0.5 ? far : yy > 0 ? near : body; ctx.fillRect(x, y, hw * 2, 1);
      if (yy > 0 && hw > 3) { ctx.fillStyle = '#f9deb070'; ctx.fillRect(x - 1, y, 1, 1); }
    }
    // A broken band of sky travels across the near half of the pool.
    for (let j = 0; j < 3; j++) {
      const yy = j - 1, hw = poolHalf(p, yy);
      if (hw < 4) continue;
      const u = Math.round(hw * (0.26 * Math.sin(T * 2.4 + p.s + j * 0.8) - 0.18)), w = Math.round(hw * (j === 1 ? 0.47 : 0.28));
      ctx.fillStyle = j === 1 ? pale : '#e8f6ff77';
      ctx.fillRect(p.x + u - w, p.y + yy, w, 1); ctx.fillRect(p.x + u + 1, p.y + yy, Math.ceil(w * 0.65), 1);
    }
    // rings where drops strike it
    if (rain > 0.05) for (let j = 0; j < (p.w > 32 ? 2 : 1); j++) {
      const ph = T * 1.5 + i * 0.37 + j * 0.53, cyc = Math.floor(ph), rp = ph - cyc; if (wildHash(cyc, i * 4 + j, 791) > rain * 1.6 + 0.25) continue;
      ring(p, p.x + Math.round((wildHash(cyc, i * 4 + j, 792) - 0.5) * p.rx * 1.2), p.y + Math.round((wildHash(cyc, i * 4 + j, 793) - 0.5) * p.ry), 1 + rp * 5, 0.7 * (1 - rp));
    }
  });
  // (one ring in a pool: so far across, and no further than the water goes)
  function ring(p, cx, cy, r, a) {
    if (!(a > 0.02)) return;
    ctx.fillStyle = `rgba(236,244,252,${a.toFixed(3)})`;
    const row = (yy, x0, x1) => { const hw = poolHalf(p, cy + yy - p.y); x0 = Math.max(x0, p.x - hw); x1 = Math.min(x1, p.x + hw); if (x1 > x0) ctx.fillRect(x0, cy + yy, x1 - x0, 1); };
    const R = Math.round(r);
    if (R < 3) { row(0, cx - R, cx + R); return; }
    const h = R > 7 ? 2 : 1, w = Math.floor(R * 0.65);
    row(-h, cx - w, cx + w); row(h, cx - w, cx + w);
    for (const d of [-1, 1]) {
      const u = cx + d * (R - 1);
      row(0, u - 1, u + 1);
      if (h === 2) for (const v of [-1, 1]) row(v, u - d * 2 - 1, u - d * 2 + 2);
    }
  }
  // Water flies out to either side of a foot. A fall throws it higher and sends a second ring after the first.
  S.rings = S.rings.filter(r => T - r.t < 0.7 && T >= r.t);
  for (const r of S.rings) {
    if (!(r.p.rx > 0)) continue;
    const k = (T - r.t) / 0.7, x = Math.round(r.x), y = Math.round(r.y);
    ring(r.p, x, y, 2 + k * (r.big ? 12 : 6), 0.85 * (1 - k));
    if (r.big && k > 0.2) ring(r.p, x, y, 1 + k * 6, 0.6 * (1 - k));
    for (let j = 0; j < (r.big ? 10 : 6); j++) {
      const t = k / ((r.big ? 0.62 : 0.44) - j % 3 * 0.07);
      if (t >= 1) continue;
      const d = j & 1 ? -1 : 1, u = x + d * Math.round(1 + (4 + j) * t);
      const v = y - Math.round((r.big ? 10 : 6) * (1 - j % 3 * 0.22) * 4 * t * (1 - t));
      ctx.fillStyle = '#5a718f'; ctx.fillRect(u, v + 1, 1, 1);
      ctx.fillStyle = '#e7f6ff'; ctx.fillRect(u, v, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  // rain striking the open ground: a drop jumps, and is gone
  if (rain > 0) {
    if (typeof sceneRain === 'function') sceneRain(ctx, 428, 240, T, rain, 160, { gy: gy + 2, bottom: 236, part: 2, a: dry });      // (the streaks of the same rain are painted last, over the fight: drawBattle)
  }
}
// Fire on the wet. It is light, so it is laid on with the torches' own light, after the dark of the hour has come
// down over the picture (drawBattle), and not under the men with the rest: but it lies on the ground, so none of it
// is drawn where a man stands in front of it. Under each fire a long broken streak, never still; and in any pool
// that lies near one, the fire itself, down the middle of the water.
function showWetFire(ctx, B, T) {
  const S = B.show, F = S && S.wetF; if (!F || !F.fires.length || !(F.k > 0.02)) return;
  const hid = (x, y) => B.fighters.some(f => { const fx = f.x * 2, fy = f.y * 2; return f.down && f.fallT <= 0 ? Math.abs(x - fx) < 15 && y > fy - 7 && y <= fy + 1 : Math.abs(x - fx) < 8 && y > fy - 32 && y <= fy; });
  ctx.globalCompositeOperation = 'lighter';
  for (const [fx, fy, k] of F.fires) {
    for (let q = 0; q < 11; q++) {
      const wave = Math.sin(T * 2.2 + q * 1.3 + fx), w = 3 + Math.round((1 + wave) * 2), x = fx - (w >> 1) + Math.round(wave * 2), y = fy + q * 3 + (q & 1);
      if (hid(x, y) || hid(x + w - 1, y)) continue;
      const a = F.k * k * (1 - q / 12);
      ctx.fillStyle = 'rgba(255,133,41,' + (0.31 * a).toFixed(3) + ')'; ctx.fillRect(x, y, w, 1);
      ctx.fillStyle = 'rgba(255,207,102,' + (0.35 * a).toFixed(3) + ')'; ctx.fillRect(x + 1, y + 1, w >> 1, 1);
    }
    for (const p of S.pools || []) {
      const near = k * F.k * clamp(1 - (p.y - fy) / 150, 0, 1); if (near < 0.06 || !(p.rx > 0)) continue;      // (it is in a pool only where the pool lies between the fire and you)
      for (let yy = -p.ry; yy <= p.ry; yy++) {
        const hw = poolHalf(p, yy), y = p.y + yy, wave = Math.sin(T * 3.2 + yy * 1.9 + fx);
        const x = fx + Math.round(wave * 2), w = 1 + Math.round(1.5 * (1 + wave)), left = Math.max(p.x - hw, x - w), right = Math.min(p.x + hw, x + w);
        if (left >= right || hid(left, y) || hid(right - 1, y)) continue;
        ctx.fillStyle = 'rgba(255,122,36,' + (0.46 * near).toFixed(3) + ')'; ctx.fillRect(left, y, right - left, 1);
        if (x >= left && x < right) { ctx.fillStyle = 'rgba(255,214,112,' + (0.68 * near).toFixed(3) + ')'; ctx.fillRect(x, y, 1, 1); }
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Which fallen man is being judged right now, and how far the judgment has come (0 to 1).
function showVerdict(B) {
  if (!B.over || B.hunt) return null;
  const f = B.fighters.filter(x => x.revealAt).sort((a, b) => a.revealAt - b.revealAt).find(x => B.outro < x.revealAt + 0.75);
  if (!f) return null;
  return { f, k: clamp((B.outro - (f.revealAt - 0.9)) / 0.9, 0, 1), done: B.outro >= f.revealAt, begun: B.outro >= f.revealAt - 0.9 };
}

function showStep(B, T) {
  const S = B.show, dt = clamp(T - S.t, 0, 0.1);
  S.t = T;
  const fighting = !B.over && B.intro <= 0;
  // a telling blow brings people to their feet, and a great one brings flowers down
  const jump = B.exc - S.exc; S.exc = B.exc;
  if (jump > 0.05 && S.ed && fighting) S.ed.clap = 1.1;       // the editor claps a telling blow
  if (jump > 0.02) {
    for (const p of B.crowd) if (Math.random() < jump * 4) p.stand = Math.max(p.stand, rand(0.5, 1.5));
    if (jump > 0.07) {
      const live = B.fighters.filter(f => !out(f)), f = live.length ? pick(live) : B.fighters[0];
      for (let i = 0; i < Math.min(6, Math.round(jump * 30)); i++) showThrow(B, f.x * 2 + rand(-40, 40), Math.max(94, f.y * 2 + rand(-30, 6)), 'petal');
    }
  }
  // They follow the fight as partisans. Each new thing that is told of it (B.log) lifts one side and sinks the other:
  // a man's own people are up for his blows and sit with their heads in their hands when he goes down.
  const cry = (word, side, n) => {
    const from = B.crowd.filter(p => (side < 0 || p.side === side) && p.x > 134 && p.x < 294);      // from between the two plates at the top of the picture, where nothing is written
    for (let i = 0; i < (n || 1) && from.length; i++) { const p = pick(from); S.shouts.push({ x: p.x + 2, y: p.y - 12, word, t: -i * 0.18, dur: 1.3, side: p.side }); }
    if (S.shouts.length > 7) S.shouts.splice(0, S.shouts.length - 7);
  };
  const log = B.log || [];
  for (; S.logN < log.length; S.logN++) {
    const e = log[S.logN], k = e.kind, t = e.team;
    if (k === 'down' || k === 'dead') {            // e.team is the man who fell
      for (const p of B.crowd) { if (p.side === 1 - t) p.stand = Math.max(p.stand, rand(1.2, 2.6)); else if (p.side === t) { p.stand = 0; p.slump = rand(1.5, 3); } }
      S.joy[1 - t] = 1; S.joy[t] = 0; if (k === 'down') cry('HABET!', 1 - t, 3);
      if (S.ed && k === 'down') S.ed.rise = 1.8;       // and is on his feet when a man goes down
    } else if (k === 'hit' || k === 'ability' || k === 'wound') {      // e.team is the man who did it
      const big = k === 'hit' ? 0.3 : 0.16;
      for (const p of B.crowd) { if (p.side === t && Math.random() < big) p.stand = Math.max(p.stand, rand(0.5, 1.4)); else if (p.side === 1 - t && Math.random() < big * 0.5) p.slump = Math.max(p.slump, rand(0.6, 1.2)); }
      S.joy[t] = Math.min(1, S.joy[t] + 0.45); S.joy[1 - t] = Math.max(0, S.joy[1 - t] - 0.25);
      if (k === 'hit' && Math.random() < 0.7) cry('HABET!', t, 1);
    } else if (k === 'yield') { for (const p of B.crowd) if (p.side === t) p.slump = Math.max(p.slump, rand(1, 2)); S.joy[t] = 0; }
    else if (k === 'spared') { for (const p of B.crowd) if (p.side === t || p.side < 0) p.stand = Math.max(p.stand, rand(0.8, 1.6)); }
  }
  S.joy[0] = Math.max(0, S.joy[0] - dt * 0.12); S.joy[1] = Math.max(0, S.joy[1] - dt * 0.12);
  // they are on their feet as the men come in, and again when the cloth falls
  if (B.intro > 0 && B.introDur - B.intro < 1.4) for (const p of B.crowd) if (p.stand < 0.3 && p.h < 0.7) p.stand = 0.3 + p.h * 0.5;
  if (S.wasIntro && B.intro <= 0) { for (const p of B.crowd) if (Math.random() < 0.6) p.stand = rand(0.6, 1.6); cry('PUGNATE!', -1, 2); }
  S.wasIntro = B.intro > 0;
  // when a fallen man's life is being asked for, they say which way they lean before the thumb turns
  const vd = showVerdict(B);
  if (vd && vd.begun && !vd.done && !S.said[B.fighters.indexOf(vd.f)]) { S.said[B.fighters.indexOf(vd.f)] = 1; cry(vd.f.fate === 'spared' ? 'MITTE!' : 'IUGULA!', -1, 4); cry(vd.f.fate === 'spared' ? 'IUGULA!' : 'MITTE!', vd.f.team === 0 ? 1 : 0, 1); }
  // The cheer travels away from the blow, the losing side quiet among those getting to their feet.
  const c = B.fatal;
  if (c && !B.wild && c.t >= c.second + 0.09 && S.lastFatal !== c) {
    S.lastFatal = c;
    S.joy[1 - c.f.team] = 1;
    cry(FATALS[c.kind].word, 1 - c.f.team, 1);
  }
  // a fight that has kept them roaring sets a wave going round the stands
  S.hot = fighting && B.exc > 0.55 ? S.hot + dt : Math.max(0, S.hot - dt * 2);
  if (S.hot > 5 && !S.wave) { S.wave = { x: -20, dir: 1 }; S.hot = 0; }
  if (S.wave) {
    S.wave.x += S.wave.dir * 150 * dt;
    for (const p of B.crowd) if (Math.abs(p.x - S.wave.x) < 12 && !p.slump) p.stand = Math.max(p.stand, 0.4);
    if (S.wave.x > 450) S.wave = S.wave.dir > 0 && Math.random() < 0.5 ? { x: 450, dir: -1 } : null; else if (S.wave.x < -30) S.wave = null;
  }
  // A dull fight brings torn cabbage leaves and crusts instead.
  S.bored = fighting && B.exc < 0.05 ? S.bored + dt : 0;
  if (S.bored > 7 && T > S.nextThrow) {
    S.nextThrow = T + rand(0.8, 2.2);
    const live = B.fighters.filter(f => !out(f));
    if (live.length) { const f = pick(live); showThrow(B, f.x * 2 + rand(-18, 18), f.y * 2 + rand(-8, 8), 'scrap'); }
    if (Math.random() < 0.4) cry('VERBERA!', -1, 1);              // and shouts to get on with it
  }
  // when it is settled the victors stand in a rain of petals and coins
  if (B.over && B.outro > 0.2 && B.outro < B.outroEnd && T > S.nextThrow) {
    S.nextThrow = T + 0.07;
    const win = B.fighters.filter(f => f.team === B.winner && !out(f));
    if (win.length) { const f = pick(win); showThrow(B, f.x * 2 + rand(-34, 34), f.y * 2 + rand(-22, 12), 'petal'); }
  }
  for (const p of B.crowd) { p.stand = Math.max(0, p.stand - dt); p.slump = Math.max(0, p.slump - dt); }
  for (const c of S.shouts) c.t += dt;
  S.shouts = S.shouts.filter(c => c.t < c.dur);
  for (const v of S.sellers) {                   // up a few rows, stop to sell, on again; down when he reaches the top
    if (v.wait > 0) { v.wait -= dt; continue; }
    v.y += v.dir * 5 * dt;
    if (v.y < 22) { v.y = 22; v.dir = 1; v.wait = rand(1.5, 4); } else if (v.y > 64) { v.y = 64; v.dir = -1; v.wait = rand(1.5, 4); }
    else if (Math.abs((v.y - 22) % 9) < 0.09 && Math.random() < 0.45) v.wait = rand(1, 3.5);
  }
  for (const o of S.thrown) {
    o.t += dt / o.dur;
    if (o.t >= 1) { o.dead = true; S.litter.push({ x: Math.round(o.x1), y: Math.round(o.y1), col: o.col, kind: o.kind, at: T - (o.t - 1) * o.dur }); }
  }
  S.thrown = S.thrown.filter(o => !o.dead);
  if (S.litter.length > 160) S.litter.splice(0, S.litter.length - 160);
  // dust: kicked up by moving feet, thrown up where a man falls
  // (and in snow: their prints, the furrows of their heels, and all of it filling again while more comes down)
  const snowy = (B.lying || 0) > 0.03 && !!B._snow && !!B._wear;
  if (!(B.wet > 0)) { S.wetF = null; S.rings.length = 0; }
  if (snowy) {
    for (const c of B.scuffs || []) if (c.sv === undefined) { c.sv = fightSnow(B, c.x * 2, c.y * 2); if (!c.wide) snowDrag(B, c); }
    const wx = typeof yardWeather === 'function' && typeof sceneClock === 'function' ? yardWeather(sceneClock()) : null;
    S.fill += dt * (wx ? wx.snow || 0 : 0);
    if (S.fill > 3 && B._snow0) {      // (a tenth of the way back to the sheet as it fell: a tenth of what is there taken off, and a tenth of that one laid on, which leaves whatever is unmarked as it was, the thin places as thin)
      S.fill = 0; const c = B._snow.getContext('2d'); c.globalAlpha = 0.1;
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fillRect(0, 0, 428, 240);
      c.globalCompositeOperation = 'lighter'; c.drawImage(B._snow0, 0, 0);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      for (let q = 0; q < B._wear.length; q++) B._wear[q] *= 0.9;
    }
  }
  B.fighters.forEach((f, i) => {
    if (snowy || !B.wild) groundTread(B, S, f, i, snowy);
    if (out(f)) { if (f.down && !S.fell[i]) { S.fell[i] = 1; const d = fightDust(B, f.x * 2, f.y * 2), pl = poolAt(B, f.x * 2, f.y * 2); if (pl) S.rings.push({ p: pl, x: f.x * 2, y: f.y * 2, t: T, big: true }); if (snowy) snowHollow(B, f.x * 2, f.y * 2, f.facing || 1); for (let k = 0; k < 9; k++) S.puffs.push({ x: f.x * 2 + rand(-12, 12), y: f.y * 2 + rand(-2, 3), vx: rand(-9, 9), life: rand(0.6, 1.1), max: 1.1, r: rint(2, 4), d }); } return; }
    if (!f.moving && f.state !== 'windup') return;
    S.steps[i] = (S.steps[i] || 0) + dt;
    if (S.steps[i] > 0.24) { S.steps[i] = 0; const pl = poolAt(B, f.x * 2, f.y * 2); if (pl && S.rings.length < 40) S.rings.push({ p: pl, x: f.x * 2 - f.facing * 2, y: f.y * 2, t: T });      // (a ring in the water he is going through: showWet)
      S.puffs.push({ x: f.x * 2 - f.facing * 3 + rand(-2, 2), y: f.y * 2 + rand(-1, 1), vx: -f.facing * rand(2, 7), life: 0.55, max: 0.55, r: 2, d: fightDust(B, f.x * 2, f.y * 2) }); }
  });
  // The wind has whatever is light (showWind): the dust from their feet goes down it, and the motes in the light;
  // and it is kept how far it has carried what is on the air (S.blown) and the clouds' shadows over the ground (S.shade).
  const day = B.air ? B.air.gust || 0 : 0;
  for (const p of S.puffs) { p.life -= dt; p.x += (p.vx + 48 * showWind(B, p.x, p.y, T) * (0.4 + 0.6 * day)) * dt; }
  S.puffs = S.puffs.filter(p => p.life > 0);
  for (const m of S.motes) { m.x += m.sp * (1 + 7 * showWind(B, m.x, m.y, T)) * dt; if (m.x > 430) { m.x = -2; m.y = rand(92, 236); } }
  S.blown = (S.blown || 0) + dt * (5 + 70 * showWind(B, 214, 60, T));
  S.shade = (S.shade === undefined ? rand(0, 900) : S.shade) + dt * (5 + 20 * day);
}

// ---- the editor of the games ----
// He gives the games and he judges them. He stands to start the fight and lets the cloth fall; seated, he watches where
// the fighting is, leans to the rail when it is good, claps a telling blow, is on his feet when a man goes down, and when
// it is dull drinks, yawns and props his chin on his hand. For the verdict he stands, looks round the stands, and turns
// his thumb or raises the cloth; and he throws the victor his reward. In any arena but the meanest he does not sit alone:
// a slave fans him and a guard stands by, and in the great arena there are more of both, a lady beside him and the eagle.
// He and those about him are of a man's size, as the men on the sand are, and are drawn as those are: each of them dot
// for dot (SHOW_FIG: rows of letters, each a tone of the colours it is laid with, or a dot for nothing: showFig), and
// laid with the dark line round the whole of him (showLay). He wears his toga as it was worn, over the left shoulder
// and across him, his right arm free: it is the arm he judges with. Whoever of them stands still is painted once and
// kept (showBoxFolk).
const SHOW_FIG = {
  // his head from the side, looking to the right (turned over, to the left), and from the front
  side: ['.hHHghh.', 'vWwWwWwW', 'ghssbbb.', 'ghdssks.', 'gddsssss', 'dsssdss.', 'ddsssmm.', '.ddsssd.'],
  front: ['.hHhHH.', 'WwWwWwW', 'hssssdh', 'sbbsbbd', 'skssskd', 'dssdssd', 'dsmmmsd', '.dsssd.'],
  // his body from his shoulders down: his tunic with its stripe, and the toga across it from his left shoulder
  toga: ['....nndddTT....', '..nnnpunnTTtu..', '.nTnnpnnTTtUtu.', 'nTtnnpnTTtUuttu', 'ntunupTTtUuttuu', 'tuunnTTtUuttTuu', 'uunnTTtUuttTtuu', 'unnTTtUuttTttUu', 'unTTtUuttTttUuu', 'nTTtUuttTTUUutu', 'TTtUutTTUutttuu', 'TttTTUUutttTtuu', 'tTTUuutttTTtUuu', 'UuuttTTTTttUuuu'],
  // At Rome he has the purple toga with a border and sprigs of gold.
  picta: ['....nndddWw....', '..nTnpnnWwPpQ..', '.nTnnpnWwPpQQq.', 'nTtnnpWwPpQwQqq', 'ntunPWwPpQwWwqq', 'tuunWwPpQppwQqq', 'uQnWwPpQppppQqq', 'unWwPpQppwppQqq', 'nWwPpQppwWwQpqq', 'WwPpQpppQwPpQqq', 'wPpQppQQPPppQqq', 'PpQppPPPppQQqqq', 'pQPPpQQQQQpppqq', 'QppQQppppPPpqqq'],
  // a guard: his crest, his helmet with its cheek-pieces, his cuirass, the cloak on his shoulders, his kilt and his greaves
  guard: ['.rRrr...', 'rRRRrr..', 'rrGggGB.', '.GgGGBB.', 'gGGyGGGB', '.BksskB.', '.GdssGB.', '.BssdB..', '.rDCCDr.', 'RycCcCyr', 'rCcCDCCr', 'sDDCCDDs', 'sCcCcCDd', 'sbbgbbbd', '.tTtTtT.', '.TtTtTt.', '.tTtTtT.', '.btbtbt.', '.ss..sd.', '.sd..sd.', '.Gg..GG.', '.gG..GB.', '.GB..GB.', '.bb..bb.'],
  // the slave with the fan, looking to the left: and the fan, of an ostrich's feathers or a peacock's
  slave: ['..hhHh.', '.hHhhhh', '.sssdhh', '.kssdHh', 'sssddh.', '.msdd..', '..dd...', '.TTddt.', 'TTtTTTt', 'sTtTTts', 'sTtTTtd', 'sTTtTtd', '.tTTtt.', '.bbybb.', '.TTtTt.', '.TtTTt.', '.TtTtt.', '.tTttt.'],
  fan: ['.....FFF.....', '..FF.FyF.FF..', '.FyFffeffFyF.', '.FefFfyfFfeF.', 'FFyFffFffFyFF', 'fFffFfFfFffFf', '.fFffFFFffFf.', '..ffFfFfFff..', '....ffyff....', '.....yyy.....'],
  // the lady, looking to the left (turned over, away): her hair dressed high over a band of gold, her dress, and her mantle over her left shoulder and across her lap
  lady: ['..HhhH..', '.HhhHhh.', '.yyYyyH.', '.sssdhHh', '.kssdHhh', 'ssssdYh.', '.smsdy..', '..sdd...'],
  stola: ['...aadddqq.', '.aAaaYYqqqQ', 'aAaaAaqYQqQ', 'saaAaqQqqqQ', 'daaAqQqqQQQ', 'saaqQqqQqQq', '.syqqQqqqQ.', '.qssQqqQQQ.', '.QqqqqQqqQ.', '.qqQQQqqQQ.'],
  // the eagle on its staff, its wings up, and the plate under it
  eagle: ['Y.........Y', 'yY.......Yy', 'yYy.YYY.yYy', '.yYyYkYyYy.', '.yoyYYYyoy.', '..yoyYYoy..', '...oyYyo...', '..YyyyyyY..', '....oPo....', '..orrrrro..', '..oryYyro..', '..orrrrro..'],
};
const SHOW_SKIN = { s: '#d9a57c', d: '#b08258', k: '#1c1310', m: '#a36c4c' };
// A drawing laid at x, y: each run of one letter along a row is a block of that tone (pal), gathered into Q (five
// numbers to a block: where it is, how wide and how high, and its colour). flip: turned over, left for right.
function showFig(Q, rows, x, y, pal, flip) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r], n = row.length;
    for (let i = 0; i < n;) {
      const ch = row[flip ? n - 1 - i : i]; let j = i + 1;
      while (j < n && row[flip ? n - 1 - j : j] === ch) j++;
      if (ch !== '.') Q.push(x + i, y + r, j - i, 1, pal[ch]);
      i = j;
    }
  }
}
// What was gathered is laid on the picture: the dark line round the whole of it, as round a man on the sand
// (drawSprite), and then its colours. plain: with no line.
function showLay(ctx, Q, plain) {
  if (!plain) { ctx.fillStyle = SPRITE_INK; for (let i = 0; i < Q.length; i += 5) { ctx.fillRect(Q[i] - 1, Q[i + 1], Q[i + 2] + 2, Q[i + 3]); ctx.fillRect(Q[i], Q[i + 1] - 1, Q[i + 2], Q[i + 3] + 2); } }
  for (let i = 0; i < Q.length; i += 5) { ctx.fillStyle = Q[i + 4]; ctx.fillRect(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]); }
  Q.length = 0;
}
// The fan bearer stands just behind the hand about which the fan turns.
const showFanGrip = th => th.box ? 232 : 228;
// Those who attend him and do not move, and his chair: a sheet as wide as the Emperor's box (from x 170, y 26),
// painted once. The guard stands to his right hand with spear and shield, and at Rome another to his left; the
// slave who fans him stands at his left shoulder (the fan, which moves, is showEditor's); the eagle is set up at the
// far right of the Emperor's box, and the lady's chair is beside his (she turns her head, and is showEditor's too).
function showBoxFolk(B) {
  const th = B.theme, grand = !!th.box, humble = !!th.planks, cv = Object.assign(document.createElement('canvas'), { width: 88, height: 40 }), c = cv.getContext('2d');
  const Q = [], put = (x, y, w, h, col) => Q.push(x - 170, y - 26, w, h, col), GOLD = '#e8b545';
  if (!humble) {
    const guard = (gx, flip) => {
      const pal = Object.assign({ r: '#a8322a', R: '#d0483a', G: '#c9a94a', g: '#f0dc8a', B: '#8a6f2c', C: '#c9a94a', c: '#ecd684', D: '#94782e', b: '#5a3a22', y: GOLD, t: '#8a2a22', T: '#b8452e' }, SHOW_SKIN);
      const sx = flip ? gx + 9 : gx - 2;
      // The edge of the spearhead catches the sun. His fingers close round the haft below the binding.
      put(sx, 34, 1, 29, '#6b4f2c'); put(sx, 30, 1, 5, '#fff6da'); put(sx - 1, 32, 1, 2, '#d8dde2');
      put(sx + 1, 32, 1, 2, '#8a92a0'); put(sx, 35, 1, 2, GOLD); showLay(c, Q);
      showFig(Q, SHOW_FIG.guard, gx - 170, 38 - 26, pal, flip);
      put(flip ? gx + 7 : sx, 49, 3, 2, pal.d); put(sx - 1, 48, 3, 2, pal.s);
      put(sx - 1, 49, 2, 1, pal.d); showLay(c, Q);
      const hx = flip ? gx - 3 : gx + 5;                                                                                                    // his shield, on the arm away from the spear
      put(hx + 1, 47, 4, 14, '#a8322a'); put(hx, 49, 6, 10, '#a8322a'); put(hx + 1, 47, 4, 1, GOLD); put(hx + 1, 60, 4, 1, '#b8862e'); put(hx, 49, 1, 10, GOLD); put(hx + 5, 49, 1, 10, '#b8862e');
      // Twin bolts run out from the boss of the shield.
      put(hx + 4, 49, 1, 10, '#7e241c'); put(hx + 1, 48, 1, 11, pal.R);
      for (const d of [-1, 1]) {
        put(hx + 2, 53 + d * 4, 1, 1, GOLD); put(hx + 3, 53 + d * 3, 1, 2, GOLD);
      }
      put(hx + 1, 53, 4, 2, '#b8862e'); put(hx + 2, 52, 2, 4, GOLD); put(hx + 2, 53, 1, 1, '#fff0b0');
      put(hx + 3, 54, 1, 1, '#8a5620'); showLay(c, Q);
    };
    guard(grand ? 186 : 192, false);
    if (grand) guard(240, true);
    // the slave
    const sx = showFanGrip(th) + 2;
    showFig(Q, SHOW_FIG.slave, sx - 170, 43 - 26, Object.assign({ h: '#1c1310', H: '#51352a', y: GOLD, T: '#cfc8b6', t: '#a8a08e', b: '#6b4f2c' }, SHOW_SKIN, { s: '#a8744a', d: '#845634' }), false); showLay(c, Q);
    if (grand) {
      showFig(Q, SHOW_FIG.eagle, 246 - 170, 28 - 26, { y: GOLD, Y: '#fff0b0', o: '#b8862e', P: '#6b4f2c', r: '#8a2a20', k: '#6e411a' }, false);
      put(251, 40, 1, 23, '#6b4f2c');
      for (const y of [40, 47, 54]) { put(250, y, 3, 1, GOLD); put(251, y, 1, 1, '#fff0b0'); }
      showLay(c, Q);
      // the lady's chair, and her body in it
      put(222, 45, 13, 21, '#4a3323'); put(222, 45, 13, 1, GOLD); put(222, 45, 1, 21, '#33241c'); put(234, 45, 1, 21, '#33241c'); showLay(c, Q, true);
      put(227, 54, 3, 2, '#b88a66');
      showFig(Q, SHOW_FIG.stola, 223 - 170, 55 - 26, Object.assign({ a: '#e8c878', A: '#f6e2a8', q: '#c8607a', Q: '#9a4660', Y: '#fff0b0', y: GOLD }, SHOW_SKIN), false); showLay(c, Q);
    }
  }
  // his chair, and the cushion on it
  if (grand) {
    // A high back of ivory with two gilt finials and a cushion of purple.
    put(203, 39, 23, 24, '#702c73'); put(203, 39, 23, 2, GOLD);
    put(206, 41, 17, 2, '#4a184e'); put(208, 38, 13, 1, '#ffdb82');
    for (const x of [203, 223]) {
      put(x, 40, 3, 22, '#aa6927'); put(x + 1, 41, 1, 20, '#ffeab2');
      put(x, 37, 3, 3, GOLD); put(x + 1, 36, 1, 3, '#fff0a4');
    }
    for (let y = 44; y < 62; y += 4) for (let x = 207 + y % 8 / 2; x < 223; x += 4) put(x, y, 1, 1, '#ca8648');
    for (const x of [207, 214, 221]) {
      put(x - 1, 40, 3, 1, '#b8862e'); put(x, 39, 1, 3, '#fff0b0'); put(x, 40, 1, 1, '#9e2c26');
    }
  } else {
    const wood = humble ? '#5a4630' : '#4a3323', woodD = '#33241c';
    put(204, 43, 21, 23, wood); put(204, 43, 21, 2, humble ? '#7a6244' : GOLD); put(204, 43, 2, 23, woodD); put(223, 43, 2, 23, woodD); put(206, 45, 17, 1, 'rgba(0,0,0,.25)');
    if (!humble) { put(204, 41, 2, 2, GOLD); put(223, 41, 2, 2, GOLD); put(204, 41, 1, 1, '#fff0b0'); put(223, 41, 1, 1, '#fff0b0'); put(207, 47, 15, 14, '#7a2a22'); put(207, 47, 15, 1, '#a8452e'); for (let y = 49; y < 60; y += 4) for (let x = 209 + (y % 8 ? 2 : 0); x < 221; x += 4) put(x, y, 1, 1, GOLD); }
  }
  showLay(c, Q, true);
  return cv;
}
function showEditor(ctx, B, T) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const S = B.show, E = S.ed || (S.ed = { clap: 0, rise: 0, sip: 0, nextSip: T + 6, tossed: false, drop: -1, t: T });
  const dt = clamp(T - E.t, 0, 0.1); E.t = T;
  E.clap = Math.max(0, E.clap - dt); E.rise = Math.max(0, E.rise - dt); E.sip = Math.max(0, E.sip - dt);
  const th = B.theme, grand = !!th.box, humble = !!th.planks, v = showVerdict(B), GOLD = '#e8b545';
  const starting = B.intro > 0, fighting = !B.over && !starting;
  const bored = fighting && S.bored > 4 && !E.rise, keen = fighting && B.exc > 0.5;
  if (fighting && !bored && !keen && T > E.nextSip) { E.sip = 1.5; E.nextSip = T + rand(8, 15); }
  const up = starting || B.over || E.rise > 0;
  // where he is looking: at the fighting; round the stands while a life is being asked for
  const live = B.fighters.filter(f => !out(f)), ax = live.length ? live.reduce((n, f) => n + f.x * 2, 0) / live.length : 214;
  let look = ax < 186 ? -1 : ax > 242 ? 1 : 0;
  if (v && v.begun && !v.done) look = Math.sin(T * 3.2) > 0 ? 1 : -1;
  const blink = Math.sin(T * 0.9 + 1) > 0.985 || (bored && Math.sin(T * 0.5) > 0.6), yawn = bored && Math.sin(T * 0.7) > 0.88;
  // ---- those who attend him, and his chair ----
  if (!S.box || S.boxOf !== th) { S.box = showBoxFolk(B); S.boxOf = th; }
  ctx.drawImage(S.box, 170, 26);
  const Q = S.fig || (S.fig = []), put = (x, y, w, h, c) => Q.push(x, y, w, h, c);
  if (!humble) {
    // the fan, which he keeps going over his master's head
    // The feathers swing about his grip. Join the foot of the fan to the fixed part of its handle.
    const grip = showFanGrip(th), tip = grip - 4 + Math.round(Math.sin(T * 1.6) * 2);
    put(grip, 45, 1, 12, '#6b4f2c');
    for (let i = 0; i < 6; i++) {
      const x = tip + Math.round((grip - tip) * i / 6), end = tip + Math.round((grip - tip) * (i + 1) / 6);
      put(x, 39 + i, end - x + 1, 1, i === 0 ? GOLD : '#9a672d');
    }
    put(grip, 49, 2, 1, GOLD); put(grip, 51, 3, 2, '#bf8961'); put(grip, 52, 2, 1, '#845634');
    showFig(Q, SHOW_FIG.fan, tip - 6, 30, grand ? { f: '#246355', F: '#4fa884', e: '#32449a', y: GOLD } : { f: '#c8bca2', F: '#f8f2e0', e: '#a08d6e', y: '#b8452e' }, false); showLay(ctx, Q);
    if (grand) {      // the lady beside him, who watches when he does and looks away when a man is killed
      const away = v && v.done && v.f.fate === 'dead';
      showFig(Q, SHOW_FIG.lady, 224, 46, Object.assign({ h: '#3a2414', H: '#5a3a22', y: GOLD, Y: '#fff0b0' }, SHOW_SKIN, { s: '#e3b48f', d: '#b88a66' }), away); showLay(ctx, Q);
    }
  }
  // ---- himself ----
  const hy = up ? 39 : bored ? 45 : 44, by = hy + 8;
  const pal = Object.assign({ h: humble ? '#7a6248' : grand ? '#4a3323' : '#bdb6a6', H: humble ? '#94795a' : grand ? '#62452e' : '#d8d2c4', g: humble ? '#5a4632' : grand ? '#33241a' : '#928b7c', b: humble ? '#96704e' : grand ? '#8f6a4c' : '#9c8a72',
    w: grand ? GOLD : '#5a9a3a', W: grand ? '#fff0b0' : '#8fc35a', v: grand ? '#b8862e' : '#3f7a2a',
    T: humble ? '#ddd4ba' : '#f6f1e2', t: humble ? '#cabfa2' : '#e6dec8', u: humble ? '#aea48a' : '#cbc3ac', U: humble ? '#8f866e' : '#a8a08a', n: humble ? '#d2c8ac' : '#eee9da', p: grand ? '#7a3a8e' : humble ? '#8a6a4a' : '#a8452e' }, SHOW_SKIN);
  if (humble) { pal.s = '#c9956a'; pal.d = '#a2744c'; }
  const skin = pal.s, skinD = pal.d, white = pal.n;
  if (grand) Object.assign(pal, { p: th.cloth[0], P: '#b764bd', Q: '#53205d', q: '#37183e' });
  showFig(Q, grand ? SHOW_FIG.picta : SHOW_FIG.toga, 207, by, pal, false);
  // his head: turned to where he looks
  if (blink) pal.k = skinD;
  if (yawn) pal.m = '#5a2a1c';
  if (look) showFig(Q, SHOW_FIG.side, look > 0 ? 211 : 210, hy, pal, look < 0); else showFig(Q, SHOW_FIG.front, 211, hy, pal, false);
  // The two sprays of the wreath turn up at his temples.
  for (const x of [211, 216]) { put(x, hy, 2, 1, pal.w); put(x, hy - 1, 2, 1, pal.w); put(x === 211 ? x + 1 : x, hy, 1, 1, pal.W); }
  // ---- his arms: what he is doing ----
  const rest = () => { put(207, by + 4, 2, 4, skin); put(208, by + 4, 1, 4, skinD); put(207, by + 7, 2, 1, GOLD); put(208, by + 8, 2, 1, skin); };
  const hand = () => { put(219, by + 6, 2, 1, pal.u); put(219, by + 7, 2, 2, skin); put(220, by + 8, 1, 1, skinD); put(219, by + 7, 1, 1, GOLD); };
  const armOut = (thumb) => {            // his right arm held out: thumb -1 turned down, 0 wavering, 1 hidden in the fist
    put(203, by + 1, 5, 3, white); put(203, by + 3, 5, 1, pal.u); put(204, by + 1, 1, 2, pal.p);
    put(199, by + 1, 4, 2, skin); put(199, by + 2, 4, 1, skinD); put(200, by + 1, 1, 2, GOLD);
    put(196, by, 3, 3, skin); put(196, by + 2, 3, 1, skinD); put(196, by + 1, 2, 1, skinD);
    if (thumb < 0) { put(197, by + 3, 1, 2, skin); put(198, by + 3, 1, 1, skinD); }
    else if (thumb === 0) put(Math.sin(T * 11) > 0 ? 195 : 197, Math.sin(T * 7) > 0 ? by - 1 : by + 3, 1, 1, skin);
  };
  const armUp = (cloth) => {             // his right arm up, and the cloth in it
    put(205, by - 1, 3, 3, white); put(205, by + 1, 3, 1, pal.u); put(206, by - 1, 1, 2, pal.p);
    put(204, by - 6, 2, 6, skin); put(205, by - 6, 1, 6, skinD); put(204, by - 5, 2, 1, GOLD);
    put(203, by - 8, 3, 2, skin); put(203, by - 7, 2, 1, skinD);
    if (cloth) {
      const w = Math.round(Math.sin(T * 9) * 1.5), x = 201 + w;
      put(x, by - 12, 6, 3, '#ffffff'); put(x + 1, by - 13, 3, 1, '#ffffff');
      put(x, by - 10, 1, 2, '#d8d8d8'); put(x + 4, by - 11, 1, 2, '#d8d8d8');
      put(203, by - 9, 3, 1, '#ffffff'); put(204, by - 8, 1, 1, '#ffffff');
    }
  };
  if (starting) {
    hand();
    if (B.intro > 0.5) armUp(true); else { armOut(1); if (E.drop < 0) E.drop = 0; }          // he lets the cloth fall, and they begin
  } else if (v && v.done) { hand(); if (v.f.fate === 'spared') armUp(true); else armOut(-1); }
  else if (v && v.begun) { hand(); armOut(0); }
  else if (B.over || E.clap > 0) { const c = Math.sin(T * 12) > 0 ? 1 : 0; put(207, by + 3, 3, 3, white); put(210 + c, by + 4, 3, 2, skin); put(215 - c, by + 4, 3, 2, skinD); put(218, by + 3, 2, 3, pal.t); }      // he applauds
  else if (E.sip > 0) {                                                                     // a cup of wine
    hand();
    if (Math.sin(clamp(1 - E.sip / 1.5, 0, 1) * Math.PI) > 0.5) { put(207, by + 2, 2, 4, white); put(208, by - 1, 2, 4, skin); put(209, by - 4, 4, 2, GOLD); put(209, by - 4, 4, 1, '#fff0b0'); put(210, by - 2, 2, 1, '#b8862e'); }
    else { put(207, by + 4, 2, 3, skin); put(208, by + 6, 3, 2, skin); put(210, by + 4, 4, 2, GOLD); put(210, by + 4, 4, 1, '#7a1f2a'); put(211, by + 6, 2, 1, '#b8862e'); }
  } else if (bored) { hand(); put(207, by + 4, 2, 4, skin); put(208, by, 2, 5, skin); put(209, by, 1, 5, skinD); put(209, by - 2, 3, 2, skin); }      // his chin on his hand
  else if (keen) { put(206, by + 4, 2, 4, skin); put(205, by + 7, 3, 2, skin); put(219, by + 5, 3, 3, pal.t); put(220, by + 7, 3, 2, skin); put(220, by + 8, 3, 1, skinD); }      // both hands on the rail
  else { rest(); hand(); }
  showLay(ctx, Q);
  // the rail of his box, in front of him: of wood at the pits and in a provincial arena; elsewhere of the arena's
  // stone, with a cloth hung over it, red or the Emperor's purple, fringed with gold and a wreath worked on it
  if (humble || th.rough) { R(190, 62, 48, 1, '#94703f'); R(190, 63, 48, 3, '#5e4426'); for (let x = 193; x < 238; x += 7) R(x, 63, 1, 3, '#3a2a1c'); }
  else if (grand) {
    const purple = th.cloth[0];
    R(175, 62, 78, 5, '#421843'); R(175, 62, 78, 1, '#ffe7a1');
    for (let x = 175; x < 253; x += 6) {
      R(x, 63, 5, 3, purple); R(x + 1, 63, 1, 3, '#a554ac');
      R(x + 2, 66, 3, 1, GOLD); R(x + 3, 67, 1, 1, '#ffdb78');
    }
    R(208, 62, 12, 6, '#5b225f'); R(209, 62, 10, 1, GOLD);
    for (const x of [209, 217]) { R(x, 63, 2, 2, '#ffdf79'); R(x, 65, 2, 2, '#bf7e2c'); }
    R(211, 66, 6, 2, GOLD); R(212, 63, 4, 3, '#febf48'); R(213, 64, 2, 2, '#a32a2b');
  } else {
    const rx = 192, rw = 44, cl = '#a8452e';
    R(rx, 62, rw, 1, th.wallTop); R(rx, 63, rw, 3, cl); R(rx, 63, rw, 1, shade(cl, 0.75));
    for (let x = rx + 3; x < rx + rw; x += 6) R(x, 64, 1, 2, shade(cl, 0.8));
    for (let x = rx; x < rx + rw; x += 2) R(x, 65, 1, 1, GOLD);
    R(212, 63, 4, 2, GOLD); R(213, 64, 2, 1, cl);
  }
  // the cloth, falling to the sand
  if (E.drop >= 0 && E.drop < 1.1) {
    E.drop += dt; const q = clamp(E.drop / 1.0, 0, 1), cx = 198 + Math.round(Math.sin(q * 9) * 4 * (1 - q)), cy = Math.round(46 + q * q * 54);
    R(cx, cy, 5, 3, '#ffffff'); R(cx + (Math.sin(q * 14) > 0 ? 1 : -1), cy + 3, 4, 2, '#f0f0f0'); R(cx, cy, 1, 3, '#d8d8d8');
    if (E.drop >= 1.1) S.litter.push({ x: cx, y: cy + 3, col: '#ffffff' }, { x: cx + 2, y: cy + 4, col: '#e8e8e8' });
  }
  // the victor's reward: a palm and a purse, thrown down when the judging is done
  if (B.over && !E.tossed && B.outro > (B.cardAt === undefined ? 1.5 : B.cardAt) - 0.2) {
    E.tossed = true;
    const win = B.fighters.filter(f => f.team === B.winner && !out(f) && !f.g.beast);
    if (win.length && !B.hunt) { const f = win[0]; for (let n = 0; n < 6; n++) showThrow(B, f.x * 2 + rand(-10, 10), f.y * 2 + rand(-4, 5), n < 2 ? 'palm' : 'coin', { x: 204, y: 56, stand: 0 }); }
  }
  // the verdict, written large above his head for the back rows
  if (v && v.done) {
    const spared = v.f.fate === 'spared', a = clamp((v.f.revealAt + 0.75 - B.outro) * 4, 0, 1), x = 207, y = 20;
    ctx.globalAlpha = a;
    R(x - 2, y - 2, 17, 17, Math.sin(T * 16) > 0 ? GOLD : '#fff0b0'); R(x - 1, y - 1, 15, 15, '#1c1310'); R(x, y, 13, 13, spared ? '#efe8d6' : '#7e1b14');
    // The knuckles and the folded fingers show which way his thumb has gone, even in the back row.
    R(x + 1, y + 1, 11, 1, spared ? '#fffaf0' : '#b73f2d'); R(x + 1, y + 11, 11, 1, spared ? '#c9b58b' : '#57211e');
    if (spared) {
      R(x + 3, y + 4, 7, 5, '#96583a'); R(x + 5, y + 9, 4, 2, '#925742');
      for (let i = 0; i < 4; i++) { R(x + 3 + i * 2, y + 3, 1, 4, '#eeb58a'); R(x + 3 + i * 2, y + 3, 1, 1, '#ffdaac'); }
      R(x + 3, y + 6, 2, 2, '#cc8658'); R(x + 4, y + 7, 4, 1, '#f6c596'); R(x + 5, y + 9, 4, 1, GOLD);
    } else {
      R(x + 3, y + 3, 7, 4, '#b67350'); R(x + 3, y + 3, 6, 1, '#f2c196'); R(x + 2, y + 3, 1, 4, '#ffe5a8');
      for (let i = 0; i < 3; i++) R(x + 3 + 2 * i, y + 4, 1, 3, '#e9ad7a');
      R(x + 7, y + 6, 2, 5, '#e9ad7a'); R(x + 8, y + 9, 1, 2, '#fff0c4');
    }
    ctx.globalAlpha = 1;
  }
}

// ---- the wind, and the air over a fight ----
// The wind over a fight is the day's (the gust of yardWeather: drawBattle sets down what the air is doing, B.air),
// and it blows as it does over the province (provWind): from the left, in fronts that cross the ground one after
// another, a gust and then a lull. On a still day there is a breath of it now and then; on a windy one hardly a
// lull. showWind is how hard it is blowing at a place just now, 0 to 1. Whatever hangs or flies asks it: the banners
// on the wall, the pennants on the rim, the flags in the stands, the torches, a camp's smoke and its banner, and
// whatever is on the air out in the country; and the dust from the men's feet and the motes in the light go down
// it (showStep).
function showWind(B, x, y, T) {
  const g = B.air ? B.air.gust || 0 : 0, w = typeof provWind === 'function' ? provWind(x, y, T, g) : 0.5 + 0.5 * Math.sin(T * 0.45 - x * 0.016);
  return Math.min(1, g * 0.5 + w * (0.4 + 0.6 * g));
}
// Whether a place in the picture is open ground. In an arena all of the sand is; out in the province a stone, a
// log or a tree's foot is not (wildOpen, in combat.js, which knows the ground as it was painted).
function showOpen(B, x, y) {
  return !B.wild || wildOpen(B, Math.round(x), Math.round(y)) > 0;
}
// What a wind takes off the ground: sand in an arena, the dust of whatever ground a fight in the country is fought
// on, and where snow lies the snow (fightDust says which). Low streaks of it running before each gust, where the
// gust is and for as long as it is there, and a few light things going over and over with them: straw in an arena,
// leaves in a wood. Only on a windy day, and nothing off wet ground. It is on the ground, under the men.
function showBlown(ctx, B, T) {
  const g = B.air ? B.air.gust || 0 : 0, dry = clamp(1 - (B.wet || 0) / 0.3, 0, 1); if (!(g > 0.05) || !(dry > 0)) return;
  const gy = B.wild ? 98 : 88;
  for (let i = 0; i < 40; i++) {
    const run = i * 83 + T * (150 + (i % 4) * 24), w = 12 + (i % 4) * 5, x = Math.floor(run % 520) - 40, y = gy + 5 + Math.floor(wildHash(i, Math.floor(run / 520), 2203) * (230 - gy));
    const blow = showWind(B, x, y, T); if (blow < 0.5) continue;
    if (poolAt(B, x + (w >> 1), y) || !showOpen(B, x, y) || !showOpen(B, x + (w >> 1), y) || !showOpen(B, x + w, y)) continue;
    const D = fightDust(B, x + (w >> 1), y); if (D === DUST_WET) continue;
    const a = Math.min(0.7, 0.62 * g * (blow - 0.5) * 2 * Math.max(0.6, D.a) * dry); if (a < 0.03) continue;
    const c = D.soft.split(',').map(v => Math.round(+v + (255 - v) * 0.45)).join(',');      // (what is in the air is paler than what lies: the light is in it)
    ctx.fillStyle = `rgba(${c},${a.toFixed(3)})`; ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = `rgba(${c},${(a * 0.55).toFixed(3)})`; ctx.fillRect(x - 5, y, 5, 1); if (i % 2 === 0) ctx.fillRect(x + 3, y - 1, w >> 1, 1);
  }
  const bits = B.wild === 'forest' ? ['#a8762e', '#6f9a4a', '#c9a23a'] : B.wild ? ['#b8a878', '#8a7a52'] : ['#e0cc88', '#8a6a3a'];
  if ((B.lying || 0) < 0.4) for (let i = 0; i < 5; i++) {
    const run = i * 211 + T * (96 + i * 13), x = Math.floor(run % 500) - 30, y0 = gy + 12 + Math.floor(wildHash(i, Math.floor(run / 500), 2207) * (214 - gy));
    const blow = showWind(B, x, y0, T); if (blow < 0.45 || !showOpen(B, x, y0)) continue;
    ctx.fillStyle = bits[i % bits.length]; ctx.globalAlpha = Math.min(1, g * 1.4);
    ctx.fillRect(x, Math.round(y0 - Math.abs(Math.sin(T * 5 + i * 1.7)) * (3 + blow * 6)), 2, 1);
    ctx.globalAlpha = 1;
  }
}
// The shadows of the clouds going over the ground, by day: slowly, and faster in a wind (S.shade: how far they have
// come, kept in showStep), three of them, each at its own pace. A little darker as the sky fills, and gone when it
// has closed over altogether, when there is no sun to throw one; none after dark.
function showShade(ctx, B) {
  const A = B.air, S = B.show; if (!A || !A.sun || !S) return;
  const a = (0.07 + 0.06 * A.over) * (1 - A.night / 0.6) * clamp((0.95 - A.over) * 5, 0, 1); if (!(a > 0.008)) return;
  const gy = B.wild ? 98 : 88, far = S.shade || 0;
  ctx.fillStyle = `rgba(20,24,44,${a.toFixed(3)})`;
  for (let i = 0; i < 3; i++) {
    const rx = 84 + i * 30, ry = 10 + i * 6, cx = ((far * (1 + i * 0.3) + i * 330) % (880 + i * 140)) - rx - 40, cy = gy + 22 + i * 44;
    for (let dy = -ry; dy < ry; dy += 2) {
      const y = cy + dy; if (y < gy || y >= 240) continue;
      const w = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry)) + Math.sin(dy * 0.8 + i * 2.1) * 7); if (w < 2) continue;
      ctx.fillRect(Math.round(cx - w + dy * 1.5), y, w * 2, 2);
    }
  }
}
// The near lip of a ring, seen over the rail or through the scrub. Each end is painted once, facing inwards.
function showRail(B, side, snow) {
  const cv = Object.assign(document.createElement('canvas'), { width: 92, height: 42 }), c = cv.getContext('2d');
  const R = (x, y, w, h, col) => {
    const l = Math.max(0, x), r = Math.min(cv.width, x + w), t = Math.max(0, y), b = Math.min(cv.height, y + h);
    if (r > l && b > t) { c.fillStyle = col; c.fillRect(side ? cv.width - r : l, t, r - l, b - t); }
  };
  const ink = '#19151b', wood = '#482b22', gold = '#be803e', bright = '#ffdb8c', dark = '#351e1d';
  const cap = (x, y, w) => { if (snow) { R(x, y - 1, w, 2, '#94a3be'); R(x + 1, y - 2, w - 2, 2, '#e1e6ed'); } };
  if (!B.wild || B.wild === 'camp') {
    const post = B.wild || B.theme.planks, cloth = !B.wild && B.theme.banners;
    // The rail falls away towards the middle. A length of the house colours hangs over the stone.
    for (let i = 0; i < 21; i++) {
      const x = 4 * i, y = 21 + i;
      R(x, y, 4, 22, ink); R(x, y + 1, 4, 3, post ? '#885534' : '#ac8755');
      R(x, y + 1, 4, 1, post ? '#be844d' : '#e9cb8d'); R(x, y + 5, 4, 9, post ? wood : '#594135');
      if (i % 6 === 0) R(x, y + 2, 1, 11, ink);
      if (cloth && i > 6 && i < 15) {
        R(x, y, 4, 16, B.colD[side]); R(x, y + 1, 4, 3, B.col[side]);
        R(x, y + 1, 4, 1, i === 7 || i === 14 ? bright : '#eda76a');
        R(x, y + 5, 1, 10, '#200f1c88'); R(x, y + 6, 4, 1, gold);
      }
      cap(x, y, 4);
    }
    const x = side ? 14 : 10, y = post ? 5 : 11;
    R(x - 1, y, 16, 42, ink); R(x + 1, y, 12, 42, post ? wood : '#664935');
    R(x + 2, y + 1, 2, 32, '#925930'); R(x + 9, y + 1, 3, 32, dark);
    if (post) {
      for (let i = 0; i < 5; i++) { R(x + i, y - i, 13 - 2 * i, 1, '#a8693a'); R(x + i, y - i, 2, 1, '#e3a256'); }
      for (let i = 0; i < 3; i++) { R(x - 2, 15 + i * 3, 18, 3, dark); R(x - 2, 15 + i * 3, 17, 2, gold); R(x, 15 + i * 3, 6, 1, bright); }
      cap(x + 3, y - 3, 7);
    } else {
      R(x - 3, y, 20, 6, ink); R(x - 2, y + 1, 18, 3, gold); R(x, y + 1, 12, 1, bright);
      R(x - 1, y + 6, 15, 1, '#b9753e'); cap(x - 2, y, 18);
      if (cloth) {
        for (let i = 0; i < 4; i++) {
          R(x + 2 + i, y - 1 - i * 2, 10 - i * 2, 2, dark);
          R(x + 3 + i, y - 1 - i * 2, 8 - i * 2, 2, gold);
          R(x + 3 + i, y - 1 - i * 2, 3, 1, bright);
        }
        R(x + 6, y - 10, 2, 3, bright);
      }
    }
    if (!B.wild) return cv;
  } else if (B.wild !== 'forest') {
    const ruin = B.wild === 'ruin';
    for (let i = 0; i < 4; i++) {
      const x = i * 13, y = 11 + i * 7 + (side ? 3 : 0), w = 26 - i * 2;
      R(x, y, w, 37, ink); R(x, y + 1, w - 2, 9, '#564641'); R(x, y + 1, w - 3, 2, '#987a58');
      R(x + 3, y + 5, 4, 2, '#382c2b'); R(x + 12, y + 4, 2, 1, '#bb9262');
      if (ruin) { R(x - 2, y + 6, w + 2, 2, ink); R(x - 1, y + 6, w, 1, '#97744c'); }
      else for (let j = 0; j < 5; j++) { R(x + j, y - j, w - j * 4, 1, '#675850'); R(x + j, y - j, 3, 1, '#b69a76'); }
      cap(x, y - (ruin ? 0 : 4), ruin ? w : 8);
    }
  }
  // Sprays curve out over the ground. Each bears a few overlapping pairs of leaves and a single pale tip.
  for (let i = 0; i < 13; i++) {
    const seed = i * 3 + side, x = i * 6, d = seed % 4 === 1 ? -1 : 1;
    const n = Math.max(2, (B.wild === 'forest' ? 9 : 5) - Math.floor(i / 2) + Math.floor(4 * wildHash(i, side, 2563)));
    const green = i % 3 ? '#374322' : '#222b17', top = i % 3 ? '#85803a' : '#53572a';
    for (let j = 0; j < n; j++) {
      const u = x + d * Math.round(j * j * 0.12), y = 41 - j * 3;
      R(u - 1, y, 3, 4, '#24251b');
      for (const sign of [-1, 1]) {
        const w = 3 + (seed + j + sign) % 3, v = y + (sign < 0 ? 1 : -1), a = sign > 0 ? u : u - w;
        R(a, v - 1, w, 3, green); R(a + sign * 2, v - 2, w, 2, green);
        R(a + sign * 3, v - 3, w - 1, 1, top);
      }
      if (j === n - 1) { R(u + d, y - 4, 3, 3, green); R(u + d * 2, y - 5, 2, 1, '#b8a955'); cap(u - 2, y - 4, 6); }
    }
  }
  return cv;
}
// The rail passes by faster than the sand. Lower it out of sight before it could hide a fighter.
function showNear(ctx, B, T, finish) {
  const S = B.show, V = B.view;
  if (!S || !V || B.calm) return;
  if (finish && B.slowmo > 0) {
    // The last blow holds the light for a moment. It fades with the slow motion, before the verdict.
    const x = Math.round(B.finish.x * 2), y = Math.round(B.finish.y * 2 - 14);
    const light = ctx.createRadialGradient(x, y, 12, x, y, 142);
    light.addColorStop(0, '#ffd67821'); light.addColorStop(0.42, '#ffdd8400'); light.addColorStop(1, '#25142593');
    ctx.globalAlpha = Math.sin(Math.PI * clamp(B.slowmo / 0.8, 0, 1)); ctx.fillStyle = light; ctx.fillRect(0, 0, 428, 240); ctx.globalAlpha = 1;
  }
  if (V.z >= 1.4 || B.pick || B.take) return;
  const snow = B.lying > 0.3;
  if (!S.rails || S.snowRail !== snow) { S.rails = [showRail(B, 0, snow), showRail(B, 1, snow)]; S.snowRail = snow; }
  const shift = Math.round((214 - (640 - V.ox) / (FINE * V.z)) * 0.22);
  for (let side = 0; side < 2; side++) {
    const x = (side ? 336 : 0) + shift, y = 198 + Math.round((V.z - 1) * 45);
    let k = clamp((1.4 - V.z) / 0.12, 0, 1);
    for (const f of B.fighters) {
      const p = f.pose && poseOf(f), fx = f.x * 2 + (p ? p.ox : 0), fy = f.y * 2 + (p ? p.oy : 0);
      const gap = Math.max(y - fy - 8, Math.abs(x + 46 - fx) - (f.g.beast ? 84 : 70));
      k = Math.min(k, clamp(gap / 18, 0, 1));
    }
    if (k > 0) {
      const rustle = B.wild === 'forest' ? Math.round(2 * showWind(B, x, y, T)) : 0;
      ctx.globalAlpha = k; ctx.drawImage(S.rails[side], x + rustle, y + Math.round((1 - k) * 18)); ctx.globalAlpha = 1;
    }
  }
}

// Where the shadow of a cloud breaks, the sun travels over the field. Paint the light before the men.
function showSun(ctx, B, T) {
  const A = B.air, S = B.show;
  if (!A || !A.sun || A.night > 0.3 || A.rain > 0.05 || B.calm) return;
  const k = (1 - A.night / 0.3) * clamp(1 - A.over * 1.3, 0, 1) * (1 - B.lying * 0.65);
  if (!(k > 0.04)) return;
  // Keep the bands together on one sheet. A low sun throws them further across the sand.
  const lean = B.light === 'dusk' ? -1 : A.early > 0 ? 1 : 0;
  if (!S.sunbreak || S.lean !== lean) {
    S.lean = lean;
    const cv = S.sunbreak = Object.assign(document.createElement('canvas'), { width: 480, height: 164 });
    const c = cv.getContext('2d');
    const glow = c.createLinearGradient(0, 0, 0, 164);
    glow.addColorStop(0, '#ffdf9100'); glow.addColorStop(0.42, '#ffd77e'); glow.addColorStop(1, '#ffe89300');
    c.fillStyle = glow;
    for (const [x, w, a] of [[54, 5, 0.09], [70, 22, 0.13], [97, 4, 0.08], [148, 61, 0.18], [218, 12, 0.15], [245, 4, 0.09], [284, 27, 0.12]]) {
      const d = lean * 70 + (x - 174) * 0.24 - 14;
      for (let y = 0; y < 164; y += 2) {
        const u = y / 164, p = Math.round(70 + x + u * d), span = Math.round(w * (1 + u * 0.55));
        c.globalAlpha = a; c.fillRect(p, y, span, 2);
        c.globalAlpha = a * 0.45; c.fillRect(p - 3, y, span + 6, 2);
        c.globalAlpha = a * 0.22; c.fillRect(p - 7, y, span + 14, 2);
      }
    }
  }
  const x = Math.round(-56 + 65 * Math.sin((S.shade || 0) * 0.012) + 3 * Math.sin(T * 0.7));
  ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = k; ctx.drawImage(S.sunbreak, x, B.wild ? 59 : 46);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

// Early in the day, mist lying along the far ground, moving a little and going as the sun gets up; a wind takes it
// off, and rain lays it. It is in front of whoever stands in it.
function showMist(ctx, B, T) {
  const A = B.air; if (!A || !(A.early > 0) || A.rain > 0.2) return;
  const a = A.early * 0.2 * (1 - A.gust) * (1 - A.over * 0.3); if (!(a > 0.008)) return;
  const gy = B.wild ? 98 : 88;
  // Two depths of mist. Only the low, thin fringe reaches the middle of the fight.
  for (let i = 0; i < 7; i++) {
    const w = 104 + (i % 3) * 36, v = T * (2 + i * 0.65 + A.gust * 6);
    const x = Math.round((v + i * 185) % (428 + w) - w / 2), y = gy - 9 + i * 8;
    const h = i < 3 ? 11 : 6;
    ctx.fillStyle = i < 3 ? '#bbcce5' : '#fff1cd';
    for (let r = -h; r < h; r++) {
      const k = 1 - Math.abs(r) / (h + 1), hw = Math.round(w * 0.5 * Math.sqrt(k));
      const bend = Math.round(8 * Math.sin(i + r * 0.65 + T * 0.6));
      ctx.globalAlpha = a * k * (1.7 - i * 0.15);
      ctx.fillRect(x + bend - hw, y + r, hw * 2, 1);
      ctx.globalAlpha *= 0.48; ctx.fillRect(x + bend - hw - 14, y + r, 14, 1); ctx.fillRect(x + bend + hw, y + r, 10, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// The country a fight is fought in, in the wind. Its picture is painted once (renderWild, in combat.js), and that
// keeps what is leaf in it as it is a dot and two dots downwind (B._sway). The picture is taken in strips, and a
// strip a gust is on has its leaves out downwind: the heads of the trees further than the bushes under them, and
// never held there, but coming back and going again while it blows. Here and there a leaf turns to the light
// (B._leaves), and the grass a gust is on shows the pale of its blades (B._tufts), unless snow lies on it.
function showSway(ctx, B, T) {
  const sw = B._sway;
  if (sw) for (let x0 = 0; x0 < 428; x0 += 16) {
    const w = showWind(B, x0 + 8, 60, T), lv = w > 0.7 ? 2 : w > 0.3 ? 1 : 0; if (!lv) continue;
    const over = Math.sin(T * 9 + x0 * 0.7) > -0.2;
    if (lv === 2) { ctx.drawImage(sw[over ? 1 : 0], x0, 0, 16, 62, x0, 0, 16, 62); ctx.drawImage(sw[0], x0, 62, 16, 178, x0, 62, 16, 178); }
    else if (over) ctx.drawImage(sw[0], x0, 0, 16, 240, x0, 0, 16, 240);
  }
  const lf = B._leaves || [], tick = Math.floor(T * 6);
  for (let i = 0; i < lf.length; i++) {
    const [x, y, c] = lf[i], w = showWind(B, x, y, T); if (w < 0.3 || wildHash(tick, i, 2301) > 0.25 + w * 0.5) continue;
    ctx.fillStyle = `rgba(${c},.85)`; ctx.fillRect(x + (w > 0.7 ? 1 : 0), y, 1, 1);
  }
  if ((B.lying || 0) < 0.3) {
    ctx.fillStyle = 'rgba(240,246,204,.5)';
    for (const [x, y] of B._tufts || []) { const w = showWind(B, x, y, T); if (w < 0.4) continue; ctx.fillRect(x + 1, y - 4, 1, 1); ctx.fillRect(x + 3, y - 5 + (w > 0.75 ? 1 : 0), 1, 2); if (w > 0.75) ctx.fillRect(x - 1, y - 2, 1, 1); }
  }
}

// The blade and the eagle of the two standards on the fight card, sewn in gold between sprays of laurel.
const SHOW_CREST = [
  ['......Y......', '.....Yyo.....', '.....Yyo.....', '.....Yyo.....', '.....Yyo.....', '.....Yyo.....', '.....Yyo.....', '..Y..Yyo..Y..', '..yyYYyYYyy..', '...oooyooo...', '......y......', '......o......', '.....yYy.....'],
  ['.....Yy......', 'Y...yyYo....Y', 'YY...yYo...YY', 'yYY..yYo..YYy', 'oyYYyYYyyYYyo', '.oyyYYYYyyyo.', '..oyyyYyyyo..', '...oyyYyyo...', '.....oyy.....', '....oyYyo....', '....yYyYy....', '....o.y.o....', '......o......'],
];
// Keep one length of cloth in each house's colours. Its hem, fringe and shadow go on the sheet with it.
const showStandards = [];
function showStandard(house, c, cD) {
  const old = showStandards[house];
  if (old && old.c === c && old.cD === cD) return old.cv;
  const cv = Object.assign(document.createElement('canvas'), { width: 23, height: 46 }), ctx = cv.getContext('2d');
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const gold = '#da9b3a', glint = '#ffdf87', bronze = '#975226', dark = shade(cD, 0.7);
  // The cut runs down to a point. Each alternate stitch ends in a little tassel.
  for (let x = 0; x <= 20; x++) {
    const d = Math.abs(10 - x), h = 42 - Math.round(d * 0.7);
    R(x + 2, 2, 1, h, '#260f1980');
    R(x, 0, 1, h, d === 10 ? dark : d === 9 || x === 6 || x === 15 ? cD : d === 8 ? gold : x === 4 || x === 13 ? shade(c, 1.12) : x < 6 || x > 15 ? shade(c, 0.8) : c);
    R(x, h - 4, 1, 1, dark); R(x, h - 3, 1, 1, gold); R(x, h - 1, 1, 1, bronze);
    if (!(x % 2)) { R(x, h, 1, 2 + (x === 10 ? 2 : 0), gold); R(x, h, 1, 1, glint); }
  }
  R(0, 0, 21, 2, '#2c0e1666'); R(2, 3, 17, 1, gold);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const u = 10 + side * (7 - i), y = 18 + i * 2;
      R(u, y, 1, 3, gold); R(u + side, y, 1, 2, glint); R(u - side, y + 1, 1, 1, gold);
    }
    for (let i = 0; i < 4; i++) R(10 + side * (4 - i), 25 + (i >> 1), 1, 1, glint);
    for (const y of [5, 31]) R(10 + side * 6, y, 1, 1, glint);
  }
  const Q = [];
  showFig(Q, SHOW_CREST[house], 4, 10, { Y: '#fff0ac', y: glint, o: gold }, false); showLay(ctx, Q, true);
  R(9, 30, 3, 1, gold); R(10, 29, 1, 3, glint); R(10, 30, 1, 1, '#fff0ac');
  showStandards[house] = { c, cD, cv };
  return cv;
}
// The rod and the ties stay put. A band of the cloth can be laid in one piece until the next row moves another dot.
function showBanner(ctx, x, c, cD, T, blow, house, city) {
  const R = (bx, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(bx, y, w, h); };
  if (house !== undefined) {
    const mid = x + 6, glint = '#ffd379', gold = '#ca892e', cloth = showStandard(house, c, cD);
    const wave = j => Math.round((Math.sin(T * 2.6 + j * 0.26 + x) * (0.6 + blow) + blow * 6) * (j / 42) ** 2);
    for (let j = 0, h; j < cloth.height; j += h) {
      const off = wave(j);
      h = 1; while (j + h < cloth.height && wave(j + h) === off) h++;
      ctx.drawImage(cloth, 0, j, cloth.width, h, mid - 10 + off, 54 + j, cloth.width, h);
    }
    R(mid - 14, 52, 29, 2, '#46201a'); R(mid - 14, 52, 29, 1, gold);
    for (const side of [-1, 1]) {
      const end = mid + side * 14;
      R(end - 1, 51, 3, 3, gold); R(end, 50, 1, 5, gold); R(end - 1, 51, 2, 2, glint);
      for (const d of [3, 9]) { const k = mid + side * d; R(k - 1, 52, 2, 4, '#9f5a27'); R(k - 1, 52, 1, 3, glint); }
    }
    return;
  }
  R(x - 1, 68, 14, 2, '#3a2a1c');
  if (city) R(x - 2, 68, 16, 1, '#efbf65');
  for (let j = 0; j < 13; j++) {
    // (it sways as cloth does that hangs, and a gust has the foot of it out downwind, and shaking)
    const off = Math.round((Math.sin(T * 2.6 + j * 0.55 + x * 0.3) * (0.5 + blow * 1.6) + Math.sin(T * 7.3 + j * 0.9 + x) * blow * 1.1 + blow * blow * 5) * (j / 12)), y = 70 + j;
    if (city) {
      // The city's two little banners bear the prize cup. It goes with each fold of the cloth.
      const a = x + off, light = '#ffe293';
      if (j < 10) {
        R(a, y, 12, 1, '#77251d'); R(a + 1, y, 10, 1, j === 9 ? c : '#ae3825');
        R(a + 1, y, 1, 1, cD); R(a + 10, y, 1, 1, c);
        if (j === 1) R(a + 2, y, 8, 1, light);
        if (j >= 2 && j <= 4) {
          R(a + j + 1, y, 10 - 2 * j, 1, c);
          if (j < 4) for (const k of [2, 9]) R(a + k, y, 1, 1, light);
        }
        if (j === 5 || j === 6) R(a + 5, y, 2, 1, c);
        if (j === 7) R(a + 3, y, 6, 1, light);
      } else for (const k of [0, 8]) R(a + k, y, 4, 1, j === 12 ? c : '#962e20');
    } else {
      const u = x + off;
      if (j < 10) {
        R(u + 1, y + 1, 12, 1, '#2e15194d'); R(u, y, 12, 1, c); R(u, y, 2, 1, cD); R(u + 10, y, 1, 1, cD);
        if (j === 1 || j === 8) R(u + 2, y, 8, 1, '#edbe64');
        if (j >= 3 && j <= 6) { const a = j === 3 || j === 6 ? 1 : 2; R(u + 6 - a, y, a * 2, 1, '#ffe39b'); }
      } else for (const k of [0, 8]) R(u + k, y, 4, 1, j === 12 ? '#edbe64' : c);
    }
  }
}

// One tongue of the hem of the awning, which hangs under the stripe that begins at x: v is what the wind is doing to
// it, from -1 (lifted, the tip of it gone up out of sight) through nothing (hanging as it was cut) to 1 (bellied
// out, and hanging lower). Its edge is darker than the cloth, and a tassel of gold hangs from the point of it.
function showTongue(R, x, c, v) {
  const d = shade(c, 0.7), l = shade(c, 1.1);
  // The hem curls up in a gust. Three knots follow the fold, the middle one hanging lowest.
  const drop = Math.round(2 * v), y = 10 + drop;
  R(x + 1, 8, 22, 1, d);
  if (drop === -2) return;
  // The little shadow beneath each fold lifts with the hem.
  R(x + 4, y, 18, 1, '#28132366'); R(x + 9, y + 1, 8, 1, '#28132350');
  R(x + 3, 8, 18, y - 8, c); R(x + 7, 8, 10, y - 8, l);
  for (const k of [5, 17]) { R(x + k, 8, 2, y - 8, d); R(x + k, 8, 1, y - 8, c); }
  R(x + 3, y - 1, 4, 1, d); R(x + 17, y - 1, 4, 1, d);
  R(x + 6, y, 12, 1, d); R(x + 9, y, 6, 1, '#f4c45b');
  for (const k of [4, 18]) R(x + k, y, 2, 1, '#d99238');
  R(x + 11, y - 1, 2, 1, '#d99238'); R(x + 11, y + 1, 2, 1, '#ffdc7d');
}

// Behind the fighters: the crowd, the editor, cloth in the wind, what lies on the sand, the shimmer of heat.
// What moves in the country behind a fight outside the walls: birds over the hills, things on the air, and at a camp
// the fire, its smoke, and the outlaws' banner.
function showWild(ctx, B, T) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const k = B.wild, seed = B.wseed || 1, S = B.show, day = B.air ? B.air.gust || 0 : 0;
  for (let i = 0; i < 4; i++) {                 // birds
    const bx = ((i * 139 + seed + T * (9 + i * 3)) % 500) - 36, by = 10 + (i * 11 + seed) % 26 + Math.sin(T * 0.8 + i) * 3, f = Math.sin(T * 8 + i * 2) > 0 ? 1 : 0;
    R(bx - 3, by - f, 3, 1, '#2a2a33'); R(bx + 1, by - f, 3, 1, '#2a2a33'); R(bx, by + 1 - f, 1, 1, '#2a2a33');
  }
  if (k === 'rock') for (let i = 0; i < 2; i++) {             // and over a lair, something that waits its turn
    const a = T * 0.5 + i * 3.1, cx = 214 + Math.cos(a) * (60 + i * 20), cy = 20 + Math.sin(a) * 7, f = Math.sin(T * 5 + i) > 0 ? 1 : 0;
    R(cx - 4, cy - f, 4, 1, '#1c1310'); R(cx + 1, cy - f, 4, 1, '#1c1310'); R(cx - 1, cy, 3, 2, '#1c1310');
  }
  // things on the air: leaves in a wood, dust on the rock, ash at a camp, seed-down among the stones
  const col = k === 'forest' ? ['#a8762e', '#6f9a4a', '#c9a23a'] : k === 'rock' ? ['#c9c2ae', '#a39c88'] : k === 'camp' ? ['#d8d4cc', '#8a8478'] : ['#f4f0e0', '#e8e0c8'];
  // (they go across as far as the wind has taken them, S.blown: showStep; and a wind brings more leaves down)
  for (let i = 0; i < (k === 'forest' ? 14 + Math.round(day * 10) : 9); i++) {
    const p = (T * (0.05 + (i % 4) * 0.012) + i * 0.173 + seed * 0.01) % 1, x = ((i * 97 + seed * 3 + ((S && S.blown) || 0)) % 460) - 16 + Math.sin(T * 1.3 + i) * 5;
    const y = k === 'camp' ? 96 - p * 80 : 20 + p * 210;
    ctx.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 1.6) * 0.8;
    R(x, y, k === 'forest' ? 2 : 1, 1, col[i % col.length]); if (k === 'forest' && Math.sin(T * 6 + i) > 0) R(x + 1, y + 1, 1, 1, col[i % col.length]);
  }
  ctx.globalAlpha = 1;
  if (k === 'camp') {
    // (where the fire burns and where the banner flies is the picture's to say: WILD_CAMP, in combat.js)
    const k2 = 0.8 + Math.sin(T * 9) * 0.2, [fx, fy] = WILD_CAMP.fire, [bx, by] = WILD_CAMP.banner;
    ctx.globalCompositeOperation = 'lighter';
    // The glow spreads along the ground, with more of it visible after dark.
    ctx.fillStyle = 'rgba(255,134,46,' + ((B._sun ? 0.043 : 0.083) * k2).toFixed(3) + ')';
    for (let i = 0; i < 6; i++) {
      const r = 39 - i * 6, h = Math.round(r * 0.46);
      for (let j = 0; j < h; j += 2) {
        const w = Math.round(r * Math.sqrt(1 - ((j + 0.5) / h) ** 2)), rows = Math.min(2, h - j);
        ctx.fillRect(fx - w, fy + 4 + j, w * 2, rows); ctx.fillRect(fx - w, fy + 4 - j - rows, w * 2, rows);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // (the fire leans from a gust, its smoke goes flat before one, and their banner hangs when there is none)
    const bl = showWind(B, fx, fy - 6, T), ln = bl > 0.7 ? 2 : bl > 0.35 ? 1 : 0, bb = showWind(B, bx + 8, by + 3, T), droop = 1 - Math.min(1, bb * 4);
    // The flames fork and bend with a gust. The bottom of the kettle catches their light.
    R(fx - 7, fy + 2, 14, 2, '#b23b1c');
    for (let i = -1; i <= 1; i++) {
      const h = 10 - Math.abs(i) * 3 + Math.round(2 * Math.sin(T * 13 + i * 2));
      for (let j = 0; j < h; j++) {
        const u = j / h, x = fx + i * 4 + Math.round(u * (ln * 2 + Math.sin(T * 11 + i * 3 + u * 5) * 1.6)), y = fy + 2 - j, w = Math.round((1 - u) * 3);
        R(x - w, y, w * 2 + 1, 1, u > 0.7 ? '#ea6326' : '#f28b2b');
        if (w > 1) R(x - w + 1, y, w * 2 - 1, 1, i ? '#ffbd42' : '#fff0a6');
      }
    }
    R(fx - 3, fy - 10, 7, 1, k2 > 0.8 ? '#e68032' : '#b65924');
    for (let i = 0; i < 5; i++) {
      const q = (T * 0.93 + i / 5) % 1;
      R(fx + (i % 2 ? 1 : -1) * (6 + Math.sin(T * 5 + i) * 2) + q * bl * 14, fy - 1 - q * 23, 1, 1, q > 0.6 ? '#c25321' : '#ffc258');
    }
    for (let i = 0; i < 4; i++) { const q = (T * 0.3 + i / 4) % 1; ctx.globalAlpha = 0.45 * (1 - q); R(fx - 2 + Math.sin(q * 5 + i) * 4 + q * (8 + 46 * bl), fy - 10 - q * (46 - 16 * bl), 4 + Math.round(q * 5), 3 + Math.round(q * 3), '#cfcac0'); }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { const dy = Math.round((Math.sin(T * 6 - i * 0.8) * (0.4 + bb * 1.5) + Math.sin(T * 11 - i * 1.3) * bb * 0.6) * (i / 11) + droop * i * i / 26); R(bx + 2 + i, by + dy, 1, i > 8 ? 6 : 8, i % 5 < 3 ? '#8a2a20' : '#6a1f18'); }      // their banner
  }
}

// A pool spreads slowly, following the grain of the sand. The light breaks up as the wet middle dries.
function bloodPool(ctx, s, x, y, age) {
  const grow = 1 - Math.pow(1 - Math.min(1, age / 3.5), 2), rx = Math.max(1.5, s.pool * 2 * (0.3 + 0.7 * grow)), ry = Math.max(1, rx * 0.36);
  const rim = s.sn ? '#801912' : age < 6 ? '#65161a' : '#55281e';
  const body = s.sn ? (age < 1.5 ? '#c22a1e' : '#a8221a') : age < 1.5 ? '#b3261c' : age < 6 ? '#8e1b14' : age < 16 ? '#76241a' : '#633024';
  const wet = age < 1.5 ? '#d23a2a' : s.sn || age < 6 ? '#b52a1e' : age < 16 ? '#882d1c' : '#753c28';
  const soak = s.sn ? '#d6545055' : '#78341c44', seed = s.seed || 0;
  const creep = clamp((age - 2.5) / 8, 0, 1);
  for (let row = -Math.floor(ry); row <= Math.floor(ry); row++) {
    const span = rx * Math.sqrt(1 - row * row / (ry * ry + 0.5)), rough = Math.min(1.8, span * 0.3);
    const left = x - Math.round(span + rough * Math.sin(seed + row * 1.7));
    const right = x + Math.round(span + rough * Math.cos(seed - row * 2.4));
    const w = right - left + 1, v = y + row, grain = (x + 3 * row + y) & 3;
    const reach = Math.round(creep * (2 + grain));
    if (reach) {
      ctx.fillStyle = soak; ctx.fillRect(left - reach, v, w + reach + 1, 1);
      if (reach > 1) ctx.fillRect(right + grain + 1, v, 1, 1);
    }
    ctx.fillStyle = rim; ctx.fillRect(left, v, w, 1);
    if (w > 3) { ctx.fillStyle = body; ctx.fillRect(left + 1, v, w - 2, 1); }
    if (w > 7 && Math.abs(row) <= ry * 0.65) {
      ctx.fillStyle = wet; ctx.fillRect(left + 2 + grain, v, Math.round(w * 0.45), 1);
    }
    if (age > 5 && w > 6 && grain !== 1) {
      ctx.fillStyle = s.sn ? '#e4948b' : '#aa6341'; ctx.fillRect(grain ? right - 2 : left + 2, v, 1, 1);
    }
  }
  if (age < 5 && rx > 3) {
    const u = x - Math.round(rx * 0.53), v = y - Math.round(ry * 0.45);
    ctx.fillStyle = age < 1.5 ? '#ff8d71' : '#d04b33';
    ctx.fillRect(u, v, Math.max(1, Math.round(rx * 0.34)), 1); ctx.fillRect(x, v + 1, 1, 1);
    if (rx > 7) ctx.fillRect(x + Math.round(rx * 0.39), y + 1, 2, 1);
  }
}

// A drop flattens where it struck. The flecks that jump ahead of it come down and stay there.
function showBlood(ctx, B, T) {
  for (const marks of [B.stains, B.spatter || []]) for (const s of marks) {
    const age = Math.max(0, T - (s.t || 0)), x = Math.round(s.x * 2), y = Math.round(s.y * 2);
    // Keep the snow it fell on, even when feet have since trodden the patch bare.
    if (s.sn === undefined) s.sn = fightSnow(B, x, y) > 0.4 ? 1 : 0;
    if (s.pool) { bloodPool(ctx, s, x, y, age); continue; }
    if (s.k === undefined) s.k = Math.floor(wildHash(x, y, 2401) * 256);
    const k = s.k, d = s.d || (k & 1 ? 1 : -1), size = s.tall || s.w >= 3 ? 3 : s.w >= 2 ? 2 : 1;
    const run = Math.min(1, age / 0.18), spread = Math.round((size - 1) * run);
    const back = s.d ? spread : size - 1, front = size + spread + (s.d ? Math.round(run * (size + (k >> 5 & 1))) : 0);
    const left = x - (d > 0 ? back : front - 1), w = back + front;
    if (age > 2.5) {
      const reach = Math.min(2, Math.round((age - 2.5) * 0.35));
      ctx.fillStyle = s.sn ? (reach < 2 ? '#d6545022' : '#d6545044') : reach < 2 ? '#78341c19' : '#78341c33';
      ctx.fillRect(left - reach, y, w + 2 * reach, 2);
      if (size > 1) ctx.fillRect(left, y - 1, w, 1);
    }
    const red = age < 1.2 ? '#c22a1e' : s.sn ? '#a8221a' : age < 5 ? '#8e1b14' : age < 14 ? '#76241a' : '#633024';
    ctx.fillStyle = age < 5 || s.sn ? '#71151a' : '#55281e';
    ctx.fillRect(left, y, w, 1);
    if (size > 1 || k & 4) ctx.fillRect(x - spread, y + 1, 1 + spread * 2, 1);
    ctx.fillStyle = red;
    ctx.fillRect(left + (d > 0 && w > 1 ? 1 : 0), y, Math.max(1, w - 1), 1);
    if (size > 1) {
      const top = size + (k & 1), bottom = 2 + (k >> 1 & 1);
      ctx.fillRect(x + (d > 0 ? -spread : 1 + spread - top), y - 1, top, 1);
      if (size === 3) ctx.fillRect(x + (d > 0 ? -1 : 2 - bottom), y + 1, bottom, 1);
    }
    if (s.d || size > 1) {
      const rise = Math.round(4 * run * (1 - run) * (size + 1));
      const far = x + d * Math.round(run * (size * 3 + (k & 3)));
      ctx.fillRect(far, y + (k & 4 ? 1 : -1) - rise, 1, 1);
      if (size > 1) ctx.fillRect(x - d * Math.round(run * (size + 1)), y + (k >> 3 & 1) - rise, 1, 1);
      if (size === 3) ctx.fillRect(far + d * 2, y + 2 - rise, 1, 1);
    }
    if (age < 1.2) { ctx.fillStyle = '#f67356'; ctx.fillRect(x, y, 1, 1); }
  }
}

function showBack(ctx, B, T) {
  const S = B.show || showInit(B);
  showStep(B, T);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const th = B.theme, v = showVerdict(B);
  const cheer = 0.15 + clamp(B.exc, 0, 1) * 0.85 + (B.over ? 0.5 : 0);
  const bored = S.bored > 7;
  let vi = 0; if (v) vi = B.fighters.indexOf(v.f);
  // Most of them sit as the picture of the stands has them. Whoever does not is taken out of it, the stone of his
  // place laid back over him (B._bare), and laid on as he is now from the sheet of what he is at (crowdPose, which
  // paints the whole crowd at it once): all of the one before any of the other, since an arm that one of them has
  // up is over his neighbour's place, and would be taken out with him.
  const moved = S.moved || (S.moved = []), poses = S.poses || (S.poses = {}), bare = B._bare; moved.length = 0;
  // (A sheet is the whole crowd painted once, thousands of blocks; painted when it is first wanted, it is a frame that
  // stumbles in the thick of the fight, when the crowd first gets to its feet. So while the fight is being announced,
  // which asks little of a frame, one sheet a frame is painted ahead. In a browser only: the stand-in page the tests
  // paint on has them painted when they are wanted, as it always had.)
  if (bare && B.intro > 0 && B.crowd.length && typeof CanvasRenderingContext2D === 'function') { const k = Object.keys(CROWD_POSE).find(q => !poses[q]); if (k) poses[k] = crowdPose(B, k); }
  for (let i = 0; i < B.crowd.length; i++) {
    const p = B.crowd[i]; let pose = '';
    if (B.fatal && B.fatal.t >= B.fatal.second + 0.09 + Math.abs(p.x - B.fatal.f.x * 2) / 520) {
      pose = p.side === B.fatal.f.team ? 'slump' : Math.sin(T * 13 + p.ph) > 0 ? 'cheer1' : 'cheer0';
    } else if (v && v.begun && (v.done || v.k > p.h * 0.35)) {
      // each of them votes: a waved cloth to spare him, a turned thumb for the sword
      const lean = v.f.fate === 'spared' ? 0.5 + 0.5 * v.k : 0.5 - 0.5 * v.k;
      const mercy = v.done ? v.f.fate === 'spared' : ((p.h * 7.3 + vi * 0.37) % 1) < lean;
      pose = !mercy ? 'no' : Math.sin(T * 10 + p.ph) > 0 ? 'yes1' : 'yes0';
    } else if (p.slump > 0 && !p.stand) pose = 'slump';      // his man is in trouble: he sits with his head in his hands
    else if (p.stand > 0) pose = Math.sin(T * 12 + (B.exc > 0.75 ? 0 : p.ph)) > 0 ? 'cheer1' : 'cheer0';      // on his feet, both arms going: all together when the whole place is roaring
    else if (!bored && Math.sin(T * p.sp + p.ph) > 1 - cheer * 1.4) pose = !(p.cloth && S.joy[p.fan] > 0.3) ? 'bob' : Math.sin(T * 9 + p.ph) > 0 ? 'wave1' : 'wave0';      // half out of his seat; and if his side is doing well, out comes the cloth
    if (pose) { p.pose = pose; p.cell = i; moved.push(p); }
  }
  if (bare) for (const p of moved) ctx.drawImage(bare, p.x - 1, p.y - 9, 5, 9, p.x - 1, p.y - 9, 5, 9);
  if (bare) for (const p of moved) ctx.drawImage(poses[p.pose] || (poses[p.pose] = crowdPose(B, p.pose)), (p.cell % CROWD_CELL) * 11, Math.floor(p.cell / CROWD_CELL) * 15, 11, 15, p.x - 3, p.y - 15, 11, 15);
  // the flags of each side: high and flying while their man is on top, down and hanging when he is not
  for (const fl of (S.flags || [])) {
    const p = fl.p, joy = S.joy[fl.side], up = joy > 0.2, c = B.col[fl.side], cD = B.colD[fl.side];
    const sway = up ? Math.round(Math.sin(T * 3 + p.ph) * 2) : 0, top = p.y - (up ? 26 : 19);
    for (let i = 0; i < (up ? 17 : 10); i++) R(p.x + 4 + Math.round(sway * (1 - i / 17)), top + i, 1, 1, '#3a2a1c');
    const fw = up ? 0.8 + showWind(B, p.x, p.y, T) * 1.1 : 0;
    if (up) for (let i = 0; i < 9; i++) { const dy = Math.round(Math.sin(T * 7 - i * 0.8 + p.ph) * fw * (i / 8)); R(p.x + 5 + sway + i, top + dy, 1, 6, i % 4 === 3 ? cD : c); if (i === 2 || i === 5) R(p.x + 5 + sway + i, top + 2 + dy, 1, 2, 'rgba(255,255,255,.4)'); }
    else { R(p.x + 5, top, 2, 7, c); R(p.x + 5, top, 1, 7, cD); }
  }
  // the men with trays, on the stairs
  // (each is one of the crowd on his feet, in the light of where he has got to: he looks to the seats he has stopped
  // at, and holds a loaf up to them)
  for (const v of (S.sellers || [])) {
    const m = v.man, sold = v.wait > 0, bob = sold ? 0 : (Math.sin(T * 10 + v.x) > 0 ? 1 : 0), y = Math.round(v.y) - bob, cry = sold && Math.sin(T * 2.2 + v.x) > 0.2;
    if (m.y !== y) { m.y = y; crowdTones(B, m); }
    m.turn = sold ? (Math.sin(T * 0.9 + v.x) > 0 ? 1 : -1) : 0;
    drawSpectator(ctx, m, 3, cry ? 'cloth' : '', 0, cry ? '#e0c48a' : null);
    R(v.x, y - 8, 1, 1, m.trimD); R(v.x + 2, y - 8, 1, 1, m.trimD);                                                                   // the strap round his neck
    R(v.x - 2, y - 6, 7, 1, m.trim); R(v.x + 4, y - 6, 1, 1, m.trimD); R(v.x - 2, y - 7, 2, 1, '#e0c48a'); R(v.x + 1, y - 7, 1, 1, '#b8452e'); if (!cry) R(v.x + 3, y - 7, 2, 1, '#e8dcc0');      // the tray, and what is on it
  }
  // what stands before the crowd, the awning and the box (kept by renderBackdrop), with the snow that lies on them (renderArenaSnow)
  if (B._fore) { ctx.drawImage(B._fore, 0, 0); if (B._snowF && B.lying > 0.03) { ctx.globalAlpha = B.lying; ctx.drawImage(B._snowF, 0, 0); ctx.globalAlpha = 1; } }
  // what they shout: a word going up from the stands, in the colour of the side it comes from
  if (S.shouts && S.shouts.length) {
    ctx.font = 'bold 5px Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const c of S.shouts) {
      if (c.t < 0) continue;
      const k = c.t / c.dur, x = clamp(c.x, 20, 408), y = c.y - k * 7, w = ctx.measureText(c.word).width;
      // (not where it would lie under a plate of the interface or a line of the telling: B._hud, which drawBattle keeps, has where those are on the glass)
      { const V = B.view || { z: 1, ox: 0, oy: 0 }, gx = v => (v * FINE * V.z + V.ox) / SCALE, gy = v => (v * FINE * V.z + V.oy) / SCALE, b = [gx(x - w / 2 - 2), gy(y - 5), gx(x + w / 2 + 2), gy(y + 3)];
        if (B._clock && b[0] < B._clock[2] && B._clock[0] < b[2] && b[1] < B._clock[3] && B._clock[1] < b[3]) continue;
        if ((B._hud || []).some(p => b[0] < p[2] && p[0] < b[2] && b[1] < p[3] && p[1] < b[3])) continue;
      }
      ctx.globalAlpha = Math.min(1, k * 8) * Math.min(1, (1 - k) * 3);
      ctx.fillStyle = 'rgba(12,8,5,.78)'; ctx.fillRect(x - w / 2 - 2, y - 5, w + 4, 7); ctx.fillRect(x - 1, y + 2, 2, 1);
      ctx.fillStyle = c.side >= 0 ? shade(B.col[c.side], 1.5) : '#fff0c8'; ctx.fillText(c.word, x, y);
    }
    ctx.globalAlpha = 1;
  }
  if (B.wild) showWild(ctx, B, T);
  if (!B.wild) {                      // the editor, the banners and the pennants belong to an arena
  showEditor(ctx, B, T);
  // heat: by day the foot of the wall and the far sand swim a little. Not after dark, nor under cloud, nor in winter,
  // nor while snow lies (the rows are bare sand, and would show through it).
  let hot = true;
  if (typeof yardSky === 'function' && typeof yardWeather === 'function' && typeof sceneClock === 'function') { const sky = yardSky(sceneClock()), wx = yardWeather(sceneClock()); hot = !!sky.sun && sky.night < 0.15 && !(wx.over > 0.5) && !(wx.white > 0.02) && !(typeof sceneSeason === 'function' && sceneSeason() === 3); }
  if (hot && !B.wet && B.light !== 'dusk' && B.shake <= 0.2 && B._bg) {
    // Take short strips from the backdrop before the men are laid on it. A pocket of hot air climbs
    // the wall and bends with the wind, even when the view has come close.
    for (let i = 0; i < 6; i++) {
      const x = i * 70 + 4, wind = showWind(B, x, 90, T);
      for (let j = 0; j < 3; j++) {
        const u = (T * 0.9 + i * 0.31 + j * 0.33) % 1, y = 98 - Math.floor(18 * u);
        const s = Math.sin(T * 4 + i * 1.9 + j * 2.3);
        if (Math.abs(s) < 0.56) continue;
        const left = x + Math.round(wind * u * 12), w = 28 + (i + j) % 3 * 10;
        ctx.globalAlpha = Math.sin(u * Math.PI) * 0.8;
        ctx.drawImage(B._bg, left, y, w, 1, left + (s > 0 ? 1 : -1), y, w, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
  // (each of them by the wind where it hangs: so a gust is seen to cross the arena, one banner after the next)
  // A banner hangs twenty-four dots on from its pier. In a greater arena
  // each house flanks the gate as well, with a pennant between its two standards.
  { const bay = i => ARENA_PIERS[i] + 24;
    for (const i of th.banners ? [0, 1, 2, 4, 5, 6] : [0, 6]) {
      const t = i > 3 ? 1 : 0, pennant = i === 1 || i === 5;
      showBanner(ctx, bay(i), pennant ? '#d9a441' : B.col[t], pennant ? '#a87a26' : B.colD[t], T + bay(i), showWind(B, bay(i), 76, T), pennant || th.planks ? undefined : t, pennant && th.city);
    }
  }
  // The awning of a great arena: its hem hangs in a row of tongues, one to each stripe (arenaAwning paints the
  // stripes), and where a gust is on it they lift and belly by turns, the ripple of it running along the cloth.
  // Still, they hang as they were cut; and with snow lying on it, it does not stir.
  if (th.awning) for (let x = -4, n = 0; x < 428; x += 24, n++) {
    const blow = (B.lying || 0) < 0.3 ? showWind(B, x + 12, 6, T) : 0;
    showTongue(R, x, th.cloth[n % 2], blow < 0.25 ? 0 : Math.sin(T * 6 - x * 0.09) * blow);
  }
  if (!th.awning && th.crowd >= 0.7) for (const x of [45, 129, 297, 381]) {          // pennants along the rim, on a pier of the gallery or standing over the back wall: out and snapping in a gust, and hanging down the pole when the air is still
    const top = th.rough ? 0 : 3;
    R(x, top, 1, 22 - top, '#3a2a1c');
    const bl = showWind(B, x, 6, T), droop = 1 - Math.min(1, bl * 4);
    R(x - 1, top, 3, 1, '#ffdf87');
    for (let i = 0; i < 9; i++) {
      const dy = Math.round((Math.sin(T * 6 - i * 0.9 + x) * (0.4 + bl * 1.4) + Math.sin(T * 11 - i * 1.4 + x) * bl * 0.6) * (i / 8) + droop * i * i / 14);
      const u = x + 1 + i, y = top + 1 + dy;
      R(u, y, 1, i > 5 ? 3 : 4, i % 4 < 2 ? '#d9a441' : '#b8452e');
      R(u, y, 1, 1, i % 4 < 2 ? '#ffe39b' : '#e87343');
    }
  }
  }
  if (!B.wild && !(B.lying > 0.03)) showTracks(ctx, B, S, T);
  // The heel cuts a groove and pushes a little bank of sand ahead of it.
  for (const c of B.scuffs || []) {              // the sand as it has been used: heels dragged through it, a man fallen on it
    if (c.sv > 0.45) continue;      // (in snow it is the snow that keeps it: snowDrag, snowHollow)
    if (poolAt(B, c.x * 2, c.y * 2)) continue;      // (and standing water keeps nothing)
    const age = T - c.t, k = clamp(age / 0.25, 0, 1), len = Math.round(c.len * 2 * k), x = Math.round(c.x * 2), y = Math.round(c.y * 2);
    if (!len) continue;
    const x0 = c.wide ? x - (len >> 1) : c.dir > 0 ? x - len : x, lip = c.dir > 0 ? x0 + len : x0;
    const mud = B.wet > 0.3, dark = mud ? '#422a1c80' : '#703a1966', light = mud ? '#dab88688' : '#fff0b988';
    R(x0, y - 1, len, 1, dark); R(x0, y, len, 1, light);
    if (len > 4) R(x0 + 2, y + 1, len - 4, 1, '#67351738');
    if (c.wide && len > 6) {
      R(x0 + 2, y - 3, len - 4, 1, dark); R(x0 + 3, y + 3, len - 6, 1, light);
      R(x0 + 1, y - 2, len - 2, 5, '#61331421');
    }
    R(lip - 1, y - 2, 3, 3, dark); R(lip - 1, y - 2, 2, 1, light);
    for (let j = 0; j < 5; j++) {
      const u = lip + c.dir * Math.round((2 + j) * k), v = y + (j * 3 % 7) - 3 - Math.round(4 * k * (1 - k) * (j + 1));
      R(u, v, j & 1 ? 2 : 1, 1, j & 1 ? dark : light);
    }
  }
  showBlood(ctx, B, T);
  showLitter(ctx, S, T);
  for (const o of S.thrown) if (o.t > 0.5) {
    const p = showFlight(B, o, T), depth = Math.round(92 + (o.y1 - 92) * o.t);
    R(p.x - 1, depth + 1, o.t > 0.85 ? 4 : 2, 1, o.t > 0.85 ? '#3c201d55' : '#3c201d33');
  }
  for (const p of B.props) showHelmet(R, B, p, T);
  showBlown(ctx, B, T);       // what the wind takes off the ground
  showShade(ctx, B);          // and the shadows of the clouds going over it
  showSun(ctx, B, T);
}

// A helmet torn off leaves at the height of its wearer and turns in the direction of the blow.
// The first landing checks its roll. It hops once more and lies on its side, its face empty.
const HELMS_DOWN = new WeakMap();
function showHelmet(R, B, p, T) {
  const down = HELMS_DOWN.get(p);
  if (down && T >= down.t && down.col === B.col[p.team] && down.dark === B.colD[p.team]) {
    for (const r of down.paint) R(...r);
    return;
  }
  const age = T - p.t, flight = clamp(age / 0.42, 0, 1), hop = clamp((age - 0.42) / 0.19, 0, 1);
  const along = 0.8 * flight + 0.2 * hop, dir = p.x < p.x0 ? -1 : 1, face = p.facing || -dir;
  const x = Math.round(2 * (p.x0 + (p.x - p.x0) * along)), floor = Math.round(2 * (p.y0 + (p.y - p.y0) * along));
  const turn = dir * Math.PI * (2.12 * flight + 0.38 * hop), cs = Math.cos(turn), sn = Math.sin(turn);
  const high = 37 * (B.wild ? 1 : arenaManScale(p.y0));
  const lift = (1 - flight) * (high - 8 + 56 * flight) + 18 * hop * (1 - hop);
  // Lay out the very helmet he wore. Read the sheet backwards through the turn so the rim
  // has no holes and each dot keeps its colour. The hair trails behind the turning bowl.
  const sheet = [], col = B.col[p.team], edge = '#3b2a1b';
  const dot = (a, b) => (b + 16) * 32 + a + 16;
  const put = (a, b, w, h, c, on) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = dot(Math.round(a) + i, b + 37 + j);
      sheet[k] = c;
      if (!on) { sheet[k - 1] ||= edge; sheet[k + 1] ||= edge; sheet[k - 32] ||= edge; sheet[k + 32] ||= edge; }
    }
  };
  put(1, -34, 3, 4, '#1c1310', true);
  helmRects(put, p.mat, p.cls, col, B.colD[p.team], hexShade(col, 1.3), ITEM_MAT.indexOf(p.mat) >= 4, -dir * face * (1 - hop), p.relic);
  // Put the lowest dot on the sand, whichever way the crest fell.
  const half = Math.max(3, 8 - Math.round(lift / 7));
  const paint = [[x - half, floor - 1, half * 2, 2, 'rgba(0,0,0,.2)']];
  let bottom = 0;
  for (let j = -14; j <= 14; j++) {
    let last, start;
    for (let i = -14; i <= 15; i++) {
      const a = i + 0.5, b = j + 0.5;
      const c = sheet[dot(Math.floor(face * (a * cs + b * sn)), Math.floor(b * cs - a * sn))];
      if (last === c) continue;
      if (last) { paint.push([x + start, j, i - start, 1, last]); bottom = j; }
      last = c; start = i;
    }
  }
  const y = floor - Math.round(lift + 8 + (bottom - 8) * flight * flight);
  for (let i = 1; i < paint.length; i++) paint[i][1] += y;
  if (hop === 1) HELMS_DOWN.set(p, { t: p.t + 0.61, col, dark: B.colD[p.team], paint });
  for (const r of paint) R(...r);
}

// In front of the fighters: what is in the air.
function showFront(ctx, B, T) {
  const S = B.show; if (!S) return;
  for (const p of S.puffs) {
    const k = p.life / p.max, r = p.r + Math.round((1 - k) * 3);
    const D = p.d || DUST_SAND;      // (of whatever was under the foot that raised it: see fightDust, in combat.js)
    // (a puff, not a box: narrower at the top and a little at the foot, and lighter along the top of it once it has any size)
    const x = Math.round(p.x) - r, y = Math.round(p.y - (1 - k) * 7) - r, cap = r > 2 ? 2 : 1;
    ctx.fillStyle = `rgba(${D.soft},${(0.42 * D.a * k).toFixed(3)})`;
    ctx.fillRect(x + cap, y, r * 2 - cap * 2, 1); ctx.fillRect(x, y + 1, r * 2, r - 1); ctx.fillRect(x + 1, y + r, r * 2 - 2, 1);
    if (!B.wild && D === DUST_SAND) {
      // A gust combs the crest out into a curl. The last grains fall clear of it.
      const wind = showWind(B, x, y, T), u = 1 - k, dx = Math.round(wind * 8 * u);
      const top = y - 1 - Math.round(u * 4 * wind);
      ctx.fillStyle = 'rgba(255,221,145,' + 0.29 * k + ')';
      ctx.fillRect(x + dx, top, r * 2, 2); ctx.fillRect(x + dx + cap, top - 1, r, 1);
      ctx.fillStyle = 'rgba(255,243,196,' + 0.8 * k + ')';
      ctx.fillRect(x + dx + r, top - 2, 1, 1); ctx.fillRect(x + dx + r * 2 + 1, y + r, 1, 1);
      if (wind > 0.5) ctx.fillRect(x + dx + r * 2 + 3, top + Math.round(4 * u * u), 2, 1);
    }
    if (r > 2) { ctx.fillStyle = `rgba(255,255,255,${(0.1 * D.a * k).toFixed(3)})`; ctx.fillRect(x + cap, y, r, 1); }
  }
  // When the crowd has a victor, petals drift in from the seats. Use the
  // ceremony clock, so that a pause holds them still along with the fighters.
  if (B.over && B.winner === 0 && B.outro > 0.7 && !B.wild && !B.blunt) {
    const t = B.outro - 0.7;
    for (let i = 0; i < 160; i++) {
      const y = Math.round((t * (35 + i % 27) + 227 - (i * 83 % 227)) % 227);
      if (y > t * (35 + i % 27)) continue;
      const x = Math.round((i * 113) % 428 + Math.sin(i + t * 2.7) * 9);
      const cols = SHOW_GIFTS.petal, petal = showGift('petal', cols[i % cols.length], Math.floor(i + t * 9));
      ctx.drawImage(petal, x - (petal.width >> 1), y);
    }
  }
  for (const o of S.thrown) {
    const p = showFlight(B, o, T), piece = showGift(o.kind, o.col, p.turn);
    ctx.drawImage(piece, p.x - (piece.width >> 1), p.y + 1 - piece.height);
  }
  showMist(ctx, B, T);
  // Motes drifting in the light. It is the sun that shows them: so not after dark, fewer to be seen as the sky clouds
  // over, and none in rain or falling snow, which lay them. (A bout to the death always has its low sun, but for the weather.)
  let sun = 1;
  if (typeof yardSky === 'function' && typeof yardWeather === 'function' && typeof sceneClock === 'function') {
    const dusk = B.light === 'dusk', sky = dusk ? null : B.wild && typeof provSky === 'function' && typeof G !== 'undefined' && G && G.field ? provSky() : yardSky(sceneClock()), wx = yardWeather(sceneClock());
    sun = (dusk || sky.sun) && !(wx.rain > 0.05) && !(wx.snow > 0.05) ? (dusk ? 1 : clamp(1 - sky.night * 3, 0, 1)) * clamp(1 - (wx.over || 0) * 1.3, 0, 1) : 0;
  }
  if (!(sun > 0.04)) return;
  const dusk = B.light === 'dusk';
  ctx.fillStyle = dusk ? '#ffdcaa' : '#fff6d6';
  for (const m of S.motes) {
    const drift = Math.sin(T * 0.9 + m.ph), near = m.y > 178, x = Math.round(m.x), y = Math.round(m.y + drift * (near ? 7 : 4));
    ctx.globalAlpha = (near ? 0.49 : 0.32) * sun * (0.72 + 0.28 * Math.sin(T * 3 + m.ph));
    ctx.fillRect(x, y, near && drift > 0 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 1;
}
