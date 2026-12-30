'use strict';
// The inside of a place that has a way through it: a den of beasts, an outlaw camp, a ruin, the country of a bounty,
// the fort of Crixos, the tomb of the hill-king (the rules: PLACES WITH A WAY THROUGH THEM, in wilds.js). The column
// stands in one room of it at a time, and that room is painted as a landmark is (lands.js: the same picture, the same
// walking about, the same panel under it), with the family's chart of the place beside what the room asks. The ways on
// are the openings in the picture: clicking one walks the lanista to it, and takes it. Whoever bars the way stands in
// the room and is clicked to be fought; the foot of the picture is the way back out. Every one of them is an answer of
// the matter the rules have put (wPlace), and has its button and its key beside the chart as well.
//   A kind of place has a set of pictures: its mouth, three rooms, and its heart (ROOM_SET says which set; the fort
//   has a heart of its own, and the tomb a room of its own for every node of it). ROOMS[key] is one picture: where
//   its openings are, where whoever is met stands, and its ground; PLACE_SCENES[key] paints it.
//   prov.scene, while a room is shown: name ROOM_SCENE; room: what was last painted (shown still when the visit has
//   just ended, until what came of it is read); roomAt: which room the school has walked into; sent: the answer he
//   has been sent to give; descent: what the school used to get down the shaft on this visit.

const ROOM_SCENE = $t('rooms.ROOM_SCENE.the_inside_of_a_place');
const ROOM_SET = { lair: 'cave', camp: 'camp', ruin: 'ruin', barrow: 'tomb' };      // (the tomb of the hill-king is like a ruin in the rules, and has rooms of its own from its mound to its chamber; the fort of Crixos is a camp but for its hall)
const ROOMS = {};
const ROOM_SLOTS = [[], [2], [0, 2], [0, 1, 2]];      // which of a room's three openings are used, by how many ways lead on
const roomIs = sc => !!sc && sc.name === ROOM_SCENE;
// The matter of a place is told in its room (landEventHere, in lands.js).
const roomFor = pe => { const P = placeNow(); return P && pe.c && pe.c.sid === P.sid && siteById(P.sid) ? ROOM_SCENE : null; };
const roomSetOf = kind => ROOM_SET[kind] || ROOM_SET[placeLike(kind)];
function roomKey(kind, S, at) {
  if (at === S.heart && ROOMS['room_' + kind]) return 'room_' + kind;      // (the hall of Crixos and the chamber of the hill-king are their own; and in the tomb every node has a look that no other has, and so a room)
  return 'room_' + roomSetOf(kind) + '_' + (at === 0 ? 'mouth' : at === S.heart ? 'heart' : S.look[at]);
}
// What kind of beast one of them is, for painting it.
const roomBeastOf = f => { const m = /wolf|boar|bear|lion/i.exec((f.cls || '') + ' ' + (f.name || '')); return m ? m[0].toLowerCase() : 'wolf'; };
// What an opening looks like, from what it is called: [what the name holds, the look], the first that fits.
const ROOM_WAYS = {
  cave: [[/root/, 'roots'], [/crack|cleft/, 'crack'], [/wet/, 'wet'], [/crawl/, 'crawl'], [/bones/, 'bones'], [/trail/, 'trail'], [/stream|bed/, 'bed'], [/./, 'tunnel']],
  camp: [[/horse/, 'horse'], [/cart|causeway/, 'cart'], [/thorn/, 'thorn'], [/reed/, 'reeds'], [/stream/, 'stream'], [/gully/, 'gully'], [/charcoal/, 'charcoal'], [/hatch/, 'hatch'], [/gate|door|hall|stair/, 'gate'], [/palisade|gap|shed/, 'stakes'], [/./, 'path']],
  ruin: [[/drain/, 'drain'], [/hole/, 'hole'], [/steps/, 'steps'], [/stair/, 'stair'], [/gallery/, 'gallery'], [/arch/, 'arch'], [/gap/, 'gap'], [/./, 'door']],
  tomb: [[/between the stones/, 'stones'], [/hollow/, 'hollow'], [/door of the mound/, 'portal'], [/round/, 'round'], [/shaft/, 'shaft'], [/passage/, 'passage'], [/crawl/, 'crawl'], [/inner/, 'inner'], [/gap/, 'gap'], [/./, 'last']],
};
const roomWayLook = (set, name) => ROOM_WAYS[set].find(w => w[0].test(name))[1];
// How wide and how high each look of opening is, where there is room for it (the room says how high its wall is there).
const ROOM_WAY_SIZE = {
  cave: { roots: [24, 44], crack: [16, 50], wet: [32, 34], crawl: [44, 18], bones: [36, 30], trail: [38, 32], bed: [48, 24], tunnel: [48, 42] },
  camp: { horse: [44, 48], cart: [56, 50], thorn: [36, 46], reeds: [44, 44], stream: [44, 42], gully: [40, 44], charcoal: [38, 46], hatch: [34, 12], gate: [38, 44], stakes: [36, 46], path: [36, 46] },
  ruin: { drain: [26, 22], hole: [28, 20], steps: [42, 22], stair: [42, 46], gallery: [42, 48], arch: [46, 50], gap: [38, 36], door: [28, 44] },
  tomb: { stones: [44, 40], hollow: [50, 22], portal: [44, 58], round: [46, 30], shaft: [34, 36], passage: [46, 79], crawl: [44, 18], inner: [40, 66], gap: [20, 58], last: [46, 74] },
};
const roomWaySize = (set, look, max) => { const [w, h] = ROOM_WAY_SIZE[set][look]; return [w, Math.min(h, max || h)]; };

// What is to be painted and asked just now: the room the column stands in, as the rules have it.
//   { live, key, set, kind, sid, at, name, tier, node, detail (what the rules dealt here), man, met, phase ('ways', 'fight', 'ask'),
//     ways: [{ i (which answer takes it), slot (which opening of the picture), to, name, look }], out (the answer that
//     leaves, or -1), outName, foes: [what each is: a beast's kind, 'chief' or 'man'], fightName, lions (in the
//     tomb: whether they are in their pens yet) }
// When the visit has just ended it is the room it ended in, as it was (live: false), for as long as what came of it is
// being read; and nothing, after.
let roomWas = { sig: '', V: null, gone: null };
// The lions of the tomb are in their pens until they are killed there or let out, which takes them from the door of
// the mound as well (barrowNoLions, in wilds.js). Who waits at the door is not dealt by asking this.
const roomLions = s => { const B = (wildMap().places || {})[s.id], F = B && B.foes && B.foes[3]; return !F || F.some(f => f.beast); };
function roomView() {
  const sc = landOn(), mine = roomIs(sc), P = placeNow(), s = P ? siteById(P.sid) : null;
  if (!P || !s) return mine && sc.told && sc.room ? sc.room : null;
  if (mine && sc.roomAt !== P.sid + ':' + P.at) { sc.roomAt = P.sid + ':' + P.at; sc.party = null; sc.metAt = null; sc.hover = null; sc.sent = null; sc.descent = null; }      // (into another room: the school walks into it from the way it came)
  const sig = [wildMap().seed, P.sid, P.at, P.met ? 1 : 0, P.path.length, P.carried.length, P.man || 0, G.day, G.bounty ? G.bounty.kind : ''].join(':');
  if (roomWas.sig !== sig) {
    const kind = PLACE_KIND[s.kind], S = placeShape(s), N = placeDeal(s)[P.at], view = placeView({ sid: P.sid }), set = roomSetOf(kind), key = roomKey(kind, S, P.at), D = ROOMS[key];
    const opts = view.opts.map((o, i) => ({ o, i })), going = opts.filter(x => x.o.to !== undefined), slots = (D.slots || ROOM_SLOTS)[going.length] || [], out = opts.find(x => x.o.out), fight = view.phase === 'fight';
    const ways = going.map((x, j) => { const name = S.way[P.at][S.to[P.at].indexOf(x.o.to)], hint = placeHint(P, s, x.o.to); return { i: x.i, slot: slots[j], to: x.o.to, name: name.charAt(0).toUpperCase() + name.slice(1) + (hint ? ` (${hint})` : ''), look: roomWayLook(set, name) }; });
    const foes = fight ? placeFoes(s, P.at).map((f, i) => (f.beast ? roomBeastOf(f) : i === 0 && P.at === S.heart ? 'chief' : 'man')) : [];
    const V = { live: true, key, set, kind, sid: P.sid, at: P.at, name: s.name, tier: clamp(s.tier, 1, 5), node: N.k, detail: N.id, man: P.man, met: !!P.met, phase: view.phase, ways, lions: kind === 'barrow' && roomLions(s),
      out: out ? out.i : -1, outName: !out ? '' : P.at === 0 ? $t('rooms.roomView.V.leave_it_for_now') : $t('rooms.roomView.V.turn_back_weeksof_to_open', { weeksOf: weeksOf(placeWayOut(P)) }), foes, fightName: fight ? view.opts[0].label() : '' };
    // In the barrow the gold cut off the shields is the only coin carried without the number of a find.
    if (key === 'room_tomb_6') V.stripped = V.met && P.carried.some(c => c.id === undefined && c.coin > 0);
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
  const V = roomView(), P = sc.party, W = landWalkOf();
  // The gear is part of this visit's picture. The last answer can be a turn back, even when there is no fleet man.
  if (V && V.live && V.key === 'room_tomb_3' && V.phase === 'ask' && i !== V.out && !P?.leaving) sc.descent = ['rope', 'ladder', 'fast'][i];
  if (!V || !V.live || !P || !W) return false;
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
  mouth: '<path fill="#e3ae65" d="M-8 7V-2L-6-6-3-8H3L6-6 8-2V7H4V-1A4 4 0 0 0-4-1V7Z"/><path fill="#fff1bd" d="M-3-8H3L2-3H-2ZM-8-1H-3V1H-8ZM3-1H8V1H3ZM-8 5H-3V7H-8ZM3 5H8V7H3Z"/>',
  fight: '<path fill="#e8e7d6" d="M-8-8-4-7 6 4 4 6-7-4ZM8-8 4-7-6 4-4 6 7-4Z"/><path stroke="#f59166" stroke-width="2" d="M-7 7-4 4M7 7 4 4"/><path stroke="#ffca61" stroke-width="2" d="M-7 1-1 7M1 7 7 1"/>',
  find: '<path fill="#61c9bc" d="M-8-2-4-7H4L8-2 0 8Z"/><path fill="#dafbe6" d="M-8-2-4-7 0-7-3-2 0 8ZM0-7 4-7 8-2H3Z"/><path fill="#368e92" d="M0 8 3-2H8Z"/><path stroke="#b6fff3" d="M-7-2H7"/>',
  choice: '<path fill="#f3db9c" d="M-8-6H8V4H0L-5 8V4H-8Z"/><path stroke="#60371c" stroke-width="2.5" d="M-5-1H-3M-1-1H1M3-1H5"/>',
  hazard: '<path fill="#ffbf44" d="M0-8 8 7H-8Z"/><path fill="#462018" d="M-1.5-3H1.5L1 2H-1ZM-1 3H1V5H-1Z"/>',
  rest: '<path fill="#ff8551" d="M-4 7Q-9 3-5-4L-3-1Q0-4-1-8Q4-6 4-1L6-3Q9 4 4 7Z"/><path fill="#fff2aa" d="M-2 7Q-5 5-2 1L-1 3 2-2Q5 5 2 7Z"/>',
  quiet: '<path stroke="#efdc91" stroke-width="1.5" d="M-6 7 4-4"/><path fill="#c4dc89" d="M1-1Q1-7 7-8 7-2 1-1ZM-2 2Q-7-2-4-7-1-5-2 2ZM-1 3Q3-2 8 1 6 4-1 3ZM-5 6Q-9 4-8-1-4 1-5 6ZM-4 7Q0 4 5 6 2 9-4 7Z"/>',
  heart: '<path fill="#ff9380" d="M-7-2Q-7-8 0-8T7-2V2L4 4V7H-4V4L-7 2Z"/><path fill="#421b18" d="M-5-3-1-1V1H-5ZM5-3 1-1V1H5ZM0 1 1 4H-1ZM-2 5H-1V7H-2ZM1 5H2V7H1Z"/>',
  unknown: '<path fill="none" stroke="#f2deba" stroke-width="3" d="M-4-3C-4-9 4-9 4-4 4 0 0-1 0 3M0 5V8"/>',
};
const ROOM_WORD = { mouth: $t('rooms.ROOM_WORD.mouth.the_way_in'), fight: $t('rooms.ROOM_WORD.fight.a_fight'), find: $t('rooms.ROOM_WORD.find.something_to_be_found'), choice: $t('rooms.ROOM_WORD.choice.something_to_be_decided'), hazard: $t('rooms.ROOM_WORD.hazard.a_danger_of_the_place'), rest: $t('rooms.ROOM_WORD.rest.somewhere_to_rest'), quiet: $t('rooms.panel.quiet'), heart: $t('rooms.ROOM_WORD.heart.the_heart_of_it'), unknown: $t('rooms.ROOM_WORD.unknown.not_known') };
// The family's chart of the place (placeChart, in wilds.js), drawn: what has been seen of it, the way the column came,
// and the openings before it that lead off the edge of what is known. Told is for a place the column is not in, as it
// was told in town (placeChartOf): nothing on it is walked, and nobody stands in it.
function roomChartHtml(C, told, exits = [], finished = false) {
  const here = C.nodes.find(n => n.here), at = i => C.nodes.find(n => n.i === i);
  const unknown = finished || told ? [] : C.stubs, next = C.ways.filter(w => w.a === here.i);
  // Where a short way divides again, its next rooms can be several columns on. Put an unknown opening
  // beside its known neighbour so the path to that room never runs through the opening.
  const fork = unknown.length + next.length, col = here.col && next.length ? at(next[0].b).col : here.col + 1;
  const taken = C.nodes.filter(n => n.col === col).map(n => n.row);
  const ends = unknown.map(st => {
    let row = fork === 1 ? here.row : st.j - (fork - 1) / 2;
    while (taken.some(r => Math.abs(row - r) < 1)) row += row < 0 ? -1 : 1;
    taken.push(row);
    return { col, row };
  });
  const points = C.nodes.concat(ends), pitch = 46, X = n => 19 + n.col * pitch, Y = n => n.row * 56;
  const wide = Math.max(...points.map(X)) + 19, top = Math.min(...points.map(Y)) - 29, bottom = Math.max(...points.map(Y)) + 29;
  const word = n => ROOM_WORD[n.kind || 'unknown'] + (n.strength ? $t('rooms.roomChartHtml.word.strength_strength', { strength: n.strength }) : '');
  // Stay in the lane of a shorter branch until the last bend. The dark edge separates two paths where they cross.
  const link = (a, b, cls) => {
    const x = X(a), y = Y(a), u = X(b), v = Y(b);
    const bend = u - pitch / 2;
    // At a fork with one room on one side and none on the other, take the shortcut under the room.
    const d = a.col === 0 && b.col > 1 ? `M${x} ${y}Q${(x + u) / 2} 32 ${u} ${v}`
      : `M${x} ${y}H${u - pitch}C${bend} ${y} ${bend} ${v} ${u} ${v}`;
    return `<path class="redge" d="${d}"/><path class="${cls}" d="${d}"/>`;
  };
  // One mark lights the path and its number together with the opening in the picture and its answer.
  const passage = (a, b, cls, exit) => {
    const path = link(a, b, cls);
    if (!exit || told || finished) return path;
    return `<g data-exit="${exit.i}">${path}<g class="rnumber" transform="translate(${X(b)} ${Y(b) - 18})">
      <rect x="-8" y="-8" width="16" height="15" rx="3"/><text y="4">${exit.i + 1}</text></g></g>`;
  };
  const order = w => told ? 0 : w.a === here.i ? 2 : w.walked ? 1 : 0;
  const ways = C.ways.slice().sort((a, b) => order(a) - order(b)).map(w =>
    passage(at(w.a), at(w.b), `rway${!told && w.walked ? ' walked' : ''}`, w.a === here.i && exits.find(e => e.to === w.b))).join('');
  const seal = '<circle class="rrim" r="12"/><path fill="#ffdf90" d="M-7-8Q0-14 7-8Q0-11-7-8Z"/>';
  const stubs = unknown.map((st, q) => {
    const end = ends[q];
    return `<g class="rstub"><title>${$t('rooms.roomChartHtml.stubs.name_not_known', { name: st.name })}</title>
      ${passage(here, end, 'ropen', exits[st.j])}
      <g transform="translate(${X(end)} ${Y(end)})">${seal}${ROOM_GLYPH.unknown}</g></g>`;
  }).join('');
  const nodes = C.nodes.map(n => {
    const active = n.here && !told && !finished;
    const state = told ? '' : `${active ? ' here' : ''}${n.walked ? ' walked' : ''}${n.done ? ' done' : ''}`;
    const mark = active ? '<circle class="rhalo" r="15"/><path fill="#ffdc80" d="M-6-25H6L0-17Z"/>'
      : !told && n.walked ? '<circle fill="#eac174" cx="-10" cy="-10" r="6"/><path fill="none" stroke="#392315" stroke-width="2" d="M-13-10l2 3 5-6"/>' : '';
    return `<g class="rnode k-${n.kind || 'unknown'}${state}" transform="translate(${X(n)} ${Y(n)})">
      <title>${active ? $t('rooms.roomChartHtml.nodes.you_are_here') : ''}${word(n)}</title>
      ${seal}${ROOM_GLYPH[n.kind || 'unknown']}${mark}
      ${n.strength ? `<text class="rstr" y="26">${n.strength}</text>` : ''}</g>`;
  }).join('');
  const ahead = next.map(w => word(at(w.b))).concat(unknown.map(() => $t('rooms.ROOM_WORD.unknown.not_known')));
  const walked = C.nodes.filter(n => n.walked).length;
  const count = $t('rooms.panel.count', { walked, mapped: C.nodes.length });
  const words = told ? $t('rooms.roomChartHtml.words.the_place_as_it_was_told_to_you', { length: C.nodes.length, join: C.nodes.filter(n => !n.here).map(word).join('; ') })
    : finished ? count : $t('rooms.roomChartHtml.words.your_chart_of_the_place_length_v', { length: C.nodes.length, v: C.nodes.length === 1 ? $t('rooms.roomChartHtml.words.room') : $t('rooms.roomChartHtml.words.rooms'), word: word(here), v2: ahead.length ? $t('rooms.panel.ahead', { join: ahead.join('; ') }) : '' });
  const kinds = Object.keys(ROOM_GLYPH).filter(k => C.nodes.some(n => (n.kind || 'unknown') === k) || (k === 'unknown' && unknown.length));
  return `<div class="rchart"><span class="gl">${told ? $t('rooms.roomChartHtml.as_he_drew_it') : finished ? $t('rooms.panel.taken') : $t('rooms.roomChartHtml.your_chart_of_it')}</span>
    <svg viewBox="0 ${top} ${wide} ${bottom - top}" ${told ? `style="width:${Math.round(wide * 1.15)}px" ` : ''}role="img" aria-label="${words}">${ways}${stubs}${nodes}</svg>
    ${told ? '' : `<div class="rcount">${count}</div>`}
    <div class="rkey">${kinds.map(k => `<span><svg viewBox="-9 -9 18 18" class="rnode k-${k}" aria-hidden="true">${ROOM_GLYPH[k]}</svg>${ROOM_WORD[k]}</span>`).join('')}</div></div>`;
}

// The purse is spendable now. The column has to get out with a find before it is the school's.
function roomLoadHtml(P) {
  const items = [], favours = {};
  let coin = 0;
  for (const c of P.carried) {
    coin += c.coin || 0;
    if (c.it) items.push(esc(itemName(c.it)));
    if (c.favor) {
      const [who, n] = c.favor;
      favours[who] = (favours[who] || 0) + n;
    }
  }
  if (coin) items.unshift($t('main.market.denarii', { n: coin }));
  for (const [who, n] of Object.entries(favours)) items.push($t('rooms.panel.favour', { name: PATRONS[who].name, n }));
  return `<div class="roomload"><h4>${campSign('purse')}${$t('rooms.panel.carry')}</h4>
    ${items.length ? `<ul>${items.map(t => `<li>${t}</li>`).join('')}</ul><small>${$t('rooms.panel.risk')}</small>` : `<small>${$t('rooms.panel.empty')}</small>`}</div>`;
}

// Only mark openings that are answers now. The last chart can still be read after walking out.
function roomPanelHtml() {
  const sc = landOn(), V = roomView(), P = placeNow(), pe = G.pendingEvent, told = sc.told;
  if (!V) return '';
  const asked = !told && V.live && pe && pe.id === 'wPlace';
  if (P && V.live) sc.chart = placeChart(P);
  const chart = sc.chart ? roomChartHtml(sc.chart, false, asked ? V.ways : [], !V.live) : '';
  const deep = P && placeDeep(P);
  const where = !P ? $t('rooms.panel.outside') : !deep ? $t('rooms.panel.entrance') :
    $t('rooms.panel.depth', { deep, unit: deep === 1 ? $t('rooms.roomChartHtml.words.room') : $t('rooms.roomChartHtml.words.rooms'), time: campWeeks(placeWayOut(P)) });
  const heading = `<header>${campSign('arch')}<h2>${V.name}</h2><span>${where}</span>${eventPurse(told ? told.den : undefined)}</header>`;
  let story = '', orders = '';
  if (told) {
    story = `<h3>${told.title}</h3><div class="evtext">${told.html}</div>`;
    orders = `${told.answer ? `<h3>${$t('main.events.answer')}</h3><div class="evchosen">${told.answer}</div>` : ''}${told.diff}
      <button class="primary" data-act="landcont" aria-keyshortcuts="Enter">${$t('rooms.roomPanelHtml.continue_enter')}</button>`;
  } else if (asked) {
    const E = EVENTS.wPlace;
    story = `<h3>${E.title}</h3>${eventPeople(pe.c, pe.id)}<div class="evtext">${E.text(pe.c)}</div>`;
    const title = V.phase === 'ways' ? $t('rooms.panel.passage') : V.phase === 'fight' ? $t('rooms.panel.fight') : $t('main.events.choose');
    orders = eventAnswers(pe, title);
  }
  return `<section class="landmark roompanel">${heading}<div class="roomcols">
    ${chart}<div class="roomwords">${story}${P ? roomLoadHtml(P) : ''}</div>
    <div class="evpanel">${orders}</div></div></section>`;
}

// Escape only leaves from the entrance. Further in, turning back is a numbered order that spends time.
function roomOutHtml() {
  const sc = landOn(), V = roomView(), pe = G.pendingEvent;
  if (!pe || pe.id !== 'wPlace' || !V || !V.live || sc.told || V.out < 0) return '';
  if (!V.at) return `<button class="leave" data-act="landleave" aria-keyshortcuts="Escape"${tip($t('rooms.roomOutHtml.back_to_the_map_of_the_province'))}>${campSign('route')}${$t('rooms.roomOutHtml.leave_esc')}</button>`;
  return `<button class="leave roomturn" data-act="landspot" data-v="leave" aria-keyshortcuts="${V.out + 1}"${tip($t('rooms.roomOutHtml.the_column_walks_out_the_way_it'))}>${campSign('route')}${$t('rooms.panel.turn', { time: campWeeks(placeWayOut(placeNow())) })}<span class="key">${V.out + 1}</span></button>`;
}

// ---------- what the pictures share ----------
// A room is put down: where its three openings are ([x, the foot of the wall there, how high an opening can be]),
// where whoever is met stands, where a fire is laid when the column rests, where a find lies, what its walls are
// built of and which side the light is on indoors (stone, light: for the openings cut through them), and what paints it
// (which says, as it paints, what stands on the ground: nothing is written here of where a thing is). The painter is
// given Q: { V (roomView), D (the room), people (what stands on the ground, each [its foot, what paints it]), ways()
// (paints the openings: called once the wall they are in is up) }.
const ROOM_REST = [[-30, 6, 1], [30, 8, -1], [-46, -5, 1], [48, -3, -1], [-16, 16, 1], [14, 18, -1], [-62, 10, 1], [64, 12, -1]];
function roomAdd(key, set, o, paint) {
  const D = ROOMS[key] = { key, set, doors: o.doors || [[150, 150, 60], [320, 150, 60], [490, 150, 60]], stand: o.stand || [404, 172], fire: o.fire || [286, 168], find: o.find || [236, 160], slots: o.slots || null, stone: o.stone || '#b5ad98', indoor: !!o.indoor, light: o.light || 1, facts: roomView, spots: roomSpots };
  D.walk = { key, top: 153, foot: 188, start: [96, 176],
    rest: V => (V && V.live && V.node === 'rest' ? ROOM_REST.map(([dx, dy, d]) => [D.fire[0] + dx, clamp(D.fire[1] + dy, 155, 186), d]) : null) };
  placeWalks[key] = D.walk;
  PLACE_SCENES[key] = { wild: true, indoor: !!o.indoor, floor: 150, draw(E) {
    const V = roomShown(key), people = []; let done = false;
    const ways = () => {
      if (done) return;
      done = true;
      const hover = V.live && landIdle() ? landOn().hover : null;
      for (const w of V.ways) {
        const [x, y, mh] = D.doors[w.slot], [bw, bh] = roomWaySize(V.set, w.look, mh);
        ROOM_WAY_PAINT[V.set](E, w.look, x, y, bw, bh, D, hover && hover === 'way' + w.i);
      }
    };
    paint(E, { V, D, people, ways }); ways();
    roomThings(E, V, D, people);
    if (roomView() === V) people.push(...landParty(E, { from: 0, lanista: D.walk.start, at: ROOM_REST.map(([dx, dy]) => [96 + dx, 176 + dy / 2]),
      pose: (x, y, d, look) => roomMeal(E.R, x, y, d, look, D.fire[0], E.T),
      afoot: (x, y, d, m) => {
        if (V.phase === 'ask' && V.detail === 'fear' && landOn()?.party?.men[V.man] === m) return { face: 'down', hand: [3, -31] };
        if (V.phase === 'ask' && (V.detail === 'dome' || V.detail === 'barrowKings')) return { face: 'up' };
      } }));      // (the school is in the room it is in, and in no other)
    E.byDepth(people);
    if (V.live && landIdle()) {
      const spots = roomSpots(V);
      for (const s of spots) if (s.mark && landOn().hover !== s.id) E.sign(s.mark[0], Math.max(14, s.mark[1]), String(s.opt + 1), true);
      landHover(E, spots);
    }
  } };
}
// How far a thing stands out or lies back at x, y (0 to 1), going up and down smoothly in cells sx by sy: for rock,
// and for whatever else should not be the same all the way along.
const roomWave = (x, y, sx, sy, seed) => {
  const gx = x / sx, gy = y / sy, xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = wildHash(xi, yi, seed), b = wildHash(xi + 1, yi, seed), c = wildHash(xi, yi + 1, seed), d = wildHash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
// The rock of a cave from its dark to its light, the folds of its roof from the furthest to the nearest, and its
// floor. And the same rock out in the day, where a den opens in a hillside: for its ribs the brightest first, as the
// rock of the fells is told (LAND_ROCK), and from dark to light for the holes in it.
const ROOM_ROCK = ['#120f0d', '#231f1b', '#342f29', '#443e36', '#554d42', '#685e50', '#7d715f'];
const ROOM_ROOF = ['#2b2622', '#221e1b', '#191614', '#110f0d'];
const ROOM_FLOOR = ['#2b2621', '#3d362e', '#4d453a', '#5c5245', '#6e6252', '#857761'];
const ROOM_CRAG = LAND_ROCK.map(c => mixHex(c, '#5e5244', 0.3));
const ROOM_CRAG_HOLE = ['#14110e', mixHex(ROOM_CRAG[4], '#000000', 0.4), ROOM_CRAG[4], ROOM_CRAG[3], ROOM_CRAG[2], ROOM_CRAG[1], ROOM_CRAG[0]];
// How wide a hole is at each height, from 0 at its foot to 1 at its top.
const roomArch = u => Math.sqrt(Math.max(0, 1 - u * u * u));                         // round at the top, straight at the sides
const roomLow = u => Math.sqrt(Math.max(0, 1 - u * u));                              // a low half round
// A hole in rock, its foot at x, y, w across and h high; half says how wide it is at each height (0 at its foot, 1
// at its top). The rock has a thickness: the side of the hole that faces the light is seen a little way in, its
// brow is dark, the corner the light comes round is bright, and the floor goes in until the dark has it. pal is the
// rock from its dark to its light, and floor what lies before the hole: in the light, further in, at the edge of the dark.
// The floor is three shades of stone underground, or a painter for the last of the daylight at the entrance.
function roomMouth(R, x, y, w, h, half, pal, sun, seed, floor) {
  const at = k => Math.max(1, Math.round(half(k / h) * w / 2 + (wildHash(k >> 1, 5, seed) - 0.5) * 1.6));
  for (let k = h - 1; k >= 0; k--) { const g = at(k), yy = y - k - 1, u = k / h, side = Math.max(0, Math.round(g * 0.4 * (1 - u * 0.7)));
    R(x - g - 1, yy, g * 2 + 2, 1, pal[1]); R(x - g, yy, g * 2, 1, '#090706');
    if (side > 0) R(sun > 0 ? x + g - side : x - g, yy, side, 1, u < 0.5 ? pal[3] : pal[2]);
    if (side > 1 && u < 0.36) R(sun > 0 ? x + g - 1 : x - g, yy, 1, 1, pal[4]);
    R(sun > 0 ? x - g - 2 : x + g + 1, yy, 1, 1, pal[5]); }
  const gt = at(h - 1), fl = Math.max(3, Math.round(h * 0.3));
  R(x - gt - 2, y - h - 1, gt * 2 + 4, 1, pal[1]); R(x - gt, y - h - 2, gt * 2, 1, pal[2]);
  if (typeof floor === 'function') return floor(R, x, y, w, h, at, sun);
  for (let k = 0; k < fl; k++) { const g = Math.round(at(k) * (1 - 0.55 * k / fl)) - 1; if (g < 1) break; R(x - g, y - k - 1, g * 2, 1, floor[k < 2 ? 0 : k < fl * 0.55 ? 1 : 2]); }
}
// How far each side is from the middle, a row at a time up from the sill. The gold on a chosen
// way follows this very edge. In the two clefts whole flakes have come off the sides.
function caveProfile(look, w, h, seed) {
  const cleft = look === 'crack' || look === 'roots', low = look === 'crawl' || look === 'bed';
  return k => {
    const u = k / h, half = cleft ? (0.22 + 0.78 * Math.pow(1 - u, 0.78)) * (0.82 + 0.35 * wildHash(Math.round(u * 9), 3, seed)) : low ? roomLow(u) : roomArch(u);
    return Math.max(1, Math.min((w >> 1) + 1, Math.round(half * w / 2 + (wildHash(k >> 1, 5, seed) - 0.5) * 1.6)));
  };
}

// The outer lip is torn across the grain of the rock. The edge towards the light is picked out,
// the other turns in, first the thickness of the lip and then another fold further back.
function caveThroat(R, x, y, w, h, at, P, sun, seed, day) {
  const top = y - h, gt = at(h - 1);
  for (let k = h - 1; k >= 0; k--) {
    const g = at(k), yy = y - k - 1, u = k / h;
    R(x - g - 1, yy, g * 2 + 2, 1, P[0]); R(x - g, yy, g * 2, 1, '#090706');
    for (const d of [-1, 1]) {
      const seam = (k + (d > 0 ? 4 : 0)) % 9, chip = wildHash(Math.floor((k + (d > 0 ? 4 : 0)) / 9), d, seed);
      const lip = 3 + Math.round(chip * 4 + seam / 3 - u * 2), a = g + 1;
      const side = (b, n, c) => R(d > 0 ? x + b : x - b - n, yy, n, 1, c);
      side(a, lip, P[seam === 0 ? 1 : chip < 0.5 ? 3 : 4]);
      side(a, Math.max(1, lip - 2), P[seam === 0 ? 1 : d === sun ? 2 : 3]);
      if (seam > 0 && seam < 4) side(a + lip - 2, 2, P[5]);
      if (seam === 8) side(a + 1, lip, P[d === sun ? 4 : 6]);
      if (d !== sun && seam !== 0) side(a, 1 + (seam < 3 ? 1 : 0), P[seam < 6 ? 5 : 6]);
      const turn = Math.round(g * (d === sun ? 0.39 : 0.18) * (1 - 0.55 * u));
      if (turn) {
        side(g - turn, turn, d === sun ? P[u < 0.55 ? 3 : 2] : P[1]);
        side(g - turn, 1, P[0]);
        if (turn >= 3 && seam > 1) side(g - 2, 2, d === sun ? P[4] : P[2]);
        if (turn >= 4 && seam === 0) side(g - turn, turn, P[1]);
      }
      const back = Math.floor(g * 0.52) - Math.floor(u * 2);
      if (back >= 3 && k > h * 0.26 && k < h * 0.77) side(back - 2, 2, d === sun ? '#211c1a' : '#151315');
    }
  }
  R(x - gt - 3, top - 2, gt * 2 + 6, 2, P[1]); R(x - gt - 1, top - 3, gt * 2 + 2, 1, P[4]);
  R(x - gt, top - 4, gt + 2, 1, P[5]);
  if (day) denLight(R, x, y, w, h, at, sun);
  else {
    const floor = Math.round(h * 0.3), F = ROOM_FLOOR;
    for (let k = 0; k < floor; k++) {
      const a = Math.round((at(k) - 1) * (1 - 0.64 * k / floor));
      if (a < 1) break;
      const z = Math.floor(5 * k / floor);
      R(x - a, y - k - 1, 2 * a, 1, F[4 - z]);
      R(x - a, y - k - 1, Math.ceil(a * 0.72), 1, F[Math.max(0, 3 - z)]);
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.round((wildHash(x, i, 815) - 0.5) * w * 0.7);
    R(x + a - 1, y - 1 - i % 4, 1 + i % 3, 1, i % 2 ? P[2] : P[4]);
  }
}

// A root turns out of the earth, splits in two and grips the jamb. The loose ends below
// it stir in the draught. On the upper crack the break runs on above the opening.
function caveBrow(R, look, x, y, w, h, P, sun, seed) {
  const top = y - h, hw = w >> 1;
  if (look === 'roots') {
    for (const d of [-1, 1]) {
      for (let i = 0; i <= 20; i++) {
        const u = x + d * i, v = top - 6 + Math.round(i * i / 50);
        R(u, v, 1, 6, '#261c14'); R(u, v, 1, 3, '#634529'); R(u, v, 1, 1, '#b17e44');
        if (i % 4 !== 2) R(u, v - 2, 1, 2, i % 3 ? '#53572a' : '#88813b');
      }
      for (let i = 0; i < 3; i++) {
        const n = 11 + i * 8;
        for (let k = 0; k < n; k++) {
          const dx = 3 + i * 4 + Math.round(Math.sin(k * 0.34 + i + d) * 2 + k * 0.16), v = top - 4 + k;
          const u = x + d * dx, t = k < n * 0.4 ? 3 : 2;
          R(u - 1, v, t + 2, 1, '#281d16'); R(u, v, t, 1, '#79522f');
          R(u, v, 1, 1, '#bd884c');
          if (k >= 6 && k < 14) R(u + d * (k - 6), v, 2, 1, '#604227');
        }
      }
    }
  } else if (look === 'crack') {
    for (const d of [-1, 1]) for (let k = 0; k < 18; k++) {
      const a = Math.floor(k / 3), u = x + d * (3 + Math.floor(k / 2) + (a % 2 ? 2 : 0)), v = top - 2 - k;
      R(u - 1, v, 3, 1, P[1]); R(u + sun, v, 1, 1, P[6]);
      if (k === 7 || k === 13) for (let j = 1; j <= 7; j++) {
        R(u + j * d, v - (j >> 1), 1, 1, P[0]); R(u + j * d, v + 1 - (j >> 1), 1, 1, P[5]);
      }
    }
    for (let k = 0; k < 9; k++) R(x - 4 + Math.round(Math.sin(k * 0.61) * 2), top - 2 - k, 3, 1, P[0]);
  } else if (look === 'crawl') {
    // Weight on the long slab has broken it in the middle.
    for (let k = 0; k < 10; k++) {
      const a = x - hw - 8 + [5, 3, 1, 0, 0, 0, 1, 1, 2, 4][k], b = x + hw + 7 - Math.floor(Math.abs(k - 4) * 0.7);
      const v = top - 10 + k, split = x + 4 + Math.floor(k * 0.6) - (k === 5 ? 2 : 0);
      R(a, v, b - a, 1, P[k === 0 ? 6 : k < 4 ? 4 : k < 7 ? 3 : 1]);
      R(a, v, 3, 1, P[sun > 0 ? 5 : 2]); R(b - 4, v, 4, 1, P[sun > 0 ? 2 : 5]);
      R(split, v, 2, 1, P[0]); R(split + sun * 2, v, 1, 1, P[5]);
    }
    for (let i = 0; i < 9; i++) R(x - hw + i * 4, top - 7 + i % 3, i % 4 + 1, 1, P[i % 2 ? 2 : 5]);
  } else if (look === 'wet') {
    for (let i = 0; i < 7; i++) {
      const a = x - hw + 3 + i * 2, v = top + 5 - Math.floor(i * 0.8), n = 3 + Math.floor(wildHash(i, x, seed) * 7);
      R(a, v, 3, n, '#263336'); R(a, v, 1, n, '#68878b'); R(a, v + n - 2, 1, 2, '#b5ced0');
    }
    for (let d of [-1, 1]) for (let j = 0; j < 7; j++) {
      const u = x + d * (hw - 2 + (j % 3)), v = y - 4 - j * 3;
      R(u, v, 2, 4, '#35454a'); R(u, v, 1, 2, '#78959a');
    }
  } else if (look === 'trail') {
    // Caught fur on the thorns, where the game brushes past.
    for (const d of [-1, 1]) for (let i = 0; i < 18; i++) {
      const u = x + d * (hw + 2 + Math.round(3 * Math.sin(i * 0.32))), v = y - 1 - i;
      R(u - 1, v, 3, 1, '#33251b'); R(u, v, 1, 1, '#92613b');
      if (i % 4 === 1) { R(u - 2, v - 2, 5, 2, '#4e522a'); R(u - 1, v - 2, 3, 1, '#a49c52'); }
    }
    for (let i = 0; i < 5; i++) R(x - hw + 1 + i, y - 13 - i % 3, 1, 3 + i % 3, i % 2 ? '#ceb68a' : '#a08868');
  } else if (look === 'tunnel') {
    // Claws have scored one shoulder in passing. On the other, the rock is rubbed smooth.
    for (let k = 0; k < 15; k++) {
      const a = x - hw - 4 - Math.round(2 * Math.sin(k * 0.24));
      R(a, y - 19 + k, 5, 1, P[k < 6 ? 4 : 3]); R(a + 4, y - 19 + k, 1, 1, P[5]);
    }
    for (let q = 0; q < 3; q++) for (let k = 0; k < 12 - q; k++) {
      const u = x + hw + 7 + q * 3 - Math.round(k * 0.4 + k * k * 0.027), v = y - 26 + q + k;
      R(u, v, 2, 1, P[0]); R(u - sun, v, 1, 1, P[6]);
    }
  }
}

// What runs out over the floor belongs to the opening. None of it bars the way.
function caveSill(R, look, x, y, w, P, seed) {
  const hw = w >> 1, dust = 'rgba(20,16,12,.48)', bone = '#dfd3b5', old = '#a69472';
  if (look === 'bones') {
    // Ribs still joined to a spine, and a skull with the lower jaw gone.
    R(x - 21, y + 4, 16, 3, dust); R(x - 19, y + 3, 15, 1, old);
    for (let i = 0; i < 5; i++) {
      const a = x - 18 + i * 3, b = y - 5 + Math.abs(i - 2);
      R(a, b, 2, y + 4 - b, '#453329'); R(a, b, 1, y + 3 - b, bone);
      R(a + 1, b - 1, 2, 2, old); R(a, b, 2, 1, '#fff1cd'); R(a + 1, y + 1, 1, 2, old);
    }
    for (let i = 0; i < 6; i++) {
      const a = x + [-18, -4, 4, -9, 1, 12][i], b = y + [11, 7, 1, 2, 11, 13][i];
      for (let j = 0; j < 9; j++) {
        const u = a + j, v = b + (i % 2 ? 1 : -1) * (j >> 2), knuckle = j < 2 || j > 6;
        R(u, v + 1, 1, 2, dust); R(u, v - (knuckle ? 1 : 0), 1, knuckle ? 3 : 1, i % 3 ? bone : old);
      }
    }
    R(x + 7, y - 2, 11, 9, '#30231c'); R(x + 8, y - 2, 9, 8, old);
    R(x + 9, y - 3, 6, 2, bone); R(x + 8, y - 1, 8, 5, bone); R(x + 9, y - 2, 5, 2, '#fff1cf');
    R(x + 9, y + 1, 2, 3, '#261c15'); R(x + 13, y + 1, 2, 3, '#261c15'); R(x + 12, y + 4, 1, 1, '#514135');
    for (let i = 0; i < 3; i++) R(x + 10 + i * 2, y + 5, 1, 2, bone);
  } else if (look === 'trail') {
    for (let i = 0; i < 5; i++) {
      const u = x + (i % 2 ? 5 : -6) + (i >> 1), v = y + i * 6 - 1;
      R(u - 2, v, 5, 2, '#31251e'); R(u - 1, v - 1, 3, 2, '#31251e'); R(u - 2, v + 2, 5, 1, '#aa8c60');
      for (let j = 0; j < 4; j++) R(u - 5 + j * 3, v - (j === 1 || j === 2 ? 4 : 3), 2, 2, '#2e221c');
    }
  } else if (look === 'bed' || look === 'wet') {
    // A winding wash of silt, lined on both banks with the pebbles the stream sorted.
    const wet = look === 'wet';
    for (let k = -4; k <= 16; k++) {
      const a = caveRun(x, k), r = wet ? 4 + Math.floor((k + 4) / 7) : 9 + Math.floor((k + 4) * 0.68);
      R(a - r, y + k, r * 2, 1, wet ? '#29383e' : 'rgba(199,177,134,.38)');
      R(a - r + 1, y + k, r * 2 - 3, 1, wet ? '#416374' : 'rgba(199,177,134,.23)');
      R(a - r + 2, y + k, 2, 1, wet ? '#6b929e' : '#978468');
      if (k % 2 === 0) for (const d of [-1, 1]) {
        const b = a + d * (r + Math.floor(wildHash(k, d, seed) * 6)), n = 2 + Math.floor(wildHash(k, d, seed + 1) * 4);
        R(b - 1, y + k, n, 2, dust); R(b - 1, y + k - 1, n - 1, 2, k % 4 ? '#706858' : '#89806c');
        R(b, y + k - 1, n - 1, 1, wet ? '#9ba7a2' : '#c3af8b');
      }
      if (!wet && k % 3 === 0) R(a - 2 + (k % 5), y + k, 3 + (k + 5) % 4, 1, '#8a7453');
    }
    if (wet) {
      landBlob(R, x + 1, y + 19, 11, 3, '#29383e'); landBlob(R, x + 1, y + 19, 9, 2, '#476777');
      R(x - 4, y + 18, 6, 1, '#9ebcc7');
    }
  } else if (look === 'tunnel' || look === 'crawl') {
    const low = look === 'crawl';
    for (let k = 0; k < 10; k++) {
      const g = hw - 6 + k;
      R(x - g, y + k, 2 * g, 1, low ? 'rgba(32,20,12,.18)' : 'rgba(209,181,127,.18)');
      R(x - g + 4, y + k, g, 1, 'rgba(212,186,145,.11)');
      if (low) for (const d of [-1, 1]) {
        const a = x + d * (7 + (k >> 1));
        R(a, y + k, 2, 1, dust); R(a + d * 2, y + k, 1, 1, '#9f8a65');
      }
    }
  } else if (look === 'crack' || look === 'roots') {
    for (let i = 0; i < 10; i++) {
      const a = x + (i % 2 ? -1 : 1) * (hw + (i >> 1) - 3), b = y + Math.floor(wildHash(i, 1, seed) * 6);
      R(a - 2, b + 1, 5, 1, dust); R(a - 2, b - 1, 4, 2, P[3]); R(a - 1, b - 2, 3, 2, P[5]);
      R(a - 1, b - 2, 2, 1, P[6]);
    }
  }
}
const caveRun = (x, k) => x - 1 + Math.round(Math.sin(k * 0.42) * 3);

// In the wet passage the seam drips on to the head of the stream. Another glint
// travels all the way down the run and a widening ring takes its place in the pool.
function caveDrip(R, T, x, y, h) {
  const t = (T * 0.67 + x * 0.031) % 1, u = Math.min(1, t * 2), v = y - h + 10;
  if (t < 0.5) {
    const a = x - 6, b = v + Math.round(u * u * (h - 16));
    R(a, b, 1, 3, '#79aaba'); R(a, b + 2, 2, 1, '#d4eef2');
  } else if (t < 0.68) {
    const a = Math.round((t - 0.5) * 25);
    R(x - 6 - a, y - 5, 2, 1, '#a2c6d0'); R(x - 4 + a, y - 5, 2, 1, '#a2c6d0');
  }
  const k = Math.floor(t * 30) - 4;
  if (k <= 16) {
    R(caveRun(x, k) - 1, y + k, 3, 1, '#cce4e5');
    R(caveRun(x, k + 1), y + k + 1, 2, 1, '#8bafbf');
  } else {
    const a = k - 16;
    R(x - a + 1, y + 19, 2, 1, '#b9d8df'); R(x + a, y + 19, 2, 1, '#b9d8df');
    if (a < 6) R(x - 1, y + 20, 4, 1, '#85acbb');
  }
}

// The still part of each opening fits on a small sheet. Three ways may stand in one room,
// so keeping these apart leaves room for its wall, floor and furnishings in landKept.
const roomWaySheets = new Map();
function roomWaySheet(E, key, x, y, paint, half = 41, up = 74, down = 0) {
  const c = E.ctx(), S = scenePx(c);
  if (!S) return paint(E.R);
  const id = key + '|' + S;
  let cv = roomWaySheets.get(id);
  if (!cv) {
    const [sheet, brush] = sceneKeep(2 * half, up + down, S, y - up);
    paint((a, b, w, h, col) => { brush.fillStyle = col; brush.fillRect(a - x + half, b, w, h); });
    if (roomWaySheets.size >= 6) roomWaySheets.delete(roomWaySheets.keys().next().value);
    roomWaySheets.set(id, sheet); cv = sheet;
  }
  sceneLay(c, cv, x - half, y - up, S);
}

// The light on a way under the pointer stands just inside the edge, behind the hanging roots.
// The sign and the corners of the target are those of every other passage.
function roomWayChosen(R, x, y, h, left, right = left) {
  for (const d of [-1, 1]) {
    const at = d < 0 ? left : right;
    for (let k = 0; k < h; k++) {
      const g = at(k), next = k + 1 < h ? at(k + 1) : 0;
      const prev = k ? at(k - 1) : g, w = Math.max(1, g - next, g - prev);
      R(d < 0 ? x - g : x + g - w, y - k - 1, w, 1, '#efbe66');
    }
  }
  for (let k = 0; k < 5; k++) {
    const a = Math.max(1, left(k) - k), b = Math.max(1, right(k) - k);
    R(x - a, y - k - 1, a + b, 1, 'rgba(251,188,86,.23)');
  }
  R(x - left(0), y - 1, left(0) + right(0), 1, '#ffe29d');
}

const CAVE_POOL_ROCK = ROOM_ROCK.map(c => mixHex(c, '#365d73', 0.37));
function roomCaveWay(E, look, x, y, w, h, D, chosen) {
  const { R, T } = E, day = D.key === 'room_cave_mouth', P = day ? ROOM_CRAG_HOLE : D.key === 'room_cave_1' ? CAVE_POOL_ROCK : ROOM_ROCK, sun = day ? sceneSun : 1;
  const seed = 811 + x, at = caveProfile(look, w, h, seed);
  roomWaySheet(E, [D.key, look, x, y, w, h, sun].join('|'), x, y, put => {
    caveThroat(put, x, y, w, h, at, P, sun, seed, day);
    caveBrow(put, look, x, y, w, h, P, sun, seed);
  });
  if (chosen) roomWayChosen(R, x, y, h, at);
  if (look === 'roots') for (let q = 0; q < 6; q++) {
    const len = 6 + Math.floor(wildHash(q, x, 820) * h * 0.48), sw = Math.sin(T * 1.3 + q) * 1.6;
    for (let k = 0; k < len; k++) {
      const a = x - 10 + q * 4 + Math.round(sw * k / len + Math.sin(k * 0.45 + q));
      R(a, y - h - 3 + k, 1, 1, q % 2 ? '#bc8a50' : '#96633c');
    }
  }
  E.bare(() => {
    caveSill(R, look, x, y, w, P, seed);
    if (look === 'wet') caveDrip(R, T, x, y, h);
  });
  if ((day || D.key === 'room_cave_0') && look === 'wet') E.water(x - 8, y + 17, 18, 5, { round: true, k: 0.28 });
}
// A path goes round a bend between ranks of trees. The same edge guides the eye and takes the light of a chosen way.
function campEdge(look, w, h) {
  const hw = w >> 1;
  if (look === 'hatch') return k => hw - Math.round(4 * k / (h - 1));
  if (look === 'gate') return () => hw;
  return k => Math.round(hw * roomArch(k / h)) - Math.floor(k / 13);
}

function campPass(R, look, x, y, w, h, edge, leaves, snow, sun) {
  const hw = w >> 1, wet = look === 'reeds' || look === 'stream', ash = look === 'charcoal', H = (i, j) => wildHash(i, j, 855 + x);
  const wood = leaves ? '#11231d' : '#1d292b', light = snow ? '#cad6d6' : leaves ? leaves[2] : '#998553';
  const bend = look === 'cart' ? -2 : wet ? 4 : look === 'gully' || ash ? -6 : look === 'horse' ? 6 : -4;
  for (let k = 0; k < h; k++) {
    const g = edge(k);
    R(x - g, y - k - 1, g * 2, 1, wood);
  }
  landBlob(R, x + bend, y - 20, 11, 11, mixHex(light, wood, 0.6));
  landBlob(R, x + bend, y - 17, 7, 7, mixHex(light, '#f5e1aa', 0.24));
  R(x + bend - 3, y - 18, 7, 2, snow ? '#f2fbfc' : '#f4cf7f');
  for (const d of [-1, 1]) for (let i = 0; i < 4; i++) {
    const a = x + Math.round(bend * (1 - i / 3)) + d * (5 + Math.floor((hw - 7) * i / 3)), b = y - 16 + i * 4 - Math.floor(H(i, d) * 4), n = i + 1;
    const trunk = ['#506044', '#334436', '#28322a', '#291e18'][i];
    R(a - (n >> 1), b - 16 - i * 5, n, 17 + i * 5, trunk);
    R(a - sun * (n >> 1), b - 12 - i * 5, 1, 9 + i * 5, mixHex(trunk, light, 0.25));
    for (let j = 0; j < 6; j++) R(a - d * j, b - 8 - i * 4 - j, 2, 2, trunk);
    const green = leaves ? leaves[0] : '#3d4f49';
    for (let j = 0; j < 3; j++) {
      const p = a + d * j * 3, z = b - 1 - Math.floor(H(j + i, d) * 3);
      landBlob(R, p, z, 4, 3, mixHex(green, wood, 0.36));
      R(p - 2, z - 2, 3, 1, mixHex(green, light, 0.35));
    }
  }
  // The trail widens towards the clearing. Wheel marks run as far as the bend.
  const soil = wet ? (look === 'reeds' ? '#497775' : '#42798c') : ash ? '#52483a' : snow ? '#bbc4ca' : look === 'gully' ? '#a06639' : '#a38452';
  for (let k = 0; k < 17; k++) {
    const u = k / 16, a = x + Math.round(bend * (u + 0.45 * Math.sin(6 * u))), b = y - k - 1, g = Math.round((hw - 7) * (1 - u) + 3);
    const col = mixHex(soil, wood, 0.22 + 0.37 * Math.sin(3.8 * u));
    R(a - g - 1, b, 2 * g + 2, 1, shade(col, 0.68)); R(a - g + 1, b, g * 2 - 2, 1, col);
    R(a - g + Math.floor(H(k, 3) * (2 * g - 3)), b, 3, 1, shade(col, k % 3 ? 1.27 : 0.7));
    if (look === 'cart') for (const d of [-1, 1]) R(a + d * Math.round(g * 0.7) - 1, b, k < 10 ? 2 : 1, 1, '#44311d');
  }
  for (const d of [-1, 1]) {
    const a = x + d * hw;
    for (let k = 0; k < 14; k++) {
      const p = a - d * k, b = y - h + 14 - k;
      R(p - 2, b, 5, 5, '#2a1d16'); R(p - 1, b, 3, 2, '#745132'); R(p, b + 4, 2, 1, '#482e1d');
    }
    for (let i = 0; i <= hw / 2; i++) {
      const p = a - d * (i * 2 + 1), b = y - h + Math.round(14 * (1 - i * 2 / hw) ** 2) - Math.floor(H(i, d) * 6);
      const green = leaves || ['#28352d', '#435044', '#63715e'];
      landBlob(R, p, b + 3, 6, 6, green[0]); landBlob(R, p - sun, b, 5, 3, green[1]);
      R(p - 2 - sun, b - 3, 4, 2, snow ? '#dce6ec' : green[2]);
      R(p - 3, b - 1, 2, 1, snow ? '#a1b6c0' : green[2]);
    }
    for (let q = 0; q < 12; q++) {
      const p = a + d * (Math.floor(H(q, d) * 10) - 5), b = y - 1 - Math.floor(H(q, d + 3) * 5);
      R(p, b - 3, 1, 4, leaves ? leaves[0] : '#766944'); R(p + d, b - 4, 1, 2, snow ? '#d5e3e8' : light);
    }
  }
  if (look === 'path') {
    // A blazed sapling and a strip of cloth.
    const a = x - hw + 1;
    R(a - 2, y - 26, 4, 26, '#412a1a'); R(a - 2, y - 26, 1, 25, '#91633b');
    R(a - 1, y - 22, 2, 5, '#e2bc78'); R(a - 3, y - 15, 6, 3, '#a0351c');
    R(a - 3, y - 15, 4, 1, '#f28d52'); R(a - 5, y - 13, 4, 2, '#de5224'); R(a - 7, y - 12, 3, 2, '#923420');
  }
}

// A stout leaf on iron straps, the other swung back into the yard. The smaller gaps have only the stakes.
function campPale(R, look, x, y, w, h, sun, snow) {
  const hw = w >> 1, gate = look === 'gate';
  for (const d of [-1, 1]) {
    const a = x + d * (hw + 3);
    for (let i = 3; i >= 0; i--) {
      const p = a + d * (i * 5), b = y - h + (i ? 5 + (i + d + 2) % 3 * 4 : gate ? -5 : 2);
      R(p - 3, b, 6, y - b, '#372218'); R(p - 2, b, 4, y - b - 2, i % 2 ? '#694228' : '#82502c');
      R(p - 2 * sun, b, 1, y - b - 3, '#bd8443'); R(p, b + 5, 1, 8, '#53351f');
      for (let k = 0; k < 3; k++) {
        R(p - k, b - 5 + k * 2, k * 2 + 1, 2, '#ab7946'); R(p - sun * k, b - 5 + k * 2, 1, 2, snow ? '#edf3f5' : '#e4b675');
      }
    }
    for (const b of [y - h + 16, y - 10]) {
      R(a - (d < 0 ? 17 : 2), b, 20, 3, '#422717'); R(a - (d < 0 ? 17 : 2), b, 20, 1, '#9e6d3b');
      for (let k = 0; k < 3; k++) R(a - 3, b - 1 + k * 2, 7, 1, '#dca85a');
    }
  }
  if (!gate) return;
  R(x - hw, y - h, w, h, '#100d0b');
  for (let k = 0; k < 11; k++) R(x + 2, y - k - 1, hw - 2 - k, 1, k < 4 ? '#735131' : '#443322');
  for (let i = 0; i < 4; i++) {
    const a = x - hw + i * 5;
    R(a, y - h, 5, h - 1, '#342016'); R(a, y - h, 4, h - 3, i % 2 ? '#673c24' : '#744629');
    R(a, y - h + 2, 1, h - 6, '#945e32'); R(a + 2, y - 17 - i * 3, 1, 7, '#522f1d');
  }
  for (let i = 0; i < 18; i++) {
    R(x - hw + i, y - 10 - i, 2, 5, '#3e2719'); R(x - hw + i, y - 10 - i, 2, 3, '#9b6235');
  }
  for (const b of [y - h + 5, y - 9]) {
    R(x - hw - 1, b, hw + 1, 4, '#231e1b'); R(x - hw, b, hw - 1, 1, '#6d6450');
    for (let q = 0; q < 3; q++) R(x - hw + 2 + 6 * q, b + 1, 1, 1, '#cfb37d');
  }
  R(x - 5, y - 23, 5, 5, '#241711'); R(x - 4, y - 22, 3, 3, '#e2b462'); R(x - 3, y - 21, 1, 2, '#4b3522');
  R(x - hw - 8, y - h - 7, w + 16, 7, '#3e2418'); R(x - hw - 7, y - h - 6, w + 14, 4, '#87532c');
  R(x - hw - 8, y - h - 7, w + 16, 1, snow ? '#eef4f7' : '#e3a65b');
  for (const d of [-1, 1]) for (let k = 0; k < 3; k++) R(x + d * (hw + k * 2), y - h - 7, 1, 7, '#d7aa6d');
}

// The top of the hatch tips up on its hinges. There is a glimpse of the ladder under the lip.
function campHatch(R, x, y, w, h, edge, snow) {
  const hw = w >> 1;
  landBlob(R, x, y - 6, hw + 10, 5, '#493923');
  landBlob(R, x, y - 8, hw + 6, 7, snow ? '#bfcbcb' : '#806237');
  for (let k = 0; k < h; k++) {
    const g = edge(k), b = y - 1 - k;
    R(x - g - 2, b, 2 * g + 4, 1, '#241813');
    R(x - g, b, 2 * g, 1, k < 5 ? '#0f0d0b' : k === 5 ? '#e5ab58' : k % 3 === 0 ? '#54321e' : '#995c2f');
  }
  for (const d of [-1, 1]) {
    R(x + d * 6 - 1, y - 5, 2, 5, '#836039');
    R(x + d * 9 - 2, y - h, 4, h - 6, '#312520'); R(x + d * 9 - 1, y - h + 2, 1, 1, '#d6ad6b');
  }
  R(x - 5, y - 3, 10, 1, '#967445'); R(x - 3, y - 10, 6, 4, '#2a1e17');
  R(x - 2, y - 10, 4, 3, '#f3be64'); R(x - 1, y - 9, 2, 2, '#4b2d1e');
}

// The ford at the edge of camp carries the water farther. Elsewhere it ends between the stones.
function campRun(E, x, y, reeds, ford) {
  const { R, T } = E, rush = E.season >= 2 ? ['#75532a', '#bb8a40', '#ebc463'] : ['#374a24', '#759032', '#bec44e'];
  E.bare(() => {
    for (let k = 0; k < 13; k++) {
      const n = k > 7 && !ford ? 19 - k : 10 + (k >> 2), a = x + Math.round(Math.sin(k * 0.55) * 2);
      R(a - n - 2, y + k, 2 * n + 4, 1, '#564830');
      R(a - n, y + k, n * 2, 1, reeds ? '#365854' : '#355968');
      R(a - n + 2, y + k, n * 2 - 5, 1, reeds ? '#507b69' : '#518199');
    }
    for (let i = 0; i < 7; i++) {
      const k = Math.floor(T * 5 + i * 3) % 21 - 8;
      const a = x - 6 + (i * 7) % 10 + Math.round(Math.sin(k * 0.55) * 2);
      R(a, y + k, i % 3 + 2, 1, i % 2 ? '#8eb5b6' : '#c9ded4');
    }
    if (!ford) E.water(x - 6, y, 12, 13, { k: 0.2 });
    for (const d of [-1, 1]) for (let i = 0; i < 6; i++) {
      const a = x + d * (9 + (i * 5) % 9) - 3, b = y - 3 + i * 3;
      R(a - 1, b, 8, 2, '#413e32'); R(a, b - 1, 6, 2, '#796e54'); R(a + 1, b - 2, 4, 1, '#b6a584');
      if (i % 2) R(a + 1 - d * 4, b + 1, 4, 1, '#d2e4d5');
    }
    if (!reeds) for (let q = 0; q < 3; q++) {
      const a = x - 6 + q * 5, b = y + 6 - (q % 2) * 2;
      R(a - 2, b, 6, 2, '#384348'); R(a - 2, b - 1, 5, 2, '#877d6b'); R(a - 1, b - 1, 4, 1, '#c5bf9d');
      R(a - 1, b + 2, 3, 1, '#ccedee');
    }
  });
  if (reeds) for (const d of [-1, 1]) for (let q = 0; q < 10; q++) {
    const a = x + d * (10 + q * 2), len = 11 + Math.floor(wildHash(q, d, 860) * 18);
    const sw = Math.round(Math.sin(T * 1.5 + q * 0.6 + d) * 2);
    R(a, y - len + 6, 1, len - 6, rush[0]);
    for (let i = 0; i < 6; i++) R(a + Math.round(sw * i / 6), y - len + 5 - i, 1, 1, rush[1]);
    for (let i = 0; i < 5; i++) R(a + d * i, y - 3 - i * 2, 1, 3, rush[i === 4 ? 2 : 1]);
    R(a + sw, y - len - 5, 2, 6, '#6c351e'); R(a + sw, y - len - 5, 1, 4, '#bd6e35'); R(a + sw, y - len - 6, 1, 1, '#e9bd72');
  }
}

// The horse stands on the other side of the track where the rail would run out of the picture.
function campHitch(E, x, y) {
  const { R, T } = E, d = x > 515 ? -1 : 1, a = x + d * 49;
  E.bare(() => {
    landBlob(R, a, y + 2, 21, 3, 'rgba(32,20,12,.43)');
    for (let i = 0; i < 6; i++) {
      const p = x + (i % 2 ? -4 : 3) + Math.floor(i / 3) * d * 4, b = y - 6 + i * 4;
      R(p, b, 4, 2, '#50361e'); R(p + 1, b + 1, 2, 1, '#936f45'); R(p, b + 2, 4, 1, '#bd975a');
    }
  });
  for (const p of [a - 18, a + 16]) {
    R(p, y - 20, 3, 21, '#432818'); R(p, y - 20, 1, 19, '#b87f41'); R(p, y - 20, 3, 1, '#e4b76b');
  }
  R(a - 21, y - 16, 42, 4, '#533520'); R(a - 21, y - 16, 42, 1, '#c18b4f');
  for (const p of [a - 18, a + 16]) for (let i = 0; i < 3; i++) R(p - 1 + i * 2, y - 17, 1, 6, '#d0a95e');
  E.animal('horse', a, y + 3, -d, { c: '#6a4e34', seed: 2, graze: landGrazes(T, 2) });
}

// The tracks and banks break up the edge of the clearing.
function campBanks(R, look, x, y, hw, season, sun, snow) {
  if (look === 'cart') for (const d of [-1, 1]) for (let k = 0; k < 13; k++) {
    const a = x + d * (15 + Math.floor(k * 0.38)) - (k > 10 ? 1 : 0);
    R(a - 2, y + k, 4, 1, snow ? '#97a2aa' : '#6d5032'); R(a - 1, y + k, 2, 1, snow ? '#657580' : '#432d1a');
    if (k % 3) R(a - sun * 3, y + k, 2, 1, snow ? '#e8f3ff' : '#ba965c');
  }
  if (look === 'thorn') for (const d of [-1, 1]) {
    const a = x + d * (hw + 7);
    const leaf = season === 3 ? ['#2e2a22', '#453f30', '#5a5440'] : ['#28381e', '#3a4e2a', '#506a36'];
    landBush(R, a, y, 24, 20, leaf, sun, season === 0 ? '#f2eee2' : season === 2 ? '#b8342a' : null, 850 + d);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 16; k++) {
      const p = a + d * (i * 6 - k), b = y - 2 - Math.round(k * 0.7) - i * 5 + Math.round(Math.sin(k * 0.5) * 2);
      R(p, b, 2, 3, '#392015'); R(p, b, 1, 1, '#b48149');
      if (k % 4 === 3) {
        R(p, b - 2, 1, 2, '#dcad70'); R(p - d, b - 3, 1, 1, '#ffdf99');
        R(p + d, b + 2, 2, 2, snow ? '#dae6ec' : '#bc3c21');
      }
    }
  }
  if (look === 'gully') for (const d of [-1, 1]) {
    for (let k = 0; k < 22; k++) {
      const n = 12 + (k >> 2), a = x + d * (hw - 8 + (k >> 1)), b = y - 22 + k;
      R(d > 0 ? a : a - n, b, n, 1, k < 2 ? snow ? '#e2eff8' : '#b89b51' : k < 7 ? '#956139' : k < 9 ? '#c68549' : k < 14 ? '#794126' : '#4c301f');
      R(a, b, 2, 1, '#3c2519');
    }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 12 - i * 2; k++) {
      const p = x + d * (hw - 3 + i * 4 + Math.round(Math.sin(k * 0.6 + d) * 2));
      R(p, y - 20 + k, 1, 2, '#4b2916'); R(p - 1, y - 20 + k, 1, 1, '#db9b59');
    }
    landRock(R, x + d * (hw + 6), y, 9, 5, ['#b0a898', '#948c7c', '#7a7468', '#5c574e', '#44403a'], 862 + d, sun);
  }
}

function campKiln(E, x, y) {
  const { R, T } = E;
  E.bare(() => {
    for (let k = 0; k < 12; k++) {
      R(x - 9 - k, y + k, 18 + k * 2, 1, 'rgba(16,14,12,.38)');
      R(x + k % 2 * 9 - 6, y + k, 3, 1, k % 3 ? '#423327' : '#766f61');
    }
  });
  const a = x + 33;
  landBlob(R, a, y - 6, 15, 9, '#191716'); landBlob(R, a, y - 9, 12, 7, '#383431');
  for (let q = 0; q < 13; q++) {
    const p = a + q * 2 - 12, b = y - 13 + Math.round((q - 6) ** 2 * 0.2);
    R(p, b, 2, 5, q % 2 ? '#201815' : '#564d43'); R(p, b, 2, 1, '#797065');
    if (q % 3 === 1) R(p, b + 4, 2, 1, Math.sin(T * 5 + q) > 0 ? '#ff943b' : '#ba4020');
  }
  for (let q = 0; q < 5; q++) {
    const u = (T * 0.25 + q * 0.2) % 1;
    landBlob(R, a + Math.round(Math.sin(u * 5 + q) * 4), y - 17 - Math.round(u * 34), 3 + Math.round(u * 4), 2, 'rgba(173,167,156,' + 0.42 * (1 - u) + ')');
  }
}

function roomCampWay(E, look, x, y, w, h, D, chosen) {
  const { R, season } = E, sun = sceneSun, snow = E.snow > 0.3, edge = campEdge(look, w, h);
  roomWaySheet(E, [D.key, look, x, y, w, h, sun, season, snow].join('|'), x, y, put => {
    if (look === 'hatch') return campHatch(put, x, y, w, h, edge, snow);
    if (look !== 'gate') campPass(put, look, x, y, w, h, edge, roomLeaves(E)?.[1], snow, sun);
    if (look === 'gate' || look === 'stakes') campPale(put, look, x, y, w, h, sun, snow);
  });
  if (chosen) roomWayChosen(R, x, y, h, edge);
  if (look === 'horse') campHitch(E, x, y);
  if (look === 'charcoal') campKiln(E, x, y);
  if (look === 'stream' || look === 'reeds') campRun(E, x, y, look === 'reeds', D.key === 'room_camp_mouth');
  if (look === 'cart') E.bare(() => campBanks(R, look, x, y, w >> 1, season, sun, snow));
  if (look === 'thorn' || look === 'gully') campBanks(R, look, x, y, w >> 1, season, sun, snow);
}
// The shape cut through the wall also gives the light of a chosen way its line.
// A breach has lost whole courses, to different depths on the two sides.
function ruinEdge(look, w, h, x, side) {
  const hw = w >> 1;
  if (look === 'door' || look === 'steps') return () => hw;
  if (look === 'drain') return k => Math.round(hw * roomLow((k + 0.5) * 2 / h - 1));
  if (look === 'gap' || look === 'hole') {
    const rows = [];
    for (let k = 0; k < h; k += 5) {
      const u = (k + 2) / h, g = look === 'gap' ? 1 - 0.4 * u * u : roomLow(u);
      rows.push(Math.round(hw * g) + Math.floor(wildHash(k, side, x + 870) * 7) - 3);
    }
    return k => rows[Math.floor(k / 5)] - (k % 5 === 4 && k > 5 ? 1 : 0);
  }
  return k => Math.round(hw * roomLow(Math.max(0, k + 0.5 - h + hw) / hw));
}

// A slab of the local stone. The top catches the light even on the shadowed side.
function ruinSlab(R, x, y, w, h, stone, sun) {
  const edge = shade(stone, 0.49), high = shade(stone, 1.22);
  R(x, y, w, h, edge); R(x + 1, y, w - 2, h - 1, stone);
  R(x + 1, y, w - 2, 1, high); R(sun > 0 ? x : x + w - 1, y + 1, 1, h - 2, shade(stone, 1.08));
  if (w >= 6) R(x + 2 + (x + y) % (w - 4), y + (h >> 1), 2, 1, shade(stone, 0.83));
}

// The depth of the wall shows in the cut. In a ragged opening the broken core of brick and old mortar shows too.
function ruinReveal(R, x, y, h, left, right, broken, st, sun) {
  const dark = '#100e10', cut = [0.61, 0.5, 0.39, 0.29].map(f => shade(st, f)), mud = shade(st, 0.57);
  for (let k = 0; k < h; k++) {
    const a = x - left(k), b = x + right(k), row = y - k - 1;
    R(a, row, b - a, 1, dark);
    R(sun > 0 ? b - 4 : a, row, 4, 1, k % 8 === 0 ? '#2a2221' : cut[Math.floor(k * 4 / h)]);
    R(sun > 0 ? a : b - 1, row, 1, 1, '#070609');
    if (!broken) continue;
    for (const d of [-1, 1]) {
      const n = 4 + Math.floor(wildHash(k >> 1, d, x) * 4), p = d < 0 ? a - n : b;
      R(p, row, n, 1, k % 5 === 4 ? '#514033' : mud);
      if (k % 5 === 3) R(p + 1, row, n - 1, 2, k % 3 ? st : '#ad5835');
      if (k % 5 === 2) R(p, row, n, 1, shade(mud, 1.25));
      if (k % 5 === 0) R(p + 1, row, 3, 1, shade(st, 1.18));
    }
  }
}

// The paving leads the eye to the next room. The light falls off between the slabs.
function ruinFlags(R, x, y, hw, deep, st, sun) {
  for (let k = 0; k < deep; k++) {
    const u = k / deep, g = Math.round((hw - 3) * (1 - u * 0.74)), a = x + Math.round(sun * u * 2);
    const col = shade(st, 0.69 - u * 0.52), line = k === 4 || k === 8 || k === 11 || k === 13;
    R(a - g, y - k - 1, g * 2, 1, line ? shade(col, 0.43) : col);
    R(a - (g >> 1), y - k - 1, 1, 1, '#342822'); R(a + (g >> 1), y - k - 1, 1, 1, '#342822');
  }
}

// A ring of wedge stones over the jambs. Where the arch has fallen away, the brick behind it is bare.
function ruinBow(R, x, spring, hw, st, sun, broken) {
  const light = shade(st, 1.22), dark = shade(st, 0.46), mortar = shade(st, 0.64);
  for (const d of [-1, 1]) {
    const sunlit = d === -sun, c = sunlit ? light : st;
    for (let k = 0; k < hw + 7; k++) {
      const inner = k < hw ? Math.round(hw * roomLow((k + 0.5) / hw)) : 0;
      const outer = Math.round((hw + 7) * roomLow((k + 0.5) / (hw + 7))), b = spring - k - 1;
      const start = d < 0 ? x - outer : x + inner, n = outer - inner;
      if (broken && sunlit && k > 6) {
        const chip = Math.floor(wildHash(k >> 2, d, x) * 4);
        const a = start - (d < 0 ? chip : 0);
        R(a, b, n + chip, 1, k % 4 ? '#624333' : dark);
        R(a + 1, b, n - 1, 1, k % 4 === 3 ? '#ce8861' : k % 4 ? '#a45b3b' : mortar);
        if (k % 4 === 1) R(a + chip, b, 3, 1, st);
        continue;
      }
      R(start, b, n, 1, k > hw + 4 ? light : k < 3 ? mortar : st);
      R(d < 0 ? start : start + n - 2, b, 2, 1, c);
      R(d < 0 ? x - inner - 2 : x + inner, b, 2, 1, k < hw ? mortar : dark);
    }
    for (let i = 1; i <= 5; i++) {
      if (broken && sunlit) break;
      const t = i * Math.PI / 11;
      for (let r = hw + 1; r < hw + 7; r++) {
        const a = Math.round(x + d * Math.cos(t) * r), b = Math.round(spring - Math.sin(t) * r);
        R(a, b - 1, 1, 2, dark); R(a + d, b - 1, 1, 1, light);
      }
    }
    ruinSlab(R, d < 0 ? x - hw - 10 : x + hw, spring - 2, 10, 4, st, sun);
  }
  // The key is wider at its head. A little ochre remains in the cut.
  const top = spring - hw;
  for (let k = 0; k < 9; k++) {
    const g = 3 + (k >> 2);
    R(x - g, top - k, 2 * g, 1, dark);
    R(x - g + 1, top - k, 2 * g - 2, 1, k === 8 ? light : st);
  }
  R(x - 2, top - 5, 4, 2, '#8c4026'); R(x - 1, top - 6, 2, 4, '#ae572c'); R(x - 1, top - 5, 2, 1, '#efbf65');
}

function ruinFrame(R, x, y, w, h, look, st, sun) {
  const hw = w >> 1, top = y - h + (look === 'door' || look === 'steps' ? 0 : hw);
  for (const d of [-1, 1]) {
    const a = d < 0 ? x - hw - 7 : x + hw;
    for (let b = y; b > top; b -= 9) {
      const height = Math.min(b - top, 9);
      if (height < 3) R(a, top, 7, height, st);
      else ruinSlab(R, a, b - height, 7, height, (y - b) % 2 ? shade(st, 0.92) : st, sun);
    }
    ruinSlab(R, a - 1, y - 7, 9, 5, st, sun);
    R(a + (d < 0 ? 6 : 0), top, 1, y - top, shade(st, 0.6));
  }
  if (look === 'door') {
    ruinSlab(R, x - hw - 9, top - 7, w + 18, 7, st, sun);
    R(x - hw - 10, top - 8, w + 20, 2, shade(st, 1.24));
    R(x - hw - 5, top - 5, w + 10, 2, '#8c472f');
    for (let i = -2; i <= 2; i++) R(x + i * 6 - 1, top - 5, 2, 2, '#e3ad56');
  }
  ruinSlab(R, x - hw - 8, y - 3, w + 16, 3, st, sun);
  R(x - 6, y - 3, 12, 1, shade(st, 0.88));
}

// Coloured borders on the floor run through arch after arch to a little court in the distance.
function ruinGallery(R, x, y, hw, h, st, sun) {
  const end = y - 21;
  R(x - 4, end - 6, 8, 8, '#84b3b5'); R(x - 4, end - 2, 8, 4, '#eed291'); R(x + 1, end - 5, 2, 5, '#476347');
  for (let q = 0; q < 4; q++) {
    const g = [6, 9, 13, 18][q], b = end + [3, 6, 10, 16][q], top = end - Math.round((h - 21) * g / hw);
    const col = shade(st, 0.33 + q * 0.09), lip = shade(col, 1.38);
    for (let k = 0; k < g; k++) {
      const span = Math.round(g * roomLow(k / g));
      R(x - span, top + g - k, 2, 1, col); R(x + span - 2, top + g - k, 2, 1, lip);
    }
    R(x - Math.ceil(g / 3), top, Math.ceil(g / 3) * 2, 2, col);
    for (const d of [-1, 1]) {
      const a = x + d * g - (d > 0 ? 2 : 0);
      R(a, top + g, 2, b - top - g, d === sun ? lip : col);
      R(a - 1, top + g, 4, 1, lip); R(a - 1, b - 1, 4, 2, col);
    }
  }
  for (let k = 0; k < 19; k++) {
    const g = Math.round(3 + k * 0.69), b = end + k + 1;
    R(x - g, b, g * 2, 1, k % 4 ? '#51453b' : '#282529');
    for (const d of [-1, 1]) R(x + d * Math.round(g * 0.69) - 1, b, 2, 1, k % 4 ? '#397172' : '#d29846');
    if (k % 4 === 2) R(x - 1, b, 2, 1, '#b89562');
  }
}

// One flight climbs into daylight. The fourth tread has sheared off and lies at the foot of the wall.
function ruinFlight(R, x, y, hw, st, sun) {
  for (let k = 0; k < 12; k++) {
    const g = Math.round(7 * roomLow(Math.max(0, k - 5) / 7));
    R(x - g - 1, y - 30 - k, 2 * g + 2, 1, '#634b31');
    R(x - g + 1, y - 30 - k, 2 * g - 2, 1, k < 4 ? '#d5924b' : '#c2b78b');
  }
  R(x - 5, y - 33, 10, 2, '#ffe5a8');
  for (let q = 0; q < 6; q++) {
    const a = x + sun * (3 + q), b = y - 39 + (q * 5) % 7;
    R(a, b, 2, 3, '#485131'); R(a - 1, b, 2, 1, '#909042');
  }
  for (let i = 0; i < 7; i++) {
    const g = hw - 4 - i * 2, b = y - 7 - i * 4, c = shade(st, 0.89 - i * 0.075);
    const a = x - g, w = i === 3 ? g - 3 : 2 * g;
    R(a, b, w, 4, shade(c, 0.51)); R(a, b, w, 2, c);
    R(a, b, w, 1, shade(c, 1.25)); R(a + 3 + i % 3, b, 2, 1, shade(c, 0.81));
    if (i === 3) {
      R(x - 4, b + 2, 3, 2, '#473d35'); R(x + g - 3, b + 1, 3, 3, '#6c5948');
    } else R(x + (i % 2 ? -2 : 3), b, 1, 4, shade(c, 0.32));
  }
  const a = x - sun * (hw + 12);
  ruinSlab(R, a - 6, y - 5, 13, 5, st, sun);
  ruinSlab(R, a - 3, y - 9, 9, 4, shade(st, 0.88), sun);
}

// The cellar lies lower with each rib of its vault. Only the first few treads take any light.
function ruinCellar(R, x, y, w, h, st, sun) {
  const top = y - h;
  R(x - 27, top - 3, 54, 3, shade(st, 0.61)); R(x - 27, top - 3, 54, 1, shade(st, 1.2));
  for (let i = -5; i <= 5; i++) {
    const b = top - 9 + Math.round(i * i * 0.22), a = x + i * 5 - 2;
    R(a, b, 5, 6, '#583427'); R(a, b, 4, 5, i % 2 ? '#ae5130' : '#903e26');
    R(a, b, 4, 1, '#e69a60'); R(a, b + 1, 1, 3, '#c4774a');
  }
  R(x - 2, top - 8, 5, 6, '#bf9466'); R(x - 1, top - 7, 3, 3, '#6e3925');
  for (let q = 1; q <= 3; q++) {
    const g = 20 - 4 * q, b = y - h + q * 3, c = shade(st, 0.54 - q * 0.11);
    for (const d of [-1, 1]) {
      const a = x + d * g - (d > 0 ? 2 : 0);
      R(a, b + 2, 2, y - b - 2, c);
      R(a - d * 2, b, 2, 3, shade(c, 1.3));
    }
    R(x - g + 4, b, 2 * g - 8, 1, c);
  }
  for (let q = 0; q < 4; q++) {
    const g = (w >> 1) - 4 - q * 3, b = y - 4 - q * 2;
    R(x - g, b - 1, 2 * g, 2, shade(st, 0.44 - q * 0.11));
    R(x - g, b, 2 * g, 1, shade(st, 0.91 - q * 0.2));
    R(x + sun * (g - 3), b, 2, 1, shade(st, 0.55 - q * 0.11));
    R(x - (g >> 1), b, 1, 1, '#453329');
  }
}

// What remains of the door hangs on iron straps. One plank has split below the ring.
function ruinLeaf(R, x, y, w, h, sun) {
  const a = sun > 0 ? x - (w >> 1) : x + (w >> 1) - 10, top = y - h + 2;
  for (let i = 0; i < 3; i++) {
    const p = a + 3 * i, len = h - (i === 1 ? 13 : 6 + i);
    R(p, top, 3, len, '#452819'); R(p, top, 2, len, i === 2 ? '#713c21' : '#89502d');
    R(p, top, 1, len - 1, '#af7041'); R(p + 1, top + i * 3 + 9, 1, 7, '#58311d');
  }
  for (const b of [top + 4, y - 16]) {
    R(a - 1, b, 11, 4, '#211e1b'); R(a - 1, b, 11, 1, '#756958');
    for (let i = 0; i < 3; i++) R(a + 1 + 3 * i, b + 1, 1, 1, '#c59458');
  }
  const p = a + (sun > 0 ? 6 : 2);
  R(p - 2, top + 14, 5, 6, '#422412'); R(p - 1, top + 15, 3, 4, '#e8ae51'); R(p, top + 16, 1, 2, '#332018');
}

// Beyond the gap a fallen wall lets in a blade of daylight. A column and its capital stand on the far side.
function ruinBeyond(R, x, y, st, sun, indoor) {
  R(x - 8, y - 26, 16, 19, indoor ? '#383942' : '#8cacaf');
  R(x - 8, y - 14, 16, 6, indoor ? '#675547' : '#a69a60');
  for (const d of [-1, 1]) {
    const a = x + d * 6;
    R(a - 2, y - 23, 4, 15, '#605445'); R(a - sun, y - 23, 2, 15, st);
    R(a - 3, y - 24, 6, 2, '#ead6ac'); R(a - 3, y - 10, 6, 2, '#846b4e');
  }
  R(x - 9, y - 27, 18, 3, shade(st, 0.66));
  R(x - 7, y - 26, 14, 1, shade(st, 1.08));
  for (let k = 0; k < 8; k++) R(x - 4 - k, y - 9 + k, k + 6, 1, shade(st, 0.64 + k * 0.035));
}

// The robbers left a pick, a pile of spoil and a line tied to a peg.
function ruinSpoil(R, x, y, st, sun) {
  const a = x + 27;
  landBlob(R, a, y - 4, 13, 4, '#503321'); landBlob(R, a - sun, y - 7, 9, 5, '#825837');
  for (let k = 0; k < 6; k++) {
    const p = a - 8 + k * 3, b = y - 3 - Math.round(Math.sin(k * 0.6) * 6);
    R(p, b, 4, 3, '#503d2b'); R(p, b, 3, 2, k % 2 ? st : '#c48749'); R(p, b, 2, 1, '#e3bc8a');
  }
  for (let k = 0; k < 19; k++) {
    const p = x - 30 + Math.round(k * 0.35);
    R(p, y - 1 - k, 3, 1, '#472b19'); R(p + 1, y - 1 - k, 1, 1, '#c1803d');
  }
  for (let k = -6; k <= 6; k++) {
    const b = y - 18 + Math.round(k * k * 0.08) + Math.floor(k * 0.3);
    R(x - 23 + k, b, 1, 3, '#333032'); R(x - 23 + k, b, 1, 1, '#a9a295');
  }
  R(x - 11, y - 8, 3, 8, '#562f16'); R(x - 11, y - 8, 3, 1, '#daac6b');
  for (let k = 0; k < 17; k++) {
    const b = y - 5 + Math.round(Math.sin(k * 0.26) * 2) - (k > 12 ? k - 12 : 0);
    R(x - 12 + k, b, 1, 2, '#83582d'); R(x - 12 + k, b, 1, 1, k % 3 ? '#ffe09a' : '#cd914c');
  }
}

// A ring of old stone set low in the wall. Rust has eaten through the bars in the middle.
function ruinGrille(R, x, y, w, h, edge, st, sun) {
  const hw = w >> 1, center = y - h / 2;
  for (let k = 0; k < h + 5; k++) {
    const inner = k < h ? edge(k) : 0, outer = Math.round((hw + 6) * roomLow((k + 0.5 - h / 2) / (h / 2 + 5)));
    const b = y - k - 1;
    for (const d of [-1, 1]) {
      const a = d < 0 ? x - outer : x + inner;
      R(a, b, outer - inner, 1, shade(st, 0.87 + d * sun * 0.1));
      R(d < 0 ? a : x + outer - 1, b, 1, 1, shade(st, 1.18));
      R(d < 0 ? x - inner - 1 : a, b, 1, 1, shade(st, 0.43));
    }
  }
  for (let q = -5; q <= 5; q++) {
    const angle = q * Math.PI / 8;
    for (let k = 1; k < 6; k++) {
      const a = x + Math.round(Math.sin(angle) * (hw + k)), b = center - Math.round(Math.cos(angle) * (h / 2 + k));
      R(a, b, 1, 2, '#584d40'); R(a + 1, b, 1, 1, shade(st, 1.17));
    }
  }
  for (const d of [-1, 1]) {
    const a = x + d * 8 - 1;
    R(a, center - 7, 2, 15, '#492619'); R(a, center - 7, 1, 14, '#9d5631');
    R(a - d * 5, center - 10, 2, d < 0 ? 5 : 8, '#893a1b');
    R(a - d * 5 - 1, center - 9, 1, 3, '#d68141');
    R(a - d * 5, center + 7, 2, 3, '#6b3522');
    for (let i = 0; i < 7; i++) {
      const p = x + d * (10 + i * 2), b = y - 2 - Math.floor(wildHash(i, d, 893) * 4);
      R(p - 1, b, 4, y - b, '#364320'); R(p, b - 2, 2, 3, '#617334'); R(p, b - 2, 1, 1, '#aabd50');
    }
  }
  R(x - 10, center - 6, 20, 2, '#67321d'); R(x - 10, center - 6, 20, 1, '#be6a34');
  for (let i = -8; i <= 8; i += 4) R(x + i, center - 6, 1, 1, '#e99855');
}

// A trickle spills over the sill. Only the pool between the flags takes a reflection.
function ruinRun(E, x, y) {
  const { R, T } = E;
  E.bare(() => {
    for (let k = -3; k < 16; k++) {
      const a = x + Math.round(Math.sin(k * 0.38) * 2), b = y + k;
      const g = k < 7 ? 3 + Math.floor((k + 3) / 4) : 3 + Math.round(8 * roomLow((k - 11) / 5));
      R(a - g - 2, b, 2 * g + 4, 1, 'rgba(32,35,25,.58)');
      R(a - g, b, 2 * g, 1, k < 3 ? '#426d73' : '#3e6360');
      R(a - g + 2, b, g, 1, k < 5 ? '#79aaa3' : '#578484');
    }
    E.water(x - 7, y + 7, 13, 9, { round: true, k: 0.25 });
    for (let i = 0; i < 4; i++) {
      const k = Math.floor(T * 7 + i * 4) % 16;
      R(x + Math.round(Math.sin(k * 0.38) * 2) - 3 + i % 2 * 3, y + k, 2 + i % 2, 1, i % 2 ? '#caecdf' : '#92c7c9');
    }
    for (const d of [-1, 1]) {
      R(x + d * 8 - 2, y + 11, 5, 2, '#353831'); R(x + d * 8 - 1, y + 10, 4, 1, '#a79a76');
    }
  });
}

function roomRuinWay(E, look, x, y, w, h, D, chosen) {
  const { R } = E, sun = D.indoor ? D.light : sceneSun, st = D.stone, hw = w >> 1;
  const broken = look === 'gap' || look === 'hole', round = look === 'gallery' || look === 'stair' || look === 'arch';
  const left = ruinEdge(look, w, h, x, -1), right = broken ? ruinEdge(look, w, h, x, 1) : left;
  roomWaySheet(E, [D.key, look, x, y, w, h, sun].join('|'), x, y, put => {
    ruinReveal(put, x, y, h, left, right, broken, st, sun);
    if (look === 'drain') return ruinGrille(put, x, y, w, h, left, st, sun);
    if (look === 'gallery') ruinGallery(put, x, y, hw, h, st, sun);
    else if (look === 'steps') ruinCellar(put, x, y, w, h, st, sun);
    else if (look === 'stair') ruinFlight(put, x, y, hw, st, sun);
    else {
      ruinFlags(put, x, y, hw, look === 'hole' ? 6 : 14, st, sun);
      if (look === 'hole') ruinSpoil(put, x, y, st, sun);
      if (look === 'door') ruinLeaf(put, x, y, w, h, sun);
      if (look === 'gap') ruinBeyond(put, x, y, st, sun, D.indoor);
    }
    if (!broken) ruinFrame(put, x, y, w, h, look, st, sun);
    if (round) ruinBow(put, x, y - h + hw, hw, st, sun, look === 'arch');
    if (look === 'arch') {
      // Slabs just inside the opening have fallen in at an angle.
      for (let i = 0; i < 12; i++) {
        const a = x - sun * (4 + i), b = y - 5 - Math.floor(i * 0.68);
        put(a, b, 1, y - b - 2, '#483730'); put(a, b, 1, 3, shade(st, 0.72)); put(a, b, 1, 1, st);
      }
      ruinSlab(put, x - sun * 10 - 4, y - 6, 8, 4, st, sun);
    }
    if (look === 'arch' || look === 'gap') {
      // The heap lies to the side that gave way, with just a few chips over the path.
      for (let i = 0; i < 5; i++) {
        const a = x - sun * (hw + i * 4 - 7) - 4;
        ruinSlab(put, a, y - 4 - i % 2 * 4, 8, 4, i === 1 ? '#ae5c38' : i % 2 ? st : shade(st, 0.81), sun);
      }
      for (let i = 0; i < 7; i++) put(x - 12 + i * 4, y - 2 - i % 3, 3, 2, i % 2 ? st : '#6e5140');
    }
  });
  if (look === 'drain') ruinRun(E, x, y);
  if (chosen) roomWayChosen(R, x, y, h, left, right);
}
const ROOM_WAY_PAINT = { cave: roomCaveWay, camp: roomCampWay, ruin: roomRuinWay, tomb: roomTombWay };

// What the men of a place look like, by the place.
const ROOM_MEN = {
  camp: [{ tunic: '#5a4a3a', item: 'sword' }, { tunic: '#4a5a3a', item: 'staff' }, { tunic: '#6a4a34', item: 'sword' }, { tunic: '#3f4a4a', item: 'sword' }],
  ruin: [{ tunic: '#6a6458', item: 'staff' }, { tunic: '#4a4a52', item: 'sword' }, { tunic: '#7a6a4a', item: 'staff' }, { tunic: '#55504a', item: 'sword' }],
  cave: [{ tunic: '#5a4a3a', item: 'staff' }, { tunic: '#4a4034', item: 'sword' }],
  tomb: [{ tunic: '#3f5a70', item: 'staff' }, { tunic: '#4a6452', item: 'sword' }, { tunic: '#5a4a6a', item: 'staff' }, { tunic: '#365060', item: 'sword' }],
};
const ROOM_FOE_AT = [[0, 0], [28, -7], [16, 9], [46, 3], [-14, -9], [60, -8], [38, 13], [72, 8]];
// The lid of a find is up. The box bolted to the floor is the one still shut, with a second hole by the lock.
function roomCoffer(R, x, y, open, royal) {
  const rim = royal ? '#f6c66a' : '#c49050', oak = royal ? '#24516a' : '#895031', deep = royal ? '#112938' : '#48281c';
  R(x - 14, y - 2, 29, 3, 'rgba(0,0,0,.32)');
  R(x - 12, y - 12, 24, 12, '#211613'); R(x - 11, y - 11, 22, 9, oak);
  for (const j of [4, 7, 10]) { R(x - 11, y - j, 22, 1, deep); R(x - 9, y - j + 1, 5, 1, shade(oak, 1.26)); }
  R(x - 10, y - 10, 20, 1, rim);
  for (const dx of [-9, 6]) {
    R(x + dx, y - 10, 3, 10, '#413638'); R(x + dx, y - 9, 1, 8, '#887766');
    for (const j of [3, 8]) R(x + dx + 1, y - j, 1, 1, '#edd29a');
  }
  R(x - 2, y - 9, 4, 4, rim); R(x - 1, y - 8, 2, 2, deep);
  if (open) {
    R(x - 12, y - 22, 24, 11, deep); R(x - 11, y - 21, 22, 8, oak);
    R(x - 9, y - 19, 18, 6, deep); R(x - 11, y - 22, 22, 1, rim); R(x - 2, y - 23, 4, 3, rim);
    R(x - 11, y - 13, 22, 3, '#130f12'); R(x - 7, y - 12, 9, 2, royal ? '#b18334' : '#7f3124');
    R(x - 6, y - 12, 3, 1, '#efce81'); R(x + 4, y - 11, 4, 1, rim);
  } else {
    R(x - 12, y - 16, 24, 6, '#35231b'); R(x - 11, y - 16, 22, 4, oak); R(x - 10, y - 16, 20, 1, rim);
    for (const dx of [-9, 6]) { R(x + dx, y - 16, 3, 6, '#645554'); R(x + dx, y - 16, 2, 2, '#d8c7a8'); R(x + dx - 2, y - 1, 7, 2, '#544747'); }
    R(x + 3, y - 8, 2, 2, '#141117');
  }
}

function roomBales(R, x, y) {
  for (const [i, c] of ['#426276', '#9e3e28', '#b58241'].entries()) {
    const a = x - 8 + i, b = y - i * 4;
    R(a, b - 5, 16, 5, '#281c18'); R(a + 1, b - 4, 14, 3, c); R(a + 1, b - 4, 12, 1, shade(c, 1.4));
    for (const dx of [3, 11]) R(a + dx, b - 4, 1, 4, '#f2ce85');
  }
}

function roomOffering(R, x, y, gold) {
  const c = gold ? '#ebb34a' : '#c5c4bb', shine = gold ? '#ffe797' : '#f6f3dc';
  R(x - 5, y - 2, 10, 2, '#735537'); R(x - 3, y - 5, 6, 4, c);
  for (let i = 0; i < 5; i++) { R(x - 5 - i, y - 4 - i, 10 + 2 * i, 1, c); R(x - 3 - i, y - 4 - i, 3, 1, shine); }
  R(x - 8, y - 9, 16, 2, '#563420'); R(x - 9, y - 8, 18, 1, shine);
}

function roomAntlers(R, x, y) {
  for (const d of [-1, 1]) {
    landLimb(R, x, y - 1, x + d * 12, y - 8, 3, 2, '#bf925c');
    for (let i = 0; i < 3; i++) landLimb(R, x + d * (4 + i * 4), y - 3 - i * 2, x + d * (3 + i * 5), y - 10 - i * 3, 2, 1, '#f3deae');
  }
}

// The order here is the order of PLACE_FINDS. What is painted is what they found, not another throw for what they carry.
const ROOM_FINDS = {
  lair: ['pack', 'hunter', 'antlers', 'horn'], camp: ['stores', 'box', 'arms', 'salt'],
  ruin: ['bronze', 'silver', 'chest', 'rings', 'jar'], hold: ['plunder'], barrow: ['gold'],
};
function roomFind(E, V, D, people) {
  const { R, T } = E, [x, y] = D.find, what = ROOM_FINDS[V.kind]?.[V.detail] || 'box', gold = what === 'gold';
  if (V.kind === 'lair' || what === 'rings') roomBones(E, x - 21, y - 3, 30, 6, 8, 317);
  people.push([y, () => {
    if (what === 'pack' || what === 'salt' || what === 'stores') {
      saltSack(R, x - 6, y);
      if (what === 'stores') { coveCask(R, x + 7, y); roomBales(R, x - 17, y); }
      if (what === 'salt') { saltSack(R, x - 16, y - 1); saltSack(R, x - 12, y - 9); }
    } else if (what === 'antlers') roomAntlers(R, x, y);
    else if (what === 'horn') {
      for (let i = 0; i < 15; i++) { const h = 1 + (i >> 1); R(x - 8 + i, y - h - Math.round((i - 7) ** 2 / 9), 1, h, i % 5 === 3 ? '#8b9196' : '#edd598'); }
      R(x + 7, y - 14, 2, 9, '#dedbd1'); R(x + 7, y - 14, 1, 4, '#fffcdf');
    } else if (what === 'hunter' || what === 'arms' || what === 'plunder') {
      if (what === 'hunter') saltSack(R, x - 5, y);
      else roomBales(R, x, y);
      for (let j = 0; j < (what === 'plunder' ? 3 : 1); j++) {
        const a = x - 10 - j * 4;
        R(a, y - 24, 2, 24, '#aaa89f'); R(a, y - 18, 1, 17, '#eee2c2'); R(a - 2, y - 19, 6, 2, '#c18d4a'); R(a, y - 23, 2, 4, '#603721');
      }
    } else if (what === 'bronze' || what === 'jar') {
      roomJar(R, x - 5, y, -3, 1, what === 'bronze' ? '#538171' : '#a24f2c');
      if (what === 'bronze') roomOffering(R, x + 9, y, true);
    } else if (what === 'silver') roomOffering(R, x, y, false);
    else if (what === 'rings') { for (const u of [-5, 2]) { R(x + u, y - 6, 5, 5, '#f4bd51'); R(x + u + 1, y - 5, 3, 3, '#4f311b'); R(x + u + 1, y - 7, 2, 2, '#56b196'); } }
    else { roomCoffer(R, x, y, true, gold); if (gold) roomOffering(R, x - 22, y, true); if (what === 'chest') saltSack(R, x - 22, y); }
  }]);
  if (V.kind !== 'lair' || what === 'hunter') E.bare(() => {
    const silver = what === 'silver' || what === 'jar';
    for (const [a, b] of [[14, 1], [20, 0], [12, 4], [17, 5]]) {
      R(x + a, y + b, 4, 2, silver ? '#797575' : '#97642e'); R(x + a, y + b, 3, 1, silver ? '#e7e0ce' : '#ffd775');
    }
    roomGlint(R, T, [[x + 15, y + 1], [x + 18, y + 5]]);
  });
}

// Broken ground is part of the floor. The bands on the water follow the lip of each step.
function roomSink(E, x, y, what) {
  const { R, T } = E, wet = ['water', 'flood', 'cistern', 'holdReeds'].includes(what), stone = what === 'flood' || what === 'cistern';
  for (let j = 0; j < 4; j++) {
    const w = 38 - j * 3;
    landBlob(R, x, y - 2, w, 10 - j, ['#251c18', stone ? '#a89979' : '#785941', '#43372e', '#151419'][j]);
  }
  if (what === 'drop' || what === 'flood') {
    for (let i = 0; i < 4; i++) {
      R(x - 23 + i * 3, y - 9 + i * 2, 28, 2, shade('#555255', 1 - i * 0.18));
      R(x - 23 + i * 3, y - 9 + i * 2, 27, 1, shade('#89a29e', 1 - i * 0.18));
    }
  }
  if (wet) {
    const w = what === 'flood' ? 24 : 27, h = what === 'flood' ? 3 : 6, b = y + 4 - h;
    landBlob(R, x, b, w, h, '#21353c');
    for (let j = 0; j < 6; j++) R(x - 18 + j * 6 + Math.round(2 * Math.sin(T + j)), b + j % 3 - 1, j % 2 ? 4 : 6, 1, j % 2 ? '#56808a' : '#364f52');
    if (what === 'cistern') roomGlint(R, T, [[x + 8, b], [x - 11, b - 1]]);
    E.water(x - w, b - h, w * 2, h * 2, { round: true });
  } else if (what === 'caltrops') {
    for (let j = 0; j < 11; j++) {
      const a = x - 27 + j * 5;
      R(a, y - 10 + j % 3, 4, 15, '#4d3525'); R(a, y - 10 + j % 3, 2, 14, '#ad8952');
    }
    for (const b of [-6, 1]) R(x - 29, y + b, 57, 1, '#e4b75e');
  } else if (what === 'pit') {
    for (let i = -2; i <= 2; i++) { R(x + i * 9, y - 3, 3, 5, '#825128'); R(x + i * 9 + 1, y - 7, 1, 6, '#edc58b'); }
  } else {
    for (let i = 0; i < 6; i++) R(x - 15 + i * 6, y - 8 + Math.floor(T * 12 + i * 3) % 9, 1, 2, '#92bcc1');
  }
}

// Some dangers are on the ground, some stand across the path. They go with the answer to the question.
function roomDanger(E, what, x, y, people) {
  const { R, T } = E;
  const flat = f => E.bare(f), stand = f => people.push([y, f]);
  if (what === 'slab') flat(() => {
    for (const i of [-1, 1, 0]) {
      const a = x + i * 24, b = y - 11 + (i ? 0 : 3);
      R(a - 12, y - 12, 24, 17, '#191617'); R(a - 11, b, 22, 12, i ? '#857864' : '#625649');
      R(a - 11, b, 22, 1, '#b09f7e'); R(a - 11, b + 11, 22, 1, '#473b33'); R(a - 9, b + 2, 6, 1, '#97856c');
    }
    for (const d of [-1, 1]) for (let j = 0; j < 5; j++) R(x + d * (4 - j), y - 2 - j, 1, 2, '#312825');
    roomGlint(R, T, [[x - 8, y + 3], [x + 9, y - 9]]);
  });
  else if (what === 'caltrops') flat(() => {
    roomSink(E, x + 33, y - 6, what);
    for (let i = 0; i < 13; i++) {
      const a = x - 64 + (i * 21) % 59, b = y - 7 + (i * 7) % 17;
      R(a - 4, b, 9, 1, '#30281e'); R(a + 3, b - 2, 4, 2, i % 2 ? '#ac752a' : '#84743c');
      for (const d of [-1, 1]) landLimb(R, a - 3 * d, b, a + 2 * d, b - 4, 2, 1, '#343137');
      R(a, b - 5, 1, 4, '#d4d5cb'); R(a + 1, b - 3, 1, 1, '#fffade');
    }
  });
  else if (what === 'dogs') {
    stand(() => {
      R(x - 2, y - 14, 5, 14, '#54311c'); R(x - 1, y - 14, 2, 14, '#c68844');
      for (const d of [-1, 1]) for (let k = 0; k < 13; k++) {
        const b = y - 10 + Math.round(Math.sin(k / 4) * 5);
        R(x + d * k * 2, b, 3, 2, '#3b3735'); R(x + d * k * 2, b, 2, 1, '#c6c0a4');
      }
    });
    for (const d of [-1, 1]) people.push([y + 1, () => E.animal('dog', x + d * 30, y + 1, -1, { wag: true, low: d + 1 })]);
  } else if (what === 'thorn' || what === 'holdReeds') {
    const reeds = what === 'holdReeds';
    if (reeds) flat(() => roomSink(E, x, y, what));
    stand(() => {
      for (let j = 0; j < 20; j++) {
        if (reeds && j > 4 && j < 15) continue;
        const a = x - 47 + j * 5, b = y - 19 - j * 13 % 21, d = j % 2 ? 1 : -1;
        const end = a + (reeds ? Math.round(Math.sin(T * 1.7 + j) * 3) : d * 12);
        landLimb(R, a, y, end, b, reeds ? 2 : 3, 1, reeds ? '#87884c' : '#402517');
        if (reeds) R(end - 1, b - 4, 2, 7, '#b67739');
        else {
          landLimb(R, a + d * 4, y - 11, a - d * 5, b + 2, 2, 1, '#674329');
          for (let k = 1; k < 4; k++) R(a + k * d * 3, y + Math.round((b - y) * k / 4) - 3, 1, 4, '#bd995f');
        }
      }
    });
  } else if (what === 'prop') stand(() => {
    for (let i = -2; i <= 2; i++) {
      const b = y - 53 + i, a = x + i * 16;
      R(a - 8, b - 12, 16, 12, '#332c27'); R(a - 8, b - 12, 15, 9, i % 2 ? '#696054' : '#564b43'); R(a - 8, b - 12, 15, 1, '#897c68');
      R(a - 6, b - 8, 3, 1, '#453a32');
    }
    landLimb(R, x - 6, y - 2, x + 3, y - 46, 8, 6, '#6d452d', '#36241e', '#96704a');
    landLimb(R, x, y - 31, x - 16, y - 48, 3, 3, '#704b2c');
    landLimb(R, x - 38, y - 51, x + 37, y - 47, 7, 8, '#785239', '#38251e', '#b68b57');
    for (let i = 0; i < 4; i++) R(x - 6 + i, y - 13 - i * 2, 6 - i, 2, '#2c211d');
    for (let i = 0; i < 5; i++) R(x + 12 + i * 2, y - 44 + Math.floor(T * 10 + i * 8) % 41, 1, 1, '#bca784');
  });
  else if (what === 'squeeze') stand(() => {
    R(x - 13, y - 51, 26, 51, '#130f11');
    for (const d of [-1, 1]) for (let j = 0; j < 48; j++) {
      const a = Math.round(3 * Math.sin(j * .13)) + d * (4 + Math.floor(j / 20)), w = 30 - (j >> 2) - (j % 9 >> 1);
      R(x + a - (d < 0 ? w : 0), y - j, w, 1, ROOM_ROCK[2 + (j >> 4)]);
      const b = x + a + d * (7 + Math.round(2 * Math.cos(j / 5)));
      R(b - (d < 0 ? 6 : 0), y - j, 6, 1, j % 17 ? '#433a32' : '#312924');
      R(x + a, y - j, 2, 1, d > 0 ? '#927966' : '#231e1c');
      if (j % 13 < 3) R(x + a + d * 4, y - j, 2, 1, '#695847');
    }
    for (let j = 0; j < 5; j++) {
      const b = y - 46 - j * 2; R(x - 24 + j, b, 48 - j * 2, 2, ROOM_ROCK[2 + (j >> 1)]); R(x - 18, b, 11 + j, 1, '#746555');
    }
  });
  else if (what === 'badair') stand(() => {
    for (const a of [x - 22, x + 22]) {
      R(a - 1, y - 22, 3, 22, '#8c5b31'); R(a - 2, y - 25, 5, 7, '#463932'); R(a - 2, y - 20, 5, 1, '#bd9562');
      const h = 4 + Math.round(2 * Math.sin(T * 7 + a));
      R(a - 2, y - 25 - h, 5, h, '#24729c'); R(a, y - 27 - h, 2, h + 2, '#73c8dc'); R(a - 1, y - 27, 2, 2, '#efffff');
      E.heat(a - 3, y - 33, 6, 8, .45);
    }
    for (let i = 0; i < 6; i++) landBlob(R, x - 34 + i * 14 + Math.round(5 * Math.sin(T + i)), y - 4 - i % 3 * 3, 19, 4, 'rgba(126,172,181,.14)');
  });
  else if (what === 'barrowKings') flat(() => {
    // The three guttering torches catch the joints of the flags as the men look up at the kings.
    TOMB_TORCHES.forEach((tx, i) => {
      const light = tombGutter(T, i);
      for (let j = 0; j < 4; j++) {
        const w = Math.round((18 - j * 3) * (.55 + light * .45));
        R(tx - w, 154 + j * 8, w * 2, 1, 'rgba(255,178,88,' + ((.24 + .31 * light) / (1 + j)).toFixed(2) + ')');
      }
    });
  });
  else if (what === 'barrowShaft') flat(() => {
    for (let i = 0; i < 65; i++) {
      const a = Math.round(16 * Math.cos(i / 4) + i * .35), b = Math.round(4 * Math.sin(i / 4) - i / 10);
      R(x + a, y + b, 4, 3, '#60422a'); R(x + a, y + b, 3, 1, i % 3 ? '#cea56d' : '#9c6c42');
    }
    landLimb(R, x + 16, y - 2, x + 36, y + 3, 2, 1, '#c7995d');
  });
  else flat(() => roomSink(E, x, y, what));
}

// Only their heads are above the fur. They have the ears, eyes and noses of their kind on the sand.
function roomNest(E, x, y, kind) {
  const { R, T } = E, rows = BEAST_HEAD[kind].shut, pal = beastPal(kind);
  landBlob(R, x, y - 4, 34, 8, '#462c22');
  for (const i of [-1, 0, 1]) {
    const a = x + i * 18, b = y - 6 - (Math.sin(T * 2 + i * 3) > .6 ? 2 : 0);
    rows.forEach((row, j) => {
      for (let k = 0; k < row.length; k++) {
        const ink = BEAST_KEY[row.charCodeAt(k)];
        if (ink) R(a + (i < 0 ? k - 6 : 6 - k), b - rows.length + j, 1, 1, pal[ink]);
      }
    });
  }
  for (let i = -30; i < 31; i += 2) { R(x + i, y - 7 + i % 3, 3, 6, '#936444'); R(x + i, y - 7 + i % 3, 2, 2, '#e1b27b'); }
}

// Food and the light to eat by. The flame is low beneath the bowl, the steam leans as it rises.
function roomKettle(E, x, y) {
  const { R, T } = E;
  landCampfire(E, x, y);
  for (const d of [-1, 1]) landLimb(R, x + d * 12, y, x - d * 3, y - 25, 2, 2, '#996540');
  R(x, y - 23, 1, 8, '#9d8d77'); R(x - 6, y - 16, 13, 6, '#19191c'); R(x - 4, y - 12, 9, 4, '#272329');
  R(x - 5, y - 14, 3, 4, '#744d39'); R(x - 6, y - 16, 13, 1, '#b89f7c'); R(x - 4, y - 15, 9, 1, '#d17d38');
  for (let i = 0; i < 4; i++) {
    const k = Math.floor(T * 8 + i * 6) % 24;
    R(x + Math.round(3 * Math.sin(k * .4 + T)) + (k >> 2), y - 17 - k, 3 + (k >> 3), 2, 'rgba(240,224,195,' + ((24 - k) / 96).toFixed(2) + ')');
  }
}

function roomChoice(E, V, x, y, people) {
  const { R, T } = E, id = V.detail, beast = PLACE_BEAST[V.tier - 1][0];
  const at = (dy, f) => people.push([y + dy, f]);
  const folk = (dx, dy, d, o) => at(dy, () => E.P(x + dx, y + dy, d, { tunic: '#927448', hair: '#3c241b', staff: 1, ...o }));
  const sit = (dx, o) => at(0, () => landSitter(R, x + dx, y, -1, { tunic: '#835341', hair: '#382118', staff: 1, ...o }));
  const animal = (kind, dx, dy, o) => at(dy, () => E.animal(kind, x + dx, y + dy, -1, o));
  const lamp = a => at(1, () => { roomOffering(R, a, y + 1, true); E.flame(a + 4, y - 7, 3); E.fire(a + 4, y - 8, 17); });
  switch (id) {
    case 'young': at(0, () => roomNest(E, x, y, beast)); break;
    case 'outcast': animal(beast, 0, 0, { low: 7, seed: 7 }); break;
    case 'dog': animal('dog', -12, 2, { low: 2 }); at(-2, () => landLier(R, x + 14, y - 2, 1, { tunic: '#86705b', shut: true })); break;
    case 'herdboy': sit(0, { tunic: '#aca173', face: 'up', thin: true }); break;
    case 'hunter': case 'wounded': case 'trapped':
      at(0, () => landLier(R, x, y, 1, { staff: 1, tunic: id === 'wounded' ? '#773228' : '#8b7957', shut: Math.sin(T) > .6 }));
      if (id === 'trapped') at(2, () => { R(x + 9, y - 11, 46, 13, '#423833'); R(x + 9, y - 11, 43, 10, '#988569'); R(x + 9, y - 11, 43, 2, '#cab998'); });
      else at(-2, () => roomJar(R, x - 30, y - 2, -2, 1, '#99512d'));
      break;
    case 'kill': case 'bones': case 'legionary':
      roomBones(E, x - 29, y - 6, 46, 10, id === 'kill' ? 4 : 13, 11);
      if (id === 'kill') E.bare(() => landBlob(R, x, y - 4, 14, 3, '#61281c'));
      if (id === 'legionary') E.bare(() => { R(x - 19, y - 1, 28, 2, '#7b7974'); R(x - 19, y - 1, 21, 1, '#d2ccb7'); R(x + 3, y - 3, 2, 6, '#b37837'); });
      break;
    case 'pit': case 'cistern': case 'water': E.bare(() => roomSink(E, x, y, id)); break;
    case 'spoor': E.bare(() => {
      for (let i = 0; i < 7; i++) {
        const a = x - 44 + i * 13, b = y - (i % 2) * 6;
        R(a, b, 4, 3, '#392c23'); for (let j = 0; j < 3; j++) R(a + 4 + j % 2, b - 2 + j * 2, 2, 1, '#241d18');
      }
    }); break;
    case 'watchfire': case 'cook': case 'squatters':
      at(0, () => roomKettle(E, x, y));
      if (id === 'cook') folk(20, 1, -1, { long: true, hair: '#bbb2a5', item: 'ladle', face: 'down' });
      else if (id === 'squatters') { folk(-26, 1, -1, { item: 'staff' }); sit(24, { long: true }); animal('goat', 54, -4, { graze: true }); }
      else { folk(26, 0, -1, { item: 'sword' }); sit(-25, { turn: true }); }
      break;
    case 'smoke': at(0, () => { landCampfire(E, x, y); for (let i = 0; i < 12; i++) { const k = Math.floor(T * 17 + i * 5) % 60; landBlob(R, x + (k >> 2), y - 13 - k, 3 + (k >> 3), 4, 'rgba(205,199,184,.14)'); } }); break;
    case 'hostage': at(-2, () => campWheel(R, x, y - 18, 16, false, 0)); sit(0, { face: 'down' }); break;
    case 'sleeper': case 'holdCellar': sit(0, { shut: id === 'sleeper', face: 'down', thin: true }); if (id === 'holdCellar') lamp(x - 26); break;
    case 'turncoat': case 'soldier': folk(0, 0, -1, { item: id === 'soldier' ? 'sword' : 'bag', cloak: '#643227', stripe: '#dbaf6e' }); break;
    case 'horses': animal('horse', -19, 2, { graze: true }); animal('horse', 25, -4, { wag: true }); break;
    case 'wine': case 'vintage': at(0, () => {
      for (const d of [-1, 0, 1]) if (id === 'vintage') roomJar(R, x + d * 14, y, d * 2, 1, '#994f34'); else coveCask(R, x - 6 + d * 14, y);
    }); break;
    case 'pen': case 'holdPen':
      for (let i = -2; i <= 2; i++) folk(i * 15, -4, i % 2 ? -1 : 1, { long: i % 2 !== 0, tunic: ['#68644e', '#a47854', '#684735'][Math.abs(i)] });
      at(0, () => {
        for (let i = -4; i <= 4; i++) { R(x + i * 11, y - 23, 3, 23, '#69462c'); R(x + i * 11, y - 23, 1, 22, '#c09250'); }
        for (let i = 0; i < 6; i++) R(x - 44, y - 3 - i * 3, 92, 2, i % 2 ? '#966237' : '#bf8846');
      }); break;
    case 'tallies': folk(0, 0, -1, { item: 'scroll', face: 'down' }); break;
    case 'ring':
      for (const d of [-1, 1]) at(d, () => landSpar(E, x + 14 * d, y + d, -d, { tunic: d < 0 ? '#774132' : '#40524b', staff: 1 }, d < 0 ? 1 : 0));
      break;
    case 'diggers':
      for (let i = -1; i <= 1; i++) folk(i * 23, Math.abs(i) * 3, i > 0 ? -1 : 1, { face: 'down', ...landSpade(Math.sin(T * 3 + i * 2) > 0) });
      lamp(x - 37); break;
    case 'chest': at(0, () => roomCoffer(R, x, y, false, false)); break;
    case 'mosaic': E.bare(() => {
      for (let i = -5; i <= 5; i++) for (let j = -2; j <= 2; j++) R(x + i * 6, y + j * 3, 5, 2, ['#a7492e', '#d1b37b', '#497570'][Math.abs(i + j) % 3]);
    }); break;
    case 'altar': case 'laverna': case 'idol':
      at(0, () => { R(x - 13, y - 12, 26, 12, '#695a4a'); R(x - 15, y - 15, 30, 4, '#bda785'); roomOffering(R, x, y - 15, id !== 'idol'); });
      if (id === 'altar') at(1, () => roomAntlers(R, x, y + 1)); else lamp(x + 24);
      break;
    case 'door': at(0, () => {
      R(x - 21, y - 51, 42, 51, '#3c342b'); R(x - 17, y - 46, 34, 46, '#1f1411');
      for (let i = -3; i <= 2; i++) R(x + i * 5, y - 44, 4, 44, '#623c25');
      for (const b of [-39, -23, -7]) R(x - 16, y + b, 32, 3, '#92643d');
      landBlob(R, x, y - 22, 6, 6, '#9b9892');
      for (const d of [-1, 1]) landLimb(R, x + d * 3, y - 25, x - d * 3, y - 19, 1, 1, '#3b3a3e');
    }); break;
    // The keeper and the boy at the pens are in the rooms themselves. A sound turns the heads of the party.
    case 'lamp': lamp(x); break;
  }
}

// At the fire some sit up to eat, and those further from it stretch out. The cup goes with the hand.
function roomMeal(R, x, y, d, look, fire, T) {
  if (Math.abs(x - fire) > 40) return landLier(R, x, y, d, look);
  const sip = Math.sin(T * 1.4 + x) > .74;
  landSitter(R, x, y, d, { ...look, face: sip ? 'up' : 'down', on(P, A, arm) {
    const a = sip ? 5 : 8, b = sip ? -20 : -10;
    arm(a, b); P(a + 1, b - 2, 4, 4, '#955531'); P(a, b - 2, 6, 1, '#f1c176'); A(a + 2, b - 1, 1, 2, '#d9924b');
  } });
}

function roomFighter(E, set, x, y, i, chief) {
  const look = chief ? { tunic: set === 'tomb' ? '#3a5a7a' : '#7a2a20', item: 'sword', hair: '#1c1310' } : ROOM_MEN[set][i % ROOM_MEN[set].length];
  const bright = set === 'tomb' ? '#e9bd53' : '#cf9a51';
  E.P(x, y, -1, { staff: 1, skin: TOWN_SKINS[i % 4], hair: i % 2 ? '#2a1c14' : '#5a3a22', ...look,
    cloak: chief ? '#59201a' : i % 2 ? '#373a35' : null, stripe: chief ? bright : null,
    on(P, A) {
      if (chief) {
        P(-4, -36, 8, 2, bright); A(-3, -36, 5, 1, '#ffdf87'); P(-3, -38, 1, 2, bright); P(2, -38, 1, 2, bright);
        P(-5, -28, 9, 2, '#813828'); A(-3, -28, 2, 2, '#ffd478');
        shieldOn(P, A, set === 'tomb' ? '#255577' : '#812d23');
      } else if (look.item === 'staff') {
        P(5, -41, 1, 6, '#b6aba0'); P(4, -39, 3, 3, '#858486'); A(4, -39, 1, 3, '#f0e9d6');
      } else if (i % 3) shieldOn(P, A, look.tunic);
    } });
}

// The beasts are wider than a man. Leave a head's breadth between the two ranks of a pack.
const ROOM_PACK_AT = [[-4, 8], [26, -12], [45, 7], [68, -11], [-16, -13]];

// Each question goes away when answered. A find has already been gathered by the time the room is seen.
function roomThings(E, V, D, people) {
  const { R, T } = E, [fx, fy] = D.stand;
  const row = V.set !== 'tomb' && V.foes.length > 1 && V.foes.length <= ROOM_PACK_AT.length && V.foes.every(f => BEAST_ART[f]) ? ROOM_PACK_AT : ROOM_FOE_AT;
  V.foes.slice(0, ROOM_FOE_AT.length).forEach((what, i) => {
    const x = fx + row[i][0], y = fy + row[i][1], lead = i === 0 && V.node === 'heart';
    people.push([y, () => {
      if (V.key === 'room_tomb_2' && (what === 'man' || what === 'lion')) tombDoorGuard(E, x, y, i, what);
      else if (what === 'man' || what === 'chief') roomFighter(E, V.set, x, y, i, what === 'chief');
      else {
        const watch = Math.sin(T * 2.2 + i * 1.9);
        E.animal(what, x, y, -1, { seed: i + 1, big: lead, low: !lead && watch > .6 ? 4 : 0, up: lead && watch < -.83 });
      }
    }]);
  });
  if (V.live && V.node === 'rest') {
    const [x, y] = D.fire;
    people.push([y, () => roomKettle(E, x, y)], [y - 7, () => { saltSack(R, x - 28, y - 7); coveCask(R, x - 19, y - 7); }]);
  }
  if (V.node === 'find') roomFind(E, V, D, people);
  if (V.phase === 'ask' && V.detail) {
    if (V.node === 'hazard') roomDanger(E, V.detail, fx - 42, fy, people);
    else roomChoice(E, V, fx - 42, fy, people);
  }
}

// ---------- a den of beasts: the hillside it opens in, three places inside it, and where they sleep ----------
const roomGrass = E => ['#7a9a4c', '#829448', '#8a824a', '#767a5a'][E.season];
// Open ground from y down, in the colour of the season: its far edge ragged with what grows along it, the lie of
// it lighter and darker, what grows in it, and the air over it (landAir: the shadows of clouds, and deeper toward
// you). o: flowers (false for none), air (false where the place lays more ground over this, and says the air itself).
function roomTurf(E, y, seed, o) {
  o = o || {};
  const { R, T } = E, SE = E.season, g = roomGrass(E), gd = shade(g, 0.8), gl = shade(g, 1.14), gust = E.wx.gust || 0, H = (a, b) => wildHash(a, b, seed);
  E.bare(() => {                                   // (what grows in it is walked through)
    R(0, y, 590, 190 - y, g); landFringe(E, y, gd, 4, true);
    for (let i = 0; i < 9; i++) landBlob(R, 30 + Math.round(H(i, 5) * 530), y + 8 + Math.round(H(i, 6) * (176 - y)), 34 + (i % 3) * 16, 3 + (i % 2), i % 2 ? 'rgba(255,250,200,.07)' : 'rgba(20,40,10,.08)');
    for (let i = 0; i < 60; i++) R(Math.floor(H(i, 3) * 586), y + 4 + Math.floor(H(i, 4) * (184 - y)), 3, 1, i % 3 ? gd : gl);
    for (let i = 0; i < 70; i++) { const gx = Math.floor(H(i, 1) * 586), gy = y + 6 + Math.floor(H(i, 2) * (182 - y)), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, gd); R(gx + 2 + sw, gy - 5, 1, 6, gl); }
    if (o.flowers !== false && SE < 2) for (let i = 0; i < 54; i++) { if (H(i >> 2, 7) < 0.4) continue; R(Math.round(H(i >> 2, 8) * 540 + H(i, 9) * 40), y + 5 + Math.round(H(i >> 2, 10) * (170 - y) + H(i, 11) * 8), 1, 1, SE === 0 ? (i % 3 ? '#f4f0e0' : '#f2e08a') : (i % 4 === 0 ? '#c8342a' : i % 4 === 1 ? '#f2e08a' : '#e8e2f0')); }
  });
  if (o.air !== false) landAir(E, y, { far: 0 });
}
// The wall of a cave as it is painted, a run of one colour at a time, worked out once for each cave: how far the
// rock stands out at each dot (ribs of it that lean as they come down, beds lying across them, each a little proud
// of the next or behind it), and so how it takes a light from one side; and over it the roof, hanging in folds,
// each nearer to you and darker than the last, with teeth along its edge. roof(x): how far down the wall begins.
// What comes back is x, y, how long and which colour for every run: 0 to 6 the rock from dark to light, 7 to 10
// the folds of the roof.
const roomRocks = new Map();
function roomRock(roof, seed, sun) {
  const id = seed + '|' + sun; let runs = roomRocks.get(id); if (runs) return runs;
  const W = 295, out = new Float32Array(W * 154), bedOf = new Uint8Array(230), bedT = new Float32Array(230), rf = new Int16Array(W), dip = (wildHash(1, 33, seed) - 0.5) * 0.12;
  for (let y = 0, b = 0; y < 230; b++) { const t = 11 + Math.floor(wildHash(b, 31, seed) * 17); for (let q = 0; q < t && y < 230; q++, y++) { bedOf[y] = b; bedT[y] = q / t; } }
  for (let i = 0; i < W; i++) rf[i] = roof(i * 2);
  for (let j = 0; j < 154; j++) for (let i = 0; i < W; i++) { const x = i * 2, yb = clamp(Math.round(j + 40 + (x - 295) * dip + (roomWave(x, 0, 64, 1, seed + 3) - 0.5) * 15), 0, 229);
    out[j * W + i] = roomWave(x + (j - 90) * 0.2, j, 74, 120, seed + 1) + roomWave(x, j, 32, 46, seed + 2) * 0.5 + roomWave(x, j, 11, 17, seed + 5) * 0.14 + (roomWave(x, bedOf[yb] * 7, 84, 1, seed + 6) - 0.5) * 0.3 + Math.sin(bedT[yb] * Math.PI) * 0.05; }
  const fold = (i, k) => Math.max([3, 7, 12][k], rf[i] * [0.1, 0.27, 0.5][k]) + (roomWave(i * 2, k, 60, 1, seed + 8) - 0.5) * (4 + k * 4) - (wildHash(i >> 1, k, seed + 7) > 0.78 ? 2 + Math.floor(wildHash(i >> 1, k + 10, seed + 7) * (4 + k * 2)) : 0);
  runs = [];
  for (let j = 0; j < 152; j++) { let at = 0, was = -1;
    for (let i = 0; i <= W; i++) { let t = -1;
      if (i < W) { const d = j - rf[i];
        if (d < 0) t = -d >= fold(i, 2) ? 10 : -d >= fold(i, 1) ? 9 : -d >= fold(i, 0) ? 8 : 7;
        else { const a = out[j * W + Math.min(W - 1, i + 1)] - out[j * W + Math.max(0, i - 1)], b = out[(j + 1) * W + i] - out[Math.max(0, j - 1) * W + i];
          let lum = 0.45 + sun * a * 2.7 + b * 1.9 + (out[j * W + i] - 0.9) * 0.3; if (d < 12) lum -= (1 - d / 12) * 0.3; if (j > 136) lum -= (j - 136) / 16 * 0.14;
          t = lum < 0.14 ? 0 : lum < 0.28 ? 1 : lum < 0.42 ? 2 : lum < 0.56 ? 3 : lum < 0.7 ? 4 : lum < 0.84 ? 5 : 6; } }
      if (t !== was) { if (was >= 0) runs.push(at * 2, j, (i - at) * 2, was); at = i; was = t; } } }
  roomRocks.set(id, runs);
  return runs;
}
// The back of a cave: its rock from the roof down to the floor, cracked, with what hangs from the roof and what has
// grown up to meet it. None of it moves, and it is kept as a picture (landKept). o: tint (a colour, and how much of
// it: the rock of this cave is a little toward it), drip (how much of what hangs is wet at its tip), more (what else
// of the cave never moves, painted into the same picture: it is given the brush and the rock's colours).
function roomCaveBack(E, roof, seed, o) {
  o = o || {};
  const pal = ROOM_ROCK.concat(ROOM_ROOF).map(c => (o.tint ? mixHex(c, o.tint[0], o.tint[1]) : c)), H = (a, b) => wildHash(a, b, seed);
  landKept(E, 'cave|' + seed, 0, 152, R => {
    const runs = roomRock(roof, seed, 1);
    for (let q = 0; q < runs.length; q += 4) R(runs[q], runs[q + 1], runs[q + 2], 1, pal[runs[q + 3]]);
    for (let q = 0; q < 28; q++) { const x = 6 + Math.floor(H(q, 41) * 578), t = roof(x), y0 = t + 8 + Math.floor(H(q, 42) * Math.max(1, 122 - t)), len = 7 + Math.floor(H(q, 43) * H(q, 44) * 40); let dx = 0;      // cracks, each with the light on its far lip
      for (let k = 0; k < len && y0 + k < 147; k++) { if (k % 4 === 3) dx += H(q, 50 + k) > 0.5 ? 1 : -1; R(x + dx, y0 + k, 1, 1, pal[0]); if (k % 5 < 3) R(x + dx + 1, y0 + k, 1, 1, pal[5]); } }
    for (let q = 0; q < 70; q++) { const x = Math.floor(H(q, 15) * 586), y = Math.floor(30 + H(q, 16) * 116); if (y > roof(x) + 8) R(x, y, 2 + (q % 2), 1, q % 3 ? pal[1] : pal[6]); }
    for (let q = 0; q < 3; q++) { const x0 = 40 + Math.floor(H(q, 60) * 480), sl = (H(q, 61) - 0.5) * 1.6, n = 40 + Math.floor(H(q, 62) * 60); for (let k = 0; k < n; k++) { const x = x0 + k, y = Math.round(roof(x0) + 30 + H(q, 63) * 50 + k * sl + Math.sin(k * 0.3 + q) * 1.5); if (x < 588 && y > roof(x) + 10 && y < 142 && H(k >> 2, 64 + q) > 0.3) R(x, y, 1, 1, pal[6]); } }      // a vein of something paler, crossing the beds
    for (let q = 0; q < 34; q++) { const x = 4 + Math.floor(H(q, 17) * 582), t = roof(x), len = Math.max(4, Math.round((5 + H(q, 18) * H(q, 28) * 30) * clamp((150 - t) / 90, 0.4, 1)));      // what hangs from the roof
      for (let k = 0; k < len; k++) { const w = Math.max(1, Math.round((len - k) / 3.4)), xa = x - (w >> 1), yy = t - 2 + k; R(xa + w, yy, 1, 1, pal[1]); R(xa, yy, w, 1, pal[3]); if (w > 1) R(xa, yy, Math.max(1, w >> 1), 1, pal[5]); }
      if (o.drip && H(q, 19) < o.drip) R(x, t - 2 + len, 1, 1, '#b8ccd6'); }
    for (let q = 0; q < 12; q++) { const x = 10 + Math.floor(H(q, 20) * 570), len = 4 + Math.floor(H(q, 21) * H(q, 22) * 18);      // and what has grown up to meet it
      for (let k = 0; k < len; k++) { const w = Math.max(1, Math.round((k + 1) / 2.6)), xa = x - (w >> 1), yy = 151 - len + k; R(xa + w, yy, 1, 1, pal[1]); R(xa, yy, w, 1, pal[3]); R(xa, yy, Math.max(1, w >> 1), 1, k === 0 ? pal[6] : pal[5]); } }
    if (o.more) o.more(R, pal);
  });
  return pal;
}
// A pillar where roof and floor have grown together, or one of flowstone: at x from y0 down to y1, w across at its
// waist and wider at its head and its foot; round, with the light down one side of it, and ringed as it grew.
function roomPillar(R, x, y0, y1, w, pal, sun, seed) {
  for (let y = y0; y < y1; y++) { const u = (y - y0) / (y1 - y0), hw = Math.max(2, Math.round(w / 2 * (1 + Math.pow(Math.abs(u - 0.52) * 2, 2.2) * 1.3) + (wildHash(y >> 2, 1, seed) - 0.5) * 1.6)), xa = x - hw, ring = wildHash(y, 2, seed) > 0.8, lit = Math.max(1, Math.round(hw * 0.5)), dk = Math.max(1, Math.round(hw * 0.55));
    R(xa, y, hw * 2, 1, pal[ring ? 4 : 3]);
    R(sun > 0 ? xa + 1 : xa + hw * 2 - lit - 1, y, lit, 1, pal[ring ? 6 : 5]); R(sun > 0 ? xa : xa + hw * 2 - 1, y, 1, 1, pal[4]);
    R(sun > 0 ? xa + hw * 2 - dk : xa, y, dk, 1, pal[2]); R(sun > 0 ? xa + hw * 2 - 1 : xa, y, 1, 1, pal[1]); }
}
// A pillar of flowstone, which the water made: a curtain of it at the roof, a mound in steps at the floor, and
// between them a stem that swells and thins, run down by the water still.
function roomFlow(R, x, y0, y1, w, pal, seed) {
  const n = y1 - y0;
  for (let y = y0; y < y1; y++) { const u = (y - y0) / n, foot = Math.max(0, (u - 0.72) / 0.28), hw = Math.max(2, Math.round(w / 2 * (1 + Math.pow(1 - u, 3) * 1.5 + Math.pow(u, 5) * 0.4 + Math.pow(foot, 1.6) * 2.4) + Math.sin(u * 19 + seed) * 1.4 + (wildHash(y >> 2, 1, seed) - 0.5) * 1.8)), xa = x - hw + Math.round(Math.sin(u * 5 + seed) * 1.5 - foot * 3), lit = Math.max(1, Math.round(hw * 0.45)), dk = Math.max(1, Math.round(hw * 0.6)), edge = foot > 0.15 && wildHash(y, 3, seed) > 0.7;
    R(xa, y, hw * 2, 1, pal[edge ? 5 : 3]); R(xa + 1, y, lit, 1, pal[edge ? 6 : 4]); R(xa, y, 1, 1, pal[5]); R(xa + hw * 2 - dk, y, dk, 1, pal[edge ? 3 : 2]); R(xa + hw * 2 - 1, y, 1, 1, pal[1]);
    if (u < 0.8) { R(xa + 2 + Math.round((Math.sin(y * 0.21 + seed) + 1) * hw * 0.3), y, 1, 1, pal[6]); R(xa + hw + Math.round(Math.sin(y * 0.17 + seed * 2) * hw * 0.3), y, 1, 1, pal[1]); } }
}
// The floor of a cave: dark where the wall comes down to it and again toward you, low steps of rock across it, worn
// pale where feet go, and its grit and loose stone. pal: its colours from dark to light.
function roomCaveFloor(E, seed, pal) {
  const P = pal || ROOM_FLOOR, H = (a, b) => wildHash(a, b, seed);
  E.bare(() => landKept(E, 'cavefloor|' + seed + '|' + P[3], 150, 40, R => {      // (the loose stone of it is stepped over; and it is painted once and kept, as the wall over it is)
    R(0, 150, 590, 40, P[3]);
    for (let x = 0; x < 590; x += 3) { const k = H(x, 1) > 0.5 ? 1 : 0; R(x, 150, 3, 2 + k, P[1]); R(x, 152 + k, 3, 2 + (H(x, 6) > 0.4 ? 1 : 0), P[2]); R(x, 182 + Math.round(H(x, 7) * 3), 3, 8, P[2]); }
    for (let s = 0; s < 3; s++) { const y0 = 159 + s * 9 + Math.round(H(s, 8) * 3); for (let x = 0; x < 590; x += 2) { if (H(x >> 4, 9 + s) < 0.3) continue; const yy = y0 + Math.round((roomWave(x, s, 60, 1, seed + 4) - 0.5) * 6); R(x, yy, 2, 1, P[4]); R(x, yy + 1, 2, 1, P[2]); } }
    for (let i = 0; i < 6; i++) landBlob(R, 60 + Math.round(H(i, 10) * 470), 161 + Math.round(H(i, 11) * 20), 40 + (i % 3) * 18, 3 + (i % 2), 'rgba(200,180,140,.07)');
    for (let q = 0; q < 110; q++) R(Math.floor(H(q, 2) * 586), 154 + Math.floor(H(q, 3) * 34), 2 + (q % 4) * 2, 1, q % 3 ? P[2] : P[4]);
    for (let q = 0; q < 16; q++) { const x = Math.floor(H(q, 4) * 578), y = 156 + Math.floor(H(q, 5) * 30), w = 4 + (q % 3) * 2; R(x + 2, y + 2, w + 1, 1, 'rgba(0,0,0,.28)'); R(x, y, w, 2, P[3]); R(x, y - 1, w - 1, 1, P[5]); R(x, y, w - 1, 1, P[4]); R(x + w - 1, y, 1, 2, P[1]); }
  }));
}
// Bones lying about, n of them, in a box: they lie on the ground, and are walked over.
function roomBones(E, x0, y0, w, h, n, seed) {
  const R = E.R, bone = '#e6dcc4', bd = '#b8ad92';
  E.bare(() => { for (let q = 0; q < n; q++) { const x = x0 + Math.floor(wildHash(q, 1, seed) * w), y = y0 + Math.floor(wildHash(q, 2, seed) * h); if (q % 5 === 4) { R(x + 1, y + 2, 6, 1, 'rgba(0,0,0,.25)'); R(x, y - 3, 6, 5, bone); R(x + 1, y - 2, 1, 2, '#1c1410'); R(x + 4, y - 2, 1, 2, '#1c1410'); R(x + 1, y + 2, 4, 1, bd); } else if (q % 5 === 3) { for (let r = 0; r < 4; r++) { R(x + r * 3, y - 5, 1, 5, bone); R(x + r * 3, y - 6, 2, 1, bone); } R(x - 1, y, 13, 1, bd); } else { R(x + 1, y + 1, 7 + (q % 3), 1, 'rgba(0,0,0,.22)'); R(x, y, 7 + (q % 3), 1, bone); R(x - 1, y - 1, 2, 3, bone); R(x + 6 + (q % 3), y - 1, 2, 3, bd); } } });
}
// The den is in an outcrop above the fold. Firs stand on the far slope in the mist and on the near one in the sun.
function denRise(R, SE, sun, snow, grass) {
  const pine = SE === 3 ? ['#253a37', '#354f42', '#52694b'] : ['#1f4033', '#315838', '#537635'];
  const far = pine.map(c => mixHex(c, '#9fb4b0', 0.45)), pale = c => snow ? mixHex(c, '#eef3f9', 0.78) : c;
  const dark = pale(shade(grass, 0.72)), green = pale(grass), light = pale(shade(grass, 1.14));
  for (let x = 0; x < 260; x += 4) {
    const h = 120 + Math.round(4 * Math.sin(x / 41) - x * 0.04);
    R(x, h, 4, 150 - h, pale(mixHex(grass, '#829a91', 0.65)));
  }
  for (let i = 0; i < 17; i++) {
    const x = 3 + i * 14 + (i * 5) % 11;
    landPine(R, x, 122 - Math.round(x * 0.05), 14 + (i * 7) % 13, far, sun, 0, snow);
  }
  for (let x = 0; x < 236; x += 2) {
    const h = 137 - Math.round(x * 0.084 + Math.sin(x / 29) * 3);
    R(x, h, 2, 150 - h, green); R(x, h, 2, 1, light);
    if (x % 3) R(x, h + 3 + x % 5, 2, 1, dark);
  }
  for (const [x, h] of [[5, 53], [22, 39], [53, 26], [79, 26], [111, 32], [144, 57], [127, 44], [34, 49], [61, 41]]) {
    const y = 141 - Math.round(x * 0.09);
    landBlob(R, x + 3 * sun, y, 13, 2, dark); landPine(R, x, y, h, pine, sun, 0, snow);
  }
  const stone = ROOM_CRAG;
  for (let x = 93; x < 590; x++) {
    const h = 141 - Math.round(91 * clamp((x - 100) / 178, 0, 1) + 16 * clamp((x - 278) / 175, 0, 1) + 7 * Math.cos(x / 23) + 5 * roomWave(x, 0, 9, 7, 9010));
    R(x, h, 1, 150 - h, x < 240 ? dark : stone[3]);
    R(x, h, 1, Math.min(150 - h, 6 + x % 3), green); R(x, h - 1, 1, 2, light);
  }
  for (const [x, y, h] of [[164, 116, 46], [177, 112, 36], [211, 86, 35], [227, 77, 27], [291, 55, 37], [312, 52, 22], [360, 55, 39], [398, 44, 26], [567, 37, 35]]) landPine(R, x, y, h, pine, sun, 0, snow);
  for (const [x, y, w] of [[161, 120, 24], [193, 108, 20], [291, 58, 36], [358, 59, 23], [565, 41, 18]]) {
    landRock(R, x, y, w, 6, stone, x + 9140, sun); R(x - (w >> 2), y - 6, w >> 1, 2, green);
  }
  for (const [x, y, a, b, lean] of [
    [581, 37, 36, 116, 0.11], [246, 59, 30, 101, -0.1], [529, 27, 49, 146, 0.02],
    [333, 38, 51, 133, -0.04], [438, 20, 58, 148, -0.08], [197, 100, 18, 66, -0.16],
    [297, 92, 25, 58, 0.3], [456, 73, 20, 66, -0.05], [579, 104, 23, 52, 0.1]
  ]) {
    landRib(R, x, y, 150, a, b, stone, x + 9011, sun, { pow: 1.18, lean, rough: 0.83, ledges: 2, cracks: 1.15, snow: snow ? y + 8 : undefined, snowRun: 12 });
    const half = a >> 1;
    for (let j = -half; j < half; j++) {
      const l = y - Math.round(1 + 4 * roomWave(j, y, 8, 8, x)), n = Math.floor(5 * wildHash(x, j, 9012));
      R(x + j, l, 1, y - l + n + 1, dark); R(x + j, l, 1, 3, green); R(x + j, l, 1, 1, light);
    }
  }
  // The faults run back into the face. The thin edges above them hold snow after it has slipped off the rock.
  for (const [x, y, w, fall] of [[191, 121, 23, 1], [224, 88, 40, -1], [253, 76, 18, -1], [280, 108, 41, 1], [322, 51, 31, 1], [309, 77, 45, -1], [365, 67, 49, -1], [411, 44, 47, -1], [435, 59, 44, 1], [435, 98, 27, -1], [476, 72, 64, -1], [517, 39, 32, 1], [527, 85, 59, 1], [567, 56, 25, 1]]) {
    for (let i = 0; i < w; i += 3) {
      const py = y + Math.round(fall * i * 0.24 + roomWave(i, y, 7, 4, 9021) * 2), n = 1 + Math.floor(4 * wildHash(i, y, 9022));
      R(x + i, py - 1, 3, 1, snow ? '#e4eef4' : stone[1]); R(x + i, py, 3, n, stone[4]);
      R(x + i, py, 3, 1, '#3c3938');
    }
  }
  const brush = snow ? ['#445045', '#727e71', '#e4eaf0'] : SE === 2 ? ['#593d2c', '#8f5327', '#d99135'] : ['#344127', '#55652e', '#869536'];
  for (const [x, y, w] of [[12, 142, 21], [44, 146, 15], [109, 137, 19], [152, 129, 21], [207, 100, 14], [217, 89, 10], [244, 57, 17], [289, 95, 14], [316, 38, 10], [349, 36, 15], [375, 66, 13], [456, 18, 18], [475, 72, 16], [517, 25, 12], [559, 88, 22], [577, 35, 9]]) {
    landBush(R, x, y, w, Math.round(w * 0.5), brush, sun, null, 9020);
    if (x > 180) colossusMoss(R, x - 5, y, 10, x + 9027, SE, snow ? 1 : 0);
  }
  landPine(R, 255, 56, 35, pine, sun, 0, snow); landPine(R, 331, 35, 28, pine, sun, 0, snow); landPine(R, 543, 25, 21, pine, sun, 0, snow);
  // An old pine has put its roots down through the rock.
  for (const [x, y, w] of [[306, 69, 3], [322, 81, 3], [353, 63, 2], [357, 52, 2]]) {
    const m = Math.round((x + 331) / 2), k = y - 17;
    landLimb(R, 331, 34, m, k, w, 2, '#493124');
    landLimb(R, m, k, x, y, 2, 1, '#39271f');
    landLimb(R, m, k, m + 3, y - 3, 1, 1, '#604632');
  }
}
// The roof stands out over the dark. The face runs unbroken past a place where there is no way in.
function denRecess(R, x, y, w, h, sun, snow) {
  const hw = w >> 1, C = ROOM_CRAG, H = (a, b) => wildHash(a, b, x + 9031);
  for (let j = 0; j < h + 15; j++) {
    const u = j / (h + 15), k = y - j - 1;
    const half = Math.round((hw + 20) * Math.sqrt(1 - u ** 4));
    const a = x - half + Math.round(5 * H(j >> 3, 1)) - 3, b = x + half - Math.round(6 * H(j >> 2, 2)) + 3;
    const rim = 1 + Math.floor(H(j >> 3, 4) * 3);
    R(a - 1, k, b - a + 2, 1, C[3]); R(a + rim, k, Math.max(1, b - a - rim * 2), 1, C[4]);
    R(sun > 0 ? a - 1 : b, k, 2, 1, C[1]);
    if (j > h + 9) continue;
    const g = Math.round((hw + 11) * Math.sqrt(1 - (j / (h + 10)) ** 4));
    const l = x - g + Math.round(H(j >> 2, 5) * 4) - 1, r = x + g - Math.round(H(j >> 2, 7) * 3);
    R(l, k, r - l, 1, '#383536');
    R(l + 3, k, r - l - 5, 1, '#262328');
    if (j < h) R(sun > 0 ? r - 5 : l, k, 5, 1, '#534942');
  }
  for (const d of [-1, 1]) {
    const a = x + d * (hw + 10);
    landRock(R, a, y, 17, 8, C, 9033 + a, sun);
    landRock(R, a + d * 11, y, 14, 11, C, 9034 + a, sun);
    for (let j = 0; j < 5; j++) {
      const z = a + d * (7 + j * 4);
      R(z, y - 3 - j, 2, j + 2, snow ? '#c3ced4' : '#566636');
      R(z + d, y - 4 - j, 1, 2, snow ? '#eef3f9' : '#99a053');
    }
  }
  // The overhang has a broken lower edge. Water has worn a groove under it.
  for (let j = -hw - 14; j < hw + 14; j += 4) {
    const a = x + j, k = y - h - 13 + Math.round(Math.abs(j) * 0.19 + 3 * H(j, 8));
    const drop = 2 + Math.floor(H(j, 9) * 4);
    R(a, k - 3, 4, 3, C[2]); R(a, k - 4, 4, 1, snow ? '#eff4f7' : C[0]); R(a, k, 4, drop, C[4]); R(a, k + drop, 4, 1, '#292528');
  }
}
// The floor is worn smooth and darkens quickly inside the lip. The light from outside catches the rock on just one side.
function denLight(R, x, y, w, h, at, sun) {
  const floor = Math.max(3, Math.round(h * 0.3)), hw = w >> 1;
  for (let k = 0; k < floor; k++) {
    const a = Math.round((hw - 1) * (1 - 0.63 * k / floor)), q = Math.floor(5 * k / floor), b = Math.round(a * (0.72 - q * 0.11));
    R(x - a, y - k - 1, a * 2, 1, ['#7f715d', '#635647', '#493e37', '#342c29', '#201c1d'][q]);
    R(sun > 0 ? x + a - b : x - a, y - k - 1, b, 1, ['#b29b77', '#897356', '#625040', '#42342c', '#291f1e'][q]);
  }
  for (let k = floor; k < h - 2; k++) {
    const side = at(k);
    const g = Math.floor(side * 0.63), shift = Math.round(2 * roomWave(x, k, 3, 5, 9040));
    if (g < 3) continue;
    R(sun > 0 ? x - side : x + g, y - k - 1, side - g, 1, '#201e22');
    R(sun > 0 ? x - g : x + g - shift, y - k - 1, 1 + shift, 1, '#151316');
  }
}
// Worn paths spread out on the apron. The tracks go to the open ways alone.
function denGround(R, doors, snow) {
  for (let j = 0; j < 26; j++) {
    const a = Math.round(198 * Math.sqrt(1 - ((j - 13) / 13) ** 2)), x = 368 - a + j % 4;
    if (a < 10) continue;
    R(x, 157 + j, a * 2, 1, '#938263'); R(x + 15, 157 + j, a * 2 - 29, 1, '#a18f6d');
  }
  for (let i = 0; i < 124; i++) {
    const x = 185 + Math.floor(wildHash(i, 7, 906) * 366), y = 161 + Math.floor(wildHash(i, 5, 906) * 21);
    R(x, y, 2 + i % 4, 1, i % 3 ? '#846e52' : '#bda680');
  }
  for (const [x, y, w] of doors) {
    for (let k = 0; k < 22; k++) {
      const a = (w >> 1) + Math.round(k * 0.95), b = x - a - Math.round(k * 0.35);
      R(b, y + k, a * 2, 1, k < 4 ? '#655844' : k < 8 ? '#817052' : '#978361');
      R(b + 3 + k % 4, y + k, 2 * a - 8, 1, k < 2 ? '#79684f' : k < 6 ? '#948060' : '#ae9871');
    }
    for (let i = 0; i < 13; i++) {
      const a = x - Math.round(w / 2) + Math.floor(wildHash(i, x, 906) * w), b = y + 2 + Math.floor(wildHash(i, x, 907) * 17);
      R(a, b, 2 + i % 3, 1, '#735e4a'); R(a, b - 1, 2, 1, '#c9ab81');
    }
  }
  for (let i = 0; i < 55; i++) {
    const x = 145 + i * 8, y = 183 + Math.round(3 * Math.sin(i) + wildHash(i, 0, 907) * 3);
    R(x, y, 3 + i % 4, 1, '#536135'); R(x + 1, y - 1, 2, 1, snow ? '#ebeef2' : '#b1ad69');
  }
}
function denTracks(R, ways) {
  for (const [x, y, , , look] of ways) {
    // The opening itself tells of the prints, the stream or the belly that wore it smooth.
    if (look === 'trail' || look === 'wet' || look === 'bed' || look === 'crawl') continue;
    for (let i = 0; i < 5; i++) {
      const a = x + (i % 2 ? 5 : -2) - Math.round(i * i * 0.84), b = y + 4 + 5 * i;
      const c = 'rgba(49,34,22,.56)';
      R(a, b, 4, 2, c); R(a - 1, b - 2, 1, 1, c); R(a + 1, b - 3, 1, 2, c); R(a + 3, b - 3, 1, 2, c); R(a + 5, b - 2, 1, 1, c);
    }
  }
}
// A ram's head in the grass, still with the curl of both horns. Daylight on the brow and on the broken nose.
const DEN_RAM = [
  '  ....         ....  ',
  ' .lhhl..     ..lhhl. ',
  '.lhbbbl.wwwww.lbbbhl.',
  '.hb. .bhwwwwwhb. .bh.',
  '.lb.. bhwlwlwhb ..bl.',
  ' .bhl.blwlllwlb.lhb. ',
  '  ... l..www..l ...  ',
  '      bl..w..lb      ',
  '       blwwwlb       ',
  '        blwlb        ',
  '        blwlb        ',
  '         b.b         ',
  '         l.l         ',
];
function denRam(R, x, y) {
  const bone = { '.': '#382925', b: '#80634c', l: '#cbb695', h: '#efd79f', w: '#fff2d0' };
  landBlob(R, x, y, 13, 2, 'rgba(42,30,20,.45)');
  DEN_RAM.forEach((line, j) => {
    for (let i = 0, n; i < line.length; i = n) {
      n = i + 1;
      while (line[n] === line[i]) n++;
      if (line[i] !== ' ') R(x + i - 10, y - 12 + j, n - i, 1, bone[line[i]]);
    }
  });
}
function denBones(R, snow) {
  const ivory = '#f4e6c3', dark = '#8c765c', bone = '#d3bc92';
  // The spine and the ribs still joined to it.
  for (const [x, y, d] of [[298, 174, 1], [464, 170, -1]]) {
    landBlob(R, x + 11 * d, y + 1, 17, 2, 'rgba(38,30,19,.5)');
    R(x - (d < 0 ? 24 : 3), y - 1, 28, 3, dark);
    for (let i = 0; i < (d > 0 ? 8 : 6); i++) {
      const a = x + i * 3 * d, h = (d > 0 ? 10 : 9) - Math.round((i - 3) ** 2 / 3) - (i === 6 ? 2 : 0);
      R(a - 1, y - 2, 3, 3, bone); R(a - 1, y - 2, 2, 1, ivory);
      R(a, y - h + 2, 2, h - 4, '#614935'); R(a, y - h + 1, 1, h - 3, bone);
      R(a + d, y - h, 1, 3, ivory); R(a + d - (d < 0 ? 2 : 0), y - h, 3, 1, ivory);
    }
    R(x + 24 * d, y - 1, 3, 2, ivory);
    if (d < 0) {
      R(x - 23, y - 3, 5, 5, bone); R(x - 24, y - 4, 6, 2, ivory);
      R(x - 22, y - 2, 2, 2, '#614935');
    }
  }
  for (const [x, y, d] of [[157, 171, 1], [176, 161, -1], [209, 175, 1], [288, 180, -1], [336, 178, 1], [422, 162, -1], [447, 179, 1], [562, 161, 1]]) {
    R(x - 1, y + 1, 12, 2, 'rgba(36,25,16,.45)');
    R(x, y, 10, 1, dark);
    for (let j = 0; j < 3; j++) {
      const b = y + d * (j - 1);
      R(x + 3 * j, b, 4, 1, ivory);
      if (j !== 1) { R(x + 4 * j, b - 1, 2, 3, bone); R(x + 4 * j, b - 1, 2, 1, ivory); }
    }
  }
  denRam(R, 192, 168);
  for (const x of [181, 186, 198, 203, 296, 302, 318, 451, 458, 468]) {
    const y = (x < 250 ? 169 : x < 390 ? 175 : 171) + x % 3;
    R(x, y - 3, 1, 4, snow ? '#a1a8a7' : '#50582c'); R(x + 1, y - 2, 1, 2, snow ? '#e2e5e5' : '#90934c');
  }
}
// A crow goes from the remains to the first shelf above them and back.
function denCrowAt(T) {
  const t = T % 19;
  if (t < 8 || t >= 16) return { x: 168, y: 162, d: 1, wing: false };
  if (t >= 10 && t < 14) return { x: 197, y: 96, d: -1, wing: false };
  const d = t < 10 ? 1 : -1, u = d > 0 ? (t - 8) / 2 : (16 - t) / 2, lift = Math.sin(Math.PI * u);
  return { x: 168 + Math.round(29 * u - lift * (d > 0 ? 16 : 7)), y: 162 - Math.round(66 * u + lift * (d > 0 ? 12 : 6)), d, wing: true };
}
function denCrow(E) {
  const { R, T } = E, { x, y, d, wing } = denCrowAt(T);
  landFaint(E, landBy(E.night, 0.5), () => {
    if (!wing) {
      E.stands(y, { open: true }); battleCrow(R, T, x, y, d < 0 ? 1 : 0, false); E.stands();
      return;
    }
    E.air(() => {
      const flap = Math.sin(T * 15), ink = '#1f1822';
      R(x - 5, y - 6, 10, 4, ink); R(x - 8 * d - 2, y - 5, 5, 2, ink);
      R(x + 5 * d - 2, y - 8, 4, 4, ink); R(x + d * 6, y - 7, 1, 1, '#ebe1be'); R(x + 8 * d - 1, y - 6, 3, 1, ink);
      for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
        const a = x + i * side, b = y - 6 - Math.round(flap * (i + 1)) + (i > 5 ? 1 : 0);
        R(a - 2, b, i < 5 ? 5 : 3, 2, i < 4 ? '#454455' : ink);
      }
    });
  });
}
// Passage numbers belong to the openings themselves. The cache distinguishes both the shape and the occupied slot.
function denDoors(Q) {
  return Q.V.ways.map(({ slot, look }) => {
    const [x, y, high] = Q.D.doors[slot];
    return [x, y, ...roomWaySize('cave', look, high), look];
  });
}
roomAdd('room_cave_mouth', 'cave', { doors: [[250, 150, 44], [384, 150, 52], [516, 150, 44]], stand: [410, 174] }, (E, Q) => {
  const { R, T, season } = E, sun = sceneSun, snow = E.snow > 0.3, doors = denDoors(Q), ways = doors.map(([x, , , , look]) => x + look).join('.');
  landKept(E, 'den-rock|' + season + '|' + sun + '|' + snow + '|' + ways, 0, 150, put => {
    denRise(put, season, sun, snow, roomGrass(E));
    for (const [x, w, h] of [[153, 22, 9], [182, 29, 13], [205, 18, 6], [308, 46, 18], [326, 18, 9], [433, 33, 12], [467, 18, 6], [572, 41, 14]]) landRock(put, x, 150, w, h, ROOM_CRAG, x + 9019, sun);
    for (const [x, y] of Q.D.doors) {
      const way = doors.find(a => a[0] === x);
      if (way) denRecess(put, x, y, way[2], way[3], sun, snow);
      else {
        // Scree at the foot of a solid wall.
        landRock(put, x - 10, y, 46, 23, ROOM_CRAG, x + 9095, sun);
        landRock(put, x + 16, y, 35, 12, ROOM_CRAG, x + 9097, sun);
        landRock(put, x + 4, y, 20, 6, ROOM_CRAG, x + 9098, sun);
        colossusMoss(put, x - 19, y - 23, 15, x, season, snow ? 1 : 0);
        landBush(put, x + 26, y - 2, 19, 13, snow ? ['#4a5053', '#8b9a97', '#edf4f9'] : ['#333f28', '#555f32', '#889248'], sun);
      }
    }
  });
  roomTurf(E, 150, 905, { flowers: false, air: false });
  E.bare(() => landKept(E, 'den-earth|' + snow + '|' + ways, 150, 40, put => denGround(put, doors, snow)));
  landAir(E, 150, { far: 0 }); E.shade(169, 150, 421); E.wet(150); landSnow(E, 150, 40);
  E.bare(() => {
    for (const [x, y, w] of doors) {
      for (let k = 0; k < 12; k++) {
        const a = (w >> 1) + 11 - k;
        R(x - a + sun * Math.round(k * 0.5), y + k, 2 * a, 1, 'rgba(27,22,29,' + (0.46 - k * 0.04).toFixed(2) + ')');
      }
    }
    denTracks(R, doors);
  });
  Q.ways();
  E.bare(() => {
    denBones(R, snow);
    const leaf = snow ? '#657469' : season === 2 ? '#8c5729' : '#495d2f', tip = snow ? '#d8e2ed' : season === 2 ? '#db963c' : '#93a24d';
    for (const [x, y] of [[11, 153], [123, 154], [151, 157], [203, 154], [307, 154], [323, 158], [439, 155], [472, 154], [573, 155]]) roomFern(R, x, y, leaf, tip, sun);
  });
  denCrow(E);
  // Pale seeds drift into the shade and are lost against the stone.
  const air = landBy(E.night, 0.48) * (1 - Math.min(1, (E.wx.rain || 0) * 2 + E.snow));
  if (air > 0) E.air(() => {
    for (const [x, y, w, h] of doors) for (let i = 0; i < 6; i++) {
      const u = (T * 0.12 + i * 0.211 + x * 0.17) % 1;
      const a = x + Math.round((u - 0.5) * (w + 10)), b = y - 5 - Math.round((0.25 + i % 3 * 0.18) * h + Math.sin(T * 1.3 + i) * 3);
      landFaint(E, air * Math.sin(Math.PI * u) * 0.7, () => R(a, b, 1, 1, '#ffefad'));
    }
  });
});
// In the low gallery the beds run across the roof, broken through in one place on the left.
// The rock dips between the openings until a man against the wall could touch it with his shoulder.
const galleryRoof = x => Math.round(101 + 9 * Math.cos((x - 84) / 26) + 7 * Math.sin(x / 47) + 4 * Math.sin(x / 12) + 5 * (roomWave(x, 5, 10, 1, 917) - 0.5));
const gallerySlit = j => 49 + Math.floor(j * 0.63) + Math.floor(wildHash(j >> 2, 62, 918) * 3);
const GALLERY_STONE = ['#17151b', '#27232a', '#373237', '#504340', '#715847', '#997556', '#c9a271'];
const GALLERY_POSTS = [[73, 11], [249, 9], [414, 13], [563, 10]];
function galleryVault(R, pal) {
  const H = (x, y) => wildHash(x, y, 918), P = GALLERY_STONE;
  // The edge of each bed has a light underside. The nearer the rock the less light it gets.
  const shelf = (x, j) => {
    const slope = Math.sin(x / (36 + 11 * j) + 2 * j), crack = roomWave(x, j, 24, 1, 919);
    const y = j ? (0.95 - j * 0.22) * (galleryRoof(x) * 0.56 + 44) : galleryRoof(x);
    return Math.round(y + (slope * 8 + (crack - 0.5) * 23) * (j ? 1 : 0.19) + Math.floor(4 * H(x >> 3, j + 11)) - 2);
  };
  for (let j = 0; j < 4; j++) {
    const face = ['#423535', '#312929', '#242028', '#14131a'][j], edge = ['#896a4e', '#604637', '#443437', '#2c252b'][j];
    for (let x = 0; x < 590; x += 2) {
      const y = shelf(x, j);
      const b = 2 + Math.floor(H(x >> 4, j) * 6), n = Math.floor(4 * H(x >> 2, 18 + j));
      R(x, 0, 2, y, face); R(x, y - b, 2, b + n, P[0]);
      const t = Math.round(roomWave(x, j, 26, 1, 925) * 10);
      R(x, y - b - t, 2, t, t < 5 ? face : P[3 - j]);
      if (t > 2 && H(x >> 4, j + 21) > 0.35) R(x, y - b - 2, 2, 1 + (t % 2), edge);
      if (H(x >> 3, j + 8) > 0.24) R(x, y - b, 2, b - 1, P[2 - Math.min(2, j)]);
      if (H(x >> 4, j + 20) > 0.42) R(x, y - b - 6 - n, 2, 2, P[1]);
      if (t >= 7 && H(x >> 4, j + 17) > 0.33) R(x, y - b - t, 2, 2 + n, edge);
      if (j < 2 && H(x >> 2, j + 36) > 0.74) R(x, y - 2, 2, n + 1, P[4 - j]);
    }
  }
  // Cracks break through more than one bed, leaving a little ledge on the lit side.
  for (const [x, y, n, d] of [[15, 14, 21, 1], [91, 34, 22, -1], [180, 8, 27, 1], [256, 46, 17, -1], [331, 21, 28, -1], [344, 54, 18, 1], [423, 23, 24, 1], [515, 7, 38, -1], [579, 49, 19, -1]]) {
    for (let k = 0; k < n; k++) {
      const a = x + d * Math.round(k * 0.72 + Math.sin(k * 0.43) * 3), b = y + k * 2;
      R(a, b, 3, 2, '#141215');
      if (k % 5 < 4) R(a + 3, b, 1, 2, b < 39 ? P[2] : P[3]);
    }
  }
  // Thin curtains of calcite and needles of stone. Their light catches on one edge and the tip.
  for (const [sx, bed, count, depth] of [[0, 1, 6, 38], [56, 2, 6, 24], [121, 1, 4, 20], [185, 2, 9, 31], [224, 1, 8, 29], [277, 2, 4, 20], [361, 1, 8, 40], [426, 1, 4, 20], [456, 2, 6, 17], [525, 1, 10, 36]]) {
    for (let j = 0; j < count; j++) {
      const x = sx + j * 5, top = shelf(x, bed) - 4, h = 5 + Math.round(H(x, 50) * depth);
      for (let k = 0; k < h; k++) {
        const w = Math.floor((1 - k / h) ** 1.7 * 5), a = x - w + Math.floor(k / 15);
        R(a, top + k, w * 2 + 2, 1, P[1]); R(a, top + k, w + 1, 1, P[k < 3 ? 2 : 3]);
        if (w && k > 3) R(a, top + k, 1, 1, P[x < 100 || j % 4 === 1 ? 5 : 4]);
      }
      R(x + Math.floor(h / 15), top + h, 1, 1, P[5]);
    }
  }
  // A fine vein shows through the split stone in places.
  for (const [sx, y, n, slope] of [[96, 58, 24, -0.34], [157, 22, 15, -0.28], [264, 62, 27, -0.5], [329, 84, 23, -0.64], [446, 43, 30, -0.18], [491, 65, 17, -0.52]]) {
    for (let i = 0; i < n; i++) {
      const a = sx + 2 * i, b = Math.round(y + i * slope + 3 * Math.sin(i * 0.35));
      if (H(i, sx) < 0.25) continue;
      R(a, b, 2, 1, P[H(i >> 1, sx) > 0.8 ? 4 : 3]); R(a, b + 1, 2, 1, P[1]);
    }
  }
  // Two sides of a fissure above the way back out.
  for (let j = 0; j < 26; j++) {
    const x = 18 + j, y = gallerySlit(j) - 1;
    R(x, y - 5, 1, 13, P[0]); R(x, y + 3, 1, 3, P[4]); R(x, y + 1, 1, 2, P[6]);
  }
  for (const [x, width] of GALLERY_POSTS) {
    const top = galleryRoof(x);
    roomFlow(R, x + 9, top - 12, 151, width - 4, pal, 914 + x);
    roomPillar(R, x, top - 5, 151, width, P, 1, 913 + x);
    for (let i = 0; i < 6; i++) {
      const a = x - width - 3 + 5 * i;
      R(a, top - 5, 3, 3 + Math.floor(H(a, 70) * 9), P[i < 3 ? 4 : 2]);
    }
  }
}
// The throat of each passage is set well back. The upper lip overhangs a dark reveal,
// and the side opposite the light is just visible down to the sill.
function galleryRecess(R, x, y, w, h) {
  const P = GALLERY_STONE, hw = w >> 1, H = (a, b) => wildHash(a, b, 9100 + x);
  for (let k = 0; k < h + 12; k++) {
    const row = y - 1 - k, u = k / (h + 12), half = Math.round((hw + 17) * Math.sqrt(1 - u ** 4));
    const a = x - half + Math.floor(4 * H(k >> 2, 1)), b = x + half + Math.floor(4 * H(k >> 2, 2));
    const rim = 1 + Math.round(3 * H(k >> 3, 3));
    R(a - 3, row, b - a + 6, 1, P[2]); R(a - 2, row, rim, 1, P[k < h ? 5 : 3]);
    R(a + rim, row, b - a - rim, 1, '#100f14');
    if (k < h + 4) {
      R(a + rim + 1, row, 3, 1, P[1]);
      R(b - 10, row, 10, 1, k < h * 0.64 ? P[2] : P[1]);
      R(b - rim, row, rim, 1, P[k < h * 0.52 ? 4 : 3]);
    }
  }
  for (let i = -hw - 13; i < hw + 13; i += 3) {
    const row = y - h - 13 + Math.round(0.13 * Math.abs(i) + H(i >> 3, 10) * 3);
    R(x + i, row, 3, 4, P[2]); R(x + i, row, 3, 1, P[i < 0 ? 5 : 4]);
    R(x + i, row + 4, 3, 1 + Math.floor(H(i, 12) * 3), '#100f14');
  }
}
// The bats hang by their feet. One lets go, flits through the light and catches the roof again.
const GALLERY_BATS = [112, 99, 123, 202, 212, 223, 372, 384, 394, 531, 541];
function galleryBatAt(T) {
  const x = GALLERY_BATS[0], y = galleryRoof(x) + 1, u = (T % 12 - 4) / 4;
  if (u <= 0 || u >= 1) return { x, y, flying: false };
  const a = 2 * Math.PI * u, turn = Math.sin(a), reach = 1 - Math.cos(a);
  return { x: x - Math.round(42 * reach), y: y + Math.round(10 * Math.sin(a / 2) + 8 * turn + 3 * Math.sin(a * 3)), flying: true };
}
function galleryBats(E) {
  const { R, T } = E, bat = galleryBatAt(T), dark = '#110e16', fur = '#392638';
  GALLERY_BATS.forEach((x, i) => {
    if (!i && bat.flying) return;
    const y = galleryRoof(x) - 3, move = Math.sin(T * 1.6 + i * 2.7) > 0.96 ? 1 : 0;
    R(x - 1, y, 2, 3, dark); R(x - 2, y + 2, 4, 6, dark);
    R(x - 3 - move, y + 3, 6 + 2 * move, 3, dark); R(x - 2 - move, y + 3, 1, 3, '#67444a');
    R(x - 1, y + 4, 2, 3, fur); R(x - 1, y + 7, 2, 2, dark);
    R(x - 2, y + 8, 1, 2, dark); R(x + 1, y + 8, 1, 2, dark);
  });
  if (!bat.flying) return;
  E.air(() => {
    const { x, y } = bat, flap = Math.sin(T * 24);
    for (const side of [-1, 1]) for (let i = 1; i <= 10; i++) {
      const k = Math.round((i < 6 ? i : 10 - i) * 0.8), tip = Math.round(flap * i * 0.65);
      const a = x + i * side, b = y - k - tip, h = 1 + k + (i % 4 === 1 ? 1 : 0);
      R(a, b, 1, h, dark);
      if (h > 2) R(a, b + 1, 1, h - 2, fur);
    }
    R(x - 2, y - 2, 5, 4, dark); R(x - 2, y - 4, 1, 2, dark); R(x + 2, y - 4, 1, 2, dark);
    R(x - 1, y + 1, 3, 2, fur); R(x - 1, y - 2, 1, 1, '#a77c61');
  });
}
// Rubble bunches at the foot of the columns. Pale droppings lie below the roosts.
function gallerySill(R, doors) {
  const rock = GALLERY_STONE.slice(2).reverse();
  for (const [x, w] of GALLERY_POSTS) {
    landBlob(R, x + 5, 154, 2 * w, 3, 'rgba(24,16,20,.45)');
    for (let i = 0; i < 5; i++) {
      const a = x - w - 4 + i * 8, b = 151 + (i * x) % 5;
      landRock(R, a, b, 8 + i * 2, 4 + (i * 5 + x) % 6, rock, 919 + a, 1);
    }
  }
  for (const x of GALLERY_BATS) {
    const y = 153 + x % 4;
    R(x - 3, y, 7, 1, '#978571'); R(x - 1, y - 1, 3, 1, '#b6a98d'); R(x + 2, y + 2, 2, 1, '#998f80');
  }
  for (const [x, y, w, h] of doors) {
    const hw = w >> 1;
    for (let i = 0; i < 15; i++) {
      const a = x - hw - i - Math.round(5 * wildHash(x, i >> 1, 916)), width = w + i * 2 + Math.round(6 * wildHash(i, x, 916));
      R(a, y + i, width, 1, i < 2 ? '#2c2424' : i < 5 ? '#413434' : i < 9 ? '#56473e' : '#6e5c4f');
      if (i < 10) R(a - 3, y + i, 5, 1, '#393134');
      if (i % 5 < 3) R(a + width - 1, y + i, 4, 1, i < 8 ? '#655040' : '#95785e');
    }
    const side = w > 40 ? -1 : 1, big = hw + 14;
    landRock(R, x - side * (hw + 11), y + 3, 9 + w % 10, 5 + h % 4, rock, 920 + x, 1);
    landRock(R, x + side * big, y + 5, 14 + h % 8, 6 + w % 7, rock, 921 + x, 1);
    landRock(R, x + side * (hw + 7), y + 7, 10, 4, rock, 922 + x, 1);
    for (let j = 0; j < 37; j++) {
      const a = x - hw - 9 + Math.floor((w + 16) * wildHash(x, j, 915)), b = y + 5 + j % 14;
      R(a, b, 1 + j % 6, 1, j % 3 ? '#50403a' : '#836b56');
    }
  }
}
roomAdd('room_cave_0', 'cave', { indoor: true, doors: [[168, 150, 36], [330, 150, 34], [492, 150, 36]], stand: [408, 174] }, (E, Q) => {
  const doors = denDoors(Q), key = doors.map(([x, , w, h]) => x + ':' + w + ':' + h).join('.');
  roomCaveBack(E, galleryRoof, 911, { tint: ['#735544', 0.18], more: galleryVault });
  roomCaveFloor(E, 912);
  E.bare(() => landKept(E, 'gallery|' + key, 94, 78, R => {
    for (const [x, y, w, h] of doors) galleryRecess(R, x, y, w, h);
    gallerySill(R, doors);
  }));
  Q.ways();
  galleryBats(E);
  const slit = mixHex('#ffe1a1', '#90abce', E.night);
  for (let j = 0; j < 26; j++) {
    const y = gallerySlit(j);
    if (j % 7 !== 0) E.R(18 + j, y, 1, 1, slit);
  }
  E.shaft([[18, 52], [32, 60], [119, 178], [63, 178]]);
  E.shaft([[36, 63], [43, 68], [143, 172], [124, 172]]);
});
// Water has laid down pale curtains of stone on the walls of the chamber. The two long teeth
// that still drip hang clear of the signs over the middle passage.
const POOL_STONE = ['#182129', '#24353e', '#344d56', '#50696c', '#748c88', '#9eb5a9', '#d2dac0'];
const POOL_RUNS = [[67, 81, 39], [179, 99, 43], [225, 89, 31], [382, 95, 38], [452, 65, 35], [530, 84, 54]];
const poolRunX = (x, j) => x + Math.round(Math.sin(j / 9 + x) * 2);
const POOL_TEETH = [[268, 73, 0], [333, 62, 2.6]];
const poolRoof = x => Math.round(28 + Math.sin(x / 90) * 12 + Math.sin(x / 31) * 6);
function poolTooth(R, x, tip, w, light) {
  const top = poolRoof(x) - 3, h = tip - top, P = POOL_STONE;
  for (let k = 0; k < h; k++) {
    const u = 1 - k / h, r = Math.floor(w * u ** 1.7), a = x - r + Math.round(u * Math.sin(k * 0.33));
    const y = top + k, lit = k < 4 ? 1 : light, lip = Math.round((r + 1) * 0.48);
    R(a - 1, y, 2 * r + 3, 1, P[0]); R(a, y, r + 1, 1, P[lit]);
    if (r) R(a + r + 1, y, r, 1, P[1]);
    if (lip) R(a + (r >> 1), y, lip, 1, P[lit + 1]);
    if (r > 3 && k % 12 < 8) R(a + r + 1, y, 1, 1, P[lit]);
  }
  R(x, tip - 2, 1, 2, P[light + 2]);
}
// A thin film clings to the wall below a seam. Ridges show through it in broken lines.
function poolWall(R) {
  const P = POOL_STONE, H = (x, j) => wildHash(x, j, 927);
  for (const [x, y, w, h] of [[4, 55, 57, 86], [86, 50, 46, 32], [172, 62, 80, 85], [233, 29, 59, 65],
    [318, 51, 49, 50], [375, 15, 84, 122], [463, 25, 42, 54], [519, 51, 68, 95]]) {
    for (let i = 0; i < w; i += 2) {
      const a = x + i, b = y + Math.round(4 * Math.sin(a / 18) - i * 0.15 + 3 * H(a >> 3, y));
      const flow = roomWave(i, x, 11, 7, 929), n = Math.min(149 - b, Math.round(h * (0.14 + 0.86 * flow)));
      R(a, b, 2, n, flow > 0.6 ? 'rgba(17,37,47,.58)' : 'rgba(23,43,54,.36)');
      R(a, b - 1, 2, 2, P[0]); R(a, b - 2, 2, 1, P[flow > 0.5 ? 4 : 2]);
      if (H(a, 4) > 0.82) {
        for (let j = 2; j < n; j += 5) {
          const l = a + Math.round(2 * Math.sin((j + a) / 11));
          R(l, b + j, 1, 5, P[2]); R(l, b + j, 1, 1 + Math.floor(H(a, j) * 2), P[H(a, j + 8) > 0.91 ? 5 : 3]);
        }
      }
    }
  }
  // Broad shelves of the wall catch the water. There is a dark hollow below each lip.
  for (const [x, y, w, slope] of [[0, 62, 69, 0.15], [60, 82, 89, -0.13], [149, 53, 80, 0.16], [155, 104, 91, -0.22], [205, 126, 48, 0.02], [228, 72, 73, -0.12], [287, 63, 67, -0.27], [351, 98, 72, -0.12], [390, 115, 68, 0.21], [436, 64, 79, -0.19], [509, 87, 81, -0.22], [526, 133, 63, -0.16]]) {
    for (let i = 0; i < w; i += 2) {
      const a = x + i, b = y + Math.round(slope * i + 4 * roomWave(a, y, 10, 3, 930) - 2);
      const n = Math.round(Math.sin(Math.PI * i / w) * (4 + H(a >> 3, y) * 8));
      R(a, b, 2, n + 1, P[0]);
      if (n < 2) continue;
      R(a, b - Math.floor(n / 2), 2, n, P[1]); R(a, b - 2, 2, 2, P[3]);
      R(a, b - 3, 2, 1, H(a >> 2, y) > 0.7 ? P[5] : P[2]);
      if (n > 6) R(a, b - 1, 2, 2 + n % 3, P[2]);
    }
  }
  // A dark stain under the lip, with a thread of water down its length.
  for (const [x, y, n] of POOL_RUNS) {
    for (let j = 0; j < n; j++) {
      const a = poolRunX(x, j);
      R(a - 2, y + j, 6, 1, 'rgba(13,29,43,.33)'); R(a, y + j, 1, 1, P[j % 9 < 4 ? 3 : 2]);
      if (H(j, x) > 0.84) R(a, y + j, 1, 1, P[4]);
    }
  }
  // The largest pillar has grown out of stepped basins. The water finds its way down one side.
  for (const [x, top, w] of [[28, 61, 5], [195, 94, 7], [409, 94, 7], [396, poolRoof(396) - 3, 12], [556, 77, 6]]) {
    roomFlow(R, x, top, 151, w, P, 924 + x);
    for (let j = 0; j < w + 5; j++) {
      const a = x - w - 4 + j * 2, n = 2 + Math.floor(H(a, 11) * 10);
      R(a, top - 2, 2, n, P[j < w / 2 ? 3 : 2]); R(a, top - 3 - j % 2, 2, 2, P[j > w ? 2 : 3]);
    }
    const steps = 2 + x % 4;
    for (let j = steps; j > 0; j--) {
      const y = 150 - 3 * j, half = w + 3 + (steps - j) * 3;
      for (let k = -half; k < half; k += 2) {
        const a = x + k, b = Math.round(y + Math.cos(k / half * 1.8) * 1.5 - H(k >> 2, x));
        R(a, b, 2, 3, P[2]); R(a, b, 2, 1, P[k > 0 ? 3 : 4]);
        if (H(a, y) > 0.72) R(a, b, 1, 2, P[4]);
      }
    }
  }
  for (const [start, n, length] of [[4, 5, 33], [61, 5, 22], [142, 6, 25], [186, 9, 41], [247, 4, 25], [280, 4, 24], [315, 2, 16], [344, 5, 30], [379, 7, 50], [448, 4, 28], [520, 8, 42], [574, 2, 21]]) {
    for (let i = 0; i < n; i++) {
      const a = start + i * 7 + Math.floor(H(start, i) * 4), h = 5 + Math.floor(H(a, 42) ** 2 * length);
      poolTooth(R, a, poolRoof(a) + h, 2 + Math.floor(H(a, 43) * 7), i % 3 ? 2 : 3);
    }
  }
  for (const [x, tip] of POOL_TEETH) {
    poolTooth(R, x - 5, tip - 12, 9, 3); poolTooth(R, x, tip, 12, 4);
  }
  for (const [x, h] of [[15, 9], [61, 17], [184, 11], [219, 21], [372, 23], [432, 9], [538, 13], [581, 18]]) {
    for (let i = 0; i < h; i++) {
      const w = 1 + Math.floor(i * i / (h * 2.5)), a = x - w + Math.round(Math.sin(i / 4)), b = 150 - h + i;
      R(a, b, w * 2, 1, P[1]); R(a, b, w, 1, P[3]); R(a + (w >> 1), b, 1, 1, P[i < 3 ? 5 : 4]);
    }
  }
}
// From the far side to the near one, the first wet and the first dry dot of each row of water.
// The same edge is used by the picture, the reflection and the rings.
const POOL_ROWS = [[285, 314], [275, 330], [261, 334], [258, 346], [249, 351], [246, 350], [243, 358], [238, 362], [238, 360],
  [241, 361], [246, 355], [245, 349], [251, 348], [259, 342], [269, 331], [277, 322], [294, 315]];
function poolBasin(R, inlet) {
  const P = POOL_STONE, rock = P.slice(1, 6).reverse();
  // The pale crust breaks off in flakes. The rim stands higher on the near side.
  for (const x of [204, 232, 358, 396]) {
    const y = 166 + Math.floor(9 * wildHash(x, 2, 934));
    landBlob(R, x, y, 24, 3, '#363b3e'); R(x - 16, y, 23, 1, P[3]); R(x - 9, y, 6, 1, P[4]);
    R(x + 9, y - 1, 8, 1, P[2]); R(x - 12, y + 2, 11, 1, P[2]);
  }
  landBlob(R, 302, 171, 79, 12, '#25282c');
  landBlob(R, 300, 172, 74, 11, '#1a232b');
  for (let x = 219; x < 381; x += 3) {
    const t = (x - 300) / 81, y = 170 + Math.round(Math.sqrt(1 - t * t) * 12 + 2 * wildHash(x, 4, 932));
    R(x, y - 3, 3, 3, P[2]); R(x, y - 1, 3, 1, P[1]);
    if (wildHash(x, 3, 932) > 0.4) R(x, y - 3, 3, 1, P[4]);
  }
  for (let j = 0; j < POOL_ROWS.length; j++) {
    const [a, b] = POOL_ROWS[j], y = 161 + j, w = b - a;
    R(a - 7, y + 2, w + 16, 3, P[1]); R(a - 5, y + 2, w + 11, 2, P[2]);
  }
  POOL_ROWS.forEach(([a, b], j) => {
    const y = 161 + j;
    R(a - 5, y - 1, b - a + 9, 3, P[3]); R(a - 2, y - 2, b - a + 4, 1, P[4]);
    if (j < 7) R(a - 3, y - 2, 4, 1, P[5]);
    if (j > 9) R(b + 1, y + 1, 3, 1, P[5]);
  });
  for (const [x, y, w, h] of [[229, 171, 12, 5], [241, 164, 17, 5], [254, 162, 9, 3], [346, 163, 14, 5], [365, 169, 14, 6], [374, 172, 9, 3], [347, 178, 12, 4], [267, 179, 10, 3]]) {
    landRock(R, x, y, w, h, rock, x + 927, 1);
  }
  for (let j = 0; j < 58; j++) {
    const x = 220 + Math.floor(wildHash(j, 1, 928) * 163), y = (j % 2 ? 177 : 157) + j % 5;
    R(x, y, 1 + j % 4, 1, P[1 + j % 4]);
    if (j % 4 === 0) R(x, y - 1, 2, 1, P[5]);
  }
  if (inlet) {
    R(296, 157, 8, 5, P[1]); R(297, 157, 6, 4, P[3]); R(298, 158, 1, 3, P[5]);
  }
  POOL_ROWS.forEach(([a, b], j) => {
    const y = 161 + j, w = b - a;
    R(a, y, w, 1, '#233a42');
    R(a + 2, y, w - 5, 1, j < 2 ? '#192b33' : j > 14 ? '#102931' : '#0c1921');
    if (j >= 2 && j < 15) R(a + 5, y, w - 12, 1, j >= 5 && j <= 12 ? '#060b12' : '#09121b');
    if (j > 8) {
      R(a - 2, y, 2, 1, P[5]); R(b, y, 3, 1, P[4]);
      if (j % 3) R(b + 2, y + 2, 5, 1, P[2]);
    }
  });
  // Fragments of the pale stone seen upside down in the black.
  for (const [x, y, w] of [[263, 164, 16], [267, 165, 4], [267, 167, 3], [269, 170, 1], [326, 164, 9], [332, 166, 4], [333, 168, 2], [341, 170, 11], [349, 169, 7], [248, 169, 8], [256, 172, 6], [307, 174, 15], [304, 175, 4]]) {
    R(x, y, w, 1, '#1d3541');
    if (w > 6) R(x + 2, y, w >> 2, 1, P[3]);
  }
  R(287, 176, 22, 1, P[3]); R(293, 176, 8, 1, P[5]); R(314, 176, 6, 1, P[4]);
}
// A bead swells and pulls away, gathers speed, then throws up a little crown. The two
// falls are out of step, with time for the surface to go still between them.
function poolDrop(E, x, tip, delay) {
  const { R, T } = E, t = (T + 6 - delay) % 6, y = 169, pale = '#dcf9f5';
  R(x, tip, 1, 1, '#a9dadb');
  if (t < 1.3) {
    const size = Math.floor(t * 3);
    R(x, tip, 1, size + 1, pale);
    if (size > 1) R(x - 1, tip + size - 1, 1, 2, '#81aabb');
    return;
  }
  if (t < 2) {
    const u = (t - 1.3) / 0.7, b = tip + 3 + Math.round((y - tip - 3) * u * u);
    R(x, b - 1 - Math.round(u * 3), 1, 2 + Math.round(u * 3), '#80adbf');
    R(x - 1, b - 1, 1, 2, '#a9d5e0'); R(x, b - 1, 1, 2, pale);
    return;
  }
  const age = t - 2;
  if (age >= 1.96) return;
  if (age < 0.32) {
    const u = age / 0.32, splash = Math.round(16 * u * (1 - u)), w = 1 + Math.round(6 * u);
    R(x - 1, y - splash, 2, splash + 1, '#9bccde'); R(x, y - splash, 1, 1, pale);
    for (const d of [-1, 1]) R(x + d * w, y - splash - 1, 1, 1, pale);
  }
  const ring = { R(a, b, w, h, col) {
    const [l, r] = POOL_ROWS[b - 161], start = Math.max(l, a), end = Math.min(r, a + w);
    if (end > start) R(start, b, end - start, h, col);
  }, ctx: E.ctx };
  if (age < 1.8) springRing(ring, x, y, age / 1.8, 32);
  if (age > 0.16) landFaint(E, 0.54, () => springRing(ring, x, y, (age - 0.16) / 1.8, 22));
}
roomAdd('room_cave_1', 'cave', { indoor: true, doors: [[120, 150, 56], [300, 150, 46], [488, 150, 56]], stand: [452, 174], fire: [150, 172], find: [86, 162] }, (E, Q) => {
  roomCaveBack(E, poolRoof, 921, { tint: ['#354d63', 0.31], drip: 0.7, more: poolWall });
  roomCaveFloor(E, 922, ROOM_FLOOR.map(c => mixHex(c, '#334758', 0.36)));
  Q.ways();
  for (const [x, y, n] of POOL_RUNS) {
    const t = (E.T / 6 + x * 0.37) % 1;
    if (t > 0.45) continue;
    const u = t / 0.45, j = Math.floor((n - 2) * u);
    landFaint(E, Math.sin(u * Math.PI), () => E.R(poolRunX(x, j), y + j, 1, 2, '#bad6db'));
  }
  const inlet = Q.V.ways.some(w => w.slot === 1 && w.look === 'wet');
  E.shut(238, 161, 362, 178);
  E.bare(() => {
    landKept(E, 'pool|' + inlet, 154, 32, R => poolBasin(R, inlet));
    for (const [x, tip, delay] of POOL_TEETH) poolDrop(E, x, tip, delay);
    POOL_ROWS.forEach(([a, b], j) => E.water(a, 161 + j, b - a, 1, { k: 0.16 }));
  });
});
// A ledge of rock above a drop, with a cold wind coming up it.
const ledgeLip = y => Math.round(464 - (y - 150) * 2.2);
const ledgeEdge = y => ledgeLip(y) + Math.round((wildHash(y >> 2, 1, 936) - 0.5) * 7 + (wildHash(y, 2, 936) - 0.5) * 2);

// The same beds of stone continue across the wall. The wind has scoured out the softer ones between them.
function ledgeWall(R, pal) {
  const H = (x, y) => wildHash(x, y, 937);
  for (let j = 0; j < 5; j++) {
    for (let x = 0; x < 451; x += 2) {
      const y = Math.round(44 + j * 22 - x * 0.05 + 6 * Math.sin(x / 67 + j * 0.4) + 2 * Math.sin(x / 17) + H(x >> 3, j) * 2);
      if (H(x >> 4, j + 5) < 0.3) continue;
      const h = 1 + Math.round(3 * H(x >> 4, j + 10));
      R(x, y, 2, h, pal[1]); R(x, y - 1, 2, 1, pal[4]);
      if (H(x >> 3, j + 15) > 0.4) R(x, y + h, 2, 1, pal[6]);
    }
  }
  const stone = ['#878478', '#615f58', '#454344', '#323033', '#211f21'];
  for (const [x, a, b, lean] of [[6, 58, 88, -0.1], [56, 7, 28, -0.22], [173, 14, 44, 0.06], [305, 8, 24, 0.05], [333, 21, 40, -0.04], [432, 13, 45, 0.06]]) {
    landRib(R, x, 25, 150, a, b, stone, x, -1, { lean, pow: 3 });
  }
  // Seams of pale spar, broken where the stone has slipped.
  for (const [x, y, n, rise] of [[0, 63, 127, 0.35], [119, 96, 93, 0.42], [196, 73, 105, 0.27], [269, 116, 136, 0.45], [376, 53, 69, 0.27]]) {
    for (let k = 0; k < n; k++) {
      const b = Math.round(y - k * rise + 4 * Math.sin(k / 14) + H(k >> 4, y) * 5 + H(k >> 2, x) * 2);
      if (H(k >> 3, x) < 0.24) continue;
      R(x + k, b, 1, 2, '#5b5046'); R(x + k, b, 1, 1, H(k >> 2, y) < 0.3 ? '#a09377' : '#827861');
      if (H(k, y) > 0.58) R(x + k, b + 3 + Math.round(H(k >> 2, y) * 4), 1, 1, '#6b624f');
    }
  }
  for (let x = 0; x < 465; x++) {
    const y = Math.round(15 + 5 * Math.sin(x / 52) + 4 * Math.sin(x / 20) + H(x >> 3, 32) * 4 + 19 * Math.pow(Math.abs(Math.cos((x - 8) / 52)), 9));
    R(x, 0, 1, y, pal[8]); R(x, 0, 1, y - 3, pal[9]); R(x, 0, 1, Math.max(1, y - 9), pal[10]);
    if (H(x >> 3, 33) > 0.6) R(x, y, 1, 1, pal[5]);
  }
  for (const [x, y, n] of [[48, 19, 25], [153, 27, 30], [283, 20, 22], [356, 13, 26]]) {
    for (let j = 0; j < 5; j++) {
      const a = x + j * 5, h = Math.round(n * (0.3 + H(x, j) * 0.7));
      for (let b = 0; b < h; b++) {
        const w = Math.floor((h - b) / 6);
        R(a - w, y + b, w * 2 + 1, 1, pal[1]);
        if (b > 3) R(a + w, y + b, 1, 1, b > h * 0.7 ? pal[5] : pal[3]);
      }
    }
  }
  for (const [x, y, w] of [[9, 101, 54], [32, 126, 45], [144, 135, 18], [157, 123, 28], [192, 134, 33], [298, 116, 29], [335, 124, 41], [421, 134, 14]]) {
    landRib(R, x, y, 151, 3, w, stone, x, -1, { lean: -0.33, pow: 0.7 });
  }
  for (let i = 0; i < 41; i++) {
    const x = Math.floor(H(i, 34) * 441), y = 150 - Math.floor(H(i, 35) * 10);
    landRib(R, x, y, 152, 3, 9 + i % 11, stone, i, -1, { lean: -0.4, cracks: 0, ledges: 0 });
  }
}

// A cold light reaches the other wall through a cleft behind it. There is still a little of the roof left across it.
function ledgeGulf(R, pal) {
  const H = (x, y) => wildHash(x, y, 938), dark = '#0a101c', light = '#9acadb';
  for (let y = 0; y < 190; y++) {
    const a = Math.max(0, 1 - Math.abs(y - 89) / 91);
    R(446, y, 144, 1, mixHex(dark, light, Math.round(a * a * 21) / 21));
  }
  const far = ['#9ac2d2', '#6591af', '#4d758f', '#40607d', '#395773'], mid = ['#7395a9', '#40607c', '#324963', '#273952', '#1c2b43'];
  for (const [x, y, w] of [[461, 41, 47], [481, 75, 26], [496, 88, 34], [519, 97, 12], [532, 70, 27], [550, 44, 45]]) {
    landRib(R, x, y, 190, 3, w, far, x, x > 512 ? 1 : -1, { pow: 0.65 });
  }
  for (let x = 466; x < 554; x++) {
    const d = Math.abs(x - 510) / 44, y = Math.round(102 - 8 * d + 2 * Math.sin(x * 0.14) + H(x >> 2, 1) * 2);
    const h = 3 + Math.round(46 * Math.pow(d, 3.6) + H(x >> 2, 2) * 5);
    R(x, y, 1, h, mid[3]); R(x, y, 1, Math.min(h, 2 + Math.round(H(x >> 2, 3) * 3)), mid[1]); R(x, y, 1, 1, far[0]);
    if (H(x, 4) > 0.83) R(x, y + h, 1, 1 + Math.floor(H(x, 5) * 9), mid[3]);
  }
  for (const [x, y, w] of [[459, 12, 55], [478, 84, 25], [493, 135, 22], [528, 124, 22], [546, 78, 40], [576, 17, 69]]) {
    landRib(R, x, y, 190, 5, w, mid, x, x > 512 ? 1 : -1, { pow: 0.8 });
  }
  for (let y = 113; y < 190; y++) R(446, y, 144, 1, 'rgba(5,9,19,' + Math.min(1, (y - 113) / 67) + ')');
  const near = ['#758796', '#364355', '#242936', '#191b26', '#0e1018'];
  for (const [x, y, w, lean] of [[576, 0, 77, 0.1], [558, 74, 43, 0.09], [550, 134, 31, -0.13], [446, 0, 48, 0.03], [459, 80, 33, -0.04]]) {
    landRib(R, x, y, 190, 5, w, near, x, x > 512 ? 1 : -1, { lean, pow: 1.5, ledges: 2 });
  }
  for (let x = 410; x < 590; x++) {
    const y = Math.round(14 + 5 * Math.min(1, (x - 410) / 32) + Math.min(1, (x - 410) / 35) * (x - 500) ** 2 / 165 + 9 * Math.sin(x / 19) + 6 * H(x >> 3, 6) + 2 * H(x, 7));
    const k = clamp((x - 410) / 35, 0, 1), roof = j => k < 1 ? mixHex(pal[6 + j], near[j], k) : near[j];
    R(x, 0, 1, y, roof(2)); R(x, 0, 1, y - 5, roof(3)); R(x, 0, 1, Math.max(1, y - 14), roof(4));
    if (x > 431 && H(x >> 3, 8) > 0.5) R(x, y, 1, 1, near[0]);
  }
  for (let q = 0; q < 23; q++) {
    const x = 455 + Math.floor(H(q, 9) * 100), n = Math.floor(27 + 52 * H(q, 10));
    for (let y = 19; y < n; y++) {
      const w = Math.floor((n - y) / 6);
      R(x - w, y, w * 2 + 1, 1, near[3]); if (y > 26 + w * 2) R(x + (x < 510 ? w : -w), y, 1, 1, near[1]);
    }
  }
}

// Seen edge on, each bed juts out a little further than the one below it. The top one has a pale, broken rim.
function ledgeShelf(R, F) {
  const H = (x, y) => wildHash(x, y, 939);
  for (let y = 150; y < 190; y++) {
    const x = ledgeEdge(y);
    R(x, y, 480 - x, 1, '#0c1018');
  }
  for (let y = 150; y < 190; y++) {
    const x = ledgeEdge(y);
    for (let j = 0; j < 4; j++) {
      const a = x - 1 - j * 5, n = Math.round(8 + H(y >> 2, j) * 10);
      R(a - n, y, n, 1, F[H(y >> 2, j) > 0.6 ? 4 : 3]);
    }
    R(x - 5, y, 5, 1, H(y, 5) < 0.3 ? '#7c817c' : '#969b91');
    R(x - 2, y, 3, 1, '#c2cdc6');
    if (y % 5 === 3) { R(x - 15, y, 11, 1, F[1]); R(x - 10, y + 1, 6, 1, F[5]); }
    const n = 190 - y, w = 6 + Math.floor(H(y >> 2, 6) * 4);
    R(x + 1, y, w, n, H(y >> 2, 10) > 0.5 ? '#0c1018' : '#141826');
    R(x + 1, y, w, Math.min(n, 12 + (y % 5)), H(y >> 2, 7) > 0.6 ? '#2d3645' : '#1a212e');
    R(x + 1, y, w, Math.min(n, 4), y % 3 ? '#4c5861' : '#354350');
    R(x + 1, y, w, 1, '#758995');
    if (n > 1 && H(y, 12) < 0.27) {
      R(x + 1, y + 1, 2, n - 1, '#0b101a');
      if (n > 8) R(x + 3, y + 2, 1, 6, '#475361');
    }
  }
  for (let i = 0; i < 50; i++) {
    const y = 154 + Math.floor(H(i, 8) * 33), x = ledgeEdge(y) - Math.floor(11 + H(i, 9) * 70), w = 1 + i % 5;
    R(x, y, w + 1, 1, F[1]); R(x + 1, y - 1, w, 1, i % 3 ? F[5] : '#a3aa9f');
  }
}

// A rag caught on a tooth of stone lifts with the gust. The fold travels from the knot to the two frayed ends.
function ledgeRag(R, t) {
  const gust = (1 + Math.sin(t * Math.PI / 2)) / 2;
  for (let i = 0; i < 29; i++) {
    const u = i / 28, y = 116 + Math.round(u * (4 - 18 * gust + 3 * Math.sin(i / 4 - t * Math.PI * 2)) - 4 * Math.sin(u * Math.PI));
    const fold = Math.sin(i / 3 - t * Math.PI * 2), x = 454 - i;
    R(x, y, 1, i < 18 ? 5 : 2, fold > 0 ? '#a04932' : '#702f27');
    R(x, y, 1, 1, fold > 0 ? '#e7a36a' : '#c2724e');
    if (i < 24) R(x, y + 4 + (i > 19 ? 1 : 0), 1, 1, '#5c2823');
  }
  R(454, 119, 3, 9, '#7f3526'); R(455, 127, 2, 5, '#913e27'); R(455, 120, 1, 7, '#dc8047');
  R(452, 116, 10, 4, '#783a28'); R(452, 116, 7, 1, '#d58e56'); R(454, 117, 2, 4, '#b54c33');
}

// The mist climbs the shaft in shreds, turning towards the passages as it comes over the brink.
function ledgeWind(E) {
  const { R, T } = E;
  for (let i = 0; i < 19; i++) {
    const u = (T / 6 + i / 19) % 1, x = Math.round(470 + wildHash(i, 1, 940) * 94 - 77 * u * u + 7 * Math.sin(10 * u + i)), y = Math.round(197 - 123 * u);
    landFaint(E, 0.24 * Math.sin(u * Math.PI), () => {
      for (let j = -8; j < 9; j++) {
        const a = Math.round(j * (1 + u) + Math.sin(0.34 * j + i + u * 8) * 4), b = Math.round(j * (1 - 0.65 * u));
        R(x + a, y + b, 3 + Math.floor((8 - Math.abs(j)) * u), 1, '#9ac4d8');
      }
    });
  }
  for (let i = 0; i < 26; i++) {
    const u = (T / 3 + i / 26) % 1, x = Math.round(477 + wildHash(i, 2, 940) * 83 - u * u * 84 + Math.sin(11 * u + i) * 7);
    const y = Math.round(189 - 125 * u + 11 * Math.sin(u * 8 + i));
    landFaint(E, 0.86 * Math.sin(u * Math.PI), () => R(x, y, u > 0.6 ? 2 : 1, 1, '#e4f4ed'));
  }
}

roomAdd('room_cave_2', 'cave', { indoor: true, doors: [[110, 150, 54], [250, 150, 48], [392, 150, 54]], stand: [300, 168], fire: [150, 172], find: [60, 160] }, (E, Q) => {
  const roof = x => Math.round(34 + Math.sin(x / 80) * 10 + Math.sin(x / 27) * 5 + clamp((x - 430) / 160, 0, 1) * 30);
  const F = ROOM_FLOOR.map(c => mixHex(c, '#56646e', 0.2));
  const pal = roomCaveBack(E, roof, 931, { tint: ['#56646e', 0.26], more: ledgeWall });
  roomCaveFloor(E, 932, F);
  for (let y = 150; y < 190; y += 3) E.shut(ledgeLip(y + 2) + 3, y, 590, y + 3);
  E.bare(() => landKept(E, 'ledge|938', 0, 190, R => {
    ledgeGulf(R, pal);
    ledgeShelf(R, F);
    landRib(R, 457, 102, 152, 4, 22, ['#b9c9ca', '#7e8685', '#454a50', '#292b32', '#14141b'], 941, -1, { lean: -0.15 });
  }));
  ledgeRag(E.R, E.T);
  Q.ways();
  E.air(() => ledgeWind(E));
});
// Where they sleep: a wide chamber, a hole in its roof, and what they have dragged in.
// The back of the den is worn smooth at the height of a beast's flank. Higher up there are claw marks.
function denWall(R, pal) {
  const H = (x, y) => wildHash(x, y, 948);
  const rock = ['#95775a', '#685040', '#483629', '#302320', '#1c1716'], deep = ['#6f5236', '#503c2e', '#392a22', '#271b18', '#171314'];
  for (let x = 0; x < 590; x++) {
    const d = (x - 390) / 149, y = 74 + Math.round(71 * d * d + Math.sin(x / 17) * 5 + 6 * H(x >> 3, 1));
    if (y >= 150) continue;
    R(x, y, 1, 150 - y, pal[1]);
    for (let i = 0; i < 5; i++) {
      const a = Math.round(146 - 12 * i + 2 * Math.sin(x / 15 + i) - H(x >> 4, i + 2) * 3);
      if (a > y + 4) {
        R(x, a, 1, 3, i === 0 ? '#201818' : '#372720');
        if (H(x >> 4, 17 + i) > 0.5) R(x, a - 1, 1, 1, '#483329');
      }
    }
    const h = Math.round(5 + H(x >> 3, 15) * 11 + H(x, 16) * 3);
    R(x, y, 1, Math.min(h, 150 - y), '#171213');
    R(x, y - 3, 1, 3, pal[2]);
    if (H(x >> 3, 8) > 0.4) R(x, y - 4, 1, 1, pal[5]);
  }
  for (const [x, top, a, b, lean] of [[10, 0, 83, 95, -0.15], [56, 28, 24, 38, -0.17], [144, 36, 14, 46, -0.09], [192, 25, 5, 19, -0.12], [244, 18, 30, 82, 0.09], [280, 29, 15, 31, 0.1], [527, 17, 43, 71, -0.11], [574, 12, 55, 69, 0.1]]) {
    landRib(R, x, top, 150, a, b, x < 200 || x > 560 ? deep : rock, x, x < 400 ? -1 : 1, { lean, pow: 2.5, ledges: 2 });
  }
  for (const [x, y, n] of [[9, 24, 61], [55, 14, 44], [101, 15, 60], [179, 21, 48], [194, 20, 37], [311, 13, 60], [352, 8, 56], [553, 3, 62]]) {
    for (let i = 0; i < 7; i++) {
      const h = Math.round(n * (0.25 + H(x, i) * 0.75)), a = x + i * 4;
      for (let k = 0; k < h; k++) {
        const w = Math.floor((h - k) / 5);
        R(a - w, y + k, w * 2 + 1, 1, deep[k < 4 ? 4 : 3]);
        if (k > w * 1.4) R(a + (x < 420 ? w : -w), y + k, 1, 1, k < h * 0.58 ? rock[2] : k < h * 0.82 ? rock[1] : rock[0]);
      }
    }
  }
  for (let x = 0; x < 590; x++) {
    const y = Math.round(28 + 7 * Math.sin(x / 24) + 11 * Math.sin(x / 86) + H(x >> 3, 11) * 7 + 16 * Math.pow(Math.cos((x - 18) / 43), 8));
    R(x, 0, 1, y, deep[2]); R(x, 0, 1, Math.max(1, y - 6), deep[3]); R(x, 0, 1, Math.max(1, y - 14), deep[4]);
    if (H(x >> 3, 12) > 0.6) R(x, y, 1, 1, rock[1]);
    if (H(x >> 2, 13) > 0.85) R(x, y + 1, 1, 1 + Math.floor(H(x, 14) * 9), deep[3]);
  }
  for (const [x, h, w] of [[32, 49, 35], [87, 16, 26], [142, 28, 26], [224, 38, 49], [245, 22, 44], [273, 57, 32], [289, 27, 37], [329, 14, 38], [485, 25, 34], [532, 43, 60], [573, 69, 52]]) {
    landRib(R, x, 150 - h, 152, 4, w, x < 225 || x > 550 ? deep : rock, x, x < 400 ? -1 : 1, { lean: x < 400 ? -0.25 : 0.26, pow: 0.8 });
  }
  for (const [x, h, w] of [[37, 25, 62], [77, 12, 39], [162, 18, 56], [196, 29, 48], [308, 36, 35], [365, 14, 68], [452, 23, 57], [551, 27, 83]]) {
    landRib(R, x, 150 - h, 151, 6, w, deep, x, x > 400 ? 1 : -1, { pow: 0.64, lean: 0.2 });
  }
  for (let i = 0; i < 84; i++) {
    const x = Math.floor(H(i, 20) * 583), y = 141 + Math.floor(H(i, 21) * 9), w = 2 + (i % 6);
    R(x, y, w, 1, deep[3]); R(x + 1, y - 1, w - 1, 1, deep[i % 4 ? 2 : 1]);
  }
  for (const [x, y, n] of [[154, 85, 24], [246, 64, 31], [275, 82, 15], [501, 91, 20]]) {
    for (let j = 0; j < 4; j++) for (let i = 0; i < n - j * 2; i++) {
      const a = x + 4 * j - Math.floor(i * i / (n * 2)), b = y + i - (j % 3) * 2;
      R(a, b, 1, 1, pal[0]); if (i < n - j * 2 - 3 && H(a, b) > 0.22) R(a + 1, b, 1, 1, pal[6]);
    }
  }
}

// A root comes through with the stones. Its forks dwindle to threads as they follow a crack.
function denRoot(R, path, width) {
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1], [a, b] = path[i], n = Math.max(Math.abs(a - x), Math.abs(b - y));
    for (let j = 0; j < n; j++) {
      const u = j / n, w = Math.ceil(width * (1 - (i - 1 + u) / (path.length - 1)));
      const l = x + Math.round((a - x) * u) - (w >> 1), t = y + Math.round((b - y) * u);
      R(l + 1, t + 2, w + 1, 2, '#1e1715'); R(l, t, w, 2, '#4a2d20');
      if (w > 1) R(l, t, 1, 2, '#a17845');
      if (w > 4) R(l + 2, t, 1, 2, '#775335');
    }
  }
}

// Up at the lip of the hole the firs on the hill can be seen against the sky.
function denSkylight(E) {
  const { R, T, sky, season, wx } = E, H = (x, y) => wildHash(x, y, 949), snow = wx.white > 0.3;
  const low = sky.bands[2], green = ['#203b34', '#335640', '#678047'], wind = x => Math.sin(T * Math.PI / 2 + x) * (1.5 + (wx.gust || 0) * 2);
  for (let y = 0; y < 44; y++) R(365, y, 135, 1, mixHex(sky.bands[0], low, Math.min(1, (y >> 2) / 8)));
  if (sky.night > 0.6 && wx.over < 0.45) for (let q = 0; q < 13; q++) R(392 + Math.floor(H(q, 1) * 75), Math.floor(H(q, 2) * 26), 1, 1, '#d8e1e5');
  const ridge = ['#628283', '#475e67', '#334841'].map(c => mixHex(c, low, 0.38));
  for (let i = 0; i < 3; i++) for (let x = 390; x < 472; x += 2) {
    const y = Math.round(25 + 5 * i + 4 * Math.sin(x / 10 + 2 * i) + 3 * H(x >> 2, 9 + i));
    R(x, y, 2, 44 - y, ridge[i]);
    if (snow && i === 0) R(x, y, 2, 2, '#d5e2dd');
  }
  for (const [x, h] of [[385, 36], [400, 24], [412, 18], [449, 14], [467, 28], [478, 38]]) landPine(R, x, 43, h, green, 1, wind(x), snow);
  landKept(E, 'denroots|' + snow, 0, 140, put => denRoots(put, snow));
  roomIvy(R, 368, 20, 48, 19, season, -1, wind);
  roomIvy(R, 472, 22, 64, 21, season, 1, wind);
  roomIvy(R, 390, 37, 21, 17, season, -1, wind);
  roomIvy(R, 443, 37, 19, 25, season, 1, wind);
}

function denRoots(R, snow) {
  const H = (x, y) => wildHash(x, y, 949);
  // The shaft opens out below a shelf of rock. Sun catches the broken steps along its edge.
  for (let y = 0; y < 44; y++) {
    const w = Math.round(34 + y * 0.6 - Math.max(0, y - 28) * 2.8), x = 429 - Math.round(y / 8);
    for (const d of [-1, 1]) {
      const end = (d < 0 ? 365 : 500) + d * Math.round(12 + 8 * Math.sin(y * 0.14) + H(y >> 2, 12) * 5), a = x + d * (w + Math.floor(H(y >> 2, d + 3) * 6)), n = Math.abs(a - end);
      R(Math.min(end, a), y, n, 1, '#241b19');
      if (y < 25) R(d < 0 ? end : end - 22, y, 22, 1, y < 12 ? '#14100f' : '#1c1512');
      const k = Math.min(n, 6 + Math.floor(H(y >> 3, d + 5) * 6));
      R(d < 0 ? a - k : a, y, k, 1, '#51402b');
      R(d < 0 ? a - 3 : a, y, 3, 1, snow ? '#b3bec5' : '#929055');
    }
  }
  for (let x = 374; x < 489; x++) {
    const y = Math.round(40 - 0.003 * (x - 428) ** 2 + 2 * Math.sin(x / 8) + 3 * H(x >> 2, 8));
    R(x, y, 1, 6 + Math.floor(H(x >> 3, 9) * 7), '#32251e');
    R(x, y, 1, 4, '#6d5432'); R(x, y, 1, 2, snow ? '#c6cecb' : '#83813e');
    if (H(x, 10) > 0.35) R(x, y - 1, 1, 2, snow ? '#e6ece8' : '#b3aa5c');
  }
  denRoot(R, [[481, 12], [489, 42], [478, 60], [481, 79], [470, 92], [471, 102]], 8);
  denRoot(R, [[486, 43], [488, 65], [508, 87], [502, 104], [506, 120], [498, 130]], 6);
  denRoot(R, [[478, 61], [463, 73], [461, 87], [453, 95]], 3);
  denRoot(R, [[384, 15], [378, 37], [393, 50], [392, 68], [398, 74]], 4);
}

// The beasts turn round and round in the bracken. The middle is beaten flat and the stems at the edge are bent over.
function denBed(R) {
  const H = (x, y) => wildHash(x, y, 950);
  landBlob(R, 407, 163, 98, 13, '#33251e');
  landBlob(R, 407, 161, 94, 13, '#624126');
  landBlob(R, 405, 160, 86, 10, '#996738');
  landBlob(R, 402, 160, 74, 8, '#633e26');
  landBlob(R, 407, 162, 65, 6, '#7c5433');
  for (let i = 0; i < 300; i++) {
    const t = i * 2.4, s = Math.sin(t), c = Math.cos(t), r = 0.76 + H(i, 1) * 0.31;
    const x = 406 + Math.round(93 * r * c), y = 160 + Math.round(14 * s * r), n = 5 + Math.floor(H(i, 2) * 11);
    const a = H(i, 3), col = a < 0.2 ? '#51331f' : a < 0.6 ? '#926031' : a < 0.9 ? '#ba8946' : '#dec082';
    for (let j = 0; j < n; j += 2) {
      const l = x + Math.round(j * s), b = y - Math.round(j * c * 0.35 + j * j * 0.015);
      R(l, b + 1, 2, 1, '#543622'); R(l, b, 2, 1, col);
      if (a < 0.45 && j % 4 === 2) R(l - 1, b - 1, 2, 1, '#90703c');
    }
  }
  for (let i = 0; i < 57; i++) {
    const x = 348 + Math.floor(H(i, 4) * 116), y = 155 + Math.floor(H(i, 5) * 10);
    R(x, y, 3 + i % 7, 1, i % 4 ? '#97653a' : '#c69b6c');
    if (i % 4 === 0) R(x - 2, y - 1, 3, 1, '#d6c49d');
  }
  for (const [x, y] of [[308, 152], [323, 150], [333, 153], [342, 150], [463, 150], [478, 152], [500, 154]]) roomFern(R, x, y, '#44402a', '#777037', x > 400 ? 1 : -1);
  for (let i = 0; i < 9; i++) {
    const x = 206 + i * 14, y = 177 - Math.round(i * 0.9) + (i % 2 ? 3 : -2);
    R(x, y, 5, 2, '#332820'); R(x, y + 2, 4, 1, '#897051');
    for (let j = 0; j < 3; j++) R(x + 2 + j * 2, y - 1 - (j === 1 ? 2 : 1), 1, 1, '#332820');
  }
  for (let i = 0; i < 53; i++) {
    const x = 267 + Math.floor(H(i, 8) * 245), y = 177 + Math.floor(H(i, 9) * 10);
    R(x, y, 3 + i % 5, 1, i % 3 ? '#876338' : '#a98c56');
  }
}

// What was dragged in. The ribs still stand up from the backbone, and the hide lies folded underneath.
function denRibs(E) {
  const { R } = E, ivory = '#f1dba8', bone = '#c29d75';
  E.stands(162);
  landBlob(R, 221, 161, 25, 2, 'rgba(0,0,0,.4)');
  R(196, 158, 17, 4, '#64422c'); R(199, 156, 14, 4, '#8c5e33'); R(201, 156, 10, 1, '#be9257');
  R(204, 154, 29, 8, '#3a1c18'); R(208, 151, 21, 9, '#67291e'); R(210, 151, 17, 3, '#9b4c31');
  R(231, 157, 13, 2, bone); R(232, 157, 12, 1, ivory); R(242, 156, 4, 4, bone); R(243, 156, 3, 2, ivory);
  for (let i = 0; i < 6; i++) {
    const x = 208 + i * 4, y = 144 + Math.abs(i - 2);
    R(x + 1, y, 3, 2, bone); R(x + 1, y, 2, 1, ivory); R(x, y + 1, 2, 3, ivory);
    R(x - 1, y + 4, 2, 150 - y, bone); R(x - 1, y + 4, 1, 150 - y, ivory); R(x, 154, 2, 3, bone);
    R(x + 1, 157, 4, 2, '#94704f'); R(x + 1, 157, 2, 1, ivory);
  }
  E.stands();
}

// A leaf turns over on the way down. Only the firs are green in winter.
function denLeaf(E) {
  const { R, T, season } = E;
  if (season === 3) return;
  const u = (T % 12) / 12;
  if (u > 0.75) return;
  const fall = Math.min(1, u * 1.6), x = Math.round(416 - fall * 58 + Math.sin(fall * 17) * 14), y = Math.round(29 + fall * 133 + Math.sin(fall * Math.PI * 10) * 2);
  const side = Math.sin(fall * 36), c = season === 2 ? '#e7953e' : '#a7b84e';
  landFaint(E, Math.min(1, u * 17, (0.75 - u) * 9), () => {
    R(x, y, 3, 1, '#77532a');
    R(x + (side > 0 ? 1 : -1), y - 1, 2 + Math.round(Math.abs(side) * 2), 1, c);
    if (Math.abs(side) > 0.55) R(x + (side > 0 ? 4 : -1), y - 2, 2, 1, '#e8cf78');
  });
}

roomAdd('room_cave_heart', 'cave', { indoor: true, stand: [372, 172], doors: [[120, 150, 50], [300, 150, 50], [500, 150, 50]] }, (E, Q) => {
  const roof = x => Math.round(24 + Math.sin(x / 85) * 10 + Math.sin(x / 29) * 5);
  roomCaveBack(E, roof, 941, { tint: ['#5c4a30', 0.14], more: denWall });
  denSkylight(E);
  roomCaveFloor(E, 942, ROOM_FLOOR.map(c => mixHex(c, '#5c4a30', 0.14)));
  E.bare(() => landKept(E, 'bracken|950', 130, 60, denBed));
  Q.ways();
  E.shaft([[409, 40], [448, 40], [468, 184], [338, 184]]);
  E.shaft([[396, 36], [402, 38], [326, 170], [303, 170]]);
  roomBones(E, 30, 153, 153, 8, 6, 943); roomBones(E, 505, 154, 65, 10, 5, 944); roomBones(E, 120, 170, 160, 14, 6, 945);
  E.bare(() => denRam(E.R, 266, 166));
  denRibs(E);
  denLeaf(E);
});

// ---------- an outlaw camp: the edge of the wood, three places in it, and the leader's fire ----------
// The leaves of the season, for the great trees of a wood: three sets of [shade, leaf, light], or nothing in winter.
const roomLeaves = E => (E.season === 3 ? null : E.season === 2 ? [['#5e3616', '#9a5c26', '#c48c36'], ['#6c421a', '#a86e28', '#d0a040'], ['#52441e', '#7e702a', '#a6983e']]
  : E.season === 0 ? [['#32602a', '#4f8438', '#74a64a'], ['#2c5828', '#477a34', '#689a46'], ['#3a6632', '#598c42', '#7eae54']] : [['#234622', '#34652d', '#4f853c'], ['#204226', '#305e2c', '#497b3d'], ['#294c24', '#3d6d30', '#5a8e41']]);
// The great trees of a camp's wood, each [x, how tall, which it is]: for the wood, which paints them, and for the
// clearing, on which their shade falls. The tallest have their heads out of the top of the picture.
const roomTrees = (seed, deep) => { const out = []; for (let i = 0; i < (deep ? 11 : 7); i++) out.push([20 + i * (deep ? 54 : 86) + Math.floor(wildHash(i, 2, seed) * 30), 98 + Math.floor(wildHash(i, 3, seed) * 56), i]); return out; };
// A tree without its leaves, its foot at x, y and h high: a trunk that forks, boughs that fork again, and the twigs
// at their ends; white along the tops of its boughs when snow lies. No two alike (seed).
function roomBareTree(R, x, y, h, bark, sun, seed, snow) {
  const bd = shade(bark, 0.74), bl = shade(bark, 1.3), tw = Math.max(3, Math.round(h / 13)), fork = y - Math.round(h * 0.46), H = (a, b) => wildHash(a, b, 4000 + seed);
  const limb = (x0, y0, ang, len, w, deep, id) => { const x1 = x0 + Math.cos(ang) * len, y1 = y0 - Math.sin(ang) * len, n = Math.max(1, Math.ceil(len));
    if (w < 2) { for (let k = 0; k <= n; k += 2) R(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), 1, 2, bark); return; }
    landLimb(R, Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), w, Math.max(1, w - 2), bark, bd, bl);
    if (snow && w > 2 && Math.abs(Math.cos(ang)) > 0.3) for (let k = 2; k <= n; k += 2) R(Math.round(x0 + (x1 - x0) * k / n) - 1, Math.round(y0 + (y1 - y0) * k / n - w / 2), 2, 1, '#eef3f9');
    for (let j = 0; j < (deep ? 3 : 2); j++) { const t = 0.45 + j * 0.26, side = (j + id) % 2 ? 1 : -1; limb(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, ang + side * (0.45 + H(id * 5 + j, deep) * 0.5), len * (deep ? 0.5 : 0.38) * (1.1 - j * 0.15), deep ? Math.max(2, Math.round(w * 0.5)) : 1, deep - 1, id * 3 + j + 1); } };
  for (let q = 0; q <= y - fork; q++) { const w = q < 5 ? tw + 3 - (q >> 1) : tw, xa = x - (w >> 1); R(xa, y - q, w, 1, bark); R(sun > 0 ? xa : xa + w - 1, y - q, 1, 1, bl); if (w > 3) R(sun > 0 ? xa + w - 1 : xa, y - q, 1, 1, bd); }
  [[0.8, 0.36, 0], [-0.72, 0.38, -3], [0.1, 0.5, -5], [-1.15, 0.26, 6], [1.2, 0.26, 9]].forEach(([a, l, dy], j) => limb(x, fork + dy + 3, Math.PI / 2 + a + (H(j, 1) - 0.5) * 0.3, h * l * (0.9 + H(j, 2) * 0.2), Math.max(2, Math.round(tw * (j === 2 ? 0.7 : 0.5))), 1, j + 1));
}
// One of them, with its foot at x, y: its trunk long under a head that is wider or narrower, rounder or flatter, by which tree it is.
function roomTree(E, R, x, y, h, i, sway) {
  const leaves = roomLeaves(E);
  if (!leaves) return roomBareTree(R, x, y, h, '#3e2c1e', sceneSun, i, E.snow > 0.3);
  landTree(R, x, y, h, leaves[i % 3], sceneSun, sway, { trunk: 0.56 + wildHash(i, 4, 977) * 0.08, wide: 0.25 + wildHash(i, 5, 977) * 0.08, round: 0.56 + wildHash(i, 6, 977) * 0.12, bark: '#3e2c1e' });
}
// The two great trees a way into the wood goes between, for each way out of the room that is such a way: they are
// the wood's, and are painted and kept with it.
function roomWayTrees(Q) {
  const out = [];
  for (const w of Q.V.ways) { if (w.look === 'hatch' || w.look === 'gate') continue; const [x, , mh] = Q.D.doors[w.slot], hw = roomWaySize('camp', w.look, mh)[0] >> 1; for (const sd of [-1, 1]) out.push([x + sd * (hw + 4), 112 + ((x * 7 + sd * 13 + 40) % 34), (x >> 3) + (sd > 0 ? 5 : 0)]); }
  return out;
}
// The wood behind a clearing, its feet at y: a far rank of firs gone pale, the dark under the trees, a nearer rank
// in tiers with the light down one side, what grows at their feet, and over them the great trees of the place, in
// leaf or bare. It is kept as a picture while the air is still, and painted tree by tree, each going over, in a wind.
// deep: more of the great trees, standing closer. Q: the room, for the trees its ways out go between.
function roomWood(E, y, seed, deep, Q) {
  const { T, wx } = E, SE = E.season, sun = sceneSun, gust = wx.gust || 0, snowy = E.snow > 0.3, by = roomWayTrees(Q);
  const far = SE === 3 ? '#66746e' : '#44685a', pal = SE === 3 ? ['#2c3a30', '#3a4a3a', '#4c5c4c'] : ['#22462c', '#2f5a36', '#43804a'], under = SE === 3 ? ['#33382c', '#454a3a', '#585e4a'] : SE === 2 ? ['#4a4420', '#6a6230', '#8a803c'] : ['#234424', '#33602c', '#4c843a'];
  const paint = (R, wind) => {
    for (let i = 0; i < 50; i++) { const tx = i * 12 + (i * 5) % 7, h = 42 + (i * 11) % 24; for (let q = 0; q < h; q += 2) { const w = Math.max(1, Math.round((q / h) * 7)); R(tx - w, y - 8 - h + q, w * 2, 2, far); } }
    R(0, y - 26, 590, 28, pal[0]);
    for (let i = 0; i < 40; i++) { const tx = i * 15 + (i * 7) % 9, h = 44 + Math.floor(wildHash(i, 1, seed) * 36); landPine(R, tx + 4, y + 2, h, pal, sun, wind ? Math.sin(T * 1.1 + i) * gust * 2 : 0, snowy); }
    for (let i = 0; i < 18; i++) landBush(R, 8 + Math.round(wildHash(i, 5, seed) * 574), y + 2, 12 + (i % 3) * 4, 6 + (i % 2) * 3, under, sun, null, seed + i);
    for (const [tx, h, i] of roomTrees(seed, deep).concat(by)) roomTree(E, R, tx, y + 2, h, i, wind ? Math.sin(T * 0.9 + i) * gust * 3 : 0);
  };
  if (gust < 0.03 || SE === 3) landKept(E, 'roomwood|' + seed + '|' + SE + '|' + sun + '|' + snowy + '|' + by.join(), 0, 152, R => paint(R, false)); else paint(E.R, true);      // (in winter too: a bare tree does not go over)
}
// A frond of bracken with its foot at x, y: arching over to either side, the light on the side the sun is.
function roomFern(R, x, y, c, cl, sun) {
  R(x - 1, y - 5, 2, 5, c);
  for (const d of [-1, 1]) [[2, -4], [4, -6], [6, -6], [8, -4], [10, -2]].forEach(([ox, oy], q) => { R(x + d * ox - (d < 0 ? 2 : 0), y + oy, 2, q < 3 ? 3 : 2, (d < 0) === (sun > 0) && q > 0 ? cl : c); });
}
// The floor of a clearing: its grass dark along the wood with the shade of the trees, each great tree's own shade
// lying out from its foot, needles along the wood's edge, the earth trodden bare where they go to and fro, and
// bracken at its sides. trees: the great trees of its wood (roomTrees).
function roomClearing(E, seed, trees) {
  const { R } = E, c = E.ctx(), SE = E.season, sun = sceneSun, H = (a, b) => wildHash(a, b, seed + 1), fern = SE === 3 ? '#8a6a3a' : SE === 2 ? '#a07a34' : '#4a7a3a', fernL = shade(fern, 1.25);
  roomTurf(E, 148, seed, { air: false });
  E.bare(() => {                                   // (trodden earth, and bracken that is walked through)
    const g = c.createLinearGradient(0, 148, 0, 166); g.addColorStop(0, 'rgba(8,26,12,.38)'); g.addColorStop(1, 'rgba(8,26,12,0)'); c.fillStyle = g; c.fillRect(0, 148, 590, 18);
    for (let i = 0; i < 44; i++) R((i * 113 + 9) % 586, 149 + (i * 7) % 7, 2 + (i % 3), 1, i % 3 ? '#6a5236' : '#8a6e48');
    landBlob(R, 300, 172, 252, 14, '#75633f'); landBlob(R, 298, 171, 240, 12, '#84704e'); landBlob(R, 286, 169, 150, 5, '#8e7a56');
    for (let q = 0; q < 60; q++) R(60 + Math.floor(H(q, 1) * 470), 160 + Math.floor(H(q, 2) * 24), 3 + (q % 3), 1, q % 2 ? '#6e5c40' : '#9a8662');
    { const gr = roomGrass(E), grD = shade(gr, 0.8), grL = shade(gr, 1.14); for (let q = 0; q < 90; q++) { const a = q / 90 * Math.PI * 2 + H(q, 6) * 0.06, r = 0.93 + H(q, 7) * 0.12, px = Math.round(300 + Math.cos(a) * 250 * r), py = Math.round(172 + Math.sin(a) * 14 * r); if (px < 2 || px > 586) continue; R(px, py - 1, 3 + (q % 3), 2, gr); R(px, py - 3, 1, 3, grD); R(px + 2, py - 4, 1, 4, grL); } }      // (its edge ragged with the grass)
    for (let q = 0; q < 14; q++) { const px = 80 + Math.floor(H(q, 3) * 420), py = 162 + Math.floor(H(q, 4) * 20); R(px, py, 3, 2, 'rgba(50,38,20,.3)'); R(px + (q % 2 ? 4 : -2), py + 3, 3, 2, 'rgba(50,38,20,.24)'); }      // the prints of feet in it
    for (const [tx, h] of trees || []) landCastTree(E, tx, 150, Math.round(h * 0.3), h, 0.8);
    for (let i = 0; i < 14; i++) roomFern(R, i < 7 ? 4 + i * 8 + Math.round(H(i, 5) * 4) : 528 + (i - 7) * 9 + Math.round(H(i, 5) * 4), 156 + (i * 17) % 30, fern, fernL, sun);
  });
  landAir(E, 148, { far: 0 });
  E.wet(148); landSnow(E, 148, 42);
}
// The edge of the wood: the track going in under the trees, a trunk felled across it, their mark on a pole, and a
// watcher's perch in a tree.
function campVerge(E, R, trees, snow) {
  const H = (x, y) => wildHash(x, y, 953), sun = sceneSun, leaves = roomLeaves(E);
  const green = E.season === 3 ? ['#263b35', '#355244', '#53715c'] : E.season === 2 ? ['#42341f', '#795029', '#bb7a32'] : ['#1b3824', '#27562b', '#558638'];
  // Older trees at the edge, with scars where the lower boughs have been lopped.
  for (const [x, h, i] of trees) {
    const w = Math.round(h / 28), y = 150 - Math.round(h * 0.47);
    landLimb(R, x, y + 9, x - 18, y - 12, 5, 2, '#49301f', '#271c14', '#785035');
    landLimb(R, x + 1, y + 18, x + 14, y + 9, 4, 2, '#463023', '#211813', '#684531');
    R(x + 12, y + 8, 4, 2, '#ab8053');
    for (let j = 0; j < 19; j++) {
      const dx = Math.floor(H(i, j) * (w * 2 - 1)) - w, b = y + Math.floor(H(j, i + 20) * (146 - y));
      R(x + dx, b, 1, Math.min(149 - b, 3 + j % 12), dx * sun < 0 ? '#6c472d' : '#2c1c17');
    }
    if (leaves) {
      // Little sprays of new growth catch the light on the older leaves.
      const tones = leaves[i % 3], top = 152 - h;
      for (let q = 0; q < 31; q++) {
        const a = x + Math.floor(H(i, q + 81) * 62) - 31, b = top + 12 + Math.floor(H(i, q + 114) * 35);
        const c = q % 3 ? tones[2] : shade(tones[0], 0.84);
        R(a, b, 4, 2, c); R(a + sun * 3, b + 2, 3, 1, c);
        if (q % 4 === 1) R(a, b - 1, 2, 1, shade(tones[2], 1.24));
      }
      for (let q = 0; q < 8; q++) {
        const a = x - 26 + q * 7, b = y - 13 + Math.floor(H(q, i + 36) * 15), p = leaves[i % 3];
        landBush(R, a, b, 10 + q % 4 * 2, 10, [shade(p[0], 0.7), p[0], p[1]], sun, null, q);
      }
    }
    for (const d of [-1, 1]) landLimb(R, x + d * 2, 140, x + d * 15, 149, 6, 2, '#483123', '#2a1c14', '#785130');
  }
  for (let i = 0; i < 33; i++) {
    const x = i * 18 + 4, n = 10 + Math.floor(H(i, 51) * 16), y = 147 + i % 4;
    landBush(R, x, y, 25, n, green, sun, null, i);
    for (let q = 0; q < 13; q++) {
      const a = x + Math.floor(H(q, i + 53) * 28) - 14, b = y - Math.floor(H(i, q + 65) * n);
      R(a, b, 2 + q % 2, 1, snow && b < y - n * 0.6 ? '#c9d8e3' : green[q % 3]);
    }
  }
  for (const x of [12, 58, 146, 276, 338, 431, 467, 560, 582]) {
    landRock(R, x, 151, 12 + x % 14, 8 + x % 11, ['#98927b', '#807965', '#675e51', '#4c493d', '#342f2a'], x, sun);
    if (snow) R(x - 4, 143 - x % 11, 8, 2, '#eef4f6');
    roomFern(R, x + 8, 152, green[0], green[2], sun);
  }
}

// The ways branch off the beaten ground. The wheel ruts go right up to the log, the smaller prints round it.
function campTracks(R, doors, snow) {
  const H = (x, y) => wildHash(x, y, 954), dust = snow ? ['#99a5aa', '#b7c1c4', '#ccd5d9', '#eff6fc'] : ['#58432d', '#745b3c', '#90744f', '#ac8d62'];
  for (const [x, , w, , look] of doors) {
    const wet = look === 'stream' || look === 'reeds';
    for (let k = 0; k < 22; k++) {
      const a = x - Math.round(Math.max(0, k - 9) ** 2 * 0.22), b = 148 + k, n = (w >> 1) - 4 + Math.floor(H(x, k) * 4);
      if (k < 15) {
        R(a - n, b, n * 2, 1, dust[1]); R(a - n + 3, b, n * 2 - 7, 1, dust[2]);
        R(a - n - 2, b, 4, 1, dust[k % 3]); R(a + n + 1, b, 3, 1, dust[k % 3]);
      }
      if (look === 'cart' && k >= 13) for (const d of [-1, 1]) R(a + d * 19, b, 4, 1, dust[1]);
      if (!wet && k % 3 === 1) {
        const p = a + (k % 2 ? 4 : -4);
        R(p, b, 3, 2, dust[0]); R(p, b + 2, 3, 1, dust[3]);
      }
      if (wet && k >= 11) R(a + Math.floor(H(k, x) * 14), b, 4, 1, k % 2 ? '#807966' : '#5f5a4c');
    }
  }
  for (const d of [-1, 1]) for (let x = 70; x < 218; x += 3) {
    const y = 170 + d * 8 - Math.round((x - 121) / 24);
    if (H(x, d + 5) > 0.17) R(x, y, 4, 1, dust[1]);
    if (H(x, d + 9) > 0.65) R(x, y + 1, 3, 1, dust[3]);
  }
  for (let q = 0; q < 26; q++) {
    const a = 158 + Math.floor(H(q, 1) * 42), b = 163 + Math.floor(H(q, 2) * 11);
    R(a, b, 3 + q % 3, 1, dust[0]); R(a, b - 1, 2 + q % 3, 1, q % 2 ? '#d7ab6d' : '#ba8547');
  }
}

// Across the road lies a freshly felled tree. One bough still carries needles. The axe has bitten twice at the cut.
function campLog(R, snow) {
  const H = (x, y) => wildHash(x, y, 955), bark = ['#291a14', '#43291b', '#59381f', '#784727', '#975f37', '#ba8050'];
  for (const [x, d, h] of [[95, -1, 10], [115, 1, 7], [132, -1, 19], [160, 1, 13]]) {
    landLimb(R, x, 153, x + d * 9, 152 - h, 7, 3, bark[2], bark[0], bark[4]);
    R(x + d * 9 - 2, 151 - h, 4, 2, '#dfb372');
  }
  for (let i = 0; i < 3; i++) {
    const x = 124 - i * 6, y = 135 - i * 3;
    landLimb(R, x + 5, y + 5, x - 16, y, 3, 1, bark[2], bark[0], bark[3]);
    for (let j = 0; j < 18; j++) {
      const a = x - 18 + j, b = y + Math.round(j / 4);
      R(a, b, 1, 2 + j % 4, j % 2 ? '#1c3929' : '#36592e');
      R(a, b - 2, 1, 3, snow ? '#eef5f8' : j % 2 ? '#60813c' : '#3c6030');
    }
  }
  for (let x = 84; x < 181; x++) {
    const a = 151 - Math.floor((x - 84) / 22) + Math.round(H(x >> 2, 0) * 2);
    R(x, a, 1, 164 - a, bark[0]); R(x, a + 1, 1, 160 - a, bark[2]);
    R(x, a + 1, 1, 4, bark[4]); R(x, a + 1, 1, 1, snow ? '#edf5f8' : bark[5]);
    if (x % 8 === 2) R(x, a + 6, 1, 4, bark[1]);
  }
  for (let q = 0; q < 74; q++) {
    const x = 85 + Math.floor(H(q, 1) * 84), y = 153 + Math.floor(H(q, 2) * 8);
    R(x, y, 2 + q % 8, 1, bark[q % 4]); if (q % 5 === 0) R(x, y - 1, 4, 1, bark[4]);
  }
  for (const [w, h, c] of [[6, 9, bark[0]], [5, 8, '#e0b275'], [4, 6, '#a56034'], [3, 5, '#d59b56'], [2, 3, '#ac6c3b']]) landBlob(R, 179, 155, w, h, c);
  R(182, 160, 3, 2, bark[0]); R(181, 160, 3, 1, bark[5]);
  R(180, 149, 1, 4, bark[2]); R(179, 152, 1, 3, bark[2]); R(175, 157, 3, 1, bark[2]);
  for (let q = 0; q < 19; q++) {
    const x = 111 + Math.floor(H(q, 3) * 51), y = 150 - Math.floor((x - 110) / 26);
    R(x, y, 3, 3, '#394125'); R(x, y - 1, 3, 2, snow ? '#d5e3e8' : '#82933c');
  }
}

// An ox skull and a strip of red cloth mark the road. The loose end streams away from the knot.
function campMark(E) {
  const { R, T } = E, wind = E.wx.gust || 0;
  R(182, 83, 5, 67, '#281912'); R(183, 83, 3, 67, '#6c4728'); R(183, 84, 1, 65, '#b17e4a');
  for (const y of [97, 106, 136]) {
    R(181, y, 7, 4, '#42281b'); R(181, y, 7, 1, '#d3aa68'); R(182, y + 2, 6, 1, '#ad814d');
  }
  for (let i = 0; i < 34; i++) {
    const u = i / 33, x = 182 - i, fold = Math.sin(i / 4 - T * Math.PI * 2);
    const y = 100 + Math.round(u * (7 - wind * 9 + 3 * Math.sin(i / 6 - T * Math.PI)) + fold * u * 2);
    const h = i < 21 ? 10 : i < 27 ? 8 - i % 2 : 3;
    R(x, y, 1, h, fold > 0 ? '#a53825' : '#81241c'); R(x, y, 1, 1, fold > 0 ? '#de7341' : '#be4628');
    if (i < 31) R(x, y + (i < 26 ? h : 7), 1, 1, '#551d1b');
  }
  R(180, 100, 8, 5, '#822319'); R(181, 100, 6, 2, '#c9492b');
  // The horns turn up over the sockets.
  for (const d of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const x = 184 + d * (5 + j), y = 85 - Math.round(j * j / 12), h = 6 - Math.floor(j / 3);
      R(x, y, 1, h + 1, '#2c1d15'); R(x, y, 1, h - 1, j < 7 ? '#d5b987' : '#8b6846'); R(x, y, 1, 1, '#fae2ab');
    }
  }
  for (let j = 0; j < 15; j++) {
    const w = j < 2 ? 5 + j : j < 8 ? 7 : j < 11 ? 13 - j : 3;
    R(183 - w, 83 + j, w * 2 + 3, 1, '#38271e'); R(184 - w, 83 + j, w * 2 + 1, 1, '#b69468'); R(184 - w, 83 + j, w + 2, 1, '#ead7aa');
  }
  R(181, 83, 7, 2, '#fff1c6'); R(183, 86, 2, 8, '#fff1c6');
  for (const x of [178, 187]) { R(x, 88, 4, 3, '#211710'); R(x + 1, 91, 2, 1, '#38271e'); }
  R(183, 95, 1, 2, '#412919'); R(185, 95, 1, 2, '#412919');
}

// The platform is lashed to a fork in the tree. There is a gap in the screen where the ladder comes up.
function campPerch(R, snow) {
  const dark = '#2c1c17', bark = '#604025', lit = '#b58044';
  for (const [a, b] of [[295, 84], [342, 84]]) landLimb(R, 322, 117, a, b, 7, 5, bark, dark, lit);
  for (let j = 0; j < 4; j++) R(312, 110 + j * 2, 20, 1, j % 2 ? '#9c713d' : '#d3ac65');
  R(283, 79, 65, 8, dark); R(284, 80, 63, 4, bark); R(284, 80, 63, 1, lit);
  for (let x = 287; x < 347; x += 7) { R(x, 79, 1, 6, dark); R(x + 1, 81, 1, 1, '#e8b35e'); }
  for (let k = 0; k < 68; k++) {
    const x = 283 + Math.round(k * 0.16), y = 149 - k;
    for (const dx of [0, 11]) { R(x + dx, y, 3, 1, dark); R(x + dx, y, 1, 1, lit); }
    if (k % 8 === 3) { R(x, y, 14, 3, dark); R(x, y, 14, 1, '#c28f56'); }
  }
  R(286, 32, 4, 48, dark); R(287, 34, 2, 46, lit); R(342, 32, 4, 49, dark); R(343, 32, 1, 47, lit);
  // A hide stretched over the windward end of the platform.
  for (let x = 281; x <= 350; x++) {
    const a = Math.abs(x - 321), y = 10 + Math.round(a * 0.53), h = 35 - y + Math.round(wildHash(x >> 2, 3, 956) * 4);
    R(x, y - 1, 1, h + 2, dark); R(x, y, 1, h - 1, x < 321 ? '#7d3c26' : '#592c22');
    if ((x + 2) % 7 < 2) R(x, y + 1, 1, h - 3, x < 321 ? '#9e5431' : '#743925');
    R(x, y, 1, 2, snow ? '#f4f6f4' : '#c1864b');
    if (x % 4 < 2) R(x, y + h - 4, 1, 1, '#dc9856');
  }
  R(283, 37, 66, 3, dark); R(283, 37, 65, 1, lit);
  for (const x of [286, 342]) {
    for (let k = 0; k < 3; k++) R(x - 1, 35 + k * 2, 6, 1, '#e0b873');
    landLimb(R, x + 2, 52, x + (x < 320 ? 15 : -12), 39, 4, 3, bark, dark, lit);
  }
  for (let k = 0; k < 10; k++) {
    R(316 + k, 6 + k, 3, 2, bark); R(325 - k, 6 + k, 3, 2, lit);
  }
}

// He watches the road, glances back into the wood and shields his eyes when he looks out again.
function campWatch(E, snow) {
  const { R, T } = E, t = T % 12, d = t > 7 && t < 10 ? 1 : -1, shadeEyes = d < 0 && t < 5 && E.night < 0.35;
  E.stands(150, { open: true });
  E.P(311, 81, d, { staff: 1, aloft: true, behind: true, tunic: '#ac4b2d', stripe: '#d79347', cloak: '#693328',
    skin: TOWN_SKINS[1], hair: '#301d17', hand: shadeEyes ? [5, -34] : [4, -20], far: [8, -25],
    on: P => {
      P(8, -38, 2, 36, '#92603a'); P(8, -39, 2, 4, '#c1c9cb'); P(8, -41, 1, 2, '#e7e4cf');
      P(7, -35, 4, 2, '#9c3624'); P(9, -33, 2, 4, '#b64928');
      P(-4, -35, 8, 2, '#943323'); P(-5, -34, 2, 5, '#752e22');
    } });
  E.stands();
  // The rail is fixed to the platform in front of him.
  E.stands(150, { open: true });
  for (let x = 303; x < 346; x += 4) {
    const y = 65 + (x % 3) * 2;
    R(x, y, 3, 81 - y, '#382419'); R(x, y, 2, 81 - y, '#875730'); R(x, y, 1, 81 - y, '#bd8c55');
    R(x, y, 3, 1, snow ? '#eef5f7' : '#deb277');
  }
  for (const y of [70, 77]) { R(301, y, 46, 3, '#3a261a'); R(302, y, 44, 1, '#b38953'); }
  for (const x of [304, 324, 342]) for (const y of [70, 77]) { R(x, y, 3, 4, '#6c452a'); R(x, y, 1, 4, '#d7ba7b'); }
  R(270, 52, 21, 3, '#382618'); R(271, 52, 19, 1, '#a37a46'); R(275, 55, 1, 6, '#261b14');
  if (E.night > 0.2) { saltLantern(E, 275, 65); E.heat(275, 65, 9, 15, 0.2); E.lamp(275, 65, 150); }
  else { R(272, 60, 7, 10, '#41291d'); R(273, 62, 5, 6, '#ac885e'); R(275, 62, 1, 6, '#684427'); }
  E.stands();
}

// A little water seeps into the ruts where a way follows the stream. The larger stones break the reflection.
function campFord(E, x) {
  const { R, T } = E;
  E.bare(() => {
    for (let k = 0; k < 9; k++) {
      const a = x - 12 - Math.round(k * k * 0.21), y = 161 + k, w = 23 - k * 2;
      R(a - 2, y, w + 4, 1, '#554831'); R(a, y, w, 1, k < 4 ? '#56798a' : '#57717b');
      if ((k + Math.floor(T * 4)) % 4 === 0) R(a + 2, y, 4, 1, '#b3c4bb');
      E.water(a, y, w, 1, { k: 0.24 });
    }
    E.water(x - 6, 148, 10, 13, { k: 0.2 });
    for (const [dx, dy] of [[-12, 165], [-4, 167], [8, 163]]) {
      R(x + dx, dy, 6, 3, '#514c40'); R(x + dx + 1, dy, 4, 1, '#b1a88c');
    }
  });
}

roomAdd('room_camp_mouth', 'camp', { doors: [[236, 148, 60], [376, 148, 60], [512, 148, 60]], stand: [410, 174] }, (E, Q) => {
  const { R, T } = E, trees = roomTrees(951, false), sun = sceneSun, snow = E.snow > 0.3, leaves = roomLeaves(E);
  const doors = Q.V.ways.map(({ slot, look }) => {
    const [x, y, high] = Q.D.doors[slot];
    return [x, y, ...roomWaySize('camp', look, high), look];
  });
  roomWood(E, 148, 951, false, Q);
  roomClearing(E, 952, trees.concat(roomWayTrees(Q), [[322, 124]]));
  E.bare(() => {
    landKept(E, 'camp-verge|' + E.season + '|' + sun + '|' + snow, 0, 154, put => campVerge(E, put, trees, snow));
    landKept(E, 'camp-tracks|' + doors.join() + '|' + snow, 148, 42, put => campTracks(put, doors, snow));
    landCast(E, 84, 164, 101, 15); landCast(E, 182, 150, 5, 67);
  });
  if (leaves) landTree(R, 322, 150, 139, leaves[1], sun, Math.sin(T * 0.9) * (E.wx.gust || 0) * 3, { trunk: 0.7, wide: 0.32, round: 0.6, bark: '#3e2c1e' });
  else roomBareTree(R, 322, 150, 139, '#3e2c1e', sun, 41, snow);
  landKept(E, 'camp-perch|' + snow, 0, 151, put => campPerch(put, snow));
  campMark(E);
  Q.ways();
  for (const [x, , , , look] of doors) if (look === 'stream' || look === 'reeds') campFord(E, x);
  campWatch(E, snow);
  Q.people.push([164, () => campLog(R, snow)]);
});
// A hollow of trampled bracken between the outer fires.
// Each frond arches away from the root. The leaflets are longest in the middle and turn down with the tip.
function campFrond(R, x, y, d, w, h, tones, snow) {
  const [dark, green, light, tip] = tones, n = Math.max(h, w), fall = Math.round(h * 0.68);
  for (let j = 0; j <= n; j++) {
    const t = j / n, a = x + d * Math.round(w * t * t), b = y - Math.round((h + fall) * t - fall * t * t * t);
    if (j > 3 && j < n && j % 2 === 0) {
      const len = Math.round(Math.sin(t * 3) * 3) + 1, up = t < 0.7 ? -1 : 0;
      for (let k = 1; k <= len; k++) {
        const lift = Math.round(k * t);
        R(a - d * k, b + up - lift, 2, 2, dark);
        R(a - d * k, b + up - lift, 2, 1, snow && t > 0.55 ? '#ecf1f1' : k === len ? tip : light);
        R(a + d * k, b + up + lift, 2, 2, dark);
        R(a + d * k, b + up + lift, 2, 1, k === len ? light : green);
      }
    }
    R(a, b, 2, 2, dark); R(a, b, 1, 1, j < 5 ? green : light);
  }
}

// Behind the fires the bracken stands as high as a man's belt. At the front of the hollow it lies broken.
function campBracken(R, fern, snow, spring) {
  const H = (i, j) => wildHash(i, j, 963);
  const shadeFern = fern.map(c => shade(c, 0.71));
  for (let i = 0; i < 35; i++) {
    const x = i * 17 + Math.floor(H(i, 0) * 12), y = 147 + i % 5, tones = H(i, 7) < 0.6 ? shadeFern : fern;
    for (const d of [-1, 1]) {
      const h = Math.floor(8 + H(i, d + 2) * 19);
      campFrond(R, x, y, d, 6 + i % 7, h, tones, snow);
      campFrond(R, x, y, d, 13 + i % 5, 7 + h % 6, tones, snow);
    }
    if (spring && H(i, 8) > 0.78) {
      // A new frond, its head still curled.
      const a = x + 2, b = y - 18 - i % 12;
      R(a, b, 1, y - b, '#a3be54'); R(a + 1, b - 2, 4, 2, '#cad96d'); R(a + 5, b, 1, 4, '#adc34d');
      R(a + 2, b + 3, 3, 1, '#a4b54b'); R(a + 2, b + 1, 1, 2, '#c9dc6f');
    }
  }
  for (const x of [10, 39, 92, 191, 225, 266, 357, 386, 420, 515, 576]) {
    const y = 155 + x % 4;
    for (let k = 0; k < 4; k++) roomFern(R, x + k * 6 - 9, y + k % 2, fern[1], fern[2], sceneSun);
    for (const d of [-1, 1]) campFrond(R, x, y, d, 13, 9 + x % 8, fern, snow);
    if (!snow && x % 3 === 2) for (const dx of [0, 6]) {
      const u = x + dx, v = y + (dx ? 2 : 0);
      R(u, v - 5, 2, 5, '#d2ae76'); R(u - 2, v - 5, 6, 2, '#702e1e');
      R(u - 1, v - 7, 4, 3, '#bc4c26'); R(u, v - 7, 2, 1, '#efac59');
    }
  }
  for (let i = 0; i < 62; i++) {
    const x = Math.floor(H(i, 4) * 580), y = 184 + i % 7, d = i % 2 ? -1 : 1;
    if (x < 34 || x > 551) campFrond(R, x, y, d, 13, 12 + i % 11, shadeFern, snow);
    else if (x < 104 || x > 480 || i % 4 === 1) roomFern(R, x, y, fern[0], snow ? '#d8e1eb' : fern[2], sceneSun);
  }
  for (let i = 0; i < 40; i++) {
    const x = 112 + Math.floor(H(i, 5) * 356), y = 160 + Math.floor(H(i, 6) * 23), d = i % 2 ? -1 : 1;
    R(x, y, 8, 1, '#695335');
    for (let k = 0; k < 3; k++) R(x + k * 3, y + (k === 1 ? d : -d), 3, 1, i % 3 ? fern[1] : '#bc9957');
  }
}

// The ash is raked out between the stones. Little chips of charcoal are scattered beyond the ring.
function campAsh(R, x, y) {
  const H = (i, j) => wildHash(x + i, j, 964);
  landBlob(R, x, y, 23, 6, '#59432e'); landBlob(R, x, y, 17, 4, '#8f8067');
  for (let i = 0; i < 42; i++) {
    const a = x + Math.floor(H(i, 0) * 52) - 26, b = y + Math.floor(H(i, 1) * 13) - 5;
    R(a, b, 1 + i % 3, 1, i % 3 ? '#352c24' : '#b6a289');
  }
}

// The forked sticks stand on the far side of the fire. The stew comes to the boil just under the rim.
function campKettle(E, x, y) {
  const { R, T } = E;
  for (const d of [-1, 1]) {
    const a = x + d * 17;
    landLimb(R, a, y, x + d * 13, y - 40, 4, 2, '#794729', '#352019', '#bc8450');
    landLimb(R, x + d * 14, y - 32, x + d * 18, y - 39, 3, 2, '#62331c', '#352019', '#bd7c44');
    R(a - 3, y - 4, 7, 4, '#40322b'); R(a - 2, y - 5, 4, 2, '#918673');
  }
  R(x - 22, y - 36, 44, 4, '#2e1c15'); R(x - 22, y - 36, 44, 2, '#b07942');
  for (const a of [x - 16, x + 14]) for (let j = 0; j < 3; j++) R(a - 2, y - 38 + j * 3, 5, 1, '#f0bb71');
  for (let i = 0; i < 6; i++) {
    R(x - 1, y - 37 + i * 3, 3, 4, '#221d1b'); R(x - 1, y - 37 + i * 3, 1, 2, '#c9b490');
  }
  y += 6;
  for (const d of [-1, 1]) landLimb(R, x, y - 26, x + d * 9, y - 19, 1, 1, '#594d45', '#17161b', '#bbc0b5');
  R(x - 10, y - 19, 21, 7, '#19171d'); R(x - 8, y - 12, 17, 3, '#201d24'); R(x - 5, y - 9, 11, 1, '#cc6731');
  R(x - 8, y - 17, 15, 5, '#413942'); R(x - 7, y - 17, 3, 4, '#76696a'); R(x - 7, y - 12, 15, 1, '#78372b');
  R(x - 6, y - 10, 13, 1, '#c1592a'); R(x - 11, y - 20, 23, 2, '#1a1516'); R(x - 9, y - 20, 19, 1, '#bcb5a2');
  R(x - 8, y - 21, 17, 1, '#743726');
  for (let i = 0; i < 3; i++) {
    const t = (T * 1.7 + i * 0.63) % 1;
    if (t < 0.6) R(x - 6 + 5 * i, y - 21 - Math.round(t * 3), 2, 1, '#ecb763');
  }
  beaconSmoke(E, x - 3, y - 23, 28, 0.7, '#fff1d1');
}

// The two fires burn down to coals under the logs. The nearer stones pick up their light on the inside.
function campPit(E, x, y, cook) {
  const { R, T } = E;
  for (let i = 0; i < 4; i++) {
    const a = x - 6 + i * 4;
    R(a, y - 7, 4, 5, '#342921'); R(a, y - 8, 4, 2, '#89806f'); R(a + 1, y - 6, 3, 2, '#c57434');
  }
  R(x - 6, y - 3, 16, 5, '#291b13'); R(x - 5, y - 3, 14, 2, '#ad3515');
  for (const d of [-1, 1]) {
    const a = x + d * 5;
    for (let i = 0; i < 6; i++) {
      const b = a - d * i;
      R(b, y - 7 + i, 3, 3, '#432316'); R(b, y - 7 + i, 3, 1, '#ad5c23');
    }
    R(a, y - 7, 3, 2, '#dfa053');
  }
  for (let j = 0; j < 7; j++) R(x - 5 + j * 2, y - 2 + j % 2, 2, 1, Math.sin(T * 7 + j) > 0 ? '#ffb024' : '#da4412');
  E.flame(x - 3, y - 3, 9); E.flame(x + 5, y - 3, 7); E.flame(x + 1, y - 3, cook ? 13 : 18);
  for (let i = 0; i < 4; i++) {
    const a = x - 6 + i * 4, b = y + (i === 1 || i === 2 ? 1 : -1);
    R(a, b, 4, 3, '#342926'); R(a + 1, b, 3, 2, '#746357'); R(a, b - 1, 3, 1, '#f29c59');
  }
  E.fire(x + 1, y - 7, 28);
  E.glow(x + 1, y - 6, 42 + Math.round(4 * Math.sin(T * 7 + x)));
  if (!cook) beaconSmoke(E, x, y - 17, 52, 0.62, '#c8b59d');
}

// The camp left its bedding where it lay. A spear with a scrap of red wool stands over one of the rolls.
function campBedding(R, x, y, spear) {
  if (spear) {
    R(x + 7, y - 46, 2, 46, '#432819'); R(x + 7, y - 43, 1, 43, '#d79953');
    for (let j = 0; j < 9; j++) {
      const w = Math.min(2, Math.floor(j / 2), 9 - j);
      R(x + 8 - w, y - 53 + j, w * 2 + 1, 1, '#615953'); R(x + 8 - w, y - 53 + j, w + 1, 1, '#e2e1cd');
    }
    R(x + 6, y - 43, 4, 4, '#9d3020'); R(x + 9, y - 41, 2, 9, '#c44929'); R(x + 10, y - 35, 2, 6, '#80301f');
  } else {
    R(x - 9, y - 5, 6, 5, '#433731'); R(x - 8, y - 4, 3, 3, '#ad9682'); R(x - 9, y - 5, 6, 1, '#dfc599');
    R(x + 17, y - 9, 13, 10, '#3c241a'); R(x + 19, y - 11, 9, 3, '#6a4126'); R(x + 18, y - 8, 11, 7, '#82512a');
    R(x + 18, y - 8, 11, 3, '#b47a42'); R(x + 23, y - 7, 2, 6, '#482f20'); R(x + 23, y - 5, 2, 2, '#e2b357');
  }
  R(x - 1, y - 6, 23, 7, '#31231b'); R(x, y - 5, 21, 5, spear ? '#974633' : '#426361');
  R(x + 1, y - 6, 20, 2, spear ? '#c5744a' : '#709389');
  for (const dx of [4, 15]) { R(x + dx, y - 7, 2, 8, '#4a3223'); R(x + dx, y - 6, 2, 2, '#dfad69'); }
  R(x, y - 5, 4, 5, '#d0b786'); R(x + 1, y - 4, 2, 3, '#705235');
}

roomAdd('room_camp_0', 'camp', { doors: [[150, 148, 60], [316, 148, 60], [486, 148, 60]], stand: [404, 174], fire: [250, 172] }, (E, Q) => {
  const { R } = E, trees = roomTrees(961, true), snow = E.snow > 0.3;
  const fern = [['#153823', '#34632a', '#75a438', '#b1cc57'], ['#123425', '#285736', '#539033', '#9bbe43'],
    ['#472617', '#894621', '#c47a28', '#ebaf49'], ['#362e26', '#66503a', '#977c54', '#c09f78']][E.season];
  roomWood(E, 148, 961, true, Q); roomClearing(E, 962, trees.concat(roomWayTrees(Q)));
  E.bare(() => {
    landKept(E, 'bracken|' + E.season + '|' + sceneSun + '|' + snow, 0, 190, put => {
      campVerge(E, put, trees, snow);
      campBracken(put, fern, snow, E.season === 0);
      campAsh(put, 66, 164); campAsh(put, 542, 166);
    });
    landCast(E, 196, 158, 22, 6); landCast(E, 452, 181, 30, 10);
  });
  if (E.season !== 3) {
    const wind = a => (E.wx.gust || 0) * (1 + Math.sin(E.T * 2.3 + a * 0.25)) * 2;
    for (const [x, h, i] of trees) if (i % 3 !== 1) roomIvy(R, x - 6, 144 - Math.round(h * 0.47), 21 + i * 2, 13, E.season, sceneSun, wind);
  }
  Q.ways();
  Q.people.push([154, () => campKettle(E, 542, 154), { open: true }],
    [164, () => campPit(E, 66, 164, false)], [166, () => campPit(E, 542, 166, true)],
    [158, () => campBedding(R, 196, 158, true), { open: true }], [181, () => campBedding(R, 452, 181, false), { open: true }]);
});
// A row of lean-tos beside a midden. The hides run from poles at the back down to a beam in the forks of
// two saplings. The lashings pull the hides tight over each rafter, and the spaces between them sag.
function campHide(R, x, y, i, snow) {
  const H = (a, b) => wildHash(a, b, 973 + i), dark = '#2f1e19';
  const [base, fold, lit, seam] = [['#98522f', '#6c351f', '#b96f43', '#df9c61'], ['#976b3b', '#704526', '#bd8950', '#dcb373'],
    ['#825739', '#563621', '#aa7449', '#d4965f']][i];
  const top = y - [19, 27, 21][i], slope = [4, -5, 2][i], lean = [9, -5, -7][i];
  // The back beam is shorter. One side of the lean-to catches more light than the other.
  const edge = (j, v) => x + j + Math.round((lean + (32 - j) * 0.21) * (1 - v));
  for (const j of [-2, 66]) {
    const a = edge(j, 0), b = top + (j < 0 ? 0 : slope);
    R(a - 1, b - 5, 3, 148 - b, dark); R(a, b - 5, 2, 148 - b, '#885438');
    R(a, b - 5, 2, 1, snow ? '#f2f5f8' : '#e5aa62');
    landLimb(R, a, b - 1, x + j, y + 4, 4, 4, base, dark, seam);
  }
  for (let j = -2; j <= 66; j++) {
    const k = (j + 16) % 16, sag = Math.round(Math.sin(Math.PI * k / 16) * 3);
    const a = top + Math.round(slope * j / 64) + sag, b = y + sag + Math.floor(H(j >> 2, 5) * 3);
    const c = k < 2 || k > 13 ? lit : k < 6 || (i === 2 && j < 32) ? base : fold;
    const cap = snow ? 2 + Math.round(H(j >> 2, 4) * 4) : 0;
    const lip = j < 0 || j > 64 ? 0 : (j % 8) < 5 ? 1 : 3;
    for (let h = a - 1; h <= b + 2 + lip; h++) {
      const x0 = edge(j, clamp((h - a) / (b - a), 0, 1)), t = h - a;
      let col = k === 1 ? seam : k ? c : dark;
      if (k === 15 && !(t % 4)) col = '#f2c48c';
      if (h === b || h === b + 2) col = fold;
      if (snow && (t < cap || (k > 4 && k < 13 && h === b - 3))) col = '#c2d3dc';
      if (t < 2) col = snow ? '#edf6fa' : seam;
      if (h < a || h === b + 2 + lip || j === -2 || j === 66) col = dark;
      R(x0, h, 2, 1, col);
    }
  }
  // A lighter piece sewn over a tear.
  const px = x + [26, 34, 6][i], py = y - 10;
  R(px, py, 10, 8, dark); R(px, py, 9, 7, i === 0 ? '#c28b54' : '#9a4729');
  for (let k = 0; k < 3; k++) for (const j of [0, 6]) R(px + 1 + k * 3, py + j, 1, 2, '#edc285');
  for (const u of [x + 3, x + 60]) {
    R(u - 1, y - 7, 4, 157 - y, dark); R(u, y - 7, 2, 156 - y, '#81512c');
    R(u - sceneSun, y - 7, 1, 156 - y, '#b47d42');
    landLimb(R, u, y + 4, u + (u === x + 3 ? 6 : -6), y - 5, 3, 2, '#81512c', dark, '#d6a86a');
    R(u - 1, y - 7, 4, 1, snow ? '#d2e4ec' : '#e2b173');
  }
  R(x - 2, y + 3, 69, 4, dark); R(x - 1, y + 3, 67, 2, '#86532c'); R(x, y + 3, 65, 1, '#bb864f');
  for (const u of [x + 3, x + 60]) for (let k = 0; k < 4; k++) {
    R(u - 2, y + 1 + k * 2, 6, 1, '#dbb878'); R(u - 1, y + 2 + k * 2, 3, 1, '#76532d');
  }
}

// Inside, old hides keep the wind off a bed of rushes. Each sleeper has his own woollen cover.
function campPallet(R, x, y, i) {
  const [wool, edge, stripe] = [['#943725', '#c35332', '#f0b756'], ['#2e6266', '#559494', '#dbc88f'], ['#7b4b2c', '#a26c39', '#cda261']][i];
  const H = (a, b) => wildHash(a, b, 976 + i);
  R(x + 3, y, 58, 150 - y, '#181315');
  for (let j = 0; j < 6; j++) {
    const a = x + 6 + 9 * j;
    R(a, y + 7, 8, 133 - y + j % 2, ['#34201a', '#43271d', '#39231d'][j % 3]);
    R(a + 1, y + 11 + j % 4, 2, 126 - y, '#241715');
  }
  for (const d of [-1, 1]) {
    const u = x + (d < 0 ? 24 : 40);
    landLimb(R, u, y + 4, u + d * 18, y + 21, 4, 3, '#714127', '#2b1916', '#936238');
  }
  R(x + 6, 142, 52, 8, '#6d4729'); R(x + 7, 141, 51, 4, '#b47d39');
  for (let k = 0; k < 58; k++) {
    const a = x + 6 + Math.floor(H(k, 0) * 50), b = 141 + Math.floor(H(k, 1) * 9);
    R(a, b, 2 + k % 3, 1, ['#d2a457', '#865626', '#e6c678'][k % 3]);
  }
  const a = x + (i === 1 ? 22 : 12);
  R(a - 1, 136, 34, 10, '#241916'); R(a, 136, 32, 8, wool); R(a + 1, 135, 30, 3, edge);
  for (const k of [3, 6, 24, 27]) {
    R(a + k, 136, 1, 8, stripe); R(a + k, 143, 2, 3, stripe);
  }
  for (let k = 0; k < 5; k++) R(a + 9 + k * 3, 139 + k % 2, 2, 2, edge);
  const b = x + (i === 1 ? 11 : 44);
  R(b, 137, 10, 6, '#695139'); R(b, 136, 10, 5, '#c7a675'); R(b + 1, 135, 7, 2, '#f6d79c');
  if (i === 0) {
    for (const p of [x + 29, x + 37]) {
      R(p, y + 6, 1, 14, '#bc9352'); R(p - 2, y + 17, 5, 6, '#7e4926'); R(p - 1, y + 17, 3, 2, '#d9b36e');
      R(p - 3, y + 19, 7, 2, '#a66c38');
    }
  }
  if (i === 2) {
    // A round buckler on a thong. A nick in the rim runs into the red paint.
    R(x + 45, y + 3, 2, 10, '#c3a873');
    const u = x + 46, v = y + 19;
    for (const [r, c] of [[10, '#1d1616'], [9, '#ca9652'], [8, '#732a20'], [5, '#983a2a'], [3, '#433939'], [2, '#96918a']]) landBlob(R, u, v, r, r, c);
    R(u - 1, v - 1, 2, 1, '#f5e6c4'); R(u + 4, v - 8, 2, 4, '#4d2b26');
    for (const d of [-1, 1]) { R(u + d * 6, v, 2, 1, '#e9bb6c'); R(u, v + d * 6, 1, 2, '#e9bb6c'); }
  }
}

// What the camp has thrown out. A split basket has spilled sweepings down the bank and the crows have
// picked the bones clean. One of the pots is in pieces and one lies on its side, its lip chipped.
function campMidden(R, snow) {
  const H = (i, j) => wildHash(i, j, 979);
  for (const [x, y, w, h, c] of [[464, 149, 35, 7, '#34281d'], [462, 146, 31, 8, '#584027'], [472, 141, 21, 9, '#48311f'], [454, 141, 16, 7, '#765738']]) landBlob(R, x, y, w, h, c);
  for (let k = 0; k < 114; k++) {
    const a = 435 + Math.floor(H(k, 0) * 56), b = 135 + Math.round(Math.abs(a - 465) * 0.26 + H(k, 1) * 11);
    R(a, b, 2 + k % 4, 2, ['#2b231d', '#402d1a', '#815a31', '#66452b'][k % 4]);
    if (k % 3 === 0) R(a + 1, b - 1, 3, 1, snow ? '#d3e0e6' : '#a88749');
  }
  for (let k = 0; k < 13; k++) {
    const a = 464 + (k >> 2), b = 124 + k;
    R(a - 1, b, 17, 1, '#392719'); R(a, b, 15, 1, k % 2 ? '#ac713a' : '#79532e');
    for (let j = 0; j < 3; j++) R(a + j * 6, b, 2, 1, '#d6a362');
  }
  R(463, 123, 17, 2, '#b48047'); R(464, 123, 15, 1, snow ? '#eff5fa' : '#ddad65');
  R(468, 130, 6, 7, '#352417'); R(466, 128, 5, 2, '#392316'); R(471, 133, 6, 1, '#8e5f2e');
  for (const [a, b] of [[438, 148], [454, 137], [468, 149], [481, 143]]) {
    R(a, b, 9, 2, '#947d56'); R(a, b, 8, 1, '#eee0bd');
    for (const k of [0, 7]) { R(a + k, b - 1, 2, 4, '#d5be90'); R(a + k, b - 1, 2, 1, '#f5e4c3'); }
  }
  R(450, 144, 11, 7, '#70311d'); R(448, 145, 14, 4, '#b95029'); R(450, 144, 10, 2, '#d37d41');
  R(459, 145, 5, 4, '#9c4322'); R(463, 144, 2, 6, '#e69854'); R(464, 146, 1, 3, '#502419');
  for (const [a, b] of [[435, 146], [446, 154], [464, 151], [477, 141], [488, 148]]) {
    R(a, b, 5, 2, '#9b4222'); R(a + 2, b - 1, 2, 2, '#d67742'); R(a, b - 1, 2, 1, '#eea760');
  }
  for (let i = 0; i < 19; i++) R(467 + Math.round(H(i, 6) * 11), 135 + Math.round(H(i, 7) * 11), 2, 1, '#cb9c4e');
}

// One bird pecks at the bones. The other hops up onto the basket, then back down for the grain.
function middenBird(T) {
  const t = T % 8, u = clamp(Math.min((t - 2) * 2, (6 - t) * 2), 0, 1);
  return [486 - Math.round(13 * u), 139 - Math.round(16 * u + 10 * Math.sin(Math.PI * u))];
}
function middenCrows(E) {
  const { R, T } = E;
  landFaint(E, landBy(E.night, 0.5), () => {
    const [x, y] = middenBird(T);
    battleCrow(R, T, 449, 136, 0, false);
    battleCrow(R, T, x, y, 1, false);
    if (x > 473 && x < 486) {
      for (let k = 0; k < 6; k++) {
        R(x - k, y - 6 - k, 5, 2, '#1f1822'); R(x - k + 1, y - 6 - k, 3, 1, '#504a61');
      }
    }
  });
}

// The pack has burst at the seam and a trail of barley runs out across the dirt.
function campStores(R, snow) {
  saltSack(R, 111, 150); saltSack(R, 120, 151);
  R(115, 146, 14, 6, '#845633'); R(115, 146, 13, 4, '#c19154'); R(116, 146, 12, 1, '#f4d28a');
  R(127, 147, 3, 3, '#483120');
  for (let i = 0; i < 22; i++) {
    const a = 126 + Math.floor(wildHash(i, 4, 980) * 19), b = 149 + Math.floor(wildHash(i, 7, 980) * 7);
    R(a, b, 2, 1, i % 3 ? '#dcb963' : '#94612f');
  }
  // The water jar leans against the last post, its stopper still in.
  roomJar(R, 315, 150, -3, sceneSun, '#b55d32');
  R(310, 119, 4, 2, '#593524'); R(309, 119, 6, 1, snow ? '#eef3f4' : '#d09258');
  R(308, 132, 12, 2, '#ce995a'); R(309, 132, 10, 1, '#f0c589');
  saltSack(R, 302, 151);
}

// A strip of blanket hangs from a peg. As the wind catches it the free end lifts, with the tassels on it.
function campRag(E, x, y, long, wool, edge) {
  const { R, T } = E, gust = E.wx.gust || 0;
  for (let j = 0; j <= long; j++) {
    const u = j / long, wave = Math.sin(T * 3 - u * 5 + x), swing = u * (gust * (7 + wave * 3) + wave * 1.3);
    const a = x + Math.round(swing), b = y + j - Math.round(u * gust * 3);
    R(a - 1, b, 9, 1, '#301b17'); R(a, b, 7, 1, wool); R(a + 1, b, 2, 1, edge);
    if (j === long - 4 || j === long - 2) R(a, b, 7, 1, '#e5b76a');
    if (j === long) for (let k = 0; k < 4; k++) R(a + 2 * k, b + 1, 1, 2 + k % 2, edge);
  }
  R(x + 2, y - 2, 3, 4, '#57321c'); R(x + 2, y - 2, 2, 2, '#d29f64');
}

// The hook is fast in the beam. The empty pot swings a little on its chain.
function campHook(E) {
  const { R, T } = E, lean = Math.sin(T * 2.7) * (0.08 + (E.wx.gust || 0) * 0.21);
  const x = 225 + Math.round(lean * 17);
  for (let k = 0; k < 6; k++) {
    const a = 225 + Math.round(lean * k * 3);
    R(a - 1, 101 + k * 3, 3, 4, '#1a1414'); R(a, 101 + k * 3, 1, 2, '#b0a58f');
  }
  for (const d of [-1, 1]) for (let k = 0; k < 6; k++) R(x + d * k, 118 + k, 2, 2, '#766655');
  R(x - 7, 123, 15, 2, '#908575'); R(x - 6, 125, 13, 6, '#3e3940'); R(x - 4, 131, 9, 1, '#231e22');
  R(x - 4, 126, 2, 4, '#695f5d'); R(x - 4, 126, 1, 2, '#c7b7a3');
}

roomAdd('room_camp_1', 'camp', { doors: [[60, 148, 56], [372, 148, 56], [540, 148, 56]], slots: [[], [1], [1, 2], [0, 1, 2]], stand: [404, 176], fire: [300, 174], find: [226, 160] }, (E, Q) => {
  const { R } = E, snow = E.snow > 0.3, trees = roomTrees(971, false);
  roomWood(E, 148, 971, false, Q); roomClearing(E, 972, trees.concat(roomWayTrees(Q)));
  E.bare(() => {
    landKept(E, 'lean-tos|' + E.season + '|' + sceneSun + '|' + snow, 0, 158, put => {
      campVerge(E, put, trees, snow);
      for (let i = 0; i < 3; i++) {
        const x = 106 + i * 70, y = [104, 97, 103][i];
        campPallet(put, x, y, i); campHide(put, x, y, i, snow);
      }
      campStores(put, snow); campMidden(put, snow);
    });
    for (const x of [109, 179, 249]) landCast(E, x, 150, 60, 46);
    landCast(E, 438, 151, 50, 14);
  });
  E.stands(150, { open: true });
  campRag(E, 119, 109, 20, '#912f22', '#ce5332');
  campRag(E, 188, 102, 25, '#235456', '#4b9093');
  campHook(E);
  for (const [x, y] of [[157, 122], [260, 121]]) {
    R(x, y - 13, 1, 9, '#ab8550');
    if (E.night > 0.2) { saltLantern(E, x, y); E.lamp(x, y, 150); E.heat(x, y, 9, 15, 0.2); }
    else { R(x - 3, y - 5, 7, 10, '#3f2b1c'); R(x - 2, y - 3, 5, 6, '#af8e5c'); R(x, y - 3, 1, 6, '#714728'); }
  }
  middenCrows(E);
  E.stands();
  Q.ways();
});
// The wagon park, under the trees. The iron tyre, the wooden rim and the hollow between the spokes
// are all concentric. A wheel at the back is seen in the shade of the bed through the one in front.
function campWheel(R, x, y, r, far, snow) {
  const dark = '#271d19', iron = far ? '#272329' : '#393437', oak = far ? '#422d20' : '#aa6533', lit = far ? '#523722' : '#ea9d51';
  // Eight spokes, with the end of each let into the rim.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, dx = Math.round((r - 2) * Math.cos(a)), dy = Math.round((r - 2) * Math.sin(a));
    landLimb(R, x, y, x + dx, y + dy, 3, 2, dark);
    landLimb(R, x, y - 1, x + dx, y + dy, 2, 1, oak);
    landLimb(R, x, y - 1, x + dx, y + dy, 1, 1, lit);
  }
  for (let k = -r; k <= r; k++) {
    const width = n => Math.round(Math.sqrt(Math.max(0, n * n - k * k)));
    for (const [rad, col] of [[r, iron], [r - 1, k < 0 ? lit : oak], [r - 3, dark]]) {
      const w = width(rad), h = width(rad - (rad === r - 1 ? 2 : 1));
      if (Math.abs(k) > rad) continue;
      if (!h) R(x - w, y + k, 2 * w + 1, 1, col);
      else { R(x - w, y + k, w - h, 1, col); R(x + h + 1, y + k, w - h, 1, col); }
    }
  }
  landBlob(R, x, y, 5, 5, dark); landBlob(R, x, y, 4, 4, oak);
  R(x - 2, y - 3, 5, 5, iron); R(x - 2, y - 3, 5, 1, far ? '#655747' : '#baa486');
  R(x - 1, y - 1, 3, 2, far ? '#452d20' : '#e8ac61');
  if (far) return;
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4;
    R(x + Math.round((r - 2) * Math.cos(a)), y + Math.round((r - 2) * Math.sin(a)), 1, 1, '#f5cc7b');
  }
  for (let j = -8; j <= 8; j++) {
    const b = y - Math.round(Math.sqrt(r * r - j * j));
    if (snow || j * sceneSun < 1) R(x + j, b, 1, snow ? 2 : 1, snow ? '#edf5f7' : '#b9aca0');
  }
}

// The shafts rest on a short trestle. The shoes of the two axles are strapped to the long timbers.
function campAxles(R, x, snow) {
  for (const d of [-1, 1]) {
    const a = x + d * 27;
    campWheel(R, a + 6, 134, 13, true, false);
    R(a - 4, 125, 9, 14, '#31231b'); R(a - 1, 130, 8, 6, '#50301c');
  }
  for (let j = 0; j < 2; j++) {
    const a = x + 62 + j * 5, b = 139 + j * 4;
    landLimb(R, x + 35, 124 + j * 4, a, b, 5, 3, '#6d3c21', '#341f17', '#b07743');
    R(a - 2, b - 1, 6, 3, '#37271f'); R(a - 1, b - 1, 4, 1, '#bf8e58');
  }
  R(x + 59, 140, 4, 10, '#442719'); R(x + 60, 141, 1, 8, '#ac6d3b');
  R(x + 56, 139, 10, 3, '#482a1a'); R(x + 56, 139, 10, 1, snow ? '#dee9ee' : '#e2a45a');
  R(x - 46, 119, 92, 11, '#321f17'); R(x - 44, 120, 87, 6, '#563319');
}

// The near side of the wagon. The tailboard lifts out between two iron straps.
function campRails(R, x, red, snow) {
  const H = (a, b) => wildHash(a, b, x), wood = red ? '#923621' : '#905127', light = red ? '#d66535' : '#cd8e4a';
  R(x - 44, 110, 88, 19, '#351d18');
  for (let j = 0; j < 3; j++) {
    const y = 111 + j * 5;
    R(x - 43, y, 86, 4, wood); R(x - 43, y, 86, 1, light);
    for (let i = 0; i < 9; i++) R(x - 42 + Math.floor(H(i, j) * 76), y + 1 + i % 3, 2 + i % 6, 1, i % 2 ? '#66301e' : light);
  }
  R(x - 46, 126, 92, 2, '#734126'); R(x - 46, 126, 92, 1, '#bd7838');
  for (const dx of [-43, -35, -11, 10, 34, 40]) {
    const a = x + dx;
    R(a, 108, 4, 21, '#312622'); R(a + 1, 109, 2, 18, '#635146');
    for (const y of [111, 117, 124]) R(a + 1, y, 2, 1, '#edbf78');
  }
  R(x - 45, 109, 90, 2, snow ? '#ecf3fa' : '#da9750');
  for (const d of [-1, 1]) {
    const a = x + d * 27;
    campWheel(R, a, 136, 14, false, snow);
    for (let j = 0; j < 5; j++) {
      const b = a + d * 13 - (d > 0 ? j : 0);
      R(b, 146 + j, j + 1, 1, j < 4 ? '#5a3422' : '#301e16'); R(b, 146 + j, 1, 1, '#d3a061');
    }
  }
}

// A linen tilt over bent hazel rods. The end facing the shafts is tied back, with a rolled blanket inside.
function wagonTilt(R, snow) {
  const H = (a, b) => wildHash(a, b, 983), cream = '#ecd296', ochre = '#b88d55', dark = '#664126';
  for (let j = 0; j <= 40; j++) {
    const y = 69 + j, hw = Math.round(17 * Math.sqrt(1 - Math.max(0, 1 - j / 29) ** 2));
    const a = 151 - hw, b = 207 + hw;
    R(a - 1, y, b - a + 3, 1, '#39291e'); R(a, y, b - a + 1, 1, j < 3 ? '#fff1c3' : j < 14 ? cream : j < 31 ? '#d3b474' : '#ad824d');
    if (j >= 2) {
      R(a, y, 3, 1, ochre); R(a + 3, y, 2, 1, cream);
      for (let k = 0; k < 4; k++) {
        const x = a + 1 + k * 14;
        R(x, y, 1, 1, '#8a5e38'); R(x + 1, y, 2, 1, '#ffe1a5');
        R(x + 12, y, 2, 1, ochre);
        if (j > 6 && j % 4 === 0) R(x - 1, y, 2, 1, dark);
      }
    }
    if (j > 1) {
      const w = Math.max(0, hw - 3);
      R(207 - hw, y, 2 * hw, 1, '#886237'); R(207 - w, y, 2 * w, 1, '#39241d');
      if (j >= 10) R(210 - w, y, 2 * w - 5, 1, '#1e1818');
      R(b - 2, y, 3, 1, j < 25 ? '#f6db9c' : '#c59959');
    }
    if (j === 28 || j === 31 || j === 32) R(a, y, 207 - hw - a, 1, '#943922');
  }
  for (let j = 0; j < 55; j++) {
    const x = 152 + j, sag = Math.round(2 * Math.sin((j % 14) / 14 * Math.PI));
    R(x, 68, 1, sag + 1, '#644328'); R(x, 69, 1, sag, '#ffefbc');
    if (snow) {
      R(x, 68, 1, 3 + Math.round(H(j >> 2, 0) * 3), '#c9d8df'); R(x, 68, 1, 3, '#f7fbfe');
    }
  }
  // The tear is darned in a piece of older cloth.
  R(155, 83, 10, 10, '#a77a43'); R(156, 84, 8, 8, '#cd9f65');
  for (let i = 0; i < 3; i++) for (const x of [154, 164]) R(x, 84 + i * 3, 3, 1, '#734523');
  R(198, 103, 21, 7, '#693226'); R(199, 102, 20, 4, '#b34629'); R(201, 102, 18, 1, '#e88546');
  for (const x of [201, 212]) R(x, 102, 2, 7, '#dfaf61');
  for (let k = 0; k < 4; k++) {
    const x = 138 + k * 14;
    R(x - 2, 104, 5, 3, dark); R(x, 105, 1, 8, '#efc079'); R(x - 1, 112, 4, 2, '#533524');
  }
}

// Cross-braced boxes. The same small square nails hold the brace to the lid and the boards to the ends.
function wagonBox(R, x, y, w, h, snow) {
  const top = y - h;
  R(x - 1, top - 1, w + 2, h + 2, '#321f19'); R(x, top, w, h, '#885126');
  for (let j = 2; j < w - 1; j += 4) R(x + j, top + 1, 1, h - 1, '#5c351d');
  for (let i = 0; i < w; i++) {
    const a = x + i, b = top + Math.round((h - 4) * i / w);
    R(a, b, 1, 4, '#62331e'); R(a, b, 1, 2, '#dda564');
    if (snow) R(a, top - 1, 1, 2, '#e6f0f6');
  }
  for (const a of [x, x + w - 3]) {
    R(a, top, 3, h, '#bc7536');
    for (const b of [top + 1, y - 3]) { R(a, b, 2, 2, '#392920'); R(a, b, 1, 1, '#f2d18d'); }
  }
  R(x, top, w, 1, '#efb35e');
}

// The stoppered jars stand upright against the rail. Two ropes cross over the boxes and the bags of meal.
function wagonFreight(R, snow) {
  R(389, 101, 82, 13, '#442714'); R(389, 101, 82, 2, '#916134');
  for (const x of [393, 434, 465]) {
    R(x, 84, 4, 27, '#402517'); R(x + 1, 84, 2, 26, '#976536'); R(x, 83, 4, 2, snow ? '#f6f7f7' : '#cea364');
  }
  for (const x of [448, 461]) {
    const tilt = x === 448 ? -3 : 1;
    roomJar(R, x, 112, tilt, sceneSun, x === 448 ? '#b45229' : '#9e6135');
    R(x + tilt - 2, 80, 4, 3, '#65351b'); R(x + tilt - 2, 80, 4, 1, snow ? '#f2f7fa' : '#d0a261');
    R(x - 6 + tilt, 94, 12, 2, '#632f1d'); R(x - 6 + tilt, 95, 12, 1, '#e7b96c');
  }
  wagonBox(R, 390, 110, 26, 20, false); wagonBox(R, 395, 90, 19, 13, snow);
  for (const [x, y] of [[418, 107], [428, 108], [423, 96]]) {
    saltSack(R, x, y);
    if (snow) R(x + 2, y - 11, 7, 2, '#dce6ed');
  }
  coveCask(R, 433, 110); coveCask(R, 458, 110);
  for (const [a, b, c, d] of [[393, 78, 424, 114], [412, 78, 398, 115], [432, 87, 459, 115], [466, 87, 438, 114]]) {
    landLimb(R, a, b + 1, c, d + 1, 2, 2, '#412618'); landLimb(R, a, b, c, d, 1, 1, '#e6bd70');
  }
}

// The spare wheel leans against a stack of firewood. Fresh cuts show at the ends of the billets.
function wagonTimber(R, snow) {
  for (let j = 0; j < 4; j++) {
    for (let k = 0; k < 4 - j; k++) {
      const x = 355 + 9 * k + j * 4, y = 146 - j * 7;
      R(x - 4, y - 4, 13, 7, '#3b2316'); R(x - 2, y - 4, 11, 3, '#784121');
      R(x - 1, y - 4, 10, 1, snow && k === 3 - j ? '#e7eff5' : '#b77336');
      landBlob(R, x, y, 4, 4, '#d79851'); landBlob(R, x, y, 2, 2, '#8f532d'); R(x - 1, y, 2, 1, '#f5c379');
    }
  }
  campWheel(R, 380, 138, 12, false, snow);
  coveCask(R, 226, 150); saltSack(R, 239, 151);
  if (snow) { R(227, 137, 10, 2, '#d9e6ed'); R(240, 140, 8, 2, '#f2f7f8'); }
  for (let k = 0; k < 32; k++) {
    const x = 341 + Math.floor(wildHash(k, 2, 984) * 46), y = 150 + Math.floor(wildHash(k, 1, 984) * 8);
    R(x, y, 2 + k % 3, 1, '#7c512a'); R(x, y - 1, 2 + k % 3, 1, k % 2 ? '#c19754' : '#e4b16d');
  }
}

// Two pairs of wheel marks turn out of the road. The grass is pressed flat and the snow furrowed.
function wagonRuts(R, snow) {
  for (const x of [157, 407]) for (const d of [-1, 1]) {
    for (let j = 0; j < 84; j++) {
      const b = 147 + Math.round(Math.sqrt(j) * 2.6 + (d > 0 ? 8 : 2)), a = x + j;
      if (wildHash(a, d + 8, 985) < 0.18) continue;
      R(a, b, 2, 2, snow ? '#96a4ab' : '#6e5535'); R(a, b + 2, 2, 1, snow ? '#f7fcff' : '#a18958');
      if (j % 5 === 0) R(a + 3, b - 2, 3, 1, snow ? '#bcc7c8' : '#795f40');
    }
  }
}

// A flap of the tilt blows out from its ties. The lamp hangs from a hook on the last hoop.
function wagonAir(E) {
  const { R, T } = E, gust = E.wx.gust || 0;
  for (let j = 0; j < 23; j++) {
    const t = j / 22, x = 196 - Math.round(4 * t) + Math.round(t * gust * (6 + Math.sin(T * 3 + j * 0.13) * 5));
    R(x, 84 + j, 5, 1, '#6e4b2c'); R(x + 1, 84 + j, 3, 1, j < 8 ? '#c6a36b' : '#f5d691');
    if (j === 8 || j === 9) R(x, 84 + j, 6, 1, '#912d21');
  }
  const swing = Math.sin(T * 2.6) * (1 + gust * 4), x = 228 + Math.round(swing);
  R(220, 93, 10, 3, '#36271b'); R(221, 93, 9, 1, '#ba8452');
  for (let i = 0; i < 8; i++) {
    const a = 228 + Math.round(swing * i / 7);
    R(a, 95 + i, 2, 1, '#37291f'); if (i % 2 === 0) R(a, 95 + i, 1, 1, '#aa966b');
  }
  if (E.night > 0.2) {
    saltLantern(E, x, 108); E.lamp(x, 108, 150); E.heat(x, 108, 9, 15, 0.2);
  } else {
    R(x - 3, 103, 7, 10, '#382619'); R(x - 2, 105, 5, 6, '#987247'); R(x, 105, 1, 6, '#644025');
  }
  campRag(E, 426, 108, 23, '#226262', '#55a5a2');
}

roomAdd('room_camp_2', 'camp', { doors: [[62, 148, 58], [300, 148, 58], [536, 148, 58]], stand: [404, 176], fire: [300, 176], find: [208, 164] }, (E, Q) => {
  const snow = E.snow > 0.3, trees = roomTrees(981, true);
  roomWood(E, 148, 981, true, Q); roomClearing(E, 982, trees.concat(roomWayTrees(Q)));
  E.bare(() => {
    for (const x of [180, 430]) landCast(E, x - 45, 150, 90, x === 180 ? 82 : 73);
    landKept(E, 'wagon-park|' + E.season + '|' + sceneSun + '|' + snow, 0, 190, R => {
      campVerge(E, R, trees, snow); wagonRuts(R, snow);
      for (const x of [180, 430]) {
        landBlob(R, x, 149, 49, 3, '#463624');
        campAxles(R, x, snow);
        if (x === 180) wagonTilt(R, snow); else wagonFreight(R, snow);
        campRails(R, x, x === 180, snow);
      }
      wagonTimber(R, snow);
    });
  });
  E.stands(150, { open: true }); wagonAir(E); E.stands();
  Q.ways();
});
// The leader's fire. Four hides cover the long side of his tent. The two halves of the front
// are tied back at the waist, with a band of dyed wool sewn along the cut edges.
function chiefTent(R, snow) {
  const sun = sceneSun, hide = sun > 0 ? '#b98548' : '#805430', pale = sun > 0 ? '#d8a964' : '#a57945';
  const edge = sun > 0 ? '#f8d384' : '#dca660', dark = '#3b221b';
  landBlob(R, 453, 149, 92, 4, '#453622');
  for (let j = 0; j <= 94; j++) {
    const y = 55 + j, w = Math.round(j * 0.55), a = 486 - w;
    const x = a - 76 + Math.round(Math.sin(j / 30) * 4);
    R(x - 1, y, 487 - x, 1, dark);
    for (let k = 0; k < 4; k++) {
      const l = x + Math.round((a - x) * k / 4), h = x + Math.round((a - x) * (k + 1) / 4);
      R(l, y, h - l, 1, j > 87 ? '#673e25' : k % 2 ? hide : pale);
      R(l, y, 3, 1, '#784528'); R(l + 3, y, 2, 1, edge);
      if ((j + k) % 5 === 0) R(l - 1, y, 4, 1, '#58321d');
      if (j < 4 || j > 69 && j < 78) R(l, y, h - l, 1, j === 71 || j === 76 ? '#ffc069' : '#923322');
      if (snow && j < 5 + Math.round(wildHash(l, 3, 995) * 5)) R(l, y, h - l, 1, j < 5 ? '#fbffff' : '#cad9e0');
    }
    // The door is dark even at noon. Its folds meet at the top and divide over the runner.
    R(a - 2, y, w * 2 + 5, 1, dark);
    R(a, y, w * 2 + 1, 1, j < 30 ? '#b33823' : '#27191a');
    if (j < 30) {
      R(a, y, w + 1, 1, '#ce5329');
      if (j === 26 || j === 28) R(a, y, 2 * w + 1, 1, '#efba5a');
    }
    for (const d of [-1, 1]) {
      const cut = Math.max(0, Math.round(j < 66 ? (j - 29) * 0.78 : 28 - (j - 66) * 0.23));
      const l = d < 0 ? a : 486 + cut, n = w - cut + 1;
      const lit = d === -sun;
      if (j >= 30) {
        R(l, y, n, 1, lit ? '#f3cd86' : '#d39f58');
        R(l + Math.floor(n * 0.35), y, Math.ceil(n * 0.31), 1, lit ? '#d49c50' : '#ad6d37');
        R(l + Math.floor(n * 0.55), y, 2, 1, lit ? '#ffe8aa' : '#f3c372');
        const u = 486 + d * cut - (d < 0 ? 4 : 1);
        R(u, y, 6, 1, '#80231a'); R(u + 1, y, 2, 1, '#cf4221');
        if (j % 5 < 2) R(u + 2, y, 2, 1, '#f5bc58');
        if (j >= 64 && j <= 68) R(l - 1, y, n + 2, 1, j === 65 || j === 67 ? '#e8bd65' : dark);
      }
      const rim = 486 + d * w - 1;
      R(rim, y, 3, 1, snow && j < 49 ? '#edf5f5' : lit ? '#ffde8e' : '#a25f33');
    }
  }
  // The gilded diamond of the gable is repeated in the weaving on the floor.
  for (let j = -6; j <= 6; j++) {
    const w = 6 - Math.abs(j);
    R(486 - w, 72 + j, w * 2 + 1, 1, '#ffcf63');
    if (w > 2) R(488 - w, 72 + j, w * 2 - 3, 1, '#85251c');
  }
  R(474, 124, 23, 18, '#47281e'); R(475, 125, 21, 6, '#823024');
  for (const x of [473, 495]) {
    R(x, 113, 3, 33, '#59341e'); R(x, 113, 1, 26, '#a06a36'); R(x - 1, 113, 5, 3, '#c78939');
  }
  R(472, 136, 27, 4, '#a84727'); R(472, 136, 27, 1, '#e0a458');
  for (let i = 0; i < 15; i++) {
    const w = 10 + (i >> 1), y = 142 + i;
    R(486 - w, y, w * 2 + 1, 1, i > 11 ? '#762920' : '#9b3721');
    for (const d of [-1, 1]) R(486 + d * (w - 2), y, 2, 1, '#efa854');
    if (i === 2 || i === 11) R(486 - w, y, w * 2 + 1, 1, '#e0a652');
    if (i > 2 && i < 11) for (const x of [478, 486, 494]) for (const d of [-1, 1]) R(x + d * (4 - Math.abs(7 - i)), y, 1, 1, '#ffc167');
  }
  for (let i = 0; i < 12; i++) R(469 + 3 * i, 157, 2, 2 + i % 2, '#d1a263');
  for (const [x, y, peg] of [[385, 99, 353], [420, 122, 404], [522, 113, 559]]) {
    landLimb(R, x, y, peg, 149, 2, 2, '#422918'); landLimb(R, x, y, peg, 148, 1, 1, '#e5c58b');
    R(peg - 2, 144, 4, 8, dark); R(peg - 2, 144, 3, 2, '#ba864e'); R(peg - 3, 147, 6, 2, '#c2995e');
  }
}

// The lid of the strongbox is bent over two iron bands. The keyhole sits in a brass hasp.
function chiefChest(R, snow) {
  const iron = '#252129', steel = '#66616a', brass = '#df9536';
  landBlob(R, 552, 150, 24, 3, '#3a2a1b');
  R(531, 132, 42, 19, '#271713');
  for (let j = 0; j < 3; j++) {
    const y = 135 + j * 5;
    R(532, y, 40, 4, '#80401d'); R(532, y, 40, 1, '#c67836');
    R(542 + j * 4, y + 2, 6, 1, '#9e5728');
  }
  for (let j = 0; j < 10; j++) {
    const w = 21 - Math.max(0, 6 - j);
    R(552 - w, 124 + j, 2 * w, 1, '#301c15');
    R(553 - w, 125 + j, 2 * w - 2, 1, j < 4 ? '#c77933' : '#994c22');
    if (j === 1 || j === 5) R(553 - w, 125 + j, 2 * w - 2, 1, '#ecac54');
  }
  R(531, 133, 42, 3, iron); R(532, 133, 40, 1, steel);
  for (const x of [536, 563]) {
    R(x, 125, 5, 25, iron); R(x + 1, 125, 2, 24, steel);
    for (const y of [127, 132, 139, 146]) R(x + 1, y, 2, 2, '#d9b074');
    R(x - 2, 149, 9, 3, iron); R(x - 2, 149, 8, 1, steel);
  }
  R(545, 131, 14, 13, iron); R(546, 132, 12, 10, '#a65d22'); R(547, 132, 10, 8, brass);
  R(546, 132, 12, 2, '#ffdf7c'); R(550, 135, 4, 3, iron); R(551, 138, 2, 3, iron);
  if (snow) { R(534, 124, 35, 3, '#c6d5de'); R(536, 123, 31, 2, '#faffff'); }
}

// A shield faced with leather, the iron rim beaten in at the nails. The lightning is gilded.
function chiefShield(R, x, y, blue, snow) {
  landBlob(R, x, y, 16, 21, '#251a14'); landBlob(R, x, y, 15, 20, '#bd873d');
  landBlob(R, x, y, 13, 18, blue ? '#184044' : '#7f221a');
  landBlob(R, x - sceneSun * 2, y - 3, 10, 14, blue ? '#276266' : '#b5351c');
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI / 7;
    R(x + Math.round(14 * Math.sin(a)) - 1, y + Math.round(19 * Math.cos(a)) - 1, 2, 2, '#f6cf70');
  }
  for (const d of [-1, 1]) {
    landLimb(R, x, y, x + 6 * d, y - 10 * d, 3, 2, '#f6b743');
    landLimb(R, x + d * 6, y - d * 10, x, y - d * 8, 2, 2, '#f6b743');
    landLimb(R, x, y - d * 8, x + d * 4, y - d * 15, 2, 1, '#ffdf76');
  }
  landBlob(R, x, y, 6, 6, '#462719'); landBlob(R, x, y, 5, 5, '#986128');
  landBlob(R, x - sceneSun, y - 1, 4, 4, '#e7a738'); R(x - 2 * sceneSun, y - 3, 2, 2, '#fff7b1');
  if (snow) { R(x - 8, y - 20, 16, 2, '#d4e0e7'); R(x - 5, y - 21, 10, 2, '#ffffff'); }
}

// Three taken helmets, two with the horsehair still on them, set up on spear shafts.
function chiefHelm(R, x, y, crest, snow) {
  const metal = crest ? ['#343038', '#5c5960', '#938e85', '#dbd5bc'] : ['#452719', '#965328', '#cd8939', '#f7cf76'];
  const [dark, dim, shell, light] = metal;
  R(x - 2, y, 5, 150 - y, '#2c1a12'); R(x - 1, y, 3, 149 - y, '#804722'); R(x - 1, y, 1, 148 - y, '#c88b49');
  for (const b of [y + 15, y + 18, 142]) R(x - 3, b, 7, 2, '#c38e4d');
  if (crest) {
    for (let i = -9; i < 14; i++) {
      const h = Math.round(i * i / 10), t = y - 19 + h;
      R(x + i, t, 1, 8, '#301a18'); R(x + i, t + 1, 1, 6, crest);
      R(x + i, t + 1, 1, i % 3 ? 1 : 4, crest === '#96271e' ? '#ee6034' : '#57a4b8');
    }
    R(x - 4, y - 12, 10, 5, '#503323'); R(x - 4, y - 12, 10, 2, '#e6ad4e');
  }
  landBlob(R, x, y, 11, 11, dark); landBlob(R, x, y, 10, 10, dim);
  landBlob(R, x - sceneSun * 2, y - 2, 7, 8, shell); landBlob(R, x - sceneSun * 4, y - 5, 3, 3, light);
  R(x - 9, y, 19, 10, '#231a19'); R(x - 12, y - 2, 25, 4, dark); R(x - 11, y - 2, 23, 2, light);
  R(x - 1, y - 9, 3, 17, '#c38b40'); R(x - 1, y - 9, 1, 16, '#ffdf81');
  for (const d of [-1, 1]) {
    const a = x + 7 * d;
    R(a - 3, y + 2, 7, 10, dark); R(a - 2, y + 2, 5, 9, shell);
    R(a - 1, y + 3, 2, 2, light); R(a - 3 * d, y + 8, 2, 5, dim);
  }
  if (snow) {
    const b = y - (crest ? 19 : 10);
    R(x - 6, b, 13, 2, '#cedce6'); R(x - 4, b - 1, 9, 2, '#f6ffff');
  }
}

function chiefTrophies(R, snow) {
  for (let i = 0; i < 12; i++) {
    const x = 9 + i * 9, y = 90 + Math.floor(wildHash(i, 1, 996) * 12);
    R(x, y, 9, 150 - y, '#352017'); R(x + 1, y, 7, 149 - y, '#734022');
    R(x + 1, y, 2, 146 - y, '#b17841'); R(x + 5, y + 5, 1, 17 + i, '#482c1d');
    for (let j = 0; j < 8; j++) {
      const w = j >> 1;
      R(x + 4 - w, y - 8 + j, 1 + 2 * w, 1, snow && j < 4 ? '#e9f4f7' : '#d0924b');
      R(x + 4, y - 8 + j, 1 + w, 1, '#905426');
    }
  }
  for (const y of [106, 134]) {
    R(5, y, 114, 7, '#382015'); R(5, y, 114, 4, '#824820'); R(5, y, 114, 1, snow ? '#f2ffff' : '#c38d53');
    for (let i = 0; i < 12; i++) R(12 + i * 9, y + 2, 2, 2, '#332427');
  }
  chiefShield(R, 46, 115, true, snow); chiefShield(R, 82, 125, false, snow);
  chiefHelm(R, 214, 95, '#96271e', snow); chiefHelm(R, 245, 81, null, snow); chiefHelm(R, 275, 101, '#21556b', snow);
  chiefShield(R, 245, 123, false, snow);
}

// The forked pennon pulls straight in a gust. Its two tails fly free of one another.
function chiefPennon(E) {
  const { R, T } = E, gust = E.wx.gust || 0;
  R(484, 26, 5, 33, '#2e1d18'); R(485, 26, 2, 32, '#b47332');
  landBlob(R, 486, 24, 4, 5, '#442516'); landBlob(R, 486, 23, 3, 3, '#e29432'); R(485, 21, 2, 2, '#ffde75');
  for (let j = 0; j < 43; j++) {
    const t = j / 42, x = 488 + j, wave = Math.sin(T * 4 - j / 6);
    const y = 30 + Math.round(t * (9 - gust * 13 + wave * 4));
    const h = Math.max(2, 9 - Math.max(0, j - 30));
    for (const d of [-1, 1]) {
      const a = y + (d < 0 ? 0 : 17 - h + Math.round(Math.max(0, j - 32) * Math.cos(T * 3) * 0.22));
      R(x, a, 1, h, wave < 0 ? '#862119' : '#b73420');
      R(x, a + (d < 0 ? 0 : h - 1), 1, 1, '#e8983c');
    }
    if (j >= 6 && j <= 18) {
      const w = 6 - Math.abs(j - 12);
      R(x, y + 8 - w, 1, 2 * w + 1, '#ffc863');
      if (w >= 3) R(x, y + 11 - w, 1, 2 * w - 5, '#84231d');
    }
  }
}

roomAdd('room_camp_heart', 'camp', { stand: [392, 174], fire: [250, 172] }, (E, Q) => {
  const { R } = E, trees = roomTrees(991, false), snow = E.snow > 0.3;
  roomWood(E, 148, 991, false, Q); roomClearing(E, 992, trees.concat(roomWayTrees(Q)));
  E.bare(() => {
    landCast(E, 8, 150, 110, 53); landCast(E, 358, 150, 181, 95); landCast(E, 531, 150, 42, 26);
    for (const x of [184, 214, 245, 275]) landCast(E, x - 3, 150, 6, 65);
    landKept(E, 'chief-tent|' + E.season + '|' + sceneSun + '|' + snow, 0, 161, put => {
      campVerge(E, put, trees, snow); chiefTrophies(put, snow); chiefTent(put, snow); chiefChest(put, snow);
    });
  });
  E.stands(150, { open: true });
  campMark(E); chiefPennon(E);
  R(519, 115, 2, 11, '#4d281a');
  if (E.night > 0.2) {
    saltLantern(E, 520, 131); E.lamp(520, 131, 150); E.heat(520, 131, 9, 15, 0.2);
  } else {
    R(516, 126, 9, 10, '#32221a'); R(518, 128, 5, 6, '#976339'); R(520, 128, 1, 6, '#62361e');
  }
  E.stands();
  Q.ways();
  E.glow(268, 162, 40 + Math.round(3 * Math.sin(E.T * 6)));
  beaconSmoke(E, 269, 151, 46, 0.55, '#c6b197');
  Q.people.push([170, () => { for (let q = 0; q < 10; q++) { const an = q / 10 * Math.PI * 2, sx = Math.round(268 + Math.cos(an) * 15), sy = Math.round(168 + Math.sin(an) * 3); R(sx, sy, 4, 3, '#6a655c'); R(sx, sy, 3, 1, '#8a857a'); } R(256, 166, 24, 3, '#3a2a1c'); R(260, 163, 16, 3, '#5a3a22'); R(262, 164, 3, 1, '#c8582a'); R(271, 165, 3, 1, '#e88a3a'); E.flame(262, 165, 8); E.flame(270, 166, 10); E.flame(276, 165, 7); E.fire(268, 156, E.night > 0.4 ? 40 : 18); }, { deep: 6 }]);      // (his fire: a big one, and gone round)
});
// The hall of Crixos One-Eye. The roof is black with smoke. The braces, the iron collars and
// the cuts of the adze on the posts catch the light of the long fire on the side turned to it.
function hallTimber(R) {
  const H = (a, b) => wildHash(a, b, 996), dark = '#201311';
  R(0, 0, 590, 151, '#190f10');
  for (let i = 0; i < 60; i++) {
    const x = 10 * i, wood = ['#493026', '#56311e', '#603d27', '#503222'][Math.floor(H(i, 1) * 4)];
    R(x, 29, 9, 121, wood); R(x, 32, 1, 117, '#805236'); R(x + 7, 32, 2, 117, '#351f17');
    for (let j = 0; j < 7; j++) {
      const a = x + 2 + Math.floor(H(i, j + 6) * 4), y = 33 + Math.floor(H(i, j + 18) * 100);
      R(a, y, 1, 3 + Math.floor(H(i, j + 41) * 12), j % 3 ? '#3d2219' : '#79472a');
      if (j === 3) { R(a - 1, y, 3, 4, '#281712'); R(a, y, 1, 2, '#94603b'); }
    }
  }
  for (let x = -12; x < 590; x += 21) {
    landLimb(R, x, 26, x + 17, 0, 6, 5, '#41271b', dark, '#6c4028');
    for (let j = 1; j < 6; j++) R(x + 4 * j, 19, 2, 4 + j, '#4f3422');
  }
  for (const y of [21, 104, 140]) {
    R(0, y, 590, 12, dark); R(0, y + 1, 590, 7, '#673b21'); R(0, y + 1, 590, 1, '#a76c36');
    R(0, y + 6, 590, 1, '#472415');
    for (let i = 0; i < 62; i++) {
      const x = Math.floor(H(i, y) * 580);
      R(x, y + 2 + i % 4, 3 + i % 7, 1, '#482717');
      if (i % 2) R(x, y + 2, 2, 2, '#271416');
    }
  }
  for (const x of [23, 164, 293, 411, 570]) {
    const d = x < 292 ? 1 : -1;
    for (const side of [-1, 1]) {
      landLimb(R, x, 63, x + side * 37, 26, 9, 8, '#77401d', dark, '#b87737');
      R(x + side * 32 - 2, 28, 5, 5, '#312021'); R(x + side * 32 - 1, 28, 2, 2, '#c58540');
    }
    R(x - 9, 0, 19, 150, dark); R(x - 7, 0, 15, 148, '#76421f');
    R(x - 4, 0, 9, 145, '#8c5028'); R(x + 6 * d - 1, 0, 3, 145, '#cd8745');
    for (let i = 0; i < 23; i++) {
      const a = x + Math.floor(H(i, x) * 12) - 6;
      R(a, i * 6, 1, 2 + i % 5, i % 4 ? '#61331b' : '#bd753c');
    }
    for (const y of [16, 32, 66, 128, 140]) {
      R(x - 11, y, 23, 8, '#211717'); R(x - 10, y + 1, 21, 5, '#4b3830'); R(x - 10, y + 1, 21, 1, '#a57954');
      for (const dx of [-7, 0, 7]) { R(x + dx - 1, y + 2, 3, 3, dark); R(x + dx - 1, y + 2, 2, 2, '#ce9349'); }
    }
    for (let j = 0; j < 25; j++) {
      const w = Math.abs(j % 12 - 6);
      R(x - 6, 83 + j, 13, 1, '#87291a');
      R(x - w, 83 + j, 2, 1, '#efad4c'); R(x + w, 83 + j, 2, 1, '#efad4c');
    }
  }
}

// The long grey guard hairs of the wolf lie over a pale winter coat. One skin is pegged by the
// paws to the wall. The other lies across the high seat, its head hanging over the left arm.
function hallFur(R, x, y, spread) {
  const edge = '#36261f', grey = '#8f8474', light = '#dfcaa5', shadow = '#605448';
  for (const d of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const a = x + d * (spread ? 24 - k * 5 : 22), b = y + (spread ? 9 + k * 40 : 4 + k * 14);
      landLimb(R, x + d * 7, y + 5 + k * (spread ? 29 : 7), a, b, 7, 4, grey, shadow, light);
      R(a - 3, b - 1, 7, 5, edge); R(a - 2, b, 5, 3, light);
      if (spread) R(a - 1, b, 3, 2, '#211b1a');
    }
  }
  for (let i = 0; i < 21; i++) {
    const a = x + (spread ? 0 : 25) + Math.round(Math.sin(i / 5) * 3), b = y + (spread ? 34 : 12) + i;
    const w = i < 15 ? 4 : Math.ceil((21 - i) / 2);
    R(a - w, b, w * 2, 1, shadow); R(a - w, b, w, 1, i < 13 ? grey : light);
  }
  const h = spread ? 42 : 17;
  for (let j = 0; j < h; j++) {
    const w = (spread ? 16 - Math.round(j * 0.13) : 26) + Math.round(Math.sin(j * 1.6));
    R(x - w - 1, y + j, w * 2 + 2, 1, edge); R(x - w, y + j, w * 2, 1, light);
    R(x - w + 3, y + j, w * 2 - 6, 1, grey);
    const t = spread ? 4 + j % 3 : w - 8;
    R(x - t, y + j, t * 2, 1, j % 4 ? shadow : '#746659');
    for (let k = 0; k < 3; k++) R(x - w + Math.floor(wildHash(j, k, x) * w * 2), y + j, 1, 3, k % 2 ? grey : '#c2b191');
  }
  const a = spread ? x : x - 22, b = spread ? y - 4 : y + 10;
  for (const d of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const p = a + (10 - (j >> 2)) * d, w = 1 + (j >> 2);
      R(p - w, b - 14 + j, 2 * w + 1, 1, edge); R(p - w + 1, b - 14 + j, 2 * w - 1, 1, j < 4 ? grey : '#b18862');
    }
  }
  landBlob(R, a, b + 1, 10, 9, edge); landBlob(R, a, b, 9, 8, grey);
  for (const d of [-1, 1]) {
    landLimb(R, a + d * 8, b, a + 2 * d, b + 8, 3, 3, light);
    landLimb(R, a + 7 * d, b - 4, a + 2 * d, b - 1, 2, 2, shadow);
    R(a + 4 * d - 1, b, 3, 2, edge); R(a + 4 * d, b, 1, 1, '#f9cf77');
  }
  R(a - 3, b + 2, 7, 8, '#e4d1ad'); R(a - 2, b, 5, 8, '#b1a189'); R(a - 2, b + 8, 5, 3, '#201b1b');
}

// Red cloth from the gate tower, with One-Eye's gold mark. Above the chair is the staff of
// the missing eagle, nailed sideways to the wall by the two bronze straps.
function hallSeat(R) {
  const x = 486, dark = '#251514', gold = '#d38b32', pale = '#ffda73';
  for (let j = -44; j <= 44; j++) {
    const fold = Math.sin(j / 3), h = 94 - Math.floor(Math.abs(j) / 3);
    R(x + j, 27, 1, h, fold > 0.6 ? '#ae3322' : fold < -0.4 ? '#68171a' : '#8e201b');
    if (Math.abs(j) === 40 || Math.abs(j) === 43) R(x + j, 27, 1, h, gold);
    if (j % 3 === 0) R(x + j, 26 + h, 1, 4, gold);
  }
  R(x - 48, 24, 97, 4, dark); R(x - 48, 24, 97, 1, gold);
  for (let j = -19; j <= 19; j++) {
    const h = Math.round((19 - Math.abs(j)) * 0.57);
    R(x + j, 43 - h, 1, h * 2 + 1, pale);
    if (h > 2) R(x + j, 46 - h, 1, h * 2 - 5, '#642021');
    if (Math.abs(j) < 7) R(x + j, 37 + Math.abs(j), 1, 13 - 2 * Math.abs(j), gold);
  }
  R(x - 1, 40, 3, 7, dark); R(x, 39, 2, 2, '#fff3ab');
  R(431, 59, 111, 6, dark); R(432, 60, 109, 3, '#a7612a'); R(432, 60, 109, 1, '#ffd480');
  R(535, 54, 5, 15, dark); R(536, 55, 3, 13, gold); R(534, 53, 7, 2, pale);
  for (const a of [432, 445, 524]) {
    R(a - 2, 57, 5, 10, '#5f3319'); R(a - 1, 57, 3, 9, gold); R(a - 1, 58, 2, 2, pale); R(a, 64, 2, 2, dark);
  }
  // Two oak steps. The front of the seat is open under the cushion.
  for (let i = 0; i < 2; i++) {
    const a = 438 - i * 8, b = 134 + i * 8, w = 96 + i * 16;
    R(a, b, w, 8, dark); R(a + 1, b, w - 2, 6, '#764123'); R(a + 1, b, w - 2, 2, '#c38948');
    for (let j = a + 3; j < a + w; j += 15) R(j, b + 3, 2, 2, dark);
  }
  R(455, 72, 63, 62, dark); R(457, 73, 59, 43, '#854622');
  for (let i = 0; i < 6; i++) {
    const a = 462 + i * 9;
    R(a, 76, 2, 36, '#4d2517'); R(a + 2, 76, 1, 36, '#b66c29');
  }
  R(456, 113, 61, 10, '#87201c'); R(458, 114, 57, 4, '#c94522'); R(458, 120, 57, 2, gold);
  for (const d of [-1, 1]) {
    const a = x + 31 * d;
    R(a - 5, 69, 11, 65, dark); R(a - 3, 71, 7, 61, '#94491f'); R(a - 3, 71, 2, 60, '#ed9d45');
    for (const y of [72, 81, 127]) { R(a - 5, y, 11, 5, gold); R(a - 4, y, 9, 1, pale); R(a - 1, y + 2, 3, 2, dark); }
    R(a - 10, 107, 21, 7, dark); R(a - 9, 107, 19, 4, '#ac6426'); R(a - 8, 107, 17, 1, pale);
    landBlob(R, a + 5 * d, 105, 5, 5, gold); landBlob(R, a + 5 * d - 1, 104, 3, 3, pale);
  }
  hallFur(R, x, 85, false);
  for (let j = 0; j < 30; j++) {
    const w = 17 + (j >> 2), y = 122 + j;
    R(x - w, y, w * 2 + 1, 1, j % 8 < 2 ? '#d54a21' : '#8a211a');
    for (const d of [-1, 1]) {
      R(x + d * (w - 3), y, 2, 1, gold);
      R(x + d * Math.abs(j % 14 - 7), y, 2, 1, pale);
    }
  }
}

// The boar skull above the table has both its tusks. The javelins are crossed behind the shield.
function hallWall(R) {
  hallTimber(R);
  hallFur(R, 112, 58, true);
  for (const d of [-1, 1]) {
    const a = 375 + 23 * d;
    landLimb(R, a, 51, 375 - 21 * d, 124, 3, 3, '#351a12');
    landLimb(R, a, 51, 375 - 21 * d, 124, 1, 1, '#d6984c');
    landLimb(R, a, 51, a + d * 6, 41, 5, 1, '#a5a49c', '#474343', '#ffdda1');
  }
  roomShield(R, 64, 80, 18, '#565027', '#bea23c', 1);
  roomShield(R, 375, 84, 21, '#912a1c', '#e49435', 3);
  roomShield(R, 548, 89, 14, '#214357', '#7fa4a7', 0);
  R(186, 47, 45, 49, '#271814'); R(188, 49, 41, 44, '#7b4523');
  for (let i = 0; i < 4; i++) R(190 + 10 * i, 50, 8, 42, '#4c2817');
  for (let j = 0; j < 30; j++) {
    const w = j < 5 ? 7 + j : j < 13 ? 12 : Math.max(5, 13 - Math.round((j - 12) * 0.9));
    R(208 - w, 55 + j, w * 2 + 1, 1, '#a17d54');
    R(210 - w, 55 + j, w * 2 - 5, 1, '#eacb91'); R(206, 55 + j, 4, 1, '#fff2bf');
  }
  for (const d of [-1, 1]) {
    landBlob(R, 208 + d * 7, 65, 3, 4, '#271914');
    R(207 + d * 2, 81, 2, 3, '#45261b');
    landLimb(R, 208 + d * 3, 81, 208 + d * 13, 78, 4, 3, '#edd595', '#ad854e', '#fff4bf');
    landLimb(R, 208 + d * 13, 78, 208 + d * 15, 69, 3, 1, '#fff3bb');
  }
  R(204, 85, 9, 2, '#a68057'); R(206, 86, 5, 2, '#e9c990');
  hallSeat(R);
}

// The guards have left their board in a hurry. Cups, a torn loaf and the knife are still on it.
function hallBoard(R) {
  const iron = '#2b1b17';
  for (const x of [50, 126, 206]) {
    for (const d of [-1, 1]) landLimb(R, x + d * 7, 126, x - d * 8, 148, 5, 5, '#824622', iron, '#b07537');
    R(x - 10, 147, 21, 3, iron);
  }
  R(36, 123, 184, 8, iron); R(37, 123, 182, 5, '#945026'); R(37, 123, 182, 2, '#d99850');
  R(46, 138, 158, 5, iron); R(47, 138, 156, 2, '#99562a'); R(48, 138, 154, 1, '#bd8543');
  for (const x of [54, 130, 195]) { R(x, 142, 6, 8, iron); R(x + 1, 142, 3, 7, '#764023'); }
  for (const x of [63, 104, 159, 199]) {
    R(x, 115, 8, 6, '#62311b'); R(x + 1, 116, 5, 5, '#bb722b'); R(x, 115, 8, 1, '#ffdc77');
    R(x + 2, 121, 4, 2, '#7a451a'); R(x, 122, 8, 1, '#e1ac4b');
  }
  landBlob(R, 84, 115, 7, 9, '#9e4827'); R(80, 103, 7, 7, '#b25b28'); R(79, 103, 9, 2, '#e19851');
  R(89, 108, 5, 9, '#814424'); R(90, 110, 2, 5, '#472417'); R(78, 114, 12, 2, '#efbb6c');
  landBlob(R, 134, 121, 16, 3, '#b69466'); landBlob(R, 134, 118, 11, 5, '#a75c23');
  landBlob(R, 134, 117, 10, 4, '#da9443');
  for (let i = 0; i < 3; i++) landLimb(R, 127 + i * 5, 117, 130 + i * 5, 114, 2, 1, '#ffd177');
  landLimb(R, 174, 122, 183, 113, 2, 3, '#cdcbc3'); landLimb(R, 183, 113, 189, 107, 3, 3, '#502817');
  for (const x of [223, 237]) coveCask(R, x, 150);
  coveCask(R, 230, 138);
}

// Two high slits let in the light above the hearth. The cups of the oil lamps hang from
// the tie beam on short chains. Their flames stay in the shelter of the roof.
function hallLight(E) {
  const { R } = E, sky = mixHex('#ffe6ac', '#364061', E.night);
  for (const x of [250, 328]) {
    R(x - 5, 43, 22, 29, '#291816'); R(x - 3, 44, 18, 23, '#623921');
    R(x, 45, 12, 20, sky); R(x + 5, 45, 2, 20, '#291816'); R(x, 52, 12, 2, '#4d2c1c');
    R(x - 6, 67, 24, 3, '#bf8142');
    E.shaft([[x, 65], [x + 12, 65], [x - 10, 179], [x - 58, 179]]);
  }
  for (const x of [146, 347]) {
    R(x - 2, 25, 5, 5, '#1b1111'); R(x - 1, 25, 3, 3, '#ecae4c');
    for (let k = 0; k < 9; k++) {
      R(x - 1, 29 + k * 3, 3, 4, '#261816'); R(x, 29 + k * 3, 1, 2, '#ba874b');
    }
    for (const d of [-1, 1]) landLimb(R, x, 55, x + d * 7, 69, 1, 1, '#ce8d47');
    R(x - 8, 68, 17, 3, '#392119'); R(x - 7, 68, 15, 1, '#ffbb51');
    R(x - 5, 71, 11, 3, '#a65f28'); R(x - 2, 74, 5, 3, '#da9341');
    E.lamp(x, 68);
  }
}

// The oak logs burn through in five places. Sparks lift off the coals and die below the
// beams. The smoke spreads out as it rises and thins into the thatch.
function hallHearth(E) {
  const { R, T } = E;
  R(230, 173, 124, 2, 'rgba(0,0,0,.3)'); R(232, 164, 120, 9, '#261819');
  for (let i = 0; i < 15; i++) {
    const x = 232 + i * 8, y = 163 + i % 2;
    R(x, y, 7, 4, '#675147'); R(x, y, 6, 1, '#ce935f'); R(x + 1, y + 2, 6, 1, '#ae5a29');
  }
  for (let i = 0; i < 5; i++) {
    const x = 250 + 21 * i;
    R(x - 10, 165, 20, 7, '#56211b'); R(x - 10, 166, 20, 4, '#ae3719');
    for (let j = 0; j < 7; j++) {
      const b = Math.sin(T * 6 + j * 2 + i * 7);
      R(x - 10 + j * 3, 166 + j % 3, 2, 2, b > 0.4 ? '#ffcf48' : b > -0.5 ? '#e8571a' : '#56211b');
    }
    landLimb(R, x - 11, 168, x + 7, 164, 4, 4, '#81391d', '#391b16', '#e5722c');
    E.flame(x, 167, [10, 16, 20, 13, 9][i]);
    const u = (T * 0.65 + i * 0.39) % 1;
    if (u < 0.85) R(x + Math.round(5 * Math.sin(T * 4 + i)), 157 - Math.round(u * 42), 1, 2, u < 0.4 ? '#ffdd62' : '#c85b24');
  }
  for (let i = 0; i < 15; i++) {
    const x = 232 + i * 8;
    R(x, 170, 7, 4, '#4e362b'); R(x + 1, 170, 6, 2, i % 3 ? '#99623b' : '#81553a'); R(x + 1, 170, 5, 1, '#eaa257');
  }
  E.fire(292, 156, 44);
  for (let i = 0; i < 12; i++) {
    const u = (T * 0.18 + i / 12) % 1, x = 269 + i % 3 * 22 + Math.round(Math.sin(u * 7 + i) * (6 + 12 * u));
    landFaint(E, 0.18 * (1 - u), () => landBlob(R, x, 146 - Math.round(u * 126), 7 + Math.round(u * 17), 3 + Math.round(u * 5), '#d5bc91'));
  }
}

roomAdd('room_hold', 'camp', { indoor: true, stand: [404, 174], fire: [150, 174] }, (E, Q) => {
  const { R } = E;
  landKept(E, 'hold-hall', 0, 152, put => { hallWall(put); hallBoard(put); });
  hallLight(E);
  Q.ways();
  E.floor(150, '#6a583e', '#57482f', 'earth');
  E.bare(() => {
    for (let q = 0; q < 110; q++) {
      const rx = Math.floor(wildHash(q, 1, 995) * 586), ry = 155 + Math.floor(wildHash(q, 2, 995) * 32);
      R(rx, ry, 5, 1, q % 2 ? '#8a8048' : '#a09654'); if (q % 3 === 0) R(rx + 2, ry - 1, 4, 1, '#766c3c');
    }
  });
  Q.people.push([172, () => hallHearth(E), { deep: 8 }]);
});

// ---------- a ruin: its front, three places inside it, and its last room ----------
// A wall of dressed stone is laid out once: between x0 and x1, from its top (a height, or what gives it at x) down
// to y1, in courses of blocks of every length. A top that is broken is broken by whole blocks. What comes back is
// its blocks ([from, to, top, which]), those of them with nothing over them (tops), where each course is jointed,
// and the openings left in it (o.holes, each [x0, y0, x1, y1], from the top of one course to the top of another:
// the sky is seen through them, or whatever is painted behind).
const roomWalls = new Map();
function roomWall(x0, x1, y1, top, seed, o) {
  if (roomWalls.has(seed)) return roomWalls.get(seed);
  o = o || {};
  const ch = o.ch || 11, holes = o.holes || [], topAt = typeof top === 'function' ? top : () => top, H = (a, b) => wildHash(a, b, seed), blocks = [], tops = [], joints = [];
  let high = 999; for (let x = x0; x < x1; x += 3) high = Math.min(high, topAt(x));
  for (let r = 0, by = y1 - ch; by >= high; r++, by -= ch) {
    const row = []; joints.push(row);
    for (let x = x0 - Math.floor(H(r, 1) * 20), i = 0; x < x1; i++) {
      const bw = 15 + Math.floor(H(r * 53 + i, 2) * 20), a = Math.max(x0, x), b = Math.min(x1, x + bw); x += bw;
      if (b <= a || by < topAt((a + b) >> 1)) continue;
      row.push(a);
      let parts = [[a, b]];
      for (const h of holes) if (by + (ch >> 1) >= h[1] && by + (ch >> 1) < h[3]) parts = parts.flatMap(([p, q]) => (q <= h[0] || p >= h[2] ? [[p, q]] : [[p, Math.min(q, h[0])], [Math.max(p, h[2]), q]].filter(s => s[1] > s[0])));
      for (const [p, q] of parts) { blocks.push([p, q, by, r * 53 + i]); if (by - ch < topAt((p + q) >> 1)) tops.push([p, q, by]); }
    }
  }
  const W = { x0, x1, y1, ch, seed, blocks, tops, joints, holes, crest: x => { let y = y1; for (const [a, b, by] of tops) if (x >= a && x < b && by < y) y = by; return y; } };
  roomWalls.set(seed, W); return W;
}
// And painted: each block of its own tone, with the light along its top and down the side the sun is and its joints
// dark. The courses nearest the ground are damp and green; here and there a block has gone from the face and the
// rubble behind it shows; and cracks go down the joints from one course to the next. o: pal (the stone), sun,
// green (how far up the damp comes; 0 for a dry wall), gone (how many of a hundred blocks are out of the face).
function roomMasonry(R, W, o) {
  o = o || {};
  const st = o.pal || '#b5ad98', sun = o.sun || 1, ch = W.ch, green = o.green === undefined ? 34 : o.green, gone = o.gone === undefined ? 3 : o.gone, H = (a, b) => wildHash(a, b, W.seed);
  const tones = [0.84, 0.91, 0.97, 1.03, 1.09].map(f => { const c = shade(st, f); return [c, shade(c, 1.13), shade(c, 1.06), shade(c, 0.9)]; }), joint = shade(st, 0.56), core = mixHex(st, '#3a2e22', 0.62), coreD = shade(core, 0.6), coreL = shade(core, 1.2), crack = 'rgba(28,22,14,.6)';
  for (const [a, b, by, k] of W.blocks) { const w = b - a, low = green ? clamp(1 - (W.y1 - by - ch) / green, 0, 1) : 0;
    if (H(k, 3) * 100 < gone && w > 8 && by + ch < W.y1 - 2) { R(a, by, w, ch, core); R(a, by, w, 3, coreD); R(sun > 0 ? a : b - 2, by, 2, ch, coreD); R(a, by + ch - 1, w, 1, tones[2][0]); for (let q = 0; q < 2; q++) R(a + 3 + Math.floor(H(k, 10 + q) * Math.max(1, w - 8)), by + 4 + Math.floor(H(k, 13 + q) * Math.max(1, ch - 7)), 3, 2, coreL); continue; }
    let [c, top, lit, stain] = tones[Math.floor(H(k, 4) * 5)];
    if (low > 0) { c = mixHex(c, '#59603f', low * 0.42); top = mixHex(top, '#59603f', low * 0.42); lit = c; stain = shade(c, 0.9); }
    R(a, by, w, ch, c); R(a, by, w, 1, top); R(a, by + ch - 1, w, 1, joint); R(sun > 0 ? a : b - 1, by + 1, 1, ch - 2, lit); R(sun > 0 ? b - 1 : a, by, 1, ch, joint);
    const u = H(k, 5);
    if (w > 9) { if (u < 0.22) R(a + 2 + Math.floor(H(k, 6) * (w - 8)), by + 2 + Math.floor(H(k, 7) * Math.max(1, ch - 6)), 3 + Math.floor(H(k, 8) * 4), 2, stain); else if (u < 0.36) R(a + 2 + Math.floor(H(k, 6) * (w - 8)), by + 2 + Math.floor(H(k, 7) * Math.max(1, ch - 5)), 2 + Math.floor(H(k, 8) * 3), 1, top); else if (u > 0.9) R(sun > 0 ? b - 3 : a + 1, by + ch - 3, 2, 2, joint); }
    if (low > 0.55 && H(k, 9) < 0.5) R(a + 1 + Math.floor(H(k, 6) * Math.max(1, w - 6)), by + ch - 3, 3 + Math.floor(H(k, 8) * 4), 2, '#4f6a34'); }
  for (let q = 0; q < Math.round((W.x1 - W.x0) / 100); q++) { let r = W.joints.length - 1 - Math.floor(H(q, 20) * Math.max(1, W.joints.length - 4)), x = null;
    for (let n = 0; n < 6 && r >= 0; n++, r--) { const row = W.joints[r], by = W.y1 - (r + 1) * ch, want = x === null ? W.x0 + H(q, 21) * (W.x1 - W.x0) : x; if (!row.length) break;
      let best = row[0]; for (const j of row) if (Math.abs(j - want) < Math.abs(best - want)) best = j;
      if ((x !== null && Math.abs(best - x) > 16) || W.holes.some(h => best > h[0] - 18 && best < h[2] + 18 && by > h[1] - ch * 2 && by < h[3] + ch)) break;
      if (x !== null) R(Math.min(x, best) - 1, by - 1, Math.abs(best - x) + 1, 1, crack); R(best - 1, by, 1, ch, crack); x = best; } }
}
// What has taken root along the broken top of a wall: grass, and here and there a weed hanging down the face of it.
// (wind: how far a thing at x leans at this moment; nothing in still air.)
function roomWallGreen(R, W, SE, wind) {
  const g = SE === 3 ? '#8a8262' : SE === 2 ? '#9a8a4a' : '#5f8a3c', gl = shade(g, 1.2), gd = shade(g, 0.78);
  W.tops.forEach(([a, b, y], i) => { const v = wildHash(i, 1, W.seed);
    if (v < 0.5) for (let q = 0; q < 3; q++) { const x = a + 1 + Math.floor(wildHash(i, 2 + q, W.seed) * Math.max(1, b - a - 2)), h = 2 + Math.floor(wildHash(i, 5 + q, W.seed) * 4); R(x + (wind ? Math.round(wind(x)) : 0), y - h, 1, h, q % 2 ? g : gl); }
    else if (v > 0.84) { const x = a + 2 + Math.floor(wildHash(i, 8, W.seed) * Math.max(1, b - a - 5)), len = 5 + Math.floor(wildHash(i, 9, W.seed) * 9); for (let k = 0; k < len; k += 2) R(x + Math.round(Math.sin(k * 0.6 + i)), y - 1 + k, 2, 2, k % 4 ? g : gd); R(x - 1, y - 2, 4, 2, gl); } });
}
// Ivy hanging down a wall from x, w across and so far down at its longest; y is where it hangs from (a height, or
// what gives the top of the wall at x). A mass of leaves in strands of unequal length, dark in its depths, with the
// light on the leaves that face it.
function roomIvy(R, x, y, len, w, SE, sun, wind) {
  const c = SE === 3 ? ['#2a3a26', '#3c4e34', '#52644a'] : SE === 2 ? ['#2c4426', '#46662e', '#a8642a'] : ['#25442a', '#376a32', '#5a8e40'];
  for (let q = 0; q < w; q += 2) { const y0 = typeof y === 'function' ? y(x + q) : y, l = Math.max(3, Math.round(len * (0.3 + 0.7 * roomWave(x + q, 0, 7, 1, 1001 + x)) * (1 - 0.5 * Math.pow(Math.abs(q - w / 2) / (w / 2), 2)))), sw = wind ? wind(x + q) : 0;
    for (let k = -2; k < l; k += 2) { const v = wildHash(x + q, k + 2, 1002), px = x + q + Math.round(Math.sin(k * 0.3 + q) * 1.4 + sw * Math.max(0, k) / l); R(px, y0 + k, 2, 2, c[v < 0.34 ? 0 : v < 0.8 ? 1 : 2]); if (v > 0.9) R(px - sun, y0 + k - 1, 1, 1, c[2]); }
    R(x + q + Math.round(sw), y0 + l, 1, 2, c[0]); }
}
// A block fallen from above, lying where it fell: the light on its top and on the side the sun is, a corner gone.
const roomBlock = (R, x, y, w, h) => { const sun = sceneSun; R(x - 1, y, w + 3, 1, 'rgba(0,0,0,.28)'); R(x, y - h, w, h, '#b5ad98'); R(x, y - h, w, 2, '#d6cfbc'); R(sun > 0 ? x + w - 3 : x, y - h + 2, 3, h - 2, '#8d866f'); R(sun > 0 ? x : x + w - 1, y - h + 2, 1, h - 2, '#c9c2ae'); R(x + 2, y - 2, w - 4, 2, '#9a927c'); R(sun > 0 ? x + w - 2 : x, y - h, 2, 2, '#7a7460'); R(x + (w >> 1), y - h + 3, 1, h - 5, '#8d866f'); R(x + 3, y - 1, 4, 1, '#5f7a3c'); };
// A heap of what has come down, its middle at x and its foot at y: broken stone, and brick among it.
function roomRubble(R, x, y, w, h, seed) {
  landBlob(R, x, y - Math.round(h * 0.35), w >> 1, Math.max(2, Math.round(h * 0.6)), '#6f6756');
  for (let q = 0; q < Math.round(w / 2.5); q++) { const px = x - (w >> 1) + Math.floor(wildHash(q, 1, seed) * w), top = Math.round(h * Math.sqrt(Math.max(0, 1 - Math.pow((px - x) / (w / 2), 2)))), py = y - Math.floor(wildHash(q, 2, seed) * top), bw = 3 + Math.floor(wildHash(q, 3, seed) * 6), bh = 2 + (q % 3), c = q % 5 === 0 ? '#a4583a' : q % 2 ? '#b5ad98' : '#9a927c';
    R(px, py - bh, bw, bh, c); R(px, py - bh, bw, 1, shade(c, 1.18)); R(px, py, bw, 1, 'rgba(0,0,0,.25)'); }
}
// The same forks show through the leaf and stand bare in winter. A torn limb on the left
// hangs over the window. Snow stays on the upper side of the boughs.
function hallBoughs(R, sun, snow) {
  const deep = '#31211b', wood = '#563621', bark = '#815036';
  const limb = (x, y, a, b, w, r) => {
    landLimb(R, x, y, a, b, w, r, wood, deep, bark);
    if (snow && w >= 3 && Math.abs(x - a) > 8) landLimb(R, x, y - Math.floor(w / 2), a, b - Math.floor(r / 2), 2, 1, '#edf3f4');
  };
  for (const [x, y, w, ...points] of [
    [301, 107, 17, 284, 83, 13, 263, 72, 10, 244, 49, 6, 229, 45, 2],
    [278, 81, 9, 250, 82, 7, 225, 72, 5, 199, 65, 2],
    [246, 81, 5, 231, 91, 3, 220, 89, 1],
    [268, 74, 7, 266, 50, 4, 275, 34, 2],
    [307, 108, 16, 300, 85, 14, 316, 55, 10, 311, 30, 7, 324, 11, 3],
    [310, 65, 8, 292, 48, 6, 288, 30, 4, 263, 17, 1],
    [315, 56, 7, 335, 39, 4, 345, 17, 2],
    [303, 114, 14, 326, 91, 11, 354, 81, 10, 376, 53, 5, 392, 48, 2],
    [340, 88, 7, 338, 68, 4, 349, 56, 2],
    [363, 72, 6, 390, 70, 4, 410, 59, 1],
    [375, 55, 4, 366, 36, 2, 372, 27, 1]
  ]) {
    let a = x, b = y, r = w;
    for (let i = 0; i < points.length; i += 3) {
      const [u, v, s] = points.slice(i, i + 3);
      limb(a, b, u, v, r, s);
      a = u; b = v; r = s;
    }
    if (x === 246) { R(219, 87, 3, 4, '#bd8852'); continue; }
    for (const d of [-1, 1]) {
      const H = i => wildHash(x + d, i, 1061);
      const u = a + d * (3 + Math.floor(H(1) * 12)), v = b - 2 - Math.floor(H(2) * 8);
      limb(a, b, u, v, 2, 1);
      limb(u, v, u + d * (4 + Math.floor(H(3) * 9)), v - Math.floor(H(4) * 8), 1, 1);
      limb(u, v, u + Math.round(H(5) * 11 - 6), v - 3 - Math.floor(H(6) * 6), 1, 1);
      if (H(7) < 0.65) limb(a, b, a - sun * 3, b - 6 - Math.floor(H(8) * 9), 1, 1);
    }
  }
}

// The round heads overlap, dark beneath, with loose sprays of leaves at their edges.
const HALL_HEADS = [[206, 57, 22, 13], [234, 42, 29, 15], [268, 21, 28, 16], [302, 32, 27, 15],
  [338, 21, 30, 16], [370, 34, 28, 16], [394, 50, 22, 14], [275, 49, 30, 15],
  [323, 48, 25, 14], [355, 60, 29, 13], [222, 65, 21, 10], [261, 61, 16, 10]];
function hallCrown(R, leaves, sun, season) {
  const H = (a, b) => wildHash(a, b, 1062), glint = ['#b4d25d', '#87ac40', '#f4b344'][season];
  for (const [x, y, w, h] of HALL_HEADS) landBlob(R, x, y + 3, w, h, leaves[0][0]);
  for (const [x, y, w, h] of HALL_HEADS) {
    const [dark, mid, light] = leaves[x % 3];
    landBlob(R, x, y, w - 1, h, mid);
    for (let i = 0; i < 21; i++) {
      const t = H(x, i) * Math.PI * 2, k = Math.sqrt(H(y, i + 33));
      const a = x + Math.round(w * k * Math.cos(t)), b = y + Math.round(h * k * Math.sin(t));
      const r = 4 + Math.floor(H(x, i + 63) * 6), high = (x - a) * sun * 0.26 + y - b > 2;
      landBlob(R, a, b + 2, r, 5, dark); landBlob(R, a - sun, b, r - 1, 4, high ? light : mid);
      for (let j = 0; j < 5; j++) {
        const u = a + Math.floor(H(i * 9 + j, x) * r * 1.6) - r;
        R(u, b - 4 + j % 3, 2 + j % 2, 2, high ? glint : light);
      }
    }
  }
}

// The tips of the sprays lift in gusts, and autumn leaves turn as they fall.
function hallSprays(R, leaves, season, T, gust) {
  for (const [x, y, w, h] of HALL_HEADS) for (let i = 0; i < 9; i++) {
    const d = i / 4 - 1, t = T * 2.3 + x + i;
    const a = x + Math.round(d * w + 6 * gust * Math.sin(t)), b = y + Math.round(h * (1 - d * d) + 3 * gust * Math.sin(t + 1));
    const pal = leaves[(x + i) % 3];
    R(a - 3, b - 2, 6, 5, pal[0]); R(a - 5, b - 1, 6, 3, pal[1]);
    R(a + 2, b + 2, 4, 2, pal[1]); R(a, b + 4, 2, 2, pal[0]); R(a - 3, b - 2, 3, 2, pal[2]);
  }
  if (season === 2 && gust) for (let i = 0; i < 7; i++) {
    const p = (T * (0.16 + 0.01 * i) + i * 0.43) % 1, t = T * 3 + i;
    const x = 220 + (i * 59) % 152 + Math.round(10 * Math.sin(t) + p * gust * 25);
    R(x, 58 + Math.round(p * (102 + i) + Math.sin(t * 2)), Math.cos(t) > 0 ? 3 : 1, 2, leaves[i % 2][2]);
  }
}

// The roots lift the paving and run out across it. Keep the foot of the trunk on
// the brush of the place even when the crown above it is painted on a sheet.
function hallOak(R, sun, snow) {
  const dark = '#332118', brown = '#63402a', light = '#98643b';
  for (const [x, y, a, b, u, v, w] of [[298, 140, 285, 159, 264, 166, 10], [307, 142, 320, 157, 342, 167, 11],
    [305, 148, 313, 166, 321, 171, 8], [301, 149, 300, 164, 289, 173, 8], [295, 155, 282, 163, 274, 171, 6]]) {
    landLimb(R, x, y, a, b, w, 6, brown, dark, light);
    landLimb(R, a, b, u, v, 6, 2, brown, dark, snow ? '#e6eced' : light);
  }
  for (const [x, y, u, v] of [[299, 105, 280, 81], [301, 105, 303, 84], [307, 108, 326, 91]]) {
    landLimb(R, x, y, u, v, 3, 1, '#805037');
    landLimb(R, x + sun * 3, y, u + sun * 2, v, 2, 1, dark);
  }
  for (let y = 96; y <= 162; y++) {
    const d = y - 96, bend = Math.round(3 * Math.sin(d / 9) - 1);
    const x = 302 + bend, w = 9 + Math.round(Math.max(0, d - 49) * 0.45) + (d < 13 ? Math.round((13 - d) * 0.45) : 0);
    R(x - w, y, w * 2, 1, dark); R(x - w + 2, y, w * 2 - 4, 1, brown);
    R(x - (sun > 0 ? w - 2 : 6 - w), y, 4, 1, d < 15 ? '#74442b' : light);
    for (let i = -1; i <= 1; i++) R(x + i * 5 + Math.round(2 * Math.sin(d / 7 + i * 2)), y, 2, 1, i === sun ? dark : '#472b1d');
  }
  landBlob(R, 304, 122, 6, 10, '#926038'); landBlob(R, 304, 121, 5, 9, '#40271e');
  landBlob(R, 304, 121, 3, 7, '#211712'); R(301, 130, 5, 1, '#bb8951');
  for (let i = 0; i < 26; i++) {
    const x = 287 + Math.floor(wildHash(i, 0, 1063) * 27), y = 153 + Math.floor(wildHash(i, 1, 1063) * 10);
    R(x, y, 4, 2, i % 2 ? '#495629' : '#758432');
  }
}
// A stone pine, such as stands about a ruin: a long bare trunk that is never straight, and a flat head of dark
// needles with the light on it.
function roomStonePine(R, x, y, h, sun, sw) {
  const tw = Math.max(2, Math.round(h / 24)), rx = Math.round(h * 0.34), ry = Math.max(4, Math.round(h * 0.12)), cy = y - h + ry, bend = q => Math.round(Math.sin(q / h * 2.6) * 3 + sw * q / h), cx = x + bend(h - ry) + (tw >> 1);
  for (let q = 0; q < h - ry; q++) { R(x + bend(q), y - q, tw, 1, '#4a3626'); R(x + bend(q) + (sun > 0 ? 0 : tw - 1), y - q, 1, 1, '#6a4e36'); }
  for (const sd of [-1, 1]) for (let k = 0; k < Math.round(rx * 0.5); k++) R(cx + sd * k, cy + ry + 3 - Math.round(k * 0.5), 1, 2, '#3a2a1c');      // the boughs that carry it
  landBlob(R, cx, cy + 2, rx, ry, '#1c3520'); landBlob(R, cx - Math.round(rx * 0.42), cy + 1, Math.round(rx * 0.6), ry - 1, '#28492c'); landBlob(R, cx + Math.round(rx * 0.44), cy + 2, Math.round(rx * 0.56), ry - 1, '#28492c'); landBlob(R, cx, cy - 1, Math.round(rx * 0.7), ry - 1, '#28492c');
  landBlob(R, cx - sun * Math.round(rx * 0.32), cy - Math.round(ry * 0.5), Math.round(rx * 0.5), Math.max(1, Math.round(ry * 0.4)), '#40703c'); landBlob(R, cx + sun * Math.round(rx * 0.3), cy - Math.round(ry * 0.3), Math.round(rx * 0.3), Math.max(1, Math.round(ry * 0.3)), '#356034'); landBlob(R, cx - sun * Math.round(rx * 0.4), cy - Math.round(ry * 0.7), Math.round(rx * 0.26), 1, '#5a8c48');
}
// The front of the ruin. Two columns still hold up the porch. The right rake of the pediment
// has come down, taking a run of the painted border with it.
function ruinPorch(R, snow) {
  const sun = sceneSun, dark = '#645746', face = '#c9bda5', light = '#f3e6c8', cap = snow ? '#f2f7fc' : light;
  for (const [x, y] of [[160, 60], [286, 60], [420, 106], [548, 126]]) {
    drownedColumn(R, x, y, 144, y === 60, sun, snow, '#69793e');
    if (y > 60) continue;
    for (const d of [-1, 1]) {
      const a = x + 10 * d;
      landBlob(R, a, 61, 5, 5, dark); landBlob(R, a, 60, 4, 4, face);
      landBlob(R, a, 60, 2, 2, '#89735b'); R(a - sun, 59, 2, 2, light);
      R(a - 2, 63, 4, 3, '#8f422c'); R(a - 2, 63, 4, 1, '#df9b62');
    }
    for (let j = 0; j < 12; j++) {
      const a = x - 6 + Math.floor(wildHash(j, x, 1017) * 12), b = 70 + j * 5;
      R(a, b, 2, 1, j % 2 ? '#96846a' : '#f0dfbd');
    }
  }
  for (let j = 0; j < 17; j++) {
    const y = 39 + j, x = 139 + Math.min(4, j), w = 161 + (j < 8 ? -18 + 2 * j : j % 5);
    R(x, y, w, 1, j < 3 ? cap : j === 3 || j === 13 || j === 16 ? dark : j < 13 ? '#a06641' : face);
    R(x + (sun > 0 ? w - 5 : 0), y, 5, 1, '#897456');
  }
  for (let i = 0; i < 12; i++) {
    const x = 145 + i * 12;
    if (i === 8 || i === 11) { R(x, 44, 7, 5, '#77513e'); continue; }
    R(x, 43, 6, 9, face); R(x, 43, 6, 1, light);
    R(x + 1, 45, 1, 7, '#6d6155'); R(x + 4, 45, 1, 7, '#6d6155');
    R(x + 8, 47, 3, 2, '#f2c476'); R(x + 9, 46, 1, 4, '#e8ad59');
  }
  for (let j = 0; j < 25; j++) {
    const y = 14 + j, a = 222 - j * 3, b = Math.min(229 + j * 3, 229 + Math.floor(j / 5) * 5 + j % 3);
    R(a - 4, y, b - a + 5, 1, dark);
    R(a - 3, y, b - a + 2, 1, j < 4 ? face : '#795138');
    R(a - 3, y, Math.min(12, b - a), 1, cap); R(a + 2, y, 4, 1, '#c6a878');
    if (j > 4) {
      R(a + 10, y, b - a - 12, 1, j === 23 ? '#34464b' : '#41616a');
      R(b - 4, y, 4, 1, j % 4 ? '#95826a' : '#c9b698');
    }
  }
  // Rays are cut into blue plaster. White lime shows where the pigment has flaked off.
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 7;
    landLimb(R, 220, 38, 220 + 15 * Math.cos(a), 38 - 14 * Math.sin(a), 3, 1, '#f0b95c');
  }
  for (let i = 0; i < 9; i++) {
    const w = Math.round(Math.sqrt(81 - i * i));
    R(220 - w, 38 - i, w * 2, 1, '#bc602a'); R(220 - w, 38 - i, 3, 1, '#ffe18a');
  }
  for (let i = 0; i < 19; i++) R(187 + Math.floor(wildHash(i, 2, 1018) * 53), 32 + i % 7, i % 3 + 1, 1, i % 2 ? '#c7ad7b' : '#7e604a');
  for (const x of [172, 254]) for (let i = 0; i < 15; i++) {
    const a = x + Math.floor(i / 4) + (i % 5 > 2 ? 1 : 0);
    R(a, 39 + i, 1, 1, '#67523a'); R(a - 1, 39 + i, 1, 1, light);
  }
}

// Broken stone from the roof lies against the steps. A few of the red tiles are still whole.
function ruinSpill(R, snow) {
  const sun = sceneSun, stone = [snow ? '#eff6ff' : '#eddfbe', '#c3b395', '#857865', '#9a8e71'];
  for (const [x, w, h, lean] of [[98, 46, 13, -4], [241, 35, 8, 3], [383, 29, 10, 4], [431, 28, 6, -3], [560, 29, 16, 2]]) {
    landStone(R, x + 3, 147 - h, w - 7, h, stone, x, sun, { lean, flat: true });
    if (h > 9) landStone(R, x + 6 + lean, 139 - h, w - 16, 9, stone, x + 1, sun, { lean: -lean, taper: 2 });
    for (let i = 0; i < 14; i++) {
      const a = x + Math.floor(wildHash(i, x, 1019) * (w - 9)), b = 146 - Math.round(wildHash(i, x, 1020) * (h - 2));
      R(a, b, 9, 3, '#544b39'); R(a + 1, b - 1, 7, 3, i % 4 ? '#958c73' : '#a54d29');
      R(a + 2, b - 1, 6, 1, i % 4 || snow ? stone[0] : '#e08c51');
    }
    R(x + 4, 147, w - 11, 2, '#595437');
    for (let j = 0; j < 7; j++) R(x + j * 3, 144 - j % 4, 2, 4 + j % 4, j % 2 ? '#647134' : '#8a9645');
  }
  // The topmost window still goes through the wall.
  for (const y of [52, 89]) {
    R(546, y, 29, 5, '#776953'); R(547, y, 27, 3, stone[1]); R(547, y, 27, 1, stone[0]);
  }
  for (let i = 0; i < 4; i++) {
    R(547, 57 + i * 8, 5, 7, '#665946'); R(570, 57 + i * 8, 4, 7, '#dfcfac');
  }
  R(550, 57, 2, 32, '#413d33');
}

// The roots work into the joints. At the edge of the porch the runners twist round the
// flutes, then hang free. Only the free ends give to the wind.
function ruinRunner(R, x, y, len, d, season, snow, sway) {
  const pale = season === 3 ? '#728350' : season === 2 ? '#c49235' : '#93b649';
  const green = season === 3 ? '#405539' : season === 2 ? '#77632a' : '#4e8331';
  const deep = season === 2 ? '#423c1d' : '#1c3e21';
  for (let j = 0; j < len; j++) {
    const v = j / len, side = (j >> 2) % 2 ? 1 : -1;
    const a = x + Math.round(Math.sin(j / 8) * d * 4 + v * v * sway), b = y + j;
    R(a, b, 2, 2, deep);
    if (j % 4 !== 0) continue;
    const p = a + 3 * side, w = 3 - (v > 0.72 ? 1 : 0);
    R(p - w, b, 2 * w + 1, 4, deep); R(p - 1, b + 3, 3, 3, deep);
    R(p - w, b, 2 * w, 3, j % 12 ? green : pale);
    R(p - w, b - 1, w, 2, snow ? '#dce6e4' : pale);
    R(p, b + 1, 1, 4, green);
    if (j % 20 === 4 && season !== 3) {
      R(p + side * 3, b + 3, 2, 2, '#372737'); R(p + side * 2, b + 5, 2, 2, '#54334a');
    }
  }
}

function ruinVines(R, W, season, snow) {
  const sun = sceneSun;
  roomWallGreen(R, W, season, null);
  for (const [x, len, w] of [[295, 44, 21], [532, 57, 18], [383, 28, 17], [238, 22, 13]]) {
    roomIvy(R, x, W.crest, len, w, season, sun, null);
  }
  for (const [x, y, w, h] of [[155, 38, 18, 7], [281, 46, 16, 6], [398, W.crest(398), 15, 7], [540, 51, 13, 7], [568, 34, 10, 4]]) {
    for (let i = 0; i < 7; i++) {
      const a = x - w + Math.round(2 * w * i / 6), b = y + Math.round(wildHash(i, x, 1021) * 5);
      landBlob(R, a, b, 7, h, '#21391e'); landBlob(R, a - sun, b - 2, 6, h - 1, season === 2 ? '#72632b' : '#426932');
      R(a - 3, b - h, 5, 2, snow ? '#f4f9fb' : season === 2 ? '#dda443' : '#82a84b');
    }
    for (const d of [-1, 1]) ruinRunner(R, x + d * 10, y, h * (d > 0 ? 4 : 6), d, season, snow, 0);
  }
  for (const x of [160, 286]) for (let j = 0; j < 75; j++) {
    const a = x + Math.round(10 * Math.sin(j / 8));
    if (Math.cos(j / 8) < 0 && Math.abs(a - x) < 9) continue;
    R(a - 1, 64 + j, 3, 2, '#3e5423');
    if (j % 4 === 0) {
      R(a - 3, 64 + j, 5, 4, '#284320'); R(a - 2, 63 + j, 4, 3, season === 2 ? '#a66a2d' : '#658d39');
    }
  }
}

// The paving has worn away on both sides of the porch. Most of the red and blue border
// survives in the middle. Where the tesserae are gone, short grass grows through the lime.
function ruinPaving(R, SE) {
  const H = (a, b) => wildHash(a, b, 1022);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 15; i++) {
      const a = 177 + i * 21 + (j % 2 ? 10 : 0), y = 155 + j * 8, k = H(i, j);
      if (k < Math.abs(i - 7) * 0.09 + (j === 3 ? 0.16 : 0)) continue;
      R(a, y, 21, 8, '#70624c'); R(a + 1, y, 20, 7, k < 0.55 ? '#a29678' : '#b2a68b');
      R(a + 2, y, 17, 1, '#d3c6a5');
      R(a + 3 + i % 8, y + 3, 4, 1, '#918364');
      if (k > 0.73) {
        for (let p = 0; p < 6; p++) R(a + 10 + Math.round(Math.sin(p + k)), y + p, 1, 1, '#776a51');
      }
    }
  }
  for (let i = 0; i < 89; i++) {
    const x = 236 + 2 * i, k = i % 12, n = Math.abs(k - 6);
    if (H(i >> 1, 5) < 0.13 || (i < 15 || i > 74) && H(i, 6) < 0.65) continue;
    R(x, 164, 2, 12, '#d5bd93');
    for (const d of [-1, 1]) {
      R(x, 169 + d * 5, 2, 2, '#8c4029'); R(x, 169 + d * Math.round(n / 2), 2, 2, '#455764');
    }
    if (n > 3) R(x, 169, 2, 2, '#b45e2a');
  }
  for (let i = 0; i < 85; i++) {
    const x = 150 + Math.floor(H(i, 7) * 348), y = 154 + Math.floor(H(i, 8) * 33);
    if (x > 226 && x < 420 && y > 161 && y < 177) continue;
    R(x, y, 4 + i % 4, 1, '#605635'); R(x + 1, y - 1, 2 + i % 4, 1, i % 2 ? '#d8c9a8' : '#a6946b');
    if (i % 3 === 0) R(x + 2, y - 3, 1, 4, SE < 2 ? '#768c35' : '#967238');
  }
}

// The stone pine puts out broad shelves of needles on the side facing the valley.
function ruinPine(R, x, h, sun, snow, sw) {
  roomStonePine(R, x, 152, h, sun, sw);
  const y = 152 - h, w = Math.round(h / 3);
  for (const d of [-1, 1]) {
    const a = x + 4 + Math.round(sw), b = y + 24;
    landLimb(R, a, b + 11, a + d * 21, b - 6, 3, 1, '#402e21');
    landLimb(R, x + 2, 142, x + d * 10, 151, 4, 1, '#59371f', '#39251b', '#93663a');
  }
  const H = (i, k) => wildHash(i, k, 1023 + x);
  for (let i = 0; i < 19; i++) {
    const a = x + Math.round(sw + 2 + w * (H(i, 1) - 0.5) * 1.9);
    const b = y + Math.floor(H(i, 2) * 14) + 2, r = 5 + Math.floor(H(i, 3) * 7);
    landBlob(R, a, b + 2, r, 4, '#233e28');
    landBlob(R, a - sun, b, r, 4, i % 3 ? '#345a32' : '#44703c');
    landBlob(R, a - 2 * sun, b - 2, r - 2, 2, i % 2 ? '#4b7439' : '#5c863e');
    for (let k = 0; k < 4; k++) R(a - r + Math.floor(H(i, 4 + k) * r * 1.5), b - 5 + k % 3, 4, 2, snow ? '#e6f1f5' : k % 2 ? '#709345' : '#507436');
  }
}

// The moulding on the fallen cornice matches the fragment still on the porch. A drum of the
// other column lies in the grass, its flutes running down its side and its pin hole exposed.
function ruinFalls(E, Q, snow) {
  const R = E.R, sun = sceneSun, top = snow ? '#edf4fa' : '#f3e3c5';
  Q.people.push([166, () => {
    E.bare(() => landCast(E, 96, 166, 30, 14));
    roomBlock(R, 96, 166, 30, 10);
    R(99, 151, 24, 5, '#86725b'); R(100, 151, 22, 2, top); R(100, 154, 21, 1, '#c6ac7c');
    R(98, 158, 26, 5, '#985333');
    for (const x of [100, 112]) {
      R(x, 157, 6, 7, '#cab893'); R(x + 1, 158, 1, 6, '#7b6753'); R(x + 4, 158, 1, 6, '#7b6753');
      R(x + 8, 159, 3, 2, '#e7bc67');
    }
    R(119, 164, 6, 2, '#5a702f');
  }], [186, () => {
    E.bare(() => landCast(E, 486, 186, 42, 14));
    R(485, 186, 46, 1, 'rgba(0,0,0,.28)'); R(486, 172, 42, 14, '#95856f');
    for (const [y, c] of [[172, top], [175, '#dfcfb3'], [178, '#ccbc9c'], [181, '#aa9579']]) R(486, y, 42, 2, c);
    R(501, 172, 1, 14, '#76634f'); R(502, 174, 1, 9, '#eeddbb');
    const x = sun > 0 ? 523 : 491;
    landBlob(R, x, 179, 5, 8, '#6e5c47'); landBlob(R, x, 178, 4, 7, '#c6b693');
    R(x - 1, 176, 3, 4, '#665844'); R(x - 1, 180, 3, 1, '#f3dfb5');
    for (let i = 0; i < 8; i++) R(487 + i * 5, 183 - i % 4, 2, 3 + i % 4, i % 2 ? '#5d6830' : '#7b853f');
  }]);
}

roomAdd('room_ruin_mouth', 'ruin', { doors: [[208, 144, 50], [348, 144, 54], [494, 144, 50]], stand: [410, 176] }, (E, Q) => {
  const { R, T } = E, SE = E.season, sun = sceneSun, gust = E.wx.gust || 0, snow = E.snow > 0.3, grass = roomGrass(E);
  const top = x => Math.round(x < 150 ? 74 + (150 - x) * 3.4 : x > 532 ? 28 + roomWave(x, 0, 14, 1, 1011) * 8 + Math.max(0, 548 - x) * 2.2 : (x < 300 ? 72 : 66) + roomWave(x, 0, 26, 1, 1011) * 12 + 38 * Math.exp(-Math.pow((x - 456) / 19, 2)));
  const W = roomWall(132, 590, 144, top, 1012, { holes: [[552, 56, 570, 89]] });
  const far = landWhite(E, shade(grass, 0.86)), farL = landWhite(E, shade(grass, 0.98));
  for (let x = 0; x < 590; x += 6) {
    const h = Math.round(112 + Math.sin(x / 80) * 4 + roomWave(x, 0, 44, 1, 1010) * 6);
    R(x, h, 6, 42, far); R(x, h, 6, 1, farL);
  }
  E.cypress(362, 142, 98); E.cypress(386, 142, 121); E.cypress(448, 142, 68); E.cypress(468, 142, 44); E.cypress(512, 142, 92);
  const still = gust < 0.03, pines = put => {
    ruinPine(put, 40, 108, sun, snow, still ? 0 : Math.sin(T * 0.8) * gust * 3);
    ruinPine(put, 98, 80, sun, snow, still ? 0 : Math.sin(T * 0.8 + 2) * gust * 3);
  };
  const hang = R => {
    for (const [x, y, len, d] of [[142, 39, 66, -1], [169, 41, 55, 1], [277, 45, 36, 1], [296, 48, 68, -1], [392, 77, 44, -1], [533, 52, 66, 1]]) {
      ruinRunner(R, x, y, len, d, SE, snow, still ? 0 : gust * (7 + 5 * Math.sin(T * 2.4 + x)));
    }
  };
  if (!still) pines(R);
  landKept(E, 'ruinfront|' + SE + '|' + sun + '|' + still + '|' + snow, 0, 153, R => {
    if (still) pines(R);
    roomMasonry(R, W, { sun, gone: 8 });
    for (const [cx, from] of [[160, 60], [286, 60], [420, 106]]) for (const [a, b, by] of W.blocks) {
      const sx = cx + sun * 11 - 8, p = Math.max(a, sx), q = Math.min(b, sx + 17);
      if (q > p && by + W.ch > from) R(p, by, q - p, W.ch, 'rgba(46,36,20,.24)');
    }
    if (snow) for (const [a, b, y] of W.tops) {
      R(a, y - 1, b - a, 3, '#dae4e9'); R(a + 1, y - 2, Math.max(1, b - a - 2), 2, '#f5f9fc');
    }
    if (SE !== 3) {
      const leaves = SE === 2 ? ['#6a5a24', '#8a7a30', '#aa9a40'] : ['#2f5228', '#447432', '#62963e'];
      landBush(R, 446, 110, 20, 12, leaves, sun, null, 1015);
      landTree(R, 462, 106, 30, leaves, sun, 0, { trunk: 0.4, wide: 0.5, round: 0.6, bark: '#6a5a48' });
    }
    for (let j = 0; j < 2; j++) {
      const x = 126 - 6 * j, y = 144 + j * 4;
      R(x, y, 590 - x, 4, '#948269'); R(x, y, 590 - x, 2, snow ? '#eef5f7' : '#dbcfb4');
      for (let a = 131 + 9 * j; a < 590; a += 21 + a % 7) R(a, y, 1, 4, '#6e5b4a');
    }
    ruinPorch(R, snow); ruinSpill(R, snow); ruinVines(R, W, SE, snow);
    if (still) hang(R);
  });
  if (!still) hang(R);
  roomTurf(E, 152, 1013, { air: false });
  E.bare(() => {
    landKept(E, 'ruinpath|' + SE, 151, 39, put => ruinPaving(put, SE));
    E.shade(126, 152, 464);
    for (const [cx, h] of [[151, 84], [277, 84], [411, 38], [539, 18]]) landCast(E, cx, 152, 18, h);
  });
  landAir(E, 152, { far: 0 });
  E.wet(152); landSnow(E, 152, 38);
  Q.ways();
  ruinFalls(E, Q, snow);
});
// Both ends still have a few roof tiles on the wall plate. The rafters broke
// at different lengths and left their square sockets open to the rain.
function hallRoof(R, W, sun, snow) {
  const light = snow ? '#f3f6fa' : '#f1dbb5', side = '#806648', stone = '#c9b99b';
  for (const [a, b, y] of W.tops) {
    R(a, y - 1, b - a, 3, '#e8d7b4');
    if (snow) R(a, y - 2, b - a, 3, light);
    if (b - a > 12) {
      const x = a + ((b - a) >> 1);
      R(x, y + 1, 4, 2, '#8a735a'); R(x + 2, y + 3, 2, 2, '#938573');
    }
  }
  for (let x = 22; x < 580; x += 34) if (W.crest(x) < 60 && W.crest(x + 7) < 60 && !(x > 162 && x < 206)) {
    R(x, 62, 7, 7, '#534230'); R(x, 62, 6, 5, '#30251d'); R(x, 69, 7, 1, light);
  }
  for (const d of [1, -1]) {
    const put = (x, y, w, h, c) => R(d > 0 ? x : 590 - x - w, y, w, h, c);
    const len = d === 1 ? 84 : 57, edge = d === sun;
    for (let i = 0; i < 5; i++) {
      const x = 36 + i * 7, y = 39 + i * 6;
      put(36, y, x - 25, 9, '#76614a');
      put(x, y, 11, 7, '#a68b6f'); put(x, y, 11, 2, light); put(x, y + 6, 11, 1, side);
    }
    put(24, 34, 17, 116, side);
    for (let i = 0; i < 9; i++) {
      const y = 43 + i * 11;
      put(23, y, 16, 10, i % 3 ? stone : '#d2c2a3'); put(edge ? 23 : 36, y, 3, 10, '#e9daba');
      put(edge ? 35 : 23, y, 4, 10, '#a48b6b'); put(25 + i, y + 5, 3, 1, '#b09a79');
    }
    for (const y of [39, 142]) {
      put(19, y, 24, 8, side); put(18, y, 26, 3, light); put(21, y + 4, 20, 2, stone);
    }
    for (let i = 0; i < 10; i++) {
      const w = len + (i * 7) % 12 - Math.floor(i / 3) * 3;
      put(0, 29 + i, w, 1, i === 0 ? '#bd8652' : i % 3 ? '#62351f' : '#42291b');
      put(w - 5, 29 + i, 5, 1, '#986338');
    }
    for (let x = 4; x < len - 8; x += 15) {
      put(x, 33, 9, 8, '#372318'); put(x, 32, 7, 7, '#91603b'); put(x + 2, 33, 3, 4, '#603d28');
    }
    for (let x = 0; x < len - 20; x += 10) {
      put(x, 22, 10, 8, '#703723'); put(x, 22, 8, 6, '#bf5834');
      put(x, 21, 4, 7, '#de8051'); put(x, 21, 10, 2, snow ? light : '#eba069');
      put(x + 6, 23, 2, 3, '#893925'); put(x + 1, 23, 2, 4, '#f1a267');
      put(x + 1, 28, 3, 2, '#572d20');
    }
  }
  for (const [x, y, a, b] of [[48, 33, 93, 57], [556, 33, 509, 51]]) {
    landLimb(R, x, y, a, b, 8, 5, '#673c23', '#362219', snow ? light : '#a16c43');
    R(a - 2, b - 2, 4, 4, '#b68151'); R(a - 1, b, 2, 2, '#744525');
  }
  // The higher window kept its lintel and the two stones it rested on.
  for (const x of [170, 200]) {
    R(x, 73, 6, 33, side);
    for (let j = 0; j < 3; j++) {
      R(x, 73 + j * 11, 5, 10, stone); R(x, 73 + j * 11, 2, 10, light);
    }
  }
  R(166, 64, 44, 9, side); R(166, 64, 44, 6, stone); R(166, 64, 44, 2, light);
  for (const x of [166, 452]) {
    R(x, 106, 44, 5, side); R(x, 106, 44, 3, stone); R(x, 106, 44, 1, light);
    R(x + 3, 111, 40, 2, 'rgba(47,33,21,.23)');
  }
}

// A band of painted diamonds runs round the hall. Where the lime has fallen
// the last strokes stop at the broken edge of the plaster.
function hallPlaster(R, sun) {
  for (const [x0, x1, hgt, seed] of [[45, 79, 54, 0], [146, 174, 36, 1], [204, 292, 58, 2], [318, 388, 46, 3], [453, 499, 30, 4]]) {
    let was = 0;
    for (let x = x0; x < x1; x++) {
      const bay = clamp((roomWave(x, 0, 15, 1, 1024 + seed) - 0.5) / 0.28, 0, 1), end = Math.min(1, (x - x0 + 1) / 6, (x1 - x) / 6);
      const h = Math.round(hgt * (1 - 0.72 * bay * bay) * (0.4 + 0.6 * end) - wildHash(x >> 1, seed, 1025) * 2.6), y = 150 - h;
      if (h < 4) { was = 0; continue; }
      const fade = wildHash(x >> 2, y >> 3, 1026) > 0.76;
      R(x, y, 1, h, fade ? '#96513e' : '#aa5e42');
      if (h > 22) {
        R(x, y, 1, h - 22, fade ? '#cbb997' : '#decaa7'); R(x, 127, 1, 1, '#71392c');
        if (h > 26) R(x, 124, 1, 2, '#ac7a48');
        if (h > 39 && x % 26 < 3) R(x, y + 2, 1, h - 29, x % 26 ? '#b76d4d' : '#8e482f');
      }
      if (h > 18) {
        const k = Math.abs(x % 14 - 7);
        R(x, 132, 1, 10, '#7e4130'); R(x, 133, 1, 8, '#435357');
        if (k < 5) R(x, 133 + k, 1, 9 - k * 2, k > 2 ? '#c78b45' : '#e0b565');
        if (k < 2) R(x, 136, 1, 3, '#983b22');
      }
      R(x, y, 1, 1, '#f0e6cc');
      if (was && Math.abs(h - was) > 1) R(x, 150 - Math.max(h, was) + 1, 1, Math.abs(h - was), 'rgba(40,30,16,.32)');
      was = h;
    }
    R(sun > 0 ? x1 : x0 - 1, 150 - Math.round(hgt * 0.36), 1, Math.round(hgt * 0.36), 'rgba(20,14,8,.3)');
  }
}

// The paving has cracked and risen where the tree grew through it.
function hallFloor(R, season, snow) {
  const H = (i, j) => wildHash(i, j, 1064);
  for (let i = 0; i < 60; i++) {
    const x = [21, 139, 215, 352, 456, 551][i % 6] + Math.floor(H(i, 1) * 30);
    const y = 155 + Math.floor(H(i, 2) * (i < 20 ? 30 : 12)), w = 4 + i % 6;
    R(x, y + 1, w, 2, '#6a5342'); R(x, y, w - 1, 2, i % 3 ? '#ae522c' : '#b39c77');
    R(x, y, w - 2, 1, snow ? '#e6ebf2' : i % 3 ? '#d78051' : '#dbd0b9');
  }
  for (const d of [-1, 1]) for (let i = 0; i < 9; i++) {
    const x = 299 + d * (28 + 8 * i), y = 164 + i * 2;
    R(x, y, 9, 1, '#534834'); R(x + (d < 0 ? 0 : 8), y, 1, 2, '#66573f');
    if (i % 3 === 0) R(x + 3, y - 2, 3, 3, snow ? '#dee6ea' : '#6d7837');
  }
  landBlob(R, 302, 163, 47, 9, '#58422f'); landBlob(R, 302, 163, 40, 7, '#443322');
  for (const [x, y, w, up] of [[252, 158, 18, 2], [272, 153, 20, 3], [318, 154, 22, 3], [336, 160, 16, 2], [286, 168, 20, 2], [314, 171, 27, 2]]) {
    R(x, y + up, w, 3, '#685638'); R(x, y, w, up, '#cfc4a6');
    R(x, y, w - 1, 1, snow ? '#eef5f6' : '#e4dabc'); R(x + 3, y + up, 2, 1, '#9a8762');
  }
  if (season === 2) for (let i = 0; i < 85; i++) {
    const x = 180 + Math.floor(H(i, 3) * 244), y = 154 + Math.floor(H(i, 4) * 34);
    R(x, y, 3, 2, ['#c48c36', '#9a5c26', '#d0a040'][i % 3]); R(x + 1, y, 2, 1, '#f0b042');
  }
}

// A hall with its roof fallen in, and a tree growing through the floor.
roomAdd('room_ruin_0', 'ruin', { doors: [[112, 150, 54], [418, 150, 54], [530, 150, 50]], stand: [420, 176], fire: [180, 174], find: [226, 162] }, (E, Q) => {
  const { R, T } = E, SE = E.season, sun = sceneSun, gust = E.wx.gust || 0, still = gust < 0.03, snow = E.snow > 0.3, leaves = roomLeaves(E);
  const top = x => {
    if (x < 66 || x > 544) return 27;
    const broken = x < 166 ? 45 : x < 211 ? 36 : x < 376 ? 58 : x < 452 ? 43 : x < 494 ? 87 : 48;
    return Math.round(broken + 21 * roomWave(x, 0, 23, 1, 1021));
  };
  const W = roomWall(0, 590, 150, top, 1022, { holes: [[176, 73, 200, 106], [462, 73, 486, 106]] });
  const green = R => {
    const wind = still ? null : x => Math.sin(T * 1.4 + x * 0.3) * gust * 2;
    roomWallGreen(R, W, SE, wind);
    roomIvy(R, 8, 29, 58, 31, SE, sun, wind);
    roomIvy(R, 496, W.crest, 27, 20, SE, sun, wind);
    roomIvy(R, 349, W.crest, 29, 23, SE, sun, wind);
  };
  E.cypress(130, 142, 106); E.cypress(153, 142, 122); E.cypress(476, 142, 93); E.cypress(464, 142, 79);
  const key = SE + '|' + sun + '|' + snow + '|' + still;
  landKept(E, 'ruinhall|' + key, 0, 154, R => {
    roomMasonry(R, W, { sun, gone: 7 });
    R(0, 149, 590, 4, '#75674e');
    hallRoof(R, W, sun, snow); hallPlaster(R, sun);
    roomRubble(R, 62, 152, 40, 8, 1027); roomRubble(R, 250, 152, 30, 6, 1028);
    roomRubble(R, 474, 152, 34, 9, 1029); roomRubble(R, 574, 152, 30, 10, 1030);
    if (still) green(R);
  });
  if (!still) green(R);
  E.paving(150, '#b8ac8e', 'rgba(60,44,20,.12)');
  E.bare(() => {
    landKept(E, 'hallfloor|' + SE + '|' + snow, 150, 40, put => hallFloor(put, SE, snow));
    E.shade(0, 150, 590); landCastTree(E, 302, 163, 110, 150, leaves ? 0.8 : 0.3);
  });
  Q.ways();
  Q.people.push([163, () => {
    landKept(E, 'halltree|' + key, 0, 124, R => {
      hallBoughs(R, sun, snow);
      if (leaves) {
        hallCrown(R, leaves, sun, SE);
        if (still) hallSprays(R, leaves, SE, 0, 0);
      }
    });
    hallOak(R, sun, snow);
    if (leaves && !still) E.air(() => hallSprays(R, leaves, SE, T, gust));
  }]);
  Q.people.push([170, () => roomBlock(R, 44, 170, 34, 11)], [184, () => roomBlock(R, 520, 184, 28, 9)]);
});
// A wine jar with its foot at x, y: long in the body and coming to a point, with a narrow neck and two handles.
// lean: how far its head stands to one side of its foot; sun: the side the light is on.
function roomJar(R, x, y, lean, sun, c) {
  const prof = [3, 3, 2, 2, 2, 2, 2, 3, 4, 5, 6, 6, 6, 6, 6, 6, 5, 5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1], n = prof.length, cl = shade(c, 1.2), cd = shade(c, 0.72);
  prof.forEach((hw, i) => { const ox = x + Math.round(lean * (n - i) / n), yy = y - n + i, e = Math.max(1, hw >> 1); R(ox - hw, yy, hw * 2, 1, c); if (hw > 1) { R(sun > 0 ? ox - hw : ox + hw - e, yy, e, 1, cl); R(sun > 0 ? ox + hw - e : ox - hw, yy, e, 1, cd); } if (i > 1 && i < 8) { R(ox - 5, yy, 1, 1, cd); R(ox + 4, yy, 1, 1, cd); } });
  R(x + lean - 5, y - n + 2, 3, 1, cd); R(x + lean + 2, y - n + 2, 3, 1, cd); R(x + lean - 3, y - n, 6, 1, cl);
}
// A cobweb in a corner at x, y, spreading dx and dy from it.
function roomWeb(R, x, y, dx, dy) {
  for (const [ux, uy] of [[1, 0.06], [0.86, 0.42], [0.5, 0.82], [0.08, 1]]) for (let k = 2; k < 14; k++) R(Math.round(x + dx * ux * k / 14), Math.round(y + dy * uy * k / 14), 1, 1, 'rgba(226,226,214,.2)');
  for (const r of [0.45, 0.75]) for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI / 2; R(Math.round(x + dx * Math.cos(a) * r), Math.round(y + dy * Math.sin(a) * r), 1, 1, 'rgba(226,226,214,.16)'); }
}
// The spring of each vault is level with the capitals. The broad arch in front
// stands clear of a second ring of stone, further back in the shade.
function cellarVault(R, cx) {
  const face = ['#8b7b68', '#9a8a73', '#827360', '#ab9b82', '#998776'];
  const H = (a, b) => wildHash(a, b, 1032 + cx);
  for (let x = -98; x <= 98; x++) {
    const u = cx + x, curve = Math.sqrt(1 - x * x / (99 * 99));
    const a = Math.round(61 - 59 * curve), b = Math.round(62 - 46 * curve), c = Math.round(63 - 36 * curve);
    const k = Math.acos(-x / 99) * 19 / Math.PI, i = Math.floor(k);
    R(u, 0, 1, a, '#15151d');
    if (a > 6) R(u, a - 6, 1, 4, '#30282a');
    R(u, a, 1, c - a, '#33292a');
    R(u, c, 1, 9, 'rgba(16,12,21,.52)'); R(u, c + 9, 1, 6, 'rgba(16,12,21,.23)');
    R(u, b, 1, c - b, i % 3 ? '#574b44' : '#493d39');
    R(u, c - 2, 1, 2, '#736050'); R(u, c, 1, 1, '#302827');
    if (k - i < 0.14) R(u, b, 1, c - b, '#261e20');
    const w = i === 9 ? 4 : 0, joint = k - i < 0.09, colour = face[Math.floor(H(i, 2) * face.length)];
    R(u, a, 1, b - a + w, joint ? '#382e28' : w ? '#bf9c70' : colour);
    R(u, a, 1, 2, joint ? '#241c1a' : '#dbc292');
    R(u, b - 2 + w, 1, 2, '#59483b'); R(u, b + w, 1, 1, '#261f23');
    if (k - i >= 0.09 && k - i < 0.16) R(u, a + 1, 1, b - a - 3 + w, '#c6b291');
    if (b - a > 8 && H(x + 100, 1) < 0.12) R(u, b - 5, 2, 2, '#716250');
  }
  // Chips in the face of the stones catch a little of the light.
  for (let j = 0; j < 34; j++) {
    const x = cx - 89 + Math.floor(H(j, 3) * 177), y = 61 + Math.floor(H(j, 4) * 78);
    R(x, y, 2 + j % 4, 1, j % 3 === 0 ? '#85756a' : '#443739');
    if (j % 4 === 0) R(x + 1, y - 1, 3, 1, '#8b7966');
  }
  R(cx - 5, 6, 10, 2, '#88623e'); R(cx - 4, 8, 8, 5, '#a87d50');
  R(cx - 2, 8, 4, 7, '#73543a'); R(cx - 2, 8, 4, 2, '#edd199');
}

function cellarPier(R, x) {
  const stone = ['#806d5c', '#948272', '#857668', '#a18d78'];
  for (const d of [-1, 1]) {
    R(x + (d > 0 ? 9 : -27), 65, 18, 85, 'rgba(12,10,20,.34)');
    R(x + (d > 0 ? 9 : -17), 65, 8, 85, 'rgba(12,10,20,.36)');
  }
  R(x - 12, 62, 24, 88, '#312828');
  for (let i = 0; i < 7; i++) {
    const y = 66 + 11 * i, a = x - 9;
    R(a, y, 19, 10, stone[(i + x) % 4]); R(a, y, 4, 10, '#554746');
    R(a + 5, y, 1, 10, '#6d5b4c'); R(a + 16, y, 3, 10, '#beaa8b');
    R(a + 7, y + 3, 6, 1, '#756458'); R(a + 10 + i % 4, y + 7, 2, 1, '#beaa8b');
    if (i % 3 === 0) R(a + 15, y, 4, 2, '#645448');
  }
  for (const [y, w, h] of [[53, 17, 5], [58, 14, 4], [62, 12, 3], [141, 12, 4], [145, 15, 5]]) {
    R(x - w, y, w * 2, h, '#473939'); R(x - w + 3, y, w * 2 - 3, h - 1, '#8b7763');
    R(x - w + 1, y, 2 * w - 1, 1, '#cbb598'); R(x + w - 5, y, 5, h - 1, '#ad997e');
  }
  R(x - 9, 65, 19, 3, '#59483e');
}

// A pair of empty meat hooks. The alternate links show the edge of the iron.
function cellarHook(R, x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = y + i * 5;
    if (i % 2) {
      R(x - 2, a, 5, 7, '#1f191a'); R(x - 1, a + 2, 3, 3, '#584940'); R(x + 2, a + 1, 1, 4, '#967552');
    } else {
      R(x - 1, a, 2, 7, '#231c1c'); R(x + 1, a, 1, 5, '#75604e');
    }
  }
  const b = y + 5 * n;
  R(x - 1, b, 3, 8, '#1a171a'); R(x - 6, b + 7, 7, 3, '#21191a');
  R(x - 8, b + 2, 3, 6, '#201a1b'); R(x - 7, b, 1, 4, '#917655');
  R(x - 5, b + 7, 5, 1, '#9a7950'); R(x + 1, b + 2, 1, 4, '#78624b');
}

// The wine jars narrow to a point and stand in sand. Some still have a pitch
// seal over the mouth and a mark from the potter below the handles.
function cellarJar(R, x, y, h, lean, colour, sealed) {
  const dark = shade(colour, 0.45), mid = shade(colour, 0.73), light = shade(colour, 1.28);
  const a = x + lean, b = y - h, r = Math.round(h * 0.22);
  for (const d of [-1, 1]) {
    const u = a + d * (r - 1);
    R(Math.min(a, u), b + 5, r, 3, dark); R(u - 1, b + 5, 3, 11, mid);
    R(Math.min(a, u), b + 5, r, 1, light); R(u + 1, b + 6, 1, 8, colour);
  }
  for (let i = 0; i < h; i++) {
    const v = i / h, cx = x + Math.round(lean * (1 - v));
    const w = Math.round(v < 0.27 ? 3 : r * (v < 0.46 ? 0.4 + 0.6 * Math.sin((v - 0.27) * 8) : 1 - 0.84 * Math.pow((v - 0.46) / 0.54, 1.65)));
    R(cx - w, b + i, w * 2, 1, dark);
    R(cx - Math.floor(w * 0.7), b + i, Math.max(1, Math.floor(w * 1.6)), 1, mid);
    R(cx - Math.floor(w * 0.3), b + i, w, 1, colour);
    if (v < 0.7) R(cx + Math.floor(w * 0.45), b + i, 2, 1, light);
    if (i === 3 || i === 6 || i === Math.round(h * 0.46)) R(cx - w, b + i, w * 2, 1, '#efb16b');
  }
  R(a - 5, b, 10, 3, dark); R(a - 4, b, 9, 2, light);
  R(a - 3, b, 6, 1, '#381d18');
  if (sealed) { R(a - 3, b - 2, 6, 3, '#472721'); R(a - 2, b - 2, 5, 1, '#bf8750'); }
  const u = x + Math.round(lean / 2), v = b + Math.round(h / 2);
  R(u - 2, v, 1, 4, dark); R(u + 1, v, 1, sealed ? 4 : 2, dark); R(u - 2, v + 3, 3, 1, dark);
}

function cellarWine(R) {
  const wood = '#785033', dark = '#39231e', edge = '#b68145';
  R(15, 106, 94, 44, 'rgba(17,10,14,.43)');
  for (const x of [25, 45, 65, 85, 105]) roomJar(R, x, 129, x % 3 - 2, -1, '#944029');
  R(18, 101, 95, 29, 'rgba(19,10,13,.36)');
  for (const y of [109, 127]) {
    R(18, y, 97, 5, dark); R(19, y, 96, 3, wood); R(20, y, 94, 1, edge);
    for (let x = 23; x < 114; x += 13) R(x, y + 2, 2, 2, '#362320');
  }
  for (const [x, h, lean, c] of [[28, 39, -3, '#be5530'], [48, 45, 2, '#ce7444'], [71, 41, -1, '#ad4424'], [95, 36, 5, '#d88b55']]) {
    cellarJar(R, x, 151, h, lean, c, x !== 71);
  }
  // A broken one lies across their feet, the neck in two pieces.
  landBlob(R, 98, 143, 14, 6, dark); landBlob(R, 98, 142, 12, 5, '#ae4f2d');
  R(90, 138, 14, 2, '#e18a50'); R(103, 138, 2, 9, '#592925'); R(110, 140, 4, 5, '#89412e');
  R(116, 143, 5, 4, '#99452c'); R(119, 142, 2, 5, '#da7c48');
  for (let y = 146; y < 150; y++) R(18 + (y % 3) * 2, y, 100, 1, y === 146 ? '#c09d68' : '#89664a');
  for (let i = 0; i < 33; i++) R(21 + Math.floor(wildHash(i, 1, 1033) * 95), 145 + i % 5, 2 + i % 3, 1, i % 2 ? '#dfb677' : '#6d4b37');

  // The great storage jar is sunk to its shoulders. Its lid has slipped to one side.
  for (let i = 0; i < 30; i++) {
    const w = Math.round(14 + 11 * Math.sin(i / 14)), x = 554 - w, y = 120 + i;
    R(x, y, w * 2, 1, '#52291f'); R(x, y, w + 11, 1, '#8e4127');
    R(x + 1, y, w - 2, 1, '#b65b33'); R(x + 3, y, 4, 1, i < 18 ? '#e79152' : '#c6713e');
    if (i === 10 || i === 13 || i === 25) {
      R(x, y, 2 * w, 1, '#572820'); R(x + 2, y - 1, w + 10, 1, '#e39c59');
    }
  }
  for (const d of [-1, 1]) {
    const x = d > 0 ? 570 : 528;
    R(x, 121, 10, 3, '#783422'); R(d > 0 ? x + 7 : x, 121, 3, 11, '#984025');
    R(x, 121, 9, 1, '#e38e51'); R(x, 131, 10, 2, '#6c2d1d');
  }
  for (let i = 0; i < 37; i++) {
    const x = 533 + i, y = 136 + Math.abs(i % 8 - 4);
    R(x, y, 1, 2, i < 21 ? '#de904d' : '#aa5f35');
  }
  R(540, 114, 28, 8, '#713826'); R(537, 113, 34, 5, '#ac5130'); R(538, 113, 32, 2, '#e99459');
  R(541, 113, 26, 2, '#2f1a19');
  for (let i = 0; i < 29; i++) {
    const y = 109 + Math.floor(i / 6);
    R(546 + i, y, 1, 3, dark); R(546 + i, y, 1, 1, i % 7 ? edge : wood);
  }
}

function cellarRack(R) {
  R(207, 87, 84, 63, 'rgba(16,12,17,.46)');
  for (const x of [213, 249, 281]) {
    R(x - 1, 85, 5, 65, '#32221e'); R(x + 1, 85, 2, 65, '#96603b'); R(x + 2, 85, 1, 65, '#b57b46');
  }
  for (const y of [94, 117, 140]) {
    R(211, y, 77, 6, '#2c1c1c'); R(210, y, 78, 4, '#724023'); R(211, y, 77, 1, '#c39359');
    for (const x of [213, 249, 281]) R(x, y + 1, 2, 2, '#341c18');
    for (let i = 0; i < 5; i++) R(211 + (y * 7 + i * 17) % 63, y + 2, 9, 1, '#532d1d');
  }
  for (const [x, y, c] of [[224, 94, '#b76a41'], [239, 94, '#97502c']]) {
    roomJar(R, x, y, 0, -1, c);
    R(x - 5, y - 4, 10, 4, '#6d4830'); R(x - 6, y - 5, 12, 2, '#ab8054');
  }
  for (const [x, y, c] of [[258, 117, '#659187'], [273, 117, '#bd6038'], [231, 140, '#a07a50']]) {
    R(x - 5, y - 3, 10, 3, '#38251e');
    R(x - 4, y - 16, 8, 8, shade(c, 0.7)); R(x - 5, y - 16, 10, 2, shade(c, 1.24));
    landBlob(R, x, y - 7, 7, 6, shade(c, 0.58)); landBlob(R, x + 1, y - 8, 5, 5, c);
    R(x + 2, y - 11, 2, 4, shade(c, 1.42)); R(x - 5, y - 7, 10, 1, '#d9ae68');
  }
  for (const [x, y, n] of [[220, 117, 3], [260, 94, 2], [263, 140, 1]]) {
    for (let i = 0; i < n; i++) {
      const a = y - i * 4;
      R(x + 3, a - 4, 14, 4, '#845339'); R(x, a - 6, 20, 3, '#b07948');
      R(x + 1, a - 6, 19, 1, '#dec189'); R(x + 1, a - 3, 17, 1, '#503024');
    }
  }
  roomWeb(R, 280, 99, -20, 14); roomWeb(R, 216, 122, 12, 14);
}

// The sides of the embrasure catch the light outside. Each space between
// the bars casts its own shaft, widening towards the flagstones.
function cellarGrate(E) {
  const R = E.R, night = E.night, iron = '#231f24';
  const sky = mixHex('#faeed4', '#6293bb', night), high = mixHex('#fffbee', '#9fb6d4', night);
  const edge = mixHex('#ebc185', '#65728b', night);
  R(473, 32, 58, 30, '#221d23');
  R(477, 35, 48, 21, sky); R(477, 35, 48, 10, high);
  for (let y = 0; y < 20; y++) {
    R(525, 36 + y, 4, 1, y % 7 === 0 ? '#55443b' : '#866e56');
    R(474, 36 + y, 3, 1, y % 7 === 0 ? '#594734' : edge);
  }
  const over = E.wx.over || 0, day = (1 - night) * (1 - 0.6 * over);
  const colour = day > 0.15 ? 'rgba(255,233,174,' + (0.19 * day) + ')' : 'rgba(157,192,255,' + (0.09 * night * (1 - over)) + ')';
  // The shafts go past the foot of the picture. The crossbar breaks each patch of light in two.
  const top = 47, base = 202, gap = 8, spread = 20;
  for (let i = 0; i < 5; i++) {
    const x = 477 + 10 * i, a = 320 + 25 * i;
    if (i) {
      R(x - 2, 35, 2, 21, iron); R(x - 3, 36, 1, 19, '#614939');
    }
    E.shaft([[x, top], [x + gap, top], [a + spread, base], [a, base]]);
    E.bare(() => {
      for (let y = 154; y < 190; y++) {
        if (y >= 168 && y <= 172) continue;
        const v = (y - top) / (base - top), w = Math.round(gap + (spread - gap) * v);
        R(x + Math.round(v * (a - x)), y, w, 1, colour);
      }
    });
  }
  R(477, 44, 48, 3, iron); R(477, 44, 48, 1, '#6e503d');
  for (let x = 486; x < 525; x += 10) {
    R(x - 2, 43, 4, 5, '#392f2c'); R(x - 1, 44, 2, 2, edge);
  }
  const sill = mixHex('#a58056', '#4b4960', night);
  for (let i = 0; i < 5; i++) {
    R(476 - 2 * i, 56 + i, 49 + 3 * i, 1, i === 4 ? edge : sill);
    for (let j = 0; j < 4; j++) R(485 + j * 10 - i * 2, 56 + i, 3, 1, '#463b33');
  }
}

function cellarFlags(E) {
  const R = E.R, H = (i, j) => wildHash(i, j, 1034);
  E.floor(150, '#695f56', '#433b3e', 'flags');
  E.bare(() => {
    for (const x of [0, 197, 394, 590]) {
      for (let i = 0; i < 7; i++) R(x - 16 - i * 3, 150 + i * 2, 31 + i, 2, 'rgba(19,15,24,.36)');
    }
    for (let i = 0; i < 100; i++) {
      const x = Math.floor(H(i, 1) * 590), y = 154 + Math.floor(H(i, 2) * 34);
      if (x > 120 && x < 522 && i % 3) continue;
      R(x, y, 2 + i % 4, 1, i % 2 ? '#4e4038' : '#90806a');
    }
    for (const x of [94, 220, 361, 510]) for (let i = 0; i < 8; i++) {
      const a = x + 5 * i, b = 175 + Math.round(Math.sin(i + x) * 2);
      R(a, b, 6, 1, '#423637'); R(a, b + 1, 1, 2, '#54483e'); R(a + 2, b + 1, 3, 1, '#8e7b61');
    }
    for (let i = 0; i < 28; i++) {
      const x = (i % 3 ? 34 : 508) + Math.floor(H(i, 3) * 75), y = 153 + Math.floor(H(i, 4) * 17);
      R(x - 2, y, 7, 2, '#3d2c29'); R(x, y - 1, 4 + i % 4, 2, '#9d492d');
      R(x + 1, y - 2, 3, 1, '#cd8852');
    }
    R(0, 150, 590, 12, 'rgba(20,14,27,.22)'); R(0, 150, 590, 6, 'rgba(18,12,16,.3)');
    for (let i = 0; i < 6; i++) R(0, 172 + i * 3, 590, 3, 'rgba(17,12,24,' + (0.05 + 0.04 * i) + ')');
  });
}

roomAdd('room_ruin_1', 'ruin', { indoor: true, stone: '#817367', light: -1, doors: [[150, 150, 50], [320, 150, 52], [490, 150, 50]], stand: [404, 174], find: [250, 162] }, (E, Q) => {
  const W = roomWall(0, 590, 150, 0, 1031, { ch: 10 });
  landKept(E, 'cellar', 0, 152, R => {
    R(0, 0, 590, 152, '#191820');
    roomMasonry(R, W, { pal: '#88796b', sun: -1, green: 12, gone: 3 });
    R(0, 0, 590, 150, 'rgba(18,19,33,.37)');
    for (const x of [98, 295, 492]) {
      cellarVault(R, x);
      for (let i = 0; i < 7; i++) {
        R(x - 98 + i * 7, 65, 7, 85, 'rgba(13,11,21,' + (0.6 - i * 0.09) + ')');
        R(x + 91 - i * 7, 65, 7, 85, 'rgba(13,11,21,' + (0.5 - i * 0.08) + ')');
      }
    }
    for (const x of [0, 197, 394, 590]) cellarPier(R, x);
    roomWeb(R, 208, 65, 34, 22); roomWeb(R, 384, 64, -29, 24); roomWeb(R, 11, 64, 30, 26);
    cellarHook(R, 264, 14, 7); cellarHook(R, 306, 15, 4);
    cellarWine(R); cellarRack(R);
    R(465, 26, 72, 6, '#4b4140'); R(466, 26, 70, 2, '#b3a48c');
    R(467, 32, 6, 27, '#917861'); R(531, 32, 5, 26, '#443433');
    R(465, 59, 70, 7, '#403436'); R(464, 60, 72, 3, '#a38b71'); R(465, 66, 70, 3, 'rgba(16,12,17,.54)');
  });
  cellarFlags(E);
  cellarGrate(E);
  Q.ways();
});
// A painted room. The dancers, birds and little views of the country are painted in pairs
// facing one another. The bird on the far right is all but gone.
function ruinFresco(R, cx, cy, subject, dir) {
  const ink = '#291e24', gold = '#e2ac4b', ivory = '#fbe5ad', green = '#537254';
  const P = (x, y, w, h, col) => R(cx + (dir > 0 ? x : -x - w), cy + y, w, h, col);
  const dot = (x, y, c) => P(x, y, 1, 1, c);
  const oval = (x, y, w, h, c) => landBlob(P, x, y, w, h, c);
  const line = (x, y, a, b, w, c) => landLimb(P, x, y, a, b, w, 1, c);
  if (subject === 'villa') {
    // An inlet. The reflected columns break up in the water.
    for (const [r, c] of [[21, '#672b24'], [20, gold], [19, ink], [18, ivory], [17, '#83b0ae']]) oval(0, 0, r, r, c);
    for (let y = -6; y < 17; y++) {
      const w = Math.round(Math.sqrt(289 - y * y));
      P(-w, y, w * 2, 1, y < -1 ? '#bdd0b0' : y < 4 ? '#dbca94' : y < 10 ? '#498187' : '#325965');
    }
    oval(-5, -9, 3, 3, ivory); P(1, -8, 9, 1, '#d2d5ac');
    for (let x = -16; x < 17; x++) {
      const y = Math.round(-4 + 2 * Math.cos(x * 0.45) + 0.7 * Math.sin(x));
      P(x, y, 1, 4 - y, '#768e83');
    }
    P(-16, 1, 25, 4, '#576c4c'); P(-14, 4, 26, 2, '#374d42'); P(-13, 6, 20, 1, '#b8894f');
    for (const x of [-12, -9, 7, 10]) {
      const h = x === -9 ? 8 : x === 7 ? 6 : 4;
      P(x, -h, 1, h + 4, ink); oval(x, -h + 1, 2, h, '#1c4641'); P(x - 1, 3 - h * 2, 1, h, green);
    }
    P(-7, -3, 12, 7, '#99522e'); P(-6, -4, 10, 1, '#d47a40'); P(-8, -2, 14, 1, ink);
    P(-7, -1, 12, 5, '#7c5138'); P(-7, -1, 12, 1, ivory); P(-8, 4, 14, 1, '#f4cd87');
    for (let i = -7; i <= 4; i += 2) { P(i, 0, 1, 4, ivory); P(i, 7, 1, 2 + (i & 2), '#95b39d'); }
    for (const [x, y, w] of [[-11, 8, 5], [-4, 10, 3], [0, 9, 6], [6, 7, 7], [-5, 13, 5], [3, 12, 3]]) P(x, y, w, 1, '#d4ce97');
    return;
  }
  if (subject === 'bird') {
    // A peacock perched on a sprig of myrtle. The eyes of his train hang down past the berries.
    for (let x = -11; x <= 21; x++) {
      const y = 9 - Math.round(x * x / 64);
      P(x, y, 1, 2, '#453326'); dot(x, y, gold);
      if (x > 6 && x % 4 === 0) {
        line(x, y, x + 4, y + 3, 3, green); line(x, y - 2, x + 3, y - 6, 3, '#829450');
        oval(x, y + 4, 2, 2, '#6b221e'); P(x - 1, y + 3, 2, 2, '#f18738');
      }
    }
    for (const [x, y] of [[-21, 10], [-19, 16], [-15, 21], [-10, 23], [-14, 11], [-9, 16]]) {
      line(-4, -1, x, y, 3, '#224945'); line(-4, 0, x, y, 2, '#63945d');
      oval(x, y, 3, 4, '#2a6660'); oval(x, y, 2, 3, gold); oval(x, y, 2, 2, '#142e49'); dot(x, y - 1, '#7ec4b1');
    }
    for (const x of [0, 4]) { line(x, 3, x + 1, 8, 1, gold); P(x, 8, 4, 1, gold); }
    oval(1, -1, 10, 7, '#172d3c'); oval(2, -2, 9, 7, '#1c6176');
    for (let y = -15; y < 0; y++) {
      const x = 5 + Math.round(1.7 * Math.sin(y / 3));
      P(x, y, 6, 1, '#183c59'); P(x + 1, y, 4, 1, '#307e92'); dot(x + 5, y, '#90cec3');
    }
    for (let i = -1; i <= 1; i++) { line(8, -16, 7 + i * 4, -21, 1, ink); P(6 + i * 4, -22, 3, 2, gold); }
    oval(10, -15, 5, 4, '#204d67'); P(9, -17, 5, 2, ivory); dot(11, -16, ink);
    P(14, -16, 3, 2, gold); P(16, -15, 3, 1, ivory);
    oval(-2, -2, 8, 5, '#b69948'); oval(-2, -3, 8, 4, '#559e89');
    for (let i = 0; i < 4; i++) line(2 - i * 2, -4, -7 - i * 2, 3 - i, 2, '#214b55');
    return;
  }
  // One foot lifted, the veil blown back over the arm.
  const silk = '#468386', flesh = '#f4bb85', fold = '#bc7953';
  for (let i = 0; i < 36; i++) {
    const x = i - 18, y = Math.round(-14 - 8 * Math.cos(x * 0.19) + x / 6);
    P(x, y, 1, 5, '#294e59'); P(x, y, 1, 3, silk); dot(x, y, '#99cbaf');
  }
  line(-17, -8, -20, 5, 3, silk); line(15, -4, 18, -9, 3, silk);
  line(-3, 8, -5, 15, 3, fold); line(-5, 15, -14, 11, 3, flesh); P(-16, 10, 2, 5, flesh);
  line(4, 10, 1, 21, 3, flesh); P(0, 21, 5, 2, flesh);
  line(-1, -7, -10, -4, 3, flesh); line(-10, -4, -16, -9, 2, flesh);
  line(3, -7, 11, -10, 3, flesh); line(11, -10, 16, -6, 2, flesh);
  oval(1, -13, 5, 5, ink); oval(-4, -15, 3, 3, ink);
  P(1, -15, 4, 6, flesh); P(5, -13, 1, 2, flesh); dot(3, -13, ink); P(0, -10, 3, 4, flesh);
  P(-2, -17, 2, 7, gold); dot(0, -12, ivory);
  oval(1, -5, 5, 5, ivory); line(-3, -7, 3, -2, 2, fold);
  for (let i = 0; i < 15; i++) {
    const x = -3 - Math.round(i * i / 15), w = 7 + i;
    P(x, i, w, 1, fold); P(x + 1, i, w - 2, 1, i > 12 ? gold : ivory);
    for (let j = 1; j < 4; j++) dot(x + Math.floor(j * w / 4), i, '#d7a773');
  }
  P(-4, -1, 9, 2, '#702e27'); P(-2, -1, 3, 2, gold);
}
// Water has got behind the plaster. Along the break the coloured coat gives out first, then the
// coarse lime under it. The stones show in the same courses wherever the wall is bare.
function ruinPlaster(R) {
  const stone = ['#8b735e', '#6a5b52', '#997a5d', '#795f50', '#877061', '#a05438'];
  for (const [x, y, n, d] of [[10, 46, 49, 1], [63, 68, 45, -1], [114, 14, 54, 1], [148, 47, 42, 1], [163, 80, 24, -1],
    [300, 39, 31, -1], [368, 19, 34, -1], [398, 115, 34, 1], [458, 58, 49, 1], [483, 64, 20, -1], [569, 64, 41, -1]]) {
    for (let i = 0; i < n; i++) {
      const u = x + d * Math.round(0.42 * i + 2 * Math.sin(i * 0.37) + 3 * Math.sin(i * 0.17));
      R(u, y + i, 1 + (i % 5 === 2 ? 1 : 0), 1, 'rgba(35,19,17,.64)');
      if (i % 4) R(u + 1, y + i, 1, 1, 'rgba(255,224,165,.43)');
    }
  }
  const patches = [[4, 112, 22, 32], [32, 123, 11, 9], [136, 32, 23, 22], [135, 57, 8, 17],
    [185, 112, 9, 6], [266, 130, 20, 26], [280, 103, 9, 14], [349, 15, 12, 8], [356, 42, 7, 6],
    [405, 133, 18, 19], [474, 105, 16, 25], [450, 114, 18, 14], [579, 28, 31, 31], [562, 62, 7, 15],
    [586, 147, 20, 13]];
  // Two breaks which meet have no rim between them.
  for (let row = 11; row < 150; row++) {
    const breaks = [];
    for (const [i, [x, y, w, h]] of patches.entries()) {
      const k = row - y, seed = 1050 + i;
      if (Math.abs(k) > h) continue;
      const span = w * Math.sqrt(1 - k * k / (h * h));
      const edge = d => x + Math.round(k * 0.23 + d * (span * (0.6 + 0.72 * roomWave(row, d, 5, 1, seed)) + wildHash(k, d, seed) * 3));
      breaks.push([edge(-1), edge(1)]);
    }
    breaks.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < breaks.length; i++) {
      const a = breaks[i][0], left = 2 + Math.floor(wildHash(a, row, 1045) * 3);
      let b = breaks[i][1];
      while (i + 1 < breaks.length && breaks[i + 1][0] <= b + 5) b = Math.max(b, breaks[++i][1]);
      R(a - left - 2, row, b - a + left + 7, 1, '#b79971');
      R(a - left, row, b - a + left + 2, 1, '#dfc69a');
      if (b <= a + 4) continue;
      R(a, row, b - a, 1, '#4a3830');
      const band = Math.floor(row / 7), j = row % 7;
      if (j !== 6) {
        const off = (band % 2) * 8;
        for (let u = Math.floor((a - off) / 16) * 16 + off; u < b; u += 16) {
          const l = Math.max(u + (j === 0 ? 2 : 1), a), r = Math.min(u + 16, b);
          if (r <= l) continue;
          const c = stone[Math.floor(wildHash(u, band, 1044) * stone.length)];
          R(l, row, r - l, 1, j === 0 ? shade(c, 1.24) : j === 5 ? shade(c, 0.78) : c);
          const nick = u + 2 + Math.floor(wildHash(u, row, 1046) * 11);
          if (nick >= l && nick + 1 < r) R(nick, row, 2, 1, shade(c, 0.82));
        }
      }
      R(a, row, 2, 1, 'rgba(30,15,12,.55)'); R(b, row, 1 + (row & 1), 1, '#fff0c6');
      if (wildHash(b, row, 1047) > 0.68) R(b + 5 + Math.floor(wildHash(b, row, 1048) * 5), row, 2, 1, '#cfb88e');
    }
  }
}

// A theatre mask hangs from a garland above each arch.
function ruinGarland(R, x, pale) {
  const ink = '#392128', gold = '#df993c', leaf = '#305349', face = pale ? '#f4cf8a' : '#d77b42';
  for (const d of [-1, 1]) {
    for (let i = 0; i < 27; i++) {
      const u = x + d * i, v = 49 + Math.round(11 * (1 - i * i / 676));
      R(u, v, 1, 3, leaf);
      if (i % 3 === 0) {
        R(u, v - 2, 2, 3, '#728044'); R(u + d, v - 3, 1, 2, '#acaa5c');
        R(u, v + 2, 2, 2, '#466348'); R(u - d, v + 4, 1, 1, leaf);
      }
      if (i % 8 === 1) { R(u - 1, v, 3, 3, '#962e28'); R(u, v, 2, 2, '#e76a30'); }
    }
    const a = x + d * 26;
    R(a - 2, 47, 5, 4, '#99422a'); R(a - 1, 48, 3, 2, gold); R(a, 52, 1, 9, '#984629'); R(a - 1, 60, 3, 3, gold);
  }
  landBlob(R, x, 65, 9, 9, ink); landBlob(R, x, 68, 7, 9, '#86432b');
  for (let i = -3; i <= 3; i++) {
    const y = 56 + Math.round(i * i * 0.7);
    R(x + 2 * i - 1, y, 3, 4, '#aa592d'); R(x + 2 * i - 1, y, 2, 2, gold);
  }
  landBlob(R, x, 67, 6, 8, face);
  R(x - 5, 64, 4, 2, ink); R(x + 1, 64, 4, 2, ink); R(x - 1, 64, 1, 5, '#ffe3a0'); R(x, 66, 1, 3, '#ad532b');
  landBlob(R, x, 71, 3, pale ? 3 : 2, ink);
}
roomAdd('room_ruin_2', 'ruin', { indoor: true, stone: '#a8a08c', doors: [[96, 150, 48], [320, 150, 50], [520, 150, 48]], stand: [404, 174], find: [226, 162] }, (E, Q) => {
  const red = '#9c3125', dark = '#241e21', ochre = '#cc9138', gold = '#dcaa52', cream = '#ebd7ab', teal = '#29484b';
  landKept(E, 'painted', 0, 150, R => {
    const frame = (x, y, w, h, c) => {
      R(x, y, w, 1, c); R(x, y + h - 1, w, 1, c); R(x, y, 1, h, c); R(x + w - 1, y, 1, h, c);
    };
    R(0, 0, 590, 150, '#1a1612'); R(0, 11, 590, 139, cream);
    // An egg and a dart under the ceiling and a running scroll between two gilt lines.
    R(0, 11, 590, 7, '#867053'); R(0, 11, 590, 1, '#e9c982');
    for (let x = 0; x < 590; x += 8) {
      R(x, 12, 5, 4, '#bea575'); R(x + 1, 12, 3, 3, cream); R(x + 2, 15, 1, 2, '#d6ad65'); R(x + 6, 13, 1, 3, cream);
    }
    R(0, 18, 590, 16, teal); R(0, 18, 590, 1, '#192a31'); R(0, 33, 590, 1, '#46706a');
    for (let x = 0; x < 590; x += 24) {
      for (let i = 0; i < 24; i++) {
        const y = 25 + Math.round(4 * Math.cos(i * Math.PI / 12));
        R(x + i, y, 1, 2, '#c8964f'); R(x + i, y, 1, 1, cream);
      }
      for (const d of [0, 1]) {
        const a = x + 12 * d, y = 23 + 5 * d;
        R(a - 2, y, 5, 1, gold); R(a, y - 2, 1, 5, gold); R(a - 1, y - 1, 3, 3, red); R(a, y, 1, 1, cream);
      }
    }
    for (const y of [34, 118]) {
      R(0, y, 590, 5, '#74472b'); R(0, y, 590, 3, ochre); R(0, y, 590, 1, '#efc26d'); R(0, y + 4, 590, 1, '#3e2925');
    }
    R(0, 123, 590, 27, dark);
    for (let x = 0; x < 590; x += 48) {
      frame(x + 1, 126, 46, 21, '#863d2f');
      for (let k = -3; k <= 3; k++) {
        const y = 130 + Math.abs(k) * 3;
        landLimb(R, x + 24, 144, x + 24 + k * 5, y, 2, 1, '#658255');
        R(x + 23 + k * 5, y, 3, 2, k ? ochre : red);
      }
      R(x + 20, 142, 9, 2, '#ab6335'); R(x + 22, 144, 5, 1, gold);
    }
    const panels = [[6, 58, red, 'dancer', 1], [136, 202, dark, 'villa', 1], [212, 280, red, 'bird', 1],
      [360, 414, ochre, 'dancer', -1], [424, 480, red, 'villa', -1], [558, 606, dark, 'bird', -1]];
    for (const [x, end, c, subject, dir] of panels) {
      const w = end - x, line = c === ochre ? '#893129' : gold;
      R(x, 39, w, 79, shade(c, 0.75)); R(x + 2, 40, w - 4, 76, c);
      frame(x + 3, 42, w - 6, 72, line); frame(x + 6, 45, w - 12, 66, shade(c, 1.32));
      for (const u of [x + 5, end - 6]) for (const y of [44, 111]) {
        R(u - 1, y - 1, 3, 3, line); R(u, y - 2, 1, 5, line); R(u, y, 1, 1, cream);
      }
      ruinFresco(R, x + (w >> 1), 77, subject, dir);
    }
    for (const x of [96, 320, 520]) {
      R(x - 34, 40, 68, 77, '#e3c698'); R(x - 32, 41, 64, 75, '#f0dfba');
      frame(x - 32, 42, 64, 43, red); frame(x - 30, 44, 60, 39, '#d7a363');
      ruinGarland(R, x, x === 320);
      frame(x - 30, 88, 60, 28, '#c29457');
    }
    // Water marks come down through the border. Specks of bare lime show through the old colours.
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(wildHash(i, 1, 1043) * 590), n = 14 + Math.floor(wildHash(i, 2, 1043) * 82);
      for (let j = 0; j < n; j += 3) {
        const w = Math.ceil((n - j) / 13);
        R(x + Math.round(Math.sin(j / 7 + i)), 12 + j, w, 3, 'rgba(63,34,23,.11)');
      }
    }
    for (let i = 0; i < 1700; i++) {
      const x = Math.floor(wildHash(i, 3, 1043) * 590), y = 14 + Math.floor(wildHash(i, 4, 1043) * 134);
      R(x, y, 1 + i % 3, 1, i % 5 ? 'rgba(42,21,16,.12)' : 'rgba(255,230,186,.38)');
    }
    ruinPlaster(R);
    for (const x of [207, 419]) {
      // The painted stems carry real bronze lamps. Smoke has blackened the wall above each wick.
      R(x - 3, 39, 7, 78, teal); R(x - 1, 46, 2, 68, ochre); R(x, 45, 1, 67, gold);
      for (let i = 0; i < 4; i++) {
        R(x - 2, 74 + i * 10, 5, 3, gold); R(x - 1, 75 + i * 10, 3, 1, '#9d5232');
      }
      R(x - 3, 112, 7, 3, gold); R(x - 4, 115, 9, 2, '#7d4823');
      for (let k = 0; k < 19; k++) {
        const w = 3 + (k >> 2);
        R(x - w + Math.round(Math.sin(k / 3)), 58 - k, 2 * w, 1, 'rgba(19,14,14,' + (0.65 - k * 0.032).toFixed(3) + ')');
      }
      R(x - 2, 62, 5, 10, '#583320'); R(x - 1, 63, 2, 8, '#bc7b37');
      R(x - 5, 65, 11, 3, '#693522'); R(x - 6, 64, 13, 2, '#b07637'); R(x - 5, 64, 9, 1, '#f6c969');
    }
  });
  E.lamp(207, 62); E.lamp(419, 62);
  E.floor(150, '#cfc6b0', '#8a8272', 'tiles');
  E.bare(() => landKept(E, 'paintedfloor', 150, 40, R => {
    // A black and white meander, and a rosette in the same colours as the wall.
    R(0, 150, 590, 10, '#756653'); R(0, 151, 590, 8, dark); R(0, 152, 590, 6, cream);
    for (let x = 0; x < 590; x += 16) {
      R(x, 153, 12, 1, dark); R(x, 153, 2, 3, dark); R(x + 10, 153, 2, 4, dark);
      R(x + 5, 156, 9, 1, dark); R(x + 4, 155, 3, 2, dark);
    }
    for (const [w, h, c] of [[65, 12, dark], [62, 11, cream], [55, 10, red], [51, 9, '#e4cea1'], [44, 8, teal]]) landBlob(R, 300, 174, w, h, c);
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * i / 6;
      for (let j = 1; j <= 12; j++) {
        const x = 300 + Math.round(3.3 * j * Math.cos(a)), y = 174 + Math.round(0.52 * j * Math.sin(a));
        const w = 2 + Math.round(4 * Math.sin(j * Math.PI / 12) * Math.abs(Math.sin(a)));
        R(x - w, y, w * 2, 1, i % 2 ? gold : cream);
      }
    }
    landBlob(R, 300, 174, 14, 3, red); landBlob(R, 300, 174, 7, 2, gold);
    // Some of the fallen pieces still have paint on them.
    for (const x of [16, 134, 263, 412, 470, 580]) for (let i = 0; i < 16; i++) {
      const px = x + Math.floor(wildHash(i, x, 1042) * 52) - 26;
      const y = 151 + Math.floor(19 * Math.pow(wildHash(i, x, 1043), 3)), w = 2 + i % 6;
      R(px, y + 1, w + 1, 1, '#80705c'); R(px, y, w, 1, '#eee0c3');
      if (w >= 5) R(px + 1, y - 1, w - 2, 1, [red, teal, '#c4a273', cream][i % 4]);
    }
  }));
  Q.ways();
});
// What is left of the god. One shoulder is broken away and the head has rolled into the corner.
// The marble is warm where it catches the sun and blue in the deep folds of the mantle.
function sanctuaryMarble(R) {
  const glint = '#f3dfbb', light = '#c4b99f', stone = '#999688', grey = '#747472', low = '#535559', dark = '#333239';
  const stroke = (x, y, a, b, w, c) => landLimb(R, x, y, a, b, w, 1, c);
  // The base has been prised loose. The bronze letters are gone and the holes for their pins remain.
  for (const [x, y, w, h, c] of [[266, 144, 68, 6, grey], [270, 140, 60, 5, stone], [273, 123, 54, 18, stone], [269, 120, 62, 5, light], [272, 117, 56, 4, stone]]) {
    R(x, y, w, h, c); R(x, y, w, 1, light); R(x + w - 8, y + 1, 8, h - 1, low);
    R(x, y + 1, 3, h - 1, grey); R(x, y + h - 1, w, 1, dark);
  }
  R(279, 127, 36, 12, grey); R(280, 129, 34, 10, '#938c78'); R(279, 139, 36, 1, light);
  for (let j = 0; j < 2; j++) for (let x = 283 + j * 4; x < 313 - j * 3; x += 4) {
    R(x, 131 + j * 4, 1, 1, low); R(x + 2, 132 + j * 4, 1, 1, dark);
  }
  for (let i = 0; i < 36; i++) {
    const y = 123 + Math.round(5 * Math.sin(i * Math.PI / 35));
    R(279 + i, y, 1, 2, '#59442a');
    if (i % 3 === 0) { R(278 + i, y, 2, 3, '#81652f'); R(279 + i, y, 1, 2, '#bf9140'); }
  }
  stroke(318, 124, 324, 134, 1, low); stroke(324, 134, 322, 141, 1, dark); stroke(322, 141, 327, 149, 2, dark);
  // The cast shadow, the long end of the cloak and the feet, one drawn back.
  for (let i = 0; i < 59; i++) R(291 + (i >> 3), 58 + i, 37 - (i >> 4), 1, 'rgba(10,9,13,.44)');
  for (let i = 0; i < 50; i++) {
    const x = 310 + Math.round(i / 7 + 1.6 * Math.sin(i / 9));
    R(x, 64 + i, 11, 1, low); R(x + 2, 64 + i, 4, 1, grey); R(x + 7, 64 + i, 1, 1, stone);
  }
  R(301, 115, 20, 2, low); R(303, 115, 15, 1, stone);
  for (const [x, y, d] of [[290, 117, -1], [307, 115, 1]]) {
    R(x - 3, 100, 7, y - 100, stone); R(x - 3, 102, 3, y - 103, light);
    const u = x + (d < 0 ? -8 : -3);
    R(u, y - 3, 12, 3, grey); R(u + 1, y - 4, 9, 2, light); R(u + 1, y - 3, 5, 1, glint);
    for (let j = 1; j < 5; j++) R(u + 2 * j, y - 2, 1, 1, stone);
  }
  // Chisel marks on the neck and the stump of his right arm.
  for (let i = 0; i < 11; i++) {
    const y = 51 + [2, 2, 3, 1, 1, 2, 2, 0, 1, 1, 3][i];
    R(293 + i, y, 1, 61 - y, i < 6 ? light : grey); R(293 + i, y, 1, 2, glint); R(293 + i, y + 2, 1, 1, grey);
  }
  for (let i = 0; i < 28; i++) {
    const x = 282 + Math.round(Math.max(0, 5 - i) * 1.6 + Math.max(0, i - 10) * 0.36);
    const w = 314 - x - Math.max(0, 4 - i) - Math.max(0, Math.round((i - 8) * 0.2));
    R(x, 57 + i, w, 1, stone); R(x + 1, 57 + i, w - 9, 1, light); R(x + w - 5, 57 + i, 5, 1, grey);
    if (i < 10) R(x + 2, 57 + i, 7, 1, glint);
  }
  for (let i = 0; i < 12; i++) {
    const x = 276 + Math.round(Math.abs(5 - i) * 0.85), y = 60 + i;
    R(x, y, 286 - x, 1, i < 3 ? glint : i < 8 ? light : stone);
    R(x - i % 2, y, 2, 1, i % 3 ? grey : low);
  }
  stroke(287, 69, 296, 70, 2, grey); stroke(296, 69, 297, 64, 1, stone);
  stroke(296, 62, 291, 60, 1, grey); stroke(297, 72, 298, 76, 1, grey); stroke(287, 72, 290, 80, 2, stone);
  // A bent knee pulls the pleats to one side. Below it the hem falls in scallops.
  for (let i = 0; i < 30; i++) {
    const x = 284 - Math.round(2 * Math.sin(i / 8) + i / 10), y = 81 + i, w = 29 + (i >> 3);
    R(x, y, w, 1, grey);
    for (let j = 0; j < 5; j++) {
      const u = x + j * 6 + Math.round(2 * Math.sin(i / 8 + j * 0.8)), n = j === 1 ? 6 : 4;
      R(u, y, n, 1, j < 3 ? light : stone); R(u, y, 1, 1, j < 3 ? glint : light);
      if (i === 29) { R(u, y + 1, n, 1, stone); R(u + 1, y + 2, n - 1, 1, grey); }
    }
  }
  for (let i = 0; i < 28; i++) {
    const y = 82 - Math.round(i * i * 0.027), x = 284 + i;
    R(x, y - 3, 1, 13, grey); R(x, y - 3, 1, 3, glint); R(x, y, 1, 2, stone);
    R(x, y + 3, 1, 3, light); R(x, y + 8, 1, 1, stone);
  }
  // A round clasp and his one hand, gathering the folds.
  landBlob(R, 311, 62, 6, 6, grey); landBlob(R, 310, 61, 5, 5, light); landBlob(R, 310, 61, 3, 3, stone);
  R(309, 59, 2, 3, glint);
  for (let i = 0; i < 17; i++) {
    const x = 312 + Math.round(5 * Math.sin(i / 8)), y = 63 + i;
    R(x, y, 8, 1, grey); R(x, y, 5, 1, stone); R(x, y, 2, 1, light);
  }
  for (let i = 0; i < 15; i++) {
    const y = 82 - Math.round(i * 0.45);
    R(306 + i, y, 1, 7, grey); R(306 + i, y, 1, 4, light); R(306 + i, y, 1, 1, glint);
  }
  for (let i = 0; i < 4; i++) { R(301 + i, 82 + i * 2, 6, 2, grey); R(301 + i, 82 + i * 2, 6, 1, light); }
  // The head has come to rest against the base. The sun catches the brow and the bridge of the nose.
  const colours = { a: dark, b: low, c: grey, d: stone, e: light, f: glint };
  const rows = [
    '       bcdccbb',
    '     cdeccbedccbb',
    '   bcddbcdecbceecba',
    '  cddbeedbcedecccbb',
    ' bdebccdcccdecbccbaa',
    ' bccffffffceddbeecba',
    '  cefeefffeeecbcbbda',
    '  deeeeeddeedddccaba',
    '  eedddccbceebcdecca',
    '  cbaaeaaabddcbecbba',
    '  cbbfeccceddcebcdaa',
    '  dcefeeddeddcbebbaa',
    '  deefedddcdcbcdcba',
    '  ccbabcecdcbcbbcba',
    ' bdeedddeecdcbccaa',
    ' bccbaabccdbdcbbba',
    ' bcdeddecbcbccaba',
    ' acdbcbbcdcbabca',
    '  abcdccbbcbbba',
    '   abbabccbaa'
  ];
  R(329, 148, 26, 2, '#242329');
  rows.forEach((row, j) => {
    const left = 333 - Math.floor(j / 5);
    for (let i = 0; i < row.length; i++) if (row[i] !== ' ') R(left + i, 129 + j, 1, 1, colours[row[i]]);
  });
}
// The conch behind him. A line of gold runs up each rib. On the right the arch has shed two
// stones and a piece of the shell with them, baring the courses behind it.
function sanctuaryShell(R) {
  const flutes = ['#182327', '#1e3639', '#254447', '#355757', '#426765', '#608078'];
  const arch = ['#847466', '#a39880', '#b2a389', '#968671', '#c4b793'];
  const joint = '#34282a', gilding = '#c4934f';
  const colour = (x, y) => {
    const r = Math.sqrt(x * x + y * y);
    if (r >= 73) return null;
    const angle = Math.atan2(y, x) / Math.PI, stone = angle * 19, i = Math.floor(stone), t = stone - i;
    const split = r > 42 && (i === 4 || i === 5 || (i === 6 && t < 0.26));
    if (split && r > 52 + Math.floor(4 * Math.sin(x * 0.84) + x * 0.14)) return null;
    if (r >= 70) return r > 72 ? joint : '#655648';
    if (r >= 58) {
      if (t < 0.09 || r < 59) return joint;
      if (r >= 69 || t > 0.91) return '#d6c7a5';
      if (r < 61 || r >= 67) return '#7c6d57';
      if (r > 64 && r < 66) return gilding;
      return arch[(i * 2 + 1) % 5];
    }
    if (r > 55) return '#161a1e';
    if (split && r > 47 + Math.round(2 * Math.sin(x))) return '#342d28';
    const rib = angle * 13, u = rib - Math.floor(rib);
    if (u < 0.08) return r > 51 ? '#f1c678' : gilding;
    const lip = r + Math.round(3 * Math.sin(u * Math.PI));
    if (lip > 55) return '#243036';
    if (lip >= 54) return '#bf9353';
    const n = Math.round(1 + 3.3 * Math.sin(u * Math.PI) + x / 58 - (r < 32 ? 1 : 0));
    return flutes[clamp(n, 0, 5)];
  };
  for (let y = 0; y <= 73; y++) {
    let last = null, left = 0;
    for (let x = -73; x <= 73; x++) {
      const c = colour(x, y);
      if (last === c) continue;
      if (last) R(300 + left, 86 - y, x - left, 1, last);
      last = c; left = x;
    }
  }
  R(242, 87, 116, 63, '#162022');
  for (let i = 0; i < 10; i++) {
    const x = 245 + i * 11;
    R(x, 88, 11, 59, flutes[i < 3 ? 0 : i < 6 ? 1 : i < 9 ? 2 : 1]);
    R(x, 88, 1, 59, '#162127'); R(x + 1, 89, 1, 56, '#43514b');
  }
  R(242, 86, 116, 3, joint); R(242, 86, 116, 1, gilding); R(242, 90, 116, 1, '#886437');
  R(243, 144, 114, 6, '#25252a'); R(243, 144, 114, 1, '#5c594a');
  for (let i = 0; i < 24; i++) {
    const a = i / 23 * Math.PI;
    R(299 + Math.round(50 * Math.cos(a)), 85 - Math.round(50 * Math.sin(a)), 2, 2, '#ddaf59');
  }
  for (const x of [235, 365]) {
    R(x - 7, 86, 14, 64, '#625b53'); R(x - 5, 86, 10, 62, '#bdb096');
    for (let i = -4; i < 5; i += 3) {
      R(x + i, 90, 1, 52, '#7c6e5e'); R(x + i + 1, 90, 1, 52, '#e3d3ac');
    }
    for (const y of [82, 142]) {
      R(x - 10, y, 20, 8, '#5d5042'); R(x - 9, y + 1, 18, 5, '#968674');
      R(x - 11, y, 22, 2, '#d7bf96'); R(x - 8, y + 5, 16, 1, '#d9a85d');
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = 244 + Math.floor(wildHash(i, 1, 1063) * 22), h = 2 + i % 5;
    R(x, 150 - h, 6, h, '#655746'); R(x, 150 - h, 4, 1, '#b4a384'); R(x + 4, 151 - h, 1, h - 1, '#897867');
  }
}

// Pilasters against the old wall. What is left of the paint lies deepest in the grooves.
function sanctuaryPillar(R, x, broken) {
  const base = '#655952', lit = '#c5b797', face = '#a19782', dark = '#433c39';
  R(x + 4, 34, 19, 116, 'rgba(27,19,17,.32)');
  for (let i = -10; i <= 10; i++) {
    const top = broken ? 87 + Math.round(0.53 * i + Math.sin(i) * 3) : 34;
    R(x + i, top, 1, 142 - top, i < -7 ? lit : i > 6 ? base : face);
    if ((i + 10) % 4 === 0) R(x + i, top + 1, 1, 140 - top, i > 6 ? dark : '#726254');
    if ((i + 10) % 4 === 1) R(x + i, top + 1, 1, 140 - top, i > 6 ? face : lit);
    if (broken) R(x + i, top, 1, 4, i % 3 ? face : lit);
  }
  for (const y of [broken ? 103 : 57, 116]) {
    R(x - 10, y, 21, 1, base); R(x - 9, y + 1, 13, 1, lit);
    for (let i = 0; i < 8; i++) R(x - 8 + i, y + Math.round(i * 0.7 + Math.sin(i)), 1, 1, dark);
  }
  for (const [w, y, h] of [[16, 144, 6], [13, 141, 4], [11, 138, 4], [12, 35, 4], [15, 25, 11], [18, 22, 4]]) {
    if (broken && y < 100) continue;
    R(x - w, y, w * 2, h, base); R(x - w, y, w * 2 - 6, h - 1, face);
    R(x - w, y, w * 2, 1, lit); R(x - w, y + h - 1, w * 2, 1, dark);
  }
  if (!broken) for (const d of [-1, 1]) {
    const a = x + 11 * d;
    landBlob(R, a, 31, 6, 6, base); landBlob(R, a, 30, 5, 5, lit);
    landBlob(R, a, 30, 3, 3, base); R(a, 29, 2, 2, face);
    for (let i = 0; i < 3; i++) landLimb(R, x, 35, x + d * i * 3, 27 + i, 2, 1, '#6d5844');
  }
}

function sanctuaryWall(R) {
  R(0, 0, 590, 150, '#1c1719');
  roomMasonry(R, roomWall(0, 590, 150, 15, 1051), { pal: '#827464', green: 46, gone: 5 });
  R(0, 9, 590, 17, '#45332b'); R(0, 11, 590, 12, '#7e3b29');
  R(0, 10, 590, 1, '#d5ad63'); R(0, 22, 590, 1, '#b08950'); R(0, 24, 590, 2, '#95816b');
  for (let x = 0; x < 590; x += 20) {
    R(x, 13, 12, 2, '#c5a46a'); R(x, 13, 2, 7, '#c5a46a'); R(x + 5, 17, 7, 2, '#c5a46a');
    R(x + 11, 13, 2, 8, '#c5a46a'); R(x + 15, 13, 3, 8, '#4f3129');
  }
  for (const x of [72, 180, 435, 526]) {
    // A red band ran behind the offerings. The damp has eaten into it from below.
    for (let i = -30; i < 30; i++) {
      const h = Math.round(44 + roomWave(x + i, 1, 8, 1, 1054) * 36 + 4 * Math.sin(i));
      R(x + i, 26, 1, h, '#a78a68');
      R(x + i, 26, 1, h - 4, Math.abs(i) === 27 ? '#daaa60' : '#76352a');
      R(x + i, 26, 1, h - 4, 'rgba(29,16,17,' + (0.22 * wildHash(x, i, 1055)).toFixed(2) + ')');
    }
    // A wreath bound at the foot and a star within.
    for (let i = 0; i < 26; i++) {
      const a = 1.91 + (i / 25) * 5.6, u = x + Math.round(17 * Math.cos(a)), y = 57 + Math.round(17 * Math.sin(a));
      R(u - 1, y - 1, 3, 3, '#855629'); R(u, y - 1, 2, 2, '#daa857');
      landLimb(R, u, y, u + 6 * Math.cos(a - 0.8), y + 6 * Math.sin(a - 0.8), 2, 1, '#bf914a');
    }
    if (x === 72 || x === 526) {
      landBlob(R, x, 57, 10, 10, '#c6984b');
      landBlob(R, x + (x === 72 ? 4 : -4), 55, 9, 9, '#773328');
    } else for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, r = i % 2 ? 7 : 11;
      landLimb(R, x, 57, x + r * Math.cos(a), 57 + r * Math.sin(a), 3, 1, '#d6ab59');
    }
    R(x - 1, 56, 3, 3, '#f1cb7d'); R(x - 4, 74, 8, 2, '#a97539');
  }
  for (let i = 0; i < 36; i++) {
    const x = Math.floor(590 * wildHash(i, 1, 1056)), n = Math.floor(15 + 96 * wildHash(i, 2, 1056));
    for (let y = 10; y < n; y += 2) {
      const w = Math.ceil((n - y) / 12);
      R(x + Math.round(Math.sin(y / 6)), y, w, 2, 'rgba(35,24,17,.16)');
      if (i % 2 && y % 6 === 0) R(x + w, y, 1, 2, 'rgba(214,183,119,.42)');
    }
  }
  for (let i = 0; i < 850; i++) R(Math.floor(590 * wildHash(i, 3, 1056)), 16 + Math.floor(125 * wildHash(i, 4, 1056)), i % 3 + 1, 1, i % 4 ? 'rgba(30,17,20,.14)' : 'rgba(222,189,127,.28)');
  R(0, 143, 590, 7, '#534d40'); R(0, 144, 590, 1, '#a09171'); R(0, 149, 590, 1, '#382e27');
  for (const x of [20, 124, 213, 387, 484, 574]) sanctuaryPillar(R, x, x === 484);
  sanctuaryShell(R);
  // Thin roots have found the split in the roof and the hollow where the stones gave way.
  for (const [x, y, len] of [[324, 1, 18], [337, 3, 45], [341, 4, 56], [345, 6, 34], [352, 31, 17], [483, 22, 50], [492, 23, 37], [38, 16, 56]]) {
    for (let i = 0; i < len; i++) {
      const u = x + Math.round(2 * Math.sin(i / 8) + Math.sin(i / 4 + x));
      R(u, y + i, i < len / 3 ? 2 : 1, 1, '#473927');
      if (i % 5 === 1 && wildHash(i, x, 1057) < 0.72) {
        const a = i % 2 ? u - 3 : u;
        R(a, y + i, 4, 3, '#3e4928'); R(a, y + i, 3, 1, '#82874a'); R(a + 1, y + i + 1, 2, 3, '#586032');
      }
    }
  }
  sanctuaryMarble(R);
  roomWeb(R, 0, 25, 35, 32); roomWeb(R, 590, 25, -38, 45); roomWeb(R, 243, 90, 20, 27);
}
// The flagstones lifted, and the earth below them. The cut through the foundations keeps within
// the ground closed to the walker. The ladder is set against the far lip.
function sanctuaryDig(R) {
  const earth = '#6f4931', clay = '#976740', dust = '#bb8e59', dark = '#39271d', pit = '#160f11';
  const H = (i, k) => wildHash(i, k, 1058);
  for (let i = 0; i < 460; i++) {
    const x = 65 + Math.floor(H(i, 1) * 280), y = 152 + Math.floor(H(i, 2) * 36);
    if (H(i, 3) * 35 < Math.abs(168 - y)) continue;
    R(x, y, 1 + i % 4, 1, [earth, '#675346', '#b09e81', '#574435'][i % 4]);
  }
  for (const [x, y, w, h] of [[116, 176, 36, 9], [139, 164, 23, 6], [297, 158, 16, 5], [213, 180, 16, 4]]) {
    landBlob(R, x + 2, y + 1, w + 2, h, '#514136');
    landBlob(R, x, y, w, h, earth); landBlob(R, x - 3, y - 2, w - 6, h - 2, clay);
    for (let j = 0; j < w * 2; j++) {
      const a = x - w + Math.floor(2 * w * H(j, x)), b = y - h + Math.floor(h * 2 * H(j, y)), n = 1 + j % 5;
      R(a, b, n, 1, j % 2 ? dark : earth); R(a, b - 1, n, 1, j % 3 ? clay : dust);
    }
  }
  R(193, 157, 96, 20, '#514238'); R(194, 158, 94, 18, '#ab9c81');
  R(196, 160, 90, 15, pit);
  for (let i = 0; i < 9; i++) {
    const x = 196 + i * 10, y = 161 + Math.floor(H(i, 4) * 2);
    R(x, 158, 10, 2, i % 2 ? '#ad9f83' : '#817962'); R(x, 160, 10, 2, dark);
    R(x + 1, 160, 9, 1, '#635543'); R(x + 2, y, 8, 3, earth); R(x + 2, y, 7, 1, clay);
    R(x, y + 3, 10, 2, dark); R(x + 4, y + 3, 4, 1, earth);
    R(x, 174, 10, 2, '#52402f'); R(x + 1, 174, 8, 1, '#bfb496');
  }
  for (let i = 0; i < 13; i++) {
    const w = 6 - Math.floor(i / 3);
    R(196, 161 + i, w, 1, i < 4 ? '#64503f' : dark); R(286 - w, 161 + i, w, 1, dark);
  }
  for (let i = 0; i < 46; i++) {
    const x = 190 + Math.floor(H(i, 6) * 101), y = (i % 2 ? 157 : 174) + Math.floor(H(i, 7) * 3);
    R(x, y, 2 + i % 4, 1, i % 4 ? '#a39374' : '#5b4d3e');
  }
  // A pry bar and the chips struck off by its hook.
  for (let j = 0; j < 33; j++) {
    const y = 181 + Math.floor(j / 6);
    R(246 + j, y + 1, 1, 2, '#332c29'); R(246 + j, y, 1, 1, j % 8 ? '#807a6a' : '#b49564');
  }
  R(245, 180, 2, 3, '#464041'); R(246, 179, 4, 1, '#5c5453');
}

// A pair of brass lamps and the hooks for the men's tools are left where the gang is digging.
function sanctuaryLamps(E) {
  const { R } = E, bronze = '#986331', edge = '#e6b556', iron = '#382627';
  for (const x of [150, 452]) {
    R(x - 2, 118, 4, 31, iron); R(x - 1, 118, 2, 30, bronze); R(x - 1, 120, 1, 22, edge);
    for (const y of [123, 140]) {
      R(x - 3, y, 6, 3, iron); R(x - 2, y, 4, 2, bronze); R(x - 2, y, 2, 1, edge);
    }
    R(x - 7, 147, 14, 3, iron); R(x - 5, 145, 10, 3, bronze); R(x - 4, 145, 6, 1, edge);
    R(x - 6, 116, 12, 4, bronze); R(x - 8, 116, 16, 2, iron); R(x - 7, 116, 14, 1, edge);
    R(x - 4, 118, 4, 1, edge); R(x - 4, 120, 8, 1, iron);
    E.lamp(x, 114, 150);
  }
  for (const x of [162, 177, 536]) {
    const h = x === 177 ? 22 : 29;
    R(x - 5, 150 - h, 10, 2, '#543a2b'); R(x + 2, 149 - h, 2, 2, '#302327');
    R(x - 1, 147 - h, 3, h, iron); R(x, 148 - h, 1, h - 2, '#97724c');
    R(x - 5, 144 - h, 12, 3, '#393439'); R(x - 4, 144 - h, 8, 1, '#847e73'); R(x + 6, 146 - h, 2, 2, '#48413a');
  }
}

roomAdd('room_ruin_heart', 'ruin', { indoor: true, stone: '#9a9282', stand: [392, 174] }, (E, Q) => {
  const { R } = E;
  landKept(E, 'lastroom', 0, 150, sanctuaryWall);
  // An opening in the roof. Half the light misses the statue and falls on the broken pavement.
  const sky = mixHex('#fff1cb', '#597596', E.night);
  R(268, 0, 36, 9, sky);
  for (let i = 0; i < 11; i++) {
    const x = 264 + i * 4, y = [0, 3, 4, 6, 7, 8, 6, 6, 4, 5, 2][i];
    R(x, y, 4, 10 - y, '#332924'); R(x, y, 4, 1, i % 2 ? '#846951' : '#b09366');
  }
  E.shaft([[269, 4], [302, 4], [364, 177], [287, 177]]);
  E.floor(150, '#958c78', '#6c6455', 'flags');
  Q.ways();
  E.shut(196, 160, 286, 175);
  E.bare(() => landKept(E, 'sanctuaryfloor', 150, 40, sanctuaryDig));
  Q.people.push([175, () => {
    for (let i = 0; i < 32; i++) {
      const x = 262 + Math.round(i / 5), y = 173 - i;
      for (const u of [x, x + 13]) {
        R(u, y, 3, 1, '#40271d'); R(u, y, 2, 1, i < 9 ? '#66402c' : '#996038');
        if (i > 14) R(u, y, 1, 1, '#bc8a52');
      }
      if (i % 6 === 3) {
        R(x + 1, y, 14, 2, '#58351f'); R(x + 2, y, 11, 1, i > 10 ? '#cb9251' : '#805430');
        R(x + 1, y, 1, 1, '#372724'); R(x + 13, y, 1, 1, '#372724');
      }
    }
  }, { open: true }]);
  // The two stacks have the same footprint as the slabs that came up.
  for (const [x, y, w, n] of [[160, 170, 34, 3], [150, 178, 38, 2]]) {
    Q.people.push([y, () => {
      R(x - 1, y, w + 3, 1, 'rgba(0,0,0,.3)');
      for (let i = 0; i < n; i++) {
        const a = x + (i % 2) * 2, b = y - 3 * i - 3, width = w - (i % 2) * 4;
        R(a, b, width, 3, '#645b50'); R(a, b, width - 5, 2, '#91846e'); R(a, b, width, 1, '#c4b496');
        R(a + width - 6, b, 1, 2, '#5a5045'); R(a + 4 + 9 * i, b, 2, 1, '#706358');
        if (i === n - 1) { R(a + 2, b - 2, width - 4, 2, '#a2957d'); R(a + 3, b - 2, width - 6, 1, '#bbaa8f'); }
      }
    }]);
  }
  if (Q.V.tier >= 3) sanctuaryLamps(E);
  else roomBones(E, 380, 152, 180, 8, 8, 1052);
});
// ---------- the cellar under the fallen colossus (the main story, saga.js) ----------
// One long vault cut in the rock before the statue was set on it, and in its back wall the footing of the statue, the
// bronze of its heel gone green; a niche low in the footing, broken open, where Glycon laid his account in lead; and
// the floor before it dug up by lamplight, with a spade left in the spoil.
// Seen from the side, the foot is still shod. The straps are cast in the bronze, with a lion boss
// over the ankle. Here and there the green has rubbed away down to the metal.
function vaultSandal(R) {
  const deep = '#142b2b', low = '#255048', green = '#37755f', high = '#61a58a', rim = '#91c6a1';
  const brass = '#b58544', gold = '#e1b76b', brown = '#67482e';
  const H = (i, k) => wildHash(i, k, 1062);
  // The stump of the leg. The socket and the broken lip are visible from below.
  for (let i = 0; i < 49; i++) {
    const x = 244 + i, y = 38 + Math.round(4 * Math.sin(i * 0.21) + H(i >> 1, 1) * 6);
    R(x, y, 1, 75 - y, i < 4 || i > 42 ? low : i < 14 ? high : green);
    R(x, y, 1, 4, deep); R(x, y + 4, 1, 1, rim);
    if (i % 8 === 3) R(x, y + 6, 1, 12, high);
  }
  // The instep falls to the toes. The heel curves back out over the sole.
  for (let i = 0; i < 126; i++) {
    const x = 236 + i, k = (i - 55) / 70;
    const y = i < 9 ? 73 - Math.round(Math.sqrt(81 - (i - 9) * (i - 9)) * 1.65) :
      i < 55 ? 59 : 49 + Math.floor(30 * (1 - Math.pow(1 - k, 2.2)));
    const bottom = 89 - Math.round(4 * Math.sin(i / 126 * Math.PI));
    R(x, y, 1, bottom - y, deep);
    R(x, y + 1, 1, bottom - y - 3, i < 4 ? low : green);
    R(x, y + 1, 1, 2, high);
    if (i >= 55) R(x, y, 1, 1, rim);
    R(x, bottom - 7, 1, 5, low);
    if (i < 12) R(x, y + 3, 1, 5, high);
    for (let j = 0; j < 3; j++) {
      const v = y + 2 + Math.floor(H(i, j) * Math.max(1, bottom - y - 5));
      if (H(i, 11 + j) > 0.5) R(x, v, 1, 1, j === 2 ? high : low);
    }
  }
  for (const [x, y, w] of [[359, 83, 7], [351, 82, 6], [344, 82, 5]]) {
    landBlob(R, x, y, w, 6, deep); landBlob(R, x, y - 1, w - 1, 5, green);
    R(x - 2, y - 4, 5, 2, high); R(x, y - 4, 3, 1, rim);
  }
  // The fixing through the shin has long since torn out.
  landBlob(R, 266, 48, 15, 5, deep); landBlob(R, 266, 47, 12, 3, '#101b1e');
  R(255, 45, 7, 1, rim); R(264, 50, 9, 1, high);
  // Two courses of hobnails follow the turn of the sole.
  for (let i = 0; i < 136; i++) {
    const x = 232 + i, y = 86 + Math.round(2 * Math.cos(i / 22)), end = i < 3 || i >= 133;
    R(x, y + (end ? 2 : 0), 1, 97 - y - (end ? 3 : 0), deep);
    if (!end) {
      R(x, y, 1, 1, rim); R(x, y + 1, 1, 4, green); R(x, 94, 1, 1, high);
      if (i % 7 < 3) R(x, y + 2, 1, 2, i % 7 === 0 ? gold : brass);
      if (i % 9 < 3) R(x, 95, 1, 2, brown);
    }
  }
  const strap = (x, y, a, b) => {
    const n = Math.max(Math.abs(a - x), Math.abs(b - y));
    for (let i = 0; i <= n; i++) {
      const u = x + Math.round((a - x) * i / n), v = y + Math.round((b - y) * i / n);
      R(u - 3, v - 2, 7, 6, deep); R(u - 2, v - 2, 5, 4, low); R(u - 2, v - 2, 2, 4, high);
      if (i % 6 < 2) R(u, v - 2, 1, 1, brass);
    }
  };
  strap(245, 53, 289, 55); strap(251, 53, 240, 85); strap(246, 57, 284, 82);
  strap(289, 54, 253, 85); strap(289, 57, 314, 83); strap(304, 62, 290, 82);
  strap(321, 71, 314, 83); strap(333, 76, 328, 84); strap(340, 77, 337, 85);
  for (let i = 0; i < 185; i++) {
    const x = 245 + Math.floor(92 * H(i, 14)), y = 55 + Math.floor(31 * H(i, 15));
    if (y < 55 + Math.max(0, x - 285) * 0.49) continue;
    R(x, y, 1 + i % 2, 1, i % 3 ? 'rgba(18,44,41,.38)' : 'rgba(197,171,91,.58)');
  }
  // A mane with traces of gilding, two eyes under one brow and the turned muzzle.
  landBlob(R, 269, 64, 14, 14, deep);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, x = 269 + Math.round(11 * Math.cos(a)), y = 64 + Math.round(11 * Math.sin(a));
    landBlob(R, x, y, 3, 3, brown); R(x - 2, y - 2, 4, 2, brass); R(x - 1, y - 2, 2, 1, gold);
  }
  landBlob(R, 269, 64, 9, 10, deep); landBlob(R, 269, 63, 8, 9, green);
  for (const d of [-1, 1]) {
    const x = 269 + 4 * d;
    R(x - 3, 60, 6, 4, low); R(x - 2, 60, 4, 1, rim); R(x - 1, 62, 2, 1, gold);
    R(x - 1, 65, 3, 4, high); R(x, 67, 2, 2, green);
  }
  R(268, 61, 2, 5, high); R(267, 65, 4, 2, deep); R(267, 68, 4, 3, low); R(267, 71, 4, 1, high);
}

// The foundation stones, stained by the bronze. Pale lime marks where they broke the seal
// over the hiding place. A few shards are still standing in the opening.
function vaultFooting(R) {
  const H = (i, k) => wildHash(i, k, 1064);
  R(217, 83, 165, 67, '#33292a'); R(217, 83, 159, 64, '#584c40');
  for (let i = 0; i < 5; i++) {
    const y = 97 + 10 * i;
    for (let j = 0; j < 3; j++) {
      const x = 220 + 49 * j;
      R(x, y, 48, 9, ['#897457', '#9a886d', '#776657'][(i + 2 * j) % 3]);
      R(x, y, 48, 1, '#bfa985'); R(x, y + 1, 2, 8, '#ab916c'); R(x + 46, y + 1, 2, 8, '#615446');
      for (let z = 0; z < 8; z++) R(x + Math.floor(H(z, x + y) * 44), y + 1 + Math.floor(H(z, y) * 7), 2, 1, 'rgba(64,47,33,.28)');
    }
  }
  for (const [x, y, w, h] of [[221, 96, 148, 7], [225, 103, 140, 5], [218, 144, 154, 6]]) {
    R(x, y, w, h, '#6e5841'); R(x, y, w - 10, h - 2, '#a58b6a'); R(x, y, w, 1, '#d2b181');
    R(x + w - 10, y + 1, 2, h - 1, '#735a41'); R(x, y + h - 1, w, 1, '#3f312c');
  }
  for (let i = 0; i < 62; i++) {
    const x = 233 + Math.floor(H(i, 1) * 127), len = 4 + Math.floor(H(i, 2) * 23);
    for (let j = 0; j < len; j += 2) R(x + Math.round(Math.sin(j / 5 + i)), 96 + j, j < 6 ? 3 : 1, 2, j < 8 ? 'rgba(34,83,63,.68)' : 'rgba(54,97,71,.48)');
  }
  R(268, 111, 54, 31, '#655343'); R(269, 112, 51, 28, '#b09c7f');
  R(272, 114, 46, 25, '#46342d'); R(275, 116, 40, 23, '#271e1c'); R(278, 119, 34, 19, '#110e12');
  for (let i = 0; i < 25; i++) {
    for (const d of [-1, 1]) {
      const x = 295 + d * (16 + Math.round(4 * roomWave(i, d * 9, 4, 1, 1063) + 3 * H(i, d)));
      R(x - 2, 114 + i, 4, 1, '#bfac8e'); R(x - 2 * d, 114 + i, 1, 1, '#f2dcab');
    }
  }
  for (let i = 0; i < 39; i++) {
    const h = Math.floor(1 + H(i >> 2, 10) * 4);
    R(275 + i, 112, 1, h, '#c7b18e'); R(275 + i, 111 + h, 1, 1, '#eed2a1');
  }
  // The jambs have split back to the bed under the plaster.
  for (const [x, y, d, n] of [[272, 113, -1, 13], [318, 115, 1, 17], [266, 117, -1, 6], [329, 124, 1, 8]]) {
    for (let i = 0; i < n; i++) {
      const u = x + d * i, v = y + Math.round(i * 0.65 + Math.sin(i));
      R(u, v, 1, 2, '#544331'); R(u, v + 2, 1, 1, '#b09670');
    }
  }
  R(279, 136, 32, 3, '#453428'); R(281, 135, 28, 1, '#312824');
  R(283, 135, 6, 1, '#9f8364'); R(286, 133, 3, 2, '#b29a72'); R(305, 137, 5, 1, '#c8a27a');
  R(271, 139, 47, 3, '#534234'); R(271, 139, 47, 1, '#b39870');
  for (let i = 0; i < 28; i++) {
    const x = 264 + Math.floor(H(i, 4) * 58), y = 144 + Math.floor(H(i, 5) * 6);
    R(x, y - 1, 3 + i % 6, 2, '#776650'); R(x, y - 2, 2 + i % 5, 2, i % 3 ? '#c4b492' : '#e6cd9d');
  }
  vaultSandal(R);
}
// The stones turn over in one long barrel, darker with every course away from the two lamps.
// The lines between them run back to the same point on the wall.
function vaultBarrel(R) {
  const H = (a, b) => wildHash(a, b, 1066);
  const colours = ['#795744', '#88644c', '#735340', '#6c4c3f', '#805f4d', '#93725a'];
  for (let u = 0; u < 590; u++) {
    const x = (u - 295) / 296, y = Math.sqrt(1 - x * x);
    const top = Math.round(70 - 68 * y), spring = Math.round(79 - 64 * y), bottom = Math.round(86 - 55 * y);
    const theta = Math.acos(-x) / Math.PI, k = theta * 41, i = Math.floor(k), t = k - i;
    const key = i === 20, lip = key ? 4 : 0, joint = t < 0.06;
    R(u, 0, 1, bottom, '#191519');
    R(u, bottom, 1, 9, 'rgba(16,12,18,.48)'); R(u, bottom + 9, 1, 6, 'rgba(16,12,18,.2)');
    for (let j = 0; j < 3; j++) {
      const a = spring + Math.round(j * (bottom - spring) / 3), b = spring + Math.round((j + 1) * (bottom - spring) / 3);
      const q = theta * (41 - j * 4) + 0.5 * (j % 2), v = q - Math.floor(q);
      R(u, a, 1, b - a - 1, v < 0.07 ? '#211b1a' : ['#544039', '#453334', '#362c2d'][j]);
      if (v > 0.08 && v < 0.15) R(u, a, 1, b - a - 1, '#655044');
    }
    const c = colours[Math.floor(H(i, 3) * colours.length)];
    R(u, top, 1, spring - top + lip, joint ? '#261d1b' : key ? '#ae8754' : c);
    R(u, top, 1, 1, joint ? '#2d2525' : '#a37f60');
    R(u, spring - 2 + lip, 1, 2, joint ? '#372a25' : '#b4865c');
    R(u, spring + lip, 1, 1, '#241b1b');
    if (t > 0.06 && t < 0.13) R(u, top + 1, 1, spring - top - 2, '#9f7558');
    if (H(u, 4) < 0.23) R(u, top + 3 + Math.floor(4 * H(u, 5)), 1, 2, '#634635');
  }
  landBlob(R, 295, 10, 6, 6, '#593f32'); landBlob(R, 295, 10, 5, 5, '#785638');
  R(291, 9, 8, 2, '#d0a567'); R(294, 6, 2, 8, '#d0a567'); R(294, 9, 2, 2, '#dfc285');
}

// Small blind arches on either side. Under the old plaster the bricks show through in streaks.
function vaultBay(R, cx, w, top) {
  const H = (i, j) => wildHash(i, j, 1067 + cx);
  const grey = '#473a36', edge = '#a1825d', h = 102 - top;
  for (let i = -w; i <= w; i++) {
    const curve = Math.sqrt(1 - i * i / (w * w)), x = cx + i, y = 102 - Math.round(h * curve);
    const k = 15 * Math.acos(i / w) / Math.PI;
    const dark = Math.abs(i) > w - 7, shadow = dark || i < -w + 16;
    R(x, y, 1, 150 - y, '#34282a');
    R(x, y + 1, 1, 6, k % 1 < 0.1 ? grey : Math.floor(k) % 3 ? '#93634a' : '#785442');
    R(x, y + 1, 1, 1, edge);
    R(x, y + 9, 1, 140 - y, dark ? '#73604a' : shadow ? '#282122' : grey);
    if (!dark) {
      R(x, y + 10, 1, 7, '#241d20');
      const n = Math.floor(roomWave(x, cx, 6, 1, 1068) * 30);
      if (y + n < 126) R(x, y + 18, 1, n, '#514339');
    }
  }
  for (let j = 0; j < 7; j++) {
    const y = 95 + j * 7;
    for (let x = cx - w + 12 + (j % 2) * 7; x < cx + w - 18; x += 14) {
      if (H(x, j) < 0.53 || (y < 104 && Math.abs(x - cx) > w - 25)) continue;
      R(x, y, 13, 6, H(j, x) < 0.5 ? '#573c30' : '#673f31'); R(x, y, 12, 1, '#805541');
    }
  }
  for (const d of [-1, 1]) {
    const x = cx + (w - 4) * d;
    R(x - 4, 101, 9, 49, '#6d5a47'); R(x - 4, 101, 2, 49, '#987f5e');
    R(x + 3, 101, 2, 49, '#423731');
    for (const y of [100, 111, 122, 133, 144]) R(x - 4, y, 9, 1, '#423733');
    R(x - 6, 100, 13, 4, '#483931'); R(x - 6, 100, 13, 2, '#947858');
  }
  R(cx - w + 6, 142, w * 2 - 12, 8, '#372e2b'); R(cx - w + 6, 142, w * 2 - 12, 2, edge);
}

// A bracket and its empty cup. On the plaster over it the smoke is still black.
function vaultBracket(R, x) {
  for (let j = 0; j < 25; j++) {
    const w = 3 + (j >> 2), u = x + Math.round(2 * Math.sin(j / 6));
    R(u - w, 89 - j, 2 * w, 1, 'rgba(21,13,14,' + (0.55 - j * 0.02).toFixed(2) + ')');
  }
  R(x - 3, 90, 7, 21, '#211b1d'); R(x - 2, 91, 4, 18, '#524334');
  for (const y of [92, 108]) R(x - 1, y, 2, 1, '#96764d');
  for (const d of [-1, 1]) landLimb(R, x, 106, x + d * 10, 97, 2, 2, '#292127');
  R(x - 12, 96, 25, 3, '#1e1717'); R(x - 11, 96, 21, 1, '#735336');
  for (let j = 0; j < 6; j++) {
    const w = 9 - j;
    R(x - w, 90 + j, w * 2, 1, '#2b2421'); R(x - w + 1, 90 + j, w, 1, '#62432b');
  }
  R(x - 10, 89, 20, 2, '#89643a'); R(x - 6, 89, 13, 1, '#241d1a');
}

function vaultWall(R) {
  R(0, 0, 590, 150, '#201a1c');
  roomMasonry(R, roomWall(0, 590, 150, 20, 1061, { ch: 10 }), { pal: '#766452', sun: -1, green: 0, gone: 3 });
  vaultBarrel(R);
  for (const x of [65, 525]) vaultBay(R, x, 35, 81);
  for (const x of [161, 429]) vaultBay(R, x, 48, 60);
  for (const x of [18, 572]) {
    R(x - 12, 66, 24, 84, '#534336'); R(x - 11, 67, 15, 82, '#76624c'); R(x - 10, 67, 2, 82, '#9b805b');
    for (let j = 0; j < 6; j++) {
      R(x - 12, 67 + 13 * j, 24, 1, '#392d26'); R(x - 10, 68 + 13 * j, 17, 1, '#8d7259');
    }
    for (const y of [62, 142]) {
      R(x - 16, y, 32, 8, '#3a302b'); R(x - 15, y, 28, 6, '#76604c'); R(x - 15, y, 29, 1, '#b0956b');
    }
  }
  for (const x of [120, 470]) vaultBracket(R, x);
  // A coil of rope on a peg, and the notches a man cut to count his days below.
  R(153, 91, 15, 3, '#2d221d'); R(154, 91, 11, 1, '#846244');
  for (let i = 0; i < 5; i++) {
    const cy = 108 + (i >> 1), cx = 158 + i;
    for (let j = 0; j < 105; j++) {
      const a = j * Math.PI / 52, x = cx + Math.round(8 * Math.cos(a)), y = cy + Math.round((14 + i) * Math.sin(a));
      R(x, y, 2, 2, '#39251d'); R(x, y, 1, 1, j % 3 ? '#9e7040' : '#715030');
    }
  }
  R(157, 91, 7, 5, '#493427'); R(157, 91, 6, 3, '#b08c57');
  landLimb(R, 166, 114, 163, 137, 2, 1, '#9c7141');
  for (const [x, y] of [[407, 95], [421, 95], [414, 104]]) {
    for (let j = 0; j < 4; j++) R(x + 3 * j, y, 1, 6, '#ad8861');
    landLimb(R, x - 2, y + 5, x + 11, y, 1, 1, '#ad8861');
  }
  // Rings fixed into the barrel, the remains of the chains that once held the workmen's tackle.
  for (const [x, y, n] of [[93, 37, 8], [101, 35, 5], [399, 25, 4], [503, 38, 9]]) {
    R(x - 3, y - 3, 7, 5, '#342824'); R(x - 2, y - 2, 5, 1, '#765740');
    for (let i = 0; i < n; i++) {
      const w = i % 2 ? 1 : 2, v = y + i * 4;
      R(x - w, v, 2 * w + 1, 1, '#231d1c'); R(x - w, v, 1, 5, '#231d1c'); R(x + w, v, 1, 5, '#231d1c');
      R(x - w, v + 4, 2 * w + 1, 1, '#231d1c'); R(x - w, v + 1, 1, 2, '#907558');
    }
  }
  for (let i = 0; i < 550; i++) {
    const x = Math.floor(590 * wildHash(i, 1, 1069)), y = 44 + Math.floor(104 * wildHash(i, 2, 1069));
    R(x, y, 1 + i % 3, 1, i % 3 ? 'rgba(14,9,12,.17)' : 'rgba(218,170,120,.19)');
  }
  roomWeb(R, 31, 66, 42, 42); roomWeb(R, 559, 68, -37, 46); roomWeb(R, 209, 52, -32, 22);
  vaultFooting(R);
}
// The flags have been levered up. The line of light ends at the far lip, where the earth falls
// away into the hole. What the men have dug out lies in heaps beyond the lamps.
function vaultDig(R) {
  const H = (i, k) => wildHash(i, k, 1071);
  const earth = '#69442b', clay = '#94613c', dust = '#bf8c54', shadow = '#432a20';
  for (let i = 0; i < 310; i++) {
    const x = 151 + Math.floor(275 * H(i, 1)), y = 151 + Math.floor(38 * H(i, 2));
    R(x, y, 1 + i % 4, 1, ['#65503c', '#977651', '#48352c', '#a69979'][i % 4]);
  }
  for (const [x, y, w, h] of [[212, 163, 21, 5], [371, 165, 26, 7], [351, 170, 14, 4], [328, 178, 11, 3]]) {
    landBlob(R, x + 1, y + 1, w + 2, h, shadow); landBlob(R, x, y, w, h, earth);
    landBlob(R, x - 2, y - 1, w - 3, h - 1, clay);
    for (let j = 0; j < w * 2; j++) {
      const a = x + Math.floor(w * (2 * H(x, j) - 1)), b = y + Math.floor(h * (2 * H(y, j) - 1));
      R(a, b, j % 4 + 1, 1, j % 2 ? shadow : earth); R(a, b - 1, 2, 1, j % 2 ? dust : clay);
    }
  }
  R(247, 155, 96, 19, '#534132'); R(248, 156, 94, 16, '#a89773'); R(250, 158, 90, 14, '#130f11');
  for (let i = 0; i < 10; i++) {
    const x = 250 + 9 * i, h = 2 + Math.floor(4 * H(i, 3));
    R(x, 157, 9, 1, i % 3 ? '#d3b580' : '#897154'); R(x, 158, 9, h + 3, '#2f1d18');
    R(x, 158, 9, h, shadow); R(x + 1, 158, 8, 2, earth); R(x + 2, 160, 4, 1, clay);
    R(x + 4, 159 + h, 3, 1, shadow); R(x, 171, 9, 2, '#66503a');
    R(x + 1, 172, 8, 1, '#a79064'); R(x + 2, 173, 3, 1, '#796044');
  }
  for (let i = 0; i < 12; i++) {
    const w = 5 - Math.floor(i / 3);
    R(250, 159 + i, w, 1, i < 6 ? earth : shadow); R(340 - w, 159 + i, w, 1, shadow);
  }
  // Broken paving, a pick laid across the nearest slab and the prints of muddy boots.
  for (const [x, y, w] of [[166, 166, 27], [194, 172, 37], [208, 180, 25]]) {
    R(x, y, w, 2, '#46382d'); R(x + 2, y - 3, w - 3, 4, '#81705a');
    R(x + 3, y - 4, w - 6, 3, '#ad9673'); R(x + w - 8, y - 4, 2, 3, '#74644c');
    R(x + 4, y - 4, w - 11, 1, '#c2b18d');
  }
  for (let i = 0; i < 28; i++) {
    const y = 171 + Math.floor(i / 3);
    R(219 + i, y, 1, 4, '#45301e'); R(219 + i, y, 1, 2, '#bd8550');
  }
  for (let i = -9; i <= 9; i++) {
    const x = 244 - Math.round(i * 0.6 + i * i / 19), w = 4 - Math.floor(Math.abs(i) / 3);
    R(x, 179 + i, w, 1, '#302827'); R(x, 179 + i, 1, 1, '#988770');
  }
  for (let j = 0; j < 8; j++) {
    const x = 262 + 15 * j, y = 177 + j % 2 * 5;
    R(x, y, 3, 2, '#57402b'); R(x + 5, y, 4, 2, earth); R(x + 6, y - 1, 2, 1, '#564030');
  }
  // Two pinched clay bowls, each with its wick drawn out towards the dig.
  for (const [x, d] of [[234, 1], [356, -1]]) {
    const u = x - 4 * d;
    R(u - 6, 157, 13, 2, '#423026'); R(u - 5, 154, 11, 4, '#62361f');
    R(u - 6, 153, 13, 3, '#a05b2b'); R(u - 4, 153, 9, 1, '#f0ad52');
    R(u - 2, 154, 5, 1, '#3a2521'); R(x - 1, 152, 3, 2, '#7c4628');
    R(u - 7 * d - 1, 152, 3, 3, '#b87c39'); R(u - 7 * d, 153, 1, 1, '#462f21');
  }
}

// His men dug for the box. Septimus has put it down by him to draw his sword.
function vaultAccount(R) {
  R(386, 175, 20, 2, '#352824'); R(387, 168, 18, 8, '#27242a'); R(388, 170, 16, 5, '#767076');
  R(389, 166, 14, 2, '#a6a0a0'); R(387, 168, 18, 1, '#c8c0ae');
  for (const x of [390, 400]) { R(x, 167, 2, 8, '#524c4b'); R(x, 167, 1, 6, '#9c886c'); }
  R(394, 168, 4, 5, '#785533'); R(394, 168, 4, 1, '#eec174'); R(395, 170, 2, 2, '#3d2a28');
}

roomAdd('room_vault', 'ruin', { indoor: true, stone: '#8a8070', stand: [420, 174] }, (E, Q) => {
  const { R } = E;
  landKept(E, 'vault', 0, 150, vaultWall);
  E.floor(150, '#82735e', '#564735', 'flags');
  Q.ways();
  E.shut(250, 158, 340, 172);
  E.bare(() => landKept(E, 'vaultfloor', 150, 40, vaultDig));
  if (Q.V.node === 'heart' && Q.V.foes[0] === 'chief') Q.people.push([176, () => vaultAccount(R), { open: true }]);
  // The spade leans into the spoil, its blade still buried.
  Q.people.push([167, () => {
    for (let i = 0; i < 24; i++) {
      const x = 378 + Math.round(i * 0.25), y = 166 - i;
      R(x, y, 3, 1, '#49311e'); R(x, y, 2, 1, '#956336'); R(x, y, 1, 1, '#d39c58');
    }
    R(381, 140, 9, 3, '#52321f'); R(381, 140, 9, 1, '#c98d4d');
    R(378, 161, 9, 6, '#393033'); R(378, 161, 8, 1, '#97856e');
    R(379, 162, 5, 4, '#695d53'); R(379, 160, 3, 7, '#373032'); R(380, 161, 1, 4, '#b6a48e');
    R(381, 166, 6, 5, '#393033'); R(381, 166, 4, 1, '#85786c'); R(382, 167, 3, 2, '#665b4c');
    R(381, 170, 3, 1, '#7d502e'); R(385, 169, 2, 2, '#a16b3e');
  }]);
  for (const x of [234, 356]) E.lamp(x, 151, 157);
});
// ---------- the tomb of the hill-king: its mound, what stands about it, and what is under it ----------
// The stone it is built of under the turf, from its light to its dark; the stone of it that stands out in the
// weather; and the colours its people paint with.
const TOMB_STONE = ['#8c8274', '#746b5f', '#5c544a', '#453f37', '#2e2a25'];
const TOMB_GREY = ['#b4b4ac', '#8f8f88', '#6a6a63', '#4a4a45'];
const TOMB_PAINT = { red: '#a4472e', ochre: '#c8963c', white: '#d8d0bc', black: '#1c1612', blue: '#4a6478' };
// The turf of the mound, as much of it as the picture holds: a round with its middle at cx and its top at y0, hw
// across at its foot (y1), the light on the side the sun is; white on that side and blue on the other when snow
// lies. R is the brush of a picture that is kept. It answers with its five greens, the lightest first.
function roomDome(E, R, cx, y0, y1, hw, seed) {
  const grass = roomGrass(E), sun = sceneSun, sn = E.snow > 0.03 ? Math.min(1, E.snow) : 0, n = y1 - y0, ya = Math.max(0, y0);
  const turf = [1.14, 1.04, 0.94, 0.84, 0.74].map((f, i) => sn ? mixHex(shade(grass, f), ['#f6f8fb', '#e8edf4', '#d3dbe7', '#bcc7d8', '#a6b3c8'][i], 0.82 * sn) : shade(grass, f));
  const half = y => Math.round(hw * Math.sqrt(Math.max(0, 1 - Math.pow(1 - (y - y0) / n, 2.2))));
  for (let y = ya; y < y1; y++) { const g = half(y), ny = (y - y0) / n - 1, xa = Math.max(0, cx - g), xb = Math.min(590, cx + g); let run = -1, xs = xa;
    for (let x = xa; x < xb; x += 2) { const nx = (x - cx) / (hw + 6), nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny * 0.6)), lum = 0.5 + 0.5 * (-nx * sun * 0.9 - ny * 0.42 + nz * 0.3) + (roomWave(x, y, 11, 6, seed) - 0.5) * 0.14 + (roomWave(x, y, 40, 22, seed + 1) - 0.5) * 0.12, t = clamp(Math.floor((0.98 - lum) * 7.4), 0, 4);
      if (t !== run) { if (run >= 0) R(xs, y, x - xs, 1, turf[run]); run = t; xs = x; } }
    if (run >= 0 && xb > xs) R(xs, y, xb - xs, 1, turf[run]); }
  for (let q = 0, tufts = Math.round(hw * (y1 - ya) / 180); q < tufts; q++) { const y = ya + 8 + Math.floor(wildHash(q, 1, seed + 1) * (y1 - ya - 13)), g = half(y), x = cx - g + 8 + Math.floor(wildHash(q, 2, seed + 1) * Math.max(1, g * 2 - 20)); if (x < 0 || x > 588) continue; R(x, y - 2, 1, 3, turf[3]); R(x + 2, y - 3, 1, 4, turf[0]); }      // the grass of it
  return turf;
}
// The downs behind it, pale with the distance.
function roomDowns(E, R, y, seed) {
  const grass = roomGrass(E), far = landWhite(E, mixHex(shade(grass, 0.9), '#9ab0b0', 0.3)), farL = landWhite(E, mixHex(shade(grass, 1.04), '#9ab0b0', 0.3));
  for (let x = 0; x < 590; x += 3) { const h = Math.round(y + Math.sin(x / 70 + seed) * 5 + roomWave(x, 0, 50, 1, seed) * 9); R(x, h, 3, 148 - h, far); R(x, h, 3, 1, farL); }
}
// The wall of pale stones laid dry that holds the mound up either side of its door: from x0 to x1 and y1 up, its
// stones u high, with the turf of the mound (its five greens) hanging over the top of it. top(x): how far up it
// goes there (the same all along, if nothing says).
function roomPaleWall(R, x0, x1, y0, y1, u, seed, turf, top) {
  for (let y = y1 - u, r = 0; y >= y0; y -= u, r++) for (let x = x0 + (r % 2) * u; x < x1; ) { const w = Math.min(x1 - x, u + 1 + Math.floor(wildHash(x, y, seed) * (u + 2))), v = wildHash(x, y, seed + 1);
    if (!top || y >= top(x + (w >> 1))) { R(x, y, w, u, v < 0.14 ? '#77776f' : v < 0.5 ? '#c9c9c0' : v < 0.8 ? '#dcdcd4' : '#eeeee8'); R(x, y + u - 1, w, 1, 'rgba(40,40,34,.3)'); if (u > 3) R(x, y, w, 1, 'rgba(255,255,255,.22)'); }
    x += w + 1; }
  for (let x = x0 - 4; x < x1 + 4; x += 2) { const d = Math.floor(wildHash(x, 1, seed + 2) * (u + 1)), yy = (top ? top(x) : y0) - 3; R(x, yy, 2, 4 + d, turf[2]); if (d > 1) R(x, yy, 1, 2, turf[0]); }
}
// The slab that stops the door of the mound, its left side at x and its foot at y1, w across and h high: cut with
// three spirals that turn into one another, and a row of teeth under them.
function roomTombSlab(R, x, y1, w, h) {
  const k = w / 26, s = v => Math.round(v * k), top = y1 - h, cx = x + (w >> 1);
  R(x, top, w, h, '#77776f'); R(x, top, w, Math.max(3, s(3)), '#4a4a45'); R(x, top, 1, h, '#5a5a55'); R(x + w - 1, top, 1, h, '#5a5a55'); R(x + 1, top + s(3), Math.max(2, s(2)), h - s(4), '#8f8f88');
  for (const [dx, dy] of [[0, 13], [-6, 24], [6, 24]]) for (let an = 0; an < 11; an += 0.5 / k) { const rr = (1 + an * 0.42) * k, px = Math.round(cx + s(dx) + Math.cos(an) * rr), py = Math.round(top + s(dy) + Math.sin(an) * rr); R(px, py, 1, 1, '#3e3e3a'); if (an > 6) R(px + 1, py + 1, 1, 1, '#9c9c94'); }
  for (let q = 0; q < s(9); q++) R(cx - s(9) + q * 2, y1 - s(8) + (q % 2) * 2, 2, 1, '#3e3e3a');
}
// The door of the mound, its middle at cx and its foot at y1, k times the size it is seen at from the road: two
// stones and a third across them, a slit over it for the sun at midwinter with a stone of its own, and its slab.
function roomTombDoor(R, cx, y1, k, sun) {
  const s = v => Math.round(v * k), pal = TOMB_GREY, jh = s(49), jw = s(11), dw = s(13), top = y1 - jh;
  R(cx - dw - s(3), top + s(2), (dw + s(3)) * 2, jh - s(2), '#17140f');
  roomTombSlab(R, cx - dw, y1, dw * 2, jh - s(5));
  landStone(R, cx - dw - jw - 1, top, jw, jh, pal, 1063, sun, { taper: 1 }); landStone(R, cx + dw + 1, top, jw, jh, pal, 1064, sun, { taper: 1 });
  R(cx - s(6), top - s(15), s(14), s(5), '#17140f'); landStone(R, cx - s(12), top - s(20), s(26), s(5), pal, 1066, sun, { flat: true }); landStone(R, cx - s(32), top - s(11), s(64), s(12), pal, 1065, sun, { flat: true });
}
// The great stones laid end to end round the foot of the mound, from x0 to x1 with their feet at y: w wide and h
// high or a little more, and none where gap says (its two ends), which is where the door is.
function roomKerb(R, x0, x1, y, w, h, seed, sun, gap) {
  for (let x = x0, i = 0; x < x1; i++) { const sw = w + Math.floor(wildHash(i, 1, seed) * w * 0.8), sh = h + Math.floor(wildHash(i, 2, seed) * h * 0.7); if (gap && x + sw > gap[0] && x < gap[1]) { x = gap[1]; continue; } landStone(R, x, y - sh, sw, sh, TOMB_GREY, seed + 1 + i, sun, { flat: true }); x += sw + 1 + Math.floor(wildHash(i, 3, seed) * 3); }
}
// What is cut in the stones of the tomb, or painted on them: a spiral (n: how far round it goes), rings about a cup,
// the teeth of a saw (n of them), a row of lozenges (n), or a sun (n across). c: its colour; cl: the side of a cut
// that takes the light, or the line under the teeth, if it has one.
function roomCarve(R, kind, x, y, n, c, cl) {
  if (kind === 'spiral') for (let an = 0; an < n; an += 0.4) { const rr = 2 + an * 0.85, px = Math.round(x + Math.cos(an) * rr), py = Math.round(y + Math.sin(an) * rr * 0.82); R(px, py, 2, 2, c); if (cl && Math.sin(an) < -0.3) R(px, py, 2, 1, cl); }
  else if (kind === 'rings') { for (let an = 0; an < 6.3; an += 0.35) { R(Math.round(x + Math.cos(an) * 7), Math.round(y + Math.sin(an) * 6), 2, 1, c); R(Math.round(x + Math.cos(an) * 4), Math.round(y + Math.sin(an) * 3), 1, 1, c); } R(x - 1, y - 1, 2, 2, TOMB_STONE[4]); }
  else if (kind === 'saw') for (let k = 0; k < n * 6; k++) { const up = Math.abs((k % 12) - 6); R(x + k, y + up, 1, 2, c); if (cl) R(x + k, y + up + 5, 1, 1, cl); }
  else if (kind === 'lozenge') for (let i = 0; i < n; i++) for (let k = -4; k <= 4; k++) { const g = 4 - Math.abs(k); R(x + i * 10 + k, y - g, 1, 1, c); R(x + i * 10 + k, y + g, 1, 1, c); }
  else { for (let an = 0; an < 6.3; an += 0.3) R(Math.round(x + Math.cos(an) * n), Math.round(y + Math.sin(an) * n), 2, 2, c); for (let an = 0; an < 6.3; an += 0.785) for (let k = n + 3; k < n + 7; k++) R(Math.round(x + Math.cos(an) * k), Math.round(y + Math.sin(an) * k), 1, 1, c); R(x - 1, y - 1, 3, 3, c); }
}
// One of the great stones the tomb is built of, set on end: its left side at x, w across and h high from its foot
// (y1), its head leaning lean dots to one side, c the colour of its face, and no two alike (i, seed). The light is
// on its left edge and its head, its right edge is in its own shade, and small stones are packed into the gap beside it.
function roomUpright(R, x, w, h, lean, i, c, seed, y1) {
  const pal = TOMB_STONE;
  for (let q = 0; q < h; q++) { const k = q / (h - 1), ox = Math.round(lean * (1 - k)), cut = q < 4 ? 4 - q : 0, inL = Math.max(0, Math.round((wildHash(q >> 2, i, seed + 1) - 0.5) * 2.4)) + cut, inR = Math.max(0, Math.round((wildHash(q >> 2, i + 20, seed + 1) - 0.5) * 2.4)) + cut, xa = x + ox + inL, ww = w - inL - inR, y = y1 - h + q;
    R(xa, y, ww, 1, c); R(xa, y, 3, 1, pal[0]); R(xa + ww - 5, y, 5, 1, pal[3]); R(xa + ww - 1, y, 1, 1, pal[4]); if (q < 2) R(xa + 2, y, ww - 6, 1, pal[0]); }
  for (let q = 0, n = Math.round(46 * Math.min(1, w * h / 6600)); q < n; q++) { const px = x + 5 + Math.floor(wildHash(q, i, seed + 2) * (w - 14)), py = y1 - h + 6 + Math.floor(wildHash(q, i + 9, seed + 2) * (h - 12)), ox = Math.round(lean * (1 - (py - y1 + h) / h)); R(px + ox, py, 2 + (q % 4), 1, q % 3 ? pal[3] : pal[0]); if (q % 7 === 0) R(px + ox, py + 1, 2, 2, pal[4]); }
  for (let k = 0; k < 30; k += 2) if (20 + i * 5 + k < h - 6) R(x + Math.round(lean * 0.2) + 8 + Math.round(k * 0.3 + Math.sin(k * 0.6 + i) * 2), y1 - h + 20 + i * 5 + k, 1, 2, pal[4]);
  for (let q = 0; q < 5; q++) if (q * 22 + 8 < h) R(x + w - 3 + Math.round(lean * (1 - (110 - q * 20) / h)), y1 - 4 - q * 22, 4, 3, q % 2 ? pal[2] : pal[3]);      // (small stones packed into the gap)
}
// In the open air a worn track leads to the way on. In the hollow the ground beyond it falls away.
// Keep its two verges together so the light can follow the turn of the path.
function tombVerge(look, k) {
  const t = k / 16, bend = look === 'round' ? -7 : look === 'hollow' ? 5 : look === 'portal' ? -2 : 0;
  const a = Math.round(bend * (1 - t) + Math.sin(k * 0.36) * 1.4);
  const g = Math.round((look === 'portal' || look === 'passage' ? 11 : 6) + t * 9);
  return [a - g, a + g];
}

function tombTrack(R, look, x, y, snow, lit) {
  const earth = snow > 0.3 ? ['#746b57', '#9c9885', '#bcbba9', '#dfe4df'] : ['#594429', '#795c37', '#9b7e51', '#c0a16a'];
  for (let k = 0; k < 17; k++) {
    const [l, r] = tombVerge(look, k), b = y + k;
    if (lit) {
      R(x + l, b, 2, 1, '#efbe66'); R(x + r - 2, b, 2, 1, '#efbe66');
      R(x + l + 2, b, r - l - 4, 1, 'rgba(255,197,86,.18)');
    } else {
      if (k >= 14) {
        for (let i = l; i < r; i += 3) if (wildHash(i, k, x) > (k - 14) * 0.26) R(x + i, b, 3, 1, earth[2]);
        continue;
      }
      R(x + l - 1, b, r - l + 2, 1, earth[1]); R(x + l + 1, b, r - l - 2, 1, earth[2]);
      const a = x + l + Math.floor(wildHash(x, k, 1071) * (r - l - 3));
      R(a, b, 2 + k % 3, 1, earth[k % 2 ? 1 : 3]);
      if (k % 4 === 2) {
        const p = x + ((l + r) >> 1) + (k % 8 === 2 ? -4 : 1);
        R(p, b, 3, 2, earth[0]); R(p, b + 2, 3, 1, earth[3]);
      }
    }
  }
}

// The same rings that mark the standing stones of the road are cut here at eye level.
function tombWayStone(R, x, y, h, d, sun, snow) {
  const lean = (a, b, w, n, col) => {
    for (let k = 0; k < n; k++) R(a + d * Math.round((y - b - k) / 15), b + k, w, 1, col);
  };
  barrowSlab(lean, x - 7, y - h, 14, h, sun, snow, x + 1073);
  barrowRing(lean, x, y - h + 10, 4, '#eee0b3', '#504338');
  lean(x - 5, y - h + 17, 10, 3, '#75301c');
  lean(x - 5, y - h + 17, 9, 1, '#e09747');
  if (h > 34) roomCarve(lean, 'lozenge', x, y - h + 26, 1, '#5a4838', '#e9d6ac');
  for (let i = -9; i <= 9; i++) {
    const b = y - 1 - Math.floor(wildHash(i, 1, x) * 4);
    R(x + i, b, 1, y - b, '#434827'); R(x + i, b, 1, 1, snow > 0.3 ? '#e1eff2' : '#a4a44e');
  }
}

const tombDip = k => 5 - Math.round(0.66 * k) + Math.round(2 * Math.sin(k * 0.42));
const tombBend = i => Math.round(8 * Math.sin(i * 0.022));
function tombHollow(E, R, x, y, w, h, sun) {
  const grass = roomGrass(E), hw = w >> 1, far = landWhite(E, mixHex(grass, '#9bb5c0', 0.64));
  const hedge = E.season === 3 ? ['#453c32', '#615340', '#9c8e6a'] : E.season === 2 ? ['#563525', '#844526', '#bc772e'] : ['#263d20', '#446128', '#748b39'];
  for (let k = 0; k < h; k++) {
    const b = y - 1 - k, g = Math.round(hw * roomLow(k / h)), a = x - g;
    R(a, b, g * 2, 1, k > 12 ? far : landWhite(E, shade(grass, k < 5 ? 0.64 : 0.86)));
    const p = x + tombDip(k), n = Math.max(1, 5 - (k >> 2));
    R(p - n, b, n * 2, 1, k > 9 ? '#b6a578' : '#987444'); R(p - n, b, 1, 1, '#d5bd7b');
  }
  for (const d of [-1, 1]) {
    const a = x + d * 20;
    landBush(R, a, y + 3, 21, d > 0 ? 16 : 21, hedge, sun, E.season === 0 ? '#ffe1ad' : E.season === 2 ? '#dc6024' : null, 1074 + d);
    for (let k = 0; k < 9; k++) {
      const p = a + d * (k - 4), b = y - 12 - Math.round(3 * Math.sin(k * 0.39));
      R(p, b, 2, 2, '#543925');
      if (k % 3 === 1) R(p, b - 2, 2, 2, E.snow > 0.3 ? '#ebf5fa' : '#ce4833');
    }
  }
}

function tombOuterWay(E, R, look, x, y, w, h, sun) {
  if (look === 'hollow') tombHollow(E, R, x, y, w, h, sun);
  if (look === 'stones') for (const d of [-1, 1]) tombWayStone(R, x + d * 18, y + 5, h + (d < 0 ? 3 : -4), d, sun, E.snow);
  if (look === 'round') {
    for (let i = 0; i < 84; i++) {
      const a = x - 5 - i, b = y - tombBend(i), n = 5 - (i >> 5);
      R(a, b - 1, 1, n + 2, '#735d3a'); R(a, b, 1, n, i % 7 ? '#a38450' : '#b29c69');
    }
    tombWayStone(R, x + 16, y + 4, h + 4, 1, sun, E.snow);
  }
  tombTrack(R, look, x, y, E.snow, false);
  if (look === 'portal') {
    // The sealed slab belongs to the hill. The last flags of the old causeway lead up to it.
    for (let i = 0; i < 3; i++) {
      const g = 13 + i * 2, b = y + i * 4;
      R(x - g, b, g * 2, 4, '#594933'); R(x - g + 1, b, g * 2 - 2, 3, '#958567');
      R(x - g + 2, b, g * 2 - 5, 1, '#c7b492'); R(x - 7 + i * 5, b, 2, 3, '#65523d');
    }
  }
}

// The cut seen from the foot up. A little stone still juts out on either side of the crawl and of the narrow gap.
function tombCut(look, w, h, d) {
  const hw = w >> 1;
  if (look === 'gap') return k => Math.max(2, Math.round(2 + 3.5 * Math.sin(k / h * Math.PI) + 3 * wildHash(k >> 2, d, 1077) - 1.5));
  if (look === 'crawl') return k => Math.round(hw * roomArch(k / h)) - Math.floor(wildHash(k >> 1, d, 1076) * 3);
  if (look === 'shaft') return k => Math.round(hw * (0.7 + 0.19 * Math.sin(k / h * 2.8)));
  if (look === 'portal') return () => hw - 6;
  return () => hw;
}

// The robbers had propped the mouth of the shaft. A slack rope runs from its peg down past the broken ladder.
function tombShaft(E, R, x, y, w, h, sun, edge) {
  const hw = w >> 1, turf = roomGrass(E), post = '#63391f', bark = '#392319', wood = '#b37a41';
  for (let k = 0; k < 12; k++) {
    const g = Math.round(21 * roomLow(k / 12)), a = x + hw + 25 - g, b = y - k - 1;
    R(a, b, g * 2, 1, landWhite(E, mixHex(turf, '#835937', k > 7 ? 0.32 : 0.73)));
    R(a + (k * 7) % g, b, 5, 1, k % 2 ? '#5e492d' : '#ae814e');
  }
  for (let i = 0; i < 7; i++) {
    const a = x + hw + 8 + i * 4, b = y - 2 - i % 3 * 2;
    R(a, b, 6, 3, '#504234'); R(a, b, 5, 2, '#988468'); R(a + 1, b - 1, 3, 1, '#cebb95');
  }
  for (let k = 0; k < h; k++) {
    const g = edge(k), b = y - k - 1;
    R(x - g - 2, b, 2 * g + 4, 1, '#24170f'); R(x - g + 2, b, g * 2 - 4, 1, '#09070a');
    for (const d of [-1, 1]) R(x + d * (g - 2) - 1, b, 3, 1, k % 6 ? bark : '#765035');
  }
  for (let i = 0; i < 3; i++) {
    const a = x - 8 + i, b = y - h + 7 + i * 6;
    R(a, b, 15 - i * 2, 2, shade(post, 0.94 - i * 0.18));
    R(a, b, 14 - i * 2, 1, shade(wood, 0.78 - i * 0.17));
  }
  for (const d of [-1, 1]) {
    const a = x + d * hw - 2, top = y - h - 2 + (d > 0 ? 4 : 0);
    R(a, top, 5, y - top, bark); R(a + 1, top, 3, y - top - 1, post);
    R(a + (sun > 0 ? 1 : 3), top, 1, h - 4, wood);
    R(x + d * 6, y - h + 3, 2, d > 0 ? 20 : 24, '#4f321f');
    for (let i = 0; i < 8; i++) R(a - d * i, top + 9 - i, 3, 3, '#80502c');
  }
  for (let k = 0; k < w + 10; k++) {
    const a = x - hw - 5 + k, b = y - h - 5 + Math.round(k * 0.12);
    R(a, b, 1, 6, bark); R(a, b, 1, 4, k % 8 ? '#79502c' : post); R(a, b, 1, 1, wood);
    if (k < 8 || k > w + 1) R(a, b, 1, 5, k % 2 ? '#be8d55' : '#674121');
  }
  R(x - 33, y - 17, 4, 18, bark); R(x - 32, y - 17, 2, 17, wood);
  for (let i = 0; i < 3; i++) R(x - 34, y - 15 + i * 2, 6, 1, '#deaf66');
  for (let k = 0; k <= 28; k++) {
    const b = y - 13 + Math.round(Math.sin(k / 28 * Math.PI) * 5);
    R(x - 31 + k, b, 1, 2, '#855122'); R(x - 31 + k, b, 1, 1, k % 3 ? '#f1ca80' : '#b48345');
  }
  for (let k = 0; k < 11; k++) R(x - 3, y - 12 + k, 2, 1, k % 3 ? '#be8c46' : '#765427');
}

// The spiral slab has been dragged aside. The uprights and capstones get smaller and closer in the distance.
function tombOpenHill(R, x, y, w, h) {
  const hw = w >> 1, top = y - h, end = y - 32;
  R(x - hw, top, w, h, '#100d0c');
  for (let i = 0; i < 5; i++) {
    const g = hw - 4 - i * 4, b = top + 2 + i * 8, foot = y - 10 - 4 * i;
    const st = shade(TOMB_STONE[1], 0.77 - i * 0.13), face = shade(st, 1.26);
    for (const d of [-1, 1]) {
      const a = x + d * g - (d > 0 ? 0 : 3);
      R(a, b, 3, foot - b, st); R(a + (d > 0 ? 0 : 2), b + 3, 1, foot - b - 4, face);
      for (let k = 0; k < 4; k++) R(a, b + 6 + k * 5, 2, 1, shade(st, 0.61));
    }
    R(x - g - 3, b, 2 * g + 6, 4, st); R(x - g - 3, b, 2 * g + 6, 1, face);
    if (i < 2) for (let q = -2; q <= 2; q++) R(x + q * 5, b + 2, 2, 1, '#b48748');
  }
  R(x - 3, end - 10, 6, 13, '#57371d'); R(x - 2, end - 6, 4, 9, '#bc7637');
  for (let k = 0; k < 20; k++) {
    const g = Math.round(3 + 0.96 * k), b = end + k;
    R(x - g, b, g * 2, 1, shade('#75634b', 0.29 + k * 0.032));
    if ([1, 3, 6, 10, 15].includes(k)) R(x - g, b, g * 2, 1, '#271b14');
    R(x - (g >> 1), b, 1, 1, '#35281c'); R(x + (g >> 1), b, 1, 1, '#35281c');
    R(x - 1, b, k % 3 + 1, 1, k % 4 ? '#9a6b37' : '#c68a44');
  }
  const a = x + hw + 22;
  R(a + 3, top + 4, w + 3, h - 4, 'rgba(0,0,0,.36)');
  roomTombSlab(R, a, y, w, h - 2);
  R(a + 1, top + 2, w - 2, 1, '#c9bda0'); R(a + w - 4, top + 3, 3, h - 3, '#49433f');
  R(a + 4, y - 7, w - 9, 3, '#51463b'); R(a + 4, y - 7, w - 9, 1, '#b49d70');
  for (let i = 0; i < 7; i++) R(a + 6 + i * 5, y - 6, 2, 1, '#d0a15e');
}

// The packed stones are missing in two places. The shaft opens into a crawl, the burial chamber into a narrow cleft.
function tombBreach(R, look, x, y, w, h, left, right) {
  const low = look === 'crawl', S = TOMB_STONE, hw = w >> 1;
  for (let k = 0; k < h; k++) {
    const a = x - left(k), b = x + right(k), row = y - k - 1;
    R(a, row, b - a, 1, '#130f0d');
    for (const d of [-1, 1]) {
      const n = 3 + Math.floor(wildHash(k >> 2, d, 1087) * 4), p = d < 0 ? a - n : b;
      R(p, row, n, 1, S[k % 5 === 0 ? 4 : 3]);
      R(p + 1, row, n - 2, 1, k % 5 === 4 ? S[1] : S[2]);
      R(d < 0 ? a : b - 1, row, 1, 1, d < 0 ? '#352114' : '#744224');
    }
  }
  if (low) {
    const top = y - h;
    R(x - hw - 4, top - 6, w + 8, 6, S[4]); R(x - hw - 3, top - 6, w + 5, 4, S[1]);
    R(x - hw - 2, top - 6, w + 4, 1, '#ba9b72');
    for (let q = -3; q <= 3; q++) R(x + q * 6 - 1, top - 4, 3, 1, q % 2 ? S[3] : '#ae6237');
    for (let k = 0; k < 13; k++) {
      const g = Math.round(12 * roomLow(k / 13));
      R(x - g, y - k - 1, g * 2, 1, '#5a351f'); R(x - g + 2, y - k - 1, g * 2 - 4, 1, '#211610');
    }
    for (let k = 0; k < 5; k++) R(x - 15 + k * 2, y - k - 1, 30 - k * 4, 1, k % 2 ? '#674225' : '#432c1c');
  }
  for (let i = 0; i < 7; i++) {
    const d = i % 2 ? -1 : 1, a = x + d * (hw + 5 + i % 4 * 3) - 4, b = y + i % 3 * 4;
    R(a - 1, b + 3, 10, 2, '#302820'); R(a, b, 8, 4, S[3]); R(a + 1, b, 6, 3, S[1]);
    R(a + 1, b, 5, 1, '#be9a70'); R(a + 5, b + 1, 2, 2, S[2]);
  }
}

// Through the inner door there are shields on the wall. Through the last, the blue cloth and gold of the king's bench.
function tombGlimpse(R, x, y, w, h, last) {
  const hw = w >> 1, top = y - h, cx = x - 4, edge = x + hw - 8, g = last ? 12 : 10, foot = y - 11, high = top + 16;
  const lit = last ? '#d69746' : '#ab692e', dark = '#21140f';
  R(x - hw, top, w, h, '#100b0a');
  for (let i = 0; i < hw - g - 4; i++) {
    const a = x - hw + i, b = top + 2 * i, col = shade('#784728', 0.42 + i * 0.06);
    for (const p of [a, edge - 1 - i]) {
      R(p, b, 1, y - b - i, i % 4 === 0 ? dark : col);
      R(p, b + 4, 1, 2, '#241810');
      R(p, y - 9 - i, 1, 1, '#995325');
    }
  }
  R(cx - g, high, 2 * g, foot - high, '#543420');
  for (let i = 0; i < 3; i++) {
    const a = cx - g + i * 7;
    R(a, high + 2, 1, foot - high - 2, '#372114'); R(a + 1, high + 2, 1, foot - high - 2, '#754924');
  }
  R(cx - g, high + 2, g * 2, 4, '#35221c'); R(cx - g, high + 3, g * 2, 1, lit);
  R(cx - g, foot - 4, g * 2, 4, '#91602f');
  if (last) {
    R(cx - 7, high + 7, 15, 14, '#203441'); R(cx - 6, high + 8, 13, 1, '#c18142');
    roomCarve(R, 'spiral', cx, high + 14, 6, '#bd7845', '#eeb95d');
    R(cx - 6, foot - 9, 17, 3, '#be8b48'); R(cx - 5, foot - 6, 2, 6, '#472c18'); R(cx + 7, foot - 6, 2, 6, '#472c18');
    R(cx - 3, foot - 9, 9, 6, '#304b5a'); R(cx - 3, foot - 5, 9, 1, '#f2bf65');
    for (let i = 0; i < 5; i++) {
      const a = cx - 4 + i * 3, b = foot - 11 - i % 3;
      R(a, b, 3, foot - b - 9, '#c98627'); R(a, b, 2, 1, '#ffde79');
    }
  } else {
    for (const [dx, dy, r, c] of [[-3, 16, 6, '#952d19'], [1, 28, 4, '#395561']]) {
      const a = cx + dx, b = high + dy;
      landBlob(R, a, b, r + 1, r + 1, dark); landBlob(R, a, b, r, r, '#be8643'); landBlob(R, a, b, r - 1, r - 1, c);
      R(a, b - r + 1, 1, 2 * r - 2, '#efd8aa'); R(a - r + 1, b, 2 * r - 2, 1, '#efd8aa');
      R(a - 1, b - 1, 3, 3, '#cd8435'); R(a - 1, b - 1, 2, 1, '#fce293');
    }
  }
  for (let k = 0; k < 11; k++) {
    const n = Math.round(g + (hw - 4 - g) * k / 10), row = foot + k;
    R(cx - n, row, 2 * n, 1, k === 3 || k === 7 ? '#2a1b11' : shade('#915829', 1 - k * 0.07));
    R(cx - 3 - (k >> 2), row, 1, 1, '#4a2d1c'); R(cx + 4 + (k >> 2), row, 1, 1, '#4a2d1c');
  }
  // The same three bronze straps as on the closed leaf, now seen almost end on.
  R(edge, top, 8, h, '#321c12'); R(edge, top, 2, h, '#704323'); R(edge + 4, top, 2, h, '#4a2a19');
  for (const f of [0.14, 0.5, 0.86]) {
    const b = y - Math.round(h * f) - 2;
    R(edge, b, 8, 5, '#242b28'); R(edge, b, 8, 3, '#527366'); R(edge, b, 8, 1, '#90a890');
    R(edge + 1, b + 1, 1, 1, '#ffe8a3'); R(edge + 6, b + 1, 1, 1, '#ffe8a3');
  }
  R(edge - 1, y - 24, 4, 6, '#ce9044'); R(edge, y - 23, 2, 4, '#35231b');
}

// Light in the far room and a little of it let out on the floor. The lamp behind the stone lights no one outside.
function tombWayLight(E, look, x, y, h, left, right) {
  const { R, T } = E, low = look === 'crawl', narrow = look === 'gap', last = look === 'last';
  const flicker = Math.sin(T * 5.6 + x) * 0.07 + Math.sin(T * 8.5) * 0.04;
  if (low || narrow) {
    for (let k = 1; k < h - 2; k++) {
      const a = x - left(k) + 1, b = x + right(k) - 1;
      const glow = (low ? 0.39 : 0.74) * (1 - Math.abs(k / h - 0.42) * 1.7);
      R(a, y - k - 1, b - a, 1, 'rgba(243,150,49,' + Math.max(0, glow + flicker).toFixed(2) + ')');
      if (narrow && k > 10 && k < 33) R(b - 1, y - k - 1, 1, 1, '#f3ba63');
    }
  } else {
    const a = last ? x - 13 : x + 4, b = y - 25;
    R(a - 1, b, 2, 14, '#56341c'); R(a - 2, b, 4, 1, '#e39732');
    landBlob(R, a, b - 3, 5, 6, 'rgba(250,152,50,' + (0.26 + flicker).toFixed(2) + ')');
    R(a - 1, b - 4, 2, 4, '#ffd76d'); R(a - 1 + Math.round(flicker * 8), b - 5, 1, 3, '#fff1b4');
    R(x - 6, y - 7, 4, 7, 'rgba(242,163,64,' + (0.28 + flicker).toFixed(2) + ')');
  }
  E.bare(() => {
    for (let k = 0; k < 12; k++) {
      const g = (narrow ? 2 : low ? 10 : 13) + (k >> 1), a = x + (narrow ? -k : low ? 0 : -4);
      R(a - g, y + k, 2 * g, 1, 'rgba(244,163,63,' + ((0.23 + flicker) * (1 - k / 12)).toFixed(2) + ')');
    }
  });
}

// The ways that can be taken are the ones the room has offered. The sealed slab and the shut doors are the room's.
function roomTombWay(E, look, x, y, w, h, D, chosen) {
  const { R } = E, sun = D.indoor ? 1 : sceneSun, snow = D.indoor ? 0 : Math.round((E.snow || 0) * 10) / 10;
  const left = tombCut(look, w, h, -1), right = tombCut(look, w, h, 1);
  const trail = look === 'stones' || look === 'hollow' || look === 'round', breach = look === 'gap' || look === 'crawl';
  if (look === 'stones' || look === 'round') E.bare(() => {
    if (look === 'stones') landCast(E, x - 25, y + 5, 14, h + 3);
    landCast(E, x + (look === 'stones' ? 11 : 9), y + 4, 14, look === 'stones' ? h - 4 : h + 4);
  });
  const hill = { snow, season: E.season }, key = [D.key, look, x, y, w, h, sun, E.season, snow].join('|');
  E.bare(() => roomWaySheet(E, key, x, y, put => {
    if (trail || look === 'portal') return tombOuterWay(hill, put, look, x, y, w, h, sun);
    if (look === 'shaft' || look === 'passage') {
      tombTrack(put, look, x, y, snow, false);
      if (look === 'shaft') tombShaft(hill, put, x, y, w, h, sun, left);
      else tombOpenHill(put, x, y, w, h);
    } else if (breach) tombBreach(put, look, x, y, w, h, left, right);
    else tombGlimpse(put, x, y, w, h, look === 'last');
  }, D.indoor ? 42 : 98, Math.max(74, h + 5), 18));
  if (breach || look === 'inner' || look === 'last') tombWayLight(E, look, x, y, h, left, right);
  if (!chosen) return;
  if (!D.indoor) E.bare(() => tombTrack(R, look, x, y, snow, true));
  if (!trail) roomWayChosen(R, x, y, h, left, right);
  else if (look === 'hollow') {
    for (let k = 0; k < h; k++) R(x + tombDip(k), y - k - 1, 2, 1, '#ffde8e');
  } else {
    if (look === 'stones') barrowRing(R, x - 20, y - h + 12, 4, '#ffe29d', '#efbe66');
    else for (let i = 0; i < 84; i++) R(x - 5 - i, y - tombBend(i), 1, 1, '#efbe66');
    barrowRing(R, x + (look === 'stones' ? 20 : 18), y - h + (look === 'stones' ? 19 : 10), 4, '#ffe29d', '#efbe66');
  }
}
// The king's hill from the road. The downs fall away on either side of it. The track can be seen again
// on the next rise, between the thorn hedges.
function tombDowns(E, R) {
  roomDowns(E, R, 101, 1060);
  for (const d of [-1, 1]) for (let i = 0; i < 128; i += 2) {
    const x = d < 0 ? i : 588 - i, y = Math.round(112 + 8 * Math.sin(i / 42 + d) - 4 * roomWave(i, 0, 14, 1, 1088));
    R(x, y, 2, 147 - y, landWhite(E, '#788561')); R(x, y, 2, 1, landWhite(E, '#a7a872'));
    if (i % 38 < 30) {
      const h = 2 + Math.round(wildHash(x, 2, 1082) * 4);
      R(x, y - h, 2, h, '#56634e'); R(x, y - h, 2, 2, landWhite(E, '#848966'));
    }
    const near = Math.round(128 - 6 * Math.cos(i / 27 + d));
    R(x, near, 2, 147 - near, landWhite(E, '#545f38'));
    R(x, near, 2, 3, landWhite(E, '#87904a'));
  }
  for (let y = 102; y < 127; y++) {
    const x = Math.round(48 + 21 * Math.sin(y * 0.34)), w = 3 + ((y - 102) >> 2);
    R(x, y, w, 1, landWhite(E, '#b3a580'));
  }
}
// The wind off the ridge has turned the thorn back on itself. Strips of dyed wool are tied to its lowest branch.
function tombThorn(E, R, sun) {
  const wood = '#533927', bark = '#302920', lit = landWhite(E, '#987752');
  landBlob(R, 162 + sun * 12, 77, 31, 4, landWhite(E, '#435128'));
  for (const [x, y, a, b, w, r] of [[165, 78, 159, 66, 7, 5], [160, 66, 165, 56, 5, 4], [164, 57, 151, 49, 4, 3], [151, 37, 165, 36, 1, 1], [151, 49, 151, 37, 1, 1],
    [151, 49, 131, 47, 3, 1], [160, 63, 145, 57, 4, 2], [145, 57, 125, 56, 2, 1], [144, 57, 130, 49, 2, 1],
    [164, 57, 168, 44, 3, 2], [168, 44, 151, 37, 2, 1], [166, 51, 182, 45, 2, 1], [168, 45, 171, 35, 2, 1],
    [151, 49, 148, 41, 2, 1], [161, 70, 172, 61, 3, 1], [172, 61, 173, 55, 1, 1], [171, 62, 181, 60, 1, 1],
    [165, 75, 152, 78, 4, 1], [166, 75, 175, 77, 4, 1]]) landLimb(R, x, y, a, b, w, r, wood, bark, lit);
  const leaf = E.season === 2 ? ['#533723', '#8f5029', '#cd8234'] : ['#293921', '#47602b', '#81923a'];
  for (const [x, y, w] of [[129, 49, 18], [151, 42, 25], [172, 46, 17], [164, 36, 16], [130, 55, 13], [179, 59, 9]]) {
    if (E.season !== 3) landBush(R, x, y + 2, w * 2, 11, leaf, sun, E.season === 0 ? '#ffebd4' : '#b43a25', 1070 + x);
    else for (let i = 0; i < 6; i++) {
      const a = x - 8 + i * 3, b = y + 1 - Math.round(wildHash(x, i, 1072) * 6);
      landLimb(R, x, y, a, b, 1, 1, bark); R(a, b - 2, 1, 2, wood);
      if (E.snow > 0.3) R(a - 1, b, 3, 1, '#dce5e9');
    }
  }
}
function tombWool(E) {
  const { R, T } = E, wind = 0.45 + (E.wx.gust || 0);
  for (const [x, y, n, col, light] of [[139, 57, 13, '#9d3022', '#ed7944'], [146, 58, 9, '#ba812a', '#ffda80'], [150, 60, 12, '#75251f', '#d6522c']]) {
    R(x - 1, y - 2, 3, 3, col); R(x, y - 2, 1, 2, light);
    for (let j = 1; j < n; j++) {
      const wave = Math.sin(T * 3.4 + x - j * 0.44), a = x - Math.round(j * wind * (0.5 + 0.23 * wave));
      R(a, y + j, 2, 1, col); R(a + (wave > 0 ? 1 : 0), y + j, 1, 1, light);
    }
  }
}
// From here the stone on the summit and the horses of the lintel can still be picked out, as on the approach.
// The wall rises to meet the slit that takes the midwinter sun. The door itself is stopped with the three spirals.
function tombFront(E, R, sun) {
  tombDowns(E, R);
  const turf = roomDome(E, R, 310, 36, 147, 232, 1061), { season, snow } = E;
  const bank = landWhite(E, '#424a2d');
  for (let i = 0; i < 145; i++) {
    const y = 42 + Math.floor(wildHash(i, 1, 1059) * 99), w = Math.round(215 * Math.sqrt(1 - ((147 - y) / 111) ** 2));
    const x = 310 + Math.round((2 * wildHash(i, 2, 1059) - 1) * w), lit = (x - 310) * sun < 0;
    const dark = turf[lit ? 2 : 4], light = turf[lit ? 0 : 2];
    for (let j = 0; j < 11; j++) {
      const a = x + Math.floor(wildHash(i, j, 1056) * 17) - 8, b = y + Math.round(wildHash(j, i, 1058) * 5);
      R(a, b, 2 + j % 4, 1, j < 7 ? dark : light);
      if (j % 4 === 0) R(a + 1, b - 1, 1, 2, j ? dark : light);
      if (season < 2 && i % 3 === 0 && j < 3) {
        R(a, b - 2, 1, 3, '#fff2ce'); R(a - 1, b - 1, 3, 1, '#fff2ce'); R(a, b - 1, 1, 1, '#edb330');
      }
    }
  }
  barrowCrown((x, y, w, h, c) => R(x + 10, y - 13, w, h, c), sun, snow);
  tombThorn(E, R, sun);
  for (const [x, y, w] of [[203, 68, 21], [242, 54, 10], [368, 56, 14], [423, 65, 25], [449, 76, 14], [192, 92, 12],
    [212, 90, 9], [143, 109, 24], [122, 118, 14], [251, 92, 22], [385, 97, 21], [470, 106, 29], [494, 116, 15], [423, 126, 14], [172, 131, 17]]) {
    landBlob(R, x + sun * 5, y + 1, w + 2, 3, bank);
    if (x % 2) barrowHeath(R, x, y, w, season, snow);
    else {
      const leaf = season === 3 ? ['#494838', '#626348', '#7a8058'].map(c => landWhite({ snow: snow * 0.36 }, c)) :
        season === 2 ? ['#533e27', '#78532e', '#a66e37'] : ['#30401f', '#455c25', '#748831'];
      for (const d of [-1, 1, 0]) {
        const a = x + d * (w >> 1), h = d ? 7 : 11;
        landBush(R, a, y, w + 3, h, leaf, sun, season === 0 ? '#ffd43e' : null, 1055 + x + d);
        if (snow > 0.1) {
          landBlob(R, a, y - h + 1, Math.round(w * 0.32), 2, landWhite(E, '#9ca68a'));
          R(a - (w >> 2), y - h, w >> 1, 1, landWhite(E, '#ecf1f9'));
        }
      }
    }
  }
  tombGateway(E, R, sun, turf);
}
// The same wall, door and kerb seen from the road and from inside the ring.
function tombGateway(E, R, sun, turf) {
  const { season, snow } = E, bank = landWhite(E, '#424a2d'), moss = landWhite(E, '#7b8435'), gold = landWhite(E, '#b1aa54');
  const ridge = x => 83 + Math.round(Math.min(48, Math.abs(x - 310) * 0.46) + Math.sin(x / 7) * 2);
  for (let x = 196; x < 424; x++) {
    const y = ridge(x);
    R(x, y - 4, 1, 147 - y, bank); R(x, y - 5, 1, 2, moss);
  }
  roomPaleWall(R, 196, 424, 81, 147, 4, 1064, turf, ridge);
  for (let x = 196; x < 424; x += 2) {
    const y = ridge(x), h = 1 + Math.floor(wildHash(x, 3, 1059) ** 3 * 13);
    R(x, y - 3, 2, h + 4, moss); R(x, y - 4, 1, 2, gold); R(x, y + h, 1, 3, bank);
    if (h > 5) R(x - 2, y + h - 1, 3, 2, moss);
  }
  for (const d of [-1, 1]) {
    const dx = (d + sun) * 4, x = 310 + d * 25 + dx;
    R(x - 10, 87, 20, 55, 'rgba(35,29,27,.45)');
    R(x - 14, 78, 28, 12, 'rgba(34,30,24,.55)');
  }
  R(291, 65, 40, 12, '#453e32'); R(285, 70, 52, 6, '#514636');
  for (const x of [293, 320]) {
    R(x, 64, 9, 9, '#827b6b'); R(x, 66, 2, 6, '#b6ae95');
    R(x + 1, 71, 8, 2, '#73654e'); R(x + 3, 68, 6, 1, '#585442');
  }
  roomTombDoor(R, 310, 147, 1.25, sun);
  const cut = '#473e34', rim = landWhite(E, '#e3dabb');
  R(298, 61, 27, 2, rim); R(295, 65, 29, 1, cut);
  R(302, 66, 18, 2, '#494032'); R(302, 70, 18, 2, '#b19c68'); R(301, 72, 20, 1, cut);
  R(274, 73, 72, 1, rim); R(274, 85, 72, 2, '#50493e');
  for (const d of [-1, 1]) {
    const x = 310 + 24 * d;
    for (const a of [x - 5, x - 5 - d * 13]) {
      barrowHorse(R, a, 76, -d, rim); barrowHorse(R, a, 75, -d, cut);
    }
    for (const y of [99, 112, 125]) barrowRing(R, x, y, 4, rim, cut);
    for (let j = 0; j < 5; j++) {
      const a = x + 1 + j * d * 3;
      R(a, 73, 2, 1 + (j * 7) % 4, moss); R(a, 73, 2, 1, gold);
    }
  }
  landBlob(R, 310, 79, 6, 6, '#6e5035'); barrowRing(R, 310, 79, 4, '#ffe295', '#cb9145');
  R(309, 78, 3, 3, '#ffde88');
  for (const x of [296, 323]) R(x, 98, 2, 36, 'rgba(50,40,32,.24)');
  R(294, 94, 32, 4, 'rgba(41,30,26,.36)');
  R(294, 124, 32, 11, 'rgba(56,39,31,.16)');
  for (const x of [299, 310, 321]) barrowRing(R, x, 131, 2, rim, cut);
  roomKerb(R, 82, 538, 148, 15, 10, 1067, sun, [274, 346]);
  for (const [x, w] of [[107, 7], [179, 16], [216, 14], [254, 9], [366, 11], [406, 14], [460, 10], [498, 14]]) barrowHeath(R, x, 144, w, season, snow);
  landStone(R, 275, 135, 70, 13, TOMB_GREY, 1069, sun, { flat: true });
  for (const x of [286, 298, 310, 322, 334]) barrowRing(R, x, 141, 4, rim, cut);
  R(280, 135, 60, 1, rim); R(278, 146, 64, 1, cut);
}
// At the foot of the mound the road divides. Between the two tracks are the remains of the paving.
function tombRoad(E, R) {
  const grass = roomGrass(E), edge = shade(grass, 0.68), light = shade(grass, 1.14);
  for (let x = 63; x < 540; x++) {
    const y = 153 + Math.round(8 * Math.sin((x - 52) / 500 * Math.PI) + 2 * Math.sin(x / 23)), h = 2 + Math.floor(wildHash(x >> 1, 1, 1086) * 4);
    R(x, y - h, 1, h * 2 + 2, edge); R(x, y - h + 1, 1, h * 2, '#766243');
    R(x, y - 2, 1, 4, x % 13 ? '#93805c' : '#9c8c6a');
    if (x % 4 === 1) R(x, y + h + 2, 3, 1, light);
  }
  for (let i = 0; i < 335; i++) {
    const x = 77 + Math.floor(wildHash(i, 4, 1086) * 453), y = 152 + Math.round(8 * Math.sin((x - 52) / 500 * Math.PI) + 2 * Math.sin(x / 23)) + i % 5;
    R(x, y, 1 + i % 3, 1, i % 4 ? '#ac936b' : '#68573d');
  }
  for (let k = 0; k < 43; k++) {
    const g = 19 + Math.round(k * 0.82 + 3 * Math.sin(k / 3)), x = 310 - Math.round(k * k / 84);
    R(x - g - 2, 147 + k, g * 2 + 3, 1, edge); R(x - g, 147 + k, g * 2, 1, '#756345');
    R(x - g + 3, 147 + k, g * 2 - 5, 1, '#927954');
    for (let i = 0; i < 5; i++) R(x - g + Math.floor(wildHash(k, i, 1086) * (g * 2 - 3)), 147 + k, 1 + i, 1, i % 2 ? '#7c6748' : '#ad956e');
  }
  for (const [x, y, w] of [[284, 148, 29], [314, 148, 25], [295, 152, 33], [273, 159, 16], [301, 161, 19], [281, 168, 26], [309, 170, 12], [260, 179, 30], [294, 183, 24], [247, 187, 19]]) {
    R(x, y + 2, w, 2, '#584d39'); R(x + 2, y, w - 3, 3, '#958c75'); R(x + 3, y, w - 6, 1, '#c4b595');
  }
  for (const [x, y, w] of [[27, 174, 17], [88, 186, 24], [178, 176, 11], [237, 185, 18], [357, 185, 12], [394, 170, 10], [466, 184, 18], [524, 186, 12], [569, 177, 13]]) dolmenHeath(R, x, y, w, 5, E.season, 0);
}
roomAdd('room_tomb_mouth', 'tomb', { doors: [[52, 147, 50], [310, 147, 54], [552, 147, 50]], stand: [410, 176] }, (E, Q) => {
  const { R } = E, sun = sceneSun, pal = TOMB_GREY, hill = { season: E.season, snow: Math.round((E.snow || 0) * 10) / 10 };
  landKept(E, 'mound|' + hill.season + '|' + sun + '|' + hill.snow, 0, 148, R => tombFront(hill, R, sun));
  tombWool(E);
  roomTurf(E, 147, 1061);
  E.bare(() => landKept(E, 'moundroad|' + E.season, 147, 43, R => tombRoad(E, R)));
  Q.ways();
  for (const [sx, foot, sw, sh, lean, seed] of [[10, 164, 13, 54, 2, 1], [104, 156, 11, 40, -1, 2], [156, 153, 10, 30, 1, 4], [470, 154, 10, 34, -1, 5], [576, 166, 12, 48, -2, 3]])      // the stones that stand before it, a ring of them once
    Q.people.push([foot, () => { E.bare(() => landCast(E, sx, foot, sw, sh)); R(sx - 1, foot, sw + 2, 1, 'rgba(0,0,0,.25)'); landStone(R, sx, foot - sh, sw, sh, pal, 1080 + seed, sun, { lean, taper: 2 }); }]);
  Q.people.push([186, () => { E.bare(() => landCast(E, 470, 186, 46, 8)); R(469, 186, 48, 1, 'rgba(0,0,0,.25)'); landStone(R, 470, 177, 46, 9, pal, 1085, sun, { flat: true }); }]);      // and one that has fallen
  E.wet(147); landSnow(E, 147, 43);
});
// Among the stones the hillside fills the sky on the right. On the left the ground falls away
// beyond the far arc. The stones stand further apart the nearer they come.
function tombRingHill(E, R, sun) {
  const { season, snow } = E, grass = roomGrass(E), white = c => landWhite(E, c);
  const dark = white(shade(grass, 0.65)), edge = white(shade(grass, 1.18));
  roomDowns(E, R, 102, 1100);
  for (let x = 0; x < 320; x += 2) {
    const y = 114 + Math.round(6 * Math.sin(x / 50) + roomWave(x, 0, 15, 1, 1116) * 5);
    R(x, y, 2, 147 - y, white(shade(grass, 0.84))); R(x, y, 2, 1, edge);
    if (x % 24 > 4) {
      const h = Math.floor(wildHash(x, 3, 1114) * 4);
      R(x, y - h, 2, h + 1, dark); R(x, y - h, 2, 1, white('#979445'));
    }
    const near = 137 - Math.round(9 * Math.sin(x / 70));
    R(x, near, 2, 147 - near, white(grass)); R(x, near, 2, 2, edge);
  }
  const turf = roomDome(E, R, 544, 2, 147, 336, 1102);
  for (let i = 0; i < 320; i++) {
    const y = 14 + Math.round(wildHash(i, 1, 1103) * 119), w = Math.round(315 * Math.sqrt(1 - ((147 - y) / 145) ** 2));
    const x = 544 - w + Math.round(wildHash(i, 2, 1103) * (w + 42));
    for (let j = 0; j < 5; j++) {
      const a = x + Math.round(wildHash(i, j, 1107) * 10), b = y + Math.round(wildHash(j, i, 1104) * 4);
      R(a, b, j + 1, 1, turf[j % 2 ? 3 : 1]);
      if (j === 2 && i % 5 === 0 && season < 2) {
        R(a - 1, b - 1, 3, 1, '#fff1cf'); R(a, b - 2, 1, 3, '#fff1cf'); R(a, b - 1, 1, 1, '#efb234');
      }
    }
  }
  for (const [x, y, w] of [[248, 120, 14], [281, 118, 25], [311, 87, 19], [350, 93, 21], [356, 64, 16], [396, 43, 18],
    [432, 47, 27], [406, 91, 14], [471, 26, 17], [536, 40, 25], [563, 46, 12], [574, 95, 22]]) {
    if (x % 2 === 0) barrowHeath(R, x, y, w, season, snow);
    else {
      const leaf = season === 3 ? ['#525241', '#68674f', '#99865e'].map(c => landWhite({ snow: snow * 0.4 }, c)) :
        season === 2 ? ['#563a26', '#8b5a31', '#b38138'] : ['#324327', '#4c6025', '#798638'];
      landBlob(R, x + 4 * sun, y, w + 3, 3, dark);
      for (const d of [-1, 1, 0]) {
        const a = x + d * (w >> 1), h = d ? 8 : 13;
        landBush(R, a, y, w + 5, h, leaf, sun, season === 0 ? '#ffd345' : null, x + d + 1104);
        if (snow > 0.1) landBlob(R, a, y - h + 1, Math.round(w * 0.4), 2, white('#bbc19e'));
      }
    }
  }
  tombGateway(E, (x, y, w, h, c) => R(x + 188, y, w, h, c), sun, turf);
  for (const [x, y, w, h] of [[34, 144, 16, 65], [86, 138, 14, 46], [117, 133, 11, 38], [148, 131, 12, 20],
    [179, 132, 11, 37], [204, 134, 12, 43], [248, 139, 15, 55], [272, 139, 11, 32]]) {
    landBlob(R, x + (w >> 1), y, w, 2, dark);
    const lean = x % 3 - 1, stone = (a, b, width, height, c) => {
      for (let row = b; row < b + height; row++) R(a + Math.round(lean * (y - row) / 12), row, width, 1, c);
    };
    barrowSlab(stone, x, y - h, w, h, sun, snow, x + 1101);
    barrowRing(stone, x + (w >> 1), y - h + 9, 3, '#e3d8b9', '#615949');
    if (h > 40) barrowRing(stone, x + (w >> 1), y - h + 20, 4, '#d8ccab', '#615949');
    for (let i = 0; i < w + 6; i++) {
      const n = Math.round(wildHash(x, i, 1102) * 4);
      R(x - 3 + i, y - n, 1, n + 1, i % 3 ? dark : edge);
    }
  }
  for (const [x, w] of [[31, 14], [92, 9], [178, 20], [238, 14], [302, 10]]) barrowHeath(R, x, 144, w, season, snow);
}
// The nearest stones have the horses of the lintel, facing in. There is still red in the cuts.
function tombMonolith(E, x, foot, w, h, lean, seed) {
  const { R } = E, top = foot - h, cx = x + (w >> 1) + lean, rim = landWhite(E, '#e1d6b7'), cut = '#4c413a';
  E.bare(() => landCast(E, x, foot, w, h));
  R(x - 1, foot, w + 2, 1, 'rgba(0,0,0,.25)');
  landStone(R, x, top, w, h, ['#c8c0a5', '#968e7a', '#615e55', '#423e3b'], 1108 + seed, sceneSun, { lean, taper: 2 });
  const r = w > 18 ? 5 : w > 12 ? 4 : 2;
  barrowRing(R, cx, top + 12, r, rim, cut);
  if (w > 18) {
    barrowRing(R, cx, top + 12, 2, '#d59053', cut);
    const d = x < 300 ? 1 : -1, a = cx - d;
    for (let i = 0; i < 3; i++) {
      R(a - 6, top + 22 + i * 2, 13, 1, i === 1 ? '#994729' : cut);
      R(a - 6, top + 22 + i * 2 + 19, 13, 1, i === 1 ? '#994729' : cut);
    }
    barrowHorse(R, a - 5, top + 31, d, rim); barrowHorse(R, a - 5, top + 30, d, cut);
    barrowRing(R, a, top + 55, 4, rim, cut);
    for (let j = 0; j < 3; j++) {
      const b = top + 67 + j * 7;
      for (let i = -5; i <= 5; i++) {
        const y = b - Math.abs(i);
        R(a - d + i, y, 1, 2, j === 1 ? '#8f432f' : cut); R(a - d + i, y + 2, 1, 1, rim);
      }
    }
  }
  for (let i = -r; i <= r; i++) {
    const n = Math.floor(wildHash(i, seed, 1120) * 5);
    R(cx + i, top + 1, 1, n + 1, i % 3 ? '#828046' : '#aa9f48');
    R(cx + i, top, 1, 1 + (n % 2), rim);
  }
}
// The grass is worn through from the guard post to the door. Charcoal and chips of split wood
// lie in the ash. What lies flat here can be walked over.
function tombWatchGround(R, season) {
  const earth = '#86704f', grit = '#998366', chip = '#c6a873';
  for (let x = 38; x < 514; x++) {
    const y = 171 + Math.round(4 * Math.sin(x * 0.034) - Math.max(0, x - 403) * 0.14);
    const h = 2 + Math.round(3 * wildHash(x >> 1, 1, 1106));
    R(x, y - h, 1, h * 2, '#71623e');
    R(x, y - h + 1, 1, h * 2 - 2, earth);
    if (x % 4) R(x - 1, y + (x % 3) - 1, 2, 1, grit);
  }
  landBlob(R, 376, 167, 92, 16, '#6c593e');
  landBlob(R, 376, 167, 87, 15, earth);
  landBlob(R, 364, 167, 53, 12, '#705941');
  landBlob(R, 362, 166, 31, 9, '#554638');
  landBlob(R, 362, 166, 18, 6, '#342c27');
  for (let i = 0; i < 340; i++) {
    const a = wildHash(i, 0, 1107) * Math.PI * 2, r = Math.sqrt(wildHash(i, 1, 1107));
    const x = 373 + Math.round(Math.cos(a) * 95 * r), y = 167 + Math.round(Math.sin(a) * 18 * r);
    R(x, y, 1 + i % 4, 1, r < 0.45 ? (i % 3 ? '#3c332d' : '#a69880') : (i % 3 ? '#6a523a' : x > 405 ? chip : grit));
  }
  for (const [x, y, w] of [[37, 182, 13], [68, 153, 19], [140, 185, 26], [181, 156, 13], [220, 184, 17], [273, 180, 18],
    [311, 185, 11], [442, 184, 15], [505, 174, 12], [541, 184, 20]]) dolmenHeath(R, x, y, w, 5, season, 0);
}
// The withies pass before and behind each stake by turns. A red cloak dries against the weave.
function tombHurdle(E) {
  const { R } = E, tip = landWhite(E, '#dcb878');
  E.bare(() => landCast(E, 389, 154, 56, 32));
  R(389, 122, 56, 32, '#3c2b1f');
  for (let i = 0; i < 10; i++) {
    const x = 389 + i * 6, y = 116 + (i * 7) % 5;
    R(x, y, 2, 154 - y, '#633d23'); R(x, y, 1, 154 - y, '#ab7a44'); R(x, y, 2, 2, tip);
  }
  for (let row = 0; row < 10; row++) {
    const y = 122 + row * 3, odd = row % 2;
    R(391, y, 52, 1, odd ? '#9f6832' : '#a97943'); R(391, y + 1, 52, 1, '#80532c');
    for (let j = 0; j < 10; j++) {
      const x = 389 + j * 6;
      if (j % 2 === odd) {
        R(x, y - 1, 2, 4, '#734729'); R(x, y - 1, 1, 4, '#c59554');
      } else {
        R(x, y, 2, 2, '#936238'); R(x, y, 2, 1, '#d4a569');
      }
      if (j < 9) R(x + 2, y, 2 + (j + row) % 3, 1, odd ? '#b18851' : '#ba9157');
    }
  }
  for (const x of [389, 439]) for (const y of [123, 145]) for (let j = 0; j < 6; j++) R(x + j, y + (j >> 1), 1, 2, tip);
  for (let j = 0; j < 19; j++) {
    const a = 397 + j, y = 120 + Math.round(Math.sin(j * 0.5)), h = 21 + Math.round(3 * Math.cos(j / 4));
    R(a, y, 1, h + 2, '#491f19'); R(a, y, 1, h, j % 6 < 2 ? '#74251b' : j % 6 === 2 ? '#ca5131' : '#9b3123');
    R(a, y, 1, 2, '#d06337'); R(a, y + h - 4, 1, 1, j % 6 < 2 ? '#b8803e' : '#ffcd6d');
    if (j % 2) R(a, y + h, 1, 3, '#bf5c32');
  }
  R(388, 154, 58, 1, 'rgba(0,0,0,.25)');
}
// Three spears and a painted shield propped against them, with a hammered bronze boss.
function tombWatchArms(E) {
  const { R } = E;
  E.bare(() => landCast(E, 309, 158, 16, 40));
  for (const [x, y, lean] of [[310, 115, -7], [313, 107, 0], [316, 112, 8]]) {
    const a = x + lean;
    landLimb(R, x, 157, a, y, 2, 2, '#57371e', '#382516', '#ae8142');
    R(a - 1, y - 1, 3, 5, '#784023'); R(a - 1, y + 1, 3, 1, '#f2b946');
    for (let i = 0; i < 10; i++) {
      const w = i < 4 ? 1 : i < 9 ? 2 : 1;
      R(a - w, y - 10 + i, w * 2 + 1, 1, '#575f62');
      R(a - w + 1, y - 10 + i, w, 1, i < 7 ? '#ecf2ee' : '#a3b1b4');
    }
  }
  landBlob(R, 319, 143, 13, 15, '#39271d'); landBlob(R, 319, 143, 12, 14, '#d0a05a');
  landBlob(R, 319, 143, 11, 12, '#293849'); landBlob(R, 318, 142, 10, 11, '#3d6279');
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    for (let j = 5; j < 10; j++) R(318 + Math.round(Math.cos(a) * j), 142 + Math.round(Math.sin(a) * j), 2, 2, '#e1cc91');
  }
  landBlob(R, 319, 143, 5, 6, '#2c241f'); landBlob(R, 319, 142, 4, 5, '#a56c2c');
  landBlob(R, 318, 141, 3, 3, '#e4ab3c'); R(317, 139, 2, 2, '#fff3a0');
  R(313, 158, 16, 1, 'rgba(0,0,0,.25)');
}
// A cooking pot on a fork of ash poles. The fire is kept even when the sons of the house are gone.
function tombWatchFire(E) {
  const { R, T } = E, iron = '#2a201e';
  for (let j = 0; j < 10; j++) {
    const a = j * Math.PI / 5, x = 362 + Math.round(9 * Math.cos(a)), y = 165 + Math.round(3 * Math.sin(a));
    R(x - 2, y - 2, 4, 3, '#524333'); R(x - 1, y - 3, 3, 2, '#92816b'); R(x - 1, y - 3, 2, 1, '#cda579');
  }
  for (let j = 0; j < 14; j++) R(355 + j, 163 + j % 3, 2, 2, Math.sin(T * 6 + j) > 0.4 ? '#ffb742' : j % 3 ? '#a93f1e' : '#542d1f');
  E.glow(362, 161, 51 + Math.round(5 * Math.sin(T * 7)));
  E.flame(362, 165, 11); E.fire(362, 161, 22 + 30 * E.night);
  for (const d of [-1, 1]) for (let j = 0; j < 40; j++) {
    const x = 362 + d * Math.round(12 - j * 0.35);
    R(x, 165 - j, 1, 1, '#362417'); R(x - d, 165 - j, 1, 1, j % 7 ? '#916538' : '#714529');
  }
  for (let j = 0; j < 5; j++) R(359, 128 + j, 6, 1, j % 2 ? '#573922' : '#cf9f58');
  R(361, 133, 2, 8, iron);
  for (let j = 0; j < 7; j++) { R(361 - j, 138 + j, 2, 1, iron); R(362 + j, 138 + j, 2, 1, iron); }
  landBlob(R, 362, 149, 8, 7, iron); landBlob(R, 362, 149, 7, 6, '#523124');
  R(353, 144, 18, 3, iron); R(355, 144, 14, 1, '#a57954'); R(357, 147, 2, 4, '#b47042');
  R(357, 153, 10, 1, '#a44021'); R(359, 154, 6, 1, Math.sin(T * 8) > 0 ? '#ffad42' : '#ce6a25');
  E.air(() => {
    for (let i = 0; i < 17; i++) {
      const q = (T * 0.54 + i / 17) % 1, drift = Math.round(q * (6 + (E.wx.gust || 0) * 22) + Math.sin(q * 11 - T * 2) * 3);
      R(360 + drift, 143 - Math.round(q * 34), 2 + Math.round(q * 4), 2, 'rgba(238,231,212,' + (0.56 * (1 - q)).toFixed(2) + ')');
    }
  });
}
function tombWatchLog(R, x, y, w) {
  R(x + 1, y, w, 1, 'rgba(0,0,0,.25)');
  R(x, y - 7, w, 7, '#422a19'); R(x + 1, y - 7, w - 2, 5, '#794829');
  R(x + 2, y - 7, w - 5, 1, '#c18b48'); R(x + 6, y - 4, 9, 1, '#52351d');
  R(x + 14, y - 5, 4, 1, '#986039'); R(x + w - 4, y - 6, 4, 5, '#f0b970');
  R(x + w - 3, y - 5, 2, 3, '#8a562f'); R(x + w - 2, y - 4, 1, 1, '#e5a656');
}
roomAdd('room_tomb_0', 'tomb', { doors: [[150, 147, 40], [330, 147, 40], [498, 147, 58]], stand: [420, 176], fire: [180, 176], find: [250, 164] }, (E, Q) => {
  const { R } = E, sun = sceneSun, hill = { season: E.season, snow: Math.round((E.snow || 0) * 10) / 10 };
  landKept(E, 'tombfire|' + hill.season + '|' + sun + '|' + hill.snow, 0, 148, R => tombRingHill(hill, R, sun));
  roomTurf(E, 147, 1106);
  E.bare(() => landKept(E, 'ringground|' + E.season, 139, 51, R => tombWatchGround(R, E.season)));
  Q.ways();
  for (const stone of [[60, 160, 15, 66, 2, 1], [224, 155, 12, 46, -1, 2], [280, 153, 10, 34, 1, 3], [4, 185, 21, 104, 3, 4], [562, 187, 22, 110, -3, 5]])
    Q.people.push([stone[1], () => tombMonolith(E, ...stone)]);
  Q.people.push([154, () => tombHurdle(E), { deep: 2 }]);
  Q.people.push([158, () => tombWatchArms(E)]);
  Q.people.push([171, () => tombWatchLog(R, 330, 171, 26)]);
  Q.people.push([160, () => tombWatchLog(R, 396, 160, 24)]);
  Q.people.push([166, () => tombWatchFire(E)]);
  Q.people.push([157, () => {                      // wood for it, cut and stacked
    for (let r = 0; r < 3; r++) for (let q = 0; q < 6 - r; q++) { const lx = 452 + q * 6 + r * 3, ly = 152 - r * 5, bark = (q + r) % 2 ? '#5a4630' : '#4a3a28'; R(lx + 1, ly, 3, 5, bark); R(lx, ly + 1, 5, 3, bark); R(lx + 1, ly + 1, 3, 3, (q * 3 + r) % 4 ? '#b89c6e' : '#a48a62'); R(lx + 2, ly + 2, 1, 1, '#7a6244'); }
    for (const x of [457, 480]) { R(x, 140, 2, 16, '#472c1e'); R(x, 140, 1, 14, '#b07338'); }
    for (let x = 457; x < 482; x++) {
      const y = 141 - Math.round(Math.sin((x - 457) / 8) * 2);
      R(x, y, 1, 2, '#533622'); R(x, y, 1, 1, landWhite(hill, '#c99458'));
    }
    R(451, 157, 38, 1, 'rgba(0,0,0,.25)'); }]);
  E.wet(147); landSnow(E, 147, 43);
});
// Behind the mound the kerb gives way to three pens sunk in the bank. The pens are a lion's length
// and half as much again. The two stones between them carry the lights by which the boy feeds them.
const TOMB_PENS = [174, 260, 346];
function tombPenHill(E, R, sun) {
  const { season, snow } = E;
  roomDowns(E, R, 118, 1110);
  const turf = roomDome(E, R, 356, -30, 147, 352, 1111), dark = landWhite(E, '#424628'), moss = landWhite(E, '#888b45');
  for (let i = 0; i < 380; i++) {
    const y = 3 + Math.floor(wildHash(i, 1, 1112) * 135), g = Math.round(345 * Math.sqrt(1 - ((147 - y) / 177) ** 2));
    const x = 356 - g + Math.round(wildHash(i, 2, 1112) * Math.min(2 * g, 584 - 356 + g));
    for (let j = 0; j < 5; j++) {
      const a = x + Math.round(wildHash(j, i, 1113) * 11) - 5, b = y + Math.round(wildHash(i, j, 1114) * 4);
      R(a, b, 1 + j, 1, turf[j % 2 ? 3 : 1]);
      if (j === 0 && i % 4 === 0 && season < 2) {
        R(a - 1, b - 1, 3, 1, '#ffeecd'); R(a, b - 2, 1, 3, '#ffeecd'); R(a, b - 1, 1, 1, '#e1a133');
      }
    }
  }
  tombThorn(E, (x, y, w, h, c) => R(x + 264, y - 17, w, h, c), sun);
  for (const [x, y, w] of [[59, 100, 21], [96, 77, 16], [132, 62, 26], [147, 75, 11], [190, 38, 20], [232, 73, 17],
    [258, 30, 16], [275, 38, 12], [337, 62, 23], [374, 35, 24], [464, 71, 28], [513, 53, 18], [546, 26, 21], [561, 104, 18], [532, 94, 24]]) {
    landBlob(R, x + 4 * sun, y, w + 3, 3, dark);
    if (x % 2 === 0) barrowHeath(R, x, y, w, season, snow);
    else {
      const leaf = season === 2 ? ['#5a3a25', '#885931', '#bd823e'] : season === 3 ? ['#605542', '#6d644f', '#8a7a5e'] : ['#314621', '#476324', '#778a34'];
      for (const d of [-1, 1, 0]) {
        const a = x + d * (w >> 1), h = d ? 7 : 12;
        landBush(R, a, y, w + 4, h, leaf, sun, season === 0 ? '#ffcc33' : null, x + d + 1112);
        if (snow > 0.1) landBlob(R, a, y - h + 1, Math.round(w * 0.35), 2, landWhite(E, '#c4c8b6'));
      }
    }
  }
  roomKerb(R, 6, 590, 148, 18, 11, 1113, sun, [160, 436]);
  for (const [x, w] of [[35, 22], [73, 11], [121, 15], [156, 9], [453, 12], [539, 15], [571, 18]]) barrowHeath(R, x, 143, w, season, snow);

  // The wall runs back under the turf. Its stones are laid dry, with a dark joint between courses.
  for (const d of [-1, 1]) for (let j = 0; j < 7; j++) {
    const y = 141 - j * 7, n = 6 - j;
    const x = d < 0 ? 158 - n * 6 : 429;
    R(x, y, 9 + 6 * n, 7, '#463e31');
    for (let i = 0; i < 9 + 6 * n; i += 10) {
      const w = Math.min(9 + n * 6 - i, 9);
      R(x + i, y, w, 6, (i / 10 + j) % 3 ? '#887c61' : '#68624e');
      R(x + i, y, w, 1, landWhite(E, '#b7ac8c'));
    }
    const a = d < 0 ? x - 2 : x + 6 * n + 3;
    R(a, y - 1, 8, 3, dark); R(a, y - 2, 8, 2, moss);
  }
  R(163, 91, 270, 57, '#211a15');
  for (const x of TOMB_PENS) tombPenBed(R, x);
  for (const x of [164, 250, 336, 422]) {
    R(x - 1, 93, 12, 55, '#362d25');
    for (let j = 0; j < 8; j++) {
      const y = 140 - j * 6, a = x - j % 2, w = 10 + 2 * (j % 2);
      R(a, y, w, 6, '#594e3e'); R(a, y, w - 1, 5, j % 3 ? '#95876a' : '#827960');
      R(a + 1, y, w - 2, 1, '#c3b797'); R(sun > 0 ? a : a + w - 2, y, 2, 5, '#b0a487');
      R(a + 2 + j % 4, y + 2, 2, 1, '#72654e');
    }
    R(x - 3, 96, 16, 5, '#73624d'); R(x - 3, 96, 16, 1, '#c7b68b');
    R(x - 2, 142, 14, 6, '#4a4236'); R(x - 2, 142, 14, 2, '#a19379');
  }
  // Cut thorn branches held down with poles and crossed ties. The thorns stand out against the grass.
  R(158, 90, 280, 7, '#39291c'); R(159, 91, 278, 2, '#8f6437');
  const bark = '#3c2b20', tip = landWhite(E, '#a68554');
  for (let i = 0; i < 150; i++) {
    const x = 162 + Math.floor(wildHash(i, 3, 1118) * 267), y = 83 + Math.floor(wildHash(i, 1, 1118) * 9), d = i % 2 ? 1 : -1;
    for (let k = 0; k < 12; k++) {
      const b = y + Math.floor(k / 4);
      R(x + d * k, b, 1, 2, i % 4 ? bark : '#745034');
      if (k === 2 || k === 7) { R(x + d * k, b - 2, 1, 2, bark); R(x + d * (k - 1), b - 3, 1, 1, tip); }
    }
    if (i % 3 === 0) R(x + 1, y - 2, 4, 2, season === 2 ? '#b15427' : season === 3 ? tip : '#55662d');
    if (snow > 0.1 && y < 87) R(x - 2, y - 3, 7, 2, landWhite(E, '#beb29b'));
  }
  for (let x = 164; x < 436; x += 21) {
    R(x, 82, 3, 14, '#422e1d'); R(x + 1, 81, 2, 13, '#946438');
    for (let j = 0; j < 7; j++) {
      R(x - 2 + j, 85 + j, 2, 1, '#d2aa68'); R(x - 2 + j, 91 - j, 2, 1, '#b18649');
    }
  }
  for (const x of TOMB_PENS) tombPenMask(R, x);
}
// Each bay has a bed of straw under heavy beams. Narrow bands of daylight get through at the back.
function tombPenBed(R, x) {
  R(x, 96, 76, 52, '#181616');
  for (let j = 0; j < 6; j++) {
    const y = 101 + j * 7;
    for (let k = 0; k < 4; k++) {
      const a = x + 3 + k * 17 + j % 2 * 4;
      R(a, y, 16, 6, (j + k) % 3 ? '#302821' : '#362c23'); R(a + 1, y, 14, 1, '#43382c');
    }
  }
  for (let i = 0; i < 7; i++) {
    R(x + i, 99 + i, 1, 46 - i, i < 3 ? '#483526' : '#231e19');
    R(x + 75 - i, 99 + i, 1, 46 - i, i < 3 ? '#362b21' : '#181616');
  }
  R(x, 96, 76, 10, '#342319'); R(x, 97, 76, 6, '#80512c'); R(x, 97, 76, 1, '#bf8c4f');
  for (let i = 0; i < 14; i++) R(x + 3 + 5 * i, 99 + i % 3, 4, 1, i % 3 ? '#614228' : '#a2703d');
  for (const a of [x + 4, x + 67]) {
    R(a, 96, 5, 9, '#302d29'); R(a + 1, 97, 2, 7, '#656053'); R(a + 1, 99, 2, 2, '#bfb498');
  }
  for (const a of [x + 16, x + 54]) {
    R(a, 108, 6, 9, '#120f0b'); R(a + 1, 108, 4, 7, '#a68a54'); R(a + 3, 108, 1, 7, '#54442b');
  }
  R(x, 139, 76, 9, '#574126'); R(x, 143, 76, 5, '#775631');
  for (let i = 0; i < 64; i++) {
    const a = x + 2 + Math.floor(wildHash(i, x, 1114) * 68), y = 140 + Math.floor(wildHash(i, x, 1116) * 8);
    R(a, y, 2 + i % 4, 1, i % 3 ? '#b18e47' : '#d3af64');
    if (i % 5 === 0) R(a + 1, y - 1, 1, 1, '#dcc178');
  }
}
function tombPenMask(R, x) {
  // A bronze lion mask on each lintel, its ring just over the bar that lifts out.
  const cx = x + 38;
  landBlob(R, cx, 99, 8, 7, '#38271d'); landBlob(R, cx, 99, 7, 6, '#815226');
  for (const d of [-1, 1]) {
    R(cx + d * 4 - 1, 93, 3, 3, '#c18c3d'); R(cx + d * 4, 94, 1, 2, '#4b331d');
    R(cx + d * 3 - 1, 96, 3, 4, '#dfaa49'); R(cx + d * 3 - 1, 97, 2, 1, '#342818');
    R(cx + d * 2 - 1, 99, 3, 3, '#edbd5e'); R(cx + d * 5, 99, 1, 4, '#a8732c');
  }
  R(cx - 1, 96, 3, 4, '#c38632'); R(cx - 1, 99, 3, 2, '#452d18');
  R(cx - 2, 102, 5, 1, '#efd284'); R(cx - 1, 103, 3, 2, '#ad773a');
}
// The two outer lions pace between the piers, pausing at each turn. The middle one
// stands over its meal and lifts its head. Only that lion has a fixed place on the ground.
function tombPenLion(E, x, i) {
  const t = E.T, middle = i === 1, u = t * (i ? 0.76 : 0.63) + i * 1.76;
  const span = clamp(Math.sin(u) * 1.12, -1, 1), step = middle ? 0 : Math.round(9 * span);
  const walk = !middle && Math.abs(span) < 1, d = middle ? -1 : Math.cos(u) > 0 ? 1 : -1;
  const low = middle ? Math.round(7 * Math.max(0, Math.sin(t * 0.85))) : 0;
  E.animal('lion', x + 38 + step, 148, d, {
    seed: i + 1, c: ['#d4a053', '#e1b367', '#bd8042'][i], moving: walk, walk: d * step * 0.5,
    low, up: middle && Math.cos(t * 0.85) > 0.94, open: !middle, behind: true
  });
}
// The four bars in the middle lift out together. The hurdle lies on the ground before its own pen,
// with the same iron bands and ring it had when it stood up.
function tombPenGate(R, x, down) {
  const bar = (a, b, w, h, c) => {
    if (!down) { R(x + a, 105 + b, w, h, c); return; }
    const y = Math.floor(b / 3), end = Math.ceil((b + h) / 3);
    for (let i = y; i < end; i++) R(x + a + Math.round((i - 7) * 0.32), 152 + i, w, 1, c);
  };
  const oak = '#48301d', iron = '#282320';
  for (let a = 24; a < 56; a += 9) {
    bar(a, 0, 2, 43, oak); bar(a, 0, 1, 43, '#a87842');
    bar(a, 30 + a % 3, 1, 5, '#d1a560');
  }
  for (const b of [3, 35]) {
    bar(19, b, 38, 5, '#302319'); bar(19, b + 1, 38, 2, '#82532e'); bar(19, b, 38, 1, '#bd8f52');
    for (const a of [23, 50]) {
      bar(a, b, 5, 5, iron); bar(a, b + 1, 4, 2, '#6b6250'); bar(a + 2, b + 1, 1, 1, '#d6c8a3');
    }
  }
  bar(35, 2, 7, 7, iron); bar(36, 3, 5, 4, '#a67939');
  bar(36, 5, 5, 1, '#edc16a'); bar(36, 6, 1, 3, '#e4bc61'); bar(40, 6, 1, 3, '#966231'); bar(37, 9, 3, 1, '#b5873e');
}
function tombPenBars(R, x, closed) {
  for (const a of [0, 8, 16, 57, 65, 73]) {
    R(x + a, 105, 2, 43, '#382515'); R(x + a, 105, 1, 43, '#956333');
    R(x + a, 113 + a % 5, 1, 6, '#d2a666');
  }
  for (const a of [0, 57]) for (const b of [108, 140]) {
    R(x + a, b, 19, 5, '#322319'); R(x + a, b, 19, 3, '#74482a'); R(x + a, b, 19, 1, '#ad7741');
    R(x + a + 6, b, 5, 5, '#433931'); R(x + a + 8, b + 1, 2, 2, '#c0ae85');
  }
  if (closed) tombPenGate(R, x, false);
}
// Straw has blown out onto the worn path. Tracks go away from each opening once the hurdles are down.
function tombPenYard(R, season, closed) {
  for (let x = 73; x < 551; x++) {
    const h = 7 + Math.round(7 * Math.sin((x - 90) / 434 * Math.PI) + 2 * Math.sin(x / 16) + wildHash(x >> 1, 1, 1117) * 4);
    const edge = Math.max(0, 140 - x, x - 459), fade = Math.round(edge * 0.09 + wildHash(x, 1, 1113) * 2);
    if (h + 2 <= fade * 2) continue;
    R(x, 147 + fade, 1, h + 4 - 2 * fade, '#605333'); R(x, 147 + fade, 1, h + 2 - 2 * fade, '#816746');
    if (h > 2 * fade) R(x, 148 + fade, 1, h - 2 * fade, '#97794e');
  }
  for (let i = 0; i < 490; i++) {
    const x = 107 + Math.floor(wildHash(i, 1, 1114) * 387), y = 148 + Math.floor(wildHash(i, 2, 1114) * 14);
    R(x, y, 1 + i % 4, 1, i % 3 ? '#735534' : '#c39c62');
    if (i % 5 === 0) R(x + 2, y + 1, 2, 1, '#dbc16d');
  }
  for (const x of TOMB_PENS) {
    R(x - 3, 147, 82, 2, '#473421');
    for (let j = 0; j < 20; j++) R(x + j * 4, 149 + j % 3, 3, 1, j % 4 ? '#b08d57' : '#e0b865');
    if (closed) continue;
    landBlob(R, x + 38, 161, 25, 7, '#55412c');
    for (let j = 0; j < 5; j++) {
      const a = x + 42 + (j % 2 ? 4 : -4) + (x < 298 ? -j * 6 : j * 5), b = 169 + j * 5;
      R(a, b, 4, 2, '#534830'); R(a + 1, b + 2, 3, 1, '#b39959');
      for (let k = 0; k < 4; k++) R(a - 1 + k * 2, b - (k === 1 || k === 2 ? 2 : 1), 1, 1, '#493c26');
    }
  }
  for (const [x, y, w] of [[28, 184, 24], [110, 183, 15], [143, 173, 18], [241, 182, 12], [362, 177, 19],
    [428, 186, 19], [525, 174, 14], [564, 182, 22]]) dolmenHeath(R, x, y, w, 5, season, 0);
}
// The stone trough catches a trickle of water from the bank.
function tombPenTrough(E) {
  const { R, T } = E;
  R(127, 116, 8, 22, '#51402c'); R(128, 115, 5, 21, '#86633c'); R(129, 115, 1, 20, '#b49059');
  R(123, 120, 17, 4, '#352c24'); R(123, 120, 17, 2, '#9e7b45'); R(134, 121, 2, 3, '#594435');
  R(118, 134, 37, 14, '#47443a'); R(119, 135, 34, 11, '#817d6c'); R(119, 134, 35, 6, '#b7af95');
  R(121, 135, 30, 4, '#353733'); R(122, 136, 28, 3, '#43717a');
  R(120, 141, 24, 1, '#988e71'); R(122, 142, 3, 4, '#666257'); R(146, 142, 5, 2, '#625b47');
  R(138, 124, 1, 13, '#66959a');
  for (let j = 0; j < 3; j++) R(138, 124 + Math.floor((T * 19 + j * 4) % 12), 1, 2, '#c8ede7');
  const g = 1 + Math.floor((T * 8) % 5);
  R(138 - g, 137, 2, 1, '#a1ccd1'); R(138 + g, 137, 2, 1, '#bce1dc');
  E.water(122, 136, 28, 3);
}
// The keeper has hung the joints high, out of reach. Each swings a little on its hook.
function tombFeedingPost(E) {
  const { R, T } = E, iron = '#322b26';
  E.bare(() => landCast(E, 446, 151, 3, 54));
  R(446, 97, 3, 54, '#432e1c'); R(446, 97, 1, 54, '#bd864c'); R(447, 97, 1, 53, '#825631');
  R(435, 100, 30, 5, '#422817'); R(436, 100, 28, 3, '#926039'); R(436, 100, 28, 1, '#c59857');
  for (let j = 0; j < 8; j++) {
    R(448 + j, 111 - j, 2, 2, '#5d3c22');
    R(444 + j, 99 + j, 1, 2, '#ceac6f'); R(444 + j, 106 - j, 1, 2, '#b28a50');
  }
  for (const x of [439, 460]) {
    const swing = Math.round(Math.sin(T * 2.4 + x) * (0.5 + (E.wx.gust || 0) * 1.6)), a = x + swing, h = x === 439 ? 9 : 15;
    R(x - 2, 99, 4, 7, iron); R(x - 1, 100, 1, 4, '#ac9566');
    for (let j = 0; j < h; j++) R(x + Math.round(j / h * swing), 105 + j, 2, 1, j % 2 ? '#695846' : iron);
    const y = 105 + h;
    R(a - 2, y, 5, 2, iron); R(a + 2, y - 2, 1, 3, iron);
    R(a - 1, y + 1, 3, 18, '#dac9ab'); R(a - 2, y + 18, 5, 2, '#e7d9bf');
    landBlob(R, a, y + 9, 5, 8, '#561f1c'); landBlob(R, a - 1, y + 8, 4, 6, '#97382a');
    R(a - 3, y + 5, 2, 5, '#c66444'); R(a - 2, y + 10, 3, 1, '#df9867');
  }
  R(445, 151, 6, 1, 'rgba(0,0,0,.25)');
}
roomAdd('room_tomb_1', 'tomb', { doors: [[96, 147, 34], [300, 147, 34], [504, 147, 40]], stand: [420, 176], fire: [180, 178], find: [250, 168] }, (E, Q) => {
  const { R, T } = E, V = Q.V, sun = sceneSun, closed = V.lions !== false, wood = '#5a4630', woodL = '#7a6244';
  const hill = { season: E.season, snow: Math.round((E.snow || 0) * 10) / 10 };
  landKept(E, 'tombpens|' + hill.season + '|' + sun + '|' + hill.snow, 0, 148, R => tombPenHill(hill, R, sun));
  roomTurf(E, 147, 1117);
  E.bare(() => landKept(E, 'penyard|' + E.season + '|' + closed, 147, 43, R => tombPenYard(R, E.season, closed)));
  tombPenTrough(E);
  if (closed) TOMB_PENS.forEach((x, i) => tombPenLion(E, x, i));
  for (const x of TOMB_PENS) tombPenBars(R, x, closed);
  for (const x of [255, 341]) {
    R(x - 1, 95, 2, 13, '#37271d'); R(x - 4, 103, 8, 2, '#5b4834');
    if (E.night > 0.2) {
      saltLantern(E, x, 109); E.lamp(x, 109, 148); E.heat(x, 109, 8, 14, 0.25);
      E.glow(x, 119, 51);
    } else {
      R(x - 3, 105, 7, 9, '#473326'); R(x - 2, 106, 5, 7, '#8a6640'); R(x, 106, 1, 7, '#b69b76');
      R(x - 4, 105, 9, 1, '#2e211f'); R(x - 3, 104, 7, 1, '#845535');
    }
  }
  Q.ways();
  Q.people.push([151, () => tombFeedingPost(E)]);
  if (V.live && !V.met) Q.people.push([152, () => {      // the boy who feeds them, who has not looked round
    const bob = Math.sin(T * 2.4) > 0.5 ? 1 : 0;
    R(150, 152, 9, 1, 'rgba(0,0,0,.25)'); R(151, 146, 2, 6, '#b8946c'); R(155, 146, 2, 6, '#a8845c'); R(150, 137 - bob, 8, 10, '#a89878'); R(150, 137 - bob, 2, 10, '#bcae8e'); R(151, 131 - bob, 6, 6, '#d9a57c'); R(151, 130 - bob, 6, 2, '#4a3220'); R(150, 131 - bob, 1, 4, '#4a3220');
    R(158, 139 - bob, 5, 2, '#d9a57c'); R(162, 136 - bob, 3, 4, '#7a2a20'); R(144, 147, 6, 5, wood); R(144, 147, 6, 1, woodL); R(145, 145, 4, 2, '#7a2a20'); }]);
  roomBones(E, 440, 158, 60, 12, 7, 1119);
  E.wet(147); landSnow(E, 147, 43);
  // A hurdle is newly down on the snow and the top of each rail catches a little of it.
  if (!closed) E.bare(() => {
    for (const x of TOMB_PENS) {
      tombPenGate(R, x, true);
      if (E.snow > 0.1) for (let i = 0; i < 4; i++) {
        R(x + 22 + 9 * i, 153, 3, 1, landWhite(E, '#946641'));
        R(x + 24 + 9 * i, 163, 6, 1, landWhite(E, '#876440'));
      }
    }
  });
});
// At the door the pale wall runs into the hill. The old turf hangs over its courses.
function tombDoorHill(E, R, sun, shut) {
  const { season, snow } = E, top = x => Math.round(62 + ((x - 296) / 262) ** 2 * 36 + Math.sin(x / 16) * 3);
  roomDowns(E, R, 120, 1120);
  const turf = roomDome(E, R, 296, -26, 147, 376, 1121);
  for (let i = 0; i < 295; i++) {
    const y = 3 + Math.floor(wildHash(i, 4, 1122) * 97), g = Math.round(370 * Math.sqrt(1 - ((147 - y) / 173) ** 2));
    const x = 296 + Math.round((wildHash(i, 6, 1122) * 2 - 1) * Math.min(g, 276));
    for (let j = 0; j < 5; j++) R(x + Math.floor(wildHash(i, j, 1123) * 21) - 10, y + j % 3, 3 + j, 1, turf[j % 2 ? 3 : 1]);
  }
  for (const [x, y, w] of [[54, 83, 22], [92, 59, 29], [134, 65, 24], [163, 33, 16], [201, 45, 23], [238, 24, 14],
    [327, 19, 12], [379, 49, 24], [414, 31, 27], [449, 44, 13], [510, 55, 22], [539, 70, 20]]) {
    landBlob(R, x + sun * 6, y, w + 4, 5, turf[3]); barrowHeath(R, x, y, w, season, snow);
  }
  const root = landWhite(E, '#48452a'), moss = landWhite(E, '#797934'), straw = landWhite(E, '#bfad66');
  for (let x = 30; x < 562; x++) {
    const y = top(x);
    R(x, y - 4, 1, 151 - y, '#534d3e'); R(x, y - 6, 1, 4, root);
  }
  roomPaleWall(R, 30, 562, 56, 147, 5, 1123, turf, top);
  for (let x = 30; x < 562; x += 2) {
    const y = top(x), h = Math.round(wildHash(x, 6, 1123) ** 3 * 17);
    R(x, y, 2, 147 - y, 'rgba(77,53,32,.17)');
    R(x, y - 1, 2, 10 + h, 'rgba(32,31,18,.26)');
    R(x, y - 5, 2, 7 + h, root); R(x, y - 7, 2, 7 + h, moss); R(x, y - 7, 1, 3, straw);
    if (h > 6) { R(x - 2, y + h - 4, 4, 3, moss); R(x, y + h, 1, 4, root); }
    if (x % 6 === 0) R(x + 1, y - 10, 1, 5, straw);
  }
  for (const [x, y, w] of [[25, 140, 21], [76, 125, 16], [174, 138, 18], [389, 135, 11], [514, 127, 20], [561, 138, 26]])
    barrowHeath(R, x, y, w, season, snow);
  roomKerb(R, 22, 568, 148, 22, 13, 1124, sun, [226, 366]);
  for (const [x, y] of [[60, 141], [150, 140], [420, 141], [506, 140]]) barrowRing(R, x, y, 5, '#d9cfa9', '#544c42');
  tombDoorStones(E, R, sun, shut);
}
// The same running horses as on the approach, and a little daylight through the slit above the lintel.
function tombDoorStones(E, R, sun, shut) {
  const rim = landWhite(E, '#e5d6b2'), cut = '#42392f', bronze = '#d1a35d';
  R(245 + 9 * sun, 57, 102, 90, 'rgba(26,22,19,.42)'); R(238 + sun * 6, 49, 116, 23, 'rgba(26,22,19,.46)');
  R(268, 28, 56, 20, '#484035'); R(273, 30, 46, 14, '#766e61');
  roomTombDoor(R, 296, 147, 1.8, sun);
  R(278, 24, 40, 1, rim); R(285, 31, 24, 2, cut); R(285, 37, 25, 1, bronze);
  R(244, 41, 105, 2, rim); R(243, 57, 106, 2, cut); R(253, 60, 86, 6, 'rgba(26,19,16,.46)');
  for (const d of [-1, 1]) {
    const x = 296 + 34 * d;
    for (let j = 0; j < 3; j++) {
      const a = 291 + d * (17 + 13 * j);
      barrowHorse(R, a, 47, -d, rim); barrowHorse(R, a, 46, -d, cut);
    }
    R(x - 6, 70, 13, 63, '#736b59'); R(x - 5, 70, 11, 63, '#99917c');
    R(x - 6, 70, 1, 63, cut); R(x + 6, 70, 1, 63, rim);
    for (const y of [77, 89, 123]) barrowRing(R, x, y, 4, rim, cut);
    for (let j = 0; j < 6; j++) {
      const a = x + d * (6 + j * 2);
      R(a, 40, 2, 1 + Math.round(wildHash(a, 1, 1120) * 4), '#757339'); R(a, 40, 2, 1, rim);
    }
  }
  landBlob(R, 296, 50, 10, 9, cut); landBlob(R, 296, 49, 9, 8, '#a07541');
  barrowRing(R, 296, 49, 6, '#f2cc73', '#653c22'); barrowRing(R, 296, 49, 4, '#6b4529', '#fadc91');
  R(294, 47, 5, 5, '#daa64a'); R(294, 47, 4, 2, '#ffe59b');
  // The crossbar lifts clear of both iron shoes when the slab is drawn aside.
  if (shut) {
    R(255, 102, 86, 16, 'rgba(25,17,11,.5)'); R(253, 97, 86, 15, '#301d15');
    R(254, 98, 84, 11, '#84492b'); R(254, 98, 84, 2, '#ce894d'); R(254, 108, 84, 2, '#57331c');
    for (let j = 0; j < 32; j++) R(256 + Math.floor(wildHash(j, 2, 1126) * 72), 100 + j % 8, 3 + j % 8, 1, j % 2 ? '#a35e33' : '#67391f');
    for (const x of [273, 317]) {
      R(x, 97, 5, 15, '#322b26'); R(x + 1, 98, 3, 12, '#605851'); R(x + 1, 100, 2, 2, rim); R(x + 1, 106, 2, 2, bronze);
    }
    R(291, 93, 11, 22, '#382b1a'); R(292, 94, 9, 19, '#a77234');
    R(293, 95, 7, 16, '#68462b'); R(295, 96, 3, 2, '#ffd77c');
    barrowRing(R, 296, 105, 5, '#f5bd63', '#2b211d');
    R(295, 103, 3, 3, '#211711'); R(296, 106, 1, 2, '#211711');
  }
  for (const x of [256, 326]) {
    R(x, 95, 10, 19, '#25211c'); R(x + 1, 96, 8, 16, '#706257'); R(x + 1, 96, 2, 15, '#a89677');
    if (!shut) R(x, 99, 10, 9, '#302721');
    R(x + 4, 97, 2, 2, bronze); R(x + 4, 109, 2, 2, bronze);
  }
}
// The grandsons who bar the way are the men of the fight. The first has a spear, the second a drawn sword.
function tombDoorGuard(E, x, y, i, what) {
  if (what === 'lion') {
    E.animal(what, x, y, -1, { seed: i + 1, on: (P, A) => {
      for (let j = 0; j < 13; j++) {
        const a = 8 + Math.floor(j / 2);
        P(a, -25 + j, 4, 1, '#382115'); A(a + 1, -25 + j, 2, 1, j % 4 === 0 ? '#ffce6a' : '#995629');
      }
      P(15, -15, 4, 4, '#513322'); A(15, -15, 3, 1, '#d9a954'); A(16, -14, 2, 2, '#c6ab74');
    } });
    return;
  }
  const first = i === 0, kit = soldierKit({ steel: '#90826d', knob: '#deac52', slung: first ? null : '#7c3227' });
  E.P(x, y, -1, { ...ROOM_MEN.tomb[i % ROOM_MEN.tomb.length], skin: TOWN_SKINS[i % 4], hair: first ? '#5a3a22' : '#2a1c14',
    cloak: first ? '#963c29' : '#4b3130', on: (P, A) => {
      kit(P, A);
      if (!first) return;
      P(5, -45, 1, 9, '#7d5434'); P(4, -48, 3, 6, '#838e94'); P(5, -50, 1, 3, '#dee6d8');
      A(4, -47, 1, 4, '#f4f0d9'); A(5, -41, 1, 2, '#eb9e43');
      P(-6, -25, 8, 13, '#bb8a44'); P(-5, -26, 6, 15, '#bb8a44');
      A(-5, -24, 6, 11, '#243f52'); A(-4, -25, 4, 13, '#305a70');
      A(-5, -20, 6, 2, '#c89c51'); A(-3, -24, 2, 11, '#dec37f');
      A(-4, -21, 4, 4, '#533523'); A(-3, -21, 2, 3, '#d69946'); A(-3, -21, 2, 1, '#ffe299');
    } });
}
// The links alternate edge on and face on. With no lion at the door the loose end lies doubled back beside its stake.
function tombDoorChain(R, T, lion) {
  const edge = '#211e1c', iron = '#696560', gleam = '#d9cab1';
  const link = (x, y, i) => {
    if (i % 2) { R(x - 2, y - 2, 4, 5, edge); R(x - 2, y - 1, 6, 3, edge); R(x - 1, y - 1, 4, 1, iron); R(x, y - 1, 2, 1, gleam); }
    else {
      R(x - 2, y - 2, 5, 5, edge); R(x - 3, y - 1, 7, 3, edge); R(x - 1, y - 1, 3, 2, '#82735e');
      R(x - 2, y - 2, 4, 1, gleam); R(x - 2, y + 1, 4, 1, iron);
    }
  };
  if (lion) {
    const pull = Math.round(1.5 * Math.sin(T * 2.2));
    const [x, y] = lion, n = Math.ceil(Math.hypot(x - 388, y - 141) / 2.95);
    for (let j = 0; j <= n; j++) {
      const k = j / n;
      link(388 + Math.round((x - 388) * k), 141 + Math.round((y - 141) * k + (10 + pull) * 4 * k * (1 - k)), j);
    }
  } else {
    for (let j = 0; j < 4; j++) link(388 + j, 141 + j * 4, j);
    for (let j = 0; j < 8; j++) link(393 + 4 * (j < 4 ? j : 7 - j), 155 + (j < 4 ? 0 : 5) + j % 2, j);
    barrowRing(R, 389, 161, 4, iron, edge);
  }
}
function tombDoorStake(E) {
  const { R } = E;
  R(382, 132, 5, 20, '#28252a'); R(383, 132, 2, 20, '#887966'); R(380, 130, 9, 4, '#352d28'); R(380, 130, 8, 1, '#c7ad82');
  R(381, 136, 8, 3, '#382f2b'); R(382, 136, 6, 1, '#ae7839'); barrowRing(R, 387, 140, 4, '#ab9975', '#272427');
  R(381, 152, 8, 1, 'rgba(0,0,0,.3)');
  R(402, 146, 9, 6, '#503522'); R(402, 146, 9, 2, '#b6864b'); R(404, 148, 5, 2, '#392118');
}
// A pair of torches, in iron baskets fastened to the dry wall.
function tombDoorTorch(E, x) {
  const { R } = E;
  R(x - 3, 94, 8, 29, 'rgba(32,17,11,.4)'); R(x - 2, 90, 5, 31, '#3b2c20'); R(x - 1, 91, 2, 29, '#986239');
  R(x - 5, 110, 11, 4, '#302928'); R(x - 4, 110, 9, 1, '#70695b'); R(x, 111, 2, 2, '#daac5b');
  R(x - 6, 89, 13, 6, '#47271d'); R(x - 4, 94, 9, 5, '#2d2520');
  for (let j = -4; j <= 4; j += 4) R(x + j, 90, 2, 6, '#eb7531');
  const h = 15 + Math.round(2 * Math.sin(E.T * 4 + x));
  E.flame(x, 91, h); E.fire(x, 87, 18 + 35 * E.night);
  if (E.night > 0.2) { E.lamp(x, 87, 147); E.glow(x, 91, 50); }
  R(x - 7, 89, 15, 2, '#532d1d'); R(x - 6, 89, 13, 1, '#ffae50'); R(x - 4, 96, 10, 1, '#cb773c');
}
// Three ash shafts bound together and two horned skulls on the watch pole.
function tombDoorSpears(E) {
  const { R } = E;
  for (const [foot, x, y] of [[195, 209, 97], [205, 189, 93], [200, 200, 85]]) {
    landLimb(R, foot, 143, x, y, 2, 2, '#6e4223', '#381d14', '#c1854c');
    R(x - 1, y - 2, 3, 7, '#7c311e'); R(x - 1, y, 3, 1, '#fdc476');
    for (let j = 0; j < 11; j++) {
      const w = j < 3 ? 0 : j < 6 || j > 8 ? 1 : 2;
      R(x - w, y - 12 + j, 2 * w + 1, 1, '#444347'); R(x - w, y - 12 + j, w + 1, 1, '#e2e8e7');
    }
  }
  for (let i = 0; i < 4; i++) R(196, 126 + i * 2, 9, 2, i % 2 ? '#6c4025' : '#c59151');
  R(193, 139, 15, 5, '#372720'); R(194, 139, 13, 2, '#85592f'); R(199, 144, 3, 9, '#513722'); R(199, 144, 1, 9, '#9a7248');
  R(194, 153, 14, 1, 'rgba(0,0,0,.25)');
}
function tombDoorStandard(E) {
  const { R, T } = E, gust = E.wx.gust || 0;
  R(150, 65, 3, 89, '#492f21'); R(150, 65, 1, 89, '#bf8a54'); R(131, 88, 41, 3, '#36251d'); R(132, 88, 39, 1, '#9a6943');
  R(148, 153, 7, 1, 'rgba(0,0,0,.25)'); landBlob(R, 151, 66, 4, 4, '#5e442d'); landBlob(R, 150, 65, 3, 3, '#d69240');
  for (const x of [137, 166]) {
    for (const d of [-1, 1]) for (let i = 0; i < 8; i++) {
      const a = x + d * (3 + Math.min(5, i));
      R(a - 1, 91 - i, i === 7 ? 1 : 3, 2, i < 3 ? '#775c43' : '#c3ae87');
    }
    R(x - 5, 90, 11, 9, '#64513b'); R(x - 4, 90, 9, 8, '#e5d9b8'); R(x - 4, 90, 9, 2, '#fff4d8');
    R(x - 2, 97, 5, 7, '#c8b38e'); R(x - 1, 97, 2, 5, '#fae9bc');
    R(x - 4, 94, 3, 3, '#241914'); R(x + 2, 94, 3, 3, '#241914'); R(x, 101, 1, 2, '#472c21');
  }
  for (let j = 0; j < 29; j++) {
    const k = j / 28, a = 153 + j, b = 70 + Math.round(k * (8 - 6 * gust + 4 * Math.sin(T * 3 - k * 6)));
    const h = 13 - Math.floor(k * 5) - (j > 22 ? j % 3 : 0);
    R(a, b, 1, h, '#78251e'); R(a, b, 1, h - 2, j % 13 < 6 ? '#a43723' : '#bb482a');
    R(a, b, 1, 1, '#e58943'); if (j > 3 && j < 15) R(a, b + 2 + Math.round(Math.abs(j - 9) * 0.6), 1, 2, '#ffcf6a');
  }
}
// The long stone is cut from end to end. When the door is open the worn step in its middle shows.
function tombDoorStep(R, sun, shut) {
  landStone(R, 242, 135, 108, 15, TOMB_GREY, 1126, sun, { flat: true });
  for (const dx of [-40, -20, 0, 20, 40]) roomCarve(R, 'spiral', 296 + dx, 142, 6, '#474035', '#c8bfa0');
  if (!shut) for (let j = 0; j < 3; j++) {
    const x = 274 - 3 * j, y = 135 + 5 * j;
    R(x, y, 44 + 6 * j, 5, '#554a3c'); R(x, y, 44 + 6 * j, 3, '#9f9480'); R(x, y + 2, 44 + 6 * j, 1, '#b9b098');
    R(x + 11 + j * 8, y, 2, 4, '#645945');
  }
  for (const x of [263, 328]) {
    R(x - 3, 130, 7, 6, '#61361f'); R(x - 2, 131, 5, 4, '#b66533'); R(x - 4, 129, 9, 2, '#dca055');
    R(x - 1, 131, 1, 3, '#efd38c');
  }
}
roomAdd('room_tomb_2', 'tomb', { doors: [[112, 147, 40], [296, 147, 80], [484, 147, 40]], slots: [[], [1], [0, 2], [0, 1, 2]], stand: [424, 176], fire: [150, 178], find: [200, 168] }, (E, Q) => {
  const { R, T } = E, V = Q.V, sun = sceneSun, shut = !V.ways.some(w => w.look === 'passage' && w.slot === 1);
  const hill = { season: E.season, snow: Math.round((E.snow || 0) * 10) / 10 };
  landKept(E, 'tombdoor|' + hill.season + '|' + sun + '|' + hill.snow + '|' + shut, 0, 148, R => tombDoorHill(hill, R, sun, shut));
  roomTurf(E, 147, 1125);
  E.bare(() => {
    landBlob(R, 296, 162, 120, 14, 'rgba(117,102,74,.5)'); landBlob(R, 296, 161, 96, 10, 'rgba(138,122,90,.62)');
    for (let i = 0; i < 76; i++) {
      const x = 198 + Math.floor(wildHash(i, 1, 1125) * 195), y = 151 + Math.floor(wildHash(i, 2, 1125) * 22);
      R(x, y, 2 + i % 5, 1, i % 3 ? '#77633f' : '#bba075');
    }
    for (const [x, y, w] of [[18, 176, 14], [91, 157, 22], [142, 182, 20], [224, 181, 16], [389, 178, 13], [504, 159, 23], [559, 175, 17]])
      dolmenHeath(R, x, y, w, 5, E.season, 0);
    landCast(E, 150, 154, 3, 85); landCast(E, 199, 153, 3, 60); landCast(E, 382, 152, 5, 21);
  });
  Q.ways();
  tombDoorTorch(E, 229); tombDoorTorch(E, 395);
  Q.people.push([150, () => tombDoorStep(R, sun, shut)], [152, () => tombDoorStake(E)],
    [153, () => tombDoorSpears(E)], [154, () => tombDoorStandard(E)]);
  E.wet(147); landSnow(E, 147, 43);
  const lion = ROOM_FOE_AT[V.foes.indexOf('lion')], [x, y] = Q.D.stand;
  E.bare(() => tombDoorChain(R, T, lion && [x + lion[0] - 17, y + lion[1] - 13]));
});
// A course of the roof of the tomb: slabs laid end to end from x0 to x1, their tops at y and h thick, no two of a
// length (r: which course it is, counted from the lowest).
function roomCourse(R, x0, x1, y, h, r, seed) {
  const pal = TOMB_STONE;
  for (let x = x0, i = 0; x < x1; i++) { const w = Math.min(x1 - x, 44 + Math.floor(wildHash(r, i, seed) * 40)), c = (r + i) % 2 ? pal[3] : shade(pal[3], 0.86), dy = Math.round((wildHash(r, i + 30, seed) - 0.5) * 2); R(x, y + dy, w - 1, h, c); R(x, y + dy + h - 1, w - 1, 1, pal[1]); R(x, y + dy, w - 1, 1, pal[4]); R(x + 3 + Math.floor(wildHash(r, i + 60, seed) * Math.max(1, w - 10)), y + dy + 3, 4, 1, pal[4]); x += w; }
}
// Gold catching the light of a lamp, now at one of these places and now at another.
function roomGlint(R, T, pts) {
  pts.forEach(([gx, gy], i) => { const tw = Math.sin(T * 2.1 + i * 1.9); if (tw > 0.86) { R(gx, gy, 1, 1, '#fffbe0'); if (tw > 0.95) { R(gx - 1, gy, 3, 1, '#fff4c0'); R(gx, gy - 1, 1, 3, '#fff4c0'); } } });
}
// A door inside the tomb, shut, in the opening that room has at slot for a way of that look: two stones and a third
// across them, and in them a leaf of black oak with three bands of bronze gone green and a ring to draw it by; the
// last door has the three spirals on it in gold. The way through it, when there is one, is painted over the leaf.
function roomTombGate(R, D, slot, look) {
  const [x, y, mh] = D.doors[slot], [w, h] = roomWaySize('tomb', look, mh), hw = w >> 1, S = TOMB_STONE, oak = '#3a2c20', oakL = '#4c3a2a', oakD = '#261c14', bz = '#5f7a6c', bzL = '#86a392', bzD = '#3a4c44';
  R(x - hw - 14, y - h - 3, 14, h + 3, S[1]); R(x - hw - 14, y - h - 3, 3, h + 3, S[0]); R(x - hw - 3, y - h - 3, 3, h + 3, S[3]);
  R(x + hw, y - h - 3, 14, h + 3, S[1]); R(x + hw, y - h - 3, 3, h + 3, S[0]); R(x + hw + 11, y - h - 3, 3, h + 3, S[3]);
  R(x - hw - 20, y - h - 16, w + 40, 14, S[1]); R(x - hw - 20, y - h - 16, w + 40, 2, S[0]); R(x - hw - 20, y - h - 4, w + 40, 2, S[4]); R(x + hw + 17, y - h - 14, 3, 10, S[3]);
  for (let q = 0; q < 9; q++) R(x - hw - 16 + Math.floor(wildHash(q, 1, 1140 + x) * (w + 30)), y - h - 13 + Math.floor(wildHash(q, 2, 1140 + x) * 8), 3, 1, q % 2 ? S[3] : S[0]);
  R(x - hw, y - h, w, h, oakD);
  for (let px = x - hw, i = 0; px < x + hw; px += 6, i++) { const pw = Math.min(5, x + hw - px); R(px, y - h, pw, h, i % 2 ? oak : oakL); R(px, y - h, 1, h, shade(oakL, 1.16)); for (let k = 0; k < 5; k++) R(px + 1 + ((i * 3 + k * 2) % 3), y - h + 6 + ((i * 17 + k * 23) % (h - 12)), 1, 4, oakD); }
  for (const f of [0.14, 0.5, 0.86]) { const by = y - Math.round(h * f) - 2; R(x - hw, by, w, 4, bz); R(x - hw, by, w, 1, bzL); R(x - hw, by + 3, w, 1, bzD); for (let px = x - hw + 3; px < x + hw - 1; px += 6) R(px, by + 1, 1, 1, '#c4d2bc'); }
  R(x + hw - 9, y - Math.round(h * 0.34), 5, 6, bzD); R(x + hw - 8, y - Math.round(h * 0.34) + 1, 3, 4, oak); R(x + hw - 8, y - Math.round(h * 0.34) - 1, 3, 1, bzL);
}
// The stones the mound is heaped of, seen where it has been dug through: row on row of them as they were thrown, no
// two of a size and none of them square, each as light as lum(x, y) says it is there (1: its own colour).
function roomCobbles(R, x0, x1, y0, y1, seed, lum) {
  const base = ['#5a5248', '#4c463e', '#63594c', '#453f37', '#544a3c', '#6a5e4e'];
  for (let y = y0 - 3, r = 0; y < y1; r++) { const rh = 6 + Math.floor(wildHash(r, 1, seed) * 4);
    for (let x = x0 - Math.floor(wildHash(r, 2, seed) * 10), i = 0; x < x1; i++) { const w = 6 + Math.floor(Math.pow(wildHash(r, i + 3, seed), 1.6) * 11), h = rh - Math.floor(wildHash(i, r + 7, seed) * 3), yy = y + Math.floor(wildHash(i, r + 11, seed) * (rh - h + 2)), c = shade(base[Math.floor(wildHash(i, r, seed + 1) * 6)], lum(x + (w >> 1), y + (rh >> 1)));
      if (w > 5 && h > 4) { R(x + 2, yy, w - 4, h, c); R(x + 1, yy + 1, w - 2, h - 2, c); R(x, yy + 2, w, h - 4, c); R(x + 2, yy, Math.max(1, (w >> 1) - 2), 1, shade(c, 1.25)); R(x + 2, yy + h - 1, w - 4, 1, shade(c, 0.7)); }
      else R(x, yy + 1, w, Math.max(1, h - 2), c);
      x += w + (wildHash(i, r + 5, seed) < 0.3 ? 1 : 0); }
    y += rh - 1; }
}
// A floor of trodden earth from y down: darker and lighter as it lies, with small stones in it.
function roomEarthFloor(E, y, seed) {
  const R = E.R, c = '#43382b', d = '#2f271e', l = '#54473a';
  E.bare(() => {
    R(0, y, 590, 190 - y, c);
    for (let q = 0; q < 46; q++) { const fy = y + 4 + Math.floor(wildHash(q, 1, seed) * (184 - y)), k = (fy - y) / (190 - y), w = Math.round((16 + wildHash(q, 2, seed) * 30) * (0.5 + k)); R(Math.floor(wildHash(q, 3, seed) * 590) - (w >> 1), fy, w, k > 0.5 ? 2 : 1, q % 3 ? d : l); }
    for (let q = 0; q < 34; q++) { const fy = y + 5 + Math.floor(wildHash(q, 4, seed) * (181 - y)), fx = Math.floor(wildHash(q, 5, seed) * 586); R(fx, fy + 2, 4, 1, 'rgba(0,0,0,.3)'); R(fx, fy, 3, 2, '#5c5246'); R(fx, fy, 2, 1, '#7a7062'); }
    R(0, y, 590, 2, shade(d, 0.7)); R(0, y + 2, 590, 4, 'rgba(0,0,0,.12)');
  });
}
// The robbers cut across the courses of turf and loose stone, then dug sideways until they struck the chamber.
function tombShaftCut(R) {
  const H = (i, j) => wildHash(i, j, 1131), roof = x => 32 + Math.round(roomWave(x, 0, 34, 1, 1130) * 19);
  R(0, 0, 590, 150, '#191412');
  roomCobbles(R, 0, 590, 0, 151, 1131, (x, y) => y < roof(x) ? 0.31 : 0.52 + 0.37 * Math.exp(-(((x - 189) / 110) ** 2)));
  // The shadows under the two buried turf lines, and the roots left hanging out of the face.
  for (const [base, seed] of [[68, 1], [107, 2]]) for (let x = 0; x < 403; x += 2) {
    const y = base + Math.round(4 * Math.sin(x / 34 + seed) + roomWave(x, 0, 18, 1, 1133 + seed) * 7);
    const h = 6 + Math.round(H(x, seed) * 5);
    R(x, y, 2, h + 4, '#231710'); R(x, y, 2, h, '#56331f'); R(x, y, 2, 2, '#855632');
    if (x % 6 === 0) R(x, y + 4, 6, 2, '#6e4529');
    if (h > 9) { R(x, y + h, 1, h - 3, '#986747'); R(x + 1, y + h + 3, 1, 2, '#72482b'); }
  }
  for (let x = 0; x < 590; x += 3) {
    const y = roof(x), h = Math.round(H(x, 8) ** 3 * 18);
    R(x, y - 7, 3, 13, '#100e0e'); R(x, y, 3, 5, '#34231b');
    R(x, y + 6, 3, 12, 'rgba(15,10,8,.42)'); R(x, y + 6, 3, 4, 'rgba(15,10,8,.34)');
    if (h > 5) { R(x, y + 1, 2, h, '#281a14'); R(x, y + 4, 1, h, '#593724'); R(x - 1, y + h, 1, 5, '#66412b'); }
  }
  // The throat widens below the first timber. Its torn edges face the light.
  for (let y = 0; y < 65; y++) {
    const g = 26 + Math.round(y * 0.38 + (y > 46 ? (y - 46) * 1.2 : 0));
    for (const d of [-1, 1]) {
      const x = 187 + d * (g + Math.round(H(y >> 2, d) * 4));
      const run = (w, c) => R(d < 0 ? x - w : x, y, w, 1, c);
      run(16, '#160f0d'); run(11, y % 13 < 3 ? '#503623' : '#3d2b21'); run(5, '#805632'); run(2, '#ae8055');
    }
    const x = 187 - g;
    R(x, y, g * 2, 1, y < 22 ? '#927248' : y < 36 ? '#806445' : '#634d37');
    if (y > 22 && y % 7 < 2) R(x, y, g * 2, 1, '#453325');
    for (let i = 0; i < 5; i++) R(x + Math.floor(H(y, i) * (g * 2 - 6)), y, 2 + i, 1, i % 2 ? '#a58159' : '#59412a');
  }
  for (let x = 110; x < 262; x += 2) {
    const h = 2 + Math.floor(H(x, 7) * 9);
    R(x, 61, 2, h, '#634d37'); R(x, 61 + h, 2, 2, '#38291f');
    if (h > 7) R(x + 1, 62, 1, 5, '#9b764b');
  }
  // The backs of the great stones. The cuts of the pick grow closer near the crawl.
  const S = TOMB_STONE;
  R(391, 32, 199, 118, '#130f10');
  roomCourse(R, 385, 590, 27, 11, 0, 1137); roomCourse(R, 391, 590, 39, 10, 1, 1137);
  for (const [i, x] of [398, 463, 529].entries()) {
    roomUpright(R, x, 62, 101, 2 - i * 2, i, S[2], 1136, 150);
    R(x + 2, 50, 58, 8, 'rgba(20,12,8,.48)'); R(x + 3, 58, 55, 6, 'rgba(20,12,8,.23)');
    const a = x + 30;
    // Behind the pick marks the same horses as on the lintel, each within its own ring.
    for (const r of [9, 12]) for (let j = -r; j <= r; j++) {
      const edge = Math.round(Math.sqrt(r * r - j * j));
      for (const d of [-1, 1]) {
        const c = d < 0 ? '#352c23' : '#9b896f';
        R(a + j, 84 + d * edge, 1, 1, c); R(a + d * edge, 84 + j, 1, 1, c);
      }
    }
    barrowHorse(R, a - 4, 81, i ? -1 : 1, '#af9778'); barrowHorse(R, a - 4, 80, i ? -1 : 1, '#332b25');
    for (let j = 0; j < 3; j++) roomCarve(R, 'lozenge', x + 11 + j * 15, 64, 1, '#41332b');
  }
  for (let i = 0; i < 54; i++) {
    const x = 412 + Math.floor(H(i, 13) * 114), y = 149 - Math.round(H(i, 17) ** 2 * 42);
    for (let j = 0; j < 2 + i % 4; j++) {
      const a = x + (x < 464 ? j : -j), b = y - (i % 5 ? j : j >> 1);
      R(a, b, 2, 2, '#2c2624'); R(a, b + 2, 2, 1, '#a28f70');
    }
  }
  for (let x = 393; x < 590; x += 3) R(x, 26, 3, 124, 'rgba(16,11,15,' + (0.09 + (x - 393) / 490).toFixed(2) + ')');
}
// Split props and the cross timber, pegged and lashed where it still bears on the left.
function tombShaftFrame(R) {
  const dark = '#271910', oak = '#844b25', light = '#c08a4d';
  const beam = (x, y, h, lean) => {
    for (let k = 0; k < h; k++) {
      const a = x + Math.round(k * lean / h);
      R(a, y + k, 10, 1, dark); R(a + 1, y + k, 7, 1, oak); R(a + 2, y + k, 2, 1, light);
      if (k % 14 < 10) R(a + 6, y + k, 1, 1, '#582d1b');
    }
  };
  beam(126, 48, 102, -3); beam(233, 45, 46, 13); beam(237, 118, 32, -11);
  for (let i = 0; i < 4; i++) {
    R(246 + 2 * i, 90, 1, 3 + i * 2, light); R(238 + i * 2, 111 + i, 2, 7 - i, i % 2 ? oak : light);
  }
  beam(97, 48, 34, 29); beam(262, 48, 25, -21);
  R(88, 40, 197, 12, dark); R(89, 41, 194, 8, oak); R(90, 41, 192, 2, light);
  for (let j = 0; j < 38; j++) R(92 + j * 5, 44 + j % 5, 2 + j % 9, 1, j % 3 ? '#62361b' : '#a66a35');
  for (const x of [103, 131, 237, 268]) {
    R(x - 4, 39, 9, 14, '#362b21'); R(x - 3, 40, 6, 12, '#635246'); R(x - 3, 40, 1, 12, '#b2966e');
    R(x - 1, 43, 3, 4, dark); R(x - 1, 43, 2, 2, '#d2b17b');
  }
  for (let j = 0; j < 10; j++) {
    R(123 + j, 52 + j, 4, 2, '#c19b59'); R(123 + j, 61 - j, 4, 2, '#9f753d');
  }
}
// What fell in as they dug. The broken foot of the prop and their tools stick out of the spoil.
function tombShaftSpoil(R) {
  const H = (i, j) => wildHash(i, j, 1138), grey = ['#cdc0a0', '#9d896f', '#76614f', '#4b3829'];
  for (let x = 55; x < 382; x += 2) {
    const h = Math.round(4 + 22 * Math.exp(-(((x - 175) / 70) ** 2)) + 6 * H(x, 3));
    R(x, 150 - h, 2, h, '#573920'); R(x, 150 - h, 2, 5, '#966137'); R(x, 150 - h, 2, 1, '#c69961');
  }
  for (let i = 0; i < 104; i++) {
    const x = 66 + Math.floor(H(i, 8) * 238), h = 3 + i % 6, y = 150 - h - Math.floor(H(i, 9) * 19 * Math.exp(-(((x - 170) / 68) ** 2)));
    landStone(R, x, y, 6 + i % 10, h, i % 3 ? TOMB_STONE : grey, 1138 + i, 1, { flat: true });
  }
  landStone(R, 176, 132, 29, 18, grey, 1155, 1, { flat: true, taper: 4 });
  for (let k = 0; k < 36; k++) {
    const a = 198 + k, b = 135 - Math.round(k * 0.29);
    R(a, b, 1, 6, '#3e271c'); R(a, b, 1, 4, '#7f4c2c'); R(a, b, 1, 1, '#d69b5a');
  }
  const put = (x, y, w, h, c) => R(246 + x * 2, 218 + y * 2, w * 2, h * 2, c);
  mineBasket(put, put, true, 0);
  for (const [x, y, w] of [[248, 136, 2], [263, 136, 2], [252, 147, 10]]) R(x, y, w, 2, '#d8aa62');
  // A ladder too short for the hole, with one side split off.
  for (let k = 0; k < 72; k++) {
    const x = 277 + Math.round(k * 0.22), y = 149 - k;
    for (const a of k < 54 ? [x, x + 17] : [x]) {
      R(a, y, 5, 1, '#352015'); R(a + 1, y, 3, 1, '#915631'); R(a + 1, y, 1, 1, '#c69356');
    }
    if (k % 10 === 6) {
      const w = k < 54 ? 20 : 7;
      R(x, y, w, 4, '#371f15'); R(x, y, w, 2, '#a46b3c'); R(x, y, w, 1, '#d7a25c');
      R(x + 1, y - 1, 2, 4, '#6c4831');
    }
  }
  for (let i = 0; i < 16; i++) {
    R(311 + i, 146 - 3 * i, 3, 4, '#502b18'); R(311 + i, 147 - 3 * i, 1, 3, '#ce904e');
  }
  for (let j = -13; j <= 13; j++) {
    const y = 99 + Math.round(j * j / 32 + j * 0.27), h = Math.abs(j) < 6 ? 5 : 3;
    R(327 + j, y, 1, h, '#413934'); R(327 + j, y, 1, h - 1, '#867d72'); R(327 + j, y, 1, 1, '#dbcec0');
  }
  R(325, 99, 6, 5, '#605343'); R(326, 99, 3, 2, '#ba9356');
}
// One of the diggers sat with his back to the wall. His fellow lies where he fell.
function tombShaftBones(R) {
  const bone = '#dfcca0', dark = '#ad916b', ink = '#221914';
  const skull = (x, y) => {
    R(x - 5, y - 3, 11, 7, ink); R(x - 3, y - 5, 7, 10, dark);
    R(x - 4, y - 3, 9, 6, bone); R(x - 3, y - 4, 6, 2, '#fff0cc');
    R(x - 3, y - 1, 2, 2, ink); R(x + 1, y - 1, 2, 2, ink); R(x, y + 1, 1, 2, ink);
    for (const a of [-2, 0, 2]) R(x + a, y + 3, 1, 2, bone);
  };
  landBlob(R, 352, 143, 25, 6, '#45291e'); landBlob(R, 349, 135, 14, 13, '#39251e');
  skull(348, 118);
  R(349, 123, 2, 20, dark);
  for (let j = 0; j < 4; j++) {
    const y = 125 + j * 4;
    R(343 + j, y, 14 - j * 2, 1, bone); R(343 + j, y + 1, 2, 2, dark); R(355 - j, y + 1, 2, 2, dark);
  }
  for (const d of [-1, 1]) {
    const x = 349 + d * 9;
    R(x, 125, 2, 11, bone); R(x + 1, 136, 2, 9, dark); R(x, 145, 5, 2, bone);
    R(348 + d * 5, 141, 6, 5, dark); R(349 + d * 5, 142, 3, 2, ink);
    const a = d < 0 ? 346 : 356, y = d < 0 ? 148 : 144;
    R(a, y, 13, 2, bone); R(a + 13, y - 1, 3, 3, dark); R(a + 16, y, 14, 1, bone); R(a + 30, y - 4, 2, 5, bone);
  }
  R(381, 166, 53, 3, 'rgba(0,0,0,.35)');
  skull(385, 162); R(390, 163, 17, 2, dark);
  for (let j = 0; j < 5; j++) {
    R(391 + j * 3, 160, 1, 7, bone); R(391 + j * 3, 159, 2, 1, dark);
  }
  R(390, 156, 10, 2, bone); R(399, 152, 2, 6, dark); R(391, 168, 11, 1, bone);
  R(405, 161, 5, 6, dark); R(406, 162, 3, 2, ink);
  for (const y of [161, 166]) {
    R(410, y, 11, 2, bone); R(420, y, 11, 1, dark); R(431, y - 1, 2, 3, bone);
  }
}
// From the floor the opening is a patch of sky above the grass and the roots of the north bank.
function tombShaftMouth(E) {
  const { R, T, sky, season } = E, gust = E.wx.gust || 0;
  const grass = ['#729745', '#88903c', '#bd7539', '#cec6ad'][season], skyTop = sky.bands[0], low = sky.bands[2];
  for (let y = 0; y < 21; y++) {
    const g = 25 - Math.floor(y / 4) + Math.round(Math.sin(y * 0.7));
    R(187 - g, y, g * 2, 1, mixHex(skyTop, low, (y >> 2) / 5));
  }
  for (let x = 163; x < 211; x += 2) {
    const h = 2 + Math.round(wildHash(x, 1, 1130) * 6), y = 19 - Math.floor(Math.abs(x - 187) / 4);
    const sw = Math.round(Math.sin(T * 2 + x) * (0.5 + gust * 2));
    R(x, y, 2, 25 - y, '#39291a'); R(x, y - 2, 2, 5, '#414a25');
    R(x + sw, y - h, 1, h, grass); R(x, y - 3, 2, 2, grass);
    if (h > 6) {
      R(x, y + 3, 1, 9, '#44341d'); R(x - 1, y + 12, 1, 3, '#57422b');
      R(x + 1, y + 8, 2, 2, '#44341d');
    }
  }
  for (const x of [166, 204]) {
    R(x, 0, 4, 13, '#3c2a1b'); R(x + 1, 0, 1, 13, '#b38447');
  }
  R(165, 4, 44, 6, '#432916'); R(166, 4, 42, 3, '#976139'); R(166, 4, 42, 1, '#edbd70');
  for (const x of [168, 179, 196, 205]) {
    R(x - 2, 3, 5, 8, '#412815'); R(x - 1, 3, 1, 7, '#ecbd72'); R(x + 1, 4, 1, 6, '#a8824e');
  }
  for (const d of [-1, 1]) for (let j = 0; j < 10; j++) {
    const x = 186 + d * (21 - j), y = 10 + (j >> 1);
    R(x, y, 2, 2, '#51381f'); if (j % 2) R(x, y + 2, 2, 2, grass);
  }
}
// A twist of pale hemp over a dark core. The old end swings free, with strands coming out of the last knot.
function tombShaftRope(R, T, old, fast) {
  const x = old ? 179 : 196, length = old ? 95 : 137, light = old ? '#d9ae68' : '#ffe6a1';
  const swing = fast ? 0 : Math.sin(T * (old ? 1.45 : 1.1)) * (old ? 6 : 3);
  for (let j = 0; j < length; j++) {
    const a = x + Math.round(swing * (j / length) ** 2), y = 8 + j;
    R(a - 2, y, 4, 1, '#3e2617'); R(a - 1, y, 2, 1, old ? '#976131' : '#cf8943');
    R(a - 1 + ((j >> 1) % 2), y, 1, 1, light);
    if (j === 10 || (old && (j === 53 || j === 89)) || (!old && j % 23 === 18)) {
      R(a - 3, y - 4, 6, 5, '#3e2617'); R(a - 2, y - 3, 4, 2, light); R(a - 1, y - 1, 3, 1, '#a16c31');
    }
  }
  const end = x + Math.round(swing);
  if (old) {
    for (let d = -2; d <= 2; d++) for (let j = 0; j < 11 - 2 * Math.abs(d); j++) {
      const a = end + Math.round(d * (1 + j / 3) + Math.sin(T * 2 + d) * j / 7);
      R(a, 102 + j, 1, 2, d % 2 ? '#673816' : light);
    }
  } else if (fast) {
    for (let j = 0; j < 3; j++) {
      R(185 + 3 * j, 134, 3, 16, '#653b1e'); R(185 + 3 * j, 134, 1, 16, light);
    }
    R(185, 142, 14, 3, '#995822'); R(185, 142, 14, 1, light);
  } else {
    for (let j = 0; j < 3; j++) {
      landBlob(R, end + 4, 147 + j * 3, 11, 3, '#d09146');
      landBlob(R, end + 4, 147 + j * 3, 8, 2, '#62391f'); R(end - 2, 148 + j * 3, 11, 1, light);
    }
  }
}
// The new pine ladder reaches the turf. The diggers' short one still leans against the wall.
function tombShaftLadder(R) {
  for (let y = 8; y < 144; y += 10) {
    const x = 192 + Math.floor((y - 8) / 10);
    R(x, y, 21, 5, '#522d17'); R(x, y, 21, 3, '#bb773a'); R(x, y, 21, 1, '#ffde98');
  }
  for (const x of [189, 212]) for (let i = 0; i < 15; i++) {
    const a = x + i, y = i * 10;
    R(a, y, 5, 10, '#532d14'); R(a + 1, y, 3, 10, '#cb8842'); R(a + 1, y, 1, 10, '#fcd994');
    R(a, y + 7, 5, 2, '#814922'); R(a + 2, y + 7, 2, 1, '#ffe597');
  }
}
// They left a spade on the floor and an empty lamp. Those who have made the descent bring a light of their own.
function tombShaftFloor(R) {
  landBlob(R, 228, 180, 24, 3, 'rgba(0,0,0,.36)');
  for (let i = 0; i < 31; i++) {
    const y = 180 - Math.floor(i / 5);
    R(211 + i, y, 1, 3, '#663b21'); R(211 + i, y, 1, 1, '#b57e43');
  }
  R(210, 178, 4, 6, '#ad7341'); R(239, 173, 9, 5, '#443d34');
  R(243, 171, 8, 9, '#827563'); R(244, 171, 7, 1, '#d7c69f'); R(251, 173, 2, 5, '#ac9b82');
  R(345, 176, 12, 1, '#2d211b'); R(345, 172, 10, 4, '#95512c'); R(346, 172, 8, 1, '#cd8a4a');
  R(349, 171, 4, 2, '#3e231b'); R(355, 171, 3, 3, '#754022');
}
roomAdd('room_tomb_3', 'tomb', { indoor: true, doors: [[110, 150, 20], [300, 150, 20], [464, 150, 20]], stand: [404, 174], fire: [300, 178], find: [250, 164] }, (E, Q) => {
  const { R, T } = E, sc = landOn(), V = Q.V;
  const descent = V.live && V.met && roomIs(sc) && sc.descent;
  E.bare(() => landKept(E, 'tombshaft', 0, 190, R => {
    tombShaftCut(R); tombShaftFrame(R); tombShaftSpoil(R);
    roomEarthFloor({ ...E, R }, 150, 1139);
    tombShaftBones(R); tombShaftFloor(R);
  }));
  tombShaftMouth(E);
  tombShaftRope(R, T, true, false);
  if (descent === 'ladder') tombShaftLadder(R);
  else if (descent) E.bare(() => tombShaftRope(R, T, false, descent === 'fast'));
  E.shaft([[164, 0], [207, 0], [258, 165], [116, 165]]);
  // Grit shaken loose at the rim drops into the light and skips off the heap.
  for (let j = 0; j < 5; j++) {
    const t = (T * 0.42 + j * 0.23) % 1, x = 163 + j * 13, y = j % 2 ? 128 : 120;
    const k = Math.max(0, (t - 0.79) / 0.21), h = k ? y - 20 * k * (1 - k) : 27 + (y - 27) * (t / 0.79) ** 2;
    R(x + Math.round(7 * k), Math.round(h), 2, 2, '#54361d'); R(x + Math.round(7 * k), Math.round(h), 1, 1, '#f4d192');
  }
  Q.ways();
  if (V.live && V.met) {
    R(362, 109, 9, 5, '#804420'); R(363, 109, 7, 1, '#fdab50'); R(360, 114, 13, 3, '#382315');
    R(361, 114, 11, 1, '#ae7543'); E.flame(366, 109, 9); E.fire(366, 106, 62);
  }
  roomBones(E, 150, 157, 110, 12, 4, 1140);
});
// The kings painted on the stones of the passage, one to a stone: what each of them wears and carries.
const TOMB_KINGS = [
  { robe: 'red', trim: 'white', face: 'white', beard: 'black', crown: 'horns', holds: 'spear' },
  { robe: 'blue', trim: 'ochre', face: 'ochre', beard: 'white', crown: 'sun', holds: 'sword' },
  { robe: 'black', trim: 'red', face: 'white', beard: 'red', crown: 'spikes', holds: 'shield' },
  { robe: 'ochre', trim: 'black', face: 'white', beard: 'black', crown: 'horns', holds: 'spear' },
  { robe: 'white', trim: 'blue', face: 'ochre', beard: 'white', crown: 'spikes', holds: 'sword' },
  { robe: 'red', trim: 'ochre', face: 'white', beard: 'black', crown: 'sun', holds: 'shield' },
  { robe: 'blue', trim: 'white', face: 'ochre', beard: 'red', crown: 'horns', holds: 'spear' },
];
// Their faces are painted front on. The chalk of the eyes belongs to the stone, the pupils to the moving picture.
const tombKingX = i => 25 + 62 * i;
function tombKingEyes(R, x, walker) {
  const dx = walker ? clamp(Math.round((walker.x - x) / 50), -2, 2) : 0;
  for (const d of [-1, 1]) {
    const a = x + 5 * d + dx;
    R(a - 1, 50, 3, 4, '#211614'); R(a - 1, 50, 1, 1, '#fff3ce');
  }
}
// The high crowns of the three houses. A pair of horns, a rising sun, or points set with pieces of chalk.
function tombKingCrown(B, both, K, P) {
  const { black, ochre, white, blue, red } = P;
  if (K.crown === 'horns') {
    for (let j = 12; j >= 0; j--) {
      const x = 8 + Math.round(10 * Math.sin(j * 0.18)), y = 9 - j, w = 6 - (j >> 2);
      both(x, y, w + 1, 1, black); both(x + 1, y, w - 1, 1, j % 4 ? white : ochre);
    }
    both(9, 7, 5, 5, ochre); both(10, 8, 3, 3, red);
  } else if (K.crown === 'sun') {
    for (let i = -4; i <= 4; i++) for (let j = 9; j < 15; j++) {
      B(Math.round(Math.sin(i * 0.35) * j) - 1, 11 - Math.round(Math.cos(i * 0.35) * j), 2, 2, ochre);
    }
    landBlob(B, 0, 10, 9, 9, black); landBlob(B, 0, 10, 8, 8, ochre); landBlob(B, 0, 10, 5, 5, red);
    B(-1, 4, 2, 5, white);
  } else {
    for (let i = -2; i <= 2; i++) {
      const x = i * 5, y = Math.abs(i) * 2 - 2;
      B(x - 2, y + 3, 4, 9 - y, black); B(x - 1, y, 2, 10 - y, ochre);
      B(x - 2, y + 1, 4, 2, white); B(x - 1, y + 1, 2, 2, blue);
    }
  }
  B(-12, 9, 24, 6, black); B(-11, 10, 22, 3, ochre); B(-10, 10, 20, 1, white);
  for (let x = -8; x <= 8; x += 4) B(x - 1, 11, 2, 2, x ? red : blue);
}
function tombKingFace(B, both, K, P) {
  const { black, ochre, white } = P, beard = P[K.beard], face = P[K.face], curl = mixHex(beard, beard === black ? ochre : black, 0.43);
  B(-13, 12, 26, 23, black); both(10, 15, 4, 21, beard);
  for (let j = 0; j < 4; j++) both(11, 16 + j * 5, 3, 2, curl);
  B(-10, 13, 20, 18, face); B(7, 14, 3, 15, shade(face, 0.78)); B(-10, 22, 20, 2, shade(face, 0.84));
  both(10, 23, 3, 5, ochre); both(10, 27, 4, 3, white);
  tombKingCrown(B, both, K, P);
  B(-9, 15, 18, 8, face);
  both(1, 16, 9, 7, black); both(6, 15, 4, 1, black);
  for (const dx of [-5, 5]) {
    B(dx - 4, 19, 9, 2, white); B(dx - 3, 18, 7, 4, '#fff0cf');
  }
  B(0, 17, 1, 9, black); B(-2, 25, 5, 1, black); B(-1, 20, 1, 5, white);
  if (K.robe === 'ochre') {
    for (let i = 0; i < 3; i++) both(3 + i * 2, 23 + i, 1, 3, P.red);
    both(10, 18, 3, 2, ochre); both(10, 28, 4, 4, P.blue);
  } else if (K.holds === 'shield') {
    both(4, 23, 4, 2, P.red); both(5, 25, 2, 2, P.red);
  } else both(2, 24, 4, 1, P.red);
  const n = K.holds === 'sword' ? 10 : K.holds === 'shield' ? 14 : 18;
  for (let j = 0; j < n; j++) {
    const w = 10 - Math.floor(j * 8 / n);
    B(-w, 28 + j, w * 2, 2, black); B(1 - w, 28 + j, 2 * w - 2, 1, j % 4 === 3 ? curl : beard);
  }
  B(-4, 28, 8, 3, black); B(-3, 29, 6, 1, face); B(-2, 33, 4, 2, curl);
  if (n > 10) B(-2, 26 + n, 4, 2, ochre);
}
// The same three patterns as the grave stones outside, worked into the wide skirts of their coats.
function tombKingCoat(B, both, K, P, i) {
  const robe = P[K.robe], trim = P[K.trim], { black, ochre, white } = P;
  const fold = shade(robe, 0.66), raised = mixHex(robe, white, 0.22);
  both(5, 99, 7, 10, black); both(6, 104, 5, 3, ochre); both(5, 108, 12, 3, black);
  for (let j = 0; j < 7; j++) {
    const w = 14 + j;
    B(-w, 53 + 7 * j, w * 2, 8, black); B(2 - w, 53 + 7 * j, w * 2 - 4, 7, robe);
    both(w - 5, 53 + 7 * j, 3, 7, fold); both(4 + j, 53 + j * 7, 2, 7, raised);
  }
  B(-16, 66, 32, 5, black); B(-15, 67, 30, 2, trim); B(-3, 65, 6, 6, ochre); B(-2, 66, 4, 3, P.red);
  both(11, 74, 3, 3, trim); both(13, 90, 3, 3, trim);
  if (i === 3) {
    roomCarve(B, 'sun', 0, 83, 6, trim);
  } else if (i % 3 === 0) {
    for (const dx of [-8, 8]) roomCarve(B, 'spiral', dx, 84, 6, trim);
  } else if (i % 3 === 1) {
    roomCarve(B, 'lozenge', -10, 84, 3, trim); both(9, 83, 2, 3, ochre);
    if (i === 4) both(7, 76, 6, 1, trim);
  } else {
    roomCarve(B, 'saw', -15, 78, 5, trim);
    if (i === 2) roomCarve(B, 'saw', -15, 85, 5, trim);
    else roomCarve(B, 'lozenge', -10, 89, 3, trim);
  }
  B(-18, 95, 36, 2, trim); B(-18, 101, 36, 1, trim);
  for (let j = -16; j <= 16; j += 4) B(j - 1, 98, 2, 2, ochre);
  // The cloak is pinned with a pair of brooches, over a gold ring at the neck.
  for (let j = 0; j < 5; j++) {
    const w = 13 + 2 * j;
    B(-w, 32 + 2 * j, w * 2, 3, black); B(1 - w, 33 + 2 * j, 2 * w - 2, 2, raised);
  }
  B(-21, 42, 42, 19, black); B(-19, 42, 38, 18, robe); both(16, 42, 3, 18, fold); both(13, 44, 2, 12, raised);
  for (let j = 0; j < 7; j++) {
    both(j * 2, 47 - j, 2, 2, ochre); both(j * 2, 51 - j, 2, 2, trim);
  }
  both(13, 38, 6, 6, black); both(14, 39, 4, 4, ochre); both(15, 39, 2, 2, white);
}
// The sword is point down. Those who bear spears have their shields on one arm or hung about the neck.
function tombKingArms(B, both, K, P) {
  const { black, ochre, white } = P, robe = P[K.robe], trim = P[K.trim], face = P[K.face];
  if (K.holds === 'sword') {
    for (let j = 0; j < 7; j++) {
      both(11 - j, 57 - j, 8, 7, black); both(11 - j, 58 - j, 7, 4, robe);
    }
    both(7, 50, 3, 7, trim); both(0, 48, 7, 8, black); both(1, 49, 5, 6, face);
    both(2, 51, 4, 1, shade(face, 0.67)); both(2, 53, 4, 1, shade(face, 0.67));
    B(-2, 41, 4, 16, black); B(-1, 45, 2, 11, ochre);
    landBlob(B, 0, 44, 4, 4, black); landBlob(B, 0, 44, 3, 3, ochre); B(-1, 42, 2, 2, white);
    B(-4, 58, 8, 32, black); B(-3, 59, 6, 30, shade(white, 0.7)); B(-3, 59, 3, 30, white);
    for (let j = 0; j < 4; j++) {
      B(j - 4, 89 + j * 2, 8 - j * 2, 2, black);
      if (j < 3) B(j - 3, 89 + j * 2, 6 - j * 2, 2, white);
    }
    B(-10, 55, 20, 5, black); B(-9, 56, 18, 2, ochre); both(8, 55, 2, 2, white);
    return;
  }
  const large = K.holds === 'shield', dx = large ? -23 : 23;
  B(dx - 2, 21, 4, 90, black); B(dx - 1, 22, 1, 87, ochre);
  for (let j = 0; j < 9; j++) {
    const w = 1 + Math.min(j >> 1, 8 - j);
    B(dx - w, 6 + j * 2, w * 2, 2, black);
    if (w > 1) { B(dx - w + 1, 6 + j * 2, w - 1, 2, white); B(dx, 6 + j * 2, w - 1, 2, shade(white, 0.62)); }
  }
  B(dx - 3, 24, 6, 2, P.red); B(dx - 2, 26, 4, 2, ochre);
  B(dx - 4, 52, 8, 9, black); B(dx - 3, 53, 6, 7, face);
  for (const y of [55, 57]) B(dx - 2, y, 5, 1, shade(face, 0.62));
  const x = large ? 2 : -13, y = large ? 63 : 60, r = large ? 16 : 10;
  landBlob(B, x, y, r, r, black); landBlob(B, x, y, r - 1, r - 1, ochre);
  landBlob(B, x, y, r - 3, r - 3, robe);
  for (let j = 0; j < 8; j++) {
    const a = Math.PI * j / 4;
    for (let k = 4; k <= r - 4; k++) B(x - 1 + Math.round(k * Math.cos(a)), y - 1 + Math.round(k * Math.sin(a)), 2, 2, trim);
    B(x - 1 + Math.round((r - 2) * Math.cos(a)), y - 1 + Math.round((r - 2) * Math.sin(a)), 2, 2, white);
  }
  landBlob(B, x, y, 5, 5, black); landBlob(B, x, y, 4, 4, ochre); B(x - 2, y - 2, 3, 2, white);
}
function roomKing(R, x, K, stone, i) {
  const P = {};
  for (const k in TOMB_PAINT) P[k] = mixHex(TOMB_PAINT[k], stone, 0.09);
  const B = (dx, dy, w, h, c) => R(x + dx, 32 + dy, w, h, c);
  const both = (u, v, w, h, c) => { B(u, v, w, h, c); B(-u - w, v, w, h, c); };
  tombKingCoat(B, both, K, P, i);
  tombKingFace(B, both, K, P);
  tombKingArms(B, both, K, P);
  // Flakes of the old paint have fallen away, most of them low down where the damp comes in.
  for (let j = 0; j < 51; j++) {
    const u = Math.floor(wildHash(i, j, 1143) * 40) - 20, v = 32 + Math.floor(Math.sqrt(wildHash(j, i, 1144)) * 75);
    B(u, v, 1 + j % 3, 1, stone);
    if (j % 6 === 0) B(u - 1, v + 1, 2, 1, TOMB_STONE[3]);
  }
}
// On the stones over the kings their boats take the setting sun west. Oars and prows are picked out in red.
function tombKingBoat(R, x, y, size) {
  const { red, ochre, black, white } = TOMB_PAINT;
  landBlob(R, x, y - size * 3, 5 * size, 5 * size, red);
  landBlob(R, x, y - size * 3, 3 * size, 3 * size, ochre);
  for (let k = -18; k <= 18; k++) {
    const dy = Math.floor((k / 8) ** 2), u = x + k * size, v = y - dy * size;
    R(u, v, size, 4 * size, black); R(u, v, size, size, ochre); R(u, v + 2 * size, size, size, red);
    if (k % 4 === 0) {
      R(u, v - 2 * size, size, 2 * size, white);
      for (let j = 0; j < 4; j++) R(u - j * size, v + (2 + j) * size, size, size, ochre);
    }
  }
  for (const d of [-1, 1]) {
    R(x + d * 18 * size, y - 8 * size, size, 6 * size, red);
    R(x + (d * 17 - 1) * size, y - 8 * size, 3 * size, size, ochre);
  }
}
// Beside the inner door, a jar with handles below a pair of wheeling spirals.
function tombKingJar(R, x) {
  const { red, ochre, black, white } = TOMB_PAINT;
  for (const d of [-1, 1]) {
    roomCarve(R, 'spiral', x + d * 6, 60, 6, red, ochre);
    R(x + d * 6, 66, 1, 12, ochre); R(x + d * 6 - 1, 77, 3, 3, red);
    landBlob(R, x + d * 8, 99, 6, 9, black); landBlob(R, x + d * 8, 99, 4, 7, TOMB_STONE[2]);
  }
  R(x - 6, 89, 12, 14, black); R(x - 8, 87, 16, 4, red); R(x - 7, 88, 14, 1, ochre);
  R(x - 5, 92, 10, 8, red); R(x - 3, 125, 6, 9, black); R(x - 6, 133, 12, 3, red);
  landBlob(R, x, 113, 10, 18, black); landBlob(R, x, 112, 9, 16, red);
  R(x - 9, 106, 18, 12, black); R(x - 9, 106, 18, 2, ochre); R(x - 9, 116, 18, 2, ochre);
  roomCarve(R, 'lozenge', x, 112, 1, white);
}
function tombKingWall(R, D, torches) {
  const S = TOMB_STONE, P = TOMB_PAINT;
  R(0, 0, 590, 152, '#100d0c');
  TOMB_KINGS.forEach((K, i) => {
    const x = tombKingX(i), c = i % 2 ? S[1] : S[2];
    roomUpright(R, x - 30, 60, 126, i % 3 - 1, i, c, 1141, 152);
    R(x - 25, 30, 50, 114, 'rgba(40,18,12,.18)');
    for (const d of [-1, 1]) {
      R(x + d * 24, 32, 1, 108, '#773a27'); R(x + d * 23, 36, 1, 100, '#ae7241');
      roomCarve(R, 'lozenge', x + d * 18, 58, 1, P.ochre);
    }
    roomKing(R, x, K, c, i);
    R(x - 26, 144, 52, 4, '#542c21'); R(x - 25, 145, 50, 1, '#b68442');
  });
  for (const x of [450, 566]) {
    roomUpright(R, x - 21, 42, 125, 0, 8, S[2], 1141, 152);
    if (x < 508) tombKingJar(R, x);
    else for (const y of [52, 102, 125]) roomCarve(R, 'rings', x, y, 0, P.ochre);
  }
  R(472, 27, 73, 49, S[2]); R(474, 30, 68, 38, '#392d27');
  R(475, 31, 66, 1, P.red); R(475, 65, 66, 1, P.red);
  tombKingBoat(R, 508, 51, 2);
  roomTombGate(R, D, 2, 'inner');
  roomCourse(R, 0, 590, 3, 24, 0, 1142);
  R(0, 5, 590, 1, '#815139'); R(0, 23, 590, 2, '#241711');
  for (let x = 25; x < 590; x += 62) {
    if ((x - 25) % 124 === 62) {
      // Between the boats a pair of birds fly up towards the sun.
      for (const d of [-1, 1]) {
        for (let j = 0; j < 7; j++) {
          const a = x + d * (4 + j * 2), y = 17 - j;
          R(a, y, 3, 2, P.ochre); R(a, y + 3, 2, 6 - Math.min(5, j), P.red);
        }
        R(x + d * 4, 13, 2, 5, P.ochre); R(x + d * 3, 12, 3, 2, P.white);
      }
    } else tombKingBoat(R, x, 15, 1);
    roomCarve(R, 'lozenge', x + 31, 14, 1, '#95602d');
  }
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(wildHash(i, 1, 1145) * 590), y = 6 + Math.floor(wildHash(i, 2, 1145) * 15);
    R(x, y, 1 + i % 4, 1, S[3]);
  }
  for (let x = 0; x < 590; x += 4) {
    const d = Math.min(...torches.map(tx => Math.abs(x - tx)));
    if (d > 36) R(x, 0, 4, 150, 'rgba(8,6,5,' + Math.min(0.36, (d - 36) / 260).toFixed(2) + ')');
    R(x, 146 + Math.floor(wildHash(x, 1, 1145) * 4), 4, 6, 'rgba(14,10,8,.4)');
  }
  // Bundles of pitchwood sit in bronze cups on the joints. The smoke has blackened the stone.
  for (const tx of torches) {
    for (let k = 0; k < 44; k++) R(tx - 3 + Math.round(Math.sin(k * 0.4) * 1.5), 86 - k, 8 - Math.round(k / 7), 1, 'rgba(8,6,5,' + (0.55 * (1 - k / 44)).toFixed(2) + ')');
    R(tx - 1, 95, 4, 55, '#291910'); R(tx, 95, 1, 55, '#a97a49'); R(tx - 4, 147, 10, 3, S[4]);
    R(tx - 2, 87, 6, 11, '#3a2419'); R(tx - 4, 90, 10, 4, '#5c3420'); R(tx - 4, 90, 10, 1, '#ffbd58');
    for (const y of [94, 98, 134, 145]) { R(tx - 2, y, 6, 3, '#58351b'); R(tx - 2, y, 5, 1, '#db9843'); }
  }
}
// The two stones nearest us stand in silhouette. The kings on the far side watch the party go past.
const TOMB_TORCHES = [114, 303, 564];
const tombGutter = (T, i) => Math.max(0, Math.sin(T * 3.1 + i * 2) * Math.sin(T * 1.3 + i * 5));
roomAdd('room_tomb_4', 'tomb', { indoor: true, doors: [[120, 150, 30], [300, 150, 30], [508, 150, 66]], stand: [404, 174], fire: [250, 176], find: [300, 164] }, (E, Q) => {
  const { R, T } = E, me = landOn()?.party?.me, torches = TOMB_TORCHES;
  landKept(E, 'tombkings', 0, 152, R => tombKingWall(R, Q.D, torches));
  for (let i = 0; i < TOMB_KINGS.length; i++) tombKingEyes(R, tombKingX(i), me);
  torches.forEach((tx, i) => {
    const g = tombGutter(T, i);
    E.flame(tx + 1, 90, 5 + Math.round(g * 6)); E.fire(tx + 1, 86, 30 + g * 10);
  });
  E.floor(150, '#5f574b', '#473f35', 'flags');
  E.bare(() => {
    for (let j = 0; j < 52; j++) {
      const x = Math.floor(590 * wildHash(j, 1, 1147)), y = 151 + Math.floor(wildHash(j, 2, 1147) * 38);
      R(x, y, 2 + j % 6, 1, j % 4 ? 'rgba(20,14,10,.23)' : 'rgba(248,201,133,.16)');
    }
    for (const tx of torches) for (let j = 0; j < 7; j++) {
      const spread = Math.floor(18 * wildHash(j, tx, 1148));
      R(tx - spread, 152 + j * 2, 3 + spread, 1, 'rgba(247,174,90,.12)');
    }
  });
  Q.ways();
  for (const [nx, rim] of [[-22, 1], [568, -1]]) Q.people.push([189, () => {
    for (let y = 0; y < 189; y += 7) {
      const j = Math.round(roomWave(nx, y, 1, 24, 1146) * 6 + (189 - y) / 50);
      const cut = j + Math.round(Math.min(1, (182 - y) / 60) * 10), edge = rim > 0 ? nx + 44 - cut : nx + cut;
      R(rim > 0 ? nx : edge, y, 44 - cut, 7, '#16110e');
      R(rim > 0 ? edge - 4 : edge, y, 4, 7, '#2e231a'); R(rim > 0 ? edge - 1 : edge, y, 1, 7, '#4a3828');
    }
  }]);
});
// Her loom and her cloak have the same border. She had worked down to the middle of another row of diamonds.
function tombQueenBand(R, x, y, n) {
  R(x, y, n * 10, 11, '#742f26'); R(x, y, n * 10, 1, '#e4ac58'); R(x, y + 10, n * 10, 1, '#e4ac58');
  roomCarve(R, 'lozenge', x + 5, y + 5, n, '#f2cf8c');
  for (let j = 0; j < n; j++) {
    R(x + 4 + j * 10, y + 4, 3, 3, '#32495a'); R(x + 5 + j * 10, y + 5, 1, 1, '#bad1cf');
  }
}
function tombQueenLoom(R) {
  const dark = '#321e16', oak = '#885130', light = '#c48646', flax = '#e3c897';
  R(66, 48, 92, 102, 'rgba(20,12,8,.42)');
  for (const x of [61, 143]) {
    R(x, 42, 9, 108, dark); R(x + 1, 42, 6, 106, oak); R(x + 1, 42, 2, 104, light);
    for (let i = 0; i < 6; i++) R(x + 3 + i % 2, 55 + i * 15, 1, 8, '#673419');
    R(x - 4, 146, 17, 4, dark); R(x - 3, 146, 15, 2, oak);
    for (let i = 0; i < 10; i++) {
      const a = x + (x < 100 ? 5 + i * 2 : -2 - i * 2);
      R(a, 72 - 2 * i, 6, 4, dark); R(a, 72 - 2 * i, 5, 2, light);
    }
  }
  R(54, 46, 105, 10, dark); R(55, 47, 103, 6, oak); R(55, 47, 103, 2, light);
  for (const x of [62, 144]) {
    for (let j = 0; j < 3; j++) { R(x + j * 3, 45, 2, 12, '#785235'); R(x + j * 3, 46, 1, 8, flax); }
    R(x + 1, 49, 5, 4, dark); R(x + 2, 49, 3, 2, light);
  }
  // Two threads to each clay weight, a few of them broken and hanging free.
  for (let i = 0; i < 14; i++) {
    const x = 74 + i * 5, y = 128 + i % 3 * 3, cut = i === 3 || i === 10;
    for (const dx of [-1, 1]) {
      R(x + dx, 54, 1, cut ? 62 + dx * 3 : y - 55, dx < 0 ? flax : '#aa936c');
      if (cut) R(x + 2 * dx, 116 + dx * 3, 1, 4, flax);
    }
    if (cut) continue;
    R(x - 1, y - 1, 3, 3, '#ae9568'); R(x - 2, y + 1, 5, 7, dark);
    R(x - 2, y + 2, 4, 4, '#a77449'); R(x - 2, y + 2, 1, 4, '#d7b37a'); R(x, y + 2, 1, 1, dark);
  }
  R(72, 52, 70, 41, '#273949'); R(72, 53, 70, 3, '#526b77');
  tombQueenBand(R, 72, 57, 7);
  for (let i = 0; i < 7; i++) {
    const x = 72 + i * 10;
    for (let k = 0; k < 10; k++) {
      const y = 73 + Math.abs(k - 5);
      R(x + k, y, 1, 3, '#d6b76b'); R(x + k, y + 4, 1, 3, '#af4935');
    }
    R(x, 87, 10, 2, '#81979a'); R(x, 90, 10, 1, '#d3b784');
    if (i < 4) {
      R(x, 92, 10, 9, '#773525'); roomCarve(R, 'lozenge', x + 5, 96, 1, '#edcc85');
    }
  }
  for (let j = 0; j < 70; j += 3) R(72 + j, 52, 1, 41, 'rgba(31,15,9,.19)');
  // The shuttle rests in the shed. The loose end of the weft still runs back to the last stitch.
  R(63, 105, 88, 5, dark); R(64, 105, 86, 3, oak); R(64, 105, 86, 1, light);
  R(111, 100, 25, 5, dark); R(108, 102, 31, 2, light); R(117, 101, 12, 3, '#8d3225');
  for (let j = 0; j < 5; j++) R(111 + 2 * j, 94 + 2 * j, 2, 2, '#ce6434');
}
// A spindle, a skein of dyed wool and the wool left in the basket.
function tombQueenBasket(R, x, y) {
  const dark = '#392318';
  R(x - 16, y - 17, 32, 16, dark);
  for (const [dx, h, col] of [[-9, 17, '#d2ba94'], [1, 19, '#f0dcbc'], [9, 16, '#a74432']]) {
    landBlob(R, x + dx, y - h, 7, 6, col);
    for (let j = 0; j < 4; j++) R(x + dx - 3 + j * 2, y - h - 4 + j % 2, 1, 7, shade(col, 0.77));
  }
  for (let j = 0; j < 19; j++) R(x + 8 + Math.floor(j / 4), y - 15 - j, 2, 1, '#ab7741');
  R(x + 6, y - 27, 9, 3, '#523929'); R(x + 7, y - 27, 7, 1, '#cea66c');
  for (let j = 0; j < 5; j++) {
    const a = x - 17 + j, b = y - 15 + j * 3;
    R(a, b, 34 - 2 * j, 3, dark);
    for (let k = a + 1; k < x + 15 - j; k += 4) R(k, b, 3, 2, (j + (k - a - 1) / 4) % 2 ? '#ab7a47' : '#855331');
  }
  R(x - 17, y - 16, 34, 2, '#d4a468');
}
// A pair of handled jars and a smaller one for oil. The light from the lamp falls on their left sides.
function tombQueenVessel(R, x, y, h, clay, band) {
  const dark = '#2c1b14', shadeSide = shade(clay, 0.58), light = shade(clay, 1.35);
  const w = Math.round(h / 4), top = y - h, neck = Math.floor(w / 2);
  landBlob(R, x + 4, y - Math.round(h * 0.4), w + 1, Math.round(h * 0.39), 'rgba(16,10,7,.3)');
  for (const d of [-1, 1]) {
    for (let i = 0; i <= w; i++) {
      const dx = neck + Math.round(Math.sin(Math.PI * i / w) * (w - neck + 2));
      R(x + dx * d - 2, top + 3 + i, 4, 3, dark); R(x + dx * d - 1, top + 3 + i, 2, 2, clay);
    }
  }
  for (let j = 0; j < h - 3; j++) {
    const t = j / h, a = t < 0.2 ? neck : Math.max(3, Math.round(w * Math.sin((t + 0.05) * Math.PI)));
    const k = Math.round(a * 0.42), v = top + j;
    R(x - a - 1, v, a * 2 + 2, 1, dark); R(x - a, v, a * 2, 1, clay);
    R(x + a - k, v, k, 1, shadeSide); R(x - a + 1, v, Math.max(1, k - 1), 1, light);
  }
  R(x - neck - 2, top - 1, 2 * neck + 4, 4, dark); R(x - neck - 1, top, 2 * neck + 2, 1, light);
  R(x - 5, y - 4, 10, 4, dark); R(x - 4, y - 3, 8, 1, light);
  const mid = top + Math.round(h * 0.47);
  R(x - w, mid - 5, w * 2, 10, band);
  for (const dy of [-5, 4]) R(x - w, mid + dy, w * 2, 1, '#d4a362');
  if (w > 8) {
    roomCarve(R, 'lozenge', x - 5, mid, 2, '#e2ba85');
    R(x - 6, mid - 1, 2, 2, clay); R(x + 4, mid - 1, 2, 2, clay);
  } else roomCarve(R, 'lozenge', x, mid, 1, '#e2ba85');
}
// A hand mirror propped up on its handle. The green runs in from the edge of the bronze.
function tombQueenMirror(R, x, y) {
  const dark = '#29211b', bronze = '#b6894c', gold = '#e8c37d';
  R(x - 3, y + 10, 6, 19, dark); R(x - 2, y + 10, 4, 18, bronze); R(x - 1, y + 12, 1, 15, gold);
  for (const j of [16, 21, 26]) { R(x - 4, y + j, 8, 3, dark); R(x - 3, y + j, 6, 1, gold); }
  landBlob(R, x + 3, y + 2, 17, 17, 'rgba(10,7,4,.36)');
  for (const [r, c] of [[17, dark], [16, bronze], [14, '#60452b'], [13, '#447263'], [11, '#719283']]) landBlob(R, x, y, r, r, c);
  for (let j = 0; j < 20; j++) {
    const a = j * Math.PI / 10, dx = Math.round(15 * Math.cos(a)), dy = Math.round(15 * Math.sin(a));
    R(x + dx - 1, y + dy - 1, 2, 2, j % 2 ? '#785030' : gold);
  }
  for (let j = -9; j <= 9; j++) {
    const a = Math.round(Math.sqrt(100 - j * j));
    R(x - a, y + j, 2 * a, 1, mixHex('#d3d1aa', '#567d79', (j + 9) / 18));
  }
  R(x - 4, y + 6, 6, 1, '#8da18d'); R(x + 5, y - 7, 2, 1, '#669083');
}
// A streak of light crosses the polished part of the mirror as the school passes it.
function tombQueenSheen(R, x, y, me) {
  const offset = me ? Math.round(clamp((me.x - x) / 38, -6, 6)) : 0;
  for (let j = -9; j <= 9; j++) {
    const half = Math.floor(Math.sqrt(100 - j * j)), u = offset - Math.round(j * 0.6);
    const left = Math.max(-half, u - 2), right = Math.min(half, u + 2);
    if (right > left) R(x + left, y + j, right - left, 1, 'rgba(250,241,193,.45)');
    if (Math.abs(u + 4) < half) R(x + u + 4, y + j, 1, 1, '#dcdcb4');
  }
}
// A bed of stone with a second piece of the loom's work laid across its foot.
function tombQueenBier(R, taken) {
  const S = TOMB_STONE, dark = '#211914', gold = '#f6ce69', amber = '#c96b26', bone = '#e6dcc4';
  R(205, 130, 131, 20, 'rgba(13,9,7,.57)');
  for (const x of [210, 308]) {
    R(x, 134, 20, 16, S[4]); R(x + 1, 134, 15, 16, S[2]); R(x + 1, 134, 3, 16, S[0]);
    R(x - 2, 146, 23, 4, S[3]); R(x - 2, 146, 20, 1, S[0]);
    roomCarve(R, 'lozenge', x + 10, 141, 1, S[4]);
  }
  R(202, 127, 134, 11, dark); R(203, 128, 131, 8, S[2]); R(203, 128, 131, 2, '#b7a485');
  R(205, 135, 127, 1, S[3]); R(208, 123, 25, 5, '#723530'); R(211, 121, 19, 3, '#b56946');
  // The folds fall from the shoulder and come down over the edge of the stone.
  for (let j = 0; j < 97; j++) {
    const x = 227 + j, y = 112 + Math.round(j * 0.095 + Math.sin(0.15 * j) * 1.5) + (j < 8 ? 8 - j : 0);
    const hem = 130 + Math.round(Math.sin(j * 0.24) * 1.5);
    R(x, y - 1, 1, hem - y + 4, dark); R(x, y, 1, hem - y, '#334b63'); R(x, y, 1, 2, '#7994a0');
    if (j % 8 < 3) R(x, y + 3, 1, hem - y - 3, '#27374e');
    R(x, hem - 3, 1, 3, '#943e33'); R(x, hem - 1, 1, 1, '#d8a350');
    if (j % 4 === 0) R(x, hem + 1, 2, 4, '#46627c');
  }
  R(269, 116, 34, 26, '#253447'); R(271, 116, 30, 25, '#466582');
  tombQueenBand(R, 271, 129, 3);
  for (let j = 0; j < 10; j++) R(271 + j * 3, 140, 1, 4 + j % 3, j % 2 ? '#ab824a' : '#b5a992');
  // The small gold plates went out with the find. The threads they hung by are still in the cloak.
  for (let j = 0; j < 11; j++) {
    const x = 236 + j * 8, y = 121 + (j >> 2);
    if (taken) { R(x, y, 3, 2, '#202636'); R(x + 1, y + 1, 1, 2, '#b89b71'); continue; }
    R(x - 1, y - 1, 5, 5, '#714524'); R(x, y, 3, 3, gold); R(x + 1, y + 1, 1, 1, amber);
  }
  // A braid still hangs down over the bench. The gold leaves of the band rest on the bone.
  landBlob(R, 218, 118, 11, 10, '#402619');
  for (let j = 0; j < 10; j++) {
    const x = 206 + j % 2 * 2, y = 116 + j * 3;
    R(x, y, 6, 4, '#45271a'); R(x + 1, y, 4, 3, '#98552d'); R(x + 1, y, 2, 2, '#cf8c48');
  }
  R(207, 141, 6, 2, gold);
  landBlob(R, 220, 116, 8, 8, dark); landBlob(R, 220, 116, 7, 7, bone);
  R(216, 119, 9, 6, '#b29f80'); R(217, 121, 7, 3, bone);
  R(215, 115, 4, 3, dark); R(222, 115, 4, 3, dark); R(220, 118, 1, 2, dark);
  for (let k = 0; k < 3; k++) R(218 + k * 2, 122, 1, 2, '#947b5b');
  R(211, 110, 18, 4, '#8c5022'); R(211, 110, 18, 2, gold); R(218, 110, 4, 3, '#cf522a');
  for (let k = -2; k <= 2; k++) {
    const x = 219 + k * 4, y = 102 + Math.abs(k) * 2;
    R(x, y, 2, 8 - Math.abs(k) * 2, '#cb8d37'); R(x - 1, y + 1, 4, 2, gold); R(x, y, 1, 2, '#fff4b8');
  }
  for (let k = 0; k < 11; k++) {
    const x = 227 + k, y = 115 + Math.round(Math.sin(k * 0.31) * 9);
    R(x, y, 2, 2, gold); R(x + 1, y + 2, 1, 1, amber);
  }
  for (let j = 0; j < 9; j++) {
    const y = 113 + Math.round(Math.sin(j * 0.4) * 3);
    R(240 + 4 * j, y, 4, 1, '#89441b'); R(240 + 4 * j, y - 1, 3, 3, amber); R(240 + 4 * j, y - 1, 2, 1, gold);
  }
  // The bronze lamp at her head is the only light in the chamber.
  R(182, 143, 19, 7, S[3]); R(182, 143, 18, 2, S[0]); R(182, 145, 3, 5, S[1]);
  landBlob(R, 190, 140, 8, 4, '#7a4723'); R(181, 138, 18, 2, '#db913e');
  R(181, 136, 4, 2, '#b6752b'); R(195, 136, 2, 3, dark); R(186, 140, 8, 1, gold);
}
// The wreaths have dried on their cords. A few faded flowers still cling to the twigs.
function tombQueenWreath(R, x, y, r) {
  R(x - 1, y - r - 10, 2, 11, '#422b1d'); R(x - 2, y - r - 10, 4, 2, '#af8852');
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16, u = x + Math.round(Math.cos(a) * r), v = y + Math.round(Math.sin(a) * r);
    R(u - 2, v - 1, 5, 5, '#3a291b'); R(u - 1, v - 2, 3, 4, i % 2 ? '#7f6635' : '#867343');
    R(u, v - 2, 2, 2, i % 3 ? '#baa367' : '#99783e');
    if (i % 4 === 1) { R(u - 2, v - 1, 4, 3, '#b6654a'); R(u - 1, v, 2, 1, '#efb976'); }
  }
  for (const d of [-1, 1]) for (let i = 0; i < 5; i++) R(x + d * (i + 1), y + r + i * 2, 2, 3, i % 2 ? '#993d2c' : '#b05833');
}
// The slabs of the roof reach in a little further with each course. There is a strip of painted cloth above her.
function tombQueenWall(R, taken) {
  const S = TOMB_STONE, P = TOMB_PAINT;
  R(0, 0, 590, 152, '#110e0c');
  for (let i = 0; i < 9; i++) roomUpright(R, i * 66 - 8 + Math.round((wildHash(i, 1, 1151) - 0.5) * 6), 60 + Math.round(wildHash(i, 2, 1151) * 6), 90 + Math.round(wildHash(i, 3, 1151) * 10), (4 - i) * 2, i, i % 2 ? S[1] : S[2], 1151, 152);
  for (let x = 0; x < 590; x += 5) R(x, 140 + Math.floor(wildHash(x, 1, 1152) * 4), 5, 12, 'rgba(14,10,8,.3)');
  for (let r = 0; r < 6; r++) {
    const left = r * 48, y = 51 - r * 10;
    roomCourse(R, left, 590 - left, y, 11, r, 1153);
    for (let j = 0; j < 21; j++) {
      const x = left + Math.floor((580 - 2 * left) * wildHash(j, r, 1155));
      R(x, y + 3 + (j % 4), 2 + j % 7, 1, j % 3 ? S[4] : S[2]);
    }
    R(left, y + 11, 590 - 2 * left, 3, 'rgba(21,14,10,.35)');
    for (let dx = 8; dx < 48; dx += 8) {
      const edge = left + dx, top = y - 2 - Math.floor(wildHash(dx, r, 1156) * 4);
      R(edge, top, 8, y - top, '#29231f'); R(590 - edge - 8, top, 8, y - top, '#29231f');
      R(edge, top, 6, 1, '#392f27'); R(590 - edge - 8, top, 6, 1, '#392f27');
    }
  }
  for (const x of [29, 179, 366, 479, 554]) roomCarve(R, 'sun', x, 85, 8, P.ochre);
  for (const x of [21, 165, 393, 548]) roomCarve(R, 'lozenge', x, 106, 3, P.white);
  for (const x of [196, 345, 407, 470]) roomCarve(R, 'spiral', x, 74, 9, P.red, '#c1734d');
  // The central hanging carries a golden wheel surrounded by the small stars of the night.
  R(211, 34, 119, 62, '#291e19'); R(213, 35, 114, 59, '#364556');
  for (let i = 0; i < 14; i++) {
    const x = 214 + i * 8;
    R(x, 36, 3, 58, '#283746'); R(x, 94, 2, 5 + i % 3, '#ac8246');
    if (i % 2) R(x + 4, 95, 1, 3, P.white);
  }
  R(205, 31, 131, 5, '#4a2919'); R(206, 31, 129, 1, '#bc8748');
  for (let x = 215; x < 330; x += 12) { R(x, 30, 4, 9, '#763326'); R(x, 30, 1, 8, '#d59446'); }
  tombQueenBand(R, 215, 39, 11);
  for (let i = 0; i < 5; i++) for (const d of [-1, 1]) {
    const u = 270 + d * (24 + i * 6), v = 54 + i * 11 % 29;
    R(u - 2, v, 5, 1, P.ochre); R(u, v - 2, 1, 5, P.white);
  }
  roomCarve(R, 'sun', 270, 70, 12, '#edb854'); roomCarve(R, 'rings', 270, 70, 0, '#edb854');
  R(216, 90, 108, 1, P.ochre);
  for (const [x, y, r] of [[209, 84, 10], [331, 84, 10], [439, 86, 12]]) tombQueenWreath(R, x, y, r);
  for (const [x, y] of [[4, 61], [155, 61], [488, 62]]) roomWeb(R, x, y, 26, 19);
  tombQueenLoom(R); tombQueenBasket(R, 34, 150); tombQueenBier(R, taken);
  tombQueenMirror(R, 355, 121);
  tombQueenVessel(R, 405, 150, 46, '#b86439', '#39272a');
  tombQueenVessel(R, 433, 150, 33, '#935337', '#334454');
  tombQueenVessel(R, 458, 150, 25, '#c88949', '#783225');
  roomJar(R, 165, 150, -1, 1, '#975c38'); roomJar(R, 558, 150, 1, 1, '#b4774b');
  R(552, 133, 12, 2, '#e0a871'); R(553, 137, 10, 1, '#e0a871');
  for (let x = 0; x < 590; x += 4) {
    const d = Math.abs(x - 196);
    if (d > 70) R(x, 0, 4, 152, 'rgba(8,6,5,' + Math.min(0.45, (d - 70) / 500).toFixed(2) + ')');
  }
}
// The side chamber, where the king's wife lies. The way into the hall is the narrow gap past the jars.
roomAdd('room_tomb_5', 'tomb', { indoor: true, doors: [[96, 150, 30], [300, 150, 30], [516, 150, 60]], stand: [420, 176], fire: [150, 178], find: [372, 164] }, (E, Q) => {
  const { R, T } = E;
  const taken = Q.V.kind === 'barrow' && Q.V.node === 'quiet';
  landKept(E, 'tombwife|' + taken, 0, 152, R => tombQueenWall(R, taken));
  E.lamp(196, 137, 150);
  tombQueenSheen(R, 355, 121, landOn()?.party?.me);
  roomGlint(R, T, [[219, 103], [232, 124], [256, 116], [345, 110]]);
  if (!taken) roomGlint(R, T + 0.7, [[237, 122], [285, 123], [269, 123]]);
  E.floor(150, '#5f574b', '#473f35', 'flags');
  Q.ways();
  E.bare(() => {
    for (const [x, y] of [[89, 155], [124, 160]]) {
      R(x - 1, y + 3, 9, 2, 'rgba(0,0,0,.3)'); R(x, y, 7, 4, '#744a30');
      R(x, y, 6, 1, '#d3a273'); R(x + 1, y + 1, 1, 1, '#392318');
    }
    for (let q = 0; q < 28; q++) {
      const x = [209, 331, 439][q % 3] + Math.floor(wildHash(q, 1, 1154) * 42) - 21, y = 152 + Math.floor(wildHash(q, 2, 1154) * 9);
      R(x, y + 1, 3, 1, '#3c3024'); R(x, y, 2, 1, q % 3 ? '#96814b' : '#be7855');
    }
  });
});
// The shields of the hall, each of two colours and painted its own way (roomShield).
const TOMB_SHIELDS = [['#8a3024', '#d8d0bc', 0], ['#3f5a70', '#c8963c', 1], ['#1c1612', '#a4472e', 2], ['#d8d0bc', '#a4472e', 3], ['#4a6452', '#d8d0bc', 1], ['#a4472e', '#1c1612', 0], ['#c8963c', '#3f5a70', 3], ['#3f5a70', '#d8d0bc', 2]];
// A shield hung on the wall by its strap: r from its middle to its rim, quartered (0), ringed (1), with a spiral on
// it (2) or with rays (3), its boss of gold and gold nails round its rim.
function roomShield(R, cx, cy, r, a, b, kind, faceOnly) {
  const gold = '#e8c040', goldD = '#b98a34';
  if (!faceOnly) {
    R(cx - 1, cy - r - 8, 2, 3, '#2a2018'); for (let k = 0; k < 7; k++) { R(cx - 1 - k, cy - r - 6 + k, 1, 1, '#4a3422'); R(cx + k, cy - r - 6 + k, 1, 1, '#4a3422'); }
  }
  landBlob(R, cx + 2, cy + 2, r, r, 'rgba(0,0,0,.4)'); landBlob(R, cx, cy, r, r, '#2a2018'); landBlob(R, cx, cy, r - 1, r - 1, a);
  if (kind === 0) for (let dy = 1; dy < r - 1; dy++) { const g = Math.round(Math.sqrt((r - 2) * (r - 2) - dy * dy)); R(cx, cy - dy, g, 1, b); R(cx - g, cy + dy - 1, g, 1, b); }
  else if (kind === 1) { landBlob(R, cx, cy, r - 5, r - 5, b); landBlob(R, cx, cy, r - 8, r - 8, a); }
  else if (kind === 2) roomCarve(R, 'spiral', cx - 1, cy - 1, 12, b);
  else for (let an = 0; an < 6.3; an += 0.524) for (let k = 6; k < r - 2; k++) R(Math.round(cx + Math.cos(an) * k), Math.round(cy + Math.sin(an) * k), 2, 2, b);
  landBlob(R, cx - Math.round(r * 0.3), cy - Math.round(r * 0.34), Math.round(r * 0.5), Math.round(r * 0.4), 'rgba(255,240,200,.1)');
  if (faceOnly) return;      // the hall hangs each one by its own straps and fits its own rim and boss
  for (let an = 0.26; an < 6.3; an += 0.524) R(Math.round(cx + Math.cos(an) * (r - 2)), Math.round(cy + Math.sin(an) * (r - 2)), 1, 1, gold);
  landBlob(R, cx, cy, 5, 5, goldD); landBlob(R, cx - 1, cy - 1, 3, 3, gold); R(cx - 2, cy - 3, 2, 1, '#fff4c0');
}
// Eight shields hang between the roof and the lamps. The two rows leave the high stone of the door clear.
const TOMB_HANG = [26, 89, 155, 220, 372, 437, 503, 566];
const TOMB_LAMPS = [56, 150, 244, 348, 442, 536];
// The thin gold is beaten out over a dome. If it has been cut away the grip shows through the hole,
// with the heads torn off the four nails and a little raw wood on the cut.
function tombHallBoss(R, x, y, stripped) {
  const dark = '#27180f', gold = '#e6a333', gleam = '#fff3ae';
  const disc = (dx, dy, r, c) => landBlob(R, x + dx, y + dy, r, r, c);
  disc(1, 2, 11, 'rgba(10,6,3,.44)'); disc(0, 0, 11, dark);
  if (stripped) {
    disc(0, 0, 10, '#795238'); disc(0, 0, 8, '#b18250');
    for (let i = -2; i <= 2; i++) R(x + i * 3, y - 6, 1, 13, '#634022');
    disc(0, 0, 7, '#392618'); disc(0, 1, 6, '#120e0b');
    R(x - 6, y, 12, 2, '#4b3627'); R(x - 6, y, 12, 1, '#95633c');
    R(x - 8, y - 5, 3, 1, '#d4a66a'); R(x + 3, y + 6, 4, 1, '#d4a66a');
    R(x + 6, y + 7, 4, 2, '#52311d'); R(x + 9, y + 9, 3, 1, '#bea074');
  } else {
    disc(0, 0, 10, '#94551b'); disc(0, -1, 9, gold); disc(0, 0, 8, '#553011');
    disc(0, 0, 7, '#ac5816'); disc(-1, -1, 6, '#ea9922'); disc(-2, -2, 5, '#ffc64b');
    disc(-3, -3, 3, '#ffe385'); R(x - 4, y - 5, 4, 2, gleam);
    R(x - 2, y + 5, 5, 1, '#ffbc40'); R(x + 4, y + 3, 1, 2, gold);
    R(x - 4, y - 9, 8, 1, '#ffe482'); R(x - 3, y + 9, 6, 1, '#ce8022');
  }
  for (const [dx, dy] of [[-9, 0], [9, 0], [0, -9], [0, 9]]) {
    R(x + dx - 1, y + dy - 1, 3, 3, dark);
    R(x + dx - 1, y + dy - 1, 2, 2, stripped ? '#433329' : gleam);
  }
}
// The rims are bound with hide and studded with bronze. Light catches the upper edge of each nail.
function tombHallShield(R, x, i, stripped) {
  const y = 68, r = 23, [a, b, kind] = TOMB_SHIELDS[i];
  const edge = (dx, dy, w, h, c) => R(x + dx, y + dy, w, h, c);
  R(x - 3, 32, 6, 7, '#30221a'); R(x - 2, 32, 4, 2, '#bb8955');
  for (let j = 0; j < 12; j++) for (const d of [-1, 1]) {
    R(x + j * d - 1, 37 + j, 3, 2, '#362319'); R(x + j * d, 37 + j, 1, 2, '#ae7042');
  }
  landBlob(R, x + 2, y + 3, r + 2, r + 2, 'rgba(15,10,8,.5)');
  roomShield(R, x, y, r, a, b, kind, true);
  // A second turn of the spiral, or little ticks between the rays, on the broad faces of the hall.
  if (kind === 2) {
    for (let j = 0; j < 70; j++) {
      const t = j * 0.13, radius = 10 + j / 9;
      edge(Math.round(Math.cos(t) * radius) - 1, Math.round(Math.sin(t) * radius) - 1, 3, 3, b);
    }
  }
  for (let j = 0; j < 16; j++) {
    const t = j * Math.PI / 8, u = Math.cos(t), v = Math.sin(t);
    const at = (radius, c) => edge(Math.round(u * radius) - 1, Math.round(v * radius) - 1, 2, 2, c);
    if (kind < 2 && j % 2) {
      at(13, '#321f17'); at(15, '#e5b363'); at(17, '#321f17');
    }
    if (kind === 3 && j % 4 === 2) at(16, '#ffdc99');
  }
  for (let j = -r; j <= r; j++) {
    const width = n => Math.round(Math.sqrt(Math.max(0, n * n - j * j)));
    const out = width(r), mid = width(r - 1), inner = width(r - 3);
    if (out > inner) {
      edge(-out, j, out - inner, 1, '#392219'); edge(inner, j, out - inner, 1, '#281812');
    }
    if (mid > inner) {
      edge(-mid, j, mid - inner, 1, j < 8 ? '#b57738' : '#835024');
      edge(inner, j, mid - inner, 1, j < -10 ? '#af6f35' : '#603819');
    }
    if (j > 5 && inner > 2) edge(-inner, j, inner * 2, 1, 'rgba(30,12,7,.15)');
  }
  for (let j = 0; j < 16; j++) {
    const u = Math.round(Math.cos(j * Math.PI / 8) * 21), v = Math.round(Math.sin(j * Math.PI / 8) * 21);
    edge(u - 1, v - 1, 3, 3, '#3b2115'); edge(u - 1, v - 1, 2, 2, '#daa154'); edge(u - 1, v - 1, 1, 1, '#ffe3a0');
  }
  tombHallBoss(R, x, y, stripped);
}
// The last door has the sun cut into a great dark slab. Its rays spread out over the two uprights.
function tombHallSun(R, x, y) {
  const ink = '#241a15', red = '#a44126', gold = '#e4a634', pale = '#ffe193';
  const B = (dx, dy, w, h, c) => R(x + dx, y + dy, w, h, c);
  for (const d of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const u = 16 + k * 4, v = -8 - Math.floor(k * 1.3), h = 19 - k;
      B(d * u - 2, v, 5, h, ink); B(d * u - 1, v + 1, 3, h - 3, k % 2 ? red : '#ba6421');
      B(d * u - 1, v + 1, 3, 2, pale); B(d * u - 1, v + 4, 1, h - 7, gold);
    }
  }
  landBlob(R, x, y, 17, 17, ink);
  for (let j = 0; j < 16; j++) {
    const ang = Math.PI * j / 8;
    for (let k = 12; k < (j % 2 ? 17 : 20); k++) {
      const u = Math.round(Math.cos(ang) * k), v = Math.round(Math.sin(ang) * k);
      B(u - 1, v - 1, 3, 3, j % 2 ? red : gold); B(u, v - 1, 1, 2, j % 2 ? gold : pale);
    }
  }
  landBlob(R, x, y, 13, 13, ink); landBlob(R, x, y, 12, 12, '#ab601f');
  landBlob(R, x, y - 1, 11, 11, gold); landBlob(R, x, y, 9, 9, '#782b1e');
  landBlob(R, x, y, 7, 7, red); landBlob(R, x, y, 5, 5, gold); landBlob(R, x - 1, y - 1, 3, 3, pale);
  B(-6, -10, 10, 1, pale); B(-9, -8, 3, 1, pale); B(-3, 10, 6, 1, '#f7bd42');
}
function tombHallDoor(R, D) {
  const [x, foot, mh] = D.doors[1], [w, h] = roomWaySize('tomb', 'last', mh);
  const top = foot - h, half = w >> 1, S = TOMB_STONE, dark = '#261912', gold = '#e9b556';
  R(x - 44, 7, 88, 145, dark); R(x - 42, 7, 84, top - 21, S[2]); R(x - 40, 9, 80, top - 26, '#3b3430');
  R(x - 39, 10, 78, 2, '#85633e'); R(x - 39, top - 20, 78, 2, '#7f4a2a');
  for (let i = 0; i < 45; i++) R(x - 38 + Math.floor(wildHash(i, 1, 1164) * 74), 13 + Math.floor(wildHash(i, 2, 1164) * 41), 1 + i % 4, 1, i % 2 ? '#51483f' : '#2d2420');
  tombHallSun(R, x, 34);
  roomTombGate(R, D, 1, 'last');
  // The three spirals beaten into a round plate repeat the seal of the outer door.
  const mid = foot - Math.round(h * 0.68);
  landBlob(R, x, mid, 14, 14, dark); landBlob(R, x, mid, 13, 13, '#b07831');
  landBlob(R, x, mid, 12, 12, '#354a46'); landBlob(R, x, mid, 10, 10, '#203330');
  for (const [dx, dy] of [[0, -5], [-6, 4], [6, 4]]) {
    roomCarve(R, 'spiral', x + dx - 1, mid + dy, 3.5, gold, '#fff1af');
    R(x + dx - 1, mid + dy, 2, 2, '#f5c45c');
  }
  for (const d of [-1, 1]) {
    const a = x + d * (half + 7);
    R(a - 5, top, 10, h - 4, '#49372b'); R(a - 4, top, 8, h - 5, '#6c3424');
    for (let j = 0; j < 6; j++) {
      const y = top + 6 + j * 11;
      roomCarve(R, 'lozenge', a, y, 1, '#cd9658'); R(a - 1, y - 1, 2, 2, '#533323');
    }
    R(a - 9, top - 5, 18, 6, S[4]); R(a - 9, top - 5, 17, 3, S[0]);
    R(a - 9, foot - 6, 18, 6, S[3]); R(a - 9, foot - 6, 16, 2, S[0]);
    R(a - 8, top - 13, 16, 7, '#58331e'); R(a - 7, top - 12, 14, 1, gold);
    for (let j = -1; j <= 1; j++) R(a + 5 * j - 1, top - 10, 3, 3, '#c19052');
    for (const y of [top + 9, foot - 11]) {
      const u = x + d * (half - 5);
      R(u - 4, y - 4, 9, 8, '#283d37'); R(u - 4, y - 4, 9, 1, '#93ac92');
      R(u - 2, y - 2, 4, 4, dark); R(u - 1, y - 2, 2, 3, gold);
    }
  }
  // The bronze ring to draw the oak inwards.
  landBlob(R, x + 13, foot - 24, 5, 6, dark); landBlob(R, x + 13, foot - 25, 4, 5, '#b88237');
  landBlob(R, x + 13, foot - 25, 2, 3, '#30261e'); R(x + 11, foot - 30, 4, 2, gold);
}
// The six lamps stand in shallow bronze bowls on the same stones the keeper has tended for forty years.
function tombHallLamp(R, x) {
  const S = TOMB_STONE, dark = '#33261c';
  for (let j = 0; j < 23; j++) {
    const u = Math.round(Math.sin(j * 0.31 + x) * 2);
    R(x - 3 + u, 112 - j, 7 - Math.floor(j / 4), 1, 'rgba(18,10,6,.25)');
  }
  R(x - 6, 125, 13, 25, S[4]); R(x - 5, 126, 9, 22, S[2]); R(x - 5, 127, 2, 20, S[0]);
  R(x - 2, 130, 2, 13, S[3]); R(x + 2, 130, 1, 13, S[3]);
  for (const y of [124, 145]) {
    R(x - 9, y, 18, 5, S[4]); R(x - 8, y, 14, 4, S[2]);
    R(x - 9, y, 17, 1, y === 124 ? '#d2a06b' : S[0]); R(x - 7, y + 2, 12, 1, S[3]);
  }
  R(x - 10, 119, 20, 3, dark); R(x - 8, 121, 16, 3, dark);
  R(x - 8, 119, 16, 2, '#bc703a'); R(x - 6, 121, 12, 2, '#915128');
  R(x - 7, 119, 14, 1, '#ffd67c'); R(x - 3, 121, 6, 1, '#ffc167');
  R(x - 1, 117, 2, 3, dark); R(x - 10, 150, 21, 1, 'rgba(0,0,0,.4)');
}
function tombHallWall(R, D, stripped) {
  const S = TOMB_STONE, P = TOMB_PAINT;
  R(0, 0, 590, 152, '#100d0b');
  TOMB_HANG.forEach((x, i) => {
    const left = x - 31;
    roomUpright(R, left, 62, 132 + i % 3, i % 3 - 1, i, i % 2 ? S[1] : S[2], 1161, 152);
    // The shields hang on strips of faded wool. The marks above the pegs were cut in the bare stone.
    R(x - 19, 39, 38, 64, '#2c211c'); R(x - 17, 40, 34, 62, i % 2 ? '#593127' : '#323e42');
    for (const d of [-1, 1]) {
      R(x + d * 15, 40, 1, 61, '#b77b47'); R(x + d * 12, 40, 1, 61, '#885333');
    }
    for (let j = -16; j <= 16; j += 4) R(x + j, 102, 2, 3 + j * j % 5, '#a98154');
    roomCarve(R, 'lozenge', x - 10, 97, 3, P.ochre);
    for (const d of [-1, 1]) roomCarve(R, i % 2 ? 'rings' : 'spiral', x + d * 16, 29, 6, i % 2 ? '#b69256' : '#954932');
    roomCarve(R, 'saw', left + 7, 127, 8, '#783f2b', '#a66441');
    tombHallShield(R, x, i, stripped);
  });
  roomCourse(R, 0, 590, 4, 15, 0, 1162);
  for (let x = 0; x < 590; x += 5) {
    R(x, 140 + Math.floor(wildHash(x, 1, 1163) * 4), 5, 12, 'rgba(14,10,8,.3)');
    R(x, 19, 5, 3 + Math.floor(wildHash(x, 2, 1163) * 3), 'rgba(12,8,5,.22)');
  }
  for (let x = 18; x < 590; x += 33) {
    roomCarve(R, 'lozenge', x, 11, 1, '#916941'); R(x + 8, 11, 15, 1, '#714d33');
  }
  tombHallDoor(R, D);
  for (const x of TOMB_LAMPS) tombHallLamp(R, x);
  // A stoppered jar of oil, his trimming knife and a rag on the stool.
  roomJar(R, 199, 150, 0, 1, '#935536'); R(197, 119, 4, 2, '#482b1a'); R(193, 134, 12, 2, '#d49351');
  R(209, 140, 15, 4, '#382417'); R(209, 140, 14, 2, '#97633c');
  for (const x of [210, 220]) { R(x, 144, 3, 6, '#3f291e'); R(x, 144, 1, 5, '#8e6039'); }
  R(214, 137, 7, 3, '#b0a284'); R(218, 139, 3, 5, '#9e8966');
  R(207, 138, 9, 1, '#daccaa'); R(206, 138, 4, 2, '#663d25');
}
// The keeper goes on trimming the wick. The sun and the gold catch the light in turn.
roomAdd('room_tomb_6', 'tomb', { indoor: true, doors: [[110, 150, 30], [296, 150, 76], [486, 150, 30]], slots: [[], [1], [0, 2], [0, 1, 2]], stand: [420, 176], fire: [130, 178], find: [180, 166] }, (E, Q) => {
  const { R, T } = E, stripped = !!Q.V.stripped;
  landKept(E, 'tombhall|' + stripped, 0, 152, R => tombHallWall(R, Q.D, stripped));
  for (const x of TOMB_LAMPS) E.lamp(x, 118, 150);
  if (!stripped) roomGlint(R, T, TOMB_HANG.map(x => [x - 3, 63]));
  roomGlint(R, T + 0.7, [[295, 33], [290, 24], [284, 22], [295, 95], [289, 104], [301, 104]]);
  E.floor(150, '#5f574b', '#473f35', 'flags');
  Q.ways();
  E.bare(() => {
    for (const x of TOMB_LAMPS) {
      R(x - 7, 153, 15, 3, 'rgba(20,14,8,.25)'); R(x - 5, 154, 9, 1, 'rgba(250,173,76,.26)');
      for (let j = 0; j < 4; j++) {
        const dx = Math.floor(wildHash(j, x, 1165) * 16);
        R(x - 9 + dx, 157 + j * 2, 2 + j, 1, 'rgba(27,14,7,.32)');
      }
    }
  });
  if (Q.V.kind === 'barrow') Q.people.push([157, () => {
    const lift = Math.round(Math.sin(T * 2.1));
    R(228, 131, 1, 26, '#6a4a2a');
    E.P(234, 157, 1, { staff: 1, tunic: '#8a8474', hair: '#dcd8cc', skin: '#c8a888', far: [-6, -24],
      hand: [7, -33 + lift], held: { to: [10, -37], c: '#3a2c20' } });
  }]);
});
// The king's cloth has the same border as the unfinished piece on the queen's loom.
// It falls between two carved feet of stone, over the front of the slab.
function tombKingBier(R) {
  const S = TOMB_STONE, ink = '#211812';
  R(227, 118, 151, 32, 'rgba(12,9,7,.6)');
  R(218, 149, 164, 3, 'rgba(10,7,6,.54)');
  for (const x of [227, 348]) {
    R(x, 129, 25, 21, ink); R(x + 1, 130, 21, 20, S[2]); R(x + 2, 130, 3, 20, S[0]);
    R(x + 18, 131, 4, 19, S[3]);
    for (let i = 0; i < 3; i++) {
      R(x + 6 + 4 * i, 132, 2, 13, S[3]); R(x + 8 + 4 * i, 132, 1, 13, S[0]);
    }
    for (const y of [130, 145]) {
      R(x - 2, y, 29, 5, ink); R(x - 1, y, 26, 4, S[2]); R(x - 1, y, 23, 1, '#afa08a');
    }
  }
  R(219, 116, 162, 15, ink); R(220, 117, 159, 12, S[3]); R(220, 117, 155, 10, S[1]);
  R(220, 117, 156, 2, '#c9b594'); R(221, 120, 154, 1, S[2]); R(222, 127, 151, 1, S[0]);
  for (const x of [227, 362]) {
    roomCarve(R, 'lozenge', x, 123, 2, S[4]); R(x - 1, 122, 3, 2, '#d1ae68'); R(x + 9, 122, 3, 2, '#d1ae68');
  }
  R(239, 112, 119, 5, '#361b16'); R(241, 110, 114, 4, '#983c2b');
  for (let i = 0; i < 104; i++) {
    const x = 246 + i, y = 106 - Math.round(Math.sin(i * 0.045) * 2), fold = (i + 2) % 13;
    R(x, y, 1, 127 - y, fold < 3 ? '#512123' : fold < 6 ? '#8c2c26' : '#b74c32');
    R(x, y, 1, 2, '#d27144');
    if (i % 3 === 0) R(x, 127, 2, 3 + (i * 5 % 4), i % 2 ? '#b56636' : '#e5a64a');
  }
  tombQueenBand(R, 248, 117, 10);
  R(245, 108, 24, 6, '#5b2821'); R(248, 105, 18, 4, '#bb6841'); R(246, 110, 21, 1, '#e6a74d');
}

// His coronet, the heavy ring at his neck and the gold about his wrists. The arms are crossed on the ribs.
function tombKingBones(R) {
  const dark = '#2b1b13', bone = '#e1d2ae', light = '#fff0ce', old = '#ab8460', amber = '#ad5720', gold = '#f5ba40';
  R(257, 101, 85, 5, dark); R(258, 102, 83, 2, old);
  for (let i = 0; i < 6; i++) {
    const x = 271 + i * 5, y = 95 + Math.floor(i / 2);
    R(x - 1, y, 5, 12, dark); R(x, y, 3, 11, old); R(x, y, 2, 9, bone);
    R(x, y, 4, 2, light); R(x, 105, 4, 1, bone);
  }
  for (const y of [99, 104]) {
    R(301, y - 1, 46, 5, dark); R(303, y, 39, 2, bone);
    for (const x of [303, 323, 342]) { R(x - 1, y - 1, 4, 4, old); R(x - 1, y - 1, 3, 2, light); }
    R(342, y - 5, 5, 8, dark); R(343, y - 4, 3, 6, old); R(343, y - 4, 2, 4, bone);
  }
  for (const d of [-1, 1]) {
    for (let j = 0; j <= 22; j++) {
      const x = 272 + j, y = 101 + d * Math.round((j - 11) * 0.5);
      R(x, y - 2, 3, 5, dark); R(x, y - 1, 2, 3, old); R(x, y - 1, 2, 2, bone);
      if (j >= 13 && j < 18) {
        R(x, y - 2, 2, 5, amber); R(x, y - 2, 1, 3, gold); R(x, y - 2, 1, 1, light);
      }
    }
    for (let k = 0; k < 3; k++) R(295, 101 + d * 5 + k - 1, 5 - k, 1, k % 2 ? old : light);
  }
  for (const [r, c] of [[8, dark], [7, amber], [6, gold], [4, dark]]) landBlob(R, 267, 101, r - 3, r, c);
  R(265, 95, 4, 1, light); R(265, 106, 4, 1, gold); R(267, 102, 4, 2, gold);
  // Hollow eyes, cheekbones and two rows of teeth under the points of the crown.
  R(247, 92, 17, 11, dark); R(250, 101, 12, 7, dark);
  R(248, 93, 15, 9, old); R(248, 93, 13, 8, bone); R(249, 94, 11, 2, light);
  for (const x of [250, 257]) { R(x, 97, 4, 4, dark); R(x - 1, 101, 5, 2, light); }
  R(254, 100, 3, 4, bone); R(255, 101, 1, 2, dark);
  for (let x = 252; x <= 260; x += 2) { R(x, 103, 1, 2, light); R(x, 106, 1, 1, old); }
  R(246, 90, 19, 6, dark); R(247, 91, 17, 4, amber); R(247, 91, 17, 2, gold);
  for (let i = -2; i <= 2; i++) {
    const x = 255 + 4 * i, h = i === 0 ? 7 : i % 2 ? 3 : 5;
    R(x - 1, 91 - h, 3, h, amber); R(x, 91 - h, 1, h, gold); R(x, 91 - h, 1, 2, light);
    R(x - 1, 92, 3, 2, i % 2 ? '#75271d' : '#276361'); R(x, 92, 1, 1, light);
  }
}

// The sword is laid along the fold. A thread of lamplight runs from the guard to the point.
function tombKingSheen(R, T) {
  const x = Math.round(272 + (T * 19) % 116);
  if (x >= 289 && x <= 352) {
    R(x, 111, 3, 1, '#fff3c8'); R(x - 1, 112, 3, 1, '#fffef0');
    R(x - 2, 113, 3, 1, '#c5d8d8');
  }
}

// The bronze cheek guard hangs from its pin. The horsehair bends over the back of the helmet.
function tombKingHelm(R) {
  const dark = '#251c16', bronze = '#a1652c', gold = '#e4aa48';
  for (let i = 0; i <= 20; i++) {
    const x = 211 + i, y = 86 + Math.round((i - 14) * (i - 14) / 15);
    R(x, y, 1, 10, dark); R(x, y + 1, 1, 6, i % 3 ? '#893329' : '#5b261e'); R(x, y + 1, 1, 1, '#de7141');
  }
  R(226, 91, 5, 8, dark); R(227, 92, 3, 6, gold);
  landBlob(R, 229, 105, 11, 11, dark); landBlob(R, 229, 105, 10, 10, bronze);
  landBlob(R, 231, 103, 7, 7, gold); landBlob(R, 233, 102, 3, 5, '#f4cd76');
  R(219, 104, 21, 12, dark); R(217, 103, 25, 3, bronze); R(218, 103, 24, 1, '#ffe096');
  R(220, 106, 5, 8, '#714327'); R(218, 113, 8, 2, bronze); R(236, 105, 2, 6, gold);
  R(227, 106, 6, 9, bronze); R(229, 106, 4, 7, gold); R(229, 107, 2, 2, '#ffe297');
  R(215, 115, 25, 1, '#302018');
}
function tombKingBlade(R) {
  R(266, 110, 89, 6, '#281811'); R(285, 111, 70, 4, '#52626a');
  R(285, 111, 70, 1, '#e1e1ce'); R(285, 112, 70, 1, '#a6bcc0'); R(285, 114, 70, 1, '#829395');
  R(355, 111, 3, 4, '#281811'); R(355, 112, 5, 1, '#c9d5ca'); R(355, 113, 3, 1, '#73868a');
  R(271, 112, 11, 2, '#844423');
  for (let x = 272; x < 282; x += 3) R(x, 111, 1, 3, '#e0a14b');
  for (const x of [267, 282]) {
    const y = x === 267 ? 110 : 108;
    R(x - 1, y - 1, 6, 2 * (114 - y) + 1, '#281811'); R(x, y, 4, 2 * (113 - y) + 1, '#b5752b');
    R(x, y, 2, 2 * (113 - y), '#fed263'); R(x + 1, 112, 2, 2, '#aa3022'); R(x, y, 3, 1, '#ffeeac');
  }
}

// The same sun as on the door, sewn in gold on the long blue hanging over his head.
function tombKingCloth(R) {
  const blue = '#263a43', dark = '#201917';
  R(234, 37, 132, 5, dark); R(235, 38, 130, 2, '#ab6733');
  for (const x of [233, 367]) { landBlob(R, x, 39, 4, 4, dark); landBlob(R, x, 39, 3, 3, '#cb913e'); R(x - 1, 37, 2, 2, '#ffdc74'); }
  for (let i = 0; i < 108; i++) {
    const x = 246 + i, h = 35 + Math.round((54 - Math.abs(54 - i)) * 0.22);
    R(x + 3, 40, 1, h + 4, 'rgba(16,10,8,.5)');
    R(x, 40, 1, h, i % 14 < 3 ? '#1d2a33' : i % 14 < 6 ? '#334955' : blue);
    R(x, 39 + h, 1, 2, '#b77835');
    if (i % 3 === 0) R(x, 41 + h, 1, 2 + (i * 7 % 3), '#ab6937');
    if (i % 18 < 6) { R(x, 36, 1, 9, blue); R(x, 36, 1, 2, '#54717b'); }
  }
  for (const x of [246, 343]) {
    R(x, 40, 11, 35, '#692d26'); R(x, 40, 1, 35, '#d4a357'); R(x + 10, 40, 1, 35, '#d4a357');
    for (let y = 47; y <= 67; y += 10) { roomCarve(R, 'lozenge', x + 5, y, 1, '#d2a35c'); R(x + 4, y - 1, 3, 3, '#c26636'); }
  }
  tombHallSun(R, 300, 63);
}

// Two of the wheels of his chariot are set against the stones. The rim is shod in iron,
// the spokes let in under a bronze cap, with the end of the axle still in it.
function tombKingWheel(R, x, r) {
  const y = 150 - r, dark = '#221914';
  const ring = (a, c) => {
    for (let i = 0; i < 8 * a; i++) {
      const t = Math.PI * i / (4 * a), u = Math.round(Math.cos(t) * a), v = Math.round(Math.sin(t) * a);
      R(x + u - 1, y + v - 1, 2, 2, c);
    }
  };
  landBlob(R, x + 2, y + 1, r, r, 'rgba(18,11,8,.49)');
  // Lay down the dark line of each spoke before laying its wood.
  for (const line of [true, false]) for (let i = 0; i < 12; i++) {
    const t = Math.PI * i / 6;
    for (let j = 4; j < r - 2; j++) {
      const u = x + Math.round(Math.cos(t) * j), v = y + Math.round(Math.sin(t) * j);
      if (line) R(u - 2, v - 2, 4, 4, dark);
      else { R(u - 1, v - 1, 2, 2, '#a36536'); R(u - 1, v - 1, 1, 1, '#ebac65'); }
    }
  }
  ring(r - 5, dark); ring(r - 3, '#98502c'); ring(r - 2, '#cc8244'); ring(r - 1, '#484038'); ring(r, dark);
  for (let i = 0; i < 12; i++) {
    const t = Math.PI * i / 6, u = x + Math.round(Math.cos(t) * (r - 3)), v = y + Math.round(Math.sin(t) * (r - 3));
    R(u - 1, v - 1, 3, 3, dark); R(u - 1, v - 1, 2, 2, '#cbad73');
  }
  for (const [a, c] of [[7, dark], [6, '#975121'], [5, '#c8883a'], [3, '#493329'], [2, '#79654c']]) landBlob(R, x, y, a, a, c);
  R(x - 3, y - 4, 4, 1, '#ffdf8b'); R(x - 2, y - 2, 2, 2, '#bdac94');
}

// The cauldron, its two handles and the cups heaped up inside it.
function tombKingBowl(R) {
  const dark = '#271d18', gold = '#edb84a';
  for (const x of [424, 452]) { R(x, 143, 5, 7, dark); R(x, 145, 2, 5, '#9c6b36'); }
  for (const x of [415, 466]) {
    landBlob(R, x, 130, 6, 7, dark); landBlob(R, x, 130, 5, 6, '#b67e3c'); landBlob(R, x, 130, 3, 4, '#382c20');
    R(x - 2, 124, 4, 1, '#ffe195');
  }
  for (const [x, y] of [[427, 119], [451, 117], [439, 112], [434, 123], [446, 122]]) {
    R(x - 4, y, 8, 3, '#682f12'); R(x - 5, y + 2, 10, 5, '#b36622'); R(x - 3, y + 6, 6, 4, gold);
    R(x - 6, y, 12, 2, gold); R(x - 4, y, 4, 1, '#fff1a7'); R(x - 3, y + 2, 2, 4, '#ffd767');
  }
  for (let j = 0; j <= 18; j++) {
    const a = Math.round(22 * Math.sqrt(1 - j * j / 400));
    R(439 - a, 128 + j, 2 * a + 2, 1, dark);
    if (j === 18) break;
    R(441 - a, 128 + j, 2 * a - 2, 1, j < 11 ? '#896638' : '#614325');
    R(442 - a, 128 + j, 6, 1, j < 11 ? '#bea157' : '#9a763a'); R(434 + a, 128 + j, 5, 1, '#4e4127');
  }
  R(416, 126, 48, 5, dark); R(417, 127, 46, 3, '#b67e3c'); R(418, 127, 43, 1, '#f2ce75');
  roomCarve(R, 'lozenge', 425, 136, 4, '#e3c375');
  for (const x of [425, 435, 445, 455]) { R(x - 1, 135, 3, 3, '#44321b'); R(x - 1, 135, 2, 2, gold); }
}

function tombKingGifts(R) {
  // The four spears lean apart above the two wheels.
  for (let q = 0; q < 4; q++) {
    const x = 493 + q * 7, h = 82 - 5 * q, slope = (q - 1.5) * 0.12;
    for (let k = 0; k < h; k++) {
      const u = x + Math.round(k * slope);
      R(u - 1, 149 - k, 4, 1, '#2f2117'); R(u, 149 - k, 2, 1, '#84502b'); R(u, 149 - k, 1, 1, k > h - 9 ? k % 3 ? '#d4a14b' : '#552a17' : '#ad7140');
    }
    for (let k = 0; k < 16; k++) {
      const a = k < 3 ? 1 : k < 6 ? 3 : Math.floor((16 - k) / 3), u = x + Math.round((h + k) * slope);
      R(u - a - 1, 149 - h - k, 2 * a + 3, 1, '#231f1c'); R(u - a, 149 - h - k, 2 * a + 1, 1, '#676d72');
      R(u - a, 149 - h - k, a + 1, 1, '#bfbfb6'); R(u - a, 149 - h - k, 1, 1, '#ffebc5');
    }
  }
  tombKingWheel(R, 550, 29); tombKingWheel(R, 505, 21);
  tombKingBowl((x, y, w, h, c) => R(x + 5, y, w, h, c));
  // Jars of wine and honey and his own shield, hung from a hook by its strap.
  tombQueenVessel(R, 40, 150, 43, '#9c4727', '#332429');
  tombQueenVessel(R, 71, 150, 59, '#b66b3c', '#4d2820');
  tombQueenVessel(R, 100, 150, 34, '#925338', '#322f30');
  R(147, 71, 8, 8, '#30231a'); R(148, 72, 5, 5, '#875b34'); R(148, 72, 4, 1, '#d5a76a');
  for (const d of [-1, 1]) for (let i = 0; i < 15; i++) {
    R(150 + d * i - 1, 76 + i, 3, 3, '#301d15'); R(150 + d * i, 76 + i, 1, 2, '#ab6534');
  }
  roomShield(R, 150, 114, 30, '#882a23', '#df9742', 3, true);
  for (let i = 0; i < 24; i++) {
    const t = Math.PI * i / 12, x = 150 + Math.round(Math.cos(t) * 27), y = 114 + Math.round(Math.sin(t) * 27);
    R(x - 2, y - 2, 4, 4, '#4c2719'); R(x - 1, y - 1, 2, 2, '#de9843'); R(x - 1, y - 1, 1, 1, '#ffdc77');
  }
  tombHallBoss(R, 150, 114, false);
}

// The lamps are still filled. The burning wick stands clear of the lip of the clay.
const TOMB_KING_LAMPS = [204, 396];
function tombKingLamp(R, x) {
  const S = TOMB_STONE;
  R(x - 10, 141, 20, 9, S[4]); R(x - 9, 142, 15, 8, S[2]); R(x - 8, 142, 3, 8, S[0]);
  R(x - 11, 141, 22, 2, S[1]); R(x - 11, 141, 20, 1, '#b4a78b');
  R(x - 8, 137, 16, 3, '#3b1d11'); R(x - 6, 139, 12, 2, '#874323');
  R(x - 7, 138, 14, 1, '#e48d46'); R(x - 1, 136, 2, 2, '#67311a');
  R(x - 10, 150, 21, 1, 'rgba(0,0,0,.4)');
}

// The chamber of the hill-king: great slabs set on end and leaning in to a roof of slabs, each laid further in than
// the one under it; the dead man on his bier with his gold on him, and about him what was put in for him to take.
roomAdd('room_barrow', 'tomb', { indoor: true, stand: [404, 174] }, (E, Q) => {
  const { R, T } = E, pal = TOMB_STONE, ochre = '#a4683a';
  landKept(E, 'barrow', 0, 152, R => {
    R(0, 0, 590, 152, '#0e0b09');
    for (let i = 0; i < 9; i++) roomUpright(R, i * 66 - 8 + Math.round((wildHash(i, 1, 1091) - 0.5) * 6), 60 + Math.round(wildHash(i, 2, 1091) * 6), 110 + Math.round(wildHash(i, 3, 1091) * 12), (4 - i) * 3, i, i % 2 ? pal[1] : pal[2], 1091, 152);      // the uprights, no two alike
    for (let x = 0; x < 590; x += 5) R(x, 140 + Math.floor(wildHash(x, 1, 1094) * 4), 5, 12, 'rgba(14,10,8,.3)');
    for (let r = 0; r < 4; r++) roomCourse(R, 26 + r * 46, 564 - r * 46, 34 - r * 9, 10, r, 1095);      // and the roof, each course laid further in than the one under it
    R(200, 0, 190, 7, shade(pal[3], 0.8)); R(200, 6, 190, 1, pal[2]);
    for (const [rx, ry, len] of [[118, 44, 16], [246, 26, 22], [334, 17, 14], [462, 35, 18], [70, 50, 10], [520, 46, 12]]) for (let k = 0; k < len; k++) R(rx + Math.round(Math.sin(k * 0.5 + rx) * 1.5), ry + k, 1, 1, k % 5 === 4 ? '#8a7a5a' : '#6a5a44');      // roots, come down between them
    // what is cut in the stones, and rubbed with red earth: spirals, rings, and the teeth of a saw
    for (const [sx, sy, turns] of [[100, 94, 13], [226, 72, 15], [470, 90, 14], [546, 112, 11], [356, 66, 10]]) roomCarve(R, 'spiral', sx, sy, turns, ochre, '#c88a52');
    for (const [zx, zy, n] of [[20, 118, 9], [286, 100, 8], [404, 120, 9]]) roomCarve(R, 'saw', zx, zy, n, ochre, '#7a4a28');
    for (const [cx, cy] of [[170, 62], [300, 58], [426, 76], [520, 64]]) roomCarve(R, 'rings', cx, cy, 0, ochre);
    tombKingCloth(R);
    tombKingGifts(R);
    tombKingBier(R);
    tombKingBones(R);
    tombKingHelm(R);
    tombKingBlade(R);
    for (const x of TOMB_KING_LAMPS) tombKingLamp(R, x);
  });
  for (const x of TOMB_KING_LAMPS) E.lamp(x, 136, 150);
  tombKingSheen(R, T);
  roomGlint(R, T, [[255, 84], [267, 95], [287, 99], [283, 108], [441, 112], [147, 109], [232, 100], [299, 62], [547, 117]]);
  E.floor(150, '#5f574b', '#473f35', 'flags');
  Q.ways();
});
