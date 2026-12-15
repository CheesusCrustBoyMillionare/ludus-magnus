'use strict';
// The inside of a place that has a way through it: a den of beasts, an outlaw camp, a ruin, the country of a bounty,
// the fort of Crixos, the tomb of the hill-king (the rules: PLACES WITH A WAY THROUGH THEM, in wilds.js). The column
// stands in one room of it at a time, and that room is painted as a landmark is (lands.js: the same picture, the same
// walking about, the same panel under it), with the family's chart of the place beside what the room asks. The ways on
// are the openings in the picture: clicking one walks the lanista to it, and takes it. Whoever bars the way stands in
// the room and is clicked to be fought; the foot of the picture is the way back out. Every one of them is an answer of
// the matter the rules have put (wPlace), and has its button and its key beside the chart as well.
//   A kind of place has a set of pictures: its mouth, three rooms, and its heart (ROOM_SET says which set; the fort
//   and the tomb have a heart of their own). ROOMS[key] is one picture: where its openings are, where whoever is met
//   stands, and its ground; PLACE_SCENES[key] paints it.
//   prov.scene, while a room is shown: name ROOM_SCENE; room: what was last painted (shown still when the visit has
//   just ended, until what came of it is read); roomAt: which room the school has walked into; sent: the answer he
//   has been sent to give.

const ROOM_SCENE = 'The inside of a place';
const ROOM_SET = { lair: 'cave', camp: 'camp', ruin: 'ruin' };
const ROOMS = {};
const ROOM_SLOTS = [[], [2], [0, 2], [0, 1, 2]];      // which of a room's three openings are used, by how many ways lead on
const roomIs = sc => !!sc && sc.name === ROOM_SCENE;
// The matter of a place is told in its room (landEventHere, in lands.js).
const roomFor = pe => { const P = placeNow(); return P && pe.c && pe.c.sid === P.sid && siteById(P.sid) ? ROOM_SCENE : null; };
const roomSetOf = kind => ROOM_SET[placeLike(kind)];
function roomKey(kind, S, at) {
  if (at === S.heart && ROOMS['room_' + kind]) return 'room_' + kind;      // (the hall of Crixos and the chamber of the hill-king are their own)
  return 'room_' + roomSetOf(kind) + '_' + (at === 0 ? 'mouth' : at === S.heart ? 'heart' : S.look[at]);
}
// What kind of beast one of them is, for painting it.
const roomBeastOf = f => { const m = /wolf|boar|bear|lion/i.exec((f.cls || '') + ' ' + (f.name || '')); return m ? m[0].toLowerCase() : 'wolf'; };
// What an opening looks like, from what it is called: [what the name holds, the look], the first that fits.
const ROOM_WAYS = {
  cave: [[/root/, 'roots'], [/crack|cleft/, 'crack'], [/wet/, 'wet'], [/crawl/, 'crawl'], [/bones/, 'bones'], [/trail/, 'trail'], [/stream|bed/, 'bed'], [/./, 'tunnel']],
  camp: [[/horse/, 'horse'], [/cart|causeway/, 'cart'], [/thorn/, 'thorn'], [/reed/, 'reeds'], [/stream/, 'stream'], [/gully/, 'gully'], [/charcoal/, 'charcoal'], [/hatch/, 'hatch'], [/gate|door|hall|stair/, 'gate'], [/palisade|gap|shed/, 'stakes'], [/./, 'path']],
  ruin: [[/drain|crawl/, 'drain'], [/hole|shaft/, 'hole'], [/steps/, 'steps'], [/stair/, 'stair'], [/gallery|passage/, 'gallery'], [/arch/, 'arch'], [/gap/, 'gap'], [/door/, 'door'], [/./, 'stones']],
};
const roomWayLook = (set, name) => ROOM_WAYS[set].find(w => w[0].test(name))[1];
// How wide and how high each look of opening is, where there is room for it (the room says how high its wall is there).
const ROOM_WAY_SIZE = {
  cave: { roots: [24, 44], crack: [16, 50], wet: [32, 34], crawl: [44, 18], bones: [36, 30], trail: [38, 32], bed: [48, 24], tunnel: [48, 42] },
  camp: { horse: [44, 48], cart: [56, 50], thorn: [36, 46], reeds: [44, 44], stream: [44, 42], gully: [40, 44], charcoal: [38, 46], hatch: [34, 12], gate: [38, 44], stakes: [36, 46], path: [36, 46] },
  ruin: { drain: [26, 22], hole: [28, 20], steps: [42, 22], stair: [42, 46], gallery: [42, 48], arch: [46, 50], gap: [38, 36], door: [28, 44], stones: [44, 40] },
};
const roomWaySize = (set, look, max) => { const [w, h] = ROOM_WAY_SIZE[set][look]; return [w, Math.min(h, max || h)]; };

// What is to be painted and asked just now: the room the column stands in, as the rules have it.
//   { live, key, set, kind, sid, at, name, tier, node (what the rules dealt here), met, phase ('ways', 'fight', 'ask'),
//     ways: [{ i (which answer takes it), slot (which opening of the picture), to, name, look }], out (the answer that
//     leaves, or -1), outName, foes: [what each is: a beast's kind, 'chief' or 'man'], fightName }
// When the visit has just ended it is the room it ended in, as it was (live: false), for as long as what came of it is
// being read; and nothing, after.
let roomWas = { sig: '', V: null, gone: null };
function roomView() {
  const sc = landOn(), mine = roomIs(sc), P = placeNow(), s = P ? siteById(P.sid) : null;
  if (!P || !s) return mine && sc.told && sc.room ? sc.room : null;
  if (mine && sc.roomAt !== P.sid + ':' + P.at) { sc.roomAt = P.sid + ':' + P.at; sc.party = null; sc.metAt = null; sc.hover = null; sc.sent = null; }      // (into another room: the school walks into it from the way it came)
  const sig = [wildMap().seed, P.sid, P.at, P.met ? 1 : 0, P.path.length, P.carried.length, P.man || 0, G.day, G.bounty ? G.bounty.kind : ''].join(':');
  if (roomWas.sig !== sig) {
    const kind = PLACE_KIND[s.kind], S = placeShape(s), N = placeDeal(s)[P.at], view = placeView({ sid: P.sid }), set = roomSetOf(kind), key = roomKey(kind, S, P.at), D = ROOMS[key];
    const opts = view.opts.map((o, i) => ({ o, i })), going = opts.filter(x => x.o.to !== undefined), slots = (D.slots || ROOM_SLOTS)[going.length] || [], out = opts.find(x => x.o.out), fight = view.phase === 'fight';
    const ways = going.map((x, j) => { const name = S.way[P.at][S.to[P.at].indexOf(x.o.to)], hint = placeHint(P, s, x.o.to); return { i: x.i, slot: slots[j], to: x.o.to, name: name.charAt(0).toUpperCase() + name.slice(1) + (hint ? ` (${hint})` : ''), look: roomWayLook(set, name) }; });
    const foes = fight ? placeFoes(s, P.at).map((f, i) => (f.beast ? roomBeastOf(f) : i === 0 && P.at === S.heart ? 'chief' : 'man')) : [];
    const V = { live: true, key, set, kind, sid: P.sid, at: P.at, name: s.name, tier: clamp(s.tier, 1, 5), node: N.k, met: !!P.met, phase: view.phase, ways,
      out: out ? out.i : -1, outName: !out ? '' : P.at === 0 ? 'Leave it for now' : `Turn back: ${weeksOf(placeWayOut(P))} to open country`, foes, fightName: fight ? view.opts[0].label() : '' };
    roomWas = { sig, V, gone: Object.assign({}, V, { live: false }) };
  }
  if (mine) sc.room = roomWas.gone;
  return roomWas.V;
}
// The picture that is open, if it is the inside of a place (landScene, in lands.js).
function roomScene(name) { if (name !== ROOM_SCENE) return null; const V = roomView(); return V ? ROOMS[V.key] : null; }
const roomTitle = () => { const V = roomView(); return V ? V.name : ROOM_SCENE; };
// What a room is painted as: as the column finds it, if this is the room it is in; and bare, with nothing and nobody
// in it, if it is not.
const roomShown = key => { const V = roomView(); return V && V.key === key ? V : { live: false, key, set: ROOMS[key].set, kind: '', at: 1, tier: 1, node: 'quiet', met: true, phase: 'ways', ways: [], out: -1, foes: [] }; };

// The things of the room that can be clicked: whoever bars the way, each opening that leads on, and the way back out.
function roomSpots(V) {
  const D = V && ROOMS[V.key], out = []; if (!D || !V.live) return out;
  if (V.phase === 'fight') { const [fx, fy] = D.stand; out.push({ id: 'foes', opt: 0, name: V.fightName, box: [fx - 30, fy - 46, fx + 70, fy + 8], at: [fx - 58, fy + 2], mark: [fx + 14, fy - 58], go: () => roomAnswer(V, 0) }); }
  for (const w of V.ways) { const [x, y, mh] = D.doors[w.slot], [bw, bh] = roomWaySize(V.set, w.look, mh); out.push({ id: 'way' + w.i, opt: w.i, name: w.name, box: [x - (bw >> 1) - 3, y - bh - 3, x + (bw >> 1) + 3, y + 4], at: [x, D.walk.top + 3], mark: [x, y - bh - 13], go: () => roomAnswer(V, w.i) }); }
  if (V.out >= 0) out.push({ id: 'leave', opt: V.out, name: V.outName, box: LAND_OUT, go: () => roomLeave(V, V.out) });
  return out;
}
// He is where the answer is given: it is given.
function roomAnswer(V, i) { const sc = landOn(); if (sc) sc.sent = V.at + ':' + i; ACTIONS.evopt(i); }
// An answer has been given by its button or its key (evopt, in main.js). If it is an opening, or whoever bars the way,
// he walks over to it first, as he does when it is clicked in the picture: true if he has been sent, and the answer
// waits until he is there. (Asked a second time, it is given where he stands.) True as well, and nothing done, while
// what the last answer came to is still being read.
function roomWalks(i) {
  const sc = landOn(), pe = G.pendingEvent; if (!roomIs(sc) || !pe || pe.id !== 'wPlace') return false;
  if (sc.told) return true;      // (what the last answer came to is still being read: nothing of the place is answered until it has been)
  const V = roomView(), P = sc.party, W = landWalkOf(); if (!V || !V.live || !P || !W) return false;
  const key = V.at + ':' + i; if (sc.sent === key) return false;
  if (P.leaving) return true;      // (on his way out: nothing else is answered meanwhile)
  const s = roomSpots(V).find(x => x.opt === i); if (!s) return false;
  sc.sent = key;
  if (s.id === 'leave') { roomLeave(V, i); return true; }
  const g = landFree(W, landBlocks(W), s.at[0], s.at[1]); if (!g || Math.hypot(g.x - P.me.x, g.y - P.me.y) <= 3) return false;
  sc.metAt = s.box; P.goal = g; P.then = () => ACTIONS.evopt(i); P.stuck = 0;
  return true;
}
// The way out: down out of the foot of the picture, the men after him, and then the answer that leaves is given.
// (Left from the door, nothing has come of it that needs reading: the school is back on the road at once.)
function roomLeave(V, i) {
  const sc = landOn(), P = sc && sc.party; if (!sc || (P && P.leaving)) return;
  const done = () => { sc.sent = V.at + ':' + i; ACTIONS.evopt(i); if (roomIs(landOn()) && !placeNow() && V.at === 0) landCont(); };
  if (!P) { done(); return; }
  P.leaving = true; P.goal = { x: P.me.x, y: LAND_OFF }; P.then = done; P.way = null; P.stuck = 0; SFX.ui('step');
}
// Esc, and the button for it: only from the door, where leaving costs nothing (landOut, in lands.js).
function roomOut() {
  const sc = landOn(), V = roomView(); if (!V || !V.live || V.at !== 0 || V.out < 0 || sc.told) return false;
  roomLeave(V, V.out);
  return true;
}

