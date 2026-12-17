'use strict';
// The fight: its rules, in real time, and its pixel-art rendering. Every man fights for himself, by his skills, his
// kit and the dice; except one, where the player is fighting with his own hands (B.hands), and that one is his to
// move, to strike with, to guard and to step aside (B.me: see "the man the player fights as", below).
// Coordinates are in a 320x180 space; the canvas is drawn at 3x.

const ARENA = { x0: 12, x1: 201, y0: 54, y1: 112 };
const TEAM_COL = ['#c23b2e', '#2f6db8'];
const TEAM_DARK = ['#7e241c', '#1d4577'];
const SCALE = 4;   // canvas pixels per interface unit (HUD, text)
const FINE = 3;    // canvas pixels per sprite pixel
const WORLD = 6;   // canvas pixels per world unit (two sprite pixels)
const Z = WORLD / SCALE;

// one look per arena tier, from a village palisade to the imperial amphitheatre
const THEMES = [
  { stands: '#2e2a22', step: '#25211b', wall: '#7a5a34', wallTop: '#94703f', wallLine: '#5e4426', sand: '#cfae6f', crowd: 0.35, planks: true },
  { stands: '#35261f', step: '#2a1d18', wall: '#a88f66', wallTop: '#c4ab7c', wallLine: '#8f7650', sand: '#d9b877', crowd: 0.7 },
  { stands: '#35261f', step: '#2a1d18', wall: '#b89b6e', wallTop: '#d8c08e', wallLine: '#a3875c', sand: '#d9b877', crowd: 1, banners: true },
  { stands: '#3a2c26', step: '#2e221d', wall: '#d6ccb8', wallTop: '#f0e8d6', wallLine: '#b5aa94', sand: '#e0c283', crowd: 1, banners: true, awning: true },
  { stands: '#3a2c26', step: '#2e221d', wall: '#d6ccb8', wallTop: '#f0e8d6', wallLine: '#b5aa94', sand: '#e0c283', crowd: 1, banners: true, awning: true, box: true },
];

const out = f => f.down || f.yielded;
// Queues a sound for the page to play: its name, its strength, where across the sand it happens (-1 left to 1 right), and its kind.
function snd(B, n, v, at, kind) { if (B.snd.length < 40) B.snd.push([n, v || 1, at ? (at.x - (ARENA.x0 + ARENA.x1) / 2) / (ARENA.x1 - ARENA.x0) * 1.5 : 0, kind || '']); }

function makeFighter(g, team, i, n, fld) {
  fld = fld || ARENA;
  const c = CLASSES[g.cls] || BEASTS[g.cls], s = g.stats, T = g.tactic || 'balanced';
  const has = t => g.traits.includes(t);
  const mh = maxHp(g);
  const gs = gearStats(g);
  // What he is under each way of fighting: worked out for all of them, since his plan may take him from one to another (planStep).
  const calc = T => {
  // three skills: Strength is the weight of a blow, Agility its speed and his feet, Skill his aim and his guard
  let dmg = c.dmg + s.str * 0.38 + gs.dmg;
  let atk = c.atkTime * (1.15 - s.agi * 0.012);
  let dodge = c.dodge + s.agi * 0.0065 + gs.dodge;
  let block = c.shield ? c.block + s.skl * 0.0095 + gs.block : 0;
  let acc = 0.80 + s.skl * 0.0085, crit = (c.crit || 0.05) + s.skl * 0.006;
  let show = 1;
  if (T === 'aggressive') { dmg *= 1.1; atk *= 0.9; dodge *= 0.7; block *= 0.7; }
  if (T === 'defensive') { dmg *= 0.9; atk *= 1.1; dodge *= 1.3; block *= 1.3; }
  if (T === 'showman') { atk *= 1.08; show = 1.5; }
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
  return { dmg, atkTime: Math.max(0.35, atk), dodge: Math.max(0, dodge), block, acc, crit, show, reach, moveK, resist, stunK, armorK,
    feintP: g.beast ? 0 : clamp(0.05 + s.skl * 0.009, 0, 0.3) * (T === 'showman' ? 1.3 : 1) };
  };
  const stances = {}; for (const k in TACTICS) stances[k] = calc(k);
  if (!stances[T]) stances[T] = calc(T);
  const { dmg, atkTime, dodge, block, acc, crit, show, reach, moveK, resist, stunK, armorK, feintP } = stances[T];
  return {
    g, c, team, tactic: T, base: T, stances, plan: planOf(g), planned: !g.beast && planSet(g).length > 0, stanceT: -9,
    // a line down the field; in a crowd they stand three deep, so that nine a side have room
    x: team === 0 ? 14 : 199, markX: (team === 0 ? 60 : 153) + (n > 5 ? (i % 3) * 11 : n > 3 && i % 2 ? 9 : 0) * (team ? 1 : -1),
    y: (fld.y0 + fld.y1) / 2 + (i - (n - 1) / 2) * Math.min(26, (fld.y1 - fld.y0 - 2) / Math.max(1, n - 1)),
    hp: Math.min(g.hp, mh), maxHp: mh,
    dmg, atkTime, dodge, block, acc, crit, show, critMult: has('killer') ? 2.1 : 1.7,
    armor: c.armor + gs.armor + (has('thickskin') ? 2 : 0) + armorK, reach,
    resist, stunRes: Math.min(0.8, gs.stunRes + stunK), critRes: gs.critRes, bleedRes: gs.bleedRes, hamRes: gs.hamRes, armRes: gs.armRes,
    speed: 26 * c.speed * (1 + s.agi * 0.011) * gs.speed * moveK,
    // the charge that fills as he fights: full, it is spent on one of the abilities he carries (abilities.js)
    charge: has('opener') ? 50 : 0, chargeRate: (has('ironlungs') ? 1.25 : 1) * (1 - g.fatigue / 250), abl: abilitiesOf(g), casts: 0,
    style: styleOf(g), buff: null, weakT: 0, weakAmt: 0,
    tall: g.beast ? BEAST_ART[g.cls].lh + BEAST_ART[g.cls].bh + 9 : 45,
    cd: 0.4 + Math.random() * 0.6, state: 'ready', t: 0, move: null,
    target: null, prey: null, retarget: 0, circle: chance(0.5) ? 1 : -1,
    facing: team === 0 ? 1 : -1, snare: 0, stun: 0, reel: 0, kx: 0, thrown: null, slamT: 0, flash: 0, atkAnim: 0, slash: 0,
    hitT: 0, slipT: 0, slipD: 0, beatT: 0, beat0: 1, beaten: false,      // (and: his blow met on the player's guard, and how long he is seen thrown off it)
                    // for the picture only: how long he is still seen staggering from a blow, or slipping one, and which way he went from it
    // and: how long since his last blow landed and how long he is coming back from it, which of his two blows is next, a false start and how long it is, which way a blow took him and how heavy it was, how long his fall is
    atkAge: 9, atkRec: 0.4, swingN: (g.id | 0) & 1, feintT: 0, feint0: 1, hitD: 1, hitW: 1, fall0: 0,
    dodged: null,                                // the man who has stepped out of the blow he is in the middle of (handAct)
    walk: Math.random() * 10, moving: false,
    bleed: 0, bleedT: 0, bleedBy: null, drip: 0, hamstrung: false, armWound: false,
    fallT: 0, guard: 0, hate: null, down: false, yielded: false, fate: null, dmgDealt: 0, dmgTaken: 0, best: 0, used: {}, downedBy: null,
    // reading the other man: feints, ripostes, and what the fight has done to his kit
    feintP, feinted: false, open: 0, riposte: false,
    backT: 0, flankT: 0, flourish: 0, shieldHits: 0, noHelm: false,
    // only for the man the player fights as: a step aside (how long he is still going, how long a blow still misses him, how long until he has another in him), and the man he has been told to face
    sideT: 0, safeT: 0, sideCd: 0, lock: null,
    // ---- All that follows is first given a value somewhere else, in the middle of a fight. It is named here as well so
    // that every man is made with everything he will ever have: this is the one place that says what a fighter is, and
    // the engine keeps men of one make together (a man given something new in mid-fight was a make of his own, and
    // every step of the fight was the slower for it). Each is nothing, or no, until it is set.
    // the blow he is making (startMove, sendBlow): how long it was to be, whose dome has met it and how squarely, whether
    // the player has been asked for his answer to it, how far it is turned off its way, how far gathered into a heavy one,
    // which of his blows it is, how long he has waited to send it and which way it is sent, how much longer an overhead
    // one took; and how far a blow of his turned on a dome threw him off
    t0: 0, domed: null, domeK: 0, asked: false, bend: 0, heft: 0, swingK: null, aimHeld: 0, aimK: null, slowBy: 0, thrownOff: 0,
    // his abilities (abilities.js): the blows of one still to come, the man it is meant for, the one he used last, the
    // line of the fight that named it, where the whole of him goes while it lasts, and what has been made ready against him
    combo: null, castAt: null, lastCast: null, ablEntry: null, pose: null, answer: null, paidSaid: false,
    // how his end is shown: when it is to be, that it has been, and that he is being killed now
    revealAt: 0, revealed: false, killing: false,
    // what has been said of him once, so that it is not said again
    coverSaid: false, flankSaid: false, wallSaid: false, shiftSaid: false, shoveSaid: false,
    // what is counted of him for the telling afterwards
    aims: null, setUp: 0, paid: 0, answers: 0, broken: 0, shifts: 0, backHits: 0, slams: 0, sides: 0, turned: 0, broke: 0, heavies: 0, swings: 0, shoved: 0, shoves: 0,
    // the man the player fights as: how long his ability is held back, his shove (how long until the next, of how long),
    // his step aside (of how long a rest, and which way he went), how long his arm is seen to snap back; and for any
    // man, which way he is going along a wall and how long since his last footfall was heard
    holdT: 0, shoveCd: 0, shoveOf: 0, sideOf: 0, sideX: 0, sideY: 0, snapT: 0, wallDir: 0, stepT: 0,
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
    parts: [], stains: [], scuffs: [], texts: [], projs: [], feed: [], log: [], crowd: [], specks: [], props: [], vfx: [],
    towel: false, lastDown: null, finish: null,
    // hands: the player is fighting as one of his own men, with his own hands; me: which man; inp: what his hands are
    // doing just now (handDown, handUp, handMove); take: that man is out of it, and the fight waits to be told who is next
    // moment: a blow is made and about to fall, and the fight is held for the answer to it (askMoment)
    hands: !!opts.hands, me: null, take: null, moment: null, inp: { mx: 0, my: 0, strike: false, hitT: 0, sideT: 0, shoveT: 0, cast: -1, castT: 0, aim: null, aimMove: false, aimDone: false, path: null, rose: null },
    wild: opts.wild || null,                                     // a fight outside the walls: what stands behind it
    field: opts.wild ? { x0: 12, x1: 201, y0: 42, y1: 113, wild: true } : ARENA,
  };
  teamA.forEach((g, i) => B.fighters.push(makeFighter(g, 0, i, teamA.length, B.field)));
  teamB.forEach((g, i) => B.fighters.push(makeFighter(g, 1, i, teamB.length, B.field)));
  if (!B.intro) B.fighters.forEach(f => { f.x = f.markX; });
  if (B.hands) fightAs(B, myMen(B)[0]);                           // (the first of them, until he is told otherwise: main.js asks)
  const cols = ['#e8d7b0', '#b8452e', '#d9a441', '#6f8fb5', '#8a6a4a', '#c9c2b2', '#7a4a6a', '#5f7a4a'];
  const hairs = ['#2a1c14', '#15100d', '#5a3a22', '#8a5a2a', '#b5842d', '#c9c2b2'];
  // spectators and sand specks are placed in sprite pixels (428x240)
  for (let y = 22, r = 0; y <= 64; y += 9, r++) {
    for (let x = 2 + (r % 2) * 3; x < 424; x += 6) {
      if (B.wild || Math.random() >= B.theme.crowd) continue;
      if (B.theme.box ? x > 164 && x < 258 && y > 20 : x > 184 && x < 240 && y > 31) continue;      // the editor's box
      if (ARENA_AISLES.some(a => x + 5 > a && x < a + 10)) continue;                                   // nobody sits on the stairs
      const far = 1 - (64 - y) / 42 * 0.3, col0 = pick(cols), skin0 = pick(ORIGINS).skin, col = shade(col0, far), skin = shade(skin0, far);      // the rows further up are further off, and dimmer
      const look = Math.random();
      // (the shaded side of each is worked out from the colour he began as: a shade of a shade comes out black)
      B.crowd.push({ x: x + rint(-1, 1), y, col, colD: shade(col0, far * 0.7), skin, skinD: shade(skin0, far * 0.78), hair: shade(pick(hairs), far), ph: rand(0, 6.28), sp: rand(3, 9), arms: chance(0.5),
        hat: look < 0.12, veil: look >= 0.12 && look < 0.26, long: look >= 0.26 && look < 0.45, small: look > 0.93 });
    }
  }
  for (let i = 0; i < 420; i++) B.specks.push({ x: rint(0, 426), y: rint(92, 239), w: rint(1, 3), c: chance(0.5) ? 0 : 1 });
  // friendships, rivalries and vows in the player's ludus change how his men fight (see sim.js)
  if (typeof applyStories === 'function' && typeof G !== 'undefined' && G && G.bonds) applyStories(B);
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
// Every word that rises over a man on the sand comes through here.
// Words and figures that rise over the sand. They are of four kinds, and each kind has its own place so that they do not
// lie on top of one another: what a blow took is thrown out beside the man it landed on, away from whoever struck him;
// what has befallen him (a wound, a net) and the great words (a yielding, a verdict) go up over his head, each new one
// above the last; and the small change of a fight (a miss, a feint) is said quietly beside the figures.
const FX_QUIET = { miss: 1, dodge: 1, feint: 1, 'reads it': 1, riposte: 1, 'net misses': 1, 'armour holds': 1, thrust: 1, overhead: 1, 'rising cut': 1, 'low cut': 1 };
function fxText(B, f, str, col, big) {
  str = String(str);
  const fig = /^!?\d+$/.test(str), blk = /^block \d+$/.test(str), crit = fig && str[0] === '!';
  const kind = big ? 'big' : fig || blk ? 'fig' : FX_QUIET[str] ? 'quiet' : 'word';
  const t = { str: crit ? str.slice(1) : str, col, big: !!big, kind, crit, blk, h: big ? 6.5 : kind === 'word' ? 4 : kind === 'quiet' ? 3.4 : crit ? 6 : 4.6 };
  t.life = t.life0 = big ? 1.6 : kind === 'word' ? 1.15 : kind === 'quiet' ? 0.7 : crit ? 1.1 : 0.85;
  if (kind === 'fig' || kind === 'quiet') {
    const dir = -(f.facing || 1);                 // out behind him, the way the blow was going
    t.x = f.x + dir * (kind === 'quiet' ? 9 : 7); t.y = f.y - (kind === 'quiet' ? 22 : 17) + rand(-1.5, 1.5);
    t.vx = dir * rand(9, 15) * (crit ? 1.25 : 1); t.vy = kind === 'quiet' ? -9 : -rand(20, 27);
    for (let i = 0; i < 6; i++) if (B.texts.some(o => (o.kind === 'fig' || o.kind === 'quiet') && Math.abs(o.x - t.x) < 9 && Math.abs(o.y - t.y) < (o.h + t.h) / 2)) t.y -= t.h; else break;
  } else {
    t.x = f.x; t.y = f.y - 31; t.vx = 0; t.vy = -5.5;
    for (let i = 0; i < 8; i++) { const hit = B.texts.find(o => (o.kind === 'word' || o.kind === 'big') && Math.abs(o.x - t.x) < 22 && Math.abs(o.y - t.y) < (o.h + t.h) / 2); if (!hit) break; t.y = hit.y - (hit.h + t.h) / 2; }
  }
  B.texts.push(t);
}
// Blood is not all of a size: most of it is fine, some is heavy and falls short, and what a great blow throws goes far.
const BLOOD_COL = ['#8e1b14', '#b3261c', '#c22a1e', '#a01f17'];
function fxBlood(B, f, n, dir) {
  for (let i = 0; i < n; i++) {
    const s = chance(0.5) ? 1 : chance(0.72) ? 2 : 3, far = 1.25 - s * 0.2;
    B.parts.push({ x: f.x, y: f.y + rand(-2, 2), h: rand(8, 15), vx: (dir * rand(5, 44) + rand(-12, 12)) * far, vh: rand(10, 48) * far, col: pick(BLOOD_COL), s });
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
// in the province, a little of the ground itself in its own colour (B._ground: renderWild keeps it), hardly any from
// grass and more from rock or the beaten earth of a camp. (c0, c1: the two colours of what is thrown; mid, lite: of
// what hangs, and its lightest; soft: the cloud at a foot, as r,g,b; amt: how much of it there is, 0 to 1; a: how
// thick the cloud. x, y are in sprite pixels.)
const DUST_SAND = { c0: '#c9a763', c1: '#ead2a0', mid: '#d6bb84', lite: '#ead2a0', soft: '234,210,160', amt: 1, a: 1 };
const DUST_SNOW = { c0: '#ffffff', c1: '#d3deec', mid: '#d3deec', lite: '#f4f8fd', soft: '250,252,255', amt: 1, a: 1.6 };
const DUST_WET = { c0: '#d6e4f2', c1: '#7d6238', mid: '#a9b8c8', lite: '#d6e4f2', soft: '196,210,224', amt: 0.6, a: 0.4 };
const WILD_DUST = { forest: ['#6f8a45', 0.3], ruin: ['#7f8a55', 0.45], rock: ['#8f8a78', 0.85], camp: ['#8a7650', 0.85] };
function fightDust(B, x, y) {
  if (fightSnow(B, x, y) > 0.45) return DUST_SNOW;
  if ((B.wet || 0) > 0.3) return DUST_WET;
  if (!B.wild || typeof mixHex !== 'function') return DUST_SAND;
  const W = WILD_DUST[B.wild] || WILD_DUST.forest, g = B._ground || W[0];
  if (!B._dust || B._dust.g !== g) { const s = mixHex(g, '#e6dcc0', 0.5); B._dust = { g, c0: mixHex(g, '#e6dcc0', 0.25), c1: mixHex(g, '#e6dcc0', 0.55), mid: mixHex(g, '#e6dcc0', 0.4), lite: mixHex(g, '#e6dcc0', 0.6), soft: [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)).join(','), amt: W[1], a: W[1] }; }
  return B._dust;
}
function fxDust(B, x, y, n) {
  const D = fightDust(B, x * 2, y * 2);
  for (let i = 0; i < n; i++) { if (D.amt < 1 && Math.random() > D.amt) continue; B.parts.push({ x: x + rand(-4, 4), y: y + rand(-1, 1), h: 1, vx: rand(-18, 18), vh: rand(8, 28), col: chance(0.5) ? D.c0 : D.c1, spark: true }); }
}
// A line of the telling of the fight. The last few are shown over the sand for a while; all of them are kept (B.log),
// with when they happened and what kind of thing they are, to be read back during the fight or after it.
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
  if (B.feed.length > 5) B.feed.shift();
  return e;
}

// ---------- resolution ----------

// Every kind of fighter kills in his own way, and the death screen shows it: the Murmillo's shield and the short thrust
// after it, the Thraex's hooked blade from behind, the Retiarius's net and trident, the Hoplomachus's spear from
// a length away, the Dimachaerus's two cuts crossing. Beasts have theirs too. `word` is what the crowd cries.
const FATALS = {
  murmillo:    { word: 'HOC HABET!',     how: 'IS CUT DOWN BEHIND THE SHIELD OF' },
  thraex:      { word: 'IUGULA!',        how: 'IS OPENED BY THE HOOKED BLADE OF' },
  retiarius:   { word: 'PERACTUM EST!',  how: 'IS NETTED AND SPEARED BY' },
  hoplomachus: { word: 'FERRUM RECIPE!', how: 'IS RUN THROUGH BY' },
  dimachaerus: { word: 'BIS HABET!',     how: 'IS CUT TWICE BY' },
  claw:        { word: 'AD BESTIAS!',    how: 'IS TORN DOWN BY' },
  wolf:        { word: 'AD BESTIAS!',    how: 'IS PULLED DOWN BY' },
  boar:        { word: 'AD BESTIAS!',    how: 'IS GORED BY' },
  none:        { word: 'HOC HABET!',     how: '' },
};
function fatalKind(by) {
  if (!by) return 'none';
  if (by.g.beast) return by.g.cls === 'wolf' ? 'wolf' : by.g.cls === 'boar' ? 'boar' : 'claw';
  return FATALS[by.g.cls] ? by.g.cls : 'murmillo';
}
// A man has been killed: everything stops, and the death is shown on its own (drawFatal). Only where the fight is being
// watched and such things are wanted (B.cutins), only for men, and in a crowd only for your own and for the first.
function fatal(B, d, by) {
  if (!B.cutins || B.fatal || d.g.beast) return;
  if (B.fighters.length > 6 && d.team !== 0 && B.fatalSeen) return;
  B.fatalSeen = true;
  B.fatal = { f: d, by: by && by !== d ? by : null, t: 0, dur: 3.1 };
  B.fatal.kind = fatalKind(B.fatal.by);
  snd(B, 'cutin', 0.8, d);
}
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
  fxText(B, f, B.blunt ? 'DOWN' : B.wild ? 'LIVES' : B.hunt ? 'DRAGGED CLEAR' : 'MISSIO', '#ffffff', true); snd(B, 'spared', 1, f);
  feed(B, B.blunt ? `${f.g.name} is on his back` : B.wild ? `${f.g.name} is still breathing` : B.hunt ? `${f.g.name} is dragged clear by the handlers` : `The crowd spares ${f.g.name}`, f.team);
}
// A man is killed: the blow, the blood, and (where such things are shown) the death itself.
function slay(B, f) {
  f.fate = 'dead'; f.revealed = true; f.killing = false;
  fxText(B, f, B.wild ? 'DEAD' : B.hunt ? 'MAULED' : 'IUGULA!', '#ff5a4a', true); snd(B, 'killed', 1, f); f.fall0 = FALL_TIME; f.fallT = f.down ? FALL_LIE : FALL_TIME * 0.6;      // (on his knees, he goes over from there; on the sand already, he only stirs)
  feed(B, B.wild ? `${f.g.name} does not get up` : B.hunt ? `The handlers are too late for ${f.g.name}` : `Thumbs are turned: ${f.g.name} dies`, f.team);
  f.down = true; f.yielded = false; f.flash = 0.12; B.shake = 3;
  fxBlood(B, f, 14, -f.facing);
  for (let k = 0; k < 5; k++) B.stains.push({ x: f.x + rand(-8, 8), y: f.y + rand(-2, 3), w: rint(1, 3), t: B.clock });
  fxPool(B, f.x - f.facing * 3, f.y + 1, rand(6, 8));
  fatal(B, f, f.downedBy);
}
// The killing of a man is not left for the end of the fight, nor sprung on the eye: everything stops, the picture closes
// on him and on whoever stands over him (B.kill, see the camera in drawBattle), and then it is done and shown.
const KILL_ZOOM = 0.75;
function kill(B, f, done) {
  if (!B.cutins || f.g.beast || B.kill) { if (!done) slay(B, f); else fatal(B, f, f.downedBy); return; }
  f.killing = true;
  B.kill = { f, by: f.downedBy && f.downedBy !== f ? f.downedBy : null, t: 0, done: !!done };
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
  feed(B, how || `${d.g.name} is struck down${a ? ' by ' + a.g.name : ''}`, d.team);
  if (B.death) kill(B, d, true);          // in a bout to the death, down is dead
  else verdictNow(B, d);
}

function tryYield(B, d, a) {
  if (B.death || B.hunt || d.g.beast || d.g.traits.includes('lionheart')) return;
  let p = 0.3 + (60 - d.g.morale) / 200;
  if (d.g.traits.includes('nervous')) p += 0.2;
  if (d.tactic === 'aggressive') p -= 0.15;
  if (d.plan && d.plan.hurt === 'guard' && d.tactic === 'defensive') p += 0.2;      // told to guard when hurt, he knows when it is over
  if (Math.random() >= clamp(p, 0.05, 0.8)) return;
  d.yielded = true; d.downedBy = a; d.state = 'ready'; d.snare = 0; B.lastDown = null;
  B.exc += 0.08; snd(B, 'yield');
  fxText(B, d, 'yields', '#ffffff', true);
  feed(B, `${d.g.name} raises a finger and yields`, d.team);
  verdictNow(B, d);
}

// ---------- the cloth ----------
// Whoever he is fighting as, the player is still the lanista: he may throw in the cloth, once, to make his
// worst-hurt man yield while he still can (and that may be the man he is fighting as).
function canOrder(B, kind) {
  if (B.over || B.intro > 0 || kind !== 'yield') return false;
  return !B.death && !B.hunt && !B.towel && B.fighters.some(f => f.team === 0 && !out(f));
}
function giveOrder(B, kind) {
  if (!canOrder(B, kind)) return false;
  const f = B.fighters.filter(x => x.team === 0 && !out(x)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  B.towel = true;
  if (f.g.traits.includes('lionheart')) { fxText(B, f, 'will not yield', '#ffd24a', true); feed(B, `${f.g.name} sees the cloth, and fights on`, 0); return true; }
  f.yielded = true; f.downedBy = f.target; f.state = 'ready'; f.snare = 0; B.lastDown = null;
  fxText(B, f, 'yields', '#ffffff', true); snd(B, 'yield');
  feed(B, `You throw in the cloth for ${f.g.name}`, 0);
  verdictNow(B, f);
  return true;
}

// A skilled man who has just turned a blow aside may answer it at once.
function tryRiposte(B, d) {
  if (d.g.beast || out(d) || d.state !== 'ready' || d.stun > 0.2) return;
  if (Math.random() >= clamp(d.g.stats.skl * 0.015, 0, 0.35) * (d.tactic === 'defensive' ? 1.4 : 1)) return;
  d.cd = Math.min(d.cd, RIPOSTE - d.atkTime * GATHER); d.riposte = true;
  fxText(B, d, 'riposte', '#e8d7a0');
}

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
// keeps; and how likely a blow is to be a telling one.
const ARM_WOUND = 0.8, UNDER_SHIELD = 0.67, BLOCK_LETS = 0.25, BLOCK_ARMOR = 0.5, HAMSTRUNG_DODGE = 0.5, HAMSTRUNG_PACE = 0.6;
const critOdds = (a, d) => Math.max(0.01, a.crit - d.critRes);
function resolveAttack(B, a, d, o) {
  o = o || {};
  const ab = a.buff || {}, db = d.buff || {};
  // what the defender is dealing with: a feint that fooled him, a man at his back, his lanista's orders
  const flank = !d.g.beast && !a.g.beast && d.target && d.target !== a && !out(d.target) && Math.sign(a.x - d.x) === -d.facing;
  const wary = d.open > 0 ? 0.55 : 1;
  if (!o.ability) d.open = 0;
  const domed = !o.ability && !o.unblockable && a.domed === d;      // (a blow that comes in through the dome raised against it is met there: it neither goes wide nor is slipped, by the dice. The moment.)
  if (!o.nodge && !domed && Math.random() > a.acc * (o.aim ? o.aim.acc : 1)) { fxText(B, d, 'miss', '#cfc6b4'); snd(B, 'miss', 1, a); return 'miss'; }
  // the man the player fights as: what his own feet and shield do for him unasked, and whether he has just stepped out of the way
  const mine = d === B.me, own = mine ? HERO_PASSIVE : 1;
  if (mine && (d.safeT > 0 || a.dodged === d) && !o.ability && !o.nodge) {      // (dodged: he stepped while this very blow was being made ready, or as it was about to fall)
    chargeUp(d, 5); d.sides = (d.sides || 0) + 1;
    fxText(B, d, 'steps clear', '#cfe0ff'); snd(B, 'dodge', 1, d);
    B.exc += 0.02 * d.show;
    tryRiposte(B, d);
    return 'dodge';
  }
  const walled = !d.g.beast && backToWall(B, d, a);
  if (walled) { d.backHits = (d.backHits || 0) + 1; if (!d.wallSaid) { d.wallSaid = true; fxText(B, d, 'no room', '#e8d7a0'); feed(B, `${d.g.beast ? 'The ' + d.c.name.toLowerCase() : d.g.name} has ${d.g.beast ? 'its' : 'his'} back to the wall`, a.team, 'note'); } }
  const past = a === B.me && a.asked && !domed && !o.ability;      // (the player's blow was held for this man's answer, and has come in past his dome)
  const dodge = (o.nodge || domed || d.snare > 0 || d.stun > 0) ? 0 : (d.dodge + (db.dodge || 0)) * own * (d.hamstrung ? HAMSTRUNG_DODGE : 1) * wary * (flank ? 0.6 : 1) * (walled ? WALL_DODGE : 1) * (past ? PAST_DODGE : 1);
  if (Math.random() < dodge) {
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
  if (flank && !d.flankSaid) { d.flankSaid = true; feed(B, `${a.g.name} takes ${d.g.name} from behind`, a.team); }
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
    vfx(B, { k: 'ward', x: d.x - a.facing * 4, y: d.y, dir: -a.facing, size: 2, col: '#ffe9a0', dur: 0.5 }); wardFx(B, a, d, 1);
    fxText(B, d, 'turned', '#ffd24a', true); snd(B, 'block', 1.2 + 0.2 * k, d, d.c.shield); B.hitstop = Math.max(B.hitstop, 0.05);
    vfx(B, { k: 'hit', x: d.x - a.facing * 4, y: d.y, dir: -a.facing, size: 1.5, col: '#ffe9a0', col2: '#c9d1d9', dur: 0.26 });
    for (let i = 0; i < 6; i++) B.parts.push({ x: d.x - a.facing * 3, y: d.y, h: 10, vx: rand(-34, 34), vh: rand(10, 44), col: '#ffe9a0', spark: true });
    B.exc += (0.025 + 0.03 * k) * d.show;
    return 'block';
  }
  if (!o.unblockable && d.snare <= 0 && Math.random() < (d.block + (db.block || 0)) * own * wary * (flank ? 0.3 : 1) * (a.g.traits.includes('undershield') ? UNDER_SHIELD : 1) * (o.aim && o.aim.under ? o.aim.under : 1)) { blocked = true; dmg *= BLOCK_LETS; }
  const armor = o.pierce ? 0 : d.armor * (blocked ? BLOCK_ARMOR : 1);
  dmg = Math.max(1, Math.round(dmg - armor));
  d.hp -= dmg;
  a.dmgDealt += dmg; d.dmgTaken += dmg; if (dmg > a.best) a.best = dmg;
  if (o.ability && a.ablEntry) {                // the line that named his ability now says what it did
    const e = a.ablEntry; e.dmg = (e.dmg || 0) + dmg; (e.who = e.who || {})[d.g.name] = 1;
    const who = Object.keys(e.who);
    e.str = `${e.base}: ${e.dmg} to ${who.length > 1 ? who.length + ' foes' : who[0]}${blocked ? ' (blocked)' : ''}${e.tail || ''}`; e.life = Math.max(e.life, 4.5);
  } else if (!o.ability) {
    if (!B.firstBlood && !blocked) { B.firstBlood = true; feed(B, `First blood to ${a.g.name}`, a.team, 'hit'); snd(B, 'firstblood'); }
    else if (crit && !blocked && dmg >= d.maxHp * 0.12 && d.hp > 0) feed(B, `${a.g.name} lands a critical hit on ${d.g.name}: ${dmg}`, a.team, 'hit');
  }
  d.flash = 0.12;
  // blows fill the charge: more for landing one than for taking one, and nothing from an ability's own strokes
  if (!o.ability) chargeUp(a, blocked ? 4 : 9);
  chargeUp(d, blocked ? 6 : 5);
  d.kx = a.facing * (o.kb || (blocked ? 15 : 35)) * (crit ? 1.5 : 1) * (a.tactic === 'aggressive' && !a.g.beast ? WALL_DRIVE : 1); d.thrown = a;
  // a strong man drives his man: with a plain blow that lands he comes on after it, and the two of them go down the sand together
  // (a man quick on his feet gives less ground: half his Agility is taken from the Strength that drives him)
  if (!o.kb && !blocked && !a.g.beast && !d.g.beast) { const drive = a.facing * 35 * Math.max(0, a.g.stats.str - d.g.stats.agi * WALL_FEET) * WALL_STR; d.kx += drive; a.kx += drive; a.thrown = null; }
  if (!d.g.beast && d.g.traits.includes('rooted')) d.kx *= 0.5;      // (the one man who is not moved: see TRAITS.rooted)
  d.stun = Math.max(o.stun || 0, blocked ? 0.05 : 0.15) * (1 - d.stunRes);
  if (d.state === 'windup' && (o.stun || (crit && d.t <= armTime(d)))) { d.state = 'ready'; d.move = null; d.cd = BROKEN - d.atkTime * GATHER; }      // (his blow is broken: by a stun whenever it comes, by a crit once his arm is on its way)
  if (d.heft > 0 && !blocked) { d.heft = 0; d.state = 'ready'; d.move = null; d.cd = BROKEN; fxText(B, d, 'broken', '#cfc6b4'); }      // (the blow the player's man was gathering is knocked out of him)
  B.exc += (dmg / 220 + (crit ? 0.06 : 0) + (o.ability ? 0.02 : 0)) * a.show;
  B.shake = Math.max(B.shake, crit ? 2 : 0.8);
  const heavy = clamp(dmg / d.maxHp / 0.2, 0, 1);            // how much of him it took, a fifth of his health counting as all of it
  if (!blocked) { d.hitT = HIT_TIME * (0.6 + 0.4 * heavy); d.hitW = heavy; d.hitD = a.facing === d.facing ? -1 : 1; }     // (he is seen to stagger, longer and further for a heavier blow, and away from whoever struck it: sprPose)
  if (crit) { B.hitstop = Math.max(B.hitstop, 0.06 + 0.04 * heavy); B.flashT = 0.07; }
  else if (!blocked && heavy > 0.45 && B.fighters.length <= 6) B.hitstop = Math.max(B.hitstop, 0.045 * heavy);      // a hard blow holds the eye a moment; in a crowd of men it would only stutter
  vfx(B, { k: 'hit', x: d.x - a.facing * 2.5, y: d.y, dir: a.facing, size: blocked ? 0.75 : 0.9 + heavy * 0.6 + (crit ? 0.35 : 0), col: blocked ? '#ffe9a0' : '#ffffff', col2: blocked ? '#c9d1d9' : '#e8584a', dur: blocked ? 0.16 : 0.22 });
  if (!blocked && Math.abs(d.kx) > 30) { fxScuff(B, d.x, d.y, a.facing, 5 + heavy * 6); fxDust(B, d.x - a.facing * 2, d.y, crit ? 4 : 2); }      // driven back: his heels mark the sand
  if (blocked) {
    fxText(B, d, 'block ' + dmg, '#e8e2d0');
    d.guard = 0.25; snd(B, 'block', 1, d, d.c.shield);
    for (let i = 0; i < 4; i++) B.parts.push({ x: d.x - a.facing * 3, y: d.y, h: 10, vx: rand(-30, 30), vh: rand(10, 40), col: '#ffe9a0', spark: true });
    // a shield only takes so much: it splinters, then hangs in pieces (for show; it still turns blows)
    d.shieldHits++;
    if (d.shieldHits === 4 || d.shieldHits === 9) {
      for (let i = 0; i < 9; i++) B.parts.push({ x: d.x - a.facing * 3, y: d.y, h: rand(8, 14), vx: rand(-40, 40), vh: rand(15, 50), col: chance(0.5) ? B.col[d.team] : '#7a5a2a', spark: true });
      fxText(B, d, d.shieldHits === 4 ? 'shield splinters' : 'shield in pieces', '#e8e2d0');
      B.exc += 0.03;
    }
  } else {
    fxText(B, d, (crit ? '!' : '') + dmg, crit ? '#ffd24a' : '#ffffff');
    fxBlood(B, d, crit ? 9 : 4, a.facing);
    snd(B, 'hit', crit ? 1.5 : clamp(0.75 + dmg / d.maxHp * 2.2, 0.75, 1.15), d, a.g.beast ? 'beast' : a.g.cls + (d.armor >= 3 ? ' armor' : ''));      // by what struck, what it struck, and how hard
    // a heavy blow to the head can tear a helmet off; it lies where it lands
    const hd = crit && !d.noHelm ? gearLook(d.g).head : 0;
    if (hd && chance(0.4)) {
      d.noHelm = true;
      B.props.push({ x0: d.x, y0: d.y, x: clamp(d.x + a.facing * rand(10, 22), B.field.x0, B.field.x1), y: clamp(d.y + rand(-5, 6), B.field.y0, B.field.y1), t: B.clock,
        col: hd >= 3 ? '#b4bec8' : hd === 2 ? '#dcae48' : '#b98a34', crest: d.g.cls === 'hoplomachus' ? '#f0ead8' : d.g.cls === 'murmillo' || d.g.cls === 'thraex' ? B.col[d.team] : null });
      fxText(B, d, 'helmet torn off', '#ffd24a');
      feed(B, `${a.g.name} knocks the helmet from ${d.g.name}'s head`, a.team);
      B.exc += 0.04 * a.show;
    }
    if (crit && a.show > 1.2) { a.flourish = 0.7; B.exc += 0.03; }       // a showman plays to the stands
  }

  if (d.hp <= 0) { knockDown(B, d, a); return 'down'; }

  // wounds
  if (!blocked && o.ham && !d.hamstrung) { d.hamstrung = true; fxText(B, d, 'hamstrung', '#ffd24a'); feed(B, `${a.g.name} hamstrings ${d.g.name}`, a.team); }
  // (a blow sent a way may make the wound it was sent to make: AIMS)
  const A = o.aim, sent = blocked || !A ? -1 : A.bleed && Math.random() < A.bleed ? 0 : A.ham && !d.hamstrung && Math.random() < A.ham ? 0.5 : A.arm && !d.armWound && Math.random() < A.arm ? 0.7 : -1;
  if (!blocked && (crit || o.bleed || sent >= 0)) {
    const r = o.bleed ? 0 : sent >= 0 ? sent : Math.random();
    // good armour on the right part of the body can turn a wound aside
    const res = r < 0.4 ? d.bleedRes : r < 0.6 ? d.hamRes : r < 0.8 ? d.armRes : 0;
    if (r < 0.8 && Math.random() < res) fxText(B, d, 'armour holds', '#c9d1d9');
    else if (r < 0.4) {
      d.bleed += Math.max(1.2, dmg * 0.09) * (o.bleed > 1 ? o.bleed : 1); d.bleedT = 6; d.bleedBy = a;
      fxText(B, d, 'bleeding', '#ff6a5a');
      if (crit) feed(B, `${a.g.name} opens a vein on ${d.g.name}`, a.team);
    } else if (r < 0.6 && !d.hamstrung) {
      d.hamstrung = true;
      fxText(B, d, 'hamstrung', '#ffd24a');
      feed(B, `${a.g.name} hamstrings ${d.g.name}`, a.team);
    } else if (r < 0.8 && !d.armWound) {
      d.armWound = true;
      fxText(B, d, 'arm wound', '#ffb04a');
      feed(B, `${a.g.name} cuts ${d.g.name}'s sword arm`, a.team);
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
//   And a man fighting aggressively drives his man: his blows throw WALL_DRIVE as far.
// How long a man is seen to stagger from a blow that landed, and to slip one that did not; and how long he is going
// down (FALL_TIME: his knees go, he pitches over, and for the last FALL_LIE of it he is on the sand and settling).
// None of them changes anything in the fight: they are only for the picture (sprPose), and they hold through the
// hold of a hard blow.
const HIT_TIME = 0.46, SLIP_TIME = 0.36, FALL_TIME = 0.66, FALL_LIE = 0.16;
const WALL_NEAR = 9, WALL_SLAM = 12, WALL_HURT = 0.1, WALL_DODGE = 0.6, WALL_DRIVE = 1.15, WALL_STR = 0.04, WALL_OUT = 1.1, WALL_FEET = 0.5, KX_DRAG = Math.log(500);
// Which wall he is close to: -1 the left, 1 the right, 0 neither.
function wallSide(B, f) { const F = B.field; return F.wild ? 0 : f.x - F.x0 < WALL_NEAR ? -1 : F.x1 - f.x < WALL_NEAR ? 1 : 0; }
// His back is to the wall, as far as this foe goes: the wall is close behind him and the foe is on the open side.
function backToWall(B, d, a) { const w = wallSide(B, d); return w !== 0 && !!a && (a.x - d.x) * w < 0; }
// Would a throw of this strength from this man put him on the wall, still going fast enough to be hurt by it?
function wallThrow(B, a, d, kb) {
  const F = B.field; if (F.wild || !kb) return false;
  const dir = d.x >= a.x ? 1 : -1, gap = dir > 0 ? F.x1 - d.x : d.x - F.x0;
  return kb * (a.tactic === 'aggressive' ? WALL_DRIVE : 1) - KX_DRAG * gap >= WALL_SLAM;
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
  fxText(B, f, 'into the wall ' + dmg, '#ffd24a', true); B.texts[B.texts.length - 1].x -= side * 18;      // said a little way in from the wall, so that it can all be read
  snd(B, 'block', 1.3, f, 'big'); snd(B, 'stun', 1, f);
  fxDust(B, f.x, f.y, 6); vfx(B, { k: 'puff', under: true, x: f.x + side * 2, y: f.y, r: 9, n: 6, seed: rand(0, 6), dur: 0.6 });
  vfx(B, { k: 'ring', under: true, x: f.x, y: f.y, r: 10, col: '#ffe27a', dur: 0.3 });
  feed(B, by ? `${by.g.name} throws ${f.g.name} against the wall` : `${f.g.name} is thrown against the wall`, by ? by.team : 1 - f.team, 'hit');
  if (by && f.hp < f.maxHp * 0.22) tryYield(B, f, by);      // and a man with nothing left may give it up there
}

// ---------- the plan ----------
// He goes over to another way of fighting. What changes is what the two ways differ by, so that anything the fight has
// since done to his figures (a friend beside him, a rival) is kept.
const STANCE_SAY = { aggressive: 'presses', defensive: 'guards', showman: 'plays to the crowd', balanced: 'settles' };
function setStance(B, f, T) {
  const a = f.stances[f.tactic], b = f.stances[T];
  if (!a || !b || f.tactic === T) return false;
  f.dmg *= b.dmg / a.dmg; f.atkTime *= b.atkTime / a.atkTime; f.show *= b.show / a.show;
  f.dodge = Math.max(0, f.dodge + b.dodge - a.dodge); f.block = Math.max(0, f.block + b.block - a.block); f.feintP = b.feintP;
  f.tactic = T; f.stanceT = B.time; f.shifts = (f.shifts || 0) + 1;
  fxText(B, f, STANCE_SAY[T] || T, '#e8d7a0');
  if (f.team === 0 && !f.shiftSaid) { f.shiftSaid = true; feed(B, `${f.g.name} ${T === 'defensive' ? 'goes over to his guard' : T === 'aggressive' ? 'goes at his man' : T === 'showman' ? 'plays to the stands' : 'settles to his work'}, as he was told`, 0, 'note'); }
  return true;
}
// What his plan asks of him just now. He does not change his mind twice in a second and a half.
function planWant(B, f) {
  const P = f.plan, t = f.target;
  let want = f.base;
  if (P.open !== 'usual' && B.time < PLAN_OPEN) want = PLAN_STANCE[P.open];
  if (P.ahead !== 'usual' && t && !out(t) && t.hp < t.maxHp * PLAN_FAILING && f.hp > f.maxHp * PLAN_SOUND) want = PLAN_STANCE[P.ahead];
  if (P.hurt !== 'usual' && f.hp < f.maxHp * PLAN_HURT) want = PLAN_STANCE[P.hurt];
  return want;
}
function planStep(B, f) {
  const want = planWant(B, f);
  if (want !== f.tactic && B.time - f.stanceT >= 1.5) setStance(B, f, want);
}
// How much nearer a foe counts for a man told whom to go for. (There is no order to go for the most dangerous man, or for
// whoever is on a friend: tried, the first had all three of a side on one man and won two fights in three, and the second lost.
// Setting the whole side on a man is the lanista's to do from the rail: markFoe.)
function planLean(B, f, o) {
  if (f.prey) { if (out(f.prey)) f.prey = null; else return o === f.prey ? PLAN_PREY : 0; }      // his man, named on the sand: until that man is down
  const p = f.plan.prey;
  if (p === 'hurt') return (1 - o.hp / o.maxHp) * 70;
  return 0;
}
// One man of the player's is given one man of theirs, before the fight (main.js): he counts so much the nearer that it
// is him he goes to, though a friend being cut down or a man he hates may still draw him off. Named twice, it is unsaid.
const PLAN_PREY = 60;
function setPrey(B, f, o) {
  if (!f || f.g.beast || out(f)) return false;
  if (!o || out(o) || o.team === f.team) { f.prey = null; return false; }
  f.prey = f.prey === o ? null : o; f.retarget = 0;
  return true;
}
// The man he will go to as things stand: the one he was given, or else whoever his own choosing would light on first.
function planFoe(B, f) {
  if (f.prey && !out(f.prey)) return f.prey;
  let best = null, bd = 1e9;
  for (const o of B.fighters) {
    if (o.team === f.team || out(o)) continue;
    const dd = Math.hypot(o.x - f.x, (o.y - f.y) * 1.3) - (f.plan && f.plan.prey === 'hurt' ? (1 - o.hp / o.maxHp) * 70 : 0);
    if (dd < bd) { bd = dd; best = o; }
  }
  return best;
}
// His figures as they would be under another way of fighting, by the same rule setStance changes them.
function asStance(f, T) {
  const a = f.stances[f.tactic], b = f.stances[T] || a;
  return { dmg: f.dmg * b.dmg / a.dmg, atkTime: f.atkTime * b.atkTime / a.atkTime, show: f.show * b.show / a.show,
    dodge: Math.max(0, f.dodge + b.dodge - a.dodge), block: Math.max(0, f.block + b.block - a.block) };
}
// What plain blows come to in a second, one man on another, on the average: aim, the other's feet and shield, his
// armour, the edge of style and the telling blow. (Abilities, feints, the wall and a man at his back are left out of it.)
function blowRate(a, A, d, D) {
  const hit = clamp(a.acc, 0, 1) * (1 - clamp(D.dodge, 0, 0.95));
  const raw = A.dmg * (a.armWound ? ARM_WOUND : 1) * styleEdge(a.style, d.style) * (1 - (d.resist || 0));
  const pc = clamp(critOdds(a, d), 0, 1), pb = clamp(D.block * (a.g.traits.includes('undershield') ? UNDER_SHIELD : 1), 0, 1);
  const land = (m, blk) => Math.max(1, raw * m * (blk ? BLOCK_LETS : 1) - d.armor * (blk ? BLOCK_ARMOR : 1));
  const avg = (1 - pc) * ((1 - pb) * land(1, false) + pb * land(1, true)) + pc * ((1 - pb) * land(a.critMult, false) + pb * land(a.critMult, true));
  return hit * avg / Math.max(0.2, A.atkTime);
}
// Fighting way T against the man o: what he gives and takes in a second, and how both stand to his standing order.
function planOdds(f, o, T) {
  const me = asStance(f, T), base = asStance(f, f.base), him = asStance(o, o.tactic);
  const give = blowRate(f, me, o, him), take = blowRate(o, him, f, me), give0 = blowRate(f, base, o, him), take0 = blowRate(o, him, f, base);
  return { give, take, dGive: give / give0 - 1, dTake: take / take0 - 1, dShow: me.show / base.show - 1, trade: give / Math.max(0.01, take), same: T === f.base };
}
// What the figures say for each line of his plan, against the man he will meet. At the start, whichever way gives most
// for what it takes. Badly hurt, where a beaten man may be spared, his guard, since a man who lasts may live; where none
// is spared, whichever way trades best. His man failing, the crowd if he is far the stronger and no one's life hangs on
// it, and otherwise an end to it if that trades better.
function planAdvice(B, f) {
  const o = planFoe(B, f), adv = { open: 'usual', hurt: 'usual', ahead: 'usual' };
  if (!o) return adv;
  const od = k => planOdds(f, o, PLAN_STANCE[k] || f.base), t0 = planOdds(f, o, f.base).trade, better = k => od(k).trade > t0 * 1.04;
  const top = ks => ks.reduce((b, k) => od(k).trade > od(b).trade ? k : b);
  { const k = top(['rush', 'wait']); if (better(k)) adv.open = k; }
  if (B.death || B.hunt || o.g.beast) { const k = top(['guard', 'all']); if (better(k)) adv.hurt = k; }
  else if (f.base !== 'defensive') adv.hurt = 'guard';
  const margin = (f.hp / o.hp) * t0;
  if (!B.death && !B.hunt && margin > 1.5 && f.base !== 'showman') adv.ahead = 'show';
  else if (better('finish')) adv.ahead = 'finish';
  return adv;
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
//   After an ability he is ABIL_RECOVER of his time coming back, where it was six tenths; a riposte is RIPOSTE
//   seconds in coming, less his gathering; and a man who believes a feint is open for FEINT_OPEN seconds and the
//   feinter's gathering besides, which is as much longer as the true blow is in coming.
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
const ABIL_RECOVER = 0.45, FEINT_OPEN = 0.9, BROKEN = 0.3, RIPOSTE = 0.1, STEP_IN = 1;
// (head: how much of the making is done already. swingN: which of his two blows this is, sprPose. dodged: nobody has stepped out of it yet.)
function startMove(f, move, t, head) { f.state = 'windup'; f.move = move; f.t = t - (head || 0); f.t0 = t; f.swingN = ((f.swingN | 0) + 1) & 1; f.dodged = null; f.domed = null; f.domeK = 0; f.asked = false; f.bend = 0; f.heft = 0; f.swingK = null; f.aimHeld = 0; f.aimK = null; f.slowBy = 0; }
// How much of his gathering he has done before he begins: as long as he has stood ready, less the moment it took to see that he was.
function gathered(f, dt) { return clamp(-f.cd - dt, 0, f.atkTime * GATHER); }
// How long before his blow lands his arm goes: the making of it, less the gathering.
function armTime(f) { return f.t0 * (1 - GATHER / WIND_UP); }
function gatherOn(f, dt) { if (f.state === 'windup' && f.t > armTime(f)) f.t = Math.max(armTime(f), f.t - dt); }

// ---------- the man the player fights as ----------
// Where the player is fighting with his own hands (B.hands), one man of his is his to move: B.me. He goes where he
// is sent, strikes when he is told to, at the man he has been set to face, answers the blows that are made at
// him, and steps out of the way of one. Everything else is as it is for any man, and is still decided
// the way it always was: his aim, the weight of his arm, the other man's feet and shield, the dice. The hands choose
// the moment and the place, and that is all they choose. What they are worth:
//   Left alone he is a little worse off than a man fighting for himself: his own feet and shield do only HERO_PASSIVE
//   of what they would, since he is waiting to be told.
//   A blow made at him is held for his answer, and a blow of his own for the other man's: the moment, below.
//   A step aside takes him clear: for STEP_SAFE seconds a plain blow at him misses outright, and so does one that
//   was already being made ready when he stepped, however long it is in coming (a blow is long enough in the making
//   now that a step taken when it is first seen would otherwise be over before it arrived). Then it is STEP_REST
//   seconds before he has another in him, less for a quick man (STEP_AGI a point of Agility) and never less than
//   STEP_LEAST; half as long again on a cut leg; and there is none at all in a net. (An ability is not stepped out
//   of for nothing. That is an answer, and it is paid for: abilities.js.)
//   He gives ground slower than he comes on (BACK_FEET of his pace, going straight back from the man he faces), so he cannot walk out
//   of a fight; nor out of a blow, since one begun within reach of him comes on after him (HERO_CHASE).
// A fight with nobody's hands in it (one being worked out, or only watched) has no such man: B.me is null, and every
// one of these rules is out of it.
// (These figures are held to what tools/hands.js measures, a scripted player against men of the same worth, four
// hundred fights: left to walk in and strike, with no answer to anything, 38 fights won in a hundred touching the
// button and 32 holding it down, where a man fighting for himself wins 49; played carefully, with a dome put up a
// third of a second into most of the blows held over him, 95, and against a man worth a third more 74 where a man
// fighting for himself wins 14; answering with the step aside alone, as a man at the keys must, 60 and 18. Keeping to
// the end of his reach and backing off between blows wins 33, and running away none to speak of. Every blow at him is
// the whole of WIND_UP in the making, where another man's is gathered for as long as the striker has stood ready
// (gathered).)
const HERO_PASSIVE = 0.9;
const STEP_TIME = 0.24, STEP_SAFE = 0.36, STEP_PACE = 2.6, STEP_REST = 3.6, STEP_AGI = 0.1, STEP_LEAST = 1, BACK_FEET = 0.7, HERO_CHASE = 10;
// A blow coming at him is told: a ring over the head of the man who has begun it, filling as his arm comes round.
// Made, and about to fall, it is held there for his answer: the moment, below.
const statOf = (f, k) => (f.g.stats && f.g.stats[k]) || 0;
// The blows now on their way to the player's man.
const tolds = B => B.me ? B.fighters.filter(o => o.team !== B.me.team && !out(o) && o.state === 'windup' && o.move === 'strike' && o.target === B.me) : [];
// Where the ring over a man who has begun a blow at him is on the picture (1280 by 720), and how big: it is drawn
// there, and the steward points at it the first time there is one (f_ring, main.js). It stands higher over a marked man, clear of his mark.
const TOLD_R = 5.2, toldUp = (B, o) => o === B.marked ? 22 : 14;
function toldAt(B, o) { const V = B.view || { z: 1, ox: 0, oy: 0 }; return { x: o.x * WORLD * V.z + V.ox, y: (o.y * WORLD - o.tall * FINE - toldUp(B, o) * SCALE) * V.z + V.oy, r: TOLD_R * SCALE * V.z }; }
const KEY_HOLD = 0.25, CAST_HOLD = 0.5;      // a key pressed a moment too soon still counts, for this long
// And one pressed while he could do nothing about it (in the middle of a blow or a step, stunned, his arm not yet back)
// is kept until he can, for as long as PRESS_KEEP: the KEY_HOLD of it is counted only from when he is free.
// A blow he has begun he may still break off with a step aside, until the stroke itself: while more
// than BREAK_OFF of its making is left. His own blow begins with a short step in (LUNGE), so that the press is seen at once.
const PRESS_KEEP = 1.2, BREAK_OFF = 0.28, LUNGE = 16;
// His own blow is quicker in the making than another man's and longer in the coming back, so that it lands sooner
// after it is asked for and he strikes no oftener: HERO_WIND of his time, where another's is WIND_UP, and the rest of
// it coming back. And while he makes it his feet are still his own, at WIND_FEET of his pace.
const HERO_WIND = 0.15, WIND_FEET = 0.4;
// A heavy blow. The strike button still held down when his blow is made, he does not let it go: he gathers it
// (f.heft, from nothing to 1), for as long as HEAVY_TIME of his time, and it goes when the button is let go or the
// gathering is full. It is as much harder as it was gathered, up to HEAVY_DMG, and he is as much longer coming back from it,
// up to HEAVY_REST of his time: so that blow for blow, gathering gives less in a second than striking. What it buys is
// in the full one: no shield turns it, and it throws the man HEAVY_KB, which near the wall is onto the wall.
// While he gathers he may still break it off for a step, and it is given up for his dome; and a blow that lands on
// him breaks it for him. A blow gathered to the full is held for the other man's answer like any other (the moment,
// below), and his dome turns it though his shield does not; and thrown off it he is the longer coming back, as he is
// from the blow. So it is the blow for a man who cannot answer: one just thrown off a dome, shoved, stunned or netted.
// (tools/hands.js, four hundred fights each: the careful player wins 96 in a hundred gathering every blow, 96
// gathering only those at a man who cannot answer, and 95 gathering none; against a man worth a third more, 81, 80
// and 74. The man who only walks in and answers nothing wins 32 holding the button down and 38 touching it, where a
// man fighting for himself wins 49. While no dome turned a full one, gathering every blow won 97 and 89, and no way
// of paying for it in time or in weight mended that without sinking the man who answers nothing to 18 or 28: what
// it was worth was all in the man's having no answer to it. A full one is his time and seven tenths again from one
// to the next.)
const HEAVY_TIME = 0.45, HEAVY_DMG = 1.5, HEAVY_REST = 0.25, HEAVY_KB = 70;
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
// that comes in past the dome, or is not answered, is left to the dice as any man's is. Space is his other answer: a
// step, if he has one in him, takes him clear of the blow, and throws nobody off.
// Two blows that fall together (the second within MOMENT_JOIN seconds of the first) are held in the one moment, and
// the one dome must do for both.
// His own blow at a man is held the same way, for MOMENT_OWN seconds: the way his mouse was really drawn is shown
// (handAim's path), and the man answers it for himself (foeDome).
// No beast is in any of this, nor an ability, which has its own answers; and
// a man fighting for himself who is stunned, netted, off his balance or still thrown off a dome answers nothing, so
// that a blow at him is not held at all: that is the opening a dome makes. (The player's own man, with a hand to
// answer for him, is stopped only by a stun or a net.) A fight with nobody's hands in it has no moments.
// (tools/hands.js, four hundred fights each against a man of the same worth: the careful player, who answers a third
// of a second in, misses one blow in seven, puts one dome in ten a quarter round from the blow and the rest within
// thirty degrees of it, turns 78 in a hundred of the blows held over him and wins 97 fights, and 76 against a man
// worth a third more; one who answers six tenths of a second in turns 61 and wins 83 and 46; one who never errs wins
// 98 and 92. A man of the same worth turns 34 in a hundred of the careful player's plain blows, and 24 of blows
// hooked round. With the least of domes 50 degrees round, as it was while a dome went up on one of four sides only,
// the careful player won 83 against the man worth a third more, where he had won 74: a sliver that turned whatever
// it was raised roughly against cost nothing to raise late.)
const MOMENT_TIME = 0.8, MOMENT_SKL = 0.05, MOMENT_MIN = 0.4, MOMENT_MAX = 1.4, MOMENT_EASE = 0.15, MOMENT_BEAT = 0.2, MOMENT_OWN = 0.33, MOMENT_JOIN = 0.12, MOMENT_FADE = 0.4;
const DOME_MIN = 30, DOME_MAX = 150, DOME_SHIELD = 100;
const TURN_OFF = 2, TURN_OPEN = 3, TURN_STR = 0.05, TURN_SHIELD = 1.5, TURN_MOST = 4, TURN_REEL = 1.5, TURN_BACK = 1.1;
const momentTime = (a, d) => clamp(MOMENT_TIME * (1 + (statOf(d, 'skl') - statOf(a, 'skl')) * MOMENT_SKL), MOMENT_MIN, MOMENT_MAX);
const domeWidth = (d, k) => DOME_MIN + (DOME_MAX - DOME_MIN) * k + (d.block + (d.buff && d.buff.block || 0)) * DOME_SHIELD;
const turnOff = (a, d, k) => TURN_OFF + (clamp(TURN_OPEN + (statOf(d, 'str') - statOf(a, 'str')) * TURN_STR + d.block * TURN_SHIELD, TURN_OFF, TURN_MOST) - TURN_OFF) * k;
// Ways are in degrees round a man as the picture shows him: 0 on his right, 90 above him, 180 on his left, 270 below.
// How far round it is from one to another; and whether a dome is in the way of a blow that comes in from there.
const roundFrom = (a, b) => { const x = Math.abs(a - b) % 360; return x > 180 ? 360 - x : x; };
const domeMeets = (dome, from) => !!dome && !dome.step && roundFrom(dome.way, from) <= dome.width / 2;
// A way said by a hand: any number of degrees, brought round into the circle. Anything else is no way at all.
const wayOf = w => typeof w === 'number' && isFinite(w) ? ((w % 360) + 360) % 360 : null;
// A blow may be made any way round. Its turn is how far round it is from a thrust, in degrees: 0 a thrust, which
// comes in from the striker's own side; 90 an overhead blow, from above; 180 a low cut, from the far side of the man;
// 270 a rising cut, from below. Between two of them it is part the one and part the other (aimMix), and is called by the nearer (aimKind).
const AIM_TURN = { thrust: 0, over: 90, low: 180, rise: 270 }, AIM_ROUND = ['thrust', 'over', 'low', 'rise'];
const aimKind = turn => turn == null ? null : AIM_ROUND[Math.round(turn / 90) % 4];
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
  const from = blowFrom(blowTurn(B, f), f, t), r = from * Math.PI / 180, pts = [];
  for (let i = 0; i <= 8; i++) { const k = 1 - i / 8, bow = Math.sin(Math.PI * k) * 0.12; pts.push([Math.cos(r) * k - Math.sin(r) * bow, -Math.sin(r) * k - Math.cos(r) * bow]); }
  return { from, from0: from, pts };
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
  if (f.asked || !B.hands || !B.me || B.over || f.move !== 'strike' || f.g.beast || t.g.beast || out(t)) return false;
  const mine = t === B.me;
  if (!mine && (f !== B.me || dist > f.reach * 1.4 || cannot(t))) return false;
  if (mine && (t.stun > 0 || t.snare > 0 || t.sideT > 0 || t.safeT > 0 || f.dodged === t || t.combo || dist > f.reach * 1.4 + HERO_CHASE)) return false;
  f.asked = true;
  const s = swipeOf(B, f, t), M = B.moment = { mine, d: t, blows: [{ f, from: s.from, pts: s.pts }], dur: mine ? momentTime(f, t) : MOMENT_OWN, left: 0, said: mine ? null : foeDome(f, t, s), shut: 0, age: 0 };
  M.left = M.dur;
  if (mine) for (const o of tolds(B)) if (o !== f && !o.asked && !o.g.beast && o.t <= MOMENT_JOIN && Math.hypot(o.x - t.x, o.y - t.y) <= o.reach * 1.4 + HERO_CHASE) { const q = swipeOf(B, o, t); o.asked = true; o.t = 0; M.blows.push({ f: o, from: q.from, pts: q.pts }); }
  snd(B, 'moment', 1, t);
  return true;
}
// The moment goes by, in seconds by the clock on the wall. While it lasts (true) nobody moves. Over, each blow in it
// is one the dome met or is not (f.domed, and how much of a dome: f.domeK), or one he stepped clear of, and goes on.
function stepMoment(B, dt) {
  const M = B.moment; M.age += dt;
  const held = !out(M.d) && M.blows.some(b => !out(b.f)) && B.hands && (M.mine ? B.me === M.d : B.me === M.blows[0].f);
  if (held) { if (M.said && M.mine) { M.shut -= dt; if (M.shut > 0) return true; } else { M.left -= dt; if (M.left > 0) return true; } }
  for (const b of M.blows) { if (!held) continue; if (M.said && M.said.step) b.f.dodged = M.d; else if (domeMeets(M.said, b.from)) { b.f.domed = M.d; b.f.domeK = M.said.k; b.met = true; } }
  B.moment = null; B.momentWas = M;
  return false;
}
// A feint: a false start that costs little, and leaves a man who believes it open to the true blow. The better the
// other man's skill, the likelier he is to read it for what it is.
function feintAt(B, f, t) {
  f.feinted = true; f.cd = f.atkTime * 0.3; f.atkAnim = 0.6; f.feintT = f.feint0 = f.cd;
  if (Math.random() < clamp(0.25 + t.g.stats.skl * 0.022, 0, 0.8)) fxText(B, t, 'reads it', '#cfc6b4');
  else { t.open = FEINT_OPEN + f.atkTime * GATHER; fxText(B, f, 'feint', '#e8d7a0'); }
}
// The blow he was in the middle of making is given up: for his answer, or for a step aside.
function giveUp(B, f) { if (f.state !== 'windup') return; f.state = 'ready'; f.move = null; f.cd = 0; f.heft = 0; f.swingN = ((f.swingN | 0) + 1) & 1; f.broke = (f.broke || 0) + 1; B.inp.hitT = 0; f.snapT = 0.1; }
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
// Drawn any way between two of these, it is a blow between the two (aimMix).
// dmg and acc are what his damage and his aim are multiplied by; bleed, daze, arm and ham the chance of each on a blow
// that lands unblocked (good armour on that part of him may still turn the wound aside, as it does one from a telling blow).
// (tools/hands.js, four hundred fights each, a careful player sending every blow of his the one way: thrusts win 95 in
// a hundred, overhead blows 95, rising cuts 96, low cuts 89, and blows sent halfway between a thrust and an overhead
// blow 96, where his usual blows win 97. None of them is the way
// to win; the low cut least of all, which is for the once it takes to lame a man and not for the whole of a fight.)
// word is what is said over him as he makes it, and may what is written under it on the rose (drawRose).
const AIMS = {
  thrust: { name: 'thrust', word: 'thrust', may: 'bleeds', dmg: 0.9, acc: 1, bleed: 0.35 },
  over: { name: 'overhead blow', word: 'overhead', may: 'dazes', dmg: 1.15, acc: 0.85, daze: 0.3 },
  rise: { name: 'rising cut', word: 'rising cut', may: 'cuts the arm', dmg: 0.85, acc: 1, under: 0.5, arm: 0.3 },
  low: { name: 'low cut', word: 'low cut', may: 'lames', dmg: 0.7, acc: 0.85, ham: 0.35 },
};
// What a blow of that turn is (AIM_TURN). Made square, it is wholly one of the four. Between two of them it is part
// the one and part the other, by how far round it is from each (part): its weight, its aim and what a shield meets of
// it lie between theirs, and each wound it may make is as much the less likely. k is the nearer, which it is called by.
function aimMix(turn) {
  const q = turn / 90, i = Math.floor(q) % 4, w = q - Math.floor(q), ka = AIM_ROUND[i], kb = AIM_ROUND[(i + 1) % 4], a = AIMS[ka], b = AIMS[kb], k = aimKind(turn);
  const mix = (n, none) => (a[n] || none) * (1 - w) + (b[n] || none) * w;
  return { k, name: AIMS[k].name, word: AIMS[k].word, part: { [ka]: 1 - w, [kb]: w }, dmg: mix('dmg', 1), acc: mix('acc', 1), under: mix('under', 1), bleed: mix('bleed', 0), daze: mix('daze', 0), arm: mix('arm', 0), ham: mix('ham', 0) };
}
// The mouse still on its way when his blow is made (handAim's moving), and no way yet said, the blow waits for it: as
// long as AIM_WAIT, and no longer. A mouse that is still loses nothing by it.
const AIM_WAIT = 0.1;
const DAZE = 0.5;
// What is seen of each, for a man of each school: the nearest of the blows his school is drawn making (SWING).
const AIM_SWING = {
  thrust: { murmillo: 'thrust', thraex: 'thrust', hoplomachus: 'under', retiarius: 'under', dimachaerus: 'left' },
  over: { murmillo: 'hack', thraex: 'hook', hoplomachus: 'over', retiarius: 'rake', dimachaerus: 'cut' },
  rise: { murmillo: 'rise', thraex: 'rise', hoplomachus: 'rise', retiarius: 'rise', dimachaerus: 'rise' },
  low: { murmillo: 'low', thraex: 'low', hoplomachus: 'low', retiarius: 'low', dimachaerus: 'low' },
};
// And what is seen of it in the air, where his school's own blow would not show which it was: a line straight in, an
// arc that climbs, an arc that stays by the sand. (An overhead blow is his school's own, which comes down already.)
const AIM_VFX = { thrust: { jab: 1, up: 22, x0: 12 }, rise: { a0: 2, span: -2.9, r: 17, cx: 4, cy: 24 }, low: { a0: 2.4, span: -1.9, r: 17, cx: 3, cy: 22 } };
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
function sendBlow(f, k, atMe) { f.aimK = k || null; if (k === 'low') f.swingK = 'low'; f.bend = atMe && !f.g.beast ? (Math.random() * 2 - 1) * Math.min(BEND_MOST, statOf(f, 'skl') * BEND_SKL) : 0; if (k === 'over') { const more = f.t0 * (OVER_SLOW - 1); f.t += more; f.t0 += more; f.slowBy = more; } }
// The turn of the blow he means (AIM_TURN), or null where he means none and it is his usual blow: for the man the
// player fights as, what the way the mouse was drawn comes to for a man facing as he faces; for another, the blow he
// was sent to make, turned as he turned it.
function aimOf(B, f) { if (f !== B.me) return f.aimK ? wayOf(AIM_TURN[f.aimK] + (f.bend || 0)) : null; const w = B.inp.aim; return w == null ? null : f.facing > 0 ? (360 - w) % 360 : (w + 180) % 360; }
// A shove, with his shield or his shoulder (E, or the strike button from behind his guard). It hurts nobody. The man
// within SHOVE_REACH of him is thrown back SHOVE_KB, more by SHOVE_STR for each point of Strength he has over him and
// by SHOVE_SHIELD if he carries a shield, between SHOVE_MIN and SHOVE_MAX (a beast only SHOVE_BEAST of that): onto
// the wall, if the wall is near. The man is off his balance for SHOVE_OPEN seconds, as after a feint he believed.
// His own arm is SHOVE_ARM of his time making ready again, and it is SHOVE_REST seconds before he has another shove in him.
const SHOVE_REACH = 17, SHOVE_KB = 55, SHOVE_STR = 2, SHOVE_SHIELD = 10, SHOVE_MIN = 30, SHOVE_MAX = 90, SHOVE_BEAST = 0.4, SHOVE_OPEN = 0.8, SHOVE_STUN = 0.2, SHOVE_ARM = 0.3, SHOVE_REST = 4, SHOVE_KEEP = 0.5;
// A step aside takes him clear of a blow that is no more than STEP_AHEAD seconds from landing. Taken sooner than
// that it is only as good as the STEP_SAFE seconds it lasts and the ground it covers.
const STEP_AHEAD = 0.2;
// Whom the player may fight as: a man of his own who is still on his feet.
const myMen = B => B.fighters.filter(f => f.team === 0 && !f.g.beast && !out(f));
const stepRest = f => Math.max(STEP_LEAST, STEP_REST - f.g.stats.agi * STEP_AGI) * (f.hamstrung ? 1.5 : 1);
// He may change his mind about which man he is while the fight is young (SWAP_TIME seconds) and the man he has is
// untouched: has struck at nobody, and has not been hurt.
const SWAP_TIME = 10;
const maySwap = B => !!(B.hands && B.me && !B.over && !B.take && B.intro <= 0 && B.time < SWAP_TIME && !B.me.swings && B.me.hp >= B.me.maxHp && myMen(B).length > 1);
// The player's hands go to this man (or, given nobody, to no one).
function fightAs(B, f) {
  const was = B.me, I = B.inp;
  if (was && was !== f) { was.sideT = 0; was.safeT = 0; was.lock = null; was.retarget = 0; }
  I.hitT = I.sideT = I.shoveT = I.castT = 0; I.cast = -1; I.aim = null; I.aimMove = false; I.aimDone = false; I.path = null; I.rose = null;
  if (!f || f.team !== 0 || f.g.beast || out(f)) { B.me = null; return false; }
  if (was !== f) { f.sideT = 0; f.safeT = 0; f.sideCd = 0; f.lock = null; }
  B.me = f; B.meWas = f; B.take = null;
  return true;
}
// The player takes his hands out of the fight, or puts them back in. (Back in, the fight asks whom: stepBattle.)
function setHands(B, on) {
  B.hands = !!on;
  if (!on) { fightAs(B, null); B.take = null; }
  return B.hands;
}
// What his hands are doing, as main.js hears of it: a key or a button going down, coming up, and which way he is sent.
//   strike, step, shove: as they say (strike is held; a step or a shove is one press)     cast: his ability number n
// While an ability is coming at him and the fight is holding for his answer, strike, step and guard (the right
// button, which is nothing else to him) are his answer to it. While a blow is held over him (the moment), a step is
// his answer to that, if he has one in him; his other answer is handWard.
function handDown(B, k, n) {
  const I = B.inp, w = B.answer, M = B.moment;
  if (w && w.t === B.me) { if (w.left < w.dur - ANSWER_GRACE) { const a = k === 'strike' ? 'first' : k === 'guard' ? 'brace' : k === 'step' ? 'slip' : null; if (a) w.said = a; } }
  else if (M && M.mine && k === 'step') { const f = B.me; if (!M.said && f.sideCd <= 0 && f.snare <= 0) { M.said = { step: true }; giveUp(B, f); I.sideT = KEY_HOLD; I.sideB = PRESS_KEEP; } }
  else if (k === 'shove') I.shoveT = SHOVE_KEEP;
  else if (k === 'strike') { I.hitT = KEY_HOLD; I.hitB = PRESS_KEEP; }
  else if (k === 'step') { I.sideT = KEY_HOLD; I.sideB = PRESS_KEEP; }
  else if (k === 'cast') { I.cast = n | 0; I.castT = CAST_HOLD; }
  if (k === 'strike') { I.strike = true; I.aim = null; I.aimMove = false; I.aimDone = false; I.path = null; }      // (a new press: nothing has been drawn yet)
}
function handUp(B, k) {
  const I = B.inp;
  if (k === 'strike') I.strike = false; else if (!k) { I.strike = false; I.mx = I.my = 0; I.aimMove = false; I.rose = null; }
}
// Which way the mouse has been drawn since the strike button went down, in degrees as ways are counted (0 to the right, 90 up, 180 to the left, 270 down, and anything between): or not far enough to say.
// moving: the mouse is still on its way somewhere, and has not got there (AIM_WAIT).
// path: the line it has been drawn along, as points [x, y] counted from where the button went down, in widths of the picture and y downwards: kept with the way it says (swipeOf).
// (Once the blow it was for has gone, with the button up, the hand's following through says nothing more: aimDone, until the next press.)
function handAim(B, way, moving, path) { if (B.inp.aimDone) return; B.inp.aim = wayOf(way); B.inp.aimMove = !!moving && B.inp.aim === null; B.inp.path = B.inp.aim !== null && path ? path : null; }
// Where on the picture the strike button went down (u and v, each from nothing to 1 across it and down it) and how far
// the mouse must be drawn from there to say a way (r, of the picture's width): the rose is drawn there (drawRose). Nowhere, and there is none.
// ward: it is the right button that is down, and the rose is that of his answer to a blow (handWard).
function handRose(B, at) { B.inp.rose = at && at.r > 0 ? { u: at.u, v: at.v, r: at.r, ward: !!at.ward } : null; }
function handMove(B, mx, my) { B.inp.mx = mx || 0; B.inp.my = my || 0; }
// The man he faces, and strikes at. Left alone it is whoever is nearest. Named (faceFoe), it is that man until he is out of it.
function faceFoe(B, o) {
  const f = B.me; if (!f) return false;
  if (!o || out(o) || o.team === f.team) { f.lock = null; return false; }
  f.lock = o; f.target = o; f.facing = o.x >= f.x ? 1 : -1;
  return true;
}
// The next foe along, or the one before.
function faceNext(B, dir) {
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
  fxText(B, f, 'holds it', '#ffd24a');
  return true;
}
// One moment of him. (What every man does unasked has been done already: he bleeds, his charge builds, his plan turns him.)
function handAct(B, f, dt) {
  const I = B.inp;
  if (f.sideCd > 0 && f.sideCd <= dt) snd(B, 'stepback', 1, f);      // (his step aside is back, and is heard to be)
  f.sideCd = Math.max(0, f.sideCd - dt); f.safeT = Math.max(0, f.safeT - dt); f.holdT = Math.max(0, (f.holdT || 0) - dt);
  f.shoveCd = Math.max(0, (f.shoveCd || 0) - dt); I.shoveT = Math.max(0, I.shoveT - dt);
  // (what he was asked for while he could not do it waits for him: PRESS_KEEP)
  { const busy = f.stun > 0 || !!f.combo || f.sideT > 0 || f.state === 'windup';
    I.hitB = Math.max(0, (I.hitB || 0) - dt); I.sideB = Math.max(0, (I.sideB || 0) - dt); f.snapT = Math.max(0, (f.snapT || 0) - dt);
    I.hitT = I.hitB > 0 ? (busy || f.cd > 0 ? I.hitT : Math.max(0, I.hitT - dt)) : 0;
    I.sideT = I.sideB > 0 ? (busy ? I.sideT : Math.max(0, I.sideT - dt)) : 0;
    I.castT = Math.max(0, I.castT - dt); }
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
  if (f.stun > 0) { f.stun -= dt; f.combo = null; f.sideT = 0; gatherOn(f, dt); return; }
  if (f.combo) { comboStep(B, f, dt); return; }
  if (f.sideT > 0) {                          // in the middle of a step aside: he goes, and nothing else
    f.sideT -= dt;
    const sp = f.speed * STEP_PACE * (f.hamstrung ? HAMSTRUNG_PACE : 1);
    f.x += f.sideX * sp * dt; f.y += f.sideY * sp * dt * 0.8; f.walk += dt * 14; f.moving = true;
    return;
  }
  if (f.state === 'windup') {                 // a blow begun is gone through with, where he stands: unless he breaks it off while he is still gathering it
    if (!(f.move === 'strike' && (f.t > f.t0 * BREAK_OFF || f.heft > 0) && I.sideT > 0 && f.sideCd <= 0 && f.snare <= 0)) {
      f.t -= dt;
      if (f.move === 'strike') { const k = aimKind(aimOf(B, f)); f.swingK = k ? AIM_SWING[k][f.g.cls] || null : null; }      // (he is seen making the blow he has been sent to make)
      // (made, and the button still down: he gathers it into a heavy blow. Not a blow that has had its moment: that one goes at once.)
      const more = f.t <= 0 && f.move === 'strike' && I.strike && !!t && f.heft < 1 && !f.asked;
      if (more) { f.t = 0; f.heft = Math.min(1, f.heft + dt / (f.atkTime * HEAVY_TIME)); if (f.heft >= 1) snd(B, 'draw', 1.2, f); }
      // (made, the button up, and the mouse still on its way to say which blow: it waits a moment for it)
      const wait = f.t <= 0 && !more && f.move === 'strike' && !I.strike && I.aim == null && I.aimMove && f.aimHeld < AIM_WAIT;
      if (wait) { f.t = 0; f.aimHeld += dt; }
      if (f.t <= 0 && !(more && f.heft < 1) && !wait) { if (!t) { f.state = 'ready'; f.move = null; f.heft = 0; } else if (!askMoment(B, f, t, dist)) performMove(B, f, t, dx, dy, dist); }      // (made: and held a moment for the other man's answer, if he has one to give)
      else { const ml = Math.hypot(I.mx, I.my); if (ml > 0.01) walkBy(f, I.mx / ml, I.my / ml, WIND_FEET * Math.min(1, ml), dt); }      // (he may still shift his feet under it)
      return;
    }
    giveUp(B, f);      // (and the blow he did not strike is the one he strikes next)
  }
  // an ability: when the word is given, and his charge is full. Until then he holds it.
  if (I.castT > 0 && f.charge >= 100) {
    const ab = f.abl[I.cast];
    I.castT = 0; I.cast = -1;
    if (ab) { if (t) f.castAt = t; castAbility(B, f, ab); return; }
  }
  if (B.askAb && f.charge >= 100 && !(f.holdT > 0) && f.abl.length && !B.answer) { B.pick = f; return; }      // his charge is full: the fight stops, and he is asked which
  // a step aside, the way he is going; or, standing still, back from his man
  if (I.sideT > 0 && f.sideCd <= 0 && f.snare <= 0) {
    let sx = I.mx, sy = I.my;
    if (!sx && !sy) { sx = -ux; sy = -uy; }
    const sl = Math.hypot(sx, sy) || 1;
    I.sideT = 0; f.snapT = 0.1;
    f.sideX = sx / sl; f.sideY = sy / sl; f.sideT = STEP_TIME; f.safeT = STEP_SAFE; f.sideCd = stepRest(f); f.sideOf = f.sideCd;
    for (const o of tolds(B)) if (o.t <= STEP_AHEAD) o.dodged = f;      // (and a blow that is nearly on him he is out of, though it land after his step is over; one stepped from too soon comes on after him)
    f.pose = { k: 'step', t: STEP_TIME, dur: STEP_TIME, fx: 0, fy: 0, gx: -f.sideX, gy: -f.sideY * 0.8 };
    fxDust(B, f.x, f.y, 4); snd(B, 'hop', 1, f);
    return;
  }
  if (I.shoveT > 0 && f.shoveCd <= 0 && f.snare <= 0) { I.shoveT = 0; shove(B, f, t, dist); return; }
  if (f.cd <= 0 && (I.strike || I.hitT > 0)) {
    if (t && dist <= f.reach * 1.2 && !f.feinted && t.open <= 0 && Math.random() < f.feintP) {
      // (his feints are his own, as any man's are: a false start, and the true blow after it while the key is still down)
      feintAt(B, f, t); I.hitT = Math.max(I.hitT, f.cd + 0.1);
    } else {
      f.feinted = false; I.hitT = 0; f.swings = (f.swings || 0) + 1;
      startMove(f, 'strike', f.atkTime * HERO_WIND, gathered(f, dt) * HERO_WIND / WIND_UP);
      // (seen and heard at once: a short step in behind it, where there is room for one, and the air of it)
      f.snapT = 0.1; snd(B, 'draw', 1, f); fxDust(B, f.x - f.facing * 2, f.y, 2);
      if (t && dist > f.reach * 0.7) { f.kx += f.facing * LUNGE; f.thrown = null; }
      return;
    }
  }
  const ml = Math.hypot(I.mx, I.my);
  if (ml > 0.01) {
    const mx = I.mx / ml, my = I.my / ml, along = t ? mx * ux + my * uy : 1;
    walkBy(f, mx, my, (along >= 0 ? 1 : 1 + along * (1 - BACK_FEET)) * Math.min(1, ml), dt);
  }
}

// He shoves the man he faces (SHOVE_REACH and the figures with it, above). Out of reach of him, he shoves at the air, and is half as long getting over it.
function shove(B, f, t, dist) {
  f.shoves = (f.shoves || 0) + 1; f.snapT = 0.1; f.cd = Math.max(f.cd, f.atkTime * SHOVE_ARM);
  f.kx += f.facing * LUNGE; f.thrown = null; fxDust(B, f.x, f.y, 3);
  if (!t || out(t) || dist > SHOVE_REACH) { f.shoveCd = f.shoveOf = SHOVE_REST / 2; fxText(B, f, 'shoves at the air', '#cfc6b4'); snd(B, 'miss', 1, f); return false; }
  f.shoveCd = f.shoveOf = SHOVE_REST;
  let kb = clamp(SHOVE_KB + (statOf(f, 'str') - statOf(t, 'str')) * SHOVE_STR + (f.c.shield ? SHOVE_SHIELD : 0), SHOVE_MIN, SHOVE_MAX);
  if (t.g.beast) kb *= SHOVE_BEAST; else if (t.g.traits.includes('rooted')) kb *= 0.5;
  t.kx = f.facing * kb; t.thrown = f; t.open = Math.max(t.open, SHOVE_OPEN); t.stun = Math.max(t.stun, SHOVE_STUN * (1 - t.stunRes));
  t.hitT = HIT_TIME * 0.7; t.hitW = 0.35; t.hitD = f.facing === t.facing ? -1 : 1; f.shoved = (f.shoved || 0) + 1;
  chargeUp(f, 3); B.exc += 0.02 * f.show; B.shake = Math.max(B.shake, 1);
  fxText(B, t, 'shoved', '#ffe9a0'); snd(B, 'block', 1.1, t, f.c.shield);
  vfx(B, { k: 'ward', x: t.x - f.facing * 4, y: t.y, dir: f.facing, size: 1.4, col: '#ffe9a0', dur: 0.4 });
  fxScuff(B, t.x, t.y, f.facing, 7); fxDust(B, t.x - f.facing * 2, t.y, 3);
  if (!f.shoveSaid) { f.shoveSaid = true; feed(B, `${f.g.name} shoves ${t.g.beast ? 'the ' + t.c.name.toLowerCase() : t.g.name} back`, f.team, 'note'); }
  return true;
}

function performMove(B, f, t, dx, dy, dist) {
  f.move = null; f.beaten = false; f.thrownOff = 0;
  const heft = f === B.me ? f.heft || 0 : 0, full = heft >= 1; f.heft = 0;
  const turn = aimOf(B, f), A = turn != null ? aimMix(turn) : null, aimK = A ? A.k : null;      // (and a blow sent a way: AIMS, and what lies between two of them)
  if (f === B.me) { f.swingK = aimK ? AIM_SWING[aimK][f.g.cls] || null : null; if (!B.inp.strike) { B.inp.aim = null; B.inp.aimMove = false; B.inp.aimDone = true; } }
  if (A && (f === B.me || t === B.me)) { fxText(B, f, A.word, '#e8d7a0'); snd(B, 'blow', 1, f, aimK); }      // (said and heard as he makes it, whether or not it lands: his own blows, and those made at him)      // (a blow gathered by the player's hand: HEAVY_TIME)
  // (the man the player fights as cannot walk out of a blow that was begun within reach of him: it comes on after him.
  // And any man's blow follows its man a little way, since he has stood still for the whole making of it: STEP_IN.
  // A beast's does not.)
  if (!out(t) && dist > f.reach * 1.4 && dist <= f.reach * 1.4 + (t === B.me ? HERO_CHASE : f.g.beast ? 0 : f.atkTime * STEP_IN)) {
    const go = dist - f.reach * 1.2;
    f.x = clamp(f.x + dx / dist * go, B.field.x0, B.field.x1); f.y = clamp(f.y + dy / dist * go, B.field.y0, B.field.y1); dist -= go;
    fxDust(B, f.x, f.y, 2);
  }
  // (and a blow he has stepped right away from is a blow stepped clear of, the same as one that passed him by)
  if (!out(t) && (dist <= f.reach * 1.4 || (t === B.me && (t.safeT > 0 || f.dodged === t)))) {
    const dazes = !!A && !!A.daze && Math.random() < A.daze;
    // (a blow gathered to the full goes past any shield: but not through the dome the man raised against it, which turns it as it does any blow)
    const r = resolveAttack(B, f, t, heft > 0 || A ? { mult: (1 + (HEAVY_DMG - 1) * heft) * (A ? A.dmg : 1), kb: full ? HEAVY_KB : 0, unblockable: full && f.domed !== t, aim: A, stun: dazes ? DAZE : 0 } : null);
    if (A) { (f.aims = f.aims || {})[aimK] = (f.aims[aimK] || 0) + 1; if (dazes && r === 'hit') { fxText(B, t, 'dazed', '#ffd24a'); snd(B, 'stun', 1, t); } }
    if (full) { f.heavies = (f.heavies || 0) + 1; if (r === 'hit' || r === 'down') { fxText(B, f, 'heavy blow', '#ffd24a', true); vfx(B, { k: 'push', x: t.x, y: t.y, r: 36, s: 1.8, dur: 0.36 }); B.shake = Math.max(B.shake, 2.5); B.hitstop = Math.max(B.hitstop, 0.06); B.exc += 0.03 * f.show; } }
  }
  f.state = 'ready';
  f.cd = f.atkTime * (f === B.me ? 1 - HERO_WIND + HEAVY_REST * heft : RECOVER) * (f.buff && f.buff.haste ? f.buff.haste : 1);
  if (f.slowBy) { f.cd = Math.max(0.05, f.cd - f.slowBy); f.slowBy = 0; }      // (what an overhead blow was longer in the making, it is shorter coming back)      // (the player's own man: quicker in the making, and so longer coming back)
  // Turned on a dome (the moment), his blow is thrown off it: he is that many times as long coming back from it
  // (turnOff), and is seen thrown back for the first of that.
  if (f.beaten) { const off = f.thrownOff || TURN_OFF; f.beaten = false; f.thrownOff = 0; f.cd *= off; f.beatT = f.beat0 = Math.min(f.cd, TURN_BACK + 0.5 * (off - TURN_OFF) / (TURN_MOST - TURN_OFF)); f.kx = -f.facing * (48 + 16 * (off - TURN_OFF) / (TURN_MOST - TURN_OFF)); f.thrown = null; fxText(B, f, 'thrown off', '#ffe9a0'); fxDust(B, f.x, f.y, 3); }
  if (f.tactic === 'defensive') f.backT = 0.3;
  f.atkAnim = 1; f.slash = 0.12; f.atkAge = 0; f.atkRec = clamp(f.atkTime * 0.25, 0.15, 0.3); f.dodged = null;      // (atkRec: how long he is seen coming back from it: not the whole of a long recovery, or he would stand in his blow)
  if (!f.g.beast) {
    const sv = (f === B.me && aimK && AIM_VFX[aimK]) || ((f.swingK && SWING[f.swingK]) || swingOf(f.g.cls, f.swingN)).vfx;      // (what is seen of it in the air goes with the blow it was: SWING)
    if (sv.jab) vfx(B, { k: 'jab', x: f.x, y: f.y, dir: f.facing, len: sv.len || f.reach, up: sv.up, slope: sv.slope, x0: sv.x0, dur: 0.14 });
    else vfx(B, { k: 'swing', f, x: f.x, y: f.y, dir: f.facing, r: sv.r, a0: sv.a0, span: sv.span, cx: sv.cx, cy: sv.cy, col: '#efe8d2', dur: 0.17 });
  } else vfx(B, { k: 'maul', kind: f.g.cls, x: f.x, y: f.y, dir: f.facing, dur: 0.26 });      // a beast's blow: what it struck with is seen in the air where it struck (drawVfx)
}

function updateFighter(B, f, dt) {
  if (f.pose && ((f.pose.t -= dt) <= 0 || out(f))) f.pose = null;
  f.flash = Math.max(0, f.flash - dt); f.hitT = Math.max(0, f.hitT - dt); f.slipT = Math.max(0, f.slipT - dt); f.beatT = Math.max(0, f.beatT - dt);
  f.atkAnim = Math.max(0, f.atkAnim - dt * 4); f.atkAge = Math.min(9, f.atkAge + dt); f.feintT = Math.max(0, f.feintT - dt);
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
    f.hp -= d; f.bleedT -= dt; f.drip -= dt;
    if (f.bleedBy) f.bleedBy.dmgDealt += d;
    if (f.drip <= 0) { f.drip = 0.3; B.parts.push({ x: f.x + rand(-2, 2), y: f.y + rand(-1, 1), h: 9, vx: rand(-4, 4), vh: 0, col: '#b3261c', s: 2, drip: true }); }
    if (f.bleedT <= 0) f.bleed = 0;
    if (f.hp <= 0) { knockDown(B, f, f.bleedBy, `${f.g.name} collapses from loss of blood`); return; }
  }
  if (f.planned) planStep(B, f);
  chargeUp(f, 3.2 * dt);                               // the charge builds by itself, slowly
  if (f.buff && (f.buff.t -= dt) <= 0) f.buff = null;
  f.weakT = Math.max(0, f.weakT - dt);
  f.snare = Math.max(0, f.snare - dt); f.reel = Math.max(0, f.reel - dt);
  f.cd -= dt; f.retarget -= dt;

  if (B.marked && out(B.marked)) B.marked = null;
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
        if (f.team === 0 && o === B.marked) dd -= 45;      // the man the lanista has set the whole side on
        if (f.planned || f.prey) dd -= planLean(B, f, o);
        if (o.hp < o.maxHp * 0.35) dd -= f.tactic === 'aggressive' || f.g.traits.includes('bloodthirsty') ? 22 : 9;
        if (o.snare > 0 || o.stun > 0.3) dd -= 8;
        const m = o.target;
        if (m && m !== f && m.team === f.team && !out(m) && m.hp < m.maxHp * 0.4) { dd -= f.tactic === 'defensive' ? 26 : 14; c = m; }
      }
      if (dd < bd) { bd = dd; best = o; cover = c; }
    }
    if (cover && best !== f.target && !f.coverSaid) { f.coverSaid = true; feed(B, `${f.g.name} steps in to cover ${cover.g.name}`, f.team); B.exc += 0.03; }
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
    if (!f.feinted && t.open <= 0 && Math.random() < f.feintP) {
      feintAt(B, f, t);
    } else {
      f.feinted = false;
      startMove(f, 'strike', f.atkTime * WIND_UP, t === B.me ? 0 : gathered(f, dt));
      sendBlow(f, meansIt(f, t === B.me), t === B.me);      // (he has gathered for as long as he has stood ready: but the man the player fights as is given the whole of it to read)
    }
  } else if (!f.g.beast && backToWall(B, f, t)) {
    // pinned: he works his way out along the wall, towards whichever end of it has more room, and off it as he goes
    const w = wallSide(B, f), dir = f.wallDir || (f.wallDir = f.y < (B.field.y0 + B.field.y1) / 2 ? 1 : -1);
    if ((dir > 0 && f.y > B.field.y1 - 3) || (dir < 0 && f.y < B.field.y0 + 3)) f.wallDir = -dir;
    walkBy(f, -w * 0.35, f.wallDir, WALL_OUT, dt);
  } else if (f.c.net && dist < f.reach * 0.7 && t.snare <= 0) walkBy(f, -ux, -uy, 0.45, dt);
  else if (f.tactic === 'aggressive' && !f.g.beast) { if (dist > f.reach * 0.65) walkBy(f, ux, uy, 0.3, dt); }       // he crowds his man
  else if ((f.backT > 0 || (f.g.traits.includes('nervous') && f.hp < f.maxHp * 0.3)) && !f.g.beast) {              // he steps out after striking
    f.backT -= dt;
    if (dist < f.reach * 0.95) walkBy(f, -ux, -uy, 0.4, dt);
  }
  else walkBy(f, -uy * f.circle, ux * f.circle, 0.3, dt);
  if (f.wallDir && !wallSide(B, f)) f.wallDir = 0;
}

function stepFx(B, dt) {
  for (const p of B.parts) {
    p.x += p.vx * dt; p.h += p.vh * dt; p.vh -= 160 * dt;
    if (p.h <= 0) {
      p.dead = true;
      if (!p.spark) {                           // it lands: into a pool if one is there, which grows by it; or as a mark of its own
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
    B.texts.push({ x: 107, y: 64, str: B.wild ? 'AT THEM!' : 'PUGNATE!', col: '#ffd24a', life: 1.3, big: true });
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
  if (B.momentWas && (B.momentWas.gone = (B.momentWas.gone || 0) + dt) >= MOMENT_FADE) B.momentWas = null;      // (the moment that is over is seen a little longer, and then is gone)
  if (B.kill) {                               // the picture is closing on a man about to die: nothing moves until it has
    B.kill.t += dt;
    if (B.kill.t < KILL_ZOOM && B.cutins) { B.clock += dt; return; }
    const k = B.kill; B.kill = null;
    if (k.done) { k.f.killing = false; fatal(B, k.f, k.by); } else slay(B, k.f);
  }
  if (B.fatal) {                              // a death is being shown: nothing else moves until it has been
    const was = B.fatal.t; B.fatal.t += dt;
    if (was < 0.55 && B.fatal.t >= 0.55) snd(B, 'fatal', 1, B.fatal.f, B.fatal.kind);
    const beat2 = B.fatal.kind === 'murmillo' ? 0.89 : B.fatal.kind === 'dimachaerus' ? 0.69 : 0;      // the second blow of it, where there is one
    if (beat2 && was < beat2 && B.fatal.t >= beat2) snd(B, 'strike', 0.9, B.fatal.f);
    if (B.fatal.t < B.fatal.dur && B.cutins) { B.clock += dt; return; }
    B.fatal = null;
  }
  const dt0 = dt;
  if (B.slowmo > 0) { B.slowmo -= dt; dt *= 0.25; }
  const held = B.answer && B.answer.t === B.me && !out(B.answer.t) && !out(B.answer.f);      // an ability is coming at the player's man, and the moment is drawn out for his answer
  stepFx(B, held || B.moment ? dt * ANSWER_SLOW : dt);
  if (B.over) { stepOutro(B, dt); return; }
  if (B.intro > 0) { stepIntro(B, dt); return; }
  if (B.planning) return;                     // the men are on the sand, and the player is giving them their plans (main.js)
  if (B.pick) { if (!B.hands || B.pick !== B.me || out(B.pick) || B.pick.charge < 100) B.pick = null; else return; }      // stopped: his man's charge is full, and he is choosing an ability
  // The player's own man. If he is out of it and others of his are still up, the hands go to the next: at once
  // where there is only one, and otherwise the fight waits to be told which (B.take: main.js asks, and calls fightAs).
  if (B.me && out(B.me)) { fightAs(B, null); B.fell = true; }
  if (B.hands && !B.me && !B.take) {
    const men = myMen(B);
    if (B.meWas && !out(B.meWas)) fightAs(B, B.meWas);      // (he took his hands out of it and has put them back: the same man, since there is no changing while he stands)
    else if (men.length === 1) { fightAs(B, men[0]); if (B.fell) { B.slowmo = 0.5; feed(B, `You fight on as ${men[0].g.name}`, 0, 'note'); vfx(B, { k: 'ring', under: true, x: men[0].x, y: men[0].y, r: 15, col: '#ffd24a', dur: 0.5, fill: true }); } }
    else if (men.length > 1) B.take = { t: 0 };
  }
  if (B.take) { if (!B.hands || myMen(B).length < 1) B.take = null; else { B.take.t += dt0; return; } }
  if (B.answer) {                             // an ability is being answered
    const w = B.answer;
    if (!held) answerAbility(B, null);        // (nobody's hands are on the man it is meant for: he answers for himself)
    else {
      w.left -= dt0;
      if (w.said) { const can = answersTo(B, w.f, w.t, w.ab); if (!can || !can.list.some(q => q.k === w.said && !q.no)) { w.no = w.said; w.noAt = w.left; w.said = null; } }      // (what he cannot do is not an answer)
      if (w.said || w.left <= 0) answerAbility(B, w.said || 'take');
      else return;
    }
  }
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
  for (const f of B.fighters) { updateFighter(B, f, dt); if (B.answer || B.moment) break; }      // the moment an ability is on its way to the player's man, or a blow is held for its answer, nobody else moves
  for (const p of B.projs) {
    p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    p.x = p.from.x + (p.to.x - p.from.x) * k; p.y = p.from.y + (p.to.y - p.from.y) * k; p.k = k;
    if (k >= 1) {
      p.dead = true;
      if (p.hit && !out(p.to)) {
        const was = foeStates(p.to);
        p.to.snare = Math.max(p.to.snare, netHold(p.to, p.snare || 3)); fxText(B, p.to, 'netted', '#d8c79a'); B.exc += 0.05 * p.from.show;
        if (p.weak) { p.to.weakT = p.weak.t; p.to.weakAmt = p.weak.amt; vfx(B, { k: 'drip', f: p.to, col: '#c9b458', dur: 0.9 }); }
        vfx(B, { k: 'ring', under: true, x: p.to.x, y: p.to.y, r: 12, col: '#e8dcb4', dur: 0.35 });
        if (p.to.state === 'windup') { p.to.state = 'ready'; p.to.move = null; }
        feed(B, `${p.from.g.name} nets ${p.to.g.name}`, p.from.team);
        if (p.ab) seesOpening(B, p.from, p.ab, p.to, was);
      } else if (!out(p.to)) { fxText(B, p.to, 'net misses', '#cfc6b4'); vfx(B, { k: 'netdown', under: true, x: clamp(p.to.x + (p.to.x >= p.from.x ? 7 : -7), B.field.x0, B.field.x1), y: p.to.y + 1.5, dur: 1.9 }); }      // (and lies on the sand beyond him for a while: drawVfx)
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
  const q = k > 0.66 ? 3 : k > 0.33 ? 2 : 1, key = hex + q;
  if (_flush[key]) return _flush[key];
  const m = q * 0.17, n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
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
    if (k > 0.04) { P.ghosts = far > 14 ? 5 : far > 6 ? 4 : 3; P.gx = p.fx / far; P.gy = p.fy / far; P.gs = clamp(far * 2 / (P.ghosts + 0.5), 5, 14); P.ga = Math.min(1, k * 1.5); }
  }
  // All of these begin where the blow lands, since that is when they begin to be seen (the making ready was the band
  // across the picture, where there was one): what is left is the blow going through.
  if (p.k === 'leap') P.lift = Math.pow(Math.max(0, 1 - u / 0.2), 2) * (far > 1 ? 8 : 11);      // in the air over him as it lands
  else if (p.k === 'thrust') { P.ox += d * 2.5 * (u < 0.3 ? 1 : Math.pow(1 - (u - 0.3) / 0.7, 1.6)); if (u < 0.3) P.ghosts = Math.max(P.ghosts, 2); }      // driven forward as it lands and held there, then drawn back
  else if (p.k === 'spin') { if (u < 0.86) P.flip = Math.floor(u * 9) % 2 ? -1 : 1; P.lift = 2 * S(u * PI); }      // round on his heel, twice
  else if (p.k === 'flurry') {                     // in with every cut and out between them: forward as each one lands, a beat apart (comboStep, in abilities.js), and back to his place after the last
    const tt = u * p.dur, beat = 0.13, last = ((p.n || 2) - 0.5) * beat;
    P.ox += d * (1.5 + 2 * Math.cos(Math.min(tt, last) / beat * 2 * PI)) * (tt < last ? 1 : Math.max(0, 1 - (tt - last) / 0.1)); P.ghosts = Math.max(P.ghosts, 2);
  } else if (p.k === 'surge') P.lift = 1.5 * S(u * PI);                     // up onto his toes
  else if (p.k === 'throw') P.ox += d * 2 * Math.pow(1 - u, 1.8);           // his weight after his arm
  else if (p.k === 'hop') P.lift = S(u * PI) * 9;                           // a skip out of reach
  else if (p.k === 'step') { P.lift = S(u * PI) * 2.2; P.ghosts = 2; P.gx = p.gx; P.gy = p.gy; P.gs = 6; P.ga = 1 - u * 0.6; }      // a step aside (handAct): low and quick, and this one does move him, so only where he was is drawn behind him
  return P;
}
function drawFighter(ctx, f, o) {
  const P = poseOf(f);
  if (!P) return drawSprite(ctx, o);
  const x = o.x + P.ox, y = o.y + P.oy, none = { len: 0, a: 0 }, air = P.lift > 1;
  for (let i = P.ghosts, gs = P.gs || 7; i >= 1; i--) {            // where he was a moment ago (P.gs: how far apart those places are; P.ga: how much of them is left)
    ctx.globalAlpha = clamp(0.27 * (1 - (i - 1) / (P.ghosts + 0.6)) * (P.ga === undefined ? 1 : P.ga), 0, 1);
    drawSprite(ctx, Object.assign({}, o, { x: x + P.gx * i * gs, y: y + P.gy * i * gs - P.lift * Math.max(0, 1 - i * 0.3), shadow: none, flash: 0, light: null, plain: true }));      // (plain: himself and no dark line, which laid one over another went to a smudge)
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
  drawSprite(ctx, Object.assign({}, o, { x: 0, y: 0, facing: o.facing * P.flip, shadow: !air ? o.shadow : sil ? Object.assign({}, o.shadow, { air: P.lift }) : none }));
  ctx.restore();
}

// A fighter, with a dark line round him so he stands clear of the sand and of the men beside him.
// The line is the figure itself in ink, drawn a pixel off in each direction, with the figure on top.
// The figure is worked out once, into a list of rectangles (spriteRects, beastRects), and the list is laid down in
// ink, a pixel off each way, and then once in its own colours. Working him out five times over was most of the cost
// of a frame of a fight. Every rectangle is still filled by itself, so where two overlap the ink lies as dark as it
// always did. (A man's ink is laid in two strokes to a rectangle, one a pixel wider either way and one a pixel
// taller: outside him that is the same line as four copies of it a pixel off, and he has many more rectangles now
// that his limbs turn.) What is light and not body (his shadow, the sweep of a blow, a net over him) has no line.
// o.solid draws the whole figure in that one colour, as a shadow of himself; a beast drawn so has no line round it.
const SPRITE_EDGE = [[1, 0], [-1, 0], [0, 1], [0, -1]], SPRITE_INK = 'rgba(30,18,9,.62)';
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
    if (!beast) { for (let i = 0; i < n; i++) if (I[i]) { ctx.fillRect(X[i] - 1, Y[i], W[i] + 2, H[i]); ctx.fillRect(X[i], Y[i] - 1, W[i], H[i] + 2); } }
    else for (let e = 0; e < 4; e++) { const dx = SPRITE_EDGE[e][0], dy = SPRITE_EDGE[e][1]; for (let i = 0; i < n; i++) if (I[i]) ctx.fillRect(X[i] + dx, Y[i] + dy, W[i], H[i]); }
  }
  if (o.solid) { ctx.fillStyle = o.solid; for (let i = 0; i < n; i++) if (I[i]) ctx.fillRect(X[i], Y[i], W[i], H[i]); return; }
  let last = null;
  for (let i = 0; i < n; i++) { if (C[i] !== last) ctx.fillStyle = last = C[i]; ctx.fillRect(X[i], Y[i], W[i], H[i]); }
  if (o.light && !(o.flash > HIT_WHITE)) sprLight(ctx, o.light, M);
  if (o.snare > 0) sprNet(ctx, o, M || sprGrid());
}
// A man in the net, or a beast. It was thrown over him and hangs from him, so it has his shape and not a box's: it
// begins at the top of him, each row of it runs from just outside one edge of him to just outside the other and can
// only widen as it goes down, and at his feet it lies out a little way on the ground, where its weights are. Its
// meshes are diamonds, the cords crossing at a knot, and it is not still while he fights it. (M: where he is,
// sprGrid. It goes no further to either side of his middle than a net would, so that a spear held out does not
// carry it away with it.)
const NET_CORD = 'rgba(226,214,176,.8)', NET_RIM = '#d9cba2', NET_KNOT = '#f6eed6', NET_LEAD = '#5d5443';
function sprNet(ctx, o, M) {
  if (!M) return;
  const g = _lg, x0 = M.x0, y0 = M.y0, w = M.w, h = M.h, a = o.g.beast ? BEAST_ART[o.g.cls] : null;
  const mid = Math.round(o.x), gy = Math.round(o.y), half = a ? (a.bw >> 1) + a.hw + 3 : 11, tug = Math.sin((o.clock || 0) * 11) > 0.35 ? 1 : 0;
  let lo = 1e9, hi = -1e9, L = 0, R = -1;
  for (let y = 0; y < h; y++) {
    let p = -1, q = -1; for (let x = 0, r = y * w; x < w; x++) if (g[r + x]) { if (p < 0) p = x; q = x; }
    if (p >= 0) { lo = Math.min(lo, x0 + p - 1); hi = Math.max(hi, x0 + q + 1); }
    if (hi < lo) continue;
    const l = Math.max(lo, mid - half), r = Math.min(hi, mid + half), py = y0 + y, v = py - gy + 80;
    for (let px = l; px <= r; px++) {
      const u = px - mid + tug + 80, s = (u + v) % 5 === 0, t = (u - v + 160) % 5 === 0, edge = (px < L || px > R) && R >= L;      // (edge: where it steps out to go round more of him, the cord that runs along the step)
      if (!s && !t && !edge) continue;
      ctx.fillStyle = s && t ? NET_KNOT : NET_CORD; ctx.fillRect(px, py, 1, 1);
    }
    L = l; R = r;
  }
  if (R < L) return;
  ctx.fillStyle = NET_CORD; for (let px = L - 2; px <= R + 2; px++) if ((px - mid + tug) & 1) ctx.fillRect(px, gy + ((px - mid + 80) % 3 === 0 ? 1 : 0), 1, 1);      // what of it lies on the ground
  ctx.fillStyle = NET_LEAD; ctx.fillRect(L - 3, gy, 2, 1); ctx.fillRect(R + 2, gy, 2, 1); ctx.fillRect(mid - 1, gy + 1, 2, 1);
}
// A net in the air. It leaves his hand a bundle and opens as it goes: a round of mesh, never the same shape twice,
// with its weights going round the rim of it; it rises and comes down over the other man's head, and what is dark on
// the sand under it keeps pace. One that is going to miss goes long, and comes down on the sand beyond him.
function drawNets(ctx, B) {
  for (const p of B.projs) {
    const k = clamp(p.k || 0, 0, 1), dir = p.to.x >= p.from.x ? 1 : -1, x0 = p.from.x * 2 + p.from.facing * 7, y0 = p.from.y * 2;
    const x1 = (p.hit ? p.to.x : clamp(p.to.x + dir * 7, B.field.x0, B.field.x1)) * 2, y1 = (p.hit ? p.to.y : p.to.y + 1.5) * 2, up0 = 26, up1 = p.hit ? 30 : 3;
    const gx = Math.round(x0 + (x1 - x0) * k), gy = Math.round(y0 + (y1 - y0) * k), cx = gx, cy = Math.round(gy - (up0 + (up1 - up0) * k) - Math.sin(k * Math.PI) * 13);
    const rx = Math.round(3 + 8 * Math.min(1, 0.2 + k * 1.25)), ry = Math.max(2, Math.round(rx * (0.62 + 0.2 * Math.sin(k * 7))));
    const hwAt = yy => Math.abs(yy) > ry ? -1 : Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry + 0.5))));
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    for (let yy = -2; yy <= 2; yy++) { const hw = Math.round(rx * Math.sqrt(1 - (yy * yy) / 6.5)); ctx.fillRect(gx - hw, gy + yy, hw * 2, 1); }
    for (let yy = -ry; yy <= ry; yy++) {
      const hw = hwAt(yy), out = hwAt(yy + (yy < 0 ? -1 : 1));
      for (let xx = -hw; xx <= hw; xx++) {
        const rim = Math.abs(xx) >= hw || Math.abs(xx) > out, s = (xx + yy + 80) % 4 === 0, t = (xx - yy + 80) % 4 === 0;
        if (!rim && !s && !t) continue;
        ctx.fillStyle = rim ? NET_RIM : s && t ? NET_KNOT : NET_CORD; ctx.fillRect(cx + xx, cy + yy, 1, 1);
      }
    }
    ctx.fillStyle = NET_LEAD;
    for (let i = 0; i < 5; i++) { const an = k * 9 + i * 1.2566; ctx.fillRect(Math.round(cx + Math.cos(an) * (rx + 1)) - 1, Math.round(cy + Math.sin(an) * (ry + 1)), 2, 2); }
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
const BODY_OVER = [Object.assign({}, BODY_HACK[0], { sx: 1, sy: -0.5 }), BODY_HACK[1], BODY_HACK[2]];      // (the spear drawn back over his shoulder, and his shield out in front of him while it is)
const TWIN_REST = _off(50, 4, 50, 3.8, -37), TWIN_UP = _off(45, 1.6, 45, 1.3, -75), TWIN_BACK = _arm(150, 4.5, -95, 4.2, -100);
const SWING = {
  hack:   _swing(BODY_HACK, [_arm(-126, 4.3, -131, 4.6, -125), _arm(14, 4.1, 17, 5.2, 30), _arm(38, 4.3, 44, 5, 68)], { a0: -2.2, span: 2.6, r: 20, cx: 5, cy: 25 }),      // over his head and down
  thrust: _swing(BODY_STAB, [_arm(156, 4.9, 54, 4.3, -5), _arm(18, 4.7, 6, 5, 0), _arm(16, 4.8, 4, 5.2, 2)], { jab: 1, up: 22, x0: 12 }),                                    // from the hip, straight in
  hook:   _swing(BODY_HACK, [_arm(-104, 4.1, -138, 4.3, -160), _arm(24, 4.9, 37, 5, 55), _arm(40, 4.6, 55, 4.8, 85)], { a0: -2.3, span: 3.1, r: 17, cx: 5, cy: 25 }),       // the curved blade over a guard and down behind it
  rise:   _swing(BODY_RISE, [_arm(135, 5.6, 108, 4.7, 125), _arm(14, 4.1, -29, 5.1, -50), _arm(-20, 4.2, -60, 4.8, -95)], { a0: 2, span: -2.9, r: 17, cx: 4, cy: 24 }),     // from low behind him, up
  over:   _swing(BODY_OVER, [_arm(-164, 3.6, -77, 4.6, 8, 0), _arm(-41, 4.6, 12.5, 4.6, 14, 4), _arm(-30, 4.6, 20, 4.6, 18, 4)], { jab: 1, up: 27, slope: 0.24, x0: 14 }),  // the spear from over his shoulder, down
  under:  _swing(BODY_STAB, [_arm(143, 5, 50, 3.9, -6, -2), _arm(32, 4.7, 11, 5.1, -4, 3), _arm(30, 4.8, 9, 5.2, -3, 3)], { jab: 1, up: 21, slope: -0.07, x0: 14 }),        // and from the hip
  rake:   _swing(BODY_HACK, [_arm(-130, 3.9, -54.5, 4.3, -42, -2), _arm(7, 4, 29, 5.1, 24, 2), _arm(25, 4.2, 45, 5, 40, 2)], { a0: -1, span: 1.5, r: 27, cx: 6, cy: 27 }),  // the trident raised, and brought down
  cut:    _swing(_lite(BODY_HACK, 0.85), [Object.assign(_arm(-146, 3.6, -140, 3.9, -160), TWIN_REST), Object.assign(_arm(20.6, 4.3, 29, 5.1, 40), TWIN_UP), Object.assign(_arm(42, 4.4, 60, 4.8, 80), TWIN_UP)], { a0: -2.4, span: 3, r: 18, cx: 5, cy: 25 }),      // one blade across
  left:   _swing(_lite(BODY_STAB, 0.9), [Object.assign({}, TWIN_BACK, _off(135, 4.2, 30, 4, -15)), Object.assign({}, TWIN_BACK, _off(14, 4.1, 6, 4.5, -5)), Object.assign({}, TWIN_BACK, _off(12, 4.2, 4, 4.6, -3))], { jab: 1, up: 23, x0: 13, len: 13 }),      // and the other in after it
};
// (And one that no school makes by itself, but any man may be sent to make: AIMS.)
SWING.low = _swing(BODY_LOW, [_arm(140, 5.4, 120, 4.6, 130), _arm(62, 4.6, 48, 5, 35), _arm(40, 4.5, 22, 5, 5)], AIM_VFX.low);      // crouched, and drawn across at the knee
// Each school has two blows, and makes them by turns (f.swingN, which startMove counts).
const SWINGS = { murmillo: ['hack', 'thrust'], thraex: ['hook', 'rise'], hoplomachus: ['over', 'under'], retiarius: ['under', 'rake'], dimachaerus: ['cut', 'left'] };
const swingOf = (cls, n) => SWING[(SWINGS[cls] || SWINGS.murmillo)[(n | 0) & 1]];
// Standing to a man: his knees unlocked and his feet apart, his shield a little out.
const POSE_READY = { py: 1, lean: 0.7, hy: 0.3, ffx: 1.5, bfx: -1.5, sx: 0.5, sy: -0.5 }, READY_SHORT = { a1: 112, a2: -18, av: -50 }, READY_LONG = { a1: 68, a2: -3, av: -11 };
// His guard held up (the player's man): low behind it, his feet set, his blade back by his hip. Without a shield,
// the shaft across him, or the two blades crossed. And a blow caught on a shield by a man who was not holding it up.
const GUARD_BODY = { py: 2, lean: 0.5, hx: -0.3, hy: 1, ffx: 2, ffy: 0, bfx: -2, bfy: 0, sx: 1.5, sy: -2.5, st: 0 };
const GUARD_SHORT = _arm(140, 4.6, 55, 4, -18), GUARD_LONG = _arm(100, 4.5, 10, 3.5, -22);
const GUARD_NET = Object.assign(_arm(80, 4.5, -35, 4, -58), _off(20, 3.5, -40, 3, 0)), GUARD_TWIN = Object.assign(_arm(95, 4.5, -25, 4.2, -62), _off(55, 4, -35, 4, -118));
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
const SLIP_DUCK = { py: 4.5, lean: 2, hx: 0.5, hy: 1.5, ffx: 1.5, bfx: -1.5, sy: -1 };
// On his knees, and what is left of him going over onto the sand.
const POSE_KNEEL = { px: 0, py: 7.5, lean: 0.5, hx: 0.3, hy: 0.8, ht: 0.5, ffx: 3.5, ffy: 0, bfx: -6, bfy: 0, a1: 100, r1: 4, a2: 95, r2: 3.5, av: 90, wl: 0, b1: 80, q1: 4, b2: 85, q2: 3.5, bv: 90, sx: 0, sy: 0, st: 0, lift: 0 };
const POSE_SLUMP = { px: 1.5, py: 9.5, lean: 6.5, hx: 1.5, hy: 2.5, ht: 1.5, a1: 60, a2: 40, b1: 50, b2: 30 };
const POSE_CHEER = { a1: -90, r1: 5, a2: -68, r2: 5.4, av: -90, lean: -0.5, hy: -0.5, ht: -0.5, b1: -60, q1: 4, b2: -80, q2: 4, bv: -85, sy: -3 };
// What his body does in an ability (f.pose, set by castAbility; where the whole of him goes is poseOf's).
const ABIL_LUNGE = { px: 5.5, py: 2.4, lean: 4, hx: 1.2, hy: 0.4, ffx: 7, ffy: 0, bfx: -1.5, bfy: 0 };
const ABIL_AIR = { px: 1, lean: 2, ffx: 2, ffy: 3, bfx: -2.5, bfy: 2.5 }, ABIL_LAND = { py: 4, lean: 3.4, hx: 1, hy: 1.2, ffx: 4, ffy: 0, bfx: -2, bfy: 0 };
const ABIL_SPIN = { py: 1, lean: 0, ffx: 1, bfx: -1, a1: 0, r1: 4.6, a2: 0, r2: 5, av: 0, b1: 170, b2: 175, bv: 180, sx: -3, sy: 0 };
const ABIL_SURGE = { lean: -1.2, hy: -1, ht: -0.5, ffx: 1, bfx: -1, a1: -35, r1: 4.6, a2: -70, r2: 4.6, av: -80, b1: -30, b2: -60, bv: -100, sx: 1, sy: -2 };
const ABIL_THROW = { px: 3.5, py: 1.8, lean: 3.5, hx: 1, ffx: 5, ffy: 0, bfx: -1.5, bfy: 0, a1: 140, a2: 60, av: 10, b1: -10, q1: 4, b2: -5, q2: 4, bv: 0, sx: 4, sy: -1 };
const ABIL_HOP = { lean: -1.2, ffx: 1, ffy: 2, bfx: -2, bfy: 3 }, ABIL_STEP = { py: 2, ffx: 2.5, bfx: -3, bfy: 1.2 };

// The pose a man's flags ask for.
// o: what spriteRects is given. Of it this reads g, clock, hurt; moving and walk (or, from a fight, ph the turn of his
// stride, amp its length, beta how much of it each foot is on the ground, back if he is going backward); engaged
// (standing to a man); guarding (his guard thrust up under his dome: the moment) and guard (a blow just met); windup, windP and swing (which of
// his two blows); atkU (how far he has come back from a blow, nothing to one) or, from whoever does not keep that,
// atkAnim (one at the blow, falling to nothing); feint; gath (how much of his next blow he has gathered, standing
// ready: nothing to one); abil ({ k, u, dur, n, dir }); recoil; hit, hitD (less than
// nothing: struck from behind) and hitW (how heavy); slip and duck; dazed; snare; cheer; yielded, falling and fallP.
function sprPose(o) {
  const g = o.g, cls = g.cls, c = CLASSES[cls], long = c.weapon === 'spear' || c.weapon === 'trident', net = cls === 'retiarius';
  const T = o.clock || 0, seed = faceSeed(g), S = Math.sin, PI = Math.PI, hurt = o.hurt || 0;
  const p = { px: 0, py: 0, lean: 0, bob: 0.4 + 0.4 * S(T * (hurt >= 2 ? 5.4 : 2.6)), hx: 0, hy: 0, ht: 0, ffx: 0, ffy: 0, bfx: 0, bfy: 0,      // (his breath: a badly hurt man pants)
    // (a blade is carried low at his side, its point forward and a little up. It was folded back onto his own shoulder,
    // hand and all, and stood up behind his head.)
    a1: long ? 63 : 104, r1: long ? 4.5 : 5, a2: long ? 0 : 38, r2: long ? 3 : 4.1, av: (long ? -14 : -32) + 2 * S(T * 1.7 + seed), wl: 0,
    b1: net ? 59 : 50, q1: net ? 3 : 4, b2: net ? 59 : 50, q2: net ? 2.8 : 3.8, bv: -37,
    sx: 0, sy: 0, st: 0, sway: -0.5 + 0.5 * S(T * 3.1 + seed), flap: 0, lift: 0 };
  if (o.down && !o.falling) return p;
  const upright = !o.yielded && !o.falling && !o.cheer;
  // ---- how he stands ----
  const eng = upright ? o.engaged || 0 : 0;
  if (eng > 0) { poseMix(p, POSE_READY, eng); poseMix(p, long ? READY_LONG : READY_SHORT, eng); p.px += 0.4 * eng * S(T * 1.6 + seed); }      // (and his weight is never quite still)
  if (hurt >= 2) { p.lean += hurt >= 3 ? 1.3 : 0.6; p.hy += hurt >= 3 ? 0.6 : 0.3; p.py += 0.4; if (hurt >= 3) { p.av += 12; p.sy += 1; } }      // hurt, he stoops; and his point and his shield begin to drop
  // ---- on the move ----
  if (o.moving && upright) {
    const ph = o.ph !== undefined ? o.ph : (o.walk || 0) * PI / 2, amp = o.amp || 2.5, beta = o.beta || 0.55, run = clamp((amp - 2.4) / 2.2, 0, 1), W = 2 * PI;
    // A foot is on the ground for beta of the stride, going back under him as he goes on, and is then carried forward
    // through the air: higher and further the faster he is going.
    const foot = (f, k) => {
      f = ((f % W) + W) % W; const st = W * beta;
      if (f < st) { p[k + 'x'] += amp * (1 - 2 * f / st); return; }
      const s = (f - st) / (W - st); p[k + 'x'] -= amp * Math.cos(PI * s); p[k + 'y'] += S(PI * s) * (1 + 0.5 * amp);
    };
    foot(ph, 'ff'); foot(ph + PI, 'bf');
    p.lean += o.back ? -0.5 : 0.8 + 1.2 * run; p.py += 0.3 + 0.4 * run; p.hy += 0.2 * run;
    p.flap += S(ph + 1.2) * (0.6 + 0.6 * run); p.sway -= 1; p.sy += 0.5 + 0.5 * S(ph * 2);      // (the shield rides with his stride)
    p.a1 += 3 * S(ph); p.b1 += 6 * S(ph + PI); p.b2 += 8 * S(ph + PI);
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
    p.lean -= 1.4 * j; p.px -= 0.7 * j; p.sx -= 1.2 * S(PI * j);
  }
  // ---- a blow ----
  // Gathered over the first half of his wind-up and held there; then the blow itself, which is quick, and has landed
  // when the wind-up is done. After it he goes through with it, is a moment there with his weight on it, and comes
  // back to his guard.
  const sw = (o.swingK && SWING[o.swingK]) || swingOf(cls, o.swing);
  if (upright && o.windup) {
    const wp = o.windP === undefined ? 0.6 : o.windP;
    if (wp < 0.72) poseMix(p, sw.ant, poseEase(wp / 0.5));
    else poseMix(p, poseLerp(sw.ant, sw.hit, Math.pow((wp - 0.72) / 0.28, 1.7)), 1);
  } else if (upright) {
    const u = o.atkU !== undefined ? o.atkU : 1 - (o.atkAnim || 0);
    if (u < 1) poseMix(p, u < 0.16 ? poseLerp(sw.hit, sw.fol, 1 - (1 - u / 0.16) * (1 - u / 0.16)) : sw.fol, u < 0.22 ? 1 : Math.pow(1 - (u - 0.22) / 0.78, 1.7), o.moving ? clamp(1 - (u - 0.08) / 0.2, 0, 1) : undefined);
    if (o.beat > 0) { const w = o.beat > 0.7 ? poseEase((1 - o.beat) / 0.3 * 0.6 + 0.4) : poseEase(o.beat / 0.7); poseMix(p, BEAT_BODY, w); poseMix(p, long ? BEAT_LONG : BEAT_SHORT, w); if (o.beat > 0.6) p.ffy += (o.beat - 0.6) / 0.4 * 2.2; }      // beaten off a guard: thrown back at once, and a while gathering himself
    if (o.feint > 0) poseMix(p, poseLerp(sw.ant, sw.hit, 0.3), Math.pow(S(PI * clamp(o.feint, 0, 1)), 0.8) * 0.7);      // a false start: begun, and taken back
    // Ready and waiting, he has gathered already (gathered): his next blow is seen drawn back before it is begun, as far
    // as it will be when he begins it. His feet are his own while he comes on.
    if (o.gath > 0 && !o.guarding && !(gd > 0)) poseMix(p, swingOf(cls, (o.swing | 0) + 1).ant, poseEase(o.gath * GATHER / WIND_UP / 0.5), o.moving ? 0.35 : 1);
  }
  // ---- an ability ----
  const ab = upright ? o.abil : null;
  if (ab) {
    const u = ab.u, k = ab.k, kinds = SWINGS[cls] || SWINGS.murmillo;
    if (k === 'thrust') {            // the length of him behind it, held, and drawn back
      const w = u < 0.3 ? 1 : 1 - poseEase((u - 0.3) / 0.7);
      poseMix(p, SWING[kinds[cls === 'murmillo' || cls === 'hoplomachus' ? 1 : 0]].hit, w); poseMix(p, ABIL_LUNGE, w);
    } else if (k === 'leap') {       // in the air with the blow already coming down; onto it with his whole weight; and up
      const s = SWING[kinds[net ? 1 : 0]];
      if (u < 0.2) { const a = u / 0.2; poseMix(p, poseLerp(s.hit, s.fol, a), 1); poseMix(p, ABIL_AIR, 1 - a); poseMix(p, ABIL_LAND, a); }
      else { const w = 1 - poseEase((u - 0.2) / 0.6); poseMix(p, s.fol, w); poseMix(p, ABIL_LAND, w); }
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
    else if (k === 'step') { const a = Math.pow(S(u * PI), 0.6); poseMix(p, ABIL_STEP, a); p.lean += 2.2 * (ab.dir || 0) * a; }      // a step aside: low and quick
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
    if (back && n > 0.6) p.ffy += (n - 0.6) / 0.4 * 1.2 * w;      // the first of it takes his front foot off the sand
    p.sway += 2 * w;
  }
  const sl = upright && !(hk > 0.2) ? o.slip || 0 : 0;
  if (sl) {
    const w = S(PI * Math.pow(1 - Math.min(1, Math.abs(sl)), 0.55));
    poseMix(p, o.duck ? SLIP_DUCK : sl > 0 ? SLIP_BACK : SLIP_FWD, w);
    if (!o.duck && sl > 0) poseMix(p, long ? { a1: 100, a2: -10, av: -30 } : { a1: 150, a2: -80, av: -60 }, w);
  }
  if (o.dazed && upright && !o.windup) {      // reeling or stunned: not steady on his feet, his head a beat behind him, his point hanging
    const zs = S(T * 4.2), zl = S(T * 4.2 - 1.1);
    p.lean += 1.5 * zs; p.ht += 1.2 * zl; p.hx += 0.6 * zl; p.py += 0.8; p.ffx += 0.5 * zs; p.a2 += 15; p.av += 25 + 10 * zs; p.sy += 1.5;
  }
  if (o.snare > 0 && upright) {               // in the net: hunched, his arms held in by it, and pulling at it
    const tg = S(T * 11);
    poseMix(p, { a1: 100, r1: 3.6, a2: 20, r2: 3.6, sx: -1 }, 0.7); p.py += 1.5; p.lean += 1 + 0.5 * tg; p.hy += 0.8; p.hx += 0.4 * tg;
  }
  // ---- his arm up to the stands ----
  if (o.cheer) { const pm = S(o.cheer * 9), up = Math.max(0, pm); poseMix(p, POSE_CHEER, 1); p.lift += 2 * up; p.a2 += 8 * pm; p.av += 6 * pm; p.b2 += 8 * pm; p.sy -= 1.5 * up; }
  // ---- on his knees ----
  if (o.yielded || o.falling) {
    const fp = o.falling && o.fallP !== undefined ? o.fallP : -1;
    const K = Object.assign({}, POSE_KNEEL);
    if (o.yielded && !o.falling) { K.b1 = -72; K.q1 = 6.3; K.b2 = -90; K.q2 = 5; K.hy = 0; K.ht = -0.4; }      // a finger raised: he asks for his life
    if (fp < 0) poseMix(p, K, 1);
    else { poseMix(p, K, poseEase(fp / 0.5)); if (fp > 0.5) poseMix(p, POSE_SLUMP, poseEase((fp - 0.5) / 0.5)); }      // his knees go; and he pitches forward onto the sand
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
    if (f.moving && mv > 0 && mv < 14) an.ph += (an.back ? -1 : 1) * Math.PI * an.beta * mv / an.amp;
    const o = flags(f), t = sprPose(o), cur = an.pose;
    if (!cur) { an.pose = t; continue; }
    const kb = 1 - Math.exp(-adt * (o.quick ? 110 : 16)), kl = 1 - Math.exp(-adt * (o.quick ? 110 : 26));
    for (const k in t) { const dv = t[k] - cur[k]; cur[k] += (POSE_TURNS[k] ? poseTurn(dv) : dv) * (POSE_SLOW[k] ? kb : kl); }
  }
}

function spriteRects(o) {
  // o: {x,y,facing,g,team,col,colD,clock,flash,down,falling,settle,yielded,snare,shadow,solid,noHelm,hurt,hamstrung,armWound,shieldDmg},
  // and either pose, already worked out, or what he is doing, for sprPose to work one out from (see there).
  // fine: how many places to a pixel he may be set at: one, where a pixel of his is a pixel of the picture; a fight gives more.
  const g = o.g, c = CLASSES[g.cls], cls = g.cls, d = o.facing;
  const look = gearLook(g), armorT = look.armor, weaponT = look.weapon;
  const fine = o.fine || 1, q = v => Math.round(v * fine) / fine;
  const X = q(o.x), Y = q(o.y);
  const white = o.flash > HIT_WHITE, hurtK = o.flash > 0 && !white ? o.flash / HIT_WHITE : 0;
  let inked = 1;      // whether what is being drawn is body, and so has the dark line round it
  const P = (x, y, w, h, col) => { if (!(w > 0 && h > 0)) return; x = q(x); sprPut(d > 0 ? X + x : X - x - w, Y + q(y), w, h, white ? '#fff' : hurtK ? flush(col, hurtK) : col, inked); };
  const L = (x0, y0, x1, y1, w, col) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), o2 = w >> 1;
    for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; P(Math.round(x0 + (x1 - x0) * t) - o2, Math.round(y0 + (y1 - y0) * t) - o2, w, w, col); }
  };

  const skin = g.look.skin, skinD = shade(skin, 0.76), skinL = shade(skin, 1.18), hair = g.look.hair;
  const team = o.col || TEAM_COL[o.team], teamD = o.colD || TEAM_DARK[o.team], teamL = shade(team, 1.3);
  const metalOf = t => t >= 3 ? '#b4bec8' : t === 2 ? '#dcae48' : '#b98a34';        // bronze, then gilt, then bright steel
  const metal = metalOf(look.head);
  const metalD = shade(metal, 0.68), metalL = shade(metal, 1.4);
  const legM = metalOf(look.legsT || look.head), legML = shade(legM, 1.4);           // greaves, pauldrons and arm guard each in their own grade
  const shM = metalOf(look.shouldersT), shML = shade(shM, 1.4), shMD = shade(shM, 0.68);
  const blade = ['#8d9094', '#c1c7cc', '#e4e9ed', '#fbf6dc'][weaponT], bladeD = shade(blade, 0.72);
  const hilt = weaponT >= 3 ? '#e8b545' : weaponT >= 1 ? '#8a6230' : '#5e4222';
  const gold = '#e8b545', wood = '#7a5a2a', cloth = '#ddd3ba', clothD = '#b0a488', leather = '#6b4526', ink = '#1c1310';
  const torso = [skin, '#d6c8a2', skin, '#aeb8c2'][armorT], torsoD = [skinD, '#b0a078', skinD, '#7c8792'][armorT];
  const helmed = look.head > 0 && !o.noHelm;      // a helmet only where he wears one; its crest is his school's
  const manica = cls === 'murmillo' || cls === 'thraex' || cls === 'retiarius' || look.arms;
  const plated = look.armsT >= 2;                 // a good arm guard is scaled metal, not wrapped linen
  const arm = plated ? shade(metalOf(look.armsT), 0.92) : manica ? '#cfc4a6' : skin, armD = plated ? shade(metalOf(look.armsT), 0.62) : manica ? '#a2977a' : skinD;
  const seed = faceSeed(g);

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

  // ---- lying on the sand ----
  // (o.settle: he has only now come down, and is not yet still: one, falling to nothing)
  if (o.down && !o.falling) {
    const up = o.settle ? 1.5 * o.settle * o.settle : 0, F = (x, y, w, h, col) => P(x, y - up, w, h, col);
    if (c.shield) { P(-16, -11, 8, 4, teamD); P(-15, -10, 6, 2, team); P(-13, -10, 2, 2, gold); }
    F(-18, -4, 10, 3, skin); F(-18, -2, 10, 1, skinD); F(-20, -4, 2, 3, leather);
    F(-9, -6, 6, 5, cloth); F(-9, -2, 6, 1, clothD);
    F(-3, -8, 11, 7, torso); F(-3, -2, 11, 1, torsoD); F(-4, -8, 2, 7, team);
    if (armorT === 2) { F(0, -8, 6, 4, metal); F(0, -8, 6, 1, metalL); }
    if (armorT === 3) { for (let x = -1; x < 8; x += 2) F(x, -8, 1, 6, '#7c8792'); }
    L(6, -3, 13, -1, 2, arm);
    if (helmed) { F(8, -9, 7, 7, metal); F(8, -9, 7, 1, metalL); F(13, -6, 2, 3, ink); if (cls === 'murmillo' || cls === 'thraex' || cls === 'hoplomachus') F(6, -10, 3, 3, cls === 'hoplomachus' ? '#f0ead8' : team); }
    else { F(8, -8, 6, 6, skin); F(8, -8, 6, 2, hair); F(8, -6, 2, 3, hair); F(12, -5, 1, 1, ink); }
    if (c.weapon === 'spear' || c.weapon === 'trident') { P(-3, 0, 21, 1, wood); P(18, c.weapon === 'trident' ? -1 : 0, 4, c.weapon === 'trident' ? 2 : 1, blade); }      // (a shaft lies its whole length along him)
    else { L(14, -1, 22, -1, 1, blade); P(13, -2, 1, 2, hilt); }
    return;
  }

  // ---- his pose, and the parts of him it moves ----
  const p = o.pose || sprPose(o), RAD = Math.PI / 180;
  const kneel = !!(o.yielded || o.falling), bare = kneel && (!!o.yielded || o.fallP === undefined || o.fallP > 0.3);      // (bare: what he held lies on the sand)
  const landed = !kneel && !o.cheer && !o.windup && (o.atkU !== undefined ? o.atkU < 0.14 : o.atkAnim > 0.55), left = cls === 'dimachaerus' && (o.swing & 1);      // (landed: his blow has only now stopped; left: it was his other blade)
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
  // far in from its near side; left out, its far side). c0, c1: it runs on that much further at its beginning and at
  // its end, measured the way the slices are counted (a blade or a shaft, which has no joint to finish it).
  const lap = fine > 1 ? 1 / fine : 0;
  const limb = (x0, y0, x1, y1, w, col, edge, eo, c0, c1) => {
    let dx = x1 - x0, dy = y1 - y0; const len = Math.hypot(dx, dy) || 1, up = Math.abs(dy) >= Math.abs(dx), maj = Math.abs(up ? dy : dx);
    if ((c0 || c1) && maj > 0.01) { x0 -= dx / maj * (c0 || 0); y0 -= dy / maj * (c0 || 0); x1 += dx / maj * (c1 || 0); y1 += dy / maj * (c1 || 0); dx = x1 - x0; dy = y1 - y0; }
    const a0 = up ? y0 : x0, a1 = up ? y1 : x1, lo = Math.min(a0, a1), hi = Math.max(a0, a1), n = Math.max(1, Math.ceil(hi - lo - 0.01));
    const wide = q(Math.min(w * 1.3, w * len / Math.max(0.01, maj))), off = (w >> 1) + (wide - w) / 2, es = eo === undefined ? wide - 1 : eo;
    const at = i => { const s = lo + i, e = Math.min(s + 1, hi), t = a1 !== a0 ? ((s + e) / 2 - a0) / (a1 - a0) : 0; return q((up ? x0 + dx * t : y0 + dy * t) - off); };
    let j0 = 0, m0 = at(0);
    for (let i = 1; i <= n; i++) {
      const m = i < n ? at(i) : NaN;
      if (m === m0) continue;
      const s = lo + j0, e = Math.min(lo + i, hi) - s + (i < n ? lap : 0);
      if (up) { P(m0, s, wide, e, col); if (edge) P(m0 + es, s, 1, e, edge); } else { P(s, m0, e, wide, col); if (edge) P(s, m0 + es, e, 1, edge); }
      j0 = i; m0 = m;
    }
  };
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
  const TH = 6, SN = 6, hipY = -13 + pvy, sole = shade(leather, 0.7);
  const gFront = cls === 'murmillo' ? 1 : (cls === 'thraex' || cls === 'hoplomachus') ? 2 : look.legs ? 1 : 0;
  const gBack = (cls === 'thraex' || cls === 'hoplomachus') ? 2 : look.legs ? 1 : 0;
  const leg = (hx, ax, ay, back, gr) => {
    const dx = ax - hx, dy = ay - hipY, dd = Math.hypot(dx, dy) || 0.01, far = Math.min(dd, TH + SN - 0.001), hh = Math.sqrt(Math.max(0, TH * TH - far * far / 4));
    let kx = hx + dx / dd * far / 2 + dy / dd * hh, ky = hipY + dy / dd * far / 2 - dx / dd * hh, flat = false;
    if (ky > -2) { ky = -2; kx = hx + Math.sqrt(Math.max(0, TH * TH - (ky - hipY) * (ky - hipY))); ax = kx - SN; ay = -1.5; flat = true; }
    const sk = back ? skinD : skin, se = back ? null : skinD;
    joint(kx, ky, 4, sk); limb(hx, hipY, kx, ky, 4, sk, se);
    if (gr) {      // a greave: the shin in metal, and a tall one over the knee as well
      const sl = Math.hypot(ax - kx, ay - ky) || 1, e = gr === 2 ? 3 : 1;
      if (gr === 2) joint(kx, ky, 4, legM);
      limb(kx - (ax - kx) / sl * e, ky - (ay - ky) / sl * e, ax, ay, 4, legM, legML, 1);
    } else {
      limb(kx, ky, ax, ay, 4, sk, se);
      for (const t of [1 / 3, 2 / 3]) { const cx = kx + (ax - kx) * t, cy = ky + (ay - ky) * t; if (flat) P(cx, cy - 2, 1, 4, leather); else P(cx - 2, cy, 4, 1, leather); }      // the straps of his sandal
    }
    if (flat) P(ax - 2, ay - 1.5, 2, 3, leather);
    else { P(ax - 2, ay - 1, 5, 2, leather); P(ax - 2, ay, 6, 1, sole); }
    return [kx, ky];
  };
  const up = p.lift || 0;      // (off the ground, his feet come up with the rest of him)
  // He stands with his shield side to his man, and it is his other side that is seen: so the leg he leads with is
  // the far one, darker and behind, and the near one, on the side of his sword arm, is the one he has back. (They
  // were the other way about: his near leg led under a near arm that was drawn back, and he was twisted at the waist.)
  const knee = leg(pvx + 2, p.ffx + 2, -1 - p.ffy - up, true, gFront);
  leg(pvx - 2, p.bfx - 2, -1 - p.bfy - up, false, gBack);

  // ---- hips and belt ----
  P(pvx - 5, pvy - 17, 10, 5, cloth); P(pvx - 5, pvy - 13, 10, 1, clothD);
  if (pvy < 5) { P(pvx + 1 + p.flap, pvy - 12, 3, 3, cloth); P(pvx + 1 + p.flap, pvy - 9, 3, 1, clothD); }
  U(-5, -18, 10, 2, team); U(-5, -17, 10, 1, teamD);
  U(-3, -18, 1, 1, gold); U(0, -18, 1, 1, gold); U(3, -18, 1, 1, gold);

  // ---- torso ----
  U(-5, -28, 10, 10, torso); U(-5, -28, 2, 10, torsoD);
  if (armorT === 0 || armorT === 2) {
    U(-2, -24, 6, 1, skinD); U(1, -22, 1, 1, skinD); U(1, -20, 1, 1, skinD); U(3, -27, 1, 3, skinL);
    for (let i = 0; i <= 8; i++) U(Math.round(-4 + 7 * i / 8), -27 + i, 1, 1, leather);
  }
  if (armorT === 1) {
    for (let y = -26; y <= -20; y += 3) U(-5, y, 10, 1, torsoD);
    U(-2, -28, 1, 10, torsoD); U(2, -28, 1, 10, torsoD);
  }
  if (armorT === 2) {
    U(-3, -27, 7, 7, metal); U(-3, -27, 7, 1, metalL); U(-3, -21, 7, 1, metalD);
    U(-3, -27, 1, 7, metalD); U(-1, -25, 3, 3, metalL); U(0, -24, 1, 1, metal);
  }
  if (armorT === 3) {
    for (let y = -28; y <= -20; y += 2) { U(-5, y, 10, 1, '#cfd7df'); U(-5, y + 1, 10, 1, '#7c8792'); }
    U(-5, -28, 10, 1, gold); U(-5, -19, 10, 1, gold);
    U(-6, -29, 5, 3, '#cfd7df'); U(-6, -27, 5, 1, '#7c8792');
  }
  if (look.shoulders && armorT !== 3) { U(-6, -29, 5, 3, shM); U(-6, -29, 5, 1, shML); U(-6, -27, 5, 1, shMD); if (look.shouldersT >= 3) U(-5, -30, 3, 1, shML); }
  U(-1, -29, 3, 1, skinD);
  // ---- wounds: the worse he is hurt, the more of it shows ----
  if (o.hurt) {
    const bl = '#a3261b', blD = '#7a1a12';
    U(-1, -25, 2, 2, bl); U(0, -23, 1, 2, blD);
    if (o.hurt >= 2) { U(-4, -22, 3, 2, bl); U(-3, -20, 1, 2, blD); U(1, -27, 2, 1, bl); }
    if (o.hurt >= 3) { U(-2, -27, 4, 1, bl); U(2, -21, 2, 3, bl); P(pvx - 1, pvy - 16, 3, 2, blD); if (!kneel) P((pvx + 2 + knee[0]) / 2 - 1, (hipY + knee[1]) / 2 - 1, 2, 3, bl); }
  }
  if (o.armWound) { U(-5, -27, 2, 3, '#a3261b'); U(-5, -24, 1, 2, '#7a1a12'); }
  if (o.hamstrung && !kneel) { P(knee[0] - 2, knee[1] - 2, 3, 2, '#a3261b'); P(knee[0] - 1, knee[1], 1, 3, '#7a1a12'); }

  // ---- head ----
  const sway = p.sway;      // crests and plumes trail behind him, and are thrown forward when his head goes back
  if (helmed) {
    Hd(-4, -38, 8, 5, metal); Hd(-3, -38, 5, 1, metalL); Hd(-2, -37, 2, 1, metalL); Hd(-4, -38, 1, 5, metalD);
    Hd(-3, -33, 7, 4, metal); Hd(1, -33, 3, 3, metalD);
    Hd(1, -32, 1, 1, ink); Hd(3, -32, 1, 1, ink); Hd(2, -31, 1, 1, ink);
    Hd(-5, -34, 11, 1, metalL); Hd(-5, -33, 2, 3, metal); Hd(-2, -30, 5, 1, metalD);
    if (look.head === 3 && Math.sin((o.clock || 0) * 0.8 + seed) > 0.93) { Hd(-2, -37, 1, 1, '#ffffff'); Hd(-3, -36, 1, 1, '#ffffff'); }      // and on a fine helm
    if (cls === 'murmillo') {            // tall fin crest
      Hd(-4, -39, 8, 1, metalD);
      Hd(-5, -40, 8, 1, team); Hd(-5 + sway, -42, 8, 2, team); Hd(-4 + sway, -43, 6, 1, teamL); Hd(3, -41, 1, 2, team);
      Hd(-4 + sway, -42, 1, 2, teamD); Hd(-2 + sway, -42, 1, 2, teamD); Hd(0 + sway, -42, 1, 2, teamD); Hd(-4, -40, 1, 1, teamD); Hd(-2, -40, 1, 1, teamD); Hd(0, -40, 1, 1, teamD); Hd(2, -41, 1, 2, teamD);
    } else if (cls === 'thraex') {       // griffin hook with a plume behind it
      Hd(-5, -40, 4, 2, team); Hd(-5 + sway, -42, 4, 2, team); Hd(-6, -41, 1, 5, teamD); Hd(-4 + sway, -43, 2, 1, teamL);
      Hd(0, -41, 2, 3, metal); Hd(1, -43, 3, 2, metal); Hd(4, -42, 1, 2, metalL); Hd(2, -42, 1, 1, ink);
    } else if (cls === 'hoplomachus') {  // feathers; any other school wears the helm plain
      Hd(-1, -42, 2, 4, '#f0ead8'); Hd(-3, -41, 2, 3, '#f0ead8'); Hd(1, -40, 2, 2, '#d8d0b8');
      Hd(-1 + sway, -44, 2, 2, '#f0ead8'); Hd(-3 + sway, -43, 2, 2, '#f0ead8'); Hd(1 + sway, -42, 2, 2, '#d8d0b8');
      Hd(-1 + sway, -45, 2, 1, team); Hd(-3 + sway, -44, 2, 1, team); Hd(1 + sway, -43, 2, 1, team); Hd(-5, -41, 2, 3, '#d8d0b8');
    }
  } else {
    Hd(-3, -36, 7, 7, skin); Hd(-3, -30, 7, 1, skinD); Hd(-3, -36, 1, 7, skinD);
    Hd(2, -34, 1, 1, Math.sin((o.clock || 0) * 1.3 + seed) > 0.975 ? skinD : ink); Hd(1, -35, 3, 1, shade(hair, 0.8)); Hd(4, -33, 1, 1, skin); Hd(2, -31, 2, 1, skinD); Hd(-1, -34, 1, 2, skinD);      // he blinks; a brow, a nose, a mouth and an ear
    const style = seed % 3;
    if (style !== 1) { Hd(-3, -37, 7, 2, hair); Hd(-3, -35, 2, 3, hair); } else Hd(-3, -36, 6, 1, shade(hair, 1.2));
    if (style === 2) Hd(-4, -35, 2, 6, hair);
    if (seed % 5 < 2) { Hd(1, -31, 3, 2, hair); Hd(0, -32, 1, 2, hair); }
    if (seed % 7 === 0) Hd(3, -35, 1, 3, shade(skin, 0.6));          // an old scar
    if (cls === 'retiarius') { Hd(-3, -36, 7, 1, team); Hd(-4, -36, 1, 3, teamD); }
    if (cls === 'dimachaerus') {
      Hd(-3, -38, 7, 3, metal); Hd(-3, -38, 6, 1, metalL); Hd(-4, -36, 2, 4, metal); Hd(-1, -39, 2, 1, metalD);
    }
  }

  // ---- his arms, and what is in them ----
  // Each from its shoulder: the upper arm at its turn, the forearm at its own from the elbow, and what the hand holds
  // at a turn of its own again.
  const long = c.weapon === 'spear' || c.weapon === 'trident';
  const s1x = pvx - 1 + leanAt(-26), s2x = pvx + 2 + leanAt(-26), sy0 = by - 26;
  const e1x = s1x + Math.cos(p.a1 * RAD) * p.r1, e1y = sy0 + Math.sin(p.a1 * RAD) * p.r1, hx = e1x + Math.cos(p.a2 * RAD) * p.r2, hy = e1y + Math.sin(p.a2 * RAD) * p.r2;
  const e2x = s2x + Math.cos(p.b1 * RAD) * p.q1, e2y = sy0 + Math.sin(p.b1 * RAD) * p.q1, gx = e2x + Math.cos(p.b2 * RAD) * p.q2, gy = e2y + Math.sin(p.b2 * RAD) * p.q2;
  const hand = (x, y) => { P(x - 1, y - 1, 3, 3, skin); P(x - 1, y + 1, 3, 1, skinD); };
  const sword = (x, y, turn, len, hook) => {      // a blade from a hand: bright along one edge and dark along the other, and a point of light at its tip
    const vx = Math.cos(turn * RAD), vy = Math.sin(turn * RAD);
    let tx = x + vx * len, ty = y + vy * len;
    limb(x + vx, y + vy, tx, ty, 2, blade, bladeD, undefined, 1, 1);
    if (hook) { const rx = vx * 0.64 - vy * 0.77, ry = vx * 0.77 + vy * 0.64; limb(tx, ty, tx + rx * 4, ty + ry * 4, 2, blade, null, undefined, 1, 1); tx += rx * 4; ty += ry * 4; }      // (the sica hooks forward)
    P(tx - 0.5, ty - 1, 1, 1, '#ffffff');
    if (weaponT === 3) { const k = ((o.clock || 0) * 0.55 + seed * 0.13) % 1; if (k < 0.22) P(x + vx * (1 + (len - 1) * k / 0.22) - 0.5, y + vy * (1 + (len - 1) * k / 0.22) - 0.5, 1, 1, '#ffffff'); }      // a glint runs up a fine blade
    P(x - vy - 1, y + vx - 1, 2, 2, hilt); P(x + vy - 1, y - vx - 1, 2, 2, hilt);
    return [tx, ty];
  };
  if (bare) {
    // what he held is on the sand, and his hands are empty: one hanging, and one raised if he asks for his life
    // (A man going down has only now let go of it, dk: the blade drops from his hand to lie in front of him, and his
    // shield is off his arm and over behind him.)
    const dk = o.falling && o.fallP !== undefined ? clamp((o.fallP - 0.3) / 0.3, 0, 1) : 1;
    if (dk < 1) {
      const tv = (p.av + poseTurn(-p.av) * dk) * RAD, vx = Math.cos(tv), vy = Math.sin(tv), wx = hx + ((long ? 10 : 6.5) - hx) * dk, wy = hy + (-0.5 - hy) * dk * dk;
      if (long) { limb(wx - vx * 9, wy - vy * 9, wx + vx * 12, wy + vy * 12, 1, wood); limb(wx + vx * 12, wy + vy * 12, wx + vx * 16, wy + vy * 16, c.weapon === 'trident' ? 2 : 1, blade); }
      else { limb(wx + vx * 0.5, wy + vy * 0.5, wx + vx * 9.5, wy + vy * 9.5, 1, blade); P(wx - 1, wy - 1, 1, 2, hilt); }
      if (c.shield) {
        const tall = cls === 'murmillo' ? 19 : cls === 'thraex' ? 10 : 8, w = q(6 + 2 * dk), h = q(tall + (3 - tall) * dk);
        const cx = pvx + 7 + (-14 - pvx - 7) * dk, cy0 = by - 29 + tall / 2, cy = cy0 + (-1.5 - cy0) * dk * dk - 5 * Math.sin(Math.PI * dk);
        P(cx - w / 2, cy - h / 2, w, h, teamD); P(cx - w / 2 + 1, cy - h / 2 + 1, w - 2, h - 2, team);
      }
    } else {
      if (long) { P(1, -1, 21, 1, wood); P(22, c.weapon === 'trident' ? -2 : -1, 4, c.weapon === 'trident' ? 2 : 1, blade); }
      else { P(7, -1, 9, 1, blade); P(6, -2, 1, 2, hilt); }
      if (c.shield) { P(-18, -3, 8, 3, teamD); P(-17, -2, 6, 1, team); }
    }
    limb(s1x, sy0, e1x, e1y, 3, arm); limb(e1x, e1y, hx, hy, 3, arm); joint(s1x, sy0, 3, arm); joint(e1x, e1y, 3, arm); P(hx - 1, hy - 1, 2, 2, skin);
    limb(s2x, sy0, e2x, e2y, 3, arm); joint(s2x, sy0, 3, arm);
    if (o.yielded && !o.falling) { limb(e2x, e2y, gx, gy, 2, skin); P(gx - 1, gy - 4, 1, 3, skin); }
    else { limb(e2x, e2y, gx, gy, 3, arm); joint(e2x, e2y, 3, arm); P(gx - 1, gy - 1, 2, 2, skin); }
    return;
  }
  // ---- his shield ----
  if (c.shield) {
    // The shield hangs on his other arm, the far one, out in front of him: it goes with his trunk and a little with his
    // lean, and is put out, lifted, dropped and tipped by his pose. The arm behind it is seen where the shield leaves
    // it bare. His sword arm is the near one, and is drawn after it: a blow passes in front of his own shield.
    const sbx = pvx + leanAt(-22) * 0.7 + p.sx, sby = by + p.sy, tipAt = y => p.st * (-21 - y) / 9;
    const Sd = (x, y, w, h, col) => rows(x, y, w, h, col, sbx, sby, tipAt);
    reachTo(s2x, sy0, sbx + 6.5, sby - 21.5, 4.2, skinD);
    if (cls === 'murmillo') {
      Sd(4, -29, 6, 19, teamD); Sd(5, -28, 4, 17, team); Sd(5, -28, 1, 17, teamL);
      Sd(4, -29, 6, 1, metal); Sd(4, -11, 6, 1, metal);
      Sd(6, -21, 2, 3, gold); Sd(5, -25, 4, 1, gold); Sd(5, -15, 4, 1, gold);
    } else if (cls === 'thraex') {
      Sd(4, -27, 6, 10, teamD); Sd(5, -26, 4, 8, team); Sd(5, -26, 1, 8, teamL);
      Sd(6, -23, 2, 2, gold); Sd(4, -27, 6, 1, metal);
    } else {
      Sd(5, -26, 4, 8, metal); Sd(4, -25, 6, 6, metal); Sd(5, -26, 2, 1, metalL); Sd(4, -25, 1, 3, metalL);
      Sd(5, -24, 4, 4, team); Sd(6, -23, 2, 2, metalL); Sd(9, -22, 1, 3, metalD);
    }
    if (o.shieldDmg) {          // cracks, then a corner gone
      const top = cls === 'murmillo' ? -29 : -27;
      Sd(6, top + 3, 1, 4, ink); Sd(7, top + 6, 1, 3, ink); Sd(5, top + 8, 2, 1, ink);
      if (o.shieldDmg >= 2) { Sd(7, top, 3, 3, '#3a2a1c'); Sd(6, top + 2, 2, 2, '#3a2a1c'); Sd(8, top + 5, 1, 3, ink); Sd(4, top + 5, 2, 1, ink); }
    }
  }
  // ---- weapon arm ----
  let tip;
  if (long) {
    const vx = Math.cos(p.av * RAD), vy = Math.sin(p.av * RAD), bk = 9 - p.wl, fw = 12 + p.wl, bx = hx + vx * fw, bY = hy + vy * fw;
    limb(hx - vx * bk, hy - vy * bk, bx, bY, 1, wood, null, undefined, 0, 1);
    tip = [bx + vx * 4, bY + vy * 4];
    if (c.weapon === 'spear') {
      limb(bx, bY, tip[0], tip[1], 1, blade, null, undefined, 0, 1);
      P(bx + vx * 1.5 - vy, bY + vy * 1.5 + vx, 1, 1, blade); P(bx + vx * 1.5 + vy, bY + vy * 1.5 - vx, 1, 1, bladeD);
    } else {
      limb(bx - vy * 2, bY + vx * 2, bx + vy * 2, bY - vx * 2, 1, bladeD, null, undefined, 0, 1);
      for (const k of [-2, 0, 2]) limb(bx - vy * k, bY + vx * k, bx - vy * k + vx * 4, bY + vx * k + vy * 4, 1, blade, null, undefined, 0, 1);
    }
  } else tip = sword(hx, hy, p.av, c.weapon === 'gladius' ? 9 : c.weapon === 'sica' ? 5 : 7, c.weapon === 'sica');
  joint(s1x, sy0, 3, arm); joint(e1x, e1y, 3, arm); limb(s1x, sy0, e1x, e1y, 3, arm, armD); limb(e1x, e1y, hx, hy, 3, arm, armD);      // (dark along one edge, so that it is seen where it lies across his own body)
  if (manica) P(e1x - 1, e1y - 1, 3, 1, armD);
  hand(hx, hy);
  if (landed && !left) {          // a tick of light at the point, where the blow stopped (the way it came is drawn over him: drawVfx, 'swing')
    inked = 0;
    P(tip[0] + 1, tip[1] - 3, 1, 7, 'rgba(255,255,255,.8)');
    inked = 1;
  }

  // ---- his other hand, where it holds no shield: a net, or a second blade ----
  if (cls === 'retiarius') {
    U(-8, -34, 5, 1, metalL); U(-8, -33, 4, 8, metal); U(-8, -33, 1, 8, metalL); U(-5, -33, 1, 8, metalD);   // shoulder guard
    limb(s2x, sy0, e2x, e2y, 3, arm); limb(e2x, e2y, gx, gy, 3, arm); joint(s2x, sy0, 3, arm); joint(e2x, e2y, 3, arm); P(gx - 1, gy - 1, 3, 3, skin);
    // the net, gathered, hanging from his hand; what is lowest of it swings a little behind the rest
    const f1 = p.flap * 0.4, f2 = p.flap * 0.8;
    P(gx - 1, gy + 1, 5, 6, '#cfc3a0'); P(gx - f1, gy + 7, 3, 4, '#cfc3a0'); P(gx + 1 - f2, gy + 11, 1, 3, '#b3a785');
    for (let i = 0; i < 5; i++) P(gx + (i & 1) - (i > 2 ? f1 : 0), gy + 2 + i * 2, 1, 1, '#8f8363');
    P(gx + 2, gy + 2, 1, 1, '#8f8363'); P(gx + 2, gy + 6, 1, 1, '#8f8363');
  } else if (!c.shield) {
    const t2 = sword(gx, gy, p.bv, 7, false);
    limb(s2x, sy0, e2x, e2y, 3, arm); limb(e2x, e2y, gx, gy, 3, arm); joint(s2x, sy0, 3, arm); joint(e2x, e2y, 3, arm); P(gx - 1, gy - 1, 3, 3, skin);
    if (landed && left) { inked = 0; P(t2[0] + 1, t2[1] - 3, 1, 7, 'rgba(255,255,255,.8)'); inked = 1; }
  }
  // (a man in the net: the net is laid over him once he is drawn, by drawSprite, which knows his shape: sprNet)
}

// ---------- beasts ----------
// bw/bh body, lh/lw legs, hw/hh head, hy head height relative to the back, tail style
// The beasts are drawn to a man's measure. He stands 38 high to the crown of his head, which makes a pixel a little under
// two inches; and by that a great bear's back comes to his chest, its shoulders stand nearly as high as his own, and
// from nose to rump it is longer than he is tall; a lion's back is at his waist and its mane at his chest, a boar's
// is at his hip, and a wolf's a little under that. (They were drawn at some two thirds of this: the bear a large dog,
// the lion and the wolf no higher than a man's knee.)
// back: so long a body is set that far back from the spot the beast stands on. Its head then comes as near a man as
// it did when the beast was small and no nearer, the rest of it is behind, and the spot it stands on is near the middle
// of its length.
const BEAST_ART = {
  boar: { col: '#5e4636', bw: 27, bh: 13, lh: 6, lw: 4, hw: 10, hh: 10, hy: 4, tail: 0, back: 7 },
  wolf: { col: '#8b8e94', bw: 23, bh: 8, lh: 9, lw: 3, hw: 8, hh: 7, hy: -3, tail: 1, back: 5 },
  lion: { col: '#c9974a', bw: 30, bh: 11, lh: 11, lw: 4, hw: 10, hh: 10, hy: -4, tail: 2, mane: '#8a5a22', back: 8 },
  bear: { col: '#6b4a2e', bw: 36, bh: 16, lh: 10, lw: 6, hw: 12, hh: 11, hy: 3, tail: 0, back: 10 },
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

// A beast, with the same dark line round it as a fighter has. Each kind has its own head, ears, tail and markings;
// what they share is a rounded body on BEAST_ART's measures, legs that step in diagonal pairs, a mouth that opens
// to strike, and wounds that show.
function beastRects(o) {
  const kind = o.g.cls, bear = kind === 'bear', a = BEAST_ART[kind], d = o.facing, X = Math.round(o.x) - d * (a.back || 0), Y = Math.round(o.y), T = o.clock || 0;
  const white = o.flash > HIT_WHITE, hurtK = o.flash > 0 && !white ? o.flash / HIT_WHITE : 0;
  let inked = 1;      // body has the dark line round it; shadow, claws, the flash of a blow and a net do not
  const P = (x, y, w, h, col) => sprPut(d > 0 ? X + x : X - x - w, Y + y, w, h, white ? '#fff' : hurtK ? flush(col, hurtK) : col, inked);
  const col = a.col, colD = shade(col, 0.7), colDD = shade(col, 0.52), colL = shade(col, 1.22), ink = '#1c1310', hb = Math.floor(a.bw / 2);
  const belly = { boar: shade(col, 0.85), wolf: '#c9ccd2', lion: '#e3c486', bear: shade(col, 0.82) }[kind];
  const eye = { boar: '#c23b2e', wolf: '#e8c84a', lion: '#e8a83a', bear: '#1c1310' }[kind];
  const seed = faceSeed(o.g);
  // its shadow: a pool under it; or, out in the province, where the sun is somewhere (o.shadow.cast), thrown from it as a man's is
  // (or, where it throws one of its own shape, sprShadow, only what is dark under it)
  // (hs: a beast with a back has so long a head that the dark goes on under that as well, whichever way it faces)
  { const sh = o.shadow && o.shadow.cast ? o.shadow : null, own = !!o.shadow && !!o.shadow.sil && o.shadow.a > 0 && !o.solid && !o.plain && !(o.down && !o.falling);
    const hs = a.back ? a.hw : 0, sx0 = X - hb - (d < 0 ? hs : 0), sl = a.bw + hs;
    if (o.shadow && o.shadow.air) { /* off the ground: what is dark under it is left on the sand (drawFighter) */ }
    else if (own) { sprPut(sx0 - 1, Y - 2, sl + 4, 3, `rgba(0,0,0,${(o.shadow.a * 0.7).toFixed(3)})`, 0); sprPut(sx0 + 1, Y - 1, sl + 2, 2, `rgba(0,0,0,${(o.shadow.a * 0.8).toFixed(3)})`, 0); }
    else if (!sh) { sprPut(sx0 - 2, Y - 2, sl + 8, 3, 'rgba(0,0,0,.2)', 0); sprPut(sx0 + 1, Y - 1, sl + 2, 2, 'rgba(0,0,0,.18)', 0); }
    else { const sc = `rgba(0,0,0,${(sh.a * 0.9).toFixed(3)})`, lf = sh.dir < 0 ? sh.len : 0; sprPut(sx0 - 2 - lf, Y - 2, sl + 4 + sh.len, 3, sc, 0); sprPut(sx0 + 1, Y - 1, sl + 2, 2, `rgba(0,0,0,${(sh.a * 0.8).toFixed(3)})`, 0); if (sh.len > 3) sprPut(sh.dir < 0 ? sx0 - 4 - sh.len : X + hb + 2 + sh.len + (d > 0 ? hs : 0), Y - 2, 2, 2, sc, 0); } }

  if (o.down && !o.falling) {                    // on its side, legs out, done
    if (bear) {                                  // (so much of it lies in a mound, round over the back, its head on the sand before it)
      const w = a.bw, h = a.bh - 2;
      P(-hb + 7, -h, w - 15, 1, colL); P(-hb + 4, -h + 1, w - 8, 1, col); P(-hb + 2, -h + 2, w - 4, 1, col); P(-hb + 1, -h + 3, w - 2, 1, col); P(-hb, -h + 4, w, h - 7, col);
      P(-hb, -3, w, 2, colD); P(-hb + 1, -1, w - 2, 1, colDD);
      P(-hb + 2, -h + 5, 8, h - 9, shade(col, 0.9)); P(hb - 11, -h + 3, 9, h - 7, shade(col, 1.08));
      for (let k = 5; k < w - 5; k += 4) P(-hb + k, -h + 5 + (k & 4 ? 1 : 0), 1, 2, colD);
      P(-hb + 8, -h - 4, a.lw, 5, colD); P(-hb + 8, -h - 5, a.lw + 1, 1, colDD); P(hb - a.lw - 9, -h - 3, a.lw, 5, colD); P(hb - a.lw - 9, -h - 4, a.lw + 1, 1, colDD);      // its legs, stiff
      P(hb - 2, -a.hh + 1, a.hw, 1, colL); P(hb - 2, -a.hh + 2, a.hw + 1, a.hh - 2, col); P(hb - 2, -2, a.hw + 1, 2, colD); P(hb - 1, -a.hh - 1, 3, 2, colD);      // its head, and an ear
      P(hb + a.hw - 2, -6, 6, 5, '#a8845c'); P(hb + a.hw - 2, -6, 6, 1, '#c09a6e'); P(hb + a.hw - 2, -1, 6, 1, '#8a6a48'); P(hb + a.hw + 2, -6, 2, 2, ink);
      P(hb + a.hw - 5, -a.hh + 4, 2, 1, ink); P(hb + a.hw + 3, -1, 2, 1, '#b3261c');      // the eye, shut, and the tongue
      return;
    }
    P(-hb + 1, -a.bh + 1, a.bw - 2, 1, colL); P(-hb, -a.bh + 2, a.bw, a.bh - 3, col); P(-hb + 1, -1, a.bw - 2, 1, colDD); P(-hb, -3, a.bw, 2, colD);
    P(-hb + 3, -a.bh - 3, a.lw, 5, colD); P(-hb + 3, -a.bh - 4, a.lw + 1, 1, colDD); P(hb - a.lw - 4, -a.bh - 3, a.lw, 5, colD); P(hb - a.lw - 4, -a.bh - 4, a.lw + 1, 1, colDD);
    if (a.mane) { P(hb - 6, -a.hh - 2, a.hw + 4, a.hh + 2, a.mane); P(hb - 5, -a.hh - 3, a.hw + 1, 1, shade(a.mane, 1.2)); }
    P(hb - 1, -a.hh + 1, a.hw, a.hh - 1, col); P(hb - 1, -2, a.hw, 2, colD); P(hb + a.hw - 2, -4, 3, 3, belly);
    P(hb + a.hw - 3, -a.hh + 3, 2, 1, ink);                         // the eye, shut
    P(hb + a.hw, -1, 2, 1, '#b3261c');                              // the tongue
    if (kind === 'wolf') P(-hb - 5, -3, 6, 2, col);
    if (kind === 'lion') { P(-hb - 6, -2, 7, 1, col); P(-hb - 8, -3, 3, 2, a.mane); }
    return;
  }

  // It gathers itself and springs: back on its haunches, then its whole length forward with its forefeet off the
  // ground, and settling back onto them. Struck, it flinches back.
  const strike = !o.windup && o.atkAnim > 0.45;
  const lunge = (o.windup ? -3 : strike ? 5 : Math.round(o.atkAnim * 5)) - (o.hit > 0.65 ? 2 : o.hit > 0.25 ? 1 : 0);
  const frame = o.moving ? Math.floor(o.walk) % 4 : -1;
  const bob = o.moving ? frame % 2 : (Math.sin(T * (o.hurt >= 2 ? 4.6 : 2.2)) > 0.6 ? 1 : 0);
  const sw = o.moving ? [2, 0, -2, 0][frame] : 0;
  const crouch = o.windup ? 1 : 0;                                  // it gathers itself before it springs
  const x0 = -hb + lunge, top = -(a.lh + a.bh) - (o.moving ? bob : 0) + crouch, bw = a.bw, bh = a.bh, lh = a.lh - crouch, lw = a.lw;

  // ---- legs: far pair behind in shade, near pair in front; diagonal pairs swing together, the stepping foot lifted ----
  const leg = (x, swing, c, cD, claws, raise) => {      // (raise: lifted so far off the ground, as its forefeet are when it springs)
    const up = Math.ceil(lh / 2), lo = lh - up, lift = (o.moving && swing > 0 ? 1 : 0) + (raise || 0);
    P(x, -lh, lw + 1, up, c);                                       // thigh or shoulder
    P(x + Math.sign(swing), -lo - lift, lw, lo, c); P(x + Math.sign(swing), -lo - lift, 1, lo, cD);
    const px = x + Math.sign(swing) + (swing ? swing > 0 ? 1 : -1 : 0), flat = bear ? 1 : 0;      // (flat: a bear's foot is broad and long, and it walks on the whole of it)
    if (flat) P(px, -2 - lift, lw + 1, 1, cD);
    P(px, -1 - lift, lw + 1 + flat, 1, cD);                         // the paw or hoof
    if (claws) { inked = 0; P(x + Math.sign(swing) + lw + (swing > 0 ? 1 : 0) + flat, -1 - lift, 1 + flat, 1, '#f2ecd8'); inked = 1; }
  };
  const claws = bear || kind === 'lion', hind = bear ? 2 : 0;      // (hind: a bear's rump is round, and its hind legs are under it and not at the end of it)
  const tuck = bear || kind === 'boar' ? 0 : kind === 'wolf' ? 2 : 3;      // (how far a lion's belly or a wolf's is drawn up behind its chest: its thighs reach up to it)
  if (tuck) P(x0 + 1, -lh - tuck, lw + 1, tuck, colD);
  leg(x0 + 1 + hind, -sw, colD, colDD, false); leg(x0 + bw - lw - 5 + (strike ? 1 : 0), sw, colD, colDD, false, strike ? 2 : 0);
  // ---- tail ----
  const wag = Math.sin(T * (o.moving ? 9 : 3) + seed) > 0 ? 1 : 0;
  if (kind === 'wolf') { P(x0 - 3, top + 1, 4, 3, col); P(x0 - 7, top + 2 + wag, 5, 4, col); P(x0 - 8, top + 5 + wag, 3, 2, belly); P(x0 - 7, top + 2 + wag, 5, 1, colD); }
  if (kind === 'lion') { P(x0 - 4, top + 2, 5, 1, col); P(x0 - 6, top + 1 - wag, 2, 2, col); P(x0 - 7, top - 2 - wag, 1, 4, col); P(x0 - 9, top - 4 - wag, 3, 3, a.mane); }
  if (kind === 'boar') { P(x0 - 1, top + 2, 1, 2, colD); P(x0 - 2, top + 1 + wag, 1, 2, colD); }
  if (bear) P(x0 - 1, top + 3, 2, 2, colD);
  // ---- body: rounded at the corners, lit along the back, in shade under the belly ----
  if (bear) {
    // (A bear is too big to be a box with its corners off. Its rump is round and its belly hangs; its shoulders stand in
    // a hump above its back, the highest of it; and its coat is shag all over, with a fringe of it under the belly. It
    // is lit from above, so it is light along the top, dark below, and darker where the shoulder and the haunch stand out.)
    const cM = shade(col, 1.1), cS = shade(col, 0.86);
    P(x0 + 4, top, bw - 4, 1, cM); P(x0 + 2, top + 1, bw - 2, 1, cM); P(x0 + 1, top + 2, bw - 1, 1, cM); P(x0, top + 3, bw, bh - 8, col);
    P(x0, top + bh - 5, bw, 2, cS); P(x0 + 1, top + bh - 3, bw - 1, 1, colD); P(x0 + 2, top + bh - 2, bw - 3, 1, colD); P(x0 + 4, top + bh - 1, bw - 7, 1, colDD);
    P(x0 + bw - 19, top - 1, 18, 1, cM); P(x0 + bw - 15, top - 2, 13, 1, cM); P(x0 + bw - 12, top - 3, 9, 1, cM); P(x0 + bw - 10, top - 4, 5, 1, colL);      // the hump
    P(x0 + 4, top, bw - 23, 1, colL); P(x0 + bw - 19, top - 1, 4, 1, colL); P(x0 + bw - 15, top - 2, 3, 1, colL); P(x0 + bw - 12, top - 3, 2, 1, colL);      // the light along the top of it, behind the hump
    P(x0 + bw - 5, top - 3, 2, 1, colL); P(x0 + bw - 3, top - 2, 1, 1, colL); P(x0 + bw - 2, top - 1, 1, 1, colL);                                           // and before it
    P(x0 + bw - 14, top + 2, 1, bh - 8, cS); P(x0 + bw - 13, top + bh - 6, 1, 1, cS); P(x0 + 9, top + 5, 1, bh - 10, cS); P(x0 + 8, top + bh - 5, 1, 1, colD);      // behind the shoulder, and before the haunch
    for (let k = 4; k < bw - 4; k += 4) if (k !== 8) P(x0 + k, top + 4 + (k & 4 ? 1 : 0), 1, 2, colD);      // shag, in two ragged rows
    for (let k = 6; k < bw - 6; k += 4) P(x0 + k, top + bh - 8 + (k & 4 ? 0 : 1), 1, 2, colD);
    P(x0 + 11, top + bh - 2, bw - 23, 1, belly); P(x0 + 12, top + bh, 3, 1, colDD); P(x0 + 17, top + bh, 2, 1, colDD); P(x0 + 21, top + bh, 3, 1, colDD);      // and what hangs under it
  } else {
    // (At a man's measure a lion or a wolf is not a box either: its chest is deep and its belly is drawn up behind it
    // (tuck), so the body is the depth of the loin all along and the chest hangs below that in front. A boar is deep
    // all the way, and highest at the shoulder, where the ridge of bristles stands.)
    const cut = Math.round(bw * 0.45), lb = bh - tuck;
    P(x0 + 2, top, bw - 4, 1, colL); P(x0 + 1, top + 1, bw - 2, 1, col); P(x0, top + 2, bw, lb - 4, col);
    P(x0, top + lb - 2, bw, 1, colD); P(x0 + 1, top + lb - 1, bw - 2, 1, colDD);
    if (tuck) { P(x0 + cut - 3, top + lb - 2, 3, 2, col); P(x0 + cut - 3, top + lb, 3, 1, colDD); }
    P(x0 + cut, top + lb - 2, bw - cut, tuck + 1, col); P(x0 + cut, top + bh - 2, bw - cut, 1, colD); P(x0 + cut + 1, top + bh - 1, bw - cut - 2, 1, colDD);
    P(x0 + cut + 2, top + bh - 2, bw - cut - 7, 1, belly);
    P(x0, top + 2, 1, 1, colD);                                       // the haunch
    P(x0 + 1, top + 3, 6, lb - 6, shade(col, 0.9)); P(x0 + bw - 9, top + 2, 8, bh - 5, shade(col, 1.08));      // hip and shoulder
    if (kind === 'boar') { P(x0 + bw - 14, top - 1, 13, 1, col); P(x0 + bw - 11, top - 2, 8, 1, colL); }      // the shoulder
  }
  if (kind === 'boar') { for (let k = 1; k < bw - 1; k += 2) { const up = k >= bw - 11 && k < bw - 3 ? 2 : k >= bw - 14 ? 1 : 0; P(x0 + k, top - 1 - up - (k % 4 === 1 ? 1 : 0), 1, 1 + (k % 4 === 1 ? 1 : 0), ink); } P(x0 + 4, top + 4, bw - 12, 1, colL); }      // a ridge of bristles
  if (kind === 'wolf') { P(x0 + 2, top, bw - 5, 2, colD); P(x0 + bw - 7, top + 2, 4, 1, colD); }          // a dark saddle
  if (kind === 'lion') P(x0 + 2, top + 1, bw - 10, 1, colL);
  // ---- wounds ----
  if (o.hurt) { const bl = '#a3261b', blD = '#7a1a12'; P(x0 + 6, top + 2, 3, 2, bl); P(x0 + 7, top + 4, 1, 2, blD); if (o.hurt >= 2) { P(x0 + bw - 9, top + 3, 2, 3, bl); P(x0 + 3, top + 4, 2, 1, bl); } if (o.hurt >= 3) { P(x0 + 9, top + 1, 4, 1, bl); P(x0 + bw - 5, top + bh - 3, 2, 3, blD); } }
  // near legs go over the body (and the near forefoot, when it springs, is up and reaching: a lion's or a bear's with the claws out)
  if (tuck) { P(x0 + 2, -lh - tuck - 1, lw + 3, tuck + 1, col); P(x0 + 2, -lh - tuck - 1, 1, tuck + 1, shade(col, 0.9)); }
  leg(x0 + 3 + hind, sw, col, colD, claws); leg(x0 + bw - lw - 2 + (strike ? (claws ? 3 : 1) : 0), strike ? 1 : -sw, col, colD, claws, strike ? (claws ? 3 : 2) : 0);

  // ---- head ----
  // (a boar puts its head down to charge and throws it up as it strikes; the others go for him with the head up)
  const toss = kind === 'boar' ? (o.windup ? 2 : strike ? -2 : 0) : strike ? -1 : 0;
  const hx = x0 + bw - 2, hy = top + a.hy + (o.moving ? 0 : bob) + crouch + toss, hw = a.hw, hh = a.hh;
  const open = o.atkAnim > 0.3 || o.windup;
  if (kind === 'lion') {                         // the mane first: a ruff all round the face
    const m = a.mane, mL = shade(m, 1.25), mD = shade(m, 0.75);
    P(hx - 5, hy - 2, hw + 4, hh + 5, m); P(hx - 4, hy - 4, hw + 1, 2, m); P(hx - 6, hy, 2, hh + 1, mD); P(hx - 4, hy + hh + 3, hw, 1, mD);
    P(hx - 3, hy - 4, hw - 2, 1, mL); P(hx - 4, hy - 2, 1, 3, mL); for (let k = 0; k < 6; k++) P(hx - 4 + k * 2, hy + 2 + (k % 2) * 3, 1, 4, mD);
  }
  if (kind === 'wolf') P(hx - 2, hy + 1, 4, hh, shade(col, 0.92));          // the ruff of the neck
  if (bear) {                                   // a long head carried low, under the hump: the brow falls away to the muzzle, and the neck is as thick as the head
    P(hx + 1, hy, hw - 4, 1, colL); P(hx, hy + 1, hw - 1, 1, col); P(hx + hw - 3, hy + 1, 2, 1, colL); P(hx, hy + 2, hw, hh - 2, col); P(hx, hy + hh - 2, hw, 2, colD);
    P(hx, hy + 2, 1, hh - 4, shade(col, 0.86));
  } else { P(hx + 1, hy, hw - 1, 1, colL); P(hx, hy + 1, hw, hh - 1, col); P(hx, hy + hh - 2, hw, 2, colD); }
  // ears
  if (kind === 'wolf') { P(hx + 1, hy - 3, 3, 3, col); P(hx + 1, hy - 5, 2, 2, col); P(hx + 1, hy - 6, 1, 1, colD); P(hx + 2, hy - 3, 1, 3, '#6a4a52'); P(hx + 5, hy - 3, 2, 3, colD); P(hx + 5, hy - 4, 1, 1, colD); }
  else if (kind === 'boar') { P(hx + 1, hy - 3, 3, 4, colD); P(hx + 2, hy - 2, 1, 2, '#8a6a5a'); }
  else if (bear) { P(hx + 1, hy - 2, 3, 2, colD); P(hx + 2, hy - 3, 1, 1, colD); P(hx + 2, hy - 1, 1, 1, colDD); P(hx + 5, hy - 2, 2, 2, colD); }      // round, and small for the head
  else { P(hx + 2, hy - 2, 3, 2, col); P(hx + 3, hy - 1, 1, 1, '#8a5a3a'); }
  // muzzle
  const mz = hy + hh - 4;
  if (kind === 'wolf') { P(hx + hw - 1, mz, 5, 3, col); P(hx + hw - 1, mz + 2, 5, 1, belly); P(hx + hw - 1, mz, 5, 1, colL); P(hx + hw + 3, mz, 1, 1, ink); P(hx + 1, hy + hh - 2, hw - 2, 1, belly); }
  else if (kind === 'boar') { P(hx + hw - 1, mz - 2, 4, 6, col); P(hx + hw - 1, mz - 2, 4, 1, colL); P(hx + hw + 2, mz - 2, 1, 6, '#8a6a5a'); P(hx + hw + 2, mz - 1, 1, 1, ink); P(hx + hw + 2, mz + 2, 1, 1, ink); }
  else if (kind === 'lion') { P(hx + hw - 3, mz - 2, 5, 5, belly); P(hx + hw - 3, mz - 2, 5, 1, colL); P(hx + hw, mz - 2, 2, 2, '#5a3a2a'); P(hx + hw - 4, mz + 3, 5, 1, '#f4ead4'); }
  else { P(hx + hw - 2, mz - 1, 6, 4, '#a8845c'); P(hx + hw - 2, mz - 1, 6, 1, '#c09a6e'); P(hx + hw - 2, mz + 2, 6, 1, '#8a6a48'); P(hx + hw + 2, mz - 1, 2, 2, ink); }
  // the eye: it narrows when it strikes, and now and then it blinks (a bear's is small, and set low in its face)
  const blink = !open && Math.sin(T * 1.1 + seed) > 0.975, wolf = kind === 'wolf', ex = hx + hw - (wolf ? 3 : bear ? 4 : 5), ey = hy + (wolf ? 2 : 3);
  if (!blink) { P(ex, ey, open || !(wolf || bear) ? 2 : 1, 1, eye); if (!bear) P(ex - 1, ey - 1, wolf ? 3 : 4, 1, colD); } else P(ex - 1, ey, 3, 1, colD);
  if (kind === 'boar') { P(hx + hw - 1, hy + hh - 2, 2, 2, '#f2ecd8'); P(hx + hw + 1, hy + hh - 4, 1, 3, '#f2ecd8'); P(hx + hw + 2, hy + hh - 6, 1, 2, '#ffffff'); }       // tusks, curving up
  // the mouth: open to bite, with the teeth showing
  if (open) {
    const jx = hx + hw - (bear ? 2 : 1), jw = kind === 'wolf' ? 5 : bear ? 6 : 4;
    P(jx, hy + hh - 1, jw, 2, '#7a1a12'); P(jx, hy + hh + 1, jw - 1, 1, colD);
    P(jx + 1, hy + hh - 1, 1, 1, '#ffffff'); P(jx + 3, hy + hh - 1, 1, 1, '#ffffff'); P(jx + 2, hy + hh, 1, 1, '#ffffff');
    if (kind === 'lion' || bear) P(jx + jw - 1, hy + hh - 1, 1, 2, '#ffffff');
  }
  // (what it struck with, seen in the air in front of it, is drawn over the fight: 'maul', in drawVfx; and a net over it by drawSprite: sprNet)
}

// The arena sprite on a portrait canvas. Beasts still use this; fighters get a close-up (art.js).
function drawSpritePortrait(canvas, g, team, col, colD) {
  const ctx = canvas.getContext('2d');
  const full = canvas.width >= 100;
  const low = !full && g.beast;                 // a beast stands low: in a small frame it is shown whole, not cropped as a man is to his head
  // (Whole, and in the middle: it is set by its own length, tail and all, and one whose body is too long for the frame
  // at the usual size is drawn smaller. Before, every beast stood too far to the right in a small frame, and its head
  // was cut off by the edge. If even then it is a little too long, as a bear is, or a lion with its tail, it is the
  // end of its tail or its rump that is cut short and not its head.)
  const box = g.beast ? beastBox(g) : null, body = box ? box.aft + box.fore : 0, len = box ? box.rear + box.fore : 0;
  const s = box ? Math.max(1, Math.min(full ? 3 : Math.round(canvas.width / 30), Math.round(canvas.width / (body + 6)))) : full ? 3 : Math.max(2, Math.round(canvas.width / 18));
  const w = canvas.width / s, h = canvas.height / s;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#54433a'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#483930';
  for (let y = 4, r = 0; y < h; y += 6, r++) { ctx.fillRect(0, y, w, 1); for (let x = r % 2 ? 4 : 10; x < w; x += 12) ctx.fillRect(x, y - 5, 1, 5); }
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, w, 2);
  if (full) { ctx.fillStyle = '#c9a763'; ctx.fillRect(0, h - 5, w, 5); ctx.fillStyle = '#a88a52'; ctx.fillRect(0, h - 5, w, 1); }
  drawSprite(ctx, {
    x: box ? Math.round(Math.min((w - len) / 2, w - 1 - len)) + box.rear : Math.round(w / 2) - (full ? 4 : 2), y: low ? Math.round(h * 0.74) : full ? Math.round(h) - 3 : Math.round(h) + 20, facing: 1, g, team: team || 0, col, colD,
    moving: false, walk: 0, clock: 0, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0,
  });
}

// A small picture from the interface's icon maps (art.js), drawn on the fight's own canvas.
function drawIcon(ctx, name, x, y, s) {
  const map = typeof ICONS !== 'undefined' && ICONS[name];
  if (!map) return;
  map.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = ART_PAL[row[i]]; if (c) { ctx.fillStyle = c; ctx.fillRect(x + i * s, y + j * s, s, s); } } });
}
const STYLE_COL = { str: '#e2695c', agi: '#ffd24a', skl: '#8fc0ff' };

// The card before a fight, where a side is all beasts, whose bodies are long and set back (BEAST_ART). Men stand in
// a rank a fixed step apart, which would leave a bear or a lion hanging over the edge of the card and hiding
// whatever stood behind it. Such a side is set out by the beasts' own lengths: the longest innermost and drawn
// first, each of the others far enough out from it that the head of the one behind is seen past it, and all of them
// at a size the card will hold with what is written on it: a side of several has its count and its strength written
// further across the card than the two words one beast alone has, so its rank is given less of the card's width (80
// against 100) and the innermost nose stops short of the writing. It gives back who they are in the order they are
// drawn (show), how far in each stands from the outermost (at), how far the rank reaches out beyond that one (out),
// and the size (z); or nothing, for a side with a man in it, which is drawn as it always was.
function introRank(first) {
  if (!first.length || !first.every(f => f.g.beast) || !first.some(f => BEAST_ART[f.g.cls].back)) return null;
  const len = f => { const b = beastBox(f.g); return b.aft + b.fore; };
  const show = first.slice().sort((p, q) => len(q) - len(p)), n = show.length, box = show.map(f => beastBox(f.g)), at = new Array(n).fill(0);
  for (let i = n - 2; i >= 0; i--) at[i] = at[i + 1] + Math.max(6, box[i + 1].fore - box[i].fore + 0.36 * len(show[i]));
  let out = 0, inn = 0, tall = 0;
  for (let i = 0; i < n; i++) { out = Math.max(out, box[i].aft - at[i]); inn = Math.max(inn, at[i] + box[i].fore); tall = Math.max(tall, box[i].tall); }
  return { show, at, out, z: Math.min(n === 1 ? 2.3 : n === 2 ? 1.8 : 1.45, (n === 1 ? 100 : 80) / (out + inn), 56 / tall) };
}

// The announcement of an ability: the sand dims, a slanted band in his side's colour sweeps in with streaks of speed,
// his likeness close up at one end and the ability's name at the other, and it is gone again in under a second.
// Drawn on the interface layer (320 by 180). Your side comes in from the left, the other from the right.
// The card before a fight. Two halves come in from the two sides, each in its side's colour with its men drawn large;
// they meet with a clash and VS between them; beneath, whose style has the edge and how the two sides weigh against each
// other. Then the halves part and the cloth falls.
function drawIntro(ctx, B, T) {
  const ti = B.introDur - B.intro, cl = v => clamp(v, 0, 1);
  const e = 1 - Math.pow(1 - cl((ti - 0.3) / 0.45), 3), o = Math.pow(cl((0.55 - B.intro) / 0.45), 2), live = Math.min(e, 1 - o);
  if (live <= 0) return;
  const side = t => B.fighters.filter(f => f.team === t), one = t => side(t).length === 1 ? side(t)[0] : null;
  const power = t => side(t).reduce((n, q) => n + q.g.stats.str + q.g.stats.agi + q.g.stats.skl, 0);
  const beast = t => side(t).some(f => f.g.beast);
  const clash = ti - 0.75, jolt = clash >= 0 && clash < 0.3 ? 1 - clash / 0.3 : 0;
  const top = 50, bot = 112, mid = 160, skew = 12;
  ctx.save();
  ctx.fillStyle = `rgba(8,5,2,${(0.5 * live).toFixed(3)})`; ctx.fillRect(0, 0, 320, 180);
  for (const t of [0, 1]) {
    const dir = t ? -1 : 1, off = -dir * ((1 - e) * 230 + o * 230) + (jolt ? Math.round(Math.sin(ti * 90 + t) * jolt * 2) : 0);
    const fs = side(t), col = B.col[t], colD = B.colD[t];
    const inner = mid - dir * 3 + off, outer = (t ? 340 : -20) + off;
    const half = () => { ctx.beginPath(); ctx.moveTo(outer, top); ctx.lineTo(inner + skew, top); ctx.lineTo(inner - skew, bot); ctx.lineTo(outer, bot); ctx.closePath(); };
    half(); ctx.fillStyle = colD; ctx.fill();
    const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(0.5, col); g.addColorStop(1, 'rgba(0,0,0,.4)');
    half(); ctx.globalAlpha = 0.85; ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1;
    ctx.save(); half(); ctx.clip();
    for (let i = 0; i < 9; i++) {               // the light moving across it
      const y = top + 3 + (i * 29) % (bot - top - 6), x = ((i * 67 + T * dir * 90) % 240 + 240) % 240 + (t ? 150 : -40);
      ctx.fillStyle = `rgba(255,255,255,${(0.06 + (i % 3) * 0.04).toFixed(2)})`; ctx.fillRect(x + off, y, 30 + (i % 4) * 12, 1);
    }
    // its men, large: one alone stands tall, a band stands in a rank (and a side of beasts by the beasts' own lengths: introRank)
    const first = fs.slice(0, 4), n = first.length, rank = introRank(first), show = rank ? rank.show : first;
    const zoom = rank ? rank.z : n === 1 ? 2.3 : n === 2 ? 1.8 : 1.45, x0 = (t ? 320 - (n === 1 ? 34 : 26) : (n === 1 ? 34 : 26)) + off, gap = n === 1 ? 0 : Math.min(18, 36 / (n - 1));
    show.forEach((f, i) => {
      const k = n - 1 - i, x = rank ? (t ? 318 : 2) + off + dir * (rank.out + rank.at[i]) * zoom : x0 + dir * k * gap, bob = Math.round(Math.sin(T * 3 + i * 1.7) * 0.6);
      ctx.save(); ctx.translate(Math.round(x), bot + (f.g.beast ? (n === 1 ? 2 : 0) : n === 1 ? 34 : 14) + (f.g.beast ? 0 : bob) + (k % 2 ? -3 : 0)); ctx.scale(zoom, zoom);
      drawSprite(ctx, { x: 0, y: 0, facing: dir, g: f.g, team: f.team, col, colD, moving: false, walk: 0, clock: T + i, atkAnim: 0, flash: clash >= 0 && clash < 0.08 ? 1 : 0, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: f.noHelm, cheer: n === 1 && clash > 0.5 && clash < 1.5 && !f.g.beast ? T : 0 });
      ctx.restore();
    });
    ctx.restore();
    ctx.fillStyle = '#e0aa3e'; ctx.fillRect(t ? inner : outer, top - 2, Math.abs(inner - outer) + skew, 2); ctx.fillRect(t ? inner - skew : outer, bot, Math.abs(inner - outer) + skew, 2);
    // who they are
    const f1 = one(t), tx = mid - dir * 20 + off, ta = cl((ti - 0.55) / 0.3);
    ctx.globalAlpha = ta; ctx.textAlign = t ? 'left' : 'right'; ctx.textBaseline = 'alphabetic';
    const name = f1 ? (f1.g.beast ? 'A ' + f1.c.name : f1.g.name) : (B.names ? B.names[t] : `${fs.length} fighters`);
    let size = 12; ctx.font = `bold ${size}px Cinzel, Georgia, serif`;
    while (size > 6 && ctx.measureText(name.toUpperCase()).width > (f1 ? 92 : 66)) { size--; ctx.font = `bold ${size}px Cinzel, Georgia, serif`; }
    ctx.fillStyle = 'rgba(20,10,4,.85)'; ctx.fillText(name.toUpperCase(), tx + 1, 70 + 1.2); ctx.fillStyle = '#fff6dc'; ctx.fillText(name.toUpperCase(), tx, 70);
    ctx.font = 'bold 5px Consolas, monospace';
    const lines = [];
    if (f1 && f1.g.beast) lines.push(['A BEAST', '#f1e6c8']);
    else if (f1) {
      lines.push([`THE ${f1.c.name.toUpperCase()}`, '#f1e6c8']);
      lines.push([`POWER ${power(t)}   ${f1.style ? STAT_NAMES[f1.style].toUpperCase() : 'NO STYLE'}`, f1.style ? STYLE_COL[f1.style] : '#c9b9a0']);
      if ((f1.g.wins || 0) + (f1.g.losses || 0) > 0) lines.push([`${f1.g.wins || 0} WON   ${f1.g.losses || 0} LOST`, '#c9b9a0']);
    } else {
      lines.push([`${fs.length} FIGHTERS   POWER ${power(t)}`, '#f1e6c8']);
      const ns = fs.map(f => f.g.beast ? f.c.name : f.g.name);
      for (let i = 0; i < Math.min(ns.length, 6); i += 2) lines.push([ns.slice(i, i + 2).join(', ').toUpperCase() + (i + 2 >= 6 && ns.length > 6 ? ' ...' : ''), '#c9b9a0']);
    }
    lines.forEach(([str, c], i) => edgedText(ctx, str, tx, 79 + i * 7, c, 0.6));
    ctx.globalAlpha = 1;
  }
  // VS, struck where the halves meet
  if (clash >= 0 && !o) {
    const k = cl(clash / 0.16), sc = 3 - 2 * k, vy = (top + bot) / 2;
    ctx.save(); ctx.translate(mid, vy); ctx.rotate(-0.12); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(14,8,4,.9)'; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(14, 0); ctx.lineTo(0, 15); ctx.lineTo(-14, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e0aa3e'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.font = 'bold 13px Cinzel, Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = k < 1 ? '#ffffff' : '#ffd24a'; ctx.fillText('VS', 0, 1);
    ctx.restore();
    for (let i = 0; i < 10; i++) {              // and the sparks off it
      const an = i * 0.628 + 0.3, r = 12 + clash * 90; if (clash > 0.45) break;
      ctx.globalAlpha = 1 - clash / 0.45; ctx.fillStyle = i % 2 ? '#fff6dc' : '#ffd24a'; ctx.fillRect(mid + Math.cos(an) * r, vy + Math.sin(an) * r * 0.7, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // beneath: how the two sides weigh against each other, and whose style has the edge
  const ba = cl((ti - 1.15) / 0.35) * (1 - o);
  if (ba > 0) {
    ctx.globalAlpha = ba; ctx.textBaseline = 'alphabetic';
    let y = bot + 6;
    if (!beast(0) && !beast(1)) {
      const pa = power(0), pb = power(1), w = 150, x = mid - w / 2, cut = Math.round(w * pa / Math.max(1, pa + pb) * ba + w / 2 * (1 - ba));
      ctx.fillStyle = 'rgba(10,6,3,.85)'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
      ctx.fillStyle = B.col[0]; ctx.fillRect(x, y, cut, 4); ctx.fillStyle = B.col[1]; ctx.fillRect(x + cut, y, w - cut, 4);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x, y, w, 1);
      ctx.fillStyle = '#fff6dc'; ctx.fillRect(x + cut - 0.5, y - 2, 1, 8); ctx.fillStyle = '#e0aa3e'; ctx.fillRect(mid - 0.25, y + 4, 0.5, 2);
      ctx.font = 'bold 5px Consolas, monospace'; ctx.fillStyle = '#f1e6c8'; ctx.textAlign = 'right'; ctx.fillText(pa, x - 4, y + 4.5); ctx.textAlign = 'left'; ctx.fillText(pb, x + w + 4, y + 4.5);
      y += 10;
    }
    const a = one(0), b = one(1); let word = null, wc = '#f1e6c8';
    if (a && b && a.style && b.style && a.style !== b.style) {
      const mine = STYLE_BEATS[a.style] === b.style, theirs = STYLE_BEATS[b.style] === a.style;
      if (mine || theirs) { const w = mine ? a.style : b.style, l = mine ? b.style : a.style; word = `${STAT_NAMES[w].toUpperCase()} BEATS ${STAT_NAMES[l].toUpperCase()}`; wc = mine ? '#ff9a8a' : '#9cc4ff'; }
    }
    ctx.font = 'bold 5px Consolas, monospace'; ctx.textAlign = 'center';
    if (word) { const sw = ctx.measureText(word).width; ctx.fillStyle = 'rgba(10,6,3,.8)'; ctx.fillRect(mid - sw / 2 - 5, y, sw + 10, 8); ctx.fillStyle = wc; ctx.fillText(word, mid, y + 5.8); y += 10; }
    if (B.death) { const str = 'SINE MISSIONE  -  TO THE DEATH', sw = ctx.measureText(str).width; ctx.fillStyle = 'rgba(40,6,4,.9)'; ctx.fillRect(mid - sw / 2 - 5, top - 13, sw + 10, 8); ctx.fillStyle = '#ff6a5a'; ctx.fillText(str, mid, top - 7.2); }
    ctx.globalAlpha = 1;
  }
  if (ti > 1.6 && !o) { ctx.font = '4px Consolas, monospace'; ctx.textAlign = 'right'; edgedText(ctx, 'CLICK TO SKIP', 316, 176, '#e8dcc0', 0.4); }
  ctx.restore();
}

// How a fight ends. The word of it - VICTORY or DEFEAT - comes across on a band and stays while the fallen are judged;
// then the reckoning comes up from below: who carried the day, what he did, how long it took and what the stands made of it.
function drawOutro(ctx, B, T) {
  const o = B.outro, won = B.winner === 0, cl = v => clamp(v, 0, 1), wt = B.winner;
  if (o < 0.55) return;
  if (!B.endWord) {                             // how it was settled, fixed the moment it is first told
    const d = B.lastDown && B.lastDown.team !== wt ? B.lastDown : null, gave = B.fighters.filter(f => f.team !== wt && f.yielded);
    B.endWord = B.decision ? 'ON THE EDITOR\'S DECISION' : !d && gave.length ? (gave.length > 1 ? 'THEY YIELD' : `${gave[0].g.name.toUpperCase()} YIELDS`) : d ? `${(d.g.beast ? 'THE ' + d.c.name : d.g.name).toUpperCase()} ${d.yielded ? 'YIELDS' : d.g.beast ? 'IS SLAIN' : 'IS DOWN'}` : '';
    const side = B.fighters.filter(f => f.team === wt), up = side.filter(f => !out(f));
    B.hero = (up.length ? up : side).slice().sort((a, b) => b.dmgDealt - a.dmgDealt)[0] || null;
  }
  const e = 1 - Math.pow(1 - cl((o - 0.55) / 0.3), 3), dir = won ? 1 : -1, off = -dir * (1 - e) * 340;
  const top = 42, bot = 66, skew = 8, gold = won ? '#e0aa3e' : '#8e1b14';
  ctx.save();
  // the light of it: gold spreading for a win, the day going dark for a loss
  if (won) {
    ctx.globalAlpha = 0.5 * e;
    for (const odd of [0, 1]) {               // the rays, each colour laid in one stroke of the brush
      ctx.fillStyle = odd ? 'rgba(255,226,122,.16)' : 'rgba(255,246,220,.10)'; ctx.beginPath();
      for (let i = odd; i < 12; i += 2) { const an = i / 12 * 6.283 + T * 0.15, w = 0.07; ctx.moveTo(160, 54); ctx.lineTo(160 + Math.cos(an - w) * 260, 54 + Math.sin(an - w) * 260); ctx.lineTo(160 + Math.cos(an + w) * 260, 54 + Math.sin(an + w) * 260); ctx.closePath(); }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    const g = ctx.createRadialGradient(160, 96, 40, 160, 96, 190); g.addColorStop(0, 'rgba(20,4,4,0)'); g.addColorStop(1, `rgba(20,4,4,${(0.6 * e).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 180);
  }
  // the band
  const band = () => { ctx.beginPath(); ctx.moveTo(-20 + off + skew, top); ctx.lineTo(340 + off + skew, top); ctx.lineTo(340 + off - skew, bot); ctx.lineTo(-20 + off - skew, bot); ctx.closePath(); };
  band(); ctx.fillStyle = won ? 'rgba(46,30,8,.92)' : 'rgba(26,6,6,.92)'; ctx.fill();
  const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, won ? 'rgba(255,220,120,.30)' : 'rgba(160,40,30,.25)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
  band(); ctx.fillStyle = g; ctx.fill();
  ctx.save(); band(); ctx.clip();
  for (let i = 0; i < 10; i++) { const y = top + 2 + (i * 13) % (bot - top - 3), x = ((i * 71 + T * dir * 60) % 380 + 380) % 380 - 30; ctx.fillStyle = `rgba(255,255,255,${(0.04 + (i % 3) * 0.03).toFixed(2)})`; ctx.fillRect(x, y, 26 + (i % 4) * 10, 1); }
  ctx.restore();
  ctx.fillStyle = gold; ctx.fillRect(Math.min(0, off) - 4, top - 1.5, 328 + Math.abs(off), 1.5); ctx.fillRect(Math.min(0, off) - 4, bot, 328 + Math.abs(off), 1.5);
  if (won) { ctx.fillStyle = '#fff0b0'; ctx.fillRect(Math.min(0, off) - 4, top - 1.5, 328 + Math.abs(off), 0.5); }
  // the word, struck a letter at a time
  const msg = won ? 'VICTORY' : 'DEFEAT', t0 = 0.7, step = 0.05;
  ctx.font = 'bold 17px Cinzel, Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const sp = 2.5, mw = ctx.measureText(msg).width + sp * (msg.length - 1); let x = 160 - mw / 2;
  for (let i = 0; i < msg.length; i++) {
    const age = o - t0 - i * step, cw = ctx.measureText(msg[i]).width;
    if (age >= 0) {
      const pop = age < 0.16 ? 1 - age / 0.16 : 0, y = 59 - pop * 5;
      ctx.fillStyle = 'rgba(0,0,0,.85)'; ctx.fillText(msg[i], x + 1, y + 1.5);
      edgedText(ctx, msg[i], x, y, pop > 0.4 ? '#ffffff' : won ? '#ffd24a' : '#f08a7c', 0.7);
    }
    x += cw + sp;
  }
  const done = t0 + msg.length * step, ua = cl((o - done) / 0.3);
  if (ua > 0) {
    if (won) for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) {           // laurel to either side of it
      const lx = 160 + sd * (mw / 2 + 10 + i * 5 * ua), ly = 55 - Math.sin(i / 4 * 2.2) * 4;
      ctx.globalAlpha = ua; ctx.fillStyle = i % 2 ? '#5a9a3a' : '#8fc35a'; ctx.fillRect(lx - 1.5, ly - 1, 3, 2); ctx.fillRect(lx - 0.5, ly + 1, 1, 1.5);
    }
    ctx.globalAlpha = ua; ctx.font = 'bold 4.5px Consolas, monospace'; ctx.textAlign = 'center';
    if (B.endWord) edgedText(ctx, B.endWord, 160, 64.2, won ? '#f1e6c8' : '#e8c8c0', 0.45);
    ctx.globalAlpha = 1;
  }

  // ---- the reckoning ----
  const h = B.hero, ca = B.cardAt === undefined || !h ? 0 : 1 - Math.pow(1 - cl((o - B.cardAt) / 0.4), 3);
  if (ca > 0) {
    const cw = 232, ch = 50, cx = 160 - cw / 2, cy = 112 + (1 - ca) * 74, col = B.col[wt], colD = B.colD[wt], k = cl((o - B.cardAt - 0.3) / 0.7);
    ctx.fillStyle = 'rgba(12,7,4,.93)'; ctx.fillRect(cx, cy, cw, ch);
    ctx.fillStyle = '#e0aa3e'; ctx.fillRect(cx, cy - 1, cw, 1); ctx.fillRect(cx, cy + ch, cw, 1);
    // him, large, in his side's colour
    ctx.save(); ctx.beginPath(); ctx.rect(cx, cy, 54, ch); ctx.clip();
    ctx.fillStyle = colD; ctx.fillRect(cx, cy, 54, ch);
    const g3 = ctx.createLinearGradient(0, cy, 0, cy + ch); g3.addColorStop(0, 'rgba(255,255,255,.18)'); g3.addColorStop(0.5, col); g3.addColorStop(1, 'rgba(0,0,0,.4)'); ctx.globalAlpha = 0.85; ctx.fillStyle = g3; ctx.fillRect(cx, cy, 54, ch); ctx.globalAlpha = 1;
    // (a beast too long for the frame at a beast's usual size, a bear, is drawn as large as the frame will hold and in the middle of it)
    const hbox = h.g.beast ? beastBox(h.g) : null, hz = hbox ? Math.min(1.3, 50 / (hbox.aft + hbox.fore)) : 1.9;
    ctx.translate(cx + 27 + (hz < 1.3 ? (wt ? -1 : 1) * (hbox.aft - hbox.fore) / 2 * hz : 0), cy + ch + (h.g.beast ? -3 : 16)); ctx.scale(hz, hz);
    drawSprite(ctx, { x: 0, y: 0, facing: wt ? -1 : 1, g: h.g, team: h.team, col, colD, moving: false, walk: 0, clock: T, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: h.noHelm, cheer: !h.g.beast && !out(h) ? T : 0 });
    ctx.restore();
    ctx.fillStyle = '#e0aa3e'; ctx.fillRect(cx + 54, cy, 0.7, ch);
    const tx = cx + 62; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 4.5px Consolas, monospace'; ctx.fillStyle = won ? '#ffd24a' : '#e2695c';
    ctx.fillText(B.fighters.filter(f => f.team === wt).length > 1 ? (won ? 'HERO OF THE FIGHT' : 'THEIR BEST') : won ? 'THE VICTOR' : 'YOUR CONQUEROR', tx, cy + 8);
    ctx.font = 'bold 10px Cinzel, Georgia, serif'; ctx.fillStyle = '#fff6dc';
    ctx.fillText((h.g.beast ? 'The ' + h.c.name : h.g.name).toUpperCase().slice(0, 22), tx, cy + 19);
    // what he did, counted up
    const stats = [['DAMAGE', Math.round(h.dmgDealt)], ['BEST BLOW', Math.round(h.best)], ['TAKEN', Math.round(h.dmgTaken)], ['ABILITIES', Object.values(h.used || {}).reduce((a, b) => a + b, 0)]];
    stats.forEach(([lab, val], i) => {
      const sx = tx + i * 42;
      ctx.font = 'bold 9px Cinzel, Georgia, serif'; ctx.fillStyle = i === 2 ? '#e2a090' : '#ffd24a'; ctx.fillText(Math.round(val * k), sx, cy + 33);
      ctx.font = '4px Consolas, monospace'; ctx.fillStyle = '#c9b9a0'; ctx.fillText(lab, sx, cy + 38.5);
    });
    // and the fight as a whole
    const mine = B.fighters.filter(f => f.team === 0), up = mine.filter(f => !out(f)).length, secs = Math.round(B.time);
    const avg = B.time > 0 ? B.excSum / B.time : 0, parts = [`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`];
    if (mine.length > 1) parts.push(`${up} OF ${mine.length} OF YOURS STANDING`);
    if (!B.wild && !B.hunt) parts.push(avg > 0.55 ? 'THE CROWD ROARS' : avg > 0.3 ? 'THE CROWD IS PLEASED' : 'THE CROWD WANTED MORE');
    ctx.font = 'bold 4.5px Consolas, monospace'; ctx.fillStyle = '#f1e6c8'; ctx.fillText(parts.join('   -   '), tx, cy + 46.5);
    if (o > B.cardAt + 1) { ctx.font = '4px Consolas, monospace'; ctx.textAlign = 'right'; edgedText(ctx, 'CLICK TO GO ON', cx + cw - 3, cy + 6, '#e8dcc0', 0.4); }
  }
  ctx.restore();
}

// A death, shown for what it is. The day goes out of the picture and the sand turns the colour of blood; the two of them
// stand against it as shadows, the blow falls, and the cry the crowd gave for a man who has taken his death-wound -
// HOC HABET, he has it - comes down over them, running. Then who it was, and by whose hand.
function drawFatal(ctx, B, T) {
  const c = B.fatal, f = c.f, by = c.by, t = c.t, d = c.dur, cl = v => clamp(v, 0, 1);
  const a = Math.min(cl(t / 0.12), cl((d - t) / 0.4)), hit = t - 0.55, slam = t - 0.95;
  const jolt = (hit >= 0 && hit < 0.3 ? 1 - hit / 0.3 : 0) + (slam >= 0 && slam < 0.3 ? 1 - slam / 0.3 : 0);
  const shx = Math.round(Math.sin(t * 97) * jolt * 3), shy = Math.round(Math.cos(t * 71) * jolt * 2);
  const h = i => Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
  ctx.save(); ctx.globalAlpha = a;
  // the field of it: black at the edges, blood at the heart, and rays turning slowly behind them
  const g = ctx.createRadialGradient(160, 100, 10, 160, 100, 200); g.addColorStop(0, '#b0160e'); g.addColorStop(0.45, '#5a0806'); g.addColorStop(1, '#0a0202');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 180);
  for (let i = 0; i < 14; i++) {
    const an = i / 14 * 6.283 + T * 0.12, w = 0.085; ctx.fillStyle = i % 2 ? 'rgba(255,90,60,.10)' : 'rgba(0,0,0,.16)';
    ctx.beginPath(); ctx.moveTo(160, 104); ctx.lineTo(160 + Math.cos(an - w) * 300, 104 + Math.sin(an - w) * 300); ctx.lineTo(160 + Math.cos(an + w) * 300, 104 + Math.sin(an + w) * 300); ctx.closePath(); ctx.fill();
  }
  ctx.save(); ctx.translate(shx, shy);
  // the ground they stand on, and what runs out over it once he is down
  ctx.fillStyle = '#0a0202'; ctx.fillRect(-10, 136, 340, 50);
  ctx.fillStyle = 'rgba(255,80,50,.35)'; ctx.fillRect(-10, 136, 340, 0.7);
  const kind = c.kind || fatalKind(by), FK = FATALS[kind] || FATALS.none, pre = cl(t / 0.5), vx0 = by ? 196 : 160;
  // where each of them stands, and how, through the scene: the common case first, then each killer's own way of it
  let kx = 118 + (hit >= 0 ? Math.min(10, hit * 60) : -pre * 4), vx = vx0 + (hit >= 0 ? Math.min(6, hit * 30) : 0), lift = 0, fallAt = 0.22, spray = by ? 'fwd' : 'both';
  let kPose = hit < 0 ? { windup: true, windP: pre } : { atkAnim: Math.max(0.6, 1 - hit) }, vSnare = 0;
  if (kind === 'murmillo') {                    // the shield goes in first and throws him back; the sword follows him down
    kx = 122 + (hit >= 0 ? Math.min(34, hit * 150) : -pre * 6); vx = vx0 + (hit >= 0 ? Math.min(24, hit * 120) : 0); fallAt = 0.3;
    kPose = hit < 0 ? { windup: true, windP: pre } : hit < 0.3 ? { atkAnim: 0.2 } : { atkAnim: Math.max(0.55, 1 - (hit - 0.3) * 1.5) };
  } else if (kind === 'thraex') {               // he goes past on the blind side, and the hooked blade comes back over the shoulder
    kx = 118 + (hit >= 0 ? Math.min(112, hit * 460) : -pre * 6); spray = 'up'; fallAt = 0.34;
    kPose = hit < 0 ? { windup: true, windP: pre } : { atkAnim: Math.max(0.5, 1 - hit * 1.4), moving: hit < 0.24, walk: t * 30 };
  } else if (kind === 'retiarius') {            // the net first, from a distance; then three points together
    kx = 100 + (hit >= 0 ? Math.min(20, hit * 110) : 0); vSnare = pre >= 0.8 ? 1 : 0; fallAt = 0.4;
    kPose = hit < 0 ? (pre < 0.6 ? { atkAnim: 1 - pre / 0.6 } : { windup: true, windP: cl((pre - 0.6) / 0.4) }) : { atkAnim: Math.max(0.6, 1 - hit) };
  } else if (kind === 'hoplomachus') {          // the whole length of the spear: he is held up on it, and falls when it comes out
    kx = 92 + (hit >= 0 ? Math.min(18, hit * 110) : -pre * 5); vx = vx0 + (hit >= 0 ? Math.min(4, hit * 20) : 0); fallAt = 0.62; spray = 'flat';
    kPose = hit < 0 ? { windup: true, windP: pre } : { atkAnim: hit < 0.6 ? 0.95 : Math.max(0.5, 1 - (hit - 0.6) * 2) };
  } else if (kind === 'dimachaerus') {          // inside his guard, and two cuts that cross on him
    kx = 138 + (hit >= 0 ? Math.min(22, hit * 110) : -pre * 5); spray = 'both'; fallAt = 0.36;
    kPose = hit < 0 ? { windup: true, windP: pre } : hit < 0.14 ? { atkAnim: 1 - hit * 3 } : { atkAnim: Math.max(0.5, 1 - (hit - 0.14) * 2.2) };
  } else if (kind === 'boar') {                 // under him and up: he is thrown, and comes down wrong
    kx = 124 + (hit >= 0 ? Math.min(52, hit * 220) : -pre * 8); lift = hit >= 0 && hit < 0.5 ? Math.sin(hit / 0.5 * Math.PI) * 34 : 0; vx = vx0 + (hit >= 0 ? Math.min(20, hit * 60) : 0); fallAt = 0.5; spray = 'up';
    kPose = hit < 0 ? { moving: true, walk: t * 30 } : { atkAnim: Math.max(0.6, 1 - hit) };
  } else if (kind === 'wolf' || kind === 'claw') {
    kx = 130 + (hit >= 0 ? Math.min(30, hit * 160) : -pre * 8); fallAt = 0.26;
    kPose = hit < 0 ? { windup: true, windP: pre } : { atkAnim: Math.max(0.6, 1 - hit) };
  }
  const fallen = hit > fallAt;
  if (hit > fallAt + 0.08) { const pw = Math.min(46, (hit - fallAt - 0.08) * 60); ctx.fillStyle = '#c2180e'; ctx.fillRect(vx - pw, 137, pw * 2, 2); ctx.fillStyle = '#7a0c08'; ctx.fillRect(vx - pw * 0.8, 139, pw * 1.6, 1.5); }
  // the two of them, as shadows: he who struck, and he who took it
  const shadow = (o, x, face, extra, up) => {
    ctx.save(); ctx.translate(Math.round(x), 136 - Math.round(up || 0)); ctx.scale(1.9, 1.9);
    drawSprite(ctx, Object.assign({ x: 0, y: 0, facing: face, g: o.g, team: o.team, col: '#000', colD: '#000', moving: false, walk: 0, clock: 0, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: o.noHelm, solid: '#070202' }, extra));
    ctx.restore();
  };
  if (by) shadow(by, kx, 1, kPose);
  shadow(f, vx, by ? -1 : 1, hit < 0 ? {} : fallen ? { down: true } : { falling: true, recoil: 1 }, lift);
  // a stroke of light that goes red as it fades: k runs 0 to 1 over the life of it
  const stroke = (k, path, fat) => {
    if (k < 0 || k >= 1) return;
    for (const [w, col] of [[7, '#c2180e'], [3, k < 0.35 ? '#ffffff' : '#ff6a4a']]) { ctx.globalAlpha = a * (1 - k); ctx.strokeStyle = col; ctx.lineWidth = w * (fat || 1) * (1 - k * 0.5); ctx.lineCap = 'round'; ctx.beginPath(); path(); ctx.stroke(); }
    ctx.globalAlpha = a;
  };
  const line = (x0, y0, x1, y1) => () => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  if (kind === 'murmillo') {
    // the shield: a flat wall of light against him, and the shock going out from it
    stroke(hit / 0.26, () => { ctx.moveTo(vx - 20, 74); ctx.lineTo(vx - 20, 132); }, 2.2);
    if (hit >= 0 && hit < 0.26) for (let i = 0; i < 7; i++) { const yy = 78 + i * 8, ex = (hit / 0.26) * 26; ctx.fillStyle = `rgba(255,220,200,${(0.7 * (1 - hit / 0.26)).toFixed(3)})`; ctx.fillRect(vx - 14 + ex, yy, 10, 1); }
    // then the short sword, straight down into a man on his back
    stroke((hit - 0.34) / 0.4, line(vx - 26, 58, vx + 2, 134));
  } else if (kind === 'thraex') {
    // the sica: up from below, round, and down behind the shoulder
    stroke(hit / 0.5, () => { ctx.moveTo(vx - 32, 126); ctx.bezierCurveTo(vx - 26, 46, vx + 44, 44, vx + 20, 104); });
    if (hit >= 0.05 && hit < 0.5) { ctx.globalAlpha = a * (1 - hit / 0.5); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(vx + 20, 104); ctx.lineTo(vx + 30, 88); ctx.lineTo(vx + 14, 92); ctx.closePath(); ctx.fill(); ctx.globalAlpha = a; }      // the hook of it
  } else if (kind === 'retiarius') {
    // the net: thrown open in the air, then lying over him
    const flying = pre < 0.8, nk = cl(pre / 0.8), nx = flying ? kx + 26 + (vx - kx - 26) * nk : vx, ny = flying ? 96 - Math.sin(nk * Math.PI) * 34 : 108 + (fallen ? 14 : 0), nr = flying ? 6 + nk * 20 : 22, nh = flying ? nr : (fallen ? 12 : 30);
    ctx.save(); ctx.translate(nx, ny); if (flying) ctx.rotate(nk * 2.4);
    ctx.strokeStyle = `rgba(255,150,120,${(0.75 * a).toFixed(3)})`; ctx.lineWidth = 0.7;
    for (let q = -3; q <= 3; q++) { ctx.beginPath(); ctx.moveTo(q * nr / 3, -nh); ctx.lineTo(q * nr / 3 + nr / 3, nh); ctx.stroke(); ctx.beginPath(); ctx.moveTo(q * nr / 3, -nh); ctx.lineTo(q * nr / 3 - nr / 3, nh); ctx.stroke(); }
    ctx.strokeStyle = `rgba(255,200,180,${(0.9 * a).toFixed(3)})`; ctx.lineWidth = 1; ctx.strokeRect(-nr, -nh, nr * 2, nh * 2);
    for (const [wx, wy] of [[-nr, -nh], [nr, -nh], [-nr, nh], [nr, nh]]) { ctx.fillStyle = '#ffd0c0'; ctx.fillRect(wx - 1, wy - 1, 2.5, 2.5); }      // the weights at its corners
    ctx.restore();
    // the trident: three points, level, all the way through
    for (const dy of [-7, 0, 7]) stroke(hit / 0.5, line(kx + 22, 102 + dy, vx + 30, 100 + dy), dy ? 0.7 : 1);
  } else if (kind === 'hoplomachus') {
    // the spear: one straight line from his hand to a long way past the man on it
    stroke(hit / 0.75, line(kx + 20, 104, vx + 78, 96), 0.9);
    if (hit >= 0 && hit < 0.62) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(kx + 20, 104); ctx.lineTo(vx + 40, 99); ctx.stroke(); ctx.fillStyle = '#ffe9dc'; ctx.beginPath(); ctx.moveTo(vx + 50, 98); ctx.lineTo(vx + 38, 95); ctx.lineTo(vx + 38, 102); ctx.closePath(); ctx.fill(); }      // the shaft, and the head standing out of his back
  } else if (kind === 'dimachaerus') {
    // one blade and then the other, crossing on him
    stroke(hit / 0.4, line(vx - 34, 62, vx + 28, 132));
    stroke((hit - 0.14) / 0.4, line(vx + 34, 62, vx - 28, 132));
    if (hit >= 0.14 && hit < 0.34) { ctx.globalAlpha = a * (1 - (hit - 0.14) / 0.2); ctx.fillStyle = '#ffffff'; ctx.fillRect(vx - 5, 92, 10, 10); ctx.fillRect(vx - 2, 86, 4, 22); ctx.fillRect(vx - 11, 95, 22, 4); ctx.globalAlpha = a; }      // where they meet
  } else if (kind === 'claw') {
    for (let q = 0; q < 4; q++) stroke((hit - q * 0.02) / 0.42, line(vx - 30 + q * 9, 62 + q * 2, vx - 2 + q * 9, 130), 0.75);
  } else if (kind === 'wolf') {
    // the jaws: two rows of teeth that meet on him
    if (hit >= -0.1 && hit < 0.5) { const k = cl((hit + 0.1) / 0.16), gap = 26 * (1 - k); ctx.globalAlpha = a * (hit < 0.2 ? 1 : 1 - (hit - 0.2) / 0.3); ctx.fillStyle = hit < 0.12 ? '#ffffff' : '#ff6a4a';
      for (let q = 0; q < 6; q++) { const tx = vx - 24 + q * 9; ctx.beginPath(); ctx.moveTo(tx, 92 - gap - 12); ctx.lineTo(tx + 8, 92 - gap - 12); ctx.lineTo(tx + 4, 100 - gap); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(tx + 4, 116 + gap + 12); ctx.lineTo(tx + 12, 116 + gap + 12); ctx.lineTo(tx + 8, 108 + gap); ctx.closePath(); ctx.fill(); }
      ctx.globalAlpha = a; }
  } else if (kind === 'boar') {
    stroke(hit / 0.45, () => { ctx.moveTo(vx - 30, 134); ctx.quadraticCurveTo(vx - 4, 128, vx + 10, 64); });
    stroke((hit - 0.03) / 0.45, () => { ctx.moveTo(vx - 22, 134); ctx.quadraticCurveTo(vx + 4, 128, vx + 18, 70); }, 0.7);
  } else stroke(hit / 0.45, () => { ctx.moveTo(vx - 34, 62); ctx.quadraticCurveTo(vx + 6, 96, vx + 30, 134); });
  // what the blow throws out of him, the way that blow throws it
  if (hit >= 0) for (let i = 0; i < 34; i++) {
    const r1 = h(i), r2 = h(i + 50), tt = hit - (kind === 'dimachaerus' && i % 2 ? 0.14 : kind === 'murmillo' ? 0.34 : 0);
    if (tt < 0) continue;
    const an = spray === 'fwd' ? -1.45 + r1 * 1.5 : spray === 'flat' ? -0.42 + r1 * 0.5 : spray === 'up' ? -2.25 + r1 * 1.35 : (i % 2 ? -1.35 + r1 * 1.1 : -2.9 + r1 * 1.1);
    const sp = (spray === 'flat' ? 90 : 40) + r2 * 130, px = vx + Math.cos(an) * sp * tt, py = 100 - lift + (kind === 'retiarius' ? ((i % 3) - 1) * 7 : 0) + Math.sin(an) * sp * tt + 210 * tt * tt;
    if (py > 137) continue;
    ctx.fillStyle = i % 3 ? '#e02a1a' : '#ff6a4a'; ctx.fillRect(Math.round(px), Math.round(py), i % 4 ? 2 : 3, i % 4 ? 2 : 3);
  }
  ctx.restore();
  // black above and below, and blood running down from the top of the picture
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 12); ctx.fillRect(0, 168, 320, 12);
  for (let i = 0; i < 22; i++) {
    const x = Math.round(h(i + 9) * 316), len = Math.max(0, (t - h(i + 20) * 0.9) * (14 + h(i + 30) * 26)), w = 1 + Math.round(h(i + 40) * 2);
    if (len <= 0) continue;
    ctx.fillStyle = '#8e120a'; ctx.fillRect(x, 12, w, len); ctx.fillStyle = '#c2180e'; ctx.fillRect(x, 12 + len - 2, w, 2); ctx.fillRect(x - 0.5, 12 + len - 1, w + 1, 1.5);
  }
  ctx.fillStyle = '#8e120a'; ctx.fillRect(0, 12, 320, 1.5);
  // the word of it, coming down hard, and running
  if (slam >= 0) {
    const k = cl(slam / 0.14), word = FK.word, sc = (2.6 - 1.6 * k) * (word.length > 11 ? 0.82 : 1);
    ctx.save(); ctx.translate(160 + shx, 42 + shy); ctx.scale(sc, sc);
    ctx.font = 'bold 27px Cinzel, Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = '#080101'; ctx.strokeText(word, 0, 0);
    const tg = ctx.createLinearGradient(0, -20, 0, 2); tg.addColorStop(0, k < 1 ? '#ffffff' : '#ff5a3a'); tg.addColorStop(0.55, '#d81c10'); tg.addColorStop(1, '#7a0c08');
    ctx.fillStyle = tg; ctx.fillText(word, 0, 0);
    if (k >= 1) {                               // it runs from the foot of the letters
      const w = ctx.measureText(word).width;
      for (let i = 0; i < 9; i++) { const x = -w / 2 + 6 + h(i + 70) * (w - 12), len = Math.min(5 + h(i + 80) * 12, (slam - 0.14 - h(i + 90) * 0.5) * 16); if (len > 0) { ctx.fillStyle = '#b0160e'; ctx.fillRect(x, 0, 1.5, len); ctx.fillRect(x - 0.5, len - 1, 2.5, 1.5); } }
    }
    ctx.restore();
    if (slam < 0.14) { ctx.fillStyle = `rgba(255,220,200,${(0.5 * (1 - k)).toFixed(3)})`; ctx.fillRect(0, 0, 320, 180); }
  }
  // who, and by whose hand
  const sa = cl((t - 1.35) / 0.3);
  if (sa > 0) {
    const nm = o => (o.g.beast ? 'the ' + o.c.name : o.g.name).toUpperCase();
    const line = by ? `${nm(f)}  ${FK.how || (by.g.beast ? 'IS TORN DOWN BY' : 'IS SLAIN BY')}  ${nm(by)}` : `${nm(f)} IS DEAD`;
    ctx.globalAlpha = a * sa; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 8px Cinzel, Georgia, serif'; ctx.fillStyle = '#000'; ctx.fillText(line, 160.6, 156.6); ctx.fillStyle = '#ffe9dc'; ctx.fillText(line, 160, 156);
    const w = ctx.measureText(line).width; ctx.fillStyle = '#c2180e'; ctx.fillRect(160 - w / 2 * sa, 158.5, w * sa, 0.8);
    if (!f.g.beast) {                           // and what he was
      const wins = f.g.wins || 0, epi = `${f.c.name.toUpperCase()}   -   ${wins} ${wins === 1 ? 'VICTORY' : 'VICTORIES'}${f.g.kills ? `   -   ${f.g.kills} KILLED` : ''}`;
      ctx.font = 'bold 4.5px Consolas, monospace'; edgedText(ctx, epi, 160, 165, f.team === 0 ? '#ffb0a2' : '#dcc4bc', 0.45);
    }
  }
  if (hit >= 0 && hit < 0.1) { ctx.globalAlpha = 1 - hit / 0.1; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 320, 180); }
  ctx.restore();
}

// The card for the man the mouse is resting on. He is ringed on the sand and a line runs to the man he is fighting;
// the card stands beside him: who he is, his health and charge, what he can do in figures, what ails or aids him and
// for how long, what he has done in this fight, and the abilities he carries.
function drawInspect(ctx, B, who, T) {
  const g = who.g, w = 122, col = B.col[who.team], colD = B.colD[who.team], gone = out(who);
  const V = B.view || { z: 1, ox: 0, oy: 0 }, sx = f => f.x * Z * V.z + V.ox / SCALE, sy = f => f.y * Z * V.z + V.oy / SCALE;
  const fx = sx(who), fy = sy(who), tg = gone ? null : B.planning ? (who.team === 0 && !g.beast ? planFoe(B, who) : null) : who.target && !out(who.target) ? who.target : null;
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
  if (who.bleed > 0) marks.push(['bleed', 'BLEEDING']); if (who.hamstrung) marks.push(['ham', 'HAMSTRUNG']); if (who.armWound) marks.push(['arm', 'ARM WOUND']);
  if (who.snare > 0) marks.push(['net', 'NETTED' + tm(who.snare)]); if (who.stun > 0.3) marks.push(['stun', 'STUNNED' + tm(who.stun)]); else if (who.reel > 0) marks.push(['stun', 'REELING' + tm(who.reel)]);
  if (who.weakT > 0) marks.push(['weak', 'WEAKENED' + tm(who.weakT)]); if (wallSide(B, who) && who.target && backToWall(B, who, who.target)) marks.push(['open', 'BACK TO THE WALL']); if (who.open > 0) marks.push(['open', 'EXPOSED' + tm(who.open)]);
  if (who.buff) { const b = who.buff, k = b.dr > 0 || b.block ? 'GUARDED' : b.dmg > 0 ? 'FURY' : b.haste ? 'HASTE' : 'ROUSED'; marks.push(['buff', k + tm(b.t)]); }
  const traits = g.beast ? [] : (g.traits || []).map(t => TRAITS[t]).filter(Boolean).slice(0, 4);
  const pct = v => Math.round(clamp(v, 0, 1) * 100) + '%';
  const stats = [['DAMAGE', Math.round(who.dmg)], ['EVERY', who.atkTime.toFixed(2) + 'S'], ['ARMOUR', Math.round(who.armor)], ['BLOCK', pct(who.block)], ['DODGE', pct(who.dodge)], ['CRIT', pct(who.crit)]];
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
  // (a beast too long for the frame, a bear, is shown from its head back as far as there is room: its head and its shoulders, as a man is)
  const ibox = g.beast ? beastBox(g) : null, ilong = !!ibox && (ibox.aft + ibox.fore) * 0.55 > 18;
  ctx.translate(cx + 13 + (ilong ? (who.team ? -1 : 1) * (8 - ibox.fore * 0.55) : 0), cy + (g.beast ? 22 : 37)); ctx.scale(g.beast ? 0.55 : 0.85, g.beast ? 0.55 : 0.85);
  drawSprite(ctx, { x: 0, y: 0, facing: who.team ? -1 : 1, g, team: who.team, col, colD, moving: false, walk: 0, clock: T, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: who.noHelm });
  ctx.restore();
  ctx.strokeStyle = '#e0aa3e'; ctx.lineWidth = 0.5; ctx.strokeRect(cx + 4, cy + 3, 18, 21);
  // name, what he is, health and charge
  const tx = cx + 26, rw = w - 30;
  ctx.textAlign = 'left'; ctx.font = 'bold 6px Cinzel, Georgia, serif'; ctx.fillStyle = who.team ? '#bcd6ff' : '#ffd9d2';
  ctx.fillText((g.beast ? who.c.name : g.name).toUpperCase().slice(0, 18), tx, cy + 8);
  ctx.font = 'bold 4px Consolas, monospace'; ctx.fillStyle = '#c9b9a0';
  ctx.fillText(g.beast ? 'A BEAST' : `${who.c.name.toUpperCase()}  ${RANKS[g.rank || 0] ? RANKS[g.rank || 0].name.toUpperCase() : ''}  ${g.wins || 0}W ${g.losses || 0}L`, tx, cy + 13);
  if (!g.beast) { if (who.style) drawIcon(ctx, who.style, cx + w - 9, cy + 2.5, 0.6); }
  const hp = clamp(who.hp / who.maxHp, 0, 1);
  ctx.fillStyle = '#3a1512'; ctx.fillRect(tx, cy + 15.5, rw, 3.5); ctx.fillStyle = col; ctx.fillRect(tx, cy + 15.5, rw * hp, 3.5); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(tx, cy + 15.5, rw * hp, 1);
  ctx.fillStyle = '#2a2418'; ctx.fillRect(tx, cy + 20.5, rw, 2.5); ctx.fillStyle = who.charge >= 100 ? '#fff0b0' : '#e0aa3e'; ctx.fillRect(tx, cy + 20.5, rw * clamp(who.charge / 100, 0, 1), 2.5);
  ctx.font = 'bold 3.5px Consolas, monospace'; ctx.fillStyle = '#fff'; ctx.textAlign = 'right';
  ctx.fillText(`${Math.max(0, Math.ceil(who.hp))} / ${who.maxHp}`, tx + rw - 1, cy + 18.5);
  edgedText(ctx, who.charge >= 100 ? 'CHARGED' : `CHARGE ${Math.round(who.charge)}%`, tx + rw - 1, cy + 22.7, '#fff6dc', 0.35);      // over a bar part gold and part dark: pale, with a dark edge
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
  rule(); ctx.textAlign = 'left'; ctx.font = '3.5px Consolas, monospace'; ctx.fillStyle = '#a8947a'; ctx.fillText('THIS FIGHT', cx + 5, y + 6);
  ctx.font = 'bold 4px Consolas, monospace'; ctx.fillStyle = '#f2e6cc'; ctx.fillText(`${Math.round(who.dmgDealt)} DEALT   ${Math.round(who.dmgTaken)} TAKEN   BEST ${who.best ? Math.round(who.best) : '-'}`, cx + 31, y + 6);
  y += 9;
  // what he carries
  if (arows) {
    rule(); ctx.font = '3.5px Consolas, monospace'; ctx.fillStyle = '#a8947a'; ctx.textAlign = 'left'; ctx.fillText('ABILITIES', cx + 5, y + 5); y += 7;
    who.abl.forEach((ab, i) => {
      const n = who.used[ab.name] || 0, sy = y + i * 6;
      if (ab.skill) drawIcon(ctx, ab.skill, cx + 5, sy - 0.4, 0.45);
      ctx.textAlign = 'left'; ctx.font = 'bold 4px Consolas, monospace'; ctx.fillStyle = who.lastCast === ab.id ? '#ffd24a' : '#f2e6cc'; ctx.fillText(ab.name.toUpperCase(), cx + 11, sy + 3.2);
      if (n) { ctx.textAlign = 'right'; ctx.fillStyle = '#c9b9a0'; ctx.fillText(`USED ${n}`, cx + w - 4, sy + 3.2); }
    });
    y += arows * 6;
  }
  if (tg || gone) {
    rule(); ctx.textAlign = 'left'; ctx.font = 'bold 4px Consolas, monospace';
    ctx.fillStyle = gone ? '#e2897c' : B.col[tg.team] === col ? '#f2e6cc' : (tg.team ? '#bcd6ff' : '#ffd9d2');
    ctx.fillText(gone ? (who.fate === 'dead' ? 'SLAIN' : who.yielded ? 'HAS YIELDED' : 'IS DOWN') : `FIGHTING ${(tg.g.beast ? 'THE ' + tg.c.name : tg.g.name).toUpperCase()}${TACTICS[who.tactic] && who.tactic !== 'balanced' ? '   ' + TACTICS[who.tactic].name.toUpperCase() : ''}`, cx + 5, y + 5.2);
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
    // (a beast longer than the panel is moved along until its head is clear of the panel's edge)
    const tfore = tg.g.beast ? Math.max(0, Math.round(beastBox(tg.g).fore * 1.45 - (pw / 2 - 3))) : 0;
    ctx.save(); ctx.translate(Math.round(px0 + pw / 2 + dir * (jolt * 5 + tfore)), py0 + ph + 8); ctx.scale(1.45, 1.45);
    drawSprite(ctx, fig(tg.g, tg.team, -dir, { flash: hit >= 0 && hit < 0.12 ? 1 : 0, recoil: jolt, noHelm: tg.noHelm }));
    ctx.restore();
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
  // his likeness, close up: the same figure the sand shows, drawing back and then letting fly
  {
    const wind = hit < 0 ? cl((t - 0.5) / Math.max(0.2, ts - 0.5)) : 0, lunge = hit < 0 ? -wind * 5 : 12 * Math.max(0.45, 1 - hit * 1.4);
    const zoom = 2.5 + (hit >= 0 ? 0.3 * Math.max(0, 1 - hit / 0.5) : wind * 0.08), fx = Math.round(px + dir * lunge), breath = hit < 0 ? Math.sin(T * 5) * 0.4 : 0;
    const pose = hit < 0 ? (t > 0.5 ? { windup: true, windP: wind } : {}) : { atkAnim: Math.max(0.6, 1 - hit * 0.9) };
    // (A man stands with his feet well below the band, so that it holds him from the waist up. A beast stands lower
    // than he does, and standing there showed the top of its back and nothing else. The band cuts its legs off four pixels
    // below the belly and no higher: all of it but its feet is seen, and its head stays in the band when it is lowered to spring.)
    const fbox = f.g.beast ? beastBox(f.g) : null, drop = fbox ? Math.round(Math.max(0, BEAST_ART[f.g.cls].lh - 4) * 2.5) : 44;
    ctx.save(); ctx.translate(fx, bot + drop + Math.round(breath)); ctx.scale(zoom, zoom);
    if (hit >= 0 && hit < 0.6) for (let q = 2; q >= 1; q--) { ctx.globalAlpha = 0.3 * (1 - hit / 0.6) / q; drawSprite(ctx, fig(f.g, f.team, dir, Object.assign({ x: -dir * 6 * q, flash: 1, noHelm: f.noHelm }, pose))); }
    ctx.globalAlpha = 1; drawSprite(ctx, fig(f.g, f.team, dir, Object.assign({ flash: hit >= 0 && hit < 0.07 ? 1 : 0, noHelm: f.noHelm }, pose)));
    ctx.restore();
    if (hit >= 0 && hit < 0.32) {               // the stroke itself, across the whole band: it leaves from the front of him, which on a beast is its nose
      const k = hit / 0.32, x0 = px + dir * ((fbox ? fbox.fore * 2.5 : 18) + k * 60);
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
  if (t > 1.2 && !o2) { ctx.font = '4px Consolas, monospace'; ctx.textAlign = dir > 0 ? 'right' : 'left'; edgedText(ctx, 'CLICK TO SKIP', dir > 0 ? 316 : 4, top - 5, '#e8dcc0', 0.4); }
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
const HUD_FONT = 'Cinzel, Georgia, serif', HUD_NUM = 'Consolas, monospace';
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
  const fw = Math.round(w * clamp(frac, 0, 1) * 4) / 4, from = o.right ? x + w - fw : x;
  ctx.fillStyle = '#0a0604'; ctx.fillRect(x - 0.5, y - 0.5, w + 1, h + 1);
  ctx.fillStyle = o.trough || '#3a1512'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x, y, w, Math.min(0.5, h / 3));                          // the trough is cut in: its upper lip is in shade
  if (o.lag > frac) { const lw = Math.round(w * clamp(o.lag, 0, 1) * 4) / 4; ctx.fillStyle = '#fff0c8'; ctx.fillRect(o.right ? x + w - lw : x, y, lw, h); }      // what the last blow took, still showing
  if (fw > 0) {
    ctx.fillStyle = col; ctx.fillRect(from, y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(from, y, fw, h * 0.3);
    ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.fillRect(from, y + h * 0.72, fw, h * 0.28);
    if (fw < w) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(o.right ? from : from + fw - 0.25, y, 0.25, h); }      // a bright edge where it stops
  }
  if (o.ticks) { ctx.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 1; i < o.ticks; i++) ctx.fillRect(x + w * i / o.ticks - 0.125, y, 0.25, h); }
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
  const k = g.beast ? 0.3 : 0.6, box = g.beast ? beastBox(g) : null, great = !!box && (box.aft + box.fore) * k > w + 1;      // (great: a bear, too long for the frame. It is shown from its head back as far as there is room)
  ctx.translate(x + w / 2 + (great ? (f.team ? -1 : 1) * (w / 2 - 0.5 - box.fore * k) : g.beast ? 0 : (f.team ? 0.6 : -0.6)), y + (g.beast ? h + 1 : h * 2.42)); ctx.scale(k, k);
  drawSprite(ctx, { x: 0, y: 0, facing: f.team ? -1 : 1, g, team: f.team, col: B.col[f.team], colD: B.colD[f.team], moving: false, walk: 0, clock: 0, atkAnim: 0, flash: gone ? 0 : f.flash, down: false, snare: 0, slash: 0, shadow: { len: 0, a: 0 }, noHelm: f.noHelm });
  ctx.restore();
  if (gone) { ctx.fillStyle = 'rgba(14,9,6,.62)'; ctx.fillRect(x, y, w, h); }
}
// The two corner panels: each side under its own name and colour, and one line a fighter: his face, his name and style,
// his health over his charge, and whatever ails or aids him.
// The moment (askMoment), for the eye. The picture is dimmed. Each blow in it is a swipe, drawn from where it comes
// in to the man it is made at: red for a blow at the player's man, gold for his own. Round the player's man, while
// he has not answered, a ring that runs down is the time he has left. And the dome, once it is up: a crescent that
// far round the man, on the side it was raised, with the one line out to it from him. When the moment is over they
// are all seen MOMENT_FADE seconds longer (B.momentWas), the dome white if the blow was turned on it.
const DOME_R = 15, SWIPE_LEN = 31, MOMENT_ZOOM = 1.7, MOMENT_ZOOM_OWN = 1.35;
const domeUp = (B, f) => { const M = B.moment || B.momentWas; return !!M && M.d === f && !!M.said && !M.said.step; };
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
    const mid = S.way * rad, half = S.width / 2 * g * rad, n = 30, wMax = clamp(S.width * 0.03, 1.2, 3.2), met = over && M.blows.some(b => b.met), at = (a, r) => [cx + Math.cos(a) * r, cy - Math.sin(a) * r];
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
// there. The four blows are written at the four points of it where each is made square, with what it may do under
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
    const side = way === 0 || way === 180, tx = cx + Math.cos(a) * (r1 + 2.5), ty = cy + Math.sin(a) * (r1 + (way === 90 ? 7.5 : 4));
    ctx.textAlign = way === 0 ? 'left' : way === 180 ? 'right' : 'center';
    ctx.font = 'bold 4.5px Consolas, monospace'; edgedText(ctx, AIMS[k].word.toUpperCase(), tx, ty - (side ? 2 : 0), on ? '#ffd24a' : some ? '#f6dc8a' : '#f2e6cc', 0.5);
    ctx.font = '3.5px Consolas, monospace'; edgedText(ctx, AIMS[k].may, tx, ty + (side ? 2.6 : 4.4), on ? '#ffe9a0' : some ? '#eee0b4' : '#cfc6b4', 0.5);
  }
  rim(r0 - 0.8, A ? 'rgba(255,233,160,.35)' : 'rgba(255,233,160,.9)');
  ctx.restore();
}
function drawHud(ctx, B) {
  const many = B.fighters.length > 10, rh = many ? 6 : 8.5, T = B.clock, HEAD = 6.5, W = 74;      // (kept small: whatever they cover is that much of the fight not seen)
  ctx.textBaseline = 'alphabetic';
  for (const t of [0, 1]) {
    const fs = B.fighters.filter(f => f.team === t), x = t ? 318 - W : 2, y0 = 2, H = HEAD + fs.length * rh, col = B.col[t], colD = B.colD[t];
    hudPlate(ctx, x, y0, W, H);
    // the head of it: the side's colour, its name, and how many of it still stand
    const hg = ctx.createLinearGradient(x, 0, x + W, 0);
    hg.addColorStop(t ? 1 : 0, shade(col, 1.12)); hg.addColorStop(t ? 0 : 1, colD);
    ctx.fillStyle = hg; ctx.fillRect(x + 0.5, y0 + 0.5, W - 1, HEAD - 1);
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(x + 0.5, y0 + 0.5, W - 1, 0.5);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(x + 0.5, y0 + HEAD - 2, W - 1, 1.5);
    ctx.fillStyle = HUD_BRONZE_L; ctx.fillRect(x + 0.5, y0 + HEAD - 0.5, W - 1, 0.25);
    ctx.fillStyle = HUD_EDGE; ctx.fillRect(x + 0.5, y0 + HEAD - 0.25, W - 1, 0.25);
    const up = fs.filter(f => !out(f)).length, title = hudFit(ctx, String(B.names ? B.names[t] : t ? 'Their side' : 'Your side').toUpperCase(), W - 20, 4.25, 3.5, HUD_FONT);
    ctx.textAlign = t ? 'right' : 'left'; edgedText(ctx, title, t ? x + W - 3 : x + 3, y0 + 4.9, '#fff6d8', 0.25, 'rgba(0,0,0,.55)');
    ctx.font = 'bold 4.25px ' + HUD_NUM; ctx.textAlign = t ? 'left' : 'right';
    if (fs.length > 1) edgedText(ctx, up + '/' + fs.length, t ? x + 3 : x + W - 3, y0 + 4.9, up ? '#fff6d8' : '#ffb0a4', 0.25, 'rgba(0,0,0,.55)');
    fs.forEach((f, i) => {
      const y = y0 + HEAD + i * rh, gone = out(f), ready = !gone && f.charge >= 100, frac = clamp(f.hp / f.maxHp, 0, 1), low = !gone && frac < 0.25, ih = rh - 0.5;
      if (i % 2) { ctx.fillStyle = 'rgba(255,240,210,.045)'; ctx.fillRect(x + 0.5, y, W - 1, ih); }
      if (i) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x + 0.5, y - 0.25, W - 1, 0.25); ctx.fillStyle = 'rgba(232,194,122,.1)'; ctx.fillRect(x + 0.5, y, W - 1, 0.25); }
      if (ready) { ctx.fillStyle = 'rgba(255,210,74,' + (0.16 + 0.12 * Math.sin(T * 9)).toFixed(3) + ')'; ctx.fillRect(x + 0.5, y, W - 1, ih); }
      if (low) { ctx.fillStyle = 'rgba(200,30,20,' + (0.14 + 0.12 * Math.sin(T * 7)).toFixed(3) + ')'; ctx.fillRect(x + 0.5, y, W - 1, ih); }
      if (!gone && f.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,.26)'; ctx.fillRect(x + 0.5, y, W - 1, ih); }      // he has just been hit
      ctx.fillStyle = gone ? shade(col, 0.5) : col; ctx.fillRect(x + 0.5, y, 1.25, ih);
      if (B.me === f) { ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + 0.5, y, W - 1, 0.5); ctx.fillRect(x + 0.5, y + ih - 0.5, W - 1, 0.5); }      // the man the player is fighting as
      const nx = many ? x + 4 : x + 11, bx = x + (many ? 34 : 39), bw = many ? 32 : 22;
      if (!many) hudFace(ctx, B, f, x + 2.75, y + 0.75, 6.5, 6.75, T, ready || B.me === f ? '#ffd24a' : null);
      const name = hudFit(ctx, String(f.g.name || ''), bx - nx - 1.5, many ? 4 : 4.25, 3.5, HUD_FONT);
      ctx.textAlign = 'left'; ctx.fillStyle = gone ? '#9c8f7a' : HUD_INK; ctx.fillText(name, nx, y + (many ? 4.4 : 4));
      if (!many) { if (f.style) { ctx.globalAlpha = gone ? 0.45 : 1; drawIcon(ctx, f.style, nx - 0.5, y + 4.5, 0.36); ctx.globalAlpha = 1; } }
      if (gone) {
        const slain = f.fate === 'dead' && (f.revealed || !f.revealAt);
        ctx.font = 'bold ' + (many ? 3.75 : 4) + 'px ' + HUD_FONT; ctx.fillStyle = slain ? '#e2695c' : '#c9b9a0';
        ctx.fillText(slain ? 'SLAIN' : f.yielded ? 'YIELDED' : 'DOWN', bx, y + (many ? 4.3 : 5.2));
        if (!many) { ctx.fillStyle = slain ? 'rgba(226,105,92,.4)' : 'rgba(201,185,160,.28)'; const tw = ctx.measureText(slain ? 'SLAIN' : f.yielded ? 'YIELDED' : 'DOWN').width; ctx.fillRect(bx + tw + 2, y + 3.9, x + W - 3 - (bx + tw + 2), 0.25); }
        return;
      }
      const lag = clamp((f.hudHp === undefined ? f.hp : f.hudHp) / f.maxHp, 0, 1);
      hudGauge(ctx, bx, many ? y + 1 : y + 1.25, bw, many ? 2 : 3, frac, low && Math.sin(T * 7) > 0 ? shade(col, 1.35) : col, { lag });
      hudGauge(ctx, bx, many ? y + 4 : y + 5.25, bw, many ? 1 : 1.5, f.charge / 100, ready ? '#fff0b0' : '#e0aa3e', { trough: '#2a2418', ticks: many ? 0 : 4 });
      if (!many) {
        // his health in figures, and READY when he is charged
        ctx.font = 'bold 4.5px ' + HUD_NUM; ctx.textAlign = 'right'; ctx.fillStyle = low ? '#ff8a7a' : HUD_INK; ctx.fillText(Math.max(0, Math.ceil(f.hp)), x + W - 2, y + 4.4);
        if (ready) { ctx.font = 'bold 3px ' + HUD_FONT; ctx.fillStyle = '#fff0b0'; ctx.fillText('READY', x + W - 2, y + 7.4); }
        ctx.textAlign = 'left';
        hudMarks(f).slice(0, 6).forEach((k, j) => drawMark(ctx, k, nx + 5 + j * 3.6, y + 5.5, 0.45));      // what ails or aids him, under his name
      } else {
        let px = bx + bw + 1.25;
        const pip = c => { ctx.fillStyle = c; ctx.fillRect(px, y + 1, 1.5, 3); px += 2; };
        if (f.bleed > 0) pip('#ff3a2a');
        if (f.buff) pip('#6aa8ff');
      }
    });
  }
  ctx.textAlign = 'left';
}

// An ability is coming at the player's own man, and the moment is held for him (B.answer: castAbility, in abilities.js).
// What is coming and about what it would cost him; the three things he may do about it, each on the key that does
// it in the ordinary way of the fight (his guard braces, his step aside slips it, his blow strikes first), with its
// price in charge, or why he cannot; and how much of the moment is left. HAND_KEYS: what those keys are called (main.js has the keys themselves).
const HAND_KEYS = { strike: 'CLICK', guard: 'R-CLICK', step: 'SPACE' }, ANSWER_KEY = { brace: 'guard', slip: 'step', first: 'strike' };
function drawAnswer(ctx, B, w, T) {
  const can = answersTo(B, w.f, w.t, w.ab); if (!can) return;
  const x0 = 55, y0 = 133, W = 210, cw = 68;
  hudPlate(ctx, x0, y0, W, 30, { line: '#ff5a4a' });
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff8a7a';
  ctx.fillText(hudFit(ctx, `${w.ab.name.toUpperCase()} IS COMING AT ${w.t.g.name.toUpperCase()}${can.dmg ? ':  ABOUT ' + can.dmg : ''}`, W - 8, 4.5, 3.5, HUD_FONT), 160, y0 + 6.2);
  can.list.forEach((a, i) => {
    const x = x0 + 3 + i * cw, y = y0 + 9, key = HAND_KEYS[ANSWER_KEY[a.k]], off = !!a.no, bad = w.no === a.k && w.noAt - w.left < 0.3;
    ctx.fillStyle = bad ? 'rgba(200,40,28,.5)' : off ? 'rgba(0,0,0,.25)' : 'rgba(255,240,210,.07)'; ctx.fillRect(x, y, cw - 2, 13.5);
    ctx.fillStyle = off ? 'rgba(168,121,58,.35)' : HUD_BRONZE_L; ctx.fillRect(x, y, cw - 2, 0.25);
    ctx.font = 'bold 4px ' + HUD_NUM; const kw = ctx.measureText(key).width + 3;
    ctx.fillStyle = HUD_EDGE; ctx.fillRect(x + 1.5, y + 2, kw, 6.5); ctx.fillStyle = off ? '#4a3a26' : '#e0aa3e'; ctx.fillRect(x + 1.75, y + 2.25, kw - 0.5, 6); ctx.fillStyle = off ? '#a89a82' : '#1a110c'; ctx.textAlign = 'center'; ctx.fillText(key, x + 1.5 + kw / 2, y + 6.7);
    ctx.textAlign = 'left'; ctx.font = 'bold 4px ' + HUD_FONT; ctx.fillStyle = off ? '#8a7d68' : HUD_INK; ctx.fillText(ANSWERS[a.k].toUpperCase(), x + kw + 3.5, y + 5.4);
    ctx.font = 'bold 3.25px ' + HUD_FONT; ctx.fillStyle = off ? '#8a7d68' : '#ffd24a';
    ctx.fillText(hudFit(ctx, off ? a.no.toUpperCase() : a.k === 'slip' ? `${Math.round(a.p * 100)}% TO BE MISSED  -  ${a.cost} CHARGE` : a.k === 'brace' ? `HALF THE HURT  -  ${a.cost} CHARGE` : 'BREAKS IT OFF  -  ALL HIS CHARGE', cw - 5, 3.25, 2.5, HUD_FONT), x + 1.5, y + 11.7);
  });
  hudGauge(ctx, x0 + 3, y0 + 25.5, W - 6, 2, w.left / w.dur, w.left < 0.4 ? '#ff5a4a' : '#ffd24a', { trough: '#2a1512' });
  ctx.textAlign = 'center'; ctx.font = 'bold 5px ' + HUD_NUM;
}

// One of the crowd, seated (up 0) or risen (up 2 or 3): shoulders, a head with a lit and a shaded side, and whatever
// he or she wears on it. Some are children; they are shorter.
function drawSpectator(ctx, p, up) {
  const x = p.x, y = p.y - up, sm = p.small ? 2 : 0, R = (ax, ay, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(ax, ay, w, h); };
  R(x - 1, y - 5 + sm, 5, 3 - (sm ? 1 : 0), p.col); R(x - 1, y - 5 + sm, 1, 3 - (sm ? 1 : 0), p.colD);          // shoulders
  R(x, y - 2, 4, 2 + up, p.colD); R(x + 1, y - 2, 1, 2 + up, p.col);                                          // lap, or legs when standing
  R(x, y - 8 + sm, 3, 3, p.skin); R(x + 2, y - 8 + sm, 1, 3, p.skinD || p.skin);                              // the face
  if (p.veil) { R(x - 1, y - 9 + sm, 5, 2, p.col); R(x - 1, y - 7 + sm, 1, 2, p.col); }                       // a mantle drawn over the head
  else if (p.hat) { R(x - 1, y - 9 + sm, 5, 1, '#c9a763'); R(x, y - 10 + sm, 3, 1, '#b08a48'); }              // a straw hat against the sun
  else { R(x, y - 9 + sm, 3, 1, p.hair); if (p.long) { R(x - 1, y - 8 + sm, 1, 4, p.hair); R(x + 3, y - 8 + sm, 1, 3, p.hair); } }
  if (up && p.arms) { R(x - 2, y - 10, 1, 5, p.skin); R(x + 4, y - 10, 1, 5, p.skin); }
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
  return (_torchGlow = { halo: mk(80, 60, 40, 30, halo), pool: mk(152, 50, 76, 1, pool) });
}
const ARENA_AISLES = [70, 142, 278, 350];       // x of each flight of stairs up through the stands

// Everything that does not move is painted once per fight onto its own canvas (428x240 sprite pixels).
// A fight outside the walls has no stands and no wall: trees, rock, a palisade or old stones, and open ground.
function renderWild(B) {
  const cv = document.createElement('canvas'); cv.width = 428; cv.height = 240;
  const main = cv.getContext('2d'), k = B.wild, seed = B.wseed || (B.wseed = 1 + Math.floor(Math.random() * 900));      // no two fights on quite the same ground
  B._slabs = [];
  let ctx = main;      // (what is being painted on: the picture, then a sheet for all that stands nearer than the hills, then the sky under cloud)
  // (vg, leafy: whatever is leaf, the heads of the trees, the bushes, the cypresses, is painted a second time on a
  // sheet of its own while leafy is set, so that it can be found again and moved in the wind: see the end of this.)
  let vg = null, leafy = false;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); if (leafy && vg) { vg.fillStyle = col; vg.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); } };
  const h = i => Math.abs(Math.sin((i + seed) * 127.1 + 311.7) * 43758.5453) % 1;
  const blob = (cx, cy, rx, ry, col) => { ctx.fillStyle = col; if (leafy && vg) vg.fillStyle = col; for (let yy = -ry; yy <= ry; yy++) { const hw = Math.round(rx * Math.sqrt(1 - (yy * yy) / (ry * ry))); ctx.fillRect(Math.round(cx - hw), Math.round(cy + yy), hw * 2, 1); if (leafy && vg) vg.fillRect(Math.round(cx - hw), Math.round(cy + yy), hw * 2, 1); } };
  // The ground a fight is fought on keeps the year, as the province round it does (se: 0 spring, 1 summer, 2 autumn,
  // 3 winter): the grass fresher or drier or gone to straw, the trees lighter in spring and some of them in blossom,
  // turned in autumn, and bare in winter but for the firs in the wood behind.
  const se = typeof sceneSeason === 'function' ? sceneSeason() : 0;
  const ground = ({ forest: ['#6f8a45', '#788a44', '#857a46', '#77805c'], rock: ['#8f8a78', '#908a76', '#8f8674', '#8c8a80'], camp: ['#8a7650', '#8e7a50', '#8a704c', '#857a62'], ruin: ['#7f8a55', '#888a52', '#8a7e50', '#7c8262'] }[k] || ['#6f8a45', '#788a44', '#857a46', '#77805c'])[se];
  const gD = shade(ground, 0.84), gL = shade(ground, 1.14);
  B._ground = ground;      // (kept: what a man's feet raise from it is of its colour. fightDust asks.)

  // ---- sky: paler toward the horizon, the sun, a few clouds ----
  // The sun is where the hour has it, by the same sky the fight takes its light from (see drawBattle): coming up
  // over the hills on the left in the morning, high at noon, and going down behind them on the right, redder the
  // lower it is and with the sky lit about it. (sun: where, its colour, and how low, 0 at noon to 1 on the hills.)
  const hour = typeof yardSky !== 'function' || typeof mixHex !== 'function' ? null : typeof provSky === 'function' && typeof G !== 'undefined' && G && G.field ? provSky() : typeof sceneClock === 'function' ? yardSky(sceneClock()) : null;
  const crest = x => 36 + Math.round(Math.sin(x * 0.019 + seed) * 8 + Math.sin(x * 0.047 + 2) * 4);      // how high the further hills stand, at x (see them, below)
  const sunX = hour && hour.sun ? Math.round(128 + (hour.sun[0] - 40) / 510 * 172) : 0;      // (it keeps to the middle of the sky, between the two lists of names that lie over the corners of the picture; and at the first and the last of the day it stands a little more than half clear of the hills, wherever along them that is)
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
  // winter. (Each range, and what catches the eye along its crest. renderWildSnow knows the hills by these colours.)
  const HILL = [['#93b0a6', '#a8c0b6', '#72975c', '#5f864e'], ['#8fa9a6', '#a3bab6', '#6c8b68', '#5c7a58'], ['#a3a498', '#b6b6a8', '#94805a', '#7c6238'], ['#99a5ae', '#aeb8bf', '#7d8472', '#676c5e']][se];
  B._hills = HILL.map(c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
  const hills = ([far, farL, near, nearD]) => {
    for (let x = 0; x < 428; x += 2) { const t = crest(x); R(x, t, 2, 46, far); if (h(x) > 0.82) R(x, t, 2, 1, farL); }
    for (let x = 0; x < 428; x += 2) { const t = 52 + Math.round(Math.sin(x * 0.031 + 1 + seed) * 6 + Math.sin(x * 0.085) * 3); R(x, t, 2, 30, near); if (h(x + 300) > 0.7) R(x, t - 2, 2, 2, nearD); }
  };
  hills(HILL);
  // Everything nearer than the hills is painted on a sheet of its own, and laid over them when it is done: so that
  // it can be laid over a second sky as well, the one there is under cloud (see the end of this).
  const fg = Object.assign(document.createElement('canvas'), { width: 428, height: 240 }); ctx = fg.getContext('2d');
  let shafts = null;      // (the sun coming down through a wood, if this is one)
  const veg = Object.assign(document.createElement('canvas'), { width: 428, height: 240 }); vg = veg.getContext('2d', { willReadFrequently: true });
  B._tufts = [];
  // ---- the ground: broad lights and darks, then grain, then a place worn smooth in the middle ----
  R(0, 78, 428, 162, ground);
  for (let n = 0; n < 16; n++) blob(h(n + 10) * 428, 96 + h(n + 20) * 136, 26 + h(n + 30) * 34, 4 + h(n + 31) * 7, n % 2 ? 'rgba(255,250,210,.06)' : 'rgba(30,40,10,.07)');
  blob(214, 164, 150, 46, 'rgba(240,225,180,.07)'); blob(214, 164, 96, 28, 'rgba(240,225,180,.06)');
  for (let n = 0; n < 620; n++) R(h(n) * 426, 84 + h(n + 900) * 154, 1 + Math.round(h(n + 5) * 2), 1, n % 2 ? gD : gL);
  const tuft = (x, y, c) => { B._tufts.push([Math.round(x), Math.round(y)]); R(x, y - 3, 1, 3, c); R(x + 1, y - 2, 1, 2, shade(c, 1.2)); R(x + 2, y - 4, 1, 4, c); R(x - 1, y - 1, 1, 1, c); };
  const stone = (x, y, w, c) => { R(x, y - 3, w, 3, c); R(x + 1, y - 4, w - 2, 1, c); R(x + 1, y - 4, w - 3, 1, shade(c, 1.25)); R(x, y - 1, w, 1, shade(c, 0.7)); R(x - 1, y, w + 3, 1, 'rgba(0,0,0,.2)'); };
  const MASSES = [[0, -30, 15, 0], [-9, -22, 11, 1], [9, -24, 12, 2], [-2, -34, 9, 3]];      // where a tree's leaf is, about its trunk: four masses of it
  const tree = (x, y, sc, dark) => {
    const tk = dark ? '#3a2a1c' : '#4a3320', tv = h(Math.round(x) + 1300), fir = dark && tv > 0.45;      // (fir: one of the wood behind that keeps its dark all the year)
    let pal = dark ? ['#27432a', '#2c4c2f', '#223b26', '#33562f'] : ['#2f5226', '#35602b', '#2a4a22', '#4a7a36'], tips = ['#5a8c40', '#56883e'];
    if (se === 0 && !dark) { pal = ['#3a6a2a', '#427a30', '#346028', '#5a9040']; tips = ['#74a850', '#6ea24c']; }
    if (se === 2 && !fir) {      // turned: rust, gold, red, or one that holds its green
      const q = Math.floor(tv * 3.99);
      pal = dark ? [['#5a4222', '#6a4c26', '#4e3a1e', '#7a5a2a'], ['#6a5a26', '#7a6a2c', '#5a4c20', '#8a7a32'], ['#5a3a20', '#6a4424', '#4e321c', '#7a5028'], ['#27432a', '#2c4c2f', '#223b26', '#33562f']][q] : [['#a8622a', '#b8702e', '#8f5226', '#d08a3a'], ['#b08a2e', '#c09a36', '#96762a', '#dcae4a'], ['#8f4a26', '#a05a2c', '#7a4022', '#bf6e34'], ['#4a6a2a', '#547a30', '#405c26', '#7a9a3a']][q];
      tips = [shade(pal[3], 1.18), shade(pal[3], 1.1)];
    }
    R(x - 2 * sc, y - 16 * sc, 4 * sc, 16 * sc, tk); R(x - 2 * sc, y - 16 * sc, sc, 16 * sc, shade(tk, 0.7)); R(x + sc, y - 12 * sc, sc, 3 * sc, shade(tk, 1.3));
    if (se === 3 && !fir) {      // bare: a bough out from the head of the trunk to where each mass of leaf was, and the twigs off the end of it
      const bt = dark ? '#33261a' : tk;
      for (const [ox, oy, r] of MASSES) {
        const x0 = x, y0 = y - 16 * sc, x1 = x + ox * sc, y1 = y + (oy + r * 0.4) * sc, n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0)));
        for (let q = 0; q <= n; q++) R(x0 + (x1 - x0) * q / n, y0 + (y1 - y0) * q / n, q < n * 0.5 && sc >= 1 ? 2 : 1, 1, bt);
        for (let t = 0; t < 4; t++) { const a = (t - 1.5) * 0.62 + (ox < 0 ? -0.35 : ox > 0 ? 0.35 : 0), len = Math.round(r * 0.75 * sc); for (let q = 1; q <= len; q++) R(x1 + Math.sin(a) * q, y1 - Math.cos(a) * q, 1, 1, q > len * 0.6 ? shade(bt, 1.25) : bt); }
      }
      return;
    }
    leafy = true;
    for (const [ox, oy, r, ci] of MASSES) blob(x + ox * sc, y + oy * sc, r * sc, r * sc, pal[ci]);
    if (!dark) { blob(x - 5 * sc, y - 37 * sc, 5 * sc, 3 * sc, tips[0]); blob(x + 6 * sc, y - 31 * sc, 4 * sc, 2 * sc, tips[1]); }
    if (se === 0 && !dark && tv > 0.55) for (let q = 0; q < 9; q++) R(x + (h(q * 3 + Math.round(x)) - 0.5) * 26 * sc, y - (20 + h(q * 5 + Math.round(x) + 9) * 20) * sc, 1, 1, q % 2 ? '#f8e0e8' : '#ffffff');      // in blossom
    leafy = false;
  };
  // (frame: one of the dark growth along the near edge, which stays dark whatever the season)
  const bush = (x, y, c, frame) => {
    if (se === 2) c = frame ? '#4c4222' : h(Math.round(x) + 77) > 0.5 ? '#8a7436' : '#6f7a34';
    if (se === 3) { const tw = frame ? '#33291c' : '#5a4e3a'; blob(x, y - 2, 6, 3, frame ? '#3a3024' : '#665a44'); for (let q = 0; q < 6; q++) R(x - 6 + q * 2.4, y - 5 - (q % 3), 1, 4 + (q % 2), tw); return; }      // in winter a bush is its twigs
    leafy = true; blob(x, y - 3, 7, 4, c); blob(x - 4, y - 1, 5, 3, shade(c, 0.86)); blob(x + 2, y - 5, 4, 2, shade(c, 1.2)); leafy = false;
  };

  if (k === 'forest') {
    for (let n = 0; n < 22; n++) tree(n * 20 + h(n + 200) * 12, 76 + h(n + 210) * 4, 0.7, true);                      // the wood behind, dark and close
    for (let n = 0; n < 15; n++) tree(8 + n * 30 + h(n) * 12, 82 + h(n + 3) * 8, 1, false);
    if (se !== 3) shafts = () => { for (let n = 0; n < 5; n++) { const x = 30 + n * 90 + h(n + 77) * 40, k = clamp((x + 6 - sun[0]) / 150, -0.8, 0.8); ctx.fillStyle = 'rgba(255,248,200,.07)'; for (let q = 0; q < 70; q++) ctx.fillRect(Math.round(x + q * k), 14 + q, 12, 1); } };      // light coming down through the leaves, away from the sun on either side of it (laid on last, and only under a fair sky: see the end of this)
    for (let n = 0; n < 24; n++) bush(h(n + 60) * 428, 86 + h(n + 70) * 7, n % 3 ? '#3f6a30' : '#4a7a36');
    const lx = 60 + h(1) * 260; R(lx, 100, 44, 6, '#5a4026'); R(lx, 100, 44, 2, '#74552f'); R(lx - 2, 100, 3, 6, '#8a6a3a'); R(lx - 1, 102, 1, 2, '#5a4026'); R(lx + 12, 97, 2, 4, '#5a4026'); for (let q = 0; q < 4; q++) R(lx + 6 + q * 9, 104, 4, 2, '#4f7a3a');      // a fallen trunk, mossed over
    for (let n = 0; n < (se === 2 ? 420 : 160); n++) R(h(n + 400) * 426, 92 + h(n + 410) * 146, 2, 1, (se === 2 ? ['#c9822e', '#a8562a', '#d9a23a'] : ['#8a6a3a', '#a8762e', '#6a5a2a'])[n % 3]);          // last year's leaves; and in autumn this year's, coming down
    for (let n = 0; n < 9; n++) { const x = h(n + 500) * 420, y = 100 + h(n + 510) * 120; R(x, y - 2, 1, 2, '#e8dcc0'); R(x - 1, y - 3, 3, 1, n % 2 ? '#b8452e' : '#c9a763'); }      // mushrooms
  } else if (k === 'rock') {
    for (let x = 0; x < 428; x += 3) {           // the cliff: banded, ledged, cracked
      const t = 20 + Math.round(Math.sin(x * 0.03 + seed) * 9 + h(x) * 6);
      R(x, t, 3, 82 - t, '#77705f'); R(x, t, 3, 2, '#a39c88'); R(x, t + 2, 3, 1, '#8a8371');
      for (let b = t + 9; b < 82; b += 9 + Math.round(h(x + b) * 2)) R(x, b + Math.round(Math.sin(x * 0.05) * 2), 3, 1, '#655f50');
      if (h(x + 7) > 0.72) R(x, t + 6 + h(x) * 30, 1, 12, '#55503f');
    }
    for (let n = 0; n < 6; n++) { const x = h(n + 80) * 400, y = 40 + h(n + 81) * 30; R(x, y, 22 + h(n) * 16, 2, '#8f8875'); R(x, y + 2, 22 + h(n) * 16, 2, '#5d5749'); }      // ledges
    R(172, 48, 84, 38, '#16110d'); R(178, 42, 72, 8, '#16110d'); R(188, 38, 52, 5, '#16110d'); R(200, 35, 28, 4, '#16110d'); R(196, 60, 36, 26, '#0c0907');      // the mouth of the lair
    R(168, 84, 92, 3, '#5d5749'); for (let n = 0; n < 7; n++) { const x = 178 + n * 11; R(x, 87 + (n % 2), 5, 1, '#efe8d8'); R(x + 1, 86 + (n % 2), 1, 3, '#d8d0bc'); }      // what it has left at its door
    R(206, 90, 6, 4, '#efe8d8'); R(207, 91, 1, 1, '#1c1310'); R(210, 91, 1, 1, '#1c1310');
    const dx = 40 + h(2) * 60; R(dx, 40, 3, 46, '#4a3a2a'); R(dx - 9, 48, 10, 2, '#4a3a2a'); R(dx + 2, 44, 12, 2, '#4a3a2a'); R(dx - 12, 44, 2, 5, '#4a3a2a'); R(dx + 13, 38, 2, 7, '#4a3a2a');      // a dead tree
    for (let n = 0; n < 16; n++) stone(10 + h(n + 20) * 400, 86 + h(n) * 16, 8 + Math.round(h(n + 9) * 10), n % 2 ? '#77705f' : '#8a8371');
    for (let n = 0; n < 260; n++) R(h(n + 600) * 426, 90 + h(n + 610) * 148, 2, 1, n % 3 ? '#77705f' : '#a39c88');      // scree
    for (let n = 0; n < 10; n++) bush(h(n + 700) * 428, 96 + h(n + 710) * 12, '#6a7a4a');
  } else if (k === 'camp') {
    for (let n = 0; n < 6; n++) tree(20 + n * 80 + h(n) * 20, 70, 0.8, true);
    for (let x = 0; x < 428; x += 6) {           // the palisade: sharpened stakes, lashed with rope
      const t = 50 + Math.round(h(x) * 6);
      R(x, t, 5, 86 - t, '#6b4f2c'); R(x, t, 1, 86 - t, '#4a3620'); R(x + 3, t, 1, 86 - t, '#7d5e36'); R(x + 1, t - 3, 3, 3, '#6b4f2c'); R(x + 2, t - 5, 1, 2, '#7d5e36');
    }
    R(0, 62, 428, 2, '#a8905c'); R(0, 74, 428, 2, '#8f7a4c');
    R(186, 54, 56, 32, '#231811'); R(184, 52, 3, 34, '#5a4026'); R(241, 52, 3, 34, '#5a4026'); R(182, 50, 64, 3, '#7d5e36');      // the gate, standing open
    R(30, 22, 4, 64, '#5a4026'); R(62, 22, 4, 64, '#5a4026'); R(26, 40, 44, 3, '#7d5e36'); R(28, 24, 40, 16, '#4a3620'); R(26, 18, 44, 5, '#8a6a3a'); R(30, 12, 36, 6, '#a8452e'); R(34, 8, 28, 4, '#b8553a');      // a watch tower
    const tent = (tx, c1, c2) => { for (let q = 0; q < 28; q++) R(tx - q, 58 + q, q * 2, 1, Math.floor(q / 3) % 2 ? c1 : c2); R(tx - 5, 72, 10, 14, '#231811'); R(tx - 1, 54, 2, 5, '#5a4026'); };
    tent(110, '#b8a880', '#a09068'); tent(330, '#a8785a', '#8f6248');
    R(268, 76, 12, 10, '#7a5a34'); R(268, 76, 12, 2, '#94703f'); R(282, 80, 9, 6, '#6b4f2c'); R(282, 80, 9, 1, '#8a6a3a');        // crates
    for (let q = 0; q < 3; q++) { R(376 + q * 5, 62, 1, 24, '#5a4026'); R(375 + q * 5, 60, 3, 3, '#c1c7cc'); } R(372, 74, 20, 2, '#5a4026');      // spears racked
    R(150, 30, 2, 56, '#3a2a1c');                // the pole their banner flies from (the cloth is drawn live)
    R(204, 94, 20, 3, '#3a2a1c'); R(208, 92, 12, 2, '#2a1d12'); for (let q = 0; q < 6; q++) R(202 + q * 4, 96, 3, 2, '#77705f');      // the fire's ring of stones
    for (let n = 0; n < 240; n++) R(h(n + 800) * 426, 90 + h(n + 810) * 148, 3, 1, n % 2 ? '#7a6644' : '#9a865e');
    for (let q = 0; q < 2; q++) { ctx.fillStyle = 'rgba(60,40,20,.12)'; for (let x = 0; x < 428; x += 2) ctx.fillRect(x, 150 + q * 12 + Math.round(Math.sin(x * 0.02) * 5), 2, 2); }      // cart ruts
  } else {
    for (let n = 0; n < 9; n++) { const x = 16 + n * 50 + h(n) * 14; R(x - 1, 34, 3, 46, '#3a2a1c'); leafy = true; for (let q = 0; q < 44; q++) R(x - Math.round(5 * Math.sin(q / 44 * Math.PI) + 1), 34 + q - 12, Math.round(10 * Math.sin(q / 44 * Math.PI)) + 3, 1, q % 3 ? '#2f4a2e' : '#3a5a36'); leafy = false; }      // cypresses behind
    const column = (x, hh, broken) => {
      R(x, 86 - hh, 12, hh, '#c9c3ae'); R(x, 86 - hh, 3, hh, '#a8a290'); R(x + 9, 86 - hh, 2, hh, '#e4dfcd'); for (let q = 2; q < 10; q += 2) R(x + q, 86 - hh + 3, 1, hh - 6, '#b5af9b');
      R(x - 2, 83, 16, 3, '#b5af9b'); R(x - 3, 85, 18, 2, '#a8a290');
      if (!broken) { R(x - 2, 86 - hh, 16, 3, '#dcd6c2'); R(x - 3, 86 - hh - 2, 18, 2, '#e4dfcd'); } else { R(x, 86 - hh, 4, 2, '#7f8a55'); R(x + 5, 86 - hh - 2, 4, 3, '#c9c3ae'); }
      for (let q = 0; q < hh; q += 3) if (h(x + q) > 0.6) R(x + (q % 2 ? 0 : 9), 86 - q, 3, 2, '#4f7a3a');          // ivy has found it
    };
    [[52, 44, true], [112, 30, true], [176, 54, false], [252, 54, false], [314, 24, true], [370, 40, true]].forEach(([x, hh, br]) => column(x, hh, br));
    R(170, 22, 100, 8, '#c9c3ae'); R(170, 22, 100, 2, '#e4dfcd'); R(170, 28, 100, 2, '#a8a290'); for (let q = 0; q < 9; q++) R(176 + q * 11, 24, 6, 3, '#b5af9b');      // what is left of the lintel
    for (const [x, y, w] of [[286, 92, 40], [70, 100, 26], [334, 108, 22]]) { R(x, y - 8, w, 8, '#c9c3ae'); R(x, y - 8, w, 2, '#e4dfcd'); R(x, y - 1, w, 1, '#a8a290'); for (let q = 4; q < w; q += 8) R(x + q, y - 7, 1, 6, '#b5af9b'); R(x - 1, y, w + 3, 1, 'rgba(0,0,0,.2)'); }      // drums of fallen columns
    for (let gy = 96; gy < 236; gy += 20) for (let gx = (gy / 20 % 2) * 22 - 10; gx < 428; gx += 44) {           // the old paving, with grass coming through
      if (h(gx * 7 + gy) > 0.42) { B._slabs.push([Math.round(gx + 2), gy + 2]);      // (kept: snow lies on a slab as it does on the ground beside it. renderWildSnow asks.)
        R(gx + 2, gy + 2, 40, 16, 'rgba(210,204,186,.20)'); R(gx + 2, gy + 2, 40, 1, 'rgba(240,236,220,.25)'); R(gx + 2, gy + 17, 40, 1, 'rgba(60,60,40,.2)'); }
    }
    for (let n = 0; n < 10; n++) bush(h(n + 60) * 428, 88 + h(n + 70) * 6, '#57863a');
  }
  // ---- grass and stones about the place, and darker growth along the near edge to frame the fight ----
  const tc = se === 3 ? '#8c8862' : se === 2 ? '#8a8440' : k === 'rock' ? '#7a8456' : k === 'camp' ? '#7f8a4a' : '#4f7a34';      // (grass: gone to straw by autumn, and paler still in winter)
  for (let n = 0; n < (k === 'camp' ? 40 : 90); n++) tuft(h(n + 1000) * 424, 94 + h(n + 1010) * 142, n % 4 ? tc : shade(tc, 1.2));
  for (let n = 0; n < (k === 'rock' ? 0 : 9); n++) stone(h(n + 1100) * 410, 104 + h(n + 1110) * 126, 5 + Math.round(h(n + 1120) * 5), '#8a8371');
  for (let n = 0; n < 26; n++) { const x = n * 17 + h(n + 1200) * 10; bush(x, 240 + h(n + 1210) * 3, shade(tc, 0.6), true); }
  for (let n = 0; n < 5; n++) R(0, 78 + n * 4, 428, 4, `rgba(20,30,10,${(0.3 * (1 - n / 5)).toFixed(3)})`);
  for (let n = 0; n < 4; n++) R(0, 224 + n * 4, 428, 4, `rgba(15,20,8,${(0.06 + n * 0.05).toFixed(3)})`);
  // ---- what the wind moves (showSway, in show.js, moves it) ----
  // All that is leaf was painted on its own sheet as well. Of that, what can still be seen in the finished picture
  // (nothing standing in front of it) is kept twice more: as it is a dot downwind of where it stands, and two dots;
  // and only where a leaf may go, which is over open sky or the hills or other leaf, never across a trunk, a wall or
  // a stone. While a gust is on a part of the picture the further of these is laid over that part, and the leaves
  // there are out downwind; when it has passed they are back. And a few of the leaves themselves, to turn to the
  // light (B._leaves: where, and the colour of each a little lightened).
  B._sway = null; B._leaves = [];
  try {
    vg.globalCompositeOperation = 'source-atop';      // (the dark laid along the far edge of the ground and the near edge of the picture, just above: on the sheet as on the picture)
    for (let n = 0; n < 5; n++) { vg.fillStyle = 'rgba(20,30,10,' + (0.3 * (1 - n / 5)).toFixed(3) + ')'; vg.fillRect(0, 78 + n * 4, 428, 4); }
    for (let n = 0; n < 4; n++) { vg.fillStyle = 'rgba(15,20,8,' + (0.06 + n * 0.05).toFixed(3) + ')'; vg.fillRect(0, 224 + n * 4, 428, 4); }
    vg.globalCompositeOperation = 'source-over';
    const F = ctx.getImageData(0, 0, 428, 240).data, V = vg.getImageData(0, 0, 428, 240).data, N = 428 * 240, vis = new Uint8Array(N), free = new Uint8Array(N);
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

function renderBackdrop(B) {
  if (B.wild) return renderWild(B);
  const th = B.theme, cv = document.createElement('canvas');
  cv.width = 428; cv.height = 240;
  const ctx = cv.getContext('2d');
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  // stands and the seated crowd
  R(0, 0, 428, 66, th.stands);
  const dusk0 = B.light === 'dusk', stone = !th.planks;
  if (!th.awning) {                             // the top of the stands, and the sky over it
    for (let y = 0; y < 10; y += 2) R(0, y, 428, 2, dusk0 ? shade('#e59a66', 0.86 + y / 60) : shade('#a9c8dc', 0.9 + y / 80));
    const rim = P => {
      if (stone) {                              // an arcade round the rim: columns and a lintel against the light
        P(0, 0, 428, 2, th.wallTop); P(0, 2, 428, 1, th.wallLine);
        for (let x = 2; x < 428; x += 14) { P(x, 3, 3, 8, th.wallTop); P(x + 2, 3, 1, 8, th.wallLine); }
      } else {                                  // a village pit: far hills, a rail, and posts
        for (let x = 0; x < 428; x += 2) { const t = 4 + Math.round(Math.sin(x * 0.03) * 2 + Math.sin(x * 0.08 + 1) * 1.5); P(x, t, 2, 10 - t, '#6f8a5a'); }
        for (let x = 6; x < 428; x += 22) { P(x, 3, 2, 9, '#5e4426'); P(x, 3, 1, 9, '#7a5a34'); }
        P(0, 6, 428, 1, '#7a5a34');
      }
    };
    rim(R);
    // (What stands against the sky is kept on a strip of its own as well, with nothing behind it: by day the sky
    // there is painted afresh every frame, as the hour and the weather have it, and this is laid back over it; and
    // at a bout to the death the red of the evening is painted out under cloud, and this laid back the same way.
    // See drawBattle.)
    { const strip = Object.assign(document.createElement('canvas'), { width: 428, height: 10 }), sc = strip.getContext('2d'); rim((x, y, w, h, col) => { sc.fillStyle = col; sc.fillRect(x, y, w, h); }); B._rim = strip; }
    R(0, 10, 428, 3, stone ? th.wallTop : '#7a5a34'); R(0, 13, 428, 2, stone ? th.wallLine : '#4a3520'); R(0, 15, 428, 3, 'rgba(0,0,0,.28)');
  }
  // the rows: each seat lit along its top edge, in shade down its face
  for (let y = 23; y <= 65; y += 9) {
    if (th.planks) {      // the pits: no seats, only the earth thrown up out of the hole, cut into steps, turf along each and a plank here and there to sit on
      const e = shade('#77653f', 0.86 + (y - 23) / 42 * 0.24);
      R(0, y - 8, 428, 8, e); R(0, y, 428, 1, '#7f9a4b'); R(0, y + 1, 428, 1, shade(e, 0.7));
      for (let x = (y * 7) % 13; x < 428; x += 13) R(x, y - 1, 2 + (x % 3), 1, (x + y) % 2 ? '#6f8f42' : '#93ab58');
      for (let x = (y * 11) % 17; x < 428; x += 17) R(x, y - 5 + (x % 3), 2, 1, shade(e, x % 2 ? 0.85 : 1.15));
      for (let x = 12 + (y % 18) * 2; x < 428; x += 46) { R(x, y - 3, 24, 2, '#a8834a'); R(x, y - 3, 24, 1, '#c9a763'); R(x, y - 1, 24, 1, 'rgba(0,0,0,.25)'); R(x + 2, y - 1, 1, 1, '#5e4426'); R(x + 21, y - 1, 1, 1, '#5e4426'); }
      continue;
    }
    R(0, y - 8, 428, 8, shade(th.stands, 0.92 + (y - 23) / 42 * 0.16));
    R(0, y, 428, 1, shade(th.stands, 1.55)); R(0, y + 1, 428, 1, shade(th.step, 0.8));
    if (stone) for (let x = (y % 2) * 7; x < 428; x += 14) R(x, y - 7, 1, 7, th.step);       // the joints between the blocks
    else for (let x = 0; x < 428; x += 9) R(x, y - 7, 1, 7, shade(th.stands, 0.8));          // or planks
  }
  // the stairs up through the crowd, each from its own doorway
  for (const a of ARENA_AISLES) {
    if (th.planks) { R(a, 15, 9, 51, '#8f7c52'); R(a, 15, 1, 51, '#75643e'); R(a + 8, 15, 1, 51, '#75643e'); for (let y = 18; y < 66; y += 4) R(a + 1, y, 7, 1, '#7c6a44'); continue; }      // a path trodden down the bank, and no doorway at the foot of it
    R(a, 15, 9, 51, shade(th.stands, 1.5)); R(a, 15, 1, 51, shade(th.stands, 1.15)); R(a + 8, 15, 1, 51, shade(th.stands, 1.15));
    for (let y = 17; y < 58; y += 3) R(a + 1, y, 7, 1, shade(th.stands, 1.15));
    R(a + 1, 57, 7, 9, '#120c0a'); R(a, 56, 9, 1, stone ? th.wallTop : '#7a5a34'); R(a + 2, 55, 5, 1, stone ? th.wallTop : '#7a5a34');
  }
  for (const p of B.crowd) drawSpectator(ctx, p, 0);
  if (th.awning) {
    for (let x = -4; x < 428; x += 24) { const c = ((x + 4) / 24) % 2 ? '#e8d7b0' : '#b8452e'; R(x, 0, 24, 8, c); R(x + 2, 8, 20, 2, c); R(x + 6, 10, 12, 1, c); }
    R(0, 11, 428, 3, 'rgba(0,0,0,.3)');
  }
  if (th.box) { // the imperial box
    R(170, 22, 88, 4, '#7a3a8e'); R(170, 26, 88, 1, '#e8b545');
    R(174, 27, 80, 39, '#e8b545'); R(177, 29, 74, 37, '#5a2a6a');
    for (let x = 184; x < 250; x += 9) R(x, 29, 2, 37, '#43204f');
    R(174, 27, 5, 39, '#f0e8d6'); R(249, 27, 5, 39, '#f0e8d6'); R(174, 27, 2, 39, '#c9c0aa'); R(249, 27, 2, 39, '#c9c0aa');
  } else if (th.planks) {      // a plank stand with a cloth roof
    R(192, 38, 44, 28, '#2a1d16'); R(190, 34, 2, 32, '#5e4426'); R(236, 34, 2, 32, '#5e4426');
    R(188, 32, 52, 3, '#8a6a4a'); R(188, 32, 52, 1, '#a8855e');
    for (let x = 190; x < 238; x += 8) { R(x, 35, 8, 3, (x / 8) % 2 ? '#a8452e' : '#e8d7b0'); R(x + 2, 38, 4, 1, (x / 8) % 2 ? '#a8452e' : '#e8d7b0'); }
  } else {                     // a stone box hung with red
    R(190, 34, 48, 32, '#5a1f1a'); for (let x = 196; x < 236; x += 8) R(x, 36, 2, 30, '#461612');
    R(187, 30, 54, 4, th.wallTop); R(187, 34, 54, 1, '#e8b545');
    R(188, 35, 4, 31, th.wallTop); R(236, 35, 4, 31, th.wallTop); R(188, 35, 1, 31, th.wallLine); R(236, 35, 1, 31, th.wallLine);
  }
  // wall
  R(0, 66, 428, 3, th.wallTop); R(0, 69, 428, 17, th.wall);
  if (th.planks) {
    for (let x = 4; x < 428; x += 10) {
      R(x, 66, 1, 20, th.wallLine); R(x + 3, 63, 5, 3, th.wall); R(x + 4, 61, 3, 2, th.wallTop);
      R(x + 5, 72, 1, 1, th.wallLine); R(x + 5, 82, 1, 1, th.wallLine);
    }
    R(0, 76, 428, 2, th.wallLine); R(0, 78, 428, 1, shade(th.wall, 1.15));
  } else {
    R(0, 69, 428, 1, shade(th.wall, 1.15));
    for (let r = 0; r < 3; r++) {
      const y = 69 + r * 5;
      R(0, y + 5, 428, 1, th.wallLine);
      for (let x = 4 + (r % 2) * 10; x < 428; x += 20) R(x, y + 1, 1, 4, th.wallLine);
    }
    for (let x = 14; x < 428; x += 50) {                   // pilasters
      if (x > 180 && x < 244) continue;
      R(x, 67, 5, 18, shade(th.wall, 1.12)); R(x, 67, 1, 18, th.wallTop); R(x + 4, 67, 1, 18, th.wallLine); R(x - 1, 67, 7, 2, th.wallTop); R(x - 1, 83, 7, 2, th.wallLine);
    }
    if (th.banners) for (let x = 19; x < 400; x += 50) {    // garlands swung between them
      if (x > 150 && x < 250) continue;
      for (let i = 2; i < 46; i += 2) { const dy = Math.round(Math.sin(i / 48 * Math.PI) * 4); R(x + i, 71 + dy, 2, 2, i % 4 ? '#4f7a3a' : '#6f9a4a'); if (i % 12 === 6) R(x + i, 71 + dy, 2, 1, '#c23b2e'); }
    }
  }
  R(0, 84, 428, 2, shade(th.wallLine, 0.75));
  // gate
  R(190, 67, 48, 19, shade(th.wall, 1.15)); R(193, 69, 42, 17, '#1c130f');
  for (let x = 196; x < 234; x += 6) R(x, 69, 2, 17, '#4a3323');
  R(193, 74, 42, 2, '#4a3323'); R(193, 80, 42, 2, '#4a3323');
  // banners: each side's colours, and gold ones in the grander arenas
  // (the banners hang here; they move, so show.js draws them live)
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
  // torch brackets along the wall; the flames are drawn live
  for (const x of ARENA_TORCHES) { R(x, 70, 2, 9, '#3a2a1c'); R(x - 2, 69, 6, 2, '#5a4334'); }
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
// the seats and the steps of the bank, where nobody is sitting; along the rim, the awning, the roof of the box and
// the top of the wall; and over the sand, drifted against the wall, blue in the wall's shade. (It is the men who tread
// it thin, where they fight: see the snow in show.js.) It is laid under the banners, the blood and the men, which are drawn after it.
function renderArenaSnow(B) {
  const th = B.theme, cv = document.createElement('canvas'); cv.width = 428; cv.height = 240;
  const ctx = cv.getContext('2d'), stone = !th.planks, hv = (x, y) => wildHash(x, y, 1660);
  const S = (x, y, w, h, c) => { ctx.fillStyle = c || '#f7fafd'; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // the rows of seats, and the stairs between them; then whoever sits there is taken out of it
  for (let y = 23; y <= 65; y += 9) {
    if (th.planks) S(0, y - 8, 428, 8, 'rgba(244,248,252,.45)');
    for (let x = 0; x < 428; x += 2) { if (hv(x, y) < 0.86) S(x, y, 2, 1); if (hv(x, y + 1) < 0.3) S(x, y - 1, 2, 1, '#e3eaf3'); }
  }
  for (const a of ARENA_AISLES) { ctx.clearRect(a, 15, 9, 51); for (let y = 18; y < 58; y += th.planks ? 4 : 3) if (hv(a, y) < 0.6) S(a + 1 + (hv(y, a) < 0.5 ? 0 : 3), y, 4, 1, '#eef2f7'); }
  ctx.globalCompositeOperation = 'destination-out'; for (const p of B.crowd) drawSpectator(ctx, p, 0); ctx.globalCompositeOperation = 'source-over';
  // the rim: the lintel of the arcade, or the far hills and the rail of a pit; or the awning
  if (!th.awning) {
    if (stone) S(0, 0, 428, 1);
    else { for (let x = 0; x < 428; x += 2) { const t = 4 + Math.round(Math.sin(x * 0.03) * 2 + Math.sin(x * 0.08 + 1) * 1.5); S(x, t, 2, 10 - t, 'rgba(244,248,252,.8)'); }
      for (let x = 6; x < 428; x += 22) { ctx.clearRect(x, 3, 2, 9); S(x, 2, 2, 1); } ctx.clearRect(0, 6, 428, 1); for (let x = 0; x < 428; x += 2) if (hv(x, 5) < 0.7) S(x, 5, 2, 1); }
    S(0, 9, 428, 2); for (let x = 0; x < 428; x++) if (hv(x, 11) < 0.4) S(x, 11, 1, 1, '#e3eaf3');
  } else for (let x = 0; x < 428; x++) { S(x, 0, 1, 2 + Math.floor(hv(x, 0) * 2.2)); }
  // the roof of the box
  if (th.box) { S(170, 21, 88, 2); for (let x = 170; x < 258; x++) if (hv(x, 23) < 0.5) S(x, 23, 1, 1, '#e3eaf3'); }
  else if (th.planks) S(188, 31, 52, 2);
  else { S(187, 29, 54, 2); for (let x = 187; x < 241; x++) if (hv(x, 31) < 0.5) S(x, 31, 1, 1, '#e3eaf3'); }
  // the top of the wall round the sand: on every point of a palisade, or along the coping
  if (th.planks) for (let x = 4; x < 428; x += 10) { S(x + 4, 60, 3, 1); S(x + 3, 62, 1, 1, '#eef2f7'); S(x + 7, 62, 1, 1, '#eef2f7'); S(x + 8, 65, 5, 1, '#eef2f7'); }
  else { S(0, 65, 428, 2); for (let x = 0; x < 428; x++) { const d = Math.floor(hv(x, 67) * 2.3); if (d) S(x, 67, 1, d, '#e3eaf3'); } }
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

// And snow lying where a fight is fought out in the province. That ground is painted by one painter for every kind
// of country (renderWild), which knows nothing of snow, so the picture itself is looked at, once: the far hills go
// white; whatever stands there (a tree, the cliff, a palisade, old stones, a rock on the ground) takes snow along
// its top, wherever it has the sky, the hills or the open ground over it; and the ground is covered, blue under
// whatever throws its shade across it. (It is the men who tread it thin, where they fight: see the snow in show.js.)
function renderWildSnow(B) {
  const W = 428, H = 240, GY = 78, bg = B._bg, look = Object.assign(document.createElement('canvas'), { width: W, height: H }), lc = look.getContext('2d', { willReadFrequently: true });
  lc.drawImage(bg, 0, 0); const D = lc.getImageData(0, 0, W, H).data;
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), O = img.data;
  // the colour of the open ground: whatever colour there is most of across the foot of the picture
  const tally = new Map(); let base = [0, 0, 0], most = 0;
  for (let y = 200; y < H; y += 2) for (let x = 0; x < W; x += 3) { const i = (y * W + x) * 4, key = (D[i] >> 2) << 12 | (D[i + 1] >> 2) << 6 | (D[i + 2] >> 2), n = (tally.get(key) || 0) + 1; tally.set(key, n); if (n > most) { most = n; base = [D[i], D[i + 1], D[i + 2]]; } }
  const HILLS = B._hills || [[143, 169, 166], [163, 186, 182], [108, 139, 104], [92, 122, 88]];      // (the hills' colours this season: renderWild keeps them)
  const far = (i, c) => Math.abs(D[i] - c[0]) + Math.abs(D[i + 1] - c[1]) + Math.abs(D[i + 2] - c[2]);
  // (The ground is painted darker toward the hills, in five bands of four rows from where it begins: see the end of
  // renderWild. So it is known there by its colour under that shade, baseAt, or the snow would stop short of the
  // hills and leave a bare strip across the picture. deepAt: how much of that shade there is, 1 to 0.)
  const deepAt = y => y >= GY && y < GY + 20 ? 1 - Math.floor((y - GY) / 4) / 5 : 0;
  const bases = []; for (let y = 0; y < H; y++) { const a = 0.3 * deepAt(y); bases.push(a ? [base[0] * (1 - a) + 20 * a, base[1] * (1 - a) + 30 * a, base[2] * (1 - a) + 10 * a] : base); }
  const baseAt = y => bases[Math.max(0, Math.min(H - 1, y))];
  // (Old paving is ground too, though it is paler than the ground: all of a slab but the light along its upper edge.)
  const slab = new Uint8Array(W * H); for (const [sx, sy] of B._slabs || []) for (let y = sy; y < sy + 16 && y < H; y++) for (let x = Math.max(0, sx); x < sx + 40 && x < W; x++) slab[y * W + x] = 1;
  const hill = i => HILLS.some(c => far(i, c) < 8), ground = (i, y) => far(i, baseAt(y)) < (slab[i >> 2] ? 125 : 62);
  // (The sky, a cloud, or the sun: wherever nothing nearer than the hills was painted. The sun is any colour from
  // white to red by the hour, and lights the sky about it, so it is not to be known by its colour.)
  let N = null; if (B._near) { lc.clearRect(0, 0, W, H); lc.drawImage(B._near, 0, 0); N = lc.getImageData(0, 0, W, H).data; }
  const sky = i => { if (N) return N[i + 3] < 128; const r = D[i], g = D[i + 1], b = D[i + 2]; return (b >= g && b > r + 6 && r + g + b > 400) || (r > 220 && g > 230 && b > 235) || (r > 240 && g > 228 && b > 190 && b < 232); };
  const open = (i, y) => y < GY + 6 ? sky(i) || hill(i) || (y >= GY && ground(i, y)) : ground(i, y);
  const put = (i, r, g, b, a) => { if (O[i + 3] >= a) return; O[i] = r; O[i + 1] = g; O[i + 2] = b; O[i + 3] = a; };
  for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, v = wildHash(x, y, 1680);
    if (y < GY + 6 && hill(i)) { put(i, 244, 248, 252, 140); continue; }
    if (y < GY ? sky(i) : false) continue;
    if (y >= GY && ground(i, y)) {
      const lie = y < GY + 3 ? 1 : snowLie(x, y);
      if (wildHash(x >> 1, y, 1681) < lie) {
        const b = baseAt(y), dark = far(i, b) > 30 && D[i] + D[i + 1] + D[i + 2] < b[0] + b[1] + b[2], k = deepAt(y);
        if (dark || wildHash(x >> 2, y >> 1, 1682) > 0.9) put(i, 214, 224, 238, 232); else put(i, Math.round(245 - 31 * k), Math.round(248 - 24 * k), Math.round(252 - 14 * k), 232);      // (and the snow keeps that shade: bluer toward the hills)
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
function drawVfx(ctx, B, under) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // A line of light from one place to another: as thick as w0 where it begins and a point where it ends, in c0 and, toward the point, c1.
  const streak = (x0, y0, x1, y1, w0, c0, c1) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) { const q = i / n, w = Math.max(1, Math.round(w0 * (1 - q * 0.85))); ctx.fillStyle = q > 0.6 ? c1 : c0; ctx.fillRect(Math.round(x0 + (x1 - x0) * q - w / 2), Math.round(y0 + (y1 - y0) * q - w / 2), w, w); }
  };
  // A star of four points: each arm full at the middle of the star and drawn out to a single dot at its end.
  const star = (cx, cy, arm, fat, col) => {
    ctx.fillStyle = col;
    for (let i = -arm; i <= arm; i++) { const t = Math.round(fat * Math.pow(1 - Math.abs(i) / (arm + 1), 1.8)); ctx.fillRect(cx + i, cy - t, 1, t * 2 + 1); if (i < -t || i > t) ctx.fillRect(cx - t, cy + i, t * 2 + 1, 1); }
  };
  for (const v of B.vfx) {
    const k = clamp(v.t / v.dur, 0, 1), a = 1 - k;
    if (!!v.under !== under) continue;
    if (v.k === 'push') { if (typeof shadeRing === 'function') shadeRing(ctx, v.x * 2, v.y * 2 - 16, 5 + ((v.r || 34) - 5) * (1 - (1 - k) * (1 - k)), (v.s || 1.6) * a); continue; }      // the air a blow pushes out: nothing is painted, and the graphics card bends what is seen through it (shadeRing, in shade.js)
    if (v.k === 'ring') {                      // a ring spreading over the sand: one unbroken line, lying flat, heavy as it leaves and thinning as it goes out
      const r = (v.r0 || 3) + ((v.r || 16) - (v.r0 || 3)) * (1 - (1 - k) * (1 - k)), rx = r * 2, ry = r * 0.9, cx = Math.round(v.x * 2), cy = Math.round(v.y * 2);
      const tx = Math.max(1, (v.w || 3) * (1 - k * 0.75)), rxi = rx - tx, ryi = ry - Math.max(1, tx * 0.5), Y = Math.ceil(ry);
      if (v.fill) { ctx.globalAlpha = a * 0.22; ctx.fillStyle = v.col; for (let yy = -Y; yy <= Y; yy++) { const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)))); if (hw > 0) ctx.fillRect(cx - hw, cy + yy, hw * 2, 1); } }
      ctx.globalAlpha = a * (v.a || 0.9); ctx.fillStyle = v.col;
      for (let yy = -Y; yy <= Y; yy++) {
        const ho = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)))); if (ho <= 0) continue;
        const hi = rxi > 0 && ryi > 0 && Math.abs(yy) < ryi ? Math.round(rxi * Math.sqrt(1 - (yy * yy) / (ryi * ryi))) : 0;
        if (hi <= 0) ctx.fillRect(cx - ho, cy + yy, ho * 2, 1); else { const w = Math.max(1, ho - hi); ctx.fillRect(cx - ho, cy + yy, w, 1); ctx.fillRect(cx + ho - w, cy + yy, w, 1); }
      }
    } else if (v.k === 'trail') {              // the way he came, on the ground: what his feet tore up, in a line from where he was to where he is, standing thickest where he has just been and settling from the far end
      const D = fightDust(B, v.x2 * 2, v.y2 * 2), dx = (v.x2 - v.x) * 2, dy = (v.y2 - v.y) * 2, len = Math.hypot(dx, dy), n = clamp(Math.round(len / 5), 3, 14), thick = clamp(D.a, 0.4, 1);
      for (let i = 0; i <= n; i++) {
        const q = i / n, live = clamp((q - k * 0.8) * 4 + 0.35, 0, 1); if (live <= 0) continue;
        const px = Math.round(v.x * 2 + dx * q), py = Math.round(v.y * 2 + dy * q), h = wildHash(i, Math.round(v.x * 7 + v.y * 3), 911);
        ctx.globalAlpha = a * live * 0.55 * thick; ctx.fillStyle = D.mid; ctx.fillRect(px - 4, py + (i & 1), 8, 1); ctx.fillStyle = D.lite; ctx.fillRect(px - 2 + Math.round(h * 3), py - 1 + (i & 1), 4, 1);      // the torn ground
        const up = Math.round(k * (4 + h * 7)), sz = k < 0.5 ? 2 : 1;
        ctx.globalAlpha = a * live * 0.7 * thick; ctx.fillStyle = h > 0.5 ? D.lite : D.mid; ctx.fillRect(px - 3 + Math.round(h * 6), py - 2 - up, sz, sz);      // and what rose from it
      }
    } else if (v.k === 'arc') {                // the sweep of a blade: a crescent, full in the middle and drawn out to a point at either end, that opens downward, bright where the blade is and fading where it has been
      const rad = 12 + v.size * 9, wide = v.size > 1.4 ? 5 : v.size > 0.8 ? 4 : 3, from = -1.25, span = 2.5 * Math.min(1, k * 2.2 + 0.25), ry = rad * 1.15;
      const cx = v.x * 2 - v.dir * rad * 0.55, cy = Math.round(v.y * 2 - 24), y1 = Math.round(Math.sin(from + span) * ry);
      for (let yy = Math.round(Math.sin(from) * ry); yy <= y1; yy++) {
        const an = Math.asin(clamp(yy / ry, -1, 1)), q = clamp((an - from) / span, 0, 1), w = Math.max(1, Math.round(wide * Math.cos(an * 1.18))), xo = Math.round(cx + v.dir * Math.cos(an) * rad);
        ctx.globalAlpha = a * (0.3 + 0.7 * q);
        ctx.fillStyle = q > 0.72 ? '#ffffff' : v.col; ctx.fillRect(v.dir > 0 ? xo - w : xo, cy + yy, w, 1);
        if (v.size > 1.2 && w > 2) { ctx.fillStyle = v.col2 || v.col; ctx.fillRect(v.dir > 0 ? xo - w : xo + w - 2, cy + yy, 2, 1); }      // (a great blow: its own colour along the inside of the curve)
      }
    } else if (v.k === 'swing') {              // a plain blow: the way the blade came round to where it stopped. It follows the blade and is gone after it: thin where it began, full and white where the blade is
      // (a0: where it began, a turn in radians, nothing straight ahead and less than nothing upward; span: how far round it came from there, and which way; cx, cy: what it turned about, forward of his feet and up from them. Each blow has its own: SWING)
      const at = v.f && !out(v.f) ? v.f : v, r = v.r || 19, cx = Math.round(at.x * 2) + v.dir * (v.cx === undefined ? 2 : v.cx), cy = Math.round(at.y * 2) - (v.cy || 25), A0 = v.a0 === undefined ? -2.2 : v.a0, SP = v.span || 2.42, sg = SP < 0 ? -1 : 1, W = Math.PI * 2;
      const head = Math.min(1, k * 5 + 0.8), tail = Math.min(0.82, k * 1.5);      // (how far round, of the whole of it: the blade is there already when it is first seen, and what is left to do is fade, from where it began)
      for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) {
        const rho = Math.hypot(xx + 0.5, yy + 0.5); if (rho > r || rho < r - 4) continue;
        const an = ((((Math.atan2(yy + 0.5, xx + 0.5) - A0) * sg) % W) + W) % W / Math.abs(SP); if (an < tail || an > head) continue;
        const p = (an - tail) / (head - tail); if (rho < r - 1 - 2.6 * p * p) continue;
        ctx.globalAlpha = a * (0.22 + 0.78 * p); ctx.fillStyle = p > 0.74 ? '#ffffff' : v.col;
        ctx.fillRect(v.dir > 0 ? cx + xx : cx - xx - 1, cy + yy, 1, 1);
      }
    } else if (v.k === 'hit') {                // where a blow landed: a star of light, thrown on the way the blow was going
      const sz = v.size || 1, cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 23, e = 1 - (1 - k) * (1 - k), len = sz * (13 + 13 * e), c2 = v.col2 || v.col;
      ctx.globalAlpha = Math.min(1, a * 2.4);
      // the rays: each one line, thick at the root and a point at the tip, long and short by turns, leaving the middle as they go
      for (let i = 0; i < 7; i++) {
        const an = (i - 3) * 0.5 + (i % 2 ? 0.1 : -0.08), reach = len * (i % 2 ? 0.68 : 1), q0 = 0.22 + e * 0.5, ux = v.dir * Math.cos(an), uy = Math.sin(an) * 0.85;
        streak(cx + ux * reach * q0, cy + uy * reach * q0, cx + ux * reach, cy + uy * reach, (i % 2 ? 2 : 3) * (sz > 1.2 ? 1.3 : 1) * (1 - k * 0.5), v.col, c2);
      }
      // the heart of it: a star of four points, white on its own colour, there for an instant and drawing in as it goes
      if (k < 0.6) {
        const q = k / 0.6, fat = Math.max(1, Math.round(sz * 3.2 * (1 - q * 0.75))), arm = Math.round(sz * (7 + 3 * Math.min(1, k * 6)) * (1 - q * 0.45));
        star(cx, cy, arm + 1, fat + 1, c2); star(cx, cy, arm, fat, '#ffffff');
      }
    } else if (v.k === 'ward') {               // a blow met on a guard held up: a bow of light standing before him, its back to him and its belly to the blow, that opens outward and is gone; and a second inside it, a moment after
      const sz = v.size || 1, cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 22;
      for (let ring = 0; ring < 2; ring++) {
        const kk = clamp(ring ? (k - 0.22) / 0.78 : k, 0, 1); if (ring && k < 0.22) continue;
        const e = 1 - (1 - kk) * (1 - kk), H = Math.round(sz * (9 + 8 * e)), bulge = sz * (4 + 5 * e), fat = Math.max(1, (ring ? 3 : 6) * (1 - kk));
        for (let yy = -H; yy <= H; yy++) {
          const q = yy / H, m = 1 - q * q, w = Math.max(1, Math.round(fat * m + 0.3)), xo = Math.round(cx + v.dir * (bulge * m + 6 * e - (ring ? 3 : 0)));
          ctx.globalAlpha = (1 - kk) * (0.3 + 0.7 * m); ctx.fillStyle = !ring && m > 0.75 && kk < 0.55 ? '#ffffff' : v.col;
          ctx.fillRect(v.dir > 0 ? xo - w : xo, cy + yy, w, 1);
        }
      }
    } else if (v.k === 'maul') {               // a beast's blow, in the air in front of it where it landed: the rake of a lion's claws or a bear's, three of them side by side; a wolf's jaws shutting; a boar's tusk coming up
      const A = BEAST_ART[v.kind] || BEAST_ART.wolf, cx = Math.round(v.x * 2) + v.dir * (beastFore(A) + 9), gy = Math.round(v.y * 2);
      if (v.kind === 'wolf') {
        const shut = Math.min(1, k / 0.3), gap = Math.round(7 * (1 - shut * shut)), cy = gy - 13; ctx.globalAlpha = Math.min(1, a * 1.8);
        for (let i = -1; i <= 1; i++) for (let s = -1; s <= 1; s += 2) {      // three teeth above and three below, each a point
          const tx = cx + i * 4 + (s > 0 ? 1 : -1), ty = cy + s * (gap + 1);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(tx - 1, ty + (s > 0 ? 1 : -2), 3, 2); ctx.fillRect(tx, ty + (s > 0 ? -1 : 0), 1, 2); ctx.fillStyle = '#b3261c'; ctx.fillRect(tx - 1, ty + (s > 0 ? 3 : -3), 3, 1);
        }
        if (shut >= 1 && k < 0.6) star(cx, cy, 5, 1, '#ffffff');      // and the snap of them meeting
      } else if (v.kind === 'boar') {             // (the tusk itself, going up: a short curve of ivory that climbs from its snout and is gone at the top)
        const p = Math.min(1, k / 0.45), n = Math.round(15 * p), i0 = Math.max(0, n - 7); ctx.globalAlpha = k < 0.45 ? 1 : Math.max(0, 1 - (k - 0.45) / 0.3);
        for (let i = i0; i < n; i++) { const q = i / 14, w = 1 + Math.round(2 * (i - i0) / Math.max(1, n - 1 - i0)), px = cx - v.dir * 6 + v.dir * Math.round(8 * Math.sin(q * 1.5)), py = gy - 4 - Math.round(q * 14); ctx.fillStyle = i > n - 3 ? '#ffffff' : '#f2ecd8'; ctx.fillRect(px - (w >> 1), py - (w >> 1), w, w); }
      } else {                                    // (white while the claws are going through, and red where they have been)
        const p = Math.min(1, k / 0.3), n = Math.round(13 * p), cy = gy - 27; ctx.globalAlpha = Math.min(1, a * 1.7);
        for (let j = -1; j <= 1; j++) for (let i = 0; i < n; i++) {
          const w = Math.sin((i + 0.5) / 13 * Math.PI) > 0.62 ? 2 : 1, px = cx + v.dir * (j * 5 - 5 + Math.round(i * 0.7)), py = cy + j * 2 + i + Math.abs(j);
          ctx.fillStyle = p < 1 ? (i > n - 4 ? '#ffffff' : '#fff0e4') : w > 1 ? '#ffb4a2' : '#e8584a'; ctx.fillRect(px - (w >> 1), py, w, 1);
        }
      }
    } else if (v.k === 'jab') {                // a thrust: a line of light along the shaft, and a point at the end of it
      // (up: how high off the sand; x0: how far forward of his feet it begins; slope: how much it drops for each pixel it goes, a spear from over the shoulder coming down as it goes in)
      const len = Math.min(34, (v.len || 16) * 1.5) * Math.min(1, k * 4 + 0.3), x0 = v.x * 2 + v.dir * (v.x0 || 9), y0 = v.y * 2 - (v.up || 25), sl = v.slope || 0; ctx.globalAlpha = a * 0.9;
      for (let i = 0; i < len; i += 4) { const w = Math.min(4, len - i), y = y0 + Math.round((i + 2) * sl); R(v.dir > 0 ? x0 + i : x0 - i - w, y, w, 1, '#efe8d2'); if (i >= len * 0.4) R(v.dir > 0 ? x0 + i : x0 - i - w, y + 1, w, 1, '#ffffff'); }
      R(v.dir > 0 ? x0 + len - 2 : x0 - len - 1, y0 + Math.round(len * sl) - 1, 3, 3, '#ffffff');
    } else if (v.k === 'puff') {               // dust thrown up and hanging: a man has gone down in it, or been driven through it
      // (each of them round: a square with its corners off)
      const n = v.n || 5, D = fightDust(B, v.x * 2, v.y * 2), thick = clamp(D.a, 0.4, 1); for (let i = 0; i < n; i++) { const an = i / n * 6.283 + (v.seed || 0), d = (v.r || 9) * (0.35 + 0.65 * (1 - (1 - k) * (1 - k))), sz = Math.max(2, Math.round((6 - (i % 3)) * (1 - k * 0.5))); ctx.globalAlpha = a * 0.5 * thick;
        const px = Math.round(v.x * 2 + Math.cos(an) * d * 2 - sz / 2), py = Math.round(v.y * 2 - 1 + Math.sin(an) * d * 0.55 - k * (5 + (i % 3) * 3) - sz / 2); ctx.fillStyle = i % 2 ? D.lite : D.mid;
        if (sz < 3) ctx.fillRect(px, py, sz, sz); else { ctx.fillRect(px + 1, py, sz - 2, 1); ctx.fillRect(px, py + 1, sz, sz - 2); ctx.fillRect(px + 1, py + sz - 1, sz - 2, 1); } }
    } else if (v.k === 'motes' && v.f && !out(v.f)) {      // sparks rising round him
      for (let i = 0; i < 9; i++) { const up = (k * 46 + i * 11) % 44; ctx.globalAlpha = a * (1 - up / 50); R(v.f.x * 2 + Math.sin(i * 2.4 + k * 3) * 11, v.f.y * 2 - 4 - up, 2, 2, v.col); }
    } else if (v.k === 'flash') {              // the sand lights for an instant under a great blow
      ctx.globalAlpha = a * 0.5; for (let i = 0; i < 4; i++) R(v.x * 2 - 22 + i * 3, v.y * 2 - 3 + i, 44 - i * 6, 2, v.col);
    } else if (v.k === 'burst') {              // a telling blow: light thrown out in rays from where it landed
      const sz = v.size || 1, e = 1 - (1 - k) * (1 - k), len = sz * (11 + e * 25), cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 22; ctx.globalAlpha = Math.min(1, a * 1.6);
      // (eight of them, long and short by turns, each a line that leaves the middle as it goes and ends in a white point)
      for (let i = 0; i < 8; i++) { const an = i / 8 * 6.283 + 0.4, reach = len * (i % 2 ? 0.72 : 1), q0 = 0.3 + e * 0.45, ux = Math.cos(an), uy = Math.sin(an) * 0.8; streak(cx + ux * reach * q0, cy + uy * reach * q0, cx + ux * reach, cy + uy * reach, (i % 2 ? 2 : 3) * (1 - k * 0.4), v.col, '#ffffff'); }
      if (k < 0.35) { const q = k / 0.35; star(cx, cy, Math.round(sz * 6 * (1 - q * 0.4)), Math.max(1, Math.round(sz * 2.5 * (1 - q * 0.6))), '#ffffff'); }
    } else if (v.k === 'spray') {              // an opened vein: blood thrown the way the blade was going, and falling
      ctx.globalAlpha = a;
      for (let i = 0; i < 11; i++) { const an = -0.95 + i * 0.19, sp = 14 + (i * 7) % 13; R(v.x * 2 + v.dir * Math.cos(an) * sp * k * 1.7, v.y * 2 - 22 + Math.sin(an) * sp * k + k * k * 28, i % 3 ? 2 : 3, 2, i % 2 ? '#c22a1e' : '#e8584a'); }
    } else if (v.k === 'pierce') {             // through armour: a lance of light that goes in one side and out the other
      const len = 50 * Math.min(1, k * 3.2), x0 = v.dir > 0 ? v.x * 2 - 14 : v.x * 2 + 14 - len; ctx.globalAlpha = a;
      R(x0, v.y * 2 - 23, len, 2, '#ffffff'); R(x0 + (v.dir > 0 ? 0 : len * 0.3), v.y * 2 - 24, len * 0.7, 1, v.col); R(x0 + (v.dir > 0 ? 0 : len * 0.3), v.y * 2 - 21, len * 0.7, 1, v.col);
      R(v.dir > 0 ? x0 + len - 3 : x0 - 1, v.y * 2 - 25, 4, 6, '#ffffff');
    } else if (v.k === 'shards') {             // a guard broken: chips of it flying
      ctx.globalAlpha = a;
      for (let i = 0; i < 8; i++) { const an = i * 0.85 + 1, d = k * 19; R(v.x * 2 + Math.cos(an) * d * 1.3, v.y * 2 - 22 + Math.sin(an) * d + k * k * 15, i % 3 ? 3 : 2, 2, i % 2 ? '#b9c2cb' : '#8f979f'); }
    } else if (v.k === 'slashx') {             // the killing stroke: two cuts crossing, drawn in red
      // (each of them full in the middle and a point at either end, with a line of light down the heart of it and white where the blade is; the second on the heels of the first)
      ctx.globalAlpha = Math.min(1, a * 2.2); const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2) - 24;
      for (let j = 0; j < 2; j++) {
        const p = clamp((k - j * 0.1) * 5, 0, 1), n = Math.round(31 * p), sx = j ? -1 : 1;
        for (let i = 0; i < n; i++) {
          const w = Math.max(1, Math.round(3.4 * Math.sin(i / 30 * Math.PI))), px = cx + sx * (i - 15), py = cy - 15 + i, tip = p < 1 && i > n - 5;
          ctx.fillStyle = tip ? '#ffffff' : '#c22a1e'; ctx.fillRect(px - (w >> 1), py - (w >> 1), w, w);
          if (w > 2 && !tip) { ctx.fillStyle = '#ff8a78'; ctx.fillRect(px, py, 1, 1); }
        }
      }
    } else if (v.k === 'legcut') {             // low, across the back of the knee
      ctx.globalAlpha = a; const w = 24 * Math.min(1, k * 3); R(v.x * 2 - 12, v.y * 2 - 9, w, 2, '#ffffff'); R(v.x * 2 - 12, v.y * 2 - 7, w * 0.8, 1, '#c22a1e'); R(v.x * 2 - 2, v.y * 2 - 6 + k * 8, 2, 2, '#c22a1e');
    } else if (v.k === 'mark' && v.f && !out(v.f)) {       // he is open: a mark closes on him
      const sz = 18 - 9 * Math.min(1, k * 2.5), cx = v.f.x * 2, cy = v.f.y * 2 - 22; ctx.globalAlpha = Math.min(1, a * 1.6);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { R(cx + sx * sz + (sx > 0 ? -6 : 0), cy + sy * sz + (sy > 0 ? -1 : 0), 8, 2, v.col); R(cx + sx * sz + (sx > 0 ? 0 : 0), cy + sy * sz + (sy > 0 ? -6 : 0), 2, 8, v.col); }
      R(cx - 1, cy - 1, 3, 3, '#ffffff');
    } else if (v.k === 'drip' && v.f && !out(v.f)) {       // his arm fails him: strength running out of it
      ctx.globalAlpha = a;
      for (let i = 0; i < 3; i++) { const d = (k * 34 + i * 9) % 24, px = v.f.x * 2 - 8 + i * 8, py = v.f.y * 2 - 42 + d; R(px, py, 1, 5, v.col); R(px - 1, py + 4, 3, 1, v.col); R(px, py + 5, 1, 1, v.col); }
    } else if (v.k === 'plus' && v.f && !out(v.f)) {       // mending: green crosses going up
      for (let i = 0; i < 5; i++) { const up = (k * 42 + i * 13) % 38, px = v.f.x * 2 + Math.sin(i * 2.1) * 12, py = v.f.y * 2 - 8 - up; ctx.globalAlpha = a * (1 - up / 44); R(px - 1, py - 3, 2, 6, v.col); R(px - 3, py - 1, 6, 2, v.col); }
    } else if (v.k === 'shield' && v.f && !out(v.f)) {     // he sets his guard: a shield of light before him, and a gleam down it
      const cx = v.f.x * 2 + v.f.facing * 10, cy = v.f.y * 2 - 24;
      ctx.globalAlpha = a * 0.28; R(cx - 6, cy - 9, 12, 14, v.col);
      ctx.globalAlpha = a; R(cx - 7, cy - 10, 14, 1, v.col); R(cx - 7, cy - 10, 1, 15, v.col); R(cx + 6, cy - 10, 1, 15, v.col);
      for (let q = 0; q < 7; q++) { R(cx - 7 + q, cy + 5 + q, 1, 1, v.col); R(cx + 6 - q, cy + 5 + q, 1, 1, v.col); }
      R(cx - 4, cy - 8 + Math.round(k * 14), 8, 1, '#ffffff');
    } else if (v.k === 'wind' && v.f && !out(v.f)) {       // quickness: the air streaming off him
      for (let i = 0; i < 7; i++) { const off = (k * 64 + i * 17) % 42; ctx.globalAlpha = a * 0.75 * (1 - off / 46); R(v.f.x * 2 - v.f.facing * (6 + off) - 5, v.f.y * 2 - 6 - i * 6, 11, 1, v.col); }
    } else if (v.k === 'flame' && v.f && !out(v.f)) {      // fury: fire coming up round his feet, in tongues that lean and leap, tall as it catches and dying down
      const fx = Math.round(v.f.x * 2), fy = Math.round(v.f.y * 2), tc = B.clock;
      for (let i = 0; i < 9; i++) {
        const fl = Math.sin(tc * 17 + i * 2.3), h = Math.round((6 + (i * 5) % 7 + fl * 2.5) * Math.sin(Math.min(1, k * 5) * 1.5708) * (1 - k * k));
        ctx.globalAlpha = Math.min(1, a * 2.2); flameAt(ctx, fx - 14 + Math.round(i * 3.5), fy - (i % 3 === 1 ? 0 : 1), h, Math.sin(tc * 9 + i * 1.7));
        const up = (k * 60 + i * 13) % 30; ctx.globalAlpha = Math.min(1, a * 1.6) * (1 - up / 30); R(fx - 13 + ((i * 7) % 27), fy - 8 - up, 1, 1, i % 2 ? '#ffe27a' : '#f5a02a');      // and sparks going up from it
      }
    } else if (v.k === 'cracks') {             // a blow that takes in everyone near: the sand splits outward from it
      const len = (v.r || 20) * 2 * Math.min(1, k * 2.6), D = fightDust(B, v.x * 2, v.y * 2), chip = D === DUST_SAND ? '#e2cf9c' : D.lite; ctx.globalAlpha = a * 0.85;
      for (let i = 0; i < 7; i++) { const an = i * 0.9 + 0.3; for (let q = 4; q < len; q += 3) R(v.x * 2 + Math.cos(an) * q + Math.sin(q * 1.3 + i) * 1.5, v.y * 2 + Math.sin(an) * q * 0.45, 2, 1, '#4a3320'); R(v.x * 2 + Math.cos(an) * len - 2, v.y * 2 + Math.sin(an) * len * 0.45 - k * 9, 4, 3, chip); }
    } else if (v.k === 'netdown') {            // a net that missed: it comes down open on the sand and lies there, a round of mesh with its weights at the rim, until it is hauled in
      const cx = Math.round(v.x * 2), cy = Math.round(v.y * 2), rx = Math.round(4 + 7 * Math.min(1, k * 14)), ry = Math.max(1, Math.round(rx * 0.36));
      ctx.globalAlpha = Math.min(1, a * 3.5);
      for (let yy = -ry; yy <= ry; yy++) {
        const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry + 0.5))));
        for (let xx = -hw; xx <= hw; xx++) { const rim = Math.abs(xx) >= hw - (Math.abs(yy) === ry ? 9 : 0), s = (xx + yy * 2 + 80) % 4 === 0, t = (xx - yy * 2 + 80) % 4 === 0; if (!rim && !s && !t) continue; ctx.fillStyle = rim ? NET_RIM : s && t ? NET_KNOT : NET_CORD; ctx.fillRect(cx + xx, cy + yy, 1, 1); }
      }
      ctx.fillStyle = NET_LEAD; for (let i = 0; i < 4; i++) { const an = 0.5 + i * 1.5708; ctx.fillRect(Math.round(cx + Math.cos(an) * (rx + 1)) - 1, Math.round(cy + Math.sin(an) * (ry + 1)), 2, 1); }
    } else if (v.k === 'speed') {              // a rush: lines of speed along the way he came
      for (let i = 0; i < 6; i++) { const q = (k * 1.5 + i * 0.17) % 1, px = v.x + (v.x2 - v.x) * q, py = v.y + (v.y2 - v.y) * q; ctx.globalAlpha = a * 0.8; R(px * 2 - 9, py * 2 - 8 - i * 6, 18, 1, '#fff0c0'); }
    }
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
// What shows on a man for as long as it lasts: the glow of a buff, stars round a stunned head, the sag of a weakened arm.
function drawAuras(ctx, B, T) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  for (const f of B.fighters) {
    if (out(f)) continue;
    const x = f.x * 2, y = f.y * 2, top = y - f.tall - 6;
    if (f.buff) {
      const b = f.buff, col = b.dmg > 0 && !(b.dr > 0) && !b.block ? '#ff8a5a' : b.dr > 0 || b.block ? '#8fc0ff' : '#ffe27a';
      ctx.globalAlpha = 0.75 * Math.min(1, b.t);
      for (let i = 0; i < 6; i++) { const an = T * 3.2 + i * 1.047; R(x + Math.cos(an) * 13, y - 3 + Math.sin(an) * 4 - (i % 2) * 2, 2, 2, col); }
      for (let i = 0; i < 3; i++) { const up = (T * 26 + i * 15) % 40; R(x - 9 + i * 9, y - 6 - up, 1, 3, col); }
    }
    if (f.buff) {                               // and by its kind: a brow of light over a guard, flame at the feet of a fury
      const b = f.buff, al = 0.6 * Math.min(1, b.t);
      if (b.dr > 0 || b.block) { ctx.globalAlpha = al; for (let i = 0; i <= 10; i++) R(x - 14 + i * 2.8, top + 4 - Math.sin(i / 10 * Math.PI) * 6, 3, 2, i % 5 === 2 ? '#ffffff' : '#8fc0ff'); }
      else if (b.dmg > 0) { ctx.globalAlpha = Math.min(1, al * 1.4); for (let i = 0; i < 5; i++) flameAt(ctx, Math.round(x) - 11 + i * 5 + (i & 1), Math.round(y) - (i === 2 ? 0 : 1), Math.round(4 + (i * 3) % 3 + Math.sin(T * 15 + i * 2.1) * 1.6), Math.sin(T * 8 + i * 1.9)); }
      else if (b.haste || b.dodge) { ctx.globalAlpha = al * 0.8; for (let i = 0; i < 3; i++) { const off = (T * 40 + i * 13) % 22; R(x - f.facing * (8 + off) - 4, y - 10 - i * 9, 8, 1, '#fff6c0'); } }
    }
    if (f.bleed > 0) { ctx.globalAlpha = 0.95; const d = (T * 30 + f.x * 3) % 20; R(x - 3, y - 20 + d, 2, 3, '#c22a1e'); R(x + 4, y - 26 + ((d + 9) % 20), 1, 2, '#e8584a'); if (d > 17) R(x - 4, y - 1, 4, 1, '#8e1b14'); }      // bleeding: it runs off him and spots the sand
    if (f.open > 0) {                           // open to every blow: the mark stays on him
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(T * 9); const sz = 11, cy = y - 22;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { R(x + sx * sz + (sx > 0 ? -4 : 0), cy + sy * sz + (sy > 0 ? -1 : 0), 6, 2, '#ff6a3a'); R(x + sx * sz, cy + sy * sz + (sy > 0 ? -4 : 0), 2, 6, '#ff6a3a'); }
    }
    if (f.stun > 0.35) { ctx.globalAlpha = 1; for (let i = 0; i < 3; i++) { const an = T * 7 + i * 2.094; R(x + Math.cos(an) * 8, top + Math.sin(an) * 2.5, 2, 2, i ? '#ffe27a' : '#ffffff'); } }
    if (f.weakT > 0) { ctx.globalAlpha = 0.8; for (let i = 0; i < 2; i++) { const d = (T * 14 + i * 7) % 12; R(x - 12 + i * 22, y - 30 + d, 3, 1, '#a39a88'); R(x - 11 + i * 22, y - 29 + d, 1, 1, '#a39a88'); } }
    if (f.charge >= 100) { ctx.globalAlpha = 0.5 + 0.4 * Math.sin(T * 10); R(x - 10, y + 2, 20, 1, '#ffd24a'); R(x - 7, y + 4, 14, 1, '#ffd24a'); }
  }
  ctx.globalAlpha = 1;
}

function drawBattle(ctx, B) {
  const T = B.clock;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1a1210'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const K = ctx.canvas.width / 1280;          // how many canvas pixels to one of the arena's own (see fitScenes in main.js)
  const shx = B.shake > 0.2 ? Math.round(rand(-1, 1) * B.shake) * SCALE : 0;
  const shy = B.shake > 0.2 ? Math.round(rand(-1, 1) * B.shake * 0.6) * SCALE : 0;

  // The camera. While they fight it follows them: it frames the men still standing, coming closer when they are
  // bunched and drawing back when they spread, in a few fixed steps so that the picture is not forever creeping. It
  // closes on the man the fight has stopped for, hard on the blow that ends it, gives a little at a heavy blow, and
  // stands back for the verdict and the reckoning.
  const cam = B.cam || (B.cam = { z: 1, x: 214, y: 120, lv: 1, t: performance.now() });
  const now = performance.now(), cdt = Math.min(0.1, (now - cam.t) / 1000);
  cam.t = now;
  // (answering: an ability is coming at the player's man, and the moment is being held for him. The picture does not
  // move for it: a man with his hands in the fight needs to know where he is.)
  const answering = B.answer && B.answer.t === B.me && !out(B.answer.t) && !out(B.answer.f) ? B.answer : null, finish = B.over && B.finish && B.outro < 0.55;
  let want = finish ? 1.5 : 1, slow = false;
  const focus = finish ? B.finish : null, kz = B.kill, near = B.intro <= 0 && !B.over && !B.planning ? B.moment || B.momentWas : null;
  if (kz) { want = 1.7; cam.tx = (kz.by ? (kz.f.x + kz.by.x) / 2 : kz.f.x) * 2; cam.ty = (kz.by ? (kz.f.y + kz.by.y) / 2 : kz.f.y) * 2 - 16; cam.lv = 1; }      // the slain and the slayer, close, the moment before
  else if (focus) { cam.tx = focus.x * 2; cam.ty = focus.y * 2 - 16; cam.lv = 1; }
  else if (near) { const a = near.blows[0].f, d = near.d; want = near.mine ? MOMENT_ZOOM : Math.max(cam.lv, MOMENT_ZOOM_OWN); cam.tx = a.x + d.x; cam.ty = a.y + d.y - 16; }      // a blow held for its answer (the moment): the two men, close
  else if (B.planning && B.intro <= 0 && !B.over) {      // the plan is being made: the whole sand, stood back, and lifted until the nearest man stands clear of the choices
    let y1 = 0; for (const f of B.fighters) if (!out(f)) y1 = Math.max(y1, f.y * 2);
    cam.lv = 1; cam.tx = 214; cam.ty = y1 - ((720 - (B.under || 0)) / 2 - 18) / FINE;
  }
  else if (B.intro <= 0 && !B.over) {
    const live = B.fighters.filter(f => !out(f));
    if (live.length) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const f of live) { x0 = Math.min(x0, f.x * 2); x1 = Math.max(x1, f.x * 2); y0 = Math.min(y0, f.y * 2); y1 = Math.max(y1, f.y * 2); }
      const fit = Math.min(428 / (x1 - x0 + 170), 240 / (y1 - y0 + 124));
      let best = 1; for (const l of [1, 1.12, 1.25]) if (fit >= l * (l > cam.lv ? 1.08 : 1)) best = l;      // it takes a little more room to go closer than to stay close
      cam.lv = best; want = best; slow = true;
      cam.tx = (x0 + x1) / 2; cam.ty = (y0 + y1) / 2 - 24;
    }
  } else cam.lv = 1;
  if (cam.z === 1 && cam.tx != null) { cam.x = cam.tx; cam.y = cam.ty; }
  const ck = 1 - Math.pow(kz ? 0.0006 : near && !focus ? 0.00002 : slow ? 0.1 : 0.004, cdt);
  cam.z += (want - cam.z) * ck; if (Math.abs(cam.z - want) < 0.004) cam.z = want;
  if (cam.tx != null) { cam.x += (cam.tx - cam.x) * ck; cam.y += (cam.ty - cam.y) * ck; }
  const cz = cam.z + (finish ? 0 : Math.min(0.05, B.flashT * 0.45)), CW = 1280, CH = 720;      // and it starts forward at a heavy blow
  // While the fight waits on a choice (the plans before it, or whom to fight as next), the choices lie across the foot
  // of the picture. The view is lifted by as much of the picture as they cover, so that every man stands clear above
  // them, even one at the near edge of the sand; and it comes down again as they are put away.
  let under = 0;
  if ((B.take || (B.planning && B.intro <= 0 && !B.over)) && typeof document !== 'undefined') { const pk = document.getElementById('arenaPick'), cr = ctx.canvas.getBoundingClientRect(); if (pk && !pk.hidden && cr.height) under = clamp((cr.bottom - pk.getBoundingClientRect().top) / cr.height, 0, 0.6) * CH; }
  B.under = (B.under || 0) + (under - (B.under || 0)) * (1 - Math.pow(0.002, cdt)); if (B.under < 0.5 && !under) B.under = 0;
  const uu = B.under;
  const cox = cz === 1 ? 0 : clamp(CW / 2 - cam.x * FINE * cz, CW - 428 * FINE * cz, 0), coy = cz === 1 && !uu ? 0 : clamp((CH - uu) / 2 - cam.y * FINE * cz, CH - 240 * FINE * cz - uu, 0);
  B.view = { z: cz, ox: cox, oy: coy };       // for whatever needs to find a man on the screen, or the mouse on the sand
  const view = unit => ctx.setTransform(unit * cz * K, 0, 0, unit * cz * K, (cox + shx) * K, (coy + shy) * K);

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
  const lit = dusk ? 1 : hr ? clamp((hr.night - 0.45) / 0.4, 0, 1) : 0;      // the torches: lit for a bout to the death, and for any that is fought after dark; they come up as the light goes
  if (hr && B._rim) {      // the sky over the rim: blue, or red at either end of the day, or grey, or dark with a few stars
    const grey = mixHex('#8d98a3', '#1a2030', hr.night);
    for (let y = 0; y < 10; y += 2) { ctx.fillStyle = mixHex(mixHex(hr.bands[0], hr.bands[1], y / 8), grey, hrOv * 0.8); ctx.fillRect(0, y, 428, 2); }
    const st = clamp((hr.night - 0.5) * 2, 0, 1) * (1 - hrOv);
    if (st > 0.05) for (let q = 0; q < 16; q++) { ctx.fillStyle = `rgba(240,240,255,${(st * (0.45 + 0.45 * wildHash(q, 3, 1671)) * (Math.sin(T * (1.1 + q % 3) + q * 2.4) > -0.8 ? 1 : 0.4)).toFixed(3)})`; ctx.fillRect(Math.floor(wildHash(q, 1, 1671) * 428), Math.floor(wildHash(q, 2, 1671) * 8), 1, 1); }
    ctx.drawImage(B._rim, 0, 0);
  }
  // A bout to the death keeps its own light, but not its own weather: it rains or snows on it as on anything else
  // that day (wxF: the weather, for every kind of fight), and under cloud the red goes out of its evening sky.
  const wxF = typeof yardWeather === 'function' && typeof sceneClock === 'function' ? yardWeather(sceneClock()) : null, duskOv = dusk && wxF ? Math.min(1, wxF.over || 0) : 0;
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
  const lying = typeof yardWeather === 'function' && typeof sceneClock === 'function' ? Math.min(1, (yardWeather(sceneClock()).white || 0) * 1.5) : 0;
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
    showWet(ctx, B, T, wxF, { sky: mixHex(up[0], mixHex('#8d98a3', '#1a2030', up[1]), over * 0.8), night: up[1], lit, lying });
  }
  showBack(ctx, B, T);        // the crowd, the editor, banners, blood and litter on the sand, heat haze (show.js)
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
    if (B.wild === 'camp') fire(214, 90, 120, 0.5);
    return la < 0.04 && ra < 0.04 && ta < 0.04 ? null : { la, lc, ra, rc, ta, tc };
  };
  const flat = f => f.down && f.fallT <= 0;
  drawVfx(ctx, B, true);
  // The man the player is fighting as stands in a ring of gold: dark where he has no step aside in him yet, and
  // filling round as it comes back. A heavy blow being gathered closes a white
  // arc outside it; and while he has no shove in him, a short dark arc under him fills as that comes back.
  const me = B.me && !out(B.me) && B.intro <= 0 && !B.over ? B.me : null;
  if (me) {
    const mx = Math.round(me.x * 2), my = Math.round(me.y * 2) + 1, k = me.sideCd > 0 && me.sideOf ? clamp(1 - me.sideCd / me.sideOf, 0, 1) : 1;
    // (the moment his step is back, the ring flares and a second goes out from it)
    if (k < 1) me.ringT = undefined; else if (me.ringT === undefined && me.sideOf) me.ringT = T;
    const fl = me.ringT !== undefined ? clamp((T - me.ringT) / 0.45, 0, 1) : 1;
    if (fl < 1) { ctx.lineWidth = 2 * (1 - fl) + 0.5; ctx.strokeStyle = `rgba(255,240,170,${(0.9 * (1 - fl)).toFixed(2)})`; ctx.beginPath(); ctx.ellipse(mx, my, 14 + 9 * fl, 5 + 3.2 * fl, 0, 0, 7); ctx.stroke(); }
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,12,6,.5)'; ctx.beginPath(); ctx.ellipse(mx, my, 14, 5, 0, 0, 7); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = k < 1 ? 'rgba(255,210,74,.9)' : `rgba(255,210,74,${(0.75 + 0.2 * Math.sin(T * 5)).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(mx, my, 14, 5, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
    if (me.heft > 0.08) { ctx.lineWidth = me.heft >= 1 ? 2.5 : 1.5; ctx.strokeStyle = me.heft >= 1 ? '#ffffff' : 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(mx, my, 20, 8, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * me.heft); ctx.stroke(); }
    if (me.shoveCd > 0 && me.shoveOf) { const q = clamp(1 - me.shoveCd / me.shoveOf, 0, 1), a0 = Math.PI * 0.25, a1 = Math.PI * 0.75;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,12,6,.6)'; ctx.beginPath(); ctx.ellipse(mx, my + 4, 14, 5, 0, a0, a1); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,233,160,.9)'; ctx.beginPath(); ctx.ellipse(mx, my + 4, 14, 5, 0, a1 - (a1 - a0) * q, a1); ctx.stroke(); }
  }
  const sorted = B.fighters.slice().sort((a, b) => (flat(a) === flat(b) ? a.y - b.y : flat(a) ? -1 : 1));
  // What each man is doing, for the pose he is drawn in (sprPose): flags. And the men themselves, each in the pose
  // he has been carried to since the last frame (fightPoses): spr. (dark: for the pose alone, without the light on him.)
  const fighting = B.intro <= 0 && !B.over;
  const flags = (f, dark) => {
    const an = f.an, falling = f.fallT > FALL_LIE, wp = f.t0 ? clamp(1 - f.t / f.t0, 0, 1) : 1, t = f.target, ps = f.pose;
    const off = t && !out(t) && !out(f) ? Math.hypot(t.x - f.x, t.y - f.y) : 1e9;      // how far off his man is
    return {
      x: f.x * 2, y: f.y * 2, facing: f.facing, g: f.g, team: f.team, col: B.col[f.team], colD: B.colD[f.team], fine: FINE,
      moving: f.moving, walk: f.walk, clock: T + (an ? an.t0 : f.walk), atkAnim: f.atkAnim,
      ph: an ? an.ph : undefined, amp: an ? an.amp : undefined, beta: an ? an.beta : undefined, back: an ? an.back : false,      // (his stride, as fightPoses has counted it)
      windup: f.state === 'windup', windP: wp, swing: f.swingN | 0, swingK: f.swingK,
      atkU: f.g.beast ? undefined : clamp(f.atkAge / (f.atkRec || 0.4), 0, 1), feint: f.feintT > 0 ? 1 - f.feintT / (f.feint0 || 1) : 0,
      engaged: fighting && off < f.reach * 2 + 12 ? 1 : 0,      // (standing to a man, and not far off him)
      // (gath: ready and waiting a few paces from his man, he has gathered, and is seen to have: gathered. Not where his
      // blow will be at the man the player fights as, since that one is made from the beginning.)
      gath: fighting && !f.g.beast && f.state === 'ready' && f.cd <= 0 && !(f.stun > 0) && (f === B.me ? !(f.sideT > 0) : t !== B.me) ? clamp(-f.cd / (f.atkTime * GATHER), 0, 1) * clamp(1 - (off - f.reach * 1.3) / 10, 0, 1) : 0,
      abil: ps ? { k: ps.k, u: clamp(1 - ps.t / ps.dur, 0, 1), dur: ps.dur, n: ps.n, dir: ps.gx ? clamp(-ps.gx * f.facing, -1, 1) : 0 } : null,
      recoil: clamp(-f.kx * f.facing / 40, -1, 1), shadow, light: dark ? null : lightOn(f),      // (thrown back he rocks back; carried forward, after his own blow or by one from behind, he goes with it)
      hit: f.hitT > 0 ? f.hitT / HIT_TIME : 0, hitD: f.hitD, hitW: f.hitW,
      slip: f.slipT > 0 ? f.slipT / SLIP_TIME * (f.slipD * f.facing > 0 ? -1 : 1) : 0, duck: f.slipT > 0 && !f.slipD, dazed: f.reel > 0 || f.stun > 0.3,
      guard: f.guard, guarding: domeUp(B, f), beat: f.beatT > 0 ? f.beatT / f.beat0 : 0,
      // (falling: his knees going and himself after them; then, for the last of it, flat and not yet still)
      flash: f.flash, down: f.down, falling, fallP: falling ? clamp(1 - (f.fallT - FALL_LIE) / ((f.fall0 || FALL_TIME) - FALL_LIE), 0, 1) : undefined, settle: f.down && !falling && f.fallT > 0 ? f.fallT / FALL_LIE : 0,
      yielded: f.yielded, snare: f.snare, slash: f.slash,
      // (quick: his pose is itself on its way through something fast, and he is to be in it now and not presently)
      quick: !falling && ((f.state === 'windup' && wp > 0.66) || f.atkAge < 0.12 || f.flash > 0 || f.snapT > 0 || f.beatT > f.beat0 * 0.8 || f.guard > GUARD_JOLT - 0.1 || !!ps || f.slipT > SLIP_TIME * 0.8),
      cheer: (B.over && !out(f) && f.team === B.winner && B.slowmo <= 0) || f.flourish > 0 ? T + f.walk : 0,
      noHelm: f.noHelm, hurt: f.hp < f.maxHp * 0.3 ? 3 : f.hp < f.maxHp * 0.55 ? 2 : f.hp < f.maxHp * 0.8 ? 1 : 0,
      hamstrung: f.hamstrung, armWound: f.armWound, shieldDmg: f.shieldHits >= 9 ? 2 : f.shieldHits >= 4 ? 1 : 0,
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
            drawSprite(ctx, o);
          }
          ctx.restore();
        }
      }
    }
  }
  for (const f of sorted) {
    const o = spr(f); drawFighter(ctx, f, o);
    if (!cold || f.down || f.fallT > 0) continue;
    const P = poseOf(f), x = o.x + (P ? P.ox : 0), y = o.y + (P ? P.oy - P.lift : 0), d = o.facing * (P ? P.flip : 1), a = f.g.beast ? BEAST_ART[f.g.cls] : null;
    const rate = o.hurt >= 2 ? 0.85 : f.moving || f.atkAnim > 0 || o.windup ? 0.6 : 0.38;
    if (a) sceneBreath(ctx, x + d * (beastFore(a) + 1), y - a.lh - a.bh + a.hy + a.hh - 2, d, f.g.id * 37 + 11, rate, T);
    else { const q = o.pose; sceneBreath(ctx, x + d * (5 + (q ? q.px + q.lean * 1.1 + q.hx : 0)), y - 30 + (q ? q.py + q.bob + q.hy : f.yielded ? 8 : 0), d, f.g.id * 37 + 11, rate, T); }      // (his mouth: thirty pixels up as he stands, and wherever his pose has taken it)
  }
  drawVfx(ctx, B, false);
  drawAuras(ctx, B, T);
  if (answering || B.take) {                  // the moment is held: the sand dims, and whoever it is held for stands out
    ctx.fillStyle = B.take ? 'rgba(8,5,2,.38)' : 'rgba(8,5,2,.45)'; ctx.fillRect(0, 0, 428, 240 + (uu > 0 ? Math.ceil(uu / (FINE * cz)) + 2 : 0));
    for (const f of answering ? [answering.f, answering.t] : myMen(B)) {      // the man with the ability and the man it is meant for; or the men the player may fight on as
      if (!answering || f !== answering.f) { ctx.strokeStyle = `rgba(255,210,74,${(0.6 + 0.3 * Math.sin(now / 160)).toFixed(2)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(f.x * 2, f.y * 2 + 1, 15, 5, 0, 0, 7); ctx.stroke(); }
      drawSprite(ctx, { ...spr(f), flash: 0 });
    }
  }
  // What is in the air: blood, dust, sparks off a shield. A drop of blood that is going fast is drawn out behind itself, darker, the way it came.
  for (const p of B.parts) {
    const z = p.s || 2, px = Math.round(p.x * 2), py = Math.round((p.y - p.h) * 2);
    if (!p.spark && !p.drip) { const ax = p.vx > 9 ? -1 : p.vx < -9 ? 1 : 0, ay = p.vh > 14 ? 1 : p.vh < -14 ? -1 : 0, tz = Math.max(1, z - 1); if (ax || ay) { ctx.fillStyle = '#7a1a12'; ctx.fillRect(ax < 0 ? px - tz : ax > 0 ? px + z : px, ay < 0 ? py - tz : ay > 0 ? py + z : py, tz, tz); } }
    ctx.fillStyle = p.col; ctx.fillRect(px, py, z, z);
    if (z === 3) { ctx.fillStyle = '#e8584a'; ctx.fillRect(px, py, 1, 1); }
  }
  drawNets(ctx, B);           // and a net, thrown
  showFront(ctx, B, T);       // dust, things thrown from the stands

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
  for (const x of B.wild ? [] : ARENA_TORCHES) {      // the torches (lit: how far they are alight)
    const fl = Math.sin(T * 13 + x) > 0 ? 1 : 0;
    if (lit > 0) {                    // lit: a flame, a halo, and a pool of light on the sand below
      ctx.globalCompositeOperation = 'lighter';
      const k = (0.85 + Math.sin(T * 9 + x) * 0.15) * lit;
      const glow = torchGlow();
      ctx.globalAlpha = Math.min(1, k); ctx.drawImage(glow.halo, x + 1 - 40, 66 - 30); ctx.drawImage(glow.pool, x + 1 - 76, 86 - 1);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      const ln = typeof showWind === 'function' && showWind(B, x, 66, T) > 0.5 ? 1 : 0;      // (a gust has the top of the flame over)
      ctx.fillStyle = '#e2702a'; ctx.fillRect(x - 1 + ln, 63 - fl, 4, 3); ctx.fillRect(x - 1, 66 - fl, 4, 3 + fl); ctx.fillStyle = '#f5c04a'; ctx.fillRect(x + ln, 64 - fl, 2, 2); ctx.fillRect(x, 66 - fl, 2, 2); ctx.fillStyle = '#fff0b0'; ctx.fillRect(x, 66, 1, 2);
      if (typeof shadeHeat === 'function') shadeHeat(ctx, x + 1, 68, 10, 30, lit);      // (and the air over it swims: shade.js)
    } else { ctx.fillStyle = '#2a1c14'; ctx.fillRect(x - 1, 66, 4, 3); }
  }
  // And up in the stands, after dark, the lamps that some of them have brought (B.show.lamps): a point of flame
  // held up beside a face, and the little it lights; it goes up with him when he is on his feet.
  if (lit > 0 && !B.wild && B.show && B.show.lamps) {
    for (const p of B.show.lamps) {
      const lx = p.x + 5, ly = p.y - 9 - (p.stand > 0 ? 3 : 0), k = (0.8 + Math.sin(T * 8 + p.ph * 3) * 0.2) * lit * (dusk ? 0.7 : 1);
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
  if (B.flashT > 0) { ctx.fillStyle = `rgba(255,250,235,${Math.min(0.2, B.flashT * 1.8).toFixed(3)})`; ctx.fillRect(0, 0, 428, 240); }

  // And the graphics card goes over the place and the men in it, before anything is written over them (shade.js): the
  // hour is the one the fight is lit by, and a bout to the death is fought in the half dark of its own low sun.
  if (typeof sceneShade === 'function') {
    const sk = dusk ? null : B.wild && typeof provSky === 'function' && G && G.field ? provSky() : hr;
    shadeMood(dusk ? 0.5 : sk ? sk.night : 0, wxF ? wxF.over : 0, wxF ? wxF.rain : 0, wxF ? wxF.white : 0, typeof sceneSeason === 'function' ? sceneSeason() : 0, false);
    sceneShade(ctx.canvas, FINE * K);
  }

  // ---- interface layer: bars, floating text ----
  // bars, wound pips and names over each fighter (interface units; world positions are scaled by Z)
  view(SCALE);
  ctx.textAlign = 'center';
  ctx.font = 'bold 5px Consolas, monospace';
  hudLag(B);
  for (const f of B.fighters) {
    if (out(f) || B.intro > 0) continue;
    const fx = f.x * Z, x = Math.round(fx) - 7, y = Math.round(f.y * Z) - Math.round(f.tall * FINE / SCALE) - 4;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - 0.5, y - 0.25, 16, 5);
    ctx.fillStyle = HUD_EDGE; ctx.fillRect(x - 1, y - 1, 16, 5);
    ctx.fillStyle = f.charge >= 100 ? '#ffd24a' : '#5c4020'; ctx.fillRect(x - 0.75, y - 0.75, 15.5, 4.5);      // a bronze rim, gold when he is charged
    ctx.fillStyle = '#0a0604'; ctx.fillRect(x - 0.25, y - 0.25, 14.5, 3.5);
    ctx.fillStyle = '#3a1512'; ctx.fillRect(x, y, 14, 2);
    if (f.hudHp > f.hp) { ctx.fillStyle = '#fff0c8'; ctx.fillRect(x, y, Math.ceil(14 * clamp(f.hudHp / f.maxHp, 0, 1)), 2); }
    { const hw = Math.ceil(14 * clamp(f.hp / f.maxHp, 0, 1)); ctx.fillStyle = B.col[f.team]; ctx.fillRect(x, y, hw, 2); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x, y, hw, 0.5); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x, y + 1.5, hw, 0.5); }
    ctx.fillStyle = '#2a2418'; ctx.fillRect(x, y + 2.25, 14, 0.75);
    ctx.fillStyle = f.charge >= 100 ? (Math.sin(T * 12) > 0 ? '#ffffff' : '#fff0b0') : '#e0aa3e'; ctx.fillRect(x, y + 2.25, Math.ceil(14 * f.charge / 100), 0.75);
    hudMarks(f).slice(0, 5).forEach((k, i) => drawMark(ctx, k, x + 16.5 + i * 4, y - 0.5, 0.5));
    // no name over his head: the corner panels carry the names, with a face to each, and over the sand they only lay across one another
  }
  for (const v of B.vfx) {
    if (v.k !== 'banner' || !v.f) continue;
    const k = v.t / v.dur, bx = v.f.x * Z, by = v.f.y * Z - Math.round(v.f.tall * FINE / SCALE) - 13 - k * 4;
    ctx.font = 'bold 5px Cinzel, Georgia, serif';
    const w = Math.ceil(ctx.measureText(v.text).width) + 8;
    ctx.globalAlpha = Math.min(1, (1 - k) * 4) * Math.min(1, k * 12 + 0.3);
    ctx.fillStyle = '#1a110c'; ctx.fillRect(bx - w / 2 - 1, by - 6, w + 2, 9);
    ctx.fillStyle = B.col[v.f.team]; ctx.fillRect(bx - w / 2, by - 5, w, 7);
    ctx.fillStyle = '#ffd24a'; ctx.fillRect(bx - w / 2, by - 5, w, 1); ctx.fillRect(bx - w / 2, by + 1, w, 1);
    ctx.fillStyle = '#fff6d8'; ctx.fillText(v.text, bx, by);
  }
  ctx.globalAlpha = 1;
  for (const t of B.texts) {
    const age = (t.life0 || 1.3) - t.life, kind = t.kind || (t.big ? 'big' : 'word');
    const pop = kind === 'quiet' ? 1 : 1 + 0.55 * Math.max(0, 1 - age / 0.11);          // it lands large and settles to its size
    const size = (kind === 'big' ? 8 : kind === 'word' ? 5 : kind === 'quiet' ? 4.25 : t.crit ? 9.5 : t.blk ? 5 : 7) * pop;
    ctx.font = (kind === 'quiet' ? 'italic ' : '') + 'bold ' + size.toFixed(2) + 'px ' + (kind === 'fig' && !t.crit && !t.blk ? 'Consolas, monospace' : 'Cinzel, Georgia, serif');
    ctx.globalAlpha = Math.min(1, t.life * (kind === 'quiet' ? 3 : 4)) * (kind === 'quiet' ? 0.8 : 1);
    const str = kind === 'word' || t.blk ? t.str.toUpperCase() : t.str, x = t.x * Z, y = t.y * Z + size * 0.35;
    if (t.crit) { const w = ctx.measureText(str).width; ctx.fillStyle = 'rgba(255,210,74,' + (0.35 * Math.max(0, 1 - age / 0.3)).toFixed(3) + ')'; ctx.fillRect(x - w / 2 - 3, y - size * 0.82, w + 6, size); }      // a telling blow: a flare behind the figure
    edgedText(ctx, str, x, y, t.col, kind === 'big' ? 0.7 : kind === 'quiet' ? 0.35 : 0.5, '#000');
  }
  ctx.globalAlpha = 1;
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
    if (B.marked && !out(B.marked)) {
      const o = B.marked, x = o.x * Z, y = over(o, 13) + Math.sin(performance.now() / 200) * 1.8;
      bracket(o, '#ff5a4a', 9);
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(x - 4.6, y - 0.6); ctx.lineTo(x + 4.6, y - 0.6); ctx.lineTo(x, y + 5.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.moveTo(x - 3.5, y); ctx.lineTo(x + 3.5, y); ctx.lineTo(x, y + 4.5); ctx.closePath(); ctx.fill();
    }
    for (const o of tolds(B)) {                   // a blow on its way to him: a ring over the man who has begun it, filling as his arm comes round
      const x = o.x * Z, y = over(o, toldUp(B, o)), r = TOLD_R, k = clamp(1 - o.t / (o.t0 || 1), 0, 1), top = -Math.PI / 2;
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
    if (aim && !B.planning) { ctx.globalAlpha = me.lock === aim ? 1 : 0.6; bracket(aim, me.lock === aim ? '#ffd24a' : '#f2e6cc', 8); ctx.globalAlpha = 1; }      // (gold once he has been told to face him; pale while it is only whoever is nearest)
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
    if (B.planning && B.intro <= 0 && !B.over) {      // the plan being made: the man it is being made for, and a line from each man to the one he has been given
      const sel = B.planSel && !out(B.planSel) ? B.planSel : null, ph = (performance.now() / 60) % 8;
      const line = (a, d, col, wd, dash) => {
        const ax = a.x * Z, ay = (a.y - 1) * Z, bx = d.x * Z, by = (d.y - 1) * Z;
        ctx.setLineDash(dash); ctx.lineDashOffset = -ph; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = wd + 1.4; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      };
      for (const m of B.fighters) if (m.team === 0 && m !== sel && !out(m) && m.prey && !out(m.prey)) { ctx.globalAlpha = 0.6; line(m, m.prey, B.col[0], 1, [5, 3]); ctx.globalAlpha = 1; }
      if (sel) {
        const o = planFoe(B, sel);
        if (o) { if (sel.prey) line(sel, o, '#ffd24a', 1.3, [5, 3]); else { ctx.globalAlpha = 0.55; line(sel, o, '#f2e6cc', 0.9, [1.5, 3]); ctx.globalAlpha = 1; } bracket(o, sel.prey ? '#ff5a4a' : '#f2e6cc', 8); }
        bracket(sel, '#ffd24a', 8);
      }
      const hv = B.inspect && !out(B.inspect) && B.inspect !== sel && (B.inspect.team !== 0 ? sel : !B.inspect.g.beast) ? B.inspect : null;
      if (hv && hv !== (sel && planFoe(B, sel))) { ctx.globalAlpha = 0.7; bracket(hv, hv.team === 0 ? '#ffd24a' : '#ff9a8a', 8); ctx.globalAlpha = 1; }
    }
    if (answering) {      // the man about to use an ability, the man it is meant for, and the line between them
      const a = answering.f, d = answering.t, ax = a.x * Z, ay = a.y * Z - a.tall * FINE / SCALE * 0.55, bx = d.x * Z, by = d.y * Z - d.tall * FINE / SCALE * 0.55, ph = (performance.now() / 60) % 8;
      ctx.setLineDash([5, 3]); ctx.lineDashOffset = -ph; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      bracket(a, '#ff5a4a', 9); bracket(d, '#ffd24a', 8);
      ctx.font = 'bold 13px ' + HUD_FONT; ctx.textAlign = 'center'; edgedText(ctx, '!', ax, over(a, 7) + Math.sin(performance.now() / 120) * 1.8, '#ff5a4a', 0.6, '#000');
    }
  }
  ctx.setTransform(SCALE * K, 0, 0, SCALE * K, 0, 0);

  drawHud(ctx, B);

  // running commentary, top centre: the last few lines, the newest lowest and brightest, each with a mark for what
  // kind of thing it is, and never wider than the gap between the two corner panels
  ctx.textBaseline = 'alphabetic';
  let fy = 8;
  const FEED_COL = { ability: '#ffd24a', wound: '#f2c8a0', hit: '#fff0c8', down: '#ff9a8a', dead: '#ff6a5a', yield: '#c9b9a0', spared: '#ffffff', note: '#f2e6cc' };
  const shown = B.feed.slice(-4).filter(l => l.life > 0);
  shown.forEach((l, i) => {
    const age = 6 - l.life, inK = clamp(age / 0.18, 0, 1), mark = HUD_MARKS['l_' + l.kind], pad = mark ? 5 : 0, max = 116 - pad;
    let size = 5, str = l.str; ctx.font = `bold ${size}px Consolas, monospace`;
    while (size > 4 && ctx.measureText(str).width > max) { size -= 0.5; ctx.font = `bold ${size}px Consolas, monospace`; }
    while (str.length > 8 && ctx.measureText(str).width > max) str = str.slice(0, -2).trimEnd() + '…';
    const w = ctx.measureText(str).width + pad, x0 = 160 - w / 2 - 4, last = i === shown.length - 1;
    ctx.globalAlpha = Math.min(1, l.life) * inK * (last ? 1 : 0.82);
    ctx.fillStyle = last ? 'rgba(20,13,9,.92)' : 'rgba(20,13,9,.72)'; ctx.fillRect(x0, fy - 5, w + 8, 7);
    ctx.fillStyle = last ? 'rgba(232,194,122,.55)' : 'rgba(168,121,58,.35)'; ctx.fillRect(x0, fy - 5, w + 8, 0.25); ctx.fillRect(x0, fy + 1.75, w + 8, 0.25);
    ctx.fillStyle = B.col[l.team]; ctx.fillRect(x0, fy - 5, 1.5, 7); ctx.fillRect(x0 + w + 6.5, fy - 5, 1.5, 7);
    if (age < 0.5) { ctx.fillStyle = `rgba(255,255,255,${(0.35 * (1 - age / 0.5)).toFixed(3)})`; ctx.fillRect(x0 + 2, fy - 5, w + 6, 7); }      // it has just been said
    if (mark) drawMark(ctx, 'l_' + l.kind, x0 + 4, fy - 3.2, 0.5);
    ctx.textAlign = 'left'; ctx.fillStyle = FEED_COL[l.kind] || '#f2e6cc'; ctx.fillText(str, x0 + 4 + pad, fy - (5 - size) * 0.4);
    fy += 8;
  });
  ctx.textAlign = 'center'; ctx.font = 'bold 5px Consolas, monospace';
  ctx.globalAlpha = 1;

  // entrance: who is fighting whom, what each is, and whose style has the edge
  if (B.intro > 0) drawIntro(ctx, B, T);

  if (B.inp.rose && B.hands && B.me && !out(B.me) && B.intro <= 0 && !B.over) drawRose(ctx, B);

  // crowd meter
  ctx.textAlign = 'center';
  ctx.font = 'bold 5px Consolas, monospace';
  const live = B.intro <= 0 && !B.over;
  if (!B.wild) {                 // nobody is watching out here
    const e = clamp(B.exc, 0, 1), word = e > 0.55 ? 'ROARING' : e > 0.3 ? 'STIRRING' : 'QUIET';
    hudPlate(ctx, 124, 169.5, 72, 8.5);
    if (e > 0.55) { ctx.fillStyle = 'rgba(255,210,74,' + (0.07 + 0.05 * Math.sin(T * 10)).toFixed(3) + ')'; ctx.fillRect(124.5, 170, 71, 7.5); }      // the whole plate warms when they roar
    hudGauge(ctx, 126.5, 174.75, 67, 2, e, e > 0.55 ? (Math.sin(T * 10) > 0 ? '#ffe27a' : '#ffd24a') : e > 0.3 ? '#e0aa3e' : '#b98a2e', { trough: '#1c130c' });
    for (const v of [0.3, 0.55]) { ctx.fillStyle = HUD_EDGE; ctx.fillRect(126.5 + 67 * v - 0.4, 174.25, 0.8, 3); ctx.fillStyle = HUD_BRONZE_L; ctx.fillRect(126.5 + 67 * v - 0.2, 174.25, 0.4, 3); }      // where it stirs, and where it roars
    ctx.font = 'bold 3.5px ' + HUD_FONT; ctx.textAlign = 'left'; ctx.fillStyle = HUD_DIM; ctx.fillText('CROWD', 126.5, 173.5);
    ctx.fillStyle = e > 0.55 ? '#ffd24a' : e > 0.3 ? HUD_INK : HUD_DIM; ctx.fillText(word, 126.5 + ctx.measureText('CROWD ').width + 1, 173.5);
    ctx.font = 'bold 4px ' + HUD_NUM;
  }
  if (live) {                    // the clock: how long it has run, and when the judges will end it
    const left = 150 - B.time, s2 = Math.floor(left < 30 ? Math.max(0, left) : B.time), str = `${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, '0')}`;
    if (B.wild) hudPlate(ctx, 144, 169, 32, 8.5);
    ctx.textAlign = 'right';
    if (left < 30) { ctx.fillStyle = Math.sin(T * 8) > 0 ? '#ff8a7a' : '#e2695c'; ctx.fillText(B.wild ? str : `ENDS ${str}`, B.wild ? 166 : 193.5, B.wild ? 175.3 : 173.6); }
    else { ctx.fillStyle = '#f2e6cc'; ctx.fillText(str, B.wild ? 166 : 193.5, B.wild ? 175.3 : 173.6); }
  }
  if (live && B.fighters.length > 2) for (const t of [0, 1]) {      // how each side stands as a whole
    const fs = B.fighters.filter(f => f.team === t), up = fs.filter(f => !out(f)), tot = fs.reduce((n, f) => n + f.maxHp, 0), has = up.reduce((n, f) => n + Math.max(0, f.hp), 0);
    const x = t ? 202 : 74, w = 44, fr = clamp(has / Math.max(1, tot), 0, 1);
    hudPlate(ctx, x - 3, 170, w + 6, 8);
    ctx.fillStyle = B.col[t]; ctx.fillRect(t ? x + w + 1.25 : x - 2.5, 170.5, 1.25, 7);
    hudGauge(ctx, x, 174.75, w, 2, fr, B.col[t], { right: !t });
    ctx.font = 'bold 3.25px ' + HUD_FONT; ctx.textAlign = t ? 'left' : 'right'; ctx.fillStyle = HUD_INK; ctx.fillText(`${up.length} OF ${fs.length} STANDING`, t ? x : x + w, 173.6);
    ctx.font = 'bold 5px ' + HUD_NUM;
  }
  ctx.textAlign = 'center';
  if (B.death && live && !answering && !B.take) {             // no quarter in this one
    hudPlate(ctx, 136, 162, 48, 6.5, { line: '#a3261b', top: '#4a0f0a', bot: '#240604' }); ctx.font = 'bold 3.5px ' + HUD_FONT; ctx.fillStyle = '#ff8a7a'; ctx.fillText('SINE MISSIONE', 160, 166.6); ctx.font = 'bold 5px ' + HUD_NUM;
  }
  if (answering) drawAnswer(ctx, B, answering, T);      // an ability is coming at the player's man: what it is, what he may do, and how long he has

  // the man the mouse is on: what he is, how he stands, and what he carries
  const who = B.inspect && B.fighters.includes(B.inspect) ? B.inspect : null;
  if (who && !answering && !B.over && B.intro <= 0 && !B.cut && !B.fatal) drawInspect(ctx, B, who, T);
  if (B.cut) drawCutIn(ctx, B, T);
  if (B.fatal) drawFatal(ctx, B, T);
  if (B.paused && !B.over) { ctx.fillStyle = 'rgba(8,5,2,.28)'; ctx.fillRect(0, 0, 320, 180); hudPlate(ctx, 116, 77, 88, 19, { line: '#e0aa3e' }); ctx.fillStyle = 'rgba(232,194,122,.35)'; ctx.fillRect(120, 79.5, 80, 0.25); ctx.fillRect(120, 93.25, 80, 0.25); ctx.font = 'bold 11px Cinzel, Georgia, serif'; ctx.textAlign = 'center'; edgedText(ctx, 'PAUSED', 160, 90.4, '#f5d584', 0.4, '#000'); ctx.font = 'bold 4px ' + HUD_FONT; edgedText(ctx, 'P TO GO ON', 160, 101, '#f2e6cc', 0.3, '#000'); }      // (there is no button for it)

  if (B.over) drawOutro(ctx, B, T);
}
