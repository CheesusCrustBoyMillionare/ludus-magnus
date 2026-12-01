'use strict';
// The opening: what is shown when a new house is founded, before its first day (intro, in main.js), and again from
// the menu whenever it is asked for. Five pictures and a line or two under each: the uncle's pyre, the letter, the
// road, the gate of the school in the rain, and the yard the next morning with the two men who came with it.
// Each picture is a place like any place of the town (PLACE_SCENES, drawn by drawPlace: its sky, its hills, the light
// of its hour and its weather), and the last is the yard itself, as it stands. The hour and the weather of each are
// pinned while it is shown (yardForce, in yard.js). Nothing here changes the game: it can be skipped at any moment,
// and with the pictures held still (ui.still) each is painted once and nothing fades.

let cine = null;      // the opening, while it is on the screen: which picture, since when, and what to do when it is over
const cineOn = () => !!cine;
// How long the picture now showing has been up, in seconds: what walks in it walks by this. Held still, it is late enough for everything to have arrived.
const cineU = () => !cine || cine.still ? 30 : Math.max(0, performance.now() / 1000 - cine.t0);
const cineStill = () => !!(cine && cine.still);

// The two men who came with the school, if they can still be told from the rest.
function cineMen() {
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w.toLowerCase();
  const men = G.dynasty.gen === 1 ? G.roster.filter(g => (g.story || []).some(s => s.t === 'Came to you with the ludus.')) : [];
  if (men.length < 2) return 'Two men were still there, since nobody had told them they might go.';
  return `Two men were still there, since nobody had told them they might go: ${men[0].name}, ${an(CLASSES[men[0].cls].name)}, and ${men[1].name}, ${an(CLASSES[men[1].cls].name)}.`;
}

// Each picture: the place painted, the hour and the weather it is pinned at, what it is (for whoever cannot see it),
// and the line under it. same: the picture before it stays, and only the line changes. title: the name of the game over it.
const CINE_OPENING = [
  { key: 'cine_pyre', force: { u: 0.675, weather: 'clear' }, alt: 'A pyre burning on a hill outside a town at dusk. Three men stand apart from it, one with a scroll.',
    text: () => 'Your uncle kept a school of gladiators for thirty years. When they burned him, the only men at the pyre were the ones he owed.' },
  { key: 'cine_letter', force: { u: 0.32, weather: 'clear' }, alt: 'A counting room. A dusty messenger stands at a table with a purse on it, and you are reading a letter.',
    text: () => `He had no son. The letter that found you a month later left you everything that was his: the school, and a purse of ${G.dynasty.gen === 1 && G.day === 1 ? G.denarii : 250} denarii.` },
  { key: 'cine_road', force: { u: 0.42, weather: 'wind' }, alt: 'A paved road through dry country. You are walking it with a staff, a loaded mule behind you.',
    text: () => 'It was six days on the road, and you spent them reckoning what a school of gladiators might be worth.' },
  { key: 'cine_gate', force: { u: 0.625, weather: 'rain' }, alt: 'The wall of the school in the rain, towards evening. One leaf of the gate hangs from a single hinge, and there are holes in the roof.',
    text: () => 'This is what it was worth. The gate would not shut, and the roof let the rain in.' },
  { key: 'ludus', force: { u: 0.035, weather: 'clear' }, alt: 'The yard of the school, early the next morning.',
    text: cineMen },
  { key: 'ludus', same: true, title: true, force: { u: 0.035, weather: 'clear' }, alt: 'The yard of the school, early the next morning.',
    text: () => 'There are games every fifth day, and the school is yours.' },
];

// The first sight of the arena: shown the first time the lanista of a new house goes in at its door (cineFirst), as it
// stood that day, whatever it has grown to since. pose: what is made to seem so while a picture is painted, and put
// back at once (the fame of the school, which is what the arena is built by; and a games day).
const CINE_ARENA = [
  { key: 'arena', force: { u: 0.2, weather: 'clear' }, pose: { fame: 0 }, alt: 'The arena from the street: a fence of split logs, an ox skull over the way in, a man sweeping in front of it.',
    text: () => 'The town calls it the arena. It is a fence of split logs round a pit in a field, with the skull of an ox nailed over the way in.' },
  { key: 'cine_pit', force: { u: 0.1, weather: 'clear' }, alt: 'Inside it, early: the sand, empty benches on a bank of earth, and one man with a rake.',
    text: () => 'Four days in five there is nobody in it but the man who rakes the sand.' },
  { key: 'cine_pit_full', force: { u: 0.34, weather: 'clear' }, alt: 'The same pit on a games day: every bench full, and two men with swords circling each other on the sand.',
    text: () => 'On the fifth the whole town sits round it. A man who wins here brings home a purse, and the name of his school is spoken; a man who loses may not be brought home at all.' },
  { key: 'arena', force: { u: 0.6, weather: 'clear' }, pose: { fame: FINAL_FAME, games: true }, alt: 'A great arena of white stone, four storeys of arches, hung with the purple of the Emperor, and a crowd at its gates.',
    text: () => 'There are greater arenas in greater towns, and the greatest of them is the Emperor\'s. The way to every one is across this sand.' },
];
// Every run of pictures there is: what it is called, what the button that ends it says, and its pictures.
const CINES = {
  opening: { name: 'How the school came to you', end: 'Open the gates', list: CINE_OPENING },
  arena: { name: 'The first sight of the arena', end: 'To the arena', list: CINE_ARENA },
};
// The first time the lanista of a new house stands at the arena, he is shown it (called whenever the screen is laid
// out: render, in main.js). Once for a house and all its heirs; and a house that has already fought there has seen it.
function cineFirst() {
  if (cine || typeof G === 'undefined' || !G || G.field || G.over || ui.tab !== 'arena' || fight || modalQueue.length) return;
  const D = G.dynasty, seen = D.cines || (D.cines = {});
  if (seen.arena) return;
  seen.arena = 1;
  if (D.gen > 1 || G.tally.wins + G.tally.losses > 0) return;
  save(); cinePlay('arena');
}