// ---------- the chart ----------
// What stands at a node, drawn small: for the chart, and for the key under it.
const ROOM_GLYPH = {
  mouth: '<path class="ln" d="M-5 5V-1a5 5 0 0 1 10 0V5"/>',
  fight: '<path class="ln" d="M-5-5 5 5M5-5-5 5"/>',
  find: '<path d="M0-6 5 0 0 6-5 0Z"/>',
  choice: '<path d="M-5-5H5V2H0L-3 5V2H-5Z"/>',
  hazard: '<path class="ln" d="M0-6 6 5H-6Z"/><path class="ln" d="M0-2V2"/>',
  rest: '<path d="M0-6C4-2 5 1 3 4 1 6-1 6-3 4-5 1-3-1 0-6Z"/>',
  quiet: '<circle r="2" class="dot"/>',
  heart: '<path d="M-5-1a5 5 0 0 1 10 0v2l-2 1v3h-6v-3l-2-1Z"/><circle cx="-2" cy="-1" r="1.2" class="eye"/><circle cx="2" cy="-1" r="1.2" class="eye"/>',
  unknown: '<text y="4">?</text>',
};
const ROOM_WORD = { mouth: 'the way in', fight: 'a fight', find: 'something to be found', choice: 'something to be decided', hazard: 'a danger of the place', rest: 'somewhere to rest', quiet: 'nothing', heart: 'the heart of it', unknown: 'not known' };
// The family's chart of the place (placeChart, in wilds.js), drawn: what has been seen of it, the way the column came,
// and the openings before it that lead off the edge of what is known. Told is for a place the column is not in, as it
// was told in town (placeChartOf): nothing on it is walked, and nobody stands in it.
function roomChartHtml(C, told) {
  const here = C.nodes.find(n => n.here), last = Math.max(...C.nodes.map(n => n.col)), wide = 48 + (last + (C.stubs.length ? 1 : 0)) * 48, X = c => 24 + c * 48, Y = r => 60 + r * 38, at = i => C.nodes.find(n => n.i === i);
  const word = n => ROOM_WORD[n.kind || 'unknown'] + (n.strength ? `, strength ${n.strength}` : '');
  const ways = C.ways.map(w => { const a = at(w.a), b = at(w.b); return `<line class="rway${w.walked ? ' walked' : ''}" x1="${X(a.col)}" y1="${Y(a.row)}" x2="${X(b.col)}" y2="${Y(b.row)}"/>`; }).join('');
  const stubs = C.stubs.map((st, q) => { const dy = (q - (C.stubs.length - 1) / 2) * 22, x = X(here.col), y = Y(here.row); return `<g class="rstub"><title>${st.name}: not known</title><line x1="${x}" y1="${y}" x2="${x + 34}" y2="${y + dy}"/><text x="${x + 41}" y="${y + dy + 4}">?</text></g>`; }).join('');
  const nodes = C.nodes.map(n => `<g class="rnode k-${n.kind || 'unknown'}${told ? '' : `${n.here ? ' here' : ''}${n.walked ? ' walked' : ''}${n.done ? ' done' : ''}`}" transform="translate(${X(n.col)} ${Y(n.row)})"><title>${n.here && !told ? 'You are here: ' : ''}${word(n)}</title><circle r="${n.kind === 'heart' ? 12 : 10}"/>${ROOM_GLYPH[n.kind || 'unknown']}${n.strength ? `<text class="rstr" y="22">${n.strength}</text>` : ''}</g>`).join('');
  const ahead = C.ways.filter(w => w.a === here.i).map(w => word(at(w.b))).concat(C.stubs.map(() => 'not known'));
  const words = told ? `The place as it was told to you: ${C.nodes.length} rooms. After the way in: ${C.nodes.filter(n => !n.here).map(word).join('; ')}.`
    : `Your chart of the place: ${C.nodes.length} ${C.nodes.length === 1 ? 'room' : 'rooms'} on it. You stand at ${word(here)}.${ahead.length ? ` Ahead: ${ahead.join('; ')}.` : ''}`;
  const kinds = Object.keys(ROOM_GLYPH).filter(k => C.nodes.some(n => (n.kind || 'unknown') === k));
  return `<div class="rchart"><span class="gl">${told ? 'As he drew it' : 'Your chart of it'}</span><svg viewBox="0 0 ${wide} 124" style="width:${Math.round(wide * 1.15)}px" role="img" aria-label="${words}">${ways}${stubs}${nodes}</svg>
    <div class="rkey">${kinds.map(k => `<span><svg viewBox="-9 -9 18 18" class="rnode k-${k}" aria-hidden="true">${ROOM_GLYPH[k]}</svg>${ROOM_WORD[k]}</span>`).join('')}</div></div>`;
}

// ---------- beside the picture ----------
// The chart, and what the room asks: its matter and the answers to it, or what the last answer came to.
function roomPanelHtml() {
  const sc = landOn(), V = roomView(), P = placeNow(), pe = G.pendingEvent, asked = !!pe && pe.id === 'wPlace' && !!V && V.live && !sc.told, E = EVENTS.wPlace;
  if (P && V && V.live) sc.chart = roomChartHtml(placeChart(P));      // (kept, to be shown still when the visit has just ended)
  let story = '';
  if (sc.told) story = `<div class="lstory"><h3>${sc.told.title}</h3><p class="evtext">${sc.told.html}</p>${sc.told.diff}<div class="row"><button class="primary" data-act="landcont">Continue<span class="key">Enter</span></button></div></div>`;
  else if (asked) {
    const btns = E.opts.map((o, i) => { const ok = !o.ok || o.ok(pe.c); return `<button class="evopt" data-act="evopt" data-v="${i}" ${ok ? '' : 'disabled'}><span class="k">${i + 1}</span><span>${o.label(pe.c)}</span>${ok ? '' : '<small>not possible now</small>'}</button>`; }).join('');
    story = `<div class="lstory"><h3>${E.title}</h3>${eventPeople(pe.c)}<p class="evtext">${E.text(pe.c)}</p><div class="evopts">${btns}</div>
      <div class="lfoot"><span>Your purse: <b class="num ${G.denarii < 0 ? 'bad' : ''}">${G.denarii}</b> denarii</span><span>Keys 1&ndash;${E.opts.length} answer</span></div></div>`;
  }
  const deep = P ? placeDeep(P) : 0, where = !P ? '' : !deep ? 'You stand at the way in. Every step inside takes a week.' : `${deep} ${deep === 1 ? 'room' : 'rooms'} in: ${weeksOf(placeWayOut(P))} back to open country.`;
  return `<div class="lhead"><div class="lt"><b>${V ? V.name : ''}</b><small>${where}</small></div></div><div class="rbody">${sc.chart || ''}${story}</div>`;
}
// The way out of the room, for the bottom right corner of its picture (landOutHtml, in lands.js): while the room is
// asking and lets the column go. At the way in it costs nothing; further in, the column walks out the way it came.
function roomOutHtml() {
  const sc = landOn(), V = roomView(), pe = G.pendingEvent, asked = !!pe && pe.id === 'wPlace' && !!V && V.live && !sc.told;
  if (!asked || V.out < 0) return '';
  return V.at === 0 ? `<button class="leave" data-act="landleave"${tip('Back to the map of the province. It costs nothing to have looked.')}>Leave<span class="key">Esc</span></button>`
    : `<button class="leave" data-act="landspot" data-v="leave"${tip('The column walks out the way it came. It takes the weeks it says, and the place is dealt again behind you.')}>${V.outName}</button>`;
}

