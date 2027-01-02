'use strict';
// The fight: its rules, in real time, and its pixel-art rendering. Every man fights for himself, by his skills, his
// kit and the dice; except one, where the player is fighting with his own hands (B.hands), and that one is his to
// move, to strike with and to guard (B.me: see "the man the player fights as", below).
// Coordinates are in a 320x180 space; the canvas is drawn at 3x.

const ARENA = { x0: 12, x1: 201, y0: 54, y1: 112 };
const TEAM_COL = ['#c23b2e', '#2f6db8'];
const TEAM_DARK = ['#7e241c', '#1d4577'];
const SCALE = 4;   // canvas pixels per interface unit (HUD, text)
const FINE = 3;    // canvas pixels per sprite pixel
const WORLD = 6;   // canvas pixels per world unit (two sprite pixels)
const Z = WORLD / SCALE;

// one look per arena tier, from a village palisade to the imperial amphitheatre (planks: a pit, of earth and logs;
// rough: the stone of the place, roughly laid; marble; cloth: the two colours of its awning; box: the Emperor's)
const THEMES = [
  { stands: '#2e2a22', step: '#25211b', wall: '#7a5a34', wallTop: '#94703f', wallLine: '#5e4426', sand: '#cfae6f', crowd: 0.35, planks: true },
  { stands: '#35261f', step: '#2a1d18', wall: '#a88f66', wallTop: '#c4ab7c', wallLine: '#8f7650', sand: '#d9b877', crowd: 0.7, rough: true },
  { stands: '#35261f', step: '#2a1d18', wall: '#b89b6e', wallTop: '#d8c08e', wallLine: '#a3875c', sand: '#d9b877', crowd: 1, banners: true, city: true },
  { stands: '#3a2c26', step: '#2e221d', wall: '#d6ccb8', wallTop: '#f0e8d6', wallLine: '#b5aa94', sand: '#e0c283', crowd: 1, banners: true, awning: true, marble: true, great: true, cloth: ['#b8452e', '#e8d7b0'] },
  { stands: '#3a2c26', step: '#2e221d', wall: '#d6ccb8', wallTop: '#f0e8d6', wallLine: '#b5aa94', sand: '#e0c283', crowd: 1, banners: true, awning: true, marble: true, cloth: ['#7a3a8e', '#e8d7b0'], box: true },
];

const out = f => f.down || f.yielded;
// Queues a sound for the page to play: its name, its strength, where across the sand it happens (-1 left to 1 right), and its kind.
function snd(B, n, v, at, kind) { if (B.snd.length < 40) B.snd.push([n, v || 1, at ? (at.x - (ARENA.x0 + ARENA.x1) / 2) / (ARENA.x1 - ARENA.x0) * 1.5 : 0, kind || '']); }

// The least time between two blows, however quick his weapon and his hands: a man with two blades and the most Agility comes near it.
const QUICKEST_BLOW = 0.3;
const MAN_TALL = 45;      // height in dots before the figure is fitted to its scene
function makeFighter(g, team, i, n, fld) {
  fld = fld || ARENA;
  const c = CLASSES[g.cls] || BEASTS[g.cls], s = g.stats;
  const has = t => g.traits.includes(t);
  const mh = maxHp(g);
  const gs = gearStats(g);
  // three skills: Strength is the weight of a blow, Agility its speed and his feet, Skill his aim and his guard
  let dmg = (c.dmg + s.str * 0.38) * (1 + gs.edge);      // (and his weapon adds its share: WEAPON_EDGE)
  let atk = c.atkTime * (1.15 - s.agi * 0.012);
  let dodge = c.dodge + s.agi * 0.0065 + gs.dodge;
  let block = c.shield ? c.block + s.skl * 0.0075 + gs.block : 0;      // (0.0095 a point once: the shields ran away from the rest above a budget of 60)
  let acc = 0.80 + s.skl * 0.0085, crit = (c.crit || 0.05) + s.skl * 0.006;
  let show = 1;
  if (has('brute')) { dmg *= 1.12; dodge -= 0.04; }
  if (has('quick')) atk *= 0.9;
  if (has('keen')) crit += 0.06;
  if (has('nervous')) acc -= 0.05;
  if (has('showy')) show *= 1.4;
  if (has('laureate')) show *= 1.5;
  if (has('embittered')) dmg *= 0.92;
  if (has('guarded')) { dodge += 0.05; if (c.shield) block += 0.05; }
  if (has('watchful')) { dodge += 0.03; if (c.shield) block += 0.03; }
  if (has('oldschool')) acc += 0.05;
  if (has('bloodoath')) dmg *= 1.08;
  if (has('twoshares')) { dmg *= 1.04; acc += 0.03; }
  if (has('provider')) { dodge += 0.03; crit += 0.03; }
  if (has('pitfighter') && n === 1) dmg *= 1.08;
  if (has('reaver') && fld.wild) dmg *= 1.1;
  if (has('eaglesworn')) dmg *= 1.05;
  let reach = c.reach, moveK = 1, resist = 0, stunK = 0, armorK = 0;
  if (has('duelist') && n === 1) { dmg *= 1.1; dodge += 0.04; }
  if (has('shieldmate') && n > 1) { dmg *= 1.08; resist = 0.08; }
  if (has('fleet')) { moveK = 1.15; dodge += 0.03; }
  if (has('ironwill')) stunK = 0.3;
  if (has('rooted')) stunK += 0.25;
  if (has('testudo')) { if (c.shield) block += 0.08; armorK = 1; }
  if (has('longreach')) { reach += 3; dmg *= 1.06; }
  if (has('twinfury')) { atk *= 0.92; crit += 0.05; }
  dmg *= 0.94 + g.morale / 1000;
  if (g.whet) dmg *= 1.1;                      // ground and reset between the rounds of a tournament
  const atkTime = Math.max(QUICKEST_BLOW, atk); dodge = Math.max(0, dodge);
  return {
    g, c, team,
    // a line down the field; in a crowd they stand three deep, so that nine a side have room
    x: team === 0 ? 14 : 199, markX: (team === 0 ? 60 : 153) + (n > 5 ? (i % 3) * 11 : n > 3 && i % 2 ? 9 : 0) * (team ? 1 : -1),
    y: (fld.y0 + fld.y1) / 2 + (i - (n - 1) / 2) * Math.min(26, (fld.y1 - fld.y0 - 2) / Math.max(1, n - 1)),
    hp: Math.min(g.hp, mh), maxHp: mh,
    dmg, atkTime, dodge, block, acc, crit, show, critMult: has('killer') ? 2.1 : 1.7,
    armor: c.armor + (has('thickskin') ? 2 : 0) + armorK, ward: Math.min(WARD_MOST, gs.ward), reach,
    resist, stunRes: Math.min(0.8, gs.stunRes + stunK), critRes: gs.critRes, bleedRes: gs.bleedRes, hamRes: gs.hamRes, armRes: gs.armRes,
    speed: 26 * c.speed * (1 + s.agi * 0.011) * gs.speed * moveK,
    // the charge that fills as he fights: full, it is spent on one of the abilities he carries (abilities.js)
    charge: has('opener') ? 50 : 0, chargeRate: (has('ironlungs') ? 1.25 : 1) * (1 - g.fatigue / 250), abl: abilitiesOf(g), casts: 0,
    style: styleOf(g), buff: null, weakT: 0, weakAmt: 0,
    tall: g.beast ? BEAST_ART[g.cls].lh + BEAST_ART[g.cls].bh + 9 : MAN_TALL,
    cd: 0.4 + Math.random() * 0.6, state: 'ready', t: 0, move: null,
    target: null, retarget: 0, circle: chance(0.5) ? 1 : -1,
    facing: team === 0 ? 1 : -1, snare: 0, stun: 0, reel: 0, kx: 0, thrown: null, slamT: 0, flash: 0, atkAnim: 0, slash: 0,
    hitT: 0, slipT: 0, slipD: 0, beatT: 0, beat0: 1, beaten: false,      // (and: his blow met on the player's guard, and how long he is seen thrown off it)
                    // for the picture only: how long he is still seen staggering from a blow, or slipping one, and which way he went from it
    // and: how long since his last blow landed and how long he is coming back from it, which of his two blows is next, which way a blow took him and how heavy it was, how long his fall is
    atkAge: 9, atkRec: 0.4, swingN: (g.id | 0) & 1, hitD: 1, hitW: 1, fall0: 0,
    walk: Math.random() * 10, moving: false,
    bleed: 0, bleedT: 0, bleedBy: null, drip: 0, hamstrung: false, armWound: false,
    fallT: 0, guard: 0, hate: null, down: false, yielded: false, fate: null, dmgDealt: 0, dmgTaken: 0, best: 0, used: {}, downedBy: null,
    // reading the other man: how long he is open, a riposte owed, and what the fight has done to his kit
    open: 0, riposte: false,
    flankT: 0, flourish: 0, shieldHits: 0, noHelm: false,
    // only for the man the player fights as: the man he has been told to face
    lock: null,
    // ---- All that follows is first given a value somewhere else, in the middle of a fight. It is named here as well so
    // that every man is made with everything he will ever have: this is the one place that says what a fighter is, and
    // the engine keeps men of one make together (a man given something new in mid-fight was a make of his own, and
    // every step of the fight was the slower for it). Each is nothing, or no, until it is set.
    // the blow he is making (startMove, sendBlow): how long it was to be, whose dome has met it and how squarely, whether
    // the player has been asked for his answer to it, how far it is turned off its way,
    // which of his blows it is, how long he has waited to send it and which way it is sent, how much longer an overhead
    // one took; and how far a blow of his turned on a dome threw him off
    t0: 0, domed: null, domeK: 0, asked: false, bend: 0, swingK: null, aimHeld: 0, aimK: null, slowBy: 0, thrownOff: 0,
    // his abilities (abilities.js): the blows of one still to come, the man it is meant for, the one he used last, the
    // line of the fight that named it, where the whole of him goes while it lasts, and what has been made ready against him
    combo: null, castAt: null, lastCast: null, ablEntry: null, pose: null, answer: null, paidSaid: false,
    // how his end is shown: when it is to be, that it has been, and that he is being killed now
    revealAt: 0, revealed: false, killing: false,
    // what has been said of him once, so that it is not said again
    coverSaid: false, flankSaid: false, wallSaid: false,
    // what is counted of him for the telling afterwards
    aims: null, paid: 0, answers: 0, broken: 0, backHits: 0, slams: 0, turned: 0, swings: 0,
    // the man the player fights as: how long his ability is held back, and how long his arm is seen to snap back; and
    // for any man, which way he is going along a wall and how long since his last footfall was heard
    holdT: 0, snapT: 0, wallDir: 0, stepT: 0,
    // for the picture only: the pose he is carried through from frame to frame (fightPoses); the health his gauge still
    // shows, and how long it holds there; when the ring at his feet was whole again. (The two left as undefined are
    // told from a number by that: they are not yet anything.)
    an: null, hudHp: undefined, hudHold: 0, ringT: undefined,
  };
}

function createBattle(teamA, teamB, opts) {
  opts = opts || {};
  const B = {
    fighters: [], time: 0, over: false, winner: -1, outro: 0, outroEnd: 2,
    exc: 0.15, excSum: 0, death: !!opts.death, hunt: !!opts.hunt, blunt: !!opts.blunt, mercy: opts.mercy || [0, 0],
    hitstop: 0, shake: 0, slowmo: 0, clock: 0, flashT: 0,
    light: opts.light || (opts.death ? 'dusk' : 'day'),          // bouts to the death are fought as the sun goes down
    intro: opts.noIntro ? 0 : 4.6, introDur: 4.6,
    theme: THEMES[clamp(opts.tier || 0, 0, 4)], names: opts.names || null, snd: [],
    col: [TEAM_COL[0], opts.foeCol || TEAM_COL[1]], colD: [TEAM_DARK[0], opts.foeColD || TEAM_DARK[1]],
    parts: [], stains: [], spatter: [], scuffs: [], texts: [], projs: [], feed: [], log: [], crowd: [], specks: [], props: [], vfx: [],
    towel: false, lastDown: null, finish: null,
    // hands: the player is fighting as one of his own men, with his own hands; me: which man; inp: what his hands are
    // doing just now (handDown, handUp, handMove); take: that man is out of it, and the fight waits to be told who is next
    // moment: a blow is made and about to fall, and the fight is held for the answer to it (askMoment)
    hands: !!opts.hands, me: null, take: null, moment: null, inp: { mx: 0, my: 0, strike: false, hitT: 0, cast: -1, castT: 0, aim: null, aimMove: false, aimDone: false, path: null, rose: null },
    wild: opts.wild || null,                                     // a fight outside the walls: what stands behind it
    calm: !!opts.calm,                                           // the sand dry and bare, whatever the day is like where it is watched: what the feet raise off it is then the same in two games (a match between two players: net.js)
    field: opts.wild ? { x0: 12, x1: 201, y0: 42, y1: 113, wild: true } : ARENA,
  };
  teamA.forEach((g, i) => B.fighters.push(makeFighter(g, 0, i, teamA.length, B.field)));
  teamB.forEach((g, i) => B.fighters.push(makeFighter(g, 1, i, teamB.length, B.field)));
  if (!B.intro) B.fighters.forEach(f => { f.x = f.markX; });
  if (opts.duo) duoBegin(B, opts.duo.side);                       // two players, a man each (net.js)
  else if (B.hands) fightAs(B, myMen(B)[0]);                      // (the first of them, until he is told otherwise: main.js asks)
  const hairs = ['#2a1c14', '#15100d', '#5a3a22', '#8a5a2a', '#b5842d', '#c9c2b2'];
  // spectators and sand specks are placed in sprite pixels (428x240)
  for (let y = 22, r = 0; y <= 64; y += 9, r++) {
    let last = -9;
    for (let x = 2 + (r % 2) * 3; x < 424; x += 6) {
      if (B.wild || Math.random() >= B.theme.crowd) continue;
      if (B.theme.box ? x > 164 && x < 258 && y > 20 : x > 184 && x < 240 && y > 31) continue;      // the editor's box
      if (ARENA_AISLES.some(a => x + 5 > a && x < a + 10)) continue;                                   // nobody sits on the stairs
      const u = Math.random(), skin0 = pick(ORIGINS).skin, v = Math.random();
      // (each has a place of his own, five pixels by nine, which no neighbour's comes into: showBack takes him out of the
      // picture by it when he gets up)
      const p = { x: last = Math.max(x + rint(-1, 1), last + 5), y, row: r, skin0, hair0: pick(hairs), ph: rand(0, 6.28), sp: rand(3, 9), arms: chance(0.5) };
      crowdSeat(B, p, u, v); crowdTones(B, p);
      B.crowd.push(p);
    }
  }
  for (let i = 0; i < 420; i++) B.specks.push({ x: rint(0, 426), y: rint(92, 239), w: rint(1, 3), c: chance(0.5) ? 0 : 1 });
  // friendships, rivalries and vows in the player's ludus change how his men fight (see sim.js)
  if (!B.duo && typeof applyStories === 'function' && typeof G !== 'undefined' && G && G.bonds) applyStories(B);
  return B;
}

// ---------- effects ----------

// Words written straight onto the sand, a crowd or a coloured card are given a dark edge all the way round, so that
// they can be read whatever is behind them. (Words on a plate of their own do not need it.)
const EDGE8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
function edgedText(ctx, str, x, y, col, d, edge) {
  ctx.fillStyle = edge || '#0c0704';
  for (const [ox, oy] of EDGE8) ctx.fillText(str, x + ox * d, y + oy * d);
  ctx.fillStyle = col; ctx.fillText(str, x, y);
}
// Which way what is written over a man leans, so as not to lie on what is written over his neighbour: away from the
// nearest man who stands close to him (-1 for the left, 1 for the right), and neither way if nobody does.
function wordSide(B, f) {
  let near = null, least = 30;
  for (const o of B.fighters) if (o !== f && !out(o)) { const d = Math.abs(o.x - f.x) + Math.abs(o.y - f.y) * 1.5; if (d < least) { least = d; near = o; } }
  return !near ? 0 : near.x === f.x ? -(f.facing || 1) : near.x > f.x ? -1 : 1;
}
// Every word that rises over a man on the sand comes through here. They are of five kinds, and each kind has the
// place it would have if nothing else were written: what a blow took is thrown out beside the man it landed on,
// away from whoever struck him; what has befallen him (a wound, a net), what tells in a fight (a blade turned, a wound
// struck into: how is 'strong') and the great words (a yielding, a verdict: how is true) go up over his head; and the
// small change of a fight (a miss, a riposte) is said quietly beside the figures. Where each of them is in fact seen,
// clear of the others, is settled as the fight is drawn (hudWords).
const FX_QUIET = { miss: 1, dodge: 1, riposte: 1, 'net misses': 1, 'armour holds': 1, thrust: 1, overhead: 1, 'rising cut': 1, 'low cut': 1 };
function fxText(B, f, str, col, how) {
  str = String(str);
  const fig = /^!?\d+$/.test(str), blk = /^block \d+$/.test(str), crit = fig && str[0] === '!';
  const kind = how === 'strong' ? 'strong' : how ? 'big' : fig || blk ? 'fig' : FX_QUIET[str] ? 'quiet' : 'word';
  const t = { str: crit ? str.slice(1) : str, col, kind, crit, blk };
  t.life = t.life0 = kind === 'big' ? 1.6 : kind === 'strong' ? 1.3 : kind === 'word' ? 1.15 : kind === 'quiet' ? 0.7 : crit ? 1.1 : 0.85;
  if (kind === 'fig' || kind === 'quiet') {
    const dir = -(f.facing || 1);                 // out behind him, the way the blow was going
    t.x = f.x + dir * (kind === 'quiet' ? 9 : 7); t.y = f.y - (kind === 'quiet' ? 22 : 15) * arenaScale(B, f) + rand(-1.5, 1.5);
    t.vx = dir * rand(9, 15) * (crit ? 1.25 : 1); t.vy = kind === 'quiet' ? -9 : -rand(20, 27);
  } else { t.x = f.x; t.y = f.y - (kind === 'big' ? 31 : 28) - (arenaScale(B, f) - 1) * MAN_TALL * FINE / WORLD; t.vx = 0; t.vy = -5.5; if (kind !== 'big') t.side = wordSide(B, f); }      // (a word: just over the bar that is over his head)
  t.f = f; t.from = [f.x, f.y];      // (whom it is said of, and where he stood: a word goes with him as he moves)
  B.texts.push(t);
}
// Blood is not all of a size: most of it is fine, some is heavy and falls short, and what a great blow throws goes far.
const BLOOD_COL = ['#8e1b14', '#b3261c', '#c22a1e', '#a01f17'];
function fxBlood(B, f, n, dir, low) {
  for (let i = 0; i < n; i++) {
    const s = chance(0.5) ? 1 : chance(0.72) ? 2 : 3, far = 1.25 - s * 0.2;
    B.parts.push({ x: f.x, y: f.y + rand(-2, 2), h: rand(8, 15) * (low ? 0.25 : 1), vx: (dir * rand(5, 44) + rand(-12, 12)) * far, vh: rand(10, 48) * far, col: pick(BLOOD_COL), s });
  }
}
// A pool of it, where a man lies or stands bleeding: it starts small and spreads to its size as the sand takes it.
function fxPool(B, x, y, r) { if (B.stains.length < 600) B.stains.push({ x, y, w: 1, t: B.clock, pool: r, seed: rand(0, 6.28) }); }
// The sand keeps what was done on it: the drag of heels where a man was driven back, the place where one fell.
function fxScuff(B, x, y, dir, len, wide) {
  const S = B.scuffs || (B.scuffs = []);
  if (S.length >= 140) S.shift();
  S.push({ x, y: y + rand(-0.6, 0.6), dir, len, wide: wide || 0, t: B.clock });
}
// What rises from under a man's feet is what he is standing on. On the sand of an arena, dust, and plenty of it. Where
// snow lies, snow. Where it is raining or the ground is wet from rain, no dust at all: drops of water, and mud. And out
// in the province, a little of what he stands on in its own colour, hardly any from turf and more from bare earth
// (wildOpen says which it is where he stands, and B._soil, which renderWild keeps, the colours of the two). (c0, c1: the two colours of what is thrown; mid, lite: of
// what hangs, and its lightest; soft: the cloud at a foot, as r,g,b; amt: how much of it there is, 0 to 1; a: how
// thick the cloud. x, y are in sprite pixels.)
const DUST_SAND = { c0: '#c9a763', c1: '#ead2a0', mid: '#d6bb84', lite: '#ead2a0', soft: '234,210,160', amt: 1, a: 1 };
const DUST_SNOW = { c0: '#ffffff', c1: '#d3deec', mid: '#d3deec', lite: '#f4f8fd', soft: '250,252,255', amt: 1, a: 1.6 };
const DUST_WET = { c0: '#d6e4f2', c1: '#7d6238', mid: '#a9b8c8', lite: '#d6e4f2', soft: '196,210,224', amt: 0.6, a: 0.4 };
function fightDust(B, x, y) {
  if (fightSnow(B, x, y) > 0.45) return DUST_SNOW;
  if ((B.wet || 0) > 0.3) return DUST_WET;
  if (!B.wild || typeof mixHex !== 'function') return DUST_SAND;
  const W = WILD_GROUND[B.wild] || WILD_GROUND.forest, earth = (wildOpen(B, Math.round(x), Math.round(y)) || (W.lie[0] > 0.5 ? 2 : 1)) === 2, g = B._soil ? B._soil[earth ? 1 : 0] : (earth ? W.bare : W.turf)[1];
  const kept = B._dust || (B._dust = {});      // (what rises off each of the two, once it has been asked for)
  if (!kept[g]) { const tint = (earth && W.chalk) || '#e6dcc0', s = mixHex(g, tint, 0.5), amt = W.dust[earth ? 1 : 0]; kept[g] = { c0: mixHex(g, tint, 0.25), c1: mixHex(g, tint, 0.55), mid: mixHex(g, tint, 0.4), lite: mixHex(g, tint, 0.6), soft: [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)).join(','), amt, a: amt }; }
  return kept[g];
}
// Whether a dot of the picture of a ground in the province is open ground, and of which kind: 0 where a thing
// stands or lies on it, 1 for turf, 2 for bare earth (B._lie: renderWild keeps it, of the ground as it has painted
// it). On a ground that has not been looked at, all of it is open turf.
function wildOpen(B, x, y) { return x < 0 || x > 427 || y < 0 || y > 239 ? 0 : B._lie ? B._lie[y * 428 + x] : 1; }
function fxDust(B, x, y, n) {
  const D = fightDust(B, x * 2, y * 2);
  for (let i = 0; i < n; i++) { if (D.amt < 1 && Math.random() > D.amt) continue; B.parts.push({ x: x + rand(-4, 4), y: y + rand(-1, 1), h: 1, vx: rand(-18, 18), vh: rand(8, 28), col: chance(0.5) ? D.c0 : D.c1, spark: true }); }
}
// A line of the telling of the fight. The last few are shown for a while, each under the plate of the side it is
// told of (hudTell); all of them are kept (B.log), with when they happened and what kind of thing they are, to be
// read back during the fight or after it.
function feedKind(str) {
  if (/dies|does not get up|too late for/.test(str)) return 'dead';
  if (/spares|still breathing|dragged clear/.test(str)) return 'spared';
  if (/struck down|is down|goes down|falls/.test(str)) return 'down';
  if (/yields|the cloth/.test(str)) return 'yield';
  if (/: /.test(str)) return 'ability';
  if (/hamstrings|vein|sword arm|helmet|nets |from behind/.test(str)) return 'wound';
  return 'note';
}
function feed(B, str, team, kind) {
  const e = { str, team, life: 6, t: B.time, kind: kind || feedKind(str) };
  B.feed.push(e); if (B.log) B.log.push(e);
  if (B.feed.length > 12) B.feed.shift();
  return e;
}

// ---------- resolution ----------

// The cry in the stands, the telling of the death, and how the blow is struck.
// Reach and the room needed behind a beast for its tail and run-up are in sprite pixels.
const FATALS = {
  murmillo:    { swing: 'thrust', reach: 24, second: 0.36, word: $t('combat.FATALS.murmillo.hoc_habet'),     how: $t('combat.FATALS.murmillo.is_cut_down_behind_the_shield_of') },
  thraex:      { swing: 'hook', reach: 21, word: 'IUGULA!',        how: $t('combat.FATALS.thraex.is_opened_by_the_hooked_blade_of') },
  retiarius:   { swing: 'rake', reach: 35, word: $t('combat.FATALS.retiarius.peractum_est'),  how: $t('combat.FATALS.retiarius.is_netted_and_speared_by') },
  hoplomachus: { swing: 'over', reach: 36, word: $t('combat.FATALS.hoplomachus.ferrum_recipe'), how: $t('combat.FATALS.hoplomachus.is_run_through_by') },
  dimachaerus: { swing: 'cut', reach: 23, second: 0.24, word: $t('combat.FATALS.dimachaerus.bis_habet'),     how: $t('combat.FATALS.dimachaerus.is_cut_twice_by') },
  claw:        { reach: 24, back: 46, word: $t('combat.FATALS.claw.ad_bestias'),    how: $t('combat.FATALS.claw.is_torn_down_by') },
  wolf:        { reach: 21, back: 35, word: $t('combat.FATALS.claw.ad_bestias'),    how: $t('combat.FATALS.wolf.is_pulled_down_by') },
  boar:        { reach: 25, back: 40, word: $t('combat.FATALS.claw.ad_bestias'),    how: $t('combat.FATALS.boar.is_gored_by') },
  none:        { word: $t('combat.FATALS.murmillo.hoc_habet'),     how: '' },
};
function fatalKind(by) {
  if (!by) return 'none';
  if (by.g.beast) return by.g.cls === 'wolf' ? 'wolf' : by.g.cls === 'boar' ? 'boar' : 'claw';
  return FATALS[by.g.cls] ? by.g.cls : 'murmillo';
}
// Unattended fights have neither close-ups nor ability banners. The page sets the two independently.
const showFatalities = B => B.fatalities ?? B.cutins;
// What becomes of a man who is out of it: the crowd's thumb in the arena, the handlers' speed in a hunt, his friends'
// in the wild. Decided once, the moment it is asked.
function fateOf(B, f) {
  if (f.g.beast || (f.down && B.death)) return 'dead';
  if (B.blunt) return 'spared';              // a trial with blunted swords: a man is put down, and gets up again
  const avg = B.time > 0 ? B.excSum / B.time : 0;
  const p = B.hunt ? clamp((B.wild && f.team === 0 ? 0.65 : 0.5) + B.mercy[f.team], 0, 0.9)
    : clamp((f.yielded ? 0.88 : 0.72) + 0.25 * avg + B.mercy[f.team] + Math.min(0.1, f.dmgDealt / 300) + (f.g.traits.includes('blessed') ? 0.1 : 0), 0, 0.98);
  return Math.random() < p ? 'spared' : 'dead';
}
// A man is spared: said at once.
function spare(B, f) {
  f.fate = 'spared'; f.revealed = true;
  fxText(B, f, B.blunt ? 'DOWN' : B.wild ? 'LIVES' : B.hunt ? $t('combat.spare.dragged_clear') : 'MISSIO', '#ffffff', true); snd(B, 'spared', 1, f);
  feed(B, B.blunt ? $t('combat.spare.name_is_on_his_back', { name: f.g.name }) : B.wild ? $t('combat.spare.name_is_still_breathing', { name: f.g.name }) : B.hunt ? $t('combat.spare.name_is_dragged_clear_by_the', { name: f.g.name }) : $t('combat.spare.the_crowd_spares_name', { name: f.g.name }), f.team);
}
// A man is killed: the blow, the blood, and (where such things are shown) the death itself.
function slay(B, f, close) {
  f.fate = 'dead'; f.revealed = true; f.killing = false;
  fxText(B, f, B.wild ? 'DEAD' : B.hunt ? 'MAULED' : 'IUGULA!', '#ff5a4a', true);
  if (!close) snd(B, 'killed', 1, f);
  f.fall0 = f.down ? 0 : FALL_TIME; f.fallT = f.down ? FALL_LIE : FALL_TIME * 0.6;      // (on his knees, he goes over from there; on the sand already, he only stirs: fall0 nothing says he did not fall)
  feed(B, B.wild ? $t('combat.slay.name_does_not_get_up', { name: f.g.name }) : B.hunt ? $t('combat.slay.the_handlers_are_too_late_for', { name: f.g.name }) : $t('combat.slay.thumbs_are_turned_name_dies', { name: f.g.name }), f.team);
  f.down = true; f.yielded = false; f.flash = 0.12; B.shake = 3;
}
// Close on a man before the blow. In a large melee show the first death and those of your own men.
// The verdict belongs to the fight. The camera and the poses never move a fighter on the field.
const KILL_ZOOM = 0.52;
function kill(B, f, done) {
  // Roll the marks on the sand in the same order whether or not the camera holds the fight.
  if (!done) {
    fxBlood(B, f, 14, -f.facing, f.down && f.fallT <= FALL_LIE);
    for (let k = 0; k < 5; k++) B.stains.push({ x: f.x + rand(-8, 8), y: f.y + rand(-2, 3), w: rint(1, 3), t: B.clock });
    fxPool(B, f.x - f.facing * 3, f.y + 1, rand(6, 8));
  }
  if (!showFatalities(B) || f.g.beast || B.kill || B.fatal || (B.fighters.length > 6 && f.team !== 0 && B.fatalSeen)) {
    if (!done) slay(B, f);
    return;
  }
  const by = f.downedBy && f.downedBy !== f ? f.downedBy : null;
  // A man who has fallen himself or gone on to fight far away cannot deliver another blow.
  const near = by && !out(by) && Math.hypot(by.x - f.x, by.y - f.y) <= 42;
  const kind = fatalKind(near ? by : null), second = FATALS[kind].second || 0;
  let dir = near && by.x > f.x ? -1 : 1;
  const ax = f.x * 2 - dir * (FATALS[kind].reach || 0), back = FATALS[kind].back || 21;
  if (ax < back || ax > 428 - back) dir = -dir;      // leave room for the backswing by the wall
  f.killing = true;
  B.kill = { f, by, kind, second, dir, low: f.down && f.fallT <= FALL_LIE, knee: f.yielded,
    t: 0, dur: 1.38 + second, done: !!done };
  snd(B, 'cutin', 0.65, f);
}
// Hold the instant the steel bites, then let the stroke, the fall and the blood move together.
// By the end of a quarter second the fighters have moved through a sixteenth of a second.
const fatalMotion = t => t < 0 ? t : t < 0.25 ? Math.max(0, t - 0.05) * 0.3125 : t - 0.1875;
const FATAL_FALL = 0.47, FALL_CONTACT = 0.66;      // from his knees, he hits the sand partway through the last pitch

// The shield throws sparks, the edge cuts a fan, a point drives a narrow jet straight through.
// Use the picture's noise for the spray. Neither the drops nor their marks spend a roll of the fight's dice.
function fatalBurst(B, c, ground) {
  const { f, kind, dir, low, knee } = c;
  const first = c.t < c.second, bash = first && kind === 'murmillo';
  const pierce = !first && (kind === 'hoplomachus' || kind === 'murmillo' || kind === 'retiarius');
  const h = ground ? 1 : low ? 3 : knee ? 7 : bash ? 15 : kind === 'boar' || kind === 'wolf' ? 8 : pierce ? 10 : 13;
  const n = ground ? 20 : bash ? 12 : first ? 18 : 32;
  const x = f.x + (ground ? -dir * 4 : low ? f.facing * 2 : bash ? -dir * 3 : 0);
  const roll = wildRng(Math.round(f.x * 100 + f.y * 10) + n);
  for (let i = 0; i < n; i++) {
    const r = roll(), u = roll(), w = roll();
    const spark = bash || (ground && i % 2 === 0);
    const side = ground ? (i % 4 < 2 ? -1 : 1) : dir * (i % 6 ? 1 : -0.45);
    const vx = side * (ground ? 16 + 48 * r : 32 + 69 * r);
    const vh = ground ? 7 + 24 * u : pierce ? (u - 0.35) * 48 : (u - 0.24) * 86;
    const lead = ground ? 0 : 0.018 + w * 0.065;
    B.parts.push({ spray: true, spark, x: x + vx * lead, y: f.y + (w - 0.4) * 5, h: h + vh * lead, vx, vh,
      col: bash ? (r > 0.5 ? '#ffecb5' : '#ffac32') : spark ? '#dcb571' : BLOOD_COL[i % 4], s: spark || i % 3 ? 1 : r > 0.5 ? 2 : 3 });
  }
  if (ground || (low && !first)) B.spatter.push({ x, y: f.y + 1, t: B.clock, pool: 11, seed: f.x });
}
function stepFatal(B, dt) {
  if (B.kill) {
    const c = B.kill;
    c.t += dt;
    if (c.t < KILL_ZOOM && showFatalities(B)) { B.clock += dt; return true; }
    B.kill = null;
    if (c.done) c.f.killing = false; else slay(B, c.f, showFatalities(B));
    if (!showFatalities(B)) return false;
    c.t = 0; B.fatal = c; B.fatalSeen = true;
    snd(B, 'fatal', 1, c.f, c.kind);
    if (c.kind !== 'none') fatalBurst(B, c, false);
    return true;
  }
  const c = B.fatal, was = c.t;
  if (!showFatalities(B) || was >= c.dur) { B.fatal = null; return false; }
  c.t = Math.min(c.dur, was + dt);
  if (was < c.second && c.t >= c.second) {
    snd(B, 'strike', 1, c.f, c.kind);
    fatalBurst(B, c, false);
  }
  if (!B.wild && was < c.second + 0.09 && c.t >= c.second + 0.09) snd(B, 'ovation', 1, c.f);
  const fall = fatalMotion(c.t - c.second), before = fatalMotion(was - c.second), elapsed = fall - before;
  stepFx(B, elapsed);
  const contact = FATAL_FALL + FALL_CONTACT * FALL_LIE;
  if (!c.low && before < contact && fall >= contact) {
    snd(B, 'bodyfall', 1, c.f);
    fatalBurst(B, c, true);
  }
  c.f.flash = Math.max(0, c.f.flash - elapsed);
  return true;
}
// Out of it while his side fights on: he does not lie there unjudged until the last of them is down.
function verdictNow(B, f) {
  if (B.over || f.fate || f.killing || B.death) return;
  if (!B.fighters.some(o => o !== f && o.team === f.team && !out(o))) return;      // the last of his side: that is the end of the fight, and its own moment
  if (fateOf(B, f) === 'spared') spare(B, f); else kill(B, f);
}
function knockDown(B, d, a, how) {
  d.hp = 0; d.down = true; d.downedBy = a || d.downedBy; d.state = 'ready'; d.bleed = 0; B.lastDown = d;
  d.fall0 = d.fallT = FALL_TIME; snd(B, 'down', 1, d);
  B.exc += 0.2 * (a ? a.show : 1);
  B.hitstop = 0.12; B.shake = 3; B.flashT = 0.12;
  vfx(B, { k: 'push', x: d.x, y: d.y, r: 42, s: 2.2, dur: 0.42 });      // (the air goes out from the blow that put him down: see drawVfx)
  fxBlood(B, d, 16, a ? a.facing : 1);
  fxDust(B, d.x, d.y, 8);
  vfx(B, { k: 'puff', under: true, x: d.x, y: d.y, r: 10, n: 7, seed: rand(0, 6), dur: 0.7 });
  fxScuff(B, d.x, d.y, a ? a.facing : 1, 9, 1);
  for (let i = 0; i < 6; i++) B.stains.push({ x: d.x + rand(-8, 8), y: d.y + rand(-2, 3), w: rint(1, 3), t: B.clock });
  fxPool(B, d.x, d.y + 1, rand(4, 5.5));
  feed(B, how || $t('combat.knockDown.name_is_struck_down_v', { name: d.g.name, v: a ? $t('combat.knockDown.by_name', { name: a.g.name }) : '' }), d.team);
  if (B.death) kill(B, d, true);          // in a bout to the death, down is dead
  else verdictNow(B, d);
}

function tryYield(B, d, a) {
  if (B.death || B.hunt || d.g.beast || d.g.traits.includes('lionheart')) return;
  let p = 0.3 + (60 - d.g.morale) / 200;
  if (d.g.traits.includes('nervous')) p += 0.2;
  if (Math.random() >= clamp(p, 0.05, 0.8)) return;
  d.yielded = true; d.downedBy = a; d.state = 'ready'; netFree(B, d); B.lastDown = null;
  B.exc += 0.08; snd(B, 'yield');
  fxText(B, d, 'yields', '#ffffff', true);
  feed(B, $t('combat.tryYield.name_raises_a_finger_and_yields', { name: d.g.name }), d.team);
  verdictNow(B, d);
}

// ---------- the cloth ----------
// Whoever he is fighting as, the player is still the lanista: he may throw in the cloth, once, to make his
// worst-hurt man yield while he still can (and that may be the man he is fighting as).
function canOrder(B, kind) {
  if (B.over || B.intro > 0 || kind !== 'yield') return false;
  return !B.death && !B.hunt && !B.towel && B.fighters.some(f => f.team === 0 && !out(f));
}
function clothFighter(B) {
  return B.fighters.filter(x => x.team === 0 && !out(x)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}
function giveOrder(B, kind) {
  if (!canOrder(B, kind)) return false;
  const f = clothFighter(B);
  B.towel = true;
  if (f.g.traits.includes('lionheart')) { fxText(B, f, $t('combat.giveOrder.will_not_yield'), '#ffd24a', true); feed(B, $t('combat.giveOrder.name_sees_the_cloth_and_fights', { name: f.g.name }), 0); return true; }
  f.yielded = true; f.downedBy = f.target; f.state = 'ready'; netFree(B, f); B.lastDown = null;
  fxText(B, f, 'yields', '#ffffff', true); snd(B, 'yield');
  feed(B, $t('combat.giveOrder.you_throw_in_the_cloth_for_name', { name: f.g.name }), 0);
  verdictNow(B, f);
  return true;
}

// A skilled man who has just turned a blow aside may answer it at once.
function tryRiposte(B, d) {
  if (d.g.beast || out(d) || d.state !== 'ready' || d.stun > 0.2) return;
  if (Math.random() >= clamp(d.g.stats.skl * 0.015, 0, 0.35)) return;
  d.cd = Math.min(d.cd, RIPOSTE - d.atkTime * GATHER); d.riposte = true;
  fxText(B, d, 'riposte', '#e8d7a0');
}

// The place a weapon reaches, in dots above the sand. A guard that meets it gives the
// light its own place instead, once the shield or the crossing blades have been drawn.
const BLOW_UP = { low: 10, body: 17, thrust: 22, slash: 21, over: 27, back: 25, rise: 31, up: 29 };

// A blow met on a guard held up, for the eye: the fight holds a moment and shakes, sparks fly back the way the blow
// came, and a ring goes out over the sand from the man who met it. (k: how much of all that; a turned blow is all of it.)
function wardFx(B, a, d, k) {
  B.hitstop = Math.max(B.hitstop, 0.09 * k); B.shake = Math.max(B.shake, 2.2 * k);
  vfx(B, { k: 'push', x: d.x, y: d.y, r: 24 + 10 * k, s: 1.3 * k, dur: 0.32 });      // (and the air goes out with it)
  vfx(B, { k: 'ring', x: d.x, y: d.y, r0: 4, r: 15 + 7 * k, w: 3, col: '#ffe9a0', a: 0.75, dur: 0.38, under: true });
  for (let i = 0; i < 12 * k; i++) B.parts.push({ x: d.x - a.facing * 4, y: d.y, h: rand(8, 15), vx: -a.facing * rand(10, 70) + rand(-12, 12), vh: rand(10, 60), col: chance(0.4) ? '#ffffff' : '#ffe9a0', spark: true });
}

// o: {mult, unblockable, pierce, bleed, stun, kb, nocrit, nodge, crit, ham, ability}
// The figures of a plain blow, which the fight goes by (resolveAttack) and the card reads out to the player (blowRate):
// what a wounded arm leaves of his blow; what is left of a shield against a man who strikes under it; what of a blow
// comes through a shield, and what of the armour counts then; how much of his dodging and of his pace a hamstrung man
// keeps; and how likely a blow is to be a telling one. What a man raises his shield with (Iron wall, Shield wall)
// takes it to no more than BLOCK_MOST of the blows at it: raised to nine in ten, a Murmillo trained high was a wall that the twin
// blades could not get through.
// WARD_MOST: the most of a blow any kit takes off.
const WARD_MOST = 0.5, BLOCK_MOST = 0.6, ARM_WOUND = 0.8, UNDER_SHIELD = 0.67, BLOCK_LETS = 0.25, BLOCK_ARMOR = 0.5, HAMSTRUNG_DODGE = 0.5, HAMSTRUNG_PACE = 0.6;
const critOdds = (a, d) => Math.max(0.01, a.crit - d.critRes);
function resolveAttack(B, a, d, o) {
  o = o || {};
  const ab = a.buff || {}, db = d.buff || {};
  // what the defender is dealing with: an opening made in his guard, a man at his back
  const flank = !d.g.beast && !a.g.beast && d.target && d.target !== a && !out(d.target) && Math.sign(a.x - d.x) === -d.facing;
  const wary = d.open > 0 ? 0.55 : 1;
  if (!o.ability) d.open = 0;
  const domed = !o.ability && !o.unblockable && a.domed === d;      // (a blow that comes in through the dome raised against it is met there: it neither goes wide nor is slipped, by the dice. The moment.)
  if (!o.nodge && !domed && Math.random() > a.acc * (o.aim ? o.aim.acc : 1)) { fxText(B, d, 'miss', '#cfc6b4'); snd(B, 'miss', 1, a); return 'miss'; }
  // the man the player fights as: what his own feet and shield do for him unasked
  const mine = d === B.me && !B.duo, own = mine ? HERO_PASSIVE : 1;
  const walled = !d.g.beast && backToWall(B, d, a);
  if (walled) { d.backHits = (d.backHits || 0) + 1; if (!d.wallSaid) { d.wallSaid = true; fxText(B, d, $t('combat.resolveAttack.no_room'), '#e8d7a0'); feed(B, $t('combat.resolveAttack.v_has_v2_back_to_the_wall', { v: d.g.beast ? $t('combat.resolveAttack.the_name', { name: d.c.name.toLowerCase() }) : d.g.name, v2: d.g.beast ? $t('combat.resolveAttack.its') : $t('combat.resolveAttack.his') }), a.team, 'note'); } }
  const past = a === B.me && a.asked && !domed && !o.ability;      // (the player's blow was held for this man's answer, and has come in past his dome)
  const dodge = (o.nodge || domed || d.snare > 0 || d.stun > 0) ? 0 : (d.dodge + (db.dodge || 0)) * own * (d.hamstrung ? HAMSTRUNG_DODGE : 1) * wary * (flank ? 0.6 : 1) * (walled ? WALL_DODGE : 1) * (past ? PAST_DODGE : 1);
  if (Math.random() < dodge) {
    d.dodges = (d.dodges || 0) + 1;
    chargeUp(d, 5);
    d.kx = a.facing * 40; d.thrown = null;
    d.slipT = SLIP_TIME; d.slipD = a.facing;            // (he is seen to go, the way the blow was going: sprPose)
    if (backToWall(B, d, a)) d.kx = d.slipD = 0;        // nowhere to step back to: he slips it where he stands
    fxText(B, d, 'dodge', '#cfe0ff'); snd(B, 'dodge', 1, d);
    B.exc += 0.015 * d.show;
    tryRiposte(B, d);
    return 'dodge';
  }
  let dmg = a.dmg * (a.armWound ? ARM_WOUND : 1) * (0.8 + Math.random() * 0.4) * (o.mult || 1);
  dmg *= styleEdge(a.style, d.style);                 // strength beats agility beats skill beats strength
  dmg *= (1 + (ab.dmg || 0)) * (a.weakT > 0 ? 1 - a.weakAmt : 1) * (1 - (db.dr || 0)) * (1 - (d.resist || 0));
  if (a.riposte) { dmg *= 1.15; a.riposte = false; }
  if (flank && !d.flankSaid) { d.flankSaid = true; feed(B, $t('combat.resolveAttack.name_takes_name2_from_behind', { name: a.g.name, name2: d.g.name }), a.team); }
  if (d.snare > 0) dmg *= 1.1;
  if (a.hate === d) dmg *= 1.15;        // a man facing the rival he has sworn to beat
  if (a.g.traits.includes('bloodthirsty') && d.hp < d.maxHp * 0.5) dmg *= 1.15;
  if (a.g.traits.includes('finisher') && d.hp < d.maxHp / 3) dmg *= 1.25;
  if (a.g.traits.includes('lionheart') && a.hp < a.maxHp * 0.35) dmg *= 1.2;
  if (d.g.beast && a.g.traits.includes('beastslayer')) dmg *= 1.2;
  const crit = !o.nocrit && (o.crit || Math.random() < critOdds(a, d));
  if (crit) dmg *= a.critMult;
  let blocked = false;
  if (domed) {      // it comes in through the dome: turned for certain, and the striker thrown off it, the longer for a wider dome (turnOff)
    const k = a.domeK || 0; a.domed = null;
    chargeUp(a, 4); chargeUp(d, 6);
    a.thrownOff = turnOff(a, d, k); a.open = Math.max(a.open, TURN_REEL * k); a.beaten = true; d.cd = 0;
    d.turned = (d.turned || 0) + 1; d.guard = GUARD_JOLT; d.kx = a.facing * 8; d.thrown = null;
    vfx(B, { k: 'ward', f: d, met: true, x: d.x - a.facing * 4, y: d.y, dir: -a.facing, size: 2, col: '#ffe9a0', dur: 0.5 }); wardFx(B, a, d, 1);
    fxText(B, d, 'turned', '#ffd24a', 'strong'); snd(B, 'block', 1.2 + 0.2 * k, d, d.c.shield); B.hitstop = Math.max(B.hitstop, 0.05);
    vfx(B, { k: 'hit', f: d, met: true, x: d.x - a.facing * 4, y: d.y, dir: -a.facing, size: 1.5, col: '#ffe9a0', col2: '#c9d1d9', dur: 0.26 });
    for (let i = 0; i < 6; i++) B.parts.push({ x: d.x - a.facing * 3, y: d.y, h: 10, vx: rand(-34, 34), vh: rand(10, 44), col: '#ffe9a0', spark: true });
    B.exc += (0.025 + 0.03 * k) * d.show;
    return 'block';
  }
  if (!o.unblockable && d.snare <= 0 && Math.random() < Math.min(Math.max(BLOCK_MOST, d.block), d.block + (db.block || 0)) * own * wary * (flank ? 0.3 : 1) * (a.g.traits.includes('undershield') ? UNDER_SHIELD : 1) * (o.aim && o.aim.under ? o.aim.under : 1)) { blocked = true; dmg *= BLOCK_LETS; }
  const bare = o.pierce ? 0 : (blocked ? BLOCK_ARMOR : 1) * (1 - (o.aim && o.aim.pierce || 0));      // (an upward thrust goes in where his armour is not: AIMS)
  dmg = Math.max(1, Math.round((dmg - d.armor * bare) * (1 - (d.ward || 0) * bare)));      // his own hide takes its number off, and his kit its share of what is left
  d.hp -= dmg;
  a.dmgDealt += dmg; d.dmgTaken += dmg; if (dmg > a.best) a.best = dmg;
  if (o.ability && a.ablEntry) {                // the line that named his ability now says what it did
    const e = a.ablEntry; e.dmg = (e.dmg || 0) + dmg; (e.who = e.who || {})[d.g.name] = 1;
    const who = Object.keys(e.who);
    e.str = `${e.base}: ${e.dmg} to ${who.length > 1 ? $t('combat.resolveAttack.length_foes', { length: who.length }) : who[0]}${blocked ? ' (blocked)' : ''}${e.tail || ''}`; e.life = Math.max(e.life, 4.5);
  } else if (!o.ability) {
    if (!B.firstBlood && !blocked) { B.firstBlood = true; feed(B, $t('combat.resolveAttack.first_blood_to_name', { name: a.g.name }), a.team, 'hit'); snd(B, 'firstblood'); }
    else if (crit && !blocked && dmg >= d.maxHp * 0.12 && d.hp > 0) feed(B, $t('combat.resolveAttack.name_lands_a_critical_hit_on', { name: a.g.name, name2: d.g.name, dmg }), a.team, 'hit');
  }
  d.flash = 0.12;
  // blows fill the charge: more for landing one than for taking one, and nothing from an ability's own strokes
  if (!o.ability) chargeUp(a, blocked ? 4 : 9);
  chargeUp(d, blocked ? 6 : 5);
  d.kx = a.facing * (o.kb || (blocked ? 15 : 35)) * (crit ? 1.5 : 1) * (o.aim && !blocked ? o.aim.drive : 1); d.thrown = a;      // (a slash drives him: AIMS)
  // a strong man drives his man: with a plain blow that lands he comes on after it, and the two of them go down the sand together
  // (a man quick on his feet gives less ground: half his Agility is taken from the Strength that drives him)
  if (!o.kb && !blocked && !a.g.beast && !d.g.beast) { const drive = a.facing * 35 * Math.max(0, a.g.stats.str - d.g.stats.agi * WALL_FEET) * WALL_STR; d.kx += drive; a.kx += drive; a.thrown = null; }
  if (!d.g.beast && d.g.traits.includes('rooted')) d.kx *= 0.5;      // (the one man who is not moved: see TRAITS.rooted)
  d.stun = Math.max(o.stun || 0, blocked ? 0.05 : 0.15) * (1 - d.stunRes);
  if (d.state === 'windup' && (o.stun || (crit && d.t <= armTime(d)))) { d.state = 'ready'; d.move = null; d.cd = BROKEN - d.atkTime * GATHER; }      // (his blow is broken: by a stun whenever it comes, by a crit once his arm is on its way)
  B.exc += (dmg / 220 + (crit ? 0.06 : 0) + (o.ability ? 0.02 : 0)) * a.show;
  B.shake = Math.max(B.shake, crit ? 2 : 0.8);
  const heavy = clamp(dmg / d.maxHp / 0.2, 0, 1);            // how much of him it took, a fifth of his health counting as all of it
  if (!blocked) { d.hitT = HIT_TIME * (0.6 + 0.4 * heavy); d.hitW = heavy; d.hitD = a.facing === d.facing ? -1 : 1; }     // (he is seen to stagger, longer and further for a heavier blow, and away from whoever struck it: sprPose)
  if (crit) { B.hitstop = Math.max(B.hitstop, 0.06 + 0.04 * heavy); B.flashT = 0.07; }
  else if (!blocked && heavy > 0.45 && B.fighters.length <= 6) B.hitstop = Math.max(B.hitstop, 0.045 * heavy);      // a hard blow holds the eye a moment; in a crowd of men it would only stutter
  const blow = o.aim ? o.aim.k : SWING_AIM[(SWINGS[a.g.cls] || SWINGS.murmillo)[(a.swingN | 0) & 1]];
  const up = !a.g.beast && !d.g.beast && !o.ability ? BLOW_UP[blow] : 0;
  vfx(B, { k: 'hit', f: d, met: blocked, up, x: d.x - a.facing * 2.5, y: d.y, dir: blocked ? -a.facing : a.facing, size: blocked ? 0.75 : 0.9 + heavy * 0.6 + (crit ? 0.35 : 0), col: blocked ? '#ffe9a0' : '#ffffff', col2: blocked ? '#c9d1d9' : '#e8584a', dur: blocked ? 0.16 : 0.22 });
  if (!blocked && Math.abs(d.kx) > 30) { fxScuff(B, d.x, d.y, a.facing, 5 + heavy * 6); fxDust(B, d.x - a.facing * 2, d.y, crit ? 4 : 2); }      // driven back: his heels mark the sand
  if (blocked) {
    fxText(B, d, 'block ' + dmg, '#e8e2d0');
    d.guard = 0.25; snd(B, 'block', 1, d, d.c.shield);
    for (let i = 0; i < 4; i++) B.parts.push({ x: d.x - a.facing * 3, y: d.y, h: 10, vx: rand(-30, 30), vh: rand(10, 40), col: '#ffe9a0', spark: true });
    // a shield only takes so much: it splinters, then hangs in pieces (for show; it still turns blows)
    d.shieldHits++;
    if (d.shieldHits === 4 || d.shieldHits === 9) {
      for (let i = 0; i < 9; i++) B.parts.push({ x: d.x - a.facing * 3, y: d.y, h: rand(8, 14), vx: rand(-40, 40), vh: rand(15, 50), col: chance(0.5) ? B.col[d.team] : '#7a5a2a', spark: true });
      fxText(B, d, d.shieldHits === 4 ? $t('combat.resolveAttack.shield_splinters') : $t('combat.resolveAttack.shield_in_pieces'), '#e8e2d0');
      B.exc += 0.03;
    }
  } else {
    fxText(B, d, (crit ? '!' : '') + dmg, crit ? '#ffd24a' : '#ffffff');
    fxBlood(B, d, crit ? 9 : 4, a.facing);
    snd(B, 'hit', crit ? 1.5 : clamp(0.75 + dmg / d.maxHp * 2.2, 0.75, 1.15), d, a.g.beast ? 'beast' : a.g.cls + (d.armor + (d.ward || 0) * 12 >= 3 ? ' armor' : ''));      // by what struck, what it struck, and how hard
    // a heavy blow to the head can tear a helmet off; it lies where it lands
    const dl = crit && !d.noHelm ? gearLook(d.g) : null;
    if (dl && dl.head && chance(0.4)) {
      d.noHelm = true;
      // (what lies there is the helmet he wore: of its stuff, and with what his school wears on it)
      B.props.push({ x0: d.x, y0: d.y, x: clamp(d.x + a.facing * rand(10, 22), B.field.x0, B.field.x1), y: clamp(d.y + rand(-5, 6), B.field.y0, B.field.y1), t: B.clock, mat: slotMat(d.g, 'head', dl), relic: helmRelic(d.g), cls: d.g.cls, team: d.team, facing: d.facing });
      fxText(B, d, $t('combat.resolveAttack.helmet_torn_off'), '#ffd24a');
      feed(B, $t('combat.resolveAttack.name_knocks_the_helmet_from', { name: a.g.name, name2: d.g.name }), a.team);
      B.exc += 0.04 * a.show;
    }
    if (crit && a.show > 1.2) { a.flourish = 0.7; B.exc += 0.03; }       // a showman plays to the stands
  }

  if (d.hp <= 0) { knockDown(B, d, a); return 'down'; }

  // wounds
  if (!blocked && o.ham && !d.hamstrung) { d.hamstrung = true; fxText(B, d, 'hamstrung', '#ffd24a'); feed(B, $t('combat.resolveAttack.name_hamstrings_name2', { name: a.g.name, name2: d.g.name }), a.team); }
  // (a blow sent a way may do what it was sent to do: AIMS)
  if (o.aim && !blocked && o.aim.bare && Math.random() < o.aim.bare) { d.open = Math.max(d.open, EXPOSE); fxText(B, d, 'exposed', '#ff8a5a'); vfx(B, { k: 'mark', f: d, col: '#ff6a3a', dur: 0.7 }); }
  if (o.aim && !blocked && o.aim.wind && !(d.weakT > 0) && Math.random() < o.aim.wind) { d.weakT = WIND.t; d.weakAmt = WIND.amt; fxText(B, d, 'weakened', '#c9b458'); vfx(B, { k: 'drip', f: d, col: '#c9b458', dur: 0.9 }); }
  const A = o.aim, sent = blocked || !A ? -1 : A.bleed && Math.random() < A.bleed ? 0 : A.ham && !d.hamstrung && Math.random() < A.ham ? 0.5 : A.arm && !d.armWound && Math.random() < A.arm ? 0.7 : -1;
  if (!blocked && (crit || o.bleed || sent >= 0)) {
    const r = o.bleed ? 0 : sent >= 0 ? sent : Math.random();
    // good armour on the right part of the body can turn a wound aside
    const res = r < 0.4 ? d.bleedRes : r < 0.6 ? d.hamRes : r < 0.8 ? d.armRes : 0;
    if (r < 0.8 && Math.random() < res) fxText(B, d, $t('combat.resolveAttack.armour_holds'), '#c9d1d9');
    else if (r < 0.4) {
      d.bleed += Math.max(1.2, dmg * 0.09) * (o.bleed > 1 ? o.bleed : 1); d.bleedT = 6; d.bleedBy = a;
      fxText(B, d, 'bleeding', '#ff6a5a');
      if (crit) feed(B, $t('combat.resolveAttack.name_opens_a_vein_on_name2', { name: a.g.name, name2: d.g.name }), a.team);
    } else if (r < 0.6 && !d.hamstrung) {
      d.hamstrung = true;
      fxText(B, d, 'hamstrung', '#ffd24a');
      feed(B, $t('combat.resolveAttack.name_hamstrings_name2', { name: a.g.name, name2: d.g.name }), a.team);
    } else if (r < 0.8 && !d.armWound) {
      d.armWound = true;
      fxText(B, d, $t('combat.resolveAttack.arm_wound'), '#ffb04a');
      feed(B, $t('combat.resolveAttack.name_cuts_name2_s_sword_arm', { name: a.g.name, name2: d.g.name }), a.team);
    }
  }
  if (!blocked && d.hp < d.maxHp * 0.22) tryYield(B, d, a);
  if (blocked) tryRiposte(B, d);
  return blocked ? 'block' : 'hit';
}

// ---------- the wall ----------
// The arena has a wall at either end of the sand, and it is part of the fight. (Out in the province there is none: B.field.wild.)
//   A man thrown back onto it by a blow is broken against it: hurt a little, stunned, and left reeling (abilities.js), so
//   that whoever threw him, or a friend, may make him pay. How hard depends on how fast he was still going when he met it.
//   It does not put him down: that is left to a blow, so that he keeps his chance to yield.
//   A man with his back to it has no room: he dodges WALL_DODGE as well, and any throw at all puts him on it.
//   So men keep off it when they can: one who would step back steps round instead, and one who is pinned works his way out.
// How long a man is seen to stagger from a blow that landed, and to slip one that did not; and how long he is going
// down (FALL_TIME: his knees go, he pitches over, and for the last FALL_LIE of it he is on the sand and settling).
// None of them changes anything in the fight: they are only for the picture (sprPose), and they hold through the
// hold of a hard blow.
const HIT_TIME = 0.46, SLIP_TIME = 0.36, FALL_TIME = 0.76, FALL_LIE = 0.26;
const WALL_NEAR = 9, WALL_SLAM = 12, WALL_HURT = 0.1, WALL_DODGE = 0.6, WALL_STR = 0.04, WALL_OUT = 1.1, WALL_FEET = 0.5, KX_DRAG = Math.log(500);
// Which wall he is close to: -1 the left, 1 the right, 0 neither.
function wallSide(B, f) { const F = B.field; return F.wild ? 0 : f.x - F.x0 < WALL_NEAR ? -1 : F.x1 - f.x < WALL_NEAR ? 1 : 0; }
// His back is to the wall, as far as this foe goes: the wall is close behind him and the foe is on the open side.
function backToWall(B, d, a) { const w = wallSide(B, d); return w !== 0 && !!a && (a.x - d.x) * w < 0; }
// Would a throw of this strength from this man put him on the wall, still going fast enough to be hurt by it?
function wallThrow(B, a, d, kb) {
  const F = B.field; if (F.wild || !kb) return false;
  const dir = d.x >= a.x ? 1 : -1, gap = dir > 0 ? F.x1 - d.x : d.x - F.x0;
  return kb - KX_DRAG * gap >= WALL_SLAM;
}
function wallSlam(B, f) {
  const v = Math.abs(f.kx), by = f.thrown && !out(f.thrown) ? f.thrown : null, side = f.kx > 0 ? 1 : -1;
  const dmg = Math.min(Math.max(1, Math.round(v * WALL_HURT)), Math.max(0, Math.ceil(f.hp) - 1));      // the wall hurts, but it is never the wall that puts a man down
  f.kx = -f.kx * 0.25; f.slamT = 1; f.slams = (f.slams || 0) + 1; f.thrown = null;
  f.hp -= dmg; f.dmgTaken += dmg; if (by) by.dmgDealt += dmg;
  f.stun = Math.max(f.stun, (0.3 + v / 250) * (1 - f.stunRes)); f.reel = Math.max(f.reel, REEL_TIME * (1 - f.stunRes));
  if (f.state === 'windup') { f.state = 'ready'; f.move = null; f.cd = BROKEN - f.atkTime * GATHER; }
  f.combo = null; f.flash = 0.12;
  B.exc += 0.05 * (by ? by.show : 1); B.shake = Math.max(B.shake, 1.5 + v / 40); B.hitstop = Math.max(B.hitstop, 0.05);
  fxText(B, f, $t('combat.wallSlam.into_the_wall_dmg', { dmg }), '#ffd24a', 'strong');
  snd(B, 'block', 1.3, f, 'big'); snd(B, 'stun', 1, f);
  fxDust(B, f.x, f.y, 6); vfx(B, { k: 'puff', under: true, x: f.x + side * 2, y: f.y, r: 9, n: 6, seed: rand(0, 6), dur: 0.6 });
  vfx(B, { k: 'ring', under: true, x: f.x, y: f.y, r: 10, col: '#ffe27a', dur: 0.3 });
  feed(B, by ? $t('combat.wallSlam.name_throws_name2_against_the', { name: by.g.name, name2: f.g.name }) : $t('combat.wallSlam.name_is_thrown_against_the_wall', { name: f.g.name }), by ? by.team : 1 - f.team, 'hit');
  if (by && f.hp < f.maxHp * 0.22) tryYield(B, f, by);      // and a man with nothing left may give it up there
}

function walkBy(f, ux, uy, mult, dt) {
  const sp = f.speed * mult * (f.snare > 0 ? 0.3 : 1) * (f.hamstrung ? HAMSTRUNG_PACE : 1);
  f.x += ux * sp * dt; f.y += uy * sp * dt * 0.8;
  f.walk += dt * 8; f.moving = true;
}

// A blow is WIND_UP of a man's time in the making, and he is RECOVER of it coming back. (Long enough in the making
// to be read: he gathers, holds, and strikes. It was three tenths and seven.) The first GATHER of his time in the
// making is the gathering, and that is what was added: it was taken from his coming back. So that no style is the
// better or the worse off for a blow being longer to read, the rest of the fight keeps time with it:
//   A man who has stood ready has gathered already. As much of the gathering as he has been ready and waiting for
//   (coming at his man, or stunned) is done when he begins: gathered. But not where his blow is at the man the player
//   fights as, who is given the whole of every blow to read.
//   Struck while he is still gathering, he goes on gathering (gatherOn): only his arm, once it is on its way
//   (armTime), is held up by a blow. And a crit breaks his blow only then, though a stun breaks it whenever it
//   comes. Broken, he is BROKEN seconds getting ready again, less his gathering.
//   After an ability he is ABIL_RECOVER of his time coming back, where it was six tenths; and a riposte is RIPOSTE
//   seconds in coming, less his gathering.
//   And he stands still for the gathering too, where he used to be free to follow his man: so his blow follows a man
//   who has gone, or been knocked, just past the end of it. STEP_IN paces for each second of his time, and he steps
//   in with it (performMove). A beast's blow follows nobody: given this, the bear won some five fights in a hundred
//   more against a man than it ever had.
// (Measured, seven thousand duels for each style among novices and as many among seasoned men: with these, every
// style wins within two or three fights in a hundred of what it won when a blow was three tenths in the making, and
// a man against a beast likewise. Without them, among seasoned men, the murmillo lost six or seven in a hundred and
// the retiarius gained as many: a man with a short blade was walked out of, held up and broken the more often, and
// was the later with his first blow.)
// (Since then a blow has been made twice as quick to see, from its beginning to the end of his coming back from it,
// and no oftener: the making and the gathering are half what they were, 0.45 and 0.15, and what was taken from them is
// given to his coming back. What is seen of his coming back, atkRec, is a quarter of his time.)
const WIND_UP = 0.225, RECOVER = 0.775, GATHER = 0.075;
const ABIL_RECOVER = 0.45, BROKEN = 0.3, RIPOSTE = 0.1, STEP_IN = 1;
// (head: how much of the making is done already. swingN: which of his two blows this is, sprPose.)
function startMove(f, move, t, head) { f.state = 'windup'; f.move = move; f.t = t - (head || 0); f.t0 = t; f.swingN = ((f.swingN | 0) + 1) & 1; f.domed = null; f.domeK = 0; f.asked = false; f.bend = 0; f.swingK = null; f.aimHeld = 0; f.aimK = null; f.slowBy = 0; }
// How much of his gathering he has done before he begins: as long as he has stood ready, less the moment it took to see that he was.
function gathered(f, dt) { return clamp(-f.cd - dt, 0, f.atkTime * GATHER); }
// How long before his blow lands his arm goes: the making of it, less the gathering.
function armTime(f) { return f.t0 * (1 - GATHER / WIND_UP); }
function gatherOn(f, dt) { if (f.state === 'windup' && f.t > armTime(f)) f.t = Math.max(armTime(f), f.t - dt); }

// ---------- the man the player fights as ----------
// Where the player is fighting with his own hands (B.hands), one man of his is his to move: B.me. He goes where he
// is sent, strikes when he is told to and the way he is sent to, at the man he has been set to face, and answers the
// blows that are made at him. Everything else is as it is for any man, and is still decided the way it always was:
// his aim, the weight of his arm, the other man's feet and shield, the dice. The hands choose the moment, the place
// and the way of a blow, and that is all they choose. What they are worth:
//   Left alone he is a little worse off than a man fighting for himself: his own feet and shield do only HERO_PASSIVE
//   of what they would, since he is waiting to be told.
//   A blow made at him is held for his answer, and a blow of his own for the other man's: the moment, below.
//   He gives ground slower than he comes on (BACK_FEET of his pace, going straight back from the man he faces), so he cannot walk out
//   of a fight; nor out of a blow, since one begun within reach of him comes on after him (HERO_CHASE).
// A fight with nobody's hands in it (one being worked out, or only watched) has no such man: B.me is null, and every
// one of these rules is out of it.
// (He had a step aside, a shove and a blow gathered heavy by holding the button down, and a press made too soon was
// kept for him: all taken out, so that his hands do two things, send a blow a way and answer one. tools/hands.js
// measures a scripted player against men of the same worth.)
const HERO_PASSIVE = 0.9;
const BACK_FEET = 0.7, HERO_CHASE = 10;
// A blow coming at him is told: a ring over the head of the man who has begun it, filling as his arm comes round.
// Made, and about to fall, it is held there for his answer: the moment, below.
const statOf = (f, k) => (f.g.stats && f.g.stats[k]) || 0;
// The blows now on their way to the player's man.
const tolds = B => B.me ? B.fighters.filter(o => o.team !== B.me.team && !out(o) && o.state === 'windup' && o.move === 'strike' && o.target === B.me) : [];
// Position of an incoming attack ring in picture pixels. The arena canvas already has the camera transform.
const TOLD_R = 5.2, TOLD_UP = 14;
// The arena figures are enlarged about their feet. The ground stays put, as do
// the rules' distances. The bar, warning and words all follow the new height.
function arenaScale(B, f) {
  return B.wild || f.g.beast ? 1 : arenaManScale(f.y);
}
function arenaManScale(y) {
  // A man at the far wall is further away. Bring him up to full size as he
  // leaves its shadow, keeping his head clear of the lines beneath the stands.
  const u = clamp((y - ARENA.y0) / 22, 0, 1);
  return 1 + 0.2 * u * u * (3 - 2 * u);
}
function arenaFoot(ctx, B, f) {
  const scale = arenaScale(B, f);
  if (scale !== 1) { ctx.translate(f.x * 2, f.y * 2); ctx.scale(scale, scale); ctx.translate(-f.x * 2, -f.y * 2); }
}
function toldAt(B, o) { const V = B && B.view || { z: 1, ox: 0, oy: 0 }; return { x: o.x * WORLD * V.z + V.ox, y: (o.y * WORLD - o.tall * FINE - TOLD_UP * SCALE) * V.z + V.oy, r: TOLD_R * SCALE * V.z }; }
const KEY_HOLD = 0.25, CAST_HOLD = 0.5;      // a key pressed a moment too soon still counts, for this long
// His own blow begins with a short step in (LUNGE), so that the press is seen at once.
const LUNGE = 16;
// His own blow is quicker in the making than another man's and longer in the coming back, so that it lands sooner
// after it is asked for and he strikes no oftener: HERO_WIND of his time, where another's is WIND_UP, and the rest of
// it coming back. And while he makes it his feet are still his own, at WIND_FEET of his pace.
const HERO_WIND = 0.15, WIND_FEET = 0.4;
// The strike button still held down when his blow is made, and the mouse on its way to say which blow, he holds the
// blow for as long as AIM_HOLD of his time, so that there is time to draw the way it is to go: it goes when the way is
// said, or at the end of that. It is no harder for having been held, and a button held with the mouse still loses nothing.
const AIM_HOLD = 0.45;
// The moment. A blow made at the man the player fights as is held as it is about to fall (B.moment): the fight
// stops, the picture closes on the two of them, and the way the striker swept his blow is drawn across them
// (drawMoment): it comes in from above for an overhead blow, from the striker's side for a thrust, from below for a
// rising cut and from behind for a low cut, which is drawn back across the leg; and from anywhere between, for a blow
// may be made any way round (AIM_TURN). He has MOMENT_TIME seconds to answer
// it, more or less by MOMENT_SKL for each point of Skill he has over or under the striker, between MOMENT_MIN and
// MOMENT_MAX. His answer is the right button held and the mouse flicked against the swipe (handWard): a dome opens
// on that side of him, whichever way round he flicked it. It is DOME_MIN degrees round if he answers with
// the last of his time and DOME_MAX if with the first (the first MOMENT_EASE of his time all counts as the first of
// it), and wider by DOME_SHIELD of what his shield is worth. Answered, the moment is over MOMENT_BEAT seconds later.
// A blow that comes in through the dome is turned for certain, and the striker is thrown off it: TURN_OFF times as
// long coming back from the least of domes and, from the widest, TURN_OPEN, more by TURN_STR for each point of
// Strength the man has over him and by TURN_SHIELD of what his shield is worth, up to TURN_MOST; and off his balance
// for as much of TURN_REEL seconds. The man's own arm is ready at once; but a blow of his own that was in the making
// is given up for it. So a dome raised with the last of his time must be raised nearly square against the blow, and
// one raised at once may be a good way off it; and only the widest, behind a shield, reaches a quarter round. A blow
// that comes in past the dome, or is not answered, is left to the dice as any man's is.
// Two blows that fall together (the second within MOMENT_JOIN seconds of the first) are held in the one moment, and
// the one dome must do for both.
// His own blow at a man is held the same way, for MOMENT_OWN seconds: the way his mouse was really drawn is shown
// (handAim's path), and the man answers it for himself (foeDome).
// No beast is in any of this, nor an ability, which has its own answers; and
// a man fighting for himself who is stunned, netted, off his balance or still thrown off a dome answers nothing, so
// that a blow at him is not held at all: that is the opening a dome makes. (The player's own man, with a hand to
// answer for him, is stopped only by a stun or a net.) A fight with nobody's hands in it has no moments.
// (tools/hands.js, a thousand fights each against a man of the same worth: the careful player, who answers a third
// of a second in, misses one blow in seven, puts one dome in ten a quarter round from the blow and the rest within
// thirty degrees of it, turns 62 in a hundred of the blows and abilities held over him and wins 88 fights, and 60
// against a man worth a third more; one who answers six tenths of a second in turns 23 and wins 54 and 12; one who
// answers in a sixth of a second and never errs wins 99 and 94. A man of the same worth turns 36 in a hundred of the
// careful player's plain blows, and 25 of blows hooked round. With MOMENT_TIME 0.8, between 0.4 and 1.4, the careful
// player turned 72 and won 94 and 80, and the slow one turned 53 and won 79 and 47: a player who answered late still
// won most of his fights. With the least of domes 50 degrees round, as it was while a dome went up on one of four sides only,
// the careful player won 83 against the man worth a third more, where he had won 74: a sliver that turned whatever
// it was raised roughly against cost nothing to raise late.)
const MOMENT_TIME = 0.55, MOMENT_SKL = 0.05, MOMENT_MIN = 0.3, MOMENT_MAX = 1.0, MOMENT_EASE = 0.15, MOMENT_BEAT = 0.2, MOMENT_OWN = 0.33, MOMENT_JOIN = 0.12, MOMENT_FADE = 0.4;
const DOME_MIN = 30, DOME_MAX = 150, DOME_SHIELD = 100, MOMENT_SLOW = 0.12;
const TURN_OFF = 2, TURN_OPEN = 3, TURN_STR = 0.05, TURN_SHIELD = 1.5, TURN_MOST = 4, TURN_REEL = 1.5, TURN_BACK = 1.1;
const momentTime = (a, d) => clamp(MOMENT_TIME * (1 + (statOf(d, 'skl') - statOf(a, 'skl')) * MOMENT_SKL), MOMENT_MIN, MOMENT_MAX);
const domeWidth = (d, k) => DOME_MIN + (DOME_MAX - DOME_MIN) * k + (d.block + (d.buff && d.buff.block || 0)) * DOME_SHIELD;
const turnOff = (a, d, k) => TURN_OFF + (clamp(TURN_OPEN + (statOf(d, 'str') - statOf(a, 'str')) * TURN_STR + d.block * TURN_SHIELD, TURN_OFF, TURN_MOST) - TURN_OFF) * k;
// Ways are in degrees round a man as the picture shows him: 0 on his right, 90 above him, 180 on his left, 270 below.
// How far round it is from one to another; and whether a dome is in the way of a blow that comes in from there.
const roundFrom = (a, b) => { const x = Math.abs(a - b) % 360; return x > 180 ? 360 - x : x; };
const domeMeets = (dome, from) => !!dome && roundFrom(dome.way, from) <= dome.width / 2;
// A way said by a hand: any number of degrees, brought round into the circle. Anything else is no way at all.
const wayOf = w => typeof w === 'number' && isFinite(w) ? ((w % 360) + 360) % 360 : null;
// A blow may be made any way round. Its turn is how far round it is from a thrust, in degrees: 0 a thrust, which
// comes in from the striker's own side; 45 a slash, down from his side; 90 an overhead blow, from above; 135 a
// backhand, down from the far side of the man; 180 a low cut, from the far side; 225 a cut to the body, up from the
// far side; 270 a rising cut, from below; 315 an upward thrust, up from the striker's side. Between two of them it is
// part the one and part the other (aimMix), and is called by the nearer (aimKind).
const AIM_ROUND = ['thrust', 'slash', 'over', 'back', 'low', 'body', 'rise', 'up'], AIM_STEP = 360 / AIM_ROUND.length, AIM_TURN = {};
AIM_ROUND.forEach((k, i) => { AIM_TURN[k] = i * AIM_STEP; });
const aimKind = turn => turn == null ? null : AIM_ROUND[Math.round(turn / AIM_STEP) % AIM_ROUND.length];
// Where a blow of that turn comes in from, made by a at d; and the turn of the blow f is making (his school's, where
// he has been sent to make no other, and turned as he has turned it: f.bend).
const blowFrom = (turn, a, d) => a.x >= d.x ? turn : (540 - turn) % 360;
const blowTurn = (B, f) => { const t = aimOf(B, f); return t != null ? t : wayOf((AIM_TURN[SWING_AIM[(SWINGS[f.g.cls] || SWINGS.murmillo)[(f.swingN | 0) & 1]]] || 0) + (f.bend || 0)); };
// A man fighting for himself turns his blow at the player's man off the way his school makes it, so that it may come
// in from anywhere: as much as BEND_SKL degrees either way for each point of his Skill, and never more than BEND_MOST,
// which is halfway to the next. A green man's blows come in nearly square, and a seasoned man's from all round. (sendBlow)
const BEND_SKL = 2.5, BEND_MOST = 45;
// The swipe of a blow, for the rules and for the eye: from, where it comes in; from0, where it set out to come in
// (the same, unless the player's own hand hooked it on the way); pts, its line, a length of 1 ending where it lands
// (x to the right, y down). The player's own is the line his mouse was drawn (handAim's path), where he drew one.
function swipeOf(B, f, t) {
  const P = f === B.me && B.inp.aim != null && B.inp.path && B.inp.path.length > 2 ? B.inp.path : null;
  if (P) {
    const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const tot = L[L.length - 1];
    if (tot > 0) {
      const at = k => { const d = k * tot; let i = 1; while (i < P.length - 1 && L[i] < d) i++; const s = (d - L[i - 1]) / ((L[i] - L[i - 1]) || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * s, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * s]; };
      const end = P[P.length - 1], a = at(0.6), b = at(0.4), deg = (x, y) => (Math.atan2(y, -x) * 180 / Math.PI + 360) % 360;      // (a line going that way comes in from the other side)
      return { from: deg(end[0] - a[0], end[1] - a[1]), from0: deg(b[0] - P[0][0], b[1] - P[0][1]), pts: P.map(p => [(p[0] - end[0]) / tot, (p[1] - end[1]) / tot]) };
    }
  }
  const from = blowFrom(blowTurn(B, f), f, t);
  return { from, from0: from, pts: swipeLine(from) };
}
// The line of a thing that comes in from there, a little bowed.
function swipeLine(from) {
  const r = from * Math.PI / 180, pts = [];
  for (let i = 0; i <= 8; i++) { const k = 1 - i / 8, bow = Math.sin(Math.PI * k) * 0.12; pts.push([Math.cos(r) * k - Math.sin(r) * bow, -Math.sin(r) * k - Math.cos(r) * bow]); }
  return pts;
}
// A man's own answer to the player's blow. How soon he answers is ANS_QUICK of his time against his equal, more or
// less by ANS_SKL for each point of Skill between them and by as much as half ANS_SPREAD either way by chance: too
// slow, and he raises nothing. He reads where it comes from rightly ANS_READ of the time and ANS_READ_SKL more for
// each point of his Skill (wrongly, it is a quarter round from there), and his dome goes up within ANS_OFF degrees
// of what he read; and what he reads is where the blow set out to come
// in, unless he is man enough to wait for where it does (ANS_WAIT a point of Skill): a blow hooked at the last gets
// round a green man's dome. A man off his balance, stunned, netted or still thrown off a dome answers nothing (cannot).
// A blow of the player's that was held for a man's answer and has come in past his dome is slipped by his own feet
// only PAST_DODGE as often as another would be: his dome was his answer to it. (His shield may still meet it.)
const PAST_DODGE = 0;
const cannot = d => d.open > 0 || d.stun > 0 || d.snare > 0 || d.beatT > 0;
const ANS_QUICK = -0.08, ANS_SKL = 0.03, ANS_SPREAD = 0.6, ANS_READ = 0.4, ANS_READ_SKL = 0.025, ANS_WAIT = 0.04, ANS_OFF = 15;
function foeDome(a, d, s) {
  if (cannot(d)) return null;
  const k = Math.min(1, ANS_QUICK + (statOf(d, 'skl') - statOf(a, 'skl')) * ANS_SKL + (Math.random() - 0.5) * ANS_SPREAD);
  if (k <= 0) return null;
  const seen = Math.random() < clamp(statOf(d, 'skl') * ANS_WAIT, 0, 0.9) ? s.from : s.from0;
  const right = Math.random() < clamp(ANS_READ + statOf(d, 'skl') * ANS_READ_SKL, 0, 0.95);
  const way = wayOf(seen + (Math.random() * 2 - 1) * ANS_OFF + (right ? 0 : Math.random() < 0.5 ? 90 : 270));
  return { way, k, width: domeWidth(d, k) };
}
// A blow is made and about to fall. If it is one to be answered it is held (true), once: f.asked.
function askMoment(B, f, t, dist) {
  if (f.asked || !B.hands || !B.me || B.duo || B.over || f.move !== 'strike' || t.g.beast || (f.g.beast && t !== B.me) || out(t)) return false;      // (a beast raises no dome; its own blow is turned on one as a man's is)
  const mine = t === B.me;
  if (!mine && (f !== B.me || dist > f.reach * 1.4 || cannot(t))) return false;
  if (mine && (t.stun > 0 || t.snare > 0 || t.combo || dist > f.reach * 1.4 + HERO_CHASE)) return false;
  f.asked = true;
  const s = swipeOf(B, f, t), M = B.moment = { mine, d: t, blows: [{ f, from: s.from, pts: s.pts }], dur: mine ? momentTime(f, t) : MOMENT_OWN, left: 0, said: mine ? null : foeDome(f, t, s), shut: 0, age: 0 };
  M.left = M.dur;
  if (mine) for (const o of tolds(B)) if (o !== f && !o.asked && o.t <= MOMENT_JOIN && Math.hypot(o.x - t.x, o.y - t.y) <= o.reach * 1.4 + HERO_CHASE) { const q = swipeOf(B, o, t); o.asked = true; o.t = 0; M.blows.push({ f: o, from: q.from, pts: q.pts }); }
  snd(B, 'moment', 1, t);
  return true;
}
// An ability is coming at the player's man, and is held for his answer as a blow is (abilities.js asks, and hears
// how it was answered: castAnswered). It comes in from any way round, which the swipe shows him. He has no answer
// to make stunned or in a net, and none to a thing that neither strikes him nor nets him. It comes quicker than a
// blow: he has CAST_QUICK of the time he would have for one.
// (tools/hands.js, a thousand even fights and five hundred against a man worth a third more: with the whole of a
// blow's time for it the careful player won 97 and 88 in a hundred, where he had won 95 and 75 while an answer was
// paid for in charge; with half of it he wins 94 and 79.)
const CAST_QUICK = 0.5;
function askCast(B, f, ab, t, x) {
  if (!B.hands || t !== B.me || B.duo || B.over || B.moment || out(t) || out(f) || t.stun > 0 || t.snare > 0 || !(x.mult || x.net)) return false;
  const from = Math.random() * 360, dur = momentTime(f, t) * CAST_QUICK;
  B.moment = { mine: true, d: t, cast: { f, ab, x }, blows: [{ f, from, pts: swipeLine(from) }], dur, left: dur, said: null, shut: 0, age: 0 };
  giveUp(B, t); snd(B, 'ready', 1, t);
  return true;
}
// The moment goes by, in seconds by the clock on the wall. While it lasts (true) nobody moves. Over, each blow in it
// is one the dome met or is not (f.domed, and how much of a dome: f.domeK), and goes on.
function stepMoment(B, dt) {
  const M = B.moment; M.age += dt;
  const held = !out(M.d) && M.blows.some(b => !out(b.f)) && B.hands && !B.over && (M.mine ? B.me === M.d : B.me === M.blows[0].f);
  if (held) { if (M.said && M.mine) { M.shut -= dt; if (M.shut > 0) return true; } else { M.left -= dt; if (M.left > 0) return true; } }
  for (const b of M.blows) if (held && domeMeets(M.said, b.from)) { b.met = true; if (!M.cast) { b.f.domed = M.d; b.f.domeK = M.said.k; } }
  B.moment = null; B.momentWas = M;
  if (M.cast) castAnswered(B, M, held, !!M.blows[0].met);
  return false;
}
// The blow he was in the middle of making is given up for his answer.
function giveUp(B, f) { if (f.state !== 'windup') return; f.state = 'ready'; f.move = null; f.cd = 0; f.swingN = ((f.swingN | 0) + 1) & 1; B.inp.hitT = 0; f.snapT = 0.1; }
// His answer: the right button held and the mouse flicked that way (in degrees, as ways are counted: main.js).
function handWard(B, way) {
  const M = B.moment, f = B.me; way = wayOf(way);
  if (!M || !M.mine || M.said || !f || way === null) return false;
  const k = clamp(M.left / (M.dur * (1 - MOMENT_EASE)), 0, 1);
  M.said = { way, k, width: domeWidth(f, k) }; M.shut = MOMENT_BEAT;
  giveUp(B, f); f.snapT = 0.1; snd(B, 'dome', 0.7 + 0.5 * k, f, f.c.shield);
  return true;
}
// A blow sent a way. The strike button held, the mouse drawn a little way across the sand before the blow goes says
// which blow it is (handAim, which main.js calls with the way it was drawn; not drawn at all, it is his school's usual
// blow, and nothing here is in it):
//   towards his man   a thrust: a little lighter, and it may open a vein
//   downwards         an overhead blow: heavier, easier to see coming and so to get out of, and it may daze (DAZE seconds stunned)
//   upwards           a rising cut: lighter, it comes up under a shield (which meets it only `under` as often), and it may cut the sword arm
//   away from him     a low cut, drawn back across the leg: the lightest and the hardest to land, and it may hamstring
// and the four between them:
//   down and towards him   a slash: it drives him back `drive` times as far as another blow, and so into a wall that is behind him
//   down and away          a backhand: it may turn him half round, so that he is exposed for EXPOSE seconds
//   up and away            a cut to the body: light, and it may wind him (WIND: his blows the weaker for a while)
//   up and towards him     an upward thrust: light, and `pierce` of his armour is no use against it
// Drawn any way between two neighbours, it is a blow between the two (aimMix).
// dmg and acc are what his damage and his aim are multiplied by; bleed, daze, arm, ham, bare and wind the chance of each on a blow
// that lands unblocked (good armour on that part of him may still turn a wound aside, as it does one from a telling blow).
// (tools/hands.js, four hundred fights each against a man of the same worth, a careful player sending every blow of
// his the one way, and five hundred against a man worth a third more: thrusts win 95 in a hundred and 83, slashes 95
// and 78, overhead blows 94 and 80, backhands 94 and 78, low cuts 92 and 72, cuts to the body 95 and 79, rising cuts
// 95 and 81 and upward thrusts 93 and 80, where his usual blows win 94 and 79. None of them is the way to win; the
// low cut least of all, which is for the once it takes to lame a man and not for the whole of a fight.)
// word is what is said over him as he makes it, and may what is written under it on the rose (drawRose).
const AIMS = {
  thrust: { name: 'thrust', word: 'thrust', may: 'bleeds', dmg: 0.9, acc: 1, bleed: 0.35 },
  slash: { name: 'slash', word: 'slash', may: $t('combat.AIMS.slash.drives_back'), dmg: 1, acc: 0.95, drive: 1.8 },
  over: { name: $t('combat.AIMS.over.overhead_blow'), word: 'overhead', may: 'dazes', dmg: 1.15, acc: 0.85, daze: 0.3 },
  back: { name: 'backhand', word: 'backhand', may: 'exposes', dmg: 1, acc: 0.85, bare: 0.4 },
  low: { name: $t('combat.AIMS.low.low_cut'), word: $t('combat.AIMS.low.low_cut'), may: 'lames', dmg: 0.8, acc: 0.85, ham: 0.35 },
  body: { name: $t('combat.AIMS.body.cut_to_the_body'), word: $t('combat.AIMS.body.body_cut'), may: 'weakens', dmg: 0.85, acc: 0.9, wind: 0.4 },
  rise: { name: $t('combat.AIMS.rise.rising_cut'), word: $t('combat.AIMS.rise.rising_cut'), may: $t('combat.AIMS.rise.cuts_the_arm'), dmg: 0.8, acc: 1, under: 0.5, arm: 0.25 },
  up: { name: $t('combat.AIMS.up.upward_thrust'), word: 'upthrust', may: 'pierces', dmg: 0.9, acc: 0.95, pierce: 0.6 },
};
const EXPOSE = 2.5, WIND = { t: 4, amt: 0.25 };
// What a blow of that turn is (AIM_TURN). Made square, it is wholly one of the eight. Between two of them it is part
// the one and part the other, by how far round it is from each (part): its weight, its aim and what a shield meets of
// it lie between theirs, and each wound it may make is as much the less likely. k is the nearer, which it is called by.
function aimMix(turn) {
  const N = AIM_ROUND.length, q = turn / AIM_STEP, i = Math.floor(q) % N, w = q - Math.floor(q), ka = AIM_ROUND[i], kb = AIM_ROUND[(i + 1) % N], a = AIMS[ka], b = AIMS[kb], k = aimKind(turn);
  const mix = (n, none) => (a[n] || none) * (1 - w) + (b[n] || none) * w;
  return { k, name: AIMS[k].name, word: AIMS[k].word, part: { [ka]: 1 - w, [kb]: w }, dmg: mix('dmg', 1), acc: mix('acc', 1), under: mix('under', 1), bleed: mix('bleed', 0), daze: mix('daze', 0), arm: mix('arm', 0), ham: mix('ham', 0), drive: mix('drive', 1), bare: mix('bare', 0), wind: mix('wind', 0), pierce: mix('pierce', 0) };
}
// The mouse still on its way when his blow is made (handAim's moving), and no way yet said, the blow waits for it: as
// long as AIM_WAIT, and no longer. A mouse that is still loses nothing by it.
const AIM_WAIT = 0.1;
const DAZE = 0.5;
// His school's own way of coming down and thrusting. For the other six a long shaft needs room to turn.
const aimedWith = (blade, shaft) => ({ murmillo: blade, thraex: blade, hoplomachus: shaft, retiarius: shaft, dimachaerus: blade });
const AIM_SWING = {
  thrust: { murmillo: 'thrust', thraex: 'thrust', hoplomachus: 'under', retiarius: 'under', dimachaerus: 'left' },
  over: { murmillo: 'hack', thraex: 'hook', hoplomachus: 'over', retiarius: 'rake', dimachaerus: 'cut' },
  slash: aimedWith('slash', 'sweep'), back: aimedWith('back', 'reverse'),
  low: aimedWith('low', 'reap'), body: aimedWith('body', 'waist'),
  rise: aimedWith('rise', 'lift'), up: aimedWith('up', 'high'),
};
// A man fighting for himself sends his blows too. Each school is drawn making two blows by turns (SWINGS), and each of
// those is one of these (SWING_AIM: the cut across of the two-sword man is only a cut). He means it, so that it is
// that blow and not only the look of it, as often as his Skill lets him: AIM_SKL a point, between AIM_LEAST and
// AIM_MOST. (meansIt, asked once as he begins the blow: f.aimK.) At the player's own man, AIM_LOW of the blows he
// means are low cuts instead, which no school makes by itself: so that he must be answered on every side.
// An overhead blow is OVER_SLOW times as long in the making, and as much the shorter coming back, so that he strikes
// no less often; a rising cut gets under a shield, which meets it only half as often by itself (AIMS.rise.under).
// The ring over a man who has begun a blow at the player's man shows which it is (drawn where the ring is).
// (tools/duels.js, 1,200 fights a school at each of two worths, before and after: Murmillo 624 and 610 won, then 603
// and 570; Thraex 558 and 582, then 606 and 625; Retiarius 550 and 664, then 542 and 654; Hoplomachus 619 and 628,
// then 583 and 651; Dimachaerus 649 and 516, then 666 and 500. The Thraex gains by his rising cut.)
const SWING_AIM = { hack: 'over', hook: 'over', over: 'over', rake: 'over', thrust: 'thrust', under: 'thrust', left: 'thrust', rise: 'rise' };
const AIM_SKL = 0.03, AIM_LEAST = 0.15, AIM_MOST = 0.7, AIM_LOW = 0.2, OVER_SLOW = 1.35;
function meansIt(f, atMe) {
  if (f.g.beast) return null;
  const k = SWING_AIM[(SWINGS[f.g.cls] || SWINGS.murmillo)[(f.swingN | 0) & 1]];
  return !k || Math.random() >= clamp(statOf(f, 'skl') * AIM_SKL, AIM_LEAST, AIM_MOST) ? null : atMe && Math.random() < AIM_LOW ? 'low' : k;
}
// The blow he has just begun is this one. (An overhead blow is longer in the making: OVER_SLOW. A low cut is seen to
// be one. And at the player's own man it is turned off its way, more or less: f.bend, in degrees.)
function sendBlow(f, k, atMe) { f.aimK = k || null; if (k === 'low') f.swingK = AIM_SWING.low[f.g.cls] || 'low'; f.bend = atMe ? (Math.random() * 2 - 1) * (f.g.beast ? BEND_MOST : Math.min(BEND_MOST, statOf(f, 'skl') * BEND_SKL)) : 0; if (k === 'over') { const more = f.t0 * (OVER_SLOW - 1); f.t += more; f.t0 += more; f.slowBy = more; } }
// The turn of the blow he means (AIM_TURN), or null where he means none and it is his usual blow: for the man the
// player fights as, what the way the mouse was drawn comes to for a man facing as he faces; for another, the blow he
// was sent to make, turned as he turned it.
function aimOf(B, f) { if (f !== B.me) return f.aimK ? wayOf(AIM_TURN[f.aimK] + (f.bend || 0)) : null; const w = B.inp.aim; return w == null ? null : f.facing > 0 ? (360 - w) % 360 : (w + 180) % 360; }
// Whom the player may fight as: a man of his own who is still on his feet.
const myMen = B => B.fighters.filter(f => f.team === 0 && !f.g.beast && !out(f));
// He may change his mind about which man he is while the fight is young (SWAP_TIME seconds) and the man he has is
// untouched: has struck at nobody, and has not been hurt.
const SWAP_TIME = 10;
const maySwap = B => !!(B.hands && B.me && !B.over && !B.take && B.intro <= 0 && B.time < SWAP_TIME && !B.me.swings && B.me.hp >= B.me.maxHp && myMen(B).length > 1);
// The player's hands go to this man (or, given nobody, to no one).
function fightAs(B, f) {
  const was = B.me, I = B.inp;
  if (was && was !== f) { was.lock = null; was.retarget = 0; }
  I.hitT = I.castT = 0; I.cast = -1; I.aim = null; I.aimMove = false; I.aimDone = false; I.path = null; I.rose = null;
  if (!f || f.team !== 0 || f.g.beast || out(f)) { B.me = null; return false; }
  if (was !== f) f.lock = null;
  B.me = f; B.meWas = f; B.take = null;
  return true;
}
// The player takes his hands out of the fight, or puts them back in. (Back in, the fight asks whom: stepBattle.)
function setHands(B, on) {
  B.hands = !!on;
  B.watching = null;
  if (!on) { fightAs(B, null); B.take = null; }
  return B.hands;
}
// Two players, each fighting as a man of his own (a match between two players: net.js). Each side has a man and hands
// of its own (B.duo.ctx: me, meWas and inp, as B has them for one player), and B has those of whichever side is being
// moved: that side's while its man is moved (stepBattle) or its hands are heard (duoHear), and between them those of
// the side whose player is at this screen (B.duo.side), which is the side the picture is drawn for. Both players' games
// step the same fight, and each must come to the same thing: so nothing that is moved for one side may ask after the
// other's hands, and none of the rules that are the player's alone is in it (the moment, which holds the fight for one
// man's answer; his feet and shield doing less unasked; the stop to choose an ability, since both games would wait).
function duoBegin(B, side) {
  const fresh = () => ({ mx: 0, my: 0, strike: false, hitT: 0, cast: -1, castT: 0, aim: null, aimMove: false, aimDone: false, path: null, rose: null });
  B.hands = true; B.askAb = false;
  B.duo = { side, at: side, ctx: [0, 1].map(t => { const f = B.fighters.find(x => x.team === t && !x.g.beast) || null; return { me: f, meWas: f, inp: fresh() }; }) };
  const c = B.duo.ctx[side]; B.me = c.me; B.meWas = c.meWas; B.inp = c.inp;
}
// B is given the hands of that side, and what the other side's did is kept.
function duoAs(B, team) {
  const D = B.duo;
  if (D.at === team) return;
  const was = D.ctx[D.at]; was.me = B.me; was.meWas = B.meWas; was.inp = B.inp;
  const c = D.ctx[team]; B.me = c.me; B.meWas = c.meWas; B.inp = c.inp; D.at = team;
}
// What one side's hands did (as the rest of these hear it: a name and what it was given), done to that side's man.
const DUO_HANDS = { handDown: (B, a) => handDown(B, a[0], a[1]), handUp: (B, a) => handUp(B, a[0]), handMove: (B, a) => handMove(B, a[0], a[1]), handAim: (B, a) => handAim(B, a[0], a[1], a[2]), faceNext: (B, a) => faceNext(B, a[0]) };
function duoHear(B, team, what, a) {
  const D = B.duo, fn = DUO_HANDS[what];
  if (!D || !fn || (team !== 0 && team !== 1)) return false;
  duoAs(B, team); D.hearing = true;
  try { fn(B, Array.isArray(a) ? a : []); } finally { D.hearing = false; duoAs(B, D.side); }
  return true;
}
// Where the player's hands are on one side of such a match, what they do is not done at once: it is handed to the
// match (B.duo.hold, which net.js gives it), which sends it to the other game and has both do it on the same step.
const heldFor = (B, what, a) => !!(B.duo && B.duo.hold && !B.duo.hearing && B.duo.hold(what, a));
// What his hands are doing, as main.js hears of it: a key or a button going down, coming up, and which way he is sent.
//   strike: as it says, and held     cast: his ability number n
// While a blow or an ability is held over him (the moment), his answer is handWard.
function handDown(B, k, n) {
  if (heldFor(B, 'handDown', [k, n])) return;
  const I = B.inp;
  if (k === 'strike') I.hitT = KEY_HOLD;
  else if (k === 'cast') { I.cast = n | 0; I.castT = CAST_HOLD; }
  if (k === 'strike') { I.strike = true; I.aim = null; I.aimMove = false; I.aimDone = false; I.path = null; }      // (a new press: nothing has been drawn yet)
}
function handUp(B, k) {
  if (heldFor(B, 'handUp', [k])) return;
  const I = B.inp;
  if (k === 'strike') I.strike = false; else if (!k) { I.strike = false; I.mx = I.my = 0; I.aimMove = false; I.rose = null; }
}
// Which way the mouse has been drawn since the strike button went down, in degrees as ways are counted (0 to the right, 90 up, 180 to the left, 270 down, and anything between): or not far enough to say.
// moving: the mouse is still on its way somewhere, and has not got there (AIM_WAIT).
// path: the line it has been drawn along, as points [x, y] counted from where the button went down, in widths of the picture and y downwards: kept with the way it says (swipeOf).
// (Once the blow it was for has gone, with the button up, the hand's following through says nothing more: aimDone, until the next press.)
function handAim(B, way, moving, path) { if (heldFor(B, 'handAim', [way, moving, path]) || B.inp.aimDone) return; B.inp.aim = wayOf(way); B.inp.aimMove = !!moving && B.inp.aim === null; B.inp.path = B.inp.aim !== null && path ? path : null; }
// Where on the picture the strike button went down (u and v, each from nothing to 1 across it and down it) and how far
// the mouse must be drawn from there to say a way (r, of the picture's width): the rose is drawn there (drawRose). Nowhere, and there is none.
// ward: it is the right button that is down, and the rose is that of his answer to a blow (handWard).
function handRose(B, at) { B.inp.rose = at && at.r > 0 ? { u: at.u, v: at.v, r: at.r, ward: !!at.ward } : null; }
function handMove(B, mx, my) { if (heldFor(B, 'handMove', [mx || 0, my || 0])) return; B.inp.mx = mx || 0; B.inp.my = my || 0; }
// The man he faces, and strikes at. Left alone it is whoever is nearest. Named (faceFoe), it is that man until he is out of it.
function faceFoe(B, o) {
  const f = B.me; if (!f) return false;
  if (!o || out(o) || o.team === f.team) { f.lock = null; return false; }
  f.lock = o; f.target = o; f.facing = o.x >= f.x ? 1 : -1;
  return true;
}
// The next foe along, or the one before.
function faceNext(B, dir) {
  if (heldFor(B, 'faceNext', [dir || 1])) return true;
  const f = B.me; if (!f) return false;
  const foes = liveFoes(B, f); if (!foes.length) return false;
  return faceFoe(B, foes[(foes.indexOf(f.target) + (dir || 1) + foes.length) % foes.length]);
}
// His charge full, the fight stops for him and he is asked which ability (B.pick: only where the fight is being shown
// and asks, B.askAb, which main.js sets). He names one, and it is used on the man he faces; or he holds the charge,
// fights on with it full, and is asked again in HOLD_TIME seconds. While he holds it its number still uses it at once.
const HOLD_TIME = 4;
function pickAbility(B, i) {
  const f = B.pick, ab = f && f.abl[i];
  if (!ab) return false;
  B.pick = null;
  if (f.target && !out(f.target)) f.castAt = f.target;
  if (!out(f)) castAbility(B, f, ab);
  return true;
}
function holdCharge(B) {
  const f = B.pick;
  if (!f) return false;
  f.holdT = HOLD_TIME; B.pick = null;
  fxText(B, f, $t('combat.holdCharge.holds_it'), '#ffd24a');
  return true;
}
// One moment of him. (What every man does unasked has been done already: he bleeds and his charge builds.)
function handAct(B, f, dt) {
  const I = B.inp;
  f.holdT = Math.max(0, (f.holdT || 0) - dt); f.snapT = Math.max(0, (f.snapT || 0) - dt);
  I.hitT = Math.max(0, I.hitT - dt); I.castT = Math.max(0, I.castT - dt);
  if (f.lock && out(f.lock)) f.lock = null;
  if (f.lock) f.target = f.lock;
  else if (!f.target || out(f.target) || f.retarget <= 0) {      // nobody named: the nearest, and he does not change his mind for a pace or two
    let best = null, bd = 1e9;
    for (const o of B.fighters) {
      if (o.team === f.team || out(o)) continue;
      const dd = Math.hypot(o.x - f.x, (o.y - f.y) * 1.3) - (o === f.target ? 8 : 0);
      if (dd < bd) { bd = dd; best = o; }
    }
    f.target = best; f.retarget = 0.3;
  }
  const t = f.target;
  let dx = f.facing, dy = 0, dist = 1e9, ux = f.facing, uy = 0;
  if (t) { dx = t.x - f.x; dy = t.y - f.y; dist = Math.hypot(dx, dy) || 0.01; ux = dx / dist; uy = dy / dist; f.facing = dx >= 0 ? 1 : -1; }
  if (f.stun > 0) { f.stun -= dt; f.combo = null; gatherOn(f, dt); return; }
  if (f.combo) { comboStep(B, f, dt); return; }
  if (f.state === 'windup') {                 // a blow begun is gone through with, where he stands
    f.t -= dt;
    if (f.move === 'strike') { const k = aimKind(aimOf(B, f)); f.swingK = k ? AIM_SWING[k][f.g.cls] || null : null; }      // (he is seen making the blow he has been sent to make)
    // (made, and the mouse still on its way to say which blow: it waits for it, longer while the button is down. Not a blow that has had its moment: that one goes at once.)
    const wait = f.t <= 0 && f.move === 'strike' && !f.asked && I.aim == null && I.aimMove && f.aimHeld < (I.strike ? f.atkTime * AIM_HOLD : AIM_WAIT);
    if (wait) { f.t = 0; f.aimHeld += dt; }
    if (f.t <= 0 && !wait) { if (!t) { f.state = 'ready'; f.move = null; } else if (!askMoment(B, f, t, dist)) performMove(B, f, t, dx, dy, dist); }      // (made: and held a moment for the other man's answer, if he has one to give)
    else { const ml = Math.hypot(I.mx, I.my); if (ml > 0.01) walkBy(f, I.mx / ml, I.my / ml, WIND_FEET * Math.min(1, ml), dt); }      // (he may still shift his feet under it)
    return;
  }
  // an ability: when the word is given, and his charge is full. Until then he holds it.
  if (I.castT > 0 && f.charge >= 100) {
    const ab = f.abl[I.cast];
    I.castT = 0; I.cast = -1;
    if (ab) { if (t) f.castAt = t; castAbility(B, f, ab); return; }
  }
  if (B.askAb && f.charge >= 100 && !(f.holdT > 0) && f.abl.length && !B.moment) { B.pick = f; return; }      // his charge is full: the fight stops, and he is asked which
  if (f.cd <= 0 && (I.strike || I.hitT > 0)) {
    I.hitT = 0; f.swings = (f.swings || 0) + 1;
    startMove(f, 'strike', f.atkTime * HERO_WIND, gathered(f, dt) * HERO_WIND / WIND_UP);
    // (seen and heard at once: a short step in behind it, where there is room for one, and the air of it)
    f.snapT = 0.1; snd(B, 'draw', 1, f); fxDust(B, f.x - f.facing * 2, f.y, 2);
    if (t && dist > f.reach * 0.7) { f.kx += f.facing * LUNGE; f.thrown = null; }
    return;
  }
  const ml = Math.hypot(I.mx, I.my);
  if (ml > 0.01) {
    const mx = I.mx / ml, my = I.my / ml, along = t ? mx * ux + my * uy : 1;
    walkBy(f, mx, my, (along >= 0 ? 1 : 1 + along * (1 - BACK_FEET)) * Math.min(1, ml), dt);
  }
}

function performMove(B, f, t, dx, dy, dist) {
  f.move = null; f.beaten = false; f.thrownOff = 0;
  const turn = aimOf(B, f), A = turn != null ? aimMix(turn) : null, aimK = A ? A.k : null;      // (and a blow sent a way: AIMS, and what lies between two of them)
  if (f === B.me) { f.swingK = aimK ? AIM_SWING[aimK][f.g.cls] || null : null; if (!B.inp.strike) { B.inp.aim = null; B.inp.aimMove = false; B.inp.aimDone = true; } }
  if (A && (f === B.me || t === B.me)) { fxText(B, f, A.word, '#e8d7a0'); snd(B, 'blow', 1, f, aimK); }      // (said and heard as he makes it, whether or not it lands: his own blows, and those made at him)
  // (the man the player fights as cannot walk out of a blow that was begun within reach of him: it comes on after him.
  // And any man's blow follows its man a little way, since he has stood still for the whole making of it: STEP_IN.
  // A beast's does not.)
  if (!out(t) && dist > f.reach * 1.4 && dist <= f.reach * 1.4 + (t === B.me ? HERO_CHASE : f.g.beast ? 0 : f.atkTime * STEP_IN)) {
    const go = dist - f.reach * 1.2;
    f.x = clamp(f.x + dx / dist * go, B.field.x0, B.field.x1); f.y = clamp(f.y + dy / dist * go, B.field.y0, B.field.y1); dist -= go;
    fxDust(B, f.x, f.y, 2);
  }
  if (!out(t) && dist <= f.reach * 1.4) {
    const dazes = !!A && !!A.daze && Math.random() < A.daze;
    const r = resolveAttack(B, f, t, A ? { mult: A.dmg, aim: A, stun: dazes ? DAZE : 0 } : null);
    if (A) { (f.aims = f.aims || {})[aimK] = (f.aims[aimK] || 0) + 1; if (dazes && r === 'hit') { fxText(B, t, 'dazed', '#ffd24a'); snd(B, 'stun', 1, t); } }
  }
  f.state = 'ready';
  f.cd = f.atkTime * (f === B.me ? 1 - HERO_WIND : RECOVER) * (f.buff && f.buff.haste ? f.buff.haste : 1);
  if (f.slowBy) { f.cd = Math.max(0.05, f.cd - f.slowBy); f.slowBy = 0; }      // (what an overhead blow was longer in the making, it is shorter coming back)      // (the player's own man: quicker in the making, and so longer coming back)
  // Turned on a dome (the moment), his blow is thrown off it: he is that many times as long coming back from it
  // (turnOff), and is seen thrown back for the first of that.
  if (f.beaten) { const off = f.thrownOff || TURN_OFF; f.beaten = false; f.thrownOff = 0; f.cd *= off; f.beatT = f.beat0 = Math.min(f.cd, TURN_BACK + 0.5 * (off - TURN_OFF) / (TURN_MOST - TURN_OFF)); f.kx = -f.facing * (48 + 16 * (off - TURN_OFF) / (TURN_MOST - TURN_OFF)); f.thrown = null; fxText(B, f, $t('combat.performMove.thrown_off'), '#ffe9a0'); fxDust(B, f.x, f.y, 3); }
  f.atkAnim = 1; f.slash = 0.12; f.atkAge = 0; f.atkRec = clamp(f.atkTime * 0.25, 0.15, 0.3);      // (atkRec: how long he is seen coming back from it: not the whole of a long recovery, or he would stand in his blow)
  if (!f.g.beast) {
    const sv = swingOf(f.g.cls, f.swingN, f.swingK).vfx;      // (what is seen of it in the air goes with the blow it was: SWING)
    if (sv.jab) vfx(B, { k: 'jab', x: f.x, y: f.y, dir: f.facing, len: sv.len || f.reach, up: sv.up, slope: sv.slope, x0: sv.x0, dur: 0.14 });
    else vfx(B, { k: 'swing', f, x: f.x, y: f.y, dir: f.facing, r: sv.r, a0: sv.a0, span: sv.span, cx: sv.cx, cy: sv.cy, col: '#efe8d2', dur: 0.17 });
  } else vfx(B, { k: 'maul', kind: f.g.cls, x: f.x, y: f.y, dir: f.facing, dur: 0.26 });      // a beast's blow: what it struck with is seen in the air where it struck (drawVfx)
}

function updateFighter(B, f, dt) {
  if (f.pose && ((f.pose.t -= dt) <= 0 || out(f))) f.pose = null;
  f.flash = Math.max(0, f.flash - dt); f.hitT = Math.max(0, f.hitT - dt); f.slipT = Math.max(0, f.slipT - dt); f.beatT = Math.max(0, f.beatT - dt);
  f.atkAnim = Math.max(0, f.atkAnim - dt * 4); f.atkAge = Math.min(9, f.atkAge + dt);
  f.slash = Math.max(0, f.slash - dt);
  f.guard = Math.max(0, f.guard - dt);
  f.open = Math.max(0, f.open - dt); f.flourish = Math.max(0, f.flourish - dt);
  f.x += f.kx * dt;
  f.kx *= Math.pow(0.002, dt);
  f.moving = false;
  if (!out(f)) fighterAct(B, f, dt);
  if (f.moving && Math.random() < dt * 4) fxDust(B, f.x - f.facing * 2, f.y, 1);
  if (f.slamT > 0) f.slamT -= dt;
  if (!B.field.wild && f.thrown && !out(f) && !(f.slamT > 0) && Math.abs(f.kx) >= WALL_SLAM && (f.kx < 0 ? f.x <= B.field.x0 : f.x >= B.field.x1)) wallSlam(B, f);
  if (Math.abs(f.kx) < 4) f.thrown = null;
  f.x = clamp(f.x, B.field.x0, B.field.x1);
  f.y = clamp(f.y, B.field.y0, B.field.y1);
}

function fighterAct(B, f, dt) {
  if (f.bleed > 0) {
    const d = f.bleed * dt;
    f.hp -= d; f.dmgTaken += d; f.bleedT -= dt; f.drip -= dt;
    if (f.bleedBy) f.bleedBy.dmgDealt += d;
    if (f.drip <= 0) { f.drip = 0.3; B.parts.push({ x: f.x + rand(-2, 2), y: f.y + rand(-1, 1), h: 9, vx: rand(-4, 4), vh: 0, col: '#b3261c', s: 2, drip: true }); }
    if (f.bleedT <= 0) f.bleed = 0;
    if (f.hp <= 0) { knockDown(B, f, f.bleedBy, $t('combat.fighterAct.name_collapses_from_loss_of', { name: f.g.name })); return; }
  }
  chargeUp(f, 3.2 * dt);                               // the charge builds by itself, slowly
  if (f.buff && (f.buff.t -= dt) <= 0) f.buff = null;
  f.weakT = Math.max(0, f.weakT - dt);
  if (f.snare > dt) f.snare -= dt; else if (f.snare > 0) netFree(B, f);
  f.reel = Math.max(0, f.reel - dt);
  f.cd -= dt; f.retarget -= dt;

  if (f === B.me) return handAct(B, f, dt);       // the player's own hands are on this one
  if (!f.target || out(f.target) || f.retarget <= 0) {
    // nearest first, but a man weighs more than distance: the one he hates, the one already hurt or
    // helpless, and above all the one who is cutting down a wounded friend
    let best = null, bd = 1e9, cover = null;
    for (const o of B.fighters) {
      if (o.team === f.team || out(o)) continue;
      let dd = Math.hypot(o.x - f.x, (o.y - f.y) * 1.3), c = null;
      if (!f.g.beast) {
        if (o === f.target) dd -= 6;
        if (o === f.hate) dd -= 30;
        if (o.hp < o.maxHp * 0.35) dd -= f.g.traits.includes('bloodthirsty') ? 22 : 9;
        if (o.snare > 0 || o.stun > 0.3) dd -= 8;
        const m = o.target;
        if (m && m !== f && m.team === f.team && !out(m) && m.hp < m.maxHp * 0.4) { dd -= 14; c = m; }
      }
      if (dd < bd) { bd = dd; best = o; cover = c; }
    }
    if (cover && best !== f.target && !f.coverSaid) { f.coverSaid = true; feed(B, $t('combat.fighterAct.name_steps_in_to_cover_name2', { name: f.g.name, name2: cover.g.name }), f.team); B.exc += 0.03; }
    if (best !== f.target && f.state === 'windup') { f.state = 'ready'; f.move = null; }
    f.target = best; f.retarget = 1.5;
  }
  const t = f.target;
  if (!t) return;
  const dx = t.x - f.x, dy = t.y - f.y, dist = Math.hypot(dx, dy) || 0.01;
  const ux = dx / dist, uy = dy / dist;
  f.facing = dx >= 0 ? 1 : -1;
  if (f.stun > 0) { f.stun -= dt; f.combo = null; gatherOn(f, dt); return; }      // (stunned, his arm waits; but what he was still gathering, he goes on gathering)
  if (f.combo) { comboStep(B, f, dt); return; }             // in the middle of an ability of several blows

  if (f.state === 'windup') {
    f.t -= dt;
    if (f.t <= 0 && !askMoment(B, f, t, dist)) performMove(B, f, t, dx, dy, dist);      // (made: and if it is at the player's man, held a moment for his answer)
    return;
  }

  // charged: he uses one of the abilities he carries, and chooses which for himself
  if (f.charge >= 100) { castAbility(B, f, f.abl.length > 1 ? aiPickAbility(B, f) : f.abl[0]); return; }
  if (dist > f.reach) {
    // when a friend already has him busy, come at his back instead of his shield
    if (!f.g.beast && t.target && t.target !== f && !out(t.target) && dist < 60 && f.flankT < 1.5) {
      const ex = t.x - t.facing * f.reach * 0.75 - f.x, ey = t.y - f.y, ed = Math.hypot(ex, ey);
      if (ed > 3) { f.flankT += dt; walkBy(f, ex / ed, ey / ed, 1, dt); return; }
    }
    walkBy(f, ux, uy, 1, dt);
  } else if (f.cd <= 0) {
    f.flankT = 0;
    startMove(f, 'strike', f.atkTime * WIND_UP, t === B.me ? 0 : gathered(f, dt));
    sendBlow(f, meansIt(f, t === B.me), t === B.me);      // (he has gathered for as long as he has stood ready: but the man the player fights as is given the whole of it to read)
  } else if (!f.g.beast && backToWall(B, f, t)) {
    // pinned: he works his way out along the wall, towards whichever end of it has more room, and off it as he goes
    const w = wallSide(B, f), dir = f.wallDir || (f.wallDir = f.y < (B.field.y0 + B.field.y1) / 2 ? 1 : -1);
    if ((dir > 0 && f.y > B.field.y1 - 3) || (dir < 0 && f.y < B.field.y0 + 3)) f.wallDir = -dir;
    walkBy(f, -w * 0.35, f.wallDir, WALL_OUT, dt);
  } else if (f.c.keep && dist < f.reach * f.c.keep && !(f.c.net && t.snare > 0)) walkBy(f, -ux, -uy, 0.45, dt);      // a long weapon keeps a man at the end of it (a net man lets him come once he is in it)
  else if (f.g.traits.includes('nervous') && f.hp < f.maxHp * 0.3 && !f.g.beast) { if (dist < f.reach * 0.95) walkBy(f, -ux, -uy, 0.4, dt); }      // he keeps out of it
  else walkBy(f, -uy * f.circle, ux * f.circle, 0.3, dt);
  if (f.wallDir && !wallSide(B, f)) f.wallDir = 0;
}

function stepFx(B, dt) {
  for (const p of B.parts) {
    if (B.fatal && p.drip) continue;      // a drip may start a random pool, so it waits with the fight
    p.x += p.vx * dt; p.h += p.vh * dt; p.vh -= 160 * dt;
    if (p.h <= 0) {
      p.dead = true;
      if (p.spray) {      // keep clear of the limit on ordinary stains, which decides whether a drip rolls a new pool
        if (!p.spark && B.spatter.length < 400) B.spatter.push({ x: p.x, y: p.y, w: p.s, t: B.clock, d: Math.sign(p.vx) });
      } else if (!p.spark) {                    // it lands: into a pool if one is there, which grows by it; or as a mark of its own
        const pool = p.drip && B.stains.find(q => q.pool && Math.abs(q.x - p.x) < 5 && Math.abs(q.y - p.y) < 2.5);
        if (pool) pool.pool = Math.min(5, pool.pool + 0.22);
        else if (p.drip && B.stains.length < 600) fxPool(B, p.x, p.y, 1.2);
        else if (B.stains.length < 600) B.stains.push({ x: p.x, y: p.y, w: p.s === 3 ? 2 : 1, tall: p.s === 3 ? 1 : 0, t: B.clock, d: p.vx > 7 ? 1 : p.vx < -7 ? -1 : 0 });      // (d: which way it was going, for the shape of the mark it leaves: show.js)
      }
    }
  }
  B.parts = B.parts.filter(p => !p.dead);
  for (const t of B.texts) {
    if (t.kind === 'fig' || t.kind === 'quiet') { t.x += t.vx * dt; t.y += t.vy * dt; t.vx *= Math.pow(0.08, dt); t.vy += (t.kind === 'fig' ? 46 : 8) * dt; if (t.kind === 'fig' && t.vy > 5) t.vy = 5; }      // thrown out, and settling
    else t.y -= (t.vy === undefined ? 7 : -t.vy) * dt;
    t.life -= dt;
  }
  B.texts = B.texts.filter(t => t.life > 0);
  for (const v of B.vfx) v.t += dt;
  B.vfx = B.vfx.filter(v => v.t < v.dur);
  for (const l of B.feed) l.life -= dt;
  B.shake = Math.max(0, B.shake - dt * 12);
  B.flashT = Math.max(0, B.flashT - dt);
  B.clock += dt;
  for (const f of B.fighters) f.fallT = Math.max(0, f.fallT - dt);
}

function decideVerdicts(B) {
  let i = 0;
  for (const f of B.fighters) {
    if (!out(f) || f.fate) continue;             // whoever fell while it was still being fought has had his answer
    if (f.g.beast || (f.down && B.death)) { f.fate = 'dead'; continue; }
    f.fate = fateOf(B, f);
    f.revealAt = 1.2 + i * 0.9; i++;
  }
  B.outroEnd = 1.8 + i * 0.9 + (i ? 0.9 : 0);
  B.cardAt = B.outroEnd - 0.3; B.outroEnd += 3.2;                // and then the reckoning of it is shown, before the sand is left
}

function stepOutro(B, dt) {
  const was = B.outro;
  B.outro += dt;
  if (was < 0.55 && B.outro >= 0.55) { B.shake = 2.5; B.flashT = B.winner === 0 ? 0.12 : 0; snd(B, 'verdict', 1, null, B.winner === 0 ? 'won' : 'lost'); }      // the word of it lands
  for (const f of B.fighters) {
    f.flash = Math.max(0, f.flash - dt);
    if (!f.revealAt || f.revealed || f.killing || B.outro < f.revealAt) continue;
    if (f.fate === 'spared') spare(B, f); else { kill(B, f); if (B.kill) return; }
  }
}

function stepIntro(B, dt) {
  const was = B.introDur - B.intro;
  B.intro -= dt;
  const ti = B.introDur - B.intro, at = v => was < v && ti >= v;
  for (const f of B.fighters) {
    const dx = f.markX - f.x, moved = f.moving;
    f.moving = Math.abs(dx) > 0.5;
    if (f.moving) {
      f.x += Math.sign(dx) * Math.min(Math.abs(dx), 30 * dt); f.walk += dt * 8; if (Math.random() < dt * 5) fxDust(B, f.x, f.y, 1);
      f.stepT = (f.stepT || 0) + dt; if (f.stepT > 0.3 && B.fighters.length <= 6) { f.stepT = 0; snd(B, 'walk', f.g.beast ? 0.6 : 1, f); }
    }
    else if (moved && !f.g.beast) f.flourish = 1.1;                       // on his mark, he salutes the stands
    f.flourish = Math.max(0, f.flourish - dt);
  }
  if (at(0.55)) snd(B, 'clash');             // it is heard a little before it is seen, for the sound has its own wind-up
  if (at(0.75)) { B.shake = 2; B.flashT = 0.1; }    // the two halves of the card meet
  if (B.intro <= 0) {
    B.fighters.forEach(f => { f.x = f.markX; f.moving = false; f.flourish = 0; });
    B.texts.push({ x: 107, y: 64, str: B.wild ? $t('combat.stepIntro.str.at_them') : 'PUGNATE!', col: '#ffd24a', life: 1.3, life0: 1.3, kind: 'big' });
    B.shake = 2.5; B.flashT = 0.12;
    for (const f of B.fighters) vfx(B, { k: 'ring', under: true, x: f.x, y: f.y, r: 14, r0: 3, col: '#f2e2b8', dur: 0.4, a: 0.7 });
    snd(B, 'start');
  }
}

// How far apart two living bodies are kept (below, where they are kept from stacking). No reach may be shorter than
// this: whoever's is walks at his man and seldom gets a blow in, as the wolf did while its reach was 11. A boar's and a
// wolf's are exactly this, so widening it by one would silence both; tools/test.js holds every reach to it.
const BODY_GAP = 12;
function stepBattle(B, dt) {
  if ((B.kill || B.fatal) && stepFatal(B, dt)) return;
  if (B.momentWas && (B.momentWas.gone = (B.momentWas.gone || 0) + dt) >= MOMENT_FADE) B.momentWas = null;      // (the moment that is over is seen a little longer, and then is gone)
  const dt0 = dt;
  if (B.slowmo > 0) { B.slowmo -= dt; dt *= 0.25; }
  stepFx(B, B.moment ? dt * MOMENT_SLOW : dt);      // (while a blow or an ability is held for its answer, what is in the air all but stops)
  if (B.over) { stepOutro(B, dt); return; }
  if (B.intro > 0) { stepIntro(B, dt); return; }
  if (B.pick) { if (!B.hands || B.pick !== B.me || out(B.pick) || B.pick.charge < 100) B.pick = null; else return; }      // stopped: his man's charge is full, and he is choosing an ability
  // The player's own man. If he is out of it and others of his are still up, the hands go to the next: at once
  // where there is only one, and otherwise the fight waits to be told which (B.take: main.js asks, and calls fightAs).
  if (B.me && out(B.me) && !B.duo) { fightAs(B, null); B.fell = true; }
  if (B.hands && !B.me && !B.take && !B.duo) {
    const men = myMen(B);
    if (B.meWas && !out(B.meWas)) fightAs(B, B.meWas);      // (he took his hands out of it and has put them back: the same man, since there is no changing while he stands)
    else if (men.length === 1) { fightAs(B, men[0]); if (B.fell) { B.slowmo = 0.5; feed(B, $t('combat.stepBattle.you_fight_on_as_name', { name: men[0].g.name }), 0, 'note'); vfx(B, { k: 'ring', under: true, x: men[0].x, y: men[0].y, r: 15, col: '#ffd24a', dur: 0.5, fill: true }); } }
    else if (men.length > 1) B.take = { t: 0 };
  }
  if (B.take) { if (!B.hands || myMen(B).length < 1) B.take = null; else { B.take.t += dt0; return; } }
  if (B.moment && stepMoment(B, dt0)) return;      // a blow is held for its answer: nobody moves until it is given, or the time for it is gone
  if (B.cut) {                                // an ability is being announced: everything waits until the band has crossed
    B.cut.t += dt;
    if (!B.cut.struck && B.cut.t >= B.cut.ts && B.cutins) { B.cut.struck = true; snd(B, 'strike', 1, B.cut.f, B.cut.f.g.beast ? 'beast' : ''); }
    if (B.cut.t < B.cut.dur && B.cutins) return;
    const c = B.cut; B.cut = null;
    if (!out(c.f)) castNow(B, c.f, c.ab);
  }
  if (B.hitstop > 0) { B.hitstop -= dt; for (const f of B.fighters) f.flash = Math.max(0, f.flash - dt); return; }      // the fight holds, but the white of the blow does not: he is seen through the hold
  B.time += dt;
  B.heartT = (B.heartT || 0) + dt;
  if (B.heartT > 0.9 && B.fighters.some(f => f.team === 0 && !out(f) && !f.g.beast && f.hp < f.maxHp * 0.25)) { B.heartT = 0; snd(B, 'heart'); }
  B.exc = clamp(B.exc - 0.012 * dt, 0, 1);
  B.excSum += B.exc * dt;
  for (const f of B.fighters) { if (B.duo) duoAs(B, f.team); updateFighter(B, f, dt); if (B.moment) break; }      // the moment a blow or an ability is held for the answer of the player's man, nobody else moves
  if (B.duo) duoAs(B, B.duo.side);
  for (const p of B.projs) {
    p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    p.x = p.from.x + (p.to.x - p.from.x) * k; p.y = p.from.y + (p.to.y - p.from.y) * k; p.k = k;
    if (k >= 1) {
      p.dead = true;
      if (p.hit && !out(p.to)) {
        const was = foeStates(p.to);
        netCatch(B, p.to, p.from, p.snare || 3); fxText(B, p.to, 'netted', '#d8c79a'); B.exc += 0.05 * p.from.show;
        if (p.weak) { p.to.weakT = p.weak.t; p.to.weakAmt = p.weak.amt; vfx(B, { k: 'drip', f: p.to, col: '#c9b458', dur: 0.9 }); }
        vfx(B, { k: 'ring', under: true, x: p.to.x, y: p.to.y, r: 12, col: '#e8dcb4', dur: 0.35 });
        if (p.to.state === 'windup') { p.to.state = 'ready'; p.to.move = null; }
        feed(B, $t('combat.stepBattle.name_nets_name2', { name: p.from.g.name, name2: p.to.g.name }), p.from.team);
        if (p.ab) seesOpening(B, p.from, p.ab, p.to, was);
      } else {
        if (!out(p.to)) fxText(B, p.to, $t('combat.stepBattle.net_misses'), '#cfc6b4');
        vfx(B, { k: 'netdown', under: true, from: p.from, x: netBeyond(B, p), y: p.to.y + 1.5, dir: (p.cast || p.from).facing, dur: 1.9 });
      }
    }
  }
  B.projs = B.projs.filter(p => !p.dead);
  // keep bodies from stacking
  const F = B.fighters;
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const a = F[i], b = F[j];
    if (out(a) || out(b)) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
    if (d < BODY_GAP) { const push = (BODY_GAP - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push; }
  }
  const alive = [0, 0], frac = [0, 0];
  for (const f of F) { if (!out(f)) alive[f.team]++; frac[f.team] += f.hp / f.maxHp; }
  if (!alive[0] || !alive[1]) { B.over = true; B.winner = alive[0] ? 0 : 1; }
  else if (B.time > 150) { B.over = true; B.winner = frac[0] >= frac[1] ? 0 : 1; B.decision = true; }
  if (B.over) { decideVerdicts(B); if (!B.decision) B.slowmo = 0.8; if (!B.decision && B.lastDown) B.finish = { x: B.lastDown.x, y: B.lastDown.y }; }
}

// ---------- drawing ----------

// ---------- fighter sprites ----------
// Sprites are drawn on a grid twice as fine as the world (FINE px per sprite pixel),
// about 24 wide and 40 tall, with the origin at the feet. x runs toward the enemy, y up is negative.

// A man who has just been hit is white for an instant (while more than HIT_WHITE of his flash is left) and then flushed
// red, less and less, until it is spent: the blow is seen, and so is he.
const HIT_WHITE = 0.075, _flush = {};
function flush(hex, k) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length !== 7) return hex;
  const q = Math.ceil(clamp(k, 0, 1) * 5), key = hex + q;
  if (_flush[key]) return _flush[key];
  const m = q * 0.12, n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return _flush[key] = 'rgb(' + Math.round(r + (255 - r) * m) + ',' + Math.round(g + (70 - g) * m) + ',' + Math.round(b + (50 - b) * m) + ')';
}
// A colour made darker (f under 1) or paler (over 1). Every painter in the game asks this, hundreds of times a frame,
// and nearly always for something it has asked before: what was answered is kept, by the colour and then by how much,
// so that asking again builds nothing.
// What it gives is 'rgb(r,g,b)', and a colour so written is read as well as '#rrggbb', so that a colour once made
// darker can be made darker again (read as hex it was black); one that lets the ground through, 'rgba(r,g,b,a)',
// lets as much through afterwards. A colour written any other way is given back as it was.
const _shades = new Map();
function shade(hex, f) {
  let kept = _shades.get(hex); if (kept === undefined) _shades.set(hex, kept = new Map());
  let c = kept.get(f); if (c !== undefined) return c;
  const p = colourOf(hex); if (!p) { kept.set(f, hex); return hex; }
  let r = p[0], g = p[1], b = p[2];
  if (f <= 1) { r *= f; g *= f; b *= f; } else { const t = f - 1; r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t; }
  c = (p[3] < 1 ? 'rgba(' : 'rgb(') + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + (p[3] < 1 ? ',' + p[3] + ')' : ')'); kept.set(f, c); return c;
}
// What a colour is made of: red, green and blue (0 to 255) and how much of the ground it hides (0 to 1), read from
// '#rrggbb', '#rgb', 'rgb(r,g,b)' or 'rgba(r,g,b,a)'. Nothing for a colour written any other way (a name, a gradient).
function colourOf(c) {
  if (typeof c !== 'string') return null;
  if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return n !== n ? null : c.length === 7 ? [n >> 16, (n >> 8) & 255, n & 255, 1] : c.length === 4 ? [(n >> 8) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17, 1] : null; }
  const m = /^rgba?\(([^)]+)\)$/.exec(c), p = m ? m[1].split(',').map(Number) : [];
  return (p.length === 3 || p.length === 4) && p.every(v => v >= 0) ? [p[0], p[1], p[2], p.length === 4 ? p[3] : 1] : null;
}
// One colour gone a part of the way (t, 0 to 1) to another, as '#rrggbb'. Either may be one that shade has given.
// (a colour that cannot be read made a colour the canvas would not take, and the dot kept whatever was laid before
// it: now the nearer of the two is given back as it is)
function mixHex(a, b, t) {
  const x = colourOf(a), y = colourOf(b); if (!x || !y) return t < 0.5 ? a : b;
  return '#' + [0, 1, 2].map(i => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0')).join('');
}
// A colour made darker or paler as shade makes it, but written '#rrggbb': for the colours of a figure on the sand,
// which goes red when it is struck, and only a colour so written does (flush).
const _hexShades = new Map();
function hexShade(hex, f) {
  const key = hex + f; let c = _hexShades.get(key); if (c !== undefined) return c;
  const p = colourOf(hex);
  c = p ? '#' + [0, 1, 2].map(i => ((f <= 1 ? p[i] * f : p[i] + (255 - p[i]) * (f - 1)) | 0).toString(16).padStart(2, '0')).join('') : hex;
  _hexShades.set(key, c); return c;
}

// The bend in the path of a man turning the flank, for his figure and the trail under it.
function flankBow(far) { return clamp(far * 0.6, 6, 14); }

// Where the whole of a man goes when he uses an ability. castAbility (abilities.js) sets f.pose = { k, t, dur, fx, fy }:
// k is the kind of movement, t counts down from dur, and fx, fy are where he started from (the rules moved him at
// once: what is seen of the crossing is what he leaves behind him). Returns where to draw him, how far off the ground,
// which way round, and what trails. What his limbs do meanwhile is the pose of his body (sprPose): and so is a blow
// slipped, or a guard held up, which move nothing of him but his limbs.
function poseOf(f) {
  const p = f.pose;
  if (f.down || f.yielded || !p) return null;
  const u = clamp(1 - p.t / p.dur, 0, 1), d = f.facing, S = Math.sin, PI = Math.PI;
  const P = { ox: 0, oy: 0, flip: 1, lift: 0, ghosts: 0, gx: -d, gy: 0 };
  const far = Math.hypot(p.fx || 0, p.fy || 0);
  if (far > 1 && p.k === 'hop') {                  // a skip away from a man: seen crossing the sand, over most of the move
    const k = 1 - Math.min(1, u / 0.85), e = k * k;
    P.ox += p.fx * 2 * e; P.oy += p.fy * 2 * e;
    if (k > 0.05) { P.ghosts = 3; P.gx = p.fx / far; P.gy = p.fy / far; }
  } else if (far > 1) {
    // A rush at a man. The blow lands the moment he is there, and what a blow does is seen at once: so he is drawn
    // there, at the end of his run and not the beginning of it, with the places he came through going out behind
    // him, the furthest the faintest. (To draw him still crossing the sand had the other man struck from ten paces
    // off, and reeling before anyone had reached him.)
    const k = 1 - Math.min(1, u / 0.34);
    if (k > 0.04) { P.ghosts = far > 14 ? 5 : far > 6 ? 4 : 3; P.gx = p.fx / far; P.gy = p.fy / far; P.gs = clamp(far * 2 / (P.ghosts + 0.5), 5, 14); P.ga = Math.min(1, k * 1.5); if (p.k === 'flank') P.bow = flankBow(far); }      // (P.bow: he came round in a curve, up the sand from the way between them)
  }
  // All of these begin where the blow lands, since that is when they begin to be seen (the making ready was the band
  // across the picture, where there was one): what is left is the blow going through.
  if (p.k === 'leap') P.lift = Math.pow(Math.max(0, 1 - u / 0.2), 2) * (far > 1 ? 8 : 11);      // in the air over him as it lands
  else if (p.k === 'thrust' || p.k === 'flank' || p.k === 'low' || p.k === 'cross' || p.k === 'bash' || p.k === 'ram') { P.ox += d * (p.k === 'ram' ? 4 : p.k === 'bash' ? 3.5 : 2.5) * (u < 0.3 ? 1 : Math.pow(1 - (u - 0.3) / 0.7, 1.6)); if (u < 0.3) P.ghosts = Math.max(P.ghosts, 2); }      // driven forward as it lands and held there, then drawn back
  else if (p.k === 'spin') { if (u < 0.86) P.flip = Math.floor(u * 9) % 2 ? -1 : 1; P.lift = 2 * S(u * PI); }      // round on his heel, twice
  else if (p.k === 'flurry') {                     // in with every cut and out between them: forward as each one lands, a beat apart (comboStep, in abilities.js), and back to his place after the last
    const tt = u * p.dur, beat = 0.13, last = ((p.n || 2) - 0.5) * beat;
    P.ox += d * (1.5 + 2 * Math.cos(Math.min(tt, last) / beat * 2 * PI)) * (tt < last ? 1 : Math.max(0, 1 - (tt - last) / 0.1)); P.ghosts = Math.max(P.ghosts, 2);
  } else if (p.k === 'bashthrust') P.ox += d * (u < 0.3 ? 3.5 : u < 0.45 ? 3.5 - (u - 0.3) / 0.15 * 1.5 : u < 0.6 ? 2 + (u - 0.45) / 0.15 : 3 * Math.pow(1 - (u - 0.6) / 0.4, 1.6));      // in behind the shield, and in again behind the spear
  else if (p.k === 'hook') P.ox += d * (u < 0.25 ? 2.5 : u < 0.55 ? 2.5 - 4 * poseEase((u - 0.25) / 0.3) : -1.5 * (1 - poseEase((u - 0.55) / 0.45)));      // in with the point, and back as he tears it free
  else if (p.k === 'haul' || p.k === 'haulDown') P.ox += d * (u < 0.25 ? 2 * (1 - u / 0.25) : u < 0.4 ? -2 * poseEase((u - 0.25) / 0.15) : u < 0.55 ? -2 + 5 * poseEase((u - 0.4) / 0.15) : 3 * Math.pow(1 - (u - 0.55) / 0.45, 1.6));      // his weight after the net, back as he jerks it, and in with the trident
  else if (p.k === 'netsweep') P.ox += d * 1.5 * S(Math.min(1, u / 0.7) * PI);      // a step into the sweep
  else if (p.k === 'surge') P.lift = 1.5 * S(u * PI);                     // up onto his toes
  else if (p.k === 'throw') P.ox += d * 2 * Math.pow(1 - u, 1.8);           // his weight after his arm
  else if (p.k === 'hop') P.lift = S(u * PI) * 9;                           // a skip out of reach
  return P;
}
// The wings of his shield open out behind him. Paint them in his own dots, before the man,
// so they turn with him and never lie across his face, his blade or the hand on the board.
function murmilloWake(ctx, ab, d) {
  const k = ab.cast.sign, u = ab.u;
  if (u >= 1) return;
  const alpha = ctx.globalAlpha, fade = 1 - poseEase((u - 0.45) / 0.55);
  const R = (x, y, w, h, c) => {
    ctx.fillStyle = c; ctx.fillRect(d > 0 ? x : 1 - x - w, y, w, h);
  };
  const light = '#fff8cd', gold = '#ffce56', bronze = '#ae501e', ice = '#dbfaff', blue = '#619ee1', steel = '#254c85';
  const spread = Math.round(8 * (1 - (1 - u) ** 3)), rise = Math.round(7 * Math.sin(Math.PI * u));
  ctx.globalAlpha = alpha * fade;
  if (k === 'wall' || k === 'iron' || k === 'counter') {
    // A rank of tall curved boards locks into place. On the counter a point comes past the rim.
    const set = Math.round(6 * (1 - poseEase(u * 3)));
    for (const side of [-1, 1]) {
      if (side === 1 && k === 'counter') continue;
      const x = side * (13 + set) - 3, y = (k === 'iron' ? -30 : -25) + set, h = k === 'iron' ? 24 : 19;
      R(x, y + 1, 8, h - 2, '#22498480'); R(x + 1, y, 6, h, '#528fe473');
      R(x, y + 1, 1, h - 2, steel); R(x + 7, y + 1, 1, h - 2, blue);
      R(x + 1, y, 6, 1, ice); R(x + 1, y + h - 1, 6, 1, steel);
      R(x + 1, y + 1, 1, h - 2, blue); R(x + 6, y + 1, 1, h - 2, ice);
      const mid = y + (h >> 1);
      for (const v of [-1, 1]) {
        R(x + 2, mid + 5 * v, 1, 1, light); R(x + 5, mid + 5 * v, 1, 1, light); R(x + 3, mid + 4 * v, 2, 1, gold);
      }
      R(x + 2, mid - 1, 4, 3, steel); R(x + 3, mid - 2, 2, 4, ice);
      R(x + 2, mid - 1, 3, 2, gold); R(x + 3, mid - 1, 1, 1, light);
      if (k === 'iron') for (const v of [y + 3, y + h - 5]) {
        R(x, v, 8, 2, steel); R(x + 1, v, 6, 1, ice); R(x + 3, v + 1, 2, 1, blue);
      }
    }
    if (k === 'counter') {
      const x = 12 + Math.round(9 * poseEase((u - 0.08) * 3));
      R(4, -15, x - 6, 3, steel); R(4, -15, x - 5, 1, ice); R(7, -14, x - 6, 1, gold);
      R(x - 3, -16, 3, 5, bronze); R(x - 2, -15, 4, 3, gold); R(x - 3, -15, 4, 1, light); R(x, -14, 4, 1, light);
    }
  } else if (k === 'second' || k === 'third') {
    // Laurel grows up from the sand. On the third wind both branches open and the tips turn gold.
    const n = 3 + Math.round(5 * poseEase(u * 2));
    for (const side of [-1, 1]) {
      if (side > 0 && k === 'second') continue;
      for (let i = 0; i < n; i++) {
        const x = side * (7 + Math.round(9 * Math.sin(i * 0.31)) + (rise >> 1)), y = -2 - 3 * i - (spread >> 1);
        const out = i & 1 ? side : -side, c = k === 'third' && i >= 5 ? gold : '#aee866';
        R(x, y - 2, 1, 4, '#36652d'); R(x - 1 + out, y - 2, 3, 2, '#417533');
        R(x - 1 + out * 2, y - 3, 3, 2, c); R(x + out * 3, y - 4, 1, 2, light);
        R(x, y - 1, 1, 1, light);
      }
    }
  } else if (k === 'chop' || k === 'flank') {
    // A high stroke through the air, or the low curve of a run round the guard.
    for (let i = 0; i < 15; i++) {
      const t = (i + spread) / 22, high = k === 'chop';
      const x = high ? -10 + Math.round(18 * t * t) : -27 + 2 * i + (spread >> 1);
      const y = high ? -16 - i - spread : -3 - Math.round(12 * Math.sin(Math.PI * t));
      R(x, y, 3, 1, bronze); R(x + 1, y - (high ? 0 : 1), 2, 1, i < 5 ? gold : light);
      if (i > 4 && !(i & 1)) R(x - (high ? 3 : 0), y - (high ? 0 : 4), 2, 1, gold);
    }
  } else if (k === 'gap' || k === 'rim') {
    // Two edges of blue light taper to the height of the point.
    for (let i = 0; i < 8; i++) {
      const y = k === 'rim' ? -6 - i : -23;
      const x = -25 + spread + 3 * i;
      R(x, y + 1, 3, 1, steel); R(x, y, 3, 1, i < 2 ? blue : ice);
      if (i > 1 && i < 6) R(x, y - 1, 4, 1, blue);
      if (i < 4) for (const side of [-1, 1]) R(x + 1, y + side * (5 - i), 2, 1, ice);
    }
  } else if (k === 'break' || k === 'wreck') {
    // The sand kicks up in ridges, two more breaking behind the first when he wrecks the line.
    for (let j = 0; j < (k === 'wreck' ? 5 : 3); j++) {
      const x = -5 - 4 * j - spread, h = 3 + (j % 2 ? 1 : 4) + rise - j;
      for (let i = 0; i < h; i++) {
        const a = x - Math.round(i * i * 0.045);
        R(a, -i - 1, 3, 1, bronze); R(a + 1, -i - 1, 2, 1, i < h - 3 ? gold : light);
      }
      R(x - Math.round(h * h * 0.05) - 2, -h - 3, 2, 1, light);
    }
  } else {
    // The wings stream from the heel, the shoulder or the boss. Two horns turn up under the heavy blow.
    const low = k === 'feet', bull = k === 'bull', rush = k === 'rush';
    const y = low ? -10 - (rise >> 1) : bull ? -15 : rush ? -25 : -21;
    for (let i = 0; i < (rush ? 4 : 3); i++) {
      const w = (rush ? 28 : low ? 14 : 20) - i * 3, v = y + 3 * i;
      const x = (low ? -2 : 3) - (spread >> 1) - w - (bull ? 5 * i : 0);
      R(x + 3, v, w - 3, 2, low ? steel : bronze); R(x + 1, v - 1, w - 4, 2, low ? blue : gold);
      R(x - 1, v - 2, 4, 1, light); R(x + 3, v - 1, w - 6, 1, light);
      R(x - 4, v - 2 - i, 2, 1, low ? ice : gold);
      if (bull && i !== 1) for (let j = 0; j < 7; j++) {
        const a = x - 2 - Math.round(j * (10 - j) / 5);
        R(a, v - 2 - j, 3, 1, bronze); R(a + 1, v - 2 - j, 2, 1, light);
      }
    }
  }
  ctx.globalAlpha = alpha;
}

// What the hooked blade leaves behind the Thraex. A cut comes to a point at either end.
// A sweep goes round the man even as he turns, and a second cut waits for the second beat.
function thraexWake(ctx, ab, d) {
  const k = ab.cast.sign, u = ab.u;
  if (u >= 1) return;
  const alpha = ctx.globalAlpha, gold = '#f6ae43', copper = '#a14321', white = '#fff5cd';
  const steel = '#37658d', sky = '#99e6ee', red = '#9c2330', rose = '#ff8063';
  const S = Math.sin, PI = Math.PI, round = Math.round, open = poseEase(u * 2.5);
  const lift = round(5 * S(u * PI)), back = round(6 * open), second = ab.n > 1 && !ab.more && u * ab.dur >= 0.13;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(d > 0 ? x : 1 - x - w, y, w, h); };
  const glint = (x, y, c) => {
    R(x - 1, y, 3, 1, c); R(x, y - 2, 1, 5, c); R(x, y - 1, 1, 2, white);
  };
  // Down the outside of the curve, one row at a time. The hook turns in more sharply at the tip.
  const hook = (x, y, h, bow, tilt, dark, lit) => {
    let last = x;
    for (let i = 0; i <= h; i++) {
      const t = i / h, bend = 4 * t * (1 - t), a = x + round(tilt * t - bow * bend);
      const left = Math.min(last, a), w = 1 + Math.abs(last - a) + round(2 * bend);
      R(left, y + i, w, 1, dark);
      if (w > 1) R(left + 1, y + i, w - 1, 1, lit);
      if (bend > 0.6) R(left + 1, y + i, 1, 1, white);
      last = a;
    }
  };
  // A cut across the sand has the same edge, laid along the way the blade travels.
  const sweep = (x, y, w, rise, bow, dark, lit) => {
    for (let i = 0; i < w; i += 2) {
      const t = i / w, bend = 4 * t * (1 - t), v = y - round(rise * t + bow * bend);
      R(x + i, v, 2, 1, dark);
      if (bend > 0.2) R(x + i, v - 1, 2, 1, lit);
      if (bend > 0.7) R(x + i, v - 2, 2, 1, white);
    }
  };
  ctx.globalAlpha = alpha * (1 - poseEase((u - 0.46) / 0.54));
  if (k === 'whirl' || k === 'reap') {
    const low = k === 'reap', y = low ? -11 : -20, r = 20 + lift, angle = u * 4 * PI;
    // The point leads, with a thin thread of colour left at the tail of the turn.
    const orbit = (a, h, dark, lit) => {
      let x = round(r * Math.cos(a - PI * 1.45)), v;
      for (let i = 1; i <= 32; i++) {
        const b = a - PI * 1.45 * (1 - i / 32), m = round(r * Math.cos(b));
        const left = Math.min(x, m), w = 1 + Math.abs(x - m);
        v = h + round(5 * S(b));
        R(left, v, w, 1, dark);
        if (i > 5) R(left, v - 1, w, 1, lit);
        if (i > 18) R(left, v - 2, w, 1, white);
        x = m;
      }
      glint(x, v, lit);
    };
    orbit(angle, y, low ? red : steel, low ? rose : sky);
    if (second) orbit(angle + PI, y - 8, copper, gold);
  } else if (k === 'dance' || k === 'dancer') {
    // The tips of his griffin's plumes curl up as he rises onto one foot.
    for (let i = 0; i < (k === 'dance' ? 2 : 3); i++) {
      const x = -9 - 5 * i, y = -10 - 4 * i - lift, hot = k === 'dancer' && i !== 1;
      hook(x, y, 9 + i * 2, 4, 6, hot ? copper : steel, hot ? gold : sky);
      R(x + 1, y - 2, 2, 1, hot ? gold : sky);
    }
    glint(-13 - back, -20 - lift, white);
  } else if (k === 'ham' || k === 'cripple') {
    const low = k === 'cripple';
    sweep(-21 - back, -5, 26, low ? 6 : 1, low ? 0 : 3, low ? red : copper, low ? rose : gold);
    if (low) sweep(-18 - back, -10, 20, -6, 1, red, rose);
    for (let i = 0; i < 4; i++) R(-8 - i * 4 - back, -2 - (i % 2 ? lift : 0), 2, 1, i & 1 ? gold : white);
  } else if (k === 'quick' || k === 'bleed' || k === 'vein') {
    const fast = k === 'quick', y = k === 'vein' ? -10 : -24;
    sweep(-20 - back, y, 26, k === 'vein' ? 13 : -9, 2, fast ? steel : red, fast ? sky : rose);
    if (second) sweep(-23 - back, -11, 26, 14, -2, fast ? copper : red, fast ? gold : rose);
    if (!fast) for (let i = 0; i < 3; i++) R(-11 - i * 4 - back, -10 + round(u * 6) - i * 2, 1, 2, red);
  } else if (k === 'hook') {
    hook(3 - back, -32 + lift, 18, 11, -2, red, gold);
    sweep(-4 - back, -14 + lift, 10, 4, -1, red, rose);
  } else {
    // Bronze for the weight of a blow, blue chips when it cuts through armour.
    const split = k === 'sunder' || k === 'cleave', high = k === 'headsman', heavy = k === 'end' || high;
    const y = (high ? -31 : -29) - lift, x = 2 - back;
    hook(x, y, high ? 17 : 22, heavy ? 10 : 7, k === 'hack' ? -6 : 3, split ? steel : copper, split ? sky : gold);
    if (heavy) hook(x - 6, y + 3, 14, 7, high ? 8 : 0, red, rose);
    if (high) sweep(-23 - back, -21, 30, 1, 1, copper, gold);
    if (split) for (let i = 0; i < (k === 'cleave' ? 5 : 3); i++) {
      const a = x - 12 - (i % 2 ? back : 0), v = y + 4 + 4 * i;
      R(a, v, 2, 2, steel); R(a + 1, v - 1, 2, 2, sky); R(a + 2, v - 1, 1, 1, white);
    }
    if (k === 'cleave') sweep(-23 - back, -8, 22, 14, 1, steel, sky);
    if (heavy) glint(x - 11, y + 13, gold);
  }
  ctx.globalAlpha = alpha;
}

// Three points through the air, the curl of a wave or the line running out after the net.
// These are laid behind the Retiarius. The net itself goes on its own way, hit or miss.
function retiariusWake(ctx, ab, d) {
  const k = ab.cast.sign, u = ab.u;
  if (u >= 1) return;
  const alpha = ctx.globalAlpha, round = Math.round, S = Math.sin, PI = Math.PI;
  const sea = '#22547a', surf = '#42c7ce', white = '#efffee', brass = '#b96922', sun = '#ffcf60', red = '#bd3c33';
  const rise = round(5 * S(PI * u)), travel = round(9 * poseEase(u / 0.7));
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(d > 0 ? x : 1 - x - w, y, w, h); };
  // Follow a curve from left to right. A level stretch of cord takes one stroke.
  const strand = (x, w, at, edge, light) => {
    let a = 0, y = round(at(0));
    for (let i = 1; i <= w; i++) {
      const b = round(at(i / w));
      if (b === y && i < w) continue;
      R(x + a, y + 1, i - a, 1, edge); R(x + a, y, i - a, 1, light);
      a = i; y = b;
    }
  };
  const knot = (x, y, c) => {
    R(x - 1, y - 1, 3, 3, NET_LEAD); R(x - 1, y - 1, 2, 2, c); R(x, y - 1, 1, 1, white);
  };
  const foam = (x, y, h) => {
    // A breaking wave. The lip rolls over and the spray hangs above it.
    for (let i = 0; i < h; i++) {
      const t = i / h, a = x - round(6 + 7 * (1 - t) - 5 * t ** 4);
      const w = 5 + round(7 * (1 - t) ** 3 + 3 * t ** 6);
      R(a, y - i, w, 1, sea); R(a + 1, y - i, w - 2, 1, surf);
      if (i % 4 === 1) R(a + 2, y - i, 2, 1, sea);
      if (t > 0.6) R(a, y - i, 2, 1, white);
    }
    R(x - 3, y - h, 7, 2, surf); R(x - 2, y - h, 6, 1, white); R(x + 3, y - h + 1, 2, 3, white);
    R(x + 1, y - h + 3, 2, 1, surf);
    R(x - 5, y - h - rise, 2, 2, white); R(x + 3, y - h - 2, 1, 1, surf);
  };
  ctx.globalAlpha = alpha * (1 - poseEase((u - 0.48) / 0.52));
  if (k === 'prongs' || k === 'pin' || k === 'spit') {
    const pin = k === 'pin', spit = k === 'spit', tilt = pin ? 7 : spit ? -7 : -1;
    for (let i = -1; i <= 1; i++) {
      const x = -21 - travel + Math.abs(i) * 5, y = (pin ? -26 : spit ? -13 : -21) + i * 4;
      strand(x, 7 - x, t => y + t * tilt, spit ? red : pin ? brass : sea, i ? pin ? sun : surf : white);
      if (pin) R(x, y - 1, 2, 4, sun);
      else R(x - 3, y + 1, 3, 1, spit ? red : sea);
      if (spit) R(x + 4, y + 2 + rise, 1, 2, red);
    }
  } else if (k === 'gaff' || k === 'haul') {
    // The barb comes back with the jerk of his arm.
    const heavy = k === 'haul', pull = round(12 * poseEase((u - 0.25) / 0.3));
    const x = -15 - pull, y = (heavy ? -24 : -14) - rise;
    strand(x, 25, t => y + (heavy ? 9 : -6) * t, heavy ? red : sea, heavy ? sun : white);
    for (let j = 0; j < (heavy ? 2 : 1); j++) {
      const a = x + j * 7, b = y + j * 3;
      strand(a, 12, t => b + (heavy ? 1 : -1) * (5 * t + 5 * S(PI * t)), heavy ? red : sea, sun);
      R(a, b - 1, 3, 3, white); R(a + 4, b + 4 + rise, 1, 2, red);
    }
  } else if (k === 'slip' || k === 'rip' || k === 'dance') {
    const dance = k === 'dance', x = dance ? -14 : 13 + travel;
    foam(x, -3, (dance ? 16 : 8) + rise);
    if (k === 'rip') foam(x + 9, -6, 12 + rise);
    if (dance) foam(15, -2, 7 + rise);
    strand(x - 12, 22, t => -4 - 2 * S(PI * 2 * t + u * 5), sea, white);
  } else if (k === 'sweep' || k === 'drown') {
    const deep = k === 'drown', x = -26 + travel, width = 42, dip = deep ? 9 : 5;
    const arc = t => -4 - dip * (2 * t - 1) ** 2 - rise * (1 - t);
    strand(x, width, arc, sea, deep ? surf : NET_KNOT);
    if (deep) strand(x, width, t => arc(t) - 3, sea, white);
    for (let i = 0; i <= 6; i++) knot(x + 7 * i, round(arc(i / 6)), deep ? sun : NET_RIM);
  } else if (k === 'drag' || k === 'land') {
    // He takes up the slack, then goes in with the point from below or above.
    const down = k === 'land', pull = poseEase((u - 0.25) / 0.15), x = -15 - round(10 * pull);
    const line = t => -19 + 4 * t + (1 - pull) * 9 * S(PI * t);
    strand(x, 30, line, NET_EDGE, NET_KNOT);
    if (down) strand(x, 30, t => line(t) - 5, brass, sun);
    knot(x, -19, sun);
    if (u > 0.4) {
      const w = 1 + round(26 * poseEase((u - 0.4) / 0.15));
      strand(8 - w, w, t => -17 + (down ? 1 : -1) * (14 - (1 - t) * w) * 0.6, sea, white);
    }
  } else {
    // A single turn of the line, two crossing turns, or a heavy loop with its leads.
    const heavy = k === 'weight', twist = k === 'tangle', x = -18 - travel, h = (heavy ? 5 : 3) + rise;
    for (const side of [-1, 1]) {
      const loop = t => -21 + side * h * S(PI * t * (twist ? 2 : 1));
      strand(x, 28, loop, heavy ? brass : sea, heavy ? sun : side > 0 ? surf : NET_KNOT);
      if (heavy) for (const i of [7, 14, 21]) knot(x + i, round(loop(i / 28)), NET_RIM);
    }
  }
  ctx.globalAlpha = alpha;
}
// The leaf of the spear and the rings of the round shield, in the dots of the man.
// In the phalanx other points come up in rank behind his own.
function hoplomachusWake(ctx, ab, d) {
  const k = ab.cast.sign, u = ab.u;
  if (u >= 1) return;
  const alpha = ctx.globalAlpha, round = Math.round, S = Math.sin, PI = Math.PI;
  const bronze = '#a65424', gold = '#ffc54a', white = '#fff6c9', red = '#b62933', fire = '#ff8150', iron = '#3b6090', ice = '#9ee9ff';
  const back = round(9 * poseEase(u / 0.65)), rise = round(5 * S(PI * u));
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(d > 0 ? x : 1 - x - w, y, w, h); };
  const gleam = (x, y, c) => {
    R(x - 2, y, 5, 1, c); R(x, y - 3, 1, 7, c); R(x, y - 1, 1, 3, white);
  };
  // A fine shaft with its lower edge in shade. Leave a bright rib down the leaf.
  const point = (x, y, w, slope, edge, lit) => {
    let a = 0, v = y;
    for (let i = 1; i <= w; i++) {
      const b = y + round(slope * i / w);
      if (v === b && i < w) continue;
      R(x + a, v + 1, i - a, 1, edge); R(x + a, v, i - a, 1, lit);
      a = i; v = b;
    }
    const m = x + w;
    R(m - 6, v - 1, 5, 4, edge); R(m - 5, v - 2, 3, 5, lit);
    R(m - 7, v, 8, 1, white); R(m - 2, v - 1, 2, 1, lit);
  };
  ctx.globalAlpha = alpha * (1 - poseEase((u - 0.47) / 0.53));
  if (k === 'slam' || k === 'follow') {
    // The rim rings out first. Only when the shield comes back does the spear go through.
    const both = k === 'follow', r = 6 + round((both ? 6 : 10) * poseEase(u / 0.58)), x = 1 - back;
    for (let i = -r; i <= r; i++) {
      const h = round(Math.sqrt(r * r - i * i)), y = -21 + i;
      const j = Math.min(r, Math.abs(i) + 1), w = Math.max(3, h - round(Math.sqrt(r * r - j * j)) + 1);
      R(x - h, y, w, 1, bronze); R(x - h + 1, y, w - 1, 1, gold);
      if (Math.abs(i) < r * 0.7) R(x - h + 1, y, 1, 1, white);
      if (!both && h > 6) R(x - h + 5, y, 1, 1, gold);
    }
    gleam(x - r, -21, gold);
    if (both && u > 0.3) point(-27, -17, 9 + round(23 * poseEase((u - 0.3) / 0.15)), -5, iron, ice);
  } else if (k === 'keep' || k === 'clear') {
    // The bright edge circles at shoulder height or passes low enough to lift sand.
    const low = k === 'clear', y = low ? -10 : -24, a = (u * 9 - 0.5) * PI;
    let x = 0, v = 0;
    for (let i = 0; i <= 34; i++) {
      const b = a - (34 - i) * 0.13, m = round(27 * Math.cos(b)), n = y + round(5 * S(b));
      if (i) {
        const l = Math.min(x, m), w = 1 + Math.abs(m - x);
        R(l, n, w, 1, low ? bronze : iron);
        if (i > 6) R(l, n - 1, w, 1, low ? gold : ice);
        if (i > 22) R(l, n - 2, w, 1, white);
      }
      x = m; v = n;
    }
    gleam(x, v, low ? gold : ice);
    if (low) for (let i = 0; i < 8; i++) R(i * 7 - 25, -2 - round(rise * Math.abs(S(i + a))), 2, 1, i % 2 ? white : bronze);
  } else if (k === 'set' || k === 'brace') {
    // The bronze shoes bite into the sand and the points rise behind the round shield.
    for (let i = 0; i < (k === 'brace' ? 2 : 1); i++) {
      const x = -20 - 8 * i, h = 15 + 2 * rise + 5 * i;
      for (let j = 0; j < h; j++) {
        const a = x + round(j * (i ? 0.22 : 0.4));
        R(a, -3 - j, 2, 1, iron); R(a, -3 - j, 1, 1, ice);
      }
      const m = x + round(h * (i ? 0.22 : 0.4)), v = -3 - h;
      R(m - 1, v - 2, 4, 4, bronze); R(m, v - 4, 3, 5, gold);
      R(m + 1, v - 6, 1, 6, white); R(x - 2, -3, 5, 2, bronze); R(x - 1, -3, 3, 1, gold);
    }
  } else if (k === 'step' || k === 'charge' || k === 'lunge') {
    const n = k === 'charge' ? 3 : k === 'step' ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x = -28 - back + i * 3, y = -13 - i * 6 - rise;
      point(x, y, 18 + round(3 * S(PI * u - i)), n === 1 ? -5 : -2, i ? bronze : iron, i ? gold : ice);
    }
  } else if (k === 'impale' || k === 'skewer' || k === 'drive') {
    const flat = k === 'drive', deep = k === 'skewer', x = -20 - back, y = flat ? -21 : deep ? -25 : -32;
    point(x, y, 17, flat ? 0 : deep ? 2 : 8, flat ? bronze : red, flat ? gold : fire);
    if (flat) R(x - 4, y + 3, 17, 1, gold);
    else for (let i = 0; i < (deep ? 5 : 3); i++) R(x + 4 * i, y + 4 + round(u * (8 + i)) + (deep ? i % 2 : i * 2), 1, 2, red);
  } else {
    // A measured shaft, a pulse of red or an eye closing about a single point.
    const x = -19 - back, heart = k === 'heart', y = heart ? -16 : k === 'eye' ? -27 : -22;
    R(x - 5, y, 33, 1, heart ? red : iron); R(x - 1, y - 1, 29, 1, white);
    if (k === 'measure') {
      for (let i = 0; i < 5; i++) R(x + 4 * i, y - (i % 2 ? 2 : 4), 1, i % 2 ? 4 : 7, i % 2 ? ice : gold);
    } else {
      const h = heart ? rise + 2 : 8 - rise;
      for (let i = -8; i <= 8; i++) {
        const v = round(h * (1 - Math.abs(i) / 8));
        R(x + 6 + i, y - v, 1, 2, heart ? fire : ice); R(x + 6 + i, y + v, 1, 2, heart ? red : iron);
      }
      gleam(x + 6, y, heart ? gold : white);
    }
  }
  ctx.globalAlpha = alpha;
}

// Two short blades. The second edge waits for the hand that strikes with it.
// A long run of cuts leaves a little of each behind the one just landed.
function dimachaerusWake(ctx, ab, d) {
  const k = ab.cast.sign, u = ab.u;
  if (u >= 1) return;
  const alpha = ctx.globalAlpha, round = Math.round, S = Math.sin, PI = Math.PI;
  const brass = '#a25121', gold = '#ffc34e', iron = '#365887', ice = '#96eaff', white = '#fff6cd', red = '#9d2036', flame = '#ff7050';
  const n = ab.n || 1, hits = Math.min(n - (ab.more ? ab.left : 0), 1 + Math.floor(u * ab.dur / 0.13));
  const lift = round(5 * S(u * PI)), x = -14 - round(8 * poseEase(u / 0.62));
  const R = (a, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(d > 0 ? a : 1 - a - w, y, w, h); };
  const star = (a, y, c) => {
    R(a - 2, y, 5, 1, c); R(a, y - 3, 1, 7, c); R(a, y - 1, 1, 3, white);
  };
  // From one tip to the other, a sliver of light with a dark edge. Turn the brush
  // on its side for a cut that runs across the picture.
  const cut = (a, y, r, tilt, bow, dark, lit, across) => {
    let last = -tilt;
    for (let i = -r; i <= r; i++) {
      const t = i / r, b = 1 - t * t, v = round(tilt * t + bow * b);
      const l = Math.min(v, last), w = 1 + Math.abs(v - last) + round(2 * b);
      if (across) {
        R(a + i, y + l, 1, w, dark);
        if (w > 1) R(a + i, y + l, 1, w - 1, b > 0.8 ? white : lit);
      } else {
        R(a + l, y + i, w, 1, dark);
        if (w > 1) R(a + l + 1, y + i, w - 1, 1, b > 0.8 ? white : lit);
      }
      last = v;
    }
  };
  const fade = alpha * (1 - poseEase((u - 0.63) / 0.37));
  ctx.globalAlpha = fade;
  if (k === 'whirl' || k === 'cyclone') {
    // Whirlwind skims the ground. Cyclone climbs in three turns.
    const high = k === 'cyclone';
    for (let i = 0; i < hits; i++) {
      const a = u * PI * 9 + i * PI, r = 25 + lift - 2 * i, h = high ? -13 - i * 7 : -13 - i * 3;
      let last = round(r * Math.cos(a - PI));
      for (let j = 1; j <= 24; j++) {
        const angle = a - PI + j * PI / 24, v = round(r * Math.cos(angle)), y = h + round(5 * S(angle));
        const l = Math.min(last, v), w = 1 + Math.abs(last - v);
        R(l, y, w, 1, high ? iron : brass);
        if (j > 4) R(l, y - 1, w, 1, j > 19 ? white : high ? ice : gold);
        last = v;
      }
      star(last, h + round(5 * S(a)), high ? ice : gold);
    }
  } else if (k === 'frenzy' || k === 'rage') {
    const hot = k === 'rage';
    // At his back the fire splits like the two blades, fanning out as he rises.
    for (let i = 0; i < (hot ? 3 : 2); i++) {
      const a = -12 - lift - 5 * i, y = -18 - lift + i * 2;
      cut(a, y, 10 + lift - i * 2, hot ? 7 : -5, -3, hot ? red : brass, hot ? flame : gold);
      const h = (i * 11 + round(u * 31)) % 25;
      R(a - 4, -9 - h, 1, hot ? 3 : 2, hot ? gold : flame);
    }
  } else if (k === 'guard' || k === 'butcher') {
    const guard = k === 'guard', y = guard ? -19 - lift : -23;
    const r = guard ? 6 + lift : 11, b = guard ? 0 : -3;
    cut(x, y, r, -r + 2, b, guard ? iron : red, guard ? ice : flame);
    cut(x, y, r, r - 2, b, guard ? iron : brass, guard ? ice : gold);
    star(x + b + 1, y, guard ? ice : gold);
    if (guard) R(x - 4, y + r + 2, 9, 1, gold);
    else for (let i = 0; i < 3; i++) R(x + i * 4 - 4, y + 7 + round(u * (10 + i)), 1, 2, red);
  } else for (let i = 0; i < hits; i++) {
    const hand = i % 2 ? -1 : 1, a = x - 3 * (hits - 1 - i);
    ctx.globalAlpha = fade * Math.max(0.35, 1 - (hits - 1 - i) * 0.2);
    if (k === 'cleave') cut(x - i * 4, -22, 11, 7, -4, i ? iron : brass, i ? ice : gold);
    else if (k === 'shear') cut(x - 1, -21, 12, hand * 9, -1, i ? red : iron, i ? flame : ice);
    else if (k === 'feint' || k === 'double') {
      const y = -21 + hand * (k === 'double' ? 5 : 3);
      cut(x - 4, y - hand * 5, 6, -hand * 3, 0, iron, ice, true);
      cut(x, y, 11, hand * 4, 0, brass, gold, true);
    } else if (k === 'rain') cut(a, -29 + round(12 * u) - i % 2 * 4, 7, -2, 0, iron, ice);
    else if (k === 'flay') cut(a, -21 + hand * 3, 7, -5, -2, red, flame);
    else if (k === 'thousand') cut(x - 2, -30 + i * 5 + lift, 8, hand * 4, 0, i % 2 ? red : iron, i % 2 ? flame : ice, true);
    else if (k === 'storm') cut(x, -31 + i * 5 + lift, 10, -3, -2, iron, ice, true);
    else cut(x + (i % 2) * 3, -27 + i * 7, 9, hand * 2, -round(lift / 2), brass, gold, true);
  }
  ctx.globalAlpha = alpha;
}

function drawFighter(ctx, f, o) {
  const P = poseOf(f);
  if (!P) return drawSprite(ctx, o);
  const x = o.x + P.ox, y = o.y + P.oy, none = { len: 0, a: 0 }, air = P.lift > 1;
  for (let i = P.ghosts, gs = P.gs || 7; i >= 1; i--) {            // where he was a moment ago (P.gs: how far apart those places are; P.ga: how much of them is left)
    ctx.globalAlpha = clamp(0.27 * (1 - (i - 1) / (P.ghosts + 0.6)) * (P.ga === undefined ? 1 : P.ga), 0, 1);
    const bow = P.bow ? P.bow * Math.sin(Math.PI * i / (P.ghosts + 1)) : 0;
    drawSprite(ctx, Object.assign({}, o, { x: x + P.gx * i * gs, y: y + P.gy * i * gs - bow - P.lift * Math.max(0, 1 - i * 0.3), shadow: none, flash: 0, light: null, plain: true }));      // (plain: himself and no dark line, which laid one over another went to a smudge)
  }
  ctx.globalAlpha = 1;
  // Off the ground, what is dark under his feet stays on the sand, and shrinks as he rises; and where he throws a
  // shadow of his own shape that stays down too, and comes away from his feet (sh.air: how far he is above the sand).
  const sil = air && o.shadow && o.shadow.sil && o.shadow.a > 0;
  if (air) {
    const w = Math.round(9 - P.lift * 0.25);
    ctx.fillStyle = sil ? `rgba(0,0,0,${(o.shadow.a * 0.8).toFixed(3)})` : 'rgba(0,0,0,.22)'; ctx.fillRect(Math.round(x) - w, Math.round(y) - 1, w * 2, 2);
  }
  ctx.save();
  ctx.translate(Math.round(x * FINE) / FINE, Math.round((y - P.lift) * FINE) / FINE);
  if (o.abil && o.abil.cast) CAST_ART[o.g.cls].wake(ctx, o.abil, o.facing);
  drawSprite(ctx, Object.assign({}, o, { x: 0, y: 0, facing: o.facing * P.flip, shadow: !air ? o.shadow : sil ? Object.assign({}, o.shadow, { air: P.lift }) : none }));
  ctx.restore();
}

// A fighter, with a dark line round him so he stands clear of the sand and of the men beside him.
// The line is the figure itself in ink, drawn a pixel off in each direction, with the figure on top.
// The figure is worked out once, into a list of rectangles (spriteRects, beastRects), and the list is laid down in
// ink, a pixel off each way, and then once in its own colours. Working him out five times over was most of the cost
// of a frame of a fight. Every rectangle is still filled by itself, so where two overlap the ink lies as dark as it
// always did. (The ink is laid in two strokes to a rectangle, one a pixel wider either way and one a pixel taller:
// outside the figure that is the same line as four copies of it a pixel off, in half the strokes.) What is light and
// not body (his shadow, the sweep of a blow, a net over him, a beast's claws) has no line.
// o.solid draws the whole figure in that one colour, as a shadow of himself; a beast drawn so has no line round it.
const SPRITE_INK = 'rgba(30,18,9,.62)';
const _spr = { n: 0, x: [], y: [], w: [], h: [], c: [], ink: [] };
function sprPut(x, y, w, h, col, ink) { const S = _spr, i = S.n++; S.x[i] = x; S.y[i] = y; S.w[i] = w; S.h[i] = h; S.c[i] = col; S.ink[i] = ink; }
function drawSprite(ctx, o) {
  const S = _spr, beast = !!o.g.beast;
  S.n = 0;
  if (beast) beastRects(o); else spriteRects(o);
  const n = S.n, X = S.x, Y = S.y, W = S.w, H = S.h, C = S.c, I = S.ink;
  if (o.lightOnly) { if (o.light) sprLight(ctx, o.light); return; }      // (nothing of him but the light on him: for whoever lays it on after the dark has come down over the picture, as the yard does)
  // (thrown: he throws a shadow of his own shape, sprShadow; a man lying flat keeps the pool he lies in. M: where he
  // is, found once for the shadow and for the light on him.)
  const sh = o.shadow, thrown = !!sh && !!sh.sil && sh.a > 0 && !o.solid && !o.plain && !(o.down && !o.falling);
  const M = thrown || (o.light && !o.solid && !(o.flash > HIT_WHITE)) ? sprGrid() : null;
  if (thrown && M) sprShadow(ctx, sh, Math.round(o.y + (sh.air || 0)), M);      // (sh.air: he is off the ground by so much, and his shadow is not)
  if (!o.plain && !(beast && o.solid)) {
    ctx.fillStyle = SPRITE_INK;
    for (let i = 0; i < n; i++) if (I[i]) { ctx.fillRect(X[i] - 1, Y[i], W[i] + 2, H[i]); ctx.fillRect(X[i], Y[i] - 1, W[i], H[i] + 2); }
  }
  if (o.solid) { ctx.fillStyle = o.solid; for (let i = 0; i < n; i++) if (I[i]) ctx.fillRect(X[i], Y[i], W[i], H[i]); return; }
  let last = null;
  for (let i = 0; i < n; i++) { if (C[i] !== last) ctx.fillStyle = last = C[i]; ctx.fillRect(X[i], Y[i], W[i], H[i]); }
  if (o.light && !(o.flash > HIT_WHITE)) sprLight(ctx, o.light, M);
  if (o.snare > 0) sprNet(ctx, o, M || sprGrid());
}
// A cast starts at the thrower's hand and ends on the man he aimed at, or just beyond him.
// Remember whose net it is so there is none in his hand until this one is hauled back.
const netBeyond = (B, p) => clamp(p.to.x + (p.cast || p.from).facing * 7, B.field.x0, B.field.x1);
function netCatch(B, f, from, duration) {
  if (!f.snare) f.netAt = B.clock;
  f.netFrom = from;
  f.snare = Math.max(f.snare, netHold(f, duration));
}
function netFree(B, f) {
  if (f.snare > 0) vfx(B, { k: 'netdown', under: true, from: f.netFrom, x: f.x, y: f.y, dir: f.facing, shed: true, dur: 1.3 });
  f.snare = 0; f.netFrom = null;
}
function netAway(B, f) {
  return B.projs.some(p => p.from === f) || B.fighters.some(o => o.netFrom === f && o.snare > 0) || B.vfx.some(v => v.k === 'netdown' && v.from === f);
}
const NET_CORD = 'rgba(226,214,176,.8)', NET_RIM = '#d9cba2', NET_KNOT = '#f6eed6', NET_LEAD = '#5d5443';
// Each lead is tied through the rolled edge. The bright knot is on the cord, the dark lip below it.
const NET_EDGE = '#665442';
function netLead(ctx, x, y) {
  ctx.fillStyle = '#35291e'; ctx.fillRect(x - 1, y + 1, 3, 2);
  ctx.fillStyle = NET_LEAD; ctx.fillRect(x - 1, y, 3, 2);
  ctx.fillStyle = '#a79c85'; ctx.fillRect(x - 1, y, 2, 1);
  ctx.fillStyle = NET_KNOT; ctx.fillRect(x, y - 1, 1, 1);
}
// The same five leads carry the edge out in flight and hold it down where it fell.
// Tilt lifts the leading edge and bow lets the weighted sides hang below the middle.
function netWeb(ctx, cx, cy, rx, ry, tilt, bow, turn, fold) {
  // The mesh lies flatter on the sand and opens wider between the weights.
  const flat = !!fold || ry < 6, mesh = fold && ry >= 4 ? 10 : 6;
  const lift = fold || (x => Math.round((tilt + bow * x / rx) * x / rx));
  const deep = x => Math.abs(x) > rx ? -1 : Math.round(ry * Math.sqrt(1 - x * x / (rx * rx)));
  for (let x = -rx; x <= rx; x++) {
    const h = deep(x), next = deep(x + (x < 0 ? -1 : 1)), rim = Math.max(1, h - next), top = cy + lift(x);
    for (let y = -h; y <= h; y++) {
      const edge = Math.abs(y) > h - rim, v = flat ? y * 2 + (x & 1) : y;
      const s = (x + v) % mesh === 0, t = (x - v) % mesh === 0;
      if (!edge && !s && !t) continue;
      if (edge || s && t || fold) { ctx.fillStyle = NET_EDGE; ctx.fillRect(cx + x, top + y + 1, 1, 1); }
      ctx.fillStyle = edge ? NET_RIM : s && t ? NET_KNOT : fold ? s ? NET_RIM : '#c5ae80' : NET_CORD;
      ctx.fillRect(cx + x, top + y, 1, 1);
    }
  }
  for (let i = 0; i < 5; i++) {
    const angle = turn + i * Math.PI * 2 / 5, x = Math.round(rx * Math.cos(angle));
    netLead(ctx, cx + x, cy + lift(x) + Math.round(ry * Math.sin(angle)));
  }
}
// Follow the outline from the crown down. The skirt falls over the shoulders and widens at
// the feet. As he pulls free the top slides down and gathers at the ankles. A spear held out
// to one side cannot take the mesh with it.
function sprNet(ctx, o, M) {
  if (!M) return;
  const a = o.g.beast ? BEAST_ART[o.g.cls] : null, half = a ? (a.bw >> 1) + a.hw + 3 : 11;
  const mid = Math.round(o.x), gy = Math.round(o.y), tug = Math.sin((o.clock || 0) * 11);
  const caught = o.netAge == null ? 1 : poseEase(o.netAge / 0.22), loose = poseEase(1 - o.snare / 0.38);
  const crown = Math.max(M.y0, gy - (a ? a.lh + a.bh + 10 : 45));
  const top = Math.round(crown + (gy - crown - 5) * loose);
  const hem = Math.max(top + 4, Math.round(gy - (gy - crown - 11) * (1 - caught)));
  let l = mid - 2, r = mid + 2;
  for (let y = 0; y < M.h; y++) {
    const py = M.y0 + y;
    if (py < crown) continue;
    if (py > hem) break;
    const row = y * M.w;
    let left = -1, right;
    for (let x = 0; x < M.w; x++) if (_lg[row + x]) { if (left < 0) left = x; right = x; }
    // The cords draw in below a crest or a shield. At the bottom the weights spread them out again.
    if (left >= 0) {
      const give = y % 3 === 0 ? 1 : 0;
      l = Math.max(mid - half, Math.min(l + give, M.x0 + left - 1, mid - 3));
      r = Math.min(mid + half, Math.max(r - give, M.x0 + right + 1, mid + 3));
    }
    if (py < top) continue;
    if (hem - py < 6 && (py & 1)) { l--; r++; }
    const v = py - top, pull = Math.round(tug * (1.5 + Math.sin(v * 0.24)));
    for (let px = l; px <= r; px++) {
      const u = px - mid + pull, s = (u + v) % 6 === 0, t = (u - v) % 6 === 0;
      const edge = py === top || ((px === l || px === r) && (py + mid) % 3 !== 0);
      if (!edge && !s && !t) continue;
      if (edge || s && t) { ctx.fillStyle = NET_EDGE; ctx.fillRect(px, py + 1, 1, 1); }
      ctx.fillStyle = edge ? NET_RIM : s && t ? NET_KNOT : NET_CORD;
      ctx.fillRect(px, py, 1, 1);
    }
  }
  const spread = Math.round(2 + 2 * loose + 3 * (1 - caught));
  for (let x = l - spread; x <= r + spread; x++) {
    const y = hem + Math.round(Math.sin((x - mid) * 0.55 + tug));
    ctx.fillStyle = NET_RIM; ctx.fillRect(x, y, 1, 1);
    if ((x - l + spread) % 4 === 0) { ctx.fillStyle = NET_CORD; ctx.fillRect(x, y - 2, 1, 2); }
  }
  for (let i = 0; i < 5; i++) {
    const x = l - spread + Math.round((r - l + 2 * spread) * i / 4);
    netLead(ctx, x, hem + Math.round(Math.sin((x - mid) * 0.55 + tug)));
  }
}
// The cast leaves the outstretched hand. It opens on the rise, cups on the way down,
// then catches above the shoulders or goes long and flattens on the sand.
function drawNets(ctx, B) {
  for (const p of B.projs) {
    const k = clamp(p.k || 0, 0, 1), from = p.cast || p.from, dir = from.facing, hit = p.hit && (!p.cast || !out(p.to));
    const reach = p.cast && !B.wild ? arenaManScale(from.y) : 1;
    const x0 = from.x * 2 + dir * 17 * reach, y0 = from.y * 2;
    const x1 = (hit ? p.to.x : netBeyond(B, p)) * 2, y1 = (p.to.y + (hit ? 0 : 1.5)) * 2;
    const at = p.to.g && p.to.g.beast ? p.to.tall - 5 : 37 * (p.cast ? arenaScale(B, p.to) : 1);
    const cx = Math.round(x0 + (x1 - x0) * k), gy = Math.round(y0 + (y1 - y0) * k);
    const arc = Math.sin(k * Math.PI), drop = hit ? k : k * k, up = 25 * reach;
    const cy = Math.round(gy - up - ((hit ? at : 0) - up) * drop - arc * (hit ? 14 : 20));
    const open = poseEase(k / 0.67), rx = Math.round(3 + 10 * open), ry = Math.round(3 + 5 * open - (hit ? 1 : 4) * k * k);
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    for (let y = -2; y <= 2; y++) { const w = rx - Math.abs(y); ctx.fillRect(cx - w, gy + y, 2 * w + 1, 1); }
    netWeb(ctx, cx, cy, rx, ry, -dir * arc * 3, (hit ? k : arc) * 3, dir * k * 3.6);
  }
}
// Where a figure is, on a small grid: 1 wherever any part of his body lies. The list of rectangles he was drawn from
// (_spr) is laid down on it. The light on him and the shadow he throws are both found from it. It gives back where
// the grid lies in the picture and how big it is (always the same object), or nothing if he is too big for the grid.
const _lg = new Uint8Array(128 * 96), _lgAt = { x0: 0, y0: 0, w: 0, h: 0 };
function sprGrid() {
  const S = _spr, n = S.n, X = S.x, Y = S.y, W = S.w, H = S.h, I = S.ink, g = _lg;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) if (I[i]) { if (X[i] < x0) x0 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (X[i] + W[i] > x1) x1 = X[i] + W[i]; if (Y[i] + H[i] > y1) y1 = Y[i] + H[i]; }
  x0 = Math.floor(x0); y0 = Math.floor(y0); const w = Math.ceil(x1) - x0, h = Math.ceil(y1) - y0;
  if (!(w > 0 && h > 0) || w > 128 || h > 96) return null;
  g.fill(0, 0, w * h);
  for (let i = 0; i < n; i++) if (I[i]) { const ax = Math.max(0, Math.round(X[i]) - x0), bx = Math.min(w, Math.round(X[i] + W[i]) - x0), by = Math.min(h, Math.round(Y[i] + H[i]) - y0); if (bx > ax) for (let y = Math.max(0, Math.round(Y[i]) - y0); y < by; y++) g.fill(1, y * w + ax, y * w + bx); }
  const M = _lgAt; M.x0 = x0; M.y0 = y0; M.w = w; M.h = h;
  return M;
}
// The shadow a figure throws. Not only what is dark under his feet, but his own shape laid along the ground away from
// the light: flat, and drawn out further the lower the sun stands (sh.len), so that late in the day a raised sword, a
// spear or the crest of a helm is seen lying on the sand beside him. It falls a little toward the rail as well as to
// the side, as the shade of the wall does; so it lies in front of his feet and under whoever stands nearer. Every dot
// of it is laid once, so it is of one darkness throughout (sh.a). sh.dir: which way, less than nothing to the left.
// gy: the ground under him, in the picture. M: where he is (sprGrid).
const _sg = new Uint8Array(240 * 20);
function sprShadow(ctx, sh, gy, M) {
  const g = _lg, s = _sg, x0 = M.x0, y0 = M.y0, w = M.w, h = M.h;
  const low = clamp(((sh.len || 0) - 2) / 12, 0, 1), kx = clamp(0.1 + (sh.len || 0) * 0.062, 0.1, 1.15) * (sh.dir < 0 ? -1 : 1), ky = 0.11 + 0.17 * low, top = gy - y0; if (top <= 0) return;
  const reach = Math.ceil(top * Math.abs(kx)) + 1, sw = w + reach, rows = Math.min(20, Math.floor(top * ky) + 1), ox = kx < 0 ? reach : 0;
  if (sw > 240) return;
  s.fill(0, 0, sw * rows);
  for (let y = 0; y < h; y++) {
    const up = gy - (y0 + y); if (up <= 0) break;      // (what is at the ground or under it throws nothing)
    const r = Math.min(rows - 1, Math.floor(up * ky)) * sw + ox + Math.round(up * kx);
    for (let x = 0, q = y * w; x < w; x++) if (g[q + x]) s[r + x] = 1;
  }
  ctx.fillStyle = 'rgba(0,0,0,' + sh.a + ')';
  for (let r = 0; r < rows; r++) for (let x = 0, q = r * sw; x < sw; x++) {
    if (!s[q + x]) continue;
    let e = x + 1; while (e < sw && s[q + e]) e++;
    ctx.fillRect(x0 - ox + x, gy + r, e - x, 1); x = e;
  }
}
// The light on a figure. He is painted in his own colours whatever the hour; what tells where the light is, is his
// edge: bright along the side the sun or a flame is on, a little along the top of him when the light is overhead,
// and darkened down the side that is turned from it. The list of rectangles he was drawn from (_spr) is laid on a
// small grid to find where he ends, so the light falls on his outline and on nothing inside it; where there is air
// between an arm and his body, or between his legs, it comes through and lights the far limb as well.
// L: la, lc: how strong the light on his left is, 0 to 1, and its colour as r,g,b; ra, rc: on his right; ta, tc:
// from above. Whoever draws him works it out (in a fight, drawBattle); with no L he is drawn as he always was.
// (M: where he is, if whoever asks has found it already: sprGrid.)
// Whether every dot of the picture is a whole number of the canvas's own dots and lies on them, as in a place, the yard
// and the map of the town. A run of dots laid one at a time is then the same picture as the run laid as one block; where
// a dot is a part of one (a fight seen closer, a man going small into a doorway) the edge of each block is smoothed, and
// the two are not the same.
function sprWhole(ctx) {
  if (typeof ctx.getTransform !== 'function') return false;
  const t = ctx.getTransform();
  return t.b === 0 && t.c === 0 && t.a > 0 && t.d > 0 && t.a % 1 === 0 && t.d % 1 === 0 && t.e % 1 === 0 && t.f % 1 === 0;
}
function sprLight(ctx, L, M) {
  M = M || sprGrid(); if (!M) return;
  const g = _lg, x0 = M.x0, y0 = M.y0, w = M.w, h = M.h, whole = sprWhole(ctx);
  // dx: which way the light comes from, across (-1 from the left, 1 from the right) or 0 from above; deep: how far in from the edge (0, or 1 for the pixel behind it)
  // (L.mask, where whoever draws him has kept what has since been painted over him: x, y, w, h, and m, which is 1
  // wherever he is hidden. No light is laid there. A place in the town keeps one for each of its people: places.js.)
  const K = L.mask || null;
  const edge = (col, a, dx, deep) => {
    if (!(a > 0.03)) return;
    ctx.fillStyle = `rgba(${col},${Math.min(1, a).toFixed(3)})`;
    // whether the dot at x, y of the grid is on that edge of him, with nothing painted over it since
    const lit = (x, y) => {
      const r = y * w; if (!g[r + x]) return false;
      if (K) { const mx = x0 + x - K.x, my = y0 + y - K.y; if (mx >= 0 && mx < K.w && my >= 0 && my < K.h && K.m[my * K.w + mx]) return false; }
      if (dx) { const e = x + dx * (deep + 1), m = x + dx; return (e < 0 || e >= w || !g[r + e]) && (!deep || (m >= 0 && m < w && !!g[r + m])); }
      return (y - deep - 1 < 0 || !g[r - (deep + 1) * w + x]) && (!deep || !!g[r - w + x]);
    };
    // The lit dots, one at a time; or where the dots are whole, each run of them as one block (down the side of him under a
    // light from the side, along the top of him under one from above): the same dots in the same colour, in about a quarter
    // of the blocks, and the light on its people was a fifth of all the blocks of a place of the town.
    if (!whole) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lit(x, y)) ctx.fillRect(x0 + x, y0 + y, 1, 1); }
    else if (dx) for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { if (!lit(x, y)) continue; let e = y + 1; while (e < h && lit(x, e)) e++; ctx.fillRect(x0 + x, y0 + y, 1, e - y); y = e; }
    else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!lit(x, y)) continue; let e = x + 1; while (e < w && lit(e, y)) e++; ctx.fillRect(x0 + x, y0 + y, e - x, 1); x = e; }
  };
  const la = L.la || 0, ra = L.ra || 0, DARK = '14,8,22';
  edge(L.lc, la, -1, 0); if (la > 0.3) edge(L.lc, la * 0.4, -1, 1);
  edge(L.rc, ra, 1, 0); if (ra > 0.3) edge(L.rc, ra * 0.4, 1, 1);
  if (la < 0.06 && ra > 0.12) edge(DARK, ra * 0.5, -1, 0); else if (ra < 0.06 && la > 0.12) edge(DARK, la * 0.5, 1, 0);      // the side turned from it
  edge(L.tc, L.ta || 0, 0, 0);
}
// ---------- how a man stands and moves ----------
// A man is drawn from his joints. A pose is where they are: how far his hips have come forward and down (px, py), how
// far his shoulders lean past them (lean), his chest sunk with his breath (bob), his head (hx forward, hy down, ht the
// tilt of it), each foot from where it stands at rest and how far it is off the ground (ffx, ffy the front one; bfx,
// bfy the back), his sword arm (a1 the turn of the upper arm at the shoulder and r1 how long it is seen, a2 and r2
// the forearm, av the turn of what he holds, wl how far that has slid forward through his hand), his other arm the
// same (b1, q1, b2, q2, bv), his shield (sx forward, sy down, st tipped), his crest (sway), the flap of his cloth,
// and lift, his whole body off the ground. Lengths are sprite pixels. Turns are degrees: nothing is straight ahead,
// ninety straight down, less than nothing upward.
// sprPose works a pose out from what he is doing, and spriteRects draws one. A fight keeps each man's pose from one
// frame to the next and carries it on (fightPoses); whoever else draws a man gets the pose his flags ask for, at once.
const POSE_TURNS = { a1: 1, a2: 1, av: 1, b1: 1, b2: 1, bv: 1 };                              // the ones that go round
const POSE_LOW = { px: 1, py: 1, ffx: 1, ffy: 1, bfx: 1, bfy: 1 };                            // his hips and feet
const POSE_SLOW = { px: 1, py: 1, lean: 1, hx: 1, hy: 1, ht: 1, sx: 1, sy: 1, st: 1 };        // his trunk, which has weight
const poseTurn = v => v - 360 * Math.round(v / 360);
const poseEase = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// p toward t by w, a key at a time (only the keys t has); a turn goes the short way round. low: how much of that his
// hips and feet take, where they are to be left more to themselves (a man walking as he recovers).
function poseMix(p, t, w, low) {
  if (!(w > 0)) return p;
  for (const k in t) { const dv = t[k] - p[k], kw = low !== undefined && POSE_LOW[k] ? w * low : w; if (kw) p[k] += (POSE_TURNS[k] ? poseTurn(dv) : dv) * kw; }
  return p;
}
// Between two poses with the same keys, by the numbers as written: so that an arm goes round the way it was set down to.
function poseLerp(a, b, s) { const r = {}; for (const k in a) r[k] = a[k] + (b[k] - a[k]) * s; return r; }

// A blow has three poses: gathered for it (ant), landed (hit), and gone through (fol). The arm is written so that the
// numbers from ant to hit to fol run the way it swings. vfx: what is seen in the air behind the blade (drawVfx).
const _arm = (a1, r1, a2, r2, av, wl) => ({ a1, r1, a2, r2, av, wl: wl || 0 }), _off = (b1, q1, b2, q2, bv) => ({ b1, q1, b2, q2, bv });
const _lite = (body, k) => body.map(o => { const r = {}; for (const n in o) r[n] = o[n] * k; return r; });
const _swing = (body, arms, vfx) => {
  const all = Object.assign({ ffy: 0, bfy: 0 }, body[0], body[1], body[2], arms[0], arms[1], arms[2]);
  const key = i => { const o = Object.assign({}, body[i], arms[i]), r = {}; for (const k in all) r[k] = o[k] === undefined ? 0 : o[k]; return r; };
  return { ant: key(0), hit: key(1), fol: key(2), vfx };
};
// With his whole body. A cut from above: back and down as he gathers, then onto his front foot and over it. A thrust:
// coiled low, and the length of him behind it. A cut from below: he rises with it.
const BODY_HACK = [
  { px: -1.5, py: 1, lean: -2, hx: -0.3, ht: -0.4, ffx: 0.5, bfx: -1, sx: -0.5, sy: -1 },
  { px: 3.5, py: 1.5, lean: 3, hx: 0.8, hy: 0.5, ht: 0.5, ffx: 4.5, bfx: -1.5, sx: -1.5, sy: 1 },
  { px: 4, py: 2.4, lean: 3.6, hx: 1, hy: 1, ht: 0.8, ffx: 4.5, bfx: -1.5, sx: -1.5, sy: 1.5 }];
const BODY_STAB = [
  { px: -2, py: 1.5, lean: -1, ffx: 0, bfx: -1.5, sx: 0.8 },
  { px: 4.5, py: 2, lean: 3.5, hx: 1, hy: 0.3, ffx: 6, bfx: -1.5, sx: -1, sy: 0.5 },
  { px: 5, py: 2.2, lean: 3.8, hx: 1, hy: 0.4, ffx: 6, bfx: -1.5, sx: -1, sy: 0.5 }];
const BODY_RISE = [
  { px: -1, py: 2.2, lean: 1.2, hy: 0.6, ffx: 0.5, bfx: -1.5, sx: 0.5, sy: 0.5 },
  { px: 3, py: 0.6, lean: 1, hx: 0.3, hy: -0.4, ht: -0.3, ffx: 3.5, bfx: -1, sx: -1, sy: -0.5 },
  { px: 3.2, py: 0.3, lean: -0.3, hy: -0.6, ht: -0.6, ffx: 3.5, bfx: -1, sx: -1, sy: -0.5 }];
const BODY_LOW = [
  { px: -1, py: 2.4, lean: 1.5, hy: 0.6, ffx: 0.5, bfx: -1.5, sx: 0.5, sy: 0.5 },
  { px: 3.5, py: 3, lean: 4, hx: 1, hy: 1, ht: 0.6, ffx: 5, bfx: -1.5, sx: -1, sy: 0.5 },
  { px: 3.8, py: 3.2, lean: 4.2, hx: 1, hy: 1.1, ht: 0.7, ffx: 5, bfx: -1.5, sx: -1, sy: 0.5 }];
// The slash starts by his ear and ends across his man. The backhand starts across his own chest
// and brings his elbow back to his side. Lower down he turns at the belt to cut at the body.
const BODY_SLASH = [
  { px: -1, py: 1.5, lean: -0.5, hx: 0.5, ffx: 1, bfx: -1, sx: 1.5, sy: -1 },
  { px: 3, py: 1, lean: 2.6, hx: 0.6, ffx: 4, bfx: -1.5, sx: -2, sy: 1.5 },
  { px: 3.5, py: 2, lean: 3, hx: 1, hy: 0.6, ffx: 4, bfx: -1.5, sx: -2, sy: 2 }];
const BODY_BACK = [
  { px: 0.5, py: 2, lean: 1.8, hy: 0.7, ffx: 2.5, bfx: -1, sx: -1.5, sy: 2 },
  { px: 2, py: 0.8, lean: 1.5, hx: 0.6, ffx: 3.5, bfx: -1.5, sx: -0.5, sy: 1 },
  { px: -0.5, py: 1.5, lean: -1, hx: 0.5, ffx: 2.5, bfx: -2, sx: 1.5, sy: -1 }];
const BODY_WAIST = [
  { px: -0.5, py: 3, lean: 1, hy: 1, ffx: 1.5, bfx: -2, sx: 1, sy: -1 },
  { px: 3, py: 2, lean: 3, hy: 0.5, ffx: 4, bfx: -2, sx: -1.5, sy: -0.5 },
  { px: 2, py: 1.5, lean: 1.5, hx: 0.5, ffx: 3, bfx: -2, sx: 0.5, sy: -1 }];
// The point comes up under a guard as he straightens his knees.
const BODY_UP = [Object.assign({}, BODY_STAB[0], { px: -1, py: 3.2, lean: 0.8, hy: 1, sx: -1, sy: -1.5 }), Object.assign({}, BODY_STAB[1], { px: 3.5, py: 1, lean: 1.8, ht: -0.7 }), Object.assign({}, BODY_RISE[2], { px: 3.5, ffx: 5 })];
const BODY_OVER = [Object.assign({}, BODY_HACK[0], { sx: 1, sy: -0.5 }), BODY_HACK[1], BODY_HACK[2]];      // (the spear drawn back over his shoulder, and his shield out in front of him while it is)
const TWIN_REST = _off(46, 4, -3, 3.8, -58), TWIN_UP = _off(49, 3.7, 5, 3.7, -72), TWIN_LOW = _off(57, 4, 23, 4, 24), TWIN_BACK = _arm(150, 4.5, -106, 4.2, -118);
const SWING = {
  hack:   _swing(BODY_HACK, [_arm(-126, 4.3, -131, 4.6, -125), _arm(14, 4.1, 17, 5.2, 30), _arm(38, 4.3, 44, 5, 68)], { a0: -2.2, span: 2.6, r: 20, cx: 5, cy: 25 }),      // over his head and down
  thrust: _swing(BODY_STAB, [_arm(156, 4.9, 54, 4.3, -5), _arm(18, 4.7, 6, 5, 0), _arm(16, 4.8, 4, 5.2, 2)], { jab: 1, up: 26, finishUp: 22, x0: 12 }),                                    // from the hip, straight in
  hook:   _swing(BODY_HACK, [_arm(-104, 4.1, -138, 4.3, -160), _arm(24, 4.9, 37, 5, 55), _arm(40, 4.6, 55, 4.8, 85)], { a0: -2.3, span: 3.1, r: 17, cx: 5, cy: 25 }),       // the curved blade over a guard and down behind it
  rise:   _swing(BODY_RISE, [_arm(135, 5.6, 108, 4.7, 125), _arm(14, 4.1, -29, 5.1, -50), _arm(-20, 4.2, -60, 4.8, -95)], { a0: 2, span: -2.9, r: 17, cx: 4, cy: 24 }),     // from low behind him, up
  over:   _swing(BODY_OVER, [_arm(-164, 3.6, -77, 4.6, 8, 0), _arm(-41, 4.6, 12.5, 4.6, 14, 4), _arm(-30, 4.6, 20, 4.6, 18, 4)], { jab: 1, up: 29, finishUp: 27, slope: 0.24, x0: 14 }),  // the spear from over his shoulder, down
  under:  _swing(BODY_STAB, [_arm(143, 5, 50, 3.9, -6, -2), _arm(32, 4.7, 11, 5.1, -4, 3), _arm(30, 4.8, 9, 5.2, -3, 3)], { jab: 1, up: 24, slope: -0.07, x0: 14 }),        // and from the hip
  rake:   _swing(BODY_HACK, [_arm(-130, 3.9, -54.5, 4.3, -42, -2), _arm(7, 4, 29, 5.1, 24, 2), _arm(25, 4.2, 45, 5, 40, 2)], { a0: -1, span: 1.5, r: 27, cx: 6, cy: 27 }),  // the trident raised, and brought down
  cut:    _swing(_lite(BODY_HACK, 0.85), [Object.assign(_arm(-146, 3.6, -140, 3.9, -160), TWIN_REST), Object.assign(_arm(20.6, 4.3, 29, 5.1, 40), TWIN_UP), Object.assign(_arm(42, 4.4, 60, 4.8, 80), TWIN_UP)], { a0: -2.4, span: 3, r: 18, cx: 5, cy: 25 }),      // one blade across
  left:   _swing(_lite(BODY_STAB, 0.9), [Object.assign({}, TWIN_BACK, _off(111, 4.2, 30, 4.5, -19)), Object.assign({}, TWIN_BACK, _off(14, 4.1, 6, 4.5, -5)), Object.assign({}, TWIN_BACK, _off(12, 4.2, 4, 4.6, -3))], { jab: 1, up: 27, finishUp: 23, x0: 13, len: 13 }),      // and the other in after it
  // A blade is drawn back past the shoulder. With a spear or a trident he slides his hand up the
  // shaft instead, saving room for the butt behind him and keeping the teeth clear of the sand.
  slash:   _swing(BODY_SLASH, [_arm(-178, 4.3, -134, 4.8, -171), _arm(3, 4.5, 15, 5, 18), _arm(51, 4.6, 36, 4.8, 54)], { a0: -1.6, span: 1.85, r: 18, cx: 4, cy: 25 }),
  sweep:   _swing(BODY_SLASH, [_arm(-175, 4, -28, 4, -36, -3), _arm(8, 4.6, 12, 5, 9, 1), _arm(32, 4.5, 32, 4.5, 27)], { a0: -1.1, span: 1.27, r: 26, cx: 4, cy: 25 }),
  back:    _swing(BODY_BACK, [_arm(29, 4.6, -53, 4.8, -75), _arm(-22, 4.3, 18, 5, 3), _arm(94, 4.4, 22, 4.5, 82)], { a0: -1.22, span: 1.24, r: 17, cx: 3, cy: 25 }),
  reverse: _swing(BODY_BACK, [_arm(34, 4, -59, 4.5, -53, -4), _arm(-21, 4.5, 14, 5, 2, 2), _arm(84, 4.4, 17, 4.6, 32, -3)], { a0: -0.9, span: 0.91, r: 27, cx: 2, cy: 25 }),
  low:     _swing(BODY_LOW, [_arm(140, 5.4, 120, 4.6, 130), _arm(62, 4.6, 48, 5, 35), _arm(40, 4.5, 22, 5, 5)], { a0: 2.4, span: -1.9, r: 17, cx: 3, cy: 22 }),
  reap:    _swing(BODY_LOW, [_arm(111, 4.7, 43, 4.3, 28), _arm(62, 4.6, 42, 5, 27, 2), _arm(46, 4.5, 16, 5, 5, 1)], { a0: 0.67, span: -0.29, r: 25, cx: 4, cy: 17 }),
  body:    _swing(BODY_WAIST, [_arm(94, 4.5, 32, 4.8, 32), _arm(39, 4.7, 25, 5, -4), _arm(12, 4.5, -17, 4.6, -26)], { a0: 1.14, span: -1.04, r: 17, cx: 4, cy: 21 }),
  waist:   _swing(BODY_WAIST, [_arm(142, 4.5, 61, 4.6, 2, 2), _arm(43, 4.6, 18, 5, -1, 2), _arm(10, 4, -9, 4.5, -15)], { a0: 0.64, span: -0.6, r: 27, cx: 4, cy: 20 }),
  lift:    _swing(BODY_RISE, [_arm(96, 4.7, 28, 4.2, 43, -1), _arm(15, 4.5, -22, 5, -39, 1), _arm(-18, 4.5, -48, 5, -66)], { a0: 0.7, span: -1.22, r: 25, cx: 3, cy: 24 }),
  up:      _swing(BODY_UP, [_arm(65, 4.6, 15, 4.7, -19), _arm(24, 4.7, -27, 5, -32), _arm(12, 4.7, -34, 5, -36)], { jab: 1, up: 28, x0: 11, slope: -0.61, len: 7 }),
  high:    _swing(BODY_UP, [_arm(115, 4.3, 37, 4.5, -17), _arm(32, 4.6, -14, 5.2, -20, 3), _arm(16, 4.5, -22, 5, -23, 4)], { jab: 1, up: 28, x0: 12, slope: -0.36, len: 13 }),
};
// Each school has two blows, made by turns (f.swingN), unless a particular one was asked for (f.swingK).
const SWINGS = { murmillo: ['hack', 'thrust'], thraex: ['hook', 'rise'], hoplomachus: ['over', 'under'], retiarius: ['under', 'rake'], dimachaerus: ['cut', 'left'] };
const swingOf = (cls, n, key) => (key && SWING[key]) || SWING[(SWINGS[cls] || SWINGS.murmillo)[(n | 0) & 1]];
// Standing to a man: his knees unlocked and his feet apart, his shield a little out.
const POSE_READY = { py: 1, lean: 0.7, hy: 0.3, ffx: 1.5, bfx: -1.5, sx: 0.5, sy: -0.5 }, READY_SHORT = { a1: 112, a2: -18, av: -50 }, READY_LONG = { a1: 68, a2: -3, av: -11 };
// His guard held up (the player's man): low behind it, his feet set, his blade back by his hip. Without a shield,
// the shaft across him, or the two blades crossed. And a blow caught on a shield by a man who was not holding it up.
const GUARD_BODY = { py: 2, lean: 0.5, hx: -0.3, hy: 1, ffx: 2, ffy: 0, bfx: -2, bfy: 0, sx: 1.5, sy: -2.5, st: 0 };
const GUARD_SHORT = _arm(140, 4.6, 55, 4, -18), GUARD_LONG = _arm(100, 4.5, 10, 3.5, -22);
const GUARD_NET = Object.assign(_arm(80, 4.5, -35, 4, -58), _off(20, 3.5, -40, 3, 0)), GUARD_TWIN = Object.assign(_arm(62, 4.8, -39, 4.8, -47), _off(20, 4.8, -9, 4.7, -122));
// His blow met on a guard and beaten off it: thrown back onto his rear foot, his arm flung up and wide.
const GUARD_JOLT = 0.5;      // how long a blow met on a guard held up is seen in the man who met it
const BEAT_BODY = { px: -2.6, py: 1.2, lean: -4.6, hx: -1.4, hy: -0.4, ht: -1.8, ffx: -0.5, ffy: 0, bfx: -4.2, bfy: 0, sx: -1.5, sy: 1.5 };
const BEAT_SHORT = _arm(205, 5, -125, 4.2, -135), BEAT_LONG = _arm(120, 4.8, -45, 3.4, -52);
const BLOCK_CATCH = { py: 1, lean: -0.5, hy: 0.6, bfx: -2, sx: 2.5, sy: -3, st: 0.5 };
// Struck: bent back from it, head furthest, his rear foot thrown out behind to hold him up, his sword arm dropped
// and his guard beaten down. Struck from behind, the other way.
const REEL_BACK = { px: -1, py: 1.2, lean: -3.5, hx: -1.2, hy: -0.3, ht: -1.6, ffx: -0.5, bfx: -3.5, bfy: 0, sx: 2, sy: 2, st: -0.8, b1: 30, b2: 10, bv: 10 };
const REEL_FWD = { px: 1, py: 1.2, lean: 3.5, hx: 1.2, hy: 0.8, ht: 1.5, ffx: 3.5, bfx: 0.5, sx: -0.5, sy: 2, b1: 20, b2: 0 };
const REEL_SHORT = _arm(79, 5.1, 45, 4.2, 50), REEL_LONG = _arm(68, 5.4, 34, 3.6, 26);
// Slipping a blow: swayed back out of its way onto his rear foot; forward from one that came from behind; and under
// it, where there is a wall at his back.
const SLIP_BACK = { px: -2, py: 1, lean: -3.8, hx: -1, hy: 0.3, ht: -1, ffx: -1, ffy: 0.8, bfx: -3, sx: -1, sy: -1 };
const SLIP_FWD = { px: 2, py: 1.5, lean: 3.5, hx: 1, hy: 1, ffx: 3, bfx: 1 };
const SLIP_DUCK = { px: -1.2, py: 5.3, lean: 3, hx: 0.5, hy: 1.5, ht: -0.6, ffx: 2, ffy: 0, bfx: -2, bfy: 0, sy: -1.5 };
// On his knees, and what is left of him going over onto the sand.
const POSE_KNEEL = { px: 0, py: 7.5, lean: 0.5, hx: 0.3, hy: 0.8, ht: 0.5, ffx: 3.5, ffy: 0, bfx: -6, bfy: 0, a1: 100, r1: 4, a2: 95, r2: 3.5, av: 90, wl: 0, b1: 80, q1: 4, b2: 85, q2: 3.5, bv: 90, sx: 0, sy: 0, st: 0, lift: 0 };
const POSE_SLUMP = { px: 1.5, py: 9.5, lean: 6.5, hx: 1.5, hy: 2.5, ht: 1.5, a1: 60, a2: 40, b1: 50, b2: 30 };
const POSE_CHEER = { a1: -139, r1: 5, a2: -92, r2: 5.4, av: -110, lean: -0.5, hy: -0.5, ht: -0.5, b1: -30, q1: 5, b2: -65, q2: 5, bv: -67, sy: -3, ffx: 2, bfx: -2 };
// What his body does in an ability (f.pose, set by castAbility; where the whole of him goes is poseOf's).
// What tells one of the Murmillo's moves from another. A bash leads with the top of the board,
// a rush with the knee and Bull's weight with the shoulder. He drops low to get under a rim.
const MURMILLO_CAST = {
  'murmillo.str0': { sign: 'bash', pose: { sx: 7, sy: -3, st: 2, lean: 3.5, av: -28 } },
  'murmillo.str1': { sign: 'chop', pose: { sx: -3, sy: 2, st: -2, ffx: 6, bfx: -3, ht: 1 } },
  'murmillo.str2': { sign: 'break', pose: { px: 4, py: 3.5, sx: 6, sy: 0, st: -1, ffx: 8, av: 12 } },
  'murmillo.str3': { sign: 'bull', pose: { py: 5, lean: 6, sy: -2, st: -2, ht: 1.6, av: 20, bfx: -4 } },
  'murmillo.str4': { sign: 'wreck', pose: { px: 6, py: 4, sx: 7, sy: -3, st: 2, ffx: 9, av: -50 } },
  'murmillo.agi0': { sign: 'rush', pose: { lean: 5.5, bfx: -5, bfy: 4, ffx: 5, sx: 6, sy: -2, st: 1, av: 30 } },
  'murmillo.agi1': { sign: 'feet', pose: { ffx: 3, ffy: 4, bfx: -1, lean: 2, av: -22, sy: -1 } },
  'murmillo.agi2': { sign: 'second', pose: { px: -1, lean: -2, ffy: 0, sx: 2, sy: 2, av: -65 } },
  'murmillo.agi3': { sign: 'flank', pose: { px: 4, py: 2, sx: -2, sy: 2, st: -2, bfx: -4, bfy: 3, av: 12 } },
  'murmillo.agi4': { sign: 'third', pose: { sx: -1, sy: -4, st: -1, bfx: -3, bfy: 2, av: -115 } },
  'murmillo.skl0': { sign: 'wall', pose: { sx: 3, sy: -3, st: 1, lean: 1, ffx: 4, bfx: -3 } },
  'murmillo.skl1': { sign: 'counter', pose: { px: -1, sx: 4, st: -1, a1: 110, a2: 5, av: -12, ffx: 3 } },
  'murmillo.skl2': { sign: 'gap', pose: { py: 2, lean: 3, sx: -2, sy: 2, a2: -10, av: -8 } },
  'murmillo.skl3': { sign: 'iron', pose: { py: 4.5, lean: 1.5, hy: 2, ffx: 5, bfx: -4, sx: 2, sy: -5, st: 0 } },
  'murmillo.skl4': { sign: 'rim', pose: { py: 6, lean: 5, hy: 2, sx: -3, sy: -3, st: 2, a1: 40, a2: 22, av: -12 } },
};

// A Thraex carries a small board and turns the hooked tip of his sica round it. In a flurry
// only the stance is changed here. The sword hand is already keeping time with the blows.
const THRAEX_CAST = {
  'thraex.str0': { sign: 'hack', pose: { py: 3, lean: 4.8, a1: 14, a2: 32, av: 43, sx: -1, sy: 1, st: -2 } },
  'thraex.str1': { sign: 'sunder', pose: { py: 2, lean: 3, a1: 9, a2: 12, av: 19, sx: -3, sy: 2, bfx: -4 } },
  'thraex.str2': { sign: 'end', pose: { ffx: 6, bfx: -3, sx: -3, sy: 3, st: 2, ht: 1, av: 73 } },
  'thraex.str3': { sign: 'cleave', pose: { lean: 4, ffx: 5, bfx: -4, sx: 1, sy: -3, st: 1, a2: 23, av: 27 } },
  'thraex.str4': { sign: 'headsman', pose: { py: 3, lean: 5, hy: 1, ffx: 7, sx: -2, sy: 3, a1: 0, a2: 10, av: 6 } },
  'thraex.agi0': { sign: 'quick', pose: { lean: 3, ffx: 5, bfx: -3, bfy: 2, sx: -1, sy: 1, st: -2 } },
  'thraex.agi1': { sign: 'dance', pose: { px: -1, ffx: 4, ffy: 4, lean: -2, sx: 2, sy: -2, av: -48 } },
  'thraex.agi2': { sign: 'whirl', pose: { px: 1, ffx: 4, ffy: 2, bfx: -2, sx: -5, sy: -2, av: -12 } },
  'thraex.agi3': { sign: 'reap', pose: { py: 4, lean: 2, ffx: 6, bfx: -4, a2: 22, av: 26, sx: -5, sy: 1 } },
  'thraex.agi4': { sign: 'dancer', pose: { lean: 2, ffx: 3, bfx: -4, bfy: 4, sx: -2, sy: -3, av: -116 } },
  'thraex.skl0': { sign: 'hook', pose: { px: 3, lean: 3.6, a1: -18, a2: 26, av: 71, sx: -1, sy: 2, st: -2 } },
  'thraex.skl1': { sign: 'ham', pose: { py: 5, lean: 4.5, ffx: 8, bfx: -3, sx: -2, sy: -2, st: 2 } },
  'thraex.skl2': { sign: 'vein', pose: { py: 2.5, a1: 28, a2: -14, av: -32, ffx: 6, sx: -3, sy: 3 } },
  'thraex.skl3': { sign: 'cripple', pose: { py: 6, lean: 5, hy: 1, ffx: 6, bfx: -5, sx: 1, sy: -4, av: 29 } },
  'thraex.skl4': { sign: 'bleed', pose: { py: 3.5, lean: 4, ffx: 7, bfx: -2, sx: -2, sy: 2, st: 1 } },
};
// The hand that throws the net and the arm that tears the trident free already have their
// turns. Give each throw its footing and each stroke the height of its point.
const RETIARIUS_CAST = {
  'retiarius.str0': { sign: 'prongs', pose: { lean: 5, py: 2, ffx: 9, bfx: -4, a1: 15, a2: -5, av: -3, b1: 76 } },
  'retiarius.str1': { sign: 'pin', pose: { px: 3, py: 5, lean: 3, ffx: 6, bfx: -5, a1: -12, a2: 16, av: 16, b2: 62 } },
  'retiarius.str2': { sign: 'gaff', pose: { py: 2, ffx: 5, bfx: -4, b1: 16, b2: 42, av: -23 } },
  'retiarius.str3': { sign: 'spit', pose: { px: 4, py: 5, lean: 5, ffx: 7, bfx: -2, a1: 52, a2: -21, av: -16, b1: 80 } },
  'retiarius.str4': { sign: 'haul', pose: { py: 4, ht: -1, ffx: 7, bfx: -5, b2: 5, av: 12 } },
  'retiarius.agi0': { sign: 'slip', pose: { lean: -3, ffx: 4, ffy: 5, bfx: -1, bfy: 1, av: 4 } },
  'retiarius.agi1': { sign: 'sweep', pose: { py: 5, lean: 4, ffx: 6, bfx: -4, a1: 153, a2: 86, av: 22 } },
  'retiarius.agi2': { sign: 'dance', pose: { lean: -2, ffx: 5, ffy: 5, bfx: -1, a1: -16, a2: -46, av: -43, b1: 2 } },
  'retiarius.agi3': { sign: 'rip', pose: { lean: 2, ffx: 1, ffy: 2, bfx: -5, bfy: 5, a1: 94, a2: -8, av: -26 } },
  'retiarius.agi4': { sign: 'drown', pose: { py: 6, lean: 5, hx: 1, ffx: 7, bfx: -5, a1: 160, a2: 54, av: -28 } },
  'retiarius.skl0': { sign: 'cast', pose: { ffx: 5, bfx: -2, bfy: 2, a1: 130, a2: 75, av: 14 } },
  'retiarius.skl1': { sign: 'tangle', pose: { ffx: 3, bfx: -2.5, a1: 165, a2: 63, av: -29 } },
  'retiarius.skl2': { sign: 'drag', pose: { py: 3, ffx: 6, bfx: -4, ht: 1, hy: 1 } },
  'retiarius.skl3': { sign: 'weight', pose: { ffx: 5, bfx: -2.5, a1: 155, a2: 120, av: 3 } },
  'retiarius.skl4': { sign: 'land', pose: { py: 5, ffx: 8, bfx: -5, hy: 1, ht: -1 } },
};
// A round shield and a long spear. When he follows the shield with the point, keep both
// arms on the turn they make together. His stance carries the weight of the two blows.
const HOPLOMACHUS_CAST = {
  'hoplomachus.str0': { sign: 'drive', pose: { py: 3, lean: 5, ffx: 9, bfx: -5, a1: 14, a2: 2, av: 0, wl: 4, sx: -2, sy: 3 } },
  'hoplomachus.str1': { sign: 'slam', pose: { py: 4, lean: 5, ffx: 8, bfx: -4, av: -122, sx: 9, sy: -5, st: 2 } },
  'hoplomachus.str2': { sign: 'impale', pose: { ffx: 6, bfx: -4, a1: -47, a2: 21, av: 24, sx: -1, sy: 2 } },
  'hoplomachus.str3': { sign: 'follow', pose: { py: 3, lean: 5, ffx: 9, bfx: -3, ht: 1, hy: 1 } },
  'hoplomachus.str4': { sign: 'skewer', pose: { lean: 5, ffx: 8, bfx: -3, a1: -13, a2: 10, av: 6, wl: 5, sx: -2, sy: -3 } },
  'hoplomachus.agi0': { sign: 'lunge', pose: { lean: 4.5, ffx: 7, bfx: -5, bfy: 3, a1: 20, a2: 1, av: -7, sx: -1, sy: 2 } },
  'hoplomachus.agi1': { sign: 'keep', pose: { lean: -1, ffx: 4, ffy: 3, bfx: -2, a1: -16, av: -8, sx: -4, sy: 3 } },
  'hoplomachus.agi2': { sign: 'step', pose: { px: 2, ffx: 5, bfx: -3, bfy: 1, a1: -25, a2: -6, av: 4, sx: 3, sy: -1 } },
  'hoplomachus.agi3': { sign: 'clear', pose: { py: 5, lean: 3, ffx: 6, bfx: -4, a1: 26, a2: 30, av: 17, sx: -3, sy: -3 } },
  'hoplomachus.agi4': { sign: 'charge', pose: { lean: 5, ffx: 8, bfx: -4, bfy: 4, a1: -19, a2: 8, av: 1, wl: 5, sx: 4, sy: -3 } },
  'hoplomachus.skl0': { sign: 'measure', pose: { px: 2, lean: 2, py: 2, ffx: 5, bfx: -3, a1: 8, a2: 0, av: 0, sx: -2, sy: 1 } },
  'hoplomachus.skl1': { sign: 'set', pose: { py: 3, ffx: 4, bfx: -3, a1: 45, a2: -8, av: -6, wl: 3, sx: 2, sy: -1 } },
  'hoplomachus.skl2': { sign: 'heart', pose: { py: 4, lean: 4, ffx: 7, bfx: -4, a1: 38, a2: 7, av: -13, sx: -3, sy: -2 } },
  'hoplomachus.skl3': { sign: 'brace', pose: { py: 6, lean: 3, hy: 1, ffx: 6, bfx: -5, a1: 82, a2: -44, av: -54, wl: 3, sx: 3, sy: -4 } },
  'hoplomachus.skl4': { sign: 'eye', pose: { px: 4, py: 3, lean: 3, ffx: 6, bfx: -2, a1: -28, a2: -5, av: 1, wl: 5, sx: -2, sy: 3 } },
};
// The man with two blades. In a flurry the hands belong to the beat, so it is his
// footing and the turn of his body that tell one run of blows from another.
const DIMACHAERUS_CAST = {
  'dimachaerus.str0': { sign: 'cleave', pose: { py: 3, lean: 4, ffx: 7, bfx: -4, ht: 1 } },
  'dimachaerus.str1': { sign: 'butcher', pose: { py: 4, lean: 5, ffx: 9, bfx: -5, bfy: 2, ht: 2 } },
  'dimachaerus.str2': { sign: 'frenzy', pose: { lean: -2, ffx: 5, bfx: -4, a1: -9, a2: -59, av: -39, b1: -160, b2: -112, bv: -132 } },
  'dimachaerus.str3': { sign: 'shear', pose: { px: 2, py: 5, lean: 5, ffx: 9, bfx: -3, hy: 1 } },
  'dimachaerus.str4': { sign: 'rage', pose: { py: 2, lean: 3, ffx: 6, bfx: -5, a1: 14, a2: -23, av: -67, b1: 155, b2: 170, bv: 140 } },
  'dimachaerus.agi0': { sign: 'flurry', pose: { px: 2, lean: 3, ffx: 5, bfx: -3, bfy: 3 } },
  'dimachaerus.agi1': { sign: 'storm', pose: { py: 1, lean: -1, ffx: 5, ffy: 4, bfx: -2, hx: 1 } },
  'dimachaerus.agi2': { sign: 'whirl', pose: { py: 4, lean: 2, ffx: 6, bfx: -3, a1: 15, a2: 22, av: 14, b1: 165, b2: 160, bv: 166 } },
  'dimachaerus.agi3': { sign: 'rain', pose: { py: 2, lean: 4, ffx: 8, bfx: -4, bfy: 2, hy: -1 } },
  'dimachaerus.agi4': { sign: 'cyclone', pose: { lean: -1, ffx: 3, ffy: 5, bfx: -2, a1: -14, a2: -22, av: -24, b1: 143, b2: 153, bv: 141 } },
  'dimachaerus.skl0': { sign: 'feint', pose: { px: 2, py: 5, lean: 3, ffx: 7, bfx: -4, a1: 42, a2: 12, av: -9, b1: 25, b2: -47, bv: -69 } },
  'dimachaerus.skl1': { sign: 'guard', pose: { py: 4, lean: 1, ffx: 4, bfx: -4, a1: 49, a2: -65, av: -49, b1: 10, b2: -17, bv: -126 } },
  'dimachaerus.skl2': { sign: 'thousand', pose: { px: 1, py: 4, lean: 2, ffx: 6, bfx: -5, ht: 1 } },
  'dimachaerus.skl3': { sign: 'double', pose: { px: -1, py: 2, lean: -2, ffx: 7, bfx: -2, ffy: 1, hx: 1 } },
  'dimachaerus.skl4': { sign: 'flay', pose: { px: 2, py: 6, lean: 5, ffx: 9, bfx: -5, bfy: 1, ht: 2 } },
};
const CAST_ART = {
  murmillo: { moves: MURMILLO_CAST, wake: murmilloWake },
  thraex: { moves: THRAEX_CAST, wake: thraexWake },
  retiarius: { moves: RETIARIUS_CAST, wake: retiariusWake },
  hoplomachus: { moves: HOPLOMACHUS_CAST, wake: hoplomachusWake },
  dimachaerus: { moves: DIMACHAERUS_CAST, wake: dimachaerusWake },
};

const ABIL_LUNGE = { px: 5.5, py: 3.6, lean: 4, hx: 1.2, hy: 0.4, ffx: 8, ffy: 0, bfx: -3, bfy: 0 };
const ABIL_AIR = { px: 1, lean: 2, ffx: 2, ffy: 3, bfx: -2.5, bfy: 2.5 }, ABIL_LAND = { py: 4, lean: 3.4, hx: 1, hy: 1.2, ffx: 4, ffy: 0, bfx: -2, bfy: 0 };
const ABIL_SPIN = { py: 1, lean: 0, ffx: 1, bfx: -1, a1: 0, r1: 4.6, a2: 0, r2: 5, av: 0, b1: 170, b2: 175, bv: 180, sx: -3, sy: 0 };
const ABIL_SURGE = { lean: -1.2, hy: -1, ht: -0.5, ffx: 1, bfx: -1, a1: -35, r1: 4.6, a2: -70, r2: 4.6, av: -80, b1: -30, b2: -60, bv: -100, sx: 1, sy: -2 };
const ABIL_THROW = { px: 3.5, py: 1.8, lean: 3.5, hx: 1, ffx: 5, ffy: 0, bfx: -1.5, bfy: 0, a1: 140, a2: 60, av: 10, b1: -10, q1: 4, b2: -5, q2: 4, bv: 0, sx: 4, sy: -1 };
const ABIL_HOP = { lean: -1.2, ffx: 1, ffy: 2, bfx: -2, bfy: 3 };
// The shield driven into a man with the weight of the body behind it, the blade kept back by the hip out of its way.
const ABIL_BASH = { px: 5, py: 2.4, lean: 4.5, hx: 1.4, hy: 0.6, ht: 0.4, ffx: 7, ffy: 0, bfx: -2, bfy: 0, sx: 8, sy: -1, st: 0 };
const BASH_SHORT = _arm(150, 4.6, 75, 4, -10), BASH_LONG = _arm(140, 4.5, 75, 3.8, -110);
// The net jerked back to him, and he with it: his weight on his back foot, the net hand at his hip.
const ABIL_YANK = { px: -2.5, py: 1.6, lean: -3.5, hx: -1, hy: 0.2, ht: -0.8, ffx: 2, ffy: 0, bfx: -3.5, bfy: 0, b1: 150, q1: 4.4, b2: 120, q2: 4, bv: 110 };
// Down low, with the net in his other hand swung along the sand: from behind him to out in front.
const NET_LOW = { px: 2, py: 3.6, lean: 3.5, hx: 0.8, hy: 1.2, ffx: 4.5, ffy: 0, bfx: -2.5, bfy: 0, a1: 150, r1: 4.6, a2: 95, r2: 4, av: 40 };
const NET_LOW_ANT = _off(160, 4.4, 165, 4.2, 170), NET_LOW_FOL = _off(30, 4.6, 25, 4.6, 20);
// Two blades come across together: each crossing the other as they land, and through and apart after.
const CROSS_HIT = Object.assign(_arm(20, 4.3, 30, 5.1, 45), _off(30, 4.3, 10, 4.8, -30)), CROSS_FOL = Object.assign(_arm(45, 4.4, 70, 4.8, 95), _off(5, 4.2, -25, 4.6, -70));
// The hooked point torn back out of him: his weight thrown back, his arm drawn in.
const ABIL_TEAR = { px: -2, py: 1.5, lean: -3, hx: -0.8, ht: -0.6, ffx: 2.5, ffy: 0, bfx: -3, bfy: 0 };

// The pose a man's flags ask for.
// o: what spriteRects is given. Of it this reads g, clock, hurt; moving and walk (or, from a fight, ph the turn of his
// stride, amp its length, beta how much of it each foot is on the ground, back if he is going backward); engaged
// (standing to a man); guarding (his guard thrust up under his dome: the moment) and guard (a blow just met); windup, windP and swing (which of
// his two blows); atkU (how far he has come back from a blow, nothing to one) or, from whoever does not keep that,
// atkAnim (one at the blow, falling to nothing); gath (how much of his next blow he has gathered, standing
// ready: nothing to one); abil ({ k, u, dur, n, dir }); recoil; hit, hitD (less than
// nothing: struck from behind) and hitW (how heavy); slip and duck; dazed; snare; cheer; yielded, falling and fallP.
function sprPose(o) {
  const g = o.g, cls = g.cls, c = CLASSES[cls], long = c.weapon === 'spear' || c.weapon === 'trident', net = cls === 'retiarius';
  const T = o.clock || 0, seed = faceSeed(g), S = Math.sin, PI = Math.PI, hurt = o.hurt || 0;
  const weary = o.weary || 0, breath = T * (hurt >= 2 ? 5.4 : 2.6 + 3.8 * weary), chest = S(breath);
  const p = { px: 0, py: 0, lean: 0, bob: 0.4 + 0.4 * chest, hx: 0, hy: 0, ht: 0, ffx: 0, ffy: 0, bfx: 0, bfy: 0,      // (his breath: a badly hurt man pants)
    // (a blade is carried low at his side, its point forward and a little up. It was folded back onto his own shoulder,
    // hand and all, and stood up behind his head.)
    a1: long ? 63 : 104, r1: long ? 4.5 : 5, a2: long ? 0 : 38, r2: long ? 3 : 4.1, av: (long ? -14 : -32) + 2 * S(T * 1.7 + seed), wl: 0,
    b1: net ? 59 : 50, q1: net ? 3 : 4, b2: net ? 59 : 50, q2: net ? 2.8 : 3.8, bv: -37,
    sx: 0, sy: 0, st: 0, sway: -0.5 + 0.5 * S(T * 3.1 + seed), flap: 0, lift: 0 };
  if (o.down && !o.falling) return p;
  const upright = !o.yielded && !o.falling && !o.cheer;
  // ---- how he stands ----
  const eng = upright ? o.engaged || 0 : 0;
  if (eng > 0) {
    poseMix(p, POSE_READY, eng); poseMix(p, long ? READY_LONG : READY_SHORT, eng);
    const rock = eng * S(T * 1.6 + seed);
    p.px += 0.8 * rock; p.lean += 0.4 * rock; p.hy -= 0.35 * eng * chest;
  }
  // At rest the weight on his arms follows his chest a little late.
  if (upright && !o.moving) {
    const hang = S(breath - 0.8);
    p.sy += 0.6 * hang; p.b1 -= 4 * hang; p.a1 += 3 * hang; p.av -= 3 * chest * eng;
  }
  if (net && upright && !o.unarmed) { p.b1 -= 15; p.b2 -= 26; }      // the gathered net hangs clear of his knee
  // One point low across his belt and the other high, until he crosses them on guard.
  if (c.weapon === 'twin' && upright && !o.unarmed) {
    poseMix(p, TWIN_REST, 1); p.a1 -= 21 + 9 * eng; p.a2 += 30 * eng; p.av += 33 + 14 * eng;
  }
  // The leaf of his spear shows above the round shield until he levels the point.
  if (cls === 'hoplomachus' && upright && !o.unarmed) { p.a2 -= 22 - 12 * eng; p.av -= 13 - 6 * eng; }
  // He carries the sica clear of the little shield, the hook turned down outside its rim.
  if (cls === 'thraex' && upright && !o.unarmed) { p.a1 -= 36 - 6 * eng; p.av += 25 - 8 * eng; }
  if (hurt >= 2) { p.lean += hurt >= 3 ? 1.3 : 0.6; p.hy += hurt >= 3 ? 0.6 : 0.3; p.py += 0.4; if (hurt >= 3) { p.av += 12; p.sy += 1; } }      // hurt, he stoops; and his point and his shield begin to drop
  // ---- on the move ----
  if (o.moving && upright) {
    const ph = o.ph !== undefined ? o.ph : (o.walk || 0) * PI / 2, amp = o.amp || 2.5, beta = o.beta || 0.55, run = clamp((amp - 2.4) / 2.2, 0, 1), W = 2 * PI;
    // A planted foot gives up exactly the ground he covers. He picks the heel up early, carries the
    // knee through and reaches for the sand. Going back he takes a lower step, toe first.
    const foot = (f, k) => {
      f = ((f % W) + W) % W; const st = W * beta;
      if (f < st) { p[k + 'x'] += amp * (1 - 2 * f / st); return; }
      const s = (f - st) / (W - st), t = o.back ? 1 - s : s, arc = S(PI * t);
      p[k + 'x'] += amp * (2 * poseEase(s - 0.09 * arc) - 1);
      p[k + 'y'] += arc * (1 + 0.32 * Math.cos(PI * t)) * (o.back ? 1.8 + run : 2.4 + 2 * run);
    };
    foot(ph, 'ff'); foot(ph + PI, 'bf');
    // He sinks as each foot takes his weight. His arms swing against his legs, his eye stays on his man.
    const press = Math.cos(2 * ph - W * beta * (o.back ? 0.7 : 0.35)), swing = S(ph - PI * beta);
    p.bob *= 0.35; p.py += 0.6 + (0.55 + 0.9 * run) * press; p.hy -= 0.4 * press;
    p.px += o.back ? -0.8 : 0.4 + 0.5 * run; p.lean += o.back ? -0.6 : 0.9 + 1.8 * run;
    // The loose ends follow the rise of his head a little late, twice to a stride.
    p.flap += swing * (0.7 + run);
    p.sway += (o.back ? 0.5 : -1 - run) + (0.6 + 0.5 * run) * S(2 * ph - W * beta * 0.35 - 0.8);
    p.sy += 0.4 * press; p.sx += 0.7 * swing;
    p.a1 += (5 + 6 * run) * swing; p.b1 -= 8 * swing; p.b2 -= 9 * swing;
  }
  // He comes round over the foot that is now behind him. His head leads, then he sets the other foot down.
  if (o.turn > 0 && upright) {
    const dip = S(PI * o.turn);
    poseMix(p, { px: -1, py: 2.5, lean: -0.6, hx: 1, ffx: 0, ffy: 1.6, bfy: 0, sx: -1 }, dip);
    p.sway += 1.5 * dip;
  }
  // ---- his guard ----
  const gd = o.guard || 0;
  if (o.guarding && upright) {
    poseMix(p, GUARD_BODY, 1, o.moving ? 0.35 : 1); poseMix(p, c.shield ? (long ? GUARD_LONG : GUARD_SHORT) : net ? GUARD_NET : GUARD_TWIN, 1);
    // A blow met on it: for the first instant his guard is thrust out to meet it; then it rocks him, drives his
    // guard in on him and his rear foot back, and he comes up again behind it.
    const j = clamp((gd - 0.12) / (GUARD_JOLT - 0.12), 0, 1), out = clamp((j - 0.78) / 0.22, 0, 1), inn = S(PI * Math.min(1, j / 0.78)) ;
    if (j > 0) { p.lean += 2 * out - 3.4 * inn; p.px += 1.8 * out - 2.2 * inn; p.py += 1.2 * inn; p.hy += 0.8 * inn; p.bfx -= 2.6 * inn; p.sx += 3.5 * out - 2.6 * inn; p.sy -= 1.6 * out; if (!c.shield) { p.a1 -= 14 * out - 10 * inn; p.av += 10 * inn; } }
  } else if (gd > 0 && upright) {
    const j = clamp(gd / 0.25, 0, 1);
    poseMix(p, c.shield ? BLOCK_CATCH : net ? GUARD_NET : GUARD_TWIN, poseEase(j * 1.6));
    const rock = S(PI * j);
    p.lean -= 1.4 * j; p.px -= 0.7 * j; p.sx -= 1.2 * rock;
    p.py += 1.3 * rock; p.bfx -= 1.4 * rock; p.st -= 1.8 * rock;
    if (!c.shield) { p.a2 += 14 * rock; p.av += 17 * rock; p.bv -= 12 * rock; }
  }
  // Turn the rim towards the blow. Across his body he tucks the elbow in. Without a shield
  // he sets the shaft or the crossing of his swords where he would have held the boss.
  if (upright && (o.guarding || gd > 0)) {
    const way = o.guardWay == null ? null : o.guardWay * PI / 180;
    const high = way === null ? (o.guardLift || 0) * poseEase((gd - 0.09) / 0.16) : S(way);
    const across = way === null ? 0 : Math.max(0, -Math.cos(way) * (o.facing || 1));
    const rock = o.guarding ? S(PI * clamp(gd / GUARD_JOLT, 0, 1)) : 0;
    p.px -= across; p.py += 1.5 * Math.max(0, -high); p.hx += 0.6 * across; p.ht -= 0.6 * high;
    p.sx -= 2.4 * across; p.sy -= 5.5 * high; p.st += 2.1 * high - 1.6 * across - 1.8 * rock;
    if (!c.shield) {
      const low = Math.max(0, -high);
      p.a1 -= 27 * high; p.a2 -= 32 * high + 18 * across; p.av += 23 * across - 14 * high + (net ? 58 : 68) * low;
      p.b1 -= 28 * high; p.b2 -= 24 * high; p.bv += 18 * high - 84 * low; p.flap += 1.5 * rock;
    }
  }
  // ---- a blow ----
  // Gathered over the first half of his wind-up and held there; then the blow itself, which is quick, and has landed
  // when the wind-up is done. After it he goes through with it, is a moment there with his weight on it, and comes
  // back to his guard.
  const sw = swingOf(cls, o.swing, o.swingK);
  const wp = o.windP === undefined ? 0.6 : o.windP, u = o.atkU !== undefined ? o.atkU : 1 - (o.atkAnim || 0);
  if (upright && o.windup) {
    if (wp < 0.72) poseMix(p, sw.ant, poseEase(wp / 0.5));
    else {
      // The elbow leads a cut and the blade trails it, catching up at the instant of contact.
      // A thrust leads with the point instead. The other sword goes through the same turns on its own arm.
      const t = Math.pow((wp - 0.72) / 0.28, 1.7), lead = t * (1 - t), through = poseLerp(sw.ant, sw.hit, t);
      const left = sw === SWING.left, elbow = left ? 'b1' : 'a1', blade = left ? 'bv' : 'av';
      through[elbow] += (sw.hit[elbow] - sw.ant[elbow]) * 0.36 * lead;
      through[blade] += (sw.hit[blade] - sw.ant[blade]) * (sw.vfx.jab ? 0.6 : -0.5) * lead;
      poseMix(p, through, 1);
    }
  } else if (upright) {
    if (u < 1) {
      const w = u < 0.22 ? 1 : Math.pow(1 - (u - 0.22) / 0.78, 1.7);
      const follow = u < 0.16 ? poseLerp(sw.hit, sw.fol, 1 - (1 - u / 0.16) * (1 - u / 0.16)) : sw.fol;
      poseMix(p, follow, w, o.moving ? clamp(1 - (u - 0.08) / 0.2, 0, 1) : undefined);
      // He takes the point back first after a thrust. A cut carries past him as his elbow comes back.
      const blade = sw === SWING.left ? 'bv' : 'av';
      p[blade] += poseTurn(follow[blade] - p[blade]) * w * (sw.vfx.jab ? -0.45 : 0.55);
    }
    if (o.beat > 0) {
      // A parried weapon flies out of line. He catches himself on his back leg before he brings it in.
      const w = o.beat > 0.7 ? poseEase((1 - o.beat) / 0.3 * 0.6 + 0.4) : poseEase(o.beat / 0.7);
      const plant = S(PI * Math.min(1, o.beat / 0.68));
      poseMix(p, BEAT_BODY, w);
      if (sw === SWING.left) poseMix(p, _off(-46, 4.4, -82, 4.6, -103), w);
      else poseMix(p, long ? BEAT_LONG : BEAT_SHORT, w);
      p.ffy += 2.2 * poseEase((o.beat - 0.6) / 0.4); p.py += 1.8 * plant; p.st -= 1.5 * w; p.sway += 2 * w;
    }
    // Ready and waiting, he has gathered already (gathered): his next blow is seen drawn back before it is begun, as far
    // as it will be when he begins it. His feet are his own while he comes on.
    if (o.gath > 0 && !o.guarding && !(gd > 0)) poseMix(p, swingOf(cls, (o.swing | 0) + 1).ant, poseEase(o.gath * GATHER / WIND_UP / 0.5), o.moving ? 0.35 : 1);
  }
  // The spare sword stays clear of the one that is cutting, high for a low blow and low for a high one.
  if (upright && c.weapon === 'twin' && o.swingK && sw.ant.bv === undefined && !o.unarmed) {
    const hold = poseEase(o.windup ? wp * 2 : 1 - u);
    poseMix(p, sw === SWING.low || sw === SWING.body ? TWIN_UP : TWIN_LOW, hold);
  }
  // ---- an ability ----
  const ab = upright ? o.abil : null;
  if (ab) {
    const u = ab.u, k = ab.k, kinds = SWINGS[cls] || SWINGS.murmillo;
    if (k === 'thrust' || k === 'flank') {      // the length of him behind it, held, and drawn back
      const w = u < 0.3 ? 1 : 1 - poseEase((u - 0.3) / 0.7);
      poseMix(p, SWING[kinds[cls === 'murmillo' || cls === 'hoplomachus' ? 1 : 0]].hit, w); poseMix(p, ABIL_LUNGE, w);
      if (u > 0.3) p.ffy += 1.8 * S(PI * (u - 0.3) / 0.7);      // lifts the forward foot to gather it under him
    } else if (k === 'leap') {       // in the air with the blow already coming down; onto it with his whole weight; and up
      const s = SWING[kinds[net ? 1 : 0]];
      if (u < 0.2) { const a = u / 0.2; poseMix(p, poseLerp(s.hit, s.fol, a), 1); poseMix(p, ABIL_AIR, 1 - a); poseMix(p, ABIL_LAND, a); }
      else { const w = 1 - poseEase((u - 0.2) / 0.6); poseMix(p, s.fol, w); poseMix(p, ABIL_LAND, w); }
    } else if (k === 'bash' || k === 'ram' || k === 'bashthrust') {      // the shield into him with his weight behind it, held, and drawn back; or the spear in after it
      const w = u < 0.3 ? 1 : 1 - poseEase((u - 0.3) / 0.7), b = k === 'bashthrust' ? clamp((u - 0.3) / 0.15, 0, 1) : 0, wb = k === 'bashthrust' ? 1 - b : w;
      poseMix(p, ABIL_BASH, wb); if (k === 'ram') { p.lean += 1.2 * wb; p.hy += 0.6 * wb; }
      poseMix(p, long ? BASH_LONG : BASH_SHORT, wb);
      if (b > 0) { const wt = u < 0.6 ? b : 1 - poseEase((u - 0.6) / 0.4); poseMix(p, SWING.under.hit, wt); poseMix(p, ABIL_LUNGE, wt); }
    } else if (k === 'low') {        // crouched, and the blade drawn across at the knee
      const w = u < 0.3 ? 1 : 1 - poseEase((u - 0.3) / 0.7);
      poseMix(p, poseLerp(SWING.low.hit, SWING.low.fol, Math.min(1, u / 0.3)), w);
    } else if (k === 'cross') {      // both blades across together, crossing as they land, and on through
      const w = u < 0.35 ? 1 : 1 - poseEase((u - 0.35) / 0.65);
      poseMix(p, ABIL_LUNGE, w); poseMix(p, poseLerp(CROSS_HIT, CROSS_FOL, poseEase(Math.min(1, u / 0.35))), w);
    } else if (k === 'hook') {       // driven in, and torn back out
      const s = SWING.under, w = u < 0.25 ? 1 : 1 - poseEase((u - 0.25) / 0.3), t = u < 0.25 ? 0 : u < 0.55 ? poseEase((u - 0.25) / 0.3) : 1 - poseEase((u - 0.55) / 0.45);
      poseMix(p, s.hit, w); poseMix(p, ABIL_LUNGE, w); poseMix(p, s.ant, t); poseMix(p, ABIL_TEAR, t);
    } else if (k === 'haul' || k === 'haulDown') {      // the net cast over him, jerked back, and the trident into him as he stumbles (from the hip; or down through him as he falls)
      const th = u < 0.25 ? 1 - poseEase(u / 0.25) * 0.4 : u < 0.4 ? 0.6 * (1 - poseEase((u - 0.25) / 0.15)) : 0;
      const yk = u < 0.25 ? 0 : u < 0.4 ? poseEase((u - 0.25) / 0.15) : u < 0.55 ? 1 - poseEase((u - 0.4) / 0.15) : 0;
      const st = u < 0.4 ? 0 : u < 0.7 ? poseEase((u - 0.4) / 0.15) : 1 - poseEase((u - 0.7) / 0.3), s = SWING[k === 'haulDown' ? 'rake' : 'under'];
      poseMix(p, ABIL_THROW, th); poseMix(p, ABIL_YANK, yk);
      if (st > 0) { poseMix(p, u < 0.55 ? poseLerp(s.ant, s.hit, poseEase((u - 0.4) / 0.15)) : s.hit, st); poseMix(p, ABIL_LUNGE, st); }
    } else if (k === 'netsweep') {   // down low, and the net swung along the sand through all of them
      const w = u < 0.7 ? Math.min(1, u / 0.12) : 1 - poseEase((u - 0.7) / 0.3);
      poseMix(p, NET_LOW, w); poseMix(p, poseLerp(NET_LOW_ANT, NET_LOW_FOL, poseEase(Math.min(1, u / 0.55))), w);
    } else if (k === 'spin') poseMix(p, ABIL_SPIN, u < 0.86 ? 1 : 1 - (u - 0.86) / 0.14);      // his blade held out as he goes round
    else if (k === 'flurry') {       // a cut lands on every beat, one blow and then the other, and his arm is back between them
      const tt = u * (ab.dur || 0.5), beat = 0.13, last = ((ab.n || 2) - 0.5) * beat, bi = Math.floor(Math.min(tt, last) / beat), bp = Math.min(tt, last) / beat - bi;
      const a = SWING[kinds[bi & 1]], b = SWING[kinds[(bi + 1) & 1]];
      if (tt >= last) poseMix(p, a.fol, Math.max(0, 1 - (tt - last) / 0.18));
      else if (bp < 0.45) { poseMix(p, a.hit, 1); poseMix(p, b.ant, poseEase(bp / 0.45), 0); }
      else { poseMix(p, b.hit, 1); poseMix(p, poseLerp(b.ant, b.hit, Math.pow((bp - 0.45) / 0.55, 1.5)), 1, 0); }
    } else if (k === 'brace') {      // sets his feet and sinks behind his guard
      const a = S(Math.min(1, u * 1.6) * PI);
      poseMix(p, GUARD_BODY, a); poseMix(p, c.shield ? (long ? GUARD_LONG : GUARD_SHORT) : net ? GUARD_NET : GUARD_TWIN, a); p.py += 0.8 * a;
    } else if (k === 'surge') poseMix(p, ABIL_SURGE, S(u * PI));                                // draws himself up
    else if (k === 'throw') poseMix(p, ABIL_THROW, Math.pow(1 - u, 1.8));                       // the whole arm forward and his weight after it; then back onto his heels
    else if (k === 'hop') { poseMix(p, ABIL_HOP, S(u * PI)); if (u > 0.8) p.py += 2 * S((u - 0.8) / 0.2 * PI); }      // a skip out of reach, and he lands on bent knees
    if (ab.cast) {
      // A blow begins at contact. A man steadying himself or taking a breath settles into his pose instead.
      const weight = k === 'surge' || k === 'brace' ? S(PI * u) : 1 - poseEase((u - 0.28) / 0.72);
      poseMix(p, ab.cast.pose, weight);
    }
  }
  // ---- what is done to him ----
  const rc = upright ? o.recoil || 0 : 0;      // thrown back he rocks back and braces; carried forward he goes with it
  if (rc) { p.lean -= 1.6 * rc; p.hx -= 0.5 * rc; p.ht -= 0.5 * rc; if (rc > 0) { p.bfx -= 1.5 * rc; p.px -= 0.5 * rc; } else p.ffx -= 1.5 * rc; }
  const hk = upright ? o.hit || 0 : 0;
  if (hk > 0) {
    // (o.hit begins at six tenths for a light blow and at one for a heavy one, and falls to nothing: so a heavy blow
    // staggers him for longer. hitW is how heavy it was, and says how far.)
    const hv = o.hitW === undefined ? 1 : o.hitW, n = clamp(hk / (0.6 + 0.4 * hv), 0, 1), w = (n > 0.72 ? 1 : poseEase(n / 0.72)) * (0.5 + 0.5 * hv), back = !(o.hitD < 0);
    poseMix(p, back ? REEL_BACK : REEL_FWD, w); poseMix(p, long ? REEL_LONG : REEL_SHORT, w);
    // The foot nearest the blow comes up first. Then he takes a stumbling step in the other
    // direction and bends the knee as the foot comes down. A glancing blow costs him less ground.
    const side = back ? -1 : 1, kick = poseEase((n - 0.64) / 0.36) * w;
    const step = S(PI * poseEase((0.87 - n) / 0.49)) * hv, land = S(PI * poseEase((0.6 - n) / 0.6)) * hv;
    p.ffy += back ? 1.8 * kick : 2.4 * step; p.bfy += back ? 2.4 * step : 1.8 * kick;
    if (back) p.bfx -= 2.2 * step + 1.5 * land; else p.ffx += 2.2 * step + 1.5 * land;
    p.px += side * (step + 1.3 * land); p.py += 2.3 * land; p.hy += 0.7 * land;
    p.lean -= side * 1.6 * land; p.sway -= side * 2 * w; p.flap -= side * (step + land);
  }
  const sl = upright && !(hk > 0.2) ? o.slip || 0 : 0;
  if (sl) {
    const w = S(PI * Math.pow(1 - Math.min(1, Math.abs(sl)), 0.55));
    poseMix(p, o.duck ? SLIP_DUCK : sl > 0 ? SLIP_BACK : SLIP_FWD, w);
    if (o.duck) { p.sy -= w; p.st += 2 * w; p.ht -= 0.6 * w; }
    else {
      const back = sl > 0, step = S(PI * poseEase((1 - Math.abs(sl)) / 0.55));
      if (back) {
        poseMix(p, long ? { a1: 100, a2: -10, av: -30 } : { a1: 150, a2: -80, av: -60 }, w);
        p.ffy += 1.6 * step; p.bfx -= 1.4 * w; p.sx -= w; p.st -= 2 * w;
      } else {
        p.bfy += 2.5 * step; p.ffx += 1.8 * w; p.sx += w; p.st += 1.6 * w;
      }
      p.sway += (back ? 1.5 : -1.5) * w; p.py += 1.1 * w * (1 - step);
    }
  }
  // A winded man gets his breath in great heaves, with his point down until he needs it.
  if (weary && upright && !o.windup && !o.abil && !o.guarding && !(o.guard > 0) && !(o.atkAnim > 0) && !o.hit) {
    const sag = weary * (0.78 + 0.22 * chest);
    p.lean += (hurt >= 2 ? 0.7 : 2) * sag; p.py += 1.6 * sag; p.bob += weary * chest; p.hy += 1.6 * sag; p.ht += 0.6 * sag;
    p.a2 += 31 * sag; p.av += (long ? 20 : 49) * sag; p.b2 += 30 * sag; p.bv += 35 * sag; p.sy += 3 * sag;
  }
  if (o.dazed && upright && !o.windup) {      // reeling or stunned: not steady on his feet, his head a beat behind him, his point hanging
    const zs = S(T * 4.2), zl = S(T * 4.2 - 1.1);
    p.lean += 2.4 * zs; p.ht += 1.6 * zl; p.hx += zl; p.hy += 1 - zl; p.py += 1.5; p.ffx += 1.4 * zs;
    p.a2 += 28; p.av += 35 + 15 * zs; p.b2 += 21; p.sy += 2.5; p.sway -= zs;
  }
  if (o.snare > 0 && upright) {               // in the net: hunched, his arms held in by it, and pulling at it
    const tg = S(T * 11), slip = poseEase(1 - o.snare / 0.38);
    poseMix(p, { a1: 100 + 12 * tg, r1: 3.6, a2: 20 - 14 * tg, r2: 3.6, sx: -1 }, 0.7 * (1 - slip));
    p.py += 1.5 - 1.5 * slip; p.lean += 1 + 0.5 * tg - 2 * slip; p.hy += 0.8; p.hx += 0.4 * tg;
    p.ffy += 3 * S(PI * slip); p.ffx += 1.7 * slip;
  }
  // ---- his arm up to the stands ----
  if (o.cheer) {
    // Feet planted wide, he salutes with the steel clear of his face. The two swords make a V.
    const up = poseEase(0.62 + 0.55 * S(o.cheer * 4.5));
    poseMix(p, POSE_CHEER, 1);
    p.a1 -= 15 * (1 - up); p.a2 -= 29 - 17 * up; p.av -= 22 - 9 * up;
    p.lean -= up; p.bob = 1 - up; p.ht -= up; p.sy -= 2 * up; p.sx += 2;
    if (c.shield && !long) { p.a1 = -174 + 18 * up; p.a2 = -145 + 19 * up; p.av = -144 + 17 * up; }
    if (long) { p.a1 = -182 + 14 * up; p.a2 = -127 + 18 * up; p.av = -99; }
    if (net) { p.b1 = 25; p.b2 = -5 - 35 * up; }
  }
  // ---- on his knees ----
  if (o.yielded || o.falling) {
    const fp = o.falling && o.fallP !== undefined ? o.fallP : -1;
    const K = Object.assign({}, POSE_KNEEL);
    if (o.yielded && !o.falling) {
      // The far hand must clear his visor. When he hears he lives, he lets it fall and bows.
      if (o.spared) { K.lean = 3; K.hy = 2; K.ht = 1.6; K.b1 = 60; K.b2 = 32; }
      else { K.b1 = -24; K.q1 = 6.3; K.b2 = -74 + S(T * 8) * 3; K.q2 = 5; K.hy = 0; K.ht = -0.6; }
    }
    if (fp < 0) poseMix(p, K, 1);
    else {
      poseMix(p, K, poseEase(fp / 0.5));
      // His knees strike first. His head lags behind and he reaches to break the fall.
      const strike = S(PI * poseEase((fp - 0.2) / 0.5));
      p.hy -= strike; p.ht -= 1.5 * strike; p.sway += 2 * strike;
      if (fp > 0.5) poseMix(p, POSE_SLUMP, poseEase((fp - 0.5) / 0.5));
    }
  }
  // His legs are only so long. With his feet apart his hips must come down for both to reach the ground (which is
  // the dip in his stride, and what puts him down onto his front knee in a lunge).
  const need = (hipx, ax, up) => 12 - up - Math.sqrt(Math.max(4, 143.9 - (ax - hipx) * (ax - hipx)));
  p.py = Math.max(p.py, need(p.px + 2, 2 + p.ffx, p.ffy), need(p.px - 2, p.bfx - 2, p.bfy));
  return p;
}
// The pose each man in a fight is drawn in, kept from one frame to the next (f.an), so that he goes from what he was
// doing to what he is doing and is never simply somewhere else. sprPose says where he should be: he is carried toward
// it, at once where the pose is itself on its way through something quick (o.quick: a blow, a hit, an ability), and
// over a moment where it has changed under him, his trunk slower than his limbs. His stride is counted here as well,
// by the ground he has in fact covered: so his feet keep pace with him, go backward when he does, and stop when he
// stops. flags: what he is doing, for sprPose (drawBattle's). adt: how long since the last frame, by the fight's clock.
function fightPoses(B, flags, adt) {
  for (const f of B.fighters) {
    if (f.g.beast) continue;
    const an = f.an || (f.an = { x: f.x, y: f.y, ph: f.walk * Math.PI / 2, sp: 0, t0: f.walk, pose: null });
    const mx = (f.x - an.x) * 2, my = (f.y - an.y) * 2, mv = Math.hypot(mx, my); an.x = f.x; an.y = f.y;
    if (adt > 0) an.sp += (Math.min(80, mv / adt) - an.sp) * (1 - Math.exp(-adt * 9));
    an.amp = clamp(an.sp / 11, 1.7, 4.6); an.beta = clamp(0.62 - (an.sp - 14) / 38 * 0.3, 0.32, 0.62); an.back = mx * f.facing < -Math.abs(my) * 0.6;
    const cur = an.pose;
    if (cur && an.facing !== f.facing) {
      // He has changed sides. Keep the two feet where they were on the sand and count from the other one.
      an.ph = Math.PI * (1 + 2 * an.beta) - an.ph;
      [cur.ffx, cur.bfx] = [-cur.bfx, -cur.ffx]; [cur.ffy, cur.bfy] = [cur.bfy, cur.ffy];
      cur.px = -cur.px; an.turn = 1;
    }
    an.facing = f.facing;
    if (f.moving && mv > 0 && mv < 14) an.ph += (an.back ? -1 : 1) * Math.PI * an.beta * mv / an.amp;
    const o = flags(f);
    if (an.turn > 0) o.turn = an.turn = Math.max(0, an.turn - adt / 0.22);
    const t = sprPose(o);
    if (!cur) { an.pose = t; continue; }
    const kb = 1 - Math.exp(-adt * (o.quick ? 110 : 16)), kl = 1 - Math.exp(-adt * (o.quick ? 110 : 26));
    for (const k in t) { const dv = t[k] - cur[k]; cur[k] += (POSE_TURNS[k] ? poseTurn(dv) : dv) * (POSE_SLOW[k] ? kb : kl); }
  }
}

// The stuff of what a man carries that he has not bought: the greaves and the shoulder plate his school gives him are
// bronze, and so is the shield on his arm; the blade he is handed for the sand is plain dull iron. (His portrait has
// the wooden one of the yard on its wall. He is not sent out to be killed with that.)
const MAT_SCHOOL = ITEM_MAT[2], MAT_PLAIN = { m: '#74777b', d: '#55585c', l: '#8d9094', t: '#5e4222' };
// A relic may keep the metal of its grade but have a crest of its own.
function helmRelic(g) { return g.gear && g.gear.head && g.gear.head.relic; }
function groveGirdle(g) { return g.gear && g.gear.chest && g.gear.chest.relic === 'girdle'; }
function bogIron(g) { return g.gear && g.gear.chest && g.gear.chest.relic === 'bogiron'; }
function quarryBracers(g) { return g.gear && g.gear.arms && g.gear.arms.relic === 'bracers'; }
// A helmet from the side, as his portrait has it from the front: a dome with a band of its trim round the brow, a
// brim (broad on a murmillo and a thraex), a piece down over the cheek that leaves his face bare, a guard for the
// neck, and on top what his school wears: the fin and horsehair of the murmillo, the griffin and plume of the
// thraex, the feathers of the hoplomachus (no other school wears one: STYLE_KIT). It is of the stuff the piece is made of
// (M: ITEM_MAT). Whoever paints one gives the brush, H(x, y, w, h, colour, on): x is forward from the middle of the
// head and y down, the row of his eyes being -34; on: laid on the helmet, and no part of its shape. grand: an
// officer's work or better, which has a ridge of its trim over the crown. sway: how far what is on top of it trails.
function helmRects(H, M, cls, team, teamD, teamL, grand, sway, relic) {
  // The socket never moves. The hair bends along its length and kicks up at the loose end.
  sway = clamp(sway, -3, 2);
  const lift = Math.round(Math.max(0, -sway) * 0.6);
  const wide = cls === 'murmillo' || cls === 'thraex', b0 = wide ? -6 : -5, bw = wide ? 12 : 10;
  H(-2, -39, 5, 1, M.m); H(-3, -38, 7, 1, M.m); H(-4, -37, 8, 2, M.m);                                        // the dome
  H(b0, -35, bw, 1, M.m);                                                                                     // the brim
  H(-4, -34, 5, 3, M.m); H(-2, -31, 3, 1, M.m); H(-1, -30, 2, 1, M.m);                                        // the guard of his neck, and the piece over his cheek
  H(0, -39, 2, 1, M.l, 1); H(1, -38, 2, 1, M.l, 1); H(-3, -38, 1, 1, M.d, 1); H(-4, -37, 1, 1, M.d, 1);      // the light on the crown of it, and the dark behind
  H(-4, -36, 8, 1, M.t, 1);                                                                                   // the band round the brow
  H(1, -35, b0 + bw - 1, 1, M.l, 1); H(b0, -35, 3, 1, M.d, 1);
  H(-4, -34, 1, 3, M.d, 1); H(0, -34, 1, 3, M.l, 1); H(-1, -30, 2, 1, M.d, 1);                                // (the edges of the cheek piece)
  H(-4, -35, 1, 1, M.l, 1);      // the pin of the cheek piece
  if (grand && relic !== 'oldhelm') { H(-2, -39, 5, 1, M.l, 1); H(3, -38, 1, 1, M.l, 1); }                                           // (the ridge over its crown, polished, is seen as the line of its top)
  if (relic === 'eaglecrest') {
    // The tips trail the stride. The quills stay bound together at the brow.
    const { pinion, back, mantle, neck } = EAGLE_COAT;
    for (let d = -1; d <= 1; d++) {
      const x = 5 * d + sway - 1;
      if (!d) H(x, -45, 2, 1, pinion);
      H(x, -44, d ? 2 : 3, 1, d ? pinion : mantle);
      H(4 * d + sway * 0.75 - 1, -43, 3, 1, d ? mantle : neck);
      H(3 * d + sway / 2 - 1, -42, 3, 1, d ? neck : back);
      H(2 * d + sway / 4 - 1, -41, 2, 1, d ? back : neck);
    }
    H(-3, -40, 6, 1, '#e8b545'); H(-1, -40, 2, 1, '#fce395', 1);
    H(2, -35, 2, 1, '#e8b545', 1); H(-2, -33, 1, 1, '#e8b545', 1);
  } else if (relic === 'oldhelm') {
    // The empty socket, a dent under it and the gold pin of the cheek piece.
    H(-2, -40, 2, 1, M.t); H(1, -40, 1, 1, M.t);
    H(-2, -38, 2, 1, M.d, 1); H(-2, -37, 1, 1, M.l, 1); H(2, -37, 1, 1, M.d, 1);
    H(-5, -33, 1, 3, M.m); H(-5, -31, 3, 1, M.d, 1);
    H(-2, -34, 1, 1, M.t, 1); H(-2, -33, 1, 1, M.d, 1);
  } else if (cls === 'murmillo') {
    // The bowl flares over the nape. A rivet holds the cheek piece below the band.
    H(-5, -33, 1, 2, M.m); H(-6, -32, 4, 1, M.d); H(-6, -32, 2, 1, M.l, 1);
    H(-2, -34, 2, 2, M.d, 1); H(-2, -34, 1, 1, M.l, 1); H(-2, -32, 1, 1, M.t, 1);
    // The fin holds the roots of the horsehair still. The comb fans back above it in the school colours.
    H(-3, -40, 6, 1, M.d); H(0, -40, 3, 1, M.m, 1); H(2, -40, 1, 1, M.l, 1);
    H(-4, -41, 7, 1, teamD); H(-5 + sway / 2, -42, 9, 1, team);
    H(-7 + sway, -44, 11, 2, team); H(-4 + sway, -45, 7, 1, teamL);
    H(-8 + sway, -43, 2, 2, teamD); H(-9 + sway, -41 - lift, 2, 2, team);
    H(-10 + sway, -40 - lift, 1, 2, teamD); H(-9 + sway, -41 - lift, 1, 1, teamL, 1);
    H(-7 + sway, -44, 4, 1, teamL, 1); H(3 + sway, -44, 1, 2, teamD, 1);
    H(-4 + sway, -43, 2, 1, teamD, 1); H(-3 + sway / 2, -42, 2, 1, teamD, 1);
    H(sway, -44, 1, 2, teamD, 1); H(1 + sway / 2, -42, 1, 1, teamD, 1);
  } else if (cls === 'thraex') {
    // The plume streams from the back of the griffin's head. Only the ends are loose.
    H(-5, -44, 6, 2, team); H(-4, -45, 4, 1, teamL); H(-6 + sway / 2, -43, 5, 3, team);
    H(-8 + sway, -41, 4, 2, teamD); H(-9 + sway, -40, 2, 3, team);
    H(-10 + sway, -39 - lift, 2, 2, team); H(-11 + sway, -38 - lift, 1, 2, teamD);
    H(-6 + sway / 2, -43, 2, 1, teamL, 1); H(-8 + sway, -41, 2, 1, teamL, 1);
    H(-4 + sway / 2, -42, 3, 1, teamD, 1); H(-8 + sway, -39, 1, 2, teamD, 1);
    // A raised brow over a dark eye and a hooked beak, as in his portrait.
    H(-2, -40, 5, 1, M.d); H(-1, -43, 3, 4, M.m); H(0, -44, 4, 3, M.m);
    H(-1, -45, 1, 2, M.m); H(1, -45, 3, 1, M.l); H(4, -43, 2, 1, M.l); H(5, -42, 1, 2, M.d);
    H(-1, -42, 1, 3, M.d, 1); H(0, -43, 1, 3, M.l, 1); H(1, -44, 2, 1, M.l, 1);
    H(3, -43, 1, 1, '#1c1310', 1); H(2, -42, 2, 1, M.d, 1);
    H(-3, -34, 2, 1, M.d, 1); H(-2, -33, 1, 1, M.t, 1); H(-2, -32, 1, 1, M.l, 1);
  } else if (cls === 'hoplomachus') {
    // Three white feathers spring from the same socket as in his portrait.
    H(-1 + sway, -45, 2, 1, team); H(-1 + sway, -44, 2, 3, '#f0ead8');
    H(-1 + sway, -44, 1, 1, teamL, 1); H(-1 + sway / 2, -42, 2, 2, '#f0ead8');
    for (const d of [-1, 1]) {
      H(-1 + d * 5 + sway, -44 + (d < 0 && lift === 2 ? 1 : 0), 2, 1, team);
      H(-1 + d * 4 + sway, -43, 2, 2, '#f0ead8');
      H(-1 + d * 3 + sway / 2, -42, 2, 1, '#f0ead8'); H(-1 + d * 2, -41, 2, 1, '#c1ab91');
    }
    H(-3, -40, 6, 1, M.d); H(-1, -40, 3, 1, M.m, 1);
    H(-3, -33, 2, 1, M.d, 1); H(-2, -33, 1, 1, M.l, 1); H(-1, -31, 1, 1, M.t, 1);
  }
}

function spriteRects(o) {
  // o: {x,y,facing,g,team,col,colD,clock,flash,down,falling,pitch,settle,yielded,snare,shadow,solid,noHelm,hurt,hamstrung,armWound,shieldDmg},
  // and either pose, already worked out, or what he is doing, for sprPose to work one out from (see there).
  // fine: how many places to a pixel he may be set at: one, where a pixel of his is a pixel of the picture; a fight gives more.
  const g = o.g, c = CLASSES[g.cls], cls = g.cls, d = o.facing, RAD = Math.PI / 180;
  const look = gearLook(g);
  const fine = o.fine || 1, q = v => Math.round(v * fine) / fine;
  const X = q(o.x), Y = q(o.y);
  const white = o.flash > HIT_WHITE, hurtK = o.flash > 0 && !white ? o.flash / HIT_WHITE : 0;
  // inked: whether what is being drawn is the shape of him, and so has the dark line round it. What is laid on that
  // shape (the shade of a muscle, a strap, a rivet, the trim of a piece) is drawn with A and has none: the line of it
  // would lie under him and never be seen, and is two strokes of three.
  let inked = 1;
  const P = (x, y, w, h, col) => { if (!(w > 0 && h > 0)) return; x = q(x); sprPut(d > 0 ? X + x : X - x - w, Y + q(y), w, h, white ? '#fff' : hurtK ? flush(col, hurtK) : col, inked); };
  const A = (x, y, w, h, col) => { const k = inked; inked = 0; P(x, y, w, h, col); inked = k; };
  const L = (x0, y0, x1, y1, w, col) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), o2 = w >> 1;
    for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; P(Math.round(x0 + (x1 - x0) * t) - o2, Math.round(y0 + (y1 - y0) * t) - o2, w, w, col); }
  };

  // His colours are all written '#rrggbb', so that every one of them goes red when he is struck (flush).
  const skin = g.look.skin, skinD = hexShade(skin, 0.76), skinL = hexShade(skin, 1.18), skinX = hexShade(skin, 0.58), hair = g.look.hair, hairD = hexShade(hair, 0.7), hairL = hexShade(hair, 1.14);
  const team = o.col || TEAM_COL[o.team], teamD = o.colD || TEAM_DARK[o.team], teamL = hexShade(team, 1.3);
  // What he wears, each piece of the stuff it is made of, as his portrait and its picture at the smith's have it.
  const helmed = look.head > 0 && !o.noHelm;      // a helmet only where he wears one; what is on top of it is his school's
  const mHead = helmed ? slotMat(g, 'head', look) : null, mChest = slotMat(g, 'chest', look), mArms = slotMat(g, 'arms', look), mSh = slotMat(g, 'shoulders', look);
  const girdle = mChest && groveGirdle(g) ? GROVE_GIRDLE : null;
  const T = girdle ? null : mChest && bogIron(g) ? BOG_IRON : mChest;
  const mLegs = slotMat(g, 'legs', look) || MAT_SCHOOL, mWep = slotMat(g, 'weapon', look) || MAT_PLAIN, bz = MAT_SCHOOL;
  const grade = m => ITEM_MAT.indexOf(m), grand = m => grade(m) >= 4;      // (grand: an officer's work or better, which has more on it)
  const blade = mWep.l, bladeD = mWep.m, hilt = mWep.t;
  const gold = '#e8b545', wood = '#7a5a2a', cloth = '#ddd3ba', clothD = '#b0a488', leather = '#6b4526', leatherL = '#8f6a3e', sole = '#4a301a', ink = '#1c1310';
  const manica = cls === 'murmillo' || cls === 'thraex' || cls === 'retiarius' || look.arms;
  // (an arm guard he has bought is of its metal, a little paler than a breastplate of the same, to be told from it
  // where it lies across his chest; the one his school gives him is wrapped linen)
  const arm = mArms ? mixHex(mArms.m, mArms.l, 0.4) : manica ? '#cfc4a6' : skin, armD = mArms ? mArms.d : manica ? '#a2977a' : skinD;
  const seed = faceSeed(g);
  // (the greaves of his school: a murmillo has one, on the leg he leads with, and a thraex and a hoplomachus tall ones on both)
  const gFront = cls === 'murmillo' ? 1 : (cls === 'thraex' || cls === 'hoplomachus') ? 2 : look.legs ? 1 : 0;
  const gBack = (cls === 'thraex' || cls === 'hoplomachus') ? 2 : look.legs ? 1 : 0;

  // His head, laid with the brush it is given (H, as helmRects is given one): so it is the same head where he stands
  // and where he lies. His hair and his beard are his portrait's (drawBust), and under a helmet his face is still
  // seen, his eye in the shade of its brim. shut: his eye is closed. sway: how far what is on his helmet trails.
  const head = (H, shut, sway) => {
    const style = seed % 3, fall = Math.floor(seed / 9) % 3, bearded = seed % 5 < 2;
    const blind = shut || Math.sin((o.clock || 0) * 1.3 + seed) > 0.975;      // he blinks
    if (helmed) {
      H(-3, -34, 7, 5, skin); H(4, -33, 1, 1, skin);
      H(1, -34, 3, 1, skinD, 1); H(2, -34, 1, 1, blind ? skinX : ink, 1);
      H(2, -31, 2, 1, skinD, 1); H(-3, -31, 3, 2, skinD, 1); H(1, -30, 3, 1, skinD, 1);      // his mouth, the nape of his neck, and under his jaw
      if (bearded) H(1, -31, 3, 2, hair, 1);
      if (style === 2 && fall < 2) { H(-4, -31, 1, 3, hair); H(-5, -30, 1, 2, hair); H(-5, -30, 1, 1, hairL, 1); }      // worn long, a lock of his hair comes out from under it behind
      helmRects(H, mHead, cls, team, teamD, teamL, grand(mHead), sway, helmRelic(g));
      if (!o.down && grand(mHead) && Math.sin((o.clock || 0) * 0.8 + seed) > 0.93) { H(0, -38, 1, 1, '#ffffff', 1); H(-1, -37, 1, 1, '#ffffff', 1); }      // and the sun on a fine one
      return;
    }
    H(-3, -36, 7, 7, skin); H(4, -33, 1, 1, skin);
    H(-3, -30, 7, 1, skinD, 1); H(-3, -36, 1, 7, skinD, 1);
    H(2, -34, 1, 1, blind ? skinD : ink, 1); H(1, -35, 3, 1, hairD, 1); H(2, -31, 2, 1, skinD, 1); H(-1, -34, 1, 2, skinD, 1);      // an eye, a brow, a mouth and an ear
    if (style === 1) { const stub = mixHex(skin, hair, 0.42); H(-3, -36, 6, 1, stub, 1); H(-3, -35, 1, 2, stub, 1); }      // shaved close: the shadow of what would grow there
    else {
      H(-3, -37, 7, 2, hair); H(-3, -35, 2, 3, hair, 1); H(0, -37, 3, 1, hairL, 1); H(-3, -36, 1, 4, hairD, 1);
      if (g.origin === 'Numidia' || g.origin === 'Greece' || seed % 7 === 3) { H(-2, -38, 2, 1, hair); H(1, -38, 2, 1, hair); }      // (in curls)
      if (style === 2) {               // worn long: it hangs down, or is pushed back behind his ears, or is drawn up into a knot
        if (fall === 0) { H(-4, -35, 2, 6, hair); H(-4, -35, 1, 6, hairD, 1); }
        else if (fall === 1) { H(-4, -36, 1, 3, hair); H(-5, -34, 2, 5, hair); H(-5, -34, 1, 5, hairD, 1); }
        else { H(-5, -37, 2, 2, hair); H(-5, -36, 1, 1, hairD, 1); }
      }
    }
    if (bearded) { H(1, -31, 3, 2, hair, 1); H(0, -32, 1, 2, hair, 1); }
    if (!shut && o.weary > 0.5 && !o.cheer) {
      H(2, -31, 2, 1, ink, 1);
      H(0, -34 + Math.floor(((o.clock || 0) * 4) % 4), 1, 1, '#d3ebea', 1);
    }
    if (seed % 7 === 0) { H(0, -33, 1, 1, skinX, 1); H(1, -32, 1, 1, skinX, 1); }      // an old scar, down his cheek
    if (cls === 'retiarius') {
      // The loose ends of his headband stream above the shoulder plate.
      H(-3, -36, 7, 1, team, 1); H(-5, -37, 2, 2, teamD); H(-5, -37, 2, 1, teamL, 1);
      H(-8 + sway, -38, 4, 1, team); H(-9 + sway, -37, 2, 1, teamD); H(-7 + sway / 2, -36, 3, 1, team);
    }
  };

  // shadow: a pool under the feet, drawn out along the ground when the light is low (to the right; or, where the
  // light comes from the right, sh.dir less than nothing, to the left)
  // (Where he throws a shadow of his own shape, sh.sil, that is laid by drawSprite, sprShadow, and here there is only
  // what is dark under his feet; a man lying flat has the whole pool still.)
  const sh = o.shadow || { len: 0, a: 0.2 };
  if (sh.a > 0 && !sh.air) {                  // (off the ground, sh.air, what is dark under him is left on the sand: drawFighter)
    const own = !!sh.sil && !o.solid && !o.plain && !(o.down && !o.falling), len = own ? 0 : sh.len;
    const sc = `rgba(0,0,0,${own ? (sh.a * 0.7).toFixed(3) : sh.a})`, lf = sh.dir < 0 ? len : 0;
    sprPut(X - 9 - lf, Y - 2, 18 + len, 3, sc, 0); sprPut(X - 6 - lf, Y + 1, 12 + len, 1, sc, 0);
    sprPut(X - 5, Y - 1, 10, 2, `rgba(0,0,0,${(sh.a * 0.9).toFixed(3)})`, 0);      // darkest right under his feet
    if (len) { sprPut(sh.dir < 0 ? X - 7 - len : X - 5, Y - 3, 12 + len, 1, sc, 0); sprPut(sh.dir < 0 ? X - 12 - len : X + 9 + len, Y - 2, 3, 2, sc, 0); }
  }

  // Seen edge on as it falls, the Murmillo's shield still has the two gold wings and the bronze boss.
  const fallenBoard = (x, y, w, h) => {
    P(x, y, w, h, teamD); A(x + 1, y + 1, w - 2, h - 2, team); A(x + 1, y + 1, w - 2, 1, teamL);
    const mid = x + w / 2, row = y + h / 2;
    if (h > 8) {
      A(x + w - 1, y, 1, h, bz.d); A(x + w - 1, y, 1, 3, bz.l);
      for (const d of [-1, 1]) A(mid - 2, row + d * h / 3, 4, 1, gold);
    } else {
      A(x, y + 1, 1, h - 2, bz.d); A(x + w - 1, y + 1, 1, h - 2, bz.l);
      for (const i of [x + 2, x + w - 3]) A(i, row - 1, 1, 2, gold);
    }
    A(mid - 1.5, row - 1, 3, 2, bz.m); A(mid - 1.5, row - 1, 1, 1, bz.l);
  };
  const fallenGladius = x => {
    P(x - 2, -1, 2, 1, hilt); P(x, -3, 2, 3, hilt); A(x, -3, 1, 1, blade);
    P(x + 2, -2, 6, 2, bladeD); A(x + 2, -2, 6, 1, blade); P(x + 8, -1, 2, 1, blade);
  };

  // A Thraex drops the little shield on its long edge. The hook of his sica digs into the sand.
  const fallenParma = (x, y, w, h) => {
    P(x, y, w, h, bz.d); A(x, y, w, 1, bz.m); A(x + w - 3, y, 3, 1, bz.l);
    A(x + 1, y + 1, w - 2, h - 2, team); A(x + w - 2, y + 1, 1, h - 2, teamL);
    const mid = x + w / 2, row = y + h / 2;
    if (h > 6) { A(mid - 1, y + 1, 2, 1, gold); A(mid - 1, y + h - 2, 2, 1, gold); }
    else { A(x + 1, row - 1, 1, 1, gold); A(x + w - 2, row - 1, 1, 1, gold); }
    A(mid - 1, row - 1, 2, 2, bz.m); A(mid, row - 1, 1, 1, '#fff0b0');
  };
  const fallenSica = x => {
    P(x - 2, -2, 3, 1, hilt); P(x + 1, -4, 1, 4, hilt); A(x + 1, -4, 1, 1, blade);
    P(x + 2, -4, 4, 2, bladeD); A(x + 2, -4, 4, 1, blade);
    P(x + 6, -3, 2, 2, bladeD); A(x + 7, -3, 1, 1, blade); P(x + 8, -2, 1, 2, blade);
  };

  // The small bronze shield tips back as it falls. Its painted ring and boss show above the rim.
  const fallenRound = (x, y, h) => {
    const step = h > 6 ? 2 : 1;
    P(x - 3, y - h / 2, 6, h, bz.d);
    if (step === 2) P(x - 4, y - h / 2 + 1, 8, h - 2, bz.m);
    P(x - 5, y - h / 2 + step, 10, h - 2 * step, bz.m);
    A(x - 3, y - h / 2, 6, 1, bz.l); A(x - 5, y - h / 2 + step, 2, 1, bz.l);
    const band = q(h / 2);
    A(x - 3, y - band / 2, 6, band, teamD); A(x - 2, y - band / 2, 4, band, team);
    A(x - 1, y - 1, 2, 2, bz.m); A(x - 1, y - 1, 1, 1, '#fff0b0');
  };
  // A leaf with a raised rib, a socket bound in the metal of its trim and a shoe on the other end of the shaft.
  const spear = (x, y, vx, vy, slide) => {
    const bx = x + vx * (10 + slide), by = y + vy * (10 + slide), tip = [bx + 6 * vx, by + 6 * vy];
    limb(bx - vx * 25, by - vy * 25, bx, by, 1, wood, null, undefined, 0, 1, { marks: [[0.04, hilt], [0.94, hilt]] });
    limb(bx, by, bx + vx * 3, by + vy * 3, 3, bladeD, blade, 1, 0, 0);
    limb(bx + vx * 3, by + vy * 3, bx + vx * 5, by + vy * 5, 2, blade, bladeD, -1, 0, 0);
    limb(bx + vx * 5, by + vy * 5, tip[0], tip[1], 1, blade, null, undefined, 0, 1, { marks: [[0.65, '#ffffff']] });
    return tip;
  };
  // The middle tooth stands a dot beyond the other two. The same fork turns in his hand and lies on the sand.
  const trident = (x, y, vx, vy, slide) => {
    const bx = x + vx * (11 + slide), by = y + vy * (11 + slide), tip = [bx + 5 * vx, by + 5 * vy];
    limb(bx - 20 * vx, by - 20 * vy, bx, by, 1, wood, null, undefined, 0, 1, { marks: [[0.03, hilt], [0.92, hilt]] });
    limb(bx - vy * 3, by + vx * 3, bx + vy * 3, by - vx * 3, 1, bladeD, null, undefined, 0, 1);
    for (const i of [-3, 3]) {
      const tx = bx - vy * i, ty = by + vx * i;
      limb(tx, ty, tx + vx * 4, ty + vy * 4, 1, blade, null, undefined, 0, 1);
    }
    limb(bx - vx, by - vy, bx + vx * 3, by + vy * 3, 2, blade, bladeD, -1, 0, 0, { marks: [[0.13, hilt]] });
    limb(bx + vx * 3, by + vy * 3, tip[0], tip[1], 1, blade, null, undefined, 0, 1, { marks: [[0.62, '#ffffff']] });
    return tip;
  };
  // A fold of the casting net. The knots and leads are those of the net in the air.
  const netOut = o.netOut || (o.abil && o.abil.k === 'throw');
  const netFold = (x, y, swing, rows) => {
    P(x - 1, y, 3, 2, NET_RIM); A(x, y, 1, 2, '#978665');
    for (let i = 0; i < rows; i++) {
      const dx = x - swing * i / 2, dy = y + 2 + i * 4;
      P(dx - 1, dy, 1, 1, '#ab9872'); P(dx + 1, dy, 1, 1, NET_RIM);
      P(dx - 2, dy + 1, 1, 1, NET_RIM); P(dx, dy + 1, 1, 1, NET_KNOT); P(dx + 2, dy + 1, 1, 1, NET_RIM);
      P(dx - 1, dy + 2, 1, 1, NET_RIM); P(dx + 1, dy + 2, 1, 1, '#ab9872');
      P(dx - 2, dy + 3, 5, 1, NET_RIM); A(dx, dy + 3, 1, 1, NET_KNOT);
    }
    const lx = x - swing, ly = y + 2 + rows * 4;
    P(lx - 2, ly, 5, 1, '#ab9872'); P(lx - 2, ly + 1, 1, 2, NET_LEAD); P(lx + 2, ly + 1, 1, 2, NET_LEAD);
    P(lx, ly + 1, 1, 3, NET_LEAD); A(lx, ly + 1, 1, 1, NET_KNOT);
  };
  const fallenNet = () => {
    if (netOut) return;
    P(-16, -7, 10, 3, NET_EDGE); P(-14, -8, 6, 1, NET_RIM);
    for (let x = -15; x <= -7; x += 2) {
      A(x, -7, 1, 1, NET_RIM); A(x - 1, -6, 1, 1, NET_KNOT); A(x, -5, 1, 1, NET_RIM);
    }
    for (let i = 0; i < 5; i++) P(-17 + 2.5 * i, i & 1 ? -7 : -5, 2, 2, NET_LEAD);
  };

  const fallenTwins = spread => {
    sword(-7 - 6 * spread, -3 - 4 * spread, 180, true);
    sword(7 + 10 * spread, -2, 0, true);
  };

  // ---- lying on the sand ----
  // He has pitched forward and lies on his front, his head the way he was going and turned on its cheek, his shield
  // behind him and what he held before him. (o.settle: he has only now come down, and is not yet still: one, falling
  // to nothing: so he stirs who is struck where he lies)
  if (o.down && !o.falling) {
    // (o.pitch: he is coming down onto it from his knees, one falling to nothing. His knees are on the sand already and
    // the rest of him comes down about them, his head from as high as it was when he sagged, faster as it comes, and
    // his hand goes out to the sand before him; he strikes it, is thrown up a little, and lies. Each part of him is cut
    // into columns, each as far up as he is at that place; his head comes down whole.)
    const up = o.settle ? 1.5 * o.settle * o.settle : 0, pa = o.pitch ? 1 - clamp(o.pitch, 0, 1) : 1;
    const rise = pa < FALL_CONTACT ? 1 - (pa / FALL_CONTACT) ** 2 : pa < 1 ? 0.09 * Math.sin(Math.PI * (pa - FALL_CONTACT) / (1 - FALL_CONTACT)) : 0, fwd = pa < FALL_CONTACT ? 4 * rise : 0;
    const upAt = x => up + 15 * rise * clamp((x + 9) / 26, 0, 1);
    const cols = (B, x, y, w, h, col) => {
      if (!rise) return B(x, y - up, w, h, col);
      let i0 = 0, u0 = q(upAt(x + 0.5));
      for (let i = 1; i <= w; i++) { const u = i < w ? q(upAt(x + i + 0.5)) : NaN; if (u !== u0) { B(x + i0 + fwd, y - u0, i - i0, h, col); i0 = i; u0 = u; } }
    };
    const F = (x, y, w, h, col) => cols(P, x, y, w, h, col), Fa = (x, y, w, h, col) => cols(A, x, y, w, h, col), hu = q(upAt(15));
    if (cls === 'retiarius') fallenNet();
    if (c.shield) {
      if (cls === 'murmillo') fallenBoard(-18, -9, 11, 4);
      else if (cls === 'thraex') fallenParma(-18, -8, 8, 4);
      else fallenRound(-14, -6, 4);
    }
    F(-19, -5, 9, 2, skinD);                                                                 // the leg beyond, a little drawn up
    F(-18, -4, 10, 3, skin); Fa(-18, -2, 10, 1, skinD);
    if (gFront) F(-19, -5, 5, 1, mLegs.d);
    if (gBack) { F(-18, -4, 6, 3, mLegs.m); Fa(-18, -4, 6, 1, mLegs.l); Fa(-18, -2, 6, 1, mLegs.d); }
    F(-21, -4, 3, 3, leather); Fa(-21, -4, 1, 3, sole);                                      // his foot, the sole of it showing
    F(-9, -6, 6, 5, cloth); Fa(-9, -2, 6, 1, clothD); Fa(-7, -6, 1, 4, clothD);
    // Only after the verdict can he be seen drawing breath. His shoulder rises, his cheek stays on the sand.
    const air = o.spared && !rise && !up ? Math.round(1 + Math.sin((o.clock || 0) * 3.6)) : 0;
    F(-3, -8, 11, 7, T ? T.m : skin); F(-1, -9 - air, 8, 1 + air, T ? T.m : skin);
    Fa(-3, -2, 11, 1, T ? T.d : skinD); Fa(0, -9 - air, 6, 1, T ? T.l : skinL);
    if (T) {
      Fa(-2, -8, 1, 6, T.t); Fa(7, -8, 1, 5, T.t);
      if (grade(mChest) > 1) { Fa(0, -8, 1, 6, T.d); Fa(2, -8, 1, 6, T.d); Fa(3, -6, 3, 1, T.l); }
      else Fa(3, -8, 1, 6, leather);
      if (T === BOG_IRON) { Fa(4, -6, 1, 1, T.p); Fa(5, -4, 1, 1, T.p); }
    }
    else { Fa(1, -6, 5, 1, skinD); Fa(4, -8, 1, 6, leather); }                               // (the strap of his baldric across it)
    if (girdle) {
      Fa(-3, -8, 4, 7, girdle.m); Fa(0, -8, 1, 7, girdle.b); Fa(-2, -8, 1, 7, girdle.d);
      Fa(-2, -5, 2, 2, girdle.t); Fa(-1, -5, 2, 1, girdle.q); Fa(0, -7, 1, 2, girdle.h);
    }
    F(-4, -8, 2, 7, team); Fa(-4, -3, 2, 1, teamD); Fa(-4, -7, 1, 1, gold); Fa(-4, -5, 1, 1, gold);
    if (mSh && cls !== 'retiarius') { F(4, -10 - air, 4, 3 + air, mSh.m); Fa(4, -10 - air, 4, 1, mSh.l); Fa(4, -8, 4, 1, mSh.d); }
    if (o.hurt) {
      Fa(0, -7, 2, 1, '#a3261b'); Fa(1, -6, 2, 1, '#7a1a12');
      if (o.hurt >= 2) { Fa(3, -5, 3, 2, '#a3261b'); Fa(5, -3, 1, 2, '#7a1a12'); }
      if (o.hurt >= 3) { Fa(5, -8, 2, 2, '#a3261b'); Fa(6, -6, 1, 3, '#7a1a12'); }
    }
    if (rise) { L(6 + fwd, -3 - upAt(6), 14 + fwd, -1 - upAt(14) * 0.25, 2, arm); P(14 + fwd, -2 - upAt(14) * 0.25, 2, 2, skin); }      // (his arm out to the sand)
    else if (o.dead) {
      L(6, -3, 10, 0, 3, arm); L(10, 0, 16, 1, 2, skinD); F(16, 0, 3, 2, skin); F(19, 1, 2, 1, skinD);
      Fa(16, 0, 2, 1, skinL);
    } else { L(6, -3, 13, -1, 2, arm); F(13, -2, 2, 2, skin); }
    head((x, y, w, h, col, on) => { inked = on ? 0 : 1; P(x + 11 + fwd, y + 28 - (rise ? hu : up), w, h, col); inked = 1; }, true, 0);
    if (o.dead && !rise) { Fa(13, -3, 2, 1, '#a3261b'); Fa(13, -2, 1, 1, '#7a1a12'); }
    if (c.weapon === 'trident') trident(6, -3, 1, 0, 0);
    else if (c.weapon === 'spear') spear(7, -1, 1, 0, 0);
    else if (cls === 'murmillo') fallenGladius(14);
    else if (cls === 'thraex') fallenSica(15);
    else fallenTwins(1);
    return;
  }

  // ---- his pose, and the parts of him it moves ----
  const p = o.pose || sprPose(o);
  const kneel = !!(o.yielded || o.falling), bare = kneel && (!!o.yielded || o.fallP === undefined || o.fallP > 0.3);      // (bare: what he held lies on the sand)
  const landed = !kneel && !o.cheer && !o.windup && (o.atkU !== undefined ? o.atkU < 0.14 : o.atkAnim > 0.55), left = cls === 'dimachaerus' && swingOf(cls, o.swing, o.swingK) === SWING.left;      // (landed: his blow has only now stopped; left: it was his other blade)
  const pvx = p.px, pvy = p.py - (p.lift || 0), by = pvy + p.bob;      // his hips; and how far his trunk is down
  const leanAt = y => p.lean * clamp((-16 - y) / 12, 0, 1.5), tiltAt = y => p.ht * clamp((-30 - y) / 7, -0.2, 1.3);
  // A part of him that leans: cut into rows, each set over by as much as he leans at that height.
  const rows = (x, y, w, h, col, ox, oy, at) => {
    let i0 = 0, s0 = q(at(y + 0.5));
    for (let i = 1; i <= h; i++) { const s = i < h ? q(at(y + i + 0.5)) : NaN; if (s !== s0) { P(x + ox + s0, y + i0 + oy, w, i - i0, col); i0 = i; s0 = s; } }
  };
  const U = (x, y, w, h, col) => rows(x, y, w, h, col, pvx, by, leanAt);                           // his trunk
  const hdx = pvx + leanAt(-29.5) + p.hx, hdy = by + p.hy, Hd = (x, y, w, h, col) => rows(x, y, w, h, col, hdx, hdy, tiltAt);      // his head
  // A limb, from one joint to the next, w thick: laid in slices across the way it runs longest, each set where the
  // limb is at that slice, so that it turns by degrees and not a whole step at a time. It is a little thicker
  // across the slices the more it slants, to be as thick as it was. edge: a colour for one pixel along it (eo: how
  // far in from its near side; left out, its far side; less than nothing, the side away from the light, which is
  // its back where it stands and its under side where it lies). c0, c1: it runs on that much further at its
  // beginning and at its end, measured the way the slices are counted (a blade or a shaft, which has no joint to
  // finish it). more: what else is laid on it, and never over its edge: lit, a colour for one pixel along the side
  // the light is on (lo: so far in from that side); marks, bands across it, each [how far along it, 0 to 1, colour]
  // (a strap, the plates of an arm guard).
  function limb(x0, y0, x1, y1, w, col, edge, eo, c0, c1, more) {
    const lap = fine > 1 ? 1 / fine : 0;
    let dx = x1 - x0, dy = y1 - y0; const len = Math.hypot(dx, dy) || 1, up = Math.abs(dy) >= Math.abs(dx), maj = Math.abs(up ? dy : dx);
    if ((c0 || c1) && maj > 0.01) { x0 -= dx / maj * (c0 || 0); y0 -= dy / maj * (c0 || 0); x1 += dx / maj * (c1 || 0); y1 += dy / maj * (c1 || 0); dx = x1 - x0; dy = y1 - y0; }
    const a0 = up ? y0 : x0, a1 = up ? y1 : x1, lo0 = Math.min(a0, a1), hi = Math.max(a0, a1), n = Math.max(1, Math.ceil(hi - lo0 - 0.01));
    const wide = q(Math.min(w * 1.3, w * len / Math.max(0.01, maj))), off = (w >> 1) + (wide - w) / 2;
    const lit = more && more.lit, lo = (more && more.lo) || 0, marks = more && more.marks;
    const es = eo === undefined ? wide - 1 : eo < 0 ? (up ? 0 : wide - 1) : eo, ls = up ? wide - 1 - lo : lo;
    const at = i => { const s = lo0 + i, e = Math.min(s + 1, hi), t = a1 !== a0 ? ((s + e) / 2 - a0) / (a1 - a0) : 0; return q((up ? x0 + dx * t : y0 + dy * t) - off); };
    let j0 = 0, m0 = at(0);
    for (let i = 1; i <= n; i++) {
      const m = i < n ? at(i) : NaN;
      if (m === m0) continue;
      const s = lo0 + j0, e = Math.min(lo0 + i, hi) - s + (i < n ? lap : 0);
      if (up) { P(m0, s, wide, e, col); if (edge) A(m0 + es, s, 1, e, edge); if (lit) A(m0 + ls, s, 1, e, lit); }
      else { P(s, m0, e, wide, col); if (edge) A(s, m0 + es, e, 1, edge); if (lit) A(s, m0 + ls, e, 1, lit); }
      if (marks) for (const mk of marks) {      // (as much of each band as crosses this slice, set where the slice is set and no further than it goes)
        const at0 = q(a0 + (a1 - a0) * mk[0] - 0.5), s0 = q(s), b0 = Math.max(s0, at0), b1 = Math.min(s0 + e, at0 + 1);
        if (b1 > b0) { if (up) A(m0, b0, wide, b1 - b0, mk[1]); else A(b0, m0, b1 - b0, wide, mk[1]); }
      }
      j0 = i; m0 = m;
    }
  }
  const joint = (x, y, w, col) => P(x - (w >> 1), y - (w >> 1), w, w, col);
  // An arm of two parts from a shoulder to where its hand must be, the elbow dropped below the line between them.
  const reachTo = (x0, y0, x1, y1, r, col) => {
    const dx = x1 - x0, dy = y1 - y0, dd = Math.hypot(dx, dy) || 0.01, far = Math.min(dd, r * 2 - 0.001), hh = Math.sqrt(Math.max(0, r * r - far * far / 4)), sg = dx >= 0 ? 1 : -1;
    const ex = x0 + dx / dd * far / 2 - dy / dd * hh * sg, ey = y0 + dy / dd * far / 2 + dx / dd * hh * sg;
    limb(x0, y0, ex, ey, 3, col); limb(ex, ey, x1, y1, 3, col); joint(ex, ey, 3, col);
  };

  // ---- legs ----
  // Thigh and shin, each six long, from his hip to wherever his foot is: the knee is found from the two, and bends
  // forward. Where that would put it under the sand he is down on it, and the shin lies out behind.
  // (The leg beyond is in shade the whole of it. The near one is dark down its back, and a greave on it, which is
  // round, is dark down its back and has the light a little in from its front.)
  const TH = 6, SN = 6, hipY = -13 + pvy, straps = { marks: [[1 / 3, leather], [2 / 3, leather]] }, shine = { lit: mLegs.l, lo: 1 };
  const leg = (hx, ax, ay, back, gr) => {
    const dx = ax - hx, dy = ay - hipY, dd = Math.hypot(dx, dy) || 0.01, far = Math.min(dd, TH + SN - 0.001), hh = Math.sqrt(Math.max(0, TH * TH - far * far / 4));
    let kx = hx + dx / dd * far / 2 + dy / dd * hh, ky = hipY + dy / dd * far / 2 - dx / dd * hh, flat = false;
    if (ky > -2) { ky = -2; kx = hx + Math.sqrt(Math.max(0, TH * TH - (ky - hipY) * (ky - hipY))); ax = kx - SN; ay = -1.5; flat = true; }
    const sk = back ? skinD : skin, se = back ? skinX : skinD;
    joint(kx, ky, 4, sk); limb(hx, hipY, kx, ky, 4, sk, se, -1);
    if (gr) {      // a greave: the shin in metal, and a tall one over the knee as well, with a boss on it
      const sl = Math.hypot(ax - kx, ay - ky) || 1, e = gr === 2 ? 3 : 1, G = mLegs;
      if (gr === 2) { joint(kx, ky, 4, back ? G.d : G.m); if (!back) A(kx - 1, ky - 1, 1, 1, G.l); }
      // The short greave has a rolled lip. The Thraex binds both his tall ones above and below the knee.
      let lip = back ? null : shine;
      if (look.legs && cls === 'murmillo') lip = { marks: [[0.12, G.t]], lit: back ? null : G.l, lo: 1 };
      if (look.legs && cls === 'thraex') lip = { marks: [[0.08, G.t], [0.39, back ? G.m : G.t]], lit: back ? null : G.l, lo: 1 };
      if (look.legs && (cls === 'hoplomachus' || cls === 'dimachaerus')) lip = { marks: [[0.18, G.t]], lit: back ? null : G.l, lo: 1 };
      // The buckle crosses the far greave. The bright ridge on the near one turns with the shin.
      if (look.legs) {
        if (back) lip = { marks: [...(lip && lip.marks || []), [0.74, leatherL]] };
        else lip = { ...lip, lo: ax > kx ? 2 : 1 };
      }
      limb(kx - (ax - kx) / sl * e, ky - (ay - ky) / sl * e, ax, ay, 4, back ? G.d : G.m, back ? null : G.d, -1, 0, 0, lip);
    } else limb(kx, ky, ax, ay, 4, sk, se, -1, 0, 0, straps);      // (bare, with the straps of his sandal across it)
    if (flat) P(ax - 2, ay - 1.5, 2, 3, leather);
    else if (o.moving && ay + up <= -2.5 && ax < hx) {      // the toe trails below the lifted heel
      P(ax - 2, ay - 1, 3, 2, leather); P(ax - 2, ay, 3, 1, sole);
      P(ax + 1, ay, 3, 2, leather); P(ax + 1, ay + 1, 3, 1, sole); if (!back) A(ax + 1, ay, 2, 1, leatherL);
    } else { P(ax - 2, ay - 1, 5, 2, leather); P(ax - 2, ay, 6, 1, sole); if (!back) A(ax + 1, ay - 1, 2, 1, leatherL); }
    return [kx, ky];
  };
  const up = p.lift || 0;      // (off the ground, his feet come up with the rest of him)
  // He stands with his shield side to his man, and it is his other side that is seen: so the leg he leads with is
  // the far one, darker and behind, and the near one, on the side of his sword arm, is the one he has back. (They
  // were the other way about: his near leg led under a near arm that was drawn back, and he was twisted at the waist.)
  const knee = leg(pvx + 2, p.ffx + 2, -1 - p.ffy - up, true, gFront);
  leg(pvx - 2, p.bfx - 2, -1 - p.bfy - up, false, gBack);
  // ---- his arms: where they are, and what is in them ----
  // Each from its shoulder: the upper arm at its turn, the forearm at its own from the elbow, and what the hand holds
  // at a turn of its own again.
  const long = c.weapon === 'spear' || c.weapon === 'trident';
  const s1x = pvx - 1 + leanAt(-26), s2x = pvx + 2 + leanAt(-26), sy0 = by - 26;
  const e1x = s1x + Math.cos(p.a1 * RAD) * p.r1, e1y = sy0 + Math.sin(p.a1 * RAD) * p.r1, hx = e1x + Math.cos(p.a2 * RAD) * p.r2, hy = e1y + Math.sin(p.a2 * RAD) * p.r2;
  const e2x = s2x + Math.cos(p.b1 * RAD) * p.q1, e2y = sy0 + Math.sin(p.b1 * RAD) * p.q1, gx = e2x + Math.cos(p.b2 * RAD) * p.q2, gy = e2y + Math.sin(p.b2 * RAD) * p.q2;
  // The thumb goes round with the grip. The knuckles catch the light on the near hand.
  const hand = (x, y, turn, far) => {
    P(x - 1, y - 1, 3, 3, far ? skinD : skin);
    if (!far) A(x - 1, y + 1, 3, 1, skinD);
    if (turn === undefined) return;
    const dx = Math.round(Math.cos(turn * RAD)), dy = Math.round(Math.sin(turn * RAD));
    A(x + dx, y + dy, 1, 1, far ? skin : skinL);
    if (!far) A(x - 1, y - 1, 2, 1, skinL);
  };
  // An arm from its shoulder to its hand, in what it wears: dark along one edge, so that it is seen where it lies
  // across his own body, and with the hoops of its guard across it if it has one.
  // The quarry-master's broad iron band has the cutters' mark across it.
  let hoops = null;
  if (mArms && quarryBracers(g)) hoops = { marks: [[0.3, mArms.d], [0.7, QUARRY_RED]] };
  else if (mArms) hoops = { marks: [[0.3, mArms.m], [0.7, mArms.m]] };      // the plates of a guard, one over the next
  else if (manica) hoops = { marks: [[0.5, armD]] };      // the turns of the linen
  // Leather binds the plates down the forearm. Light catches the elbow as he raises his hand.
  const armOf = (sx, sy, ex, ey, wx, wy) => {
    joint(sx, sy, 3, arm); joint(ex, ey, 3, arm); limb(sx, sy, ex, ey, 3, arm, armD, undefined, 0, 0, hoops); limb(ex, ey, wx, wy, 3, arm, mArms ? leather : armD, undefined, 0, 0, hoops);
    if (mArms) {
      A(ex - 1, ey - 1, 2, 2, wy < ey ? mArms.l : mArms.m); A(sx - 1, sy - 1, 2, 1, mArms.l);
      if (cls === 'murmillo') { A(sx - 1, sy, 3, 1, mArms.t); A(ex, ey, 1, 1, mArms.d); }
      if (cls === 'thraex') { A(sx - 1, sy, 3, 1, mArms.t); A(ex - 1, ey, 2, 1, mArms.t); }
      if (cls === 'retiarius') { A(ex - 1, ey, 2, 1, mArms.t); }
      if (cls === 'hoplomachus') { A(sx - 1, sy, 2, 1, mArms.t); A(ex, ey, 1, 1, mArms.t); }
      if (cls === 'dimachaerus') { A(sx - 1, sy, 1, 1, mArms.t); A(ex - 1, ey, 2, 1, mArms.t); }
    }
    else if (manica) A(ex - 1, ey - 1, 3, 1, armD);
  };
  // A sword points out of the hand that holds it. Both of a Dimachaerus's are short, with narrow guards.
  function sword(x, y, turn, loose) {
    const hook = c.weapon === 'sica', twin = c.weapon === 'twin', len = hook ? 5 : twin ? 7 : 9;
    const vx = Math.cos(turn * RAD), vy = Math.sin(turn * RAD);
    let tx = x + vx * len, ty = y + vy * len;
    const glint = grand(mWep) ? ((o.clock || 0) * 0.55 + seed * 0.13) % 1 : 1;      // a glint runs up a fine blade
    const shine = glint < 0.22 ? { marks: [[0.34 + 0.41 * glint / 0.22, '#ffffff']] } : null;
    const point = { marks: [[twin ? 0.8 : 0.62, '#ffffff']] };
    if (hook) {
      // The sica turns in two steps. Its narrow point curls towards the inside of the blow.
      const bx = tx + vx * 2 - vy * 0.6, by = ty + vy * 2 + vx * 0.6;
      limb(x + vx, y + vy, tx, ty, 2, blade, bladeD, -1, 0, 1, shine);
      limb(tx, ty, bx, by, 2, blade, bladeD, -1, 0, 1.2);
      tx += (vx * 0.64 - vy * 0.77) * 4; ty += (vx * 0.77 + vy * 0.64) * 4;
      limb(bx, by, tx, ty, 1, blade, null, undefined, 0, 1, point);
    } else {
      // The straight edges meet in a point.
      const taper = twin ? 2.3 : 2, bx = tx - vx * taper, by = ty - vy * taper;
      limb(x + vx, y + vy, bx, by, 2, blade, bladeD, -1, 0, 1, shine);
      limb(bx, by, tx, ty, 1, blade, null, undefined, 0, 1, point);
    }
    // The guard sits just beyond his knuckles. The grip shows between it and the pommel as he lets go.
    const guard = hook ? 2 : 2.3, gx = x + guard * vx, gy = y + guard * vy;
    if (loose) limb(x - vx * 2.4, y - vy * 2.4, gx, gy, 1, leather);
    if (hook || twin) limb(gx + vy * 2, gy - vx * 2, gx - vy * 2, gy + vx * 2, 1, hilt, null, undefined, 0, 0, { marks: [[0.14, blade]] });
    else limb(gx + vy * 2, gy - vx * 2, gx - vy * 2, gy + vx * 2, 2, hilt, mWep.d, -1, 0, 0, { marks: [[0.14, blade], [0.86, bladeD]] });
    P(x - vx * 2.4 - 1, y - vy * 2.4 - 1, 2, 2, hilt);
    if (twin) A(x - vx * 2.4 - 1, y - vy * 2.4 - 1, 1, 1, blade);
    return [tx, ty];
  }
  // ---- the arm beyond, and what is in it ----
  // He is seen from his sword side, so his other arm is the far one: it comes from behind his trunk, which is painted
  // over it, and is in the shade the whole of it, as the leg beyond is. Only where it reaches out past him is it seen.
  // (It was painted after his trunk, and both his arms came out of the side of him that is seen.) What it holds goes
  // with it: the arm to his shield (the shield itself hangs out in front of him, and is painted after his trunk), the
  // net, the second blade, and his hand raised empty if he asks for his life.
  const armB = hexShade(arm, 0.76), sbx = pvx + leanAt(-22) * 0.7 + p.sx, sby = by + p.sy;      // (sbx, sby: where his shield hangs from)
  const dk = o.falling && o.fallP !== undefined ? clamp((o.fallP - 0.3) / 0.3, 0, 1) : 1;
  if (bare || o.unarmed) {
    if (bare && cls === 'retiarius' && !netOut) {
      if (dk < 1) {
        const rows = Math.round(2 * (1 - dk)), y = gy + 1 + (-9 - gy) * dk * dk;
        netFold(gx + 1 + (-12 - gx) * dk, Math.min(y, -5 - rows * 4), p.flap + dk, rows);
      } else fallenNet();
    }
    limb(s2x, sy0, e2x, e2y, 3, armB); joint(s2x, sy0, 3, armB);
    if (o.yielded && !o.falling && !o.spared) {
      limb(e2x, e2y, gx, gy, 2, skinD); hand(gx, gy, undefined, true);
      P(gx, gy - 5, 1, 4, skin); A(gx, gy - 5, 1, 1, skinL); A(gx - 1, gy - 1, 2, 1, skin);
    }
    else { limb(e2x, e2y, gx, gy, 3, armB); joint(e2x, e2y, 3, armB); P(gx - 1, gy - 1, 2, 2, skinD); }
  } else if (c.shield) reachTo(s2x, sy0, sbx + 6.5, sby - 21.5, 4.2, skinD);
  else {
    const t2 = cls === 'retiarius' ? null : sword(gx, gy, p.bv);
    limb(s2x, sy0, e2x, e2y, 3, armB); limb(e2x, e2y, gx, gy, 3, armB); joint(s2x, sy0, 3, armB); joint(e2x, e2y, 3, armB); hand(gx, gy, t2 ? p.bv : undefined, true);
    if (t2 && mArms) { A(e2x - 1, e2y - 1, 2, 1, mArms.t); A(gx - 1, gy + 1, 3, 1, leather); }
    if (t2 && landed && left) A(t2[0] + 1, t2[1] - 3, 1, 7, 'rgba(255,255,255,.8)');
    if (!t2 && !netOut) netFold(gx + 1, gy + 1, p.flap, 2);
  }

  // ---- hips and belt ----
  P(pvx - 5, pvy - 17, 10, 5, cloth); A(pvx - 5, pvy - 13, 10, 1, clothD);
  // His side's colours hang from the belt, clear of the arm even as it comes across him.
  A(pvx - 5, pvy - 16, 3, 4, teamD); A(pvx - 4, pvy - 16, 2, 3, team);
  if (pvy < 5) { P(pvx + 1 + p.flap, pvy - 12, 3, 3, cloth); P(pvx + 1 + p.flap, pvy - 9, 3, 1, clothD); }
  U(-5, -18, 10, 2, team);
  inked = 0; U(-5, -17, 10, 1, teamD); U(-3, -18, 1, 1, gold); U(0, -18, 1, 1, gold); U(3, -18, 1, 1, gold); inked = 1;

  // ---- his trunk: broad at the shoulder and across the chest, and narrower at the waist ----
  U(-5, -28, 10, 5, T ? T.m : skin); U(-4, -23, 8, 5, T ? T.m : skin);
  inked = 0;
  if (!T) {
    U(-5, -28, 2, 5, skinD); U(-4, -23, 1, 5, skinD);                                                   // the shade down his back
    U(-2, -24, 6, 1, skinD); U(1, -22, 1, 1, skinD); U(1, -20, 1, 1, skinD); U(3, -27, 1, 3, skinL);    // his chest and his belly, and the light on them
    for (let i = 0; i <= 8; i++) U(Math.round(-4 + 7 * i / 8), -27 + i, 1, 1, leather);                 // the strap of his baldric, and its stud
    U(0, -23, 1, 1, gold);
    if (girdle) {
      // The bark is wound round his waist, with the leaf over the two turns of silver.
      U(-4, -22, 8, 4, girdle.m); U(-4, -22, 8, 1, girdle.b); U(-4, -19, 8, 1, girdle.d);
      U(-2, -21, 1, 2, girdle.c); U(0, -22, 3, 1, girdle.h); U(2, -22, 2, 3, girdle.t);
      U(2, -23, 1, 2, girdle.q); U(1, -21, 2, 1, girdle.q); U(2, -20, 1, 1, girdle.h);
    }
  } else {
    // A cuirass, shaped to him: dark down its back and under the breast, the light on the breast of it, and its
    // hem in its trim. Scrap is buckled on with straps; an officer's has a boss on the breast.
    U(-5, -28, 2, 5, T.d); U(-4, -23, 1, 5, T.d); U(-2, -24, 6, 1, T.d);
    // The collar dips under his throat. The lames below the breast catch the light at the front.
    U(-1, -28, 2, 1, T.t); U(1, -27, 2, 1, T.t); U(3, -28, 2, 1, T.t);
    U(-4, -19, 8, 1, T.t);
    if (grade(mChest) <= 1) { U(3, -27, 1, 2, T.l); U(-2, -28, 1, 4, leather); U(2, -28, 1, 4, leather); }
    else {
      U(3, -24, 2, 1, T.t); U(-3, -22, 6, 1, T.d); U(-3, -20, 6, 1, T.d);
      U(3, -27, 1, 3, T.l); U(1, -23, 2, 1, T.l); U(1, -21, 2, 1, T.l);
    }
    if (T === BOG_IRON) { U(0, -26, 2, 1, T.p); U(0, -25, 1, 1, T.l); U(2, -23, 1, 1, T.p); }
    if (grand(mChest)) { U(0, -26, 2, 2, T.t); U(0, -26, 1, 1, T.l); }
  }
  inked = 1;
  if (mSh && cls !== 'retiarius') {      // a plate on his shoulder (a retiarius has his tall one, further on)
    U(-6, -29, 5, 3, mSh.m); if (grand(mSh)) U(-5, -30, 3, 1, mSh.l);
    inked = 0; U(-6, -29, 5, 1, mSh.l); U(-6, -27, 5, 1, mSh.d); if (grade(mSh) >= 2) U(-4, -28, 1, 1, mSh.t); inked = 1;      // (the light on it, its under edge, and a stud of its trim)
  }
  U(-1, -29, 3, 1, skinD);
  // ---- wounds: the worse he is hurt, the more of it shows ----
  inked = 0;
  if (o.hurt) {
    const bl = '#a3261b', blD = '#7a1a12';
    U(-2, -26, 2, 1, bl); U(-1, -25, 2, 1, blD); U(0, -24, 2, 1, bl); U(0, -23, 1, 2, blD);
    if (o.hurt >= 2) { U(-4, -22, 3, 2, bl); U(-3, -20, 1, 2, blD); U(1, -27, 2, 1, bl); }
    if (o.hurt >= 3) { U(-2, -27, 4, 1, bl); U(2, -21, 2, 3, bl); P(pvx - 1, pvy - 16, 3, 2, blD); if (!kneel) P((pvx + 2 + knee[0]) / 2 - 1, (hipY + knee[1]) / 2 - 1, 2, 3, bl); }
  }
  if (o.armWound) { U(-5, -27, 2, 3, '#a3261b'); U(-5, -24, 1, 1, '#7a1a12'); U(-4, -23, 1, 1, '#7a1a12'); }      // (it runs down his side, which is narrower at the waist)
  if (o.hamstrung && !kneel) { P(knee[0] - 2, knee[1] - 2, 3, 2, '#a3261b'); P(knee[0] - 1, knee[1], 1, 3, '#7a1a12'); }
  inked = 1;

  // ---- head ----
  head((x, y, w, h, col, on) => { inked = on ? 0 : 1; Hd(x, y, w, h, col); inked = 1; }, o.asleep || o.dazed || o.falling || (o.yielded && o.spared), p.sway);
  if (o.hurt >= 2 && !helmed) {
    inked = 0; Hd(1, -33, 2, 1, '#a3261b'); if (o.hurt >= 3) Hd(1, -32, 1, 2, '#7a1a12'); inked = 1;
  }

  // The high plate stands beside his cheek and flares over his shoulder. He still wears it on his knees.
  const galerus = () => {
    const S = mSh || bz;
    U(-8, -35, 5, 1, S.l); U(-8, -34, 4, 4, S.m); U(-8, -30, 5, 2, S.m); U(-9, -28, 6, 3, S.m);
    inked = 0;
    U(-8, -34, 1, 4, S.l); U(-5, -34, 1, 3, S.d); U(-7, -34, 2, 1, S.d);
    U(-4, -28, 1, 3, S.d); U(-9, -28, 4, 1, S.l);
    U(-8, -26, 1, 1, S.d); U(-5, -26, 1, 1, S.d);
    if (mSh) { U(-7, -32, 2, 1, S.t); U(-6, -31, 1, 1, S.t); U(-8, -27, 4, 1, S.t); }
    inked = 1;
  };

  // ---- his near arm, and what is in it ----
  // In the yard a man can put his weapons away. Whatever he picks up goes with
  // his hand, in his own light and shadow, under the same dark line.
  if (o.unarmed) {
    armOf(s1x, sy0, e1x, e1y, hx, hy);
    if (o.handItem) o.handItem(P, A, hx, hy);
    hand(hx, hy);
    return;
  }
  if (bare) {
    // what he held is on the sand, and his hands are empty: one hanging, and one raised if he asks for his life
    // (A man going down has only now let go of it, dk: the blade drops from his hand to lie in front of him, and his
    // shield is off his arm and over behind him.)
    if (cls === 'murmillo' || cls === 'thraex') {
      // He lets go in mid-fall. Both pieces come to rest where they will lie when he pitches forward.
      if (dk < 1) {
        const hook = cls === 'thraex', arc = Math.sin(Math.PI * dk);
        const wx = hx + ((hook ? 15 : 13) - hx) * dk, wy = hy + ((hook ? -3 : -1) - hy) * dk * dk;
        sword(wx, hook ? wy - 2 * arc : wy, p.av + poseTurn(-p.av) * dk, true);
        const w = q(hook ? 6 + 2 * dk : 8 + 3 * dk), h = q(hook ? 10 - 6 * dk : 19 - 15 * dk);
        const cx0 = sbx + 7, cy0 = sby - (hook ? 22 : 19.5);
        const cx = cx0 + ((hook ? -14 : -12.5) - cx0) * dk, cy = cy0 + ((hook ? -6 : -7) - cy0) * dk * dk - 5 * arc;
        const board = hook ? fallenParma : fallenBoard;
        board(cx - w / 2, cy - h / 2, w, h);
      } else if (cls === 'thraex') {
        fallenSica(o.falling ? 15 : 6); fallenParma(-18, o.falling ? -8 : -4, 8, 4);
      } else {
        fallenGladius(o.falling ? 14 : 6); fallenBoard(-18, o.falling ? -9 : -4, 11, 4);
      }
    } else if (dk < 1) {
      const turn = p.av + poseTurn(-p.av) * dk, vx = Math.cos(turn * RAD), vy = Math.sin(turn * RAD), slide = p.wl * (1 - dk);
      if (c.weapon === 'trident') {
        // The low tooth touches first. The shaft turns down about it to lie flat.
        const low = (16 + slide) * vy + 3 * Math.abs(vx);
        trident(hx + (6 - hx) * dk, Math.min(hy + (-3 - hy) * dk * dk, -low), vx, vy, slide);
      } else if (c.weapon === 'spear') {
        // He lets the long shaft slide down until the point rests on the sand.
        const low = Math.max((16 + slide) * vy, (slide - 15) * vy);
        spear(hx + (7 - hx) * dk, Math.min(hy + (-1 - hy) * dk * dk, -1 - low), vx, vy, slide);
        const cx = sbx + 7, cy = sby - 22;
        fallenRound(cx + (-14 - cx) * dk, cy + (-6 - cy) * dk * dk - 5 * Math.sin(Math.PI * dk), q(10 - 6 * dk));
      } else {
        // One sword spins behind him. The other falls where his hand will strike the sand.
        const arc = Math.sin(Math.PI * dk);
        sword(gx + (-13 - gx) * dk, gy + (-7 - gy) * dk * dk - 6 * arc, p.bv + poseTurn(180 - p.bv) * dk, true);
        sword(hx + (17 - hx) * dk, hy + (-2 - hy) * dk * dk - 2 * arc, turn, true);
      }
    } else {
      if (c.weapon === 'trident') trident(6, -3, 1, 0, 0);
      else if (c.weapon === 'spear') { spear(7, -1, 1, 0, 0); fallenRound(-14, o.falling ? -6 : -2, 4); }
      else fallenTwins(o.falling ? 1 : 0);
    }
    limb(s1x, sy0, e1x, e1y, 3, arm); limb(e1x, e1y, hx, hy, 3, arm); joint(s1x, sy0, 3, arm); joint(e1x, e1y, 3, arm); P(hx - 1, hy - 1, 2, 2, skin);
    if (cls === 'retiarius') galerus();
    return;
  }
  // ---- his shield ----
  if (c.shield) {
    // The shield hangs on his other arm, the far one, out in front of him: it goes with his trunk and a little with his
    // lean, and is put out, lifted, dropped and tipped by his pose. The arm behind it is seen where the shield leaves
    // it bare. His sword arm is the near one, and is drawn after it: a blow passes in front of his own shield.
    // (Its face is his side's colour, lit down the edge it leads with, and its rim and its boss are bronze: the tall
    // curved one of the murmillo with its corners rounded, the small one of the thraex, and the round bronze one
    // of the hoplomachus with his colour at the middle of it.)
    // The round shield turns about its centre without changing its outline.
    // Keep the long boards in whole steps so one tilt does not split every stripe into nineteen pieces.
    const tipAt = y => cls === 'hoplomachus' ? p.st / 9 : Math.round(p.st * (-21 - y) / 9);
    if (o.meet) { o.meet.x = sbx + 10 + tipAt(-22); o.meet.y = sby - 22; }
    const Sd = (x, y, w, h, col) => rows(x, y, w, h, col, sbx, sby, tipAt);
    if (cls === 'murmillo') {
      // A curved board bound in bronze. Its near edge turns into shade and the far one catches the sun.
      Sd(4, -29, 6, 19, bz.d); Sd(3, -28, 8, 17, teamD);
      inked = 0;
      Sd(5, -28, 5, 17, team); Sd(9, -28, 1, 17, teamL); Sd(10, -28, 1, 17, bz.d);
      Sd(4, -29, 6, 1, bz.m); Sd(6, -29, 4, 1, bz.l); Sd(10, -28, 1, 6, bz.l);
      Sd(4, -11, 6, 1, teamD); Sd(8, -11, 2, 1, bz.l);
      // Paired gold wings above and below a domed boss. They tip with the shield.
      for (const d of [-1, 1]) {
        const y = -20 + d * 6;
        Sd(4, y, 2, 1, gold); Sd(8, y, 2, 1, gold);
        Sd(5, y - d, 1, 1, bz.l); Sd(8, y - d, 1, 1, bz.l);
        Sd(6, y - 2 * d, 2, 1, gold);
      }
      Sd(5, -22, 4, 6, teamD); Sd(6, -22, 2, 5, bz.d); Sd(5, -21, 4, 3, bz.d);
      Sd(6, -22, 2, 4, bz.m); Sd(5, -21, 3, 2, bz.m);
      Sd(6, -22, 2, 1, bz.l); Sd(7, -21, 1, 1, '#fff0b0');
      inked = 1;
    } else if (cls === 'thraex') {
      // Two gold points face the bronze boss across the painted field of his little shield.
      Sd(4, -27, 6, 10, teamD);
      inked = 0;
      Sd(5, -26, 4, 8, team); Sd(8, -26, 1, 8, teamL); Sd(9, -27, 1, 10, bz.d);
      Sd(4, -27, 6, 1, bz.m); Sd(6, -27, 4, 1, bz.l); Sd(9, -26, 1, 3, bz.l);
      Sd(4, -18, 6, 1, bz.d); Sd(7, -18, 3, 1, bz.m);
      Sd(6, -26, 2, 1, gold); Sd(6, -19, 2, 1, gold);
      Sd(5, -23, 4, 2, bz.d); Sd(6, -24, 2, 4, bz.d);
      Sd(6, -24, 2, 3, bz.m); Sd(5, -23, 3, 1, bz.l); Sd(7, -23, 1, 1, '#fff0b0');
      inked = 1;
    } else {
      // The rim catches the light at the top. A painted ring surrounds the bronze boss.
      Sd(5, -27, 4, 10, bz.d); Sd(4, -26, 6, 8, bz.d); Sd(3, -25, 8, 6, bz.d); Sd(2, -24, 10, 4, bz.m);
      inked = 0;
      if ((o.shieldDmg || 0) < 2) { Sd(5, -27, 4, 1, bz.l); Sd(4, -26, 6, 1, bz.m); Sd(3, -25, 8, 1, bz.m); }
      Sd(4, -26, 2, 1, bz.l); Sd(2, -24, 1, 3, bz.l);
      Sd(11, -23, 1, 3, bz.d); Sd(3, -20, 6, 1, bz.m); Sd(4, -19, 4, 1, bz.m);
      Sd(5, -25, 4, 6, teamD); Sd(4, -24, 6, 4, team); Sd(5, -25, 4, 1, teamL);
      Sd(6, -24, 2, 4, bz.d); Sd(5, -23, 4, 2, bz.d);
      Sd(6, -24, 2, 3, bz.m); Sd(5, -23, 3, 1, bz.l); Sd(6, -23, 1, 1, '#fff0b0');
      inked = 1;
    }
    // The shine travels along the metal as the shield tips. A broken rim has lost it.
    const round = cls === 'hoplomachus', top = cls === 'murmillo' ? -29 : -27;
    inked = 0;
    if ((o.shieldDmg || 0) < 2) {
      const gleam = clamp(Math.round(7 + p.st - p.sy * 0.3), round ? 5 : 4, round ? 7 : 8);
      Sd(gleam, top, 2, 1, '#fff4ce');
    }
    if (o.shieldDmg) {          // cracks, then a corner gone
      const cut = round ? top + 1 : top;
      Sd(5, top + 3, 1, 2, '#e6bc82'); Sd(6, top + 2, 2, 1, leather);
      Sd(6, top + 3, 1, 4, ink); Sd(7, top + 6, 1, 3, ink); Sd(5, top + 8, 2, 1, ink);
      if (o.shieldDmg >= 2) {
        const x = cls === 'murmillo' ? 8 : 7;
        Sd(x, cut, cls === 'thraex' ? 3 : 2, 1, '#3a2a1c'); Sd(x, cut + 1, 3, 2, '#3a2a1c'); Sd(x - 1, top + 2, 2, 2, '#3a2a1c');
        Sd(x + 1, top + 5, 1, 3, ink); Sd(4, top + 5, 2, 1, ink);
        if (cls === 'hoplomachus') { Sd(7, top, 2, 1, '#3a2a1c'); Sd(9, top + 2, 2, 1, '#3a2a1c'); }
      }
    }
    inked = 1;
  }
  // ---- weapon arm ----
  let tip;
  if (long) {
    const vx = Math.cos(p.av * RAD), vy = Math.sin(p.av * RAD);
    tip = c.weapon === 'spear' ? spear(hx, hy, vx, vy, p.wl) : trident(hx, hy, vx, vy, p.wl);
  } else tip = sword(hx, hy, p.av);
  armOf(s1x, sy0, e1x, e1y, hx, hy);
  hand(hx, hy, p.av);
  if (o.meet && !c.shield) {
    const at = cls === 'retiarius' ? 0.5 : 0.64;
    o.meet.x = hx + (tip[0] - hx) * at; o.meet.y = hy + (tip[1] - hy) * at;
  }
  if (landed && !left) A(tip[0] + 1, tip[1] - 3, 1, 7, 'rgba(255,255,255,.8)');      // a tick of light at the point, where the blow stopped (the way it came is drawn over him: drawVfx, 'swing')

  if (cls === 'retiarius') galerus();
  // (a man in the net: the net is laid over him once he is drawn, by drawSprite, which knows his shape: sprNet)
}

// ---------- beasts ----------
// bw/bh body, lh legs, hw/hh head, hy head height relative to the back. (How each is built on these measures, its
// legs, its tail and its head, is with its painter: BEAST_FORM, BEAST_HEAD.)
// The beasts are drawn to a man's measure. He stands 38 high to the crown of his head, which makes a pixel a little under
// two inches; and by that a great bear's back comes to his chest, its shoulders stand nearly as high as his own, and
// from nose to rump it is longer than he is tall; a lion's back is at his waist and its mane at his chest, a boar's
// is at his hip, and a wolf's a little under that. (They were drawn at some two thirds of this: the bear a large dog,
// the lion and the wolf no higher than a man's knee.)
// back: so long a body is set that far back from the spot the beast stands on. Its head then comes as near a man as
// it did when the beast was small and no nearer, the rest of it is behind, and the spot it stands on is near the middle
// of its length.
const BEAST_ART = {
  boar: { col: '#5e4636', bw: 27, bh: 13, lh: 6, hw: 10, hh: 10, hy: 4, back: 7 },
  wolf: { col: '#8b8e94', bw: 23, bh: 8, lh: 9, hw: 8, hh: 7, hy: -3, back: 5 },
  lion: { col: '#c9974a', bw: 30, bh: 11, lh: 11, hw: 10, hh: 10, hy: -4, mane: '#8a5a22', back: 8 },
  bear: { col: '#6b4a2e', bw: 36, bh: 16, lh: 10, hw: 12, hh: 11, hy: 3, back: 10 },
};
// How far the front of a beast's head is before the spot it stands on, and how far its rump is behind it.
function beastFore(a) { return (a.bw >> 1) - (a.back || 0) + a.hw; }
function beastAft(a) { return (a.bw >> 1) + (a.back || 0); }
// Where a beast's picture lies about the spot it stands on, as it stands still and faces right: how far behind it (aft,
// to its rump: a tail may be cut short; and rear, to the end of its tail), how far before it (to the end of its muzzle),
// and how high. Whatever shows a beast in a frame sets it by these. They are taken from the picture itself, once for
// each kind of beast.
const _beastBox = {};
function beastBox(g) {
  if (_beastBox[g.cls]) return _beastBox[g.cls];
  const S = _spr; S.n = 0;
  beastRects({ x: 0, y: 0, facing: 1, g, clock: 0, walk: 0, atkAnim: 0, flash: 0, moving: false });
  const aft = beastAft(BEAST_ART[g.cls]) + 1; let fore = 0, tall = 0, rear = aft;
  for (let i = 0; i < S.n; i++) if (S.ink[i]) { fore = Math.max(fore, S.x[i] + S.w[i]); tall = Math.max(tall, -S.y[i]); rear = Math.max(rear, -S.x[i]); }
  S.n = 0;
  return _beastBox[g.cls] = { aft, rear, fore, tall };
}

// ---------- the beasts on the sand ----------
// A beast, with the same dark line round it as a fighter has. It is painted a dot at a time on a small sheet of its
// own (_bst), in the tones of its coats, and the sheet is then handed to the figure's list a row at a time
// (beastRows): so the line round it, the light on it, the shadow it throws and a net over it find its shape as they
// find a man's. On the sheet x runs the way the beast faces, from the middle of its body, and y down from the ground
// under it. A dot holds a tone: a coat (0 its own, 1 the pale of its underside, 2 a third: a wolf's dark back, a
// lion's mane, a boar's bristles) times 8 and how light, from 1 where no light reaches to 6 where it lies; or one of
// the colours that are no coat (BT). With BT_BARE added it is painted and is no part of the body: claws, which have
// no line round them.
const BEAST_W = 112, BEAST_H = 72, BEAST_OX = 56, BEAST_GY = 60, BT_BARE = 64;
const BT = { ink: 25, eye: 26, white: 27, bone: 28, maw: 29, tongue: 30, blood: 31, gore: 32, ear: 33, nose: 34, hoof: 35, scar: 36 };
const _bst = new Uint8Array(BEAST_W * BEAST_H), _bsn = new Uint16Array(64), _bsTop = new Int16Array(64), _bsBot = new Int16Array(64);
function bsPut(x, y, t) { const c = x + BEAST_OX, r = y + BEAST_GY; if (c >= 0 && c < BEAST_W && r >= 0 && r < BEAST_H) _bst[r * BEAST_W + c] = t; }
function bsAt(x, y) { const c = x + BEAST_OX, r = y + BEAST_GY; return c >= 0 && c < BEAST_W && r >= 0 && r < BEAST_H ? _bst[r * BEAST_W + c] : 0; }
function bsRun(x, y, w, t) { for (let i = 0; i < w; i++) bsPut(x + i, y, t); }
// A dot of a coat, made lighter by so many tones or darker (what is no coat stays as it is).
function bsTone(x, y, by) { const t = bsAt(x, y); if (t > 0 && t < 24) bsPut(x, y, (t & ~7) | clamp((t & 7) + by, 1, 6)); }
// How high a line through the points given is at x (each point: how far along, how high).
function bsLine(pts, x) { let i = 1; while (i < pts.length - 1 && pts[i][0] < x) i++; const p = pts[i - 1], q = pts[i]; return p[1] + (q[1] - p[1]) * clamp((x - p[0]) / ((q[0] - p[0]) || 1), 0, 1); }
// A limb from one joint to the next, w0 dots thick at the first and w1 at the second, in tone t. te: the tone of one
// edge of it, which makes it round: of a limb that hangs, the edge behind it (side under 0) or before it; of one
// that lies out, the under side. yMin: nothing of it above that row (where it goes up into the body it hangs from).
function bsLimb(x0, y0, w0, x1, y1, w1, t, te, side, yMin) {
  const dx = x1 - x0, dy = y1 - y0, lo = yMin === undefined ? -1e9 : yMin;
  if (Math.abs(dy) >= Math.abs(dx)) {
    for (let y = Math.max(lo, Math.round(Math.min(y0, y1))), e = Math.round(Math.max(y0, y1)); y <= e; y++) {
      const k = dy ? clamp((y - y0) / dy, 0, 1) : 0, w = Math.max(1, Math.round(w0 + (w1 - w0) * k)), x = Math.round(x0 + dx * k - w / 2);
      bsRun(x, y, w, t); if (te && w > 1) bsPut(side > 0 ? x + w - 1 : x, y, te);
    }
  } else {
    for (let x = Math.round(Math.min(x0, x1)), e = Math.round(Math.max(x0, x1)); x <= e; x++) {
      const k = clamp((x - x0) / dx, 0, 1), w = Math.max(1, Math.round(w0 + (w1 - w0) * k)), y = Math.round(y0 + dy * k - w / 2);
      for (let i = 0; i < w; i++) if (y + i >= lo) bsPut(x, y + i, te && w > 1 && i === w - 1 ? te : t);
    }
  }
}
// The edge of a limb where it lies against the body, down to row yMax: a tone darker there, and nothing else of it.
function bsCrease(x0, y0, w0, x1, y1, w1, side, yMax) {
  const dx = x1 - x0, dy = y1 - y0; if (!dy) return;
  for (let y = Math.round(Math.min(y0, y1)), e = Math.min(yMax, Math.round(Math.max(y0, y1))); y <= e; y++) { const k = clamp((y - y0) / dy, 0, 1), w = Math.max(1, Math.round(w0 + (w1 - w0) * k)), x = Math.round(x0 + dx * k - w / 2); bsTone(side > 0 ? x + w - 1 : x, y, -1); }
}
// A light that lies on a round of its body: the dots of its own coat there that are in the middle tone, a tone lighter.
function bsGlow(cx, cy, rx, ry) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry; if (u * u + v * v <= 1 && bsAt(x, y) === 4) bsPut(x, y, 5); } }
// A round mass of one coat, lit from above: light over the top of it, shade under it.
function bsBall(cx, cy, rx, ry, c) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry; if (u * u + v * v > 1) continue;
    bsPut(x, y, c * 8 + (v < -0.62 ? 5 : v < 0.2 ? 4 : v < 0.68 ? 3 : 2));
  }
}
// The toes show on the broad paws of a lion or a bear. The far paws are in shade.
function bsPaw(F, x, y, t, near) {
  if (F.pads) bsMap(F.pads[near ? 0 : 1], x, y - 2);
  else { bsRun(x, y, F.paw, t); if (F.tall > 1) bsRun(x, y - 1, F.paw - 1, t); }
}
// A piece of it drawn out dot for dot (its head): rows of letters, each a tone or a dot for nothing, laid with its
// corner at x, y. 1 to 6 are its own coat, a to f the pale one, A to F the third; k its dark line, y an eye, w a
// tooth, i a tusk, m the inside of its mouth, t its tongue, r the inside of an ear, n its nose.
const BEAST_KEY = (() => {
  const K = new Uint8Array(128);
  for (let i = 0; i < 6; i++) { K[49 + i] = i + 1; K[97 + i] = 9 + i; K[65 + i] = 17 + i; }
  for (const c in { k: 0, y: 0, w: 0, i: 0, m: 0, t: 0, r: 0, n: 0 }) K[c.charCodeAt(0)] = BT[{ k: 'ink', y: 'eye', w: 'white', i: 'bone', m: 'maw', t: 'tongue', r: 'ear', n: 'nose' }[c]];
  return K;
})();
// (lean: each column of it that much lower than the one behind it, as its head is when it lies; yMax: nothing of it
// below that row; from: nothing of it above that row of its own; skip: one dot of it that is left out.)
function bsMap(rows, x, y, lean, yMax, from, skip) { for (let r = from || 0; r < rows.length; r++) for (let c = 0, s = rows[r]; c < s.length; c++) { const t = BEAST_KEY[s.charCodeAt(c)], py = y + r + Math.round((lean || 0) * c); if (t && (yMax === undefined || py <= yMax) && !(skip && skip[0] === c && skip[1] === r)) bsPut(x + c, py, t); } }
// The colours of a kind of beast, by tone: each coat in six, going over to a dark of its own as it deepens, and the
// colours that are no coat. All of them written as hex, so that a beast that is struck flushes all over (flush).
// (rgbHex: a colour written as hex from its three parts. coatTones: one coat, its colour and the dark it goes over
// to, laid into such a table as coat n. The animals of the scenes have their colours the same way: animalPal, in yard.js.)
const _beastPal = {};
function rgbHex(v) { return '#' + ((1 << 24) | (clamp(Math.round(v[0]), 0, 255) << 16) | (clamp(Math.round(v[1]), 0, 255) << 8) | clamp(Math.round(v[2]), 0, 255)).toString(16).slice(1); }
function coatTones(P, n, c, dark) { const p = colourOf(c), q = colourOf(dark); [0.42, 0.6, 0.8, 1, 1.2, 1.42].forEach((f, i) => { P[n * 8 + i + 1] = rgbHex([0, 1, 2].map(j => f <= 1 ? p[j] * f + (q[j] - p[j] * f) * (1 - f) * 0.5 : p[j] + (255 - p[j]) * (f - 1) * 0.8)); }); }
function beastPal(kind) {
  if (_beastPal[kind]) return _beastPal[kind];
  const a = BEAST_ART[kind], P = new Array(64).fill('#000000');
  const C = {
    wolf: [[a.col, '#1a1c30'], ['#cdd0d6', '#3a3c50'], ['#5a5d66', '#12131f']],
    lion: [[a.col, '#4a1c08'], ['#e3c486', '#6a3c14'], [a.mane, '#160a04']],
    bear: [[a.col, '#0e0806'], ['#a8845c', '#3a2414'], ['#4c321e', '#0a0604']],
    boar: [[a.col, '#0c0806'], ['#8a6a58', '#3a1c18'], ['#2e231c', '#060404']],
  }[kind];
  C.forEach((c, n) => coatTones(P, n, c[0], c[1]));
  P[BT.ink] = '#1c1310'; P[BT.eye] = { boar: '#c23b2e', wolf: '#e8c84a', lion: '#e8a83a', bear: '#1c1310' }[kind]; P[BT.white] = '#ffffff'; P[BT.bone] = '#f2ecd8';
  P[BT.maw] = '#7a1a12'; P[BT.tongue] = '#c4574c'; P[BT.blood] = '#a3261b'; P[BT.gore] = '#7a1a12';
  P[BT.ear] = { wolf: '#6a4a52', boar: '#8a6a5a', lion: '#8a5a3a', bear: '#3a2618' }[kind]; P[BT.nose] = { wolf: '#1c1310', lion: '#5a3a2a', bear: '#1c1310', boar: '#9a7a6a' }[kind]; P[BT.hoof] = '#2a1e16';
  { const pale = colourOf(C[1][0]); P[BT.scar] = rgbHex([200, 122, 112].map((v, j) => pale[j] + (v - pale[j]) * 0.55)); }
  return _beastPal[kind] = P;
}
// How each kind is built, on BEAST_ART's measures. top, bot: the line of its back and the line under it, from its
// rump to its chest (how far along, and how far below the top of its back). hip, sho: where its hind legs and its
// forelegs hang (how far along, how far down its side), and rest: how far before that place each foot stands.
// hind: how thick its hind leg is at the thigh, at the hock and at the foot; fore: its foreleg at the elbow and at
// the foot. hock: how high its hock is, and back: how far that stands behind its foot. paw, tall: how long its foot
// is and how high. stride, lift: how far a foot goes either way as it runs, and how high. crouch: how far it sinks to
// spring; reach: how high its forefeet come as it springs, and spring: how far its chest comes up. rear: a bear
// does not sink to spring but rears, its chest that far above its rump and its forefeet off the ground. legs: the tones of
// a near leg and of a far one (its upper part and that part's edge, its lower part and its edge, its foot). low: the
// line of its back as it lies on its side, above the sand.
const BEAST_FORM = {
  wolf: { tail: ['......DD4', '....DE544', '...DE54d.', '..DE54d..', '.DDE54c..', '.D454dc..', 'D454dc...', 'D544dc...', 'D44cd....', 'C344c....', 'BD3c.....', '.BD......', '.B.......'],
    trail: ['......DEDDD..', '....DEEE55444', '..DDE55544433', '.BCD444ddccc.', 'BBC3dddcc....', '...ccc.......'],
    flat: ['.......DD5444', '...DEEE554444', '.BCD5444ddddc', 'BB33cccccc...'],
    top: [[0, 3], [1, 1.6], [3, 0.4], [6, 0], [15, 0], [18, -1], [22, -1]], bot: [[0, 7], [4, 6], [10, 6], [14, 8], [16, 9], [21, 9.6], [22, 8]],
    hip: [4, 2], sho: [18.5, 5], rest: [-1.5, 0.5], hind: [6, 2.6, 2], fore: [3.2, 2.4], hock: 4, back: 0.8, paw: 3, tall: 1, stride: 3, lift: 2, crouch: 2, legs: [[4, 3, 11, 10, 12], [2, 1, 2, 1, 3]], reach: 4, spring: 2, lies: 5, low: [[0, -3], [2, -5], [5, -6], [9, -5.4], [13, -6], [18, -7], [22, -5]] },
  lion: { mane: [
    '.......FF.EF......', '.....FFEEEEFFE....', '...EFFEEDDEEEE....', '....EEDDFEEDDDD...', '..EEDDCFEDCCDDD...', '.DEDCDEECCDDEDC...',
    '..DCCDECCBDEDCB...', '.DCBDDCBBDDCBCC...', 'CCBBDCBCDCCBCDC...', '.BCDCBACCBBCDCB...', '..BCABCCBACDCBC...', '...BBCCBACDCBCBD..',
    '....BBAACDCBCBDC..', '......ABDCACBDCB..', '.......BCABCBCBA..', '........ABBACBA...', '.........A.BBA....', '...........A......'],
    spread: [
      '........EEFFEEE....', '....EFFEEEDDDDE....', '..DEDEEDDCDECDC....', '....DDCCDEDDDCDC...', '..DCBCDECBDCCDCC...', '.BCDDDCBCDDCCBCDC..',
      '..CCCBBDDCBBBCBCDC.', '.BBBCCCBACCCDCBCBC.', '...BABBCCDDCBACBBA.', '..AABBDDCCABBCCBA..', '.....ABBAACCBBA....', '........ABA........'],
    pads: [['.554..', '465665', '343434'], ['.343..', '344443', '232323']],
    tail: [1, 1, 2, 4, 6, 8, 10, 10, 10, 9, 7, 6], trail: [1, 1, 1, 2, 2, 2, 2, 2, 1, 1, 0, -1, -2, -3, -4, -4],
    flat: ['..........55554', '..4555555543333', '4433333333.....', '33.............'],
    tuft: ['..DE.', '.DEDC', '.DCBB', '.BCB.', 'AB...'],
    top: [[0, 4], [1, 2], [3, 0.6], [6, 0], [13, 1], [20, 0], [24, -1], [29, -1]], bot: [[0, 9], [4, 8], [9, 8], [14, 9], [19, 11], [26, 11], [29, 8]],
    hip: [5, 3], sho: [23.5, 5], rest: [-1.5, 0.5], hind: [9, 3.8, 3], fore: [5, 3.6], hock: 4.5, back: 1.8, paw: 6, tall: 3, stride: 3, lift: 2, crouch: 3, legs: [[4, 3, 4, 3, 5], [2, 1, 2, 1, 3]], reach: 5, spring: 3, lies: 6, low: [[0, -4], [2, -7], [6, -8], [11, -7], [17, -8], [24, -9.5], [29, -7]] },
  bear: { shag: [
    '....5566565.....', '..55566555555...', '.5655455545655..', '455445445544555.', '.443445434545455', '343344534434544.',
    '.33435344334434.', '233443433243433.', '.23433432343432.', '233233323343232.', '.32323233332323.', '.22.23233223232.',
    '.2.23.232.223.2.', '...2..32..23....', '......2...2.....'],
    rake: ['..45554..', '.444443..', '3443332..', '33445443.', '23344332.', '2323332..', '.23344332', '..223322.'],
    pads: [['.33434..', '34434343', 'CBDBDBDB'], ['.CDCDC..', 'CDCDCDCC', 'BABABABA']],
    top: [[0, 6], [2, 3], [6, 1], [12, 0], [16, -1], [20, -3], [24, -4], [28, -4], [31, -3], [35, 0]], bot: [[0, 13], [3, 15], [8, 16], [20, 17], [28, 16], [33, 14], [35, 11]],
    hip: [6, 5], sho: [27.5, 6], rest: [-1, 0.5], hind: [11, 6.6, 6], fore: [9, 6], hock: 3.5, back: 0.6, paw: 8, tall: 3, stride: 2.5, lift: 1, crouch: 2, legs: [[4, 3, 3, 2, 19], [19, 18, 18, 17, 18]], reach: 3, spring: 2, rear: 12, lies: 5, low: [[0, -5], [2, -9], [6, -11], [15, -12], [22, -14], [26, -15], [30, -14], [35, -9]] },
  boar: { top: [[0, 5], [1, 3], [4, 2], [10, 1], [16, 0], [20, -1], [24, -1], [26, 0]], bot: [[0, 10], [3, 12], [8, 13], [20, 13], [24, 12], [26, 10]],
    hip: [4, 5], sho: [21, 7], rest: [-1, 0.5], hind: [7, 2.6, 2], fore: [4, 2.2], hock: 2.5, back: 0.7, paw: 3, tall: 1, stride: 2, lift: 1, crouch: 1, legs: [[4, 3, 20, 19, 35], [19, 18, 18, 17, 35]], reach: 2, spring: 1, lies: 4, low: [[0, -4], [2, -7], [6, -9], [14, -10], [21, -10], [26, -8]] },
};
// Its head from the side, dot for dot (bsMap), with its mouth shut; and what goes in place of its last rows when
// its mouth is open (from that row). at: where the corner of the picture lies from the corner of its head on
// BEAST_ART's measures. eye: where its eye is in the picture, and torn: the dot of its ear that a torn one has lost.
// deep: how far below the place of its head the lowest of it comes (its jaw, its neck, a lion's mane), which is how
// near the sand its head can sink.
// For when it lies: ears, the row above which its ears are not drawn as they stand but laid back; rows, how many
// rows of it are above the sand; lean, how much lower each column of it is than the one behind; lick, where its
// tongue comes out.
const BEAST_HEAD = {
  wolf: { at: [-1, -4], eye: [6, 6], from: 9, deep: 10, ears: 4, rows: 7, lean: 0.2, lick: [11, 10], torn: [2, 1], shut: [
    '..5..........', '.35...3......', '.3r5..33.....', '.3rr5433.....', '345ed554.....', '3344555......', '23433ky55....',
    '344eccd44555n', '23deedddc53nn', '22ceeckkkkkk.', '.2cdddddddd..', '..2bcc.......'],
    open: ['22ceckwmiwwk.', '.2cecmmmmmw..', '..2ccmttmm...', '...cccwcwi...', '....bccc.....'],
    snap: ['22ceekwikkwk.', '.2cdcckmwik..', '..2bcccccc...'] },
  lion: { at: [1, 0], eye: [6, 2], from: 6, deep: 15, ears: 0, rows: 9, lean: 0.25, lick: [10, 7], torn: [3, 0], shut: [
    '.ED4r5.....', '.D455554...', '.C454ky45..', '.B34444455.', '.C3444eeedn', '..334eeedkn', '..B34dckkkk', '...B3deeeed', '....Bccccc.'],
    open: ['..B34ewmiww', '...33mwmmtw', '...Ccmttmm.', '....dcwdwd.', '.....cccc..'] },
  bear: { at: [0, -3], eye: [5, 5], from: 8, deep: 12, ears: 0, rows: 10, lean: 0.2, lick: [13, 9], torn: [3, 0], shut: [
    '..565...........', '.5rr45..........', '.4rr3554........', '345445554.......', '4454463455......', '34443y54454ed...',
    '3434344444deenn.', '23434343ddedekn.', '3233344cddkkkk..', '.23233ccdddddd..', '..2233bccccc....', '...2.233........'],
    open: ['3233344cdwmwmw..', '.23233ccmmmtmw..', '..2233ccdwttm...', '...2.23ccddd....'] },
  boar: { at: [-1, -2], eye: [3, 4], from: 10, deep: 11, ears: 2, rows: 9, lean: 0.15, lick: [11, 10], torn: [2, 1], shut: [
    '55............', '2rr5..........', '.2r455........', '.344655.......', '234y2355.w....', '334444355i....',
    '234454edci5ee.', '23443dceii5enn', '.2343ddwi4cnkn', '.22333ii4dcnkn', '..2223kkkccnn.', '....2223333...'],
    open: ['..2223mmmmmnn.', '....22233tm...', '......2222....'] },
};
function beastRects(o) {
  const kind = o.g.cls, a = BEAST_ART[kind], d = o.facing, X = Math.round(o.x) - d * (a.back || 0), Y = Math.round(o.y), hb = a.bw >> 1;
  const white = o.flash > HIT_WHITE, hurtK = o.flash > 0 && !white ? o.flash / HIT_WHITE : 0;
  // its shadow: a pool under it; or, out in the province, where the sun is somewhere (o.shadow.cast), thrown from it as a man's is
  // (or, where it throws one of its own shape, sprShadow, only what is dark under it)
  // (hs: a beast with a back has so long a head that the dark goes on under that as well, whichever way it faces)
  { const sh = o.shadow && o.shadow.cast ? o.shadow : null, own = !!o.shadow && !!o.shadow.sil && o.shadow.a > 0 && !o.solid && !o.plain && !(o.down && !o.falling);
    const hs = a.back ? a.hw : 0, sx0 = X - hb - (d < 0 ? hs : 0), sl = a.bw + hs;
    if (o.shadow && o.shadow.air) { /* off the ground: what is dark under it is left on the sand (drawFighter) */ }
    else if (own) { sprPut(sx0 - 1, Y - 2, sl + 4, 3, `rgba(0,0,0,${(o.shadow.a * 0.7).toFixed(3)})`, 0); sprPut(sx0 + 1, Y - 1, sl + 2, 2, `rgba(0,0,0,${(o.shadow.a * 0.8).toFixed(3)})`, 0); }
    else if (!sh) { sprPut(sx0 - 2, Y - 2, sl + 8, 3, 'rgba(0,0,0,.2)', 0); sprPut(sx0 + 1, Y - 1, sl + 2, 2, 'rgba(0,0,0,.18)', 0); }
    else { const sc = `rgba(0,0,0,${(sh.a * 0.9).toFixed(3)})`, lf = sh.dir < 0 ? sh.len : 0; sprPut(sx0 - 2 - lf, Y - 2, sl + 4 + sh.len, 3, sc, 0); sprPut(sx0 + 1, Y - 1, sl + 2, 2, `rgba(0,0,0,${(sh.a * 0.8).toFixed(3)})`, 0); if (sh.len > 3) sprPut(sh.dir < 0 ? sx0 - 4 - sh.len : X + hb + 2 + sh.len + (d > 0 ? hs : 0), Y - 2, 2, 2, sc, 0); } }
  _bst.fill(0);
  if (o.down && !o.falling) beastLies(o, kind, a); else beastStands(o, kind, a);
  beastRows(X, Y, d, beastPal(kind), white, hurtK);
}
// The sheet, handed to the figure's list a row at a time. Each stretch of its body goes down once in the tone most
// of it is in, and has the dark line round it; what of it is in another tone goes down over that. What is no part
// of its body goes down by itself.
function beastRows(X, Y, d, pal, white, hurtK) {
  const W = BEAST_W, g = _bst, N = _bsn;
  for (let r = 0; r < BEAST_H; r++) {
    const row = r * W, y = Y + r - BEAST_GY;
    const lay = (c, e, t, ink) => { const x = c - BEAST_OX, w = e - c, col = pal[t & 63]; sprPut(d > 0 ? X + x : X - x - w, y, w, 1, white ? '#fff' : hurtK ? flush(col, hurtK) : col, ink); };
    for (let c = 0; c < W; c++) {
      const t = g[row + c]; if (!t) continue;
      let e = c + 1;
      if (t >= BT_BARE) { while (e < W && g[row + e] === t) e++; lay(c, e, t, 0); c = e - 1; continue; }
      while (e < W && g[row + e] && g[row + e] < BT_BARE) e++;
      let most = t, n = 0;
      for (let i = c; i < e; i++) { const u = g[row + i], k = ++N[u]; if (k > n) { n = k; most = u; } }
      for (let i = c; i < e; i++) N[g[row + i]] = 0;
      lay(c, e, most, 1);
      for (let i = c; i < e; i++) { const u = g[row + i]; if (u === most) continue; let j = i + 1; while (j < e && g[row + j] === u) j++; lay(i, j, u, 0); i = j - 1; }
      c = e - 1;
    }
  }
}
// The tone of a dot of its body: light along its back, in shade under its belly, and with the markings of its kind.
// i: how far along it from its rump; k, r: how far below the line of its back and how far above the line under it;
// n: how deep it is there.
function beastCoat(kind, i, k, r, n, bw) {
  let c = 0, l = k === 0 || k < n * 0.22 ? 5 : r < n * 0.14 ? 2 : r < n * 0.38 ? 3 : 4;
  if (kind === 'wolf') {                         // its dark back, ragged along its lower edge, and the pale under its chest
    const cape = (i > 13 ? 2 : 1) + ((i * 7 + 3) % 4 === 0 ? 1 : 0);
    if (i >= 3 && k <= cape) { c = 2; l = k === 0 ? 5 : 4; }
    else if ((i >= bw - 5 && k >= 4) || (r === 0 && i >= 12)) { c = 1; l = r === 0 ? 3 : 4; }
    else if (i >= 13 && i + (k >> 1) < 19) l = k === cape + 1 ? 5 : 3;
  } else if (kind === 'lion') { if (r <= 1 && i >= 6 && i < bw - 5) { c = 1; l = r === 0 ? 2 : 4; } }      // the pale under its belly
  else if (kind === 'bear') {
    // The tips of a row of locks lie over the next row, darkening under the belly.
    const lock = (i + (k >> 1) + 3 * Math.floor(k / 5)) % 6;
    if (k < 2) l = lock < 2 ? 6 : 5;
    else if (r <= 1) { c = 2; l = lock < 2 ? 3 : 2; }
    else if (lock === 0 || (lock === 1 && k % 5 < 3)) l--;
    else if (lock === 5 && k % 5 < 2) l++;
  }
  else if (k < 3 && i >= 9) l = k === 0 ? 4 : 5;      // the light under a boar's ridge of bristles
  else if (k > 1 && r > 0) {
    const lock = (i + (k >> 1)) % 5;
    if (i >= 16 && i + (k >> 1) <= 21) l = lock === 1 ? 3 : 5;      // the rise of the shoulder
    else if (lock < 2 && k % 4 < 3) l = Math.max(2, l - 1);
  }
  return c * 8 + l;
}
// The ridge of bristles along a boar's back: over the dot at i along it, where its back is at row ty.
function beastCrest(x0, i, ty, bw, down) {
  if (i < 4) return;
  // The longest tufts sweep back from the shoulder. Once it falls they lie flat.
  const h = (i < 10 ? 1 : i < bw - 11 ? 2 : i < bw - 3 ? 4 : 3) + (i % 4 === 1 ? 1 : i % 4 === 0 ? -1 : 0);
  const high = down ? Math.ceil(h / 2) : h;
  for (let k = 0; k < high; k++) bsPut(x0 + i - (k >> 1), ty - k, k === high - 1 ? 21 : 18);
}
// What its own number has given a beast, as its portrait has it (beastBust, in art.js): a torn ear (beastTorn: the
// dot of its head that is left out), an old scar across its eye, and a muzzle gone grey. The great one of its kind
// has them all. (ax, ay: where the corner of its head is; lean: as bsMap has it.)
function beastTorn(g, H) { return g.boss || faceSeed(g) % 4 < 2 ? H.torn : null; }
function beastMarks(g, H, ax, ay, lean) {
  const seed = faceSeed(g), at = (c, r) => [ax + c, ay + r + Math.round(lean * c)];
  if (g.boss || seed % 5 === 0) for (let r = 0; r <= H.shut.length; r++) for (let c = 0; c < H.shut[0].length; c++) { const q = at(c, r); if (bsAt(q[0], q[1]) >> 3 === 1) bsTone(q[0], q[1], 1); }
  if (g.boss || seed % 3 === 0) for (const k of [-1, 1]) { const q = at(H.eye[0] + k, H.eye[1] + k); if (bsAt(q[0], q[1])) bsPut(q[0], q[1], BT.scar); }
}
// A leg, from the joint it hangs from (jx, jy) to its foot (px, and gy the row its foot is on), as F builds it: a
// hind leg by way of its hock, a foreleg by way of its wrist, which bends when the foot is off the ground (up); and
// its foot. A near leg is painted after the body. It comes out of the flank where the shade under the belly begins,
// in the tone the flank has there (ia: where along the body it hangs, whose top and bottom there are in _bsTop and
// _bsBot); above that only its edge is seen on the body, a tone darker: bsCrease. Says where its foot begins.
function bsLeg(F, hind, near, jx, jy, px, gy, up, ia) {
  const L = F.legs[near ? 0 : 1], w2 = hind ? F.hind[2] : F.fore[1];      // (L: the tones of its upper part and that part's edge, of its lower part and its edge, and of its foot)
  const yMin = near ? _bsBot[ia] - Math.ceil((_bsBot[ia] - _bsTop[ia] + 1) * 0.38) + 1 : undefined;
  if (hind) {
    const hk = clamp(F.hock, 1, Math.max(1, (gy - jy) * 0.55)), kx = px - F.back + (jx - px) * 0.25, ky = gy - hk;
    bsLimb(jx, jy, F.hind[0], kx, ky, F.hind[1], L[0], L[1], 1, yMin); bsLimb(kx, ky, F.hind[1], px, gy, w2, L[2], L[3], -1);
    if (near) bsCrease(jx, jy, F.hind[0], kx, ky, F.hind[1], 1, yMin - 1);
  } else {
    const bend = up ? 1 : 0, mid = (F.fore[0] + F.fore[1]) / 2, wx = (jx + px) / 2 + bend, wy = Math.min((jy + gy) / 2 + 1, gy - 1);      // (its wrist is never lower than its foot, however far the shoulder has sunk)
    bsLimb(jx, jy, F.fore[0], wx, wy, mid, L[0], L[1], -1, yMin); bsLimb(wx, wy, mid, px - bend * 0.5, gy, w2, L[2], L[3], -1);
    if (near) bsCrease(jx, jy, F.fore[0], wx, wy, mid, -1, yMin - 1);
  }
  const fx = Math.round(px - w2 / 2);
  bsPaw(F, fx, gy, L[4], near);
  return fx;
}
// The points turn down beyond a bear's toes. When it strikes with its paw open, three claws rake the air.
function bearClaws(x, y, rake) {
  const claw = BT.bone | BT_BARE;
  if (!rake) { bsPut(x - 1, y - 1, claw); bsPut(x, y, claw); return; }
  bsMap(BEAST_FORM.bear.rake, x - 8, y - 7);
  for (let i = 0; i < 3; i++) {
    const u = x + i, v = y - 7 + 3 * i;
    bsRun(u - 1, v, 2, claw); bsPut(u + 1, v + 1, claw);
  }
}
// The face on the plate bares its teeth with the figure on the sand. A wolf snaps its jaws shut between bites.
function beastSnarl(kind, windup, attack, move) {
  if (windup && kind !== 'boar') return true;
  return attack > 0.3 && !(kind === 'wolf' && move && move.k === 'flurry' && attack < 0.78);
}
// The same cuts along its back whether the beast is on its feet or down on its side.
function beastCuts(x0, bw, hurt) {
  if (!hurt) return;
  const cut = (i, k, w, h, t) => {
    for (let q = i; q < i + w; q++) for (let j = k; j < k + h; j++) {
      const y = _bsTop[q] + j;
      if (y <= _bsBot[q]) bsPut(x0 + q, y, t);
    }
  };
  const m = Math.round(bw * 0.42);
  cut(m, 2, 2, 1, BT.blood); cut(m + 1, 3, 2, 1, BT.blood); cut(m + 1, 4, 1, 2, BT.gore);
  if (hurt >= 2) { cut(m + 5, 1, 2, 3, BT.blood); cut(2, 1, 2, 2, BT.blood); }
  if (hurt >= 3) { cut(m - 4, 1, 4, 1, BT.blood); cut(m + 4, 4, 2, 2, BT.gore); }
}
// A beast on its feet: standing, running, gathering itself to spring, springing, struck, and going down.
function beastStands(o, kind, a) {
  const F = BEAST_FORM[kind], H = BEAST_HEAD[kind], wolf = kind === 'wolf', lion = kind === 'lion', bear = kind === 'bear', boar = kind === 'boar';
  const bw = a.bw, lh = a.lh, T = o.clock || 0, seed = faceSeed(o.g);
  // It gathers itself and springs: back on its haunches, then its whole length forward with its forefeet off the
  // ground, and settling back onto them. Struck, it flinches back; and when it is done for its legs go under it.
  const gather = o.windup ? clamp((o.windP === undefined ? 1 : o.windP) / 0.3, 0.4, 1) : 0;
  const strike = !o.windup && o.atkAnim > 0.45, after = !o.windup && !strike ? clamp((o.atkAnim || 0) / 0.45, 0, 1) : 0;
  const fall = o.falling ? clamp(o.fallP === undefined ? 0.5 : o.fallP, 0, 1) : 0, sat = Math.round(gather * 3);
  const lunge = (strike ? 5 : Math.round(after * 5)) - sat - (o.hit > 0.65 ? 2 : o.hit > 0.25 ? 1 : 0);
  const step = o.moving ? ((Math.floor(o.walk * 2) % 8) + 8) % 8 / 8 : -1;      // where it is in its stride, in eighths; less than nothing while it stands
  const breath = step < 0 && Math.sin(T * (o.hurt >= 2 ? 4.6 : 2.2)) > 0.6 ? 1 : 0;
  const rear = F.rear ? Math.round(gather * F.rear) : 0;
  // The forelegs buckle first, then the haunches sink after them.
  const dip = Math.min(Math.round(4 * Math.sin(Math.PI * fall)), Math.round((1 - fall) * (lh - 2))), roar = o.cheer > 0 && Math.sin(o.cheer * 5) > -0.2;
  const crouch = Math.round((rear ? 0 : gather * F.crouch) + fall * (lh - 2)), tilt = fall ? -dip : strike ? F.spring : rear ? rear : lion && gather ? -1 : roar ? 3 : 0;
  const x0 = -(bw >> 1) + lunge, top = -(lh + a.bh) + crouch - (step >= 0 && step * 2 % 1 >= 0.5 ? 1 : 0);
  const rise = i => Math.round(tilt * (i / (bw - 1) - 0.35));      // (how far its body is tipped up at that place along it: its chest comes up as it springs)
  // Each blow of Savage starts the stroke afresh. It snaps its teeth together and opens them again for the next bite.
  const savage = wolf && o.abil && o.abil.k === 'flurry' && o.atkAnim > 0.3;
  const snarl = beastSnarl(kind, o.windup, o.atkAnim, o.abil);
  const bite = savage && !snarl ? (o.abil.more ? 1 : -1) : 0;      // forward and down on the first bite, drawn back and up on the last
  const open = snarl || roar;
  const blink = fall > 0.38 || o.dazed || (!open && Math.sin(T * 1.1 + seed) > 0.975) || o.hit > 0.25;
  // ---- legs: each from where it hangs to its foot; the far pair behind the body in shade, the near pair over it ----
  // (where a foot is: how far before the place it rests, and how far off the ground. Running, the feet go in
  // diagonal pairs; gathered, they stay where they were while the body sits back over them, and a bear's forefeet
  // come up with its chest; springing, its hind feet are left behind it and its forefeet are up and reaching.)
  // The paws reach past the muzzle at the height of Pounce, then come down ahead of the chest.
  const pounce = lion && o.abil && o.abil.k === 'leap' ? clamp((o.atkAnim - 0.2) / 0.7, 0, 1) : 0;
  // In Maul the bear throws its weight on the far foreleg and hooks the near paw down past its nose.
  const maul = bear && !o.windup && o.abil && o.abil.k === 'thrust' ? clamp((o.atkAnim - 0.2) / 0.8, 0, 1) : 0;
  const foot = (hind, near) => {
    const rest = F.rest[hind ? 0 : 1] + (hind ? (near ? 0 : 3) : (near ? 0 : -2));
    if (fall) return [rest + fall * (hind ? 3 : near ? 3 : 2), 0];
    if (maul && !hind) return near ? [rest + Math.round(20 * Math.min(1, maul * 1.65)), Math.round(12 * maul)] : [rest + 2, 0];
    if (pounce && !hind) return [rest + (near ? 13 : 10) * pounce, Math.round((near ? 10 : 7) * pounce * pounce)];
    if (strike) return hind ? [rest - (near ? 4 : 2), 0] : F.reach ? [rest + (near ? 6 : 4), near ? F.reach : F.reach - 2] : [rest + 2, 0];
    if (rear && !hind) return [rest + sat + (near ? 7 : 1), Math.max(0, rise(Math.round(F.sho[0])) + (near ? Math.round(rear / 2) : -1))];
    if (step < 0) return [rest + sat, 0];
    const u = (step + (hind === near ? 0.5 : 0)) % 1;
    return u < 0.5 ? [F.rest[hind ? 0 : 1] + F.stride * (1 - 4 * u), 0] : [F.rest[hind ? 0 : 1] + F.stride * (4 * u - 3), Math.round(F.lift * Math.sin((u - 0.5) * 2 * Math.PI))];
  };
  const leg = (hind, near) => {
    const at = hind ? F.hip : F.sho, off = foot(hind, near), jx = x0 + at[0], jy = top + (near ? at[1] : at[1] + 2) - rise(at[0]), px = jx + off[0], gy = -1 - off[1];
    // its leg, and its foot: a paw or a hoof, and the claws of a lion or a bear
    const fx = bsLeg(F, hind, near, jx, jy, px, gy, off[1] > 0, Math.round(at[0]));
    if (near && bear) {
      // A few locks come down over the bend of the leg.
      if (!off[1] && !fall) for (let k = 0; k < 3; k++) {
        const x = Math.round(jx) + k * 2 - 2, y = _bsBot[Math.round(at[0])] + (k & 1);
        bsTone(x, y, -1); bsTone(x, y + 1, -1);
      }
      bearClaws(fx + F.paw, gy, maul && !hind && gy < -2);
    }
    if (near && wolf) bsTone(fx, gy, -1);
    if (near && lion && strike && !hind) for (let k = 0; k < 2; k++) bsPut(fx + F.paw + k, gy, BT.bone | BT_BARE);
  };
  leg(true, false); leg(false, false);
  // ---- tail ----
  const wag = Math.sin(T * (o.moving ? 9 : 3) + seed) > 0 ? 1 : 0, ry = top + Math.round(bsLine(F.top, 0)) - rise(0), out = step >= 0 || strike || crouch > 0;
  if (wolf) {
    // The brush hangs behind its hock. When it runs, it streams out, the tip last to come up.
    if (out) bsMap(F.trail, x0 - 11, ry + wag, -wag / 12);
    else bsMap(F.tail, x0 - 7 - wag, ry);
  } else if (lion) {
    // A flick travels down the tail to the tuft. The leap draws the curve out straight behind it.
    const tail = out || pounce ? F.trail : F.tail;
    let last = ry;
    for (let i = 0; i < tail.length; i++) {
      const u = i / (tail.length - 1), y = ry + Math.round(tail[i] * (1 - pounce) + pounce + u * 1.5 * Math.sin(3 * T + seed - 2 * u));
      const x = x0 - i;
      bsPut(x, y, 5); bsPut(x, y + 1, 3);
      if (y > last + 1) bsPut(x, y - 1, 4); else if (y < last - 1) bsPut(x, y + 2, 3);
      last = y;
    }
    bsMap(F.tuft, x0 - tail.length - 1, last - 2);
  } else if (boar) { bsLimb(x0, ry + 2, 1.2, x0 - 3, ry + (out ? 0 : 3) + wag, 1.2, 3, 0); bsPut(x0 - 4, ry + (out ? 0 : 3) + wag, 18); }
  else { bsRun(x0 - 1, ry + 2, 2, 3); bsRun(x0 - 1, ry + 3, 2, 2); }
  // ---- body: every column of it between the line of its back and the line under it, lit along the back and in
  // shade under the belly, with the markings of its kind ----
  for (let i = 0; i < bw; i++) {
    const up = rise(i), ty = top + Math.round(bsLine(F.top, i)) - up, by = top + Math.round(bsLine(F.bot, i)) - up - 1, n = by - ty + 1;
    _bsTop[i] = ty; _bsBot[i] = by;
    for (let y = ty; y <= by; y++) bsPut(x0 + i, y, beastCoat(kind, i, y - ty, by - y, n, bw));
    if (bear && i > 6 && i < bw - 6 && i % 4 < 2) bsPut(x0 + i, by + 1, i % 4 ? 18 : 3);      // what hangs under it
    if (boar) beastCrest(x0, i, ty, bw);
  }
  beastCuts(x0, bw, o.hurt);
  leg(true, true); if (!maul) leg(false, true);
  if (lion) { bsGlow(x0 + 5.5, top + 4.5 - rise(5), 3.5, 2.4); bsGlow(x0 + 22, top + 4 - rise(22), 3, 2.6); }
  // ---- neck and head ----
  // (a boar puts its head down to charge and throws it up as it strikes; the others go for him with the head up)
  // (o.low: so far its head is let down besides, out in the country: a wolf with its nose to the ground, a bear drinking)
  // The boar leads with its tusks, then lifts them as its front hoof comes up.
  const sweep = boar ? gather - (strike ? Math.min(1, (1 - o.atkAnim) * 4) : after) : 0, lean = sweep * 0.11;
  const toss = (boar ? Math.round(3 * sweep) : maul ? -Math.round(4 * maul) : strike ? -1 : lion && gather ? 1 : 0) - (roar ? (wolf ? 2 : 1) : 0), hang = (o.hurt >= 2 ? 1 : 0) + (o.dazed ? 2 + Math.round(Math.sin(T * 6)) : 0) + Math.round(fall * 3) + (o.low || 0);
  // (its head comes no lower than the sand, however far it has sunk)
  const hx = x0 + bw - 2 + bite, hy = Math.min(top + a.hy + breath + toss + hang - rise(bw - 1) + 2 * bite, -H.deep), ax = hx + H.at[0], ay = hy + H.at[1], fy = top - rise(bw - 1);
  if (wolf) { bsLimb(x0 + bw - 5, fy + 4, 9, hx + 3, hy + 4.5, 8, 4, 11); bsLimb(x0 + bw - 5, fy + 0.5, 2, hx + 2, hy + 1, 2, 21, 0); for (let k = 0; k < 3; k++) bsPut(hx + k, hy + 8 + (k & 1), 11); }
  else if (lion) bsMap(F.mane, hx - 10, hy - 3, 0, -1);
  else if (bear) {
    bsLimb(x0 + bw - 6, fy + 5.5, 13, hx + 3, hy + 6, 11, 4, 2);
    bsMap(F.shag, x0 + 20, top - 4 - rise(20), -tilt / (bw - 1));
  }
  else bsLimb(x0 + bw - 5, fy + 6, 11, hx + 2, hy + 5.5, 10, 4, 2);
  const jaw = bite ? H.snap : open ? H.open : null;
  bsMap(jaw ? H.shut.slice(0, H.from) : H.shut, ax, ay, lean, undefined, savage ? H.ears : 0, beastTorn(o.g, H));
  if (savage) { bsRun(ax - 1, ay + 3, 5, 3); bsRun(ax, ay + 4, 3, BT.ear); }      // its ears laid back
  if (jaw) bsMap(jaw, ax, ay + H.from, lean);
  beastMarks(o.g, H, ax, ay, lean);
  if (blink) { bsPut(ax + H.eye[0], ay + H.eye[1], bear ? 3 : 2); if (!bear) bsPut(ax + H.eye[0] - 1, ay + H.eye[1], 2); }
  if (maul) leg(false, true);      // the blow passes in front of its muzzle
}
// A beast that is down: on its side on the sand, its back to the far side and its legs out toward whoever looks,
// its head let down before it with its nose on the ground, its eye shut and its tongue out.
function beastLies(o, kind, a) {
  const F = BEAST_FORM[kind], H = BEAST_HEAD[kind], wolf = kind === 'wolf', lion = kind === 'lion', bear = kind === 'bear', boar = kind === 'boar', bw = a.bw, x0 = -(bw >> 1), L = F.legs[0];
  // Its shoulder and head come down together. The upper paws slide out and stay where they come to rest.
  const p = 1 - clamp(o.pitch || 0, 0, 1);
  const lift = p < FALL_CONTACT ? 1 - (p / FALL_CONTACT) ** 2 : 0;
  const bump = p < FALL_CONTACT ? 0 : Math.sin(Math.PI * (p - FALL_CONTACT) / (1 - FALL_CONTACT));
  const heave = Math.round(lift * (wolf ? 4 : 5) + bump + (o.settle || 0));
  // its tail, out on the sand behind it
  if (wolf) bsMap(F.flat, x0 - 11, -4);
  else if (lion) { bsMap(F.flat, x0 - 14, -4); bsMap(F.tuft, x0 - 17, -5); }
  else if (boar) { bsLimb(x0, -4, 1.2, x0 - 3, -2, 1.2, 3, 0); bsPut(x0 - 4, -2, 18); }
  // its body, a mound from the line of its back down to the sand
  for (let i = 0; i < bw; i++) {
    const ty = Math.round(bsLine(F.low, i) - heave * (0.5 + 0.5 * i / (bw - 1)));
    _bsTop[i] = ty; _bsBot[i] = -1;
    for (let y = ty; y <= -1; y++) bsPut(x0 + i, y, beastCoat(kind, i, y - ty, -1 - y, -ty, bw));
    if (boar) beastCrest(x0, i, ty, bw, true);
  }
  beastCuts(x0, bw, o.hurt);
  // its head: the back of it as high as the neck it comes from, and leaning down to its nose
  const lean = H.lean, hx = x0 + bw - 2, ax = hx + H.at[0] + 1, ay = _bsTop[bw - 1] - 1 - (H.shut.length - H.rows);
  if (lion) bsMap(F.spread, hx - 10, ay - 2);
  else if (bear) { bsLimb(x0 + bw - 6, -6, 11, hx + 3, ay + 8, 10, 4, 2); bsMap(F.shag, x0 + 20, -15 - heave, 0.18, -1); }
  else bsLimb(x0 + bw - 5, -4, wolf ? 6 : 8, hx + 2, ay + (wolf ? 8 : 7), wolf ? 6 : 8, 4, wolf ? 11 : 2);
  bsMap(H.shut, ax, ay, lean, 2, H.ears, beastTorn(o.g, H)); beastMarks(o.g, H, ax, ay, lean);
  if (H.ears) { bsPut(ax + 1, ay + H.ears, 3); bsPut(ax, ay + H.ears + 1, 3); bsPut(ax - 1, ay + H.ears + 1, 2); }      // (its ears, laid back)
  const ey = ay + H.eye[1] + Math.round(lean * H.eye[0]);
  bsRun(ax + H.eye[0] - 1, ey, 2, BT.ink);
  bsPut(ax + H.lick[0], ay + H.lick[1] + Math.round(lean * H.lick[0]), BT.tongue); bsPut(ax + H.lick[0] + 1, ay + H.lick[1] + Math.round(lean * H.lick[0]) + 1, BT.tongue);
  // its legs, out before it on the sand: the pair it lies on, and over them the pair that is uppermost
  for (const up of [0, 1]) for (const hind of [1, 0]) {
    const at = hind ? F.hip : F.sho, w = hind ? F.hind : F.fore, w2 = w[w.length - 1], t = up ? L[0] : L[1], te = up ? L[1] : Math.max(1, L[1] - 1), lt = up ? L[2] : L[3];
    const rx = x0 + at[0] + (hind ? 1 : -2) + up * 2.5, ry = -3 - up, far = F.lies - 3 * lift, ex = rx + far, ey2 = 2 - up;
    if (hind) { bsLimb(rx, ry, w[0] * 0.55, rx + far * 0.55, ey2 - 2, w[1], t, te, -1); bsLimb(rx + far * 0.55, ey2 - 2, w[1], ex, ey2, w2, lt, te, -1); }
    else bsLimb(rx, ry, w[0], ex, ey2, w2, t, te, -1);
    const fx = Math.round(ex - w2 / 2);
    bsPaw(F, fx, ey2, boar ? BT.hoof : L[4], up);
    if (up && bear) bearClaws(fx + F.paw, ey2, false);
  }
}

// A man's likeness for the close-ups of a fight (the card before it, the cut-in of an ability, the reckoning after it,
// the small frames of the plates and of the card beside a man): the bust the rest of the game knows him by (drawBust,
// in art.js), where it was the small figure of the sand drawn many times its size, a block to the dot. He is painted
// alone, without the wall of his portrait, in his side's colours and bare-headed once his helmet has been struck from
// his head, on a sheet of 48 dots by 56 that is kept for him; with it go the same shape in white, for the instant of
// a blow, and in black, for the shade he casts on the ground of a card. A beast's is its own head, painted the same
// way. Nothing where there are no portraits (the rules run without art.js, and without a page) or for a man who has
// no face of his own: those are shown as the figure of the sand, as all were. (close: another man stands close at
// his right, as in a band on the card before a fight. Of two weapons he then has the one at his left, the other would
// be across that man's face. snarl: a beast with its mouth open and its teeth showing, as it is when it strikes.)
const CLOSE_UPS = new WeakMap();
function closeUp(B, f, close, snarl) {
  const g = f.g, wild = !!g.beast;
  if (!wild && !g.look || typeof drawBust === 'undefined' || typeof document === 'undefined') return null;
  const key = (f.noHelm ? 'bare ' : '') + (close && !wild ? 'close ' : '') + (snarl && wild ? 'snarl ' : '') + B.col[f.team];
  let kept = CLOSE_UPS.get(f);
  if (!kept) CLOSE_UPS.set(f, kept = {});
  if (!kept[key]) {
    const sheet = () => Object.assign(document.createElement('canvas'), { width: 48, height: 56 });
    const b = kept[key] = { cv: sheet(), lit: sheet(), dark: sheet() };
    drawBust(b.cv.getContext('2d'), g, B.col[f.team], B.colD[f.team], null, { alone: true, bare: !!f.noHelm, left: !!close, snarl: !!snarl });
    for (const [c, ink] of [[b.lit, '#ffffff'], [b.dark, '#000000']]) { const x = c.getContext('2d'); x.drawImage(b.cv, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = ink; x.fillRect(0, 0, 48, 56); }
  }
  return kept[key];
}
// The two small frames of a fighter show the same expression, including when the fight is paused to look at him.
function fightFace(B, f) {
  return closeUp(B, f, false, f.g.beast && !out(f) && !B.over && beastSnarl(f.g.cls, f.state === 'windup', f.atkAnim, f.pose));
}
// The size a dot of a likeness really gets on the interface's picture where d of its units is asked for: a whole
// number of the canvas's pixels, so that every dot of the face comes out as wide as the next.
function bustDot(ctx, d) { const u = ctx.canvas.width / 320; return Math.max(1, Math.round(d * u)) / u; }
// Lays a likeness on the interface's picture, its top left dot at x, y (moved to a pixel of the canvas), d of the
// interface's units to the dot. o.win: the part of it that is laid, in its dots (as faceWindow gives it), where that
// is not all of it; o.as: 'lit' or 'dark', the shape of him in white or in black in place of him; o.a: how much of it shows.
function layBust(ctx, bust, x, y, d, o) {
  const u = ctx.canvas.width / 320, s = bustDot(ctx, d), w = o && o.win || { x: 0, y: 0, w: 48, h: 56 }, a = ctx.globalAlpha;
  if (o && o.a !== undefined) ctx.globalAlpha = a * o.a;
  ctx.drawImage(bust[o && o.as || 'cv'], w.x, w.y, w.w, w.h, Math.round(x * u) / u, Math.round(y * u) / u, w.w * s, w.h * s);
  ctx.globalAlpha = a;
}

// A small picture from the interface's icon maps (art.js), drawn on the fight's own canvas.
function drawIcon(ctx, name, x, y, s) {
  const map = typeof ICONS !== 'undefined' && ICONS[name];
  if (!map) return;
  map.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = ART_PAL[row[i]]; if (c) { ctx.fillStyle = c; ctx.fillRect(x + i * s, y + j * s, s, s); } } });
}
const STYLE_COL = { str: '#e2695c', agi: '#ffd24a', skl: '#8fc0ff' };

// Without a likeness, put the figure from the sand directly over its name.
// Measure the outline, including the crest, the reach of the weapon or the tail.
function introFigure(ctx, o, x, foot, width) {
  const S = _spr; S.n = 0;
  if (o.g.beast) beastRects(o); else spriteRects(o);
  let l = 0, r = 0, top = 0, bottom = 0;
  for (let i = 0; i < S.n; i++) if (S.ink[i]) {
    l = Math.min(l, S.x[i] - 1); r = Math.max(r, S.x[i] + S.w[i] + 1);
    top = Math.min(top, S.y[i] - 1); bottom = Math.max(bottom, S.y[i] + S.h[i] + 1);
  }
  const z = Math.min(o.g.beast ? 2 : 1.2, (width - 5) / (r - l), 53 / (bottom - top));
  ctx.save(); ctx.translate(x - (r + l) * z / 2, foot - 1 - bottom * z); ctx.scale(z, z);
  drawSprite(ctx, o);
  ctx.restore();
}

// The same cloth, gold and lettering are used on the way in, over the fight and at the salute.
function arenaName(B) {
  if (B.wild) return $t('province.renderWilds.head.the_province');
  if (B.blunt) return $t('main.helpModal.pages.practice');
  return TIERS[clamp(THEMES.indexOf(B.theme), 0, TIERS.length - 1)].name;
}
function arenaSide(B, t) {
  return B.names && B.names[t] || (t ? $t('combat.drawHud.title.their_side') : $t('combat.drawHud.title.your_side'));
}
function arenaWash(ctx, x, y, w, h, colors, across) {
  const g = ctx.createLinearGradient(x, y, across ? x + w : x, across ? y : y + h);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
function arenaRule(ctx, x, y, w) {
  arenaWash(ctx, x, y, w, 0.3, ['#e1ae5600', '#e1ae56', '#ffdda0', '#e1ae56', '#e1ae5600'], true);
}
function arenaLabel(ctx, str, x, y, width, size, color, rule) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const title = hudFit(ctx, String(str).toUpperCase(), width, size, Math.min(3.5, size), HUD_FONT);
  ctx.fillStyle = '#160704da'; ctx.fillText(title, x, y + 0.45, width);
  ctx.fillStyle = color || '#ffedc5'; ctx.fillText(title, x, y, width);
  if (!rule) return;
  const gap = ctx.measureText(title).width / 2 + 4, span = width / 2 - gap;
  if (span > 3) for (const side of [-1, 1]) {
    const tip = x + side * gap, cy = y - size * 0.36;
    arenaRule(ctx, side < 0 ? tip - span : tip, cy, span);
    ctx.save(); ctx.translate(tip, cy); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ffdb90'; ctx.fillRect(-0.7, -0.7, 1.4, 1.4); ctx.restore();
  }
}
function arenaLaurel(ctx, x, y, width, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size); ctx.fillStyle = '#f6c974';
  ctx.beginPath();
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = i * 0.28 - 1.12, u = side * (width / size + 0.3 * Math.cos(a)), v = 0.47 * Math.sin(a);
    for (const d of [-1, 1]) {
      const dx = side * (0.085 * Math.sin(a) + d * 0.065), dy = -0.125 * Math.cos(a) + d * 0.035 * Math.sin(a);
      ctx.moveTo(u, v); ctx.lineTo(u + dx * 0.45 - 0.026, v + dy * 0.5); ctx.lineTo(u + dx, v + dy); ctx.lineTo(u + dx * 0.55 + 0.026, v + dy * 0.5); ctx.closePath();
    }
  }
  ctx.fill(); ctx.restore();
}
function arenaBlade(ctx) {
  ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0.9, -3); ctx.lineTo(0.5, 2); ctx.lineTo(-0.5, 2); ctx.lineTo(-0.9, -3); ctx.fill();
  ctx.fillRect(-2.3, 1.5, 4.6, 0.8); ctx.fillRect(-0.4, 2, 0.8, 2.5); ctx.fillRect(-0.75, 4, 1.5, 0.8);
}
function arenaStandard(ctx, B, t, x, y, w, h) {
  ctx.save(); ctx.translate(x, y); ctx.scale(w / 20, h / 30);
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.lineTo(10, 23); ctx.lineTo(0, 30); ctx.lineTo(-10, 23); ctx.closePath();
  ctx.fillStyle = B.colD[t]; ctx.fill(); ctx.strokeStyle = '#facf80'; ctx.lineWidth = 0.45; ctx.stroke();
  ctx.save(); ctx.clip();
  const c = B.col[t], d = B.colD[t];
  arenaWash(ctx, -10, 0, 20, 30, [d, c, d, c, d, c, d], true);
  arenaWash(ctx, -10, 0, 20, 30, ['#1c090d10', '#13030a77']);
  ctx.fillStyle = '#fcd67c99'; ctx.fillRect(-8.5, 0, 0.25, 24); ctx.fillRect(8.25, 0, 0.25, 24);
  ctx.restore();
  arenaWash(ctx, -12, -0.5, 24, 1, ['#ffe5a1', '#a6611f']);
  ctx.fillStyle = '#ffdb88';
  for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 12, 0); ctx.rotate(Math.PI / 4); ctx.fillRect(-0.8, -0.8, 1.6, 1.6); ctx.restore(); }
  ctx.translate(0, 11); arenaLaurel(ctx, 0, 0.6, 2.8, 11);
  if (t) {
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(side * 4.5, -3.5); ctx.lineTo(side * 3, 0); ctx.lineTo(side * 1, 0.8); ctx.lineTo(side * 1.5, 3); ctx.lineTo(0, 2); ctx.fill();
    }
    ctx.fillRect(-0.7, -3, 1.4, 3); ctx.fillRect(-1.6, -3, 1.4, 0.8);
  } else arenaBlade(ctx);
  ctx.translate(0, 13); ctx.rotate(Math.PI / 4); ctx.fillRect(-0.6, -0.6, 1.2, 1.2);
  ctx.restore();
}

// The sides come through the gates of the arena. One arch holds a whole
// rank at first. As the men part each gets his own arch and name below it.
function introGate(ctx, center, width, col, dark) {
  const left = center - width / 2, right = left + width;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const stone = mixHex(dark, '#3d2330', 0.55), edge = mixHex(col, '#ffce8c', 0.35);
  arenaWash(ctx, left, 54, width, 58, ['#180e15', dark, col, dark]);
  arenaWash(ctx, left, 54, width, 58, ['#1209138f', '#fff4ab17', '#1209138f'], true);
  const rx = width / 2 - 2, ry = Math.min(21, rx);
  // Lay the stones in steps. The stone in the crown takes the light.
  for (const s of [-1, 1]) {
    const x = s < 0 ? left : right;
    for (let i = 0; i < 12; i++) {
      const a = i / 12, b = (i + 1) / 12, h = Math.round(ry * (1 - Math.sqrt(1 - b * b)));
      const u = center + s * Math.round(rx * a), w = s * (Math.round(rx * b) - Math.round(rx * a));
      R(u, 54, w, h + 1, '#20141b'); R(u, 55 + h, w, 2, i % 3 ? stone : dark);
      R(u, 57 + h, w, 0.5, edge);
    }
    R(x, 54, -s * 2, 58, '#29191d'); R(x - s, 58 + ry, -s, 54 - ry, stone);
    R(x, 57 + ry, -s * 3, 1, '#b88854'); R(x, 58 + ry, -s * 3, 1, '#523029');
    R(x, 108, -s * 3, 4, '#442522'); R(x, 108, -s * 3, 0.5, '#cd904f');
  }
  R(center - 2, 54, 4, 3, '#9f6234'); R(center - 1, 55, 2, 3, '#e5b363');
  R(center - 2, 54, 4, 1, '#ffdf92');
}

// The house colours run down the turned ends of the band. The brass
// pins keep their places as the faces move out across the gallery.
function introBand(ctx, center, col, dark) {
  const x = center - 68;
  arenaWash(ctx, x, 41, 136, 13, [dark, col, dark], true);
  arenaWash(ctx, x, 41, 136, 13, ['#230d1160', '#15070cb7']);
  arenaWash(ctx, x, 54, 136, 81, ['#291920', '#120b0e', '#1e1115']);
  arenaWash(ctx, x + 2, 113, 132, 21, [dark + '38', col + '2a', dark + '38'], true);
  for (const y of [41, 53, 112, 134]) {
    arenaWash(ctx, x, y, 136, 1, ['#754329', '#ffcf81', '#9f693b', '#ffcf81', '#754329'], true);
  }
  for (const s of [-1, 1]) {
    const a = center + 68 * s;
    ctx.fillStyle = '#8c562f'; ctx.fillRect(a, 42, -s, 92);
    ctx.fillStyle = col; ctx.fillRect(a - s, 54, -s * 3, 58);
    ctx.fillStyle = dark; ctx.fillRect(a - 2 * s, 54, -s * 2, 58);
    for (const y of [47, 112, 134]) {
      ctx.fillStyle = '#67351e'; ctx.fillRect(a - s, y - 2, -4 * s, 4);
      ctx.fillStyle = '#d69a54'; ctx.fillRect(a - 2 * s, y - 1, -2 * s, 2);
      ctx.fillStyle = '#ffefb0'; ctx.fillRect(a - 2 * s, y - 1, -s, 1);
    }
  }
}

// Set a long word in slightly narrower letters before shortening it.
function introLabel(ctx, line, x, y, width, size, col) {
  ctx.font = 'bold 3.5px ' + HUD_FONT;
  const fit = clamp(ctx.measureText(line.toUpperCase()).width, width, width * 1.34);
  ctx.save(); ctx.translate(x, y); ctx.scale(width / fit, 1);
  arenaLabel(ctx, line, 0, 0, fit, size, col);
  ctx.restore();
}

// A name with several words may take both lines on a narrow plate.
function introName(ctx, name, x, width, size) {
  const str = name.trim().toUpperCase();
  const label = (line, y, z) => introLabel(ctx, line, x, y, width, z);
  ctx.font = 'bold 4px ' + HUD_FONT;
  if (ctx.measureText(str).width > width && str.includes(' ')) {
    let at = 0, best = Infinity;
    for (let i = 1; i < str.length - 1; i++) if (str[i] === ' ') {
      const w = Math.max(ctx.measureText(str.slice(0, i)).width, ctx.measureText(str.slice(i + 1)).width);
      if (w < best) { at = i; best = w; }
    }
    if (at) {
      label(str.slice(0, at), 118, 4.25);
      label(str.slice(at + 1), 123, 4.25);
      return;
    }
  }
  label(str, 121.5, size);
}

// Two blades cross behind the bronze shield when the sides meet.
function introClash(ctx, clash, vs, count) {
  const k = Math.min(1, clash / 0.16), gold = '#efb459', light = '#ffedb3';
  ctx.save(); ctx.translate(160, 88);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(0, -4 - 5 * (1 - k)); ctx.rotate(s * (0.24 + 0.28 * k));
    R(-1.5, -27, 3, 42, '#5b5155'); R(-1, -28, 2, 43, '#9fb7c7'); R(-1, -28, 1, 42, '#fff3d4');
    R(-0.5, -30, 1, 2, '#fff3d4');
    R(-5, 15, 10, 2, '#b57535'); R(-5, 15, 10, 1, light); R(-1.5, 17, 3, 7, '#6b3020');
    for (let y = 17; y < 24; y += 2) R(-1.5, y, 3, 1, '#c2823f');
    R(-2, 24, 4, 2, gold); R(-1, 26, 2, 1, '#aa6329');
    ctx.restore();
  }
  ctx.translate(0, Math.round(6 * (1 - k)));
  const shield = (r, c) => {
    R(-r, -r + 3, 2 * r, r + 1, c);
    R(2 - r, 1 - r, 2 * r - 4, 2, c);
    R(6 - r, -r, 2 * r - 12, 1, c);
    for (let i = 1; i < r; i += 2) R(i - r, 3 + i, 2 * (r - i), 2, c);
  };
  shield(14, '#47251b'); shield(13, gold); shield(12, '#965126'); shield(11, '#381921'); shield(10, '#1d0e14');
  for (const s of [-1, 1]) {
    R(2 * s, -12, 5 * s, 1, light); R(12 * s, -8, s, 4, light);
    for (let i = 0; i < 4; i++) R((10 - 2 * i) * s, 6 + 2 * i, 2 * s, 1, light);
  }
  for (const y of [-9, 9]) { R(-1, y - 1, 2, 3, gold); R(-2, y, 4, 1, light); }
  arenaLabel(ctx, vs, 0, 3.5, 19, 10, k < 1 ? '#ffffff' : light);
  ctx.restore();
  arenaLabel(ctx, count, 160, 123, 27, 5.25, light);
  if (clash >= 0.45) return;
  ctx.save(); ctx.globalAlpha *= 1 - clash / 0.45;
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI / 7 + 0.3, r = 13 + clash * (56 + 14 * (i % 4));
    R(160 + Math.round(Math.cos(a) * r), 88 + Math.round(Math.sin(a) * r), 1 + i % 2, 1.5, i % 2 ? light : gold);
  }
  ctx.restore();
}

// As the standards drop the two ranks come in from the sides. Leave a place
// under each face for its own name and school, and the middle for the clash.
function drawIntro(ctx, B, T) {
  const ti = B.introDur - B.intro, cl = v => clamp(v, 0, 1);
  const e = 1 - Math.pow(1 - cl((ti - 0.3) / 0.45), 3), o = Math.pow(cl((0.55 - B.intro) / 0.45), 2), live = Math.min(e, 1 - o);
  if (live <= 0) return;
  const side = t => B.fighters.filter(f => f.team === t), one = t => side(t).length === 1 ? side(t)[0] : null;
  const power = t => side(t).reduce((n, q) => n + q.g.stats.str + q.g.stats.agi + q.g.stats.skl, 0);
  const beast = t => side(t).some(f => f.g.beast);
  const clash = ti - 0.75, jolt = clash >= 0 && clash < 0.3 ? 1 - clash / 0.3 : 0;
  const bot = 112, mid = 160;
  ctx.save(); ctx.globalAlpha = live;
  arenaWash(ctx, 0, 0, 320, 74, ['#100709', '#100709', '#10070900', '#100709', '#100709'], true);
  arenaWash(ctx, 0, 0, 320, 180, ['#16090ac9', '#16090a99', '#140a0efe', '#10080aff', '#10080aff', '#170b0df7', '#140a0bf7']);
  arenaRule(ctx, 0, 4, 320); arenaRule(ctx, 0, 176, 320);
  for (const x of [0, 320]) {
    const s = x ? -1 : 1;
    arenaWash(ctx, x, 4, 112 * s, 172, ['#60212645', '#31131900'], true);
    for (let i = 0; i < 13; i++) {
      const u = x + s * (5 + 8 * i);
      ctx.fillStyle = '#865535'; ctx.fillRect(u, 169, 6 * s, 1); ctx.fillRect(u, 170, s, 4);
      ctx.fillRect(u, 173, 4 * s, 1); ctx.fillRect(u + 3 * s, 171, s, 2);
      ctx.fillStyle = '#cb9453'; ctx.fillRect(u + 5 * s, 170, s, 4);
    }
  }
  if (typeof G !== 'undefined' && G && !B.duo) arenaLabel(ctx, $t('province.provDial.week_day', { day: G.day }), 160, 15, 82, 4, '#ffdc91', true);
  arenaLabel(ctx, arenaName(B), 160, 28, 186, 10, '#ffdd90', true);
  for (const t of [0, 1]) {
    const dir = t ? -1 : 1, off = -dir * ((1 - e) * 170 + o * 170) + (jolt ? Math.round(Math.sin(ti * 90 + t) * jolt * 2) : 0);
    const fs = side(t), col = B.col[t], colD = B.colD[t], center = (t ? 244 : 76) + off;
    arenaStandard(ctx, B, t, t ? 290 : 30, 4 - (1 - live) * 38, 25, 35);
    introBand(ctx, center, col, colD);
    // A beast shows its teeth as the sides meet. With no likenesses the rank
    // is made of figures from the sand, spaced by the length of each beast.
    const first = fs.slice(0, 4), n = first.length, busts = first.map((f, i) => closeUp(B, f, t ? i < n - 1 : i > 0, clash >= 0 && clash < 0.6)), faces = n > 0 && busts.every(Boolean);
    // (a beast's head is half as wide again as a man's: three with a beast among them stand as four do, smaller, so that each face is seen past the one before it)
    const small = n > 3 || n === 3 && first.some(f => f.g.beast);
    // They enter shoulder to shoulder with the names beside the rank. Once
    // the sides have met, the rank opens and the names settle under each face.
    const spread = faces && n > 1 ? cl((ti - B.introDur * 0.4) / 0.5) : 1;
    const open = spread * spread * (3 - 2 * spread), pitch = 126 / Math.max(n, 1);
    const place = i => center + dir * ((n - 1) / 2 - i) * pitch;
    const stride = small ? 15.5 : n === 2 ? 30 : 20, dot = n === 1 ? 1.25 : small ? 0.75 : 1;
    const shoulder = i => center + dir * (Math.min(20, -62 + 48 * dot + (n - 1) * stride) - 24 * dot - i * stride);
    if (open < 1) introGate(ctx, center, 126, col, colD);
    ctx.globalAlpha = live * open;
    if (open > 0) for (let j = 0; j < n; j++) introGate(ctx, place(j), pitch, col, colD);
    // The short roll at the inner edge clears before a face moves through it.
    if (open < 0.25) {
      ctx.globalAlpha = live * (1 - 4 * open);
      const tx = center + 41 * dir;
      arenaWash(ctx, tx - 21, 63, 42, 44, ['#180c1200', '#180c12bc', '#180c12bc', '#180c1200']);
      first.forEach((f, i) => introLabel(ctx, f.g.beast ? f.c.name : f.g.name, tx, 87 + (i - (n - 1) / 2) * 9, 40, 4.5));
    }
    ctx.globalAlpha = live;
    ctx.save(); ctx.beginPath(); ctx.rect(center - 63, 54, 126, bot - 54); ctx.clip();
    if (faces) for (let j = 0; j < n; j++) {
      const i = t ? n - 1 - j : j, cx = shoulder(i) * (1 - open) + place(i) * open;
      const x = cx - 24 * dot, y = n === 1 ? 54 : bot - 56 * dot, span = 48 * dot * (1 - open) + (pitch - 0.5) * open;
      ctx.save(); ctx.beginPath(); ctx.rect(cx - span / 2, 50, span, bot - 50); ctx.clip();
      layBust(ctx, busts[i], x + 1.5, y + 1, dot, { as: 'dark', a: 0.3 });
      layBust(ctx, busts[i], x, y, dot, clash >= 0 && clash < 0.08 ? { as: 'lit' } : null);
      ctx.restore();
    }
    if (!faces) first.forEach((f, i) => {
      introFigure(ctx, { x: 0, y: 0, facing: dir, g: f.g, team: f.team, col, colD, moving: false, walk: 0, clock: T + i, atkAnim: 0, flash: clash >= 0 && clash < 0.08 ? 1 : 0, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: f.noHelm, cheer: n === 1 && clash > 0.5 && clash < 1.5 && !f.g.beast ? T : 0 }, place(i), bot, pitch);
    });
    ctx.restore();
    ctx.globalAlpha = live;
    arenaWash(ctx, center - 63, 100, 126, 12, ['#140a0c00', '#140a0cad']);
    first.forEach((f, i) => {
      const x = place(i);
      if (i) {
        ctx.fillStyle = '#945c3e'; ctx.fillRect(x + dir * pitch / 2, 115, 0.5, 17);
      }
      // The mark of the weapon or the beast gives way to its owner's name.
      if (open < 0.4) {
        ctx.globalAlpha = live * (1 - open / 0.4);
        const mark = FATAL_MARK[fatalKind(f)];
        for (let v = 0; v < mark.length; v++) {
          ctx.fillStyle = v < 3 ? '#fff1b7' : '#e2ac5b';
          for (let u = 0; u < mark[v].length; u++) if (mark[v][u] === '#') ctx.fillRect(x - 4.5 + u, 115.5 + v, 1, 1);
        }
      }
      if (open > 0.4) {
        ctx.globalAlpha = live * cl((open - 0.4) * 2.5);
        introName(ctx, f.g.beast ? f.c.name : f.g.name, x, pitch - 2, n === 1 ? 6 : 5);
      }
      ctx.globalAlpha = live;
      introLabel(ctx, f.g.beast ? $t('combat.drawIntro.a_beast') : f.c.name, x, 130, pitch - 2, 4, '#efc083');
    });
    ctx.globalAlpha = live;
    arenaLabel(ctx, arenaSide(B, t), center, 50, 122, 7, '#fff1cf', true);
    const f = one(t);
    if (!beast(t)) {
      const str = f ? $t('combat.drawIntro.power_power_v', { power: power(t), v: f.style ? STAT_NAMES[f.style].toUpperCase() : $t('combat.drawIntro.no_style') }) : $t('combat.drawIntro.length_fighters_power_power', { length: fs.length, power: power(t) });
      arenaLabel(ctx, str, center, 144, 118, 5, '#ffda90', true);
    }
    if (f && !f.g.beast && (f.g.wins || f.g.losses)) arenaLabel(ctx, $t('combat.drawIntro.v_won_v2_lost', { v: f.g.wins || 0, v2: f.g.losses || 0 }), center, 152, 93, 4.25, '#e6cdae');
    if (fs.length > n) arenaLabel(ctx, '+ ' + fs.slice(n).map(q => q.g.beast ? q.c.name : q.g.name).join(', '), center, 152, 118, 4.25);
  }
  if (clash >= 0 && !o) introClash(ctx, clash, $t('main.startFight.vs'), side(0).length + ' × ' + side(1).length);
  // A duel also tells which style has the edge.
  if (ti > 1.15) {
    ctx.globalAlpha = cl((ti - 1.15) / 0.35) * live;
    const a = one(0), b = one(1); let word = null, wc = '#f1e6c8';
    if (a && b && a.style && b.style && a.style !== b.style) {
      const mine = STYLE_BEATS[a.style] === b.style, theirs = STYLE_BEATS[b.style] === a.style;
      if (mine || theirs) { const w = mine ? a.style : b.style, l = mine ? b.style : a.style; word = $t('combat.drawIntro.stat_names_beats_stat_names2', { STAT_NAMES: STAT_NAMES[w].toUpperCase(), STAT_NAMES2: STAT_NAMES[l].toUpperCase() }); wc = mixHex(B.col[mine ? 0 : 1], '#ffefcf', 0.55); }
    }
    if (word) arenaLabel(ctx, word, mid, 162, 100, 4.5, wc, true);
    if (B.death) arenaLabel(ctx, $t('combat.drawIntro.str.sine_missione_to_the_death'), mid, 38, 146, 4.5, '#ffa68c', true);
    ctx.globalAlpha = 1;
  }
  if (ti > 1.6 && !o) { ctx.font = '4px Consolas, monospace'; ctx.textAlign = 'center'; edgedText(ctx, $t('combat.drawIntro.click_to_skip'), 160, 171.5, '#e8dcc0', 0.4); }
  ctx.restore();
}

// Once the last man has been judged the victor comes forward for the salute.
function arenaResult(B) {
  const wt = B.winner;
  if (B.endWord === undefined) {               // how it was settled, fixed the moment it is first told
    const d = B.lastDown && B.lastDown.team !== wt ? B.lastDown : null, gave = B.fighters.filter(f => f.team !== wt && f.yielded);
    if (B.decision) B.endWord = $t('combat.drawOutro.on_the_editors_decision');
    else if (d) {
      const name = (d.g.beast ? $t('combat.drawIntro.the_name', { name: d.c.name }) : d.g.name).toUpperCase();
      B.endWord = d.yielded ? $t('combat.drawOutro.name_yields', { name }) : name + ' ' + (d.g.beast ? $t('combat.drawOutro.is_slain') : $t('combat.drawOutro.is_down'));
    } else B.endWord = gave.length > 1 ? $t('combat.drawOutro.they_yield') : gave.length ? $t('combat.drawOutro.name_yields', { name: gave[0].g.name.toUpperCase() }) : '';
    const side = B.fighters.filter(f => f.team === wt), up = side.filter(f => !out(f));
    B.hero = (up.length ? up : side).slice().sort((a, b) => b.dmgDealt - a.dmgDealt)[0] || null;
  }
  return B.cardAt === undefined || !B.hero ? 0 : 1 - Math.pow(1 - clamp((B.outro - B.cardAt) / 0.4, 0, 1), 3);
}

// He carries the same cuts into the salute as he had at the last exchange.
function fightMarks(f) {
  return {
    noHelm: f.noHelm, hamstrung: f.hamstrung, armWound: f.armWound, shieldDmg: f.shieldHits >= 9 ? 2 : f.shieldHits >= 4 ? 1 : 0,
    hurt: f.hp < f.maxHp * 0.3 ? 3 : f.hp < f.maxHp * 0.55 ? 2 : f.hp < f.maxHp * 0.8 ? 1 : 0,
    weary: f.weakT > 0 ? 1 : clamp(((f.g.fatigue || 0) - 60) / 30, 0, 1),
    // The decision can already be in the book while the editor keeps him waiting.
    spared: f.fate === 'spared' && f.revealed, dead: f.fate === 'dead' && (f.revealed || !f.revealAt),
  };
}
// A last picture, held after the verdict. The man salutes in the middle of the
// sand without moving anyone in the battle. The winner of a hunt may be a beast.
function arenaSalute(ctx, B, T, amount) {
  const h = B.hero, beast = h.g.beast, box = beast && beastBox(h.g);
  const zoom = beast ? Math.min(2, 84 / (box.fore + box.aft), 73 / box.tall) : 1.55;
  ctx.save(); ctx.globalAlpha = amount;
  const light = ctx.createRadialGradient(213, 115, 10, 213, 115, 202);
  light.addColorStop(0, B.winner ? '#31151a11' : '#ffcd648a'); light.addColorStop(0.36, '#230a0c5a'); light.addColorStop(1, '#14060bd1');
  ctx.fillStyle = light; ctx.fillRect(0, 0, 428, 240);
  ctx.translate(213, 153); ctx.scale(zoom, zoom);
  drawSprite(ctx, { x: 0, y: 0, facing: h.team ? -1 : 1, g: h.g, team: h.team, col: B.col[h.team], colD: B.colD[h.team],
    moving: false, walk: 0, clock: T, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0, shadow: { len: 6, a: 0.36, sil: true },
    ...fightMarks(h), cheer: T });
  ctx.restore();
}

function drawOutro(ctx, B, ca) {
  const o = B.outro, won = B.winner === 0, cl = v => clamp(v, 0, 1), wt = B.winner;
  if (o < 0.55) return;
  const e = 1 - Math.pow(1 - cl((o - 0.55) / 0.3), 3), h = B.hero;
  ctx.save(); ctx.globalAlpha = e;
  arenaWash(ctx, 0, 0, 320, 63, ['#10080bf5', '#16090da9', '#13070900']);
  arenaRule(ctx, 0, 4, 320);
  arenaLabel(ctx, arenaSide(B, wt), 160, 15, 122, 5, '#ffdea2', true);
  // While the editor is still judging the fallen, leave the box and the
  // verdicts clear. The standards come down once his work is done.
  if (ca > 0) for (const x of [30, 290]) arenaStandard(ctx, B, wt, x, 4 - (1 - ca) * 38, 25, 35);
  const msg = (won ? $t('main.finishFight.victory') : $t('main.finishFight.defeat')).toUpperCase();
  const gold = ctx.createLinearGradient(0, 18, 0, 36);
  gold.addColorStop(0, '#fff5ce'); gold.addColorStop(0.42, won ? '#ffe9a6' : '#ffa69b'); gold.addColorStop(1, won ? '#d89235' : '#be4939');
  const age = cl((o - 0.65) / 0.32);
  ctx.globalAlpha = age;
  arenaLabel(ctx, msg, 160, 34 - 7 * (1 - age), 125, 20, gold);
  if (won) arenaLaurel(ctx, 160, 26, Math.min(64, ctx.measureText(msg).width / 2 + 6), 22);
  if (B.endWord && o > 1) arenaLabel(ctx, B.endWord, 160, 42, 164, 4.5);

  if (ca > 0) {
    ctx.globalAlpha = ca;
    const cy = 125 + (1 - ca) * 60, k = cl((o - B.cardAt - 0.3) / 0.7);
    arenaWash(ctx, 0, cy - 19, 320, 74, ['#15070900', '#130709dd', '#10090afa', '#10090afa']);
    for (const y of [cy, cy + 32]) arenaRule(ctx, 26, y, 268);
    const hb = closeUp(B, h), x = 39;
    ctx.save(); ctx.beginPath(); ctx.rect(x, cy + 4, 24, 24); ctx.clip();
    arenaWash(ctx, x, cy + 4, 24, 24, [B.colD[wt], B.col[wt]]);
    if (hb) {
      layBust(ctx, hb, x + 0.75, cy + 4.5, 0.5, { as: 'dark', a: 0.4 });
      layBust(ctx, hb, x, cy + 4, 0.5);
    } else hudFace(ctx, B, h, x, cy + 4, 24, 24, B.clock);
    ctx.restore(); ctx.strokeStyle = '#e7b261'; ctx.lineWidth = 0.4; ctx.strokeRect(x, cy + 4, 24, 24);
    const side = B.fighters.filter(f => f.team === wt);
    const title = side.length > 1 ? (won ? $t('combat.drawOutro.hero_of_the_fight') : $t('combat.drawOutro.their_best')) : won ? $t('combat.drawOutro.the_victor') : $t('combat.drawOutro.your_conqueror');
    arenaLabel(ctx, title, 93, cy + 12, 54, 3.75, '#eac083');
    arenaLabel(ctx, h.g.beast ? $t('combat.resolveAttack.the_name', { name: h.c.name }) : h.g.name, 93, cy + 23, 54, 8);
    // what he did, counted up
    const stats = [[$t('main.finishFight.damage_dealt'), Math.round(h.dmgDealt)], [$t('combat.drawOutro.stats.best_blow'), Math.round(h.best)],
      [$t('main.finishFight.damage_taken'), Math.round(h.dmgTaken)], [$t('codex.CODEX_SECTIONS.abilities'), Object.values(h.used || {}).reduce((a, b) => a + b, 0)]];
    stats.forEach(([lab, val], i) => {
      const sx = 145 + i * 40;
      ctx.fillStyle = '#d0944855'; ctx.fillRect(sx - 20, cy + 8, 0.25, 16);
      arenaLabel(ctx, Math.round(val * k), sx, cy + 16, 27, 8, i === 2 ? '#f8b188' : '#ffda83');
      arenaLabel(ctx, lab, sx, cy + 22.5, 38, 3.5);
    });
    // and the fight as a whole
    const mine = B.fighters.filter(f => f.team === 0), up = mine.filter(f => !out(f)).length, secs = Math.round(B.time);
    const avg = B.time > 0 ? B.excSum / B.time : 0, parts = [`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`];
    if (mine.length > 1) parts.push($t('combat.drawOutro.up_of_length_of_yours_standing', { up, length: mine.length }));
    if (!B.wild && !B.hunt) parts.push(avg > 0.55 ? $t('combat.drawOutro.the_crowd_roars') : avg > 0.3 ? $t('combat.drawOutro.the_crowd_is_pleased') : $t('combat.drawOutro.the_crowd_wanted_more'));
    arenaLabel(ctx, parts.join('   ·   '), 160, cy + 44, 176, 3.75, '#ffdd9a', true);
    if (o > B.cardAt + 1) arenaLabel(ctx, $t('combat.drawOutro.click_to_go_on'), 160, cy + 51, 84, 3.5);
  }
  ctx.restore();
}

// The close-up is in the picture's own dots. Bring the attacker within reach and back again, keeping
// the fallen man where he fell. On the rim, leave room behind the attacker for the backswing.
function fatalFrame(B) {
  const c = B.kill || B.fatal, f = c.f, a = c.kind === 'none' ? null : c.by, move = FATALS[c.kind];
  const t = B.kill ? c.t - KILL_ZOOM : c.t, age = t - c.second;
  const enter = poseEase(1 + t / KILL_ZOOM), leave = poseEase((c.dur - t) / 0.44), weight = enter * leave;
  const x = f.x * 2, y = f.y * 2, dir = c.dir;
  const reach = move.reach || 0;
  const progress = poseEase((t + KILL_ZOOM) / 0.43) * leave;
  const spring = t < 0 ? poseEase(-t / 0.24) : poseEase(fatalMotion(age) / 0.48);
  const ax = a ? a.x * 2 + (x - dir * (reach + 5 * spring) - a.x * 2) * progress : x;
  const ay = a ? a.y * 2 + (y - a.y * 2) * progress : y;
  const fall = fatalMotion(age), since = age >= 0 ? age : t;
  const slam = c.low ? 0 : clamp((fall - FATAL_FALL - FALL_CONTACT * FALL_LIE) / 0.16, 0, 1);
  const impact = a && since > 0 ? poseEase(since / 0.055) * poseEase(1 - since / (age < 0 ? c.second : 0.52)) : 0;
  const kick = !a || since < 0 ? 0 : Math.sin(since * 56) * Math.max(0, 1 - since / 0.22);
  const burst = !a || since < 0 ? 0 : poseEase(1 - since / 0.33);
  const sink = c.low ? 1 : poseEase((fall - 0.17) / 0.58);
  const focusX = (x + ax) / 2 - (a && a.g.beast ? dir * 6 * progress : 0);
  const focusY = y - 21 + 10 * sink;
  return { c, a, move, t, age, x, y, dir, ax, ay, weight, leave, kick, impact, fall, slam, burst, sink, focusX, focusY };
}

// Draw the same fighter, equipment and shadows as in the rest of the fight. Only these copies of
// the drawing flags change. The next exchange starts from the actual positions on the sand.
function drawFatalPair(ctx, shot, spr) {
  const { c, a, move, t, age, dir, ax, ay, weight, leave, impact, fall } = shot;
  const v = spr(c.f), down = c.low || fall >= FATAL_FALL;
  // A man already on the ground stays there. One asking for mercy falls from his knees.
  Object.assign(v, { down, falling: !down, yielded: c.knee && t < 0, facing: c.low || !a ? v.facing : -dir,
    fallP: c.knee ? 0.52 + 0.48 * poseEase(fall / FATAL_FALL) : poseEase(fall / FATAL_FALL),
    pitch: c.low ? 0 : clamp(1 - (fall - FATAL_FALL) / FALL_LIE, 0, 1), settle: c.low ? impact : 0,
    flash: 0, cheer: 0, moving: false,
    abil: null, windup: false, atkU: 1, hit: 0, guarding: false, guard: 0, gath: 0 });
  if (c.kind === 'retiarius' && t > -0.14 && leave > 0.3) v.snare = leave;
  v.pose = sprPose(v);
  if (!down && a) {
    // The blow snaps him back. A hook, the net or a wolf's jaws wrench him forward as the attacker pulls away.
    const p = v.pose, haul = c.kind === 'thraex' || c.kind === 'retiarius' || c.kind === 'wolf';
    const pull = haul ? Math.sin(Math.PI * clamp((fall - 0.055) / 0.31, 0, 1)) : 0;
    const force = (c.knee ? 0.65 : 1) * impact;
    p.px -= 2 * force; p.lean += 5 * pull - 5 * force; p.ht -= 2 * force; p.hx -= force;
    p.sy += 5 * force; p.a1 += 28 * force; p.av += 36 * force; p.py += 3 * pull;
    if (!c.knee && (c.kind === 'hoplomachus' || c.kind === 'boar')) {
      p.lift += 5 * force; p.ffy += 4 * force; p.bfy += 2 * force;
    }
    if (haul) { p.px += 3 * pull; p.hy += 2 * pull; }
    if (c.kind === 'dimachaerus' && age < 0) { p.lean += 6 * force; p.ht += 3 * force; }
  }
  drawSprite(ctx, v);
  if (!a) return;

  const o = spr(a), twin = c.kind === 'dimachaerus', shield = c.kind === 'murmillo';
  const second = twin && t > 0.08, swing = second ? 'left' : move.swing;
  const beat = shield || second ? age : t;
  const follow = fatalMotion(beat), loaded = poseEase((beat + (second ? 0.16 : 0.46)) / (second ? 0.16 : 0.46));
  const original = o.pose;
  Object.assign(o, { x: ax, y: ay, facing: dir, moving: false, cheer: 0, flash: 0, guard: 0, guarding: false,
    beat: 0, hit: 0, recoil: 0, gath: 0, slip: 0, abil: null, netOut: c.kind === 'retiarius', engaged: 1, swingK: swing, swing: second ? 1 : 0,
    windup: beat < 0, windP: loaded, atkU: clamp(follow / 0.48, 0, 1), atkAnim: clamp(1 - follow / 0.45, 0, 1) });
  if (a.g.beast) {
    const leap = Math.sin(Math.PI * clamp((t + 0.24) / 0.48, 0, 1));
    o.y -= leap * (c.kind === 'boar' || c.low || c.knee ? 0 : c.kind === 'wolf' ? 6 : 4);
    // The wolf gives ground with the drag. The boar gathers itself and comes through in a rush.
    const tug = c.kind === 'wolf' ? 5 * Math.sin(Math.PI * clamp(fall / 0.46, 0, 1)) : 0;
    const rush = c.kind === 'boar' ? 9 * poseEase((t + 0.46) / 0.18) * poseEase(-t / 0.23) : 0;
    o.x += dir * (impact * (c.kind === 'wolf' ? 3 : 6) - tug - rush);
    if (rush) { o.moving = true; o.walk = 24 * t; }
    if (c.low || c.knee) {
      // Lower the chest and muzzle together when the victim is already on the sand.
      const dip = poseEase(1 + t / 0.16) * poseEase(1 - follow / 0.44) * (c.low ? 1 : 0.4);
      o.falling = true; o.fallP = 0.55 * dip;
      o.low = Math.round((c.kind === 'claw' ? 11 : 7) * dip);
    }
  } else {
    const p = o.pose = sprPose(o);
    if (shield) {       // his shield goes first, and the short thrust comes from behind it
      const push = poseEase(1 + t / 0.2) * poseEase(1 - t / 0.28);
      p.sx += 8 * push; p.sy -= 4 * push; p.st = p.st * (1 - push) + 2 * push;
      p.lean += 4 * push; p.px += 3 * push; p.ffx += 4 * push;
    }
    // Drive the point home, then rip it free as his knees give.
    const drive = (shield && age < 0 ? 0 : impact) * (c.low ? 0.5 : 1);
    p.px += 2 * drive; p.lean += 2 * drive; p.ffx += 4 * drive;
    if (c.kind === 'hoplomachus') { p.av -= 13 * drive; p.wl += 3 * drive; p.sy += 2 * drive; }
    if (c.kind === 'thraex') { p.a1 -= 18 * drive; p.a2 -= 21 * drive; p.av -= 22 * drive; p.sx -= 2 * drive; }
    if (c.kind === 'retiarius') {
      const thrust = poseEase(1 + t / 0.16) * poseEase(1 - follow / 0.43);
      poseMix(p, { a1: 9, a2: -2, av: 4, wl: 5, b1: 125, b2: 6 }, thrust);
    }
    if (twin && !second) { p.a1 -= 14 * drive; p.av -= 20 * drive; }
    if (second) { p.b2 -= 15 * drive; p.bv -= 25 * drive; }
    // Follow the target down with the point. A hooked blade comes over the top of the guard.
    const low = (c.low ? 1 : c.knee ? 0.42 : 0) * poseEase(1 + beat / 0.17) * poseEase(1 - follow / 0.43);
    p.py += 4 * low; p.lean += 3 * low;
    if (second) { p.b1 += 23 * low; p.b2 += 30 * low; p.bv += 40 * low; }
    else { p.a1 += 22 * low; p.a2 += 26 * low; p.av += (c.kind === 'thraex' ? 12 : 30) * low; }
    if (original) poseMix(p, original, 1 - weight);
  }
  drawSprite(ctx, o);
  if (c.kind === 'retiarius' && t < -0.14) {
    drawNets(ctx, { projs: [{ from: { x: ax / 2, y: ay / 2, facing: dir }, to: c.f, hit: true, k: (t + KILL_ZOOM) / (KILL_ZOOM - 0.14) }] });
  }
  // The blade leaves the same trail as a normal swing, stretched in time around contact.
  // A thrust driven home in the close-up has its own height in the hand (finishUp).
  if (a.g.beast && follow >= 0 && follow < 0.26) {
    drawVfx(ctx, { vfx: [{ k: 'maul', kind: a.g.cls, x: ax / 2, y: (ay + (o.low || 0)) / 2, dir, t: follow, dur: 0.26 }] }, false);
  } else if (follow >= 0 && follow < 0.18 && swing) {
    const sv = SWING[swing].vfx, lower = c.low ? 11 : c.knee ? 5 : 0;
    drawVfx(ctx, { vfx: [{ ...sv, up: sv.finishUp || sv.up, k: sv.jab ? 'jab' : 'swing', t: follow, dur: 0.18, dir,
      x: ax / 2, y: (ay + lower) / 2, len: move.reach / 2, col: '#fff0cd' }] }, false);
  }
}

// The flash runs out behind the two figures. Steel leaves long slivers, the boss a
// shorter spray, a claw three parallel cuts. The landing stirs sand on either side.
function fatalLight(ctx, shot) {
  const { c, x, y, dir, age, burst, slam } = shot;
  if (!burst && !(slam > 0 && slam < 1)) return;
  const round = Math.round, gold = '#ffbb50', white = '#fff3c8', blue = '#a6e3f7';
  const R = (u, v, w, h, col) => {
    ctx.fillStyle = col; ctx.fillRect(round(x) + (dir > 0 ? u : 1 - u - w), round(y) + v, w, h);
  };
  const alpha = ctx.globalAlpha;
  if (burst) {
    const shield = c.kind === 'murmillo' && age < 0, claw = c.kind === 'claw';
    const steel = !shield && !shot.a.g.beast, twin = c.kind === 'dimachaerus';
    const h = c.low ? 4 : c.knee ? 13 : shield ? 28 : c.kind === 'boar' || c.kind === 'wolf' ? 16 : steel ? 23 : 26;
    const tilt = twin ? (age < 0 ? 0.5 : -0.5) : c.kind === 'thraex' || claw ? 0.6 : c.kind === 'boar' ? -0.45 : 0;
    ctx.globalAlpha = alpha * burst;
    for (let i = -2; i <= 2; i++) {
      const k = Math.abs(i), span = round((shield ? 9 : 16) + (1 - burst) * 9 - 3 * k);
      const slope = tilt + i * (shield ? 0.48 : 0.28);
      for (let j = 0; j < span; j += 2) {
        const u = j + 4 + round((1 - burst) * (k + 5)), v = round(u * slope) - h;
        if (v < -43 || v > -3) continue;
        R(u, v, 2, j < span / 2 ? 2 : 1, j < 4 ? white : steel ? blue : gold);
      }
    }
    if (claw) for (let i = 0; i < 3; i++) for (let j = 0; j < 10; j++) {
      const v = j * 2 - 14 - h;
      if (v < -1) R(1 + i * 4 + j, v, 1, 2, i === 1 ? white : gold);
    }
  }
  if (slam > 0 && slam < 1) {
    ctx.globalAlpha = alpha * (1 - slam);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const u = round((9 + 17 * slam + i) * s), v = -round((i % 4 + 1) * Math.sin(slam * Math.PI));
      R(u, v, 3, 1, i % 2 ? '#cb8542' : '#ffe0a0');
    }
  }
  ctx.globalAlpha = alpha;
}

// The mark above the sand is the weapon, the beast or the last drop of the glass.
const FATAL_MARK = {
  murmillo:    ['..#####..', '.#..#..#.', '.##.#.##.', '.#.###.#.', '.#######.', '.#.###.#.', '.##.#.##.', '.#..#..#.', '..#####..'],
  thraex:      ['....####.', '...##..##', '...#....#', '...##....', '....#....', '....#....', '..#####..', '....#....', '...##....'],
  retiarius:   ['....#....', '.#.###.#.', '##..#..##', '.#..#..#.', '..#####..', '....#....', '...###...', '....#....', '....#....'],
  hoplomachus: ['....#....', '...###...', '..##.##..', '..##.##..', '...###...', '....#....', '...###...', '....#....', '....#....'],
  dimachaerus: ['#.......#', '##.....##', '.##...##.', '..##.##..', '...###...', '.#.###.#.', '..##.##..', '.###.###.', '#.......#'],
  claw:        ['..#..#..#', '..#..#..#', '.##.##.##', '.##.##.##', '.##.##.##', '.#..#..#.', '.#..#..#.', '#..#..#..', '#..#..#..'],
  wolf:        ['#.......#', '##.....##', '#########', '.#######.', '.#.#.#.#.', '..#####..', '...#.#...', '...###...', '....#....'],
  boar:        ['##.....##', '.#######.', '.#######.', '..#.#.#..', '#.#####.#', '#..###..#', '.###.###.', '...###...', '..#####..'],
  none:        ['.#######.', '..#...#..', '..#####..', '...###...', '....#....', '...#.#...', '..#.#.#..', '..#####..', '.#######.'],
};

// When the full telling will not fit, divide it between words near the middle.
function fatalLines(ctx, c, move) {
  const nm = o => (o.g.beast ? $t('combat.drawFatal.nm.the_name', { name: o.c.name }) : o.g.name).toUpperCase();
  const line = c.by ? nm(c.f) + '  ' + (move.how || $t('combat.drawFatal.line.is_slain_by')) + '  ' + nm(c.by)
    : $t('combat.drawFatal.line.nm_is_dead', { nm: nm(c.f) });
  const width = ctx.measureText(line).width;
  if (width <= 276) return [line];
  let at = -1, best = width;
  for (let i = 1; i < line.length; i++) if (line[i] === ' ' && line[i - 1] !== ' ') {
    const dist = Math.abs(ctx.measureText(line.slice(0, i)).width - width / 2);
    if (dist < best) { best = dist; at = i; }
  }
  return at < 0 ? [line] : [line.slice(0, at), line.slice(at).trimStart()];
}

function drawFatal(ctx, shot) {
  const { c, t, weight, leave, move } = shot;
  if (!weight) return;
  ctx.save();
  ctx.font = 'bold 7px ' + HUD_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = fatalLines(ctx, c, move), h = Math.round(14 * weight), foot = Math.round((lines.length === 2 ? 23 : 16) * weight);
  const bar = (x, y, w, b, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, b); };
  const gold = '#e1af5e', bronze = '#956137', lit = '#fff1b7';
  // The two bands draw in together. The laurels come out from under the mark.
  bar(0, 0, 320, h, '#180e10'); bar(0, 180 - foot, 320, foot, '#180e10');
  ctx.globalAlpha = weight;
  for (const y of [h, 180 - foot - 1]) {
    bar(0, y, 320, 1, '#502922'); bar(0, y, 320, 0.5, bronze);
    bar(94, y, 132, 0.5, gold);
  }
  const mid = h - 7;
  for (const sign of [-1, 1]) {
    const at = x => 160 + sign * x;
    bar(at(11), mid, sign * 142 * weight, 0.5, '#603426');
    for (let i = 0; i < 7; i++) {
      const x = at(10 + Math.round((4 + i * 3) * weight));
      bar(x, mid - 1, sign * 2, 1, gold); bar(x + sign, mid - 2, sign * 2, 1, lit);
      bar(x, mid + 1, sign * 2, 1, bronze); bar(x + sign, mid + 2, sign * 2, 1, gold);
    }
    bar(at(9), mid - 1, sign * 2, 2, gold);
    bar(at(150), 180 - foot / 2 - 1, sign * 2, 2, gold);
    bar(at(142), 180 - foot / 2, sign * 7, 0.5, bronze);
  }
  const rows = FATAL_MARK[c.kind];
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    if (rows[y][x] === '#') bar(155.5 + x, mid - 4.5 + y, 1, 1, y < 3 || shot.burst > 0.6 ? lit : gold);
  }
  if (t >= 0 && foot > 9) {
    ctx.globalAlpha = poseEase(t / 0.12) * poseEase((leave - 0.76) / 0.24);
    ctx.fillStyle = '#ffe7b4';
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], 160, 180 - foot / 2 + (i - (lines.length - 1) / 2) * 8, 276);
  }
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,5,2,.28)'; ctx.fillRect(0, 0, 320, 180); hudPlate(ctx, 116, 77, 88, 19, { line: '#e0aa3e' }); ctx.fillStyle = 'rgba(232,194,122,.35)'; ctx.fillRect(120, 79.5, 80, 0.25); ctx.fillRect(120, 93.25, 80, 0.25); ctx.font = 'bold 11px Cinzel, Georgia, serif'; ctx.textAlign = 'center'; edgedText(ctx, 'PAUSED', 160, 90.4, '#f5d584', 0.4, '#000'); ctx.font = 'bold 4px ' + HUD_FONT; edgedText(ctx, $t('combat.drawBattle.p_to_go_on'), 160, 101, '#f2e6cc', 0.3, '#000');
}

// The card for the man the mouse is resting on. He is ringed on the sand and a line runs to the man he is fighting;
// the card stands beside him: who he is, his health and charge, what he can do in figures, what ails or aids him and
// for how long, what he has done in this fight, and the abilities he carries.
function drawInspect(ctx, B, who, T) {
  const g = who.g, w = 122, col = B.col[who.team], colD = B.colD[who.team], gone = out(who);
  const V = B.view || { z: 1, ox: 0, oy: 0 }, sx = f => f.x * Z * V.z + V.ox / SCALE, sy = f => f.y * Z * V.z + V.oy / SCALE;
  const fx = sx(who), fy = sy(who), tg = gone ? null : who.target && !out(who.target) ? who.target : null;
  ctx.save(); ctx.textBaseline = 'alphabetic';
  // on the sand: a ring under him, and a line to his man
  ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 0.6; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(T * 6);
  ctx.beginPath(); ctx.ellipse(fx, fy, 9 * V.z, 3 * V.z, 0, 0, 6.283); ctx.stroke();
  if (tg) {
    ctx.globalAlpha = 0.55; ctx.setLineDash([2, 1.5]); ctx.lineDashOffset = -T * 8; ctx.strokeStyle = col;
    ctx.beginPath(); ctx.moveTo(fx, fy - 1); ctx.lineTo(sx(tg), sy(tg) - 1); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = B.col[tg.team]; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.ellipse(sx(tg), sy(tg), 7 * V.z, 2.4 * V.z, 0, 0, 6.283); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // what goes on it
  const marks = [];
  const tm = v => v > 0 && v < 60 ? ` ${v.toFixed(v < 10 ? 1 : 0)}S` : '';
  if (who.bleed > 0) marks.push(['bleed', 'BLEEDING']); if (who.hamstrung) marks.push(['ham', 'HAMSTRUNG']); if (who.armWound) marks.push(['arm', $t('combat.drawInspect.arm_wound')]);
  if (who.snare > 0) marks.push(['net', $t('combat.drawInspect.netted_tm', { tm: tm(who.snare) })]); if (who.stun > 0.3) marks.push(['stun', $t('combat.drawInspect.stunned_tm', { tm: tm(who.stun) })]); else if (who.reel > 0) marks.push(['stun', $t('combat.drawInspect.reeling_tm', { tm: tm(who.reel) })]);
  if (who.weakT > 0) marks.push(['weak', $t('combat.drawInspect.weakened_tm', { tm: tm(who.weakT) })]); if (wallSide(B, who) && who.target && backToWall(B, who, who.target)) marks.push(['open', $t('combat.drawInspect.back_to_the_wall')]); if (who.open > 0) marks.push(['open', $t('combat.drawInspect.exposed_tm', { tm: tm(who.open) })]);
  if (who.buff) { const b = who.buff, k = b.dr > 0 || b.block ? 'GUARDED' : b.dmg > 0 ? 'FURY' : b.haste ? 'HASTE' : 'ROUSED'; marks.push(['buff', k + tm(b.t)]); }
  const traits = g.beast ? [] : (g.traits || []).map(t => TRAITS[t]).filter(Boolean).slice(0, 4);
  const pct = v => Math.round(clamp(v, 0, 1) * 100) + '%';
  const stats = [['DAMAGE', Math.round(who.dmg)], ['EVERY', who.atkTime.toFixed(2) + 'S'], ['ARMOUR', who.ward ? pct(who.ward) + (who.armor >= 0.5 ? '+' + Math.round(who.armor) : '') : Math.round(who.armor)], ['BLOCK', pct(who.block)], ['DODGE', pct(who.dodge)], ['CRIT', pct(who.crit)]];
  const mrows = Math.ceil(marks.length / 2), arows = who.abl.length;
  const h = 27 + 15 + (mrows ? mrows * 6 + 3 : 0) + (traits.length ? 8 : 0) + 9 + (arows ? arows * 6 + 7 : 0) + (tg || gone ? 7 : 0) + 2;
  // beside him, and on the side away from the man he is fighting where there is room for it
  let right = tg ? tg.x < who.x : fx < 160;
  if (right && fx + 14 + w > 318) right = false; else if (!right && fx - 14 - w < 2) right = true;
  const cx = clamp(right ? fx + 14 : fx - 14 - w, 2, 318 - w), cy = clamp(fy - h * 0.62, 14, 166 - h);
  // the card
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(cx + 1.5, cy + 1.5, w, h);
  ctx.fillStyle = 'rgba(14,9,5,.95)'; ctx.fillRect(cx, cy, w, h);
  ctx.fillStyle = '#e0aa3e'; ctx.fillRect(cx, cy, w, 0.5); ctx.fillRect(cx, cy + h - 0.5, w, 0.5); ctx.fillStyle = col; ctx.fillRect(cx, cy, 1.5, h);
  // his likeness, in a small frame
  ctx.save(); ctx.beginPath(); ctx.rect(cx + 4, cy + 3, 18, 21); ctx.clip();
  ctx.fillStyle = colD; ctx.fillRect(cx + 4, cy + 3, 18, 21); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(cx + 4, cy + 3, 18, 8);
  // (where there are no likenesses: a beast too long for the frame, a bear, is shown from its head back as far as there is room: its head and its shoulders, as a man is)
  const ib = fightFace(B, who), ibox = g.beast ? beastBox(g) : null, ilong = !!ibox && (ibox.aft + ibox.fore) * 0.55 > 18;
  if (ib) layBust(ctx, ib, cx + 4, cy + 3, 0.75, { win: faceWindow(24, 28, g) });      // (his face and his hair, as a list shows him)
  else {
    ctx.translate(cx + 13 + (ilong ? (who.team ? -1 : 1) * (8 - ibox.fore * 0.55) : 0), cy + (g.beast ? 22 : 37)); ctx.scale(g.beast ? 0.55 : 0.85, g.beast ? 0.55 : 0.85);
    drawSprite(ctx, { x: 0, y: 0, facing: who.team ? -1 : 1, g, team: who.team, col, colD, moving: false, walk: 0, clock: T, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: who.noHelm });
  }
  ctx.restore();
  ctx.strokeStyle = '#e0aa3e'; ctx.lineWidth = 0.5; ctx.strokeRect(cx + 4, cy + 3, 18, 21);
  // name, what he is, health and charge
  const tx = cx + 26, rw = w - 30;
  ctx.textAlign = 'left'; ctx.font = 'bold 6px Cinzel, Georgia, serif'; ctx.fillStyle = who.team ? '#bcd6ff' : '#ffd9d2';
  ctx.fillText((g.beast ? who.c.name : g.name).toUpperCase().slice(0, 18), tx, cy + 8);
  ctx.font = 'bold 4px Consolas, monospace'; ctx.fillStyle = '#c9b9a0';
  ctx.fillText(g.beast ? $t('combat.drawIntro.a_beast') : `${who.c.name.toUpperCase()}  ${RANKS[g.rank || 0] ? RANKS[g.rank || 0].name.toUpperCase() : ''}  ${g.wins || 0}W ${g.losses || 0}L`, tx, cy + 13);
  if (!g.beast) { if (who.style) drawIcon(ctx, who.style, cx + w - 9, cy + 2.5, 0.6); }
  const hp = clamp(who.hp / who.maxHp, 0, 1);
  ctx.fillStyle = '#3a1512'; ctx.fillRect(tx, cy + 15.5, rw, 3.5); ctx.fillStyle = col; ctx.fillRect(tx, cy + 15.5, rw * hp, 3.5); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(tx, cy + 15.5, rw * hp, 1);
  ctx.fillStyle = '#2a2418'; ctx.fillRect(tx, cy + 20.5, rw, 2.5); ctx.fillStyle = who.charge >= 100 ? '#fff0b0' : '#e0aa3e'; ctx.fillRect(tx, cy + 20.5, rw * clamp(who.charge / 100, 0, 1), 2.5);
  ctx.font = 'bold 3.5px Consolas, monospace'; ctx.fillStyle = '#fff'; ctx.textAlign = 'right';
  ctx.fillText(`${Math.max(0, Math.ceil(who.hp))} / ${who.maxHp}`, tx + rw - 1, cy + 18.5);
  edgedText(ctx, who.charge >= 100 ? 'CHARGED' : $t('combat.drawInspect.charge_charge', { charge: Math.round(who.charge) }), tx + rw - 1, cy + 22.7, '#fff6dc', 0.35);      // over a bar part gold and part dark: pale, with a dark edge
  let y = cy + 27;
  const rule = () => { ctx.fillStyle = 'rgba(224,170,62,.3)'; ctx.fillRect(cx + 4, y, w - 8, 0.4); };
  // what he can do, in figures: three and three
  rule();
  stats.forEach(([lab, val], i) => {
    const sx = cx + 5 + (i % 3) * 39, sy = y + 6 + Math.floor(i / 3) * 6.5;
    ctx.textAlign = 'left'; ctx.font = '3.5px Consolas, monospace'; ctx.fillStyle = '#a8947a'; ctx.fillText(lab, sx, sy);
    ctx.textAlign = 'right'; ctx.font = 'bold 4.5px Consolas, monospace'; ctx.fillStyle = '#f2e6cc'; ctx.fillText(val, sx + 35, sy);
  });
  y += 15;
  // what ails or aids him
  if (mrows) {
    rule();
    marks.forEach(([k, lab], i) => { const sx = cx + 5 + (i % 2) * 58, sy = y + 3 + Math.floor(i / 2) * 6; drawMark(ctx, k, sx + 0.5, sy, 0.5); ctx.textAlign = 'left'; ctx.font = 'bold 4px Consolas, monospace'; ctx.fillStyle = HUD_MARKS[k][0]; ctx.fillText(lab, sx + 5, sy + 2.6); });
    y += mrows * 6 + 3;
  }
  if (traits.length) {
    rule(); ctx.textAlign = 'left'; ctx.font = 'bold 4px Consolas, monospace'; let sx = cx + 5;
    for (const t of traits) { const nm = t.name.toUpperCase(), tw = ctx.measureText(nm).width; if (sx + tw > cx + w - 4) break; ctx.fillStyle = t.good ? '#9fd070' : '#e2897c'; ctx.fillText(nm, sx, y + 5.5); sx += tw + 5; }
    y += 8;
  }
  // what he has done in this fight
  rule(); ctx.textAlign = 'left'; ctx.font = '3.5px Consolas, monospace'; ctx.fillStyle = '#a8947a'; ctx.fillText($t('combat.drawInspect.this_fight'), cx + 5, y + 6);
  ctx.font = 'bold 4px Consolas, monospace'; ctx.fillStyle = '#f2e6cc'; ctx.fillText($t('combat.drawInspect.dmgdealt_dealt_dmgtaken_taken', { dmgDealt: Math.round(who.dmgDealt), dmgTaken: Math.round(who.dmgTaken), v: who.best ? Math.round(who.best) : '-' }), cx + 31, y + 6);
  y += 9;
  // what he carries
  if (arows) {
    rule(); ctx.font = '3.5px Consolas, monospace'; ctx.fillStyle = '#a8947a'; ctx.textAlign = 'left'; ctx.fillText('ABILITIES', cx + 5, y + 5); y += 7;
    who.abl.forEach((ab, i) => {
      const n = who.used[ab.name] || 0, sy = y + i * 6;
      if (ab.skill) drawIcon(ctx, ab.skill, cx + 5, sy - 0.4, 0.45);      // (a beast's move is of no skill and has no mark before it: its name begins at the edge)
      ctx.textAlign = 'left'; ctx.font = 'bold 4px Consolas, monospace'; ctx.fillStyle = who.lastCast === ab.id ? '#ffd24a' : '#f2e6cc'; ctx.fillText(ab.name.toUpperCase(), cx + (ab.skill ? 11 : 5), sy + 3.2);
      if (n) { ctx.textAlign = 'right'; ctx.fillStyle = '#c9b9a0'; ctx.fillText($t('combat.drawInspect.used_n', { n }), cx + w - 4, sy + 3.2); }
    });
    y += arows * 6;
  }
  if (tg || gone) {
    rule(); ctx.textAlign = 'left'; ctx.font = 'bold 4px Consolas, monospace';
    ctx.fillStyle = gone ? '#e2897c' : B.col[tg.team] === col ? '#f2e6cc' : (tg.team ? '#bcd6ff' : '#ffd9d2');
    ctx.fillText(gone ? (who.fate === 'dead' ? 'SLAIN' : who.yielded ? $t('combat.drawInspect.has_yielded') : $t('combat.drawOutro.is_down')) : $t('combat.drawInspect.fighting_v', { v: (tg.g.beast ? $t('combat.drawIntro.the_name', { name: tg.c.name }) : tg.g.name).toUpperCase() }), cx + 5, y + 5.2);
  }
  ctx.restore(); ctx.textAlign = 'center';
}

function drawCutIn(ctx, B, T) {
  // In beats, so that the whole of its time is used: the band slams across, the man draws back while the name of the
  // thing is struck out a letter at a time, then he lets fly - and the one it is meant for is seen to take it.
  const c = B.cut, f = c.f, ab = c.ab, t = c.t, d = c.dur, dir = f.team === 0 ? 1 : -1, cl = v => clamp(v, 0, 1);
  const e = 1 - Math.pow(1 - cl(t / 0.28), 2), o2 = Math.pow(cl((t - (d - 0.4)) / 0.4), 2);
  const ts = c.ts || d * 0.45, hit = t - ts;                     // when the blow is let go, and how long since
  const jolt = hit >= 0 && hit < 0.3 ? 1 - hit / 0.3 : 0, slam = t > 0.24 && t < 0.5 ? 1 - (t - 0.24) / 0.26 : 0;
  const shx = Math.round(Math.sin(t * 95) * (jolt * 3 + slam * 2)), shy = Math.round(Math.cos(t * 75) * (jolt * 2 + slam * 1.5));
  const off = dir * (-(1 - e) * 360 + o2 * 360) + shx;           // where the band is: in from its own side, out the other
  const top = 52 + shy, bot = 124 + shy, skew = 14, col = B.col[f.team], colD = B.colD[f.team];
  const acc = ab.skill ? STYLE_COL[ab.skill] : '#ffd24a', live = Math.min(e, 1 - o2);
  const tg = f.target && !out(f.target) && f.target.team !== f.team && (ab.fx.mult || ab.fx.net || ab.fx.weak) ? f.target : null;
  const fig = (g, team, facing, o) => Object.assign({ x: 0, y: 0, facing, g, team, col: B.col[team], colD: B.colD[team], moving: false, walk: 0, clock: T, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 } }, o);
  ctx.save();
  ctx.fillStyle = `rgba(8,5,2,${(0.6 * live).toFixed(3)})`; ctx.fillRect(0, 0, 320, 180);

  // ---- under the band: what the thing does, in words, and the one it is meant for ----
  const sa = cl((t - 0.8) / 0.3) * (1 - o2);
  if (sa > 0 && ab.desc) {
    ctx.font = '5px Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const lines = []; let line = '';
    for (const w of ab.desc.split(' ')) { if (line && ctx.measureText(line + ' ' + w).width > 176) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w; }
    if (line) lines.push(line);
    const sw = 190, sh = lines.length * 7 + 6, sx = dir > 0 ? 16 : 320 - 16 - sw, sy = bot + 2 - (1 - sa) * (sh + 2);
    ctx.globalAlpha = sa;
    ctx.fillStyle = 'rgba(14,8,4,.92)'; ctx.fillRect(sx, sy, sw, sh); ctx.fillStyle = acc; ctx.fillRect(dir > 0 ? sx : sx + sw - 2, sy, 2, sh); ctx.fillStyle = '#e0aa3e'; ctx.fillRect(sx, sy + sh - 0.5, sw, 0.5);
    ctx.fillStyle = '#f1e6c8'; lines.forEach((ln, i) => ctx.fillText(ln, sx + 7, sy + 8.5 + i * 7));
    ctx.globalAlpha = 1;
  }
  const ta = cl((t - 0.65) / 0.3) * (1 - o2);
  if (tg && ta > 0) {
    const pw = 64, ph = 40, px0 = (dir > 0 ? 320 - 20 - pw : 20) + dir * (1 - ta) * 90 + (jolt > 0 ? Math.round(Math.sin(t * 110) * jolt * 3) : 0), py0 = bot + 5;
    ctx.save(); ctx.globalAlpha = ta;
    ctx.fillStyle = B.colD[tg.team]; ctx.fillRect(px0, py0, pw, ph);
    const g2 = ctx.createLinearGradient(0, py0, 0, py0 + ph); g2.addColorStop(0, 'rgba(255,255,255,.14)'); g2.addColorStop(1, 'rgba(0,0,0,.4)'); ctx.fillStyle = g2; ctx.fillRect(px0, py0, pw, ph);
    ctx.beginPath(); ctx.rect(px0, py0, pw, ph); ctx.clip();
    // (where there are no likenesses: a beast longer than the panel is moved along until its head is clear of the panel's edge)
    const tfore = tg.g.beast ? Math.max(0, Math.round(beastBox(tg.g).fore * 1.45 - (pw / 2 - 3))) : 0, tb = closeUp(B, tg);
    if (tb) {                                   // (the head and shoulders of his likeness, knocked back as it lands and white for the instant of it)
      const bx = px0 + pw / 2 - 24 + dir * jolt * 5, win = { x: 0, y: 6, w: 48, h: 40 };
      layBust(ctx, tb, bx + 1.5, py0 + 1, 1, { win, as: 'dark', a: 0.3 });
      layBust(ctx, tb, bx, py0, 1, { win, as: hit >= 0 && hit < 0.12 ? 'lit' : 'cv' });
    } else {
      ctx.save(); ctx.translate(Math.round(px0 + pw / 2 + dir * (jolt * 5 + tfore)), py0 + ph + 8); ctx.scale(1.45, 1.45);
      drawSprite(ctx, fig(tg.g, tg.team, -dir, { flash: hit >= 0 && hit < 0.12 ? 1 : 0, recoil: jolt, noHelm: tg.noHelm }));
      ctx.restore();
    }
    if (jolt > 0) {                             // and the blow arriving on him
      ctx.fillStyle = `rgba(255,240,210,${(jolt * 0.55).toFixed(3)})`; ctx.fillRect(px0, py0, pw, ph);
      ctx.strokeStyle = `rgba(255,255,255,${jolt.toFixed(3)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px0 + pw / 2 - dir * 22, py0 + 4); ctx.lineTo(px0 + pw / 2 + dir * 14, py0 + ph - 4); ctx.stroke();
    }
    ctx.font = 'bold 4.5px Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(10,6,3,.75)'; ctx.fillRect(px0, py0 + ph - 8, pw, 8); ctx.fillStyle = '#f1e6c8'; ctx.fillText(tg.g.name.toUpperCase().slice(0, 20), px0 + pw / 2, py0 + ph - 2.2);
    ctx.restore();
    ctx.globalAlpha = ta; ctx.fillStyle = '#e0aa3e'; ctx.fillRect(px0, py0 - 1, pw, 1); ctx.fillRect(px0, py0 + ph, pw, 1); ctx.globalAlpha = 1;
  }

  // ---- the band, slanted ----
  const band = () => { ctx.beginPath(); ctx.moveTo(-40 + off + skew, top); ctx.lineTo(360 + off + skew, top); ctx.lineTo(360 + off - skew, bot); ctx.lineTo(-40 + off - skew, bot); ctx.closePath(); };
  band(); ctx.fillStyle = colD; ctx.fill();
  const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(0.5, col); g.addColorStop(1, 'rgba(0,0,0,.35)');
  band(); ctx.globalAlpha = 0.85; ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1;
  ctx.save(); band(); ctx.clip();
  const px = (dir > 0 ? 62 : 258) + off * 1.15, cy = (top + bot) / 2;
  // the light gathers on him while he draws back, and bursts from him when he lets go
  {
    const wind = hit < 0 ? cl((t - 0.4) / Math.max(0.2, ts - 0.4)) : 0, n = 14;
    for (let i = 0; i < n; i++) {
      const an = i / n * 6.283 + (hit < 0 ? T * 0.5 : 0.2), r0 = hit < 0 ? 150 - wind * 95 - ((T * 60 + i * 23) % 40) : 26 + hit * 240, r1 = r0 + (hit < 0 ? 46 : 70), w = 0.045;
      const al = hit < 0 ? 0.05 + wind * 0.1 : Math.max(0, 0.3 - hit * 0.55);
      if (al <= 0) continue;
      ctx.fillStyle = i % 3 ? `rgba(255,255,255,${al.toFixed(3)})` : acc; ctx.globalAlpha = i % 3 ? 1 : al * 1.6;
      ctx.beginPath(); ctx.moveTo(px + Math.cos(an) * r0, cy + Math.sin(an) * r0 * 0.6); ctx.lineTo(px + Math.cos(an - w) * r1, cy + Math.sin(an - w) * r1 * 0.6); ctx.lineTo(px + Math.cos(an + w) * r1, cy + Math.sin(an + w) * r1 * 0.6); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // streaks of speed, running the way he is going: idling while he gathers himself, tearing past once he is loosed
  const rush = hit < 0 ? 150 : 150 + Math.min(1, hit / 0.15) * 620;
  c.sx = (c.sx || 0) + rush * dir * Math.max(0, t - (c.lt || 0)); c.lt = t;
  for (let i = 0; i < 18; i++) {
    const y = top + 3 + (i * 37) % (bot - top - 6), len = (26 + (i % 4) * 16) * (hit < 0 ? 0.7 : 1.5), x = ((i * 83 + c.sx) % 440 + 440) % 440 - 60;
    ctx.fillStyle = `rgba(255,255,255,${(0.08 + (i % 3) * 0.06 + (hit >= 0 ? 0.05 : 0)).toFixed(2)})`; ctx.fillRect(x, y, len, i % 5 ? 1 : 2);
  }
  // sparks going up through it, in the colour of his school of fighting
  for (let i = 0; i < 12; i++) {
    const life = ((T * 0.5 + i * 0.137) % 1), x = ((i * 97) % 340) - 10 + off * 0.3 + Math.sin(T * 2 + i) * 3, y = bot - life * (bot - top + 6);
    ctx.globalAlpha = (1 - life) * 0.8 * live; ctx.fillStyle = i % 4 ? acc : '#fff6dc'; ctx.fillRect(Math.round(x), Math.round(y), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
  }
  ctx.globalAlpha = 1;
  // his likeness, close up: his portrait, as tall as the band from the breast up. It goes back as he gathers himself
  // and comes forward with the blow, a little larger for the instant of it, with its shape in white behind it; a
  // beast opens its mouth as it springs. Where there are no likenesses it is the figure the sand shows, drawing
  // back and then letting fly.
  {
    const wind = hit < 0 ? cl((t - 0.5) / Math.max(0.2, ts - 0.5)) : 0, lunge = hit < 0 ? -wind * 5 : 12 * Math.max(0.45, 1 - hit * 1.4);
    const zoom = 2.5 + (hit >= 0 ? 0.3 * Math.max(0, 1 - hit / 0.5) : wind * 0.08), fx = Math.round(px + dir * lunge), breath = hit < 0 ? Math.sin(T * 5) * 0.4 : 0;
    const pose = hit < 0 ? (t > 0.5 ? { windup: true, windP: wind } : {}) : { atkAnim: Math.max(0.6, 1 - hit * 0.9) };
    // (A man stands with his feet well below the band, so that it holds him from the waist up. A beast stands lower
    // than he does, and standing there showed the top of its back and nothing else. The band cuts its legs off four pixels
    // below the belly and no higher: all of it but its feet is seen, and its head stays in the band when it is lowered to spring.)
    const fbox = f.g.beast ? beastBox(f.g) : null, drop = fbox ? Math.round(Math.max(0, BEAST_ART[f.g.cls].lh - 4) * 2.5) : 44;
    const cb = closeUp(B, f, false, hit >= -0.3);
    if (cb) {
      const d = bustDot(ctx, 1.5 * (1 + (hit >= 0 ? 0.12 * Math.max(0, 1 - hit / 0.5) : 0))), bx = px + dir * lunge - 24 * d, by = top + 1 - (d - 1.5) * 22;
      if (hit >= 0 && hit < 0.6) for (let q = 2; q >= 1; q--) layBust(ctx, cb, bx - dir * 9 * q, by, d, { as: 'lit', a: 0.3 * (1 - hit / 0.6) / q });
      layBust(ctx, cb, bx + 2, by + 1.5, d, { as: 'dark', a: 0.3 });
      layBust(ctx, cb, bx, by, d, hit >= 0 && hit < 0.07 ? { as: 'lit' } : null);
    } else {
      ctx.save(); ctx.translate(fx, bot + drop + Math.round(breath)); ctx.scale(zoom, zoom);
      if (hit >= 0 && hit < 0.6) for (let q = 2; q >= 1; q--) { ctx.globalAlpha = 0.3 * (1 - hit / 0.6) / q; drawSprite(ctx, fig(f.g, f.team, dir, Object.assign({ x: -dir * 6 * q, flash: 1, noHelm: f.noHelm }, pose))); }
      ctx.globalAlpha = 1; drawSprite(ctx, fig(f.g, f.team, dir, Object.assign({ flash: hit >= 0 && hit < 0.07 ? 1 : 0, noHelm: f.noHelm }, pose)));
      ctx.restore();
    }
    if (hit >= 0 && hit < 0.32) {               // the stroke itself, across the whole band: it leaves from the front of him, which on a beast is its nose and on a portrait its shoulder
      const k = hit / 0.32, x0 = px + dir * ((cb ? 30 : fbox ? fbox.fore * 2.5 : 18) + k * 60);
      ctx.globalAlpha = 1 - k;
      for (const [w, cc, dx] of [[9, acc, -dir * 5], [5, '#ffffff', 0]]) { ctx.strokeStyle = cc; ctx.lineWidth = w * (1 - k * 0.6); ctx.beginPath(); ctx.moveTo(x0 + dx + dir * 26, top - 4); ctx.quadraticCurveTo(x0 + dx + dir * 46, cy, x0 + dx - dir * 6, bot + 4); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  // gold along both edges, a line of his style's colour inside them, and the time it has left running along the foot
  const ex = Math.min(0, off) - 4, ew = 328 + Math.abs(off);
  ctx.fillStyle = '#e0aa3e'; ctx.fillRect(ex, top - 2, ew, 2); ctx.fillRect(ex, bot, ew, 2);
  ctx.fillStyle = '#fff0b0'; ctx.fillRect(ex, top - 2, ew, 0.5);
  ctx.globalAlpha = 0.8 * live; ctx.fillStyle = acc; ctx.fillRect(ex, top + 1.5, ew, 0.7); ctx.fillRect(ex, bot - 2.2, ew, 0.7); ctx.globalAlpha = 1;
  { const w = 320 * cl(t / d); ctx.fillStyle = '#fff6dc'; ctx.globalAlpha = live; ctx.fillRect(dir > 0 ? 0 : 320 - w, bot + 0.5, w, 1); ctx.globalAlpha = 1; }
  // the name of it, struck out a letter at a time
  const tx = (dir > 0 ? 204 : 116) - off * 0.55, name = ab.name.toUpperCase(), ny = 92 + shy;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  let size = 19; ctx.font = `bold ${size}px Cinzel, Georgia, serif`;
  while (size > 9 && ctx.measureText(name).width > 176) { size--; ctx.font = `bold ${size}px Cinzel, Georgia, serif`; }
  const nw = ctx.measureText(name).width, step = Math.min(0.045, 0.6 / name.length), t0 = 0.4, done = t0 + name.length * step;
  for (let i = 0; i < name.length; i++) {
    const age = t - t0 - i * step; if (age < 0) break;
    const pop = age < 0.14 ? 1 - age / 0.14 : 0, x = tx - nw / 2 + ctx.measureText(name.slice(0, i)).width, y = ny - pop * 4;
    ctx.fillStyle = 'rgba(20,10,4,.85)'; ctx.fillText(name[i], x + 1, y + 1.5);
    ctx.fillStyle = pop > 0.4 || (hit >= 0 && hit < 0.12) ? '#ffffff' : '#fff6dc'; ctx.fillText(name[i], x, y);
  }
  const ua = cl((t - done) / 0.25);
  if (ua > 0) {                                 // ruled off beneath, from the middle outward, and then who and by what art
    ctx.fillStyle = acc; ctx.fillRect(tx - nw / 2 * ua, ny + 3, nw * ua, 1); ctx.fillStyle = '#fff6dc'; ctx.fillRect(tx - nw / 4 * ua, ny + 3, nw / 2 * ua, 0.5);
    ctx.globalAlpha = ua; ctx.textAlign = 'center';
    ctx.font = 'bold 6px Consolas, monospace';
    const sub = f.g.beast ? f.g.name.toUpperCase() : `${f.g.name.toUpperCase()}${ab.skill ? '  -  ' + STAT_NAMES[ab.skill].toUpperCase() : ''}`, sw = ctx.measureText(sub).width;
    ctx.fillStyle = 'rgba(20,10,4,.6)'; ctx.fillRect(tx - sw / 2 - 9, ny + 8, sw + 18, 10);
    if (ab.skill) drawIcon(ctx, ab.skill, tx - sw / 2 - 7, ny + 10.5, 0.5);
    ctx.fillStyle = acc; ctx.fillText(sub, tx + 3, ny + 15.5);
    ctx.globalAlpha = 1;
  }
  // light: as the band lands, as the blow goes, and as the band leaves
  const fl = Math.max(slam * 0.3, hit >= 0 && hit < 0.18 ? 0.5 * (1 - hit / 0.18) : 0, o2 > 0.1 ? 0.45 * (1 - o2) * (o2 < 0.5 ? o2 * 2 : 1) : 0);
  if (fl > 0.01) { ctx.fillStyle = `rgba(255,248,228,${fl.toFixed(3)})`; ctx.fillRect(0, 0, 320, 180); }
  if (t > 1.2 && !o2) { ctx.font = '4px Consolas, monospace'; ctx.textAlign = dir > 0 ? 'right' : 'left'; edgedText(ctx, $t('combat.drawIntro.click_to_skip'), dir > 0 ? 316 : 4, top - 5, '#e8dcc0', 0.4); }
  ctx.restore();
}

// What ails or aids a man, as small pictures: a drop for bleeding, a boot for a cut leg, a blade for a hurt arm, a mesh
// for the net, a star for a daze, an arrow down for weakness and up for a rousing, a mark for a man left open.
const HUD_MARKS = {
  bleed: ['#ff3a2a', '..#..', '.###.', '#####', '#####', '.###.'],
  ham:   ['#ffd24a', '..##.', '..##.', '..##.', '.###.', '####.'],
  arm:   ['#ff9a3a', '..#..', '..#..', '..#..', '.###.', '..#..'],
  net:   ['#d8c79a', '#.#.#', '.#.#.', '#.#.#', '.#.#.', '#.#.#'],
  stun:  ['#ffffff', '.#.#.', '#####', '.###.', '#####', '.#.#.'],
  weak:  ['#b0a690', '.###.', '.###.', '#####', '.###.', '..#..'],
  buff:  ['#6aa8ff', '..#..', '.###.', '#####', '.###.', '.###.'],
  open:  ['#ff8a4a', '#####', '#...#', '#.#.#', '#...#', '#####'],
  // and for the lines of the telling: an ability, a wound, a telling blow, a man down, a man dead, a yielding, a sparing
  l_ability: ['#ffd24a', '.#.#.', '#####', '.###.', '#####', '.#.#.'],
  l_wound:   ['#ff8a5a', '..#..', '.###.', '#####', '#####', '.###.'],
  l_hit:     ['#fff0c8', '..#..', '.###.', '#####', '.###.', '..#..'],
  l_down:    ['#ff9a8a', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  l_dead:    ['#ff4a3a', '.###.', '#.#.#', '#####', '.###.', '.#.#.'],
  l_yield:   ['#c9b9a0', '####.', '####.', '####.', '#....', '#....'],
  l_spared:  ['#ffffff', '.#.#.', '#####', '#####', '.###.', '..#..'],
};
function hudMarks(f) {
  const m = [];
  if (f.bleed > 0) m.push('bleed'); if (f.hamstrung) m.push('ham'); if (f.armWound) m.push('arm'); if (f.snare > 0) m.push('net');
  if (f.stun > 0.3 || f.reel > 0) m.push('stun'); if (f.weakT > 0) m.push('weak'); if (f.open > 0) m.push('open'); if (f.buff) m.push('buff');
  return m;
}
function drawMark(ctx, k, x, y, u) {            // u: the size of one of its dots
  const m = HUD_MARKS[k];
  ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.fillRect(x - u, y - u, u * 7, u * 7);
  ctx.fillStyle = m[0];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (m[r + 1][c] === '#') ctx.fillRect(x + c * u, y + r * u, u, u);
}
// The health a bar shows lags the health a man has, so that what a blow took is seen for a moment before it goes.
function hudLag(B) {
  const T = B.clock, dt = clamp(T - (B.hudT === undefined ? T : B.hudT), 0, 0.1); B.hudT = T;
  for (const f of B.fighters) {
    if (f.hudHp === undefined || f.hudHp < f.hp) f.hudHp = f.hp;
    else if (f.hudHp > f.hp) { if (f.flash > 0) f.hudHold = 0.35; f.hudHold = Math.max(0, (f.hudHold || 0) - dt); if (!f.hudHold) f.hudHp = Math.max(f.hp, f.hudHp - f.maxHp * 0.6 * dt); }
  }
}
// The furniture of the interface, drawn on the fight's own canvas in interface units (320 by 180). A plate is a slab of
// dark stone with a bronze line round it and a light along its upper edge; a gauge is a trough cut into one, with a fill
// that is lit from above. Everything the fight shows over the sand is made of these two.
const HUD_BRONZE = '#a8793a', HUD_BRONZE_L = '#e8c27a', HUD_EDGE = '#120b08', HUD_INK = '#f2e6cc', HUD_DIM = '#b5a892';
const HUD_FONT = $t('combat.HUD_FONT.cinzel_georgia_serif'), HUD_NUM = $t('combat.HUD_NUM.consolas_monospace');
function hudPlate(ctx, x, y, w, h, o) {
  o = o || {};
  ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.fillRect(x + 0.75, y + 1, w, h);                                  // the shadow it throws
  ctx.fillStyle = HUD_EDGE; ctx.fillRect(x - 0.25, y - 0.25, w + 0.5, h + 0.5);
  ctx.fillStyle = o.line || HUD_BRONZE; ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, o.top || '#2e2118'); g.addColorStop(1, o.bot || '#150e09');
  ctx.fillStyle = g; ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = o.line ? 'rgba(255,255,255,.35)' : HUD_BRONZE_L; ctx.globalAlpha *= 0.7; ctx.fillRect(x, y, w, 0.25); ctx.globalAlpha /= 0.7;
}
function hudGauge(ctx, x, y, w, h, frac, col, o) {
  o = o || {};
  // A dot of the glass is a quarter of a unit. Count from the fixed end,
  // including the cuts in the metal, so the two plates read the same way.
  const length = v => Math.round(w * clamp(v, 0, 1) * 4) / 4, fill = length(frac);
  const R = (u, v, a, b, ink) => { ctx.fillStyle = ink; ctx.fillRect(x + (o.right ? w - u - a : u), y + v, a, b); };
  const thin = h < 1, rim = o.rim || (o.ready ? '#fff1a2' : HUD_BRONZE);
  R(-0.5, -0.5, w + 1, h + 1, '#0a0604');
  R(0, 0, w, h, o.trough || '#3a1512');
  R(0, 0, w, 0.25, '#00000066');
  if (!thin) {
    R(0, -0.5, w, 0.25, o.rim || '#865630');
    for (const u of [-0.5, w + 0.25]) {
      R(u, -0.25, 0.25, h + 0.5, rim);
      R(u, -0.25, 0.25, 0.5, HUD_BRONZE_L);
    }
  } else if (o.ready) {
    R(-0.5, 0, 0.25, h, rim); R(w + 0.25, 0, 0.25, h, rim);
  }
  // The ivory left by a blow is scored across, then turns to amber as
  // it draws back. Its cuts stay put even while both ends are moving.
  const last = o.lag > frac ? length(o.lag) : fill;
  if (last > fill) {
    R(fill, 0, last - fill, h, o.hold ? '#fff0c8' : '#e4a461');
    R(fill, h - 0.25, last - fill, 0.25, '#995233');
    for (let u = Math.floor(fill / 3) * 3; u < last; u += 3) {
      for (let v = 0.25; v < h; v += 0.25) {
        const at = u + h - v;
        if (at >= fill && at < last) R(at, v - 0.25, 0.25, 0.25, '#a35532');
      }
    }
    R(last - 0.25, 0, 0.25, h, '#fff7df');
  }
  if (fill > 0) {
    R(0, 0, fill, h, col);
    R(0, 0, fill, 0.25, o.ready ? '#fffce4' : '#ffffff59');
    if (h > 0.5) R(0, h - 0.25, fill, 0.25, '#1a060875');
    if (fill < w) R(fill - 0.25, 0, 0.25, h, last > fill ? '#591b18' : '#ffefd9bd');
  }
  for (let i = 1; i < o.ticks; i++) {
    const u = length(i / o.ticks);
    R(u - 0.25, 0, 0.25, h, '#150905a8');
    R(u, 0, 0.25, thin ? h : 0.5, u < fill ? '#fff2ac' : '#aa7b45');
  }
}

// The rim flashes with the face. When he has less than a quarter left
// the light in his own colour beats alike on the plate and over his head.
function hudHealth(ctx, B, f, x, y, w, h, right) {
  const frac = clamp(f.hp / f.maxHp, 0, 1), col = B.col[f.team], pulse = frac < 0.25 && Math.sin(B.clock * 7) > 0;
  const lag = clamp((f.hudHp === undefined ? f.hp : f.hudHp) / f.maxHp, 0, 1);
  const rim = f.flash > HIT_WHITE ? '#fff7df' : f.flash > 0 ? '#ff6848' : pulse ? '#ff9a64' : null;
  hudGauge(ctx, x, y, w, h, frac, pulse ? shade(col, 1.35) : col, { lag, hold: f.hudHold > 0, rim, right });
}
// A line of lettering made to fit: it is drawn smaller before it is cut short.
function hudFit(ctx, str, max, size, min, face, weight) {
  let z = size; const f = () => { ctx.font = (weight || 'bold') + ' ' + z + 'px ' + face; };
  f(); while (z > min && ctx.measureText(str).width > max) { z -= 0.25; f(); }
  while (str.length > 3 && ctx.measureText(str).width > max) str = str.slice(0, -2).trimEnd() + '…';
  return str;
}
// A man's head and shoulders in a small frame, as the sand shows him.
function hudFace(ctx, B, f, x, y, w, h, T, lit) {
  const g = f.g, gone = out(f);
  ctx.fillStyle = HUD_EDGE; ctx.fillRect(x - 0.5, y - 0.5, w + 1, h + 1);
  ctx.fillStyle = lit || HUD_BRONZE; ctx.fillRect(x - 0.25, y - 0.25, w + 0.5, h + 0.5);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = B.colD[f.team]; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y, w, h * 0.4);
  const b = fightFace(B, f);
  if (b) layBust(ctx, b, x, y, 0.25, { win: faceWindow(Math.round(w * 4), Math.round(h * 4), f.g), as: !gone && f.flash > HIT_WHITE ? 'lit' : 'cv' });      // (his face alone, a quarter of a unit to the dot, white as he is hit)
  else {
    const k = g.beast ? 0.3 : 0.6, box = g.beast ? beastBox(g) : null, great = !!box && (box.aft + box.fore) * k > w + 1;      // (great: a bear, too long for the frame. It is shown from its head back as far as there is room)
    ctx.translate(x + w / 2 + (great ? (f.team ? -1 : 1) * (w / 2 - 0.5 - box.fore * k) : g.beast ? 0 : (f.team ? 0.6 : -0.6)), y + (g.beast ? h + 1 : h * 2.42)); ctx.scale(k, k);
    drawSprite(ctx, { x: 0, y: 0, facing: f.team ? -1 : 1, g, team: f.team, col: B.col[f.team], colD: B.colD[f.team], moving: false, walk: 0, clock: 0, atkAnim: 0, flash: gone ? 0 : f.flash, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: f.noHelm });
  }
  ctx.restore();
  if (gone) { ctx.fillStyle = 'rgba(14,9,6,.62)'; ctx.fillRect(x, y, w, h); }
}
// The moment (askMoment), for the eye. The picture is dimmed. Each blow in it is a swipe, drawn from where it comes
// in to the man it is made at: red for a blow at the player's man, gold for his own. Round the player's man, while
// he has not answered, a ring that runs down is the time he has left. And the dome, once it is up: a crescent that
// far round the man, on the side it was raised, with the one line out to it from him. When the moment is over they
// are all seen MOMENT_FADE seconds longer (B.momentWas), the dome white if the blow was turned on it.
// How much of its old thickness the raised dome keeps across the top of its arc.
const DOME_TOP = 0.1;
const DOME_R = 15, SWIPE_LEN = 31, MOMENT_ZOOM = 1.7, MOMENT_ZOOM_OWN = 1.35;
function guardWay(B, f) {
  const M = B.moment || B.momentWas;
  return M && M.d === f && M.said && !M.said.step ? M.said.way : null;
}
function drawMoment(ctx, B, M) {
  const over = B.moment !== M, gone = over ? clamp((M.gone || 0) / MOMENT_FADE, 0, 1) : 0, d = M.d;
  const cx = d.x * Z, cy = d.y * Z - d.tall * FINE / SCALE * 0.5, al = 1 - gone, rad = Math.PI / 180;
  ctx.save();
  ctx.fillStyle = `rgba(14,22,48,${(0.4 * clamp(M.age / 0.12, 0, 1) * al).toFixed(3)})`; ctx.fillRect(-600, -600, 1800, 1500);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (M.mine && !M.said && !over) {
    const k = clamp(M.left / M.dur, 0, 1), top = -Math.PI / 2;
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(cx, cy, DOME_R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = k > 0.35 ? '#6fd3ff' : '#ff8a5a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, DOME_R, top, top + Math.PI * 2 * k); ctx.stroke();
  }
  ctx.globalAlpha = al;
  for (const b of M.blows) {
    const n = b.pts.length - 1, upTo = clamp(M.age / 0.14, 0, 1) * n, P = [];
    for (let i = 0; i <= n && i < upTo + 1; i++) { const p = b.pts[i], q = b.pts[Math.max(0, i - 1)], s = i <= upTo ? 1 : upTo - (i - 1); P.push([cx + (q[0] + (p[0] - q[0]) * s) * SWIPE_LEN, cy + (q[1] + (p[1] - q[1]) * s) * SWIPE_LEN]); }
    const run = () => { ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }, col = M.mine ? '#ff5a4a' : '#ffd24a';
    ctx.strokeStyle = M.mine ? 'rgba(255,60,40,.28)' : 'rgba(255,210,74,.28)'; ctx.lineWidth = 4; run();
    ctx.strokeStyle = col; ctx.lineWidth = 1.6; run();
    ctx.strokeStyle = M.mine ? '#ffd9cc' : '#fff3c4'; ctx.lineWidth = 0.55; run();
    ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(P[0][0], P[0][1], 2.2, 0, Math.PI * 2); ctx.stroke();
    if (upTo >= n && P.length > 1) {
      const q = P[P.length - 1], p = P[P.length - 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l;
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(q[0] + ux * 1.5, q[1] + uy * 1.5); ctx.lineTo(q[0] - ux * 4 - uy * 2.8, q[1] - uy * 4 + ux * 2.8); ctx.lineTo(q[0] - ux * 4 + uy * 2.8, q[1] - uy * 4 - ux * 2.8); ctx.closePath(); ctx.fill();
    }
  }
  const S = M.said, g = !S || S.step ? 0 : over ? 1 : clamp(M.mine ? (MOMENT_BEAT - M.shut) / 0.09 : (M.age - 0.1) / 0.09, 0, 1);
  if (g > 0) {
    const mid = S.way * rad, half = S.width / 2 * g * rad, n = 30, wMax = clamp(S.width * 0.03, 1.2, 3.2) * DOME_TOP, met = over && M.blows.some(b => b.met), at = (a, r) => [cx + Math.cos(a) * r, cy - Math.sin(a) * r];
    const h = at(mid, 3.5), e = at(mid, DOME_R);
    ctx.strokeStyle = 'rgba(111,200,255,.32)'; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    ctx.strokeStyle = '#e4f6ff'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(111,200,255,.3)'; ctx.lineWidth = wMax * 2 + 3; ctx.beginPath(); ctx.arc(cx, cy, DOME_R, -(mid + half), -(mid - half)); ctx.stroke();
    ctx.fillStyle = met && gone < 0.5 ? '#ffffff' : '#bfe6ff'; ctx.beginPath();
    for (let i = 0; i <= n; i++) { const p = at(mid - half + 2 * half * i / n, DOME_R + wMax * Math.pow(Math.sin(Math.PI * i / n), 0.55)); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
    for (let i = n; i >= 0; i--) { const p = at(mid - half + 2 * half * i / n, DOME_R - wMax * Math.pow(Math.sin(Math.PI * i / n), 0.55)); ctx.lineTo(p[0], p[1]); }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(cx, cy, DOME_R, -(mid + half), -(mid - half)); ctx.stroke();
  }
  ctx.restore();
}
// The rose: where the strike button went down, a ring all the way round, for the mouse may be drawn any way from
// there. The eight blows are written at the eight points of it where each is made square, with what it may do under
// it: towards his man is on the side his man is. The part of the ring the mouse has been drawn into is lit, and so
// are the blows his is made of there, the nearer the brighter; inside the ring in the middle nothing is, and the blow
// is his usual one. (ward: it is the right button that is down, and the ring is where his dome may be raised: plain,
// and as far round as the dome goes lit, on the side he has raised it.)
function drawRose(ctx, B) {
  const R = B.inp.rose, cx = R.u * 320, cy = R.v * 180, r0 = R.r * 320, rad = Math.PI / 180;
  const ring = (r1, a0, a1) => { ctx.beginPath(); ctx.arc(cx, cy, r1, a0, a1); ctx.arc(cx, cy, r0, a1, a0, true); ctx.closePath(); };
  const rim = (r, col) => { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); };
  ctx.save(); ctx.lineWidth = 0.5;
  if (R.ward) {
    const r1 = r0 + 5, S = B.moment && B.moment.mine && B.moment.said;
    ring(r1, 0, Math.PI * 2); ctx.fillStyle = 'rgba(20,12,6,.5)'; ctx.fill(); rim(r1, 'rgba(191,230,255,.6)'); rim(r0, 'rgba(191,230,255,.6)');
    if (S && !S.step) { const half = Math.min(179.5, S.width / 2) * rad; ring(r1, -S.way * rad - half, -S.way * rad + half); ctx.fillStyle = 'rgba(191,230,255,.9)'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.stroke(); }
    ctx.restore(); return;
  }
  const r1 = r0 + 9, me = B.me, aim = B.inp.aim, A = aim != null ? aimMix(aimOf(B, me)) : null, LIT = 26 * rad;
  ring(r1, 0, Math.PI * 2); ctx.fillStyle = 'rgba(20,12,6,.5)'; ctx.fill(); rim(r1, 'rgba(255,233,160,.55)');
  if (A) { ring(r1, -aim * rad - LIT, -aim * rad + LIT); ctx.fillStyle = 'rgba(255,210,74,.8)'; ctx.fill(); ctx.strokeStyle = '#fff3c4'; ctx.stroke(); }
  ctx.textBaseline = 'middle';
  for (const k of AIM_ROUND) {
    // (where on the ring the mouse is drawn to make this one square: the other way from where the blow comes in)
    const way = (blowFrom(AIM_TURN[k], { x: -me.facing }, { x: 0 }) + 180) % 360, a = -way * rad, part = A ? A.part[k] || 0 : 0, on = part >= 0.5, some = part > 0.08;
    ctx.strokeStyle = on ? '#fff3c4' : 'rgba(255,233,160,.75)'; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r1 - 2), cy + Math.sin(a) * (r1 - 2)); ctx.lineTo(cx + Math.cos(a) * (r1 + 1), cy + Math.sin(a) * (r1 + 1)); ctx.stroke();
    // (a name above or below the ring is set on its middle; any other runs away from the ring, on the side it is on)
    const cs = Math.cos(a), side = Math.abs(cs) > 0.3, tx = cx + cs * (r1 + 2.5), ty = cy + Math.sin(a) * (r1 + (way === 90 ? 7.5 : 4));
    ctx.textAlign = !side ? 'center' : cs > 0 ? 'left' : 'right';
    ctx.font = 'bold 4.5px Consolas, monospace'; edgedText(ctx, AIMS[k].word.toUpperCase(), tx, ty - (side ? 2 : 0), on ? '#ffd24a' : some ? '#f6dc8a' : '#f2e6cc', 0.5);
    ctx.font = '3.5px Consolas, monospace'; edgedText(ctx, AIMS[k].may, tx, ty + (side ? 2.6 : 4.4), on ? '#ffe9a0' : some ? '#eee0b4' : '#cfc6b4', 0.5);
  }
  rim(r0 - 0.8, A ? 'rgba(255,233,160,.35)' : 'rgba(255,233,160,.9)');
  ctx.restore();
}
// The standard hangs beside the rows on a strip of its own cloth. Its pole
// and the two brass pins stay inside the space set aside for the panel.
function hudHouse(ctx, B, t, x, y, w, h) {
  const d = t ? -1 : 1, edge = t ? x + w : x, cloth = B.col[t], dark = B.colD[t];
  const R = (u, v, a, b, col) => { ctx.fillStyle = col; ctx.fillRect(edge + d * u, y + v, d * a, b); };
  R(0, 0, w, h, HUD_EDGE);
  R(0, 0, w, 0.5, HUD_BRONZE_L); R(0, h - 0.5, w, 0.5, HUD_BRONZE); R(w - 0.5, 0, 0.5, h, HUD_BRONZE);
  arenaWash(ctx, edge, y + 0.5, d * 12, h - 1, [dark, cloth, dark], true);
  R(0.5, 0.5, 11, h - 1, '#200e15a8');
  for (const u of [0.5, 11.25]) R(u, 0.5, 0.25, h - 1, '#d8a450');
  R(12, 0.5, 0.5, h - 1, '#90532b');
  arenaStandard(ctx, B, t, edge + d * 6, y + 1.25, 8.5, Math.min(16, h - 2.5));
  // A row of leaves picks out the seam on a long standard.
  for (let v = 20; v <= h - 4; v += 3) for (const s of [-1, 1]) {
    R(6 + s * 0.5, v, s, 1, '#ac7742'); R(6 + s * 1.5, v - 1, s, 1, '#e6b76b');
  }
  arenaWash(ctx, edge + d * 12.5, y + 0.5, d * (w - 13), 5.5, [dark, '#23151a', dark], true);
  R(12.5, 0.5, w - 13, 5.5, '#12071070');
  for (const u of [14, w - 2]) {
    R(u - 0.75, 2.5, 1.5, 1.5, '#9c592e'); R(u - 0.75, 2.5, 1, 1, '#ffe1a2');
  }
}

// Fatigue is what he brought to the fight. It rises up the blue channel
// beside his face. The gold under his health is his charge in this fight.
function hudFatigue(ctx, f, x, y, h, dir) {
  const tall = h - 2, fill = Math.round(tall * clamp((f.g.fatigue || 0) / 100, 0, 1) * 4) / 4;
  drawIcon(ctx, 'fatigue', x + (dir > 0 ? -6 : 3.25), y + h / 2 - 1.5, 0.25);
  const at = x - dir * 2.75;
  ctx.fillStyle = '#090609'; ctx.fillRect(at - dir * 0.25, y + 0.75, dir * 2, tall + 0.5);
  ctx.fillStyle = '#23374b'; ctx.fillRect(at, y + 1, dir * 1.5, tall);
  if (fill) {
    ctx.fillStyle = '#5aa0e0'; ctx.fillRect(at, y + 1 + tall - fill, dir * 1.5, fill);
    ctx.fillStyle = '#c8e8f8'; ctx.fillRect(at, y + 1 + tall - fill, dir * 1.5, 0.25);
  }
}

// The name and style read outwards from the face. Injuries and the star of
// a full charge line up beside the figures, clear of even a long name.
function hudFighter(ctx, B, f, left, right, y, rh, many) {
  const t = f.team, dir = t ? -1 : 1, gone = out(f), T = B.clock;
  const ready = !gone && f.charge >= 100, frac = clamp(f.hp / f.maxHp, 0, 1), low = !gone && frac < 0.25;
  const selected = B.me === f || B.watching === f, rim = B.me === f ? '#ffdf82' : '#ffefd8';
  const edge = t ? right : left, span = right - left;
  B.hudRows.push({ f, x: left, y, w: span, h: rh });
  const R = (u, v, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(edge + dir * u, y + v, dir * w, h); };
  R(-6.5, 0, span + 7, rh - 0.25, gone ? '#181215' : low ? '#48151c' : selected ? '#4b301b' : '#24191a');
  if (!gone) {
    arenaWash(ctx, edge - dir * 6.5, y, dir * (span + 7), rh - 0.25, [B.colD[t] + 'c0', '#12090e10', '#0a07098a'], true);
    if (f.flash > 0) R(-6.5, 0, span + 7, rh - 0.25, '#ffffff37');
    hudFatigue(ctx, f, edge, y, rh, dir);
  }
  const fw = many ? 5.5 : 6.5, fh = many ? 4.75 : 6.75;
  hudFace(ctx, B, f, t ? edge - fw : edge, y + (many ? 0.5 : 0.75), fw, fh, T, selected ? rim : low ? '#ff6045' : null);
  // Gold for the man in hand, pale ivory for the man picked out in Watch.
  if (selected) {
    R(-6.5, 0, span + 7, 0.25, rim); R(-6.5, rh - 0.5, span + 7, 0.25, '#c38741');
    R(span, 0, 0.5, rh - 0.25, rim); R(-6.5, 0, 0.5, rh - 0.25, rim);
    for (let i = 0; i < 3; i++) R(fw + 1 + i * 0.75, 0.5 + i * 0.5, 0.75, (many ? 2.5 : 3) - i, rim);
  }
  const start = fw + 1.25, end = span - 0.75, w = end - start, x = t ? edge - end : edge + start;
  const marks = gone ? [] : hudMarks(f).slice(0, many ? 2 : 4);
  if (ready) marks.push('l_ability');
  const nameAt = start + (selected ? 2.75 : 0), markAt = end - 16.5 - marks.length * 3.5;
  const icon = !many && f.style, width = markAt - nameAt - (icon ? 4 : 0);
  const baseline = y + (many ? 2.9 : 3.65);
  const name = hudFit(ctx, f.g.name || f.c.name, width, many ? 3.25 : 3.75, 3, HUD_FONT);
  ctx.textAlign = t ? 'right' : 'left'; ctx.fillStyle = gone ? HUD_DIM : selected ? rim : HUD_INK;
  ctx.fillText(name, edge + dir * nameAt, baseline, width);
  if (icon) {
    const next = nameAt + Math.min(width, ctx.measureText(name).width) + 0.75;
    drawIcon(ctx, f.style, edge + dir * next - (t ? 2.75 : 0), y + 0.75, 0.25);
  }
  const dot = many ? 0.375 : 0.5;
  marks.forEach((k, i) => drawMark(ctx, k, edge + dir * (markAt + 1.75 + i * 3.5) - 2.5 * dot, y + (many ? 0.625 : 0.75), dot));
  ctx.textAlign = t ? 'left' : 'right'; ctx.font = 'bold ' + (many ? 3 : 3.25) + 'px ' + HUD_NUM;
  const number = edge + dir * end;
  if (gone) {
    const slain = f.fate === 'dead' && (f.revealed || !f.revealAt);
    ctx.fillStyle = slain ? '#ff9380' : HUD_DIM;
    ctx.fillText((slain ? $t('combat.drawOutro.is_slain') : f.yielded ? $t('main.fightReport.state.yielded') : $t('main.viewRivals.table.down')).toUpperCase(), number, baseline, 16);
    arenaRule(ctx, x, baseline + 1.5, w);
    drawMark(ctx, slain ? 'l_dead' : f.yielded ? 'l_yield' : 'l_down', edge + (t ? 2 : -4.5), y + rh / 2 - 1.25, 0.5);
    return;
  }
  ctx.fillStyle = low ? '#ff9986' : HUD_INK;
  ctx.fillText(Math.max(0, Math.ceil(f.hp)) + '/' + f.maxHp, number, baseline, 16);
  hudHealth(ctx, B, f, x, y + (many ? 3.5 : 4.5), w, many ? 1 : 1.5, t);
  hudGauge(ctx, x, y + (many ? 5 : 6.75), w, many ? 0.5 : 0.75, f.charge / 100, ready ? '#fff6ba' : '#edb03d', { trough: '#483326', ticks: 4, ready, right: t });
}

function drawHud(ctx, B) {
  const many = B.fighters.length > 10, rh = many ? 6 : 8.5, head = 6.5, W = 78, plates = [];
  B.hudRows = [];
  ctx.textBaseline = 'alphabetic';
  // The top of the stands falls into shade. Each row is also the place to click
  // in Watch, measured in the same units as the glass, even when the camera moves.
  arenaWash(ctx, 0, 0, 320, 39, ['#10070be6', '#180a0c4a', '#16070900']);
  for (const t of [0, 1]) {
    const fs = B.fighters.filter(f => f.team === t), x = t ? 317 - W : 3, y0 = 2, H = head + fs.length * rh, col = B.col[t];
    const left = t ? x + 1 : x + 19, right = t ? x + W - 19 : x + W - 1;
    const up = fs.filter(f => !out(f)), total = fs.reduce((n, f) => n + f.maxHp, 0), hp = up.reduce((n, f) => n + Math.max(0, f.hp), 0);
    const dark = ['#10070cf5', '#10070cf5', '#10070cef', '#10070cef', '#10070ced', '#10070c00'];
    arenaWash(ctx, x - (t ? 18 : 4), 0, W + 22, H + 4, t ? dark.reverse() : dark, true);
    plates.push([x, y0, x + W, y0 + H]);
    hudHouse(ctx, B, t, x, y0, W, H);
    ctx.textAlign = t ? 'right' : 'left';
    ctx.fillStyle = '#ffe19b'; ctx.fillText(hudFit(ctx, arenaSide(B, t).toUpperCase(), 45, 4.25, 3.5, HUD_FONT), t ? right + 2 : left - 2, y0 + 4.5, 45);
    ctx.textAlign = t ? 'left' : 'right'; ctx.font = 'bold 3.5px ' + HUD_NUM; ctx.fillStyle = HUD_INK;
    ctx.fillText(up.length + '/' + fs.length, t ? left + 2.5 : right - 2.5, y0 + 4.5, 12);
    arenaRule(ctx, left, y0 + 5.75, right - left);
    if (fs.length > 1) {
      const w = (right - left) * clamp(hp / Math.max(1, total), 0, 1);
      ctx.fillStyle = col; ctx.fillRect(t ? right - w : left, y0 + 5.75, w, 0.5);
    }
    fs.forEach((f, i) => hudFighter(ctx, B, f, left, right, y0 + head + i * rh, rh, many));
    ctx.fillStyle = HUD_BRONZE; ctx.fillRect(x, y0 + H - 0.25, W, 0.25);
  }
  const focus = B.hands ? B.me && B.me.target : B.watching;
  B._clock = null;
  if (!B.over && B.intro <= 0 && !B.cut && !B.fatal && !B.take) {
    let label = arenaName(B);
    if (focus) {
      const name = focus.g.beast ? focus.c.name : focus.g.name;
      label = B.hands ? $t('combat.drawHud.target', { name }) : [name, focus.g.beast ? '' : focus.c.name, Math.max(0, Math.ceil(focus.hp)) + '/' + focus.maxHp].filter(Boolean).join(' · ');
    }
    const left = 150 - B.time, secs = Math.floor(left < 30 ? Math.max(0, left) : B.time), str = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
    const clock = [121, 1, 199, B.death ? 27 : 20];
    if (focus) plates.push(clock); else B._clock = clock;
    arenaWash(ctx, 111, 0, 98, 20, ['#13090b00', '#13090b7a', '#13090b9c', '#13090b7a', '#13090b00'], true);
    arenaLabel(ctx, label, 160, 7, 76, 4, '#ffdb93', true);
    arenaLabel(ctx, left < 30 ? $t('combat.drawBattle.ends_str', { str }) : str, 160, 16, 47, 7.2, left < 30 ? '#ff8876' : '#fff0d2');
    arenaLaurel(ctx, 160, 13, left < 30 ? 22 : 10, 9);
  }
  ctx.textAlign = 'left';
  return plates;
}

// The bar and the words over a lion follow its mane off the sand when it pounces.
function hudTall(f) {
  if (f.g.cls !== 'lion') return f.tall;
  const p = f.pose && f.pose.k === 'leap' && poseOf(f);
  return f.tall + 2 + (p ? p.lift : 0);      // two dots clear the crown and its line
}

// The telling of the fight, a line at a time, on the glass. What is told of a side stands under that side's plate,
// the newest lowest and brightest, each with a mark for what kind of thing it is, and as many of them as there is
// room for over the sand: three under a plate of three men, fewer under a longer one. The middle of the stands is
// left clear, where the editor sits. A line moves up as those over it go, and is faint while a man stands under
// it. (plates: where the two plates are, from drawHud. What comes back: where the lines are, as [x0, y0, x1, y1]
// and how bright, for the words over the sand to keep off them, or to lie on one that has gone faint.)
const FEED_COL = { ability: '#ffd24a', wound: '#f2c8a0', hit: '#fff0c8', down: '#ff9a8a', dead: '#ff6a5a', yield: '#c9b9a0', spared: '#ffffff', note: '#f2e6cc' };
const TELL_PITCH = 7.5, TELL_FOOT = 61;      // from the top of one line to the top of the next; and how far down the picture they may come
function hudTell(ctx, B, plates, dt) {
  const boxes = [], V = B.view || { z: 1, ox: 0, oy: 0 };
  // (each man who stands and the bar over his head, on the glass: what a line is not to hide)
  const heads = B.fighters.filter(f => !out(f)).map(f => { const x = f.x * Z * V.z + V.ox / SCALE, y = (f.y * Z - hudTall(f) * FINE / SCALE) * V.z + V.oy / SCALE; return [x - 9 * V.z, y - 6 * V.z, x + 9 * V.z, f.y * Z * V.z + V.oy / SCALE]; });
  ctx.textBaseline = 'alphabetic';
  // One line of side t with its top at y; the last said of its side is the brightest. It says where it is.
  const line = (l, t, y, last) => {
    const age = 6 - l.life, mark = HUD_MARKS['l_' + l.kind], pad = mark ? 5 : 0, max = 112 - pad;
    let size = 4, str = l.str; ctx.font = `bold ${size}px ${HUD_NUM}`;
    while (size > 3.5 && ctx.measureText(str).width > max) { size -= 0.5; ctx.font = `bold ${size}px ${HUD_NUM}`; }
    while (str.length > 8 && ctx.measureText(str).width > max) str = str.slice(0, -2).trimEnd() + '…';
    const w = ctx.measureText(str).width + pad, x0 = t ? plates[t][2] - w - 8 : plates[t][0], fy = y + 5, box = [x0, y, x0 + w + 8, y + 7];
    const under = heads.some(h => h[0] < box[2] && box[0] < h[2] && h[1] < box[3] && box[1] < h[3]);
    l.dim = clamp((l.dim === undefined ? 1 : l.dim) + (under ? -5 : 5) * dt, 0.4, 1); box.push(l.dim);      // (with how bright it is: what is written of a man may lie on a line gone faint)
    ctx.globalAlpha = Math.min(1, l.life) * clamp(age / 0.18, 0, 1) * (last ? 1 : 0.82) * l.dim;
    arenaWash(ctx, x0, fy - 5, w + 8, 7, ['#13090bba', '#13090bea', '#13090bba'], true);
    ctx.fillStyle = last ? 'rgba(232,194,122,.55)' : 'rgba(168,121,58,.35)'; ctx.fillRect(x0, fy - 5, w + 8, 0.25); ctx.fillRect(x0, fy + 1.75, w + 8, 0.25);
    ctx.fillStyle = B.col[l.team]; ctx.fillRect(x0, fy - 5, 1.5, 7); ctx.fillRect(x0 + w + 6.5, fy - 5, 1.5, 7);
    if (age < 0.5) { ctx.fillStyle = `rgba(255,255,255,${(0.35 * (1 - age / 0.5)).toFixed(3)})`; ctx.fillRect(x0 + 2, fy - 5, w + 6, 7); }      // it has just been said
    if (mark) drawMark(ctx, 'l_' + l.kind, x0 + 4, fy - 3.2, 0.5);
    ctx.textAlign = 'left'; ctx.fillStyle = FEED_COL[l.kind] || '#f2e6cc'; ctx.fillText(str, x0 + 4 + pad, fy - (5 - size) * 0.4);
    return box;
  };
  for (const t of [0, 1]) {
    const top = plates[t][3] + 1.5, room = clamp(Math.floor((TELL_FOOT - top) / TELL_PITCH), 1, 3), shown = B.feed.filter(l => l.team === t && l.life > 0).slice(-room);
    let floor = top;      // (no line is nearer to the one over it than its place: a new one comes in under the last, wherever that is, and goes up with it)
    shown.forEach((l, i) => {
      const slot = top + i * TELL_PITCH;
      l.sy = Math.max(floor, l.sy === undefined ? slot : l.sy + clamp(slot - l.sy, -45 * dt, 45 * dt)); floor = l.sy + TELL_PITCH;
      boxes.push(line(l, t, l.sy, i === shown.length - 1));
    });
  }
  ctx.globalAlpha = 1;
  return boxes;
}

// The writing over the sand, laid out on the glass as the fight is drawn: the plate of a move over the man who makes
// it, the words that rise over a man and the figures thrown out beside him. Each has the place the rules gave it
// (fxText; a plate is over its man's bar, with a point at its foot toward him), goes with its man as he moves, and is
// of one size, however close the picture has come. A plate and a word lean away from the man's neighbour (wordSide),
// so that what is written of two men who fight stands to either side of them. What is written of a man the picture
// has left (it has gone close to others) is not seen.
// They are taken in order: the great words (a yielding, a verdict), then the plates, then the rest as they were
// raised. Each keeps clear of those before it, of whatever of the interface is in the way (fixed: its plates and the
// lines of the telling, as [x0, y0, x1, y1], a line with how bright it is) and of the edge of the picture. One that
// finds its place taken as it is raised goes to the best that is free: along over its man or straight up for choice,
// not onto the man it is written of nor onto the bar over him, and no further from him than its kind may go
// (WORD_REACH), which for a word is as far as the row over his plate. A word or a figure keeps off the bars of the
// other men too; a plate or a great word, which is long and must be by its man, lies on one of those rather than go
// far (WORD_BAR). Where there is no such place, a word or a figure takes the place of words that have been seen long
// enough to be read (WORD_SEEN), and they go out. Where a man stands under the telling, its lines have gone faint for
// him, and what is written of him may lie on them. Only what must be seen (a plate, a figure, a great word), and a
// word whose place the interface has, is put further off than its kind goes (WORD_WIDE; a plate or a great word
// as far as it must, WORD_FAR). A word or a figure that has no place even so waits for one, and is left unsaid if
// that is too long. One that something comes to lie on afterwards moves off it, and is seen to go; a word or a
// figure that cannot goes out.
// What is thrown is given the place it will come to rest in (a quiet word, the middle of its way) and flies to that
// from where the blow fell, but not across a plate, a great word or the interface. A quiet word says little, and far
// from the man it is said of it would say nothing: one with no room near him is left unsaid.
// What was laid out is kept (B._words: each with its box) for whoever asks what is written where.
const WORD_SIZE = { big: 8, strong: 6, word: 4.75, quiet: 4 }, WORD_FOOT = 167;      // (the foot of the picture has the interface's own plates)
const WORD_REACH = { banner: [42, 30, 3], big: [30, 21, 9], strong: [15, 12, 3], word: [15, 12, 3], fig: [15, 14, 6], quiet: [12, 12, 6] };      // how far from its own place each may be put: to either side, up, down
const WORD_WIDE = [60, 42, 30], WORD_FAR = [132, 60, 60], WORD_SEEN = 0.5, WORD_SOFT = { word: 1, strong: 1, quiet: 1 };      // (WORD_SOFT: the kinds another may take the place of)
const WORD_BAR = 9, WORD_EDGE = 12;      // what it costs a plate to lie on the bar over another man (a row and a half); and how far out of the picture a thing's own place may be
function hudWords(ctx, B, fixed, dt) {
  const V = B.view || { z: 1, ox: 0, oy: 0 }, cz = V.z, ox = V.ox / SCALE, oy = V.oy / SCALE, L = [], great = [];
  const headOf = f => (f.y * Z - Math.round(hudTall(f) * FINE / SCALE)) * cz + oy;      // the top of a man's head, on the glass
  // (where a man is on the glass, from his feet to the top of his head: nothing written of him is put on him)
  const bodyOf = f => { const x = f.x * Z * cz + ox, hw = (f.g.beast ? 11 : 6) * cz; return [x - hw, headOf(f), x + hw, f.y * Z * cz + oy]; };
  for (const v of B.vfx) {
    if (v.k !== 'banner' || !v.f) continue;
    const k = v.t / v.dur, mx = v.f.x * Z * cz + ox;
    if (v.w === undefined) { ctx.font = 'bold 5px ' + HUD_FONT; v.w = Math.ceil(ctx.measureText(v.text).width) + 10; v.side = wordSide(B, v.f); }
    const play = Math.max(0, v.w / 2 - 7);
    L.push({ o: v, kind: 'banner', str: v.text, x: mx + v.side * play, y: headOf(v.f) - 5 * cz - 5.5 - k * 2, w: v.w, h: 9, a: Math.min(1, (1 - k) * 4) * Math.min(1, k * 12 + 0.3), fx: 0, fy: 0, age: v.t, mx, lo: -play - v.side * play, hi: play - v.side * play, f: v.f, body: bodyOf(v.f) });
  }
  for (const t of B.texts) {
    const kind = t.kind || 'word', thrown = kind === 'fig' || kind === 'quiet', size = kind === 'fig' ? (t.crit ? 8.5 : t.blk ? 4.5 : 6.25) : WORD_SIZE[kind] || 5;
    const font = (kind === 'quiet' ? 'italic ' : '') + 'bold ', face = 'px ' + (kind === 'fig' && !t.crit && !t.blk ? HUD_NUM : HUD_FONT), str = kind === 'word' || t.blk || t.str === 'miss' || t.str === 'dodge' ? t.str.toUpperCase() : t.str;
    if (t.none) continue;
    if (t.w === undefined) { ctx.font = font + size + face; t.w = ctx.measureText(str).width + 1; }
    // (where a thrown one will come to rest: its way dies out of it, and a figure climbs until its own weight has it)
    if (thrown && !t.end) t.end = [t.x + (t.vx || 0) * 0.36, kind === 'fig' ? t.y - (t.vy < 0 ? t.vy * t.vy / 92 : 0) + 0.7 : t.y + ((t.vy || 0) * t.life + 4 * t.life * t.life) / 2];
    const at = thrown ? t.end : t.f ? [t.x + t.f.x - t.from[0], t.y + t.f.y - t.from[1]] : [t.x, t.y], age = (t.life0 || 1.3) - t.life, play = thrown ? 0 : Math.max(0, t.w / 2 - 7), lean = (t.side || 0) * play;
    (kind === 'big' ? great : L).push({ o: t, kind, str, font, face, size, x: at[0] * Z * cz + ox + lean, y: at[1] * Z * cz + oy, w: t.w, h: size * 0.86, a: Math.min(1, t.life * (kind === 'quiet' ? 3 : 4)) * (kind === 'quiet' ? 0.8 : 1), fx: thrown ? (t.x - at[0]) * Z * cz : 0, fy: thrown ? (t.y - at[1]) * Z * cz : 0, age, lo: -play - lean, hi: play - lean, f: t.f, body: t.f && !out(t.f) ? bodyOf(t.f) : null });
  }
  L.unshift(...great);      // (a great word is what the fight has come to: it has its place before anything)
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const box = (l, dx, dy) => { const hw = l.w / 2 + 0.5, hh = l.h / 2 + 0.5, x = clamp(l.x + dx, 1.5 + hw, 318.5 - hw), y = clamp(l.y + dy, 1.5 + hh, WORD_FOOT - hh); return [x - hw, y - hh, x + hw, y + hh]; };
  const placed = fixed.map(b => ({ b, faint: b[4] < 1 })), bars = B.fighters.filter(f => !out(f)).map(f => { const x = f.x * Z * cz + ox, y = headOf(f); return { f, b: [x - 8.25 * cz, y - 5 * cz, x + 8.25 * cz, y - 0.5 * cz] }; });
  // Whether a word that has been laid out may be put out by a newer one: it has been seen long enough, or says little.
  const gives = p => p.l && WORD_SOFT[p.l.kind] && (p.l.kind === 'quiet' || p.l.age >= WORD_SEEN);
  // Whether b is free of what has been laid out (but for what gives way, if that is asked) and, if a place is being
  // chosen for l, of the man it is written of and of the bars over the men. (A plate or a great word, which is long and
  // must be near its man, keeps off his own bar only: pick has what the others cost it.)
  const heavy = l => l.kind === 'banner' || l.kind === 'big';
  const free = (b, l, over, faint) => !placed.some(p => hit(b, p.b) && !(over && gives(p)) && !(faint && p.faint)) && !(l && ((l.body && hit(b, l.body)) || bars.some(p => (p.f === l.f || !heavy(l)) && hit(b, p.b))));
  // The best place for it no further than R from where it would be, it being now at px, py from there. To go along
  // over its man (from l.lo to l.hi: some of it is over him still) costs little; up costs more, and much more above
  // a line's height or two, where it would be among what is written of others; to go off him to the side more again;
  // and down, beside him, most. For a plate or a great word to lie on the bar over another man costs as much as a row
  // and a half (WORD_BAR): it does that rather than go far from its own. Of two as good, the one nearer to where it is.
  const pick = (l, px, py, R, over, step, faint) => {
    let best = null, least = 1e9; step = step || 1;
    for (let dy = -R[1]; dy <= R[2]; dy += 1.5 * step) for (let dx = Math.min(-R[0], Math.floor(l.lo / 3) * 3); dx <= Math.max(R[0], l.hi); dx += 3 * step) {
      const off = dx < l.lo ? l.lo - dx : dx > l.hi ? dx - l.hi : 0;
      let c = off * 1.35 + (Math.abs(dx) - off) * 0.3 + (dy > 0 ? 4 + dy * 1.2 : dy < -12 ? 12 + (-dy - 12) * 2.5 : -dy) + (Math.abs(dx - px) * 0.6 + Math.abs(dy - py)) * 0.6;
      if (c >= least) continue;
      const b = box(l, dx, dy); if (heavy(l)) for (const p of bars) if (p.f !== l.f && hit(b, p.b)) c += WORD_BAR;
      if (c < least && free(b, l, over, faint)) { best = [dx, dy]; least = c; }
    }
    return best;
  };
  // A place for it: a free one near; or that of words which give way, and they go out; or one near that lies on
  // lines of the telling gone faint (a man stands under them: it is he that is written of); or one further off,
  // free or on such lines: and these last two a word is given only where it is the interface that has its place
  // (it waits for anything else to go). For a plate or a great word whose man stands in a corner under the
  // interface, the nearest there is (WORD_FAR).
  const find = (l, px, py) => {
    const R = WORD_REACH[l.kind], hid = l.kind !== 'quiet' && (!WORD_SOFT[l.kind] || fixed.some(p => hit(box(l, 0, 0), p))); let at = pick(l, px, py, R, false);
    l.o.faint = l.o.wide = false;
    if (!at && l.kind !== 'quiet' && l.kind !== 'banner' && (at = pick(l, px, py, R, true))) { const b = box(l, at[0], at[1]); for (let i = placed.length - 1; i >= 0; i--) { const p = placed[i]; if (p.l && hit(b, p.b)) { p.l.o.none = true; placed.splice(i, 1); } } }      // (none: it is not to be seen again)
    if (!at && hid && (at = pick(l, px, py, R, false, 1, true))) l.o.faint = true;      // (faint: it lies on a line that has gone faint, until that is bright again)
    if (!at && hid && (at = pick(l, px, py, WORD_WIDE, false, 1, true) || (heavy(l) ? pick(l, px, py, WORD_FAR, false, 2, true) : null))) l.o.wide = l.o.faint = true;      // (wide: it has been put further off than its kind goes)
    return at;
  };
  for (const l of L) {
    const o = l.o, soft = WORD_SOFT[l.kind];
    if (l.x < -WORD_EDGE || l.x > 320 + WORD_EDGE || l.y < -WORD_EDGE || l.y > WORD_FOOT + WORD_EDGE) continue;      // the picture has gone close to others and left its man out: it is not seen (nor brought in to the edge)
    if (!o.off) {      // newly raised: it comes where it is to be, or waits for room (a quiet word does not wait, nor a word or a figure so long that it could not be read)
      o.off = find(l, 0, 0);
      if (!o.off && (l.kind === 'quiet' || ((soft || l.kind === 'fig') && o.life < 0.45))) o.none = true;
      if (o.off) o.at = o.off.slice();
      // (what is thrown flies to its place from where the blow fell, unless that way lies across a plate, a great word
      // or the interface: then it flies the last half of it, or comes up where it will rest)
      if (o.off && (l.fx || l.fy)) {
        const b = box(l, o.off[0], o.off[1]), across = s => placed.some(p => (!p.l || p.l.kind === 'banner' || p.l.kind === 'big') && hit([b[0] + l.fx * s, b[1] + l.fy * s, b[2] + l.fx * s, b[3] + l.fy * s], p.b));
        o.fly = !across(1) && !across(0.5) ? 1 : !across(0.5) && !across(0.25) ? 0.5 : 0;
      }
    }
    else if (!free(box(l, o.off[0], o.off[1]), null, false, o.faint)) {      // something has come to lie on it: it moves off, or goes out
      const at = find(l, o.off[0], o.off[1]);
      if (at) o.off = at; else if (soft || l.kind === 'fig') o.none = true;      // (a figure too, rather than lie under what has come: only where men fight in a corner under the interface is there no room at all)
    }
    if (!o.off || o.none) continue;
    for (const i of [0, 1]) o.at[i] += clamp(o.off[i] - o.at[i], -110 * dt, 110 * dt);
    l.box = box(l, o.off[0], o.off[1]); placed.push({ b: l.box, l });
    const b = box(l, o.at[0], o.at[1]), fly = o.fly === undefined ? 1 : o.fly; l.x = (b[0] + b[2]) / 2 + l.fx * fly; l.y = (b[1] + b[3]) / 2 + l.fy * fly;
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  // What had its place first is laid on last: a verdict over the plates, and a plate over a word that is still moving off it.
  const laid = l => l.kind === 'big' ? 2 : l.kind === 'banner' ? 1 : 0;
  for (const l of L.slice().sort((a, b) => laid(a) - laid(b))) {
    if (!l.box || l.o.none) continue;
    ctx.globalAlpha = l.a;
    if (l.kind === 'banner') {      // a plate in his side's colour, with a point at its foot toward the man
      const w = l.w - 2, x = l.x, y = l.y + 1.5, col = B.col[l.o.f.team], px = clamp(l.mx, x - w / 2 + 3, x + w / 2 - 3);
      ctx.font = 'bold 5px ' + HUD_FONT;
      const deep = shade(col, 0.42);
      arenaWash(ctx, x - w / 2 - 1, y - 6, w + 2, 9, ['#18070900', deep, deep, '#18070900'], true);
      arenaRule(ctx, x - w / 2, y - 6, w); arenaRule(ctx, x - w / 2, y + 2.5, w);
      ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(px - 1.5, y + 2.6); ctx.lineTo(px + 1.5, y + 2.6); ctx.lineTo(px, y + 4); ctx.fill();
      ctx.fillStyle = '#fff6d8'; ctx.fillText(l.str, x, y);
      continue;
    }
    const t = l.o, pop = l.kind === 'quiet' ? 1 : 1 + (l.kind === 'fig' ? 0.55 : 0.22) * Math.max(0, 1 - l.age / 0.11), size = l.size * pop, y = l.y + size * 0.35;      // it lands large and settles to its size: a figure most, a word (which is long) a little
    ctx.font = l.font + size.toFixed(2) + l.face;
    if (t.crit) { const w = ctx.measureText(l.str).width; ctx.fillStyle = 'rgba(255,210,74,' + (0.35 * Math.max(0, 1 - l.age / 0.3)).toFixed(3) + ')'; ctx.fillRect(l.x - w / 2 - 3, y - size * 0.82, w + 6, size); }      // a telling blow: a flare behind the figure
    if (t.blk || t.str === 'miss' || t.str === 'dodge') {
      const w = ctx.measureText(l.str).width;
      ctx.fillStyle = t.blk ? '#183245' : '#342a21';
      ctx.fillRect(l.x - w / 2 - 0.5, y - size * 0.83, w + 1, size);
    }
    edgedText(ctx, l.str, l.x, y, t.blk ? '#c0ecff' : t.col, l.kind === 'big' ? 0.7 : l.kind === 'strong' ? 0.6 : l.kind === 'quiet' ? 0.35 : 0.5, '#000');
  }
  ctx.globalAlpha = 1;
  B._words = L.filter(l => l.box && !l.o.none);
}

// An ability is coming at the player's own man, and the moment is held for his dome (askCast). What is coming, about
// what it would cost him, and what a dome raised against it does. (How long he has is the ring round him, as for a blow.)
function drawAnswer(ctx, B, M) {
  const x0 = 85, y0 = 136, W = 150, c = M.cast, hurt = abilityHurt(c.f, M.d, c.x);
  hudPlate(ctx, x0, y0, W, 15, { line: '#ff5a4a' });
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8a7a';
  ctx.fillText(hudFit(ctx, $t('combat.drawAnswer.name_is_coming_at_name2_v', { name: c.ab.name.toUpperCase(), name2: M.d.g.name.toUpperCase(), v: hurt ? $t('combat.drawAnswer.about_hurt', { hurt }) : '' }), W - 8, 4.5, 3.5, HUD_FONT), 160, y0 + 6.2);
  ctx.font = 'bold 3.25px ' + HUD_FONT; ctx.fillStyle = M.said ? '#bfe6ff' : '#ffd24a';
  ctx.fillText(M.said ? $t('combat.drawAnswer.your_dome_is_up') : $t('combat.drawAnswer.right_drag_against_the_red_line'), 160, y0 + 11.7);
  ctx.font = 'bold 5px ' + HUD_NUM;
}

// ---- the crowd ----
// Who comes to the games, and where he sits. A village comes to its pit as it is: in undyed wool, with a dyed tunic
// here and there, the women among the men. In an arena of stone the seats go by rank, as the law had it: the council
// of the place in their white togas along the wall, the townsfolk behind them, and at the top the poor in their dark
// cloaks, and the women. At Rome it is the senators at the wall, the purple border on their togas, and the knights
// behind them. (CROWD_SEATS: for each arena, and each row of it from the top one to the one at the wall, how many in
// a hundred wear a toga, undyed wool, a dyed tunic and a dark cloak, and how many are women. CROWD_CLOTH: the colours
// of each, and of a woman's mantle.)
const CROWD_SEATS = [
  [[0, 55, 20, 5, 20], [0, 55, 20, 5, 20], [0, 55, 20, 5, 20], [0, 55, 20, 5, 20], [0, 55, 20, 5, 20]],
  [[0, 40, 25, 10, 25], [0, 40, 25, 10, 25], [0, 38, 32, 5, 25], [10, 30, 35, 0, 25], [45, 20, 20, 0, 15]],
  [[0, 20, 15, 25, 40], [0, 35, 35, 10, 20], [5, 30, 50, 0, 15], [30, 20, 40, 0, 10], [85, 5, 10, 0, 0]],
  [[0, 15, 15, 25, 45], [0, 30, 40, 10, 20], [10, 25, 55, 0, 10], [60, 10, 30, 0, 0], [95, 0, 5, 0, 0]],
  [[0, 15, 15, 25, 45], [0, 25, 50, 10, 15], [25, 20, 50, 0, 5], [85, 5, 10, 0, 0], [100, 0, 0, 0, 0]],
];
const CROWD_CLOTH = {
  toga: ['#efe7d2', '#e5dbc1', '#f3eddc'],
  wool: ['#d6c9a8', '#c2b08a', '#a8946c', '#8f7350', '#7a5e40', '#b8a47a'],
  dyed: ['#b8452e', '#cf8f34', '#6f8fb5', '#5f7a4a', '#96607e', '#c2674a', '#4f8088', '#d9b24a'],
  dark: ['#6e5c4a', '#5f5a66', '#786648', '#525866', '#6a4c42'],
  palla: ['#c98a8a', '#d9b56a', '#7fa89a', '#8f7fb0', '#9fb6cf', '#e0d2b4', '#b86a5a'],
};
// One of them is given his rank, his clothes and his looks (u and v: two numbers of chance, which settle all of it;
// p.row: his row). garb: what he wears, a tunic that leaves his arms and shins bare, a toga, a woman's long dress
// with her mantle over it, or a cloak. He looks the way the fighting is, most of them: those to the left of the
// middle to the right, and those to the right of it to the left (turn).
function crowdSeat(B, p, u, v) {
  const fr = n => n - Math.floor(n), th = B.theme, mix = CROWD_SEATS[THEMES.indexOf(th)][p.row], of = (list, n) => list[Math.floor(fr(n) * list.length)];
  let k = u * 100, rank = 0; while (rank < 4 && k >= mix[rank]) k -= mix[rank++];
  const q = k / mix[rank], d = (213 - p.x) / 214, t = fr(v * 23.3);
  p.woman = rank === 4; p.small = v > 0.93;
  p.garb = p.small ? 'tunic' : rank === 0 ? 'toga' : rank === 3 ? 'cloak' : rank === 4 ? 'stola' : 'tunic';
  p.col0 = of(rank === 4 ? (q < 0.55 ? CROWD_CLOTH.dyed : CROWD_CLOTH.wool) : CROWD_CLOTH[['toga', 'wool', 'dyed', 'dark'][rank]], q * 7.77);
  p.trim0 = p.woman ? of(CROWD_CLOTH.palla, q * 3.31 + v) : '#7a3a8e';
  p.stripe = rank === 0 && !p.small && (th.box ? p.row === 4 : fr(q * 5.3) < 0.2);                                    // the purple border of a senator's toga, or a magistrate's
  p.hat = !th.awning && rank !== 0 && v < (th.planks ? 0.2 : 0.11);                                      // a straw hat against the sun, where there is no awning
  p.veil = p.woman && !p.small && !p.hat && fr(v * 5.7) < 0.42;                                          // her mantle drawn over her head
  p.long = p.woman && !p.veil;
  p.bald = !p.woman && !p.small && (p.hair0 === '#c9c2b2' ? fr(v * 9.1) < 0.6 : fr(v * 9.1) < 0.07);
  p.beard = !p.woman && !p.small && fr(v * 13.9) < 0.3;
  // A knot of hair at the nape, or a woven band down a tunic. Both stay with the wearer as the crowd moves.
  p.knot = p.long && !p.hat && !p.small && fr(v * 19.7) < 0.55;
  p.band = p.garb === 'tunic' && !p.small && fr(q * 11.3) < 0.45;
  p.turn = t < Math.min(0.85, Math.abs(d) * 1.5) ? Math.sign(d) : t > 0.94 ? (d > 0 ? -1 : 1) : 0;
}
// The light at a seat (k: how much of it; tint and t: its colour, and how far whatever it falls on goes toward it).
// It is dimmer in the rows further up, which are further off. Under an awning it is the colour of the cloth the sun
// comes through, strip by strip, and slants as the sun does: so the stands lie in bands of it, which lean. (band:
// which strip's light it is at a place, 0 the arena's colour and 1 the pale one.)
const crowdBand = (x, y) => (((Math.floor((x + 4 - (y - 8) * 0.4) / 24)) % 2) + 2) % 2;
function crowdLight(th, x, y) {
  const k = 1 - (64 - y) / 42 * 0.24;
  if (!th.awning) return { k, tint: null, t: 0 };
  return crowdBand(x, y) ? { k: k * 1.05, tint: th.cloth[1], t: 0.07 } : { k: k * 0.92, tint: th.cloth[0], t: 0.17 };
}
// The colours he is painted in, by what he wears and the light at his seat. (They are worked out from the colours
// he began as: a shade of a shade comes out black.)
function crowdTones(B, p) {
  const L = crowdLight(B.theme, p.x + 1, p.y - 4), t = (c, f) => { const s = hexShade(c, f <= 1 ? L.k * f : L.k), w = f > 1 ? hexShade(s, f) : s; return L.tint ? mixHex(w, L.tint, L.t) : w; };
  p.col = t(p.col0, 1); p.colL = t(p.col0, 1.16); p.colD = t(p.col0, 0.72); p.dk = t(p.col0, 0.4);
  p.trim = t(p.trim0, 1); p.trimD = t(p.trim0, 0.72);
  p.skin = t(p.skin0, 1); p.skinD = t(p.skin0, 0.76); p.eye = t(p.skin0, 0.52);
  p.hair = t(p.hair0, 1); p.hairL = t(p.hair0, 1.2);
  p.skinL = t(p.skin0, 1.22); p.pin = t('#e8bb64', 1);
  if (p.hat) { p.brim = t('#b3924e', 1); p.straw = t('#e7c881', 1); }
}
// One of the crowd, in the place that is his: five pixels wide and nine high over his seat, which nothing of him
// comes out of while he sits. Seated (up 0), he is a head with its hair and his eyes (turned toward the middle of the
// sand if he sits far from it: turn), his shoulders, two rows of his body, his knees and the shade under them: in a
// tunic his forearms are bare, a toga hangs on him in one fold from his left shoulder (with the purple along it if
// he has the right to that: stripe), a woman's mantle goes from that shoulder across her down to her knees, and over
// her head if she is veiled, and a cloak covers its man (its hood up: veil). The light is from the left: his left
// side is the paler and his right the darker. A child is a head and half a body. Risen (up 2, half out of his seat,
// or 3, on his feet) he is the same down to his middle and stands on his legs under it. act: what his arms are at:
// 'arms' both up, 'cheer' both going by turns (a: which of the two is up), 'cloth' the right one up with a cloth in it
// (cloth: its colour; a: which way it has swung), 'thumb' the right held out and the thumb turned down, 'slump' his
// head in his hands. (The men with trays on the stairs are painted by it too: showBack.)
function drawSpectator(ctx, p, up, act, a, cloth) {
  const R = (ax, ay, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(ax, ay, w, h); };
  const x = p.x, kid = p.small, g = p.garb, sy = p.y - (kid ? 3 : 6) - up, hy = sy - 3 + (act === 'slump' ? 1 : 0), n = up ? (kid ? 2 : 5) + up : kid ? 1 : 4;
  const C = p.col, CD = p.colD, DK = p.dk, S = p.skin, SD = p.skinD, P = p.trim, PD = p.trimD, H = p.hair, F = p.stripe ? P : CD;
  const aL = act === 'arms' ? 1 : act === 'cheer' ? (a ? 1 : 2) : 0, aR = act === 'arms' || act === 'cloth' ? 1 : act === 'cheer' ? (a ? 2 : 1) : act === 'thumb' ? 3 : 0;
  const sideL = !aL, sideR = !aR;      // (the upper part of that arm is at his side)
  const wide = (y, c, d) => { R(x - 1, y, 5, 1, c); R(x + 3, y, 1, 1, d); }, slim = (y, c, d) => { R(x, y, 3, 1, c); R(x + 2, y, 1, 1, d); };
  // his shoulders, and what is under them down to his seat, or to his feet
  wide(sy, C, CD); R(x - 1, sy, 1, 1, p.colL);
  if (g === 'stola') { R(x + 2, sy, 2, 1, P); R(x + 3, sy, 1, 1, PD); }      // her mantle, over her left shoulder and across her to her knees
  for (let i = 1; i <= n; i++) {
    const y = sy + i;
    // (which part of him the row is: his sleeves, his forearms, his knees and the shade under them where he sits; his belt, what hangs from it and his legs where he stands)
    const k = kid ? (up ? (i === 1 ? 'fore' : i === 2 ? 'skirt' : 'leg') : 'knee') : i === 1 ? 'sleeve' : i === 2 ? 'fore' : up ? (i === 3 ? 'belt' : i <= 5 ? 'skirt' : 'leg') : i === 3 ? 'knee' : 'shin';
    if (k === 'shin') { slim(y, CD, CD); R(x + 1, y, 1, 1, DK); continue; }
    if (k === 'leg' && (g === 'tunic' || g === 'cloak')) { R(x, y, 1, 1, S); R(x + 1, y, 1, 1, DK); R(x + 2, y, 1, 1, SD); continue; }
    if (g === 'toga') {
      if (k === 'skirt' || k === 'leg') slim(y, C, CD); else wide(y, C, CD);
      if (i <= 3) { R(x + 2 - i, y, 1, 1, p.colL); R(x + 3 - i, y, 1, 1, F); }      // the roll of the toga over its border
      if (k === 'skirt') R(x + (i === 4 ? 1 : 0), y, 1, 1, CD);
      if (k === 'fore' && sideL) R(x - 1, y, 1, 1, S);
    } else if (g === 'cloak') {
      wide(y, C, CD); R(x + (i < 3 ? 1 : 0), y, 1, 1, CD);
      if (i === 1) { R(x, y, 1, 1, p.pin); R(x + 2, y, 1, 1, p.colL); }
      if (i >= 3) R(x - 1, y, 1, 1, p.colL);
    } else if (g === 'stola') {
      if (k === 'leg' || (k === 'skirt' && i > 4)) slim(y, C, CD);
      else {
        const e = Math.max(-1, 2 - i);
        if (e >= 0) R(x - 1, y, e + 1, 1, C);
        R(x + e, y, 4 - e, 1, P); R(x + 3, y, 1, 1, PD);
        R(x + e + 1, y, 1, 1, i === 1 ? p.pin : PD);
        if (k === 'fore' && sideL) R(x - 1, y, 1, 1, S);
      }
    } else if (kid) { slim(y, C, CD); if (k === 'fore') { if (sideL) R(x - 1, y, 1, 1, S); if (sideR) R(x + 3, y, 1, 1, SD); } }
    else if (k === 'sleeve') { wide(y, C, CD); if (p.band) R(x, y, 1, 1, DK); }
    else if (k === 'knee') { wide(y, C, CD); R(x + 1, y, 1, 1, CD); }                                  // his knees apart
    else {
      slim(y, k === 'belt' ? CD : C, CD);
      if (k !== 'skirt') { if (sideL) R(x - 1, y, 1, 1, S); if (sideR) R(x + 3, y, 1, 1, SD); }       // his bare arms at his sides
    }
    if (k === 'fore' && g === 'tunic' && p.band) R(x, y, 1, 1, DK);
    if (k === 'belt' && g === 'tunic') R(x + 1, y, 1, 1, p.pin);
    if (k === 'knee' && (g === 'tunic' || g === 'toga')) R(x + 2, y, 1, 1, p.colL);
    if (up && i === n) {      // a hem, or two feet in sandals
      if (g === 'stola' || g === 'toga') R(x, y, 3, 1, g === 'stola' ? PD : F);
      else { R(x, y, 1, 1, DK); R(x + 2, y, 1, 1, DK); }
    }
  }
  // The top of a hood catches the light. A bare face shows a cheek and, as the crowd cheers, an open mouth.
  const t = p.turn, back = t > 0 ? x : x + 2;
  if (g === 'cloak' && p.veil) {
    R(x, hy, 3, 3, C); R(x, hy, 2, 1, p.colL); R(x + 2, hy + 1, 1, 2, CD);
    R(x + 1, hy + 1, 1, 1, p.eye); R(x + 1, hy + 2, 1, 1, S);
    R(x - 1, hy + 2, 1, 1, p.colL); R(x + 3, hy + 2, 1, 1, CD);
  } else {
    R(x, hy + 1, 3, 2, S); R(x + 2, hy + 1, 1, 2, SD);
    R(x + (t > 0 ? 1 : 0), hy + 2, 1, 1, p.skinL);
    if (p.hat) {      // below the brim his eyes are in shade
      R(x - 1, hy, 5, 1, p.brim); R(x, hy, 2, 1, p.straw); R(x, hy + 1, 3, 1, SD);
    } else if (p.veil) {
      R(x, hy, 3, 1, P); R(back, hy + 1, 1, 3, t > 0 ? P : PD);
      R(t > 0 ? x - 1 : x + 3, hy + 2, 1, 2, PD);
    } else {
      if (p.bald) { R(x, hy, 3, 1, S); R(x, hy, 1, 1, p.skinL); R(back, hy + 1, 1, 1, H); }
      else {
        R(x, hy, 3, 1, H); R(x, hy, 1, 1, p.hairL);
        if (t) R(back, hy + 1, 1, 1, H);
      }
      if (p.long) {
        R(back, hy + 1, 1, p.knot ? 2 : 3, H);
        if (p.knot) { const u = t > 0 ? x - 1 : x + 3; R(u, hy + 1, 1, 2, H); R(u, hy + 1, 1, 1, p.hairL); }
      }
    }
    if (t <= 0) R(x, hy + 1, 1, 1, p.eye);
    if (t >= 0) R(x + 2, hy + 1, 1, 1, p.eye);
    if (p.beard) { R(t > 0 ? x + 1 : x, hy + 2, t ? 2 : 3, 1, H); R(x + 1, hy + 2, 1, 1, p.hairL); }
    if (act === 'cheer') R(x + 1 + t, hy + 2, 1, 1, p.eye);
    if (act !== 'slump') R(x + 1, sy, 1, 1, SD);                                                         // his neck
  }
  // A forearm goes out from the shoulder, bent at the elbow. The nearer edge of the fist is in the light.
  if (act === 'slump') {
    R(x - 1, hy + 1, 1, 3, SD); R(x + 3, hy + 1, 1, 3, SD);
    R(x - 1, hy + 1, 2, 1, S); R(x + 2, hy + 1, 2, 1, S);
    R(x + 1, hy + 1, 1, 1, SD);
    return;
  }
  if (!aL && !aR) return;
  const arm = (d, how) => {
    const elbow = x + 1 + d * 3;
    R(elbow, sy - 1, 1, 2, SD);
    R(elbow, sy - 2, 1, 1, S);
    const hand = how === 1 ? elbow + d : elbow, y = sy - (how === 1 ? 4 : 2);
    if (how === 1) R(hand, y + 1, 1, 2, S);
    R(hand, y, 1, 1, p.skinL); R(hand - d, y, 1, 1, S);
    if (d < 0 || !cloth) return;
    if (p.row == null) { R(hand - 1, y - 2, 2, 2, cloth); return; }      // the seller holds up a loaf
    // A corner stays in the fist even when this arm comes down. The free edge curls back as it swings.
    const edge = a ? hand + 2 : hand - 3;
    R(a ? hand : edge, y - 2, a ? 3 : 4, 1, cloth); R(a ? hand : hand - 1, y - 1, 2, 1, cloth);
    R(edge, y - 1, 1, a ? 2 : 1, hexShade(cloth, 0.72)); R(hand + (a ? 1 : -1), y - 2, 1, 1, hexShade(cloth, 1.38));
  };
  if (aL) arm(-1, aL);
  if (aR === 3) {      // the fist held out, the thumb turned down
    R(x + 4, sy, 4, 1, S); R(x + 6, sy - 1, 2, 1, p.skinL);
    R(x + 6, sy + 1, 1, 1, SD); R(x + 6, sy + 2, 1, 1, S);
  } else if (aR) arm(1, aR);
}
// The ways the crowd moves, by name: how far each is out of his seat in it, what his arms are at, which way his cloth
// has swung, and whose cloth it is (1 the white one that asks for a life, 2 the colour of his own side, 0 none). Where
// no act is named he does as he is given to: his arms up if he is one for that, else his cloth out, if he has one.
const CROWD_POSE = { yes0: [2, 'cloth', 0, 1], yes1: [2, 'cloth', 1, 1], no: [2, 'thumb', 0, 0], slump: [0, 'slump', 0, 0], cheer0: [3, 'cheer', 0, 2], cheer1: [3, 'cheer', 1, 2], bob: [2, '', 0, 0], wave0: [2, '', 0, 2], wave1: [2, '', 1, 2] };
// The whole crowd in one of those ways, painted once: each of them in a cell of a sheet, eleven pixels by fifteen,
// which is as far as one of them reaches on his feet with an arm out and a cloth over it (CROWD_CELL: how many cells
// to a row of the sheet; his cell is the place he has among the crowd). showBack lays him on from there while he is at it.
const CROWD_CELL = 38;
function crowdPose(B, key) {
  const [up, act, a, cl] = CROWD_POSE[key], cv = Object.assign(document.createElement('canvas'), { width: CROWD_CELL * 11, height: Math.ceil(B.crowd.length / CROWD_CELL) * 15 }), c = cv.getContext('2d');
  B.crowd.forEach((p, i) => {
    c.setTransform(1, 0, 0, 1, (i % CROWD_CELL) * 11 - (p.x - 3), Math.floor(i / CROWD_CELL) * 15 - (p.y - 15));
    drawSpectator(c, p, up, act || (p.arms ? 'arms' : cl && p.cloth ? 'cloth' : ''), a, cl === 1 ? '#ffffff' : cl === 2 ? p.cloth : null);
  });
  return cv;
}

const ARENA_TORCHES = [24, 132, 294, 402];      // x of each wall torch, in sprite pixels
// The light of a wall torch, painted once and laid on with every frame: what hangs round the flame, and the pool it
// throws on the sand at the foot of the wall (half a round, widest against the wall, since that is where the torch
// is). Both go out from the middle in steps, each a little brighter and yellower than the one outside it.
let _torchGlow = null;
function torchGlow() {
  if (_torchGlow) return _torchGlow;
  const mk = (w, h, cx, cy, rings) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    for (const [rx, ry, col] of rings) {
      g.fillStyle = col;
      for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
        const q = 1 - (dy * dy) / (ry * ry), hw = q > 0 ? Math.round(rx * Math.sqrt(q)) : 0;
        if (hw > 0 && cy + dy >= 0) g.fillRect(cx - hw, cy + dy, hw * 2, 1);
      }
    }
    return c;
  };
  const halo = [], pool = [];
  for (let i = 0; i < 8; i++) { const r = 38 - i * 4.4; halo.push([r, r * 0.74, `rgba(255,${150 + i * 6},${60 + i * 5},${i < 2 ? 0.02 : 0.034})`]); }
  for (let i = 0; i < 10; i++) { const k = 1 - i / 10; pool.push([12 + 62 * k, 6 + 40 * k, `rgba(255,${168 + i * 3},${78 + i * 3},0.034)`]); }
  const flame = document.createElement('canvas'); flame.width = flame.height = 46;
  const g = flame.getContext('2d'), core = g.createRadialGradient(23, 23, 0, 23, 23, 23);
  core.addColorStop(0, '#fff09dec'); core.addColorStop(0.29, '#ff7107ac'); core.addColorStop(1, '#ff650700');
  g.fillStyle = core; g.fillRect(0, 0, 46, 46);
  return (_torchGlow = { halo: mk(80, 60, 40, 30, halo), pool: mk(152, 50, 76, 1, pool), flame });
}
// The coals stay in the bowl. The higher the flame, the further the wind takes it and the sparks it sheds.
function arenaFlame(ctx, x, T, blow, bowl) {
  const R = (a, b, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(a, b, w, h); };
  const base = bowl ? 68 : 69, gust = blow * (bowl ? 5 : 3), t = T * 13 + x;
  const tongue = (root, r, height, phase) => {
    const h = height + Math.round(Math.sin(phase) * 1.4 + Math.cos(phase * 0.53));
    let centre = root;
    for (let j = 0; j < h; j++) {
      const v = j / h, y = base - 1 - j, bend = v * (gust * (0.5 + v) + Math.sin(phase - j * 0.56) * 1.7);
      centre += clamp(Math.round(root + bend) - centre, -1, 1);
      const w = Math.floor(r * (1 - v * v));
      R(centre - w, y, w * 2 + 1, 1, v > 0.72 ? '#ef6523' : '#ff922c');
      if (w) R(centre - w + 1, y, w * 2 - 1, 1, v < 0.42 ? '#fff9bd' : '#ffda58');
    }
  };
  if (bowl) {
    tongue(x - 3, 2, 7, t + 2); tongue(x + 4, 2, 8, t + 4);
    tongue(x, 3, 12, t);
    // The lip of the bronze pan, its studs and the slots through which the embers show.
    R(x - 6, 68, 14, 2, '#512516'); R(x - 4, 70, 10, 2, '#8b4926');
    R(x - 6, 68, 14, 1, '#eea755'); R(x - 4, 68, 6, 1, '#ffdf87');
    R(x - 3, 72, 8, 1, '#4b291d'); R(x - 2, 72, 5, 1, '#b77638');
    for (let j = -3; j <= 5; j += 2) R(x + j, 70, 1, 1, Math.sin(t * 0.53 + j) > 0 ? '#ffb843' : '#dd581c');
    for (const j of [-5, 6]) R(x + j, 69, 1, 1, '#d79643');
  } else {
    tongue(x, 2, 8, t);
    R(x - 2, 69, 6, 1, '#dd8b45'); R(x - 1, 69, 2, 1, '#ffdc86');
    R(x, 71, 2, 1, '#a36534');
  }
  for (let j = 0; j < (bowl ? 8 : 3); j++) {
    const a = (T * (0.93 + (j % 3) * 0.21) + j * 0.39 + x * 0.17) % 1;
    const u = Math.round(x + Math.sin(x + j * 4 + a * 3) * (bowl ? 5 : 2) + a * gust * 2.5);
    R(u, base - 4 - Math.floor((bowl ? 20 : 13) * a), 1, 1, a > 0.7 ? '#e99137' : '#ffdc82');
  }
}
const ARENA_AISLES = [70, 142, 278, 350];       // x of each flight of stairs up through the stands

// Everything that does not move is painted once per fight onto its own canvas (428x240 sprite pixels): renderWild,
// below, out in the province, and renderBackdrop in an arena.
// A fight outside the walls has no stands and no wall. It is fought on one of four grounds (B.wild): a clearing in a
// wood, the foot of a crag with a lair in it, an outlaws' camp, or old stones in the grass (WILD_GROUND). Each is
// painted with the brushes of the landmarks and of the rooms of a place (lands.js, rooms.js), at the size of the
// men who fight on it: a man is thirty-eight dots high, so a great tree goes out of the top of the picture and a
// palisade is half as high again as he is. The men are painted over the picture and none of them can go behind a
// thing in it. So whatever stands higher than a man's shin has its foot at the far edge of the ground (WILD_FAR),
// as far up the picture as anybody can stand, and what is out on the ground itself lies low.
const WILD_FAR = 86;
// The four grounds: turf and bare earth, each by the season (spring, summer, autumn, winter); how the two lie
// (lie: how much of the ground is bare everywhere, how much more where the fighting is, and how much less toward the
// sides and the near edge); how much of each a man's feet raise (dust), and what stands and lies there (paint).
const WILD_GROUND = {
  forest: { turf: ['#6f8a45', '#788a44', '#857a46', '#77805c'], bare: ['#8a7850', '#8c7a52', '#86704a', '#857a62'], lie: [0, 0.62, 0], dust: [0.3, 0.85], shafts: true, paint: P => wildWood(P) },
  rock: { turf: ['#7a8456', '#808452', '#84794e', '#7a7c62'], bare: ['#8f8a78', '#908a76', '#8f8674', '#8c8a80'], lie: [0.86, 0.3, 0.75], dust: [0.3, 0.85], chalk: '#f3e4ca', paint: P => wildCrag(P) },
  camp: { turf: ['#7f8a4a', '#868a48', '#887c48', '#7c805c'], bare: ['#8a7650', '#8e7a50', '#8a704c', '#857a62'], lie: [0.9, 0.3, 0.8], dust: [0.3, 0.85], paint: P => wildCamp(P) },
  ruin: { turf: ['#7f8a55', '#888a52', '#8a7e50', '#7c8262'], bare: ['#9a9070', '#9c9272', '#96886a', '#928c78'], lie: [0.04, 0.34, 0], dust: [0.45, 0.85], paint: P => wildRuin(P) } };

// A figure between a half under nothing and a half over it for any place, which goes from place to place smoothly:
// one at each corner of a grid, wide by deep, and between them by how near each is. (s: which such figure.)
function wildSwell(x, y, wide, deep, s) {
  const gx = x / wide, gy = y / deep, x0 = Math.floor(gx), y0 = Math.floor(gy), sm = t => t * t * (3 - 2 * t), fx = sm(gx - x0), fy = sm(gy - y0);
  const a = wildHash(x0, y0, s), b = wildHash(x0 + 1, y0, s), c = wildHash(x0, y0 + 1, s), d = wildHash(x0 + 1, y0 + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy - 0.5;
}
// The ground itself, from the far edge of it to the foot of the picture: turf, and earth where it is bare (bareAt:
// how bare at a place, 0 for none of it and 1 for all). Neither is of one colour: each lies in long swells of
// lighter and darker, paler far off and deeper toward the near edge; where one tone gives way to the next the two
// are broken into each other grain by grain, as the sand of an arena is (renderBackdrop), and where turf gives way
// to earth it does so in patches, never along a line. (kind: which of the two each dot of it is, 1 turf and 2 earth,
// is written there.)
function wildFloor(R, turf, bare, bareAt, seed, kind) {
  const F = [0.86, 0.91, 0.955, 1, 1.045, 1.09, 1.14], TURF = F.map(f => shade(turf, f)), BARE = F.map(f => shade(bare, f)), sm = t => t * t * (3 - 2 * t), swell = wildSwell;
  for (let y = 78; y < 240; y++) {
    const far = 1 - (y - 78) / 162;
    let run = '', x0 = 0;
    for (let x = (y & 1) - 1; x < 428; x += 2) {      // (two dots to a grain, and each row half a grain along from the last)
      const v = 3 + (far - 0.5) * 1.6 + swell(x + y * 1.3, y, 64, 17, seed + 11) * 3.2 + swell(x - y * 0.9, y, 27, 7, seed + 14) * 1.3;
      const lo = Math.floor(v), k = clamp(lo + (wildHash(x, y, seed + 12) < sm(v - lo) ? 1 : 0), 0, 6);
      const b = bareAt(x, y) + swell(x * 1.1 + y, y, 38, 9, seed + 15) * 0.5 + swell(x, y, 9, 3, seed + 16) * 0.7 + (wildHash(x, y, seed + 13) - 0.5) * 0.3, c = (b > 0.5 ? BARE : TURF)[k];
      if (x >= 0) kind[y * 428 + x] = b > 0.5 ? 2 : 1; if (x < 427) kind[y * 428 + x + 1] = b > 0.5 ? 2 : 1;
      if (c !== run) { if (run) R(x0, y, x - x0, 1, run); run = c; x0 = x; }
    }
    if (run) R(x0, y, 428 - x0, 1, run);
  }
}
// A plant of bracken with its foot at x, y and h high: its fronds arch out to either side and hang at their tips,
// the light on those that face the sun.
function wildFrond(R, x, y, h, c, cl, lit) {
  for (const d of [-1, 1]) for (let q = 1; q <= h + 3; q++) {
    const u = q / (h + 3), py = y - Math.round(Math.sin(u * 2.5) * h), px = x + d * q;
    R(px, py, 1, u < 0.75 ? 3 : 2, (d < 0) === (lit > 0) ? cl : c);
    if (q % 2 === 0 && u < 0.8) R(px, py - 1, 1, 1, cl);
  }
  R(x, y - Math.round(h * 0.6), 1, Math.round(h * 0.6), c);
}
// A column of drums with its foot at x, y and so tall, as wide as a man: fluted, round to the light (bright on the
// side the sun is, in its own shade on the other), standing on its base, and with its head unless it is broken
// off, which leaves its top ragged.
const WILD_MARBLE = ['#f2ecdc', '#ddd6c2', '#c9c2ae', '#b0a892', '#958d77', '#a8a08a'];
function wildColumn(P, x, y, h, broken, seed) {
  const { R, lit } = P, pal = WILD_MARBLE, tone = [2, 0, 2, 1, 0, 3, 1, 0, 2, 4, 2, 1, 3, 4, 3, 5, 4];
  const H = (a, b) => wildHash(a, b, seed), top = y - h;
  // A break runs across several flutes. The snow follows the broken edge, down to the last chip.
  for (let k = 0; k < 17; k++) {
    const jag = broken ? Math.floor(H(k >> 2, 1) * 5 + H(k, 2) * 2) : 0, cx = x + lit * (k - 8);
    R(cx, top - jag, 1, h + jag - 4, pal[tone[k]]);
    if (broken) {
      R(cx, top - jag, 1, 1 + (k % 3), pal[k < 11 ? 1 : 3]); R(cx, top - jag, 1, 1, pal[0]);
      if (jag < 3) R(cx, top + 1, 1, 1 + (k % 2), pal[4]);
      P.cap(cx, top - jag - 1, 1);
    }
  }
  // Long chips at the edges and the fine fractures leading away from them.
  for (let i = 0; i < Math.ceil(h / 20); i++) {
    const d = H(i, 3) < 0.5 ? -1 : 1, u = x + d * 8, v = top + 2 + Math.floor(H(i, 4) * (h - 12));
    for (let j = 0; j < 5; j++) {
      const w = 1 + Math.min(j, 4 - j);
      R(d < 0 ? u : u - w + 1, v + j, w, 1, j < 3 ? '#857b66' : pal[2]);
    }
    for (let j = 2; j < 8; j++) {
      const a = u - d * j, b = v + 2 - Math.floor(j * 0.6) + (H(j, 5) < 0.3 ? 1 : 0);
      R(a, b, 1, 1, pal[4]); R(a, b + 1, 1, 1, pal[0]);
    }
  }
  for (let j = 22; j < h - 6; j += 22) { R(x - 8, y - j, 17, 1, 'rgba(60,50,36,.4)'); R(x - 8, y - j + 1, 17, 1, 'rgba(255,250,235,.22)'); }      // where one drum sits on the next
  R(x - 11, y - 4, 23, 4, pal[2]); R(x - 11, y - 4, 23, 1, pal[0]); R(x - 10, y - 7, 21, 3, pal[1]); R(x - 10, y - 5, 21, 1, pal[3]);      // its foot
  R(lit > 0 ? x + 6 : x - 11, y - 3, 6, 3, pal[4]); R(lit > 0 ? x + 6 : x - 10, y - 7, 5, 3, pal[3]);
  R(x - 9, y - 8, 19, 1, '#837963'); R(x - 9, y - 7, 18, 1, pal[0]);
  R(x - 11, y - 1, 23, 1, '#817965');
  if (broken) return;
  R(x - 8, y - h, 17, 1, pal[4]); R(x - 9, y - h - 2, 19, 2, pal[1]); R(x - 10, y - h - 5, 21, 3, pal[1]); R(x - 10, y - h - 5, 21, 1, pal[0]); R(x - 11, y - h - 9, 23, 4, pal[2]); R(x - 11, y - h - 9, 23, 1, pal[0]);      // and its head
  R(lit > 0 ? x + 6 : x - 9, y - h - 2, 4, 2, pal[3]); R(lit > 0 ? x + 6 : x - 10, y - h - 4, 5, 2, pal[3]); R(lit > 0 ? x + 6 : x - 11, y - h - 8, 6, 3, pal[4]);
  // A scroll on either side of the capital, and the shade of its projecting lip.
  R(x - 8, top, 17, 2, 'rgba(61,46,34,.36)'); R(x - 10, top - 6, 21, 1, '#8c806b');
  for (const u of [x - 11, x + 5]) {
    R(u, top - 5, 7, 4, pal[0]); R(u + 1, top - 5, 5, 4, pal[4]);
    R(u + 2, top - 4, 3, 2, pal[1]); R(u + 3, top - 4, 1, 1, '#776c5a');
    R(u + 1, top - 1, 5, 1, pal[3]);
  }
  for (let q = -3; q <= 3; q += 3) { R(x + q, top - 4, 1, 2, pal[4]); R(x + q - lit, top - 4, 1, 2, pal[0]); }
}
// A drum of a fallen column lying on its side with its foot at x, y: lit along the top of its round and dark under
// it, its flutes lying along it, and the end of it that is turned this way (end: -1 the left, 1 the right) a flat round.
function wildDrum(R, x, y, w, h, lit, end) {
  const pal = WILD_MARBLE;
  R(x - 1, y, w + 3, 1, 'rgba(0,0,0,.26)');
  const ex = end > 0 ? x + w - 3 : x + 3, to = lit * end < 0, mid = y - (h >> 1);
  for (let q = 0; q < h; q++) {
    const u = q / (h - 1), b = q === 0 || q === h - 1 ? 2 : q === 1 || q === h - 2 ? 1 : 0;
    const c = pal[u < 0.12 ? 0 : u < 0.4 ? 1 : u < 0.62 ? 2 : u < 0.85 ? 3 : 4];
    R(x + b, y - h + q, w - b * 2, 1, q % 3 === 2 ? shade(c, 0.78) : c);
  }
  // The rim is chipped through to the socket where the pin held two drums together.
  landBlob(R, ex, mid, 4, h >> 1, '#807560'); landBlob(R, ex, mid - 1, 3, (h >> 1) - 1, pal[to ? 1 : 3]);
  R(ex - 2, y - h + 1, 4, 1, pal[to ? 0 : 2]);
  R(ex - 1, mid - 1, 2, 2, '#665b49'); R(ex - 1, mid + 1, 2, 1, pal[to ? 0 : 2]);
  R(ex - end * 2, mid - 2, 1, 1, pal[4]); R(ex - end * 3, mid - 3, 2, 1, pal[3]);
}

// A clearing in a wood. Behind it a far rank of firs gone pale, with the dark under them, and a nearer rank in
// tiers; there is a way through them, where the hills and the day are seen. Before the firs stand the trees of the
// place: the young ones whole, the great ones with their heads out of the top of the picture and meeting over it,
// each in leaf, in blossom, turned or bare by the season. Along the edge of the clearing is what grows under trees,
// with a trunk that came down long ago and the stump of one that was felled; and on the ground what the trees let fall.
function wildWood(P) {
  const { R, H, se, lit, seed } = P, bark = '#3e2c1e', barkD = shade(bark, 0.72), barkL = shade(bark, 1.35), gap = 214 + Math.round((H(1, 1) - 0.5) * 110), away = x => Math.abs(x - gap);
  const trees = [];      // (each: x, its foot, how tall, which it is, and how much of it is trunk, how wide its head and how round)
  for (let i = 0; i < 6; i++) { const x = 26 + i * 75 + Math.round((H(i, 2) - 0.5) * 34); if (away(x) > 46) trees.push([x, WILD_FAR - 2 + Math.round(H(i, 3) * 4), 124 + Math.round(H(i, 4) * 34), i, 0.4 + H(i, 18) * 0.06, 0.34 + H(i, 19) * 0.07, 0.58 + H(i, 20) * 0.1]); }
  const great = trees.slice();
  for (let i = 0; i < 7; i++) { const x = 12 + i * 62 + Math.round(H(i, 5) * 40); if (away(x) > 26 && !great.some(g => Math.abs(g[0] - x) < 22)) trees.push([x, WILD_FAR - 4 + Math.round(H(i, 6) * 3), 54 + Math.round(H(i, 7) * 30), i + 6, 0.44 + H(i + 6, 18) * 0.08, 0.25 + H(i + 6, 19) * 0.06, 0.72 + H(i + 6, 20) * 0.12]); }
  // on the ground: what the trees have let fall, thickest under them, and the shade that each great trunk throws
  P.floor();
  // Scrapes through the dry litter, and little pools of light through the leaves at the edge of the wood.
  for (let n = 0; n < 86; n++) {
    const x = 42 + Math.floor(H(n, 50) * 344), y = 112 + Math.floor(H(n, 51) * 102), w = 3 + Math.floor(H(n, 52) * 7);
    R(x, y, w, 1, 'rgba(63,38,14,.14)'); R(x + lit, y + 1, w - 2, 1, 'rgba(236,199,126,.18)');
    R(x - 3, y - 1, 2, 1, 'rgba(63,38,14,.16)');
  }
  for (const [x, y] of great) for (let n = 0; n < 26; n++) {
    const u = x + Math.round((H(x + n, 53) - 0.5) * 79), v = y + 4 + Math.round(H(x + n, 54) * 27);
    if (away(u) < 24) continue;
    const c = P.cast && n % 3 === 0 ? 'rgba(255,222,121,.13)' : 'rgba(25,36,12,.08)';
    landBlob(R, u, v, 4 + Math.floor(H(x + n, 55) * 10), 2 + n % 3, c);
    R(u - 6, v + 3, 4, 1, c); R(u + 8, v - 2, 3, 1, c);
  }
  const fallen = se === 2 ? ['#c9822e', '#a8562a', '#d9a23a'] : ['#8a6a3a', '#a8762e', '#6a5a2a'];
  for (let n = 0; n < (se === 2 ? 520 : 170); n++) R(Math.floor(H(n, 8) * 426), 88 + Math.floor(Math.pow(H(n, 9), 1.7) * 150), 2, 1, fallen[n % 3]);
  if (P.cast > 0) for (const [x, y, hh] of great) { const tw = Math.round(hh / 14) + 2, len = Math.round(14 + P.low * 46); for (let q = 0; q < len; q++) R(x - (tw >> 1) + Math.round(lit * q * (0.45 + P.low * 1.3)), y + q, tw + (q >> 3), 1, `rgba(16,26,8,${(0.15 * P.cast * (1 - q / len * 0.6)).toFixed(3)})`); }
  for (let q = 0; q < 18; q++) for (let x = (q & 1) - 1; x < 428; x += 2) if (away(x) > 30 && H(x >> 1, 40 + q) > q / 18) R(x, WILD_FAR - 1 + q, 2, 1, `rgba(14,24,8,${(0.3 * (1 - q / 18)).toFixed(3)})`);      // and the shade under the edge of the wood, thinning out into the light
  P.floorDone();
  // the way through the wood, with the grass in the sun beyond it; the far rank, lower there; and the dark under the trees either side
  const meadow = P.snow ? '#e6ecf3' : mixHex(P.turf, P.haze, 0.4);
  R(gap - 34, 73, 68, 13, meadow); R(gap - 34, 73, 68, 1, mixHex(meadow, '#ffffff', 0.25));
  for (let x = gap - 34; x < gap + 34; x += 2) { const hh = 1 + Math.round((wildSwell(x, 0, 9, 1, seed + 44) + 0.5) * 3); R(x, 73 - hh, 2, hh, mixHex(P.under[1], P.haze, 0.5)); if (hh > 2) R(x, 73 - hh, 2, 1, mixHex(P.under[2], P.haze, 0.5)); }      // (the brush along the far side of that grass)
  for (let i = 0; i < 46; i++) { const x = i * 10 - 6 + Math.floor(H(i, 10) * 7), d = away(x); if (d < 30) continue; landPine(R, x, 76, Math.round((28 + H(i, 11) * 24) * (d < 60 ? 0.6 + d / 150 : 1)), P.pinesFar, lit, 0, P.snow); }
  for (let x = 0; x < 428; x += 2) { if (away(x) < 31 + Math.floor(H(x < gap ? 0 : 1, 12) * 4)) continue; const t = 60 - Math.floor(H(x >> 2, 13) * 4); R(x, t, 2, WILD_FAR - 1 - t, P.pines[0]); }
  const pineR = P.leafR(P.pines);
  for (let i = 0; i < 34; i++) { const x = i * 13 - 4 + Math.floor(H(i, 14) * 9), d = away(x); if (d < 30) continue; landPine(pineR, x, WILD_FAR - 3 + Math.floor(H(i, 15) * 4), Math.round(50 + H(i, 16) * 36 - (d < 62 ? (62 - d) * 0.5 : 0)), P.pines, lit, 0, P.snow); }
  // the trees of the place, the further before the nearer
  const green = typeof roomLeaves === 'function' ? roomLeaves({ season: 1 }) : P.leaves;
  // The roots of the older trees stand out above the ground. Little shelves of fungus catch snow.
  const bole = (x, y, tw, th, i) => {
    const left = x - (tw >> 1), light = lit > 0 ? left : left + tw - 1, dark = lit > 0 ? left + tw - 2 : left;
    R(dark, y - th + 7, 2, th - 7, barkD);
    for (let q = 0; q < 14; q++) {
      const u = light + lit * (1 + Math.floor(H(q + i * 14, 56) * (tw - 3))), v = y - 9 - Math.floor(H(q + i * 14, 57) * (th - 18));
      R(u, v, 1, 3 + q % 6, q % 3 ? barkD : barkL);
    }
    for (const d of [-1, 1]) {
      const end = x + d * (10 + Math.round(H(i + d, 58) * 6));
      landLimb(R, x + d * 3, y - 7, x + d * 7, y - 2, 5, 3, bark, barkD, barkL);
      landLimb(R, x + d * 7, y - 2, end, y + 1, 3, 1, barkD, barkD, barkL);
      R(x + d * 7 - 2, y - 4, 5, 1, P.under[1]); P.cap(x + d * 7 - 2, y - 5, 4);
    }
    const knot = y - 12 - Math.floor(H(i, 59) * 20);
    if ((i + seed) % 2) {
      landBlob(R, x - lit, knot, 2, 4, barkL); landBlob(R, x - lit, knot - 1, 2, 3, barkD); R(x, knot - 2, 1, 3, bark);
    } else for (let q = 0; q < 1 + (i % 3); q++) {
      const u = light - 2 - lit * (q % 2), v = knot + q * 4 - 3;
      R(u, v, 4 + q, 2, '#906039'); R(u - 1, v, 5 + q, 1, '#d4a567'); P.cap(u, v - 1, 4 + q);
    }
  };
  for (const [x, y, hh, i, trunk, wide, round] of trees.sort((a, b) => a[1] - b[1])) {
    if (!P.leaves) { roomBareTree(R, x, y, hh, bark, lit, seed + i, P.snow); if (hh > 100) bole(x, y, Math.round(hh / 13), Math.round(hh * 0.46), i); continue; }
    const big = hh > 100, pal = se === 2 && H(i, 17) > 0.8 ? green[i % 3] : P.leaves[(i + seed) % 3], tw = Math.max(2, Math.round(hh / 14)), th = Math.round(hh * trunk), rx = Math.round(hh * wide), ry = Math.round((hh - th) * round), cy = y - th - Math.round(ry * 0.6);
    const leafR = P.leafR(pal);
    if (big) for (let q = 0; q < 5; q++) { const lx = x + Math.round((H(i * 7 + q, 41) - 0.5) * rx * 1.7), ly = cy + Math.round(ry * (0.5 + H(i * 7 + q, 42) * 0.3)), lr = Math.round(rx * (0.2 + H(i * 7 + q, 43) * 0.14)); landBlob(leafR, lx, ly, lr, Math.round(lr * 0.6), pal[0]); }      // (the boughs of a great tree that hang lowest, in the shade of the rest)
    landTree(leafR, x, y, hh, pal, lit, 0, { trunk, wide, round, bark: big ? bark : '#4a3524' });
    if (big) {
      bole(x, y, tw, th, i);
      // Under the crown a fork reaches out on each side, with sprays of leaves hanging from it.
      for (const d of [-1, 1]) {
        const fork = y - th + 10 + Math.round(H(i * 3 + d, 60) * 17), end = x + d * Math.round(rx * 0.73);
        landLimb(R, x + d * 2, fork, x + d * 15, fork - 11, 6, 4, bark, barkD, barkL);
        landLimb(R, x + d * 15, fork - 11, end, fork - 15, 4, 1, bark, barkD, barkL);
        landLimb(R, x + d * 12, fork - 9, x + d * 19, fork - 22, 3, 1, barkD, barkD, barkL);
        if (H(i * 3 + d, 67) < 0.4) {
          const vine = x + d * 17, length = 8 + Math.floor(H(i * 3 + d, 68) * 13);
          R(vine, fork - 13, 1, length, pal[0]);
          for (let j = 0; j < length; j += 3) {
            const u = vine + (j % 2 ? -3 : 1);
            leafR(u, fork - 13 + j, 3, 2, pal[1]); leafR(u + 1, fork - 11 + j, 1, 1, pal[2]);
          }
        }
        for (let q = 0; q < 8; q++) {
          const id = i * 17 + d * (q + 1), u = x + d * (15 + q * 4), v = fork - 17 + Math.round(H(id, 61) * 8) - Math.abs(q - 4), w = 5 + Math.floor(H(id, 62) * 6);
          landBlob(leafR, u, v, w, 6, pal[0]); landBlob(leafR, u - lit, v - 2, w - 1, 4, pal[1]);
          leafR(u - lit * 3, v - 5, 4, 2, pal[2]); leafR(u - lit * 5, v - 3, 3, 1, pal[2]);
          for (let j = 0; j < 4; j++) leafR(u - 4 + j * 2, v + 3 + Math.round(H(id * 4 + j, 63) * 4), 2, 2, pal[j % 2]);
        }
      }
    }
    if (se === 0 && H(i, 21) > 0.5) P.leaf(() => { for (let q = 0; q < Math.round(hh * 0.45); q++) { const a = H(i * 31 + q, 22) * Math.PI * 2, r = Math.sqrt(H(i * 31 + q, 23)) * 0.82; R(x + Math.round(Math.cos(a) * rx * r), cy + Math.round(Math.sin(a) * ry * r), 1, 1, q % 2 ? '#f8e0e8' : '#ffffff'); } });      // in blossom
  }
  // what grows along the edge of the clearing
  const fc = se === 3 ? '#7a6a4a' : se === 2 ? '#a8702e' : '#3f7030', fl = shade(fc, 1.25), frondR = P.leafR([fc, fl]);
  for (let i = 0; i < 16; i++) P.bush(P.under, Math.floor(H(i, 24) * 428), WILD_FAR + 1 + Math.floor(H(i, 25) * 6), 12 + Math.floor(H(i, 26) * 10), 6 + Math.floor(H(i, 27) * 5), se === 0 && i % 3 === 0 ? '#f4f0e0' : null, seed + i);
  for (let i = 0; i < 12; i++) wildFrond(frondR, Math.floor(H(i, 28) * 420) + 4, WILD_FAR + 3 + Math.floor(H(i, 29) * 8), se === 3 ? 4 : 6 + Math.floor(H(i, 30) * 5), fc, fl, lit);
  // Bracken and young shoots between the trees. The flowers give way to berries in autumn.
  for (let n = 0; n < 23; n++) {
    const x = 5 + n * 19 + Math.floor(H(n, 64) * 11), y = WILD_FAR + 3 + Math.floor(H(n, 65) * 5);
    if (away(x) < 23) continue;
    const stem = se === 3 ? 6 : 8 + Math.floor(H(n, 66) * 9);
    R(x, y - stem, 1, stem, P.under[0]);
    P.leaf(() => { for (let q = 2; q < stem; q += 2) {
      const d = q % 4 ? 1 : -1, u = x + d * (q > stem - 4 ? 2 : 4), v = y - q;
      R(Math.min(x, u), v, Math.abs(x - u), 2, P.under[1]); R(u - 1, v - 1, 3, 2, P.under[2]);
      if (q >= stem - 3 && (se === 0 || se === 2)) R(u, v - 3, 2, 2, se === 0 ? '#e5c8e1' : '#c34e27');
    } });
    P.cap(x - 1, y - stem, 3);
  }
  // a trunk that came down long ago, mossed over, and the stump of one that was felled
  { const lx = 56 + Math.floor(H(2, 31) * 250), ly = 104 + Math.floor(H(2, 32) * 6), moss = se === 3 ? '#5a6a3a' : '#4f7a3a', end = lit > 0 ? lx : lx + 43;
    R(lx - 1, ly + 8, 48, 1, 'rgba(0,0,0,.24)'); R(lx, ly, 46, 8, bark); R(lx, ly, 46, 2, barkL); R(lx, ly + 6, 46, 2, barkD);
    for (let q = 0; q < 7; q++) R(lx + 4 + q * 6 + Math.floor(H(q, 33) * 3), ly + 2 + (q % 3), 3 + (q % 2) * 2, 1, barkD);      // the furrows of its bark
    for (let q = 0; q < 5; q++) { const mx = lx + 3 + Math.floor(H(q, 34) * 36); R(mx, ly - 1, 5 + (q % 3), 2, moss); R(mx + 1, ly - 2, 3, 1, shade(moss, 1.25)); }
    R(lx + 14, ly - 4, 2, 4, bark); R(lx + 30, ly - 3, 2, 3, bark); R(lx + 31, ly - 5, 1, 2, barkL);      // where its boughs broke off
    R(end, ly, 3, 8, '#b89868'); R(end, ly + 1, 3, 6, '#c9a878'); R(end + 1, ly + 3, 1, 2, '#8a6a42'); P.cap(lx + 2, ly - 1, 42, 1); }      // the end of it that is turned to the light
  { const sx = 40 + Math.floor(H(3, 35) * 340), sy = WILD_FAR + 4;
    R(sx - 1, sy, 13, 1, 'rgba(0,0,0,.24)'); R(sx, sy - 7, 11, 7, bark); R(lit > 0 ? sx : sx + 10, sy - 7, 1, 7, barkL); R(lit > 0 ? sx + 9 : sx, sy - 7, 2, 7, barkD); R(sx - 2, sy - 2, 3, 2, bark); R(sx + 10, sy - 2, 3, 2, barkD);
    R(sx, sy - 9, 11, 3, '#b89868'); R(sx + 1, sy - 10, 9, 1, '#c9a878'); R(sx + 3, sy - 8, 5, 1, '#8a6a42'); R(sx + 5, sy - 9, 1, 1, '#8a6a42'); P.cap(sx + 1, sy - 11, 9, 1); }
  for (let n = 0; n < 9; n++) { const x = Math.floor(H(n, 36) * 420), y = 100 + Math.floor(H(n, 37) * 120); R(x, y - 2, 1, 2, '#e8dcc0'); R(x - 1, y - 3, 3, 1, n % 2 ? '#b8452e' : '#c9a763'); }      // mushrooms
}

// The foot of a crag, with a lair in it. The rock stands up out of the top of the picture in ribs, each lit down the
// side the sun is and in its own shade down the other, with the higher rock behind them in shade; turf has taken
// the heads and the ledges of those that end within sight, and a fir has found a footing. The lair is a hole in the
// foot of the rock, with the thickness of the rock about its mouth and what it has eaten before its door. What has
// come down off the rock lies along its foot, an old tree stands dead before it, and thorn grows where it can.
function wildCrag(P) {
  const { R, H, se, lit, seed } = P, C = ROOM_CRAG, mx = 214 + Math.round((H(1, 1) - 0.5) * 60), mw = 60 + Math.round(H(2, 37) * 12), mh = 50 + Math.round(H(2, 38) * 8);
  const turf = mixHex(shade(P.turf, 0.92), '#6a7a5a', 0.2), turfD = mixHex(shade(P.turf, 0.7), '#4a5a44', 0.2), turfL = shade(P.turf, 1.12);
  // on the ground: the way worn into the lair, and what has come down off the rock, thickest under it
  P.floor((x, y) => (Math.abs(x - mx) < 18 + (y - WILD_FAR) * 0.5 ? 0.3 : 0));
  const pale = mixHex(P.bare, '#d8cfb4', 0.3), dark = shade(P.bare, 0.74);
  // Dust has washed down the run into the open. The shadow of the rock reaches out across it at a low sun.
  for (let q = 0; q < 64; q++) {
    const w = 22 + q, x = mx + Math.round(Math.sin(q * 0.09 + seed) * 6), y = WILD_FAR + q;
    const a = Math.round(w * (0.68 + 0.32 * H(q >> 2, 2))), b = Math.round(w * (0.68 + 0.32 * H(q >> 2, 3)));
    R(x - a, y, a + b, 1, 'rgba(225,185,117,' + (0.28 * (1 - q / 64)).toFixed(3) + ')');
    if (q < 9) R(mx - (mw >> 1) + lit * q, y, mw - q, 1, 'rgba(32,24,19,' + (0.29 - q * 0.032).toFixed(3) + ')');
    for (const d of [-1, 1]) if (H(q, 5 + d) > 0.38) {
      const u = x + d * Math.round((d < 0 ? a : b) * H(q, 8 + d)), len = 2 + Math.floor(H(u, 10) * 7);
      R(u, y, len, 1, pale); R(u + 2, y + 1, len - 1, 1, dark);
    }
  }
  for (let x = 0; x < 428; x += 3) {
    if (Math.abs(x - mx) < mw / 2) continue;
    const reach = 5 + Math.floor((5 + P.low * 20) * (0.6 + H(x >> 4, 61) * 0.8) + H(x, 62) * 3);
    for (let q = 0; q < reach; q++) R(x + Math.round(lit * q * P.low), WILD_FAR + q, 3, 1, 'rgba(32,25,23,' + (0.29 * (1 - q / reach)).toFixed(3) + ')');
  }
  // Shelves of shale lie flush with the ground. Each has a broken edge and a thin seam of grit on its high side.
  for (let i = 0; i < 32; i++) {
    const x = Math.floor(H(i, 63) * 428), y = 106 + Math.floor(H(i, 64) * 127);
    if (Math.abs(x - mx) < 76 && y < 190) continue;
    const w = 8 + Math.floor(H(i, 65) * 16), h = 3 + Math.floor(H(i, 66) * 4);
    for (let j = 0; j < h; j++) {
      const u = x - Math.round(w * 0.5) + Math.abs(j - 2) * 2 + Math.floor(H(x, j) * 3), span = Math.max(3, w - Math.abs(j - 3) * 3);
      R(u, y + j, span, 1, j === h - 1 ? 'rgba(44,38,34,.33)' : 'rgba(98,95,92,.36)');
      R(u + (lit < 0 ? span - 2 : 0), y + j, 2, 1, pale);
      if (j === 1) R(u + 2, y + j, span - 2, 1, pale);
    }
    R(x + 1, y + h - 2, 3, 1, dark); R(x + 3, y + h - 3, 2, 1, dark);
    for (let j = 0; j < 6; j++) R(x + Math.floor(H(i * 6 + j, 67) * 30) - 15, y + h + (j % 3), j % 2 + 1, 1, j % 3 ? dark : pale);
  }
  for (let n = 0; n < 320; n++) { const x = Math.floor(H(n, 13) * 426), y = 88 + Math.floor(Math.pow(H(n, 14), 1.6) * 150); R(x, y, 2, 1, n % 3 ? C[3] : C[1]); if (n % 5 === 0) R(x, y + 1, 3, 1, 'rgba(0,0,0,.16)'); }
  for (let x = -1; x < 428; x += 2) { if (Math.abs(x - mx) < mw / 2 - 4) continue; const len = 4 + Math.round(H(x >> 3, 57) * 7 + H(x >> 1, 58) * 4); for (let q = 0; q < len; q++) if (H(x, 59 + q) > q / len * 0.8) R(x, WILD_FAR + q, 2, 1, C[q < 2 ? 4 : 1 + Math.floor(H(x + q, 60) * 3)]); }      // the fine stuff that lies along its foot
  P.floorDone();
  // the rock: what stands furthest back, in its own shade; then its ribs, the outer before the inner; then what stands out at its foot
  const sky = x => Math.round(15 + Math.sin(x * 0.021 + seed) * 9 + Math.sin(x * 0.05 + 2) * 4 - Math.max(0, Math.abs(x - 214) - 132) * 0.5);
  for (let x = 0; x < 428; x += 2) { const t = sky(x); R(x, t, 2, WILD_FAR + 1 - t, C[3]); R(x, t, 2, 2, C[2]); if (H(x >> 1, 19) > 0.8) R(x, t + 6 + Math.floor(H(x >> 1, 18) * 30), 1, 8 + Math.floor(H(x >> 1, 17) * 10), C[4]); }
  const ribs = []; for (let i = 0; i < 6; i++) { const x = 18 + i * 78 + Math.round((H(i, 20) - 0.5) * 30); ribs.push([x, sky(x) + 3 + Math.round(H(i, 21) * 12), 26 + Math.round(H(i, 22) * 18), 100 + Math.round(H(i, 23) * 44), i]); }
  // Follow each side of the rib a row at a time. The beds tip the same way across the face, with a step
  // where the stone has sheared. A vein of pale stone shows through the broken edge.
  const seam = (u, y, w, h, c) => {
    R(u, y, w, h, c);
    if (w < 6 || (c !== C[1] && c !== C[3])) return;
    const sunny = c === C[1], a = Math.floor((y + 96 + (u >> 3) + (seed % 13)) / 13), shift = Math.floor(H(a, 68) * 4);
    for (let j = 0; j < w; j += 3) {
      const x = u + j, n = Math.min(3, w - j), cut = (x >> 3) + Math.floor(H(x >> 5, 69) * 4), row = (y + 96 + cut + shift) % 13;
      if (row === 0) R(x, y, n, 1, sunny ? '#766552' : '#413e42');
      else if (row === 1 && H(x >> 4, a) > 0.28) R(x, y, n, 1, sunny ? '#dfc18e' : '#988675');
      else if (row >= 10) R(x, y, n, 1, 'rgba(59,46,37,.16)');
      else if (row === 3 && H(x >> 2, a) > 0.64) R(x, y, n, 1, sunny ? C[0] : C[2]);
    }
  };
  for (const i of [0, 5, 1, 4, 2, 3]) { const [x, y0, w0, w1] = ribs[i]; landRib(seam, x, y0, WILD_FAR + 1, w0, w1, C, seed * 7 + i, lit, { pow: 1.2 + H(i, 24) * 0.12, lean: (H(i, 25) - 0.5) * 0.08, ridge: 0.1 + H(i, 26) * 0.12, snow: P.snow ? y0 + 4 : undefined, snowRun: 12 }); }
  for (let i = 0; i < 5; i++) { const x = 40 + i * 86 + Math.round((H(i, 27) - 0.5) * 40); if (Math.abs(x - mx) < mw / 2 + 24) continue; landRib(seam, x, 52 + Math.round(H(i, 28) * 14), WILD_FAR + 1, 12, 46 + Math.round(H(i, 29) * 24), C, seed * 7 + 10 + i, lit, { pow: 1.1, rough: 1.5, ledges: 0, snow: P.snow ? 60 : undefined, snowRun: 8 }); }
  // turf on the heads of the ribs and on its ledges, a bush or two, and a fir that has found a footing
  const pineR = P.leafR(P.pines);
  for (const [x, y0, w0, , i] of ribs) { if (y0 < 4) continue; const cw = Math.round(w0 * 0.5) + 2;
    landBlob(R, x, y0 + 1, cw, 3, turfD); landBlob(R, x - lit, y0 - 1, cw - 2, 2, turf); R(x - cw + 3, y0 - 3, cw * 2 - 8, 1, turfL); P.cap(x - cw + 3, y0 - 4, cw * 2 - 7, 2);
    for (let q = -cw + 2; q < cw - 2; q += 3) if (H(q + 100, 30 + i) > 0.45) R(x + q, y0 + 3, 1, 2 + (q & 1), turfD);
    if (H(i, 31) > 0.5) landPine(pineR, x + Math.round((H(i, 32) - 0.5) * cw), y0, 18 + Math.round(H(i, 33) * 16), P.pines, lit, 0, P.snow); else if (se !== 3) P.bush(P.under, x + 3, y0, 14, 8, null, seed + i); }
  // Little fans of thorn cling to the ledges and grow out through the scree.
  const scrub = se === 3 ? ['#4a4436', '#5e5846', '#746c58'] : se === 2 ? ['#5a5226', '#7a6c30', '#9a8a3e'] : ['#3e5230', '#56703c', '#74904c'];
  const leaf = P.leafR(scrub);
  const thorn = (x, y, i) => {
    for (let q = -2; q <= 2; q++) {
      const h = 4 + Math.floor(H(i * 5 + q, 71) * 7), tip = x + q * 4;
      landLimb(R, x, y, tip, y - h, 2, 1, '#564531', C[4], C[1]);
      if (se !== 3) {
        leaf(tip - 2, y - h, 5, 2, scrub[0]); leaf(tip - lit - 1, y - h - 1, 3, 2, scrub[2]);
        leaf(x + q * 2, y - (h >> 1) - 1, 3, 2, scrub[1]);
        if (se === 0 && q % 2) R(tip - 1, y - h - 2, 2, 1, '#f4ce73');
      }
      P.cap(tip - 1, y - h - 1, 2);
    }
  };
  for (let i = 0; i < 9; i++) {
    const x = 20 + Math.floor(H(i, 34) * 388), y = 37 + Math.floor(H(i, 35) * 34), w = 7 + Math.floor(H(i, 36) * 6);
    if (Math.abs(x - mx) < mw / 2 + 21) continue;
    for (let q = 0; q < 8; q++) {
      const span = Math.round(w * (1 - q / 9)), u = x - span + (q >> 1);
      R(u, y + q, span * 2, 1, q < 2 ? turfD : C[4]); R(u + (lit > 0 ? 0 : span), y + q, span, 1, q < 2 ? turf : C[2]);
    }
    R(x - w + 2, y - 1, w * 2 - 5, 1, turfL);
    if (i % 2) thorn(x, y - 1, i);
    P.cap(x - w + 2, y - 2, w * 2 - 5);
  }
  // The same broken overhang and last daylight on the floor as at the mouth of a den.
  denRecess(R, mx, WILD_FAR + 1, mw, mh, lit, P.snow);
  roomMouth(R, mx, WILD_FAR + 1, mw, mh, u => roomArch(u) * (0.9 + H(Math.floor(u * 9), 72) * 0.1), ROOM_CRAG_HOLE, lit, seed, denLight);
  // The stone that has flaked off the roof lies in heaps at the two sides, still in the shade.
  const inside = C.map(c => shade(c, 0.57));
  for (const d of [-1, 1]) {
    for (let q = 0; q < 5; q++) {
      const x = mx + d * ((mw >> 1) - 4 - 3 * q), y = WILD_FAR - 1 - Math.floor(H(q, 73 + d) * 5);
      landRock(R, x, y, 12 - q, 3 + Math.round((5 - q) * H(q, 76 + d)), inside, seed + q, lit);
    }
  }
  for (let q = 0; q < 28; q++) {
    const k = Math.floor(H(q, 78) * 14), x = mx + Math.round((H(q, 79) - 0.5) * (mw - 14 - k * 2));
    R(x, WILD_FAR - k, 1 + q % 4, 1, q % 3 ? 'rgba(25,18,14,.36)' : 'rgba(207,172,122,.23)');
  }
  // what has come down off the rock, along its foot; and the old tree
  const fell = (sx, sy, w, hh, q) => { R(sx - (w >> 1), sy, w + 2, 1, 'rgba(0,0,0,.24)'); landRock(R, sx, sy, w, hh, C, seed + q, lit); if (w > 9) P.cap(sx - w * 0.3, sy - hh, w * 0.6, 1); };
  for (let q = 0; q < 44; q++) { const sx = Math.floor(H(q, 40) * 428); if (Math.abs(sx - mx) < mw / 2 + 6) continue; fell(sx, WILD_FAR + 1 + Math.floor(H(q, 41) * 6), 6 + Math.floor(H(q, 42) * 11), 3 + Math.floor(H(q, 43) * 5), q); }
  for (let q = 0; q < 5; q++) { const sx = q === 1 ? mx + (H(1, 44) < 0.5 ? -1 : 1) * (mw / 2 + 26) : q % 2 ? 428 - H(q, 45) * 110 : H(q, 45) * 110; fell(Math.round(sx), WILD_FAR + 3 + (q % 3), 20 + Math.floor(H(q, 46) * 14), 10 + Math.floor(H(q, 47) * 6), 50 + q); }
  roomBareTree(R, H(3, 48) < 0.5 ? 44 + Math.floor(H(3, 49) * 60) : 324 + Math.floor(H(3, 49) * 60), WILD_FAR + 2, 92 + Math.floor(H(3, 50) * 16), '#5a4a3c', lit, seed + 3, P.snow);
  // what it has left at its door
  const bone = '#e6dcc4', boneD = '#b8ad92';
  for (let q = 0; q < 8; q++) { const bx = mx - 40 + Math.floor(H(q, 51) * 80), by = WILD_FAR + 4 + Math.floor(H(q, 52) * 14), kind = q === 2 ? 2 : q % 3;
    R(bx, by + 1, 5, 1, 'rgba(0,0,0,.16)');
    if (kind === 0) { R(bx, by, 5, 1, bone); R(bx - 1, by - 1, 1, 2, boneD); R(bx + 5, by, 1, 2, boneD); }                                                             // a long bone
    else if (kind === 1) { for (let r = 0; r < 3; r++) R(bx + r * 2, by - 2, 1, 3, r % 2 ? boneD : bone); R(bx - 1, by - 3, 6, 1, boneD); }                             // ribs
    else if (kind === 2) { R(bx, by - 3, 5, 3, bone); R(bx + 1, by - 4, 3, 1, bone); R(bx + 1, by - 2, 1, 1, '#1c1310'); R(bx + 3, by - 2, 1, 1, '#1c1310'); R(bx + 1, by, 3, 1, boneD); }      // a skull
    else { R(bx, by, 3, 1, boneD); R(bx + 2, by - 1, 1, 1, bone); } }                                                                                                  // a splinter of one
  for (let i = 0; i < 13; i++) {
    const x = 6 + i * 34 + Math.floor(H(i, 53) * 18), y = WILD_FAR + 2 + Math.floor(H(i, 54) * 8);
    if (Math.abs(x - mx) < mw / 2 + 12) continue;
    if (H(i, 81) > 0.3) thorn(x, y - 3, i + 10);
    P.bush(scrub, x + lit * 5, y, 10 + Math.floor(H(i, 55) * 8), 5 + Math.floor(H(i, 56) * 4), null, seed + i);
  }
}

// A tent of hides on a ridge pole, its front corner at x, y: the end of it with its door, and the long side of it
// going away to the right (dir 1) or the left (-1). Whichever of the two faces the sun is in the light. Its poles
// stand out above the ridge, its seams go down the side, and a rope goes out from either end to a peg.
function wildTent(P, x, y, dir, seed, hide) {
  const { R, lit } = P, A = [shade(hide, 1.16), hide, shade(hide, 0.84), shade(hide, 0.68)], hh = 42, half = 17, len = 40, toSun = dir * lit < 0, front = toSun ? A[0] : A[2], side = toSun ? A[2] : A[1];
  const X = (dx, w) => (dir > 0 ? x + dx : x - dx - w);      // (laid out as it stands with its side to the right, and turned about for the other)
  for (let q = 0; q < 3; q++) R(X(-half - 2, half * 2 + len + 6), y + q, half * 2 + len + 6, 1, `rgba(20,14,8,${(0.2 - q * 0.06).toFixed(3)})`);
  for (let r = 0; r <= hh; r++) { const t = r / hh, w = Math.round(half * t), yy = y - hh + r;
    R(X(w, len), yy, len, 1, r < 2 ? A[0] : t > 0.82 ? shade(side, 0.9) : side);                    // its long side
    for (let s = 9; s < len; s += 10) {
      const seam = w + s + Math.round(Math.sin(t * Math.PI) * ((s % 3) - 1) * 2);
      R(X(seam, 1), yy, 1, 1, shade(side, 0.74)); R(X(seam - 1, 1), yy, 1, 1, shade(side, 1.11));
      if (r % 5 === 2) R(X(seam - 1, 3), yy, 3, 1, '#765338');
    }
    if (r === 4 || r === 37 || r === 39) R(X(w, len), yy, len, 1, '#82412d');
    R(X(-w, w * 2), yy, w * 2, 1, front);                                                           // the end of it
    if (t > 0.3) {
      const d = Math.round((t - 0.3) * 9);
      R(X(-d, d * 2), yy, d * 2, 1, '#1a130e');
      for (const z of [-1, 1]) {
        const flap = z < 0 ? -d - 3 : d;
        R(X(flap, 3), yy, 3, 1, z < 0 ? A[0] : A[3]); R(X(flap + 1, 1), yy, 1, 1, '#8c3826');
        if (r === 28 || r === 30) R(X(flap - 1, 5), yy, 5, 1, '#e2be7e');
      }
    }
    R(X(w, 1), yy, 1, 1, A[3]); }
  // The patches are sewn on with a running stitch.
  for (const [px, py, pw, ph] of [[14 + Math.floor(wildHash(1, 1, seed) * 10), 18, 7, 6], [26 + Math.floor(wildHash(2, 1, seed) * 7), 30, 6, 5]]) {
    const u = Math.round(half * (1 - py / hh)) + px;
    R(X(u, pw), y - py, pw, ph, shade(side, 0.73)); R(X(u, pw - 1), y - py, pw - 1, ph - 1, shade(side, 1.12));
    for (let j = 0; j < pw; j += 2) R(X(u + j, 1), y - py, 1, 1, '#644832');
  }
  R(X(-1, 2), y - hh - 4, 2, 5, '#4a3524'); R(X(len - 1, 2), y - hh - 3, 2, 4, '#4a3524'); R(X(-2, 1), y - hh - 5, 1, 2, '#6a4e36'); R(X(1, 1), y - hh - 5, 1, 2, '#6a4e36');      // its poles
  for (const end of [-1, 1]) {
    const u = end < 0 ? -9 : len + 9, out = end < 0 ? 16 : 12;
    for (let q = 0; q < 21; q++) R(X(u + end * Math.round(q * out / 20), 1), y - 19 + q, 1, 1, '#d8c8a0');
    R(X(u + end * out, 2), y, 2, 4, '#4a3524'); R(X(u + end * out, 2), y, 2, 1, '#b9945a');
  }
  P.cap(X(0, len), y - hh - 1, len, 1); for (let r = 1; r < 6; r++) P.cap(X(Math.round(half * r / hh) + 3 + r * 2, len - 6 - r * 5), y - hh + r, len - 6 - r * 5, 1);      // (snow along its ridge, and a little way down the side)
}
// The small things of a camp, each with its foot at x, y. A crate of boards; a barrel with its hoops; a sack.
function wildCrate(R, x, y, w, h, lit) {
  const c = '#8a6a3c'; R(x - 1, y, w + 3, 1, 'rgba(0,0,0,.26)'); R(x, y - h, w, h, c); R(x, y - h, w, 2, shade(c, 1.28)); R(lit > 0 ? x + w - 2 : x, y - h + 2, 2, h - 2, shade(c, 0.7)); R(lit > 0 ? x : x + w - 1, y - h + 2, 1, h - 2, shade(c, 1.14));
  for (let q = 4; q < h - 1; q += 4) R(x + 1, y - h + q, w - 2, 1, shade(c, 0.68));
  for (let q = 1; q < w - 1; q++) {
    const v = y - 3 - Math.round((h - 5) * (lit > 0 ? q : w - q) / w);
    R(x + q, v, 1, 3, '#5a3924'); R(x + q, v, 1, 2, '#bd9157');
  }
  R(x, y - 2, w, 2, '#664328');
  for (const u of [x + 1, x + w - 2]) { R(u, y - h + 1, 1, 1, '#46372b'); R(u, y - 2, 1, 1, '#d5bd8e'); }
}
function wildBarrel(R, x, y, lit) {
  const c = '#7a5630'; R(x - 1, y, 13, 1, 'rgba(0,0,0,.26)');
  for (let q = 0; q < 14; q++) { const b = q < 2 || q > 11 ? 1 : 0; R(x + b, y - 14 + q, 10 - b * 2, 1, c); R(lit > 0 ? x + b : x + 8 - b, y - 14 + q, 2, 1, shade(c, 1.24)); R(lit > 0 ? x + 7 - b : x + b + 1, y - 14 + q, 2, 1, shade(c, 0.72)); }
  for (const u of [3, 6]) R(x + u, y - 13, 1, 12, '#563719');
  for (const v of [y - 12, y - 5]) {
    R(x, v, 10, 2, '#323033'); R(x + 1, v, 8, 1, '#807972');
    R(lit > 0 ? x + 1 : x + 7, v, 2, 1, '#c8bda6');
  }
  R(x + 1, y - 14, 8, 1, shade(c, 1.34)); R(x + 4, y - 8, 2, 2, '#ca9a4d');
}
const wildSack = (R, x, y, lit) => { R(x - 1, y, 11, 1, 'rgba(0,0,0,.22)'); landBlob(R, x + 4, y - 4, 5, 4, '#a89468'); landBlob(R, x + 4 - lit, y - 5, 3, 2, '#c4b080'); R(x + 3, y - 9, 3, 2, '#8a7850'); R(x + 4, y - 10, 1, 1, '#6a5a3c'); };

// Where things are in a camp, that move and so are not in its picture (showWild paints them every frame): its fire,
// and the cloth of its banner, by the top of the pole it flies from.
const WILD_CAMP = { fire: [214, 90], banner: [178, 10] };
// An outlaws' camp, seen from within it. Firs stand behind its palisade, which is of pointed logs half as high
// again as a man, lashed along two rails, with its gate standing open on the road into the wood, the heads of
// their dead over it, and a platform to watch from by the wall. Before the wall are their tents, their fire in its
// ring of stones with the pot over it, the pole of their banner, their spears in a rack, their wood cut and stacked,
// and what they have taken, under a roof of hides. The earth is trodden bare, with the ruts of carts in from the gate.
function wildCamp(P) {
  const { R, H, se, lit, seed } = P, [fx, fy] = WILD_CAMP.fire, px = WILD_CAMP.banner[0], g0 = 280, g1 = 326, foot = WILD_FAR;
  const wood = ['#5e4228', '#6a4a2c', '#74522f', '#7e5a34'], dark = '#2a1c10', topAt = i => 31 + Math.floor(H(i, 1) * 7);
  // on the ground: the ruts of carts in from the gate, the ash about the fire, straw at the doors of the tents, and the shade of the wall
  P.floor((x, y) => (Math.abs(x - (g0 + g1) / 2 + (y - foot) * 0.55) < 26 ? 0.5 : 0));
  // Iron rims cut into the road and leave a ridge of loose dirt along each rut. The prints between fade away.
  for (let q = 0; q < 86; q++) {
    const cx = Math.round((g0 + g1) / 2 - q * 0.55 - Math.sin(q * 0.05) * 14), y = foot + 1 + q, worn = q / 86;
    for (const d of [-1, 1]) {
      const x = cx + d * (8 + (q >> 5)) + Math.round((H(q >> 2, 2 + d) - 0.5) * 1.6);
      if (H(q, 27 + d) < worn * 0.64) continue;
      R(x - 2, y, 5, 1, 'rgba(75,42,20,.14)'); R(x, y, 2, 1, shade(P.bare, 0.73 + worn * 0.16));
      R(x - lit * 2, y, 1, 1, shade(P.bare, 1.16 - worn * 0.1));
      if (q % 4 === 0) R(x + d * 4, y, 2, 1, shade(P.bare, 0.8));
    }
    if (q % 8 === 3) {
      const x = cx + (q % 16 > 7 ? 2 : -3);
      R(x, y, 3, 1, 'rgba(52,31,15,.32)'); R(x, y + 1, 1, 2, 'rgba(52,31,15,.27)'); R(x + 2, y + 1, 1, 2, 'rgba(52,31,15,.27)');
    }
  }
  // Scuffs from the tents and the stores towards the fire.
  for (let i = 0; i < 108; i++) {
    const t = H(i, 29), x = Math.round(i % 2 ? 26 + t * 164 : 402 - t * 166), y = 96 + Math.floor(19 * Math.sin(t * 2.6) + H(i, 30) * 22);
    const w = 3 + Math.floor(H(i, 31) * 8);
    R(x, y, w, 1, 'rgba(64,39,15,.21)'); R(x + lit, y + 1, w - 2, 1, 'rgba(221,176,100,.23)');
  }
  landBlob(R, fx, fy + 6, 26, 7, 'rgba(60,54,48,.34)'); landBlob(R, fx, fy + 5, 17, 4, 'rgba(40,36,32,.4)');
  for (let q = 0; q < 46; q++) R(fx - 24 + Math.floor(H(q, 4) * 48), fy + 1 + Math.floor(H(q, 5) * 11), 1, 1, q % 3 ? '#2a2622' : '#c9c4ba');
  for (let q = 0; q < 60; q++) R((q % 2 ? 44 : 380) - 22 + Math.floor(H(q, 6) * 44), foot + 2 + Math.floor(H(q, 7) * 9), 2, 1, q % 3 ? '#c9a94e' : '#a8883a');
  if (P.cast > 0) { const len = Math.round(5 + P.low * 20); for (let x = -8; x < 436; x += 2) { if (x >= g0 && x < g1) continue; const l = len + (Math.floor(x / 6) % 2 ? 0 : 2) + Math.round(H(x >> 2, 8) * 2); for (let q = 0; q < l; q++) R(x + Math.round(lit * q * (0.4 + P.low)), foot + q, 2, 1, `rgba(24,18,10,${(0.2 * P.cast * (1 - q / l * 0.5)).toFixed(3)})`); } }
  P.floorDone();
  // the wood behind, and the road going into it from the gate
  for (let i = 0; i < 40; i++) landPine(P.leafR(P.pinesFar), i * 11 - 4 + Math.floor(H(i, 9) * 8), 74, Math.round(30 + H(i, 10) * 26), P.pinesFar, lit, 0, P.snow);
  const pineR = P.leafR(P.pines);
  for (let i = 0; i < 26; i++) { const x = i * 17 - 6 + Math.floor(H(i, 11) * 12); if (x > g0 - 6 && x < g1 + 6) continue; landPine(pineR, x, foot - 2, Math.round(62 + H(i, 12) * 34), P.pines, lit, 0, P.snow); }
  R(g0, 62, g1 - g0, foot - 62, P.pines[0]);
  for (let q = 0; q < 26; q++) { const w = 5 + q * 1.2, cx = (g0 + g1) / 2 + Math.sin(q * 0.2) * 3; R(cx - w / 2, 62 + q, w, 1, mixHex(P.snow ? '#e6ecf3' : shade(P.bare, 0.8 + q * 0.007), P.pines[0], q < 8 ? 0.5 : 0)); }
  landPine(pineR, g0 + 6, 76, 40, P.pines, lit, 0, P.snow); landPine(pineR, g1 - 9, 78, 46, P.pines, lit, 0, P.snow);
  // the palisade
  for (let x = -3, i = 0; x < 432; i++) { const w = 5 + (H(i, 13) > 0.62 ? 1 : 0), top = topAt(i), c = wood[Math.floor(H(i, 14) * 4)];
    if (x + w > g0 - 7 && x < g1 + 7) { x += w; continue; }
    for (let q = 0; q < 4; q++) { const tw = Math.max(1, Math.round(w * (q + 1) / 5)); R(x + ((w - tw) >> 1), top + q, tw, 1, q ? c : shade(c, 1.3)); }
    P.cap(x + ((w - 3) >> 1), top, 3, 1);
    R(x, top + 4, w, foot + 1 - top - 4, c); R(lit > 0 ? x : x + w - 2, top + 4, 1, foot - top - 4, shade(c, 1.24)); R(lit > 0 ? x + w - 2 : x, top + 4, 1, foot - top - 4, shade(c, 0.74)); R(x + w - 1, top + 2, 1, foot - top - 1, dark);
    if (H(i, 15) > 0.7) R(x + 1 + (i % 2), top + 12 + Math.floor(H(i, 16) * 30), 2, 2, shade(c, 0.7));      // a knot
    for (const ry of [46, 71]) { R(x, ry, w - 1, 3, '#967c4a'); R(x, ry, w - 1, 1, '#b49a5e'); R(x, ry + 3, w - 1, 1, 'rgba(20,12,6,.4)'); if (i % 7 === 3) { R(x + 1, ry - 1, 1, 5, '#b49a5e'); R(x + 3, ry - 1, 1, 5, '#7a6238'); } }      // the rails it is lashed along
    x += w; }
  for (let x = -3; x < 432; x += 3) { if (x > g0 - 8 && x < g1 + 6) continue; R(x, foot - 1 + (H(x, 17) > 0.5 ? 0 : 1), 3, 2, shade(P.bare, 0.72)); }      // the earth banked against its foot
  // the gate: its posts, the beam across them with the heads over it, and its bar stood against the wall
  for (const gx of [g0 - 8, g1]) { R(gx, 24, 8, foot + 1 - 24, wood[1]); R(lit > 0 ? gx : gx + 7, 24, 1, foot - 24, shade(wood[1], 1.3)); R(lit > 0 ? gx + 6 : gx, 24, 2, foot - 24, shade(wood[1], 0.68)); R(gx - 1, foot - 2, 10, 3, shade(wood[0], 0.8)); }
  R(g0 - 13, 22, g1 - g0 + 26, 6, wood[2]); R(g0 - 13, 22, g1 - g0 + 26, 1, shade(wood[2], 1.3)); R(g0 - 13, 27, g1 - g0 + 26, 1, dark); R(g0 - 6, 28, 4, 3, '#a48a52'); R(g1 + 2, 28, 4, 3, '#a48a52'); P.cap(g0 - 13, 21, g1 - g0 + 26, 1);
  for (const [sx, tilt] of [[g0 + 10, 0], [g1 - 16, 1]]) { R(sx + 2, 12, 1, 10, '#4a3524'); R(sx, 7 + tilt, 6, 6, '#e6dcc4'); R(sx + 1, 6 + tilt, 4, 1, '#e6dcc4'); R(sx + 1, 9 + tilt, 1, 2, '#1c1310'); R(sx + 4, 9 + tilt, 1, 2, '#1c1310'); R(sx + 2, 12 + tilt, 2, 1, '#b8ad92'); }      // the heads over it
  for (let q = 0; q < 50; q++) { R(g1 + 9 + Math.round(q * 0.16), foot + 1 - q, 3, 1, wood[3]); R(g1 + 9 + Math.round(q * 0.16), foot + 1 - q, 1, 1, shade(wood[3], 1.3)); }      // the bar of it, stood against the wall
  // the platform they watch from, on its legs, with its ladder and its roof of thatch
  { const x0 = 110, x1 = 148, leg = '#4a3320', top = 34;
    for (let q = 0; q <= 38; q++) { R(x0 + 4 + q, top + 10 + q, 2, 1, leg); R(x1 - 2 - q, top + 10 + q, 2, 1, leg); }      // braced
    for (const lx of [x0, x1]) { R(lx - 1, 10, 6, foot + 1 - 10, dark); R(lx, 10, 4, foot + 1 - 10, leg); R(lit > 0 ? lx : lx + 3, 10, 1, foot - 10, shade(leg, 1.5)); }
    R(x0 - 7, top - 1, x1 - x0 + 18, 6, dark); R(x0 - 6, top, x1 - x0 + 16, 4, wood[2]); R(x0 - 6, top, x1 - x0 + 16, 1, shade(wood[2], 1.3));
    R(x0 - 4, top - 11, x1 - x0 + 12, 2, wood[3]); R(x0 - 4, top - 11, x1 - x0 + 12, 1, shade(wood[3], 1.3)); for (let q = x0 - 3; q < x1 + 7; q += 5) R(q, top - 9, 1, 9, leg); P.cap(x0 - 4, top - 12, x1 - x0 + 12, 1);
    for (let q = 0; q < 9; q++) { const w = x1 - x0 + 24 - q * 3, c = q % 2 ? '#b89a4e' : '#a4863c'; R((x0 + x1) / 2 + 2 - w / 2, 10 - q, w, 1, c); if (q === 0) R((x0 + x1) / 2 + 2 - w / 2, 11, w, 1, '#5a4620'); if (q % 2 === 0) P.cap((x0 + x1) / 2 + 4 - w / 2, 10 - q, w - 4, 1); }
    for (let q = 0; q < 13; q++) R(x0 - 9 + q * 5 + Math.floor(H(q, 18) * 3), 12, 1, 2 + (q % 2), '#a4863c');
    R(x0 + 6, top + 4, 2, foot - top - 3, '#8a6a42'); R(x0 + 15, top + 4, 2, foot - top - 3, '#8a6a42'); for (let q = top + 8; q < foot; q += 6) R(x0 + 7, q, 9, 1, '#a07c4e'); }
  // the pole of their banner (its cloth is painted as it flies: showWild)
  R(px, 8, 2, foot + 1 - 8, '#4a3524'); R(lit > 0 ? px : px + 1, 8, 1, foot - 8, '#6a4e36'); R(px - 1, 7, 4, 1, '#c9a94e'); R(px - 2, foot - 1, 6, 2, shade(P.bare, 0.7));
  // their tents, and what they have taken under its roof of hides
  wildTent(P, 90 + Math.floor(H(1, 32) * 3), foot, -1, seed + 2, '#966046');
  wildTent(P, 24 + Math.floor(H(2, 32) * 5), foot + 4, 1, seed + 1, '#b0946a');
  // A bedroll tied around a reed mat just outside the tent.
  R(54, foot + 6, 25, 1, 'rgba(20,12,6,.36)'); R(56, foot, 20, 6, '#633324'); R(56, foot, 20, 3, '#a95736');
  R(57, foot, 18, 1, '#c87a48'); R(74, foot + 1, 3, 4, '#e1ba80'); R(75, foot + 2, 1, 2, '#8c613b');
  for (const x of [59, 69]) { R(x, foot, 2, 6, '#433228'); R(x, foot + 2, 2, 1, '#c99e5e'); }
  P.cap(56, foot - 1, 20);
  { const x0 = 350, x1 = 424, hide = '#9a8058';
    R(x0 + 4, 58, x1 - x0 - 8, foot - 58, 'rgba(12,8,4,.4)');
    roomJar(R, x0 + 61, foot + 1, 2, lit, '#b65a36');
    R(x0 + 56, foot - 16, 12, 2, '#e5b877'); R(x0 + 56, foot - 13, 12, 1, '#632c21');
    wildCrate(R, x0 + 10, foot + 1, 16, 13, lit); wildCrate(R, x0 + 14, foot - 12, 12, 9, lit); wildBarrel(R, x0 + 30, foot + 2, lit); wildBarrel(R, x0 + 43, foot + 1, lit); wildSack(R, x0 + 56, foot + 2, lit); wildSack(R, x0 + 62, foot + 4, lit);
    // Onions and strips of meat hang under the eaves.
    for (let i = 0; i < 4; i++) {
      const x = x0 + 27 + i * 6, y = 64 + Math.floor(H(i, 33) * 4);
      R(x, 57, 1, y - 57, '#c2a379');
      if (i % 2) { R(x - 1, y - 2, 3, 6, '#7a2d22'); R(x - 1, y - 1, 1, 4, '#d47c4f'); R(x, y + 4, 2, 1, '#56261c'); }
      else for (let j = 0; j < 3; j++) { const u = x - 2 + j % 2 * 2; R(u, y - 3 + j * 2, 3, 3, '#bb8042'); R(u, y - 3 + j * 2, 2, 1, '#f0c37c'); }
    }
    for (let q = 0; q < 13; q++) { const xa = x0 + 6 - q * 0.7, w = x1 - x0 - 12 + q * 1.4; R(xa, 46 + q, w, 1, q < 2 ? shade(hide, 1.2) : q > 10 ? shade(hide, 0.7) : q % 4 === 3 ? shade(hide, 0.9) : hide); }
    for (let q = 0; q < 6; q++) R(x0 + 2 + q * 13 + Math.floor(H(q, 19) * 4), 59, 3, 2 + (q % 2), shade(hide, 0.7));      // the edge of the hides hanging
    for (let q = 0; q < 13; q++) {
      for (let j = 0; j < 5; j++) {
        const x = x0 + 13 + j * 12 + Math.round((j - 2) * q * 0.23);
        R(x, 46 + q, 1, 1, '#745032'); R(x + 1, 46 + q, 1, 1, '#bba06c');
      }
    }
    R(x0 + 1, 55, x1 - x0 - 2, 2, '#773520');
    P.cap(x0 + 6, 45, x1 - x0 - 12, 2);
    for (const lx of [x0 - 2, x1]) { R(lx, 56, 2, foot + 3 - 56, '#4a3524'); R(lit > 0 ? lx : lx + 1, 56, 1, foot + 3 - 56, '#6a4e36'); } }
  // their spears in a rack, and two shields against it
  { const x0 = 238; R(x0, foot - 24, 2, 26, wood[1]); R(x0 + 28, foot - 24, 2, 26, wood[1]); R(x0 - 2, foot - 23, 34, 2, wood[2]); R(x0 - 2, foot - 23, 34, 1, shade(wood[2], 1.3)); P.cap(x0 - 2, foot - 24, 34, 1);
    for (let q = 0; q < 5; q++) { const sx = x0 + 4 + q * 5; for (let r = 0; r < 46; r++) { const px = sx + Math.round((r - 22) * 0.07 * (q - 2)); R(px, foot + 2 - r, 1, 1, r > 40 ? '#d4d8dc' : '#a8885a'); if (r > 38 && r < 44) R(px - 1, foot + 2 - r, 3, 1, '#b4b8bc'); } }
    for (const [sx, c] of [[x0 - 5, '#7a2a20'], [x0 + 19, '#3a5a72']]) { landBlob(R, sx + 6, foot - 5, 7, 7, shade(c, 0.6)); landBlob(R, sx + 6 - lit, foot - 6, 6, 6, c); landBlob(R, sx + 6 - lit * 2, foot - 8, 3, 2, shade(c, 1.3)); R(sx + 5, foot - 7, 2, 2, '#c9a94e'); } }
  // their wood, cut and stacked, with the block it is split on
  { const x0 = 127, bx = 158;      // (the wood is under the platform, out of the wet)
    for (let r = 0; r < 4; r++) for (let q = 0; q < 4 - (r >> 1); q++) { const lx = x0 + q * 5 + (r % 2) * 2, ly = foot + 1 - r * 4; R(lx, ly - 4, 4, 4, '#6a4a2c'); R(lx + 1, ly - 3, 2, 2, (q + r) % 3 ? '#c9a878' : '#b89868'); R(lx, ly - 4, 4, 1, '#8a6a42'); }
    R(x0 - 2, foot + 1, 24, 1, 'rgba(0,0,0,.26)'); R(bx, foot - 4, 10, 7, '#5e4228'); R(bx, foot - 5, 10, 2, '#c9a878'); R(bx + 4, foot - 12, 1, 8, '#7a5c3a'); R(bx + 2, foot - 13, 5, 3, '#9aa0a6'); R(bx - 1, foot + 3, 12, 1, 'rgba(0,0,0,.26)'); P.cap(bx, foot - 6, 10, 1); }
  // the fire's ring of stones, what burns in it, and the pot hung over it from three poles (the flame is painted as it burns)
  for (let q = 0; q < 3; q++) R(fx - 9 + q * 6, fy + 3 + (q % 2), 7, 2, q % 2 ? '#2a1c10' : '#4a3020');
  for (let q = 0; q < 12; q++) { const a = q / 12 * Math.PI * 2, sx = fx - 2 + Math.round(Math.cos(a) * 14), sy = fy + 5 + Math.round(Math.sin(a) * 4); R(sx, sy - 2, 4, 3, q % 3 ? '#6e6a62' : '#827c72'); R(sx, sy - 2, 3, 1, '#9a9488'); R(sx, sy + 1, 4, 1, 'rgba(0,0,0,.3)'); }
  for (let q = 0; q <= 34; q++) { R(fx - 15 + Math.round(q * 0.44), fy + 6 - q, 1, 1, '#3a2a1c'); R(fx + 15 - Math.round(q * 0.44), fy + 6 - q, 1, 1, '#3a2a1c'); }
  // A copper kettle blackened at the base, hung on a chain.
  R(fx, fy - 30, 1, 11, '#2a2622');
  for (let j = 0; j < 4; j++) R(fx - 1, fy - 29 + j * 3, 3, 1, '#928470');
  for (const d of [-1, 1]) for (let j = 0; j < 5; j++) R(fx + j * d, fy - 20 + j, 1, 1, '#241910');
  R(fx - 5, fy - 16, 11, 6, '#361f19'); R(fx - 6, fy - 16, 13, 1, '#df9756'); R(fx - 4, fy - 15, 9, 3, '#985233');
  R(lit > 0 ? fx - 3 : fx + 2, fy - 15, 2, 3, '#c47941'); R(fx - 4, fy - 10, 9, 1, '#1c1a18');
  // a great tree outside the wall at the end of it, its head over it
  if (!P.leaves) roomBareTree(R, 440, foot - 4, 146, '#3e2c1e', lit, seed + 1, P.snow); else landTree(P.leafR(P.leaves[1]), 440, foot - 4, 146, P.leaves[1], lit, 0, { trunk: 0.5, wide: 0.36, round: 0.6, bark: '#3e2c1e' });
  for (let i = 0; i < 6; i++) { const x = [4, 96, 168, 262, 340, 426][i] + Math.floor(H(i, 20) * 6); P.bush(P.under, x, foot + 3 + Math.floor(H(i, 21) * 3), 11 + Math.floor(H(i, 22) * 6), 5 + Math.floor(H(i, 23) * 3), null, seed + i); }
}

// Old stones in the grass: what is left of a hall of the Romans. A wall of dressed stone stands at either hand,
// broken down by whole blocks, with weeds along its top and ivy down it; between them the columns of its porch
// stand on their step, some whole and some broken off, and two of them still carry a length of what they held up.
// Cypresses and stone pines have grown up behind. Its paving lies in the grass, lifted and parted by it, with the
// drums of a column that fell, the head of one, and blocks from the wall.
function wildRuin(P) {
  const { R, H, se, lit, seed } = P, foot = WILD_FAR, stone = '#b5ad98', M = WILD_MARBLE;
  const cols = []; for (let i = 0; i < 5; i++) cols.push([128 + i * 43, 0]);      // (each: where, and how tall it still is)
  const pair = 1 + Math.floor(H(1, 1) * 3);      // the two that still carry something are this one and the next
  cols.forEach((c, i) => { c[1] = i === pair || i === pair + 1 ? 60 : H(i, 2) < 0.3 ? 60 : 14 + Math.floor(H(i, 3) * 32); });
  const step = [108, 320];      // the step they stand on, from where to where
  // on the ground: its paving, in rows of slabs that break joint, with grass in the joints and some of them gone; and the shade of the columns
  const slabs = [];
  for (let r = 0; r < 5; r++) for (let q = 0, x = 92 + Math.floor(H(r, 4) * 22) - r * 5; x < 336 + r * 5; q++) { const w = 26 + Math.floor(H(r * 17 + q, 5) * 20), y = foot + 4 + r * 11; if (H(r * 17 + q, 6) > 0.16 + r * 0.13 && x + w < 346 + r * 5) slabs.push([x, y, w, 10, H(r * 17 + q, 7)]); x += w + 1; }
  P.floor((x, y) => (y < foot + 60 && x > 84 && x < 346 ? -0.3 : 0));
  for (const [x, y, w, hh, v] of slabs) {
    const c = shade(mixHex(stone, P.turf, 0.36), 0.9 + v * 0.14), light = shade(c, 1.16), dark = shade(c, 0.74);
    for (let j = 0; j < hh; j++) {
      const bite = j < 3 ? 3 - j : j > hh - 4 ? j - hh + 4 : 0, u = x + Math.floor(bite * H(x, y)), span = w - bite;
      R(u, y + j, span, 1, j === 0 ? light : j === hh - 1 ? dark : c);
      R(lit > 0 ? u : u + span - 1, y + j, 1, 1, light); R(lit > 0 ? u + span - 1 : u, y + j, 1, 1, dark);
    }
    // Pieces of the old red and cream mosaic survive in the first course below the step.
    if (y === foot + 4) for (let u = x + 3; u < x + w - 3; u += 2) {
      if (H(u >> 2, 34) < 0.22) continue;
      const d = Math.abs(3 - ((u >> 1) % 6));
      R(u, y + 2, 2, 5, '#c6b492'); R(u, y + 2 + d, 2, 2, '#985f42');
      if (d < 2) R(u, y + 6, 2, 1, '#6d6251');
    }
    for (let j = 0; j < 7; j++) {
      const u = x + 3 + Math.floor(H(x + j, y + 1) * (w - 8)), b = y + 1 + Math.floor(H(x + j, y + 2) * (hh - 3));
      R(u, b, 1 + j % 4, 1, j % 2 ? 'rgba(54,44,26,.14)' : 'rgba(241,229,191,.2)');
    }
    if (v > 0.38) {
      let u = x + 4 + Math.floor(v * (w - 9));
      for (let j = 0; j < hh; j++) {
        R(u, y + j, 1, 1, dark); R(u + lit, y + j, 1, 1, light);
        if (j === 4) { R(u - 3, y + j + 1, 3, 1, dark); R(u - 5, y + j + 2, 2, 1, dark); }
        u = clamp(u + Math.floor(H(j + x, y) * 3) - 1, x + 2, x + w - 3);
      }
    }
    const moss = mixHex(c, P.under[0], 0.6);
    for (let j = 0; j < 6; j++) {
      const u = x + Math.floor(H(j + x, y + 3) * (w - 3)), h = 1 + Math.floor(H(j + x, y + 4) * 3);
      R(u, y + hh - h, 3, h, moss); R(u + 1, y + hh - h, 1, h, P.turf);
    }
  }
  if (P.cast > 0) for (const [cx, hh] of cols) { const len = Math.round((8 + P.low * 40) * (0.4 + hh / 100)); for (let q = 0; q < len; q++) R(cx - 9 + Math.round(lit * q * (0.45 + P.low * 1.3)), foot + 3 + q, 18, 1, `rgba(20,24,12,${(0.17 * P.cast * (1 - q / len * 0.6)).toFixed(3)})`); }
  P.floorDone();
  // what has grown up behind: cypresses, dark and narrow, and stone pines
  const scrub = P.under.map(c => mixHex(c, P.haze, 0.5));
  for (let i = 0; i < 40; i++) landBush(R, i * 11 + Math.floor(H(i, 28) * 8), 80 + Math.floor(H(i, 29) * 2), 12 + Math.floor(H(i, 30) * 8), 4 + Math.floor(H(i, 31) * 4), scrub, lit, null, seed + i);      // the scrub along the far edge of its ground
  const cyp = se === 3 ? ['#1e3024', '#2a4030', '#3a5440'] : ['#16301e', '#20422a', '#31603a'], cypR = P.leafR(cyp);
  for (let i = 0; i < 8; i++) { const x = [18, 44, 96, 186, 232, 352, 384, 412][i] + Math.floor(H(i, 8) * 10), hh = 54 + Math.floor(H(i, 9) * 30), y = foot - 4 + Math.floor(H(i, 10) * 3);
    R(x - 1, y - 6, 2, 7, '#3a2a1c');
    for (let q = 0; q < hh; q++) { const u = q / hh, w = Math.max(1, Math.round((3.4 + (hh > 70 ? 1 : 0)) * Math.sin(Math.pow(u, 0.62) * Math.PI) + (wildHash(i, q >> 1, seed) - 0.5) * 1.4)), yy = y - 5 - hh + q; cypR(x - w, yy, w * 2, 1, cyp[1]); cypR(lit > 0 ? x - w : x + w - Math.max(1, w >> 1), yy, Math.max(1, w >> 1), 1, cyp[2]); cypR(lit > 0 ? x + w - Math.max(1, w >> 1) : x - w, yy, Math.max(1, w >> 1), 1, cyp[0]); if (P.snow && q % 6 === 2 && w > 1) R(lit > 0 ? x - w : x + w - 2, yy, 2, 1, '#eef3f9'); } }
  if (typeof roomStonePine === 'function') { roomStonePine(P.leafR(['#1c3520', '#28492c', '#40703c', '#356034', '#5a8c48']), 70 + Math.floor(H(1, 11) * 20), foot - 2, 88, lit, 0); roomStonePine(P.leafR(['#1c3520', '#28492c', '#40703c', '#356034', '#5a8c48']), 318 + Math.floor(H(2, 11) * 24), foot - 3, 74, lit, 0); }
  // the walls, at either hand
  if (typeof roomWall === 'function') {
    const tops = [x => 30 + Math.round(Math.max(0, x - 40) * 0.36) + (x > 78 ? 9 : 0), x => 68 - Math.round(Math.max(0, x - 350) * 0.4)];
    [[-4, 106, tops[0], [[34, 48, 54, 66]]], [338, 432, tops[1], []]].forEach(([x0, x1, top, holes], n) => {
      const W = roomWall(x0, x1, foot + 1, top, 7300000 + seed * 4 + n, { ch: 9, holes });
      roomMasonry(R, W, { pal: stone, sun: lit, green: 24, gone: 5 });
      // Small chips collect in the joints of the dressed stone. The ledges catch the snow.
      for (const [a, b, y] of W.blocks) {
        if (b - a < 9) continue;
        const u = H(a, y) > 0.5 ? a + 1 : b - 4;
        R(u, y + 1, 3, 1, '#93886f'); R(u + 1, y + 2, 2, 1, '#d3c7ab');
        if (H(b, y) < 0.35) { R(u, y + 6, 3, 2, '#766d5a'); R(u + 2, y + 5, 1, 1, '#837762'); }
      }
      for (const [a, b, y] of W.tops) P.cap(a, y - 1, b - a, 1);
      for (const [a, , b, d] of holes) { R(a - 3, d, b - a + 6, 3, shade(stone, 1.1)); R(a - 3, d + 3, b - a + 6, 1, shade(stone, 0.6)); R(lit > 0 ? b - 3 : a, 48, 3, d - 48, shade(stone, 0.62)); R(a, 48, b - a, 2, shade(stone, 0.5)); P.cap(a - 3, d - 1, b - a + 6, 1); }      // the sill of its window, and the thickness of the wall in it
      const crest = x => { let y = foot + 1; for (const [a, b, by] of W.blocks) if (x >= a && x < b && by < y) y = by; return y; };      // (the top of the wall at x, where it hangs from)
      P.leaf(() => { roomWallGreen(R, W, se, null); roomIvy(R, n ? 366 + Math.floor(H(n, 12) * 20) : 60 + Math.floor(H(n, 12) * 20), crest, 16 + Math.floor(H(n, 13) * 10), 18, se, lit, null); });
    });
  }
  // the step, the columns on it, and what two of them still carry
  R(step[0], foot - 6, step[1] - step[0], 3, M[1]); R(step[0], foot - 6, step[1] - step[0], 1, M[0]); R(step[0], foot - 3, step[1] - step[0], 5, M[3]); R(step[0], foot + 2, step[1] - step[0], 1, 'rgba(0,0,0,.3)');
  for (let x = step[0] + 14 + Math.floor(H(3, 14) * 10); x < step[1] - 4; x += 26 + Math.floor(H(x, 15) * 14)) R(x, foot - 5, 1, 7, M[4]);
  for (const sd of [0, 1]) { const ex = sd ? step[1] : step[0] - 3; R(ex, foot - 4 + sd, 3, 5 - sd, M[4]); }
  P.cap(step[0], foot - 7, step[1] - step[0], 1);
  cols.forEach(([cx, hh], i) => {
    wildColumn(P, cx, foot - 5, hh, hh < 60, seed + i);
    if (hh === 60 && i !== pair && i !== pair + 1) P.cap(cx - 11, foot - 15 - hh, 23);
  });
  { const xa = cols[pair][0] - 13, xb = cols[pair + 1][0] + 13, y = foot - 5 - 60 - 9;      // (its architrave, its frieze, and the cornice over them, which goes out of the picture)
    R(xa, y - 8, xb - xa, 8, M[2]); R(xa, y - 8, xb - xa, 1, M[0]); R(xa, y - 5, xb - xa, 1, M[3]); R(xa, y - 2, xb - xa, 1, M[3]); R(xa, y - 1, xb - xa, 1, M[4]);
    R(xa, y - 15, xb - xa, 7, M[1]); for (let x = xa + 3; x < xb - 5; x += 9) { R(x, y - 14, 5, 6, M[2]); R(x + 1, y - 14, 1, 6, M[4]); R(x + 3, y - 14, 1, 6, M[4]); }
    R(xa - 2, y - 19, xb - xa + 4, 4, M[1]); R(xa - 2, y - 19, xb - xa + 4, 1, M[0]); R(xa - 2, y - 16, xb - xa + 4, 1, M[4]);
    for (let q = 0; q < 19; q += 3) { const w = 2 + Math.floor(H(q, 17) * 4); R(H(4, 16) < 0.5 ? xa - 2 : xb + 2 - w, y - 19 + q, w, 3, M[3]); }      // the end of it that broke off, ragged
    R(lit > 0 ? xb - 3 : xa, y - 15, 3, 15, M[4]);
    P.leaf(() => roomIvy(R, H(1, 35) < 0.5 ? xa + 2 : xb - 16, y - 6, 30, 14, se, lit, null)); }
  // A stem coils up from the step. Its leaves stir in the wind while the root stays against the stone.
  const vine = P.leafR(P.under);
  cols.forEach(([cx, hh], i) => {
    if (i !== pair && H(i, 36) < 0.42) return;
    const len = Math.min(hh, 15 + Math.floor(H(i, 37) * 30));
    for (let q = 0; q < len; q++) {
      const x = cx + Math.round(Math.sin(q * 0.18 + i * 4) * 8), y = foot - 7 - q;
      R(x, y, 2, 1, '#645637');
      if (q % 3) continue;
      const u = x + (q % 2 ? 1 : -3);
      if (se === 3) {
        if (q % 9 === 3) { R(u + 1, y - 1, 2, 1, '#645637'); R(u + (q % 2 ? 3 : 0), y - 2, 1, 1, '#766344'); }
        continue;
      }
      vine(u, y - 1, 4, 3, P.under[0]); vine(u - lit, y - 2, 3, 2, P.under[1]); vine(u - lit, y - 2, 2, 1, P.under[2]);
      if (se === 0 && q % 9 === 0) P.leaf(() => R(u + 1, y - 3, 2, 1, '#ead3ba'));
    }
  });
  // what has fallen: drums of a column sunk in the turf, the head of one, and blocks from the wall
  for (const x of [20, 93, 339, 401]) {
    const w = 19 + Math.floor(H(x, 38) * 13), y = foot + 4;
    // Snow on the heap follows the highest stone in each strip of it.
    const crest = new Map();
    roomRubble((a, b, span, h, c) => {
      R(a, b, span, h, c);
      if (P.snow) for (let u = a; u < a + span; u++) crest.set(u, Math.min(b, crest.get(u) || y));
    }, x, y, w, 8, seed + x);
    for (const [u, top] of crest) P.cap(u, top - 1, 1);
  }
  for (let q = 0; q < 5; q++) { const bx = (q % 2 ? 344 : 14) + Math.floor(H(q, 19) * 70), by = foot + 4 + Math.floor(H(q, 20) * 9), bw = 9 + Math.floor(H(q, 21) * 8), bh = 5 + Math.floor(H(q, 22) * 3);
    R(bx - 1, by, bw + 3, 1, 'rgba(0,0,0,.26)');
    for (let j = 0; j < bh; j++) {
      const bite = Math.max(0, 3 - j), u = bx + (q % 2 ? bite : 0);
      R(u, by - bh + j, bw - bite, 1, j < 2 ? '#d6cfbc' : j === bh - 1 ? '#94896f' : stone);
      R(lit > 0 ? u + bw - bite - 2 : u, by - bh + j, 2, 1, '#817760');
    }
    R(bx + 3, by - 2, 4, 1, '#94896f'); P.cap(bx + (q % 2 ? 3 : 0), by - bh - 1, bw - 3);
  }
  const down = H(5, 18) < 0.5 ? 60 : 300;
  for (const [dx, dy, dw, dh, end] of [[-14, 9, 19, 10, -1], [10, 13, 17, 10, 1], [32, 8, 15, 9, 1]]) { wildDrum(R, down + dx, foot + dy, dw, dh, lit, end); P.cap(down + dx + 2, foot + dy - dh - 1, dw - 4, 1); }
  { const cx = down === 60 ? 356 : 44, cy = foot + 11; R(cx - 1, cy, 18, 1, 'rgba(0,0,0,.26)'); R(cx, cy - 4, 16, 4, M[1]); R(cx, cy - 4, 16, 1, M[0]); R(cx + 2, cy - 8, 12, 4, M[2]); R(cx + 2, cy - 8, 12, 1, M[1]); R(lit > 0 ? cx + 12 : cx, cy - 4, 4, 4, M[4]); R(cx + 1, cy - 3, 2, 2, M[4]); R(cx + 13, cy - 3, 2, 2, M[3]); P.cap(cx + 2, cy - 9, 12, 1); }
  // what grows among the stones
  for (let i = 0; i < 10; i++) { const x = Math.floor(H(i, 23) * 428); if (x > step[0] - 8 && x < step[1] + 8) continue; P.bush(P.under, x, foot + 2 + Math.floor(H(i, 24) * 6), 11 + Math.floor(H(i, 25) * 8), 5 + Math.floor(H(i, 26) * 4), se === 0 && i % 2 ? '#f0d860' : se === 1 && i % 3 === 0 ? '#d83a2a' : null, seed + i); }
  if (se !== 3) for (let q = 0; q < 26; q++) { const x = step[0] + Math.floor(H(q, 27) * (step[1] - step[0])); R(x, foot + 1 - (q % 3), 1, 2 + (q % 3), q % 2 ? shade(P.turf, 0.8) : shade(P.turf, 1.1)); }      // grass at the foot of the step
}

// All of such a ground that is nearer than the hills, on a sheet of its own: the ground itself with what stands and
// lies on it (WILD_GROUND says who paints it), then grass, flowers and stones wherever the ground is still open,
// and darker growth along the near edge to frame the fight. It is painted from what renderWild has kept of the day
// (B._seen: the season, and the colour of what is far off; B._sun), so that it can be painted a second time just as
// it was but with snow lying on whatever stands there (snow: renderWildSnow asks for that, and takes whatever is
// other than it was for snow). What comes back: the sheet (near), the same with nothing on it but what is leaf
// (veg), where the ground is open and of which kind, before the grass was put on it (clear) and after (lie), and
// where its tufts of grass are.
function wildNear(B, snow) {
  const k = B.wild, seed = B.wseed, W = WILD_GROUND[k] || WILD_GROUND.forest, { se, haze } = B._seen, sun = B._sun, turf = W.turf[se], bare = W.bare[se];
  const near = Object.assign(document.createElement('canvas'), { width: 428, height: 240 }), ctx = near.getContext('2d', { willReadFrequently: true });
  // (veg, leafy: whatever is leaf, the heads of the trees, the bushes, the cypresses, is painted a second time on a
  // sheet of its own while leafy is set, so that it can be found again and moved in the wind: see the end of renderWild.)
  const veg = Object.assign(document.createElement('canvas'), { width: 428, height: 240 }), vg = veg.getContext('2d', { willReadFrequently: true });
  let leafy = false, was = null;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); if (leafy) { vg.fillStyle = col; vg.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); } };
  // (lit: the side the light is on, 1 the left and -1 the right, as the men's shadows have it; kind: of each dot of the
  // ground, whether it is turf, 1, or bare earth, 2; was: the ground as it was before anything was stood on it)
  const lit = sun && sun[0] > 214 ? -1 : 1, kind = new Uint8Array(428 * 240), H = (a, b) => wildHash(a, b, seed), tufts = [];
  const look = () => { try { return ctx.getImageData(0, 0, 428, 240).data; } catch (e) { return null; } };
  // What of the ground can still be seen: a dot of it that is as it was painted, with nothing standing or lying on it.
  const open = () => { const now = was && look(), lie = new Uint8Array(428 * 240); for (let i = 0; i < lie.length; i++) { const a = i * 4; lie[i] = !now || (now[a] === was[a] && now[a + 1] === was[a + 1] && now[a + 2] === was[a + 2]) ? kind[i] : 0; } return lie; };
  // What the painter of a ground is given (P). The brush, a figure between 0 and 1 for any two numbers on this
  // ground (H), the season, the side the light is on; the colours of its turf and its earth, of what is far off
  // (haze), of the firs near and far, of the leaves of its trees this season (three sets, or none in winter) and of
  // what grows under them; whether the sun throws a shadow, and how low it stands. floor paints the ground (more:
  // how much barer it is at a place than its kind of ground is), and floorDone says that all that lies flat is on
  // it: whatever is painted afterwards stands on the ground or lies on it, and is in the way of the snow and the
  // rain. leafR is a brush that knows the colours it is given for leaf, and leaf paints what it is given as leaf:
  // the wind moves leaf, and nothing else. snow: whether this is the ground with snow lying, when a fir and a bare
  // tree are asked for with snow on them; cap lays it along the top of a thing, w across from x, y and so many rows
  // deep; bush is a bush with its cap.
  const pines = se === 3 ? ['#2c3a30', '#3a4a3a', '#4c5c4c'] : ['#22462c', '#2f5a36', '#43804a'];
  const P = { R, H, se, lit, seed, turf, bare, haze, pines, pinesFar: pines.map(c => mixHex(c, haze, 0.42)), leaves: typeof roomLeaves === 'function' ? roomLeaves({ season: se }) : null,
    under: [['#32602a', '#4a8236', '#6ea44a'], ['#2a4e26', '#3f6a30', '#5a8a3e'], ['#5a4a22', '#8a7436', '#b09a48'], ['#4a4032', '#665a44', '#847860']][se], cast: sun ? 1 : 0, low: sun ? sun[3] : 0, snow: !!snow,
    floor: more => { const [all, mid, edge] = W.lie; wildFloor(R, turf, bare, (x, y) => { const dx = (x - 214) / 170, dy = (y - 162) / 62, out = Math.max(Math.abs(x - 214) / 214, (y - 150) / 90); return all + mid * clamp(1.15 - dx * dx - dy * dy, 0, 1) - edge * clamp((out - 0.62) / 0.38, 0, 1) + (more ? more(x, y) : 0); }, seed, kind); },
    floorDone: () => { was = look(); },
    leafR: pal => { const set = new Set(pal); return (x, y, w, hh, c) => { leafy = set.has(c); R(x, y, w, hh, c); leafy = false; }; },
    leaf: fn => { leafy = true; fn(); leafy = false; },
    cap: (x, y, w, deep) => { if (!snow || w < 1) return; x = Math.round(x); y = Math.round(y); w = Math.round(w); deep = deep || 1; R(x, y, w, deep, '#f6f8fb'); for (let q = 0; q < w; q++) if (wildHash(x + q, y, 1683) < 0.45) R(x + q, y + deep, 1, 1, '#d3dcea'); },
    bush: (pal, cx, foot, w, hh, bloom, sd) => { landBush(P.leafR(pal), cx, foot, w, hh, pal, lit, bloom, sd); P.cap(cx - w * 0.2, foot - Math.round(hh * 1.1), w * 0.4, 1); } };
  if (typeof landPine === 'function' && typeof roomMouth === 'function') W.paint(P); else { P.floor(); P.floorDone(); }      // (with the brushes of the landmarks and the rooms: a page without them has the bare ground)
  // ---- grass, flowers and stones about the place, wherever the ground is open; and darker growth along the near edge to frame the fight ----
  const first = snow && B._clear ? B._clear : open(), at = (x, y) => first[y * 428 + x], tc = se === 3 ? '#8c8862' : se === 2 ? '#8a8440' : mixHex(turf, '#3f7a2c', 0.55);
  const tuft = (x, y, c) => { tufts.push([x, y]); R(x, y - 3, 1, 3, c); R(x + 1, y - 2, 1, 2, shade(c, 1.2)); R(x + 2, y - 4, 1, 4, c); R(x - 1, y - 1, 1, 1, c); };
  for (let n = 0, put = 0; n < 460 && put < 110; n++) { const x = 2 + Math.floor(H(n, 101) * 422), y = 92 + Math.floor(H(n, 102) * 144), on = at(x, y); if (!on || !at(x + 2, y) || (on === 2 && H(n, 103) > 0.16)) continue; tuft(x, y, n % 4 ? tc : shade(tc, 1.2)); put++; }      // (few of them on bare earth)
  if (se < 2) { const fl = se ? ['#d83a2a', '#f0d860', '#d83a2a'] : ['#f4f0e0', '#f0d860', '#d8a0d8']; for (let n = 0; n < (se ? 36 : 90); n++) { const x = Math.floor(H(n, 104) * 426), y = 90 + Math.floor(H(n, 105) * 146); if (at(x, y) !== 1) continue; R(x, y, 1, 1, fl[n % 3]); if (n % 2) R(x + 1, y, 1, 1, fl[n % 3]); R(x, y + 1, 1, 1, tc); } }
  const grey = ['#c4beb0', '#a8a294', '#8c8678', '#706a5e', '#565046'].map(c => mixHex(c, bare, 0.3));      // (a stone here and there, low in the ground)
  if (k !== 'rock') for (let n = 0; n < 8; n++) { const x = 8 + Math.floor(H(n, 106) * 410), y = 104 + Math.floor(H(n, 107) * 126), w = 4 + Math.floor(H(n, 108) * 5); if (!at(x - 3, y) || !at(x + 3, y) || !at(x, y - 3)) continue; R(x - 1, y, w + 2, 1, 'rgba(0,0,0,.18)'); R(x, y - 2, w, 2, grey[2]); R(x + 1, y - 3, w - 2, 1, grey[1]); R(lit > 0 ? x : x + w - 2, y - 2, 2, 1, grey[0]); R(lit > 0 ? x + w - 1 : x, y - 2, 1, 2, grey[4]); P.cap(x + 1, y - 4, w - 2, 1); }
  const dk = se === 3 ? ['#2c241a', '#3a3024', '#4a3e2e'] : [shade(tc, 0.42), shade(tc, 0.56), shade(tc, 0.72)], frameR = P.leafR(dk);
  if (typeof landBush === 'function') for (let n = 0; n < 26; n++) landBush(frameR, n * 17 + Math.floor(H(n, 110) * 10), 244 + Math.floor(H(n, 111) * 3), 18, 11, dk, lit, null, seed + n);
  if (k === 'forest') for (let n = 0; n < 18; n++) {
    const x = 5 + n * 24 + Math.floor(H(n, 112) * 19), height = 5 + Math.floor(H(n, 113) * 6) + (x < 80 || x > 348 ? 5 : 0);
    if (n % 3) wildFrond(frameR, x, 241, height - 2, dk[0], dk[2], lit);
    for (let q = 0; q < 5; q++) {
      const d = q - 2, h = height - Math.floor(H(n * 5 + q, 114) * 5);
      for (let j = 0; j < h; j++) {
        const u = x + d + Math.round(d * j * j / (h * 3));
        frameR(u, 239 - j, j < h - 2 ? 3 : 1, 1, dk[q % 2]); frameR(u - lit, 239 - j, 1, 1, dk[2]);
      }
    }
  }
  const lie = open();
  for (let n = 0; n < 4; n++) R(0, 224 + n * 4, 428, 4, `rgba(15,20,8,${(0.06 + n * 0.05).toFixed(3)})`);      // (the dark laid along the near edge of the picture: on the sheet of what is leaf as on the picture)
  vg.globalCompositeOperation = 'source-atop'; for (let n = 0; n < 4; n++) { vg.fillStyle = 'rgba(15,20,8,' + (0.06 + n * 0.05).toFixed(3) + ')'; vg.fillRect(0, 224 + n * 4, 428, 4); } vg.globalCompositeOperation = 'source-over';
  return { near, veg, clear: first, lie, tufts };
}
function renderWild(B) {
  const cv = document.createElement('canvas'); cv.width = 428; cv.height = 240;
  const main = cv.getContext('2d'), k = B.wild, seed = B.wseed || (B.wseed = 1 + Math.floor(Math.random() * 900));      // no two fights on quite the same ground
  let ctx = main;      // (what is being painted on: the picture, then a sheet for all that stands nearer than the hills, then the sky under cloud)
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const h = i => Math.abs(Math.sin((i + seed) * 127.1 + 311.7) * 43758.5453) % 1;
  const blob = (cx, cy, rx, ry, col) => { ctx.fillStyle = col; for (let yy = -ry; yy <= ry; yy++) { const hw = Math.round(rx * Math.sqrt(1 - (yy * yy) / (ry * ry))); ctx.fillRect(Math.round(cx - hw), Math.round(cy + yy), hw * 2, 1); } };
  // The ground a fight is fought on keeps the year, as the province round it does (se: 0 spring, 1 summer, 2 autumn,
  // 3 winter): the grass fresher or drier or gone to straw, the trees lighter in spring and some of them in blossom,
  // turned in autumn, and bare in winter but for the firs.
  const se = typeof sceneSeason === 'function' ? sceneSeason() : 0;
  const W = WILD_GROUND[k] || WILD_GROUND.forest, turf = W.turf[se], bare = W.bare[se];
  B._soil = [turf, bare]; B._ground = W.lie[0] > 0.5 ? bare : turf;      // (kept: what a man's feet raise is of the colour of what he stands on, fightDust; and the wet of rain is of the colour there is most of, showWet)

  // ---- sky: paler toward the horizon, the sun, a few clouds ----
  // The sun is where the hour has it, by the same sky the fight takes its light from (see drawBattle): coming up
  // over the hills on the left in the morning, high at noon, and going down behind them on the right, redder the
  // lower it is and with the sky lit about it. (sun: where, its colour, and how low, 0 at noon to 1 on the hills.)
  const hour = typeof yardSky !== 'function' || typeof mixHex !== 'function' ? null : typeof provSky === 'function' && typeof G !== 'undefined' && G && G.field ? provSky() : typeof sceneClock === 'function' ? yardSky(sceneClock()) : null;
  const crest = x => 36 + Math.round(Math.sin(x * 0.019 + seed) * 8 + Math.sin(x * 0.047 + 2) * 4);      // how high the further hills stand, at x (see below)
  const sunX = hour && hour.sun ? Math.round(128 + (hour.sun[0] - 40) / 510 * 172) : 0;      // (it keeps to the middle of the sky, between the two lists of names in the corners)
  const sun = !hour ? [330 - (seed % 200), 18, '#fdf4d0', 0] : hour.sun ? [sunX, Math.round(10 + (hour.sun[1] - 12) / 45 * (crest(sunX) - 12)), mixHex(hour.sunCol, '#ffffff', 0.3), clamp((hour.sun[1] - 12) / 58, 0, 1)] : null;
  B._sun = sun;      // (kept: the men's shadows are thrown from it. See drawBattle.)
  // And the sky itself is the colour the hour makes it: the blue of the day, with whatever the yard's sky has more or
  // less than its own day's blue at that hour (yardSky's bands) put into it, so that it is rose and pale at first
  // light and red and gold at the day's end, down to the hills.
  { const DAYB = ['#8fbcd4', '#a9cfdc', '#c5dfe0'], rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    const bandAt = (b, y) => { const t = Math.min(1, y / 57) * 2, a = rgb(b[t < 1 ? 0 : 1]), z = rgb(b[t < 1 ? 1 : 2]), f = t < 1 ? t : t - 1; return a.map((v, i) => v + (z[i] - v) * f); };
    const turned = !!hour && hour.bands.join() !== DAYB.join();
    for (let y = 0; y < 60; y += 3) {
      if (!turned) { R(0, y, 428, 3, shade('#9cc0d8', 0.9 + y / 190)); continue; }
      const now = bandAt(hour.bands, y), day = bandAt(DAYB, y), f = 0.9 + y / 190;
      R(0, y, 428, 3, 'rgb(' + [156, 192, 216].map((v, i) => clamp(Math.round(v * f + now[i] - day[i]), 0, 255)).join(',') + ')');
    } }
  if (sun) {
    const [sx, sy, sc, low] = sun, n = parseInt(sc.slice(1), 16), glow = a => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
    if (low > 0.4) { blob(sx, crest(sx) + 4, 96, 24, glow((low - 0.4) * 0.4)); blob(sx, crest(sx) + 4, 56, 16, glow((low - 0.4) * 0.4)); }
    blob(sx, sy, 15, 15, glow(0.14)); blob(sx, sy, 11, 11, glow(0.16));
    if (typeof skySun === 'function') skySun(ctx, sx, sy, sc, low, hour ? mixHex(hour.bands[2], sc, 0.35) : sc); else blob(sx, sy, 9, 9, sc);      // (the sun there is over the school: yard.js)
  }
  // The clouds are not painted here: they go over, so drawBattle draws them every frame, between this sky and the
  // hills (B._land, at the end of this). Kept for it: where each begins, where its foot is, how wide it is and how big
  // its heads (they are the clouds there are over the school: cloudRows, in yard.js), which cloud it is, and how fast
  // against the others; and their colours at this hour, the body of a cloud, its top, and its underside, which the
  // sun reddens when it is low.
  B._clouds = [0, 1, 2, 3].map(c => { const r = 7 + Math.round(h(c) * 3); return { x: 40 + h(c + 40) * 350, y: Math.round(r * 1.5 + 3 + h(c + 50) * 16), w: Math.round(r * 5 + h(c + 70) * 14), r, seed: 300 + (seed % 89) * 4 + c, sp: 0.75 + h(c + 60) * 0.5 }; });
  B._cloudCol = !hour ? ['#eef5f8', '#f8fbfc', '#dfeaf0'] : [hour.cloud, mixHex(hour.cloud, '#ffffff', 0.6), mixHex(mixHex(hour.cloud, hour.bands[0], 0.16), hour.sunCol, sun ? sun[3] * 0.4 : 0)];
  // ---- two ranges of far hills, bluer and fainter the further off ----
  // They keep the year too: fresh in spring, bracken and turned woods in autumn, dead grass under a cold haze in
  // winter. (Each range, and what catches the eye along its crest.)
  const HILL = [['#93b0a6', '#a8c0b6', '#72975c', '#5f864e'], ['#8fa9a6', '#a3bab6', '#6c8b68', '#5c7a58'], ['#a3a498', '#b6b6a8', '#94805a', '#7c6238'], ['#99a5ae', '#aeb8bf', '#7d8472', '#676c5e']][se];
  const rise = x => 52 + Math.round(Math.sin(x * 0.031 + 1 + seed) * 6 + Math.sin(x * 0.085) * 3);      // how high the nearer hills stand, at x
  B._crest = new Uint8Array(428);      // (kept: the row the hills begin at in each column of the picture, with the sky over it. renderWildSnow asks.)
  for (let x = 0; x < 428; x += 2) B._crest[x] = B._crest[x + 1] = Math.min(crest(x), rise(x) - (h(x + 300) > 0.7 ? 2 : 0));
  const hills = ([far, farL, near, nearD]) => {
    for (let x = 0; x < 428; x += 2) { const t = crest(x); R(x, t, 2, 46, far); if (h(x) > 0.82) R(x, t, 2, 1, farL); }
    for (let x = 0; x < 428; x += 2) { const t = rise(x); R(x, t, 2, Math.max(30, 84 - t), near); if (h(x + 300) > 0.7) R(x, t - 2, 2, 2, nearD); }      // (down to the ground, wherever nothing stands in front of them)
  };
  hills(HILL);
  // Everything nearer than the hills is painted on a sheet of its own (wildNear), and laid over them when it is
  // done: so that it can be laid over a second sky as well, the one there is under cloud (see the end of this).
  B._seen = { se, haze: hour ? mixHex(hour.bands[2], '#9fb4b0', 0.5) : '#9fb4b0' };      // (kept: wildNear paints by it, now and again when snow lies)
  const N0 = wildNear(B, false), fg = N0.near;
  B._tufts = N0.tufts; B._clear = N0.clear; B._lie = N0.lie;      // (kept: the grass, for the wind; and where the ground is open, and whether turf or earth. wildOpen asks.)
  let shafts = null;      // (the sun coming down through a wood, if this is one and it is in leaf)
  // Each shaft opens out towards the ground. A few motes catch the light under the boughs.
  if (W.shafts && se !== 3) shafts = () => {
    for (let n = 0; n < 5; n++) {
      const x = 30 + n * 90 + h(n + 77) * 40, k = clamp((x + 6 - sun[0]) / 150, -0.8, 0.8), wide = 7 + Math.round(h(n + 82) * 8);
      for (let q = 0; q < 86; q++) {
        const u = Math.round(x + q * k), w = wide + (q >> 3), v = 12 + q, light = Math.min(1, q / 18, (86 - q) / 32);
        ctx.fillStyle = 'rgba(255,242,184,' + (light * 0.054).toFixed(3) + ')';
        ctx.fillRect(u, v, w, 1); ctx.fillRect(u + 2, v, w >> 2, 1); ctx.fillRect(u + w + 3, v, 2 + (q >> 5), 1);
        if (q > 32 && q < 74 && h(n * 100 + q + 900) < 0.1) { ctx.fillStyle = 'rgba(255,236,165,.58)'; ctx.fillRect(u + 2 + q % (w - 2), v, 1, 1); }
      }
    }
  };
  // ---- what the wind moves (showSway, in show.js, moves it) ----
  // All that is leaf was painted on its own sheet as well. Of that, what can still be seen in the finished picture
  // (nothing standing in front of it) is kept twice more: as it is a dot downwind of where it stands, and two dots;
  // and only where a leaf may go, which is over open sky or the hills or other leaf, never across a trunk, a wall or
  // a stone. While a gust is on a part of the picture the further of these is laid over that part, and the leaves
  // there are out downwind; when it has passed they are back. And a few of the leaves themselves, to turn to the
  // light (B._leaves: where, and the colour of each a little lightened).
  B._sway = null; B._leaves = [];
  try {
    const F = fg.getContext('2d').getImageData(0, 0, 428, 240).data, V = N0.veg.getContext('2d').getImageData(0, 0, 428, 240).data, N = 428 * 240, vis = new Uint8Array(N), free = new Uint8Array(N);
    let any = 0;
    for (let i = 0; i < N; i++) { const a = i * 4, leaf = V[a + 3] > 250 && F[a + 3] > 250 && Math.abs(F[a] - V[a]) + Math.abs(F[a + 1] - V[a + 1]) + Math.abs(F[a + 2] - V[a + 2]) < 8; vis[i] = leaf ? 1 : 0; free[i] = leaf || F[a + 3] < 10 ? 1 : 0; any += vis[i]; }
    if (any > 40) {
      B._sway = [1, 2].map(d => { const cv2 = Object.assign(document.createElement('canvas'), { width: 428, height: 240 }), c2 = cv2.getContext('2d'), img = c2.createImageData(428, 240), D = img.data;
        for (let y = 0; y < 240; y++) for (let x = d; x < 428; x++) { const t = y * 428 + x, sp = t - d; if (!vis[sp] || !free[t]) continue; const a = sp * 4, b = t * 4; if (vis[t] && Math.abs(V[a] - F[b]) + Math.abs(V[a + 1] - F[b + 1]) + Math.abs(V[a + 2] - F[b + 2]) < 8) continue; D[b] = V[a]; D[b + 1] = V[a + 1]; D[b + 2] = V[a + 2]; D[b + 3] = 255; }
        c2.putImageData(img, 0, 0); return cv2; });
      for (let q = 0; q < 400 && B._leaves.length < 70; q++) { const x = Math.floor(h(q + 2000) * 428), y = Math.floor(h(q + 2010) * 96), a = (y * 428 + x) * 4; if (vis[y * 428 + x]) B._leaves.push([x, y, [0, 1, 2].map(c3 => Math.round(V[a + c3] + (255 - V[a + c3]) * 0.3)).join(',')]); }
    }
  } catch (e) { B._sway = null; B._leaves = []; }
  main.drawImage(fg, 0, 0); B._near = fg;      // (kept: where it is clear above the ground, there is sky or the hills. renderWildSnow asks.)
  if (shafts && sun) { ctx = main; shafts(); }
  // The hills and all that stands in front of them, as far down as the ground, a second time with nothing behind:
  // laid back over the clouds once they are drawn (drawBattle), so that a cloud goes behind the hills and the trees.
  { const land = Object.assign(document.createElement('canvas'), { width: 428, height: 84 }); ctx = land.getContext('2d'); hills(HILL); ctx.drawImage(fg, 0, 0);
    if (shafts && sun) { ctx.globalCompositeOperation = 'source-atop'; shafts(); ctx.globalCompositeOperation = 'source-over'; }      // (the light through the leaves, where it falls on something: on the open sky the picture has it already)
    B._land = land; }
  // ---- the same sky under cloud ----
  // What is above the ground, painted a second time as it is when the weather has closed in: the blue gone out of
  // the sky, a deck of cloud across it with only a pale place where the sun is, and the hills gone grey and faint
  // behind the same trees. drawBattle lays it over the fair sky by how much cloud there is (yardWeather's over), so
  // the sun goes in as the cloud comes on, and rain and snow fall out of a sky that could hold them.
  if (typeof mixHex === 'function') {
    const dull = Object.assign(document.createElement('canvas'), { width: 428, height: 84 }), grey = '#8d98a3', over = mixHex('#9cc0d8', grey, 0.8), low = mixHex(over, '#ffffff', 0.2);      // (low: the sky as it is down at the hills)
    ctx = dull.getContext('2d');
    for (let y = 0; y < 60; y += 3) R(0, y, 428, 3, shade(over, 0.9 + y / 190));
    R(0, 60, 428, 18, low);
    if (sun) { blob(sun[0], sun[1], 24, 11, 'rgba(255,255,255,.09)'); blob(sun[0], sun[1], 13, 6, 'rgba(255,255,255,.1)'); }      // where the sun is, behind it
    for (let c = 0; c < 9; c++) {      // banks of it, one behind another: the far ones low down, small and pale, and the ones overhead big and dark
      const k = c / 8, cx = Math.round(h(c + 1500) * 428), cy = Math.round(52 - k * 42), cols = ['#c6cdd4', '#a9b1ba', '#8e98a3', '#77828e'].map(q => mixHex(q, low, 0.5 * (1 - k)));
      for (const q of cloudRows(900 + c, Math.round(170 + h(c + 1520) * 110), 6 + Math.round(k * 5), 0, 1)) { ctx.fillStyle = cols[q[3]]; ctx.fillRect(cx + q[0], cy + q[1], q[2], 1); }
    }
    hills([mixHex(HILL[0], low, 0.6), mixHex(HILL[0], low, 0.6), shade(mixHex(HILL[2], grey, 0.3), 0.93), shade(mixHex(HILL[3], grey, 0.3), 0.93)]);
    ctx.drawImage(fg, 0, 0);
    B._dull = dull;
  }
  return cv;
}

const ARENA_PIERS = [22, 76, 130, 184, 238, 292, 346, 400];      // x of each pier of the wall round the sand, six dots wide: a torch stands on the first and third of either side, the gate is between the middle two, and a banner hangs in the middle of each bay
const ARENA_BAYS = [-26, 28, 82, 136, 244, 298, 352, 406];      // where the wall between two piers begins, either side of the gate

// A wall of the arena's own stone, laid block by block from x0 to x1 and from y0 down to y1: each block a little
// lighter or darker than its neighbours, the joints between them in the wall's shade. A provincial mason lays blocks of
// every length in courses of every height; a city's are all of a size, and each has the light along its top.
function arenaStone(R, th, x0, y0, x1, y1, seed) {
  const hts = th.rough ? [5, 4, 5, 3] : [4];
  for (let y = y0, r = 0; y < y1; r++) {
    const h = Math.min(hts[r % hts.length], y1 - y);
    for (let x = x0 - (th.rough ? Math.floor(wildHash(r, 0, seed) * 10) : (r % 2) * 10), n = 0; x < x1; n++) {
      const w = th.rough ? 8 + Math.floor(wildHash(n, r, seed) * 13) : 20, a = Math.max(x, x0), b = Math.min(x + w, x1);
      if (b > a) {
        const c = shade(th.wall, (th.marble ? 0.97 : 0.93) + wildHash(n, r, seed + 1) * (th.marble ? 0.06 : 0.14));
        R(a, y, b - a, h, c);
        if (!th.rough) R(a, y, b - a, 1, shade(c, 1.07));
        else if (b - a >= 6 && h >= 3) {
          // The high spots of a rough block catch the sun. The corners have crumbled into the joint.
          const k = wildHash(n, r, seed + 2), chip = a + 1 + Math.floor(k * (b - a - 4));
          R(a, y, b - a - 1, 1, shade(c, 1.14)); R(a, y + 1, 1, h - 2, shade(c, 1.09));
          R(b - 2, y, 1, h - 1, shade(c, 0.79)); R(a, y, 1, 1, th.wallLine);
          R(chip, y + 1, 2, 1, shade(c, 0.8)); R(chip + 1, y, 2, 1, c);
          if (h > 3) R(chip - 1, y + 2, 2, 1, shade(c, 1.11));
        }
        if (x + w <= x1) R(x + w - 1, y, 1, h, th.wallLine);
      }
      x += w;
    }
    R(x0, y + h - 1, x1 - x0, 1, th.wallLine);
    y += h;
  }
}

// The benches of the provincial arena are long stones on rubble. The tread catches the light
// and the riser is dark under the lip above it. The lower rows stand further out in the sun.
function provincialRow(R, th, y, r) {
  const hv = (x, k) => wildHash(x, r, 1728 + k), base = shade('#594335', 0.72 + r * 0.07);
  R(0, y - 8, 428, 9, th.step);
  for (let x = 0; x < 428;) {
    const w = Math.min(428 - x, 10 + Math.floor(hv(x, 0) * 13));
    const face = shade(base, 0.86 + hv(x, 1) * 0.22);
    if (w > 1) {
      R(x, y - 7, w - 1, 5, face); R(x, y - 6, 1, 4, shade(face, 1.1));
      R(x, y - 7, w - 1, 1, shade(face, 0.78));
      R(x, y - 2, w - 1, 2, shade('#8d6b49', 0.69 + r * 0.07));
      R(x, y - 1, w - 1, 1, shade('#bf9967', 0.72 + r * 0.055));
      R(x, y, w - 1, 1, '#583e2c');
    }
    if (w > 8) {
      const a = x + 2 + Math.floor(hv(x, 2) * (w - 6));
      R(a, y - 5, 3, 1, shade(face, 0.84)); R(a + 1, y - 4, 2, 1, shade(face, 1.07));
      if (hv(x, 3) < 0.35) { R(a, y - 1, 2, 1, '#684830'); R(a + 2, y - 2, 1, 1, '#ba9665'); }
    }
    x += w;
  }
}

// The first row is a storey above the sand. The steps down to it turn into the dark under
// a little arch at each of the four ways through the seats.
function provincialStands(R, th, lie) {
  const L = th.wallTop, M = th.wall, D = '#604734', hv = (x, y) => wildHash(x, y, 1733);
  R(0, 60, 428, 6, '#3a281e');
  for (let x = -6; x < 428; x += 13) {
    R(x, 61, 12, 4, hv(x, 1) < 0.5 ? '#745438' : '#866445');
    R(x, 61, 12, 1, '#543824'); R(x, 62, 1, 3, '#9e7a52');
    R(x, 60, 12, 1, M); R(x + 1, 60, 4, 1, L);
    if (hv(x, 2) < 0.45) R(x + 7, 63, 4, 1, '#715037');
  }
  for (const a of ARENA_AISLES) {
    R(a, 15, 9, 51, '#38261f');
    for (let y = 15; y < 54; y += 3) {
      const k = hv(a, y);
      R(a + 1, y, 7, 1, k < 0.4 ? '#a9845a' : '#b79469'); R(a + 1, y + 1, 7, 1, '#725239');
      R(a + 2 + Math.floor(k * 3), y, 3, 1, '#d0b282');
      for (const x of [a, a + 8]) R(x, y, 1, 2, x === a ? '#896444' : '#533623');
    }
    R(a, 56, 9, 10, '#180f0e'); R(a + 2, 58, 1, 8, '#432b20');
    R(a + 3, 64, 4, 2, '#4d3324'); R(a + 4, 63, 3, 1, '#321f18');
    for (const d of [0, 1]) {
      const x = a + d * 7;
      for (let y = 57; y < 66; y += 3) { R(x, y, 2, 3, D); R(x, y, 2, 2, d ? M : L); }
      R(x, 55, 2, 2, M); R(x + 1 - d * 2, 54, 2, 2, L);
      R(a + 2 + d * 4, 55, 1, 2, D); R(a + 2 + d * 4, 53, 1, 2, M);
    }
    R(a + 3, 52, 3, 3, '#dcc495'); R(a + 4, 55, 1, 1, L);
    lie(a + 3, 51, 3, 1); lie(a + 2, 52, 1, 1); lie(a + 6, 52, 1, 1);
  }
}

// An arch of long wedges over the iron-bound doors. Each leaf has a ring below the upper strap.
function provincialGate(R, th) {
  const dark = '#36221a', iron = '#30292a', L = th.wallTop, M = th.wall;
  R(190, 70, 48, 16, dark);
  for (const d of [-1, 1]) {
    const side = (a, y, w, h, c) => R(d < 0 ? 214 - a - w : 214 + a, y, w, h, c);
    for (let i = 0; i < 5; i++) {
      const a = 1 + 4 * i, y = 70 + Math.floor(i * i / 4);
      side(a, y, 4, 85 - y, i % 2 ? '#6c3824' : '#804627');
      side(a + (d < 0 ? 3 : 0), y, 1, 85 - y, '#ac6a3c'); side(a + (d < 0 ? 0 : 3), y, 1, 85 - y, '#472519');
      side(a, y, 4, 2, 'rgba(23,13,10,.45)');
    }
    for (const y of [75, 82]) {
      side(2, y, 20, 2, iron); side(3, y, 19, 1, '#635349');
      for (const a of [4, 10, 16, 20]) side(a, y, 1, 1, '#c5aa7a');
    }
    side(4, 77, 4, 4, iron); side(5, 78, 2, 2, '#8e4f2d');
    side(5, 77, 2, 1, '#f1c97f'); side(4, 78, 1, 2, '#ad7b41'); side(5, 80, 2, 1, '#ce984a');
    for (let y = 74; y <= 82; y += 4) { side(21, y, 3, 3, M); side(21, y, 1, 3, d > 0 ? L : '#735035'); }
    for (let i = 0; i < 5; i++) {
      const a = 3 + i * 4, y = 66 + Math.floor(i * i / 3);
      side(a, y, 5, 5, '#65472c'); side(a, y, 4, 4, i % 2 ? M : L); side(a, y, 4, 1, '#e3c48a');
      side(a, y + 3, 3, 1, '#987451'); side(a + 3, y + 2, 1, 2, '#765434');
    }
  }
  R(210, 66, 8, 2, '#ead2a0'); R(211, 68, 6, 3, L); R(212, 71, 4, 1, '#765434');
  R(212, 67, 4, 1, '#bb8c52'); R(213, 68, 2, 2, '#986038');
}

// The city lays its benches in courses of dressed stone. Three steps rise to a row of seats.
function cityRow(R, th, y, r) {
  const sun = 0.64 + r * 0.07, lip = shade(th.wallTop, sun);
  R(0, y - 8, 428, 9, th.step);
  for (let x = r % 2 ? -9 : 0; x < 428; x += 18) {
    const c = shade(th.wall, sun * (0.55 + wildHash(x, r, 1742) * 0.1));
    R(x, y - 7, 17, 6, c); R(x, y - 7, 17, 2, shade(c, 0.68));
    R(x, y - 5, 1, 4, shade(c, 1.24)); R(x, y - 2, 17, 1, shade(th.wallLine, sun));
    R(x, y - 1, 17, 1, lip); R(x, y, 17, 1, '#644436');
  }
}

// A red line up each cheek of the stairs, and a gilded boss above the passage below them.
function cityStairs(R, th, a, lie) {
  R(a, 15, 9, 45, '#42241e');
  for (let y = 15; y < 54; y += 3) {
    const landing = (y - 15) % 9 === 6;
    R(a + 1, y, 7, 1, landing ? '#d8bd8c' : '#b79870'); R(a + 1, y + 1, 7, 1, '#856148');
    R(a + 1, y, 1, 2, '#694633'); R(a + 7, y, 1, 1, th.wallTop);
    for (const x of [a, a + 8]) R(x, y, 1, 2, landing ? '#d89b4a' : '#953729');
  }
  R(a, 55, 9, 6, '#190e0b'); R(a + 1, 57, 1, 4, '#553527');
  for (const d of [-1, 1]) {
    const x = a + 4 + d * 4;
    R(x, 55, 1, 6, th.wall); R(x - d, 55, 1, 2, th.wallLine); R(x - d, 55, 1, 1, th.wallTop);
  }
  R(a, 53, 9, 2, th.wallLine); R(a, 53, 9, 1, '#edd19c');
  R(a + 3, 52, 3, 4, '#923124'); R(a + 4, 53, 1, 2, '#ffdb7a');
  lie(a, 52, 9, 1); lie(a + 3, 51, 3, 1);
}

// A fret in red and cream runs along the rail, under the feet of the front row.
function cityRail(R, lie) {
  R(0, 61, 428, 5, '#68261e'); R(0, 61, 428, 1, '#efdaa4'); R(0, 65, 428, 1, '#4a271e');
  for (let x = -2; x < 428; x += 8) {
    R(x, 62, 5, 1, '#d9af72'); R(x, 63, 1, 1, '#c68a52');
    R(x + 4, 63, 1, 1, '#c68a52'); R(x + 4, 64, 5, 1, '#daa765');
    R(x + 2, 64, 1, 1, '#ecbf67'); R(x + 6, 62, 1, 1, '#ecbf67');
  }
  lie(0, 60, 428, 2);
}

// The iron grille drops behind the arch. Its bars have a point at the foot and a bronze stud at each crossing.
function cityGate(R, th) {
  R(190, 71, 48, 15, '#1d1413'); R(193, 83, 42, 3, '#37241c');
  for (let x = 195; x < 234; x += 6) {
    R(x - 1, 71, 4, 12, '#120e0e'); R(x, 71, 2, 12, '#493d39'); R(x, 71, 1, 12, '#937864');
    R(x, 83, 1, 2, '#78604e');
  }
  for (const y of [76, 81]) {
    R(192, y, 44, 2, '#31211f'); R(192, y, 44, 1, '#736056');
    for (let x = 195; x < 234; x += 6) R(x, y, 1, 1, '#ebbb6a');
  }
  for (const d of [-1, 1]) {
    const side = (a, y, w, h, c) => R(d < 0 ? 214 - a - w : 214 + a, y, w, h, c);
    side(20, 74, 4, 12, th.wall); side(20, 74, 1, 12, '#765138');
    for (const y of [74, 83]) { side(19, y, 5, 3, th.wallLine); side(19, y, 5, 1, '#f3d8a1'); }
    for (let i = 0; i < 5; i++) {
      const x = 4 + i * 4, y = 67 + Math.floor(i * i / 4);
      side(x, y, 4, 5, '#805637'); side(x, y, 3, 4, th.wallTop);
      side(x, y, 4, 1, '#f2d9a1'); side(x, y + 3, 3, 1, th.wall);
    }
  }
  R(210, 66, 8, 6, '#764327'); R(211, 66, 6, 7, '#b77530'); R(212, 67, 4, 4, '#ffda74');
  R(213, 68, 2, 2, '#ac4527'); R(211, 66, 6, 1, '#ffe5a0');
}

// What stands against the sky over the seats, where there is no awning. (P paints it: once into the picture, and once
// onto a strip with nothing behind it, which is laid back over the sky of the hour with every frame: drawBattle. lie
// says where snow would lie on it.) Over the pits it is the country: hills gone pale with distance, nearer ones with
// their trees and a farm, and a rail on posts along the top of the bank. Over a provincial arena, the cypresses and
// a roof or two of the town, behind a back wall of the stone of the place. Over a city's, a gallery of round arches
// under a cornice, and in the arches those who have no seat.
function arenaRim(P, th, lie) {
  const hv = (x, y) => wildHash(x, y, 1702);
  if (th.planks) {
    const far = x => 3 + Math.round(Math.sin(x * 0.017 + 0.6) * 1.2 + Math.sin(x * 0.051) * 0.8), near = x => 6 + Math.round(Math.sin(x * 0.03) * 1.6 + Math.sin(x * 0.08 + 1) * 1.1);
    for (let x = 0; x < 428; x++) {
      const f = far(x), n = near(x);
      P(x, f, 1, 10 - f, '#a3b8a6'); P(x, n, 1, 10 - n, hv(x, 2) < 0.3 ? '#789460' : '#6f8a5a'); P(x, n, 1, 1, '#86a06a');
      lie(x, f, 1, 10 - f, 'rgba(244,248,252,.8)');
    }
    for (let i = 0; i < 12; i++) {
      const x = 8 + Math.round(hv(i, 5) * 410), t = near(x);
      if (i % 3) { P(x - 1, t - 2, 4, 3, '#4f6e42'); P(x, t - 3, 2, 1, '#4f6e42'); P(x - 1, t - 2, 2, 1, '#6a8a52'); lie(x - 1, t - 3, 4, 2, 'rgba(244,248,252,.8)'); }      // a round tree
      else { P(x, t - 4, 2, 5, '#3f5a3a'); P(x, t - 4, 1, 4, '#527048'); }      // a poplar
    }
    { const t = near(300); P(300, t - 2, 8, 3, '#d8c8a4'); P(299, t - 3, 10, 1, '#b5583a'); P(301, t - 4, 6, 1, '#a04a30'); P(305, t - 1, 1, 2, '#6b5030'); lie(299, t - 5, 10, 2); }      // a farm
    for (let x = 6; x < 428; x += 22) { P(x, 3, 2, 7, '#5e4426'); P(x, 3, 1, 7, '#7a5a34'); lie(x, 3, 2, 7, null); lie(x, 2, 2, 1); }
    P(0, 4, 428, 1, '#8a6a3e'); P(0, 5, 428, 1, '#4a3520'); P(0, 8, 428, 1, '#6b5030');
    lie(0, 4, 428, 2, null); lie(0, 8, 428, 1, null); for (let x = 0; x < 428; x += 2) if (hv(x, 6) < 0.7) lie(x, 3, 2, 1);
  } else if (th.rough) {
    for (let i = 0; i < 14; i++) {      // cypresses, in twos and threes
      const x = 6 + Math.round(hv(i, 7) * 412), h = 4 + Math.floor(hv(i, 8) * 3);
      P(x, 6 - h, 3, h, '#3f5a3a'); P(x + 1, 5 - h, 1, 1, '#3f5a3a'); P(x, 7 - h, 1, h - 2, '#557448'); lie(x + 1, 5 - h, 1, 1); lie(x, 6 - h, 1, 1, '#e3eaf3');
    }
    for (const [x, w] of [[96, 16], [322, 20]]) { P(x, 3, w, 3, '#d9c9a6'); P(x - 1, 2, w + 2, 1, '#c26a48'); P(x, 1, w, 1, '#a8523a'); P(x + 3, 4, 2, 2, '#5a4634'); lie(x, 0, w, 2); }      // a house
    P(250, 2, 1, 4, '#5a4634'); P(246, 0, 9, 2, '#4f6e42'); P(247, 2, 7, 1, '#3f5a3a'); P(246, 0, 4, 1, '#6a8a52');      // a stone pine
    P(0, 5, 428, 1, shade(th.wallTop, 1.08)); P(0, 6, 428, 4, shade(th.wall, 0.92));      // the back wall, and its coping
    for (let x = 5; x < 428; x += 17) { P(x, 6, 1, 2, th.wallLine); P(x + 8, 8, 1, 2, th.wallLine); }
    for (let x = 0; x < 428; x += 3) if (hv(x, 9) < 0.5) P(x, 7, 3, 1, th.wallLine);
    lie(0, 4, 428, 2);
  } else {
    for (let x = 2; x < 428; x += 14) {
      if (hv(x, 11) < 0.62) {      // somebody standing in the arch
        // (as one of the crowd is, down to his chest, and in the shade of the arch)
        const px = x + 5 + Math.floor(hv(x, 13) * 4), c = hexShade(['#8a6a4a', '#b8452e', '#6f8fb5', '#c9c2b2', '#7a4a6a', '#5f7a4a'][Math.floor(hv(x, 12) * 6)], 0.7), sk = hv(x, 14) < 0.5 ? '#b08258' : '#8a5f3c';
        P(px, 5, 3, 1, hv(x, 15) < 0.7 ? '#2a1c14' : '#5a3a22'); P(px, 6, 3, 2, sk); P(px + 2, 6, 1, 2, hexShade(sk, 0.76)); P(px, 6, 1, 1, hexShade(sk, 0.52)); P(px + 2, 6, 1, 1, hexShade(sk, 0.52));
        P(px - 1, 8, 5, 2, c); P(px + 3, 8, 1, 2, hexShade(c, 0.72)); P(px - 1, 8, 1, 1, hexShade(c, 1.16)); P(px + 1, 8, 1, 1, hexShade(sk, 0.76));
      }
      P(x, 3, 3, 7, th.wallTop); P(x, 3, 1, 7, shade(th.wallTop, 1.12)); P(x + 2, 3, 1, 7, th.wallLine);      // a pier
      P(x + 3, 3, 2, 1, th.wall); P(x + 3, 4, 1, 1, th.wall); P(x - 2, 3, 2, 1, th.wall); P(x - 1, 4, 1, 1, th.wall);      // and where the arches spring from it
    }
    P(0, 0, 428, 1, shade(th.wallTop, 1.12)); P(0, 1, 428, 1, th.wallTop); P(0, 2, 428, 1, th.wallLine);
    for (let x = 1; x < 428; x += 4) P(x, 2, 2, 1, th.wall);
    lie(0, -1, 428, 2);
  }
}

// The stairs of the Great Arena are marble with a runner down the middle, red or imperial purple.
// The little roof over each way in takes snow on its two slopes.
function greatStairs(R, th, a, lie) {
  R(a, 15, 9, 46, '#453435');
  for (let y = 15; y < 54; y += 3) {
    const k = 0.56 + (y - 15) / 120;
    R(a + 1, y, 7, 1, shade(th.wallTop, k)); R(a + 1, y + 1, 7, 1, shade(th.wallLine, k * 0.82));
    R(a + 3, y, 3, 3, th.box ? '#401643' : '#62251f'); R(a + 3, y, 3, 1, shade(th.cloth[0], k * 1.2));
    if (y % 9 === 6) for (const x of [a + 2, a + 6]) R(x, y, 1, 1, '#e3b55e');
  }
  R(a, 55, 9, 6, '#211714'); R(a + 1, 56, 1, 5, '#674b40');
  for (const x of [a, a + 8]) R(x, 55, 1, 6, th.wall);
  R(a, 54, 9, 2, th.wallLine); R(a, 54, 9, 1, th.wallTop); R(a + 1, 53, 7, 1, th.wall);
  R(a + 3, 52, 3, 1, th.wallTop); R(a + 3, 53, 3, 2, '#ad702a'); R(a + 4, 53, 1, 1, '#fff0a1');
  lie(a + 1, 52, 2, 1); lie(a + 3, 51, 3, 1); lie(a + 6, 52, 2, 1);
}

// Each small slab of green or red marble has a bevel and a pale vein splitting along the grain.
function greatPanel(R, x, c) {
  const vein = mixHex(c, '#f0dcc2', 0.44), side = wildHash(x, 0, 1753) < 0.5 ? -1 : 1;
  R(x - 1, 71, 15, 9, '#fffae4'); R(x - 1, 71, 15, 1, '#97866d'); R(x - 1, 72, 1, 7, '#ae9e84');
  R(x, 72, 13, 7, '#5f4735'); R(x + 1, 73, 11, 5, c); R(x + 1, 77, 11, 1, shade(c, 1.26));
  for (let i = 0; i < 5; i++) {
    const a = x + 5 + (i - 2) * side + Math.floor(wildHash(x, i, 1754) * 2);
    R(a, 73 + i, 2, 1, vein); R(a + side * 3, 73 + i, 1, 1, shade(c, 0.8));
    if (i > 1) R(a - side * (i - 1), 73 + i, 1, 1, shade(c, 1.33));
  }
}

// The two silks of the awning loop from pier to pier. The lower fold is edged in gold.
// Each span stops at the next pier so that the torches and the gate stand clear.
function greatSilks(R, th, lie) {
  const [red, pale] = th.cloth, deep = shade(red, 0.53), light = shade(red, 1.24);
  const drop = i => Math.round(6 * Math.sin(i / 47 * Math.PI));
  for (const x of ARENA_BAYS) {
    for (let i = 0; i < 48;) {
      const k = drop(i), y = 61 + k, a = Math.max(0, x + i);
      do { i++; } while (i < 48 && drop(i) === k);
      const w = Math.min(428, x + i) - a;
      if (w <= 0) continue;
      R(a, y + 3, w, 4, 'rgba(54,24,15,.28)');
      R(a, y, w, 1, pale); R(a, y + 1, w, 1, '#c49c6f');
      R(a, y + 2, w, 1, k < 2 ? deep : red); R(a, y + 3, w, 1, k > 3 ? light : red);
      R(a, y + 4, w, 1, deep); R(a, y + 5, w, 1, '#e7b14f');
    }
  }
  for (const x of ARENA_PIERS) {
    if (x !== 184 && x !== 238) {      // the ties at the gate go behind the box
      R(x, 65, 6, 3, deep); R(x + 1, 65, 4, 3, red); R(x + 2, 66, 2, 2, '#ffdf77');
    }
    R(x - 1, 62, 8, 3, '#9a5e24'); R(x, 61, 6, 4, '#dfa847'); R(x + 1, 62, 4, 2, '#fff19b');
    R(x + 2, 62, 2, 2, '#ad4126');
    R(x + 1, 60, 4, 1, '#f8dc8d'); lie(x + 1, 59, 4, 1);
  }
}

// The awning over the seats of a great arena: strips of cloth, by turns of the arena's colour and pale, each sagging
// between its ropes, so that it is lightest along its middle and darkest at its seams; and the shade it throws on
// the top rows. (Its hem hangs in tongues, which the wind moves: showBack paints them, by showTongue.)
function arenaAwning(F, th, lie) {
  for (let x = 0; x < 428; x++) lie(x, 0, 1, 2 + Math.floor(wildHash(x, 0, 1660) * 2.2));
  for (let x = -4, n = 0; x < 428; x += 24, n++) {
    const c = th.cloth[n % 2];
    for (let i = 0; i < 24; i++) F(x + i, 0, 1, 8, shade(c, 0.78 + 0.3 * Math.sin((i + 0.5) / 24 * Math.PI)));
    F(x + 6, 2, 12, 1, shade(c, 1.12)); F(x + 4, 5, 15, 1, shade(c, 0.9));      // a fold across it, and the light on another
    F(x, 0, 1, 8, shade(c, 0.5));                                             // the rope it is laced to
    // A rope is stitched to each sail, its two neighbours gathered to it by short golden ties.
    for (const d of [-1, 1]) {
      const a = d < 0 ? x + 3 : x + 20;
      F(a, 0, 2, 7, shade(c, 0.68)); F(a + 1, 0, 1, 6, shade(c, 1.04));
      F(a - d * 2, 4, 1, 3, shade(c, 0.8)); F(a - d * 3, 6, 2, 1, shade(c, 1.22));
    }
    F(x + 1, 7, 23, 1, '#854421'); F(x + 4, 7, 16, 1, '#f1c769');
    for (const y of [2, 5]) { F(x, y, 3, 1, '#bf8b47'); F(x + 1, y, 1, 1, '#ffe39b'); }
  }
  F(0, 0, 428, 1, 'rgba(30,14,6,.3)');
  F(0, 11, 428, 3, 'rgba(0,0,0,.3)');
}

// Three lengths of purple hang above the court. The curtains at the ends are gathered in gold
// behind the guards, leaving the white cloth and the hand that gives the verdict clear.
function imperialCurtains(F, purple) {
  for (const d of [-1, 1]) {
    const edge = (a, y, w, h, c) => F(d < 0 ? 175 + a : 253 - a - w, y, w, h, c);
    for (let y = 26; y < 62; y++) {
      const w = 4 + Math.floor(Math.abs(y - 47) / 3);
      edge(0, y, w, 1, '#582264'); edge(1, y, 2, 1, purple);
      edge(w - 2, y, 1, 1, '#9c54a6'); edge(w - 1, y, 1, 1, '#dd9d44');
    }
    edge(0, 45, 5, 3, '#ad6428'); edge(0, 45, 5, 1, '#ffd679'); edge(2, 46, 2, 2, '#ffec99');
    edge(3, 48, 1, 4, '#da9b41'); edge(3, 52, 2, 3, '#f4bc50');
  }
  for (let x = 175; x < 253; x += 26) {
    F(x, 26, 26, 2, '#36133e');
    for (const [i, w, h] of [[0, 3, 3], [3, 3, 4], [6, 4, 5], [10, 3, 6]]) {
      for (const a of [x + i, x + 26 - i - w]) {
        F(a, 27, w, h, purple); F(a, 26 + h, w, 1, '#511950');
        F(a, 27 + h, w, 1, '#e6ad48'); F(a, 25 + h, w, 1, '#9a4b9a');
      }
    }
    F(x + 12, 34, 2, 1, '#ffda75');
  }
}

// Purple hangings below the box and on the two outer piers. A pair of laurel branches round a gold boss.
function imperialHangings(R, purple) {
  for (const x of [72, 176, 238, 342]) {
    const y = x === 176 || x === 238 ? 66 : 61;
    R(x + 1, y + 1, 14, 18, 'rgba(46,20,32,.35)');
    R(x, y, 14, 17, '#3d1746'); R(x + 1, y, 12, 16, purple);
    R(x + 2, y + 1, 2, 14, '#58215c'); R(x + 10, y + 1, 2, 14, '#a352ad');
    R(x, y, 14, 2, '#9c6026'); R(x, y, 14, 1, '#ffdf80');
    R(x + 1, y + 14, 12, 1, '#da9842');
    for (let i = 0; i < 7; i++) R(x + i * 2, y + 16, 1, 2, '#e7aa45');
    for (const d of [-1, 1]) {
      const stem = x + (d < 0 ? 2 : 10);
      for (let i = 0; i < 3; i++) {
        R(stem - i * d, y + 5 + i * 2, 2, 2, '#df9a35');
        R(stem + (d > 0 ? 1 : 0) - i * d, y + 5 + i * 2, 1, 1, '#ffef9c');
      }
    }
    R(x + 5, y + 11, 4, 1, '#f8c457'); R(x + 5, y + 6, 4, 3, '#d99036');
    R(x + 6, y + 5, 2, 4, '#ffdb71'); R(x + 6, y + 6, 1, 1, '#fff8ca');
  }
}

// The box the games are given from, which stands before the crowd (F paints it onto the sheet that is laid over
// them: see renderBackdrop; lie says where snow would lie on it). At the pits it is a stand knocked together of
// planks under an old striped sail. In a provincial arena, two piers of the wall's stone with a roof of tiles on a
// beam. In a city's, columns and a pediment, hung inside with red. At Rome it is the Emperor's: twice as wide, hung
// with purple, with his eagle in the gable. (Who sits in it, and the rail before him, are painted as they move:
// showEditor.)
function arenaBox(F, th, lie) {
  const hv = (x, y) => wildHash(x, y, 1703), GOLD = '#e8b545', GOLDL = '#fff0b0', GOLDD = '#a87a26';
  if (th.planks) {
    F(192, 36, 44, 30, '#2a1d16'); for (let x = 197; x < 236; x += 6) F(x, 36, 1, 30, '#33241a');      // its back, of planks
    for (const x of [189, 236]) { F(x, 31, 3, 35, '#5e4426'); F(x, 31, 1, 35, '#7a5a34'); F(x + 2, 31, 1, 35, '#4a3520'); }
    F(186, 29, 56, 2, '#8a6a4a'); F(186, 29, 56, 1, '#a8855e');      // the pole the sail is slung from
    for (let x = 188, n = 0; x < 240; x += 8, n++) {                  // the sail: it sags between its lashings, and its hem is in tatters
      const c = shade(n % 2 ? '#d8c8a0' : '#a8452e', 0.94), sag = n === 0 || n === 6 ? 0 : 1 + (n === 3 ? 1 : 0);
      F(x, 31, 8, 3 + sag, c); F(x, 31, 8, 1, shade(c, 0.72)); F(x + 7, 32, 1, 2 + sag, shade(c, 0.8)); F(x + 1, 34 + sag, 6, 1, c); if (hv(n, 1) < 0.6) F(x + 2, 35 + sag, 4, 1, c);
    }
    F(205, 33, 3, 3, '#8a7a5a'); F(205, 33, 3, 1, '#6b5f46');      // a patch on it
    lie(186, 28, 56, 2);
    return;
  }
  const big = !!th.box, x0 = big ? 170 : 187, x1 = big ? 258 : 241, top = big ? 22 : 30, mid = 214, W = th.wall, WT = th.wallTop, WL = th.wallLine;
  const hang = big ? '#4a2258' : '#5a1f1a', hangD = big ? '#371a44' : '#461612', hangL = big ? '#5e2c70' : '#6e2a22', val = '#8a2a22', sw = 11;
  // what hangs behind him: cloth in deep folds, darker up under the roof, and along the top of it a valance cut in scallops
  F(x0 + 5, top + 4, x1 - x0 - 10, 62 - top, hang);
  for (let x = x0 + 9; x < x1 - 7; x += 8) { F(x, top + 4, 2, 62 - top, hangD); F(x + 2, top + 4, 1, 62 - top, hangL); }
  F(x0 + 5, top + 4, x1 - x0 - 10, 4, 'rgba(0,0,0,.3)'); F(x0 + 5, top + 8, x1 - x0 - 10, 3, 'rgba(0,0,0,.14)');
  if (big) imperialCurtains(F, th.cloth[0]);
  else if (!th.rough) for (let x = x0 + 5; x < x1 - 5; x += sw) {
    F(x, top + 5, sw, 2, val); F(x + 1, top + 7, sw - 2, 1, val); F(x + 3, top + 8, sw - 6, 1, val);
    F(x, top + 5, sw, 1, GOLD); F(x + Math.floor(sw / 2), top + 9, 1, 2, GOLD); F(x, top + 6, 1, 2, hangD);
  }
  if (th.rough) {
    // two piers of the wall's stone, a beam across them, and a roof of tiles
    for (const cx of [x0, x1 - 5]) { arenaStone(F, th, cx, top + 2, cx + 5, 66, 1705 + cx); F(cx, top + 2, 1, 64 - top, WT); F(cx + 4, top + 2, 1, 64 - top, shade(WL, 0.85)); }
    F(x0 - 1, top, x1 - x0 + 2, 2, '#6b4a2a'); F(x0 - 1, top, x1 - x0 + 2, 1, '#8a6a42'); F(x0, top + 2, x1 - x0, 1, 'rgba(0,0,0,.3)');
    for (let r = 0; r < 5; r++) for (let x = x0 - 3 + (r % 2); x < x1 + 3; x += 3) { F(x, top - 5 + r, 2, 1, r === 0 ? '#d08a60' : hv(x, r) < 0.5 ? '#b5583a' : '#a04a30'); F(x + 2, top - 5 + r, 1, 1, r === 0 ? '#b5583a' : '#7a3422'); }
    lie(x0 - 3, top - 6, x1 - x0 + 6, 2);
    return;
  }
  // its columns
  for (const cx of [x0, x1 - 5]) {
    F(cx, top + 6, 5, 58 - top, shade(W, 1.06)); F(cx, top + 6, 1, 58 - top, WT); F(cx + 2, top + 6, 1, 58 - top, shade(W, 0.96)); F(cx + 4, top + 6, 1, 58 - top, WL);
    F(cx - 1, top + 4, 7, 1, th.marble ? GOLDL : WT); F(cx - 1, top + 5, 7, 1, th.marble ? GOLD : W); F(cx - 1, 64, 7, 1, WT); F(cx - 1, 65, 7, 1, WL);
    if (big) {
      F(cx + 1, 28, 3, 2, GOLDD); F(cx + 2, 28, 1, 33, GOLD);
      for (const y of [30, 59, 62]) { F(cx, y, 5, 2, GOLD); F(cx + 1, y, 3, 1, GOLDL); }
    }
  }
  // the beam they carry: a cornice, a frieze with its ornament, and a line of gold under it
  F(x0 - 3, top - 1, x1 - x0 + 6, 1, shade(WT, 1.08)); F(x0 - 2, top, x1 - x0 + 4, 1, WL);
  F(x0, top + 1, x1 - x0, 2, big ? '#7a3a8e' : W); F(x0, top + 3, x1 - x0, 1, GOLD);
  for (let x = x0 + 2; x < x1 - 2; x += 4) { F(x, top + 1, 2, 1, big || th.marble ? GOLD : WT); F(x + 1, top + 2, 2, 1, big || th.marble ? GOLDD : WL); }
  // and the gable over it, with the light along its rake
  const ht = big ? 9 : 6, half = (x1 - x0) / 2 + 3;
  for (let r = 0; r < ht; r++) {
    const hw = Math.round(4 + r * (half - 4) / (ht - 1)), hw0 = r ? Math.round(4 + (r - 1) * (half - 4) / (ht - 1)) : 0, y = top - 1 - ht + r;
    F(mid - hw, y, hw * 2, 1, shade(W, 0.84)); F(mid - hw, y, hw - hw0 + 1, 1, shade(WT, 1.08)); F(mid + hw0 - 1, y, hw - hw0 + 1, 1, WT);
    if (r) F(mid - hw0 + 1, y, hw0 * 2 - 2, 1, big ? (r < 4 ? '#50214e' : '#612568') : shade(W, r === 1 ? 0.7 : 0.84));
    lie(mid - hw, y - 1, hw - hw0 + 1, 2); lie(mid + hw0 - 1, y - 1, hw - hw0 + 1, 2);
  }
  if (big) {      // the eagle, its wings spread
    F(212, 15, 4, 4, GOLD); F(213, 13, 2, 2, GOLD); F(213, 13, 2, 1, GOLDL); F(212, 13, 1, 1, GOLDD); F(213, 19, 2, 1, GOLDD); F(211, 19, 1, 1, GOLDD); F(216, 19, 1, 1, GOLDD);
    for (const [x, y, w] of [[205, 14, 2], [205, 15, 4], [207, 16, 5], [209, 17, 3]]) { F(x, y, w, 1, GOLD); F(428 - x - w, y, w, 1, GOLD); }      // (each wing, its tip the higher)
    F(205, 14, 2, 1, GOLDL); F(221, 14, 2, 1, GOLDL); F(207, 17, 2, 1, GOLDD); F(219, 17, 2, 1, GOLDD); F(213, 16, 2, 2, GOLDL);
    for (const d of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = mid + d * (12 + i * 4) - 1, y = 17 + Math.floor(i / 2);
        F(x, y, 3, 1, GOLD); F(x + d, y - 1, 2, 1, GOLDL);
      }
      const x = mid + d * half;
      F(x - 2, 19, 4, 2, GOLDD); F(x - 1, 16, 2, 4, GOLD); F(x - 2, 17, 4, 1, GOLDL);
      lie(x - 1, 15, 2, 1);
    }
  } else { F(212, 25, 4, 1, GOLD); F(211, 26, 1, 2, GOLD); F(216, 26, 1, 2, GOLD); F(212, 28, 4, 1, GOLDD); if (th.marble) for (const x of [mid - half - 1, mid + half - 1, mid - 1]) F(x, x === mid - 1 ? 21 : 26, 2, 2, GOLD); }      // or a wreath
}

// The pits are cut into the bank. The treads are green at the lip, worn to clay in the middle.
// On each stretch between paths the villagers have propped up a few boards on short lengths of log.
function pitBank(R, y, r) {
  const hv = (x, k) => wildHash(x, y, 1720 + k), earth = shade('#685036', 0.78 + r * 0.065);
  R(0, y - 8, 428, 8, earth); R(0, y - 8, 428, 2, shade(earth, 0.72));
  R(0, y - 3, 428, 3, shade(earth, 1.08)); R(0, y, 428, 1, '#47512a');
  for (let x = 0; x < 428; x += 4) {
    const k = hv(x, 0), t = y - 1 - (k < 0.28 ? 1 : 0);
    R(x, t, 4, y - t, k < 0.4 ? '#667638' : k < 0.75 ? '#7a8841' : '#918c48');
    if (k < 0.28) R(x + 1, t - 1, 1, 2, '#9ba657');
    if (k > 0.65) R(x, y, 3, 1, '#5c4c2b');
    if (hv(x, 1) < 0.5) R(x, y - 7 + Math.floor(k * 4), 2 + (x % 3), 1, shade(earth, k < 0.5 ? 0.8 : 1.09));
  }
  let left = 0;
  for (const right of [...ARENA_AISLES, 428]) {
    for (let x = left + 2 + Math.floor(hv(left, 2) * 14); x < right - 12;) {
      const w = Math.min(right - x - 2, 16 + Math.floor(hv(x, 3) * 17)), split = 5 + Math.floor(hv(x, 4) * (w - 8));
      R(x + 1, y - 2, w, 3, 'rgba(38,21,12,.48)');
      for (const a of [x + 2, x + w - 4]) {
        R(a, y - 2, 3, 3, '#402919'); R(a, y - 1, 1, 2, '#805231');
        R(a, y - 4, 2, 1, '#624126');
      }
      R(x, y - 3, w, 2, hv(x, 5) < 0.5 ? '#8b5933' : '#986439');
      R(x, y - 3, w - 1, 1, '#c49658'); R(x + 1, y - 3, 4, 1, '#e2ba78');
      R(x + split, y - 3, 1, 2, '#54331f'); R(x + split + 1, y - 3, 2, 1, '#dfaf66');
      x += w + 6 + Math.floor(hv(x, 6) * 16);
    }
    left = right + 9;
  }
}

// Split timber in the village pits. The rails are lashed to the posts, with an iron socket on
// the four that carry torches. Two leaves of planks swing in the gap under the editor's box.
function pitWall(R, th, lie) {
  const hv = (x, k) => wildHash(x, k, 1704), dark = '#382114', cut = '#d3a467', rope = '#c49a5e';
  R(0, 61, 428, 5, '#4f4428'); R(0, 66, 428, 20, dark);
  for (const [left, end] of [[0, 190], [238, 428]]) for (let x = left; x < end;) {
    const room = end - x, w = room < 10 ? room : Math.min(room - 5, 5 + Math.floor(hv(x, 1) * 4));
    const t = 62 + Math.floor(hv(x, 2) * 4);
    const c = shade(hv(x, 9) < 0.3 ? '#955b32' : th.wall, 0.8 + Math.floor(hv(x, 3) * 6) * 0.065);
    // Each split has a pale cut at the head, bark on the right and a check or a knot in the grain.
    R(x, t + 2, w, 83 - t, dark); R(x, t + 2, w - 1, 82 - t, c);
    R(x, t + 1, w - 2, 2, '#a67843'); R(x + 1, t, w - 3, 2, cut);
    R(x + 1, t, 1, 2, '#f0ce88'); R(x, t + 3, 1, 81 - t, th.wallTop);
    if (w >= 7) { R(x + 3, t, 1, 3, th.wallLine); R(x + 4, t + 2, 1, 2, th.wallTop); }
    R(x + w - 2, t + 2, 1, 82 - t, shade(c, 0.7));
    const a = x + 1 + Math.floor(hv(x, 4) * (w - 3)), b = 73 + Math.floor(hv(x, 5) * 3);
    R(a, b - 2, 1, 5, shade(c, 0.8));
    if (hv(x, 6) < 0.4) { R(a - 1, b, 2, 2, th.wallLine); R(a, b, 1, 1, dark); R(a - 1, b + 2, 2, 1, th.wallTop); }
    else R(a - 1, b + 2, 1, 3, shade(c, 0.78));
    lie(x, t - 1, w - 2, 1); lie(x + 1, t, 2, 1, '#e3eaf3');
    x += w;
  }
  // The rails sit proud of the stakes. Rain has darkened the wood under the lower one.
  R(0, 81, 428, 4, 'rgba(45,25,10,.35)');
  for (const y of [69, 79]) {
    R(0, y, 428, 3, '#663d24'); R(0, y, 428, 1, '#ac7642'); R(0, y + 2, 428, 1, dark);
    for (let x = 1; x < 426; x += 13) R(x, y, 3 + x % 7, 1, hv(x, y) < 0.45 ? '#82532f' : '#c28d4d');
    for (let x = 6; x < 420; x += 17) if (hv(x, y + 1) < 0.46) lie(x, y - 1, 4 + x % 5, 1, '#e3eaf3');
  }
  // Short offcuts nailed over the splits, the heads of the nails rusting.
  for (const [x, d] of [[57, 1], [110, -1], [161, -1], [304, 1], [365, -1]]) {
    for (let i = 0; i < 10; i++) {
      const a = x + d * i;
      R(a, 71 + i, 4, 3, dark); R(a, 70 + i, 4, 2, '#a36c3c'); R(d < 0 ? a : a + 3, 70 + i, 1, 2, '#cc9755');
    }
    for (const i of [1, 9]) { R(x + d * i + 1, 70 + i, 2, 2, '#5c341e'); R(x + d * i + 1, 70 + i, 1, 1, '#d6b882'); }
    lie(x + d * 8, 78, 4, 1, null);
  }
  // The gate. The two braces run up from the bottom hinges towards the bar.
  R(190, 61, 48, 25, '#211614'); lie(190, 61, 48, 20, null);
  for (const d of [-1, 1]) {
    const board = (a, y, w, h, c) => R(d < 0 ? 214 - a - w : 214 + a, y, w, h, c);
    for (let a = 1; a < 24; a += 6) {
      board(a, 67, 5, 18, shade('#704128', 0.86 + hv(a, d) * 0.2));
      board(d < 0 ? a + 4 : a, 67, 1, 18, '#a96b38'); board(a + 2, 72, 1, 9, '#55311f');
    }
    for (let i = 0; i < 10; i++) {
      board(1 + i * 2, 71 + i, 2, 4, dark); board(1 + i * 2, 70 + i, 2, 3, '#a36b39'); board(1 + i * 2, 70 + i, 2, 1, cut);
    }
    for (const y of [68, 81]) {
      board(1, y, 23, 3, th.wallLine); board(1, y, 23, 1, th.wallTop);
      board(14, y, 10, 2, '#392e29'); board(15, y, 9, 1, '#716259');
      for (const a of [16, 21]) board(a, y, 1, 1, '#c7b59a');
    }
  }
  R(202, 75, 24, 4, dark); R(202, 74, 24, 3, '#975b2d'); R(202, 74, 24, 1, cut);
  for (const x of [205, 220]) { R(x, 73, 3, 6, '#312622'); R(x, 74, 2, 3, '#706056'); R(x, 74, 1, 1, '#d7c19a'); }
  for (const a of [211, 213, 215]) { R(a, 74, 1, 4, rope); R(a, 74, 1, 1, '#f6d193'); R(a + 1, 77, 1, 2, '#775134'); }
  R(214, 78, 1, 3, rope); R(215, 80, 1, 1, '#875e38');
  lie(208, 73, 10, 1); lie(209, 74, 3, 1, '#e3eaf3');
  // The posts stand higher than the points. Withies cross at the foot and the head of each.
  for (const x of ARENA_PIERS) {
    const t = x === 184 || x === 238 ? 59 : 60;
    R(x - 1, t + 2, 8, 84 - t, 'rgba(33,18,10,.56)'); R(x, t, 6, 85 - t, '#60381f');
    R(x, t, 4, 85 - t, '#986036'); R(x, t, 1, 85 - t, '#bf8748');
    R(x, t, 6, 2, '#ad7742'); R(x + 1, t, 4, 1, '#e0b471'); R(x + 3, t + 1, 1, 3, '#613b23');
    lie(x, t, 6, 20, null); lie(x, t - 1, 6, 1); lie(x + 1, t, 3, 1, '#e3eaf3');
    for (const y of [64, 79]) {
      R(x - 1, y, 8, 4, dark);
      for (let i = 0; i < 4; i++) {
        R(x - 1 + 2 * i, y + i, 2, 1, '#906539'); R(x - 1 + 2 * i, y + 3 - i, 2, 1, rope);
      }
      R(x, y + 2, 2, 1, '#e6c087');
    }
  }
  for (const x of ARENA_TORCHES) {
    lie(x - 2, 68, 6, 1, null);
    R(x, 69, 2, 7, '#382825'); R(x, 71, 1, 4, '#81705c');
    R(x - 2, 69, 6, 2, '#30231e'); R(x - 1, 71, 4, 1, '#382825'); R(x - 2, 69, 4, 1, '#9a8871');
  }
  R(0, 85, 428, 1, '#392717');
  for (let x = 1; x < 426; x += 3) {
    if (x >= 190 && x < 238) continue;
    const k = hv(x, 8);
    if (k < 0.5) { R(x, 84, 3, 1, '#57572b'); R(x + 1, 82 + (x % 2), 1, 2, k < 0.25 ? '#849443' : '#706d31'); }
    else if (k < 0.7) R(x, 84, 2, 1, '#92744b');
  }
}

// The wall round the sand and the gate under the box. At the pits a fence of split logs (pitWall). Elsewhere
// the rough blocks of a provincial arena, green at the foot, with plain piers and an arch over a gate of planks;
// a city's dressed stone, with a red fret on the rail, a plinth, piers with a cap and a foot, garlands swung
// between them and a grating in the gateway; and the marble of a great arena, with panels of red and green stone
// let into it and doors of bronze.
function arenaWall(R, th, lie) {
  if (th.planks) return pitWall(R, th, lie);
  const hv = (x, y) => wildHash(x, y, 1704), W = th.wall, WT = th.wallTop, WL = th.wallLine, GOLD = '#e8b545';
  arenaStone(R, th, 0, 69, 428, th.rough ? 86 : 81, 1711);
  for (let i = 0; i < (th.rough ? 30 : th.marble ? 8 : 16); i++) { const x = Math.floor(hv(i, 1) * 428), h = 3 + Math.floor(hv(i, 2) * 9); R(x, 69, 1 + (hv(i, 3) < 0.3 ? 1 : 0), h, 'rgba(80,56,30,.13)'); }      // where the rain has run down it
  if (th.rough) { for (let x = 0; x < 428; x++) { const m = hv(x, 4); if (m < 0.36) R(x, 85 - Math.floor(m * 12), 1, 1 + Math.floor(m * 12), 'rgba(84,112,60,.34)'); } R(0, 84, 428, 2, 'rgba(40,24,10,.3)'); }      // green at the foot, where the damp stands
  else { R(0, 81, 428, 1, WT); R(0, 82, 428, 3, shade(W, 0.95)); for (let x = 9; x < 428; x += 26) R(x, 82, 1, 3, WL); R(0, 85, 428, 1, shade(WL, 0.72)); }      // a plinth
  // its coping, and the shade under it
  R(0, 66, 428, 1, shade(WT, 1.12)); R(0, 67, 428, 2, WT); R(0, 69, 428, 1, 'rgba(40,24,10,.2)');
  if (th.rough) { for (let x = 0; x < 428; x += 2) if (hv(x, 10) < 0.12) R(x, 66, 2, 1, WT); for (let x = 7; x < 428; x += 19) R(x, 67, 1, 2, WL); }
  else for (let x = 1; x < 428; x += 3) R(x, 68, 1, 1, WL);
  // the piers
  for (const x of ARENA_PIERS) {
    const h = th.rough ? 17 : 12;
    R(x, 69, 6, h, shade(W, 1.1)); R(x, 69, 1, h, shade(WT, 1.06)); R(x + 5, 69, 1, h, WL); R(x + 6, 70, 1, h - 1, 'rgba(40,24,10,.16)');
    if (th.rough) {
      // Broad footings and a capital pieced out of two slabs.
      R(x + 6, 70, 2, 16, 'rgba(48,27,13,.28)');
      for (let y = 69; y < 82; y += 4) {
        R(x + 1, y, 4, 3, hv(x, y) < 0.5 ? W : WT); R(x, y + 3, 6, 1, '#78583a');
        R(x + 4, y + 1, 1, 2, WL);
      }
      for (const y of [66, 82]) {
        R(x - 1, y, 8, 4, '#6b4c34'); R(x - 1, y, 7, 3, W);
        R(x - 1, y, 8, 1, '#e3c48a'); R(x, y + 1, 5, 1, WT);
      }
    } else {
      R(x - 1, 69, 8, 1, shade(WT, 1.08)); R(x - 1, 70, 8, 1, W); R(x - 1, 79, 8, 1, WT); R(x - 1, 80, 8, 1, WL);
      if (th.city) { R(x + 2, 71, 1, 8, WL); R(x + 3, 71, 1, 8, WT); R(x - 1, 80, 8, 1, '#8b5b39'); }
      if (th.marble) { R(x + 2, 71, 1, 8, shade(W, 0.94)); R(x + 3, 71, 1, 8, shade(WT, 1.06)); if (th.box) R(x - 1, 69, 8, 1, GOLD); }
    }
  }
  // what is in each bay, between two piers: panels of coloured stone, a ring to tie a beast to, and a garland
  for (const x of ARENA_BAYS) {
    if (th.marble) for (const px of [x + 3, x + 32]) {
      if (px < 1 || px > 414) continue;
      const c = (x + 26) / 54 % 2 ? '#7a3440' : '#4a6a55';
      if (th.box && (px === 168 || px === 247)) continue;      // the hangings beside the gate would cut the bosses in half
      greatPanel(R, px, c);
      if (th.box) { R(px + 5, 74, 3, 3, GOLD); R(px + 6, 75, 1, 1, '#a87a26'); R(px + 5, 74, 1, 1, '#fff0b0'); }                          // and at Rome a boss of gold on each
    }
    if (th.rough && x > 0 && x < 400) { const rx = x + 8 + Math.floor(hv(x, 12) * 26); R(rx, 75, 3, 1, '#3a2c22'); R(rx, 76, 1, 2, '#3a2c22'); R(rx + 2, 76, 1, 2, '#3a2c22'); R(rx, 78, 3, 1, '#2a2018'); R(rx + 1, 74, 1, 1, '#5a4a3c'); }
    if (th.city) for (let i = 0; i < 48; i++) {
      const gx = x + i, y = 71 + Math.round(5 * Math.sin(i / 47 * Math.PI));
      if (gx < 0 || gx >= 428) continue;
      R(gx, y + 2, 1, 2, 'rgba(78,44,21,.28)'); R(gx, y, 1, 3, '#38482c');
      R(gx, y + (i % 2), 1, 2, i % 3 ? '#5c7633' : '#799343');
      if (i % 3 === 0) R(gx, y - 1, 1, 2, '#99a651');
      if (i % 12 === 5) {
        R(gx - 1, y, 3, 2, '#9b3523'); R(gx, y - 1, 1, 3, '#c84928'); R(gx, y, 1, 1, '#ffdc83');
      }
    }
  }
  if (th.city) for (const x of [76, 184, 238, 346]) {
    R(x, 70, 6, 4, '#84251b'); R(x + 1, 70, 4, 1, '#e16e32'); R(x + 2, 71, 2, 2, GOLD);
    for (const a of [x, x + 4]) { R(a, 74, 2, 3, '#b53d28'); R(a, 77, 2, 1, GOLD); }
  }
  if (th.city) cityRail(R, lie);
  else if (th.marble) {      // little columns of marble
    R(0, 61, 428, 5, '#1a1210'); R(0, 61, 428, 1, shade(WT, 1.1)); R(0, 62, 428, 1, WL); R(0, 65, 428, 1, W);
    for (let x = 0; x < 428; x += 3) { R(x, 63, 1, 2, WT); if (x % 24 === 0) R(x - 1, 62, 3, 4, shade(WT, 1.06)); }
    lie(0, 60, 428, 2);
    if (th.great) greatSilks(R, th, lie);
    if (th.box) imperialHangings(R, th.cloth[0]);
  } else lie(0, 65, 428, 2);
  // the gate
  if (th.rough) provincialGate(R, th);
  else if (th.marble) {
    // two leaves of bronze, each of four panels with a boss in it, and a ring in a lion's mouth on either
    const bz = th.box ? '#b8862e' : '#7a4e22', bzL = th.box ? '#f2d27a' : '#c08a3a', bzD = th.box ? '#7a5416' : '#4a3014';      // (gilded, at Rome)
    R(189, 69, 50, 2, WT); R(189, 69, 50, 1, shade(WT, 1.1)); R(190, 71, 48, 1, GOLD); R(190, 72, 2, 14, WT); R(236, 72, 2, 14, WL);
    R(192, 72, 44, 14, bz); R(192, 72, 44, 1, 'rgba(0,0,0,.35)');
    for (const lx of [193, 215]) for (const [px, py] of [[0, 73], [10, 73], [0, 80], [10, 80]]) {
      R(lx + px, py, 9, 6, bzD); R(lx + px, py, 9, 1, bzL); R(lx + px, py, 1, 6, bzL); R(lx + px + 1, py + 1, 7, 4, shade(bz, 0.86)); R(lx + px + 4, py + 2, 2, 2, bzL); R(lx + px + 5, py + 3, 1, 1, bzD);
    }
    R(213, 72, 2, 14, '#20140c'); for (const x of [210, 216]) { R(x, 78, 2, 2, '#fff0b0'); R(x, 80, 2, 1, bzD); }
  } else cityGate(R, th);
  // torch brackets on four of the piers; the flames are drawn live
  for (const x of ARENA_TORCHES) { R(x, 71, 2, 8, '#2e2218'); R(x, 71, 1, 8, '#4a3a2c'); R(x - 1, 78, 4, 1, '#2e2218'); R(x - 2, 69, 6, 2, '#5a4334'); R(x - 2, 69, 6, 1, '#7a6250'); }
}

// The arena a fight is fought in, as it stands with nobody moving in it: five of them, one to each tier, from a pit
// dug in a village field to the amphitheatre at Rome. From the top of the picture: the sky and what stands against it
// (arenaRim), or the awning; five rows of seats, with four flights of stairs down through them and the crowd in its
// seats; the box (arenaBox); the wall round the sand and its gate (arenaWall); and the sand.
// It leaves three things beside the picture. B._rim is what stands against the sky, on a strip with nothing behind
// it. B._fore is what stands before the crowd, the awning and the box: it is not in the picture at all, but laid on
// with every frame once the crowd has been painted, so that a man who gets to his feet in the row behind the box is
// behind its roof and not over it (showBack). And B._ledges is every place the painters said snow would lie, in the
// order they said it: [x, y, w, h, before the crowd or not, the colour of it or null where nothing lies after all]
// (renderArenaSnow).
function renderBackdrop(B) {
  if (B.wild) return renderWild(B);
  const th = B.theme, cv = document.createElement('canvas');
  cv.width = 428; cv.height = 240;
  const ctx = cv.getContext('2d');
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const fore = Object.assign(document.createElement('canvas'), { width: 428, height: 68 }), fc = fore.getContext('2d');
  const F = (x, y, w, h, col) => { fc.fillStyle = col; fc.fillRect(x, y, w, h); };
  const led = B._ledges = [], lie = (x, y, w, h, c) => led.push([x, y, w, h, 0, c === undefined ? '#f7fafd' : c]), lieF = (x, y, w, h, c) => led.push([x, y, w, h, 1, c === undefined ? '#f7fafd' : c]);
  const hv = (x, y) => wildHash(x, y, 1701);
  B._fore = fore;
  // stands and the seated crowd
  R(0, 0, 428, 66, th.stands);
  const dusk0 = B.light === 'dusk', stone = !th.planks;
  if (!th.awning) {                             // the top of the stands, and the sky over it
    for (let y = 0; y < 10; y += 2) R(0, y, 428, 2, dusk0 ? shade('#e59a66', 0.86 + y / 60) : shade('#a9c8dc', 0.9 + y / 80));
    arenaRim(R, th, lie);
    // (What stands against the sky is kept on a strip of its own as well, with nothing behind it: by day the sky
    // there is painted afresh every frame, as the hour and the weather have it, and this is laid back over it; and
    // at a bout to the death the red of the evening is painted out under cloud, and this laid back the same way.
    // See drawBattle.)
    { const strip = Object.assign(document.createElement('canvas'), { width: 428, height: 10 }), sc = strip.getContext('2d'); arenaRim((x, y, w, h, col) => { sc.fillStyle = col; sc.fillRect(x, y, w, h); }, th, () => {}); B._rim = strip; }
    if (stone) { R(0, 10, 428, 3, th.wallTop); R(0, 10, 428, 1, shade(th.wallTop, 1.1)); for (let x = 11; x < 428; x += 23) R(x, 11, 1, 2, th.wallLine); R(0, 13, 428, 2, th.wallLine); if (!th.rough) lie(0, 9, 428, 2); }
    else { R(0, 10, 428, 3, '#7f9a4b'); for (let x = 0; x < 428; x += 2) if (hv(x, 1) < 0.4) R(x, 10 + (hv(x, 2) < 0.5 ? 1 : 0), 2, 1, hv(x, 3) < 0.5 ? '#93ab58' : '#6a8440'); R(0, 13, 428, 2, '#4f4428'); lie(0, 9, 428, 2); }      // the top of the bank, in grass
    R(0, 15, 428, 3, 'rgba(0,0,0,.28)');
  }
  // the rows: each seat lit along its top edge, in shade down its face
  for (let y = 23, r = 0; y <= 65; y += 9, r++) {
    if (th.planks) { pitBank(R, y, r); continue; }
    if (th.rough) { provincialRow(R, th, y, r); continue; }
    if (th.city) { cityRow(R, th, y, r); continue; }
    const face = shade(th.stands, 0.92 + r * 0.04);
    R(0, y - 8, 428, 8, face);
    for (let x = (r % 2) * 7 - 14, n = 0; x < 428; x += 14, n++) {      // its blocks: one here and there a little paler or darker than the rest, and the joints between them
      const k = hv(n, r + 20); if (k < 0.24) R(x + 1, y - 7, 13, 7, shade(face, k < 0.12 ? 0.88 : 1.14));
      R(x, y - 7, 1, 7, th.step);
    }
    R(0, y, 428, 1, shade(th.stands, 1.55)); R(0, y + 1, 428, 1, shade(th.step, 0.8));
    for (let x = 0; x < 428; x += 2) if (hv(x, y) < 0.07) R(x, y, 2, 1, shade(th.stands, 1.2));      // the edge of the seat, chipped here and there
  }
  // the stairs up through the crowd, each from its own doorway
  if (th.rough) provincialStands(R, th, lie);
  else for (const a of ARENA_AISLES) {
    if (th.planks) {      // a path trodden down the bank, and no doorway at the foot of it: a log laid across it at every step
      R(a, 15, 9, 46, '#574326'); R(a + 1, 15, 7, 46, '#977147');
      for (let y = 18; y < 60; y += 5) {
        const worn = a + 2 + Math.floor(hv(a, y) * 3);
        R(a + 1, y, 7, 2, '#543219'); R(a, y, 8, 1, '#ac7743'); R(worn, y, 3, 1, '#d19b5e');
        R(a + 1, y + 2, 7, 1, '#765234'); R(worn, y - 1, 2, 1, '#b38d58');
        R(a + (y % 2 ? 0 : 8), y - 2, 1, 2, '#788342');
      }
      continue;
    }
    if (th.city) { cityStairs(R, th, a, lie); continue; }
    greatStairs(R, th, a, lie);
  }
  // under an awning, the light that comes through it: a band of the arena's colour and a pale one by turns (crowdLight)
  if (th.awning) {
    const wash = (c, k, a) => { const q = colourOf(c); return 'rgba(' + Math.round(q[0] * k) + ',' + Math.round(q[1] * k) + ',' + Math.round(q[2] * k) + ',' + a + ')'; }, dim = wash(th.cloth[0], 0.5, 0.24), pale = wash(th.cloth[1], 1, 0.06);
    for (let y = 14; y < 66; y++) for (let n = -1; n < 19; n++) { const x = n * 24 - 4 + (y - 8) * 0.4; R(Math.round(x), y, 24, 1, crowdBand(x + 12, y) ? pale : dim); }
  }
  // (the stands with nobody in them are kept: whoever leaves his seat is taken out of the picture by them, showBack)
  { const bare = B._bare = Object.assign(document.createElement('canvas'), { width: 428, height: 66 }); bare.getContext('2d').drawImage(cv, 0, 0); }
  for (const p of B.crowd) drawSpectator(ctx, p, 0);
  // what stands before the crowd: the awning, and the box
  if (th.awning) arenaAwning(F, th, lieF);
  arenaBox(F, th, lieF);
  // the wall, and the gate in it
  arenaWall(R, th, lie);
  // sand
  // It is not all of one colour. It is paler far off, toward the wall, and deeper at the near edge; it lies in long
  // swells of lighter and darker, wider than they are deep as everything on the ground is when seen from the rail;
  // and it is worn pale in the middle, where the fighting is. Where one tone gives way to the next the two are broken
  // into each other grain by grain, so that nothing on it has a hard edge. (SAND: the tones, the fourth of them the
  // sand's own colour, which is laid first and left wherever it is wanted.)
  R(0, 86, 428, 154, th.sand);
  const sd = shade(th.sand, 0.9), sl = shade(th.sand, 1.12);
  {
    const SAND = [0.9, 0.935, 0.97, 1, 1.03, 1.06, 1.095].map(f => shade(th.sand, f)), sm = t => t * t * (3 - 2 * t);
    const swell = (x, y, wide, deep, s) => {      // a figure at each corner of a grid, and smoothly between them
      const gx = x / wide, gy = y / deep, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = sm(gx - x0), fy = sm(gy - y0);
      const a = wildHash(x0, y0, s), b = wildHash(x0 + 1, y0, s), c = wildHash(x0, y0 + 1, s), d = wildHash(x0 + 1, y0 + 1, s);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy - 0.5;
    };
    for (let y = 86; y < 240; y++) {
      const far = 1 - (y - 86) / 154;
      let run = -1, x0 = 0;
      for (let x = (y & 1) - 1; x < 428; x += 2) {      // (two dots to a grain, and each row half a grain along from the last)
        const dx = (x - 214) / 170, dy = (y - 168) / 52, worn = Math.max(0, 1 - dx * dx - dy * dy);
        const v = 3 + (far - 0.5) * 2 + swell(x + y * 1.3, y, 64, 17, 911) * 1.9 + swell(x - y * 0.9, y, 27, 7, 914) * 0.8 + worn * 0.8;      // (the two sets of swells lie across each other)
        const lo = Math.floor(v), k = clamp(lo + (wildHash(x, y, 912) < sm(v - lo) ? 1 : 0), 0, 6);
        if (k !== run) { if (run >= 0 && run !== 3) R(x0, y, x - x0, 1, SAND[run]); run = k; x0 = x; }
      }
      if (run >= 0 && run !== 3) R(x0, y, 428 - x0, 1, SAND[run]);
    }
    // the marks of the wind: low ridges across it, each lit along its top and in shade under it, shorter and closer the further off they are
    for (let i = 0; i < 84; i++) {
      const d = Math.pow(wildHash(i, 1, 913), 0.75), y = 91 + Math.round(d * 144), w = Math.round(5 + d * 13 + wildHash(i, 2, 913) * 8), x = Math.round(wildHash(i, 3, 913) * 444) - 10;
      R(x + 2, y, w - 4, 1, 'rgba(255,244,212,.2)'); R(x, y + 1, w, 1, 'rgba(96,62,22,.13)'); R(x + 1, y + 2, w - 5, 1, 'rgba(96,62,22,.05)');
    }
  }
  // The rake leaves a sun in the sand of the greater arenas. Paint the grooves, their lit
  // edges and the loose grains once, before snow, footprints and anything spilled on them.
  const warm = ctx.createLinearGradient(0, 86, 0, 240);
  warm.addColorStop(0, '#80371270'); warm.addColorStop(0.48, '#ffab3136'); warm.addColorStop(1, '#78341480');
  R(0, 86, 428, 154, warm);
  if (th.banners) {
    const point = (a, r) => [214 + Math.round(Math.cos(a) * r), 165 + Math.round(Math.sin(a) * r * 0.4)];
    for (const j of [0, 1]) {
      const tone = j ? '#fffab039' : '#75330939';
      for (const r of [41, 43, 77, 80, 89]) for (let i = 0; i < 600; i++) {
        if (wildHash(r, i, 921) < (r === 89 ? 0.38 : 0.12)) continue;
        const [x, y] = point(i * Math.PI / 300, r); R(x, y + j, 1, 1, tone);
      }
      ctx.save(); ctx.translate(0, j); ctx.fillStyle = tone; ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const a = i * Math.PI / 16;
        ctx.moveTo(...point(a - 0.074, 47)); ctx.lineTo(...point(a, i % 4 === 0 ? 74 : i % 2 ? 56 : 66)); ctx.lineTo(...point(a + 0.074, 47)); ctx.closePath();
      }
      ctx.fill(); ctx.restore();
    }
  }
  for (let i = 0; i < 2400; i++) R(Math.floor(wildHash(i, 1, 920) * 428), 86 + Math.floor(wildHash(i, 2, 920) * 154), i % 7 ? 1 : 2, 1, i % 2 ? '#78422230' : '#ffefab4a');
  ctx.fillStyle = 'rgba(90,60,20,.09)';                    // the rake's rings, out from the middle
  for (const rr of [46, 82, 120, 160]) for (let a = 0; a < 360; a += 3) { const x = 214 + Math.cos(a * Math.PI / 180) * rr * 1.5, y = 168 + Math.sin(a * Math.PI / 180) * rr * 0.5; if (y > 96 && y < 238 && x > 2 && x < 426 && (a + rr) % 9) ctx.fillRect(Math.round(x), Math.round(y), 2, 1); }
  for (const s of B.specks) R(s.x, s.y, s.y < 132 ? 1 : s.w, 1, s.c ? sd : sl);      // loose grains, finer the further off
  // a few stones the rake has missed, and the sand that has drifted against the foot of the wall
  for (let i = 0; i < 15; i++) {
    const x = 3 + Math.round(wildHash(i, 4, 913) * 420), y = 97 + Math.round(wildHash(i, 5, 913) * 138), w = y > 168 && wildHash(i, 6, 913) > 0.45 ? 3 : 2;
    R(x, y, w, 1, shade(th.sand, 1.24)); R(x, y + 1, w, 1, shade(th.sand, 0.7)); R(x + w, y + 1, 2, 1, 'rgba(60,36,10,.22)');
  }
  for (let x = 0; x < 428; x += 3) {
    const h = wildHash(x, 7, 913); if (x > 186 && x < 240 ? h < 0.8 : h < 0.42) continue;
    R(x, 85, 3, 1, shade(th.sand, 0.86)); if (h > 0.86) R(x + 1, 84, 2, 1, shade(th.sand, 0.82));
  }
  // the wall's shade falls across the near sand, further when the sun is low. (Painted here only for a bout to the
  // death, whose light does not change, or where there is no sky to ask. By day it is laid on every frame, as long
  // and as dark as the hour and the cloud make it: see drawBattle.)
  // (The wall's shade is laid on as the fight is drawn, by the hour and the cloud: drawBattle. Painted in here only where there is no sky to go by.)
  if (typeof yardSky !== 'function') { const bands = dusk0 ? 9 : 5; for (let i = 0; i < bands; i++) R(0, 86 + i * 4, 428, 4, `rgba(50,28,8,${(0.34 * (1 - i / bands)).toFixed(3)})`); }
  return cv;
}

// How much of the ground snow covers where a fight is fought, 0 to 1, at a place in the picture, before anyone has
// set foot on it: all but whole, with a little more of the ground showing in the middle, where it was raked or
// walked over beforehand. Both sheets of lying snow are laid by it. (It was once painted trodden thin in the middle
// from the start; now it is the men who tread it thin, where they in fact fight: see the snow in show.js.)
function snowLie(x, y) { const dx = (x - 214) / 158, dy = (y - 166) / 60, r = dx * dx + dy * dy; return r < 0.5 ? 0.9 : r < 1 ? 0.9 + (r - 0.5) / 0.5 * 0.04 : 0.94; }
// And how much snow a man has under his feet there now: none unless snow is lying (B.lying: drawBattle keeps it),
// and less wherever feet have worn it away since the fight began (B._wear, kept in show.js, a figure to every eight
// pixels by four). What his feet throw up, and what his blood falls on, are by this.
function fightSnow(B, x, y) {
  const k = B.lying || 0; if (!(k > 0.03)) return 0;
  const W = B._wear, w = W ? W[(clamp(y | 0, 0, 239) >> 2) * 54 + (clamp(x | 0, 0, 427) >> 3)] : 0;
  return clamp(snowLie(x, y) - w, 0, 1) * Math.min(1, k * 1.3);
}

// Snow lying in the arena (a sheet of its own, laid over the backdrop by how much of it there is: see drawBattle). On
// the seats and the steps of the bank, where nobody is sitting; on whatever its painters said has a top for snow to
// lie on (B._ledges, from renderBackdrop: the rim, the wall, and on a second sheet, B._snowF, the awning and the roof
// of the box, which stand before the crowd and are laid on after it: showBack); and over the sand, drifted against
// the wall, blue in the wall's shade. (It is the men who tread it thin, where they fight: see the snow in show.js.)
// It is laid under the banners, the blood and the men, which are drawn after it.
function renderArenaSnow(B) {
  const th = B.theme, cv = document.createElement('canvas'); cv.width = 428; cv.height = 240;
  const ctx = cv.getContext('2d'), hv = (x, y) => wildHash(x, y, 1660);
  const fore = B._snowF = Object.assign(document.createElement('canvas'), { width: 428, height: 68 }), fc = fore.getContext('2d');
  const S = (x, y, w, h, c) => { ctx.fillStyle = c || '#f7fafd'; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // the rows of seats, and the stairs between them; then whoever sits there is taken out of it
  for (let y = 23; y <= 65; y += 9) {
    if (th.planks) S(0, y - 8, 428, 8, 'rgba(244,248,252,.45)');
    for (let x = 0; x < 428; x += 2) { if (hv(x, y) < 0.86) S(x, y, 2, 1); if (hv(x, y + 1) < 0.3) S(x, y - 1, 2, 1, '#e3eaf3'); }
  }
  for (const a of ARENA_AISLES) { ctx.clearRect(a, 15, 9, 51); for (let y = 18; y < 56; y += th.planks ? 5 : 3) if (hv(a, y) < 0.6) S(a + 1 + (hv(y, a) < 0.5 ? 0 : 3), y, 4, 1, '#eef2f7'); }
  for (const p of B.crowd) ctx.clearRect(p.x - 1, p.y - 9, 5, 9);
  // whatever else has a top for it to lie on: a white line along it, its under edge uneven
  for (const [x, y, w, h, before, c] of B._ledges || []) {
    const g = before ? fc : ctx;
    if (c === null) { g.clearRect(x, y, w, h); continue; }
    g.fillStyle = c; g.fillRect(x, y, w, h);
    if (w > 8 && h === 2) { g.fillStyle = '#e3eaf3'; for (let i = x; i < x + w; i++) if (hv(i, y) < 0.42) g.fillRect(i, y + 2, 1, 1); }
  }
  // the sand
  for (let y = 86; y < 240; y++) {
    const sh = Math.max(0, Math.min(1, (y - 86) / 20)), c = 'rgb(' + Math.round(204 + 41 * sh) + ',' + Math.round(215 + 33 * sh) + ',' + Math.round(232 + 20 * sh) + ')';      // (blue in the shade of the wall, which lies across the near sand)
    for (let x = 0; x < 428; x += 2) {
      const lie = y < 89 ? 1 : snowLie(x, y);
      if (wildHash(x >> 1, y, 1661) < lie) S(x, y, 2, 1, wildHash(x >> 2, y >> 1, 1662) > 0.9 ? '#dbe4f0' : c);
    }
  }
  return cv;
}

// And snow lying where a fight is fought out in the province. The picture of that ground (renderWild) is looked at,
// once: the far hills go white; whatever stands there has the snow its painter gives it (the ground is painted a
// second time with snow lying on its firs, its boughs, its roofs and its ledges: wildNear) and takes more along its
// top, wherever it has the sky, the hills or the open ground over it; and the ground is covered, thin in places so
// that the grass or the earth shows through, blue under whatever throws its shade across it, and bare about a fire.
// (It is the men who tread it thin, where they fight: see the snow in show.js.)
function renderWildSnow(B) {
  const W = 428, H = 240, GY = 78, bg = B._bg, look = Object.assign(document.createElement('canvas'), { width: W, height: H }), lc = look.getContext('2d', { willReadFrequently: true });
  lc.drawImage(bg, 0, 0); const D = lc.getImageData(0, 0, W, H).data;
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), O = img.data;
  // (The open ground, where snow lies, is what renderWild found open when it had painted it: wildOpen. Its turf
  // and its earth are each of seven tones, and where it is of the darker of them, or a shadow lies across it, the
  // snow is in shade: so the swells of the ground are seen under snow, and the shade of a tree on it. soil: the
  // middle tone of the two.)
  const soil = (B._soil || ['#788a44', '#8c7a52']).map(c => colourOf(c));
  const ground = (i, y) => wildOpen(B, (i >> 2) % W, y) > 0;
  // (Nothing nearer than the hills was painted wherever the sheet of what is nearer is clear, B._near: there the sky
  // is, with its clouds and its sun, or the hills, which begin in each column at the row renderWild has kept,
  // B._crest. Neither is to be known by its colour: the sky is of every colour by the hour, the hills' among them.)
  lc.clearRect(0, 0, W, H); lc.drawImage(B._near, 0, 0); const N = lc.getImageData(0, 0, W, H).data, crest = B._crest;
  const far = i => N[i + 3] < 128, hill = (i, y) => far(i) && y >= crest[(i >> 2) % W];
  // (And the ground painted again as it is with snow lying on what stands there, wildNear: wherever that is other
  // than the ground as it was painted, there is snow, on the boughs of a fir, along a wall, on the ridge of a tent.)
  let S = null; if (B._seen && typeof landPine === 'function') try { lc.clearRect(0, 0, W, H); lc.drawImage(wildNear(B, true).near, 0, 0); S = lc.getImageData(0, 0, W, H).data; } catch (e) { S = null; }
  const open = (i, y) => y < GY + 6 ? far(i) || (y >= GY && ground(i, y)) : ground(i, y);
  const put = (i, r, g, b, a) => { if (O[i + 3] >= a) return; O[i] = r; O[i + 1] = g; O[i + 2] = b; O[i + 3] = a; }, fire = B.wild === 'camp' ? WILD_CAMP.fire : null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, v = wildHash(x, y, 1680);
    if (fire && Math.pow((x - fire[0]) / 21, 2) + Math.pow((y - fire[1] - 5) / 7, 2) < 0.8 + v * 0.4) continue;      // (none of it about a fire, nor on the stones round it)
    if (S && S[i + 3] > 200 && (S[i] !== N[i] || S[i + 1] !== N[i + 1] || S[i + 2] !== N[i + 2])) { put(i, S[i], S[i + 1], S[i + 2], 242); continue; }
    if (y < 1 || y > H - 2) continue;      // (the rest asks what is over a dot and what is under it)
    if (y < GY + 6 && hill(i, y)) { put(i, 244, 248, 252, 140); continue; }
    if (y < GY && far(i)) continue;      // (the sky)
    if (y >= GY && ground(i, y)) {
      // (it lies thin in places, and the ground shows through it there: in more of them where the fighting is, snowLie)
      const thin = wildSwell(x, y, 22, 6, 1681 + (B.wseed || 0)) + 0.5 - (y < GY + 3 ? 1 : 0.78 + (snowLie(x, y) - 0.9) * 2);
      if (!(thin > 0) || wildHash(x >> 1, y, 1681) > thin * 6) {
        const b = soil[wildOpen(B, x, y) === 2 ? 1 : 0], dark = D[i] + D[i + 1] + D[i + 2] < (b[0] + b[1] + b[2]) * 0.93;
        if (dark || wildHash(x >> 2, y >> 1, 1682) > 0.9) put(i, 214, 224, 238, 232); else put(i, 245, 248, 252, 232);
      }
      continue;
    }
    if (open(i - W * 4, y - 1)) { put(i, 252, 253, 255, 242); if (!open(i + W * 4, y + 1) && v < 0.6) put(i + W * 4, 226, 233, 243, 205); }      // the top of something
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// ---------- what an ability looks like ----------
// Short-lived pictures laid over the fight: a burst under a man as he calls on an ability, the arc of a heavy
// blow, a shockwave, the streak of a lunge, motes rising round a man who has steeled or mended himself.
// Positions are in world units; they are drawn in sprite pixels (two to a unit). `under` ones go beneath the fighters.
function vfx(B, o) { if (B.vfx.length < 60) B.vfx.push(Object.assign({ t: 0, dur: 0.4 }, o)); }
// Place the flare on the rim or weapon as it moves, at the same scale as the man. A blow
// that got through stays where it struck even as the man is driven away from it.
function blowSpot(B, v) {
  const f = v.f, meet = v.met && f && f.an && f.an.meet;
  if (meet && meet.x !== undefined) {
    const scale = arenaScale(B, f);
    return [Math.round(f.x * 2 + f.facing * meet.x * scale), Math.round(f.y * 2 + meet.y * scale)];
  }
  const up = v.up && f ? v.up * arenaScale(B, f) : 23;
  return [Math.round(v.x * 2), Math.round(v.y * 2 - up)];
}
// A blow sends the air out from where it landed. The light at its edge follows the same circle as the
// bend in the picture, so it can be seen even on a canvas without a graphics card.
function pushWave(ctx, v, k) {
  if (k >= 1 || (typeof shadeOn !== 'undefined' && !shadeOn.bend)) return;
  const x = v.x * 2, y = v.y * 2 - 16, a = 1 - k, r = 5 + ((v.r || 34) - 5) * (1 - a * a), power = v.s || 1.6;
  if (typeof shadeRing === 'function') shadeRing(ctx, x, y, r, power * a);
  const alpha = ctx.globalAlpha, cx = Math.round(x), cy = Math.round(y), heavy = power > 1.6, light = a * Math.min(1, power * 0.66);
  // The sides hold together longest. The crown and foot break first, leaving open air over the face and the sand.
  const arc = (side, d, start, end) => {
    const lo = Math.round(r * start), hi = Math.round(r * end);
    for (let i = lo; i <= hi; i++) {
      const u = (i - lo) / Math.max(1, hi - lo), bulge = 4 * u * (1 - u), h = Math.round(Math.sqrt(r * r - i * i));
      const w = 1 + Math.round(bulge * a * (heavy && side ? 2.6 : 1.35));
      const p = d > 0 ? h - w + 1 : -h;
      ctx.globalAlpha = light * (0.32 + 0.68 * bulge) * (side ? 1 : 0.82);
      ctx.fillStyle = heavy ? '#fff9df' : '#ffffff';
      if (side) ctx.fillRect(cx + p, cy + i, w, 1); else ctx.fillRect(cx + i, cy + p, 1, w);
      if (bulge > 0.27) {
        const q = d * (h - w);
        ctx.fillStyle = heavy ? '#743a22ac' : '#3542609c';
        if (side) ctx.fillRect(cx + q, cy + i, 1, 1); else ctx.fillRect(cx + i, cy + q, 1, 1);
      }
      if (side && w > 1) {
        ctx.fillStyle = heavy ? '#ffc258' : '#b9e4ff';
        ctx.fillRect(cx + d * (h - w + 1), cy + i, 1, 1);
      }
      // A second lip of light trails a heavy blow. It peels away as the front thins.
      if (side && heavy && r > 11 && bulge > 0.45 && i * d < r * 0.23) {
        const lag = Math.round(3 + (1 - bulge) * 4 + k * 5);
        ctx.fillStyle = '#ffefa4'; ctx.globalAlpha *= 0.82;
        ctx.fillRect(cx + d * (h - w - lag), cy + i, 1, 1);
      }
    }
  };
  const gap = k * k * 0.34;
  arc(true, 1, -0.84 + gap, 0.66 - gap); arc(true, -1, -0.66 + gap, 0.84 - gap);
  arc(false, -1, -0.72 + gap, 0.46 - gap); arc(false, 1, -0.46 + gap, 0.72 - gap);
  // Small flecks run ahead of the rim, dwindling to single dots.
  ctx.globalAlpha = light; ctx.fillStyle = heavy ? '#fff1ad' : '#e6f4ff';
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + (i % 2 ? 0.04 : 0.24), dx = Math.cos(angle), dy = Math.sin(angle);
    const reach = r + 1 + k * (7 + i % 3 * 4), n = Math.round(a * (i % 2 ? 4 : 2));
    for (let j = 0; j <= n; j++) {
      const px = cx + Math.round((reach + j) * dx), py = cy + Math.round((reach + j) * dy);
      if (j === 0 && n > 2) ctx.fillRect(px - 1, py, 3, 1);
      else ctx.fillRect(px, py, 1, 1);
    }
  }
  ctx.globalAlpha = alpha;
}
// A ridge of sand runs out from the feet. The lip catches the light and the near edge casts a short shadow.
function groundRing(ctx, v, k) {
  if (k >= 1) return;
  const a = 1 - k, r0 = v.r0 || 3, r = r0 + ((v.r || 16) - r0) * (1 - a * a);
  const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2), rx = r * 2, ry = r * 0.9;
  const tx = Math.max(1, (v.w || 3) * (1 - k * 0.75)), ty = Math.max(1, tx * 0.7);
  const alpha = ctx.globalAlpha, light = alpha * a * (v.a || 0.9), pale = mixHex(v.col, '#fffdec', 0.8);
  const half = (x, y, d) => Math.abs(d) < y ? Math.round(x * Math.sqrt(1 - d * d / (y * y))) : 0;
  const band = (y, lo, hi) => {
    if (lo <= 0) ctx.fillRect(cx - hi, y, 2 * hi, 1);
    else { ctx.fillRect(cx - hi, y, hi - lo, 1); ctx.fillRect(cx + lo, y, hi - lo, 1); }
  };
  for (let d = -Math.floor(ry); d <= ry + 1; d++) {
    const y = cy + d, outer = half(rx, ry, d);
    const near = d >= 0, foot = near ? half(rx + 1, ry, d - 1) : outer + 1;
    if (foot > outer && (outer || near)) {
      ctx.fillStyle = '#743c20'; ctx.globalAlpha = light * (near ? 0.88 : 0.5);
      band(y, outer, foot);
    }
    if (!outer) continue;
    const inner = Math.max(0, half(rx - tx, ry - ty, d));
    if (v.fill && inner) {
      ctx.fillStyle = v.col; ctx.globalAlpha = alpha * a * 0.22;
      ctx.fillRect(cx - inner, y, inner * 2, 1);
    }
    ctx.fillStyle = v.col; ctx.globalAlpha = light * (near ? 1 : 0.85);
    band(y, inner, outer);
    if (Math.abs(d) > ry * 0.72 || Math.abs(d) < ry * 0.26) {
      ctx.fillStyle = pale; ctx.globalAlpha = light * (near ? 0.94 : 0.72);
      const lip = half(rx - tx + 1, ry - ty + 0.7, d);
      if (lip > inner) band(y, inner, lip);
    }
  }
  // A few grains leap ahead of the ridge, then drop back to the sand.
  const hop = 4 * k * a;
  if (hop > 0 && rx > 13) {
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6 + (i % 2 ? 0.14 : 0.28), reach = rx + 2 + hop * (3 + i % 3 * 2);
      const x = cx + Math.round(reach * Math.cos(angle)), y = cy + Math.round(reach * 0.45 * Math.sin(angle));
      const w = i % 3 === 0 ? 2 : 1;
      ctx.globalAlpha = light * hop; ctx.fillStyle = '#743c20'; ctx.fillRect(x, y + 1, w, 1);
      ctx.fillStyle = pale; ctx.fillRect(x, y - Math.round(hop * (1 + i % 3)), w, 1);
    }
  }
  ctx.globalAlpha = alpha;
}
// The way he came. A rush is over when the blow lands, but in a hop the man is still crossing the sand.
function moveTrail(ctx, B, v, k) {
  const dx = (v.x2 - v.x) * 2, dy = (v.y2 - v.y) * 2, len = Math.hypot(dx, dy);
  if (k >= 1 || len < 1) return;
  const hop = v.f && v.f.pose && v.f.pose.k === 'hop' && poseOf(v.f);
  const end = hop ? Math.max(0, 1 - Math.hypot(hop.ox, hop.oy) / len) : 1, bow = v.flank ? flankBow(len / 2) : 0;
  const n = clamp(Math.round(len / 8), 1, 22), seed = Math.round(v.x * 7 + v.y * 3), alpha = ctx.globalAlpha;
  for (let i = 0; i <= n; i++) {
    const q = i / n;
    if (q > end) break;
    const live = (1 - k) * clamp(0.78 + q - k * 1.5, 0, 1);
    if (!live) continue;
    // A step to either side of the path, in the colours of the ground at that step.
    const slope = bow ? dy - bow * Math.PI * Math.cos(q * Math.PI) : dy, d = bow ? Math.hypot(dx, slope) || 1 : len;
    const ux = dx / d, uy = slope / d, side = i % 2 ? 1 : -1;
    const x = Math.round(v.x * 2 + dx * q - uy * side * 3), y = Math.round(v.y * 2 + dy * q - (bow && bow * Math.sin(q * Math.PI)) + ux * side * 2);
    const D = fightDust(B, x, y), wet = D === DUST_WET, snow = D === DUST_SNOW;
    const h = wildHash(i, seed, 911), a = alpha * live * clamp(D.a, 0.45, 1);
    const dark = wet ? '#402b21' : snow ? '#7485a0' : '#70401e', light = D === DUST_SAND ? '#fff0bb' : D.lite;
    // The heel cuts a dark groove. Its raised edge faces the light.
    const flat = Math.abs(ux) >= Math.abs(uy), w = 3 + Math.round(h * 2);
    ctx.globalAlpha = a * 0.65; ctx.fillStyle = dark;
    ctx.fillRect(x - (flat ? w >> 1 : 0), y - (flat ? 0 : w >> 1), flat ? w : 1, flat ? 1 : w);
    ctx.fillRect(x + Math.round(ux * 3), y + Math.round(uy * 3), 1, 1);
    ctx.globalAlpha = a; ctx.fillStyle = light;
    ctx.fillRect(x - 1, y - 1, flat ? 3 : 1, flat ? 1 : 3);
    // What he kicked up drifts back, the larger clods falling first. Rain throws up drops in place of dust.
    const age = Math.min(1, k + 0.24 * (1 - q)), rise = 4 * age * (1 - age), back = 2 + age * (3 + h * 5);
    const px = x - Math.round(ux * back), py = y - Math.round(uy * back + rise * (3 + h * 5));
    if (!wet) {
      const r = 2 + Math.round(2 * h + rise), lead = ux < 0 ? -1 : 1;
      ctx.globalAlpha = a * 0.44; ctx.fillStyle = dark;
      ctx.fillRect(px - r, py + 1, r * 2, 1); ctx.fillRect(px + lead * r, py - 1, 1, 2);
      ctx.globalAlpha = a * 0.92; ctx.fillStyle = D.mid;
      ctx.fillRect(px - r, py - 1, r * 2, 2); ctx.fillRect(px - r + 2, py - 3, r, 2);
      ctx.globalAlpha = a; ctx.fillStyle = light;
      ctx.fillRect(px - r + 2, py - 3, r - 1, 1); ctx.fillRect(px - lead * r, py - 1, 2, 1);
    }
    const size = age < 0.6 ? 2 : 1;
    ctx.globalAlpha = a; ctx.fillStyle = wet ? D.c1 : dark;
    ctx.fillRect(px + side * 3, py + 2 + Math.round(age * 3), size, 1);
    ctx.globalAlpha = alpha * live; ctx.fillStyle = wet ? D.c0 : light;
    ctx.fillRect(px - side * 2, py - Math.round(rise * 4), 1, wet ? 2 : 1);
  }
  ctx.globalAlpha = alpha;
}
// The blade sweeps down from the top of its arc. After the point reaches the end of its cut,
// the light goes out from the top of the curve, leaving a glint near the point.
function weaponArc(ctx, v, k) {
  if (k >= 1) return;
  const r = 12 + v.size * 9, ry = r * 1.15, wide = v.size > 1.4 ? 5 : v.size > 0.8 ? 4 : 3;
  const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2 - 24), alpha = ctx.globalAlpha, a = 1 - k;
  const head = Math.min(1, k * 2.2 + 0.25), tail = Math.max(0, (k - 0.34) * 1.2);
  const row = t => Math.round(ry * Math.sin((t - 0.5) * 2.5)), top = row(tail), bottom = row(head);
  const edge = y => Math.round(r * (Math.sqrt(1 - y * y / (ry * ry)) - 0.55));
  const back = v.size > 1.2 && v.col2 ? v.col2 : v.col, shade = hexShade(back, 0.55);
  const thick = (wide - 1) * Math.min(1, head * 1.6, a * 2);
  const lay = (x, y, w, col) => {
    ctx.fillStyle = col; ctx.fillRect(cx + (v.dir > 0 ? x : -x - w), cy + y, w, 1);
  };
  for (let y = top; y <= bottom; y++) {
    const u = (y - top) / (bottom - top), x = edge(y);
    // At the two steep turns, bridge the distance to the next row so the blade holds together at its tips.
    const tip = (y === top && y < 0) || (y === bottom && y > 0), join = tip ? 1 : 1 + x - edge(Math.abs(y) + 1);
    const w = Math.max(join, 1 + Math.round(thick * Math.sin(u * Math.PI)));
    const light = a * (0.34 + 0.66 * Math.min(1, u * 1.6));
    ctx.globalAlpha = light * 0.8;
    if (w > 1) lay(x - w - 1, y, 1, shade);
    ctx.globalAlpha = light;
    lay(x - w, y, w, v.col);
    if (w > 2 && back !== v.col) lay(x - w, y, w > 4 ? 2 : 1, back);
    if (u > 0.25) lay(x - join, y, join, '#ffffff');
  }
  const y = row(tail + (head - tail) * (0.75 + k * 0.2)), x = edge(y) - 1;
  const arm = Math.round(thick * a);
  ctx.globalAlpha = a;
  lay(x - arm, y, arm * 2 + 1, '#ffffff');
  if (arm > 1) {
    lay(x - 1, y - 1, 3, '#ffffff'); lay(x - 1, y + 1, 3, '#ffffff');
    for (let d = 2; d <= arm; d++) {
      lay(x, y - d, 1, '#ffffff'); lay(x, y + d, 1, '#ffffff');
    }
  }
  ctx.globalAlpha = alpha;
}
// A plain blow leaves the curve of the blade in the air. Keep the dots of each swing,
// how far round they are from the start of the cut and how far in from its edge.
const strokeDots = new Map();
function attackStroke(ctx, v, k) {
  if (k >= 1) return;
  const r = v.r || 19, start = v.a0 === undefined ? -2.2 : v.a0, span = v.span || 2.42;
  const key = r + ',' + start + ',' + span;
  let dots = strokeDots.get(key);
  if (!dots) {
    dots = [];
    for (let y = -r; y < r; y++) for (let x = -r; x < r; x++) {
      const depth = r - Math.hypot(x + 0.5, y + 0.5);
      if (depth < 0 || depth > 5) continue;
      const angle = (Math.atan2(y + 0.5, x + 0.5) - start) * Math.sign(span);
      const turn = (angle + 2 * Math.PI) % (2 * Math.PI) / Math.abs(span);
      if (turn <= 1) dots.push({ x, y, depth, turn });
    }
    strokeDots.set(key, dots);
  }
  const at = v.f && !out(v.f) ? v.f : v, alpha = ctx.globalAlpha;
  const cx = Math.round(at.x * 2) + v.dir * (v.cx === undefined ? 2 : v.cx), cy = Math.round(at.y * 2) - (v.cy || 25);
  const head = Math.min(1, 0.8 + k * 5), tail = Math.min(0.82, k * 1.4), a = 1 - k;
  // The stroke is nearly over when the blow lands. The steel shows along the inside
  // of the cut, then wears away from the back, leaving a thread of light at the point.
  for (const { x, y, depth, turn } of dots) {
    if (turn < tail || turn > head) continue;
    const p = (turn - tail) / (head - tail), width = 1.25 + 3.6 * p * Math.min(1, a * 1.8);
    if (depth > width) continue;
    const edge = depth < 1.15, bevel = depth > width - 1 && !edge;
    ctx.globalAlpha = a * (0.36 + 0.64 * Math.min(1, p * 1.6)) * (bevel ? 0.84 : 1);
    ctx.fillStyle = bevel ? '#526072' : edge || p > 0.9 ? '#ffffff' : v.col;
    ctx.fillRect(cx + (v.dir > 0 ? x : -x - 1), cy + y, 1, 1);
  }
  ctx.globalAlpha = alpha;
}
// A spark flies on in the direction of the blow, or back at the man whose blow was turned.
// A few short splinters leap back from the point of contact.
const HIT_SPLINTERS = [[3, -17], [10, -9], [22, -6], [14, 2], [18, 11], [5, 12], [-7, -9], [-6, 5]];
function contactSpark(ctx, B, v, k) {
  if (k >= 1) return;
  const [cx, cy] = blowSpot(B, v), size = (v.size || 1) * (v.met ? 0.78 : 1);
  const alpha = ctx.globalAlpha, a = 1 - k, flight = 1 - a * a, rim = v.col2 || v.col;
  const shade = v.met ? '#526072' : '#a12f22', hot = v.met ? v.col : '#ffba49';
  const dot = (x, y, w, h, col) => {
    ctx.fillStyle = col; ctx.fillRect(cx + (v.dir > 0 ? x : 1 - x - w), cy + y, w, h);
  };
  // The sand catches a little of the flash. Out in the province there is only the spark.
  if (!B.wild && k < 0.6) {
    const r = Math.round(size * (18 + 5 * flight)), glow = ctx.createRadialGradient(cx + 0.5, cy + 0.5, 0, cx + 0.5, cy + 0.5, r);
    glow.addColorStop(0, '#ffdf7a'); glow.addColorStop(0.35, '#ff982a85'); glow.addColorStop(1, '#ff640700');
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 1 - k / 0.6;
    ctx.fillStyle = glow; ctx.fillRect(cx - r, cy - r, 2 * r + 1, 2 * r + 1); ctx.restore();
  }
  const reach = size * (0.34 + 0.86 * flight), light = Math.min(1, a * 1.8);
  for (let i = 0; i < HIT_SPLINTERS.length; i++) {
    const [dx, dy] = HIT_SPLINTERS[i], wide = i < 6 && i % 2 === 0 && k < 0.65;
    const tx = Math.round(dx * reach), ty = Math.round(dy * reach), n = Math.max(1, Math.abs(tx), Math.abs(ty));
    const tail = Math.round(n * (0.26 + 0.72 * k)), drop = Math.round(k * k * (6 + i % 3 * 3));
    for (let j = tail; j <= n; j++) {
      const t = j / n, x = Math.round(tx * t), y = Math.round(ty * t) + drop;
      ctx.globalAlpha = light * (0.42 + 0.58 * t);
      if (wide && j > tail && j < n) {
        if (Math.abs(dy) > Math.abs(dx)) dot(x - 1, y, 1, 1, rim);
        else dot(x, y + 1, 1, 1, rim);
      }
      const col = j - tail > (n - tail) * 0.6 ? v.col : hot;
      dot(x, y, 1, 1, j === n ? '#ffffff' : j === tail ? rim : col);
    }
  }
  // Draw the white heart in stepped rows. It closes while the splinters are still flying.
  if (k < 0.62) {
    const q = k / 0.62, arm = Math.max(1, Math.round(size * (6 + 2 * Math.min(1, k * 9)) * (1 - q * 0.76)));
    ctx.globalAlpha = Math.min(1, (1 - q) * 2);
    for (let y = -arm; y <= arm; y++) {
      const d = Math.abs(y), w = d ? Math.round(arm * 0.6 * Math.pow(1 - d / arm, 3)) : arm + 1;
      if (d > arm * 0.68) { dot(0, y, 1, 1, d === arm ? rim : hot); continue; }
      dot(-w - 1, y, 2 * w + 3, 1, shade);
      dot(-w, y, 2 * w + 1, 1, hot);
      if (w > 0) dot(1 - w, y, 2 * w - 1, 1, '#ffffff');
    }
  }
  ctx.globalAlpha = alpha;
}
// Light runs both ways along the rim that turned the blow. A fainter bow follows it out.
function guardImpact(ctx, B, v, k) {
  if (k >= 1) return;
  const [cx, cy] = blowSpot(B, v), size = v.size || 1, alpha = ctx.globalAlpha;
  const bronze = mixHex(v.col, '#713413', 0.86);
  const rows = (x, lo, hi, w, col) => {
    const left = cx + (v.dir > 0 ? x - w + 1 : -x);
    ctx.fillStyle = col;
    if (!lo) ctx.fillRect(left, cy - hi, w, 2 * hi + 1);
    else { ctx.fillRect(left, cy - hi, w, hi - lo + 1); ctx.fillRect(left, cy + lo, w, hi - lo + 1); }
  };
  for (let echo = 0; echo < 2; echo++) {
    if (echo && k < 0.22) break;
    const t = echo ? (k - 0.22) / 0.78 : k, fade = 1 - t, e = 1 - fade * fade;
    const height = Math.round(size * (echo ? 6 + 6 * e : 9 + 7 * e)), bow = size * (echo ? 3 + 3 * e : 4 + 4.5 * e);
    const front = Math.round(size * (echo ? 6 * e - 2 : 7 * e));
    const edge = y => front - Math.round(bow * y * y / (height * height));
    const light = Math.min(1, fade * (echo ? 0.85 : 1.35)), thick = size * (echo ? 1 : 2.5) * fade;
    // Paint the rows that turn at the same dot together. Join each step to the next,
    // even where the curve has drawn down to a thread at the top and bottom.
    for (let y = 0; y <= height;) {
      const x = edge(y), start = y;
      while (y < height && edge(y + 1) === x) y++;
      const q = (start + y) / (2 * height), m = 1 - q * q;
      const join = y === height ? 1 : 1 + x - edge(y + 1), w = Math.max(join, Math.round(1 + thick * m));
      ctx.globalAlpha = light * (0.46 + 0.54 * m);
      if (echo) rows(x, start, y, w, v.col);
      else {
        const back = w > join + 1 ? 1 : 0;
        if (back) rows(x - w + 1, start, y, 1, bronze);
        if (w > join) rows(x - join, start, y, w - join - back, v.col);
        rows(x, start, y, join, '#ffffff');
      }
      y++;
    }
    if (!echo && t < 0.8) {
      const y = Math.round(height * t / 0.8), x = edge(y), arm = Math.round(1.5 * size * fade);
      ctx.globalAlpha = Math.min(1, (0.8 - t) * 2);
      rows(x + arm, y, y, 2 * arm + 1, '#ffffff');
      if (arm > 1 && y > 1) rows(x + 1, y - 1, y + 1, 3, '#ffffff');
    }
  }
  ctx.globalAlpha = alpha;
}
// What a beast struck with, in the air just beyond its muzzle. The close-up uses the same
// marks as the fight, seen more slowly as the blow lands.
function beastImpact(ctx, v, k) {
  if (k >= 1) return;
  const form = BEAST_ART[v.kind] || BEAST_ART.wolf, alpha = ctx.globalAlpha;
  const cx = Math.round(v.x * 2) + v.dir * (beastFore(form) + 9), gy = Math.round(v.y * 2);
  const dot = (x, y, w, h, col) => {
    ctx.fillStyle = col; ctx.fillRect(cx + (v.dir > 0 ? x : 1 - x - w), gy + y, w, h);
  };
  const white = '#ffffff', ivory = '#ffebc1', red = '#a32d25';
  if (v.kind === 'wolf') {
    // The long teeth close past one another. A glint between them lasts only for the snap.
    const shut = Math.min(1, k / 0.3), gap = Math.round(6 * (1 - shut * shut));
    ctx.globalAlpha = Math.min(1, (1 - k) * 1.7);
    for (const side of [-1, 1]) for (let i = -1; i <= 1; i++) {
      const x = 5 * i + side, y = -13 + side * (gap + (i ? 3 : 2));
      dot(x - 1, y + side, 3, 1, red);
      dot(x - 1, y, 3, 1, ivory);
      dot(x - 1, y - side, 2, 1, white);
      if (i) {
        dot(x - 1, y - 2 * side, 2, 1, ivory);
        dot(x - 1, y - (side > 0 ? 4 : 3), 1, 2, white);
      } else dot(x - 1, y - 2 * side, 1, 1, white);
    }
    if (shut === 1 && k < 0.58) {
      const arm = Math.ceil(5 * (0.58 - k) / 0.28);
      dot(-arm, -13, arm * 2 + 1, 1, white);
      dot(0, -13 - arm, 1, arm * 2 + 1, white);
    }
  } else if (v.kind === 'boar') {
    // The tusk scoops upwards from the snout. The base of the curve fades up towards the point.
    const top = Math.round(15 * Math.min(1, k / 0.45)), bottom = Math.round(15 * Math.max(0, (k - 0.3) / 0.7));
    ctx.globalAlpha = Math.min(1, (1 - k) * 1.9);
    for (let i = bottom; i <= top; i++) {
      const t = i / 15, x = 4 - Math.round(10 * Math.pow(1 - t, 3)), y = -4 - i;
      const w = Math.round(4 * (1 - t * t)), shade = w > 1 ? 1 : 0;
      if (shade) dot(x - w, y, 1, 1, '#92502b');
      if (w) dot(x - w + shade, y, w - shade, 1, ivory);
      dot(x, y, 1, 1, white);
    }
  } else {
    // The bear rakes deeper and the lion faster. Each claw leaves a red line behind the light.
    const bear = v.kind === 'bear', length = bear ? 16 : 13;
    const head = Math.round(length * k / (bear ? 0.34 : 0.28)), tail = Math.round(length * Math.max(0, (k - 0.5) * 2));
    ctx.globalAlpha = Math.min(1, (1 - k) * 1.7);
    for (let i = tail; i <= Math.min(length, head); i++) {
      const t = i / length, cut = Math.round(10 * t * (1.4 - 0.4 * t)), bright = i > head - 4;
      const w = Math.round((bear ? 3 : 2) * Math.sin(Math.PI * t));
      for (let j = -1; j <= 1; j++) {
        const x = j * (bear ? 6 : 5) - 5 + cut, y = (bear ? -29 : -27) - j + i;
        if (w) dot(x - w, y, w, 1, bright ? ivory : red);
        dot(x, y, 1, 1, bright ? white : '#ff8972');
      }
    }
  }
  ctx.globalAlpha = alpha;
}
// Light along the path of a thrust. The point runs out first. As the weapon comes back
// the light wears away from the hand, leaving a glint where the point reached.
function thrustLine(ctx, v, k) {
  if (k >= 1) return;
  const alpha = ctx.globalAlpha, slope = v.slope || 0;
  const x = Math.round(v.x * 2) + v.dir * (v.x0 || 9), y = Math.round(v.y * 2) - (v.up || 25);
  const reach = Math.min(34, (v.len || 16) * 1.5), tip = Math.round(reach * Math.min(1, 0.3 + k * 3));
  const tail = Math.round(reach * Math.max(0, k - 0.24)), light = Math.min(1, (1 - k) * 1.5);
  const white = '#ffffff', edge = v.col || '#ffebc1';
  const width = i => {
    if (i >= tip - 1 || i === tail || k >= 0.78) return 0;
    if (i === tip - 4 && k < 0.5) return 2;
    return i - tail >= (tip - tail) * 0.54 ? 1 : 0;
  };
  // Lay a level stretch in one go. Take the next step just where the shaft changes row,
  // even on the short blade rising steeply from below.
  for (let i = tail; i <= tip;) {
    const row = Math.round(i * slope), depth = width(i);
    let j = i + 1;
    while (j <= tip && j !== tip - 1 && Math.round(j * slope) === row && width(j) === depth) j++;
    const w = j - i, px = x + (v.dir > 0 ? i : 1 - j);
    ctx.globalAlpha = light * (depth || i >= tip - 1 ? 1 : 0.65);
    ctx.fillStyle = depth || i >= tip - 1 ? white : edge;
    ctx.fillRect(px, y + row, w, 1);
    if (depth) {
      ctx.globalAlpha = light * 0.75;
      ctx.fillStyle = edge; ctx.fillRect(px, y + row - 1, w, 1);
      ctx.fillStyle = '#526072'; ctx.fillRect(px, y + row + 1, w, 1);
    }
    if (depth === 2) {
      ctx.fillStyle = white; ctx.fillRect(px, y + row - 2, w, 1);
      ctx.fillStyle = '#efb865'; ctx.fillRect(px, y + row + 2, w, 1);
    }
    i = j;
  }
  ctx.globalAlpha = alpha;
}
// What hangs in the air after a fall or a blow against the wall. The cloud rolls out
// low on the ground. The grains thrown ahead of it are back down before it clears.
function dustPuff(ctx, B, v, k) {
  if (k >= 1) return;
  const alpha = ctx.globalAlpha, cx = Math.round(v.x * 2), cy = Math.round(v.y * 2);
  const D = fightDust(B, v.x * 2, v.y * 2), wet = D === DUST_WET, snow = D === DUST_SNOW;
  const dark = snow ? '#8294ab' : D === DUST_SAND ? '#976238' : D.c0, light = snow ? D.c0 : D === DUST_SAND ? '#ffedb9' : D.lite;
  const n = v.n || 5, seed = v.seed || 0, a = 1 - k, spread = (v.r || 9) * (0.18 + 0.87 * (1 - a * a * a));
  const thick = alpha * a * Math.min(1, D.a), grain = alpha * a * Math.min(1, D.amt + 0.3);
  const pick = Math.round(seed * 1000);
  for (let i = 0; i < n; i++) {
    const angle = i * 2 * Math.PI / n + seed, dx = Math.cos(angle), dy = Math.sin(angle);
    const h = wildHash(i, pick, 712), x = cx + Math.round(dx * spread * (1.55 + h * 0.78)), y = cy + Math.round(dy * spread * 0.45);
    const rise = Math.min(1, k * (1.15 + h * 0.36)), hop = 4 * rise * (1 - rise);
    const gx = x + Math.round(dx * (2 + k * 6)), gy = y - Math.round(hop * (6 + h * 14));
    if (wet) {
      // On wet ground the spray goes up in bright drops and falls back into flecks of mud.
      ctx.globalAlpha = alpha * a;
      ctx.fillStyle = D.c1; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(gx, gy + 1, 1, 2);
      ctx.fillStyle = D.c0; ctx.fillRect(x, y - 1, 2, 1); ctx.fillRect(gx, gy, 1, 1);
      ctx.fillStyle = D.mid; ctx.fillRect(gx - 2, y - Math.round(hop * 5), 1, 1);
      continue;
    }
    const side = dx < 0 ? -1 : 1, r = Math.round(1.5 + 2 * h + 2.5 * hop);
    const top = y - Math.round(2 + (1 - a * a) * (4 + 12 * h)), lip = x + side * Math.round(hop * 2);
    // The dark foot rolls out first. A broken rim catches the light as it curls over.
    ctx.globalAlpha = thick * 0.48; ctx.fillStyle = dark;
    ctx.fillRect(x - r, top + 1, 2 * r, 2);
    ctx.fillRect(x - 1, top + 3, r, 1);
    ctx.fillRect(x - side * r, top, 2, 1);
    ctx.globalAlpha = thick; ctx.fillStyle = D.mid;
    ctx.fillRect(x - r, top - 1, 2 * r + 1, 3);
    ctx.fillRect(lip - r + 1, top - 3, 2 * r - 1, 2);
    ctx.fillStyle = light;
    ctx.fillRect(lip - 1, top - 4, r, 1);
    ctx.fillRect(lip - 2, top - 3, 2, 1);
    ctx.fillRect(x - r, top - 1, 2, 1);
    ctx.globalAlpha = grain;
    ctx.fillStyle = dark; ctx.fillRect(gx, gy + 1, 2, 1);
    ctx.fillRect(x + side * 3, y - Math.round(hop * 3), 1, 1);
    ctx.fillStyle = light; ctx.fillRect(gx, gy, 1, 1);
  }
  ctx.globalAlpha = alpha;
}
// Sparks of an ability rise on either side of the man and go out before they reach
// his plate. The green of a cure comes between the gold sparks of quickness in Third Wind.
function risingSparks(ctx, v, k) {
  if (!v.f || out(v.f) || k >= 1) return;
  const cx = Math.round(v.f.x * 2), foot = Math.round(v.f.y * 2), alpha = ctx.globalAlpha;
  const dark = hexShade(v.col, 0.5), phase = v.col === '#9fd070' ? 0.5 : 0;
  const fade = alpha * Math.min(1, (1 - k) * 1.45);
  for (let i = 0; i < 9; i++) {
    const age = (k + (i + 0.5) / 9 + phase) % 1, side = i % 2 ? -1 : 1;
    const light = fade * Math.min(1, age * 7, (1 - age) * 4);
    if (!light) continue;
    const sway = Math.sin(i * 2.4 + age * 5);
    const x = cx + side * Math.round(9 + age * 5 + sway * 3), y = foot - 4 - Math.round(42 * age);
    // A glint opens across a spark for a moment. A grain of its colour hangs below it.
    const bright = Math.sin(age * 7 + i * 2.4) > 0.42;
    ctx.globalAlpha = light * 0.65; ctx.fillStyle = dark;
    ctx.fillRect(x - 1, y, 3, bright ? 2 : 1);
    ctx.globalAlpha = light; ctx.fillStyle = v.col;
    ctx.fillRect(x, y - (bright ? 2 : 1), 1, bright ? 5 : 3);
    if (bright) {
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = light * 0.7; ctx.fillStyle = v.col;
    ctx.fillRect(x - Math.round(sway), y + 4, 1, 1);
  }
  ctx.globalAlpha = alpha;
}
// A great blow lights the ground at the feet of the one it struck. The light
// travels out along the sand while the white of the middle dies away.
function sandFlash(ctx, B, v, k) {
  if (k >= 1) return;
  const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 1, alpha = ctx.globalAlpha;
  const D = fightDust(B, v.x * 2, v.y * 2), snow = D === DUST_SNOW, wet = D === DUST_WET;
  const rim = snow ? '#92b5eb' : wet ? '#b6d6f2' : '#ffbc55', light = snow ? '#f6fcff' : v.col;
  const a = 1 - k, reach = Math.round(17 + 17 * (1 - a * a)), glow = alpha * a;
  // A low pool of light, broken at the edges. The sand still shows through it.
  for (let y = -5; y <= 5; y++) {
    const h = 1 - Math.abs(y) / 6, w = Math.round(reach * (0.3 + h * 0.7));
    ctx.fillStyle = rim; ctx.globalAlpha = glow * h * 0.44;
    ctx.fillRect(cx - w, cy + y, 2 * w + 1, 1);
    const hot = Math.round((7 + 11 * a) * h);
    ctx.fillStyle = light; ctx.globalAlpha = glow * a * h * 0.9;
    ctx.fillRect(cx - hot, cy + y, 2 * hot + 1, 1);
  }
  // Each end runs out to a point. A few grains catch the light ahead of it.
  for (let d = -1; d <= 1; d += 2) {
    for (let i = 0; i < 3; i++) {
      const y = cy + (i === 0 ? 0 : i === 1 ? d * 3 : -d * 4);
      const tip = reach - i * 5 + (i ? d : 2), len = Math.min(tip, Math.round((wet ? 5 : 3) + a * (i ? 8 : 14)));
      const x = cx + d * tip;
      ctx.fillStyle = light; ctx.globalAlpha = glow * (i ? 0.76 : 1);
      ctx.fillRect(d < 0 ? x : x - len + 1, y, len, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + d * 2 - (wet && d < 0 ? 2 : 0), y, wet ? 3 : 1, 1);
      ctx.fillRect(x + d * ((wet ? 6 : 5) + i), y + d, 1, 1);
    }
  }
  ctx.globalAlpha = alpha;
}
// Where the eight rays of a telling blow end, long and short by turns.
// The two that go up leave room between them for the face.
const BURST_RAYS = [[34, -9], [16, -19], [-21, -26], [-25, -5], [-33, 11], [-11, 20], [16, 26], [23, 8]];
function impactRays(ctx, v, k) {
  if (k >= 1) return;
  const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 22, size = v.size || 1;
  const alpha = ctx.globalAlpha, a = 1 - k, reach = size * (1 - 0.68 * a * a), light = Math.min(1, a * 1.45);
  const dot = (x, y, col) => { ctx.fillStyle = col; ctx.fillRect(cx + x, cy + y, 1, 1); };
  for (let i = 0; i < BURST_RAYS.length; i++) {
    const [dx, dy] = BURST_RAYS[i], across = Math.abs(dx) > Math.abs(dy);
    const length = Math.max(Math.abs(dx), Math.abs(dy)), n = Math.round(length * reach);
    const tail = Math.round(n * (0.22 + k * 0.7)), span = Math.max(1, n - tail);
    // The white point runs ahead. The gold behind it narrows to a thread and breaks away.
    for (let j = tail; j <= n; j++) {
      const t = j / length, q = (j - tail) / span;
      const x = Math.round(dx * t), y = Math.round(dy * t);
      ctx.globalAlpha = light * (0.68 + q * 0.32);
      if (q < 0.9 * a) dot(x + (across ? 0 : 1), y + (across ? 1 : 0), '#c56628');
      if (i % 2 === 0 && q < 0.68 * a) dot(x - (across ? 0 : 1), y - (across ? 1 : 0), '#fff5bb');
      dot(x, y, q > 0.72 ? '#ffffff' : v.col);
    }
    if (k > 0.12) {
      const lead = reach + 0.13 * k + 0.04;
      ctx.globalAlpha = light * Math.min(1, (k - 0.12) * 6);
      dot(Math.round(dx * lead), Math.round(dy * lead), '#ffffff');
    }
  }
  // A four-pointed flash marks the place after the rays have left it.
  if (k < 0.4) {
    const fade = 1 - k / 0.4, arm = Math.round((3 + 4 * fade) * size);
    ctx.globalAlpha = Math.min(1, fade * 2);
    for (let y = -arm; y <= arm; y++) {
      const w = y ? Math.round(arm * 0.55 * Math.pow(1 - Math.abs(y) / arm, 3)) : arm;
      if (w) { ctx.fillStyle = v.col; ctx.fillRect(cx - w - 1, cy + y, 2 * w + 3, 1); }
      ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - w, cy + y, 2 * w + 1, 1);
    }
  }
  ctx.globalAlpha = alpha;
}
// How far each drop goes with the blade, how high it is thrown and its size.
// The fine drops go furthest. The heavy ones fall short.
const CUT_DROPS = [
  [27, 32, 1], [35, 26, 2], [23, 21, 1], [45, 20, 1], [27, 15, 3], [38, 10, 2],
  [21, 6, 1], [43, 2, 1], [32, -2, 2], [24, -9, 3], [17, -15, 1]
];
function bloodSpray(ctx, v, k) {
  if (k >= 1) return;
  const cx = Math.round(v.x * 2), foot = Math.round(v.y * 2), alpha = ctx.globalAlpha;
  const t = 0.06 + 0.94 * k, fade = 1 - k * k;
  const drop = (x, y, w, h, col) => {
    ctx.fillStyle = col; ctx.fillRect(cx + (v.dir > 0 ? x : -x - w), foot + y, w, h);
  };
  for (let i = 0; i < CUT_DROPS.length; i++) {
    const [dx, up, size] = CUT_DROPS[i], col = BLOOD_COL[i % BLOOD_COL.length];
    // The fall in half a second is forty dots. Where the arc meets the ground the drop lies flat.
    const y = Math.round((40 * t - up) * t) - 22;
    if (y >= 0) {
      const land = (up + Math.sqrt(up * up + 4 * 40 * 22)) / 80;
      ctx.globalAlpha = fade * 0.7;
      drop(Math.round(dx * land), 0, size + 1, 1, col);
      continue;
    }
    // Draw the tail back along the very same arc, so that it turns with the drop.
    for (let j = size + 2; j > 0; j--) {
      const q = t - j * 0.025;
      if (q <= 0) continue;
      ctx.globalAlpha = fade * (1 - j / (size + 3));
      drop(Math.round(dx * q), Math.round((40 * q - up) * q) - 22, 1, 1, '#72110f');
    }
    const x = Math.round(dx * t);
    ctx.globalAlpha = fade;
    if (size === 1) drop(x, y, 1, 1, col);
    else {
      if (size === 3) drop(x + 1, y, 2, 2, BLOOD_COL[0]);
      drop(x, y - 1, 2, 2, col);
      drop(x + 1, y - 1, 1, 1, '#e8584a');
    }
  }
  ctx.globalAlpha = alpha;
}
// A lance of light goes through the armour. Its point runs ahead of the blue edges.
function piercingLight(ctx, v, k) {
  if (k >= 1) return;
  const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 22, alpha = ctx.globalAlpha;
  const tip = -6 + Math.round(41 * Math.min(1, k * 3.2)), tail = -14 + Math.round(48 * Math.max(0, (k - 0.32) / 0.68));
  const white = '#ffffff', blue = '#659cc9';
  ctx.globalAlpha = 1 - k * k;
  const line = (x, y, w, col) => {
    if (w <= 0) return;
    ctx.fillStyle = col;
    ctx.fillRect(cx + (v.dir > 0 ? x : -x - w), cy + y, w, 1);
  };
  const len = tip - tail + 1;
  line(tail, 0, len, white);
  if (k < 0.76) {
    const start = tail + Math.floor(len * 0.22);
    line(start, -1, tip - start - 7, v.col);
    line(start, 1, tip - start - 7, blue);
    line(tip - 7, -1, 4, white);
    line(tip - 7, 1, 4, v.col);
    if (k < 0.56) {
      line(tip - 8, -2, 3, v.col);
      line(tip - 8, 2, 3, blue);
    }
  }
  // Where the point comes out the far side, a glint opens and closes. Two sparks go on with it.
  if (tip >= 10 && k < 0.68) {
    const flash = Math.min((tip - 9) / 12, (0.68 - k) / 0.38, 1), arm = Math.round(10 * flash);
    for (let s = -1; s <= 1; s += 2) {
      for (let j = 1; j <= arm; j++) {
        const w = Math.round(4 * Math.pow(1 - j / arm, 3));
        if (w) line(9 - w, s * j, 1, blue);
        line(10 - w, s * j, w * 2 + 1, j <= arm * 0.65 ? white : v.col);
      }
      if (k < 0.17) continue;
      const d = Math.round((k - 0.17) * (s > 0 ? 31 : 38));
      line(10 + d, s * (2 + Math.round(d * 0.4)), 2, v.col);
      line(14 + d, s * (3 + Math.round(d * 0.4)), 1, white);
    }
  }
  ctx.globalAlpha = alpha;
}
// The pieces of a broken guard, by how far each flies sideways, how high it is thrown and how fast it turns.
const GUARD_CHIPS = [
  [-20, 39, 7], [23, 36, -9], [-36, 22, -8], [35, 15, 6],
  [-32, 1, 10], [30, -5, -7], [-18, -16, -6], [14, -21, 9]
];
function guardFragments(ctx, v, k) {
  if (k >= 1) return;
  const cx = Math.round(v.x * 2), foot = Math.round(v.y * 2), alpha = ctx.globalAlpha;
  const t = 0.14 + 0.86 * k, dark = '#41495b';
  ctx.globalAlpha = 1 - k * k;
  for (let i = 0; i < GUARD_CHIPS.length; i++) {
    const [dx, up, spin] = GUARD_CHIPS[i];
    let x = cx + Math.round(dx * t), y = foot - 22 + Math.round((32 * t - up) * t);
    // The low pieces skip once on the ground, losing most of their speed.
    if (y >= foot - 1) {
      const land = (up + Math.sqrt(up * up + 4 * 32 * 21)) / 64, since = Math.max(0, t - land);
      x = cx + Math.round(dx * (land + 0.45 * since));
      y = foot - 1 - Math.round(Math.max(0, 32 * since * (0.44 - since)));
    }
    const turn = (i + Math.floor(spin * t)) & 7, wide = i % 3 !== 1;
    const face = turn < 4 ? '#b9c2cb' : '#8f979f', edge = turn < 4 ? '#ffffff' : '#d5e3ee';
    const chip = (a, b, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + a, y + b, w, h); };
    // The broken edge catches the light as the broad face turns away.
    if (y === foot - 1 || (turn & 3) === 0) {
      chip(-2, 1, 3, 1, dark);
      chip(-2, 0, wide ? 5 : 4, 1, face);
      chip(-1, -1, wide ? 3 : 1, 1, edge);
    } else if ((turn & 3) === 2) {
      chip(0, 0, 1, 3, dark);
      if (wide) chip(-1, -1, 1, 3, face);
      chip(0, -2, 1, 2, edge);
    } else {
      const d = turn & 2 ? -1 : 1;
      chip(d > 0 ? -1 : 0, 1, 2, 1, dark);
      chip(d, -1, 1, 2, face);
      chip(0, -1, 1, 2, face);
      if (wide) chip(-d, 0, 1, 1, edge);
      chip(d, -2, 1, 1, edge);
    }
  }
  ctx.globalAlpha = alpha;
}
// The two cuts come fifty milliseconds apart. Each has a white point and leaves a red stroke behind it.
function finishingCuts(ctx, v, k) {
  if (k <= 0 || k >= 1) return;
  const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 24, alpha = ctx.globalAlpha;
  const white = '#ffffff', red = '#c22a1e', rim = '#72110f', hot = '#ff8a78';
  const row = (x, y, w, col) => { ctx.fillStyle = col; ctx.fillRect(cx + x, cy + y, w, 1); };
  const bow = y => y - Math.round(y * y / 112);
  for (let j = 0; j < 2; j++) {
    const age = k - j * 0.1, d = j ? -1 : 1;
    if (age <= 0) continue;
    // The point sweeps down in a shallow bow. Once it has passed, the ends draw in towards the crossing.
    const fade = Math.max(0, (age - 0.36) / 0.64), reach = 16 - Math.round(13 * fade * fade);
    const end = Math.min(reach, Math.round(160 * age) - 16);
    ctx.globalAlpha = Math.min(1, (1 - k) * (j ? 2.1 : 1.7));
    for (let y = -reach; y <= end; y++) {
      const x = d * bow(y), tip = age < 0.2 && y > end - 4;
      const w = Math.round(2.4 * (1 - y * y / (reach * reach)) * (1 - fade));
      if (!w) {
        // Even where the cut is a single dot wide, join it to the next row of the bow.
        const join = y < end && bow(y + 1) - bow(y) > 1;
        row(join && d < 0 ? x - 1 : x, y, join ? 2 : 1, tip ? white : red);
        continue;
      }
      row(x - d * w, y, 1, rim);
      if (w === 2) row(x - d, y, 1, red);
      row(x, y, 1, tip ? white : w === 2 ? '#ffe1bb' : hot);
      row(d > 0 ? x + 1 : x - w, y, w, tip ? white : red);
    }
    if (age >= 0.2 && age < 0.55) {
      const n = Math.round((age - 0.2) * 17);
      ctx.globalAlpha *= 1 - (age - 0.2) / 0.35;
      row(d * (15 + n), 17 + n, 1, white);
      row(d * (17 + n), 15 + n, 1, hot);
    }
  }
  // A spark where the second edge meets the first.
  if (k >= 0.2 && k < 0.45) {
    const flash = 1 - (k - 0.2) * 4, arm = Math.round(6 * flash);
    ctx.globalAlpha = flash;
    row(-arm, 0, arm * 2 + 1, white);
    for (let i = 1; i <= arm; i++) {
      const w = i === 1 ? 1 : 0;
      row(-w, -i, w * 2 + 1, white); row(-w, i, w * 2 + 1, white);
    }
  }
  ctx.globalAlpha = alpha;
}
// A low sweep across the back of the knee. The point turns up as it comes clear of the leg.
function hamstringCut(ctx, v, k) {
  if (k >= 1) return;
  const cx = Math.round(v.x * 2), foot = Math.round(v.y * 2), alpha = ctx.globalAlpha;
  const tip = -6 + Math.round(21 * Math.min(1, k * 3)), tail = -14 + Math.round(27 * Math.max(0, (k - 0.32) / 0.68));
  const white = '#ffffff', red = '#c22a1e', dark = '#72110f', light = 1 - k * k;
  const lay = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(cx + (v.dir < 0 ? -x - w : x), foot + y, w, h);
  };
  const edge = x => -9 - Math.round((x + 3) * (x + 3) / 60);
  ctx.globalAlpha = light;
  for (let x = tail; x <= tip; x++) {
    const y = edge(x), lead = tip - x, depth = Math.min(lead, x - tail);
    lay(x, y, 1, 1, lead < 5 ? white : '#ffe1bb');
    if (depth && k < 0.8) {
      lay(x, y + 1, 1, 1, lead < 3 ? white : red);
      if (depth > 3 && k < 0.6) lay(x, y + 2, 1, 1, dark);
    }
  }
  // A glint follows the blade. One drop comes away as it passes the knee and lies flat where it falls.
  if (k > 0.14 && k < 0.5) {
    const x = tip - 3, y = edge(x), arm = Math.round(3 * Math.sin((k - 0.14) / 0.36 * Math.PI));
    if (arm) lay(x, y - arm, 1, arm * 2 + 1, white);
    if (arm > 1) lay(x - 1, y, 3, 1, white);
  }
  if (k > 0.16) {
    const t = k - 0.16, x = Math.round(20 * t), y = Math.round(32 * t * t) - 6;
    if (y >= 0) lay(9, 0, 4, 1, dark);
    else {
      lay(x, y + 1, 2, 1, dark);
      lay(x, y, 2, 1, red);
      lay(x, y - 1, 1, 1, '#ff8a78');
    }
  }
  ctx.globalAlpha = alpha;
}
// Four notched corners close on the opening in his guard. The point between them catches the light once.
function closingMark(ctx, v, k) {
  if (!v.f || out(v.f) || k >= 1) return;
  const up = v.f.tall >> 1, cx = Math.round(v.f.x * 2), cy = Math.round(v.f.y * 2) - up, alpha = ctx.globalAlpha;
  const close = Math.min(1, k * 2.5), r = 18 - Math.round(7 * close * close), ry = Math.min(r, up - 2);
  const flash = Math.max(0, 1 - Math.abs(k - 0.4) * 6), arm = Math.round(4 * flash);
  const dark = '#812519', gold = '#ffcf78', white = '#ffffff';
  const lay = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(cx + x, cy + y, w, h); };
  ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const corner = (x, y, w, h, col) => lay(sx * (r - x) - (sx > 0 ? w - 1 : 0), sy * (ry - y) - (sy > 0 ? h - 1 : 0), w, h, col);
    corner(1, -1, 7, 1, dark); corner(-1, 1, 1, 7, dark); corner(0, 0, 1, 1, dark);
    corner(1, 0, 7, 1, v.col); corner(0, 1, 1, 7, v.col);
    corner(2, 1, 4, 1, gold); corner(1, 2, 1, 4, gold);
    corner(1, 1, 1, 1, white); corner(2, 2, 1, 1, arm ? white : v.col);
  }
  const ray = Math.max(2, arm + 1);
  lay(-1, -1, 3, 3, arm >= 3 ? white : v.col);
  lay(-ray, 0, ray * 2 + 1, 1, gold); lay(0, -ray, 1, ray * 2 + 1, gold);
  lay(-arm, 0, arm * 2 + 1, 1, white);
  if (arm) lay(0, -arm, 1, arm * 2 + 1, white);
  ctx.globalAlpha = alpha;
}
// Strength drains from the sword arm in three gold drops. On a beast they fall from the near shoulder.
function weakDrops(ctx, B, v, k) {
  const f = v.f;
  if (!f || out(f) || k >= 1) return;
  const a = f.g.beast && BEAST_ART[f.g.cls], p = f.an && f.an.pose, move = poseOf(f);
  const d = f.facing * (move ? move.flip : 1), scale = arenaScale(B, f);
  const arm = a ? (a.bw >> 1) - a.back - 3 : -2 + (p ? p.px + p.lean * 0.75 : 0);
  const up = a ? a.lh + a.bh - 4 : 25 - (p ? p.py + p.bob - (p.lift || 0) : 0);
  const x = Math.round(f.x * 2 + scale * (d * arm + (move ? move.ox : 0)));
  const foot = Math.round(f.y * 2 + scale * (move ? move.oy : 0)), y = foot - Math.round(scale * (up + (move ? move.lift : 0)));
  const alpha = ctx.globalAlpha, dark = '#633413', light = '#ffdc54', white = '#fff9cf';
  const lay = (dx, dy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + (d < 0 ? 1 - dx - w : dx), y + dy, w, h); };
  // A broken line of light across the arm dwindles as the last drop comes away.
  if (k < 0.56) {
    ctx.globalAlpha = 1 - (k / 0.56) ** 2;
    lay(-3, 0, 4, 2, dark); lay(0, -2, 4, 2, dark);
    lay(-3, 0, 3, 1, v.col); lay(1, -2, 3, 1, light); lay(-1, -1, 3, 1, white);
    if (k < 0.12) lay(0, -3, 1, 5, white);
  }
  for (let i = 0; i < 3; i++) {
    const t = (k - i * 0.2) / 0.6;
    if (t < 0 || t >= 1) continue;
    const dx = (i - 1) * 3 - Math.round(t * (i === 0 ? 6 : 3)), dy = 2 + Math.round((foot - y - 6) * t * t);
    ctx.globalAlpha = (1 - k * k * k) * Math.min(1, (1 - t) * 4);
    if (t < 0.82) {
      const tail = 1 + Math.round(t * 5);
      lay(dx, dy - tail, 1, tail, v.col);
      lay(dx - 1, dy - 1, 3, 4, dark); lay(dx - 2, dy, 5, 2, dark);
      lay(dx - 1, dy, 3, 1, light); lay(dx - 1, dy + 1, 3, 1, v.col);
      lay(dx, dy - 1, 1, 2, white); lay(dx - 1, dy, 1, 1, white);
    } else {
      lay(dx - 2, dy + 1, 2, 1, dark); lay(dx - 1, dy, 1, 1, light);
      lay(dx + 1, dy - 1, 1, 1, v.col); lay(dx + 1, dy - 2, 1, 1, white);
    }
  }
  ctx.globalAlpha = alpha;
}
// Five green crosses rise in turn, clear of the man's face. Each opens, catches the light and dwindles away.
function healingCrosses(ctx, B, v, k) {
  const f = v.f;
  if (!f || out(f) || k >= 1) return;
  const cx = Math.round(f.x * 2), foot = Math.round(f.y * 2), rise = Math.floor(f.tall) - 14, alpha = ctx.globalAlpha;
  const dark = '#215037', green = '#57a85a', white = '#faffdc';
  for (let i = 0; i < 5; i++) {
    const t = (k + 0.06 - i * 0.11) / 0.62;
    if (t <= 0 || t >= 1) continue;
    const side = i % 2 ? 1 : -1, open = Math.min(1, t * 5, (1 - t) * 4);
    const x = cx + side * Math.round(9 + t * 8 + 2 * Math.sin(i * 2.4 + t * 5)), y = foot - 7 - Math.round(t * rise);
    const r = 1 + Math.round((i % 3 === 1 ? 1 : 2) * open);
    const lay = (dx, dy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + dx, y + dy, w, h); };
    // In a press a cross fades as it nears somebody else's face.
    let light = open * Math.min(1, (1 - k) * 3);
    for (const o of B.fighters || []) if (o !== f && !out(o)) {
      const p = o.an && o.an.pose;
      const hx = o.x * 2 + o.facing * (2 + (p ? p.px + p.lean * 1.1 + p.hx : 0));
      const hy = o.y * 2 - o.tall * 0.75 + (p ? p.py + p.bob + p.hy : 0);
      light *= clamp((Math.hypot(x - hx, y - hy) - 9) / 5, 0, 1);
    }
    if (!light) continue;
    ctx.globalAlpha = light;
    lay(-1, -r - 1, 3, 2 * r + 3, dark); lay(-r - 1, -1, 2 * r + 3, 3, dark);
    if (r > 1) {
      lay(-1, 1 - r, 2, 2 * r - 1, green); lay(1 - r, -1, 2 * r - 1, 2, green);
    }
    lay(-r, 0, 2 * r + 1, 1, v.col); lay(0, -r, 1, 2 * r + 1, v.col);
    const gleam = Math.round(2 * Math.max(0, 1 - Math.abs(t - 0.45) * 6));
    lay(-gleam, 0, 2 * gleam + 1, 1, white);
    if (gleam) lay(0, -gleam, 1, 2 * gleam + 1, white);
  }
  ctx.globalAlpha = alpha;
}
// As he sets his guard a shield of light rises on his arm. The wings and boss are the Murmillo's.
function guardLight(ctx, B, v, k) {
  const f = v.f;
  if (!f || out(f) || k >= 1) return;
  const p = f.an && f.an.pose, move = poseOf(f), d = f.facing * (move ? move.flip : 1), scale = arenaScale(B, f);
  const arm = p ? p.px + p.lean * 0.35 + p.sx : 0, down = p ? p.py + p.bob + p.sy - (p.lift || 0) : 0;
  const set = 1 - Math.max(0, 1 - 4 * k) ** 2;
  // If two guards meet, each keeps his shield on his side. A guard renewed has just the one light.
  let reach = scale * (7 + arm + 2 * set);
  for (const other of B.vfx) if (other.k === 'shield' && other.f && !out(other.f)) {
    const o = other.f;
    if (o === f && other.t < v.t) return;
    const gap = d * (o.x - f.x);
    if (gap > 0 && o.facing === -d && Math.abs(o.y - f.y) < 10) reach = Math.min(reach, Math.max(3, gap - 8));
  }
  const x = Math.round(f.x * 2 + d * reach + (move ? scale * move.ox : 0));
  const y = Math.round(f.y * 2 + scale * (down - 17 - 3 * set + (move ? move.oy - move.lift : 0)));
  const alpha = ctx.globalAlpha;
  let light = Math.min(0.55 + k * 3, 1, (1 - k) * 1.6);
  // Let the man leaning in to strike be seen through the shield.
  for (const o of B.fighters) if (o !== f && !out(o)) {
    const head = o.an && o.an.pose;
    const hx = o.x * 2 + o.facing * (2 + (head ? head.px + head.lean * 1.1 + head.hx : 0));
    const hy = o.y * 2 - o.tall * 0.75 + (head ? head.py + head.bob + head.hy : 0);
    light *= clamp(Math.max(Math.abs(hx - x) - 7, Math.abs(hy - y) - 10) / 5, 0.08, 1);
  }
  const dark = '#142f59', pale = '#9aefff', white = '#f8ffff';
  const lay = (dx, dy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + (d < 0 ? 1 - dx - w : dx), y + dy, w, h); };
  // The blue field is thin enough to see the arm and what he carries through it.
  ctx.globalAlpha = light * 0.62;
  lay(-6, -8, 13, 14, '#164c9b'); lay(-5, 6, 11, 2, dark); lay(-3, 8, 7, 1, dark);
  ctx.globalAlpha = light * 0.52;
  lay(0, -8, 6, 14, v.col); lay(-5, -8, 10, 2, v.col);
  // The rim turns in at the corners and comes to a point below the boss.
  ctx.globalAlpha = light;
  lay(-5, -10, 11, 1, dark); lay(-5, -9, 11, 1, pale);
  for (const side of [-1, 1]) {
    lay(side * 6, -9, 1, 1, dark); lay(side * 7, -8, 1, 14, dark);
    lay(side * 6, -8, 1, 14, side > 0 ? pale : v.col);
    lay(side * 5, -8, 1, 2, white);
    lay(side * 6, 6, 1, 1, dark); lay(side > 0 ? 4 : -5, 6, 2, 1, pale);
    lay(side > 0 ? 4 : -5, 7, 2, 1, dark); lay(side > 0 ? 2 : -3, 7, 2, 1, v.col);
    for (const h of [-1, 1]) {
      lay(side > 0 ? 3 : -4, h * 5, 2, 1, pale); lay(side * 3, h * 4, 1, 1, v.col);
      lay(side * 2, h * 3, 1, 1, pale);
    }
  }
  lay(-2, 8, 5, 1, pale); lay(-1, 9, 3, 1, dark); lay(0, 9, 1, 1, white);
  lay(-2, -2, 5, 5, dark); lay(-1, -2, 3, 4, '#bc792a'); lay(-2, -1, 5, 2, '#e8ac46');
  lay(-1, -2, 3, 2, '#ffdd84'); lay(1, -1, 1, 1, white);
  // A gleam runs down the leading edge and flashes across the boss.
  const row = Math.round(-8 + 16 * k);
  if (row <= 5) {
    lay(6, row - 1, 1, 3, white); lay(5, row, 3, 1, white);
  }
  const ray = Math.round(4 * Math.max(0, 1 - Math.abs(k - 0.45) * 6));
  if (ray) { lay(-ray, 0, 2 * ray + 1, 1, white); lay(0, 1 - ray, 1, 2 * ray - 1, white); }
  ctx.globalAlpha = alpha;
}
// The air catches the light behind a quick man. The long strokes draw out and break at the tips.
function quickAir(ctx, B, v, k) {
  const f = v.f;
  if (!f || out(f) || k >= 1) return;
  const move = poseOf(f), scale = arenaScale(B, f), d = -f.facing;
  const x = Math.round(f.x * 2 + (move ? move.ox * scale : 0));
  const foot = Math.round(f.y * 2 + (move ? (move.oy - move.lift) * scale : 0));
  const alpha = ctx.globalAlpha, fade = Math.min(1, (1 - k) * 1.6);
  const shade = B.lying ? '#354e75' : '#73462b';
  let room;
  const lay = (dx, y, w, col) => {
    w = Math.min(w, room - dx);
    if (w <= 0) return;
    ctx.fillStyle = col; ctx.fillRect(x + (d < 0 ? 1 - dx - w : dx), y, w, 1);
  };
  for (let i = 0; i < 7; i++) {
    const t = (k * (1.35 + (i % 3) * 0.12) + (i * 2 + 0.5) / 7) % 1, long = i % 2;
    const bend = i < 3 ? 1 : -1, up = 6 + 5 * i - bend * t;
    const y = foot - Math.round(up * scale), start = 7 + Math.round(t * (7 + t * 22));
    // The streaks die away before crossing a man just behind him.
    room = 60;
    for (const o of B.fighters) if (o !== f && !out(o)) {
      const gap = d * (o.x * 2 - x);
      if (gap > 0 && y >= o.y * 2 - o.tall - 2 && y <= o.y * 2 + 2) room = Math.min(room, Math.floor(gap) - 9);
    }
    const light = fade * Math.min(1, t * 7, (1 - t) * 2.4, (room - start) / 6) * (long ? 1 : 0.78);
    if (light <= 0) continue;
    const w = 3 + Math.round((long ? 13 : 7) * Math.sin(t * Math.PI)), tip = start + w;
    ctx.globalAlpha = light * 0.75;
    lay(start + 1, y + 1, w - 1, shade);
    if (long) lay(tip, y + bend + 1, 5, shade);
    ctx.globalAlpha = light;
    lay(start, y, w, v.col);
    if (long) {
      lay(start + 1, y, w >> 1, '#fffef1');
      lay(tip - 1, y + bend, 6, v.col);
      lay(tip + 5, y + 2 * bend, 3, v.col);
      ctx.globalAlpha = light * 0.5;
      lay(start + 3, y - bend, w >> 1, '#ffdc80');
    }
    ctx.globalAlpha = light * 0.75;
    lay(tip + (long ? 9 : 1) + Math.round(t * 5), y + (long ? 2 : 1) * bend, long ? 2 : 1, v.col);
  }
  ctx.globalAlpha = alpha;
}
// Fury catches at the heels and runs up each side. The last sparks outlive the fire.
function furyFire(ctx, B, v, k) {
  const f = v.f;
  if (!f || out(f) || k >= 1) return;
  const move = poseOf(f), scale = arenaScale(B, f);
  const x = Math.round(f.x * 2 + (move ? move.ox * scale : 0));
  const foot = Math.round(f.y * 2 + (move ? (move.oy - move.lift) * scale : 0));
  const alpha = ctx.globalAlpha, fade = Math.min(1, (1 - k) * 2);
  const fire = Math.min(1, 0.2 + k * 5) * Math.max(0, 1 - k * k * 1.4);
  const red = '#c23717', orange = '#ff8526', gold = '#ffda58', hot = '#fff9bd';
  // Keep the fire off a man standing close beside him.
  let left = -17, right = 18;
  for (const o of B.fighters) if (o !== f && !out(o) && o.y * 2 >= foot - 31 && o.y * 2 - o.tall <= foot) {
    const gap = o.x * 2 - x;
    if (gap < 0) left = Math.max(left, Math.min(0, Math.ceil(gap) + 9));
    if (gap > 0) right = Math.min(right, Math.max(1, Math.floor(gap) - 8));
  }
  const lay = (dx, up, w, h, col) => {
    const start = Math.max(dx, left), end = Math.min(dx + w, right);
    if (end > start) { ctx.fillStyle = col; ctx.fillRect(x + start, foot - up - h, end - start, h); }
  };
  if (fire > 0) {
    ctx.globalAlpha = fade;
    if (typeof shadeHeat === 'function') shadeHeat(ctx, x + Math.round((left + right - 1) / 2), foot, right - left, 23, fire * 0.55);
    ctx.globalAlpha = fire * fade * 0.32;
    lay(-17, 1, 35, 3, orange); lay(-13, 0, 27, 6, gold);
  }
  for (const d of [-1, 1]) {
    // A short tongue at his boot, the tallest just outside it and a smaller one beyond.
    for (let i = 0; i < 3; i++) {
      const phase = k * 21 + i * 4.3 + d * 0.9, root = d * (5 + 4 * i), base = i === 2 ? 1 : 0;
      const h = Math.round(fire * ((i === 1 ? 14 : i === 2 ? 10 : 6) + Math.sin(phase) * 2.5));
      if (h < 2) continue;
      let centre = root;
      ctx.globalAlpha = fade * Math.min(1, fire * 3);
      for (let j = 0; j < h; j++) {
        const q = j / h, lean = d * (1.5 * q + Math.sin(phase - j * 0.56) * 1.8);
        centre += clamp(root + Math.round(q * lean) - centre, -1, 1);
        const w = q < 0.36 ? 2 : q < 0.73 ? 1 : 0;
        lay(centre - w, base + j, 2 * w + 1, 1, q > 0.6 ? red : orange);
        if (w) lay(centre - w + 1, base + j, 2 * w - 1, 1, q < 0.28 ? hot : gold);
      }
    }
    for (let i = 0; i < 4; i++) {
      const t = (k - i * 0.14 - (d > 0 ? 0.06 : 0)) / 0.52;
      if (t <= 0 || t >= 1) continue;
      const dx = d * Math.round(9 + 5 * t + Math.sin(t * 6 + i * 2.2) * 3);
      const up = Math.round(5 + (i % 2 ? 19 : 25) * t * (2 - t));
      ctx.globalAlpha = fade * Math.min(1, t * 8, (1 - t) * 3);
      lay(dx, up - 1, 1, 2, red); lay(dx, up, 1, 1, t < 0.55 ? hot : orange);
    }
  }
  ctx.globalAlpha = alpha;
}
// The seven splits in the ground at their greatest reach. Each forks at its third bend.
const GROUND_CRACKS = [
  [[10, -2], [14, -5], [25, -6], [31, -11], [43, -11], [52, -13], [24, -10], [32, -16]],
  [[12, 1], [18, 4], [30, 3], [37, 6], [48, 5], [59, 4], [37, 1], [46, 1]],
  [[6, 4], [5, 7], [15, 11], [13, 14], [24, 18], [27, 24], [24, 10], [35, 14]],
  [[-4, 4], [-14, 6], [-12, 10], [-24, 14], [-23, 19], [-36, 21], [-10, 16], [-16, 22]],
  [[-12, 1], [-20, 4], [-31, 3], [-36, 6], [-49, 6], [-58, 4], [-35, 1], [-47, -1]],
  [[-6, -3], [-17, -4], [-20, -9], [-32, -10], [-38, -15], [-46, -17], [-17, -13], [-25, -18]],
  [[3, -4], [1, -8], [9, -12], [6, -16], [13, -21], [12, -26], [0, -13], [-6, -19]]
];
function groundCracks(ctx, B, v, k) {
  if (k >= 1) return;
  const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2), scale = (v.r || 20) / 30;
  const alpha = ctx.globalAlpha, fade = alpha * Math.min(1, (1 - k) * 1.6);
  const open = (x, y) => y >= WILD_FAR && wildOpen(B, x, y);
  for (let i = 0; i < GROUND_CRACKS.length; i++) {
    const path = GROUND_CRACKS[i], step = 0.35 + k * (14 + i % 4);
    const fx = path[2][0] * scale, fy = path[2][1] * scale;
    let x = cx, y = cy;
    for (let j = 0; j < 8; j++) {
      const fork = j >= 6, age = step - (fork ? j - 3 : j);
      if (age <= 0) continue;
      if (j === 6) { x = cx + Math.round(fx); y = cy + Math.round(fy); }
      const dx = cx + Math.round(path[j][0] * scale) - x, dy = cy + Math.round(path[j][1] * scale) - y;
      const n = Math.max(Math.abs(dx), Math.abs(dy)), D = fightDust(B, x, y);
      const dark = D === DUST_SNOW ? '#435577' : D === DUST_WET ? '#39291f' : '#492e1d';
      const rim = D === DUST_SAND ? '#ffebb2' : D.lite;
      // Lay the same dots as the split grows. The near lip of the torn ground catches the light.
      for (let p = 1; p <= n && p <= age * n; p++) {
        const u = x + Math.round(dx * p / n), w = y + Math.round(dy * p / n);
        if (!open(u, w)) continue;
        const deep = j < 2 && open(u, w + 1) ? 2 : 1;
        ctx.globalAlpha = fade * (fork ? 0.63 : j < 3 ? 0.9 : 0.77);
        ctx.fillStyle = dark; ctx.fillRect(u, w, 1, deep);
        if (!fork && j < 5 && open(u, w + deep)) {
          ctx.globalAlpha = fade * 0.75; ctx.fillStyle = rim; ctx.fillRect(u, w + deep, 1, 1);
        }
      }
      x += dx; y += dy;
    }
    // A chip springs from the fork and falls a little further out.
    const t = (step - 3) / (5 + i % 3);
    if (t > 0 && t < 1) {
      const u = cx + Math.round(fx * (1 + 0.48 * t)), w = cy + Math.round(fy * (1 + 0.48 * t));
      if (!open(u, w)) continue;
      const D = fightDust(B, u, w), h = Math.round((7 + i % 3 * 3) * 4 * t * (1 - t));
      const light = fade * Math.min(1, t * 8, (1 - t) * 5), size = i % 2 ? 2 : 3;
      ctx.fillStyle = D === DUST_SNOW ? '#677999' : '#74472b';
      ctx.globalAlpha = light * 0.45; ctx.fillRect(u - 1, w, size, 1);
      ctx.globalAlpha = light; ctx.fillRect(u - 1, w - h, size, 2);
      ctx.fillStyle = D.lite; ctx.fillRect(u - 1, w - h, size - 1, 1);
      ctx.fillRect(u + (i % 2 ? 3 : -3), w - Math.round(h * 0.6), 1, 1);
    }
  }
  ctx.globalAlpha = alpha;
}
// A missed cast spreads as the leads skip in turn. A net stepped out of lies in smaller folds.
function fallenNet(ctx, B, v, k) {
  if (k >= 1) return;
  const dir = v.dir || 1, settle = poseEase(v.t / 0.21), haul = poseEase((k - 0.72) / 0.28);
  const spread = v.shed ? 0 : settle, back = v.from ? (v.from.x - v.x) * 2 : 0;
  const x = Math.round(v.x * 2 + dir * spread * 2 + clamp(back, -18, 18) * haul), y = Math.round(v.y * 2);
  const rx = Math.round((v.shed ? 11 : 13) + spread * 2 - (v.shed ? 6 : 9) * haul);
  const ry = Math.round((v.shed ? 3 : 4) + spread * 2 - (v.shed ? 1 : 4) * haul);
  const fade = Math.min(1, (1 - k) * 4), snow = fightSnow(B, x, y) > 0.45;
  const skip = t => t > 0 && t < 1 ? 4 * t * (1 - t) : 0;
  const fold = dx => {
    const q = dx * dir / rx, age = v.t - (1 - q) * 0.042;
    const hop = (v.shed ? 1 : 3) * skip(age / 0.14) + skip((age - 0.14) / 0.09);
    const slack = Math.sin(q * 5) * (v.shed ? 1.2 : 0.6) - Math.cos(q * 4) * 0.4;
    return Math.round(settle * slack - hop - haul * 2);
  };
  // The shadow stays on the ground when the weights bounce.
  ctx.globalAlpha = fade;
  ctx.fillStyle = snow ? 'rgba(43,62,92,.26)' : 'rgba(47,28,13,.25)';
  for (let j = -ry; j <= ry; j++) {
    const w = Math.round(rx * Math.sqrt(1 - j * j / ((ry + 1) * (ry + 1))));
    ctx.fillRect(x - w, y + j + 2, w * 2 + 1, 1);
  }
  // The slack in the hauling cord straightens before the rim draws in.
  const tug = poseEase((k - 0.61) / 0.15), gap = v.from ? v.from.x * 2 - x : 0, d = Math.sign(gap);
  const length = Math.round(clamp(Math.abs(gap) - rx, 0, settle * 9 + tug * 9));
  const tie = fold(d * rx), loop = (1 - tug) * Math.min(1.5, length / 6);
  for (let j = 0; j < length; j++) {
    const u = j / length, px = x + d * (rx + j);
    const py = y + Math.round((1 - u) * tie + Math.sin(u * 6) * loop - u * tug * 3);
    ctx.fillStyle = NET_EDGE; ctx.fillRect(px, py + 1, 1, 1);
    ctx.fillStyle = j % 3 ? NET_RIM : NET_KNOT; ctx.fillRect(px, py, 1, 1);
  }
  netWeb(ctx, x, y, rx, ry, 0, 0, v.shed ? 0.3 : dir * 3.6, fold);
  ctx.globalAlpha = 1;
}
// The blow is already home. The light follows the man, in long and short strokes
// from his heels to his shoulders. On a turn it follows the tracks in the sand.
function rushLines(ctx, B, v, k) {
  const dx = (v.x2 - v.x) * 2, dy = (v.y2 - v.y) * 2, run = Math.max(Math.abs(dx), Math.abs(dy));
  if (k >= 1 || run < 1) return;
  const turn = B.vfx.some(t => t.k === 'trail' && t.flank && t.x === v.x && t.y === v.y && t.x2 === v.x2 && t.y2 === v.y2);
  const bow = turn ? flankBow(Math.hypot(dx, dy) / 2) : 0, steep = Math.abs(dy) > Math.abs(dx);
  const alpha = ctx.globalAlpha, fade = alpha * Math.min(1, (1 - k) * 1.5), shade = B.lying ? '#435577' : '#794221';
  const span = Math.max(30, run), ux = dx / run, uy = dy / run, across = dx < 0 ? -uy : uy;
  const lag = [0.46, 0.22, 0.62, 0.36, 0.52, 0.29];
  const men = B.fighters ? B.fighters.filter(f => !out(f)) : [];
  for (let i = 0; i < lag.length; i++) {
    const long = i % 2, side = (i - 2.5) * 6;
    const head = Math.round(run - 11 - span * lag[i] * (1 - k) * (1 - k));
    const tail = Math.round(Math.min(span * 0.36, long ? 30 : 17) * (1 - k * k));
    const light = fade * (long ? 1 : 0.78);
    for (let j = tail; j >= 0; j--) {
      // The tail breaks into flecks. A pale point and a darker edge pick it out against the ground.
      if (j > 3 && (j === tail - 2 || j === tail - 3 || j === tail - 6)) continue;
      const step = head - j, lift = bow && bow * Math.sin(Math.PI * clamp(step / run, 0, 1));
      const x = Math.round(v.x * 2 + step * ux + side * across);
      const y = Math.round(v.y * 2 + step * uy - 22 - side * Math.abs(ux) - lift);
      let hidden = false;
      for (const f of men) if (Math.abs(x - f.x * 2) < 9 && y >= f.y * 2 - f.tall - 2 && y <= f.y * 2 + 2) { hidden = true; break; }
      if (hidden) continue;
      const tip = j < tail * 0.38, thick = long && tip && j > 1 && k < 0.7;
      const w = thick && steep ? 2 : 1, h = thick && !steep ? 2 : 1;
      ctx.globalAlpha = light * (j > tail * 0.7 ? 0.4 : 0.75);
      ctx.fillStyle = shade; ctx.fillRect(x + (steep ? 1 : 0), y + (steep ? 0 : 1), 1, 1);
      ctx.globalAlpha = light; ctx.fillStyle = tip ? '#fffef1' : j > tail * 0.7 ? '#ffcb62' : '#ffea99';
      ctx.fillRect(x + 1 - w, y + 1 - h, w, h);
    }
  }
  ctx.globalAlpha = alpha;
}
function drawVfx(ctx, B, under) {
  for (const v of B.vfx) {
    const k = clamp(v.t / v.dur, 0, 1);
    if (!!v.under !== under) continue;
    if (v.k === 'push') { pushWave(ctx, v, k); continue; }
    if (v.k === 'ring') { groundRing(ctx, v, k); continue; }
    if (v.k === 'trail') { moveTrail(ctx, B, v, k); continue; }
    if (v.k === 'arc') { weaponArc(ctx, v, k); continue; }
    if (v.k === 'swing') { attackStroke(ctx, v, k); continue; }
    if (v.k === 'hit') { contactSpark(ctx, B, v, k); continue; }
    if (v.k === 'ward') { guardImpact(ctx, B, v, k); continue; }
    if (v.k === 'maul') { beastImpact(ctx, v, k); continue; }
    if (v.k === 'jab') { thrustLine(ctx, v, k); continue; }
    if (v.k === 'puff') { dustPuff(ctx, B, v, k); continue; }
    if (v.k === 'motes') { risingSparks(ctx, v, k); continue; }
    if (v.k === 'flash') { sandFlash(ctx, B, v, k); continue; }
    if (v.k === 'burst') { impactRays(ctx, v, k); continue; }
    if (v.k === 'spray') { bloodSpray(ctx, v, k); continue; }
    if (v.k === 'pierce') { piercingLight(ctx, v, k); continue; }
    if (v.k === 'shards') { guardFragments(ctx, v, k); continue; }
    if (v.k === 'slashx') { finishingCuts(ctx, v, k); continue; }
    if (v.k === 'legcut') { hamstringCut(ctx, v, k); continue; }
    if (v.k === 'mark') {
      if (!B.vfx.some(m => m.k === 'mark' && m.f === v.f && m.t < v.t)) closingMark(ctx, v, k);
      continue;
    }
    if (v.k === 'drip') { weakDrops(ctx, B, v, k); continue; }
    if (v.k === 'plus') { healingCrosses(ctx, B, v, k); continue; }
    if (v.k === 'shield') { guardLight(ctx, B, v, k); continue; }
    if (v.k === 'wind') { quickAir(ctx, B, v, k); continue; }
    if (v.k === 'flame') { furyFire(ctx, B, v, k); continue; }
    if (v.k === 'cracks') { groundCracks(ctx, B, v, k); continue; }
    if (v.k === 'netdown') { fallenNet(ctx, B, v, k); continue; }
    if (v.k === 'speed') rushLines(ctx, B, v, k);
  }
  ctx.globalAlpha = 1;
}
// One tongue of fire, standing on x, y and h high: broad at the foot, a point at the top, leaning to one side or the
// other as it goes up (lean, -1 to 1); red at its edge and its tip, orange within, and yellow at the heart of it.
function flameAt(ctx, x, y, h, lean) {
  if (!(h >= 2)) return;
  for (let i = 0; i < h; i++) {
    const q = i / h, w = q < 0.3 ? 3 : q < 0.72 ? 2 : 1, ox = Math.round(lean * q * q * 2.4) - (w >> 1);
    ctx.fillStyle = q > 0.72 ? '#d84a1a' : '#f0862a'; ctx.fillRect(x + ox, y - i, w, 1);
    if (w === 3) { ctx.fillStyle = '#d84a1a'; ctx.fillRect(x + ox, y - i, 1, 1); ctx.fillRect(x + ox + 2, y - i, 1, 1); ctx.fillStyle = '#ffe27a'; ctx.fillRect(x + ox + 1, y - i, 1, 1); }
    else if (w === 2 && q < 0.55) { ctx.fillStyle = '#ffc04a'; ctx.fillRect(x + ox + (lean > 0 ? 0 : 1), y - i, 1, 1); }
  }
}
// The light that stays after a move. A guard, fury and quick feet may come together.
// Keep the light off the man beside him and leave the space under his bar for the stars.
function buffLight(ctx, B, f, x, y, T) {
  const b = f.buff, guard = b.dr > 0 || b.block, fire = b.dmg > 0, quick = b.haste || b.dodge;
  const fade = Math.min(1, b.t), pulse = 0.5 + 0.5 * Math.sin(T * 5);
  let left = -28, right = 29;
  for (const o of B.fighters) if (o !== f && !out(o) && o.y * 2 >= y - f.tall && o.y * 2 - o.tall <= y) {
    const gap = o.x * 2 - x;
    if (gap < 0) left = Math.max(left, Math.min(0, Math.ceil(gap) + 9));
    if (gap > 0) right = Math.min(right, Math.max(1, Math.floor(gap) - 8));
  }
  const lay = (dx, up, w, h, col) => {
    const start = Math.max(left, dx), end = Math.min(right, dx + w);
    if (end > start) { ctx.fillStyle = col; ctx.fillRect(x + start, y - up, end - start, h); }
  };
  if (guard) {
    // A glint runs along the rim. As he springs up towards his bar only the sides show.
    const room = y - Math.ceil(f.y * 2 - f.tall), split = f.stun > 0.35 || room < f.tall - 2;
    const high = Math.min(Math.floor(f.tall) - 3, room - 2), shine = Math.round((T * 14) % 19);
    const dark = '#183865', blue = '#73baff', pale = '#c4f9ff';
    for (const d of [-1, 1]) {
      const wing = (u, down, w, h, col) => lay(d > 0 ? u : 1 - u - w, high - down, w, h, col);
      ctx.globalAlpha = fade * (0.15 + 0.13 * pulse);
      if (!split) wing(5, 1, 9, 5, blue);
      wing(10, 5, 6, 5, blue);
      ctx.globalAlpha = fade * (0.78 + 0.22 * pulse);
      for (let i = split ? 2 : 0; i < 4; i++) {
        const u = 3 + i * 3, down = 1 + i * (i + 1) / 2;
        wing(u, down, 3, 2, dark); wing(u, down, 3, 1, blue);
        wing(u + 2, down + 1, 1, i + 1, pale);
        if (shine >= u && shine < u + 3) wing(shine, down - 1, 1, 3, '#f8ffff');
      }
      wing(14, 11, 1, 3, blue);
    }
    if (!split) {
      lay(-3, high, 7, 3, dark); lay(-1, high + 2, 3, 7, dark);
      lay(-2, high, 5, 3, blue); lay(-1, high + 1, 3, 5, blue);
      lay(-1, high - 1, 3, 1, pale); lay(0, high, 1, 3, '#f8ffff');
    }
  }
  if (fire) {
    // Two fires licking up from the boots. The sparks cool as they rise.
    for (const d of [-1, 1]) {
      const phase = T * 12 + d * 1.7, h = Math.round(6 + Math.sin(phase) * 2);
      ctx.globalAlpha = fade * (0.24 + pulse * 0.18);
      lay(d * 9 - 4, 4, 9, 5, '#ff8526');
      ctx.globalAlpha = fade * 0.95;
      for (const u of [6, 10]) {
        const root = d * u;
        if (root - 3 >= left && root + 3 < right) flameAt(ctx, x + root, y, u === 6 ? 4 : h, Math.sin(phase + u));
      }
      for (let i = 0; i < 3; i++) {
        const t = (T * 1.25 + i / 3 + d * 0.1 + 1) % 1;
        ctx.globalAlpha = fade * (1 - t * t);
        lay(d * (10 + Math.round(2 * Math.sin(phase + i))), 6 + Math.round(t * 16), 1, 2, t < 0.4 ? '#ffe27a' : '#e64618');
      }
    }
  }
  if (quick) {
    // Three swept feathers stream behind him. Each one dwindles to a gold fleck.
    const d = -f.facing;
    for (let i = 0; i < 3; i++) {
      const t = (T * 1.55 + i / 3) % 1, start = 9 + Math.round(t * 9), up = Math.round(f.tall * 0.31) + i * 4 + Math.round(t * 3);
      const w = 4 + Math.round(7 * (1 - t)), tail = start + w;
      ctx.globalAlpha = fade * (1 - t * t) * Math.min(1, (t + 0.08) * 5);
      lay(d > 0 ? start : 1 - tail, up, w, 2, '#74411c');
      lay(d > 0 ? start : 1 - tail, up, w, 1, '#ffe27a');
      lay(d > 0 ? start : -start - 2, up, 3, 1, '#fff9cf');
      lay(d > 0 ? start + 2 : -start - 4, up + 1, 3, 1, '#fff9cf');
      lay(d > 0 ? tail - 2 : -tail, up + 1, 3, 1, '#ffe27a');
      lay(d * (tail + 2), up + 2, 1, 1, '#fff9cf');
    }
  }
}
// The signs that stay with a fighter. They move by the clock of the bout, so they too are still in a held picture.
function drawAuras(ctx, B, T) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  for (const f of B.fighters) {
    if (out(f) || !(f.buff || f.bleed > 0 || f.open > 0 || f.stun > 0.35 || f.weakT > 0 || f.charge >= 100)) continue;
    const move = poseOf(f), beast = f.g && f.g.beast && BEAST_ART[f.g.cls];
    const z = beast ? 1 : f.tall / MAN_TALL, d = f.facing * (move ? move.flip : 1);
    const x = Math.round(f.x * 2 + (move ? move.ox * z : 0)), ground = Math.round(f.y * 2 + (move ? move.oy * z : 0));
    const y = ground - (move ? Math.round(move.lift * z) : 0);
    if (f.buff && f.buff.t > 0) buffLight(ctx, B, f, x, y, T);
    if (f.bleed > 0) {
      // A bead gathers at the wound, stretches as it drops, then breaks on the sand.
      const ox = x - d * (beast ? beast.back + 2 : 4), cut = y - (beast ? beast.lh + beast.bh - 4 : Math.round(22 * z));
      ctx.globalAlpha = 0.95;
      for (let i = 0; i < 2; i++) {
        const k = (T * 1.4 + i * 0.5) % 1, fall = clamp((k - 0.2) / 0.6, 0, 1);
        const dx = ox + d * (i * 3 - Math.round(fall * 3)), dy = cut + Math.round((ground - cut) * fall * fall);
        if (k < 0.8) {
          R(dx, dy - 2 - Math.round(fall * 3), 1, 3 + Math.round(fall * 3), '#9e2119');
          R(dx - 1, dy - 1, 3, 2, '#66151b'); R(dx, dy - 1, 1, 1, '#ff7656');
        } else {
          const spread = Math.round(15 * (k - 0.8));
          R(dx - 2, ground, 5, 1, '#76141a'); R(dx - spread, ground - 2, 1, 1, '#ce3526'); R(dx + spread, ground - 1, 1, 1, '#ad221c');
        }
      }
    }
    if (f.open > 0) {
      // The same four notches the opening blow closed on him, with a pulse along the inside.
      let show = Math.min(1, f.open * 3);
      for (const v of B.vfx || []) if (v.k === 'mark' && v.f === f) show = Math.min(show, Math.max(0, 2 * v.t / v.dur - 1));
      const cy = y - (f.tall >> 1), pulse = 0.5 + 0.5 * Math.sin(T * 9);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const u = x + sx * 11, v = cy + sy * 11, a = u - (sx > 0 ? 5 : 0), b = v - (sy > 0 ? 5 : 0);
        ctx.globalAlpha = show * (0.58 + 0.4 * pulse);
        R(a, v + sy, 6, 1, '#812519'); R(u + sx, b, 1, 6, '#812519');
        R(a, v, 6, 1, '#ff6a3a'); R(u, b, 1, 6, '#ff6a3a');
        R(u - sx, v - sy, 1, 1, '#ffcf78');
      }
    }
    if (f.stun > 0.35) {
      // The far stars are small and amber. The near ones catch a white light at their centres.
      const crown = Math.ceil(f.y * 2 - hudTall(f)) + 4;
      ctx.globalAlpha = Math.min(1, (f.stun - 0.35) * 6);
      for (let i = 0; i < 3; i++) {
        const an = T * 6 + i * 2.094, near = Math.sin(an) >= 0, u = x + Math.cos(an) * 11, v = crown + Math.sin(an) * 2;
        R(u - 2, v, 5, 1, '#8d4c1d'); R(u, v - 2, 1, 5, '#8d4c1d');
        if (near) { R(u - 1, v - 1, 3, 3, '#eb9825'); R(u - 3, v, 7, 1, '#ffe27a'); R(u, v - 3, 1, 7, '#ffe27a'); }
        else { R(u - 1, v, 3, 1, '#ffc14f'); R(u, v - 1, 1, 3, '#ffc14f'); }
        R(u, v, 1, 1, '#ffffff');
      }
    }
    if (f.weakT > 0) {
      // Strength draining away on either side of him.
      for (const side of [-1, 1]) {
        const t = (T * 1.1 + (side > 0 ? 0.5 : 0)) % 1;
        const reach = beast ? (side === d ? beastFore(beast) : beastAft(beast)) + 3 : 15;
        const u = x + side * reach, v = y - Math.round(f.tall * (0.61 - t * 0.3));
        ctx.globalAlpha = Math.min(1, f.weakT * 3) * (0.45 + 0.55 * Math.sin(t * Math.PI));
        R(u - 2, v, 5, 2, '#514144'); R(u - 1, v + 2, 3, 1, '#514144');
        R(u - 2, v, 2, 1, '#e2d5af'); R(u + 1, v, 2, 1, '#e2d5af'); R(u, v + 1, 1, 1, '#fff1c8');
        R(u - 1, v - 2, 3, 1, '#514144'); R(u, v - 4, 1, 4, '#e2d5af');
      }
    }
    if (f.charge >= 100) {
      // The two ends of the bar light up towards a gold lozenge at his feet.
      const pulse = 0.5 + 0.5 * Math.sin(T * 8), gleam = 11 - Math.round(T * 11 % 8);
      ctx.globalAlpha = 0.65 + 0.35 * pulse;
      R(x - 10, ground + 3, 21, 2, '#77401d'); R(x - 8, ground + 5, 17, 1, '#77401d');
      R(x - 10, ground + 3, 21, 1, '#ffd24a'); R(x - 7, ground + 4, 15, 1, '#dfa02b');
      for (const side of [-1, 1]) R(x + side * gleam - 1, ground + 3, 3, 1, '#fff7bc');
      R(x - 2, ground + 3, 5, 3, '#90531a'); R(x - 1, ground + 2, 3, 5, '#90531a');
      R(x - 1, ground + 3, 3, 3, '#ffd24a'); R(x, ground + 2, 1, 5, '#fff4ad');
    }
  }
  ctx.globalAlpha = 1;
}

// The light on the steps and through the open rim. The shafts travel across the stands
// with the sun and vanish as the sky clouds over. Never put them over the fighters.
function arenaLight(ctx, B, sky, over, dusk) {
  // The sky shifts slowly. Repaint the light at the resolution of the scenery
  // when the sun reaches another pixel or the cloud cover changes.
  const sun = dusk ? 322 : sky && sky.sun ? Math.round(214 + (sky.sun[0] - 295) * 0.48) : null;
  const light = sun === null ? 0 : Math.round(64 * clamp(1 - over * 1.3, 0, 1) * (dusk ? 0.65 : clamp(1 - sky.night * 3, 0, 1))) / 64;
  const rays = B._rays || (B._rays = Object.assign(document.createElement('canvas'), { width: 428, height: 150 }));
  if (rays.sun !== sun || rays.light !== light) {
    rays.sun = sun; rays.light = light;
    const g = rays.getContext('2d'); g.clearRect(0, 0, 428, 150);
    arenaRays(g, sun, light);
  }
  ctx.drawImage(rays, 0, 0);
}
function arenaRays(ctx, x, light) {
  const shade = ctx.createLinearGradient(0, 0, 0, 86);
  shade.addColorStop(0, '#170e16b0'); shade.addColorStop(0.6, '#29141b70'); shade.addColorStop(1, '#723b2612');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, 428, 86);
  if (!light) return;
  const slope = (x - 214) * 1.45;
  ctx.save(); ctx.globalAlpha = light; ctx.globalCompositeOperation = 'screen';
  const glow = ctx.createRadialGradient(x, 6, 0, x, 6, 138);
  glow.addColorStop(0, '#ffb4419c'); glow.addColorStop(1, '#ffad3d00');
  ctx.fillStyle = glow; ctx.fillRect(x - 138, 0, 276, 148);
  const rays = ctx.createLinearGradient(0, 0, 0, 150);
  rays.addColorStop(0, '#ffd67d30'); rays.addColorStop(1, '#ffd67d00');
  ctx.fillStyle = rays; ctx.beginPath();
  for (const [offset, width] of [[-55, 4], [-47, 11], [-32, 2], [-16, 26], [14, 6], [27, 2], [38, 13], [65, 6]]) {
    const a = x + offset, b = a - slope + offset * 0.45;
    ctx.moveTo(a, 0); ctx.lineTo(a + width, 0); ctx.lineTo(b + width * 1.5, 150); ctx.lineTo(b, 150); ctx.closePath();
  }
  ctx.fill(); ctx.restore();
}

// Follow the last few dots of the flight backwards. A falling drop has its tail above it.
// The gold sparks struck from a guard cool to amber. Dust and chips keep their own colours.
function impactParticles(ctx, B) {
  for (const p of B.parts) {
    const x = Math.round(p.x * 2), y = Math.round((p.y - p.h) * 2), size = p.s || 2;
    if (p.spark && !p.spray && p.col !== '#ffe9a0') {
      ctx.fillStyle = p.col; ctx.fillRect(x, y, size, size);
      continue;
    }
    const speed = Math.max(Math.abs(p.vx), Math.abs(p.vh)), foot = Math.round(p.y * 2);
    const length = Math.round(speed * (p.spray ? 0.09 : p.drip ? 0.045 : 0.065));
    const tail = p.spark ? '#ad501b' : '#70131a', warm = p.spark ? '#ffb439' : '#a5221a';
    for (let i = length; i > 0; i--) {
      // In t seconds the drop falls 80 t squared, twice that in the dots of the picture.
      const t = i / (2 * speed), u = x - Math.sign(p.vx) * Math.round(2 * Math.abs(p.vx) * t), v = y + Math.round((2 * p.vh + 160 * t) * t);
      if (v > foot) continue;
      const wide = size === 3 && i <= length / 2 && v < foot;
      ctx.fillStyle = i > length / 2 ? tail : warm;
      ctx.fillRect(wide && p.vx > 0 ? u - 1 : u, v, wide ? 2 : 1, wide ? 2 : 1);
    }
    if (p.spark) {
      ctx.fillStyle = p.col; ctx.fillRect(x, y, 1, 1);
      if (size > 1) {
        ctx.fillStyle = '#fff9d4'; ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillStyle = '#ffcf59'; ctx.fillRect(x, y - 1, 1, 1);
      }
    } else if (size === 1) {
      ctx.fillStyle = p.col; ctx.fillRect(x, y, 1, 1);
    } else {
      // A heavy bead has a dark lower lip and a point of light on its round side.
      const left = p.vx < 0 ? x - 1 : x;
      ctx.fillStyle = tail; ctx.fillRect(size === 2 ? x : left, y, size - 1, 2);
      ctx.fillStyle = p.col; ctx.fillRect(size === 3 || p.vx > 0 ? x - 1 : x, y, size, 1);
      if (size === 3) ctx.fillRect(left, y - 1, 2, 1);
      ctx.fillStyle = '#ff8166'; ctx.fillRect(x, y - 1, 1, 1);
    }
  }
}

function drawBattle(ctx, B) {
  const T = B.clock;
  // Keep the actual height on the glass with the fighter, just as the camera
  // keeps its view. Marks and warnings read it even between painted frames.
  for (const f of B.fighters) if (!f.g.beast) f.tall = MAN_TALL * arenaScale(B, f);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1a1210'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const K = ctx.canvas.width / 1280;          // how many canvas pixels to one of the arena's own (see fitScenes in main.js)
  const shot = B.kill || B.fatal ? fatalFrame(B) : null;
  // The kick runs down with the blow. Painting the same instant twice must not move the field.
  const kick = B.shake > 0.2 ? Math.min(3, B.shake) : 0;
  const shx = shot ? shot.kick * 15 * shot.dir : Math.round(Math.sin(kick * 5) * kick * SCALE);
  const shy = shot ? -Math.abs(shot.kick) * 10 + Math.sin(shot.slam * 2 * Math.PI) * (1 - shot.slam) * 13 : Math.round(Math.cos(kick * 6) * kick * 2);

  // The camera. While they fight it follows them: it frames the men still standing, coming closer when they are
  // bunched and drawing back when they spread, in a few fixed steps so that the picture is not forever creeping. It
  // closes on the man the fight has stopped for, hard on the blow that ends it, gives a little at a heavy blow, and
  // stands back for the verdict and the reckoning.
  let cam = B.cam || (B.cam = { z: 1, x: 214, y: 120, lv: 1, t: performance.now() });
  const now = performance.now(), cdt = B.paused ? 0 : clamp((now - cam.t) / 1000, 0, 0.1);
  cam.t = now;
  // (answering: an ability is coming at the player's man, and the moment is being held for his dome. The picture does
  // not move for it as it does for a blow: the man with the ability may be a long way off.)
  const answering = B.moment && B.moment.cast && !out(B.moment.d) && !out(B.moment.cast.f) ? B.moment : null, finish = B.over && B.finish && B.outro < 0.55;
  let want = finish ? 1.5 : 1, slow = false;
  const focus = finish ? B.finish : null, near = B.intro <= 0 && !B.over ? B.moment || B.momentWas : null;
  let field;
  if (focus) {
    // Follow the fall in slow motion, keeping the one who dealt the blow in the picture if he is near.
    const fall = clamp(B.slowmo / 0.8, 0, 1), a = B.lastDown && B.lastDown.downedBy, pair = a && !out(a) && Math.hypot(a.x - focus.x, a.y - focus.y) < 40;
    cam.tx = pair ? focus.x + a.x : focus.x * 2;
    cam.ty = (pair ? focus.y + a.y : focus.y * 2) - 16 - 6 * fall;
    want += 0.18 * fall;
    cam.lv = 1;
  } else if (near && !near.cast) { const a = near.blows[0].f, d = near.d; want = near.mine ? MOMENT_ZOOM : Math.max(cam.lv, MOMENT_ZOOM_OWN); cam.tx = a.x + d.x; cam.ty = a.y + d.y - 16; }      // a blow held for its answer (the moment): the two men, close
  else if (B.intro <= 0 && !B.over) {
    const live = B.fighters.filter(f => !out(f));
    if (live.length) {
      let x0 = 428, x1 = 0, y0 = 240, y1 = 0, top = 240;
      for (const f of live) {
        const x = f.x * 2, y = f.y * 2, p = f.pose && poseOf(f);
        x0 = Math.min(x0, x, x + (p ? p.ox : 0)); x1 = Math.max(x1, x, x + (p ? p.ox : 0));
        y0 = Math.min(y0, y, y + (p ? p.oy : 0)); y1 = Math.max(y1, y, y + (p ? p.oy : 0));
        top = Math.min(top, y - hudTall(f) - 12, y - f.tall + (p ? p.oy - p.lift : 0));
      }
      // The weapons, the bars and a little ground under the feet have to fit even on the first frame after a rush.
      field = { left: Math.max(0, x0 - 24), right: Math.min(428, x1 + 24), top: Math.max(0, top - 28), bottom: Math.min(240, y1 + 12) };
      const fit = Math.min(428 / (x1 - x0 + 170), 240 / (y1 - y0 + 124));
      let best = 1; for (const l of [1, 1.12, 1.25]) if (fit >= l * (l > cam.lv ? 1.08 : 1)) best = l;      // it takes a little more room to go closer than to stay close
      if (x1 - x0 < (cam.lv > 1.25 ? 98 : 78) && y1 - y0 < (cam.lv > 1.25 ? 50 : 39)) best = 1.32;
      cam.lv = best; want = best; slow = true;
      cam.tx = (x0 + x1) / 2; cam.ty = (y0 + y1) / 2 - 24;
    }
  } else cam.lv = 1;
  if (cam.z === 1 && cam.tx != null) { cam.x = cam.tx; cam.y = cam.ty; }
  const ck = 1 - Math.pow(near && !focus ? 0.00002 : slow ? 0.1 : 0.004, cdt);
  cam.z += (want - cam.z) * ck; if (Math.abs(cam.z - want) < 0.004) cam.z = want;
  if (cam.tx != null) { cam.x += (cam.tx - cam.x) * ck; cam.y += (cam.ty - cam.y) * ck; }
  // Let the ordinary camera follow the field underneath. A skipped or finished close-up returns to it.
  const w = shot ? shot.weight : 0, CW = 1280, CH = 720;
  if (shot) cam = {
    x: cam.x + (shot.focusX - cam.x) * w,
    y: cam.y + (shot.focusY - cam.y) * w,
    z: cam.z + (2.9 + 0.4 * shot.impact - 0.24 * shot.sink - cam.z) * w,
  };
  // Leave room for recoil without showing the blank outside the arena. Ease in, but pull back at once if
  // somebody would be lost off the edge while the view was following the others.
  let cz = cam.z + (shot || finish ? 0 : Math.min(0.05, Math.max(kick * 0.01, B.flashT * 0.45)));
  if (field && !shot) {
    const room = Math.max(1, Math.min(CW / (FINE * (field.right - field.left)), 240 / (field.bottom - field.top)));
    cz = Math.min(cz, room < 1.01 ? 1 : room);
    cam.z = Math.min(cam.z, cz);
  }
  // While the fight waits on a choice of fighter or ability, the choices lie across the foot
  // of the picture. The view is lifted by as much of the picture as they cover, so that every man stands clear above
  // them, even one at the near edge of the sand; and it comes down again as they are put away.
  let under = 0;
  if ((B.take || B.pick) && typeof document !== 'undefined') { const pk = document.getElementById('arenaPick'), cr = ctx.canvas.getBoundingClientRect(); if (pk && !pk.hidden && cr.height) under = clamp((cr.bottom - pk.getBoundingClientRect().top) / cr.height, 0, 0.6) * CH; }
  const tray = B.pick ? under : 0;
  if (B.pick) under = 0;
  B.under = (B.under || 0) + (under - (B.under || 0)) * (1 - Math.pow(0.002, cdt)); if (B.under < 0.5 && !under) B.under = 0;
  const uu = B.under;
  let cox = cz === 1 ? 0 : clamp(CW / 2 - cam.x * FINE * cz + shx, CW - 428 * FINE * cz, 0);
  let coy = cz === 1 && !uu ? 0 : clamp((CH - uu) / 2 - cam.y * FINE * cz + shy, CH - 240 * FINE * cz - uu, 0);
  if (field && !shot && cz > 1 && !uu) {
    cox = clamp(cox, -field.left * FINE * cz, CW - field.right * FINE * cz);
    coy = clamp(coy, -field.top * FINE * cz, CH - field.bottom * FINE * cz);
  }
  // A high pair may already be clear of the tray. Only lift them if their feet would be covered.
  let lift = 0;
  if (tray) {
    const feet = Math.max(B.pick.y, B.pick.target ? B.pick.target.y : B.pick.y) * WORLD * cz;
    lift = clamp(feet + coy + 20 - (CH - tray), 0, tray);
  }
  B.trayLift = (B.trayLift || 0) + (lift - (B.trayLift || 0)) * (1 - Math.pow(0.002, cdt));
  if (B.trayLift < 0.5 && !lift) B.trayLift = 0;
  const oy = coy - B.trayLift;
  B.view = { z: cz, ox: cox, oy };       // for whatever needs to find a man on the screen, or the mouse on the sand
  const view = unit => ctx.setTransform(unit * cz * K, 0, 0, unit * cz * K, cox * K, oy * K);

  // ---- sprite-pixel layer: backdrop, crowd, blood, fighters ----
  view(FINE);
  if (!B.dressed && typeof showDress === 'function') showDress(B);      // the crowd, for the weather of the day: before it is painted into its seats (show.js)
  if (!B._bg) B._bg = renderBackdrop(B);
  ctx.drawImage(B._bg, 0, 0);
  const dusk = B.light === 'dusk';
  // The arena keeps the hour, by the same sky as the yard (yardSky): what there is of the sky over the smaller
  // arenas, the shade of the wall on the sand, the men's shadows, and after dark the torches. (hr: that sky, how much
  // cloud is over it, and how low the sun is, 0 at noon to 1 at the rim. Not for a bout to the death, which has a
  // light of its own, nor out in the province, which has its own sky.)
  const hr = !dusk && !B.wild && typeof yardSky === 'function' && typeof sceneClock === 'function' ? yardSky(sceneClock()) : null;
  const hrOv = hr && typeof yardWeather === 'function' ? Math.min(1, yardWeather(sceneClock()).over || 0) : 0, hrLow = hr && hr.sun ? clamp((hr.sun[1] - 12) / 58, 0, 1) : 0, hrUp = hr && hr.up !== undefined ? hr.up : 1;
  // The great arenas light their braziers even by day. The flames shine further after dark.
  const lit = dusk ? 1 : hr ? clamp((hr.night - 0.45) / 0.4, 0, 1) : 0;
  const brazier = !B.wild && B.theme.banners ? Math.max(lit, 0.48) : lit;
  if (hr && B._rim) {      // the sky over the rim: blue, or red at either end of the day, or grey, or dark with a few stars
    const grey = mixHex('#8d98a3', '#1a2030', hr.night);
    for (let y = 0; y < 10; y += 2) { ctx.fillStyle = mixHex(mixHex(hr.bands[0], hr.bands[1], y / 8), grey, hrOv * 0.8); ctx.fillRect(0, y, 428, 2); }
    const st = clamp((hr.night - 0.5) * 2, 0, 1) * (1 - hrOv);
    if (st > 0.05) for (let q = 0; q < 16; q++) { ctx.fillStyle = `rgba(240,240,255,${(st * (0.45 + 0.45 * wildHash(q, 3, 1671)) * (Math.sin(T * (1.1 + q % 3) + q * 2.4) > -0.8 ? 1 : 0.4)).toFixed(3)})`; ctx.fillRect(Math.floor(wildHash(q, 1, 1671) * 428), Math.floor(wildHash(q, 2, 1671) * 8), 1, 1); }
    ctx.drawImage(B._rim, 0, 0);
  }
  // A bout to the death keeps its own light, but not its own weather: it rains or snows on it as on anything else
  // that day (wxF: the weather, for every kind of fight), and under cloud the red goes out of its evening sky.
  const wxF = !B.calm && typeof yardWeather === 'function' && typeof sceneClock === 'function' ? yardWeather(sceneClock()) : null, duskOv = dusk && wxF ? Math.min(1, wxF.over || 0) : 0;
  if (duskOv > 0.02 && B._rim) {
    ctx.globalAlpha = duskOv * 0.9; for (let y = 0; y < 10; y += 2) { ctx.fillStyle = shade('#8f8790', 0.9 + y / 60); ctx.fillRect(0, y, 428, 2); } ctx.globalAlpha = 1;
    ctx.drawImage(B._rim, 0, 0);
  }
  if (B.wild) {
    const wx = typeof yardWeather === 'function' && typeof sceneClock === 'function' ? yardWeather(sceneClock()) : null, ov = wx ? Math.min(1, wx.over || 0) : 0;
    // Out in the province the clouds go over: slowly, faster in a wind, each at a pace of its own, off one side of
    // the picture and in again at the other; behind the hills and whatever stands in front of them (B._land).
    if (B._clouds && B._land && ov < 0.98 && typeof cloudRows === 'function') {
      const tc = typeof sceneClock === 'function' ? sceneClock() : T, [body, top, under] = B._cloudCol;
      B._drift = (B._drift || 0) + clamp(tc - (B._driftT === undefined ? tc : B._driftT), 0, 0.25) * (1.6 + 7 * (wx ? wx.gust || 0 : 0)); B._driftT = tc;
      const cols = [top, body, under, under], sunX = B._sun ? B._sun[0] : null;      // (each lit from the side the sun is on, and from overhead when it is under it)
      for (const c of B._clouds) { const cx = Math.round((c.x + B._drift * c.sp) % 548) - 60; for (const q of cloudRows(c.seed, c.w, c.r, sunX === null ? 0 : sunX > cx + 60 ? 1 : sunX < cx - 60 ? -1 : 0, 0)) { ctx.fillStyle = cols[q[3]]; ctx.fillRect(cx + q[0], c.y + q[1], q[2], 1); } }
      ctx.drawImage(B._land, 0, 0);
    }
    if (B._dull && ov > 0.02) { ctx.globalAlpha = ov; ctx.drawImage(B._dull, 0, 0); ctx.globalAlpha = 1; }      // and the sky as it is under cloud (see the end of renderWild)
    if (typeof showSway === 'function') showSway(ctx, B, T);      // and the trees, the bushes and the grass in the wind (show.js)
  }
  if (uu > 0 && !B.wild) { ctx.fillStyle = shade(B.theme.sand, 0.95); ctx.fillRect(0, 240, 428, Math.ceil(uu / (FINE * cz)) + 2); }      // more sand below the sand, for the little of it that shows either side of the choices
  // snow lying, where snow would lie (renderArenaSnow, or out in the province renderWildSnow): under the crowd's banners, the blood and the men
  const lying = !B.calm && typeof yardWeather === 'function' && typeof sceneClock === 'function' ? Math.min(1, (yardWeather(sceneClock()).white || 0) * 1.5) : 0;
  // (The sheet is kept twice: as it fell, B._snow0, and as the men have left it, B._snow, which is the one that is
  // shown. Their feet mark it and wear it through, and falling snow fills it again: see the snow in show.js.)
  B.lying = lying;
  B.wet = wxF ? Math.min(1, Math.max(wxF.wet || 0, wxF.rain || 0)) : 0;      // (how wet the ground is, for what feet raise from it: fightDust)
  if (lying > 0.03) { if (!B._snow) { B._snow0 = B.wild ? renderWildSnow(B) : renderArenaSnow(B); B._snow = Object.assign(document.createElement('canvas'), { width: 428, height: 240 }); B._snow.getContext('2d').drawImage(B._snow0, 0, 0); B._wear = new Float32Array(54 * 60); } ctx.globalAlpha = lying; ctx.drawImage(B._snow, 0, 0); if (uu > 0 && !B.wild) { ctx.fillStyle = '#eef3f9'; ctx.fillRect(0, 240, 428, Math.ceil(uu / (FINE * cz)) + 2); } ctx.globalAlpha = 1; }
  // Wet ground, where it is raining or has rained (showWet, in show.js): pools that hold the sky, which is the
  // colour the hour and the cloud make it over this fight, and after dark the torches lying long on the wet.
  // And what the air over it is doing, for whatever the wind moves and whatever goes over the ground (the wind and
  // the air, in show.js): the day's wind and cloud, how dark it is, whether there is a sun to throw a cloud's
  // shadow, and how early in the day it is, from 1 at sunrise to nothing by the middle of the morning.
  const pv = B.wild && typeof provSky === 'function' && typeof G !== 'undefined' && G && G.field ? provSky() : null;
  { const s = dusk ? null : hr || pv; B.air = { gust: wxF ? wxF.gust || 0 : 0, over: wxF ? Math.min(1, wxF.over || 0) : 0, rain: wxF ? wxF.rain || 0 : 0, night: s ? s.night : 0, sun: dusk || !!(s && s.sun), early: s && s.sun ? clamp((200 - s.sun[0]) / 160, 0, 1) : 0 }; }
  if (wxF && (wxF.wet > 0 || wxF.rain > 0) && typeof showWet === 'function' && typeof mixHex === 'function') {
    const over = Math.min(1, wxF.over || 0);
    const up = dusk ? ['#e59a66', 0] : hr ? [hr.bands[1], hr.night] : pv ? [pv.bands[1], pv.night] : ['#a9cfdc', 0];
    showWet(ctx, B, T, wxF, { sky: mixHex(up[0], mixHex('#8d98a3', '#1a2030', up[1]), over * 0.8), night: up[1], lit: brazier, lying });
  }
  showBack(ctx, B, T);        // the crowd, the editor, banners, blood and litter on the sand, heat haze (show.js)
  if (!B.wild) arenaLight(ctx, B, hr, dusk ? duskOv : hrOv, dusk);
  // The wall's shade across the near sand, by day: further out the lower the sun is, faint under cloud, and after
  // dark only the little there is from the moon. It lies on whatever is on the sand there, and on snow it is blue.
  if (hr) {
    const d = 20 + hrLow * 12 * hrUp, a = (hr.sun ? 0.13 + 0.21 * hrUp : 0.13) * (1 - hrOv * 0.75) * (1 - lying * 0.45), col = lying > 0.5 ? '36,52,92' : '50,28,8';
    for (let i = 0; i < 5; i++) { const y0 = Math.round(i * d / 5), y1 = Math.round((i + 1) * d / 5); ctx.fillStyle = `rgba(${col},${(a * (1 - i / 5)).toFixed(3)})`; ctx.fillRect(0, 86 + y0, 428, y1 - y0); }
  }
  // A bout to the death has the long shade of its low sun, well out over the sand: and that too is faint under
  // cloud, lies on whatever is on the sand, and is blue on snow.
  else if (dusk && typeof yardSky === 'function') {
    const a = 0.34 * (1 - duskOv * 0.75) * (1 - lying * 0.45), col = lying > 0.5 ? '36,52,92' : '50,28,8';
    for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgba(${col},${(a * (1 - i / 9)).toFixed(3)})`; ctx.fillRect(0, 86 + i * 4, 428, 4); }
  }

  let shadow = dusk ? { len: Math.round(16 * (1 - duskOv * 0.85)), a: +(0.3 * (1 - duskOv * 0.5)).toFixed(3), sil: true } : { len: 5, a: 0.22, sil: true };      // (the long shadows of a low sun, unless cloud has it)
  // In the arena, by day, a shadow keeps the hour as the shadows in the yard do, by the same sky (yardSky): thrown
  // to the right through the morning and to the left once the sun has crossed, longer as it gets low; under cloud
  // only what is dark under a man's feet; and by night, when a bout is fought so late, the little the moon throws.
  // (A bout to the death has its own light, of the sun going down and the torches: the long shadow above.)
  if (!dusk && !B.wild && typeof yardSky === 'function' && typeof sceneClock === 'function') {
    const sky = yardSky(sceneClock()), ov = typeof yardWeather === 'function' ? Math.min(1, yardWeather(sceneClock()).over || 0) : 0, low = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0;
    const up = sky.up === undefined ? 1 : sky.up;       // how far the sun has come over the land: its shadows grow out of the night's and sink back into them
    shadow = { len: sky.sun ? Math.round(1 + ((2 + low * 12) * (1 - ov * 0.85) - 1) * up) : 1, a: +((sky.sun ? 0.16 + (0.06 + low * 0.06) * up : 0.16) * (1 - ov * 0.5)).toFixed(3), dir: (sky.sun || sky.moon || [0])[0] > 295 ? -1 : 1, cast: true, sil: true };
  }
  // Out in the province a shadow is thrown from the sun, wherever in the sky the hour has put it (B._sun: see
  // renderWild): away to the right while it is on the left and to the left once it has crossed, long when it is low
  // and short at noon; and under cloud there is hardly one to throw, only what is dark under a man's feet.
  if (!B.wild && hr && hr.sun) shadow.a *= 1.4;
  if (B.wild && B._sun !== undefined) {
    const ov = typeof yardWeather === 'function' && typeof sceneClock === 'function' ? Math.min(1, yardWeather(sceneClock()).over || 0) : 0, low = B._sun ? B._sun[3] : 0;
    shadow = { len: B._sun ? Math.round((2 + low * 18) * (1 - ov * 0.85)) : 0, a: +((B._sun ? 0.22 + low * 0.08 : 0.16) * (1 - ov * 0.5)).toFixed(3), dir: B._sun && B._sun[0] > 214 ? -1 : 1, cast: true, sil: true };
  }
  // The light on the men (sprLight). From the sun, on the side their shadows are thrown away from: low and strong
  // toward either end of the day and in the red of a bout to the death, more from overhead at noon, and hardly any
  // under cloud. After dark a little from the moon, cold; and from each torch on the wall, warm, on whoever is near
  // enough, so that a man between two has an edge of fire down either side. A camp out in the province has its fire.
  const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join(','), FIRE = '255,168,84';
  let sunL = null;
  if (typeof mixHex === 'function') {
    const from = -(shadow.dir || 1);
    if (dusk) sunL = { dir: -1, a: 0.65 * (1 - duskOv * 0.85), col: '255,196,120', top: 0.08 };
    else if (hr) sunL = hr.sun ? { dir: from, a: (0.22 + 0.4 * hrLow) * (1 - hrOv * 0.85) * hrUp, col: rgbOf(mixHex(hr.sunCol, '#ffffff', 0.45)), top: 0.24 * (1 - hrLow) * (1 - hrOv * 0.7) * hrUp } : { dir: from, a: 0.24 * (1 - hrOv) * hrUp, col: '186,204,255', top: 0.08 * (1 - hrOv) * hrUp };
    else if (B.wild && B._sun) { const ov = wxF ? Math.min(1, wxF.over || 0) : 0, low = B._sun[3]; sunL = { dir: from, a: (0.22 + 0.4 * low) * (1 - ov * 0.85), col: rgbOf(mixHex(B._sun[2], '#ffffff', 0.3)), top: 0.24 * (1 - low) * (1 - ov * 0.7) }; }
  }
  const lightOn = f => {
    let la = 0, lc = FIRE, ra = 0, rc = FIRE, ta = 0, tc = FIRE;
    if (sunL) { if (sunL.dir < 0) { la = sunL.a; lc = sunL.col; } else { ra = sunL.a; rc = sunL.col; } ta = sunL.top; tc = sunL.col; }
    const fire = (fx, fy, reach, k) => {      // a flame at fx, fy: by how near he is to it, on the side of him it is on
      const dx = fx - f.x * 2, a = k * clamp(1 - Math.hypot(dx, (fy - f.y * 2) * 1.3) / reach, 0, 1); if (a < 0.04) return;
      if (dx < 0) { if (a > la) { la = a; lc = FIRE; } } else if (a > ra) { ra = a; rc = FIRE; }
      if (a * 0.5 > ta) { ta = a * 0.5; tc = FIRE; }
    };
    if (lit > 0 && !B.wild) for (const tx of ARENA_TORCHES) fire(tx + 1, 70, 190, lit);
    if (B.wild === 'camp') fire(WILD_CAMP.fire[0], WILD_CAMP.fire[1], 120, 0.5);
    return la < 0.04 && ra < 0.04 && ta < 0.04 ? null : { la, lc, ra, rc, ta, tc };
  };
  const flat = f => f.down && f.fallT <= 0;
  if (!shot) drawVfx(ctx, B, true);
  // The man the player is fighting as stands in a ring of gold.
  const me = !shot && B.me && !out(B.me) && B.intro <= 0 && !B.over ? B.me : null;
  if (me) {
    const mx = Math.round(me.x * 2), my = Math.round(me.y * 2) + 1;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,12,6,.5)'; ctx.beginPath(); ctx.ellipse(mx, my, 14, 5, 0, 0, 7); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(255,210,74,${(0.75 + 0.2 * Math.sin(T * 5)).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(mx, my, 14, 5, 0, 0, 7); ctx.stroke();
  }
  const sorted = shot ? B.fighters.filter(f => f !== shot.c.f && f !== shot.a) : B.fighters.slice();
  sorted.sort((a, b) => (flat(a) === flat(b) ? a.y - b.y : flat(a) ? -1 : 1));
  // What each man is doing, for the pose he is drawn in (sprPose): flags. And the men themselves, each in the pose
  // he has been carried to since the last frame (fightPoses): spr. (dark: for the pose alone, without the light on him.)
  const fighting = B.intro <= 0 && !B.over;
  const flags = (f, dark) => {
    const an = f.an, falling = f.fallT > FALL_LIE, wp = f.t0 ? clamp(1 - f.t / f.t0, 0, 1) : 1, t = f.target, ps = f.pose;
    const off = t && !out(t) && !out(f) ? Math.hypot(t.x - f.x, t.y - f.y) : 1e9;      // how far off his man is
    const art = ps && CAST_ART[f.g.cls];
    const way = guardWay(B, f), caught = way == null && f.guard > 0 && B.vfx.find(v => v.k === 'hit' && v.met && v.f === f);
    return {
      x: f.x * 2, y: f.y * 2, facing: f.facing, g: f.g, team: f.team, col: B.col[f.team], colD: B.colD[f.team], fine: FINE,
      moving: f.moving, walk: f.walk, clock: T + (an ? an.t0 : f.walk), atkAnim: f.atkAnim,
      ph: an ? an.ph : undefined, amp: an ? an.amp : undefined, beta: an ? an.beta : undefined, back: an ? an.back : false,      // (his stride, as fightPoses has counted it)
      windup: f.state === 'windup', windP: wp, swing: f.swingN | 0, swingK: f.swingK,
      atkU: f.g.beast ? undefined : clamp(f.atkAge / (f.atkRec || 0.4), 0, 1),
      engaged: fighting && off < f.reach * 2 + 12 ? 1 : 0,      // (standing to a man, and not far off him)
      // (gath: ready and waiting a few paces from his man, he has gathered, and is seen to have: gathered. Not where his
      // blow will be at the man the player fights as, since that one is made from the beginning.)
      gath: fighting && !f.g.beast && f.state === 'ready' && f.cd <= 0 && !(f.stun > 0) && (f === B.me || t !== B.me) ? clamp(-f.cd / (f.atkTime * GATHER), 0, 1) * clamp(1 - (off - f.reach * 1.3) / 10, 0, 1) : 0,
      abil: ps ? { k: ps.k, cast: art && art.moves[f.lastCast], u: clamp(1 - ps.t / ps.dur, 0, 1), dur: ps.dur, n: ps.n, more: !!f.combo, left: f.combo && f.combo.left, dir: ps.gx ? clamp(-ps.gx * f.facing, -1, 1) : 0 } : null,
      netOut: f.g.cls === 'retiarius' && netAway(B, f),
      recoil: clamp(-f.kx * f.facing / 40, -1, 1), shadow, light: dark ? null : lightOn(f),      // (thrown back he rocks back; carried forward, after his own blow or by one from behind, he goes with it)
      hit: f.hitT > 0 ? f.hitT / HIT_TIME : 0, hitD: f.hitD, hitW: f.hitW,
      slip: f.slipT > 0 ? f.slipT / SLIP_TIME * (f.slipD * f.facing > 0 ? -1 : 1) : 0, duck: f.slipT > 0 && !f.slipD, dazed: f.reel > 0 || f.stun > 0.3,
      guard: f.guard, guarding: way != null, guardWay: way, guardLift: caught && caught.up ? clamp((caught.up - 22) / 9, -1, 1) : 0, beat: f.beatT > 0 ? f.beatT / f.beat0 : 0,
      // (falling: his knees going and himself after them; then, for the last of it, flat and not yet still)
      flash: f.flash, down: f.down, falling, fallP: falling ? clamp(1 - (f.fallT - FALL_LIE) / ((f.fall0 || FALL_TIME) - FALL_LIE), 0, 1) : undefined, pitch: f.down && !falling && f.fallT > 0 && f.fall0 ? f.fallT / FALL_LIE : 0, settle: f.down && !falling && f.fallT > 0 && !f.fall0 ? f.fallT / FALL_LIE : 0,
      yielded: f.yielded, snare: f.snare, netAge: f.snare && f.netAt != null ? T - f.netAt : null, slash: f.slash,
      // (quick: his pose is itself on its way through something fast, and he is to be in it now and not presently)
      quick: !falling && ((f.state === 'windup' && wp > 0.66) || f.atkAge < 0.12 || f.flash > 0 || f.snapT > 0 || f.beatT > f.beat0 * 0.8 || way != null || f.guard > GUARD_JOLT - 0.1 || !!ps || f.slipT > SLIP_TIME * 0.8),
      cheer: (B.over && !out(f) && f.team === B.winner && B.slowmo <= 0) || f.flourish > 0 ? T + f.walk : 0,
      ...fightMarks(f),
    };
  };
  // (by the fight's own clock, which a hard blow holds: so the men hold with it)
  const adt = B.hitstop > 0 ? 0 : clamp(T - (B.animT === undefined ? T : B.animT), 0, 0.1); B.animT = T;
  fightPoses(B, f => flags(f, true), adt);
  const spr = f => { const o = flags(f); if (f.an) o.pose = f.an.pose; return o; };
  // In winter whoever is on his feet breathes a cloud, as the men in the yard do (sceneBreath, in yard.js), by the
  // fight's own clock: harder when he is at work, and hardest when he is badly hurt. A beast breathes from its muzzle.
  const cold = typeof sceneSeason === 'function' && typeof sceneBreath === 'function' && sceneSeason() === 3;
  // Where water is standing (showWet, in show.js), whoever is on his feet beside a pool is in it: himself turned
  // over from where his feet are, as much of him as the pool is wide and long enough to hold, faint, and never
  // quite still (the odd rows of the water and the even are a dot apart, by turns). It lies on the water, under
  // the men themselves. Nobody is in a pool that is not below his feet in the picture, nor a man who is down.
  if (B.show && B.show.wetF && B.show.pools && typeof poolHalf === 'function') {
    const k = B.show.wetF.k, none = { len: 0, a: 0 };
    for (const p of B.show.pools) {
      if (!(p.rx > 0)) continue;
      for (const f of sorted) {
        if (flat(f) || f.fallT > 0) continue;
        const P = poseOf(f), fx = f.x * 2 + (P ? P.ox : 0), gy = Math.round(f.y * 2 + (P ? P.oy : 0));      // (where he is, and the ground under him: a man in the air is as far below it in the water as he is above it)
        if (Math.abs(fx - p.x) > p.rx + 12 || p.y + p.ry <= gy || p.y - p.ry > gy + 40) continue;
        const o = Object.assign(spr(f), { x: fx, y: gy - (P ? P.lift : 0), facing: f.facing * (P ? P.flip : 1), shadow: none, light: null, flash: 0, plain: true });
        for (let half = 0; half < 2; half++) {
          let rows = 0;
          ctx.save(); ctx.beginPath();
          for (let yy = -p.ry; yy <= p.ry; yy++) { const y = p.y + yy; if (y <= gy || ((y + half) & 1)) continue; const hw = poolHalf(p, yy); if (hw > 0) { ctx.rect(p.x - hw, y, hw * 2, 1); rows++; } }
          if (rows) {
            ctx.clip(); ctx.globalAlpha = 0.42 * k;
            const wob = Math.sin(T * 2.6 + p.s + half * 3.1) > 0 ? 1 : 0;
            ctx.translate(half ? wob : -wob, 2 * gy); ctx.scale(1, -1);
            arenaFoot(ctx, B, f); drawSprite(ctx, o);
          }
          ctx.restore();
        }
      }
    }
  }
  const salute = B.over && !shot && B.outro >= 0.55 ? arenaResult(B) : 0;
  for (const f of sorted) {
    if (salute && (f === B.hero || Math.abs(f.x - 107) < 24)) continue;
    const o = spr(f);
    // Only his figure here tells the flare where the blow was met. A shadow or a reflection does not.
    if (f.an) o.meet = f.an.meet = f.guard > 0 ? {} : null;
    ctx.save(); arenaFoot(ctx, B, f);
    if (!B.wild && !f.down) {
      ctx.fillStyle = '#42170844'; ctx.beginPath(); ctx.ellipse(o.x - 1, o.y + 0.25, 10, 2.25, 0, 0, 2 * Math.PI); ctx.fill();
    }
    drawFighter(ctx, f, o);
    if (!cold || f.down || f.fallT > 0) { ctx.restore(); continue; }
    const P = poseOf(f), x = o.x + (P ? P.ox : 0), y = o.y + (P ? P.oy - P.lift : 0), d = o.facing * (P ? P.flip : 1), a = f.g.beast ? BEAST_ART[f.g.cls] : null;
    const rate = o.hurt >= 2 ? 0.85 : f.moving || f.atkAnim > 0 || o.windup ? 0.6 : 0.38;
    if (a) sceneBreath(ctx, x + d * (beastFore(a) + 1), y - a.lh - a.bh + a.hy + a.hh - 2, d, f.g.id * 37 + 11, rate, T);
    else { const q = o.pose; sceneBreath(ctx, x + d * (5 + (q ? q.px + q.lean * 1.1 + q.hx : 0)), y - 30 + (q ? q.py + q.bob + q.hy : f.yielded ? 8 : 0), d, f.g.id * 37 + 11, rate, T); }      // (his mouth: thirty pixels up as he stands, and wherever his pose has taken it)
    ctx.restore();
  }
  if (shot) {
    const shadeX = shot.focusX, shadeY = shot.focusY;
    const rim = ctx.createRadialGradient(shadeX, shadeY, 17, shadeX, shadeY, 82);
    rim.addColorStop(0, 'rgba(255,188,82,' + (0.23 * shot.burst) + ')');
    rim.addColorStop(0.46, 'rgba(55,20,8,' + (0.29 * w) + ')');
    rim.addColorStop(1, 'rgba(16,7,3,' + (0.81 * w) + ')');
    ctx.fillStyle = rim; ctx.fillRect(0, 0, 428, 240);
    fatalLight(ctx, shot);
    drawFatalPair(ctx, shot, spr);
  } else {
    drawVfx(ctx, B, false);
    drawAuras(ctx, B, T);
  }
  if (B.take) {                  // the fight is held: the sand dims, and the men the player may fight on as stand out
    ctx.fillStyle = 'rgba(8,5,2,.38)'; ctx.fillRect(0, 0, 428, 240 + (uu > 0 ? Math.ceil(uu / (FINE * cz)) + 2 : 0));
    for (const f of myMen(B)) {
      { ctx.strokeStyle = `rgba(255,210,74,${(0.6 + 0.3 * Math.sin(now / 160)).toFixed(2)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(f.x * 2, f.y * 2 + 1, 15, 5, 0, 0, 7); ctx.stroke(); }
      ctx.save(); arenaFoot(ctx, B, f); drawSprite(ctx, { ...spr(f), flash: 0 }); ctx.restore();
    }
  }
  if (!B.kill) impactParticles(ctx, B);
  drawNets(ctx, B);           // and a net, thrown
  if (salute) arenaSalute(ctx, B, T, salute);
  showFront(ctx, B, T);       // dust, things thrown from the stands
  if (!shot && !salute && typeof showNear === 'function') showNear(ctx, B, T, finish);

  // ---- light: the colour of the hour, torches, darkened edges, the flash of a telling blow ----
  // by day the arena takes the weather and a little of the hour from the same sky as the yard; a dusk bout has its own light
  if (!dusk && typeof yardSky === 'function') {
    const sky = B.wild && typeof provSky === 'function' && G && G.field ? provSky() : yardSky(sceneClock()), tint = sceneTint(sky, B.wild ? 0.6 : 0.3 + 0.35 * sky.night);      // a fight in the province is fought at the province's hour; and in the arena the dark comes down further than the colours of the day do, so that a bout fought after dark is fought by torchlight
    if (tint !== '#ffffff') { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint; ctx.fillRect(0, 0, 428, 240); ctx.globalCompositeOperation = 'source-over'; }
  }
  if (dusk) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = duskOv > 0.02 && typeof mixHex === 'function' ? mixHex('#f4b68c', '#b4acb4', duskOv * 0.8) : '#f4b68c'; ctx.fillRect(0, 0, 428, 240); ctx.fillStyle = 'rgba(70,60,110,.35)'; ctx.fillRect(0, 0, 428, 66); ctx.globalCompositeOperation = 'source-over'; }      // (the red of the low sun, greyer the more cloud there is over it)
  // The weather, on whatever kind of fight it is: the grey of cloud, the dark of wet ground, rain, the white of a
  // snowy day and snow coming down; and in an autumn storm the sky lights, as it does over the yard and the town
  // (sceneStorm, by the page's clock, so that a fight stopped for a choice is not left standing in the flash).
  if (wxF && typeof sceneRain === 'function') {
    const wx = wxF;
    if (wx.over > 0) { ctx.fillStyle = `rgba(40,45,60,${(0.1 * wx.over).toFixed(3)})`; ctx.fillRect(0, 0, 428, 240); }
    if (wx.wet > 0) { ctx.fillStyle = `rgba(70,45,20,${(0.14 * wx.wet).toFixed(3)})`; ctx.fillRect(0, 86, 428, 154); }
    sceneRain(ctx, 428, 240, T, wx.rain, 160, { gy: (B.wild ? 98 : 88) + 2, bottom: 236, part: 1 });      // (where it strikes: showWet, under the men)
    if (typeof sceneSnow === 'function') { sceneWhite(ctx, 428, 86, 154, wx.white * 0.16); sceneSnow(ctx, 428, 240, T, wx.snow, 110); }
    if (typeof sceneStorm === 'function') sceneStorm(ctx, 428, 240, sceneClock(), wx);
  }
  if (typeof showWetFire === 'function') showWetFire(ctx, B, T);      // the torches, or a camp's fire, lying on wet ground (show.js)
  for (const x of B.wild ? [] : ARENA_TORCHES) {      // the torches (brazier: how far they are alight)
    if (brazier > 0) {                    // brazier: a flame, a halo, and a pool of light on the sand below
      ctx.globalCompositeOperation = 'lighter';
      const k = (0.85 + Math.sin(T * 9 + x) * 0.15) * brazier;
      const glow = torchGlow();
      ctx.globalAlpha = Math.min(1, k); ctx.drawImage(glow.halo, x + 1 - 40, 66 - 30); ctx.drawImage(glow.pool, x + 1 - 76, 86 - 1);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      const blow = typeof showWind === 'function' ? showWind(B, x, 66, T) : 0;
      if (B.theme.banners) {
        ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(1, k);
        ctx.drawImage(glow.flame, x - 22 + Math.round(blow * 2), 41);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
      arenaFlame(ctx, x, T, blow, B.theme.banners);
      if (typeof shadeHeat === 'function') shadeHeat(ctx, x + 1, 68, 10, 30, brazier);      // (and the air over it swims: shade.js)
    } else { ctx.fillStyle = '#2a1c14'; ctx.fillRect(x - 1, 66, 4, 3); }
  }
  // And up in the stands, after dark, the lamps that some of them have brought (B.show.lamps): a point of flame
  // held up beside a face, and the little it lights; it goes up with him when he is on his feet.
  if (lit > 0 && !B.wild && B.show && B.show.lamps) {
    for (const p of B.show.lamps) {
      const lx = p.x + 4, ly = p.y - 8 - (p.stand > 0 ? 3 : 0), k = (0.8 + Math.sin(T * 8 + p.ph * 3) * 0.2) * lit * (dusk ? 0.7 : 1);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const r = 7 - i * 2; ctx.fillStyle = `rgba(255,160,70,${(0.1 * k).toFixed(3)})`; ctx.fillRect(lx - r, ly - r + 1, r * 2 + 1, r * 2 - 1); }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(245,192,74,${Math.min(1, k * 1.2).toFixed(3)})`; ctx.fillRect(lx, ly - (Math.sin(T * 11 + p.ph) > 0 ? 1 : 0), 1, 2); ctx.fillStyle = `rgba(255,240,176,${Math.min(1, k * 1.2).toFixed(3)})`; ctx.fillRect(lx, ly, 1, 1);
    }
  }
  for (let i = 0; i < 4; i++) {       // the edges fall away into shade
    ctx.fillStyle = `rgba(20,10,4,${(0.05 * (dusk ? 1.6 : 1)).toFixed(3)})`;
    ctx.fillRect(0, 86, 14 - i * 3, 154); ctx.fillRect(428 - 14 + i * 3, 86, 14 - i * 3, 154); ctx.fillRect(0, 240 - 10 + i * 2, 428, 10 - i * 2);
  }
  if (typeof sceneVignette === 'function') sceneVignette(ctx, 428, 240, 0.22);
  if (!shot && B.flashT > 0) { ctx.fillStyle = `rgba(255,250,235,${Math.min(0.2, B.flashT * 1.8).toFixed(3)})`; ctx.fillRect(0, 0, 428, 240); }

  // And the graphics card goes over the place and the men in it, before anything is written over them (shade.js): the
  // hour is the one the fight is lit by, and a bout to the death is fought in the half dark of its own low sun.
  if (typeof sceneShade === 'function') {
    const sk = dusk ? null : B.wild && typeof provSky === 'function' && G && G.field ? provSky() : hr;
    shadeMood(dusk ? 0.5 : sk ? sk.night : 0, wxF ? wxF.over : 0, wxF ? wxF.rain : 0, wxF ? wxF.white : 0, typeof sceneSeason === 'function' ? sceneSeason() : 0, false);
    sceneShade(ctx.canvas, FINE * K);
  }

  if (shot) {
    ctx.setTransform(SCALE * K, 0, 0, SCALE * K, 0, 0);
    drawFatal(ctx, shot);
    if (B.paused && !B.over) drawPaused(ctx);
    return;
  }

  if (salute) {
    ctx.setTransform(SCALE * K, 0, 0, SCALE * K, 0, 0);
    B._hud = []; B._words = []; B.hudRows = []; B._clock = null;
    drawOutro(ctx, B, salute);
    return;
  }
  // ---- interface layer: bars, floating text ----
  // bars, wound pips and names over each fighter (interface units; world positions are scaled by Z)
  view(SCALE);
  ctx.textAlign = 'center';
  ctx.font = 'bold 5px Consolas, monospace';
  hudLag(B);
  for (const f of B.fighters) {
    if (out(f) || B.intro > 0) continue;
    const fx = f.x * Z, x = Math.round(fx) - 7, y = Math.round(f.y * Z * 4) / 4 - Math.round(hudTall(f) * FINE / SCALE) - 4;
    const ready = f.charge >= 100;
    ctx.fillStyle = ready ? '#ffd24a' : '#f5cf9177'; ctx.fillRect(x - 0.75, y - 0.75, 15.5, 3.75);
    hudHealth(ctx, B, f, x, y, 14, 1.25, false);
    hudGauge(ctx, x, y + 2, 14, 0.5, f.charge / 100, ready ? '#fff4ad' : '#eebb4f', { trough: '#372216', ticks: 4, ready });
    hudMarks(f).slice(0, 5).forEach((k, i) => drawMark(ctx, k, x + 16.5 + i * 4, y, 0.45));
    // no name over his head: the corner panels carry the names, with a face to each, and over the sand they only lay across one another
  }
  // (the plate of a move and the words over the sand are written on the glass, after the plates of the interface: hudWords)
  {
    const aim = me && me.target && !out(me.target) ? me.target : null, pulse = 1 + Math.sin(performance.now() / 150) * 0.1;      // the man the player's own man is facing: whom he will strike
    const bracket = (o, col, r0) => {
      // (the corners stand round a man at a fixed width; a beast longer than that, a bear or a lion, has them set round the whole of it)
      const bb = o.g.beast ? beastBox(o.g) : null, great = !!bb && (bb.aft + bb.fore) / 4 + 1 > r0, r = great ? (bb.aft + bb.fore) / 4 + 1 : r0;
      const x = (o.x - (great ? o.facing * (bb.aft - bb.fore) / 4 : 0)) * Z, high = o.tall * FINE / SCALE, y = o.y * Z - high * 0.46, sx = r * Z * pulse, sy = (high * 0.54 + 3) * pulse, arm = 3.5 * Z;      // (his height is in the pixels he is drawn with)
      ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2.2;
      for (let pass = 0; pass < 2; pass++) {
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(x + dx * sx - dx * arm, y + dy * sy); ctx.lineTo(x + dx * sx, y + dy * sy); ctx.lineTo(x + dx * sx, y + dy * sy - dy * arm); ctx.stroke(); }
        ctx.strokeStyle = col; ctx.lineWidth = 1.1;
      }
    };
    const over = (o, up) => o.y * Z - o.tall * FINE / SCALE - up;      // so far over a man's head (his height is in the pixels he is drawn with)
    for (const o of tolds(B)) {                   // a blow on its way to him: a ring over the man who has begun it, filling as his arm comes round
      const ring = toldAt(null, o), x = ring.x / SCALE, y = ring.y / SCALE, r = ring.r / SCALE, k = clamp(1 - o.t / (o.t0 || 1), 0, 1), top = -Math.PI / 2;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,90,74,.7)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, top, top + Math.PI * 2 * k); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,233,160,.8)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      // (which blow it is, where he means one: a white point in the ring, pointing the way the blow will go: down for an overhead blow, up for a rising cut, towards his man for a thrust, away from him for a low cut, and aslant for one between two of them)
      if (o.aimK) {
        const from = blowFrom(aimOf(B, o), { x: -o.facing }, { x: 0 }) * Math.PI / 180, ax = -Math.cos(from), ay = Math.sin(from), q = 2.6;
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(20,12,6,.9)'; ctx.lineWidth = 0.6; ctx.beginPath();
        ctx.moveTo(x + ax * q * 1.15, y + ay * q * 1.15); ctx.lineTo(x - ax * q * 0.9 - ay * q * 0.8, y - ay * q * 0.9 + ax * q * 0.8); ctx.lineTo(x - ax * q * 0.25, y - ay * q * 0.25); ctx.lineTo(x - ax * q * 0.9 + ay * q * 0.8, y - ay * q * 0.9 - ax * q * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();      // (notched behind, so that it is seen which way it points when it points aslant)
      }
    }
    { const M = B.moment || B.momentWas; if (M && B.intro <= 0 && !B.over) drawMoment(ctx, B, M); }
    if (!B.hands && B.watching && !out(B.watching) && !B.over) bracket(B.watching, '#ffd24a', 8);
    if (aim) { ctx.globalAlpha = me.lock === aim ? 1 : 0.6; bracket(aim, me.lock === aim ? '#ffd24a' : '#f2e6cc', 8); ctx.globalAlpha = 1; }      // (gold once he has been told to face him; pale while it is only whoever is nearest)
    if (me) {                                     // and over his own head, a mark of gold, so that he is not lost in a press of men
      const x = me.x * Z, y = over(me, 12) + Math.sin(performance.now() / 240) * 1.2;
      if (B.inp.aim != null && B.hands) {      // (the way his blow has been sent: a gold point over the mark, pointing that way)
        const d = B.inp.aim * Math.PI / 180, ax = Math.cos(d), ay = -Math.sin(d), cx = x, cy = over(me, 12) - 9;
        ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 0.8; ctx.beginPath();
        ctx.moveTo(cx + ax * 5.5, cy + ay * 5.5); ctx.lineTo(cx - ax * 4 - ay * 3.4, cy - ay * 4 + ax * 3.4); ctx.lineTo(cx - ax * 1.2, cy - ay * 1.2); ctx.lineTo(cx - ax * 4 + ay * 3.4, cy - ay * 4 - ax * 3.4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(x - 4.2, y - 0.6); ctx.lineTo(x + 4.2, y - 0.6); ctx.lineTo(x, y + 5.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(x - 3.1, y); ctx.lineTo(x + 3.1, y); ctx.lineTo(x, y + 4.1); ctx.closePath(); ctx.fill();
    }
    if (B.take) myMen(B).forEach((f, i) => {      // the men he may fight on as, each with his number
      const x = f.x * Z, y = over(f, 8);
      bracket(f, '#ffd24a', 8);
      hudPlate(ctx, x - 4.5, y - 7, 9, 8.5, { line: '#e0aa3e' }); ctx.font = 'bold 6px ' + HUD_NUM; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd24a'; ctx.fillText(String(i + 1), x, y - 0.6);
    });
    if (answering) {      // the man about to use an ability, the man it is meant for, and the line between them
      const a = answering.cast.f, d = answering.d, ax = a.x * Z, ay = a.y * Z - a.tall * FINE / SCALE * 0.55, bx = d.x * Z, by = d.y * Z - d.tall * FINE / SCALE * 0.55, ph = (performance.now() / 60) % 8;
      ctx.setLineDash([5, 3]); ctx.lineDashOffset = -ph; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      bracket(a, '#ff5a4a', 9); bracket(d, '#ffd24a', 8);
      ctx.font = 'bold 13px ' + HUD_FONT; ctx.textAlign = 'center'; edgedText(ctx, '!', ax, over(a, 7) + Math.sin(performance.now() / 120) * 1.8, '#ff5a4a', 0.6, '#000');
    }
  }
  ctx.setTransform(SCALE * K, 0, 0, SCALE * K, 0, 0);

  // On the glass: the two plates with the telling of the fight under each, and then the plates of the moves and the
  // words over the sand, which keep off them. (B._hud: where the plates and the lines are, for the crowd's cries.)
  B._hud = drawHud(ctx, B); B._hud.push(...hudTell(ctx, B, B._hud, cdt));
  hudWords(ctx, B, B._clock ? B._hud.concat([B._clock]) : B._hud, cdt);
  ctx.textAlign = 'center'; ctx.font = 'bold 5px Consolas, monospace';

  // entrance: who is fighting whom, what each is, and whose style has the edge
  if (B.intro > 0) drawIntro(ctx, B, T);

  if (B.inp.rose && B.hands && B.me && !out(B.me) && B.intro <= 0 && !B.over) drawRose(ctx, B);

  // The house totals are on the standards. Keep the floor clear for the crowd and the controls.
  const live = B.intro <= 0 && !B.over;
  if (live) {
    arenaWash(ctx, 0, 151, 320, 29, ['#13090a00', '#160b0c66', '#100809f5']);
    if (!B.wild) {
      const e = clamp(B.exc, 0, 1), word = e > 0.55 ? $t('main.finishFight.mood.roaring') : e > 0.3 ? $t('main.finishFight.mood.pleased') : $t('main.finishFight.mood.restless');
      const hot = e > 0.55 ? (Math.sin(T * 10) > 0 ? '#ffe27a' : '#ffd24a') : '#e0aa3e';
      arenaLabel(ctx, $t('main.PERK_KIND.showy.the_crowd') + ' · ' + word, 160, 171.5, 79, 4, hot, true);
      hudGauge(ctx, 135, 174, 50, 1.5, e, hot, { ticks: 20, trough: '#483327' });
      // The two studs catch the light as the crowd changes its voice.
      for (const v of [0.3, 0.55]) {
        const x = 135 + 50 * v;
        ctx.fillStyle = '#29120b'; ctx.fillRect(x - 0.5, 173.5, 1, 2.5);
        ctx.fillStyle = e > v ? '#fff5bd' : HUD_BRONZE_L;
        ctx.fillRect(x - 0.25, 173.5, 0.5, 2.5); ctx.fillRect(x - 0.5, 174.5, 1, 0.5);
      }
    }
  }
  ctx.textAlign = 'center';
  if (B.death && live && !answering && !B.take && !B.cut) {      // no quarter, written under the clock
    hudPlate(ctx, 136, 20, 48, 6.5, { line: '#a3261b', top: '#4a0f0a', bot: '#240604' });
    ctx.font = 'bold 3.5px ' + HUD_FONT; ctx.fillStyle = '#ff8a7a'; ctx.fillText($t('combat.drawBattle.sine_missione'), 160, 24.6); ctx.font = 'bold 5px ' + HUD_NUM;
  }
  if (answering) drawAnswer(ctx, B, answering);      // an ability is coming at the player's man: what it is, and what he may do about it

  // the man the mouse is on: what he is, how he stands, and what he carries
  const who = B.inspect && B.fighters.includes(B.inspect) ? B.inspect : null;
  if (who && !answering && !B.over && B.intro <= 0 && !B.cut && !B.fatal) drawInspect(ctx, B, who, T);
  if (B.cut) drawCutIn(ctx, B, T);
  if (B.paused && !B.over) drawPaused(ctx);

  if (B.over) drawOutro(ctx, B, salute);
}