// ---------- what the painters share ----------
// You: the pale tunic and the purple stripe the lanista wears in every picture of the town, and on the road a cloak over it.
function cineYou(E, x, y, d, o) {
  x = Math.round(x); y = Math.round(y); o = o || {};
  E.P(x, y, d, Object.assign({ tunic: '#f1ead8', hair: '#4a3320', item: 'lanista' }, o));
  E.R(d > 0 ? x : x - 1, y - 27, 2, 16, '#7a2a8a');
  if (o.cloak) { const c = '#6a5238'; E.R(d > 0 ? x - 5 : x + 2, y - 28, 3, 15, c); E.R(x - 4, y - 28, 8, 2, c); E.R(d > 0 ? x - 5 : x + 4, y - 14, 1, 2, shade(c, 0.75)); }
}
// The mule, loaded: the pack roped on, and its head going as it walks.
function cineMule(E, x, y, d, step) {
  const R = E.R, nod = step ? (Math.sin(step) > 0 ? 1 : 0) : 0;
  x = Math.round(x); y = Math.round(y) - nod;
  E.mule(x, y, d, '#7c624a');
  R(x - 7, y - 19, 14, 6, '#c9b48a'); R(x - 7, y - 19, 14, 1, '#e0cfa6'); R(x - 7, y - 14, 14, 1, '#a8956a'); R(x - 2, y - 20, 1, 9, '#5e4426'); R(x + 3, y - 20, 1, 9, '#5e4426');
  R(x - 5, y - 22, 9, 3, '#8a6a3a'); R(x - 5, y - 22, 9, 1, '#a8834a');
}
// Open ground from the foot of the hills down: dry grass, lighter where the light lies along it.
function cineGround(E, c) {
  const R = E.R;
  R(0, 120, 590, 70, c);
  for (let y = 120; y < 128; y++) { E.ctx().globalAlpha = (128 - y) / 9; R(0, y, 590, 1, shade(c, 1.16)); } E.ctx().globalAlpha = 1;
  for (let i = 0; i < 120; i++) R((i * 97) % 586, 124 + (i * 53) % 64, 3 + (i % 3) * 2, 1, i % 3 ? 'rgba(50,44,16,.16)' : 'rgba(255,244,200,.12)');
  for (let i = 0; i < 46; i++) { const x = (i * 131 + 17) % 586, y = 126 + (i * 37) % 60; R(x, y - 2, 1, 3, shade(c, 0.74)); R(x + 1, y - 1, 1, 2, shade(c, 1.2)); }
}
// A town a long way off: its wall, its gate, a roof or two.
function cineTown(E, x) {
  const R = E.R;
  R(x, 108, 78, 13, '#d8c9a8'); R(x, 108, 78, 1, '#efe4c8'); R(x, 119, 78, 2, '#b8a888'); for (let q = 0; q < 78; q += 5) R(x + q, 106, 3, 2, '#d8c9a8');
  R(x + 34, 111, 8, 10, '#5a4632'); R(x + 35, 112, 6, 9, '#3a2a1c'); R(x + 30, 104, 16, 5, '#cbbd9c'); R(x + 30, 104, 16, 1, '#efe4c8');
  for (const [rx, rw] of [[6, 14], [50, 12], [64, 10]]) { R(x + rx, 102, rw, 4, '#b5522e'); R(x + rx, 102, rw, 1, '#d87650'); R(x + rx + 1, 106, rw - 2, 2, '#e8dcc0'); }
}

// ---------- the pyre ----------
PLACE_SCENES.cine_pyre = { wild: true, draw(E) {
  const { R, T } = E, ctx = E.ctx(), still = cineStill(), px = 300, py = 164, top = py - 24;
  const grow = still ? 1 : clamp(0.35 + cineU() / 7, 0.35, 1);      // it has only just been lit
  cineGround(E, '#8c8a52');
  cineTown(E, 22);
  // the tombs along the road out of the town, and the cypresses that stand over them
  for (const [tx, th] of [[128, 12], [150, 9], [176, 14], [452, 11]]) { R(tx - 1, 127, 9, 2, 'rgba(0,0,0,.2)'); R(tx, 127 - th, 7, th, '#cfc6b0'); R(tx, 127 - th, 7, 1, '#ece5d2'); R(tx + 5, 127 - th, 2, th, '#b0a78f'); R(tx - 1, 126, 9, 2, '#b8af98'); R(tx + 2, 130 - th, 3, 1, '#9a917a'); R(tx + 2, 132 - th, 2, 1, '#9a917a'); }
  E.cypress(112, 128, 38); E.cypress(196, 126, 30); E.cypress(474, 128, 44); E.cypress(500, 130, 32);
  // the ground burnt black about it, and its light on the grass
  for (let dy = -5; dy <= 5; dy++) { const w = Math.round(58 * Math.sqrt(1 - (dy * dy) / 30)); R(px - w, py + 1 + dy, w * 2, 1, 'rgba(30,20,10,.22)'); }
  scenePool(ctx, px, py + 4, 120, '255,150,70', 0.3 * grow);
  // the pyre: four courses of logs, laid across and along by turns
  for (let c = 0; c < 4; c++) {
    const y = py - 6 - c * 6, w = 66 - c * 4, x0 = px - w / 2;
    if (c % 2 === 0) { R(x0, y, w, 6, '#6e4a26'); R(x0, y, w, 1, '#8f6a38'); R(x0, y + 5, w, 1, '#3f2a16'); for (let q = 5; q < w - 6; q += 13) R(x0 + q, y + 2 + (q % 2), 6, 1, '#553a1e'); }
    else for (let q = 0; q + 6 <= w; q += 8) { R(x0 + q, y, 6, 6, '#7a5430'); R(x0 + q + 1, y + 1, 4, 4, '#a37a48'); R(x0 + q + 2, y + 2, 2, 2, '#6e4a26'); R(x0 + q, y + 5, 6, 1, '#3f2a16'); }
  }
  for (let q = -3; q <= 3; q++) E.flame(px + q * 9, py - 7 - (q & 1) * 6, 6 * grow);      // it burns between the logs
  // the bier, and the dead man under his cloth
  R(px - 28, top - 2, 56, 2, '#5a3c20'); R(px - 28, top - 2, 56, 1, '#7a5430');
  R(px - 23, top - 6, 40, 4, '#e6dcc4'); R(px - 23, top - 6, 40, 1, '#f8f1dd'); R(px - 23, top - 3, 40, 1, '#b9ae92'); R(px + 13, top - 8, 8, 3, '#e6dcc4'); R(px + 13, top - 8, 8, 1, '#f8f1dd'); R(px - 23, top - 7, 5, 1, '#e6dcc4');
  for (let q = -3; q <= 3; q++) E.flame(px + q * 8 + (q & 1), top - 3, (9 + (3 - Math.abs(q)) * 6) * grow);
  E.fire(px, top - 6, 90 * grow);
  sceneGlow(ctx, px, top - 10, 90, '255,150,70', 0.34 * grow);
  // the smoke of it, going up and over towards the town
  for (let q = 0; q < 16; q++) {
    const p = ((still ? 0.4 : T * 0.07) + q / 16) % 1, w = 5 + Math.round(p * 16), sx = px + Math.sin(q * 2.1 + p * 4) * (3 + p * 12) - p * p * 90, sy = top - 22 - p * 100;
    ctx.globalAlpha = 0.42 * (1 - p) * Math.min(1, p * 6) * grow; R(sx - w / 2, sy, w, Math.max(3, w >> 1), q % 2 ? '#3c3632' : '#5c544c'); R(sx - w / 2 + 1, sy - 1, w - 3, 1, '#6e665c');
  }
  ctx.globalAlpha = 1;
  // the man who lit it, his torch still in his hand; and, standing well off, the three who are owed
  E.P(238, 170, 1, { tunic: '#4a4038', hair: '#8a8478', skin: '#c9966c', item: 'staff' }); E.flame(244, 132, 5);
  E.P(382, 171, -1, { tunic: '#7a7a3a', hair: '#2a1c14', item: 'scroll' });
  E.P(401, 176, -1, { tunic: '#4a6a8a', skin: '#c9966c', hair: '#6a4a2a', item: 'bag' });
  E.P(416, 169, still || Math.sin(T * 0.23) > -0.5 ? -1 : 1, { tunic: '#6a4a7a', skin: '#e3b48f', hair: '#2a1c14', item: 'lanista' });      // (one of them looks back at the town now and then)
} };

