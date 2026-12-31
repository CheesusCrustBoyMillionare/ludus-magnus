'use strict';
// The ludus yard: a living picture of your school on the Ludus tab.
// Only what belongs to the school stands here: barracks, infirmary, baths, granary and stables, each growing with its
// level, and the outer wall and street gate with your fame. Staff appear when hired, and your fighters do whatever you have set them to.
// Drawn on a 590x190 grid at 2 canvas pixels per unit, using the arena's fighter sprites.

const YARD = { W: 590, H: 190, S: 2, GY: 128 };
let yardRaf = 0, yardLast = 0;
let yardLayer = null, yardMask = null;      // off-screen canvases: the scene without its sky, and the shape of it
let yardHits = [];          // click targets: { x0, x1, y0, y1, fighter | tab }
let yardPrev = 0;           // when the yard was last drawn, to step the people in it
const yardAgents = {};      // staff and resting fighters who move about: where they are and what they are doing
let yardBirds = null;
// The hens of the yard: how far each has been put off its round by the lanista or a kick (x, y), how much of a flight
// from him it has left (fly, in seconds) and which way that goes (vx, vy); and, kicked, how high it is (z), how fast it
// goes up (vz) and how far it has turned over (spin). The feathers a kick knocks out of one lie in yardFeathers.
const HEN_FLY = 0.75, yardHens = [0, 1, 2].map(() => ({ x: 0, y: 0, fly: 0, vx: 0, vy: 0, t: 0, kick: false, z: 0, vz: 0, spin: 0 }));
const yardFeathers = { list: [], t: 0 };
let yardForce = null;
let yardSel = null;         // where the fighter whose dossier is open stands in the yard, this frame
// The master, standing with nothing to do, looks over his shoulder every so often: a second or so in every nine.
const guestGlance = T => ((T * 0.11 + 0.2) % 1) > 0.87;
// What stands on the sand of the yard just now, and is walked round and not through: [x0, y0, x1, y1] about the feet of
// each, noted as the picture is painted (stands, in drawYard) and asked after by guestRects, places.js.
let yardSolid = [];
const YARD_GUEST = { y: YARD.GY + 6 };      // how far up the yard the lanista may walk (as GUEST has it for each place, places.js)
const YARD_OFF = 234;      // where the lanista's feet are when the whole of him has walked off the foot of the picture (as GUEST_OFF, in places.js)
const yardGuest = { token: 0, x: 537, y: 136, d: -1, t: 0, walk: 0 };      // the lanista, when he has come in at the gate       // for testing from the console: { weather: 'rain', u: 0.8 } pins the weather and the hour

// Anyone who walks about the yard. He heads for (tx, ty), then waits there.
function yardAgent(key, x, y) {
  return yardAgents[key] || (yardAgents[key] = { gid: +String(key).slice(1) || 0, x, y, tx: x, ty: y, wait: rand(0.5, 3), face: 1, walk: 0, moving: false, act: 'idle', n: 0 });
}
// Returns true once he has arrived and finished waiting, and so needs something new to do.
function agentMove(a, dt, speed, via) {
  const dx = (via ? via.x : a.tx) - a.x, dy = (via ? via.y : a.ty) - a.y, d = Math.hypot(dx, dy);
  if (d > 0.8) {
    const s = Math.min(d, speed * dt);
    a.x += dx / d * s; a.y += dy / d * s; if (Math.abs(dx) > 0.5) a.face = dx > 0 ? 1 : -1;
    a.walk += dt * 9; a.moving = true;
    return false;
  }
  a.moving = false; a.wait -= dt;
  return a.wait <= 0;
}

// The weather changes every 75 seconds: mostly fair, sometimes overcast, rain or wind. Like the hour,
// it is only for show. It fades in and out at each change, and rain leaves the ground wet for a while.
function yardWeather(T) {
  const SLOT = 75, i = Math.floor(T / SLOT), p = (T / SLOT) % 1;
  const kind = n => {
    if (n <= 0) return 'clear';
    const h = Math.abs(Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1;
    const [a, b, c] = [[0.5, 0.7, 0.87], [0.68, 0.82, 0.9], [0.36, 0.6, 0.86], [0.38, 0.66, 0.88]][sceneSeason()];      // spring as it always was; a dry summer; a wet and windy autumn; a grey winter
    return h < a ? 'clear' : h < b ? 'cloud' : h < c ? 'rain' : 'wind';
  };
  let k = kind(i), prev = kind(i - 1), amt = k === 'clear' ? 0 : Math.min(1, p / 0.12, (1 - p) / 0.12);
  let wet = Math.max(k === 'rain' ? Math.min(1, p / 0.3) : 0, prev === 'rain' && k !== 'rain' ? Math.max(0, 1 - p / 0.6) : 0);
  if (yardForce && yardForce.weather) { k = yardForce.weather; amt = k === 'clear' ? 0 : 1; wet = k === 'rain' ? 1 : 0; }
  else if (typeof landFair === 'function' && landFair()) { k = prev = 'clear'; amt = 0; wet = 0; }      // (a place that is being seen on a fair evening, whatever the week is doing: see lands.js)
  // In winter what would be rain is snow: nothing runs or pools, it falls slowly and lies white for a while (white).
  if (k === 'rain' && sceneSeason() === 3) return { kind: 'snow', rain: 0, snow: amt, gust: 0, over: amt * 0.85, wet: 0, white: Math.max(wet, amt) };
  return { kind: k, rain: k === 'rain' ? amt : 0, snow: 0, white: prev === 'rain' && sceneSeason() === 3 ? wet : 0, gust: k === 'wind' ? amt : 0, over: amt * ({ cloud: 0.75, rain: 1, wind: 0.3 }[k] || 0), wet: sceneSeason() === 3 ? 0 : wet };
}

// Whatever is written over a picture (the name of a building on its plaque, what a thing costs, who is waiting) is
// behind whoever stands in it, and never across his face. It is set down when the picture is done, so that the hour
// does not darken it; so it is painted on a sheet of its own (signsBegin: the sheet to paint on), everybody who was
// drawn in the picture is cut out of that sheet (sceneBodies: each of them, as yardPerson was asked for him), and the
// sheet is laid on the picture (signsEnd). (The flame of a lamp is set down the same way, when somebody stands in front
// of the lamp: drawPlace, in places.js.)
let sceneBodies = null, signSheet = null, signRects = [];      // (signRects: where each plaque lies and the line it stands on, for whoever stands behind it)
function signsBegin(main) {
  if (typeof main.getTransform !== 'function' || typeof document === 'undefined') return main;
  const cv = main.canvas; if (!signSheet || signSheet.width !== cv.width || signSheet.height !== cv.height) { signSheet = document.createElement('canvas'); signSheet.width = cv.width; signSheet.height = cv.height; }
  const c = signSheet.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, cv.width, cv.height);
  c.setTransform(main.getTransform()); c.imageSmoothingEnabled = false; signRects = [];
  return c;
}
function signsEnd(main, c, bodies) {
  if (c === main) return main;
  c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out';
  // (whoever stands further up the picture than a plaque is behind it, and is not cut out of it: a man behind the fence does not show through the sign in front of it)
  for (const [x, y, d, o, kind] of bodies) {
    const own = Object.assign({}, o, { light: null, cut: true }), behind = signRects.filter(q => y < q.foot);
    c.save(); if (behind.length) { c.beginPath(); c.rect(-1e4, -1e4, 2e4, 2e4); for (const q of behind) c.rect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0); c.clip('evenodd'); }
    if (kind) yardAnimal(c, kind, x, y, d, own); else yardPerson(c, x, y, d, own);      // (kind: it is an animal)
    c.restore();
  }
  c.globalCompositeOperation = 'source-over';
  const m = main.getTransform(); main.setTransform(1, 0, 0, 1, 0, 0); main.drawImage(signSheet, 0, 0); main.setTransform(m);
  return main;
}
// Whoever is no fighter, wherever a picture shows him whole: a man of the household, the people of the town and of
// the country, the master himself. He is painted by the hand that paints the men on the sand (spriteRects, in
// combat.js): set down as a list of what he is made of, his shape with the dark line round it and what is laid on
// that shape (a fold, a strap, his eye) with none, and then laid on the picture, the line first. X, Y is where he
// stands and d the way he faces. What o says of him:
//   tunic, skin, hair: his colours. long: a woman, her hair down her back (up: put up in a knot; hem: the colour of
//   the band at the foot of her gown). apron, hood, boots: a colour each.
//   item: what he has with him ('staff', 'sword', 'ladle', 'scroll', 'broom', 'bucket', 'pot', 'basket', 'bag',
//   'sack', 'jar', 'hammer'; 'lanista': nothing, but he is somebody, as he is with staff: none of what is read off
//   a man's colours is read off his).
//   shawl: the cloth pinned at the shoulder. robe: the colour of the sash and border on the priest's long robe.
//   stripe, cloak: a colour each, and laurel: the master's stripe down his tunic, a cloak down his back, his wreath.
//   bare: he has nothing on but the cloth round his middle, of this colour. stone: he is a statue, of this colour.
//   bald: his head is, whatever his colours say.
//   seed: he is one of the school's own, and this is the number of his face (faceSeed): his hair and his beard are
//   those of his portrait, as they are on the sand. face 'up': he is looking up at something; 'down': his head is
//   bowed, his eyes on the ground. shut: his eyes are shut. turn: he looks back over his shoulder, and his hands
//   stay at what they were at.
//   moving, walk: he is walking, and how far through his stride he is. sit, hand, held, kick: see below.
//   far: where the hand of his other arm is, the one that is on the far side of him ([x, y], as hand is): it is in
//   his shade and behind his body. aloft: he is up on something that is no ground (a man's shoulders, a rock face),
//   and throws no shadow where his feet are.
//   on: what else he has on him or does, which the scene that asks for him paints: it is called with the two brushes
//   (the first for what is of his shape, the second for what is laid on it), which count from his feet and the way
//   he faces, so that it is of him, in his line and his light, and goes with him as he breathes; and with a third
//   thing, which paints an arm of his from the shoulder out to where it is told his hand is. What the second brush
//   lays on keeps within his shape: only what the picture is seen through (a veil, the string of a bow) hangs off him.
//   light: the light on him, as it is on a fighter (sprLight, in combat.js): an edge of sun, of moon or of fire down
//   the side it comes from, found from the list he was set down as. lightOnly: nothing of him but that light, for
//   whoever lays it on after the rest of the picture. cut: he is taken out of what is under him (signsEnd).
// Who he is besides is read off his colours (hsh), so that he is the same every time he is painted. Of those with
// nothing in their hands one in four is a woman, in a gown to her ankles, and a man may have a beard, a bald head, a
// border on his hem or a cloak; how anybody's hair is cut is read off them too.
function personKind(o) {
  const stone = o.stone || null, skin = stone || o.skin || '#d9a57c', hair = o.hair || '#3a2a1c', tc = stone || o.tunic || (o.bare ? skin : '#8a4a3a');
  const hsh = (tc.charCodeAt(1) * 7 + tc.charCodeAt(3) * 13 + tc.charCodeAt(5) * 29 + hair.charCodeAt(2) * 5 + skin.charCodeAt(4) * 3) % 420;
  const plain = o.seed === undefined && !o.item && !o.apron && !o.staff && !o.sit, woman = !!o.long || (plain && hsh % 4 === 0);
  return { stone, skin, hair, tc, hsh, plain, woman };
}
// His head, set down where the head of one who stands is, with the brushes it is given (U for what is of his shape, V
// for what is laid on it): whoever sits or lies hands it brushes that put it where his own head is. On it his hair as
// it is cut, a woman's put up or worn long, a beard, a hood, a wreath.
function personHead(U, V, o, k) {
  const { skin, hair, hsh, plain, woman } = k, skinD = shade(skin, 0.76), hairD = shade(hair, 0.72), hairL = shade(hair, 1.22), gold = '#c9a21e';
  const own = o.seed !== undefined, sd = own ? o.seed : 0, up = o.face === 'up' ? 1 : 0, dn = o.face === 'down' ? 1 : 0;
  const bald = !!o.bald || (plain && !woman && hsh % 7 === 2), beard = own ? sd % 5 < 2 : plain && !woman && hsh % 5 === 1, crop = hsh % 3;
  const shut = !!o.shut || (!k.stone && Math.sin(performance.now() / 1000 * 1.3 + hsh + sd) > 0.99);                  // (he blinks)
  U(-1, -28, 3, 1, skinD);                                                                                            // his neck
  U(-2, -36, 5, 1, skin); U(-3, -35, 6, 5, skin); U(-2, -30, 5, 1, skin); U(-1, -29, 4 - dn, 1, skin); U(3, -32 - up + dn, 1, 1, skin);      // the crown of his head, his face, his jaw, his chin and his nose
  if (up) U(3, -30, 1, 1, skin);                                                                                      // (looking up, his chin is out; with his head bowed it is drawn in, and his nose is down)
  V(-3, -31, 2, 1, skinD); V(-2, -30, 2, 1, skinD); V(-1, -29, 1, 1, skinD); V(-1, -33, 1, 2, skinD); V(2, -30, 1, 1, skinD); V(2 - dn, -29, 1, 1, shade(skin, 0.86));      // the far side of his jaw in shade, his ear, the corner of his mouth (on his chin, which is drawn in when his head is bowed)
  V(1, -33 - up + dn, 1, 1, shut ? skinD : dn ? shade(skin, 0.5) : '#1c1310');                                        // his eye
  if (dn) V(0, -34, 3, 1, skinD);                                                                                     // (his head bowed: his lids are down, and his brow is in its own shade)
  // Light along the brow, the cheek turned towards us and the tip of the nose. They go with his gaze.
  const skinL = shade(skin, 1.22);
  V(2, -34 - up + dn, 1, 1, skinL); V(1, -32 - up + dn, 2, 1, skinL);
  V(3, -32 - up + dn, 1, 1, shade(skin, 1.1)); V(-1, -33, 1, 1, shade(skin, 1.12));
  if (!dn) V(0, -34 - up, 2, 1, shade(skin, 0.68));
  if (own && sd % 7 === 0) { V(0, -32, 1, 1, shade(skin, 0.62)); V(1, -31, 1, 1, shade(skin, 0.62)); }                // an old scar, down his cheek
  if (beard) { V(0, -30, 2, 1, hair); U(0, -29, 3, 1, hair); V(2, -31, 1, 1, hair); V(0, -29, 2, 1, hairD); V(0, -30, 1, 1, hairL); }
  if (o.hood) {      // his hood up, in rain and in snow: over his hair, round the back of his head to his cheek, and its cape on his shoulders
    const h = o.hood, hD = shade(h, 0.8);
    U(-3, -37, 6, 1, h); U(-4, -36, 8, 1, h); U(-4, -35, 3, 6, h); U(-4, -29, 2, 1, h); V(-4, -35, 1, 7, hD); V(-2, -34, 1, 4, hD); V(-2, -37, 3, 1, shade(h, 1.2)); U(-4, -28, 8, 2, h); V(-4, -27, 8, 1, hD);
    V(-1, -36, 4, 1, shade(h, 1.16)); V(-3, -32, 1, 3, hD); V(-2, -28, 4, 1, shade(h, 1.22));
  }
  else if (woman) {
    U(-2, -37, 4, 1, hair); U(-3, -36, 6, 1, hair); U(-4, -35, 5, 1, hair); V(1, -35, 1, 1, hair); V(-1, -37, 2, 1, hairL);      // parted over her brow
    if (o.up || (!o.long && hsh % 8 === 4)) { U(-5, -35, 2, 3, hair); U(-4, -34, 2, 2, hair); V(-5, -33, 2, 1, hairD); V(-5, -35, 1, 1, hairL); V(-3, -36, 1, 1, gold); }      // put up in a knot behind, with a pin in it (o.up: so she wears it)
    else { U(-4, -34, 2, 4, hair); U(-5, -31, 2, 8, hair); V(-4, -30, 1, 7, hairD); V(-4, -34, 1, 3, hairL); V(-5, -28, 1, 3, shade(hair, 1.12)); U(-5, -23, 1, 1, hair); }        // or worn long, down behind her shoulders
  }
  else if (own && sd % 3 === 1) { const stub = mixHex(skin, hair, 0.42); V(-2, -36, 4, 1, stub); V(-3, -35, 4, 1, stub); V(-3, -34, 1, 2, stub); }      // one of the school's, shaved close: the shadow of what would grow there
  else if (bald) { U(-3, -34, 1, 3, hair); V(-2, -34, 1, 1, hair); V(0, -36, 2, 1, shade(skin, 1.12)); }             // a bald head, with what hair he has round the back of it
  else if (own || crop === 0) {                                                                                       // cropped
    U(-2, -37, 4, 1, hair); U(-3, -36, 6, 1, hair); U(-3, -35, 5, 1, hair); U(-3, -34, 1, 3, hair); V(-2, -34, 1, 1, hair); V(-1, -37, 2, 1, hairL);
    if (own && sd % 7 === 3) { U(-2, -38, 2, 1, hair); U(1, -38, 1, 1, hair); }                                       // (one of the school's: in curls,
    if (own && sd % 3 === 2) { const fall = Math.floor(sd / 9) % 3;                                                   // or worn long: it hangs down, or is pushed back behind his ears, or is drawn up into a knot)
      if (fall === 0) { U(-4, -35, 2, 6, hair); V(-4, -35, 1, 6, hairD); } else if (fall === 1) { U(-4, -36, 1, 3, hair); U(-5, -34, 2, 5, hair); V(-5, -34, 1, 5, hairD); } else { U(-5, -37, 2, 2, hair); V(-5, -36, 1, 1, hairD); } }
  }
  else if (crop === 1) { U(-3, -37, 5, 1, hair); U(-4, -36, 7, 1, hair); U(-4, -35, 5, 1, hair); U(-4, -34, 2, 3, hair); V(-2, -37, 2, 1, hairL); V(-4, -33, 1, 2, hairD); }      // thick, and over his collar
  else { U(-2, -37, 3, 1, hair); U(-3, -36, 5, 1, hair); U(-3, -35, 3, 1, hair); U(-3, -34, 1, 2, hair); V(-2, -37, 2, 1, hairL); }      // thin over his brow
  if (!o.hood && (woman || !(own ? sd % 3 === 1 : bald))) {
    V(-3, -35, 2, 1, hairD); V(-2, -36, 1, 1, shade(hair, 1.13));
  }
  if (o.laurel) { U(-3, -36, 6, 1, '#6f8f48'); U(2, -37, 1, 1, '#6f8f48'); U(0, -37, 1, 1, '#8fb060'); V(-3, -36, 1, 1, '#e8b545'); V(-1, -36, 1, 1, '#b1bd60'); V(2, -37, 1, 1, '#c9cf79'); }      // the master's laurel, tied behind with gold (over his hood too, that he may be known in the rain): of his shape, since a shaved head or a bald one has nothing under it there
}
// What a soldier has on, for whoever asks the painter for him (its on). k says of it: steel, the colour of his
// helmet; knob, the colour of the knob on it, or across, that of a crest from ear to ear, which a centurion wears;
// shield, the colour of the shield on his arm, or slung, of one at his back.
// (shieldOn: the shield on his arm by itself, for whoever is no soldier and has one; c is its colour.)
function shieldOn(P, A, c, slung) {
  // A curved board, edged with brass. Seen over the shoulder it is shorter and turned away.
  const x = slung ? -7 : 3, y = slung ? -23 : -27, h = slung ? 13 : 15, mid = y + (h >> 1);
  const dark = shade(c, 0.58), light = shade(c, 1.24);
  P(x, y, 4, h, c); P(x - 1, y + 1, 1, h - 2, dark);
  A(x, y, 4, 1, '#e4b566'); A(x, y + h - 1, 4, 1, '#9e652f');
  A(x - 1, y + 2, 1, h - 4, '#b47836'); A(x + 3, y + 1, 1, h - 2, dark);
  A(x + 1, y + 1, 1, h - 2, light); A(x, y, 2, 1, '#ffe5a0');
  // Two chevrons meeting at the boss.
  for (const d of [-1, 1]) {
    A(x, mid + 4 * d, 1, 1, '#efb95b'); A(x + 2, mid + 4 * d, 1, 1, '#efb95b');
    A(x + 1, mid + 3 * d, 1, 1, '#ffdc83');
  }
  A(x, mid - 1, 3, 3, '#55301f'); A(x, mid - 1, 2, 2, '#bd6726');
  A(x, mid - 1, 2, 1, '#ffdb83'); A(x, mid - 1, 1, 1, '#fff2c6');
}
function soldierKit(k) {
  const steel = k.steel || '#8d9094', light = shade(steel, 1.48), dark = shade(steel, 0.57), band = shade(steel, 0.82);
  return (P, A) => {
    // The raised ridge on the bowl, the brass brow and the hinged cheek piece.
    P(-2, -38, 4, 1, steel); P(-3, -37, 6, 3, steel); P(-4, -35, 1, 4, steel);
    A(-2, -38, 3, 1, light); A(-3, -37, 1, 2, band); A(-1, -37, 1, 2, light);
    A(2, -37, 1, 2, band); A(-3, -35, 6, 1, dark); A(-2, -35, 4, 1, '#c39347'); A(1, -35, 2, 1, '#ffdf91');
    A(-4, -34, 1, 2, dark); A(-4, -32, 1, 1, light);
    A(-1, -34, 1, 4, band); A(-1, -34, 1, 1, '#ffdb89'); A(-1, -32, 1, 2, light);
    if (k.knob) {
      P(-1, -40, 2, 2, k.knob); A(-1, -40, 1, 1, shade(k.knob, 1.5)); A(0, -39, 1, 1, shade(k.knob, 0.64));
    }
    if (k.across) {
      const red = k.across, tuft = shade(red, 1.28);
      P(-3, -42, 5, 1, red); P(-5, -41, 9, 2, red); P(-2, -39, 4, 1, '#a16a2f');
      A(-3, -42, 4, 1, tuft); A(-5, -40, 9, 1, shade(red, 0.65));
      for (let x = -4; x < 4; x += 3) A(x, -41, 1, 2, tuft);
      A(-1, -39, 2, 1, '#ffe3a0');
    }
    // Overlapping plates leave the sword arm free. The colour of the tunic shows below the belt.
    A(-4, -26, 5, 8, dark); A(-3, -27, 4, 1, light);
    for (let y = -26; y < -18; y += 3) {
      A(-3, y, 4, 2, band); A(-3, y, 4, 1, steel); A(-1, y, 2, 1, light);
    }
    A(-3, -26, 1, 8, '#673826'); A(-3, -25, 1, 1, '#ffcd6a'); A(-3, -20, 1, 1, '#d7913a');
    if (k.slung) shieldOn(P, A, k.slung, true);
    if (k.shield) shieldOn(P, A, k.shield);
  };
}
// A straw hat, for whoever asks the painter for somebody in one (its on).
function strawHat(P, A) {
  // A low crown, bound with a russet ribbon. The weave catches the sun along the brim.
  P(-3, -39, 7, 2, '#c69547'); P(-2, -40, 5, 1, '#ebca80'); P(-6, -37, 13, 1, '#d8ae59');
  A(-2, -39, 5, 1, '#e8c372'); A(1, -40, 2, 1, '#fff1bb'); A(-3, -38, 7, 1, '#873925');
  A(-6, -37, 3, 1, '#92602b'); A(1, -37, 6, 1, '#ffe399');
  for (let x = -3; x <= 3; x += 3) A(x, -37, 1, 1, '#b98038');
}
// What has been set down of somebody (in _spr, as a fighter is: sprPut) is laid on the picture with the brush it is
// given: the dark line first, which is his shape in ink a dot wider and a dot taller, and then himself. A man of
// stone is all of his stone: whatever he would have of another colour is as light or as dark of it.
function personLay(R, stone) {
  const S = _spr, n = S.n, sx = S.x, sy = S.y, sw = S.w, sh = S.h, sc = S.c, si = S.ink;
  for (let i = 0; i < n; i++) if (si[i]) { R(sx[i] - 1, sy[i], sw[i] + 2, sh[i], SPRITE_INK); R(sx[i], sy[i] - 1, sw[i], sh[i] + 2, SPRITE_INK); }
  if (!stone) { for (let i = 0; i < n; i++) R(sx[i], sy[i], sw[i], sh[i], sc[i]); return; }
  const lum = c => { const p = colourOf(c); return p ? p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11 : 128; }, l0 = lum(stone) || 1;
  for (let i = 0; i < n; i++) R(sx[i], sy[i], sw[i], sh[i], shade(stone, Math.round(Math.max(0.6, Math.min(1.3, lum(sc[i]) / l0)) * 50) / 50));
}
function yardPerson(ctx, X, Y, d, o) {
  if (sceneBodies && !o.lightOnly && !o.cut) sceneBodies.push([X, Y, d, o]);
  const only = !!o.light && !!o.lightOnly;
  _spr.n = 0;
  // P: a part of his shape, which has the dark line round it. A: what is laid on his shape, which has none.
  const P = (x, y, w, h, c) => sprPut(d > 0 ? X + x : X - x - w, Y + y, w, h, c, 1), A = (x, y, w, h, c) => sprPut(d > 0 ? X + x : X - x - w, Y + y, w, h, c, 0);
  const k = personKind(o), { stone, skin, tc, hsh, plain, woman } = k, skinD = shade(skin, 0.76), tunicD = shade(tc, 0.72), tunicL = shade(tc, 1.12), leather = '#6b4526', wood = '#7a5a2a', gold = '#c9a21e';
  // His shadow: what is dark under his feet, and the rest of it thrown along the ground. Out of doors by the sun,
  // or the moon: away from it, longer the lower it stands, and hardly any under cloud (sceneSun, sceneLow, sceneDim:
  // the scene that is drawing sets them). Where there is no sky, whoever draws him says (o.cast: which way, dir; how
  // far, ext, of which the first eleven are under him; how dark, a): a place of the town does, under a roof.
  const grounded = !only && !o.cut && !o.aloft;
  if (grounded) {
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(X - 7, Y - 1, 14, 2); ctx.fillRect(X - 5, Y - 2, 10, 1);
    const c = o.cast, ext = c ? c.ext : Math.round(11 + (3 + sceneLow * 16) * sceneDim), dir = c ? c.dir : sceneSun;
    if (ext > 0) { ctx.fillStyle = c ? 'rgba(0,0,0,' + c.a + ')' : 'rgba(0,0,0,' + (0.11 * (0.5 + 0.5 * sceneDim)).toFixed(3) + ')'; ctx.fillRect(dir > 0 ? X - 4 : X + 4 - ext, Y - 1, ext, 2); }
  }
  // The dark contact with the ground belongs only to a foot that bears weight.
  const sole = (x, w) => { if (grounded) { ctx.fillStyle = 'rgba(0,0,0,.23)'; ctx.fillRect(d > 0 ? X + x : X - x - w, Y + 1, w, 1); } };
  const sw = o.moving && !o.sit ? Math.sin(o.walk) : 0, st = sw > 0.38 ? 1 : sw < -0.38 ? -1 : 0;      // his stride: the near leg forward, the legs passing, the near leg back
  // The body rises a little in the middle of each stride; standing, it lifts now and then with a breath (kept, o._ub,
  // so that the light laid on him afterwards is laid on him as he was drawn; and not while his hands are on his work,
  // a hammer or whatever o.hand is laid to, which would come off it by a dot). Sitting, all of him above the stool
  // is six dots lower. U, V: P and A for what is above his belt, which is as high as that.
  const ub = o.sit || stone ? 0 : only && o._ub !== undefined ? o._ub : o.moving ? (Math.abs(sw) < 0.4 ? 1 : 0) : o.item === 'hammer' || o.hand || o.far ? 0 : (Math.sin(performance.now() / 1000 * 1.4 + X * 0.37) > 0.9 ? 1 : 0);
  if (!o.sit) o._ub = ub;
  const lift = o.sit ? 6 : -ub, U = (x, y, w, h, c) => P(x, y + lift, w, h, c), V = (x, y, w, h, c) => A(x, y + lift, w, h, c);
  const HU = o.turn ? (x, y, w, h, c) => U(-x - w, y, w, h, c) : U, HV = o.turn ? (x, y, w, h, c) => V(-x - w, y, w, h, c) : V;      // (the brushes of his head: turned the other way, if he looks back)
  // An arm from his shoulder out to his hand at hx, hy: the sleeve of his tunic with the shade it throws on him,
  // his bare forearm and his hand.
  const arm = (hx, hy) => {
    const n = Math.max(Math.abs(hx - 2), Math.abs(hy + 26), 1), cuff = Math.min(n - 1, Math.max(3, Math.round(n * 0.34))), hangs = hy > -20 && hx <= 2 && !o.bare; let cx = 2, cy = -26;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(2 + (hx - 2) * i / n), y = Math.round(-26 + (hy + 26) * i / n);
      if (hangs && i <= cuff) V(x - 1, y, 1, 2, tunicD);
      U(x, y, 2, 2, i <= cuff ? tc : skin); if (i === cuff) { cx = x; cy = y; }
    }
    if (hy > -24 && !o.bare) V(cx, cy + 1, 2, 1, tunicD);
    // The turned edge of the sleeve, and his knuckles round what he holds.
    if (cuff > 0 && !o.bare) { V(2, -26, 2, 1, tunicL); V(cx, cy, 2, 1, shade(tc, 1.23)); }
    V(hx, hy + 1, 2, 1, skinD); V(hx, hy, 1, 1, shade(skin, 1.24));
  };
  // His other arm, out to where its hand is said to be (o.far): from his far shoulder, all of it in his shade. It is
  // set down before his body, which is in front of it.
  const armFar = (hx, hy) => { const n = Math.max(Math.abs(hx - 1), Math.abs(hy + 26), 1), cuff = Math.min(n - 1, Math.max(3, Math.round(n * 0.34))); for (let i = 0; i <= n; i++) U(Math.round(1 + (hx - 1) * i / n), Math.round(-26 + (hy + 26) * i / n), 2, 2, i <= cuff ? tunicD : skinD); };
  // A fold over the belt and a sliver of light on the shoulder, under his apron or cloak.
  const folds = () => {
    V(-3, -26, 2, 1, tunicL); V(-2, -25, 1, 5, shade(tc, 0.87));
    V(-1, -26, 1, 2, shade(tc, 1.2)); V(0, -24, 1, 4, tunicL);
    V(-3, -20, 3, 1, tunicD);
  };
  // The bib is held by a strap over the shoulder and a knot at the back.
  // A seated worker wears the bottom of it across the lap.
  const apron = gown => {
    const c = o.apron, dark = shade(c, 0.68), lit = shade(c, 1.26);
    V(-1, -27, 1, 3, c); V(-2, -25, 6, 7, c); V(-2, -25, 1, 7, dark);
    V(-1, -25, 5, 1, lit); V(-1, -24, 1, 1, '#a96b34'); V(0, -23, 1, 4, shade(c, 0.87));
    V(-4, -19, 8, 2, dark); V(-3, -19, 7, 1, c); V(-3, -18, 1, 1, lit);
    if (o.sit) { A(1, -16, 7, 5, c); A(1, -16, 6, 1, lit); A(6, -15, 1, 4, dark); return; }
    const hem = gown ? -7 : -12, fold = st + 1;
    V(-3, -17, 1, 3, dark); V(-2, -17, 6, 6, c); V(-2, -17, 1, 6, dark);
    if (gown) { A(-2, -12, 6, 6, c); A(-2, -12, 1, 6, dark); }
    V(-1, -16, 4, 1, dark); V(-1, -15, 4, 1, lit);
    const edge = gown ? A : V;
    edge(fold, -14, 1, hem + 14, lit); edge(fold - 1, -14, 1, hem + 14, shade(c, 0.85));
    edge(-1, hem, 5, 1, dark); edge(2, hem, 1, 1, c);
  };
  // o.sit: he is sitting on a stool, seen from the side, and X, Y is the foot of the stool under him. o.hand is where
  // his hand is, from there and the way he faces (on a table before him, where nothing is said), and o.cup the colour
  // of what is in it (false: nothing).
  if (o.sit) {
    const [hx, hy] = o.hand || [11, -19];
    P(-5, -10, 10, 2, '#6b4f2c'); A(-5, -10, 10, 1, '#8a6a3a'); P(-4, -8, 2, 8, '#4a3520'); P(2, -8, 2, 8, '#4a3520');                               // the stool
    P(5, -9, 3, 9, skinD); P(7, -10, 3, 10, skin); P(7, -2, 5, 2, leather); P(5, -1, 3, 1, leather); A(7, -5, 3, 1, leather); A(10, -2, 2, 1, skin);      // his shins, and his sandals laced up the ankle
    U(-3, -27, 6, 1, tc); U(-4, -26, 8, 10, tc); V(-4, -26, 2, 10, tunicD); V(0, -27, 2, 1, skin); V(-4, -19, 5, 1, leather);                       // his tunic, belted,
    folds(); sole(-4, 2); sole(2, 2); sole(7, 5);
    A(-4, -8, 1, 6, '#785433'); A(2, -8, 1, 6, '#785433'); A(8, -9, 1, 4, shade(skin, 1.16));
    P(1, -16, 8, 6, tc); A(1, -11, 8, 1, tunicD); A(4, -15, 1, 4, tunicD); P(9, -15, 1, 5, skin);                                                    // and down over his lap to the knee
    A(3, -16, 5, 1, tunicL); A(5, -15, 1, 3, tunicL);
    if (o.apron) apron(false);
    personHead(HU, HV, o, k);
    arm(hx, hy - lift);
    if (o.cup !== false) {
      const cup = o.cup || '#c9c2ae';
      P(hx + 1, hy - 2, 4, 4, cup); A(hx + 1, hy - 2, 4, 1, shade(cup, 1.32));
      A(hx + 1, hy + 1, 4, 1, shade(cup, 0.65)); A(hx + 3, hy - 1, 1, 2, shade(cup, 1.24)); A(hx + 1, hy, 1, 1, skin);
    }
  } else {
    const gown = (woman || !!o.robe) && o.kick === undefined && !o.bare;
    // A leg, its thigh at x and its shin at fx, the foot up dots off the ground; near: the nearer of his two.
    const leg = (x, fx, up, near) => {
      const c = near ? skin : skinD;
      if (!up) sole(fx, near ? 5 : 4);
      if (!gown) {
        P(x, -11, 3, 5, c); P(fx, -6, 3, 4 - up, c); A(fx, -4 - up, 3, 1, leather);
        A(x, -11, 3, 2, shade(c, 0.78));
        A(x + 1, -8, 1, 2, shade(c, 1.17)); A(fx + 1, -6, 1, 2 - up, shade(c, 1.14));
      }
      if (o.boots) { P(fx, -4 - up, 3, 2, o.boots); P(fx, -2 - up, near ? 5 : 4, 2, o.boots); A(fx, -4 - up, 3, 1, shade(o.boots, 1.18)); A(fx, -1 - up, near ? 5 : 4, 1, shade(o.boots, 0.75)); return; }      // (boots: a colour, where he is not in sandals)
      P(fx, -2 - up, near ? 5 : 4, 2, leather); A(fx + (near ? 3 : 2), -2 - up, 2, 1, c);                              // his sandal, and his toes out of it
    };
    if (o.kick !== undefined) {      // a kick, o.kick going from 0 to 1 through it: the near leg drawn back, swung out at the height of a hen, and set down again
      const k = o.kick, [fx, fy] = k < 0.35 ? [-4, -4] : k < 0.75 ? [9, -6] : [4, -2];
      leg(-3, -3, 0, false);
      for (let i = 0; i <= 4; i++) P(Math.round(fx * i / 4), Math.round(-12 + (fy - 1 + 12) * i / 4), 3, 3, skin);
      P(fx + (fx > 0 ? 1 : 0), fy, 4, 2, leather); if (fy === -2) sole(fx + 1, 4);
    } else if (st) { leg(st > 0 ? -3 : 0, st > 0 ? -5 : 2, 0, false); leg(st > 0 ? 0 : -3, st > 0 ? 2 : -5, 0, true); }      // walking: one leg forward and one back, the near one and the far one by turns,
    else if (o.moving) { const fwd = Math.cos(o.walk) > 0; leg(-2, -2, fwd ? 0 : 1, false); leg(-1, -1, fwd ? 1 : 0, true); }      // and between the two they pass, the foot that is coming through off the ground
    else { leg(-3, -3, 0, false); leg(0, 0, 0, true); }                                                                // standing
    if (o.far) armFar(o.far[0], o.far[1]);                                                                             // his far arm: where the scene has it,
    else if (o.moving && st && !o.hand && o.item !== 'hammer') U(st > 0 ? 3 : -5, -21, 2, 5, skinD);                  // or swung the other way from the near one
    if (o.bare) {      // nothing on him but the cloth round his middle, knotted before him
      U(-3, -27, 6, 1, skin); U(-4, -26, 8, 10, skin); V(-4, -26, 2, 10, skinD); V(0, -22, 3, 1, shade(skin, 0.88)); V(2, -19, 1, 1, skinD);
      V(-2, -26, 2, 1, shade(skin, 1.21)); V(-1, -25, 1, 2, shade(skin, 1.12)); V(-2, -20, 1, 3, shade(skin, 0.88));
      P(-4, -17, 8, 6, o.bare); P(4, -17, 1, 3, o.bare); A(-4, -17, 8, 1, shade(o.bare, 1.5)); A(-4, -12, 8, 1, shade(o.bare, 0.82)); A(-4, -16, 2, 4, shade(o.bare, 0.9));
    } else {
      U(-3, -27, 6, 1, tc); U(-4, -26, 8, 16, tc); U(4, -13, 1, 3, tc);                                               // his tunic: the shoulders, the body of it, and the hem standing out before him
      V(-4, -26, 2, 16, tunicD); V(-1, -16, 1, 3, tunicD); V(1, -15, 1, 1, tunicL); V(0, -27, 2, 1, skin);            // the back of it in shade, its folds, and the opening at his neck
      folds();
      if (gown) { P(-4, -12, 9, 10, tc); A(-4, -12, 2, 10, tunicD); A(-2, -10, 1, 6, shade(tc, 0.86)); A(-4, -3, 9, 1, o.hem || shade(tc, 1.25)); V(-4, -19, 8, 1, shade(tc, 0.6)); }      // a woman's gown, to her ankles, with a cord under the breast
      else { V(-4, -11, 9, 1, tunicD); V(-4, -18, 8, 1, leather); V(1, -18, 2, 1, gold); }                           // or his belt and its buckle
      // The front fold fans towards the knee as the near leg swings through.
      const pleat = st + 1;
      V(pleat, -14, 1, 3, shade(tc, 1.23)); V(pleat - 1, -14, 1, 3, shade(tc, 0.81));
      if (gown) { A(pleat, -11, 1, 7, tunicL); A(pleat - 1, -10, 1, 7, tunicD); A(-3, -3, 2, 1, shade(o.hem || tc, 1.42)); }
      if (plain && hsh % 3 === 0) { if (gown) A(-4, -4, 9, 1, shade(tc, 1.45)); else V(-4, -12, 9, 1, shade(tc, 1.3)); }      // a border on the hem
      if (o.stripe) V(0, -27, 2, 16, o.stripe);                                                                       // the stripe down the front of it, which the master wears
      if (o.robe) {
        A(-4, -5, 9, 2, o.robe); A(-3, -5, 1, 2, shade(o.robe, 0.65)); A(1, -5, 2, 1, '#f8cb63');
        V(-3, -21, 7, 2, o.robe); V(0, -21, 2, 2, '#dfac42');
      }
      if (o.apron) apron(gown);
    }
    const cl = o.cloak || (!o.shawl && plain && hsh % 6 === 3 ? shade(tc, 0.58) : null);
    if (cl) { U(-5, -27, 3, 14, cl); U(-5, -27, 9, 2, cl); V(-5, -25, 1, 12, shade(cl, 0.8)); V(-4, -26, 1, 9, shade(cl, 1.13)); V(-3, -27, 5, 1, shade(cl, 1.28)); V(-4, -14, 2, 1, shade(cl, 0.6)); V(2, -26, 1, 1, gold); }      // a cloak down his back, pinned at the shoulder
    // One end of a shawl lies down the back. The other crosses the chest under the arm.
    if (o.shawl) {
      const c = o.shawl, dark = shade(c, 0.67), lit = shade(c, 1.23);
      U(-5, -26, 3, 12, c); V(-5, -26, 1, 12, dark); V(-4, -25, 1, 8, lit);
      V(-5, -16, 3, 1, dark); V(-4, -15, 2, 1, lit);
      for (let i = 0; i < 4; i++) {
        const x = -4 + i * 2, y = -26 + i;
        V(x, y, 2, 3, c); V(x, y, 2, 1, lit); V(x, y + 3, 2, 1, dark);
      }
      V(-2, -25, 2, 2, '#ad692e'); V(-2, -25, 1, 1, '#ffe18a');
      if (!o.robe) {
        const hem = gown ? A : V, y = gown ? -5 : -12;
        hem(-4, y, 9, 1, c); hem(-4, y, 2, 1, dark); hem(st + 1, y, 1, 1, lit);
      }
    }
    personHead(HU, HV, o, k);
    const bag = () => { U(-6, -24, 3, 8, '#f2ecd8'); V(-6, -24, 3, 1, '#c9c0aa'); V(-6, -23, 1, 7, '#bca783'); V(-5, -21, 2, 1, '#93724a'); V(-5, -22, 1, 1, gold); for (let q = 0; q < 5; q++) V(1 - q, -26 + q, 1, 1, '#8a7a5a'); };      // (a bag on his back, by a strap over his shoulder: it stays there whatever his hand is at)
    const sack = () => { U(-7, -30, 6, 9, '#c9b48a'); V(-7, -30, 6, 1, '#e0cfa6'); V(-7, -22, 6, 1, '#a8956a'); V(-7, -29, 1, 7, '#937344'); V(-6, -28, 5, 1, '#a28659'); V(-5, -27, 1, 4, '#e3ca95'); V(-4, -25, 1, 3, '#af8f58'); U(-2, -28, 3, 2, skin); V(-2, -28, 2, 1, shade(skin, 1.22)); };      // (and so does a sack over his shoulder, which his other hand has hold of)
    if (o.item === 'hammer') {
      // o.swing, 0..1 through one blow: the hammer is up until 0.42, comes down, lies on the work from 0.5 (which is when
      // whoever paints the sparks paints them) and is lifted again from 0.72. o.hit is where its face comes down, from his
      // feet and the way he faces: the top of the work is the row under it ([12, -18] where nothing is said, the top of a
      // post or of a bench). o.tongs: his other hand holds the work there in tongs, their jaws that far out from him.
      // o.tap: a light blow, the hammer lifted no higher than his head.
      const s = o.swing, [tx, ty] = o.hit || [12, -18], pose = s >= 0.5 && s < 0.72 ? 2 : s >= 0.42 && s < 0.86 ? 1 : 0;
      const hx = pose === 2 ? tx - 6 : pose === 1 ? 6 : o.tap ? 4 : 3, hy = pose === 2 ? ty - 3 : pose === 1 ? (o.tap ? -27 : -31) : o.tap ? -30 : -36;
      if (o.tongs) { U(3, ty - 1, 2, 2, skinD); U(5, ty, o.tongs - 5, 1, '#3a3532'); }
      arm(hx, hy);
      if (pose === 2) { U(hx + 2, hy + 1, 3, 1, wood); U(tx - 1, ty - 4, 3, 4, '#8d9094'); V(tx - 1, ty - 4, 3, 1, '#c1c7cc'); V(tx - 1, ty - 1, 3, 1, '#6f7478'); V(tx + 1, ty - 3, 1, 2, '#dbe0de'); }      // (laid along, its face on the work)
      else if (pose === 1) { U(hx + 1, hy - 2, 1, 3, wood); U(hx + 2, hy - 4, 1, 3, wood); U(hx + 1, hy - 7, 4, 3, '#8d9094'); V(hx + 1, hy - 7, 4, 1, '#c1c7cc'); V(hx + 4, hy - 6, 1, 2, '#dbe0de'); }      // (half way, the head leading)
      else { U(hx, hy - 4, 1, 5, wood); U(hx - 2, hy - 6, 5, 3, '#8d9094'); V(hx - 2, hy - 6, 5, 1, '#c1c7cc'); V(hx + 2, hy - 5, 1, 2, '#dbe0de'); }
    } else if (o.hand) {
      // his arm out to where o.hand says his hand is, from his feet and the way he faces; and o.held, what is in it: a
      // straight thing from his hand to { to }, of the colour c, with a block of the colour tip at the end of it (a blade
      // laid to a wheel; tongs, and the piece in their jaws)
      const [hx, hy] = o.hand;
      arm(hx, hy);
      if (o.held) { const [tx, ty] = o.held.to, n = Math.max(1, Math.abs(tx - hx - 2), Math.abs(ty - hy)); for (let i = 0; i <= n; i++) U(Math.round(hx + 2 + (tx - hx - 2) * i / n), Math.round(hy + (ty - hy) * i / n), 1, 1, o.held.c); if (o.held.tip) U(tx, ty - 1, 4, 2, o.held.tip); }
      if (o.item === 'bag') bag(); if (o.item === 'sack') sack();
    } else if (o.item === 'jar') {      // a jar on his head, and his arm up to steady it
      U(-2, -44, 5, 7, '#b8703c'); U(-1, -46, 3, 2, '#b8703c'); V(-2, -44, 1, 7, '#8a5028'); V(1, -43, 1, 5, '#d08a54');
      V(-1, -46, 3, 1, '#edb87a'); V(-1, -45, 3, 1, '#894322');
      V(-2, -42, 5, 2, '#863723'); V(-1, -42, 3, 1, '#efc381');
      V(-2, -38, 5, 1, '#8a5028'); V(-1, -39, 3, 1, '#d08a54');
      arm(3, -38);
    } else {
      // What he has in his hand, and where his hand is to hold it; with nothing in it his arm hangs, and swings against his stride.
      const it = o.item, grip = { staff: [3, -23], sword: [3, -22], ladle: [3, -21], scroll: [3, -21], broom: [o.sweep ? 4 : 3, -22], bucket: [2, -20], pot: [3, -20], basket: [2, -20] }[it];
      arm(grip ? grip[0] : st > 0 ? -1 : 2 - st, grip ? grip[1] : -17 - Math.abs(st));
      if (it === 'staff') {
        U(5, -38, 1, 38, wood); V(5, -38, 1, 3, '#a8452e'); V(5, -38, 1, 1, '#f4cc74'); V(5, -35, 1, 1, '#e1a34e');
        V(5, -34, 1, 9, '#a77842'); V(5, -24, 1, 4, '#482819'); V(5, -23, 1, 1, skin); V(5, -2, 1, 2, '#4b3930');
      }
      if (it === 'ladle') {
        U(5, -20, 6, 1, wood); V(8, -20, 3, 1, '#b58143');
        U(10, -20, 5, 2, '#65524a'); U(11, -18, 3, 1, '#493630');
        V(10, -20, 5, 1, '#dce2dc'); V(12, -19, 2, 1, '#b6a291');
      }
      if (it === 'bag') bag();
      if (it === 'scroll') {
        U(4, -22, 6, 3, '#e6c996'); V(4, -22, 6, 1, '#fff4d5'); V(9, -21, 1, 2, '#997448');
        V(6, -22, 2, 3, '#a82f23'); V(6, -21, 1, 1, '#ffb744'); V(4, -20, 1, 1, skin);
      }
      if (it === 'bucket') {
        U(3, -18, 2, 1, '#473125'); U(2, -17, 4, 1, '#473125');
        U(1, -16, 1, 3, '#473125'); U(6, -16, 1, 3, '#473125');
        U(1, -14, 6, 5, wood); V(1, -14, 6, 1, '#5aa0d0'); V(2, -14, 3, 1, '#a4dcec');
        V(2, -13, 1, 3, '#b48748'); V(5, -13, 1, 3, '#50371d'); V(1, -11, 6, 1, '#5e4426'); V(2, -11, 2, 1, '#a3947c');
      }
      if (it === 'pot') { U(3, -22, 7, 5, '#2e2a28'); U(2, -23, 9, 1, '#4a4440'); U(4, -24, 5, 1, '#e8e0d0'); V(3, -23, 7, 1, '#968777'); V(7, -22, 2, 3, '#60514b'); V(7, -22, 1, 1, '#b19d87'); V(3, -20, 2, 1, skin); V(3, -19, 1, 1, skinD); }
      if (it === 'sword') {
        // Keep the bright edge clear of his face and the rim of a shield.
        U(6, -37, 1, 15, '#f1f0dc'); U(5, -35, 1, 13, '#8594a3'); V(5, -25, 1, 3, '#596570');
        U(4, -23, 3, 1, '#a96a2b'); V(4, -23, 2, 1, '#ffcf6a');
        U(5, -22, 1, 3, '#583322'); U(4, -19, 2, 1, '#d29746'); V(4, -19, 1, 1, '#ffe08a');
      }
      if (it === 'broom') {
        const x = o.sweep ? 6 : 5;
        U(x, -24, 1, 21, wood); V(x, -21, 1, 8, '#a97a42');
        U(x - 1, -5, 3, 3, '#bc873d'); U(x - 2, -3, 6, 3, '#cf9f4b');
        V(x - 1, -4, 3, 1, '#863520'); V(x - 2, -1, 6, 1, '#906439');
        V(x - 1, -3, 1, 3, '#efce81'); V(x + 1, -3, 1, 2, '#94602a'); V(x + 2, -2, 1, 2, '#e4c16e');
      }
      if (it === 'basket') {
        const fruit = ['#c23b2e', '#6f9a3a', '#e8d27a'][hsh % 3];
        U(3, -19, 7, 5, '#b8904a'); V(3, -19, 7, 1, '#eec477'); V(3, -17, 7, 1, '#8a6a30'); V(3, -15, 7, 1, '#82532b');
        for (let x = 4; x < 10; x += 2) { V(x, -17, 1, 2, '#daaa55'); V(x - 1, -18, 1, 1, '#8a5a30'); }
        U(4, -21, 5, 2, fruit); V(6, -21, 1, 2, shade(fruit, 0.56)); V(4, -21, 1, 1, shade(fruit, 1.46)); V(7, -21, 1, 1, shade(fruit, 1.34));
      }
      if (it === 'sack') sack();
    }
  }
  // The dust a foot kicks up as he walks.
  if (grounded && o.moving && !o.sit && Math.abs(sw) > 0.86) { ctx.fillStyle = sceneFoot === 2 ? 'rgba(250,252,255,.75)' : sceneFoot === 1 ? 'rgba(196,214,232,.5)' : 'rgba(214,190,140,.5)'; ctx.fillRect(d > 0 ? X - 9 : X + 7, Y - 2, 2, 1); ctx.fillRect(d > 0 ? X - 11 : X + 10, Y - 3, 1, 1); }
  if (o.on) o.on((x, y, w, h, c) => (y <= -11 ? U : P)(x, y, w, h, c), (x, y, w, h, c) => (y <= -11 ? V : A)(x, y, w, h, c), arm);      // what the scene says he has on besides: whatever of it begins at his hem or over it goes with his body as that rises
  // He is laid on the picture. (o.cut: all of him and his line are taken out of what is under him.)
  if (!only) personLay(o.cut ? (x, y, w, h) => { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); } : (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }, stone);
  if (o.light) sprLight(ctx, o.light);
  if (sceneCold && !only && !o.sit && !stone) sceneBreath(ctx, X + d * 4, Y - 30 - ub, d, hsh, !!o.moving);      // in winter, out of doors, he breathes a cloud
}

// ---------- the animals of the scenes ----------
// Whatever goes on four legs and is seen whole in a picture (the yard, a place of the town, a landmark, a room, an
// opening picture) is painted by yardAnimal, in the hand of the beasts on the sand: a dot at a time on their sheet
// and with their brushes (bsPut … bsMap and bsLeg, in combat.js), and handed on a row at a time (beastRows), so that
// it has the dark line of the people it stands among and their light. It is drawn to a man's measure, as they are:
// he stands 38 high, and a mule's back comes to his chest and its ears as high as his head, a sheep's back and a
// great dog's to his thigh, and a cat sits no higher than his shin. The four that fight (a wolf, a boar, a bear, a
// lion) are the figures of the sand themselves, on their feet (beastStands).
// How each of the others is built is in ANIMALS, on the measures BEAST_ART and BEAST_FORM are written in (bw, bh,
// lh; top, bot, hip, sho, rest, hind, fore, hock, back, paw, tall, stride, lift, legs), and besides those: apart, how
// far before their places the two far feet stand; neck, where its neck comes out of it (how far behind its chest, how
// far below its back) and how thick it is there; mane, how thick the hair along its neck; up, its head as it carries
// it, dot for dot (rows, as BEAST_HEAD has them), with at, where the corner of that lies from the end of its chest
// and the top of its back, join, where in it the neck comes and how thick, and eye; down, the same for its head let
// down to the grass (at: from its chest, and from the ground); ears and tail, which paint those; round, the lights on
// its haunch and its shoulder; lid, its eye shut, and shag, what hangs under a goat; lies and low, how it
// lies on its belly with its head up, and asleep, the whole of it lying asleep, dot for dot; loads, what can be put
// on it; col, its colour where none is said, and coats, the three coats that colour makes (its own, a pale one and a
// third: a mane and a tail, the ears of a dog, the face and legs of a sheep). The cat also sits and curls up.
const ANIMALS = (() => {
  const HOOF = BT.hoof, hoofed = [[4, 3, 3, 2, HOOF], [2, 1, 2, 1, HOOF]], pawed = [[4, 3, 4, 3, 12], [2, 1, 2, 1, 10]];
  const longFace = {
    up: { at: [1, -6], join: [2.5, 2, 6.5], eye: [4, 2], rows: [
      '..455......', '.45554.....', '.445y54....', '34444554...', '334444454..', '.33444445..', '..3344445..', '...334cde..', '....3cddde.', '.....cddn..', '......ckk..'] },
  };
  longFace.down = { at: [6, 0], join: [1.5, 1.5, 6.5], eye: [4, 2], rows: [
    '.3455...', '345554..', '3445y54.', '34444554', '.3444454', '.3344445', '..344445', '..334445', '...34cde', '...3cdde', '....cddn', '.....kk.'] };
  // what is put on a mule or a horse (P for what is of its shape, A for what is laid on it; top: the row of its back)
  const loads = {
    pack: (P, A, top) => { P(-9, top - 6, 17, 8, '#c9b48a'); A(-9, top - 6, 17, 1, '#e0cfa6'); A(-9, top + 1, 17, 1, '#a8956a'); A(-4, top - 6, 1, 11, '#5e4426'); A(3, top - 6, 1, 11, '#5e4426'); P(-6, top - 9, 11, 3, '#8a6a3a'); A(-6, top - 9, 11, 1, '#a8834a'); },      // a pack roped on, and a roll on top of it
    panniers: (P, A, top) => { P(-5, top - 1, 9, 2, '#6b4f2c'); A(-6, top + 2, 10, 8, '#8a6a3a'); A(-6, top + 2, 10, 1, '#a8834a'); for (let q = 0; q < 5; q++) A(-6 + q * 2, top + 4, 1, 5, '#7a5a2e'); A(-6, top + 9, 10, 1, '#5e4426'); },      // a basket at its side, hung from a tree over its back
    cloth: (P, A, top, o) => { const c = o.cloth || '#a8452e'; P(-6, top - 1, 11, 2, shade(c, 0.8)); A(-7, top + 1, 13, 5, c); A(-7, top + 1, 13, 1, shade(c, 1.18)); A(-7, top + 6, 13, 1, '#e8b545'); },      // a saddle cloth, with a border
    harness: (P, A, top) => { A(8, top + 1, 2, 9, '#4a3420'); A(9, top + 2, 1, 7, '#8a6a3a'); A(-13, top + 6, 21, 1, '#4a3420'); },      // a collar, and the traces back to a cart
  };
  // A mule carries the same loads on a smaller back. The cloth under the pack keeps the
  // ropes off its coat. The two straps pass round the roll and buckle against the bale.
  const muleLoads = {
    pack(P, A, top) {
      loads.pack(P, A, top);
      A(-8, top + 2, 15, 5, '#722c28'); A(-8, top + 2, 15, 1, '#4f251e');
      A(-7, top + 3, 13, 2, '#ae4931'); A(-7, top + 5, 13, 1, '#f2b351');
      A(-9, top - 5, 2, 6, '#997049'); A(-8, top - 5, 1, 4, '#b58c5b');
      A(-7, top - 5, 14, 1, '#f9dfab'); A(7, top - 5, 1, 6, '#956039');
      A(-7, top, 14, 2, '#a57849'); A(-6, top, 12, 1, '#dca86d');
      for (let i = 0; i < 3; i++) {
        A(-3 + i, top - 4 + i, 2, 1, '#9d6c42'); A(1 - i, top - 4 + i, 2, 1, '#fff0c5');
      }
      A(-1, top - 2, 2, 2, '#70442a'); A(-1, top - 2, 1, 1, '#efcc85');
      A(-6, top - 7, 11, 1, '#30515a'); A(-5, top - 9, 9, 1, '#91c2b1'); A(-6, top - 8, 11, 1, '#528c89');
      for (const x of [-5, 3]) {
        A(x, top - 9, 2, 13, '#61301f'); A(x, top - 9, 1, 11, '#aa6132');
        A(x, top - 4, 2, 2, '#8c481d'); A(x, top - 4, 2, 1, '#ffd675'); A(x + 1, top - 3, 1, 1, '#e6a544');
        A(x, top + 3, 1, 1, '#efb454');
      }
    },
    // A clay flask and a folded wrap show above the lip of the basket.
    panniers(P, A, top) {
      A(-6, top + 2, 10, 8, '#8a6a3a');
      P(-5, top - 3, 5, 4, '#ad542c'); P(-4, top - 5, 3, 2, '#763620');
      A(-4, top - 5, 3, 1, '#ffbc6a'); A(-4, top - 3, 2, 3, '#ec8b46'); A(-4, top - 2, 1, 1, '#ffde92');
      P(0, top - 3, 5, 4, '#224552'); A(1, top - 3, 3, 1, '#94c7af'); A(0, top - 2, 5, 1, '#468887');
      A(-7, top + 1, 12, 2, '#633b1c'); A(-7, top + 1, 12, 1, '#f4bc62');
      // A strip passes in front of every other upright. The next strip passes behind it.
      for (let row = 0; row < 5; row++) {
        const straw = row % 2 ? '#c68139' : '#f4c575';
        for (let x = -4 + row % 2 * 2; x < 2; x += 4) A(x, top + 3 + row, 2, 1, straw);
      }
      A(-6, top + 8, 10, 2, '#542f1a'); A(-5, top + 8, 8, 1, '#bf7d3e');
      for (const x of [-5, 2]) {
        A(x, top - 1, 1, 10, '#653820'); A(x, top + 1, 1, 2, '#a75629'); A(x, top + 3, 1, 1, '#ffdf89');
      }
    },
    // A patterned border and three short tassels. The colour belongs to the scene.
    cloth(P, A, top, o) {
      loads.cloth(P, A, top, o);
      const c = o.cloth || '#a8452e', fold = shade(c, 0.64);
      A(-7, top + 1, 1, 6, fold); A(5, top + 1, 1, 6, fold);
      A(-5, top, 9, 1, shade(c, 1.46)); A(-5, top + 2, 1, 3, shade(c, 0.83)); A(3, top + 2, 1, 3, shade(c, 1.22));
      A(-7, top + 5, 13, 1, fold); A(-7, top + 7, 13, 1, fold);
      for (const x of [-6, -1, 4]) {
        A(x, top + 3, 1, 1, '#ffd575'); A(x - 1, top + 4, 3, 1, '#d98e32'); A(x, top + 4, 1, 1, fold);
        A(x, top + 5, 1, 1, '#ffd575'); A(x, top + 7, 1, 2, '#efae43'); A(x, top + 9, 1, 1, '#973c22');
      }
    },
    // The traces meet the padded collar at a bronze ring.
    harness(P, A, top) {
      loads.harness(P, A, top);
      P(7, top - 1, 4, 3, '#813925'); A(7, top - 1, 4, 1, '#d68449');
      A(6, top + 1, 2, 9, '#6a3020'); A(7, top + 1, 1, 8, '#bc6134');
      A(10, top + 2, 1, 7, '#e0aa67'); A(8, top + 1, 1, 9, '#482319');
      A(-12, top + 5, 19, 1, '#ab6137'); A(-11, top + 5, 2, 1, '#f0b756');
      A(-6, top + 1, 2, 9, '#65341e'); A(-5, top + 2, 1, 7, '#ae6739'); A(-6, top + 5, 2, 1, '#ffd270');
      A(5, top + 4, 4, 4, '#83481f'); A(5, top + 5, 4, 2, '#e9aa3b'); A(6, top + 4, 2, 4, '#ffd979');
      A(6, top + 5, 2, 2, '#54281b'); A(5, top + 5, 1, 1, '#fff1af');
    }
  };
  const mule = Object.assign({ col: '#8a6a4a', bw: 28, bh: 12, lh: 14, loads: muleLoads,
    top: [[0, 4.4], [1, 2.4], [2, 1.2], [4, 0.2], [6, 0], [9, 0.6], [14, 1.4], [19, 1], [22, 0], [24, -0.8], [26, -0.6], [27, 0.4]],
    bot: [[0, 8], [1, 9.2], [3, 10], [6, 10.4], [10, 11.4], [15, 12], [21, 12], [24, 11], [26, 9.4], [27, 8]],
    hip: [5, 4], sho: [23, 6], rest: [-0.5, 0.5], apart: [4, -3], hind: [8, 3, 2], fore: [4, 2], hock: 6.5, back: 2, paw: 3, tall: 1, stride: 3, lift: 2, legs: hoofed,
    round: [[5.5, 5, 4, 3], [22, 6, 3.5, 3]], neck: [-3, 5, 11], mane: 1,
    coats: c => [c, mixHex(c, '#e8dcc0', 0.55), shade(c, 0.5)],
    // (its ears: down at the grass they stand up off its poll, clear of its neck, or it is no mule)
    ears: (ax, ay, flick, down) => { if (down) { bsLimb(ax + 4.5, ay + 1, 2, ax + 6.5 + flick, ay - 5, 1.2, 2, 0); bsLimb(ax + 3, ay + 1, 2.4, ax + 3.5 - flick, ay - 7, 1.4, 4, 3, -1); } else { bsLimb(ax + 4.5, ay + 1, 2, ax + 4 + flick, ay - 5, 1.2, 2, 0); bsLimb(ax + 2.5, ay + 1, 2.4, ax + 1.5 - flick, ay - 6, 1.4, 4, 3, -1); } },
    tail: (x0, ry, wag) => { bsLimb(x0, ry + 1, 2.2, x0 - 2.5, ry + 9, 1.6, 3, 2, -1); bsLimb(x0 - 2.5, ry + 9, 1.8, x0 - 3 - wag, ry + 15, 2.6, 19, 18, -1); },
  }, longFace);
  // On the post horse the letter case sits behind the saddle. Keep the front of the
  // cloth clear of it, and the girth under the near leg of whoever rides.
  const horseLoads = {
    cloth(P, A, top, o) {
      loads.cloth(P, A, top, o);
      const c = o.cloth || '#a8452e', fold = shade(c, 0.65);
      A(-7, top + 7, 13, 2, fold); A(-7, top + 8, 13, 1, shade(c, 1.13));
      A(-7, top + 1, 1, 6, fold); A(5, top + 1, 1, 6, fold);
      for (const x of [-5, -1, 3]) {
        A(x, top + 4, 1, 1, '#ffdc80'); A(x - 1, top + 5, 3, 1, '#db9133'); A(x, top + 5, 1, 1, fold);
      }
      P(-6, top - 2, 12, 3, '#622e1c'); A(-6, top - 2, 12, 1, '#b17340');
      for (const x of [-6, 4]) { P(x, top - 4, 2, 4, '#844326'); A(x, top - 4, 2, 1, '#f8c674'); }
      A(-3, top, 6, 3, '#803d22'); A(-2, top + 2, 4, 1, '#532719');
      A(0, top + 1, 2, 10, '#4e2519'); A(1, top + 1, 1, 8, '#a46232');
      A(0, top + 2, 2, 2, '#e6a343'); A(0, top + 2, 1, 1, '#fff1a4');
    },
    // A red roll tied over the folded canvas, with the small purse on the near side.
    pack(P, A, top) {
      loads.pack(P, A, top);
      A(-9, top - 5, 2, 6, '#a47949'); A(-7, top - 5, 13, 1, '#f9e7bc'); A(6, top - 5, 2, 6, '#976238');
      A(-7, top - 1, 13, 1, '#b28a58'); A(-9, top + 1, 17, 1, '#814727');
      A(-6, top - 9, 11, 1, '#e6955b'); A(-6, top - 8, 11, 1, '#a4422c'); A(-6, top - 7, 11, 1, '#68281c');
      for (const x of [-4, 3]) {
        A(x, top - 9, 2, 16, '#562d1a'); A(x, top - 9, 1, 14, '#a36032');
        A(x, top - 4, 2, 2, '#9a521f'); A(x, top - 4, 2, 1, '#ffda78');
      }
      A(-6, top + 2, 12, 6, '#402c23'); A(-6, top + 2, 12, 2, '#98502c');
      A(-5, top + 4, 10, 3, '#69371e'); A(-2, top + 2, 4, 3, '#bb6935');
      A(-1, top + 4, 2, 2, '#e9a641'); A(-1, top + 4, 1, 1, '#fff0a0');
    },
    panniers(P, A, top) {
      loads.panniers(P, A, top);
      P(-5, top - 3, 8, 3, '#3c5862'); A(-4, top - 3, 6, 1, '#829fa4');
      A(-7, top + 1, 12, 2, '#673a21'); A(-7, top + 1, 12, 1, '#d8a866');
      for (const x of [-6, -2, 2]) {
        A(x, top + 4, 2, 1, '#e4b862'); A(x, top + 6, 2, 1, '#cb954a'); A(x, top + 8, 2, 1, '#ae713a');
      }
      for (const x of [-4, 1]) { A(x, top - 3, 1, 12, '#5c2f1d'); A(x, top + 2, 1, 1, '#ffe089'); }
    },
    harness(P, A, top) {
      loads.harness(P, A, top);
      A(7, top + 1, 1, 9, '#9c4c29'); A(-13, top + 5, 21, 1, '#a86633');
      A(-5, top + 2, 2, 8, '#562917');
      for (const x of [-5, 7]) { A(x, top + 4, 3, 3, '#673616'); A(x, top + 4, 2, 2, '#d99739'); A(x, top + 4, 1, 1, '#fff2a0'); }
    }
  };
  const horse = Object.assign({}, mule, { col: '#6a4a2e', loads: horseLoads, bw: 30, lh: 16, mane: 3,
    top: [[0, 4.4], [1, 2.4], [2, 1.2], [4, 0.2], [6, 0], [10, 0.6], [16, 1], [21, 0.6], [24, 0], [26, -0.4], [28, -0.2], [29, 0.4]],
    bot: [[0, 8], [1, 9.2], [3, 9.8], [6, 10], [11, 11], [17, 11.8], [23, 12], [26, 11], [28, 9.4], [29, 8]],
    hip: [5, 4], sho: [25, 6], hind: [8, 2.8, 2], fore: [3.8, 2], hock: 7.5, back: 2.2, round: [[5.5, 5, 4, 3], [24, 6, 3.5, 3]], neck: [-3, 4, 11],
    up: Object.assign({}, longFace.up, { at: [2, -9] }),
    coats: c => [c, mixHex(c, '#e8dcc0', 0.3), shade(c, 0.42)],
    ears: (ax, ay, flick, down) => { if (down) { bsLimb(ax + 4.5, ay + 1, 1.6, ax + 5 + flick, ay - 2, 1, 2, 0); bsLimb(ax + 3, ay + 1, 2, ax + 3 - flick, ay - 2, 1, 4, 3, -1); } else { bsLimb(ax + 4, ay + 1, 1.6, ax + 4 + flick, ay - 2, 1, 2, 0); bsLimb(ax + 2.5, ay + 1, 2, ax + 2 - flick, ay - 3, 1, 4, 3, -1); } },
    tail: (x0, ry, wag) => { bsLimb(x0 + 0.5, ry + 0.5, 3, x0 - 3, ry + 7, 4, 19, 18, -1); bsLimb(x0 - 3, ry + 7, 4, x0 - 3.5 - wag, ry + 18, 2.6, 19, 18, -1); },
  });
  // The hound has a deep chest, a tucked flank and a light flag at the end of its tail.
  const hound = { col: '#a8865a', bw: 19, bh: 7, lh: 8, lies: 8,
    top: [[0, 2.4], [1, 1], [3, 0], [5, -0.6], [8, -0.6], [12, 0.4], [15, 0], [18, -0.5]], bot: [[0, 5], [3, 5.6], [7, 4.2], [9, 4.4], [12, 6.6], [15, 7.8], [17, 7], [18, 5]],
    hip: [3.5, 2], sho: [15.5, 4], rest: [-1.5, 0.5], apart: [3.5, -2.5], hind: [5, 2.4, 1.8], fore: [2.8, 2], hock: 4, back: 1.5, paw: 3, tall: 1, stride: 3, lift: 2,
    legs: [[4, 3, 4, 3, 12], [2, 1, 2, 1, 10]], round: [[3.5, 3.5, 2, 2.2], [14.5, 3.5, 1.8, 2.8]],
    low: [[0, -4], [2, -7], [5, -8], [10, -7], [14, -7.4], [18, -8]], neck: [-3, 3, 6],
    up: { at: [-1, -6], join: [2.5, 4, 5], eye: [5, 2], rows: ['..455e5....', '.DEE5ed4...', 'DCDCeye5...', 'BCDC35ded5n', 'BCC34ccdbkk', '.BA3ccbb...', '...3cd.....'] },
    // The dark patch over the ribs and the pale bib are there too when it lies watching.
    marks: ['....5EEEEE5........', '...5DDDDDDD4.......', '....4CCCDDDC.....5d', '.....33..CC......dc', '...............4edc', '................cc.', '................b..'],
    asleep: ['....4555..................', '..44555EEEE5..............', '.45554DDDDDDC443..........', '.45544CCDDDDC44345e5......', '345443433CCC34DCD45d5.....', '3444333444443BCC34kkdd55n.', '34333ccc3333cBBC33bbdddbk.', '.2222bcd2222bccAccddcc....'],
    coats: c => [c, mixHex(c, '#fff0ce', 0.78), mixHex(c, '#221727', 0.49)],
    tail: (x0, ry, wag, o) => {
      if (o.wag || o.moving) {
        bsLimb(x0 + 1, ry + 1, 2.4, x0 - 4, ry - 1 - wag, 2, 4, 3);
        bsLimb(x0 - 4, ry - 1 - wag, 2, x0 - 6, ry - 4 - wag, 1.5, 4, 3);
        bsLimb(x0 - 6, ry - 4 - wag, 1.8, x0 - 6 + wag, ry - 6 - wag, 1, 13, 11);
      } else {
        bsLimb(x0 + 1, ry + 1, 2.4, x0 - 2, ry + 5, 2, 4, 3);
        bsLimb(x0 - 2, ry + 5, 2, x0 - 5 - wag, ry + 9, 1.6, 4, 3);
        bsLimb(x0 - 5 - wag, ry + 9, 1.6, x0 - 7 - wag, ry + 9 - wag, 1, 12, 11);
      }
    },
  };
  // The dog and fox have the same reach and stride.
  const small = { bw: 13, bh: 5, lh: 5,
    top: [[0, 2], [1, 0.8], [3, 0.2], [8, 0.2], [12, -0.4]], bot: [[0, 4], [3, 4.4], [7, 4.4], [10, 5], [12, 4]],
    hip: [2.5, 1.5], sho: [10.5, 3], rest: [-1, 0.5], apart: [2, -2], hind: [3.6, 1.8, 1.4], fore: [2, 1.4], hock: 2.4, back: 0.6, paw: 2, tall: 1, stride: 2, lift: 1, neck: [-2, 2, 5],
  };
  const dog = Object.assign({}, small, { col: '#8a6a4a', lies: 5, legs: pawed,
    low: [[0, -3], [2, -5], [4, -5.4], [8, -5], [12, -5.4]],
    up: { at: [-1, -6], join: [1.5, 4.5, 5], eye: [4, 3], rows: ['D....4..', 'CD.554..', 'CD455d..', 'BC4eye4.', '3C44dddn', '.3eccbk.', '.cdc....'] },
    // A dark cap over the rump and a light ruff below the ears.
    marks: ['..EEEE...ee..', '.DEDDD4...ed.', '.CDDC.....dec', '...C.....cddc', '..........cb.'],
    asleep: ['...5EE55..........', '..5DDDD554..D.....', '.4DDDC444eeCD554..', '344CC3444ddBC44e5.', '33433333cddBC4kkdn', '.2222cb22cccbbdddk'],
    breath: ['....E5555...', '....DD4455..'],
    coats: c => [c, mixHex(c, '#ffedbf', 0.77), mixHex(c, '#251922', 0.57)],
    tail: (x0, ry, wag, o) => {
      if (o.wag || o.moving) {
        // The curl tips forward over the back as it wags.
        bsLimb(x0 + 1, ry + 1, 2.2, x0 - 3 + wag, ry - 2 - wag, 2, 4, 3);
        bsMap(['.55e.', '54.cd', '43..c', '.3...'], x0 - 4 + wag, ry - 5 - wag);
      } else {
        bsLimb(x0 + 1, ry + 1, 2.3, x0 - 2, ry + 4, 2, 4, 3);
        bsMap(['..4', 'dc3', '.c.'], x0 - 4 - wag, ry + 3);
      }
    },
  });
  // The black backs of the ears show above the heather. One turns to listen.
  const fox = Object.assign({}, small, { col: '#d15e22', legs: [[4, 3, 19, 18, 17], [3, 2, 18, 17, 17]], lies: 0,
    up: { at: [-1, -4], join: [1.5, 3, 4], eye: [4, 2], rows: ['.34555...', '345565...', '345ey45..', '3de34455n', '.cdddcbk.', '..bcc....'] },
    ears: (x, y, flick) => {
      bsMap(['..A', '.4B', '54C', '44.'], x + 3, y - 3);
      bsMap(flick ? ['A...', 'BC..', '.B54', '..D3'] : ['.A..', '.BB.', '.C64', '.CD3'], x - 2, y - 3);
    },
    coats: c => [c, '#fff0d2', '#41201e'],
    marks: ['...566555455.', '..5554434454d', '.5444333444de', '...32bbb33ced', '..........cb.'],
    // The long brush swings from the root. Its white end breaks into the red.
    tail: (x0, ry, wag) => bsMap(['.........5555.', '......55565443', '....e55544433.', '..eed4454333..', '.eddd443333...', 'dccc43333.....', '..bbb22.......'], x0 - 12, ry - 1 + wag, -wag / 13),
  });
  // Locks of fleece overlap the dark legs. The cap comes down with the brow when it grazes.
  const sheep = { col: '#ece6d6', bw: 17, bh: 9, lh: 5, eye: '#f5d592', lid: 19,
    top: [[0, 3], [2, 1], [14, 1], [16, 2]], bot: [[0, 7], [2, 8], [14, 8], [16, 7]],
    hip: [3, 6], sho: [13, 6], rest: [0, 0], apart: [2, -2], hind: [2.6, 1.6, 1.4], fore: [2, 1.4], hock: 2, back: 0.4, paw: 2, tall: 1, stride: 1.5, lift: 1,
    legs: [[20, 18, 19, 18, HOOF], [18, 17, 18, 17, HOOF]], neck: [-2, 3, 5],
    up: { at: [0, -4], join: [1.5, 3, 4], eye: [3, 3], rows: ['.565...', '45556..', '.3DDE..', '.BCyDE.', '.BCDEFn', '..BCDCn', '...ABB.'] },
    down: { at: [2, 0], join: [1.5, 2, 4], eye: [3, 3], rows: ['.565..', '45556.', '.3CDD.', '.BCyDE', '..BCEF', '..BCDn', '...BAn'] },
    ears: (x, y, flick, down) => {
      if (down) bsMap(flick ? ['..E.', '..DB', '..DC', '...B'] : ['.E..', '.ED.', '..DB', '...A'], x - 3, y - 2);
      else bsMap(flick ? ['FE..', '.DCB', '..BA'] : ['.EED', 'EDBA', 'CB..'], x - 3, y + (flick ? 1 : 2));
    },
    marks: [
      '...665.5665.565..',
      '..65545555456554.',
      '.55.dd5..d4555455',
      '45.d445dd4554dd.5',
      '345665455....5654',
      '3d455d4554d54454d',
      '234dd34dd3454dd43',
      '.3334333433d4433.',
      '..232.3322.3332..',
      '...2...2....22...'],
    coats: c => [c, mixHex(c, '#614439', 0.28), '#483b38'],
    tail: (x0, ry, wag) => bsMap(wag ? ['.55', '54d', '33.'] : ['.55', '544', '4d3', '32.'], x0 - 2, ry),
  };
    // The horns sweep back over the neck. When the goat crops the grass the tips point up and the beard folds back.
  const goat = { col: '#d8d2c0', bw: 14, bh: 6, lh: 7, shag: true, brace: 2,
    top: [[0, 2], [1, 0.8], [3, 0], [9, 0.4], [13, -0.4]], bot: [[0, 5], [3, 6], [9, 6], [12, 5.4], [13, 4]],
    hip: [2.5, 3], sho: [11, 4], rest: [-0.5, 0.3], apart: [2, -2], hind: [3, 1.6, 1.4], fore: [2, 1.4], hock: 3, back: 0.6, paw: 2, tall: 1, stride: 2, lift: 1,
    legs: [[4, 3, 19, 18, HOOF], [3, 2, 18, 17, HOOF]], neck: [-2, 2, 5],
    up: { at: [-1, -5], join: [1.5, 4, 4], eye: [3, 2], rows: ['..455...', '.34554..', '.34ye45.', '.334d45n', '..3cdkk.', '...ced..', '...bd...', '...c....'] },
    down: { at: [2, 0], join: [1.5, 2, 4], eye: [3, 3], rows: ['.55...', '44554.', '34545.', '.34ye5', '..34d5', '..cc4D', '.cb3dn', '...knn'] },
    ears: (x, y, flick, down) => {
      if (down) {
        bsMap(['....D..', '....iD.', 'D....i.', 'iD...iD', '.iD..Di', '..iD.Ci', '...iCD.', '...DC..'], x - 1, y - 7);
        bsMap(flick ? ['D...', 'EC..', '.4DC'] : ['D...', '4EC.', '..4C'], x - 3, y - 1);
      } else {
        bsMap(['....Diii..', '.......Di.', 'Diiii...iD', '....Di..Ci', '.....Di..i', '......DiDD', '.......CD.'], x - 5, y - 6);
        bsMap(flick ? ['D...', 'E4D.', '.3CB'] : ['EE4D', '.3CB'], x - 3, y + (flick ? 0 : 1));
      }
    },
    marks: ['..DEE455555ED.', '.55445544445D.', '44...44555.5..', '..3..4dcdd43..', '..3.ccbbbcd3..'],
    coats: c => [c, mixHex(c, '#fff5d8', 0.7), mixHex(c, '#25191b', 0.76)],
    tail: (x0, ry, wag) => bsMap(wag ? ['.D.', '.54', '.34', '..3'] : ['D..', '54.', '.34', '..3'], x0 - 2, ry - 3),
  };
  const pig = { col: '#e3a6a0', bw: 17, bh: 10, lh: 3, nose: '#6a302c',
    top: [[0, 4], [1, 2], [4, 0.8], [8, 0], [12, 0.8], [16, 3]], bot: [[0, 7], [2, 8.5], [8, 10], [14, 8.5], [16, 7]],
    hip: [3, 6], sho: [13, 6], rest: [0, 0], apart: [2, -2], hind: [3.4, 2, 1.6], fore: [2.4, 1.6], hock: 1.5, back: 0.4, paw: 2, tall: 1, stride: 1.5, lift: 1,
    legs: [[3, 2, 3, 2, HOOF], [2, 1, 2, 1, HOOF]], neck: [-3, 5, 7], round: [[3, 4, 3, 3], [12, 4, 2, 3]],
    up: { at: [-2, 0], join: [2, 3, 6], eye: [4, 2], rows: ['..555.....', '..54d5....', '.444y45deE', '3444445EnD', '3444444DDC', '.2333BB...'] },
    down: { at: [-2, 0], join: [2, 3, 6], eye: [5, 3], rows: ['...55....', '...445...', '.444445..', '34444y5..', '34444445.', '.33445de.', '..23BDnED', '.....DDC.'] },
    ears: (x, y, flick, down) => {
      bsMap(['.D', '5C', '4B'], x + 4, y - (down ? 1 : 2));
      bsMap(flick ? ['5...', '5DD.', '.4CB', '..3B'] : ['.55D', '54DC', 'DCCB', 'B...'], x - 2, y - 1);
    },
    marks: ['......5ddd5......', '....55.....55....', '..55.........5...', '.....544444......', '.......444.......', '.....4444444.....', '...444444443.....', '...3433333334....'],
    coats: c => [c, mixHex(c, '#fff1cb', 0.55), mixHex(c, '#951f31', 0.46)],
    tail: (x0, ry, wag) => bsMap(wag ? ['.55.', '5..4', '4.53', '.433', '...3'] : ['.55.', '5..4', '.433', '...3'], x0 - 4, ry - (wag ? 4 : 3)),
  };
  const cat = { col: '#8a7a6a', bw: 7, bh: 4, lh: 3, nose: '#693934',
    top: [[0, 1], [2, 0], [6, 0]], bot: [[0, 3], [2, 4], [5, 4], [6, 3]],
    hip: [1, 2], sho: [5, 2], rest: [0, 0], apart: [1, -1], hind: [2, 1, 1], fore: [1.5, 1], hock: 1, back: 0.5, paw: 2, tall: 1, stride: 1.5, lift: 1, legs: pawed, neck: [-1, 2, 3],
    up: { at: [-2, -1], join: [1, 3, 3], eye: [3, 2], rows: ['5..5.', 'D455.', '34dy5', '.3cdn'] },
    marks: ['.5D5D5.', '..C4C..', '.....d.', '....bc.'],
    sit: ['...4dc.', '..54dd.', '.5D44c.', '4C534b.', '3D43c3.', '23cbdd.'],
    curl: ['......5..5', '..5D54D45D', '.54C444kk4', '4C54C33cdn', '3D44Cbcde.', '.234D43D..'], breath: ['..5D5', '.54C4'],
    coats: c => [c, mixHex(c, '#fff3d8', 0.68), mixHex(c, '#281923', 0.62)],
    tail: (x0, ry, wag) => bsMap(wag ? ['.dd.', 'D...', '4...', '.C..', '.4..', '..D.', '...3'] : ['dd..', '..D.', '..4.', '..C.', '..4.', '...3'], x0 - 4, ry - (wag ? 5 : 4)),
  };
  const doe = { col: '#b97b46', bw: 14, bh: 6, lh: 7,
    top: [[0, 2], [2, 0], [8, 0.6], [13, 0]], bot: [[0, 4], [3, 6], [7, 5.2], [11, 6], [13, 5]],
    hip: [2.5, 3], sho: [11.5, 3], rest: [-0.5, 0.5], apart: [2, -2], hind: [3.4, 1.5, 1], fore: [2, 1], hock: 3, back: 1, paw: 2, tall: 1, stride: 2.5, lift: 2,
    legs: [[4, 3, 19, 18, HOOF], [3, 2, 18, 17, HOOF]], neck: [-2, 2, 4],
    up: { at: [1, -6], join: [1, 3, 3], eye: [2, 1], rows: ['.555..', '54y45.', '44c44n', '3dcddn', '.cd...'] },
    down: { at: [1, 0], join: [1, 2, 3], eye: [3, 2], rows: ['.55..', '4455.', '344y5', '.dc44', '..dc4', '..cdD', '...dn'] },
    ears: (x, y, flick, down) => {
      if (down) bsMap(['4....5', '35..54', '.34.3.'], x - 2, y - 2);
      else bsMap(flick ? ['.....5', '54..54', '.34.3.'] : ['5....5', '34..54', '.34.3.'], x - 2, y - 3);
    },
    marks: ['..55.......5..', '.d554554455...', 'cd44....4.45..', 'b344...4...4.c', '..34cccccc3..b', '...b.....bb...'],
    coats: c => [c, mixHex(c, '#fff6d8', 0.72), mixHex(c, '#39202a', 0.52)],
    tail: (x, y, wag, o) => bsMap(o.alarm ? ['.d', 'de', '.d', '..c'] : [wag ? '.55' : '..5', '.4c', '.c.'], x - 2, y - (o.alarm ? 4 : 1)),
  };
  return { mule, horse, hound, dog, fox, sheep, goat, pig, cat, doe };
})();
// The colours of an animal of that kind and that colour, by tone, as a beast's are (beastPal, in combat.js).
// (coatDark: what a coat goes over to as it deepens: a pale one to the grey of white in shade.)
const _animalPal = {}, _beastCoat = {};
function coatDark(q) { const p = colourOf(q); return p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11 > 150 ? '#3a3c52' : mixHex(shade(q, 0.3), '#1a1020', 0.5); }
// And those of one of the four that fight, in a coat that is not its kind's (a white wolf, a black one): its own
// colours, with its three coats laid again from that one.
function beastCoated(kind, c) {
  const key = kind + c; if (_beastCoat[key]) return _beastCoat[key];
  const P = beastPal(kind).slice();
  [c, mixHex(c, '#ffffff', 0.4), shade(c, 0.6)].forEach((q, n) => coatTones(P, n, q, coatDark(q)));
  return _beastCoat[key] = P;
}
function animalPal(kind, c) {
  const K = ANIMALS[kind], col = c || K.col, key = kind + col;
  if (_animalPal[key]) return _animalPal[key];
  const P = new Array(64).fill('#000000');
  K.coats(col).forEach((q, n) => coatTones(P, n, q, coatDark(q)));
  P[BT.ink] = '#1c1310'; P[BT.eye] = K.eye || '#1c1310'; P[BT.white] = '#ffffff'; P[BT.bone] = '#d8ccb0'; P[BT.nose] = K.nose || '#1c1310'; P[BT.hoof] = '#2a1e16';
  return _animalPal[key] = P;
}
// Light along its back and shade under its belly, as on a beast.
function animalCoat(k, r, n) { return k === 0 || k < n * 0.22 ? 5 : r < n * 0.14 ? 2 : r < n * 0.38 ? 3 : 4; }
// One of them on its feet: standing, walking (o.moving, and o.walk, which goes round once in a stride as a man's
// does), or with its head down to the grass (o.graze). Says the row its back is on.
function animalStands(K, o) {
  const bw = K.bw, T = o.T || 0, seed = o.seed | 0, x0 = -(bw >> 1);
  const step = o.moving ? ((Math.floor((o.walk || 0) * 1.2732) % 8) + 8) % 8 / 8 : -1;      // where it is in its stride, in eighths; less than nothing while it stands
  const top = -(K.lh + K.bh) - (step >= 0 && step * 2 % 1 >= 0.5 ? 1 : 0);
  // its legs: the far pair behind its body, the near pair over it; walking, its feet go in diagonal pairs
  const foot = (hind, near) => {
    const rest = K.rest[hind ? 0 : 1];
    if (step < 0 && o.graze && K.brace && near && !hind) return [rest + K.brace, 0];      // a goat sets one forefoot forward to graze
    if (step < 0) return [rest + (near ? 0 : K.apart[hind ? 0 : 1]), 0];
    const u = (step + (hind === near ? 0.5 : 0)) % 1;
    return u < 0.5 ? [rest + K.stride * (1 - 4 * u), 0] : [rest + K.stride * (4 * u - 3), Math.round(K.lift * Math.sin((u - 0.5) * 2 * Math.PI))];
  };
  const leg = (hind, near) => { const at = hind ? K.hip : K.sho, off = foot(hind, near), jx = x0 + at[0]; bsLeg(K, hind, near, jx, top + at[1] + (near ? 0 : 2), jx + off[0], -1 - off[1], off[1] > 0, Math.round(at[0])); };
  leg(true, false); leg(false, false);
  K.tail(x0, top + Math.round(bsLine(K.top, 0)), Math.sin(T * (o.wag ? 11 : 3) + seed) > (o.wag ? 0 : 0.6) ? 1 : 0, o);
  // its body: every column of it between the line of its back and the line under it
  for (let i = 0; i < bw; i++) {
    const ty = top + Math.round(bsLine(K.top, i)), by = top + Math.round(bsLine(K.bot, i)) - 1, n = by - ty + 1;
    _bsTop[i] = ty; _bsBot[i] = by;
    for (let y = ty; y <= by; y++) bsPut(x0 + i, y, animalCoat(y - ty, by - y, n));
    if (K.shag && i > 1 && i < bw - 2 && i % 2) bsPut(x0 + i, by + 1, 2);      // what hangs under it
  }
  leg(true, true); leg(false, true);
  for (const g of K.round || []) bsGlow(x0 + g[0], top + g[1], g[2], g[3]);
  // its neck and its head: up, and nodding now and then; or down to the grass, and pulling at it
  const down = !!o.graze && !!K.down, H = down ? K.down : K.up, pull = down && Math.sin(T * 7 + seed) > 0 ? 1 : 0, nod = !down && step < 0 && Math.sin(T * 1.7 + seed * 1.3) > 0.7 ? 1 : 0;
  const ax = x0 + bw - 1 + H.at[0], ay = down ? -H.rows.length - 1 + H.at[1] + pull - (o.over || 0) : Math.min(top + H.at[1] + nod + (o.low || 0), -H.rows.length - 1);
  const nx = x0 + bw - 1 + K.neck[0], ny = top + K.neck[1] + (down ? 1 : 0), jx = ax + H.join[0], jy = ay + H.join[1], w0 = K.neck[2], w1 = H.join[2];
  // (the hair along its neck: on the back of it wherever that is clear of its body, found before the neck is there)
  const crest = [];
  if (K.mane) { const dx = jx - nx, dy = jy - ny;
    if (Math.abs(dy) >= Math.abs(dx)) for (let y = Math.round(Math.min(ny, jy)), e = Math.round(Math.max(ny, jy)); y <= e; y++) { const k = dy ? clamp((y - ny) / dy, 0, 1) : 0, w = Math.max(1, Math.round(w0 + (w1 - w0) * k)), x = Math.round(nx + dx * k - w / 2); if (!bsAt(x, y) && !bsAt(x - 1, y)) crest.push([x, y, 1, 0]); }
    else for (let x = Math.round(Math.min(nx, jx)), e = Math.round(Math.max(nx, jx)); x <= e; x++) { const k = clamp((x - nx) / dx, 0, 1), w = Math.max(1, Math.round(w0 + (w1 - w0) * k)), y = Math.round(ny + dy * k - w / 2); if (!bsAt(x, y) && !bsAt(x, y - 1)) crest.push([x, y, 0, 1]); } }
  bsLimb(nx, ny, w0, jx, jy, w1, 4, 3, 1);
  for (const [x, y, ex, ey] of crest) for (let q = 0; q < K.mane; q++) bsPut(x + (q - 1) * ex, y + (q - 1) * ey, q ? 18 : 19);
  if (K.marks) bsMap(K.marks, x0, top);
  if (K.ears) K.ears(ax, ay, Math.sin(T * 0.9 + seed * 2.1) > 0.93 ? 1 : 0, down);
  bsMap(H.rows, ax, ay);
  if (Math.sin(T * 1.1 + seed) > 0.975) bsPut(ax + H.eye[0], ay + H.eye[1], K.lid || 3);      // (it blinks)
  return { top, ax, ay, down };
}
// The browband, cheek strap and bit follow the head, even with its muzzle down.
// A lead goes to the hand of the boy at the post. Reins left on the neck hang low.
function horseBridle(P, A, pose, o) {
  const { ax, ay, down, top } = pose, bitX = ax + (down ? 4 : 5), bitY = ay + (down ? 9 : 8);
  const leather = '#552a1c', brass = '#efb849';
  A(ax + 1, ay + 1, 5, 1, leather); A(ax + 3, ay + 1, 2, 1, '#c17c3c');
  A(ax + 2, ay + 1, 1, 5, leather); A(ax + 2, ay + 2, 1, 1, brass);
  A(ax + 3, ay + 5, 1, 2, leather); A(ax + 4, ay + 6, 1, down ? 4 : 2, leather);
  A(bitX, bitY - 2, 4, 1, leather); A(bitX + 1, bitY - 2, 2, 1, '#c37d3e');
  if (o.rider || o.lead || o.rein) {
    const [x, y] = o.lead || (o.rider ? [6, top - 6] : [5, top - 1]), slack = o.lead ? 1 : o.rider ? 3 : 6;
    // When the horse dips its head the rein can be steeper than it is long across the picture.
    const n = Math.max(Math.abs(bitX - x), Math.abs(bitY - y) + 4 * slack);
    for (let j = 0; j < n; j++) {
      const u = j / n;
      P(Math.round(x + (bitX - x) * u), Math.round(y + (bitY - y) * u + 4 * u * (1 - u) * slack), 1, 1, o.rein || '#c28545');
    }
  }
  P(bitX, bitY - 1, 2, 2, brass); A(bitX, bitY - 1, 1, 1, '#ffefaf'); A(bitX + 1, bitY, 1, 1, '#9e5728');
}

// A dog on its belly, its forelegs out before it: its head up (o.up), or down on them and its eye shut.
function animalLies(K, o) {
  const bw = K.bw, x0 = -(bw >> 1), T = o.T || 0, seed = o.seed | 0, L = K.legs[0], H = K.up, big = bw > 15;
  // Its tail rests on the ground behind it.
  const wag = o.wag && Math.sin(T * 11 + seed) > 0 ? 1 : 0;
  if (big) {
    bsLimb(x0 + 1, -2 - wag, 2, x0 - 4, -2 - wag * 2, 1.6, 3, 2);
    bsRun(x0 - 6, -2 - wag * 2, 2, 12);
  } else bsLimb(x0 + 1, -2 - wag, 1.4, x0 - 3, -1.5 - wag * 2, 1.2, 3, 2);
  if (!o.up && K.asleep) {
    // Its head stays on its paws while its ribs rise a dot with each breath.
    const x = -(K.asleep[0].length >> 1), y = -K.asleep.length;
    bsMap(K.asleep, x, y);
    if (K.breath && Math.sin(T * 2.4 + seed) > 0.4) bsMap(K.breath, x, y - 1);
    return;
  }
  for (let i = 0; i < bw; i++) { const ty = Math.round(bsLine(K.low, i)); for (let y = ty; y <= -1; y++) bsPut(x0 + i, y, animalCoat(y - ty, -1 - y, -ty)); }
  bsBall(x0 + (big ? 4 : 2.5), big ? -4 : -2.6, big ? 3.6 : 2.4, big ? 3.4 : 2.2, 0); bsRun(x0 + (big ? 5 : 3), -1, big ? 4 : 3, L[4]);      // its haunch, and the hind foot that comes out from under it
  bsLimb(x0 + bw - 3, -2.4, big ? 2.4 : 1.6, x0 + bw + (big ? 4 : 2), -1.6, big ? 2 : 1.4, L[2], L[3]); bsRun(x0 + bw + (big ? 3 : 1), -1, 2, L[4]);
  // (asleep, its head is let down between its feet: lower than its back, and what of it is under the ground is not there)
  const ax = x0 + bw - 1 + H.at[0] + (o.up ? 0 : 1), ay = o.up ? -(K.lies + H.rows.length - 2) : -H.rows.length + 2;
  if (o.up) bsLimb(x0 + bw - 4, -K.lies + 2, K.neck[2], ax + H.join[0], ay + H.join[1], H.join[2], 4, 3, 1);
  if (K.marks) bsMap(K.marks, x0, -K.marks.length);
  bsMap(H.rows, ax, ay, 0, -1);
  if (!o.up || Math.sin(T * 1.1 + seed) > 0.975) bsPut(ax + H.eye[0], ay + H.eye[1], 3);
}
// The cat tucks its nose into its ringed tail to sleep. Sitting up, it watches with the same face it walks with.
function animalCat(K, o) {
  const T = o.T || 0, seed = o.seed | 0;
  if (o.lie) {
    bsMap(K.curl, -5, -K.curl.length);
    if (Math.sin(T * 2 + seed) > 0) bsMap(K.breath, -5, -K.curl.length);
    return;
  }
  const ax = -2, ay = o.low ? -8 : -9;
  const flick = Math.sin(T * 2.3 + seed) > 0.7;
  bsMap(flick ? ['.d..', 'C...', '4...', '.D43'] : ['c...', 'D4..', '..D3'], -7, flick ? -4 : -3);
  bsMap(K.sit, -3, -K.sit.length);
  bsMap(K.up.rows, ax, ay);
  if (Math.sin(T * 0.7 + seed) > 0.96) bsPut(ax + K.up.eye[0], ay + K.up.eye[1], 3);
  return { ax, ay };
}
// One of them, where it stands: its feet at X, Y and the middle of its body over them, facing d. o: T, the hour of
// the picture, by which whatever it does of itself is timed; c, its colour; seed, which of its kind it is (one nods
// when another does not); moving and walk; graze, and over, how high off the ground what it eats or drinks from is (a
// trough); low, how far its head is let down; lie, for a dog on its belly or a cat curled up, and up for the head of
// a dog that lies; wag; for a mule or a horse load ('pack', 'panniers', 'cloth' with o.cloth its colour, 'harness')
// and rider (who: as a person is said). A horse can have a rein (its colour) or a lead (where the hand is); for one of the four that fight up (a bear, risen on its hind legs) and big
// (the great one of its kind, with the marks of it); eyes, the colour a cat or fox gives back at night; on, what the
// scene puts on it besides (P and A, as for a person, and the row of its back). light, lightOnly, cut and cast are
// as a person's.
function yardAnimal(ctx, kind, X, Y, d, o) {
  o = o || {};
  if (sceneBodies && !o.lightOnly && !o.cut) sceneBodies.push([X, Y, d, o, kind]);
  const only = !!o.light && !!o.lightOnly, wild = BEAST_ART[kind] || null, K = wild ? null : ANIMALS[kind], half = (wild || K).bw >> 1;
  // Its shadow, as a person's is: what is dark under it, and the rest thrown along the ground.
  if (!only && !o.cut) { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(X - half - 1, Y - 2, half * 2 + 3, 3); { const c = o.cast, ext = c ? (c.ext ? c.ext + half - 6 : 0) : Math.round(half + 5 + (3 + sceneLow * 16) * sceneDim), dir = c ? c.dir : sceneSun; if (ext > 0) { ctx.fillStyle = c ? 'rgba(0,0,0,' + c.a + ')' : 'rgba(0,0,0,' + (0.11 * (0.5 + 0.5 * sceneDim)).toFixed(3) + ')'; ctx.fillRect(dir > 0 ? X - 4 : X + 4 - ext, Y - 1, ext, 2); } } }
  if (o.hop) Y -= o.hop;      // A bounding doe leaves her shadow on the ground.
  _spr.n = 0; _bst.fill(0);
  let top = 0, pose;
  if (wild) {
    const b = { g: { cls: kind, id: o.seed | 0, boss: !!o.big }, clock: o.T || 0, moving: !!o.moving, walk: (o.walk || 0) * 0.6366, windup: !!o.up, windP: 1, atkAnim: 0, low: o.low || 0 };
    beastStands(b, kind, wild);
    beastRows(X, Y, d, o.c ? beastCoated(kind, o.c) : beastPal(kind), false, 0);
  } else {
    if (K.sit && (!o.moving || o.lie)) pose = animalCat(K, o); else if (o.lie && K.lies) animalLies(K, o); else { pose = animalStands(K, o); top = pose.top; }
    beastRows(X, Y, d, animalPal(kind, o.c), false, 0);
  }
  const P = (x, y, w, h, c) => sprPut(d > 0 ? X + x : X - x - w, Y + y, w, h, c, 1), A = (x, y, w, h, c) => sprPut(d > 0 ? X + x : X - x - w, Y + y, w, h, c, 0);
  if (K && K.loads) {
    if (o.load) K.loads[o.load](P, A, top, o);
    if (o.rider) {                               // whoever rides it: sat on its back, a leg down its side and a hand on the rein
      const r = o.rider, k = personKind(r), tc = k.tc, tcD = shade(tc, 0.72), skin = k.skin, skinD = shade(skin, 0.76);
      P(-4, top - 13, 8, 13, tc); A(-4, top - 13, 2, 13, tcD); A(-4, top - 5, 8, 1, '#6b4526');
      P(-1, top - 1, 7, 4, tc); A(-1, top + 2, 7, 1, tcD); P(4, top + 2, 3, 8, skin); A(4, top + 2, 1, 8, skinD); P(4, top + 9, 5, 2, '#6b4526');
      personHead((x, y, w, h, c) => P(x, y + top + 14, w, h, c), (x, y, w, h, c) => A(x, y + top + 14, w, h, c), r, k);
      A(-1, top - 12, 1, 4, tcD); P(0, top - 12, 2, 5, tc); P(1, top - 7, 4, 2, skin); A(1, top - 6, 4, 1, skinD);
      if (kind === 'horse') {
        // His cuff, the hand round the rein and the turned top of a riding boot.
        A(0, top - 12, 2, 1, shade(tc, 1.25)); A(0, top - 9, 2, 1, tcD);
        A(-1, top - 5, 2, 1, '#f5bd5b'); A(1, top - 1, 4, 1, shade(tc, 1.24));
        P(4, top - 7, 2, 2, skin); A(4, top - 7, 1, 1, shade(skin, 1.25)); A(5, top - 6, 1, 1, skinD);
        A(4, top + 4, 3, 6, r.boots || '#55291c'); A(5, top + 5, 1, 4, '#93512d');
        A(4, top + 4, 3, 1, '#c18547'); A(4, top + 10, 5, 1, '#351f19');
      }
    }
  }
  if (o.eyes && pose && (K.sit || kind === 'fox')) {
    const x = pose.ax + K.up.eye[0], y = pose.ay + K.up.eye[1];
    if (bsAt(x, y) === BT.eye) { if (kind === 'fox') A(x - 1, y, 1, 1, '#32151a'); A(x, y, 1, 1, o.eyes); }
  }
  if (o.on) o.on(P, A, top);
  if (kind === 'horse' && (o.load || o.rider || o.lead || o.rein)) horseBridle(P, A, pose, o);
  if (!only) personLay(o.cut ? (x, y, w, h) => { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); } : (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); });
  if (o.light) sprLight(ctx, o.light);
}

// The yard turns through a day every four minutes: a long day, a short dusk, night, and dawn.
// It is only for show; it has nothing to do with the game's days.
const YARD_DAY = 240;
// How dark it is at each hour (night: 0 by day, 1 in the dead of night): what goes home at dusk, what is lit, and how
// much of the stars there is are all asked of this, so it is kept as it has always been, straight from one hour to the next.
const YARD_KEYS = [{ at: 0.00, night: 0.12 }, { at: 0.09, night: 0 }, { at: 0.56, night: 0 }, { at: 0.66, night: 0.2 }, { at: 0.74, night: 1 }, { at: 0.92, night: 1 }, { at: 1.00, night: 0.12 }];
// And the colours of the hour: the sky from the top of it to the land (bands), what the light does to everything under
// it (tint), and the clouds. The day and the night are held (hold); between them the colours go through what a sky
// goes through, and not straight from blue to orange to black, which is grey and then brown on the way: gold along the
// land with the top still blue, the sunset, a violet dusk with the last of the red low down, the blue hour, the night;
// and in the morning the first light, rose, the dawn, a pale gold morning, the day. The sun is behind the land from
// about 0.64 to about 0.06 (SKY_SET), and the sunset and the dawn are set to that. (The last is the first again, a day on.)
const YARD_HUES = [
  { at: 0.035, bands: ['#a9a6c8', '#efc2a6', '#f9dfb8'], tint: '#ffdcc6', cloud: '#fbe2d0' },                // dawn
  { at: 0.08, bands: ['#8fb4d0', '#bfd3d6', '#f1e3c0'], tint: '#fff3e2', cloud: '#fdf3e2' },                 // a pale gold morning
  { at: 0.125, bands: ['#8fbcd4', '#a9cfdc', '#c5dfe0'], tint: '#ffffff', cloud: '#eef6f8', hold: true },    // day
  { at: 0.56, bands: ['#8fbcd4', '#a9cfdc', '#c5dfe0'], tint: '#ffffff', cloud: '#eef6f8', hold: true },
  { at: 0.615, bands: ['#86aacb', '#c3cdc2', '#f2d7a0'], tint: '#ffeed2', cloud: '#fbecd0' },                // the gold of the evening
  { at: 0.66, bands: ['#b56a78', '#e48f60', '#f6c887'], tint: '#ffbe94', cloud: '#f6c9a0' },                 // sunset
  { at: 0.70, bands: ['#3d3768', '#84507c', '#d3805e'], tint: '#bb96b6', cloud: '#946c8c' },                 // dusk
  { at: 0.725, bands: ['#1c2552', '#2e376a', '#5a5280'], tint: '#8088c4', cloud: '#4c507e' },                // the blue hour
  { at: 0.75, bands: ['#151d3c', '#1f2b54', '#2d3b68'], tint: '#6c7cc0', cloud: '#3a4672', hold: true },     // night
  { at: 0.92, bands: ['#151d3c', '#1f2b54', '#2d3b68'], tint: '#6c7cc0', cloud: '#3a4672', hold: true },
  { at: 0.955, bands: ['#1b2654', '#35427c', '#7c6c98'], tint: '#828cc8', cloud: '#4e5586' },                // first light
  { at: 0.995, bands: ['#4c5290', '#aa7a9c', '#f0aa8a'], tint: '#dcb4c2', cloud: '#cc9caa' },                // rose
  { at: 1.035, bands: ['#a9a6c8', '#efc2a6', '#f9dfb8'], tint: '#ffdcc6', cloud: '#fbe2d0' },                // dawn again
];
// ---------- one light for every scene ----------
// The yard keeps the hour and the weather (yardSky, yardWeather). The town, the province and the arena ask it,
// so that dusk falls and rain comes on everywhere at once. T here is always the clock of the page, in seconds.
const sceneClock = () => performance.now() / 1000;
// A pace that rises with the wind cannot be had by multiplying the clock by the wind's strength. The clock counts from
// when the game was opened, so while a wind is rising or falling that product runs away, the faster the longer the game
// has been open, and whatever keeps the pace thrashes. sceneRun keeps a running sum instead: of rate, over the time
// gone by since it was last asked under the same name. T * a + sceneRun(name, T, rate) * b is then the clock kept at
// the pace a + rate * b, and it does not run away. (A clock that has gone back, or leapt, adds nothing.)
const sceneRuns = {};
function sceneRun(key, T, rate) { const s = sceneRuns[key] || (sceneRuns[key] = { t: T, v: 0 }); if (T > s.t) { s.v += Math.min(0.25, T - s.t) * rate; s.t = T; } else if (T < s.t - 1) s.t = T; return s.v; }
// The colour of the hour, at full strength or part of the way from plain daylight.
function sceneTint(sky, k) { return k >= 1 ? sky.tint : mixHex('#ffffff', sky.tint, k); }
// The corners fall away a little, so the eye rests on the middle. Drawn in the scene's own units.
function sceneVignette(ctx, w, h, a) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.5, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, 'rgba(26,15,6,0)'); g.addColorStop(1, `rgba(26,15,6,${a})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
// Rain across a scene w by h units: slanting streaks, heavier as amt goes to 1.
// Snow coming down: slow, drifting from side to side, the nearer flakes larger.
function sceneSnow(ctx, w, h, T, amt, n) {
  if (!(amt > 0)) return;
  for (let i = 0, m = Math.round((n || 90) * amt); i < m; i++) {
    const big = i % 4 === 0, x = (((i * 53.7 + Math.sin(T * 0.7 + i * 1.3) * 7 + T * 6) % (w + 20)) + w + 20) % (w + 20) - 10, y = (i * 37.3 + T * (big ? 34 : 22) + (i % 5) * 9) % (h + 8) - 4;
    ctx.fillStyle = big ? 'rgba(255,255,255,' + (0.9 * amt).toFixed(3) + ')' : 'rgba(240,246,252,' + (0.7 * amt).toFixed(3) + ')'; ctx.fillRect(Math.round(x), Math.round(y), big ? 2 : 1, big ? 2 : 1);
  }
}
// Snow lying on the ground from y down, and going again: how white is how much has fallen.
// Snow lying in the yard. Deep and whole over the open sand, with the shade that lies in any snow; drifted against
// the foot of the wall; and trodden thin along the way the men go between the doors, where the sand shows through and
// their feet have left it dark. (k: how much of it there is, 0 to 1. The sand itself is painted before it.)
function yardSnow(ctx, R, y, h, k) {
  if (!(k > 0.03)) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * 0.78 * k; R(0, y, 590, h, '#eef3f9');
  ctx.globalAlpha = was * k;
  for (let x = 0; x < 590; x += 2) { const d = 1 + Math.floor(wildHash(x >> 2, 3, 1630) * 3); R(x, y - d + 1, 2, d + 1, '#fbfcfe'); }                                  // drifted against the wall
  for (let i = 0; i < 70; i++) { const sx = (i * 97 + 13) % 580, sy = y + 16 + (i * 53) % Math.max(4, h - 20); R(sx, sy, 6 + (i % 4) * 4, 1, i % 3 ? 'rgba(176,196,222,.5)' : 'rgba(255,255,255,.9)'); }      // hollows in it, blue; and where it lies bright
  for (let x = 0; x < 590; x += 3) { const v = wildHash(x, 5, 1631); if (v > 0.38) { R(x, y + 6 + Math.floor(v * 7), 3 + (v > 0.7 ? 2 : 0), 1, 'rgba(186,160,112,.75)'); if (v > 0.8) R(x + 1, y + 7 + Math.floor(v * 5), 2, 1, 'rgba(96,104,128,.6)'); } }      // the way along the doors, trodden
  ctx.globalAlpha = was;
}
function sceneWhite(ctx, w, y, h, white) { if (!(white > 0)) return; ctx.fillStyle = 'rgba(244,248,252,' + (0.34 * white).toFixed(3) + ')'; ctx.fillRect(0, y, w, h); ctx.fillStyle = 'rgba(255,255,255,' + (0.3 * white).toFixed(3) + ')'; for (let i = 0; i < 40; i++) ctx.fillRect((i * 131 + 9) % (w - 8), y + 2 + (i * 43) % Math.max(4, h - 4), 5 + (i % 4) * 3, 1); }
// A storm in autumn: when the rain is at its heaviest the sky lights, twice in quick succession, every so often.
function sceneStorm(ctx, w, h, T, wx) {
  if (!(wx.rain > 0.7) || sceneSeason() !== 2) return;
  const n = Math.floor(T / 7), p = T - n * 7, on = Math.abs(Math.sin(n * 91.7) * 43758.5) % 1 > 0.35;
  const a = !on ? 0 : p < 0.07 ? 0.3 : p > 0.16 && p < 0.21 ? 0.2 : 0;
  if (a > 0) { ctx.fillStyle = 'rgba(236,240,255,' + a + ')'; ctx.fillRect(0, 0, w, h); }
}
// Rain. Every drop of it is going somewhere: it has a place on the ground that it is falling to, comes down the
// slant of the wind to it, and where it strikes there is a splash, in that place and at that moment, and the streak
// is gone. Then it is another drop, bound for somewhere else. (rainDrops: each drop there is just now, told to cb as
// x, y, s. While it falls s is -1 and x, y is its foot; once it has struck, x, y is where, and s goes from 0 to 1
// while the splash lasts. It is the same rain for the same T, so the splashes can be painted with the ground, under
// whoever stands on it, and the streaks last of all, over everything.)
// o: w, h of the picture; gy, bottom: between which the ground lies; vx: how fast it goes sideways as it falls;
// drop: how far above where it lands a drop is first seen (a picture seen from above: from the top of it, otherwise);
// dur: how long a splash lasts; seed.
function rainDrops(T, amt, n, o, cb) {
  if (!(amt > 0)) return;
  const vy = 340, vx = o.vx === undefined ? -70 : o.vx, gy = o.gy || 0, bot = o.bottom || o.h, dur = o.dur || 0.2, tf = (o.drop || bot + 8) / vy, P = tf + dur, sd = o.seed || 0;
  const pad = Math.ceil(Math.abs(vx) * tf), x0 = vx < 0 ? -pad : 0;      // (some land out of the picture, to the side the rain is going: or the corner it comes from would be dry)
  for (let i = 0, m = Math.round(n * amt); i < m; i++) {
    const ph = T / P + wildHash(i, 7, 3101 + sd), c = Math.floor(ph), u = (ph - c) * P;
    const lx = x0 + Math.floor(wildHash(i, c, 3102 + sd) * (o.w + pad)), ly = Math.floor(gy + wildHash(c, i, 3103 + sd) * (bot - gy));
    if (u < tf) cb(Math.round(lx - vx * (tf - u)), Math.round(ly - vy * (tf - u)), -1); else cb(lx, ly, (u - tf) / dur);
  }
}
// A drop where it has struck: it jumps, and then it is two specks going apart.
function rainSplash(ctx, x, y, s) { if (s < 0.5) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 1); } else { ctx.fillRect(x - 2, y, 1, 1); ctx.fillRect(x + 2, y, 1, 1); } }
// The rain of a picture. o as for rainDrops, and: part (1: the streaks only; 2: the splashes only; both, otherwise),
// hid(x, y): no splash is seen there; a: how strong the splashes are.
function sceneRain(ctx, w, h, T, amt, n, o) {
  if (!(amt > 0)) return;
  o = Object.assign({ w, h }, o); const part = o.part || 0, hits = [];
  ctx.fillStyle = `rgba(200,215,235,${(0.5 * amt).toFixed(3)})`;
  rainDrops(T, amt, n || 110, o, (x, y, s) => {
    if (s < 0) { if (part !== 2 && y > 0) { ctx.fillRect(x + 1, y - 6, 1, 4); ctx.fillRect(x, y - 2, 1, 2); } }
    else if (part !== 1 && x >= 0 && x < w && !(o.hid && o.hid(x, y))) hits.push(x, y, s);
  });
  if (hits.length) { ctx.fillStyle = `rgba(225,238,250,${(0.6 * (o.a === undefined ? 1 : o.a)).toFixed(3)})`; for (let q = 0; q < hits.length; q += 3) rainSplash(ctx, hits[q], hits[q + 1], hits[q + 2]); }
}

// ---------- the sky, the far country, the light and the air, shared by every scene that has them ----------
let sceneCold = false;      // winter, and out of doors: whoever is drawn in the scene that is drawing breathes a cloud (sceneBreath). The scene sets it.
let sceneFoot = 0;         // what a foot raises from the ground of the scene that is drawing: 0 dust, 1 water where it is wet, 2 snow where snow lies (yardPerson). The scene sets it.
const footOf = (wx, snowK) => snowK > 0.3 ? 2 : (wx.wet || 0) > 0.3 || (wx.rain || 0) > 0.05 ? 1 : 0;
// Breath in the cold, for the people of the yard and of the places, who are drawn twice the size of those in the town
// (whose breath is vilBreath, in village.js). From a mouth at x, y, going the way he faces (d): a small cloud that
// grows as it goes, white with a grey underside, and is gone; quicker from a man at work than from one standing.
// (moving may be a figure instead, how many breaths he takes to the second; and at, the time by some clock other
// than the page's: a fight keeps its own, which stops when the fight is stopped.)
function sceneBreath(ctx, x, y, d, seed, moving, at) {
  const u = (at === undefined ? performance.now() / 1000 : at) * (typeof moving === 'number' ? moving : moving ? 0.6 : 0.38) + seed * 0.0731, p = (u - Math.floor(u)) / 0.5; if (p > 1) return;
  const w = p < 0.25 ? 2 : p < 0.6 ? 4 : 5, hh = p < 0.25 ? 2 : 3, bx = Math.round(d > 0 ? x + p * 9 : x - p * 9 - w + 1), by = Math.round(y - p * 9) - hh + 1, was = ctx.globalAlpha;
  ctx.globalAlpha = was * 0.7 * (1 - p * p); ctx.fillStyle = '#7d90aa'; ctx.fillRect(bx, by + 1, w, hh);
  ctx.globalAlpha = was * 0.9 * (1 - p * p); ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, by, w, hh);
  ctx.globalAlpha = was;
}
let sceneSun = 1;      // which way shadows fall: 1 to the right (the light is in the east, on the left), -1 to the left
let sceneDim = 1;      // how much of a shadow the sky allows: all of it under a clear sun, little under cloud, and less by the moon
let sceneLow = 0;      // how low the sun stands, 0 at noon to 1 at the horizon: the scene that is drawing sets it, and shadows lengthen by it

// The sky down to the horizon at y = H: graded from the zenith to the horizon in narrow strips with their edges
// broken, a glow where the sun is low, stars of three sizes and a shooting star now and then, the sun with a halo,
// the moon in whatever phase the day of the month gives it, and clouds built of lobes, lit above and shaded below.
// What does not change from one frame to the next is painted once and kept. A scene is drawn at a whole number of
// canvas pixels to the unit and on whole units, so a part of it painted on a canvas of its own and laid down from
// there comes out the same, to the pixel, as painting it afresh; and the graded sky and the three ranges of hills,
// which never move, were more than half of all that was painted in a frame of the yard.
// How many canvas pixels to the unit ctx is drawing at, or 0 if it is not drawing so plainly (and then nothing is kept).
function scenePx(ctx) {
  if (typeof ctx.getTransform !== 'function' || ctx.globalAlpha !== 1 || ctx.globalCompositeOperation !== 'source-over') return 0;
  const m = ctx.getTransform();
  return m.b === 0 && m.c === 0 && m.a === m.d && m.a >= 1 && m.a === Math.round(m.a) && m.e === Math.round(m.e) && m.f === Math.round(m.f) ? m.a : 0;
}
// A canvas for a part w by h units at S pixels to the unit, ready to be painted on in units.
function sceneKeep(w, h, S, oy) {
  const cv = document.createElement('canvas'); cv.width = w * S; cv.height = h * S;
  const c = cv.getContext('2d'); c.setTransform(S, 0, 0, S, 0, -(oy || 0) * S); c.imageSmoothingEnabled = false;
  return [cv, c];
}
// Laid down again with its top left corner at x, y, pixel for pixel.
function sceneLay(ctx, kept, x, y, S) {
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(kept, x, y, kept.width / S, kept.height / S);
  ctx.imageSmoothingEnabled = sm;
}
// Whether what is painted on ctx may be worked out on a sheet of its own and laid down from there whole, the same to the
// pixel: a canvas of the page's own (the stand-in that the tests and tools paint on is told every block, as it always
// was), drawing as scenePx asks, with no shadow, no filter, and no brush of a place standing in for its fillRect
// (places.js). Gives how many canvas pixels to the unit, or 0. A picture is a great many small blocks, and on a machine
// that paints without a graphics card each block costs about the same however small it is: a sheet laid at once is one.
function sceneKeeps(ctx) {
  if (typeof CanvasRenderingContext2D !== 'function' || !(ctx instanceof CanvasRenderingContext2D) || Object.prototype.hasOwnProperty.call(ctx, 'fillRect')) return 0;
  if ((ctx.filter && ctx.filter !== 'none') || ctx.shadowBlur || ctx.shadowOffsetX || ctx.shadowOffsetY) return 0;
  return scenePx(ctx);
}
// The sky itself: graded from the zenith to the horizon in narrow strips, their edges broken.
// (Through dawn and dusk the colours change at every frame, and the broken edges were three thousand blocks of every
// frame of a landmark: where it may be (sceneKeeps), the strips are worked out a dot to the unit and laid at once.)
const skySheet = { cv: null, img: null };
function skyBands(ctx, bands, H) {
  const N = 20, cs = [];
  for (let i = 0; i < N; i++) { const f = i / (N - 1); cs.push(f < 0.5 ? mixHex(bands[0], bands[1], f * 2) : mixHex(bands[1], bands[2], (f - 0.5) * 2)); }
  if (sceneKeeps(ctx) && cs.every(c => /^#[0-9a-f]{6}$/i.test(c))) {
    const rows = Math.floor((N - 1) * H / N) + Math.ceil(H / N) + 1, sh = skySheet;
    if (!sh.cv) sh.cv = document.createElement('canvas');
    if (sh.cv.width !== 590 || sh.cv.height !== rows) { sh.cv.width = 590; sh.cv.height = rows; sh.img = null; }
    const c = sh.cv.getContext('2d'), img = sh.img || (sh.img = c.createImageData(590, rows)), d = img.data;
    skyStrips(d, cs, H, rows);
    c.putImageData(img, 0, 0);
    const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(sh.cv, 0, 0); ctx.imageSmoothingEnabled = sm;
    ctx.fillStyle = cs[N - 1];
    return;
  }
  for (let i = 0; i < N; i++) {
    const c = cs[i], y0 = Math.floor(i * H / N);
    ctx.fillStyle = c; ctx.fillRect(0, y0, 590, Math.ceil(H / N) + 1);
    if (i) for (let x = (i % 2) * 2; x < 590; x += 4) ctx.fillRect(x, y0 - 1, 2, 1);
  }
}
// The strips of skyBands as dots, a dot to the unit, onto d (the bytes of a sheet 590 wide and `rows` high): each strip
// and its broken edge laid where skyBands lays them, in the same order, in its colour ('#rrggbb').
function skyStrips(d, cs, H, rows) {
  const N = cs.length, rgb = cs.map(c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
  const dot = (x, y, p) => { const q = (y * 590 + x) * 4; d[q] = p[0]; d[q + 1] = p[1]; d[q + 2] = p[2]; d[q + 3] = 255; };
  for (let i = 0; i < N; i++) {
    const p = rgb[i], y0 = Math.floor(i * H / N), y1 = Math.min(rows, y0 + Math.ceil(H / N) + 1);
    if (y1 <= y0) continue;
    for (let x = 0; x < 590; x++) dot(x, y0, p);
    for (let y = y0 + 1; y < y1; y++) d.copyWithin(y * 2360, y0 * 2360, y0 * 2360 + 2360);
    if (i && y0 >= 1) for (let x = (i % 2) * 2; x < 590; x += 4) { dot(x, y0 - 1, p); if (x + 1 < 590) dot(x + 1, y0 - 1, p); }
  }
}
// A cloud, as the rows it is painted in. It is heaped up of round heads standing on a flat foot: big ones in the
// middle, smaller ones out at the ends, and on a fair-weather heap one or two more standing up behind. The whole
// heap is lit along the edge the light comes over (side: -1 the left, 0 overhead, 1 the right) and shaded along
// the other and under its foot, and some of the middling heads in front have the light on their crowns, so that it
// is not flat between. w is how wide it is and r how big its biggest heads are: a cloud many times wider than its
// heads is a flat bank. heavy: one with rain in it, more of it in shade and its belly dark.
// life: how much of it there is, in twelfths (CLOUD_WHOLE, or nothing said, is all of it). More than nothing and it
// is forming: its heads come one after another as small puffs apart, the middle ones first (along a bank, here and
// there), and swell until they stand into one another, and those behind stand up last. Less than nothing and it is
// going: it draws in a little, and is eaten away in shreds from its foot and its edges inward until there is
// nothing left to eat, sooner in some parts of it than in others, so that it comes apart. Each shred goes once and
// stays gone, so that nothing of it flickers.
// Each row is [x, y, how many across, tone], x from the middle of the foot and y up from it (less than nothing),
// and the tone 0 lit, 1 the body, 2 shaded, 3 the dark of the belly. Made once for each cloud at each twelfth, and
// kept (six hundred of them, and after that the oldest is let go for each new one).
const CLOUD_WHOLE = 12, cloudKept = new Map();
function cloudRows(seed, w, r, side, heavy, life) {
  if (life === undefined) life = CLOUD_WHOLE;
  const key = [seed, w, r, side, heavy, life].join(); let rows = cloudKept.get(key); if (rows) return rows;
  if (cloudKept.size >= 600) cloudKept.delete(cloudKept.keys().next().value);      // (the oldest: one a cloud has long since formed or gone past. Should it be one still in the sky, it is made again)
  const h = n => { const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
  const g = Math.abs(life) / CLOUD_WHOLE, forming = life > 0 && g < 1, going = life < 0 && g < 1, come = v => 1 - (1 - v) * (1 - v);      // (come: a head swells fast at first and then slowly)
  const flat = w > r * 12, skew = 0.8 + h(1) * 0.45, swell = 5 + h(3) * 6, base = [], back = [];
  for (let x = -w / 2, i = 0; x < w / 2 - 2 && i < 200; i++) {      // (each head stands into the one before it, however small they are, so that there is no gap between any two)
    const u = (x + w / 2) / w, e = Math.pow(Math.sin(Math.PI * Math.pow(u, skew)), flat ? 0.3 : 0.6) * (flat ? 0.7 + 0.3 * Math.sin(u * swell + h(4) * 6.3) : 1), hr = Math.max(flat ? 2.6 : 1.8, r * (0.3 + 0.7 * e) * (0.78 + 0.34 * h(10 + i)));      // (a bank rises and falls along its length)
    const first = flat ? 0.2 + 0.2 * Math.sin(u * swell * 1.7 + h(5) * 6.3) : 0.32 * (1 - e) + 0.08 * h(80 + i);      // when this head begins, of the time the cloud takes to form: the biggest first
    base.push({ x: x + hr, r: hr * (forming ? come(clamp((g - first) / 0.6, 0, 1)) : going ? 0.6 + 0.4 * g : 1), crown: i % 2 === 1 }); x += hr * 1.1;
  }
  if (!flat) for (let q = 0, m = 1 + Math.floor(h(2) * 2); q < m; q++) { const b = base[Math.floor(base.length * (0.3 + 0.4 * h(40 + q)))], hr = b.r * (0.5 + 0.2 * h(50 + q)) * (forming ? come(clamp((g - 0.5) / 0.5, 0, 1)) : 1); back.push({ x: b.x + (h(60 + q) - 0.5) * b.r * 0.9, up: b.r * 1.2, r: hr }); }      // (up: how high it stands, over the head it stands behind)
  const heads = back.concat(base).filter(q => q.r >= 1.7); for (const q of heads) q.y = q.up ? -q.up : -q.r * 0.45;
  if (!heads.length) { cloudKept.set(key, []); return []; }
  const big = Math.max(...heads.map(q => q.r));
  const x0 = Math.floor(Math.min(...heads.map(q => q.x - q.r))) - 1, x1 = Math.ceil(Math.max(...heads.map(q => q.x + q.r))) + 1, y0 = Math.floor(Math.min(...heads.map(q => q.y - q.r))) - 1, W = x1 - x0, Hh = 3 - y0;
  const tone = new Int8Array(W * Hh).fill(-1), len = Math.hypot(side * 0.45, 1), lx = side * 0.45 / len, ly = -1 / len;
  // where there is cloud at all (1), and where a middling head has the light on its crown (2)
  for (const q of heads) for (let y = Math.floor(q.y - q.r); y <= 0; y++) for (let x = Math.floor(q.x - q.r); x <= Math.ceil(q.x + q.r); x++) {
    const dx = x + 0.5 - q.x, dy = y + 0.5 - q.y, at = (y - y0) * W + x - x0; if (dx * dx + dy * dy > q.r * q.r) continue;
    if (q.crown && q.r > big * 0.4 && q.r < big * 0.9 && (dx * lx + dy * ly) / q.r > 0.55) tone[at] = 2; else if (tone[at] < 0) tone[at] = 1;
  }
  const is = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= x0 && x < x1 && y >= y0 && y <= 0 && tone[(y - y0) * W + x - x0] > 0; };
  const kl = Math.max(1, Math.round(big * 0.28)), ks = Math.max(1, Math.round(big * (heavy ? 0.5 : 0.28))), out = new Int8Array(W * Hh).fill(-1);      // (how deep the light and the shade go in, by how big it has got)
  for (let y = y0; y <= 0; y++) for (let x = x0; x < x1; x++) {
    const at = (y - y0) * W + x - x0; if (tone[at] < 0) continue;
    const lit = !is(x + lx * kl, y + ly * kl) || !is(x + lx * kl / 2, y + ly * kl / 2), shade = !is(x - lx * ks, y - ly * ks) || !is(x - lx * ks / 2, y - ly * ks / 2);
    out[at] = shade && lit ? (heavy ? 2 : 1) : shade ? (heavy && (y >= -2 || !is(x - lx * ks / 2, y - ly * ks / 2)) ? 3 : 2) : lit || tone[at] === 2 ? 0 : 1;      // (where it is thin, and so both, it is neither)
  }
  if (going) for (let y = y0; y <= 0; y++) for (let x = x0; x < x1; x++) {      // eaten away: six across at a time, the rows out of step, the foot and the edges before the middle, and some lengths of it before others
    const at = (y - y0) * W + x - x0; if (out[at] < 0) continue;
    const v = Math.sin((Math.floor((x + (y & 1) * 3 + 4096) / 6) + seed * 7.3) * 12.9898 + y * 78.233) * 43758.5453, in2 = is(x - 3, y) && is(x + 3, y) && is(x, y - 2) && is(x, y + 2), in4 = in2 && is(x - 7, y) && is(x + 7, y) && is(x, y - 4) && is(x, y + 3);
    if (v - Math.floor(v) < (1 - g) * 2.6 - (in2 ? 0.4 : 0) - (in4 ? 0.35 : 0) - 0.6 * (0.5 + 0.5 * Math.sin(x * 0.11 + seed) * Math.sin(x * 0.043 + seed * 2))) out[at] = -1;
  }
  if (g > 0.7) { let a = 0, b = W - 1; const at = (0 - y0) * W, inset = Math.max(2, Math.round(r * 0.4));      // and a row under the foot, drawn in at both ends, so that it is not cut off straight (two under a heavy one, the second drawn in further): once most of it is there, and until it begins to go
    while (a < W && out[at + a] < 0) a++; while (b >= 0 && out[at + b] < 0) b--;
    if (!going) for (let x = a + inset; x <= b - inset; x++) if (out[at + x] >= 0) out[at + W + x] = heavy ? 3 : 2;
    if (heavy && !going) for (let x = a + inset * 3; x <= b - inset * 3; x++) if (out[at + x] >= 0) out[at + W * 2 + x] = 3; }
  rows = [];
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W;) { const t = out[y * W + x]; let e = x + 1; while (e < W && out[y * W + e] === t) e++; if (t >= 0) rows.push([x + x0, y + y0, e - x, t]); x = e; }
  cloudKept.set(key, rows);
  return rows;
}
// How far the clouds have gone over, as seconds of a still day: they go faster in a wind. (at: when it was last asked,
// and over: how closed the sky was then; grown: how much there is of each cloud the weather brings, 0 to 1.)
const skyDrift = { at: null, x: 0, over: 0, grown: [] };
// The seas on the moon's face: each [x, y, how many across], from the middle of it.
const MOON_SEAS = [[-3, -6, 3], [-5, -5, 5], [2, -5, 2], [-5, -4, 5], [1, -4, 4], [-5, -3, 3], [2, -3, 4], [2, -2, 4], [-7, -1, 3], [3, -1, 4], [-7, 0, 4], [4, 0, 2], [-6, 1, 3], [-2, 2, 2], [5, 2, 2], [-3, 3, 4], [-3, 4, 3]];
const halfW = (r, dy) => Math.round(Math.sqrt(r * r - dy * dy + r * 0.6));      // half the width of a disc of radius r, in the row dy from its middle
// The sun, at (sx, sy): white hot in the middle and its own colour (col) at the rim. As it goes down (low: 0 at noon
// to 1 on the land) there is less white in it, it is redder below than above, and a bar or two of the haze that lies
// along the land (haze: its colour) shows across it. The fight out in the province has the same sun (combat.js).
function skySun(ctx, sx, sy, col, low, haze) {
  const hot = 1 - low * 0.7, was = ctx.globalAlpha;
  for (const [r, k] of [[8, 0.1], [6, 0.5], [4, 0.85]]) { const c = mixHex(col, '#fffdf0', k * hot); for (let dy = -r; dy <= r; dy++) { const w = halfW(r, dy); ctx.fillStyle = dy > 0 && low > 0.3 ? mixHex(c, '#e2553a', (low - 0.3) * (dy / 8) * 0.8) : c; ctx.fillRect(sx - w, sy + dy, w * 2, 1); } }
  if (low > 0.6) { ctx.globalAlpha = was * Math.min(1, (low - 0.6) * 3) * 0.5; ctx.fillStyle = haze; ctx.fillRect(sx - 7, sy + 2, 14, 1); ctx.fillRect(sx - 5, sy + 5, 10, 1); ctx.globalAlpha = was; }
}
const skyKept = { key: '', next: '', cv: null };      // kept once its colours have stood for two frames: through dawn and dusk they change at every frame
function sceneSkyDraw(ctx, T, sky, wx, H) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const low = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0, night = sky.night;
  sceneLow = sky.sun ? low : 0.35; sceneSun = (sky.sun || sky.moon || [0])[0] < 295 ? 1 : -1;
  sceneDim = (sky.sun ? 1 : 0.5) * (1 - Math.min(1, wx.over || 0) * 0.85) * sky.up;
  { const S = scenePx(ctx), key = S ? sky.bands.join() + '|' + H + '|' + S : '';
    if (S && key === skyKept.next && key !== skyKept.key) { const [cv, c] = sceneKeep(590, Math.floor(19 * H / 20) + Math.ceil(H / 20) + 1, S); skyBands(c, sky.bands, H); skyKept.cv = cv; skyKept.key = key; }
    skyKept.next = key;
    if (S && key === skyKept.key) sceneLay(ctx, skyKept.cv, 0, 0, S); else skyBands(ctx, sky.bands, H); }
  if (sky.sun && low > 0.25 && wx.over < 0.8) {                    // the horizon lit where the sun is going down or coming up
    const [sx] = sky.sun, g = ctx.createRadialGradient(sx, H, 0, sx, H, 220), a = (low - 0.25) * 0.6 * (1 - wx.over) * (0.25 + 0.75 * sky.up);      // (and a little of it left when the sun has gone, until the sky itself has let go of it)
    g.addColorStop(0, `rgba(255,200,130,${a.toFixed(3)})`); g.addColorStop(0.5, `rgba(255,150,100,${(a * 0.4).toFixed(3)})`); g.addColorStop(1, 'rgba(255,150,100,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 590, H);
  }
  const starK = clamp((night - 0.42) / 0.5, 0, 1), starry = starK * starK * (3 - 2 * starK) * (1 - Math.min(1, wx.over || 0) * 0.85);      // the stars: none while the sky is still lit (the evening star is the first out, below), and then all of them, slowly; and how much of them a closed sky lets through
  const clearSky = (x, y) => !sky.moon || (x - sky.moon[0]) * (x - sky.moon[0]) + (y - sky.moon[1]) * (y - sky.moon[1]) > 110;      // not behind the moon: no star shows through the dark part of it
  if (starry > 0.05) {
    for (let i = 0; i < 70; i++) { ctx.globalAlpha = starry * 0.16; if (clearSky(40 + i * 7.4 + ((i * 37) % 23), 4 + i * 0.5 + ((i * 53) % 17))) R(40 + i * 7.4 + ((i * 37) % 23), 4 + i * 0.5 + ((i * 53) % 17), 1, 1, '#c8d0f0'); }      // the milky way, faint, slanting across
    for (let i = 0; i < 110; i++) {
      const x = (i * 131) % 588, y = (i * 47) % Math.max(10, H - 8), big = i % 9 === 0, tw = 0.45 + 0.55 * Math.sin(T * (1.1 + (i % 5) * 0.35) + i * 2.1);
      ctx.globalAlpha = starry * (big ? 0.6 + 0.4 * tw : 0.3 + 0.5 * tw); if (!clearSky(x, y)) continue;
      R(x, y, 1, 1, i % 11 === 0 ? '#ffd8b0' : i % 13 === 0 ? '#b8d0ff' : '#f4f6ff'); if (big && tw > 0.5) { R(x - 1, y, 3, 1, '#f4f6ff'); R(x, y - 1, 1, 3, '#f4f6ff'); }
    }
    { const C = [[[60, 18], [74, 14], [88, 16], [100, 22], [118, 20], [126, 30], [112, 34]], [[420, 12], [432, 22], [444, 30], [436, 40], [452, 44], [460, 26], [428, 30]]];      // two figures the eye picks out, and a planet that does not twinkle
      for (const fig of C) { ctx.globalAlpha = starry * 0.12; ctx.fillStyle = '#c8d0f0'; for (let q = 0; q < fig.length - 1; q++) { const [ax, ay] = fig[q], [bx, by] = fig[q + 1], n2 = Math.max(Math.abs(bx - ax), Math.abs(by - ay)); for (let t2 = 0; t2 < n2; t2 += 3) if (clearSky(ax + (bx - ax) * t2 / n2, ay + (by - ay) * t2 / n2)) ctx.fillRect(Math.round(ax + (bx - ax) * t2 / n2), Math.round(Math.min(H - 10, ay + (by - ay) * t2 / n2)), 1, 1); } ctx.globalAlpha = starry * 0.95; for (const [ax, ay] of fig) if (ay < H - 8 && clearSky(ax, ay)) { R(ax, ay, 2, 1, '#ffffff'); R(ax, ay - 1, 1, 3, '#e8ecff'); } }
      ctx.globalAlpha = starry; if (clearSky(250, 26)) { R(250, 26, 2, 2, '#ffc890'); R(249, 26, 4, 1, 'rgba(255,200,144,.5)'); } ctx.globalAlpha = 1; }
    const sc = (T * 0.021 + 0.4) % 1;
    if (sc < 0.012 && starry > 0.6) { const k = sc / 0.012, sx = 120 + ((Math.floor(T * 0.021 + 0.4) * 173) % 340) + k * 60, sy = 6 + k * 22; ctx.globalAlpha = (1 - k) * starry; for (let q = 0; q < 8; q++) R(sx - q * 2, sy - q * 0.7, 2, 1, q < 2 ? '#ffffff' : '#c8d0f0'); }
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 1 - wx.over * 0.9;
  if (sky.sun) {
    const sx = Math.round(sky.sun[0]), sy = Math.round(sky.sun[1]), g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 34 + low * 20);
    g.addColorStop(0, 'rgba(255,244,205,.6)'); g.addColorStop(0.3, 'rgba(255,232,176,.26)'); g.addColorStop(1, 'rgba(255,220,160,0)'); ctx.fillStyle = g; ctx.fillRect(sx - 60, sy - 60, 120, 120);
    skySun(ctx, sx, sy, sky.sunCol, low, mixHex(sky.bands[2], sky.sunCol, 0.35));
  }
  // The moon, in whatever phase the day of the month gives it (sixteen days from new to new, and never quite new, so
  // that there is always some of it to see by): the lit part of its face with its seas on it, and the edge of the
  // dark a curve across it, as it is on a ball. Nothing is painted of the dark part: the sky shows there, without
  // its stars (clearSky, above). It is amber while it is low, and pale while the sky is still light.
  if (sky.moon) {
    const mx = Math.round(sky.moon[0]), my = Math.round(sky.moon[1]), ph = (((typeof G !== 'undefined' && G && G.day) || 0) % 16) / 16, c = Math.min(0.45, Math.cos(ph * Math.PI * 2)), amber = clamp((my - 50) / 45, 0, 1) * 0.7;
    const lit = dy => { const w = halfW(8, dy), t = Math.round(c * w); return ph < 0.5 ? [t, w] : [-w, -t]; };      // from where to where it is lit, in the row dy from its middle
    ctx.globalAlpha = (1 - wx.over * 0.9) * (0.45 + 0.55 * clamp(night * 1.3, 0, 1));
    const g = ctx.createRadialGradient(mx, my, 4, mx, my, 30); g.addColorStop(0, `rgba(210,220,255,${(0.12 + 0.1 * (1 - c)).toFixed(3)})`); g.addColorStop(1, 'rgba(210,220,255,0)'); ctx.fillStyle = g; ctx.fillRect(mx - 40, my - 40, 80, 80);
    ctx.fillStyle = mixHex('#f2f3ee', '#f3d4a2', amber);
    for (let dy = -8; dy <= 8; dy++) { const [a, b] = lit(dy); if (b > a) ctx.fillRect(mx + a, my + dy, b - a, 1); }
    ctx.fillStyle = mixHex('#c3c9dc', '#d6ac84', amber);
    for (const [x, y, n] of MOON_SEAS) { const [a, b] = lit(y), x0 = Math.max(x, a), x1 = Math.min(x + n, b); if (x1 > x0) ctx.fillRect(mx + x0, my + y, x1 - x0, 1); }
    if (c > -0.95) for (let dy = -7; dy <= 7; dy++) { const [a, b] = lit(dy); if (b - a > 1) ctx.fillRect(mx + (ph < 0.5 ? a : b - 1), my + dy, 1, 1); }      // (and the edge of the dark is not sharp)
  }
  ctx.globalAlpha = 1;
  // Rays standing up from a low sun, and the far side of the sky flushed. They come as the sun gets low (rise), and go
  // as it sinks behind the land, so that there is nothing left of them when it is gone (set: how much of it is up,
  // from yardSky); each is brightest at the sun and is lost in the sky further up, its edges
  // are soft (three wedges, one inside another), and each comes and goes a little on its own.
  if (sky.sun && low > 0.45 && wx.over < 0.7) {
    const [sx, sy] = sky.sun, ease = v => v * v * (3 - 2 * v), rise = ease(clamp((low - 0.45) / 0.35, 0, 1)), set = sky.up, ray = rise * set * (1 - wx.over);
    ctx.globalCompositeOperation = 'lighter';
    if (ray > 0.01) for (let q = 0; q < 6; q++) {
      const an = -Math.PI / 2 + (q - 2.5) * 0.36 + Math.sin(T * 0.05 + q) * 0.03, w = 0.05 + (q % 2) * 0.03, own = 0.6 + 0.4 * Math.sin(T * 0.13 + q * 1.9), a = 0.05 * ray * own;
      const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, 230); g.addColorStop(0, `rgba(255,214,150,${a.toFixed(3)})`); g.addColorStop(0.45, `rgba(255,214,150,${(a * 0.55).toFixed(3)})`); g.addColorStop(1, 'rgba(255,214,150,0)'); ctx.fillStyle = g;
      for (const k of [1.7, 1, 0.45]) { ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(an - w * k) * 260, sy + Math.sin(an - w * k) * 260); ctx.lineTo(sx + Math.cos(an + w * k) * 260, sy + Math.sin(an + w * k) * 260); ctx.closePath(); ctx.fill(); }
    }
    ctx.globalCompositeOperation = 'source-over';
    const fx = sx < 295 ? 590 : 0, g2 = ctx.createRadialGradient(fx, H, 0, fx, H, 240); g2.addColorStop(0, `rgba(230,150,190,${((low - 0.45) * 0.5 * set).toFixed(3)})`); g2.addColorStop(1, 'rgba(230,150,190,0)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, 590, H);
  }
  if (night > 0.1 && night < 0.75 && wx.over < 0.6) { const ex = (sky.sun || sky.moon)[0] < 295 === !!sky.sun ? 120 : 470, ey = H - 52, tw = Math.sin(T * 2.3) > -0.4; ctx.globalAlpha = clearSky(ex, ey) ? Math.min(1, (night - 0.1) * 4) * (1 - wx.over) : 0; R(ex, ey, 2, 2, '#fffbe8'); if (tw) { R(ex - 2, ey, 6, 1, '#fff4c8'); R(ex, ey - 2, 1, 6, '#fff4c8'); } ctx.globalAlpha = 1; }      // the evening star, first out: on the side the sun has gone down on, or is to come up on, and clear of the way it and the moon go
  // The clouds. Each is a heap of round heads on a flat foot (cloudRows), lit from the side the sun or the moon is on,
  // and from overhead when it is under it or the sky is closed; their tops take the gold of a low sun and their
  // undersides its red. They go over on the wind, the near ones faster than the far (skyDrift).
  const overK = Math.min(1, wx.over || 0), lowK = sky.sun ? low * sky.up * (1 - overK) : 0, lightX = overK > 0.6 ? null : (sky.sun || sky.moon || [295])[0];      // (under a closed sky the low sun does not get at them)
  const top = mixHex(sky.moon && night > 0.5 ? mixHex(sky.cloud, '#b4bee8', 0.5) : mixHex(sky.cloud, '#ffffff', (0.6 - 0.25 * overK) * (1 - night)), '#ffe9b8', lowK * 0.35), under = mixHex(mixHex(sky.cloud, sky.bands[0], 0.42), sky.sunCol || sky.cloud, lowK * 0.45);
  const near = [top, sky.cloud, under, mixHex(mixHex(under, sky.bands[0], 0.35), mixHex('#56606e', '#10141f', night), overK * 0.5)], hazed = k => near.map(c => mixHex(c, sky.bands[2], k)), far = hazed(0.45);
  // (still: there is no telling how long it has been, or the weather is not what it was a moment ago: the first sight of a picture, or of another one. Then every cloud is at once as the weather has it.)
  const still = skyDrift.at === null || Math.abs(T - skyDrift.at) > 1 || Math.abs(overK - skyDrift.over) > 0.08, dt = still ? 0 : clamp(T - skyDrift.at, 0, 0.25);
  skyDrift.x = skyDrift.at === null ? T : skyDrift.x + dt * (1 + 2.5 * (wx.gust || 0)); skyDrift.at = T; skyDrift.over = overK;
  // How much there is of cloud n of those the weather brings, in twelfths, for cloudRows: it takes six seconds to form once the weather calls for it (on), and seven to go once it no longer does. No cloud is there one moment and not the next.
  const life = (n, on) => { const was = skyDrift.grown[n], g = still || was === undefined ? +on : clamp(was + (on ? dt / 6 : -dt / 7), 0, 1); skyDrift.grown[n] = g; return Math.round(g * CLOUD_WHOLE) * (on ? 1 : -1); };
  const fresh = (((typeof G !== 'undefined' && G && G.day) || 0) % 5) * 97;      // (they are other clouds each day, for five days)
  const D = skyDrift.x, cloud = (cx, cy, seed, w, r, heavy, cols, n) => { cx = Math.round(cx); cy = Math.round(cy); const side = lightX === null ? 0 : lightX > cx + 70 ? 1 : lightX < cx - 70 ? -1 : 0; for (const q of cloudRows(seed, w, r, side, heavy, n)) { ctx.fillStyle = cols[q[3]]; ctx.fillRect(cx + q[0], cy + q[1], q[2], 1); } };
  // mares' tails, very high: two or three thin streaks together, each thicker in the middle and swept up at its end
  ctx.globalAlpha = 0.38 * (1 - overK);
  if (overK < 0.95) for (let i = 0; i < 4; i++) {
    const cx = Math.round((D * 0.45 + i * 205) % 820) - 115, cy = Math.round(H * 0.05) + 3 + (i * 7) % Math.max(4, Math.round(H * 0.14));
    for (let s = 0; s < 2 + i % 2; s++) { const x = cx + s * 15 - (s % 2) * 6, y = cy + s * 4, n = 3 + (i + s) % 2, e = x + n * 11;      // (it climbs a row at a time, and no part of it is laid twice)
      for (let q = 0; q < n; q++) R(x + q * 11, y - q, 13, 1, top); R(x + 13, y, 8, 1, top); R(x - 6, y + 1, 8, 1, top); R(e + 2, y - n, 4, 1, top); R(e + 5, y - n - 1, 3, 1, top); R(e + 7, y - n - 2, 2, 1, top); }
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5; i++) cloud((D * (0.5 + (i % 3) * 0.18) + i * 163) % 760 - 80, H * (0.5 + ((i * 5) % 4) * 0.035), 40 + i + fresh, 26 + (i * 11) % 18, 4, 0, far);      // small ones far off, low down, pale with the air between
  if (wx.rain > 0.1 || wx.over > 0.7) { ctx.globalAlpha = 0.18 * Math.max(wx.rain, wx.over - 0.6); ctx.fillStyle = sky.bands[0]; for (let i = 0; i < 3; i++) { const vx = ((T * 3 + i * 230) % 800) - 100; for (let q = 0; q < 16; q++) ctx.fillRect(Math.round(vx + q * 6 - (H - 50) * 0.25), 34 + (q % 3) * 3, 1, 1), ctx.fillRect(Math.round(vx + q * 6), 30, 2, H - 34 - (q % 4) * 5); } }      // rain already falling, far off, under the cloud
  ctx.globalAlpha = 1;
  { const deck =clamp((overK - 0.35) / 0.65, 0, 1);      // a closed sky has a roof on it: long banks of cloud, one behind another, going slowly over. They come up from the horizon, the far ones small and pale and the ones overhead big and dark
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {      // (two to a row, one half a sky behind the other and a little after it)
      const k = i / 5, w = 240 + i * 24 + (i * 67) % 60, n = life(8 + i * 2 + j, deck * 7.5 - i > 0.5 + j * 0.4); if (!n) continue;
      cloud((D * (0.6 + k * 1.2) + i * 173 + j * (315 + w / 2)) % (630 + w) - w / 2 - 20, H * (0.62 - k * 0.5) + j * 2, 60 + i + j * 20 + fresh, w, 7 + Math.round(k * 6), 1, hazed(0.45 * (1 - k)), n);
    } }
  for (let i = 0; i < 11; i++) {                 // three in fair weather, a sky full of them in foul
    const big = i >= 3, n = big ? life(i - 3, overK * 8.5 - (i - 3) > 0.5) : CLOUD_WHOLE, r = big ? 9 + i % 3 : [11, 8, 9][i]; if (!n) continue;
    cloud((D * (1.6 + (i % 4) * 0.4) * (big ? 1.2 : 1) + i * 263) % 800 - 105, Math.max(Math.round(r * 1.5) + 3, H * (big ? 0.2 + ((i * 37) % 32) / 100 : [0.3, 0.19, 0.42][i])), i * 5 + 2 + fresh, big ? 70 + (i * 29) % 36 : [60, 40, 50][i], r, big ? 1 : 0, near, n);
  }
  ctx.globalAlpha = 1;
}

// The country beyond: three ranges, each paler and bluer than the one in front, their crests rolling and lit from
// above, with woods, a terraced slope and a white house far off on the nearest. base is where they meet whatever
// stands in front; deep is how far below that they are filled in.
const HILLS = [{ c: '#b4c6c4', l: '#c4d4d0', amp: 30, f: 0.011, up: 4 }, { c: '#97b3a4', l: '#a9c2b2', amp: 23, f: 0.017, up: 2 }, { c: '#7fa27a', l: '#92b488', amp: 16, f: 0.024, up: 0 }];
// How high range k stands at x.
function hillY(k, x, base, seed) {
  const ly = HILLS[k], ph = seed * 1.7 + k * 2.3;
  return Math.round(base - ly.up - ly.amp * (0.55 + 0.3 * Math.sin(x * ly.f + ph) + 0.15 * Math.sin(x * ly.f * 2.7 + ph * 1.9) + 0.06 * Math.sin(x * 0.13 + ph)));
}
const hillsKept = new Map();      // the last few countries painted, each on a canvas of its own
function sceneHills(ctx, base, sky, deep, seed, T) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const S = scenePx(ctx), top = base - 44;      // nothing of them stands higher than that, and the kept canvas runs a little below their foot for a terrace or a house low on the slope
  if (S) {
    const se = sceneSeason(), key = base + '|' + deep + '|' + seed + '|' + S + '|' + se;
    let cv = hillsKept.get(key);
    if (!cv) { const made = sceneKeep(590, 56 + deep, S, top); hillsPaint(made[1], base, deep, seed, se); cv = made[0]; if (hillsKept.size >= 3) hillsKept.delete(hillsKept.keys().next().value); hillsKept.set(key, cv); }
    sceneLay(ctx, cv, 0, top, S);
  } else hillsPaint(ctx, base, deep, seed, sceneSeason());
  if (T != null) { const hx = 60 + (seed * 97) % 440, hy = hillY(2, hx >> 1 << 1, base, seed) + 4; for (let q = 0; q < 3; q++) { const p2 = (T * 0.12 + q / 3) % 1; ctx.globalAlpha = 0.45 * (1 - p2); R(hx + 2 + p2 * 7, hy - 3 - p2 * 12, 2 + Math.round(p2 * 2), 2, '#e4e0d8'); } } ctx.globalAlpha = 1;      // the hearth of the white house, lit
  const hz = ctx.createLinearGradient(0, base - 22, 0, base + 2); hz.addColorStop(0, 'rgba(230,236,228,0)'); hz.addColorStop(1, 'rgba(230,236,228,.3)'); ctx.fillStyle = hz; ctx.fillRect(0, base - 22, 590, 24 + deep);      // PASS 19: haze lying at the foot of the hills
}
// The ranges themselves, and what stands on them: none of it moves.
function hillsPaint(ctx, base, deep, seed, se) {
  const R0 = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }, tone = {};
  const R = (x, y, w, h, c) => R0(x, y, w, h, se ? tone[c] || (tone[c] = seasonHex(c, se, /^#(5f8a5c|76a070|86a494|8fb07e)$/.test(c) ? 1.7 : 1)) : c);      // every green of it turned to the season, the woods most of all
  HILLS.forEach((ly, k) => {
    const ys = [];
    for (let x = 0; x < 590; x += 2) {
      const y = hillY(k, x, base, seed);
      ys.push(y); R(x, y, 2, base - y + deep, ly.c); R(x, y, 2, 1, ly.l); if ((x >> 1) % 3 === 0) R(x, y + 1, 2, 1, ly.l);
      if (se === 3 && k < 2) { R0(x, y, 2, 2 - k, '#f4f8fa'); if ((x >> 1) % 4 === 0) R0(x, y + 2 - k, 2, 2, 'rgba(244,248,250,.6)'); }      // snow lying on the far ranges
    }
    if (k === 1) for (let x = 6; x < 590; x += 14) { const y = ys[x >> 1]; if (((x * 7 + seed) % 5) < 3) { R(x, y + 3, 5, 2, '#86a494'); R(x + 1, y + 2, 3, 1, '#86a494'); } }      // woods on the middle range
    if (k === 2) {
      for (let x = 4; x < 590; x += 9) { const y = ys[x >> 1]; if (((x * 11 + seed * 3) % 7) < 4) { R(x, y - 1, 3, 3, '#5f8a5c'); R(x + 1, y - 2, 1, 1, '#5f8a5c'); R(x, y - 1, 1, 1, '#76a070'); } }      // trees along the near crest
      const tx = 150 + (seed * 53) % 260; for (let q = 0; q < 4; q++) R(tx + q * 2, ys[(tx >> 1) + q + 6] + 5 + q * 2, 34 - q * 4, 1, '#8fb07e');                                                               // a slope cut into terraces
      const hx = 60 + (seed * 97) % 440, hy = ys[hx >> 1] + 4; R(hx, hy, 8, 4, '#eee6d0'); R(hx - 1, hy - 2, 10, 2, '#c0623c'); R(hx + 3, hy + 2, 1, 2, '#5a4334'); R(hx + 10, hy - 4, 1, 8, '#3f6446'); R(hx + 9, hy - 2, 3, 4, '#3f6446');      // a white house, and its cypress
    }
  });
}

// Light from a flame or a window: soft, falling away evenly on every side.
function sceneGlow(ctx, x, y, r, rgb, a) {
  if (!(a > 0)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`); g.addColorStop(0.45, `rgba(${rgb},${(a * 0.45).toFixed(3)})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
}
// A dark back between two wings. The tips follow the wrists a little late in the beat.
function skyBird(ctx, x, y, beat, d, swift) {
  const flap = Math.round(Math.sin(beat)), tip = Math.round(Math.sin(beat - 0.7)), reach = swift ? 1 : 2;
  ctx.fillStyle = '#2a2a33';
  ctx.fillRect(x - 1, y, 3, 1);
  for (const side of [-1, 1]) {
    ctx.fillRect(x + (side < 0 ? -2 : 1), y + flap, 2, 1);
    ctx.fillRect(x + (side < 0 ? -2 - reach : 3), y + flap + tip, reach, 1);
  }
  if (!swift) ctx.fillRect(x + d, y - 1, 1, 1);
}
// Birds in the sky of any scene: a skein going over now and then, and at evening swifts hawking low over the roofs.
function sceneBirds(ctx, T, sky, wx, H, seed) {
  if (sky.night > 0.5 || wx.rain > 0.3) return;
  const q = ((T + seed * 11) % 53) / 9;
  if (q < 1) for (let i = 0; i < 6; i++) {
    const x = 610 - q * 660 + Math.abs(i - 2.5) * 7, y = 16 + seed % 14 + Math.sin(q * 5) * 5 + (i - 2.5) * 3;
    skyBird(ctx, Math.round(x), Math.round(y), T * 19 + i * 1.7, -1, false);
  }
  if (sky.sun && sky.sun[0] > 380) for (let i = 0; i < 4; i++) {
    const a = T * 70 / (150 + i * 30) + i * 2 + seed, x = 295 + Math.cos(a) * (150 + i * 30) + Math.sin(a * 2.3) * 30;
    skyBird(ctx, Math.round(x), Math.round(H - 34 + Math.sin(a * 1.7) * 14 + i * 3), T * 32 + i, 1, true);
  }
}
// Wet weather. Every light lies on the wet ground in a long broken streak; the ground takes a sheen of the sky;
// puddles hold the sky and are ringed where drops fall; water runs off the eaves (eaveDrops); and in a heavy storm, lightning.
// lights are [x, y]; eaves are [x, w, y]; own says the scene has no puddles or lightning of its own.
// What lies on the ground (sceneWetGround: the sheen, and the puddles) is painted with the ground, before anything
// that stands on it, so that it is behind whoever and whatever is there. What is left for sceneWet is in the air or
// is light: and a light's streak on the wet is not laid over anybody who stands in front of it (folk: each [x, y],
// where his feet are).
function sceneWetGround(ctx, T, sky, wx, gy, own) {
  if (!(wx.wet > 0) && !(wx.rain > 0)) return;
  const wet = Math.max(wx.wet, wx.rain * 0.6), night = sky.night;
  for (let i = 0; i < 16; i++) { ctx.fillStyle = `rgba(${night > 0.5 ? '120,140,200' : '236,240,246'},${(0.05 * wet).toFixed(3)})`; ctx.fillRect((i * 149 + 20) % 560, gy + 8 + (i * 31) % Math.max(8, 176 - gy), 22 + (i % 4) * 12, 1); }
  if (!own) return;
  const pc = mixHex('#8a7a62', sky.bands[2], 0.6), pl = mixHex('#b8a888', sky.bands[1], 0.75);
  for (let i = 0; i < 7; i++) {
    const px = 40 + (i * 131) % 520, py = gy + 14 + (i * 23) % Math.max(6, 164 - gy), w = Math.round((16 + (i % 3) * 8) * wet); if (w < 5) continue;
    ctx.fillStyle = pc; ctx.fillRect(px - (w >> 1), py, w, 2); ctx.fillRect(px - (w >> 1) + 2, py + 2, w - 4, 1); ctx.fillRect(px - (w >> 1) + 2, py - 1, w - 5, 1); ctx.fillStyle = pl; ctx.fillRect(px - (w >> 2), py, w >> 2, 1);
    if (wx.rain > 0.1) { const rp = (T * 1.6 + i * 0.37) % 1; ctx.fillStyle = `rgba(236,244,252,${(0.6 * (1 - rp)).toFixed(3)})`; ctx.fillRect(Math.round(px - 1 - rp * 4), py, Math.round(2 + rp * 8), 1); }
  }
}
function sceneWet(ctx, T, sky, wx, gy, lights, eaves, own, folk) {
  if (!(wx.wet > 0) && !(wx.rain > 0)) return;
  const wet = Math.max(wx.wet, wx.rain * 0.6), night = sky.night;
  if (own && wx.rain > 0.8) { const tick = Math.floor(T * 8), hit = ((tick * 7919) % 97) === 0; if (hit || ((tick - 1) * 7919) % 97 === 0) { ctx.fillStyle = `rgba(236,240,255,${hit ? 0.3 : 0.1})`; ctx.fillRect(0, 0, 590, 190); } }
  const hid = (x, y) => !!folk && folk.some(([fx, fy]) => Math.abs(fx - x) < 9 && fy > y + 1 && fy - 46 < y);      // (somebody nearer than that bit of the ground, and over it)
  if (night > 0.15) for (const [lx, ly] of lights) {               // each light, drawn out long on the wet
    for (let q = 0; q < 9; q++) { const yy = gy + 3 + q * 3, wob = Math.round(Math.sin(T * 2.2 + q * 1.3 + lx) * 1.5); if (yy > 188) break; if (hid(lx, yy)) continue; ctx.fillStyle = `rgba(255,190,100,${(0.3 * wet * night * (1 - q / 10)).toFixed(3)})`; ctx.fillRect(Math.round(lx - 2 + wob), yy, 4 - (q > 5 ? 1 : 0), 2); }
  }
  ctx.fillStyle = 'rgba(214,230,246,.7)';                           // water coming off the eaves: a drop is longer for the pace it has got up, and splashes as the rain does
  for (const [ex, ew, ey] of eaves) eaveDrops(T, ex, ew, ey + 2, gy, (x, y, s, far) => { if (s < 0) { const yy = Math.round(y); ctx.fillRect(x, yy, 1, Math.min(far > 0.5 ? 3 : 2, gy - yy)); } else rainSplash(ctx, x, gy, s); });
}
// Water off an eave. A drop gathers at a place on the eave and lets go, and then it falls as anything falls (EAVE_G:
// so many dots a second faster with every second, which is the pull of the earth by the measure of a man). So it is
// longer coming down from a high roof than from an awning and is going faster when it lands, and the same drop is
// never quick in one shower and slow in the next. How hard it rains says how many of the places are dripping, and
// nothing about the pace of a drop: each place has a beat of its own that the weather does not touch, and at each
// beat it lets a drop go or does not, by the weather of the moment it would let go (so no drop comes or goes in the
// air while the rain is coming on or going off). When the rain is over a few of them drip on while the roof is wet.
// (eaveDrops: each drop there is just now off an eave that runs from x for w, falling from top to the ground at gy,
// told to cb as x, y, s, far. While it falls s is -1, y is its head and far how much of the way down it has come; once
// it has struck, s goes from 0 to 1 while its splash lasts. It is the same water for the same T.)
const EAVE_G = 220, EAVE_SPLASH = 0.16;
function eaveMuch(wx) { return Math.max(wx.rain > 0 ? 0.25 * Math.min(1, wx.rain / 0.15) + 0.75 * wx.rain : 0, 0.3 * (wx.wet - 0.4) / 0.6); }
function eaveDrops(T, x, w, top, gy, cb) {
  const h = gy - top; if (!(h > 2)) return;
  const tf = Math.sqrt(2 * h / EAVE_G), live = tf + EAVE_SPLASH, now = eaveMuch(yardWeather(T)), still = now === eaveMuch(yardWeather(T - live));      // (still: the weather has not changed since the oldest drop in the air let go)
  if (still && !(now > 0)) return;
  for (let q = 0; q < w; q += 3) {
    const P = live + 0.08 + wildHash(x, q, 1539) * 0.5, ph = T / P + wildHash(q, x, 1540), c = Math.floor(ph), u = (ph - c) * P;
    if (u >= live || !(wildHash(c, x * 31 + q, 1541) < (still ? now : eaveMuch(yardWeather(T - u))))) continue;
    const px = x + q + (wildHash(x + q, c, 1542) < 0.5 ? 0 : 1);      // (not all in a row)
    if (u < tf) cb(px, top + 0.5 * EAVE_G * u * u, -1, u / tf); else cb(px, gy, (u - tf) / EAVE_SPLASH, 1);
  }
}
// PASS 11. A fire: three tongues that lick up out of step with each other round a pale core, and sparks going up.
// Out of doors the weather is on it (air: the scene's weather, and nothing under a roof). In a wind it is laid over
// downwind, flatter the harder it blows and never still, and its sparks go off along the ground; in rain it burns low.
function sceneFlame(ctx, T, x, y, h, col, air) {
  const lean = sceneLeanOf(T, x, air), wet = air ? air.rain || 0 : 0; h = h * (1 - 0.35 * wet) * (1 - 0.22 * Math.min(1, lean));
  for (let q = -1; q <= 1; q++) { const lick = Math.round((0.6 + 0.4 * Math.sin(T * (9 + q * 2.3) + x + q * 2)) * h * (q ? 0.7 : 1)); sceneLean(ctx, x - 1 + q * 2, y - lick, 3, lick, col || '#e2702a', y, lean); sceneLean(ctx, x + q * 2, y - lick - 1, 1, 1, col || '#e2702a', y, lean); }
  const core = Math.max(1, Math.round(h * (0.55 + 0.15 * Math.sin(T * 13 + x)))), c2 = Math.max(1, Math.round(core * 0.6)); sceneLean(ctx, x - 1, y - core, 3, core, '#f5c04a', y, lean); sceneLean(ctx, x, y - c2, 1, c2, '#fff0b0', y, lean);
  sceneSparks(ctx, T, x, y - h, air, Math.round(lean * h));
  if (typeof shadeHeat === 'function') shadeHeat(ctx, x, y, 7 + h, 18 + h * 3, (h - 3) / 9);      // and the air over it swims, the more the bigger the fire: hardly at all over a lamp (shade.js)
}
// How far over a flame at x is laid by the wind just now: dots downwind for each dot it stands up.
function sceneLeanOf(T, x, air) { const g = air ? air.gust || 0 : 0; return g > 0.02 ? Math.max(0, g * (0.6 + 0.3 * Math.sin(T * 6 + x * 0.3) + 0.14 * Math.sin(T * 13.7 + x))) : 0; }
// A block of a flame that leans: each row of it a little further downwind than the row under (base: the row its foot is on).
// Cloth hung by its top edge, in a wind: its foot swings out downwind, further the harder it blows, and it is never
// still. sceneSwing says how far over a piece at x is just now (dots across for each dot down; nothing in still air,
// and k for how light the cloth is); sceneCloth draws a block of it, each row further over than the row above (top:
// the row it hangs from).
function sceneSwing(T, x, gust, k) { return gust > 0.02 ? gust * (k || 1) * (0.42 + 0.36 * Math.sin(T * 4.2 + x * 0.37) + 0.2 * Math.sin(T * 9.1 + x)) : 0; }
function sceneCloth(ctx, x, y, w, h, col, sw, top) {
  x = Math.round(x); y = Math.round(y); ctx.fillStyle = col;
  if (!sw) { ctx.fillRect(x, y, w, h); return; }
  for (let j = 0; j < h; j++) ctx.fillRect(x + Math.round(sw * (y + j - top)), y + j, w, 1);
}
function sceneLean(ctx, x, y, w, h, col, base, lean) {
  x = Math.round(x); y = Math.round(y); ctx.fillStyle = col;
  if (!lean) { ctx.fillRect(x, y, w, h); return; }
  for (let j = 0; j < h; j++) ctx.fillRect(x + Math.round(lean * (base - 1 - y - j)), y + j, w, 1);
}
function sceneSparks(ctx, T, x, y, air, dx) {
  const g = air ? air.gust || 0 : 0, wet = air ? air.rain || 0 : 0;
  for (let q = 0; q < 3; q++) { const p = (T * (0.5 + q * 0.17) + q * 0.37 + x * 0.13) % 1; if (wet > 0.3 && q) continue; ctx.fillStyle = `rgba(255,${200 - Math.round(p * 90)},${110 - Math.round(p * 80)},${(0.9 * (1 - p) * (1 - wet * 0.5)).toFixed(2)})`; ctx.fillRect(Math.round(x + (dx || 0) + Math.sin(p * 7 + q * 2 + x) * (2 + p * 5) + p * g * 30), Math.round(y - p * (22 - g * 13 - wet * 8)), 1, 1); }
}
// PASS 12. A plaque for a name: a gold frame with a bevel, a stud at each end, and a shadow under it so it stands off the wall.
function scenePlaque(ctx, x, y, w, gold) {
  const R = (px, py, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(px), Math.round(py), ww, hh); }, l = x - w / 2;
  signRects.push({ x0: Math.round(l) - 1, y0: y - 8, x1: Math.round(l) + w + 4, y1: y + 3, foot: y });
  R(l, y - 6, w + 3, 11, 'rgba(0,0,0,.28)'); R(l - 1, y - 8, w + 2, 11, '#e0aa3e'); R(l - 1, y - 8, w + 2, 1, '#f6d27a'); R(l - 1, y + 2, w + 2, 1, '#a8782a'); R(l, y - 7, w, 9, gold ? '#5a3d1c' : '#241812'); R(l, y - 7, w, 1, gold ? '#6e4c26' : '#33241a');
  R(l + 1, y - 3, 1, 1, '#e0aa3e'); R(l + w - 2, y - 3, 1, 1, '#e0aa3e');
}
// Two signs on the same line that would overlap are moved apart, each by half of what they overlap by and a little
// over, and kept inside the picture: a long word on one (so many hurt, so many running) does not lie over its
// neighbour's. (Each sign: x, y as sceneSign takes them, and its text.)
function signsApart(signs) {
  const half = q => Math.ceil((provTextW(q.text) + 8) / 2) + 2;
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < signs.length; i++) for (let j = i + 1; j < signs.length; j++) {
    const a = signs[i].x <= signs[j].x ? signs[i] : signs[j], b = a === signs[i] ? signs[j] : signs[i];
    if (Math.abs(a.y - b.y) >= 12) continue;
    const over = (a.x + half(a)) - (b.x - half(b)) + 2; if (over <= 0) continue;
    a.x = Math.max(half(a) + 2, a.x - Math.ceil(over / 2)); b.x = Math.min(588 - half(b), b.x + Math.ceil(over / 2));
  }
}
// A sign: a name on a plaque, its middle at x and the foot of its letters at y (gold: one that matters this week). Kept
// inside the picture, however long the name is.
function sceneSign(ctx, x, y, text, gold) {
  const tw = provTextW(text), w = tw + 8; x = Math.max(Math.ceil(w / 2) + 2, Math.min(588 - Math.ceil(w / 2), Math.round(x))); y = Math.round(y);
  scenePlaque(ctx, x, y, w, gold);
  provText(ctx, text, Math.round(x - w / 2) + 4, y - 5, gold ? '#ffe9a0' : '#f2e6cc');
}
// One run at both scales. Each row gives the knee, the sandal, the elbow and the hand.
// The other side is half a stride ahead. Both feet leave the ground twice in a stride.
const CHILD_RUN = [
  [ 2, -4,  2, -1, -4, -3, -10], [ 0, -4,  0, -1, -3, -1,  -9],
  [-1, -4, -3, -1,  0,  3, -10], [-3, -4, -5, -2,  1,  4, -12],
  [-3, -5, -5, -4,  2,  4, -13], [-1, -5, -4, -4,  1,  3, -11],
  [ 1, -5, -2, -3, -2,  0,  -9], [ 3, -5,  2, -2, -4, -3, -11]
];
function childStride(walk, tunic) {
  // As with the grown townsfolk, the same colours always give the same head of hair.
  const tied = personKind({ tunic }).hsh % 3 === 0;
  if (walk == null) return { near: [0, -4, 0, -1, 1, 1, -9], far: [-2, -4, -2, -1, -2, -2, -9], up: 0, tied };
  const step = Math.floor(walk * 4 / Math.PI) & 7;
  return { near: CHILD_RUN[step], far: CHILD_RUN[(step + 4) & 7], up: step % 4 === 3 ? 1 : 0, tied };
}

// A child on the street, half a man's height. The one watching the games stands still.
function sceneChild(ctx, x, y, d, walk, tunic) {
  const X = Math.round(x), Y = Math.round(y), { near, far, up, tied } = childStride(walk, tunic);
  const skin = '#d9a57c', dim = '#ad7354', hair = '#482818', dark = shade(tunic, 0.68), light = shade(tunic, 1.26);
  ctx.fillStyle = up ? 'rgba(0,0,0,.14)' : 'rgba(0,0,0,.23)'; ctx.fillRect(X - 5 + up, Y - 1, 10 - 2 * up, 2);
  _spr.n = 0;
  const P = (a, b, w, h, c) => sprPut(d > 0 ? X + a : X - a - w, Y + b, w, h, c, 1);
  const A = (a, b, w, h, c) => sprPut(d > 0 ? X + a : X - a - w, Y + b, w, h, c, 0);
  const joint = (a, b, u, v, c) => {
    const n = Math.max(1, Math.abs(u - a), Math.abs(v - b));
    for (let i = 0; i <= n; i++) P(Math.round(a + (u - a) * i / n), Math.round(b + (v - b) * i / n), 2, 2, c);
  };
  for (const pose of [far, near]) {
    const [k, knee, f, sole] = pose, c = pose === near ? skin : dim;
    joint(-1, -7 - up, k, knee, c); joint(k, knee, f, sole - 1, c);
    P(f, sole, 3, 1, '#562d1b'); A(f, sole - 1, 1, 1, '#85512e');
  }
  // The arms swing against the legs, the sleeve over the upper arm.
  const arm = (pose, c, cloth) => {
    const [, , , , elbow, hand, high] = pose;
    joint(0, -14 - up, elbow, -11 - up, cloth);
    joint(elbow, -11 - up, hand, high - up, c);
    A(hand, high + 1 - up, 2, 1, dim);
  };
  arm(far, dim, dark);
  P(-3, -14 - up, 6, 9, tunic); P(-2, -15 - up, 4, 1, tunic);
  A(-3, -14 - up, 1, 9, dark); A(1, -14 - up, 1, 8, light);
  A(-3, -10 - up, 6, 1, '#713d24'); A(1, -10 - up, 1, 1, '#ffdb86');
  A(-2, -7 - up, 5, 1, light); A(-1, -9 - up, 1, 3, dark);
  arm(near, skin, tunic); A(0, -14 - up, 2, 1, light);
  // A lock falls over the ear. A second catches the light at the crown.
  P(-2, -20 - up, 5, 5, skin); P(3, -17 - up, 1, 1, skin); A(0, -15 - up, 2, 1, dim);
  P(-2, -21 - up, 4, 1, hair); P(-3, -20 - up, 6, 1, hair); P(-3, -19 - up, 2, 3, hair);
  if (tied) { P(-5, -19 - up, 2, 2, hair); P(-5, -17 - up, 1, 1, hair); A(-4, -19 - up, 1, 2, '#efbf5a'); }
  A(-2, -20 - up, 2, 1, '#885535'); A(0, -19 - up, 1, 1, hair); A(-1, -18 - up, 1, 2, dim);
  A(1, -18 - up, 1, 1, '#1c1310'); A(1, -17 - up, 1, 1, '#f2bc8b');
  personLay((a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); });
}
// PASS 18. The rest of the town, seen over the wall in the middle distance: roofs at all heights, a pediment, a tower, smoke.
function sceneTown(ctx, base, seed, T) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }, hv = q => { const v = Math.sin((seed * 7 + q) * 127.1) * 43758.5; return v - Math.floor(v); };
  for (let i = 0, x = -6; x < 596; i++) {
    const w = 16 + Math.floor(hv(i) * 22), h = 8 + Math.floor(hv(i + 50) * 14), wc = ['#dccfae', '#e6dcc2', '#cfc0a0', '#d8c9a2'][Math.floor(hv(i + 90) * 4)], kind = hv(i + 130);
    R(x, base - h, w, h, wc); R(x + w - 2, base - h, 2, h, shade(wc, 0.86));
    if (kind > 0.9) { for (let q = 0; q < 5; q++) R(x - 1 + q * 2, base - h - 1 - q, w + 2 - q * 4, 1, '#e8e2d2'); for (let q = 2; q < w - 2; q += 4) R(x + q, base - h + 2, 1, h - 2, '#c9c2ae'); }      // a temple front
    else if (kind > 0.82) { R(x + 2, base - h - 12, 7, 12, wc); R(x + 1, base - h - 14, 9, 2, '#b5522e'); R(x + 4, base - h - 9, 2, 3, '#5a4334'); }                                                    // a tower
    else { R(x - 1, base - h - 3, w + 2, 3, '#b5522e'); R(x - 1, base - h - 3, w + 2, 1, '#cf6a40'); for (let q = 2; q < w; q += 4) R(x + q, base - h - 3, 1, 3, '#963f22'); }
    if (hv(i + 170) > 0.4) { R(x + 3, base - h + 3, 2, 3, '#5a4334'); if (w > 22) R(x + w - 7, base - h + 3, 2, 3, '#5a4334'); }
    if (hv(i + 210) > 0.78 && T != null) for (let q = 0; q < 3; q++) { const p = (T * 0.1 + q / 3 + i) % 1; ctx.globalAlpha = 0.4 * (1 - p); R(x + (w >> 1) + p * 8, base - h - 5 - p * 14, 2 + Math.round(p * 2), 2, '#e4e0d8'); } ctx.globalAlpha = 1;
    x += w + 1 + Math.floor(hv(i + 250) * 3);
  }
  const g = ctx.createLinearGradient(0, base - 30, 0, base); g.addColorStop(0, 'rgba(226,232,228,.34)'); g.addColorStop(1, 'rgba(226,232,228,.10)'); ctx.fillStyle = g; ctx.fillRect(0, base - 30, 590, 30);      // and the air between here and there
}
// PASS 32. The colour of the whole picture at that hour and in that weather, laid over last: gold when the sun is low,
// grey-blue in rain, a little cold by moonlight. Slight; it pulls a scene together.
function sceneGrade(ctx, sky, wx) {
  const low = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0;
  if (low > 0.3 && wx.over < 0.7) { ctx.fillStyle = `rgba(255,170,90,${((low - 0.3) * 0.09 * (1 - wx.over) * sky.up).toFixed(3)})`; ctx.fillRect(0, 0, 590, 190); }
  if (wx.rain > 0 || wx.over > 0.3) { ctx.fillStyle = `rgba(120,132,152,${(Math.max(wx.rain, wx.over * 0.6) * 0.09).toFixed(3)})`; ctx.fillRect(0, 0, 590, 190); }
  if (sky.night > 0.5) { ctx.fillStyle = `rgba(40,50,110,${((sky.night - 0.5) * 0.1).toFixed(3)})`; ctx.fillRect(0, 0, 590, 190); }
  { const se = sceneSeason(); if (se === 2) { ctx.fillStyle = 'rgba(255,196,120,.05)'; ctx.fillRect(0, 0, 590, 190); } else if (se === 3) { ctx.fillStyle = 'rgba(176,198,230,.075)'; ctx.fillRect(0, 0, 590, 190); } }      // autumn is warm, winter cold
  const g = ctx.createLinearGradient(0, 0, 0, 190); g.addColorStop(0, 'rgba(255,255,255,.03)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.05)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 590, 190);
}
// PASS 33. Bunting for a games week: a line of little flags in the town's colours, slung between two points and lifting in the wind.
function sceneBunting(ctx, T, x0, x1, y, wx) {
  const R = (x, yy, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(yy), w, h); }, n = Math.floor((x1 - x0) / 9);
  for (let i = 0; i <= n; i++) { const f = i / n, sag = Math.sin(f * Math.PI) * 7, fx = x0 + f * (x1 - x0), fy = y + sag, lift = Math.round(Math.sin(T * 2 + sceneRun('gust', T, wx.gust) * 4 + i * 0.8) * (0.6 + wx.gust * 1.6)); R(fx, fy, 9, 1, '#5a4a36'); if (i < n) { const c = ['#c23b2e', '#e8b545', '#3a6ea8', '#f1ead8'][i % 4]; R(fx + 2, fy + 1, 5, 2, c); R(fx + 3 + (lift > 0 ? 1 : 0), fy + 3, 3, 2, c); R(fx + 4 + lift, fy + 5, 1, 1, shade(c, 0.8)); } }
}
// Moths about a light after dark: three of them, never still.
function sceneMoths(ctx, T, x, y, a) {
  if (!(a > 0.2)) return;
  for (let q = 0; q < 3; q++) {
    const an = T * (2.3 + q * 0.9) + x * 0.7 + q * 2.1, r = 4 + q * 2 + Math.sin(T * 1.7 + q) * 2;
    const u = Math.round(x + Math.cos(an) * r), v = Math.round(y + Math.sin(an * 1.3) * r * 0.7);
    ctx.fillStyle = `rgba(255,244,214,${(0.75 * a).toFixed(3)})`;
    ctx.fillRect(u, v, 1, 1);
    if (Math.sin(T * 31 + q) > 0) { ctx.fillRect(u - 1, v - 1, 1, 1); ctx.fillRect(u + 1, v - 1, 1, 1); }
  }
}
// The same light where it lies on the ground: a flattened pool.
function scenePool(ctx, x, y, r, rgb, a) { ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.32); sceneGlow(ctx, 0, 0, r, rgb, a); ctx.restore(); }

// The air between you and the scene, from the ground at gy down: mist lying at dawn, motes in the daylight, the
// front of the picture a little darker than the back, and what the wind carries (splash: unless the scene does its own).
function sceneAir(ctx, T, sky, wx, gy, splash) {
  for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(30,18,6,${(0.035 * (i + 1)).toFixed(3)})`; ctx.fillRect(0, 190 - (4 - i) * 5, 590, 5); }
  if (sky.night < 0.6) {                                           // the shadows of the clouds going over the ground
    ctx.fillStyle = `rgba(20,24,44,${((0.05 + 0.05 * wx.over) * (1 - sky.night)).toFixed(3)})`;
    for (let i = 0; i < 3; i++) { const cx = ((T * (5 + i * 2) + i * 260) % 900) - 150, cy = gy + 16 + i * 14, rx = 70 + i * 24; for (let dy = -6; dy <= 6; dy += 2) { const w = Math.round(rx * Math.sqrt(1 - (dy * dy) / 49)); ctx.fillRect(Math.round(cx - w + dy * 2), cy + dy, w * 2, 2); } }
  }
  if (sky.sun && sky.sun[0] < 200 && wx.rain < 0.2) {            // early: mist along the ground, going as the sun gets up
    const a = clamp((200 - sky.sun[0]) / 160, 0, 1) * 0.11;
    for (let i = 0; i < 5; i++) { const mx = ((T * (2 + i) + i * 150) % 760) - 120, w = 120 + i * 30; ctx.fillStyle = `rgba(236,236,228,${a.toFixed(3)})`; ctx.fillRect(Math.round(mx), gy - 6 + i * 9, w, 5); ctx.fillRect(Math.round(mx + 14), gy - 8 + i * 9, w - 30, 2); ctx.fillRect(Math.round(mx + 10), gy - 1 + i * 9, w - 24, 2); }
  }
  if (sky.night < 0.3 && wx.rain < 0.1) {                         // dust in the light
    for (let i = 0; i < 16; i++) { const x = ((i * 89 + T * (3 + i % 4)) % 620) - 15, y = gy - 44 + ((i * 53) % 90) + Math.sin(T * 0.6 + i) * 5; ctx.fillStyle = `rgba(255,246,214,${(0.16 + 0.16 * Math.sin(T * 0.9 + i * 1.3)).toFixed(3)})`; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  }
  if (splash && wx.gust > 0) {                                     // sand and leaves on the wind
    ctx.fillStyle = `rgba(245,228,185,${(0.4 * wx.gust).toFixed(3)})`;
    for (let i = 0; i < 14; i++) ctx.fillRect(Math.floor((i * 83 + T * 170) % 660 - 40), gy + 6 + (i * 37) % Math.max(8, 180 - gy), 10 + (i % 3) * 5, 1);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? `rgba(111,138,58,${wx.gust.toFixed(2)})` : `rgba(168,114,46,${wx.gust.toFixed(2)})`; ctx.fillRect(Math.round((i * 211 + T * 120) % 640 - 20), Math.round(gy + 22 + (i * 23) % 30 - Math.abs(Math.sin(T * 5 + i)) * 8), 2, 1); }
  }

}

// How far down the picture the sun and the moon come up from and go down to (the middle of the disc). It is under the
// land in every scene (the lowest skyline anywhere is at 93, and the disc is 8 high above its middle), so that they
// rise from behind the land and sink behind it whole, and are never put out while half of them still shows.
const SKY_SET = 104;
function yardSky(T, hour) {
  let u = ((T / YARD_DAY) + 0.2) % 1;                         // begin in mid-morning
  if (typeof landHour === 'function') u = landHour(u);         // (at a place out in the province, the hour a day spent there has brought it to: lands.js)
  if (hour != null) u = hour;
  if (yardForce && yardForce.u != null) u = yardForce.u;
  let i = 0; while (i < YARD_KEYS.length - 2 && u >= YARD_KEYS[i + 1].at) i++;
  const a = YARD_KEYS[i], b = YARD_KEYS[i + 1], t = (u - a.at) / (b.at - a.at);
  // (the colours: out of the day and out of the night slowly, and into them slowly, so that neither begins or ends at a stroke)
  const hu = u < YARD_HUES[0].at ? u + 1 : u; let j = 0; while (j < YARD_HUES.length - 2 && hu >= YARD_HUES[j + 1].at) j++;
  const ha = YARD_HUES[j], hb = YARD_HUES[j + 1], h0 = clamp((hu - ha.at) / (hb.at - ha.at), 0, 1), ht = ha.hold && hb.hold ? 0 : ha.hold ? Math.pow(h0, 1.7) : hb.hold ? 1 - Math.pow(1 - h0, 1.7) : h0;
  const sunP = u < 0.70 ? u / 0.70 : -1, moonP = u >= 0.70 ? (u - 0.70) / 0.30 : -1;
  const arc = p => [40 + p * 510, SKY_SET - Math.sin(p * Math.PI) * (SKY_SET - 12)];
  const low = sunP >= 0 ? 1 - Math.sin(sunP * Math.PI) : 1;   // 0 at noon, 1 at the horizon
  // How much of the sun, or of the moon, is up: all of it for most of its way across, and less and less of it over the
  // last of its way down behind the land (and the first of its way up), to nothing where it goes out. Whatever it
  // lights, and the shadows it throws, go by this, so that none of them is there one moment and gone the next when
  // the sun is put out and the moon is lit.
  const body = arc(sunP >= 0 ? sunP : moonP), upK = clamp((SKY_SET - 3 - body[1]) / 22, 0, 1), up = upK * upK * (3 - 2 * upK);
  return {
    bands: ha.bands.map((c, k) => mixHex(c, hb.bands[k], ht)), tint: mixHex(ha.tint, hb.tint, ht), cloud: mixHex(ha.cloud, hb.cloud, ht), up,
    night: a.night + (b.night - a.night) * t,
    sun: sunP >= 0 ? arc(sunP) : null, sunCol: mixHex('#fbeab0', '#f08a4a', Math.max(0, low * 1.4 - 0.4)), moon: moonP >= 0 ? arc(moonP) : null,
    shadow: { len: Math.round(2 + low * 12), a: 0.2 },
  };
}

// Cloud takes the colour out of the sky and the light off whatever is under it: the sky of an hour (as yardSky gave
// it, and it is changed as it is handed in) under the weather of that hour. The yard has it so, and the small
// pictures of the bar at the side (art.js).
function skyDull(sky, wx) {
  if (!(wx.over > 0)) return sky;
  const grey = mixHex('#8d98a3', '#1a2030', sky.night);
  sky.bands = sky.bands.map(c => mixHex(c, grey, wx.over * 0.8));
  sky.cloud = mixHex(sky.cloud, mixHex('#7f8894', '#2a3248', sky.night), wx.over * 0.7);
  sky.tint = mixHex(sky.tint, mixHex('#aab2c0', '#59669c', sky.night), wx.over * 0.75);
  sky.shadow = { len: sky.shadow.len, a: 0.2 * (1 - wx.over * 0.6) };
  return sky;
}

// Keep one sheet per still part of the yard. A new wall replaces the old one as the school makes its name.
const yardSheets = new Map();
function yardStill(ctx, draw, x, y, w, h, variant) {
  const S = sceneKeeps(ctx);
  let sheet = yardSheets.get(draw);
  if (!S || !sheet || sheet.cv.width !== w * S || sheet.variant !== variant) {
    const [cv, c] = S ? sceneKeep(w, h, S, y) : [null, ctx];
    if (S) c.translate(-x, 0);
    draw((px, py, width, height, col) => { c.fillStyle = col; c.fillRect(Math.round(px), Math.round(py), width, height); }, variant);
    if (!S) return;
    sheet = { cv, variant }; yardSheets.set(draw, sheet);
  }
  sceneLay(ctx, sheet.cv, x, y, S);
}

// From the main menu the last of the sun is still above the ridge. The arches catch it along
// their eastern lip. Keep the piers on the far hillside, behind the cypresses and the school.
function titleAqueduct(R) {
  const stone = '#694461', dark = '#493754', edge = '#da8766';
  R(61, 48, 173, 4, stone); R(61, 48, 173, 1, '#f8ac76'); R(61, 50, 173, 1, dark);
  for (let i = 0; i <= 12; i++) {
    const x = 62 + i * 14;
    R(x, 52, 3, 21, dark); R(x + 2, 52, 1, 18, stone); R(x + 3, 57, 1, 10, edge);
    R(x - 1, 57, 5, 2, stone); R(x, 57, 4, 1, '#926071');
    if (i % 4 === 0) { R(x - 1, 46, 5, 11, stone); R(x - 2, 46, 7, 1, edge); R(x + 3, 47, 1, 9, '#bc7763'); }
    if (i === 12) break;
    R(x + 3, 52, 3, 1, dark); R(x + 3, 53, 1, 2, dark);
    R(x + 11, 52, 3, 1, dark); R(x + 13, 53, 1, 2, dark);
    R(x + 3, 55, 1, 2, edge); R(x + 4, 53, 1, 2, '#b66c64');
    R(x + 6, 49, 1, 1, '#503854'); R(x + 11, 49, 1, 1, '#503854');
  }
}

// A few torn streaks of cloud across the setting sun, and swifts going home over the wall.
function titleAfterglow(R, T, sun) {
  const [x, y] = sun;
  for (const [dx, dy, w] of [[-46, -5, 18], [-35, -6, 12], [-27, -3, 15], [-20, 2, 17], [4, 0, 21], [17, -1, 16], [38, -5, 8]]) {
    R(x + dx, y + dy, w, 1, '#ffbc7aad'); R(x + dx + 4, y + dy + 1, w - 6, 1, '#e2826cb0');
  }
  const flight = (T + 4) % 23;
  if (flight > 16) return;
  const flock = [1, -3, 4, 0, 7];
  for (let i = 0; i < flock.length; i++) {
    const bx = 602 - flight * 41 + i * 8, by = 38 + Math.sin(flight * 0.8 + i * 0.3) * 4 + flock[i];
    const wing = Math.sin(T * 13 + i * 2) > 0.4 ? 1 : -1;
    R(bx, by, 2, 1, '#35253c'); R(bx - 2, by + wing, 2, 1, '#35253c'); R(bx + 2, by + wing, 2, 1, '#35253c');
  }
}

// The evening practice circle. Feet have worn through the chalk at both ends.
function titleCircle(R) {
  for (let q = 0; q < 84; q++) {
    const a = q * Math.PI / 42, x = 295 + 66 * Math.cos(a), y = 161 + 13 * Math.sin(a);
    if (q % 13 < 2 || q % 21 === 2) continue;
    const w = 1 + Math.round(Math.abs(Math.sin(a)) * 4);
    R(x - w / 2, y + 1, w, 1, '#632e2355'); R(x - w / 2, y, w, 1, q % 3 ? '#fff4c59e' : '#ffe7ac70');
  }
  for (const d of [-1, 1]) for (let k = 0; k < 12; k++) {
    const x = 295 + d * (9 + k * 11 % 39), y = 157 + k * 7 % 13;
    R(x, y, 3 + k % 4, 1, '#8a492c60'); R(x + 1, y + 1, 2, 1, '#ffe09f90');
  }
}

// The distance, in the dots of the picture, at which each stroke in SWINGS meets a guard.
const TITLE_REACH = { hack: 39, thrust: 43, hook: 34, rise: 34, under: 53, rake: 45, over: 51, cut: 34, left: 43 };
// The height of the point or edge at the end of the stroke, for the chips off a post.
const YARD_HIT = { hack: 18, thrust: 21, hook: 14, rise: 30, under: 21, rake: 14, over: 20, cut: 16, left: 23 };

// Bronze fire bowls stand at the back of the ring. Their flames join the other lights of
// the yard, so that the sand, the men and everyone who walks past take the light in turn.
function titleBrazier(ctx, R, T, x, y, wx, fires) {
  const black = '#28191d', bronze = '#9c542d', gold = '#ffc060';
  R(x - 10, y, 21, 2, '#3b192568'); R(x - 7, y + 2, 14, 1, '#50232c55');
  R(x - 1, y - 15, 3, 15, black); R(x, y - 14, 1, 11, bronze);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const px = x + d * (3 + i);
      R(px - 1, y - 15 + i * 4, 3, 4, black); R(px - d, y - 15 + i * 4, 1, 3, i < 2 ? gold : bronze);
    }
    R(x + d * 6 - 2, y, 5, 1, black);
  }
  R(x - 5, y - 7, 11, 2, black); R(x - 4, y - 7, 9, 1, bronze);
  R(x - 8, y - 20, 17, 4, black); R(x - 6, y - 16, 13, 2, black);
  R(x - 5, y - 15, 11, 1, bronze); R(x - 7, y - 19, 15, 2, bronze);
  for (let i = -6; i <= 6; i += 3) R(x + i, y - 19, 1, 2, gold);
  R(x - 9, y - 21, 19, 2, black); R(x - 8, y - 21, 17, 1, gold);
  R(x - 6, y - 22, 13, 1, '#ff742f');
  for (let i = -5; i <= 5; i += 2) {
    const h = Math.round(3 + 2 * Math.sin(T * 8 + i * 4 + x));
    R(x + i, y - 22 - h, 2, h, '#f17a24'); R(x + i, y - 23, 1, 1, '#ffdb76');
  }
  sceneFlame(ctx, T, x, y - 22, 12, null, wx);
  fires.push([x, y - 25, 28]);
}

// A flight of steps climbs the terraced hill to a small temple. The town is pale through the morning haze.
function yardRidge(R) {
  for (let j = 0; j < 13; j++) {
    const d = j * 5, x = 116 - d;
    R(x, 52 + j * 2, 48 + d * 2, 2, j < 5 ? '#98a996' : '#869e89');
    if (j % 3 === 1) R(x + 4, 52 + j * 2, 40 + d * 2, 1, '#abb69c');
  }
  for (const [x, y, h] of [[88, 64, 13], [92, 63, 9], [109, 57, 16], [114, 55, 11], [166, 59, 17], [180, 63, 12], [184, 64, 16], [207, 70, 9]]) {
    R(x, y - h, 1, h, '#748e83'); R(x - 1, y - h + 4, 3, h - 5, '#748e83'); R(x - 1, y - h + 4, 1, h - 7, '#8da68d');
  }
  R(120, 40, 40, 11, '#8d9185'); R(124, 42, 25, 8, '#aca998');
  for (let x = 121; x < 151; x += 5) {
    R(x, 42, 2, 9, '#dfd5b6'); R(x - 1, 41, 4, 1, '#eee1bd'); R(x + 2, 43, 1, 8, '#b8b7a0');
  }
  for (let j = 0; j < 7; j++) {
    R(134 - 3 * j, 33 + j, 14 + j * 6, 1, '#ad7965');
    R(134 - 3 * j, 33 + j, 3 + j * 6, 1, '#e4daba');
    if (j > 1) R(138 - 3 * j, 33 + j, j * 6 - 5, 1, '#beaa8d');
  }
  R(117, 40, 45, 1, '#cec7ad'); R(116, 51, 47, 1, '#e6dcbf'); R(116, 52, 47, 2, '#b9b39d');
  for (let j = 0; j < 8; j++) R(129 - j * 2, 54 + j * 2, 11 + j, 1, '#d7cfb3');
  for (const [x, y, w] of [[72, 61, 14], [95, 58, 19], [103, 63, 16], [158, 61, 14], [175, 64, 19], [196, 66, 11]]) {
    R(x, y, w, 9, '#cbbda0'); R(x + w - 5, y, 5, 9, '#a19f8c');
    R(x - 1, y - 1, w + 2, 2, '#af7962'); R(x + 1, y - 2, w - 2, 1, '#d59978');
    for (let k = 2; k < w - 5; k += 4) R(x + k, y + 3, 2, 3, '#888c82');
  }
}

// The crown breaks into little sprays of leaves, with the light on the top of each. In winter only its forks remain.
function yardTree(R, season) {
  R(268, 44, 4, 34, '#4a3524'); R(268, 44, 1, 34, '#785333'); R(269, 34, 2, 11, '#4a3524');
  for (const [x, y, w] of [[262, 50, 7], [271, 47, 9], [254, 43, 5], [281, 39, 6], [264, 34, 6], [275, 44, 5]]) R(x, y, w, 2, '#4a3524');
  for (let j = 0; j < 6; j++) { R(258 + j, 44 + j, 2, 2, '#4a3524'); R(278 + j, 46 - j, 2, 2, '#4a3524'); }
  if (season === 3) return;
  const [dark, mid, lit, tip] = [['#315333', '#497238', '#699446', '#8aaa54'], ['#294a2e', '#3b6435', '#547e3c', '#759845'], ['#754623', '#a25a26', '#ca802d', '#e9a346']][season];
  for (const [x, y, w, h] of [[269, 43, 22, 9], [254, 46, 12, 8], [289, 45, 10, 7], [279, 37, 14, 9], [262, 36, 13, 8], [270, 31, 11, 6], [271, 45, 10, 7]]) {
    for (let j = -h; j < h; j++) {
      const span = Math.round(w * Math.sqrt(1 - j * j / (h * h + 1)));
      R(x - span, y + j, span * 2, 1, j > h / 3 ? dark : mid);
    }
    for (let j = 0; j < w; j++) {
      const dx = j * 2 - w, dy = Math.round(h * (0.5 * Math.abs(dx) / w - 0.91) + wildHash(x, j, 514) * h);
      R(x + dx, y + dy, 4, 2, lit); R(x + dx - 1, y + dy + 1, 2, 2, lit);
      if (j % 2) R(x + dx, y + dy - 1, 2, 1, tip);
    }
  }
}

// The wall guard marches with his spear upright. Under the thatch he rests the butt on the deck.
function yardSentry(ctx, x, d, walk, underRoof) {
  const kit = soldierKit({ knob: underRoof ? null : '#b72a22' }), tip = underRoof ? -38 : -46;
  yardPerson(ctx, x, underRoof ? 64 : 88, d, {
    staff: 1, tunic: '#7a2a20', hair: '#3b261a', moving: !underRoof, walk, hand: [3, -23],
    on(P, A) {
      kit(P, A);
      P(5, tip + 5, 1, -tip - 5, '#814829'); A(5, tip + 6, 1, 2, '#d69d44');
      P(4, tip + 2, 3, 4, '#65737b'); P(5, tip, 1, 5, '#cedae0');
      A(4, tip + 2, 1, 3, '#fff5d6'); A(5, tip + 5, 1, 1, '#4c4140');
      A(5, -23, 1, 2, '#4c2d19'); A(5, -23, 1, 1, '#d9a57c');
    }
  });
}
// The tower is high enough to stand under with a spear. Its ragged eaves are bound down with rope.
function yardWatch(R) {
  for (const x of [388, 404]) {
    R(x, 23, 4, 55, '#483222'); R(x, 24, 2, 52, '#815933'); R(x, 30, 1, 34, '#a8804a');
    for (let i = 0; i < 6; i++) R(x === 388 ? x + i : x + 1 - i, 30 - i, 3, 2, '#664528');
    for (const y of [32, 34, 60, 62]) R(x, y, 4, 1, '#b8975e');
  }
  R(385, 63, 26, 4, '#493121'); R(385, 63, 26, 2, '#986f3e');
  R(386, 56, 24, 2, '#69482c'); R(386, 56, 24, 1, '#b48a54');
  for (let x = 393; x < 405; x += 5) R(x, 58, 1, 5, '#69482c');
  R(382, 22, 32, 3, '#493121');
  for (let i = 0; i < 6; i++) {
    const x = 391 - i * 2, y = 12 + i * 2, w = 14 + i * 4;
    R(x, y, w, 2, i % 2 ? '#af8342' : '#caa059'); R(x + w - 5, y, 5, 2, '#906837');
    for (let j = 1; j < w - 1; j += 4) R(x + j, y, 1, 2 + (i === 5 ? j % 3 : 0), j % 3 ? '#92632d' : '#ddba71');
  }
  R(390, 11, 16, 2, '#906837'); R(390, 11, 16, 1, '#e2be83'); R(386, 18, 24, 1, '#876537');
}

const YARD_WALL = [
  { c: '#835e37', d: '#543922', l: '#a27a49' }, { c: '#b69b70', d: '#90734f', l: '#d0b98f' },
  { c: '#c9ac7c', d: '#997b54', l: '#e4cda2' }, { c: '#d6ccb8', d: '#ac9b83', l: '#f0e8d6' }
];
// Two points have broken off. Nothing is scraped out of the hillside behind them.
function stakeTop(x) {
  return x === 120 || x === 408 ? 72 : 67 + ((x >> 3) * 7 % 3);
}
function yardWall(R, t) {
  const W = YARD_WALL[t];
  if (!t) {
    R(0, 74, 590, 54, W.d);
    for (let x = 0; x < 590; x += 8) {
      const y = stakeTop(x), fresh = [56, 200, 344, 472].includes(x), c = fresh ? '#a07c4d' : x % 3 ? W.c : '#775533';
      R(x + 1, y + 4, 7, 124 - y, c); R(x + 1, y + 4, 1, 124 - y, W.l); R(x + 7, y + 5, 1, 123 - y, '#6a492c');
      R(x + 2, y + 2, 5, 3, c); R(x + 3, y, 3, 3, fresh ? '#cc9e61' : W.l); R(x + 2, y + 2, 1, 2, W.l);
      for (let q = 0; q < 4; q++) R(x + 2 + (q * 7 + x) % 5, 76 + (x * 5 + q * 17) % 42, 1, 3 + (x + q) % 7, q % 2 ? 'rgba(255,210,130,.13)' : 'rgba(54,26,12,.19)');
      if (x % 3 === 1) { R(x + 3, 89 + x % 19, 2, 3, '#604126'); R(x + 3, 92 + x % 19, 2, 1, W.l); }
    }
    for (const y of [80, 108]) {
      R(0, y, 590, 6, '#513521'); R(0, y, 590, 4, '#73502e'); R(0, y, 590, 1, W.l);
      for (let x = 4; x < 590; x += 16) { R(x, y + 1, 2, 2, '#443022'); R(x, y + 1, 1, 1, '#b9a178'); }
    }
    for (let x = 112; x < 510; x += 96) {
      for (let j = 0; j < 24; j++) { R(x + j, 105 - j, 6, 4, '#543922'); R(x + j, 104 - j, 5, 3, '#91683b'); R(x + j, 104 - j, 2, 1, '#b08a56'); }
      for (const j of [1, 22]) R(x + 2 + j, 105 - j, 2, 2, '#483224');
    }
    return;
  }
  R(0, 74, 590, 54, W.d);
  for (let r = 0; r < 7; r++) {
    const y = 79 + r * 7;
    for (let x = (r % 2) * 10 - 20; x < 590; x += 20) {
      const v = wildHash(x, r, 1601);
      R(x, y, 19, 6, W.c); R(x + 1, y, 17, 1, 'rgba(255,248,224,.24)');
      if (v > 0.68 || v < 0.24) R(x, y, 19, 6, v > 0.68 ? 'rgba(255,244,214,.14)' : 'rgba(40,24,8,.09)');
      R(x + Math.floor(14 * v), y + 3, 2 + r % 3, 1, 'rgba(98,60,34,.10)');
      if (v < 0.17) { R(x, y + 5, 3, 1, W.d); R(x, y + 4, 1, 1, W.d); }
    }
  }
  if (t >= 2) for (let x = 0; x < 590; x += 14) {
    R(x, 69, 8, 5, W.c); R(x + 6, 69, 2, 5, W.d); R(x - 1, 68, 10, 2, W.l);
  }
  R(0, 74, 590, 4, W.c); R(0, 74, 590, 1, W.l); R(0, 77, 590, 3, 'rgba(48,24,8,.22)');
  for (let x = 12; x < 590; x += 16) R(x, 75, 1, 2, W.d);
  if (t >= 2) {
    R(0, 80, 590, 7, '#98392a'); R(0, 80, 590, 1, '#d98b4d'); R(0, 86, 590, 1, '#e5b758');
    if (t === 3) for (let x = 0; x < 590; x += 8) {
      R(x, 82, 5, 1, '#f7d280'); R(x, 83, 1, 2, '#f7d280'); R(x + 4, 83, 1, 1, '#f7d280'); R(x + 3, 84, 5, 1, '#f7d280');
    }
  }
  for (let x = 16; x < 590; x += 56) {
    R(x, 79, 10, 49, 'rgba(47,24,12,.22)'); R(x, 79, 7, 49, W.c); R(x, 79, 2, 49, W.l); R(x + 6, 79, 1, 49, W.d);
    for (const y of [78, 123]) { R(x - 2, y, 11, 4, W.d); R(x - 2, y, 11, 2, W.l); }
  }
}
// Each oak leaf hangs on three iron straps. The open leaf shows a strip of the street beyond the threshold.
function yardDoors(R, open) {
  R(519, 82, 36, 46, '#281b16');
  for (const d of [-1, 1]) {
    const x = d < 0 ? 522 : 538;
    if (d > 0 && open) {
      R(x, 86, 12, 42, '#e5cd9d'); R(x, 86, 12, 12, '#b9d0e0');
      R(x, 97, 12, 15, '#c69f73'); R(x, 96, 12, 2, '#a4472e'); R(x, 98, 12, 1, '#814b31');
      R(x + 1, 101, 3, 4, '#6e5238'); R(x + 7, 102, 4, 10, '#846145'); R(x, 112, 12, 1, '#b8a077');
      R(x, 119, 8, 1, '#d2b47e'); R(x, 86, 12, 3, 'rgba(48,20,8,.25)');
      continue;
    }
    R(x, 85, 14, 42, '#512c1e');
    for (let i = 0; i < 4; i++) {
      const px = x + i * 4;
      R(px, 85, i === 3 ? 2 : 3, 42, i % 2 ? '#734129' : '#824a2a');
      R(px, 86, 1, 40, '#915731'); R(px + 1, 91 + (i * 11) % 25, 1, 7, '#66371e');
    }
    for (const y of [91, 104, 120]) {
      const sx = x + (d < 0 ? 0 : 4);
      R(sx, y, 10, 3, '#332624'); R(sx, y, 10, 1, '#64554a');
      R(sx + 1, y + 1, 1, 1, '#b69968'); R(sx + 8, y + 1, 1, 1, '#b69968');
    }
    const k = d < 0 ? 533 : 540;
    R(k - 2, 102, 5, 7, '#43251a'); R(k - 1, 102, 3, 2, '#dc9e40'); R(k, 102, 1, 1, '#ffe191');
    R(k - 2, 104, 1, 3, '#f1bd5a'); R(k + 2, 104, 1, 3, '#ba8034'); R(k - 1, 107, 3, 1, '#dc9e40');
  }
  R(520, 83, 34, 5, 'rgba(25,12,8,.38)');
}

// The old posts are cased in stone as the school prospers. Red paint in the grooves gives way to gilt.
function yardPorch(R, t) {
  const W = YARD_WALL[t];
  R(505, 65, 64, 63, '#493121'); R(506, 66, 62, 62, W.c);
  for (const x of [506, 554]) {
    R(x, 66, 14, 62, W.l);
    if (t) {
      for (let y = 72; y < 128; y += 8) {
        R(x, y, 14, 1, W.d); R(x, y + 1, 14, 1, '#f4e7c9');
        R(x + (y % 16 ? 3 : 10), y + 1, 1, 7, W.c);
      }
    } else for (const dx of [1, 6, 11]) { R(x + dx, 67, 1, 61, W.d); R(x + dx + 1, 67, 1, 61, W.c); }
    R(x, 121, 14, 7, W.d); R(x, 121, 14, 1, W.l);
  }
  R(504, 62, 66, 5, W.d); R(504, 62, 66, 2, W.l); R(504, 64, 66, 2, W.c);
  if (t >= 2) for (let x = 506; x < 569; x += 4) R(x, 65, 2, 2, t === 3 ? '#e8b545' : W.l);
  R(506, 67, 62, 2, 'rgba(0,0,0,.2)');
  for (const x of [515, 555]) {
    R(x + 1, 81, 6, 47, 'rgba(30,16,6,.32)');
    R(x - 1, 81, 6, 47, t >= 2 ? '#a3967e' : '#533421');
    R(x, 82, 4, 45, t >= 2 ? '#e2d5bc' : '#81502e');
    R(x, 84, 1, 40, t >= 2 ? '#fff6df' : '#b27843');
    R(x + 2, 85, 1, 36, t >= 2 ? '#c8bb9f' : '#67381e');
    for (const y of [81, 121]) {
      R(x - 2, y, 8, 5, t >= 2 ? '#bead8e' : '#4c3023'); R(x - 2, y, 8, 2, t >= 2 ? '#efe6cf' : '#a36b39');
      R(x - 2, y + 2, 8, 1, t === 3 ? '#f1ba4b' : t ? '#ab3727' : '#66452e');
    }
    R(x - 3, 126, 10, 2, W.d); R(x - 3, 126, 10, 1, W.l);
  }
  R(512, 75, 50, 7, '#43251a'); R(513, 76, 48, 4, '#a8452e');
  for (let x = 513; x < 560; x += 4) { R(x, 76, 1, 4, '#732519'); R(x + 1, 76, 1, 3, '#da7750'); R(x + 1, 80, 2, 1, '#81351d'); }
  if (t === 3) {
    R(532, 67, 10, 9, '#7d4b27'); R(533, 67, 8, 8, '#be812c'); R(534, 68, 6, 6, '#f2c862');
    R(535, 69, 4, 4, '#aa3024'); R(536, 70, 2, 2, '#ffeb99'); R(534, 67, 6, 1, '#ffeb99');
  }
}

// The long tails hang from a bronze rod. The crest above the porch takes the wind along its whole length.
function yardBanners(ctx, R, T, wx, standard, champ) {
  for (const bx of [508, 558]) {
    const sw = sceneSwing(T, bx, wx.gust, 0.32);
    const C = (x, y, w, h, c) => sceneCloth(ctx, bx + x, 68 + y, w, h, c, sw, 68);
    R(bx - 1, 67, 10, 1, '#e8b545');
    C(0, 0, 8, 11, '#ba3125'); C(0, 11, 3, 2, '#ba3125'); C(5, 11, 3, 2, '#ba3125');
    C(0, 0, 1, 13, '#862017'); C(2, 0, 1, 10, '#dc5140'); C(6, 0, 2, 13, '#941f1b');
    C(1, 9, 6, 1, '#e9ae49'); C(3, 2, 2, 5, '#e8b545'); C(2, 4, 4, 1, '#ffe18b');
  }
  if (!standard && !champ) return;
  R(535, 44, 2, 18, '#5a4334'); R(535, 44, 1, 18, '#c99b51'); R(534, 42, 4, 3, '#a16729'); R(535, 41, 2, 3, '#ffdb83');
  const phase = T * 3 + sceneRun('gust', T, wx.gust) * 7;
  for (let i = 0; i < 19; i++) {
    const x = 537 + i, f = Math.sin(phase - i * 0.48), y = 46 + Math.round(f * i * (0.09 + wx.gust * 0.08)), h = 9 - Math.max(0, i - 15);
    R(x, y, 1, h, champ ? f > 0 ? '#f8cc62' : '#d99935' : f > 0 ? '#cd4031' : '#98231c');
    R(x, y, 1, 1, champ ? '#fff0b0' : '#f9ab58');
    if (i >= 3 && i <= 9) { const r = Math.floor((3 - Math.abs(i - 6)) * 0.8); R(x, y + 4 - r, 1, 1 + r * 2, champ ? '#a8261c' : '#f6ce60'); }
  }
}

// Where the sand has been kicked aside the old flags show through. When the ground is improved they are relaid,
// one stretch at a time, along the path from the street.
function yardSand(R, level) {
  for (let i = 0; i < 115; i++) {
    const x = Math.floor(wildHash(i, 2, 517) * 574), y = 132 + Math.floor(wildHash(i, 3, 517) * 56);
    R(x, y, 4 + i % 10, 1, 'rgba(147,92,36,.13)'); R(x + 3, y + 1, 2 + i % 6, 1, 'rgba(255,231,166,.29)');
  }
  R(516, 128, 42, 3, '#9b805a'); R(516, 128, 42, 2, '#e7d1a7');
  for (let j = 0; j < 4 + level; j++) {
    for (let i = 0; i < 5; i++) {
      if ((j === 3 + level && i % 2 === 0) || (i === 4 && j >= 2 + level)) continue;
      const x = 513 + i * 10 - j * 3 + (j % 2) * 4, y = 131 + 3 * j, w = j < level ? 10 : 9 - (i * 2 + j) % 3;
      R(x, y, w, 3, '#ac8957'); R(x, y, w - 1, 2, j < level ? '#d5c29f' : i % 2 ? '#c9ac7c' : '#d6b98a'); R(x + 1, y, w - 2, 1, '#e8cd9b');
    }
  }
}

// The lower cells open on the sand. Upstairs the windows sit between them, above the posts of the gallery.
// A fighter keeps the same place in this row when he goes away. Nobody else takes his bed until he leaves the roster.
const BARRACKS = [
  { w: 96, h: 52, bays: 3 }, { w: 128, h: 52, bays: 5 }, { w: 128, h: 86, bays: 4 }, { w: 150, h: 92, bays: 5 }
];
function barracksBay(lv, i) {
  const { w, bays } = BARRACKS[lv];
  return 8 + Math.round((i < bays ? i + 0.5 : i - bays + 1) * w / bays);
}

// The front is kept whole. Snow, shutters, washing, light and what belongs to each man are laid on afresh.
function barracksFront(R, lv) {
  const { w, h, bays } = BARRACKS[lv], x = 8, y = YARD.GY - h, stone = lv === 3;
  const ink = '#38231a', beam = '#694529', wood = '#956338', edge = '#bf8e58';
  const lime = '#efe2c3', tile = '#a4422a', red = '#873528';
  R(x, y, w, 6, 'rgba(52,29,12,.21)');
  R(x, 114, w, 11, ['#90643b', '#a85435', '#a34831', red][lv]); R(x, 113, w, 1, '#d5af73');
  R(x, 116, w, 1, lv ? '#dba066' : '#755332'); R(x, 125, w, 3, '#775938');
  for (let i = 0; i < w; i += 9) {
    R(x + i, 125, Math.min(8, w - i), 2, '#a28a62');
    if (i % 4) R(x + i, 113 + i % 7, 2, 2, 'rgba(232,204,155,.24)');
  }
  if (lv < 2) {
    // The bundles show below the last binding. The bigger roof has a second lashing and a heavy ridge pole.
    R(x - 4, y - 5, w + 8, 7, ink); R(x - 1, y - 9, w + 2, 5, beam);
    for (let i = 0; i < w + 6; i++) {
      const px = x - 3 + i, d = Math.min(i, w + 5 - i), top = y - Math.min(8, 4 + d);
      const v = wildHash(i, lv, 1540);
      R(px, top, 1, y - top + Math.floor(4 * v), v < 0.25 ? '#946731' : v < 0.65 ? '#ad8040' : '#c69850');
      R(px, top, 1, 1 + Math.floor(3 * v), v > 0.45 ? '#e1b868' : '#bf934f');
      R(px, y - 5 + Math.floor(4 * v), 1, 2 + i % 3, i % 3 ? '#d8ae61' : '#806031');
    }
    R(x - 1, y - 9, w + 2, 2, lv ? wood : '#b38547'); R(x - 1, y - 9, w + 2, 1, '#e2b268');
    for (let i = 1; i < w; i += 16) {
      for (let j = 0; j < 9; j++) {
        const px = x + i + (i < w / 2 ? -1 : 1) * Math.floor(j / 3);
        R(px, y - 9 + j, 1, 1, '#76542c');
        if (lv) R(px + 1, y - 9 + j, 1, 1, '#dda95a');
      }
    }
  } else {
    // Three overlapping courses of tiles. The hollow mouth of each channel is dark against the sunlit rim.
    for (let j = 0; j < 3; j++) {
      const left = x + 4 - j * 4, top = y - 11 + j * 4, width = w - 8 + j * 8;
      R(left - 1, top, width + 2, 5, '#6b2c1d'); R(left, top, width, 4, tile);
      for (let i = 0; i + 3 < width; i += 4) {
        const px = left + i, fresh = wildHash(i, j, 1541) > 0.6;
        R(px, top, 1, 4, '#802d1c'); R(px + 1, top, 1, 4, fresh ? '#e08755' : '#c56239');
        R(px + 2, top + 1, 1, 2, fresh ? '#c85b30' : '#b74b2c'); R(px + 1, top + 3, 2, 1, fresh ? '#e48a56' : '#cb6c41');
        R(px + 3, top + 3, 1, 1, '#7b311e');
        if (j === 2) R(px + 1, top + 4, 2, 1, '#582218');
      }
    }
    R(x + 4, y - 13, w - 8, 2, tile); R(x + 4, y - 13, w - 8, 1, '#e99560');
    for (let i = x + 7; i < x + w - 5; i += 8) R(i, y - 13, 1, 2, '#84331d');
    if (stone) {
      const mid = x + w / 2;
      for (let j = 0; j < 10; j++) {
        R(mid - j * 2, y - 10 + j, j * 4 + 1, 1, lime);
        if (j >= 2) R(mid - j * 2 + 3, y - 10 + j, j * 4 - 5, 1, red);
      }
      R(mid - 21, y, 43, 2, lime); R(mid - 2, y - 6, 5, 5, '#d49139'); R(mid - 1, y - 6, 3, 3, '#ffdd80');
      for (const d of [-1, 1]) for (let i = 0; i < 4; i++) R(mid + d * (4 + 2 * i) - 1, y - 5 + i, 3, 1, '#e8b545');
    }
    R(x, y + 2, w, 2, stone ? lime : beam); R(x, y + 4, w, 1, '#8a5f42');
    for (let i = 2; i < w - 2; i += 5) R(x + i, y + 4, 2, 2, stone ? '#e6d4ae' : wood);
    // A shadow under the gallery, and a rail to lean on at the windows.
    R(x, 79, w, 9, 'rgba(49,26,12,.28)');
    for (let i = x + 2; i < x + w; i += 5) {
      R(i, 71, 2, 8, stone ? '#c6af88' : beam); R(i, 73, 1, 4, stone ? lime : edge);
      R(i - 1, 72, 4, 1, stone ? lime : wood);
    }
    for (const py of [69, 78]) {
      R(x - 2, py, w + 4, 4, stone ? '#aa9070' : ink);
      R(x - 2, py, w + 4, 2, stone ? lime : wood); R(x - 2, py, w + 4, 1, stone ? '#fff8df' : edge);
    }
    if (stone) { R(x - 1, 81, w + 2, 3, red); R(x - 1, 84, w + 2, 1, '#e0b95a'); }
    for (const side of [x + 11, x + w - 12]) {
      R(side - 5, 51, 11, 13, '#6c3728'); R(side - 4, 50, 9, 15, '#995136');
      R(side - 4, 52, 9, 11, stone ? '#a12620' : '#6e4830');
      R(side - 1, 51, 3, 13, '#c6924d'); R(side - 4, 56, 9, 3, '#d4a34f');
      R(side - 2, 55, 5, 5, '#754826'); R(side - 1, 56, 3, 3, '#e8b545'); R(side - 1, 56, 2, 1, '#fff2af');
    }
  }
  // The posts stand at the edges of the bays so even the last pair of doors stays clear.
  for (let i = 0; i <= bays; i++) {
    const px = x + Math.round(i * w / bays), py = lv >= 2 ? 82 : y + 2;
    R(px, py + 2, 5, 126 - py, 'rgba(37,19,8,.25)');
    if (stone) {
      R(px - 2, 85, 5, 41, '#c9b996'); R(px - 2, 86, 1, 38, '#fbf2db'); R(px, 86, 1, 38, lime);
      for (const cy of [84, 123]) { R(px - 4, cy, 9, 4, '#c1ab84'); R(px - 4, cy, 9, 2, lime); R(px - 3, cy + 2, 7, 1, '#e5be72'); }
    } else {
      R(px - 2, py, 4, 128 - py, beam); R(px - 1, py, 2, 126 - py, wood); R(px - 1, py, 1, 44, edge);
      R(px - 3, 122, 6, 6, '#725637'); R(px - 3, 122, 6, 2, '#af9264');
      for (const d of [-1, 1]) if (d > 0 ? i < bays : i > 0) for (let k = 0; k < 6; k++) R(px + d * (k + 1) - 1, py + 6 - k, 3, 2, beam);
    }
  }
  if (lv < 2) { R(x - 2, y + 2, w + 4, 3, beam); R(x - 2, y + 2, w + 4, 1, wood); }
  for (let i = 0; i < bays; i++) {
    const cx = barracksBay(lv, i);
    R(cx - 9, 96, 19, 31, stone ? '#ad926f' : beam);
    R(cx - 8, 97, 16, 30, stone ? '#d3bf99' : wood);
    R(cx - 10, 94, 21, 4, stone ? '#c9b693' : ink);
    R(cx - 10, 94, 21, 2, stone ? lime : wood); R(cx - 9, 94, 19, 1, stone ? '#fff3cf' : edge);
    R(cx - 9, 126, 19, 2, '#a78960'); R(cx - 9, 126, 19, 1, '#d9c59c');
  }
}

// A folded blanket marks a bed that is taken. It stays by the door when its owner goes away, but his lamp goes out.
function barracksCloth(g) {
  return g && ['#b8442f', '#568290', '#de9f38', '#828e4c', '#925569', '#b46840'][faceSeed(g) % 6];
}
function barracksCell(R, cx, g, night, T) {
  const cloth = barracksCloth(g), open = g && !g.away;
  // A door left ajar shows the cot and a peg for the man's kit.
  if (open) {
    R(cx - 2, 102, 9, 22, 'rgba(91,48,25,.35)');
    R(cx - 1, 117, 8, 3, '#754628'); R(cx, 120, 1, 5, '#563520');
    R(cx - 1, 115, 8, 2, '#c1a874'); R(cx, 115, 6, 1, '#ebd6a1');
    R(cx + 2, 113, 5, 4, cloth); R(cx + 2, 114, 5, 1, '#e1c78e');
    const helm = slotMat(g, 'head', gearLook(g));
    R(cx + 2, 102, 1, 3, '#916638');
    if (helm) {
      R(cx, 104, 5, 4, helm.m); R(cx + 1, 104, 3, 1, helm.l);
      R(cx - 1, 107, 7, 1, helm.d); R(cx + 2, 106, 2, 1, '#32231c');
    } else {
      R(cx + 1, 104, 3, 1, '#916638'); R(cx, 105, 1, 5, '#90502c'); R(cx + 4, 105, 1, 5, '#774127');
      R(cx + 1, 110, 3, 1, '#845436'); R(cx + 3, 107, 2, 2, '#b89959');
    }
    if (night > 0.05) {
      R(cx, 120, 3, 2, '#854422'); R(cx + 1, 118, 1, 2, '#ffe27f');
      R(cx + 1, Math.sin(T * 8 + cx) > 0 ? 117 : 118, 1, 1, '#fff3ba');
    }
  }
  const w = open ? 4 : 13, x = cx - 6;
  R(x, 99, w, 27, '#4b2f21');
  for (let i = 0; i < w - 1; i += 3) {
    R(x + i, 99, 2, 27, i % 2 ? '#7e492c' : '#8f5933');
    R(x + i, 100 + i, 1, 8, '#a97242');
  }
  for (const y of [101, 120]) {
    R(x, y, w, 2, '#382821'); R(x + 1, y, 1, 1, '#bc9561'); R(x + w - 2, y, 1, 1, '#bc9561');
  }
  if (!open) {
    R(cx - 4, 104, 9, 7, '#ab7045'); R(cx - 4, 104, 9, 6, '#2d211b');
    for (const dx of [-2, 0, 2]) R(cx + dx, 104, 1, 6, '#6b6152');
    R(cx + 3, 114, 3, 2, '#3e3027'); R(cx + 4, 115, 1, 2, '#daa751');
  }
  if (cloth) { R(cx - 4, 94, 9, 3, cloth); R(cx - 2, 95, 5, 1, '#f4d698'); }
}

// A cap above each window, hinges on the shutters and the man's cloth over the sill of his room.
function barracksWindow(R, win, cx, g, closed) {
  const cloth = barracksCloth(g), shut = !g || g.away || closed;
  R(cx - 7, 50, 14, 15, '#573621'); R(cx - 9, 49, 18, 3, '#8e3827');
  R(cx - 8, 48, 16, 2, '#c3643e'); R(cx - 7, 48, 14, 1, '#df945f');
  win(cx - 3, 54, shut);
  for (const dx of shut ? [-6, 0] : [-10, 5]) {
    const x = cx + dx, w = shut ? 6 : 5;
    R(x, 52, w, 11, shut ? '#995932' : '#74412b'); R(x, 52, 1, 11, '#ac7043'); R(x + 2, 52, 1, 11, '#55301e');
    if (shut) for (let j = 0; j < 5; j++) R(x + j, dx ? 55 + j : 59 - j, 2, 1, '#cf8f51');
    for (const y of [54, 60]) { R(x, y, w, 1, '#36251c'); R(x + 1, y, 1, 1, '#c99f59'); }
  }
  R(cx - 8, 63, 16, 3, '#a38760'); R(cx - 8, 63, 16, 1, '#eee0bf');
  if (cloth) { R(cx - 4, 63, 8, 5, cloth); R(cx - 4, 66, 8, 1, '#f3ce89'); }
}

// The opening of the canvas shelter becomes the door of the hut and then of the stone ward.
// The same cot and lamp can be seen through it at every level.
const INFIRMARY_X = 172, INFIRMARY = [
  { w: 36, h: 38, pot: 202 }, { w: 44, h: 48, pot: 210 }, { w: 52, h: 58, pot: 218 }, { w: 58, h: 66, pot: 221 }
];
function infirmaryFront(R, lv) {
  const { w, h, pot } = INFIRMARY[lv], x = INFIRMARY_X, y = YARD.GY - h, cx = x + w / 2;
  const wood = '#794927', dark = '#432a1d', green = '#39704c', leaf = '#579451', flax = '#eee0bf';
  if (!lv) {
    // The canvas is tied back against the poles. Each stripe widens towards the scalloped hem.
    R(x - 1, y + 6, w + 2, h - 6, dark); R(x, y + 6, w, h - 6, '#35231e');
    for (const d of [-1, 1]) {
      const pole = cx + d * 17;
      R(pole - 1, y - 2, 3, h + 2, dark); R(pole, y - 2, 1, h + 2, '#ae7540');
      R(pole - 1, y - 3, 3, 2, '#c99755'); R(pole, y - 3, 1, 1, flax);
      for (let j = 0; j < 30; j++) {
        const n = 4 + Math.floor(Math.abs(j - 15) / 3), l = d < 0 ? pole + 1 : pole - n;
        R(l, 98 + j, n, 1, '#ab936f'); R(l + 1, 98 + j, n - 2, 1, flax);
        R(l + (d < 0 ? 1 : n - 2), 98 + j, 1, 1, '#fff5de');
      }
      R(pole + (d < 0 ? 0 : -5), 112, 6, 2, green);
    }
    for (let i = 0; i < 5; i++) {
      const l = x - i, b = y - 2 + i;
      R(l - 1, b, w + 2 * i + 2, 1, dark); R(l, b, w + 2 * i, 1, flax);
      for (let j = -2; j <= 2; j++) R(cx - 2 + j * (8 + i / 2), b, 4, 1, i < 2 ? '#87b96b' : leaf);
    }
    R(x - 5, y + 3, w + 10, 5, dark); R(x - 4, y + 3, w + 8, 1, '#b59764');
    for (let i = 0; i < 9; i++) {
      const l = x - 4 + i * 5, c = i % 2 ? flax : green;
      R(l, y + 4, 5, 3, c); R(l + 1, y + 7, 3, 1, c); R(l, y + 4, 1, 3, i % 2 ? '#c8b288' : '#27513a');
    }
  } else {
    // Timber posts and a lintel, then a shallow arch with a keystone cut from pale stone.
    const stone = lv >= 2, trim = stone ? '#a88c68' : wood;
    if (stone) {
      // The joints of the ashlar alternate along the whitewashed courses.
      for (let row = 1; y + row * 7 < 92; row++) {
        for (let l = x + (row % 2 ? 6 : 13); l < x + w - 3; l += 14) R(l, y + row * 7 + 1, 1, 6, '#e6dec9');
      }
      for (const l of [x + 2, x + w - 7]) for (let b = y + 7; b <= 87; b += 7) {
        R(l, b, 5, 7, '#bda788'); R(l, b + 1, 4, 5, '#ddcba8'); R(l, b + 1, 4, 1, '#f5eacf');
      }
    }
    for (const d of [-1, 1]) {
      const post = cx + d * (stone ? 11 : 9);
      R(post - 1, 97, 3, 31, trim); R(post, 98, 2, 29, stone ? '#f4e6c7' : '#a87340');
      R(post - 1, 97, 3, 2, stone ? '#c4ae8c' : '#bd8c4f');
      if (stone) for (let j = 104; j < 128; j += 8) R(post - 1, j, 3, 1, '#baa581');
      else {
        const beam = cx + d * 20;
        R(beam - 1, y + 3, 3, 14, wood); R(beam, y + 4, 1, 12, '#c5975b');
        for (let i = 0; i < 7; i++) R(beam - d * i, 95 - i, 2, 2, '#916037');
      }
    }
    if (stone) {
      for (let j = 0; j < 5; j++) {
        const half = [6, 9, 11, 12, 12][j];
        R(cx - half, 93 + j, half * 2, 1, '#997853');
        R(cx - half + 1, 93 + j, half * 2 - 2, 1, '#e4d2a9');
        if (j > 1) R(cx - j * 2, 93 + j, j * 4, 1, '#38261d');
      }
      R(cx - 2, 92, 4, 3, '#c59a56'); R(cx - 1, 93, 2, 3, '#f5d898');
      for (const d of [-1, 1]) {
        R(cx + 7 * d, 94, 1, 2, '#b2976f'); R(cx + 9 * d, 96, 1, 1, '#aa8863');
      }
    } else {
      R(cx - 11, 95, 22, 3, dark); R(cx - 11, 95, 22, 1, '#bd8c4f');
      R(x + w - 11, 98, 10, 12, wood); R(x + w - 10, 99, 8, 10, dark);
      for (let j = 0; j < 3; j++) { R(x + w - 9, 100 + j * 3, 6, 2, flax); R(x + w - 5, 100 + j * 3, 1, 2, '#aca48c'); }
    }
    R(x, y + 3, w, 3, green); R(x, y + 3, w, 1, leaf);
    if (lv === 3) {
      R(x - 4, 84, w + 8, 4, '#a58b66'); R(x - 4, 84, w + 8, 1, '#ffefd2');
      for (let j = x - 2; j < x + w + 2; j += 4) R(j, 85, 2, 2, '#eadbbb');
      R(x + 2, 88, w - 4, 3, 'rgba(75,41,17,.18)'); R(x + 2, 88, 3, 40, 'rgba(73,48,22,.21)');
      R(x + w - 4, 88, 2, 40, 'rgba(73,48,22,.14)');
      for (const l of [x - 3, x + w - 2]) {
        R(l, 93, 1, 31, '#a99678'); R(l + 2, 94, 1, 29, '#cdbd9c');
        R(l - 1, 89, 7, 1, '#8c754f'); R(l - 1, 126, 7, 1, '#b19e7f');
        R(l, 90, 5, 2, green); R(l, 92, 5, 1, '#c69948'); R(l, 124, 5, 1, '#b69b64');
      }
      for (let i = 0; i < 5; i++) {
        const len = 4 + i * 3;
        R(cx - len, 80 + i, len * 2, 1, '#b18d50'); R(cx - len + 2, 80 + i, len * 2 - 4, 1, green);
      }
      R(cx - 2, 82, 4, 2, '#e6b660'); R(cx - 1, 81, 2, 3, '#ffe29b');
    }
    // A serpent winds round the healer's staff. The last house adds a gilt border and sprigs of laurel.
    const top = y + 3;
    R(cx - 6, top, 12, 13, lv === 3 ? '#bd8535' : trim); R(cx - 5, top + 1, 10, 11, '#fff5da');
    R(cx, top + 2, 1, 9, wood); R(cx - 2, top + 3, 5, 1, green); R(cx - 3, top + 2, 2, 2, green);
    R(cx + 2, top + 4, 1, 2, green); R(cx - 2, top + 6, 4, 1, green); R(cx - 2, top + 7, 1, 2, green); R(cx - 1, top + 9, 3, 1, green);
    if (lv === 3) for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
      const l = cx + d * (9 + i * 2), b = top + 12 - i * 3;
      R(l - 1, b, 3, 1, green); R(l + d, b - 2, 1, 3, green);
      R(l - d, b - 2, 1, 2, leaf); R(l + d * 2 - 1, b - 1, 3, 1, leaf);
    }
  }
  // Bundles of sage and lavender hang by their stems.
  const herbs = (l, b, c) => {
    R(l + 1, b, 1, 4, wood); R(l, b + 2, 3, 1, '#c69148');
    R(l, b + 3, 3, 4, c); R(l + 1, b + 4, 1, 4, shade(c, 0.75)); R(l, b + 3, 1, 2, shade(c, 1.26));
  };
  if (lv) {
    for (const [hx, hc] of [[x + 4, '#5f8a3f'], [x + 9, '#8a6a9a'], [x + w - 11, '#a8a04a'], [x + w - 6, '#5f8a3f']]) herbs(hx, y + 6, hc);
  } else { herbs(x + 3, y + 8, '#5f8a3f'); herbs(x + w - 6, y + 8, '#8a6a9a'); }
  // The cot has crossed legs, a straw mattress, a pillow and a coverlet turned down at the foot.
  for (const l of [cx - 7, cx + 2]) for (let j = 0; j < 5; j++) {
    R(l + j, 122 + j, 1, 1, '#82522f'); R(l + 4 - j, 122 + j, 1, 1, '#c49454');
  }
  R(cx - 8, 120, 16, 3, wood); R(cx - 8, 120, 16, 1, '#c8995b');
  R(cx - 8, 117, 16, 3, '#c2a576'); R(cx - 7, 117, 14, 2, '#fffae6');
  R(cx - 7, 115, 6, 2, '#d6c7a7'); R(cx - 6, 114, 4, 2, '#fff6dc');
  R(cx + 1, 116, 6, 6, green); R(cx + 1, 116, 6, 2, leaf); R(cx + 4, 117, 1, 5, '#d5daa3');
  // Sour wine and a jar of salve on a shelf. The oil lamp hangs beside it.
  R(cx - 8, 109, 9, 2, wood); R(cx - 8, 109, 9, 1, '#b2834f');
  R(cx - 7, 105, 4, 4, '#ae5433'); R(cx - 6, 103, 2, 4, '#d98955'); R(cx - 6, 102, 2, 1, flax);
  R(cx - 2, 106, 3, 3, '#598475'); R(cx - 2, 106, 3, 1, '#dcc38b');
  R(cx + 5, 98, 1, 10, '#956638'); R(cx + 2, 108, 6, 1, '#e0aa5c'); R(cx + 4, 109, 3, 2, '#a05e32');
  // A crutch and a clay pot of fresh herbs. Keep the bowl of water on the left, clear of the nearest drill post.
  const crutch = cx + (lv < 2 ? 11 : 14);
  R(crutch, 111, 1, 17, wood); R(crutch - 1, 111, 3, 1, '#ae773e'); R(crutch, 118, 2, 1, wood);
  R(pot, 122, 5, 6, '#98482c'); R(pot - 1, 122, 7, 2, '#c16a40'); R(pot, 122, 5, 1, '#efa664'); R(pot + 1, 124, 1, 3, '#cc7946');
  const bx = x + [0, 1, 2, 4][lv], bw = [9, 11, 12, 13][lv];
  R(bx, 120, bw, 3, dark); R(bx, 120, bw, 1, lv >= 2 ? '#baa77f' : '#b8874b');
  for (const l of [bx + 1, bx + bw - 3]) { R(l, 123, 2, 5, dark); R(l, 123, 1, 4, wood); }
  R(bx, 115, bw, 5, 'rgba(70,40,18,.25)');
  R(bx, 116, 7, 2, '#875836'); R(bx + 1, 118, 5, 2, '#836342'); R(bx + 1, 116, 5, 1, '#aee0e1');
  R(bx + 2, 117, 3, 1, '#57889b'); R(bx + 2, 118, 1, 2, '#d7b775');
  for (let j = 0; j < lv; j++) {
    R(bx + 7, 118 - j * 2, bw - 7, 2, '#9f9277'); R(bx + 7, 118 - j * 2, bw - 8, 1, '#fffae8');
  }
}

// The rise includes the vent at the crown. The roof, its cap of snow and the box for an improvement
// all take their measure from the same curve.
const BATH_X = 244, BATHS = [
  { w: 34, h: 36, rise: 3 }, { w: 46, h: 44, rise: 10 }, { w: 58, h: 52, rise: 25 }, { w: 70, h: 60, rise: 28 }
];
function bathCurve(w, rise, row) {
  const t = 1 - (row + 1) / (rise - 9);
  return Math.round((w / 2 - 10) * Math.sqrt(1 - t * t));
}
const bathVent = (cx, lv) => lv === 1 ? BATH_X + 8 : cx;

// The dome has courses of glazed tiles. The ribs come together at the mouth of the vent.
function bathRoof(R, x, y, lv) {
  const { w, rise } = BATHS[lv], cx = x + w / 2, top = y - rise, gold = lv === 3;
  const shade = gold ? '#244764' : '#486474', tile = gold ? '#307698' : '#8eb2bd', lit = gold ? '#58a8bf' : '#c8e1dd';
  if (lv >= 2) for (let j = 0; j < rise - 9; j++) {
    const r = bathCurve(w, rise, j), b = top + 5 + j, l = cx - r;
    R(l - 1, b, 2 * r + 2, 1, '#2d3a43'); R(l, b, 2 * r, 1, shade);
    R(l, b, Math.round(1.5 * r), 1, tile); R(l + 1, b, Math.round(0.63 * r), 1, lit);
    if (j % 4 === 3) R(l, b, 2 * r, 1, 'rgba(31,54,70,.26)');
    for (const d of [-1, 0, 1]) {
      const a = cx + d * Math.round(r * 0.64);
      R(a, b, 1, 1, shade); R(a - 1, b, 1, 1, gold ? '#e5b652' : '#edf4e1');
    }
    if (j % 4 === 0) R(l + 2, b, 2, 1, '#e5f6ee');
  }
  // The first house has a flat roof with a little brick flue. Later the steam comes out through a bronze grille.
  const vent = bathVent(cx, lv), rim = lv === 1 ? '#b9563d' : '#ab803d';
  R(vent - 5, top, 10, 6, '#513921'); R(vent - 4, top + 1, 8, 4, rim);
  R(vent - 5, top, 10, 1, lv === 1 ? '#e59161' : '#efc764');
  for (let i = -3; i <= 3; i += 2) R(vent + i, top + 2, 1, 3, '#493426');
  R(x - 3, y - 4, w + 6, 6, '#594532'); R(x - 2, y - 3, w + 4, 4, '#c2b69d');
  R(x - 3, y - 4, w + 6, 1, '#fff5d9'); R(x - 2, y, w + 4, 1, '#e6dcca');
  for (let i = x; i < x + w; i += 4) R(i, y - 3, 2, 2, '#f7eed7');
  // A running wave of blue and white mosaic.
  R(x, y + 2, w, 6, '#234767'); R(x, y + 3, w, 4, '#33799e');
  for (let i = x + 2; i + 5 < x + w; i += 6) {
    R(i, y + 5, 3, 1, '#d7f5f0'); R(i + 2, y + 4, 1, 2, '#d7f5f0');
    R(i + 3, y + 3, 3, 1, '#d7f5f0'); R(i + 5, y + 4, 1, 1, '#79c3d5');
  }
  if (gold) R(x, y + 7, w, 1, '#d4a649');
}

// A curved bronze scraper and a small flask of oil beside it.
function bathTools(R, x, y) {
  R(x, y, 8, 2, '#7c5135'); R(x + 1, y + 1, 1, 6, '#ba7927');
  R(x + 2, y + 6, 1, 2, '#e7bc63'); R(x, y + 8, 2, 1, '#8e5b27');
  R(x + 5, y + 1, 1, 4, '#61422a'); R(x + 4, y + 4, 3, 5, '#6a7032');
  R(x + 5, y + 4, 1, 3, '#c6c65d'); R(x + 4, y + 8, 3, 1, '#514e27');
}

function bathFront(R, lv) {
  const { w, h } = BATHS[lv], x = BATH_X, y = YARD.GY - h, cx = x + w / 2;
  const dark = '#473323', marble = '#f4edda', ledge = '#aa987c', blue = '#29618b';
  if (!lv) {
    // A stone trough under striped canvas, with the water coming from the mouth of a bronze lion.
    R(x - 1, 97, w + 2, 31, dark); R(x + 1, 99, w - 2, 16, '#89afbd');
    for (let b = 100; b < 114; b += 5) for (let j = x + 2; j < x + w - 2; j += 5) R(j, b, 4, 4, b === 100 ? '#9dbecc' : '#d2e3e0');
    for (const l of [x, x + w - 2]) {
      R(l, 98, 2, 30, '#6b462e'); R(l, 99, 1, 27, '#b57c49'); R(l - 1, 100, 4, 2, '#674029');
    }
    R(x - 5, y, w + 10, 7, dark); R(x - 3, y - 2, w + 6, 3, dark);
    for (let i = 0; i < 7; i++) {
      const l = x - 4 + i * 6;
      R(l, y + 1, 6, 5, i % 2 ? '#e4e6dc' : '#3d86c8'); R(l, y + 1, 1, 5, i % 2 ? '#b4bdc3' : blue);
      R(l + 1, y + 6, 4, 2, i % 2 ? '#d6dacf' : blue);
      R(l + 3 - i, y - 1, 5, 2, i % 2 ? '#fffaf0' : '#70b4dc');
    }
    R(cx - 5, 103, 11, 5, '#794326'); R(cx - 4, 102, 9, 8, '#865329'); R(cx - 3, 101, 7, 10, '#ae6f32');
    for (const d of [-1, 1]) { R(cx + 4 * d, 101, 1, 3, '#804524'); R(cx + 3 * d, 106, 1, 2, '#cb8736'); }
    R(cx - 2, 103, 5, 7, '#dc9c40'); R(cx - 1, 103, 3, 5, '#f6c86d');
    for (const d of [-1, 1]) { R(cx + 3 * d, 102, 1, 2, '#f8c571'); R(cx + d, 105, 1, 1, dark); }
    R(cx - 1, 108, 3, 2, dark); R(cx, 107, 1, 1, '#8d5528');
    bathTools(R, x + 3, 103);
    R(x - 1, 114, w + 2, 14, '#584e40'); R(x, 115, w, 12, ledge); R(x, 114, w, 2, marble);
    R(x + 3, 115, w - 6, 7, '#325465'); R(x, 122, w, 2, marble); R(x, 124, w, 1, '#817360');
    for (let j = x + 1; j < x + w - 3; j += 5) R(j, 125, 4, 2, '#cfbf9d');
    return;
  }
  bathRoof(R, x, y, lv);
  // Light comes through a half-round window over the entrance of each domed bath.
  if (lv >= 2) {
    const b = y + 14, r = lv === 3 ? 12 : 9;
    for (let j = 0; j < 6; j++) {
      const a = Math.round(r * Math.sqrt(1 - j * j / 34));
      R(cx - a - 1, b - j, 2 * a + 2, 1, '#635747'); R(cx - a, b - j, 2 * a, 1, j > 3 ? '#70b0c3' : '#376584');
      for (const d of [-1, 0, 1]) R(cx + d * j - 1, b - j, 1, 1, marble);
    }
    R(cx - r - 2, b + 1, 2 * r + 4, 1, ledge);
  }
  if (lv === 3) {
    R(x - 4, 84, w + 8, 5, '#92754b'); R(x - 4, 84, w + 8, 1, marble); R(x - 3, 85, w + 6, 3, blue);
    for (let j = x; j < x + w; j += 5) R(j, 86, 2, 1, '#ecc169');
    R(x, 89, w, 3, 'rgba(55,41,26,.19)');
  }
  // Pale stone frames the doorway. Inside, three steps run down to the hot pool.
  for (let j = 0; j < 5; j++) {
    const a = [4, 7, 8, 9, 9][j];
    R(cx - a, 93 + j, a * 2, 1, ledge); R(cx - a + 1, 93 + j, a * 2 - 2, 1, marble);
    if (j > 1) R(cx - j - 1, 93 + j, j * 2 + 2, 1, '#503522');
  }
  R(cx - 2, 93, 4, 2, '#d2a154');
  for (const l of [cx - 9, cx + 7]) {
    R(l, 98, 2, 30, '#baa788'); R(l, 98, 1, 28, marble); R(l, 100, 2, 2, blue);
  }
  for (const l of [cx - 5, cx + 3]) {
    R(l, 103, 2, 12, 'rgba(188,153,96,.5)'); R(l, 103, 2, 1, '#b59761'); R(l, 113, 2, 2, '#9a8358');
  }
  R(cx - 6, 115, 12, 7, '#244d65');
  for (let j = 0; j < 3; j++) {
    R(cx - 5 - j, 122 + 2 * j, 10 + 2 * j, 2, '#887962'); R(cx - 5 - j, 122 + 2 * j, 10 + 2 * j, 1, '#e6d5b4');
  }
  // A soot-blackened brick arch, with split wood stacked between it and the door.
  const fx = x + 3;
  R(fx - 1, 112, 8, 14, 'rgba(62,39,29,.16)'); R(fx, 109, 4, 12, 'rgba(46,27,13,.15)');
  R(fx - 2, 118, 11, 10, '#673d2b'); R(fx, 116, 7, 4, '#894732'); R(fx - 1, 117, 9, 2, '#b46338');
  R(fx + 2, 116, 3, 2, '#da9156'); R(fx, 119, 7, 9, '#231713'); R(fx + 1, 118, 5, 1, '#482619');
  for (const l of [fx - 2, fx + 7]) for (let b = 119; b < 128; b += 3) R(l, b, 2, 2, '#b76b46');
  const logs = Math.floor((w / 2 - 20) / 3);
  for (let q = 0; q < logs; q++) for (let j = 0; j < Math.min(3, logs - q); j++) {
    const l = cx - 12 - q * 3, b = 125 - j * 3;
    R(l, b, 3, 3, dark); R(l, b, 2, 2, '#c89052'); R(l, b, 1, 1, '#edbc72');
  }
  bathTools(R, cx - 16, 104);
  R(x + w - 7, 122, 5, 4, '#59524b'); R(x + w - 6, 123, 4, 2, '#8d9094'); R(x + w - 6, 123, 4, 1, '#c3cacc');
}

// A ripple runs out from the spout. In winter the open trough freezes, but the pool inside stays warm.
function bathWater(ctx, R, T, cx, open, frozen) {
  const w = open ? 26 : 10, left = cx - w / 2;
  R(left, 116, w, 5, frozen ? '#b2d1df' : '#31779e'); R(left, 118, w, 3, frozen ? '#dae8ee' : '#57afc1');
  if (frozen) {
    R(cx - 5, 117, 4, 1, '#f4fbff'); R(cx - 7, 118, 2, 1, '#f4fbff'); R(cx + 5, 119, 5, 1, '#f4fbff');
    R(cx, 110, 1, 4, '#dbfaff'); return;
  }
  if (open) {
    R(cx, 110, 1, 8, '#80c8dc'); R(cx, 110 + Math.floor(T * 10) % 6, 1, 2, '#e0f9ff');
    R(cx - 1, 118, 3, 1, '#d3f6ff');
  }
  for (const d of [-1, 1]) {
    const dx = Math.floor((T * (open ? 7 : 3) + (d > 0 ? 1 : 0)) % (w / 2 - 2));
    R(cx + (d < 0 ? -dx - 2 : dx), d < 0 ? 119 : 117, 2, 1, '#d2f7f5');
  }
  if (typeof shadeWater === 'function') shadeWater(ctx, left, 116, w, 5, false, 0.35);
}

// The steam curls up through the grille. A cold day makes it thicker and a gust carries it low over the tiles.
function bathSteam(ctx, R, T, cx, top, lv, wx) {
  const was = ctx.globalAlpha, gust = wx.gust || 0, n = 8 + lv, cold = sceneSeason() === 3;
  for (let i = 0; i < n; i++) {
    const p = (T * 0.29 + i / n) % 1, r = 1 + Math.round(p * 4 + 0.4 * Math.sin(i * 3));
    const x = cx + p * (6 + gust * 32) + Math.sin(p * 10 - T * 2.1) * (1 + p * 3);
    const y = top - 2 - p * (26 + lv * 2 - gust * 11);
    ctx.globalAlpha = was * (cold ? 0.6 : 0.4) * (1 - p);
    R(x - r, y - 1, 2 * r + 1, 3, '#d7e7e9'); R(x - r + 1, y - 2, r + 1, 3, '#fffdf1');
  }
  ctx.globalAlpha = was;
}

function bathTowel(ctx, T, x, y, h, gust) {
  const sw = sceneSwing(T, x, gust, 0.25);
  sceneCloth(ctx, x, y, 4, h, '#fff7e5', sw, y);
  sceneCloth(ctx, x, y, 1, h, '#b5bfbc', sw, y);
  sceneCloth(ctx, x, y + h - 2, 4, 1, '#357da6', sw, y);
}

// The grain starts under a hide. Even a wooden granary stands up on stones, so the damp
// cannot get at the grain and the air can pass below it as well as under the eaves.
const GRANARY_X = 326, GRANARY = [{ w: 30, h: 12 }, { w: 38, h: 40 }, { w: 46, h: 46 }, { w: 54, h: 54 }];
function granaryFront(R, lv) {
  const { w, h } = GRANARY[lv], x = GRANARY_X, y = YARD.GY - h, end = x + w, cx = end - 12;
  const dark = '#41291e', timber = '#73462b', light = '#bd8348', grain = '#ffdd75', gold = '#d59b2b';
  const sack = (u, v, striped) => {
    R(u - 3, v - 7, 7, 7, dark); R(u - 4, v - 6, 9, 5, dark);
    R(u - 3, v - 6, 7, 5, '#b18446'); R(u - 2, v - 7, 5, 5, '#dcb775'); R(u - 1, v - 6, 3, 4, '#f7da9b');
    R(u - 2, v - 5, 1, 2, '#f7da9b'); R(u + 2, v - 3, 1, 2, '#926336');
    if (striped) { R(u - 3, v - 4, 7, 1, '#a64a30'); R(u - 1, v - 4, 3, 1, '#d76e45'); }
    R(u - 1, v - 8, 3, 1, timber); R(u - 2, v - 9, 4, 1, '#dfb370'); R(u, v - 10, 2, 1, '#f4d596');
  };
  if (!lv) {
    for (const post of [357, 383]) {
      R(post, 104, 3, 24, dark); R(post + 1, 104, 1, 21, light); R(post, 107, 3, 1, '#f5d485');
    }
    for (let i = 0; i < 8; i++) {
      const u = 355 + 4 * i, v = 105 + Math.min(2, i, 7 - i);
      R(u, v, 4, 5, dark); R(u, v, 4, 3, i % 3 ? '#a66d39' : '#955733'); R(u, v, 4, 1, '#d9a55b');
      R(u + 1, v + 3, 3, 1 + (i % 2), '#77452a'); R(u + 3, v + 2, 1, 1, '#e8c188');
    }
    R(357, 124, 28, 4, dark); R(357, 124, 28, 1, light);
    for (let u = 358; u < 384; u += 8) R(u, 125, 3, 3, timber);
    sack(364, 125, true); sack(380, 125, false); sack(372, 125, true); sack(367, 119, false);
    return;
  }
  const stone = lv === 3, edge = stone ? '#fff2d2' : light, side = stone ? '#aa9372' : timber;
  if (!stone) {
    for (let u = x + 4; u < cx - 8; u += 5) {
      R(u, y + 4, 1, 115 - y, '#97653e'); R(u + 1, y + 4, 1, 115 - y, '#d1a875');
    }
    for (let i = 0; i < 8; i++) {
      R(x + 4 + i, 118 - i, 3, 2, timber); R(cx - 11 - i, 118 - i, 3, 2, timber);
    }
  }
  for (const u of [x, end - 4]) {
    R(u, y, 4, h - 6, side); R(u + 1, y, 1, h - 6, edge);
    if (stone) for (let v = y + 6; v < 120; v += 7) {
      R(u, v, 4, 6, '#e9d7b4'); R(u, v, 4, 1, edge); R(u, v + 1, 1, 5, '#cdb995');
    }
  }
  R(x, y, w, 6, dark); R(x, y + 1, w, 4, gold); R(x, y + 1, w, 1, grain);
  for (let u = x + 2; u < end - 1; u += 4) R(u, y + 3, 2, 1, lv === 1 ? '#ac721d' : '#fff1b6');
  for (let u = x + 5; u < end - 6; u += 7) {
    R(u, y + 7, 5, 4, edge); R(u, y + 7, 5, 3, dark); R(u, y + 8, 5, 1, side);
  }
  R(x, 120, w, 8, '#39271c'); R(x, 120, w, 2, side); R(x, 120, w, 1, edge);
  for (let u = x; u < cx - 8; u += 9) {
    R(u + 1, 123, 4, 5, '#978566'); R(u + 3, 123, 2, 4, '#caba97');
    R(u, 122, 6, 2, '#766653'); R(u, 122, 6, 1, '#dfcda8');
  }
  R(end - 5, 122, 5, 6, '#92826a'); R(end - 5, 122, 5, 1, '#e5d6bc');
  for (let i = 0; i < 4; i++) {
    const u = cx - 5 - i, v = 120 + i * 2;
    R(u, v, 11 + i * 2, 2, stone ? '#87715a' : '#68452b'); R(u, v, 11 + i * 2, 1, stone ? '#f4e9ce' : '#ce9851');
  }
  if (lv >= 2) {
    R(x + 5, 100, 10, 12, side); R(x + 6, 101, 8, 10, dark);
    for (let i = 0; i < 3; i++) R(x + 7 + i * 3, 101, 1, 10, '#908572');
    R(x + 4, 111, 12, 2, side); R(x + 4, 111, 12, 1, edge);
    // An ear of wheat in gold on the red tablet of the stone store.
    if (stone) {
      R(x + 17, 86, 12, 14, '#7e3726'); R(x + 18, 87, 10, 12, '#ac492c');
      R(x + 22, 88, 2, 10, gold); R(x + 22, 88, 2, 2, grain);
      for (let i = 0; i < 3; i++) for (const d of [-1, 1]) {
        R(x + 22 + d * 3, 89 + i * 3, 2, 2, grain); R(x + 22 + d * 2, 90 + i * 3, 2, 2, gold);
      }
    }
  }
  // A steelyard with a sliding weight and a bronze pan. Beside it the tally chalked on a board.
  const scale = cx - 17;
  R(scale, 100, 1, 4, dark); R(scale - 4, 103, 12, 1, dark); R(scale - 4, 102, 12, 1, '#a19b89');
  R(scale - 4, 104, 3, 3, '#4d4944'); R(scale - 4, 104, 2, 1, '#cac5b2');
  for (let i = 0; i < 4; i++) for (const d of [-1, 1]) R(scale + 5 + d * (i >> 1), 104 + i, 1, 1, '#63432b');
  R(scale + 2, 108, 7, 1, grain); R(scale + 3, 109, 5, 1, gold); R(scale + 4, 110, 3, 1, timber);
  R(cx - 17, 112, 8, 7, dark);
  for (let i = 0; i < 3; i++) { R(cx - 15 + 2 * i, 113, 1, 5, '#dfc8a1'); R(cx - 16 + 2 * i, 116 - i, 3, 1, '#fff1d0'); }
  sack(x + 5, 122, false);
  for (let i = 1; i < lv; i++) sack(x + 5 + i * 8, 122, i === 1);
  // The loading beam, its pulley and the striped sack being hauled in.
  for (const u of [cx - 8, cx + 6]) { R(u, 101, 3, 20, dark); R(u + 1, 101, 1, 19, edge); }
  R(cx - 10, 98, 21, 4, dark); R(cx - 10, 98, 21, 1, edge); R(cx - 9, 99, 19, 2, timber);
  R(cx - 1, y + 5, 3, 94 - y, dark); R(cx, y + 5, 1, 94 - y, light);
  R(cx - 2, 93, 5, 5, dark); R(cx - 1, 94, 3, 3, '#b6afa0'); R(cx, 95, 1, 1, dark);
  R(cx, 98, 1, 6, '#ebc885'); R(cx + 2, 97, 1, 6, light);
  sack(cx, 112, true);
}

// The vine stays tied to the hurdle all year. The beds below it go from seedlings to
// cabbages and roots. By winter the leaves are off and the last row has been dug over.
function kitchenGarden(R, variant) {
  const beds = Math.floor(variant / 4), se = variant % 4, x = 385;
  const leaf = ['#71a840', '#427b38', '#ac542c', '#84754b'][se], bud = ['#c9e66b', '#98c34a', '#efa634', '#bc9c6a'][se];
  for (let i = 0; i < 5; i++) {
    const u = x + i * 6;
    R(u, 112 + i % 2, 2, 15, '#50331f'); R(u, 112 + i % 2, 1, 14, '#b17f3f');
    R(u, 114, 2, 1, '#eac07d');
  }
  for (let i = 0; i < 4; i++) {
    const u = x + i * 6, v = 115 + (i % 2);
    R(u + 1, v, 6, 1, '#875532');
    for (let j = 0; j < 3; j++) R(u + ((i + j) % 2), 121 + 2 * j, 6, 1, j === 1 ? '#704227' : '#9a6632');
    R(u + 2, v - 1, 1, 3, '#624327'); R(u + 5, v - 2, 1, 2, '#704227');
    if (se === 3) continue;
    R(u, v - 2, 4, 3, leaf); R(u + 3, v - 3, 3, 2, leaf);
    if (i % 3 === 0) { R(u, v - 4, 3, 3, leaf); R(u, v - 4, 2, 1, bud); }
    R(u + 1, v - 3, 2, 2, bud); R(u + 5, v - 4, 1, 2, bud);
    if (!se) { R(u + 3, v + 1, 1, 1, '#fff0cd'); continue; }
    R(u + 2, v + 1, 3, 3, se === 1 ? '#7c9634' : '#572e57');
    R(u + 3, v + 4, 1, 1, se === 1 ? '#c7cd4a' : '#864674');
    for (let j = 0; j < 3; j++) R(u + 2 + j, v + 1 + (j % 2) * 2, 1, 1, se === 1 ? '#e3e565' : '#cc83af');
  }
  R(x, 126, 26, beds * 4, '#493021');
  for (let r = 0; r < beds; r++) {
    const v = 127 + 4 * r;
    R(x + 1, v, 24, 2, '#84502d'); R(x, v + 2, 26, 1, '#b98549');
    for (let i = 0; i < 5; i++) {
      const u = x + 2 + i * 5 + (r % 2);
      if (se === 3) { R(u, v, 2, 1, '#ae7341'); if ((i + r) % 2) R(u, v - 1, 1, 2, bud); continue; }
      R(u - 1, v - 1, 2, 2, leaf); R(u + 1, v - 1 - i % 2, 2, 2, leaf); R(u, v - 1, 1, 2, bud);
      if (!se) continue;
      if (!r) {
        R(u - 1, v - 2, 4, 3, '#40672d'); R(u, v - 3, 2, 3, '#8cb34a');
        R(u, v - 3, 2, 1, '#bad668'); R(u - 1, v - 1, 2, 1, '#90bd52'); R(u + 1, v, 2, 1, '#6c983a');
      } else {
        R(u, v, 2, 2, r === 1 ? '#b73936' : '#e5b255'); R(u, v, 1, 1, r === 1 ? '#ff9470' : '#fff3bd');
      }
    }
  }
}

// Two patches of spilled barley for each hen. She stops at each for two quick pecks, then turns back.
// The grain stays on the sand when she is chased away.
function henRound(i, T, R, menu) {
  const [cx, y, span] = [[351, 137, 6], [371, 142, 5], [358, 153, 9]][i];
  const x = menu ? cx + 18 : cx;      // clear of the brazier beside the sparring pair
  const t = (T + i * 1.63) / (2.8 + 0.25 * i), d = Math.floor(t) % 2 ? -1 : 1;
  const beat = t % 1, step = clamp(beat / 0.56, 0, 1), u = (2 * step * step * (3 - 2 * step) - 1) * d;
  for (const side of [-1, 1]) {
    const px = x + side * (span + 5) - (side < 0 ? 1 : 0), py = y + side;
    R(px, py, 2, 1, '#ae7331'); R(px, py - 1, 1, 1, '#fff197');
    R(px + side * 3, py + 1, 1, 1, '#f9d876'); R(px - side * 2, py + 2, 1, 1, '#cf8933');
  }
  const dip = step < 1 ? 0 : Math.max(0, 1 - Math.abs(beat - 0.69) * 11, 1 - Math.abs(beat - 0.86) * 12);
  return { x: x + u * span, y: y + u, d, walking: step < 1, dip: Math.round(2 * dip) };
}

// The long feathers open like fingers on the downstroke. Both sorts of bird fold them over the back on the way up.
function birdWing(P, beat, dark, mid, light) {
  const rise = [5, 4, 1, -2, -4, -2, 1, 3][beat], open = beat >= 2 && beat <= 5;
  const up = rise > 0 ? -1 : 1, end = -5 - rise, len = Math.abs(rise);
  for (let j = 0; j < len; j++) {
    const x = -3 - Math.floor(j / 2), y = -5 + up * j;
    P(x, y, 4, 1, dark); P(x + 1, y, 2, 1, mid); P(x + 3, y, 1, 1, light);
  }
  P(-5, end, 3, 1, dark); P(-3, end, 1, 1, light);
  if (open) { P(-6, end, 1, 1, dark); P(-5, end - up, 2, 1, mid); }
  else P(-5, end - up, 1, 1, mid);
}

// A hen turns about the middle of her body, even with her wings spread or her beak in the sand.
function yardHen(R, hen, i, d, peck, t) {
  const { hx, by, col, kick: air, spin } = hen, flying = air || hen.fly > 0.22;
  const turn = air ? ((Math.round(spin / (Math.PI / 2)) % 4) + 4) % 4 : 0;
  const P = (u, v, w, h, c) => {
    const x = d < 0 ? -u - w : u, y = v + 4, cy = by - 4;
    if (turn === 1) R(hx - y - h, cy + x, h, w, c);
    else if (turn === 2) R(hx - x - w, cy - y - h, w, h, c);
    else if (turn === 3) R(hx + y, cy - x - w, h, w, c);
    else R(hx + x, by + v, w, h, c);
  };
  const dark = ['#877362', '#58291d', '#7f4826'][i], tip = ['#fffdf1', '#e89443', '#fff1b1'][i];
  const tail = i ? '#413539' : '#ae9c88', stride = hen.walking ? Math.round(Math.sin(t * (hen.fly > 0 ? 36 : 17))) : 0;
  if (!flying) {
    P(-2 - stride, -2, 1, 2, '#91441e'); P(1 + stride, -2, 1, 2, '#bd5a1d');
    P(1 + stride, -1, 2, 1, '#f39526');
  } else P(-3, -2, 2, 1, '#db7d21');
  // The tail goes up as the head goes down.
  const dip = peck, tailY = dip ? -8 : -7;
  P(-5, tailY + 1, 3, 3, tail); P(-6, tailY, 2, 2, tail); P(-4, tailY - 1, 1, 2, tail);
  P(-5, tailY, 1, 2, i ? '#77706b' : tip);
  P(-3, -6, 6, 4, dark); P(-4, -5, 8, 2, dark); P(-3, -6, 6, 3, col); P(-2, -3, 4, 1, col);
  const x = dip ? 3 : 2, y = -8 + 2 * dip + (stride > 0 ? 1 : 0);
  P(1, Math.min(y + 1, -5), 3, dip ? 3 : 4, col); P(x - 1, y, 3, 3, tip);
  P(x - 1, y - 1, 3, 1, '#b7281e'); P(x, y - 2, 1, 1, '#ff4730'); P(x + 1, y - 1, 1, 1, '#fe4828');
  P(x, y + 2, 1, 1, col); P(x + 1, y + 1, 1, 1, '#301b14'); P(x + 1, y + 3, 1, 1, '#b92b1b');
  P(x + 2, y + 2, dip ? 1 : 2, dip === 2 ? 2 : 1, '#e88115');
  if (flying) birdWing(P, Math.floor(t * 43 + i * 3) % 8, dark, col, tip);
  else {
    // The coverts overlap the darker tips of the folded wing.
    P(-3, -5, 4, 2, dark); P(-2, -6, 3, 2, tip); P(-3, -5, 2, 1, tip);
    P(-2, -5, 1, 2, col); P(0, -4, 1, 1, col); P(1, -5, 1, 1, tip); P(-4, -4, 1, 1, tail);
    if (i === 2) { P(-2, -5, 1, 1, dark); P(0, -6, 1, 1, tail); }
  }
}

// A quill rolls on its way down. Once it touches the sand it stays flat in the same spot.
function yardFeather(R, f) {
  const wave = Math.sin(f.age * 7 + f.sw), high = f.z > 0, d = Math.cos(f.sw) < 0 ? -1 : 1;
  const x = Math.round(f.x + (high ? wave * Math.min(f.z, 3) : 0)), y = Math.round(f.y - f.z);
  const slope = high ? Math.round(wave * 2) : 0, edge = f.c === '#f1ead8' ? '#aa9482' : '#784025';
  const light = f.c === '#f1ead8' ? '#fffdf3' : '#ffcd7f';
  if (!high) R(x - 2, y, 5, 1, 'rgba(67,38,15,.20)');
  R(x - d, y, 1, 1, edge); R(x, y - 1, 1, 2, f.c);
  R(x + d, y - 1 - Math.round(slope / 2), 1, 2, light);
  R(x + 2 * d, y - 1 - slope, 1, 1, slope > 0 ? f.c : light);
}

// A rock dove. The two bars show on the folded wing, the pale rump and the spread tail in flight.
function yardPigeon(R, b, i, ground, T) {
  const x = Math.round(b.x), y = Math.round(b.y), d = b.d || 1, flying = b.state === 'fly';
  const P = (u, v, w, h, c) => R(x + (d > 0 ? u : -u - w), y + v, w, h, c);
  const ink = '#343040', back = ['#76869d', '#969299', '#666783', '#98abbf'][i], breast = i === 1 ? '#eee4d0' : '#b3c2cc';
  const phase = T + i * 2.17, landing = flying && b.p >= 0 && b.t > 0.88;
  const preen = !flying && !ground && phase % 6 > 5, dip = ground && !flying && Math.sin(phase * 6) > 0.45;
  if (!flying && ground) {
    P(-4, -1, 8, 1, 'rgba(65,37,19,.25)');
    P(4, 0, 2, 1, '#9f6028'); P(5, 0, 1, 1, '#ffdd74'); P(7, -1, 1, 1, '#fff09c');
  }
  if (!flying || landing) {
    P(-1, -2, 1, 2, '#873d35'); P(1, -2, 1, 2, '#ce6043'); P(2, -1, 1, 1, '#ed9461');
  }
  P(-5, -4, 4, 2, ink); P(-4, -4, 2, 1, back);
  if (flying) { P(-5, -5, 2, 1, ink); P(-4, -5, 2, 1, '#f2ebd9'); }
  P(-3, -5, 6, 3, ink); P(-2, -4, 6, 2, back); P(-1, -3, 4, 2, breast); P(-1, -2, 3, 1, back);
  P(-1, -6, 3, 1, back); P(0, -5, 4, 2, back);
  const hx = preen ? 0 : (flying && !landing || dip) ? 3 : 2;
  const hy = dip ? -3 : flying && !landing ? -6 : preen ? -6 + Math.round(Math.sin(phase * 14)) : -7;
  P(1, -5, 3, 2, '#326361'); P(1, -4, 2, 1, '#64b49b'); P(1, -3, 2, 1, '#795777');
  P(hx - 1, hy, 3, 2, ink); P(hx - 1, hy, 2, 1, back);
  if (phase % 3 > 0.1) P(hx + (preen ? -1 : 0), hy + 1, 1, 1, '#ffcf6c');
  P(hx + (preen ? -2 : 2), hy + (dip ? 2 : 1), 1, 1, '#c97838');
  if (flying) birdWing(P, Math.floor(phase * (landing ? 50 : 35)) % 8, ink, back, breast);
  else {
    P(-3, -5, 4, 2, back); P(-2, -5, 3, 1, breast); P(-3, -3, 3, 1, back);
    P(-3, -4, 1, 2, ink); P(-1, -4, 1, 2, ink); P(-2, -4, 1, 1, breast);
    P(0, -4, 1, 1, back); P(1, -5, 1, 1, '#92c3a9');
  }
}

// A perch belongs to its bird from takeoff. The roof can be raised while the bird is out.
// Whoever comes too near a feeding pigeon sends it back up to the roofs.
function yardFlock(R, things, T, dt, perches, badSky, near) {
  if (!yardBirds) yardBirds = [0, 1, 2, 3].map(i => ({ x: -20, y: -20, state: 'away', wait: 1 + i * 2.5, p: -1 }));
  yardBirds.forEach((b, i) => {
    const perch = perches[b.p], scared = perch && perch[2] && near(perch[0], perch[1]);
    const fly = (tx, ty, p) => {
      b.fx = b.x; b.fy = b.y; b.tx = tx; b.ty = ty; b.t = 0; b.d = tx < b.x ? -1 : 1;
      b.dur = Math.max(0.55, Math.hypot(tx - b.x, ty - b.y) / 96); b.state = 'fly'; b.p = p;
    };
    if (b.state !== 'away' && b.p >= 0 && (badSky || !perch)) fly(b.x + (b.x < 295 ? -120 : 120), -12, -1);
    else if (b.state !== 'fly' || scared) {
      b.wait -= dt;
      if (!badSky && (b.wait <= 0 || scared)) {
        const free = [];
        perches.forEach((p, k) => {
          if (p && !yardBirds.some(o => o.p === k) && (!p[2] || !scared && !near(p[0], p[1]))) free.push(k);
        });
        if (free.length) {
          const k = pick(free);
          if (b.state === 'away') { b.x = -10 - i * 12; b.y = 20 + i * 6; }
          fly(perches[k][0], perches[k][1], k);
        } else b.wait = 2;
      } else if (b.state === 'sit' && (b.x !== perch[0] || b.y !== perch[1])) fly(perch[0], perch[1], b.p);
    }
    if (b.state === 'away') return;
    if (b.state === 'fly') {
      const target = perches[b.p];
      if (target) { b.tx = target[0]; b.ty = target[1]; }
      const t = b.t = Math.min(1, b.t + dt / b.dur), u = t * t * (3 - 2 * t);
      const lift = Math.max(0, Math.min(28, 11 + Math.abs(b.tx - b.fx) * 0.06, Math.min(b.fy, b.ty) - 11));
      b.x = b.fx + (b.tx - b.fx) * u;
      b.y = b.fy + (b.ty - b.fy) * u - Math.sin(t * Math.PI) * (target ? lift : 10);
      if (t === 1) {
        if (!target) { b.state = 'away'; b.wait = rand(3, 8); return; }
        b.state = 'sit'; b.wait = rand(4, 11); b.x = b.tx; b.y = b.ty;
      }
    }
    const ground = b.state === 'sit' && perches[b.p][2];
    things.push({ y: b.state === 'fly' ? 999 : b.y, draw: () => yardPigeon(R, b, i, ground, T) });
  });
}

// The rail stands where the first two stalls will go. One stall is kept free even
// when the school has a team to draw its wagon.
const STABLE_X = 414, STABLES = [{ w: 28, h: 14 }, { w: 38, h: 36 }, { w: 46, h: 42 }, { w: 52, h: 48 }];
const stallWidth = lv => Math.floor((STABLES[lv].w - 6) / (lv + 1));

function stableHay(R, x, y) {
  R(x, y - 8, 11, 8, '#865326'); R(x + 1, y - 9, 9, 8, '#c78e37');
  R(x, y - 7, 10, 3, '#e1ad45'); R(x + 1, y - 9, 9, 2, '#f9d677');
  for (let i = 0; i < 5; i++) {
    R(x + 2 * i, y - 8 - i % 2, 2, 1, '#ffdf80'); R(x + 2 * i, y - 3 - i % 3, 2, 1, '#edbd57');
  }
  for (const u of [x + 2, x + 8]) { R(u, y - 9, 1, 9, '#875127'); R(u, y - 9, 1, 2, '#b58544'); }
}

function stableFront(R, lv) {
  const { w, h } = STABLES[lv], GY = YARD.GY, x = STABLE_X, y = GY - h, sw = stallWidth(lv);
  const wood = '#865330', edge = '#c7894b', dark = '#43281b', gold = '#efbd56', stone = lv === 3;
  const halter = (u, v) => {
    R(u, v, 1, 3, dark); R(u, v, 1, 1, gold);
    R(u - 2, v + 1, 5, 1, dark); R(u - 1, v + 7, 3, 1, dark);
    for (const d of [-2, 2]) {
      R(u + d, v + 2, 1, 5, '#542f1e'); R(u + d, v + 4, 1, 1, gold);
    }
    R(u, v + 6, 1, 1, gold);
  };
  if (!lv) {
    for (const u of [x + 2, x + 23]) {
      R(u, 113, 3, 15, dark); R(u + 1, 113, 1, 14, edge);
      R(u - 1, 126, 5, 2, '#75614b'); R(u - 1, 126, 5, 1, '#ab987a');
    }
    R(x, 115, w, 4, dark); R(x, 115, w, 1, edge); R(x, 116, w, 2, wood);
    for (const u of [x + 3, x + 24]) R(u, 116, 1, 2, gold);
    halter(x + 20, 114); stableHay(R, x + 27, GY);
    return;
  }
  // The brown band of the grooms and the leather hung up below it.
  R(x, y, w, 5, dark); R(x, y + 1, w, 3, '#80502b'); R(x, y + 1, w, 1, edge);
  for (let u = x + 2; u < x + w; u += 5) R(u, y + 3, 1, 1, stone ? gold : '#b67e3c');
  for (const u of [x, x + w - 3]) {
    R(u, y + 5, 3, h - 5, stone ? '#ab9273' : dark); R(u + 1, y + 5, 2, h - 5, stone ? '#f8eccc' : wood);
    for (let v = y + 6; v < 126; v += 7) R(u, v, 3, 1, stone ? '#d5c4a4' : edge);
  }
  R(x + 2, 99, w - 4, 4, dark); R(x + 2, 99, w - 4, 1, stone ? '#fff2ce' : edge);
  R(x + 2, 100, w - 4, 2, stone ? '#b89d79' : wood);
  for (let i = 0; i <= lv; i++) {
    const sx = x + 3 + i * sw, cx = sx + (sw >> 1) - 1;
    if (lv >= 2) {
      if (!stone) { R(sx, y + 5, 2, 8, wood); R(sx, y + 5, 1, 8, edge); }
      if (!stone || i === 0 || i === lv) halter(cx, y + 5);
    }
    // A high dark opening, straw in the empty stall, and below it a braced half-door with iron straps.
    R(sx, 103, sw - 1, 25, dark); R(sx + 1, 103, sw - 3, 14, '#241713');
    R(sx + 1, 103, 2, 2, wood); R(sx + sw - 4, 103, 2, 2, wood);
    if (i === lv) for (let k = 1; k < sw - 2; k++) {
      const n = 1 + k * 7 % 4;
      R(sx + k, 117 - n, 1, n, k % 2 ? '#b78039' : '#edbf5e');
    }
    R(sx + 1, 117, sw - 3, 10, wood); R(sx, 117, sw - 1, 1, edge);
    for (let j = 3; j < sw - 2; j += 3) R(sx + j, 118, 1, 9, '#6a3e25');
    for (let j = 0; j < 7; j++) R(sx + 1 + Math.round(j * (sw - 5) / 6), 125 - j, 3, 2, edge);
    for (const v of [119, 125]) { R(sx, v, 4, 1, '#3c3130'); R(sx + 2, v, 1, 1, '#b1a89a'); }
    R(sx + sw - 4, 120, 4, 1, '#382d29'); R(sx + sw - 3, 121, 1, 1, gold);
  }
  // His red saddle cloth dries on the first door. The fork leans against the end post.
  R(x + 5, GY - 12, sw - 5, 4, '#a8452e');
  R(x + 5, 116, sw - 5, 1, '#df7851'); R(x + 5, 119, sw - 5, 1, gold);
  for (let u = x + 6; u < x + sw; u += 2) R(u, 120, 1, 1, '#e5b156');
  for (let i = 0; i < 4; i++) { R(x - 3 + i, 123 - 5 * i, 2, 5, dark); R(x - 3 + i, 123 - 5 * i, 1, 5, edge); }
  R(x - 2, 107, 5, 2, '#50433a');
  for (const u of [x - 2, x, x + 2]) { R(u, 102, 1, 6, '#867e73'); R(u, 102, 1, 3, '#e6ded0'); }
  if (lv >= 2) stableHay(R, x + w, GY);
  if (stone) {
    // A horse's head in gold on a red tablet between the bridles.
    const u = x + w / 2;
    R(u - 8, 85, 16, 14, '#783321'); R(u - 7, 86, 14, 12, '#aa4127');
    R(u - 6, 97, 12, 1, gold); R(u, 88, 3, 9, dark);
    for (let i = 0; i < 4; i++) { R(u - i - 2, 89 + i, 5, 2, gold); R(u + i, 90 + i, 2, 4, gold); }
    R(u - 1, 87, 1, 3, '#fff1af'); R(u - 2, 90, 1, 1, dark); R(u - 5, 92, 2, 1, '#fff1af'); R(u + 1, 95, 4, 2, gold);
  }
}

// Only their heads and necks show above the doors. Use the ears, faces and coats
// of the animals in the yard, with a bit for each one that has nodded.
function stableHeads(R, variant) {
  const lv = variant >> 3, sw = stallWidth(lv);
  for (let i = 0; i < lv; i++) {
    const kind = i ? 'horse' : 'mule', K = ANIMALS[kind], nod = (variant >> i) & 1;
    const cx = STABLE_X + 3 + i * sw + (sw >> 1) - 1, d = i === 2 ? 1 : -1;
    _spr.n = 0; _bst.fill(0);
    bsLimb(3, 2, 6, 2, 10 - nod, 6, 4, 3, 1);
    K.ears(0, 0, nod, false); bsMap(K.up.rows, 0, 0);
    beastRows(cx - d * 5, 105 + nod, d, animalPal(kind, ['#b38b65', '#e4dbca', '#b66336'][i]), false, 0);
    // Keep the outline as dark as the stall, even against the lighter doorposts.
    personLay((x, y, w, h, c) => R(x, y, w, h, c === SPRITE_INK ? '#20140e' : c));
  }
}

// The last stall has a high perch for the hunting eagle. Her bells and spare
// jesses hang on the half-door even when she is away with the column.
const EAGLE_COAT = { ink: '#291b18', pinion: '#493022', back: '#8b512b', mantle: '#c88641', neck: '#ffe9b8', bill: '#ffbc31', red: '#c33927' };
function stableMews(R, variant) {
  const lv = variant >> 4, el = (variant >> 2) & 3, pose = variant & 3;
  const sw = stallWidth(lv), x = STABLE_X + 3 + lv * sw + ((sw - 1) >> 1);
  const { ink, pinion, back, mantle, neck, bill, red } = EAGLE_COAT;
  const gold = '#ffdb73', awning = el === 3 ? red : '#a76530';
  R(x - 5, 102, 11, 15, ink);
  R(x - 4, 103, 9, 13, el === 3 ? '#263c50' : '#473020');
  if (el >= 2) {
    for (const d of [-1, 1]) {
      R(x + d * 5, 102, 1, 15, el === 3 ? gold : mantle);
      R(x + d * 5 - 1, 103, 3, 1, bill);
    }
    R(x - 5, 99, 11, 3, pinion); R(x - 6, 100, 13, 3, ink);
    R(x - 5, 99, 11, 2, awning); R(x - 6, 101, 13, 1, gold);
    for (let i = -4; i <= 4; i += 2) R(x + i, 100, 1, 1, el === 3 ? '#fb8860' : '#eaa051');
    if (el === 3) { R(x - 1, 98, 3, 3, gold); R(x, 97, 1, 5, bill); R(x, 99, 1, 1, red); }
  }
  R(x - 5, 115, 11, 2, pinion); R(x - 5, 115, 11, 1, el > 1 ? gold : mantle);
  for (const d of [-1, 1]) {
    R(x + d * 3, 116, 1, 5, el === 3 ? red : ink);
    if (el >= 2) { R(x + d * 3 - 1, 120, 3, 2, pinion); R(x + d * 3 - 1, 120, 2, 1, gold); R(x + d * 3, 121, 1, 1, bill); }
  }
  if (!pose) return;
  // Folded flight feathers fall past the perch. She turns her head to look back over them.
  R(x - 2, 108, 5, 6, pinion); R(x - 1, 108, 3, 5, mantle);
  R(x - 2, 109, 1, 3, neck); R(x - 1, 111, 1, 2, back);
  R(x + 1, 109, 2, 7, back); R(x + 2, 112, 2, 6, pinion); R(x + 3, 117, 1, 1, neck);
  R(x, 109, 3, 1, mantle); R(x + 1, 110, 1, 2, pinion); R(x + 2, 112, 1, 3, mantle);
  R(x - 2, 114, 2, 1, bill); R(x + 1, 114, 1, 1, bill);
  const d = pose === 2 ? 1 : -1, y = pose === 3 ? 106 : 105;
  R(x - 2, y, 5, 3, neck); R(x - 1, y - 1, 3, 1, '#fff8db'); R(x - d, y + 2, 1, 2, '#e2ac60');
  R(x + d, y + 1, 1, 1, pose === 3 ? back : ink);
  R(x + 3 * d, y + 1, 1, 2, bill); R(x + 2 * d, y + 1, 1, 1, gold); R(x + 3 * d, y + 3, 1, 1, ink);
}

// A handcart at first, then a wagon with a second axle and at last a linen tilt.
// The wheels rest just below the wall. Leave the board of victories above the load clear.
function stableCart(R, lv) {
  const wagon = lv >= 2, dark = '#40291c', wood = '#915b2d', edge = '#d59852', iron = '#49403a';
  const wheel = x => {
    // An iron tyre runs round the felloe. The sand shows between the spokes.
    for (const d of [-1, 1]) {
      const rim = d < 0 ? '#d69b55' : '#96592c';
      R(x - 2, 123 + d * 6, 5, 1, '#30241c'); R(x + d * 6, 121, 1, 5, '#30241c');
      R(x - 2, 123 + d * 5, 5, 1, rim); R(x + d * 5, 121, 1, 5, rim);
      for (const e of [-1, 1]) {
        R(x + d * 3, 123 + e * 5, 1, 1, dark); R(x + d * 5, 123 + e * 3, 1, 1, dark);
        R(x + d * 4, 123 + e * 4, 1, 1, dark);
        R(x + d * 3, 123 + e * 4, 1, 1, rim); R(x + d * 4, 123 + e * 3, 1, 1, rim);
        for (let j = 2; j <= 3; j++) R(x + d * j, 123 + e * j, 1, 1, edge);
      }
    }
    R(x - 4, 123, 9, 1, edge); R(x, 119, 1, 9, edge);
    R(x - 1, 122, 3, 3, iron); R(x, 123, 1, 1, '#ffdb80');
  };
  R(483, 119, 22, 2, dark); R(496, 119, 9, 1, edge);
  if (!wagon) { R(494, 121, 2, 9, dark); R(494, 122, 1, 7, edge); }
  stableHay(R, 475, 117); stableHay(R, 486, 117);
  if (lv === 1) stableHay(R, 480, 111);
  if (wagon) {
    R(474, 105, 10, 11, '#704127'); R(475, 106, 8, 9, '#ce9a5f');
    for (const u of [476, 481]) { R(u, 105, 1, 11, dark); R(u, 107, 1, 1, '#f9d783'); }
    R(485, 104, 12, 5, dark); R(486, 104, 10, 4, '#a73924'); R(486, 104, 10, 1, '#e87e48');
    for (const u of [488, 493]) R(u, 104, 1, 5, '#ebc07c');
  }
  if (lv === 3) {
    for (const u of [473, 481, 491, 497]) R(u, 106, 2, 10, dark);
    R(472, 105, 28, 5, dark); R(474, 102, 24, 5, dark); R(477, 101, 18, 3, dark);
    R(473, 105, 26, 4, '#e7cea1'); R(475, 103, 22, 4, '#f1deb5'); R(478, 102, 16, 3, '#fff0c9');
    for (const u of [476, 482, 489, 495]) { R(u, 103, 1, 6, '#b68152'); R(u + 1, 104, 1, 4, '#fff2d0'); }
    R(473, 108, 26, 1, '#b04028');
  }
  R(472, 115, 27, 7, dark); R(473, 116, 25, 4, wood); R(471, 115, 29, 1, edge);
  R(473, 118, 25, 1, wagon ? '#b44227' : '#6a3e25'); R(473, 119, 25, 1, wagon ? '#efb945' : edge);
  for (const u of [473, 485, 496]) {
    R(u, 114, 2, 7, iron); R(u, 114, 2, 1, '#9a9280'); R(u, 117, 1, 1, '#e7ce9d');
  }
  wheel(wagon ? 478 : 482); if (wagon) wheel(493);
}

// The trough goes to the gate when there is a mule to drink from it.
function stableTrough(R, x, y, T, ice) {
  R(x, y - 9, 16, 8, '#482e20'); R(x + 1, y - 8, 14, 6, '#986034');
  R(x, y - 9, 16, 1, '#d39a56'); R(x, y - 5, 16, 1, '#e3ac65');
  R(x + 1, y - 8, 14, 3, ice ? '#cee1ec' : '#346687'); R(x + 2, y - 7, 12, 2, ice ? '#f4f8fa' : '#5fadc9');
  if (!ice) R(x + 6 + Math.round(Math.sin(T * 2) * 4), y - 7, 4, 1, '#b4eef8');
  for (const u of [x + 2, x + 12]) {
    R(u, y - 5, 2, 6, '#4b3930'); R(u, y - 5, 1, 3, '#968874'); R(u, y - 4, 1, 1, '#ffda8e');
  }
}

// The red cloth matches the one drying on the stall. The roll is strapped on for the road.
function stableTack(P, A, top) {
  // The raised ends of the saddle leave the pattern on the cloth in view.
  P(-6, top - 5, 2, 5, '#69341c'); P(4, top - 5, 2, 5, '#69341c');
  A(-6, top - 5, 2, 1, '#ebb367'); A(4, top - 5, 2, 1, '#ebb367');
  P(-5, top - 4, 10, 4, '#9c7041'); A(-5, top - 4, 10, 1, '#e0b677'); A(-5, top - 1, 10, 1, '#694229');
  A(-3, top - 3, 6, 2, '#85412a'); A(-2, top - 3, 4, 1, '#bc7143');
  for (const u of [-4, 2]) { A(u, top - 4, 1, 9, '#55311f'); A(u, top + 2, 2, 2, '#8e491b'); A(u, top + 2, 2, 1, '#ffd279'); }
}

// The temple has the family's altar. Here in the yard a little lamp burns on a shelf
// between the granary and the stalls. The house gods are carved in relief above it.
const SHRINE_X = 397, SHRINE_ROOF = [0, 86, 82, 78];
function yardShrine(R, lv) {
  const x = SHRINE_X, r = 6 + lv * 2, stone = lv > 1, gilt = lv === 3;
  const peak = SHRINE_ROOF[lv], top = peak + (stone ? 3 + r / 2 : 5);
  const dark = '#392218', side = stone ? '#ae9270' : '#794027', face = stone ? '#ead8b4' : '#b56a37';
  const edge = stone ? '#fff3d5' : '#e7a159', gold = '#ecad38', sun = '#ffe697', red = '#a63c24';
  R(x - r + 1, top - 1, r * 2 - 1, 111 - top, dark);
  R(x - r + 2, top, r * 2 - 3, 106 - top, gilt ? '#1d2b41' : '#52261d');
  R(x - r + 3, top + 2, r * 2 - 5, 102 - top, gilt ? '#294763' : '#823422');

  // The profiles face the flame. One in baked clay at first, then a pair in pale stone and finally gold.
  const relief = (cx, d) => {
    const P = (u, y, w, h, c) => R(cx + (d > 0 ? u : 1 - w - u), stone ? y : y - 2, w, h, c);
    const c = gilt ? gold : stone ? '#e7d3b0' : '#e5aa72', light = gilt ? sun : '#fff0ca', low = gilt ? '#ab621d' : '#ad7849';
    P(-2, 94, 4, 4, low); P(-1, 93, 3, 5, c); P(-2, 94, 4, 1, light);
    P(-2, 95, 1, 1, c); P(0, 95, 1, 1, dark); P(2, 96, 1, 1, light); P(1, 97, 1, 1, light);
    P(-1, 98, 2, 2, c); P(-2, 99, 4, 1, light); P(-2, 100, 5, 2, low); P(-2, 100, 4, 1, c);
    P(-1, 101, 2, 1, light); P(-2, 102, 5, 1, dark);
  };
  if (stone) {
    const gap = gilt ? 5 : 3;
    relief(x - gap, 1); relief(x + gap, -1);
    // Laurel tied up under the lintel.
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) {
      const u = x + d * (2 + i * 2), y = 92 - Math.floor(i / 2) - (gilt ? i : 0);
      R(u - 1, y, 3, 1, '#416032'); R(u, y - 1, 1, 1, '#a4b94d');
    }
    R(x - 1, 91, 3, 2, red); R(x, 91, 1, 1, sun);
  } else relief(x, 1);

  // A pair of uprights and a deep sill. The richest shrine has fluted columns with bronze feet.
  for (const d of [-1, 1]) {
    const u = x + d * (r - 2);
    R(u - 1, top, 3, 107 - top, side); R(u, top, 2, 107 - top, face); R(u, top, 1, 107 - top, edge);
    if (gilt) R(u + 1, top + 3, 1, 13, '#c4ad8e');
    for (const y of [top, 104]) {
      R(u - 2, y, 5, 2, gilt ? '#ab621d' : side); R(u - 2, y, 5, 1, gilt ? gold : edge);
    }
  }
  R(x - r, 106, r * 2 + 1, 3, dark); R(x - r, 106, r * 2 + 1, 1, edge);
  R(x - r + 1, 107, r * 2 - 1, 1, face); R(x - r + 2, 108, r * 2 - 3, 1, side);
  if (gilt) for (const d of [-1, 1]) {
    const u = x + d * 6;
    R(u - 2, 104, 5, 1, sun); R(u - 1, 105, 3, 1, gold);
    R(u - 1, 103, 2, 1, '#dc6035'); R(u + 1, 103, 1, 1, '#b4c355');
  }
  R(x - 3, 104, 7, 1, gilt ? gold : '#d17b33'); R(x - 2, 105, 5, 1, gilt ? '#c37d22' : '#ac4e25');
  R(x - 2, 104, 4, 1, sun); R(x + 2, 103, 2, 1, gold);

  // The tile cap gives way to a pediment. A winged wheel stands for Nemesis.
  R(x - r, top - 3, r * 2 + 1, 3, dark); R(x - r, top - 3, r * 2 + 1, 1, edge);
  R(x - r + 1, top - 2, r * 2 - 1, 1, gilt ? gold : red);
  if (!stone) {
    R(x - 7, peak, 15, 3, red);
    for (let u = x - 7; u <= x + 7; u += 3) { R(u, peak, 2, 3, '#7c2e20'); R(u, peak, 1, 2, '#ec8951'); }
  } else {
    for (let j = 0; j < r / 2; j++) {
      const n = 2 * j + 1, y = peak + j;
      R(x - n, y, n * 2 + 1, 1, edge); if (n > 1) R(x - n + 2, y, n * 2 - 3, 1, red);
    }
    if (gilt) {
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) R(x + d * (3 + i), 82 - (i >> 1), 1, 2, gold);
      R(x - 1, 79, 3, 5, gold); R(x - 2, 80, 5, 3, sun); R(x - 1, 80, 3, 3, '#9f3623'); R(x, 81, 1, 1, sun);
    } else R(x - 1, 84, 3, 3, gold);
  }
}

// The same posts take the blows, wear down the sand and leave a ring of footprints in snow.
// The last improvement gives all four helmeted heads.
function trainingPosts(level) {
  return [[214, 150], [274, 152], [334, 150], [394, 153]].slice(0, level + 1);
}

// The rake has missed two hollows where the wrestlers fell. The drills turn up darker sand under the top layer.
function trainingSand(R, level) {
  const posts = trainingPosts(level);
  const worn = (cx, cy, rx, ry, c) => {
    for (let dy = -ry; dy <= ry; dy++) {
      const w = Math.round(rx * Math.sqrt(1 - dy * dy / (ry * ry + 0.5)));
      R(cx - w, cy + dy, w * 2, 1, c);
    }
  };
  worn(300, 162, 104, 13, 'rgba(120,85,40,.10)');
  for (const x of [250, 334]) {
    worn(x, 164, 36, 8, 'rgba(124,75,29,.10)');
    for (let i = 0; i < 20; i++) {
      const dx = x - 30 + Math.floor(wildHash(x, i, 1542) * 57), y = 159 + i * 7 % 11;
      R(dx, y, 2 + i % 4, 1, 'rgba(112,65,21,.23)'); R(dx + 1, y + 1, 2, 1, 'rgba(255,230,166,.45)');
    }
  }
  for (const [px, py] of posts) worn(px, py + 1, 17, 4, 'rgba(110,75,35,.17)');
  for (const [px, py] of posts) {
    worn(px, py, 7, 2, 'rgba(92,60,23,.24)');
    for (let i = 0; i < 8; i++) {
      const x = px + (i % 2 ? -1 : 1) * (8 + (i * 7) % 9);
      R(x, py - 1 + i % 5, i % 3 + 1, 1, i % 3 ? '#a87940' : '#e9c68a');
    }
  }
  // Worn parallel tracks, with a heel and a toe showing here and there. The end marks are renewed in chalk.
  R(150, 175, 300, 10, 'rgba(255,244,205,.14)');
  for (const y of [176, 182]) {
    R(150, y, 300, 3, 'rgba(162,100,43,.12)');
    for (let i = 0; i < 32; i++) {
      const x = 154 + 9 * i + Math.floor(wildHash(i, y, 1543) * 4), row = y + (i % 2) * 2;
      R(x, row, 2 + i % 3, 1, 'rgba(119,71,25,.22)'); R(x - 2, row, 1, 1, 'rgba(119,71,25,.17)');
    }
  }
  if (level >= 1) for (const x of [153, 444]) {
    R(x, 175, 2, 10, '#f5dca7'); R(x, 179, 2, 2, '#b87848');
  }
  if (level >= 2) for (let x = 160; x < 443; x += 10) {
    R(x, 180, level === 4 ? 7 : 4, 1, 'rgba(255,240,187,.69)');
    if (level >= 3 && x % 30 === 0) for (const y of [175, 184]) R(x, y, 4, 1, '#bd6639');
  }
  R(24, 170, 76, 15, '#e6d2a0'); R(24, 170, 76, 2, '#b29963'); R(24, 172, 2, 13, '#c5a775');
  for (let y = 173; y < 185; y += 3) {
    R(27, y, 71, 1, '#d0b57e'); R(28, y + 1, 69, 1, '#f5e2b0');
  }
  for (const x of [49, 74]) {
    worn(x, 178, 10, 3, '#d4b87e'); worn(x, 178, 7, 2, '#c9a96d');
    R(x - 6, 180, 9, 1, '#edd499'); R(x + 6, 176, 3, 1, '#ae8e55');
  }
  R(66, 182, 26, 1, '#bd9964'); R(66, 181, 24, 1, '#80522b'); R(90, 178, 2, 7, '#5e4426');
  for (let q = 0; q < 4; q++) R(92, 178 + q * 2, 3, 1, '#845a31');
}

// An ellipse scratched into the packed sand, with a little of the line kicked away. A second course of red ochre
// and the four points picked out in white mark the ground of a fully equipped school.
function trainingRing(R, level) {
  for (let i = 0; i < 124; i++) {
    const a = i * Math.PI / 62, dx = Math.cos(a), dy = Math.sin(a), w = 1 + Math.round(5 * Math.abs(dy));
    if (i % 23 === 4 || (level === 2 && i % 5 < 2)) continue;
    const x = 300 + dx * 102 - w / 2, y = 161 + dy * 12;
    R(x, y + 1, w, 1, 'rgba(103,61,22,.23)'); R(x, y, w, 1, i % 4 ? '#f5dea8' : '#e7c98a');
    if (level === 4) R(x + dx * 5, y + dy * 2, w, 1, '#ac5735');
  }
  if (level === 4) for (const [x, y] of [[195, 161], [405, 161], [300, 148], [300, 174]]) {
    R(x - 4, y, 9, 1, '#ffebc0'); R(x - 2, y - 1, 5, 3, '#ffebc0'); R(x - 1, y, 3, 1, '#a73f28');
  }
}

// The foot of a post is the origin. The head is a bundle of straw until the bronze cap goes over it.
function drillPost(R, level) {
  const trim = level === 4 ? '#efbd54' : '#c59b61', leather = level >= 3 ? '#943326' : '#824c2a';
  R(-2, -35, 4, 35, '#472d1b'); R(-1, -34, 2, 34, '#966039'); R(-1, -34, 1, 32, '#bb8953');
  R(-3, -4, 6, 4, '#694626'); R(-3, -4, 6, 1, '#a9834c');
  R(-7, -26, 14, 3, '#54351e'); R(-7, -26, 14, 1, '#bf8751');
  R(-2, -36, 4, 2, '#d6aa68');
  for (const y of [-28, -26, -24, -10, -8]) R(-2, y, 4, 1, '#684323');
  if (!level) { R(-1, -19, 2, 1, '#edc387'); R(0, -18, 2, 1, '#e4b372'); return; }
  R(-3, -35, 6, 7, '#704324'); R(-2, -36, 4, 7, '#c28e4e'); R(-2, -35, 2, 5, '#e6b968');
  R(-3, -31, 6, 1, '#80502d');
  R(-4, -26, 8, 15, '#4c291a'); R(-3, -26, 6, 14, leather);
  for (const y of [-25, -23, -14, -12]) { R(-4, y, 8, 1, trim); R(-3, y, 2, 1, '#f0d9a3'); }
  if (level >= 2) {
    R(-5, -22, 10, 7, '#56291a'); R(-4, -23, 8, 9, '#742618'); R(-4, -22, 8, 7, '#bc472b');
    R(-3, -21, 6, 5, '#e9ad49'); R(-2, -20, 4, 3, '#9c3021'); R(-1, -19, 2, 1, '#fff1ac');
  }
  if (level >= 3) for (const x of [-8, 4]) {
    R(x, -27, 4, 5, '#56291a'); R(x, -27, 4, 3, leather); R(x, -27, 4, 1, trim); R(x + 1, -26, 1, 3, '#d97e45');
  }
  if (level === 4) {
    R(-3, -41, 7, 3, '#89271e'); R(-2, -42, 5, 2, '#ce482d'); R(-1, -38, 2, 3, '#bd7e31');
    R(-4, -36, 8, 5, '#714220'); R(-3, -37, 6, 4, '#d79739'); R(-2, -37, 2, 4, '#ffe291');
    R(-4, -32, 8, 1, '#482419'); R(-5, -34, 10, 1, trim); R(-1, -33, 2, 4, '#efbd54');
  }
}

// The arms are laid on the rack point up, with the hilts below its crosspiece. The two practice shields lean
// against the feet, one in each colour of the sand.
function trainingRack(R, level) {
  const oak = '#8d5730', dark = '#452c1a', edge = '#be8a50', brass = '#e7ad45';
  for (const x of [451, 470]) {
    R(x, 143, 3, 27, dark); R(x, 144, 2, 24, oak); R(x, 144, 1, 22, edge);
    R(x, 142, 3, 2, level >= 3 ? brass : edge);
  }
  R(453, 161, 18, 4, dark); R(453, 161, 18, 1, edge); R(453, 162, 18, 1, oak);
  // A spear, a wooden sword, a fork and a short blade. The first rack has a second spear in place of the fork.
  for (const x of [455, 460, 465, 469]) {
    const spear = x === 455 || x === 465, fork = x === 465 && level >= 2;
    const steel = level >= 3 || spear, light = steel ? '#e1e2d6' : '#e4b376', mid = steel ? '#929ba3' : edge;
    R(x, 139, 1, 24, dark); R(x, 140, 1, 19, oak);
    if (fork) {
      R(x - 2, 136, 5, 2, '#45434b');
      for (let dx = -2; dx <= 2; dx += 2) { R(x + dx, 130, 1, 7, '#525563'); R(x + dx, 129, 1, 3, light); }
      R(x, 137, 1, 5, '#66391f'); R(x, 139, 1, 2, brass);
    } else if (spear) {
      R(x, 128, 1, 13, '#653f20'); R(x - 1, 131, 3, 6, '#565964');
      R(x, 128, 1, 8, light); R(x + 1, 131, 1, 4, mid); R(x - 1, 137, 3, 1, brass);
    } else {
      const y = x === 460 ? 134 : 137;
      R(x - 1, y + 2, 3, 152 - y, dark); R(x - 1, y + 2, 2, 149 - y, mid); R(x, y, 1, 153 - y, light);
      R(x - 2, 155, 5, 2, '#57351c'); R(x - 2, 155, 5, 1, brass); R(x - 1, 160, 3, 2, brass);
    }
  }
  R(450, 150, 24, 5, dark); R(450, 150, 24, 3, oak); R(450, 150, 24, 1, edge);
  if (level === 4) { R(450, 151, 24, 2, '#ab3524'); R(450, 153, 24, 1, brass); }
  for (const x of [452, 470]) R(x, 151, 1, 1, '#ffe6a8');
  for (const [x, c, light] of [[449, '#a73524', '#dd5c33'], [475, '#365589', '#5387ba']]) {
    R(x - 5, 156, 11, 12, dark); R(x - 3, 154, 7, 16, dark);
    R(x - 4, 156, 9, 12, c); R(x - 3, 155, 7, 14, c); R(x - 4, 157, 2, 10, light);
    R(x - 3, 155, 7, 1, brass); R(x - 3, 168, 7, 1, '#c48b34');
    if (level >= 3) for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
      R(x - 3 + i, 162 + d * (4 - i), 1, 2, brass); R(x + 3 - i, 162 + d * (4 - i), 1, 2, brass);
    }
    R(x - 2, 160, 5, 5, '#56351a'); R(x - 1, 160, 3, 4, brass); R(x - 1, 161, 2, 1, '#fff1af');
  }
}

function trainingStand(R, level) {
  const stone = level === 4, trim = stone ? '#e7b355' : '#ba8a50';
  R(418, 143, 22, 6, '#4d301e'); R(418, 144, 22, 4, stone ? '#bca784' : '#87572e');
  for (let x = 420; x < 440; x += 6) { R(x, 144, 1, 4, stone ? '#877254' : '#5e4426'); R(x + 1, 145, 1, 1, '#ddbd82'); }
  R(417, 142, 24, 2, stone ? '#eee4bf' : '#c19356');
  // The stool folds on two crossed legs and a bronze pin.
  for (let j = 0; j < 6; j++) { R(421 + j, 137 + j, 2, 1, '#663d26'); R(426 - j, 137 + j, 2, 1, '#916039'); }
  R(424, 139, 1, 1, '#ffd779'); R(419, 135, 11, 2, '#532d1a'); R(420, 134, 9, 2, level >= 3 ? '#a73524' : '#ab7139');
  R(420, 134, 9, 1, trim);
  R(435, 128, 3, 14, '#57341c'); R(435, 129, 1, 12, '#976437');
  R(429, 119, 15, 14, '#442917'); R(430, 120, 13, 12, trim); R(431, 121, 11, 10, '#353337');
  for (let q = 0; q < Math.min(4, 1 + level); q++) R(433 + q * 2, 123, 1, 4, '#e8e2d2');
  if (level === 4) for (let j = 0; j < 4; j++) R(432 + j * 2, 126 - j, 3, 1, '#fcd673');
  R(432, 129, 7, 1, '#e8e2d2'); R(437, 131, 4, 1, '#fff5dc');
}

// The stones lie with the log that is lifted by its middle. After the last improvement it has iron collars.
function trainingWeights(R, level) {
  for (const [x, h] of [[107, 7], [116, 9]]) {
    R(x, 188 - h, 8, h - 3, '#625241'); R(x + 1, 186 - h, 6, h - 2, '#988673');
    R(x + 2, 185 - h, 4, 2, '#c1ad88'); R(x + 1, 188 - h, 2, h - 5, '#b5a282'); R(x + 6, 189 - h, 1, 3, '#79634c');
  }
  R(125, 178, 17, 7, '#4b2d19'); R(126, 178, 15, 5, '#926035'); R(126, 178, 15, 1, '#c28a50');
  R(125, 179, 3, 5, '#c79355'); R(126, 180, 1, 3, '#946634');
  for (const x of [128, 137]) {
    R(x, 178, 2, 7, '#593b27'); R(x, 179, 1, 4, '#e3c281');
    if (level === 4) { R(x, 176, 3, 9, '#4b4140'); R(x, 177, 2, 6, '#83838a'); R(x, 177, 2, 1, '#d3cebc'); }
  }
}

// The ladle rests against the rim. A little reflected sky runs along the water until it ices over.
function trainingTrough(R, T, level, snow) {
  const stone = level >= 3, rim = stone ? '#e5d5ad' : '#bc8c56';
  R(169, 163, 3, 4, '#553721'); R(186, 163, 3, 4, '#553721');
  R(167, 156, 24, 8, '#493424'); R(168, 156, 22, 7, stone ? '#ad9a7e' : '#875633');
  R(167, 156, 24, 1, rim); R(167, 161, 24, 1, rim);
  for (const x of [170, 186]) { R(x, 161, 2, 4, stone ? '#796957' : '#42373a'); R(x, 161, 1, 2, '#b6a078'); }
  R(169, 157, 20, 4, snow ? '#c6d9e6' : '#396884'); R(169, 159, 20, 2, snow ? '#eef4f6' : '#579ec0');
  if (!snow) {
    const x = Math.round(177 + 6 * Math.sin(T * 2.2));
    R(x, 158, 4, 1, '#a6e2ed'); R(357 - x, 160, 2, 1, '#d3eeee');
  }
  R(190, 151, 2, 11, '#5e391f'); R(190, 151, 1, 8, '#c28a50');
  R(188, 150, 5, 3, '#674929'); R(188, 150, 5, 1, '#ddba73'); R(189, 151, 3, 1, '#89c2d0');
}

// The cup, the lifting stone and the teacher's rod are drawn by the hand that
// holds them. Even a man who has put down his arms keeps his own face and kit.
function yardCup(P, A, x, y) {
  P(x - 2, y - 3, 5, 4, '#914326'); P(x - 3, y - 3, 7, 1, '#f5b467');
  A(x - 2, y - 3, 5, 1, '#8cd0e4'); A(x - 2, y - 2, 1, 2, '#ea9552');
  P(x + 3, y - 2, 1, 2, '#c8753a'); P(x + 2, y, 1, 1, '#c8753a');
}

function yardWeight(P, A, x, y) {
  P(x - 4, y, 9, 1, '#cf9950');
  for (const dx of [-5, 2]) {
    P(x + dx, y - 3, 3, 7, '#706254'); A(x + dx, y - 3, 2, 6, '#ac9882');
    A(x + dx, y - 3, 2, 1, '#ebd7ad'); A(x + dx, y, 3, 1, '#594d43');
  }
}

function yardRod(P, A, x, y) {
  for (let i = -1; i <= 6; i++) P(x + i * 2, y - i, 2, 1, '#e9b35e');
  P(x + 11, y - 6, 3, 2, '#ac3925'); A(x + 11, y - 6, 2, 1, '#ffc974');
}

function yardUnarmed(sp, T) {
  const p = sp.pose = sprPose(sp), task = sp.task, t = T + sp.g.id;
  sp.unarmed = sp.noHelm = true;
  const swing = sp.moving ? -Math.cos(sp.ph) : Math.sin(t * 1.5) * 0.09, run = task === 'run';
  Object.assign(p, { a1: 108 + swing * 38, a2: (run ? -34 : 54) + swing * 43, b1: 75 - swing * 38, b2: (run ? -34 : 54) - swing * 43, r1: 6, r2: 5, q1: 6, q2: 5 });
  if (task === 'press') {
    // Bend the knees under the stone, drive up and hold it, then let it down slowly.
    const u = (t % 2.8) / 2.8, k = poseEase((u - 0.14) / 0.28) * poseEase((1 - u) / 0.4);
    Object.assign(p, { py: 3.5 - 3 * k, lean: 1.8 - 2 * k, ffx: 2, bfx: -2, a1: 68 - 92 * k, a2: 40 - 111 * k, r1: 6.5, r2: 6.5, b1: 65 - 90 * k, b2: 58 - 128 * k });
    sp.handItem = yardWeight;
  } else if (task === 'drink') {
    const sip = poseEase(0.65 + 0.75 * Math.sin(t * 2.2));
    Object.assign(p, { a1: 62 - 43 * sip, a2: 24 - 99 * sip, r1: 6.5, r2: 5.5, ht: -sip, hy: -0.5 * sip });
    sp.handItem = yardCup;
  } else if (task === 'nap') {
    sp.asleep = true;
    Object.assign(p, { py: 10, lean: 2, ht: 1.5, hy: 1.5, ffx: 8, bfx: 6, a1: 74, a2: 30, b1: 55, b2: 55 });
  } else if (task === 'teach') {
    const point = poseEase(0.45 + Math.sin(t * 2.8));
    Object.assign(p, { a1: 75 - 45 * point, a2: 14 - 47 * point, lean: 1 + point });
    sp.handItem = yardRod;
  } else if (task === 'watch') {
    Object.assign(p, { a1: -16, a2: -85, r2: 7, lean: 1.2 });
  } else if (task === 'chat' && sp.speaking) {
    const tell = Math.sin(t * 8);
    Object.assign(p, { a1: 65, a2: -40 + 24 * tell, ht: 0.6 * tell });
  }
}

// A small sign of the work beside his name. The chosen man has first claim on
// the room, even when everyone else's name has been put away.
const YARD_WORK = {
  str:   ['       ', ' #   # ', '##   ##', '#######', '##   ##', ' #   # '],
  skl:   ['  ###  ', ' #   # ', '#     #', '#  #  #', '#     #', ' #   # ', '  ###  '],
  agi:   [' #  #  ', '  #  # ', '#  #  #', '  #  # ', ' #  #  '],
  spar:  ['#     #', '##   ##', '  # #  ', '   #   ', '# # # #', ' #   # ', '# # # #'],
  teach: ['     ##', '    ## ', '   ##  ', '  ##   ', ' ##    ', ' #     ', '###    '],
  rest:  ['  ###  ', ' ###   ', '###    ', '###    ', '###   #', ' ##### ', '  ###  '],
  hurt:  ['  ###  ', '  ###  ', '#######', '#######', '#######', '  ###  ', '  ###  ']
};
function yardNames(ctx, R, men, signs, sel, show) {
  const order = men.filter(sp => show || sp.g.id === sel).sort((a, b) => (b.g.id === sel) - (a.g.id === sel));
  const taken = signs.map(q => ({ x: q.x, y: q.y - 3, half: provTextW(q.text) / 2 + 6 }));
  for (const sp of order) {
    const g = sp.g, chosen = g.id === sel, tw = provTextW(g.name), half = Math.ceil(tw / 2) + (chosen ? 9 : 3);
    const x = clamp(Math.round(sp.x), half + 2, YARD.W - half - 2), foot = Math.round(sp.y);
    const above = foot - (sp.task === 'chat' ? 59 : sp.falling ? 42 : sp.unarmed ? 49 : 53), below = foot + 8;
    const free = y => y <= YARD.H - 6 && !taken.some(a => Math.abs(a.x - x) < a.half + half + 2 && Math.abs(a.y - y) < 13)
      && !men.some(m => m !== sp && Math.abs(m.x - x) < half + 7 && m.y >= y - 5 && m.y - 43 <= y + 5);
    const y = (chosen ? [above, above - 13, below] : [below, above]).find(free) || (chosen ? above : 0);
    if (!y) continue;
    const box = { x, y, half };
    taken.push(box);
    yardHits.find(h => h.fighter === g.id).nameBox = box;
    const l = x - half, w = half * 2;
    R(l, y - 4, w, 9, chosen ? '#381d12' : 'rgba(29,17,11,.86)');
    if (chosen) {
      const gold = '#ffc353', cx = clamp(Math.round(sp.x), l + 3, l + w - 4), d = y < foot ? 1 : -1;
      R(l, y - 5, w, 1, '#ffe098'); R(l, y + 5, w, 1, '#cb8536');
      for (const u of [l - 1, l + w]) R(u, y - 4, 1, 9, gold);
      for (let i = 0; i < 3; i++) R(cx - 2 + i, y + (6 + i) * d, 5 - i * 2, 1, gold);
      const mark = g.injury > 0 ? YARD_WORK.hurt : YARD_WORK[g.activity] || YARD_WORK.rest;
      mark.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') R(l + 2 + i, y - (mark.length >> 1) + j, 1, 1, gold); });
      R(l + 10, y - 3, 1, 7, '#a86932');
    }
    provText(ctx, g.name, l + (chosen ? 14 : 3), y - 2, chosen ? '#ffe9a0' : '#f2e6cc');
  }
}

// The rope dips between the pegs. The tunics hang by their shoulders, the blankets folded over the line.
function yardWash(ctx, R, T, x, w, wx, dry) {
  const y = YARD.GY - 43, sag = i => Math.round(2 * Math.sin(Math.PI * i / w));
  for (let i = 3; i < w - 3;) {
    const start = i, drop = sag(i++);
    while (i < w - 3 && sag(i) === drop) i++;
    R(x + start, y + drop, i - start, 1, '#835831');
  }
  for (const i of [3, w - 4]) { R(x + i, y - 1, 2, 3, '#503023'); R(x + i, y - 1, 1, 1, '#d09b53'); }
  if (!dry) return;
  const pieces = Math.floor((w - 9) / 14), step = (w - 9) / pieces;
  for (let i = 0; i < pieces; i++) {
    const at = Math.round(4 + step * (i + 0.5)), cx = x + at, top = y + sag(at), shirt = !(i % 3);
    const col = ['#e8dfbd', '#b85035', '#6994b0', '#f4e8cd', '#cc9949'][i % 5], stripe = shirt ? '#9f3b2c' : '#ffe4ae';
    const sw = sceneSwing(T, cx, wx.gust, shirt ? 0.85 : 0.6), h = shirt ? 8 : 6 + i % 2;
    const cloth = (dx, dy, b, a, c) => sceneCloth(ctx, cx + dx, top + dy, b, a, c, sw, top);
    if (shirt) { cloth(-5, 1, 10, 3, col); cloth(-5, 3, 10, 1, stripe); }
    cloth(-3, 0, 6, h, col); cloth(-3, 1, 1, h - 1, shade(col, 0.72)); cloth(1, 0, 1, h, shade(col, 1.12));
    cloth(-3, h - 2, 6, 1, stripe);
    if (shirt) { cloth(-1, 0, 2, 1, '#69452d'); cloth(0, 1, 1, 2, stripe); }
    else cloth(-3, 1, 6, 1, stripe);
    for (const dx of [-3, 2]) { R(cx + dx, top - 1, 1, 3, '#714825'); R(cx + dx, top - 1, 1, 1, '#edc483'); }
  }
}

// The pot hangs from the back of the tripod so the cook can reach in from the left.
function yardHearth(ctx, R, T, wx, dark, fires) {
  R(104, 160, 23, 3, 'rgba(48,20,12,.22)');
  for (const x of [106, 110, 114]) {
    R(x, 158, 4, 3, '#4d2a1b'); R(x + 1, 158, 2, 2, '#bd4723'); R(x + 1, 159, 1, 1, '#ffb242');
    R(x - 1, 160, 4, 2, '#665145'); R(x, 160, 2, 1, '#c28a5e');
  }
  sceneFlame(ctx, T, 112, 159, 5, null, wx);
  if (dark) fires.push([112, 158, 14]);
  for (let i = 0; i < 6; i++) for (const d of [-1, 1]) {
    const x = 112 + (i + 1) * d;
    R(x - 1, 144 + i * 3, 2, 3, '#39231c'); R(x, 144 + i * 3, 1, 3, '#99603a');
  }
  R(110, 143, 4, 2, '#513927'); R(110, 144, 4, 1, '#d29748'); R(111, 145, 1, 5, '#423330');
  R(107, 151, 10, 5, '#2b2426'); R(108, 156, 8, 1, '#84351d'); R(109, 156, 5, 1, '#e1682a');
  R(108, 152, 7, 3, '#544349'); R(109, 152, 2, 2, '#968486'); R(106, 149, 12, 3, '#352e33');
  R(106, 150, 12, 1, '#958285'); R(108, 149, 8, 1, '#cc6a28');
  for (let i = 0; i < 3; i++) R(109 + i * 3, 149 - (Math.sin(7 * T + 2 * i) > 0.65 ? 1 : 0), 1, 1, i === 1 ? '#a6bb47' : '#ffcf78');
  // An oil jar with two handles and a painted band.
  R(120, 154, 8, 4, '#6e3625'); R(121, 153, 6, 8, '#af502c'); R(122, 161, 4, 1, '#643128'); R(122, 150, 4, 4, '#a54c2c');
  R(121, 150, 6, 1, '#f4ae60'); R(121, 157, 6, 1, '#f0c477'); R(122, 154, 1, 3, '#ed9456'); R(125, 154, 2, 3, '#7d341f');
}

function yardBrazier(ctx, R, T, wx, lit, fires) {
  R(130, 150, 12, 2, 'rgba(0,0,0,.2)');
  for (const x of [132, 138]) { R(x, 140, 2, 11, '#3e2821'); R(x, 143, 1, 6, '#be7c41'); R(x - 1, 149, 4, 2, '#68402a'); }
  R(133, 145, 6, 1, '#57301e'); R(132, 138, 8, 6, '#583223'); R(131, 139, 10, 3, '#8d4726');
  for (const x of [132, 135, 138]) R(x, 140, 1, 2, lit ? '#ffc04b' : '#322421');
  R(130, 137, 12, 2, '#39231e'); R(130, 138, 12, 1, '#d1934b'); R(132, 136, 8, 2, lit ? '#da5324' : '#392829');
  if (lit) { sceneFlame(ctx, T, 136, 137, 10, null, wx); fires.push([136, 134, 24]); }
}

// The master's mantle is fastened at one shoulder. His hand goes out to the man whose record is open.
function yardMaster(who, x, y, d, moving, walk, kick) {
  const o = { tunic: '#f1ead8', hair: '#4a3320', moving, walk, item: 'lanista', stripe: '#7a2a8a', cloak: '#702357', laurel: true, kick };
  if (!moving && kick === undefined) {
    const dx = who && (who.x - x) * d - 9, dy = who && who.y - y - 4, scale = who && 9 / Math.max(9, Math.hypot(dx, dy));
    o.hand = who ? [2 + Math.round(dx * scale), -26 + Math.round(dy * scale)] : [1, -19];
    if (who) o.face = dy < -7 ? 'up' : 'down';
  }
  const fold = moving && Math.sin(walk) < 0 ? 2 : 1;
  o.on = (P, A) => {
    P(-5 - fold, -23, 2 + fold, 11, '#702357'); A(-5 - fold, -14, 2 + fold, 1, '#eca741');
    A(-4, -12, 8, 1, '#893260'); A(-4, -11, 8, 1, '#d9a344');
    P(-1, -27, 3, 3, '#b6761d'); A(0, -27, 1, 2, '#fff3a1'); A(-1, -26, 3, 1, '#f9c859');
  };
  return o;
}

// A message tied up with the seal of the house that sent it.
function yardLetter(P, A) {
  P(5, -24, 4, 9, '#eedaa9'); A(5, -24, 1, 9, '#bc8847'); A(5, -20, 4, 1, '#9e3121');
  P(7, -21, 3, 3, '#b82e24'); A(8, -21, 1, 2, '#ff9760');
}

// The porter raises his lamp to look at whoever comes in after dark.
function yardLamp(T, high) {
  const y = high ? -28 : -21;
  return { hand: [7, y], on: (P, A) => {
    P(8, y + 1, 1, 4, '#72452a'); P(5, y + 4, 7, 8, '#8d5324'); A(6, y + 5, 5, 6, '#ff9725');
    A(7, y + 6, 3, 5, '#ffcb47'); A(8, y + (Math.sin(T * 9) > 0 ? 6 : 7), 1, 4, '#fffbd6');
    P(4, y + 4, 9, 1, '#44251c'); A(6, y + 4, 6, 1, '#db9637');
  } };
}

// The cook draws his ladle round the rim, then lifts a spoonful to see how it is coming along.
function yardLadle(T) {
  const p = T * 2.4, lift = Math.round(9 * clamp((Math.cos(p * 0.5) - 0.6) * 2.5, 0, 1));
  const x = 11 + Math.round(2 * Math.sin(p)) - Math.round(lift / 3), y = -15 - lift;
  return { hand: [6 + Math.round(Math.sin(p)), -21 - Math.round(lift * 0.65)], face: 'down', held: { to: [x, y], c: '#8c5328' },
    on: (P, A) => {
      P(x - 1, y - 1, 4, 2, '#694037'); A(x - 1, y - 1, 4, 1, '#da9142'); A(x, y - 1, 1, 1, '#ffe193');
    } };
}

// The water carrier tips his pail over the trough and shakes the last drops off its lip.
function yardPail(T) {
  const p = T % 3, tip = p < 2, y = tip ? -23 : -20;
  return { hand: [6, y], face: 'down', on: (P, A) => {
    for (let i = 0; i < 6; i++) {
      const x = 7 + i, top = y + (tip ? i >> 1 : 0);
      P(x, top, 1, 6, i < 2 ? '#81512c' : '#b5783d'); A(x, top + 4, 1, 1, '#4b3730'); A(x, top, 1, 1, tip ? '#86c4df' : '#4b3730');
    }
    if (tip) {
      P(13, y + 2, 1, 2, '#addbec');
      const bottom = y + 4 + Math.round(6 * Math.min(1, p * 4)), top = y + 4 + Math.round(6 * Math.max(0, (p - 1.6) * 2.5));
      for (let j = top; j < bottom; j++) A(13 + (j > -18 ? 1 : 0), j, 1, 1, (j + Math.floor(T * 15)) % 3 ? 'rgba(117,193,222,.88)' : 'rgba(223,250,255,.9)');
    }
  } };
}

function yardSweep(T) {
  const reach = Math.round(3 * Math.sin(T * 4)), x = 7 + reach;
  return { hand: [4 + Math.round(reach / 2), -21], face: 'down', held: { to: [x, -4], c: '#835028' },
    on: (P, A) => {
      P(x - 2, -5, 5, 4, '#d09d46'); P(x - 3, -2, 7, 2, '#cca151'); A(x - 2, -5, 5, 1, '#9a3b21');
      for (let i = -2; i <= 2; i += 2) A(x + i, -3, 1, 3, '#976533');
    } };
}

function drawYard(cv, T, plain) {
  YARD.S = cv.width / 590;                    // whatever whole number of canvas pixels to the unit the screen calls for (see fitScenes in main.js)
  const main = cv.getContext('2d'), GY = YARD.GY, F = G.fac, t = tier();
  sceneBodies = [];
  let ctx = main;                           // drawing switches to the scene layer once the sky is done
  ctx.setTransform(YARD.S, 0, 0, YARD.S, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // names and signs are drawn last, after the light of the hour has been laid over the scene
  const late = [];
  // (Every word in the picture is in the letters the map of the province is written in: see LETTER, in province.js.)
  const menu = typeof titleOn === 'function' && titleOn(), bare = plain || menu || (typeof cineOn === 'function' && cineOn());      // shown in the opening (intro.js) or behind the main menu (main.js): the picture alone, with no names or signs written over it
  const showLabels = typeof ui !== 'undefined' && ui.yardLabels;
  const label = (x, y, text) => !bare && late.push(() => {
    // a name over a man's head stands on bare sand or a wall: a dark edge all round it, so it reads on either
    const lx = Math.round(x - provTextW(text) / 2), ly = Math.round(y) - 5;
    for (const [ox, oy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) provText(ctx, text, lx + ox, ly + oy, '#0c0704');
    provText(ctx, text, lx, ly, '#f2e6cc');
  });
  // Building names are optional. The notice of games or a festival stays at the gate.
  // (They are set down together, when the rest is done, so that two that would lie one over the other can be moved
  // apart first: see signsApart.)
  const signs = [], sign = (x, y, text, notice) => { if (bare || (!showLabels && !notice)) return; if (!signs.length) late.push(() => { signsApart(signs); for (const q of signs) sceneSign(ctx, q.x, q.y, q.text, false); }); signs.push({ x, y, text }); };
  // A clear dusk behind the main menu. Only the light holds still, so the fires, the men and the town clock go on.
  const sky = yardSky(T, menu ? 0.694 : null), lights = [], fires = [], perches = [], cats = [];
  const wx = yardWeather(menu ? 0 : T);
  const sunset = menu && sky.sun && !yardForce;
  const birdNight = sunset ? 0 : sky.night;      // the sun never sets behind the main menu, so the birds stay out
  if (sunset) {
    sky.sun = [351, 54]; sky.sunCol = '#ffda87'; sky.up = 0.33;
    sky.bands = ['#312855', '#925074', '#fba657']; sky.tint = '#9890bb';
  }
  if (typeof shadeMood === 'function') shadeMood(sky.night, wx.over, wx.rain, wx.white, sceneSeason(), false);      // (the hour and the weather of the picture, for the graphics card: shade.js)
  sceneCold = sceneSeason() === 3;      // (winter: everybody in the yard breathes a cloud: see sceneBreath)
  // Snow lying (wx.white: how much of it, 0 to 1). It lies on whatever has a top to hold it: snowOn lays it along one,
  // so many lines deep and whole (solid), and then ragged below that, deeper in some places than others (ragged).
  const snowK = Math.min(1, (wx.white || 0) * 1.5);
  sceneFoot = footOf(wx, snowK);      // (and what their feet raise as they walk)
  const snowOn = (x, y, w, solid, ragged) => {
    if (!(snowK > 0.03)) return;
    const was = ctx.globalAlpha; ctx.globalAlpha = was * snowK; x = Math.round(x); y = Math.round(y); w = Math.round(w);
    for (let q = 0; q < solid; q++) R(x, y + q, w, 1, q === 0 ? '#ffffff' : '#eef2f7');
    for (let xx = x; xx < x + w; xx++) { const d = Math.floor(wildHash(xx, y, 1620) * (ragged + 1)); if (d) R(xx, y + solid, 1, d, d > 1 ? '#e2e9f2' : '#eef2f7'); }
    if (solid > 1) for (let xx = x + 2; xx < x + w - 2; xx += 5) if (wildHash(xx, y, 1621) > 0.5) R(xx, y + solid - 1, 2, 1, '#d6dfeb');      // a little shade in it, so that it is not one flat white
    ctx.globalAlpha = was;
  };
  skyDull(sky, wx);                             // cloud takes the colour out of the sky and the light off the yard
  const OUT = '#2a1c14', SHADOW = 'rgba(0,0,0,.3)';
  const pips = (n, max) => '●'.repeat(n) + '○'.repeat(max - n);
  const smoke = (x, y, n, col) => {            // puffs drifting up and to the right
    for (let i = 0; i < n; i++) {
      const p = (T * 0.25 + i / n) % 1;
      ctx.globalAlpha = 0.55 * (1 - p);
      R(x + p * (10 + wx.gust * 34 + wx.rain * 8) + Math.sin(p * 6 + i) * 2, y - p * (34 - wx.gust * 12), 3 + Math.round(p * 4), 3 + Math.round(p * 3), col);
    }
    ctx.globalAlpha = 1;
  };
  yardHits = [];
  const hit = (x0, y0, x1, y1, o) => yardHits.push(Object.assign({ x0, y0, x1, y1 }, o));

  // ---- sky, hills, sun ----
  sceneSkyDraw(ctx, T, sky, wx, 76);
  if (sunset) titleAfterglow(R, T, sky.sun);
  if (sky.night < 0.3 && wx.rain < 0.2) {        // now and then a skein of birds crosses the sky
    const q = (T % 48) / 10;
    if (q < 1) for (let i = 0; i < 5; i++) {
      const bx = -20 + q * 640 - Math.abs(i - 2) * 7, by = 20 + Math.sin(q * 5) * 6 + (i - 2) * 4;
      skyBird(ctx, Math.round(bx), Math.round(by), T * 19 + i * 1.7, 1, false);
    }
  }

  // Everything under the sky is drawn on its own layer, so the light of the hour can be laid over
  // exactly what is there (roofs and chimneys included) without staining the sky behind it.
  if (!yardLayer || yardLayer.width !== cv.width) {
    yardLayer = document.createElement('canvas'); yardMask = document.createElement('canvas');
    yardLayer.width = yardMask.width = cv.width; yardLayer.height = yardMask.height = cv.height;
  }
  ctx = yardLayer.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(YARD.S, 0, 0, YARD.S, 0, 0); ctx.imageSmoothingEnabled = false;
  sceneHills(ctx, 75, sky, 3, 1, T);
  if (menu) yardStill(ctx, titleAqueduct, 58, 44, 180, 32);
  else yardStill(ctx, yardRidge, 54, 30, 175, 48);
  if (snowK > 0.03) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(240,245,251,' + (0.5 * snowK).toFixed(3) + ')'; ctx.fillRect(0, 0, 590, 80); ctx.globalCompositeOperation = 'source-over'; }      // snow on the hills and what stands on them
  if (!menu && sky.night > 0.15) {
    ctx.globalAlpha = sky.night;
    for (const [x, y] of [[99, 61], [109, 66], [160, 64], [185, 67]]) R(x, y, 2, 2, '#ffd285');
    ctx.globalAlpha = 1;
  }
  for (const [cx, ch] of [[36, 30], [164, 24], [232, 34], [306, 26], [444, 32], [462, 22], [488, 28]]) {      // cypresses beyond the wall
    R(cx, 78 - ch + 4, 2, ch, '#3a2a1c');
    for (let q = 0; q < ch; q++) { const w = Math.round(Math.sin(q / ch * Math.PI) * 4) + 1; R(cx + 1 - w, 76 - q, w * 2, 1, q % 3 ? '#35543a' : '#416446'); if (w > 1) { R(cx + 1 - w, 76 - q, 1, 1, '#527a56'); R(cx + w, 76 - q, 1, 1, '#294430'); } }
    if (snowK > 0.03) { ctx.globalAlpha = snowK; for (let q = Math.floor(ch * 0.35); q < ch - 1; q += 3) { const w = Math.round(Math.sin(q / ch * Math.PI) * 4) + 1; R(cx + 1 - w, 76 - q, Math.max(1, w), 1, '#f4f7fb'); } R(cx, 76 - ch + 1, 2, 1, '#ffffff'); ctx.globalAlpha = 1; }      // snow on the boughs of the weather side, and on its tip
  }
  for (const [rx, rw, rh] of [[520, 26, 12], [548, 30, 16], [500, 18, 9]]) {       // the town's roofs, off toward the arena
    R(rx, 76 - rh, rw, rh, '#d8c9a2'); R(rx - 2, 76 - rh - 4, rw + 4, 4, '#b5522e'); R(rx - 2, 76 - rh - 4, rw + 4, 1, '#cf6a40'); R(rx + 4, 76 - rh + 3, 3, 4, '#5a4334');
    for (let q = 2; q < rw + 2; q += 4) { R(rx - 2 + q, 76 - rh - 4, 1, 4, '#963f22'); R(rx - 1 + q, 76 - rh - 4, 1, 2, '#d87650'); } R(rx + rw - 5, 76 - rh + 2, 3, 3, '#5a4334'); R(rx - 2, 76 - rh, rw + 4, 1, 'rgba(0,0,0,.22)');
    snowOn(rx - 2, 76 - rh - 5, rw + 4, 2, 2);
  }
  smoke(538, 56, 2, '#cfcbc3'); smoke(566, 52, 2, '#cfcbc3');      // somebody's dinner, over in the town

  // ---- what stands behind the wall and shows over it: a great tree leaning in, green, then rusty, then bare; the watch
  // platform on its posts, under a roof of straw, with a torch on it after dark; and the guard of the wall, who walks
  // the length of it by day (his head and his spear are seen over the top) and keeps the platform by night and in the wet ----
  { yardStill(ctx, yardTree, 236, 22, 67, 56, sceneSeason());
    if (sceneCold) { snowOn(262, 49, 7, 1, 0); snowOn(271, 46, 9, 1, 0); snowOn(264, 33, 6, 1, 0); snowOn(254, 42, 5, 1, 0); }
    yardStill(ctx, yardWatch, 381, 11, 34, 67);
    for (let i = 0; i < 6; i++) snowOn(390 - i * 2, 10 + i * 2, i ? 3 : 16, 1, 1);
    for (let i = 1; i < 6; i++) snowOn(403 + i * 2, 10 + i * 2, 3, 1, 1);
    const on = sky.night > 0.5 || wx.rain > 0.3 || wx.snow > 0.3, ph = (T * 0.035) % 2, gx = on ? 398 : Math.round(178 + (ph < 1 ? ph : 2 - ph) * 190);
    yardSentry(ctx, gx, on || ph >= 1 ? -1 : 1, T * 3.5, on);
    R(409, 48, 2, 10, '#4c3224'); R(407, 48, 6, 2, '#4d3930'); R(408, 50, 4, 1, '#b88646');
    if (sky.night > 0.25) { sceneFlame(ctx, T, 410, 48, 6, null, wx); fires.push([410, 48, 13]); } }

  // ---- outer wall: grows grander with fame ----
  yardStill(ctx, yardWall, 0, 67, 590, 61, t);
  const sunOn = sky.sun && sky.night < 0.3 && wx.over < 0.6;
  if (!t) {
    for (let x = 0; x < 590; x += 8) {
      const y = stakeTop(x);
      if (sunOn) { R(x + 3, y, 2, 1, 'rgba(255,240,200,.5)'); R(x + (sceneSun > 0 ? 2 : 6), y + 2, 1, 3, 'rgba(255,240,200,.3)'); }
      snowOn(x + 3, y - 1, 3, 1, 1); snowOn(x + 7, y + 3, 2, 1, 0);
    }
  } else {
    if (sunOn) R(0, 74, 590, 1, 'rgba(255,244,214,.4)');
    if (t >= 2) for (let x = 0; x < 590; x += 14) { snowOn(x - 1, 67, 10, 1, 1); snowOn(x + 9, 73, 4, 1, 0); }
    else snowOn(0, 73, 590, 1, 1);
  }
  for (let i = 0; i < 9; i++) {                 // ivy come over the top of the wall and down it, wherever it has been let grow
    const ix = 20 + ((i * 163) % 550), drop = 10 + (i * 7) % 22;
    for (let q = 0; q < drop; q++) { const sp = Math.max(1, Math.round((1 - q / drop) * (5 + i % 3))), ox = Math.round(Math.sin(q * 0.9 + i) * 2); R(ix + ox - sp, 74 + q, sp * 2, 1, (q + i) % 3 ? '#3f6a34' : '#4f7f3f'); if ((q + i) % 4 === 0) R(ix + ox - sp + 1, 74 + q, 1, 1, '#6f9a4a'); }
  }
  R(0, 76, 590, GY - 76, 'rgba(24,14,8,.3)');      // the wall falls into shade so what stands before it shows

  // ---- generic building pieces ----
  const casts = [], doors = [];
  const walls = (x, w, h, c) => {
    const y = GY - h, d = shade(c, 0.78); casts.push([x, w, h]);
    R(x + w + 1, y + 6, 6 + Math.round(sky.shadow.len / 3), h - 6, SHADOW);                    // shadow thrown on the wall behind, longer as the sun gets low
    R(x - 1, y - 1, w + 2, h + 1, OUT);                       // outline
    R(x, y, w, h, c);
    for (let q = 0, n = Math.floor(w * h / 240); q < n; q++) {      // the plaster: patched here, faded there
      const px = x + 3 + Math.floor(wildHash(x, q, 1500) * Math.max(1, w - 14)), py = y + 7 + Math.floor(wildHash(q, x, 1501) * Math.max(1, h - 18)), pw = 4 + Math.floor(wildHash(x + q, 3, 1502) * 9), pc = q % 2 ? shade(c, 0.94) : shade(c, 1.06);
      R(px, py, pw, 2 + (q % 3), pc); R(px + 1, py + 2 + (q % 3), Math.max(1, pw - 2), 1, pc);
    }
    R(x, y, 2, h, d); R(x + w - 2, y, 2, h, d);
    for (let yy = y + 7; yy < GY - 2; yy += 7) R(x + 2, yy, w - 4, 1, shade(c, 0.9));
    R(x, y, w, 2, 'rgba(30,18,8,.28)'); R(x, y + 2, w, 2, 'rgba(30,18,8,.14)'); R(x, y + 4, w, 2, 'rgba(30,18,8,.06)');      // the shade under the eaves
    for (let q = 0; q < 1 + Math.floor(w / 60); q++) {              // a crack running down from the roof line
      let cx2 = x + 6 + Math.floor(wildHash(x, q, 1503) * Math.max(1, w - 12)); const cy2 = y + 6 + Math.floor(wildHash(q, x, 1504) * h * 0.3);
      for (let i2 = 0; i2 < 7; i2++) { R(cx2, cy2 + i2, 1, 1, shade(c, 0.72)); if (wildHash(cx2, i2, 1505) > 0.5) cx2 += wildHash(i2, cx2, 1506) > 0.5 ? 1 : -1; }
    }
    R(x, GY - 7, w, 4, 'rgba(60,40,20,.10)'); for (let q = 0; q < w; q += 3) if (wildHash(x + q, 7, 1507) > 0.55) R(x + q, GY - 8 - Math.floor(wildHash(q, x, 1508) * 3), 2, 1, 'rgba(60,40,20,.14)');      // damp and dirt thrown up at the foot
    if (sky.sun && sky.night < 0.3 && sceneLow > 0.25 && wx.over < 0.6) { const a = (sceneLow - 0.25) * 0.36;      // a low sun, warm on the plaster and bright down the corner that faces it
      R(x + 2, y + 6, w - 4, h - 9, `rgba(255,200,120,${(a * 0.4).toFixed(3)})`); R(sceneSun > 0 ? x : x + w - 2, y + 1, 2, h - 4, `rgba(255,232,180,${a.toFixed(3)})`); }
    R(x, GY - 3, w, 3, d);
    return y;
  };
  const roof = (x, y, w, kind) => {
    if (kind === 'thatch') R(x - 4, y - 10, w + 8, 12, OUT); else if (kind === 'tile') R(x - 5, y - 13, w + 10, 15, OUT); else R(x - 3, y - 4, w + 6, 6, OUT);
    if (kind === 'thatch') { R(x - 3, y - 6, w + 6, 7, '#9a7a42'); R(x - 1, y - 9, w + 2, 3, '#b8964e'); for (let xx = x - 2; xx < x + w + 3; xx += 5) R(xx, y - 6, 1, 7, '#7a5e30');
      for (let xx = x - 3; xx < x + w + 3; xx += 2) { const q = wildHash(xx, y, 1510); R(xx, y - 8 + Math.floor(q * 7), 1, 2, q > 0.5 ? '#c8a85a' : '#86662f'); if (q > 0.35) R(xx, y + 1, 1, 1 + (q > 0.75 ? 1 : 0), '#9a7a42'); } R(x - 3, y + 1, w + 6, 1, 'rgba(0,0,0,.18)'); }      // straw, its eave ragged
    else if (kind === 'tile') { R(x - 4, y - 5, w + 8, 6, '#a8452e'); R(x - 1, y - 9, w + 2, 4, '#b8553a'); R(x + 5, y - 12, w - 10, 3, '#c9684a');
      for (let xx = x - 3; xx < x + w + 4; xx += 4) { R(xx, y - 5, 1, 6, '#7e3220'); R(xx + 1, y - 5, 1, 6, '#c0603f'); R(xx + 1, y + 1, 2, 1, '#c9684a'); }      // the ridges of the tiles catching the light, and their rounded ends at the eave
      for (let xx = x + 1; xx < x + w; xx += 4) { R(xx, y - 9, 1, 4, '#963c28'); R(xx + 1, y - 9, 1, 4, '#c96a4c'); } R(x + 5, y - 13, w - 10, 1, '#de8060'); R(x - 4, y + 2, w + 8, 1, 'rgba(0,0,0,.22)');
      for (let q = 0; q < 1 + Math.floor(w / 50); q++) R(x + 2 + Math.floor(wildHash(x, q, 1511) * (w - 8)), y - 3 - Math.floor(wildHash(q, x, 1512) * 5), 3, 1, '#6f8a4a'); }      // moss in a joint or two
    else { R(x - 2, y - 3, w + 4, 4, '#8a6a4a'); R(x - 2, y - 3, w + 4, 1, '#a8855e'); }
    // and snow lying on it: the whole of the top, and thinner down the slope to the eave, which is left showing
    if (kind === 'thatch') { snowOn(x - 1, y - 10, w + 2, 3, 0); snowOn(x - 3, y - 7, w + 6, 2, 3); }
    else if (kind === 'tile') { snowOn(x + 5, y - 13, w - 10, 3, 0); snowOn(x - 1, y - 10, w + 2, 2, 2); snowOn(x - 4, y - 6, w + 8, 2, 2); }
    else snowOn(x - 2, y - 4, w + 4, 2, 0);
  };
  // Keep the centre of each lit door for the light that falls on the sand. A fighter away has a dark room.
  const door = (x, w, h, lit = (doors.length * 7 + 3) % 5 < 3) => { doors.push(lit ? x + w / 2 : null); R(x - 1, GY - h - 1, w + 2, h + 1, '#5a4334'); R(x - 1, GY - h - 1, w + 2, 1, '#7a6150'); R(x, GY - h, w, h, '#241812'); R(x, GY - h, 1, h, '#3a2a1c'); R(x + 1, GY - h, w - 1, 3, 'rgba(0,0,0,.3)'); R(x - 2, GY - 1, w + 4, 1, '#9a8a70');
    // a lamp lit inside some of the cells after dark: painted here, in the doorway itself, so that whatever stands in front
    // of the door (a column, a man asleep against the wall) is in front of its light too. Bright, because the night is laid over it.
    if (sky.night > 0.05 && lit) { ctx.globalAlpha = Math.min(1, sky.night * 1.1); R(x, GY - h, w, h, '#c8742a'); R(x + 1, GY - h + 2, w - 2, h - 2, '#ffb24a'); R(x + 2, GY - h + 5, w - 4, h - 9, '#ffd27a'); R(x, GY - h, w, 2, '#8a4a1c'); ctx.globalAlpha = 1; } };
  const win = (x, y, shut) => { R(x - 1, y - 1, 8, 9, '#5a4334'); if (shut) { R(x, y, 6, 7, '#6f5140'); R(x + 3, y, 1, 7, '#57402f'); for (let q = 1; q < 7; q += 2) R(x, y + q, 6, 1, '#57402f'); R(x - 2, y + 8, 10, 1, '#c9bca0'); R(x - 2, y + 9, 10, 1, 'rgba(0,0,0,.2)'); return; } R(x, y, 6, 7, '#241812'); R(x + 3, y, 1, 7, '#5a4334'); for (const sx of [-4, 7]) { R(x + sx, y - 1, 3, 9, '#6f5140'); R(x + sx, y - 1, 3, 1, '#8a6a54'); for (let q = 1; q < 8; q += 2) R(x + sx, y + q, 3, 1, '#57402f'); } R(x - 2, y + 8, 10, 1, '#c9bca0'); R(x - 2, y + 9, 10, 1, 'rgba(0,0,0,.2)'); lights.push([x, y]); };      // shutters folded back, and a sill
  const column = (x, y, h) => { R(x, y, 5, h, '#f0e8d6'); R(x, y, 1, h, '#c9c0aa'); R(x + 2, y + 3, 1, h - 6, '#dcd2be'); R(x + 4, y + 2, 1, h - 4, '#fbf6ea'); R(x - 1, y, 7, 2, '#f0e8d6'); R(x - 2, y - 1, 9, 1, '#fbf6ea'); R(x - 1, y + h - 2, 7, 2, '#d6ccb8'); R(x - 2, y + h, 9, 1, 'rgba(0,0,0,.2)'); };

  // ---- barracks: more cells, then a second floor, then tiles and a colonnade ----
  {
    const lv = F.barracks, x = 8, { w, h, bays } = BARRACKS[lv];
    const y = walls(x, w, h, lv >= 2 ? '#d2bf98' : '#bba06e');
    yardStill(ctx, barracksFront, x - 5, y - 13, w + 10, h + 13, lv);
    if (lv < 2) { snowOn(x - 1, y - 10, w + 2, 3, 0); snowOn(x - 3, y - 7, w + 6, 2, 3); }
    else {
      snowOn(x + 5, y - 13, w - 10, 3, 0); snowOn(x - 1, y - 9, w + 2, 2, 1); snowOn(x - 4, y - 5, w + 8, 2, 2);
      snowOn(x - 2, 68, w + 4, 1, 1);
    }
    for (let i = 0; i < bays; i++) {
      const cx = barracksBay(lv, i), g = G.roster[i];
      door(cx - 6, 13, 30, !!g && !g.away);
      barracksCell(R, cx, g, sky.night, T);
    }
    for (let i = 0; i < capacity() - bays; i++) {
      barracksWindow(R, win, barracksBay(lv, bays + i), G.roster[bays + i], (sky.night > 0.8 || wx.rain > 0.5) && i % 2 === 1);
    }
    // the life of the place: washing strung along the wall over the doors by day (taken in at dusk and in the wet), a
    // bench between the first two doors with the dice and a cup left on it, a broom by the last door, and the bowls of
    // the last meal stacked by the first
    { const step = w / bays;
      yardWash(ctx, R, T, x, w, wx, sky.night < 0.6 && wx.rain < 0.15 && wx.snow < 0.15);
      const bw = Math.min(16, Math.floor(step) - 16), bx = Math.round(x + step - bw / 2), lx2 = x + w - 4;
      R(bx, GY - 7, bw, 2, '#94703f'); R(bx, GY - 7, bw, 1, '#b08a56'); R(bx + 1, GY - 5, 1, 5, '#5e4426'); R(bx + bw - 2, GY - 5, 1, 5, '#5e4426'); R(bx + 2, GY - 9, 1, 1, '#f1ead8'); R(bx + 4, GY - 8, 1, 1, '#f1ead8'); R(bx + bw - 4, GY - 10, 2, 3, '#b5653a');
      R(lx2, GY - 22, 1, 20, '#7a5a2a'); R(lx2 - 1, GY - 4, 3, 4, '#c8a85a'); R(x + 3, GY - 3, 5, 3, '#b5653a'); R(x + 3, GY - 3, 5, 1, '#d98a5a'); R(x + 4, GY - 5, 3, 2, '#b5653a'); }
    sign(x + w / 2, y - 17, `BARRACKS ${pips(lv, 3)} ${G.roster.length}/${capacity()}`);
    const ridge = y - (lv >= 2 ? 13 : 9);
    perches.push([x + 22, ridge], [x + w - 24, ridge]);
    hit(x, y - 12, x + w, GY, { tab: 'ludus', school: true, fac: 'barracks' });
  }
  // The shadow a thing standing on the sand throws along it, from its foot at y (w wide, and the thing h tall): slanting
  // away from the sun and long when it is low, short at noon, and only a blot under the thing when there is no sun on it.
  const thrown = (x, y, w, h) => {
    if (!(sky.sun && sky.night < 0.3 && wx.over < 0.7)) { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x - 1, y - 1, w + 2, 2); return; }
    const len = Math.round((2 + sky.shadow.len) * (0.3 + h / 70)), dx = sceneSun * Math.round(len * (0.5 + sceneLow * 1.4)), dy = Math.max(2, Math.round(len * 0.3));
    ctx.fillStyle = `rgba(40,22,6,${((0.15 + sky.shadow.len * 0.006) * (1 - wx.over * 0.6)).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(x - 1, y - 1); ctx.lineTo(x + w + 1, y - 1); ctx.lineTo(x + w + 1 + dx, y - 1 + dy); ctx.lineTo(x - 1 + dx, y - 1 + dy); ctx.closePath(); ctx.fill();
  };
  // ---- infirmary: a cot under an awning, then a hut, then stone, then columns ----
  let infirmaryLamp;
  {
    const lv = F.infirmary, { w, h, pot } = INFIRMARY[lv], x = INFIRMARY_X, y = GY - h, cx = x + w / 2;
    let hurt = 0;
    for (const g of G.roster) if (g.injury > 0 && !g.away) hurt++;
    if (!lv) R(x + w + 1, y + 10, 6, h - 10, SHADOW);
    else {
      walls(x, w, h, lv >= 2 ? '#f6f1e4' : '#efe6cf'); roof(x, y, w, lv >= 2 ? 'tile' : 'thatch');
      const half = lv === 1 ? 8 : 9, shut = wx.rain > 0.5 || wx.snow > 0.5 || (sky.night > 0.8 && !hurt);
      door(cx - half, 2 * half, 30, false);
      win(x + 2 + lv * 2, GY - 30, shut);
      if (lv >= 2) win(x + w - 8 - lv * 2, GY - 30, shut);
      if (lv === 3) { column(x - 3, GY - 40, 40); column(x + w - 2, GY - 40, 40); }
    }
    yardStill(ctx, infirmaryFront, x - 5, y - 3, w + 10, h + 3, lv);
    if (!lv) { snowOn(x, y - 3, w, 2, 1); snowOn(x - 4, y + 1, w + 8, 2, 1); }
    if (lv === 3) snowOn(x - 4, 83, w + 8, 1, 1);
    if (sceneSeason() !== 3) {
      R(pot, 118, 2, 3, '#51823f'); R(pot + 2, 116, 1, 6, '#436634'); R(pot + 3, 118, 2, 2, '#7b9a44');
    } else snowOn(pot, 121, 5, 1, 1);
    // A roll of clean linen is opened over the edge of the cot when a man needs tending.
    R(cx + 1, 114, 5, 2, '#fff9e1'); R(cx + 1, 114, 1, 2, '#bba986');
    if (hurt) {
      const sw = sceneSwing(T, cx, wx.gust, 0.28);
      sceneCloth(ctx, cx + 1, 116, 3, 9, '#fff6df', sw, 116);
      sceneCloth(ctx, cx + 1, 116, 1, 9, '#d2c29f', sw, 116);
      sceneCloth(ctx, cx + 1, 123, 3, 1, '#99ae8a', sw, 116);
      if (sky.night > 0.05) {
        const lx = cx + 3, flame = Math.sin(T * 9) > 0 ? 3 : 2;
        infirmaryLamp = lx;
        R(lx, 108 - flame, 1, flame, '#ffb63d'); R(lx, 107, 1, 1, '#fff2ab');
        sceneGlow(ctx, lx, 107, 11, '255,166,63', 0.42 * sky.night);
      }
    }
    sign(cx, y - (lv ? (lv >= 2 ? 19 : 16) : 7), $t('yard.drawYard.infirmary_pips_v', { pips: pips(lv, 3), v: hurt ? $t('yard.drawYard.length_hurt', { length: hurt }) : '' }));
    hit(x, y - 12, x + w, GY, { tab: 'ludus', school: true, fac: 'infirmary' });
  }
  // ---- baths: a trough, then a bathhouse, then a dome, then a grand dome with columns ----
  {
    const lv = F.baths, { w, h, rise } = BATHS[lv], x = BATH_X, cx = x + w / 2, y = GY - h, top = y - rise;
    if (!lv) R(x + w + 1, y + 10, 6, h - 10, SHADOW);
    else { walls(x, w, h, '#dfeaee'); door(cx - 6, 12, 30); }
    yardStill(ctx, bathFront, x - 5, top, w + 10, h + rise, lv);
    bathWater(ctx, R, T, cx, !lv, !lv && snowK > 0.3);
    if (!lv) {
      snowOn(x - 3, y - 2, w + 6, 2, 1); snowOn(x - 4, y + 1, w + 8, 1, 1);
      bathTowel(ctx, T, x + w - 7, 102, 9, wx.gust);
    } else {
      if (lv >= 2 && snowK > 0.03) {
        let prev = 5;
        for (let j = 0; j < rise - 9; j++) {
          const r = bathCurve(w, rise, j);
          if (r > prev) { snowOn(cx - r, top + j + 4, r - prev, 2, 1); snowOn(cx + prev, top + j + 4, r - prev, 2, 1); prev = r; }
        }
      }
      const vent = bathVent(cx, lv), edge = lv >= 2 ? 12 : 6;
      snowOn(vent - 5, top - 1, 10, 1, 1);
      snowOn(x - 3, y - 5, edge, 2, 1);
      if (lv === 1) snowOn(vent + 5, y - 5, w - 10, 2, 1);
      else snowOn(x + w + 3 - edge, y - 5, edge, 2, 1);
      bathSteam(ctx, R, T, vent, top, lv, wx);
      // The fire smoulders by day. The stoker builds it up for the evening.
      const fx = x + 4, hot = sky.night > 0.25;
      R(fx - 1, 125, 7, 3, '#89381e'); R(fx, 125, 5, 1, '#dd6d2b'); R(fx + 1, 126, 2, 1, '#f1ae47');
      if (hot) { sceneFlame(ctx, T, fx + 2, 126, 5); fires.push([fx + 2, GY - 3, 8]); }
      const rx = x + w / 2 + 9, rw = w / 2 - 13;
      R(rx, 109, rw, 2, '#473323'); R(rx, 109, rw, 1, '#b17b46');
      for (const l of [rx, rx + rw - 1]) R(l, 110, 1, 3, '#714624');
      if (wx.rain < 0.15 && wx.snow < 0.15) for (let q = 0; q * 5 + 5 <= rw; q++) {
        if (lv === 3 && q === 2) continue;      // the third peg stands behind a column
        bathTowel(ctx, T, rx + 1 + q * 5, 111, 8 + q % 2 * 2, wx.gust);
      }
      R(x + w - 4, 125, 1, 3, Math.floor(T * 5) % 2 ? '#79a8cc' : '#c8e8f8');
      if (lv === 3) for (const l of [x - 3, x + 11, x + w - 16, x + w - 2]) {
        R(l + 5, 90, 2, 38, 'rgba(59,39,19,.20)');
        column(l, 89, 39); R(l, 91, 5, 1, '#c39b4b'); R(l, 92, 5, 2, '#29618b'); R(l, 124, 5, 1, '#baa77a');
      }
    }
    sign(cx, top - (lv >= 2 ? 8 : 5), $t('yard.drawYard.baths_pips', { pips: pips(lv, 3) }));
    hit(x, y - Math.max(rise, 12), x + w, GY, { tab: 'ludus', school: true, fac: 'baths' });
  }
  // ---- granary and garden: sacks under a hide, then a store raised off the damp, then beds of greens beside it, then stone and a pig ----
  {
    const lv = F.stores | 0, x = GRANARY_X, { w, h } = GRANARY[lv], y = GY - h;
    if (lv) {
      walls(x, w, h, lv === 3 ? '#e2d6b8' : '#b89468'); roof(x, y, w, lv >= 2 ? 'tile' : 'thatch');
      door(x + w - 17, 11, 26);
    }
    // Keep a place for each roof before it is raised, so a bird on the gate keeps the same perch.
    perches.push(lv ? [x + 16, y - (lv >= 2 ? 13 : 10)] : null);
    yardStill(ctx, granaryFront, x, y - 12, 61, h + 12, lv);
    if (!lv) { snowOn(355, 104, 4, 1, 1); snowOn(359, 105, 24, 2, 1); snowOn(383, 104, 4, 1, 1); }
    else snowOn(x + w - 20, 97, 17, 1, 1);
    if (sky.night < 0.4 && wx.rain < 0.2 && wx.snow < 0.2) {
      if (lv) cats.push([x + w - 1, GY]);
      else cats.push([376, GY - 9]);
    }
    sign(x + (lv ? w / 2 : 30), y - (lv ? (lv >= 2 ? 19 : 16) : 12), $t('yard.drawYard.granary_pips', { pips: pips(lv, 3) }));
    hit(x, y - 12, x + Math.max(w, 60), GY, { tab: 'ludus', school: true, fac: 'stores' });
  }
  // ---- stables: a rail and a trough, then a shed with a mule in it, then stalls and a cart, then a tiled range ----
  {
    const lv = F.stables | 0, x = STABLE_X, { w, h } = STABLES[lv], y = GY - h;
    if (lv) {
      walls(x, w, h, lv === 3 ? '#e6d6ae' : '#a8855e'); roof(x, y, w, lv === 3 ? 'tile' : 'thatch');
    }
    perches.push(lv ? [x + w - 12, y - (lv === 3 ? 13 : 10)] : null);
    yardStill(ctx, stableFront, x - 3, y - 2, w + 14, h + 2, lv);
    if (lv) {
      let nods = 0;
      for (let i = 0; i < lv; i++) if (Math.sin(T * 0.9 + i * 2.3) > 0.5) nods |= 1 << i;
      yardStill(ctx, stableHeads, x, 97, w, 22, (lv << 3) | nods);
      if (F.eagle) {
        const pose = G.field ? 0 : sky.night > 0.6 ? 3 : Math.sin(T * 1.3) > 0.55 ? 2 : 1;
        yardStill(ctx, stableMews, x, 97, w, 25, (lv << 4) | (F.eagle << 2) | pose);
      }
      if (lv >= 2) snowOn(x + w + 1, 118, 9, 1, 1);
    } else {
      stableTrough(R, x + 4, GY - 1, T, snowK > 0.3);
      snowOn(x, 114, w, 1, 1); snowOn(x + 28, 118, 9, 1, 1);
    }
    sign(x + w / 2, y - (lv ? (lv >= 3 ? 19 : 16) : 6), $t('yard.drawYard.stables_pips', { pips: pips(lv, 3) }));
    hit(x, y - 12, x + w, GY, { tab: 'ludus', school: true, fac: 'stables' });
  }
  const gamesNow = typeof isGamesDay === 'function' && isGamesDay() && !!G.bouts && sky.night < 0.4;      // a week of games, and light enough for the town to come and look
  // ---- the street gate: the school's own way out into the town. Its banners multiply with the house's fame ----
  {
    const x = 506;
    casts.push([x, 62, 66]);
    yardStill(ctx, yardPorch, 504, 62, 66, 66, t);
    yardStill(ctx, yardDoors, 519, 82, 36, 46, gamesNow);
    snowOn(504, 61, 66, 1, 2); snowOn(514, 74, 46, 2, 2);
    // Its porch: a pent roof of tiles over the doors on two posts (of stone, once the house is known), the board with
    // the school's name painted on it above, and the porter's bench against the wall with his lantern on it
    { const nm = typeof houseName === 'function' ? houseName() : '', nl = Math.max(4, Math.min(11, nm.length));
      for (const [left, width] of t === 3 ? [[518, 14], [542, 14]] : [[518, 38]]) {
        R(left, 67, width, 8, OUT); R(left + 1, 68, width - 2, 6, '#efe6cf'); R(left + 1, 68, width - 2, 1, '#fbf6ea'); R(left + 1, 73, width - 2, 1, '#cfc4a6');
      }
      for (let q = 0; q < nl; q++) { const lx = x + 31 - Math.floor(nl * 3 / 2) + q * 3; if (t >= 3 && lx > x + 23 && lx < x + 37) continue; R(lx, GY - 59, 2, 4, '#a8261c'); R(lx + (q % 2), GY - 59 + (q * 7) % 3, 1, 1, '#efe6cf'); }
      R(x + 55, GY - 6, 7, 2, '#7a5a2a'); R(x + 55, GY - 6, 7, 1, '#94703f'); R(x + 56, GY - 4, 1, 4, '#5e4426'); R(x + 60, GY - 4, 1, 4, '#5e4426');
      if (sky.night <= 0.5) { R(x + 58, GY - 11, 3, 5, '#3a2a1c'); R(x + 59, GY - 10, 1, 3, sky.night > 0.25 ? '#ffd27a' : '#8a6a3a'); R(x + 59, GY - 12, 1, 1, '#8d9094'); } }
    const champ = typeof titleYours === 'function' && titleYours();
    yardBanners(ctx, R, T, wx, t >= 2, champ);
    for (const tx of [511, 563]) {
      R(tx - 1, 91, 3, 9, '#50311f'); R(tx - 1, 92, 1, 6, '#a46b36'); R(tx - 2, 96, 5, 2, '#3c3030');
      R(tx - 3, 89, 7, 3, '#372425'); R(tx - 2, 92, 5, 1, '#68514a'); R(tx - 3, 90, 7, 1, '#b88646');
      if (sky.night > 0.05) { sceneFlame(ctx, T, tx, 89, 7, null, wx); fires.push([tx, 89, 17]); }
    }
    { const n = Math.min(5, typeof trophies === 'function' ? trophies() : 0);      // festival crowns, hung under the porch
      for (let i = 0; i < n; i++) { const wx0 = x + 15 + i * 7, wy = GY - 46; R(wx0, wy, 4, 1, '#6f8f48'); R(wx0 - 1, wy + 1, 1, 3, '#6f8f48'); R(wx0 + 4, wy + 1, 1, 3, '#6f8f48'); R(wx0, wy + 4, 4, 1, '#5d7f3f'); R(wx0 + 1, wy + 5, 2, 1, '#a02d22'); } }
    const sy = t >= 2 || champ ? 28 : 50; sign(x + 31, sy, $t('yard.drawYard.the_street_gate'));      // keep both notices clear of the standard
    if (isGamesDay() && G.bouts) sign(x + 31, sy + 9, G.bouts.some(b => !b.done) ? $t('yard.drawYard.games_this_week') : $t('yard.drawYard.the_games_are_over'), true);
    else if (G.festival && G.festival.day > G.day && G.festival.day - G.day <= 5) sign(x + 31, sy + 9, $t('yard.drawYard.festival_in_v_week_v2', { v: G.festival.day - G.day, v2: G.festival.day - G.day === 1 ? '' : 'S' }), true);
    perches.push([x + 20, GY - 66], t ? [170, t >= 2 ? 68 : 74] : [164, stakeTop(160)], t ? [480, t >= 2 ? 68 : 74] : [476, stakeTop(472)]);
    perches.push([293, GY + 16, 1], [316, GY + 34, 1], [115, GY + 28, 1]);
  }

  // ---- the yard ----
  R(0, GY, 590, YARD.H - GY, '#d9b877'); R(0, GY, 590, 3, 'rgba(60,35,10,.3)'); R(0, GY + 3, 590, 3, 'rgba(60,35,10,.12)');
  {
    const oval = (cx, cy, rx, ry, c) => { ctx.fillStyle = c; for (let yy = -ry; yy <= ry; yy++) { const hw = Math.round(rx * Math.sqrt(1 - (yy * yy) / (ry * ry))); ctx.fillRect(Math.round(cx - hw), Math.round(cy + yy), hw * 2, 1); } };
    for (let i = 0; i < 12; i++) oval(30 + (i * 149) % 540, GY + 14 + (i * 37) % 40, 26 + (i % 4) * 10, 3 + (i % 3) * 2, i % 3 ? 'rgba(255,244,205,.08)' : 'rgba(90,60,20,.07)');      // lights and darks in the sand
    R(0, GY + 6, 590, 7, 'rgba(255,244,205,.10)'); for (let x = 0; x < 590; x += 7) R(x + (x % 3), GY + 8 + (x % 4), 3, 1, 'rgba(120,85,40,.14)');      // the way worn along the doors
    yardStill(ctx, yardSand, 0, GY, 590, YARD.H - GY, F.ground);
    R(0, GY, 590, 3, `rgba(50,28,8,${(0.1 + sky.shadow.len * 0.008).toFixed(3)})`);      // where the walls meet the ground
    {                                           // and each building's shadow thrown out over the sand: long and slanting when the light is low, short at noon
      const dark = sky.sun ? 1 : 0.45; ctx.fillStyle = `rgba(50,28,8,${((0.1 + sky.shadow.len * 0.007) * dark * (1 - wx.over * 0.6)).toFixed(3)})`;
      for (const [bx, bw, bh] of casts) { const len = Math.round((2 + sky.shadow.len) * (0.45 + bh / 150)), dx = sceneSun * Math.round(len * (0.5 + sceneLow * 1.4)); ctx.beginPath(); ctx.moveTo(bx, GY); ctx.lineTo(bx + bw, GY); ctx.lineTo(bx + bw + dx, GY + len); ctx.lineTo(bx + dx, GY + len); ctx.closePath(); ctx.fill(); }
    }
    for (let i = 0; i < 46; i++) {              // grass and weeds where the wall meets the ground
      const x = (i * 131) % 586, tall = i % 5 === 0;
      if (x >= 516 && x < 558) continue;
      const se = sceneSeason(), wc = se >= 2 ? (se === 2 ? '#8a7a3a' : '#7a745a') : '#5f7f3f';
      R(x, GY - (tall && se < 3 ? 4 : 2), 1, tall && se < 3 ? 5 : 3, wc); R(x + 1, GY - 1, 1, 2, se >= 2 ? shade(wc, 1.2) : '#7a9a4b'); if (tall && se < 2) { R(x - 1, GY - 2, 1, 3, '#4f6f34'); R(x, GY - 5, 1, 1, i % 2 ? '#e8a0a0' : '#f2e6a0'); }
    }
    sceneLitter(ctx, T, GY, sceneSeason());
    for (let i = 0; i < 26; i++) { const x = (i * 211 + 40) % 580, y = GY + 16 + (i * 29) % 42; R(x, y, 2, 1, '#a8905c'); R(x, y - 1, 1, 1, '#c8b078'); }      // pebbles
  }
  for (let i = 0; i < 90; i++) { const sx = (i * 97) % 588, sy = GY + 6 + (i * 53) % (YARD.H - GY - 8); R(sx, sy, 1 + (i % 3), 1, i % 2 ? '#c9a763' : '#e6c98a'); }
  // what lies on the sand before each of the buildings: straw trodden out of the stalls, grain spilt at the granary's
  // door, and the wet where the baths' water runs away (the snow, when it lies, lies over all of it)
  { const sl = F.stables | 0, gv = F.stores | 0, bl = F.baths;
    if (sl >= 1) for (let q = 0, sw2 = STABLES[sl].w; q < sw2 / 2; q++) R(STABLE_X + 2 + Math.floor(wildHash(q, 5, 1530) * (sw2 - 4)), GY + 1 + Math.floor(wildHash(5, q, 1531) * 6), 2 + (q % 2), 1, q % 3 ? '#d9c070' : '#b89a4a');
    for (let q = 0; q < 9; q++) R((gv ? GRANARY_X + GRANARY[gv].w - 18 : 362) + Math.floor(wildHash(q, 9, 1532) * 14), GY + 1 + Math.floor(wildHash(9, q, 1533) * 4), 1, 1, q % 2 ? '#e6c98a' : '#f0dca8');
    if (bl >= 1) { const dx0 = BATH_X + BATHS[bl].w - 4; for (let q = 0; q < 9; q++) R(dx0 + q * 2, GY + q, 5 - (q >> 2), 1, 'rgba(70,45,20,.22)'); for (let q = 1; q < 8; q += 2) R(dx0 + q * 2 + 1, GY + q, 2, 1, 'rgba(200,232,248,.45)'); } }
  const gl = F.ground, posts = trainingPosts(gl);
  yardStill(ctx, trainingSand, 22, 138, 436, 50, gl);
  if (gl >= 2 && !menu) yardStill(ctx, trainingRing, 182, 145, 236, 32, gl);
  yardSnow(ctx, R, GY, YARD.H - GY, snowK);
  if (snowK > 0.3) {      // and the snow is trodden where the men go: along the doors, out to the trough and the pot, and round each post
    const tr = 'rgba(138,154,184,.34)', fp = 'rgba(96,110,142,.4)';
    for (let x = 12; x < 500; x += 5) R(x + (x % 3), GY + 8 + Math.floor(wildHash(x, 2, 1534) * 4), 4, 2, tr);
    for (let q = 0; q < 9; q++) { R(120 + q * 6, GY + 14 + q * 3, 4, 2, tr); R(122 + q * 6, GY + 13 + q * 3, 2, 1, fp); }
    for (const [px, py] of posts) for (let q = 0; q < 10; q++) { const a = q / 10 * Math.PI * 2; R(Math.round(px + Math.cos(a) * 13), Math.round(py + 1 + Math.sin(a) * 3), 3, 1, q % 2 ? tr : fp); }
    for (let q = 0; q < 36; q++) R(153 + q * 8, 176 + (q % 2) * 6, 3, 1, q % 3 ? tr : fp);
  }
  if (wx.wet > 0) {
    R(0, GY, 590, YARD.H - GY, `rgba(70,45,20,${(0.22 * wx.wet).toFixed(3)})`);
    const pc = mixHex('#a88a58', sky.bands[2], 0.55), pl = mixHex('#c8b078', sky.bands[1], 0.7);
    for (const [px, py, pw] of [[70, 172, 26], [180, 183, 34], [300, 174, 30], [412, 181, 28], [522, 169, 24], [244, 151, 18], [470, 186, 22]]) {
      const w = Math.round(pw * wx.wet); if (w < 4) continue;
      R(px - w / 2, py, w, 2, pc); R(px - w / 2 + 2, py + 2, w - 4, 1, pc); R(px - w / 4, py, Math.round(w / 4), 1, pl);
      if (wx.rain > 0.1) { const p = (T * 1.4 + px * 0.13) % 1, rw = Math.round(1 + p * w * 0.3); ctx.globalAlpha = 0.6 * (1 - p); R(px - rw + (px % 5) - 2, py + (px % 2), rw * 2, 1, '#eef4fa'); ctx.globalAlpha = 1; }      // a ring spreading in it where a drop has struck
    }
    // and it is mud where it is trodden most: along the doors, round the trough and inside the gate, with a footprint
    // here and there that has filled with water
    { const mud = `rgba(74,46,20,${(0.3 * wx.wet).toFixed(3)})`, mud2 = `rgba(52,32,14,${(0.26 * wx.wet).toFixed(3)})`;
      for (let x = 10; x < 560; x += 6) { const q = wildHash(x, 4, 1535); if (q > 0.3) { R(x, GY + 6 + Math.floor(q * 5), 5 + Math.floor(q * 5), 2, mud); if (q > 0.7) R(x + 1, GY + 8 + Math.floor(q * 5), 4, 1, mud2); } }
      for (const [mx, my, mr] of [[179, 170, 20], [537, GY + 9, 16], [300, 166, 30], [112, 165, 12]]) for (let dy = -3; dy <= 3; dy++) { const hw = Math.round(mr * Math.sqrt(1 - dy * dy / 12.5)); R(mx - hw + Math.round(wildHash(mx, dy, 1536) * 4), my + dy, hw * 2 - 3, 1, dy % 2 ? mud : mud2); }
      if (wx.wet > 0.4) for (let q = 0; q < 16; q++) R(20 + Math.floor(wildHash(q, 6, 1537) * 540), GY + 7 + Math.floor(wildHash(6, q, 1538) * 7), 2, 1, pl); }
  }
  sceneWetGround(ctx, T, sky, wx, GY, false);      // the sheen of the wet, on the sand and under the men
  sceneRain(ctx, 590, 190, T, wx.rain, 170, { gy: GY + 4, bottom: YARD.H - 2, part: 2 });      // and where the rain is striking it (the streaks of the same rain: below, last)
  // The wrestlers' pit is dug into the ground. Its timbers show through even when snow covers the sand.
  R(22, 168, 2, 19, '#7a5a2a'); R(100, 168, 2, 19, '#5e4426');
  for (const y of [168, 185]) {
    R(22, y, 80, 2, '#5e3922'); R(22, y, 80, 1, '#ad7843');
    for (const x of [22, 47, 74, 99]) { R(x, y - 1, 3, 3, '#65452e'); R(x + 1, y, 1, 1, '#e5c597'); }
    snowOn(22, y - 1, 80, 1, 1);
  }
  if (menu && snowK <= 0.3) yardStill(ctx, titleCircle, 224, 146, 142, 31);
  const drawPost = ([px, py]) => {
    thrown(px - 2, py, 4, 34);
    ctx.save(); ctx.translate(px, py); yardStill(ctx, drillPost, -8, -42, 17, 42, gl); ctx.restore();
    snowOn(px - 2, py - (gl === 4 ? 43 : 37), 4, 1, 1);
    if (gl >= 3) for (const dx of [-8, 4]) snowOn(px + dx, py - 28, 4, 1, 1);
  };
  if (gl >= 3) { R(476, GY - 6, 14, 6, '#c9c0aa'); R(479, GY - 30, 8, 24, '#d6ccb8'); R(480, GY - 37, 6, 7, '#d6ccb8'); R(479, GY - 30, 2, 24, '#b5aa94'); R(488, GY - 40, 1, 34, '#b5aa94'); R(480, GY - 39, 6, 2, '#a8452e'); }
  sign(300, YARD.H - 4, $t('yard.drawYard.training_ground_pips_v', { pips: pips(gl, facMax('ground')), v: typeof regimen === 'function' && G.regimen !== undefined && G.regimen !== 1 ? $t('yard.drawYard.name_regimen', { name: REGIMENS[G.regimen].name.toUpperCase() }) : '' }));
  hit(190, GY + 8, 420, YARD.H, { tab: 'ludus', school: true, low: true });

  // ---- who is where ----
  const dusty = !(wx.wet > 0.05) && wx.rain < 0.1 && snowK <= 0.3; let dustUp = 0;
  const things = posts.map(p => ({ y: p[1], draw: () => drawPost(p) }));
  const solid = [], stands = (x0, x1, y) => { solid.push([x0, y - 3, x1, y + 2]); };      // (a thing whose feet are at y, from x0 to x1)
  for (const p of posts) stands(p[0] - 1, p[0] + 1, p[1]);
  worksTick();
  if (worksOn(['ground'])) stands(276, 321, GY + 20);
  if (menu) for (const x of [241, 349]) {
    stands(x - 7, x + 7, 149);
    things.push({ y: 149, draw: () => titleBrazier(ctx, R, T, x, 149, wx, fires) });
  }
  // the rack of arms: it stands on the sand, behind whoever is nearer than its feet and in front of whoever is further (and is walked round, as everything that stands in the yard is)
  if (gl >= 1) { stands(452, 472, 170); stands(444, 454, 170); stands(470, 480, 170); }
  if (gl >= 1) things.push({ y: 170, draw: () => {
    thrown(452, 170, 20, 30);
    yardStill(ctx, trainingRack, 444, 128, 37, 42, gl);
    snowOn(450, 149, 24, 1, 1); snowOn(446, 153, 7, 1, 1); snowOn(472, 153, 7, 1, 1);
  } });
  stands(105, 127, 162);
  things.push({ y: 162, draw: () => {
    thrown(105, 162, 14, 18);
    yardHearth(ctx, R, T, wx, sky.night > 0.25, fires);
    if (wx.rain < 0.3) smoke(112, 148, 2, '#fff7df');
  } });
  stands(168, 190, 167);
  things.push({ y: 167, draw: () => {
    thrown(168, 167, 22, 9); trainingTrough(R, T, gl, snowK > 0.3); snowOn(167, 155, 24, 1, 1);
  } });
  for (const [sx, sy] of [[147, 185], [453, 186]]) things.push({ y: sy, draw: () => {
    thrown(sx, sy, 1, 9);
    R(sx, sy - 11, 2, 11, '#69462a'); R(sx, sy - 11, 1, 9, '#ad8050'); R(sx - 1, sy - 12, 4, 2, gl >= 3 ? '#edc163' : '#815730');
    const sw = sceneSwing(T, sx, wx.gust, 0.7), top = sy - 10;
    sceneCloth(ctx, sx + 2, top, 5, 3, '#b33324', sw, top); sceneCloth(ctx, sx + 2, top + 3, 3, 1, '#80261c', sw, top);
    sceneCloth(ctx, sx + 2, top, 5, 1, gl === 4 ? '#f4c65d' : '#e26739', sw, top);
  } });
  // The weights lie beside the pit, clear of the buttons at the other end of the track.
  stands(107, 142, 185);
  things.push({ y: 185, draw: () => {
    thrown(107, 185, 35, 8); yardStill(ctx, trainingWeights, 107, 176, 35, 9, gl);
    snowOn(109, 177, 4, 1, 1); snowOn(118, 175, 4, 1, 1); snowOn(126, 177, 15, 1, 1);
  } });
  if (gl >= 1) { stands(418, 440, 149);
    things.push({ y: 149, draw: () => {
      thrown(418, 149, 22, 12); yardStill(ctx, trainingStand, 417, 119, 27, 30, gl);
      snowOn(429, 118, 15, 1, 1); snowOn(420, 133, 9, 1, 1); snowOn(417, 141, 24, 1, 1);
    } });
  }
  {
    const shadow = (x, y, w) => { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x - 1, y - 1, w + 2 + Math.round(sky.shadow.len / 3), 2); };
    const jar = (x, y, c) => {
      R(x - 1, y - 12, 3, 12, '#7c4129'); R(x - 2, y - 9, 5, 7, '#8a482b');
      R(x - 1, y - 11, 2, 10, c); R(x - 2, y - 9, 4, 6, c); R(x - 2, y - 12, 5, 1, '#e6a765');
      for (const d of [-1, 1]) { R(x + d * 2, y - 11, 1, 1, c); R(x + d * 3, y - 11, 1, 3, '#934d2a'); }
      R(x - 2, y - 7, 5, 1, '#843827'); R(x - 1, y - 8, 3, 1, '#ffd693'); R(x - 1, y - 6, 1, 2, '#e6a765');
    };
    // the stores: jars of oil and wine, more of them the better the house eats
    things.push({ y: GY + 3, draw: () => { shadow(329, GY + 3, 8 + G.ration * 7); for (let i = 0; i <= G.ration + 1; i++) jar(332 + i * 7, GY + 3 - (i % 2), i % 2 ? '#b8703c' : '#c98a4a'); } });
    // The cart stands against the wall underneath the record of the school.
    things.push({ y: GY + 2, draw: () => {
      const lv = F.stables | 0;
      shadow(472, GY + 2, 30);
      yardStill(ctx, stableCart, 471, 101, 34, 29, lv);
      if (lv === 3) snowOn(476, 101, 20, 2, 1);
      else if (lv === 2) { snowOn(474, 104, 10, 1, 1); snowOn(485, 103, 12, 1, 1); }
      else { snowOn(476, 107, 20, 1, 1); if (lv) snowOn(481, 101, 9, 1, 1); }
    } });
    // the kitchen garden beside the granary: beds of greens behind a wattle hurdle; and, at the last, a pig
    if ((F.stores | 0) >= 2) {
      const beds = F.stores, foot = 125 + beds * 4;
      stands(385, 410, foot);
      things.push({ y: foot, draw: () => {
        yardStill(ctx, kitchenGarden, 385, 111, 26, foot - 110, beds * 4 + sceneSeason());
        snowOn(385, 114, 26, 1, 1); snowOn(385, 120, 26, 1, 1);
        for (let i = 0; i < beds; i++) snowOn(385, 127 + i * 4, 26, 1, 1);
      } });
    }
    if ((F.stores | 0) >= 3) { const asleep = sky.night >= 0.5, ph = asleep ? 0 : T * 0.22, px = Math.round(392 + Math.sin(ph) * 9), py = GY + 15, d = Math.cos(ph) > 0 ? 1 : -1;      // (at night it stands where it is, asleep)
      stands(px - 8, px + 8, py);
      things.push({ y: py, draw: () => animal('pig', px, py, d, { seed: 2, moving: !asleep && Math.abs(Math.cos(ph)) > 0.3, walk: px * 0.9, graze: !asleep && Math.sin(T * 2.4) > 0.5 }) }); }      // (rooting, between one step and the next)
    for (const h of yardHens) h.box = null;      // a hen gone in for the night can no longer be clicked
    if (birdNight < 0.5 && wx.rain < 0.3 && !(wx.snow > 0.3)) {       // hens about the granary door, by day and in the dry: not in rain, nor in falling snow
      const roost = clamp((birdNight - 0.3) / 0.2, 0, 1), rx = F.stores ? GRANARY_X + GRANARY[F.stores].w - 12 : 372, ry = GY + 2;      // (as the light goes they make for the door, one behind another, and are in by dark)
      for (let i = 0; i < 3; i++) {
        const rk = clamp(roost * 1.5 - i * 0.25, 0, 1); if (rk >= 1) continue;
        const round = henRound(i, T, R, menu), ox = round.x * (1 - rk) + rx * rk, oy = Math.round(round.y * (1 - rk) + ry * rk);
        // Wherever the lanista is in his yard, behind the main menu or come in at the gate, a hen he comes close to goes off
        // from him in a flutter, a little way and no higher than his knee; and when he has gone from its ground it walks back
        // to its round. One that is clicked he walks up to and kicks (yardKick), and that one goes on pecking till he does:
        // it goes up head over heels, away from the boot, and comes down running on the same way.
        const h = yardHens[i], dt = clamp(T - h.t, 0, 0.1); h.t = T;
        const here = menu || (typeof vil !== 'undefined' && vil.inside === 'ludus' && !vil.leaving);
        let back = false;
        if (h.kick) {
          h.z += h.vz * dt; h.vz -= 300 * dt; h.spin += (h.vx > 0 ? 15 : -15) * dt;
          const nx = ox + h.x + h.vx * dt; if (nx < 14 || nx > 576) h.vx = -h.vx;      // off the wall of the yard
          h.x = clamp(nx, 14, 576) - ox; h.y = clamp(oy + h.y + h.vy * dt, GY + 6, YARD.H - 6) - oy;
          if (h.z <= 0 && h.vz < 0) { h.kick = false; h.z = 0; h.spin = 0; h.fly = HEN_FLY; h.vx = (h.vx > 0 ? 1 : -1) * 84; h.vy *= 0.5; }
        } else {
          const gx = ox + h.x - yardGuest.x, gy = (oy + h.y - yardGuest.y) * 1.6;
          if (here && h.fly <= 0 && Math.hypot(gx, gy) < 24 && !(yardGuest.kick && yardGuest.kick.hen === i)) { const way = Math.atan2(gy, gx || i - 1.5) + rand(-0.6, 0.6); h.fly = HEN_FLY; h.vx = Math.cos(way) * 84; h.vy = Math.sin(way) * 36; }
          if (h.fly > 0) { h.fly -= dt; h.x = clamp(ox + h.x + h.vx * dt, 14, 576) - ox; h.y = clamp(oy + h.y + h.vy * dt, GY + 6, YARD.H - 6) - oy; }
          else { const far = Math.hypot(h.x, h.y); back = far > 0.5 && (!here || Math.hypot(ox - yardGuest.x, (oy - yardGuest.y) * 1.6) > 40); if (back) { const st = Math.min(far, 17 * dt); h.x -= h.x / far * st; h.y -= h.y / far * st; } }
        }
        const air = h.kick, up = !air && h.fly > 0, hx = Math.round(ox + h.x), hy = oy + Math.round(h.y);
        // A low flutter, then a few quick steps with the wings folded.
        const lift = Math.sin(Math.PI * clamp((HEN_FLY - h.fly) / (HEN_FLY - 0.22), 0, 1));
        const by = hy - Math.round(air ? h.z : up ? 9 * lift : 0);
        const d = air || up ? (h.vx > 0 ? 1 : -1) : back ? (h.x > 0 ? -1 : 1) : rk ? (rx > hx ? 1 : -1) : round.d;
        const walking = !air && (up || back || rk > 0 || round.walking), peck = walking || air ? 0 : round.dip;
        const col = ['#f1ead8', '#9e4a25', '#e9b55c'][i];
        Object.assign(h, { hx, hy, by, col, walking, box: [hx - 6, by - 10, hx + 6, hy + 2], seen: performance.now() });      // where a click finds it
        things.push({ y: hy, draw: () => {
          const r = hy - by > 6 ? 2 : 4;
          R(hx - r, hy - 1, 2 * r, 2, 'rgba(65,37,19,.18)');
          yardHen(R, h, i, d, peck, T);
        } });
      }
      // the feathers a kick knocks out of a hen: up, then drifting down and lying a moment before they are gone
      const fd = clamp(T - yardFeathers.t, 0, 0.1); yardFeathers.t = T;
      yardFeathers.list = yardFeathers.list.filter(f => (f.age += fd) < 2.6);
      for (const f of yardFeathers.list) {
        if (f.z > 0 || f.vz > 0) {
          f.vz = Math.max(f.vz - 90 * fd, -10); f.z = Math.max(0, f.z + f.vz * fd);
          f.x += (f.vx + wx.gust * 8) * fd; f.vx *= 1 - 2 * fd;
        }
        const a = clamp((2.6 - f.age) / 0.6, 0, 1);
        things.push({ y: f.y, draw: () => { ctx.globalAlpha = a; yardFeather(R, f); ctx.globalAlpha = 1; } });
      }
    } else {
      yardFeathers.list.length = 0;
      for (const h of yardHens) { h.x = h.y = h.z = h.spin = h.fly = 0; h.kick = false; }
    }
    {                                           // the yard dog: lies before the barracks with his nose to its brazier, clear of where the men rest, of the pot and of the trough; lifts his head by day, sleeps at night
      const dx = 154, dy = GY + 25, awake = sky.night < 0.5;
      stands(dx - 14, dx + 14, dy);      // (he lies as long as his body and his legs out before and behind him)
      things.push({ y: dy, draw: () => {
        const cook = G.staff.cook && yardAgents.cook, hopeful = guestNear(dx, dy) || cook && !cook.n && !cook.moving;
        animal('hound', dx, dy, -1, { c: '#966442', seed: 1, lie: true, up: awake && (hopeful || Math.sin(T * 0.4) > 0.3), wag: awake && !!hopeful });
      } });
    }
  }
  {
    // the school's record, painted on a whitewashed board by the gate under a strip of tiles: a red stroke for each bout
    // won, in fives, with a gilt disc for every ten of them once there are more than the board has room for, a black one for
    // each lost, and a palm painted beside them while the men are on a run of wins
    things.push({ y: GY + 1, draw: () => { R(467, GY - 47, 36, 18, OUT); R(468, GY - 46, 34, 16, '#efe6cf'); R(468, GY - 46, 34, 1, '#fbf6ea'); R(468, GY - 31, 34, 1, '#cfc4a6'); R(469, GY - 45, 32, 1, '#a8261c'); R(469, GY - 32, 32, 1, '#a8261c');
      R(466, GY - 50, 38, 3, '#a8452e'); R(466, GY - 50, 38, 1, '#c9684a'); R(466, GY - 47, 38, 1, 'rgba(0,0,0,.25)');
      const tens = G.tally.wins > 20 ? Math.min(5, Math.floor(G.tally.wins / 10)) : 0, ones = tens ? G.tally.wins % 10 : G.tally.wins; for (let i = 0; i < tens; i++) { R(471 + i * 5, GY - 43, 3, 3, '#e8b545'); R(472 + i * 5, GY - 42, 1, 1, '#fff0b0'); }
      for (let i = tens ? 10 : 0; i < (tens ? 10 : 0) + ones; i++) R(471 + (i % 10) * 2 + Math.floor((i % 10) / 5) * 2, GY - 43 + Math.floor(i / 10) * 4, 1, 3, '#a8261c');
      for (let i = 0; i < Math.min(8, G.tally.losses); i++) R(471 + i * 2, GY - 35, 1, 2, '#2a1c14');
      if ((G.streak || 0) >= 2) { R(497, GY - 43, 1, 10, '#5d7f3f'); for (let q = 0; q < 4; q++) { R(495, GY - 43 + q * 2, 2, 1, '#6f8f48'); R(498, GY - 42 + q * 2, 2, 1, '#6f8f48'); } } } });
    // The little roof keeps the lamp alight even in the rain.
    if ((F.shrine | 0) >= 1) {
      const lv = F.shrine, x = SHRINE_X;
      fires.push([x, 103, 6 + lv * 2]);
      things.push({ y: GY, draw: () => {
        yardStill(ctx, yardShrine, x - 12, 78, 25, 32, lv);
        if (lv === 1) snowOn(x - 7, SHRINE_ROOF[lv] - 1, 15, 1, 1);
        else for (let i = 0; i < 3 + lv; i++) {
          const y = SHRINE_ROOF[lv] - 1 + i;
          snowOn(x - 2 * i - 1, y, 3, 1, 0);
          if (i) snowOn(x + 2 * i - 1, y, 3, 1, 0);
        }
        const tip = Math.round(Math.sin(T * 7)), h = Math.sin(T * 11) > 0 ? 3 : 2;
        R(x - 1, 102, 3, 2, '#ed6c20'); R(x, 104 - h, 1, h, '#ffcb40');
        R(x + tip, 103 - h, 1, 1, '#ff9431'); R(x, 103, 1, 1, '#fff8c0');
        if (typeof shadeHeat === 'function') shadeHeat(ctx, x, 104, 7, 16, 0.08);
      } });
    }
    // a well in the corner of the yard
    solid.push([540, 167, 562, 178]);
    things.push({ y: 176, draw: () => { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(538, 175, 26, 2); R(540, 166, 22, 10, '#b5aa94'); R(540, 166, 22, 2, '#d6ccb8'); R(543, 168, 16, 3, '#2a3a44'); for (let q = 0; q < 4; q++) R(541 + q * 6, 171, 1, 5, '#9a8e7c'); R(541, 150, 2, 16, '#6b4f2c'); R(559, 150, 2, 16, '#6b4f2c'); R(539, 148, 24, 3, '#7a5a34'); R(550, 151, 1, 10, '#c9b890'); R(548, 160, 5, 5, '#7a5a2a'); R(548, 160, 5, 1, '#5aa0d0'); } });
    // a mule at the rail by the gate, once there are stables to keep one
    if ((G.fac.stables || 0) >= 1) { stands(553, 586, GY + 9);
      stands(544, 553, GY + 9);
      things.push({ y: GY + 9, draw: () => {
        const groom = yardAgents.groom, fed = groom && groom.n === 1 && !groom.moving && Math.abs(groom.x - groom.tx) < 1;
        const frozen = snowK > 0.3, dip = fed ? 0.56 : frozen ? 0 : Math.sin(T * 0.66);
        R(556, 118, 3, 19, '#4c321d'); R(557, 118, 1, 19, '#bc8248'); R(556, 121, 3, 2, '#ddba75');
        stableTrough(R, 544, 136, T, frozen); snowOn(556, 117, 3, 1, 1);
        animal('mule', 572, GY + 9, -1, { seed: 3, load: 'cloth', on: stableTack, graze: dip > 0.65, over: 7, low: Math.round(clamp((dip - 0.45) * 45, 0, 9)) });
      } });
    }
    // someone sent by a patron waits inside the gate when you are asked for by name, or asked a favour
    { const asked = (G.contracts || []).find(c => c.asked), req = G.request && !G.request.done ? G.request : null, k = asked ? asked.patron : req ? req.patron : null;
      if (k && sky.night < 0.7) { const c = k === 'temple' ? '#f1ead8' : k === 'guild' ? '#c9a21e' : '#7a2a8a', gk = clamp((sky.night - 0.5) / 0.2, 0, 1), wx0 = Math.round(522 + 16 * gk), wy0 = Math.round(GY + 13 - 11 * gk);      // (he does not wait the night out: at dusk he goes out by the gate, and is back in the morning)
        stands(wx0 - 1, wx0 + 1, wy0);
        things.push({ y: wy0, draw: () => person(wx0, wy0, gk ? 1 : -1, { tunic: c, cloak: shade(c, 0.7), hair: '#2a1c14', item: 'scroll', hand: [4, -21], on: yardLetter, moving: gk > 0, walk: T * 8 }) });
        if (!gk) label(530, GY - 39, k === 'temple' ? $t('yard.drawYard.from_the_temple') : k === 'guild' ? $t('yard.drawYard.from_the_guild') : $t('yard.drawYard.from_the_magistrate')); } }
  }
  yardSel = null;
  // The light on the men at their training, as it is on men in a fight (sprLight, in combat.js). By day an edge of
  // sun down the side it is on, low and strong toward either end of the day, more from overhead at noon, and hardly
  // any under cloud; and their shadows are thrown away from it, to the left once the sun has crossed, as everyone
  // else's in the yard are, and short under cloud. After dark a little from the moon, cold, and from whatever is
  // burning near them, warm: the brazier, the torches at the gate, the lamp at the shrine. What comes after dark is
  // laid on when the dark has come down over the picture (manGlow, below), or the dark would take it.
  const manOver = Math.min(1, wx.over || 0), manLow = sky.sun ? clamp((sky.shadow.len - 2) / 12, 0, 1) : 0, rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join(',');
  const manShadow = { len: sky.sun ? Math.round(2 + (sky.shadow.len * (1 - manOver * 0.85) - 2) * sky.up) : 2, a: sky.sun ? sky.shadow.a : +(sky.shadow.a * 0.8).toFixed(3), dir: sceneSun };
  const manSun = sky.sun ? (() => { const a = (0.22 + 0.4 * manLow) * (1 - manOver * 0.85) * sky.up, c = rgbOf(mixHex(sky.sunCol, '#ffffff', 0.45)), top = 0.24 * (1 - manLow) * (1 - manOver * 0.7) * sky.up; return sceneSun > 0 ? { la: a, lc: c, ra: 0, rc: c, ta: top, tc: c } : { la: 0, lc: c, ra: a, rc: c, ta: top, tc: c }; })() : null;
  const men = [];      // each of them as he was drawn, for the light that is laid on him after dark
  // Everyone else in the yard is lit the same: the staff at their work, the master, whoever a patron has sent, the
  // men on the scaffolding (person: yardPerson, with the day's light on him, and kept for the light after dark).
  const people = [], person = (X, Y, d, o) => { const q = Object.assign({ light: manSun }, o); if (((wx.rain || 0) > 0.25 || (wx.snow || 0) > 0.25) && q.hood === undefined && q.tunic) q.hood = shade(q.tunic, 0.62); yardPerson(ctx, X, Y, d, q); people.push({ x: X, y: Y, d, o: q }); };
  // (and an animal of the yard is lit as they are: animal, which is yardAnimal)
  const animal = (kind, X, Y, d, o) => { const q = Object.assign({ light: manSun, T }, o); yardAnimal(ctx, kind, X, Y, d, q); people.push({ x: X, y: Y, d, o: q, kind }); };
  for (const [cx, cy] of cats) things.push({ y: cy, draw: () => {
    // On the sacks it stays put. On the ground it crosses the doorway and comes back before it sleeps.
    const t = T % (Math.PI * 8), u = cy === GY ? clamp(Math.min(t - 3, 12 - t), 0, 3) : 0;
    const x = cx - Math.round(u * 6), d = cy === GY && t >= 7.5 && t < 14 ? 1 : -1, moving = u > 0 && u < 3;
    animal('cat', x, cy, d, { c: '#b27342', seed: 9, moving, walk: (d < 0 ? u : 3 - u) * Math.PI * 2, lie: !guestNear(x, cy) && Math.sin(T * 0.25) < -0.4 });
  } });
  const manGlow = sp => {
    const n = sky.night, FIRE = '255,168,84', MOON = '150,172,240';
    let la = 0, lc = FIRE, ra = 0, rc = FIRE, ta = 0, tc = FIRE;
    if (sky.moon) { const a = 0.34 * n * (1 - manOver) * sky.up; if (sceneSun > 0) { la = a; lc = MOON; } else { ra = a; rc = MOON; } ta = 0.12 * n * (1 - manOver); tc = MOON; }
    for (const [fx, fy, r] of fires) {      // a flame: by how near he is to it, on the side of him it is on
      const dx = fx - sp.x, a = Math.min(0.6, 0.8 * n * clamp(1 - Math.hypot(dx, (fy - sp.y) * 1.3) / (60 + r * 3.5), 0, 1)); if (a < 0.04) continue;      // (no more than so much, however near: it is laid on as light, and a man a step from the brazier would burn white)
      if (dx < 0) { if (a > la) { la = a; lc = FIRE; } } else if (a > ra) { ra = a; rc = FIRE; }
      if (a * 0.5 > ta) { ta = a * 0.5; tc = FIRE; }
    }
    return la < 0.04 && ra < 0.04 && ta < 0.04 ? null : { la, lc, ra, rc, ta, tc };
  };
  const place = (g, x, y, o) => {
    if (!menu && typeof ui !== 'undefined' && g.id === ui.sel) yardSel = { id: g.id, x, y };      // where the man being read stands, for his master to walk over to
    things.push({ y, draw: () => {
      const sp = Object.assign({ x, y, facing: 1, g, team: 0, moving: false, walk: 0, clock: T + g.id, atkAnim: 0, flash: 0, down: false, snare: 0, shadow: manShadow, light: manSun }, o);
      if (!sp.sparring && !sp.engaged && (!sp.task || sp.task === 'idle') && guestNear(x, y) && !sp.moving && !sp.down && !sp.falling && !sp.windup && !sp.atkAnim) sp.facing = yardGuest.x > x ? 1 : -1;      // a man with nothing in his hands turns to his master when he comes by
      if (sp.task && !g.beast) yardUnarmed(sp, T);
      if (!bare && g.id === ui.sel) {
        for (const s of [-1, 1]) {
          R(x + s * 10 - 3, y, 7, 3, '#6f3916'); R(x + s * 10 - 3, y + 1, 7, 1, '#ffd066');
          R(x + s * 13, y - 1, 1, 3, '#ffe8a4');
        }
      }
      drawSprite(ctx, sp); men.push(sp);
      // In the dry the sand comes up under them: behind a man who runs, and from under the foot that goes forward when one strikes
      if (dusty && !sp.down && !sp.falling) {
        if (sp.task === 'run') { dustUp++; for (let q = 0; q < 3; q++) { const k = (T * 2.2 + q / 3 + g.id * 0.17) % 1; ctx.globalAlpha = 0.75 * (1 - k); R(x - sp.facing * (5 + k * 12), y - 1 - k * 5, 2 + Math.round(k * 3), 1 + Math.round(k * 2), '#f8ecca'); } ctx.globalAlpha = 1; }
        else if (sp.atkAnim > 0) { const k = 1 - sp.atkAnim; dustUp++; ctx.globalAlpha = 0.75 * (1 - k); R(x + sp.facing * (5 + k * 5), y - 1 - k * 4, 3 + Math.round(k * 4), 2 + Math.round(k), '#f8ecca'); R(x - sp.facing * (3 + k * 3), y - k * 2, 2 + Math.round(k * 2), 1, '#f8ecca'); ctx.globalAlpha = 1; }
      }
      if (sceneCold && !sp.down && !sp.falling && !g.beast) sceneBreath(ctx, x + sp.facing * 5, y - (sp.asleep ? 18 : 30), sp.facing, g.id * 37 + 11, !!sp.moving || !!sp.atkAnim);      // and the men at their training
    } });
    hit(x - 10, y - 46, x + 10, y + 10, { fighter: g.id });
  };
  // A few splinters from a struck post, or a glint as a partner catches the blow.
  const contact = (x, y, d, stroke, phase, post) => {
    if (phase < 0 || phase >= 1) return;
    things.push({ y: y + 0.1, draw: () => {
      const h = y - (YARD_HIT[stroke] || 21);
      if (phase < 0.35) { R(x - 2, h, 5, 1, '#fff5bc'); R(x, h - 2, 1, 5, '#fff5bc'); }
      for (let i = 0; i < 4; i++) {
        const r = 2 + phase * (6 + i * 2);
        R(x - d * r * (i % 2 ? 0.4 : 0.9), h - r * (i < 2 ? 1 : 0.3) + 7 * phase * phase, phase < 0.6 ? 2 : 1, 1, post ? '#f7cb76' : '#fff0bd');
      }
    } });
  };
  const sparPair = (pair, cx, y, turn) => {
    const side = Math.floor(turn) % 2, beat = turn % 1, d = side ? -1 : 1;
    const blow = beat < 0.32 ? { windup: true, windP: beat / 0.32 } : { atkAnim: Math.max(0, 1 - (beat - 0.32) / 0.44) };
    const guard = beat >= 0.32 ? Math.max(0, GUARD_JOLT - (beat - 0.32) * 1.4) : 0;
    // A short hook needs a step in where a thrust with a spear needs room. Crossed blades
    // are held nearer the body than a shield. Both men come back to their marks after the blow.
    const swing = Math.floor(turn / 2), stroke = (SWINGS[pair[side].cls] || SWINGS.murmillo)[swing % 2];
    const meet = (TITLE_REACH[stroke] || 40) - (pair[1 - side].cls === 'dimachaerus' ? 4 : 0);
    const step = poseEase(beat / 0.32) * poseEase((0.85 - beat) / 0.45);
    const gap = 22 + (meet / 2 - 22) * step, advance = step * 2;
    const stance = { sparring: true, engaged: 1 };
    if (menu) stance.shadow = { sil: true, dir: -1, len: 8, a: 0.3 };
    const guardX = cx + (gap + advance) * d;
    place(pair[side], cx - (gap - advance) * d, y, { facing: d, ...stance, swing, ...blow });
    place(pair[1 - side], guardX, y, { facing: -d, ...stance, guarding: beat > 0.12 && beat < 0.72, guard });
    if (!menu) contact(guardX - d * (pair[1 - side].cls === 'dimachaerus' ? 10 : 14), y, d, stroke, (beat - 0.32) / 0.15, false);
  };
  // On the title screen two fit men of this house take turns striking and catching a blow. The rest
  // have finished for the evening. Nobody's orders for the week are changed.
  const bout = menu ? G.roster.filter(g => !g.beast && canFight(g)).slice(0, 2) : [];
  if (bout.length === 2) sparPair(bout, 295, 164, T / 1.4);
  const by = k => G.roster.filter(g => !g.away && (g.injury > 0 ? 'hurt' : menu ? 'rest' : g.activity) === k && !(bout.length === 2 && bout.includes(g)));
  const hurt = by('hurt');
  hurt.forEach((g, i) => place(g, 186 + i * 20, 141 + (i % 2) * 5, { falling: true, down: true }));
  // Sixteen strides from flag to flag. They come back on the near side of the track.
  const runners = by('agi');
  runners.forEach((g, i) => {
    const p = ((T * 0.11 + i / runners.length + 0.13) % 1) * 2, f = p < 1 ? p : 2 - p;
    const lane = poseEase(0.5 - 4 * Math.sin(p * Math.PI));
    place(g, 150 + f * 300, 174 + lane * 8, { task: 'run', facing: p < 1 ? 1 : -1, moving: true, ph: p * 32 * Math.PI, amp: 300 * 0.46 / 32, beta: 0.46 });
  });
  by('teach').forEach((g, i) => {
    const row = Math.floor(i / 5), p = (T * 0.09 + (i % 5) * 0.08) % 1, f = p < 0.5 ? p * 2 : 2 - p * 2;
    place(g, 412 - 60 * (i % 5) - row * 30 - 38 * f, 160 + row * 14, { task: 'teach', facing: p < 0.5 ? -1 : 1, moving: true, ph: p * 16 * Math.PI });
  });
  // One man to a post. Whoever has no post or partner works through his two strokes
  // on the open sand. The first three lifting stones are over by the pit.
  const clear = posts.filter(([x]) => !hurt.length || x - 42 > 186 + (hurt.length - 1) * 20 + 12);
  const sp = by('spar'), pairs = Math.floor(sp.length / 2), skill = by('skl'), solo = skill.slice(clear.length).concat(sp.slice(pairs * 2));
  const lifting = by('str'), start = 298 + Math.max(0, lifting.length - 3) * 20 - 45 * pairs - 23 * solo.length;
  lifting.forEach((g, i) => place(g, i < 3 ? 134 - i * 40 : start - (lifting.length - i - 0.5) * 40, 173, { task: 'press' }));
  for (let i = 0; i < pairs; i++) sparPair(sp.slice(2 * i, 2 * i + 2), start + 45 + i * 90, 170 + (i % 2) * 5, T / 1.4 + i * 0.47);
  const drill = (g, index, post) => {
    const turn = T / 1.24 + g.id * 0.37, p = turn % 1, swing = Math.floor(turn);
    const stroke = (SWINGS[g.cls] || SWINGS.murmillo)[swing % 2], reach = (TITLE_REACH[stroke] || 40) - 15;
    const y = post ? post[1] + 1 : 171, reachOut = poseEase(p / 0.28) * poseEase((0.82 - p) / 0.42);
    const x = post ? post[0] - 31 + (31 - reach) * reachOut : start + pairs * 90 + index * 46 + 23;
    const blow = p < 0.28 ? { windup: true, windP: p / 0.28 } : { atkAnim: Math.max(0, 1 - (p - 0.28) / 0.45) };
    place(g, x, y, { facing: post || x < 300 ? 1 : -1, engaged: 1, swing, ...blow });
    if (post) contact(post[0] - 2, y, 1, stroke, (p - 0.28) / 0.18, true);
  };
  skill.slice(0, clear.length).forEach((g, i) => drill(g, i, clear[i]));
  solo.forEach((g, i) => drill(g, i));

    // The porter stands at the other post when the mule is at its trough.
    { const left = F.stables >= 1, px = left ? 513 : sky.night > 0.5 ? 560 : 556, py = GY + 3; stands(px - 1, px + 1, py);
      things.push({ y: py, draw: () => {
        const d = left ? 1 : -1, o = { tunic: '#865631', cloak: '#693029', hair: '#9a9a9a', item: 'staff' };
        if (sky.night > 0.5) {
          Object.assign(o, yardLamp(T, guestNear(px, py)));
          fires.push([px + (d > 0 ? 8 : -9), py + o.hand[1] + 8, 13]);
        }
        person(px, py, d, o);
      } }); }
    // On a week of games the town comes to look in, one man with a child on the sand before him.
    if (gamesNow && wx.rain < 0.3 && !(wx.snow > 0.3)) {
      [[541, GY + 1, -1, '#4a6a8a', '#2a1c14'], [547, GY + 2, -1, '#c9a21e', '#5a3a22'], [529, GY + 4, 1, '#8a3a5a', '#3a2a1c'], [523, GY + 6, 1, '#5f7f3f', '#c9c2b2']].forEach(([ox, oy, od, tc, hc], i) => {
        const up = Math.sin(T * 1.7 + i * 2.1) > 0.75 ? 1 : 0; stands(ox - 1, ox + 1, oy);
        things.push({ y: oy, draw: () => person(ox, oy - up, od, { tunic: tc, hair: hc, item: i === 3 ? 'staff' : i === 1 ? 'basket' : undefined }) }); });
      things.push({ y: GY + 8, draw: () => sceneChild(ctx, 533, GY + 8, 1, null, '#c9684a') });
    }
  // ---- people going about their day ----
  const dt = clamp(T - yardPrev, 0, 0.1); yardPrev = T;
  const night = sky.night > 0.6, snowing = wx.snow > 0.3, wetDay = wx.rain > 0.3 || snowing, folk = [];      // (snow keeps them under the eaves as rain does, and nobody lies down in it)
  // A cook coming back from the stores must go round the dog and the brazier. A carrier makes the same way
  // round the well. Find the corners only when they set off, as for the master himself.
  stands(132, 140, 151);
  things.push({ y: 151, draw: () => yardBrazier(ctx, R, T, wx, sky.night > 0.25, fires) });
  if (G.staff.faber) stands(494, 508, 180);
  const sendTo = (a, s, x) => {
    a.tx = x; a.ty = s.y;
    if (typeof floorRoute !== 'function') return;
    // Leave a dot at corners for the last half step and for rounding the feet to the sand.
    // The pig will have moved by the time they get to the garden. Leave it its whole run.
    const edges = solid.map(([l, t, r, b]) => [l - 1, t - 1, r + 1, b + 1]);
    if (F.stores >= 3) edges.push([374, 139, 410, 146]);
    const shut = (x, y) => guestIn(edges, x, y);
    if (shut(x, s.y)) a.tx = s.x;
    a.way = floorRoute(shut, { x0: 2, x1: 590, top: GY + 1, foot: GUEST_FOOT, C: 4 }, a.x, a.y, a.tx, a.ty);
    const end = a.way.pop();
    if (end) { a.tx = end.x; a.ty = end.y; }
  };
  // Is the master of the school standing near this spot? (Then whoever is there, and is not busy, turns to him.)
  const guestNear = (x, y) => (menu || (typeof vil !== 'undefined' && vil.inside === 'ludus' && !vil.leaving)) && Math.abs(yardGuest.x - x) < 44 && Math.abs(yardGuest.x - x) > 3 && Math.abs(yardGuest.y - y) < 26;
  const staffer = (key, look, route, speed, off) => {
    const done = night || !!(off && off.now), home = off ? off.n : Math.max(0, route.findIndex(s => s.gone)), fresh = !yardAgents[key];
    const a = yardAgent(key, route[done ? home : 0].x, route[done ? home : 0].y);
    if (fresh && done) a.n = home;
    // At dusk he heads straight back to his station, or leaves through the gate.
    if (a.n >= route.length || (done && a.n !== home)) { a.n = home; sendTo(a, route[home], route[home].x); a.wait = 4; }
    if (a.way && a.way.length) {
      if (Math.hypot(a.tx - a.x, a.ty - a.y) <= 0.8) a.way.length = 0;
      while (a.way.length && Math.hypot(a.way[0].x - a.x, a.way[0].y - a.y) <= 0.8) a.way.shift();
    }
    if (agentMove(a, dt, done && off ? 22 : speed || 16, a.way && a.way[0])) {
      a.n = done ? home : (a.n + 1) % (off ? off.n : route.length);
      const s = route[a.n];
      if (!done) sendTo(a, s, s.x + (a.n && !s.pose && !s.gone ? rand(-3, 3) : 0));
      a.wait = done ? 4 : rand(s.wait * 0.7, s.wait * 1.3);
    }
    const s = route[a.n], there = !a.moving && Math.hypot(a.x - a.tx, a.y - a.ty) <= 0.8;
    if (there) { a.x = a.tx; a.y = a.ty; }
    if (s.gone && there) return;
    folk.push(a);
    // Whoever takes a post has the hair and complexion of his portrait, even when the post changes hands.
    const post = G.staff[key];
    if (post && typeof folkFace === 'function') {
      if (!a.portrait || a.name !== post.name || a.saga !== post.saga) {
        a.name = post.name; a.saga = post.saga;
        a.portrait = post.saga && FOLK_SAGA[post.saga] || folkFace(post.name, key);
      }
      look.hair = a.portrait.hair; look.skin = a.portrait.skin;
    }
    // He looks up from his work when the master comes by, without turning the tool in his hands.
    const work = there && s.pose ? s.pose() : null, near = there && guestNear(a.x, a.y), toward = yardGuest.x > a.x ? 1 : -1;
    const d = !there ? a.face : near && !work ? toward : s.face || a.face;
    const o = Object.assign({ moving: a.moving, walk: a.walk, item: s.item, staff: true, turn: near && d !== toward }, look, work);
    // What he wears stays on when he picks up a tool.
    if (look.on && work && work.on) o.on = (P, A, arm) => { look.on(P, A, arm); work.on(P, A, arm); };
    things.push({ y: a.y, draw: () => person(Math.round(a.x), Math.round(a.y), d, o) });
  };
  const hurtMen = by('hurt');
  if (G.staff.cook) staffer('cook', { tunic: '#a0623a', apron: '#f2ecd8', hair: '#5a3a22', on: wetDay ? null : (P, A) => {
    P(-3, -38, 6, 3, '#dfd5b8'); P(-4, -36, 8, 2, '#f8efd3'); P(-5, -35, 2, 4, '#dfd5b8');
    A(-3, -35, 7, 1, '#b8936c'); A(-5, -34, 1, 3, '#b8936c');
  } }, [
    { x: 100, y: 165, wait: 12, item: 'ladle', face: 1, pose: () => yardLadle(T) }, { x: 64, y: GY + 9, wait: 3, item: 'pot' },
    { x: 366, y: GY + 10, wait: 5, item: 'pot', face: -1 }, { x: 264, y: GY + 9, wait: 2.5, item: 'basket' }]);
  if (G.staff.medicus) staffer('medicus', { tunic: '#f2ecd8', cloak: '#899e8a', hair: '#3a2a1c' }, [
    { x: 203, y: GY + 5, wait: 7, item: 'bag', face: -1 },
    hurtMen.length ? { x: 176, y: 144, wait: 4, item: 'bag', face: 1, pose: () => ({ hand: [9, -18], face: 'down' }) } : { x: 96, y: GY + 9, wait: 3, item: 'bag' }]);
  if (G.staff.scout) staffer('scout', { tunic: '#8a7a5a', cloak: '#546434', boots: '#4b3324', hair: '#2a1c14', on: wetDay ? null : (P, A) => {
    strawHat(P, A); P(-3, -40, 5, 2, '#9b7235'); A(-3, -38, 7, 1, '#5e4829');
  } }, [
    { x: 311, y: GY + 8, wait: 7, item: 'scroll', face: 1 }, { x: 537, y: GY + 2, wait: 9, gone: true },
    { x: 496, y: GY + 8, wait: 3, item: 'scroll', face: -1 }, { x: 112, y: GY + 10, wait: 4, item: 'scroll' }]);
  const instruct = () => ({ far: [11, Math.sin(T * 3) > 0.4 ? -30 : -24] });
  if (G.staff.doctore) staffer('doctore', { tunic: '#8a3a2a', stripe: '#d79c47', boots: '#58321c', hair: '#c9c2b2' },
    [{ x: 154, y: 138, wait: 4, item: 'staff', face: 1, pose: () => night ? { face: 'down' } : instruct() }].concat(posts.map((p, i) => ({ x: p[0] + (i % 2 ? 30 : -30), y: p[1] + 4, wait: 5, item: 'staff', face: i % 2 ? -1 : 1, pose: instruct }))), 13);
  if (G.staff.unctor) staffer('unctor', { tunic: '#4a8192', hair: '#2a1c14', on: (P, A) => {
    P(-4, -27, 6, 2, '#ede8d0'); P(-3, -26, 2, 10, '#ede8d0'); A(-3, -18, 2, 1, '#4a8192');
  } }, [
    { x: 276, y: GY + 6, wait: 6, item: 'bucket', face: -1 }, { x: 60, y: GY + 11, wait: 4, item: 'bucket' }, { x: 230, y: 158, wait: 3, item: 'bucket' }], 14);
  if (G.staff.dispensator) staffer('dispensator', { tunic: '#c9bda6', stripe: '#563b68', hair: '#c9c2b2', on: (P, A) => {
    P(5, -25, 6, 8, '#704125'); A(6, -24, 4, 6, '#d9aa61'); A(6, -23, 3, 1, '#77502c'); A(6, -21, 2, 1, '#77502c');
    P(7, -21, 1, 5, '#573623');
  } }, [
    { x: 339, y: GY + 8, wait: 6, item: 'scroll', face: 1, pose: () => ({ face: 'down' }) }, { x: 442, y: GY + 10, wait: 5, item: 'scroll', face: 1 }, { x: 514, y: GY + 11, wait: 4, item: 'scroll', face: 1 }], 11);
  if (G.staff.faber) {
    // The smith rivets a buckle on his little bench beside the rack. The hammer meets the iron at half a stroke.
    const swing = (T * 0.9 + 0.5) % 1;
    let working = false;
    staffer('faber', { tunic: '#784630', apron: '#3c2720', hair: '#8a8a8a', skin: '#c9966c' }, [
      { x: 486, y: 181, wait: 12, item: 'sword', face: 1, pose: () => {
        if (night) return { item: null, sit: true, hand: Math.sin(T * 1.5) > 0.6 ? [4, -24] : [7, -14], cup: '#ae623c' };
        working = true;
        return { item: 'hammer', swing, tap: true, tongs: 8, face: 'down' };
      } },
      gl >= 1 ? { x: 475, y: 158, wait: 4, item: 'sword', face: -1 } : { x: 300, y: GY + 12, wait: 3, item: 'sword' }], 13);
    things.push({ y: 180, draw: () => {
      thrown(495, 180, 12, 15);
      R(495, 171, 12, 9, '#5e381e'); R(496, 171, 7, 8, '#a36437'); R(498, 171, 2, 8, '#c28242'); R(495, 174, 12, 2, '#423230');
      R(496, 168, 10, 4, '#464447'); R(493, 165, 16, 4, '#6c6b6c'); R(493, 165, 16, 1, '#bfc0bd'); R(509, 165, 3, 2, '#919295');
      if (working) {
        R(494, 163, 9, 2, '#b66727'); R(497, 163, 3, 1, '#ffdb71');
        if (swing >= 0.5 && swing < 0.68) for (let i = 1; i <= 4; i++) {
          const t = (swing - 0.5) * 6;
          R(500 + t * i * 3, 162 - t * (20 - i * 3) + 8 * t * t, 1, 1, '#ffdf82');
        }
      } else { R(497, 164, 10, 1, '#794425'); R(503, 161, 4, 4, '#81838b'); R(503, 161, 4, 1, '#d2cfbd'); }
    } });
  }
  const sweep = (x, y) => ({ x, y, wait: 3, item: 'broom', pose: () => yardSweep(T) });
  staffer('sweeper', { tunic: '#9c7548', hair: '#3a2a1c' }, [
    sweep(40, GY + 14), sweep(112, GY + 15), sweep(164, GY + 13), sweep(84, GY + 16),
    { x: 537, y: GY + 2, wait: 4, item: 'broom', gone: true }], 9, { n: 4, now: wetDay });
  staffer('carrier', { tunic: '#548595', stripe: '#e7d395', hair: '#2a1c14', skin: '#c9966c' }, [
    { x: 571, y: 181, wait: 4, item: 'bucket', face: -1 }, { x: 199, y: 170, wait: 3, item: 'bucket', face: -1, pose: () => yardPail(T) }, { x: 262, y: GY + 9, wait: 3, item: 'bucket', face: 1 },
    { x: 537, y: GY + 2, wait: 4, gone: true }], 15, { n: 3, now: snowing });
  if ((F.stables | 0) >= 1) {
    // When the mews goes up the groom steps aside, even if he was already at the last door.
    const end = STABLE_X + STABLES[F.stables].w + (F.eagle ? 6 : -4);
    if (yardAgents.groom && !yardAgents.groom.n) yardAgents.groom.tx = end;
    staffer('groom', { tunic: '#af7437', apron: '#6e4229', boots: '#57351e', hair: '#5a3a22', on: wetDay || night ? null : strawHat }, [
      { x: end, y: GY + 6, wait: 7, item: 'bucket', face: -1 },
      { x: 539, y: GY + 13, wait: 5, item: 'sack', face: 1, pose: () => ({ hand: [9, -20 + Math.round(Math.sin(T * 4))], face: 'down' }) },
      { x: 500, y: GY + 8, wait: 4, item: 'basket', face: -1 }], 13);
  } else delete yardAgents.groom;
  if (F.baths >= 1) staffer('stoker', { tunic: '#654534', apron: '#362622', hair: '#1c1310', skin: '#c9966c' }, [
    { x: BATH_X - 5, y: GY + 10, wait: 9, item: 'basket', face: 1, pose: () => {
      const pull = Math.round(2 * Math.sin(T * 3));
      return { hand: [5 + pull, -17], face: 'down', held: { to: [11 + pull, -12], c: '#392f2d', tip: '#e66a25' } };
    } }, { x: 468, y: GY + 9, wait: 3, item: 'basket', face: 1 }], 13);
  else delete yardAgents.stoker;

  // resting fighters fill their day: a nap in the shade, a drink at the baths, a word with a friend,
  // a look at the men training. At night they sleep by the brazier; in rain they keep under the eaves.
  const seen = {}, resters = by('rest');
  resters.forEach((g, i) => {
    const room = G.roster.indexOf(g), hx = barracksBay(F.barracks, room), hy = room < BARRACKS[F.barracks].bays ? 139 : 151;
    const key = 'g' + g.id, a = yardAgent(key, hx, hy);
    seen[key] = 1; a.home = [hx, hy]; if (a.mate && !seen['g' + a.mate.gid] && !yardAgents['g' + a.mate.gid]) a.mate = null;
    if (agentMove(a, dt, 14)) {
      if (a.next) { a.act = a.next; a.next = null; a.wait = a.hold; }             // arrived: do what he came for
      else {
        const go = (x, y, act, hold) => { a.tx = x; a.ty = y; a.next = act; a.hold = hold; a.act = 'walk'; a.wait = 0; a.mate = null; };
        // no more than two wander off at once, so the yard never knots up
        const away = resters.filter(o => { const b = yardAgents['g' + o.id]; return b && b !== a && Math.hypot(b.tx - b.home[0], b.ty - b.home[1]) > 4; }).length;
        const r = away >= 2 ? Math.random() * 0.46 : Math.random();
        if (night && !snowing) go(hx, hy, 'nap', 6);
        else if (wetDay || r < 0.28) go(hx, hy, 'idle', rand(3, 7));
        else if (r < 0.46 && !(wx.white > 0.3)) go(hx, hy, 'nap', rand(8, 14));
        else if (r < 0.66) go(238 + rand(0, 46), GY + 8 + rand(0, 5), 'drink', rand(3, 5));
        else if (r < 0.84) go(146 + (i % 4) * 15 + rand(0, 5), 160 + (i % 3) * 6, 'watch', rand(4, 8));
        else {
          const mate = resters.map(o => yardAgents['g' + o.id]).find(b => b && b !== a && b.act === 'idle' && !b.moving);
          if (mate) { go(mate.x + 13, mate.y, 'chat', 6); a.mate = mate; mate.act = 'chat'; mate.mate = a; mate.wait = 11; }
          else go(hx, hy, 'idle', rand(2, 4));
        }
      }
    }
    folk.push(a);
    const x = Math.round(a.x), y = Math.round(a.y), toMate = a.mate ? (a.mate.x > a.x ? 1 : -1) : 1;
    const speaking = !a.moving && a.act === 'chat' && (Math.floor(T * 0.8) + (toMate === 1 ? 1 : 0)) % 2;
    if (a.moving) place(g, x, y, { task: 'walk', facing: a.face, moving: true, ph: a.walk * 0.98 });
    else place(g, x, y, { task: a.act, facing: toMate, speaking });
    if (!a.moving && a.act === 'nap') late.push(() => { const p = (T * 0.7 + g.id * 0.3) % 1; ctx.globalAlpha = 1 - p; provText(ctx, 'Z', x + 9 + p * 5, y - 30 - p * 10, '#f2e6cc'); ctx.globalAlpha = 1; });
    if (speaking) things.push({ y: y + 1, draw: () => {
      const u = x + toMate * 4;
      R(u - 5, y - 49, 11, 7, '#271812'); R(u - 4, y - 48, 9, 5, '#ffeeca'); R(u, y - 43, 2, 2, '#ffeeca');
      for (let k = 0; k < 3; k++) R(u - 3 + k * 3, y - 45 - (Math.floor(T * 5) % 3 === k ? 1 : 0), 1, 1, '#5a351c');
    } });
  });
  // Only a resting fighter has a cell to go home to. The groom also starts with g and must finish his round.
  for (const k of Object.keys(yardAgents)) if (yardAgents[k].home && !seen[k]) delete yardAgents[k];


  // A pigeon takes fright at the master of the school as well as the men crossing the sand.
  const masterHere = menu || (typeof vil !== 'undefined' && vil.inside === 'ludus' && !vil.leaving);
  yardFlock(R, things, T, dt, perches, birdNight >= 0.5 || wx.rain > 0.2 || snowing, (x, y) => {
    const close = a => Math.hypot(a.x - x, a.y - y) < 20;
    return (masterHere && close(yardGuest)) || folk.some(close);
  });
  // the master, in at the street gate: over to the man whose dossier is open, or else by the gate with his thumbs in his belt.
  // Behind the main menu he is always in his yard, and goes wherever in it he is sent (titlewalk, main.js).
  if (menu || (typeof vil !== 'undefined' && vil.inside === 'ludus')) {
    const Gs = yardGuest, came = menu ? 'menu' : vil.insideT; if (Gs.token !== came) { Gs.token = came; Gs.x = 537; Gs.y = GY + 8; Gs.d = -1; Gs.t = T; Gs.walk = 0; Gs.goal = null; Gs.sel = null; Gs.rk = null; }
    if (!menu) { const sel = (ui.school ? 's' : 'm') + ui.sel; if (Gs.sel !== sel) { if (Gs.sel !== null) Gs.goal = null; Gs.sel = sel; } }      // another man's dossier opened: he leaves where he was sent (see sceneWalk, places.js) and goes over to him
    const gdt = clamp(T - Gs.t, 0, 0.1); Gs.t = T;
    const lv = !menu && vil.leaving && vil.leaving.key === 'ludus' ? vil.leaving : null;      // sent somewhere else: straight down out of the foot of the picture at a good pace, as every place is left (YARD_OFF; see village.js)
    const goal = lv ? null : Gs.goal || null;                                    // sent to a spot in the yard by a click on it: he goes there, and waits
    const who = !menu && yardSel && yardSel.id === ui.sel && !ui.school && !lv && !goal ? yardSel : null, tx = lv ? Gs.x : goal ? goal.x : who ? who.x + (who.x > 300 ? 17 : -17) : 492, ty = lv ? YARD_OFF : goal ? goal.y : who ? clamp(who.y + 3, GY + 6, YARD.H - 6) : GY + 12;
    // the way there, round the well and the rack of arms (worked out afresh only when where he is going changes); and he leaves by the foot of the picture, round them too
    const rk = lv ? 'foot' : Math.round(tx) + ':' + Math.round(ty); if (Gs.rk !== rk) { Gs.rk = rk; Gs.route = guestRoute('ludus', YARD_GUEST, Gs.x, Gs.y, tx, lv ? GUEST_FOOT : ty); if (lv) { const end = Gs.route[Gs.route.length - 1] || Gs; Gs.route.push({ x: end.x, y: YARD_OFF }); } }
    const way = Gs.route || [], to = way[0] || Gs, gx = to.x - Gs.x, gy = to.y - Gs.y, far = Math.hypot(gx, gy), moving = way.length > 0;
    if (lv) { vil.sceneT = performance.now(); if (!lv.pace) { lv.pace = 58 * LEAVE_PACE; lv.need = routeLength(Gs, way) / lv.pace; } if (!moving) lv.out = true; }
    if (moving) { const st = (lv ? lv.pace : 58) * gdt; if (far <= st) { Gs.x = to.x; Gs.y = to.y; way.shift(); } else { Gs.x += gx / far * st; Gs.y += gy / far * st; } if (Math.abs(gx) > 0.5) Gs.d = gx > 0 ? 1 : -1; Gs.walk += gdt * 11 * (lv ? LEAVE_PACE : 1); if (goal) guestSteps(Gs, gdt); } else if (!goal) Gs.d = who ? (who.x > Gs.x ? 1 : -1) : -1;
    // Sent to kick a hen (yardKick): once he is still beside it he turns to it and kicks, and the hen goes up at the moment
    // his foot is out (henKick); if it has gone on from where he was sent he goes after it, three times at most. Sent
    // anywhere else, he forgets it.
    const K = Gs.kick;
    if (K && (Gs.goal !== K.goal || lv || !yardHens[K.hen].box)) Gs.kick = null;
    else if (K && !moving) {
      const h = yardHens[K.hen];
      if (K.t0 === undefined) {
        if (!h.kick && h.hx !== undefined && Math.abs(h.hx - Gs.x) < 15 && Math.abs(h.hy - Gs.y) < 7) { K.t0 = T; Gs.d = h.hx > Gs.x ? 1 : -1; }
        else { const to = K.tries++ < 3 && performance.now() - h.seen < 1000 ? henSpot(h) : null; if (to) Gs.goal = K.goal = to; else Gs.kick = null; }
      } else {
        const k = (T - K.t0) / 0.45;
        if (!K.hit && k >= 0.4) { K.hit = true; henKick(h, Gs.d); }
        if (k >= 1) Gs.kick = null; else K.k = k;
      }
    }
    if (goal && moving && !Gs.kick) things.push({ y: goal.y - 0.5, draw: () => { ctx.globalAlpha = 0.45 + 0.35 * Math.sin(T * 6); R(goal.x - 4, goal.y - 1, 9, 2, '#f5d584'); R(goal.x - 2, goal.y - 2, 5, 4, '#f5d584'); ctx.globalAlpha = 1; } });      // where he has been sent, marked on the sand
    const X = Math.round(Gs.x), Y = Math.round(Gs.y), d = Gs.d * (!moving && !who && !lv && !Gs.kick && guestGlance(T) ? -1 : 1);      // with nothing to do he looks about him now and then
    const kick = Gs.kick && Gs.kick.t0 !== undefined ? Gs.kick.k || 0 : undefined;
    things.push({ y: Y, draw: () => person(X, Y, d, yardMaster(who, X, Y, d, moving, Gs.walk, kick)) });
  }
  // Keep the whole comparison clear of builders, including the carpenters on the sand.
  if (!(typeof ui !== 'undefined' && ui.upshow)) {
    const work = (keys, x, y, w, foot, ground) => {
      if (worksOn(keys) || dustOn(keys) >= 0) things.push({ y: foot + 0.6, draw: () =>
        sceneWork(ctx, T, keys, x, y, w, foot - y, { person, ground, gust: wx.gust }) });
    };
    for (const h of yardHits) if (h.fac) {
      const keys = h.fac === 'stables' ? ['stables', 'eagle'] : [h.fac];
      work(keys, Math.round(h.x0), Math.round(h.y0), Math.round(h.x1 - h.x0), GY);
    }
    if (F.shrine) work(['shrine'], SHRINE_X - 12, SHRINE_ROOF[F.shrine], 25, GY);
    work(['ground'], 276, GY - 4, 46, GY + 20, true);
  }
  yardSolid = solid;
  things.sort((a, b) => a.y - b.y).forEach(o => o.draw());
  // and where several are at it at once the dust hangs over the ground, a thin pale haze that leans with the wind
  if (dustUp >= 2 && sky.night < 0.5) { const a = Math.min(0.1, 0.022 * dustUp) * (1 - sky.night * 2), ln = Math.round((wx.gust || 0) * 14);
    for (let q = 0; q < 4; q++) { const cy = 146 + q * 8, hw = 70 + q * 14 + Math.round(Math.sin(T * 0.5 + q) * 6); ctx.fillStyle = `rgba(240,222,176,${(a * (q % 2 ? 1 : 0.7)).toFixed(3)})`; ctx.fillRect(300 - hw + ln * (4 - q) / 2 + Math.round(Math.sin(T * 0.3 + q * 2) * 5), cy, hw * 2, 5); } }

  // ---- the light of the hour over everything below the sky, then what glows in the dark ----
  if (sky.tint !== '#ffffff') {
    const m = yardMask.getContext('2d');             // the tint colour, cut to the shape of the scene
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over';
    m.fillStyle = sky.tint; m.fillRect(0, 0, cv.width, cv.height);
    // (After dark the dark is not laid flat: a warm hole is let into it wherever something burns, so that by the brazier,
    // under the torches of the gate, round a lit window and before the door of a lit cell the sand, the walls and the
    // men are seen in their own colours, and the rest of the yard is dark. Each: x, y, how far it reaches, how much of
    // the dark it takes off, how flat it lies.)
    if (sky.night > 0.25) { const la = Math.min(1, (sky.night - 0.25) * 2), lit = [];
      if (infirmaryLamp) lit.push([infirmaryLamp, 109, 23, 0.95, 1], [infirmaryLamp, GY + 3, 19, 0.5, 0.5]);
      for (const [lx, ly] of lights) lit.push([lx + 3, ly + 3, 17, 0.85, 1], [lx + 3, GY + 6, 26, 0.7, 0.5]);
      for (const dx of doors) if (dx != null) lit.push([dx, GY - 6, 15, 0.7, 1], [dx, GY + 7, 26, 0.85, 0.5]);
      for (const [fx, fy, r] of fires) { const k = 1 - wx.rain * 0.25, fr = r + Math.sin(T * 7 + fx) * 1.2; lit.push([fx, fy, fr * 1.5, 0.9 * k, 1]); if (fy > GY - 40) lit.push([fx, Math.max(GY + 8, fy + 14), fr * 2.2, 0.85 * k, 0.5]); }      // (what burns high over the wall throws nothing on the sand)
      m.setTransform(YARD.S, 0, 0, YARD.S, 0, 0);
      for (const [lx, ly, r, k, flat] of lit) { const a = k * la, g = m.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, 'rgba(255,224,168,' + a.toFixed(3) + ')'); g.addColorStop(0.5, 'rgba(255,208,144,' + (a * 0.6).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,196,124,0)');
        m.save(); m.translate(lx, ly); m.scale(1, flat); m.fillStyle = g; m.fillRect(-r, -r, r * 2, r * 2); m.restore(); }
      m.setTransform(1, 0, 0, 1, 0, 0); }
    m.globalCompositeOperation = 'destination-in'; m.drawImage(yardLayer, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(yardMask, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx = main;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(yardLayer, 0, 0);
  ctx.setTransform(YARD.S, 0, 0, YARD.S, 0, 0);
  if (sky.night > 0.05) {
    const n = sky.night;
    ctx.globalAlpha = n; for (const [lx, ly] of lights) { R(lx, ly, 6, 7, '#ffd27a'); R(lx + 3, ly, 1, 7, '#b8802e'); } ctx.globalAlpha = 1;
    for (const [lx, ly] of lights) { sceneGlow(ctx, lx + 3, ly + 3, 12, '255,190,90', 0.3 * n); }      // (the halo of a lit window: small, since what it lights is lit already)
    for (const [fx, fy] of fires) sceneMoths(ctx, T, fx, fy - 6, n);
    for (const dx of doors) if (dx != null) sceneGlow(ctx, dx, GY - 4, 9, '255,185,100', 0.2 * n);
    for (const [fx, fy, r] of fires) {
      const k = (0.85 + Math.sin(T * 8 + fx) * 0.15) * n;
      sceneGlow(ctx, fx, fy, r * 0.7, '255,150,60', 0.36 * k * (1 - wx.rain * 0.25));
    }
    // and the edge of moon or of fire on everyone in the yard, the men at their training and the rest (manGlow).
    // Whoever stands in front of one of them is in front of the light on him as well: it is kept off where they are.
    const all = men.map(sp => ({ x: sp.x, y: sp.y, glow: L => drawSprite(ctx, Object.assign({}, sp, { light: L, lightOnly: true })) }))
      .concat(people.map(p => ({ x: p.x, y: p.y, glow: L => { const own = Object.assign({}, p.o, { light: L, lightOnly: true }); if (p.kind) yardAnimal(ctx, p.kind, p.x, p.y, p.d, own); else yardPerson(ctx, p.x, p.y, p.d, own); } })));
    ctx.globalCompositeOperation = 'lighter';
    for (const m of all) {
      const L = manGlow(m); if (!L) continue;
      const before = all.filter(q => q !== m && q.y > m.y && q.y - m.y < 40 && Math.abs(q.x - m.x) < 30);
      if (before.length) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 590, YARD.H); for (const q of before) ctx.rect(Math.round(q.x) - 11, Math.round(q.y) - 44, 22, 44); ctx.clip('evenodd'); }
      m.glow(L);
      if (before.length) ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const [fx, fy] of fires) sceneSparks(ctx, T, fx, fy - 4, wx);
  // (and water comes off the eaves in the rain, and a while after it: a drop at a time along each roof, and a splash where it lands)
  sceneWet(ctx, T, sky, wx, GY, lights.map(l => [l[0] + 3, l[1] + 3]).concat(fires.map(f => [f[0], f[1]])), casts.map(([bx, bw, bh]) => [bx - 3, bw + 6, GY - bh]), false, men.map(sp => [sp.x, sp.y]).concat(people.map(p => [p.x, p.y])));
  if (wx.rain > 0) {
    sceneRain(ctx, 590, 190, T, wx.rain, 170, { gy: GY + 4, bottom: YARD.H - 2, part: 1 });
    if (wx.rain > 0.8 && T % 13 < 0.1 && sceneSeason() !== 2) { ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(0, 0, 590, 190); }
    sceneStorm(ctx, 590, 190, T, wx);
  }
  if (wx.gust > 0) {                             // sand and leaves on the wind
    ctx.fillStyle = `rgba(245,228,185,${(0.45 * wx.gust).toFixed(3)})`;
    for (let i = 0; i < 16; i++) ctx.fillRect(Math.floor((i * 83 + T * 170) % 660 - 40), GY + 6 + (i * 37) % 54, 10 + (i % 3) * 5, 1);
    ctx.globalAlpha = wx.gust;
    for (let i = 0; i < 5; i++) R((i * 211 + T * 120) % 640 - 20, GY + 22 + (i * 23) % 30 - Math.abs(Math.sin(T * 5 + i)) * 8, 2, 1, i % 2 ? '#6f8a3a' : '#a8722e');
    ctx.globalAlpha = 1;
  }
  sceneSnow(ctx, 590, 190, T, wx.snow);
  sceneAir(ctx, T, sky, wx, GY, false);
  if (typeof isGamesDay === 'function' && isGamesDay()) sceneBunting(ctx, T, 168, 500, 60, wx);
  sceneGrade(ctx, sky, wx);
  { const bodies = sceneBodies || []; sceneBodies = null; ctx = signsBegin(main); late.forEach(f => f()); ctx = signsEnd(main, ctx, bodies); }      // (what is written over the yard, behind whoever stands in it)
  if (!bare) yardNames(ctx, R, men, signs, ui.sel, showLabels);
  sceneVignette(ctx, 590, 190, 0.3);
}

// The night that goes over the pictures when a day is ended: a second of dusk, dark with a few stars, and dawn. Painted
// over the picture of the place and over the map of the town alike (ui.turnAt is when the day was ended).
function dayTurn(ctx, w, h) {
  if (typeof ui === 'undefined' || !ui.turnAt) return;
  const p = (performance.now() - ui.turnAt) / 1000;
  if (p < 0 || p >= 1) return;
  const a = Math.pow(Math.sin(p * Math.PI), 0.8);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(' + (p < 0.5 ? '44,26,52' : '20,26,56') + ',' + (0.8 * a).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h);      // dusk is warm, the small hours cold
  if (a > 0.6) { ctx.fillStyle = 'rgba(255,250,225,' + ((a - 0.6) * 2).toFixed(3) + ')'; for (let i = 0; i < 26; i++) ctx.fillRect((i * 97 + 31) % w, (i * 53 + 11) % Math.round(h * 0.55), 1, 1); }
}

// ---------- the season, in the pictures ----------
// Which season it is (0 spring, 1 summer, 2 autumn, 3 winter: see seasonNo in sim.js), and a colour of the green
// country turned to it: drier in summer, rust in autumn, pale under frost in winter.
const sceneSeason = () => typeof seasonNo === 'function' && typeof G !== 'undefined' && G ? seasonNo(G.day) : 0;
const seasonHex = (c, se, k) => se === 1 ? mixHex(c, '#b8ac5c', 0.14 * (k || 1)) : se === 2 ? mixHex(c, '#b8802f', Math.min(0.8, 0.34 * (k || 1))) : se === 3 ? mixHex(c, '#e2e8ec', Math.min(0.8, 0.42 * (k || 1))) : c;
// What lies on the ground of a place out of doors, from the foot of its wall (y) down: petals in spring, leaves in
// autumn with a few still coming down, frost in winter.
function sceneLitter(ctx, T, y, se) {
  const R = (x, yy, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(yy), w, h); }, deep = Math.max(8, 186 - y);
  if (se === 0) for (let i = 0; i < 16; i++) R((i * 151 + 40) % 580, y + 6 + (i * 43) % deep, 1, 1, i % 2 ? '#f8e0e8' : '#ffffff');
  if (se === 2) {
    for (let i = 0; i < 54; i++) R((i * 109 + 13) % 586, y + 3 + (i * 31) % deep, 2, 1, ['#c9822e', '#a8562a', '#d9a23a', '#8a5a26'][i % 4]);
    for (let i = 0; i < 6; i++) R((i * 173 + 60) % 560 + 8, y - 1, 3, 1, i % 2 ? '#c9822e' : '#a8562a');                                 // drifted against the wall
    for (let i = 0; i < 4; i++) { const p = (T * 0.09 + i * 0.27) % 1; R((i * 157 + 70 + p * 60 + Math.sin(p * 9 + i) * 6) % 590, y - 70 + p * (70 + (i * 23) % deep), Math.sin(p * 20 + i) > 0 ? 2 : 1, 1, i % 2 ? '#d08a3a' : '#a8562a'); }      // and a few still coming down
  }
  if (se === 3) {
    R(0, y, 590, 3, 'rgba(240,246,250,.2)'); R(0, y + 3, 590, 3, 'rgba(240,246,250,.09)');
    for (let i = 0; i < 46; i++) R((i * 127 + 21) % 584, y + 2 + (i * 37) % deep, 3 + (i % 3) * 2, 1, 'rgba(240,246,250,.2)');
  }
}

// ---------- building work ----------
// Whatever was improved this week stands in scaffolding until the day is ended (G.works: what, and the day it was begun);
// then the poles come down in a cloud of dust (ui.dust: what, and when). Looked to once a frame by either picture.
function worksTick() {
  if (typeof G === 'undefined' || !G || typeof ui === 'undefined') return {};
  const W = G.works || (G.works = {}), D = ui.dust || (ui.dust = {}), now = performance.now();
  for (const k in W) if (W[k] < G.day) { D[k] = now; delete W[k]; }
  for (const k in D) if (now - D[k] > 1300) delete D[k];
  return W;
}
const worksOn = keys => { const W = (typeof G !== 'undefined' && G && G.works) || {}; return keys.some(k => W[k] !== undefined); };
const dustOn = keys => { const D = (typeof ui !== 'undefined' && ui.dust) || {}, now = performance.now(); let p = -1; for (const k of keys) if (D[k] !== undefined) p = Math.max(p, 1 - (now - D[k]) / 1300); return p > 0 ? 1 - p : -1; };      // how far gone the dust is, 0 to 1; -1 for none
// One site in the yard or on the town map. A new job takes precedence over dust from the last one.
// The week and the comparison of old and new belong to the game. Only the fall of the planks is timed here.
function sceneWork(ctx, T, keys, x, y, w, h, o) {
  const working = worksOn(keys), p = working ? -1 : dustOn(keys);
  if (!working && p < 0) return;
  const still = typeof motionOff === 'function' && motionOff();
  if (still && !working) return;
  const R = (px, py, b, a, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(px), Math.round(py), b, a); };
  const t = (still ? 0 : T) + x * 0.037;
  if (o.ground) {
    if (working) workPost(R, t, x, y + h, w, o.person);
  } else if (p < 0.52) sceneScaffold(ctx, R, t, x, y, w, h, o, p);
  if (!working) sceneDust(R, p, x, y, w, h, o);
}

// Two taps and a pause. The face of the hammer is down from half way through the stroke (yardPerson).
// The chips start at the point of contact, travel out and drop back towards the boards.
function workHammer(R, T, x, y, person, aloft) {
  const blow = (T * 1.65) % 2.8, swing = blow < 2 ? blow % 1 : 0.6;
  if (person) {
    person(x - 12, y, 1, { tunic: '#ae5030', apron: '#794832', hair: '#39261c', boots: '#57311e', aloft,
      item: 'hammer', hit: [12, -18], swing, tap: true, face: 'down' });
    if (blow < 2 && swing >= 0.5) {
      const p = (swing - 0.5) * 2;
      for (let i = 0; i < 4; i++) {
        const dx = (i < 3 ? 7 + i * 2 : -6) * p;
        R(x + dx, y - 19 - (25 - i * 4) * p + 28 * p * p, 1, 1, i % 2 ? '#ffdb88' : '#eeba65');
      }
    }
  } else {
    // On the map the crew are seen from above, at the scale of the doorways.
    const lift = swing >= 0.5 && swing < 0.72 ? 0 : swing < 0.42 || swing > 0.86 ? 3 : 1;
    R(x - 4, y - 6, 3, 6, '#4c2b21'); R(x - 4, y - 5, 3, 3, '#a53820'); R(x - 3, y - 5, 1, 2, '#ec8041');
    R(x - 4, y - 8, 3, 2, '#503224'); R(x - 3, y - 7, 2, 2, '#edb77e'); R(x - 2, y - 5 - (lift >> 1), 2, 1, '#edb77e');
    R(x - 1, y - 5 - lift, 2, 1, '#3e3030'); R(x, y - 6 - lift, 1, 2, '#afb1ac');
  }
}

// A post driven into the sand and squared timbers banded together ready to go up.
function workPost(R, T, x, foot, w, person) {
  const big = !!person, post = x + w - 3, top = foot - (big ? 18 : 4);
  R(x, foot - 2, w, 2, 'rgba(54,27,12,.25)');
  for (let i = 0; i < 3; i++) {
    const bx = x + i, by = foot - (i + 1) * (big ? 4 : 2), len = (big ? 21 : 12) - i * 2;
    R(bx, by, len, big ? 4 : 2, '#64391e'); R(bx, by, len, 1, '#d49957');
    if (big) { R(bx + 1, by + 1, len - 2, 2, '#9a592e'); R(bx + len - 4, by, 4, 3, '#f1c17b'); R(bx + len - 3, by + 1, 2, 1, '#ad693c'); }
  }
  for (const u of [x + 4, x + (big ? 13 : 8)]) {
    R(u, foot - (big ? 12 : 6), 1, big ? 12 : 6, '#4a3226');
    if (big) R(u + 1, foot - 12, 1, 11, '#e0b16c');
  }
  R(post - 1, top, 3, foot - top, '#65391e'); R(post - 1, top, 1, foot - top, '#bc7644');
  R(post - 2, top, 5, 1, '#f3ca83'); R(post - 2, top + 1, 5, 1, '#59311d');
  if (big) { R(post - 1, top + 6, 3, 3, '#a53021'); R(post - 1, top + 6, 3, 1, '#ffe18a'); }
  workHammer(R, T, post, foot, person, false);
}

// A load of tiles slung from a wooden pulley. The hand on the return rope comes down as the load rises.
function workHoist(R, T, right, top, deck, foot, person) {
  const u = 0.5 - 0.5 * Math.cos(T * 1.7), rope = right - 13, cx = right - 5, y = top + 4;
  const base = Math.round(foot - 3 - u * (foot - y - 20));
  R(rope - 3, y - 2, 19, 3, '#552f1c'); R(rope - 3, y - 2, 19, 1, '#d99c51');
  R(rope, y, 1, deck - y - 9, '#f2c880'); R(cx, y, 1, base - y - 9, '#ebbb65');
  R(rope, y - 2, 9, 1, '#eac176'); R(rope + 1, y - 3, 7, 6, '#57351f');
  R(rope + 2, y - 4, 5, 8, '#83512a'); R(rope + 1, y - 2, 7, 4, '#b97b3d');
  R(rope + 3, y - 1, 3, 2, '#573326'); R(rope + 4, y - 1, 1, 1, '#ffdb8a');
  for (let j = 0; j < 5; j++) for (const d of [-1, 1]) R(cx + j * d, base - 10 + j, 1, 2, '#efd294');
  R(cx - 5, base - 6, 11, 6, '#54301c'); R(cx - 4, base - 4, 9, 3, '#ab542c');
  for (let j = 0; j < 3; j++) R(cx - 4 + j * 3, base - 6, 2, 4, j === 1 ? '#d06335' : '#ef9857');
  R(cx - 6, base - 2, 13, 1, '#d19a56');
  person(rope - 7, deck, 1, { tunic: '#4a7581', stripe: '#e5bd71', hair: '#563526', staff: true, aloft: true,
    face: u < 0.5 ? 'down' : 'up', hand: [6, -30 + Math.round(13 * u)], far: [6, -18 - Math.round(11 * u)] });
}

// The shorter bays have room for a stack of tiles but no tackle.
function workTiles(R, x, y) {
  for (let i = 0; i < 3; i++) {
    const left = x + (i % 2), top = y - 2 * i - 2;
    R(left, top, 10, 2, '#84371f'); R(left + 1, top, 9, 1, '#e07944');
    R(left, top, 2, 1, '#f7b462'); R(left + 6, top, 1, 1, '#ac482a');
  }
}

// Each span ends at a post, even on a short shed. The uprights are lashed to continuous planks.
// Once the crew has gone the sheet rolls up, then the two stages are lowered in turn.
function sceneScaffold(ctx, R, T, x, y, w, h, o, p) {
  const big = !!o.person, s = big ? 2 : 1, right = x + w - s, foot = y + h;
  const bays = Math.max(big && w >= 54 ? 3 : 1, Math.round((w - s) / (big ? 24 : 13))), pole = i => x + Math.round(i * (w - s) / bays);
  const high = Math.min(foot - 5 * s, y + Math.max(big ? 40 : 10, Math.round(h * 0.4))), low = foot - (big ? 12 : 6);
  const beam = high - (big ? 18 : 4), stages = low - high >= 7 * s ? [high, low] : [high];
  const fall = (start, span) => Math.pow(clamp((p - start) / span, 0, 1), 2);
  const dark = '#522e1c', wood = '#955731', sun = '#d29958', tie = '#ecc580';
  // Behind the boards are the slanting braces. Each one runs all the way between two joints.
  if (p < 0.17) for (let i = 0; i < bays; i++) {
    const a = pole(i), b = pole(i + 1), from = i % 2 ? b : a, to = i % 2 ? a : b;
    const bottom = stages[1] || foot - 1, n = Math.max(b - a, bottom - high);
    for (let j = 0; j < n; j++) R(from + (to - from) * j / n, high + (bottom - high) * j / n, s, s, wood);
  }
  for (let i = 0; i <= bays; i++) {
    const u = pole(i), top = y + Math.round(h * fall(0.13 + 0.1 * i / bays, 0.29));
    if (top >= foot) continue;
    R(u, top, s, foot - top, dark);
    if (big) {
      R(u, top, 1, foot - top, sun);
      for (let j = top + 6; j < foot - 4; j += 15) R(u, j, 1, 3, wood);
      R(u - 1, foot - 3, 4, 3, dark); R(u, foot - 3, 3, 1, '#be8a55');
    }
  }
  const plank = (v, drop) => {
    const top = Math.round(v + (foot - v) * drop);
    if (top + s >= foot) return;
    R(x - 1, top, w + 2, s + 1, dark); R(x - 1, top, w + 2, s, wood); R(x - 1, top, w + 2, 1, sun);
    for (let i = 0; i <= bays; i++) {
      const u = pole(i);
      R(u - 1, top, s + 2, s, tie);
      if (big) { R(u, top - 1, 2, 1, dark); R(u, top + 1, 2, 1, '#bc8040'); R(u + 1, top + 2, 1, 1, tie); }
    }
  };
  plank(beam, fall(0.07, 0.29));
  stages.forEach((v, i) => plank(v, fall(0.13 + 0.1 * i, 0.27)));
  // The ladder is tied at the upper stage. Take it down before the boards.
  if (p < 0.13 && bays > 1) {
    const lx = x + s + 1, step = big ? 4 : 3;
    for (const u of [lx, lx + 3 * s]) { R(u, high - s, 1, foot - high + s, '#613617'); if (big) R(u + 1, high - s, 1, foot - high + s, '#d1985c'); }
    for (let j = high + step; j < foot; j += step) R(lx, j, 3 * s + 1, 1, tie);
  }
  // A linen screen tied over the fresh work. Only the free end goes with the wind.
  if (bays > 1 && p < 0.22) {
    const side = Math.floor(bays / 2), a = pole(side) + s, width = pole(side + 1) - a;
    const top = y + s, height = Math.round(Math.min(high - top - 2, width + s * 3) * (1 - clamp(p / 0.22, 0, 1)));
    R(a - 1, top - 1, width + 2, s, dark);
    if (height > 0) {
      const sw = sceneSwing(T, a, o.gust, 0.23);
      const strip = (dx, dy, b, len, c) => sceneCloth(ctx, a + dx, top + dy, b, len, c, sw, top);
      const mid = Math.floor(width / 2);
      strip(0, 0, width, height, '#e8cca0'); strip(0, 0, 2, height, '#b78857');
      strip(2, 0, 1, height, '#ae4927'); strip(width - 3, 0, 1, height, '#a84324');
      strip(mid - 2, 0, s, height, '#f8e8c2'); strip(mid + 2, 0, 1, height, '#d8b079');
      if (height > 4) strip(1, height - 3, width - 2, 1, '#ad492c');
      strip(0, height - 1, width, 1, '#ad7e4b');
      if (big && height >= 16) {
        // The crossed mallet and chisel of the builders, printed on the linen.
        const v = Math.floor((height - 11) / 2);
        for (let i = 0; i < 8; i++) {
          strip(mid + 3 - i, v + i + 1, 2, 1, '#843821');
          strip(mid - 3 + i, v + i + 1, 1, 1, '#843821');
        }
        for (let i = 0; i < 4; i++) strip(mid + i, v + i, 2, 3, '#9c4022');
        strip(mid - 4, v, 2, 2, '#9c4022');
      }
    }
    R(a, top, width, 1, '#fff2cf');
    for (const u of [a, a + width - 1]) R(u, top - s, 1, s + 2, wood);
  }
  if (p >= 0) return;
  if (big && w >= 54) workHoist(R, T, right, y, stages[stages.length - 1], foot, o.person);
  else if (big && bays > 1) workTiles(R, right - 12, high);
  if (big && w > 90) workTiles(R, pole(1) + 6, high);
  const nail = big && bays === 1 ? x + 18 : pole(1);
  workHammer(R, T, nail, high, o.person, true);
}

// A low bank of dust rises as the planks land. Its sunlit edge breaks into smaller puffs and the heavier
// chips fall back to the foot of the building. A last glint runs along the newly uncovered roof.
function sceneDust(R, p, x, y, w, h, o) {
  if (p < 0 || p >= 1) return;
  const big = !!o.person, foot = y + h, n = Math.max(3, Math.ceil(w / (big ? 14 : 9)));
  const left = o.ground ? x : x + 1, width = o.ground ? w : w - 2;
  for (let i = 0; i < n; i++) {
    const start = (o.ground ? 0 : 0.14) + (i % 3) * 0.04, t = (p - start) / (0.96 - start);
    if (t <= 0 || t >= 1) continue;
    const u = (i + 0.5) / n, drift = (o.gust || 0) * t * (big ? 11 : 5);
    const cx = Math.round(left + width * u + drift + (2 * u - 1) * t * 4);
    const rise = t * (2 - t), peak = Math.min(0.55 * h, (big ? 16 : 7) + i % 4 * 3);
    const r = Math.round((big ? 8 : 4) * (0.4 + rise) + i % 3), cy = Math.round(foot - peak * rise);
    const opacity = Math.min(1, t * 7) * (1 - t * t);
    const puff = (x0, y0, a, b, col, alpha) => {
      const c = 'rgba(' + col + ',' + (alpha * opacity).toFixed(3) + ')';
      for (let j = -b; j <= b; j++) {
        const dx = Math.round(a * Math.sqrt(1 - j * j / (b * b)));
        if (y0 + j <= foot + 1) R(x0 - dx, y0 + j, 2 * dx + 1, 1, c);
      }
    };
    puff(cx, cy, r + 2, r, '199,159,114', 0.58);
    puff(cx - 1, cy - (r >> 1), r, Math.max(1, r - 2), '246,220,176', 0.68);
    puff(cx + (r >> 1), cy - r, r >> 1, r >> 1, '255,239,202', 0.5);
    if (t < 0.67) {
      const k = t * 1.5;
      for (const d of [-1, 1]) R(cx + d * k * r, foot - 4 * k * (1 - k) * (peak + 3 * d), big ? 2 : 1, 1, d > 0 ? '#f7d497' : '#ae7640');
    }
  }
  for (let i = 0; i < 3; i++) {
    const t = (p - 0.54 - 0.11 * i) / 0.23;
    if (t <= 0 || t >= 1) continue;
    const cx = Math.round(x + w * (0.28 + 0.22 * i)), cy = Math.round(y + (o.ground ? 7 : h * (i === 1 ? 0.08 : 0.16)));
    const r = Math.round((big ? 4 : 2) * Math.sin(Math.PI * t));
    if (r) { R(cx - r, cy, 2 * r + 1, 1, '#ffce62'); R(cx, cy - r, 1, 2 * r + 1, '#fff3bc'); R(cx, cy, 1, 1, '#fffef4'); }
  }
}

// The fighter in the yard and his name in the roster show the same weekly figures.
function fighterBrief(g) {
  const safe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const hp = typeof maxHp === 'function' ? maxHp(g) : g.hp;
  const bar = (label, v, max, cls, word) => `<div class="yb"><i>${label}</i><u><s class="${cls}" style="width:${clamp(Math.round(v / max * 100), 0, 100)}%"></s></u><em>${word}</em></div>`;
  const doing = g.away && typeof todayNote === 'function' ? todayNote(g)
    : g.injury > 0 ? $t('yard.fighterCard.doing.injured_injury_week_v_to_mend', { injury: g.injury, v: g.injury === 1 ? '' : 's' })
    : ({ rest: $t('yard.fighterCard.doing.resting'), str: $t('yard.fighterCard.doing.drilling_strength'), agi: $t('yard.fighterCard.doing.drilling_agility'), skl: $t('yard.fighterCard.doing.drilling_skill'), spar: $t('yard.fighterCard.doing.sparring'), teach: $t('yard.fighterCard.doing.teaching_the_others') }[g.activity] || $t('yard.fighterCard.doing.resting')) + (g.auto ? $t('yard.fighterCard.doing.the_doctores_choice') : '');
  const who = [typeof RANKS !== 'undefined' && RANKS[g.rank] && RANKS[g.rank].name, typeof CLASSES !== 'undefined' && CLASSES[g.cls] && CLASSES[g.cls].name].filter(Boolean);
  return `<div class="fighterbrief">
    <b>${safe(g.name)}</b><small>${safe(who.join(' · '))}${typeof rating === 'function' ? $t('yard.fighterCard.html.power_rating', { rating: rating(g) }) : ''}</small>
    ${bar($t('yard.fighterCard.html.health'), g.hp, hp, 'hp', Math.round(g.hp) + '/' + hp)}
    ${bar($t('yard.fighterCard.html.fatigue'), g.fatigue, 100, 'ft', Math.round(g.fatigue))}
    ${bar($t('yard.fighterCard.html.morale'), g.morale, 100, 'mo', Math.round(g.morale))}
    <p>${safe(doing)}${g.perkPending > 0 ? ` ${$t('yard.fighterCard.html.a_perk_to_choose')}` : ''}</p>
  </div>`;
}
function fighterCard(cv, h) {
  let el = document.getElementById('ycard');
  const g = h && h.fighter && typeof byId === 'function' ? byId(h.fighter) : null;
  if (!g) { if (el && !el.hidden) el.hidden = true; return; }
  if (typeof tipTarget !== 'undefined' && tipTarget === cv) hideTip();
  if (!el) { if (!cv.parentNode) return; el = document.createElement('div'); el.id = 'ycard'; el.setAttribute('aria-hidden', 'true'); cv.parentNode.insertBefore(el, cv.nextSibling); }
  const html = fighterBrief(g);
  if (el._html !== html) { el._html = html; el.innerHTML = html; }
  if (el.hidden) el.hidden = false;
  // Use the room over or under him. In a shallow yard the card can stand to his side instead.
  const w = el.offsetWidth, height = el.offsetHeight, sc = cv.clientWidth / YARD.W;
  const top = h.y0 * sc, foot = h.y1 * sc, cx = (h.x0 + h.x1) / 2 * sc;
  let x = cx - w / 2, y;
  if (top >= height + 8) y = top - height - 6;
  else if (cv.clientHeight - foot >= height + 8) y = foot + 6;
  else {
    x = cx < cv.clientWidth / 2 ? h.x1 * sc + 6 : h.x0 * sc - w - 6;
    y = (top + foot - height) / 2;
  }
  // A landscape phone can show only part of the yard below the controls.
  const rect = cv.getBoundingClientRect(), zoom = rect.width / cv.offsetWidth || 1;
  const first = (4 - rect.top) / zoom, last = (innerHeight - 4 - rect.top) / zoom - height;
  const left = Math.round(cv.offsetLeft + cv.clientLeft + clamp(x, 2, Math.max(2, cv.clientWidth - w - 2)));
  y = Math.round(cv.offsetTop + cv.clientTop + clamp(clamp(y, 2, Math.max(2, cv.clientHeight - height - 2)), first, last));
  const pos = left + ',' + y;
  if (el._pos !== pos) { el._pos = pos; el.style.left = left + 'px'; el.style.top = y + 'px'; }
}

// ---------- over either picture: what the mouse is on, the doors of a place just come into, the half light of one just left ----------
const sceneFx = { hover: null, tab: null, wipe: -1, dim: 0, t: 0 };
// What opens on the picture of a place when it is come into: plank doors unless it has something of its own.
const SCENE_DOORS = { market: 'curtain', contracts: 'linen', patrons: 'bronze', chronicle: 'bronze', facilities: 'red', arena: 'portcullis' };
// A name opens the same dossier as its man. Under the names it is a fighter first (the nearest the front), then anything else that is not
// merely open ground, then that.
function sceneHit(x, y) {
  const name = yardHits.find(h => h.nameBox && Math.abs(x - h.nameBox.x) <= h.nameBox.half && Math.abs(y - h.nameBox.y) <= 5);
  if (name) return name;
  const hits = yardHits.filter(h => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1);
  return hits.filter(h => h.fighter).sort((a, b) => b.y1 - a.y1)[0] || hits.filter(h => !h.low)[0] || hits[0] || null;
}
// What it is, and what a click on it does: for the line along the foot of the picture while the mouse rests on it.
function sceneWord(h) {
  if (!h) return '';
  if (h.fighter) { const g = typeof byId === 'function' ? byId(h.fighter) : null; return g ? $t('yard.sceneWord.name_click_to_open_his_dossier', { name: g.name.toUpperCase() }) : ''; }
  if (h.house) { const d = typeof houseDef === 'function' ? houseDef(h.house) : null; return d ? $t('yard.sceneWord.name_click_to_read_this_house', { name: d.name.toUpperCase() }) : ''; }
  if (h.offer) return $t('yard.sceneWord.an_offer_of_work_click_to_read');
  if (h.tavern) return h.tavern === 'dice' ? $t('yard.sceneWord.the_dice_players_click_to_play') : $t('yard.sceneWord.the_bookmaker_click_to_place_a');
  if (h.school) return $t('yard.sceneWord.the_schools_own_buildings_click');
  return '';
}
function sceneOver(cv, T, tab) {
  const ctx = cv.getContext('2d'), S = cv.width / YARD.W, F = sceneFx;
  ctx.setTransform(S, 0, 0, S, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = false;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const dt = clamp(T - F.t, 0, 0.1); F.t = T;
  const hasVil = typeof vil !== 'undefined', inside = hasVil && vil.inside === tab, first = F.tab === null;
  // he has gone out of the place, and has not yet come into another: its picture stands in half light until he does
  const gone = hasVil && !first && !inside;
  F.dim = clamp(F.dim + (gone ? 1 : -1) * dt * 3.5, 0, 1);
  if (F.dim > 0) { ctx.fillStyle = 'rgba(14,9,6,' + (0.38 * F.dim).toFixed(3) + ')'; ctx.fillRect(0, 0, YARD.W, YARD.H); }
  // come into a place: its doors open on the picture of it
  if (!first && F.tab !== tab) F.wipe = 0;
  F.tab = tab;
  if (F.wipe >= 0) {
    F.wipe += dt / 0.45;
    if (F.wipe >= 1) F.wipe = -1;
    else { const e = Math.pow(1 - F.wipe, 2.2), w = Math.round(YARD.W / 2 * e), kind = SCENE_DOORS[tab] || 'planks';
      if (kind === 'portcullis') {                      // the arena: an iron grate going up
        const hgt = Math.round(YARD.H * e); ctx.fillStyle = 'rgba(14,10,8,' + (0.55 * e + 0.2).toFixed(3) + ')'; ctx.fillRect(0, 0, YARD.W, hgt);
        for (let x = 10; x < YARD.W; x += 24) { R(x, 0, 5, hgt, '#3a3a40'); R(x, 0, 1, hgt, '#5c5c64'); R(x + 1, hgt, 3, 3, '#3a3a40'); R(x + 2, hgt + 3, 1, 2, '#3a3a40'); }
        for (let y = hgt - 14; y > -4; y -= 22) { R(0, y, YARD.W, 4, '#34343a'); R(0, y, YARD.W, 1, '#5c5c64'); for (let x = 10; x < YARD.W; x += 24) R(x + 1, y + 1, 3, 2, '#8d9094'); }
      } else for (const side of [0, 1]) { const x0 = side ? YARD.W - w : 0, slide = q => (side ? YARD.W - w + q : w - q);
        if (kind === 'curtain' || kind === 'linen') {   // the market's striped awning cloth, or the forum's linen: drawn aside in folds
          for (let q = 0; q < w; q++) { const px = side ? YARD.W - 1 - q : q, band = Math.floor((q + (YARD.W / 2 - w) * 0.6) / 14) % 2, fold = (q + (YARD.W / 2 - w)) % 14 < 2;
            R(px, 0, 1, YARD.H, kind === 'linen' ? (fold ? '#c9bea0' : band ? '#efe6cf' : '#e4dabd') : fold ? (band ? '#8a2a20' : '#c9bea0') : band ? '#b93a2e' : '#efe6cf'); }
          if (w > 2) { const ex = side ? x0 : w - 2; R(ex, 0, 2, YARD.H, kind === 'linen' ? '#7a2a8a' : '#e8b545'); for (let y = 6; y < YARD.H; y += 12) R(side ? ex - 2 : ex + 2, y, 2, 6, kind === 'linen' ? '#7a2a8a' : '#e8b545'); }
          R(x0, 0, w, 4, '#5e4426'); R(x0, 4, w, 1, 'rgba(0,0,0,.3)');
        } else {                                        // doors: planks banded with iron; the temple's and the record house's of bronze; your own house's painted red
          const col = { planks: ['#2a1c14', '#1c1310', '#3a3a40', '#55555c', '#5a4326', '#8a6a3a'], bronze: ['#7a5628', '#5e4020', '#b98a34', '#e8c060', '#5e4020', '#dcae48'], red: ['#7e241c', '#5e1612', '#b6832c', '#e8b545', '#4a1410', '#e8b545'] }[kind] || null, K = col || ['#2a1c14', '#1c1310', '#3a3a40', '#55555c', '#5a4326', '#8a6a3a'];
          R(x0, 0, w, YARD.H, K[0]); for (let q = 14; q < YARD.W / 2; q += 26) { const px = slide(q); if (px >= x0 && px < x0 + w) R(px, 0, 1, YARD.H, K[1]); }
          for (const by of [34, 150]) { R(x0, by, w, 5, K[2]); R(x0, by, w, 1, K[3]); }
          if (kind !== 'planks') for (let q = 20; q < YARD.W / 2; q += 26) for (let by = 56; by < 140; by += 28) { const px = slide(q); if (px >= x0 + 1 && px < x0 + w - 2) { R(px - 1, by, 3, 3, K[3]); R(px, by + 1, 1, 1, K[1]); } }      // studs
          if (w > 3) { const ex = side ? x0 : w - 3; R(ex, 0, 3, YARD.H, K[4]); R(side ? ex : ex + 2, 0, 1, YARD.H, K[5]); if (kind !== 'planks') { const rx = side ? ex + 7 : ex - 8; R(rx, 92, 4, 6, K[3]); R(rx + 1, 94, 2, 3, K[0]); } }      // the leading edge, and a ring to pull it by
        } } }
  }
  // what the mouse is on: a gold line round anything that can be clicked, with a word about it along the foot; and on the
  // open floor of a place he is in, a faint mark where a click would send him
  const m = F.hover; let cur = '', fighter = null;
  if (m && F.wipe < 0) {
    const h = sceneHit(m.x, m.y), walk = inside && (!h || h.low) && typeof sceneSpot === 'function' ? sceneSpot(tab, m.x, m.y) : null;
    if (walk) { ctx.globalAlpha = 0.3 + 0.15 * Math.sin(T * 6); R(walk.x - 4, walk.y - 1, 9, 2, '#f5d584'); R(walk.x - 2, walk.y - 2, 5, 4, '#f5d584'); ctx.globalAlpha = 1; }
    else if (h) {
      cur = 'var(--cur-hand)';
      const x0 = Math.max(1, h.x0), y0 = Math.max(1, h.y0), x1 = Math.min(YARD.W - 1, h.x1), y1 = Math.min(YARD.H - 1, h.y1), c = '#f5d584';
      ctx.globalAlpha = 0.6 + 0.3 * Math.sin(T * 6);
      R(x0, y0, x1 - x0, 1, c); R(x0, y1 - 1, x1 - x0, 1, c); R(x0, y0, 1, y1 - y0, c); R(x1 - 1, y0, 1, y1 - y0, c); ctx.globalAlpha = 1;
      if (h.fighter) fighter = h;
      const say = sceneWord(h);
      if (say) { const w = provTextW(say) + 10, x0 = Math.round(YARD.W / 2 - w / 2); R(x0, 178, w, 10, 'rgba(24,16,10,.9)'); provText(ctx, say, x0 + 5, 180, c); }
    }
  }
  if (cv.style.cursor !== cur) cv.style.cursor = cur;
  fighterCard(cv, fighter);
  dayTurn(ctx, YARD.W, YARD.H);
}
// Where the mouse is over the picture, kept for the line round what it is on (sceneOver).
function watchScene(cv) {
  if (cv._watched) return;
  cv._watched = true;
  cv.addEventListener('mousemove', e => { sceneFx.hover = scenePoint(cv, e); });
  cv.addEventListener('mouseleave', () => { sceneFx.hover = null; fighterCard(cv, null); });
}

// The picture is the yard at your own school, and the place itself at any other door in the village (places.js).
function drawScene(cv, T) {
  const tab = typeof ui !== 'undefined' ? ui.tab : 'ludus';
  if (tab !== 'ludus' && typeof PLACE_SCENES !== 'undefined' && PLACE_SCENES[tab]) drawPlace(cv, T, tab); else drawYard(cv, T);
  sceneOver(cv, T, tab);
  if (typeof sceneShade === 'function') sceneShade(cv, cv.width / YARD.W, true);      // and the graphics card goes over it (shade.js)
}
function yardFrame(ts) {
  const cv = document.getElementById('yard');
  if (!cv || !G) { yardRaf = 0; return; }
  const arena = document.getElementById('arena'), wilds = document.getElementById('wilds');
  // nothing is painted while the picture cannot be seen: under a fight, or under the map of the province, or under the main menu, or put away
  // (a window too narrow for it); put away, it is painted afresh the moment it is back
  const shown = cv.offsetWidth > 0;
  if (shown && ts - yardLast > 30 && !(typeof cineOn === 'function' && cineOn()) && !(typeof titleOn === 'function' && titleOn()) && !(arena && !arena.hidden) && !(wilds && !wilds.hidden)) { yardLast = ts; try { drawScene(cv, ts / 1000); } catch (e) { console.error(e); yardRaf = 0; return; } }
  yardRaf = requestAnimationFrame(yardFrame);
}
// Draw once at once, then keep it moving while the canvas is on the page.
function startYard() {
  const cv = document.getElementById('yard');
  if (!cv) return;
  watchScene(cv);
  if (cv.offsetWidth > 0) drawScene(cv, performance.now() / 1000);      // put away, it is not painted until it is back (yardFrame)
  if (!yardRaf) yardRaf = requestAnimationFrame(yardFrame);
}
// What was clicked: a fighter (nearest the front wins) or a building.
// Where on the picture a click fell, on its own 590 by 190 grid.
function scenePoint(cv, e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * YARD.W, y: (e.clientY - r.top) / r.height * YARD.H }; }
function yardPick(cv, e) { const { x, y } = scenePoint(cv, e); return sceneHit(x, y); }
// A click on a hen in the yard, while the lanista is in it, sends him over to kick it (the guest's part of drawYard).
// Says whether there was a hen there to go after, so that the click does nothing else.
function yardKick(x, y) {
  const now = performance.now(), h = yardHens.filter(h => h.box && now - h.seen < 1000 && x >= h.box[0] && x <= h.box[2] && y >= h.box[1] && y <= h.box[3]).sort((a, b) => Math.abs(a.hx - x) - Math.abs(b.hx - x))[0];
  const here = (typeof titleOn === 'function' && titleOn()) || (typeof vil !== 'undefined' && vil.inside === 'ludus' && !vil.leaving);
  const to = h && here ? henSpot(h) : null;
  if (!to) return false;
  yardGuest.goal = to; yardGuest.kick = { hen: yardHens.indexOf(h), goal: to, tries: 0 };
  return true;
}
// Where he stands to kick a hen: beside it, on the side he comes from, as near as the ground lets him.
function henSpot(h) { return typeof sceneSpot === 'function' ? sceneSpot('ludus', h.hx + (h.hx >= yardGuest.x ? -9 : 9), h.hy) : null; }
// The kick: the hen goes up off its feet and away from the boot (away: the way it goes, 1 or -1), head over heels, with
// a squawk and a few feathers.
function henKick(h, away) {
  h.kick = true; h.fly = 0; h.z = h.hy - h.by; h.vz = rand(85, 105); h.vx = away * rand(95, 125); h.vy = rand(-18, 18);
  for (let n = 0; n < 5; n++) yardFeathers.list.push({
    x: h.hx + rand(-2, 2), y: h.hy + n - 2, z: h.hy - h.by + rand(2, 6),
    vx: away * (n * 13 - 18) + rand(-6, 6), vz: rand(18, 38), sw: rand(0, 6), age: 0, c: n === 2 ? '#f1ead8' : h.col
  });
  if (typeof SFX !== 'undefined') SFX.ui('kick');
}