// ---------- what the pictures share ----------
// A room is put down: where its three openings are ([x, the foot of the wall there, how high an opening can be]),
// where whoever is met stands, where a fire is laid when the column rests, where a find lies, and what paints it
// (which says, as it paints, what stands on the ground: nothing is written here of where a thing is). The painter is
// given Q: { V (roomView), D (the room), people (what stands on the ground, each [its foot, what paints it]), ways()
// (paints the openings: called once the wall they are in is up) }.
const ROOM_REST = [[-30, 6, 1], [30, 8, -1], [-46, -5, 1], [48, -3, -1], [-16, 16, 1], [14, 18, -1], [-62, 10, 1], [64, 12, -1]];
function roomAdd(key, set, o, paint) {
  const D = ROOMS[key] = { key, set, doors: o.doors || [[150, 150, 60], [320, 150, 60], [490, 150, 60]], stand: o.stand || [404, 172], fire: o.fire || [286, 168], find: o.find || [236, 160], slots: o.slots || null, facts: roomView, spots: roomSpots };
  D.walk = { key, top: 153, foot: 188, start: [96, 176],
    rest: V => (V && V.live && V.node === 'rest' ? ROOM_REST.map(([dx, dy, d]) => [D.fire[0] + dx, clamp(D.fire[1] + dy, 155, 186), d]) : null) };
  placeWalks[key] = D.walk;
  PLACE_SCENES[key] = { wild: true, indoor: !!o.indoor, floor: 150, draw(E) {
    const V = roomShown(key), people = []; let done = false;
    const ways = () => { if (done) return; done = true; for (const w of V.ways) { const [x, y, mh] = D.doors[w.slot], [bw, bh] = roomWaySize(V.set, w.look, mh); ROOM_WAY_PAINT[V.set](E, w.look, x, y, bw, bh); } };
    paint(E, { V, D, people, ways }); ways();
    roomThings(E, V, D, people);
    if (roomView() === V) people.push(...landParty(E, { from: 0, lanista: D.walk.start, at: ROOM_REST.map(([dx, dy]) => [96 + dx, 176 + dy / 2]), rest: null }));      // (the school is in the room it is in, and in no other)
    E.byDepth(people);
    if (V.live) { const spots = roomSpots(V); landMarks(E, spots); landHover(E, spots); }
  } };
}
// A row of a hole in a wall, y up from its foot: dark, with a rim.
function roomHole(R, x, y, w, h, half, rim, dark) {
  for (let k = 0; k < h; k++) { const hw = Math.max(1, Math.round(half(k / h) * w / 2)); R(x - hw - 2, y - k - 1, hw * 2 + 4, 1, rim); R(x - hw, y - k - 1, hw * 2, 1, dark); }
  for (let k = 2; k < h * 0.55; k++) { const hw = Math.max(1, Math.round(half(k / h) * w / 2 * 0.55)); R(x - hw, y - k, hw * 2, 1, '#1b1613'); }      // (a little can be seen of what is just inside)
}
const roomArch = u => Math.sqrt(Math.max(0, 1 - u * u * u));                         // round at the top, straight at the sides
const roomLow = u => Math.sqrt(Math.max(0, 1 - u * u));                              // a low half round
// An opening in rock.
function roomCaveWay(E, look, x, y, w, h) {
  const { R, T } = E, rim = '#2b2622', dark = '#0b0908', bone = '#e6dcc4';
  if (look === 'crack' || look === 'roots') roomHole(R, x, y, w, h, u => (0.3 + 0.7 * (1 - u)) * (0.8 + 0.4 * wildHash(Math.round(u * 9), 3, 811 + x)), rim, dark);
  else roomHole(R, x, y, w, h, look === 'crawl' || look === 'bed' ? roomLow : roomArch, rim, dark);
  R(x - (w >> 1) - 2, y - 1, w + 4, 2, rim);
  if (look === 'roots') for (let q = 0; q < 7; q++) { const rx = x - 12 + q * 4, len = 10 + Math.floor(wildHash(q, 1, 820) * 22), sw = Math.round(Math.sin(T * 1.3 + q) * 1.2); for (let k = 0; k < len; k += 2) R(rx + Math.round(sw * k / len), y - h - 6 + k, 1, 2, q % 2 ? '#6a4a2c' : '#4f361f'); }
  if (look === 'wet') { for (let k = 0; k < 16; k++) R(x - 3 + Math.round(Math.sin(k * 0.7) * 2), y + k, 5 + (k >> 2), 1, 'rgba(96,128,150,.55)'); const g = Math.floor(T * 3) % 16; R(x - 2 + Math.round(Math.sin(g * 0.7) * 2), y + g, 2, 1, '#cfe2ee'); R(x - (w >> 1) + 2, y - h + 6, 1, h - 8, 'rgba(120,150,170,.35)'); }
  if (look === 'bones') { for (let q = 0; q < 7; q++) { const bx = x - 20 + Math.floor(wildHash(q, 1, 830) * 40), by = y + 2 + Math.floor(wildHash(q, 2, 830) * 9); R(bx, by, 6 + (q % 3), 1, bone); R(bx - 1, by - 1, 2, 3, bone); } R(x + 10, y + 3, 5, 4, bone); R(x + 11, y + 4, 1, 1, dark); R(x + 13, y + 4, 1, 1, dark); }
  if (look === 'trail') for (let q = 0; q < 5; q++) { const px = x - 4 + (q % 2) * 7, py = y + 3 + q * 4; R(px, py, 3, 2, 'rgba(20,16,12,.5)'); R(px + 1, py - 1, 1, 1, 'rgba(20,16,12,.5)'); }
  if (look === 'bed') { for (let k = 0; k < 14; k++) R(x - 10 - k, y + k, 22 + k * 2, 1, 'rgba(150,140,120,.3)'); for (let q = 0; q < 9; q++) R(x - 18 + Math.floor(wildHash(q, 1, 840) * 38), y + 2 + Math.floor(wildHash(q, 2, 840) * 12), 3, 2, q % 2 ? '#8a8272' : '#6a6458'); }
  if (look === 'tunnel') for (const sd of [-1, 1]) for (let q = 0; q < 3; q++) R(x + sd * ((w >> 1) + 5 + q * 2), y - 20 + q * 3, 1, 9, 'rgba(20,16,12,.55)');      // clawed, at the height of a beast's shoulder
  if (look === 'crawl') { R(x - (w >> 1), y + 1, w, 2, 'rgba(20,16,12,.4)'); for (let q = 0; q < 4; q++) R(x - 14 + q * 9, y - h - 3 - (q % 2), 5, 2, '#3a342d'); }
}
// A way out of a clearing: a gap in the trees, trodden; or a gate in a fence.
function roomCampWay(E, look, x, y, w, h) {
  const { R, T } = E, SE = E.season, earth = '#84704e', earthD = '#6e5c40', dark = '#141a12', trunk = '#3a2a1c', hw = w >> 1;
  if (look === 'hatch') { R(x - hw - 2, y - 4, w + 4, h + 2, '#2a2018'); R(x - hw, y - 2, w, h - 2, '#6a4a2a'); for (let q = 1; q < 4; q++) R(x - hw + q * (w >> 2), y - 2, 1, h - 2, '#4a3220'); R(x - hw, y - 2, w, 1, '#8a6a42'); R(x - 3, y + 2, 6, 3, '#2a2420'); R(x - 2, y + 3, 4, 1, '#8a8478'); return; }
  if (look === 'gate') { R(x - hw - 5, y - h - 6, 5, h + 6, '#5a4028'); R(x + hw, y - h - 6, 5, h + 6, '#5a4028'); R(x - hw - 7, y - h - 8, w + 14, 5, '#6a4c30'); R(x - hw - 7, y - h - 8, w + 14, 1, '#8a6a42'); R(x - hw, y - h - 3, w, h + 3, '#100c0a'); R(x - hw, y - h - 3, w >> 1, h + 3, '#4a3422'); for (let q = 0; q < 3; q++) R(x - hw + 2 + q * 5, y - h - 3, 1, h + 3, '#33241a'); R(x - hw, y - (h >> 1), w >> 1, 2, '#2a2420'); R(x - hw - 5, y - 1, w + 10, 2, '#3a2a1c'); return; }
  // the gap, and the dark of the wood behind it; its head broken by what grows over it
  const fir = SE === 3 ? '#3a4a3a' : '#2f5a36';
  for (let k = 0; k < h; k++) { const g = Math.round(hw * roomArch(k / h)); R(x - g, y - k - 1, g * 2, 1, dark); }
  for (let q = 0; q < 5; q++) landBlob(R, x - hw + Math.round(q * w / 4), y - h + 3 + ((q * 5) % 7), 6, 4, q % 2 ? fir : '#263a26');
  for (let k = 0; k < h * 0.42; k++) { const u = k / (h * 0.42), g = Math.round((hw - 6) * (1 - u * 0.7)); E.ctx().globalAlpha = 0.9 - u * 0.8; R(x - g, y - k - 1, g * 2, 1, earthD); R(x - g + 2, y - k - 1, Math.max(0, g * 2 - 4), 1, earth); } E.ctx().globalAlpha = 1;      // the path going in, lost in the dark
  for (let k = 0; k < 12; k++) { R(x - hw + 6 - k, y + k, w - 12 + k * 2, 1, earth); R(x - hw + 6 - k, y + k, 2, 1, earthD); R(x + hw - 8 + k, y + k, 2, 1, earthD); }                                                                 // and coming out to you
  for (const sd of [-1, 1]) { R(x + sd * (hw + 2) - 2, y - h - 18, 5, h + 18, trunk); R(x + sd * (hw + 2) - 2, y - h - 18, 1, h + 18, '#523c28'); }
  if (look === 'stakes') { R(x - hw - 14, y - h + 6, 12, 3, '#4a3422'); R(x + hw + 2, y - h + 6, 12, 3, '#4a3422'); for (const sd of [-1, 1]) for (let q = 0; q < 3; q++) { const sx = x + sd * (hw + 4 + q * 5) - 2; R(sx, y - h, 4, h, '#6a4c30'); R(sx, y - h, 1, h, '#8a6a42'); R(sx + 1, y - h - 3, 2, 3, '#6a4c30'); } }
  if (look === 'cart') for (const sd of [-1, 1]) for (let k = -Math.round(h * 0.4); k < 12; k++) { const u = (k + h * 0.4) / (12 + h * 0.4); R(x + sd * Math.round(3 + u * (hw - 6)), y + k, 2, 1, '#3f3426'); }
  if (look === 'thorn') for (const sd of [-1, 1]) { landBlob(R, x + sd * (hw + 12), y - 9, 11, 9, SE === 3 ? '#4a4634' : '#3a4a2a'); for (let q = 0; q < 9; q++) R(x + sd * (hw + 4 + Math.floor(wildHash(q, 1, 850) * 16)), y - 16 + Math.floor(wildHash(q, 2, 850) * 14), 2, 1, '#c8c0a0'); }
  if (look === 'reeds') for (let q = 0; q < 16; q++) { const rx = x - hw - 8 + q * Math.round((w + 16) / 16), len = 14 + Math.floor(wildHash(q, 1, 860) * 14), sw = Math.round(Math.sin(T * 1.5 + q * 0.8) * 2); if (Math.abs(rx - x) < 8) continue; R(rx, y - len + 4, 1, len, SE >= 2 ? '#9a8a4a' : '#6a8a3a'); R(rx + sw, y - len, 2, 5, '#6a4a2a'); }
  if (look === 'reeds' || look === 'stream') { for (let k = 0; k < 12; k++) R(x - 6 - (k >> 1) + Math.round(Math.sin(k * 0.6) * 2), y + k, 12 + k, 1, 'rgba(86,120,140,.7)'); const g = Math.floor(T * 4) % 12; R(x - 3 + Math.round(Math.sin(g * 0.6) * 2), y + g, 4, 1, '#d8e8f0'); }
  if (look === 'gully') for (const sd of [-1, 1]) { for (let k = 0; k < 14; k++) R(x + sd * (hw - 2 + (k >> 1)) - 3, y - 14 + k, 7, 1, k < 3 ? '#8a7450' : '#5c4c36'); R(x + sd * (hw + 8) - 2, y - 2, 6, 4, '#7a7468'); }
  if (look === 'charcoal') { landBlob(R, x + hw + 16, y - 6, 12, 8, '#1c1a18'); R(x + hw + 6, y - 2, 22, 3, '#1c1a18'); for (let q = 0; q < 5; q++) { const u = ((T * 0.25 + q * 0.2) % 1); E.ctx().globalAlpha = 0.35 * (1 - u); R(x + hw + 15 + Math.round(Math.sin(u * 5 + q) * 4), y - 14 - Math.round(u * 34), 4 + Math.round(u * 5), 3, '#9a968e'); E.ctx().globalAlpha = 1; } for (let k = 0; k < 10; k++) R(x - 6 - k, y + k, 4, 1, 'rgba(20,18,16,.4)'); }
  if (look === 'horse') { R(x + hw + 6, y - 16, 2, 16, '#5a4028'); R(x + hw + 30, y - 16, 2, 16, '#5a4028'); R(x + hw + 4, y - 15, 30, 2, '#6a4c30'); R(x + hw + 16, y - 13, 1, 9, '#c8b890'); R(x + hw + 15, y - 5, 3, 3, '#c8b890'); for (let q = 0; q < 3; q++) R(x + hw + 10 + q * 7, y + 3 + (q % 2) * 2, 4, 2, '#4a3a22'); }
}
// A way on through old masonry.
function roomRuinWay(E, look, x, y, w, h) {
  const { R } = E, st = '#b5ad98', stL = '#d6cfbc', stD = '#8d866f', dark = '#0e0b0a', brick = '#a4583a', hw = w >> 1;
  if (look === 'stones') { for (const sd of [-1, 1]) { const sx = x + sd * (hw - 4) - 5; R(sx, y - h, 11, h, '#8a8a84'); R(sx, y - h, 2, h, '#a8a8a0'); R(sx + 9, y - h, 2, h, '#66665f'); R(sx + 2, y - h - 3, 7, 3, '#8a8a84'); R(sx + 3, y - h + 8, 4, 1, '#5a6a44'); } for (let k = 0; k < 12; k++) R(x - 8 - k, y + k - 2, 16 + k * 2, 1, k % 3 ? '#8a7a5a' : '#75664a'); R(x - 8, y - 12, 16, 10, 'rgba(30,36,26,.5)'); return; }
  if (look === 'steps') { R(x - hw - 3, y - 6, w + 6, h + 8, stD); R(x - hw, y - 4, w, h + 4, dark); for (let q = 0; q < 4; q++) { R(x - hw + q * 5, y - 2 + q * 5, w - q * 5, 2, shade(st, 0.75 - q * 0.14)); } R(x - hw - 3, y - 6, w + 6, 2, stL); R(x - hw - 5, y - 9, 4, 6, st); R(x + hw + 1, y - 9, 4, 6, st); return; }
  if (look === 'drain') { for (let k = 0; k < h; k++) { const g = Math.round(hw * Math.sqrt(Math.max(0, 1 - Math.pow((k - h / 2) / (h / 2), 2)))); R(x - g - 3, y - k - 1, g * 2 + 6, 1, k % 4 ? st : stD); R(x - g, y - k - 1, g * 2, 1, dark); } R(x - 3, y, 6, 9, 'rgba(60,70,50,.45)'); R(x - hw - 3, y - h - 3, w + 6, 3, stL); return; }
  if (look === 'hole') { roomHole(R, x, y, w, h, u => roomLow(u) * (0.8 + 0.3 * wildHash(Math.round(u * 6), 2, 870 + x)), '#6a4a34', dark); landBlob(R, x + hw + 12, y + 2, 13, 6, '#6b5a44'); R(x + hw + 4, y - 1, 16, 1, '#85725a'); R(x - hw - 14, y - 12, 1, 14, '#6a4a2a'); R(x - hw - 17, y - 13, 8, 2, '#5a5a5a'); return; }
  if (look === 'gap') { roomHole(R, x, y, w, h, u => (0.55 + 0.45 * (1 - u * u)) * (0.75 + 0.5 * wildHash(Math.round(u * 8), 1, 880 + x)), brick, dark); for (let q = 0; q < 7; q++) { const bx = x - hw - 6 + Math.floor(wildHash(q, 3, 881) * (w + 12)); R(bx, y + 1 + (q % 3) * 3, 7, 3, q % 2 ? st : brick); R(bx, y + 1 + (q % 3) * 3, 7, 1, q % 2 ? stL : '#c07050'); } return; }
  // a doorway, an arch, a gallery, a stair: squared jambs or a round head
  const round = look !== 'door', head = round ? hw : 0;
  R(x - hw - 5, y - h + head, 5, h - head, st); R(x + hw, y - h + head, 5, h - head, st); R(x - hw - 5, y - h + head, 1, h - head, stL); R(x + hw + 4, y - h + head, 1, h - head, stD);
  R(x - hw, y - h + head, w, h - head, dark);
  if (round) for (let k = 0; k < hw + 5; k++) { const o = Math.round(Math.sqrt(Math.max(0, (hw + 5) * (hw + 5) - k * k))), i = k < hw ? Math.round(Math.sqrt(hw * hw - k * k)) : 0; R(x - o, y - h + head - k - 1, o * 2, 1, (k >> 2) % 2 ? st : stD); if (i) R(x - i, y - h + head - k - 1, i * 2, 1, dark); }
  else { R(x - hw - 7, y - h - 6, w + 14, 6, st); R(x - hw - 7, y - h - 6, w + 14, 1, stL); R(x - hw - 7, y - h - 1, w + 14, 1, stD); }
  R(x - hw - 6, y - 2, w + 12, 3, stD); R(x - hw - 6, y - 2, w + 12, 1, stL);
  if (look === 'arch') { R(x + 4, y - h - 6, hw + 4, 12, '#2a241e'); for (let q = 0; q < 5; q++) { const bx = x + hw - 8 + q * 6; R(bx, y - 5 - (q % 2) * 4, 8, 5, st); R(bx, y - 5 - (q % 2) * 4, 8, 1, stL); } }      // (half its head is down, and lies before it)
  if (look === 'gallery') for (let q = 1; q < 4; q++) { const s = 1 - q * 0.22, gw = Math.round(hw * s), gh = Math.round((h - 6) * s), c = shade('#3a342c', 1 - q * 0.2); R(x - gw, y - gh, 2, gh, c); R(x + gw - 2, y - gh, 2, gh, c); R(x - gw, y - gh, gw * 2, 2, c); }
  if (look === 'stair') { for (let q = 0; q < 6; q++) R(x - hw + q * Math.round(w / 7), y - 4 - q * Math.round((h - 12) / 6), w - q * Math.round(w / 7), 2, shade(st, 0.7 - q * 0.08)); R(x - hw - 16, y - 7, 12, 7, st); R(x - hw - 16, y - 7, 12, 1, stL); R(x - hw - 10, y - 12, 9, 5, stD); }
}
const ROOM_WAY_PAINT = { cave: roomCaveWay, camp: roomCampWay, ruin: roomRuinWay };