// ---------- the letter ----------
PLACE_SCENES.cine_letter = { indoor: true, floor: 142, draw(E) {
  const { R, T } = E, still = cineStill(), u = cineU();
  // the wall, plastered and painted red to the height of a man's waist; the boards of the floor
  R(0, 16, 590, 126, '#b79d74'); R(0, 16, 590, 2, '#8a7350'); R(0, 104, 590, 38, '#8e3b2c'); R(0, 104, 590, 1, '#b0503c'); R(0, 102, 590, 2, '#e0cda0'); R(0, 140, 590, 2, '#5a241a');
  for (let i = 0; i < 40; i++) R((i * 149) % 580, 22 + (i * 31) % 76, 6 + (i % 4) * 4, 1, i % 2 ? 'rgba(255,244,214,.07)' : 'rgba(40,24,8,.06)');
  E.floor(142, '#7a5c3c', 'rgba(30,18,8,.3)', 'boards');
  // the window, and the day coming in at it across the floor
  R(426, 34, 50, 44, '#5e4426'); R(429, 37, 44, 38, '#b9d7de'); R(429, 37, 44, 12, '#a3c9d6'); R(450, 37, 2, 38, '#5e4426'); R(429, 55, 44, 2, '#5e4426'); R(424, 78, 54, 3, '#7a5a34'); R(424, 78, 54, 1, '#94703f');
  R(431, 62, 9, 13, '#8fae7c'); R(441, 66, 8, 9, '#7c9c6c'); R(456, 60, 12, 15, '#c9b999'); R(455, 58, 14, 2, '#b5522e');      // (a roof and a tree, out in the street)
  E.shaft([[429, 37], [473, 37], [404, 176], [300, 176]]);
  // the pigeonholes of a man who keeps accounts: a roll in most of them
  R(58, 40, 124, 64, '#5e4426'); R(58, 40, 124, 2, '#7a5a34');
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const x = 61 + c * 15, y = 44 + r * 15; R(x, y, 13, 13, '#2a1c14'); const h = wildHash(c, r, 4401); if (h > 0.22) { R(x + 2, y + 7, 4, 4, '#e8dcc0'); R(x + 3, y + 8, 2, 2, '#b9ab8a'); if (h > 0.5) { R(x + 7, y + 6, 4, 4, '#dccfae'); R(x + 8, y + 7, 2, 2, '#a89a7a'); } if (h > 0.8) { R(x + 4, y + 2, 4, 4, '#e8dcc0'); R(x + 5, y + 3, 2, 2, '#b9ab8a'); } } }
  E.lamp(214, 62); R(210, 64, 9, 2, '#8a6a30'); R(213, 66, 3, 3, '#6e5226');
  // the door he came in at, standing open on the street
  R(8, 46, 40, 96, '#5e4426'); R(11, 49, 34, 93, '#cfe0dc'); R(11, 49, 34, 30, '#b9d7de'); R(11, 118, 34, 24, '#c9b999'); R(11, 116, 34, 2, '#a89a7a'); R(39, 49, 6, 93, '#7a5a34'); R(39, 49, 1, 93, '#94703f'); R(41, 96, 2, 3, '#c9a21e');
  E.shaft([[11, 49], [45, 49], [150, 180], [40, 180]]);
  // a chest against the wall, a stool, and the jars of the house
  E.crate(520, 150, 44, 22); R(520, 136, 44, 2, '#3a2a1c'); R(540, 138, 4, 5, '#c9a21e');
  E.amphora(498, 150); E.amphora(508, 152, '#a8643a');
  R(338, 152, 14, 2, '#94703f'); R(339, 154, 2, 9, '#5e4426'); R(349, 154, 2, 9, '#5e4426'); R(337, 163, 16, 1, 'rgba(0,0,0,.25)');
  // the messenger, the dust of the road still on him, and you with the letter open in your hands
  const sway = still ? 0 : Math.sin(T * 0.7) > 0.92 ? 1 : 0;
  E.P(236 + sway, 166, 1, { tunic: '#7d6a4c', skin: '#c9966c', hair: '#3a2a1c', item: 'bag' });
  cineYou(E, 322, 166, -1, { item: 'scroll' });
  // the table between you: the purse he brought, some of it counted out, a tablet and a lamp not lit
  R(256, 165, 52, 2, 'rgba(0,0,0,.25)'); R(254, 139, 54, 4, '#8a6a3a'); R(254, 139, 54, 1, '#a8834a'); R(254, 142, 54, 1, '#5e4426'); R(257, 143, 3, 23, '#6e5230'); R(302, 143, 3, 23, '#6e5230'); R(260, 150, 42, 2, '#6e5230');
  R(266, 131, 10, 8, '#8a5a2c'); R(266, 131, 2, 8, '#6e4420'); R(268, 128, 6, 3, '#8a5a2c'); R(267, 130, 8, 1, '#3a2a1c'); R(270, 126, 2, 2, '#a8763a'); R(273, 133, 2, 4, 'rgba(255,255,255,.14)');
  const coins = still ? 7 : Math.min(7, 2 + Math.floor(u / 1.4));      // (he counts them out while you read)
  for (let i = 0; i < coins; i++) { const cx = 279 + (i % 4) * 4, cy = 137 - Math.floor(i / 4) * 2; R(cx, cy, 3, 2, '#e8b545'); R(cx, cy, 3, 1, '#ffe08a'); }
  R(294, 136, 9, 3, '#5e4426'); R(295, 137, 7, 1, '#d8c48a');
} };

// ---------- the road ----------
PLACE_SCENES.cine_road = { wild: true, draw(E) {
  const { R, T } = E, ctx = E.ctx(), still = cineStill(), s = still ? 140 : T * 24, walk = still ? 0.6 : T * 9;
  const at = (x0, span, k) => ((((x0 - s * (k || 1)) % span) + span) % span) - 60;      // where something beside the road has got to: it goes by, and another like it comes
  cineGround(E, '#a09a56');
  // far fields, hardly moving; and nearer, olives in their rows
  for (let i = 0; i < 5; i++) { const x = at(i * 190, 950, 0.12); R(x, 121, 110, 5, i % 2 ? '#b3a650' : '#8f9a4c'); R(x, 121, 110, 1, 'rgba(255,250,210,.2)'); }
  for (let i = 0; i < 9; i++) { const x = at(i * 96 + (i % 3) * 14, 864, 0.4), y = 134 + (i % 2) * 3; R(x - 4, y, 11, 2, 'rgba(0,0,0,.16)'); R(x, y - 6, 2, 6, '#5a4632'); landBlob(R, x + 1, y - 10, 7, 5, '#7d9068'); landBlob(R, x - 1, y - 12, 4, 2, '#96a880'); }
  // the road: paved, crowned, a kerb to each side, the grass coming in over it
  R(0, 150, 590, 24, '#b9aa8a'); R(0, 150, 590, 1, '#d6c9a8'); R(0, 151, 590, 2, '#9a8c6e'); R(0, 172, 590, 2, '#8a7c60'); R(0, 158, 590, 6, 'rgba(255,246,220,.08)');
  for (let r = 0; r < 3; r++) for (let x = -(s % 22) - (r % 2) * 11; x < 590; x += 22) { R(x, 153 + r * 6, 1, 6, 'rgba(50,34,14,.2)'); if (wildHash(Math.round((x + s) / 22), r, 4410) > 0.7) R(x + 2, 154 + r * 6, 18, 4, 'rgba(50,34,14,.07)'); }
  R(0, 159, 590, 1, 'rgba(50,34,14,.12)'); R(0, 165, 590, 1, 'rgba(50,34,14,.12)');
  for (let i = 0; i < 30; i++) { const x = at(i * 41, 1230, 1); R(x, 148 - (i % 3), 1, 3 + (i % 3), '#7f8a44'); R(x + 1, 149, 1, 2, '#99a456'); }
  // what stands along it, on the far side: cypresses, a tomb, the stones that count the miles
  for (let i = 0; i < 4; i++) E.cypress(Math.round(at(i * 330 + 90, 1320, 1)), 149, 34 + (i * 7) % 14);
  { const x = Math.round(at(700, 1320, 1)); R(x - 2, 147, 30, 3, 'rgba(0,0,0,.18)'); R(x, 126, 26, 22, '#d2c8b0'); R(x, 126, 26, 1, '#eee6d2'); R(x + 22, 126, 4, 22, '#b3a98f'); R(x - 2, 122, 30, 4, '#c4baa0'); R(x - 2, 122, 30, 1, '#eee6d2'); R(x + 9, 134, 8, 14, '#6a5c48'); R(x + 5, 130, 16, 1, '#9a917a'); }
  for (let i = 0; i < 2; i++) { const x = Math.round(at(i * 660 + 380, 1320, 1)); R(x - 2, 148, 10, 2, 'rgba(0,0,0,.2)'); R(x, 135, 6, 14, '#d8d0bc'); R(x, 135, 6, 1, '#f2ecdc'); R(x + 4, 135, 2, 14, '#b8b09a'); R(x + 1, 134, 4, 1, '#d8d0bc'); R(x + 1, 139, 3, 1, '#8a826c'); R(x + 1, 141, 4, 1, '#8a826c'); R(x + 2, 143, 2, 1, '#8a826c'); }
  // you, and the mule with everything you own on it
  const mx = 244, yx = 300;
  cineMule(E, mx, 169, 1, still ? 0 : walk);
  if (!still) { ctx.globalAlpha = 0.5; for (let q = 0; q < 3; q++) { const p = (T * 1.6 + q / 3) % 1; R(mx - 12 - p * 12, 168 - p * 5, 2 + Math.round(p * 2), 1, '#d6be8c'); } ctx.globalAlpha = 1; }
  for (let q = 0; q < 12; q++) R(mx + 16 + q * 3, 151 + Math.round(Math.sin(q / 11 * Math.PI) * 4) - (q > 9 ? q - 9 : 0), 2, 1, '#5e4426');      // the rope from its head to your hand
  cineYou(E, yx, 167, 1, { moving: !still, walk, item: 'staff', cloak: true });
  // and, nearest of all, the grass of the near verge going by fastest
  for (let i = 0; i < 26; i++) { const x = at(i * 67, 1742, 1.5), h = 4 + (i * 5) % 6; R(x, 190 - h, 2, h, '#6f7a3a'); R(x + 2, 191 - h, 1, h, '#8a9648'); R(x - 2, 192 - h, 1, h - 2, '#5c6630'); }
} };