// What the men of a place look like, by the place.
const ROOM_MEN = {
  camp: [{ tunic: '#5a4a3a', item: 'sword' }, { tunic: '#4a5a3a', item: 'staff' }, { tunic: '#6a4a34', item: 'sword' }, { tunic: '#3f4a4a', item: 'sword' }],
  ruin: [{ tunic: '#6a6458', item: 'staff' }, { tunic: '#4a4a52', item: 'sword' }, { tunic: '#7a6a4a', item: 'staff' }, { tunic: '#55504a', item: 'sword' }],
  cave: [{ tunic: '#5a4a3a', item: 'staff' }, { tunic: '#4a4034', item: 'sword' }],
};
const ROOM_FOE_AT = [[0, 0], [28, -7], [16, 9], [46, 3], [-14, -9], [60, -8], [38, 13], [72, 8]];
// What is in the room besides its walls: whoever bars the way; the fire the column rests at; what was found, opened.
function roomThings(E, V, D, people) {
  const { R, T } = E, [fx, fy] = D.stand;
  V.foes.slice(0, 8).forEach((what, i) => { const x = fx + ROOM_FOE_AT[i][0], y = fy + ROOM_FOE_AT[i][1], lead = i === 0 && V.node === 'heart', bob = Math.sin(T * 2.2 + i * 1.9) > 0.6 ? 1 : 0;
    people.push([y, () => {
      if (what === 'wolf') landDog(R, x, y, -1, { c: i % 2 ? '#6a6a66' : '#8a8a84', down: !lead && bob > 0, bob: 0 });
      else if (what === 'boar' || what === 'bear' || what === 'lion') landBeast(R, what, x, y, -1, { big: lead, bob: -bob, tail: Math.sin(T * 2 + i) > 0 });
      else { const set = V.kind === 'barrow' ? 'ruin' : V.set, look = what === 'chief' ? { tunic: V.kind === 'barrow' ? '#3a5a7a' : '#7a2a20', item: 'sword', hair: '#1c1310' } : ROOM_MEN[set][i % ROOM_MEN[set].length]; E.P(x, y, -1, Object.assign({ skin: TOWN_SKINS[i % 4], hair: i % 2 ? '#2a1c14' : '#5a3a22' }, look)); if (what === 'chief') { R(x - 3, y - 30, 6, 2, '#c9a21e'); R(x + 2, y - 20, 2, 9, '#5a2018'); } }
    }]); });
  if (V.live && V.node === 'rest') people.push([D.fire[1], () => landCampfire(E, D.fire[0], D.fire[1])]);
  if (V.node === 'find') { const [x, y] = D.find; people.push([y, () => { R(x - 9, y - 2, 20, 2, 'rgba(0,0,0,.25)'); R(x - 8, y - 9, 16, 8, '#6a4a2a'); R(x - 8, y - 9, 16, 1, '#8a6a42'); R(x - 8, y - 5, 16, 1, '#3a2a1c'); R(x - 9, y - 16, 16, 7, '#5a3e24'); R(x - 9, y - 16, 16, 1, '#8a6a42'); R(x - 7, y - 10, 12, 2, '#1c1410'); R(x - 1, y - 6, 2, 3, '#b0a890'); R(x + 10, y - 3, 5, 2, '#b98a34'); R(x + 13, y - 1, 3, 1, '#c8b890'); }]); }      // (its lid thrown back, and what was not worth carrying left beside it)
}

// ---------- a den of beasts: the hillside it opens in, three places inside it, and where they sleep ----------
const roomGrass = E => ['#7a9a4c', '#829448', '#8a824a', '#767a5a'][E.season];
// Open ground from y down, in the colour of the season, with what grows in it.
function roomTurf(E, y, seed) {
  const { R, T } = E, g = roomGrass(E), gd = shade(g, 0.8), gl = shade(g, 1.14), gust = E.wx.gust || 0;
  R(0, y, 590, 190 - y, g);
  for (let x = 0; x < 590; x += 4) R(x, y - 1 - ((x * 7) % 3), 4, 3, gd);
  E.bare(() => {                                   // (what grows in it is walked through)
    for (let i = 0; i < 70; i++) { const gx = Math.floor(wildHash(i, 1, seed) * 586), gy = y + 6 + Math.floor(wildHash(i, 2, seed) * (182 - y)), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, gd); R(gx + 2 + sw, gy - 5, 1, 6, gl); }
    for (let i = 0; i < 60; i++) R(Math.floor(wildHash(i, 3, seed) * 586), y + 4 + Math.floor(wildHash(i, 4, seed) * (184 - y)), 3, 1, i % 3 ? gd : gl);
  });
}
// The rock of a cave from its roof down to the floor (roof: how far down the roof comes at x), in beds, with what hangs from it.
function roomCaveBack(E, roof, seed) {
  const { R } = E, ctx = E.ctx(), c = '#4c463e', cd = '#35302a', cl = '#62594d';
  R(0, 0, 590, 152, '#211d19');
  for (let q = 0; q < 60; q++) { const x = Math.floor(wildHash(q, 21, seed) * 570), y = Math.floor(wildHash(q, 22, seed) * 110), w = 14 + Math.floor(wildHash(q, 23, seed) * 40); if (y < roof(x) - 4) { R(x, y, w, 1, '#171411'); R(x + 3, y + 1, w - 5, 1, '#2c2722'); } }      // the weight of rock overhead
  for (let x = 0; x < 590; x += 5) { const t = roof(x); R(x, t, 5, 152 - t, c); R(x, t, 5, 4, cd); R(x, t + 4, 5, 2, '#403a33'); }
  ctx.globalAlpha = 0.5; for (let q = 0; q < 9; q++) { const x = 30 + Math.floor(wildHash(q, 9, seed) * 530), y = 70 + Math.floor(wildHash(q, 10, seed) * 60), rx = 26 + Math.floor(wildHash(q, 11, seed) * 34), ry = 12 + Math.floor(wildHash(q, 12, seed) * 14); if (y - ry > roof(x) + 4) { landBlob(R, x, y, rx, ry, q % 3 ? '#575044' : '#3b352e'); landBlob(R, x - 3, y - 3, rx - 6, ry - 4, q % 3 ? '#5f574a' : '#443d35'); } } ctx.globalAlpha = 1;      // great shoulders of it, standing out and falling back
  for (let x = 0; x < 590; x += 5) { R(x, 138, 5, 14, 'rgba(20,16,12,.16)'); R(x, 146, 5, 6, 'rgba(20,16,12,.2)'); }      // (darker where the wall comes down to the floor)
  for (let b = 0; b < 8; b++) for (let q = 0; q < 14; q++) { const x = Math.floor(wildHash(q, b, seed) * 560), y = 34 + b * 15 + Math.floor(wildHash(q, b, seed + 1) * 9), w = 12 + Math.floor(wildHash(q, b, seed + 2) * 30); if (y > roof(x) + 8 && y > roof(x + w) + 8) { R(x, y, w, 1, cd); R(x + 2, y + 1, w - 3, 1, cl); } }
  for (let q = 0; q < 70; q++) { const x = Math.floor(wildHash(q, 15, seed) * 586), y = Math.floor(30 + wildHash(q, 16, seed) * 116); if (y > roof(x) + 6) R(x, y, 2 + (q % 3), 1 + (q % 2), q % 3 ? cd : cl); }
  for (let q = 0; q < 30; q++) { const x = Math.floor(wildHash(q, 17, seed) * 580), t = roof(x), len = 6 + Math.floor(wildHash(q, 18, seed) * 22); for (let k = 0; k < len; k++) { const w = Math.max(1, Math.round((len - k) / 3)); R(x - (w >> 1), t + k, w, 1, k < 2 ? cd : k % 3 ? c : cl); } }      // what hangs from the roof
  for (let q = 0; q < 12; q++) { const x = 10 + Math.floor(wildHash(q, 19, seed) * 570), len = 5 + Math.floor(wildHash(q, 20, seed) * 12); for (let k = 0; k < len; k++) { const w = Math.max(1, Math.round((len - k) / 2.5)); R(x - (w >> 1), 150 - len + k, w, 1, k % 3 ? '#5a5247' : cl); } }      // and what has grown up to meet it
}
function roomCaveFloor(E, seed) {
  const { R } = E, c = '#574e42', cd = '#3f382f', cl = '#6d6253';
  R(0, 150, 590, 40, c);
  for (let x = 0; x < 590; x += 4) R(x, 149 - (wildHash(x, 1, seed) < 0.4 ? 1 : 0), 4, 3, cd);
  E.bare(() => {                                   // (the loose stone of it is stepped over)
    for (let q = 0; q < 90; q++) R(Math.floor(wildHash(q, 2, seed) * 586), 155 + Math.floor(wildHash(q, 3, seed) * 32), 3 + (q % 4) * 2, 1, q % 3 ? cd : cl);
    for (let q = 0; q < 14; q++) { const x = Math.floor(wildHash(q, 4, seed) * 580), y = 156 + Math.floor(wildHash(q, 5, seed) * 30); R(x, y, 5, 3, cl); R(x, y + 2, 5, 1, cd); R(x + 1, y - 1, 3, 1, cl); }
  });
}
// Bones lying about, n of them, in a box: they lie on the ground, and are walked over.
function roomBones(E, x0, y0, w, h, n, seed) {
  const R = E.R, bone = '#e6dcc4', bd = '#b8ad92';
  E.bare(() => { for (let q = 0; q < n; q++) { const x = x0 + Math.floor(wildHash(q, 1, seed) * w), y = y0 + Math.floor(wildHash(q, 2, seed) * h); if (q % 5 === 4) { R(x, y - 3, 6, 5, bone); R(x + 1, y - 2, 1, 2, '#1c1410'); R(x + 4, y - 2, 1, 2, '#1c1410'); R(x + 1, y + 2, 4, 1, bd); } else if (q % 5 === 3) { for (let r = 0; r < 4; r++) { R(x + r * 3, y - 5, 1, 5, bone); R(x + r * 3, y - 6, 2, 1, bone); } R(x - 1, y, 13, 1, bd); } else { R(x, y, 7 + (q % 3), 1, bone); R(x - 1, y - 1, 2, 3, bone); R(x + 6 + (q % 3), y - 1, 2, 3, bd); } } });
}
// The hillside: bare rock, higher to the right, with the holes in it; the ground before them trodden bare, and bones in the grass.
roomAdd('room_cave_mouth', 'cave', { doors: [[250, 150, 44], [384, 150, 52], [516, 150, 44]], stand: [410, 174] }, (E, Q) => {
  const { R, T } = E, SE = E.season, grass = roomGrass(E), rock = '#6f675c', rockL = '#8a8073', rockD = '#4e483f', far = shade(grass, 0.86);
  const top = x => Math.round(120 - clamp((x - 130) / 170, 0, 1) * 84 + Math.sin(x / 37) * 5 + Math.sin(x / 11) * 2);
  for (let x = 0; x < 590; x += 6) { const h = Math.round(112 + Math.sin(x / 90) * 4); R(x, h, 6, 40, far); R(x, h, 6, 2, shade(roomGrass(E), 0.76)); }      // the heath behind
  for (let i = 0; i < 5; i++) { const tx = 14 + i * 24 + (i * 7) % 9, h = 30 + (i * 13) % 18, c1 = SE === 3 ? '#3a4a3a' : '#2f5a36', c2 = SE === 3 ? '#445444' : '#356a3c'; R(tx + 3, 132, 2, 14, '#3a2a1c'); for (let q = 0; q < h; q += 3) { const w = Math.round(2 + (q / h) * 8); R(tx + 4 - w, 136 - h + q, w * 2, 3, q % 2 ? c1 : c2); } }
  for (let x = 124; x < 590; x += 4) { const t = top(x); R(x, t, 4, 152 - t, rock); R(x, t, 4, 3, rockL); R(x, t + 3, 4, 2, shade(rock, 1.08)); }
  for (let b = 0; b < 9; b++) for (let q = 0; q < 12; q++) { const x = 130 + Math.floor(wildHash(q, b, 901) * 440), y = 46 + b * 12 + Math.floor(wildHash(q, b, 902) * 8), w = 10 + Math.floor(wildHash(q, b, 903) * 30); if (y > top(x) + 6 && y > top(x + w) + 6) { R(x, y, w, 1, rockD); R(x + 2, y + 1, w - 3, 1, rockL); } }
  for (let q = 0; q < 12; q++) { const x = 150 + Math.floor(wildHash(q, 1, 904) * 420), y0 = top(x) + 8, len = 14 + Math.floor(wildHash(q, 2, 904) * 30); for (let k = 0; k < len; k += 2) R(x + Math.round(Math.sin(k * 0.3 + q) * 2), y0 + k, 1, 2, rockD); }      // cracks running down it
  for (let x = 128; x < 590; x += 9) { const t = top(x); landBlob(R, x + 3, t - 2, 6 + (x % 4), 4, SE === 3 ? '#5a5e46' : SE === 2 ? '#7a7240' : '#4f7a3a'); if (x % 27 === 0) { R(x + 2, t - 14, 2, 12, '#3a2a1c'); landBlob(R, x + 3, t - 16, 7, 6, SE === 3 ? '#4a523e' : '#3f6a34'); } }
  roomTurf(E, 150, 905);
  E.bare(() => { landBlob(R, 384, 170, 196, 15, '#8a7a5a'); for (let q = 0; q < 40; q++) R(200 + Math.floor(wildHash(q, 1, 906) * 370), 158 + Math.floor(wildHash(q, 2, 906) * 26), 4, 1, q % 2 ? '#75664a' : '#9a8a68'); });      // (the ground trodden bare before the holes)
  E.wet(150); landSnow(E, 150, 40);
  Q.ways();
  roomBones(E, 150, 160, 90, 22, 5, 907); roomBones(E, 300, 176, 240, 10, 5, 908);
  if (E.night < 0.5) { const hop = Math.sin(T * 0.8) > 0.9 ? 1 : 0; E.stands(161, { open: true }); R(176, 157 - hop, 6, 4, '#1c1310'); R(181, 155 - hop, 3, 3, '#1c1310'); R(184, 156 - hop, 2, 1, '#5a5048'); E.stands(); }      // a crow at the bones (it is walked through)
});
// A low gallery, where the roof comes down to a man's shoulder.
roomAdd('room_cave_0', 'cave', { indoor: true, doors: [[168, 150, 36], [330, 150, 34], [492, 150, 36]], stand: [408, 174] }, (E, Q) => {
  const { R } = E, roof = x => Math.round(98 + Math.sin(x / 70) * 9 + Math.sin(x / 23) * 4);
  roomCaveBack(E, roof, 911); roomCaveFloor(E, 912);
  for (const px of [86, 252, 418, 556]) { const t = roof(px); for (let y = t; y < 152; y++) { const w = 7 + Math.round(Math.abs(y - (t + 152) / 2) / 6); R(px - w, y, w * 2, 1, '#514a41'); R(px - w, y, 2, 1, '#665d50'); R(px + w - 3, y, 3, 1, '#37322c'); } }      // where roof and floor have grown together
  Q.ways();
  for (let q = 0; q < 6; q++) R(40 + q * 100 + (q * 37) % 30, 153, 14, 2, 'rgba(230,225,205,.25)');      // (droppings, under where bats hang)
  for (let q = 0; q < 9; q++) { const bx = 30 + Math.floor(wildHash(q, 1, 913) * 530), by = roof(bx) + 5; R(bx, by, 2, 4, '#1a1512'); R(bx - 1, by + 3, 4, 2, '#1a1512'); }
  E.shaft([[0, 104], [0, 150], [70, 186], [0, 186]]);
});
// A chamber where water drips into a black pool.
roomAdd('room_cave_1', 'cave', { indoor: true, doors: [[120, 150, 56], [300, 150, 46], [488, 150, 56]], stand: [452, 174], fire: [150, 172], find: [86, 162] }, (E, Q) => {
  const { R, T } = E, ctx = E.ctx(), roof = x => Math.round(28 + Math.sin(x / 90) * 12 + Math.sin(x / 31) * 6);
  roomCaveBack(E, roof, 921); roomCaveFloor(E, 922);
  for (let y = roof(396) + 2; y < 150; y++) { const w = 8 + Math.round(Math.sin(y / 9) * 3 + Math.abs(y - 96) / 9); R(396 - w, y, w * 2, 1, y % 5 ? '#6f685b' : '#7d7567'); R(396 - w, y, 2, 1, '#8d8576'); R(396 + w - 3, y, 3, 1, '#4c463e'); }      // a pillar of flowstone, pale
  Q.ways();
  // the pool: black, and ringed where the drop falls into it (nobody walks into it)
  E.shut(238, 161, 362, 178);
  E.bare(() => { landBlob(R, 300, 169, 66, 9, '#2a2620'); landBlob(R, 300, 169, 62, 7, '#0c1014'); E.water(238, 162, 124, 14, { round: true, k: 0.5 }); R(262, 165, 30, 1, 'rgba(120,150,170,.3)'); R(310, 172, 24, 1, 'rgba(120,150,170,.2)'); });
  const u = (T % 2.4) / 2.4;
  if (u < 0.45) R(300, Math.round(roof(300) + 14 + (u / 0.45) * (153 - roof(300))), 1, 3, '#b8d0e0');
  else { const k = (u - 0.45) / 0.55, rw = Math.round(4 + k * 26); ctx.globalAlpha = 0.6 * (1 - k); R(300 - rw, 168, rw * 2, 1, '#9ab8c8'); R(300 - (rw >> 1), 170, rw, 1, '#9ab8c8'); ctx.globalAlpha = 1; }
  R(299, roof(300) + 8, 3, 8, '#62594d'); R(300, roof(300) + 15, 1, 2, '#b8d0e0');
});
// A ledge of rock above a drop, with a cold wind coming up it.
roomAdd('room_cave_2', 'cave', { indoor: true, doors: [[110, 150, 54], [250, 150, 48], [392, 150, 54]], stand: [300, 168], fire: [150, 172], find: [60, 160] }, (E, Q) => {
  const { R, T } = E, ctx = E.ctx(), roof = x => Math.round(34 + Math.sin(x / 80) * 10 + Math.sin(x / 27) * 5 + clamp((x - 430) / 160, 0, 1) * 30);
  roomCaveBack(E, roof, 931); roomCaveFloor(E, 932);
  Q.ways();
  // the drop: the ledge breaks off, and there is nothing under it but dark and what blows up out of it
  for (let y = 150; y < 190; y += 3) E.shut(Math.round(590 - 126 - (y + 2 - 150) * 2.2) + 3, y, 590, y + 3);      // (and nobody walks off it: the ground is shut from the lip of the ledge out)
  E.bare(() => { for (let y = 150; y < 190; y++) { const x0 = Math.round(590 - 126 - (y - 150) * 2.2); R(x0, y, 590 - x0, 1, '#070605'); R(x0 - 3, y, 4, 1, y % 3 ? '#6d6253' : '#3f382f'); } });
  for (let q = 0; q < 7; q++) R(470 + q * 17, 150 + ((q * 5) % 4), 9, 3, '#3f382f');
  Q.people.push([189, () => { for (let q = 0; q < 9; q++) { const k = ((T * 0.16 + q * 0.11) % 1), mx = 470 + Math.round(wildHash(q, 1, 933) * 110 + Math.sin(T * 0.7 + q) * 8), my = 190 - Math.round(k * 70); ctx.globalAlpha = 0.16 * Math.sin(k * Math.PI); landBlob(R, mx, my, 16, 5, '#aab4b8'); } ctx.globalAlpha = 1; }]);      // the cold of it, rising
  for (let q = 0; q < 12; q++) { const k = ((T * 0.5 + q * 0.083) % 1); R(456 + Math.round(wildHash(q, 2, 934) * 120 - k * 60), 186 - Math.round(k * 120), 1, 1, 'rgba(200,205,200,.5)'); }
});
// Where they sleep: a wide chamber, a hole in its roof, and what they have dragged in.
roomAdd('room_cave_heart', 'cave', { indoor: true, stand: [372, 172], doors: [[120, 150, 50], [300, 150, 50], [500, 150, 50]] }, (E, Q) => {
  const { R } = E, roof = x => Math.round(24 + Math.sin(x / 85) * 10 + Math.sin(x / 29) * 5);
  roomCaveBack(E, roof, 941);
  for (let y = 0; y < roof(410) + 8; y++) { const w = 10 + Math.round(y / 6); R(410 - w, y, w * 2, 1, y < roof(410) - 6 ? '#b8c4cc' : '#8a949a'); }      // the hole in the roof, and the day in it
  roomCaveFloor(E, 942);
  Q.ways();
  E.shaft([[396, roof(410)], [424, roof(410)], [470, 186], [350, 186]]);
  roomBones(E, 30, 151, 200, 8, 9, 943); roomBones(E, 470, 152, 100, 10, 6, 944); roomBones(E, 120, 170, 160, 14, 6, 945);
  E.bare(() => { landBlob(R, 412, 160, 78, 9, '#4a4030'); for (let q = 0; q < 40; q++) { const bx = 340 + Math.floor(wildHash(q, 1, 946) * 144), by = 152 + Math.floor(wildHash(q, 2, 946) * 14); R(bx, by, 5, 1, q % 3 ? '#7a6a40' : '#5a4a2c'); } });      // the bed of bracken and hair they lie on
  { const cx = 222, cy = 160; E.stands(cy + 2); R(cx - 16, cy - 6, 30, 8, '#5a2a20'); R(cx - 16, cy - 6, 30, 1, '#7a3a2c'); for (let r = 0; r < 6; r++) { R(cx - 12 + r * 4, cy - 14, 1, 9, '#e6dcc4'); R(cx - 12 + r * 4, cy - 15, 3, 1, '#e6dcc4'); } R(cx + 14, cy - 4, 9, 2, '#e6dcc4'); R(cx - 26, cy - 3, 11, 5, '#6a5a3a'); E.stands(); }      // something large, half eaten
});