// ---------- the gate ----------
PLACE_SCENES.cine_gate = { wild: true, draw(E) {
  const { R, T } = E, ctx = E.ctx(), still = cineStill(), u = cineU(), gx = 262, gw = 66, wt = 62, gy = 130;
  cineGround(E, '#7f8250');
  // the roofs of the school over its wall: the barracks to one side, the hall to the other, and what is missing from each
  const roof = (x, y, w, holes) => {
    R(x, y + 8, w, wt - y - 8, '#c9b890'); R(x, y + 8, w, 2, 'rgba(40,24,8,.25)');
    E.tiles(x - 3, y, w + 6, 8);
    for (const [hx, hw] of holes) { R(x + hx, y + 1, hw, 7, '#241812'); R(x + hx, y + 1, hw, 1, '#3a2a1c'); R(x + hx + 2, y + 1, 1, 7, '#6e5230'); if (hw > 9) R(x + hx + hw - 4, y + 1, 1, 7, '#6e5230'); R(x + hx - 2, y + 6, 3, 2, '#963f22'); R(x + hx + hw, y + 4, 2, 2, '#c66444'); }
  };
  roof(40, 34, 190, [[30, 12], [84, 8], [140, 16]]); roof(356, 28, 200, [[44, 14], [120, 9]]);
  // the wall, the length of the street: its plaster stained by every winter, and fallen from the brick in places
  R(0, wt, 590, gy - wt, '#cdbb96'); R(0, wt, 590, 2, '#e4d6b4'); R(0, wt - 3, 590, 3, '#b3a17c'); R(0, wt - 4, 590, 1, '#d8c9a4');
  for (let i = 0; i < 34; i++) { const x = (i * 173 + 20) % 580, h = 14 + (i * 29) % 40; ctx.globalAlpha = 0.5; R(x, wt + 2, 2 + (i % 3), h, 'rgba(70,60,40,.22)'); } ctx.globalAlpha = 1;
  for (const [bx, by, bw, bh] of [[70, 84, 46, 30], [176, 100, 34, 28], [384, 76, 52, 36], [498, 96, 40, 32], [22, 104, 26, 24]]) {
    R(bx, by, bw, bh, '#a8603c'); E.brick(bx, by, bw, bh, 'rgba(60,24,10,.4)');
    for (let q = 0; q < bw; q += 5) { R(bx + q, by - 1 - (q * 7) % 3, 3, 2, '#cdbb96'); R(bx + q + 1, by + bh - 1 + (q * 5) % 3, 3, 2, '#cdbb96'); } R(bx - 1, by + 3, 2, bh - 7, '#cdbb96'); R(bx + bw - 1, by + 5, 2, bh - 9, '#cdbb96'); R(bx, by, bw, 1, 'rgba(40,24,8,.3)');
  }
  for (let q = 0; q < 6; q++) R(132 + q, 70 + q * 6, 1, 6, 'rgba(60,44,24,.5)'); for (let q = 0; q < 5; q++) R(470 - q, 66 + q * 7, 1, 7, 'rgba(60,44,24,.5)');      // cracks
  R(0, gy - 8, 590, 8, 'rgba(60,70,40,.2)'); R(0, gy - 3, 590, 3, 'rgba(50,60,36,.22)');      // green with damp along its foot
  // the name of the house over the gate, on a board that has slipped
  { const bx = gx + 8, by = wt - 16; ctx.save(); ctx.translate(bx + 25, by + 6); ctx.rotate(-0.07); ctx.fillStyle = '#5e4426'; ctx.fillRect(-27, -6, 54, 12); ctx.fillStyle = '#7a5a34'; ctx.fillRect(-27, -6, 54, 1); ctx.fillStyle = '#3a2a1c'; ctx.fillRect(-27, 5, 54, 1); ctx.restore();
    if (typeof provText === 'function') { ctx.save(); ctx.translate(bx + 25, by + 6); ctx.rotate(-0.07); provText(ctx, 'LVDVS', -Math.round(provTextW('LVDVS') / 2), -3, '#c9b48a'); ctx.restore(); } }
  // the gateway: the yard seen through it, darker than the street
  R(gx - 6, wt - 6, gw + 12, gy - wt + 6, '#bcaa84'); R(gx - 6, wt - 6, gw + 12, 2, '#d8c9a4'); R(gx - 6, wt - 6, 2, gy - wt + 6, '#d8c9a4'); R(gx + gw + 4, wt - 6, 2, gy - wt + 6, '#9a8a68');
  R(gx, wt + 4, gw, gy - wt - 4, '#2c221a'); R(gx, wt + 4, gw, 3, '#1a120c');
  R(gx, 112, gw, 18, '#4a4032'); R(gx + 6, 96, 20, 16, '#3a3026'); R(gx + 6, 94, 22, 2, '#5a3226'); R(gx + 40, 100, 3, 12, '#4a3a28'); R(gx + 34, 100, 15, 2, '#4a3a28');      // (a shed, and the post men practise against)
  // one leaf hangs by its lower hinge; the other has been taken off and stood against the wall
  const sag = still ? 0 : Math.sin(T * 0.9) * 0.012 + Math.sin(T * 2.3) * 0.006;      // (it moves when the wind gets under it)
  ctx.save(); ctx.translate(gx + 1, gy); ctx.rotate(0.1 + sag);
  ctx.fillStyle = '#5a4026'; ctx.fillRect(0, -60, 28, 60); ctx.fillStyle = '#74552f'; for (let q = 0; q < 28; q += 7) ctx.fillRect(q, -60, 1, 60);
  ctx.fillStyle = '#3a2a1c'; ctx.fillRect(0, -50, 28, 3); ctx.fillRect(0, -14, 28, 3); ctx.fillRect(27, -60, 1, 60); ctx.fillStyle = '#8d9094'; for (let q = 3; q < 28; q += 7) { ctx.fillRect(q, -49, 1, 1); ctx.fillRect(q, -13, 1, 1); }
  ctx.restore();
  ctx.save(); ctx.translate(gx + gw + 12, gy + 2); ctx.rotate(-0.16);
  ctx.fillStyle = '#4f3a22'; ctx.fillRect(0, -58, 26, 58); ctx.fillStyle = '#6a4e2c'; for (let q = 0; q < 26; q += 7) ctx.fillRect(q, -58, 1, 58);
  ctx.fillStyle = '#34261a'; ctx.fillRect(0, -48, 26, 3); ctx.fillRect(0, -13, 26, 3);
  ctx.restore();
  // the street: paved once, and the weeds through it
  E.paving(gy, '#a89c7c', 'rgba(60,44,20,.2)');
  for (let i = 0; i < 16; i++) { const x = (i * 149 + 31) % 580, y = gy + 4 + (i * 23) % 50; R(x, y - 3, 1, 4, '#5f7f3f'); R(x + 1, y - 2, 1, 3, '#7a9a4b'); R(x - 1, y - 1, 1, 2, '#4f6f35'); }
  // what has come down and been left where it fell: tiles, a jar, a cart with one wheel
  for (const [tx, ty] of [[96, 134], [104, 137], [88, 138], [420, 135], [431, 138], [200, 133]]) { R(tx, ty, 6, 2, '#b5522e'); R(tx, ty, 6, 1, '#d87650'); R(tx + 1, ty + 2, 5, 1, 'rgba(0,0,0,.2)'); }
  E.amphora(150, 134, '#9a5c34'); R(158, 131, 6, 3, '#9a5c34'); R(158, 131, 6, 1, '#b8703c'); R(165, 133, 3, 1, '#8a5028');
  { const x = 470, y = 140; R(x - 4, y, 58, 2, 'rgba(0,0,0,.22)'); ctx.save(); ctx.translate(x, y); ctx.rotate(0.09); ctx.fillStyle = '#6e5230'; ctx.fillRect(0, -16, 46, 8); ctx.fillStyle = '#8a6a3a'; ctx.fillRect(0, -16, 46, 1); ctx.fillStyle = '#4a3620'; ctx.fillRect(0, -9, 46, 1); ctx.fillRect(44, -22, 2, 8); ctx.fillRect(0, -22, 2, 8); ctx.fillRect(-18, -13, 18, 2); ctx.restore();
    for (let a = 0; a < 16; a++) { const an = a / 16 * Math.PI * 2; R(x + 36 + Math.round(Math.cos(an) * 8), y - 8 + Math.round(Math.sin(an) * 8), 2, 2, '#4a3620'); } for (let a = 0; a < 4; a++) { const an = a / 4 * Math.PI; for (let q = -7; q <= 7; q += 2) R(x + 37 + Math.round(Math.cos(an) * q), y - 7 + Math.round(Math.sin(an) * q), 1, 1, '#5e4426'); } }
  // the rain coming off the wall's coping, and through the roofs
  if (!still) { ctx.fillStyle = 'rgba(214,230,246,.7)'; for (let q = 0; q < 42; q++) { const x = 6 + q * 14 + (q * 5) % 7; if (x > gx - 8 && x < gx + gw + 8) continue; const p = (T * (1.5 + (q % 3) * 0.3) + q * 0.137) % 1; ctx.fillRect(x, Math.round(wt + p * (gy - wt)), 1, 3); if (p > 0.9) ctx.fillRect(x - 1, gy, 3, 1); } }
  // you come up the street with the mule, and stop
  const k = still ? 1 : clamp(u / 4.5, 0, 1), e = k * k * (3 - 2 * k), yx = -20 + e * 236, moving = !still && k < 1;
  cineMule(E, yx - 46, 172, 1, moving ? T * 9 : 0);
  for (let q = 0; q < 10; q++) R(Math.round(yx - 30 + q * 3), 155 + Math.round(Math.sin(q / 9 * Math.PI) * 4), 2, 1, '#5e4426');
  cineYou(E, yx, 170, 1, { moving, walk: T * 9, item: 'staff', cloak: true });
} };

// ---------- the pit, from inside it ----------
// Seen from the sand, looking across at the far side: the fence, the bank of earth behind it with its benches, the way
// in. Empty, with the man who rakes it; or on a games day, with the town on every bench and two men at work.
function cinePit(E, full) {
  const { R, T } = E, ctx = E.ctx(), still = cineStill(), u = cineU(), W = { c: '#7a5a34', d: '#5e4426', l: '#94703f' };
  // the bank the town sits on, and its benches: four rows, each further back and higher
  for (let r = 3; r >= 0; r--) {
    const y = 84 - (r + 1) * 11, x0 = 14 + r * 12, w = 562 - r * 24;
    R(x0, y + 3, w, 12, r % 2 ? '#7c7446' : '#868050'); R(x0, y + 3, w, 1, 'rgba(255,244,200,.14)');
    R(x0, y, w, 3, '#8a6a3a'); R(x0, y, w, 1, '#a8834a'); R(x0, y + 2, w, 1, '#5e4426'); for (let x = x0 + 8; x < x0 + w - 4; x += 34) R(x, y + 3, 2, 6, '#5e4426');
    if (full) for (let x = x0 + 5, n = 0; x < x0 + w - 8; x += 8, n++) {      // the town, shoulder to shoulder; a few of them always on their feet
      if (x > 268 - r * 4 && x < 322 + r * 4 && r === 0) continue; if ((n * 7 + r * 5) % 11 === 0) continue;
      const up = still ? 0 : Math.sin(T * (2.2 + (n % 5) * 0.5) + n * 1.7 + r) > 0.72 ? 2 : 0, sk = TOWN_SKINS[(n + r) % 4], tu = TOWN_TUNICS[(n * 3 + r * 2) % 9];
      R(x + 1, y - 9 - up, 4, 4, sk); R(x + 1, y - 10 - up, 4, 1, (n + r) % 3 ? '#2a1c14' : '#6a4a2a'); R(x, y - 5 - up, 6, 5 + up, tu); R(x, y - 5 - up, 1, 5 + up, shade(tu, 0.75));
      if (up) { R(x - 1, y - 9 - up, 1, 4, sk); R(x + 6, y - 9 - up, 1, 4, sk); }      // and their arms up
    }
  }
  for (let i = 0; i < 6; i++) { const x = 44 + i * 100; R(x, 16, 1, 26, '#5a4326'); R(x + 1, 16 + (still || Math.sin(T * 4 + i) > 0 ? 0 : 1), 8, 4, ['#8a2a20', '#c9a21e', '#2f6db8'][i % 3]); }
  // the fence, the length of the far side, and the way in under its beam
  for (let x = 0; x < 590; x += 6) { const hgt = 38 + ((x * 7) % 5), c = (x / 6) % 3 ? W.c : shade(W.c, 0.9); R(x, 124 - hgt, 6, hgt, c); R(x, 124 - hgt, 1, hgt, W.l); R(x + 5, 124 - hgt, 1, hgt, W.d); if ((x * 13) % 7 === 0) R(x + 2, 124 - hgt + 12 + (x % 11), 2, 3, W.d); }
  R(0, 96, 590, 3, W.d); R(0, 96, 590, 1, W.l); R(0, 112, 590, 3, W.d); R(0, 112, 590, 1, W.l);
  R(272, 88, 46, 36, '#120c0a'); R(266, 84, 58, 5, W.d); R(266, 84, 58, 1, W.l); R(268, 88, 4, 36, W.l); R(318, 88, 4, 36, W.l);
  R(290, 78, 10, 7, '#e8e2d2'); R(292, 80, 2, 2, '#1c1410'); R(296, 80, 2, 2, '#1c1410'); R(293, 83, 4, 1, '#1c1410');
  if (full) sceneBunting(ctx, T, 30, 560, 64, E.wx);
  // the sand: raked in long rows when nobody has been on it, and never quite clean
  R(0, 124, 590, 66, '#d6bc86'); R(0, 124, 590, 3, 'rgba(60,40,14,.28)'); R(0, 127, 590, 4, 'rgba(60,40,14,.10)');
  for (let i = 0; i < 90; i++) R((i * 97) % 586, 130 + (i * 53) % 58, 3 + (i % 3) * 2, 1, i % 3 ? 'rgba(120,90,40,.16)' : 'rgba(255,246,214,.2)');
  for (const [sx, sy, sw] of [[190, 150, 22], [372, 166, 30], [318, 140, 14], [96, 172, 18]]) for (let dy = -2; dy <= 2; dy++) { const w = Math.round(sw * Math.sqrt(1 - (dy * dy) / 6)); R(sx - w, sy + dy, w * 2, 1, 'rgba(110,40,24,.2)'); }      // what the rake does not get out
  if (!full) {
    const rx = still ? 330 : 120 + ((u * 9) % 380), ry = 158;      // he works across it, and the rows behind him are fresh
    for (let y = 134, h = 3; y < 188; y += h + 2, h++) { R(0, y, 590, 1, 'rgba(120,90,40,.13)'); if (y > 148 && y < 170) R(0, y + 1, Math.max(0, rx - 12), 1, 'rgba(255,246,214,.22)'); }
    E.P(rx, ry, 1, { tunic: '#8a8a8a', hair: '#6a6a6a', skin: '#c9966c', item: 'broom', sweep: !still && Math.sin(T * 3) > 0, moving: !still, walk: T * 4 });
    for (const [bx, by] of [[150, 85], [412, 84], [430, 85]]) { const hop = still ? 0 : Math.sin(T * 1.3 + bx) > 0.9 ? 1 : 0; R(bx, by - 3 - hop, 4, 3, '#1c1814'); R(bx + 3, by - 4 - hop, 2, 2, '#1c1814'); R(bx + 5, by - 3 - hop, 1, 1, '#5a5046'); }      // crows on the fence
    R(70, 126, 3, 30, '#4a3a28'); R(62, 130, 19, 3, '#4a3a28'); R(70, 126, 1, 30, '#6a543a'); R(64, 154, 15, 2, 'rgba(0,0,0,.2)');      // the post they practise against, left out
    return;
  }
  for (let i = 0; i < 26; i++) R((i * 211 + 40) % 580, 134 + (i * 29) % 50, 5 + (i % 3) * 3, 1, 'rgba(120,90,40,.2)');      // trodden, not raked
  // two men at it, going round each other; and the man with the staff who says when it is over
  const a = still ? 0.5 : u * 0.5, cx = 295 + Math.sin(a * 0.7) * 26, gap = 20 + Math.sin(a * 2.3) * 5, lunge = !still && Math.sin(u * 2.1) > 0.86 ? 4 : 0;
  const man = (x, d, tunic, skin, crest) => {
    x = Math.round(x);
    E.P(x, 164, d, { tunic, skin, hair: '#2a1c14', item: 'sword', moving: !still, walk: T * 7 + (d > 0 ? 0 : 2) });
    R(x - 3, 127, 6, 4, '#8d9094'); R(x - 3, 127, 6, 1, '#c1c7cc'); R(d > 0 ? x + 1 : x - 3, 130, 2, 2, '#3a3a40'); R(x - 1, 125, 2, 2, crest);      // a helmet, and its crest
    R(d > 0 ? x - 7 : x + 3, 141, 4, 13, shade(tunic, 0.8)); R(d > 0 ? x - 7 : x + 3, 141, 4, 1, '#c9a21e'); R(d > 0 ? x - 6 : x + 4, 146, 2, 3, '#c9a21e');      // and a shield on the other arm
  };
  man(cx - gap + lunge, 1, '#8a2a20', '#c9966c', '#c23b2e'); man(cx + gap, -1, '#2f5a8a', '#d9a57c', '#e8e2d2');
  if (!still) { ctx.globalAlpha = 0.5; for (let q = 0; q < 4; q++) { const p = (T * 1.4 + q / 4) % 1; R(cx - 10 + q * 6 + p * 5, 164 - p * 7, 2 + Math.round(p * 2), 1, '#ecd9a8'); } ctx.globalAlpha = 1; }
  E.P(Math.round(cx + 74), 156, -1, { tunic: '#f1ead8', hair: '#8a8478', item: 'staff' });
}
PLACE_SCENES.cine_pit = { wild: true, draw(E) { cinePit(E, false); } };
PLACE_SCENES.cine_pit_full = { wild: true, draw(E) { cinePit(E, true); } };