// ---------- an outlaw camp: the edge of the wood, three places in it, and the leader's fire ----------
// The wood behind a clearing: firs, and nearer trees over them, their feet at y.
function roomWood(E, y, seed, deep) {
  const { R, T } = E, SE = E.season, gust = E.wx.gust || 0, c1 = SE === 3 ? '#3a4a3a' : '#2f5a36', c2 = SE === 3 ? '#445444' : '#356a3c';
  R(0, y - 30, 590, 34, SE === 3 ? '#2a3228' : '#1f3322');
  for (let i = 0; i < 40; i++) { const tx = i * 15 + (i * 7) % 9, h = 40 + Math.floor(wildHash(i, 1, seed) * 34); R(tx + 3, y - 14, 2, 16, '#3a2a1c'); for (let q = 0; q < h; q += 3) { const w = Math.round(2 + (q / h) * 9), sw = Math.round(Math.sin(T * 1.1 + i) * gust * 2 * (1 - q / h)); R(tx + 4 - w + sw, y - 4 - h + q, w * 2, 3, q % 2 ? c1 : c2); } }
  const leaf = SE === 3 ? null : SE === 2 ? ['#8a6a2a', '#a07a30', '#7a5a26'] : ['#3f6a34', '#4f7a3a', '#35602e'];
  for (let i = 0; i < (deep ? 11 : 7); i++) { const tx = 20 + i * (deep ? 54 : 86) + Math.floor(wildHash(i, 2, seed) * 30), th = 70 + Math.floor(wildHash(i, 3, seed) * 26);
    R(tx - 3, y - th, 7, th + 2, '#3a2a1c'); R(tx - 3, y - th, 2, th + 2, '#523c28'); R(tx + 3, y - th, 1, th + 2, '#2a1e14');
    for (const [bx, by, bl] of [[-1, 0.9, -16], [1, 0.8, 18], [-1, 0.62, -12]]) for (let k = 0; k < Math.abs(bl); k++) R(tx + bx * k, y - Math.round(th * by) - (k >> 1), 2, 2, '#3a2a1c');
    if (leaf) for (let q = 0; q < 5; q++) { const sw = Math.round(Math.sin(T * 0.9 + i + q) * gust * 3); landBlob(R, tx - 22 + q * 11 + sw, y - th - 4 + ((q * 7) % 12) - (q === 2 ? 10 : 0), 15, 10, leaf[(i + q) % 3]); }
    else if (E.snow > 0.03) { E.ctx().globalAlpha = 0.7 * E.snow; R(tx - 3, y - th - 1, 7, 2, '#eef3f9'); E.ctx().globalAlpha = 1; } }
}
// The trodden floor of a clearing, and bracken at its edges.
function roomClearing(E, seed) {
  const { R } = E, SE = E.season;
  roomTurf(E, 148, seed);
  E.bare(() => {                                   // (trodden earth, and bracken that is walked through)
    landBlob(R, 300, 171, 250, 15, '#84704e'); for (let q = 0; q < 50; q++) R(60 + Math.floor(wildHash(q, 1, seed + 1) * 470), 159 + Math.floor(wildHash(q, 2, seed + 1) * 26), 4, 1, q % 2 ? '#6e5c40' : '#96825e');
    for (let i = 0; i < 12; i++) { const fx = i < 6 ? 4 + i * 9 : 530 + (i - 6) * 10, fy = 154 + (i * 17) % 30; for (let q = -2; q <= 2; q++) R(fx + q * 2, fy - 5 + Math.abs(q) * 2, 2, 5 - Math.abs(q), SE >= 2 ? '#8a6a3a' : '#4a7a3a'); }
  });
  E.wet(148); landSnow(E, 148, 42);
}
// The edge of the wood: the track going in under the trees, a trunk felled across it, and a watcher's perch.
roomAdd('room_camp_mouth', 'camp', { doors: [[236, 148, 60], [376, 148, 60], [512, 148, 60]], stand: [410, 174] }, (E, Q) => {
  const { R } = E;
  roomWood(E, 148, 951, false); roomClearing(E, 952);
  Q.ways();
  R(300, 62, 46, 3, '#6a4c30'); R(300, 62, 46, 1, '#8a6a42'); R(302, 65, 2, 10, '#5a4028'); R(342, 65, 2, 10, '#5a4028'); for (let k = 0; k < 9; k++) R(296, 66 + k * 9, 6, 1, '#6a4c30'); R(296, 62, 1, 86, '#5a4028'); R(301, 62, 1, 86, '#5a4028'); R(304, 50, 38, 12, 'rgba(60,50,30,.5)'); R(304, 50, 38, 1, '#7a6a48');      // a perch in a tree, with a screen of branches, and the ladder up to it
  Q.people.push([164, () => { R(86, 154, 96, 9, '#4a3422'); R(86, 154, 96, 2, '#6a4c30'); R(86, 162, 96, 1, '#2a1e14'); for (let q = 0; q < 4; q++) R(100 + q * 22, 149 - (q % 2) * 3, 2, 6, '#3a2a1c'); R(180, 154, 4, 9, '#8a6a42'); R(181, 156, 2, 5, '#c8a878'); }]);      // the trunk, felled to stop a cart
  R(206, 120, 1, 30, '#5a4028'); R(207, 121, 7, 4, '#8a2a20'); R(207, 125, 5, 3, '#7a2418');      // their mark, on a pole
});
// A hollow of trampled bracken between the outer fires.
roomAdd('room_camp_0', 'camp', { doors: [[150, 148, 60], [316, 148, 60], [486, 148, 60]], stand: [404, 174], fire: [250, 172] }, (E, Q) => {
  const { R } = E, SE = E.season;
  roomWood(E, 148, 961, true); roomClearing(E, 962);
  Q.ways();
  E.bare(() => { for (let i = 0; i < 26; i++) { const fx = 30 + Math.floor(wildHash(i, 1, 963) * 530), fy = 153 + Math.floor(wildHash(i, 2, 963) * 8); for (let q = -2; q <= 2; q++) R(fx + q * 2, fy - 3 + Math.abs(q), 2, 4 - Math.abs(q), SE >= 2 ? '#7a5a30' : '#3f6a34'); } });      // bracken, trodden flat in the middle and standing round the edge
  Q.people.push([164, () => landCampfire(E, 66, 164)], [166, () => landCampfire(E, 542, 166)]);
  Q.people.push([158, () => { R(206, 128, 1, 30, '#6a4a2a'); R(205, 124, 3, 5, '#a8a8a2'); R(196, 156, 24, 3, '#6a5a3a'); R(196, 156, 24, 1, '#8a7a52'); }, { open: true }]);      // a spear stuck in the ground, and a bedroll (stepped over)
});
// A row of lean-tos beside a midden.
roomAdd('room_camp_1', 'camp', { doors: [[60, 148, 56], [372, 148, 56], [540, 148, 56]], slots: [[], [1], [1, 2], [0, 1, 2]], stand: [404, 176], fire: [300, 174], find: [226, 160] }, (E, Q) => {
  const { R, T } = E;
  roomWood(E, 148, 971, false); roomClearing(E, 972);
  Q.ways();
  for (let i = 0; i < 3; i++) { const x = 104 + i * 72;      // each a slope of poles and hides, propped at the front
    for (let k = 0; k < 40; k++) { const w = Math.round(k * 1.5); R(x + 58 - w, 110 + k, w, 1, k % 6 ? (i % 2 ? '#7a6444' : '#6a583c') : '#4f4230'); }
    R(x + 58, 110, 2, 40, '#4a3422'); R(x - 2, 149, 62, 2, '#3a2a1c'); for (let k = 12; k < 40; k++) R(x + 60 - Math.round(k * 1.5) + 4, 110 + k, Math.max(0, Math.round(k * 1.5) - 8), 1, '#1a1410'); R(x + 14, 143, 30, 5, '#6a5a3a'); R(x + 14, 143, 30, 1, '#8a7a52'); }
  landBlob(R, 468, 149, 34, 9, '#4a4030'); for (let q = 0; q < 22; q++) R(438 + Math.floor(wildHash(q, 1, 973) * 60), 141 + Math.floor(wildHash(q, 2, 973) * 10), 4, 2, ['#6a5a3a', '#e6dcc4', '#3a3226', '#8a4a2a'][q % 4]);      // the midden
  if (E.night < 0.5) for (let q = 0; q < 2; q++) { const hop = Math.sin(T * 1.1 + q * 2) > 0.8 ? 1 : 0, cx = 452 + q * 30; R(cx, 136 - hop, 6, 4, '#1c1310'); R(cx + 5, 134 - hop, 3, 3, '#1c1310'); R(cx + 8, 135 - hop, 2, 1, '#5a5048'); }
});
// The wagon park, under the trees.
roomAdd('room_camp_2', 'camp', { doors: [[62, 148, 58], [300, 148, 58], [536, 148, 58]], stand: [404, 176], fire: [300, 176], find: [208, 164] }, (E, Q) => {
  const { R } = E;
  roomWood(E, 148, 981, true); roomClearing(E, 982);
  Q.ways();
  const wagon = (x, tilt) => { const wheel = wx => { landBlob(R, wx, 140, 10, 10, '#3a2a1c'); landBlob(R, wx, 140, 7, 7, '#7a6648'); R(wx - 8, 139, 16, 2, '#3a2a1c'); R(wx - 1, 132, 2, 16, '#3a2a1c'); R(wx - 2, 138, 4, 4, '#2a1e14'); };
    R(x - 36, 118, 72, 14, '#6a4c30'); R(x - 36, 118, 72, 1, '#8a6a42'); for (let q = 0; q < 6; q++) R(x - 34 + q * 12, 119, 1, 13, '#4a3422'); R(x - 38, 131, 76, 2, '#3a2a1c');
    if (tilt) { for (let k = 0; k < 20; k++) { const w = Math.round(34 * Math.sqrt(1 - Math.pow((20 - k) / 20, 2))); R(x - w, 98 + k, w * 2, 1, k % 5 ? '#c8b890' : '#a89870'); } }
    else { R(x - 30, 110, 16, 8, '#8a6a3a'); R(x - 10, 106, 14, 12, '#7a5a34'); R(x + 8, 111, 18, 7, '#b8a888'); }
    wheel(x - 22); wheel(x + 22); R(x + 36, 128, 30, 2, '#5a4028'); R(x + 64, 128, 2, 22, '#5a4028'); };
  wagon(180, true); wagon(430, false);
  R(266, 136, 10, 14, '#6a4c30'); R(266, 139, 10, 1, '#2a2420'); R(266, 145, 10, 1, '#2a2420'); R(266, 136, 10, 1, '#8a6a42'); R(280, 141, 12, 9, '#7a6a48');      // a cask, and a sack
});
// The leader's fire: his tent, his strongbox, and what he has taken from better men, on poles.
roomAdd('room_camp_heart', 'camp', { stand: [392, 174], fire: [250, 172] }, (E, Q) => {
  const { R, T } = E;
  roomWood(E, 148, 991, false); roomClearing(E, 992);
  for (let q = 0; q < 12; q++) { const sx = 20 + q * 12; R(sx, 112 + (q % 3) * 2, 6, 38, '#6a4c30'); R(sx, 112 + (q % 3) * 2, 1, 38, '#8a6a42'); R(sx + 1, 109 + (q % 3) * 2, 3, 3, '#6a4c30'); }      // a length of stockade
  Q.ways();
  for (let k = 0; k < 62; k++) { const w = Math.round(k * 0.9); R(474 - w, 88 + k, w * 2, 1, k % 7 ? '#8a7450' : '#6a583c'); } R(473, 78, 2, 12, '#4a3422'); R(475, 79, 9 + Math.round(Math.sin(T * 2.4) * 2), 5, '#8a2a20'); for (let k = 30; k < 62; k++) R(474 - Math.round(k * 0.22), 88 + k, Math.round(k * 0.44), 1, '#17110d');      // the tent, of hides
  R(530, 138, 20, 12, '#5a3e24'); R(530, 138, 20, 2, '#8a6a42'); R(530, 143, 20, 1, '#2a2420'); R(538, 142, 4, 4, '#b98a34');      // the strongbox
  for (const [px, hc] of [[176, '#a8a8a2'], [204, '#b98a34'], [334, '#a8a8a2']]) { R(px, 104, 2, 46, '#5a4028'); R(px - 4, 98, 10, 7, hc); R(px - 4, 98, 10, 1, shade(hc, 1.25)); R(px - 2, 105, 6, 2, shade(hc, 0.7)); }      // helmets, on poles
  Q.people.push([170, () => { for (let q = 0; q < 9; q++) { const an = q / 9 * Math.PI * 2; R(Math.round(268 + Math.cos(an) * 14), Math.round(168 + Math.sin(an) * 3), 4, 3, '#6a655c'); } R(256, 166, 24, 3, '#3a2a1c'); R(260, 163, 16, 3, '#5a3a22'); E.flame(262, 165, 8); E.flame(270, 166, 10); E.flame(276, 165, 7); E.fire(268, 156, E.night > 0.4 ? 40 : 18); }, { deep: 6 }]);      // (his fire: a big one, and gone round)
});
// The hall of Crixos One-Eye: posts and smoke, the long hearth, and the high seat he has made himself.
roomAdd('room_hold', 'camp', { indoor: true, stand: [404, 174], fire: [150, 174] }, (E, Q) => {
  const { R, T } = E, wood = '#5a4028', woodL = '#7a5a38', woodD = '#3a2a1c';
  R(0, 0, 590, 152, '#2a1e16');
  for (let x = 0; x < 590; x += 12) { R(x, 30, 12, 122, x % 24 ? '#4f3824' : '#463220'); R(x, 30, 1, 122, woodD); }      // the wall: split logs, set upright
  for (let q = 0; q < 5; q++) { const px = 40 + q * 128; R(px - 6, 8, 12, 144, wood); R(px - 6, 8, 2, 144, woodL); R(px + 4, 8, 2, 144, woodD); for (let k = 0; k < 22; k++) { R(px - 6 - k, 30 - k + 22, 3, 3, wood); R(px + 4 + k, 30 - k + 22, 3, 3, wood); } }
  R(0, 26, 590, 6, woodD); R(0, 26, 590, 1, wood);
  Q.ways();
  E.floor(150, '#6a583e', '#57482f', 'earth');
  for (let q = 0; q < 70; q++) R(Math.floor(wildHash(q, 1, 995) * 586), 156 + Math.floor(wildHash(q, 2, 995) * 30), 5, 1, q % 2 ? '#8a8048' : '#a09654');      // rushes on the floor
  // the high seat, on its step, with a wolfskin over it; shields and spears on the wall behind
  R(432, 140, 96, 10, wood); R(432, 140, 96, 2, woodL); R(458, 92, 44, 50, woodD); R(458, 92, 44, 2, woodL); R(454, 86, 6, 56, wood); R(500, 86, 6, 56, wood); R(453, 82, 8, 5, '#b98a34'); R(499, 82, 8, 5, '#b98a34'); R(462, 118, 36, 22, '#7a2a20'); R(462, 118, 36, 2, '#9a3a2c'); R(460, 100, 40, 16, '#8a8a84'); R(460, 100, 40, 2, '#a8a8a0'); R(494, 108, 8, 12, '#8a8a84');
  for (const [sx, c] of [[380, '#7a2a20'], [556, '#3a5a7a'], [92, '#6a6a3a']]) { landBlob(R, sx, 84, 13, 13, c); landBlob(R, sx, 84, 4, 4, '#b98a34'); R(sx - 13, 83, 26, 1, shade(c, 0.7)); }
  R(404, 56, 1, 60, '#6a4a2a'); R(412, 56, 1, 60, '#6a4a2a'); R(403, 52, 3, 5, '#a8a8a2'); R(411, 52, 3, 5, '#a8a8a2');
  R(190, 60, 30, 16, '#e6dcc4'); R(196, 76, 18, 6, '#e6dcc4'); R(194, 64, 5, 4, '#1c1410'); R(211, 64, 5, 4, '#1c1410'); R(186, 74, 6, 2, '#e6dcc4'); R(218, 74, 6, 2, '#e6dcc4');      // the skull of a boar
  R(60, 138, 150, 4, wood); R(60, 138, 150, 1, woodL); for (const bx of [66, 132, 200]) R(bx, 142, 4, 8, woodD);      // a bench
  E.lamp(166, 62); R(166, 30, 1, 30, '#2a2420'); E.lamp(360, 62); R(360, 30, 1, 30, '#2a2420');
  Q.people.push([172, () => { R(232, 164, 120, 9, '#2a2420'); R(234, 165, 116, 6, '#3a2a1c'); for (let q = 0; q < 12; q++) R(238 + q * 9, 166 + (q % 2) * 2, 6, 2, q % 3 ? '#5a3a22' : '#8a3a1c'); for (let q = 0; q < 5; q++) E.flame(250 + q * 21, 168, 6 + ((q * 3) % 4)); E.fire(292, 156, 44);
    for (let q = 0; q < 6; q++) { const u = ((T * 0.2 + q * 0.17) % 1); E.ctx().globalAlpha = 0.22 * (1 - u); landBlob(R, 292 + Math.round(Math.sin(u * 4 + q) * 14), 150 - Math.round(u * 120), 10 + Math.round(u * 10), 4, '#9a968e'); } E.ctx().globalAlpha = 1; }, { deep: 8 }]);      // the long hearth, and its smoke going up into the roof
});