// ---------- showing it ----------
const CINE_FADE = 520;      // how long a picture takes to go, and the next to come, in thousandths of a second

function cineFit() {
  if (!cine) return;
  const cv = cine.cv, w = cv.getBoundingClientRect().width * (window.devicePixelRatio || 1);
  if (!(w > 8)) return;
  const k = Math.max(2, Math.min(6, Math.ceil(w / 590 - 0.04)));
  if (cv.width !== 590 * k) { cv.width = 590 * k; cv.height = 190 * k; cine.painted = -1; }
}
function cinePaint(T) {
  const sc = cine.list[cine.i], cv = cine.cv, P = sc.pose, keep = P ? { fame: G.fame, won: G.won, shuts: G.shuts, day: G.day } : null;
  yardForce = sc.force;
  try {
    if (P) { G.fame = P.fame; G.won = false; G.shuts = []; if (P.games) G.day += daysToGames(); }      // (what the picture is to show, for as long as it takes to paint)
    if (sc.key === 'ludus') drawYard(cv, T); else drawPlace(cv, T, sc.key);
  } finally { if (keep) Object.assign(G, keep); }
}
function cineFrame(ts) {
  if (!cine) return;
  cine.raf = requestAnimationFrame(cineFrame);
  if (cine.hold || ts - cine.last < 30) return;
  cineFit();
  if (cine.still && cine.painted === cine.i) return;      // held still: each picture is painted when it comes, and not again
  cine.last = ts;
  try {
    if (cine.still) { cinePaint(40); cinePaint(40); cine.painted = cine.i; }      // (twice: a room knows where its lamps are only once it has been painted)
    else cinePaint(ts / 1000);
  } catch (e) { console.error(e); cineEnd(true); }      // a picture that cannot be painted does not keep anybody from the game
}
// The line under the picture, the marks that say how far through it is, and the name of the game on the last.
function cineWrite() {
  const sc = cine.list[cine.i], el = cine.el;
  el.querySelector('#cineText').textContent = sc.text();
  el.querySelector('.cinestage').setAttribute('aria-label', sc.alt);
  el.querySelector('.cinetitle').classList.toggle('on', !!sc.title);
  el.querySelector('.cinepips').innerHTML = cine.list.map((s, i) => `<i class="${i === cine.i ? 'on' : i < cine.i ? 'done' : ''}"></i>`).join('');
  const last = cine.i === cine.list.length - 1, go = el.querySelector('[data-act=cinenext].primary');
  go.firstChild.textContent = last ? (cine.replay ? 'Back to the game' : cine.end) : 'Continue';
  el.querySelector('[data-act=cineskip]').hidden = last;
  el.querySelector('[data-act=cineback]').disabled = cine.i === 0;
}
// To picture i. The one showing goes dark first, unless the same picture stays and only the line under it changes.
function cineGo(i) {
  if (!cine || cine.busy || i < 0) return;
  const L = cine.list;
  if (i >= L.length) return cineEnd();
  const el = cine.el, same = !cine.still && L[i].key === L[cine.i].key && (L[i].same || L[cine.i].same);
  const swap = () => { if (!cine) return; cine.i = i; cine.t0 = performance.now() / 1000; cineWrite(); cine.hold = false; };
  if (cine.still) { swap(); return; }
  cine.busy = true;
  el.classList.add(same ? 'turn' : 'dark');
  setTimeout(() => {
    if (!cine) return;
    cine.hold = !same; swap();
    if (!same) { try { cinePaint(performance.now() / 1000); } catch (e) { /* the next frame says so */ } }
    el.classList.remove('dark', 'turn'); cine.busy = false;
  }, same ? 260 : CINE_FADE);
}
function cinePlay(name, done, replay) {
  const C = CINES[name];
  if (!C || cine || typeof document === 'undefined' || typeof PLACE_SCENES === 'undefined' || typeof drawPlace !== 'function') { if (done) done(); return; }
  const el = document.createElement('div');
  el.id = 'cine'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', C.name);
  const still = typeof ui !== 'undefined' && !!ui.still;
  el.className = still ? '' : 'dark';
  el.innerHTML = `<div class="cinestage" data-act="cinenext" role="img">
      <canvas id="cineCanvas" width="1180" height="380" aria-hidden="true"></canvas>
      <div class="cinetitle" aria-hidden="true">Ludus Magnus</div>
      <div class="cineshade"></div>
    </div>
    <p id="cineText" aria-live="polite"></p>
    <div class="cinebar">
      <button data-act="cineback" aria-label="The picture before">Back</button>
      <span class="cinepips" aria-hidden="true"></span>
      <button data-act="cineskip">Skip<span class="k">Esc</span></button>
      <button class="primary" data-act="cinenext">Continue<span class="k">Enter</span></button>
    </div>`;
  document.body.appendChild(el);
  cine = { list: C.list, end: C.end, el, cv: el.querySelector('#cineCanvas'), i: 0, t0: performance.now() / 1000, done: done || null, replay: !!replay, still, last: 0, painted: -1, busy: false, hold: false, raf: 0, was: yardForce };
  cineWrite(); cineFit();
  cine.raf = requestAnimationFrame(cineFrame);
  if (!still) requestAnimationFrame(() => requestAnimationFrame(() => { if (cine) cine.el.classList.remove('dark'); }));      // it comes up out of the dark
  const go = el.querySelector('[data-act=cinenext].primary'); if (go) go.focus({ preventScroll: true });
}
// Over, or skipped: the dark comes down, the game is put back as it was under it, and the dark lifts.
function cineEnd(now) {
  if (!cine || cine.ending) return;
  const c = cine, el = c.el; c.ending = true; c.busy = true;
  const finish = () => {
    cancelAnimationFrame(c.raf); cine = null; yardForce = c.was || null;
    const y = document.getElementById('yard'); if (y) y._drawnW = 0;      // (the yard is painted afresh, at its own hour)
    el.classList.add('gone');
    setTimeout(() => el.remove(), c.still || now ? 0 : 700);
    if (typeof startYard === 'function') startYard();
    if (c.done) c.done();
  };
  if (c.still || now) { finish(); return; }
  el.classList.add('dark', 'out');
  setTimeout(finish, CINE_FADE);
}