// ---------- a ruin: its front, three places inside it, and its last room ----------
// A wall of dressed stone from y0 down to y1, in courses, the worse for its years.
function roomMasonry(E, x0, y0, x1, y1, seed, c) {
  const { R } = E, st = c || '#b5ad98', stL = shade(st, 1.14), stD = shade(st, 0.78);
  R(x0, y0, x1 - x0, y1 - y0, st);
  for (let y = y0, r = 0; y < y1; y += 11, r++) { R(x0, y, x1 - x0, 1, stD); R(x0, y + 1, x1 - x0, 1, stL); for (let x = x0 + ((r % 2) * 14) + Math.floor(wildHash(r, 1, seed) * 6); x < x1; x += 28) R(x, y + 1, 1, Math.min(10, y1 - y - 1), stD); }
  for (let q = 0; q < (x1 - x0) / 9; q++) { const x = x0 + Math.floor(wildHash(q, 2, seed) * (x1 - x0 - 8)), y = y0 + Math.floor(wildHash(q, 3, seed) * (y1 - y0 - 4)); R(x, y, 4 + (q % 4) * 2, 2 + (q % 2), q % 3 ? 'rgba(60,50,36,.18)' : 'rgba(255,250,235,.16)'); }
  for (let q = 0; q < (x1 - x0) / 60; q++) { const x = x0 + Math.floor(wildHash(q, 4, seed) * (x1 - x0)), len = 12 + Math.floor(wildHash(q, 5, seed) * 30), ys = y0 + Math.floor(wildHash(q, 6, seed) * Math.max(1, y1 - y0 - len)); for (let k = 0; k < len; k += 2) R(x + Math.round(Math.sin(k * 0.4 + q) * 2), ys + k, 1, 2, 'rgba(50,42,30,.5)'); }
}
// Ivy hanging down a wall from x, y, so far.
function roomIvy(E, x, y, len, w) {
  const { R, T } = E, SE = E.season, c = SE === 3 ? ['#4a5a3a', '#55603e'] : SE === 2 ? ['#7a5a2a', '#5a6a34'] : ['#3f6a34', '#4f7a3a'];
  for (let q = 0; q < w; q += 3) { const l = Math.round(len * (0.5 + 0.5 * wildHash(q, 1, 1001 + x))), sw = Math.round(Math.sin(T * 1.2 + q) * (E.wx.gust || 0) * 2); for (let k = 0; k < l; k += 3) R(x + q + Math.round(Math.sin(k * 0.3 + q) * 1.5) + Math.round(sw * k / l), y + k, 3, 3, c[(q + k) % 2]); }
}
// A block fallen from above, lying where it fell.
const roomBlock = (R, x, y, w, h) => { R(x, y - h, w, h, '#b5ad98'); R(x, y - h, w, 1, '#d6cfbc'); R(x + w - 2, y - h, 2, h, '#8d866f'); R(x, y, w + 1, 1, 'rgba(0,0,0,.25)'); };
// The tomb of the hill-king, from outside: a mound of turf with a kerb of stones round its foot and its door stopped
// with a slab, stones standing before it, and the ways round it between them.
function roomMound(E, Q) {
  const { R } = E, grass = roomGrass(E), far = shade(grass, 0.86), turf = shade(grass, 0.93), turfD = shade(grass, 0.78), turfL = shade(grass, 1.08), st = '#8a8a84', stL = '#a8a8a0', stD = '#66665f';
  for (let x = 0; x < 590; x += 6) { const h = Math.round(112 + Math.sin(x / 80) * 4); R(x, h, 6, 40, far); R(x, h, 6, 2, shade(roomGrass(E), 0.76)); }
  roomTurf(E, 150, 1061);
  for (let y = 40; y < 150; y++) { const u = (y - 40) / 110, w = Math.round(236 * Math.sqrt(1 - Math.pow(1 - u, 2))); R(352 - w, y, w * 2, 1, y % 8 ? turf : turfD); R(352 - w, y, 6, 1, turfL); R(352 + w - 12, y, 12, 1, turfD); }
  for (let q = 0; q < 60; q++) { const y = 46 + Math.floor(wildHash(q, 1, 1062) * 96), w = Math.round(236 * Math.sqrt(1 - Math.pow(1 - (y - 40) / 110, 2))), x = 352 - w + 10 + Math.floor(wildHash(q, 2, 1062) * Math.max(1, w * 2 - 24)); R(x, y - 3, 1, 4, turfD); R(x + 2, y - 4, 1, 5, turfL); }
  for (let x = 120; x < 586; x += 13) { const y = 139 + ((x * 3) % 4); R(x, y, 11, 11, st); R(x, y, 11, 1, stL); R(x + 9, y, 2, 11, stD); }      // the kerb
  R(332, 100, 6, 44, st); R(366, 100, 6, 44, st); R(328, 94, 48, 7, st); R(328, 94, 48, 1, stL); R(338, 101, 28, 43, stD); R(338, 101, 28, 1, '#4a4a46'); R(340, 104, 3, 38, '#7a7a74');      // the door, and the slab in it
  for (let an = 0; an < 12; an += 0.5) { const rr = 2 + an * 0.7; R(Math.round(352 + Math.cos(an) * rr), Math.round(122 + Math.sin(an) * rr), 2, 2, '#4a4a46'); }      // (a spiral cut in the slab)
  Q.ways();
  for (const [sx, sh] of [[36, 46], [84, 34], [112, 52]]) { R(sx, 152 - sh, 12, sh, st); R(sx, 152 - sh, 2, sh, stL); R(sx + 10, 152 - sh, 2, sh, stD); R(sx + 2, 149 - sh, 8, 3, st); R(sx + 3, 152 - sh + 9, 5, 1, '#5a6a44'); }
  E.wet(150); landSnow(E, 150, 40);
}
// The front of it: columns, two of them broken, the wall behind with the ways in, and the green that has come back over it.
roomAdd('room_ruin_mouth', 'ruin', { doors: [[208, 144, 50], [348, 144, 54], [494, 144, 50]], stand: [410, 176] }, (E, Q) => {
  if (Q.V.kind === 'barrow') { roomMound(E, Q); return; }      // (the tomb is not a house: from outside it is a mound)
  const { R } = E, SE = E.season, far = shade(roomGrass(E), 0.86);
  for (let x = 0; x < 590; x += 6) { const h = Math.round(112 + Math.sin(x / 80) * 4); R(x, h, 6, 40, far); R(x, h, 6, 2, shade(roomGrass(E), 0.76)); }
  for (const [tx, th] of [[30, 64], [72, 50], [566, 58]]) { R(tx - 2, 148 - th, 5, th, '#3a2a1c'); if (SE !== 3) for (let q = 0; q < 4; q++) landBlob(R, tx - 12 + q * 8, 142 - th + ((q * 5) % 9), 12, 9, SE === 2 ? '#8a6a2a' : q % 2 ? '#3f6a34' : '#4f7a3a'); }
  // the wall, its top broken down in steps; and the steps up to it
  const top = x => 44 + Math.round(Math.abs(Math.sin(x / 61)) * 26 + (wildHash(Math.floor(x / 22), 1, 1011) < 0.3 ? 12 : 0));
  for (let x = 140; x < 560; x += 22) roomMasonry(E, x, top(x), x + 22, 144, 1012 + x);
  R(120, 144, 460, 4, '#c9c2ae'); R(120, 144, 460, 1, '#e8e2d2'); R(110, 148, 480, 4, '#b5ad98'); R(110, 148, 480, 1, '#d6cfbc');
  Q.ways();
  E.column(160, 60, 84); E.column(286, 60, 84); R(280, 52, 22, 8, '#c9c2ae'); R(280, 52, 22, 1, '#e8e2d2'); R(154, 52, 22, 8, '#c9c2ae'); R(154, 52, 22, 1, '#e8e2d2');
  E.column(420, 106, 38); R(418, 102, 11, 4, '#b5ad98'); E.column(548, 122, 22); R(546, 119, 11, 3, '#b5ad98');      // (two of them broken off short)
  R(176, 48, 110, 8, '#c9c2ae'); R(176, 48, 110, 1, '#e8e2d2'); R(176, 55, 110, 1, '#8d866f');      // what is left of the lintel
  roomIvy(E, 300, 56, 60, 26); roomIvy(E, 438, top(440), 46, 40); roomIvy(E, 142, top(150), 30, 16);
  roomTurf(E, 152, 1013);
  E.bare(() => landBlob(R, 350, 172, 150, 12, '#9a8a68')); E.wet(152); landSnow(E, 152, 38);
  Q.people.push([166, () => { roomBlock(R, 96, 166, 30, 10); R(100, 153, 22, 4, '#b5ad98'); }], [186, () => { roomBlock(R, 486, 186, 42, 9); for (let q = 0; q < 5; q++) R(490 + q * 8, 178, 3, 8, '#8d866f'); }]);      // a block of the cornice; and a drum of a column, on its side
});
// A hall with its roof fallen in, and a tree growing through the floor.
roomAdd('room_ruin_0', 'ruin', { doors: [[112, 150, 54], [418, 150, 54], [530, 150, 50]], stand: [420, 176], fire: [180, 174], find: [226, 162] }, (E, Q) => {
  const { R, T } = E, SE = E.season, gust = E.wx.gust || 0;
  const top = x => 40 + Math.round(Math.abs(Math.sin(x / 47 + 1)) * 30 + (wildHash(Math.floor(x / 20), 1, 1021) < 0.35 ? 16 : 0));
  for (let x = 0; x < 590; x += 20) roomMasonry(E, x, top(x), x + 20, 150, 1022 + x);
  for (const wx of [200, 340]) { R(wx - 12, 76, 24, 34, '#2a2a2e'); E.ctx().globalAlpha = 0.5; R(wx - 12, 76, 24, 34, E.sky.bands ? E.sky.bands[E.sky.bands.length - 1] : '#8aa0b8'); E.ctx().globalAlpha = 1; R(wx - 14, 72, 28, 4, '#d6cfbc'); R(wx - 14, 110, 28, 3, '#8d866f'); }      // windows, with the sky in them
  Q.ways();
  roomIvy(E, 20, top(30), 50, 50); roomIvy(E, 470, top(480), 36, 30);
  E.paving(150, '#b8ac8e', 'rgba(60,44,20,.12)');
  for (let q = 0; q < 26; q++) { const x = 20 + Math.floor(wildHash(q, 1, 1023) * 550), y = 156 + Math.floor(wildHash(q, 2, 1023) * 30); R(x, y, 9, 3, q % 3 ? '#b5522e' : '#963f22'); R(x, y, 9, 1, '#c9684a'); }      // tiles of the roof, where they came down
  E.bare(() => { for (let k = 0; k < 9; k++) R(250 + k * 3, 152 + k, 110 - k * 6, 1, k % 2 ? '#8a7a5a' : '#75664a'); });      // the floor heaved up round its roots (it is walked over)
  Q.people.push([163, () => { const sw = Math.round(Math.sin(T * 0.9) * gust * 3);
    R(292, 40, 20, 123, '#4a3626'); R(292, 40, 4, 123, '#644a34'); R(308, 40, 4, 123, '#33251a'); for (let k = 0; k < 12; k++) { R(292 - k * 2, 151 + k, 6, 2, '#4a3626'); R(306 + k * 2, 151 + k, 6, 2, '#33251a'); }
    for (const [bx, by, bl] of [[-1, 78, 40], [1, 64, 48], [-1, 52, 26]]) for (let k = 0; k < bl; k++) R(302 + bx * (8 + k), by - (k >> 1), 3, 3, '#4a3626');
    if (SE !== 3) for (let q = 0; q < 11; q++) landBlob(R, 216 + q * 17 + sw, 26 + ((q * 11) % 20) - (q > 3 && q < 8 ? 12 : 0), 20, 13, SE === 2 ? ['#8a6a2a', '#a07a30', '#7a5a26'][q % 3] : ['#3f6a34', '#4f7a3a', '#35602e'][q % 3]); }]);
  Q.people.push([170, () => roomBlock(R, 44, 170, 34, 11)], [184, () => roomBlock(R, 520, 184, 28, 9)]);
});
// A vaulted cellar, dry and cold.
roomAdd('room_ruin_1', 'ruin', { indoor: true, doors: [[150, 150, 50], [320, 150, 52], [490, 150, 50]], stand: [404, 174], find: [250, 162] }, (E, Q) => {
  const { R } = E, st = '#8f8878';
  R(0, 0, 590, 152, '#1c1814'); roomMasonry(E, 0, 56, 590, 150, 1031, st);
  for (let b = 0; b < 3; b++) { const cx = 98 + b * 197;      // three bays, each under its own round of the vault
    for (let k = 0; k < 60; k++) { const w = Math.round(98 * Math.sqrt(1 - Math.pow(k / 60, 2))); R(cx - w, 56 - k, w * 2, 1, k % 9 ? shade(st, 0.62 - k * 0.004) : shade(st, 0.5)); }
    for (let k = 0; k < 66; k++) { const w = Math.round(98 * Math.sqrt(Math.max(0, 1 - Math.pow(k / 66, 2)))); R(cx - w - 1, 58 - k, 4, 2, k % 6 < 3 ? '#a39c8a' : '#7a7466'); R(cx + w - 3, 58 - k, 4, 2, k % 6 < 3 ? '#a39c8a' : '#7a7466'); } }
  for (const px of [0, 197, 394, 584]) { R(px - 5, 56, 12, 96, '#7a7466'); R(px - 5, 56, 2, 96, '#a39c8a'); R(px - 8, 52, 18, 5, '#a39c8a'); }
  Q.ways();
  E.floor(150, '#7a7262', '#5f584a', 'flags');
  for (let q = 0; q < 6; q++) { const ax = 30 + q * 15, lean = q % 3 === 2; R(ax + (lean ? 3 : 0), 122, 8, 22, '#a4583a'); R(ax + (lean ? 3 : 0), 122, 2, 22, '#c07050'); R(ax + 1 + (lean ? 4 : 0), 114, 6, 8, '#a4583a'); R(ax + (lean ? 3 : 0), 112, 8, 2, '#8a4830'); R(ax + 2, 144, 4, 6, '#8a4830'); }      // wine jars, long empty, in the sand they were stood in
  R(24, 148, 104, 3, '#b8a880');
  R(232, 128, 60, 3, '#5a4028'); R(232, 140, 60, 3, '#5a4028'); R(234, 118, 3, 32, '#4a3422'); R(288, 118, 3, 32, '#4a3422'); R(240, 122, 9, 6, '#8a8272'); R(266, 134, 12, 6, '#6a6458');      // a rack, with what nobody thought worth taking
  R(516, 20, 30, 16, '#2a2a2e'); for (let q = 0; q < 4; q++) R(520 + q * 7, 20, 2, 16, '#1c1814'); E.shaft([[516, 20], [546, 20], [470, 186], [380, 186]]);      // a grating, high up, and what comes down through it
  for (let q = 0; q < 14; q++) R(300 + Math.floor(wildHash(q, 1, 1032) * 280), 26 + Math.floor(wildHash(q, 2, 1032) * 20), 6, 1, 'rgba(220,220,210,.12)');      // cobweb
});
// A painted room, where the plaster still holds its colours.
roomAdd('room_ruin_2', 'ruin', { indoor: true, doors: [[96, 150, 48], [320, 150, 50], [520, 150, 48]], stand: [404, 174], find: [226, 162] }, (E, Q) => {
  const { R } = E, red = '#8a2a20', ochre = '#c9963a', blk = '#2a2420', cream = '#e8dcc0';
  R(0, 0, 590, 152, '#1c1814'); R(0, 22, 590, 130, cream);
  R(0, 22, 590, 10, '#3a5a5a'); for (let x = 0; x < 590; x += 14) { R(x, 25, 7, 4, ochre); R(x + 7, 25, 1, 4, cream); }      // the frieze
  R(0, 122, 590, 30, '#5a1c16'); R(0, 122, 590, 2, ochre); for (let x = 10; x < 590; x += 48) { R(x, 130, 30, 14, '#6a241c'); R(x, 130, 30, 1, '#8a3a2c'); }      // the dado, painted to look like marble
  const panels = [red, blk, ochre, red, blk, ochre, red];
  panels.forEach((c, i) => { const x = 8 + i * 83; R(x, 38, 74, 80, c); R(x + 3, 41, 68, 1, cream); R(x + 3, 114, 68, 1, cream); R(x + 3, 41, 1, 74, cream); R(x + 70, 41, 1, 74, cream);
    if (i % 2 === 0) { const fx = x + 37; R(fx - 2, 70, 5, 6, '#e3b48f'); R(fx - 4, 76, 9, 14, i % 4 ? '#3a6a6a' : cream); R(fx - 6, 78, 3, 8, '#e3b48f'); R(fx + 4, 74, 3, 8, '#e3b48f'); R(fx - 3, 90, 3, 8, '#e3b48f'); R(fx + 1, 90, 3, 8, '#e3b48f'); R(fx - 2, 68, 5, 2, '#3a2a1c'); }      // a small figure, in the middle of every other panel
    else { for (let k = 0; k < 30; k++) R(x + 22 + k, 58 + Math.round(Math.sin(k / 30 * Math.PI) * 7), 2, 2, '#4f7a3a'); R(x + 34, 72, 6, 6, i % 3 ? red : ochre); } });      // and a garland, with something hung from it
  for (const [px, py, pw, ph] of [[150, 40, 38, 30], [404, 86, 52, 34], [540, 44, 30, 44]]) { for (let k = 0; k < ph; k++) { const w = Math.round(pw / 2 * (0.6 + 0.4 * wildHash(k, 1, 1041 + px))); R(px - w, py + k, w * 2, 1, k % 5 ? '#a4583a' : '#8a4830'); } R(px - (pw >> 1), py + ph, pw, 1, 'rgba(0,0,0,.2)'); }      // where it has come away, and the brick shows
  Q.ways();
  E.floor(150, '#cfc6b0', '#8a8272', 'tiles');
  for (let x = 0; x < 590; x += 8) { R(x, 152, 4, 3, blk); R(x + 4, 155, 4, 3, blk); }      // the border of the floor, in black and white
  for (let q = 0; q < 30; q++) R(Math.floor(wildHash(q, 1, 1042) * 580), 158 + Math.floor(wildHash(q, 2, 1042) * 28), 4, 2, q % 2 ? cream : '#b8ac94');      // fallen plaster
  E.lamp(246, 60); R(244, 62, 5, 3, '#8a6a3a'); E.lamp(470, 60); R(468, 62, 5, 3, '#8a6a3a');
});
// The last room: a niche with what is left of a god in it, and the floor taken up before it.
roomAdd('room_ruin_heart', 'ruin', { indoor: true, stand: [392, 174] }, (E, Q) => {
  const { R } = E, V = Q.V, st = '#9a9282';
  R(0, 0, 590, 152, '#1c1814'); roomMasonry(E, 0, 18, 590, 150, 1051, st);
  for (let k = 0; k < 50; k++) { const w = Math.round(56 * Math.sqrt(1 - Math.pow(k / 50, 2))); R(300 - w - 5, 70 - k, w * 2 + 10, 1, k % 8 < 4 ? '#b5ad98' : '#8d866f'); R(300 - w, 70 - k, w * 2, 1, '#3a342c'); }
  R(244, 70, 112, 80, '#3a342c'); R(239, 70, 5, 80, '#b5ad98'); R(356, 70, 5, 80, '#b5ad98'); for (let k = 0; k < 40; k++) R(262 + k * 2, 30 + Math.round(Math.abs(k - 20) * 0.8), 2, 1, '#4a443a');      // the niche, ribbed like a shell
  R(280, 126, 40, 24, '#b5ad98'); R(280, 126, 40, 2, '#d6cfbc'); R(276, 122, 48, 4, '#c9c2ae'); R(288, 84, 24, 38, '#d6cfbc'); R(288, 84, 4, 38, '#e8e2d2'); R(308, 84, 4, 38, '#b5ad98'); R(282, 88, 6, 20, '#d6cfbc'); R(312, 88, 8, 6, '#d6cfbc'); R(292, 80, 16, 4, '#8d866f');      // a god, without his head or one of his arms
  Q.ways();
  E.floor(150, '#8a8272', '#6a6458', 'flags');
  E.shut(196, 160, 286, 175);                     // (the pit: nobody walks into it)
  Q.people.push([174, () => E.bare(() => { R(196, 160, 90, 14, '#17120e'); R(194, 158, 94, 3, '#6a6458'); for (let q = 0; q < 4; q++) R(204 + q * 20, 163 + (q % 2) * 4, 12, 2, '#3a342c'); R(286, 150, 3, 26, '#6a4a2a'); landBlob(R, 120, 178, 26, 7, '#6b5a44'); R(104, 172, 30, 1, '#85725a'); })],
    [170, () => { R(160, 164, 34, 6, '#8a8272'); R(160, 164, 34, 1, '#a39c8a'); }], [178, () => R(150, 172, 38, 6, '#7a7466')]);      // the floor taken up, the slabs stacked, the earth thrown out in a heap, and a ladder down
  if (V.tier >= 3) { for (const lx of [150, 452]) { R(lx - 1, 120, 2, 30, '#5a5a5a'); R(lx - 5, 148, 10, 2, '#5a5a5a'); R(lx - 4, 116, 8, 4, '#8a6a3a'); E.lamp(lx, 114, 150); } }      // (robbers work by lamplight)
  else roomBones(E, 380, 152, 180, 8, 8, 1052);
  for (let q = 0; q < 14; q++) R(20 + Math.floor(wildHash(q, 1, 1053) * 540), 24 + Math.floor(wildHash(q, 2, 1053) * 20), 6, 1, 'rgba(220,220,210,.12)');
});
// The chamber of the hill-king: great slabs leaning in to a roof, the dead man on his bier with his gold on him, and his goods about him.
roomAdd('room_barrow', 'ruin', { indoor: true, stand: [404, 174] }, (E, Q) => {
  const { R } = E, c = '#6a6258', cl = '#857b6e', cd = '#4a443c';
  R(0, 0, 590, 152, '#120f0c');
  for (let i = 0; i < 9; i++) { const x = i * 68 - 10, lean = (i - 4) * 3, w = 62; for (let y = 34; y < 152; y++) { const dx = Math.round(lean * (152 - y) / 118); R(x + dx, y, w, 1, i % 2 ? c : shade(c, 0.9)); R(x + dx, y, 2, 1, cl); R(x + dx + w - 3, y, 3, 1, cd); } }      // the uprights, leaning in
  for (let r = 0; r < 4; r++) { const inset = 30 + r * 46; R(inset, 34 - r * 9, 590 - inset * 2, 10, r % 2 ? shade(c, 0.8) : shade(c, 0.7)); R(inset, 34 - r * 9, 590 - inset * 2, 1, cd); }      // and the roof, each course laid further in than the one under it
  for (const [sx, sy] of [[96, 96], [232, 70], [470, 92], [540, 120]]) for (let an = 0; an < 14; an += 0.5) { const rr = 2 + an * 0.8; R(Math.round(sx + Math.cos(an) * rr), Math.round(sy + Math.sin(an) * rr * 0.8), 2, 2, '#a4683a'); }      // spirals, in ochre
  Q.ways();
  E.floor(150, '#5f574b', '#473f35', 'flags');
  // the bier, and him on it
  R(246, 136, 12, 14, cd); R(342, 136, 12, 14, cd); R(236, 128, 128, 9, cl); R(236, 128, 128, 2, '#a39a8c'); R(236, 136, 128, 1, cd);
  R(256, 123, 86, 5, '#7a6a4a'); R(250, 119, 10, 9, '#e6dcc4'); R(252, 122, 2, 2, '#1c1410'); R(256, 122, 2, 2, '#1c1410'); for (let q = 0; q < 6; q++) R(270 + q * 6, 120, 2, 6, '#e6dcc4'); R(310, 124, 30, 2, '#e6dcc4');
  R(261, 121, 7, 6, '#e8c040'); R(263, 123, 3, 3, '#7a6a4a'); R(248, 114, 12, 5, '#b98a34'); R(252, 111, 4, 3, '#b98a34'); R(300, 118, 44, 2, '#8a8a84'); R(296, 117, 6, 4, '#b98a34');      // his torc, his helmet, and his sword laid along him
  // what was put in with him
  landBlob(R, 150, 126, 17, 17, '#6a4a2a'); landBlob(R, 150, 126, 13, 13, '#8a2a20'); landBlob(R, 150, 126, 4, 4, '#b98a34'); R(133, 143, 34, 7, '#17120e');
  for (const [px, ph] of [[60, 16], [84, 22], [104, 13]]) { landBlob(R, px, 150 - (ph >> 1), ph >> 1, ph >> 1, '#8a5a3a'); R(px - 3, 150 - ph - 3, 6, 4, '#8a5a3a'); R(px - 4, 150 - ph - 4, 8, 1, '#a4703f'); }
  for (let q = 0; q < 4; q++) { R(486 + q * 5, 66 + q * 3, 1, 84 - q * 3, '#6a4a2a'); R(485 + q * 5, 62 + q * 3, 3, 5, '#a8a8a2'); }
  landBlob(R, 540, 132, 18, 18, '#4a3422'); landBlob(R, 540, 132, 14, 14, '#120f0c'); R(522, 131, 36, 2, '#4a3422'); R(539, 114, 2, 36, '#4a3422'); landBlob(R, 540, 132, 3, 3, '#6a4c30');      // a wheel of his chariot
  for (const lx of [204, 396]) { R(lx - 6, 142, 12, 8, cd); R(lx - 6, 142, 12, 1, cl); R(lx - 5, 138, 10, 4, '#8a5a3a'); E.lamp(lx, 136, 150); }      // the lamps, that somebody still fills
});