// While it is up the keys are its own: Enter, Space and Right go on, Left goes back, Escape skips, Tab goes round its
// buttons, and nothing reaches the game under it.
if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
  if (!cine) return;
  if (e.ctrlKey || e.altKey || e.metaKey) { e.stopImmediatePropagation(); return; }
  const at = document.activeElement, onBtn = !!at && at.tagName === 'BUTTON' && cine.el.contains(at);
  if (e.key === 'Tab') {
    const btns = [...cine.el.querySelectorAll('button:not(:disabled):not([hidden])')], i = btns.indexOf(at);
    e.preventDefault(); e.stopPropagation();
    if (btns.length) btns[(i + (e.shiftKey ? btns.length - 1 : 1) + btns.length) % btns.length].focus();
    return;
  }
  e.stopImmediatePropagation();      // (this file is read before main.js, so this is heard first: not even the menu's Escape, which listens where this does, hears it)
  if ((e.key === 'Enter' || e.key === ' ') && onBtn) return;      // the button he is on takes it
  if (e.repeat) { e.preventDefault(); return; }
  if (e.key === 'Escape') { e.preventDefault(); cineEnd(); }
  else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); cineGo(cine.i + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); cineGo(cine.i - 1); }
}, true);
if (typeof addEventListener === 'function') addEventListener('resize', () => { if (cine) cine.painted = -1; });
