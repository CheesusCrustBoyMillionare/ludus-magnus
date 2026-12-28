'use strict';
// The places of the province, seen from where the column stands. A landmark that has a picture here is not dealt with
// in a window over the map: the column stops at it, and the map gives way to the place itself, painted as the places
// of the town are (drawPlace, in places.js: the same grid of 590 by 190, the same sky, hour and weather), with the
// school standing in it. What can be had there is had by clicking it in the picture, and whatever story or quest
// stands at the place is told beside the picture and answered there. Every thing in the picture that can be clicked
// has a button of its own under it as well, so nothing here needs the mouse.
//   prov.scene: { name, t0, told, look, hover } while a place is being looked at (not kept in the save).
//   G.field.spot: the landmark the column last went up to, so that having come away it does not go straight back.
// A place has: key (its painter, in PLACE_SCENES), facts() (how it stands this week), and spots(facts): what can be
// clicked, nearest first, each { id, name, box: [x0, y0, x1, y1], look or go }.

const LAND_SCENES = {};
const landOn = () => (typeof prov !== 'undefined' && prov.scene) || null;
// The place a picture is open on, by its name: a landmark; or the room of a lair, a camp or a ruin that the column
// stands in, which is painted and walked about as a landmark is but belongs to no spot on the map (rooms.js).
const landScene = name => LAND_SCENES[name] || (typeof roomScene === 'function' ? roomScene(name) : null);
const roomOn = () => typeof roomIs === 'function' && roomIs(landOn());
// What is to be done at a landmark just now: the story that stands there, and the quest that leads there.
function landSites(name) {
  const p = landmarkAt(name); if (!p) return [];
  return wildSites().filter(s => Math.hypot(s.x - p.x, s.y - p.y) < 16 && siteLive(s));
}
// The landmark with a picture that a place on the map stands at, if it stands at one: what waits there is met in the picture.
function landSiteScene(s) { for (const n in LAND_SCENES) { const p = landmarkAt(n); if (p && Math.hypot(p.x - s.x, p.y - s.y) < 16) return n; } return null; }
// The landmark in whose picture a place on the map is met, if it is met in one: whatever waits at a landmark (a story,
// a quest, the end of a journey); and a place with rooms of its own only where the picture has the way into it (the
// cellar under the colossus, saga.js), since a lair, a camp or a bounty's ground beside a landmark is gone into itself.
// (The cellar was gone into straight from the road, so the way down in the colossus's picture was never seen; and the
// column that came up out of it was walked on into the colossus's picture.)
function landSiteHere(s) {
  const n = landSiteScene(s); if (!n || !placeIs(s)) return n;
  const f = LAND_SCENES[n].facts();
  return Object.keys(f).some(k => f[k] && f[k].id === s.id) ? n : null;
}
// The landmark a matter belongs to, if it is one with a picture and the column is standing at it: the story or the
// quest of the place; or, while the place is being looked at, whatever a quest done there leaves to be settled.
function landEventHere(pe) {
  if (!pe || typeof G === 'undefined' || !G || !G.field) return null;
  if (pe.id === 'wPlace') return typeof roomFor === 'function' ? roomFor(pe) : null;      // (the inside of a place is its own picture, wherever on the map the place is)
  if (roomOn()) return null;
  const n = (landOn() && landOn().name) || landmarkHere(); if (!n || !LAND_SCENES[n]) return null;
  if (pe.c && pe.c.sid !== undefined) { const s = siteById(pe.c.sid), p = landmarkAt(n); return s && p && Math.hypot(s.x - p.x, s.y - p.y) < 16 ? n : null; }
  if (pe.c && pe.c.land) return pe.c.land === n ? n : null;      // (something the place itself has asked: see landAsk)
  return landOn() && landOn().name === n && /^wAfter_/.test(pe.id) ? n : null;
}
// Is this matter being told in the picture that is open (and not in a window)?
const landShows = pe => { const sc = landOn(); return !!sc && landEventHere(pe) === sc.name; };
// A matter has come up (showEvent, in main.js): if it belongs to a place with a picture, it is told there. True if so.
function landStage(pe) {
  const n = landEventHere(pe); if (!n) return false;
  const sc = landOn();
  if (!sc || sc.name !== n) landEnter(n, true);
  else if (sc.told && roomOn()) render();      // (in a place the next room is put as soon as the last is answered: what the answer came to is read first, and Continue brings this)
  else { sc.told = null; sc.look = ''; render(); }
  SFX.ui('scroll');
  return true;
}
function landEnter(name, quiet) {
  const F = G.field; if (!F || !landScene(name)) return false;
  prov.path = null; prov.bound = null; prov.big = false; prov.trail = []; villageStill();
  if (LAND_SCENES[name]) F.spot = name;
  prov.scene = { name, t0: performance.now(), told: null, look: '', hover: null };
  if (landScene(name).first) landScene(name).first(prov.scene);      // (what a place does the first time it is walked into)
  if (!quiet) SFX.ui('step');
  render();
  return true;
}
// The way out of a place is the foot of its picture: the strip along the bottom of it is the spot that leaves (LAND_OUT,
// the box of every place's 'leave'), and he walks straight down out of the picture, the men after him, until the whole
// of him is off it (LAND_OFF: where his feet are by then), and only then is the school back on the road. (As the
// places of the town are left: GUEST_OFF, in places.js.) Asked for while a story is being read, or where
// the place cannot be walked about, it is simply left.
const LAND_OUT = [0, 182, 590, 190], LAND_OFF = 236;
function landNeedsAnswer() {
  const sc = landOn();
  return sc && G.pendingEvent && (landShows(G.pendingEvent) || (sc.told && !roomOn()));
}
function landOut() {
  const sc = landOn(); if (!sc) return false;
  if (roomOn()) return roomOut();      // (out of a place is one of its answers, and may cost weeks: rooms.js)
  if (landNeedsAnswer()) return false;
  const W = landWalkOf(), P = sc.party;
  if (!W || !P || !landIdle()) return landLeave();
  if (P.leaving) return true;
  P.leaving = true; P.goal = { x: P.me.x, y: LAND_OFF }; P.then = () => landLeave(); P.way = null; P.stuck = 0;
  return true;
}
// Back to the road. Not while something is waiting on an answer.
function landLeave() {
  const sc = landOn(); if (!sc) return false;
  if (landNeedsAnswer()) return false;
  prov.scene = null; villageStill();
  render();
  return true;
}
// What an answer came to (evopt, in main.js): read beside the picture, and sent away with Continue.
function landTold(title, html, diff, answer, den) {
  const sc = landOn(); if (!sc) return;
  sc.told = { title, html, diff: diff || '', answer, den };
  sc.look = ''; sc.hover = null;
}
function landCont() { const sc = landOn(); if (!sc || !sc.told) return; sc.told = null; render(); if (G.pendingEvent) showEvent(); checkEnd(); }
// The things in the picture, as it stands now.
function landSpots() {
  const sc = landOn(), L = sc && landScene(sc.name); if (!L) return [];
  return L.spots(L.facts());
}
// (In the room of a place the matter that waits is the room itself, and it is answered by what is clicked in it.)
const landIdle = () => { const sc = landOn(), pe = G.pendingEvent; return !!sc && !sc.told && (!(pe && landShows(pe)) || roomOn()); };
// One of them is chosen, in the picture or by its button.
function landSpot(id) {
  const sc = landOn(); if (!sc || !landIdle()) return;
  const s = landSpots().find(x => x.id === id); if (!s || (sc.party && sc.party.leaving)) return;
  if (id === 'leave') { s.go(); return; }      // (the way out: he walks out by the foot of the picture, from wherever he stands: landOut)
  // Where the place can be walked about he goes over to it first, whatever it is: to where the spot says (at), or to
  // the nearest ground under it; and only when he is there is it spoken to, or looked at and described.
  const W = landWalkOf(), P = sc.party, cx = (s.box[0] + s.box[2]) / 2;
  if (s.go) sc.metAt = s.box;      // (whoever is spoken to stands here: and if he joins the school, it is from here that he walks to it)
  const act = s.go || (() => {
    if (landOn() !== sc) return;
    if (P && Math.abs(cx - P.me.x) > 2) P.me.d = cx > P.me.x ? 1 : -1;
    sc.look = { id, html: `<b>${s.name}.</b> ${s.look}` };
    if (s.on) s.on();
    SFX.ui('tick'); landPaintPanel();
  });
  if (W && P) { const B = landBlocks(W), g = landNear(W, B, P.me.x, P.me.y, s.at ? landFree(W, B, s.at[0], s.at[1]) : landBeside(W, B, s.box, P.me.x));
    if (g && Math.hypot(g.x - P.me.x, g.y - P.me.y) > 3) { P.goal = g; P.then = act; P.stuck = 0; return; } }
  act();
}
// Meeting whoever is waiting here: the story or the quest of the place is raised, as walking up to it raises it.
function landMeet(site) {
  if (!site || G.pendingEvent || !siteLive(site)) return;
  G.field.at = site.id;
  if (wildVisit(site)) { save(); showEvent(); }
}
function landPoint(cv, e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 590, y: (e.clientY - r.top) / r.height * 190 }; }
const landAt = (x, y) => landSpots().find(s => x >= s.box[0] && x < s.box[2] && y >= s.box[1] && y < s.box[3]) || null;
function landClick(cv, e) {
  if (!landIdle()) return;
  const p = landPoint(cv, e), s = landAt(p.x, p.y);
  if (s) { landSpot(s.id); return; }
  const sc = landOn(), W = landWalkOf();      // a click on the ground and nothing else: he walks there
  if (W && sc.party && !sc.party.leaving) { const B = landBlocks(W), g = landNear(W, B, sc.party.me.x, sc.party.me.y, landFree(W, B, p.x, p.y)); if (g) { sc.party.goal = g; sc.party.then = null; sc.party.stuck = 0; } }
}

// ---------- beside the picture ----------
function landPanelHtml() {
  if (roomOn()) return roomPanelHtml();
  const sc = landOn(), n = sc.name, pe = G.pendingEvent, told = sc.told;
  const E = pe && landShows(pe) && EVENTS[pe.id], lore = taleLore(n) || LORE[n];
  const heading = `<header>${campSign('pin')}<h2>${n}</h2>${eventPurse(told ? told.den : undefined)}</header>`;
  if (told || E) {
    const next = told && pe && EVENTS[pe.id];
    const actions = told ? `<h3>${$t('main.events.answer')}</h3><div class="evchosen">${told.answer}</div>${told.diff}
      ${next ? `<div>${$t('main.events.next', { title: next.title })}</div>` : ''}
      <button class="primary" data-act="landcont" aria-keyshortcuts="Enter">${$t('lands.landPanelHtml.continue_enter')}</button>` : eventAnswers(pe);
    return `<div class="landmark">${heading}<div class="landcols">
      <div class="landwords"><h3>${told ? told.title : E.title}</h3>
        ${told ? '' : eventPeople(pe.c, pe.id)}<div class="evtext">${told ? told.html : E.text(pe.c)}</div></div>
      <div class="evpanel">${actions}</div></div></div>`;
  }
  const note = G.field.note, here = note && note.day === G.day && String(note.text).startsWith(`<b>${n}.`);
  const spots = landSpots().filter(s => s.id !== 'use' && s.id !== 'leave');
  const buttons = spots.map(s => `<button data-act="landspot" data-v="${s.id}"${sc.look && sc.look.id === s.id ? ' aria-current="true"' : ''} class="${s.go ? 'primary' : ''}${sc.hover === s.id ? ' lit' : ''}">
    ${s.go ? '<i aria-hidden="true">!</i>' : campSign('eye')}${s.name}</button>`).join('');
  return `<div class="landmark">${heading}<div class="landcols">
    <div class="landwords">${lore ? `<p>${lore}</p>` : ''}
      ${here ? `<div class="dealmsg${note.ok ? '' : ' bad'}" role="status">${note.text}</div>` : ''}
      ${landOffer(landUseState(n))}</div>
    ${buttons ? `<div class="landpoints"><h3>${$t('lands.panel.explore')}</h3>
      <div class="lspots">${buttons}</div>
      <div class="llook" role="status">${sc.look ? sc.look.html : $t('lands.panel.point')}</div></div>` : ''}</div></div>`;
}
// A question can follow a reply. Finish reading the reply before taking the next decision.
function landOutHtml() {
  if (roomOn()) return roomOutHtml();
  const blocked = landNeedsAnswer();
  const hint = blocked ? $t('lands.landOutHtml.this_must_be_answered_first') : $t('lands.landOutHtml.back_to_the_road_the_map_of_the');
  const back = `<span class="roadlong">${$t('lands.landWayOut.name.back_to_the_road')}</span><span class="roadshort">${$t('lands.panel.leave')}</span>`;
  return `<button class="leave" data-act="landleave"${blocked ? ' disabled' : ' aria-keyshortcuts="Escape"'}${tip(hint)}>${campSign('route')}${back}${blocked ? '' : '<span class="key">Esc</span>'}</button>`;
}
function landPaintPanel() {
  const el = document.getElementById('landPanel'); if (!el || !landOn()) return;
  const active = document.activeElement, keep = active && active.dataset && active.dataset.act === 'landspot' && active.dataset.v;
  el.innerHTML = landPanelHtml();
  if (typeof sceneOutSet === 'function') sceneOutSet('landOut', landOutHtml());
  if (typeof paintEventArt === 'function') paintEventArt();
  if (roomOn()) { el.scrollTop = 0; return; }
  if (keep && landIdle()) {
    const row = Array.from(el.querySelectorAll('[data-act="landspot"]')).find(b => b.dataset.v === keep);
    if (row) row.focus({ preventScroll: true });
  }
  if (!landIdle()) el.scrollTop = 0;
}
// Pointing at a name or reaching it with Tab picks out the same thing as pointing at the picture.
function landLight(id) {
  const sc = landOn(); if (!sc || sc.hover === id) return;
  sc.hover = id;
  if (roomOn()) {
    const spot = id && roomSpots(roomView()).find(s => s.id === id);
    for (const row of document.querySelectorAll('#landPanel [data-act="evopt"], #landPanel [data-exit]')) {
      row.classList.toggle('lit', !!spot && (row.dataset.exit || row.dataset.v) === String(spot.opt));
    }
  } else for (const row of document.querySelectorAll('#landPanel [data-act="landspot"]')) row.classList.toggle('lit', row.dataset.v === id);
}
function landPointName(e) {
  const sc = landOn(); if (!sc) return;
  if (roomOn()) {
    const button = e.target.closest('[data-act="evopt"]');
    const spot = button && roomSpots(roomView()).find(s => s.opt === +button.dataset.v);
    landLight(spot ? spot.id : null);
    return;
  }
  const row = e.target.closest('[data-act="landspot"]');
  landLight(row ? row.dataset.v : null);
}

// Called whenever the province is laid out afresh (renderWilds, in province.js).
function landRender() {
  const box = document.getElementById('land'), wilds = document.getElementById('wilds'), sc = landOn(); if (!box || !wilds) return;
  if (sc && (!G.field || !landScene(sc.name))) prov.scene = null;
  const on = !!landOn();
  wilds.classList.toggle('scene', on); box.hidden = !on;
  if (!on) return;
  const panel = document.getElementById('landPanel');
  if (panel && !panel._wired) {
    panel._wired = true;
    panel.addEventListener('mouseover', landPointName);
    panel.addEventListener('focusin', landPointName);
    const clear = () => landLight(null);
    panel.addEventListener('mouseleave', clear);
    panel.addEventListener('focusout', clear);
  }
  const cv = document.getElementById('landCanvas');
  if (cv && !cv._wired) {
    cv._wired = true;
    cv.addEventListener('mousemove', e => { const s2 = landOn(); if (!s2) return; const p = landPoint(cv, e), s = landIdle() ? landAt(p.x, p.y) : null; landLight(s ? s.id : null); cv.style.cursor = s ? 'var(--cur-hand)' : ''; });
    cv.addEventListener('mouseleave', () => landLight(null));
  }
  if (cv) cv.setAttribute('aria-label', $t('lands.landRender.v_a_picture_of_the_place', { v: roomOn() ? roomTitle() : sc.name }));
  landPaintPanel();
}
// Painted at every frame of the province while a place is open (provFrame, in province.js).
function landDraw(T) {
  const sc = landOn(), cv = document.getElementById('landCanvas'); if (!sc || !cv) return;
  const L = landScene(sc.name); if (L) { drawPlace(cv, T, L.key); if (typeof sceneShade === 'function') sceneShade(cv, cv.width / 590, true); }
}

// ---------- what the painters share ----------
// A filled round of leaves, of shade or of anything else, a row at a time.
function landBlob(R, cx, cy, rx, ry, c) { for (let dy = -ry; dy <= ry; dy++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry)))); if (w > 0) R(cx - w, cy + dy, w * 2, 1, c); } }
// A bough from one point to another, tapering.
function landLimb(R, x0, y0, x1, y1, w0, w1, c, cd, cl) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  for (let i = 0; i <= n; i++) { const k = i / n, w = Math.max(1, Math.round(w0 + (w1 - w0) * k)), x = Math.round(x0 + (x1 - x0) * k - w / 2), y = Math.round(y0 + (y1 - y0) * k - w / 2); R(x, y, w, w, c); if (w > 3) { R(x, y + w - 2, w, 2, cd); R(x, y, w, 1, cl); } }
}
// The shadow a thing throws on open ground, from its foot (x to x + w along y, the thing h high): away from the sun and
// toward you, short at noon and long when the sun is low, faint under cloud and gone after dark. It lies on the
// ground and is no part of the thing: so it is painted before the thing, and before whatever stands nearer.
function landCast(E, x, y, w, h, k) {
  const { sky, wx } = E, a = (0.13 + sky.shadow.len * 0.008) * (1 - Math.min(1, wx.over || 0) * 0.75) * (k || 1) * landBy(sky.night, 0.5);
  if (!sky.sun || a < 0.02) return;
  const c = E.ctx(), len = Math.round((2 + sky.shadow.len) * (0.4 + h / 60)), dx = sceneSun * Math.round(len * (0.5 + sceneLow * 1.4)), dy = Math.max(2, Math.round(len * 0.34));
  c.fillStyle = `rgba(30,26,12,${a.toFixed(3)})`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w + dx, y + dy); c.lineTo(x + dx, y + dy); c.closePath(); c.fill();
}
// And the shadow of a tree, whose head is rx across and stands h over its foot at x, y: a round of shade lying where
// the head's shadow falls, and the line of the trunk's to it.
function landCastTree(E, x, y, rx, h, k) {
  const { sky, wx } = E, a = (0.13 + sky.shadow.len * 0.008) * (1 - Math.min(1, wx.over || 0) * 0.75) * (k || 1) * landBy(sky.night, 0.5);
  if (!sky.sun || a < 0.02) { E.R(x - (rx >> 1), y - 1, rx, 2, 'rgba(0,0,0,.14)'); return; }
  const c = E.ctx(), len = Math.round((2 + sky.shadow.len) * (0.4 + h / 60)), dx = sceneSun * Math.round(len * (0.5 + sceneLow * 1.4)), dy = Math.max(2, Math.round(len * 0.34)), ry = Math.max(2, Math.round(rx * 0.26));
  c.fillStyle = `rgba(30,26,12,${a.toFixed(3)})`; c.beginPath(); c.moveTo(x - 1, y); c.lineTo(x + 2, y); c.lineTo(x + 2 + dx, y + dy); c.lineTo(x - 1 + dx, y + dy); c.closePath(); c.fill();
  for (let q = -ry; q <= ry; q++) { const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (q * q) / (ry * ry)))); if (hw > 0) c.fillRect(x + dx - hw, y + dy + q, hw * 2, 1); }
}
// The ground of a place nearest to you, from y down: a little deeper toward the foot of the picture.
// (it was called by the name of what tells the walker where he ends, landNear, further down this script; of two
// things declared by one name the later is the one that is called, so this one painted nothing until it had a name of its own)
function landFoot(E, y) {
  const c = E.ctx(), near = Math.max(y, 152);
  E.bare(() => { const n = c.createLinearGradient(0, near, 0, 190); n.addColorStop(0, 'rgba(34,26,8,0)'); n.addColorStop(1, 'rgba(34,26,8,.13)'); c.fillStyle = n; c.fillRect(0, near, 590, 190 - near); });
}
// The air over open ground that begins at y: its far edge gone pale with the distance, and on a day of sun and cloud
// the shadows of the clouds going over it with the wind. o: far (how many dots down the pale goes), clouds (false
// for ground that is under trees or between walls), to (where the place lays its own near ground over this: the
// shadows keep above it; with none said the ground goes to the foot of the picture, and is deeper there: landNear).
function landAir(E, y, o) {
  o = o || {};
  const { sky, wx, T } = E, c = E.ctx(), day = 1 - sky.night, over = Math.min(1, wx.over || 0), far = o.far === undefined ? 14 : o.far, y1 = o.to || 190;
  if (!o.to) landFoot(E, y);
  E.bare(() => {
    if (far > 0) { const g = c.createLinearGradient(0, y, 0, y + far); g.addColorStop(0, `rgba(228,236,226,${(0.08 + 0.26 * day).toFixed(3)})`); g.addColorStop(1, 'rgba(228,236,226,0)'); c.fillStyle = g; c.fillRect(0, y, 590, far); }
    if (o.clouds === false || day < 0.55 || over > 0.55 || (wx.rain || 0) > 0.2 || E.snow > 0.3) return;
    const run = sceneRun('cloud', T, 2.2 + (wx.gust || 0) * 9), a = 0.085 * (day - 0.55) / 0.45 * (1 - over / 0.55), h = y1 - y;
    for (let i = 0; i < 3; i++) { const rx = 62 + i * 21, ry = Math.max(3, Math.min(Math.round(rx * 0.15), (h >> 1) - 2)), cx = ((run + i * 263) % (590 + rx * 2)) - rx, cy = y + ry + 3 + Math.round((h - ry * 2 - 6) * (0.18 + i * 0.3));
      for (const [s, al] of [[1, 0.5], [0.72, 0.5]]) { c.fillStyle = `rgba(26,34,30,${(a * al).toFixed(3)})`; const qy = Math.max(1, Math.round(ry * s)); for (let q = -qy; q <= qy; q++) { const hw = Math.round(rx * s * Math.sqrt(Math.max(0, 1 - (q * q) / (qy * qy)))); if (hw > 0 && cy + q >= y) c.fillRect(Math.round(cx - hw), cy + q, hw * 2, 1); } } }
  });
}
// What of a place never moves and is a great deal to paint, its mountain or its cliff, is painted once and kept on a
// canvas of its own (as the hills are: sceneKeep, in yard.js), and laid down from there: key says which picture it
// is, and whatever it changes with (the season, the side the sun is on, how its story stands). It is for what stands
// behind the ground: what is kept says nothing of where its foot is, and nobody is ever behind it. Where the
// picture is not being painted plainly (a tool that only counts what is painted) it is painted as it stands.
const landKeeps = new Map();
function landKept(E, key, y0, h, paint) {
  const c = E.ctx(), S = scenePx(c);
  if (!S) return paint(E.R);
  const id = key + '|' + S;
  let cv = landKeeps.get(id);
  if (!cv) { const made = sceneKeep(590, h, S, y0), kc = made[1]; paint((x, y, w, hh, col) => { kc.fillStyle = col; kc.fillRect(Math.round(x), Math.round(y), w, hh); }); cv = made[0]; if (landKeeps.size >= 4) landKeeps.delete(landKeeps.keys().next().value); landKeeps.set(id, cv); }
  sceneLay(c, cv, 0, y0, S);
}
// A rib of rock, or a whole peak: from its top at x, y0 down to y1, w0 across at the top and w1 at the foot. The
// light is on the side the sun is and the rest stands in its own shade, the two meeting along an edge that wanders
// as it comes down; cracks run with the fall of it and ledges lie across it. pal is its colours, the brightest
// first: [edge of light, lit, between, shade, deep]. o: lean (dots sideways for each dot down), ridge (how far past
// the middle the lit side goes), pow (1 a straight side, more than 1 a foot that spreads), cracks and ledges (how
// many of them: 1 as they come), rough (how far its sides stand out and in: 1 as they come), snow (down to which
// row it lies, and further in its gullies: snowRun).
function landRib(R, x, y0, y1, w0, w1, pal, seed, sun, o) {
  o = o || {};
  const HI = pal[0], LIT = pal[1], MID = pal[2], DARK = pal[3], DEEP = pal[4], n = Math.max(1, y1 - y0), lean = o.lean || 0, ridge = o.ridge === undefined ? 0.12 : o.ridge, pw = o.pow || 1, H = (a, b) => wildHash(a, b, seed);
  const rough = o.rough === undefined ? 1 : o.rough, edge = (y, s) => { const a = H(y >> 3, s), b = H((y >> 3) + 1, s), t = (y & 7) / 8; return a + (b - a) * (t < 0.7 ? t * 0.3 : 0.21 + (t - 0.7) * 2.63) - 0.5 + (H(y >> 4, s + 40) > 0.62 ? 0.3 : 0); };      // (how far a side stands out or in at this row: in shoulders eight rows high, each going out slowly and cut back under)
  const cracks = [], nc = Math.round((o.cracks === undefined ? 1 : o.cracks) * (2 + (w0 + w1) / 30));
  for (let i = 0; i < nc; i++) { const ya = y0 + Math.round(H(i, 1) * n * 0.82); cracks.push([H(i, 3) < 0.5 ? 0 : 1, 0.07 + H(i, 4) * 0.86, ya, Math.min(y1, ya + Math.round((0.06 + H(i, 2) * H(i, 14) * 0.6) * n)), H(i, 5)]); }
  const ledges = [], nl = Math.round((o.ledges === undefined ? 1 : o.ledges) * n * (w0 + w1) / 5200);
  for (let i = 0; i < nl; i++) ledges.push([y0 + 4 + Math.round(H(i, 6) * (n - 8)), H(i, 7) < 0.5 ? 0 : 1, H(i, 8), 4 + Math.round(H(i, 11) * 10)]);
  const snow = o.snow === undefined ? -999 : o.snow, run = o.snowRun || 16, segs = Math.max(5, Math.min(30, Math.round(w1 / 7)));
  const tongue = j => snow + Math.round((0.55 * H(j >> 2, 12) + 0.3 * H(j >> 1, 15) + 0.15 * H(j, 16) - 0.4) * run);
  let zig = 0;
  for (let y = y0; y < y1; y++) {
    const k = (y - y0) / n, w = w0 + (w1 - w0) * Math.pow(k, pw), amp = rough * Math.min(9, 1 + w * 0.07), cx = Math.round(x + lean * (y - y0));
    const xl = Math.round(cx - w / 2 - edge(y, 17) * amp * 2 + (H(y, 9) - 0.5) * 1.6), xr = Math.max(xl + 2, Math.round(cx + w / 2 + edge(y, 18) * amp * 2 + (H(y, 19) - 0.5) * 1.6)), hw = (xr - xl) / 2;
    if (y % 3 === 0) zig = Math.max(-4, Math.min(4, zig + Math.round((H(y, 10) - 0.5) * 2.8)));
    const rx = Math.max(xl + 1, Math.min(xr - 1, Math.round((xl + xr) / 2 + sun * ridge * hw) + (hw > 5 ? zig : 0)));
    const la = sun > 0 ? xl : rx, lb = sun > 0 ? rx : xr, sa = sun > 0 ? rx : xl, sb = sun > 0 ? xr : rx;
    R(la, y, lb - la, 1, LIT); R(sa, y, sb - sa, 1, DARK);
    if (lb - la > 3) R(sun > 0 ? rx - 2 : rx, y, 2, 1, HI); if (sb - sa > 4) R(sun > 0 ? sb - 2 : sa, y, 2, 1, DEEP);
    for (const c of cracks) if (y >= c[2] && y < c[3]) { const fa = c[0] ? sa : la, fw = c[0] ? sb - sa : lb - la; if (fw < 7) continue; R(fa + 1 + Math.round(c[1] * (fw - 4)) + (H(y >> 2, c[2]) > 0.68 ? 1 : 0), y, c[4] > 0.62 ? 2 : 1, 1, c[0] ? (c[4] > 0.3 ? DEEP : MID) : (c[4] > 0.3 ? MID : HI)); }
    for (const l of ledges) if (y === l[0] || y === l[0] + 1) { const fa = l[1] ? sa : la, fw = l[1] ? sb - sa : lb - la, len = Math.min(l[3], fw - 6); if (len < 3) continue; const lx = fa + 2 + Math.round(l[2] * (fw - len - 4)); if (y === l[0]) R(lx, y, len, 1, l[1] ? MID : HI); else R(lx + 1, y, len, 1, l[1] ? DEEP : MID); }
    if (y < snow + run) for (let j = 0; j < segs; j++) { const ty = tongue(j); if (y >= ty) continue; const fwL = lb - la, fwS = sb - sa, low = y > ty - 3;
      if (fwL > 1) R(la + Math.floor(j * fwL / segs), y, Math.max(1, Math.ceil(fwL / segs)), 1, low ? '#dfe6ee' : '#f6f8fb'); if (fwS > 1) R(sa + Math.floor(j * fwS / segs), y, Math.max(1, Math.ceil(fwS / segs)), 1, low ? '#a9b6c8' : '#c6d0de'); }
  }
}
// The rock of the fells, the brightest of it first (for landRib and landRock): warm where the sun is on it, cold in its own shade.
const LAND_ROCK = ['#dcd6c8', '#b9b4a8', '#909196', '#666e7c', '#474e5c'];
// Shingle, or scree: the ground from y down for h rows, in stones of every size, each lit on top and dark under it;
// and deeper toward the foot of the picture.
function landShingle(E, y, h, base, cols) {
  const R = E.R;
  R(0, y, 590, h, base);
  for (let i = 0; i < Math.round(h * 9.6); i++) { const px = (i * 97 + 13) % 588, py = y + 2 + Math.round(wildHash(i, 8, 281) * (h - 4)), pw = 2 + (i % 4), tall = i % 5 === 0 ? 1 : 0;
    R(px, py, pw, 1 + tall, cols[i % cols.length]); if (i % 3 === 0) R(px, py + 1 + tall, pw, 1, 'rgba(20,24,30,.3)');
    if (i % 7 === 0 && py > y + h * 0.3) { R(px - 1, py - 1, pw + 3, 3, cols[0]); R(px - 1, py - 1, pw + 2, 1, cols[1]); R(px, py + 2, pw + 2, 1, 'rgba(20,24,30,.35)'); } }
  landFoot(E, y);
}
// Mist lying on wet ground, from y down for h rows: thick at either end of the day and in autumn, thin at noon and
// in a wind, and going over slowly.
function landMist(E, y, h) {
  const { R, T, sky, wx } = E, c = E.ctx(), a = (0.05 + 0.09 * Math.max(landAfter(sky.night, 0.15), sceneLow > 0.6 ? (sceneLow - 0.6) * 2.5 : 0) + (E.season === 2 ? 0.03 : 0)) * (1 - 0.6 * Math.min(1, (wx.gust || 0) * 2));
  for (let q = 0; q < 9; q++) { const mx = Math.round(((q * 97 + T * (2 + (q % 3))) % 760) - 80), my = y + (q * 13) % h, mr = 44 + (q % 3) * 22; c.globalAlpha = a; landBlob(R, mx, my, mr, 4, '#cfdad2'); landBlob(R, mx + 8, my - 1, Math.round(mr * 0.6), 2, '#e4ece6'); }
  c.globalAlpha = 1;
}
// Still water lying from y0 down to y1, once its own colour is laid: the sky on the far of it, pale, and the dark
// of the near.
function landMere(E, y0, y1, frozen) {
  const c = E.ctx(), g = c.createLinearGradient(0, y0, 0, y0 + 24), n = c.createLinearGradient(0, y1 - 20, 0, y1);
  g.addColorStop(0, frozen ? 'rgba(236,244,248,.4)' : `rgba(188,214,206,${(0.3 * (1 - E.sky.night * 0.7)).toFixed(3)})`); g.addColorStop(1, 'rgba(188,214,206,0)'); c.fillStyle = g; c.fillRect(0, y0, 590, 24);
  n.addColorStop(0, 'rgba(8,18,14,0)'); n.addColorStop(1, 'rgba(8,18,14,.3)'); c.fillStyle = n; c.fillRect(0, y1 - 20, 590, 20);
}
// The wood across a marsh, at the foot of the hills: a far line of alders gone pale in their own mist, and a nearer
// one dark over it, standing in clumps, with the light along its tops.
function landCarr(E, seed) {
  const R = E.R, SE = E.season, far = SE === 3 ? '#6e7672' : SE === 2 ? '#6f7a56' : '#557a5e', near = SE === 3 ? '#4a4e44' : SE === 2 ? '#4f5a36' : '#34503a', top = shade(near, 1.3);
  for (let x = 0; x < 590; x += 5) { const y = 108 - Math.round(wildHash(x, 3, seed) * 4 + wildHash(x >> 5, 6, seed) * 6); R(x, y, 5, 122 - y, far); }
  for (let x = 0; x < 590; x += 3) { const h = wildHash(x, 2, seed), y = 114 - Math.round(h * 4 + wildHash(x >> 4, 5, seed) * 6); R(x, y, 3, 124 - y, near); if (h > 0.6) R(x, y, 3, 1, top); }
}
// Greywood standing behind a place: a far rank of firs gone blue with the distance, the dark under the trees, and a
// nearer rank over it, each tree in tiers with the light down one side. It is kept as a picture while the air is
// still, and painted tree by tree, each going over, in a wind. o: h (how tall the near rank is), key (the place's
// own name for its wood), skip(tx, i) (true where a tree of the near rank is felled, or the place paints its own).
function landGreywood(E, o) {
  const { T, wx } = E, SE = E.season, sun = sceneSun, gust = wx.gust || 0, h0 = o.h || 36, snowy = E.snow > 0.3, far = SE === 3 ? '#66746e' : '#44685a', pal = SE === 3 ? ['#2c3a30', '#3a4a3a', '#4c5c4c'] : ['#22462c', '#2f5a36', '#43804a'];
  const paint = (R, wind) => {
    for (let i = 0; i < 50; i++) { const tx = i * 12 + (i * 5) % 7, h = Math.round(h0 * 0.7) + (i * 11) % 14; for (let q = 0; q < h; q += 2) { const w = Math.max(1, Math.round((q / h) * 6)); R(tx - w, 122 - h + q, w * 2, 2, far); } }
    R(0, 114, 590, 12, pal[0]);
    for (let i = 0; i < 40; i++) { const tx = i * 15 + (i * 7) % 9, h = h0 + (i * 13) % 26; if (o.skip && o.skip(tx, i)) continue; landPine(R, tx + 4, 127, h, pal, sun, wind ? Math.sin(T * 1.1 + i) * gust * 2 : 0, snowy); }
  };
  if (gust < 0.03) landKept(E, 'greywood|' + o.key + '|' + h0 + '|' + SE + '|' + sun + '|' + snowy, 44, 84, R => paint(R, false)); else paint(E.R, true);
}
// The ground of a clearing in Greywood, from 124 down: its grass, ragged where the wood begins and dark there with
// the shade of the trees, the lie of it lighter and darker, needles and cones fallen along the wood's edge, grass
// standing in it, and bracken at either side of what the place has in its middle (o.clear: [x0, x1], between which
// none grows).
function landGlade(E, grass, o) {
  const { R, T, wx } = E, c = E.ctx(), SE = E.season, gust = wx.gust || 0, grassD = shade(grass, 0.8), grassL = shade(grass, 1.14), fern = SE === 3 ? '#8a6a3a' : SE === 2 ? '#a07a34' : '#4a7a3a', fernL = shade(fern, 1.25);
  E.bare(() => {
    R(0, 124, 590, 66, grass); landFringe(E, 124, grassD, 4, true);
    const g = c.createLinearGradient(0, 124, 0, 144); g.addColorStop(0, 'rgba(8,26,12,.36)'); g.addColorStop(1, 'rgba(8,26,12,0)'); c.fillStyle = g; c.fillRect(0, 124, 590, 20);      // the shade of the wood, lying along its edge
    for (let i = 0; i < 10; i++) landBlob(R, 30 + (i * 149) % 540, 142 + (i * 23) % 40, 36 + (i % 3) * 16, 4, i % 2 ? 'rgba(255,250,200,.06)' : 'rgba(20,40,10,.07)');
    for (let i = 0; i < 40; i++) R((i * 113 + 9) % 586, 125 + (i * 7) % 8, 2 + (i % 3), 1, i % 3 ? '#6a5236' : '#8a6e48');
    for (let i = 0; i < 70; i++) { const gx = (i * 197 + 5) % 586, gy = 134 + Math.round(wildHash(i, 9, 52) * 51), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, grassD); R(gx + 2 + sw, gy - 5, 1, 6, grassL); }
    for (let i = 0; i < 14; i++) { const fx = (i * 151 + 40) % 570, fy = 138 + (i * 17) % 22; if (fx > o.clear[0] && fx < o.clear[1]) continue; R(fx - 1, fy - 5, 2, 5, fern); for (const d of [-1, 1]) [[2, -4], [4, -6], [6, -6], [8, -4], [10, -2]].forEach(([ox, oy], q) => { R(fx + d * ox - (d < 0 ? 2 : 0), fy + oy, 2, q < 3 ? 3 : 2, (d < 0) === (sceneSun > 0) && q > 0 ? fernL : fern); }); }      // bracken, each frond arching over
  });
}
// The lie of a meadow, laid over its grass from y0 down to y1: lighter where it rises and darker in the damp of it,
// and what flowers in it by the season (o.flowers: false for none; o.seed: which meadow it is).
function landLea(E, y0, y1, o) {
  const R = E.R, SE = E.season, h = y1 - y0, n = Math.round(h / 4), seed = o.seed;
  E.bare(() => {
    for (let i = 0; i < n; i++) landBlob(R, 40 + Math.round(wildHash(i, 1, seed) * 510), y0 + 5 + Math.round(wildHash(i, 2, seed) * (h - 9)), 34 + (i % 3) * 18, 3 + (i % 2), i % 2 ? 'rgba(255,250,200,.07)' : 'rgba(30,40,10,.07)');
    if (o.flowers !== false && SE < 2) for (let i = 0; i < n * 6; i++) { if (wildHash(i >> 2, 5, seed) < 0.5) continue; const fx = Math.round((wildHash(i >> 2, 3, seed) * 540) + wildHash(i, 6, seed) * 44), fy = y0 + 4 + Math.round(wildHash(i >> 2, 4, seed) * (h - 12) + wildHash(i, 7, seed) * 7); R(fx, fy, 1, 1, SE === 0 ? (i % 3 ? '#f4f0e0' : '#f2e08a') : (i % 4 === 0 ? '#c8342a' : i % 4 === 1 ? '#f2e08a' : '#e8e2f0')); }
  });
}
// The sun's road on water that lies from y down for h rows: a path of light under the sun, or under the moon, broken
// into glints that come and go, and wider toward you. Like the crests of the waves it is painted once the water is
// said (E.water), and so holds its place on the moving water.
function landGlitter(E, y, h) {
  const { R, T, sky, wx } = E, c = E.ctx(), src = sky.sun || sky.moon, over = Math.min(1, wx.over || 0);
  if (!src || over > 0.6) return;
  const k = (sky.sun ? 0.85 : 0.5) * (1 - over / 0.6), col = sky.sun ? '#fff4c8' : '#dfe8f4';
  for (let r = 0; r < h; r++) for (let j = 0, n = 1 + (r >> 2); j < n; j++) { const ph = Math.sin(T * (2 + (r % 5) * 0.4) + r * 1.7 + j * 2.3); if (ph < 0.1) continue; const half = 3 + Math.round(r * 0.5); c.globalAlpha = k * ph * (0.5 + 0.5 * r / h); R(Math.round(src[0] - half + wildHash(r, j, 77) * half * 2) - 2, y + r, 3 + (r % 3), 1, col); }
  c.globalAlpha = 1;
}
// A pine with its foot at x, y, h high: its boughs in tiers, each darker underneath and lit along the side the sun
// is, and its top furthest over in a wind (sway: how far, in dots). pal: [under, bough, lit]; with snow lying, a
// little of it on each tier.
function landPine(R, x, y, h, pal, sun, sway, snow) {
  const tr = Math.max(2, Math.round(h * 0.12)), n = Math.max(3, Math.round(h / 6)), step = (h - tr) / n;
  R(x, y - tr - 1, 2, tr + 1, '#3a2416'); R(sun > 0 ? x : x + 1, y - tr - 1, 1, tr + 1, '#5a3c26');
  for (let t = 0; t < n; t++) { const top = Math.round(y - h + t * step), th = Math.ceil(step) + 2, wt = 2 + ((t + 1) / n) * h * 0.2 + ((t * 7 + x) % 3) - 1, off = Math.round((sway || 0) * (1 - t / n));
    for (let r = 0; r < th; r++) { const half = Math.max(1, Math.round(1 + ((r + 1) / th) * wt)), yy = top + r, xa = x + 1 - half + off; if (yy >= y - 1) break;
      R(xa, yy, half * 2, 1, r >= th - 2 ? pal[0] : pal[1]); if (r < th - 1 && half > 1) R(sun > 0 ? xa : xa + half * 2 - 2, yy, half > 3 ? 2 : 1, 1, pal[2]);
      if (snow && r === 0 && t > 0) R(xa + 1, yy, Math.max(1, half * 2 - 2), 1, '#eef3f9'); } }
  R(x + Math.round(sway || 0), y - h - 1, 1, 2, pal[1]);
}
// A tree in leaf with its foot at x, y, h high: its trunk, and a head of leaves in rounds with the light on the
// side the sun is and on top; in winter its bare boughs. pal: [shade, leaf, light]; sway: how far the head goes over.
// o: trunk (how much of its height is trunk), wide and round (how wide and how deep its head is), bare, bark.
function landTree(R, x, y, h, pal, sun, sway, o) {
  o = o || {};
  const tw = Math.max(2, Math.round(h / 14)), th = Math.round(h * (o.trunk || 0.42)), rx = Math.round(h * (o.wide || 0.36)), ry = Math.round((h - th) * (o.round || 0.62)), cy = y - th - Math.round(ry * 0.6), bark = o.bark || '#4a3524', sw = Math.round(sway || 0);
  for (let q = 0; q <= th + ry; q++) { const w = q < 4 ? tw + 2 - (q >> 1) : tw, off = Math.round(sw * (q / (th + ry)) * 0.6); R(x - (w >> 1) + off, y - q, w, 1, bark); R((sun > 0 ? x - (w >> 1) : x + w - (w >> 1) - 1) + off, y - q, 1, 1, shade(bark, 1.3)); }
  if (o.bare) { for (const [bx, by, l] of [[-1, 0.55, 0.9], [1, 0.62, 0.8], [-1, 0.8, 0.6], [1, 0.9, 0.55], [0, 1, 0.5]]) landLimb(R, x + sw, y - Math.round((th + ry) * by * 0.8), x + sw + Math.round(bx * rx * l), y - Math.round((th + ry) * by * 0.8) - Math.round(ry * l * 0.9), Math.max(1, tw - 1), 1, bark, shade(bark, 0.8), shade(bark, 1.3)); return; }
  const lobes = [[-0.55, 0.3, 0.56], [0.55, 0.28, 0.56], [-0.28, -0.25, 0.62], [0.3, -0.3, 0.6], [0, 0.1, 0.7], [0, -0.55, 0.5], [-0.75, 0, 0.36], [0.78, -0.02, 0.36]];
  for (const [lx, ly, lr] of lobes) landBlob(R, x + sw + Math.round(lx * rx), cy + Math.round(ly * ry) + 2, Math.round(lr * rx), Math.max(2, Math.round(lr * ry * 0.9)), pal[0]);
  for (const [lx, ly, lr] of lobes) landBlob(R, x + sw + Math.round(lx * rx), cy + Math.round(ly * ry), Math.round(lr * rx * 0.94), Math.max(2, Math.round(lr * ry * 0.8)), pal[1]);
  for (const [lx, ly, lr] of lobes) landBlob(R, x + sw + Math.round(lx * rx) - sun * Math.max(1, Math.round(rx * 0.1)), cy + Math.round(ly * ry) - Math.max(1, Math.round(ry * 0.16)), Math.round(lr * rx * 0.58), Math.max(1, Math.round(lr * ry * 0.36)), pal[2]);
}
// A boulder, or a low outcrop, standing at its foot (cx, foot), w across and h high: lit on top and down the side
// the sun is, dark under its far shoulder, with a crack in it. pal: [edge of light, lit, between, shade, deep].
function landRock(R, cx, foot, w, h, pal, seed, sun) {
  const hw0 = w / 2;
  for (let q = 0; q < h; q++) { const k = 1 - q / h, y = foot - h + q, half = Math.max(1, Math.round(hw0 * Math.pow(1 - Math.pow(k, 2.6), 0.5) + (wildHash(q, 3, seed) - 0.5) * 1.6)), xa = cx - half, lit = Math.max(1, Math.round(half * (0.9 - k * 0.3)));
    R(xa, y, half * 2, 1, q < 2 ? pal[1] : pal[2]); R(sun > 0 ? xa : xa + half * 2 - lit, y, lit, 1, q < 1 ? pal[0] : pal[1]); R(sun > 0 ? xa + half * 2 - Math.max(1, half >> 1) : xa, y, Math.max(1, half >> 1), 1, q > h * 0.45 ? pal[4] : pal[3]); }
  if (h > 5 && w > 8) { const kx = cx + Math.round((wildHash(seed, 1, 77) - 0.5) * hw0 * 0.6); for (let q = 2; q < h - 1; q++) R(kx + ((q >> 1) % 2), foot - h + q, 1, 1, pal[4]); }
  R(cx - Math.round(hw0) + 1, foot - 1, Math.round(w) - 2, 1, pal[4]);
}
// A bush at its foot (cx, foot), w across and h high: three rounds of leaf with the light on them, and what flowers
// on it (bloom: its colour, or nothing).
function landBush(R, cx, foot, w, h, pal, sun, bloom, seed) {
  const r = Math.max(2, Math.round(w / 3));
  for (const [ox, oy, k] of [[-0.3, 0, 1], [0.3, 0.06, 0.92], [0, -0.3, 0.86]]) { const bx = cx + Math.round(ox * w), by = foot - Math.round(h * 0.45) + Math.round(oy * h), rr = Math.max(2, Math.round(r * k)), ry = Math.max(2, Math.round(h * 0.45 * k)); landBlob(R, bx, by + 1, rr, ry, pal[0]); landBlob(R, bx, by, rr - 1, Math.max(1, ry - 1), pal[1]); landBlob(R, bx - sun, by - Math.max(1, ry >> 1), Math.max(1, Math.round(rr * 0.55)), Math.max(1, Math.round(ry * 0.3)), pal[2]); }
  if (bloom) for (let i = 0; i < Math.round(w * 0.7); i++) R(cx - Math.round(w * 0.55) + Math.round(wildHash(i, 1, seed || 5) * w * 1.1), foot - 2 - Math.round(wildHash(i, 2, seed || 5) * h * 0.8), 1, 1, bloom);
}
// A wall of dry stone seen from far off, along a line of points: three dots high, light along its top.
function landWall(R, pts, c) {
  for (let i = 1; i < pts.length; i++) { const [xa, ya] = pts[i - 1], [xb, yb] = pts[i]; for (let x = xa; x < xb; x += 2) { const y = Math.round(ya + (yb - ya) * (x - xa) / Math.max(1, xb - xa)); if (wildHash(x >> 1, 7, xa + ya) > 0.93) continue; R(x, y - 2, 2, 3, c); R(x, y - 2, 2, 1, shade(c, 1.22)); R(x, y + 1, 2, 1, 'rgba(0,0,0,.16)'); } }
}
// The open downs, from where the ground begins (122) down to the foot of the picture: turf in folds, one behind
// another, each light along its crest and dark in the hollow before it; heather in drifts in the hollows, in flower
// from midsummer; stones lying out; and sheep a long way off. All of it lies low and is walked over. o: seed (which
// downs), to (where the place's own near ground begins: the folds and the heather stop short of it), heath (false
// for none), clear (x0, x1: nothing grows between them below row y: the place's own ground), sheep (false for none),
// walls (field walls a long way off, each a line of points).
function landDowns(E, turf, o) {
  o = o || {};
  const R = E.R, SE = E.season, y0 = 122, y1 = o.to || 164, seed = o.seed || 1, turfD = shade(turf, 0.84), turfL = shade(turf, 1.13), H = (a, b) => wildHash(a, b, 5100 + seed);
  const heath = o.heath === false ? null : mixHex(['#8f7aa0', '#a678b0', '#94705c', '#746e6a'][SE], turf, 0.3), clear = o.clear || [0, 0, 999];
  E.bare(() => {
    R(0, y0, 590, 190 - y0, turf);
    const folds = Math.max(2, Math.round((y1 - y0) / 11));
    for (let b = 0; b < folds; b++) { const by = y0 + 1 + b * ((y1 - y0 - 4) / folds), th = 6 - Math.min(3, b);
      for (let x = 0; x < 590; x += 4) { const yy = Math.round(by + Math.sin(x * (0.011 + b * 0.004) + seed + b * 1.9) * (5 - b * 0.8) + Math.sin(x * 0.047 + b + seed) * 1.6); landRise(E, x, yy, th, b % 2 ? turf : turfL, shade(turf, 1.24 - b * 0.03)); if ((x >> 2) % 3 !== 1) R(x, yy + th, 4, 1, turfD); } }
    if (o.sheep !== false) for (let i = 0; i < 7; i++) { const sx = 30 + Math.round(H(i, 1) * 530), sy = y0 + 3 + Math.round(H(i, 2) * 9); if (sx > clear[0] - 40 && sx < clear[1] + 40) continue; R(sx, sy, 3, 2, '#f1ecdf'); R(H(i, 3) > 0.5 ? sx + 3 : sx - 1, sy, 1, 1, '#3a3430'); R(sx, sy + 2, 3, 1, 'rgba(0,0,0,.16)'); }
    if (heath) { const hD = shade(heath, 0.8), hL = shade(heath, 1.2), bloom = SE === 1 || SE === 2;
      for (let g = 0; g < 9; g++) { const gx = Math.round(H(g, 4) * 590), gy = y0 + 9 + Math.round(H(g, 5) * (y1 - y0 - 16)), n = 3 + Math.round(H(g, 6) * 4);
        for (let i = 0; i < n; i++) { const hx = gx + Math.round((H(g * 9 + i, 7) - 0.5) * 70), hy = gy + Math.round((H(g * 9 + i, 8) - 0.5) * 12), r = 5 + Math.round(H(g * 9 + i, 9) * 7); if (hy < y0 + 5 || hy > y1 - 3 || (hx + r > clear[0] && hx - r < clear[1] && hy > clear[2])) continue;
          landBlob(R, hx, hy, r, 2, hD); landBlob(R, hx - 1, hy - 1, r - 1, 1, heath); R(hx - r + 2, hy - 3, r, 1, heath); if (bloom) for (let q = 0; q < r; q += 2) R(hx - r + 3 + q * 2 - (q % 3), hy - 3 + (q % 2), 1, 1, hL); R(hx - r + 1, hy + 2, r * 2 - 2, 1, 'rgba(20,30,10,.16)'); } } }
    for (const w of o.walls || []) landWall(R, w, '#9a9484');
    for (let i = 0; i < 16; i++) { const rx = Math.round(H(i, 10) * 584), ry = y0 + 6 + Math.round(H(i, 11) * (y1 - y0 - 12)), rw = 3 + (i % 3) * 2; if (rx + rw > clear[0] && rx < clear[1] && ry > clear[2]) continue; R(rx, ry, rw, 2, '#a39d8c'); R(rx, ry - 1, rw - 1, 1, '#cfc9b6'); R(rx + 1, ry + 2, rw, 1, 'rgba(0,0,0,.18)'); }
  });
}
// Turf near to, from y down to the foot of the picture: the blades of it standing up over what is behind, light and
// dark in it, what flowers in it by the season (flowers: false for none), and deeper toward the foot of the picture.
function landTurf(E, y, turf, o) {
  o = o || {};
  const R = E.R, SE = E.season, turfD = shade(turf, 0.82), turfL = shade(turf, 1.14), h = 190 - y;
  E.bare(() => {
    R(0, y, 590, h, turf);
    landFringe(E, y, turfD, 4);
    for (let i = 0; i < h * 5; i++) R((i * 97 + 13) % 588, y + 3 + Math.round(wildHash(i, 8, 431) * (h - 5)), 3, 1, i % 3 ? turfD : turfL);
    for (let i = 0; i < h * 2; i++) { const gx = (i * 151 + 40) % 586, gy = y + 4 + Math.round(wildHash(i, 9, 432) * (h - 6)); R(gx, gy - 2, 1, 3, turfD); R(gx + 1, gy - 3, 1, 3, turfL); }
    if (o.flowers !== false && SE < 2) for (let i = 0; i < h * 2; i++) { const fx = (i * 131 + 40) % 586, fy = y + 4 + Math.round(wildHash(i, 7, 433) * (h - 6)), c = SE === 0 ? (i % 3 ? '#f4f0e0' : '#f2e08a') : (i % 4 === 0 ? '#c8342a' : i % 4 === 1 ? '#f2e08a' : '#e8e2f0'); R(fx, fy, i % 5 === 0 ? 2 : 1, 1, c); }
  });
  landFoot(E, y);
}
// A great stone, set up on end or laid across: its top left corner at x, y, w across and h high, its sides rough and
// never quite straight; lit along the top and down the side the sun is, dark down the other and underneath; pitted,
// with lichen on it and moss low down. pal: [light, stone, dark, deep]. o: lean (how far its head stands to one side
// of its foot), taper (how much narrower its head is than its foot, each side), flat (it lies across: the light is
// on its top and its ends are its sides).
function landStone(R, x, y, w, h, pal, seed, sun, o) {
  o = o || {};
  const lean = o.lean || 0, taper = o.taper || 0, H = (a, b) => wildHash(a, b, 5200 + seed);
  for (let q = 0; q < h; q++) { const k = h > 1 ? q / (h - 1) : 1, ox = Math.round(lean * (1 - k)), cut = q < 2 ? 2 - q : q > h - 2 && o.flat ? 1 : 0, inL = Math.max(0, Math.round(taper * (1 - k) + (H(q >> 1, 1) - 0.5) * 1.8)) + cut, inR = Math.max(0, Math.round(taper * (1 - k) + (H(q >> 1, 2) - 0.5) * 1.8)) + cut, xa = x + ox + inL, ww = w - inL - inR; if (ww < 1) continue;
    const e = Math.max(1, Math.round(ww * (o.flat ? 0.06 : 0.18))), e2 = Math.max(1, Math.round(ww * (o.flat ? 0.08 : 0.26)));
    R(xa, y + q, ww, 1, o.flat ? (q < Math.max(2, h * 0.22) ? pal[0] : q >= h - Math.max(2, Math.round(h * 0.28)) ? pal[2] : pal[1]) : pal[1]);
    R(sun > 0 ? xa : xa + ww - e, y + q, e, 1, pal[0]); R(sun > 0 ? xa + ww - e2 : xa, y + q, e2, 1, o.flat && q < 2 ? pal[1] : pal[2]);
    if (!o.flat && q < 2) R(xa + 1, y + q, Math.max(1, ww - 2), 1, pal[0]); }
  const n = Math.round(w * h / 70);
  for (let i = 0; i < n; i++) { const px = x + 2 + Math.round(H(i, 3) * Math.max(1, w - 5)), py = y + 3 + Math.round(H(i, 4) * Math.max(1, h - 6)), kind = i % 5; if (kind < 2) { R(px, py, 1, 2 + (i % 3), pal[2]); if (i % 2) R(px + 1, py + 1, 1, 2, pal[2]); } else if (kind === 2) R(px, py, 2, 1, pal[3]); else R(px, py, 2 + (i % 2), 1 + (i % 2), kind === 3 ? '#c9a23a' : '#b9c0a0'); }
  if (!o.flat && h > 14) for (let i = 0; i < Math.round(w * 0.6); i++) R((sun > 0 ? x + w - 1 - (i % Math.max(1, Math.round(w * 0.5))) : x + (i % Math.max(1, Math.round(w * 0.5)))), y + h - 1 - Math.round(H(i, 5) * 5), 1, 1 + (i % 2), i % 2 ? '#6f8a44' : '#8aa04a');
}
// A thorn tree of the open downs, bent by the wind that is always on it: its foot at x, y, h high, its head lean dots
// over to one side. White with may in spring, in leaf all summer, red with haws in autumn, and bare in winter.
function landThorn(E, x, y, h, lean) {
  const R = E.R, SE = E.season, sw = lean + Math.round(Math.sin(E.T * 1.3 + x) * (E.wx.gust || 0) * 2), pal = SE === 2 ? ['#5a5a2a', '#7a7434', '#9a8e42'] : SE === 0 ? ['#4a6a34', '#64883e', '#86a650'] : ['#3c5a2e', '#527a38', '#6f9646'];
  const th = Math.round(h * 0.5), rx = Math.round(h * 0.5), ry = Math.round((h - th) * 0.5), cy = y - th - Math.round(ry * 0.6);
  landCastTree(E, x, y, Math.round(h * 0.4), h);
  E.stands(y);
  landTree(R, x, y, h, pal, sceneSun, sw, { trunk: 0.5, wide: 0.5, round: 0.5, bare: SE === 3, bark: '#4a3a2c' });
  if (SE === 0 || SE === 2) for (let i = 0; i < Math.round(h * 0.5); i++) { const a = wildHash(i, 1, x) * Math.PI * 2, r = Math.sqrt(wildHash(i, 2, x)); R(x + sw + Math.round(Math.cos(a) * rx * r * 0.9), cy + Math.round(Math.sin(a) * ry * r * 0.8), 1, 1, SE === 0 ? '#f6f2ea' : '#b8342a'); }
  E.stands();
}
// Somebody sitting on the ground, feet at x, y, facing d: painted by the hand that paints whoever stands
// (yardPerson, in yard.js: who he is, his head and the line round him are that painter's). His arm is on his knee,
// or out to where o.hand says his hand is (from where he sits and the way he faces: bent at the elbow, where that is
// near him); and what else the scene has on him or in that hand is said as he is asked for (o.on, which is handed
// the two brushes and that arm, as yardPerson's is), and is of him.
function landSitter(R, x, y, d, o) {
  const k = personKind(o), skin = k.skin, skinD = shade(skin, 0.76), tc = k.tc, tcD = shade(tc, 0.72), leather = '#6b4526';
  const P = (px, py, w, h, c) => sprPut(d > 0 ? x + px : x - px - w, y + py, w, h, c, 1), A = (px, py, w, h, c) => sprPut(d > 0 ? x + px : x - px - w, y + py, w, h, c, 0);
  _spr.n = 0;
  R(x - 8, y - 1, 18, 2, 'rgba(0,0,0,.2)');
  P(-1, -5, 10, 4, skinD); P(8, -7, 3, 6, skin); P(8, -2, 5, 2, leather); A(11, -2, 2, 1, skin); A(8, -4, 3, 1, leather);      // legs out before him, knees a little up, and his sandal
  P(-6, -7, 8, 7, tc); A(-6, -6, 2, 6, tcD); A(-5, -1, 7, 1, shade(tc, 0.6)); A(2, -5, 1, 4, shade(tc, 0.85));                    // what he sits on: the tunic goes down to the ground under him, and out a little behind
  P(-4, -19, 6, 1, tc); P(-5, -18, 8, 13, tc); A(-5, -18, 2, 13, tcD); A(-5, -6, 8, 1, shade(tc, 0.85)); A(-1, -19, 2, 1, skin); A(-5, -10, 6, 1, leather);      // his tunic, and his belt
  if (o.thin) A(-5, -18, 1, 14, 'rgba(0,0,0,.25)');
  personHead((hx, hy, w, h, c) => P(o.turn ? -hx - w - 1 : hx - 1, hy + 9, w, h, c), (hx, hy, w, h, c) => A(o.turn ? -hx - w - 1 : hx - 1, hy + 9, w, h, c), o, k);      // (o.turn: looking back over his shoulder at somebody)
  const arm = (hx, hy) => {
    const near = Math.hypot(hx - 1, hy + 17) < 9, ey = near ? -12 : -17;                                                           // (his elbow, at his side)
    if (near) { P(1, -17, 2, 5, tc); A(1, -13, 2, 1, tcD); }
    const n = Math.max(Math.abs(hx - 1), Math.abs(hy - ey), 1), cuff = near ? -1 : Math.min(n - 1, Math.max(2, Math.round(n * 0.34)));
    for (let i = 0; i <= n; i++) P(Math.round(1 + (hx - 1) * i / n), Math.round(ey + (hy - ey) * i / n), 2, 2, i <= cuff ? tc : skin);
    A(hx, hy + 1, 2, 1, skinD);
  };
  A(0, -17, 1, 4, tcD);
  if (o.hand) arm(o.hand[0], o.hand[1]);
  else { P(1, -17, 2, 4, tc); P(1, -13, 2, 5, skin); A(1, -13, 2, 1, tcD); P(2, -8, 5, 2, skin); A(2, -7, 5, 1, skinD); }         // an arm, on his knee
  if (o.on) o.on(P, A, arm);
  personLay(R, k.stone);
}
// Somebody in water to his neck, which closes round him at x, y: his head is the head of one who stands, with the
// line round it, over his shoulders at the water. (o.on: what else the scene has of him, as a sitter's is: an arm up out of it.
// o.wet: the colour of the water where it closes on him, which is laid along the foot of him. Nothing of him is set
// down under the water: hair worn long ends at it.)
function landBather(R, x, y, d, o) {
  const k = personKind(o);
  const put = (px, py, w, h, c, ink) => { h = Math.min(h, -py); if (h > 0) sprPut(d > 0 ? x + px : x - px - w, y + py, w, h, c, ink); }, P = (px, py, w, h, c) => put(px, py, w, h, c, 1), A = (px, py, w, h, c) => put(px, py, w, h, c, 0);
  _spr.n = 0;
  P(-4, -1, 8, 1, k.skin); A(-4, -1, 2, 1, shade(k.skin, 0.76));
  personHead((hx, hy, w, h, c) => P(hx, hy + 27, w, h, c), (hx, hy, w, h, c) => A(hx, hy + 27, w, h, c), o, k);
  if (o.on) o.on(P, A);
  personLay(R, k.stone);
  if (o.wet) R(x - 7, y, 14, 1, o.wet);
}
// Somebody flat on his back in the grass, his head at the left when d is 1: his head is the head of one who stands,
// turned on to its back. (o.on: what else the scene has on him, as a sitter's is.)
function landLier(R, x, y, d, o) {
  const k = personKind(o), skin = k.skin, skinD = shade(skin, 0.76), tc = k.tc, tcD = shade(tc, 0.72), leather = '#6b4526';
  const P = (px, py, w, h, c) => sprPut(d > 0 ? x + px : x - px - w, y + py, w, h, c, 1), A = (px, py, w, h, c) => sprPut(d > 0 ? x + px : x - px - w, y + py, w, h, c, 0);
  _spr.n = 0;
  R(x - 19, y - 1, 38, 2, 'rgba(0,0,0,.18)');
  P(5, -6, 9, 4, skinD); P(14, -8, 2, 6, leather); A(14, -8, 2, 1, skinD);                                                         // one leg out along the ground, the foot up,
  P(5, -8, 5, 3, skin); P(9, -10, 3, 4, skin); P(11, -8, 3, 6, skin); P(11, -2, 5, 2, leather); A(14, -2, 2, 1, skin); A(11, -4, 3, 1, leather);      // and one knee up
  P(-8, -8, 14, 7, tc); A(-8, -2, 14, 1, tcD); A(-8, -8, 14, 1, shade(tc, 1.12)); A(1, -8, 1, 7, leather); A(5, -7, 1, 5, tcD);   // his tunic, belted
  personHead((hx, hy, w, h, c) => P(hy + 19, -5 - hx - w, h, w, c), (hx, hy, w, h, c) => A(hy + 19, -5 - hx - w, h, w, c), o, k);
  A(-7, -5, 5, 1, tcD); P(-3, -10, 4, 2, skin); A(-3, -9, 4, 1, skinD);                                                            // his hands on his chest
  if (o.on) o.on(P, A);
  personLay(R, k.stone);
}
// ---------- walking about a place ----------
// A place that says where its ground is (walk: { top, foot, start: [x, y], rest(facts) }) can be walked
// about: W A S D, or a click on the ground, moves the lanista, and the men come after him the way he went, one behind
// another. What stands on the ground is gone round, not through: the place says what does as it paints it (the foot a
// thing is painted with: placeSolid, in places.js), and nothing is written here of where a thing is.
// Told to take their ease, each man walks to his own place (rest: [x, y, d] for each) and only then lies down; a
// wounded man sits. Who is where is kept with the place while it is looked at (prov.scene.party), and nowhere else.
// The ground goes from top down to foot. What stands on it is asked after by the key of the place, which is put on
// its walk at the foot of this file.
const LAND_PACE = 62;
const landWalkOf = () => { const sc = landOn(), L = sc && landScene(sc.name); return (L && L.walk) || null; };
// What stands on the ground of a place just now, each as the box nobody's feet may be in: what the place said of itself
// the last time it was painted (placeSolid, in places.js).
const landBlocks = W => placeSolid[W.key] || [];
const landIn = (W, B, x, y) => y < W.top || y > W.foot || x < -24 || x > 578 || B.some(b => x > b[0] - 5 && x < b[2] + 5 && y >= b[1] && y < b[3]);
// Where he stands to speak to somebody, or to look at a thing no wider than a cart: on the ground under it, a pace
// clear of it to the side he is coming from, so that he is not stood in front of what he came to see. Anything
// wider he walks up to the middle of.
function landBeside(W, B, box, fromX) {
  const cx = (box[0] + box[2]) / 2, w = box[2] - box[0], y = box[3] + 6, side = fromX <= cx ? -1 : 1, off = w <= 64 ? w / 2 + 12 : 0;
  const good = (x, yy) => x >= 12 && x <= 574 && !landIn(W, B, x, yy) && !landHid(B, x, yy);
  for (let yy = clamp(y, W.top, W.foot); yy <= W.foot; yy += 2) for (const k of off ? [side, -side] : [0]) { const x = cx + k * off; if (good(x, yy)) return { x, y: yy }; }      // (as near under it as there is room to either side of it, and he can be seen)
  return landFree(W, B, cx + side * off, y);
}
// Whether a man at x, y is behind something that stands on the ground and hides him to the waist or higher: he is not
// sent to stand there to look at a thing, though he may walk there.
const landHid = (B, x, y) => B.some(b => b[4] !== undefined && y < b[1] && x >= b[0] && x <= b[2] && b[4] <= y - 14);
// Where he ends if he is sent to g from x0, y0: at g, if there is a way to it; and if there is none (it is shut in by
// what stands round it, as the ground in the middle of a band of men is) as near to it as he can come.
function landNear(W, B, x0, y0, g) {
  if (!g) return g;
  const way = floorRoute((x, y) => landIn(W, B, x, y), { x0: -24, x1: 578, top: W.top, foot: W.foot, C: 3 }, x0, y0, g.x, g.y);
  return way.there || !way.length ? g : { x: way[way.length - 1].x, y: way[way.length - 1].y };
}
// The nearest spot to x, y that he can stand on.
function landFree(W, B, x, y) {
  x = clamp(x, 10, 576); y = clamp(y, W.top, W.foot);
  if (!landIn(W, B, x, y)) return { x, y };
  let best = null, bd = 1e9;
  for (let yy = W.top; yy <= W.foot; yy += 2) for (let xx = 10; xx <= 576; xx += 2) { if (landIn(W, B, xx, yy)) continue; const d = Math.hypot(xx - x, (yy - y) * 1.4); if (d < bd) { bd = d; best = { x: xx, y: yy }; } }
  return best;
}
// The way from where he is to where he has been sent, as the points to walk through, round whatever stands between (as
// the master finds his way about a place of the town: floorRoute, in places.js). If there is no way at all, the spot
// itself is all that is given, and he goes as far towards it as he can, feeling for what is in his way.
function landRoute(W, B, x0, y0, x1, y1) {
  const shut = (x, y) => landIn(W, B, x, y), g = { x0: -24, x1: 578, top: W.top, foot: W.foot, C: 3 }, sure = way => Object.assign(way, { sure: true });      // (sure: a way that has been found, and may be walked without feeling for what is in it)
  if (y1 > W.foot) {      // (out by the foot of the picture, where the ground has ended: to the nearest ground at the foot of it, and straight down from there)
    if (y0 >= W.foot - 0.5) return sure([{ x: x1, y: y1 }]);
    const at = landFree(W, B, x1, W.foot) || { x: x1, y: W.foot }, way = Math.hypot(at.x - x0, at.y - y0) < 1 ? Object.assign([], { there: true }) : floorRoute(shut, g, x0, y0, at.x, at.y);
    return way.there ? sure(way.concat([{ x: at.x, y: y1 }])) : [{ x: x1, y: y1 }];
  }
  const way = floorRoute(shut, g, x0, y0, x1, y1);
  return way.there ? sure(way) : [{ x: x1, y: y1 }];
}
// The hour at a place. A place keeps its own time while it is looked at (the sky goes round as it does over the yard), and
// a day spent there has to be seen to go: whenever the day of the month changes while the school is at a place (it took
// its rest there, or drilled, or searched, or fought something that took the rest of the day), the light runs on from
// whatever hour it was, down through dusk and the night, and comes up on the next morning; and stays as far on as that.
// (landHour is asked by the sky itself, yardSky in yard.js; landDayTurn is looked to at every step, below.)
const LAND_MORNING = 0.16;      // where on the sky's clock the morning after stands (dawn is at 0.09)
const LAND_DARK = [0.76, 0.90], LAND_NIGHT = 2.8;      // the hours between which it is full dark; and how many seconds of a day's turning are spent in them
function landHour(u) {
  const sc = landOn(), sw = sc && sc.sweep; if (!sw) return u;
  // (in its stretches: down to nightfall; then slowly through the night, so that the night is seen and not only passed; then up to the morning)
  const t = clamp(sceneClock() - sw.t0, 0, sw.dur), K = sw.knots; let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], k = clamp((t - a[0]) / Math.max(0.001, b[0] - a[0]), 0, 1), e = b[2] ? k : k * k * (3 - 2 * k);
  return (u + sw.from + a[1] + (b[1] - a[1]) * e) % 1;
}
// The hour at a place, set: at once, or run on to over so many seconds (as the sweep of a day's turning is: the sky
// reads it by landHour, and the hours go on from there). And the weather: a place can be fair while it is looked at
// (sc.fair), whatever the week is doing (landFair is asked by yardWeather, in yard.js).
function landHourSet(sc, u, secs) {
  const now = sceneClock(), cur = landHour(((now / YARD_DAY) + 0.2) % 1), far = (u - cur + 2) % 1, at = sc.sweep ? landHour(0) : 0, dur = secs ? secs : 0.001;
  sc.sweep = { t0: secs ? now : now - 99, from: at, to: at + far, dur, knots: [[0, 0, 0], [dur, far, 0]] };      // (at once: as if it had been so a good while)
}
const landFair = () => { const sc = landOn(); return !!sc && !!sc.fair; };
// Something a place asks of whoever has just walked into it (sc.ask: the matter): put to him once he has had a moment
// to look about, beside the picture, as its story would be.
function landAsk(sc) {
  if (!sc.ask || G.pendingEvent || sc.told || performance.now() - sc.t0 < 2600) return;
  const id = sc.ask; sc.ask = null; raiseEvent(id, { land: sc.name }); save(); showEvent();
}
function landDayTurn(sc) {
  if (sc.dayWas === undefined) { sc.dayWas = G.day; return; }
  if (G.day === sc.dayWas) return;
  sc.dayWas = G.day;
  const now = sceneClock(), u0 = landHour(((now / YARD_DAY) + 0.2) % 1);
  let far = (LAND_MORNING - u0 + 2) % 1; if (far < 0.2) far += 1;                              // on to the next morning: and if it is morning now, round the whole day to the one after
  const at = sc.sweep ? landHour(0) : 0;                                                      // (how far on it stands already)
  // where the night lies on the way there: from full dark (LAND_DARK[0]) to the last of it (LAND_DARK[1]), as far on from now as each is
  const d1 = (LAND_DARK[0] - u0 + 2) % 1, d2 = (LAND_DARK[1] - u0 + 2) % 1, knots = [[0, 0, 0]]; let t = 0;
  if (d1 < d2 && d2 <= far) { t += clamp(1.2 + d1 * 4, 1.4, 3.6); knots.push([t, d1, 0]); t += LAND_NIGHT; knots.push([t, d2, 1]); }      // the day runs down; the night is dwelt in
  else if (d2 < d1 && d2 <= far) { t += Math.max(0.8, LAND_NIGHT * d2 / (LAND_DARK[1] - LAND_DARK[0])); knots.push([t, d2, 1]); }                // (it is night already: what is left of it)
  t += clamp(1.2 + (far - knots[knots.length - 1][1]) * 4, 1.6, 3.2); knots.push([t, far, 0]);                                                  // and the morning comes up
  sc.sweep = { t0: now, from: at, to: at + far, dur: t, knots };      // (longer the more of the day there is to go)
}
// Just come up to the place: he is out on the road at the edge of the picture, with the men strung out behind him,
// and walks in.
function landPartyNew(W) {
  const x0 = -16, y0 = W.start[1], trail = [];
  for (let j = 0; j < 120; j++) trail.push({ x: x0 - j * 2, y: y0 });
  return { me: { x: x0, y: y0, d: 1, walk: 0, moving: false }, men: {}, trail, goal: { x: W.start[0], y: y0 }, then: null, stuck: 0, stepT: 0 };
}
// A moment of it (provFrame, in province.js, while a place is open).
function landStep(dt) {
  const sc = landOn(), L = sc && landScene(sc.name), W = L && L.walk;
  if (!W) { villageStill(); return; }
  landDayTurn(sc); landAsk(sc);
  const f = L.facts(), B = landBlocks(W), P = sc.party || (sc.party = landPartyNew(W)), me = P.me, idle = landIdle(), k = vil.keys;
  const keys = idle && !P.leaving, kx = keys ? (k.r ? 1 : 0) - (k.l ? 1 : 0) : 0, ky = keys ? (k.d ? 1 : 0) - (k.u ? 1 : 0) : 0, pace = LAND_PACE * (roomOn() ? 1.6 : 1), sp = pace * dt, x0 = me.x, y0 = me.y;      // (through the rooms of a place he does not dawdle)
  let dx = 0, dy = 0;
  if (kx || ky) { P.goal = null; P.then = null; const n = Math.hypot(kx, ky); dx = kx / n * sp; dy = ky / n * sp * 0.7; }
  else if (P.goal && (idle || !P.then)) {
    // the way there, round whatever is between: worked out when he is sent, and again every so often, since not everything in a place stands still
    const key = Math.round(P.goal.x) + ':' + Math.round(P.goal.y), now = sceneClock();
    if (P.wayKey !== key || !P.way || now - (P.wayT || 0) > 0.5) { P.way = landRoute(W, B, me.x, me.y, P.goal.x, P.goal.y); P.wayKey = key; P.wayT = now; }
    const to = P.way[0] || P.goal, gx = to.x - me.x, gy = to.y - me.y, g = Math.hypot(gx, gy);
    if (g <= sp) { me.x = to.x; me.y = to.y; P.way.shift(); if (Math.abs(gx) > 0.5) me.d = gx > 0 ? 1 : -1; P.stuck = 0;
      if (!P.way.length) { const then = P.then; P.goal = null; P.then = null; P.way = null; if (then) { then(); if (landOn() !== sc) return; } } }
    else { dx = gx / g * sp; dy = gy / g * sp; }
  }
  if (dx || dy) {
    // (on a way that was found for him he simply walks it: its first and last steps, between a spot and the grid, may brush the edge of the room left round something, and that is no reason to stop)
    const led = !kx && !ky && !!P.way && P.way.sure, shut = landIn(W, B, me.x, me.y), can = (x, y) => led || shut || !landIn(W, B, x, y);      // (shut: something has come to stand where he is, and he may walk out of it)
    if (can(me.x + dx, me.y + dy)) { me.x += dx; me.y += dy; }
    else if (dx && can(me.x + dx, me.y)) me.x += dx;
    else if (dy && can(me.x, me.y + dy)) me.y += dy;
    else if (dx && can(me.x, me.y + sp)) me.y += sp;      // (something in his way, and he was walking straight at it: round the front of it)
    else if (dx && can(me.x, me.y - sp)) me.y -= sp;
  }
  me.moving = Math.hypot(me.x - x0, me.y - y0) > 0.01;
  if (me.moving) { me.walk += dt * 11; if (Math.abs(me.x - x0) > 0.05) me.d = me.x > x0 ? 1 : -1; if (me.x > 0) guestSteps(P, dt); P.stuck = 0; }
  else if (P.goal) { P.stuck += dt; if (P.stuck > 0.5) { if (P.leaving) { const then = P.then || landLeave; P.goal = null; P.then = null; then(); return; } P.goal = null; P.then = null; } }
  if (ky > 0 && me.y >= W.foot - 0.5 && !roomOn()) landOut();      // walked down to the foot of the picture, and still walking: out of it, and back to the road
  if (!P.trail.length || Math.hypot(me.x - P.trail[0].x, me.y - P.trail[0].y) >= 2) { P.trail.unshift({ x: me.x, y: me.y }); if (P.trail.length > 170) P.trail.pop(); }
  const rest = W.rest ? W.rest(f) : null      // (where each man is to go and stay, if the place has them somewhere just now: its own business when);
  G.roster.filter(g => !g.away).slice(0, 8).forEach((g, i) => {
    let tx, ty; const lie = !!(rest && rest[i]);
    if (lie) { tx = rest[i][0]; ty = rest[i][1]; }
    else {                                             // his place in the file: so far back along the way the lanista came
      let need = 16 * (i + 1) + 4, px = me.x, py = me.y, t = null;
      for (const q of P.trail) { const d = Math.hypot(q.x - px, q.y - py); if (d >= need) { const u = need / d; t = { x: px + (q.x - px) * u, y: py + (q.y - py) * u }; break; } need -= d; px = q.x; py = q.y; }
      if (!t) t = { x: px - need, y: py };
      tx = t.x; ty = clamp(t.y + (i % 2 ? 3 : -3), W.top, P.leaving ? LAND_OFF : W.foot);      // (and out by the foot of the picture after him, when he leaves)
    }
    // (a man who was not of the school when it came here has joined it here: he begins where he was spoken to, and walks to his place in the file)
    const from = (!P.men[g.id] && P.filed) && sc.metAt ? { x: (sc.metAt[0] + sc.metAt[2]) / 2, y: clamp(sc.metAt[3] + 2, W.top, W.foot) } : null;
    const m = P.men[g.id] || (P.men[g.id] = { x: from ? from.x : tx, y: from ? from.y : ty, d: from && tx < from.x ? -1 : 1, walk: i * 1.7, moving: false, pose: '' });
    const gx = tx - m.x, gy = ty - m.y, gd = Math.hypot(gx, gy), v = pace * (lie ? 1 : 1.08) * (g.injury > 0 ? 0.8 : 1) * dt;
    if (gd > (m.moving ? 0.6 : 3)) { const st = Math.min(v, gd); m.x += gx / gd * st; m.y += gy / gd * st; m.moving = true; m.walk += dt * 11; if (Math.abs(gx) > 0.5) m.d = gx > 0 ? 1 : -1; m.pose = ''; }
    else { m.moving = false; m.pose = lie ? (g.injury > 0 ? 'sit' : 'lie') : ''; if (lie) m.d = rest[i][2]; else if (Math.abs(me.x - m.x) > 4) m.d = me.x > m.x ? 1 : -1; }
  });
  P.filed = true;
}
// The school, come up to the place: the lanista, the men who are with him, and the mule with the baggage. Returned as
// what there is to paint, each with how far down the picture it stands, so that whoever is nearer is painted over
// whoever is further off. Where the place can be walked about, they are where they have walked to (above). Where it
// cannot, they walk in from the road when the place is first looked at: each fit man stands in his place (at: [x, y]
// for each, nearest the road first); a wounded man sits; and when the school is taking its ease (rest: [x, y, d] for
// each) they are lying down. What a place has them do instead is said of each man as the painter is asked for him,
// and is never painted over him afterwards: pose paints him at his place, with whatever it tells the painter of him;
// sit says they sit down to it, and holds what each then has in his hand (what landSitter is told: hand, on); afoot
// says what is to be told of one who is on his feet in the file.
function landParty(E, o) {
  const { R, T } = E, sc = landOn(), W = landWalkOf();
  const p = !sc ? 1 : clamp((performance.now() - sc.t0) / 1600, 0, 1), k = 1 - Math.pow(1 - p, 2), moving = p < 1;
  const men = G.roster.filter(g => !g.away).slice(0, o.at.length), from = o.from < 295 ? -1 : 1, lx = v => Math.round((from < 0 ? -30 : 620) + (v - (from < 0 ? -30 : 620)) * k);
  const draw = [], lookOf = g => ({ tunic: '#8a3a2e', skin: g.look ? g.look.skin : '#c9966c', hair: g.look ? g.look.hair : '#2a1c14', seed: faceSeed(g) });      // (seed: each has the hair and the beard of his portrait)
  const quiet = list => list.map(([y, f]) => [y, () => E.bare(f)]);      // (they are not of the place: none of them is written down as standing on its ground)
  const master = (x, y, d, mv, walk) => E.P0(x, y, d, { tunic: '#f1ead8', hair: '#4a3320', moving: mv, walk, item: 'lanista', stripe: '#7a2a8a', laurel: true });
  const beast = [];                                // (the mule is not of the place either, but it stands where it is put and is gone round: once it has come in it is written down like anything else)
  if (o.mule) beast.push([o.mule[1], () => E.animal('mule', lx(o.mule[0]), o.mule[1], -from, { load: 'pack', moving, walk: T * 5, graze: !!o.graze && !moving && landGrazes(T, 1) })]);      // (with the baggage on it; where there is grass for it, its head is down to that most of the time)
  if (W && sc) {
    const P = sc.party || (sc.party = landPartyNew(W)), me = P.me;
    if (P.goal && !P.then && me.moving && me.x > 8) draw.push([0, () => { const c = E.ctx(); c.globalAlpha = 0.45 + 0.35 * Math.sin(T * 6); R(P.goal.x - 4, P.goal.y - 1, 9, 2, '#f5d584'); R(P.goal.x - 2, P.goal.y - 2, 5, 4, '#f5d584'); c.globalAlpha = 1; }]);      // where he has been sent, marked on the ground
    men.forEach(g => { const m = P.men[g.id]; if (!m) return; const look = lookOf(g), x = Math.round(m.x), y = Math.round(m.y);
      draw.push([m.y, () => (!m.pose && o.wade && o.wade(x, y, m.d, look, m) ? null : !m.pose ? E.P(x, y, m.d, Object.assign({ moving: m.moving, walk: m.walk }, look, o.carry && m.moving ? { item: o.carry } : {}, o.afoot ? o.afoot(x, y, m.d, m) : null)) : o.pose ? o.pose(x, y, m.d, look) : m.pose === 'sit' || o.sit ? landSitter(R, x, y, m.d, Object.assign({}, look, o.sit && o.holds ? o.holds(x, y, m.d, look) : null)) : landLier(R, x, y, m.d, look))]); });      // (taking their ease as the place has it)
    draw.push([me.y + 0.2, () => master(Math.round(me.x), Math.round(me.y), me.d, me.moving, me.walk)]);
    return (moving ? quiet(beast) : beast).concat(quiet(draw));
  }
  men.forEach((g, i) => {
    const look = lookOf(g), [ax, ay] = o.at[i];
    if (o.rest && !moving && o.rest[i]) { const [rx, ry, rd] = o.rest[i]; draw.push([ry, () => (o.pose ? o.pose(rx, ry, rd, look) : g.injury > 0 || o.sit ? landSitter(R, rx, ry, rd, Object.assign({}, look, o.sit && o.holds ? o.holds(rx, ry, rd, look) : null)) : landLier(R, rx, ry, rd, look))]); return; }
    if (g.injury > 0 && !moving) { draw.push([ay, () => landSitter(R, ax, ay, -from, look)]); return; }
    draw.push([ay, () => E.P(lx(ax), ay, -from, Object.assign({ moving, walk: T * 9 + i * 1.7 }, look))]);
  });
  { const [x0, y] = o.lanista; draw.push([y, () => master(lx(x0), y, -from, moving, T * 9)]); }
  return (moving ? quiet(beast) : beast).concat(quiet(draw));
}
// Snow lying on the ground of a place, from y down for h: laid as soon as the ground itself is painted, so that whatever
// stands on it stands in the snow and is not under it. Blue in its hollows, and bright where it lies smooth.
// Whoever is at a place by day and not by night (or by night and not by day) does not go out like a lamp when the
// hour comes. As the dark comes on toward the hour he keeps (limit, on the sky's own count of the night, 0 to 1) he
// is going, over LAND_GOING of it, and as it lifts he is coming back. landBy says how much of him is still here, for
// one who is gone by night; landAfter, for one who comes with it. One who can walk walks off the picture and back
// (landGo: how far gone he is, k; whether he is going or coming, out; where he set off from, x0, and home, which side of the place that was: so that his
// pacing about is left where it was while he is away). One who sits, or lies, or is not a man, grows faint in the
// dusk and is lost in it (landFaint).
const LAND_GOING = 0.2, landGoing = {};
const landBy = (night, limit) => clamp((limit - night) / LAND_GOING, 0, 1), landAfter = (night, limit) => clamp((night - limit) / LAND_GOING, 0, 1);
function landFaint(E, a, paint) {
  if (a >= 1) return paint();
  if (a <= 0) return;
  const c = E.ctx(), was = c.globalAlpha; c.globalAlpha = was * a; paint(); c.globalAlpha = was;
}
// One who only crosses a place, and set out so long ago: he is on his way if it was not yet night (limit) when he
// set out, and so is never lost in the middle of the picture.
const landSetOut = (E, ago, limit) => typeof yardSky !== 'function' || yardSky(E.T - ago).night < limit;
function landGo(E, night, limit, x) {
  const key = E.key + ':' + limit, st = landGoing[key] || (landGoing[key] = { n: night, out: true, k: 0, x0: x }), k = 1 - landBy(night, limit);
  if (night > st.n + 1e-5) st.out = true; else if (night < st.n - 1e-5) st.out = false;
  if (k > 0 && !(st.k > 0)) st.x0 = x;      // (he sets off from where he was)
  st.n = night; st.k = k;
  return { k, out: st.out, x0: k > 0 && st.out ? st.x0 : x, home: st.x0 };      // (coming back, he makes for wherever his pacing has got to by now: and so is not seen to jump to it)
}
// Rain on open water: where each drop falls a ring opens and is gone. Asked for by a place as soon as its water is
// painted, so that whatever stands in the water stands over them (n of them at a time, in the box given; ok says
// whether a spot is water, where the water is not the whole box). Nothing in fair weather, and none on ice: in
// winter it is snow that falls.
function landRainRings(E, n, seed, x0, y0, w, h, ok) {
  const rain = E.wx.rain || 0; if (!(rain > 0.05)) return;
  const c = E.ctx(), was = c.globalAlpha;
  for (let i = 0; i < n; i++) {
    const t = E.T * 1.3 + i * 0.37, turn = Math.floor(t), u = t - turn, x = Math.round(x0 + wildHash(i, turn, seed) * w), y = Math.round(y0 + wildHash(turn, i, seed + 1) * h);
    if (ok && !ok(x, y)) continue;
    const r = 1 + Math.round(u * 4); c.globalAlpha = was * Math.min(1, 0.85 * rain) * (1 - u);
    if (r < 2) { E.R(x, y, 1, 1, '#e4f2f8'); continue; }
    E.R(x - r, y, 1, 1, '#d8ecf4'); E.R(x + r, y, 1, 1, '#d8ecf4'); E.R(x - r + 1, y - 1, r * 2 - 1, 1, '#d8ecf4'); E.R(x - r + 1, y + 1, r * 2 - 1, 1, '#d8ecf4');
  }
  c.globalAlpha = was;
}
// A colour of the ground as it is under the snow that lies: for what of the ground stands up over the row its snow
// is laid from, the crest of a rise or the grass along the edge of the near ground.
// (c is '#rrggbb' or the 'rgb(r,g,b)' that shade gives, and what is answered is kept: a rise asks it for every slice)
const landWhites = new Map();
const landWhite = (E, c) => {
  if (!(E.snow > 0.03)) return c;
  const k = Math.round(72 * E.snow) / 100, id = c + '|' + k; let out = landWhites.get(id);
  if (out === undefined) { const p = colourOf(c);
    out = p && p[3] === 1 ? 'rgb(' + [238, 243, 249].map((w, i) => Math.round(p[i] + (w - p[i]) * k)).join(',') + ')' : c; if (landWhites.size > 300) landWhites.clear(); landWhites.set(id, out); }
  return out;
};
// One slice of a rise that stands up over the row the ground begins at (122): 4 wide, from y down for h rows, with
// the light along its crest. What of it is over that row is white with the snow that lies, as landSnow makes the
// ground under it.
function landRise(E, x, y, h, c, crest) {
  const R = E.R, up = Math.min(h, 122 - y);
  if (up > 0 && E.snow > 0.03) { R(x, y, 4, up, landWhite(E, c)); if (h > up) R(x, 122, 4, h - up, c); R(x, y, 4, 1, landWhite(E, crest)); }
  else { R(x, y, 4, h, c); R(x, y, 4, 1, crest); }
}
// The edge of the near ground, along the row y it begins at: what grows or lies along it stands up a little over
// what is behind, here more and there less and here and there not at all (the same tooth all the way along is a
// seam, not an edge), and is white with the rest when snow lies. c is its colour, step how far apart (4 grass, 5
// stones, which are wider), tall for sedge and mud.
function landFringe(E, y, c, step, tall) {
  const R = E.R, col = landWhite(E, c), s = step || 4;
  for (let x = 0; x < 590; x += s) { const k = wildHash(x, 3, 431 + y); if (k < 0.2) continue; R(x + (k > 0.6 ? 1 : 0), y - 1 - Math.round(k * (tall ? 3 : 2)), s > 4 ? 2 + Math.round(k * 2) : 1 + Math.round(k * 1.4), 1 + Math.round(k * (tall ? 3 : 2)), col); }
}
function landSnow(E, y, h) {
  if (!(E.snow > 0.03)) return;
  const c = E.ctx(), was = c.globalAlpha;
  c.globalAlpha = was * 0.72 * E.snow; E.R(0, y, 590, h, '#eef3f9');
  c.globalAlpha = was * E.snow; for (let i = 0; i < Math.round(h * 1.1); i++) E.R((i * 97 + 13) % 580, y + 3 + Math.round(wildHash(i, 8, 719) * Math.max(1, h - 6)), 6 + (i % 4) * 4, 1, i % 3 ? 'rgba(176,196,222,.5)' : 'rgba(255,255,255,.9)');
  c.globalAlpha = was;
}
// Whether one that grazes has its head down to the grass just now: most of the time, and each by its own number (i),
// so that a flock does not nod together.
function landGrazes(T, i) { return (T * 0.09 + i * 0.37) % 1 < 0.6; }
// ---- What every landmark's scene says the same way, said once. ----
// Whether the school is standing at this place just now (scn: what is kept of its visit), where the lanista is in the
// picture (me), and whether he is within r of a point of it (nearTo: a dot down the picture counts for one and a half across).
function landHere(name) {
  const s = landOn(), scn = s && s.name === name ? s : null, me = scn && scn.party ? scn.party.me : null;
  return { scn, me, nearTo: (x, y, r) => !!me && Math.hypot(me.x - x, (me.y - y) * 1.5) < r };
}
// How the story of a place stands (t; end: how it ended, and '' until it has), and what is at the place now (sites).
function landStory(name, id) { const t = (wildMap().tales || {})[id] || { step: 0 }; return { t, end: t.done ? t.end || '' : '', sites: landSites(name) }; }
// Who is waiting at a place to be met: whoever its story is told by (tale), and whoever a quest has put there (errand).
const landFolk = sites => ({ tale: sites.find(s => s.kind === 'tale') || null, errand: sites.find(s => s.errand || s.journey) || null });      // (and where one of the school's own men's journeys ends: it was on the map, and nobody stood in the picture to be gone up to)
// Whether what the place is good for has been had this week.
const landUsed = name => (wildMap().used || {})[name] === G.day;
// The way out of every place: the edge of its picture.
const landWayOut = () => ({ id: 'leave', name: $t('lands.landWayOut.name.back_to_the_road'), box: LAND_OUT, go: () => ACTIONS.landleave() });
// Three armed men who are there to be fought (a quest's), each where the scene has him stand.
const LAND_BAND = [['#4a4a4a', 2, '#1e1612', 'sword'], ['#5a3a2a', 0, '#3a2a1c', 'staff'], ['#6a5a3a', 1, '#2a1c14', 'sword']];
function landBand(E, at) { at.forEach(([x, y], i) => { const [tunic, skin, hair, item] = LAND_BAND[i]; E.P(x, y, -1, { tunic, skin: TOWN_SKINS[skin], hair, item }); }); }
// When all of a scene is painted: its things that can be gone up to are marked, and the one under the pointer named.
function landShown(E, name, f) { const spots = LAND_SCENES[name].spots(f); landMarks(E, spots); landHover(E, spots); }
// A gold mark over whoever has something to say to the school, or something for it to do, as over those who wait at
// the fountain in the square (spots that say where: mark: [x, y], a little above the head).
function landMarks(E, spots) {
  if (!landIdle()) return;
  const { R, T } = E, nb = Math.round(Math.sin(T * 6) * 1.5);
  E.air(() => { for (const s of spots) if (s.mark) { const [x, y] = s.mark; R(x - 4, y - 7 + nb, 9, 13, '#1a110c'); R(x - 3, y - 6 + nb, 7, 11, '#e8b545'); R(x - 1, y - 5 + nb, 2, 6, '#fff6e0'); R(x - 1, y + 2 + nb, 2, 2, '#fff6e0'); } });      // (it hangs over the picture, before whoever it is over: it stands on nobody's ground)
}
// The name of whatever the mouse is on, and a ring of light round it.
function landHover(E, spots) {
  const sc = landOn(), s = sc && sc.hover && landIdle() ? spots.find(x => x.id === sc.hover) : null; if (!s) return;
  const [x0, y0, x1, y1] = s.box, { R, T } = E, c = '#f5d584', ctx = E.ctx();
  ctx.globalAlpha = 0.45 + 0.25 * Math.sin(T * 5);
  for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1 - 1, y0, -1, 1], [x0, y1 - 1, 1, -1], [x1 - 1, y1 - 1, -1, -1]]) { R(sx > 0 ? cx : cx - 4, cy, 5, 1, c); R(cx, sy > 0 ? cy : cy - 4, 1, 5, c); }
  ctx.globalAlpha = 1;
  E.sign((x0 + x1) / 2, Math.max(14, y0 - 4), s.go ? s.name : $t('lands.landHover.look_replace', { replace: s.name.replace(/^The /, 'the ') }), !!s.go);
}

// =====================================================================================================
// THE GREAT OAK
// In the Home Fields, a morning's walk from the gate: older than the town, and the town can be seen from under it.
// The ground under it can be walked about. The picture shows how its story stands. Until the story is settled, Senna sits chained to the trunk and the
// woodcutters wait in the grass with their saw (further off, once she has been promised the priestess's word). If the
// oak was saved, there is a ribbon round it, Senna comes out with water, and a child is on the swing again. If it was
// not, the great limb the swing hung from is a stump, and half the shade has gone with it.
// =====================================================================================================
const OAK = { name: $t('lands.OAK.name.the_great_oak'), x: 300, foot: 160 };
function oakFacts() {
  const B = (wildMap().tales || {}), t = B.oak || { step: 0 }, end = t.done ? t.end || '' : '', sites = landSites(OAK.name);
  const used = landUsed(OAK.name);
  return { t, end, siege: !t.done, away: !t.done && t.step > 0, felled: end === 'felled', stands: end === 'stands', used,
    ...landFolk(sites) };
}
LAND_SCENES[OAK.name] = { key: 'land_oak', facts: oakFacts,
  // the ground under it: from the foot of the trunk down to the edge of the picture, and what stands on it
  walk: { top: 146, foot: 188, start: [214, 178],
    rest: f => !f.used ? null : [[196, 180, 1], [234, 186, -1], [268, 178, 1], [330, 182, -1], [362, 176, 1], [170, 186, 1], [300, 187, -1], [140, 178, 1]] },
  spots(f) {
    const out = [], cx = f.away ? 50 : 0;
    if (f.tale && f.siege) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_girl'), box: [282, 136, 312, 168], at: [266, 176], mark: [298, 128], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fetch' ? [222, 148, 250, 174] : [506, 136, 548, 176], at: f.errand.kind === 'errand_fetch' ? [252, 178] : f.errand.kind === 'errand_fight' ? [488, 178] : [508, 174], mark: f.errand.kind === 'errand_fetch' ? [238, 140] : f.errand.kind === 'errand_fight' ? [527, 150] : [526, 126], go: () => landMeet(f.errand) });
    if (f.siege && !f.tale) out.push({ id: 'senna', name: $t('lands.spots.name.the_girl'), box: [282, 136, 312, 168], look: f.away ? $t('lands.spots.look.senna_has_not_moved_did_you_see') : $t('lands.spots.look.senna_about_fifteen_with_a') });
    if (f.stands) out.push({ id: 'senna', name: $t('lands.spots.name.senna'), box: [236, 130, 262, 172], look: $t('lands.spots.look.she_comes_out_most_days_to_see') });
    if (f.siege) out.push({ id: 'cutters', name: $t('lands.spots.name.the_woodcutters'), box: [384 + cx, 138, 486 + cx, 186], look: f.away ? $t('lands.spots.look.they_have_moved_off_as_far_as') : $t('lands.spots.look.four_men_and_a_two_handed_saw') });
    if (f.felled) out.push({ id: 'stump', name: $t('lands.spots.name.the_cut_limb'), box: [338, 56, 372, 92], look: $t('lands.spots.look.the_cut_is_as_wide_as_a_cart') });
    else if (!f.siege || f.away) out.push({ id: 'swing', name: $t('lands.spots.name.the_swing'), box: [414, 62, 448, 138], look: f.siege ? $t('lands.spots.look.two_ropes_and_a_board_no_child') : $t('lands.spots.look.two_ropes_and_a_board_worn') });
    out.push({ id: 'trunk', name: $t('lands.spots.name.the_trunk'), box: [274, 62, 328, 136], look: f.stands ? $t('lands.spots.look.there_is_a_new_ribbon_round_it') : f.felled ? $t('lands.spots.look.names_are_cut_in_the_bark_as') : f.siege ? $t('lands.spots.look.a_chain_goes_twice_round_it_and') : $t('lands.spots.look.six_men_with_their_arms_out') });
    out.push({ id: 'town', name: $t('lands.spots.name.the_town'), box: [14, 100, 100, 124], look: $t('lands.spots.look.the_walls_and_the_smoke_of_the') });
    out.push(landWayOut());      // (resting in the shade is asked for beside the picture, not in it: the ground is for walking on)
    return out;
  } };
// The tree forks above the old hollow. The lower fork on the right carries
// the swing. Keep all the smaller branches on that fork with it when it goes.
const OAK_ARMS = [
  [[295, 84, 23], [254, 71, 18], [222, 49, 14], [183, 56, 10], [143, 51, 7], [111, 37, 3], [88, 38, 1]],
  [[183, 56, 8], [161, 67, 5], [132, 65, 3], [117, 71, 1]],
  [[184, 55, 8], [167, 34, 6], [170, 17, 4], [149, 5, 1]],
  [[225, 51, 10], [207, 27, 7], [214, 15, 4], [198, -5, 2]],
  [[298, 80, 25], [273, 60, 18], [267, 32, 11], [238, 13, 7], [234, -6, 4]],
  [[270, 42, 8], [292, 23, 5], [297, -6, 2]],
  [[304, 79, 23], [320, 48, 17], [344, 33, 12], [347, 16, 8], [373, -4, 4]],
  [[318, 48, 11], [314, 18, 8], [331, -5, 4]],
  [[343, 33, 7], [365, 35, 5], [380, 26, 3], [405, 25, 1]]
];
const OAK_SWING_ARM = [
  [[307, 89, 22], [340, 74, 19], [367, 73, 16], [398, 61, 14], [441, 63, 10], [478, 50, 6], [501, 53, 3], [520, 39, 1]],
  [[398, 62, 10], [411, 37, 7], [402, 18, 4], [415, -3, 2]],
  [[410, 43, 7], [450, 29, 5], [465, 10, 3], [492, 6, 1]],
  [[478, 51, 5], [491, 31, 3], [512, 23, 1]]
];
function oakArms(E, felled) {
  const { R } = E, bark = '#68412b', dark = '#362122', rim = '#a47546';
  const arms = OAK_ARMS.concat(felled ? [[[307, 89, 22], [340, 74, 19], [355, 73, 16]]] : OAK_SWING_ARM);
  for (const [i, arm] of arms.entries()) {
    for (let j = 1; j < arm.length; j++) {
      const [x, y, w] = arm[j - 1], [u, v, end] = arm[j];
      landLimb(R, x, y, u, v, w, end, w > 4 ? bark : dark, dark, rim);
      const dx = u - x, dy = v - y, d = dx > 0 ? 1 : -1;
      if (w > 6) {
        landLimb(R, x, y + 1, u, v + 1, Math.floor(w / 4), Math.max(1, Math.floor(end / 4)), '#4e2e20', dark, '#855437');
        for (let q = 1; q < 8; q++) {
          const k = q / 9, h = wildHash(i * 9 + j, q, 2106), a = Math.round(x + k * dx), b = Math.round(y + k * dy - h * (w + (end - w) * k) * 0.38);
          R(a, b, 1 + q % 4, 1, h > 0.5 ? '#ad7b49' : '#472a21');
        }
      }
      if (end < 9) {
        const a = Math.round(u - dx * 0.35), b = Math.round(v - dy * 0.35), tip = a + d * (4 + j % 7), top = b - 8 - (i * 3 + j * 7) % 12;
        landLimb(R, a, b, tip, top, 3, 1, dark, dark, rim);
        landLimb(R, tip, top, tip + 11 * d, top - 5, 1, 1, dark, dark, rim);
        landLimb(R, tip, top, tip - 4 * d, top - 9, 1, 1, bark, dark, rim);
        landLimb(R, u, v, u - 3 * d, v - 12, 2, 1, dark, dark, rim);
      }
      if (E.snow > 0.03 && Math.abs(dx) > Math.abs(dy)) {
        const c = 'rgba(248,250,255,' + E.snow.toFixed(2) + ')';
        landLimb(R, x, Math.round(y - w / 2), u, Math.round(v - end / 2), w > 6 ? 3 : 2, 1, c, c, c);
      }
    }
  }
  if (felled) {
    // The rings show through the saw marks. The tar runs short halfway round.
    for (const [w, h, c] of [[7, 10, dark], [6, 9, '#bc7136'], [5, 8, '#ffe1a1'], [4, 6, '#bd7038'], [3, 5, '#f5c582'], [1, 2, '#a45a30']]) landBlob(R, 355, 73, w, h, c);
    R(354, 66, 1, 3, '#ae5a29'); R(356, 74, 5, 1, '#774024');
    R(350, 78, 6, 3, '#251b20'); R(352, 81, 2, 4, '#251b20'); R(357, 80, 1, 3, dark);
  }
}

// Folds in the bark widen into the roots. A ripple around an old knot
// turns the grooves aside without changing the ground the trunk stands on.
function oakBole(E, X, foot, hw, sun) {
  const { R } = E, dark = '#392021', bark = '#69412b', light = '#99643d', side = sun > 0 ? 1 : -1;
  for (let y = 66; y <= foot; y++) {
    const w = hw(y), left = X - w, edge = X + w;
    R(left, y, 2 * w, 1, dark); R(left + 2, y, 2 * w - 4, 1, bark);
    R(side > 0 ? edge - 9 : left + 1, y, 8, 1, '#4c2b23');
    R(side > 0 ? left + 1 : edge - 6, y, 5, 1, light);
    for (let i = -3; i <= 3; i++) {
      const ripple = Math.max(0, 8 - Math.abs(y - 107) * 0.57), gap = i === -2 ? -ripple * 0.6 : i === -1 ? ripple * 0.75 : 0;
      const x = X + Math.round(i * w * 0.244 + Math.sin(y * 0.076 + i * 2) * 1.5 + gap);
      const n = (y + 7 * i) % 21, deep = n < 14;
      R(x - 1, y, deep ? 2 : 1, 1, deep ? dark : '#573322');
      if (n < 16) R(x - 1 - side, y, 1, 1, i * side > 1 ? bark : n < 4 ? '#cc9052' : light);
    }
  }
  for (const [x, y, w, h] of [[X - 7, 108, 6, 9], [X + 8, 89, 4, 5]]) {
    landBlob(R, x, y, w, h, light); landBlob(R, x, y - 1, w - 1, h - 1, dark);
    landBlob(R, x, y, w - 2, h - 2, '#26191b'); R(x - 2, y + h - 3, 4, 1, '#835330');
  }
  for (let i = 0; i < 9; i++) {
    const nx = X - 13 + (i * 11) % 24, ny = 123 + (i * 13) % 19;
    R(nx, ny, 1, 4, dark); R(nx + 1, ny + 1, 1, 3, light); R(nx + 1, ny + 2, 3, 1, dark);
  }
  E.stands();
  // The roots lie flat. One can step across them on the way round the tree.
  E.bare(() => {
    for (const [a, b, c, y] of [[-13, -25, -48, 161], [12, 23, 47, 162], [-8, -17, -31, 165], [5, 16, 29, 166], [-1, -6, -12, 163]]) {
      landLimb(R, X + a, foot - 10, X + b, foot - 2, 7, 6, bark, dark, light);
      landLimb(R, X + b, foot - 2, X + c, y, 6, 1, bark, dark, light);
    }
    for (let i = 0; i < 38; i++) {
      const x = X - 35 + i * 17 % 70, y = foot - 3 + i * 7 % 5;
      R(x, y, 2 + i % 3, 1, E.season === 3 ? '#918257' : i % 2 ? '#4e5f2c' : '#819635');
    }
  });
  // What is fastened to the trunk takes its depth. The trunk already closes the ground.
  E.stands(foot, { open: true });
}

// Broad shelves of leaves hang over the branches. The back is in shade,
// the little sprays on the sunny edge show both faces of the leaf.
function oakLeaves(E, felled, sway, sun, back) {
  const { R, season, wx, T } = E;
  if (season === 3) return;
  const [night, deep, green, lit, gold] = [
    ['#213c2d', '#345d2f', '#588536', '#86b339', '#cadd63'],
    ['#193b32', '#255332', '#437533', '#76a53a', '#bad064'],
    ['#542f29', '#834023', '#b45928', '#df8a2b', '#ffcc54']
  ][season];
  const shelves = back ?
    [[168, 44, 72, 27], [259, 25, 89, 30], [339, 4, 51, 26], [215, 8, 70, 30], [428, 17, 65, 27], [477, 38, 52, 21]] :
    [[193, 9, 60, 24], [256, 7, 54, 26], [318, 14, 52, 24], [142, 35, 49, 23],
      [112, 51, 31, 14], [204, 37, 42, 16], [269, 48, 39, 16], [325, 36, 31, 14],
      [396, 7, 59, 24], [469, 20, 50, 22], [505, 40, 32, 16], [393, 39, 40, 15], [457, 48, 32, 12]];
  const side = sun > 0 ? 1 : -1;
  shelves.forEach(([cx, cy, w, h], i) => {
    if (felled && cx > 350) return;
    const x = cx + sway(i + 7), seed = i * 73;
    if (back) {
      landBlob(R, x, cy, w, h, night);
      landTufts(R, [x, cy, w, h], i + 51, 17, night, deep, sun, sway);
      return;
    }
    landBlob(R, x, cy + 2, w, h, deep);
    landBlob(R, x - side * 3, cy - 3, w - 4, h - 2, green);
    for (let j = 0; j < 26; j++) {
      const a = j * 2.4, r = Math.sqrt((j + 1) / 26);
      const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
      const u = x + Math.round(dx * w) + sway(i + j), v = cy + Math.round(dy * h);
      const size = 6 + Math.floor(wildHash(seed, j, 2111) * 9), high = dy + dx * side * 0.35 < 0.15;
      const c = high ? lit : green, shade0 = high ? green : deep;
      landBlob(R, u, v + 2, size, 5 + j % 3, shade0);
      landBlob(R, u - side * 2, v - 1, size - 2, 4 + j % 3, c);
      if (high && j % 3) R(u - 3 - side * 3, v - 4, 5 + j % 4, 2, gold);
      for (let k = 0; k < 6; k++) {
        const lx = u + Math.round((wildHash(k + seed, j, 2112) * 2 - 1) * size), ly = v + (k * 5 + j) % 15 - 7;
        R(lx, ly, 2 + k % 3, 1, k % 3 === 0 ? shade0 : high ? gold : lit);
        if (k % 2) R(lx + 2, ly + 1, 2, 1, c);
      }
    }
    if (season === 2) {
      const u = (T * 0.09 + i * 0.17) % 1;
      R(cx + Math.round(Math.sin(u * 9 + i) * 12 + (wx.gust || 0) * u * 40), Math.round(cy + h + u * (164 - cy - h)), Math.sin(u * 20 + i) > 0 ? 3 : 1, 2, i % 2 ? gold : lit);
    }
  });
}

// The chain leaves two scars. New cloth goes round the oak above them.
// Flowers, grain and a little cup are left at the roots.
function oakGifts(E, X, hw, ribbon) {
  const { R, T, wx } = E;
  for (const y of [148, 154]) {
    const w = hw(y);
    for (let q = -w; q < w; q += 4) {
      R(X + q, y, 3, 1, '#311c19'); R(X + q + 1, y + 1, 2, 1, '#a16839');
    }
  }
  if (!ribbon) return;
  const x = X - hw(118), wave = Math.round(Math.sin(T * 2.4) * 2 + (wx.gust || 0) * 4);
  for (let q = 0; q < 2 * hw(118); q++) {
    const h = Math.round(Math.sin(q * 0.11) * 2);
    R(x + q, 117 + h, 1, 4, '#8f2221'); R(x + q, 117 + h, 1, 3, '#d63629'); R(x + q, 117 + h, 1, 1, '#ff8f4a');
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const dx = Math.round(((d < 0 ? 12 : 3) + wave) * i / 10), y = 118 + (d < 0 ? Math.round(i * 0.6) : i);
      R(x - dx, y, 4, 2, d < 0 ? '#d63629' : '#99221b'); R(x - dx, y, 3, 1, d < 0 ? '#ff7841' : '#ed4931');
    }
  }
  R(x - 2, 116, 6, 5, '#aa231b'); R(x - 1, 116, 4, 3, '#ffac52');
  X -= 6;
  const y = 157;
  R(X + 22, y - 3, 12, 4, '#884221'); R(X + 23, y, 10, 2, '#653021');
  R(X + 21, y - 4, 14, 2, '#e39342'); R(X + 23, y - 5, 9, 2, '#f5cf77');
  for (let q = 0; q < 4; q++) {
    const px = X + 22 + 3 * q, py = y - 7 - q % 3 * 2;
    R(px, py, 1, y - py - 5, '#819039'); R(px - 1, py, 3, 2, q % 2 ? '#fff3bf' : '#ee4532'); R(px, py, 1, 1, '#ffc335');
  }
  R(X + 15, y - 2, 5, 4, '#a64928'); R(X + 14, y - 3, 7, 1, '#f3b458'); R(X + 16, y - 3, 3, 1, '#74b2ba');
}

// The upper knots never move. The board, the child's hands and the lower
// knots all take their places on the same two straight lengths of rope.
function oakSwing(R, T, angle, child, watch, wave, me) {
  const pivot = 431, top = 64, len = 66, dx = Math.sin(angle), dy = Math.cos(angle);
  const sx = pivot + Math.round(dx * len), sy = top + Math.round(dy * len);
  landBlob(R, pivot, 176, 13, 2, 'rgba(150,128,84,.5)');
  R(sx - 8, 174, 16, 2, 'rgba(0,0,0,.15)');
  for (const off of [-7, 7]) {
    for (let q = 0; q <= len; q++) {
      const x = pivot + off + Math.round(dx * q), y = top + Math.round(dy * q);
      R(x, y, 1, 1, '#77522e'); R(x + 1, y, 1, 1, q % 4 ? '#d8b466' : '#fff1b2');
    }
    R(pivot + off, top - 6, 2, 9, '#c18b47');
    for (const y of [top, sy]) {
      const x = (y === top ? pivot : sx) + off;
      R(x - 1, y - 1, 4, 4, '#714625'); R(x - 1, y, 4, 1, '#edbe6e'); R(x, y + 2, 3, 1, '#b88848');
    }
  }
  R(sx - 9, sy, 20, 3, '#56341f'); R(sx - 9, sy, 20, 1, '#dc9e55'); R(sx - 4, sy + 1, 10, 1, '#ab6b38');
  if (!child) return;
  const d = watch && me && me.x > pivot ? 1 : -1, kick = Math.round(Math.cos(T * 1.7) * (watch ? 1 : 3));
  const o = { skin: '#dc9f73', hair: '#69371f', tunic: '#c8362a', staff: 1, face: wave ? 'up' : 'down' }, k = personKind(o);
  const P = (x, y, w, h, c) => sprPut(sx + x, sy + y, w, h, c, 1), A = (x, y, w, h, c) => sprPut(sx + x, sy + y, w, h, c, 0);
  _spr.n = 0;
  for (const s of [-1, 1]) {
    const foot = 2 * s + kick, hand = s * 7 + Math.round(dx * (len - 9)) - Math.round(dx * len), hi = wave && s === d;
    for (let q = 0; q < 6; q++) {
      P(s * 2 + Math.round(kick * q / 5), q, 2, 1, o.skin);
      const hx = hi ? s * (6 + Math.round(Math.sin(T * 8))) : hand;
      P(Math.round(s * 3 + (hx - s * 3) * q / 5), -8 - (hi ? q : 0), 2, 2, q < 2 ? o.tunic : o.skin);
    }
    P(foot - 1, 5, 3, 2, '#784529'); A(foot, 5, 2, 1, '#c68045');
  }
  P(-3, -10, 8, 10, o.tunic); A(-3, -9, 2, 9, '#95231e'); A(-3, -2, 8, 1, '#ffb249');
  personHead((x, y, w, h, c) => P(d > 0 ? x + 1 : 1 - x - w, y + 17, w, h, c),
    (x, y, w, h, c) => A(d > 0 ? x + 1 : 1 - x - w, y + 17, w, h, c), o, k);
  personLay(R);
}

// A two-man crosscut saw. It goes away with them if they leave in peace.
function oakSaw(R, x, y) {
  R(x, y, 44, 3, '#707486'); R(x, y, 44, 1, '#f2ebc7'); R(x + 6, y + 1, 32, 1, '#c3c9ce');
  for (let q = 1; q < 43; q += 3) R(x + q, y + 3, 2, 1, '#474558');
  for (const h of [x - 2, x + 43]) {
    R(h, y - 6, 3, 10, '#502c1f'); R(h + 1, y - 5, 1, 8, '#cc7939');
    R(h, y - 1, 3, 2, '#93532d'); R(h + 1, y, 1, 1, '#fbd376');
  }
}

PLACE_SCENES.land_oak = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = oakFacts(), SE = E.season, X = OAK.x, FOOT = OAK.foot, sun = sceneSun, day = (1 - sky.night) * (1 - (wx.over || 0) * 0.6);
  // Where the lanista is, for whoever takes notice of him; and, while the place is looked at, what it remembers from one
  // frame to the next (kept with prov.scene, and gone with it): how its story stood a moment ago, so that the moment the
  // oak is saved can be seen to happen (rel); the squirrel, when it has been frightened up the tree; the starlings, when
  // they have been put up.
  const { scn, me } = landHere(OAK.name);
  const nearTo = (x, y, r) => !!me && Math.hypot(me.x - x, (me.y - y) * 1.5) < r;
  let rel = null;
  if (scn) { const now = f.siege ? 'siege' : f.stands ? 'stands' : f.felled ? 'felled' : '';
    if (scn.oakWas === 'siege' && now === 'stands') { scn.release = { t: T, ran: !scn.told, cx: scn.oakCx || 0 }; if (scn.release.ran) scn.sawLeft = scn.oakCx || 0; }      // (settled beside the picture, they walk off with their saw; driven off in a fight, they run, and leave it)
    scn.oakWas = now; if (f.siege) scn.oakCx = f.away ? 50 : 0; if (!f.stands) { scn.release = null; scn.sawLeft = undefined; }
    if (scn.release) rel = { u: T - scn.release.t, ran: scn.release.ran, cx: scn.release.cx }; }
  const going = !!rel && rel.u >= 0 && rel.u < 8;
  const gust = wx.gust || 0, sway = i => Math.round(Math.sin(T * 0.7 + sceneRun('gust', T, gust) * 1.6 + i * 1.9) * (0.7 + gust * 2.2));
  // ---- the fields, as far as the hedge: strips of them, as each household sows its own ----
  const grass = ['#7fa24a', '#8c9a46', '#8d8644', '#7d7c58'][SE], grassD = shade(grass, 0.8), grassL = shade(grass, 1.16);
  R(0, 122, 590, 68, grass);
  { const strips = [['#9cae52', '#b9a94e', '#a08a4a', '#8a8062'], ['#6f9440', '#d2b95a', '#7a6a44', '#75705a'], ['#8a6a48', '#8a9a46', '#8a6a48', '#6e6654']];
    for (let i = 0, x = 0; x < 590; i++) { const w = 46 + (i * 37) % 50; R(x, 122, w, 9, strips[i % 3][SE]); R(x, 122, 1, 9, 'rgba(40,30,10,.18)'); for (let q = 0; q < w; q += 4) R(x + q + (i % 2), 124 + (q % 3) * 2, 2, 1, 'rgba(255,250,210,.10)'); x += w; }
    for (let y = 131; y < 137; y++) { ctx.globalAlpha = (137 - y) / 7; R(0, y, 590, 1, grassL); } ctx.globalAlpha = 1; }
  for (let x = 0; x < 590; x += 3) { const h = wildHash(x, 2, 2101); R(x, 119 - Math.round(h * 3), 3, 4 + Math.round(h * 3), SE === 3 ? '#5a5a48' : SE === 2 ? '#6a6a34' : '#4a6a36'); if (h > 0.86) { const tc = SE === 3 ? '#62604e' : SE === 2 ? '#8a6a2c' : '#3f6032'; landBlob(R, x + 1, 114, 5, 5, tc); landBlob(R, x - sun, 112, 3, 2, shade(tc, 1.2)); R(x, 119, 2, 3, '#3a2a1c'); } }      // the hedge, and a tree in it here and there
  // the town, small, where the road goes: its wall, the gate, a roof or two and the bakers' smoke
  R(18, 108, 78, 13, '#d8c9a8'); R(18, 108, 78, 1, '#efe4c8'); R(18, 119, 78, 2, '#b8a888'); for (let q = 0; q < 78; q += 5) R(18 + q, 106, 3, 2, '#d8c9a8');
  R(52, 111, 8, 10, '#5a4632'); R(53, 112, 6, 9, '#3a2a1c'); R(48, 104, 16, 5, '#cbbd9c'); R(48, 104, 16, 1, '#efe4c8');
  for (const [rx, rw] of [[24, 14], [68, 12], [82, 10]]) { R(rx, 102, rw, 4, '#b5522e'); R(rx, 102, rw, 1, '#d87650'); R(rx + 1, 106, rw - 2, 2, '#e8dcc0'); }
  for (let q = 0; q < 5; q++) { const u = (T * 0.12 + q * 0.2) % 1; ctx.globalAlpha = 0.35 * (1 - u); R(74 + Math.round(u * 10 * (1 + gust * 2)), 100 - Math.round(u * 16), 2 + Math.round(u * 3), 2, '#e8e2d8'); } ctx.globalAlpha = 1;
  // the road out from the gate (as wide as the gate where it leaves it, and under the middle of it), and the path the town has worn from it to the tree
  E.bare(() => { for (let y = 121; y < 190; y++) { const k = Math.max(0, y - 122) / 68, cxr = 56 - k * 68, w = 8 + k * 21; R(cxr - w / 2, y, w, 1, y % 5 === 0 ? '#b09a6c' : '#bca87a'); } });
  for (let i = 0; i < 60; i++) { const k = i / 60, px = 24 + k * 226, py = 172 - Math.sin(k * Math.PI) * 3 + k * 1; R(px, py, 5, 2, 'rgba(188,168,122,.75)'); if (i % 4 === 0) R(px + 1, py + 2, 3, 1, 'rgba(120,100,60,.3)'); }
  // grass: tufts, and what the season puts in it
  for (let i = 0; i < 240; i++) { const gx = (i * 97 + 13) % 588, gy = 136 + Math.round(wildHash(i, 8, 53) * 52), tall = i % 7 === 0; R(gx, gy - (tall ? 2 : 1), 1, tall ? 3 : 2, i % 3 ? grassD : grassL); if (tall) R(gx + 1, gy - 1, 1, 2, grassL); }
  if (SE === 0) for (let i = 0; i < 70; i++) R((i * 131 + 40) % 586, 138 + Math.round(wildHash(i, 7, 50) * 49), 1, 1, i % 3 ? '#f4f0e0' : '#f2e08a');
  if (SE === 1) for (let i = 0; i < 40; i++) { const gx = (i * 151 + 22) % 586, gy = 138 + (i * 41) % 50; R(gx, gy, 2, 1, '#c8342a'); R(gx, gy + 1, 1, 2, '#5a7a3a'); }
  landAir(E, 122);
  // ---- the shade of it, on the ground: all of it, or what is left ----
  const shW = f.felled ? 118 : 172, shX = X + (f.felled ? -34 : 6) + sun * Math.round(4 + sky.shadow.len * 1.6), bare = SE === 3;
  { const a = (bare ? 0.08 : 0.2) * (0.35 + 0.65 * day) + 0.04; landBlob(R, shX, 172, shW, 15, `rgba(22,40,18,${a.toFixed(3)})`); landBlob(R, shX - sun * 8, 171, Math.round(shW * 0.8), 11, `rgba(22,40,18,${(a * 0.6).toFixed(3)})`);
    if (!bare && day > 0.4 && sky.sun) for (let i = 0; i < 26; i++) { const u = wildHash(i, 7, 2102), v = wildHash(i, 9, 2103), on = Math.sin(T * 0.9 + i * 2.3) > -0.3; if (on) R(shX - shW * 0.8 + u * shW * 1.6 + sway(i), 162 + v * 20, 2 + (i % 3), 1, 'rgba(255,246,190,.2)'); } }      // light coming down through the leaves, and moving when they do
  if (SE === 2) for (let i = 0; i < 90; i++) { const u = wildHash(i, 3, 2104), v = wildHash(i, 4, 2105); R(shX - shW + u * 2 * shW, 158 + v * 28, 2, 1, ['#c08a30', '#a8642a', '#d8a83a'][i % 3]); }      // its leaves, down
  if (E.snow > 0.03) { ctx.globalAlpha = 0.8 * E.snow; R(0, 122, 590, 68, '#eef3f9'); ctx.globalAlpha = E.snow; for (let i = 0; i < 80; i++) R((i * 97 + 13) % 580, 126 + Math.round(wildHash(i, 8, 62) * 61), 6 + (i % 4) * 4, 1, i % 3 ? 'rgba(176,196,222,.5)' : 'rgba(255,255,255,.9)'); ctx.globalAlpha = 1; }
  else if (SE === 3) for (let i = 0; i < 60; i++) R((i * 97 + 13) % 580, 126 + Math.round(wildHash(i, 8, 62) * 61), 5 + (i % 4) * 3, 1, 'rgba(240,246,252,.28)');      // frost
  E.wet(122);      // (the wet, and the puddles: on the ground, and so behind the tree and whoever is under it)

  // ---- the oak ----
  const hw = y => 17 + (y > 138 ? Math.round(((y - 138) * (y - 138)) / 34) : 0) + (y < 86 ? Math.round((86 - y) / 3) : 0);
  landBlob(R, X + sun * 8, FOOT + 2, 44, 5, 'rgba(10,20,8,.28)');
  oakLeaves(E, f.felled, sway, sun, true);
  oakArms(E, f.felled);
  E.stands(FOOT);
  oakBole(E, X, FOOT, hw, sun);

  // ---- what is hung on it, and who is at it ----
  // A squirrel, up the trunk and down again. While the chain is on the oak it comes down as far as the chain, sits on
  // it a moment, goes on down over both turns of it to the roots, and back up over them: it is painted after the
  // chain then (below, with whoever is here), so that it is seen to cross it.
  const squirrel = () => landFaint(E, landBy(sky.night, 0.4), () => {
    if (sky.night > 0.4 || wx.rain > 0.3) return;
    const q = (T * 0.09) % 1, TOP = 88, CH = 143, FOOT2 = f.siege ? 157 : 150, c = '#a8703c', tail = '#c08a50';
    let sy, up, sit = false;
    if (!f.siege) { up = q < 0.5; sy = up ? FOOT2 - q * 2 * (FOOT2 - TOP) : TOP + (q * 2 - 1) * (FOOT2 - TOP); }
    else if (q < 0.34) { up = false; sy = TOP + q / 0.34 * (CH - TOP); }
    else if (q < 0.5) { sit = true; up = true; sy = CH; }
    else if (q < 0.6) { up = false; sy = CH + (q - 0.5) / 0.1 * (FOOT2 - CH); }
    else { up = true; sy = FOOT2 - (q - 0.6) / 0.4 * (FOOT2 - TOP); }
    // somebody under the tree: it is off up the trunk into the leaves, and does not come down again until he has gone and it would be at the top anyway
    if (scn) { const S = scn.sq || (scn.sq = { y: sy, hid: false, t: T }), dt = clamp(T - S.t, 0, 0.1); S.t = T;
      if (nearTo(X + 8, 176, 46)) { S.hid = true; S.y = Math.max(60, Math.min(S.y, sy) - 170 * dt); }
      else if (S.hid) { if (sy < 98) { S.hid = false; S.y = sy; } else S.y = Math.min(S.y, 70); }
      else S.y = sy;
      if (S.hid) { if (S.y < 84) return; sy = S.y; up = true; sit = false; } }
    sy = Math.round(sy); const sx = X + hw(sy) - 9;
    if (sit) { const fl = Math.sin(T * 9) > 0.3 ? 1 : 0, nib = Math.sin(T * 14) > 0 ? 1 : 0; R(sx - 1, sy, 4, 4, c); R(sx, sy - 3, 3, 3, c); R(sx, sy - 4, 1, 1, c); R(sx + 2, sy - 4, 1, 1, c); R(sx + 1, sy - 2, 1, 1, '#1c1310'); R(sx - 1, sy - 1 + nib, 1, 1, '#e8d8b8'); R(sx + 3, sy - 2 - fl, 2, 5, tail); R(sx + 4, sy - 4 - fl, 2, 3, tail); R(sx - 1, sy + 4, 2, 1, '#6e4a26'); return; }      // sat up on the chain, with something in its hands, its tail going
    R(sx, sy, 3, 4, c); R(sx, sy + (up ? -2 : 4), 3, 2, c); R(sx + 2, sy + (up ? 3 : -3), 2, 4, tail); R(sx + 1, sy + (up ? -2 : 5), 1, 1, '#1c1310');
  });
  if (f.siege) {                                 // the chain, twice round
    for (const cy of [148, 154]) for (const side of [-1, 1]) { const w = hw(cy); R(side < 0 ? X - w : X + w - 3, cy - 1, 3, 4, '#3f3020'); }      // (where the chain bites into the bark, each side: the chain itself is painted with her, below)
  }
  if (f.stands) oakGifts(E, X, hw, !going || rel.u >= 6);
  if (!f.siege) squirrel();
  E.stands();

  oakLeaves(E, f.felled, sway, sun, false);

  // ---- starlings: they have the oak to themselves until somebody walks under it; then up, out over the field and round, and back ----
  { const perch = [[174, 52], [203, 19], [222, 37], [263, 20], [305, 13], [321, 32], [150, 46], [215, 29], [283, 22], [343, 9], [251, 14], [190, 46], [364, 29], [128, 40]], awake = sky.night < 0.5 && wx.rain < 0.4;
    if ((scn && awake) && me && me.moving && me.x > 150 && me.x < 400 && !(T - (scn.flock === undefined ? -99 : scn.flock) < 11)) scn.flock = T;
    const u = scn && scn.flock !== undefined ? (T - scn.flock) / 5.5 : 2, up = u >= 0 && u < 1;
    perch.forEach(([px, py], i) => {
      if (!up) { const hop = awake && Math.sin(T * 1.3 + i * 2.7) > 0.93 ? 1 : 0; R(px, py - hop, 3, 2, '#2a2a33'); R(px + (i % 2 ? 3 : -1), py - hop, 1, 1, '#e8b545'); R(px + (i % 2 ? -1 : 3), py + 1 - hop, 1, 1, '#2a2a33'); return; }
      const lag = clamp(u * 1.25 - i * 0.018, 0, 1), k = Math.sin(lag * Math.PI), bx = px + (90 - px - i * 9) * k + Math.sin(lag * 7 + i) * 14 * k, by = py + (70 - py + (i % 5) * 7) * k * 0.8 - Math.sin(lag * Math.PI * 2) * 16, wg = Math.sin(T * 22 + i) > 0 ? 1 : 0;
      R(bx, by, 3, 1, '#2a2a33'); R(bx - 2, by - wg, 2, 1, '#3a3a44'); R(bx + 3, by - wg, 2, 1, '#3a3a44'); });
  }

  // ---- the swing, on the great limb: and a child on it, when there is nothing to keep children away ----
  if (!f.felled) {
    E.stands(176); E.shut(424, 173, 438, 179);      // (it hangs over the bare place under it, and nobody stands in the way of it)
    const child = !f.siege && !going && sky.night < 0.4 && wx.rain < 0.3 && SE !== 3, watch = child && (f.used || nearTo(431, 178, 96)), a = child ? Math.sin(T * 1.7) * (watch ? 0.05 : 0.2) : Math.sin(T * 0.9) * 0.02 * (1 + gust * 6);
    oakSwing(R, T, a, child, watch, f.used && Math.sin(T * 0.5) > 0.2, me);
    E.stands();
  } else {
    E.bare(() => { landBlob(R, 432, 176, 26, 4, '#d8c08a'); landBlob(R, 428, 175, 16, 2, '#ead6a2'); for (let i = 0; i < 26; i++) R(398 + (i * 17) % 76, 168 + (i * 7) % 14, 2, 1, i % 2 ? '#ead6a2' : '#b8935a'); });      // sawdust, and chips
    for (const [x, y, d, w, h] of [[462, 175, 1, 22, 7], [396, 177, -1, 12, 5]]) {
      E.stands(y);
      R(x, y - h, w, h, '#5b3926'); R(x, y - h, w, 1, '#b6814d'); R(x + 3, y - h + 2, w - 5, 1, '#845031');
      R(x, y - 1, w, 1, '#361e1c');
      const face = d > 0 ? x + w : x;
      landBlob(R, face, y - Math.ceil(h / 2), 3, Math.ceil(h / 2) + 1, '#c68a4a');
      landBlob(R, face, y - Math.ceil(h / 2), 2, Math.ceil(h / 2), '#ffdb8b'); R(face - 1, y - 4, 1, 2, '#b37842');
      E.stands();
    }
    for (const y of [180, 186]) for (let q = 0; q < 150; q += 3) R(440 + q, y + Math.round(q / 60), 2, 1, 'rgba(60,44,20,.22)');                                                                  // the ruts of the cart that took the rest
  }

  // ---- whoever is here ----
  const people = [];
  const senna = { long: true, tunic: '#7a9a5a', skin: '#d9a57c', hair: '#6a4a2a' };
  const cutLook = { staff: 1, tunic: '#844c38', skin: '#c9966c', hair: '#3a2a1c' };
  const cutMen = [[430, 178, 0], [452, 174, 1], [474, 180, 2]].map(([x, y, i]) => [x, y, {
    tunic: ['#b67838', '#536e63', '#90442e'][i], skin: TOWN_SKINS[i], hair: ['#5b3225', '#2a1c14', '#96673a'][i], bald: i === 2, staff: 1
  }]);
  if (f.siege) {
    const cx = f.away ? 50 : 0, thin = f.t.step >= 2;
    people.push([166, () => {
      R(X - 21, 163, 41, 5, '#31385e'); R(X - 21, 164, 41, 3, '#546c9a');
      for (let q = -20; q < 20; q += 4) {
        R(X + q, 164, 1, 3, '#e3ba72'); R(X + q, 168, 2, 1, '#efd196');
      }
      // A heel of bread and a water skin, with the cork still tied to the neck.
      R(X - 19, 160, 7, 4, '#944920'); R(X - 18, 159, 5, 3, '#e8993d');
      R(X - 16, 159, 1, 2, '#ffe28e'); R(X - 13, 161, 2, 3, '#ffdf8c');
      R(X + 13, 158, 6, 7, '#673521'); R(X + 14, 158, 4, 6, '#bf7132');
      R(X + 15, 155, 2, 3, '#703b25'); R(X + 14, 157, 4, 1, '#e9c06c');
      R(X + 14, 160, 1, 3, '#ffb65e');
      const links = (put, x0, x1) => { for (const cy of [148, 154]) { const w = hw(cy), a0 = Math.max(x0, X - w), a1 = Math.min(x1, X + w); if (a1 > a0) put(a0, cy + 2, a1 - a0, 1, 'rgba(0,0,0,.4)'); for (let q = -w, n = 0; q < w; q += 3, n++) { const a = Math.max(x0, X + q), b = Math.min(x1, X + q + 3); if (b <= a) continue; put(a, cy + (n % 2), b - a, 2, n % 2 ? '#7c848c' : '#d0d8e0'); if (n % 2 === 0 && X + q + 1 >= a && X + q + 1 < b) put(X + q + 1, cy, 1, 1, '#ffffff'); } } };      // the chain: twice round the oak, and round her with it, across the chest and the waist (links: what of it is between two columns of the picture, with the brush it is given)
      links(R, 0, 590);      // (it is painted on the oak; what of it lies on her is said of her, with the turn of it that goes down to her wrist)
      R(X + 3, 151, 6, 7, '#8d9094'); R(X + 3, 151, 6, 1, '#c1c7cc'); R(X + 4, 148, 4, 3, '#5c6268'); R(X + 5, 149, 2, 2, '#3f3020'); R(X + 5, 154, 2, 2, '#22262c');      // and the padlock, which is a ploughman's, and big
      landSitter(R, X - 2, 166, 1, { ...senna, thin, turn: !!me && me.x < X - 12 && nearTo(X, 172, 190), on: (P, A) => { links((x, y, w, h, c) => A(x - X + 2, y - 166, w, h, c), X - 7, X + 1); A(-5, -10, 2, 5, '#7c848c'); A(-6, -6, 4, 1, '#d0d8e0'); } });      // (she watches the lanista while he is anywhere near on that side of her, and the saw the rest of the time)
    }]);
    // the foreman, and his document: he cannot keep still. A few paces, the document unrolled and read again, a few paces back; and when the lanista comes near he stands and faces him
    people.push([172, () => { const c = (T * 0.09) % 1, by = nearTo(402 + cx, 174, 64), fx = 402 + cx + Math.round(by ? 0 : c < 0.22 ? c / 0.22 * 12 : c < 0.5 ? 12 : c < 0.72 ? 12 - (c - 0.5) / 0.22 * 12 : 0), walking = !by && (c < 0.22 || (c >= 0.5 && c < 0.72)), d = by ? (me.x > fx ? 1 : -1) : c < 0.22 ? 1 : -1, reads = !by && c >= 0.24 && c < 0.48;
      E.P(fx, 172, d, Object.assign(reads ? { staff: 1, hand: [2, -21], on: (P, A) => { P(4, -27, 7, 10, '#f5dfad'); A(4, -27, 7, 1, '#fff1ce'); for (let q = 0; q < 3; q++) A(5, -25 + 2 * q, 5 - q, 1, Math.floor(T * 2) % 3 === q ? '#55301d' : '#aa8753'); A(8, -20, 2, 2, '#bd331d'); } } : { item: 'scroll', moving: walking, walk: T * 9 }, cutLook)); }]);      // (unrolled before him while he reads it, and the line he is at)
    cutMen.forEach(([wx2, wy, look]) => people.push([wy, () => landSitter(R, wx2 + cx, wy, -1, Object.assign({ turn: !!me && me.x > wx2 + cx + 8 && nearTo(wx2 + cx, wy, 110) }, look))]));      // his men, in the grass: a head comes round when somebody walks behind them
    people.push([185, () => {
      const sx = 414 + cx; oakSaw(R, sx, 183);
      R(sx + 52, 175, 3, 11, '#633521'); R(sx + 53, 177, 1, 8, '#d7924a');
      R(sx + 50, 173, 8, 4, '#53525c'); R(sx + 48, 172, 4, 6, '#9298a0'); R(sx + 48, 172, 1, 6, '#f1edd1');
    }]);
  }
  if (f.siege) people.push([166.5, squirrel]);
  // The oak is saved, and it is seen: the chain falls, the woodcutters get up and go (walking, with the saw on two
  // shoulders; or at a run without it, if they were fought), and Senna gets to her feet and comes away from the trunk.
  if (going) { const cx = rel.cx, u = rel.u, v = rel.ran ? 130 : 44, up2 = u > 0.9, dx = Math.max(0, u - 0.9) * v;
    people.push([166, () => { for (let q = 0; q < 14; q++) R(X - 20 + q * 3, 163 + ((q * 5) % 3), 3, 2, q % 2 ? '#7c848c' : '#d0d8e0'); R(X + 6, 161, 6, 5, '#8d9094'); R(X - 16, 160, 26, 6, '#8a7a5a'); R(X - 16, 160, 26, 1, '#a8976e'); }]);      // the chain, where it fell
    const k = clamp((u - 2.6) / 2.8, 0, 1), sxx = Math.round(X - 2 + (250 - (X - 2)) * k), syy = Math.round(169 + k);
    people.push([u < 1.6 ? 166.2 : syy, () => (u < 1.6 ? landSitter(R, X - 2, 166, 1, senna) : E.P(sxx, syy, k > 0 && k < 1 ? -1 : 1, Object.assign({ moving: k > 0 && k < 1, walk: T * 9 }, senna)))]);
    if (402 + cx + dx < 612) people.push([172, () => (up2 ? E.P(Math.round(402 + cx + dx), 172, 1, Object.assign({ item: 'scroll', moving: true, walk: T * (rel.ran ? 16 : 9) }, cutLook)) : E.P(402 + cx, 172, -1, Object.assign({ item: 'scroll' }, cutLook)))]);
    cutMen.forEach(([wx2, wy, look], i) => { const x = wx2 + cx + Math.max(0, u - 1.2 - i * 0.15) * v; if (x < 612) people.push([wy, () => (u > 1.2 + i * 0.15 ? E.P(Math.round(x), wy, 1, Object.assign({ moving: true, walk: T * (rel.ran ? 16 : 9) + i * 2 }, look)) : landSitter(R, wx2 + cx, wy, -1, look))]); });
    if (!rel.ran) { const x0 = 430 + cx + Math.max(0, u - 1.35) * v; if (x0 < 612) people.push([181, () => (u > 1.35 ? oakSaw(R, Math.round(x0) - 2, 152) : oakSaw(R, 414 + cx, 183))]); }      // the saw goes with them, on two shoulders
  }
  if (f.stands && scn && scn.sawLeft !== undefined) people.push([185, () => oakSaw(R, 414 + scn.sawLeft, 183)]);      // (or stays where it lay, if they ran)
  if (f.stands && !going) people.push([170, () => E.P(250, 170, 1, { ...senna, item: 'bucket' })]);                   // Senna, with water from the spring
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fetch') people.push([172, () => { landBlob(R, 240, 172, 9, 2, '#8a6a48'); R(232, 170, 6, 2, '#6e5236'); R(238, 152, 1, 18, '#7a5a2a'); R(236, 150, 5, 2, '#7a5a2a'); R(236, 166, 5, 5, '#8d9094'); }]);      // where to dig, and somebody's spade left in it
    else if (f.errand.kind === 'errand_fight') people.push([174, () => { for (const [wx2, wy] of [[516, 170], [538, 175]]) { R(wx2 - 7, wy - 1, 16, 2, 'rgba(0,0,0,.2)'); R(wx2 - 6, wy - 6, 12, 5, '#7c7f84'); R(wx2 - 10, wy - 9, 5, 5, '#8a8d92'); R(wx2 - 10, wy - 11, 1, 2, '#5c5f64'); R(wx2 - 7, wy - 11, 1, 2, '#5c5f64'); R(wx2 - 10, wy - 7, 1, 1, sky.night > 0.4 ? '#e8d060' : '#1c1310'); R(wx2 + 6, wy - 5, 3, 1, '#7c7f84'); } }]);      // whatever it is that has to be fought, lying up by the hedge and watching
    else people.push([172, () => E.P(526, 172, -1, townsman(4))]);                                                                                    // somebody waiting, who was told to look for the school here
  }
  // the school: under the tree, and flat on their backs in the shade once they have been told they may be
  people.push(...landParty(E, { from: 0, graze: true, mule: [112, 172], lanista: [214, 178],
    at: [[186, 174], [164, 182], [142, 176], [198, 186], [120, 184], [174, 168], [150, 166], [96, 182]],
    rest: f.used ? [[196, 180, 1], [234, 186, -1], [268, 178, 1], [330, 182, -1], [362, 176, 1], [170, 186, 1], [300, 187, -1], [140, 178, 1]] : null }));
  E.byDepth(people);
  landShown(E, OAK.name, f);
} };

// Smaller masses of leaves standing out of a greater one, all the way round it (b: [x, y, rx, ry]).
function landTufts(R, b, i, n, c, cl, sun, sway) {
  for (let q = 0; q < n; q++) { const a = (q / n) * Math.PI * 2 + wildHash(i, q, 2111) * 0.7, r = 0.8 + wildHash(q, i, 2112) * 0.24, tr = 7 + Math.round(wildHash(i * 7 + q, 3, 2113) * 8), tx = Math.round(b[0] + Math.cos(a) * b[2] * r) + sway(i + q * 3), ty = Math.round(b[1] + Math.sin(a) * b[3] * r); landBlob(R, tx, ty, tr, Math.round(tr * 0.62), c); if (cl && Math.sin(a) < 0.3) landBlob(R, tx - sun * 2, ty - 2, Math.round(tr * 0.6), Math.max(1, Math.round(tr * 0.28)), cl); }
}

// =====================================================================================================
// THE SACRED GROVE
// In the Greywood: a ring of old oaks round a clearing, a stone for what is offered, two lamps, and strips of cloth
// tied to the trees, one for every prayer. No axe is laid to these trees. The priestess is always here. She keeps
// the grove's writings in a hollow oak, and the story of the great oak comes to her for one of them. How that story
// ended is how she receives the school afterwards: she knows it, and takes less; or she turns her back, and the
// grove does not want its silver.
// =====================================================================================================
const GROVE = { name: $t('lands.GROVE.name.the_sacred_grove') };
function groveFacts() {
  const { t, end, sites } = landStory(GROVE.name, 'oak');
  return { t, end, felled: end === 'felled', stands: end === 'stands', used: landUsed(GROVE.name),
    ...landFolk(sites) };
}
// Where the priestess is, and what she is about (asked by the picture, and by whatever must know where she stands: what
// can be clicked, and what is in the lanista's way). She keeps to her ground between the stone and the lamp, sweeping or
// leaning on her staff, and turns to whoever comes near; unless the grove wants nothing of the school, when she keeps
// her back to him. When the story of the oak is being told she goes to the hollow oak for the writing and comes back
// with it (fetchT: when she set out). When an offering has just been made by a school she knows, and the men have
// lined up before the stone, she goes down the line and back (blessT: when it was made). What the place remembers of
// this is kept with it while it is looked at (prov.scene), and gone with it.
const GROVE_LINE = [[322, 181, 1], [308, 186, 1], [294, 181, 1], [280, 186, 1], [266, 181, 1], [252, 186, 1], [238, 181, 1], [224, 186, 1]];      // (where each man stands before the stone, when an offering is made)
const groveLineEnd = () => { const n = Math.min(GROVE_LINE.length, G.roster.filter(g => !g.away).length); return n ? GROVE_LINE[n - 1][0] + 6 : 338; };      // (how far along the line she has to go)
function grovePriestess(f, T) {
  const sc = landOn(), scn = sc && sc.name === GROVE.name ? sc : null, me = scn && scn.party ? scn.party.me : null;
  const out = { x: 340, y: 172, d: f.felled ? 1 : -1, item: f.felled ? 'broom' : 'staff', moving: false, walk: T * 9, sweep: undefined, inHollow: f.t.step < 2 };
  if (!scn) return out;
  const pe = G.pendingEvent, telling = !!pe && pe.id === 'wTale' && !f.t.done && f.t.step === 1 && landShows(pe);
  if (telling && scn.fetchT === undefined) scn.fetchT = T;
  if (scn.fetchT !== undefined) { const u = T - scn.fetchT, go = 2.1, wait = 0.9;      // to the hollow oak, a hand into it, and back
    // Even if the answer comes early, the writing stays here until her hand reaches it.
    out.inHollow = u < go + wait / 2;
    if (u < go) return Object.assign(out, { x: 340 + (432 - 340) * u / go, y: 172 - 8 * u / go, d: 1, moving: true });
    if (u < go + wait) {
      const k = (u - go) / wait;
      return Object.assign(out, { x: 432, y: 164, d: 1, item: undefined, reach: Math.min(1, k * 2.5, (1 - k) * 2.5), taken: !out.inHollow });
    }
    if (u < go * 2 + wait) { const k = (u - go - wait) / go; return Object.assign(out, { x: 432 - (432 - 340) * k, y: 164 + 8 * k, d: -1, moving: true, item: 'scroll' }); }
    if (telling || (scn.told && !f.t.done && f.t.step === 1)) return Object.assign(out, { item: 'scroll' }); }
  if (f.stands && scn.blessStart !== undefined) { const end = groveLineEnd(), span = 338 - end, p = (T - scn.blessStart - 0.4) * 24;
    if (p > 0 && p < span * 2 + 30) { const x = p < span ? 338 - p : p < span + 30 ? end : end + (p - span - 30); return Object.assign(out, { x, y: 175, d: p < span + 30 ? -1 : 1, moving: p < span || p > span + 30, item: undefined, bless: p < span + 30 }); } }
  const c = (T * 0.06) % 1, x = c < 0.42 ? 340 : c < 0.5 ? 340 + (c - 0.42) / 0.08 * 14 : c < 0.9 ? 354 : 354 - (c - 0.9) / 0.1 * 14, moving = (c >= 0.42 && c < 0.5) || c >= 0.9, near = !!me && Math.hypot(me.x - x, (me.y - 172) * 1.5) < 110;
  out.x = x; out.moving = moving;
  if (f.felled) { out.d = near ? (me.x > x ? -1 : 1) : moving ? (c < 0.5 ? 1 : -1) : 1; out.sweep = !moving && Math.sin(T * 3) > 0; }      // her back to him, wherever he stands, and her broom going
  else out.d = near ? (me.x > x ? 1 : -1) : moving ? (c < 0.5 ? 1 : -1) : -1;
  return out;
}
LAND_SCENES[GROVE.name] = { key: 'land_grove', facts: groveFacts,
  // the floor of the clearing, this side of the stone: and the stone, the lamps, the two near oaks and whoever stands there
  walk: { top: 148, foot: 188, start: [226, 184],
    // (an offering made: they stand in a line before the stone for a while, and then fall in behind him again)
    rest() { const sc = landOn(); return sc && sc.blessT !== undefined && (sc.blessEnd === undefined || sceneClock() < sc.blessEnd) ? GROVE_LINE : null; } },
  spots(f) {
    const out = [], st = landUseState(GROVE.name), p = grovePriestess(f, sceneClock()), px = Math.round(p.x), pb = [px - 14, 130, px + 14, 174];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_priestess'), box: pb, at: [px - 20, 178], mark: [px, 126], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fetch' ? [136, 160, 172, 184] : [472, 136, 500, 180], at: f.errand.kind === 'errand_fetch' ? [178, 185] : [468, 180], mark: f.errand.kind === 'errand_fetch' ? [154, 158] : [486, 130], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'priestess', name: $t('lands.spots.name.the_priestess'), box: pb, look: f.felled ? $t('lands.spots.look.she_goes_on_sweeping_she_does') : f.stands ? $t('lands.spots.look.she_nods_to_your_men_as_to') : $t('lands.spots.look.she_is_very_old_and_has_swept') });
    if (st) out.push({ id: 'stone', name: $t('lands.spots.name.the_stone'), box: [262, 138, 324, 172], look: st.u.off || $t('lands.spots.look.a_slab_on_two_stones_older_than') });      // (the offering itself is asked for beside the picture)
    out.push({ id: 'hollow', name: $t('lands.spots.name.the_hollow_oak'), box: [434, 78, 472, 152], look: $t('lands.spots.look.a_hollow_a_child_could_stand_in') });
    out.push({ id: 'cloths', name: $t('lands.spots.name.the_cloths'), box: [214, 58, 244, 124], look: $t('lands.spots.look.strips_of_cloth_one_for_every') });
    out.push({ id: 'lamps', name: $t('lands.spots.name.the_lamps'), box: [356, 136, 374, 172], look: $t('lands.spots.look.two_of_them_one_each_side_of_the') });
    out.push({ id: 'deer', name: $t('lands.spots.name.the_far_side_of_the_clearing'), box: [140, 112, 206, 136], look: $t('lands.spots.look.a_doe_comes_to_the_edge_of_the') });
    out.push(landWayOut());
    return out;
  } };
// The last fourteen rows spread out at the roots. The same foot is used by
// the walker whether the bark above it is lit from the left or the right.
function groveTrunk(R, x, foot, w, bark, sun, season) {
  const dark = shade(bark, 0.63), low = shade(bark, 0.79), lit = shade(bark, 1.36), rim = shade(bark, 1.48);
  const half = Math.round(w / 2), left = x - half, side = sun > 0 ? -1 : 1, tall = foot - 14;
  const slice = (y, n, h) => {
    R(x - n, y, n * 2, h, dark); R(x - n + 1, y, n * 2 - 2, h, bark);
    R(side > 0 ? x - n + 1 : x + n - 5, y, 4, h, low);
    R(side > 0 ? x + n - 3 : x - n + 1, y, 2, h, lit);
  };
  slice(0, half, tall);
  for (let i = 0; i <= 14; i++) slice(tall + i, half + Math.round(i * i / 26 * (w / 30)), 1);
  // The long furrows break up in the light and run out into the roots.
  for (let q = 3; q < w - 1; q += 4) {
    const a = left + q, bend = q > half ? 1 : -1;
    for (let j = 0; j < 7; j++) {
      const y = 9 + j * 20 + (x + q * 3) % 10, b = a + (q + j + x) % 3 - 1;
      if (y >= tall) break;
      const h = Math.min(tall - y, 14 + (x + j * q) % 10);
      R(b, y, 1, h, j % 3 ? dark : low); R(b + side, y, 1, Math.min(7, h), (q * j + x) % 5 ? lit : rim);
    }
    for (let j = 0; j < 7; j++) {
      const b = a + bend * Math.round(j * j * w / 220);
      R(b - 1, tall + j * 2, 2, 2, dark);
      if (q % 3) R(b + side, tall + j * 2, 1, 2, lit);
    }
  }
  const moss = ['#668539', '#527333', '#828039', '#74744e'][season];
  for (let i = 0; i < w; i++) {
    const u = left + (i * 7) % (w - 3), v = foot - 1 - (i * 5 + x) % 6;
    R(u, v, 3, 1, i % 3 ? moss : low);
  }
  if (w < 32) return;
  // The two trees the path goes between carry old knots and shelves of fungus.
  for (const [k, y] of [[-7, 62], [8, 137]]) {
    const a = x + (x < 300 ? k : -k);
    landBlob(R, a, y, 5, 9, lit); landBlob(R, a, y - 1, 4, 7, dark);
    R(a - 2, y - 4, 4, 8, low); R(a - 1, y - 2, 2, 6, dark);
  }
  for (let q = 0; q < 4; q++) {
    const u = x + (x < 300 ? 14 : -18) + q % 2 * 4, v = 123 + q * 7 + (x < 300 ? 8 : -42);
    R(u - 1, v, 7, 3, '#502b24'); R(u, v - 1, 5, 2, '#b45e2c');
    R(u - 1, v + 1, 7, 1, season === 3 ? '#d5cfb9' : '#f1af57');
  }
}

// A bent arm of an oak. The lower edge carries a line of shade and
// the snow follows the upper edge, even where the arm turns upwards.
function groveBough(E, arm, bark, sun) {
  const R = E.R, dark = shade(bark, 0.63), high = shade(bark, 1.4), snow = E.snow > 0.03 ? 'rgba(247,250,255,' + E.snow.toFixed(2) + ')' : '';
  for (let i = 1; i < arm.length; i++) {
    const [x, y, w] = arm[i - 1], [a, b, h] = arm[i];
    const n = Math.ceil(Math.max(Math.abs(x - a), Math.abs(y - b)) / (h < 5 ? 2 : 3));
    for (let j = 0; j < n; j++) {
      const k = j / n, u = Math.round(x + (a - x) * k), v = Math.round(y + (b - y) * k);
      const d = Math.max(3, Math.round(w + (h - w) * k)), left = u - (d >> 1), top = v - (d >> 1);
      R(left, top, d, d, dark);
      R(left, top, d, d - (d > 7 ? 2 : 1), bark);
      if (snow || d > 4) R(left, top, d, snow && d > 7 ? 2 : 1, snow || high);
      if (d > 7 && j % 2) R(u - sun, v, 3, 1, dark);
    }
  }
}

// The trees on the other side of the glade grow paler with every rank.
function groveWood(E) {
  const { R, season } = E, winter = season === 3;
  const [mist, far, mid, near] = [
    ['#9fbc80', '#789b66', '#436c50', '#25483a'], ['#94af76', '#61885c', '#365e47', '#203f35'],
    ['#e6b46c', '#be8550', '#815137', '#4a3229'], ['#a4adb0', '#879490', '#686e68', '#434341']
  ][season];
  const top = winter ? 71 : 38;
  R(0, top, 590, 122 - top, mist);
  for (let i = 0; i < 26; i++) {
    const h = Math.round(wildHash(i, 2, 2201) * 12);
    landBlob(R, i * 24, top + 3 + h, 26, 9 + h, mist);
  }
  for (let i = 0; i < 48; i++) {
    const x = Math.floor(wildHash(i, 4, 2202) * 590), y = top + i % 7;
    R(x, y, 2 + i % 3, 117 - y, far);
    R(x - 3, y + i % 18, 4, 9, far);
  }
  for (let i = 0; i < 5; i++) R(0, 77 + i * 6, 590, 6, 'rgba(232,228,170,' + (0.08 + i * 0.03).toFixed(2) + ')');
  R(0, 105, 590, 17, mid);
  for (let j = 0; j < 2; j++) {
    const c = j ? mid : far;
    for (let i = 0; i < 29; i++) {
      const k = Math.floor(wildHash(i, j + 1, 2202) * 19), x = i * 21 + k, w = 2 + j + k % 4;
      const y = (winter ? 46 : 38) + k + j * 10;
      const branch = k % 4 ? near : mid;
      R(x, y, w, 122 - y, c);
      for (const d of [-1, 1]) for (let q = 0; q < 5; q++) R(x + (d > 0 ? w - 2 : 0) + d * q * 3, y + 7 - q * (2 + i % 3) + d * (k % 5), 4, 5, c);
      if (j) {
        R(x, y + 5, w - 1, 117 - y, branch);
        R(x + 1, y + 21, 1, 101 - y, mid);
      }
      if (!winter) {
        R(x - 12, y - 9, 29, 10, c); R(x - 6, y - 13, 15, 17, c);
        R(x + 8, y - 4, 12, 7, c); R(x - 8, y - 10, 6, 2, j ? far : mist);
        for (let q = 0; q < 6; q++) {
          const u = x - 14 + (q * 13 + k) % 32, v = y - 13 + (q * 3 + k) % 16;
          R(u, v, 4 + q % 3, 3, q % 2 ? c : j ? far : mist);
          R(u - 2, v + 1, 3, 1, c);
        }
      }
      const v = 105 + j * 10 - k % 8;
      R(x - 10, v, 28, 122 - v, j ? near : mid);
      R(x - 4, v - 3, 14, 4, j ? near : mid);
      for (let q = 0; q < 9; q++) {
        const u = x - 12 + (q * 17 + k) % 30, z = v - 5 + (q * 13 + i) % 11;
        R(u, z, 2 + q % 5, 3, q % 3 ? j ? near : mid : j ? mid : far);
        if (q % 3 === 1) R(u - 1, z, 3, 1, j ? far : mist);
      }
    }
  }
}

// Faded linen, madder, saffron and the old strips that have gone the colour of bark.
// A strip has a tight knot, a short end and a long one. Only the loose ends move.
const GROVE_CLOTH = [
  ['#fcf3d7', '#e4d4af', '#a68968'], ['#ff9061', '#d63c28', '#7c211d'],
  ['#fff192', '#e9a62c', '#9c5920'], ['#b99a6e', '#947550', '#604631']
];
function groveCloth(E, x, y, w, kind, i) {
  const { R, T, wx } = E, [light, cloth, dark] = GROVE_CLOTH[kind], d = i % 2 ? -1 : 1;
  const knot = x - Math.round(w * 0.36) * d, len = (w ? 12 : 17) + i % 4 * 2;
  if (w) {
    const left = x - (w >> 1);
    R(left, y, w, 3, dark); R(left, y, w - 1, 2, cloth); R(left + 2, y, Math.round(w / 2), 1, light);
    R(left + 4, y + 2, w - 8, 1, cloth);
  } else R(x - 1, y - 3, 3, 5, dark);
  const pull = (wx.gust || 0) * 6 + Math.sin(T * 2.1 + i * 1.9) * 2;
  for (let q = 0; q < len; q += 2) {
    const k = q / len, u = knot + Math.round((pull + Math.sin(T * 3.1 - k * 4 + i) * 2.5 - d * 2) * k);
    R(u - 1, y + 2 + q, 4, 2, dark); R(u - 1, y + 2 + q, 3, 2, cloth);
    R(u + (q % 8 < 4 ? -1 : 1), y + 2 + q, 1, 2, light);
    if (q + 2 >= len) {
      R(u - 1, y + q + 1, 3, 1, kind === 1 ? '#ffbd47' : light);
      R(u - 1, y + q + 4, 1, 2, cloth); R(u + 1, y + q + 4, 1, 1, dark);
    }
  }
  R(knot - 2, y, 5, 4, dark); R(knot - 1, y, 4, 3, cloth); R(knot - 1, y, 3, 1, light);
  R(knot + d * 2, y + 3, 2, 4, cloth); R(knot + d * 3, y + 6, 2, 3, light);
}

// The long boughs on either side leave a shaft of daylight above the stone.
// The strips still hang there when the leaves have gone.
function groveRoof(E, sway, sun) {
  const { R, season, T, wx } = E;
  for (const arm of [
    [[45, 78, 20], [81, 52, 15], [125, 50, 12], [166, 37, 9], [204, 38, 7], [237, 27, 4], [254, 9, 2]],
    [[552, 77, 20], [516, 55, 16], [469, 50, 12], [435, 38, 9], [392, 39, 7], [370, 30, 6], [327, 16, 2]],
    [[115, 53, 9], [137, 24, 6], [132, 3, 2]], [[471, 50, 9], [456, 23, 7], [470, -4, 2]]
  ]) groveBough(E, arm, '#583528', sun);
  if (season !== 3) {
    const [deep, shade0, leaf, light, rim] = [
      ['#1c412f', '#356436', '#578435', '#86b53e', '#c6d858'],
      ['#183931', '#255837', '#417737', '#76a73b', '#b8ce63'],
      ['#5c2e25', '#923d20', '#bd5726', '#df802e', '#ffbf4a']
    ][season];
    // Broad clumps of leaves, with the smaller sprays catching the sun.
    const crowns = [[32, 10, 68], [113, 4, 66], [182, 2, 52], [227, 1, 33], [5, 45, 43],
      [95, 25, 47], [554, 12, 69], [480, 1, 66], [408, 8, 44], [370, 2, 34], [574, 52, 43], [500, 30, 42]];
    const clump = (x, y, w, h, c) => {
      R(x - w, y - h + 4, w * 2, h * 2 - 8, c); R(x - w + 4, y - h + 2, w * 2 - 8, h * 2 - 4, c);
      R(x - w + 7, y - h, w * 2 - 14, h * 2, c);
    };
    crowns.forEach(([x, y, w], i) => {
      const h = Math.round(w / 2);
      landBlob(R, x, y + 2, w, h, deep);
      for (let j = 0; j < 18; j++) {
        const k = i * 23 + j, a = j * 2.4, r = Math.sqrt(1 - j / 19), dx = r * Math.cos(a), dy = r * Math.sin(a);
        const u = x + Math.round(dx * w) + sway(k), v = y + Math.round(dy * h), wide = 11 + k % 7, tall = 6 + j % 5;
        if (v + tall < -3) continue;
        const lit = dy + dx * sun * 0.42 < 0.51;
        clump(u, v + 2, wide, tall, lit ? shade0 : deep);
        clump(u - sun * 2, v - 1, wide - 2, tall - 1, lit ? leaf : shade0);
        R(u - 6 - sun * 3, v - tall + 1, 12, 3, lit ? light : leaf);
        R(u - 4 - sun * 3, v - tall, 6, 1, lit ? rim : leaf);
        for (let q = 0; q < 6; q++) {
          const b = u + Math.round((wildHash(k, q, 2206) * 2 - 1) * wide), z = v + (q * 7 + k) % 15 - 6;
          R(b, z, 2 + q % 3, 1, lit && q % 2 ? light : q % 3 ? leaf : deep);
        }
      }
    });
    if (season === 2) for (let q = 0; q < 8; q++) {
      const u = (T * 0.08 + q * 0.125) % 1;
      R(70 + (q * 97) % 450 + Math.sin(u * 8) * 10 + (wx.gust || 0) * u * 60, 30 + u * 146, 2, 2, q % 2 ? light : rim);
    }
  } else {
    for (const x of [44, 118, 229, 372, 452, 480, 552]) for (const d of [-1, 1]) {
      const y = 26 + x % 33;
      groveBough(E, [[x, y, 7], [x + 18 * d, y - 24, 5], [x + 40 * d, y - 28, 3], [x + 54 * d, y - 46, 1]], '#50372c', sun);
      landLimb(R, x + 18 * d, y - 24, x + 15 * d, y - 48, 2, 1, '#473026', 0, 0);
      landLimb(R, x + 33 * d, y - 28, x + 37 * d, y - 40, 2, 1, '#473026', 0, 0);
    }
  }
  [[96, 50, 3], [126, 50, 0], [149, 43, 2], [175, 37, 1], [199, 38, 0], [390, 38, 1],
    [412, 39, 0], [434, 38, 2], [464, 48, 3], [501, 53, 1]].forEach(([x, y, c], i) => groveCloth(E, x, y, 0, c, i));
}

// The stone stands on two older stones. The red wool hangs over the front,
// clear of the dish. The silver and the smoke are there only after a gift.
function groveStone(E, used) {
  const { R, T, wx } = E;
  R(264, 168, 62, 3, 'rgba(0,0,0,.23)');
  E.stands(169);
  for (const x of [272, 309]) {
    R(x, 156, 9, 13, '#51453b'); R(x, 159, 7, 9, '#887459'); R(x, 160, 2, 7, '#bfab84');
    R(x + 3, 161, 2, 5, '#635845'); R(x + 5, 161, 1, 5, '#a89a75'); R(x, 167, 9, 1, '#756e51');
  }
  R(264, 150, 62, 8, '#604e43'); R(265, 149, 60, 8, '#a19379');
  R(265, 149, 60, 2, '#ead5ad'); R(265, 151, 58, 1, '#cbb395'); R(266, 156, 58, 1, '#87725d');
  for (let q = 0; q < 14; q++) {
    const x = 267 + q * 4;
    R(x, 153, 2, 2, '#766047'); R(x + 1, 154, 2, 1, '#d5bd93');
  }
  for (const x of [265, 318, 322]) {
    R(x, 149, 4, 2, '#788045'); R(x + 1, 151, 2, 2, '#5c653c'); R(x + 2, 148, 2, 1, '#b5bd62');
  }
  R(305, 149, 11, 13, '#762321'); R(306, 149, 8, 12, '#bb3422'); R(306, 149, 1, 12, '#ef7643');
  R(305, 149, 11, 1, '#ec8643'); R(305, 159, 11, 1, '#ffbc48');
  R(309, 153, 3, 4, '#e19830'); R(308, 152, 5, 2, '#ffe496'); R(310, 151, 1, 1, '#ffe496');
  for (let x = 306; x < 316; x += 2) R(x, 162, 1, 2 + x % 3, '#df9a40');
  // A small clay bird and a sprig of oak. The bowl is full of dark ashes.
  R(309, 145, 6, 4, '#954724'); R(309, 145, 5, 2, '#e59a54'); R(308, 142, 3, 4, '#d68143');
  R(307, 143, 2, 1, '#ffcb71'); R(309, 143, 1, 1, '#46281e'); R(314, 144, 2, 2, '#d68143');
  R(267, 148, 11, 1, '#79552c'); R(269, 146, 5, 2, '#5d8037'); R(268, 145, 3, 2, '#94ae43');
  R(274, 144, 2, 4, '#76932f'); R(275, 143, 3, 2, '#adc754'); R(271, 147, 2, 2, '#e1a135');
  R(287, 146, 11, 4, '#713220'); R(286, 145, 13, 3, '#be5129'); R(285, 143, 15, 3, '#ee8d43');
  R(286, 144, 13, 1, '#4b2b26'); R(287, 146, 10, 1, '#f4b656'); R(289, 148, 5, 1, '#e1702d');
  if (used) {
    for (const [x, y] of [[279, 148], [282, 148], [281, 146], [300, 148], [303, 148]]) {
      R(x, y, 3, 2, '#676e88'); R(x, y - 1, 3, 2, '#d5e0ec'); R(x, y - 1, 1, 1, '#ffffff');
    }
    R(288, 144, 8, 1, '#bf3c1b'); R(290 + Math.round(Math.sin(T * 6)), 143, 3, 2, '#ffbf4c');
    E.heat(287, 136, 10, 8, 0.25);
  }
  E.stands();
  if (!used) return;
  for (let q = 0; q < 15; q++) {
    const u = (T * 0.19 + q / 15) % 1, curl = Math.sin(u * 9 - T * 1.2) * u * 6;
    const x = 292 + Math.round(curl + (wx.gust || 0) * u * u * 24);
    R(x, 142 - Math.round(u * 31), 2 + Math.round(u * 3), 3, 'rgba(255,245,219,' + (0.53 * (1 - u)).toFixed(2) + ')');
  }
}

// Two bronze lamps on slender posts. The place lights the wicks at dusk.
function groveLamp(E, x) {
  const { R } = E;
  R(x - 4, 168, 9, 2, 'rgba(0,0,0,.24)');
  E.stands(169);
  R(x - 1, 140, 2, 29, '#432821'); R(x, 141, 1, 27, '#d38c45');
  for (const y of [142, 145, 162]) {
    R(x - 2, y, 5, 3, '#693a21'); R(x - 2, y, 5, 1, '#db9238'); R(x - 1, y, 2, 1, '#ffdf78');
  }
  R(x - 1, 139, 4, 3, '#916237'); R(x - 4, 137, 9, 3, '#733923');
  R(x - 5, 136, 11, 2, '#c47d32'); R(x - 3, 137, 4, 1, '#ffcf61');
  R(x - 6, 135, 13, 1, '#5a3224'); R(x - 1, 134, 2, 2, '#40231b');
  for (const d of [-1, 1]) {
    R(x + d * 5 - 1, 133, 3, 3, '#a46126'); R(x + d * 5, 133, 1, 1, '#ffcb65');
  }
  E.lamp(x, 135, 169);
  E.stands();
}

// A writing wrapped in oilcloth, tied with a cord. The same seal is seen
// in the hollow and in her hand. A gift earns a second mark beside it.
function groveWriting(P, A, x, y, mark) {
  P(x, y, 9, 6, '#ad7645'); A(x, y, 9, 1, '#ffe1a6'); A(x, y + 1, 8, 3, '#e7bc74');
  A(x + 1, y + 2, 7, 1, '#916248'); A(x + 4, y, 1, 6, '#7f3c20');
  P(x + 3, y + 3, 3, 4, '#8b201c'); A(x + 3, y + 3, 3, 3, '#dd3020'); A(x + 4, y + 3, 1, 1, '#ff9851');
  if (mark) { P(x + 6, y + 4, 2, 3, '#a41f19'); A(x + 6, y + 4, 2, 1, '#ff6742'); }
}

function groveHollow(E, p) {
  const { R, T, sky } = E;
  landBlob(R, 452, 117, 12, 24, '#a47548'); landBlob(R, 452, 116, 11, 24, '#42271e');
  landBlob(R, 452, 117, 10, 22, '#1d1216'); R(442, 138, 22, 3, '#583321');
  R(442, 137, 21, 2, '#97653d'); R(444, 137, 13, 1, '#d68e51');
  for (const y of [130, 134]) {
    R(452, y, 9, 3, '#94582c'); R(452, y, 8, 1, '#ffe096'); R(458, y, 1, 3, '#482a22');
  }
  if (p.inHollow) groveWriting(R, R, 444, 131, false);
  if (sky.night <= 0.5) return;
  landFaint(E, landAfter(sky.night, 0.5), () => {
    const blink = Math.sin(T * 0.7) > 0.95;
    landBlob(R, 452, 117, 6, 10, '#5c4132'); landBlob(R, 452, 119, 4, 7, '#a27c53');
    for (const x of [448, 453]) {
      R(x, 110, 4, 5, '#c3a679'); R(x + 1, 111, 2, 3, blink ? '#503021' : '#ffce58');
      R(x + 1, 112, 1, 1, '#160f15'); R(x, 118, 2, 1, '#6c4731'); R(x + 1, 121, 2, 1, '#6c4731');
    }
    R(452, 114, 1, 3, '#cc8130'); R(445, 126, 14, 2, '#75452b');
  });
}

// The oak leaves on her brow and at the head of her staff are the same green
// as the woven band on her gown. She reaches into the hollow with her free hand.
function groveDress(p, T, mark) {
  const green = '#367053', gold = '#e19f35', light = '#ffdf7d';
  const o = { tunic: '#fff1cf', skin: '#d39b74', hair: '#e3dfd3', long: true, stripe: green, hem: green,
    moving: p.moving, walk: p.walk, item: p.item, sweep: p.sweep, face: p.item === 'broom' ? 'down' : undefined };
  if (p.bless) o.hand = [5, -32 - (Math.sin(T * 5) > 0 ? 1 : 0)];
  if (p.reach !== undefined) o.hand = [3 + Math.round(p.reach * 8), -21 - Math.round(p.reach * 8)];
  o.on = (P, A) => {
    A(-4, -4, 9, 1, gold); A(-1, -10, 2, 6, green); A(-4, -19, 8, 1, gold); A(0, -19, 2, 1, light);
    P(-4, -37, 7, 2, green); A(-3, -36, 5, 1, '#81a543'); P(1, -38, 2, 2, '#759539');
    A(1, -36, 2, 1, light); A(-4, -27, 2, 1, gold);
    if (p.item === 'staff') {
      P(4, -39, 3, 4, '#92512a'); A(4, -38, 3, 1, gold);
      P(3, -39, 3, 2, green); P(6, -41, 2, 3, '#7f9c35'); A(5, -36, 1, 1, light);
      A(5, -32, 1, 3, gold);
    }
    if (p.item === 'scroll' || p.taken) {
      const [x, y] = o.hand || [3, -21];
      groveWriting(P, A, x + 1, y - 4, mark);
    }
  };
  return o;
}

PLACE_SCENES.land_grove = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = groveFacts(), SE = E.season, sun = sceneSun, bare = SE === 3, day = (1 - sky.night) * (1 - (wx.over || 0) * 0.6);
  // who is where, for whatever takes notice; and what the place remembers while it is looked at (the offering just made)
  const { scn, me, nearTo } = landHere(GROVE.name);
  if (scn) { if (scn.usedWas === false && f.used) { scn.blessT = T; scn.blessStart = scn.blessEnd = undefined; } scn.usedWas = !!f.used;
    // (she does not begin until the men are in their line, or have been long enough about it; and they keep it until she has done)
    if (scn.blessT !== undefined && scn.blessStart === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.blessT > 9) { scn.blessStart = T; scn.blessEnd = T + (f.stands ? ((338 - groveLineEnd()) * 2 + 30) / 24 + 1.2 : 4.5); } } }
  const gust = wx.gust || 0, sway = i => Math.round(Math.sin(T * 0.7 + sceneRun('gust', T, gust) * 1.6 + i * 1.9) * (0.7 + gust * 2.2));
  groveWood(E);
  // ---- the floor of it ----
  const floor = ['#5f7a40', '#647a3e', '#7a6a3c', '#77745c'][SE], floorD = shade(floor, 0.8), floorL = shade(floor, 1.16);
  R(0, 122, 590, 68, floor); R(0, 122, 590, 3, 'rgba(10,20,10,.35)'); R(0, 125, 590, 6, 'rgba(10,20,10,.16)');
  for (let x = 0; x < 590; x += 5) { const h = wildHash(x, 3, 2203); if (h > 0.45) { const fy = 123 + Math.round(h * 4), c = SE >= 2 ? '#7a7040' : '#4f7a3a'; R(x, fy - 4, 1, 5, c); R(x - 2, fy - 2, 2, 1, c); R(x + 1, fy - 3, 2, 1, shade(c, 1.2)); R(x - 3, fy - 1, 1, 1, c); R(x + 3, fy - 2, 1, 1, c); } }      // ferns, along the edge of the trees
  for (let i = 0; i < 9; i++) { const u = wildHash(i, 4, 2204), v = wildHash(i, 5, 2205); landBlob(R, 20 + u * 550, 136 + v * 48, 14 + (i % 3) * 8, 3, 'rgba(60,96,44,.35)'); }                                                                    // moss
  for (let i = 0; i < 260; i++) { const gx = (i * 97 + 13) % 588, gy = 130 + Math.round(wildHash(i, 8, 59) * 58); R(gx, gy, i % 4 ? 2 : 1, 1, i % 5 === 0 ? ['#8a6a3a', '#8a6a3a', '#c08a30', '#6a5a3a'][SE] : i % 2 ? floorD : floorL); }      // last year's leaves, and this year's in autumn
  // Patches of wood sorrel grow at the edge of the shade.
  if (!bare) for (let i = 0; i < 26; i++) {
    const x = (i % 2 ? 68 : 390) + i * 17 % 138, y = 131 + i * 29 % 54, spring = SE === 0;
    R(x - 4, y, 10, 1, floorD);
    for (let j = 0; j < 3; j++) {
      const u = x - 3 + j * 3, v = y - 2 - (j + i) % 3;
      R(u, v, 1, y - v, '#445528'); R(u - 1, v, 3, 2, SE === 2 ? '#cb7632' : '#7a9c3b');
      R(u - 1, v, 2, 1, SE === 2 ? '#e6a442' : '#aec75a');
      if (spring && (j + i) % 4 === 0) R(u, v - 2, 2, 2, '#ffefcc');
    }
  }
  for (let i = 0; i < 50; i++) { const k = i / 50, px = -6 + k * 262, py = 181 - k * 10 - Math.sin(k * Math.PI) * 4; R(px, py, 6, 2, 'rgba(150,126,86,.6)'); if (i % 4 === 0) R(px + 1, py + 2, 4, 1, 'rgba(70,56,30,.3)'); }      // the path in, trodden by everybody who ever wanted anything
  if (!bare && day > 0.3) {
    landBlob(R, 300, 162, 128, 17, `rgba(255,246,190,${(0.13 * day).toFixed(3)})`);
    for (let i = 0; i < 62; i++) {
      const x = 125 + (i * 129) % 349, y = 132 + (i * 17) % 56;
      R(x + sway(i), y, 2 + i % 6, 1, 'rgba(255,241,158,.26)');
    }
  }
  for (const [gx0, gx1] of [[0, 170], [590, 420]]) { const g = ctx.createLinearGradient(gx0, 0, gx1, 0); g.addColorStop(0, 'rgba(10,22,10,.3)'); g.addColorStop(1, 'rgba(10,22,10,0)'); ctx.fillStyle = g; ctx.fillRect(Math.min(gx0, gx1), 122, 170, 68); }      // the shade of the wood on either hand, thinning toward the clearing
  landFoot(E, 122);
  if (SE === 2) for (let i = 0; i < 12; i++) { const mx = (i * 131 + 44) % 560, my = 140 + (i * 37) % 44; R(mx, my - 2, 3, 2, i % 3 ? '#c8342a' : '#e8dcc0'); R(mx + 1, my, 1, 2, '#e8e2d2'); }      // toadstools
  if (E.snow > 0.03) { ctx.globalAlpha = 0.7 * E.snow; R(0, 122, 590, 68, '#eef3f9'); ctx.globalAlpha = E.snow; for (let i = 0; i < 70; i++) R((i * 97 + 13) % 580, 126 + Math.round(wildHash(i, 8, 62) * 61), 6 + (i % 4) * 4, 1, i % 3 ? 'rgba(176,196,222,.5)' : 'rgba(255,255,255,.9)'); ctx.globalAlpha = 1; }
  else if (bare) for (let i = 0; i < 50; i++) R((i * 97 + 13) % 580, 126 + Math.round(wildHash(i, 8, 62) * 61), 5 + (i % 4) * 3, 1, 'rgba(240,246,252,.26)');
  E.wet(122);
  // ---- a doe, at the far edge of the clearing: she is off into the trees when anybody moves on her side of it, and is some time coming back ----
  if (sky.night < 0.6) landFaint(E, landBy(sky.night, 0.6), () => { { const D = scn ? (scn.deer || (scn.deer = { gone: -99 })) : { gone: -99 };
    if (scn && me && me.moving && me.x > 40 && me.x < 300 && T - D.gone > 24) D.gone = T;
    const since = T - D.gone, run = since < 1.7, back = since >= 17 && since < 24, here = run || back || since >= 24;
    if (here) { const dx = run ? 172 - since * 140 : back ? -24 + (since - 17) / 7 * 196 : 172, d = run ? -1 : 1, hop = run ? Math.abs(Math.round(Math.sin(since * 14) * 3)) : 0, dy = 132 - hop, x = Math.round(dx), c = '#a8784a', cd = '#8a5e36';
      const graze = !run && !back && (T * 0.05) % 1 < 0.6, st = back ? (Math.sin(T * 8) > 0 ? 1 : 0) : run ? (Math.sin(since * 28) > 0 ? 2 : 0) : 0, F = (px, py, w, h, col) => R(d > 0 ? x + px : x - px - w, dy + py, w, h, col);
      R(x - 8, 131, 16, 2, 'rgba(0,0,0,.18)'); F(-7, -12, 14, 6, c); F(-7, -12, 14, 1, '#c0905e'); F(-6, -7, 12, 1, '#d8c0a0'); F(-6 - st, -6, 2, 6, cd); F(-3 + st, -6, 2, 6, cd); F(3 - st, -6, 2, 6, cd); F(5 + st, -6, 2, 6, cd); F(-8, -13 - (run ? 2 : 0), 2, 3, run ? '#ffffff' : '#e8dcc0');
      if (graze) { F(6, -10, 3, 6, c); F(7, -5, 5, 3, c); F(7, -6, 1, 1, cd); F(11, -3, 1, 1, '#2a1c14'); } else { F(5, -17, 3, 7, c); F(6, -20, 5, 4, c); F(6, -22, 1, 2, cd); F(8, -22, 1, 2, cd); F(10, -18, 1, 1, '#2a1c14'); F(9, -19, 1, 1, '#1c1310'); } } } });

  // ---- the ring: the oaks on the far side of the clearing ----
  for (const [tx, foot, w] of [[118, 138, 20], [480, 138, 20], [229, 131, 15], [372, 131, 15]]) {
    R(tx - w, foot - 1, w * 2, 4, 'rgba(10,20,8,.25)');
    groveTrunk(R, tx, foot, w, '#604733', sun, SE);
  }
  [[229, 70, 1], [229, 84, 0], [229, 96, 2], [229, 110, 3], [372, 76, 0], [372, 92, 1], [372, 108, 3],
    [118, 92, 2], [118, 106, 3], [480, 98, 1], [480, 112, 0]].forEach(([x, y, c], i) => groveCloth(E, x, y, x === 118 || x === 480 ? 20 : 15, c, i));
  groveStone(E, f.used);
  for (const x of [239, 365]) groveLamp(E, x);
  // doves, on the stone, at whatever was left there: they go up into the boughs when anybody comes to it, and come down again when he has gone
  const doves = () => landFaint(E, landBy(sky.night, 0.5), () => { if (sky.night > 0.5 || wx.rain > 0.4) return; const V = scn ? (scn.doves || (scn.doves = { up: false, t: -99, last: -99 })) : { up: false, t: -99, last: -99 }, by = nearTo(296, 174, 50) || (scn && scn.blessT !== undefined && (scn.blessEnd === undefined || T < scn.blessEnd));
    if (scn) { if (by) { V.last = T; if (!V.up) { V.up = true; V.t = T; } } else if (V.up && T - V.last > 5) { V.up = false; V.t = T; } }
    const k = clamp((T - V.t) / 1.1, 0, 1), a = V.up ? k : 1 - k;
    [[277, 148, 206, 34], [299, 148, 388, 34], [316, 148, 222, 28]].forEach(([sx, sy, tx, ty], i) => {
      const fly = a > 0 && a < 1, d = i % 2 ? 1 : -1;
      const x = Math.round(sx + (tx - sx) * a + (fly ? Math.sin(a * 6 + i) * 8 : 0));
      const y = Math.round(sy + (ty - sy) * a - (fly ? Math.sin(a * Math.PI) * 14 : 0));
      const peck = !fly && a === 0 && Math.sin(T * 5 + i * 1.7) > 0.5 ? 1 : 0;
      R(x - 2, y - 2, 5, 3, '#fff5dc'); R(x - 3 * d, y - 2, 2, 1, '#bcafa0');
      R(x + 2 * d, y - 4 + peck, 2, 3, '#fff7df'); R(x + 2 * d, y - 3 + peck, 1, 1, '#453633');
      R(x + (d > 0 ? 4 : -3), y - 2 + peck, 1, 1, '#e08e31');
      if (fly) {
        const flap = Math.round(Math.sin(T * 24 + i) * 3);
        for (let j = 0; j < 3; j++) R(x - d * j, y - 2 + Math.round(j * flap / 2), 3, 2, j ? '#eee6cf' : '#c4b8ac');
      } else R(x - 1, y - 1, 3, 1, '#c4b8ac');
    });
  });
  // The hollow oak is at the back of the walking ground. She stands in
  // front of it when she reaches in, one hand on the writing.
  const priestess = grovePriestess(f, T);
  R(424, 150, 56, 4, 'rgba(10,20,8,.28)');
  E.stands(152, { deep: 4 });
  groveTrunk(R, 452, 152, 30, '#75472e', sun, SE);
  groveHollow(E, priestess);
  groveCloth(E, 452, 86, 30, 0, 4); groveCloth(E, 452, 74, 30, 1, 7);
  E.stands();
  for (const [x, y, w] of [[44, 178, 38], [552, 180, 40]]) {
    R(x - w, y, w * 2, 4, 'rgba(10,20,8,.3)');
    E.stands(y);
    groveTrunk(R, x, y, w, '#583423', sun, SE);
    if (x === 44) {
      groveCloth(E, x, 112, w, 2, 2);
      if (f.used) groveCloth(E, x, 98, w, 1, 9);
    } else groveCloth(E, x, 104, w, 3, 5);
    E.stands();
    E.bare(() => {
      for (const d of [-1, 1]) for (let j = 0; j < 6; j++) {
        const u = x + d * ((w >> 1) + j * 4), v = y - 4 + Math.round(j * 1.5);
        R(u - 3, v, 7, 7 - j, '#39241e'); R(u - 3, v, 7, 6 - j, '#75462d'); R(u - 3, v, 5, 1, '#995d36');
      }
    });
  }
  groveRoof(E, sway, sun);
  // the day coming down through the gap, on the stone
  if (!bare && sky.sun && day > 0.45 && wx.rain < 0.2) { const lit = [[262, 300, 250], [306, 336, 318]];      // (each shaft is laid four times, narrower each time, so that it is soft at its edges; it thins as it comes down and is gone where it meets the ground; and the dust turns in it)
    for (const [x0, x1, bx] of lit) for (let q = 0; q < 4; q++) { const w = x1 - x0, in0 = q * w * 0.11, fx = bx - sun * 30, g = ctx.createLinearGradient(0, 0, 0, 174); g.addColorStop(0, `rgba(255,244,200,${(0.036 * day).toFixed(3)})`); g.addColorStop(0.72, `rgba(255,244,200,${(0.024 * day).toFixed(3)})`); g.addColorStop(1, 'rgba(255,244,200,0)'); ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x0 + in0, 0); ctx.lineTo(x1 - in0, 0); ctx.lineTo(fx + w + 26 - in0 * 1.7, 174); ctx.lineTo(fx + in0 * 1.7, 174); ctx.closePath(); ctx.fill(); }
    for (let i = 0; i < 26; i++) { const [x0, x1, bx] = lit[i % 2], w = x1 - x0, v = (wildHash(i, 3, 2231) + T * (0.006 + (i % 4) * 0.002)) % 1, y = 22 + v * 138, k = y / 174, u = 0.12 + 0.76 * ((wildHash(i, 4, 2232) + Math.sin(T * 0.21 + i * 1.7) * 0.06 + 1) % 1), xa = x0 + (bx - sun * 30 - x0) * k, wa = w + 26 * k, a = (0.2 + 0.2 * Math.sin(T * 1.1 + i * 2.3)) * day * Math.sin(v * Math.PI);
      if (a > 0.03) R(Math.round(xa + wa * u), Math.round(y), 1, 1, `rgba(255,250,224,${a.toFixed(3)})`); } }

  // ---- whoever is here ----
  const people = [];
  people.push([Math.round(priestess.y), () => E.P(Math.round(priestess.x), Math.round(priestess.y), priestess.d, groveDress(priestess, T, f.t.gift))]);
  people.push([150.5, doves, { open: true }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fetch') people.push([180, () => { for (const fx of [142, 150, 160]) { R(fx, 174, 1, 6, '#4f7a3a'); R(fx - 2, 176, 2, 1, '#4f7a3a'); R(fx + 1, 175, 2, 1, '#6c9844'); } R(164, 174, 8, 5, '#b8904a'); R(164, 174, 8, 1, '#d8b06a'); R(167, 171, 2, 3, '#8a6a30'); }]);      // what is to be looked for, among the roots, and a basket for it
    else people.push([176, () => E.P(486, 176, -1, { tunic: '#e8e2d2', skin: TOWN_SKINS[1], hair: '#3a2a1c', item: 'basket' })]);                                                                                                         // one who serves the grove, sent out to meet whoever comes
  }
  people.push(...landParty(E, { from: 0, graze: true, pose: (x, y, d, look) => E.P(x, y, d, look), mule: [92, 178], lanista: [226, 180],
    at: [[200, 176], [178, 184], [156, 177], [134, 185], [212, 188], [116, 181], [168, 170], [100, 188]], rest: null }));
  E.byDepth(people);
  landShown(E, GROVE.name, f);
} };

// =====================================================================================================
// THE MILL
// On the water in the grass country: the house, the wheel that has not stopped in a hundred years, the race that
// turns it, and the oven at the end of the house where the bread is sold. Bread bought here is eaten sitting on the
// wall of the race. Who is at the mill is how the story of the miller's wife stands: Varia alone with sacks too heavy
// for her until it is settled; then Varia in the miller's place, with his apron left on the fence for the birds, if
// he stayed at the hot spring; or Gnaeus back at the oven, if he came home, whichever way he came. And years on, if the
// school brings him down from there (TALES.widower): Gnaeus in the yard while she has not answered him, and then
// carrying the sacks, with the oven hers, if she has him back.
// =====================================================================================================
const MILL = { name: $t('lands.MILL.name.the_mill') };
function millFacts() {
  const { t, end, sites } = landStory(MILL.name, 'miller'), back = !t.done && t.step >= 2 && (t.end === 'dragged' || t.end === 'home'), w = widowerTale();
  return { t, end, open: !t.done, stayed: millerGone(), suitor: !!w && !w.done && (w.step === 1 || w.step === 3), taken: taleEnd('widower') === 'taken', sent: taleEnd('widower') === 'smith', home: end === 'dragged' || end === 'home', back, used: landUsed(MILL.name),
    ...landFolk(sites) };
}
const MILL_SEATS = [176, 150, 124, 98, 202, 72, 46, 222];      // where along the wall each man sits to his bread
const MILL_PILE = [[354, 166, 1], [366, 171, 1], [380, 166, -1], [392, 171, -1], [348, 174, 1], [400, 166, -1], [362, 178, 1], [386, 178, -1]];      // (where each man stands to take up a sack)
const MILL_DOOR = [[338, 162, 1], [330, 168, 1], [346, 168, -1], [322, 174, 1], [354, 174, -1], [338, 177, 1], [314, 170, 1], [362, 170, -1]];      // (and where he sets it down, at the door)
// Where the miller's wife is, and the miller if he is here, and what each is about (asked by the picture, and by
// whatever must know where they stand). Until her story is settled Varia is at the sack she cannot shift, or, once the
// school has gone for her husband, carrying sacks from the stack to the hoist by herself. Afterwards whoever has the
// oven goes between it and the board. Each turns to the lanista when he is near; except Gnaeus, if he was dragged
// home, who looks anywhere else. When bread is bought, whoever sells it comes to the board to serve it (breadT). When
// the story ends here it is seen (endT): Gnaeus walks from the yard to his oven, or Varia walks to the fence with his
// apron, hangs it there, and takes the oven herself. All of it is kept with the place while it is looked at.
function millFolk(f, T) {
  const sc = landOn(), scn = sc && sc.name === MILL.name ? sc : null, me = scn && scn.party ? scn.party.me : null, live = !!scn;
  const turn = (p, away) => { if (live && !p.moving && me && Math.hypot(me.x - p.x, (me.y - p.y) * 1.5) < 120) p.d = (me.x > p.x ? 1 : -1) * (away ? -1 : 1); return p; };
  const P = (x, y, d, o) => Object.assign({ x, y, d, moving: false, walk: T * 9 }, o || {}), go = (a, b, k, o) => P(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, b[0] >= a[0] ? 1 : -1, Object.assign({ moving: true }, o || {}));
  const tri = (c, lo, hi) => { const k = c < lo ? 0 : c < 0.5 ? (c - lo) / (0.5 - lo) : c < hi ? 1 : 1 - (c - hi) / (1 - hi); return clamp(k, 0, 1); };      // (there, a while there, and back)
  const oven = c => { const k = tri(c, 0.4, 0.9), mv = live && ((c >= 0.4 && c < 0.5) || c >= 0.9); return P(504 - k * 22, 174, mv ? (c < 0.5 ? -1 : 1) : -1, { moving: mv, item: 'basket', apron: '#f1ead8' }); };
  const out = { V: null, Gn: null, sack: null, apron: f.stayed };
  const c = live ? (T * 0.07) % 1 : 0;
  if (f.home) { out.V = turn(P(340, 156, -1, { apron: '#e8e2d2' })); out.Gn = turn(oven(c), f.end === 'dragged'); }
  else if (f.stayed) out.V = turn(oven(c));
  else if (f.taken) { const c2 = live ? (T * 0.075) % 1 : 0.95, a = [374, 162], b = [326, 162]; out.V = turn(oven(c));      // (the oven is hers, and the sacks are his)
    out.Gn = c2 < 0.36 ? go(a, b, c2 / 0.36, { item: 'sack' }) : c2 < 0.5 ? P(b[0], b[1], -1) : c2 < 0.86 ? go(b, a, (c2 - 0.5) / 0.36) : turn(P(a[0], a[1], -1)); }
  else if (f.t.step === 0) { const tug = live && Math.sin(T * 1.7) > 0.25 ? 1 : 0; out.V = turn(P(318 + tug * 2, 170, -1)); out.sack = [300 + tug, 172]; }      // heaving at it, and gaining nothing
  else if (f.t.step === 1) { const c2 = live ? (T * 0.075) % 1 : 0.95, a = [374, 160], b = [326, 160];
    out.V = c2 < 0.36 ? go(a, b, c2 / 0.36, { item: 'sack' }) : c2 < 0.5 ? P(b[0], b[1], -1) : c2 < 0.86 ? go(b, a, (c2 - 0.5) / 0.36) : turn(P(a[0], a[1], -1)); }
  else out.V = turn(P(340, 158, -1));
  if (f.back) out.Gn = turn(P(250, 186, 1), f.t.end === 'dragged');
  if (f.suitor) out.Gn = P(250, 186, 1);      // (he has eyes for nobody but her)
  if (!live) return out;
  if (scn.endT !== undefined) { const u = T - scn.endT;      // the story has just ended here
    if (f.home && u < 5.2) { out.Gn = go([250, 186], [504, 178], u / 5.2); }
    if (f.stayed) { const a = [340, 158], fence = [546, 162]; out.apron = u > 4.6;
      if (u < 4.2) out.V = go(a, fence, u / 4.2, { item: 'bag' }); else if (u < 5.6) out.V = P(fence[0], fence[1], 1, u < 4.6 ? { item: 'bag' } : {}); else if (u < 7.2) out.V = go(fence, [504, 176], (u - 5.6) / 1.6); } }
  if (scn.answerT !== undefined) { const u = T - scn.answerT;      // (Varia has just answered him: he goes to the sacks, or away down the road to the town)
    if (f.taken && u < 3.2) out.Gn = go([250, 186], [374, 162], u / 3.2); else if (f.sent && u < 6) out.Gn = go([250, 186], [-24, 187], u / 6); }
  if (scn.breadT !== undefined) { const u = T - scn.breadT, who = f.home ? $t('lands.millFolk.who.gn') : 'V', p = out[who], at = [472, 180];      // bread is being bought: whoever sells it is at the board
    if (u < 10 && p) { if (f.home || f.stayed || f.taken) { if (u < 7) out[who] = P(486, 174, -1, { item: 'basket', apron: '#f1ead8' }); }
      else { const from = [p.x, p.y]; out.V = u < 2.6 ? go(from, at, u / 2.6) : u < 7.4 ? P(at[0], at[1], -1, { item: 'basket' }) : go(at, from, (u - 7.4) / 2.6); out.sack = f.t.step === 0 ? [300, 172] : null; } } }
  return out;
}
const millWall = x => 162 + Math.round((236 - x) * 0.02);      // the top of the wall of the race, at x
LAND_SCENES[MILL.name] = { key: 'land_mill', facts: millFacts,
  // the yard before the house, and the grass this side of the race: the race and its wall are not walked through
  walk: { top: 150, foot: 188, start: [214, 184],
    // (asked to carry her sacks in, they go to the stack, and then to the door with one each; bread bought, they sit along the wall of the race)
    rest(f) { const sc = landOn(), u = sc && sc.kindT !== undefined ? sceneClock() - sc.kindT : 99; return u < 4.5 ? MILL_PILE : u < 9.5 ? MILL_DOOR : f.used ? MILL_SEATS.map(x => [x, millWall(x) + 2, 1]) : null; } },
  spots(f) {
    const out = [], st = landUseState(MILL.name), F = millFolk(f, sceneClock()), V = F.V, Gn = F.Gn, box = p => [Math.round(p.x) - 13, Math.round(p.y) - 40, Math.round(p.x) + 13, Math.round(p.y) + 2], vb = box(V);
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_millers_wife'), box: vb, at: [Math.round(V.x) - 22, Math.min(186, Math.round(V.y) + 6)], mark: [Math.round(V.x), Math.round(V.y) - 46], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fetch' ? [392, 150, 428, 176] : [540, 140, 580, 184], at: f.errand.kind === 'errand_fetch' ? [384, 180] : [528, 184], mark: f.errand.kind === 'errand_fetch' ? [410, 150] : f.errand.kind === 'errand_fight' ? [560, 154] : [560, 134], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'varia', name: f.open && f.t.step === 0 ? $t('lands.spots.name.the_millers_wife') : $t('lands.spots.name.varia'), box: vb, look: f.taken ? $t('lands.spots.look.varia_has_the_oven_and_the') : f.stayed ? $t('lands.spots.look.she_has_his_apron_off_its_nail') : f.home ? $t('lands.spots.look.she_watches_the_oven_from_the') : f.t.step > 0 ? $t('lands.spots.look.varia_has_the_mill_the_oven_and') : $t('lands.spots.look.flour_to_the_elbows_and_a_sack') });
    if (f.home) out.push({ id: 'gnaeus', name: $t('lands.spots.name.gnaeus_the_miller'), box: box(Gn), look: f.end === 'dragged' ? $t('lands.spots.look.he_serves_the_bread_and_looks_at') : $t('lands.spots.look.he_is_back_at_his_oven_he_asks') });
    if (f.suitor || f.taken) out.push({ id: 'gnaeus', name: $t('lands.spots.name.gnaeus_the_miller'), box: box(Gn), look: f.taken ? $t('lands.spots.look.he_carries_the_sacks_from_the') : $t('lands.spots.look.he_stands_where_the_yard_begins') });
    if (f.back) out.push({ id: 'gnaeus', name: $t('lands.spots.name.gnaeus_the_miller'), box: box(Gn), look: f.t.end === 'dragged' ? $t('lands.spots.look.he_has_stopped_crying_he_is') : $t('lands.spots.look.he_stands_in_his_own_yard_with') });
    if (st) out.push({ id: 'oven', name: $t('lands.spots.name.the_oven'), box: [478, 120, 536, 154], look: $t('lands.spots.look.it_has_not_been_let_go_out_since') });      // (the bread itself is asked for beside the picture)
    if (f.stayed) out.push({ id: 'apron', name: $t('lands.spots.name.the_apron'), box: [548, 128, 572, 156], look: $t('lands.spots.look.his_apron_on_the_fence_the') });
    out.push({ id: 'wheel', name: $t('lands.spots.name.the_wheel'), box: [204, 100, 268, 164], look: $t('lands.spots.look.sixteen_paddles_and_no_two_of_an') });
    out.push({ id: 'race', name: $t('lands.spots.name.the_race'), box: [70, 150, 204, 172], look: $t('lands.spots.look.walled_in_stone_as_far_as_the') });
    out.push({ id: 'cat', name: $t('lands.spots.name.the_mill_cat'), box: [356, 126, 380, 146], look: $t('lands.spots.look.fat_and_the_colour_of_flour_it') });
    out.push(landWayOut());
    return out;
  } };
// Each course follows the fall of the wall, including the coping that
// doubles as a seat. The current carries the bright streaks into the wheel.
function millRace(E, frozen, grassD, bare, night, seated) {
  const { R, T } = E, stoneD = '#8e765c', water = frozen ? '#aecbd6' : '#367a90', waterL = frozen ? '#eaf5fb' : '#87d2d4';
  for (let x = -38; x < 239; x += 50) E.shut(x, 150, Math.min(239, x + 50), millWall(Math.max(0, x)) + 9);      // (nobody walks in the race, on its wall or on the bank beyond it: the wall comes down a dot every fifty)
  E.bare(() => {
    for (let y = 122; y < 152; y++) { const k = y - 122, cxw = 216 - k * 0.2, w = 3 + k * 0.55; R(cxw - w / 2, y, w, 1, water); if (!frozen) E.water(cxw - w / 2, y, w, 1); if (!frozen && (y + Math.floor(T * 8)) % 5 === 0) R(cxw - w / 4, y, Math.max(1, w / 3), 1, waterL); R(cxw - w / 2 - 1, y, 1, 1, stoneD); R(cxw + w / 2, y, 1, 1, stoneD); }
    for (let x = 0; x < 244; x += 2) {
      const y = millWall(x) - 10;
      R(x, y - 2, 2, 2, x % 6 ? grassD : '#5f7f3f');
      R(x, y, 2, 10, water);
      R(x, y, 2, 2, frozen ? '#8cabbf' : '#1e5369');
      R(x, y + 8, 2, 2, frozen ? '#bfdbe6' : '#305e76');
      if (!frozen) E.water(x, y + 1, 2, 9);
    }
    R(196, 150, 48, 4, water); if (!frozen) E.water(196, 150, 48, 4);
    for (let i = 0; i < 41; i++) {
      const u = (i * 0.137 + (frozen ? 0 : T * 0.09)) % 1, x = Math.round(u * 240) - 4, y = millWall(x) - 9 + i * 3 % 7;
      R(x, y, 4 + i % 7, 1, i % 4 ? waterL : '#f0feff');
      if (i % 3 === 0) R(x - 2, y + 1, 4, 1, frozen ? '#91b0c0' : '#569fae');
    }
    for (let i = 0; i < 12; i++) {
      const x = 8 + i * 19, y = millWall(x) - 12;
      R(x, y - 6, 1, 7, bare ? '#8a7a4a' : '#4c7835'); R(x + 2, y - 3, 1, 4, bare ? '#8a7a4a' : '#6f9a44');
      R(x - 2, y - 3, 2, 2, bare ? '#a79769' : '#7c9538');
      if (i % 3 === 0) { R(x, y - 9, 2, 4, '#78422a'); R(x, y - 9, 1, 2, '#cf8949'); }
    }
    for (let x = 0; x < 244; x += 2) {
      const y = millWall(x);
      R(x, y, 2, 8, '#705744'); R(x, y, 2, 2, frozen ? '#dfe9ea' : '#dec8a0');
      if (x % 14) R(x, y + 2, 2, 2, '#b39b77');
      if (x % 14 !== 6) R(x, y + 5, 2, 2, '#9d8567');
      if (x % 18 === 0) R(x, y + 6, 3, 2, bare ? '#727757' : '#78863a');
    }
  });
  R(0, 171, 244, 2, 'rgba(0,0,0,.14)');
  if (frozen || night >= 0.6) return;
  landFaint(E, landBy(night, 0.6), () => {
    for (let q = 0; q < 3; q++) {
      const u = (T * 0.012 + q * 0.31) % 1;
      const x = seated ? [182, 130, 156][q] + (Math.sin(T * 1.3 + q) > 0 ? 1 : 0) : Math.round(16 + u * 170);
      const y = millWall(x) - 7 + q % 2 * 2 + (Math.sin(T * 2 + q) > 0.6 ? 1 : 0);
      R(x - 5, y + 3, 15, 1, '#326378'); R(x - 6, y + 3, 6, 1, '#b7e5e0');
      R(x, y, 7, 3, q ? '#8a6143' : '#fff1d7'); R(x - 1, y - 1, 2, 2, '#e4e3d2');
      R(x + 1, y, 4, 2, q ? '#c9b29b' : '#dad4c9'); R(x + 5, y, 2, 1, '#f6f3e4');
      R(x + 5, y - 3, 3, 3, q ? '#214d39' : '#fff5d7'); R(x + 7, y - 2, 1, 1, '#352820');
      R(x + 8, y - 1, 2, 1, '#f9b53a');
    }
  });
}

// The hoops have a clear space between them. A paddle is fastened to
// both, with a peg through the face of the nearer one.
function millHoop(R, x, y, far) {
  const dark = '#3c241c', face = far ? '#71402a' : '#a86533', lip = far ? '#91512a' : '#e09c51';
  for (let v = -30; v <= 30; v++) {
    const outer = Math.round(Math.sqrt(900 - v * v)), inner = Math.abs(v) > 26 ? -1 : Math.round(Math.sqrt(676 - v * v));
    if (inner < 0) {
      R(x - outer, y + v, outer * 2 + 1, 1, v === 30 ? dark : v <= -29 ? lip : face);
      continue;
    }
    for (const d of [-1, 1]) {
      const a = x + (d < 0 ? -outer : inner + 1), w = outer - inner;
      R(a, y + v, w, 1, dark);
      if (w > 2 && Math.abs(v) < 30) R(a + 1, y + v, w - 2, 1, face);
      if (v < -9 || d < 0 && v < 18) R(a + (d < 0 ? 1 : w - 2), y + v, 1, 1, lip);
    }
  }
}

// The current runs to the right under the wheel. The boards have been
// replaced one at a time. Water coming up with them falls back into the race.
const MILL_BOARDS = ['#a96733', '#815232', '#ce9252', '#945a31', '#ac6e39', '#d49b5a', '#9d6032', '#8a542c',
  '#c28847', '#ae6939', '#e8b469', '#845134', '#bb7938', '#99582f', '#72452c', '#c17c41'];
function millWheel(E, frozen) {
  const { R, T } = E, x = 236, y = 132, turn = frozen ? 0.3 : -T * 0.55, step = Math.PI / 8;
  E.stands(163);
  E.shut(x, 150, x + 26, 165);
  // The iron collar of the axle is let into a block in the end wall.
  R(252, 125, 12, 13, '#634130'); R(253, 126, 10, 10, '#90633d');
  R(x, y - 4, 24, 7, '#38261f'); R(x, y - 3, 23, 3, '#a97342'); R(255, y - 4, 3, 7, '#474246');
  millHoop(R, x + 5, y - 2, true);
  for (let i = 0; i < 16; i++) {
    const a = turn + i * step, u = Math.cos(a), v = Math.sin(a);
    const px = x + Math.round(u * 31), py = y + Math.round(v * 31);
    if (i % 2 === 0) {
      const ax = x + Math.round(u * 28), ay = y + Math.round(v * 28);
      landLimb(R, x, y, ax, ay, 4, 3, '#492919', '#492919', '#805031');
      landLimb(R, x, y - 1, ax, ay - 1, 2, 2, i % 4 ? '#bb7841' : '#d2934c', 0, 0);
    }
    R(px - 2, py - 3, 10, 4, '#47271c'); R(px, py - 4, 8, 2, MILL_BOARDS[i]);
    R(px + 1, py - 4, 6, 1, '#f0b36b'); R(px - 2, py - 2, 5, 4, '#4e2f25');
    R(px - 2, py - 2, 5, 3, MILL_BOARDS[i]);
    if (frozen && v < 0) R(px - 1, py - 5, 9, 2, '#e7f1f4');
    if (!frozen && u > 0.56 && v > -0.55) {
      const age = (Math.acos(v) - Math.PI / 4) * 1.7, drop = age % 1;
      R(px + 3, py, 3, 1, '#62afb8');
      if (drop > 0) R(px + 4 + Math.round(2 * drop), py + 1 + Math.round(drop * drop * 9), 1, 2, '#b9ebed');
    }
  }
  millHoop(R, x, y, false);
  for (let i = 0; i < 16; i++) {
    const a = turn + i * step, px = x + Math.round(Math.cos(a) * 28), py = y + Math.round(Math.sin(a) * 28);
    R(px - 1, py - 1, 3, 3, '#51301e'); R(px, py - 1, 1, 2, '#edbe77');
  }
  for (const [r, c] of [[7, '#41251c'], [6, '#996137'], [5, '#dd9e52'], [4, '#563524'], [3, '#908575']]) landBlob(R, x, y, r, r, c);
  R(x - 1, y - 2, 3, 1, '#ffe5a4'); R(x - 1, y, 2, 2, '#43352e');
  if (frozen) {
    for (let i = 0; i < 8; i++) {
      const u = x - 17 + i * 5, v = y + 29 - Math.round((u - x) * (u - x) / 58);
      R(u, v, 2, 4 + i % 3, '#a7cad6'); R(u, v, 1, 5 + i % 3, '#f5fcff');
    }
  }
  E.stands();
  if (!frozen) {
    // A fresh crest every time a paddle strikes the water.
    for (let i = 0; i < 11; i++) {
      const u = (-turn / step + i / 11) % 1, x0 = 201 + Math.round(u * 44);
      R(x0, 159 + i % 3, 5, 1, i % 2 ? '#99dcdf' : '#ebfcf0');
    }
    for (let i = 0; i < 15; i++) {
      const u = (-turn / step + i / 15) % 1, dx = Math.round(u * (i % 4 + 5));
      const v = Math.round(4 * u * (1 - u) * (i % 5 + 3));
      R(210 + (i * 7) % 35 + dx, 160 - v, 2, 1, i % 2 ? '#b7e6df' : '#faffed');
      if (i % 3 === 0) R(213 + i * 3, 161 - (i % 2), 5, 1, '#86cbd5');
    }
  }
}

// The house is limewashed above a course of river stone. The red band
// belongs to the plaster, chipped away with it in the wet by the wheel.
function millHouse(E, sun) {
  const { R, T, sky, wx } = E, night = sky.night, dark = '#57321e', timber = '#88512d';
  E.shade(252, 152, 222);
  E.stands(152, { deep: 2 });
  R(252, 72, 222, 80, '#e4c895'); R(sun > 0 ? 453 : 252, 72, 21, 80, '#c8a674');
  R(252, 73, 222, 6, '#b08a64'); R(252, 110, 222, 5, '#c7a572');
  for (const x of [252, 462]) for (let i = 0; i < 10; i++) {
    const w = i % 2 ? 8 : 12, a = x === 252 ? x : 474 - w, y = 74 + i * 7;
    R(a, y, w, 7, '#90755c'); R(a, y, w - 1, 6, '#b59a74'); R(a, y, w - 1, 1, '#e3c998');
  }
  for (let i = 0; i < 66; i++) {
    const u = wildHash(i, 1, 2302), v = wildHash(i, 2, 2303);
    R(264 + u * 187, 79 + v * 63, 3 + i % 7, i % 3 ? 1 : 2, i % 2 ? '#eddaab' : '#d3b480');
  }
  for (const y of [106, 138]) {
    R(263, y, 200, 3, '#a54b2e'); R(263, y - 2, 200, 1, '#c86b39');
    R(263, y + 3, 200, 1, '#f3db9d');
  }
  R(252, 144, 222, 8, '#71594a');
  for (let i = 0; i < 15; i++) {
    const x = 252 + i * 15, w = Math.min(14, 474 - x);
    R(x, 144, w, 6, i % 3 ? '#a58969' : '#b6997b'); R(x, 144, w, 1, '#dfc495');
    R(x + 1, 146 + i % 3, 6, 1, '#91765a');
  }
  for (const x of [269, 316, 353, 400, 455]) {
    R(x, 75, 4, 69, dark); R(x + 1, 77, 2, 66, timber); R(x, 77, 1, 31, '#b57840');
  }
  R(251, 108, 224, 5, dark); R(251, 108, 224, 2, '#a56431');
  for (let x = 255; x < 474; x += 14) {
    R(x, 109, 5, 5, '#593425'); R(x + 1, 109, 3, 3, timber); R(x + 1, 109, 3, 1, '#d99d5c');
  }

  // Overlapping rows of fired tiles and the dark ends of the rafters under them.
  for (let x = 249; x < 482; x += 11) {
    R(x, 73, 5, 5, dark); R(x + 1, 74, 3, 2, timber);
  }
  R(243, 67, 240, 7, dark);
  for (let j = 0; j < 4; j++) {
    const y = 49 + j * 6, a = 250 - 3 * j;
    R(a, y, 2 * (363 - a), 6, '#843e25');
    for (let x = a; x < 723 - a; x += 9) {
      const k = Math.floor(wildHash(x, j, 2306) * 4);
      R(x, y, 8, 5, ['#bd562b', '#ad4626', '#c46533', '#b64a29'][k]);
      R(x, y, 2, 5, '#ee9751'); R(x + 2, y, 1, 5, '#d4763a');
      R(x + 1, y + 5, 6, 1, '#703521');
      if (E.snow > 0.03) {
        const h = Math.max(0, Math.round(4 * E.snow + 1.3 * Math.sin(x * 0.096 + j * 0.53) + Math.cos(x * 0.035) - k / 2));
        if (h) {
          R(x, y, 9, h, '#e7edf2'); R(x, y + h - 1, 9, 1, '#b4c6d3');
          R(x + 1, y, 5 + k, 1, '#f8fcff');
        }
      }
    }
  }
  R(247, 46, 232, 4, '#973c21'); R(247, 46, 232, 2, '#f0a456');
  for (let x = 249; x < 478; x += 12) R(x, 46, 1, 4, '#b8582f');
  if (E.snow > 0.03) R(247, 45, 232, 3, 'rgba(241,245,249,' + E.snow.toFixed(2) + ')');
  R(429, 34, 14, 17, '#7e5142'); R(430, 35, 10, 15, '#b8754b');
  for (const y of [37, 41, 45, 49]) {
    R(429, y, 14, 1, '#d6a673'); R(y % 8 === 1 ? 433 : 437, y - 3, 1, 3, '#764434');
  }
  R(427, 31, 18, 4, '#683e32'); R(427, 31, 18, 1, '#d69060');
  R(430, 31, 12, 1, '#44271d'); E.heat(429, 19, 15, 12, 0.4);
  for (let q = 0; q < 9; q++) {
    const u = (T * 0.1 + q / 9) % 1, drift = u * 13 * (1 + (wx.gust || 0) * 3);
    const x = 435 + Math.round(drift + Math.sin(u * 8 - T) * 2), y = 30 - Math.round(u * 33);
    const w = 3 + Math.round(u * 8), c = 'rgba(244,239,221,' + ((1 - u) * 0.45).toFixed(2) + ')';
    R(x - (w >> 1), y - 4, w, 4, c); R(x - (w >> 1) + 1, y - 5, w - 1, 1, c);
  }

  // The open door and shutters. Light gets out past the slats at dusk.
  R(324, 115, 28, 37, dark); R(327, 117, 22, 35, '#321f1b');
  R(328, 121, 20, 31, night > 0.45 ? '#d9913c' : '#5c3927');
  R(330, 124, 13, 28, night > 0.45 ? '#f3bc56' : '#42271d');
  for (const x of [327, 345]) {
    R(x, 119, 4, 33, timber); R(x, 119, 1, 33, '#c98d52');
    for (const y of [123, 145]) R(x, y, 4, 2, '#493331');
  }
  R(322, 114, 32, 4, dark); R(322, 114, 32, 1, '#d09452');
  R(322, 152, 32, 2, '#dabc8f'); R(323, 153, 29, 1, '#8f7250');
  if (night > 0.45) E.glow(338, 136, 16);
  for (const [x, y, w, h] of [[280, 120, 14, 14], [384, 120, 14, 14], [404, 84, 10, 12], [440, 84, 10, 12]]) {
    const lit = night > 0.4 && y > 100;
    R(x - 1, y - 1, w + 2, h + 2, dark); R(x + 1, y + 1, w - 2, h - 2, lit ? '#f6b140' : '#32211d');
    R(x + 2, y + 2, w - 4, 4, lit ? '#ffdd7b' : '#533627');
    R(x + (w >> 1) - 1, y, 2, h, timber); R(x, y + 5, w, 1, timber);
    R(x - 3, y + h, w + 6, 2, dark); R(x - 3, y + h, w + 6, 1, '#c69059');
    for (const a of [x - 5, x + w + 1]) {
      R(a, y, 4, h, '#30433a'); R(a + 1, y, 2, h - 1, '#4d8272');
      R(a, y + 1, 4, 1, '#80a482'); R(a, y + h - 3, 4, 1, '#689277');
    }
    if (lit) E.glow(x + (w >> 1), y + 6, 11);
  }
  // A sheaf picked out on the plaster over the door.
  R(363, 80, 27, 24, '#b2522c'); R(364, 81, 25, 22, '#f0d69f'); R(365, 82, 23, 20, '#97452c');
  for (let i = -2; i <= 2; i++) {
    const x = 376 + i * 4, y = 84 + Math.abs(i) * 2;
    landLimb(R, 376 + i, 99, x, y + 3, 1, 1, '#f5b746', 0, 0);
    R(x, y, 1, 7, '#ffd66a'); R(x - 1, y + 1, 3, 2, '#f3ad37'); R(x - 1, y + 4, 3, 1, '#ffe09c');
  }
  R(372, 96, 9, 2, '#55331f'); R(372, 96, 9, 1, '#f7d575');
}

// Two blue threads in the sacking, and the flour finding its way out
// at the seams. Keep the neck where the hoist and the hands take hold.
function millSack(E, x, y, white) {
  const { R } = E;
  E.sack(x, y, white ? '#f4e6c2' : '#d6ac6e');
  R(x - 4, y - 6, 1, 5, '#977349'); R(x - 3, y - 7, 2, 6, white ? '#fff8e0' : '#ebcf94');
  R(x - 3, y - 8, 6, 1, '#8b572c'); R(x + 1, y - 7, 1, 6, '#3c776d');
  R(x + 3, y - 6, 1, 5, '#487571'); R(x - 2, y - 2, 3, 1, '#f8e9c4');
}

function millLoft(E, working, gone) {
  const { R, T, wx } = E;
  R(290, 77, 24, 30, '#66391e'); R(292, 79, 20, 27, '#301c17');
  R(293, 81, 3, 23, '#98532e'); R(309, 81, 2, 23, '#8b4b2a');
  R(289, 104, 26, 3, '#dca460'); R(289, 106, 26, 1, '#56331e');
  millSack(E, 299, 104, true); millSack(E, 307, 104);
  R(287, 67, 43, 5, '#50301e'); R(288, 68, 41, 2, '#c08249');
  R(292, 71, 3, 13, '#804425');
  for (let j = 0; j < 7; j++) R(294 + 3 * j, 81 - j * 2, 4, 3, '#75411f');
  const lift = working ? (Math.sin(T * 0.45) + 1) / 2 : 0, y = Math.round(98 - lift * 16);
  R(322, 69, 1, y - 78, '#634023'); R(323, 70, 1, y - 79, '#efbd69');
  landBlob(R, 322, 69, 4, 4, '#563322'); landBlob(R, 322, 69, 3, 3, '#c58738');
  const a = lift * 16 / 3;
  R(322 + Math.round(2 * Math.cos(a)), 69 + Math.round(2 * Math.sin(a)), 1, 1, '#543323');
  R(322, 69, 1, 1, '#fff2b4');
  millSack(E, 322, y);
  if (working) for (let i = 0; i < 12; i++) {
    const u = (T * 0.46 + i / 12) % 1;
    R(322 + (i % 5 - 2) * (1 + u) + (wx.gust || 0) * u * 11, y + u * 22, 1 + i % 2, 1, 'rgba(255,251,223,' + (0.8 * (1 - u)).toFixed(2) + ')');
  }
  if (!gone) { millSack(E, 362, 152); millSack(E, 372, 152); millSack(E, 367, 145, true); }
  millSack(E, 410, 152, true);
}

// The sweepings are on the ground. A small puff of flour comes out of the
// sack each time Varia pulls it towards her.
function millFlour(E, sack) {
  const { R, T } = E;
  E.bare(() => {
    for (const [x, y, w] of [[336, 154, 15], [411, 154, 13], [401, 167, 10], [365, 155, 11]]) {
      R(x - w, y, w * 2, 2, '#dac9a1'); R(x - w + 3, y, w, 1, '#f1dcae');
      for (let i = 0; i < 17; i++) {
        const h = wildHash(x, i, 2307);
        R(x + Math.round((h * 2 - 1) * w * 1.6), y + i % 7 - 2, 1 + i % 3, 1, i % 2 ? '#e4cfab' : '#fff1ce');
      }
    }
    if (!sack) return;
    const [x, y] = sack;
    R(x - 8, y - 1, 17, 3, '#e0cca5'); R(x - 6, y, 9, 1, '#f9edcd');
    const u = ((T * 1.7 - Math.asin(0.25) + Math.PI * 2) % (Math.PI * 2)) * 0.7;
    if (u > 1) return;
    for (let i = 0; i < 9; i++) {
      R(x + (i - 5) * (1 + u), y - 9 - (5 + i % 4) * u, 1 + i % 3, 2, 'rgba(255,246,221,' + (0.75 * (1 - u)).toFixed(2) + ')');
    }
  });
}

// The mouth of the oven is sheltered from the rain. The fire stays in
// under the arch, even when the race has frozen over.
function millOven(E, used) {
  const { R, T } = E, brick = '#a94e2b', dark = '#612f24';
  E.stands(152, { deep: 2 });
  R(480, 137, 52, 15, '#745644');
  for (let i = 0; i < 5; i++) {
    const w = [26, 25, 22, 18, 12][i], y = 137 - i * 4;
    R(506 - w, y, 2 * w, 5, '#885039');
    R(507 - w, y, 2 * w - 3, 4, i < 2 ? '#b5693e' : '#ce8050');
    for (let x = 509 - w + (i % 2) * 4; x < 504 + w; x += 8) {
      R(x, y, 1, 4, '#8d4c35'); R(x + 1, y, 4, 1, '#edaa6a');
    }
  }
  for (const x of [481, 522]) {
    R(x, 142, 9, 8, '#ac9072'); R(x, 142, 9, 1, '#e1bb83'); R(x + 3, 146, 6, 1, '#926c50');
  }
  R(490, 133, 32, 17, dark); R(493, 129, 26, 6, dark); R(498, 126, 16, 5, dark);
  for (const d of [-1, 1]) {
    const x = d < 0 ? 491 : 516;
    for (let j = 0; j < 3; j++) {
      R(x, 134 + j * 5, 5, 4, brick); R(x, 134 + j * 5, 4, 1, '#f7a257');
    }
    R(504 + d * 10, 130, 5, 4, '#ca6d3a'); R(504 + d * 6, 128, 5, 4, '#e08344');
  }
  R(503, 127, 6, 6, '#f7b45f'); R(504, 128, 4, 5, '#c0773e');
  R(496, 136, 20, 13, '#361c19'); R(499, 133, 14, 5, '#361c19');
  R(497, 141, 18, 8, '#802518'); R(498, 144, 16, 5, '#ff7c20');
  for (let q = 0; q < 5; q++) {
    const x = 499 + q * 3, h = Math.round(6 + 2 * Math.sin(T * 7 + q) + 2 * Math.sin(T * 3.7 - q)) + (q % 2 ? 3 : 0);
    R(x, 147 - h, 3, h, '#ef4a14'); R(x + 1, 146 - h, 1, h, '#ff9728');
    R(x, 148 - h, 2, h - 1, '#ffcd48');
  }
  R(497, 147, 18, 2, '#ffde69'); R(498, 147, 7, 2, '#622517'); R(507, 147, 6, 2, '#562119');
  R(500, 148, 4, 1, '#c53919'); R(509, 147, 3, 1, '#f25419');
  R(487, 149, 38, 3, '#663c28'); R(487, 149, 38, 1, '#e7ad68');
  E.fire(506, 144, 18); E.heat(495, 129, 22, 18, 0.75);
  E.glow(512, 144, 10 + Math.sin(T * 5) * Math.sin(T * 7));

  // The loaves come off the middle of the board first. The boards are
  // still white with flour when the men are eating on the wall.
  E.stands(172);
  R(464, 172, 64, 2, 'rgba(0,0,0,.2)');
  for (const x of [468, 522]) {
    R(x, 160, 3, 12, '#492b22'); R(x, 160, 1, 11, '#bd743d');
  }
  R(470, 163, 54, 2, '#80472a'); R(464, 156, 64, 5, '#55301f');
  R(464, 156, 64, 1, '#f6bf72'); R(464, 157, 64, 2, '#aa5d2d');
  R(486, 156, 21, 8, '#d6c8a3'); R(486, 156, 21, 2, '#ffefc6');
  for (const y of [160, 162]) R(486, y, 21, 1, '#478177');
  for (let q = 0; q < 18; q++) R(468 + q * 3, 156 + q % 2, 2, 1, '#fff2d1');
  for (const i of used ? [0, 1, 5] : [0, 1, 2, 3, 4, 5]) millLoaf(R, 468 + i * 10, 156);
  E.stands();
}

function millLoaf(R, x, y) {
  R(x, y - 3, 9, 3, '#91441e'); R(x + 1, y - 5, 7, 4, '#cd6823');
  R(x + 1, y - 4, 7, 2, '#e8912e'); R(x + 2, y - 5, 5, 1, '#ffce73');
  for (const a of [x + 2, x + 5]) {
    R(a, y - 4, 1, 2, '#9b4b20'); R(a + 1, y - 4, 1, 1, '#fff1bc');
  }
}

function millGrip(p, sack) {
  const x = Math.round(p.x);
  return sack && !p.moving && !p.item && x > sack[0] && x - sack[0] <= 20 ? [8, x === 318 ? -15 : -17] : null;
}
// The cord belongs to the sack. Its end meets the dark line of her hand
// without making the ground over the sack part of her silhouette.
function millLoad(E, p, sack) {
  const [x, y] = sack, hand = millGrip(p, sack);
  millSack(E, x, y, true);
  if (hand) landLimb(E.R, x, y - 10, Math.round(p.x) - hand[0] - 4, Math.round(p.y) + hand[1], 1, 1, '#97632d', 0, 0);
}

// The cloth in Varia's hands is the one she leaves on the fence. The
// strings are coming out of it where the sparrows have been at them.
function millApron(P, A, x, y, flutter) {
  P(x, y, 12, 11, '#c7b58e'); P(x + 1 + flutter, y + 8, 10, 4, '#c7b58e');
  A(x + 1, y, 10, 10, '#f4eed8'); A(x + 2, y, 1, 10, '#ddcead');
  A(x + 8, y, 2, 10, '#e5d7bb'); A(x, y + 1, 12, 1, '#4b8077');
  A(x + 2 + flutter, y + 10, 8, 1, '#518578');
  P(x - 3, y, 3, 1, '#f4e4b8'); P(x + 12, y, 3, 1, '#f4e4b8');
}

function millWorker(E, p, varia, sack) {
  const x = Math.round(p.x), y = Math.round(p.y), seller = p.item === 'basket', hang = p.item === 'bag';
  const tug = varia && millGrip(p, sack);
  const o = varia ? { long: true, up: true, tunic: '#42736c', hem: '#e6ac54', skin: '#da9d72', hair: '#683419' } :
    { staff: 1, tunic: '#a04c35', skin: '#c9966c', hair: '#908577', beard: true };
  o.moving = p.moving; o.walk = p.walk; o.item = hang ? undefined : p.item;
  if (p.apron || varia) o.apron = '#f5e6bf';
  if (tug) {
    // When she looks at somebody her hands still have hold of the cord.
    o.hand = tug; o.turn = p.d === 1;
  } else if (hang) o.hand = [3, -22];
  o.on = (P, A) => {
    if (varia) {
      P(-5, -36, 7, 2, '#992b21'); A(-4, -36, 5, 1, '#ff9553');
      P(-6, -35, 2, 4, '#bc4124');
      A(-1, -8, 5, 1, '#af7040'); A(1, -16, 2, 1, '#fff9e3');
      A(-3, -11, 2, 1, '#f9f0cc'); A(-2, -6, 2, 1, '#fff5da');
    }
    if (tug) {
      for (let i = 5; i <= 8; i++) {
        const v = Math.round(-26 + (o.hand[1] + 26) * (i - 2) / 6);
        P(i, v, 2, 2, '#efe6cc'); A(i, v, 1, 1, '#fff8e1');
      }
    }
    if (p.item === 'sack') {
      A(-6, -29, 1, 7, '#efcb90'); A(-4, -29, 1, 7, '#46746c'); A(-3, -24, 2, 2, '#fff6d2');
    }
    if (hang) millApron(P, A, 5, -22, 0);
    if (seller) {
      P(4, -26, 5, 3, '#b65a26'); P(5, -27, 3, 1, '#efa146');
      A(5, -26, 3, 1, '#ffd478'); A(5, -20, 4, 1, '#6f4828');
    }
  };
  E.P(x, y, tug ? -1 : p.d, o);
}

PLACE_SCENES.land_mill = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = millFacts(), SE = E.season, sun = sceneSun, bare = SE === 3, night = sky.night;
  const gust = wx.gust || 0, sway = i => Math.round(Math.sin(T * 0.7 + sceneRun('gust', T, gust) * 1.6 + i * 1.9) * (0.7 + gust * 2.2)), frozen = bare && E.snow > 0.5;
  // who is where, for whatever takes notice; and what the place remembers while it is looked at: bread just bought, the sacks just asked for, the story just ended
  const { scn, me, nearTo } = landHere(MILL.name);
  if (scn) { if (scn.usedWas === false && f.used) scn.breadT = T; if (scn.kindWas === false && f.t.kind) scn.kindT = T; if (scn.openWas === true && !f.open) scn.endT = T; if (scn.suitorWas === true && (f.taken || f.sent)) scn.answerT = T; }
  if (scn) { scn.suitorWas = f.suitor; scn.usedWas = !!f.used; scn.kindWas = !!f.t.kind; scn.openWas = !!f.open; }
  const folk = millFolk(f, T), carryU = scn && scn.kindT !== undefined ? T - scn.kindT : 99, carrying = carryU < 9.5, gone = scn && scn.kindT !== undefined && carryU > 4.5, seated = !!scn && !!scn.party && f.used && !carrying && Object.values(scn.party.men).some(m => m.pose);
  const grass = ['#7fa24a', '#8c9a46', '#8d8644', '#7d7c58'][SE], grassD = shade(grass, 0.8), grassL = shade(grass, 1.16);
  // ---- the country: grass to the hedge, and corn land beyond the water ----
  R(0, 122, 590, 68, grass);
  for (let i = 0, x = 0; x < 590; i++) { const w = 54 + (i * 41) % 50; R(x, 122, w, 7, [['#9cae52', '#d2b95a', '#a08a4a', '#8a8062'], ['#b9c45a', '#c9b45a', '#8a6a48', '#75705a']][i % 2][SE]); R(x, 122, 1, 7, 'rgba(40,30,10,.18)'); x += w; }
  for (let x = 0; x < 590; x += 3) { const h = wildHash(x, 2, 2301); R(x, 119 - Math.round(h * 2), 3, 3 + Math.round(h * 2), bare ? '#5a5a48' : SE === 2 ? '#6a6a34' : '#4a6a36'); }
  for (let i = 0; i < 230; i++) { const gx = (i * 97 + 13) % 588, gy = 132 + Math.round(wildHash(i, 8, 57) * 56), tall = i % 7 === 0; R(gx, gy - (tall ? 2 : 1), 1, tall ? 3 : 2, i % 3 ? grassD : grassL); }
  if (SE === 0) for (let i = 0; i < 50; i++) R((i * 131 + 40) % 240, 172 + Math.round(wildHash(i, 7, 18) * 17), 1, 1, i % 3 ? '#f4f0e0' : '#f2e08a');
  // willows, where the water comes down
  for (const [x, y, r] of [[150, 100, 22], [186, 106, 16], [96, 108, 14]]) {
    R(x - 2, y, 4, 122 - y, '#594028'); R(x - 2, y, 1, 122 - y, '#907043');
    for (let q = -2; q <= 2; q++) {
      const u = x + q * 5, v = y - 12 + Math.abs(q) * 4;
      landLimb(R, x, y + 9, u, v, 2, 1, '#563e28', 0, 0);
      if (bare) {
        landLimb(R, u, v, u + q * 2, v - 4, 1, 1, '#65492d', 0, 0);
        R(u + q * 2, v - 4, 1, 8 + q * q, '#795e3f');
      }
    }
    if (bare) continue;
    const c = ['#719539', '#587e37', '#b48b37'][SE], dark = shade(c, 0.73), lit = shade(c, 1.28);
    landBlob(R, x, y - 2, r, Math.round(r * 0.58), dark);
    for (let q = -r + 2; q < r; q += 3) {
      const u = x + q, v = y - Math.round(Math.sqrt(1 - q * q / (r * r)) * r * 0.64);
      const h = y - v + 5 + (q * 7 & 7), tone = q % 2 ? c : dark;
      R(u, v, 3, h - 6, tone); R(u + Math.round(sway(q) * 0.5), v + h - 7, 2, 7, tone);
      R(u, v, 2, 5 + q % 4, lit); R(u + 1, v + 6, 1, 6, c);
    }
  }
  millRace(E, frozen, grassD, bare, night, seated);
  // ---- the yard, trodden bare, and the road in ----
  E.bare(() => { for (let y = 152; y < 190; y++) { const k = (y - 152) / 38; R(244 - k * 26, y, 346 + k * 26, 1, y % 6 ? '#b8a47a' : '#ad996e'); } });
  for (let i = 0; i < 70; i++) R(232 + (i * 97) % 350, 154 + Math.round(wildHash(i, 8, 34) * 33), 3 + (i % 3), 1, i % 3 ? 'rgba(120,100,60,.3)' : 'rgba(255,244,205,.2)');
  for (let i = 0; i < 46; i++) { const k = i / 46, px = -6 + k * 232, py = 186 - Math.sin(k * Math.PI) * 3; R(px, py, 6, 2, 'rgba(184,164,122,.75)'); }
  if (E.snow > 0.03) { ctx.globalAlpha = 0.78 * E.snow; R(0, 122, 590, 22, '#eef3f9'); R(0, 172, 590, 18, '#eef3f9'); R(244, 152, 346, 20, '#eef3f9'); for (let x = 0; x < 244; x += 2) R(x, 144, 2, Math.max(0, millWall(x) - 156), '#eef3f9'); ctx.globalAlpha = E.snow; for (let i = 0; i < 60; i++) R((i * 97 + 13) % 580, 174 + Math.round(wildHash(i, 8, 14) * 13), 6 + (i % 4) * 4, 1, i % 3 ? 'rgba(176,196,222,.5)' : 'rgba(255,255,255,.9)'); ctx.globalAlpha = 1; }
  landAir(E, 122);
  E.wet(122);
  // The cat sleeps on the last sack up, or on the step when they are gone.
  millFlour(E, folk.sack);
  millHouse(E, sun);
  millLoft(E, f.home || f.stayed || f.taken || (f.open && f.t.step === 1), gone);
  { const cx = gone ? 356 : 367, cy = gone ? 152 : 135, up = nearTo(cx, 172, 70) || carrying;      // the mill cat: asleep on the sacks, and sitting up to look when anybody comes near (or on the step, when its sacks have been taken from under it)
    E.animal('cat', cx, cy, me && me.x < cx ? -1 : 1, { c: '#e8e2d2', seed: 2, lie: !up, eyes: night > 0.4 ? '#c8f060' : null }); }
  E.stands();
  // sparrows, at what is spilt before the door: up on to the eaves when anybody walks among them, and down again when he has gone
  const sparrows = () => landFaint(E, landBy(night, 0.5), () => { if (night > 0.5 || wx.rain > 0.4) return; const V = scn ? (scn.sparrows || (scn.sparrows = { up: false, t: -99, last: -99 })) : { up: false, t: -99, last: -99 }, by = nearTo(410, 174, 44) || carrying;
    if (scn) { if (by) { V.last = T; if (!V.up) { V.up = true; V.t = T; } } else if (V.up && T - V.last > 4) { V.up = false; V.t = T; } }
    const k = clamp((T - V.t) / 0.9, 0, 1), a = V.up ? k : 1 - k;
    [[398, 168, 300, 50], [408, 172, 336, 50], [416, 166, 372, 50], [424, 171, 318, 50], [404, 176, 392, 50]].forEach(([sx, sy, tx, ty], i) => { const fly = a > 0 && a < 1, x = Math.round(sx + (tx - sx) * a + (fly ? Math.sin(a * 7 + i) * 6 : 0)), y = Math.round(sy + (ty - sy) * a - (fly ? Math.sin(a * Math.PI) * 10 : 0)), wg = Math.sin(T * 26 + i) > 0 ? 1 : 0, hop = !fly && Math.sin(T * 6 + i * 2.1) > 0.6 ? 1 : 0;
      if (fly) { R(x, y, 3, 1, '#7a5a3a'); R(x - 2, y - wg, 2, 1, '#5a4326'); R(x + 3, y - wg, 2, 1, '#5a4326'); } else { R(x, y - 2 - (a ? 0 : hop), 3, 2, '#8a6a4a'); R(x + (i % 2 ? 3 : -1), y - 2 + (a ? 0 : hop), 1, 1, '#3a2a1c'); R(x + 1, y - 3 - (a ? 0 : hop), 1, 1, '#5a4326'); } });
    for (let i = 0; i < 9; i++) R(396 + (i * 7) % 30, 166 + (i * 5) % 11, 1, 1, '#e8d8a0'); });      // (the grain)
  millOven(E, f.used);
  // the fence, at the corner of the yard: and on it, if the miller is not coming back, his apron
  E.stands(154, { deep: 4 });
  for (let q = 0; q < 5; q++) {
    R(544 + q * 11, 136, 2, 18, '#643b26'); R(544 + q * 11, 135, 1, 18, '#b37940');
  }
  for (const y of [140, 148]) {
    R(540, y, 50, 2, '#71412a'); R(540, y, 50, 1, '#b57943');
  }
  if (f.stayed && folk.apron) {
    millApron(R, R, 552, 140, Math.sin(T * 2) > 0.6 ? 1 : 0);
    if (night < 0.4 && !bare) landFaint(E, landBy(night, 0.4), () => {
      const hop = Math.sin(T * 5) > 0.5 ? 1 : 0;
      R(570, 137 - hop, 4, 3, '#734426'); R(571, 137 - hop, 2, 1, '#d9a357');
      R(569, 136 - hop, 2, 2, '#51301d'); R(568, 137 - hop, 1, 1, '#dc9b37');
      R(567, 138 - hop, 1, 3, '#e7d6b1');
    });
  }
  E.stands();
  millWheel(E, frozen);

  // ---- whoever is here ----
  const people = [];
  people.push([Math.round(folk.V.y), () => millWorker(E, folk.V, true, folk.sack)]);
  if (folk.Gn) people.push([Math.round(folk.Gn.y), () => millWorker(E, folk.Gn, false, null)]);
  if (folk.sack) people.push([folk.sack[1] + 0.5, () => millLoad(E, folk.V, folk.sack)]);
  people.push([166, sparrows, { open: true }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fetch') people.push([174, () => { E.crate(396, 174, 14, 9); E.crate(412, 174, 12, 12); R(400, 163, 6, 2, '#f2ecd8'); }]);      // what is to be searched: whatever was left in the yard
    else if (f.errand.kind === 'errand_fight') people.push([182, () => { for (const [wx2, wy] of [[552, 176], [572, 183]]) E.at(wy, () => { R(wx2 - 7, wy - 1, 16, 2, 'rgba(0,0,0,.2)'); R(wx2 - 6, wy - 6, 12, 5, '#7c7f84'); R(wx2 - 10, wy - 9, 5, 5, '#8a8d92'); R(wx2 - 10, wy - 11, 1, 2, '#5c5f64'); R(wx2 - 7, wy - 11, 1, 2, '#5c5f64'); R(wx2 - 10, wy - 7, 1, 1, night > 0.4 ? '#e8d060' : '#1c1310'); }); }]);      // (each of the two lies where it is)
    else people.push([180, () => E.P(560, 180, -1, townsman(6))]);
  }
  const seat = MILL_SEATS.map(x => [x, millWall(x) + 2, 1]);
  people.push(...landParty(E, { from: 0, graze: true, carry: carrying && carryU > 4.5 ? 'sack' : null, pose: carrying ? (x, y, d, look) => E.P(x, y, d, Object.assign({ item: 'sack' }, look)) : undefined, mule: [40, 184], lanista: [214, 184],
    at: [[190, 180], [168, 187], [146, 181], [124, 188], [100, 182], [78, 188], [204, 189], [56, 183]],
    rest: f.used ? seat : null, sit: true, holds: carrying ? null : () => ({ hand: [4, -13], on: (P, A) => { P(5, -14, 5, 3, '#c08a44'); A(5, -14, 5, 1, '#e0b060'); } }) }));
  E.byDepth(people);
  landShown(E, MILL.name, f);
} };

// =====================================================================================================
// THE HOT SPRING
// In the High Fells: the water comes up warm and smelling of eggs on a shelf of rock, and has built itself a basin of
// white crust, stained where it runs over. People come a long way to sit in it, and a soak takes the rest of the day:
// the men are in it to their necks, their tunics in a heap on the bank. The miller is in it from the first day
// anybody looks, since that is where he went; and he is in it for good if that is how his story ended. What keeps
// him there is at the far side, in the steam, and is not often seen. Two years on or three she is seen no more, and he
// sits on the bank, out of the water, until the school walks him down from it (TALES.widower): and if it helped him
// bury her first, there are stones over her where the ground is warm.
// =====================================================================================================
const SPRING_BANK = [[190, 181, 1], [206, 186, 1], [222, 181, 1], [174, 186, 1], [238, 186, 1], [158, 181, 1], [254, 181, 1], [142, 186, 1]];      // (where on the bank each man stands to get out of his tunic)
const SPRING = { name: $t('lands.SPRING.name.the_hot_spring') }, SPRING_BATHE = [[330, 158], [356, 154], [264, 159], [376, 160], [322, 149], [258, 148], [346, 163], [278, 163]];      // (where in the basin each man soaks)
function springFacts() {
  const t = (wildMap().tales || {}).miller || { step: 0 }, end = t.end || '', sites = landSites(SPRING.name), w = widowerTale(), gone = end === 'dragged' || end === 'home' || !!w;
  return { t, miller: !gone, bank: !!w && !w.step, led: !!w && w.step > 0, grave: !!w && !!w.grave, taken: taleEnd('widower') === 'taken', known: t.step > 0, stayed: !!t.done && end === 'stayed', used: landUsed(SPRING.name),
    ...landFolk(sites) };
}
LAND_SCENES[SPRING.name] = { key: 'land_spring', facts: springFacts,
  // the near lip of the basin, and the turf this side of it: nobody walks into the water, they go in to soak
  walk: { top: 168, foot: 188, start: [172, 186],
    // (told to drag the miller out, two of them go in after him; a soak, and they are all in it)
    rest(f) { const sc = landOn(); if (sc && sc.endKind === 'dragged' && sceneClock() - sc.endT < 4.2) return [[286, 158, 1], [312, 158, -1]]; if (!f.used) return null;
      if (sc && sc.soakT !== undefined && (sc.stripT === undefined || sceneClock() < sc.stripT + 2)) return SPRING_BANK;      // (first to the bank, and out of their tunics there: stripT is when they began)
      return SPRING_BATHE.map(([x, y], i) => [x, y, i % 2 ? -1 : 1]); } },
  spots(f) {
    const out = [], st = landUseState(SPRING.name);
    if (f.tale) out.push(Object.assign({ id: 'tale', name: $t('lands.spots.name.speak_to_the_miller'), go: () => landMeet(f.tale) }, f.bank ? { box: [278, 146, 306, 176], at: [262, 178], mark: [292, 142] } : { box: [284, 136, 314, 160], at: [266, 171], mark: [299, 132] }));
    if (f.bank && !f.tale) out.push({ id: 'miller', name: $t('lands.spots.name.gnaeus_the_miller'), box: [278, 146, 306, 176], look: $t('lands.spots.look.gnaeus_on_the_bank_with_his_feet') });
    if (f.grave) out.push({ id: 'grave', name: $t('lands.spots.name.the_warm_stones'), box: [402, 156, 434, 176], look: f.taken ? $t('lands.spots.look.where_thalna_is_buried_no_snow') : $t('lands.spots.look.where_thalna_is_buried_the') });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [58, 70, 112, 98] : [470, 152, 516, 184], at: f.errand.kind === 'errand_fight' ? [110, 172] : [462, 184], mark: f.errand.kind === 'errand_fight' ? [84, 72] : f.errand.kind === 'errand_fetch' ? [490, 152] : [494, 134], go: () => landMeet(f.errand) });
    if (f.miller && !f.tale) out.push({ id: 'miller', name: f.known ? $t('lands.spots.name.gnaeus_the_miller') : $t('lands.spots.name.the_man_in_the_water'), box: [284, 136, 314, 160], look: f.stayed ? $t('lands.spots.look.gnaeus_to_his_chin_he_opens_one') : f.known ? $t('lands.spots.look.gnaeus_the_miller_three_weeks') : $t('lands.spots.look.a_man_up_to_his_chin_with_his') });
    out.push({ id: 'old', name: $t('lands.spots.name.the_old_man'), box: [224, 142, 250, 162], look: $t('lands.spots.look.he_comes_down_from_the_fells_for') });
    out.push({ id: 'far', name: $t('lands.spots.name.the_far_side'), box: [384, 126, 432, 150], look: f.bank || f.led ? $t('lands.spots.look.steam_and_flat_water_under_it') : f.stayed || (f.known && f.miller) ? $t('lands.spots.look.steam_and_a_ripple_that_goes') : $t('lands.spots.look.the_steam_is_thickest_there') });
    out.push({ id: 'altar', name: $t('lands.spots.name.the_little_altar'), box: [140, 150, 164, 172], look: $t('lands.spots.look.to_whoever_has_the_spring_in_her') });
    out.push({ id: 'crust', name: $t('lands.spots.name.the_upper_basin'), box: [436, 106, 530, 138], look: $t('lands.spots.look.it_comes_up_there_too_hot_to') });
    if (st) out.push({ id: 'pool', name: $t('lands.spots.name.the_basin'), box: [320, 144, 384, 164], look: $t('lands.spots.look.as_hot_as_a_man_can_bear_at_this') });      // (the soak itself is asked for beside the picture)
    out.push(landWayOut());
    return out;
  } };
// Where the water comes up, then the three bowls it spills into on the way down.
// Each has a low place in its lip, and a narrower run beside the main one.
const SPRING_STEPS = [
  { x: 490, y: 98, r: 36, fall: 472, width: 6 },
  { x: 476, y: 111, r: 55, fall: 494, width: 9 },
  { x: 469, y: 123, r: 65, fall: 446, width: 8 },
  { x: 454, y: 135, r: 73, fall: 422, width: 8 }
];

// The wall grows out in little fans, with a dark line under each new ledge.
// From the lip down there are flutes of chalk and streaks of iron.
function springWall(R, x, y, w, h, sun) {
  const side = sun > 0 ? x : x + w - 3;
  R(x, y, w, h, '#aba793'); R(x + 1, y, w - 2, h - 1, '#dad4bd');
  R(x + 2, y, w - 5, h - 2, '#f5eace'); R(side, y, 3, h - 1, '#c1bda9');
  R(x, y, w, 1, '#fffff1');
  R(x + 3, y + 1, 2, h - 3, '#fffbee');
  if (w > 10) {
    R(x + w - 6, y + 1, 2, h - 2, '#d69a59');
    R(x + w - 7, y + 1, 1, h - 3, '#f9cc85');
    R(x + w - 3, y, 1, h - 2, '#fffbee');
  }
}

function springShelf(R, step, sun) {
  const { x, y, r } = step;
  landBlob(R, x, y + 7, r + 9, 9, '#918d7d');
  landBlob(R, x, y + 5, r + 8, 9, '#cec5a5');
  const face = u => y + Math.round(6 * Math.sqrt(1 - u * u / (r * r)));
  for (let u = -r; u < r;) {
    const w = 8 + Math.floor(wildHash(x, u, 2405) * 11);
    springWall(R, x + u - 4, face(u) - 1, w + 3, 9 + (w % 3), sun);
    u += w;
  }
  landBlob(R, x, y, r + 6, 8, '#efe1bb');
  landBlob(R, x, y, r + 4, 7, '#fffef0');
  landBlob(R, x, y, r + 1, 6, '#e3ba7d');
  landBlob(R, x, y, r, 5, '#a1e5d5');
  landBlob(R, x, y - 1, r - 4, 4, '#46b9b3');
  landBlob(R, x + 2, y - 2, r - 11, 2, '#238e94');
  for (let i = 0; i < 14; i++) {
    const q = Math.round((wildHash(x, i, 2423) * 2 - 1) * (r - 10));
    R(x + q, y - 2 + i % 5, 2 + i % 8, 1, i % 3 ? '#78d5c9' : '#d8fff2');
  }
  // The dry corners grow little shelves of their own.
  for (const d of [-1, 1]) {
    const sx = x + (r - 2) * d, sy = y + (d === 1 ? 2 : 1);
    landBlob(R, sx, sy + 1, 10, 4, '#d3b680'); landBlob(R, sx, sy, 10, 4, '#fff8dc');
    landBlob(R, sx, sy, 7, 2, '#89d8c1');
    R(sx - 4, sy + 1, 7, 1, '#d6f8df');
  }
  for (let u = -r + 2; u < r - 2; u += 6) {
    const v = face(u);
    R(x + u, v, 5, 1, '#fffdee');
    R(x + u + 1, v + 1, 2, 2 + ((r + u) % 3), '#fffdee');
  }
}

// The flat crust is walked on. Each place where a little water ran over
// has grown a lower rim of its own, all the way round the pool.
function springStone(R, sun) {
  const shelves = [[301, 155, 136, 23], [206, 158, 49, 17], [373, 153, 68, 19],
    [243, 170, 55, 10], [313, 170, 59, 11], [403, 163, 48, 12], [404, 142, 52, 11]];
  // The back of the spring runs under a low outcrop. On the warm
  // side the junipers keep their green even in the snow.
  const juniper = ['#344939', '#536739', '#8a9850'];
  for (const [x, y, w, h] of [[198, 141, 33, 16], [217, 139, 24, 22], [237, 137, 21, 11],
    [253, 136, 23, 7], [305, 136, 21, 7], [320, 136, 19, 12], [360, 136, 23, 7], [384, 136, 28, 15]]) {
    landRock(R, x, y, w, h, LAND_ROCK, x, sun);
  }
  for (const [x, y, w] of [[188, 140, 19], [207, 139, 13], [234, 136, 15], [331, 135, 12], [373, 134, 19]]) {
    landBush(R, x, y, w, 8, juniper, sun, '#e8b960', x);
  }
  for (const [dy, pad, c] of [[4, 4, 'rgba(48,47,40,.4)'], [3, 3, '#aaa892'], [2, 2, '#d4cab1'], [0, 0, '#fff7dc']]) {
    for (const [x, y, w, h] of shelves) landBlob(R, x, y + dy, w + pad, h, c);
  }
  for (const [x, y, w] of [[218, 146, 47], [272, 139, 54], [350, 141, 53], [400, 141, 42]]) {
    landBlob(R, x, y - 1, w, 6, '#daccad');
    landBlob(R, x, y - 2, w - 2, 5, '#fffbee');
    landBlob(R, x, y - 2, w - 8, 3, '#b5dad1');
    landBlob(R, x, y - 3, w - 16, 2, '#77bcb3');
  }
  for (let i = 0; i < 19; i++) {
    const x = 170 + i * 14, y = 157 + Math.round(Math.sin(i / 18 * Math.PI) * 16);
    const w = 12 + Math.round(wildHash(i, 1, 2421) * 9);
    springWall(R, x, y, w, 5 + i % 3, sun);
    landBlob(R, x + 7, y - 1, w - 3, 4, '#fffef3');
    landBlob(R, x + 7, y - 1, w - 6, 2, i % 4 ? '#eddbb0' : '#aed7c6');
  }
  for (let i = 0; i < 55; i++) {
    const x = 177 + Math.floor(wildHash(i, 3, 2405) * 246), y = 164 + Math.floor(wildHash(i, 4, 2406) * 12);
    R(x, y, 2 + i % 5, 1, i % 3 ? '#e2c696' : '#fbfffe');
  }
  for (const step of SPRING_STEPS) springShelf(R, step, sun);

  // The deep colour is under the bathers. The warm shallows at the back
  // reach all the way up to the last step, where Thalna comes up.
  const bays = [[300, 153, 108, 14], [235, 154, 40, 11], [335, 155, 56, 12],
    [367, 151, 43, 11], [405, 143, 29, 7]];
  for (const [pad, c] of [[4, '#fffef0'], [3, '#e9ba75'], [2, '#f7dd9f'], [1, '#c2efdb'], [0, '#83dfcd'], [-2, '#4dc8bc'], [-4, '#2bb1af']]) {
    for (const [x, y, w, h] of bays) landBlob(R, x, y, w + pad * 2, h + pad, c);
  }
  landBlob(R, 295, 154, 80, 8, '#21999f');
  landBlob(R, 290, 154, 55, 6, '#17858e');
  landBlob(R, 314, 157, 42, 4, '#239e9f');
  for (let i = 0; i < 63; i++) {
    const a = i * 2.4, r = (i % 5) * 0.125 + 0.35;
    const x = 300 + Math.round(Math.cos(a) * 106 * r), y = 154 + Math.round(Math.sin(a) * 13 * r);
    R(x, y, 2 + i % 8, 1, i % 3 ? 'rgba(210,255,233,.22)' : 'rgba(11,95,97,.16)');
  }
  // A shallow rill winds down over ochre and green stone.
  for (let i = 0; i < 26; i++) {
    const x = springRill(i), next = springRill(i + 1), y = 164 + i;
    R(x - 7, y, next - x + 14, 1, '#d99b58'); R(x - 5, y, next - x + 10, 1, '#f8dc97');
    R(x - 3, y, next - x + 6, 1, '#60beb1'); R(x - 1, y, next - x + 1, 1, '#d6f5d6');
  }
}
const springRill = i => 363 + 6 * i + Math.round(Math.sin(i * 0.44) * 8);

// A ring opens, breaks at the sides and loses its colour.
function springRing(E, x, y, u, reach) {
  const R = E.R, w = 3 + Math.round(u * reach), h = 1 + Math.round(u * 2), l = Math.ceil(w * 0.55);
  landFaint(E, (1 - u) * 0.95, () => {
    R(x - w, y, 2, 1, '#eeffff'); R(x + w - 2, y, 2, 1, '#eeffff');
    R(x - w + 2, y + h - 1, w - l, 1, '#cafff5'); R(x + l - 1, y - h + 1, w - l, 1, '#cafff5');
    R(x - l, y - h, l * 2, 1, '#bdfff1'); R(x - l + 1, y + h, l * 2, 1, '#f5fffa');
  });
}

function springWater(E) {
  const { R, T } = E;
  E.water(192, 139, 216, 28, { round: true, k: 0.48 });
  E.water(376, 136, 58, 14, { round: true, k: 0.6 });
  E.heat(490, 98, 50, 24, 0.32);
  E.heat(422, 138, 44, 29, 0.23);
  for (const [j, { x, y, r, fall, width }] of SPRING_STEPS.entries()) {
    E.water(x - r + 4, y - 4, r * 2 - 8, 8, { round: true, k: 0.4 });
    const top = y + 3, foot = j + 1 < SPRING_STEPS.length ? SPRING_STEPS[j + 1].y : 144;
    const glint = Math.round(x + (r - 14) * Math.sin(T * 0.7 + j));
    R(glint, y - 1, 9, 1, '#dcfff0'); R(2 * x - glint, y + 1, 5, 1, '#8be3cd');
    // Start in the bowl, cutting through the whole lip, even where
    // the bank of the bathing pool comes up over the lowest step.
    R(fall + 2, y, width, top - y, '#55cec6');
    R(fall + 1, y + 1, width - 2, top - y, '#88e5d8');
    R(fall - 4, y + 2, 2, foot - y - 2, '#bcebdd');
    R(fall - 1, top, width + 2, foot - top, '#258f90');
    R(fall, top, width, foot - top, '#55cec6');
    R(fall + 2, top, width - 3, foot - top, '#acf1df');
    for (let i = 0; i < width; i++) {
      const t = (T * (1.5 + i % 3 * 0.25) + i * 0.61) % 1, yy = top + Math.floor(t * (foot - top));
      R(fall + i, yy, 1, Math.min(foot - yy, 2 + i % 3), i % 3 ? '#ecfff8' : '#87e7dd');
    }
    R(fall - 3, top, width + 5, 1, '#dbfff8'); R(fall + 1, top - 1, 3, 1, '#ecfff8');
    R(fall - 4, foot, width + 8, 1, '#d2fff8');
    R(fall - 1, foot + 1, width + 2, 1, '#a3efdc');
    for (let i = 0; i < 6; i++) {
      const u = (T * 2.5 + i * 0.39) % 1;
      R(fall - 2 + i * 2, foot - Math.round(Math.sin(u * Math.PI) * (1 + i % 3)), 2, 1, '#ffffff');
    }
  }
  // The water boils up at the very top.
  for (const x of [481, 490, 495, 503]) {
    const u = (T * 0.9 + x * 0.13) % 1;
    if (u < 0.45) {
      const y = 98 - Math.round(Math.sin(u / 0.45 * Math.PI) * (3 + x % 4));
      R(x - 1, y, 3, 2, '#96e7dc'); R(x, y, 1, 1, '#ffffff');
    } else springRing(E, x, 98, (u - 0.45) / 0.55, 7);
  }
  for (let i = 0; i < 27; i++) {
    const u = (T * (0.05 + (i % 3) * 0.01) + i * 0.412) % 1;
    const dy = (i * 7) % 21 - 10 + (i % 3), width = Math.round(94 * Math.sqrt(1 - dy * dy / 169));
    const x = 300 + Math.round(width * (1 - 2 * u)), y = 153 + dy;
    R(x, y, 2 + Math.round(Math.sin(u * Math.PI) * (i % 9)), 1, i % 4 ? '#86ded2' : '#e5fff0');
    if (i % 6 === 0) R(x + 3, y + 1, 3, 1, '#52c7bf');
  }
  for (const [x, y] of [[216, 155], [265, 147], [316, 156], [366, 151], [385, 154]]) {
    const u = (T * 0.45 + x * 0.17) % 1;
    if (u < 0.18) R(x, y - Math.round(Math.sin(u / 0.18 * Math.PI) * 2), 2, 1, '#f4ffff');
    else springRing(E, x, y, (u - 0.18) / 0.82, 9);
  }
  for (let i = 0; i < 6; i++) {
    const p = Math.floor(T * 7 + i * 4) % 26;
    R(springRill(p) + 1, 164 + p, 4, 1, '#eafff8');
  }
}

// A narrow thread off the water opens out as it rises. In a wind its head
// is carried away while its foot stays at the same hot patch.
function springSteam(E) {
  const { R, T, season, sky, wx } = E, gust = wx.gust || 0;
  const cold = (season === 3 ? 1 : 0) + sky.night * 0.65;
  const vents = [[224, 152], [257, 146], [283, 153], [310, 146], [350, 151], [386, 145],
    [407, 141], [426, 140], [455, 123], [486, 111], [500, 98], [476, 98]];
  for (let i = 0; i < vents.length; i++) {
    const [x, y] = vents[i], h = 26 + i % 4 * 6 + (i >= 6 ? 9 : 0) + cold * 8;
    const t = T * (0.15 + 0.015 * (i % 3)) + i * 0.43;
    const drift = u => Math.round(gust * 43 * u + Math.sin(t * 4 - u * 6) * (2 + u * 6));
    const c = i % 3 ? '#fffcf1' : '#e7ffff';
    for (let j = 0; j < 10; j++) {
      const u = t % 0.1 + j * 0.1, w = 1 + Math.round((3 + cold) * u);
      const a = Math.sin(u * Math.PI) * (0.24 + cold * 0.05 + (i >= 6 ? 0.04 : 0));
      landFaint(E, a, () => R(x + drift(u) - w, y - Math.round(u * h), w * 2 + 1, Math.ceil(h / 10), c));
    }
    for (let k = 0; k < 2; k++) {
      const u = (t + k * 0.5) % 1, xx = x + drift(u), yy = y - Math.round(u * h * 1.3);
      const w = 3 + Math.round(u * (10 + cold * 4)), d = i % 2 ? 1 : -1;
      landFaint(E, Math.sin(u * Math.PI) * (0.25 + cold * 0.05), () => {
        landBlob(R, xx, yy, w, 2 + Math.round(u * 3), c);
        landBlob(R, xx + d * Math.round(w * 0.45), yy - 4, Math.round(w * 0.62), 3, c);
      });
    }
  }
}

// The line that closes round a bather rises and falls with him. His
// reflection is broken up as the rings go by.
function springSoak(E, x, y, o) {
  const { R, T } = E;
  x = Math.round(x); y = Math.round(y);
  const bob = Math.sin(T * 1.1 + x) > 0.4 ? 1 : 0, foot = y + 1 + bob;
  const u = (T * 0.38 + x * 0.15) % 1;
  springRing(E, x, foot, 0.3 + u * 0.7, 13);
  R(x - 5, foot + 1, 11, 1, 'rgba(15,72,72,.48)');
  R(x - 3 + bob, foot + 2, 5, 1, 'rgba(251,199,152,.38)');
  R(x - 9, foot, 3, 1, '#faffff'); R(x + 6, foot, 4, 1, '#faffff');
  landBather(R, x, foot, o.d || 1, Object.assign({ wet: '#baffed' }, o));
}

// Thalna comes up at the last fall and moves through the steam to give
// the pearl. The water cuts her off at the same row as she sinks.
function springThalna(E, a, pearl) {
  const { R, T } = E, x = Math.round(404 - pearl * 44);
  const y = Math.round(141 + pearl * 8) + (Math.sin(T * 0.9) > 0 ? 1 : 0);
  const sink = Math.round((1 - a) * 12);
  if (sink >= 12) return;
  springRing(E, x, y, (T * 0.5) % 1, 16);
  R(x - 10, y, 21, 1, '#c1f7e9');
  const above = (px, py, w, h, c) => { if (py < y) R(px, py, w, Math.min(h, y - py), c); };
  landBather(above, x, y + sink, -1, { long: true, skin: '#ffe0be', hair: '#3d8275', on(P, A) {
    P(-7, -3, 3, 3, '#296459'); A(-6, -2, 1, 1, '#86baa1');
    P(-4, -8, 3, 1, '#fff2c8'); A(-4, -7, 1, 1, '#fff2c8'); A(-2, -7, 1, 1, '#fff2c8');
    if (pearl <= 0.9) return;
    P(4, -2, 7, 2, '#ffdfba'); P(9, -3, 4, 2, '#ffdfba');
    A(5, -1, 5, 1, '#c98c66'); P(10, -5, 2, 2, '#c5e7ef');
    A(10, -5, 1, 1, '#ffffff');
    if (Math.sin(T * 6) > 0.7) {
      A(9, -5, 4, 1, 'rgba(255,255,218,.9)'); A(10, -7, 1, 4, 'rgba(255,255,218,.9)');
    }
  } });
}

function springWave(P, A, T) {
  const w = Math.round(Math.sin(T * 7) * 2);
  P(4, -3, 3, 3, '#db8865'); P(6, -7, 3, 6, '#e99e78');
  A(6, -6, 1, 4, '#bc664b');
  for (let i = 0; i < 6; i++) P(6 + Math.round(w * i / 5), -7 - i, 2, 2, '#ffb18c');
  P(5 + w, -15, 4, 4, '#ffb18c'); A(5 + w, -15, 3, 1, '#ffddae');
  A(6 + w, -12, 2, 1, '#de8567');
}

// The offering bowl and a little red wool on the altar.
function springAltar(E, sun) {
  const { R } = E;
  R(142, 170, 22, 2, 'rgba(0,0,0,.2)');
  E.stands(170);
  R(144, 166, 18, 4, '#686058'); R(144, 166, 18, 2, '#d9c9a1');
  R(145, 156, 16, 10, '#c1af8b'); R(sun > 0 ? 145 : 158, 156, 3, 10, '#938364');
  R(142, 153, 22, 4, '#86765c'); R(142, 153, 22, 2, '#f8e6b9');
  R(149, 158, 8, 8, '#635448'); R(151, 157, 4, 2, '#635448');
  R(152, 159, 2, 5, '#d89437'); R(151, 160, 4, 2, '#ffc351'); R(152, 159, 1, 2, '#fff8c0');
  R(144, 149, 7, 2, '#9e4524'); R(145, 151, 5, 2, '#c86c3e'); R(145, 149, 5, 1, '#ffeaca');
  R(156, 151, 4, 2, '#e25432'); R(158, 152, 2, 7, '#a6291d'); R(158, 156, 2, 1, '#ffbd52');
  E.stands();
}

function springClothes(E, heap) {
  const { R } = E;
  R(196, 172, 16, 5, '#767378'); R(196, 172, 16, 2, '#b1b5b4');
  R(197, 169, 12, 4, '#958565'); R(198, 168, 10, 2, '#ffedc4');
  R(196, 170, 11, 2, '#d6b785'); R(199, 169, 2, 5, '#b03c25'); R(200, 170, 1, 2, '#f1935e');
  R(210, 175, 5, 2, '#6b4526'); R(211, 174, 2, 2, '#b47940');
  if (heap) E.bare(() => {
    R(118, 176, 24, 5, '#662d26');
    for (const [x, y] of [[118, 177], [129, 176], [124, 172]]) {
      R(x, y, 12, 4, '#a53b29'); R(x + 1, y, 10, 1, '#d3643d');
      R(x + 7, y, 2, 4, '#f1bc54'); R(x + 3, y + 3, 8, 1, '#7c2b20');
    }
    R(142, 179, 6, 2, '#6b4526'); R(112, 180, 5, 2, '#6b4526');
  });
}

PLACE_SCENES.land_spring = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = springFacts(), SE = E.season, sun = sceneSun, night = sky.night;
  const turf = ['#8a9a5a', '#93945a', '#8f8652', '#84836a'][SE], turfD = shade(turf, 0.8), turfL = shade(turf, 1.15), rockD = '#646c78', rockM = '#8a929c', rockL = '#c4cad2';
  // who is where, for whatever takes notice; and what the place remembers while it is looked at: how the miller's story
  // went, the moment it was settled here (endT, endKind: dragged, home or stayed; pearl: the woman in the water was spoken to)
  const { scn, me, nearTo } = landHere(SPRING.name);
  if (scn && scn.stepWas === 1 && f.t.step === 2 && scn.endT === undefined) { scn.endT = T; scn.endKind = f.t.end || 'stayed'; scn.pearl = !!(scn.told && /pearl/.test(scn.told.html)); }
  if (scn) scn.stepWas = f.t.step;
  if (scn && f.bank) scn.bankWas = true;      // (he was on the bank as the school came: once they have spoken he is on his feet and ready to go, for as long as the place is looked at)
  // a soak asked for while the place is looked at (soakT): they go to the bank, and when they are all there (stripT) the tunics come off over their heads, on to a heap, and they go in
  if (scn && scn.usedWas === false && f.used) { scn.soakT = T; scn.stripT = undefined; }
  if (scn) scn.usedWas = !!f.used;
  if (scn && scn.soakT !== undefined && scn.stripT === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.soakT > 8) scn.stripT = T; }
  const stripU = scn && scn.soakT !== undefined ? (scn.stripT === undefined ? -1 : T - scn.stripT) : 99, heap = f.used && stripU > 0.9;
  const bareMan = (x, y, d, look, more) => E.P(x, y, d, landBare(look, more));      // (a man in nothing but the cloth round his middle)
  const endU = scn && scn.endT !== undefined ? T - scn.endT : 99, endKind = scn ? scn.endKind : '', leaving = endKind === 'dragged' || endKind === 'home', outAt = endKind === 'dragged' ? 3 : 1.2, inWater = (x, y) => ((x - 300) / 102) ** 2 + ((y - 153) / 11.5) ** 2 < 1;
  // ---- the fells: rock standing up out of the turf on either hand (it does not move, and is kept as a picture) ----
  landKept(E, 'spring|' + sun + '|' + (E.snow > 0.3), 30, 94, R => { const o = y => ({ cracks: 0.8, ledges: 0.8, snow: E.snow > 0.3 ? y + 5 : undefined, snowRun: 10 });
    landRib(R, 20, 70, 122, 30, 120, LAND_ROCK, 2411, sun, o(70)); landRib(R, 72, 58, 122, 22, 150, LAND_ROCK, 2412, sun, o(58)); landRib(R, 124, 84, 122, 14, 84, LAND_ROCK, 2413, sun, o(84)); landRib(R, 168, 100, 122, 12, 70, LAND_ROCK, 2414, sun, o(100));
    landRib(R, 428, 100, 122, 14, 84, LAND_ROCK, 2415, sun, o(100)); landRib(R, 486, 62, 122, 18, 110, LAND_ROCK, 2416, sun, o(62)); landRib(R, 548, 40, 122, 30, 170, LAND_ROCK, 2417, sun, o(40)); });
  R(58, 96, 56, 3, rockL); R(58, 99, 56, 2, rockD);                                                                                           // a ledge, on the left hand
  R(516, 80, 46, 3, rockL); R(516, 83, 46, 2, rockD); R(560, 62, 22, 2, rockL); R(560, 64, 22, 2, rockD);                                                           // and two on the right, where the goats are
  for (const [bx, by, r] of [[30, 92, 8], [128, 84, 6], [500, 70, 9], [556, 62, 7], [452, 104, 6], [180, 108, 5]]) { const c = SE === 3 ? '#4a5a48' : '#3f5a3a'; landBlob(R, bx, by, r, Math.round(r * 0.7), c); landBlob(R, bx - sun * 2, by - 2, Math.round(r * 0.5), Math.max(1, Math.round(r * 0.3)), shade(c, 1.25)); R(bx, by + Math.round(r * 0.6), 1, 3, '#3a2a1c'); }      // juniper, where it can get a root in (before the goats, which go among it)
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => { { const hopC = (T * 0.045) % 1, hop = hopC > 0.5 && hopC < 0.56 ? (hopC - 0.5) / 0.06 : hopC >= 0.56 && hopC < 0.9 ? 1 : hopC >= 0.9 && hopC < 0.96 ? 1 - (hopC - 0.9) / 0.06 : 0, watch = !!me && me.x > 330;
    E.animal('goat', 530, 80, watch ? -1 : 1, { c: '#d8d2c0', seed: 1, graze: !watch && Math.sin(T * 0.3) <= 0.2 });
    E.animal('goat', Math.round(550 + hop * 20), Math.round(80 - hop * 18 - Math.sin(hop * Math.PI) * 6), hop > 0 && hop < 1 ? 1 : -1, { c: '#c9c0aa', seed: 2, graze: !watch && hop <= 0, moving: hop > 0 && hop < 1, walk: T * 14 }); } });      // (one of them cannot stay on one ledge; both look round when anybody comes to their end of the basin)
  if (night < 0.5 && wx.rain < 0.3) landFaint(E, landBy(night, 0.5), () => { { const an = T * 0.11, ex = Math.round(300 + Math.cos(an) * 190), ey = Math.round(34 + Math.sin(an * 2) * 12), tilt = Math.sin(an) > 0 ? 1 : -1; R(ex - 1, ey, 3, 2, '#3a3028'); R(ex - 6, ey - tilt, 5, 1, '#3a3028'); R(ex + 2, ey + tilt, 5, 1, '#3a3028'); R(ex - 8, ey - tilt * 2, 2, 1, '#5a4a3a'); R(ex + 7, ey + tilt * 2, 2, 1, '#5a4a3a'); } });      // an eagle, going round
  // ---- the ground: thin turf, and stone through it ----
  R(0, 122, 590, 68, turf); R(0, 122, 590, 2, 'rgba(30,30,30,.25)');
  for (let i = 0; i < 200; i++) { const gx = (i * 97 + 13) % 588, gy = 126 + Math.round(wildHash(i, 8, 63) * 62); R(gx, gy, 1, 2, i % 3 ? turfD : turfL); }
  for (let i = 0; i < 26; i++) { const u = wildHash(i, 1, 2403), v = wildHash(i, 2, 2404), bx = Math.round(u * 580), by = Math.round(128 + v * 58), w = 5 + (i % 4) * 3; R(bx, by - 3, w, 4, rockM); R(bx, by - 3, w, 1, rockL); R(sun > 0 ? bx + w - 2 : bx, by - 2, 2, 3, rockD); R(bx - 1, by + 1, w + 2, 1, 'rgba(0,0,0,.16)'); }
  for (let i = 0; i < 44; i++) { const k = i / 44, px = -6 + k * 190, py = 188 - k * 6 - Math.sin(k * Math.PI) * 3; R(px, py, 6, 2, 'rgba(170,160,130,.6)'); }                                    // the way up to it, worn by people with bad backs
  landLea(E, 128, 190, { seed: 13, flowers: false });
  landAir(E, 122, { far: 10 });
  if (E.snow > 0.03) { ctx.globalAlpha = 0.8 * E.snow; R(0, 122, 590, 68, '#eef3f9'); ctx.globalAlpha = E.snow; for (let i = 0; i < 70; i++) R((i * 97 + 13) % 580, 126 + Math.round(wildHash(i, 8, 62) * 61), 6 + (i % 4) * 4, 1, i % 3 ? 'rgba(176,196,222,.5)' : 'rgba(255,255,255,.9)'); ctx.globalAlpha = 1; }
  E.wet(122);
  // No snow settles on the warm stone or on the run below the pool.
  E.bare(() => {
    landKept(E, 'spring-stone|' + sun, 86, 104, R => springStone(R, sun));
    springWater(E);
  });
  springAltar(E, sun);
  // The woman in the water: grey-green hair and a pale shoulder, and no more of her than that. She is there while the
  // miller is spoken to, and afterwards whenever nobody is near her end of the basin; she is under, with a ring spreading
  // where she was, as soon as anybody comes that way. Spoken to herself, she comes to the edge of the steam and holds out a hand.
  { const staged = !!G.pendingEvent && landShows(G.pendingEvent), pearlK = scn && scn.pearl && endU < 7.5 ? (endU < 2 ? endU / 2 : endU < 5.5 ? 1 : 1 - (endU - 5.5) / 2) : 0, hers = f.miller && f.known;
    const want = staged || pearlK > 0 || (hers && !(me && me.x > 236)), V = scn ? (scn.th || (scn.th = { up: want, t: -99 })) : { up: f.tale || f.stayed, t: -99 };
    if (scn && V.up !== want) { V.up = want; V.t = T; }
    const k = clamp((T - V.t) / 0.7, 0, 1), a = V.up ? k : 1 - k;
    if (a > 0) springThalna(E, a, pearlK);
    if (a < 1 && hers) {
      if (!V.up && T - V.t < 1.6) springRing(E, 404, 141, (T - V.t) / 1.6, 20);
      springRing(E, 404, 143, (T * 0.12) % 1, 11);
    }
  }
  // The old man from the fells and the miller each look round at whoever
  // comes to the edge near him. Staying, the miller waves the school off.
  springSoak(E, 237, 155, { staff: 1, skin: '#c9966c', hair: '#ebe3c8', bald: true,
    d: nearTo(237, 172, 70) ? (me.x > 237 ? 1 : -1) : 1,
    on(P, A) { P(0, -3, 3, 3, '#e4d6bc'); A(0, -1, 3, 1, '#b7aa92'); } });
  if (f.miller || (leaving && endU < outAt)) {
    const near = nearTo(299, 172, 90), wave = endKind === 'stayed' && endU > 5 && endU < 13;
    springSoak(E, 299, 152, { staff: 1, skin: '#e8a58c', hair: '#908577', d: near && me.x > 299 ? 1 : -1,
      shut: !(f.tale || near || endU < 13), on: wave ? (P, A) => springWave(P, A, T) : null });
  }
  // lizards, on the warm stone of the near lip: gone a little way off, very quickly, when anybody's foot comes near
  if (SE !== 3 && night < 0.5 && !(wx.rain > 0.3)) landFaint(E, landBy(night, 0.5), () => { [[236, 174], [332, 177], [404, 173]].forEach(([lx, ly], i) => { const Z = scn ? (scn.liz || (scn.liz = {})) : {}, cur = Z[i] === undefined ? lx : Z[i], flee = me && Math.hypot(me.x - cur, (me.y - ly) * 1.5) < 26, tgt = flee ? clamp(cur + (cur >= me.x ? 1 : -1) * 30, 180, 440) : cur, nx = !scn ? lx : cur + clamp(tgt - cur, -3, 3); if (scn) Z[i] = nx;
    const x = Math.round(nx), d = i % 2 ? 1 : -1; R(x - 3, ly, 6, 1, '#6a7a4a'); R(x + d * 3, ly, 2, 1, '#7a8a5a'); R(x - d * 6, ly, 3, 1, '#5a6a3e'); R(x - 2, ly + 1, 1, 1, '#5a6a3e'); R(x + 2, ly - 1, 1, 1, '#5a6a3e'); }); });
  // ---- whoever is here ----
  const people = [];
  people.push([174, () => springClothes(E, heap)]);
  // the miller on the bank, years on: his arms round his knees, and in his hand what she wore in her hair; and on his feet, once he is asked to come
  { const look = { staff: 1, tunic: '#b8a888', skin: '#c9966c', hair: '#8a8a8a' }, comb = (P, A) => { P(8, -11, 3, 3, '#f1ead8'); A(8, -9, 1, 1, '#b8b0a0'); A(10, -9, 1, 1, '#b8b0a0'); };
    if (f.bank) people.push([174, () => landSitter(R, 292, 174, 1, Object.assign({ face: 'down', hand: [7, -10], on: comb }, look))]);
    else if (f.led && scn && scn.bankWas) people.push([176, () => E.P(280, 176, me && me.x > 280 ? 1 : -1, look)]); }
  if (f.grave) people.push([174, () => {
    for (const [gx, gy, w] of [[404, 174, 9], [414, 175, 10], [425, 174, 8], [409, 170, 10], [419, 170, 9], [414, 166, 8]]) {
      R(gx, gy - 4, w, 4, rockD); R(gx + 1, gy - 5, w - 2, 4, rockM);
      R(gx + 2, gy - 5, w - 4, 1, rockL); R(gx + 1, gy - 4, 2, 2, rockL);
    }
    if (f.taken) millLoaf(R, 414, 161);
  }, { deep: 8 }]);      // the stones over her, with a loaf from the mill when he has bread to bring
  if (leaving && endU >= outAt) { const k = clamp((endU - outAt) / 3.4, 0, 1), from = [298, 168], to = endKind === 'dragged' ? [226, 182] : [214, 180], gx = Math.round(from[0] + (to[0] - from[0]) * k), gy = Math.round(from[1] + (to[1] - from[1]) * k), mv = k < 1;      // the miller, out of it: hauled by two of the school, or on his own feet, and standing on the bank in a cloth, running with water
    people.push([gy, () => E.P(gx, gy, mv ? -1 : nearTo(gx, gy, 200) && me.x > gx ? 1 : -1, { staff: 1, tunic: '#e8e2d2', skin: '#e8a58c', hair: '#8a8a8a', moving: mv, walk: T * 9, on: endU < outAt + 14 ? (P, A) => { const run = 'rgba(186,255,237,.9)'; for (let q = 0; q < 3; q++) { const u = (T * 1.6 + q * 0.33) % 1; A(-4 + q * 4, -10 + Math.round(u * 9), 1, 2, run); } } : undefined })]); }      // (the water that runs off him is his, and is seen through)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([97, () => { R(72, 90, 22, 6, '#4a4844'); R(66, 86, 8, 7, '#55524c'); R(66, 84, 2, 3, '#3a3834'); R(71, 84, 2, 3, '#3a3834'); R(67, 89, 1, 1, night > 0.4 ? '#e8d060' : '#c8b040'); R(92, 88, 6, 2, '#4a4844'); R(74, 96, 2, 1, '#3a3834'); R(88, 96, 2, 1, '#3a3834'); }]);      // whatever has to be fought, lying out on the ledge, looking down
    else if (f.errand.kind === 'errand_fetch') people.push([180, () => { for (const [sx, sy, w] of [[476, 178, 10], [488, 180, 12], [482, 173, 9], [500, 177, 8]]) { R(sx, sy - 5, w, 5, rockM); R(sx, sy - 5, w, 1, rockL); R(sx + w - 2, sy - 4, 2, 4, rockD); } R(494, 168, 4, 5, '#c23b2e'); R(495, 164, 1, 5, '#7a5a2a'); }, { deep: 10 }]);      // stones somebody has piled, and marked with a rag (the pile goes back as far as its furthest stone)
    else people.push([180, () => E.P(494, 180, -1, townsman(3))]);
  }
  const bathe = SPRING_BATHE.map(([x, y], i) => [x, y, i % 2 ? -1 : 1]);
  people.push(...landParty(E, { from: 0, graze: true, wade: (x, y, d, look, m) => (inWater(x, y) ? (springSoak(E, x, y, Object.assign({ d }, look)), true) : stripU >= 0.9 && stripU < 99 && f.used ? (bareMan(x, y, d, look, { moving: m.moving, walk: m.walk }), true) : false), mule: [30, 182], lanista: [172, 186],
    at: [[150, 184], [128, 188], [106, 183], [84, 188], [62, 184], [118, 177], [96, 176], [48, 189]],
    rest: f.used ? bathe : null, pose: (x, y, d, look) => {
      if (stripU >= 2 || !f.used) { springSoak(E, x, y, Object.assign({ d, shut: true }, look)); return; }
      if (stripU < 0) { E.P(x, y, d, look); return; }                                                             // on the bank, waiting for the rest
      if (stripU >= 0.9) { bareMan(x, y, d, look); return; }
      const k = stripU / 0.9, up = Math.round(k * 6), ty = Math.round(-30 - k * 16); bareMan(x, y, d, look, { hand: [4, -37 - up], far: [-6, -37 - up], on: (P, A) => { P(-5, ty, 10, Math.max(3, Math.round(12 * (1 - k * 0.6))), '#8a3a2e'); A(-5, ty, 10, 1, '#a84a3a'); } }); } }));      // the tunic, going up over his head in his two hands

  E.byDepth(people);
  E.air(() => springSteam(E));
  landShown(E, SPRING.name, f);
} };

// =====================================================================================================
// THE BEACON
// On a point of the Salt Shore: a whitewashed tower with two red bands, a fire-pan at the top of it, the keeper's hut
// at its foot and the rocks it is there for out in the water. The picture shows how its story stands. Until the story
// is settled the pan is cold, the oil rack is empty, and old Mettius is at his own small fire with a bandaged hand.
// If the beacon was lit again it burns, the jars are back, and nowhere on the coast is warmer; if the school took the
// wreckers' money the pan rusts, the hut is shut, and the keeper has gone inland.
// =====================================================================================================
const BEACON = { name: $t('lands.BEACON.name.the_beacon') }, BEACON_SEATS = [[268, 179, 1], [256, 187, 1], [280, 189, 1], [314, 181, -1], [326, 188, -1], [302, 190, -1], [244, 179, 1], [330, 178, -1]];      // (where round the keeper's fire each man sits)
function beaconFacts() {
  const { t, end, sites } = landStory(BEACON.name, 'beacon');
  return { t, end, open: !t.done, lit: end === 'lit', dark: end === 'dark', oil: end === 'lit' || (!t.done && t.step >= 2), used: landUsed(BEACON.name),
    ...landFolk(sites) };
}
// Where the keeper is, and what he is about (asked by the picture, and by whatever must know where he stands). With the
// beacon cold he keeps by his own small fire and goes, every so often, to look out to sea with a hand over his eyes.
// With it lit he has his round: the fire, the rack to count his jars, the foot of the tower to look up at the pan. He
// turns to the lanista when he is near, and comes to his fire when the school sits down at it (fireT). The moment
// the beacon is to be lit again is seen (litT): he takes the oil in at the tower door, the fire comes up in the pan
// (light: how far, 0 to 1), and he comes out again. All of it is kept with the place while it is looked at.
function beaconKeeper(f, T) {
  const sc = landOn(), scn = sc && sc.name === BEACON.name ? sc : null, me = scn && scn.party ? scn.party.me : null, live = !!scn;
  const P = (x, y, d, o) => Object.assign({ x, y, d, moving: false, walk: T * 9, hurt: !f.lit, light: 1 }, o || {}), fire = [346, 174];
  const along = (pts, c) => { for (const [c0, c1, a, b, o] of pts) if (c >= c0 && c < c1) { const k = b ? (c - c0) / (c1 - c0) : 0; return b ? P(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, b[0] >= a[0] ? 1 : -1, Object.assign({ moving: true }, o || {})) : P(a[0], a[1], (o && o.d) || -1, o); } return P(fire[0], fire[1], -1); };
  if (f.dark) return null;
  const jar = f.tale && f.t.step >= 2 ? { item: 'jar' } : { item: 'staff' };
  if (!live) return P(fire[0], fire[1], -1, jar);
  if (scn.litT !== undefined) { const u = T - scn.litT, door = [404, 161], light = clamp((u - 4) / 1.6, 0, 1);      // the oil goes up, and the fire comes up after it
    if (u < 1.5) return Object.assign(along([[0, 1.5, fire, door, { item: 'jar' }]], u), { light: 0 });
    if (u < 5.6) return { inside: true, light };
    if (u < 7.1) return Object.assign(along([[5.6, 7.1, door, fire]], u), { light: 1 }); }
  if (scn.fireT !== undefined && T - scn.fireT < 14) { const u = T - scn.fireT; return u < 1.2 && !f.lit ? P(fire[0], fire[1], -1, jar) : Object.assign(P(fire[0], fire[1], -1, f.lit ? {} : jar), { beckon: f.lit && u < 8 }); }      // the school at his fire: he is at it too, and, if he has cause to be glad of them, waving them down
  const p = f.lit ? along([[0, 0.3, fire, null, {}], [0.3, 0.38, fire, [344, 161]], [0.38, 0.58, [344, 161], null, { count: true }], [0.58, 0.68, [344, 161], [392, 163]], [0.68, 0.84, [392, 163], null, { d: 1, up: true }], [0.84, 1, [392, 163], fire]], (T * 0.04) % 1)
    : along([[0, 0.5, fire, null, jar], [0.5, 0.58, fire, [374, 165], jar], [0.58, 0.9, [374, 165], null, Object.assign({ d: 1, peer: true }, jar)], [0.9, 1, [374, 165], fire, jar]], (T * 0.045) % 1);
  if (!p.moving && me && Math.hypot(me.x - p.x, (me.y - p.y) * 1.5) < 110) { p.d = me.x > p.x ? 1 : -1; p.peer = p.up = p.count = false; }
  return p;
}
LAND_SCENES[BEACON.name] = { key: 'land_beacon', facts: beaconFacts,
  // the sand before the hut and the tower: and the fire, the keeper, the boat, and whoever else is on it
  walk: { top: 146, foot: 188, start: [214, 184],
    rest: f => (f.used ? BEACON_SEATS : null) },
  spots(f) {
    const out = [], st = landUseState(BEACON.name), k = beaconKeeper(f, sceneClock()), kx = k && !k.inside ? Math.round(k.x) : 346, ky = k && !k.inside ? Math.round(k.y) : 174, kb = [kx - 13, ky - 42, kx + 13, ky + 2], kin = !!k && !k.inside;
    if (f.tale && kin) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_keeper'), box: kb, at: [kx - 20, Math.min(186, ky + 6)], mark: [kx, ky - 46], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: [500, 128, 572, 182], at: f.errand.kind === 'errand_fight' ? [486, 186] : [516, 185], mark: f.errand.kind === 'errand_fight' ? [508, 134] : [536, 134], go: () => landMeet(f.errand) });
    if (!f.dark && !f.tale && kin) out.push({ id: 'keeper', name: f.open && f.t.step === 0 ? $t('lands.spots.name.the_keeper') : $t('lands.spots.name.old_mettius'), box: kb, look: f.lit ? $t('lands.spots.look.his_hand_is_out_of_its_bandage') : f.t.step > 0 ? $t('lands.spots.look.he_watches_the_sea_and_the_path') : $t('lands.spots.look.an_old_man_with_a_split_lip_and') });
    out.push({ id: 'pan', name: $t('lands.spots.name.the_fire_pan'), box: [384, 6, 424, 44], look: f.lit ? $t('lands.spots.look.burning_by_dark_it_can_be_seen') : f.dark ? $t('lands.spots.look.cold_there_is_rust_in_the_pan') : f.oil ? $t('lands.spots.look.cold_still_but_the_pan_has_been') : $t('lands.spots.look.cold_and_a_gull_on_the_rail_a') });
    out.push({ id: 'oil', name: f.oil ? $t('lands.spots.name.the_oil') : $t('lands.spots.name.the_oil_rack'), box: [316, 132, 334, 158], look: f.oil ? $t('lands.spots.look.jars_of_it_stacked_in_the_shade') : f.dark ? $t('lands.spots.look.bare_boards_nobody_has_brought') : $t('lands.spots.look.an_empty_rack_and_rings_in_the') });
    if (f.dark) out.push({ id: 'hut', name: $t('lands.spots.name.the_keepers_hut'), box: [236, 112, 314, 156], look: $t('lands.spots.look.shut_and_the_latch_tied_down') });
    out.push({ id: 'rocks', name: $t('lands.spots.name.the_rocks'), box: [462, 98, 566, 120], look: f.dark ? $t('lands.spots.look.black_and_under_the_water_at') : $t('lands.spots.look.black_and_under_the_water_at_2') });
    if (!f.dark) out.push({ id: 'dog', name: $t('lands.spots.name.the_keepers_dog'), box: [240, 146, 266, 162], look: $t('lands.spots.look.old_sandy_and_deaf_in_one_ear_it') });
    if (st) out.push({ id: 'ash', name: st.u.off ? $t('lands.spots.name.the_cold_hearth') : $t('lands.spots.name.the_keepers_fire'), box: [278, 160, 304, 180], look: st.u.off || $t('lands.spots.look.driftwood_in_a_ring_of_stones') });      // (sitting down at it is asked for beside the picture)
    out.push(landWayOut());
    return out;
  } };
// The thatch is roped down, with a stone on every other rope. A pot
// smokes behind the ridge while the keeper still lives here.
function beaconRoof(E, dark) {
  const { R } = E;
  if (!dark) beaconSmoke(E, 301, 91, 24, 0.8, '#f2eee2');
  R(296, 94, 10, 17, '#82503e'); R(297, 94, 6, 16, '#c37d55');
  for (let y = 96; y < 108; y += 4) {
    R(296, y, 10, 1, '#6b4535'); R(300 + y % 3, y + 1, 1, 3, '#9b5536');
  }
  R(294, 91, 14, 4, '#6c4033'); R(295, 91, 12, 2, '#d79462'); R(298, 91, 6, 1, '#3a2a2a');
  // The eaves tell the sea where the roof cuts it off. The hundreds of
  // straws between them can be laid down from one picture.
  for (let row = 0; row < 6; row++) {
    const x = 240 - 2 * row, y = 102 + row * 4, w = 70 + row * 4;
    R(x, y, w, 5, dark ? '#847142' : '#aa6d32'); R(x, y + 3, w, 2, '#744726');
    R(x, y - 1, 1, 1, '#744726'); R(x + w - 2, y - 1, 1, 1, '#744726');
  }
  const straw = k => 2 + Math.round(k * 3);
  landKept(E, 'beacon-thatch|' + dark, 101, 26, put => {
    for (let row = 0; row < 6; row++) {
      const x = 240 - 2 * row, y = 102 + row * 4, w = 70 + row * 4;
      for (let j = 0; j < w; j += 2) {
        const k = wildHash(row, j, 2517), h = straw(k);
        put(x + j, y, 2, h, dark ? '#91804b' : '#ba813e');
        put(x + j, y - 1, 1, h, k < 0.25 ? '#805127' : dark ? '#b4a570' : '#eab666');
      }
    }
  });
  for (let j = 0; j < 90; j += 2) R(230 + j, 122 + straw(wildHash(5, j, 2517)), 1, 2, '#795029');
  R(239, 101, 72, 2, '#563520'); R(239, 101, 72, 1, '#ce9751');
  for (let j = -3; j <= 3; j++) {
    const x = 275 + j * 10;
    for (let r = 0; r < 6; r++) {
      const px = x + Math.round(j * r * 0.55);
      R(px, 103 + r * 4, 2, 4, '#624128'); R(px, 103 + r * 4, 1, 3, '#d3b673');
    }
    if (j % 2 === 0) landRock(R, x, 104, 9, 5, LAND_ROCK, x, sceneSun);
  }
}

function beaconHut(E, dark) {
  const { R, sky } = E, lit = !dark && sky.night > 0.35;
  E.shade(236, 156, 78);
  E.stands(156, { deep: 10 });
  R(236, 123, 78, 33, '#d9c098'); R(sceneSun > 0 ? 304 : 236, 123, 10, 33, '#b69a74');
  E.brick(236, 127, 78, 28, 'rgba(90,54,29,.21)');
  R(236, 152, 78, 4, '#837363'); R(236, 152, 78, 1, '#b3a48a');
  for (const x of [236, 254, 276, 307]) {
    R(x, 126, 5, 30, '#553325'); R(x + 1, 126, 3, 28, '#966232'); R(x + 1, 130, 1, 21, '#c48948');
    R(x, 152, 5, 3, '#463226'); R(x + 2, 153, 1, 1, '#cc9858');
  }
  R(236, 125, 78, 6, 'rgba(72,43,21,.34)'); R(234, 125, 82, 3, '#58321c');
  R(257, 130, 21, 3, '#61361a'); R(259, 130, 17, 1, '#c08b48');
  R(259, 133, 17, 23, '#39231c'); R(261, 134, 13, 22, lit ? '#904124' : '#211c22');
  R(260, 154, 16, 2, '#c4ab80');
  R(285, 132, 17, 13, '#503325'); R(287, 134, 13, 10, lit ? '#ffbf43' : '#28212a');
  R(284, 145, 19, 2, '#58351f'); R(284, 145, 19, 1, '#cd944d');
  if (dark) {
    for (let x = 261; x < 274; x += 4) R(x, 133, 3, 21, '#865430');
    R(261, 136, 13, 2, '#51301e'); R(261, 150, 13, 2, '#51301e');
    R(269, 141, 8, 2, '#282731'); R(271, 140, 1, 6, '#ecce82'); R(273, 140, 1, 6, '#bb8758');
    R(272, 145, 3, 1, '#e6c174'); R(274, 146, 1, 3, '#c59b63');
    for (const x of [286, 294]) {
      R(x, 133, 7, 11, '#645137'); R(x + 1, 133, 1, 11, '#a48854');
      R(x, 135, 7, 1, '#3c2d20'); R(x, 141, 7, 1, '#3c2d20');
    }
  } else {
    R(261, 134, 3, 20, '#7e4a22'); R(264, 143, 1, 2, '#e0b568');
    R(287, 134, 13, 3, lit ? '#ef8426' : '#433027');
    R(293, 133, 1, 12, '#664128'); R(287, 138, 13, 1, '#664128');
    for (const x of [281, 302]) {
      R(x, 133, 4, 11, '#315657'); R(x, 134, 1, 9, '#629084'); R(x, 142, 4, 1, '#1e353b');
    }
    if (lit) {
      R(265, 145, 9, 9, '#c36428'); R(270, 139, 4, 14, '#f5912c');
      E.glow(294, 139, 14); E.glow(270, 146, 14);
    }
  }
  // Driftwood stacked under the eaves, out of the rain.
  for (let j = 0; j < (dark ? 1 : 3); j++) for (let i = 0; i < 4 - j; i++) {
    const x = 240 + j * 2 + i * 4, y = 149 - j * 4;
    R(x, y, 5, 5, '#52311f'); R(x, y, 4, 4, '#966031');
    R(x, y, 3, 3, '#ce9053'); R(x + 1, y + 1, 1, 1, '#855033');
  }
  beaconRoof(E, dark);
  E.stands();
}

function beaconOil(E, f) {
  const { R } = E;
  R(316, 154, 20, 2, 'rgba(0,0,0,.2)');
  E.stands(156);
  R(316, 150, 20, 2, '#55321f'); R(316, 150, 20, 1, '#c1894d');
  for (const x of [317, 333]) {
    R(x, 135, 2, 21, '#583720'); R(x, 137, 1, 17, '#9e6a36');
    R(x, 150, 1, 1, '#d7ac67');
  }
  R(315, 134, 22, 2, '#60351b'); R(315, 134, 22, 1, '#bb8349');
  for (const x of [320, 326, 332]) {
    if (f.oil) {
      E.amphora(x, 150, '#b75426');
      R(x - 2, 143, 5, 2, '#f7cb71'); R(x + 1, 145, 2, 4, '#8a351b');
      R(x - 1, 137, 3, 2, '#773819'); R(x - 1, 137, 3, 1, '#f6c270');
    } else if (!f.dark) {
      R(x - 2, 148, 5, 2, '#754524'); R(x - 1, 148, 3, 1, '#e3b266');
    }
  }
  E.stands();
}

function beaconHearth(E, f) {
  const { R } = E;
  E.stands(178, { deep: 7 });
  landBlob(R, 291, 175, 10, 4, '#664b38');
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, x = Math.round(291 + Math.cos(a) * 9) - 2, y = Math.round(175 + Math.sin(a) * 3) - 1;
    R(x, y, 4, 3, '#62544b'); R(x, y, 3, 2, i % 2 ? '#958a75' : '#b0a38d'); R(x + 1, y, 2, 1, '#ded0b8');
  }
  R(285, 173, 12, 3, '#36241f'); R(287, 172, 7, 1, '#5a4a3a');
  if (f.dark) {
    R(288, 173, 6, 2, '#827d75'); R(286, 174, 4, 1, '#b1aba1');
  } else {
    R(287, 174, 8, 1, '#ec5227'); R(290, 173, 3, 1, '#ffbc3a');
    E.flame(291, 173, f.lit ? 10 : 7); E.fire(291, 168, f.lit ? 26 : 16); E.lamp(291, 170);
  }
  E.stands();
}

// The whitewash is brightest on the face turned to the sun. The two
// bands run right round the tower, even where the salt has eaten into it.
const BEACON_BANDS = [[60, 70], [105, 115]];
function beaconShaft(R, sun) {
  const white = ['#807e7b', '#b2b1aa', '#cecac0', '#ece3cc', '#fff9df'];
  const red = ['#622e27', '#893828', '#aa3f29', '#cf5131', '#ee8250'];
  const half = y => 15 + Math.floor((y - 36) / 14);
  const edges = BEACON_BANDS.flat();
  for (let y = 36; y < 146;) {
    const w = half(y), x = 404 - w, hi = 404 + w;
    const band = BEACON_BANDS.find(([a, b]) => y >= a && y < b), palette = band ? red : white;
    const end = Math.min(146, 36 + (w - 14) * 14, ...edges.filter(v => v > y));
    const side = (u, n, col) => R(sun > 0 ? hi - u - n : x + u, y, n, end - y, col);
    R(x, y, w * 2, end - y, palette[3]);
    side(0, 2, palette[0]); side(2, 4, palette[1]); side(6, 4, palette[2]);
    side(w * 2 - 5, 4, palette[4]); side(w * 2 - 1, 1, palette[2]);
    y = end;
  }
  for (const [a, b] of BEACON_BANDS) {
    const w = half(a);
    R(404 - w, a, w * 2, 1, 'rgba(94,34,15,.38)');
    R(404 - w + 3, b - 2, w * 2 - 6, 1, 'rgba(255,179,91,.44)');
    R(404 - w, b, w * 2, 1, 'rgba(89,43,26,.24)');
  }
  for (let i = 0; i < 64; i++) {
    const y = 40 + Math.floor(wildHash(i, 1, 2510) * 104), w = half(y);
    const x = 404 - w + 2 + Math.floor(wildHash(i, 2, 2510) * (w * 2 - 8));
    R(x, y, 2 + i % 5, 1, i % 3 ? 'rgba(104,74,54,.21)' : 'rgba(255,253,223,.48)');
    if (i % 5 === 0) R(x + 1, y - 2, 2, 2, 'rgba(124,83,52,.19)');
  }
  // The courses show through near the foot, where the spray strikes it.
  for (let i = 0; i < 3; i++) {
    const y = 130 + i * 5, w = half(y);
    R(404 - w, y, w * 2, 1, 'rgba(99,76,61,.28)');
    for (let x = 386 + i % 2 * 5; x < 422; x += 10) R(x, y + 1, 1, 4, 'rgba(110,81,57,.29)');
  }
}

// A lamp passes the slits as Mettius climbs with the oil and again on
// the way down. The flame in the pan has to catch before he turns back.
const BEACON_SLITS = [[415, 117], [398, 92], [410, 75], [401, 47]];
function beaconStairs(E, since) {
  const { R } = E;
  const step = since < 4 ? (since - 1.5) * 2 - 1 : 4 - (since - 4) * 5 / 1.6;
  for (const [i, [x, y]] of BEACON_SLITS.entries()) {
    const k = Math.max(0, 1 - Math.abs(i - step));
    R(x - 3, y, 6, 9, '#a18f76'); R(x - 2, y - 1, 4, 1, '#b2a18a');
    R(x - 2, y + 1, 4, 8, '#302832'); R(x - 1, y, 2, 1, '#302832');
    R(x - 4, y + 9, 8, 1, '#fff6da'); R(x - 3, y + 10, 6, 1, '#91877b');
    if (k > 0) {
      R(x - 2, y + 2, 4, 7, mixHex('#302832', '#fa8d29', k));
      R(x - 1, y + 4, 2, 4, mixHex('#302832', '#ffffa8', k));
      E.glow(x, y + 5, 9 * k);
    }
  }
}

function beaconDoor(R, dark) {
  // The arch stones and the steps down to the paving.
  R(392, 129, 24, 17, '#99836c'); R(394, 126, 20, 4, '#b7a18a');
  R(397, 124, 14, 4, '#d7c5a1'); R(399, 123, 10, 3, '#a89982');
  R(402, 123, 4, 6, '#fff2cb'); R(396, 132, 16, 14, '#594031');
  R(398, 130, 12, 16, '#39291f'); R(400, 129, 8, 1, '#39291f');
  R(399, 131, 10, 15, '#211a1c');
  for (const x of [392, 412]) {
    for (let i = 0; i < 4; i++) R(x, 130 + 4 * i, 4, 3, i % 2 ? '#c9b696' : '#e2d3b2');
    R(x - 1, 131, 6, 1, '#fff2d6');
  }
  if (dark) {
    for (const x of [398, 402, 406]) R(x, 132, 3, 14, '#76553a');
    R(397, 136, 14, 2, '#462c1c'); R(397, 143, 14, 1, '#482f25');
  } else {
    R(397, 134, 2, 12, '#805432'); R(399, 143, 7, 3, '#3c2c28');
    R(398, 145, 11, 1, '#906943');
  }
  R(378, 146, 52, 10, '#625c58');
  for (const x of [379, 389, 399, 409, 419]) {
    R(x, 148, 9, 6, '#94897b'); R(x + 1, 148, 8, 2, '#aa9e8d');
  }
  R(378, 145, 52, 2, '#cebea0'); R(379, 145, 50, 1, '#fff2d0');
  for (let i = 0; i < 4; i++) {
    R(396 - 2 * i, 144 + 3 * i, 16 + 4 * i, 3, '#7c7165');
    R(396 - 2 * i, 144 + 3 * i, 16 + 4 * i, 1, '#e6d8b8');
  }
}

function beaconGallery(R) {
  R(386, 36, 36, 4, '#7d6b55'); R(388, 40, 32, 2, '#b4a28b');
  for (const x of [375, 383, 395, 413, 425, 433]) {
    const foot = x < 404 ? 390 : 418;
    landLimb(R, foot, 45, x, 35, 3, 3, '#533322', 0, 0);
    landLimb(R, foot, 44, x, 34, 1, 1, '#b87940', 0, 0);
  }
  R(372, 32, 64, 5, '#53321f'); R(373, 33, 62, 2, '#a26636'); R(372, 32, 64, 1, '#dda65c');
  for (let x = 375; x < 436; x += 8) {
    R(x, 33, 3, 4, '#744323'); R(x, 33, 3, 1, '#e19c50'); R(x + 1, 35, 1, 1, '#2d211a');
  }
  for (const x of [373, 380, 387, 394, 412, 419, 426, 433]) {
    R(x, 23, 2, 9, '#4d3427'); R(x, 23, 1, 8, '#b77d43');
    R(x, 22, 2, 1, '#dfb26c');
  }
  R(372, 24, 64, 2, '#513624'); R(372, 24, 64, 1, '#cc8e49');
  R(373, 29, 62, 1, '#74472d');
}

// A gull walks the cold rail. Once the hut is shut the far end is taken too.
function beaconGull(R, x, d, T, perch = 23) {
  const hop = Math.max(0, Math.sin(T * 1.4 + x) - 0.8) * 10;
  const y = perch - Math.round(hop);
  const put = (a, b, w, h, c) => R(x + (d > 0 ? a : -a - w), y + b, w, h, c);
  put(-1, -1, 1, 2, '#df8c26'); put(1, -1, 1, 2, '#df8c26');
  put(-3, -4, 6, 4, '#d5d8d8'); put(-2, -1, 4, 1, '#fbf7e5');
  put(-4, -4, 5, 2, '#929ba5'); put(-5, -4, 2, 1, '#373b45');
  put(1, -6, 3, 5, '#fffcf0'); put(2, -5, 1, 1, '#28242a'); put(4, -4, 2, 1, '#f4a52c');
}

// Smoke thins and drifts out over the water.
function beaconSmoke(E, x, y, height, k, col) {
  const { R, T, wx } = E;
  for (let i = 0; i < 9; i++) {
    const u = (T * 0.16 + i / 9) % 1;
    const dx = u * (13 + (wx.gust || 0) * 33) + Math.sin(u * 8 + T * 1.3) * 3;
    const px = x + Math.round(dx), py = y - Math.round(u * height), w = 2 + Math.round(6 * u);
    landFaint(E, k * (1 - u) * 0.46, () => {
      R(px - w, py, w * 2, 2, col); R(px - w + 2, py - 2, w, 2, col);
    });
  }
}

// Cold iron with the spent ends in it, split wood ready for the oil,
// or a fire visible from the offing. Without Mettius the iron rusts.
function beaconPan(E, f, light) {
  const { R, T, sky } = E, hot = light > 0;
  const iron = f.dark ? '#783d2a' : '#35303a', rim = f.dark ? '#bd6630' : '#79808c';
  for (const x of [395, 410]) {
    R(x, 25, 3, 7, '#322937'); R(x, 27, 1, 4, rim); R(x - 1, 31, 5, 1, '#251e27');
  }
  R(393, 20, 22, 5, iron); R(395, 24, 18, 3, iron); R(398, 27, 12, 1, '#241e23');
  R(394, 21, 20, 3, hot ? mixHex('#642a20', '#ffb12e', light) : '#211e29');
  R(397, 24, 14, 2, hot ? '#c14618' : f.dark ? '#a75b31' : '#514850');
  for (let x = 395; x <= 412; x += 4) {
    R(x, 20, 2, 6, iron); R(x, 21, 1, 4, hot ? '#c26727' : rim);
    if (f.dark && x % 3) R(x, 23, 1, 3, '#db8940');
  }
  if (hot) {
    const h = Math.round((sky.night > 0.3 ? 16 : 12) * light);
    beaconSmoke(E, 404, 17, 22, light, '#857268');
    R(395, 18, 18, 2, mixHex('#883a1c', '#ffbd36', light));
    E.flame(404, 19, Math.max(3, h));
    if (light > 0.3) {
      E.flame(398, 19, Math.max(3, h - 4)); E.flame(410, 19, Math.max(3, h - 4));
    }
    if (light > 0.6) {
      E.flame(401, 19, h - 2, '#f48b24'); E.flame(407, 19, h - 1, '#f48b24');
      E.lamp(404, 16);
    }
    E.glow(404, 17, 34 * light);
    landFaint(E, light * 0.75, () => {
      R(381, 24, 46, 1, '#ffb04a'); R(386, 32, 36, 1, '#ffd871');
      R(390, 36, 28, 2, '#e4752e');
    });
  } else {
    if (f.oil) {
      for (const x of [396, 402, 408]) {
        R(x, 15, 4, 5, '#66361f'); R(x, 16, 3, 3, '#be7b39'); R(x + 1, 16, 1, 2, '#ffe49a');
      }
      R(394, 17, 20, 2, '#8f5224'); R(395, 17, 18, 1, '#e9b158');
    } else {
      R(398, 17, 7, 3, '#453630'); R(405, 16, 5, 4, '#30282b');
      R(399, 17, 4, 1, '#9d9b93'); R(406, 17, 2, 1, '#67564b');
      if (sky.night < 0.5) landFaint(E, landBy(sky.night, 0.5), () => {
        beaconGull(R, 424, 1, T); if (f.dark) beaconGull(R, 382, -1, T);
      });
    }
  }
  R(391, 19, 26, 2, iron); R(391, 19, 26, 1, hot ? '#ffde82' : rim);
  R(392, 20, 2, 1, '#c79752'); R(414, 20, 2, 1, '#c79752');
}

function beaconTower(E, f, keeper, since) {
  const { R } = E, light = f.lit ? keeper.light : 0;
  E.bare(() => {
    landBlob(R, 404, 160, 58, 9, '#857e70'); landBlob(R, 404, 158, 57, 9, '#c8baa0');
    for (let q = -48; q <= 48; q += 12) {
      R(404 + q, 153 + Math.abs(q % 5), 1, 10, '#a19683');
      R(405 + q, 154 + Math.abs(q % 5), 1, 8, '#e7d9c4');
    }
    R(350, 159, 108, 1, '#a19580'); R(360, 163, 89, 1, '#b3a48e');
  });
  E.shade(378, 156, 52);
  E.stands(156, { deep: 10 });
  beaconShaft(R, sceneSun);
  beaconStairs(E, keeper && keeper.inside ? since : -1);
  beaconDoor(R, f.dark);
  beaconGallery(R);
  beaconPan(E, f, light);
  E.stands();
}

// As long as ships are still passing the point there is a little square
// sail on the horizon. Even from here its wash shows up in the sun.
function beaconShip(E) {
  const { R, T } = E, x = Math.round(40 + (T * 0.004) % 1 * 380);
  const y = Math.sin(T * 1.8) > 0 ? 98 : 99;
  R(x - 10, y - 1, 20, 2, '#653826'); R(x - 8, y + 1, 16, 1, '#412832');
  R(x - 10, y - 3, 2, 3, '#653826'); R(x + 9, y - 2, 2, 2, '#904524');
  R(x - 7, y, 15, 1, '#c4783a'); R(x - 1, y - 14, 1, 13, '#583728');
  R(x - 7, y - 11, 13, 1, '#613724');
  R(x - 6, y - 10, 11, 7, '#eee2bc'); R(x - 5, y - 9, 3, 7, '#fff7dd');
  R(x + 3, y - 10, 2, 7, '#c5a67d'); R(x - 1, y - 14, 5, 2, '#b34c2c');
  for (let i = 0; i < 3; i++) {
    const u = (T * 0.5 + i / 3) % 1;
    landFaint(E, 1 - u, () => R(x - 10 - Math.round(u * 14), y + 1 + i % 2, 6, 1, '#fff8da'));
  }
}

function beaconReef(E, rough) {
  const { R, T } = E;
  const rock = ['#898e95', '#5b626d', '#353d4a', '#272f3c', '#201f2c'];
  for (const [x, y, w, h] of [[485, 120, 22, 9], [521, 118, 30, 11], [553, 120, 18, 7], [499, 122, 14, 5]]) {
    landRock(R, x, y, w, h, rock, x, sceneSun);
    const u = (T * 0.39 + x * 0.041) % 1, half = w / 2;
    const push = Math.round(Math.sin(u * Math.PI) * (2 + 3 * rough));
    R(x - half - 4 + push, y, w + 6, 1, '#e1f8ff');
    R(x - half + 2 - push, y + 1, w - 2, 1, '#9bc7d8');
    for (let i = 0; i < 6; i++) {
      const v = (u + i * 0.037) % 1;
      const lift = Math.round(Math.sin(v * Math.PI) * (1 - v) * (h + 2 * i + 10 * rough));
      const px = x - half - 3 + Math.round(v * (i + 5));
      R(px, y - lift, 2, 1, '#ffffff');
      R(px - 1, y - Math.floor(lift * 0.4), 3, 1, '#c8ebf0');
    }
  }
}

// The boat is hauled out below the nets. Their floats hang lower in the
// middle, between the posts where the gulls settle.
function beaconBoat(E) {
  const { R } = E;
  E.stands(158);
  for (const x of [498, 532, 566]) {
    R(x, 132, 2, 26, '#654323'); R(x, 132, 1, 25, '#c58747');
    R(x, 133, 2, 2, '#efe2a7');
  }
  for (const a of [500, 534]) for (let i = 0; i < 32; i++) {
    const x = a + i, y = 134 + Math.round(Math.sin(i / 32 * Math.PI) * 3);
    R(x, y, 1, 1, '#735131');
    for (let j = 1; j < 14; j++) {
      if ((i + j) % 6 === 0 || (i + 18 - j) % 6 === 0) R(x, y + j, 1, 1, '#938164');
    }
    if (i % 8 === 2) {
      R(x, y + 13, 3, 3, '#904125'); R(x, y + 13, 2, 1, '#f6ae50');
    }
  }
  E.stands();
  R(486, 176, 60, 3, 'rgba(0,0,0,.2)');
  E.stands(178, { deep: 12 });
  // The chocks under the two ends keep the keel off the sand.
  for (const x of [488, 530]) {
    R(x, 176, 14, 2, '#623d25'); R(x + 1, 175, 12, 2, '#b68248');
    R(x + 3, 173, 7, 3, '#84532a'); R(x + 4, 174, 2, 1, '#efba6b');
  }
  for (let i = 0; i < 4; i++) {
    const x = 488 + i * i, w = 56 - i * i * 2;
    R(x, 166 + i * 3, w, 3, '#573020');
    R(x + 1, 166 + i * 3, w - 2, 2, i === 1 ? '#497a72' : i === 3 ? '#935632' : '#b0723e');
  }
  R(488, 166, 56, 1, '#e5ac62');
  for (const x of [488, 541]) {
    R(x, 161, 3, 7, '#673921'); R(x + 1, 161, 2, 5, '#b57139');
    R(x, 163, 3, 2, '#e4cb87');
  }
  for (const x of [498, 508, 524, 534]) R(x, 168, 1, 3, '#573423');
  R(514, 163, 4, 4, '#5e4426'); R(514, 163, 4, 1, '#d49451');
  E.stands();
}

PLACE_SCENES.land_beacon = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = beaconFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0, rough = Math.min(1, gust + (wx.rain || 0) * 0.6);
  const sand = '#d8c9a0', sandD = '#bca87a', sandL = '#eadcb4', sea = '#3d6d92', seaL = '#6f9cb8';
  // who is where, for whatever takes notice; and what the place remembers while it is looked at: the school just sat down at the fire, the beacon just to be lit
  const { scn, me, nearTo } = landHere(BEACON.name);
  if (scn) { if (scn.usedWas === false && f.used) scn.fireT = T; if (scn.litWas === false && f.lit) scn.litT = T; }
  if (scn) { scn.usedWas = !!f.used; scn.litWas = !!f.lit; }
  const keeper = beaconKeeper(f, T);
  // ---- the sea, out to where it meets the sky; and the rocks in it ----
  for (let y = 96; y < 124; y++) { const k = (y - 96) / 28; R(0, y, 590, 1, mixHex(seaL, sea, Math.min(1, k * 1.5))); }
  R(0, 96, 590, 1, '#a8c4d4'); E.water(0, 97, 590, 27, { far: true }); landGlitter(E, 97, 27);
  for (let i = 0; i < 70 + Math.round(rough * 60); i++) { const y = 98 + (i * 7) % 24, k = (y - 96) / 28, sp = 3 + k * 9, x = (((i * 83 + (T * sp * (i % 2 ? 1 : 0.6))) % 610) + 610) % 610 - 10, on = Math.sin(T * 1.3 + i * 2.1) > -0.2; if (on) R(x, y, 3 + Math.round(k * 7), 1, i % 5 === 0 || rough > 0.5 ? '#e6f0f6' : '#8fb6cc'); }
  if (!f.dark) beaconShip(E);
  beaconReef(E, rough);
  if (night < 0.5 && wx.rain < 0.5) landFaint(E, landBy(night, 0.5), () => { { const up = Math.sin(T * 0.35) > 0.4, c = '#5a5e66'; R(510, 105, 16, 4, c); R(510, 105, 16, 1, '#7a7e86'); R(524, 106, 5, 2, c); R(527, 105, 3, 1, '#3e4248'); if (up) { R(507, 100, 4, 6, c); R(505, 99, 4, 3, c); R(505, 100, 1, 1, '#1c1310'); } else { R(505, 104, 6, 4, c); R(505, 105, 1, 1, '#1c1310'); } } });      // a seal, on the biggest of them, with nothing to do
  // ---- the shore ----
  R(0, 122, 590, 68, sand);
  { const sw = Math.round(Math.sin(T * 0.8) * 2); R(0, 121 + (sw > 0 ? 1 : 0), 590, 2, '#f4f8fa'); R(0, 123 + (sw > 0 ? 1 : 0), 590, 1, '#cfe0ea'); R(0, 124, 590, 5, '#b8a47c'); for (let x = 0; x < 590; x += 9) R(x + ((x * 7) % 5), 122 + ((x * 3) % 3) + (sw > 0 ? 1 : 0), 5, 1, '#ffffff'); }
  for (let i = 0; i < 150; i++) { const gx = (i * 97 + 13) % 588, gy = 132 + Math.round(wildHash(i, 8, 57) * 56); R(gx, gy, 3 + (i % 3) * 2, 1, i % 3 ? sandD : sandL); }
  for (let i = 0; i < 46; i++) { const u = wildHash(i, 1, 2501), v = wildHash(i, 2, 2502), gx = Math.round(u * 584), gy = Math.round(134 + v * 54), c = SE >= 2 ? '#9a9458' : '#7f9a52', lean = Math.round(Math.sin(T * 1.4 + i) * (0.6 + gust * 2)); R(gx, gy - 5, 1, 6, c); R(gx + 2 + lean, gy - 7, 1, 8, shade(c, 1.15)); R(gx - 2 + lean, gy - 4, 1, 5, shade(c, 0.85)); R(gx + 4 + lean, gy - 3, 1, 4, c); }      // marram, bent the way the wind has it
  for (let i = 0; i < 14; i++) { const gx = (i * 151 + 22) % 580, gy = 128 + (i * 41) % 12; R(gx, gy, 2, 1, i % 2 ? '#f4f0e4' : '#e0b8a0'); }                                                                  // shells, along the tide line
  if (night < 0.7) landFaint(E, landBy(night, 0.7), () => { for (let q = 0; q < 3; q++) { const c = (T * 0.05 + q * 0.37) % 1, k = c < 0.2 ? c / 0.2 : c < 0.5 ? 1 : c < 0.7 ? 1 - (c - 0.5) / 0.2 : 0, x = Math.round([150, 322, 446][q] + k * 22 * (q % 2 ? -1 : 1)), y = 131 + q, leg = Math.sin(T * 18 + q) > 0 ? 1 : 0, run = (c < 0.2 || (c >= 0.5 && c < 0.7)) ? leg : 0; R(x - 2, y - 2, 5, 2, '#b8563a'); R(x - 3 - run, y - 1, 1, 1, '#8a3a26'); R(x + 3 + run, y - 1, 1, 1, '#8a3a26'); R(x - 3, y - 3, 1, 1, '#b8563a'); R(x + 3, y - 3, 1, 1, '#b8563a'); } });      // crabs, going sideways about their business where the sand is wet
  R(96, 140, 30, 2, '#9a8a6a'); R(98, 138, 3, 2, '#9a8a6a'); R(120, 141, 8, 1, '#7a6a4a');                                                                                                                  // driftwood
  for (let i = 0; i < 46; i++) { const k = i / 46, px = -6 + k * 250, py = 186 - Math.sin(k * Math.PI) * 4; R(px, py, 6, 2, 'rgba(160,140,100,.5)'); }
  if (E.snow > 0.03) { ctx.globalAlpha = 0.7 * E.snow; R(0, 130, 590, 60, '#eef3f9'); ctx.globalAlpha = 1; }
  E.wet(124);
  beaconBoat(E);
  beaconHut(E, f.dark);
  beaconOil(E, f);
  beaconTower(E, f, keeper, scn && scn.litT !== undefined ? T - scn.litT : -1);
  if (night < 0.5 && wx.rain < 0.3) landFaint(E, landBy(night, 0.5), () => { for (let q = 0; q < 3; q++) { const an = T * 0.35 + q * 2.1, gx = 300 + Math.cos(an) * (150 + q * 40), gy = 60 + Math.sin(an * 1.3) * 22 + q * 8, wg = Math.sin(T * 6 + q) > 0 ? 1 : 0; R(gx, gy, 3, 1, '#f1ead8'); R(gx - 3, gy - wg, 3, 1, '#d8d2c0'); R(gx + 3, gy - wg, 3, 1, '#d8d2c0'); } });      // gulls
  beaconHearth(E, f);
  // ---- whoever is here ----
  const people = [];
  if (keeper && !keeper.inside) { const p = keeper, x = Math.round(p.x), y = Math.round(p.y);      // old Mettius, wherever he has got to (beaconKeeper): his hand bound up, and his lip split, until it is put right
    people.push([y, () => { const skin = '#c9966c';
      E.P(x, y, p.d, Object.assign({ staff: 1, tunic: '#416765', cloak: '#a34228', skin, hair: '#eee3c6', moving: p.moving, walk: p.walk, face: p.up ? 'up' : undefined, on: (P, A, arm) => {      // (looking up at his fire, his face is turned up to it)
        if (p.hurt) { const hx = p.item === 'jar' ? 3 : 2, hy = p.item === 'staff' ? -24 : p.item === 'jar' ? -39 : -18; P(hx, hy, 3, 3, '#f1ead8'); A(hx, hy, 3, 1, '#d8d2c0'); A(2, -30, 1, 1, '#a02d22'); }
        if (p.peer) { P(3, -31, 2, 5, skin); P(1, -34, 4, 1, skin); A(3, -27, 2, 1, shade(skin, 0.76)); }                                           // a hand over his eyes, to look out to sea
        if (p.count) arm(6, -24);                                                                                                                   // counting his jars, a finger to each
        if (p.beckon) arm(5, -33 - (Math.sin(T * 6) > 0 ? 1 : 0)); } }, p.item ? { item: p.item } : {}));                                           // sit down, sit down
      if (p.count) R(320 + Math.floor(T * 1.5) % 3 * 6, 138, 2, 1, '#f5d584'); }]); }
  // His dog: by the hut door until somebody comes, then up and over to him, and at his heel for as long as he is anywhere near; back to the door when he has gone, or to the fire when the school is sat at it.
  if (!f.dark) { const D = scn ? (scn.dog || (scn.dog = { x: 252, y: 161, d: 1, t: T, mv: false })) : { x: 252, y: 161, d: 1, t: T, mv: false }, dt = clamp(T - D.t, 0, 0.1), home = [252, 161]; D.t = T;
    const sat = scn && scn.fireT !== undefined && f.used, tgt = sat ? [300, 184] : me && Math.hypot(me.x - home[0], me.y - home[1]) < 150 && me.x > 4 ? [me.x - me.d * 15, clamp(me.y + 3, 162, 188)] : home, gx = tgt[0] - D.x, gy = tgt[1] - D.y, g = Math.hypot(gx, gy);
    if (scn) { if (g > (D.mv ? 1 : 5)) { const s2 = Math.min(g, 54 * dt); D.x += gx / g * s2; D.y += gy / g * s2; D.mv = true; if (Math.abs(gx) > 0.5) D.d = gx > 0 ? 1 : -1; } else { D.mv = false; if (me && tgt !== home && !sat) D.d = me.x > D.x ? 1 : -1; } }
    const x = Math.round(D.x), y = Math.round(D.y), lying = !D.mv && (tgt === home || sat) && g <= 5;
    people.push([y, () => E.animal('dog', x, y, D.d, { c: '#c9a86a', seed: 5, lie: lying, up: Math.sin(T * 0.4) > 0.3, moving: D.mv, walk: T * 12, wag: !lying, open: true }), { open: true }]); }      // (he is at the lanista's heel, and is in nobody's way)
  // gulls, standing about on the sand by the boat: on to the net poles when anybody walks at them, and down again when he has gone
  people.push([179, () => { if (night > 0.5 || wx.rain > 0.5) return; const V = scn ? (scn.gulls || (scn.gulls = { up: false, t: -99, last: -99 })) : { up: false, t: -99, last: -99 }, by = nearTo(516, 182, 62) || !!f.errand;
    if (scn) { if (by) { V.last = T; if (!V.up) { V.up = true; V.t = T; } } else if (V.up && T - V.last > 4.5) { V.up = false; V.t = T; } }
    const k = clamp((T - V.t) / 1.1, 0, 1), a = V.up ? k : 1 - k;
    [[470, 184, 499, 131], [556, 187, 533, 131], [574, 181, 567, 131], [488, 188, 516, 163]].forEach(([sx, sy, tx, ty], i) => { const fly = a > 0 && a < 1, x = Math.round(sx + (tx - sx) * a + (fly ? Math.sin(a * 6 + i) * 9 : 0)), y = Math.round(sy + (ty - sy) * a - (fly ? Math.sin(a * Math.PI) * 16 : 0)), wg = Math.sin(T * 20 + i) > 0 ? 1 : 0, dd = i % 2 ? 1 : -1;
      if (fly) { R(x, y, 4, 2, '#f1ead8'); R(x - 4, y - wg, 4, 1, '#d8d2c0'); R(x + 4, y - wg, 4, 1, '#d8d2c0'); } else { R(x - 2, y - 4, 5, 3, '#f1ead8'); R(x + dd * 2 - (dd < 0 ? 2 : 0), y - 6, 3, 3, '#f1ead8'); R(x + dd * 5 - (dd < 0 ? 1 : 0), y - 5, 2, 1, '#e8b545'); R(x - dd * 3, y - 3, 2, 1, '#8f97a0'); R(x, y - 1, 1, 1, '#e8b545'); } }); }, { open: true }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([180, () => { E.at(176, () => { R(520, 150, 44, 26, '#8a7a5a'); for (let q = 0; q < 22; q++) { R(520 + q, 150 + 22 - q, 1, q + 4, '#a8976e'); R(563 - q, 150 + 22 - q, 1, q + 4, '#75684c'); } R(538, 160, 8, 16, '#2a2420'); }, { deep: 16 }); E.P(508, 180, -1, { tunic: '#4a4a4a', skin: TOWN_SKINS[2], hair: '#1e1612', item: 'sword' }); E.P(572, 182, -1, { tunic: '#5a3a2a', skin: TOWN_SKINS[0], hair: '#3a2a1c', item: 'staff' }); }]);      // the men who have to be fought, and their tent, at the end of the point
    else people.push([180, () => { E.P(536, 180, -1, townsman(5)); E.crate(548, 180, 12, 9); }]);
  }
  const seat = BEACON_SEATS;
  people.push(...landParty(E, { from: 0, mule: [60, 180], lanista: [214, 184],
    at: [[190, 180], [168, 187], [146, 181], [124, 188], [102, 182], [204, 190], [80, 188], [226, 176]], rest: f.used ? seat : null, sit: true }));
  E.byDepth(people);
  landShown(E, BEACON.name, f);
} };

// =====================================================================================================
// A WRECK ON THE STRAND
// On the Salt Shore, down the beach from the beacon, whose tower can be seen on the far point (lit, or not): a grain
// ship driven in by a winter gale, on her side in the sand, her ribs grey and her mast down. Until the story of the
// cold beacon is settled the wreckers are camped in her, with the keeper's oil stacked inside under a sail: their
// captain before her, two at a fire, one on the bow keeping watch. What is done about them here is seen. Beaten, they
// run off down the beach; and beaten or bought, the school carries the jars to its mule. Paid to look away, they stay
// three nights; after that there is a second hulk in the surf, with her grain still in her, and nobody on the sand.
// When the wreckers are gone an old man works the tide line with a sack, and the gulls have the ribs.
// =====================================================================================================
const WRECK = { name: $t('lands.WRECK.name.a_wreck_on_the_strand') };
const WRECK_JARS = [[330, 164, 1], [346, 168, 1], [362, 164, -1], [378, 168, -1], [318, 170, 1], [392, 164, -1], [352, 174, 1], [372, 174, -1]];      // (where each man stands to take up a jar)
const WRECK_MULE = [[84, 178, -1], [96, 184, -1], [72, 186, 1], [108, 178, -1], [60, 172, 1], [118, 186, -1], [88, 190, -1], [50, 184, 1]];          // (and where he puts it on the mule)
const WRECK_PICK = [[300, 163, 1], [334, 165, 1], [368, 163, -1], [402, 165, -1], [436, 163, -1], [272, 167, 1], [456, 166, -1], [350, 172, 1]];      // (and where each turns over what the sea left)
function wreckFacts() {
  const { t, end, sites } = landStory(WRECK.name, 'beacon'), dark = end === 'dark', late = dark && G.day >= t.done + 3;
  return { t, end, dark, lit: end === 'lit', late, crew: (!t.done && (t.step <= 1 || !!t.bought)) || (dark && !late), jars: (!t.done && t.step <= 1) || (dark && !late),
    used: landUsed(WRECK.name), ...landFolk(sites) };
}
LAND_SCENES[WRECK.name] = { key: 'land_wreck', facts: wreckFacts,
  // the dry sand before her: the wreckers' fire and their boat, and whoever stands on it, are gone round
  walk: { top: 148, foot: 188, start: [198, 184],
    // (the oil won or bought: to the jars, and then to the mule with one each. Picking her over: along her side for a while.)
    rest(f) { const sc = landOn(); if (!sc) return null; const now = sceneClock();
      if (sc.jarsT !== undefined) { const u = now - sc.jarsT; if (u < 4.5) return WRECK_JARS; if (u < 10) return WRECK_MULE; }
      return sc.pickT !== undefined && (sc.pickEnd === undefined || now < sc.pickEnd) ? WRECK_PICK : null; } },
  spots(f) {
    const out = [];
    if (f.tale && f.crew) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_their_captain'), box: [320, 132, 346, 176], at: [312, 180], mark: [333, 128], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [506, 132, 580, 186] : [402, 140, 430, 166], at: f.errand.kind === 'errand_fight' ? [490, 186] : [416, 172], mark: f.errand.kind === 'errand_fight' ? [520, 134] : [416, 134], go: () => landMeet(f.errand) });
    if (f.crew && !f.tale) out.push({ id: 'captain', name: $t('lands.spots.name.the_wreckers_captain'), box: [320, 132, 346, 176], look: f.dark ? $t('lands.spots.look.he_nods_to_you_as_to_a_man_he') : f.t.bought ? $t('lands.spots.look.he_is_still_laughing_he_has_your') : $t('lands.spots.look.a_cutlass_a_good_coat_that_was') });
    if (f.crew) out.push({ id: 'crew', name: $t('lands.spots.name.the_wreckers'), box: [262, 150, 312, 190], look: $t('lands.spots.look.boat_hooks_and_long_knives_and_a') });
    if (!f.crew && !f.late) out.push({ id: 'comber', name: $t('lands.spots.name.the_old_man_with_the_sack'), box: [70, 124, 230, 158], look: $t('lands.spots.look.he_works_this_beach_after_every') });
    out.push({ id: 'jars', name: f.jars ? $t('lands.spots.name.what_is_under_the_sail') : $t('lands.spots.name.the_hold'), box: [334, 132, 394, 158], look: f.jars ? (f.t.step > 0 || f.dark ? $t('lands.spots.look.the_keepers_oil_jar_on_jar_under') : $t('lands.spots.look.something_stacked_inside_her')) : $t('lands.spots.look.sand_weed_and_the_rings_where') });
    out.push({ id: 'hull', name: $t('lands.spots.name.the_wreck'), box: [252, 96, 480, 132], look: $t('lands.spots.look.a_grain_ship_driven_in_by_a') });
    if (f.late) out.push({ id: 'second', name: $t('lands.spots.name.the_second_hulk'), box: [484, 104, 584, 140], look: $t('lands.spots.look.she_came_in_on_a_night_with_no') });
    out.push({ id: 'point', name: $t('lands.spots.name.the_beacon_on_the_point'), box: [52, 80, 92, 122], look: f.lit ? $t('lands.spots.look.a_white_tower_on_the_far') : f.dark ? $t('lands.spots.look.a_white_tower_on_the_far_2') : $t('lands.spots.look.a_white_tower_on_the_far_3') });
    out.push(landWayOut());
    return out;
  } };
// A line of rope between two spars, hanging slack by the weight of the middle of it.
function wreckRope(R, x, y, tx, ty, slack, col) {
  const n = Math.max(Math.abs(tx - x), Math.abs(ty - y) + slack * 4);
  let a = x, b = y;
  for (let i = 1; i <= n; i++) {
    const u = i / n, xx = Math.round(x + (tx - x) * u), yy = Math.round(y + (ty - y) * u + 4 * slack * u * (1 - u));
    if (yy === b) continue;
    R(a, b, Math.max(1, xx - a), 1, col);
    a = xx; b = yy;
  }
  R(a, b, tx - a + 1, 1, col);
}

// The two bands and the roof under them are the ones seen up close at the beacon.
function wreckPoint(E, f) {
  const { R, T } = E;
  for (let y = 0; y < 15; y++) {
    const x = 48 - Math.round(3.1 * y), w = 38 + 6 * y;
    R(x, 105 + y, w, 1, y < 4 ? '#7c8658' : '#716963');
    R(x, 105 + y, Math.round(w * 0.6), 1, y < 4 ? '#a4a76d' : '#a3967a');
  }
  for (let i = 0; i < 12; i++) {
    const x = 6 + i * 10, y = 116 - Math.round(Math.sin(i * 0.29) * 7) + (i * 7) % 3;
    const w = 6 + (i * 7) % 9;
    R(x, y, w, 120 - y, '#766f63'); R(x, y, Math.round(w * 0.58), 119 - y, '#a79a7a');
    R(x - 2, y + 2, 4, 2, '#c3b396'); R(x - 2, y, w, 1, '#8f925f');
    const wave = Math.round(Math.sin(T * 1.7 + i));
    R(x + wave * 2, 118 + (i % 2), 11, 1, '#e5f4ec');
    R(x + 4, 120 + wave, 7, 1, '#a7c7cc');
  }
  R(65, 103, 13, 3, '#958c7d'); R(67, 94, 9, 10, '#c8c3af');
  R(68, 83, 7, 20, '#ede5ce'); R(73, 83, 2, 20, '#b1a89e');
  for (const y of [88, 97]) {
    R(68, y, 7, 2, '#ae4c32'); R(73, y, 2, 2, '#893d32'); R(70, y + 3, 1, 2, '#695651');
  }
  R(70, 101, 2, 3, '#55453f'); R(66, 82, 11, 2, '#77513a'); R(65, 81, 13, 1, '#b5844d');
  R(68, 80, 7, 1, '#443832'); R(53, 101, 11, 5, '#c3a988');
  R(55, 103, 2, 3, '#664938'); R(52, 99, 13, 2, '#885332'); R(54, 97, 9, 2, '#c28f4c');
  if (f.lit) {
    beaconSmoke(E, 72, 77, 19, 0.84, '#787578');
    E.flame(71, 80, 5); E.fire(71, 78, 10); E.lamp(71, 78);
  } else if (f.dark) {
    for (let i = 0; i < 2; i++) {
      const x = 70 + Math.round(15 * Math.sin(T * 0.9 + 3 * i)), y = 69 + i * 6 + Math.round(3 * Math.sin(T + i));
      const flap = Math.round(Math.cos(T * 6 + i));
      R(x, y, 2, 1, '#655b56'); R(x - 2, y + flap, 2, 1, '#fff3dd'); R(x + 2, y + flap, 2, 1, '#fff3dd');
    }
  }
}

// The long waves lift along the beach and draw back, leaving smaller threads on the wet sand.
function wreckSurf(E, rough) {
  const { R, T } = E;
  for (let y = 96; y <= 125; y++) {
    const u = (y - 96) / 29;
    R(0, y, 590, 1, u < 0.45 ? mixHex('#86b0c4', '#38668a', u / 0.45) : mixHex('#38668a', '#609e9a', (u - 0.45) / 0.55));
  }
  R(0, 96, 590, 1, '#b6d2d7'); E.water(0, 97, 590, 29, { far: true }); landGlitter(E, 97, 29);
  for (let i = 0; i < 112; i++) {
    const y = 98 + (i * 7) % 25, x = (i * 83 + T * (3 + i % 7)) % 610 - 12;
    if (Math.sin(T * 1.3 + i * 2.1) > -0.15 - rough * 0.6) R(x, y, 3 + (i % 10), 1, i % 5 === 0 || rough > 0.5 ? '#cde6eb' : '#81adbf');
  }
  R(0, 126, 590, 64, '#d8c9a0');
  R(0, 126, 590, 7, '#ae9b78'); R(0, 133, 590, 2, '#c7b88f');
  for (let i = 0; i < 59; i++) {
    const x = i * 10, swell = Math.sin(T * 1.35 + i * 0.22), wave = Math.sin(i * 0.63 - T * 0.85);
    const y = 125 + Math.round(swell * (1.5 + rough) + wave);
    R(x, 120, 10, y - 120, '#609e9a'); R(x, y - 2, 10, 2, '#91b9b0');
    R(x, y, 10, 2, '#cce0d4'); R(x + 1, y, 6 + i % 4, 1, '#fff9e8');
    R(x + i % 5, y + 2, 5, 1, '#dbcba8');
    if (wave > 0) R(x, y + 3, Math.round(wave * 8) + 1, 1, '#f7e7cd');
    if (swell < 0) {
      const crest = 118 + Math.round(wave * 2);
      R(x, crest, 10, 2, '#4e8491'); R(x, crest, 8, 1, '#e2efea'); R(x + 3, crest - 1, 5, 1, '#98c3c3');
    }
  }
}

// Three nights without a signal brought her in. The stern is low in the wash, but the grain
// is still tied down under the broken yard. Paint her over the beach, then the wash over her.
function wreckSecond(E) {
  const { R, T, wx } = E;
  const tar = '#48363a', gold = '#d8a661';
  landBlob(R, 535, 132, 44, 4, 'rgba(50,38,28,.35)');
  wreckRope(R, 494, 116, 525, 79, 4, '#655555'); wreckRope(R, 525, 79, 577, 110, 5, '#655555');
  landLimb(R, 536, 120, 525, 79, 4, 3, '#815238', tar, gold);
  for (let i = 0; i < 39; i++) {
    const x = 509 + i, y = 96 - Math.round(i * 0.29);
    const k = Math.sin(i * 0.3 + T * 2.5) * (1 + (wx.gust || 0) * 2);
    const h = 5 + [5, 9, 3, 0, 1, 11, 9, 4][Math.floor(i / 5)] + Math.round(k);
    R(x, y, 1, h, i % 5 === 0 ? '#b79a7a' : '#e6d9b5'); R(x, y + h - 2, 1, 1, '#ab5338');
  }
  landLimb(R, 505, 97, 551, 84, 3, 2, '#633e32', tar, gold);
  R(524, 85, 5, 3, gold); R(524, 86, 5, 1, tar);
  R(496, 114, 80, 9, tar); R(558, 111, 13, 4, '#87492e');
  for (const [x, y] of [[510, 117], [519, 117], [528, 116], [545, 115], [554, 114]]) {
    E.sack(x, y, '#d9b368'); R(x - 3, y - 4, 7, 1, '#a16c39'); R(x - 2, y - 7, 1, 6, '#f0d298');
  }
  for (let i = 0; i < 23; i++) {
    const x = 490 + 4 * i, y = 118 - Math.round((i - 9) ** 2 * 0.055);
    const h = Math.min(14, 2 + i * 3, (23 - i) * 3);
    R(x, y, 4, h, tar); R(x, y, 4, 1, gold); R(x, y + 2, 4, 2, '#b55732');
    if (h > 6) R(x, y + 5, 4, h - 6, '#875236');
    if (h >= 10) R(x, y + 8, 4, 1, '#603a2c');
    if (i % 2) R(x, y + 2, 1, 1, '#ffe0a1');
  }
  R(578, 101, 4, 9, tar); R(576, 100, 6, 3, '#9d5033'); R(575, 99, 6, 2, gold);
  for (let i = 0; i < 11; i++) {
    const y = 131 + Math.round(Math.sin(T * 1.8 + i * 0.8) * 2 - Math.abs(i - 4) * 0.8), x = 486 + i * 9;
    R(x, y + 1, 10, 1 + (i % 2), '#86aaa4');
    R(x, y, 10, 2, '#98b9b5'); R(x + 2, y, 7, 1, '#f5f3df'); R(x - 2, y + 3, 6, 1, '#efe4c6');
  }
}

// Her back has settled into the beach. The floor of the hold, each broken frame
// and the places the gulls settle are measured up from the same keel.
const wreckKeel = x => 157 - Math.round((x - 250) * 0.027);
function wreckRib(i) {
  const x = 262 + 15 * i, foot = wreckKeel(x);
  return { x, foot, tip: x + [-9, -5, -6, -4, -2, 2, -3, 1, 3, 7, 4, 7, 6, 8][i],
    top: foot - [27, 25, 34, 19, 35, 27, 48, 34, 22, 41, 35, 25, 36, 40][i] };
}

function wreckHold(E) {
  const { R } = E;
  const tar = '#403337';
  // The half still in the water. Planks lie across the far side at either end.
  for (let i = 0; i < 13; i++) {
    const x = 260 + i * 15, y = 143 - Math.round(i / 2), h = 16 + (i * 13) % 23;
    const lean = Math.round((i - 6) * 1.3);
    for (let j = 0; j < h;) {
      const a = Math.round(lean * j / h), y0 = j++;
      while (j < h && Math.round(lean * j / h) === a) j++;
      R(x + a - 2, y - j, 4, j - y0, tar); R(x + a - 1, y - j, 2, j - y0, '#705748');
      R(x + a - 2, y - j, 1, j - y0, '#ae9871');
    }
    R(x + lean - 2, y - h, 4, 2, '#4e4040'); R(x + lean - 2, y - h - 1, 2, 1, '#b19d81');
    if (i < 3 || i >= 10) {
      R(x - 4, y - 19, 20, 6, '#554038'); R(x - 4, y - 20, 20, 1, '#a57d59');
      R(x - 4, y - 12, 21, 6, '#715141'); R(x, y - 11, 2, 2, tar);
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = 254 + i * 13, y = 132 - Math.round((i - 6) ** 2 * 0.17);
    R(x, y, 13, 156 - y, tar); R(x, y, 13, 2, '#917051'); R(x, y + 2, 13, 2, '#5b4135');
    R(x + 2, y, 2, 2, '#513734'); R(x, y + 6, 13, 4, '#513c35');
  }
  // The last boards she has lie low in the sand. A long break under the
  // mast leaves the rings of the jars in view.
  for (let i = 0; i < 3; i++) {
    for (const [x, w] of [[254 + 3 * i, 73 - 10 * i], [399 + 11 * i, 56 - 8 * i]]) {
      const y = wreckKeel(x) - 7 - 6 * i;
      R(x, y, w, 6, tar); R(x, y, w - 3, 5, i === 1 ? '#94674b' : '#817061');
      R(x - 2, y, w - 1, 1, '#ba9e78'); R(x + 4, y + 3, w - 12, 1, '#655145');
      R(x + 12, y + 1, 2, 2, tar); R(x + w - 9, y + 1, 2, 2, tar);
      R(x + w - 5, y + 3, 7, 1, '#a89070');
    }
  }
  R(325, 149, 78, 8, '#9e835e'); R(318, 152, 90, 5, '#c5a97b');
  for (let i = 0; i < 17; i++) {
    const x = 324 + (i * 31) % 76;
    R(x, 150 + i % 6, 2 + i % 3, 1, i % 2 ? '#726142' : '#e2c293');
  }
}

function wreckFrame(E, i) {
  const { R, T } = E, { x, foot, tip, top } = wreckRib(i);
  E.stands(foot);
  // A knee where the rib turns up, a rusted fastening and the split end above.
  const knee = foot - 9;
  R(x, knee, 3, 9, '#493839'); R(x, knee, 1, 9, '#9c8367');
  for (let y = top; y < knee; y += 3) {
    const u = (knee - y) / (knee - top), a = x + Math.round((tip - x) * u * (2 - u));
    const h = Math.min(3, knee - y);
    R(a - 1, y, 6, h, '#47383a'); R(a, y, 4, h, '#938777');
    R(a, y, 1, h, '#d2c29d'); R(a + 3, y, 1, h, '#665851');
  }
  R(tip - 1, top - 1, 6, 2, '#bbaa8d'); R(tip, top - 1, 4, 1, '#deca9f');
  R(tip + 1, top + 3, 2, 2, '#563628'); R(tip + 1, top + 5, 1, 1, '#cf8840');
  if (i % 4 !== 2) {
    R(tip - 1, top - 3, 2, 3, '#99866a'); R(tip + 3, top - 2, 1, 3, '#6b554d');
  }
  if (i % 3 === 1) {
    const sw = Math.round(Math.sin(T * 1.2 + i)), h = 6 + i % 5;
    R(tip - 3, top + 6, 8, 2, '#4d5537'); R(tip - 3, top + 7, 2, h, '#3c4936');
    R(tip - 3 + sw, top + 6 + h, 2, 4, '#70804c'); R(tip, top + 6, 1, 4, '#848553');
  }
}

// The watchman stands on the last few feet of deck. The scroll on the stem
// and a painted eye survive on the side that faced the sea.
function wreckBow(E) {
  const { R } = E;
  const tar = '#3e3031', rim = '#d29853', red = '#9c422b';
  E.stands(154, { deep: 6 });
  for (let y = 100; y < 154; y += 2) {
    const u = (y - 100) / 54;
    const l = 446 - Math.round(15 * Math.max(0, 1 - u * 1.25)), r = 481 - Math.round(19 * u * u);
    const band = y >= 104 && y < 120;
    R(l, y, r - l, 2, band ? red : y % 12 < 6 ? '#835537' : '#996644');
    if (band) {
      if (y === 104 || y === 118) R(l, y + 1, r - l, 1, rim);
    } else if (y % 6 === 0) {
      R(l, y, r - l, 1, tar); R(l, y + 1, r - l, 1, '#b58357');
    }
    R(r - 6, y, 6, 2, '#633829'); R(r - 4, y, 2, 2, rim); R(r - 1, y, 1, 2, tar);
  }
  R(428, 100, 52, 4, tar); R(427, 100, 53, 1, '#d4a162'); R(432, 102, 44, 1, '#8c5636');
  R(445, 113, 13, 1, '#e6ae64'); R(450, 111, 9, 2, '#ebb05b');
  R(454, 109, 16, 7, tar); R(457, 108, 10, 9, tar); R(455, 111, 14, 4, '#f1d8ac');
  R(458, 110, 9, 6, '#f1d8ac'); R(461, 110, 5, 6, '#252532'); R(462, 110, 2, 2, '#fff0c4');
  R(453, 107, 15, 1, '#eea54e');
  for (let i = 0; i < 4; i++) {
    const x = 442 + i * 7;
    R(x, 122, 4, 4, tar); R(x + 1, 123, 2, 1, '#ad815a');
    R(x + 2, 132, 1, 2, '#432f2d'); R(x + 3, 133, 1, 1, rim);
  }
  R(476, 87, 6, 14, tar); R(477, 85, 4, 18, red); R(480, 87, 1, 16, rim);
  R(471, 81, 10, 10, tar); R(473, 80, 6, 12, tar); R(472, 82, 8, 8, rim);
  R(474, 84, 5, 5, red); R(476, 84, 3, 3, tar); R(476, 85, 1, 2, '#ffe6a5');
  R(474, 96, 9, 2, rim);
  // The last post of the split stem leans away from the planking.
  R(478, 113, 3, 41, tar); R(478, 114, 1, 38, '#9a7552');
  R(472, 130, 8, 3, '#63432e'); R(468, 138, 12, 2, '#97704b');
  R(467, 145, 13, 2, tar); R(464, 150, 16, 3, '#726044');
}

// The sail is held down with two ropes. Its lower edge has ridden up over the oil.
function wreckOil(E, here) {
  const { R } = E;
  if (!here) {
    for (const x of [339, 351, 364, 379, 391]) {
      R(x - 4, 150, 8, 3, '#79553d'); R(x - 3, 150, 6, 2, '#b79468'); R(x + 3, 151, 2, 1, '#674937');
    }
    R(381, 148, 9, 1, '#596036'); R(377, 147, 6, 2, '#727445'); R(385, 145, 1, 4, '#93915a');
    return;
  }
  for (const x of [347, 356, 365, 374, 383]) E.amphora(x, 144, '#b55c31');
  R(341, 136, 49, 10, '#9c886c'); R(347, 132, 35, 9, '#ded0ac'); R(351, 130, 25, 4, '#f4e4bc');
  for (let i = 0; i < 7; i++) {
    const x = 339 + i * 8, y = 134 + Math.abs(3 - i) * 2;
    R(x, y, 8, 9, '#685147'); R(x, y, 7, 7, '#d9c7a2');
    R(x, y, 5, 1, '#fff1d1'); R(x + 2, y + 2, 1, 5, '#b39f7b');
    R(x, y + 5, 7, 1, '#a13c2b');
  }
  for (const x of [348, 379]) { R(x, 133, 2, 12, '#755137'); R(x, 134, 1, 9, '#be9156'); }
  for (const x of [339, 348, 357, 366, 375, 384, 393]) {
    const y = x % 2 ? 155 : 154;
    E.amphora(x, y, '#c86c38'); R(x - 2, y - 12, 5, 2, '#ffbf65'); R(x - 1, y - 13, 3, 1, '#81342a');
    R(x - 2, y - 6, 5, 2, '#803b2d'); R(x - 1, y - 6, 1, 1, '#ffdb93');
  }
}

function wreckKeelson(E) {
  const { R } = E;
  E.stands(159, { deep: 11 });
  R(246, 155, 228, 4, '#41312b'); R(249, 155, 224, 1, '#917252');
  for (let i = 0; i < 14; i++) {
    const x = 250 + 16 * i, y = wreckKeel(x) - 2;
    R(x, y, 16, 157 - y, '#624734'); R(x, y, 16, 1, '#ae875b');
    R(x + 2, y + 1, 2, 2, '#412d26'); R(x + 7, 156, 8, 1, '#46372e');
    if (i % 3 !== 1) R(x + 5, 158, 12, 1, '#c9ad7e');
  }
  // The stern broke across the grain. A few ends stick up on the beach.
  for (const [x, h, lean] of [[246, 23, 12], [252, 16, 6], [258, 29, 7], [269, 8, 3]]) {
    R(x, 148, 4, 9, '#664e3c'); R(x, 149, 1, 7, '#ad946d');
    landLimb(R, x + 2, 148, x + 2 - lean, 156 - h, 4, 2, '#927559', '#463438', '#bea782');
  }
  R(242, 139, 19, 4, '#48302b'); R(240, 139, 12, 1, '#af8f6a'); R(244, 141, 15, 1, '#905637');
  E.stands();
}

// What is left of the sail is still bent to its yard. The hem lifts in
// the wind, each strip as far as the weight of cloth beside it will let it.
function wreckSail(E) {
  const { R, T, wx } = E;
  const gust = wx.gust || 0, wind = T * (1.9 + gust);
  const rope = '#624739', seam = '#a49278';
  wreckRope(R, 239, 137, 300, 70, 14, rope);
  wreckRope(R, 300, 70, 430, 101, 23, rope);
  wreckRope(R, 300, 70, 444, 100, 13, '#82654e');
  wreckRope(R, 246, 103, 300, 70, 4, rope);
  for (let i = 0; i < 40; i++) {
    const x = 251 + i * 2, y = 102 - Math.round(i * 0.62);
    const fold = Math.sin(i * 0.69 + wind * 0.35), billow = Math.sin(i * 0.26 - wind);
    const length = [17, 11, 19, 22, 25, 26, 20, 13, 7, 2, 5, 15, 13, 5, 6, 3, 7, 4, 9, 7][i >> 1];
    const h = Math.max(2, length + (i % 2) * 2 + Math.round(billow * (1.4 + gust * 2)));
    const c = i % 6 === 2 ? seam : fold > 0.4 ? '#e9d8b0' : fold < -0.35 ? '#bcaa89' : '#d4c29e';
    R(x, y, 2, h, c);
    R(x, y + h - 1, 2, 1, seam);
    if (h > 6) R(x, y + 3, 2, 2, '#a94d31');
    if (h > 13) R(x, y + 8, 2, 1, '#b76440');
    if (i % 4 === 0) R(x + 1, y + h, 1, 2 + i % 3, '#a68e6e');
  }
  // The spar and the mast cross under the lashings.
  landLimb(R, 245, 103, 344, 73, 4, 3, '#7e5439', '#4c3328', '#c29c6a');
  for (let i = 0; i < 10; i++) {
    const y = 100 - Math.round(i * 2.7);
    R(251 + i * 9, y - 2, 2, 5, '#67402c'); R(252 + i * 9, y - 2, 1, 5, '#e0bd75');
  }
  E.stands(154);
  landLimb(R, 372, 152, 300, 70, 5, 3, '#915b34', '#543426', '#c2965f');
  landLimb(R, 367, 148, 298, 71, 2, 1, '#48322c');
  for (const [x, y] of [[303, 73], [311, 82], [313, 84], [349, 125], [364, 142]]) {
    R(x - 4, y, 6, 3, '#583828'); R(x - 2, y - 2, 6, 3, '#583828');
    R(x - 4, y, 4, 1, '#d4ae6d'); R(x, y - 2, 4, 1, '#d4ae6d');
  }
  R(296, 68, 8, 3, '#664438'); R(296, 68, 8, 1, '#d0a572');
  E.stands();
}

function wreckCormorant(R, T) {
  const open = clamp(Math.sin(T * 0.4) * 2, 0, 1), black = '#282733';
  R(298, 65, 1, 3, '#be7332'); R(301, 65, 1, 3, '#be7332');
  R(294, 65, 5, 2, black); R(296, 62, 7, 4, black); R(298, 60, 6, 4, black);
  R(299, 63, 3, 2, '#494756'); R(302, 56, 2, 7, black); R(303, 54, 4, 3, black);
  R(305, 55, 1, 1, '#e3bc5d'); R(306, 56, 4, 1, '#cf8d3c'); R(309, 57, 1, 1, '#774036');
  for (let i = 0; i < 6; i++) {
    const w = Math.round(i * open * 1.8), y = 61 + Math.round(i * (1 - open) - Math.sin(i * 0.51) * open * 3);
    const h = i < 3 ? 4 : 3;
    R(296 - w, y, 3, h, black); R(301 + w, y, 3, h, black);
    R(296 - w, y + h, 1, 2, '#3c3a43'); R(303 + w, y + h, 1, 2, '#3c3a43');
  }
}

function wreckBoat(E, crew) {
  const { R } = E;
  landBlob(R, 528, 179, 38, 3, 'rgba(53,38,28,.26)');
  E.stands(180, { deep: 12 });
  R(496, 167, 64, 3, '#653b28'); R(497, 167, 62, 1, '#ac7146'); R(498, 169, 60, 3, '#38282b');
  for (const x of [505, 520, 535, 550]) { R(x, 167, 4, 5, '#996140'); R(x, 167, 1, 4, '#d6a66a'); }
  R(492, 163, 5, 11, '#683c28'); R(490, 162, 7, 3, '#865336'); R(493, 164, 2, 8, '#ba7842');
  R(559, 164, 5, 10, '#78432b'); R(559, 163, 7, 2, '#ad7347');
  if (crew) {
    for (const x of [540, 548]) {
      const y = x === 540 ? 149 : 152;
      R(x, y, 2, 171 - y, '#75422b'); R(x, y + 2, 1, 168 - y, '#b5854c');
      R(x, y - 4, 2, 7, '#45424b'); R(x - 3, y, 4, 2, '#45424b'); R(x - 3, y - 2, 1, 2, '#6e7274');
      R(x, y - 3, 1, 4, '#d0cfb9');
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = 496 + i * i, w = 64 - i * i * 2;
    R(x, 171 + i * 2, w, 2, '#563126');
    R(x + 1, 171 + i * 2, w - 2, 1, ['#dcac69', '#ad402a', '#b06a3c', '#a45d32', '#845033'][i]);
  }
  R(496, 176, 64, 1, '#50352b'); R(501, 176, 53, 1, '#cc9658');
  R(511, 168, 21, 2, '#dec587'); R(529, 167, 8, 4, '#ae793f'); R(530, 168, 6, 1, '#edc979');
  E.stands();
}

PLACE_SCENES.land_wreck = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = wreckFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0, rough = Math.min(1, gust + (wx.rain || 0) * 0.6);
  const sandD = '#bca87a', sandL = '#eadcb4';
  // who is where; and what the place remembers while it is looked at: the wreckers just gone (ranT), the oil just to be loaded (jarsT), the wreck just to be picked over (pickT)
  const { scn, me, nearTo } = landHere(WRECK.name);
  const open = (() => { const m = typeof document !== 'undefined' && document.getElementById('modal'); return !m || m.hidden; })();      // (nothing is begun while a notice is over the picture)
  if (scn) {
    if (scn.crewWas === true && !f.crew && !f.t.bought) scn.ranDue = true;
    if (scn.stepWas === 1 && f.t.step === 2) scn.jarsDue = true;
    if (scn.usedWas === false && f.used) { scn.pickT = T; scn.pickEnd = undefined; }
    if (open && scn.ranDue) { scn.ranDue = false; scn.ranT = T; }
    if (open && scn.jarsDue) { scn.jarsDue = false; scn.jarsT = T; }
    if (scn.pickT !== undefined && scn.pickEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.pickT > 9) scn.pickEnd = T + 6; } }
  if (scn) { scn.crewWas = !!f.crew; scn.stepWas = f.t.step; scn.usedWas = !!f.used; }
  const ranU = scn && scn.ranT !== undefined ? T - scn.ranT : (scn && scn.ranDue ? 0 : 99), jarsU = scn && scn.jarsT !== undefined ? T - scn.jarsT : (scn && scn.jarsDue ? 0 : 99), carrying = jarsU < 10;
  const jarsHere = f.jars || (jarsU < 4.5), loaded = scn && scn.jarsT !== undefined && jarsU >= 10, picking = scn && scn.pickT !== undefined && (scn.pickEnd === undefined || T < scn.pickEnd);
  // ---- the sea, the far point with the beacon on it, and (if no light was shown there) what came of it ----
  wreckSurf(E, rough); wreckPoint(E, f);
  // ---- the strand ----
  for (let i = 0; i < 150; i++) { const gx = (i * 97 + 13) % 588, gy = 136 + Math.round(wildHash(i, 8, 53) * 52); R(gx, gy, 3 + (i % 3) * 2, 1, i % 3 ? sandD : sandL); }
  for (let i = 0; i < 26; i++) { const u = wildHash(i, 1, 2601), v = wildHash(i, 2, 2602), gx = Math.round(u * 584), gy = Math.round(166 + v * 22), c = SE >= 2 ? '#9a9458' : '#7f9a52', lean = Math.round(Math.sin(T * 1.4 + i) * (0.6 + gust * 2)); R(gx, gy - 5, 1, 6, c); R(gx + 2 + lean, gy - 7, 1, 8, shade(c, 1.15)); R(gx - 2 + lean, gy - 4, 1, 5, shade(c, 0.85)); }
  for (let i = 0; i < 40; i++) { const u = wildHash(i, 3, 2603); R(Math.round(u * 580), 128 + (i * 5) % 8, 4 + (i % 4) * 3, 1, i % 3 ? '#4a5a34' : '#6a5a34'); }                    // weed, along the tide line
  for (const [dx, dy, w] of [[150, 144, 26], [208, 152, 18], [486, 150, 22], [120, 158, 14]]) { R(dx, dy, w, 2, '#9a8a6a'); R(dx, dy, w, 1, '#b8a888'); R(dx + 2, dy - 2, 3, 2, '#9a8a6a'); }      // timber the sea has had off her
  for (let i = 0; i < 16; i++) {
    const x = 15 + (i * 71) % 554, y = 138 + (i * 43) % 47;
    R(x, y, 4, 1, '#97845e'); R(x, y - 1, 3, 1, '#fbebc9'); R(x + 1, y - 2, 1, 1, '#e2af80');
  }
  for (let i = 0; i < 44; i++) { const k = i / 44, px = -6 + k * 216, py = 186 - Math.sin(k * Math.PI) * 3; R(px, py, 6, 2, 'rgba(160,140,100,.5)'); }
  if (night < 0.7) landFaint(E, landBy(night, 0.7), () => { { for (let q = 0; q < 5; q++) { const c = (T * 0.11 + q * 0.07) % 1, x = Math.round(140 + q * 9 + Math.sin(c * Math.PI * 2) * 60), leg = Math.sin(T * 22 + q) > 0 ? 1 : 0; R(x, 127, 3, 2, '#e8e2d8'); R(x + (Math.cos(c * Math.PI * 2) > 0 ? 3 : -1), 127, 1, 1, '#3a3028'); R(x + leg, 129, 1, 2, '#3a3028'); }      // sandpipers, running in and out with the water
    for (let q = 0; q < 2; q++) { const c = (T * 0.05 + q * 0.5) % 1, k = c < 0.2 ? c / 0.2 : c < 0.5 ? 1 : c < 0.7 ? 1 - (c - 0.5) / 0.2 : 0, x = Math.round([226, 508][q] + k * 20 * (q ? -1 : 1)), y = 140 + q * 4; R(x - 2, y - 2, 5, 2, '#b8563a'); R(x - 3, y - 1, 1, 1, '#8a3a26'); R(x + 3, y - 1, 1, 1, '#8a3a26'); R(x - 3, y - 3, 1, 1, '#b8563a'); R(x + 3, y - 3, 1, 1, '#b8563a'); } } });
  E.wet(136);
  if (E.snow > 0.03) { ctx.globalAlpha = 0.7 * E.snow; R(0, 136, 590, 54, '#eef3f9'); ctx.globalAlpha = 1; }
  if (f.late) wreckSecond(E);
  // ---- the old man with the sack, when the beach is his again ----
  if (!f.crew && !f.late && ranU >= 6 && night < 0.6) landFaint(E, landBy(night, 0.6), () => { { const c = (T * 0.03) % 1, k = c < 0.5 ? c * 2 : 2 - c * 2, x = Math.round(84 + k * 132), stoop = Math.sin(T * 0.9) > 0.6, d = nearTo(x, 170, 110) ? (me.x > x ? 1 : -1) : c < 0.5 ? 1 : -1;
    E.P(x, 150, d, Object.assign({ tunic: '#6a5a3a', skin: '#c9966c', hair: '#c9c2b2', item: 'sack', moving: !stoop && !nearTo(x, 170, 110), walk: T * 6 }, stoop ? { hand: [7, -19], face: 'down', on: P => P(8, -21, 3, 2, '#9a8a6a') } : null)); } });      // (now and then he has something up off the sand in his hand, and looks at it)
  // ---- the wreck ----
  landBlob(R, 362 + sun * 10, 159, 122, 5, 'rgba(40,30,14,.22)');
  wreckHold(E);
  for (let i = 0; i < 14; i++) wreckFrame(E, i);
  wreckBow(E); wreckKeelson(E); wreckSail(E);
  wreckOil(E, jarsHere);
  if (night < 0.5) landFaint(E, landBy(night, 0.5), () => wreckCormorant(R, T));
  // gulls on her ribs and the watchman’s deck, when there are no men in her: off when anybody comes close under them
  if (!f.crew && ranU >= 6 && night < 0.5 && wx.rain < 0.5) landFaint(E, landBy(night, 0.5), () => {
    const V = scn ? (scn.gulls || (scn.gulls = { up: false, t: -99, last: -99 })) : { up: false, t: -99, last: -99 }, by = nearTo(362, 168, 70) || picking || carrying;
    if (scn) { if (by) { V.last = T; if (!V.up) { V.up = true; V.t = T; } } else if (V.up && T - V.last > 5) { V.up = false; V.t = T; } }
    const k = clamp((T - V.t) / 1.2, 0, 1), a = V.up ? k : 1 - k;
    [[2, 180, 70], [6, 250, 54], [10, 520, 62], [12, 560, 80]].forEach(([rib, tx, ty], i) => {
      const { tip, top } = wreckRib(rib);
      const sx = tip + 1, sy = rib === 12 ? 100 : top - 1;
      const fly = a > 0, wob = fly ? Math.sin(T * 1.1 + i * 2) * 14 : 0;
      const x = Math.round(sx + (tx - sx + wob) * a), y = Math.round(sy + (ty - sy + Math.sin(T * 0.8 + i) * 6) * a - 15 * Math.sin(a * Math.PI));
      if (!fly) { beaconGull(R, x, i % 2 ? 1 : -1, T, y); return; }
      const wing = Math.round(Math.sin(T * 12 + i) * 3);
      R(x - 3, y, 6, 2, '#fff9e7');
      for (const d of [-1, 1]) {
        R(x + d * 3 - 2, y - 1, 4, 2, '#c5ccd0'); R(x + d * 5 - 2, y - 1 + Math.round(wing / 2), 4, 1, '#e8decb');
        R(x + d * 7 - 1, y - 1 + wing, 2, 1, '#655d61');
      }
    });
  });
  // ---- the wreckers' camp against her side, and their boat ----
  wreckBoat(E, f.crew);
  const crewOn = f.crew || ranU < 6;
  if (crewOn) {
    E.stands(170, { deep: 9 });
    R(276, 152, 34, 18, '#674332'); R(288, 153, 21, 17, '#402c2b');
    for (let y = 0; y < 20; y++) {
      const x = 258 + Math.round(y * 0.6), w = 54 - Math.round(y * 1.6);
      R(x, 150 + y, w, 1, y % 5 === 4 ? '#9b8064' : '#d4bd93');
      R(x + w - 3, 150 + y, 3, 1, '#ac8e72'); R(x + 3, 150 + y, 2, 1, '#a0402d');
      R(x + 8, 150 + y, 1, 1, '#b76b48'); R(x + 14, 150 + y, 2, 1, '#edd9b4');
    }
    R(258, 150, 54, 1, '#f4daac'); R(310, 147, 2, 23, '#75422c'); R(308, 149, 5, 2, '#bc8c49');
    R(268, 169, 25, 1, '#68422d'); R(285, 154, 6, 6, '#966c4b'); R(286, 155, 4, 4, '#ac9074');
    E.stands();
    E.stands(183, { deep: 7 }); for (let q = 0; q < 6; q++) { const a = q / 6 * Math.PI * 2; R(Math.round(290 + Math.cos(a) * 8) - 2, Math.round(180 + Math.sin(a) * 3) - 1, 4, 3, q % 2 ? '#8f8a80' : '#b5ad9c'); } R(286, 178, 9, 3, '#3a322c'); if (ranU >= 99) { E.flame(290, 178, 7); E.fire(290, 173, 20); E.lamp(290, 175); } E.stands(); }      // (their fire: the ring is as far across as it is painted)
  // ---- whoever is here ----
  const people = [], capL = { tunic: '#3f4a5a', skin: '#b98660', hair: '#1e1612' }, crewL = [{ tunic: '#5a4a3a', skin: TOWN_SKINS[2], hair: '#2a1c14' }, { tunic: '#6a5a3a', skin: TOWN_SKINS[0], hair: '#6a4a2a' }, { tunic: '#4a4a4a', skin: TOWN_SKINS[1], hair: '#3a2a1c' }];
  if (f.crew && ranU >= 99) {
    people.push([172, () => { const d = nearTo(333, 172, 150) ? (me.x > 333 ? 1 : -1) : -1; E.P(333, 172, d, Object.assign({ item: 'sword', far: nearTo(333, 172, 150) ? [5, -26 - Math.floor(T * 1.6) % 4] : undefined, on: (P, A) => { A(-3, -35, 6, 2, '#7a2a20'); P(-4, -35, 1, 3, '#7a2a20'); } }, capL)); }]);      // their captain, counting the school on his fingers
    [[282, 184, 1], [304, 186, -1]].forEach(([x, y, d], i) => people.push([y, () => landSitter(R, x, y, d, Object.assign({ turn: !!me && (d > 0 ? me.x < x - 8 : me.x > x + 8) && nearTo(x, y, 120) }, crewL[i]))]));
    people.push([109, () => { const d = nearTo(440, 172, 130) ? -1 : 1, x = 462, y = 100; E.P0(x, y, d, Object.assign({ item: 'staff', on: d > 0 && ((P, A) => { P(3, -31, 2, 5, crewL[2].skin); P(1, -34, 4, 1, crewL[2].skin); A(3, -27, 2, 1, shade(crewL[2].skin, 0.76)); }) }, crewL[2])); }]);      // the lookout, on her bow, a hand over his eyes
  }
  if (ranU < 6) { const u = ranU, v = 132;      // beaten: what is left of them is off down the beach
    [[333, 172, capL, 0], [282, 184, crewL[0], 0.25], [304, 186, crewL[1], 0.4], [462, 172, crewL[2], 0.6]].forEach(([x0, y, look, lag], i) => { const x = x0 + Math.max(0, u - lag) * v; if (x < 612) people.push([y, () => E.P(Math.round(x), y, 1, Object.assign({ moving: u > lag, walk: T * 17 + i * 2 }, look))]); }); }
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([180, () => { E.at(176, () => { R(520, 150, 44, 26, '#8a7a5a'); for (let q = 0; q < 22; q++) { R(520 + q, 172 - q, 1, q + 4, '#a8976e'); R(563 - q, 172 - q, 1, q + 4, '#75684c'); } R(538, 160, 8, 16, '#2a2420'); }, { deep: 14 }); E.P(510, 182, -1, { tunic: '#4a4a4a', skin: TOWN_SKINS[2], hair: '#1e1612', item: 'sword' }); E.P(574, 184, -1, { tunic: '#5a3a2a', skin: TOWN_SKINS[0], hair: '#3a2a1c', item: 'staff' }); }]);
    else people.push([166, () => { E.crate(406, 166, 20, 12); R(414, 158, 4, 3, '#c9a21e'); R(406, 154, 20, 2, '#5e4426'); }]);                                                              // the captain's locker, still shut
  }
  if (loaded) people.push([180.3, () => { for (const jx of [52, 60, 68]) { R(jx, 160, 5, 7, '#b8703c'); R(jx + 1, 157, 3, 3, '#b8703c'); R(jx, 160, 1, 7, '#8a5028'); } }]);                 // the jars, on the mule
  people.push(...landParty(E, { from: 0, mule: [60, 180], lanista: [198, 184], carry: carrying && jarsU >= 4.5 ? 'jar' : null,
    pose: (x, y, d, look) => { if (carrying) { E.P(x, y, d, Object.assign({ item: 'jar' }, look)); return; } const bend = Math.sin(T * 2.2 + x) > 0.2; E.P(x, y, d, Object.assign({ item: 'bag' }, bend ? { hand: [7, -19], face: 'down', on: P => P(8, -21, 3, 2, '#9a8a6a') } : null, look)); },      // a jar on his shoulder; or turning something over, to see what it is
    at: [[176, 180], [154, 187], [132, 181], [110, 188], [88, 182], [186, 190], [66, 188], [208, 176]], rest: null }));
  E.byDepth(people);
  landShown(E, WRECK.name, f);
} };

// What a man of the school has in his hands at more than one place, said of him as he is asked for (what the people's
// painter is told: where his two hands are, and what is of him besides). A spade in both, driven into the ground (dn)
// or lifted out of it; a stick to turn over what lies on the ground, poked into it (pk) or drawn back; and one of
// them in nothing but the cloth round his middle.
function landSpade(dn) { return { hand: [4, dn ? -13 : -18], far: [4, dn ? -19 : -25], on: P => { P(6, dn ? -20 : -26, 1, dn ? 20 : 22, '#7a5a2a'); P(5, dn ? -1 : -6, 4, dn ? 2 : 4, '#8d9094'); } }; }
function landStick(pk, c) { return { hand: [4, pk ? -15 : -18], on: P => P(6, pk ? -19 : -22, 1, pk ? 19 : 20, c || '#7a5a2a') }; }
// A tablet held up before him to be read (c: its colour): for whoever is sent with one.
function landTablet(c) { c = c || '#e8dcc0'; return { hand: [4, -20], on: (P, A) => { P(5, -24, 5, 7, c); A(5, -24, 5, 1, shade(c, 1.08)); A(5, -18, 5, 1, shade(c, 0.85)); } }; }
function landBare(look, more) { return Object.assign({ staff: 1, bare: '#e8e2d2', skin: look.skin, hair: look.hair, seed: look.seed }, more); }

// Two men of the school at sword-play: one of a pair, standing to his mark, going in and coming back (used wherever the
// place has them fight or train). ph: which way round the pair is, so that one gives ground as the other comes on.
function landSpar(E, x, y, d, look, ph) {
  const { T } = E, s = Math.sin(T * 5.5 + ph * Math.PI), dx = Math.round(s * 3) * d;
  const blade = s > 0.5 ? { hand: [5, -25], held: { to: [13, -32], c: '#c1c7cc' }, on: P => P(6, -27, 1, 4, '#8a6230') } : { item: 'sword' };      // (out before him as he comes in; upright as he gives ground)
  E.P(x + dx, y, d, Object.assign({ moving: Math.abs(s) > 0.3, walk: T * 10 + ph }, blade, look));
}

// =====================================================================================================
// THE OLD ARENA
// In the Long Meadows: a ring of broken seats round a floor of sand, where there have been no games for forty years.
// It is seen from the sand, straight on to its north side: the seats, the editor's box in the middle of them, and a gate
// either side. Old Hirpus sweeps the sand every morning as if there were games
// next week, and the story of the last games begins and ends with him. When the palm is brought he has the seventh
// fight fought out on his sand, and judges it from the editor's box: that is seen, with two men of the school or with
// all of them. Afterwards the gilded palm stands in the box and he calls the faults from it when the school trains
// here. If the palm was never brought, nobody sweeps, his broom leans where he left it, and the grass comes through.
// =====================================================================================================
const OLD_ARENA = { name: $t('lands.OLD_ARENA.name.the_old_arena') };
const ARENA_PAIRS = [[318, 172, 1], [354, 172, -1], [396, 182, 1], [432, 182, -1], [196, 180, 1], [232, 180, -1], [452, 166, 1], [488, 166, -1]];      // (where the men stand to it, two and two)
const ARENA_WATCH = [[318, 172, 1], [354, 172, -1], [176, 180, 1], [160, 172, 1], [190, 188, 1], [144, 182, 1], [206, 170, 1], [128, 174, 1]];        // (two to fight, and the rest to watch)
// The far side of the ring, as it is seen straight on from the sand. ARENA_FOOT is where the wall round the sand stands on it, and
// ARENA_ROWS where each row of seats begins, going up from the top of that wall: thinner the higher and further off; over the last
// is the gallery, up to ARENA_RIM. ARENA_BOX is the floor of the editor's box. ARENA_TOP is how high the ring still stands at each
// two dots across: whole behind the box and over the gates, and down by steps where it has fallen (ARENA_BREAKS: from, to, how
// far down, and whether it steps down from its left and from its right).
const ARENA_FOOT = 140, ARENA_ROWS = [126, 118, 111, 104, 98, 88, 82, 77, 72, 68], ARENA_RIM = 46, ARENA_BOX = 104;
const ARENA_BREAKS = [[196, 250, 98, 1, 1], [100, 130, 68, 1, 1], [340, 384, 104, 1, 0], [384, 474, 111, 0, 1], [548, 600, 88, 1, 0]];
const ARENA_TOP = (() => { const lv = [ARENA_RIM, ...ARENA_ROWS.slice().reverse()], out = [];
  for (let x = 0; x < 590; x += 2) { let t = ARENA_RIM; for (const [a, b, y, sl, sr] of ARENA_BREAKS) if (x >= a && x < b) { const e = Math.min(sl ? x - a : 99, sr ? b - 2 - x : 99); t = Math.max(t, Math.min(y, lv[Math.min(lv.length - 1, 1 + Math.floor(e / 2))])); } out.push(t); }
  return out; })();
function arenaFacts() {
  const { t, end, sites } = landStory(OLD_ARENA.name, 'sweeper');
  return { t, end, open: !t.done, held: end === 'held', quiet: end === 'quiet', used: landUsed(OLD_ARENA.name),
    ...landFolk(sites) };
}
// Where Hirpus is, and what he is about: sweeping the length of the sand and back; waiting before the box when the palm
// is come; up in the box, with the palm, while the last fight is fought (showT) or the school trains under his eye (trainT).
function arenaHirpus(f, T) {
  if (f.quiet) return null;
  const sc = landOn(), scn = sc && sc.name === OLD_ARENA.name ? sc : null, me = scn && scn.party ? scn.party.me : null, live = !!scn;
  const box = { x: 295, y: ARENA_BOX, d: -1, box: true, moving: false, walk: 0 };
  if (live && scn.showT !== undefined && T - scn.showT < 15) return Object.assign(box, { palm: true, raise: T - scn.showT > 11.5 });
  if (live && f.held && scn.trainT !== undefined && T - scn.trainT < 14) return Object.assign(box, { call: true, x: 312 });      // (beside the palm, which stands where he stood to give it)
  if (f.tale && f.t.step >= 2) return { x: 300, y: 164, d: me && me.x > 300 ? 1 : -1, moving: false, walk: 0, wait: true };
  const c = live ? (T * 0.035) % 1 : 0.2, k = c < 0.5 ? c * 2 : 2 - c * 2, x = 214 + k * 170, near = !!me && Math.hypot(me.x - x, (me.y - 168) * 1.5) < 80;
  return { x, y: 168, d: near ? (me.x > x ? 1 : -1) : c < 0.5 ? 1 : -1, moving: live && !near, walk: T * 5, sweep: live && !near ? Math.sin(T * 4) > 0 : false, broom: true };
}
LAND_SCENES[OLD_ARENA.name] = { key: 'land_arena_old', facts: arenaFacts,
  // the sand: all of it this side of the wall, but for the two posts and whoever is standing on it
  walk: { top: 144, foot: 188, start: [112, 180],
    // (the last fight, or a day's training: to their marks, two and two, until it is done)
    rest(f) { const sc = landOn(); if (!sc) return null; const now = sceneClock();
      if (sc.showT !== undefined && now - sc.showT < 14) return sc.showAll ? ARENA_PAIRS : ARENA_WATCH;
      return sc.trainT !== undefined && now - sc.trainT < 13 ? ARENA_PAIRS : null; } },
  spots(f) {
    const out = [], h = arenaHirpus(f, sceneClock()), hx = h ? Math.round(h.x) : 0, hy = h ? Math.round(h.y) : 0, hb = h ? [hx - 13, hy - 42, hx + 13, hy + 2] : null, east = ARENA_FOOT;
    if (f.tale && h) out.push({ id: 'tale', name: f.t.step ? $t('lands.spots.name.speak_to_hirpus') : $t('lands.spots.name.speak_to_the_old_man'), box: hb, at: [hx - 22, Math.min(186, Math.max(160, hy + 6))], mark: [hx, hy - 46], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [474, 132, 548, 186] : [504, east - 36, 536, east], at: f.errand.kind === 'errand_fight' ? [460, 180] : [520, 160], mark: f.errand.kind === 'errand_fight' ? [494, 128] : [520, east - 42], go: () => landMeet(f.errand) });
    if (h && !f.tale) out.push({ id: 'hirpus', name: f.t.step || f.t.done ? $t('lands.spots.name.old_hirpus') : $t('lands.spots.name.the_old_man_with_the_broom'), box: hb, look: f.held ? $t('lands.spots.look.he_has_the_palm_set_up_in_the') : f.t.step > 0 ? $t('lands.spots.look.he_sweeps_and_looks_at_the_west') : $t('lands.spots.look.he_sweeps_to_the_east_gate_and') });
    if (f.quiet) out.push({ id: 'broom', name: $t('lands.spots.name.the_broom'), box: [236, 118, 250, 140], look: $t('lands.spots.look.his_broom_against_the_wall_where') });
    out.push({ id: 'box', name: $t('lands.spots.name.the_editors_box'), box: [258, 56, 332, 138], look: f.held ? $t('lands.spots.look.where_the_giver_of_the_games_sat') : $t('lands.spots.look.where_the_giver_of_the_games_sat_2') });
    out.push({ id: 'tiers', name: $t('lands.spots.name.the_seats'), box: [344, 66, 500, 124], look: f.quiet ? $t('lands.spots.look.seats_for_four_thousand_nobody') : $t('lands.spots.look.seats_for_four_thousand_and_a') });
    if (!(f.errand && f.errand.kind !== 'errand_fight')) out.push({ id: 'gate', name: $t('lands.spots.name.the_east_gate'), box: [504, east - 36, 536, east], look: $t('lands.spots.look.where_the_fighters_came_in_the') });
    out.push(landWayOut());
    return out;
  } };

// The higher rows turn up at either end of the picture. The ground under
// the wall and the third row, where the goat stands, stay level.
function oldRow(x, y) {
  return y - Math.round(Math.max(0, 111 - y) * 0.17 * ((x - 295) / 295) ** 2);
}

// The gallery has the sky right through it. Where the ring fell, keep the
// last spring of the arch on the side that still has a pier under it.
function oldGallery(R, sun, green) {
  for (let x = 0; x < 590; x += 2) {
    if (ARENA_TOP[x >> 1] !== ARENA_RIM) continue;
    const y = oldRow(x, ARENA_RIM), foot = oldRow(x, ARENA_ROWS[9]);
    const a = x % 20, u = Math.abs(a - 10);
    const stone = u === 6 ? '#b2997d' : '#d5c09c';
    R(x, y, 2, 2, '#fae7bc'); R(x, y + 2, 2, 1, '#9c4933'); R(x, y + 3, 2, 1, '#753c32');
    if (u <= 6) {
      const h = [3, 3, 4, 6][u / 2];
      R(x, y + 4, 2, h, stone); R(x, y + 3 + h, 2, 1, '#8e735e');
      if (u === 6 && a === (sun > 0 ? 4 : 16)) R(x, y + 4 + h, 1, foot - y - 8 - h, '#786052');
      if (!u) R(x, y + 4, 2, 4, '#f6dfac');
    } else {
      R(x, y + 4, 2, foot - y - 4, a === (sun > 0 ? 2 : 18) ? '#947965' : '#ceb38e');
      if (u === 10) R(x, y + 8, 1, foot - y - 9, '#f4dfb9');
      R(x, y + 9, 2, 1, '#f7ded0'); R(x, y + 10, 2, 1, '#a28161');
    }
    R(x, foot - 4, 2, 4, '#aa8d76'); R(x, foot - 4, 2, 1, '#f3dfb7');
    if (a % 8 === 0) R(x, foot - 3, 1, 2, '#826952');
    if (x % 40 === 0) {
      const h = wildHash(x, 15, 2717) < 0.35 ? 4 : 10;
      R(x, y - h, 2, h, '#66493b'); R(x, y - h + 1, 1, h - 1, '#ac7b53');
      R(x - 1, y - 2, 4, 2, '#8d7459');
    }
    if (green && wildHash(x, 5, 2704) > 0.89) {
      R(x, y - 1, 3, 2, green); R(x + 1, y - 3, 1, 3, green);
    }
  }
}

// On a broken seat the shadow under the tread has gone with the tread.
// The stairs spread apart as they come down towards the sand.
function oldSeats(R, sun, green) {
  const stairs = [22, 150, 232, 362, 452, 568];
  for (let x = 0; x < 590; x += 2) {
    const cut = ARENA_TOP[x >> 1], top = oldRow(x, cut);
    for (let i = 0; i < 9; i++) {
      const row = ARENA_ROWS[i + 1];
      if (row < cut) continue;
      const y = oldRow(x, row), h = oldRow(x, ARENA_ROWS[i]) - y;
      const step = stairs.some(s => Math.abs(s + Math.round((s - 295) * (4 - i) / 125) - x) < 4);
      if (step && i !== 4) {
        R(x, y, 2, h, '#c6b191');
        for (let j = 0; j < h; j += 3) {
          R(x, y + j, 2, 1, '#f3e2bc');
          if (j + 2 < h) R(x, y + j + 2, 2, 1, '#9d836b');
        }
        continue;
      }
      const m = x + 6 * i, n = m >> 4, chip = wildHash(n, i, 2721), lost = chip > 0.89 && i !== 4;
      const face = chip < 0.33 ? '#b7a089' : chip < 0.63 ? '#c1ae90' : '#ad957e';
      const tread = i === 3 ? 3 : i > 5 ? 1 : 2;
      R(x, y, 2, h, lost ? '#8a7767' : face);
      R(x, y, 2, tread, lost ? '#9c896e' : chip < 0.5 ? '#eddcb7' : '#ddc49f');
      R(x, y + h - 1, 2, 1, '#89715f');
      if (i === 4) {
        R(x, y, 2, 3, '#907969'); R(x, y, 2, 1, '#664f44'); R(x, y + 3, 2, 1, '#e7d3ae');
      } else if (m % 16 === 0) {
        R(x, y + 1, 1, h - 1, '#766253'); R(x + 1, y + 1, 1, 2, '#e0c699');
      }
      if (chip < 0.21 && m % 8 === 4) R(x, y + tread, 2, 1, '#a28366');
      if (lost && (m >> 1) % 3) R(x, y + h - 3, 2, 2, '#c4b298');
      if (green && wildHash(x, i, 2716) > (lost ? 0.77 : 0.984)) {
        R(x - 1, y - 1, 3, 2, green); R(x, y - 3, 1, 2, green);
      }
    }
    if (cut === ARENA_RIM) continue;
    const h = Math.round(wildHash(x, 4, 2722) * 4);
    R(x, top - h, 2, h + 2, '#ab9578'); R(x, top - h, 2, 1, '#e2cfab');
    const next = ARENA_TOP[(x >> 1) + sun];
    if (next && next < cut) R(x, top - h, 1, h + 3, '#816552');
    if (green && wildHash(x, 8, 2715) > 0.54) {
      R(x, top - h - 2, 2, 3, green); R(x + 1, top - h - 3, 1, 1, '#b4ae5f');
    }
  }
  for (const x of [116, 176, 482]) {
    const y = oldRow(x, 88);
    R(x - 2, y + 2, 12, 8, '#776151'); R(x, y, 8, 10, '#594738');
    R(x, y + 2, 8, 8, '#372f2c'); R(x + 1, y + 1, 6, 2, '#372f2c');
    R(x - 1, y + 8, 9, 1, '#897161');
  }
  for (const [start, y0, k] of [[162, 68, 1], [506, 68, 2], [208, 97, 3]]) {
    let x = start;
    for (let y = y0; y < 126; y += 2) {
      const d = Math.round(wildHash(y, k, 2728) * 2) - 1;
      R(x - 1, y, 1, 2, '#d5bd96'); R(x, y, 1, 2, '#685147');
      if (d) R(x + d, y + 1, 1, 1, '#685147');
      x += d;
    }
  }
}

// What is left of the ring wall. The red panels are worn through to the
// plaster. Some of the little doors still have their bars.
function oldPodium(R, green) {
  const y = ARENA_ROWS[0];
  R(0, y, 590, 14, '#bea485'); R(0, y, 590, 2, '#f1ddb2');
  R(0, y + 2, 590, 1, '#7f6351'); R(0, y + 12, 590, 2, '#816552');
  for (let i = 0; i <= 21; i++) {
    const x = i * 28, worn = wildHash(i, 11, 2714);
    R(x, y, 1, 12, '#a48b6c'); R(x + 1, y + 4, 26, 7, worn > 0.4 ? '#ab5d42' : '#bb805e');
    R(x + 1, y + 5, 26, 1, '#d09060'); R(x + 1, y + 10, 26, 1, '#914c3b');
    for (let j = 0; j < 5; j++) {
      const a = x + 2 + Math.floor(wildHash(i, j, 2746) * 19), b = y + 4 + j;
      R(a, b, 3 + j, 2, '#c2aa8a'); R(a - 1, b, 2, 1, '#d4bd9a');
    }
    if (green && worn < 0.47) {
      R(x + 3, y + 9, 1, 5, green); R(x + 1, y + 11, 4, 3, green);
    }
  }
  for (const x of [120, 176, 232, 350, 408, 462]) {
    R(x - 2, 129, 12, 11, '#897057'); R(x - 2, 129, 12, 1, '#f4d6a5'); R(x, 131, 8, 9, '#352c28');
    for (let i = 1; i < 8; i += 3) {
      const h = x === 408 && i === 4 ? 4 : 9;
      R(x + i, 131, 1, h, '#806450'); R(x + i, 132, 1, 1, '#ca9665');
    }
  }
}

// Two ends of a fallen arch frame the fig. The ivy hangs from the
// spring of the arch and the roots of the tree follow the joints in the seats.
function oldPier(R, x, y, d, sun, green) {
  const foot = oldRow(x, ARENA_TOP[x >> 1]);
  const put = (a, b, w, h, c) => R(x + (d > 0 ? a : 8 - a - w), b, w, h, c);
  for (let b = y; b < foot; b += 6) {
    const h = Math.min(6, foot - b);
    R(x - 1, b, 10, h, '#91745e'); R(x, b, 8, h, '#c7ac87');
    R(sun > 0 ? x : x + 6, b, 2, h, '#f2ddad');
    R(x, b + h - 1, 8, 1, '#9c8164'); R(x + ((b - y) % 12 ? 2 : 6), b, 1, 1, '#976e51');
  }
  R(x - 3, foot - 4, 14, 4, '#947760'); R(x - 3, foot - 5, 14, 2, '#e0cca4');
  put(0, y - 2, 5, 3, '#d9c295'); put(3, y - 3, 3, 1, '#eee0b6');
  for (let i = 0; i < 4; i++) {
    const bottom = y + 14 - [0, 6, 10, 12][i], x0 = 6 + 4 * i;
    put(x0, bottom - 7, 5, 7, '#99795b'); put(x0, bottom - 6, 4, 5, '#d2b58c');
    put(x0, bottom - 6, 4, 1, '#eed6a8'); put(x0 + 2, bottom - 2, 2, 1, '#b29774');
  }
  put(-2, y + 12, 15, 4, '#8c6850'); put(-2, y + 12, 15, 2, '#f2dbaf');
  put(-2, y + 17, 12, 2, '#a65237'); put(-2, y + 19, 12, 1, '#e1bf80');
  if (green) oldIvy(R, x + (d > 0 ? 7 : 0), y + 12, 14, green);
}

function oldIvy(R, x, y, h, green) {
  const deep = shade(green, 0.59), light = shade(green, 1.18);
  for (let i = -4; i <= 4; i++) {
    const a = x + i * 2, rise = Math.round(3 * wildHash(a, 2, 2757));
    const n = 2 + Math.round(h * wildHash(a, y, 2717) ** 2);
    R(a, y - rise, 1, n + rise, deep);
    for (let j = -rise; j < n; j += 3) {
      const dx = wildHash(a, j, 2718) > 0.5 ? -1 : 0;
      R(a + dx, y + j, 2, 3, j > 5 ? deep : green);
      R(a + dx - 1, y + j, 2, 1, j < 1 ? light : green);
    }
  }
}

function oldFig(R, season, sun) {
  const x = 420, y = ARENA_ROWS[2], bark = '#715039', dark = '#49352e', lit = '#a57d54';
  landBlob(R, x, y, 25, 2, 'rgba(48,31,19,.32)');
  for (const [a, b, w, h, n] of [[-15, 3, 0, -3, 3], [17, 2, 0, -3, 3], [-5, 8, 0, -3, 2],
    [0, 0, 4, -14, 8], [4, -13, -2, -30, 6], [2, -16, 17, -23, 5], [16, -22, 24, -35, 3],
    [16, -22, 29, -25, 2], [1, -20, -16, -22, 4], [-13, -22, -23, -34, 3], [-14, -22, -13, -31, 2],
    [-1, -28, 6, -42, 3], [-2, -29, -10, -41, 2], [18, -23, 13, -35, 2]]) {
    landLimb(R, x + a, y + b, x + w, y + h, n, Math.max(1, n - 2), bark, dark, lit);
  }
  R(x - sun, y - 6, 2, 6, lit); R(x + 2, y - 15, 2, 8, dark);
  if (season === 3) {
    for (const [a, b, d] of [[-23, -34, -1], [-13, -31, 1], [-10, -41, -1], [6, -42, 1], [13, -35, -1], [24, -35, 1]]) {
      landLimb(R, x + a, y + b, x + a + d * 4, y + b - 5, 1, 1, bark);
      R(x + a, y + b - 4, 1, 4, dark); R(x + a - 1, y + b - 5, 2, 1, bark);
    }
    return;
  }
  const tones = [['#35462e', '#496637', '#749444', '#a5b85a'], ['#2e412c', '#405f32', '#628337', '#8c9d43'], ['#62412c', '#926035', '#bc8738', '#dcb455']][season];
  const fruit = season === 1 || season === 2;
  for (const [a, b, r] of [[-20, -32, 10], [13, -34, 13], [-8, -39, 12], [3, -43, 12], [23, -29, 8], [-14, -29, 11], [2, -31, 9]]) {
    const cx = x + a, cy = y + b;
    landBlob(R, cx, cy, r + 1, 8, tones[0]); landBlob(R, cx - sun, cy - 2, r, 7, tones[1]);
    landBlob(R, cx - sun * 2, cy - 5, r - 1, 5, tones[2]);
    for (let i = 0; i < 16; i++) {
      const dx = Math.round((wildHash(a, i, 2730) * 2 - 1) * r), dy = i % 5 * 3 - 9;
      R(cx + dx, cy + dy, 3, 2, tones[dy < 0 ? 3 : 2]); R(cx + dx - 1, cy + dy + 1, 2, 2, tones[dy < 0 ? 2 : 1]);
    }
    if (fruit) {
      R(cx, cy + 5, 2, 3, '#502b3d'); R(cx, cy + 6, 1, 1, '#ca8380');
      R(cx - 4, cy + 4, 2, 2, '#7a3b49');
    }
  }
}

// An arch of dressed stone with the last of the red plaster above it.
// The grate on the east side stopped halfway down.
function oldGate(R, x, sun, green) {
  const east = x > 295, bottom = ARENA_FOOT, deep = '#30272a', red = '#a34732';
  const arch = dx => 121 - Math.round(Math.sqrt(Math.max(0, 16 ** 2 - dx ** 2)));
  R(x - 25, 97, 50, 43, '#99755c'); R(x - 24, 97, 48, 41, '#cfaf84');
  R(x - 22, 99, 44, 21, red); R(x - 22, 100, 44, 1, '#df9b57');
  for (let i = -20; i <= 20; i += 2) {
    const y = arch(i * 0.75) - 5;
    R(x + i, y, 2, 119 - y, i % 8 ? '#debf91' : '#c29c72');
  }
  for (let i = -16; i < 16; i++) {
    const y = arch(i + 0.5);
    R(x + i, y - 4, 1, 5, '#ead3a7'); R(x + i, y - 1, 1, 2, '#866448');
    if (i % 4 === 0) R(x + i, y - 4, 1, 4, '#b28d67');
    R(x + i, y, 1, bottom - y, '#614538');
    R(x + i, y + 2, 1, bottom - y - 2, i * sun < -10 ? '#886148' : '#493430');
    if (Math.abs(i) < 12) R(x + i, y + 5, 1, bottom - y - 5, deep);
  }
  R(x - 3, 99, 6, 6, '#896348'); R(x - 2, 99, 4, 7, '#f9dfaa'); R(x - 1, 101, 2, 2, '#ba894a');
  for (const d of [-1, 1]) {
    const a = x + (d > 0 ? 16 : -24);
    R(a, 115, 8, 24, '#8b644c');
    for (let i = 0; i < 4; i++) {
      R(a, 116 + i * 6, 8, 5, d === sun ? '#c09f79' : '#e5c89b');
      R(a + (sun > 0 ? 0 : 6), 116 + i * 6, 2, 5, '#f3dcb0');
    }
    R(a - 2, 116, 12, 3, '#805944'); R(a - 2, 116, 12, 1, '#f2d5a2');
    R(a - 2, 136, 12, 4, '#947158'); R(a - 2, 136, 12, 1, '#d1b685');
    R(a, 104, 7, 1, '#db9450'); R(a + 2, 102, 3, 1, '#eeb665');
    R(x + 13 * d, 123, 1, 14, '#b58054');
  }
  R(x - 27, 94, 54, 4, '#875941'); R(x - 27, 94, 54, 2, '#ecd6a9'); R(x - 24, 92, 48, 2, '#b0936e');
  R(x - 5, 92, 11, 2, '#79634e'); R(x + 3, 94, 7, 1, '#b9966e');
  if (green) oldIvy(R, x + (east ? 15 : -16), 94, 12, green);
  if (east) {
    for (let i = -12; i <= 12; i += 4) {
      const y = arch(i), h = 122 - y + (i > 4 ? 2 : 0);
      R(x + i - 1, y, 2, h, '#50332a'); R(x + i, y, 1, h - 1, '#a06b47');
      R(x + i, y + h, 1, 1, '#723f2c');
    }
    for (const y of [112, 119]) {
      R(x - 13, y, 26, 2, '#71432b');
      for (let i = -12; i <= 12; i += 4) R(x + i, y, 1, 1, '#d79757');
    }
  } else {
    R(x - 9, 138, 21, 2, '#5b4839'); R(x - 5, 137, 17, 1, '#816144');
  }
}

function oldWreath(R, x, y) {
  for (const d of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const dx = [1, 3, 5, 5, 4, 2][j] * d;
      R(x + dx - 1, y - j * 2, 3, 3, '#603f31');
      R(x + dx - 1, y - j * 2, 3, 2, '#c68739');
      R(x + dx - 1, y - j * 2, 2, 1, '#ffda7c');
    }
    R(x + d * 2, y + 2, 1, 3, '#dda541');
  }
  R(x - 1, y + 1, 3, 2, '#ffce80');
}

function oldBox(R, sun, green) {
  const y = ARENA_BOX;
  // Empty awning sockets, the back door in shadow, two columns with
  // their lintel and the foot of a third.
  R(263, y - 31, 64, 31, '#684a3c'); R(263, y - 32, 42, 3, '#947054');
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 5; i++) {
      const a = 264 + i * 12 + j % 2 * 2;
      R(a, y - 30 + j * 6, 11, 5, j % 2 === i % 2 ? '#90715a' : '#82634d');
    }
  }
  R(289, 74, 30, 30, '#533e35'); R(294, 70, 20, 6, '#533e35');
  R(300, 76, 15, 28, '#30242a'); R(303, 73, 9, 4, '#30242a');
  R(293, 71, 3, 33, '#bb9164'); R(297, 71, 2, 33, '#7b4e3c');
  R(259, y - 5, 72, 5, '#9b7759'); R(259, y - 6, 72, 2, '#dec290');
  for (let x = 261; x < 330; x += 5) R(x, y - 4, 2, 4, '#523d36');
  for (const [x, h] of [[264, 32], [284, 32], [322, 14]]) {
    R(x - 1, y - h, 6, h, '#8c6b52'); R(x, y - h, 4, h - 2, '#e0c396');
    R(sun > 0 ? x : x + 3, y - h, 1, h - 2, '#ffe9b9'); R(x + 2, y - h, 1, h - 2, '#b58f68');
    R(x - 2, y - 3, 8, 3, '#94765c'); R(x - 2, y - 4, 8, 2, '#f3d5a7');
    R(x - 2, y - h, 8, 2, '#b59672'); R(x - 1, y - h + 2, 6, 1, '#734c36');
  }
  R(259, y - 37, 33, 5, '#b08d64'); R(259, y - 37, 33, 1, '#ffe0a4');
  R(260, y - 35, 30, 2, '#a24731'); R(290, y - 34, 4, 2, '#936746');
  R(274, y - 49, 2, 12, '#624637'); R(318, y - 42, 2, 11, '#624637');
  R(317, y - 32, 4, 2, '#c79d65'); R(273, y - 38, 4, 2, '#c79d65');
  if (green) oldIvy(R, 265, y - 37, 13, green);

  // A tablet between gilded wreaths and the joints in the marble facing.
  R(258, y, 74, 36, '#a37f62'); R(260, y + 3, 70, 30, '#d9bb90');
  R(257, y, 76, 3, '#784c35'); R(257, y, 76, 1, '#ffdfaa');
  for (const x of [260, 326]) {
    R(x, y + 3, 4, 28, '#f4d8a8'); R(x + 3, y + 3, 1, 28, '#b18b65');
    R(x - 2, y + 4, 8, 2, '#a37752'); R(x - 1, y + 28, 7, 2, '#9d7958');
  }
  for (const x of [274, 316]) {
    R(x - 8, y + 5, 16, 23, '#8f472e'); R(x - 7, y + 6, 14, 21, '#a54e36');
    R(x - 5, y + 26, 8, 2, '#bf7c50'); R(x + 3, y + 23, 4, 4, '#cda983');
    oldWreath(R, x, y + 20);
  }
  R(282, y + 8, 26, 17, '#846244'); R(283, y + 9, 25, 16, '#f4d6a2'); R(283, y + 9, 24, 15, '#cca876');
  for (let j = 0; j < 3; j++) {
    for (let i = j; i < 10 - j; i++) {
      if ((i + j) % 5) R(285 + 2 * i, y + 12 + 4 * j, 1 + (i % 2), 2, '#876547');
    }
  }
  R(257, 135, 76, 5, '#8a674a'); R(257, 135, 76, 1, '#f2d3a2'); R(257, 137, 76, 1, '#c49f75');
}



// A pale oval of old sand. The broom follows the curve of the ring.
// After Hirpus goes, the grass starts at the wall and runs through it.
function oldSand(R, f, sun, season, green) {
  const sandC = '#d4b580', sandL = '#ebd09d', sandD = '#bf9f71', FOOT = ARENA_FOOT;
  R(0, FOOT, 590, 190 - FOOT, '#b99a6a');
  landBlob(R, 295, 165, 295, 25, '#c5a670');
  landBlob(R, 295, 165, 273, 24, sandC);
  landBlob(R, 295, 165, 238, 19, '#dbbf8c');
  for (let i = 0; i < 110; i++) {
    const x = 4 + Math.round(582 * wildHash(i, 1, 2770)), y = FOOT + 2 + Math.round(46 * wildHash(i, 2, 2770));
    R(x, y, 3 + i % 7, 1, i % 2 ? '#cbab7a' : '#dec38f');
  }
  if (!f.quiet) {
    for (const r of [0.42, 0.64, 0.84, 0.93]) {
      const w = 262 * r;
      for (let dx = -w; dx < w; dx += 5) {
        const dy = 23 * r * Math.sqrt(Math.max(0, 1 - (dx / w) ** 2));
        for (const d of [-1, 1]) {
          if (wildHash(Math.round(dx), d, 2724) < (r < 0.8 ? 0.6 : 0.15)) continue;
          const x = Math.round(295 + dx), y = Math.round(165 + dy * d);
          R(x, y, 6, 1, '#ecd2a0'); R(x + 1, y + 1, 4, 1, '#c6a673');
        }
      }
    }
  }
  for (let y = FOOT; y < FOOT + 14; y++) R(0, y, 590, 1, 'rgba(255,246,214,' + ((FOOT + 14 - y) * 0.016).toFixed(3) + ')');      // (paler where it is far, and darker at the foot of the picture)
  for (let y = 180; y < 190; y++) R(0, y, 590, 1, 'rgba(120,96,52,' + ((y - 179) * 0.012).toFixed(3) + ')');
  for (let i = 0; i < 260; i++) { const gx = (i * 97 + 13) % 588, gy = FOOT + 3 + Math.round(wildHash(i, 8, 46) * 45); R(gx, gy, 2 + (i % 3) * 2, 1, i % 3 ? sandD : sandL); }
  for (const px of [151, 441]) { landBlob(R, px, 166, 13, 3, 'rgba(120,96,52,.16)'); R(sun > 0 ? px + 3 : px - 16, 165, 13, 1, 'rgba(60,44,16,.2)'); }      // (the ground worn round the two posts, and the shade of each)
  R(404, 149, 36, 5, '#7a6646'); R(405, 150, 34, 3, '#a08a60'); for (let q = 1; q < 6; q++) R(405 + q * 6, 150, 1, 3, '#86704c'); R(405, 150, 34, 1, '#b39c70'); R(421, 151, 3, 1, '#4a4038'); R(404, 152, 9, 2, sandC); R(402, 153, 14, 1, sandL); R(432, 149, 8, 1, sandC);      // (the trap the beasts were sent up by, its planks gone grey)
  for (let i = 0; i < 9; i++) landBlob(R, 30 + Math.round(wildHash(i, 1, 2724) * 530), FOOT + 8 + Math.round(wildHash(i, 2, 2724) * 36), 14 + Math.round(wildHash(i, 3, 2724) * 16), 2, i % 3 ? 'rgba(120,96,52,.1)' : 'rgba(255,246,214,.12)');      // (harder ground and softer, in patches)
  for (let i = 0; i < 26; i++) { const px = Math.round(wildHash(i, 4, 2725) * 584), py = FOOT + 4 + Math.round(wildHash(i, 5, 2725) * 44); R(px, py, 2, 1, '#a89c80'); R(px, py - 1, 1, 1, '#e4dcc4'); }      // (and pebbles the broom has missed)
  R(0, FOOT, 590, 1, 'rgba(70,52,24,.32)'); R(0, FOOT + 1, 590, 2, 'rgba(70,52,24,.12)'); R(sun > 0 ? 266 : 254, FOOT, 70, 4, 'rgba(70,52,24,.16)');      // (the wall's own shade at its foot, and the shade of the box)
  for (const [dx, dw] of [[30, 40], [134, 30], [208, 22], [372, 44], [466, 26], [548, 34]]) { R(dx, FOOT + 1, dw, 1, sandL); R(dx + 4, FOOT + 2, dw - 10, 1, sandL); }      // (and sand drifted up against it)
  const dark = shade(green, 0.68), light = shade(green, 1.24);
  for (let i = 0; i < (f.quiet ? 96 : f.held ? 14 : 24); i++) {
    const x = 10 + Math.round(wildHash(i, 8, 2707) * 566), y = 144 + Math.round(wildHash(i, 9, 2708) * 42);
    if (!f.quiet && Math.abs(x - 295) < 198 && y > 149 && y < 182) continue;
    const w = 4 + i % 8;
    landBlob(R, x, y, w, 2, 'rgba(82,85,32,.24)');
    for (let j = 0; j < w; j++) {
      const a = x - w + j * 2, b = y + j % 2, h = 1 + Math.round(wildHash(i, j, 2754) * (f.quiet ? 6 : 3));
      R(a, b - h, 1, h, dark); R(a + j % 3 - 1, b - h, 1, 2, light); R(a + 1, b - 2, 1, 2, green);
      if (season < 2 && f.quiet && h >= 5 && j % 4 === 2) R(a, b - h - 1, 2, 2, i % 3 ? '#eee3b7' : '#c44525');
    }
  }
}

// The same gilded palm in Hirpus's hand and in the socket on the rail.
function oldPalm(P, x, y) {
  P(x, y - 21, 2, 22, '#b16821'); P(x, y - 22, 1, 21, '#ffdb5d');
  for (let i = 0; i < 5; i++) {
    const w = 5 - Math.floor(i / 2), a = y - 8 - i * 3;
    for (const d of [-1, 1]) {
      for (let j = 0; j < w; j++) {
        const b = a - Math.round(j * 0.8);
        P(x + d * (j + 1), b, 2, 2, '#d89322'); P(x + d * (j + 1), b, 1, 1, '#ffe678');
      }
    }
  }
  P(x, y - 24, 2, 4, '#fff5ab'); P(x - 1, y - 4, 4, 2, '#ffe188');
}

// A man can finish his walk within three dots of the place he was sent to.
// The last two still face each other even if the walk ended a dot short.
function oldPlace(x, y, last) {
  return (last ? ARENA_WATCH : ARENA_PAIRS).findIndex(p => Math.abs(p[0] - x) <= 3 && Math.abs(p[1] - y) <= 3);
}

// Two wooden swords, one coming forward and the other meeting it on
// the slant. They change places on the next step. At the judgement both
// men hold their swords up and the rest of the school watches.
function oldPractice(E, x, y, d, look, i, sparring) {
  const s = Math.sin(E.T * 5.5 + i % 2 * Math.PI), k = sparring ? Math.abs(s) : 0;
  const dx = sparring ? Math.round(s * 3) * d : 0, cut = s > 0;
  const hx = 4 + Math.round((cut ? 5 : 2) * k), hy = -22 - Math.round((cut ? 3 : -2) * k);
  const tx = 6 + Math.round((cut ? 19 : 8) * k), ty = -37 + Math.round((cut ? 11 : 4) * k);
  E.P(x + dx, y, d, Object.assign({
    moving: sparring && k > 0.3, walk: E.T * 10 + i % 2,
    hand: [hx, hy], held: { to: [tx, ty], c: '#ffda96' },
    on: P => {
      if (cut && k > 0.6) {
        P(hx + 2, hy - 2, 1, 5, '#96623c'); P(hx, hy, 2, 1, '#b68041');
      } else {
        P(hx, hy - 1, 5, 1, '#ad7236'); P(hx + 2, hy, 1, 3, '#72462b');
      }
    }
  }, look));
}

PLACE_SCENES.land_arena_old = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = arenaFacts(), SE = E.season, sun = sceneSun, night = sky.night;
  const stone = '#d8d2c0', stoneL = '#f0e8d6', stoneD = '#b5aa94', stoneDD = '#8f8876', green = ['#6f9a48', '#7a9446', '#8a8444', '#7a785a'][SE];
  const FOOT = ARENA_FOOT, POD = ARENA_ROWS[0];
  const { scn } = landHere(OLD_ARENA.name);
  // what the place remembers while it is looked at: the last fight just called for (showT; showAll: with every man), a day's training just begun (trainT)
  if (scn) { if (scn.openWas === true && f.held && scn.showT === undefined) { scn.showT = T; scn.showAll = !!(scn.told && /whole day of games/.test(scn.told.html)); } if (scn.usedWas === false && f.used) scn.trainT = T; }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const showU = scn && scn.showT !== undefined ? T - scn.showT : 99, trainU = scn && scn.trainT !== undefined ? T - scn.trainT : 99, sparring = (showU > 3.2 && showU < 12) || (trainU > 3.2 && trainU < 12), showAll = !!(scn && scn.showAll);
  // ---- the far side of the ring: the wall round the sand, the rows of seats going up and back from it, and the gallery over them ----
  // (all of it stands on the sand along one line, and nobody walks behind it)
  E.stands(FOOT, { deep: 3 });
  // The foot still belongs to the wall when the seats are laid down from a kept picture.
  R(0, FOOT - 2, 590, 2, '#816552');
  landKept(E, 'arena|' + sun + '|' + SE, 22, FOOT - 22, R => {
    const leaf = SE === 3 ? null : green;
    oldGallery(R, sun, leaf); oldSeats(R, sun, leaf); oldPodium(R, leaf);
    if (leaf) {
      for (const x of [36, 87, 142, 178, 255, 334, 491, 536]) oldIvy(R, x, oldRow(x, ARENA_RIM), 11 + x % 9, leaf);
      oldIvy(R, 219, ARENA_ROWS[4], 12, leaf);
    }
    oldPier(R, 388, 56, 1, sun, leaf); oldPier(R, 452, 74, -1, sun, leaf);
    oldFig(R, SE, sun);
    for (const x of [72, 520]) oldGate(R, x, sun, leaf);
    oldBox(R, sun, leaf);
    for (const [sx, whole] of [[248, 1], [342, 0]]) { const sy = POD, bronze = '#6a9180', brL = '#93b8a6', brD = '#47685a';      // a statue of bronze gone green either side of the box, on the wall round the sand: one has kept its head
      R(sx - 3, sy - 5, 7, 5, stone); R(sx - 3, sy - 5, 7, 1, stoneL); R(sx + 3, sy - 4, 1, 4, stoneD); R(sx - 4, sy - 1, 9, 1, stoneD);
      R(sx - 2, sy - 16, 5, 11, bronze); R(sx - 2, sy - 16, 1, 11, brL); R(sx + 2, sy - 15, 1, 10, brD); R(sx - 3, sy - 14, 1, 5, bronze); R(sx + 3, sy - 14, 1, 4, brD); R(sx, sy - 10, 1, 5, brD);
      if (whole) { R(sx - 1, sy - 19, 3, 3, bronze); R(sx + 1, sy - 18, 1, 2, brD); } else R(sx - 1, sy - 17, 2, 1, brD); }
  });
  if (f.held && showU >= 15) {
    oldPalm(R, 294, ARENA_BOX - 6);
    R(292, ARENA_BOX - 8, 6, 3, '#aa6333'); R(292, ARENA_BOX - 8, 6, 1, '#ffda75');
  }
  if (night < 0.5 && wx.rain < 0.3) landFaint(E, landBy(night, 0.5), () => { [[268, ARENA_BOX - 38, 1], [274, ARENA_BOX - 38, -1], [287, ARENA_BOX - 38, 1], [323, ARENA_BOX - 14, -1], [391, 54, 1], [456, 72, -1]].forEach(([px, py, d], i) => { const peck = Math.sin(T * 1.3 + i * 2.1) > 0.6 && Math.sin(T * 9 + i) > 0 ? 1 : 0; R(px - 1, py - 2, 3, 2, '#7d8088'); R(px - d * 2, py - 1, 1, 1, '#6a6d75'); R(px + d, py - 3 + peck, 1, 1, '#5d6068'); R(px, py - 2, 1, 1, '#9a9da6'); }); });      // pigeons, on what is left of the box and on the two piers
  if (f.quiet) {
    landLimb(R, 242, FOOT - 4, 247, FOOT - 23, 2, 1, '#795031');
    R(239, FOOT - 6, 6, 3, '#b5782b'); R(238, FOOT - 4, 8, 4, '#e2b456');
    for (let i = 0; i < 4; i++) R(238 + i * 2, FOOT - 3, 1, 3, '#ae7737');
    R(239, FOOT - 6, 6, 1, '#553523');
  }
  // a goat that has got in among the seats; and swallows, that never left
  if (night < 0.6 && SE !== 3) landFaint(E, landBy(night, 0.6), () => E.animal('goat', 164, ARENA_ROWS[2], 1, { c: '#b08a5c', seed: 3, graze: Math.sin(T * 0.3) <= 0.1 }));      // the goat that has the seats to itself
  E.stands();
  if (night < 0.5 && wx.rain < 0.3) landFaint(E, landBy(night, 0.5), () => { for (let q = 0; q < 4; q++) { const an = T * (0.5 + q * 0.07) + q * 1.7, sx = 295 + Math.cos(an) * (170 - q * 30), sy = 26 + Math.sin(an * 2) * 10 + q * 4, wg = Math.sin(T * 16 + q) > 0 ? 1 : 0; R(sx, sy, 2, 1, '#2a2a33'); R(sx - 2, sy - wg, 2, 1, '#3a3a44'); R(sx + 2, sy - wg, 2, 1, '#3a3a44'); } });
  // ---- the sand ----
  E.bare(() => landKept(E, 'old-sand|' + SE + '|' + sun + '|' + f.end, FOOT - 6, 56, put => oldSand(put, f, sun, SE, green)));
  // stones of the ring, lying on the sand where they came down: the drum of a column and two blocks by the east end, and a block by the west
  E.stands(158); R(556, 157, 30, 2, 'rgba(0,0,0,.18)'); R(558, 149, 14, 9, stone); R(558, 149, 14, 2, stoneL); R(558, 156, 14, 2, stoneD); for (let q = 0; q < 4; q++) R(561 + q * 3, 151, 1, 5, stoneD); R(570, 150, 2, 7, '#e9e3d1'); R(571, 152, 1, 3, stoneD);
  R(575, 152, 9, 6, '#cfc8b4'); R(575, 152, 9, 1, stoneL); R(583, 153, 1, 5, stoneDD); if (SE !== 3) { R(573, 155, 1, 3, green); R(556, 155, 1, 3, green); } E.stands();
  E.stands(154); R(10, 153, 14, 2, 'rgba(0,0,0,.18)'); R(12, 148, 10, 6, '#cfc8b4'); R(12, 148, 10, 1, stoneL); R(21, 149, 1, 5, stoneDD); R(14, 151, 3, 1, stoneD); E.stands();
  for (const px of [151, 441]) { E.stands(166); R(px - 5, 165, 11, 2, 'rgba(0,0,0,.2)'); R(px - 3, 150, 6, 16, '#c9c2ae'); R(px - 3, 150, 2, 16, '#e8e2d2'); R(px + 2, 150, 1, 16, stoneDD); R(px - 4, 149, 8, 2, stoneD); R(px - 1, 155, 2, 2, '#6e757c'); } E.stands();      // the two posts men were tied to
  for (let i = 0; i < 40; i++) { const k = i / 40, px = -6 + k * 124, py = 182 - Math.sin(k * Math.PI) * 2; R(px, py, 6, 2, 'rgba(160,140,96,.4)'); }
  if (SE !== 3 && night < 0.5 && !(wx.rain > 0.3)) landFaint(E, landBy(night, 0.5), () => { [[198, POD], [474, POD]].forEach(([lx, ly], i) => { const d = i % 2 ? 1 : -1; R(lx - 3, ly - 1, 6, 1, '#6a7a4a'); R(lx + d * 3, ly - 1, 2, 1, '#7a8a5a'); R(lx - d * 6, ly - 1, 3, 1, '#5a6a3e'); }); });      // lizards, on the warm stone
  if ((wx.gust || 0) > 0.15 && !(wx.rain > 0.3) && E.snow < 0.03) { const g = wx.gust, a = 0.12 + g * 0.3; for (let q = 0; q < 7; q++) { const wxp = ((T * (50 + q * 9) + q * 97) % 660) - 30, wy = FOOT + 6 + ((q * 23) % 42) + Math.round(Math.sin(T * 2 + q) * 2); R(wxp, wy, 12, 1, 'rgba(255,246,216,' + a.toFixed(2) + ')'); R(wxp + 6, wy - 1, 8, 1, 'rgba(255,246,216,' + (a * 0.6).toFixed(2) + ')'); } }      // sand, going over the floor before the wind
  E.wet(FOOT + 2);
  if (E.snow > 0.03) { ctx.globalAlpha = 0.7 * E.snow; R(0, FOOT + 1, 590, 190 - FOOT - 1, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], hp = arenaHirpus(f, T), hL = { tunic: '#b8b0a0', skin: '#c9966c', hair: '#e8e2d2' };
  if (hp) { const x = Math.round(hp.x), y = Math.round(hp.y); people.push([hp.box ? ARENA_FOOT + 1 : y, () => {      // (up in the box he is painted after the ring, which he would else be behind)
    const up = hp.raise ? 10 : 0, wv = Math.sin(T * 5) > 0 ? 2 : 0;
    (hp.box ? E.P0 : E.P)(x, y, hp.d, Object.assign({ staff: 1, moving: hp.moving, walk: hp.walk }, hp.broom ? { item: 'broom', sweep: hp.sweep } : {},
      hp.palm ? { hand: [7, -21 - up], on: P => oldPalm(P, 8, -18 - up) } : hp.call && sparring ? { hand: [5, -32 - wv] } : null, hL));
  }]); }
  if (f.errand && !landWaiting(E, people, f.errand) && f.errand.kind === 'errand_fight') people.push([182, () => { E.shut(486, 173, 533, 178); landSpar(E, 494, 176, 1, { tunic: '#4a4a4a', skin: TOWN_SKINS[2], hair: '#1e1612' }, 0); landSpar(E, 524, 176, -1, { tunic: '#5a3a2a', skin: TOWN_SKINS[0], hair: '#3a2a1c' }, 1); E.P(540, 184, -1, { tunic: '#6a5a3a', skin: TOWN_SKINS[1], hair: '#2a1c14', item: 'staff' }); }]);      // whoever has to be fought: at practice on the sand, as if it were theirs (the two at it are never still: the ground between them is shut, and nobody walks through their swords)
  people.push(...landParty(E, { from: 0, graze: true, mule: [44, 172], lanista: [112, 180],
    pose: (x, y, d, look) => {
      const last = showU < 14 && !showAll, i = oldPlace(x, y, last);
      if (last && (i < 0 || i >= 2)) E.P(x, y, d, look);
      else oldPractice(E, x, y, d, look, Math.max(0, i), sparring);
    },
    at: [[92, 178], [76, 185], [60, 179], [100, 188], [48, 186], [84, 172], [68, 170], [36, 180]], rest: null }));
  E.byDepth(people);
  landShown(E, OLD_ARENA.name, f);
} };

// =====================================================================================================
// THE OLD ARCH
// In the Home Fields, astride the road to the town: raised for a victory nobody now remembers, a trophy of green
// bronze on top of it and names cut in it as high as a man can reach. A traveller sits in its shade. What the giver
// of the last games buried is under it: the place to dig is marked, the school digs, and what comes up is seen beside
// the hole. Afterwards there is a patch of fresh earth in the road. The school reads the names when it is told to.
// =====================================================================================================
const ARCH = { name: $t('lands.ARCH.name.the_old_arch') };
const ARCH_DIG = [[286, 176, 1], [316, 176, -1], [270, 184, 1], [332, 184, -1], [254, 176, 1], [348, 176, -1], [300, 188, 1], [238, 184, 1]];      // (where the men stand to dig, and to watch it dug)
const ARCH_READ = [[246, 166, -1], [262, 170, -1], [338, 166, 1], [354, 170, 1], [230, 170, 1], [370, 170, -1], [278, 172, -1], [322, 172, 1]];      // (and where each reads what is cut in it)
function archFacts() {
  const t = (wildMap().tales || {}).sweeper || { step: 0 }, sites = landSites(ARCH.name);
  return { t, dug: t.step > 1 || (!!t.done && t.step >= 1), asked: !!t.asked, used: landUsed(ARCH.name),
    ...landFolk(sites) };
}
LAND_SCENES[ARCH.name] = { key: 'land_arch', facts: archFacts,
  // the road and the grass before it: the two piers, the lamps, the traveller and an open hole are gone round
  walk: { top: 146, foot: 188, start: [150, 182],
    // (digging: round the hole until what is in it has been dealt with. Reading the names: at the piers, for a while.)
    rest(f) { const sc = landOn(); if (!sc) return null; const pe = G.pendingEvent, now = sceneClock();
      if (sc.hole && ((pe && landShows(pe)) || sc.told)) return ARCH_DIG;
      return sc.readT !== undefined && (sc.readEnd === undefined || now < sc.readEnd) ? ARCH_READ : null; } },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.dig_where_the_old_man_said'), box: [286, 160, 314, 180], at: [276, 180], mark: [300, 150], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [470, 132, 548, 186] : [196, 166, 224, 186], at: f.errand.kind === 'errand_fight' ? [456, 182] : [226, 184], mark: f.errand.kind === 'errand_fight' ? [492, 128] : [210, 156], go: () => landMeet(f.errand) });
    out.push({ id: 'names', name: $t('lands.spots.name.the_names'), box: [236, 104, 272, 152], look: f.asked ? $t('lands.spots.look.legions_consuls_and_under_them') : $t('lands.spots.look.legions_consuls_and_under_them_2') });
    out.push({ id: 'words', name: $t('lands.spots.name.the_inscription'), box: [250, 38, 350, 56], look: $t('lands.spots.look.raised_for_a_victory_nobody_now') });
    out.push({ id: 'trophy', name: $t('lands.spots.name.the_trophy'), box: [284, 8, 316, 36], look: $t('lands.spots.look.a_trophy_of_arms_in_bronze_gone') });
    out.push({ id: 'traveller', name: $t('lands.spots.name.the_traveller'), box: [388, 138, 412, 176], look: $t('lands.spots.look.he_has_his_boots_off_and_his') });
    if (f.dug) out.push({ id: 'earth', name: $t('lands.spots.name.the_turned_earth'), box: [286, 162, 314, 176], look: $t('lands.spots.look.three_paving_stones_put_back') });
    out.push({ id: 'town', name: $t('lands.spots.name.the_town'), box: [278, 100, 322, 124], look: $t('lands.spots.look.the_east_gate_through_the_arch') });
    out.push(landWayOut());
    return out;
  } };

// The town gate stays in the middle of the opening from the far end
// of the paved road. The towers are a little lighter than the arch.
function archTown(R, sun) {
  const tile = '#ad5d44', lit = '#d58256', stone = '#dbbf91';
  for (const [x, y, w] of [[269, 105, 10], [278, 102, 11], [289, 99, 8], [310, 101, 13], [323, 104, 11]]) {
    R(x, y, w, 9, '#bea282'); R(x - 1, y, w + 2, 2, tile);
    R(x + 1, y - 1, w - 2, 1, lit); R(x + 3, y - 2, w - 6, 1, lit);
    R(x + 3, y + 3, 2, 3, '#856450');
  }
  R(265, 109, 70, 13, '#bc9873'); R(265, 109, 70, 1, '#f2dbad');
  R(265, 111, 70, 1, '#9e7c5f');
  for (let x = 265; x < 334; x += 4) {
    R(x, 107, 2, 2, stone); R(x, 115, 1, 4, '#957254');
  }
  R(289, 105, 22, 17, stone); R(289, 104, 22, 2, tile); R(293, 103, 14, 1, lit);
  R(293, 113, 14, 9, '#987253'); R(294, 111, 12, 11, '#987253');
  R(295, 113, 10, 9, '#4d3c39'); R(297, 111, 6, 2, '#4d3c39');
  for (const x of [282, 310]) {
    R(x, 100, 8, 22, '#ad8262'); R(x + (sun > 0 ? 0 : 3), 100, 5, 22, stone);
    R(x - 1, 101, 10, 2, '#927457'); R(x - 1, 100, 10, 1, '#ebd1a4');
    R(x + 3, 105, 2, 4, '#866951'); R(x + 3, 114, 1, 3, '#917154');
    for (let j = 0; j < 3; j++) R(x + j * 3, 98, 2, 2, '#d1b891');
  }
}

// The paving broadens stone by stone. Two ruts cut across the joints.
function archRoad(R, sun) {
  const tones = ['#b4a083', '#c3b296', '#cdbca0', '#baa88d'];
  for (let y = 122, row = 0; y < 190; row++) {
    const h = Math.min(190 - y, 1 + Math.floor((y - 122) / 7)), bars = 4 + row % 2;
    for (let j = 0; j < h; j++) {
      const u = (y + j - 122) / 68, w = 4 + Math.round(54 * u);
      R(298 - w, y + j, w * 2 + 4, 1, '#917a60');
      for (let i = 0; i < bars; i++) {
        const x = 300 - w + Math.round(i * 2 * w / bars), next = 300 - w + Math.round((i + 1) * 2 * w / bars);
        const c = tones[Math.floor(wildHash(i, row, 2810) * 4)];
        R(x, y + j, next - x, 1, !j && h > 2 ? '#e2cfaa' : c);
        if (h > 2) R(x, y + j, 1, 1, '#9c896e');
      }
      for (const d of [-1, 1]) {
        const rut = 300 + Math.round(w * d * 0.47);
        R(rut - 1, y + j, u > 0.38 ? 3 : 1, 1, 'rgba(82,53,32,.24)');
        R(rut + sun * 2, y + j, 1, 1, 'rgba(255,232,194,.32)');
        R(300 + d * w - 1, y + j, 2, 1, '#cfb58c');
      }
    }
    y += h;
  }
  for (let i = 0; i < 45; i++) {
    const y = 137 + i * 7 % 52, w = (y - 122) * 0.75;
    R(300 + Math.round((wildHash(i, 1, 2811) * 2 - 1) * w), y, 1 + i % 3, 1, i % 2 ? '#a58f76' : '#dfcbab');
  }
}

function archPine(R, x, y, r, sun, snow) {
  const bark = '#664730', deep = '#273c31', tip = snow ? '#687f62' : '#708e4a';
  R(x - 2, y, 4, 123 - y, '#4a3529'); R(x - sun, y, 1, 123 - y, '#a97748');
  for (const d of [-1, 1]) {
    landLimb(R, x, y + 15, x + d * Math.round(r * 0.67), y, 3, 1, bark);
    landLimb(R, x + 4 * d, y + 10, x + 6 * d, y, 2, 1, bark);
  }
  for (const [dx, dy, w] of [[0, 1, 1], [-0.68, -1, 0.59], [0.58, -3, 0.69], [-0.15, -6, 0.73]]) {
    const cx = x + Math.round(dx * r), cy = y + dy, a = Math.round(w * r), b = Math.round(r / 4);
    landBlob(R, cx, cy, a, b, deep);
    landBlob(R, cx - sun, cy - 2, a - 1, b - 1, '#36593a');
    landBlob(R, cx - 2 * sun, cy - 3, a - 2, b - 2, '#54763c');
    for (let i = 0; i < 9; i++) {
      const px = cx - a + Math.round(i * (a - 1) / 4), py = cy - 2 - (i * 3 + a) % 4;
      R(px, py, 3, 2, i % 3 ? tip : '#405b38');
      if (snow && i % 2) R(px, py - 1, 4, 1, '#d1dbcf');
    }
  }
}

function archFields(R, season, sun, grass) {
  R(0, 122, 590, 68, grass);
  for (let i = 0, x = 0; x < 590; i++) {
    const w = 46 + (i * 37) % 50;
    const crop = [['#9cae52', '#c6ad4d', '#ad8442', '#998669'], ['#6f9440', '#d2b95a', '#7a6a44', '#75705a'], ['#986a47', '#8a9a46', '#905938', '#807456']][i % 3][season];
    R(x, 122, w, 10, crop);
    for (let j = 2; j < w; j += 6) {
      R(x + j, 125, 1, 3, 'rgba(64,52,22,.2)'); R(x + j - 1, 128, 1, 3, 'rgba(64,52,22,.2)');
    }
    R(x, 122, 1, 9, 'rgba(40,30,10,.18)'); x += w;
  }
  for (const [x, y, r] of [[118, 92, 20], [494, 86, 24], [548, 98, 16]]) archPine(R, x, y, r, sun, season === 3);
  const hedge = ['#536e37', '#516332', '#73502c', '#5e584b'][season];
  for (let x = 0; x < 590; x += 4) {
    const h = Math.round(wildHash(x, 2, 2801) * 4);
    R(x, 119 - h, 4, 5 + h, hedge); R(x - 1, 118 - h, 4, 2, shade(hedge, 1.35));
    R(x, 123, 3, 1, shade(hedge, 0.72));
  }
  archTown(R, sun);
  archRoad(R, sun);
}

// The trophy has a helmet with its crest turned to one side, a hollow
// coat and two shields hung on a crossbar. The rims are still bright.
function archTrophy(R, sun) {
  const dark = '#42332a', bronze = '#a2632a', gold = '#e3a749', light = '#ffdf84', green = '#377464', patina = '#68a381';
  R(298, 12, 4, 20, dark); R(299 - sun, 15, 2, 16, bronze);
  R(285, 13, 30, 3, dark); R(285, 13, 30, 1, gold);
  R(290, 31, 20, 2, dark); R(293, 29, 14, 2, green); R(293, 29, 14, 1, gold);
  for (const d of [-1, 1]) {
    const x = 289 + (d + 1) * 11;
    landBlob(R, x, 20, 6, 9, dark); landBlob(R, x, 20, 5, 8, gold);
    landBlob(R, x, 20, 4, 7, green); landBlob(R, x - sun, 19, 3, 6, patina);
    R(x - 1, 14, 2, 13, green); R(x + sun * 3, 21, 1, 4, patina); R(x - 4, 19, 8, 2, bronze);
    landBlob(R, x, 20, 3, 3, dark); landBlob(R, x, 20, 2, 2, gold);
    R(x - sun, 19, 1, 1, light); R(x - sun * 5, 17, 1, 5, light);
  }
  R(294, 12, 12, 7, dark); R(295, 19, 10, 8, dark);
  R(295, 13, 10, 5, bronze); R(296, 18, 8, 4, green);
  for (const x of [295, 300]) {
    R(x, 14, 5, 3, gold); R(x + 1, 13, 3, 1, light);
    R(x + (sun > 0 ? 0 : 2), 15, 3, 2, bronze);
    R(x + 1, 17, 2, 2, patina);
  }
  R(295, 21, 10, 1, light);
  for (let x = 295; x < 305; x += 2) R(x, 23, 1, 4, x % 4 === 1 ? patina : gold);
  R(296, 3, 10, 3, dark); R(298, 2, 6, 2, bronze); R(298, 2, 6, 1, gold);
  R(304, 4, 4, 2, green); R(306, 6, 3, 2, patina);
  R(295, 7, 10, 5, dark); R(296, 5, 8, 3, green);
  R(297, 5, 5, 2, patina); R(297, 5, 3, 1, light); R(295, 8, 10, 1, light);
  R(299, 9, 2, 2, gold); R(296, 10, 2, 3, patina); R(302, 10, 2, 3, green);
}

// A name low on the left pier. Until Hirpus points it out it is
// as hard to tell from a distance as any of the other names.
function archNames(R, x, asked) {
  for (let r = 0; r < 9; r++) {
    const y = 101 + r * 5, len = 4 + Math.floor(4 * wildHash(x, r, 2820));
    for (let i = 0; i < len; i++) {
      const a = x - len * 2 + i * 4, k = Math.floor(wildHash(i, x + r, 2812) * 7);
      const b = r < 3 ? y : y + k % 2, c = r < 3 ? '#8c7460' : '#a08b73';
      if (r > 2 && k === 2) continue;
      R(a, b, 1, 3, c); R(a + 1, b + k % 3, 2, 1, c);
      if (k < 3) R(a + 2, b, 1, 3, c);
      if (k === 4) R(a - 1, b + 2, 1, 1, c);
      R(a, b + 3, 2, 1, '#e4d4b7');
    }
  }
  if (!asked) return;
  // SAGARIS
  R(x - 14, 140, 28, 7, '#dfc9a2');
  archCut(R, x - 13, 141, ['111.010.111.010.110.111.111', '100.101.100.101.101.010.100',
    '111.111.101.111.110.010.111', '001.101.101.101.101.010.001', '111.101.111.101.101.111.111']);
}

function archCut(R, x, y, cut) {
  for (let j = 0; j < cut.length; j++) for (let i = 0; i < cut[j].length; i++) if (cut[j][i] === '1') {
    R(x + i, y + j + 1, 1, 1, '#fff0c8'); R(x + i, y + j, 1, 1, '#624333');
  }
}

function archPier(R, x, sun, asked) {
  const edge = '#fff1cf', face = '#e6d6b8', mid = '#c8b599', low = '#957c66', deep = '#675246';
  R(x - 18, 86, 36, 74, mid); R(x - 14, 94, 28, 54, '#d8c6aa');
  for (let y = 98; y < 148; y += 10) R(x - 14, y, 28, 1, '#bea88f');
  archNames(R, x, asked);
  for (const d of [-1, 1]) {
    const a = x + d * 16;
    R(a - 2, 88, 4, 61, d === sun ? low : face); R(a - sun, 90, 1, 59, d === sun ? mid : edge);
    R(a + sun, 90, 1, 59, d === sun ? deep : low);
    R(a - 2, 90, 4, 4, low);
    for (let y = 105; y < 149; y += 14) R(a - 2, y, 4, 1, '#aa9077');
  }
  for (const [y, w, h, c] of [[86, 19, 6, low], [85, 21, 3, face], [85, 21, 1, edge], [89, 19, 1, mid],
    [148, 19, 2, face], [150, 19, 1, deep], [151, 20, 2, mid], [153, 21, 7, low], [153, 21, 1, edge], [159, 21, 1, deep]]) {
    R(x - w, y, w * 2, h, c);
  }
  R(x - 18 - 3 * sun, 154, 36, 4, mid);
  R(x - 19, 154, 1, 5, low); R(x + 4, 154, 1, 5, low);
  for (let i = 0; i < 20; i++) R(x - 17 + i * 13 % 33, 93 + i * 23 % 46, 1 + i % 3, 1, i % 2 ? '#c1a889' : face);
}

// The joints run out from the centre of the curve. The dark band
// below them is the inside of the vault, seen from the road.
function archVault(R, sun) {
  const edge = '#fff1cf', face = '#e6d6b8', mid = '#c8b599', low = '#957c66', deep = '#675246';
  const span = (r, y) => Math.round(Math.sqrt(Math.max(0, r * r - (86 - y) ** 2)));
  for (const d of [-1, 1]) {
    const x = 300 + 46 * d;
    for (let y = 57; y < 85; y++) {
      const line = (a, b, c) => { if (b > a) R(300 + (d < 0 ? -b : a), y, b - a, 1, c); };
      const w = span(28, y), inner = span(28, y - 6), outer = span(37, y);
      line(inner, w, d === sun ? low : deep);
      line(w, outer, face); line(w, w + 2, mid); line(w + 2, w + 3, edge);
      line(outer, 64, mid); line(outer, outer + 1, low); line(outer + 1, outer + 2, edge);
      if (y % 7 === 0) line(outer + 2, 64, '#b49c80');
    }
    for (let j = 1; j < 6; j++) {
      const a = j * Math.PI / 12, dx = d * Math.sin(a), dy = Math.cos(a);
      for (let r = 28; r < 37; r++) {
        const q = Math.round(300 + dx * r), y = Math.round(86 - dy * r);
        if (y >= 58) { R(q - sun, y, 1, 1, edge); R(q, y, 1, 1, low); }
      }
    }
    R(x - 18, 60, 36, 3, low); R(x + 16 * sun - 2, 63, 4, 22, low);
    R(x - 16 * sun - 1, 63, 2, 22, edge);
    landBlob(R, x, 74, 10, 10, low); landBlob(R, x, 73, 9, 9, face);
    landBlob(R, x, 73, 8, 8, '#a45135'); oldWreath(R, x, 76);
  }
  R(232, 35, 136, 22, face); R(232, 36, 136, 3, low);
  R(228, 33, 144, 3, mid); R(228, 33, 144, 1, edge);
  R(228, 56, 144, 4, mid); R(228, 56, 144, 1, edge);
  for (let x = 232; x < 368; x += 4) R(x, 37, 2, 2, mid);
  for (const x of [234, 352]) {
    R(x, 40, 14, 15, low); R(x + 1, 41, 13, 14, mid);
    for (let j = 0; j < 3; j++) {
      R(x + 3 + j * 3, 42, 2, 11, face); R(x + 3 + j * 3, 42, 1, 10, edge);
    }
  }
  R(250, 40, 100, 15, low); R(251, 41, 99, 14, '#d6bf9c'); R(250, 54, 100, 1, edge);
  // The Senate and people, a few letters of the victory and no victor.
  archCut(R, 255, 42, ['111.111.010.110', '100.101.101.101', '111.111.101.110', '001.100.111.101', '111.100.011.101']);
  archCut(R, 290, 42, ['101.111.111.111.010', '101.010.100.010.101', '101.010.100.010.101', '101.010.100.010.001', '010.111.111.010.010']);
  for (let i = 0; i < 23; i++) {
    const x = 254 + 4 * i, k = Math.floor(wildHash(i, 0, 2802) * 7);
    if (i > 1 && i < 21 && k > 1) { R(x, 49, 1, 3, low); R(x, 49 + k % 3, 3, 1, low); }
    if (((i > 4 && i < 8) || i > 14) && k < 4) { R(x, 42 + k, 1, 4 - k, low); R(x, 42 + k, 3, 1, low); }
  }
  for (let i = 0; i < 32; i++) {
    const x = (i % 2 ? 307 : 269) + i * 7 % (i % 2 ? 38 : 20);
    R(x, 42 + i * 3 % 11, 2 + i % 3, 1, i % 3 ? mid : face);
  }
  for (let i = 0; i < 9; i++) {
    const w = 6 - Math.floor(i / 3);
    R(300 - w, 57 + i, w * 2, 1, low); R(301 - w, 57 + i, w * 2 - 2, 1, face);
  }
  R(296, 65, 8, 1, deep); R(297, 66, 6, 1, low); R(297, 58, 6, 2, edge); R(299, 60, 2, 4, '#b18049');
  archTrophy(R, sun);
}

function archDig(E, hole) {
  const R = E.R;
  function slab(x, y, w) {
    R(x, y, w, 4, '#77604b'); R(x, y, w - 1, 3, '#c7ae88');
    R(x + 1, y, w - 2, 1, '#e9d7ab'); R(x + w - 2, y + 2, 2, 1, '#9f8668');
  }
  if (hole) {
    E.shut(291, 166, 322, 175);
    E.bare(() => {
      landBlob(R, 306, 170, 16, 5, '#8c5c3b'); landBlob(R, 306, 170, 14, 4, '#503228');
      landBlob(R, 306, 171, 12, 3, '#271b18');
      for (let i = 0; i < 7; i++) R(294 + 3 * i, 166, 2, 1 + i % 3, '#67402a');
      slab(280, 165, 12); slab(283, 169, 10); slab(290, 173, 9);
    });
    E.stands(174);
    landBlob(R, 330, 170, 12, 4, '#744227');
    for (const [x, y, w] of [[325, 168, 6], [334, 169, 7], [330, 166, 7]]) {
      landBlob(R, x, y, w, 4, '#915432'); landBlob(R, x - 1, y - 1, w - 1, 3, '#aa6d43');
      R(x - 3, y - 3, 3, 1, '#d19762'); R(x + 1, y, 2, 1, '#774631');
    }
    E.stands();
  } else E.bare(() => {
    landBlob(R, 303, 170, 16, 5, '#935b36');
    for (let i = 0; i < 26; i++) R(287 + i * 5 % 31, 165 + i * 7 % 11, 2, 1, i % 3 ? '#b47949' : '#774831');
    slab(290, 168, 10); slab(301, 166, 12); slab(303, 171, 10);
  });
}

// The palm here is the one held up at the rail of the old arena.
function archFind(R) {
  // It leans away from the last man watching the dig, so he
  // does not stand between the whole prize and the road.
  oldPalm((x, y, w, h, c) => {
    for (let i = 0; i < h; i++) R(x + Math.max(0, Math.round((168 - y - i) / 2)), y + i, w, 1, c);
  }, 350, 170);
  landBlob(R, 343, 167, 5, 5, '#452b20'); R(339, 164, 7, 6, '#794426');
  R(341, 162, 4, 6, '#a16037'); R(340, 160, 6, 2, '#6e3c22'); R(340, 162, 6, 1, '#d5a35f');
  for (const [x, y] of [[344, 168], [346, 170], [341, 171], [344, 172], [347, 167]]) {
    R(x, y, 3, 2, '#7e8490'); R(x, y, 2, 1, '#fffdf1');
  }
}

PLACE_SCENES.land_arch = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = archFacts(), SE = E.season, sun = sceneSun, night = sky.night;
  const stone = '#d8d2c0', stoneL = '#f0e8d6', stoneD = '#b5aa94', stoneDD = '#8f8876', grass = ['#7fa24a', '#8c9a46', '#8d8644', '#7d7c58'][SE], grassD = shade(grass, 0.8), grassL = shade(grass, 1.16);
  const { scn, me, nearTo } = landHere(ARCH.name);
  const pe = G.pendingEvent, staged = !!pe && !!scn && landShows(pe);
  if (scn) { if (staged) scn.hole = true; if (scn.usedWas === false && f.used) { scn.readT = T; scn.readEnd = undefined; }
    if (scn.readT !== undefined && scn.readEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.readT > 9) scn.readEnd = T + 7; } }
  if (scn) scn.usedWas = !!f.used;
  const hole = !!(scn && scn.hole), digging = hole && (staged || !!(scn && scn.told)), found = hole && !!(scn && scn.told);
  // ---- the fields, the hedge, and the town at the end of the road ----
  E.bare(() => landKept(E, 'arch-fields|' + SE + '|' + sun, 60, 130, put => archFields(put, SE, sun, grass)));
  landLea(E, 132, 190, { seed: 51, flowers: false });
  for (let i = 0; i < 220; i++) { const gx = (i * 97 + 13) % 588, gy = 134 + Math.round(wildHash(i, 8, 55) * 54), k = (gy - 122) / 68; if (Math.abs(gx - 300) < 6 + k * 54) continue; R(gx, gy - 1, 1, 2 + (i % 7 === 0 ? 1 : 0), i % 3 ? grassD : grassL); }
  if (SE === 0) for (let i = 0; i < 50; i++) { const gx = (i * 131 + 40) % 586, gy = 138 + Math.round(wildHash(i, 7, 50) * 49); if (Math.abs(gx - 300) > 70) R(gx, gy, 1, 1, i % 3 ? '#f4f0e0' : '#f2e08a'); }
  landAir(E, 122);
  E.wet(122);
  if (E.snow > 0.03) { ctx.globalAlpha = 0.75 * E.snow; R(0, 122, 590, 68, '#eef3f9'); ctx.globalAlpha = 1; }
  E.stands(178); R(138, 170, 30, 8, stoneD); R(138, 170, 30, 2, stoneL); landBlob(R, 168, 174, 3, 4, stone); R(140, 178, 28, 1, 'rgba(0,0,0,.2)');                                          // a drum of a column, that never went up
  E.stands(176); R(430, 164, 7, 12, stone); R(430, 164, 2, 12, stoneL); R(429, 163, 9, 2, stoneD); R(432, 168, 3, 1, stoneDD); R(432, 171, 3, 1, stoneDD); E.stands();                                 // a milestone
  // ---- the arch ----
  // (each pier stands at its foot and goes back to the top of the ground: the way between them, under the arch, is open, and whoever goes through it is behind what is over him)
  E.shade(233, 160, 42); E.shade(325, 160, 42); landCast(E, 236, 160, 36, 124); landCast(E, 328, 160, 36, 124);
  for (const x of [254, 346]) {
    E.stands(160, { deep: 14 });
    archPier(R, x, sun, x === 254 && f.asked);
    E.stands();
  }
  const creeper = ['#56813f', '#657f37', '#a26035', '#796a4a'][SE];
  landKept(E, 'arch-vault|' + SE + '|' + sun, 0, 85, put => {
    archVault(put, sun);
    oldIvy(put, 238, 34, 14, creeper); oldIvy(put, 360, 58, 13, creeper);
  });
  for (const x of [237, 268, 332, 363]) {
    R(x, 150, 1, 4, creeper); R(x + 1, 152, 2, 2, grassL);
  }
  // crows on it: off when anybody comes under the arch
  if (night < 0.5 && wx.rain < 0.5) landFaint(E, landBy(night, 0.5), () => { { const V = scn ? (scn.crows || (scn.crows = { up: false, t: -99, last: -99 })) : { up: false, t: -99, last: -99 }, by = nearTo(300, 172, 56) || digging;
    if (scn) { if (by) { V.last = T; if (!V.up) { V.up = true; V.t = T; } } else if (V.up && T - V.last > 5) { V.up = false; V.t = T; } }
    const k = clamp((T - V.t) / 1.3, 0, 1), a = V.up ? k : 1 - k;
    [[250, 32, 118, 80], [346, 32, 494, 74]].forEach(([sx, sy, tx, ty], i) => { const fly = a > 0 && a < 1, x = Math.round(sx + (tx - sx) * a + (fly ? Math.sin(a * 6 + i) * 10 : 0)), y = Math.round(sy + (ty - sy) * a - (fly ? Math.sin(a * Math.PI) * 18 : 0)), d = i ? -1 : 1;
      if (fly) {
        const rise = Math.round(4 * Math.sin(T * 14 + i));
        R(x - 3, y, 7, 2, '#1c1c22'); R(x - 4 * d, y - 1, 2, 2, '#1c1c22');
        for (const side of [-1, 1]) landLimb(R, x, y, x + side * 6, y - rise, 3, 1, '#292733');
      } else {
        R(x - 1, y - 1, 3, 2, '#42352e'); R(x - 3, y - 4, 6, 4, '#1c1c22');
        R(x + d * 3 - 2, y - 6, 4, 4, '#1c1c22'); R(x + d * 5 - 1, y - 5, 3, 1, '#49392a');
        R(x - 2 - d, y - 4, 4, 1, '#535467'); R(x - d * 4 - 1, y - 3, 3, 2, '#292733');
      }
    }); } });
  for (const lx of [214, 386]) { E.stands(169); R(lx - 3, 168, 8, 2, 'rgba(0,0,0,.2)'); R(lx, 142, 2, 27, '#5a4326'); R(lx, 142, 1, 27, '#7a5a34'); R(lx - 2, 139, 6, 3, '#3a2a1c'); E.lamp(lx + 1, 138, 169); E.stands(); }      // the two lamps, lit for whoever is late on the road
  // the place to dig: nothing to see until it is dug; open, with what came out of it; and put back, not quite as it was
  // (the hole is shut ground, and what was thrown out of it stands beside it; the stones lifted, and the earth when it is put back, lie flat)
  if (hole || f.dug) archDig(E, hole);
  // ---- whoever is here ----
  const people = [];
  people.push([174, () => { const x = 400, y = 174; landSitter(R, x, y, -1, { tunic: '#8a4a3a', skin: '#c9966c', hair: '#3a2a1c', turn: !!me && me.x > x + 8 && nearTo(x, y, 120) }); R(x + 8, 136, 1, 38, '#6b4f2c'); R(x - 14, 172, 5, 2, '#6b4526'); R(x - 14, 169, 3, 3, '#6b4526'); if (nearTo(x, y, 60)) { const wv = Math.sin(T * 4) > 0 ? 1 : 0; R(x - 7, 152 - wv, 2, 5, '#c9966c'); } }]);      // the traveller: his boots off, his staff against the pier, and a hand up to whoever passes
  if (found) people.push([173, () => archFind(R)]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[486, 178], [510, 184], [534, 176]])]);      // men standing across the road, who are not travellers
    else people.push([180, () => { E.bare(() => landBlob(R, 210, 178, 9, 2, '#8a6a48')); R(207, 158, 1, 20, '#7a5a2a'); R(205, 156, 5, 2, '#7a5a2a'); R(205, 174, 5, 5, '#8d9094'); }]);      // somewhere else to dig, and a spade left in it
  }
  people.push(...landParty(E, { from: 0, graze: true, mule: [56, 174], lanista: [150, 182],
    pose: (x, y, d, look) => { const at = p => Math.abs(p[0] - x) <= 3 && Math.abs(p[1] - y) <= 3, di = ARCH_DIG.findIndex(at);
      if (digging && di >= 0 && di < 2 && !found) { const dn = Math.sin(T * 5 + di * Math.PI) > 0; E.P(x, y, d, Object.assign(landSpade(dn), look)); if (dn) R(x + (d > 0 ? 10 : -11), y - 8, 2, 2, '#8a6a48'); return; }      // two of them with spades
      E.P(x, y, d, Object.assign(!digging && ARCH_READ.findIndex(at) % 3 === 0 ? { hand: [7, -31 + Math.round(Math.sin(T * 1.5 + x) * 3)] } : {}, look)); },      // (one of them follows a name with his finger)
    at: [[128, 180], [110, 187], [92, 181], [74, 188], [138, 189], [56, 184], [118, 173], [40, 188]], rest: null }));
  E.byDepth(people);
  landShown(E, ARCH.name, f);
} };

// =====================================================================================================
// THE GALLOWS
// By the road in the grass country, on a low mound, with the fort it serves small on the skyline: a post, a beam and
// a rope, and a board of notices beside it. Until the story of the man on the barrel is settled, Naso the pay-clerk
// stands on his barrel under the beam with the rope round his neck, not daring to move his feet. What becomes of him
// here is seen: cut down, he is off into the bushes; freed, the hangman lifts the rope off and he sits down on the
// barrel because his legs will not hold him, with his wife and his brothers round him. If he was hanged there is a
// new grave by the road, and the men of the school will come no nearer than the road's edge.
// =====================================================================================================
const GALLOWS = { name: $t('lands.GALLOWS.name.the_gallows') };
const GALLOWS_READ = [[254, 172, -1], [266, 178, -1], [198, 172, 1], [186, 178, 1], [276, 171, -1], [174, 171, 1], [242, 182, -1], [210, 183, 1]];      // (where each man stands to read the notices)
const GALLOWS_BACK = [[96, 180, 1], [80, 186, 1], [64, 180, 1], [108, 188, 1], [48, 186, 1], [88, 174, 1], [72, 172, 1], [36, 182, 1]];              // (and how near they will come to it, once a man they might have saved has hanged on it)
function gallowsFacts() {
  const { t, end, sites } = landStory(GALLOWS.name, 'gallows');
  return { t, end, open: !t.done, cut: end === 'cut', freed: end === 'freed', hanged: end === 'hanged', back: !t.done && t.step >= 2, used: landUsed(GALLOWS.name),
    ...landFolk(sites) };
}
LAND_SCENES[GALLOWS.name] = { key: 'land_gallows', facts: gallowsFacts,
  // the road, and the grass at the foot of the mound
  walk: { top: 146, foot: 188, start: [150, 180],
    rest(f) { const sc = landOn(), now = sceneClock(); if (f.hanged) return GALLOWS_BACK;
      return sc && sc.readT !== undefined && (sc.readEnd === undefined || now < sc.readEnd) ? GALLOWS_READ : null; } },
  spots(f) {
    const out = [];
    if (f.tale && !f.back) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_man_on_the_barrel'), box: [348, 100, 372, 156], at: [344, 172], mark: [360, 92], go: () => landMeet(f.tale) });
    if (f.tale && f.back) out.push({ id: 'tale', name: $t('lands.spots.name.give_the_hangman_what_you_have'), box: [380, 116, 406, 162], at: [384, 172], mark: [393, 110], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [470, 132, 548, 186] : [488, 136, 514, 180], at: f.errand.kind === 'errand_fight' ? [456, 182] : [478, 182], mark: f.errand.kind === 'errand_fight' ? [492, 128] : [501, 130], go: () => landMeet(f.errand) });
    if (f.open && (!f.tale || f.back)) out.push({ id: 'naso', name: f.t.step ? $t('lands.spots.name.naso') : $t('lands.spots.name.the_man_on_the_barrel'), box: [348, 100, 372, 156], look: f.back ? $t('lands.spots.look.he_has_not_taken_his_eyes_off') : f.t.step > 0 ? $t('lands.spots.look.naso_has_not_moved_his_feet') : $t('lands.spots.look.he_stands_very_straight_on_a') });
    out.push({ id: 'beam', name: $t('lands.GALLOWS.name.the_gallows'), box: [296, 44, 386, 70], look: f.hanged ? $t('lands.spots.look.naso_the_clerk_was_hanged_from') : f.freed ? $t('lands.spots.look.empty_and_the_rope_coiled_on_its') : f.cut ? $t('lands.spots.look.a_cut_rope_a_hand_long_turning') : $t('lands.spots.look.one_post_one_beam_and_a_brace_to') });
    out.push({ id: 'board', name: $t('lands.spots.name.the_notices'), box: [210, 124, 250, 152], look: $t('lands.spots.look.who_is_wanted_for_what_and_what') });
    if (f.hanged) out.push({ id: 'grave', name: $t('lands.spots.name.the_grave'), box: [418, 148, 448, 174], look: $t('lands.spots.look.new_earth_and_a_stone_his_wife') });
    out.push({ id: 'fort', name: $t('lands.spots.name.the_fort_on_the_skyline'), box: [498, 96, 552, 122], look: f.open ? $t('lands.spots.look.a_mornings_walk_off_he_can_see') : $t('lands.spots.look.a_palisade_and_a_red_flag_a') });
    out.push(landWayOut());
    return out;
  } };

// Behind the road, strips of worked ground and a row of poplars.
// The tree over the hedge is where the first crow goes.
function gallowsFields(R, season, sun, grass) {
  R(0, 122, 590, 44, grass);
  const green = ['#456936', '#526634', '#84602c', '#5e5e4c'][season], light = shade(green, 1.32), dark = shade(green, 0.73);
  for (let i = 0, x = 0; x < 590; i++) {
    const w = 50 + (i * 41) % 46;
    const c = [['#9cae52', '#d2b95a', '#a08a4a', '#8a8062'], ['#b9c45a', '#c9b45a', '#8a6a48', '#75705a'], ['#8a6a48', '#8a9a46', '#8a6a48', '#6e6654']][i % 3][season];
    R(x, 122, w, 9, c);
    for (let j = 0; j < w; j += 6) {
      R(x + j, 124, 1, 4, 'rgba(60,40,12,.22)'); R(x + j - 1, 128, 1, 3, 'rgba(60,40,12,.19)');
    }
    R(x, 130, w, 1, 'rgba(80,53,26,.22)'); x += w;
  }
  for (const [x, h] of [[28, 16], [36, 20], [44, 15], [150, 18], [158, 14], [262, 17], [414, 19], [422, 15], [458, 17]]) {
    R(x - 1, 109, 2, 12, '#533c29');
    for (let q = 0; q < h - 3; q++) {
      const w = q < 3 ? 1 : q < 6 || q > h - 6 ? 2 : 3;
      R(x - w, 120 - h + q, w * 2, 1, dark); R(x - w + (sun > 0 ? 0 : 1), 120 - h + q, w * 2 - 1, 1, green);
      if (q % 4) R(x - sun * (w - 1), 120 - h + q, 1, 1, light);
    }
  }
  R(118, 101, 4, 20, '#513b2b'); R(119 - sun, 104, 1, 13, '#98714b');
  for (const d of [-1, 1]) landLimb(R, 120, 113, 120 + d * 11, 102, 3, 1, '#59412b');
  for (const [x, y, r] of [[110, 104, 9], [128, 102, 10], [119, 100, 9]]) {
    landBlob(R, x, y, r, 6, dark); landBlob(R, x - sun, y - 1, r - 1, 5, green);
    landBlob(R, x - sun * 2, y - 3, r - 3, 3, light);
    for (let j = -2; j <= 2; j++) R(x + 3 * j, y + (j * 5 + x) % 4 - 3, 2, 2, j % 2 ? dark : green);
  }
  for (let x = 0; x < 590; x += 4) {
    const h = Math.round(wildHash(x, 2, 2901) * 4);
    R(x, 119 - h, 4, 5 + h, green); R(x, 118 - h, 4, 2, light);
    R(x + 1, 123, 3, 1, dark);
  }
}

// From the barrel Naso can see the towers on either side of the gate.
function gallowsFort(R, sun, hill) {
  const pale = '#bd915e', dark = '#5c412e', oak = '#92673e';
  landBlob(R, 524, 121, 40, 6, hill);
  R(495, 118, 58, 2, '#725639'); R(500, 119, 49, 1, '#987242');
  for (let x = 498; x < 550; x += 3) {
    const top = 107 + (x % 2);
    R(x, top, 3, 118 - top, dark); R(x, top, 2, 117 - top, oak);
    R(x + 1, top - 2, 1, 8, pale);
  }
  R(498, 112, 51, 1, dark); R(519, 108, 10, 10, '#453325');
  R(518, 106, 12, 3, dark); R(518, 106, 12, 1, pale);
  R(522, 90, 1, 16, dark); R(536, 101, 3, 5, '#77604b');
  for (const x of [510, 529]) {
    R(x, 100, 9, 19, dark); R(sun > 0 ? x : x + 2, 102, 7, 16, oak);
    R(x - 1, 100, 11, 2, '#92452a'); R(x + 1, 99, 7, 1, '#c36c3c'); R(x + 3, 98, 3, 1, pale);
    R(x + 1, 102, 7, 4, dark); R(x - 1, 106, 11, 1, pale);
    R(x + 4, 103, 1, 3, pale); R(x + 4, 111, 1, 4, dark);
  }
}

// The road is worn up the middle of the mound. At either side
// the bank has broken away, leaving turf over bare earth and stones.
function gallowsMound(R, grass, sun) {
  const low = shade(grass, 0.63), mid = shade(grass, 0.88), light = shade(grass, 1.17);
  landBlob(R, 340, 162, 92, 9, '#70502e');
  landBlob(R, 340, 160, 92, 9, low);
  landBlob(R, 340, 158, 89, 8, mid);
  landBlob(R, 340 - sun * 3, 156, 79, 7, grass);
  landBlob(R, 336 - sun * 9, 153, 51, 3, light);
  for (let i = 0; i < 98; i++) {
    const x = 256 + i * 71 % 168, y = 155 + Math.round((x - 337) ** 2 / 850) + i % 6;
    R(x, y, 3 + i % 6, 1, [mid, grass, low, light][i % 4]);
    if (i % 4 === 1) { R(x, y - 3, 1, 4, mid); R(x - 1, y - 4, 1, 2, light); }
  }
  for (const x of [263, 273, 280, 289, 309, 314, 381, 397, 402, 414]) {
    const y = 166 - Math.round(Math.abs(x - 340) / 22), w = 5 + x % 6;
    R(x, y, w, 4, '#60452f'); R(x + 1, y, w - 2, 3, x % 2 ? '#97724b' : '#998465');
    R(x, y, w - 1, 1, x % 2 ? '#bd9863' : '#c9b483'); R(x + w - 1, y - 2, 1, 4, low);
  }
  for (let j = 0; j < 18; j++) {
    const x = 338 - j, y = 154 + j, w = 28 + Math.round(j * 1.4), n = Math.round(4 * wildHash(j, 1, 2909));
    R(x + n, y, w - n, 1, j < 7 ? '#a58a51' : j < 13 ? '#a8905e' : '#b8a47a');
    R(x + (j * 11) % w, y, 4, 1, j % 3 ? '#957948' : '#d0b475');
  }
  for (const x of [284, 319, 329, 378, 397, 407]) {
    R(x, 167, 1, 3, low); R(x + 1, 166, 1, 4, grass); R(x + 2, 168, 2, 1, light);
  }
}

// A blacksmith's strap, with a little of the sky in the heads of the nails.
function gallowsIron(R, x, y, w, h) {
  R(x, y, w, h, '#292426'); R(x, y, w, 1, '#96897b'); R(x + 1, y + 1, w - 3, h - 2, '#51494a');
  for (const a of [x + 1, x + w - 4]) {
    R(a, y + 1, 2, 2, '#292429'); R(a, y + 1, 1, 1, '#cfb598');
  }
}

function gallowsTimber(R, sun, snow) {
  const ink = '#38251f', end = '#5d3722', oak = '#88522e', edge = '#c08a50', knot = '#482c20';
  R(295, 41, 12, 114, ink); R(296, 42, 10, 111, end);
  R(sun > 0 ? 296 : 299, 43, 7, 109, oak); R(sun > 0 ? 296 : 305, 44, 1, 108, edge);
  R(296, 41, 10, 2, edge); R(300, 41, 2, 4, end);
  for (let i = 0; i < 19; i++) {
    const x = 297 + i * 3 % 8, y = 57 + i * 17 % 85;
    R(x, y, 1, 4 + i % 7, i % 3 ? end : '#a76c39');
    if (i % 5 === 0) { R(x - 1, y + 3, 3, 3, knot); R(x, y + 4, 1, 1, edge); }
  }
  // The short timber is let into the other two.
  for (let i = 0; i < 32; i++) {
    const x = 303 + i, y = 81 - i;
    R(x, y, 1, 9, ink); R(x, y + 1, 1, 6, oak); R(x, y + 1, 1, 1, edge);
    R(x, y + 5, 1, 2, end);
    if (i % 8 < 5) R(x, y + 3, 1, 1, end);
  }
  R(290, 46, 98, 10, ink); R(291, 46, 96, 8, end); R(291, 47, 94, 5, oak);
  R(291, 46, 96, 1, edge); R(386, 48, 1, 5, '#b97840');
  for (let i = 0; i < 23; i++) {
    const x = 294 + i * 19 % 84, y = 48 + i * 3 % 5;
    R(x, y, 3 + i % 5, 1, i % 4 ? end : edge);
  }
  for (const x of [313, 342, 374]) {
    R(x, 49, 6, 3, knot); R(x - 1, 50, 3, 1, end); R(x + 2, 49, 3, 1, '#ae7344');
  }
  for (const y of [46, 51, 83, 96, 130, 148]) gallowsIron(R, 294, y, 14, 4);
  for (const x of [330, 380]) {
    R(x, 45, 5, 11, ink); R(x + 1, 45, 3, 10, '#584f4b'); R(x + 1, 45, 1, 9, '#8f8274');
    for (const y of [47, 51]) { R(x + 1, y, 2, 2, '#262529'); R(x + 1, y, 1, 1, '#beafa1'); }
  }
  R(300, 61, 2, 5, ink); R(300, 61, 1, 3, '#8f8274'); R(299, 64, 4, 1, ink);
  R(294, 153, 14, 7, '#605244'); R(295, 152, 12, 5, '#978570');
  R(294, 154, 7, 5, '#ac9a80'); R(295, 153, 5, 1, '#deccac'); R(297, 157, 3, 1, '#8b7763');
  R(302, 155, 6, 4, '#85735f'); R(301, 155, 6, 1, '#cfb89a'); R(301, 158, 3, 2, '#4b4039');
  if (snow) {
    R(295, 40, 12, 2, '#f5f6f3');
    for (const [x, w] of [[291, 5], [307, 16], [326, 7], [337, 22], [367, 19]]) {
      R(x, 45, w, 2, '#cbd6de'); R(x + 1, 44, w - 1, 2, '#eef3f9');
    }
  }
}

// Old orders are brown at the edges. The newest has a red seal
// and a loose corner that lifts from the board in a gust.
function gallowsNotices(R, T, gust, sun, snow) {
  const dark = '#473021', pale = '#aa7440';
  for (const x of [216, 242]) {
    R(x, 125, 4, 33, dark); R(x + 1, 143, 2, 14, '#795130'); R(x + (sun > 0 ? 0 : 3), 146, 1, 11, pale);
    R(x, 154, 4, 2, '#433933');
  }
  R(210, 124, 42, 22, dark);
  for (let y = 126; y < 145; y += 5) {
    R(211, y, 40, 4, '#744526'); R(211, y, 40, 1, pale);
  }
  R(208, 123, 46, 3, dark); R(208, 123, 46, 1, snow ? '#dfe9ed' : '#b9854c');
  if (snow) R(210, 122, 38, 1, '#f0f3f9');
  for (const [x, y, w, h] of [[212, 128, 8, 8], [222, 127, 10, 10], [233, 129, 7, 6], [241, 127, 8, 8], [214, 137, 11, 6], [228, 138, 9, 5]]) {
    R(x + 1, y + 1, w, h, dark); R(x, y, w, h, '#c29862'); R(x, y, w - 1, h - 1, y % 2 ? '#e4c892' : '#d3b27b');
    R(x + 2, y, 1, 1, '#494040');
    for (let j = 2; j < h - 1; j += 2) R(x + 1, y + j, w - 3 - (j / 2) % 3, 1, '#855b39');
  }
  const lift = clamp(Math.round(Math.sin(T * 2.4) + gust * 3), 0, 4);
  R(239, 135, 10, 10, dark); R(238, 134, 10, 10 - lift, '#f8e6be');
  R(240, 136, 6, 1, '#684535'); R(240, 138, 3, 1, '#946948'); R(243, 134, 1, 1, dark);
  if (lift) {
    R(238, 144 - lift, 7, 1, '#b19b7a'); R(245, 143 - lift, 4, 1, '#cdb88e');
    R(247, 142 - lift, 2, 1, '#fff3d7');
  }
  R(244, 138, 3, 3, '#932f24'); R(245, 138, 1, 1, '#dc6851');
}

// One length of rope. Only the loose end moves about in the wind.
function gallowsRope(R, f, T, gust, freeU, wob) {
  const dark = '#63422d', hemp = '#c39455', light = '#ffdf97';
  if (f.freed && freeU >= 1.6) {
    for (let j = 0; j <= 15; j++) {
      const w = [2, 3, 4, 5, 5, 6, 6, 6, 6, 6, 6, 5, 5, 4, 3, 2][j];
      for (const d of [-1, 1]) {
        const x = 301 + d * w;
        R(x - 2, 62 + j, 5, 1, dark);
        R(x - 1, 62 + j, 1, 1, j % 3 ? light : hemp); R(x + 1, 62 + j, 1, 1, hemp);
      }
    }
    for (const y of [63, 75]) { R(298, y, 7, 1, hemp); R(299, y + 1, 5, 1, light); }
    R(300, 61, 2, 4, '#393235'); R(303, 68, 7, 3, dark); R(304, 68, 6, 1, light);
    R(309, 70, 2, 6, dark); R(309, 71, 1, 5, hemp);
    return;
  }
  for (let x = 357; x <= 363; x += 2) {
    R(x, 45, 2, 12, dark); R(x, 45, 1, 10, hemp); R(x, 46, 1, 2, light);
  }
  R(358, 55, 5, 4, dark); R(358, 56, 4, 1, hemp);
  const sway = Math.round(Math.sin(T * 1.1) * 1.5 + gust * 2);
  const lift = freeU < 1.6 ? Math.round(freeU / 1.6 * 33) : 0;
  const loose = f.cut || f.hanged, x = 360 + (loose ? sway : wob), y = f.cut ? 68 : f.hanged ? 88 : 101 - lift;
  for (let j = 58; j <= y; j++) {
    const k = (j - 58) / (y - 58), dx = (x - 360) * k + gust * Math.sin(Math.PI * k);
    const a = 360 + Math.round(dx);
    R(a - 1, j, 2, 1, dark); R(a - 1, j, 1, 1, j % 4 ? hemp : light);
  }
  if (f.cut) {
    R(x - 2, y, 1, 3, hemp); R(x, y, 1, 2, light); R(x + 1, y + 1, 1, 2, dark);
  } else {
    const w = f.hanged ? 3 + Math.round(Math.sin(T * 1.6)) : 3 + Math.min(2, lift);
    for (let j = 0; j <= 10; j++) {
      const r = Math.round(w * Math.sqrt(Math.max(0, 1 - ((j - 6) / 6) ** 2)));
      for (const d of [-1, 1]) {
        R(x + d * r - 1, y + j, 2, 1, dark); R(x + d * r - 1, y + j, 1, 1, d < 0 ? light : hemp);
      }
    }
    R(x - w + 1, y + 11, 2 * w - 1, 1, hemp); R(x - 1, y + 12, 3, 1, dark);
    for (let j = 1; j <= 5; j += 2) { R(x - 2, y - j, 4, 2, dark); R(x - 2, y - j, 3, 1, light); }
  }
}

// On his feet Naso stands on the lid. After the escape the barrel
// lies across the bank with the same two hoops showing.
function gallowsBarrel(R, up, sun) {
  const ink = '#412c23', wood = '#895029', edge = '#c88a49', iron = '#373236';
  if (up) {
    R(353, 153, 14, 2, 'rgba(0,0,0,.2)');
    R(355, 141, 10, 13, ink); R(354, 144, 12, 6, ink);
    R(356, 142, 8, 11, wood); R(355, 145, 10, 5, wood);
    for (const x of [357, 360, 363]) {
      R(x, 142, 1, 11, '#5e351f'); R(x - sun, 142, 1, 11, edge);
    }
    R(356, 140, 8, 2, '#a56d39'); R(356, 141, 8, 1, '#edb968');
    for (const y of [143, 149]) {
      R(355, y, 10, 2, iron); R(354, y, 12, 1, '#79716a'); R(359 - 3 * sun, y, 2, 1, '#c4bbaa');
    }
  } else {
    R(350, 155, 20, 2, 'rgba(0,0,0,.2)');
    R(352, 144, 16, 11, ink); R(353, 145, 14, 9, wood);
    R(354, 145, 12, 2, edge); R(354, 148, 12, 1, ink); R(354, 152, 12, 1, '#63381f');
    for (const x of [356, 364]) {
      R(x, 143, 2, 13, iron); R(x, 144, 1, 9, '#79716a'); R(x, 145, 1, 2, '#c4bbaa');
    }
    landBlob(R, 353, 150, 3, 6, ink); landBlob(R, 353, 150, 2, 5, '#a36839');
    R(351, 149, 4, 1, ink); R(352, 146, 2, 1, edge);
  }
}

function gallowsGrave(R, sun) {
  landBlob(R, 433, 170, 14, 3, '#6a4029'); landBlob(R, 433, 168, 13, 3, '#99603a');
  landBlob(R, 431, 167, 10, 2, '#bb8956');
  for (let i = 0; i < 12; i++) R(421 + i * 7 % 23, 167 + i % 4, 2, 1, i % 2 ? '#704530' : '#c49158');
  // His name on the stone, and a writing tablet for his trade.
  R(423, 151, 19, 17, '#766453'); R(424 - sun, 151, 17, 16, '#cfbea0');
  R(425, 149, 15, 3, '#e4d5b9'); R(428, 148, 9, 1, '#f6e6cc');
  R(423, 151, 19, 1, '#f6e6cc'); R(425, 152, 15, 1, '#ad9378');
  archCut(R, 424, 154, ['10001.010.111.111', '11001.101.100.101', '10101.111.111.101', '10011.101.001.101', '10001.101.111.111']);
  R(429, 161, 7, 5, '#856b50'); R(430, 162, 5, 3, '#b09a79'); R(432, 162, 1, 3, '#866d50');
  for (const [x, y] of [[422, 166], [441, 166], [444, 168]]) {
    R(x, y, 1, 3, '#5a6b3a'); R(x - 1, y - 1, 3, 2, '#fff0ce'); R(x, y, 1, 1, '#e6a737');
  }
}

PLACE_SCENES.land_gallows = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = gallowsFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const grass = ['#7fa24a', '#8c9a46', '#8d8644', '#7d7c58'][SE], grassD = shade(grass, 0.8), grassL = shade(grass, 1.16), road = '#b8a47a', roadD = '#9c8a62', rope = '#d6ab68';
  const { scn, me, nearTo } = landHere(GALLOWS.name);
  // what the place remembers while it is looked at: the rope just cut (cutT), the clerk just let go (freeT; joined: he came away with the school), the notices just read (readT)
  if (scn) { if (scn.openWas === true && f.cut) scn.cutT = T; if (scn.openWas === true && f.freed) { scn.freeT = T; scn.joined = !!(scn.told && /joins your school/.test(scn.told.html)); if (scn.joined && G.roster.length) scn.recruit = G.roster[G.roster.length - 1].id; }
    if (scn.usedWas === false && f.used) { scn.readT = T; scn.readEnd = undefined; }
    if (scn.readT !== undefined && scn.readEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.readT > 9) scn.readEnd = T + 6; } }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const cutU = scn && scn.cutT !== undefined ? T - scn.cutT : 99, freeU = scn && scn.freeT !== undefined ? T - scn.freeT : 99, joined = !!(scn && scn.joined);
  // (and the clerk who comes away with the school is not in its file until he has got up off the barrel: he is kept out of it till then, and begins from there)
  if (scn && scn.recruit !== undefined && scn.party) { if (freeU <= 5.5) delete scn.party.men[scn.recruit]; else { scn.party.men[scn.recruit] = { x: 360, y: 168, d: -1, walk: 0, moving: false, pose: '' }; scn.recruit = undefined; } }
  // ---- the fields, the hedge, and the fort on its rise ----
  E.bare(() => landKept(E, 'gallows-fields|' + SE + '|' + sun, 88, 78, put => gallowsFields(put, SE, sun, grass)));
  landLea(E, 130, 166, { seed: 29 });
  gallowsFort(R, sun, landWhite(E, shade(grass, 0.9)));
  for (let j = 0; j < 12; j++) {
    const y = 90 + Math.round(Math.sin(T * 3 - j * 0.55) * (0.8 + gust) * j / 12);
    R(523 + j, y, 1, j > 8 ? 3 : 5, '#912823'); R(523 + j, y, 1, 1, '#d3462a');
  }
  for (let q = 0; q < 3; q++) {
    const u = (T * 0.1 + q * 0.33) % 1;
    ctx.globalAlpha = 0.4 * (1 - u);
    R(537 + Math.round(u * 8 * (1 + gust * 2)), 100 - Math.round(u * 12), 2, 2, '#e8e2d8');
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 230; i++) { const gx = (i * 97 + 13) % 588, gy = 132 + Math.round(wildHash(i, 8, 34) * 33); R(gx, gy - 1, 1, 2 + (i % 7 === 0 ? 1 : 0), i % 3 ? grassD : grassL); }
  if (SE === 1) for (let i = 0; i < 30; i++) R((i * 151 + 22) % 586, 136 + (i * 41) % 28, 2, 1, '#c8342a');
  for (const [bx, by, r] of [[522, 152, 20], [558, 148, 18], [584, 156, 14], [498, 158, 10]]) { const c = SE === 3 ? '#5a5e48' : SE === 2 ? '#7a7036' : '#3f6a36'; E.stands(by + Math.round(r * 0.6), { deep: Math.round(r * 0.4) }); landBlob(R, bx, by, r, Math.round(r * 0.6), c); landBlob(R, bx - sun * 3, by - 3, Math.round(r * 0.6), Math.round(r * 0.3), shade(c, 1.2)); R(bx - r, by + Math.round(r * 0.5), r * 2, 2, 'rgba(0,0,0,.18)'); } E.stands();      // the bushes, down the road (each stands where it comes down to the grass, and goes a little way back: whoever is behind one is hidden by it)
  // the road, going by
  E.bare(() => {
    landFringe(E, 166, grassD, 4, true);
    landKept(E, 'gallows-road|' + SE, 166, 24, R => {
      R(0, 166, 590, 24, road); R(0, 166, 590, 1, roadD);
      for (let i = 0; i < 90; i++) R((i * 97) % 588, 169 + Math.round(wildHash(i, 8, 20) * 19), 3 + (i % 3) * 2, 1, i % 3 ? roadD : '#cdbb92');
      for (const ry of [174, 183]) for (let x = 0; x < 590; x += 6) { const w = Math.round(Math.sin(x * 0.03 + ry) * 1.2); R(x, ry + w, 6, 2, 'rgba(60,44,20,.16)'); R(x, ry + w + 2, 6, 1, 'rgba(255,240,200,.12)'); }      // the ruts of the carts
      for (let i = 0; i < 22; i++) { const sx = (i * 131 + 30) % 584, sy = 168 + (i * 37) % 20; R(sx, sy, 3, 2, '#a89a7a'); R(sx, sy, 3, 1, '#d8cba8'); R(sx + 1, sy + 2, 3, 1, 'rgba(40,30,10,.2)'); }
      for (let x = 0; x < 590; x += 7) { const h = wildHash(x, 5, 2902); if (h > 0.5) { R(x, 187 - Math.round(h * 3), 1, 3, grassD); R(x + 2, 186 - Math.round(h * 2), 1, 4, grassL); } }      // and the grass of the near verge
    });
  });
  landFoot(E, 166);
  landAir(E, 122, { to: 166 });
  E.wet(122);
  if (E.snow > 0.03) { ctx.globalAlpha = 0.75 * E.snow; R(0, 122, 590, 44, '#eef3f9'); ctx.globalAlpha = 0.4 * E.snow; R(0, 166, 590, 24, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- the mound, and what stands on it ----
  landThorn(E, 30, 150, 46, 7);      // a thorn by the road
  E.at(167, () => { R(172, 166, 12, 2, 'rgba(0,0,0,.2)'); R(174, 154, 8, 13, '#b5ad98'); R(174, 154, 8, 1, '#e0d8c2'); R(sun > 0 ? 180 : 174, 155, 2, 12, '#8f8876'); R(175, 153, 6, 1, '#b5ad98'); R(176, 158, 4, 1, '#7a7464'); R(176, 161, 3, 1, '#7a7464'); });      // the milestone
  E.bare(() => {
    landKept(E, 'gallows-mound|' + SE + '|' + sun, 144, 30, put => gallowsMound(put, grass, sun));
    if (E.snow > 0.03) {
      ctx.globalAlpha = 0.78 * E.snow; landBlob(R, 340, 159, 93, 12, '#eef3f9');
      ctx.globalAlpha = E.snow; landBlob(R, 340, 167, 72, 3, 'rgba(150,170,200,.28)');
      landBlob(R, 332 - sun * 10, 154, 56, 3, 'rgba(255,255,255,.5)'); ctx.globalAlpha = 1;
    }
    landCast(E, 297, 160, 8, 112); landCast(E, 214, 158, 34, 30, 0.8); landCast(E, 355, 154, 10, 14);
  });
  E.stands(158); gallowsNotices(R, T, gust, sun, E.snow > 0.3); E.stands();
  E.stands(160); R(292, 158, 18, 3, 'rgba(0,0,0,.25)'); gallowsTimber(R, sun, E.snow > 0.3); E.stands();
  // crows on the beam: off when anybody comes under it
  if (night < 0.5 && wx.rain < 0.5) landFaint(E, landBy(night, 0.5), () => { { const V = scn ? (scn.crows || (scn.crows = { up: false, t: -99, last: -99 })) : { up: false, t: -99, last: -99 }, by = nearTo(344, 174, 60) || cutU < 6 || freeU < 6;
    if (scn) { if (by) { V.last = T; if (!V.up) { V.up = true; V.t = T; } } else if (V.up && T - V.last > 5) { V.up = false; V.t = T; } }
    const k = clamp((T - V.t) / 1.3, 0, 1), a = V.up ? k : 1 - k;
    [[318, 46, 120, 96], [341, 46, 232, 123]].forEach(([sx, sy, tx, ty], i) => { const fly = a > 0 && a < 1, x = Math.round(sx + (tx - sx) * a + (fly ? Math.sin(a * 6 + i) * 10 : 0)), y = Math.round(sy + (ty - sy) * a - (fly ? Math.sin(a * Math.PI) * 18 : 0)), d = i ? -1 : 1;
      if (fly) {
        const rise = Math.round(4 * Math.sin(T * 14 + i));
        R(x - 3, y, 7, 2, '#1b1920'); R(x - 4, y - 1, 3, 2, '#1b1920');
        for (const side of [-1, 1]) landLimb(R, x, y, x + side * 6, y - rise, 3, 1, '#292633');
      } else {
        R(x - 1, y - 1, 3, 2, '#42352e'); R(x - 3, y - 4, 6, 4, '#1b1920');
        R(x + d * 3 - 2, y - 6, 4, 4, '#1b1920'); R(x + d * 5 - 1, y - 5, 3, 1, '#49392a');
        R(x - 2 - d, y - 4, 4, 1, '#535467'); R(x - d * 4 - 1, y - 3, 3, 2, '#292733');
      }
    }); } });
  // ---- the rope, the barrel, and whoever is under them ----
  const people = [], nasoL = { tunic: '#c9c0aa', skin: '#d6a47a', hair: '#3a2a1c' }, on = f.open && cutU >= 99 && freeU >= 99;
  const barrelUp = !(f.cut || cutU < 99);
  const wob = Math.sin(T * 0.9) > 0.93 ? 1 : 0;
  gallowsRope(R, f, T, gust, freeU, wob);
  if (on || freeU < 1.6) {
    const d = nearTo(360, 172, 220) && me.x > 360 ? 1 : -1;
    people.push([141, () => E.P0(360 + wob, 140, d, Object.assign({ staff: 1, on: P => {
      if (freeU >= 1.6 || freeU < 0.04) { P(-3, -28, 7, 2, '#704729'); P(-3, -28, 6, 1, '#f3c376'); }
      P(-5, -20, 2, 3, rope);
    } }, nasoL))]);
  }
  people.push([barrelUp ? 154 : 156, () => gallowsBarrel(R, barrelUp, sun)]);
  if (cutU < 99) { const u = cutU, x = u < 0.5 ? 360 : 360 + (u - 0.5) * 78, y = u < 0.5 ? Math.round(140 + u / 0.5 * 18) : 158 + Math.round(Math.min(1, (u - 0.5) / 1.2) * 4); if (x < 540) people.push([y, () => E.P(Math.round(x), y, 1, Object.assign({ staff: 1, moving: u > 0.5, walk: T * 16 }, nasoL))]); }      // down, and off into the bushes
  if (freeU >= 1.6 && freeU < 99 && !(joined && freeU > 5.5)) people.push([142, () => { landSitter(R, 360, 141, -1, nasoL); }]);                                           // sat down on it, because his legs will not hold him
  const hang = f.back || freeU < 99, k2 = clamp((freeU - 1.6) / 2, 0, 1);
  if (hang) { const hx = freeU < 1.6 ? 374 : 392, hd = freeU < 99 ? -1 : nearTo(392, 172, 150) ? (me.x > 392 ? 1 : -1) : -1; people.push([158, () => { E.P(hx, 158, hd, { tunic: '#3a322c', apron: '#5a4a3a', skin: '#b98660', hair: '#1e1612', hood: '#2a2420', item: f.tale && G.pendingEvent ? 'scroll' : undefined, hand: freeU < 1.6 ? [7, -26 - Math.round(freeU * 6)] : undefined }); }]);      // the hangman, in his hood
    [[430, 164, { tunic: '#7a6a8a', skin: '#d6a47a', hair: '#3a2a1c', item: 'bag' }], [448, 168, { tunic: '#6a5a3a', skin: '#c9966c', hair: '#2a1c14' }], [460, 163, { tunic: '#5a6a4a', skin: '#c9966c', hair: '#3a2a1c' }]].forEach(([x0, y, look], i) => { const x = Math.round(x0 - k2 * (44 - i * 4)); people.push([y, () => E.P(x, y, -1, Object.assign({ staff: 1, moving: k2 > 0 && k2 < 1, walk: T * 9 + i }, look))]); }); }      // his wife and his two brothers, with what they had saved for the stone
  if (f.hanged) people.push([170, () => gallowsGrave(R, sun)]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[486, 178], [510, 184], [534, 176]])]);
    else people.push([178, () => { E.P(501, 178, -1, townsman(2)); R(512, 172, 16, 5, '#e8e2d2'); R(512, 172, 16, 1, '#f8f4ea'); R(526, 171, 3, 3, '#e8e2d2'); }]);                    // somebody waiting, with a thing to be buried, or carried, or asked about
  }
  people.push(...landParty(E, { from: 0, graze: true, mule: [56, 174], lanista: [150, 180],
    pose: (x, y, d, look) => E.P(x, y, d, Object.assign(!f.hanged && GALLOWS_READ.findIndex(p => Math.abs(p[0] - x) <= 3 && Math.abs(p[1] - y) <= 3) % 3 === 0 ? { hand: [7, -31 + Math.round(Math.sin(T * 1.5 + x) * 2)] } : {}, look)),      // (one in three follows a notice with his finger)
    at: [[128, 180], [110, 187], [92, 181], [74, 188], [138, 189], [56, 184], [118, 173], [40, 188]], rest: null }));
  E.byDepth(people);
  landShown(E, GALLOWS.name, f);
} };

// =====================================================================================================
// THE FORT
// A cohort's fort of timber by the road, seen from its parade ground: the palisade and the gate across the back with
// a sentry walking it, the headquarters hut with the standard and the pay chest before it, the quartermaster's store,
// the tent lines, the cook's fire and the horse lines. A squad is always at drill, and a centurion with a vine staff
// is always watching it. Sulca the quartermaster, well fed and in new boots, stands before his store until the story
// of the man on the barrel catches up with him: if the centurion has the strongbox opened he is marched across the
// parade ground and shut in the lock-up, and looks out through its bars from then on, while a thinner man has his
// store. A day's drill puts the school in a rank beside the squad, with the centurion going down it.
// =====================================================================================================
const FORT = { name: $t('lands.FORT.name.the_fort') };
const FORT_RANK = [[214, 184, 1], [240, 184, 1], [266, 184, 1], [292, 184, 1], [318, 184, 1], [344, 184, 1], [188, 184, 1], [370, 184, 1]];      // (where each man of the school stands to drill)
function fortFacts() {
  const { t, end, sites } = landStory(FORT.name, 'gallows');
  return { t, end, locked: !!t.proof || end === 'freed', contract: end === 'hanged', used: landUsed(FORT.name),
    ...landFolk(sites) };
}
// Where Sulca is (or whoever has his store now), and the centurion: asked by the picture, and by whatever must know.
function fortFolk(f, T) {
  const sc = landOn(), scn = sc && sc.name === FORT.name ? sc : null, me = scn && scn.party ? scn.party.me : null, live = !!scn;
  const face = (x, y, dflt) => (live && me && Math.hypot(me.x - x, (me.y - y) * 1.5) < 120 ? (me.x > x ? 1 : -1) : dflt);
  const out = { Q: null, C: null, march: null, caged: false };
  const mu = live && scn.marchT !== undefined ? T - scn.marchT : 99, held = f.locked && !(scn && scn.loose);      // (loose: found out this visit, but nobody has laid a hand on him yet)
  if (mu < 6) { const k = mu / 6; out.march = { x: 372 + (62 - 372) * k, y: 172 - 2 * k }; }
  else if (held) { out.caged = true; if (f.end === 'freed' || mu >= 6) out.Q = { x: 372, y: 172, d: face(372, 172, -1), thin: true }; }
  else out.Q = { x: 372, y: 172, d: face(372, 172, -1), thin: false };
  const du = live && scn.drillT !== undefined && (scn.drillEnd === undefined || T < scn.drillEnd) ? T - scn.drillT : -1;
  if (du >= 0) { const c = (T * 0.09) % 1, k = c < 0.5 ? c * 2 : 2 - c * 2; out.C = { x: 200 + k * 180, y: 174, d: c < 0.5 ? 1 : -1, moving: live, point: true }; }
  else out.C = { x: 332, y: 170, d: face(332, 170, -1), moving: false };
  return out;
}
LAND_SCENES[FORT.name] = { key: 'land_fort', facts: fortFacts,
  // the parade ground: the standard, the fire, and whoever stands on it are gone round
  walk: { top: 152, foot: 188, start: [140, 182],
    rest() { const sc = landOn(); return sc && sc.drillT !== undefined && (sc.drillEnd === undefined || sceneClock() < sc.drillEnd) ? FORT_RANK : null; } },
  spots(f) {
    const out = [], F = fortFolk(f, sceneClock()), Q = F.Q, C = F.C, bx = p => [Math.round(p.x) - 13, Math.round(p.y) - 42, Math.round(p.x) + 13, Math.round(p.y) + 2];
    if (f.tale && Q && !Q.thin) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_quartermaster'), box: bx(Q), at: [Q.x - 22, 178], mark: [Q.x, Q.y - 46], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [266, 84, 314, 124] : [508, 134, 534, 180], at: f.errand.kind === 'errand_fight' ? [290, 170] : [496, 184], mark: f.errand.kind === 'errand_fight' ? [290, 76] : [520, 128], go: () => landMeet(f.errand) });
    if (Q && !(f.tale && !Q.thin)) out.push({ id: 'qm', name: Q.thin ? $t('lands.spots.name.the_new_quartermaster') : $t('lands.spots.name.sulca_the_quartermaster'), box: bx(Q), look: Q.thin ? $t('lands.spots.look.a_thin_man_with_ink_on_his') : f.contract ? $t('lands.spots.look.he_greets_you_as_a_partner_the') : $t('lands.spots.look.well_fed_friendly_and_in_boots') });
    if (F.caged) out.push({ id: 'cage', name: $t('lands.spots.name.the_lock_up'), box: [30, 126, 58, 160], look: $t('lands.spots.look.sulca_behind_the_bars_of_what') });
    if (C) out.push({ id: 'cent', name: $t('lands.spots.name.the_centurion'), box: bx(C), look: f.end === 'freed' ? $t('lands.spots.look.he_nods_to_you_once_from_him') : $t('lands.spots.look.he_does_not_like_gladiators_and') });
    out.push({ id: 'standard', name: $t('lands.spots.name.the_standard'), box: [176, 84, 198, 166], look: $t('lands.spots.look.the_cohorts_standard_and_under') });
    out.push({ id: 'squad', name: $t('lands.spots.name.the_squad_at_drill'), box: [204, 126, 300, 166], look: $t('lands.spots.look.four_men_forward_and_back') });
    out.push({ id: 'horses', name: $t('lands.spots.name.the_horse_lines'), box: [522, 128, 584, 168], look: $t('lands.spots.look.the_officers_horses_and_one_mule') });
    out.push(landWayOut());
    return out;
  } };

// The wall is seen from the parade ground. Its high walk hides
// the sentry from the waist down. At the gate it joins two towers.
function fortWall(R, sun, snow) {
  const dark = '#422a21', end = '#5b3726', timber = '#845030', edge = '#bf8a55';
  for (let i = 0; i < 99; i++) {
    const x = i * 6;
    if (x >= 264 && x < 316) continue;
    const y = 76 + Math.floor(wildHash(i, 1, 3014) * 4), h = 122 - y;
    const wood = ['#925a37', '#81472a', '#9e6840', '#8d5832'][Math.floor(wildHash(i, 2, 3014) * 4)];
    R(x, y, 6, h, dark); R(x, y, 5, h, end); R(x + (sun > 0 ? 0 : 1), y, 4, h, wood);
    R(x + (sun > 0 ? 0 : 4), y, 1, h, edge);
    R(x + 1, y - 3, 4, 3, timber); R(x + 2, y - 5, 2, 2, edge);
    R(x + (sun > 0 ? 1 : 3), y - 3, 2, 3, edge);
    if (snow) { R(x + 2, y - 5, 2, 2, '#eef3f9'); R(x + 1, y - 3, 4, 1, '#b8c7d3'); }
    for (let j = 0; j < 3; j++) {
      const a = x + 1 + (i + j) % 3, b = 80 + j * 12 + Math.round(5 * wildHash(i, j, 3015));
      R(a, b, 1, 4 + i % 4, j % 2 ? end : '#ac7142');
      if ((i + j) % 6 === 0) { R(a - 1, b + 1, 3, 3, end); R(a, b + 3, 1, 1, edge); }
    }
  }
  for (const [x, w] of [[0, 264], [316, 274]]) {
    R(x, 112, w, 10, 'rgba(31,18,12,.24)'); R(x, 119, w, 3, dark);
    for (const y of [84, 103]) {
      R(x, y, w, 6, dark); R(x, y, w, 4, '#754328'); R(x, y, w, 1, snow ? '#ccd9df' : edge);
      for (let j = 3; j < w; j += 12) {
        R(x + j, y + 1, 2, 2, '#332729'); R(x + j, y + 1, 1, 1, '#ae9980');
        R(x + j + 5, y + 3, 4, 1, end);
      }
    }
    for (let a = x + 14; a < x + w - 5; a += 48) {
      R(a, 78, 8, 44, dark); R(a + 1, 79, 6, 41, timber); R(a + 4 - 2 * sun, 79, 1, 41, edge);
      R(a - 1, 78, 10, 2, snow ? '#d5e1eb' : edge);
      for (const y of [84, 103]) gallowsIron(R, a - 1, y, 10, 4);
      R(a - 1, 118, 10, 4, '#796653'); R(a - 1, 118, 10, 1, '#ac967b');
    }
  }
  // A covered way. The ends of the joists show under the rail.
  R(254, 47, 72, 38, dark);
  R(263, 52, 54, 17, '#302324');
  for (const x of [268, 282, 296, 310]) {
    R(x, 50, 4, 18, timber); R(x, 51, 1, 17, edge);
  }
  for (const d of [-1, 1]) landLimb(R, 290 + d * 15, 53, 290 + d * 4, 65, 3, 3, end);
  R(261, 66, 58, 12, '#995e37');
  for (let x = 262; x < 318; x += 5) { R(x, 66, 1, 11, end); R(x + 1, 66, 1, 11, edge); }
  R(260, 65, 60, 2, snow ? '#e1e8ea' : edge);
  R(260, 76, 60, 3, end); R(260, 76, 60, 1, edge);
  for (let x = 266; x < 316; x += 8) { R(x, 79, 5, 5, '#2e201c'); R(x, 79, 4, 3, timber); }
  fortRoof(R, 255, 43, 70, 3, snow);
  for (const x of [232, 316]) {
    R(x, 42, 32, 80, dark);
    for (let y = 53; y < 117; y += 6) {
      R(x + 1, y, 30, 5, timber); R(x + 2, y, 27, 1, '#a2693f');
      R(x + 5 + y % 11, y + 3, 10, 1, end);
    }
    for (const j of [0, 26]) {
      const a = x + j;
      R(a, 36, 6, 86, end); R(a + 1, 36, 4, 82, '#9c6238'); R(a + 3 - 2 * sun, 36, 1, 82, edge);
      for (const y of [60, 81, 111]) gallowsIron(R, a - 1, y, 8, 4);
    }
    R(x - 2, 117, 36, 5, '#68554b'); R(x - 2, 117, 36, 1, '#b59d7f');
    for (const y of [69, 94]) {
      R(x + 13, y, 6, 12, '#b07b4c'); R(x + 14, y, 4, 11, '#2e201c');
    }
    R(x, 30, 32, 17, '#362524');
    for (const j of [0, 10, 19, 28]) {
      R(x + j, 31, 4, 16, timber); R(x + j, 34, 1, 13, edge);
    }
    R(x - 3, 46, 38, 12, end);
    for (let j = -2; j < 34; j += 4) {
      R(x + j, 46, 3, 10, '#a66c3e'); R(x + j + 2, 46, 1, 10, timber);
    }
    R(x - 4, 45, 40, 2, snow ? '#eef3f9' : edge); R(x - 4, 55, 40, 3, dark);
    for (const j of [2, 23]) landLimb(R, x + j + 2, 65, x + j + 5, 58, 4, 4, timber, dark, edge);
    fortRoof(R, x - 6, 20, 44, 6, snow);
    R(x + 12, 17, 8, 4, '#9e4329'); R(x + 13, 17, 6, 1, snow ? '#eef3f9' : '#dc7845');
    R(x + 13, 87, 6, 3, '#392c2b'); R(x + 12, 86, 8, 1, '#a28a68');
  }
}

function fortRoof(R, x, y, w, rows, snow) {
  for (let j = 0; j < rows; j++) {
    const inset = (rows - j - 1) * 3, l = x + inset, n = w - 2 * inset;
    R(l, y, n, 2, '#a34129'); R(l, y, n, 1, snow && j < rows - 1 ? '#ecf1f3' : '#db7844');
    for (let i = j % 2; i < n; i += 5) R(l + i, y, 1, 2, snow && j < rows - 1 ? '#bdd0d9' : '#73301f');
    y += 2;
  }
  R(x, y, w, 3, '#4e2a21'); R(x, y, w, 1, '#7a3725');
}

// At a siege the two leaves meet behind the bar. On other days
// the road runs out between them and away over the fields.
function fortGate(R, closed, season, night, snow) {
  const dark = '#412b25', iron = '#352c2b';
  if (closed) {
    R(264, 84, 52, 38, dark);
    for (let i = 0; i < 10; i++) {
      const x = 265 + 5 * i;
      R(x, 85, 4, 36, i % 3 ? '#784727' : '#8f5633'); R(x, 85, 1, 35, '#a8673a');
    }
    R(289, 84, 2, 38, '#221a1b');
    for (const d of [-1, 1]) {
      landLimb(R, 290 + d * 22, 117, 290 + d * 4, 89, 4, 4, '#85512f', dark, '#b27b4b');
      for (const y of [88, 114]) gallowsIron(R, d < 0 ? 264 : 301, y, 15, 4);
    }
    R(260, 99, 60, 7, iron); R(260, 99, 60, 5, '#754024'); R(260, 99, 60, 1, '#b98652');
    for (const x of [266, 306]) gallowsIron(R, x, 98, 8, 8);
    for (const [x, y] of [[272, 94], [300, 95], [284, 111]]) {
      R(x, y, 9, 1, '#dab97e'); R(x + 7, y - 1, 2, 3, '#a8a9a1'); R(x, y - 1, 3, 1, '#a42f22');
    }
    return;
  }
  // The fields beyond the gate darken with the sky.
  const far = c => mixHex(c, '#141c34', 0.62 * night);
  R(264, 84, 52, 38, far(['#8fa98a', '#8fa680', '#a39a72', '#8a9088'][season]));
  R(264, 104, 52, 18, far(['#9cae62', '#a0a85a', '#a89858', '#8a8c68'][season]));
  for (let i = 0; i < 12; i++) {
    const h = 2 + i * 5 % 4;
    R(266 + i * 4, 104 - h, 4, h + 1, far('#50683e'));
  }
  for (let y = 103; y < 122; y++) {
    const w = 2 + Math.round((y - 103) * 0.95);
    R(290 - w, y, w * 2, 1, far('#b8a47a'));
    for (const d of [-1, 1]) R(290 + Math.round(w * 0.57) * d, y, 1, 1, far('#917c58'));
  }
  if (snow > 0.03) R(264, 84, 52, 38, 'rgba(223,231,237,' + (0.7 * snow * (1 - night * 0.6)).toFixed(2) + ')');
  for (const x of [264, 310]) {
    R(x, 84, 6, 38, dark); R(x + 2, 84, 2, 38, '#6c4429');
    for (const y of [88, 114]) R(x, y, 6, 3, iron);
  }
  R(264, 84, 52, 3, dark); R(270, 87, 40, 4, 'rgba(32,18,14,.28)');
}

// A sentry takes a moment at each end of the walk. He looks
// towards a visitor without breaking stride or changing hands.
function fortWatch(E, me, nearTo) {
  const c = (E.T * 0.03) % 1, d = c < 0.5 ? 1 : -1;
  const u = clamp(((c < 0.5 ? c : 1 - c) - 0.025) / 0.45, 0, 1), x = Math.round(60 + 150 * u);
  const watch = nearTo(x, 172, 130), kit = soldierKit({ knob: '#e8b545' });
  E.P0(x, 96, d, { staff: 1, tunic: '#a8261c', skin: TOWN_SKINS[1], hair: '#2a1c14',
    behind: true, turn: watch && (me.x > x ? 1 : -1) !== d, moving: u > 0 && u < 1, walk: E.T * 7,
    hand: [4, -26], held: { to: [6, -47], c: '#693e25' }, on(P, A) {
      kit(P, A);
      P(5, -48, 3, 5, '#7a8189'); P(6, -50, 1, 7, '#e5dacf');
      P(5, -43, 3, 2, '#9a2921'); P(6, -26, 1, 14, '#70442a');
      P(-4, -28, 7, 4, '#6c6661'); A(-4, -28, 7, 1, '#d8cdc1'); A(-4, -26, 6, 1, '#aaa6a1');
    } });
}

// The same four keep their places, even as the front foot changes.
// They step in together, put their blades out, then take guard again.
function fortSquad(E, people) {
  const beat = Math.sin(E.T * 1.6), fwd = Math.round(beat * 4), reach = clamp((beat - 0.25) / 0.6, 0, 1);
  const thrust = Math.round(3 * reach), kit = soldierKit({ steel: '#929ba5' });
  for (let i = 0; i < 4; i++) {
    const x = 214 + 26 * i + fwd;
    people.push([166 + i * 0.01, () => E.P(x, 166, 1, {
      staff: 1, skin: TOWN_SKINS[i], tunic: '#a8261c', hair: '#2a1c14',
      moving: Math.abs(beat) < 0.8, walk: E.T * 6,
      hand: [5 + thrust, -23], held: { to: [7 + Math.round(11 * reach), -36 + Math.round(12 * reach)], c: '#d6e0e1' },
      on(P, A) {
        kit(P, A);
        P(-4, -27, 7, 9, '#6c737d');
        for (let y = -27; y < -18; y += 3) {
          A(-4, y, 7, 1, '#adb3b2'); A(-4, y + 2, 7, 1, '#494850');
        }
        A(-3, -27, 1, 8, '#73402a'); A(-3, -24, 1, 1, '#efb956');
        if (thrust < 2) P(6 + thrust, -24, 4, 1, '#c88a3d');
        else P(8 + thrust, -25, 1, 4, '#c88a3d');
        const a = 1 + Math.floor(thrust / 2);
        P(a, -28, 7, 17, '#762322'); P(a + 1, -28, 5, 17, '#b83427');
        A(a, -28, 7, 1, '#f1bf64'); A(a, -12, 7, 1, '#c99045'); A(a, -27, 1, 15, '#e39a49');
        A(a + 3, -26, 1, 13, '#e3a347'); A(a + 2, -21, 4, 4, '#682e24');
        A(a + 2, -21, 3, 3, '#d79535'); A(a + 2, -21, 2, 1, '#ffdc80');
      }
    })]);
  }
}

// The raised roof carries the same red flag as the little fort
// seen from the gallows. The cloth moves away from its pole in waves.
function fortFlag(R, T, gust) {
  R(289, 7, 2, 36, '#583422'); R(289, 7, 1, 36, '#986238');
  R(288, 6, 4, 4, '#b47b2d'); R(289, 5, 2, 3, '#ffdc70');
  for (let j = 0; j < 25; j++) {
    const wave = Math.sin(T * 3.6 - j * 0.36), y = 11 + Math.round(wave * (1.8 + 2 * gust) * j / 24);
    const h = j < 20 ? 12 : 10;
    R(291 + j, y, 1, h, wave < -0.3 ? '#891d1c' : wave > 0.45 ? '#ce3924' : '#af2720');
    R(291 + j, y, 1, 1, '#ed8745');
    R(291 + j, y + h - 1, 1, 1, '#741d1d');
    if (j < 3 || j === 18) R(291 + j, y + 1, 1, h - 2, '#e7ae41');
    if (Math.abs(j - 10) <= 3) {
      const k = 3 - Math.abs(j - 10);
      R(291 + j, y + 5 - k, 1, k * 2 + 1, '#ffcf62');
    }
  }
}

// The cohort's eagle, the discs below it, and two locks on the chest.
function fortStandard(E, T, gust) {
  const R = E.R, gold = '#dc9a37', light = '#ffe289', deep = '#784124';
  E.stands(168);
  R(185, 79, 2, 89, '#5d3424'); R(185, 80, 1, 83, '#be8240');
  for (const d of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = 186 + d * (i + 2), y = 76 - Math.floor(i / 2);
      R(x, y, 1, 6 - Math.floor(i / 2), deep); R(x, y, 1, 4 - Math.floor(i / 2), gold);
      R(x, y, 1, 1, light);
    }
  }
  R(184, 75, 5, 8, deep); R(185, 74, 3, 8, gold); R(185, 72, 4, 3, light);
  R(188, 73, 3, 1, gold); R(187, 73, 1, 1, '#442421');
  R(178, 83, 17, 3, deep); R(178, 83, 17, 1, light); R(179, 84, 15, 1, gold);
  for (let j = 0; j < 17; j++) {
    const y = 87 + Math.round(j / 16 * (1.2 + gust) * Math.sin(T * 3.2 - j * 0.35));
    R(178 + j, y, 1, 19, j < 3 || j >= 14 ? '#83231e' : '#b62c1d');
    R(178 + j, y + 17, 1, j % 2 ? 2 : 4, gold);
    if (j === 1 || j === 15) R(178 + j, y, 1, 16, light);
    if (j > 3 && j < 13) {
      const h = 4 - Math.abs(8 - j);
      R(178 + j, y + 8 - h, 1, 2 * h + 1, gold);
      R(178 + j, y + 8 - h, 1, 1, light);
    }
  }
  for (const y of [115, 126, 137]) {
    landBlob(R, 186, y, 4, 5, deep); landBlob(R, 186, y - 1, 3, 3, gold); R(184, y - 3, 3, 1, light);
  }
  E.stands(168);
  R(194, 155, 20, 13, '#442923'); R(195, 156, 18, 10, '#915130');
  R(194, 159, 20, 2, '#533226'); R(195, 155, 18, 1, '#c78e4d');
  for (const x of [195, 211]) { R(x, 155, 2, 12, '#474244'); R(x, 156, 1, 10, '#77706a'); }
  for (const x of [198, 206]) {
    R(x + 1, 157, 3, 4, '#383237'); R(x, 159, 5, 5, deep);
    R(x, 159, 4, 4, gold); R(x + 1, 159, 3, 1, light); R(x + 2, 161, 1, 2, '#48221b');
  }
  E.stands();
}

// Wheel marks lead from the gate. In front of the chest the same
// four pairs of boots have worn the dust away in short lines.
function fortGround(R) {
  R(0, 122, 590, 68, '#b29a70');
  for (let y = 122; y < 190; y++) {
    const w = 19 + Math.round((y - 122) * 0.67);
    R(290 - w, y, w * 2, 1, '#bea77c');
    for (const d of [-1, 1]) {
      const x = 290 + d * Math.round(w * 0.57);
      if (y % 12 !== 5) R(x - 1, y, 3, 1, '#a38b64');
      R(x + 2, y, 1, 1, '#cdb78e');
    }
  }
  landBlob(R, 273, 165, 104, 9, '#b8a175');
  for (let i = 0; i < 320; i++) {
    const x = (i * 97 + 13) % 588, y = 126 + Math.round(wildHash(i, 8, 62) * 61);
    R(x, y, 2 + i % 6, 1, i % 3 ? '#a38e65' : '#d1bd95');
  }
  for (const x of [214, 240, 266, 292]) {
    R(x - 9, 165, 18, 2, '#9f805a'); R(x - 7, 167, 13, 1, '#d4b780');
    for (let j = 0; j < 4; j++) R(x - 7 + j * 4, 164 + j % 2, 2, 1, '#8b6b47');
  }
  for (let i = 0; i < 40; i++) {
    const y = 184 - Math.round(Math.sin(i / 40 * Math.PI) * 2);
    R(i * 4, y, 4, 2, '#9f8459'); R(i * 4, y + 2, 4, 1, '#c5ae85');
  }
}

// Headquarters and stores have the same deep eaves. A tent shows
// its long side and the flap tied back on the side towards the gate.
function fortEaves(R, x, y, w, snow) {
  const dark = '#4d3024';
  for (let j = 0; j < 4; j++) {
    const a = x + 6 - 2 * j, n = w - 12 + j * 4, b = y + j * 3;
    R(a, b, n, 3, snow ? '#adb9be' : '#865733');
    R(a, b, n, 1, snow ? '#f1f3f4' : '#c58a52');
    for (let q = 2 + j % 2 * 4; q < n; q += 8) R(a + q, b + 1, 1, 2, snow ? '#899ca9' : dark);
  }
  R(x, y + 12, w, 2, dark);
  for (let j = 5; j < w; j += 10) R(x + j, y + 14, 3, 2, dark);
}

function fortCamp(R, snow) {
  for (const [x, w] of [[60, 114], [346, 56]]) {
    R(x, 108, w, 42, '#98643c');
    for (let q = 0; q < w; q += 7) {
      R(x + q, 108, 1, 42, '#6f4027'); R(x + q + 1, 108, 1, 42, '#b27c46');
    }
    R(x, 144, w, 5, '#764928'); R(x, 149, w, 1, '#513222');
    for (const a of [x, x + w - 5]) {
      R(a, 103, 5, 47, '#5d3724'); R(a, 103, 1, 47, '#be884c');
    }
  }
  R(60, 103, 114, 6, '#694029'); fortEaves(R, 54, 90, 126, snow);
  R(98, 117, 28, 33, '#583122'); R(102, 120, 20, 30, '#34241e');
  R(96, 116, 32, 3, '#502b1e'); R(96, 116, 32, 1, '#cd995b');
  R(101, 149, 22, 1, '#c7a077');
  for (const x of [91, 129]) {
    R(x, 112, 4, 33, '#673922'); R(x, 112, 1, 33, '#d39a58');
  }
  for (const x of [73, 142]) {
    R(x, 116, 15, 13, '#603720'); R(x + 2, 118, 11, 9, '#382520');
    R(x - 1, 128, 17, 2, '#4d3024'); R(x - 1, 128, 17, 1, '#ab703f');
  }
  R(350, 112, 48, 38, '#34241e'); fortEaves(R, 342, 98, 64, snow);
  for (let r = 0; r < 2; r++) for (let q = 0; q < 4; q++) {
    const x = 412 + q * 39 + r * 7, y = 130 + r * 21, h = 15 + r * 6;
    const side = 9 + r * 3, pale = snow ? '#e3e5dc' : '#dec392', hem = snow ? '#a9b5bc' : '#a47851';
    R(x, y - 1, side + h, 2, 'rgba(0,0,0,.22)');
    for (let j = 0; j < h; j++) {
      const w = Math.round(j * 0.54), a = x + Math.floor(h / 2), b = y - h + j;
      R(a - w, b, side + 2 * w, 1, hem); R(a - w, b, 1 + 2 * w, 1, pale);
      R(a + w, b, 1, 1, '#865236'); R(a + w + side - 2, b, 1, 1, '#8e6744');
      if (j > h * 0.42) R(a - Math.floor(w / 3), b, 1 + Math.floor(w * 0.68), 1, '#452f28');
    }
    R(x + Math.floor(h / 2), y - h - 1, side, 2, pale);
  }
}

PLACE_SCENES.land_fort = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = fortFacts(), night = sky.night, gust = wx.gust || 0;
  const woodD = '#5a4326', red = '#a8261c', snow = E.snow > 0.3;
  const { scn, me, nearTo } = landHere(FORT.name);
  // what the place remembers while it is looked at: Sulca just found out (marched off, marchT; or only found out, loose), a day's drill just begun (drillT)
  if (scn) { if (scn.lockedWas === false && f.locked) { if (scn.told && /locked up/.test(scn.told.html)) scn.marchT = T; else scn.loose = true; }
    if (scn.usedWas === false && f.used && !f.contract) { scn.drillT = T; scn.drillEnd = undefined; }
    if (scn.drillT !== undefined && scn.drillEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.drillT > 9) scn.drillEnd = T + 9; } }
  if (scn) { scn.lockedWas = !!f.locked; scn.usedWas = !!f.used; }
  const F = fortFolk(f, T), drilling = scn && scn.drillT !== undefined && (scn.drillEnd === undefined || T < scn.drillEnd);
  fortWatch(E, me, nearTo);
  // When the brush is keeping the lamplight off the hidden part
  // of the sentry it must see each timber laid over him.
  if (sceneKeeps(ctx)) landKept(E, 'fort-wall|' + sceneSun + '|' + snow, 14, 108, put => fortWall(put, sceneSun, snow));
  else fortWall(R, sceneSun, snow);
  fortGate(R, f.errand && f.errand.kind === 'errand_fight', E.season, night, E.snow);
  fortFlag(R, T, gust);
  E.lamp(248, 85, 122); E.lamp(332, 85, 122);
  // ---- the parade ground ----
  E.bare(() => landKept(E, 'fort-ground', 122, 68, fortGround));
  { const g = ctx.createLinearGradient(0, 122, 0, 136); g.addColorStop(0, 'rgba(30,20,8,.26)'); g.addColorStop(1, 'rgba(30,20,8,0)'); ctx.fillStyle = g; ctx.fillRect(0, 122, 590, 14); }      // the shade of the palisade, lying along its foot
  landAir(E, 122, { far: 0 });
  E.wet(122);
  if (E.snow > 0.03) { ctx.globalAlpha = 0.6 * E.snow; R(0, 122, 590, 68, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- the headquarters hut, the lock-up at its end, the standard and the pay chest ----
  E.shade(26, 150, 150);
  E.shade(344, 150, 60);
  landKept(E, 'fort-camp|' + snow, 88, 64, put => fortCamp(put, snow));
  for (const x of [75, 144]) {
    if (night > 0.4) R(x, 118, 11, 9, '#f5bc58');
    for (let j = 2; j < 11; j += 3) R(x + j, 118, 1, 9, '#59351e');
  }
  R(28, 112, 32, 38, '#8a6a3a'); for (let q = 0; q < 32; q += 8) R(28 + q, 112, 1, 38, woodD); R(26, 108, 36, 5, '#6e6038'); R(34, 124, 20, 18, '#17100a'); for (let q = 0; q < 20; q += 4) R(34 + q, 124, 1, 18, '#6e757c'); R(34, 132, 20, 1, '#6e757c');      // the lock-up, and its bars
  if (F.caged) { R(40, 128, 7, 7, '#d6a47a'); R(40, 127, 7, 2, '#3a2a1c'); R(42, 131, 1, 1, '#1c1310'); R(45, 131, 1, 1, '#1c1310'); R(37, 136, 3, 3, '#d6a47a'); R(48, 136, 3, 3, '#d6a47a'); for (let q = 0; q < 20; q += 4) R(34 + q, 124, 1, 18, '#6e757c'); }      // Sulca, looking out
  fortStandard(E, T, gust);
  // ---- the quartermaster's store, the tent lines, the cook's fire, the horse lines ----
  E.amphora(358, 150); E.amphora(366, 150, '#a8643a'); E.sack(380, 150); E.sack(390, 150, '#d8cfc0'); E.crate(384, 140, 12, 8); R(354, 122, 40, 1, woodD); for (let q = 0; q < 5; q++) R(356 + q * 8, 117, 4, 5, q % 2 ? '#b8703c' : '#8d9094');
  E.stands(176, { deep: 8 });      // (the fire: as far back as its ring of stones goes)
  for (let q = 0; q < 8; q++) { const a = q / 8 * Math.PI * 2; R(Math.round(472 + Math.cos(a) * 8) - 2, Math.round(172 + Math.sin(a) * 3) - 1, 4, 3, q % 2 ? '#8f8a80' : '#b5ad9c'); } R(468, 164, 9, 6, '#2e2a28'); R(467, 163, 11, 1, '#4a4440'); R(466, 156, 1, 14, woodD); R(478, 156, 1, 14, woodD); R(466, 156, 13, 1, woodD); E.flame(472, 172, 6); E.fire(472, 168, 18); E.lamp(472, 168);
  E.stands();
  for (let q = 0; q < 5; q++) { const u = (T * 0.11 + q * 0.2) % 1; ctx.globalAlpha = 0.4 * (1 - u); R(472 + Math.round(u * 12 * (1 + gust * 3) + Math.sin(u * 6 + q) * 2), 160 - Math.round(u * 26), 2 + Math.round(u * 4), 2, '#e8e2d8'); } ctx.globalAlpha = 1;
  E.stands(162); R(530, 150, 52, 2, woodD); R(532, 150, 2, 12, woodD); R(578, 150, 2, 12, woodD); E.stands(); E.animal('horse', 543, 164, -1, { c: '#6a4a2e', seed: 1 }); E.animal('mule', 565, 167, -1, { c: '#8a7a6a', seed: 2, graze: landGrazes(T, 2) });      // (an officer's horse, and the mule that thinks it is one)
  // ---- whoever is here ----
  const people = [];
  fortSquad(E, people);
  if (F.C) { const p = F.C, x = Math.round(p.x), y = Math.round(p.y); people.push([y, () => { const kit = soldierKit({ steel: '#c1c7cc', across: red }); E.P(x, y, p.d, { tunic: red, skin: '#c9966c', hair: '#8a8a8a', item: 'staff', moving: !!p.moving, walk: T * 8, on: (P, A) => { kit(P, A); A(-4, -26, 8, 12, 'rgba(193,199,204,.55)'); if (p.point && Math.sin(T * 3) > 0) P(6, -30, 6, 1, '#7a5a2a'); } }); }]); }      // the centurion: his crest across, his mail, and his vine staff
  if (F.Q) { const p = F.Q, x = Math.round(p.x), y = Math.round(p.y); people.push([y, () => { E.P(x, y, p.d, p.thin ? { staff: 1, tunic: '#c9c0aa', skin: '#d6a47a', hair: '#2a1c14', item: 'scroll' } : { staff: 1, tunic: '#7a8a5a', skin: '#e3b48f', hair: '#6a4a2a', boots: '#a8452e', on: (P, A) => { P(-5, -24, 10, 8, '#7a8a5a'); A(-5, -24, 2, 8, '#5a6a3e'); A(-5, -17, 10, 1, '#5a6a3e'); if (f.contract && Math.sin(T * 2) > 0.3) { P(4, -22, 2, 3, '#e3b48f'); P(2, -22, 2, 3, '#e3b48f'); } } }); }]); }      // Sulca: the belly, and the new boots (rubbing his hands, if the school is in it with him); or the thin man who has his store
  if (F.march) { const p = F.march, x = Math.round(p.x), y = Math.round(p.y); people.push([y, () => { E.P(x, y, -1, { staff: 1, tunic: '#7a8a5a', skin: '#e3b48f', hair: '#6a4a2a', boots: '#a8452e', moving: true, walk: T * 8, on: (P, A) => { P(-5, -24, 10, 8, '#7a8a5a'); A(-5, -24, 2, 8, '#5a6a3e'); } }); }]); people.push([y - 0.5, () => landSoldier(E, x + 16, y - 2, -1, { moving: true, walk: T * 8 + 1, skin: TOWN_SKINS[2], item: 'staff' })]); people.push([y + 0.5, () => landSoldier(E, x - 16, y + 2, -1, { moving: true, walk: T * 8 + 2, skin: TOWN_SKINS[3] })]); }      // marched across his own parade ground, a soldier before and behind
  people.push([173, () => { const st = Math.sin(T * 3) > 0; E.P(488, 174, -1, { tunic: '#8a8a7a', apron: '#e8e2d2', skin: TOWN_SKINS[0], hair: '#3a2a1c', item: 'ladle' }); if (st) R(476, 162, 2, 1, '#e8e0d0'); }]);                                                                 // the cook, at his pot
  if (f.errand && !landWaiting(E, people, f.errand) && f.errand.kind !== 'errand_fight') people.push([178, () => { landSoldier(E, 520, 178, -1, landTablet('#f2ecd8')); }]);      // an optio with a tablet, sent to find the school
  people.push(...landParty(E, { from: 0, mule: [40, 176], lanista: [140, 182],
    pose: (x, y, d, look) => { if (drilling) landSpar(E, x, y, d, look, 0); else E.P(x, y, d, look); },
    at: [[118, 180], [100, 187], [82, 181], [64, 188], [128, 189], [46, 184], [108, 173], [30, 188]], rest: null }));
  E.byDepth(people);
  landShown(E, FORT.name, f);
} };

// =====================================================================================================
// THE FERRY
// Where the road meets the river: the ferryman's house on this bank, a bell on a post to call the boat, a jetty, and a
// rope across the water that the boat is hauled along, with the far bank at the right of the picture. Charax takes the
// fares at the head of the jetty and his boy works the boat. How the story of the bell under the water stands is how
// the boat runs: by day only until it is settled (and at dusk there are people on the jetty who dare not cross), at any
// hour if the bell was silenced, and from noon if it was moved to noon. If it rings still, Charax stands
// bareheaded to hear his brother's name, and sits at his own door afterwards.
// =====================================================================================================
const FERRY = { name: $t('lands.FERRY.name.the_ferry') };
const ferryShore = y => 300 - Math.round((y - 122) * 0.2), ferryFar = y => 540 + Math.round((y - 122) * 0.25);      // the water's edge on this bank and on that, at y
function ferryFacts() {
  const { t, end, sites } = landStory(FERRY.name, 'ferry');
  return { t, end, open: !t.done, silent: end === 'silent', noon: end === 'noon', kept: end === 'kept', used: landUsed(FERRY.name),
    ...landFolk(sites) };
}
// Noon here is the sun over the middle of the picture, as it is at the drowned temple.
// The little bell on the jetty calls the boat. Only the temple bell sets the hour.
function ferryRuns(f, T) {
  if (f.silent) return true;
  const sky = yardSky(T);
  return f.noon ? !!sky.sun && sky.sun[0] >= 295 : sky.night < 0.1;
}
// As the hour changes he goes between the bench and the head
// of the jetty by the road, past the rack and the bell post.
function ferryMan(f, T, runs = ferryRuns(f, T), sc) {
  const bare = !runs && f.kept && yardSky(T).night < 0.75;
  const to = runs || bare ? 290 : 152, last = sc && sc.charax;
  let x = to;
  if (last && T >= last.t) {
    const reach = 32 * (T - last.t);
    x = last.x + clamp(to - last.x, -reach, reach);
  }
  const man = { x: Math.round(x), y: 172, sits: false, bare: false };
  if (x !== to) { man.d = to > x ? 1 : -1; man.y += Math.round(4 * Math.sin((x - 152) / 138 * Math.PI)); }
  else if (to === 152) { man.sits = true; man.y = 166; }
  else man.bare = !!bare;
  if (sc) sc.charax = { x, t: T, man };
  return man;
}
LAND_SCENES[FERRY.name] = { key: 'land_ferry', facts: ferryFacts,
  // this bank, and the jetty: the river is not walked into
  walk: { top: 152, foot: 188, start: [120, 182] },
  spots(f) {
    const sc = landOn(), out = [], c = sc && sc.charax ? sc.charax.man : ferryMan(f, sceneClock()), cb = c.sits ? [140, 138, 166, 168] : [c.x - 13, c.y - 42, c.x + 13, c.y + 2];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_ferryman'), box: cb, at: c.sits ? [172, 174] : [c.x - 22, 178], mark: [c.sits ? 152 : c.x, c.sits ? 130 : c.y - 46], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [176, 132, 238, 188] : [208, 136, 234, 180], at: f.errand.kind === 'errand_fight' ? [160, 184] : [198, 182], mark: f.errand.kind === 'errand_fight' ? [196, 128] : [221, 130], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'charax', name: f.t.step || f.t.done ? $t('lands.spots.name.charax_the_ferryman') : $t('lands.spots.name.the_ferryman'), box: cb, look: f.silent ? $t('lands.spots.look.he_crosses_at_any_hour_now_and') : f.kept ? $t('lands.spots.look.he_ties_up_when_the_bell_begins') : f.noon ? $t('lands.spots.look.he_waits_for_the_bell_at_noon') : c.sits ? $t('lands.spots.look.he_has_tied_up_for_the_night') : $t('lands.spots.look.he_takes_the_fares_and_watches') });
    out.push({ id: 'bell', name: $t('lands.spots.name.the_bell_on_the_post'), box: [262, 118, 284, 140], look: $t('lands.spots.look.to_call_the_boat_from_the_far'), on: () => { const sc = landOn(); if (sc) sc.bellT = sceneClock(); SFX.ui('chime'); } });
    out.push({ id: 'boat', name: $t('lands.spots.name.the_boat'), box: [340, 148, 520, 178], look: $t('lands.spots.look.flat_wide_and_tarred_every') });
    out.push({ id: 'house', name: $t('lands.spots.name.the_ferrymans_house'), box: [60, 94, 164, 150], look: $t('lands.spots.look.plaster_and_tile_and_nets_on_the') });
    out.push({ id: 'far', name: $t('lands.spots.name.the_far_bank'), box: [538, 110, 590, 160], look: $t('lands.spots.look.the_road_goes_on_from_there_to') });
    out.push(landWayOut());
    return out;
  } };

// Eight seconds over and eight back, slowing at each landing. When the
// light goes the last boat comes home before the boy makes it fast.
function ferryTrip(T, runs, sc) {
  if (sc) {
    if (sc.ferryWas === false && runs && !sc.homeT) sc.castT = T;
    if (sc.ferryWas && !runs) {
      const a = (T - (sc.castT || 0)) % 30;
      if (a > 6 && a < 29) sc.homeT = T + 29 - a;
    }
    if (runs || T >= sc.homeT) sc.homeT = undefined;
    sc.ferryWas = runs;
  }
  const tied = !runs && !(sc && sc.homeT), time = tied ? 0 : Math.max(0, T - (sc && sc.castT || 0)), a = time % 30;
  const d = a < 16 ? 1 : -1, t = d > 0 ? a - 6 : a - 18, u = clamp(t, 0, 8);
  // A second getting up to speed, six hauling steadily, a second coasting in.
  const s = (u < 1 ? u * u / 2 : u > 7 ? 7 - (8 - u) ** 2 / 2 : u - 0.5) / 7;
  const x = Math.round(360 + (d > 0 ? s : 1 - s) * 154), y = 168 + Math.round(Math.sin(T * 1.8) * 0.7);
  // While the fares change the boy walks to the other end.
  const far = clamp((a - 14.5) / 2.8, 0, 1), home = clamp((a - 26.5) / 2.5, 0, 1);
  const pilot = x - 17 + Math.round(34 * (far - home));
  return { x, y, d, pilot, walking: far > 0 && far < 1 || home > 0 && home < 1, tied, moving: t > 0 && t < 8, trip: Math.floor(time / 30) * 2 + (d < 0 ? 1 : 0) };
}

// The hemp hangs lower at midstream. Each hand holds one place on
// the rope while the boat moves under it, then reaches ahead again.
const ferryLine = x => 131 + Math.round(3 * Math.sin((x - 300) * Math.PI / 246));
function ferryGrip(b, far) {
  const step = ((b.x - 360) * b.d + 168 + (far ? 7 : 0)) % 14;
  const reach = step < 10 ? 14 - step : 4 + Math.round((step - 10) * 2.5);
  const x = b.x + b.d * (reach - 17);
  return [reach, ferryLine(x) - b.y + (step > 10 ? 2 : 0)];
}

// The hull is tarred to the waterline. The guides on the two ends
// and the two hands ride the same line between the posts.
function ferryBoat(E, b) {
  const { R, T } = E, { x, y, d, moving, tied, trip } = b;
  const tar = '#352526', planks = '#805134', rail = '#c28a51', iron = '#494141';
  R(x - 23, y + 6, 46, 2, 'rgba(10,39,49,.42)'); R(x - 19, y + 8, 38, 2, 'rgba(10,39,49,.2)');
  for (const gx of [x - 23, x + 22]) {
    const gy = ferryLine(gx);
    R(gx, gy, 1, y - gy, '#68432b'); R(gx - 2, gy - 2, 5, 5, iron); R(gx - 1, gy - 1, 3, 3, '#b48d51'); R(gx, gy, 1, 1, tar);
  }
  R(x - 22, y - 5, 44, 9, tar); R(x - 21, y - 4, 42, 1, rail); R(x - 20, y - 2, 40, 3, '#5c3926');
  for (let i = -17; i <= 17; i += 8) R(x + i, y - 3, 2, 3, planks);
  R(x - 24, y - 2, 48, 5, tar); R(x - 23, y + 3, 46, 2, tar); R(x - 20, y + 5, 40, 2, '#231e24');
  R(x - 23, y - 1, 46, 1, rail); R(x - 22, y, 44, 1, '#9e4430'); R(x - 21, y + 2, 42, 1, planks);
  for (const dx of [-24, 21]) {
    R(x + dx, y - 6, 3, 8, tar); R(x + dx, y - 6, 3, 1, rail); R(x + dx + 1, y - 5, 1, 6, planks);
  }
  for (let dx = -18; dx <= 18; dx += 9) R(x + dx, y, 1, 1, '#edc781');
  if (tied) {
    R(x - 24, y - 7, 4, 2, '#caa269'); R(x - 24, y - 4, 4, 1, '#caa269');
  }
  if (moving) {
    for (let i = 0; i < 7; i++) {
      const u = (T * 1.2 + i / 7) % 1, w = 1 + Math.round((1 - u) * 5);
      const rx = x - d * (21 + Math.round(14 * u)) - (d > 0 ? w : 0);
      R(rx, y + 4 + Math.round(7 * u) + i % 3, w, 1, u < 0.4 ? 'rgba(224,243,232,.96)' : 'rgba(186,223,217,.54)');
    }
    R(x + d * 22 - 2, y + 4, 5, 1, 'rgba(233,244,220,.94)'); R(x + d * 20 - 2, y + 5, 5, 1, '#b3d8d1');
    for (let q = 1; q >= 0; q--) landSitter(R, x + d * (q * 14 - 5), y - 1, d, townsman(trip * 3 + q * 5));
  }
  const face = moving ? d : b.walking ? (x > 450 ? 1 : -1) : (b.pilot < x ? 1 : -1);
  const boy = { staff: 1, tunic: '#9c573c', skin: '#d6a47a', hair: '#3a2a1c' };
  if (moving) { boy.hand = ferryGrip(b, false); boy.far = ferryGrip(b, true); }
  else if (b.walking) { boy.moving = true; boy.walk = T * 8; }
  else if (!tied) boy.hand = [8, ferryLine(b.pilot + face * 8) - y];
  E.P0(b.pilot, y, face, boy);
}

// The call bell swings from a pin. Its tongue trails the rim, then
// catches it. The board under the brace has lost its last letters.
function ferryBell(R, age) {
  const swing = age >= 0 && age < 2.5 ? (1 - age / 2.5) ** 2 : 0;
  const tilt = Math.sin(age * 11) * swing, x = 276 + Math.round(tilt * 3);
  const dark = '#623c20', bronze = '#cc8228', light = '#ffcf58';
  R(275, 122, 3, 3, dark); R(276, 123, 1, 2, light);
  for (let i = 0; i < 3; i++) R(275 + Math.round(tilt * i), 125 + i, 3, 1, bronze);
  for (let i = 0; i < 7; i++) {
    const h = i === 0 ? 2 : i < 4 ? 3 : i < 6 ? 4 : 5, left = 276 + Math.round(tilt * (1 + i / 3)) - h;
    R(left, 127 + i, h * 2 + 1, 1, dark); R(left + 1, 127 + i, h * 2 - 2, 1, i === 4 ? '#a86422' : bronze);
    R(left + 2, 127 + i, 1, 1, light);
  }
  R(x - 5, 134, 11, 3, dark); R(x - 4, 134, 9, 1, light); R(x - 4, 136, 9, 1, '#392522');
  const clapper = x + Math.round(3 * swing * Math.sin(Math.max(0, age * 11 - 1.1)));
  R(clapper, 136, 1, 3, '#6d4022'); R(clapper - 1, 138, 3, 2, dark); R(clapper, 138, 1, 1, light);
}

// The river narrows to a bend behind the meadows. The distant
// trees, ruts and stones are still even when the reeds are moving.
function ferryBanks(R, season) {
  const grass = ['#83a34e', '#a2a351', '#b0914e', '#838465'][season], dark = shade(grass, 0.82), pale = shade(grass, 1.16);
  const leaf = ['#4c753a', '#506831', '#986834', '#535b49'][season], shadeL = shade(leaf, 0.78);
  R(0, 122, 590, 68, grass);
  for (let i = 0; i < 48; i++) {
    const x = i * 13, h = Math.round(wildHash(i, 7, 830) * 7);
    R(x, 104 - h, 14, 18 + h, mixHex(leaf, '#bcc5ae', 0.54)); R(x + 3, 101 - h, 7, 3, mixHex(leaf, '#bcc5ae', 0.54));
  }
  R(0, 110, 590, 12, mixHex(grass, '#c7d0af', 0.42));
  for (let j = 0; j < 16; j++) {
    const w = 16 + Math.round(104 * j * j / 225), mx = 420 - Math.round(53 * Math.sin(j / 15 * Math.PI));
    R(mx - w, 106 + j, w * 2, 1, j % 4 === 1 ? '#afcfd3' : '#89b0bd');
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < (side < 0 ? 42 : 8); i++) {
      const x = (side < 0 ? 295 - i * 8 : 536 + i * 8), h = 3 + Math.round(9 * wildHash(i, side, 641));
      R(x, 122 - h, 9, h, shadeL); R(x + 1, 120 - h, 6, 2, leaf); R(x - 1, 122 - h, 7, 3, leaf);
    }
  }
  // The road is broad in front of the house. On the other side it
  // disappears round the willow on its way into the marshes.
  for (let j = 0; j < 38; j++) {
    const w = 2 + Math.round(j / 6), x = 588 - Math.round(j * 0.76);
    R(x - w, 124 + j, w * 2, 1, '#bc9e70'); R(x - w + 1, 124 + j, 1, 1, '#9e825e');
  }
  for (let i = 0; i < 220; i++) {
    const gx = (i * 97 + 13) % 300, gy = 126 + Math.round(wildHash(i, 8, 59) * 62);
    if (gx < ferryShore(gy) - 3) R(gx, gy - 1, 1 + i % 4, 1 + (i % 7 === 0 ? 2 : 0), i % 3 ? dark : pale);
  }
  for (let i = 0; i < 49; i++) {
    const x = i * 6, py = 176 - Math.round(5 * Math.sin(i * 0.045)), r = 4 + Math.round(5 * (1 - i / 48));
    R(x, py - r, 6, r * 2, '#bfa06b'); R(x, py - r + 1, 6, r * 2 - 3, '#c9ae7e');
    R(x, py - 2, 6, 1, '#b79769'); R(x, py + 2, 6, 1, '#b79769');
    R(x + 1, py - r + i * 7 % (2 * r), 2 + i % 3, 1, i % 2 ? '#987753' : '#e2c48f');
  }
}

// The current carries short bright seams towards us. Tell the
// water brush about them before we put the timbers in the stream.
function ferryRiver(E) {
  const { R, T, wx } = E, run = T * 0.093;
  E.bare(() => {
    for (let y = 122; y < 190; y++) {
      const x0 = ferryShore(y), x1 = ferryFar(y), k = (y - 122) / 68;
      R(x0, y, x1 - x0, 1, mixHex('#90b8c0', '#32637b', Math.min(1, k * 1.5)));
      const w = 3 + Math.round(2 * Math.sin(y * 1.8) + k * 3);
      R(x0, y, w, 1, '#375956'); R(x1 - w, y, w, 1, '#375956');
      R(x0 + w, y, w, 1, '#487573'); R(x1 - w * 2, y, w, 1, '#487573');
      E.shut(y >= 166 && y < 178 ? 336 : x0, y, 590, y + 1);
    }
    for (let i = 0; i < 94; i++) {
      const u = (run + i * 0.137) % 1, y = Math.round(123 + u * 65), lane = (i * 53) % 215;
      const x = 308 + lane + Math.round((lane - 108) * u * 0.12 + 3 * Math.sin(i + u * 9)), w = 2 + Math.round((3 + i % 9) * Math.sin(u * Math.PI));
      R(x, y, w, 1, i % 3 ? 'rgba(219,242,231,.39)' : 'rgba(23,64,82,.26)');
      if (i % 5 === 0) R(x + 3, y - 1, Math.ceil(w / 2), 1, '#cbe6df');
    }
    for (let y = 122; y < 190; y++) E.water(ferryShore(y), y, ferryFar(y) - ferryShore(y), 1, { far: true });
  });
  landRainRings(E, 30, 5330, 0, 126, 590, 62, (x, y) => x > ferryShore(y) + 5 && x < ferryFar(y) - 5);
  const u = (T * 0.07) % 1;
  if (u < 0.3) {
    const ctx = E.ctx(), rx = 420 + Math.floor(T * 0.07) % 5 * 21, ry = 140 + Math.floor(T * 0.07) % 3 * 9;
    ctx.globalAlpha = 0.6 * (1 - u / 0.3);
    R(rx - u * 20, ry, Math.round(4 + u * 40), 1, '#ffffff'); ctx.globalAlpha = 1;
  }
  for (let y = 126; y < 190; y += 3) {
    if (y >= 165 && y <= 180) continue;
    const blade = E.season >= 2 ? '#9e8a48' : '#698b39', sw = Math.round(Math.sin(T * 1.3 + y) * (0.6 + (wx.gust || 0) * 2));
    E.stands(y + 1, { open: true });
    for (const x of [ferryShore(y) - 1, ferryFar(y) + 1]) {
      R(x, y - 3, 2, 4, '#4b5c2e'); R(x + sw, y - 6, 1, 4, blade);
      if (y % 6 === 0) { R(x + 2, y - 7, 1, 8, blade); R(x + 2, y - 9, 1, 3, '#734528'); }
    }
    E.stands();
  }
}

// The willow on the far bank. The heron steps aside to let the boat
// in, watching the shallows even when the boat lies at the landing.
function ferryWillow(E, b) {
  const { R, T, season } = E, autumn = season === 2;
  const bark = '#4c392b', sun = '#876540', leaf = autumn ? '#9e7830' : '#4c6b37', light = autumn ? '#dca53e' : '#839c40';
  E.stands(144, { open: true });
  R(567, 138, 12, 6, bark); R(569, 104, 7, 37, bark); R(570, 103, 2, 36, sun);
  for (let i = 0; i < 12; i++) {
    R(569 - i, 112 - i * 2, 4, 3, bark); R(574 + i, 117 - i * 2, 3, 4, bark);
  }
  if (season !== 3) {
    landBlob(R, 565, 93, 21, 13, leaf); landBlob(R, 582, 96, 20, 13, leaf);
    landBlob(R, 567, 88, 16, 11, light);
    for (let i = 0; i < 23; i++) {
      const x = 544 + i * 2, h = 6 + i * 7 % 15, y = 94 + i % 4;
      const tip = 82 + Math.round(Math.abs(x - 566) * 0.55) + i * 5 % 7;
      R(x, tip, 2, 5, i % 3 ? light : leaf); R(x - 1, tip + 5, 2, 4, leaf);
      const sway = Math.round(Math.sin(T * 1.7 + i * 0.38) * (1 + (E.wx.gust || 0) * 2));
      R(x, y, 2, h, i % 3 ? leaf : light); R(x + Math.round(sway / 2), y + h - 1, 2, 3, leaf);
      R(x + sway, y + h + 1, 1, 3 + i % 5, i % 2 ? light : leaf);
    }
  }
  E.stands();
  E.stands(158, { open: true });
  const u = clamp((b.x - 458) / 44, 0, 1), x = 562 + Math.round(u * 11), step = u > 0 && u < 1 ? Math.round(Math.sin(u * 11) * 2) : 0;
  const y = 158, white = '#e4e3d4', wing = '#9caeb6';
  R(x - 2, y - 10, 1, 10, '#967448'); R(x + 1 + step, y - 9, 1, 9 - Math.abs(step), '#967448');
  R(x - 4, y - 13, 10, 5, white); R(x - 2, y - 14, 7, 5, wing); R(x + 1, y - 12, 6, 2, '#5d737e');
  R(x - 5, y - 17, 2, 8, white); R(x - 4, y - 20, 2, 5, white); R(x - 6, y - 22, 5, 3, white);
  R(x - 4, y - 22, 5, 1, '#283943'); R(x - 5, y - 21, 1, 1, '#1b1d27'); R(x - 11, y - 20, 5, 1, '#eba93b');
  E.stands();
}

// Tile over old limewash. A fishing net hangs by its corks on
// the wall next to the door, with lead weights along the hem.
function ferryHouse(R, sun, snow) {
  const timber = '#623b27', dark = '#422b24', plank = '#99633c', stone = '#967855';
  R(64, 104, 96, 48, '#dfc99b'); R(sun > 0 ? 144 : 64, 104, 16, 48, '#b49a6e');
  R(64, 109, 96, 10, '#ae8e64'); R(64, 108, 96, 7, '#805d41');
  for (let j = 0; j < 14; j++) {
    R(65 + j * 7, 111, 3, 5, timber); R(65 + j * 7, 115, 2, 1, plank);
    if (j % 3 === 0) R(66 + j * 7, 116, 3, 2, '#957350');
  }
  R(139, 64, 10, 30, '#ac8863'); R(140, 64, 6, 29, '#e2cba2'); R(137, 64, 14, 3, '#6b3929'); R(138, 64, 12, 1, '#c07841');
  for (let j = 0; j < 4; j++) R(141 + j % 2 * 3, 69 + j * 5, 4, 2, '#be885d');
  for (let j = 0; j < 7; j++) {
    const x = 74 - j * 3, y = 78 + j * 5, w = 224 - 2 * x;
    R(x - 1, y, w + 2, 5, '#713827'); R(x, y, w, 4, j % 2 ? '#ac502f' : '#b95d36');
    for (let i = 0; i < w; i += 6) {
      R(x + i, y, 1, 4, '#904127'); R(x + i + 1, y, 2, 4, (i + j * 5) % 7 ? '#d77a43' : '#ea9352');
      R(x + i + 1, y + 3, 2, 1, '#f09850');
    }
    if (snow) {
      R(x, y, w, 4, '#dce6e7'); R(x, y, w, 1, '#f9f7eb');
      for (let dx = 2; dx < w; dx += 9) R(x + dx, y + 4, 2 + (j + dx) % 5, 1, '#c1cfdd');
    }
  }
  R(71, 76, 82, 4, '#853c26'); R(72, 76, 80, 2, snow ? '#ecf4f7' : '#de8246');
  R(54, 112, 116, 2, dark); R(56, 112, 112, 1, timber);
  R(98, 126, 17, 26, dark); R(99, 126, 2, 26, plank); R(112, 126, 2, 26, timber);
  R(101, 127, 11, 25, '#2b2120'); R(96, 124, 21, 4, timber); R(96, 124, 21, 1, plank);
  R(127, 123, 15, 16, dark); R(125, 139, 19, 2, stone); R(125, 139, 19, 1, '#eee1b9');
  for (const x of [120, 142]) {
    R(x, 123, 7, 16, '#3c5045'); R(x + 1, 124, 4, 14, '#567062');
    for (const y of [125, 135]) R(x, y, 6, 2, '#313e38');
  }
  for (let j = 0; j < 23; j++) {
    const fall = Math.round(Math.sin(j * Math.PI / 22) * 3), x = 70 + j;
    R(x, 122 + fall, 1, 1, '#694932');
    for (let r = 1; r <= 17; r++) if ((r + j) % 6 === 0 || (r - j) % 6 === 0) R(x, 122 + fall + r, 1, 1, '#88735a');
    if (j % 5 === 0) { R(x, 121 + fall, 2, 2, plank); R(x, 140 + fall, 2, 2, '#5d5852'); }
  }
}

function ferryHome(E, snow) {
  const { R, night, wx, T } = E, ctx = E.ctx(), lit = night > 0.24;
  E.shade(60, 160, 104);
  if (sceneKeeps(ctx)) landKept(E, 'ferry-house|' + sceneSun + '|' + snow, 64, 88, put => ferryHouse(put, sceneSun, snow));
  else ferryHouse(R, sceneSun, snow);
  E.stands(160, { deep: 8 });
  R(64, 152, 96, 8, '#796249');
  for (let i = 0; i < 12; i++) {
    const x = 64 + 8 * i;
    R(x, 152, 7, 4, i % 4 ? '#b39d79' : '#aa8e65'); R(x, 157, 7, 2, '#998468');
  }
  R(98, 151, 17, 9, '#563822'); R(101, 151, 11, 8, '#2b2120'); R(97, 158, 19, 2, '#ccac7e');
  E.stands();
  for (const x of [129, 135]) for (const y of [125, 132]) R(x, y, 5, 5, lit ? y === 125 ? '#ffcf69' : '#e98e36' : '#40332b');
  if (lit) E.glow(134, 131, 19);
  for (let q = 0; q < 6; q++) {
    const u = (T * 0.1 + q / 6) % 1;
    ctx.globalAlpha = 0.52 * (1 - u);
    R(142 + u * 14 * (1 + (wx.gust || 0) * 3), 62 - u * 28, 3 + Math.round(u * 6), 2, '#eee6d7');
  }
  ctx.globalAlpha = 1;
  E.stands(168); R(144, 160, 22, 3, '#84502e'); R(144, 160, 22, 1, '#c58d53'); R(146, 163, 2, 5, '#54301e'); R(162, 163, 2, 5, '#54301e'); E.stands();
  E.stands(166); R(180, 136, 2, 30, '#593927'); R(206, 136, 2, 30, '#593927'); R(180, 138, 28, 2, '#745035');
  for (let q = 0; q < 5; q++) {
    const x = 184 + q * 5, y = 140 + q % 2 * 2;
    R(x, 140, 1, 5, '#68432f'); R(x, y, 3, 2, '#74838a'); R(x, y + 2, 2, 7, '#596871');
    R(x + 1, y + 3, 2, 5, '#aabac0'); R(x + 1, y + 6, 1, 1, '#33434c');
  }
  E.stands();
}

// A short pier at either end. The edge of the boards is the edge
// of the ground the school can walk on, with the piles below it.
function ferryLanding(E, bellU) {
  const { R, T, night } = E;
  const dark = '#422c22', wood = '#835233', light = '#b17b49', cord = '#d1a66c';
  E.stands(168);
  R(266, 117, 3, 51, dark); R(266, 118, 1, 49, light); R(267, 118, 1, 49, wood);
  R(264, 118, 21, 4, dark); R(264, 118, 21, 1, light); R(265, 119, 19, 2, wood);
  for (let j = 0; j < 6; j++) R(268 + j, 126 - j, 2, 2, dark);
  R(262, 143, 11, 7, dark); R(263, 144, 9, 5, light); R(263, 145, 8, 1, wood); R(266, 147, 4, 1, wood);
  R(265, 120, 4, 1, cord); R(265, 122, 4, 1, cord);
  ferryBell(R, bellU);
  E.stands();
  E.bare(() => {
    R(288, 166, 48, 13, dark);
    for (let q = 0; q < 48; q += 6) {
      const x = 288 + q;
      R(x, 166, 5, 11, q % 4 ? light : '#a47040'); R(x, 166, 5, 1, '#d6a56a'); R(x, 174, 5, 2, wood);
      R(x + 1, 169, 1, 1, dark); R(x + 3, 175, 1, 1, dark);
    }
    R(288, 177, 48, 1, '#714328');
  });
  E.stands(186);
  for (const x of [306, 332]) {
    R(x, 161, 3, 25, dark); R(x, 161, 1, 22, wood); R(x, 161, 3, 1, cord);
    R(x - 1, 164, 5, 2, '#a68250'); R(x - 1, 167, 5, 1, cord);
    R(x - 2, 186, 7, 1, 'rgba(195,228,217,.68)');
  }
  R(332, 143, 2, 19, dark); R(329, 141, 8, 2, dark); R(330, 139, 6, 2, wood);
  R(330, 143, 6, 8, dark); R(331, 143, 4, 6, night > 0.16 ? '#f59a35' : '#b89058');
  if (night > 0.16) {
    R(332, 145, 2, 4, '#ffeb89'); E.lamp(333, 148, 164);
    for (let i = 0; i < 3; i++) R(330 + Math.round(2 * Math.sin(T * 2 + i)), 188 - i, 3 + i, 1, 'rgba(255,188,87,.45)');
  }
  E.stands();
  E.stands(169, { open: true });
  R(539, 161, 24, 5, dark);
  for (let x = 539; x < 563; x += 4) R(x, 159, 3, 5, light);
  for (const x of [540, 556]) R(x, 164, 3, 5, dark);
  E.stands();
  for (const x of [296, 546]) {
    E.stands(168, { open: x > 300 });
    R(x, 125, 4, 43, dark); R(x, 125, 2, 41, wood); R(x, 125, 4, 1, cord);
    for (let j = 0; j < 3; j++) R(x - 1, 129 + j * 2, 6, 1, cord);
    E.stands();
  }
  for (let x = 300; x < 546;) {
    const y = ferryLine(x), start = x;
    while (x < 546 && ferryLine(x) === y) x++;
    R(start, y, x - start, 2, dark); R(start, y, x - start, 1, '#dfbb78');
  }
  for (let x = 302; x < 546; x += 6) R(x, ferryLine(x), 1, 1, '#a47a48');
}

PLACE_SCENES.land_ferry = { wild: true, draw(E) {
  const { R, T, sky } = E, f = ferryFacts(), night = sky.night, snow = E.snow > 0.3;
  const { scn, me, nearTo } = landHere(FERRY.name);
  if (scn && scn.usedWas === false && f.used) scn.newsT = T;
  if (scn) scn.usedWas = !!f.used;
  const runs = ferryRuns(f, T), cm = ferryMan(f, T, runs, scn), newsU = scn && scn.newsT !== undefined ? T - scn.newsT : 99, bellU = scn && scn.bellT !== undefined ? T - scn.bellT : 99;
  const boat = ferryTrip(T, runs, scn);
  E.bare(() => {
    if (sceneKeeps(E.ctx())) landKept(E, 'ferry-banks|' + E.season, 94, 96, put => ferryBanks(put, E.season));
    else ferryBanks(R, E.season);
    // What lies on the ground thaws a little at a time.
    if (E.snow > 0.03) {
      const ctx = E.ctx(), a = ctx.globalAlpha;
      ctx.globalAlpha = a * 0.72 * E.snow;
      for (let y = 122; y < 190; y += 2) {
        R(0, y, ferryShore(y) - 3, 2, '#eef3f9');
        R(ferryFar(y) + 2, y, 588 - ferryFar(y), 2, '#eef3f9');
      }
      ctx.globalAlpha = a;
    }
  });
  ferryRiver(E);
  landAir(E, 122);
  E.wetOn(124, 0, 284);
  ferryWillow(E, boat);
  ferryHome(E, snow);
  ferryLanding(E, bellU);
  // The ducks paddle out of the way of the bow.
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => {
    for (let q = 0; q < 2; q++) {
      const x = 352 + q * 17 + Math.round(Math.sin(T * 0.5 + q * 2) * 5), y = 180 + Math.round(4 * clamp((396 - boat.x) / 32, 0, 1)) + q * 2;
      R(x - 4, y + 2, 12, 1, 'rgba(159,208,219,.7)'); R(x, y, 7, 3, q ? '#8a6a4a' : '#e8e2d2');
      R(x - 1, y, 2, 1, '#453025'); R(x + 1, y + 1, 4, 1, q ? '#604c3b' : '#b1b7ae');
      R(x + 5, y - 2, 3, 3, q ? '#285444' : '#e8e2d2'); R(x + 7, y - 2, 1, 1, '#352422'); R(x + 8, y - 1, 2, 1, '#e8b545');
    }
  });
  const people = [[170, () => ferryBoat(E, boat)]];
  if (cm.sits) people.push([168, () => { landSitter(R, 152, 162, 1, { tunic: '#6a5a3a', skin: '#c9966c', hair: '#5a4a3a', turn: !!me && me.x < 140 && nearTo(152, 172, 110) }); }]);
  else if (cm.bare) people.push([cm.y, () => E.P(cm.x, cm.y, 1, { staff: 1, tunic: '#6a5a3a', skin: '#c9966c', hair: '#5a4a3a', face: 'down', hand: [4, -21],
    on: (P, A) => { P(3, -23, 5, 4, '#4a3a26'); A(4, -22, 3, 1, '#846843'); } })]);
  else people.push([cm.y, () => { const d = cm.d || (nearTo(cm.x, cm.y, 130) && me.x < cm.x ? -1 : 1); E.P(cm.x, cm.y, d, { moving: !!cm.d, walk: T * 8, staff: 1, tunic: '#6a5a3a', skin: '#c9966c', hair: '#5a4a3a', on: (P, A) => { P(-3, -39, 6, 1, '#4a3a26'); P(-4, -38, 8, 2, '#4a3a26'); A(-3, -39, 5, 1, '#6a563c'); if (newsU < 7) P(4, -28 - (Math.sin(T * 4) > 0 ? 1 : 0), 6, 2, '#c9966c'); } }); }]);      // Charax, in his cap: and, asked for news, telling it with his hands
  if (f.open && !runs) [[312, 174, 1, 3], [322, 170, 1, 7]].forEach(([x, y, d, i]) => people.push([y, () => E.P(x, y, d, Object.assign({ item: 'sack' }, townsman(i)))]));      // people who wanted to cross, and will not, with the light going
  else if (runs && boat.x > 360) people.push([172, () => E.P(316, 172, 1, townsman(4))]);                                                                                  // somebody waiting for it to come back
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[190, 180], [210, 186], [228, 178]])]);
    else people.push([176, () => E.P(221, 176, -1, townsman(2))]);
  }
  people.push(...landParty(E, { from: 0, graze: true, mule: [44, 176], lanista: [120, 182],
    at: [[98, 180], [80, 187], [62, 181], [108, 189], [44, 186], [88, 173], [70, 172], [30, 182]], rest: null }));
  E.byDepth(people);
  landShown(E, FERRY.name, f);
} };

// =====================================================================================================
// THE DROWNED TEMPLE
// In Blackmere: what the marsh took, standing in black water. Two columns still carry a length of architrave, with a
// bell hung under it; two more are broken; and on the one dry step sits a very old, nearly blind priest with the
// bell-rope in his hand. It is seen from a bank of mud and planks. He rings at dusk until the story of the bell is
// settled, and what is settled is seen: the bell cut down into the water and the rope left hanging from nothing; or
// rung at noon; or rung at dusk still, with the school stood in a row to hear the names of the drowned. After dark
// there are lights over the water.
// =====================================================================================================
const DROWNED = { name: $t('lands.DROWNED.name.the_drowned_temple') };
const DROWNED_STAND = [[232, 174, 1], [216, 180, 1], [248, 181, 1], [292, 174, -1], [308, 180, -1], [276, 182, -1], [200, 174, 1], [324, 174, -1]];      // (where each man stands to hear it)
function drownedFacts() {
  const { t, end, sites } = landStory(DROWNED.name, 'ferry');
  return { t, end, open: !t.done, silent: end === 'silent', noon: end === 'noon', kept: end === 'kept', used: landUsed(DROWNED.name),
    ...landFolk(sites) };
}
LAND_SCENES[DROWNED.name] = { key: 'land_drowned', facts: drownedFacts,
  // the bank: mud, and planks laid on it
  walk: { top: 168, foot: 188, start: [120, 182],
    // (the office heard, or the names: in a row on the bank, until the bell has done)
    rest() { const sc = landOn(); return sc && sc.hearT !== undefined && (sc.hearEnd === undefined || sceneClock() < sc.hearEnd) ? DROWNED_STAND : null; } },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_old_man_on_the_step'), box: [248, 118, 280, 152], at: [238, 174], mark: [246, 118], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [470, 134, 560, 164] : [448, 136, 496, 182], at: f.errand.kind === 'errand_fight' ? [500, 174] : [436, 182], mark: f.errand.kind === 'errand_fight' ? [514, 128] : [470, 130], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'priest', name: $t('lands.spots.name.the_old_priest'), box: [248, 118, 280, 152], look: f.silent ? $t('lands.spots.look.he_pulls_at_a_rope_with_nothing') : f.kept ? $t('lands.spots.look.he_says_the_names_over_before_he') : f.noon ? $t('lands.spots.look.he_rings_at_noon_now_and_is') : $t('lands.spots.look.very_old_and_nearly_blind_he') });
    out.push({ id: 'bell', name: f.silent ? $t('lands.spots.name.where_the_bell_hung') : $t('lands.spots.name.the_bell'), box: [250, 84, 280, 106], look: f.silent ? $t('lands.spots.look.an_iron_yoke_and_a_rope_the') : $t('lands.spots.look.green_bronze_hung_from_the_last') });
    out.push({ id: 'columns', name: $t('lands.spots.name.the_columns'), box: [330, 96, 404, 150], look: $t('lands.spots.look.two_standing_two_broken_and_the') });
    out.push({ id: 'water', name: $t('lands.spots.name.the_black_water'), box: [60, 132, 200, 160], look: $t('lands.spots.look.still_and_deeper_than_it_looks') });
    out.push(landWayOut());
    return out;
  } };
// The clapper lags behind the shell. At the bottom of the pull
// the rope is taut. The iron yoke stays even when the bronze goes.
function drownedPeal(T, ringing, pulls, cut) {
  const beat = T * 5, swing = ringing ? Math.sin(beat) : 0;
  const down = clamp(cut / 1.2, 0, 1), sink = clamp((cut - 1.2) / 1.4, 0, 1);
  return {
    x: 263 + Math.round(16 * down), y: 86 + Math.round(53 * down * down + 18 * sink),
    lean: Math.round(5 * swing), tongue: ringing ? Math.round(4 * Math.sin(beat - 1.3)) : 0,
    grip: pulls ? Math.round(131 + 5 * Math.sin(beat)) : 131,
    sink, gone: cut >= 2.6
  };
}

// Each row of the casting sits a little further from the pin as
// it swings. Its raised bands are still bright under the verdigris.
function drownedBronze(R, b) {
  const edge = '#203d39', dark = '#315e50', green = '#54957b', light = '#94c49b';
  const { x, y, lean, tongue } = b;
  R(x - 2, y - 2, 5, 5, edge); R(x - 1, y - 1, 3, 4, green); R(x, y - 1, 1, 2, '#a7bc82');
  for (let i = 0; i < 12; i++) {
    const h = i < 2 ? 3 + i : i < 8 ? 5 : i < 10 ? 6 : 7;
    const left = x + Math.round(lean * i / 12) - h;
    R(left, y + i, 2 * h + 1, 1, edge); R(left + 1, y + i, 2 * h - 1, 1, dark);
    R(left + 1, y + i, h + 1, 1, green); R(left + 2, y + i, 2, 1, light);
    if (i === 2 || i === 9) { R(left + 1, y + i, 2 * h - 1, 1, '#ad9055'); R(left + 2, y + i, 3, 1, '#f2d583'); }
  }
  const rim = x + lean;
  R(rim - 9, y + 12, 19, 3, edge); R(rim - 8, y + 12, 17, 1, '#a3b076');
  R(rim - 7, y + 13, 14, 1, dark); R(rim - 5, y + 14, 11, 1, '#172d29');
  R(rim + tongue, y + 14, 1, 3, '#2d2928'); R(rim + tongue - 1, y + 16, 3, 2, '#353638');
  R(rim + tongue - 1, y + 16, 1, 1, '#b49a5f');
}

// The rope runs over the end of the yoke to the old man's hand.
// With nothing on the other end it hangs slack as he draws on it.
function drownedRope(R, b, silent) {
  const start = 273, end = 272;
  const bow = silent ? (136 - b.grip) * 0.45 : b.lean * 0.24;
  R(261, 74, 4, 10, '#303436'); R(262, 75, 1, 7, '#858275');
  R(253, 81, 23, 4, '#353638'); R(254, 82, 21, 1, '#7a7870');
  R(260, 80, 6, 6, '#373738'); R(262, 81, 2, 3, '#a89b78');
  R(271, 81, 4, 5, '#574434'); R(272, 82, 2, 3, '#be9e62');
  for (let y = 85; y <= b.grip; y++) {
    const u = (y - 85) / (b.grip - 85), x = Math.round(start + (end - start) * u + bow * Math.sin(u * Math.PI));
    R(x, y, 1, 1, y % 4 ? '#e4c586' : '#ae8751');
  }
  R(end, b.grip, 1, 6, '#c7a675'); R(end - 1, b.grip + 5, 3, 2, '#926633');
}

function drownedPriest(R, b, turn, reading, T) {
  const robe = '#d5cbb4', band = '#8b4332';
  landSitter(R, 262, 147, 1, {
    tunic: robe, skin: '#c9966c', hair: '#e8e2d2', seed: 5, turn, shut: reading,
    hand: [10, b.grip - 147],
    on: (P, A) => {
      P(-6, -17, 2, 14, robe); A(-5, -17, 1, 13, band); A(-5, -7, 1, 1, '#dbaf51');
      P(-5, -5, 9, 4, robe); A(-5, -3, 9, 1, band);
      if (reading && Math.sin(T * 7) > 0) A(turn ? -3 : 0, -21, 2, 1, '#8a5f49');
    }
  });
}

// The two ends of the pediment and the course of teeth below
// them. A sun in hammered bronze still catches the last light.
function drownedLintel(R, sun, snow, moss) {
  const shade = '#726d5e', stone = '#c7bca2', light = '#f0e4c6', top = snow ? '#eef3f9' : light;
  const block = (x, y, w, h) => {
    R(x, y, w, h, shade); R(x + 1, y, w - 1, h - 1, stone); R(x, y, w, 1, top);
    R(sun > 0 ? x + 1 : x + w - 2, y + 1, 1, h - 2, light);
  };
  for (const [x, y, w, h] of [[219, 52, 17, 6], [236, 48, 15, 10], [251, 53, 11, 5], [271, 54, 20, 4], [291, 51, 9, 7]]) block(x, y, w, h);
  for (let j = 0; j < 11; j++) {
    const x = 215 + 4 * j, y = 54 - j * 2;
    R(x, y, 5, 3, shade); R(x, y, 5, 1, top); R(x, y + 1, 4, 1, stone);
    if (j > 2 && j < 9) {
      R(x, y + 3, 4, j * 2 - 4, '#96876d'); R(x, y + 3, 4, 2, '#655e51');
      if (j === 8) R(x + 4, y + 3, 3, 6, shade);
    }
    if (j < 6) {
      const right = 301 - j * 4;
      R(right, y, 5, 3, shade); R(right, y, 5, 1, top);
      if (j > 1) R(right, y + 3, 4, j * 2, '#8c826b');
    }
  }
  R(215, 57, 93, 4, shade); R(216, 57, 91, 1, top); R(217, 58, 89, 1, stone);
  R(219, 61, 85, 11, '#9f9279'); R(220, 62, 83, 8, '#bbae91');
  for (let x = 221; x < 303; x += 5) {
    R(x, 60, 3, 3, shade); R(x, 60, 2, 2, light);
    if (x < 253 || x > 267) R(x, 65, 2, 4, x % 2 ? '#827969' : '#ded0ac');
  }
  R(218, 71, 87, 4, shade); R(217, 70, 89, 2, stone); R(218, 70, 86, 1, light);
  for (let q = -5; q <= 5; q++) {
    const r = 5 - Math.abs(q);
    R(262 - r, 66 + q, r * 2 + 1, 1, '#78613d');
    if (r > 0) R(263 - r, 66 + q, r * 2 - 1, 1, q < 0 ? '#e1b655' : '#b4863d');
  }
  R(261, 65, 3, 3, '#fae196');
  for (let i = 0; i < 9; i++) R(250 - (i % 4 < 2 ? 0 : 1) + Math.floor(i / 2), 56 + 2 * i, 1, 2, shade);
  for (const x of [226, 242, 278, 290]) {
    const y = x === 242 ? 47 : 56;
    R(x, y, 9, 2, moss); R(x + 2, y - 1, 4, 1, snow ? top : '#879257');
    for (let j = 0; j < 3; j++) R(x + j * 3, y + 2, 1, 2 + (x + j * 5) % 9, moss);
  }
}

// The drums are stained up to the old water line. The light
// changes sides at noon. A break runs across two of the shafts.
function drownedColumn(R, x, y, base, whole, sun, snow, moss) {
  const dark = '#726d60', stone = '#c7bda7', light = '#e9dcc0', wet = '#768479', top = snow ? '#eef3f9' : light;
  const side = (dx, Y, w, h, c) => R(sun > 0 ? x + dx : x - dx - w, Y, w, h, c);
  const foot = base - 7;
  R(x - 9, y, 18, foot - y, dark);
  side(-8, y, 14, foot - y, stone); side(4, y, 3, foot - y, '#a59c87');
  for (let dx = -8; dx < 8; dx += 4) {
    side(dx, y, 1, foot - y, dx < 4 ? light : stone);
    side(dx + 2, y, 1, foot - y, dx < 0 ? '#b2a88e' : '#928973');
  }
  for (let Y = foot - 14; Y > y + 3; Y -= 14) {
    R(x - 9, Y, 18, 1, 'rgba(68,56,40,.35)'); side(-8, Y + 1, 6, 1, light);
  }
  if (whole) {
    R(x - 12, y - 4, 24, 6, dark); R(x - 13, y - 5, 26, 3, stone);
    R(x - 13, y - 5, 26, 1, light); side(-11, y - 2, 19, 3, '#a6997b');
    R(x - 10, y + 2, 20, 2, dark); side(-10, y + 2, 16, 1, light);
    for (const dx of [-11, 6]) {
      R(x + dx, y - 2, 5, 4, light); R(x + dx + 1, y - 1, 3, 2, dark); R(x + dx + 2, y, 2, 1, stone);
    }
    side(-8, y + 4, 3, 5, moss); side(-7, y + 9, 1, 4, moss);
  } else {
    for (let i = 0; i < 6; i++) {
      const h = 1 + ((x + i * 3) % 5);
      R(x - 9 + i * 3, y - h, 3, h + 1, i % 2 ? stone : '#9b917a');
      R(x - 9 + i * 3, y - h, 3, 1, top);
    }
    for (let i = 0; i < 4; i++) R(x - 1 + i, y + i * 2, 1, 3, dark);
    R(x - 9, y, 5, 2, moss); R(x - 8, y + 2, 2, 5, moss);
  }
  R(x - 10, foot, 20, 3, dark); R(x - 10, foot, 20, 1, stone);
  R(x - 12, foot + 3, 24, 4, wet); R(x - 12, foot + 3, 24, 1, '#b1b39a');
  for (let j = 0; j < 5; j++) {
    const h = 2 + (x + j * 5) % 6;
    R(x + j * 4 - 9, base - h, 2, h, moss);
  }
}

// The four shafts stand in one pavement. The black water leaves
// just the priest's step clear, and a few stones to reach it by.
const DROWNED_COLUMNS = [[230, 80, 136, true], [292, 80, 136, true], [346, 100, 144, false], [388, 119, 139, false]];
function drownedStone(E) {
  const { R } = E, snow = E.snow > 0.3, moss = E.season === 3 ? '#646a51' : '#637840';
  const lintel = put => drownedLintel(put, sceneSun, snow, moss);
  if (sceneKeeps(E.ctx())) landKept(E, 'drowned|' + sceneSun + '|' + snow + '|' + moss, 32, 44, lintel);
  else lintel(R);
  for (const [x, y, base, whole] of DROWNED_COLUMNS) {
    E.stands(base, { open: true });
    drownedColumn(R, x, y, base, whole, sceneSun, snow, moss);
    E.stands();
  }
  const cap = snow ? '#eef3f9' : '#e8dec6';
  R(242, 147, 44, 6, '#797864'); R(242, 147, 44, 3, '#bdb9a3'); R(242, 147, 44, 1, cap);
  for (const dx of [0, 14, 30]) { R(242 + dx, 148, 1, 4, '#656654'); R(243 + dx, 152, 9, 1, moss); }
  for (const x of [248, 262, 276]) { R(x, 159, 8, 3, '#797b70'); R(x, 159, 8, 1, cap); }
  R(328, 149, 28, 9, '#817d6d'); R(329, 149, 26, 5, '#bab4a1'); R(330, 149, 26, 1, cap);
  for (const y of [151, 154]) R(330, y, 25, 1, '#968d7b');
  landBlob(R, 355, 153, 5, 5, '#746f61'); landBlob(R, 354, 152, 4, 4, '#b1ac96');
  R(350, 150, 5, 2, moss); R(351, 152, 2, 2, moss); R(412, 152, 12, 3, '#939783');
}

// On a still day the pavement shows through. The bright side of
// each shaft continues below the surface, broken up by the wind.
// The reflection of the bell is the casting itself, upside down.
function drownedPool(E, b, cut, frozen) {
  const { R, T, wx } = E, ctx = E.ctx(), water = frozen ? '#809ba6' : '#234640', seam = frozen ? '#c8d8de' : '#65918a';
  const wave = (x, y) => frozen ? 0 : Math.round(Math.sin(T * 1.6 + y * 0.84 + x * 0.04) * (1.1 + (wx.gust || 0) * 1.6));
  R(0, 122, 590, 46, water); landMere(E, 122, 168, frozen);
  for (let i = 0; i < 68; i++) {
    const u = frozen ? 0.5 : (T * 0.04 + i * 0.17) % 1, y = 126 + Math.round(wildHash(i, 8, 40) * 36);
    ctx.globalAlpha = 0.44 * Math.sin(u * Math.PI);
    R((i * 97 + 13) % 574, y, 4 + i % 5 * 3, 1, seam);
  }
  ctx.globalAlpha = frozen ? 0.18 : 0.38;
  for (let i = 0; i < 3; i++) {
    const x = 214 - 5 * i, y = 140 + 7 * i;
    R(x, y, 194 + i * 10, 6, '#728476'); R(x, y, 194 + i * 10, 1, '#a1ab8e');
    for (let k = 0; k < 8; k++) R(x + k * 26 + i * 3, y + 1, 1, 5, '#374f48');
  }
  for (const [x, , base] of DROWNED_COLUMNS) {
    for (let j = 0; j < 164 - base; j++) {
      const y = base + j, dx = x + wave(x, y);
      ctx.globalAlpha = (frozen ? 0.19 : 0.52) * (1 - j / (164 - base));
      R(dx - 9, y, 18, 1, j % 5 === 1 ? '#365554' : '#c2c3a5');
      R(dx + (sceneSun > 0 ? -8 : 5), y, 3, 1, '#ede0b1');
      R(dx - 1, y, 2, 1, '#627c70');
    }
    ctx.globalAlpha = frozen ? 0.42 : 0.76;
    R(x - 14, base, 29, 1, seam); R(x - 8, base + 2, 11, 1, '#acc4ad');
  }
  if (b.y < 131) {
    ctx.globalAlpha = (frozen ? 0.25 : 0.66) * (cut ? (131 - b.y) / 45 : 1);
    drownedBronze((x, y, w, h, c) => {
      const row = 161 - Math.round((y + h - 86) * 0.52);
      R(x + wave(263, row), row, w, Math.ceil(h * 0.52), c);
    }, b);
  }
  ctx.globalAlpha = 1;
  if (frozen) {
    for (const x of [54, 158, 321, 496]) for (let i = 0; i < 7; i++) R(x + i * 3, 142 + i, 3, 1, '#bacdd4');
  } else {
    landRainRings(E, 26, 5310, 4, 126, 582, 36);
    E.water(0, 123, 590, 41, { k: 0.6, far: true });
  }
}

// When the bell falls, the lip breaks the water first. The bronze
// fades under it, leaving the last bubbles between the stones.
function drownedFall(E, b, age) {
  const R = E.R, c = E.ctx(), water = 153;
  if (!b.gone) drownedBronze((x, y, w, h, col) => {
    if (y < water) R(x, y, w, Math.min(h, water - y), col);
    if (y + h > water) {
      c.globalAlpha = 0.84 * (1 - b.sink);
      R(x + Math.round(Math.sin(E.T * 6 + y)), Math.max(y, water), w, Math.min(h, y + h - water), col);
      c.globalAlpha = 1;
    }
  }, b);
  const u = (age - 1.16) / 2.25;
  if (u < 0 || u >= 1) return;
  for (let j = 0; j < 3; j++) {
    const t = u - j * 0.13;
    if (t < 0) continue;
    const r = 6 + Math.round(t * 38), h = 1 + Math.round(t * 5);
    c.globalAlpha = 0.84 * (1 - u);
    R(b.x - r + 4, 155 - h, r * 2 - 8, 1, '#b5cfc1'); R(b.x - r + 4, 155 + h, r * 2 - 8, 1, '#edf4dc');
    for (const d of [-1, 1]) R(b.x + d * r - 2, 155, 5, 1, '#dcefe5');
  }
  if (u < 0.32) {
    const v = u / 0.32;
    for (let j = 0; j < 10; j++) {
      const x = b.x + (j % 2 ? 1 : -1) * (4 + Math.round((8 + j) * v));
      const y = 153 - Math.round((8 + j % 4 * 3) * 4 * v * (1 - v));
      R(x, y, 1 + j % 2, 3 - j % 3, '#edf4e4');
    }
  }
  for (let j = 0; j < 5; j++) {
    const x = b.x + j * 4 - 7, y = 159 - Math.floor((u * 2 + j * 0.31) % 1 * 6);
    R(x, y, 2, 1, '#cde8dd');
  }
  c.globalAlpha = 1;
}

// Pale snags stand out of the mist, their feet doubled in the water.
function drownedSnags(E, frozen) {
  const { R, T } = E, bark = '#403c30', lit = '#716050';
  for (const [x, y, h, d] of [[84, 150, 50, -1], [522, 146, 59, 1], [450, 130, 26, 1]]) {
    const top = y - h;
    E.stands(y, { open: true });
    R(x - 2, top, 5, h, bark); R(x - 1, top, 1, h - 3, lit); R(x - 4, y - 5, 9, 5, bark);
    landLimb(R, x, top + 12, x + d * 11, top - 5, 3, 1, bark);
    landLimb(R, x, top + 21, x - d * 16, top + 8, 3, 1, bark);
    landLimb(R, x - d * 11, top + 12, x - d * 10, top + 2, 2, 1, bark);
    landLimb(R, x - d * 13, top + 10, x - d * 22, top + 9, 2, 1, bark);
    if (h > 30) {
      landLimb(R, x, top + 32, x + d * 15, top + 23, 3, 1, bark);
      landLimb(R, x + d * 15, top + 23, x + d * 19, top + 11, 2, 1, bark);
      R(x + d * 8, top - 7, 1, 7, bark);
    }
    E.stands();
    for (let j = 0; j < 12; j++) R(x - 2 + (frozen ? 0 : Math.round(Math.sin(T * 1.4 + j))), y + j, 5, 1, 'rgba(20,30,26,.42)');
  }
}

// The cold lights of the mere come and go slowly. Each has a
// short trail in the water below it, broken where the ripples pass.
function drownedLights(E, frozen) {
  const { R, T } = E, ctx = E.ctx(), was = ctx.globalAlpha;
  for (let q = 0; q < 4; q++) {
    const x = Math.round(132 + q * 111 + Math.sin(T * 0.4 + q * 2) * 21), y = Math.round(131 + Math.cos(T * 0.3 + q) * 7);
    const k = clamp(0.6 + Math.sin(T * 1.7 + q * 2.4) * 0.59, 0, 1);
    ctx.globalAlpha = was * k;
    landBlob(R, x, y, 11, 10, 'rgba(78,232,205,.09)'); landBlob(R, x, y, 6, 6, 'rgba(94,245,202,.17)');
    R(x - 1, y - 1, 3, 3, '#d8fff0'); R(x - 2, y, 5, 1, '#b8f0d8'); R(x, y - 3, 1, 7, '#b8f0d8');
    E.glow(x, y, 12 * k);
    for (let i = 0; i < 5; i++) {
      const shift = frozen ? 0 : Math.round(Math.sin(T * 2 + i) * 2);
      ctx.globalAlpha = was * k * (5 - i) / 9;
      R(x - 2 + shift, y + 12 + 2 * i, 5 - i, 1, '#b8f0d8');
    }
  }
  ctx.globalAlpha = was;
}

PLACE_SCENES.land_drowned = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = drownedFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const frozen = SE === 3, waterH = frozen ? '#c8d8de' : '#587a78', mud = '#5a6444', mudD = '#48523a', mudL = '#6c7650', reed = SE >= 2 ? '#8a7a4a' : '#5f8a3a';
  const { scn, me, nearTo } = landHere(DROWNED.name);
  // what the place remembers while it is looked at: the bell just cut down (cutT), or just promised to another hour (ringT), a coin just thrown (coinT), an office or the names just begun (hearT)
  if (scn) { if (scn.openWas === true && f.silent) scn.cutT = T; if (scn.openWas === true && (f.noon || f.kept)) { scn.ringT = T; if (f.kept) { scn.hearT = T; scn.hearEnd = undefined; } }
    if (scn.usedWas === false && f.used) { if (f.noon || f.kept) { scn.hearT = T; scn.hearEnd = undefined; } else if (!f.silent) scn.coinT = T; }
    if (scn.hearT !== undefined && scn.hearEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.hearT > 9) scn.hearEnd = T + 9; } }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const cutU = scn && scn.cutT !== undefined ? T - scn.cutT : 99, coinU = scn && scn.coinT !== undefined ? T - scn.coinT : 99, hearing = !!scn && scn.hearT !== undefined && (scn.hearEnd === undefined || T < scn.hearEnd);
  const dusk = night > 0.1 && night < 0.75, high = !!sky.sun && Math.abs(sky.sun[0] - 295) < 60, bell = !f.silent, hour = f.noon ? high : dusk;
  const ringing = bell && (hour || hearing || (scn && scn.ringT !== undefined && T - scn.ringT < 5)), pulls = ringing || (f.silent && dusk), b = drownedPeal(T, ringing, pulls, f.silent ? cutU : 0);
  // ---- the marsh: black water to the trees, and mist on it ----
  landCarr(E, 3101);
  drownedPool(E, b, f.silent, frozen);
  drownedSnags(E, frozen);
  for (let y = 0; y < 3; y++) { const ma = 0.16 + (0.05 * Math.sin(T * 0.3 + y)); ctx.globalAlpha = ma * (1 - 0.7 * gust); R(0, 116 + y * 5, 590, 6, '#c8d4cc'); if (gust > 0.05) { const run = sceneRun('gust', T, gust) * 34; ctx.globalAlpha = ma * 0.6 * gust; for (let k = 0; k < 5; k++) R(Math.round((k * 131 + y * 47 + run * (1 + y * 0.2)) % 680) - 80, 116 + y * 5 + (k % 2), 50 + (k % 3) * 18, 4, '#c8d4cc'); } } ctx.globalAlpha = 1;                                                    // mist
  landMist(E, 130, 28);
  // ---- the temple ----
  drownedStone(E);
  drownedRope(R, b, f.silent);
  if (bell) drownedBronze(R, b);
  else if (cutU < 3.5) drownedFall(E, b, cutU);
  // the reeds, the lily leaves and what sits on them, and a white bird wading
  for (let i = 0; i < 70; i++) { const u = wildHash(i, 4, 3102), x = Math.round(u * 588), y = i % 3 ? 166 + (i % 4) : 138 + (i * 7) % 22, lean = Math.round(Math.sin(T * 1.2 + i) * (0.6 + gust * 2)); if (i % 3 !== 0 || (x > 420 || x < 190)) { R(x, y - 7, 1, 8, reed); R(x + 2 + lean, y - 10, 1, 11, shade(reed, 1.15)); if (i % 4 === 0) R(x + 2 + lean, y - 12, 1, 3, '#5a4326'); } }
  if (!frozen) [[150, 160], [432, 158], [176, 152], [486, 163]].forEach(([px, py], i) => { landBlob(R, px, py, 6, 2, '#4a7a4a'); R(px - 1, py - 1, 3, 1, '#6a9a5a'); if (i < 2 && SE !== 3 && night < 0.7) landFaint(E, landBy(night, 0.7), () => { const ga = ctx.globalAlpha; { const gone = nearTo(px, 176, 38); if (!gone) { R(px - 2, py - 3, 4, 2, '#7ab04a'); R(px - 2, py - 4, 1, 1, '#1c1310'); R(px + 1, py - 4, 1, 1, '#1c1310'); } else { const u = (T * 0.6 + i) % 1; ctx.globalAlpha = ga * (0.6 * (1 - u)); R(px - 4 - u * 8, py + 3, 8 + u * 16, 1, '#c8d4cc'); ctx.globalAlpha = ga; } } }); });      // frogs: in, when a boot comes near
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => { { const dip = (Math.sin(T * 0.6) > 0.8) ? 3 : 0, ex = 476, ey = 152; R(ex, ey - 9, 1, 9, '#d8d8d0'); R(ex + 3, ey - 9, 1, 9, '#d8d8d0'); R(ex - 2, ey - 14, 8, 5, '#f4f4f0'); R(ex + 5, ey - 20 + dip, 2, 7, '#f4f4f0'); R(ex + 6, ey - 21 + dip, 3, 2, '#f4f4f0'); R(ex + 9, ey - 20 + dip, 3, 1, '#e3b04a'); R(ex - 4, ey, 12, 1, waterH); } });
  if (night > 0.5) landFaint(E, landAfter(night, 0.5), () => drownedLights(E, frozen));
  if (coinU < 2.6) { if (coinU < 0.8) { const u = coinU / 0.8, sx = me ? me.x : 260, cx = sx + (300 - sx) * u, cy = 150 - Math.sin(u * Math.PI) * 26 + u * 8; R(Math.round(cx), Math.round(cy), 2, 2, '#e8c040'); } else { const u = (coinU - 0.8) / 1.8; ctx.globalAlpha = 0.8 * (1 - u); R(300 - 4 - u * 16, 158, 8 + u * 32, 1, '#e8f0ec'); R(300 - 2 - u * 8, 160, 4 + u * 16, 1, '#c8d4cc'); ctx.globalAlpha = 1; } }      // a coin, for whatever god it was
  // ---- the bank ----
  R(0, 164, 590, 26, mud); landFringe(E, 164, mudD, 4, true); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 168 + Math.round(wildHash(i, 8, 21) * 20), 3 + (i % 3) * 2, 1, i % 3 ? mudD : mudL);
  E.bare(() => { for (let q = 0; q < 11; q++) { const px = 70 + q * 44, py = 176 + (q % 2) * 3; R(px, py, 34, 4, '#7a6a4a'); R(px, py, 34, 1, '#94845c'); R(px + 16, py, 1, 4, '#5a4e36'); R(px - 1, py + 4, 36, 1, 'rgba(0,0,0,.25)'); } });      // planks, laid by whoever still comes
  landFoot(E, 164);
  E.wetOn(164);
  landSnow(E, 166, 24);
  // ---- whoever is here ----
  const people = [];
  people.push([148, () => drownedPriest(R, b, nearTo(262, 176, 110) && me.x < 250, hearing && f.kept, T)]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([160, () => { const up = (Math.sin(T * 0.5) > 0.3) ? 2 : 0; landBlob(R, 514, 152 - up, 30, 4 + up, '#1e2e2a'); R(492, 149 - up, 3, 2, '#c8f060'); R(500, 148 - up, 3, 2, '#c8f060'); for (let q = 0; q < 5; q++) R(520 + q * 7, 148 - up - (q % 2), 3, 2, '#2a3e38'); { const u = (T * 0.3) % 1; ctx.globalAlpha = 0.5 * (1 - u); R(480 - u * 20, 157, 70 + u * 40, 1, '#c8d4cc'); ctx.globalAlpha = 1; } }]);      // what lives in the marsh, and used to be fed: its back, and its eyes
    else people.push([178, () => { E.P(462, 178, -1, Object.assign({ item: 'staff' }, townsman(1))); E.P(478, 176, -1, townsman(5)); E.P(488, 180, -1, Object.assign({ item: 'basket' }, townsman(3))); }]);                    // pilgrims, or whoever was to be brought here
  }
  people.push(...landParty(E, { from: 0, mule: [44, 180], lanista: [120, 182],
    pose: (x, y, d, look) => E.P(x, y, d, Object.assign({ face: 'down' }, look)),      // (stood to hear it, their heads down)
    at: [[98, 180], [80, 187], [62, 181], [108, 189], [44, 188], [88, 174], [70, 172], [30, 184]], rest: null }));
  E.byDepth(people);
  landShown(E, DROWNED.name, f);
} };

// =====================================================================================================
// A VILLA IN ITS GARDEN
// In the Home Fields: a long low house under a red roof, a porch of two columns at its door, a kitchen built on at
// one end and a garden of roses and cypresses at the other, with a basin in it. The lady, Domitia, is in her garden.
// Gladiators are not had indoors: they are fed at a trestle in the kitchen yard, and it is carried out to them. What
// became of her cook is seen at the kitchen door: Syrus back at his pots and not speaking; or a new cook, and jars
// of his sauce bought in; or one jar, and nothing said.
// =====================================================================================================
const VILLA = { name: $t('lands.VILLA.name.a_villa_in_its_garden') };
const VILLA_SEATS = [[70, 168, 1], [90, 168, 1], [110, 168, 1], [128, 168, -1], [66, 185, 1], [86, 186, 1], [106, 185, 1], [126, 186, -1]];      // (where at the trestle each man sits)
function villaFacts() {
  const { t, end, sites } = landStory(VILLA.name, 'cook');
  return { t, end, open: !t.done, sent: !t.done && t.step >= 1, free: end === 'free', taken: end === 'taken', jar: end === 'jar', used: landUsed(VILLA.name),
    ...landFolk(sites) };
}
// The woman of a place, as the men are painted but for her gown and her hair.
function landLady(E, x, y, d, o) {
  E.P(x, y, d, { staff: 1, tunic: o.tunic, skin: o.skin || '#d9b08c', hair: o.hair, long: true, up: true, hem: o.hem || shade(o.tunic, 0.7), apron: o.apron, item: o.item, hand: o.hand, far: o.far, turn: !!o.turn, moving: !!o.moving, walk: o.walk || 0,      // (her gown and her hair put up are the painter's; her shawl is round her shoulders and down her back; o.on: what else the scene has on her)
    on: (o.shawl || o.on) && ((P, A) => { if (o.shawl) { P(-4, -28, 8, 2, o.shawl); P(-5, -27, 3, 11, o.shawl); A(-5, -26, 1, 10, shade(o.shawl, 0.8)); A(-4, -27, 8, 1, shade(o.shawl, 0.8)); } if (o.on) o.on(P, A); }) });
}
LAND_SCENES[VILLA.name] = { key: 'land_villa', facts: villaFacts,
  // the gravel before the house, and the kitchen yard
  walk: { top: 153, foot: 188, start: [176, 181],
    rest: f => (f.used ? VILLA_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_lady_in_her_garden'), box: [452, 122, 476, 162], at: [450, 168], mark: [464, 114], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [506, 134, 580, 186] : [536, 138, 560, 182], at: f.errand.kind === 'errand_fight' ? [494, 182] : [524, 182], mark: f.errand.kind === 'errand_fight' ? [528, 130] : [548, 132], go: () => landMeet(f.errand) });
    if (!f.tale && yardSky(sceneClock()).night < 0.55) out.push({ id: 'lady', name: $t('lands.spots.name.domitia_the_lady_of_the_villa'), box: [452, 122, 476, 162], look: f.taken ? $t('lands.spots.look.she_has_her_cook_back_and_a') : f.free ? $t('lands.spots.look.she_signed_the_paper_she_speaks') : f.jar ? $t('lands.spots.look.she_looks_at_you_a_moment_longer') : f.sent ? $t('lands.spots.look.she_is_counting_the_days_to_the') : $t('lands.spots.look.she_is_cutting_roses_with_gloves') });
    out.push({ id: 'kitchen', name: $t('lands.spots.name.the_kitchen_door'), box: [100, 118, 142, 162], look: f.taken ? $t('lands.spots.look.syrus_is_at_his_pots_he_salts') : f.free ? $t('lands.spots.look.a_new_cook_and_a_row_of_sealed') : f.jar ? $t('lands.spots.look.one_jar_of_fish_sauce_on_the') : f.open ? $t('lands.spots.look.thirty_years_of_one_mans_cooking') : $t('lands.spots.look.smoke_steam_and_somebody') });
    out.push({ id: 'house', name: $t('lands.spots.name.the_house'), box: [238, 84, 314, 126], look: $t('lands.spots.look.a_porch_of_two_columns_and_green') });
    out.push({ id: 'roses', name: $t('lands.spots.name.the_roses'), box: [488, 140, 580, 162], look: $t('lands.spots.look.red_white_and_a_pink_she_had') });
    out.push({ id: 'basin', name: $t('lands.spots.name.the_basin'), box: [396, 136, 440, 162], look: $t('lands.spots.look.marble_with_a_jet_of_water_no') });
    out.push(landWayOut());
    return out;
  } };
// The walk between the beds runs to the kitchen yard. The broad way of the porch crosses it.
function villaPaths(R, grass) {
  const gravel = '#ddbe8a', light = '#f5dba7', dark = '#bc996b';
  R(0, 158, 590, 32, grass); R(0, 158, 151, 32, gravel); R(151, 165, 439, 16, gravel);
  for (const y of [163, 181]) for (let x = 148; x < 590; x += 10) {
    R(x, y, 10, 2, '#977a58'); R(x, y, 9, 1, '#edd09c');
    if (x % 30 === 8) R(x + 3, y === 163 ? 162 : 183, 2, 1, '#849540');
  }
  for (let i = 0; i < 240; i++) {
    const x = (i * 97 + 13) % 588, y = 165 + Math.round(wildHash(i, 8, 23) * (x < 151 ? 23 : 14));
    R(x, y, i % 3 ? 2 : 1, 1, i % 2 ? light : dark);
  }
  for (let i = 0; i < 140; i++) {
    const x = 154 + (i * 47) % 433, y = (i % 2 ? 158 : 184) + Math.round(4 * wildHash(i, 4, 230));
    R(x, y, 3, 1, i % 3 ? '#657836' : '#aeb859');
  }
  for (let q = 0; q < 8; q++) {
    const w = 34 + q * 4, y = 158 + q * 4;
    R(276 - w, y, w * 2, 4, '#ac8461'); R(279 - w, y, w * 2 - 6, 4, '#d6ad7d');
    for (let x = 280 - w; x < 272 + w; x += 12) R(x, y, Math.min(11, 273 + w - x), 3, (x + q) % 5 ? '#eac997' : '#f3d7ad');
    for (const x of [277 - w, 272 + w]) R(x, y, 3, 3, '#fbe2b3');
  }
  for (let i = 0; i < 8; i++) {
    for (const y of [168 + i, 182 - i]) {
      for (const [j, colour] of ['#ae6041', '#ffe5b6', '#506957', '#ffdfa3', '#b05d38', '#ffdfad'].entries()) {
        if (i >= j) { const w = (i - j) * 3; R(275 - w, y, w * 2 + 2, 1, colour); }
      }
    }
  }
  R(0, 158, 590, 3, 'rgba(67,45,25,.19)'); R(54, 174, 86, 6, 'rgba(75,45,26,.19)');
}
// The head of a cypress gives to the wind. A few sprays on its sunny side catch the light.
function villaCypress(R, x, h, T, gust, snow) {
  const bend = Math.sin(T * 1.3 + x) * gust * 4, sun = sceneSun;
  R(x - 2, 133, 5, 18, '#523d29');
  for (let i = 0; i < h; i += 2) {
    const u = i / h, a = x + Math.round(bend * u * u), y = 141 - i;
    const w = Math.max(1, Math.round((1 - u * u) * (i < 10 ? 4 + i * 0.7 : 11) + wildHash(i, x, 795) * 2 - 1));
    R(a - w, y, 2 * w, 2, '#163f34');
    const breadth = Math.round(w * (1.2 + 0.5 * wildHash(x, i, 988)));
    R(sun > 0 ? a - w : a + w - breadth, y, breadth, 2, '#28573b');
    const branch = a - sun * Math.floor(w * (0.21 + wildHash(x, i, 894) * 0.75));
    R(branch - 1, y, 2, 5, i % 6 ? '#3d6a3b' : '#618a46');
    R(branch - sun * 2, y + 2, 2, 2, '#48783f');
    if (snow && i % 10 === 0) R(branch - 1, y, 3, 1, '#dbe5dc');
  }
}
function villaWall(R, x, w, y, snow) {
  R(x, y, w, 158 - y, '#d0ad80'); R(x, y, w, 3, '#82462d'); R(x, y, w, 1, snow ? '#fbf7f2' : '#ee8c4c'); R(x, 156, w, 2, '#97765c');
  for (let i = x; i < x + w; i += 8) {
    R(i, y + 1, 1, 2, '#6b3928'); R(i, y + 3, 1, 153 - y, '#bb956d');
    if ((i - x) % 40 === 0) { R(i, y - 2, 6, 160 - y, '#e8c691'); R(i, y - 3, 7, 2, '#a85132'); }
  }
}
// A pair of fish turn under the falling water. In winter the jet is still and ice covers the bowl.
function villaBasin(E) {
  const { R, T } = E, ice = E.season === 3, ivory = '#fff9e4', stone = '#dcd5bf';
  E.stands(161);
  R(398, 154, 40, 7, '#908a7c'); R(399, 154, 38, 6, stone); R(398, 154, 40, 1, ivory);
  R(401, 155, 34, 3, ice ? '#bfddea' : '#368695'); R(401, 155, 34, 1, ice ? ivory : '#6fb4bb');
  if (!ice) {
    for (const d of [-1, 1]) {
      const a = T * 0.9 + d, x = 417 + d * 10 + Math.round(4 * Math.sin(a)), y = 156 + Math.round(0.5 + 0.5 * Math.sin(3 * a));
      R(x, y, 3, 1, d === 1 ? '#ffbf55' : '#ff7940'); R(x + (Math.cos(a) < 0 ? 3 : -1), y - 1, 1, 1, '#ffe197');
    }
    E.water(401, 155, 34, 3, { k: 0.5 });
  }
  R(398, 158, 40, 1, ivory); R(414, 154, 8, 2, stone); R(416, 146, 4, 8, '#aaa699'); R(416, 146, 2, 8, ivory);
  R(413, 147, 10, 2, stone); R(412, 146, 12, 1, ivory); R(417, 144, 2, 2, '#c09548');
  if (ice) return;
  R(417, 138 + Math.round(Math.sin(8 * T)), 2, 6, '#c0e8ec');
  for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
    const u = (T * 1.3 + i / 3 + d * 0.05 + 1) % 1;
    R(417 + d * Math.round(10 * u), 139 - Math.round(8 * u - 24 * u * u), 1, 2, '#f2ffff');
    R(417 + d * (6 + Math.round(u * 6)), 156, 3, 1, 'rgba(231,255,255,.62)');
  }
}
function villaRoses(E, b) {
  const { R, T } = E, x = 498 + b * 24, bare = E.season === 3, sway = Math.round(Math.sin(2 * T + x) * (E.wx.gust || 0) * 2);
  E.stands(162);
  R(x - 9, 159, 18, 3, '#6f4931'); R(x - 8, 160, 16, 1, '#a2653b');
  if (!bare) landBlob(R, x, 155, 8, 5, '#2b5730');
  for (let j = -2; j <= 2; j++) {
    const a = x + j * 3, y = (bare ? 146 : 139) + Math.abs(j) * 2 + (b + j + 2) % 3;
    R(a, y, 1, 160 - y, '#524827'); R(a + 1, y + 4, 2, 1, '#735433');
    if (bare) { if (E.snow > 0.3) R(a, y, 2, 1, '#f9fcff'); continue; }
    landBlob(R, a, y + 6, 4, 6, '#275132');
    for (let i = 0; i < 8; i++) R(a + (i * 3 + b) % 7 - 4, y + 2 + i, 3, 2, ['#62873b', '#39713a', '#82a647'][(i + b) % 3]);
    const p = a + sway, [dark, mid, hi] = [['#931c32', '#dc3541', '#ff9063'], ['#dbb88d', '#fff0d7', '#fffdf4'], ['#b43c65', '#ed7691', '#ffc5bc']][(b + Math.abs(j)) % 3];
    R(p - 2, y - 1, 5, 4, dark); R(p - 1, y - 2, 3, 4, mid); R(p - 2, y, 2, 1, hi); R(p, y - 1, 1, 2, dark); R(p + 1, y - 1, 2, 1, hi);
  }
}
// The train trails along the coping when the bird raises his head.
function villaPeacock(R, T) {
  const up = Math.sin(T * 0.5) > 0.6, x = up ? 560 : 563, y = up ? 118 : 121;
  for (let i = 0; i < 3; i++) {
    const a = 539 + i * 3;
    R(a, 131 + i * 2, 17 - i * 3, 2, i % 2 ? '#2e926c' : '#186556');
    for (let k = 0; k < 3; k++) { R(a + k * 4, 131 + i * 2, 3, 2, '#cb9841'); R(a + k * 4 + 1, 131 + i * 2, 1, 2, '#154676'); }
  }
  R(555, 134, 1, 5, '#7f572b'); R(559, 134, 1, 5, '#7f572b'); landBlob(R, 556, 132, 6, 4, '#18478a'); landBlob(R, 554, 131, 4, 2, '#298567');
  R(559, y + 2, 3, 131 - y, '#205eb3'); R(561, y + 3, 1, 129 - y, '#57b8c8'); R(559, y + 1, x - 555, 3, '#164990');
  R(x, y, 5, 3, '#2064ad'); R(x + 2, y + 1, 2, 1, '#e6ebd8'); R(x + 4, y + 2, 3, 1, '#e9b54b');
  R(x, y - 2, 1, 2, '#234e6a'); R(x - 1, y - 3, 3, 1, '#35879b');
}
// The two pitches have courses of pan tiles, with a round cover over each join. The kitchen sits
// lower than the house. The porch comes forward of both, with a gilt sun under its own ridge.
function villaRoofs(R, sun, snow) {
  const pitch = (x, y, w, rows) => {
    const inset = rows * 5;
    for (let i = 0; i < rows; i++) {
      const l = x + inset - 5 * (i + 1), r = x + w - (l - x), top = y + 4 * i;
      R(l, top, r - l, 4, '#863728');
      for (let k = l + 1; k < r - 5; k += 6) {
        const v = wildHash(k, i, 5308);
        R(k, top, 5, 3, v < 0.19 ? '#b85030' : v > 0.85 ? '#d66a40' : '#c35b36');
        R(k + (sun > 0 ? 0 : 4), top, 1, 3, '#e78951'); R(k + 1, top + 2, 3, 1, '#a34129');
        if (snow && (i === 0 || v < 0.22)) R(k - 1, top, 6, 2, '#d7e1e4');
      }
      for (const d of [-1, 1]) for (let j = 0; j < 4; j++) {
        const a = d < 0 ? l + 3 - j : r - 4 + j;
        R(a, top + j, 1, 1, '#632b23'); R(a + (d < 0 ? 1 : -3), top + j, 3, 1, snow ? '#f4f5ef' : d * sun < 0 ? '#f29b5f' : '#ad4728');
      }
    }
    R(x + inset - 3, y - 3, w - 2 * inset + 6, 3, '#9a4128'); R(x + inset - 3, y - 3, w - 2 * inset + 6, snow ? 3 : 1, snow ? '#f4f5ef' : '#ffae72');
    for (let i = x + inset; i < x + w - inset; i += 8) R(i, y - 2, 1, 2, snow ? '#d7e1e4' : '#652c21');
    const b = y + rows * 4;
    R(x, b, w, 4, '#582f25'); R(x, b, w, 1, snow ? '#f4f5ef' : '#eb8952');
    for (let i = x + 2; i < x + w - 2; i += 6) { R(i, b, 3, 2, '#af482a'); R(i, b, 2, 1, '#f8aa6f'); }
  };
  for (const [x, y] of [[366, 54], [103, 68]]) {
    R(x, y, 10, 30, '#a46645'); R(x + (sun > 0 ? 0 : 4), y, 6, 30, '#e4b780'); R(x, y + 3, 10, 2, '#905539');
    R(x - 2, y, 14, 3, '#713624'); R(x - 2, y, 14, 1, snow ? '#fffaf3' : '#e77b4a');
  }
  pitch(152, 64, 256, 8); pitch(88, 92, 76, 4);
  for (let i = 0; i < 25; i++) {
    const hw = 2 + i * 2, y = 61 + i;
    R(276 - hw, y, hw * 2, 1, '#783629');
    if (hw > 6) R(282 - hw, y, hw * 2 - 12, 1, '#954733');
    if (hw > 10) R(286 - hw, y, hw * 2 - 20, 1, '#642e28');
    for (const d of [-1, 1]) {
      const edge = d < 0 ? 276 - hw : 274 + hw;
      R(edge, y, 2, 1, snow ? '#f8faff' : '#fcad70');
      if (hw > 4) R(edge - 3 * d - 1, y, 4, 1, d * sun < 0 ? '#fff5d5' : '#e9cf9e');
    }
  }
  for (const d of [-1, 1]) for (let i = 0; i < 7; i++) {
    const x = 276 + (10 + i * 3) * d, y = 81 - Math.round(2 * Math.sin(i * 0.7));
    R(x, y, 3, 1, '#d99642'); R(x + d, y - 2, 2, 2, '#f9cc72');
  }
  for (let a = 0; a < 12; a++) R(275 + Math.round(7 * Math.cos(a * Math.PI / 6)), 76 + Math.round(6 * Math.sin(a * Math.PI / 6)), 2, 2, '#e29a45');
  R(272, 74, 8, 6, '#db873a'); R(273, 73, 6, 6, '#ffdf83'); R(273, 74, 3, 2, '#fff3ba');
  R(227, 86, 98, 3, '#b29370'); R(226, 85, 100, 2, '#fff2d4'); R(231, 89, 90, 8, '#d3b98f');
  for (let x = 232; x < 320; x += 4) R(x, 89, 2, 3, '#fff0ce');
  R(229, 93, 94, 2, '#ffefc8'); R(231, 97, 90, 3, '#724333');
}
// Each leaf of the door has three sunk panels and a ring to pull it to.
function villaFront(E, lit, snow) {
  const { R } = E, sun = sceneSun, ivory = '#fff2d4', plaster = '#edd4a7', ochre = '#c9a276', brick = '#a95036';
  E.stands(158, { deep: 5 });
  R(160, 100, 240, 58, plaster); R(160, 100, 240, 7, ochre); R(160, 100, 240, 3, '#946447');
  R(160, 141, 240, 12, brick); R(160, 139, 240, 1, '#c57240'); R(160, 143, 240, 1, '#ea9f62'); R(160, 153, 240, 5, '#a88366');
  for (let x = 160; x < 400; x += 20) { R(x, 145, 1, 7, '#793f2d'); R(x + 9, 147, 3, 3, '#d88653'); R(x, 154, 17, 1, '#dabc95'); }
  for (const x of [161, 392]) { R(x, 101, 7, 53, ochre); R(x, 103, 4, 49, ivory); R(x - 1, 151, 9, 4, plaster); }
  for (const x of [184, 218, 334, 368]) {
    R(x - 9, 112, 18, 23, ochre); R(x - 7, 113, 14, 20, '#472d24'); R(x - 6, 115, 12, 17, lit ? '#ed893d' : '#24272a');
    for (const a of [-5, 1]) for (const b of [116, 124]) {
      R(x + a, b, 4, 7, lit ? '#ffce72' : '#3e4947'); R(x + a, b, 1, 7, lit ? '#fff2ab' : '#69695c');
    }
    for (const a of [x - 14, x + 7]) {
      R(a, 113, 7, 20, '#193e37'); R(a + 1, 113, 5, 19, '#34745b');
      for (let i = 115; i <= 131; i += 3) R(a + 1, i, 5, 1, '#66a06b');
      R(a + 1, 114, 1, 18, '#85b775'); R(a + 3, 116, 4, 1, '#344d3b'); R(a + 3, 129, 4, 1, '#344d3b');
    }
    R(x - 10, 110, 20, 2, ivory); R(x - 10, 112, 20, 1, '#ae7553'); R(x - 10, 134, 20, 3, ochre); R(x - 10, 133, 20, 2, ivory);
    if (lit) E.glow(x, 124, 14);
  }
  R(236, 100, 80, 56, '#c39166'); R(236, 100, 80, 9, '#ab7050');
  R(257, 110, 38, 46, plaster); R(255, 109, 42, 3, ivory); R(257, 112, 38, 2, '#a87c58'); R(260, 114, 32, 42, '#4d2a20');
  for (const x of [262, 277]) {
    R(x, 116, 13, 40, '#90502d');
    for (const y of [118, 131, 144]) {
      R(x + 1, y, 11, 11, '#4f291e'); R(x + 2, y + 2, 9, 9, '#cb7d41'); R(x + 3, y + 2, 8, 8, '#783a22');
      R(x + 4, y + 3, 5, 6, '#98512d');
    }
    const a = x === 262 ? 270 : 278;
    R(a, 135, 4, 5, '#e8a545'); R(a + 1, 136, 2, 3, '#592916'); R(a + 1, 134, 2, 2, '#ffdf76');
  }
  for (const x of [248, 304]) {
    R(x - 5 + sun * 5, 102, 10, 51, 'rgba(75,34,26,.25)');
    R(x - 5, 102, 10, 51, '#b79876'); R(x - 4, 102, 8, 51, '#ebd7ad');
    for (let i = -3; i <= 3; i += 2) R(x + i, 104, 1, 46, i * sun < 0 ? '#fff7df' : '#c8b592');
    for (const [y, w] of [[98, 9], [101, 7], [104, 6], [150, 6], [153, 8]]) {
      R(x - w, y, w * 2, 3, '#b09273'); R(x - w, y, w * 2 - 1, 2, ivory);
    }
  }
  for (const [x, y] of [[236, 156], [232, 159]]) {
    R(x, y, (276 - x) * 2, 3, '#b8a58c'); R(x, y, (276 - x) * 2, 1, ivory);
    for (let a = x + 8; a < 552 - x; a += 16) R(a, y + 1, 1, 2, '#917e66');
  }
  for (const x of [226, 322]) {
    E.stands(162);
    R(x - 4, 153, 8, 9, '#7c3925'); R(x - 3, 154, 5, 7, '#bc5b32'); R(x - 3, 155, 2, 5, '#e58b4d');
    R(x - 5, 152, 10, 2, '#943f24'); R(x - 5, 152, 10, 1, '#e69c5e'); R(x - 1, 145, 2, 7, '#714c2e');
    landBlob(R, x, 141, 7, 8, '#204d32'); landBlob(R, x - sun * 2, 139, 5, 6, '#477c40');
    for (let i = 0; i < 13; i++) R(x - 5 + (i * 7) % 9, 135 + (i * 5) % 11, 2, 1, i % 3 ? '#6e9d48' : '#335632');
    if (snow) R(x - 4, 133, 8, 2, '#eaeff3');
  }
  E.stands();
}
// A single jar stands open on the sill. Those bought from Syrus still have the seals on their lids.
function villaJar(R, x, y, sealed) {
  R(x, y - 9, 5, 8, '#843d28'); R(x + 1, y - 11, 3, 11, '#b55c32'); R(x + 1, y - 8, 1, 6, '#f7a85c');
  R(x, y - 7, 5, 1, '#f0bd78'); R(x, y - 11, 5, 1, '#602e21');
  if (sealed) { R(x, y - 12, 5, 2, '#fff1ce'); R(x + 2, y - 11, 2, 3, '#a51e25'); }
}
function villaSteam(R, x, y, t, drift) {
  for (let i = 0; i < 6; i++) {
    const u = (t + i / 6) % 1;
    R(x + Math.round(Math.sin(6 * u + t * 3) * 2 + u * drift), y - u * (drift ? 34 : 12), 2 + Math.round(u * 5), 3, 'rgba(255,250,234,' + (0.54 * (1 - u)).toFixed(2) + ')');
  }
}
function villaKitchen(E, lit, jar) {
  const { R, T } = E;
  villaSteam(R, 106, 65, T * 0.17, 4 + (E.wx.gust || 0) * 30);
  E.stands(158, { deep: 5 });
  R(96, 112, 64, 46, '#d4ad79'); R(96, 112, 64, 7, '#b27c4e'); R(96, 112, 64, 3, '#814830'); R(96, 147, 64, 11, '#93492e');
  R(108, 121, 28, 37, '#854129'); R(110, 123, 24, 35, '#3e221d'); R(112, 124, 20, 34, '#25191a');
  R(106, 120, 32, 3, '#632f20'); R(106, 120, 32, 1, '#eaab62');
  R(112, 140, 20, 16, '#753323');
  for (let i = 0; i < 6; i++) {
    const h = Math.round(6 + Math.sin(7 * T + i * 5) * 3);
    R(113 + i * 3, 155 - h, 2, h, '#e95722'); R(113 + i * 3, 158 - h, 1, h - 2, '#ffc353');
  }
  E.heat(122, 155, 17, 24, 0.28); E.glow(122, 147, 11);
  R(139, 128, 16, 14, '#975837'); R(140, 129, 14, 13, lit ? '#f0ab4b' : '#3a2a22');
  R(139, 142, 16, 2, '#ffe4ad'); R(140, 144, 14, 1, '#764730');
  if (lit) E.glow(146, 137, 10);
  if (jar) villaJar(R, 144, 142, false);
  R(138, 118, 20, 1, '#684528');
  for (let q = 0; q < 5; q++) {
    const x = 140 + q * 4;
    R(x, 118, 1, 4, '#5f6831'); R(x - 1, 121, 3, 4, q % 2 ? '#fae7ab' : '#b72b1f'); R(x - 1, 122, 1, 2, '#ffbc6b');
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - (i % 2); j++) {
    const x = 97 + j * 4 + (i % 2) * 2, y = 154 - i * 4;
    R(x, y, 4, 4, '#603723'); R(x + 1, y, 3, 3, '#b17943'); R(x + 1, y, 2, 1, '#e9b96c');
  }
  E.stands();
}
// Syrus and the kitchen boy each work at the same pot. There is room beside it for the jars of the new cook.
function villaCook(E, f) {
  const { R, T } = E;
  if (f.free) {
    const n = Math.round(Math.sin(T * 2));
    landLady(E, 124, 160, 1, { tunic: '#b87042', hair: '#6a4a2a', apron: '#f2e8ce', hand: [7, -22 + n], on: P => { P(6, -24 + n, 5, 5, '#924e27'); P(7, -24 + n, 3, 4, '#edba6c'); } });
    for (let q = 0; q < 4; q++) villaJar(R, 142 + q * 7, 162, true);
    return;
  }
  const stir = Math.round(Math.sin(T * (f.taken ? 2.2 : 3)) * 2);
  const cook = f.taken ? { staff: 1, tunic: '#e8e2d2', skin: '#d9a57c', hair: '#a89a88', bald: true, face: 'down', apron: '#c9c2b2' }
    : { tunic: '#c9b890', skin: '#c9966c', hair: '#2a1c14', apron: '#e8e2d2' };
  E.P(124, 160, 1, { ...cook, hand: [8 + stir, -21], held: { to: [10 + stir, -13], c: '#8a552a' } });
  R(129, 160, 12, 1, 'rgba(0,0,0,.2)'); R(131, 155, 1, 6, '#2a2420'); R(138, 155, 1, 6, '#2a2420');
  R(133, 158, 4, 2, Math.sin(T * 7) > 0 ? '#d94c1e' : '#b7391e'); R(134, 157, 2, 1, '#ffbd51'); E.heat(135, 159, 7, 11, 0.14);
  R(131, 149, 8, 6, '#252934'); R(132, 150, 5, 4, '#575969'); R(132, 150, 1, 3, '#9497a1');
  R(130, 149, 10, 1, '#92979a'); R(132, 149, 6, 1, '#c68237'); villaSteam(R, 134, 146, T * 0.51, 0);
}
function villaTable(E, served) {
  const { R, T } = E;
  R(58, 170, 80, 4, '#60361f'); R(58, 170, 80, 2, '#b07443'); R(58, 170, 80, 1, '#da9c5a');
  for (const x of [62, 96, 132]) { R(x, 173, 2, 6, '#5a3420'); R(x - 2, 178, 6, 1, '#5a3420'); R(x, 172, 1, 4, '#996031'); }
  if (!served) return;
  R(87, 170, 22, 5, '#f3e3b9'); R(89, 170, 2, 5, '#a14d38'); R(105, 170, 2, 5, '#a14d38');
  R(92, 164, 12, 6, '#33353c'); R(93, 165, 7, 4, '#555867'); R(94, 165, 2, 3, '#a4a5a1');
  R(91, 163, 14, 1, '#888587'); R(93, 163, 10, 1, '#d58940'); villaSteam(R, 96, 161, T * 0.5, 0);
  for (const x of [67, 117]) {
    R(x, 167, 8, 3, '#a35b27'); R(x + 1, 166, 6, 3, '#e5a34c'); R(x + 2, 166, 2, 2, '#ffdc84'); R(x + 5, 166, 1, 2, '#ffdc84');
    R(x + 11, 166, 4, 4, '#a84725'); R(x + 11, 166, 4, 1, '#ffac6c');
  }
}
PLACE_SCENES.land_villa = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, f = villaFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0, snow = E.snow > 0.3;
  const grass = ['#7fa84a', '#8aa048', '#8f8a46', '#7d7e5a'][SE];
  const { scn, me, nearTo } = landHere(VILLA.name);
  // what the place remembers while it is looked at: a dinner just sent for (dineT)
  if (scn && scn.usedWas === false && f.used) scn.dineT = T;
  if (scn) scn.usedWas = !!f.used;
  const dineU = scn && scn.dineT !== undefined ? T - scn.dineT : 99, lit = night > 0.45;
  // ---- the fields behind, and the cypresses ----
  R(0, 122, 590, 68, grass);
  for (let i = 0, x = 0; x < 590; i++) { const w = 46 + (i * 37) % 50; R(x, 122, w, 7, [['#9cae52', '#d2b95a', '#a08a4a', '#8a8062'], ['#8fb04e', '#c9b45a', '#8a6a48', '#75705a'], ['#a8b85a', '#b8a04a', '#94804a', '#6e6654']][i % 3][SE]); R(x, 122, 1, 7, 'rgba(40,30,10,.18)'); x += w; }
  landAir(E, 122, { to: 163 });
  E.wet(122); landSnow(E, 122, 68);
  for (const [cx, ch] of [[40, 76], [147, 96], [419, 100], [488, 78], [574, 88]]) villaCypress(R, cx, ch, T, gust, snow);
  E.bare(() => landKept(E, 'villa-paths|' + SE, 158, 32, put => villaPaths(put, grass)));
  landFoot(E, 163); E.wetOn(163);
  if (E.snow > 0.03) landSnow(E, 163, 27);
  // The lawn along her wall is shut to the school.
  E.stands(158, { deep: 5 }); villaWall(R, 0, 96, 143, snow);
  E.stands(158, { deep: 5 }); villaWall(R, 400, 190, 139, snow); E.stands();
  E.shut(400, 158, 590, 163);
  if (night < 0.5) landFaint(E, landBy(night, 0.5), () => villaPeacock(R, T));
  villaBasin(E);
  for (let b = 0; b < 4; b++) villaRoses(E, b);
  E.stands();
  if (sceneKeeps(E.ctx())) landKept(E, 'villa-roofs|' + sceneSun + '|' + snow, 52, 60, put => villaRoofs(put, sceneSun, snow));
  else villaRoofs(R, sceneSun, snow);
  villaFront(E, lit, snow);
  villaKitchen(E, lit, f.jar);
  const people = [], dom = { tunic: '#fff0da', hair: '#392320', hem: '#8b305c', shawl: '#aa305c' };
  // Domitia turns to whoever comes up. Otherwise she clips the roses into the basket.
  if (night < 0.55 || f.tale) people.push([160, () => landFaint(E, f.tale ? 1 : landBy(night, 0.55), () => {
    const near = nearTo(464, 170, 90), d = near && me.x < 464 ? -1 : 1, snip = !near && Math.sin(T * 1.3) > 0.7, h = snip ? -25 : -23;
    landLady(E, 464, 161, d, { ...dom, hand: [4, h], on: (P, A) => {
      P(3, h - 1, 4, 3, '#dcac56'); A(3, h - 1, 1, 3, '#fff1bf'); P(7, h, 4, 1, '#5d5d60'); P(8, h - (snip ? 1 : 2), 3, 1, '#b6c9ce');
      A(-3, -27, 2, 2, '#efbe58');
    } });
    landLady(E, 482, 162, -1, { tunic: '#bd925e', hair: '#2a1c14', item: 'basket', on: SE !== 3 && ((P, A) => {
      P(3, -22, 7, 2, '#527034'); A(4, -22, 2, 2, '#ea4054'); A(7, -22, 2, 2, '#ffb2c7');
    }) });
  })]);
  // the gardener, with a can, up and down the beds
  if (night < 0.5 && SE !== 3) people.push([161, () => { const u = (T * 0.035) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, go = landGo(E, night, 0.5, Math.round(506 + tri * 64)), gx = Math.round(go.x0 + (626 - go.x0) * go.k), d = go.k ? (go.out ? 1 : -1) : u < 0.5 ? 1 : -1; E.P(gx, 162, d, { tunic: '#5a8a46', skin: '#b8865c', hair: '#c9c2b2', moving: true, walk: T * 6, hand: [4, -18], on: (P, A) => { P(6, -17, 5, 6, '#657984'); P(11, -16, 3, 2, '#788b90'); P(13, -17, 2, 2, '#98afb3'); A(6, -16, 5, 1, '#b4b8bc'); A(6, -12, 5, 1, '#6f7478'); if (Math.sin(T * 2) > 0) A(14, -14 + Math.round(((T * 3) % 1) * 6), 1, 2, 'rgba(180,214,234,.9)'); } }); }]);      // (and the water out of its spout, which is seen through)
  people.push([159, () => villaCook(E, f)]);
  people.push([177, () => villaTable(E, f.used && dineU > 3.2)]);
  for (const by of [166, 183]) people.push([by - 0.5, () => { R(60, by + 1, 76, 2, '#7a5a34'); R(60, by + 1, 76, 1, '#94744a'); }, { open: true }]);      // (its benches: a plank each, stepped over, and sat on)
  // a dinner sent for: a boy out of the kitchen with the pot, to the table
  if (dineU < 3.2) people.push([169, () => { const u = dineU / 3.2, bx = Math.round(122 - u * 22), by = Math.round(161 + u * 5); E.P(bx, by, -1, { staff: 1, tunic: '#c9b890', skin: '#c9966c', hair: '#2a1c14', moving: true, walk: T * 10, hand: [5, -24], far: [9, -24], on: (P, A) => { P(2, -22, 8, 5, '#3a3f48'); P(1, -23, 10, 1, '#5a5f68'); A(2, -22, 1, 5, '#2c3038'); A(3, -22, 1, 4, '#9497a1'); A(3, -23, 6, 1, '#da8b36'); } }); }]);      // (the pot before him, a hand on its rim either side)
  // a dog asleep by the wall, till somebody comes near it
  people.push([164, () => { const up = nearTo(196, 172, 34); E.animal('dog', 196, 164, 1, { c: '#a8865a', seed: 2, lie: !up, wag: up }); }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') for (let q = 0; q < 3; q++) { const fx = 524 + q * 18, fy = 174 + (q % 2) * 8; people.push([fy, () => E.P(fx, fy, -1, { tunic: ['#4a4a4a', '#5a3a2a', '#6a5a3a'][q], skin: TOWN_SKINS[q % 4], hair: '#2a1c14', item: q % 2 ? 'staff' : 'sword' })]); }
    else people.push([178, () => { E.P(548, 178, -1, townsman(7)); R(556, 170, 8, 8, '#c9b48a'); R(556, 170, 8, 1, '#e0cfa6'); }]);      // somebody at the garden gate, with a thing to be carried or asked about
  }
  people.push(...landParty(E, { from: 0, mule: [28, 181], lanista: [176, 181],
    at: [[152, 180], [134, 187], [116, 181], [98, 188], [80, 182], [62, 188], [44, 182], [26, 188]], rest: f.used ? VILLA_SEATS : null, sit: true,
    holds: () => (dineU > 3.2 ? { hand: [3, -14], on: (P, A) => { P(4, -16, 4, 3, '#c9a763'); A(4, -16, 4, 1, '#e8d27a'); } } : null) }));
  E.byDepth(people);
  landShown(E, VILLA.name, f);
} };

// =====================================================================================================
// THE SALT PANS
// On the Salt Shore: the sea let in by a channel, lifted by a wheel, and left to the sun in a run of shallow pans,
// each a little whiter than the last; a man with a rake in them, heaps of salt drying, and a store with sacks at
// its door. Beside the track is a row of vats in the sun, and a small bald man with a ladle: Syrus, who was the
// lady's cook, making fish sauce for whoever will pay. He is there until he is fetched away; if he was, the vats
// stand empty with their lids off.
// =====================================================================================================
const SALTPANS = { name: $t('lands.SALTPANS.name.the_salt_pans') };
const SALT_SEATS = [[452, 178, 1], [468, 186, 1], [436, 187, 1], [500, 179, -1], [516, 187, -1], [484, 189, -1], [420, 179, 1], [530, 179, -1]];      // (where by the store each man sits to his meat)
function saltFacts() {
  const { t, end, sites } = landStory(SALTPANS.name, 'cook');
  return { t, end, open: !t.done, free: end === 'free', taken: end === 'taken', jar: end === 'jar', syrus: end !== 'taken', used: landUsed(SALTPANS.name),
    ...landFolk(sites) };
}
LAND_SCENES[SALTPANS.name] = { key: 'land_saltpans', facts: saltFacts,
  // the track along the landward side of them
  walk: { top: 152, foot: 188, start: [110, 181],
    rest: f => (f.used ? SALT_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_cook_at_his_vats'), box: [376, 128, 400, 170], at: [364, 176], mark: [388, 120], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [552, 138, 576, 182], at: f.errand.kind === 'errand_fight' ? [508, 182] : [540, 182], mark: f.errand.kind === 'errand_fight' ? [542, 130] : [564, 132], go: () => landMeet(f.errand) });
    if (!f.tale && f.syrus) out.push({ id: 'syrus', name: f.free ? $t('lands.spots.name.syrus') : f.jar ? $t('lands.spots.name.a_man_who_is_not_called_syrus') : $t('lands.spots.name.the_man_at_the_vats'), box: [376, 128, 400, 170], look: f.free ? $t('lands.spots.look.he_keeps_his_paper_in_a_jar_of') : f.jar ? $t('lands.spots.look.he_nods_to_you_as_to_a_man_he_2') : $t('lands.spots.look.a_small_bald_man_stirring_and') });
    out.push({ id: 'vats', name: $t('lands.spots.name.the_vats'), box: [262, 140, 372, 170], look: f.syrus ? $t('lands.spots.look.fish_salt_and_two_months_of_sun') : $t('lands.spots.look.empty_with_their_lids_off_and') });
    out.push({ id: 'pans', name: $t('lands.spots.name.the_pans'), box: [150, 126, 470, 139], look: $t('lands.spots.look.the_sea_is_let_into_the_first') });
    out.push({ id: 'wheel', name: $t('lands.spots.name.the_wheel'), box: [92, 110, 134, 150], look: $t('lands.spots.look.it_lifts_the_sea_a_mans_height_a') });
    out.push({ id: 'store', name: $t('lands.spots.name.the_store'), box: [484, 104, 560, 160], look: $t('lands.spots.look.sacks_of_it_and_salt_fish_and') });
    out.push(landWayOut());
    return out;
  } };
// The white headlands close in on the Salt Shore. A coaster under a patched square sail
// passes the mouth of the channel, well out beyond the works.
function saltCoast(R, snow) {
  for (const d of [-1, 1]) {
    const slab = (u, y, w, h, c) => R(d < 0 ? u : 590 - u - w, y, w, h, c);
    for (let i = 0; i < 40; i++) {
      const x = i * 4, h = Math.max(2, Math.round((40 - i) * (d < 0 ? 0.67 : 0.51) + 1.5 * Math.sin(i * 0.7) + 2 * Math.sin(i * 0.25)));
      const edge = wildHash(i, d, 5167);
      slab(x, 94 - h, 4, h, edge > 0.5 ? '#a2b4ae' : '#a9bcb1');
      slab(x, 93 - h, 4, 2, snow ? '#edf1e8' : '#819c80');
      if (h > 8 && edge > 0.68) slab(x, 95 - h, 2, h - 4, '#c8cbb2');
    }
    slab(0, 94, 170, 1, '#c6e0d6');
    for (let i = 0; i < 23; i++) {
      const x = i * 4, h = Math.max(2, Math.round((23 - i) * 1.1 + 4 * Math.sin(i * 0.43 + d))), y = 104 - h, a = wildHash(i, d, 5168);
      slab(x, y, 4, h, a < 0.3 ? '#9b9690' : a > 0.7 ? '#dcc8a7' : '#c6b69a');
      slab(x, y, 4, 2, snow ? '#eef2ee' : '#778e55'); slab(x, y + 2, 1, h - 1, '#888c80');
      if (h > 6 && a < 0.5) slab(x, y + 3, 3, 2, '#f4dbb2');
      if (h > 10) {
        slab(x, y + Math.round(h * 0.6), 4, 1, '#b0a08a');
        slab(x, 101 - Math.round(a * 3), 5, 2, '#888978');
        if (a > 0.36) slab(x, y - 1, 3, 2, '#607851');
      }
    }
    slab(0, 104, 96, 2, '#79b7b7'); slab(0, 104, 94, 1, '#e6f0da');
  }
}
function saltSail(R, x, y, wind) {
  R(x - 21, y, 42, 2, '#57382e'); R(x - 18, y + 2, 36, 2, '#80442b'); R(x - 15, y + 4, 30, 1, '#482e29');
  R(x - 19, y, 38, 1, '#e5ac6a'); R(x - 21, y - 3, 2, 4, '#553a32'); R(x + 19, y - 2, 3, 3, '#653928');
  R(x - 15, y - 3, 8, 3, '#a26541'); R(x - 16, y - 4, 10, 1, '#f1c480');
  R(x - 1, y - 26, 2, 26, '#674333'); R(x - 15, y - 21, 30, 1, '#704c39');
  R(x + 1, y - 26, 6, 2, '#bb5033'); R(x + 7, y - 26 + wind, 3, 1, '#cb653d');
  landLimb(R, x - 19, y, x, y - 25, 1, 1, '#846c51'); landLimb(R, x + 19, y, x, y - 25, 1, 1, '#846c51');
  for (let j = 0; j < 15; j++) {
    const swell = Math.sin(j * Math.PI / 14), a = x - 12 - Math.round(swell * 2), b = y - 20 + j, w = 24 + Math.round(swell * (3 + wind));
    R(a, b, w, 1, j > 12 ? '#d4ab76' : '#ffebbc'); R(a, b, 3, 1, '#d0b690');
    R(a + 6, b, 4, 1, '#b14b31'); R(a + w - 7, b, 3, 1, '#cf633b'); R(a + w - 2, b, 2, 1, '#fff7da');
  }
}
function saltSea(E) {
  const { R, T, wx } = E, wind = wx.gust || 0;
  R(0, 86, 590, 40, '#5a98ac'); R(0, 86, 590, 1, '#b1d1cf'); R(0, 92, 590, 10, '#488eac');
  R(0, 102, 590, 10, '#337fa3'); R(0, 112, 590, 14, '#499eae'); R(0, 121, 590, 5, '#7bbfb9');
  const snow = E.snow > 0.3;
  landKept(E, 'salt-coast|' + snow, 60, 48, put => saltCoast(put, snow));
  // Leave the shed's thatch out of the moving water, even where the roof is laid from its sheet.
  E.water(0, 117, 590, 9, { far: true });
  E.water(0, 106, 477, 11, { far: true }); E.water(568, 106, 22, 11, { far: true });
  E.water(96, 95, 381, 11, { far: true }); E.water(170, 87, 250, 8, { far: true });
  const x = 260 + Math.round(Math.sin(T * 0.024) * 100), y = 99 + Math.round(Math.sin(T * 1.6));
  for (let i = 0; i < 96; i++) {
    const u = (T * (0.19 + wind * 0.2) + i * 0.391) % 1, px = (i * 97 + 11) % 570, py = 89 + i * 17 % 36;
    if ((py < 96 && (px < 170 || px > 402)) || (py < 107 && (px < 97 || px > 476)) || (Math.abs(x - px) < 35 && py <= y + 5)) continue;
    const w = Math.round((4 + (i % 5) * 2) * Math.sin(u * Math.PI));
    if (w) R(px + u * 6, py, w, 1, i % 3 ? 'rgba(193,237,239,.5)' : 'rgba(41,92,124,.44)');
  }
  landGlitter(E, 87, 26); landRainRings(E, 22, 5182, 96, 97, 390, 15);
  saltSail(R, x, y, Math.round(Math.sin(T * 3) * (0.5 + wind)));
  R(x - 18, y + 5, 37, 1, '#a0cacc');
}
// Water enters through the gap in the shingle and runs beneath the low side of the wheel.
function saltInlet(E) {
  const { R, T } = E;
  E.shut(60, 148, 104, 154);
  E.bare(() => {
    R(57, 126, 18, 29, '#98633d'); R(58, 126, 16, 29, '#684730'); R(58, 146, 68, 10, '#a97542');
    R(61, 125, 10, 25, '#348c9f'); R(63, 125, 8, 25, '#56afba'); R(61, 148, 60, 6, '#368696'); R(61, 149, 60, 4, '#5db6bd');
    E.water(61, 125, 10, 23, { k: 0.6 }); E.water(61, 148, 60, 6, { k: 0.6 });
    for (const a of [57, 72]) for (let i = 0; i < (a === 57 ? 6 : 4); i++) {
      R(a, 126 + 5 * i, 3, 4, '#ceab72'); R(a, 126 + 5 * i, 2, 3, '#f6dea5');
    }
    for (let i = 0; i < 10; i++) {
      R(61 + i * 6, 154, 5, 1, '#efd093');
      if (i > 1) R(61 + i * 6, 146, 5, 1, '#f2ce8d');
      const t = (T * 12 + i * 8) % 72;
      if (t < 23) R(63 + i % 2 * 3, 125 + t, 2, 1, '#b8f0e5');
      else R(42 + t, 149 + i % 4, 4, 1, '#b8f0e5');
    }
  });
}
// A bucket fills in the race at the foot of the wheel. It empties as it passes the top of
// the trestle. The stream below it is what left the bucket a little earlier.
function saltBucket(t, i) {
  const step = Math.PI / 6, a = ((t * 0.9 + step * i) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), tip = step * 10;
  return { x: 113 + Math.round(30 * Math.cos(a)), y: 118 + Math.round(30 * Math.sin(a)), full: a >= step * 3 && a < tip, pour: (a - tip) / step };
}
function saltWheel(E) {
  const { R, T } = E, dark = '#492d21', oak = '#865132', lit = '#ca8d50', water = '#6bd3da';
  E.stands(156);
  // The trough runs downhill to the first sluice.
  for (const x of [130, 150]) {
    R(x, 105, 3, 36, dark); R(x, 105, 1, 36, lit);
    landLimb(R, x, 118, x + 7, 105, 2, 2, oak);
  }
  for (let i = 0; i < 5; i++) {
    const x = 122 + i * 8, y = 101 + i;
    R(x, y, 8, 6, dark); R(x, y, 8, 2, '#4197ae'); R(x, y, 8, 1, water); R(x, y + 3, 8, 2, lit);
  }
  R(160, 105, 3, 24, '#4799ac'); R(160, 105, 1, 24, '#ace8df');
  for (let i = 0; i < 5; i++) R(161, 106 + (T * 36 + i * 4) % 21, 1, 3, '#f1fffa');
  R(158, 129, 8, 1, '#ecffff'); R(160, 130, 4, 1, water);
  // Two cheeks and an iron axle. The far rim shows between the spokes.
  R(100, 153, 26, 3, dark); R(100, 153, 26, 1, lit);
  for (const d of [-1, 1]) {
    landLimb(R, 113, 118, 113 + d * 11, 154, 3, 3, dark);
    landLimb(R, 113, 118, 113 + d * 11 - 1, 154, 1, 1, lit);
  }
  const rim = far => {
    for (let i = -30; i <= 30; i++) {
      const dx = Math.round(Math.sqrt(900 - i * i)), inside = Math.round(Math.sqrt(Math.max(0, 26 * 26 - i * i)));
      for (const d of [-1, 1]) {
        const x = (far ? 117 : 113) + (d < 0 ? -dx : inside);
        R(x, 118 + i, dx - inside + 1, 1, dark);
        if (!far && dx > inside + 1) R(x + 1, 118 + i, dx - inside - 1, 1, i < 0 ? lit : oak);
      }
    }
  };
  rim(true);
  const buckets = Array.from({ length: 12 }, (_, i) => saltBucket(T, i));
  for (const p of buckets) landLimb(R, 113, 118, p.x, p.y, 2, 2, oak);
  rim(false);
  for (const { x, y, full, pour } of buckets) {
    R(x - 3, y - 2, 7, 5, dark); R(x - 2, y, 5, 2, oak); R(x - 3, y - 2, 7, 1, lit);
    R(x - 2, y - 1, 5, 1, full ? water : '#382e29'); R(x, y + 1, 1, 1, '#efbc73');
    if (pour >= 0 && pour < 1) {
      for (let j = 0; j <= 9; j++) {
        const u = pour - Math.sqrt(j / 9) * 0.34;
        if (u < 0 || u > 0.6) continue;
        const b = saltBucket(0, 10 + u);
        if (b.y + j < 103) R(b.x + 2, b.y + j, 2, 2, j % 3 ? water : '#eafffa');
      }
    }
  }
  landBlob(R, 113, 118, 6, 6, dark); landBlob(R, 113, 118, 5, 5, lit);
  R(110, 115, 6, 6, '#4a4640'); R(111, 116, 4, 4, '#837d70'); R(111, 116, 3, 1, '#dfc998');
  R(111, 121, 4, 32, dark); R(111, 121, 2, 31, oak); R(111, 125, 4, 2, '#494138');
  E.stands();
}
// Two ranks of pans, each fed from the next one to seaward. A little of the bank is
// eaten away along the water line. The crust thickens from the first gate to the last.
const SALT_BRINE = [
  ['#34889d', '#58b0b9', '#86c9c3'], ['#66a99f', '#86c6b4', '#aadac1'], ['#b89c8c', '#e6ba9e', '#f1d2b4'],
  ['#c58e86', '#e7b4ac', '#f4d3c6'], ['#b2b9bc', '#d8dcd9', '#f2eee1']
];
function saltBeds(R, winter) {
  R(147, 125, 326, 37, '#94714b'); R(147, 125, 326, 2, '#e3c690');
  R(147, 142, 326, 2, '#edcf93'); R(147, 159, 326, 1, '#eac481');
  for (let row = 0; row < 2; row++) for (let col = 0; col < 5; col++) {
    const x = 150 + col * 64, y = 128 + row * 17, seed = 5370 + row * 5 + col;
    const [deep, mid, pale] = SALT_BRINE[col].map(c => winter ? shade(c, 0.82) : c);
    R(x, y, 61, 14, deep); R(x, y + 2, 61, 11, mid); R(x, y + 10, 61, 3, pale);
    R(x - 3, y - 1, 2, 15, '#d4ab73'); R(x - 3, y, 1, 14, '#f9db99');
    for (let i = 0; i < 16; i++) {
      const a = x + i * 4, w = Math.min(4, x + 61 - a), q = wildHash(i, col, seed);
      R(a, y + 1, w, 1 + Math.floor(2 * q), deep);
      if (!col) continue;
      const rim = Math.floor(q * col);
      R(a, y, w, 1 + rim, '#f3efda'); R(a, y + 13 - rim, w, 1 + rim, '#f8f7f0');
      if (rim) R(a, y + 13 - rim, w, 1, '#c5d3d0');
    }
    for (let i = 0; i < 14 + col * 6; i++) {
      const a = x + Math.floor(55 * wildHash(i, 2, seed)), b = y + 3 + Math.floor(8 * wildHash(i, 3, seed));
      const crust = i < col * col * 2;
      R(a, b, 1 + i % 5, 1, crust ? '#fffefa' : i % 3 ? pale : deep);
      if (crust && i % 3 === 0) R(a + 1, b - 1, 2, 1, '#f8f4e6');
    }
  }
  for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) {
    const x = 210 + col * 64, y = 132 + row * 17;
    R(x, y, 5, 6, '#684732'); R(x, y + 1, 5, 3, SALT_BRINE[col][0]);
    R(x, y + 2, 5, 1, SALT_BRINE[col][2]); R(x + 1, y - 1, 3, 2, '#b8824e');
    R(x + 1, y + 5, 3, 1, '#eab36c');
  }
  for (let i = 0; i < 76; i++) R(148 + (i * 53) % 319, [125, 142, 159][i % 3], 3, 1, i % 2 ? '#fff4cd' : '#cda872');
}
function saltPans(E, day) {
  const { R, T } = E, winter = E.season === 3;
  E.bare(() => {
    R(147, 125, 326, 1, '#e3c690');
    landKept(E, 'salt-beds|' + winter, 125, 37, put => saltBeds(put, winter));
    for (let row = 0; row < 2; row++) for (let col = 0; col < 5; col++) {
      const x = 150 + col * 64, y = 128 + row * 17;
      // The damp centre still moves between the two crusts, hardly at all in the last pan.
      E.water(x + 1, y + col, 59, 14 - 2 * col, { k: 0.54 - 0.11 * col });
      if (col < 4) {
        const u = (T * 1.7 + col * 0.36 + row * 0.53) % 1;
        R(x + 61 + 7 * u, y + 6, 2, 1, 'rgba(253,255,232,.82)');
      }
      if (!winter) landRainRings(E, 3, 5421 + col * 2 + row, x + 5, y + 5, 49, 4);
      if (day > 0.4) for (let j = 0; j < 3; j++) {
        const k = Math.sin(T * 2.3 + col * 1.9 + row * 3 + j * 2.1);
        if (k < 0.74) continue;
        const a = x + 6 + (col * 31 + j * 23 + row * 11) % 49, b = y + 4 + (col * 7 + j * 5) % 5;
        R(a - 2, b, 5, 1, 'rgba(255,255,248,.8)');
        if (k > 0.93) R(a, b - 1, 1, 3, '#ffffff');
      }
    }
  });
}
// The salt cut from the beds stands in ridges on the far bank and in heaps by the shed.
function saltHeap(R, x, foot, w, h, sun) {
  for (let i = 0; i < h; i++) {
    const a = Math.round(w * i / h), y = foot - 1 - i, span = w - a;
    const ridge = Math.max(1, Math.round(span * (0.96 + 0.44 * sun)));
    R(x - span, y, 2 * span, 1, '#b9c9d0');
    R(x - span + (sun > 0 ? 0 : ridge), y, sun > 0 ? ridge : 2 * span - ridge, 1, i < 2 ? '#e7e4d8' : '#fffef5');
    if (span > 4) R(x - span + ridge - 1, y, 2, 1, '#d8e0de');
    if (span > 6 && i % 3 === 0) R(x + sun * Math.floor(span * 0.7), y, 2, 1, '#eef1ed');
  }
}
function saltBank(R, sun) {
  R(146, 121, 328, 4, '#ab8050'); R(146, 121, 328, 1, '#d8b680'); R(146, 123, 328, 1, '#835e42');
  for (let x = 149; x < 471; x += 18) { R(x, 121, 2, 4, '#66472e'); R(x, 120, 2, 2, '#f4d79d'); }
  for (const [x, h] of [[184, 9], [201, 14], [219, 7], [343, 7], [360, 11], [379, 6], [422, 13], [443, 21], [462, 11]]) saltHeap(R, x, 123, h + 4, h, sun);
}
function saltLantern(E, x, y) {
  const { R, T } = E;
  R(x - 3, y - 4, 7, 9, '#473326'); R(x - 2, y - 3, 5, 7, '#eb842e');
  R(x - 1, y - 2, 3, 5, '#ffdc77'); R(x, y - 1 + Math.round(Math.sin(9 * T)), 1, 3, '#fff6b3');
  R(x - 4, y - 4, 9, 1, '#2e211f'); R(x - 3, y - 5, 7, 1, '#845535'); E.fire(x, y, 20); E.glow(x, y, 11);
}
// Salt fish hang from the rafters and the strips of meat hang in the shade of the doorway.
function saltThatch(R, snow) {
  for (let i = 0; i < 10; i++) {
    const l = 505 - i * 3, y = 82 + i * 3, w = (522 - l) * 2;
    R(l, y, w, 5, '#925323');
    for (let x = l; x < l + w; x += 4) {
      const n = wildHash(x, i, 5490), a = 3 + Math.round(n * 2);
      R(x, y, 4, a, n > 0.6 ? '#c58534' : '#db9e42'); R(x, y, 1, a, '#f0c269');
      if (snow && (i < 2 || n < 0.19)) R(x, y, 4, a - 1, '#f5f5eb');
    }
    if (i % 3 === 0 && i) R(l, y + 1, w, 1, '#965d2f');
  }
  R(503, 79, 38, 3, '#744222'); R(503, 79, 38, 1, snow ? '#fffdf2' : '#dba050');
  for (let x = 479; x < 567; x += 3) R(x, 112, 2, 2 + x % 4, x % 2 ? '#b77530' : '#d1923f');
}
function saltSack(R, x, y) {
  R(x + 1, y - 11, 8, 11, '#89623d'); R(x, y - 9, 10, 8, '#ac8050');
  R(x + 1, y - 10, 6, 9, '#dcc18a'); R(x + 1, y - 9, 2, 6, '#f6dda6');
  R(x + 3, y - 13, 4, 2, '#efd6a0'); R(x + 3, y - 12, 4, 1, '#664834');
  R(x + 1, y - 5, 8, 1, '#9e6342'); R(x + 1, y - 3, 8, 1, '#c8875d');
}
function saltStore(E, syrus, snow) {
  const { R } = E, lit = E.sky.night > 0.4, dark = '#553420', wood = '#966239';
  E.stands(160, { deep: 8 });
  R(486, 111, 72, 49, '#dcc18c'); R(486, 111, 72, 11, '#a0784e'); R(486, 111, 72, 7, '#6b462b');
  R(sceneSun > 0 ? 548 : 486, 120, 10, 40, '#b28958'); R(486, 152, 72, 8, '#997555');
  for (let i = 487; i < 556; i += 9) { R(i, 153, 7, 3, '#c49c6e'); R(i + 1, 157, 6, 2, '#be966e'); }
  for (const x of [486, 505, 534, 554]) {
    R(x, 115, 4, 45, dark); R(x, 116, 3, 42, wood); R(x, 119, 1, 38, '#be854f'); R(x, 143, 4, 2, dark);
  }
  R(508, 121, 26, 39, '#342321'); R(509, 125, 24, 35, lit ? '#965121' : '#472b1f');
  R(509, 125, 24, 2, '#251e1b'); R(504, 120, 36, 3, wood); R(504, 120, 36, 1, '#e0a45c');
  for (let i = 0; i < 4; i++) {
    const x = 511 + 6 * i;
    R(x, 127, 1, 4, '#b68c5d'); R(x - 1, 130, 4, 11 + 2 * (i % 2), '#772f22');
    R(x - 1, 130, 3, 10 + 2 * (i % 2), '#b85439'); R(x - 1, 132, 1, 6, '#dc9261'); R(x + 1, 135 + i, 1, 3, '#e89e79');
  }
  for (const x of [493, 499, 544, 550]) {
    R(x, 120, 1, 6, '#6b462b'); R(x - 2, 125, 5, 2, '#504637'); R(x - 1, 127, 3, 10, '#6f766f');
    R(x - 2, 129, 4, 6, '#aaafa0'); R(x - 1, 128, 1, 7, '#f3e2b4'); R(x + 1, 135, 1, 1, '#463c2b');
  }
  if (sceneKeeps(E.ctx())) landKept(E, 'salt-thatch|' + snow, 78, 40, put => saltThatch(put, snow));
  else saltThatch(R, snow);
  if (lit) {
    R(510, 127, 22, 33, 'rgba(248,148,39,.23)'); R(537, 118, 1, 10, dark); saltLantern(E, 537, 131);
    if (syrus) E.at(164, () => {
      R(400, 141, 2, 23, dark); R(396, 141, 6, 1, wood); R(397, 141, 1, 4, dark); saltLantern(E, 397, 148);
    });
  }
  for (const [sx, sy] of [[537, 160], [547, 160], [542, 150], [496, 160]]) saltSack(R, sx, sy);
  E.stands();
}
// Five wide-mouthed vats. Flies gather above the sauce and a gull takes their place when
// the lids are left on the ground. The last vat is open for the ladle.
function saltVats(E, full, day) {
  const { R, T } = E;
  for (let i = 0; i < 5; i++) {
    const x = 272 + i * 22, closed = full && i % 2;
    E.stands(170);
    R(x - 6, 153, 12, 18, '#703620'); R(x - 8, 151, 16, 18, '#87391f'); R(x - 9, 153, 18, 11, '#9f4325');
    R(x - 7, 152, 12, 15, '#c55c31'); R(x - 6, 153, 4, 13, '#de8048');
    R(x - 5, 154, 1, 7, '#f5a565'); R(x - 8, 162, 16, 1, '#723223'); R(x - 8, 163, 16, 1, '#f6b36c');
    R(x - 7, 166, 14, 1, '#a74727'); R(x - 6, 169, 12, 1, '#c5713a');
    R(x - 8, 148, 16, 4, '#763421'); R(x - 7, 148, 14, 3, '#f0a15e'); R(x - 6, 148, 12, 2, '#381f1d');
    if (full) {
      R(x - 6, 149, 12, 1, '#99411f'); R(x - 4, 149, 2, 1, '#efa347');
      if (closed) {
        R(x - 9, 146, 18, 4, '#6b4325'); R(x - 8, 146, 16, 2, '#c09257'); R(x - 2, 144, 4, 2, '#68422a');
      }
      for (let q = 0; q < 2; q++) {
        const a = T * (5 + q) + i * 2 + q * 3;
        R(x + Math.cos(a) * 8, 142 + Math.sin(a * 1.3) * 4, 1, 1, '#1c1310');
      }
    } else {
      E.stands();
      E.bare(() => {
        R(x + 7, 170, 12, 2, '#664127'); R(x + 7, 169, 12, 2, '#c89454'); R(x + 11, 168, 3, 2, '#80562d');
      });
    }
  }
  E.stands();
  if (full && day > 0.3) for (let q = 0; q < 3; q++) {
    const u = (T * 0.2 + q * 0.33) % 1;
    R(290 + q * 30 + Math.sin(u * 6 + q) * 3, 146 - u * 16, 2, 5, 'rgba(200,192,96,' + (0.14 * (1 - u)).toFixed(2) + ')');
  }
}
function saltTrack(R) {
  R(0, 163, 590, 27, '#d5b377');
  for (let i = 0; i < 178; i++) {
    const x = (i * 97 + 13) % 584, y = 165 + Math.round(wildHash(i, 8, 23) * 23);
    R(x, y, 2 + i % 4, 1, i % 3 ? '#c09b60' : '#f2d59a');
  }
  for (let i = 0; i < 54; i++) {
    const x = i * 11, h = Math.round(Math.sin(i * 0.55)), w = Math.min(11, 590 - x);
    for (const y of [175, 185]) {
      R(x, y + h, w, 1, '#ba955f'); R(x, y + 1 + h, w - 2, 1, '#e0bf87');
    }
    R(x, 162 + h, w - 1, 2, i % 3 ? '#eac582' : '#caa164');
  }
}
function saltGull(R, x, y, peck) {
  const head = peck ? y - 4 : y - 8;
  for (const a of [x + 1, x + 4]) R(a, y - 2, 1, 3, '#c48032');
  R(x - 3, y - 5, 10, 3, '#fdf7e8'); R(x - 5, y - 6, 6, 2, '#49586a');
  R(x - 2, y - 6, 6, 3, '#a8b6be'); R(x - 1, y - 6, 5, 1, '#dbe7e4');
  R(x + 4, head, 4, 4, '#fffcef'); R(x + 6, head + 1, 1, 1, '#352e29'); R(x + 8, head + 2, 3, 1, '#ed992b');
}
// The teeth gather a low furrow on the pull and lift clear for the return. The boy treads
// beside the rim. Each leaves the work behind when he goes home.
function saltWork(E, people) {
  const { T } = E, night = E.sky.night;
  people.push([150, () => {
    const u = (T * 0.03) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, go = landGo(E, night, 0.5, Math.round(412 + tri * 46));
    const rx = Math.round(go.x0 + (626 - go.x0) * go.k), d = go.k ? (go.out ? 1 : -1) : u < 0.5 ? 1 : -1;
    const pull = Math.round(Math.cos(T * 3) * 4), h = Math.round(3 * Math.max(0, -Math.sin(T * 3)));
    if (!go.k && !h) {
      const a = rx + d * (19 + pull);
      E.R(a - 5, 160, 11, 1, '#f9f9ed'); E.R(a - 4, 161, 8, 1, '#b4c6c6');
    }
    E.P(rx, 160, d, { tunic: '#dbbc7c', skin: '#b8865c', hair: '#2a1c14', moving: true, walk: T * 5, on: strawHat,
      ...(!go.k && { hand: [5 + pull, -18 - h], far: [10 + pull, -14 - h], held: { to: [19 + pull, -5 - h], c: '#764327' },
        on: (P, A) => {
          strawHat(P, A);
          P(15 + pull, -5 - h, 9, 2, '#69361e'); A(15 + pull, -5 - h, 9, 1, '#be7933');
          for (let i = 0; i < 5; i++) P(15 + pull + i * 2, -3 - h, 1, 2, '#463324');
        } }) });
  }]);
  people.push([156, () => {
    const tread = Math.round(Math.sin(T * 5)), go = landGo(E, night, 0.49, 100), bx = Math.round(100 - 136 * go.k);
    E.P(bx, 152 + (go.k ? 0 : tread), go.k && go.out ? -1 : 1,
      { tunic: '#b65f37', skin: '#c9966c', hair: '#2a1c14', moving: true, walk: T * 8, ...(!go.k && { hand: [9, -25 - tread], far: [11, -21 - tread] }) });
  }]);
}
PLACE_SCENES.land_saltpans = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, f = saltFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0, day = (1 - night) * (1 - (wx.over || 0) * 0.6);
  const sand = '#e5ca8b', sandD = '#c8a46a', sandL = '#fbe6b0', woodL = '#8a542f';
  const { scn, me, nearTo } = landHere(SALTPANS.name);
  // what the place remembers while it is looked at: Syrus just fetched away (goT), meat just bought (meatT)
  if (scn) { if (scn.openWas === true && f.taken) scn.goT = T; if (scn.usedWas === false && f.used) scn.meatT = T; }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const goU = scn && scn.goT !== undefined ? T - scn.goT : 99, meatU = scn && scn.meatT !== undefined ? T - scn.meatT : 99, work = night < 0.5 && SE !== 3 && !(wx.rain > 0.2);
  saltSea(E);
  R(0, 125, 590, 1, '#f5ffed'); R(0, 126, 590, 64, sand); for (let i = 0; i < 90; i++) R((i * 89 + 7) % 588, 128 + Math.round(wildHash(i, 7, 36) * 35), 3 + (i % 3), 1, i % 2 ? sandD : sandL);
  landLea(E, 130, 163, { seed: 81, flowers: false });
  landSnow(E, 127, 63);
  // Wind lifts the tips of the marram above the shingle.
  for (const [x, y] of [[5, 137], [21, 129], [44, 138], [77, 131], [570, 132], [582, 143]]) {
    landBlob(R, x, y, 13, 3, sandD); landBlob(R, x - sun * 3, y - 1, 9, 2, sandL);
    for (let j = -3; j <= 3; j++) {
      const a = x + j * 2, h = 4 + (x + j * 5) % 6;
      R(a, y - h, 1, h, j % 2 ? '#738340' : '#a09f48');
      R(a + Math.round(gust * Math.sin(2 * T + x + j)), y - h - 2, 1, 3, j % 2 ? '#b8b85c' : '#9e7e3e');
    }
  }
  E.bare(() => landKept(E, 'salt-track', 161, 29, saltTrack));
  landFoot(E, 163); E.wetOn(163);
  if (E.snow > 0.03) landSnow(E, 163, 27);
  saltBank(R, sun);
  saltPans(E, day);
  saltInlet(E);
  E.bare(() => {
    landCast(E, 100, 156, 26, 67, 0.78); landCast(E, 486, 160, 72, 81, 0.9);
    for (let i = 0; i < 5; i++) landCast(E, 264 + i * 22, 170, 16, 22, 1.1);
  });
  saltWheel(E);
  E.shut(147, 126, 473, 162);
  E.stands(164, { deep: 12 });
  saltHeap(R, 489, 164, 16, 18, sun); saltHeap(R, 476, 164, 12, 12, sun);
  E.stands();
  saltStore(E, f.syrus, E.snow > 0.3);
  saltVats(E, f.syrus, day);
  // One of the gulls comes down to an open vat when the cook has gone.
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => {
    [206, 334, 420].forEach((x, i) => {
      const vat = !f.syrus && i === 1;
      if (vat) E.stands(170, { open: true });
      saltGull(R, vat ? 294 : x, vat ? 148 : 125, Math.sin(T * 0.8 + i * 2) > 0.8);
      E.stands();
    });
  });
  const people = [];
  if (work) saltWork(E, people);
  // Syrus at his vats, with his ladle; tasting, when nobody is by; and, fetched away, packing his knives and going
  const sy = { staff: 1, tunic: '#e8e2d2', skin: '#d9a57c', hair: '#a89a88', bald: true };
  if (f.syrus) people.push([171, () => { const near = nearTo(388, 176, 80), d = near ? (me.x > 388 ? 1 : -1) : -1, u = (T * 0.25) % 1, taste = !near && u > 0.7, dip = !taste ? Math.round(Math.sin(T * 2.4) * 2) : 0;
    const lad = (P, x, y, w, h, c) => { h = Math.min(h, -23 - y); if (h > 0) P(x, y, w, h, c); };      // (what of his ladle is below the rim of the vat is in the vat)
    E.P(388, 171, d, Object.assign({ apron: '#b8a070' }, taste ? { hand: [3, -24], on: P => { P(5, -31, 1, 19, woodL); P(4, -33, 4, 3, '#8d9094'); } }
      : d < 0 ? { hand: [7, -30 + dip], far: [11, -29 + dip], on: P => { for (let q = 0; q < 19; q++) lad(P, 7 + q, -29 + Math.round(q * 0.22) + dip, 1, 2, woodL); lad(P, 24, -24 + dip, 4, 3, '#8d9094'); } }
      : { hand: [4, -22], on: P => { P(6, -33, 1, 19, woodL); P(5, -36, 4, 3, '#8d9094'); } }, sy));      // (his long ladle: down into the vat with both hands to it, up to his mouth, or upright beside him when he has turned from the vat to whoever has come)
    if (f.free) {
      R(402, 162, 6, 8, '#944424'); R(403, 160, 4, 10, '#d67938'); R(403, 159, 4, 2, '#311e1b');
      R(404, 163, 3, 4, '#f2ecd8'); R(405, 164, 1, 2, '#b33122');
    }
  }]);
  else if (goU < 7) people.push([176, () => { const u = goU / 7, gx = Math.round(388 - u * 420); E.P(gx, 176, -1, Object.assign({ moving: true, walk: T * 8, on: (P, A) => { P(-9, -22, 6, 8, '#8a6a3a'); A(-9, -22, 6, 1, '#a88a4a'); P(-6, -25, 1, 3, '#8d9094'); P(-8, -24, 1, 2, '#8d9094'); } }, sy)); }]);      // his roll of knives under his arm
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') for (let q = 0; q < 3; q++) { const fx = 536 + q * 18, fy = 174 + (q % 2) * 8; people.push([fy, () => E.P(fx, fy, -1, { tunic: ['#4a4a4a', '#5a3a2a', '#6a5a3a'][q], skin: TOWN_SKINS[q % 4], hair: '#2a1c14', item: q % 2 ? 'staff' : 'sword' })]); }
    else people.push([178, () => { E.P(564, 178, -1, townsman(4)); R(572, 171, 8, 7, '#c9b48a'); R(572, 171, 8, 1, '#e0cfa6'); }]);      // somebody by the store, waiting on the school
  }
  // meat bought: a side of it out of the store, cut up on a sack between them
  if (f.used) people.push([183, () => {
    R(470, 180, 14, 4, '#ba9462'); R(470, 180, 14, 2, '#f4d8a4'); R(471, 182, 12, 1, '#dcb77c');
    if (meatU > 1.5) {
      R(473, 177, 8, 3, '#913728'); R(473, 177, 8, 1, '#c97051'); R(476, 178, 3, 1, '#f1cb95');
      R(483, 178, 4, 1, '#c7d0ca');
      if (f.free || f.jar) {
        R(463, 175, 5, 7, '#923b25'); R(464, 173, 3, 8, '#db7e3e'); R(463, 173, 5, 1, '#5d3421'); R(463, 178, 5, 1, '#f3c276');
      }
    }
  }]);
  people.push(...landParty(E, { from: 0, mule: [40, 181], lanista: [110, 181],
    at: [[88, 180], [70, 187], [52, 181], [34, 188], [98, 189], [16, 184], [78, 173], [60, 172]], rest: f.used ? SALT_SEATS : null, sit: true,
    holds: () => (meatU > 1.5 ? { hand: [3, -14], on: (P, A) => { P(4, -17, 3, 4, '#8a4a3a'); A(4, -17, 3, 1, '#a85a48'); } } : null) }));
  E.byDepth(people);
  landShown(E, SALTPANS.name, f);
} };

// =====================================================================================================
// THE GIANT'S TABLE
// On the Barrow Downs: three stones and a roof, in heather, with the kerb of the cairn that once covered it lying
// round and a second chamber behind. A grave, once. Old Brica sets a supper on the flat of it every night for the
// giant, as her mother did. Who eats it is the story, and is seen: Buccio the Ox at his supper there after dark,
// and the bowl washed; or only a fox; or nothing set out at all.
// =====================================================================================================
const DOLMEN = { name: $t('lands.DOLMEN.name.the_giants_table') };
const DOLMEN_SEATS = [[372, 176, -1], [388, 184, -1], [356, 186, -1], [404, 176, -1], [420, 184, -1], [340, 178, -1], [436, 177, -1], [452, 185, -1]];      // (where each man sits to Brica's bread)
function dolmenFacts() {
  const { t, end, sites } = landStory(DOLMEN.name, 'giant');
  return { t, end, open: !t.done, sent: !t.done && t.step >= 1, fed: end === 'fed', oath: end === 'oath', taken: end === 'taken', brica: end !== 'taken', used: landUsed(DOLMEN.name),
    ...landFolk(sites) };
}
// A very big man: Buccio the Ox, standing to his supper or sat down against a stone.
function landGiant(R, x, y, d, o) {
  const skin = '#c98e62', skinD = '#a8744c', tunic = o.tunic || '#8a6a4a', tunicD = shade(tunic, 0.78), hair = '#6a5a4a', b = o.breath || 0;
  const put = ink => (a, b, w, h, c) => sprPut(x + 1 + (d > 0 ? a : -a - w), y + b, w, h, c, ink);
  const P = put(1), A = put(0);
  _spr.n = 0;
  if (o.sit) {
    // His back is against the stone. The hand that takes the bowl at the table is the one he lifts in greeting.
    const up = o.wave, face = { staff: 1, seed: 15, skin, hair, face: up ? 'up' : 'down' };
    R(x - 23, y - 1, 30, 2, 'rgba(0,0,0,.28)');
    P(5, -10, 10, 5, skinD); P(12, -9, 6, 8, skinD); P(15, -3, 7, 3, skinD);
    P(-5, -10, 14, 5, tunicD); P(2, -7, 8, 7, tunicD);
    P(-6, -24 + b, 13, 18 - b, tunic); P(-4, -26 + b, 9, 4, tunic);
    A(-6, -23 + b, 3, 16 - b, tunicD); A(-3, -25 + b, 7, 2, '#b59262');
    A(-6, -13, 13, 3, '#503626'); A(4, -13, 3, 3, '#ba8846');
    const head = brush => (a, h, w, ht, c) => brush(a + 1, h + 2 + b, w, ht, c);
    personHead(head(P), head(A), face, personKind(face));
    P(1, -25 + b, 4, 2, hair);
    P(4, -7, 8, 6, skin); P(9, -9, 6, 7, skin); P(12, -10, 5, 6, skin);
    P(14, -8, 4, 5, skin); P(16, -6, 4, 5, skin); P(18, -3, 5, 3, skin);
    A(5, -3, 7, 2, skinD); A(12, -5, 4, 1, skinD); A(17, -3, 2, 2, skinD);
    A(11, -7, 3, 1, '#eab383'); A(15, -8, 2, 1, '#f3bb88'); A(20, -3, 2, 1, '#f3bb88');
    P(-4, -22 + b, 7, 8, '#a57e53'); A(-4, -17 + b, 7, 2, tunicD);
    P(-2, -15 + b, 5, 8, skinD); P(1, -11 + b, 4, 4, skin);
    const hx = up ? 10 : 12, hy = (up ? -24 : -14) + b;
    for (let i = 0; i <= 10; i++) {
      const a = 2 + Math.round((hx - 2) * i / 10), h = Math.round((-11 + b) * (1 - i / 10) + hy * i / 10);
      P(a, h, 4, 4, skin); A(a, h + 3, 4, 1, skinD);
    }
    for (const i of [2, 5, 8]) {
      const a = 2 + Math.round((hx - 2) * i / 10), h = Math.round((-11 + b) * (1 - i / 10) + hy * i / 10);
      A(a, h, up ? 3 : 1, up ? 1 : 3, '#f3bf94');
    }
    if (up) {
      P(hx, hy - 5, 5, 7, skin); P(hx - 2, hy - 2, 2, 3, skin);
      A(hx, hy - 5, 4, 1, '#f3bb88'); A(hx + 4, hy - 4, 1, 4, skinD);
    }
    personLay(R);
    return;
  }
  // Standing, he is a head taller than the other men. His forearm and the three scars
  // on it rise with the bowl. His feet are bare, like the prints on the track.
  const sip = o.sip, hand = 12 - Math.round(4 * sip), high = -27 - Math.round(13 * sip);
  R(x - 8, y - 1, 19, 2, 'rgba(0,0,0,.3)');
  for (const a of [-5, 1]) {
    P(a < 0 ? a - 1 : a, -2, 5, 2, skin);
    P(a, -17, 4, 17, skin); A(a, -16, 1, 16, skinD); A(a, -16, 4, 3, skinD);
    A(a + 1, -10, 3, 1, '#e9ad76'); A(a + 2, -2, 2, 1, '#f3bb88');
  }
  P(-7, -37, 14, 23, tunic); P(-5, -39, 10, 3, tunic);
  A(-7, -37, 3, 22, tunicD); A(-4, -38, 7, 2, '#b59262'); A(5, -35, 2, 19, '#a68258');
  A(-7, -22, 14, 3, '#503626'); A(3, -22, 3, 3, '#ba8846'); A(-7, -16, 14, 1, '#68412f');
  const face = { staff: 1, seed: 15, hair, skin, face: sip > 0.8 ? 'up' : 'down' };
  const head = brush => (a, b, w, h, c) => brush(a + 2, b - 11, w, h, c);
  personHead(head(P), head(A), face, personKind(face));
  P(2, -38, 4, 2, hair); P(3, -37, 2, 2, hair);
  P(-3, -35, 6, 8, '#a57e53'); A(-3, -30, 6, 2, tunicD);
  P(-2, -28, 5, 5, skinD);
  for (let i = 0; i <= 10; i++) {
    const a = Math.round(hand * i / 10), b = -26 + Math.round((high + 26) * i / 10);
    P(a, b, 4, 4, skin); A(a, b + 3, 4, 1, skinD);
    if (i === 2 || i === 5 || i === 8) A(a, b, 1, 3, '#f3bf94');
  }
  P(hand - 3, high - 4, 10, 5, '#b2502d'); P(hand - 4, high - 5, 12, 2, '#e28b4a');
  A(hand - 3, high - 5, 10, 1, '#fff2d1'); A(hand - 3, high - 2, 10, 1, '#e8a54f');
  A(hand - 1, high - 1, 5, 2, skin);
  personLay(R);
}
LAND_SCENES[DOLMEN.name] = { key: 'land_dolmen', facts: dolmenFacts,
  // the turf before it, worn by everybody who has ever left bread
  walk: { top: 148, foot: 188, start: [130, 181],
    rest: f => (f.used && f.fed ? DOLMEN_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_old_woman_at_the'), box: [224, 126, 248, 166], at: [218, 172], mark: [236, 118], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [500, 130, 590, 188] : [536, 138, 560, 182], at: f.errand.kind === 'errand_fight' ? [486, 182] : [524, 182], mark: f.errand.kind === 'errand_fight' ? [530, 124] : [548, 132], go: () => landMeet(f.errand) });
    if (!f.tale && f.brica) out.push({ id: 'brica', name: $t('lands.spots.name.old_brica'), box: [224, 126, 248, 166], look: f.fed ? $t('lands.spots.look.twice_the_bread_and_no_onion_she') : f.oath ? $t('lands.spots.look.she_sets_it_out_as_she_always') : f.sent ? $t('lands.spots.look.she_points_east_with_her_chin_to') : $t('lands.spots.look.bread_cheese_an_onion_and_a_bowl') });
    out.push({ id: 'table', name: $t('lands.spots.name.the_table'), box: [262, 104, 352, 124], look: f.taken ? $t('lands.spots.look.a_bare_stone_there_is_an_old') : f.fed ? $t('lands.spots.look.the_bowl_is_washed_and_set_down') : $t('lands.spots.look.flat_enough_to_eat_off_and_as') });
    out.push({ id: 'chamber', name: $t('lands.spots.name.the_dark_under_it'), box: [278, 126, 336, 164], look: $t('lands.spots.look.a_grave_once_whoever_was_laid_in') });
    out.push({ id: 'kerb', name: $t('lands.spots.name.the_kerb_of_the_cairn'), box: [150, 158, 214, 168], look: $t('lands.spots.look.there_was_a_hill_of_stones_over') });
    if (f.sent) out.push({ id: 'prints', name: $t('lands.spots.name.the_prints'), box: [380, 162, 470, 172], at: [400, 176], look: $t('lands.spots.look.bare_feet_half_as_long_again_as') });
    out.push(landWayOut());
    return out;
  } };
// The barrows behind the table have their earth on them still. A path of paler turf
// comes over the shoulder of the last hill to the breach in the kerb.
function dolmenDowns(R, season, sun, snow, turf) {
  const far = ['#8da873', '#a6b262', '#b0a16d', '#92967b'][season], hollow = ['#698656', '#77874c', '#8e754d', '#767967'][season];
  const ground = { R, season, snow, bare: paint => paint() };
  for (let j = 0; j < 3; j++) {
    const edge = landWhite(ground, [far, shade(far, 1.04), shade(turf, 1.18)][j]), grass = landWhite(ground, [shade(far, 0.96), hollow, turf][j]);
    for (let x = 0; x < 590; x += 3) {
      const a = Math.min(3, 590 - x);
      const y = 97 + 10 * j + Math.round(6 * Math.sin(x * 0.016 + j * 2) + 3 * Math.sin(x * 0.032 + j * 0.8));
      R(x, y, a, 128 - y, grass); R(x, y, a, 1, edge);
      if (j && wildHash(x, j, 6572) < 0.48) R(x, y + 2, a, 1, edge);
    }
    if (!j) for (const [x, y, w, h] of [[128, 105, 34, 11], [169, 103, 19, 6], [494, 101, 45, 14], [533, 98, 17, 6]]) {
      landBlob(R, x, y, w, h, grass);
      landBlob(R, x - sun * 5, y - 2, w - 7, h - 2, edge);
      landBlob(R, x + sun * 6, y + 2, w - 6, h - 1, grass);
    }
  }
  landDowns(ground, turf, { seed: 3, to: 164, clear: [160, 452, 128], heath: false,
    walls: [[[0, 134], [110, 130], [150, 133]], [[110, 130], [136, 123]], [[462, 135], [520, 131], [590, 134]], [[520, 131], [540, 123]]] });
  landBlob(R, 306, 150, 151, 20, shade(turf, 0.76));
  landBlob(R, 306 - sun * 6, 147, 140, 18, turf);
  landBlob(R, 306 - sun * 14, 143, 103, 11, shade(turf, 1.09));
  for (let i = 0; i < 85; i++) {
    const a = wildHash(i, 1, 3520) * Math.PI * 2, r = Math.sqrt(wildHash(i, 2, 3520)), x = Math.round(306 + Math.cos(a) * 132 * r), y = Math.round(148 + Math.sin(a) * 15 * r);
    R(x, y, 3 + i % 3, 2, i % 2 ? '#8c8778' : '#6e6b54'); R(x, y - 1, 2 + i % 3, 1, '#c9c39f');
  }
  for (let i = 0; i < 25; i++) {
    const x = 10 + (i * 113) % 570, y = 123 + (i * 17) % 22;
    if (x < 236 || x > 378) dolmenHeath(R, x, y, 8 + i % 12, 3, season, 0);
  }
}
// The bells of the heather open from the foot of each spray. The taller shoots move in
// the wind. In winter there are only the stems and the snow caught between them.
function dolmenHeath(R, x, y, w, h, season, sway) {
  const green = ['#4c6739', '#485734', '#73513e', '#514736'][season], tips = ['#879c54', '#786042', '#b67347', '#8a7656'][season];
  const bloom = ['#9b628d', '#a35194', '#8a5058', null][season], light = ['#db9ebe', '#f39bcd', '#db8876'][season];
  R(x - w, y - 1, w * 2, 2, '#464630');
  for (let i = -w + 1; i < w; i += 2) {
    const k = wildHash(x + i * 71, y * 31, 6492), len = 2 + Math.round((1 - i * i / (w * w)) * h * (0.24 + k * 0.97));
    const a = x + i, b = y - len;
    R(a - 1, b, 3, len, green); R(a, b - 1, 2, 2, tips);
    if (season === 3) {
      R(a, b - 2, 1, len, tips);
      if (i % 3) R(a, b + 2, 2, 1, '#b0a087');
      if (k > 0.3 && sway === 0) R(a - 1, b - 1, 3, 1, '#bab3a6');
    } else if (k > 0.3) R(a, b + 2, 1, 2, tips);
    if (bloom && k > (season === 1 ? 0.1 : 0.34)) {
      const tip = a + sway;
      R(tip, b - 3, 1, 4, bloom); R(tip - 1, b - 1, 3, 1, bloom);
      R(tip, b - 3, 1, 1, light); R(tip - 1, b, 1, 1, light);
    }
  }
}
function dolmenKerb(E, sun, snow) {
  const { R, T, season } = E, gust = E.wx.gust || 0;
  const pal = ['#e5dcc3', '#b5ae99', '#968d7c', '#736854', '#4f4a42'];
  for (let q = 0; q < 26; q++) {
    const a = q * Math.PI / 13, x = Math.round(306 + Math.cos(a) * 150), foot = Math.round(156 + Math.sin(a) * 12);
    if (Math.sin(a) > 0.59 || Math.abs(x - 413) < 22 && foot < 149) continue;
    const w = 12 + (q * 7) % 9, h = 6 + (q * 3) % 5;
    E.stands(foot, { open: true });
    R(x - 10, foot - 1, 22, 2, 'rgba(23,20,16,.25)');
    landRock(R, x, foot, w, h, pal, q + 40, sun);
    if (snow) R(x - 4, foot - h + 1, 9, 2, '#e7edea');
    R(x - sun * 3, foot - 4, 3, 1, '#879041');
  }
  for (const [x, y, w, h] of [[21, 152, 20, 8], [56, 162, 24, 9], [106, 158, 25, 7], [136, 156, 15, 12], [175, 160, 14, 8], [203, 163, 15, 9],
    [254, 155, 12, 7], [365, 157, 12, 7], [392, 161, 18, 6], [445, 163, 18, 7], [478, 154, 17, 10], [514, 159, 23, 12], [567, 155, 22, 10]]) {
    E.stands(y, { open: true });
    dolmenHeath(R, x, y, w, h, season, Math.round(Math.sin(T * 1.9 + x) * (0.5 + gust)));
    if (snow) for (let i = -w + 3; i < w - 2; i += 5) {
      const a = Math.round((1 - i * i / (w * w)) * h * 0.56);
      R(x + i, y - a - 1, 4, 2, '#ccd4da');
      R(x + i, y - a - 1, 3, 1, '#f2f6f3');
    }
  }
  E.stands();
}
// Heel, ball and toes. The stride goes east and the toes of either foot turn out a little.
function dolmenPath(R, turf, prints) {
  const dust = mixHex(turf, '#d4b783', 0.66), verge = mixHex(dust, turf, 0.5);
  for (let i = 0; i < 26; i++) {
    const w = 32 + Math.round(i * 2.8 + Math.sin(i * 0.55) * 4), x = 306 - Math.round(i * 1.2);
    R(x - w - 9, 164 + i, w * 2 + 18, 1, verge);
    R(x - w, 164 + i, w * 2, 1, dust);
  }
  for (let i = 0; i < 138; i++) {
    const y = Math.floor(wildHash(i, 3, 6312) * 25), w = 29 + 3 * y;
    const x = 306 - y + Math.round((wildHash(i, 4, 6312) * 2 - 1) * w);
    R(x, 165 + y, 1 + i % 4, 1, i % 3 ? '#9e8756' : '#d3bd82');
    if (i % 7 === 0) R(x, 164 + y, 3, 1, '#cec197');
  }
  if (!prints) return;
  for (let q = 0; q < 9; q++) {
    const x = 372 + q * 25, y = 169 + (q % 2) * 5, d = q % 2 ? 1 : -1;
    const clay = 'rgba(75,56,36,.64)';
    R(x - 1, y + 1, 12, 4, 'rgba(203,180,116,.55)');
    R(x, y + 1, 4, 3, clay); R(x + 4, y + 1 + d, 2, 2, clay);
    R(x + 6, y, 4, 4, clay); R(x + 11, y + 1 - d, 2, 2, clay); R(x + 11, y + 1 + d, 1, 1, clay); R(x + 10, y + 1 + 2 * d, 1, 1, clay);
  }
}
// The slab is worn smooth where the bowl stands. The front edge has split in shelves
// along the grain. Three cups cut in that edge have outlasted the men who made them.
const DOLMEN_ROCK = ['#e1d5b4', '#b2aa92', '#777671', '#4e4b4d'];
function dolmenRoof(R, sun, snow) {
  const [light, stone, dark, deep] = DOLMEN_ROCK;
  for (let i = 0; i < 33; i++) {
    const y = 92 + i, end = i < 7 ? (7 - i) * 3 : i > 24 ? (i - 24) * 4 : 0;
    const left = 238 + end + Math.round(wildHash(i >> 1, 0, 6101) * 3);
    const right = 378 - end - Math.round(wildHash(i >> 1, 1, 6101) * 4);
    const w = right - left, lip = i < 10 ? 4 : 12 + (i >> 1) % 4;
    R(left, y, w, 1, i < 10 ? '#cac3a9' : i < 22 ? stone : i < 26 ? dark : deep);
    R(sun > 0 ? left : right - lip, y, lip, 1, i < 23 ? light : dark);
    R(sun > 0 ? right - lip : left, y, lip, 1, i < 9 ? stone : i < 21 ? '#858074' : deep);
  }
  for (let i = 0; i < 31; i++) {
    const x = 246 + i * 4, k = wildHash(i, 1, 6154), len = 1 + Math.round(4 * k);
    R(x, 101, 4, 2 + len, light); R(x, 103 + len, 4, 1, '#958d77');
    R(x, 115 - len, 4, len, '#928b7c'); R(x, 115, 4, 1, '#675f58');
    if (i > 3 && i < 27) R(x, 118, 4, len, '#635e5c');
    if (i > 1 && i < 29) {
      R(x, 92, 4, len, snow ? '#e9eff9' : light);
      if (i % 4 === 0) R(x, 94 + len, 5, 1, stone);
    }
  }
  for (const [x, y, d] of [[261, 99, 1], [284, 106, -1], [324, 101, 1], [358, 99, -1]]) {
    for (let q = 0; q < 17; q++) {
      const a = x + d * (Math.floor(q / 2) - (q > 6 ? 3 : 0));
      R(a, y + q, 1, 1, deep);
      if (q < 10) R(a - sun, y + q, 1, 1, light);
    }
  }
  for (let i = 0; i < 62; i++) {
    const x = 248 + Math.round(wildHash(i, 1, 6160) * 117), y = 104 + Math.round(wildHash(i, 2, 6160) * 11);
    R(x, y, 1 + i % 3, 1, i % 3 ? dark : '#dfd0a4');
  }
  for (const [x, y] of [[249, 103], [265, 108], [287, 114], [334, 111], [365, 105]]) {
    R(x - 3, y, 8, 3, '#747637'); R(x - 1, y - 1, 4, 5, '#8b943f');
    R(x - 3, y, 5, 1, '#bfba59'); R(x + 1, y - 2, 2, 2, '#c5bc70'); R(x + 5, y + 4, 2, 1, '#717639');
  }
  for (const x of [276, 306, 347]) {
    for (let i = -3; i <= 3; i++) {
      const w = 5 - Math.max(0, Math.abs(i) - 1);
      R(x - w, 110 + i, w * 2, 1, i < 0 ? dark : light);
      if (Math.abs(i) < 3) R(x - w + 1, 110 + i, w * 2 - 2, 1, stone);
    }
    R(x - 2, 109, 4, 2, deep); R(x - 1, 111, 2, 1, light);
  }
  // The old ring in the stone shows through when there is no bowl to cover it.
  for (const y of [95, 99]) R(307, y, 12, 1, '#827155');
  for (const x of [305, 319]) R(x, 96, 2, 3, '#827155');
  if (snow) {
    R(242, 100, 22, 3, '#e4edf6'); R(350, 99, 22, 4, '#ecf1f5');
    for (const x of [246, 251, 262, 355, 364, 368]) R(x, 102, 2, x % 5 + 1, '#c8d8e2');
  }
}
function dolmenPier(R, x, w, d, sun, snow) {
  const [light, stone, dark, deep] = DOLMEN_ROCK;
  landStone(R, x, 119, w, 45, DOLMEN_ROCK, d > 0 ? 34 : 35, sun, { lean: d * 3, taper: 1 });
  for (let i = 0; i < 36; i++) {
    const a = x + Math.round(w / 2) + d * (Math.floor((36 - i) / 9) + Math.floor(Math.sin(i * 0.32) * 2));
    R(a, 124 + i, 3, 1, i < 6 ? deep : dark); R(a - sun * 2, 124 + i, 2, 1, i < 6 ? dark : light);
    if (i < 5) R(x + 3, 124 + i, w - 5, 1, i < 2 ? deep : dark);
  }
  for (let i = 0; i < 14; i++) {
    const a = x + 1 + Math.round(wildHash(i, x, 6250) * (w - 5)), y = 157 + (i * 3) % 6;
    R(a, y - 1, 3, 2, i % 3 === 0 ? '#4d572f' : '#80833b');
    R(a, y - 2, 2, 1, snow ? '#dae7eb' : '#abab53');
    if (i % 4 === 0) R(a, y - 6, 2, 1, stone);
  }
  R(x, 162, w, 2, '#555445');
}
function dolmenVault(E, dark, snow) {
  const { R, T } = E, sun = sceneSun;
  // The smaller chamber still has its capstone and some of the mound at its back.
  landCast(E, 394, 148, 42, 32);
  E.stands(148);
  R(403, 125, 23, 23, '#363332'); R(409, 127, 12, 20, '#201e1e');
  for (const x of [397, 422]) landStone(R, x, 124, 11, 24, DOLMEN_ROCK, x, sun, { lean: x < 410 ? 2 : -2 });
  landStone(R, 385, 112, 60, 14, DOLMEN_ROCK, 33, sun, { flat: true });
  for (let q = 0; q < 8; q++) {
    const x = 388 + q * 7, y = 116 + q % 4;
    R(x, y, 2 + q % 3, 1, q % 2 ? '#77823e' : '#726d5a'); R(x + 1, y - 1, 2, 1, '#dcd5af');
  }
  R(394, 124, 42, 2, '#4c4948'); R(398, 146, 34, 2, '#66654e');
  if (snow) R(389, 112, 51, 2, '#e4edf6');
  E.stands();
  // The rear stone shows through the opening. There is the faintest movement of light
  // on the walls either side of it after dark.
  E.stands(164, { deep: 16 });
  R(280, 119, 57, 45, '#1c1a1d'); R(285, 123, 46, 40, '#302c2c');
  for (let i = 0; i < 7; i++) {
    R(285 + i, 124 + 4 * i, 46 - i * 2, 4, i % 2 ? '#292628' : '#232023');
    R(285 + i, 158 - i, 46 - i * 2, 1, i % 2 ? '#4b4239' : '#403935');
  }
  R(300, 121, 14, 37, '#474242'); R(300, 121, 3, 36, '#686154'); R(311, 125, 3, 32, '#353032');
  R(301, 142, 3, 12, '#5a5247'); R(306, 131, 1, 8, '#342f30');
  if (dark) landFaint(E, landAfter(E.sky.night, 0.45), () => {
    for (const side of [-1, 1]) {
      const x = side < 0 ? 295 : 320, y = 143 + Math.round(Math.sin(T * 1.3 + side) * 4);
      landBlob(R, x, y, 6, 12, 'rgba(132,170,225,.09)'); landBlob(R, x, y + 1, 3, 7, 'rgba(153,191,223,.1)');
    }
  });
  dolmenPier(R, 268, 22, 1, sun, snow); dolmenPier(R, 326, 22, -1, sun, snow);
  if (sceneKeeps(E.ctx())) landKept(E, 'dolmen-roof|' + sun + '|' + snow, 92, 33, put => dolmenRoof(put, sun, snow));
  else dolmenRoof(R, sun, snow);
}
// A scored round loaf. The one left by the school is on the near end, by the crow.
function dolmenLoaf(R, x, y) {
  R(x - 7, y - 1, 14, 2, '#754026'); R(x - 7, y - 4, 14, 3, '#aa5427');
  R(x - 6, y - 6, 12, 4, '#d88b39'); R(x - 4, y - 7, 8, 2, '#f2b956');
  for (const a of [-4, 0, 4]) {
    R(x + a, y - 6, 1, 3, '#965026'); R(x + a - 1, y - 6, 1, 3, '#ffe09a');
  }
  R(x - 5, y - 2, 3, 1, '#cf7632');
}
function dolmenSupper(R, f, dark, leftU) {
  const y = 97;
  if (!f.brica) return;
  R(305, y, 16, 2, '#6a5444');
  if (f.fed && dark) {
    // Washed and set back upside down.
    R(306, y - 3, 14, 4, '#833c25'); R(308, y - 5, 10, 4, '#c36139');
    R(309, y - 6, 8, 2, '#8b4426'); R(309, y - 6, 8, 1, '#de8e52'); R(307, y - 2, 12, 1, '#ecaf66');
    return;
  }
  // The earthen bowl with a pale band fired into it, full to the lip with milk.
  R(308, y - 4, 10, 5, '#883d25'); R(306, y - 6, 14, 5, '#ae4928'); R(307, y - 4, 12, 1, '#f6b765');
  R(305, y - 7, 16, 3, '#643121'); R(306, y - 8, 14, 3, '#cc6533');
  R(307, y - 7, 12, 2, '#fffbe7'); R(309, y - 8, 8, 1, '#e0ecf5');
  dolmenLoaf(R, 293, y);
  R(325, y - 4, 10, 5, '#a87025'); R(325, y - 5, 10, 4, '#f7ca50');
  R(329, y - 7, 6, 3, '#ffe68a'); R(327, y - 6, 3, 1, '#fff3bb'); R(331, y - 4, 2, 2, '#d79b35');
  if (f.fed) dolmenLoaf(R, 346, y);
  else {
    R(340, y - 5, 8, 5, '#783e51'); R(341, y - 6, 6, 6, '#b5607a');
    R(342, y - 5, 2, 4, '#f2a9ae'); R(343, y - 8, 3, 3, '#b58670');
    R(344, y - 11, 1, 4, '#6e8131'); R(345, y - 10, 2, 2, '#47652f');
  }
  if (leftU < 99 && !f.fed) dolmenLoaf(R, 275, y);
}
// The crow sidles up to the offering, pecks at the crust, then takes wing when approached.
function dolmenCrow(E, shy, peck) {
  const { R, T } = E, ink = '#211b22', wing = '#383440';
  if (shy) {
    const u = (T * 0.4) % 1, x = Math.round(360 + u * 60), y = Math.round(83 - u * 30);
    R(x - 3, y, 9, 2, ink); R(x + 4, y - 1, 3, 2, ink);
    for (let i = 0; i < 4; i++) R(x - i, y + Math.round(Math.sin(T * 14) * i), 4, 2, wing);
    return;
  }
  const x = peck ? 260 : 254 + Math.floor(T * 0.5) % 3 * 4, dip = Math.sin(T * (peck ? 6 : 2)) > 0.6;
  const head = dip ? 89 : 84;
  R(x, 93, 1, 5, ink); R(x + 3, 93, 1, 5, ink); R(x - 7, 88, 6, 2, ink); R(x - 5, 89, 9, 4, ink);
  R(x - 3, 87, 9, 7, ink); R(x - 3, 88, 6, 4, wing); R(x - 3, 88, 4, 1, '#5d586a'); R(x - 1, 91, 2, 1, ink);
  R(x + 3, head, 5, 5, ink); R(x + 4, head - 1, 3, 2, ink); R(x + 6, head + 1, 1, 1, '#ebd7ad');
  R(x + 8, head + 2, 3, 1, '#443331'); R(x + 8, head + 3, 2, 1, '#775b40');
  if (dip && peck) R(x + 11, head + 3, 1, 1, '#ffe49b');
}
function dolmenKestrel(R, T) {
  const x = 460 + Math.round(Math.sin(T * 0.3) * 20), y = 58 + Math.round(Math.sin(T * 0.7) * 3), beat = Math.round(Math.sin(T * 16));
  R(x - 1, y - 2, 4, 5, '#633e2e'); R(x, y - 1, 2, 3, '#cf9056');
  R(x - 1, y + 3, 4, 2, '#af7043'); R(x - 1, y + 5, 4, 1, '#483436');
  for (const d of [-1, 1]) {
    R(x + 4 * d - 2, y - 1, 5, 2, '#88462b');
    R(x + 7 * d - 1, y - 2 + beat, 3, 2, '#6a4033'); R(x + 9 * d, y - 2 + beat * 2, 2, 1, '#392831');
  }
}
PLACE_SCENES.land_dolmen = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = dolmenFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const turf = ['#82974b', '#8c9546', '#978349', '#797962'][SE], turfD = shade(turf, 0.82), turfL = shade(turf, 1.14), snow = E.snow > 0.3;
  const { scn, me, nearTo } = landHere(DOLMEN.name);
  // what the place remembers while it is looked at: bread just left on it (leftT)
  if (scn && scn.usedWas === false && f.used) scn.leftT = T;
  if (scn) scn.usedWas = !!f.used;
  const leftU = scn && scn.leftT !== undefined ? T - scn.leftT : 99, dark = night > 0.45;
  const downs = put => dolmenDowns(put, SE, sun, E.snow, turf);
  if (sceneKeeps(ctx)) landKept(E, 'dolmen-downs|' + SE + '|' + sun + '|' + (E.snow > 0.03 ? Math.round(72 * E.snow) : 0), 80, 110, downs);
  else E.bare(() => downs(R));
  for (let i = 0; i < 30; i++) { const gx = (i * 197 + 5) % 586, gy = 136 + Math.round(wildHash(i, 9, 28) * 27), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); E.stands(gy + 1, { open: true }); R(gx, gy - 4, 1, 5, turfD); R(gx + 2 + sw, gy - 6, 1, 7, turfL); } E.stands();      // (grass: he walks through it, and is behind the tuft he has passed)
  landAir(E, 122, { to: 164 });
  E.wet(122);
  landSnow(E, 122, 68);
  landThorn(E, 86, 147, 42, 8);      // a thorn, bent the way the wind goes
  dolmenKerb(E, sun, snow);
  landTurf(E, 164, turf, { flowers: false });
  E.bare(() => {
    dolmenPath(R, turf, f.sent || f.fed);
    for (const x of [14, 39, 184, 528, 556, 579]) dolmenHeath(R, x, 188, 13, 5 + x % 3, SE, 0);
    landCast(E, 264, 164, 92, 72); R(262, 164, 96, 3, 'rgba(0,0,0,.22)');
  });
  E.wetOn(164);
  if (E.snow > 0.03) landSnow(E, 164, 26);
  dolmenVault(E, dark, snow);
  dolmenSupper(R, f, dark, leftU);
  E.stands();
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => dolmenCrow(E, nearTo(310, 172, 70), leftU > 3 && leftU < 99 && !f.fed));
  if (night < 0.4 && !(wx.rain > 0.3)) landFaint(E, landBy(night, 0.4), () => dolmenKestrel(R, T));
  // ---- whoever is here ----
  const people = [], br = { tunic: '#8a5264', hair: '#d8d4cc', skin: '#c9a080', shawl: '#4a4056' };
  // old Brica: setting it out, a hand up to the table; or sat by with her basket; and her stick
  if (f.brica && !(f.fed && dark)) people.push([166, () => landFaint(E, f.fed ? landBy(night, 0.45) : 1, () => { const near = nearTo(236, 172, 90), d = near ? (me.x > 236 ? 1 : -1) : 1, setting = !near && (f.open || f.oath) && !f.sent, reach = setting && Math.sin(T * 0.9) > 0.2;
    landLady(E, 238, 166, d, { ...br, hand: reach ? [7, -40] : undefined, on: (P, A) => {
      A(-4, -26, 1, 9, '#796780'); A(-2, -27, 2, 2, '#e1ae50');
    } });
    R(238 - d * 7, 140, 1, 26, '#6b4f2c');
    R(222, 158, 10, 8, '#8c562a'); R(223, 159, 8, 6, '#c68943');
    for (let i = 0; i < 3; i++) R(223, 159 + i * 2, 8, 1, '#dfa858');
    R(223, 154, 1, 5, '#80502a'); R(230, 154, 1, 5, '#80502a'); R(224, 153, 6, 1, '#80502a');
    R(224, 155, 6, 3, '#e8aa53'); R(225, 155, 2, 2, '#ffe49c'); R(222, 158, 10, 1, '#724425');
  })]);
  // Buccio at supper, only after dark.
  if (f.fed && dark) people.push([167, () => landFaint(E, landAfter(night, 0.45), () => {
    const sip = Math.max(0, Math.min(1, 0.4 + Math.sin(T * 1.4)));
    landGiant(R, 322, 167, -1, { sip });
  })]);
  // or, if he went to the sand, a fox
  if (f.oath && night > 0.2) people.push([168, () => landFaint(E, landAfter(night, 0.2), () => { if (!nearTo(346, 174, 80)) E.animal('fox', 346, 168, 1, { seed: 1, low: Math.sin(T * 3) > 0.2 ? 3 : 0, open: true }); }), { open: true }]);      // (it is gone before anybody is near enough to be in its way)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { for (let q = 0; q < 3; q++) { const bx = 528 + q * 22, by = 176 + (q % 2) * 8, hk = (Math.sin(T * 2 + q) > 0.5) ? 1 : 0; E.at(by, () => { R(bx - 9, by - 10, 16, 7, '#6a6a66'); R(bx - 9, by - 10, 16, 1, '#8a8a84'); R(bx - 8, by - 3, 2, 4, '#4a4a48'); R(bx + 4, by - 3, 2, 4, '#4a4a48'); R(bx - 15, by - 13 - hk, 7, 6, '#6a6a66'); R(bx - 15, by - 15 - hk, 2, 2, '#4a4a48'); R(bx - 11, by - 15 - hk, 2, 2, '#4a4a48'); R(bx - 14, by - 11 - hk, 1, 1, '#e8c040'); R(bx + 7, by - 12, 4, 2, '#6a6a66'); }); } }]);      // what has denned in the second chamber: grey, and watching (each stands on its own ground)
    else people.push([178, () => { E.P(548, 178, -1, Object.assign({ item: 'staff' }, townsman(6))); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [44, 181], lanista: [130, 181],
    at: [[108, 180], [90, 187], [72, 181], [54, 188], [118, 189], [36, 184], [98, 173], [80, 172]], rest: f.used && f.fed ? DOLMEN_SEATS : null, sit: true,
    holds: () => ({ hand: [3, -14], on: (P, A) => { P(4, -16, 4, 3, '#c9a05a'); A(4, -16, 4, 1, '#e0c080'); } }) }));
  E.byDepth(people);
  landShown(E, DOLMEN.name, f);
} };

// =====================================================================================================
// THE RING OF STONES
// On the Barrow Downs, an hour east of the table: a ring you could lose a cart in, raised before the legions came,
// one lintel still up on its two tallest stones and an altar stone in the middle that somebody still leaves flowers
// on. An old man walks the round of it. It is stood inside: the far half of the ring behind, the near half at the
// bottom of the picture. Buccio the Ox sits against the tallest stone once he has been tracked here, and after, if
// he was left in peace. Nothing has ever troubled anybody who slept inside it.
// =====================================================================================================
const STONE_RING = { name: $t('lands.STONE_RING.name.the_ring_of_stones') };
const RING_BEDS = [[214, 172, 1], [236, 182, 1], [192, 183, 1], [356, 172, -1], [334, 182, -1], [378, 183, -1], [170, 173, 1], [258, 172, 1]];      // (where round the fire each man sleeps)
function ringFacts() {
  const { t, end, sites } = landStory(STONE_RING.name, 'giant');
  return { t, end, open: !t.done, fed: end === 'fed', oath: end === 'oath', taken: end === 'taken', buccio: (!t.done && t.step >= 1) || end === 'fed', used: landUsed(STONE_RING.name),
    ...landFolk(sites) };
}
LAND_SCENES[STONE_RING.name] = { key: 'land_ring', facts: ringFacts,
  // the ground inside it, trodden
  walk: { top: 146, foot: 186, start: [120, 180],
    rest: f => (f.used ? RING_BEDS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_man_against_the'), box: [410, 126, 448, 168], at: [392, 174], mark: [428, 116], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [506, 132, 590, 186] : [536, 138, 560, 182], at: f.errand.kind === 'errand_fight' ? [492, 180] : [524, 180], mark: f.errand.kind === 'errand_fight' ? [540, 126] : [548, 132], go: () => landMeet(f.errand) });
    if (!f.tale && f.buccio) out.push({ id: 'buccio', name: $t('lands.spots.name.buccio_the_ox'), box: [410, 126, 448, 168], look: $t('lands.spots.look.he_lifts_a_hand_as_big_as_a') });
    out.push({ id: 'tall', name: $t('lands.spots.name.the_tall_stones'), box: [404, 62, 470, 124], look: f.oath ? $t('lands.spots.look.there_is_a_bed_of_bracken_behind') : f.taken ? $t('lands.spots.look.a_bed_of_bracken_behind_the') : $t('lands.spots.look.two_of_them_with_the_last_lintel') });
    out.push({ id: 'altar', name: $t('lands.spots.name.the_altar_stone'), box: [276, 148, 328, 164], look: $t('lands.spots.look.flat_and_worn_in_the_middle') });
    out.push({ id: 'oldman', name: $t('lands.spots.name.the_old_man'), box: [90, 110, 250, 126], at: [170, 168], look: $t('lands.spots.look.he_walks_the_round_of_it_sunwise') });
    out.push(landWayOut());
    return out;
  } };
// The turf was cut away in a circle and piled on the outside. The old man's path is the pale line on its inner lip.
const RING_FAR = [[50, 150, 15, 38, 0], [98, 144, 14, 43, 5], [150, 140, 16, 54, -2], [206, 138, 14, 40, -6], [260, 137, 14, 33, 2],
  [328, 137, 15, 47, 0], [376, 139, 14, 39, 5], [484, 146, 15, 45, 1], [532, 152, 15, 38, -6]];
function ringDowns(R, turf, sun, snow) {
  const dark = shade(turf, 0.77), pale = shade(turf, 1.14), lit = shade(turf, 1.28);
  const hollow = shade(turf, 0.88), earth = mixHex(turf, '#cea776', 0.42), chalk = mixHex(turf, '#eddaab', 0.57);
  R(0, 122, 590, 68, turf);
  for (let i = 0; i < 148; i++) {
    const x = i * 4, y = 121 + Math.round(4 * Math.sin(x * 0.045) + 2 * Math.sin(x * 0.014));
    R(x, y, 4, 8, pale); R(x, y, 4, 1, lit); R(x, y + 8, 4, 2, dark);
    if (snow > 0.03 && y < 122) R(x, y, 4, 122 - y, landWhite({ snow }, pale));
  }
  // The barrows stand on the skyline behind it.
  for (const [x, y, w, h] of [[72, 122, 48, 12], [124, 123, 27, 8], [364, 122, 48, 9], [550, 123, 62, 14]]) {
    landBlob(R, x, y, w, h, landWhite({ snow }, dark));
    landBlob(R, x - sun * 4, y - 1, w - 5, h - 1, landWhite({ snow }, turf));
    for (let j = 0; j < 4; j++) {
      const a = Math.round(w * (0.32 + j * 0.12));
      R(x - sun * 3 - a, y - h + j, a * 2, 1, landWhite({ snow }, j ? pale : lit));
    }
    R(x - w, y + 1, w * 2, h, dark); R(x - w - 2, y + 3, w * 2 + 4, h, turf);
    for (let j = 0; j < w; j++) {
      const a = x - w + j * 2, b = y + Math.round(2 * Math.sin(j * 0.13)) - Math.round(h * Math.sin(Math.PI * j / w) * 0.44);
      R(a, b, 2, 4, landWhite({ snow }, dark)); R(a, b, 2, 1, landWhite({ snow }, pale));
      if (j % 3) R(a, b + 5, 2, 1, dark);
    }
  }
  for (let i = 0; i < 250; i++) {
    const x = i * 71 % 585, y = 127 + i * 41 % 35;
    R(x, y, 3 + i % 6, 1, i % 3 ? dark : pale);
  }
  for (let x = 16; x < 576; x += 4) {
    const u = (x - 296) / 280, y = 159 - Math.round(31 * Math.sqrt(1 - u * u)), h = 4 + Math.round(wildHash(x, 2, 415) * 2);
    R(x, y - h, 4, h, pale); R(x, y - h, 4, 1, lit);
    R(x, y, 4, 5, dark); R(x, y + 3, 4, 3, hollow);
    R(x, y + 7, 4, 4, earth); R(x, y + 8, 4, 2, chalk);
    if (x % 12) R(x + 1, y + 7 + x % 5, 2, 1, pale);
    if (x % 16) R(x + 1, y - h - 2, 1, 3, y - h <= 123 ? landWhite({ snow }, pale) : pale);
  }
  for (let i = 0; i < 22; i++) {
    const x = 13 + i * 79 % 562, y = 151 + i * 17 % 12;
    R(x, y, 8, 1, dark); R(x + 3, y - 2, 1, 3, pale); R(x + 5, y - 1, 2, 1, lit);
  }
}
// Every upright has a broken shoulder and a side in shadow. Only the two carrying the lintel have level heads.
const RING_FLINT = ['#e4d9b9', '#b7ac92', '#837d73', '#54515a'];
function ringPost(R, x, foot, w, h, lean, sun, snow) {
  const high = h > 70, y = foot - h, H = (a, b) => wildHash(a, b, x + 761);
  const [light, stone, dim, deep] = RING_FLINT, moss = ['#64703a', '#89924d', '#b8b763'];
  const crown = high ? 0 : 3 + x % 5, cut = x % 3 ? 1 : -1;
  const side = (a, b, ww, ht, col) => R(sun > 0 ? a : 2 * x + w - a - ww, b, ww, ht, col);
  // Wide planes, with a notch out of one edge and a chipped face below the break.
  for (let j = 0; j < h;) {
    const n = Math.min(h - j, j < crown + 2 ? 1 : 3 + j % 4), shift = Math.round(lean * (1 - j / h));
    const nick = Math.max(0, 2 - Math.floor(Math.abs(j - Math.floor(h * (0.33 + H(3, 2) * 0.4))) / 3));
    const narrow = Math.max(0, crown - j), wide = j + n >= h - 3 ? 0 : 1 + Math.floor(H(j, 4) * 2);
    const left = x + shift - wide + (cut > 0 ? narrow + nick : 0), right = x + w + shift + wide - (cut < 0 ? narrow + nick : 0);
    const e = Math.max(2, Math.round((right - left) * (0.2 + H(j >> 3, 2) * 0.12))), a = sun > 0 ? left : 2 * x + w - right;
    R(left, y + j, right - left, n, j < 2 ? light : j > h - 8 ? dim : stone);
    side(a, y + j, e - 1, n, j > h - 8 ? stone : light);
    side(a + right - left - e, y + j, e, n, j < 2 ? stone : dim);
    side(a + right - left - 2, y + j, 2, n, deep);
    j += n;
  }
  const top = x + lean, mid = top + (w >> 1);
  if (!high) {
    const a = top + (cut > 0 ? crown : 0);
    R(a, y - 1, w - crown, 2, snow > 0.18 ? '#edf2f7' : light);
    if (snow > 0.18) R(a + 1, y + 1, w - crown - 2, 2, '#c4d3df');
    else if (x % 3) { R(a + 1, y - 2, 5, 2, moss[1]); R(a + 3, y - 2, 3, 1, moss[2]); }
  } else {
    R(x, y, w, 4, deep); R(x + 2, y + 4, w - 4, 2, dim);
  }
  for (let j = 0; j < h / 3; j++) {
    const b = 9 + Math.floor(H(j, 6) * (h - 17)), a = mid - Math.round(lean * b / h) - 4 + Math.floor(H(j, 1) * 8);
    R(a, y + b, 1 + j % 2, 1 + j % 3, j % 4 === 0 ? light : dim);
    if (j % 5 === 2) R(a + 1, y + b, 2, 1, '#d1a854');
  }
  // A vein in some stones, in others a little gold lichen.
  for (let j = 0; j < (high ? 4 : 1); j++) {
    const b = high ? 10 + j * 18 : crown + 2, a = mid - Math.round(lean * b / h);
    const step = H(j, 7) > 0.5 ? 1 : -1;
    if ((x + j) % 4 < 2) {
      for (let k = 0; k < 5; k++) {
        const xx = a + (k - 2) * step, yy = y + b + k * 2 + Math.round(H(k, 5));
        R(xx, yy, 1, 3, k === 2 ? deep : dim); R(xx - step, yy + 2, 1, 2, light);
      }
    } else {
      R(a - 4, y + b + 2, 6, 2, '#968951'); R(a - 2, y + b + 1, 2, 4, '#c59e46');
      R(a, y + b + 1, 3, 1, '#ddbc71'); R(a + 3, y + b + 4, 1, 2, '#9c934f');
    }
  }
  for (let j = 0; j < w; j++) {
    const n = 2 + Math.round(H(j, 3) * (j < 4 ? 5 : 3));
    R(x + j, foot - n, 1, n, moss[j % 2]); R(x + j, foot - n, 1, 1, moss[2]);
  }
  R(x - 1, foot - 3, 2, 3, moss[0]); R(x + w - 1, foot - 3, 2, 3, moss[1]);
}
// The last lintel, darker underneath. You can see the cups cut round a hollow in the middle of it.
function ringLintel(R, sun, snow) {
  const [light, stone, dim, deep] = RING_FLINT;
  R(403, 58, 71, 12, dim); R(405, 56, 67, 16, dim); R(406, 55, 63, 2, light);
  R(403, 58, 69, 9, stone); R(405, 57, 65, 2, light); R(408, 56, 34, 1, '#f3e6cf');
  R(405, 69, 67, 3, deep); R(417, 68, 24, 1, deep); R(457, 68, 12, 1, deep);
  R(sun > 0 ? 403 : 470, 59, 4, 8, light); R(sun > 0 ? 470 : 403, 59, 4, 9, dim);
  for (const a of [412, 422, 445, 453, 463]) {
    R(a, 61, 4, 4, dim); R(a + 1, 61, 2, 2, deep); R(a + 1, 64, 3, 1, light);
  }
  R(430, 60, 11, 6, dim); R(431, 59, 9, 8, dim); R(432, 60, 7, 6, stone);
  R(434, 61, 3, 4, deep); R(433, 62, 5, 2, deep); R(433, 66, 6, 1, light);
  for (const a of [418, 459]) {
    R(a, 56, 1, 5, dim); R(a - 2, 61, 2, 2, deep); R(a - 3, 63, 1, 4, dim);
  }
  for (const [a, w] of [[406, 8], [421, 5], [451, 9], [466, 5]]) {
    R(a, 55, w, 3, '#839252'); R(a + 1, 54, w - 2, 2, '#adb264'); R(a + 2, 58, 2, 2, '#c5a44a');
  }
  if (snow > 0.03) {
    R(405, 54, 66, 3, '#eef3f9'); R(411, 53, 31, 2, '#fafafa'); R(442, 57, 25, 1, '#c5d2e3');
    R(408, 57, 6, 2, '#d6e1ed'); R(462, 57, 5, 2, '#d6e1ed');
  }
}
function ringAltar(E, sun) {
  const { R, season } = E;
  E.stands(155);
  landStone(R, 232, 149, 22, 6, RING_FLINT, 8, sun, { flat: true });
  R(237, 148, 8, 2, '#85944b'); R(240, 148, 4, 1, '#b1b55a');
  E.stands(164, { deep: 6 });
  R(281, 156, 44, 8, '#5b5853'); R(284, 159, 36, 5, '#817967'); R(285, 159, 2, 5, '#beb088');
  R(282, 164, 44, 2, 'rgba(0,0,0,.2)');
  landStone(R, 277, 151, 52, 6, RING_FLINT, 10, sun, { flat: true });
  R(279, 156, 48, 2, '#514e4c'); R(289, 151, 28, 2, '#a59a83'); R(293, 153, 23, 1, '#d9cead');
  if (E.snow > 0.18) { R(279, 150, 48, 2, '#e5edf4'); R(283, 149, 12, 2, '#fafafa'); }
  // A little bunch of cut flowers, or a spray of holly.
  R(293, 150, 19, 2, '#526234'); R(291, 149, 9, 1, '#abb94f'); R(303, 149, 8, 1, '#748f39');
  if (season === 3) {
    R(308, 147, 6, 3, '#335d36'); R(305, 148, 3, 3, '#b63522'); R(310, 146, 2, 2, '#da5231');
  } else for (const [a, b, c] of [[302, 148, '#ca3845'], [307, 146, '#ffd17a'], [310, 149, '#faf1ca'], [315, 147, '#e67870']]) {
    R(a, b - 1, 2, 4, c); R(a - 1, b, 4, 2, c); R(a, b, 1, 1, '#fff8c8');
  }
  E.stands();
}
// The empty bed shows where he slept. If he was taken the wind is already carrying it away.
function ringBed(R, T, taken) {
  landBlob(R, 397, 161, 14, 4, '#6b5f34'); landBlob(R, 397, 161, 11, 2, '#463f27');
  for (let j = 0; j < 13; j++) {
    const x = 383 + j * 7 % 24, y = j % 2 ? 157 + j % 3 : 162 + j % 3;
    R(x, y, 5, 1, '#aa863f'); R(x + 2, y - 1, 3, 1, '#cda658'); R(x + 1, y + 1, 3, 1, '#847037');
  }
  if (taken) for (let i = 0; i < 5; i++) {
    const u = (T * 0.23 + i / 5) % 1, x = 388 - Math.round(55 * u), y = 161 - Math.round(10 * Math.sin(u * Math.PI) + Math.sin(15 * u + i) * 3);
    R(x, y, 3, 1, '#c79d56'); R(x + 2, y + (i % 2 ? 1 : -1), 2, 1, '#977342');
  }
}
function ringElder(E, go, tri, direction) {
  const ex = go.home < 225 ? -36 : 626;
  const x = Math.round(go.x0 + (ex - go.x0) * go.k), d = go.k ? ((ex > go.x0) === go.out ? 1 : -1) : direction;
  const y = 150 - Math.round(Math.sin((go.k ? clamp((go.x0 - 60) / 330, 0, 1) : tri) * Math.PI) * 12);
  // His hand rises before each stone, brushes it and falls away.
  let reach = 0;
  for (const [a, , w, , lean] of RING_FAR) {
    const distance = d * (a + (w >> 1) + lean - x) - 10;
    reach = Math.max(reach, 1 - Math.abs(distance) / 16);
  }
  E.P(x, y, d, { tunic: '#eee3c8', skin: '#c9a080', hair: '#c9c2b2', staff: 1, seed: 15, moving: true, walk: E.T * 4,
    hand: [4 + Math.round(7 * reach), -14 - Math.round(12 * reach)], face: reach > 0.6 ? 'up' : 'down' });
}
// The cool light that comes to the ring after dark. It rises through the grass, even when nobody has lit a fire.
function ringLights(E) {
  const { R, T } = E, c = E.ctx(), ga = c.globalAlpha;
  c.globalAlpha = ga * (0.09 + 0.035 * Math.sin(T * 0.8));
  landBlob(R, 302, 159, 174, 25, '#aabeff'); landBlob(R, 302, 158, 84, 14, '#97d4ff');
  c.globalAlpha = ga;
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + T * 0.075, u = (T * 0.18 + i * 0.31) % 1;
    const x = 292 + Math.round(172 * Math.cos(a)), y = 160 + Math.round(13 * Math.sin(a) - u * 25);
    c.globalAlpha = ga * Math.sin(u * Math.PI);
    R(x - 2, y - 1, 5, 3, 'rgba(131,192,255,.34)'); R(x - 1, y - 2, 3, 5, 'rgba(123,200,249,.25)');
    R(x, y, 1, 1, '#effcff');
  }
  c.globalAlpha = ga;
}
PLACE_SCENES.land_ring = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = ringFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const turf = ['#829b4d', '#919944', '#9a844b', '#7e805c'][SE], turfD = shade(turf, 0.82), turfL = shade(turf, 1.14);
  const { nearTo } = landHere(STONE_RING.name), dark = night > 0.45;
  const downs = put => ringDowns(put, turf, sun, E.snow);
  if (sceneKeeps(ctx)) landKept(E, 'ring-downs|' + SE + '|' + sun + '|' + (E.snow > 0.03 ? Math.round(72 * E.snow) : 0), 100, 90, downs);
  else E.bare(() => downs(R));
  for (let i = 0; i < 40; i++) { const gx = (i * 197 + 5) % 586, gy = 134 + Math.round(wildHash(i, 9, 26) * 25), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); E.stands(gy + 1, { open: true }); R(gx, gy - 4, 1, 5, turfD); R(gx + 2 + sw, gy - 6, 1, 7, turfL); } E.stands();      // (grass: he walks through it, and is behind the tuft he has passed)
  landAir(E, 122, { to: 163 });
  E.wet(122);
  landSnow(E, 122, 68);
  // The circle comes round in front of us too. The feet of those stones are beyond the edge of the picture.
  for (const [x, y, w, h, lean] of RING_FAR) {
    landCast(E, x, y, w, h);
    R(x - 3, y, w + 7, 2, 'rgba(0,0,0,.22)');
    E.stands(y);
    ringPost(R, x, y, w, h, lean, sun, E.snow);
    E.stands();
  }
  landTurf(E, 163, turf, { flowers: false });
  E.bare(() => {
    landBlob(R, 300, 176, 200, 9, shade(turf, 0.93));
    // A second ring, of little pale caps in the grass.
    for (let i = 0; i < 37; i++) {
      const a = Math.PI * i / 36, x = 295 + Math.round(242 * Math.cos(a)), y = 163 + Math.round(25 * Math.sin(a)) + i % 3;
      R(x - 1, y, 4, 1, turfD); R(x, y - 2, 1, 2, '#c9c3ae'); R(x - 1, y - 3, 3, 2, '#f4f1d7');
    }
    landCast(E, 410, 164, 18, 93); landCast(E, 449, 162, 18, 91); landCast(E, 280, 164, 46, 12);
  });
  E.wetOn(163); landSnow(E, 163, 27);
  if (f.oath || f.taken) E.bare(() => ringBed(R, T, f.taken));
  E.stands(164); ringPost(R, 410, 164, 18, 93, 0, sun, E.snow);
  E.stands(162); ringPost(R, 449, 162, 18, 91, 0, sun, E.snow);
  ringLintel(R, sun, E.snow); E.stands();
  ringAltar(E, sun);
  if (dark) landFaint(E, landAfter(night, 0.45), () => ringLights(E));
  // ---- whoever is here ----
  const people = [];
  const u = T * 0.012 % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2;
  if (night < 0.6 && !(wx.rain > 0.3)) people.push([120, () => ringElder(E, landGo(E, night, 0.6, Math.round(60 + tri * 330)), tri, u < 0.5 ? 1 : -1)]);
  if (f.buccio && !(f.fed && dark)) people.push([166, () => landFaint(E, f.fed ? landBy(night, 0.45) : 1, () => {
    const near = nearTo(428, 174, 90), b = Math.round(Math.sin(T * 1.1) * 0.6);
    landGiant(R, 428, 167, -1, { sit: true, breath: b, wave: f.fed && near });
    if (f.fed) {
      R(444, 162, 8, 4, '#713d2b'); R(445, 163, 6, 2, '#bc642f');
      R(444, 161, 8, 2, '#de8e52'); R(445, 161, 6, 1, '#552d26');
    }
  })]);
  // A night slept in it. By morning the logs have burned down to ash.
  if (f.used) people.push([180, () => {
    for (let q = 0; q < 7; q++) {
      const an = q / 7 * Math.PI * 2, x = Math.round(291 + Math.cos(an) * 8), y = Math.round(178 + Math.sin(an) * 3);
      R(x, y, 3, 2, RING_FLINT[2]); R(x, y, 2, 1, RING_FLINT[0]);
    }
    R(285, 177, 13, 2, '#3a2a1c'); R(288, 175, 7, 2, '#5a3a22');
    for (let j = 0; j < 5; j++) R(287 + j * 2, 178 - j % 2, 2, 1, dark ? '#e56f28' : '#a49b8e');
    E.flame(291, 177, dark ? 8 : 4); E.fire(291, 172, dark ? 22 : 10);
  }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { E.P(532, 176, -1, { tunic: '#a8261c', skin: TOWN_SKINS[1], hair: '#2a1c14', item: 'sword', on: soldierKit({ steel: '#c9a21e' }) }); E.P(556, 182, -1, { tunic: '#5a3a2a', skin: TOWN_SKINS[0], hair: '#3a2a1c', item: 'staff' }); E.P(574, 176, -1, { tunic: '#4a4a4a', skin: TOWN_SKINS[2], hair: '#1e1612', item: 'sword' }); }]);      // somebody's champion, come to be fought here, and those who came with him
    else people.push([178, () => { E.P(548, 178, -1, Object.assign({ item: 'staff' }, townsman(2))); E.P(562, 180, -1, townsman(8)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [40, 180], lanista: [120, 180],
    at: [[98, 179], [80, 185], [62, 179], [44, 185], [108, 186], [26, 182], [88, 172], [70, 171]], rest: f.used ? RING_BEDS : null }));
  E.byDepth(people);
  for (const [x, w, h] of [[20, 16, 20], [150, 18, 12], [470, 18, 14], [556, 16, 22]]) E.at(190, () => {
    const y = 190 - h;
    landStone(R, x, y, w, h + 2, ['#afa78e', '#787365', '#555053', '#36343a'], x, sun, { taper: 1 });
    R(x + 3, y - 1, w - 7, 2, E.snow > 0.18 ? '#dde4ee' : '#878c53');
    R(x + 5, y + 2, 3, 2, '#a89645'); R(x + 7, y + 4, 1, 2, '#514d43');
  });
  landShown(E, STONE_RING.name, f);
} };

// =====================================================================================================
// THE WATCHTOWER
// On a rise with a long view north: a stone tower with a door a ladder's height off the ground, a ring of wall at
// its foot, a lean-to for the horse, and an iron basket at the top that is lit at night. It is a two-man watch. How
// many heads show over the battlements is the story: one, calling down, while Rufio is gone; two again if he was
// brought back, and then it is Rufio who comes down the ladder to tell what he has seen.
// =====================================================================================================
const WATCHTOWER = { name: $t('lands.WATCHTOWER.name.the_watchtower') };
function watchFacts() {
  const { t, end, sites } = landStory(WATCHTOWER.name, 'watch');
  return { t, end, open: !t.done, sent: !t.done && t.step >= 1, back: end === 'back', gone: end === 'gone', oath: end === 'oath', two: end === 'back', used: landUsed(WATCHTOWER.name),
    ...landFolk(sites) };
}
// A soldier of the province: as the men are painted, with his helmet, and his shield if he is carrying it. (o.hand:
// where his hand is; o.on: what else the scene has on him or in that hand, as the painter takes them.)
function landSoldier(E, x, y, d, o) {
  const red = '#a8261c'; o = o || {}; const kit = soldierKit({ shield: o.shield && red });
  E.P(x, y, d, Object.assign({ staff: 1, tunic: red, skin: o.skin || TOWN_SKINS[(x >> 3) % 4], hair: '#2a1c14', moving: !!o.moving, walk: o.walk || 0, on: o.on ? (P, A, arm) => { kit(P, A); o.on(P, A, arm); } : kit }, o.item ? { item: o.item } : {}, o.hand ? { hand: o.hand } : {}, o.far ? { far: o.far } : {}));
}
LAND_SCENES[WATCHTOWER.name] = { key: 'land_watch', facts: watchFacts,
  // the trodden ground at the foot of it
  walk: { top: 148, foot: 188, start: [130, 181],
    rest: () => null },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.hail_the_soldier_on_the_tower'), box: [284, 22, 330, 50], at: [262, 176], mark: [300, 14], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [500, 132, 590, 188] : [472, 138, 496, 182], at: f.errand.kind === 'errand_fight' ? [486, 182] : [460, 182], mark: f.errand.kind === 'errand_fight' ? [530, 126] : [484, 132], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'watch', name: f.back ? $t('lands.spots.name.rufio_and_the_other_man') : $t('lands.spots.name.the_man_on_watch'), box: [284, 22, 330, 50], at: [262, 176], look: f.back ? $t('lands.spots.look.two_helmets_over_the_wall_one_of') : f.gone ? $t('lands.spots.look.one_man_and_four_ways_to_look_he') : f.oath ? $t('lands.spots.look.one_man_and_four_ways_to_look_he_2') : $t('lands.spots.look.he_is_looking_south_towards_the') });
    out.push({ id: 'tower', name: $t('lands.spots.name.the_tower'), box: [284, 52, 330, 96], look: $t('lands.spots.look.squared_stone_and_a_door_a') });
    out.push({ id: 'basket', name: $t('lands.spots.name.the_fire_basket'), box: [330, 22, 346, 46], look: $t('lands.spots.look.lit_at_dusk_and_fed_till_dawn') });
    out.push({ id: 'horse', name: $t('lands.spots.name.the_lean_to'), box: [346, 112, 414, 164], look: $t('lands.spots.look.one_horse_between_two_men_for') });
    out.push(landWayOut());
    return out;
  } };
// The road going north winds between the folds of the hill. The pale ruts get further apart as they come down.
function watchHill(R, grass, season, snow) {
  const high = shade(grass, 1.2), turf = shade(grass, 1.07), shade1 = shade(grass, 0.88), shade2 = shade(grass, 0.74);
  const tree = ['#4c7038', '#506431', '#8b582f', '#5b5c49'][season], crest = landWhite({ snow }, high);
  R(0, 122, 590, 68, grass);
  for (let x = 0; x < 590; x += 4) {
    const y = 114 + Math.round(Math.sin(x * 0.011 + 1) * 6 + Math.sin(x * 0.04) * 2);
    R(x, y, 4, 15, landWhite({ snow }, turf)); R(x, y, 4, 1, crest);
    R(x, y + 10, 4, 5, y + 10 < 122 ? landWhite({ snow }, shade1) : shade1);
    R(x, y + 14, 4, 1, y + 14 < 122 ? landWhite({ snow }, shade2) : shade2);
    const h = 128 + Math.round(4 * Math.sin(x * 0.032));
    R(x, h, 4, 7, turf); R(x, h, 4, 1, high); R(x, h + 7, 4, 3, shade1);
    R(x, h + 8, 4, 1, shade2);
  }
  // Low woods over the far fields.
  for (const [a, w] of [[0, 78], [166, 62], [379, 44], [513, 77]]) {
    for (let j = 0; j < w; j += 3) {
      const x = a + j, y = 116 + Math.round(Math.sin(x * 0.011 + 1) * 6 + Math.sin(x * 0.04) * 2), h = 2 + Math.floor(wildHash(x, 3, 650) * 6);
      R(x, y - h, 4, h + 2, landWhite({ snow }, tree)); R(x + 1, y - h - 1, 2, 2, landWhite({ snow }, shade1));
      R(x, y + 2, 4, 1, landWhite({ snow }, shade2));
    }
  }
  for (let j = 0; j < 40; j++) {
    const x = j * 79 % 580, y = 139 + j * 23 % 22;
    R(x, y, j % 8 + 5, 1, j % 3 ? shade1 : turf); R(x + 3, y + 1, 3, 1, shade1);
  }
  for (let j = 0; j < 56; j++) {
    const k = j / 55, w = 2 + Math.round(19 * k), y = 109 + j;
    const x = Math.round(456 + Math.sin(k * 9) * 14 + k * 28 - k * k * 84);
    const white = c => y < 122 ? landWhite({ snow }, c) : c;
    R(x, y, w, 1, white('#b9a475')); R(x + 1, y, Math.max(1, w - 2), 1, white('#dfc797'));
    if (w > 8) { R(x + 2, y, 2, 1, white('#b09b6b')); R(x + w - 4, y, 2, 1, white('#b09b6b')); }
    if (w > 12 && j % 4) R(x + (w >> 1), y, 2, 1, shade1);
  }
}
function watchYard(E, grass) {
  const { R } = E;
  landTurf(E, 164, grass, { flowers: false });
  E.bare(() => {
    landBlob(R, 306, 174, 90, 8, '#a49061');
    for (let j = 0; j < 26; j++) {
      const x = 406 - Math.round(j * 2.6 + j * j * 0.054), y = 164 + j, w = 24 + j * 2;
      R(x - 3, y, w + 6, 1, '#a49061'); R(x, y, w, 1, '#c3ab7e');
      R(x + 3, y, 4, 1, '#ad9563'); R(x + w - 8, y, 4, 1, '#af9866');
      R(x + 5 + j * 7 % (w - 9), y, 3, 1, '#d5c093'); R(x + j * 13 % w, y, 2, 1, '#a79264');
    }
    landBlob(R, 310, 173, 80, 7, '#c3ab7e');
    for (let i = 0; i < 64; i++) {
      const x = 229 + i * 53 % 155, y = 168 + i * 31 % 11;
      R(x, y, 2 + i % 4, 1, i % 3 ? '#a78e62' : '#dfc591');
    }
    landCast(E, 284, 162, 46, 114); landCast(E, 354, 164, 50, 34, 0.7);
    R(222, 164, 176, 2, 'rgba(0,0,0,.16)'); R(281, 164, 53, 3, 'rgba(0,0,0,.19)');
  });
  E.wetOn(164); landSnow(E, 164, 26);
}
// The ring wall is broken at the foot of the ladder.
function watchWall(E) {
  const { R } = E;
  E.stands(163, { deep: 15 });
  for (let j = 0; j < 22; j++) {
    if (j > 8 && j < 13) continue;
    const x = 222 + j * 8, y = 149 + j % 2 + (j === 0 || j === 8 ? 2 : 0);
    R(x, y, 8, 163 - y, '#63564c');
    R(x, y + 2, 7, 4, j % 3 ? '#a79a80' : '#bcae8e');
    R(x + 1, y + 6, 7, 4, '#897d69'); R(x, y, 8, 2, E.snow > 0.15 ? '#e5ebf3' : '#d6c6a5');
    R(x + 1, 161, 4, 2, j % 2 ? '#6a7440' : '#515c38');
  }
  E.stands();
}
// The horse is painted between the wall of the shed and its front posts. The bridle hangs from a peg.
function watchStable(E, lit) {
  const { R, T } = E, oak = '#563321', edge = '#a66b3a', shadow = '#36231e';
  E.stands(164, { deep: 16 });
  R(352, 118, 56, 46, shadow);
  for (let i = 0; i < 11; i++) {
    const x = 352 + i * 5;
    R(x, 122, 4, 40, i % 3 ? '#4e3223' : '#63432c'); R(x, 124, 1, 34, '#69482b');
  }
  R(352, 125, 56, 3, oak); R(352, 155, 56, 3, shadow); R(352, 160, 56, 4, '#876133');
  for (let i = 0; i < 24; i++) R(353 + i * 29 % 51, 159 + i * 7 % 5, 2 + i % 3, 1, i % 2 ? '#c89643' : '#e4c074');
  R(395, 126, 2, 9, '#a26331'); R(400, 126, 2, 9, '#ab6f38');
  R(396, 134, 5, 2, '#d1a257'); R(394, 126, 8, 1, '#d79e59');
  for (const x of [350, 407]) for (let j = 0; j < 8; j++) R(x + (x === 350 ? j : -j), 129 - j, 3, 2, edge);
  E.animal('horse', 381, 163, -1, { c: '#8a6a4a', seed: 5, graze: Math.sin(T * 0.4) > 0.5 });
  for (const x of [350, 407]) {
    R(x, 119, 3, 45, oak); R(x, 121, 1, 38, edge);
    R(x, 156, 3, 2, shadow); R(x, 160, 3, 4, '#665449');
  }
  R(345, 116, 70, 6, shadow); R(347, 117, 66, 2, edge);
  for (let x = 348; x < 414; x += 7) { R(x, 119, 4, 4, oak); R(x, 119, 3, 2, '#ac7045'); }
  for (let row = 0; row < 4; row++) {
    const y = 103 + row * 4, x = 352 - row * 2;
    R(x, y, 56 + row * 4, 5, '#783d29');
    for (let i = 0; i < 14 + row; i++) {
      const a = x + 4 * i;
      R(a, y, 3, 4, i % 3 ? '#b95532' : '#c46d43'); R(a, y, 1, 4, '#de8651');
      R(a + 1, y + 3, 2, 1, '#8c3926');
    }
  }
  R(351, 102, 58, 3, '#933b28'); R(352, 102, 56, 1, '#f09556');
  if (E.snow > 0.15) {
    R(350, 102, 60, 5, '#eef3f9'); R(349, 107, 62, 3, '#cfdde9');
    for (let i = 0; i < 8; i++) R(347 + i * 8, 110, 6, 2 + i % 3, '#dee9f1');
  }
  if (lit) { R(349, 122, 1, 3, shadow); R(347, 125, 5, 6, oak); R(348, 126, 3, 4, '#ffb53f'); R(349, 127, 1, 2, '#ffefd3'); E.glow(349, 128, 10); }
  E.stands(164);
  R(416, 156, 10, 8, oak); R(416, 157, 10, 3, edge); R(417, 161, 8, 2, '#8b5531');
  for (let i = 0; i < 8; i++) {
    const y = 151 + i * 5 % 4;
    R(417 + i, y, 1, 157 - y, i % 2 ? '#b78846' : '#efd07b');
  }
  R(416, 156, 10, 1, '#e2ab62'); E.stands();
}
// The tower has alternating courses of squared stone, with two bands of red tile. The top three courses
// are laid in front of the watch, hiding the men from the chest down whichever way they are turned.
function watchStone(R, sun, first, last) {
  const face = ['#baad97', '#c7bba4', '#b5ab98', '#bfb49e'], side = ['#817568', '#918477', '#8e8276', '#81786f'];
  const lit = sun > 0 ? 284 : 318, dim = sun > 0 ? 318 : 284;
  R(284, 50 + first * 6, 46, (last - first) * 6, '#6f6256');
  for (let j = first; j < last; j++) {
    const y = 50 + j * 6;
    for (let x = 284, i = 0; x < 330; i++) {
      const w = Math.min(330 - x, !i && j % 2 ? 6 : 11 + (i % 2)), k = Math.floor(wildHash(i, j, 157) * 4);
      const dark = x >= dim && x < dim + 12 || x < dim && x + w > dim + 4;
      R(x, y, w - 1, 5, (dark ? side : face)[k]);
      R(x, y, w - 1, 1, dark ? '#ac9c86' : '#d9ccb0');
      if (w > 6 && k % 2) R(x + 2, y + 3, k, 1, dark ? '#6c6056' : '#9f9382');
      x += w;
    }
    R(lit + (sun > 0 ? 0 : 9), y, 3, 5, '#e2d2b2'); R(dim + (sun > 0 ? 9 : 0), y, 3, 5, '#655f5c');
    if (j === 4 || j === 13) {
      R(283, y, 48, 4, '#763a2b'); R(284, y, 46, 1, '#cc7d4c'); R(284, y + 2, 46, 1, '#ad5438');
    }
  }
}
function watchDoor(E, lit) {
  const { R } = E;
  // A dark recess behind the arch. The planks of the open door are in the light from inside.
  R(294, 86, 24, 33, '#655549'); R(296, 81, 20, 9, '#776557'); R(299, 78, 14, 8, '#837362');
  R(297, 86, 18, 33, '#211b1a'); R(299, 83, 14, 4, '#211b1a'); R(301, 81, 10, 3, '#211b1a');
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = d < 0 ? 293 + i : 315 - i, y = 86 - i * 2;
      R(x, y, 4, 4, i % 2 ? '#b99670' : '#d0b792'); R(x, y, 4, 1, '#f6ddac');
    }
    for (let i = 0; i < 5; i++) {
      const x = d < 0 ? 293 : 315, y = 89 + i * 6;
      R(x, y, 4, 5, d < 0 ? '#cebb9f' : '#a38f79'); R(x, y, 1, 5, '#e5cca1');
    }
  }
  R(303, 76, 6, 6, '#a88d64'); R(304, 76, 4, 5, '#e8cca0'); R(303, 76, 6, 1, '#f6dea7');
  R(298, 87, 5, 31, '#533021'); R(299, 88, 2, 29, '#895031');
  for (const y of [92, 110]) { R(298, y, 5, 2, '#241c19'); R(301, y, 1, 1, '#cc9649'); }
  if (lit) {
    R(303, 89, 11, 29, '#693721'); R(304, 91, 8, 27, '#ae582a'); R(304, 97, 4, 21, '#db8535');
    for (const y of [94, 101, 108, 115]) R(305, y, 8, 1, '#76371b');
    R(303, 117, 11, 1, '#ffce66'); E.glow(306, 106, 14);
  }
  R(293, 118, 26, 4, '#675340'); R(294, 118, 24, 2, lit ? '#e8a652' : '#e1c994');
  // The horn hangs from a leather thong beside the door.
  R(323, 97, 1, 9, '#593523'); R(322, 96, 3, 2, '#473123');
  R(320, 103, 2, 4, '#ce8a32'); R(321, 106, 5, 2, '#975623'); R(325, 101, 2, 6, '#e39b3d');
  R(324, 100, 4, 2, '#ffd373'); R(321, 106, 4, 1, '#f3c26a');
}
function watchLadder(R) {
  for (const x of [300, 310]) {
    R(x, 103, 2, 61, '#502c1d'); R(x, 104, 1, 59, '#b67942');
    R(x, 105, 2, 1, '#e5bc73'); R(x, 118, 2, 3, '#a37a44'); R(x, 119, 2, 1, '#f2c77e');
  }
  for (let i = 0; i < 9; i++) {
    const y = 121 + i * 5;
    R(300, y, 12, 2, '#513120'); R(301, y, 10, 1, '#cf9756'); R(302, y + 2, 8, 1, 'rgba(24,13,8,.28)');
  }
}
// The basket is hung out beyond the wall on a braced iron arm.
function watchBasket(E, lit) {
  const { R } = E, iron = '#30292a';
  R(330, 35, 16, 2, iron); R(331, 36, 2, 13, iron);
  for (let i = 0; i < 9; i++) R(332 + i, 44 - i, 2, 2, '#544648');
  R(336, 28, 10, 7, '#412927'); R(337, 30, 8, 4, lit ? '#f87c26' : '#1a1717');
  if (lit) {
    E.flame(341, 31, 14); E.fire(341, 26, 32); E.glow(341, 27, 17);
    R(338, 30, 6, 2, '#ffbd42');
  }
  for (let x = 336; x < 347; x += 3) R(x, 27, 1, 8, iron);
  R(335, 27, 12, 2, iron); R(335, 27, 12, 1, '#8b7670'); R(336, 34, 10, 1, '#8b7670');
}
function watchTower(E, sun, lit) {
  const { R } = E;
  E.stands(162, { deep: 14 });
  // Also behind the men on top, to keep the depth of the whole tower.
  R(284, 45, 46, 23, '#81786f');
  watchStone(R, sun, 3, 18);
  for (const y of [69, 137]) for (const x of [288, 322]) {
    R(x, y, 4, 9, '#635547'); R(x + 1, y + 1, 2, 8, '#251d1b');
    R(x - 1, y + 9, 6, 1, '#d9c499');
  }
  R(282, 156, 50, 6, '#6b625a'); R(282, 156, 50, 2, '#a79d89');
  for (let i = 0; i < 6; i++) R(284 + i * 8, 158, 7, 3, i % 2 ? '#918375' : '#867964');
  watchDoor(E, lit);
  E.at(164, () => watchLadder(R));
  for (const x of [284, 326]) {
    for (let j = 0; j < 16; j++) {
      const y = 158 - j, a = x + Math.round(Math.sin(j * 0.63));
      R(a, y, 2, 2, '#40532c');
      if (E.season !== 3) R(a + (j % 2 ? 1 : -1), y, 2, 1, j % 3 ? '#65813d' : '#9ba14d');
    }
  }
  watchBasket(E, lit);
  E.stands();
}
function watchRack(E) {
  const { R } = E;
  E.stands(162);
  for (const x of [246, 268]) { R(x, 140, 2, 22, '#51311f'); R(x, 141, 1, 21, '#966238'); }
  R(244, 146, 28, 3, '#563524'); R(244, 146, 28, 1, '#b27d48');
  for (let i = 0; i < 4; i++) {
    const x = 250 + i * 5, y = 121 + i % 3 * 2;
    R(x, y, 1, 162 - y, '#6c3e26'); R(x - 1, y + 2, 3, 5, '#555356');
    R(x, y, 1, 6, '#ece2cb'); R(x - 1, y + 3, 1, 3, '#a9b2b0'); R(x, y + 7, 1, 2, '#dda949');
  }
  for (const x of [248, 259]) {
    R(x, 142, 10, 17, '#56241c'); R(x + 1, 143, 8, 15, '#cc913c'); R(x + 2, 144, 6, 13, '#ad3020');
    R(x + 4, 145, 2, 11, '#dd9c38'); R(x + 2, 148, 6, 5, '#7c4020');
    R(x + 3, 149, 4, 3, '#cea347'); R(x + 3, 149, 3, 1, '#ffe192');
  }
  E.stands();
}
// The tiles, projecting stones under the parapet and its five merlons are in front of both soldiers.
function watchParapet(R, sun, snow) {
  watchStone(R, sun, 0, 3);
  R(284, 50, 46, 7, '#77675b');
  for (let x = 284; x < 330; x += 8) {
    R(x, 50, 5, 8, '#544d49'); R(x, 49, 4, 7, '#ae9e83'); R(x, 49, 1, 6, '#d1b893');
  }
  R(279, 43, 56, 8, '#665449'); R(279, 49, 56, 2, '#8a3e2a'); R(280, 49, 54, 1, '#d8804b');
  for (let j = 0; j < 7; j++) {
    const x = 279 + j * 8;
    R(x, 44, 7, 4, j % 2 ? '#ab9985' : '#c1b395'); R(x, 43, 8, 1, '#e6ceaa');
  }
  for (let j = 0; j < 5; j++) {
    const x = 279 + j * 12;
    R(x, 37, 8, 8, '#675c55'); R(x + (sun > 0 ? 0 : 2), 37, 6, 7, '#bbae94');
    R(x + (sun > 0 ? 0 : 7), 38, 1, 6, '#e1cba8');
    R(x - 1, 36, 10, 2, '#96765b'); R(x - 1, 36, 10, 1, '#eacd9b');
    if (snow > 0.15) { R(x - 1, 35, 10, 2, '#f4f6f8'); R(x + 1, 34, 6, 1, '#d7e3ed'); }
  }
}
function watchRufio(P, A) {
  P(-1, -40, 2, 2, '#bd6c29'); A(-1, -40, 2, 1, '#ffca60');
  A(-3, -35, 6, 1, '#d8a950'); A(-3, -37, 2, 1, '#ffe399');
}
// He takes three seconds each way. Between the last rung and the place he speaks from he has a few paces to go.
function watchReport(E, u, me) {
  const t = Math.min(u, 14 - u), coming = u < 3, going = u > 11;
  const who = { skin: TOWN_SKINS[2], on: watchRufio };
  if (t < 2.3) {
    const y = 120 + Math.round(t * 20), step = (y - 120) * Math.PI / 5;
    const k = Math.round(Math.sin(step) * 3), reach = Math.max(-27, 103 - y);
    landSoldier(E, 306, y, 1, { ...who, moving: true, walk: step, hand: [4, reach + k], far: [-6, reach - k] });
  } else if (coming || going) {
    const x = 280 + Math.round((3 - t) * 26 / 0.7);
    landSoldier(E, x, 166, coming ? -1 : 1, { ...who, moving: true, walk: (306 - x) * 0.45 });
  } else {
    const d = me && me.x < 280 ? -1 : 1;
    landSoldier(E, 280, 166, d, { ...who, hand: [12, -28 - Math.round(Math.sin(E.T * 3) * 2)] });
  }
}
function watchGuard(E, f, askU, below, me) {
  const pace = below ? 0 : Math.round(Math.sin(E.T * 0.25) * 5);
  const points = askU < 8 && !f.back, d = below ? (me.x > 306 ? 1 : -1) : f.open ? -1 : 1;
  const spear = (P, A) => {
    P(5, -44, 1, 44, '#794929'); P(4, -46, 3, 4, '#7a7774'); P(5, -48, 1, 5, '#b7c3c9');
    A(4, -46, 1, 3, '#fff2d2'); A(5, -41, 1, 2, '#c2934e');
  };
  landSoldier(E, 298 + pace - (below ? 4 : 0), 63 + (below ? 2 : 0), points ? 1 : d, {
    skin: TOWN_SKINS[1], hand: points ? [12, -28] : [4, -24], far: points ? [4, -24] : undefined, on: spear });
}
PLACE_SCENES.land_watch = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = watchFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const grass = ['#86a04c', '#8e9a48', '#92884a', '#7e805c'][SE], grassD = shade(grass, 0.82), grassL = shade(grass, 1.14), wood = '#5a4326';
  const { scn, me, nearTo } = landHere(WATCHTOWER.name);
  // what the place remembers while it is looked at: what they have seen just asked for (askT)
  if (scn && scn.usedWas === false && f.used) scn.askT = T;
  if (scn) scn.usedWas = !!f.used;
  const askU = scn && scn.askT !== undefined ? T - scn.askT : 99, lit = night > 0.35, below = nearTo(306, 176, 120);
  const hill = put => watchHill(put, grass, SE, E.snow);
  if (sceneKeeps(ctx)) landKept(E, 'watch-hill|' + SE + '|' + (E.snow > 0.03 ? Math.round(72 * E.snow) : 0), 96, 94, hill);
  else E.bare(() => hill(R));
  for (let i = 0; i < 40; i++) { const gx = (i * 197 + 5) % 586, gy = 132 + Math.round(wildHash(i, 9, 28) * 27), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); E.stands(gy + 1, { open: true }); R(gx, gy - 4, 1, 5, grassD); R(gx + 2 + sw, gy - 6, 1, 7, grassL); }      // (grass: he walks through it, and is behind the tuft he has passed)
  landLea(E, 128, 164, { seed: 11 });
  { const bp = SE === 3 ? ['#4a5038', '#5a6044', '#6a7052'] : SE === 2 ? ['#5a5a2a', '#7a7036', '#948a44'] : ['#35602f', '#4a7a3a', '#6a9a4a']; for (const [bx, by] of [[80, 140], [190, 134], [520, 138], [440, 150]]) { E.stands(by + 4); R(bx - 9, by + 3, 18, 2, 'rgba(0,0,0,.16)'); landBush(R, bx, by + 4, 18, 10, bp, sun, SE === 0 ? '#f2e08a' : 0, bx); } E.stands(); }      // gorse, in flower in the spring
  landAir(E, 122, { to: 164 });
  E.wet(122);
  landSnow(E, 122, 68);
  watchWall(E);
  watchStable(E, lit);
  watchTower(E, sun, lit);
  watchRack(E);
  watchYard(E, grass);
  // The fort's colours fly from the other end of the parapet, clear of the basket.
  E.stands(162); fortFlag((x, y, w, h, c) => R(571 - x - w, y, w, h, c), T, gust); E.stands();
  const people = [], down = f.back && askU < 14;
  // The men on top have the foot of the tower and stand behind the battlements.
  people.push([162, () => watchGuard(E, f, askU, below, me)]);
  if (f.back && !down) people.push([162.1, () => {
    const pace = below ? 0 : Math.round(Math.sin(T * 0.2 + 2) * 4);
    landSoldier(E, 318 + pace, 63, below && me.x < 306 ? -1 : 1, { skin: TOWN_SKINS[2], hand: below ? [5, -36] : undefined, on: watchRufio });
  }]);
  people.push([162.2, () => watchParapet(R, sun, E.snow)]);
  if (down) people.push([167, () => watchReport(E, askU, me)]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { E.P(524, 176, -1, { tunic: '#4a4a4a', skin: TOWN_SKINS[2], hair: '#1e1612', item: 'sword' }); E.P(546, 184, -1, { tunic: '#5a3a2a', skin: TOWN_SKINS[0], hair: '#3a2a1c', item: 'staff' }); E.P(566, 176, -1, { tunic: '#6a5a3a', skin: TOWN_SKINS[1], hair: '#2a1c14', item: 'sword' }); R(580, 150, 2, 30, wood); R(572, 152, 16, 2, wood); }]);      // those who mean to have the tower, and a ladder of their own
    else people.push([178, () => { landSoldier(E, 484, 178, -1, { shield: true }); }]);                                                                         // a man sent from the fort, waiting on the school
  }
  people.push(...landParty(E, { from: 0, mule: [44, 181], lanista: [130, 181],
    at: [[108, 180], [90, 187], [72, 181], [54, 188], [118, 189], [36, 184], [98, 173], [80, 172]], rest: null }));
  E.byDepth(people);
  landShown(E, WATCHTOWER.name, f);
} };

// =====================================================================================================
// A BURNT VILLAGE
// In Greywood: ash lying where it fell, the low black shells of three houses with their roof timbers come down
// across the rooms, one hearth and its chimney still standing, and the well. Nobody ever buried the dead here.
// Rufio is found doing it: digging in the ashes of a house, a row of bodies beside him wrapped in pieces of his
// cloak. What becomes of that is seen: the school digging beside him; then a row of graves, and on one of them a
// stone.
// =====================================================================================================
const BURNT = { name: $t('lands.BURNT.name.a_burnt_village') };
const BURNT_DIG = [[236, 176, -1], [258, 178, -1], [284, 176, -1], [306, 178, -1], [330, 177, -1], [222, 184, 1], [270, 186, 1], [318, 186, 1]];           // (where each man digs)
const BURNT_SEARCH = [[92, 172, 1], [150, 180, -1], [356, 172, 1], [404, 180, -1], [448, 172, 1], [496, 182, -1], [60, 184, 1], [540, 174, -1]];       // (where each man turns the ash over)
const BURNT_STAND = [[232, 180, 1], [248, 186, 1], [216, 187, 1], [306, 180, -1], [322, 186, -1], [290, 188, -1], [200, 180, 1], [338, 180, -1]];       // (and where each stands, at the grave)
function burntFacts() {
  const { t, end, sites } = landStory(BURNT.name, 'watch');
  return { t, end, open: !t.done, rufio: !t.done && t.step >= 1, back: end === 'back', gone: end === 'gone', oath: end === 'oath', graves: !!end, stoned: end === 'back' || end === 'oath', used: landUsed(BURNT.name),
    ...landFolk(sites) };
}
LAND_SCENES[BURNT.name] = { key: 'land_burnt', facts: burntFacts,
  // what was the street
  walk: { top: 150, foot: 188, start: [110, 181],
    rest(f) { const sc = landOn(), now = sceneClock(); if (!sc) return null;
      if (sc.digT !== undefined && now - sc.digT < 12) return BURNT_DIG;
      if (sc.seekT !== undefined && (sc.seekEnd === undefined || now < sc.seekEnd)) return f.stoned ? BURNT_STAND : BURNT_SEARCH;
      return null; } },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_man_digging'), box: [200, 128, 226, 170], at: [190, 176], mark: [213, 120], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [506, 132, 590, 188] : [540, 138, 564, 182], at: f.errand.kind === 'errand_fight' ? [492, 182] : [528, 182], mark: f.errand.kind === 'errand_fight' ? [536, 126] : [552, 132], go: () => landMeet(f.errand) });
    if (f.graves) out.push({ id: 'graves', name: $t('lands.spots.name.the_graves'), box: [232, 152, 316, 170], at: [274, 176], look: f.back ? $t('lands.spots.look.four_and_on_one_a_stone_your_men') : f.oath ? $t('lands.spots.look.four_and_a_stone_on_one_he') : $t('lands.spots.look.four_dug_by_one_man_in_a_night') });
    out.push({ id: 'hearth', name: $t('lands.spots.name.the_hearth'), box: [352, 92, 376, 164], look: $t('lands.spots.look.the_only_thing_here_that_fire') });
    out.push({ id: 'well', name: $t('lands.spots.name.the_well'), box: [448, 128, 484, 166], look: $t('lands.spots.look.the_frame_is_burnt_and_the_water') });
    out.push({ id: 'ash', name: $t('lands.spots.name.the_ash'), box: [60, 150, 180, 166], look: $t('lands.spots.look.it_lies_where_it_fell_fireweed') });
    out.push(landWayOut());
    return out;
  } };
// The fire ran through the middle of the wood. Across the clearing there are still fingers of pine on either side.
function burntWood(R, SE, sun, white) {
  const pal = SE === 3 ? ['#293944', '#3c5153', '#637471'] : ['#223439', '#344f45', '#627459'];
  for (let i = 0; i < 64; i++) {
    const x = i * 10 + (i * 5) % 7, h = 15 + Math.round(wildHash(i, 2, 756) * 25 + Math.abs(x - 280) / 19);
    for (let q = 0; q < h; q += 2) { const w = 1 + Math.round(q * 0.19 + (q % 8) / 3); R(x - w, 122 - h + q, 2 * w, 2, SE === 3 ? '#78858a' : '#65786b'); }
  }
  for (let i = 0; i < 36; i++) {
    const x = i * 17 + (i * 7) % 9, h = 32 + Math.round(42 * wildHash(i, 83, 248)), y = 124 - h;
    if (x < 134 || x > 482 || i % 8 === 1) { landPine(R, x, 124, h, pal, sun, 0, white); continue; }
    const wood = i % 3 ? '#443a3b' : '#62605b', lean = i % 5 - 2;
    landLimb(R, x, 124, x + lean, y, 3, 1, wood);
    for (let j = 0; j < 4; j++) {
      const d = (j + i) % 2 ? -1 : 1, bx = x + d * (5 + (i * 7 + j) % 7), by = y + 2 + j * 7;
      landLimb(R, x + lean, by + 10, bx, by + 3, 2, 1, wood);
      landLimb(R, bx, by + 3, bx + d * (j % 2), by - (i + j) % 7, 1, 1, wood);
    }
  }
  for (let i = 0; i < 5; i++) R(0, 98 + i * 5, 590, 5, 'rgba(225,208,187,' + (0.07 + i * 0.08) + ')');
  R(0, 122, 590, 68, '#978985');
  for (let i = 0; i < 75; i++) {
    const x = Math.round(590 * wildHash(i, 22, 179)), y = 126 + Math.round(36 * wildHash(i, 91, 220));
    landBlob(R, x, y, 7 + i % 29, 2 + i % 3, ['#aa9d96', '#83787a', '#8f8380', '#b9ada1'][i % 4]);
  }
  for (let i = 0; i < 290; i++) R((i * 89 + 7) % 588, 124 + Math.round(wildHash(i, 7, 40) * 39), 1 + (i % 4), 1, ['#d6cbc0', '#564c51', '#77716a'][i % 3]);
  // Below the haze, stumps of the old fence and two scorched trees stand out against the wood.
  for (const [x, n] of [[0, 6], [119, 4], [233, 7], [313, 4], [447, 3], [534, 6]]) {
    const y = 126 + x % 4;
    landLimb(R, x, y - 8, x + n * 9, y - 3, 3, 2, '#615352');
    for (let i = 0; i < n; i++) {
      const u = x + i * 10, h = 6 + (i * 11 + x) % 9;
      R(u, y - h, 3, h, '#4d4344'); R(u, y - h, 1, h - 1, '#967865'); R(u - 2, y, 7, 1, '#756868');
    }
  }
  for (const [x, y, d] of [[31, 58, 1], [310, 76, -1], [577, 68, -1]]) {
    const trunk = '#302b30', glint = '#84604a';
    landLimb(R, x, 132, x + d * 3, y + 21, 9, 6, '#493837', trunk, '#594746');
    landLimb(R, x + d * 3, y + 23, x, y, 6, 3, '#463839', trunk, '#644d41');
    landLimb(R, x - sun * 3, 129, x + d * 3 - sun * 2, y + 21, 1, 1, glint);
    landLimb(R, x + d * 3, y + 28, x + d * 19, y + 14, 4, 1, trunk, trunk, '#493634');
    landLimb(R, x + d * 14, y + 18, x + d * 14, y + 7, 2, 1, trunk);
    landLimb(R, x + d, y + 18, x - d * 16, y + 8, 3, 1, trunk);
    landLimb(R, x - d * 15, y + 9, x - d * 18, y - 4, 2, 1, trunk);
    landLimb(R, x + d * 2, y + 40, x - d * 12, y + 29, 4, 2, trunk, trunk, '#4d3c38');
    for (let i = 0; i < 6; i++) landLimb(R, x, 127, x + (i - 3) * 5, 132 + (i * 7) % 4, 4, 1, trunk, trunk, '#58453e');
  }
  for (const [x, y] of [[18, 132], [164, 140], [294, 132], [434, 126], [488, 144]]) {
    R(x - 9, y, 26, 2, '#766768'); R(x, y - 4, 7, 5, '#494044'); R(x, y - 4, 6, 1, '#ac9280');
    landLimb(R, x + 4, y, x + 11, y - 9, 3, 1, '#3c3134');
  }
}
// Split lintels, loose stones and the one course still left around the house where Rufio digs.
function burntStreet(E) {
  const { R } = E, ash = landWhite(E, '#b29b88');
  const ruins = put => burntRuins(put, sceneSun, E.snow);
  if (sceneKeeps(E.ctx())) landKept(E, 'burnt-houses|' + sceneSun + '|' + (E.snow > 0.03 ? Math.round(72 * E.snow) : 0), 76, 80, ruins);
  else E.bare(() => ruins(R));
  for (const [x, w] of [[60, 96], [332, 92], [500, 78], [196, 126]]) {
    E.stands(164, { deep: 14 });
    R(x, 153, w, 11, '#30262a');
    for (let a = 0; a < w; a += 8) {
      const h = Math.min(8, w - a), y = 146 + Math.round(7 * wildHash(a, x, 346));
      R(x + a, y, h, 154 - y, '#443639'); R(x + a, y, h - 1, 1, ash);
      R(x + a, y + 1, h - 1, 2, '#7a6257');
      R(x + a, 155, h - 1, 3, a % 3 ? '#594747' : '#755d50'); R(x + a + 1, 159, h - 1, 3, '#4b4040');
    }
    if (x === 196) continue;
    for (const [a, b, y] of [[x + 4, x + 43, 144], [x + w - 4, x + 28, 136]]) {
      landLimb(R, a, y, b, 161, 5, 4, '#382c2c', '#1d191f', '#886555');
      landLimb(R, a + 1, y, b, 160, 1, 1, '#211a21');
    }
  }
  E.stands();
  burntHearth(E);
}
// The four red bundles go into the earth in the same order whether the school helps him or he digs alone.
function burntBurial(E, f, digU, goU, finishing, done) {
  const { R } = E;
  if (!f.rufio && !f.graves) return;
  E.shut(232, 162, 316, 168);
  E.bare(() => {
    for (let i = 0; i < 4; i++) {
      const x = 240 + i * 20, at = 0.3 + i * 0.6;
      if (done || (finishing && goU >= at)) {
        landBlob(R, x, 165, 9, 3, '#503b36'); landBlob(R, x, 163, 8, 3, '#77503d');
        R(x - 5, 161, 10, 1, landWhite(E, '#b38255')); R(x - 7, 162, 5, 1, '#a46c47'); R(x + i - 3, 164, 4, 1, '#563830');
        continue;
      }
      if (finishing ? i === 0 || goU > at - 0.4 : f.rufio ? i === 0 : digU > 3 + i * 2) {
        R(x - 7, 163, 15, 5, '#241a20'); R(x - 7, 163, 15, 1, '#533a30'); R(x - 6, 168, 13, 1, '#b09171');
        landBlob(R, x + 10, 163, 4, 2, '#6f4937'); R(x + 8, 162, 4, 1, '#ad7a51');
      }
      if (f.rufio || finishing || digU < 5 + i * 2) {
        R(x - 8, 159, 17, 3, '#301e24'); R(x - 7, 157, 15, 4, '#83262a'); R(x - 4, 156, 9, 3, '#ac3931');
        R(x - 5, 157, 6, 1, '#de6849'); R(x + 5, 156, 3, 4, '#ce6043'); R(x - 3, 157, 1, 4, '#56212a'); R(x + 4, 156, 1, 5, '#582029');
      }
    }
  });
  if (!done || !f.stoned) return;
  E.stands(162);
  R(258, 151, 5, 11, '#554747'); R(258, 149, 5, 3, '#947f72'); R(258, 151, 4, 10, '#ccb194');
  R(259, 149, 3, 1, landWhite(E, '#efe3c6')); R(258, 150, 4, 1, '#ead7b3'); R(258, 151, 1, 8, '#edd5ad');
  R(260, 153, 2, 1, '#8e7962'); R(260, 155, 2, 1, '#917965');
  if (E.season !== 3) { R(255, 163, 2, 2, '#e8c040'); R(265, 163, 2, 2, '#f1ead8'); R(256, 162, 1, 1, '#fff1af'); R(263, 164, 2, 1, '#829246'); }
  E.stands();
}
// Behind the street the last rafters stand against the sky. The back walls and everything fallen inside
// them are seen through the gaps in the timber. The near wall gives each house its foot.
function burntRuins(R, sun, snow) {
  const pitch = '#1c191f', bark = '#3b3030', edge = sun > 0 ? 0 : 4, top = landWhite({ snow }, '#a48364');
  const beam = (x, y, u, v) => {
    landLimb(R, x, y, u, v, 5, 4, bark, pitch, '#705044');
    for (let i = 0; i < 12; i++) { const k = wildHash(i, x, y); R(x + k * (u - x) - 1, y + k * (v - y) - 1, 2, 1, i % 4 ? pitch : top); }
  };
  const post = (x, y) => {
    R(x, y, 6, 153 - y, pitch); R(x + edge, y, 2, 151 - y, bark);
    for (let i = 0; i < 6; i++) R(x + i, y - (i * 7 + x) % 5, 1, 6 + i, i === edge ? '#926346' : pitch);
    for (let i = 0; i < 8; i++) R(x + (i * 7 + y) % 5, y + wildHash(i, x, 79) * (144 - y), 1, 4, i % 3 ? '#59403a' : '#bd7953');
  };
  const room = (x, w, high, side) => {
    R(x, 140, w, 14, '#342c30');
    for (let i = 0; i < w; i += 4) {
      const h = Math.round(high * Math.max(0, 1 - Math.abs(i - side) / 36) + wildHash(i, x, 222) * 9), y = 140 - h;
      R(x + i, y, 4, h + 9, '#544647'); R(x + i, y + 1, 4, h >> 1, '#826657'); R(x + i, y, 4, 1, top);
      if (h > 12) R(x + i, y + 3, 3, Math.floor(h * 0.35), '#a98a6a');
    }
    for (let i = 0; i < 62; i++) {
      const px = x + Math.floor(wildHash(i, x, 168) * (w - 6)), py = 138 + Math.floor(wildHash(i, x, 169) * 14);
      R(px, py, 2 + i % 4, 2, [pitch, bark, '#805544', '#655555'][i % 4]);
    }
  };
  room(60, 96, 30, 18);
  R(75, 120, 12, 18, pitch); R(77, 121, 1, 15, '#ab805d'); R(73, 118, 16, 3, bark); R(73, 138, 16, 2, '#bc9169');
  post(63, 102); post(93, 88); post(147, 125);
  beam(58, 109, 99, 83); beam(96, 84, 127, 108); beam(65, 108, 111, 108); beam(95, 111, 143, 151);
  beam(147, 126, 111, 152); beam(68, 131, 104, 151); beam(96, 85, 77, 102);
  room(332, 92, 22, 67); post(336, 126); post(389, 108); post(415, 96);
  beam(381, 115, 422, 94); beam(418, 99, 375, 150); beam(340, 129, 386, 152); beam(387, 125, 421, 125);
  room(500, 76, 20, 11); post(502, 104); post(524, 117); post(566, 135);
  beam(499, 110, 531, 117); beam(509, 113, 552, 151); beam(527, 120, 567, 150); beam(569, 136, 529, 152);
  // Splinters of tile still hanging on the battens.
  for (const [x, y, d] of [[58, 106, -1], [385, 110, -1], [498, 107, 1]]) for (let i = 0; i < 4; i++) {
    const xx = x + i * 5, yy = y + (d < 0 ? -3 : 1) * i;
    R(xx, yy, 5, 4, '#612f29'); R(xx, yy, 4, 2, '#a45135'); R(xx, yy, 5, 1, landWhite({ snow }, '#e48f54'));
  }
}
// The one chimney is streaked black from the lintel up. In the well a little of the sky can still be seen.
function burntHearth(E) {
  const { R, T } = E, left = sceneSun > 0, cap = landWhite(E, '#dbb68c');
  landCast(E, 354, 164, 20, 68); E.stands(164);
  R(354, 95, 20, 56, '#38292b');
  for (let i = 0; i < 12; i++) {
    const y = 97 + i * 4, split = 359 + (i * 7) % 10;
    R(355, y, 18, 3, i % 3 ? '#9b7155' : '#826556'); R(split, y, 1, 3, '#503632');
    R(left ? 355 : 369, y, 4, 3, '#c8996d'); R(left ? 368 : 355, y, 5, 3, '#664940');
    R(362 + (i % 3), y, 2 + (i >> 1), 4, 'rgba(26,19,28,.48)');
  }
  for (const [x, y, w] of [[351, 92, 26], [353, 97, 22], [352, 137, 24], [349, 142, 30]]) {
    R(x, y, w, 5, '#3e2929'); R(x + 1, y + 1, w - 2, 2, '#a1583f'); R(x, y, w, 1, cap); R(x + 7, y, 1, 3, '#6c382d');
  }
  R(350, 147, 28, 17, '#211b21'); R(358, 148, 12, 16, '#110f17');
  for (const x of [351, 372]) for (let i = 0; i < 4; i++) {
    R(x, 147 + i * 4, 5, 3, i % 2 ? '#886955' : '#9b7356'); R(x, 147 + i * 4, 4, 1, '#c38c64');
  }
  R(356, 147, 16, 2, '#634136'); R(357, 149, 2, 3, '#543630'); R(369, 149, 2, 3, '#543630');
  R(356, 162, 16, 2, '#665258'); R(360, 161, 7, 1, '#99837c');
  E.stands(164, { deep: 6 });
  R(450, 149, 32, 15, '#393036');
  for (let i = 0; i < 4; i++) {
    const x = 451 + i * 8;
    R(x, 156, 7, 3, i === 3 ? '#635452' : '#978171'); R(x, 156, 6, 1, '#bdab91');
    R(x - 1, 160, 7, 3, i === 0 ? '#59494a' : '#7d6b61');
  }
  R(450, 149, 32, 7, '#877265'); R(451, 149, 30, 1, cap); R(453, 150, 26, 4, '#1f232d');
  R(455, 152, 22, 2, '#446479'); R(456 + Math.sin(T * 2) * 2, 152, 6, 1, '#a1cccd'); R(470, 153, 3, 1, '#81afb9');
  R(450, 154, 32, 1, cap);
  for (const x of [448, 480]) { R(x, 126, 4, 28, '#241c22'); R(x + 1, 126, 1, 24, '#815138'); R(x, 131, 4, 2, '#aa8060'); }
  R(446, 124, 27, 5, '#281d21'); R(447, 124, 25, 1, landWhite(E, '#795641')); R(471, 125, 5, 1, '#5a4033');
  R(481, 121, 1, 5, '#423331'); R(483, 122, 1, 5, '#302426');
  for (let i = 0; i < 3; i++) R(462 + i * 2, 123, 1, 7, '#bc8a4f');
  R(466, 129, 1, 12, '#8e6339'); R(463, 140, 7, 2, '#48332e'); R(462, 142, 9, 7, '#3a2a28');
  R(463, 142, 6, 6, '#95613d'); R(464, 142, 1, 6, '#bc8351'); R(462, 143, 9, 1, '#bbafa0'); R(463, 147, 7, 1, '#ad9e8c');
  E.stands();
}
PLACE_SCENES.land_burnt = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = burntFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const ashL = '#b9aaa0', ashD = '#635759', char = '#1c191f';
  const { scn, me, nearTo } = landHere(BURNT.name);
  // what the place remembers while it is looked at: the school set to dig with him (digT), Rufio just gone his way (goT; joined: with the school), the ash just searched or the grave stood at (seekT)
  if (scn) { if (scn.openWas === true && f.back) scn.digT = T; if (scn.openWas === true && (f.gone || f.oath)) { scn.goT = T; scn.joined = f.oath; scn.recruit = f.oath && G.roster.length ? G.roster[G.roster.length - 1].id : undefined; }
    if (scn.usedWas === false && f.used) { scn.seekT = T; scn.seekEnd = undefined; }
    if (scn.seekT !== undefined && scn.seekEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.seekT > 9) scn.seekEnd = T + 7; } }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const digU = scn && scn.digT !== undefined ? T - scn.digT : 99, goU = scn && scn.goT !== undefined ? T - scn.goT : 99, digging = digU < 12;
  const FIN = 2.6, finishing = (f.gone || f.oath) && goU < FIN;      // (he finishes the last of them before he will go anywhere)
  const done = f.graves && !digging && !finishing;      // (the graves are filled once the digging is over)
  // (and the man who has sworn walks from the grave to his place in the file: he is kept out of it until he has finished, and then begins from where he dug)
  if (scn && scn.recruit !== undefined && scn.party) { if (finishing) delete scn.party.men[scn.recruit]; else { scn.party.men[scn.recruit] = { x: 214, y: 170, d: -1, walk: 0, moving: false, pose: '' }; scn.recruit = undefined; } }
  const wood = put => burntWood(put, SE, sun, E.snow > 0.3);
  if (sceneKeeps(ctx)) landKept(E, 'burnt|' + SE + '|' + sun + '|' + (E.snow > 0.3), 38, 152, wood);
  else E.bare(() => wood(R));
  landAir(E, 122, { far: 10, to: 164 });
  E.wet(122);
  landSnow(E, 122, 68);
  burntStreet(E);
  // The breeze rolls the last wisps of smoke away from the timbers. The coals show after dark.
  for (const [x, y] of [[88, 137], [141, 148], [403, 151], [535, 157]]) {
    if (night > 0.4) landFaint(E, landAfter(night, 0.4), () => {
      const k = 0.6 + 0.35 * Math.sin(T * 3 + x);
      E.glow(x, y, (7 + 5 * k) * landAfter(night, 0.4));
      R(x - 2, y, 6, 1, '#9a3626'); R(x, y - 1, k > 0.5 ? 3 : 1, 1, '#f97e37'); R(x + 5, y + 2, 1, 1, '#ee6d2d');
    });
    for (let i = 0; i < 8; i++) {
      const u = (T * 0.115 + x * 0.07 + i / 8) % 1, w = 2 + Math.round(u * 6);
      const ax = x + u * (12 + gust * 32) + Math.sin(T * 0.84 + u * 9 + x) * (2 + u * 6), ay = y - u * 55;
      R(ax - w, ay - 4, 2 * w, 7, 'rgba(203,194,184,' + (0.19 * (1 - u)).toFixed(3) + ')');
      R(ax - w + 2, ay - 5, w + 2, 5, 'rgba(246,227,209,' + (0.10 * (1 - u)).toFixed(3) + ')');
    }
  }
  // Fireweed returns in the gaps in the stone. The last few seed heads stand until the snow.
  if (SE !== 3) for (const fx of [12, 27, 53, 143, 157, 181, 328, 344, 408, 435, 485, 497, 557, 582]) for (let i = 0; i < 3; i++) {
    const x = fx + i * 3, y = 159 + (x * 7) % 5, h = 8 + (x * 7 + fx * 5) % 11, sw = Math.round(Math.sin(T * 1.3 + x / 10) * (0.65 + gust * 2)), green = SE === 2 ? '#8c6844' : '#527047';
    E.stands(y, { open: true });
    landLimb(R, x, y - 1, x + sw, y - h, 1, 1, green);
    R(x - 2, y - 4, 2, 1, green); R(x + 1, y - 6, 2, 1, green); R(x + sw, y - h - 1, 1, 2, SE === 2 ? '#dcc58b' : '#f4c0c5');
    for (let j = 1; j < 6; j++) R(x + sw - j % 2, y - h + j, 2, 1, SE === 2 ? '#ad854a' : j % 2 ? '#bd427c' : '#f27fa3');
    E.stands();
  }
  // Crows drop off a rafter and beat up over the clearing when a man comes close.
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => {
    for (const [x, y] of [[96, 81], [417, 92], [527, 115]]) {
      const fly = nearTo(x, 176, 46), u = fly ? (T * 0.34 + x * 0.11) % 1 : 0, dx = Math.round(x + u * 57), dy = y - Math.round(u * 52);
      const dip = !fly && Math.sin(T * 1.2 + x) > 0.7 ? 2 : 0;
      E.stands(dy, { open: true });
      R(dx - 4, dy - 5, 7, 4, char); R(dx + 1, dy - 7 + dip, 3, 4, char); R(dx + 4, dy - 6 + dip, 2, 1, '#906a47'); R(dx + 3, dy - 6 + dip, 1, 1, '#e6b978');
      R(dx - 7, dy - 4, 4, 2, char); R(dx - 4, dy - 5, 5, 1, '#49424c');
      if (fly) { const flap = Math.round(Math.sin(T * 14) * 7); landLimb(R, dx - 2, dy - 4, dx - 6, dy - 4 + flap, 3, 1, char); }
      else { R(dx - 2, dy - 1, 1, 2, char); R(dx + 1, dy - 1, 1, 2, char); }
      E.stands();
    }
  });
  E.bare(() => {
    R(0, 164, 590, 26, '#847675'); landFringe(E, 164, ashD, 4);
    for (let i = 0; i < 24; i++) landBlob(R, i * 26, 165 + (i * 7) % 5, 12 + i % 7, 3, '#665b5b');
    for (let i = 0; i < 145; i++) R((i * 97 + 13) % 588, 167 + Math.round(wildHash(i, 8, 22) * 21), 2 + i % 7, 1, i % 3 ? ashD : ashL);
    for (let i = 0; i < 16; i++) {
      const x = (i * 173 + 50) % 570, y = 172 + (i * 29) % 17;
      R(x, y, 6 + (i % 3) * 3, 2, char); R(x, y, 4, 1, '#5c4239'); R(x + 7, y - 2, 3, 1, '#b09689');
    }
    for (let i = 0; i < 7; i++) { const x = 176 - i * 6, y = 170 + i * 3 + i % 2; R(x, y, 2, 2, ashD); R(x - 1, y - 1, 1, 1, ashD); R(x + 1, y - 1, 1, 1, ashD); }
  });
  landFoot(E, 164);
  E.wetOn(164);
  if (E.snow > 0.03) { ctx.globalAlpha = 0.55 * E.snow; R(0, 164, 590, 26, '#eef3f9'); ctx.globalAlpha = 1; }
  burntBurial(E, f, digU, goU, finishing, done);
  // ---- whoever is here ----
  const people = [], ru = { tunic: '#8a2a20', skin: TOWN_SKINS[2], hair: '#2a1c14' };
  // Rufio, digging: he does not stop for whoever comes; nor while the school digs with him
  if (f.rufio || (f.back && digging) || finishing) people.push([169, () => { const dn = Math.sin(T * 4) > 0; E.P(214, 169, 1, Object.assign(landSpade(dn), ru)); if (dn) R(224, 161, 2, 2, '#5a4a3a'); R(196, 150, 5, 8, '#8d9094'); R(196, 150, 5, 1, '#c1c7cc'); R(192, 152, 3, 10, '#a8261c'); }]);      // (his helmet and his shield laid by)
  else if ((f.gone || f.oath) && goU < FIN + 8 && !scn.joined) people.push([176, () => { const u = (goU - FIN) / 8, gx = Math.round(214 + u * 400); E.P(gx, 176, 1, Object.assign({ moving: true, walk: T * 8, hand: [3, -23], held: { to: [-9, -30], c: '#7a5a2a', tip: '#8d9094' } }, ru)); }]);      // off by the north road, his spade on his shoulder
  else if (f.back && digU < 20) people.push([170, () => { E.P(244, 172, 1, Object.assign({ face: 'down' }, ru)); }]);                                                                                 // (and stood at the stone, after, his head down)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[530, 176], [552, 184], [572, 176]])]);      // those who camp in what is left of it
    else people.push([178, () => { E.P(552, 178, -1, townsman(5)); R(560, 172, 12, 5, '#e8e2d2'); R(560, 172, 12, 1, '#f8f4ea'); }]);                                                                         // somebody waiting, with a thing to be buried or a person to be found
  }
  people.push(...landParty(E, { from: 0, mule: [40, 181], lanista: [110, 181],
    pose: (x, y, d, look) => { const dn = digging && Math.sin(T * 4 + x) > 0, pk = !digging && !f.stoned && Math.sin(T * 3 + x) > 0; E.P(x, y, d, Object.assign(digging ? landSpade(dn) : f.stoned ? { face: 'down' } : landStick(pk), look)); if (dn) R(x + (d > 0 ? 10 : -12), y - 8, 2, 2, '#5a4a3a'); if (pk) R(x + (d > 0 ? 8 : -10), y - 3, 2, 2, ashL); },      // (digging; or stood at the grave; or turning the ash over with a stick)
    at: [[88, 180], [70, 187], [52, 181], [34, 188], [98, 189], [16, 184], [78, 173], [60, 172]], rest: null }));
  E.byDepth(people);
  landShown(E, BURNT.name, f);
} };

// =====================================================================================================
// THE FISHERS' HUTS
// On the shore: three huts of driftwood and thatch above the shingle, nets on their poles, a fire where the catch
// is split and grilled, and the boats. Where the boats are is the story. While the whale along the shore is not
// whole they are every one drawn up, the nets dry, and Mamma Tutia sits and speaks for the village. If the jawbone
// went back they are out, small sails on the water; if the bones were carted away, half of them lie keel up for
// good.
// =====================================================================================================
const FISHERS = { name: $t('lands.FISHERS.name.the_fishers_huts') };
const FISHERS_SEATS = [[336, 176, 1], [348, 186, 1], [322, 186, 1], [390, 176, -1], [378, 187, -1], [404, 186, -1], [310, 177, 1], [416, 177, -1]];      // (where round the fire each man sits to his fish)
function fishersFacts() {
  const { t, end, sites } = landStory(FISHERS.name, 'whale');
  return { t, end, open: !t.done, out: end === 'back' || end === 'cast', carted: end === 'carted', used: landUsed(FISHERS.name),
    ...landFolk(sites) };
}
LAND_SCENES[FISHERS.name] = { key: 'land_fishers', facts: fishersFacts,
  // the shingle below the huts
  walk: { top: 150, foot: 188, start: [110, 181],
    rest: f => (f.used ? FISHERS_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_old_woman_of_the'), box: [250, 132, 276, 168], at: [240, 174], mark: [263, 113], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [506, 132, 590, 188] : [544, 138, 568, 182], at: f.errand.kind === 'errand_fight' ? [492, 182] : [532, 182], mark: f.errand.kind === 'errand_fight' ? [536, 126] : [556, 132], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'tutia', name: $t('lands.spots.name.mamma_tutia'), box: [250, 132, 276, 168], look: f.out ? $t('lands.spots.look.she_is_mending_a_net_and_does') : f.carted ? $t('lands.spots.look.she_looks_at_you_once_and_then') : $t('lands.spots.look.she_speaks_for_the_whole_village') });
    out.push({ id: 'boats', name: $t('lands.spots.name.the_boats'), box: [430, 138, 540, 164], look: f.out ? $t('lands.spots.look.one_drawn_up_for_its_seams_to_be') : f.carted ? $t('lands.spots.look.half_of_them_keel_up_on_the') : $t('lands.spots.look.every_one_drawn_up_in_perfect') });
    out.push({ id: 'nets', name: $t('lands.spots.name.the_nets'), box: [284, 124, 342, 160], look: f.out ? $t('lands.spots.look.wet_and_full_of_weed_and_being') : $t('lands.spots.look.dry_as_a_bone_a_net_is_not_meant') });
    out.push({ id: 'huts', name: $t('lands.spots.name.the_huts'), box: [60, 104, 236, 150], look: $t('lands.spots.look.driftwood_thatch_and_a_ships') });
    out.push(landWayOut());
    return out;
  } };
// The far shore of the inlet and the shingle can be kept together. The light on the water, the sails
// and the edge of the breaking wave belong to this moment.
function fishersBay(R) {
  R(0, 96, 590, 46, '#386984'); R(0, 96, 590, 1, '#a2c4c9');
  R(0, 100, 590, 7, '#447d96'); R(0, 107, 590, 10, '#408598'); R(0, 117, 590, 14, '#38909b'); R(0, 131, 590, 11, '#73b1ae');
  for (let i = 0; i < 255; i++) {
    const x = (i * 167) % 590, y = 98 + Math.floor(wildHash(i, 47, 209) * 41);
    R(x, y, 3 + i % 17, 1, y > 125 ? (i % 4 ? '#5ba6a9' : '#90c4ba') : (i % 4 ? '#5393a7' : '#336d8c'));
  }
  for (const [x, d, w] of [[0, 1, 87], [586, -1, 68]]) {
    for (let a = 0; a < w; a += 4) {
      const u = x + d * a, h = Math.round((1 - a / w) * 17 + wildHash(a >> 3, x, 792) * 6);
      R(u, 102 - h, 4, h, '#616b70'); R(u, 102 - h, 3, h - 2, '#887e74'); R(u, 102 - h, 4, 2, '#748364');
      if (a % 12 === 0 && h > 8) R(u, 104 - h, 2, h - 6, '#b39e82');
      if (h > 6) {
        R(u, 100 - h, 3, 3, a % 8 ? '#56706a' : '#5d7562'); R(u + 1, 99 - h, 2, 1, '#798d66');
        R(u, 100, 4, 2, '#4d5c64'); R(u + 2, 104 - h + (a % 3), 2, 2, '#a69a84');
        if (a % 16 === 4) { R(u, 91 - h, 2, 10, '#3d5b55'); R(u + 1, 89 - h, 1, 4, '#475d51'); R(u - 1, 94 - h, 1, 5, '#5e7759'); }
      }
      if (a % 8 === 0) { R(u, 103, 6, 1, '#7ba6aa'); R(u + 3, 104 + a % 3, 8, 1, '#659099'); }
    }
    R(d === 1 ? 0 : 590 - w, 102, w, 1, '#a6cecd');
  }
  R(0, 142, 590, 48, '#dfc398'); R(0, 142, 590, 6, '#bd9c79');
  for (let i = 0; i < 44; i++) {
    const x = Math.round(wildHash(i, 21, 453) * 590), y = 148 + Math.round(wildHash(i, 31, 456) * 39);
    landBlob(R, x, y, 10 + (i * 7) % 31, 2 + i % 2, i % 3 ? '#d7b98c' : '#e8cc9d');
  }
  for (let i = 0; i < 310; i++) {
    const x = (i * 89 + 7) % 588, y = 144 + Math.round(wildHash(i, 7, 44) * 44), w = 1 + i % 4;
    R(x, y, w, 1, ['#c4a079', '#fae2b3', '#a68869', '#817568'][i % 4]);
    if (i % 6 === 0) { R(x - 1, y - 1, w, 1, '#a08b77'); R(x, y - 2, 2, 1, '#ffe0ac'); }
  }
  for (let i = 0; i < 16; i++) {
    const x = (i * 157 + 20) % 570, y = 144 + (i % 3);
    R(x, y, 12 + i % 7, 1, '#656345'); R(x + 2, y - 1, 6, 1, '#75814b'); R(x + 8, y + 1, 3, 1, '#899245');
  }
}
function fishersTide(E, rough) {
  const { R, T, wx } = E;
  if (sceneKeeps(E.ctx())) landKept(E, 'fishers-bay', 60, 130, fishersBay);
  else E.bare(() => fishersBay(R));
  E.water(0, 97, 590, 41, { far: true }); landGlitter(E, 97, 41);
  for (let i = 0; i < 48; i++) {
    const u = (T * (0.09 + rough * 0.05) + i * 0.19) % 1;
    landFaint(E, 0.74 * Math.sin(u * Math.PI), () => R((i * 97 + 11) % 580 + u * 8, 101 + (i * 7) % 33, 3 + (i % 4) * 4, 1, '#d4f3ea'));
  }
  const phase = T * 0.8 + sceneRun('gust', T, wx.gust || 0) * 0.9;
  E.bare(() => {
    for (let x = 0; x < 590; x += 8) {
      const y = 138 + Math.round((1 + rough * 2) * Math.sin(phase + x / 41) + Math.sin(x / 12 + phase * 1.6));
      if (y < 142) R(x, y, 8, 142 - y, '#c2b18b');
      R(x, y - 2, 8, 2, '#90cac3'); R(x, y, 8, 2, '#dff2de');
      if (Math.sin(x + phase) > -0.3) R(x + 1, y - 1, 4, 2, '#fffce5');
      if (x % 24 === 0) R(x + 3, y + 2, 3, 1, '#eee2bc');
    }
  });
}
// Three lugsails between the poles and the headland. Each has the colour of the rail on its own boat.
const FISHERS_BOATS = [[420, 160, '#357c83'], [476, 158, '#a94430'], [448, 151, '#297384'], [508, 150, '#c68336']];
function fishersSails(E, gust, rough) {
  const { R, T } = E, wind = sceneRun('gust', T, gust);
  for (let b = 0; b < 3; b++) {
    const x = Math.round(356 + b * 79 + Math.sin(T * 0.05 + b * 2) * 24);
    const y = 112 + b * 6 + Math.round(Math.sin(T * 1.3 + wind * 1.2 + b * 2) * (1 + rough * 1.5)), stripe = FISHERS_BOATS[b + 1][2];
    const h = 13 + b * 3;
    R(x - 10, y + 1, 21, 1, '#214759'); R(x - 8, y + 2, 16, 1, '#284554');
    R(x - 11, y - 1, 23, 2, '#593826'); R(x - 11, y - 1, 23, 1, stripe); R(x + 10, y - 3, 2, 3, '#513733');
    R(x - 2, y - h - 5, 1, h + 4, '#634434'); R(x - 1, y - h - 5, 5, 2, stripe); R(x + 4, y - h - 5, 2, 1, stripe);
    for (let i = 0; i < h; i++) {
      const bulge = Math.round(Math.sin(i / h * Math.PI) * (1.5 + gust * 2)), w = 2 + b + Math.round(i / h * 9);
      R(x - 1 + bulge, y - h - 2 + i, w, 1, i === h - 3 ? stripe : '#ffefc6');
      R(x - 2 + bulge, y - h - 2 + i, 1, 1, '#d4af83');
      if (i > 3) R(x - 4 - (i >> 2), y - h + i - 1, 1 + (i >> 2), 1, '#ddc6a2');
    }
    R(x - 14, y + 3, 18, 1, '#9bc6c6'); R(x + 6, y + 3, 5, 1, '#d2e6d6');
  }
}
const FISHERS_HUTS = [[64, 46, 119, 88, 3, '#3a7980'], [124, 52, 111, 72, -2, '#a44331'], [190, 44, 121, 93, -4, '#3d7164']];
// Everything under the straw is ship timber. The roof is carried down over the wall, bound in three
// courses and weighted at the ridge. Only the dressing within those shapes is kept on a sheet.
function fishersThatch(R, sun, snow) {
  const rope = landWhite({ snow }, '#dfb36a'), straw = landWhite({ snow }, '#ffda81');
  for (const [x, w, eave, top, lean, paint] of FISHERS_HUTS) {
    const mid = x + (w >> 1), ridge = mid + lean;
    for (let a = 1; a < w - 2; a += 4) {
      const col = ['#855236', '#965f3e', '#73432d', '#ab7247'][((a >> 2) + x) % 4];
      R(x + a, eave, 3, 148 - eave, col); R(x + a + (sun > 0 ? 0 : 2), eave + 3, 1, 144 - eave, '#c58955');
      R(x + a + 1, eave + 5 + (a * 5) % 9, 1, 6, '#693c2b');
    }
    R(x, eave + 2, w, 6, '#563526'); R(x, eave + 9, w, 2, '#673f2a');
    R(x, 145, w, 3, '#593a2d'); R(x, 145, w, 1, '#c3824a');
    if (w > 50) {
      const u = x + w - 13;
      R(u, 130, 2, 7, '#46352e'); R(u - 2, 131, 6, 2, '#edbe74');
      for (let i = 0; i < 3; i++) {
        const r = 5 - i;
        R(u - r, 133 + i, 2, 8, '#735235'); R(u + r, 133 + i, 2, 8, '#60452f');
        R(u - r + 1, 133 + i, r * 2, 1, '#d39f58'); R(u - r + 1, 140 - i, r * 2, 1, '#c28f55');
      }
      R(u + 4, 139, 1, 7, '#dda455');
    }
    for (const post of [x + 1, x + w - 5]) {
      R(post, eave + 4, 4, 143 - eave, '#4d3026'); R(post + 1, eave + 5, 2, 141 - eave, '#966342');
      for (const y of [eave + 8, 142]) { R(post, y, 4, 3, '#704633'); R(post, y, 4, 1, '#deb67b'); }
    }
    for (let y = top; y < eave; y++) {
      const t = (y - top) / (eave - top), a = ridge - 3 - Math.floor(t * (ridge - x + 3)), b = ridge + 3 + Math.floor(t * (x + w - ridge + 3));
      const seam = Math.floor(t * 30) % 10;
      R(a, y, b - a, 1, seam > 7 ? '#81512b' : seam > 4 ? '#ba782e' : '#d99b40');
      for (let u = a + 2; u < b - 1; u += 3) {
        const k = wildHash(u, y, x);
        R(u, y, k > 0.4 ? 2 : 1, 1, k < 0.36 ? '#a5672e' : seam > 7 ? '#df9b45' : '#f2bb55');
      }
      if (snow > 0.03 && (seam < 2 || t < 0.15)) {
        R(a + 1, y, b - a - 2, 1, landWhite({ snow }, '#d5a34c'));
        if (seam === 0 && b - a > 10) R(a + 4, y, b - a - 9, 1, landWhite({ snow }, '#ffdd88'));
      }
      const bright = sun > 0 ? a : b - 2;
      R(bright, y, 2, 1, straw); R(sun > 0 ? b - 2 : a, y, 2, 1, '#86532c');
    }
    for (let i = 0; i < w + 8; i += 2) {
      const xx = x - 4 + i, n = Math.round(wildHash(i, x, 88) * 4);
      R(xx, eave - 2, 2, 4 + n, '#714023'); R(xx, eave - 3, 1, 4 + n, i % 6 ? '#df963c' : '#f0c264');
    }
    for (const d of [-1, 1]) {
      const u = mid + d * Math.round(w * 0.37);
      landLimb(R, ridge + d, top + 1, u, eave + 2, 2, 2, '#754229');
      landLimb(R, ridge + d, top + 1, u, eave + 2, 1, 1, rope);
      R(u - 1, eave + 1, 3, 4, '#4d3027'); R(u, eave + 2, 1, 2, '#dbaf60');
    }
    R(ridge - 5, top - 1, 10, 3, '#754329'); R(ridge - 4, top - 1, 8, 1, straw);
    // A little round vent in the high roof, and a painted shutter beside each door.
    if (w > 50) {
      R(ridge - 5, top + 16, 11, 10, '#81502e'); R(ridge - 3, top + 14, 7, 14, '#825332');
      landBlob(R, ridge, top + 21, 5, 6, '#d0954b'); landBlob(R, ridge, top + 21, 4, 5, '#352729');
      R(ridge, top + 17, 1, 9, '#a86a43'); R(ridge - 4, top + 21, 8, 1, '#c48b4b');
    }
    const windowX = x === 190 ? x + w - 13 : x + 5;
    R(windowX, 129, 9, 11, '#3b2522'); R(windowX + 1, 130, 7, 8, paint); R(windowX + 4, 130, 1, 8, '#473835');
    R(windowX, 132, 9, 1, '#bca273'); R(windowX - 1, 139, 11, 2, '#b88048');
    R(mid - 8, 125, 16, 23, '#533226'); R(mid - 6, 127, 12, 21, '#241b22'); R(mid - 7, 128, 1, 19, '#c48746');
    R(mid - 11, 123, 22, 4, '#3f2825'); R(mid - 10, 123, 20, 1, '#d29959'); R(mid - 9, 124, 18, 2, paint);
    for (const dx of [-11, 8]) { R(mid + dx, 121, 3, 4, '#623727'); R(mid + dx, 121, 3, 1, '#d9a263'); R(mid + dx + 1, 124, 1, 1, '#ffdea0'); }
  }
}
function fishersHuts(E) {
  const { R, T, sky, snow } = E, dusk = landAfter(sky.night, 0.45);
  for (const [x, w, eave, top, lean] of FISHERS_HUTS) {
    const ridge = x + (w >> 1) + lean;
    landCast(E, x, 152, w, 152 - top);
    E.stands(152);
    R(x, eave, w, 152 - eave, '#482f29'); R(x, 148, w, 2, '#714832');
    R(x - 5, eave - 1, w + 10, 4, '#552f26');
    for (let y = top; y < eave; y++) {
      const t = (y - top) / (eave - top), a = ridge - 4 - Math.floor(t * (ridge - x + 3)), b = ridge + 4 + Math.floor(t * (x + w - ridge + 3));
      R(a, y, b - a, 1, '#613d2a');
    }
    for (let i = 0; i < w + 8; i += 2) R(x - 4 + i, eave - 2, 2, 4 + Math.round(wildHash(i, x, 88) * 4), '#714023');
    R(ridge - 5, top - 2, 10, 3, '#513327');
    if (w > 50) { R(160, 69, 6, 21, '#6c4136'); R(160, 69, 2, 21, '#b06d43'); R(158, 66, 10, 4, '#58372e'); R(159, 66, 8, 1, landWhite(E, '#d58b59')); }
    R(x + (w >> 1) - 7, 148, 14, 3, '#bf894e');
  }
  E.stands();
  const dress = put => fishersThatch(put, sceneSun, snow);
  if (sceneKeeps(E.ctx())) landKept(E, 'fishers-huts|' + sceneSun + '|' + (snow > 0.03 ? Math.round(snow * 72) : 0), 70, 79, dress);
  else E.bare(() => dress(R));
  if (dusk) for (const [x, w] of FISHERS_HUTS) {
    const mid = x + (w >> 1);
    landFaint(E, dusk, () => {
      R(mid - 5, 128, 10, 20, '#8c432a'); R(mid - 4, 129, 8, 19, '#ca6a2b'); R(mid - 2, 132, 5, 16, '#ef9735');
      R(mid - 5, 142, 10, 2, '#693624'); R(mid + 1, 127, 1, 5, '#552f21'); R(mid, 132, 3, 4, '#ffe496');
    });
    E.glow(mid, 137, dusk * 19);
  }
  beaconSmoke(E, 163, 64, 39, landBy(sky.night, 0.8), '#ebe1d2');
  E.stands(152); R(112, 124, 1, 28, '#513427'); R(101, 128, 24, 2, '#74472a');
  for (let i = 0; i < 4; i++) {
    const x = 103 + i * 5, y = 131 + i % 2;
    R(x + 1, 128, 1, 4, '#d7b07f'); R(x, y, 3, 7, '#81462d'); R(x, y, 2, 6, '#dfa963'); R(x, y + 1, 1, 4, '#fbe6ae');
    R(x - 1, y + 7, 2, 1, '#6f5450'); R(x + 2, y + 7, 2, 1, '#6f5450');
  }
  E.stands(152); R(238, 140, 12, 12, '#482e23');
  for (let x = 239; x < 250; x += 3) R(x, 140, 2, 11, '#985c30');
  for (const y of [141, 148]) { R(238, y, 12, 2, '#374148'); R(239, y, 8, 1, '#95a1a0'); }
  R(240, 134, 8, 6, '#874128'); R(241, 135, 4, 4, '#ce6436'); R(241, 132, 6, 2, '#713e2b'); R(241, 132, 5, 1, '#e79049');
  E.stands();
  if (sky.night < 0.6) landFaint(E, landBy(sky.night, 0.6), () => beaconGull(R, 208, -1, T, 90));
}
// Each length of net is laced between two poles. With the boats out, its floats hang low over weed
// and a little water runs from the weights.
function fishersNets(E, wet) {
  const { R, T } = E;
  E.stands(162);
  for (const x of [286, 312, 338]) {
    R(x, 119, 2, 43, '#513628'); R(x, 119, 1, 40, '#aa7241'); R(x - 1, 119, 4, 2, '#694123');
    R(x - 1, 122, 4, 5, '#77502f'); R(x - 1, 123, 4, 1, '#f4c96d'); R(x - 1, 125, 4, 1, '#d7a458');
  }
  for (const a of [287, 313]) for (let i = 1; i < 26; i++) {
    const x = a + i, sag = Math.round(Math.sin(i * Math.PI / 26) * (wet ? 5 : 2)), y = 124 + sag, h = wet ? 22 : 17;
    R(x, y, 1, 2, '#60422d');
    for (let j = 2; j < h; j++) if ((i + j) % 6 === 0 || (i + 24 - j) % 6 === 0) R(x, y + j, 1, 1, wet ? '#264652' : '#805c40');
    R(x, y + h, 1, 1, wet ? '#405449' : '#916c45');
    if (i % 6 === 3) {
      R(x - 1, y - 1, 3, 4, '#9d4026'); R(x - 1, y - 1, 3, 2, '#ed8039'); R(x - 1, y - 1, 2, 1, '#ffe293');
      R(x, y + h + 1, 2, 2, '#5a5350');
      if (wet) {
        R(x - 1, y + h - 6, 2, 6, '#546433'); R(x + 1, y + h - 5, 2, 3, '#819047');
        const fall = (T * 0.72 + x * 0.17) % 1;
        if (fall < 0.56) R(x, y + h + 2 + fall * fall * 13, 1, 2, '#d1f9eb');
      }
    }
  }
  E.stands();
}
// The same four hulls are seen from the beach or under sail. Two lie bottom up for good if the bones went by cart.
function fishersBoat(E, hull, over, mend) {
  const { R } = E, [x, y, c] = hull;
  E.stands(y + 1, { deep: 6 });
  R(x - 2, y + 1, 50, 2, 'rgba(50,28,21,.23)');
  if (over) {
    for (let i = 0; i < 5; i++) {
      const u = x + i * 2, v = y - i * 2 - 1, w = 46 - i * 4;
      R(u, v, w, 2, '#603927'); R(u + 1, v, w - 2, 1, i === 0 ? c : '#bf8650');
    }
    for (const a of [9, 22, 35]) { R(x + a, y - 8, 2, 9, '#78452b'); R(x + a, y - 8, 1, 8, '#cb9559'); }
    R(x + 8, y - 11, 30, 2, '#533023'); R(x + 9, y - 11, 26, 1, landWhite(E, '#daa26c'));
  } else {
    R(x - 2, y - 10, 50, 3, '#3f2a29'); R(x + 1, y - 11, 44, 1, '#bc7744');
    for (let i = 0; i < 4; i++) {
      const u = x + i * 2, v = y - 8 + i * 2, w = 46 - 4 * i;
      R(u, v, w, 2, '#4d2b25'); R(u + 1, v, w - 2, 1, i ? '#b16d3f' : '#f2b962');
    }
    R(x, y - 8, 46, 3, c); R(x, y - 9, 46, 1, '#f3b86a');
    for (const u of [x - 3, x + 44]) {
      R(u, y - 13, 5, 8, '#543127'); R(u + 1, y - 12, 3, 6, c); R(u, y - 13, 5, 1, '#edb269');
      const end = u < x ? u - 1 : u + 3;
      R(end, y - 16, 3, 5, '#563427'); R(end, y - 16, 3, 1, '#edb269');
    }
    for (const u of [x + 5, x + 14, x + 26, x + 36]) {
      R(u, y - 12, 3, 3, '#84442e'); R(u, y - 12, 2, 1, '#e2a357'); R(u, y - 7, 1, 1, '#f4d890');
    }
    R(x + 6, y - 13, 34, 1, '#765035'); R(x + 5, y - 14, 9, 2, '#e2ad6e');
    for (const u of [x - 2, x + 41]) {
      R(u, y - 10, 7, 2, '#512c21'); R(u, y - 11, 7, 1, '#e8b364');
      R(u + 2, y - 7, 2, 3, '#4a3425'); R(u + 2, y - 7, 2, 1, '#f9cc73');
    }
    R(x + 6, y - 1, 34, 2, '#472d29'); R(x + 10, y - 1, 26, 1, '#995732');
    R(x - 6, y - 2, 4, 5, '#513428'); R(x - 6, y - 2, 4, 1, '#b68852');
    R(x - 2, y - 2, 8, 2, '#694226'); R(x + 40, y - 2, 6, 2, '#654127');
    if (mend) { const dab = Math.sin(E.T * 1.5) > 0 ? 1 : 0; R(x + 19, y - 6, 9, 2, '#201920'); R(x + 23, y - 10 + dab, 2, 6, '#302126'); }
  }
  E.stands();
}
function fishersFire(E, f) {
  const { R, sky } = E, hot = f.used || f.out || sky.night > 0.4;
  landBlob(R, 365, 177, 10, 4, '#57423b');
  for (let q = 0; q < 10; q++) {
    const an = q * Math.PI / 5, x = Math.round(364 + Math.cos(an) * 9), y = Math.round(177 + Math.sin(an) * 3);
    R(x, y, 3, 2, '#544742'); R(x, y - 1, 3, 2, q % 2 ? '#908174' : '#a68b71'); R(x, y - 1, 2, 1, '#dbbc92');
  }
  R(358, 175, 13, 3, '#40261d'); R(360, 174, 8, 2, '#784125');
  if (hot) {
    R(359, 176, 10, 1, '#e75b27'); R(362, 175, 4, 2, '#ffc954');
    E.flame(364, 176, f.used ? 7 : 4); E.fire(364, 171, sky.night > 0.4 ? 22 : 10);
    beaconSmoke(E, 364, 166, 30, f.used ? 0.56 : 0.28, '#f9ecd7');
  }
  if (!f.used) return;
  for (const x of [355, 373]) { R(x, 165, 2, 11, '#372d2c'); R(x, 165, 1, 9, '#726052'); }
  R(354, 167, 22, 2, '#3b3334'); R(355, 168, 18, 1, '#a35c30');
  for (const x of [357, 363, 369]) {
    R(x, 164, 4, 3, '#984729'); R(x, 164, 4, 2, '#ea9747'); R(x, 164, 3, 1, '#ffde92');
    R(x + 4, 163, 1, 2, '#c26830'); R(x + 4, 166, 1, 1, '#c26830'); R(x, 165, 1, 1, '#522d25');
  }
}
PLACE_SCENES.land_fishers = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, f = fishersFacts(), night = sky.night, gust = wx.gust || 0, rough = Math.min(1, gust + (wx.rain || 0) * 0.6);
  const tim = '#6e5a40', timL = '#8f7a58';
  const { scn, me, nearTo } = landHere(FISHERS.name);
  const fishing = f.out && night < 0.55 && !(wx.rain > 0.5), up = f.out ? (fishing ? 1 : 4) : f.carted ? 3 : 4;      // (how many are on the beach just now)
  // No boat puts out in a downpour or after dark. The one drawn up for pitch is always here.
  fishersTide(E, rough);
  if (fishing) fishersSails(E, gust, rough);
  E.bare(() => {
    for (let i = 0; i < 28; i++) {
      const x = (i % 3 ? 352 : 2) + Math.round(wildHash(i, 1, 3001) * (i % 3 ? 234 : 52)), y = 147 + Math.round(wildHash(i, 2, 3002) * 5);
      const sw = Math.round(Math.sin(T * 1.4 + i) * (0.5 + gust * 2));
      R(x, y - 5, 1, 6, '#848649'); R(x + 1, y - 3, 2, 4, '#939456'); R(x + 2 + sw, y - 7, 1, 6, '#b3ae62');
    }
  });
  landFoot(E, 143);
  E.wet(143);
  landSnow(E, 143, 47);
  fishersHuts(E);
  fishersNets(E, f.out);
  for (let i = up - 1; i >= 0; i--) fishersBoat(E, FISHERS_BOATS[i], f.carted && i > 0, up === 1);
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => {
    for (let g = 0; g < (f.out ? 5 : 2); g++) {
      const x = 366 + g * 44 + Math.sin(T * 0.4 + g * 2) * 30, y = 66 + (g * 13) % 22 + Math.sin(T * 0.7 + g) * 4;
      const fl = Math.round(Math.min(1, Math.sin(T * 8 + g) + 0.6) * 2);
      R(x - 2, y, 5, 2, '#fff5dd'); R(x + 2, y - 1, 2, 2, '#fffff1'); R(x + 4, y, 2, 1, '#e19c4b');
      for (const d of [-1, 1]) {
        R(x + d * 2 - 1, y - fl, 3, 2, '#f5f4ed'); R(x + d * 4 - 1, y - 2 * fl, 3, 2, '#e4e9e7'); R(x + d * 6, y - 2 * fl, 2, 1, '#55606a');
      }
    }
  });
  // ---- whoever is here ----
  const people = [], tu = { tunic: '#5a6a7a', hair: '#e8e2d2', skin: '#b8865c', shawl: '#3a4a5a' };
  // Mamma Tutia, on a fish-box before the huts: her hands idle while the boats are in, at a net when they are out
  people.push([167, () => { const near = nearTo(263, 174, 90), d = near ? (me.x > 263 ? 1 : -1) : 1; R(256, 160, 14, 7, tim); R(256, 160, 14, 1, timL); { const pull = f.out && Math.sin(T * 2.5) > 0 ? 1 : 0; landLady(E, 263, 162, d, Object.assign({}, tu, f.out ? { hand: [3, -15 - pull], on: (P, A) => { for (let q = 0; q < 8; q++) for (let r = 0; r < 6; r += 2) if ((q + r / 2) % 2 === 0) A(4 + q, -14 + r + (q > 4 ? 2 : 0), 1, 1, 'rgba(90,106,90,.95)'); P(5, -18 - pull, 1, 3, '#e8e2d2'); } } : null)); }
    }]);      // (the boats out, she mends a net: the needle in her hand, and the net hanging from it)
  // a fisher with nothing to do, sat on the gunwale of a boat; or, the boats out, a child and a cat at the nets
  if (!f.out && night < 0.6) people.push([161, () => landFaint(E, landBy(night, 0.6), () => { const d = nearTo(470, 176, 80) && me.x < 470 ? -1 : 1; E.at(154, () => landSitter(R, 470, 154, d, { tunic: '#4a6a7a', skin: '#b8865c', hair: '#2a1c14', turn: false })); })]);      // (his place in the list is the boat's; he sits further up the shingle than that, and is in the way where he sits)
  if (f.out && night < 0.6) people.push([163, () => landFaint(E, landBy(night, 0.6), () => { const hop = (Math.sin(T * 3) > 0.6) ? 1 : 0; R(322, 150 - hop, 6, 9, '#c9a05a'); R(323, 144 - hop, 4, 5, '#c9966c'); R(323, 143 - hop, 4, 2, '#2a1c14'); R(323, 159, 2, 4, '#c9966c'); R(326, 159, 2, 4, '#c9966c'); R(322, 152 - hop, 1, 6, '#c9966c');
    R(312, 159, 3, 1, '#c8d4dc'); E.animal('cat', 305, 162, 1, { c: '#3a3a3a', seed: 4, open: true }); })]);      // (and the cat, which has its eye on a fish)
  // the fire on the shingle: a ring of stones, and, when fish has been bought, the fish
  people.push([178, () => fishersFire(E, f)]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[530, 176], [552, 184], [572, 176]])]);
    else people.push([178, () => { E.P(556, 178, -1, townsman(3)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [40, 181], lanista: [110, 181],
    at: [[88, 180], [70, 187], [52, 181], [34, 188], [98, 189], [16, 184], [78, 173], [60, 172]], rest: f.used ? FISHERS_SEATS : null, sit: true,
    holds: () => ({ hand: [3, -13], on: (P, A) => { P(4, -20, 1, 7, timL); P(3, -22, 4, 2, '#c8d4dc'); A(3, -22, 4, 1, '#e8f0f4'); } }) }));      // (a fish on a stick)
  E.byDepth(people);
  landShown(E, FISHERS.name, f);
} };

// =====================================================================================================
// THE BONES OF A WHALE
// Along the shore from the huts, above the tide: the skull, the long arch of the spine, and the ribs standing out
// of the sand like the frame of a ship; and under the skull the jawbone. Or not under it: a cart stands among the
// ribs with the jawbone packed in straw, and Master Pollio, a Greek in a clean tunic, is measuring the rest for the
// governor's garden. What the school does about that is seen done: the bone lifted back to where it lay; or every
// bone loaded and gone, and only a hollow in the sand.
// =====================================================================================================
const WHALE = { name: $t('lands.WHALE.name.the_bones_of_a_whale') };
const WHALE_LIFT = [[176, 174, 1], [250, 178, 1], [200, 178, 1], [226, 174, 1], [164, 184, 1], [212, 186, 1], [238, 186, 1], [262, 184, 1]];      // (where each man sets his end of the jawbone down)
const WHALE_CART = [[410, 172, -1], [470, 176, -1], [430, 176, -1], [450, 172, -1], [400, 180, -1], [420, 184, -1], [440, 186, -1], [460, 184, -1]];      // (where each man takes hold of it, at the cart)
const WHALE_LOAD = [[290, 172, 1], [326, 176, -1], [360, 172, 1], [396, 176, -1], [308, 184, 1], [344, 186, -1], [378, 184, 1], [270, 180, 1]];      // (where each man works a rib out of the sand)
const WHALE_TOUCH = [[286, 170, 1], [310, 170, 1], [334, 170, -1], [358, 170, -1], [298, 178, 1], [346, 178, -1], [274, 176, 1], [370, 176, -1]];     // (and where each breaks off his sliver)
function whaleFacts() {
  const { t, end, sites } = landStory(WHALE.name, 'whale');
  return { t, end, open: !t.done, back: end === 'back', cast: end === 'cast', carted: end === 'carted', used: landUsed(WHALE.name),
    ...landFolk(sites) };
}
LAND_SCENES[WHALE.name] = { key: 'land_whale', facts: whaleFacts,
  // the hard sand below the bones
  walk: { top: 148, foot: 188, start: [100, 181],
    rest(f) { const sc = landOn(), now = sceneClock(); if (!sc) return null;
      if (sc.liftT !== undefined && now - sc.liftT < 11.5) return whaleBearers(now - sc.liftT);
      if (sc.loadT !== undefined && now - sc.loadT < 14) return WHALE_LOAD;
      if (sc.takeT !== undefined && (sc.takeEnd === undefined || now < sc.takeEnd)) return WHALE_TOUCH;
      return null; } },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_man_measuring_the'), box: [366, 126, 392, 168], at: [356, 174], mark: [379, 118], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 132, 590, 188] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [546, 126] : [560, 132], go: () => landMeet(f.errand) });
    if (f.open && !f.tale) out.push({ id: 'pollio', name: $t('lands.spots.name.a_greek_with_a_measuring_rod'), box: [366, 126, 392, 168], look: $t('lands.spots.look.a_clean_tunic_on_this_shore_he') });
    if (f.open) out.push({ id: 'cart', name: $t('lands.spots.name.the_cart'), box: [420, 134, 490, 166], look: $t('lands.spots.look.the_jawbone_as_long_as_the_cart') });
    if (!f.carted) out.push({ id: 'ribs', name: $t('lands.spots.name.the_ribs'), box: [262, 96, 420, 126], look: f.back ? $t('lands.spots.look.there_is_a_fish_laid_between_two') : f.cast ? $t('lands.spots.look.there_is_plaster_on_some_of_them') : $t('lands.spots.look.like_the_frame_of_a_ship_that') });
    if (!f.carted) out.push({ id: 'skull', name: $t('lands.spots.name.the_skull'), box: [150, 118, 250, 150], look: f.open ? $t('lands.spots.look.it_lies_crooked_without_its_jaw') : $t('lands.spots.look.as_big_as_a_hut_children_are') });
    if (f.carted) out.push({ id: 'hollow', name: $t('lands.spots.name.the_hollow'), box: [170, 150, 470, 166], at: [300, 174], look: $t('lands.spots.look.the_shape_of_it_in_the_sand_and') });
    out.push(landWayOut());
    return out;
  } };
// The same inlet as the huts, beyond a pair of outcrops. The last tide has left shells in the
// hollows. When the whale is gone there are three sets of wheel tracks leading away from its bed.
function whaleBeach(E, rough, gone) {
  const { R, T, wx } = E;
  fishersTide(E, rough);
  E.bare(() => {
    for (const [x, y, w, h] of [[6, 139, 48, 28], [37, 140, 36, 16], [92, 131, 14, 6], [560, 130, 30, 24], [532, 133, 23, 13]]) {
      for (let i = 0; i < h; i += 2) {
        const a = Math.round(w * (0.27 + 0.72 * i / h)), j = (i * 7 + x) % 5;
        R(x - a + j, y - h + i, a * 2, 2, '#4b4b50');
        R(x - a + j, y - h + i, a, 2, i < h / 3 ? '#98816d' : '#76665e');
        if (i % 6 === 0) R(x - a + j, y - h + i, a + 2, 1, i ? '#ab9478' : landWhite(E, '#ddbf8f'));
      }
      R(x - w + 2, y, 2 * w, 1, '#aacdc2'); R(x - 6, y + 1, 14, 1, '#f0f5de');
    }
    for (const [x, y] of [[28, 156], [131, 178], [155, 151], [275, 185], [420, 169], [545, 177], [567, 149]]) {
      R(x, y, 6, 1, '#9b704e'); R(x + 1, y - 2, 4, 2, '#fff0c5'); R(x + 2, y - 2, 1, 2, '#d78b60');
    }
    landBlob(R, 320, 161, 180, 6, 'rgba(99,63,44,.28)');
    if (!gone) {
      landBlob(R, 203, 151, 55, 5, 'rgba(92,61,43,.34)');
      landBlob(R, 208, 150, 47, 3, 'rgba(67,41,34,.32)');
    }
    if (gone) {
      landBlob(R, 210, 155, 64, 9, '#b58a60'); landBlob(R, 214, 154, 50, 7, '#a77856');
      landBlob(R, 355, 157, 127, 7, '#b58a60'); landBlob(R, 355, 155, 121, 4, '#98694e');
      for (let r = 0; r < 13; r++) {
        const x = 259 + r * 13;
        R(x, 154, 6, 7, '#906043'); R(x, 160, 5, 2, '#805539'); R(x - 2, 162, 7, 1, '#edcd94');
      }
      for (let i = 0; i < 3; i++) for (let x = 424 + 16 * i; x < 590; x += 5) {
        const y = 159 + (i - 1) * (4 + Math.round((x - 424) / 17)) + Math.round(Math.sin(x / 22));
        for (const v of [y, y + 5]) {
          R(x, v, 5, 1, '#976648'); R(x, v + 1, 5, 1, '#f2cf93');
          if (x % 3 === 0) R(x + 1, v - 1, 2, 1, '#ae7950');
        }
      }
    }
  });
  for (const x of [10, 19, 44, 56, 82, 122, 535, 554, 572, 582]) {
    E.stands(152, { open: true });
    for (let j = 0; j < 4; j++) {
      const u = x + j * 2, sw = Math.round(Math.sin(T * 1.4 + x + j) * (1 + (wx.gust || 0) * 2));
      const y = 143 - (u * 11) % 7;
      R(u, y + 3, 1, 149 - y, '#677143'); R(u + sw, y, 1, 4, '#95a05a');
      if (j === 2) R(u + sw, y - 4, 2, 5, '#c69449');
    }
    E.stands();
  }
  landFoot(E, 164); E.wet(139); landSnow(E, 139, 51);
}
// The beak runs down almost to the sand. Behind the ridges of the nose the bone turns under at
// the great hollow of the eye. Each row between two changes of slope takes its width from them.
function whaleSkull(E, whole) {
  const { R } = E, cap = landWhite(E, '#fff6d3');
  const plate = (colour, rows) => {
    for (let i = 1; i < rows.length; i++) {
      const [y, a, b] = rows[i - 1], [v, l, r] = rows[i];
      for (let j = y; j < v; j++) {
        const t = (j - y) / (v - y), left = Math.round(a + t * (l - a)), right = Math.round(b + t * (r - b));
        R(left, j, right - left, 1, colour);
      }
    }
  };
  E.stands(150);
  plate('#6d5044', [[103, 223, 235], [108, 211, 244], [117, 200, 253], [128, 181, 256], [135, 164, 249], [141, 152, 244], [145, 152, 240], [149, 152, 240], [150, 157, 233]]);
  plate('#b08b69', [[104, 223, 235], [110, 210, 245], [123, 200, 254], [128, 183, 253], [139, 164, 242], [146, 156, 238], [148, 157, 224]]);
  plate('#dac298', [[104, 222, 233], [108, 213, 241], [120, 200, 251], [126, 184, 248], [141, 157, 238], [144, 154, 208]]);
  plate('#f4e3ba', [[104, 223, 234], [108, 212, 236], [116, 204, 232], [122, 191, 220], [135, 165, 192], [140, 157, 174]]);
  plate(cap, [[103, 223, 235], [106, 216, 228], [111, 208, 215], [117, 201, 205], [123, 189, 195], [137, 161, 165]]);
  // The joint of the neck and the seam down the cheek.
  plate('#806047', [[108, 234, 236], [117, 240, 244], [127, 241, 250], [135, 235, 246], [140, 234, 238]]);
  plate('#e5cd9f', [[111, 239, 243], [117, 244, 251], [123, 249, 255], [129, 244, 251], [134, 243, 246]]);
  R(246, 119, 7, 2, cap); R(245, 128, 5, 2, '#b18966');
  plate('#ac825d', [[115, 218, 223], [122, 208, 216], [130, 190, 203], [135, 176, 187]]);
  plate('#806044', [[120, 212, 215], [127, 194, 202], [132, 184, 189]]);
  plate('#594339', [[129, 202, 205], [136, 178, 195], [140, 165, 187], [143, 157, 164]]);
  plate('#fff1c8', [[128, 211, 214], [139, 179, 195], [143, 158, 179], [146, 154, 160]]);
  for (let i = 0; i < 12; i++) {
    const x = 166 + i * 4, y = 145 - Math.round(i * 0.55);
    R(x, y, 2, 2, '#83624b'); R(x, y - 1, 2, 1, '#ffe7b7');
  }
  landBlob(R, 225, 130, 14, 14, '#f3dfb4'); landBlob(R, 226, 131, 12, 12, '#98704e');
  landBlob(R, 226, 131, 10, 10, '#523d37'); landBlob(R, 224, 129, 8, 7, '#29262b');
  R(220, 138, 11, 1, '#d6b389'); R(222, 139, 7, 1, '#ffedc7');
  plate('#fff3cd', [[115, 223, 230], [118, 215, 235], [120, 211, 225], [124, 207, 212]]);
  R(224, 108, 1, 5, '#b39572'); R(223, 112, 2, 2, '#a58362'); R(219, 113, 4, 1, '#b39572');
  R(238, 134, 2, 5, '#96704e'); R(236, 139, 3, 1, '#a37c56');
  plate('#ae8663', [[133, 206, 211], [140, 197, 207], [144, 192, 204], [147, 190, 196]]);
  R(202, 140, 1, 4, '#8d684c'); R(199, 143, 3, 1, '#8d684c'); R(197, 144, 2, 2, '#8d684c');
  R(232, 141, 4, 3, '#7e5845'); R(231, 142, 3, 2, '#4f382e'); R(227, 145, 5, 1, '#f3d795');
  for (let i = 0; i < 10; i++) R(208 + i * 2, 144 + (i * 11) % 4, i % 3 ? 1 : 2, 1, i % 2 ? '#896851' : '#efcf96');
  if (whole) {
    R(229, 146, 9, 5, '#805e4a'); R(231, 145, 7, 6, '#c8a57c'); R(233, 146, 3, 5, '#ead1a0');
    R(229, 151, 11, 2, '#987259');
  }
  if (!whole) { R(153, 147, 40, 2, '#986c4d'); R(156, 146, 20, 1, '#d8ad6f'); }
  E.stands();
}
// Each pair of ribs meets the same vertebra. The far bank is in shade and stops short of
// the near one. Long upright runs of the near edge are laid down together.
function whaleRibs(E, count, plaster) {
  const { R } = E, light = sceneSun > 0, edge = landWhite(E, '#fff6d9');
  E.stands(161, { deep: 13 });
  for (let r = 0; r < count; r++) {
    const x = 262 + r * 13, y = whaleSpineY(x) + 4;
    const bow = 7 + Math.round(Math.sin(r / 13 * Math.PI) * 5);
    for (let j = 0; j <= 11; j++) {
      const k = j / 11, u = x - Math.round(Math.sin(k * Math.PI) * (bow - 2)) + Math.round(k * 2);
      const a = Math.round(y + k * (149 - y)), b = Math.round(y + (k + 1 / 11) * (149 - y));
      R(u, a, 3, b - a, '#846453'); R(u + 1, a, 2, b - a, '#b59a78');
    }
  }
  for (let r = 0; r < count; r++) {
    const x = 262 + r * 13, y = whaleSpineY(x) + 4, h = 160 - y;
    const bow = 7 + Math.round(Math.sin(r / 13 * Math.PI) * 5);
    R(x - 7, 159, 10, 3, 'rgba(71,48,29,.27)');
    let a = y, prev = x, width = 6;
    for (let j = 1; j <= h + 1; j++) {
      const k = j / h, u = x + Math.round(Math.sin(k * Math.PI) * bow) - Math.round(k * 4);
      const w = j >= h - 4 ? 3 : k > 0.68 ? 4 : j < 6 ? 6 : 5;
      if (u === prev && width === w && j <= h) continue;
      const n = y + j - a;
      R(prev, a, width, n, '#825e46'); R(prev + (light ? 0 : 1), a, width - 1, n, '#e1c398');
      R(light ? prev : prev + width - 2, a, width > 3 ? 2 : 1, n, edge);
      prev = u; width = w; a += n;
    }
    R(x, y + 1, 6, 3, '#bd9c77'); R(x + 1, y + 2, 4, 1, '#ffeabe');
    R(x - 4, 159, 4, 2, '#956a49'); R(x - 4, 159, 3, 1, '#e3bd82');
    if (r % 3 === 0 && plaster > 9.4 + r * 0.12) {
      const px = x + bow - 2, py = y + Math.round(h / 2);
      R(px, py - 3, 5, 7, '#dce3df'); R(px, py - 3, 3, 6, '#ffffff'); R(px + 1, py + 3, 1, 4, '#f6fffd');
    }
  }
  E.stands();
}
function whaleSpineY(x) {
  return 118 - Math.round(Math.sin((x - 250) / 230 * Math.PI) * 14) + (x > 440 ? Math.round((x - 440) * 0.45) : 0);
}
function whaleSpine(E, kept) {
  if (kept <= 0) return;
  const { R } = E, cap = landWhite(E, '#fff6d6');
  for (let x = 250; x < 500 && (x - 250) / 250 <= kept + 0.05; x += 6) {
    const y = whaleSpineY(x), h = 5 + Math.round(9 * Math.sin((x - 250) / 250 * Math.PI));
    E.stands(x < 424 ? 161 : 151);
    if (x < 484) {
      const rise = h + (x % 5) - 2, lean = x < 298 ? -1 : x < 340 ? 1 : 3;
      for (let i = 0; i < 3; i++) {
        const u = x + 1 + Math.round(lean * i / 2), a = y - Math.round(rise * (i + 1) / 3);
        R(u, a, 3, Math.ceil(rise / 3) + 1, '#977653'); R(u + 1, a, 2, Math.ceil(rise / 3), '#e2c8a0');
      }
      R(x + 1 + lean, y - rise - 1, 4, 3, '#c89f75'); R(x + 1 + lean, y - rise - 1, 4, 1, cap);
      R(x + 1, y - 2, 4, 8, '#907052');
    }
    R(x, y, 5, 5, '#88664e'); R(x, y, 5, 4, '#ead0a5'); R(x, y, 5, 1, cap);
    R(x + 5, y + 1, 1, 3, '#977352');
    if (x < 478) { R(x, y + 3, 3, 3, '#b6906a'); R(x, y + 3, 3, 1, '#fff0ca'); }
  }
  E.stands();
  if (kept > 0.98) for (let x = 502; x < 540; x += 6) {
    const y = 150 + Math.round((x - 500) * 0.3), w = x > 526 ? 4 : 6;
    E.stands(y + 3, { open: true });
    R(x, y, w, 4, '#917052'); R(x, y, w - 1, 3, '#d9b98c'); R(x, y, w - 1, 1, cap);
  }
  E.stands();
}
// One bowed jaw, from the straw in the cart to the hollows under the skull. Its thick end
// is the hinge. The lifted bone and the men bearing it share the same journey.
const whaleCarry = age => clamp((age - 4) / 4.4, 0, 1);
function whaleBearers(age) {
  if (age <= 4) return WHALE_CART;
  if (age >= 8.4) return WHALE_LIFT;
  const u = whaleCarry(age);
  return WHALE_CART.map(([x, y], i) => [x + (WHALE_LIFT[i][0] - x) * u, y + (WHALE_LIFT[i][1] - y) * u, -1]);
}
function whaleGrip(y, u) {
  const hand = clamp(Math.round(142 + 16 * u - 2 * Math.sin(Math.PI * u)) - y, -34, -16);
  return { hand: [5, hand], far: [6, hand - 1] };
}
function whaleJaw(R, x, y) {
  for (let i = 0; i < 110; i += 2) {
    const a = x + i, b = y - Math.round(Math.sin(i / 110 * Math.PI) * 5), h = i < 24 ? 4 : 5;
    R(a, b - 1, 2, h + 1, '#83634e'); R(a, b, 2, h - 1, '#ddb989'); R(a, b, 2, 2, '#fff1c7');
    if (i % 12 === 2) R(a, b + 2, 2, 1, '#b3936e');
  }
  R(x, y - 3, 4, 5, '#e4c395'); R(x, y - 4, 3, 2, '#fff2cf');
  R(x + 103, y - 7, 9, 8, '#af8665'); R(x + 104, y - 8, 8, 5, '#e2c599');
  R(x + 105, y - 8, 6, 2, '#fff2cf'); R(x + 104, y - 3, 4, 4, '#eed3a3');
  R(x + 97, y - 5, 4, 5, '#d0ad80'); R(x + 97, y - 6, 3, 2, '#f9e6b7');
}
// The straw is below the load, the rails and lashings in front. The spokes turn through the
// distance their rim has rolled along the sand.
function whaleWagon(E, gone, jaw, load) {
  const { R, T } = E, x = Math.round(424 + gone * 180), wood = '#673620', rope = '#d7ab61';
  R(x - 2, 164, 66, 2, 'rgba(0,0,0,.23)');
  R(x, 146, 58, 11, wood); R(x, 146, 58, 3, '#ad6536'); R(x, 146, 58, 1, '#df9752');
  R(x + 2, 143, 54, 5, '#c99343');
  for (let i = 0; i < 13; i++) {
    const a = x + 3 + i * 4;
    R(a, 141 + i % 3, 4, 2, '#ecd078'); R(a + 1, 144, 1, 4, '#ffe1a3');
  }
  if (jaw) {
    whaleJaw(R, x - 32, 142);
    for (const a of [x + 12, x + 44]) {
      R(a, 136, 3, 12, '#7c482b'); R(a + 1, 136, 1, 12, '#e1ac5b'); R(a, 137, 3, 1, '#ffda7c');
    }
  }
  for (let i = 0; i < load; i++) {
    const a = x + 5 + (i * 7) % 42, y = 141 - i - (i % 3);
    R(a, y, 10, 4, '#b39470'); R(a, y, 9, 2, '#f9e9bd'); R(a - 2, y - 1, 4, 5, '#dfc096');
    R(a - 2, y - 1, 3, 1, '#fff4d7'); R(a + 9, y + 1, 3, 5, '#f1d9b0');
  }
  for (const a of [x + 2, x + 53]) {
    R(a, 137, 3, 17, wood); R(a, 137, 1, 17, '#ca793f'); R(a, 139, 3, 2, rope);
  }
  R(x, 148, 58, 7, '#4a2a21'); R(x, 148, 58, 2, '#c27c3b'); R(x + 1, 151, 56, 2, '#934529');
  for (let i = 0; i < 6; i++) R(x + i * 10 + 2, 149, 2, 2, '#d4aa67');
  for (let i = 0; i < 5; i++) { R(x + 57 + i * 2, 151 - i * 2, 4, 3, wood); R(x + 57 + i * 2, 151 - i * 2, 3, 1, '#d89953'); }
  for (const a of [x + 10, x + 44]) {
    landBlob(R, a, 158, 7, 7, '#402d2a'); landBlob(R, a, 158, 6, 6, '#c68947'); landBlob(R, a, 158, 5, 5, '#563429');
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4 + (x - 424) / 7;
      landLimb(R, a, 158, a + Math.round(Math.cos(angle) * 5), 158 + Math.round(Math.sin(angle) * 5), 1, 1, '#cd8743');
    }
    R(a - 1, 157, 3, 3, '#756866'); R(a - 1, 157, 2, 1, '#e1ccb1');
  }
  if (E.sky.night > 0.4) {
    R(x - 1, 129, 1, 19, wood); R(x - 7, 128, 7, 2, wood); R(x - 8, 130, 6, 8, '#423639'); R(x - 7, 131, 4, 5, '#f6a135');
    R(x - 6, 132, 2, 4, '#fff1ac'); E.fire(x - 5, 134, 22);
  }
  E.animal('mule', x + 80, 165, 1, { c: '#7a6a5a', seed: 6, load: 'harness', moving: gone > 0, walk: T * 6 });
}
PLACE_SCENES.land_whale = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, f = whaleFacts(), night = sky.night, gust = wx.gust || 0, rough = Math.min(1, gust + (wx.rain || 0) * 0.6);
  const bone = '#e8d1a4', boneL = '#fff4d4';
  const { scn, me, nearTo } = landHere(WHALE.name);
  // what the place remembers while it is looked at: the jawbone just to go back (liftT), the rest just to be loaded (loadT), the plaster just agreed (castT), a sliver just taken (takeT)
  if (scn) { if (scn.openWas === true && f.back) scn.liftT = T; if (scn.openWas === true && f.carted) scn.loadT = T; if (scn.openWas === true && f.cast) scn.castT = scn.liftT = T;      // (the copy agreed, the jawbone goes back as it would have: carried)
    if (scn.usedWas === false && f.used) { scn.takeT = T; scn.takeEnd = undefined; }
    if (scn.takeT !== undefined && scn.takeEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.takeT > 9) scn.takeEnd = T + 5; } }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const liftU = scn && scn.liftT !== undefined ? T - scn.liftT : 99, loadU = scn && scn.loadT !== undefined ? T - scn.loadT : 99, castU = scn && scn.castT !== undefined ? T - scn.castT : 99;
  const lifting = liftU < 11.5, loading = loadU < 14, taking = !!scn && scn.takeT !== undefined && (scn.takeEnd === undefined || T < scn.takeEnd);
  const bones = !f.carted || loading, kept = loading ? 1 - loadU / 12 : 1;                                             // (how much of it is still in the sand)
  const jawHome = (f.back || f.cast) && liftU > 8.4, pollio = f.open || lifting || loading || castU < 13.5, cart = f.open || lifting || loading || castU < 13.5, jawOnCart = cart && !jawHome && !(lifting && liftU > 4);
  whaleBeach(E, rough, f.carted && loadU >= 12);
  if (bones) {
    whaleSpine(E, kept);
    whaleRibs(E, Math.ceil(13 * kept), f.cast ? castU : 0);
    if (kept > 0.15) whaleSkull(E, jawHome);
    if (f.back && !lifting && night < 0.7) landFaint(E, landBy(night, 0.7), () => E.bare(() => {
      R(315, 159, 13, 2, '#715541'); R(316, 156, 10, 4, '#416274'); R(316, 157, 9, 2, '#8fc1c2');
      R(317, 158, 6, 1, '#fff4d7'); R(317, 157, 1, 1, '#231b23'); R(325, 155, 3, 5, '#527a88');
    }));
  }
  const carrying = lifting && liftU > 4 && liftU <= 8.4, u = whaleCarry(liftU);
  if (jawHome) { E.stands(162, { deep: 9 }); R(229, 152, 10, 4, '#c29a70'); R(230, 152, 6, 3, '#edd3a0'); whaleJaw(R, 150, 158); E.stands(); }
  if (carrying) {
    const x = Math.round(392 - 242 * u), y = Math.round(142 + 16 * u - 2 * Math.sin(Math.PI * u));
    E.stands(y + 4, { open: true }); whaleJaw(R, x, y); E.stands();
  }
  if (bones && night < 0.6 && !lifting && !loading && !taking) landFaint(E, landBy(night, 0.6), () => {
    for (const [x, y, d] of [[184, 125, -1], [300, whaleSpineY(298) - 13, 1], [405, whaleSpineY(400) - 12, -1]]) {
      if (!nearTo(x, 176, 50)) beaconGull(R, x, d, T, y);
    }
  });
  if (night < 0.7) landFaint(E, landBy(night, 0.7), () => {
    for (let c = 0; c < 2; c++) {
      const phase = (T * 0.05 + c * 0.5) % 1, x = Math.round(c ? 120 + phase * 80 : 540 - phase * 60), y = 164 + c * 2, step = Math.sin(T * 9) > 0 ? 1 : 0;
      R(x, y, 7, 3, '#8d3823'); R(x + 1, y, 5, 2, '#dc642e'); R(x + 2, y, 3, 1, '#ffb847');
      for (const d of [-1, 1]) { const a = x + 3 + d * 4; R(a, y - 2 + d * step, 2, 3, '#c54928'); R(a, y + 2, 1, 1 + step, '#77371f'); R(a - d * 2, y - 1, 1, 1, '#352525'); }
    }
  });
  if (f.cast && castU > 9) {
    E.bare(() => { landBlob(R, 440, 172, 14, 3, '#d2c8b2'); landBlob(R, 441, 171, 12, 2, '#fffdf4'); R(430, 169, 6, 1, '#f6f6f2'); });
    E.stands(172); R(456, 164, 8, 8, '#643820'); R(457, 165, 5, 6, '#ad7136'); R(456, 164, 8, 2, '#fffdf4'); R(457, 166, 2, 3, '#d8dedd'); R(456, 170, 8, 1, '#474445'); E.stands();
  }
  // ---- whoever is here ----
  const people = [], po = { tunic: '#f4f0e4', skin: '#c9966c', hair: '#2a1c14' };
  // the cart among the ribs, and the mule in its shafts; the jawbone on it in straw; and, when the rest is loaded, the ribs
  if (cart) people.push([165, () => {
    const gone = loading && loadU > 12 ? (loadU - 12) / 2 : castU > 11.5 && castU < 99 ? (castU - 11.5) / 2 : 0;
    whaleWagon(E, gone, jawOnCart, loading ? Math.min(8, Math.floor(loadU * 0.7)) : 0);
  }, { deep: 17 }]);
  // Master Pollio: measuring; shouting, the governor's letter over his head, while the bone goes back; counting, while the rest is loaded
  if (pollio) people.push([168, () => { const near = nearTo(379, 174, 80), u = (T * 0.04) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, busy = lifting || loading || castU < 8;
    const px = busy || near || f.tale ? 379 : Math.round(300 + tri * 100), d = lifting ? -1 : near ? (me.x > px ? 1 : -1) : busy ? 1 : u < 0.5 ? 1 : -1, moving = !busy && !near && !f.tale;
    const wv = Math.round(Math.sin(T * 9) * 2); E.P(px, 168, d, Object.assign({ moving, walk: T * 6, hand: lifting ? [4, -42 + wv] : [3, -23], on: (P, A) => { A(-4, -11, 9, 1, '#3a6aba');
      if (lifting) { P(3, -47 + wv, 7, 6, '#f8f4ea'); A(4, -45 + wv, 4, 1, '#a8261c'); }      // (the letter, and its seal)
      else { P(6, -36, 1, 36, '#c9a05a'); for (let q = 0; q < 6; q++) A(6, -34 + q * 6, 1, 1, '#3a2a1c'); P(-9, -22, 4, 5, '#e8dcc0'); } } }, po)); }, { open: true }]);      // (his rod, marked in feet; and his tablet: what he carries is in nobody's way, and he is himself when he stands still)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[540, 176], [560, 184], [578, 176]])]);
    else people.push([178, () => { E.P(560, 178, -1, townsman(1)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [36, 181], lanista: [100, 181],
    afoot: (x, y) => carrying ? whaleGrip(y, u) : {},
    pose: (x, y, d, look) => { if (loading && loadU >= 12) { E.P(x, y, 1, look); return; }
      if (loading) {
      const up = Math.round(2 + 2 * Math.sin(T * 4 + x));
      E.P(x, y, d, Object.assign({ hand: [4, -21 - up], far: [4, -27 - up], on: (P, A, arm) => {
        P(5, -30 - up, 3, 14, bone); A(5, -30 - up, 1, 14, boneL); P(4, -33 - up, 3, 4, bone); P(3, -35 - up, 3, 3, bone);
        P(4, -17 - up, 3, 4, bone); P(2, -14 - up, 3, 2, bone); arm(4, -21 - up);
      } }, look));
    }
      else if (lifting) E.P(x, y, d, Object.assign(whaleGrip(y, u), look));
      else { const rc = Math.sin(T * 2 + x) > 0.3; E.P(x, y, d, Object.assign(rc ? { hand: [5, -34], face: 'up' } : { hand: [5, -29], on: P => P(7, -31, 1, 3, boneL) }, look)); } },      // (a hand up to a rib; and a sliver of it, looked at)
    at: [[78, 180], [60, 187], [42, 181], [24, 188], [88, 189], [10, 184], [68, 173], [50, 172]], rest: null }));
  E.byDepth(people);
  landShown(E, WHALE.name, f);
} };

// =====================================================================================================
// THE SHEPHERDS' FOLD
// On the hill pasture: a ring of dry stone wall with a hurdle for a gate, the flock inside it and some of it out,
// a stone bothy with turf on its roof, and a fire with the pot on it. While the white wolf is not understood the
// shepherds stand in a knot before the wall, their crooks in their hands, and the youngest speaks. After, it is
// seen what he was: the old white dog sat at the gate, counting; or the gate left open for him at night, and a
// bowl beside it.
// =====================================================================================================
const FOLD = { name: $t('lands.FOLD.name.the_shepherds_fold') };
const FOLD_SEATS = [[136, 177, 1], [148, 186, 1], [122, 186, 1], [190, 177, -1], [178, 187, -1], [204, 186, -1], [110, 178, 1], [216, 178, -1]];      // (where round the pot each man sits)
function foldFacts() {
  const { t, end, sites } = landStory(FOLD.name, 'whitewolf');
  return { t, end, open: !t.done, dog: end === 'dog', left: end === 'left', killed: end === 'killed', used: landUsed(FOLD.name),
    ...landFolk(sites) };
}
LAND_SCENES[FOLD.name] = { key: 'land_fold', facts: foldFacts,
  // the cropped turf before the wall
  walk: { top: 148, foot: 188, start: [96, 181],
    rest: f => (f.used ? FOLD_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_shepherds'), box: [262, 126, 320, 168], at: [248, 176], mark: [282, 118], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [512, 134, 590, 188] : [544, 138, 568, 182], at: f.errand.kind === 'errand_fight' ? [498, 182] : [532, 182], mark: f.errand.kind === 'errand_fight' ? [540, 128] : [556, 132], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'shepherds', name: $t('lands.spots.name.the_shepherds'), box: [262, 126, 320, 168], look: f.dog ? $t('lands.spots.look.they_are_ashamed_of_having_been') : f.left ? $t('lands.spots.look.they_leave_the_gate_open_now_at') : f.killed ? $t('lands.spots.look.one_of_the_older_ones_knew_the') : $t('lands.spots.look.three_of_them_close_together_and') });
    if (f.dog) out.push({ id: 'dog', name: $t('lands.spots.name.the_old_white_dog'), box: [436, 144, 468, 168], at: [430, 176], look: $t('lands.spots.look.he_counts_you_in_at_the_gate') });
    out.push({ id: 'flock', name: $t('lands.spots.name.the_flock'), box: [330, 136, 430, 156], look: f.open ? $t('lands.spots.look.they_are_quiet_they_have_been') : $t('lands.spots.look.a_hundred_and_forty_by_the_boys') });
    out.push({ id: 'bothy', name: $t('lands.spots.name.the_bothy'), box: [36, 114, 110, 160], look: $t('lands.spots.look.stone_to_the_eaves_and_turf') });
    out.push(landWayOut());
    return out;
  } };
// From the ridge where the last cypresses grow down to the lane the sheep have worn through the hurdle.
function foldHills(R, season, sun, snow) {
  const E = { R, season, snow, bare: fn => fn() }, H = (x, y) => wildHash(x, y, 8421), white = c => landWhite(E, c);
  const turf = ['#88a54e', '#a7a14e', '#b38a45', '#878563'][season], dark = shade(turf, 0.78), light = shade(turf, 1.18);
  const ridge = x => 90 + Math.round(13 * Math.sin(x * 0.018 - 2.6) + 3 * Math.sin(x * 0.037));
  const hill = x => 108 + Math.round(11 * Math.sin(x * 0.024 + 0.4) + 3 * Math.cos(x * 0.055));
  const hay = ['#c7c975', '#e4be65', '#daa456', '#aba884'][season], grass = mixHex(turf, '#8ab59a', 0.4), hollow = mixHex(dark, '#427871', 0.46);
  for (let x = 0; x < 590; x += 2) {
    const y = ridge(x), slope = Math.round(Math.sin(x * 0.026) * 4), w = 9 + slope;
    R(x, y, 2, 124 - y, white(hollow)); R(x, y, 2, w, white(grass)); R(x, y, 2, 2, white(mixHex(grass, hay, 0.58)));
    if (x > 185 && x < 381) R(x, y + w + 2, 2, 3, white(mixHex(grass, hay, 0.3)));
    if (H(x, 1) > 0.8) R(x, y + 3, 4, 1, white(hay));
  }
  const cypress = (x, y, h) => {
    R(x - 1, y - h + 4, 2, h - 3, '#554b34');
    for (let q = 0; q < h - 3; q++) {
      const w = Math.round(h * 0.12 * Math.sin(q * 2.8 / (h - 3)) + H(x, q) * 0.7);
      R(x - w, y - h + q, w * 2 + 1, 1, '#344f41'); R(x - sun * w, y - h + q, 1, 1, q < h * 0.7 ? white('#738748') : '#58683c');
    }
  };
  for (const [x, h] of [[127, 15], [135, 22], [142, 14], [377, 12], [382, 18], [390, 13], [418, 12]]) cypress(x, ridge(x) + 2, h);
  const hedge = ['#394e39', '#50683c', white('#87924a')];
  for (let i = 0; i < 40; i++) { const x = (i * 53) % 590; if (x < 180 || x > 322) landBush(R, x, ridge(x) + 6, 7 + i % 7, 4 + i % 4, hedge, sun, null, i); }
  for (let x = 0; x < 590; x += 2) {
    const y = hill(x), dip = 8 + Math.round(4 * Math.cos(x * 0.059));
    R(x, y, 2, 126 - y, white(dark)); R(x, y, 2, dip, white(turf)); R(x, y, 2, 2, white(x > 332 && x < 463 ? hay : light));
    if (H(x, 3) > 0.53) R(x, y + dip - 2, 4, 1, white(light));
  }
  for (const [x, h] of [[203, 16], [213, 25], [219, 20], [225, 12]]) cypress(x, hill(x) + 2, h);
  landWall(R, [[108, 115], [156, 105], [213, 103], [245, 111], [277, 117], [353, 114], [416, 104], [483, 99], [526, 110]], white('#827b5b'));
  for (const [x, y] of [[255, 111], [266, 112], [305, 115], [318, 114], [336, 110], [344, 111], [351, 109], [369, 105]]) {
    R(x - 1, y, 7, 1, 'rgba(36,35,13,.37)'); R(x, y - 2, 5, 3, '#59432a');
    R(x, y - 3, 5, 2, '#e4d9ae'); R(x + 1, y - 4, 3, 2, '#fff5cd'); R(x + (x % 2 ? 4 : -1), y - 3 + x % 2, 2, 2, '#3c2c20');
    R(x + 1, y, 3, 1, dark);
  }
  landDowns(E, turf, { seed: 21, to: 157, sheep: false, walls: [[[0, 136], [80, 127], [189, 134], [231, 128]], [[169, 134], [191, 147]], [[479, 132], [538, 138], [590, 132]]] });
  const leaves = [['#2f4830', '#547637', '#97ab48'], ['#40462a', '#647132', '#a0a33c'], ['#682f22', '#ab4e25', '#e79936'], []][season];
  for (const [x, h] of [[14, 74], [576, 82], [532, 59], [155, 32]]) {
    landBlob(R, x + sun * 9, 142, Math.round(h * 0.6), 4, 'rgba(40,43,14,.23)');
    landTree(R, x, 141, h, leaves, sun, 0, { wide: 0.45, bare: season === 3 });
    landBush(R, x - 4, 144, 34, 11, hedge, sun, season === 0 ? '#ffdfac' : null, x);
  }
  for (let y = 140; y < 190; y++) {
    const w = Math.round((y - 140) * 0.38 + 5), x = 454 + Math.round((y - 163) * 0.64 + 3 * Math.sin(y * 0.25));
    R(x - w, y, w * 2, 1, '#ad8957'); R(x - w + 2, y, w + 2, 1, '#bf9963');
    R(x - w - Math.floor(H(y, 7) * 5), y, 4, 1, '#a28b50'); R(x + w - 1, y, 1 + y % 5, 1, '#a28b50');
  }
  for (let i = 0; i < 210; i++) {
    const x = (i * 97 + 13) % 588, y = 149 + Math.round(H(i, 11) * 40);
    R(x, y, 1 + i % 5, 1, i % 5 === 0 ? '#dfc37e' : i % 3 ? dark : light);
  }
  for (let i = 0; i < 14; i++) R((i * 131 + 40) % 580, 170 + (i * 23) % 16, 2, 1, '#473823');
}
// The bothy and the walls of the fold are built from the same loose stone. The long stones go at the foot.
function foldStone(R, x0, x1, foot, rows, sun, snow) {
  const faces = ['#918474', '#aea38c', '#887d6e', '#c0af93', '#a09882', '#857c71', '#b4aa92'], H = (x, q) => wildHash(x, q, 8309);
  R(x0, foot - rows * 4, x1 - x0, rows * 4, '#51483d');
  for (let q = 0; q < rows; q++) for (let x = x0; x < x1;) {
    const cap = q === rows - 1, w = Math.min(x1 - x, 4 + Math.floor(H(x, q) * (q === 0 ? 11 : 7)));
    const y = foot - q * 4 - 4 - (cap ? Math.round(H(x, 16) * 2) : 0), c = faces[Math.floor(H(x, q + 89) * faces.length)];
    if (w > 1) {
      R(x, y, w - 1, foot - q * 4 - y - 1, c);
      R(x + (sun > 0 ? w - 2 : 0), y + 1, 1, 2, '#726352');
      R(x, y, Math.max(1, w - 2), 1, cap ? landWhite({ snow }, '#e6d9b9') : '#c6bda2');
      if (w > 5) R(x + 2, y + 2, 2, 1, H(x, q + 3) > 0.57 ? '#918566' : '#736952');
    }
    x += w;
  }
}
function foldBothy(R, season, sun, snow) {
  const earth = '#4b3422', beam = '#815230', rim = '#ca9150', thatch = ['#749337', '#8f9135', '#977036', '#73603a'][season];
  foldStone(R, 40, 110, 160, 12, sun, snow);
  R(sun > 0 ? 96 : 40, 112, 14, 48, 'rgba(39,28,28,.33)'); R(40, 110, 70, 12, 'rgba(40,23,12,.45)');
  R(40, 156, 70, 4, 'rgba(40,34,16,.33)');
  // The flue stands clear of the turf.
  foldStone(R, 52, 64, 95, 6, sun, snow); R(51, 70, 14, 3, '#493932'); R(50, 68, 16, 3, '#958672'); R(50, 68, 16, 1, landWhite({ snow }, '#cfb590'));
  R(33, 109, 84, 6, earth); R(34, 112, 82, 1, beam);
  for (let x = 38; x < 116; x += 10) { R(x, 112, 4, 5, '#332219'); R(x, 113, 3, 3, beam); R(x, 113, 3, 1, rim); }
  for (let x = 30; x < 120; x += 2) {
    const edge = Math.max(0, Math.abs(x - 74) - 19), h = 84 + Math.round(edge * 0.85 + Math.sin(x * 0.15) * 1.5 + wildHash(x, 1, 23) * 2);
    const eave = 108 + Math.round(1.7 * Math.cos(x * 0.18) + wildHash(x, 3, 23) * 3);
    R(x, h, 2, eave + 3 - h, earth); R(x, h, 2, eave - h, shade(thatch, 0.68));
    R(x, h, 2, Math.max(1, eave - h - 3), landWhite({ snow }, shade(thatch, 0.87 + wildHash(x, 4, 23) * 0.23)));
    R(x, h, 2, 3, landWhite({ snow }, shade(thatch, 1.35)));
    for (let y = h; y < eave - 2; y += 5) {
      const k = wildHash(x, y, 28); R(x, y + 1, 2, 1, landWhite({ snow }, k < 0.5 ? '#686531' : '#beb75a'));
      if (k > 0.66) R(x + 1, y - 2, 1, 3, landWhite({ snow }, '#a1ad47'));
      if (k > 0.9 && season < 2 && snow < 0.03) R(x + 1, y - 3, 1, 1, x % 6 ? '#ffe7ac' : '#e58459');
    }
  }
  R(60, 124, 26, 36, earth); R(62, 126, 22, 34, beam); R(65, 126, 16, 34, '#25191a');
  R(65, 128, 4, 31, '#473022'); R(66, 130, 1, 29, '#905c33'); R(80, 128, 1, 31, '#c88748');
  R(58, 121, 30, 6, earth); R(59, 122, 28, 3, beam); R(60, 122, 26, 1, rim);
  R(59, 159, 28, 1, '#c7b28e');
  // Mato's crook, on the two old nails over the door.
  R(57, 118, 35, 2, '#392011'); R(57, 118, 34, 1, '#ecc275'); R(91, 119, 1, 3, '#ecc275'); R(88, 122, 3, 1, '#ecc275'); R(88, 121, 1, 1, '#ecc275');
  for (const x of [64, 82]) R(x, 118, 1, 3, '#442c1b');
  R(43, 127, 14, 16, earth); R(45, 129, 10, 11, '#251919'); R(42, 141, 16, 2, '#b17f4b');
  // A folded fleece spills over a stave of the barrel.
  R(91, 142, 17, 18, earth); R(90, 145, 19, 12, earth);
  for (let x = 92; x < 108; x += 4) { R(x, 144, 3, 15, beam); R(x, 145, 1, 13, rim); }
  for (const y of [147, 155]) { R(90, y, 19, 2, '#3a3631'); R(93, y, 11, 1, '#928675'); }
  for (let i = 0; i < 7; i++) {
    const x = 92 + i * 2, y = 140 + Math.round(Math.abs(i - 3) * 0.8) + i % 2;
    landBlob(R, x, y, 3, 3, '#c5b49c'); landBlob(R, x, y - 2, 3, 2, '#f8ecd6');
  }
}
// Turn the hurdle back against the right pier, leaving the dog's way up the lane clear.
function foldHurdle(R, open, bowl) {
  const wood = '#724224', lit = '#d4994f', bark = '#462a1b', straw = '#f6d58a';
  const x = open ? 467 : 441, w = open ? 15 : 24;
  for (const u of [438, 464]) {
    R(u, 143, 5, 23, bark); R(u + 1, 143, 3, 21, wood); R(u + 1, 144, 1, 19, lit); R(u + 1, 142, 3, 2, straw);
  }
  for (let q = 0; q < 5; q++) {
    const u = x + Math.round(q * (w - 2) / 4);
    R(u, 148, 2, 16, bark); R(u, 148, 1, 15, lit);
  }
  for (const y of [149, 155, 161]) { R(x, y, w, 3, bark); R(x, y, w, 1, lit); R(x, y + 1, w, 1, wood); }
  landLimb(R, x + 1, 161, x + w - 1, 150, 3, 3, wood); landLimb(R, x + 1, 160, x + w - 1, 149, 1, 1, lit);
  for (const y of [148, 159]) { R(464, y, 5, 1, straw); R(464, y + 2, 5, 1, straw); }
  if (bowl) {
    R(441, 166, 14, 2, 'rgba(30,17,10,.32)'); R(442, 161, 12, 4, '#602f1e'); R(443, 163, 10, 3, '#b4542b'); R(445, 166, 6, 1, '#713425');
    R(442, 161, 12, 2, '#ffbe74'); R(444, 161, 8, 1, open ? '#ffeed0' : '#69301e'); R(444, 163, 3, 2, '#ed8747');
  }
}
function foldPot(E, potOn) {
  const { R, T, sky } = E, night = sky.night;
  R(154, 177, 21, 4, 'rgba(47,22,12,.38)');
  for (let q = 0; q < 10; q++) {
    const an = q * Math.PI / 5, x = Math.round(163 + Math.cos(an) * 9), y = Math.round(178 + Math.sin(an) * 3);
    R(x, y, 3, 2, '#54453b'); R(x, y - 1, 3, 2, '#918271'); R(x, y - 1, 2, 1, '#cbb79e');
  }
  R(157, 176, 13, 3, '#3a2a1c'); R(159, 177, 8, 1, '#e45028');
  for (const x of [154, 172]) { R(x, 151, 3, 28, '#46291a'); R(x + 1, 151, 1, 26, '#ba8045'); }
  R(152, 153, 25, 3, '#57301c'); R(152, 153, 25, 1, '#db9c50');
  for (const x of [154, 172]) { R(x, 152, 3, 1, '#ffe199'); R(x, 155, 3, 1, '#d0a067'); }
  R(163, 155, 2, 5, '#362c27'); R(161, 159, 6, 1, '#312822');
  for (const x of [158, 169]) landLimb(R, x, 165, 164, 159, 1, 1, '#3c322a');
  R(157, 164, 14, 8, '#2a2424'); R(159, 171, 10, 3, '#2a2424'); R(158, 166, 11, 5, '#46414a');
  R(159, 166, 2, 4, '#8a7770'); R(160, 172, 8, 1, '#ac5732'); R(156, 164, 16, 2, '#382722'); R(157, 165, 14, 1, '#cb8650');
  if (night < 0.95) { E.flame(163, 178, potOn ? 6 : 3); E.fire(163, 173, night > 0.4 ? 22 : 10); }
  if (potOn) {
    R(158, 164, 12, 1, '#f4bd62');
    E.air(() => {
      for (let q = 0; q < 3; q++) {
        const u = (T * 0.5 + q / 3) % 1;
        landFaint(E, 0.52 * (1 - u), () => R(160 + q * 3 + Math.round(Math.sin(u * 6 + q) * 2), 162 - Math.round(u * 19), 2, 3, '#fff4dd'));
      }
    });
  }
}
PLACE_SCENES.land_fold = { wild: true, draw(E) {
  const { R, T, sky, wx, snow, season } = E, f = foldFacts(), sun = sceneSun, night = sky.night, woodL = '#bc8746';
  const { me, nearTo } = landHere(FOLD.name);
  const openGate = f.left && night > 0.3, potOn = f.used;
  const keep = sceneKeeps(E.ctx()), key = season + '|' + sun + '|' + (snow > 0.03 ? Math.round(snow * 72) : 0);
  const hills = brush => foldHills(brush, season, sun, snow);
  if (keep) landKept(E, 'fold-hills|' + key, 45, 145, hills);
  else E.bare(() => hills(R));
  landLea(E, 128, 188, { seed: 21 });
  for (let i = 0; i < 74; i++) {
    const x = (i * 197 + 5) % 586, y = 136 + Math.round(wildHash(i, 9, 28) * 10), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + (wx.gust || 0) * 2));
    R(x, y - 3, 1, 4, '#596026'); R(x + 2 + sw, y - 5, 1, 5, '#a6ae54');
    if (season < 2) R(x + 2 + sw, y - 6, 2, 2, i % 3 ? '#f7df8c' : '#cc5435');
  }
  for (const [x, y] of [[8, 181], [112, 165], [226, 172], [240, 169], [329, 171], [500, 178], [568, 186], [585, 181]]) {
    const sw = Math.round(Math.sin(T * 1.6 + x) * (0.6 + (wx.gust || 0)));
    for (let i = 0; i < 9; i++) {
      const u = x + i * 2 - 8, v = y + (i * 7) % 5, h = 2 + (x + i * 7) % 5;
      R(u, v - h, 1, h, season < 2 ? '#525f25' : '#755631'); R(u + sw, v - h - 1, 1, 2, '#bdaf57');
      if (season < 2 && i % 2) R(u + sw, v - h - 2, 2, 2, i % 3 ? '#fff0a8' : '#dc7446');
    }
  }
  landAir(E, 122, { to: 165 }); landFoot(E, 165); E.wet(122); landSnow(E, 122, 68);
  // The stonework is kept. Its foot and the places where someone can pass behind it are said on every visit.
  landCast(E, 40, 160, 70, 74); R(36, 160, 80, 2, 'rgba(0,0,0,.2)');
  E.stands(160, { deep: 12 }); R(40, 112, 70, 48, '#51483d');
  const bothy = brush => foldBothy(brush, season, sun, snow);
  if (keep) landKept(E, 'fold-bothy|' + key, 66, 94, bothy);
  else bothy(R);
  const lamp = landAfter(night, 0.35);
  landFaint(E, lamp, () => {
    R(45, 129, 10, 11, '#f4a142'); R(46, 133, 8, 7, '#ffdf81'); R(69, 135, 2, 24, '#ee9e4e');
    E.glow(50, 135, 18 * lamp);
  });
  R(49, 128, 2, 13, '#53301e'); R(44, 133, 12, 1, '#53301e');
  E.stands(); E.eave(32, 111, 85); beaconSmoke(E, 58, 68, 44, 0.92, '#f6f1dd');
  // The fold is one thing, from the near wall back over the flock. The lane ends at the gate.
  landCast(E, 250, 166, 231, 12, 0.8);
  E.bare(() => { R(257, 136, 181, 28, 'rgba(56,40,16,.26)'); R(249, 165, 234, 3, 'rgba(0,0,0,.2)'); });
  E.stands(165, { deep: 17 });
  foldStone(R, 259, 473, 138, 2, sun, snow);
  for (let i = 0; i < 4; i++) {
    foldStone(R, 257 - i * 2, 264 - i * 2, 142 + i * 6, 3, sun, snow);
    foldStone(R, 466 + i * 2, 474 + i * 2, 142 + i * 6, 3, sun, snow);
  }
  const flock = [[274, 144, 1], [302, 142, 1], [335, 145, -1], [370, 142, 1], [397, 145, 1], [283, 157, -1], [317, 156, 1], [348, 158, -1], [385, 156, 1], [432, 141, -1], [416, 157, -1]];
  for (let q = 0; q < (openGate ? 9 : 11); q++) {
    const [x, y, d] = flock[q];
    E.animal('sheep', x, y, d, { seed: q, graze: landGrazes(T, q), c: q === 3 ? '#b19069' : q % 3 ? '#fff4dc' : '#e4d5b7' });
  }
  foldStone(R, 250, 439, 166, 2, sun, snow); foldStone(R, 468, 481, 166, 3, sun, snow);
  foldHurdle(R, openGate, f.left);
  E.stands();
  // ---- whoever is here ----
  const people = [], crook = (P, A) => { P(6, -42, 1, 42, woodL); P(6, -43, 3, 1, woodL); P(8, -42, 1, 3, woodL); };      // (a crook, in the hand of whoever is asked for with it)
  // the shepherds: in a knot, while they are afraid; about their work, after
  if (f.open) people.push([166, () => { const near = nearTo(290, 176, 100), d = near ? (me.x > 290 ? 1 : -1) : -1, sh = Math.round(Math.sin(T * 7) * 0.6);
    E.P(304, 165, d, { tunic: '#7a6a4a', skin: '#b8865c', hair: '#8a8478', hand: [4, -24], on: crook }); E.P(316, 166, d, { tunic: '#6a5a3a', skin: '#c9966c', hair: '#3a2a1c', hand: [4, -24], on: (P, A) => { P(-4, -27, 9, 4, '#ece6d6'); A(-4, -24, 9, 1, '#cfc8b4'); crook(P, A); } });
    E.P(282, 166 + sh, d, { tunic: '#8a7a52', skin: '#d9a57c', hair: '#6a4a2a', hand: [4, -24], on: crook }); }]);      // (the youngest, in front, who does the talking)
  else people.push([166, () => { E.P(288, 166, 1, { tunic: '#7a6a4a', skin: '#b8865c', hair: '#8a8478', hand: [4, -24], on: crook }); const u = (T * 0.03) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, bx = Math.round(500 + tri * 40); E.at(166, () => { E.P(bx, 166, u < 0.5 ? 1 : -1, { tunic: '#8a7a52', skin: '#d9a57c', hair: '#6a4a2a', moving: true, walk: T * 6, hand: [4, -24], on: crook }); }, { open: true }); }]);      // (the boy is walking the wall, and is in nobody's way)
  // the old white dog at the gate: up, and his tail going, for whoever comes
  if (f.dog && night < 0.3) people.push([167, () => landFaint(E, landBy(night, 0.3), () => {
    const near = nearTo(452, 176, 70), up = !near && Math.sin(T * 0.4) > 0.6;
    E.animal('hound', 452, 167, near && me.x > 452 ? 1 : -1, { c: '#f0ece0', seed: 1, wag: near, lie: !near, up, on: (P, A) => {
      const x = near || up ? 6 : 2, y = near ? -14 : up ? -7 : -5;
      A(x, y, 2, 4, '#a13521'); A(x, y + 3, 2, 1, '#ffca58');
    } });
  })]);
  // two or three of the flock out on the turf
  [[383, 178, 1], [423, 186, 1], [345, 187, -1]].forEach(([sx, sy, d], i) => people.push([sy, () => { const off = nearTo(sx, sy, 22); E.animal('sheep', off ? sx + d * 12 : sx, sy, d, { seed: i + 20, graze: !off && landGrazes(T, i + 20), open: true }); }, { open: true }]));      // (they get out of his way)
  // the fire, and the pot
  people.push([179, () => foldPot(E, potOn)]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { for (let q = 0; q < 3; q++) E.animal('wolf', 536 + q * 20, 176 + (q % 2) * 8, -1, { seed: q + 1, low: Math.sin(T * 0.7 + q * 2) > 0.5 ? 6 : 0 }); }]);      // wolves, that kill (each stands on its own ground)
    else people.push([178, () => { E.P(556, 178, -1, townsman(4)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [36, 181], lanista: [96, 181],
    at: [[76, 180], [58, 187], [40, 181], [22, 188], [86, 189], [10, 184], [66, 173], [48, 172]], rest: f.used ? FOLD_SEATS : null, sit: true,
    holds: () => ({ hand: [3, -14], on: (P, A) => { P(4, -16, 4, 3, '#b8703c'); A(4, -16, 4, 1, '#d08a50'); } }) }));
  E.byDepth(people);
  landShown(E, FOLD.name, f);
} };

// =====================================================================================================
// THE WOLF STONE
// In Greywood: a grey stone the size of a hut, cut into a wolf by no one living. The head looks at whoever comes,
// two hollows for its eyes and a row of teeth; the muzzle is thrust out, the forelegs set square, and the back, the
// haunch and the tail lie behind. Old marks are cut down its flanks, and small stones are set in a ring round it.
// There are bones at its foot, and a rag on a stick. Beside it is a grave with a shepherd's crook stuck in it, and
// what lies on the grave is the story: a big white animal that does not get up. It is a dog. Whether he is there
// after is seen: gone down to the flock by day and back at dusk; or lying there still; or a collar hung on the crook.
// =====================================================================================================
const WOLFSTONE = { name: $t('lands.WOLFSTONE.name.the_wolf_stone') };
function wolfFacts() {
  const { t, end, sites } = landStory(WOLFSTONE.name, 'whitewolf');
  return { t, end, open: !t.done, dog: end === 'dog', left: end === 'left', killed: end === 'killed', used: landUsed(WOLFSTONE.name),
    ...landFolk(sites) };
}
LAND_SCENES[WOLFSTONE.name] = { key: 'land_wolf', facts: wolfFacts,
  // the trodden grass at the foot of it
  walk: { top: 150, foot: 188, start: [100, 181],
    rest: () => null },
  spots(f) {
    const out = [], here = f.open || f.left;
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.go_up_to_the_animal_on_the_grave'), box: [424, 144, 468, 168], at: [408, 176], mark: [446, 134], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [512, 134, 590, 188] : [544, 138, 568, 182], at: f.errand.kind === 'errand_fight' ? [500, 182] : [532, 182], mark: f.errand.kind === 'errand_fight' ? [544, 128] : [556, 132], go: () => landMeet(f.errand) });
    if (!f.tale && here) out.push({ id: 'dog', name: f.left ? $t('lands.spots.name.the_old_white_dog') : $t('lands.spots.name.something_white_beside_the_stone'), box: [424, 144, 468, 168], at: [408, 176], look: f.left ? $t('lands.spots.look.he_lifts_his_head_knows_you_and') : $t('lands.spots.look.it_is_lying_on_the_grave_and_it') });
    out.push({ id: 'grave', name: $t('lands.spots.name.the_grave'), box: [418, 156, 484, 168], at: [404, 176], look: f.killed ? $t('lands.spots.look.old_mato_who_kept_the_sheep_on') : f.dog ? $t('lands.spots.look.old_mato_who_kept_the_sheep_on_2') : $t('lands.spots.look.a_shepherds_crook_stuck_in_a') });
    out.push({ id: 'stone', name: $t('lands.WOLFSTONE.name.the_wolf_stone'), box: [252, 50, 320, 118], at: [236, 178], look: $t('lands.spots.look.carved_by_no_one_living_the_eyes') });
    out.push({ id: 'marks', name: $t('lands.spots.name.the_marks_on_its_flank'), box: [322, 100, 392, 150], at: [350, 176], look: $t('lands.spots.look.rows_of_strokes_cut_one_at_a') });
    out.push({ id: 'hollow', name: $t('lands.spots.name.the_hollow_between_its_feet'), box: [266, 140, 298, 166], at: [282, 176], look: $t('lands.spots.look.dry_and_deep_enough_for_a_mans') });
    out.push(landWayOut());
    return out;
  } };
// A cut through the stone, given by its left and right edges at each turn. The two sides of the head
// are cut from the same pattern, one turned over. A row ends just short of the next row.
function wolfCut(R, x, d) {
  return (c, ...rows) => {
    for (let i = 3; i < rows.length; i += 3) {
      const y0 = rows[i - 3], a = rows[i - 2], b = rows[i - 1], n = rows[i] - y0;
      for (let j = 0; j < n; j++) {
        const l = Math.round(a + (rows[i + 1] - a) * j / n), r = Math.round(b + (rows[i + 2] - b) * j / n);
        if (r > l) R(x + (d > 0 ? l : -r), y0 + j, r - l, 1, c);
      }
    }
  };
}
// The outline gives the whole stone its depth on every visit, even when the carving is kept.
function wolfBlock(R) {
  const cut = wolfCut(R, 0, 1), edge = '#393737';
  cut(edge, 83, 308, 326, 90, 299, 352, 102, 294, 367, 119, 292, 378, 135, 293, 381, 164, 294, 381);
  cut(edge, 115, 395, 398, 127, 387, 400, 137, 375, 398, 145, 373, 395, 155, 368, 383);
  for (const d of [-1, 1]) {
    const side = wolfCut(R, 287, d);
    side(edge, 26, 33, 36, 36, 22, 37, 55, 7, 36, 68, 9, 31);
    side(edge, 46, 0, 12, 50, 0, 23, 68, 0, 34, 75, 0, 34, 89, 0, 45, 90, 0, 37,
      104, 0, 42, 105, 0, 34, 121, 0, 35, 122, 0, 29, 135, 0, 26, 149, 0, 23, 155, 0, 26, 164, 0, 26);
  }
}
// Pale ridges on the sunward side of the cuts, slate in their shadow. The last marks on the flank are fresh.
function wolfCarving(R, sun, season, snow) {
  const cut = wolfCut(R, 0, 1), white = c => landWhite({ snow }, c);
  const rim = '#e3d9ba', light = '#c2bba5', face = '#aaa595', mid = '#8b897f', dim = '#696963', deep = '#4e5050', cleft = '#363438', pit = '#201e23';
  const moss = ['#62753d', '#7e853e', '#796832', '#596148'][season], cap = white(shade(moss, 1.43));
  // The tail sweeps up behind the haunch.
  cut(dim, 117, 396, 397, 131, 388, 398, 141, 375, 394, 153, 373, 383);
  cut(mid, 120, 394, 396, 133, 385, 394, 142, 376, 388, 147, 376, 380);
  cut(light, 119, 395, 397, 131, 385, 389, 139, 377, 381);
  cut(deep, 134, 396, 397, 143, 381, 390, 151, 378, 380);
  cut(mid, 85, 310, 325, 92, 305, 352, 104, 301, 367, 119, 301, 376, 135, 302, 379, 161, 300, 379);
  cut(light, 85, 312, 325, 92, 316, 351, 104, 346, 367, 115, 362, 372, 120, 371, 373);
  cut(white(rim), 85, 311, 325, 92, 339, 351, 103, 363, 364);
  cut(dim, 97, 344, 348, 107, 322, 360, 141, 301, 365, 159, 298, 375);
  cut(face, 98, 344, 348, 107, 320, 356, 119, 315, 358, 142, 310, 352, 149, 310, 337);
  cut(deep, 111, 369, 370, 128, 355, 376, 147, 349, 379, 155, 346, 379, 162, 309, 378);
  cut(sun > 0 ? mid : light, 110, 364, 366, 120, 357, 373, 134, 354, 376, 147, 357, 371, 154, 368, 370);
  cut(dim, 116, 369, 370, 131, 367, 377, 148, 357, 371, 155, 368, 369);
  cut(face, 145, 350, 354, 152, 335, 361, 159, 331, 368);
  cut(light, 147, 349, 353, 152, 338, 347, 156, 336, 339);
  for (let i = 0; i < 3; i++) {
    const x = 333 + i * 6;
    R(x, 156, 5, 3, mid); R(x, 155, 4, 1, light); R(x + 4, 157, 1, 2, deep);
  }
  for (let q = 0; q < 3; q++) {
    const x = 325 + q * 9;
    landLimb(R, x, 90 + q * 3, x + 6, 99 + q * 2, 2, 1, dim);
    landLimb(R, x + 2, 90 + q * 3, x + 7, 99 + q * 2, 1, 1, rim);
  }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) {
    const x = 329 + i * 5 - row, y = 110 + row * 12 + (i + row) % 2, fresh = row === 2 && i >= 3, dx = i === 4 ? -3 : -1;
    landLimb(R, x + 1, y, x + 1 + dx, y + 8, 2, 1, fresh ? '#fff3d7' : light);
    landLimb(R, x, y, x + dx, y + 7, 2, 1, fresh ? cleft : dim);
  }
  // The hollow runs back between the paws, under the overhang of the breast.
  R(272, 134, 30, 29, deep); R(275, 139, 24, 24, cleft);
  cut('#15151a', 140, 281, 293, 144, 277, 297, 163, 277, 297);
  cut('#29272a', 141, 281, 293, 145, 277, 297, 148, 277, 297);
  cut('#100f13', 144, 282, 292, 149, 279, 295, 161, 279, 295);
  R(277, 160, 20, 3, '#665646'); R(280, 160, 14, 1, '#473e32');
  R(281, 159, 5, 2, '#ad8050'); R(282, 159, 3, 1, '#e6c584'); R(291, 161, 3, 1, '#bc9250');
  for (const d of [-1, 1]) {
    const side = wolfCut(R, 287, d), lit = d === -sun, high = lit ? rim : light, stone = lit ? light : mid, low = lit ? mid : dim;
    const chip = (x, y, w, h, c) => R(287 + (d > 0 ? x : -x - w), y, w, h, c);
    // The legs have been left square where the paws meet the earth.
    side(low, 115, 4, 27, 139, 7, 23, 152, 10, 21, 161, 10, 25);
    side(stone, 119, 9, 25, 136, 12, 22, 151, 13, 20, 155, 11, 23);
    side(lit ? high : low, 120, 23, 25, 147, 17, 21, 153, 20, 23);
    side(high, 150, 14, 19, 154, 10, 23, 158, 10, 24);
    chip(10, 156, 14, 6, low);
    for (let i = 0; i < 3; i++) {
      const x = 10 + i * 5;
      chip(x, 156, 4, 5, stone); chip(x, 155, 4, 2, high); chip(x + 3, 158, 2, 4, deep);
    }
    // The ruff, in three overlapping courses. Each point is cut back into the one beneath.
    side(deep, 86, 0, 26, 112, 0, 30, 131, 0, 21, 139, 0, 7);
    side(low, 92, 2, 23, 105, 6, 32, 117, 15, 32, 130, 22, 24);
    side(stone, 98, 17, 25, 109, 24, 32, 119, 32, 33);
    side(stone, 114, 0, 20, 125, 0, 15, 137, 0, 2);
    side(low, 120, 0, 8, 128, 0, 4, 135, 0, 1);
    side(high, 116, 16, 19, 127, 9, 12, 136, 2, 3);
    // A tall ear with a deep triangular recess.
    side(stone, 28, 33, 35, 39, 21, 35, 54, 13, 34, 67, 21, 30);
    side(high, 28, 33, 35, 43, 18, 23, 54, 13, 18);
    side(deep, 35, 31, 32, 53, 18, 32, 63, 24, 30);
    side(cleft, 41, 30, 31, 54, 23, 30, 60, 25, 27);
    side(low, 44, 30, 31, 53, 29, 32, 60, 27, 29);
    // From the crown to the cheek, with a bevel running down to the tip of each lock.
    side(low, 48, 0, 12, 53, 0, 23, 67, 0, 31, 77, 0, 32, 88, 0, 42, 89, 0, 33, 103, 0, 39, 104, 0, 30, 115, 0, 18);
    side(stone, 48, 0, 12, 54, 0, 22, 64, 0, 28, 71, 0, 30, 78, 0, 22, 95, 0, 18);
    side(high, 48, 0, 12, 51, 0, 17, 54, 12, 22, 66, 27, 28);
    side(low, 53, 0, 3, 57, 0, 10, 69, 7, 17, 77, 7, 8);
    side(stone, 55, 0, 3, 65, 0, 5, 73, 0, 7);
    side(deep, 71, 20, 25, 80, 13, 27, 91, 16, 31, 103, 20, 27, 115, 18, 19);
    side(stone, 71, 26, 29, 80, 19, 33, 87, 27, 39, 91, 24, 27);
    side(high, 75, 26, 28, 83, 29, 34, 87, 38, 40);
    side(stone, 82, 15, 19, 90, 13, 27, 101, 20, 36, 104, 20, 23, 112, 19, 20);
    side(high, 83, 17, 19, 93, 21, 28, 101, 33, 36);
    side(low, 87, 15, 16, 96, 16, 23, 110, 19, 21);
    // The brows shelter two empty sockets. The ridge under each is broken at the nose.
    side(high, 61, 22, 24, 63, 15, 26, 70, 5, 14, 74, 6, 8);
    side(deep, 65, 20, 27, 69, 11, 26, 74, 6, 23, 82, 10, 18, 84, 12, 15);
    side(pit, 68, 20, 25, 72, 10, 24, 75, 8, 22, 80, 11, 18, 81, 13, 15);
    side('#100f15', 69, 20, 24, 74, 9, 22, 77, 10, 17);
    side(high, 76, 22, 23, 81, 15, 19, 84, 9, 13, 85, 10, 11);
  }
  // Muzzle, lip and teeth. Two of them reach almost to the lower jaw.
  cut(deep, 94, 269, 305, 106, 268, 306, 119, 276, 298, 123, 283, 291);
  cut(mid, 110, 271, 303, 116, 276, 298, 120, 282, 292);
  cut(pit, 98, 268, 306, 106, 269, 305, 115, 276, 298, 117, 282, 292);
  for (const d of [-1, 1]) {
    const side = wolfCut(R, 287, d), lit = d === -sun;
    side(lit ? rim : face, 72, 0, 4, 81, 0, 7, 91, 0, 12, 98, 0, 9);
    side(lit ? face : mid, 78, 5, 6, 88, 8, 14, 98, 9, 20, 105, 3, 15);
    side(lit ? light : face, 91, 9, 11, 98, 1, 17, 103, 1, 12, 106, 3, 8);
    side(dim, 94, 14, 15, 100, 16, 19, 104, 11, 14);
    for (let i = 0; i < 4; i++) {
      const x = 1 + i * 4, y = 106 - (i === 3 ? 3 : 0), end = y + [5, 4, 10, 5][i];
      side(face, y, x, x + 4, end, x, x + 1);
      side('#f2e6c8', y, x, x + 3, end - 1, x, x + 1);
    }
    for (let i = 0; i < 2; i++) side(light, 112 - i, 2 + i * 4, 3 + i * 4, 116, 1 + i * 4, 5 + i * 4);
  }
  cut(cleft, 91, 280, 294, 94, 277, 297, 99, 280, 294, 102, 285, 289);
  R(280, 92, 14, 2, dim); R(280, 96, 5, 2, pit); R(289, 96, 5, 2, pit); R(286, 100, 2, 6, cleft);
  // Chips, veins, lichen and snow follow the ledges of the carving.
  for (let i = 0; i < 188; i++) {
    const x = 261 + Math.floor(wildHash(i, 2, 3421) * 106), y = 56 + Math.floor(wildHash(i, 5, 3421) * 100);
    if ((x < 265 && y > 130) || (x < 314 && y > 64 && y < 118) || (x > 310 && y < 98 + (x - 315) * 0.3)) continue;
    if ((x > 274 && x < 298 && y > 135) || (x > 324 && x < 354 && y > 105 && y < 145)) continue;
    R(x, y, 1 + i % 3, 1 + i % 2, i % 3 ? dim : light);
  }
  for (const [x, y, n] of [[296, 49, 14], [259, 78, 10], [301, 119, 14], [346, 94, 10], [370, 122, 18], [269, 133, 16]]) {
    for (let i = 0; i < n; i++) {
      const dx = Math.round(i * 0.24) + Math.round(2 * Math.sin(i * 0.8));
      R(x + dx, y + i, 2, 1, deep); R(x + dx + 2, y + i, 1, 1, light);
    }
  }
  for (const [x, y, w] of [[256, 44, 6], [275, 48, 18], [301, 52, 6], [315, 34, 6], [253, 86, 6], [322, 88, 10], [340, 93, 12], [358, 105, 6], [263, 151, 6], [318, 153, 12], [365, 148, 11]]) {
    for (let j = 0; j < w; j += 2) {
      const dy = Math.round(wildHash(j, y, 73) * 2), h = 3 + Math.round(wildHash(j, x, 241) * 5);
      R(x + j, y + dy, 2, h, moss); R(x + j, y + dy, 2, 2, cap);
    }
  }
  if (snow > 0.03) for (const [x, y, w] of [[252, 29, 3], [319, 29, 3], [275, 46, 24], [261, 63, 11], [301, 63, 11], [281, 90, 12], [331, 92, 20], [299, 154, 10], [265, 154, 10]]) R(x, y, w, 2, white(light));
}
// A coal at the back of each socket. The rest of the hollow stays dark.
function wolfEyes(E) {
  const { R, T, sky } = E, k = (0.68 + 0.32 * Math.sin(T * 1.3)) * landAfter(sky.night, 0.45);
  if (!k) return;
  for (const x of [271, 303]) {
    landFaint(E, 0.17 * k, () => landBlob(R, x, 75, 12, 8, '#ff4121'));
    landFaint(E, k, () => {
      R(x - 4, 74, 8, 3, '#b02c1b'); R(x - 2, 73, 4, 5, '#f04e23'); R(x - 1, 74, 2, 2, '#ffbe54');
    });
  }
}
// Tall firs shelter the edge of the glade. The old trees on either side have shed their lower boughs.
function wolfWood(R, season, sun, snow) {
  const white = c => landWhite({ snow }, c), H = (x, y) => wildHash(x, y, 8843);
  const near = ['#182f29', '#234734', '#40643d'], far = ['#2c493e', '#3c614b', '#588356'];
  for (const [x, h] of [[28, 98], [55, 102], [87, 75], [116, 86], [184, 72], [209, 63], [445, 68], [464, 88], [489, 74], [538, 103], [568, 97]]) {
    landPine(R, x, 130, h, far, sun, 0, snow > 0.3);
  }
  for (const [x, h] of [[5, 141], [77, 101], [142, 77], [163, 93], [199, 52], [423, 67], [515, 97], [562, 115], [587, 144]]) {
    landPine(R, x, 135, h, near, sun, 0, snow > 0.3);
  }
  for (const [x, d] of [[36, 1], [565, -1]]) {
    const bark = '#463b2e', dark = '#282621', high = '#745438';
    landLimb(R, x, 135, x - d * 8, -4, 19, 11, bark, dark, high);
    for (let i = 0; i < 45; i++) {
      const y = 3 * i, dx = Math.round((H(i, x) - 0.5) * 12);
      R(x + dx - d * Math.round((135 - y) / 18), y, 1 + i % 2, 4 + i % 9, dx * sun < -2 ? high : dark);
    }
    for (const s of [-1, 1]) {
      landLimb(R, x, 125, x + s * 27, 142, 9, 2, bark, dark, high);
      landLimb(R, x, 89, x + s * 21, 73, 7, 2, bark, dark, high);
      for (let i = 0; i < 4; i++) {
        const y = 8 + i * 15 + s * 3, reach = 37 + (i * 11) % 27;
        landLimb(R, x - d * 5, y, x + s * reach, y - 18, 6, 2, bark, dark, high);
        for (let q = 0; q < reach; q += 5) {
          const u = x + s * (q + 8), v = y - Math.round(q * 18 / reach), h = 8 + Math.round(H(u, v) * 10);
          R(u - 6, v - 6, 13, h - 3, near[0]); R(u - 3, v - 2, 6, h, near[0]);
          R(u - 2, v, 3, h, near[1]); R(u - 5, v - 6, 9, 3, white(near[2]));
        }
      }
    }
  }
  const fern = season === 2 ? ['#62371e', '#9f5226', '#d58839'] : ['#253f2b', '#48632c', '#849347'];
  for (let i = 0; i < 35; i++) {
    const x = i * 17 + 3, y = 132 + i % 5;
    if (x > 202 && x < 430) continue;
    if (i % 5 === 2) continue;
    if (i % 4 === 0) landRock(R, x, y + 4, 32, 12, LAND_ROCK, i, sun);
    landBush(R, x + 5, y + 6, 20 + i % 8, 6 + (i * 7) % 13, fern, sun, season === 0 && i % 2 ? '#f4daa7' : null, i);
  }
}
// A pale track down to the stone, worn into the turf between the roots.
function wolfFloor(E, grass) {
  const { R, T, season, wx } = E, H = (i, q) => wildHash(i, q, 4532);
  const earth = mixHex(grass, '#bd9865', 0.76), grit = shade(earth, 0.8), leaf = season === 2 ? '#d69036' : '#adad58';
  landBlob(R, 309, 164, 131, 16, grit); landBlob(R, 310, 161, 124, 16, earth);
  for (let y = 170; y < 190; y++) {
    const x = Math.round(285 - (y - 170) * 1.2), w = 19 + Math.round((y - 170) * 0.9 + H(y, 3) * 7);
    R(x - w, y, w * 2, 1, earth); R(x + w - 4, y, 6, 1, grit);
  }
  for (let i = 0; i < 136; i++) {
    const x = (i * 137 + 37) % 590, y = 146 + Math.round(H(i, 9) * 42);
    R(x, y, 2 + i % 4, 1, i % 2 ? 'rgba(50,36,17,.19)' : 'rgba(252,233,160,.29)');
  }
  for (const x of [7, 29, 105, 136, 174, 197, 469, 494, 528, 562, 587]) {
    const y = x < 120 || x > 535 ? 174 + x % 12 : 149 + x % 6, sway = Math.round(Math.sin(T + x) * (0.7 + (wx.gust || 0) * 2));
    for (let q = 0; q < 10; q++) {
      const u = x + q * 2 - 10, v = y + Math.round(H(x, 15 + q) * 5), h = 3 + Math.round(H(x, q) * 6);
      const dx = Math.round(sway + (q - 5) * 0.4);
      R(u, v - h + 2, 1, h, '#48512b'); R(u + dx, v - h, 1, 3, leaf);
      R(u + Math.round(dx / 2), v - h + 2, 2, 2, season < 2 ? '#788539' : '#865f35');
      if (season < 2 && q % 3 === 0) R(u + dx - 1, v - h - 1, 3, 2, q % 2 ? '#efe7c0' : '#a58ec5');
    }
  }
}
function wolfRing(E, back) {
  const { R, snow } = E;
  for (let i = 0; i < 24; i++) {
    const an = (i + 0.5) * Math.PI / 12, x = 311 + Math.round(Math.cos(an) * 122), y = 163 + Math.round(Math.sin(an) * 14);
    if ((i >= 12) !== back) continue;
    const w = 8 + (i * 7) % 6, h = 4 + (i * 3) % 5;
    if (back) E.stands(y, { open: true });
    landBlob(R, x + 2, y, w - 1, 2, 'rgba(35,26,12,.32)');
    landRock(R, x, y, w, h, LAND_ROCK, 431 + i, sceneSun);
    R(x - 2, y - h, 4, 1, landWhite(E, '#d8caa5'));
    if (snow > 0.03) R(x - 3, y - h + 1, 6, 1, landWhite(E, '#bfbba9'));
    if (back) E.stands();
  }
}
// The bones are scattered outside the hollow. The offering itself goes on the flat stone.
function wolfOffering(E, meat) {
  const { R, T, wx } = E, bone = '#eee1be', shadow = '#998965', pit = '#302626';
  E.stands(165, { open: true });
  for (const [x, y, dx, dy] of [[230, 161, 13, -4], [240, 166, 11, -2], [246, 158, 10, 6], [321, 161, 12, -1]]) {
    landLimb(R, x, y + 1, x + dx, y + dy + 1, 2, 2, shadow);
    landLimb(R, x, y, x + dx, y + dy, 2, 2, bone);
    for (const [u, v] of [[x, y], [x + dx, y + dy]]) { R(u - 1, v - 1, 3, 4, shadow); R(u - 1, v - 2, 3, 4, bone); }
  }
  // The horned skull on the far side of the stone.
  landBlob(R, 235, 150, 7, 4, shadow); landBlob(R, 235, 149, 6, 4, bone);
  for (const d of [-1, 1]) {
    landLimb(R, 235 + d * 4, 147, 235 + d * 10, 143, 3, 2, shadow);
    landLimb(R, 235 + d * 10, 143, 235 + d * 11, 139, 2, 1, bone);
    R(234 + d * 3, 148, 3, 3, pit);
  }
  R(232, 151, 6, 4, bone); R(233, 154, 4, 2, shadow); R(234, 152, 2, 2, pit);
  // Strips of the rag pull free at the end.
  E.stands(164); R(408, 117, 1, 47, '#a17742'); R(407, 116, 3, 3, '#623c20');
  for (let i = 0; i < 18; i++) {
    const dy = Math.round(Math.sin(T * 2.2 - i * 0.3) * i * (0.09 + (wx.gust || 0) * 0.14));
    R(409 + i, 120 + dy, 1, 11 - Math.floor(i * 0.45), '#782c24'); R(409 + i, 120 + dy, 1, 2, '#c05035');
    if (i < 14) R(409 + i, 129 + dy, 1, 2, '#9b3425');
  }
  R(407, 121, 3, 1, '#dec07e'); R(407, 128, 3, 1, '#dec07e');
  E.stands(166);
  landBlob(R, 214, 165, 13, 3, '#55534e'); R(202, 160, 24, 5, '#8a8579'); R(203, 159, 22, 3, landWhite(E, '#cec5b1'));
  R(203, 162, 5, 2, '#b2ad99'); R(222, 162, 4, 4, '#676458'); R(217, 163, 2, 2, '#625d55');
  if (meat) {
    R(215, 155, 7, 3, shadow); R(219, 153, 3, 5, bone); R(221, 154, 2, 3, bone);
    landBlob(R, 212, 158, 7, 4, '#63271f'); landBlob(R, 212, 157, 6, 3, '#b34831');
    R(209, 155, 6, 1, '#ed9972'); R(210, 156, 2, 2, '#f0cea8');
  }
  E.stands();
}
function wolfGrave(E, f, x, grass, bread) {
  const { R, season } = E, sod = landWhite(E, shade(grass, 0.86));
  E.stands(166, { deep: 6 });
  landBlob(R, x, 165, 26, 5, '#534127'); landBlob(R, x, 163, 26, 5, sod);
  for (let i = 0; i < 11; i++) R(x - 22 + i * 4, 161 + i % 2, 3, 1, landWhite(E, shade(grass, 1.15)));
  if (f.dog) R(x - 15, 165, 30, 2, '#897a47');
  if (f.killed) {
    landBlob(R, x - 4, 169, 21, 3, '#62442f'); landBlob(R, x - 4, 168, 20, 2, sod);
    for (let q = 0; q < 4; q++) R(x - 21 + q * 10, 167, 1, 3, '#765e36');
  }
  const wood = '#65401e', gold = '#c79850';
  R(x + 30, 115, 3, 51, wood); R(x + 30, 115, 1, 48, gold);
  R(x + 22, 111, 9, 4, wood); R(x + 22, 111, 8, 1, gold); R(x + 20, 113, 3, 9, wood); R(x + 20, 113, 1, 8, gold);
  R(x + 29, 113, 3, 4, wood); R(x + 21, 120, 4, 3, wood); R(x + 21, 120, 3, 1, gold);
  for (let i = 0; i < 3; i++) R(x + 29, 133 + i * 2, 4, 1, '#d9bd7c');
  if (f.killed) {
    for (let i = 0; i < 14; i++) {
      const w = Math.round(6 * Math.sin((i + 1) * Math.PI / 15));
      for (const d of [-1, 1]) { R(x + 23 + d * w, 120 + i, 3, 2, '#582a1f'); R(x + 24 + d * w, 120 + i, 1, 2, '#c56344'); }
    }
    R(x + 22, 134, 4, 4, '#9e6738'); R(x + 23, 134, 2, 3, '#f8c86a');
  }
  for (const dx of [-21, -17, 14, 16, 21, 24]) {
    const h = 5 + Math.abs(dx) % 5;
    R(x + dx, 163 - h, 1, h, '#4a632d');
    if (season < 2) { R(x + dx - 1, 161 - h, 3, 3, '#f6ecd0'); R(x + dx, 162 - h, 1, 1, '#d68c27'); }
  }
  if (bread) { landBlob(R, x - 24, 165, 4, 3, '#a9662d'); R(x - 27, 163, 6, 2, '#edb45b'); R(x - 26, 163, 2, 1, '#f6e4a2'); }
  E.stands();
}
function wolfRaven(E) {
  const { R, T } = E, ink = '#191821', nod = Math.sin(T * 1.1) > 0.7 ? 2 : 0;
  R(284, 42, 1, 5, ink); R(288, 42, 1, 5, ink); landBlob(R, 286, 40, 7, 4, ink);
  R(276, 42, 8, 2, ink); R(274, 44, 6, 1, ink); R(281, 39, 7, 2, '#414252'); R(283, 38, 5, 1, '#68677c');
  R(289, 34 + nod, 6, 6, ink); R(295, 36 + nod, 4, 2, ink); R(298, 38 + nod, 1, 1, ink); R(293, 35 + nod, 1, 1, '#f6cb69');
}
PLACE_SCENES.land_wolf = { wild: true, draw(E) {
  const { R, T, sky, snow, season } = E, f = wolfFacts(), night = sky.night, sun = sceneSun;
  const grass = ['#7d984d', '#899448', '#997d43', '#737855'][season];
  const { scn, nearTo } = landHere(WOLFSTONE.name);
  // what the place remembers while it is looked at: the dog just to come away (awayT), bread just left him (breadT), meat just left at the stone (meatT)
  if (scn) { if (scn.openWas === true && f.dog) scn.awayT = T; if (scn.openWas === true && f.left) scn.breadT = T; if (scn.usedWas === false && f.used) scn.meatT = T; }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const awayU = scn && scn.awayT !== undefined ? T - scn.awayT : 99, meatU = scn && scn.meatT !== undefined ? T - scn.meatT : 99, dusk = night > 0.25;
  const onGrave = f.open || f.left || (f.dog && dusk && awayU >= 99), meat = f.used && !(f.left && meatU > 7);
  const GX = 446;      // (the middle of the grave)
  // ---- Greywood behind it, and the glade ----
  const key = sun + '|' + season + '|' + (snow > 0.03 ? Math.round(snow * 72) : 0), keep = sceneKeeps(E.ctx());
  landGreywood(E, { h: 34, key: 'wolf' });
  landGlade(E, grass, { clear: [180, 500] });
  const wood = brush => wolfWood(brush, season, sun, snow);
  if (keep) landKept(E, 'wolf-firs|' + key + '|' + (snow > 0.3), 0, 146, wood);
  else E.bare(() => wood(R));
  landMist(E, 109, 24);
  E.bare(() => wolfFloor(E, grass));
  landAir(E, 124, { far: 0 }); landFoot(E, 166); E.wet(124); landSnow(E, 124, 66);
  landCast(E, 261, 164, 120, 110);
  E.bare(() => landBlob(R, 320, 164, 91, 5, 'rgba(34,25,20,.36)'));
  wolfRing(E, true);
  E.bare(() => wolfRing(E, false));
  E.stands(164, { deep: 14 });
  wolfBlock(R);
  const carving = brush => wolfCarving(brush, sun, season, snow);
  if (keep) landKept(E, 'wolf-cut|' + key, 24, 140, carving);
  else carving(R);
  wolfEyes(E);
  E.stands();
  wolfOffering(E, meat);
  wolfGrave(E, f, GX, grass, f.left && scn && scn.breadT !== undefined);
  if (night < 0.6 && !onGrave) landFaint(E, landBy(night, 0.6), () => wolfRaven(E));
  // ---- whoever is here ----
  const people = [];
  // the white dog, on the grave: his head comes up for whoever comes near; and, left there, his tail
  if (onGrave) people.push([167, () => { const near = nearTo(GX, 176, 100), eating = f.left && meatU > 2 && meatU < 11;
    if (eating) { const u = meatU < 5 ? (meatU - 2) / 3 : meatU > 8 ? 1 - (meatU - 8) / 3 : 1, dx = Math.round(GX - u * (GX - 232)), dy = Math.round(166 + Math.sin(u * Math.PI) * 8), going = meatU < 5 || meatU > 8; E.animal('hound', dx, dy, meatU > 8 ? 1 : -1, { c: '#f0ece0', seed: 1, moving: going, walk: T * 10, low: going ? 0 : 9, open: true }); return; }      // (on his way to the meat and back, he is in nobody's way)
    E.animal('hound', GX, 166, -1, { c: '#f0ece0', seed: 1, lie: true, up: near, wag: f.left && near }); }]);
  // brought away: on his feet, lame, down the hill after the school
  if (f.dog && awayU < 10) people.push([174, () => { const u = awayU / 10, dx = Math.round(GX - u * 490), dy = Math.round(166 + Math.min(1, u * 3) * 10); E.animal('hound', dx, dy, -1, { c: '#f0ece0', seed: 1, moving: true, walk: T * 8, wag: true, open: true }); }, { open: true }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { for (let q = 0; q < 3; q++) E.animal('wolf', 536 + q * 20, 176 + (q % 2) * 8, -1, { c: q ? null : '#e8e4dc', seed: q + 1, low: Math.sin(T * 0.7 + q * 2) > 0.5 ? 6 : 0 }); }]);      // the pack that lives at the stone, and always has: the first of them white
    else people.push([178, () => { E.P(556, 178, -1, Object.assign({ item: 'staff' }, townsman(6))); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [36, 181], lanista: [100, 181],
    at: [[78, 180], [60, 187], [42, 181], [24, 188], [88, 189], [10, 184], [68, 173], [50, 172]], rest: null }));
  E.byDepth(people);
  landShown(E, WOLFSTONE.name, f);
} };

// =====================================================================================================
// THE LIME KILN
// In the Quarry Hills: a squat drum of stone with an iron band round its belly, narrowing to a throat that smokes;
// the arch of the draw-hole at its foot with the fire in it; the ramp it is charged from on one side, with stone
// waiting to be burned, and on the other the white heap of what comes out, and a barrow. Lime dust lies on
// everything. Fuscus the lime burner does not leave the fire. While no stone comes from the quarry he feeds it his
// own fence, a rail at a time, and it burns low; and if it is let go out, it is cold, and so is he.
// =====================================================================================================
const KILN = { name: $t('lands.KILN.name.the_lime_kiln') };
const KILN_SEATS = [[262, 178, 1], [274, 187, 1], [248, 187, 1], [336, 178, -1], [324, 187, -1], [350, 187, -1], [236, 178, 1], [362, 178, -1]];      // (where before the draw-hole each man sits to dry)
function kilnFacts() {
  const { t, end, sites } = landStory(KILN.name, 'kiln');
  return { t, end, open: !t.done, out: end === 'out', round: end === 'round', broken: end === 'broken', fed: !!end && end !== 'out', help: !t.done && !!t.help && t.step >= 1, used: landUsed(KILN.name),
    ...landFolk(sites) };
}
LAND_SCENES[KILN.name] = { key: 'land_kiln', facts: kilnFacts,
  // the white ground before the draw-hole
  walk: { top: 152, foot: 188, start: [96, 181],
    rest: f => (f.used ? KILN_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_lime_burner'), box: [338, 128, 362, 168], at: [328, 176], mark: [350, 120], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [512, 134, 590, 188] : [544, 138, 568, 182], at: f.errand.kind === 'errand_fight' ? [498, 182] : [532, 182], mark: f.errand.kind === 'errand_fight' ? [544, 128] : [556, 132], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'fuscus', name: $t('lands.spots.name.fuscus_the_lime_burner'), box: [338, 128, 362, 168], look: f.out ? $t('lands.spots.look.he_sits_with_his_back_to_it_his') : f.round ? $t('lands.spots.look.he_clears_his_own_bench_for_you') : f.broken ? $t('lands.spots.look.he_has_his_stone_and_his_fire_he') : $t('lands.spots.look.white_to_the_eyebrows_and_he_has') });
    out.push({ id: 'kiln', name: $t('lands.spots.name.the_kiln'), box: [262, 62, 336, 136], look: f.out ? $t('lands.spots.look.cold_a_kiln_that_goes_out_cracks') : f.open ? $t('lands.spots.look.it_has_burned_for_nineteen_years') : $t('lands.spots.look.it_has_been_alight_for_nineteen') });
    if (f.open) out.push({ id: 'fence', name: $t('lands.spots.name.what_is_left_of_his_fence'), box: [420, 140, 500, 166], look: $t('lands.spots.look.posts_and_the_holes_where_the') });
    out.push({ id: 'stone', name: $t('lands.spots.name.the_stone_waiting_to_be_burned'), box: [150, 140, 214, 166], look: f.fed ? $t('lands.spots.look.a_cartload_from_the_quarry_and') : f.out ? $t('lands.spots.look.a_little_loose_stone_come_too') : $t('lands.spots.look.two_days_of_it_he_says_and_he') });
    out.push({ id: 'lime', name: $t('lands.spots.name.the_lime'), box: [376, 146, 420, 166], look: $t('lands.spots.look.quicklime_it_is_kept_dry_and') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_kiln = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = kilnFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const turf = ['#a9a070', '#b0a468', '#a8965e', '#989070'][SE], turfL = '#c3ba8c', K1 = '#b8ab94', K2 = '#a39a84', K3 = '#8f8676', KL = '#d8cdb6', KD = '#6d6658', lime = '#f0ece0', white = '#ffffff', dust = '#ddd5bd', wood = '#6b4f2c', woodL = '#8a6a3a';
  const { scn, me, nearTo } = landHere(KILN.name);
  const fire = f.out ? 0 : f.open ? 0.4 : 1, fl = Math.sin(T * 9) > 0 ? 1 : 0, lit = night > 0.4;
  // ---- the Quarry Hills ----
  R(0, 122, 590, 68, turf);
  for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * 0.013 + 0.5) * 7 + Math.sin(x * 0.05) * 2); landRise(E, x, 122 + h - 8, 11, turfL, shade(turfL, 1.1)); }
  for (let q = 0; q < 14; q++) { const bx = (q * 167 + 30) % 570, by = 126 + (q * 19) % 26; if (bx > 130 && bx < 430) continue; R(bx, by, 6, 3, q % 2 ? '#d2cbb6' : '#b3ac98'); R(bx, by, 4, 1, '#e8e4d8'); }      // rock breaking through the turf
  for (const [bx, by] of [[60, 132], [520, 128], [470, 136], [110, 138]]) { landBlob(R, bx, by, 7, 4, '#627a3e'); R(bx - 4, by - 4, 6, 1, '#86a05a'); }
  landBlob(R, 300, 164, 190, 7, 'rgba(240,236,224,.45)');                                                                                                       // lime dust on everything
  landLea(E, 130, 166, { seed: 61, flowers: false });
  landAir(E, 122, { to: 166 });
  E.wet(122);
  landSnow(E, 122, 68);
  // ---- the ramp it is charged from, and a plank from the top of it to the throat ----
  E.stands(165, { deep: 13 });      // (the ramp and the kiln go back as far as the ground does: nobody stands in them)
  for (let i = 0; i < 56; i++) { const y = 164 - i, x0 = 178 + Math.round(i * 1.25); R(x0, y, 262 - x0 + 8, 1, i % 2 ? '#a89a78' : '#b8a888'); R(x0, y, 2, 1, '#c8ba98'); } R(176, 164, 90, 2, 'rgba(0,0,0,.2)');
  R(246, 104, 30, 2, woodL); R(246, 106, 30, 1, wood);
  // ---- the kiln ----
  const X0 = 258, X1 = 342;
  E.stands(166, { deep: 14 });
  R(X0 - 4, 164, X1 - X0 + 12, 3, 'rgba(0,0,0,.22)'); landCast(E, X0, 166, X1 - X0, 100);
  R(X0, 98, X1 - X0, 68, K1); R(sun > 0 ? X0 : X1 - 5, 98, 5, 68, KL); R(sun > 0 ? X1 - 10 : X0, 98, 10, 68, 'rgba(40,30,20,.16)'); R(X0, 98, X1 - X0, 2, KL);                                          // the drum of it
  R(X0 + 10, 78, X1 - X0 - 20, 20, K2); R(sun > 0 ? X0 + 10 : X1 - 14, 78, 4, 20, K1); R(sun > 0 ? X1 - 18 : X0 + 10, 78, 8, 20, 'rgba(40,30,20,.14)');                                                       // its shoulder
  R(X0 + 20, 62, X1 - X0 - 40, 16, K3); R(X0 + 20, 62, 3, 16, K2); R(X0 + 18, 60, X1 - X0 - 36, 3, KD); R(X0 + 24, 62, X1 - X0 - 48, 3, '#2a1c14');                      // the throat, and the black of it
  for (let c = 0; c < 8; c++) { const cy = 104 + c * 8; R(X0, cy, X1 - X0, 1, K2); for (let q = 0; q < 5; q++) R(X0 + 8 + q * 16 + (c % 2) * 8, cy - 7, 1, 7, K2); } for (let c = 0; c < 2; c++) R(X0 + 10, 84 + c * 7, X1 - X0 - 20, 1, K3);      // its courses
  R(X0 - 1, 126, X1 - X0 + 2, 4, '#5a5a5a'); R(X0 - 1, 126, X1 - X0 + 2, 1, '#7a7a7a'); for (let q = 0; q < 6; q++) R(X0 + 6 + q * 14, 127, 2, 2, '#3a3a3a');           // the iron band round its belly
  for (let q = 0; q < 10; q++) R(X0 + 6 + (q * 23) % 70, 100 + (q * 31) % 60, 4 + (q % 3) * 2, 1, 'rgba(240,236,224,.6)');                                               // (dust)
  // the arch of the draw-hole, and what is in it
  R(X0 + 24, 134, 36, 32, K3); R(X0 + 24, 134, 36, 2, KD); R(X0 + 28, 138, 28, 28, '#2a1c14'); R(X0 + 28, 138, 2, 28, KD); R(X0 + 54, 138, 2, 28, KD); for (let q = 0; q < 5; q++) R(X0 + 26 + q * 7, 132 - (q === 2 ? 2 : q === 1 || q === 3 ? 1 : 0), 6, 3, K2);
  if (fire > 0) { const h = Math.round(6 + fire * 14) + fl; R(X0 + 32, 166 - h, 20, h, '#e2702a'); R(X0 + 36, 166 - Math.round(h * 0.6), 12, Math.round(h * 0.6), fl ? '#fff0b0' : '#f5c04a'); E.flame(X0 + 42, 164, Math.round(4 + fire * 8)); E.fire(X0 + 42, 156, Math.round((lit ? 30 : 14) * (0.5 + fire * 0.5))); }
  else { R(X0 + 32, 160, 20, 6, '#4a443a'); R(X0 + 34, 158, 14, 2, '#6a645c'); }                                                                                       // (grey ash)
  E.stands();
  // smoke from the throat: a column when it is fed, a thread when it is not
  if (fire > 0) for (let q = 0; q < (fire > 0.5 ? 8 : 3); q++) { const u = (T * 0.13 + q * (fire > 0.5 ? 0.125 : 0.33)) % 1; ctx.globalAlpha = (fire > 0.5 ? 0.55 : 0.3) * (1 - u); R(X0 + 38 + Math.sin(u * 5 + q) * 5 + u * gust * 50, 58 - u * 52, (fire > 0.5 ? 6 : 3) + u * 9, 4 + u * 3, '#e6e6e1'); } ctx.globalAlpha = 1;
  // ---- stone waiting to be burned; and, when the quarry is sending again, a cart of it ----
  const pile = f.fed ? 9 : f.out ? 2 : 4; E.stands(164); for (let q = 0; q < pile; q++) { const sx = 152 + (q % 4) * 15 + (q > 3 ? 6 : 0), sy = 164 - Math.floor(q / 4) * 8; R(sx, sy - 8, 13, 8, '#d8d4c6'); R(sx, sy - 8, 13, 1, lime); R(sx + 11, sy - 7, 2, 7, '#b8b2a0'); } E.stands();
  if (f.fed) { const cx = 84, cy = 165; E.stands(cy + 1, { deep: 8 }); R(cx, cy - 14, 50, 6, wood); R(cx, cy - 14, 50, 1, woodL); for (const wxx of [cx + 10, cx + 40]) { landBlob(R, wxx, cy - 6, 7, 7, '#4a3620'); landBlob(R, wxx, cy - 6, 5, 5, wood); R(wxx - 1, cy - 12, 2, 12, '#4a3620'); R(wxx - 6, cy - 7, 12, 2, '#4a3620'); } for (let q = 0; q < 4; q++) { R(cx + 3 + q * 11, cy - 22 - (q % 2) * 2, 10, 8 + (q % 2) * 2, '#d8d4c6'); R(cx + 3 + q * 11, cy - 22 - (q % 2) * 2, 10, 1, lime); } R(cx - 22, cy - 11, 22, 2, '#4a3620'); E.stands(); }
  // ---- what comes out: the white heap, and a barrow ----
  E.stands(166, { deep: 14 });      // (the heap is as deep as it is wide, and is not walked on)
  for (let q = 0; q < 12; q++) { const w = Math.round((12 - q) * 1.5) + 1; R(398 - w, 165 - q, w * 2, 1, q > 8 ? white : lime); R(398 - w, 165 - q, 2, 1, white); }
  { const bx = 424, by = 165; E.stands(by); R(bx, by - 11, 16, 7, woodL); R(bx, by - 11, 16, 1, '#a8834a'); R(bx + 16, by - 9, 12, 1, wood); R(bx + 2, by - 13, 12, 2, lime); landBlob(R, bx + 3, by - 3, 3, 3, '#3a2a1c'); R(bx + 12, by - 4, 1, 4, wood); E.stands(); }
  // ---- his fence: whole; or only the posts of it ----
  for (let q = 0; q < 6; q++) { const px = 456 + q * 22; E.stands(166); R(px, 146, 2, 20, wood); R(px, 146, 1, 20, woodL); if (!f.open || q > 3) { R(px, 150, 22, 2, woodL); R(px, 158, 22, 2, wood); E.shut(px, 163, px + 22, 168); } } E.stands();      // (each post is in the way by itself; where the rails are still on, there is no way between two of them)
  if (f.open) { E.stands(162); for (let q = 0; q < 3; q++) R(362 + q * 3, 160 - q * 2, 24, 2, q % 2 ? wood : woodL); E.stands(); }                                                              // (rails, stacked by the draw-hole)
  // a goat
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => E.animal('goat', f.open ? 474 : 520, f.open ? 166 : 160, 1, { c: '#d8d0bc', seed: 4, graze: Math.sin(T * 0.8) > 0 }));
  // ---- the white ground ----
  R(0, 166, 590, 24, dust); landFringe(E, 166, '#cfc7ae', 5); for (let i = 0; i < 130; i++) R((i * 97 + 13) % 588, 169 + Math.round(wildHash(i, 8, 20) * 19), 3, 1, i % 3 ? '#cfc7ae' : lime);
  for (const ry of [176, 184]) R(0, ry, 250, 1, 'rgba(120,110,80,.2)');                                                                                           // the ruts of the stone carts
  landFoot(E, 166);
  E.wetOn(166);
  if (E.snow > 0.03) { landSnow(E, 166, 24); ctx.globalAlpha = 0.72 * E.snow; ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], fu = { tunic: '#d8d4c6', skin: '#c9a888', hair: '#e0dcd0' };
  // Fuscus: at the draw-hole with a rail, while he has nothing else to burn; raking, when he is fed; and sat with his back to it when it is out
  people.push([168, () => { const near = nearTo(350, 176, 80);
    if (f.out) { landSitter(R, 350, 167, 1, Object.assign({ turn: false }, fu)); return; }
    const d = near ? (me.x > 350 ? 1 : -1) : -1, feed = !near && f.open && (T * 0.2) % 1 > 0.7, rake = !near && !f.open ? Math.round(Math.sin(T * 2.2) * 3) : 0;
    E.P(350, 167, d, Object.assign({ hand: [3, f.open && !feed ? -22 : -16], on: (P, A) => { P(-4, -17, 9, 12, '#8a6a4a'); A(-4, -17, 9, 1, '#a8834a'); A(-4, -16, 2, 11, '#6f5238'); if (f.open) P(5, feed ? -15 : -21, feed ? 26 : 16, 2, woodL); else { P(5, -15, 22 + rake, 1, '#5a5a5a'); P(25 + rake, -15, 2, 5, '#5a5a5a'); } } }, fu));                                                                           // (his leather apron)
    }]);
  // two of the school left to help him feed it
  if (f.help) people.push([169, () => { [0, 1].forEach(i => {      // (to and fro between the cut stone and the kiln: up with a block, and back for another)
      const X0 = 204, X1 = 252, y = 168 + i * 2, look = { tunic: '#8a3a2e', skin: TOWN_SKINS[(i * 2 + 1) % 4], hair: '#2a1c14' };
      const u = (T / 7 + i * 0.5) % 1, up = u < 0.46, down = u >= 0.54, k = up ? u / 0.46 : down ? 1 - (u - 0.54) / 0.46 : 1, hx = Math.round(X0 + (X1 - X0) * k), d = down ? -1 : 1, mv = (up || down) && k > 0.02 && k < 0.98;
      E.P(hx, y, d, Object.assign({ moving: mv, walk: T * 8 + i * 2 }, look));
      if (up || (!down && u < 0.5)) { const lift = u < 0.04 ? Math.round((1 - u / 0.04) * 6) : !up ? -Math.round((u - 0.46) / 0.04 * 4) : 0; R(hx + 5, 146 + lift, 12, 8, '#d8d4c6'); R(hx + 5, 146 + lift, 12, 1, lime); } }); }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[536, 176], [556, 184], [576, 176]])]);
    else people.push([178, () => { E.P(556, 178, -1, townsman(2)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [36, 181], lanista: [96, 181],
    at: [[76, 180], [58, 187], [40, 181], [22, 188], [86, 189], [10, 184], [66, 173], [48, 172]], rest: f.used ? KILN_SEATS : null, sit: true,
    holds: (x, y, d, look) => (Math.sin(T * 1.2 + x) > 0.4 ? { hand: [6, -17], on: P => P(7, -19, 2, 2, shade(look.skin, 0.76)) } : null) }));      // (their hands out to it)
  E.byDepth(people);
  landShown(E, KILN.name, f);
} };

// =====================================================================================================
// THE GREAT QUARRY
// In the Quarry Hills: a hill with its side taken out. Three benches are cut back into it one above another, the
// walls come forward either side, turf hangs over the lip of the topmost cut, and the floor is white dust with the
// cut stone standing on it. There is a crane on the top shelf, a block half out of the lowest face with the wedges
// still in it, and water in the lowest corner the colour it only is in a quarry. And in the east wall, since a
// block fell away, there is a face: closed eyes, a mouth, a beard, as tall as a door. While it is not settled what
// to do about it nobody works: the men sit and look at it, and Blaesus the overseer has shouted himself hoarse.
// =====================================================================================================
const QUARRY = { name: $t('lands.QUARRY.name.the_great_quarry') };
const QUARRY_LIFT = [[226, 176, 1], [256, 182, 1], [288, 176, 1], [318, 182, 1], [348, 176, 1], [240, 188, 1], [304, 188, 1], [200, 180, 1]];      // (where on the floor each man takes up a block)
function quarryFacts() {
  const { t, end, sites } = landStory(QUARRY.name, 'kiln');
  return { t, end, open: !t.done, idle: !t.done, round: end === 'round', broken: end === 'broken', out: end === 'out', used: landUsed(QUARRY.name),
    ...landFolk(sites) };
}
LAND_SCENES[QUARRY.name] = { key: 'land_quarry', facts: quarryFacts,
  // the floor of it
  walk: { top: 160, foot: 188, start: [80, 181],
    rest(f) { const sc = landOn(), now = sceneClock(); if (!sc) return null;
      if (sc.liftT !== undefined && (sc.liftEnd === undefined || now < sc.liftEnd)) return QUARRY_LIFT;
      return null; } },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_overseer'), box: [382, 128, 408, 170], at: [372, 178], mark: [395, 120], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [548, 128] : [560, 132], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'blaesus', name: $t('lands.spots.name.blaesus_the_overseer'), box: [382, 128, 408, 170], look: f.round ? $t('lands.spots.look.forty_feet_of_his_best_stone_he') : f.broken ? $t('lands.spots.look.he_has_his_stone_his_men_do_what') : f.out ? $t('lands.spots.look.he_has_his_men_at_the_west_end') : $t('lands.spots.look.he_has_no_voice_left_he_points') });
    out.push({ id: 'face', name: f.broken ? $t('lands.spots.name.what_was_the_face') : $t('lands.spots.name.the_face_in_the_rock'), box: [448, 96, 492, 160], at: [436, 178], look: f.broken ? $t('lands.spots.look.it_split_along_the_mouth_the') : f.round ? $t('lands.spots.look.they_have_cut_a_doors_width') : $t('lands.spots.look.closed_eyes_a_mouth_a_beard_as') });
    out.push({ id: 'crane', name: $t('lands.spots.name.the_crane'), box: [272, 30, 372, 64], look: f.idle ? $t('lands.spots.look.standing_with_a_block_hung_on_it') : $t('lands.spots.look.two_men_in_a_wheel_walking') });
    out.push({ id: 'water', name: $t('lands.spots.name.the_water'), box: [150, 150, 204, 166], at: [176, 176], look: $t('lands.spots.look.in_the_lowest_corner_the_colour') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_quarry = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = quarryFacts(), SE = E.season, night = sky.night;
  const W0 = '#f1ead6', W1 = '#e2d9c0', W2 = '#cfc5a8', W3 = '#b9ae90', W4 = '#9c9278', W5 = '#7f775f', W6 = '#6f6a5c', TURF = [['#a9a070', '#b0a468', '#a8965e', '#989070'][SE], '#c3ba8c', '#7c7550'], v = (q, k) => wildHash(q, 16, 3800 + k), wood = '#6b4f2c', woodL = '#8a6a3a', woodD = '#4a3620';
  const { scn, me, nearTo } = landHere(QUARRY.name);
  // what the place remembers while it is looked at: the face just split (breakT), stone just to be lifted (liftT)
  if (scn) { if (scn.openWas === true && f.broken) scn.breakT = T; if (scn.openWas === true && f.t.done && f.t.end !== 'broken' && scn.told && /carry loose stone/.test(scn.told.html)) { scn.liftT = T; scn.liftEnd = undefined; }
    if (scn.usedWas === false && f.used) { scn.liftT = T; scn.liftEnd = undefined; }
    if (scn.liftT !== undefined && scn.liftEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.liftT > 9) scn.liftEnd = T + 8; } }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const breakU = scn && scn.breakT !== undefined ? T - scn.breakT : 99, working = !f.idle && night < 0.5 && !(wx.rain > 0.5);
  // ---- the hill it was cut from, standing behind and to either side ----
  R(0, 122, 590, 68, TURF[0]);
  const HILL = TURF.map(c => landWhite(E, c));      // (the hill under the snow that lies: down to the row the ground's own snow is laid from)
  for (let i = 0; i < 110; i++) { const fr = (i + 1) / 110, hw = Math.round(270 * Math.pow(fr, 0.42) + (v(i, 3) - 0.5) * 6), cx = 300 + Math.round((v(i >> 2, 4) - 0.5) * 4), lw = Math.round(hw * 0.75), C = 26 + i < 122 ? HILL : TURF; R(cx - hw, 26 + i, hw + lw, 1, i < 4 ? C[1] : C[0]); R(cx + lw, 26 + i, hw - lw, 1, C[2]); if (i % 3 === 1) R(cx - hw + Math.floor(v(i, 5) * hw * 1.5), 26 + i, 6 + Math.floor(v(i, 6) * 12), 1, v(i, 7) > 0.5 ? C[1] : C[2]); }
  for (let q = 0; q < 12; q++) { const bx = 40 + Math.floor(v(q, 40) * 510), by = 60 + Math.floor(v(q, 41) * 60); if (bx > 100 && bx < 500) continue; R(bx, by, 8, 4, q % 2 ? '#d2cbb6' : '#b3ac98'); R(bx, by, 6, 1, '#e8e4d8'); }
  E.wet(122);
  landSnow(E, 122, 68);
  // ---- the benches, from the top one down: each a face of cut stone, and the shelf at its foot ----
  const tiers = [[112, 372, 52], [130, 336, 82], [148, 300, 112]];
  tiers.forEach(([fx, w, fy], k) => { const fh = 24;
    R(fx, fy, w, fh, k === 0 ? W1 : k === 1 ? W2 : W3); R(fx, fy, w, 2, k === 2 ? W1 : W0); R(fx, fy + fh - 2, w, 2, k === 2 ? W5 : W4); R(fx + w - 60, fy + 2, 60, fh - 4, k === 0 ? W2 : k === 1 ? W3 : W4);      // each lower than the last and further from the light, and the east end of each in the shade of the wall
    for (let c = 12 + Math.floor(v(k, 8) * 16); c < w - 6; c += 18 + Math.floor(v(c + k * 40, 9) * 22)) { R(fx + c, fy + 2, 2, fh - 4, k === 2 ? W5 : W4); if (v(c, 10 + k) > 0.5) R(fx + c + 2, fy + 6 + Math.floor(v(c, 11) * 8), 8, 1, W2); }      // the joints where each block came away
    for (let q = 0; q < 16; q++) R(fx + 6 + Math.floor(v(q + k * 19, 12) * (w - 20)), fy + 4 + Math.floor(v(q + k * 19, 13) * (fh - 8)), 8 + (q % 3) * 3, 1, q % 2 ? W0 : W3);                                  // tool marks, and the beds of the rock
    if (k === 0) for (let q = 0; q < 7; q++) R(fx + 20 + Math.floor(v(q, 14) * (w - 50)), fy + 2, 2, 10 + Math.floor(v(q, 15) * 8), '#b89a6a');                                                              // rust running down from the top
    R(fx + 8, fy + fh, w - 16, 6, k === 2 ? W1 : W2); R(fx + 8, fy + fh, w - 16, 2, W0); });                                                                                                                // the shelf
  // turf hanging over the lip of the topmost cut, and bushes holding on above it
  R(108, 46, 380, 6, TURF[0]); R(108, 46, 380, 2, TURF[1]); R(110, 52, 376, 2, '#6a6444'); for (let c = 0; c < 370; c += 9) if (v(c + 30, 16) > 0.45) R(112 + c, 52, 3 + Math.floor(v(c + 30, 17) * 4), 5, TURF[2]);
  for (const [bx, by] of [[150, 40], [232, 36], [404, 38], [462, 42]]) { if (E.season === 3) { for (const [tx, th] of [[-6, 5], [-3, 8], [0, 10], [3, 8], [6, 5]]) R(bx + tx, by + 5 - th, 1, th, '#5a4630'); R(bx - 6, by + 4, 13, 1, '#5a4630'); } else { landBlob(R, bx, by, 9, 6, ['#627a3e', '#647a3c', '#8c6e34'][E.season]); R(bx - 6, by - 6, 8, 2, ['#86a05a', '#88a058', '#b8923e'][E.season]); } R(bx, by + 5, 2, 3, '#4a3320'); }      // (in leaf, turned, and in winter only their twigs)
  // the walls coming forward at either end: the west one in the light, the east in shade
  E.stands(166, { deep: 6 });      // (each wall runs back to the face behind it: nobody stands in it)
  R(96, 76, 54, 90, W2); R(96, 76, 6, 90, W1); R(96, 76, 54, 2, W0); for (let q = 84; q < 164; q += 10) { R(98, q, 50, 1, W3); R(110 + (q % 20), q - 8, 1, 8, W3); }
  E.stands(166, { deep: 6 });      // (the east wall, with the face in it and what lies at the foot of that)
  const EX = 444, EW = 52; R(EX, 76, EW, 90, W4); R(EX + EW - 6, 76, 6, 90, W6); R(EX, 76, EW, 2, W3); for (let q = 84; q < 164; q += 10) { R(EX + 2, q, EW - 4, 1, W5); R(EX + 14 + (q % 20), q - 8, 1, 8, W5); }
  // ---- the face in the east wall ----
  { const fx = 452, fy = 100, lit2 = W2, dk = W6, bk = '#4f4a3e';
    R(fx - 2, fy - 2, 38, 62, W3); R(fx - 2, fy - 2, 38, 1, W2); R(fx - 2, fy - 2, 1, 62, W2);                                                                    // where the block fell away: a fresh, paler scar
    if (f.round) { R(fx - 6, fy - 4, 3, 66, bk); R(fx + 37, fy - 4, 3, 66, bk); R(fx - 6, fy - 6, 46, 3, bk); }                                                    // (cut clear, a door's width either side)
    const low = !(f.broken && breakU > 0.4);
    R(fx + 4, fy + 2, 26, 3, lit2); R(fx + 2, fy + 5, 30, 8, W3); R(fx + 4, fy + 4, 26, 1, W2);                                                                    // the brow
    R(fx + 5, fy + 13, 9, 2, dk); R(fx + 20, fy + 13, 9, 2, dk); R(fx + 5, fy + 15, 9, 1, lit2); R(fx + 20, fy + 15, 9, 1, lit2); R(fx + 4, fy + 11, 11, 1, bk); R(fx + 19, fy + 11, 11, 1, bk);      // the eyes, closed
    R(fx + 15, fy + 13, 4, 14, W3); R(fx + 15, fy + 13, 1, 14, lit2); R(fx + 18, fy + 14, 1, 13, dk); R(fx + 13, fy + 26, 8, 2, dk);                                 // the nose
    if (low) { R(fx + 9, fy + 32, 16, 2, bk); R(fx + 9, fy + 34, 16, 1, lit2);                                                                                      // the mouth
      for (let q = 0; q < 7; q++) { const bx = fx + 4 + q * 4, bl = 12 + Math.round(Math.sin((q / 6) * Math.PI) * 10); R(bx, fy + 38, 2, bl, dk); R(bx + 2, fy + 38, 1, bl - 2, lit2); } }      // and the beard
    else { R(fx - 2, fy + 31, 38, 3, '#2a241e'); R(fx + 6, fy + 34, 3, 6, '#2a241e'); R(fx + 22, fy + 34, 2, 9, '#2a241e'); R(fx - 2, fy + 34, 38, 26, W5); for (let q = 0; q < 6; q++) R(fx + 2 + q * 6, fy + 38 + (q % 3) * 6, 5, 1, W6);      // split along the mouth: and under it only broken rock
      for (const [rx, ry, rw, rh] of [[436, 158, 16, 9], [454, 160, 12, 7], [424, 162, 10, 5]]) { R(rx, ry, rw, rh, W3); R(rx, ry, rw, 1, W1); R(rx + rw - 2, ry + 1, 2, rh - 1, W5); } R(440, 160, 3, 4, dk); R(446, 161, 3, 3, dk); }          // (and the pieces of it on the floor, the beard on one)
    if (f.broken && breakU < 2.5) for (let q = 0; q < 8; q++) { const u = breakU / 2.5; ctx.globalAlpha = 0.6 * (1 - u); R(fx + q * 5 - u * 10 + Math.sin(q) * 6, fy + 30 + u * 30 - q * 2 * (1 - u), 5 + u * 6, 4, W0); } ctx.globalAlpha = 1;
    if (f.round) { for (let q = 0; q < 4; q++) { R(fx + 4 + q * 7, 163, 1, 3, '#5a8a46'); R(fx + 3 + q * 7, 161, 3, 2, ['#c23b2e', '#f2e6a0', '#e8a0c0', '#f4f0e0'][q]); } R(fx + 30, 160, 5, 5, '#b8703c'); } }      // (flowers, and a jar)
  E.stands();
  // ---- the floor: white dust, trodden and rutted ----
  E.bare(() => { R(150, 142, 294, 26, '#ddd5bd'); R(380, 142, 64, 22, '#cfc7ae'); for (let q = 0; q < 60; q++) R(154 + Math.floor(v(q, 19) * 284), 144 + Math.floor(v(q, 20) * 22), 4 + Math.floor(v(q, 21) * 8), 1, q % 3 === 0 ? W0 : q % 3 === 1 ? W2 : W3); });
  // a block half cut out of the lowest face, the wedges still in it, and the hole where the last one came from
  R(214, 118, 44, 22, W0); R(214, 118, 44, 2, '#ffffff'); R(214, 138, 44, 2, W3); R(210, 118, 4, 24, W5); R(258, 118, 4, 24, W5); for (let q = 0; q < 4; q++) { R(220 + q * 11, 112, 3, 8, '#5a5a5a'); R(220 + q * 11, 112, 3, 1, '#8a8a8a'); }
  R(300, 120, 40, 20, W5); R(300, 120, 40, 2, W6); R(304, 138, 32, 2, W4);
  // water standing in the lowest corner
  E.shut(152, 152, 204, 164);      // (the old workings go down under it)
  E.bare(() => { landBlob(R, 178, 158, 26, 6, '#4fa6a0'); R(158, 154, 34, 2, '#9fd8d0'); R(166, 160, 26, 2, '#3a8a86'); { const u = (T * 0.2) % 1; ctx.globalAlpha = 0.5 * (1 - u); R(170 - u * 6, 157, 14 + u * 12, 1, '#dff4f0'); ctx.globalAlpha = 1; } });
  // cut stone standing on the floor, squared and marked, and the sledge with its ruts
  for (const [bx, by, bw, bh] of [[250, 164, 22, 14], [276, 166, 18, 12], [336, 162, 26, 16]]) { E.stands(by, { deep: 6 }); R(bx - 1, by, bw + 4, 2, 'rgba(0,0,0,.18)'); R(bx, by - bh, bw, bh, W0); R(bx, by - bh, bw, 2, '#ffffff'); R(bx + bw - 3, by - bh + 2, 3, bh - 2, W3); R(bx + 4, by - bh + 5, 4, 1, '#a8261c'); R(bx + 5, by - bh + 4, 1, 4, '#a8261c'); }
  E.stands(166, { deep: 6 }); R(296, 164, 34, 3, woodL); R(296, 164, 34, 1, '#a8834a'); R(292, 166, 42, 1, woodD); R(300, 156, 24, 8, W1); R(300, 156, 24, 1, W0); E.stands();      // (a squared block, and the sledge, go as far back as they are wide)
  // the crane on the top shelf: its mast and jib, the block hung on it, and the wheel the men walk in
  { const up = working ? (Math.sin(T * 0.5) + 1) / 2 : 0.6, tipX = 300, tipY = 14, by = Math.round(26 + up * 22);
    R(322, 14, 3, 40, woodD); R(322, 14, 1, 40, wood); landLimb(R, 323, 44, tipX, tipY, 3, 2, wood, 0, 0); landLimb(R, 323, 18, tipX, tipY, 1, 1, '#c9b890', 0, 0); R(tipX, tipY, 1, by - tipY, '#c9b890');
    R(tipX - 9, by, 19, 12, '#f0ece0'); R(tipX - 9, by, 19, 2, '#ffffff'); R(tipX + 7, by + 2, 3, 10, '#c4bfae'); R(tipX - 10, by - 2, 21, 1, '#c9b890'); R(tipX - 10, by - 2, 1, 6, '#c9b890'); R(tipX + 10, by - 2, 1, 6, '#c9b890');
    const cx = 352, cy = 40, a0 = working ? T * 1.6 : 0.4; landBlob(R, cx, cy, 13, 13, woodD); landBlob(R, cx, cy, 10, 10, '#2a1c14'); for (let q = 0; q < 6; q++) { const a = a0 + q * Math.PI / 3; landLimb(R, cx, cy, Math.round(cx + Math.cos(a) * 12), Math.round(cy + Math.sin(a) * 12), 1, 1, woodL, 0, 0); } R(336, 52, 34, 2, woodD);
    if (working) { const st = (Math.sin(T * 6) > 0) ? 1 : 0; R(349, 42 + st, 5, 8, '#7a6a4a'); R(350, 38 + st, 4, 4, '#d9a57c'); R(350, 37 + st, 4, 1, '#2a1c14'); } }
  // ---- the front of the floor ----
  R(0, 166, 590, 24, '#ddd5bd'); landFringe(E, 166, '#cfc7ae', 5); for (let i = 0; i < 140; i++) R((i * 97 + 13) % 588, 169 + Math.round(wildHash(i, 8, 20) * 19), 3, 1, i % 3 ? '#cfc7ae' : W0);
  for (const ry of [175, 183]) R(0, ry, 330, 1, W3);
  landFoot(E, 166);
  E.wetOn(166);
  if (E.snow > 0.03) { landSnow(E, 166, 24); ctx.globalAlpha = 0.72 * E.snow; R(108, 44, 380, 3, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], qm = i => ({ staff: 1, tunic: ['#7a6a4a', '#8a5a3a', '#6a6a52', '#8a7a52'][i % 4], skin: TOWN_SKINS[i % 4], hair: i % 2 ? '#2a1c14' : '#6a4a2a' });
  if (f.idle) {
    // nobody working: sat on the cut stone, looking at the east wall
    [[258, 150, 164], [286, 154, 166], [348, 146, 162], [318, 166, 167]].forEach(([sx, sy, on], i) => people.push([sy + 1, () => E.at(on, () => landSitter(R, sx, sy, 1, Object.assign({ turn: false }, qm(i))))]));      // (on: the foot of the block he sits on, which is his place: he is not behind it; the last of them sits on the floor)
  } else if (working) {
    // a mason at the half-cut block, driving the wedges; another dressing a block on the floor; and, where they will work near it at all, one at the east end
    people.push([141, () => { const sw = (T * 0.8) % 1, hit = sw >= 0.5 && sw < 0.72; E.P(236, 141, 1, Object.assign({ item: 'hammer', swing: sw, hit: [18, -29] }, qm(0))); if (hit) { R(250, 108, 2, 1, '#ffffff'); R(257, 109, 2, 1, '#ffffff'); } }]);
    people.push([167, () => { const sw = (T * 0.65 + 0.3) % 1, hit = sw >= 0.5 && sw < 0.72; E.P(322, 167, 1, Object.assign({ item: 'hammer', swing: sw, hit: [16, -21], tap: true }, qm(1))); if (hit) { R(341, 144, 2, 1, '#ffffff'); R(335, 141, 2, 1, W0); } }]);
    if (f.round || f.broken) people.push([167.5, () => { E.P(430, 167, f.broken ? -1 : 1, Object.assign(f.broken ? {} : { item: 'hammer', swing: (T * 0.73 + 0.6) % 1, hit: [8, -19], tongs: 16, tap: true }, qm(2))); }]);      // (with a chisel to the wall)
  }
  // after dark, when there is work to be watched: a brazier on the floor, and one of them sat by it on the cut stone
  if (!f.idle && night > 0.5) { people.push([167, () => { R(368, 157, 12, 7, '#3a3f48'); R(366, 155, 16, 2, '#5a5f68'); R(370, 164, 2, 4, '#3a3f48'); R(376, 164, 2, 4, '#3a3f48'); R(369, 152, 10, 3, '#e2702a'); E.flame(374, 154, 6); E.fire(374, 149, 26); }]); people.push([147, () => E.at(162, () => landSitter(R, 349, 146, 1, Object.assign({ turn: false }, qm(3))))]); }
  // Blaesus: up and down before his idle men, an arm out at the wall; or, at work, with his tally
  people.push([170, () => { const near = nearTo(395, 178, 80), u = (T * 0.06) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, pace = f.idle && !near && !f.tale, bx = pace ? Math.round(376 + tri * 40) : 395, d = near ? (me.x > bx ? 1 : -1) : pace ? (u < 0.5 ? 1 : -1) : f.idle ? 1 : -1;
    E.P(bx, 170, d, { tunic: '#b8884a', skin: '#c9966c', hair: '#3a2a1c', moving: pace, walk: T * 8, hand: f.idle ? [12, -28 + Math.round(Math.sin(T * 6) * 2)] : [4, -20], on: (P, A) => { A(-4, -12, 9, 2, '#5a3a22'); if (!f.idle) { P(5, -24, 5, 7, '#e8dcc0'); A(5, -24, 5, 1, '#f8f0dc'); A(5, -18, 5, 1, '#c4b89c'); } } });
    }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[544, 176], [562, 184], [580, 176]])]);
    else people.push([178, () => { E.P(560, 178, -1, Object.assign(townsman(0), landTablet())); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [30, 181], lanista: [80, 181],
    pose: (x, y, d, look) => { const up = Math.sin(T * 2.4 + x) > 0 ? 5 : 0; E.P(x, y, d, Object.assign({ hand: [6, -17 - up], far: [10, -17 - up], on: (P, A, arm) => { P(4, -26 - up, 12, 9, W0); A(4, -26 - up, 12, 1, '#ffffff'); A(d > 0 ? 14 : 4, -25 - up, 2, 8, W3); arm(6, -17 - up); } }, look)); },      // (a block up off the floor, and held)
    at: [[60, 180], [44, 187], [28, 181], [12, 188], [70, 189], [4, 184], [52, 173], [36, 172]], rest: null }));
  E.byDepth(people);
  landShown(E, QUARRY.name, f);
} };

// =====================================================================================================
// THE WINE PRESS
// In the Home Fields, among the vines it serves: a vat of stone with the must in it, the frame of the press over it
// and the thread of the screw coming down, two men treading, the must running out at a spout into a jar; baskets of
// grapes waiting on one side, and barrels and a tall jar on the other. And bees: the pressing floor is covered in
// them, from the bee garden, drinking the juice and drowning in the vat, and a boy is paid to fish them out.
// Sergius the wine-maker wants forty denarii for it. What came of that is seen in his tunic.
// =====================================================================================================
const WINEPRESS = { name: $t('lands.WINEPRESS.name.the_wine_press') };
const PRESS_SEATS = [[410, 177, 1], [424, 186, 1], [396, 186, 1], [476, 177, -1], [462, 186, -1], [490, 186, -1], [384, 178, 1], [502, 178, -1]];      // (where by the barrels each man sits to his cup)
function pressFacts() {
  const { t, end, sites } = landStory(WINEPRESS.name, 'vintner');
  return { t, end, open: !t.done, supper: end === 'supper', quits: end === 'quits', used: landUsed(WINEPRESS.name),
    ...landFolk(sites) };
}
// Bees about a place: n of them, in a cloud w by h round (x, y). They are in the air, before whoever they are about.
function landBees(E, T, x, y, w, h, n) {
  const R = E.R;
  E.air(() => { for (let q = 0; q < n; q++) { const a = T * (2 + (q % 3)) + q * 1.7, bx = x + Math.cos(a) * w * (0.35 + (q % 5) * 0.14) + Math.sin(a * 0.37 + q) * w * 0.2, by = y + Math.sin(a * 1.3) * h * (0.4 + (q % 4) * 0.15); R(Math.round(bx), Math.round(by), 1, 1, q % 3 ? '#2a1c14' : '#e8c040'); } });
}
LAND_SCENES[WINEPRESS.name] = { key: 'land_press', facts: pressFacts,
  // the pressing floor, and the stained ground before it
  walk: { top: 156, foot: 188, start: [96, 181],
    rest: f => (f.used ? PRESS_SEATS : null) },
  spots(f) {
    const out = [], home = !(f.supper && typeof yardSky === 'function' && yardSky(sceneClock()).night > 0.3);
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_wine_maker'), box: [366, 128, 392, 168], at: [356, 176], mark: [379, 120], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [548, 128] : [560, 132], go: () => landMeet(f.errand) });
    if (!f.tale && home) out.push({ id: 'sergius', name: $t('lands.spots.name.sergius_the_wine_maker'), box: [366, 128, 392, 168], look: f.supper ? $t('lands.spots.look.a_clean_tunic_on_a_working_day') : f.quits ? $t('lands.spots.look.he_remembers_who_cost_him_forty') : $t('lands.spots.look.he_counts_the_bees_in_his_vat') });
    out.push({ id: 'press', name: $t('lands.spots.name.the_press'), box: [236, 76, 366, 126], look: $t('lands.spots.look.two_posts_a_beam_and_a_screw_of') });
    out.push({ id: 'vat', name: f.open ? $t('lands.spots.name.the_bees_in_the_vat') : $t('lands.spots.name.the_vat'), box: [246, 136, 356, 166], at: [300, 176], look: f.open ? $t('lands.spots.look.they_come_over_the_hill_in_a') : f.supper ? $t('lands.spots.look.the_bees_still_come_nobody') : $t('lands.spots.look.the_wine_here_tastes_of_honey') });
    out.push({ id: 'vines', name: $t('lands.spots.name.the_vines'), box: [60, 122, 220, 146], look: $t('lands.spots.look.in_rows_on_their_posts_as_far_as') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_press = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = pressFacts(), SE = E.season, night = sky.night;
  const grass = ['#7fa84a', '#8aa048', '#8f8a46', '#7d7e5a'][SE], stone = '#b8ab94', stoneL = '#d8cdb6', stoneD = '#8f8676', must = '#7a2a4a', mustL = '#9a3a5a', wood = '#6b4f2c', woodL = '#94703f', woodD = '#5a4326', leaf = SE === 3 ? '#7a6a4a' : SE === 2 ? '#8a8a3a' : '#557a36';
  const { scn, me, nearTo } = landHere(WINEPRESS.name);
  const work = night < 0.5 && SE !== 3, home = !(f.supper && night > 0.3), bees = night < 0.55 && SE !== 3 && !(wx.rain > 0.3);
  // ---- the vines it serves, behind: row on row ----
  R(0, 122, 590, 68, grass);
  const snowy = E.snow > 0.03, vines = () => { for (let r = 0; r < 4; r++) { const ry = 126 + r * 8, k = 1 + r * 0.25; R(0, ry + 5, 590, 1, 'rgba(60,50,20,.22)'); for (let x = -6 + r * 5; x < 590; x += Math.round(15 * k)) { if (r > 1 && x > 226 && x < 372) continue; R(x, ry - 4, 1, 9, wood); R(x - 4, ry - 6, 9, 5, leaf); R(x - 4, ry - 6, 9, 1, snowy ? '#eef3f9' : shade(leaf, 1.25)); if (SE === 1 || SE === 2) { R(x - 2, ry - 2, 2, 3, '#6a3a7a'); R(x + 2, ry - 3, 2, 3, '#5a2a6a'); } } } };
  if (!snowy) vines();      // (when snow lies they are painted after it, standing out of it, each with snow along its top: or the snow would lie over them as over the ground)
  landBlob(R, 300, 166, 130, 5, 'rgba(120,60,90,.2)');                                                                                                        // the ground stained with it
  landAir(E, 122, { to: 166 });
  E.wet(122);
  landSnow(E, 122, 68);
  if (snowy) vines();
  // ---- baskets of grapes waiting ----
  for (const [bx, full] of [[176, 1], [200, 1], [222, 0]]) { E.stands(165); R(bx, 152, 18, 13, '#a8834a'); R(bx, 152, 18, 2, '#c9a763'); for (let q = 0; q < 4; q++) R(bx + 2 + q * 4, 154, 1, 11, '#8a6a34'); R(bx, 158, 18, 1, '#8a6a34'); if (full && work) { landBlob(R, bx + 9, 150, 8, 3, '#5a2a4a'); for (let q = 0; q < 5; q++) R(bx + 3 + q * 3, 148 + (q % 2), 2, 2, '#7a3a6a'); } R(bx - 1, 165, 21, 1, 'rgba(0,0,0,.2)'); }
  // ---- the vat, and the press over it ----
  const VX = 250, VW = 100;
  E.stands(166, { deep: 10 });      // (the vat goes back as far as the ground does, between the posts of the press: it is all one thing)
  R(VX - 4, 165, VW + 12, 2, 'rgba(0,0,0,.22)');
  R(238, 76, 8, 90, wood); R(238, 76, 3, 90, '#8a6a3a'); R(356, 76, 8, 90, woodD); R(356, 76, 2, 90, wood);                                                       // the frame
  R(228, 72, 146, 9, woodL); R(228, 72, 146, 2, '#b08a52'); R(228, 80, 146, 1, woodD); for (const px of [240, 358]) { R(px, 74, 4, 4, woodD); }
  if (night > 0.4) { R(364, 98, 8, 1, woodD); R(370, 99, 1, 4, '#3a3f48'); R(367, 103, 6, 7, '#f5c04a'); R(367, 103, 6, 1, '#3a3f48'); R(367, 103 + 6, 6, 1, '#3a3f48'); E.fire(370, 106, 26); }      // (and, after dark, a lantern hung on it)
  // the men treading, behind the front of the vat
  if (work) landFaint(E, landBy(night, 0.5), () => { for (let q = 0; q < 2; q++) { const st = (Math.sin(T * 4 + q * Math.PI) > 0) ? 3 : 0, tx = VX + 30 + q * 38; E.P(tx, 158 - st, q ? -1 : 1, { tunic: q ? '#6a5a3a' : '#8a6a4a', skin: TOWN_SKINS[q + 1], hair: '#2a1c14', hand: [4, -30] }); } });
  R(VX, 138, VW, 28, stone); R(VX, 138, VW, 2, stoneL); R(VX + VW - 10, 140, 10, 26, 'rgba(0,0,0,.14)'); for (let q = 14; q < VW; q += 16) R(VX + q, 140, 1, 26, '#9a8f7a'); R(VX, 152, VW, 1, '#9a8f7a'); R(VX, 164, VW, 2, stoneD);      // the stones of the vat
  R(VX + 6, 138, VW - 12, 3, must); R(VX + 6, 138, VW - 12, 1, mustL); if (work) for (let q = 0; q < 4; q++) { const u = (T * 0.8 + q * 0.25) % 1; R(VX + 20 + q * 20 + Math.round(Math.sin(q) * 6), 136 - Math.round(u * 5), 2, 2, mustL); }      // the must in it
  // the thread of the screw, the head it bears on, and the bar it is turned by
  R(297, 81, 8, 48, woodL); R(297, 81, 2, 48, '#b08a52'); for (let q = 0; q < 11; q++) R(296, 84 + q * 4, 10, 1, woodD); R(280, 127, 42, 5, wood); R(280, 127, 42, 1, woodL); { const a = work ? Math.sin(T * 0.6) * 20 : 8; R(Math.round(301 - 26 + a * 0.2), 104, 52, 2, woodD); R(Math.round(301 - 27 + a * 0.2), 102, 3, 6, woodD); }
  // where it runs out: the spout, and the jar under it
  R(VX + VW, 156, 8, 2, stoneD); R(360, 160, 10, 6, '#b8703c'); R(361, 158, 8, 2, '#d08a54'); if (work) { const u = (T * 2) % 1; R(357, 158 + Math.round(u * 3), 1, 3, must); R(362, 159, 6, 1, mustL); } else R(362, 159, 6, 1, must);
  // ---- the barrels, and a tall jar ----
  for (const bx of [434, 462]) { E.stands(166, { deep: 6 }); R(bx - 1, 165, 24, 2, 'rgba(0,0,0,.2)'); R(bx, 140, 22, 26, '#7a5a34'); R(bx, 140, 4, 26, woodL); R(bx + 17, 140, 5, 26, '#5e4426'); for (const hy of [144, 152, 161]) R(bx, hy, 22, 2, '#3a2a1c'); R(bx + 1, 138, 20, 2, woodL); R(bx + 10, 154, 2, 2, '#2a1c14'); }
  E.stands(166); R(496, 146, 10, 20, '#b8703c'); R(496, 146, 2, 20, '#d08a54'); R(498, 138, 6, 8, '#b8703c'); R(497, 136, 8, 2, '#8a5028'); R(494, 142, 2, 8, '#8a5028'); R(506, 142, 2, 8, '#8a5028'); E.stands();
  // ---- the bees ----
  if (bees) landFaint(E, landBy(night, 0.55), () => { { landBees(E, T, 300, 130, 56, 12, f.open ? 34 : 14); landBees(E, T, 366, 152, 12, 8, f.open ? 8 : 3); if (f.open) for (let q = 0; q < 9; q++) R(VX + 10 + q * 10 + (q % 2) * 3, 139, 1, 1, '#e8c040'); } });
  // ---- the pressing floor ----
  R(0, 166, 590, 24, '#b8a47a'); landFringe(E, 166, '#9c8a62', 5); for (let i = 0; i < 130; i++) R((i * 97 + 13) % 588, 169 + Math.round(wildHash(i, 8, 20) * 19), 3, 1, i % 3 ? '#9c8a62' : '#cdb98e');
  for (let i = 0; i < 16; i++) R(230 + (i * 37) % 150, 168 + (i * 13) % 14, 4 + (i % 3) * 2, 1, i % 2 ? must : '#5a2a4a');                                             // (and what has been spilt on it)
  landFoot(E, 166);
  E.wetOn(166);
  if (E.snow > 0.03) { landSnow(E, 166, 24); ctx.globalAlpha = 0.72 * E.snow; R(228, 70, 146, 3, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // Sergius: counting bees, and swatting; or in a clean tunic, and pleased with himself
  if (home) people.push([168, () => { const go = f.supper ? landGo(E, night, 0.3, 379) : { k: 0, out: true }, hx = Math.round(379 + 247 * go.k), near = !go.k && nearTo(379, 176, 80), d = go.k ? (go.out ? 1 : -1) : near ? (me.x > 379 ? 1 : -1) : -1, clean = f.supper, swat = (f.open && !near && !go.k) && Math.sin(T * 3) > 0.5;
    E.P(hx, 168, d, { staff: 1, tunic: clean ? '#f4f0e4' : '#8a5a6a', skin: '#c9966c', hair: '#3a2a1c', moving: !!go.k, walk: T * 6, hand: swat ? [5, -40] : clean && SE !== 3 ? [3, -21] : undefined, on: (P, A) => { if (!clean) { P(-4, -18, 9, 11, '#6a3a5a'); A(-4, -18, 9, 1, '#8a4a6a'); A(-4, -17, 2, 10, '#552e48'); } if (swat) { P(4, -44, 5, 4, '#e8dcc0'); A(4, -44, 5, 1, '#f8f0dc'); } else if (clean && SE !== 3) { P(5, -25, 1, 5, '#5a8a46'); P(4, -27, 3, 3, '#e8a0c0'); A(5, -26, 1, 1, '#f6d4e4'); } } });                     // (his apron, the colour of everything here)
    }]);      // (and flowers, picked on the way)
  // the boy, at the vat with a sieve
  if (f.open && work) people.push([167, () => { const dip = (Math.sin(T * 2.5) > 0) ? 4 : 0, go = landGo(E, night, 0.49, 232), bx = Math.round(232 - 268 * go.k); E.P(bx, 167, go.k && go.out ? -1 : 1, { tunic: '#c9b890', skin: '#c9966c', hair: '#2a1c14', moving: !!go.k, walk: T * 6 }); if (!go.k) { R(238, 136 + dip, 12, 1, woodL); R(248, 134 + dip, 6, 4, '#c9a763'); if (!dip) R(250, 133, 1, 1, '#e8c040'); } }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[544, 176], [562, 184], [580, 176]])]);
    else people.push([178, () => { E.P(560, 178, -1, townsman(7)); }]);
  }
  if (f.used) people.push([176, () => { R(444, 170, 12, 6, '#b8703c'); R(444, 170, 12, 1, '#d08a54'); R(446, 168, 8, 2, must); }]);      // (a crock of it set down for the school: it stands on the pressing floor, where it was painted under it before and never seen)
  people.push(...landParty(E, { from: 0, mule: [36, 181], lanista: [96, 181],
    at: [[76, 180], [58, 187], [40, 181], [22, 188], [86, 189], [10, 184], [66, 173], [48, 172]], rest: f.used ? PRESS_SEATS : null, sit: true,
    holds: x => { const up = (Math.sin(T * 0.9 + x) > 0.6) ? 4 : 0; return { hand: [3, -13 - up], on: (P, A) => { P(4, -16 - up, 3, 4, '#b8703c'); A(4, -16 - up, 3, 1, must); } }; } }));
  E.byDepth(people);
  landShown(E, WINEPRESS.name, f);
} };

// =====================================================================================================
// THE BEE GARDEN
// In the Long Meadows: a meadow gone to flowers, a wattle fence against the wind, a long bench with five skeps of
// straw on it, each bound in its rings; lavender in a row before them; the keeper's hut, and a jar. Albia the
// beekeeper does not stop her work for anybody. The keeper is never stung: the men of the school are. If she and
// the wine-maker were got to supper, he is here in the evening, in a clean tunic, with a jar of wine.
// =====================================================================================================
const BEEGARDEN = { name: $t('lands.BEEGARDEN.name.the_bee_garden') };
const BEE_SEATS = [[176, 178, 1], [190, 186, 1], [162, 187, 1], [214, 178, 1], [228, 186, 1], [148, 179, 1], [204, 188, 1], [134, 187, 1]];      // (where by the hut each man sits to have his cuts seen to)
function beeFacts() {
  const { t, end, sites } = landStory(BEEGARDEN.name, 'vintner');
  return { t, end, open: !t.done, supper: end === 'supper', quits: end === 'quits', used: landUsed(BEEGARDEN.name),
    ...landFolk(sites) };
}
// The first time the school walks into the bee garden it is a fair evening, with the sun going down the sky over the
// hill (BEE_HOUR, on the sky's clock; dusk is at 0.66), whatever the hour and the weather were on the road. And the
// beekeeper, who stops her work for nobody, asks the lanista to sit and watch it go down with her (landSunset, below):
// if he does, the hour runs on to the sunset (BEE_SUNSET) while they sit, and the Guild hears of it.
const BEE_HOUR = 0.59, BEE_SUNSET = 0.68;
EVENTS.landSunset = { title: $t('lands.title.the_bee_garden_toward_evening'), auto: true, wild: true, can: () => !!G.field,
  text: () => $t('lands.text.albia_does_not_stop_her_work_for'),
  opts: [
    { label: () => $t('lands.opts.label.sit_and_watch_the_sun_go_down'), run: () => { favor('guild', 4); wildMap().beeEve = 'watched';
      const sc = landOn(); if (sc && sc.name === BEEGARDEN.name) { landHourSet(sc, BEE_SUNSET, 8); if (sc.party) { sc.party.goal = { x: 424, y: 178 }; sc.party.then = null; sc.party.stuck = 0; } }
      return $t('lands.opts.run.you_sit_on_the_end_of_the_bench'); } },
    { label: () => $t('lands.opts.label.the_road_will_not_wait'), run: () => { wildMap().beeEve = 'passed'; return $t('lands.opts.run.you_tell_her_the_road_will_not'); } },
  ] };
LAND_SCENES[BEEGARDEN.name] = { key: 'land_bees', facts: beeFacts,
  first(sc) { const M = wildMap(); if (M.beeEve) return; M.beeEve = 'seen'; sc.fair = true; landHourSet(sc, BEE_HOUR, 0); sc.ask = 'landSunset'; },
  // the mown path before the lavender
  walk: { top: 152, foot: 188, start: [96, 182],
    rest: f => (f.used ? BEE_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_beekeeper'), box: [442, 128, 468, 170], at: [430, 178], mark: [455, 118], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [548, 128] : [560, 132], go: () => landMeet(f.errand) });
    if (!f.tale && yardSky(sceneClock()).night < 0.6) out.push({ id: 'albia', name: $t('lands.spots.name.albia_the_beekeeper'), box: [442, 128, 468, 170], look: f.supper ? $t('lands.spots.look.she_lays_a_second_place_at_her') : f.quits ? $t('lands.spots.look.forty_owed_and_forty_owing_she') : $t('lands.spots.look.a_veil_bare_arms_and_a_pot_of') });
    out.push({ id: 'skeps', name: $t('lands.spots.name.the_skeps'), box: [252, 126, 420, 152], at: [336, 178], look: $t('lands.spots.look.five_of_straw_each_bound_in_its') });
    out.push({ id: 'lavender', name: $t('lands.spots.name.the_lavender'), box: [240, 160, 430, 170], at: [336, 180], look: $t('lands.spots.look.a_row_of_it_before_the_bench_and') });
    out.push({ id: 'hut', name: $t('lands.spots.name.the_keepers_hut'), box: [70, 104, 136, 160], look: f.supper ? $t('lands.spots.look.there_is_a_table_set_out_before') : $t('lands.spots.look.one_room_and_the_wax_press_and') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_bees = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = beeFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const grass = ['#8ab050', '#92a84a', '#96924a', '#80845c'][SE], grassD = shade(grass, 0.82), grassL = shade(grass, 1.15), straw = '#d9b060', strawL = '#e6c478', strawD = '#b89040', wood = '#7a5a34', woodL = '#a8834a', woodD = '#5e4426', FL = ['#b9a0e0', '#f2e6a0', '#e8a0c0', '#f4f4f0', '#9a7ad0'];
  const { scn, me, nearTo } = landHere(BEEGARDEN.name);
  const bloom = SE !== 3, bees = night < 0.55 && bloom && !(wx.rain > 0.3), evening = f.supper && night > 0.3 && night < 0.9;
  // ---- the meadow, gone to flowers ----
  R(0, 122, 590, 68, grass);
  for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * 0.015) * 3); landRise(E, x, 122 + h - 3, 5, grassL, grassL); }
  for (let i = 0; i < 60; i++) { const gx = (i * 197 + 5) % 586, gy = 130 + Math.round(wildHash(i, 9, 34) * 33), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, grassD); R(gx + 2 + sw, gy - 5, 1, 6, grassL); }
  if (bloom) for (let i = 0; i < 230; i++) { const fx = Math.round(wildHash(i, 1, 3901) * 586), fy = 126 + Math.round(wildHash(i, 2, 3902) * 40), sw = Math.round(Math.sin(T * 1.4 + i) * gust * 2); R(fx + sw, fy, 2, 2, FL[i % 5]); if (i % 3 === 0) R(fx + sw, fy + 2, 1, 2, '#5a8a46'); }
  landLea(E, 130, 168, { seed: 41, flowers: false });
  landAir(E, 122, { to: 168 });
  E.wet(122);
  landSnow(E, 122, 68);
  // apple trees beyond the fence: in blossom, in leaf, in fruit, and bare
  { const ap = SE === 2 ? ['#5a5a2a', '#7a7a36', '#9a9648'] : ['#35602f', '#4a8040', '#6aa058'], sw = Math.sin(T * 0.8) * (0.4 + gust * 2.5);
    for (const [ax, ay, ah] of [[452, 128, 40], [520, 127, 46], [572, 129, 38]]) { landTree(R, ax, ay, ah, ap, sun, sw, { trunk: 0.36, wide: 0.44, round: 0.62, bare: SE === 3, bark: '#5a4630' });
      if (SE === 0 || SE === 2) for (let i = 0; i < 16; i++) R(ax - Math.round(ah * 0.4) + Math.round(wildHash(i, ax, 3903) * ah * 0.8), ay - ah + 4 + Math.round(wildHash(i, ax, 3904) * ah * 0.46), SE === 0 ? 2 : 1, SE === 0 ? 1 : 2, SE === 0 ? (i % 3 ? '#f8eef0' : '#f0c0cc') : '#c8342a'); } }
  // a wattle fence against the wind
  for (let x = 150; x < 590; x += 8) R(x, 126, 2, 14, '#8a6a3a'); for (let r = 0; r < 4; r++) for (let x = 150; x < 590; x += 16) { R(x + (r % 2) * 8, 128 + r * 3, 9, 1, r % 2 ? '#94703f' : woodL); }
  // ---- the keeper's hut ----
  R(68, 160, 72, 2, 'rgba(0,0,0,.2)'); landCast(E, 72, 160, 62, 46); E.stands(160, { deep: 8 }); R(72, 122, 62, 38, '#cdbd94'); R(sun > 0 ? 72 : 129, 122, 5, 38, '#e0d2ac'); R(sun > 0 ? 126 : 72, 122, 8, 38, 'rgba(60,40,20,.14)');
  for (let q = 0; q < 16; q++) R(64 + q, 122 - q, 78 - q * 2, 1, q % 2 ? '#9a7a42' : '#b8964e'); R(64, 122, 78, 2, '#7a5a2a');
  R(94, 136, 14, 24, '#3a2416'); R(92, 134, 18, 2, wood); if (night > 0.45) { ctx.globalAlpha = 0.6; R(96, 138, 10, 22, '#f0c060'); ctx.globalAlpha = 1; E.glow(101, 149, 14); E.glow(120, 138, 9); } R(116, 134, 9, 8, night > 0.45 ? '#f0c060' : '#3a3228');
  for (let q = 0; q < 4; q++) { R(76 + q * 4, 150 - (q % 2) * 2, 4, 10 + (q % 2) * 2, '#b8703c'); R(76 + q * 4, 150 - (q % 2) * 2, 4, 1, '#d08a54'); } E.stands();                     // jars along the wall
  // her table, set out before it in the evenings
  if (evening) { E.stands(167, { deep: 6 }); R(150, 156, 34, 3, wood); R(150, 156, 34, 1, woodL); R(153, 159, 2, 8, woodD); R(179, 159, 2, 8, woodD); R(156, 152, 5, 4, '#b8703c'); R(164, 153, 3, 3, '#c9a05a'); R(170, 153, 3, 3, '#c9a05a'); R(176, 150, 4, 6, '#b8703c'); E.fire(167, 150, 10); R(166, 150, 2, 4, '#f0c060'); E.stands(); }
  // ---- the bench, and the five skeps on it ----
  const BX = 250, BW = 172;
  landCast(E, BX, 166, BW, 30, 0.8);
  E.stands(166, { deep: 14 });      // (the bench is as far back as the ground goes: there is no going behind the skeps, nor under them)
  R(BX - 2, 165, BW + 6, 2, 'rgba(0,0,0,.2)'); R(BX, 152, BW, 4, wood); R(BX, 152, BW, 1, woodL); for (const px of [6, 82, 160]) { R(BX + px, 156, 5, 10, woodD); R(BX + px, 156, 1, 10, wood); }
  for (let q = 0; q < 5; q++) { const hx = BX + 6 + q * 34, w = 26; for (let r = 0; r < 6; r++) { const rw = w - (r > 3 ? (r - 3) * 6 : 0), ry = 148 - r * 4; R(hx + (w - rw) / 2, ry, rw, 4, r % 2 ? straw : '#cfa652'); R(hx + (w - rw) / 2, ry, 2, 4, strawL); R(hx + (w - rw) / 2 + rw - 3, ry, 3, 4, strawD); R(hx + (w - rw) / 2, ry + 3, rw, 1, strawD); } R(hx + 10, 122, 6, 3, straw); R(hx + 12, 120, 2, 2, strawD); R(hx + 11, 146, 4, 4, '#2a1c14'); R(hx + 9, 150, 8, 1, strawL); }
  E.stands();
  if (bees) landFaint(E, landBy(night, 0.55), () => { { for (let q = 0; q < 5; q++) landBees(E, T + q * 3, BX + 19 + q * 34, 142, 14, 10, 6); landBees(E, T, 336, 112, 110, 14, 14); } });
  // lavender, in a row before them; and thyme
  E.stands(168);      // (the row of it is one bed, and not walked in)
  for (let q = 0; q < 22; q++) { const lx = 240 + q * 9, sw = Math.round(Math.sin(T * 1.5 + q) * (0.4 + gust * 2)); landBlob(R, lx + 4, 166, 5, 3, SE === 3 ? '#7a8a6a' : '#6f8a5a'); if (bloom) { R(lx + 1 + sw, 158, 1, 6, '#9a7ad0'); R(lx + 4 + sw, 156, 1, 8, '#b9a0e0'); R(lx + 7 + sw, 159, 1, 5, '#9a7ad0'); } }
  // a jar set down by the bench, and a butterfly or two
  E.stands(167); R(228, 158, 8, 9, '#b8703c'); R(228, 158, 8, 1, '#d08a54'); R(230, 156, 4, 2, '#8a5028'); E.stands();
  if (bees) landFaint(E, landBy(night, 0.55), () => { for (let q = 0; q < 3; q++) { const bx = 60 + q * 220 + Math.sin(T * 0.5 + q * 2) * 40, by = 136 + Math.sin(T * 0.9 + q) * 10, fl = Math.sin(T * 12 + q) > 0; R(bx, by, 1, 2, '#3a2a1c'); R(bx - (fl ? 2 : 1), by, fl ? 2 : 1, 2, q % 2 ? '#f4f4f0' : '#e8a040'); R(bx + 1, by, fl ? 2 : 1, 2, q % 2 ? '#f4f4f0' : '#e8a040'); } });
  // ---- the mown path ----
  R(0, 168, 590, 22, shade(grass, 0.92)); landFringe(E, 168, grassD, 4); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 171 + Math.round(wildHash(i, 8, 18) * 17), 3, 1, i % 3 ? grassD : grassL);
  if (bloom) for (let i = 0; i < 26; i++) { const fx = (i * 139 + 20) % 580; R(fx, 184 + (i % 3) * 2, 2, 2, FL[i % 5]); }
  landFoot(E, 168);
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; R(64, 108, 78, 3, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], al = { tunic: '#e8e2d2', hair: '#6a4a2a', skin: '#c9966c', hem: '#c9a05a' };
  // Albia: at the last of the skeps with her smoking pot; she turns her head, and not her hands
  if (night < 0.6 || f.tale || evening) people.push([170, () => landFaint(E, f.tale ? 1 : landBy(night, f.supper ? 0.9 : 0.6), () => { const near = nearTo(455, 178, 80), d = near && me.x > 455 ? 1 : -1, puff = Math.sin(T * 1.2) > 0;
    if (evening) { landLady(E, 190, 168, -1, al); return; }
    landLady(E, 455, 169, -1, Object.assign({ turn: d > 0, hand: [4, -19], on: (P, A) => { strawHat(P, A); A(-4, -36, 9, 8, 'rgba(244,244,240,.35)'); P(5, -23, 5, 6, '#3a3f48'); P(6, -25, 3, 2, '#5a5f68'); } }, al));                // her hat, the veil on it, and the smoking pot in her hand
    for (let q = 0; q < 3; q++) { const u = (T * 0.4 + q * 0.33) % 1; ctx.globalAlpha = 0.4 * (1 - u); R(446 - u * 14 - (puff ? 2 : 0), 142 - u * 12, 3, 3, '#d8d4cc'); } ctx.globalAlpha = 1; })]);
  // Sergius, come to supper: a clean tunic, and a jar of his own
  if (evening) people.push([168.5, () => landFaint(E, Math.min(landAfter(night, 0.3), landBy(night, 0.9)), () => { E.P(146, 168, 1, { tunic: '#f4f0e4', skin: '#c9966c', hair: '#3a2a1c' }); const up = (Math.sin(T * 0.8) > 0.5) ? 4 : 0; R(151, 148 - up, 3, 4, '#b8703c'); })]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { for (let q = 0; q < 3; q++) E.animal('wolf', 540 + q * 18, 177 + (q % 2) * 8, -1, { seed: q + 1, low: Math.sin(T * 0.7 + q * 2) > 0.5 ? 6 : 0 }); }]);      // wolves, that have been at the skeps (each stands on its own ground)
    else people.push([179, () => { E.P(560, 179, -1, townsman(3)); }]);
  }
  // the school: and, anywhere near the skeps, bees about their heads (nearer than they are, by a dot), and a hand going
  const stung = x => bees && x >= 236 && x <= 440;
  people.push(...landParty(E, { from: 0, mule: [36, 182], lanista: [96, 182],
    at: [[76, 181], [58, 187], [40, 181], [22, 188], [86, 189], [10, 184], [66, 174], [48, 173]], rest: f.used ? BEE_SEATS : null, sit: true,
    afoot: x => (stung(x) && Math.sin(T * 7 + x) > 0.3 ? { hand: [4, -39] } : null),
    holds: () => ({ hand: [3, -12], on: (P, A) => { P(4, -15, 3, 4, '#b8703c'); A(4, -15, 3, 1, '#e8c040'); } }) }));
  if (scn && scn.party && bees) for (const m of Object.values(scn.party.men)) if (!m.pose && stung(Math.round(m.x))) people.push([m.y + 1, () => landBees(E, T + Math.round(m.x), Math.round(m.x), Math.round(m.y) - 34, 7, 5, 4)]);
  E.byDepth(people);
  landShown(E, BEEGARDEN.name, f);
} };

// =====================================================================================================
// THE HUTS ON STILTS
// In Blackmere, over the water: three huts on their legs, reed on their roofs, a walk of planks between them with a
// rail and fish hung from it, a ladder down to the water, a trap of withies and a canoe. The marsh people do not
// like strangers, and are looked at from the bank. A woman comes over in her boat about her daughter, Uisca, who
// goes out into the marsh every evening to look after a man who never gets up. What is done about him is seen
// here: they pole out to meet the school; or the ladders are taken up and nobody shows; or the children play over
// the water as if it could not hurt them.
// =====================================================================================================
const STILTS = { name: $t('lands.STILTS.name.the_huts_on_stilts') };
const STILTS_SEATS = [[330, 178, -1], [346, 186, -1], [314, 187, -1], [362, 178, -1], [378, 186, -1], [298, 180, -1], [394, 179, -1], [410, 187, -1]];      // (where on the bank each man sits to his eel)
function stiltsFacts() {
  const { t, end, sites } = landStory(STILTS.name, 'bog');
  return { t, end, open: !t.done, buried: end === 'buried', torc: end === 'torc', kept: end === 'kept', used: landUsed(STILTS.name),
    ...landFolk(sites) };
}
LAND_SCENES[STILTS.name] = { key: 'land_stilts', facts: stiltsFacts,
  // the bank: mud, and reeds laid on it
  walk: { top: 170, foot: 188, start: [100, 182],
    rest: f => (f.used ? STILTS_SEATS : null) },
  spots(f) {
    const out = [], boat = f.tale || f.buried || (f.used && !f.torc);
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_woman_in_the_boat'), box: [246, 126, 272, 166], at: [300, 178], mark: [259, 116], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [548, 128] : [560, 132], go: () => landMeet(f.errand) });
    if (!f.tale && boat) out.push({ id: 'woman', name: $t('lands.spots.name.the_woman_in_the_boat'), box: [246, 126, 272, 166], at: [300, 178], look: f.buried ? $t('lands.spots.look.uiscas_mother_she_has_an_eel_for') : $t('lands.spots.look.she_holds_the_boat_a_poles') });
    out.push({ id: 'huts', name: $t('lands.spots.name.the_huts'), box: [196, 70, 440, 120], look: f.torc ? $t('lands.spots.look.the_ladders_are_up_and_the_doors') : f.kept ? $t('lands.spots.look.the_children_here_are_not_afraid') : $t('lands.spots.look.reed_withy_and_black_oak_piles') });
    out.push({ id: 'child', name: f.kept ? $t('lands.spots.name.the_children') : $t('lands.spots.name.the_child_on_the_walk'), box: [262, 108, 290, 132], at: [276, 178], look: f.torc ? $t('lands.spots.look.uisca_was_told_that_he_woke_up') : f.buried ? $t('lands.spots.look.uisca_she_asks_again_whether_he') : f.kept ? $t('lands.spots.look.fishing_off_the_walk_with_their') : $t('lands.spots.look.seven_years_old_perhaps_with_her') });
    out.push({ id: 'trap', name: $t('lands.spots.name.the_eel_trap'), box: [452, 140, 480, 166], look: $t('lands.spots.look.a_long_basket_of_withies_with_a') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_stilts = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = stiltsFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const frozen = SE === 3, water = frozen ? '#7e949c' : '#2e4842', waterL = frozen ? '#8ea4ac' : '#3d5a52', waterH = frozen ? '#c8d8de' : '#587a78', leg = '#4a4038', legD = '#3a322a', plat = '#6b5a44', platL = '#8a7a5a', wall = '#8a7a5a', wallL = '#a39270', roof = '#6a5a3a', roofL = '#8a7a52', roofD = '#544628', mud = '#5a6444', mudD = '#48523a', mudL = '#6c7650', reed = SE >= 2 ? '#8a7a4a' : '#6a7a3a', reedL = SE >= 2 ? '#a8965a' : '#8a9a4a';
  const { scn, me, nearTo } = landHere(STILTS.name);
  // what the place remembers while it is looked at: eel just traded for (eelT)
  if (scn && scn.usedWas === false && f.used) scn.eelT = T;
  if (scn) scn.usedWas = !!f.used;
  const eelU = scn && scn.eelT !== undefined ? T - scn.eelT : 99, lit = night > 0.45, shut = f.torc, boat = !!f.tale || f.buried || (f.used && !shut), day = night < 0.6;
  // ---- the marsh ----
  landCarr(E, 4001);
  R(0, 122, 590, 46, water); for (let y = 124; y < 168; y += 5) R(0, y, 590, 1, waterL); landMere(E, 122, 168, frozen); if (!frozen) E.water(0, 123, 590, 45, { k: 0.6, far: true });
  for (let i = 0; i < 40; i++) { const u = frozen ? 0.5 : (T * 0.03 + i * 0.17) % 1, x = (i * 97 + 13) % 580, y = 126 + Math.round(wildHash(i, 8, 40) * 39); ctx.globalAlpha = 0.5 * Math.sin(u * Math.PI); R(x, y, 6 + (i % 3) * 4, 1, waterH); } ctx.globalAlpha = 1; if (!frozen) landRainRings(E, 26, 5310, 4, 126, 582, 40);
  for (let y = 0; y < 2; y++) { ctx.globalAlpha = 0.14; R(0, 118 + y * 5, 590, 5, '#c8d4cc'); } ctx.globalAlpha = 1;
  landMist(E, 130, 28);
  // ---- the three huts, as they stand on the map: legs, a floor, walls of reed, and the roof ----
  const HUTS = [[196, 134], [290, 122], [378, 138]], HW = 64;
  // (the huts again in the water under them)
  for (const [hx, py] of HUTS) for (let q = 0; q < 12; q++) { const wv = frozen ? 0 : Math.round(Math.sin(T * 1.2 + q * 0.8 + hx) * 1.5); R(hx + 4 + wv, 152 + q, HW - 8, 1, `rgba(138,122,90,${(0.2 * (1 - q / 12)).toFixed(3)})`); }
  // the walks between them: planks, a rail, and fish hung from it
  const walk = (x0, y0, x1, y1) => { const n = Math.round((x1 - x0) / 4); for (let q = 0; q <= n; q++) { const x = x0 + q * 4, y = Math.round(y0 + (y1 - y0) * q / n); R(x, y, 4, 3, q % 2 ? plat : platL); R(x, y + 3, 4, 1, legD); if (q % 4 === 0) R(x, y - 14, 1, 14, leg); R(x, y - 14, 4, 1, platL); if (q % 5 === 2 && !shut) { R(x + 1, y - 13, 2, 7, q % 2 ? '#c1c7cc' : '#e8e2d2'); R(x + 1, y - 7, 2, 1, '#8a9aa4'); } } R(Math.round((x0 + x1) / 2), Math.max(y0, y1) + 3, 2, 164 - Math.max(y0, y1), leg); };
  walk(196 + HW, 134, 290, 122); walk(290 + HW, 122, 378, 138);
  for (const [hx, py] of HUTS) {
    for (const lx of [6, 30, 54]) { R(hx + lx, py, 4, 166 - py, leg); R(hx + lx, py, 1, 166 - py, '#5a5048'); R(hx + lx - 1, 163, 6, 1, waterH); } landLimb(R, hx + 8, py + 4, hx + 30, 160, 1, 1, legD, 0, 0); landLimb(R, hx + 56, py + 4, hx + 34, 160, 1, 1, legD, 0, 0);
    R(hx - 6, py - 4, HW + 12, 6, plat); R(hx - 6, py - 4, HW + 12, 1, platL); R(hx - 6, py + 1, HW + 12, 1, legD); for (let q = 0; q < HW + 12; q += 8) R(hx - 6 + q, py - 3, 1, 4, legD);      // the floor
    R(hx, py - 38, HW, 34, wall); R(hx, py - 38, 4, 34, wallL); R(hx + HW - 14, py - 38, 14, 34, 'rgba(40,30,10,.16)'); for (let q = 6; q < HW; q += 5) R(hx + q, py - 38, 1, 34, 'rgba(60,50,30,.22)'); for (const by of [py - 28, py - 16]) R(hx, by, HW, 1, roofD);      // walls of reed, bound
    for (let q = 0; q < 18; q++) R(hx - 8 + q, py - 40 - q, HW + 16 - q * 2, 1, q % 2 ? roof : '#766646'); R(hx - 8, py - 40, HW + 16, 2, roofD); R(hx - 2, py - 57, HW - 28, 1, roofL); for (let q = 0; q < HW + 14; q += 6) R(hx - 7 + q, py - 41 + (q % 12 ? 0 : 1), 2, 4, roofD);      // the roof
    R(hx + 22, py - 26, 16, 22, shut ? '#544628' : '#2a241e'); R(hx + 20, py - 28, 20, 2, legD); if (shut) for (let q = 0; q < 4; q++) R(hx + 22, py - 24 + q * 5, 16, 1, '#3a322a'); else if (lit) { E.glow(hx + 30, py - 14, 16); ctx.globalAlpha = 0.7; R(hx + 24, py - 24, 12, 20, '#f5c04a'); ctx.globalAlpha = 1; R(hx + 24, 166 + 4, 12, 1, 'rgba(245,192,74,.35)'); }      // its door: open, or shut and barred
  }
  if (lit && !shut) E.fire(322, 104, 26);
  if (!shut) for (let q = 0; q < 4; q++) { const u = (T * 0.13 + q * 0.25) % 1; ctx.globalAlpha = 0.3 * (1 - u); R(318 + Math.sin(u * 5 + q) * 4 + u * gust * 30, 62 - u * 34, 3 + u * 5, 3, '#d8d4cc'); } ctx.globalAlpha = 1;
  // a ladder down to the water: or, taken up, laid along the walk
  if (shut) { R(262, 118, 26, 2, platL); R(262, 121, 26, 1, plat); for (let q = 0; q < 6; q++) R(264 + q * 4, 118, 1, 4, leg); }
  else { R(264, 132, 2, 34, leg); R(274, 132, 2, 34, leg); for (let q = 0; q < 7; q++) R(264, 136 + q * 4, 12, 1, q % 2 ? plat : platL); }
  // a trap of withies, hung to dry; reeds; lily leaves
  R(456, 142, 2, 24, leg); R(446, 142, 26, 2, leg); for (let q = 0; q < 6; q++) R(460 + q * 2, 144, 1, 14 - Math.abs(q - 2) * 2, '#a89a70'); R(458, 148, 14, 1, roofD); R(458, 153, 12, 1, roofD); R(462, 158, 6, 2, '#8a7a52');
  for (let i = 0; i < 60; i++) { const u = wildHash(i, 4, 4002), x = Math.round(u * 588), y = i % 3 ? 168 + (i % 3) : 136 + (i * 7) % 26, lean = Math.round(Math.sin(T * 1.2 + i) * (0.6 + gust * 2)); if (i % 3 !== 0 || x > 452 || x < 186) { R(x, y - 7, 1, 8, reed); R(x + 2 + lean, y - 10, 1, 11, reedL); if (i % 4 === 0) R(x + 2 + lean, y - 12, 1, 3, '#5a4326'); } }
  if (!frozen) [[150, 156], [500, 150], [530, 160], [120, 144]].forEach(([px, py]) => { landBlob(R, px, py, 6, 2, '#4a7a4a'); R(px - 1, py - 1, 3, 1, '#6a9a5a'); });
  // the canoe: moored under the ladder; or brought over to the bank
  const canoe = (x, y) => { R(x - 2, y + 4, 62, 1, 'rgba(20,30,26,.5)'); R(x, y, 58, 5, '#5a4a34'); R(x, y, 58, 1, '#7a6a52'); R(x - 4, y - 1, 6, 4, '#5a4a34'); R(x + 56, y - 1, 6, 4, '#5a4a34'); R(x + 4, y + 1, 50, 2, '#3a2e20'); };
  if (!boat) { if (!shut) { canoe(206, 158); R(240, 132, 1, 28, wallL); } else { canoe(300, 110); } }      // (or, the ladders up, hauled up onto the walk with them)
  // ---- the bank ----
  R(0, 166, 590, 24, mud); landFringe(E, 166, mudD, 4, true); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 170 + Math.round(wildHash(i, 8, 19) * 18), 3 + (i % 3) * 2, 1, i % 3 ? mudD : mudL);
  for (let q = 0; q < 12; q++) { const px = 60 + q * 40; R(px, 176 + (q % 2) * 3, 30, 2, '#8a7a4a'); R(px, 176 + (q % 2) * 3, 30, 1, '#a8965a'); }                                              // reeds laid over the soft ground
  landFoot(E, 166);
  E.wetOn(166);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; for (const [hx, py] of HUTS) R(hx - 2, py - 58, HW - 28, 3, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], mp = i => ({ tunic: ['#6a7a5a', '#5a6a6a', '#7a6a4a'][i % 3], skin: '#b8865c', hair: '#3a2a1c' });
  // one of them going along the walk; and the women at their doors, when the children are out over the water
  if (!shut && day) people.push([100, () => landFaint(E, landBy(night, 0.6), () => { const u = (T * 0.02) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, px = Math.round(300 + tri * 44), py = 118; E.P(px, py, u < 0.5 ? 1 : -1, Object.assign({ moving: true, walk: T * 5 }, mp(0))); })]);
  if (f.kept && day) people.push([101, () => landFaint(E, landBy(night, 0.6), () => { landLady(E, 228, 130, 1, { tunic: '#6a6a5a', hair: '#3a2a1c', skin: '#b8865c' }); landLady(E, 410, 134, -1, { tunic: '#5a6a6a', hair: '#2a1c14', skin: '#b8865c' }); })]);
  // Uisca, on the walk, her legs over the edge; and, where nobody is afraid any more, two more with a line in the water
  const kid = (x, y, c, swing) => { const s = swing ? Math.round(Math.sin(T * 3 + x) * 1) : 0; R(x - 2, y - 8, 5, 8, c); R(x - 2, y - 13, 4, 5, '#c9966c'); R(x - 2, y - 14, 4, 2, '#8a3a1e'); R(x - 2 + s, y, 2, 5, '#c9966c'); R(x + 1 - s, y, 2, 5, '#c9966c'); };
  if (!shut && day) people.push([102, () => landFaint(E, landBy(night, 0.6), () => { kid(274, 126, '#8a9a6a', true); if (f.kept) { kid(354, 126, '#9a7a5a', true); R(358, 118, 1, 10, wallL); R(358, 128, 1, 34, 'rgba(200,196,180,.5)'); kid(366, 130, '#7a8a9a', false); { const u = (T * 0.5) % 1; ctx.globalAlpha = 0.5 * (1 - u); R(354 - u * 5, 162, 9 + u * 10, 1, '#c8d4cc'); ctx.globalAlpha = 1; } } })]);
  else if (shut && day) people.push([102, () => landFaint(E, landBy(night, 0.6), () => { R(306, 100, 4, 4, '#c9966c'); R(306, 99, 4, 2, '#8a3a1e'); R(307, 101, 1, 1, '#1c1310'); })]);      // (a small face at a crack in the door)
  // the woman in her boat, a pole's length off the bank; and, when eel has been traded for, a string of it held out
  if (boat) people.push([168, () => { const bob = Math.round(Math.sin(T * 1.1) * 1), near = nearTo(259, 176, 90), d = near && me.x < 259 ? -1 : 1;
    canoe(228, 160 + bob); landLady(E, 259, 162 + bob, d, { tunic: '#6a6a5a', hair: '#3a2a1c', skin: '#b8865c', shawl: '#4a5a4a' }); R(244, 120 + bob, 1, 46, wallL);
    if (f.used && eelU > 1) for (let q = 0; q < 3; q++) { R(266 + q * 3, 140 + bob, 2, 12 + (q % 2) * 2, '#5a5a4a'); R(266 + q * 3, 140 + bob, 1, 12, '#8a8a6a'); } }]);
  // the old man on the bottom step with his broom, one eye white; or, once he has gone to the school, a boy of the temple
  { const w = whiteSweeper(f, T, me), old = !f.home;
    people.push([w.y, () => E.P(w.x, w.y, w.d, { item: 'broom', staff: 1, sweep: w.sweep, moving: w.moving, walk: T * 3, tunic: '#8d897c', skin: old ? '#b98a64' : '#d0a07a', hair: old ? '#dedad0' : '#3a2a1c', face: old && !w.moving ? 'down' : undefined,
      on: old ? (P, A) => A(1, w.moving ? -33 : -32, 1, 1, '#e6e4da') : null })]); }      // (his white eye, where his eye is as his head is bowed or up)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[544, 177], [562, 185], [580, 177]])]);
    else people.push([179, () => { E.P(560, 179, -1, townsman(5)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [40, 182], lanista: [100, 182],
    at: [[80, 181], [62, 187], [44, 181], [26, 188], [90, 189], [12, 184], [70, 174], [52, 173]], rest: f.used ? STILTS_SEATS : null, sit: true,
    holds: () => (eelU > 2 ? { hand: [3, -12], on: (P, A) => { P(4, -20, 2, 9, '#5a5a4a'); A(4, -20, 1, 9, '#8a8a6a'); } } : null) }));
  E.byDepth(people);
  landShown(E, STILTS.name, f);
} };

// =====================================================================================================
// THE BOG OAK
// In Blackmere: a dead oak, black, standing in black water with the green on it, its roots going out into the wet;
// grey moss hanging from every bough, rags tied on it, and a skull set in the roots. Under the roots a man lies on
// his side in the peat, where he was put long before the town was built. A child has laid a blanket over him, and
// set a bowl of milk by his head. What is done with him is seen: a mound on the dry rise, with a wooden horse on
// it; or the peat dug open and left; or his face left clear, and the milk fresh every evening.
// =====================================================================================================
const BOGOAK = { name: $t('lands.BOGOAK.name.the_bog_oak') };
const BOG_DIG = [[462, 176, 1], [484, 180, 1], [508, 176, -1], [530, 180, -1], [474, 188, 1], [520, 188, -1], [446, 182, 1], [546, 184, -1]];      // (where each man digs, on the dry rise)
const BOG_CUT = [[92, 176, 1], [124, 182, 1], [156, 176, 1], [188, 182, 1], [108, 188, 1], [172, 188, 1], [220, 178, 1], [60, 182, 1]];              // (where each cuts his peat)
const BOG_ROOTS = [[314, 176, 1], [402, 176, -1], [330, 185, 1], [388, 185, -1], [300, 184, 1], [416, 184, -1], [350, 189, 1], [370, 189, -1]];      // (and where each sets to, about the man under the roots)
const BOG_STAND = [[452, 180, 1], [468, 186, 1], [436, 187, 1], [526, 180, -1], [542, 186, -1], [510, 188, -1], [420, 180, 1], [558, 180, -1]];     // (and where each stands, at the grave)
function bogFacts() {
  const { t, end, sites } = landStory(BOGOAK.name, 'bog');
  return { t, end, open: !t.done, buried: end === 'buried', torc: end === 'torc', kept: end === 'kept', here: !t.done || end === 'kept', used: landUsed(BOGOAK.name),
    ...landFolk(sites) };
}
LAND_SCENES[BOGOAK.name] = { key: 'land_bogoak', facts: bogFacts,
  // the firm ground this side of it
  walk: { top: 170, foot: 188, start: [100, 182],
    rest(f) { const sc = landOn(), now = sceneClock(); if (!sc) return null;
      if (sc.digT !== undefined && now - sc.digT < 12) return BOG_DIG;
      if (sc.endT !== undefined && now - sc.endT < 7.5) return BOG_ROOTS;
      if (sc.cutT !== undefined && (sc.cutEnd === undefined || now < sc.cutEnd)) return f.buried ? BOG_STAND : BOG_CUT;
      return null; } },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.look_at_what_lies_under_the'), box: [322, 148, 392, 168], at: [356, 176], mark: [356, 138], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [270, 140, 320, 168] : [556, 138, 580, 182], at: f.errand.kind === 'errand_fight' ? [250, 178] : [544, 182], mark: f.errand.kind === 'errand_fight' ? [296, 132] : [568, 132], go: () => landMeet(f.errand) });
    if (!f.tale && f.here) out.push({ id: 'man', name: f.kept ? $t('lands.spots.name.the_man_in_the_peat') : $t('lands.spots.name.a_blanket_under_the_roots'), box: [322, 148, 392, 168], at: [356, 176], look: f.kept ? $t('lands.spots.look.only_his_face_is_left_clear_as') : $t('lands.spots.look.a_childs_blanket_laid_over') });
    if (f.torc) out.push({ id: 'pit', name: $t('lands.spots.name.the_open_peat'), box: [322, 150, 392, 168], at: [356, 176], look: $t('lands.spots.look.it_lies_open_where_you_dug_and') });
    if (f.buried) out.push({ id: 'grave', name: $t('lands.spots.name.the_grave'), box: [468, 150, 520, 168], at: [494, 178], look: $t('lands.spots.look.a_mound_on_the_dry_rise_and_a') });
    out.push({ id: 'oak', name: $t('lands.spots.name.the_oak'), box: [262, 24, 352, 110], look: $t('lands.spots.look.dead_longer_than_anybody_can_say') });
    out.push({ id: 'skull', name: $t('lands.spots.name.the_skull_in_the_roots'), box: [276, 150, 298, 166], at: [280, 178], look: $t('lands.spots.look.set_there_not_fallen_there_it') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_bogoak = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = bogFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const water = '#2e4842', waterL = '#3d5a52', oak = '#3a322a', oakL = '#57493c', oakD = '#241e18', mossC = '#7a8a6a', mossD = '#5f6f52', mud = '#5a6444', mudD = '#48523a', mudL = '#6c7650', peat = '#3a2e22', peatL = '#4a3e2c', green = ['#5a7a3a', '#4a6a34', '#7a8a4a'], sedge = ['#7a8a4a', '#8a8a48', '#9a8a4a', '#7a7658'][SE], sedgeL = shade(sedge, 1.2), reed = ['#6f8a4a', '#7a8a4a', '#a8964e', '#8a8262'][SE];
  const { scn, me, nearTo } = landHere(BOGOAK.name);
  // what the place remembers while it is looked at: a grave just to be dug for him (digT), the ring just to be cut from him or the peat just to be put back over him (endT), peat just cut or the grave just stood at (cutT)
  if (scn) { if (scn.openWas === true && f.buried) scn.digT = T; if (scn.openWas === true && (f.torc || f.kept)) scn.endT = T; if (scn.usedWas === false && f.used) { scn.cutT = T; scn.cutEnd = undefined; }
    if (scn.cutT !== undefined && scn.cutEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.cutT > 9) scn.cutEnd = T + 7; } }
  if (scn) { scn.openWas = !!f.open; scn.usedWas = !!f.used; }
  const digU = scn && scn.digT !== undefined ? T - scn.digT : 99, digging = digU < 12, cutting = !!scn && scn.cutT !== undefined && (scn.cutEnd === undefined || T < scn.cutEnd), cutDone = f.used && !f.buried && !cutting;
  const endU = scn && scn.endT !== undefined ? T - scn.endT : 99, ending = endU < 7.5, asWas = endU <= 4.6;      // (the men set to it with their spades, and it is as it was until they have)
  const lies = f.here || (f.buried && digU < 6) || (f.torc && asWas), grave = f.buried && !(digging && digU < 9), dusk = night > 0.25, lit = night > 0.45;
  // ---- the marsh ----
  landCarr(E, 4101);
  for (const [tx, th] of [[58, 22], [176, 16], [420, 20], [548, 26], [486, 14]]) { const c = SE === 3 ? '#7a8480' : '#66786a'; R(tx, 124 - th, 2, th, c); landLimb(R, tx, 124 - Math.round(th * 0.7), tx - 6, 124 - th - 2, 1, 1, c, c, c); landLimb(R, tx + 1, 124 - Math.round(th * 0.55), tx + 7, 124 - th + 2, 1, 1, c, c, c); landLimb(R, tx, 124 - Math.round(th * 0.85), tx + 3, 124 - th - 5, 1, 1, c, c, c); }      // dead trees standing far out in it, grey with the distance
  E.bare(() => { R(0, 122, 590, 46, mud); for (let i = 0; i < 90; i++) R((i * 89 + 7) % 588, 124 + Math.round(wildHash(i, 7, 42) * 41), 3 + (i % 3), 1, i % 2 ? mudD : mudL);
    for (let i = 0; i < 44; i++) { const tx = (i * 137 + 20) % 584, ty = 127 + (i * 31) % 38, tw = 4 + (i % 3) * 2; R(tx, ty, tw, 2, mudD); R(tx, ty - 1, tw - 1, 1, sedge); R(tx + 1, ty - 2, 1, 1, sedgeL); R(tx + tw - 2, ty - 3, 1, 2, sedge); } });      // tussocks of sedge
  landSnow(E, 122, 46);
  for (const [px, py, pw, ph] of [[300, 158, 170, 9], [110, 140, 60, 5], [500, 136, 50, 4], [190, 150, 40, 3]]) { landBlob(R, px, py + 1, pw + 3, ph + 1, mudD); landBlob(R, px, py, pw, ph, water); R(px - pw + 10, py - 1, pw, 1, waterL); R(px - Math.round(pw * 0.4), py + 1, Math.round(pw * 0.5), 1, 'rgba(160,190,180,.25)'); E.water(px - pw, py - ph, pw * 2, ph * 2 + 1, { round: true, k: 0.3 }); }      // black water standing round its foot, and still enough to see the oak in
  for (let i = 0; i < 46; i++) { const gx = 140 + Math.round(wildHash(i, 1, 4102) * 320), gy = 151 + Math.round(wildHash(i, 2, 4103) * 14); R(gx, gy, 3 + (i % 3) * 2, 1, green[i % 3]); }                 // and the green on it
  for (let y = 0; y < 2; y++) { ctx.globalAlpha = 0.14; R(0, 118 + y * 5, 590, 5, '#c8d4cc'); } ctx.globalAlpha = 1;
  for (let i = 0; i < 38; i++) { const rx = (i * 173 + 44) % 586, ry = 130 + (i * 29) % 26, rh = 6 + (i % 4) * 2, sw = Math.round(Math.sin(T * 1.3 + i) * (0.4 + gust * 2.5)); if (rx > 250 && rx < 370) continue; R(rx, ry - rh, 1, rh, reed); R(rx + sw, ry - rh - 2, 1, 3, '#5a4630'); if (i % 2) { R(rx + 2, ry - rh + 2, 1, rh - 2, shade(reed, 0.85)); R(rx + 2 + sw, ry - rh, 1, 2, '#5a4630'); } }      // reeds standing in the wet, and their heads
  // the dry rise, to the east of it
  landBlob(R, 494, 166, 82, 10, mudL); R(430, 158, 120, 1, shade(mudL, 1.12)); for (let i = 0; i < 16; i++) { const gx = 424 + (i * 37) % 140, sw = Math.round(Math.sin(T * 1.4 + i) * (0.5 + gust * 2)); R(gx, 156 - (i % 3), 1, 5, '#6a7a3a'); R(gx + 2 + sw, 153 - (i % 3), 1, 8, '#8a9a4a'); }
  if (E.snow > 0.03) { ctx.globalAlpha = 0.72 * E.snow; landBlob(R, 494, 166, 82, 10, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- the oak, as it stands on the map: the trunk, and the bare boughs going out either side ----
  const K = 4, X0 = 244, Y0 = 124, M = (mx, my, mw, mh, c) => R(X0 + mx * K, Y0 + my * K, mw * K, mh * K, c);
  R(X0 + 4 * K, Y0 + 10 * K, 22 * K, 3, 'rgba(0,0,0,.25)');
  for (const [rx0, rl, d] of [[9, 9, -1], [18, 10, 1], [12, 6, -1], [15, 7, 1]]) for (let q = 0; q < rl * K; q += 2) { const k = q / (rl * K); R(X0 + rx0 * K + d * q, Y0 + 9 * K + Math.round(q * 0.3), 3, 4 - Math.round(k * 2), oak); R(X0 + rx0 * K + d * q, Y0 + 9 * K + Math.round(q * 0.3), 3, 1, oakL); }      // its roots, going out into the wet
  M(12, -16, 4, 26, oak); M(12, -16, 1, 26, oakL); M(14, -14, 0.6, 22, oakD); M(15.2, -16, 0.8, 26, oakD); M(9, 8, 10, 2, oak); M(9, 8, 10, 0.4, oakL);
  for (let q = 0; q < 12; q++) R(X0 + 12 * K + 3 + (q * 7) % 14, Y0 - 14 * K + q * 10, 1, 7, oakD);                                                                // (the bark gone, and the grain standing)
  R(294, 48, 12, 12, oak); R(294, 48, 3, 12, oakL); R(303, 48, 2, 12, oakD); R(297, 36, 7, 12, oak); R(297, 36, 2, 12, oakL); R(302, 36, 2, 12, oakD); R(299, 29, 3, 7, oak); R(299, 29, 1, 7, oakL); R(301, 26, 1, 3, oak);      // (the trunk goes on up among the top boughs, narrowing, to where it broke off)
  const tips = [];
  for (const [bx, by, l, d] of [[12, -12, 9, -1], [16, -14, 10, 1], [12, -4, 7, -1], [16, -8, 8, 1], [13, -18, 5, -1], [15, -20, 6, 1]]) { for (let q = 0; q < l * K; q++) { const k = q / (l * K), th = Math.max(1, Math.round(6 * (1 - k))); R(X0 + bx * K + d * q, Y0 + by * K - Math.round(q * 0.6), 1, th + 2, oak); if (th > 2) R(X0 + bx * K + d * q, Y0 + by * K - Math.round(q * 0.6), 1, 1, oakL); }
    const tx = X0 + bx * K + d * l * K, ty = Y0 + by * K - Math.round(l * K * 0.6); tips.push([tx, ty]); landLimb(R, tx, ty, tx + d * 14, ty - 12, 2, 1, oak, 0, 0); landLimb(R, tx - d * 10, ty + 6, tx - d * 4, ty - 12, 2, 1, oak, 0, 0); landLimb(R, tx - d * 22, ty + 13, tx - d * 20, ty - 4, 2, 1, oak, 0, 0); }
  // grey moss hanging from every bough
  for (const [mx, my, ml] of [[6, -15, 4], [22, -18, 5], [8, -7, 3], [21, -11, 4], [10, -20, 3], [19, -22, 3], [4, -16, 3], [24, -19, 3], [9, -13, 3], [18, -15, 3]]) { const sw = Math.round(Math.sin(T * 1.1 + mx) * (0.6 + gust * 3)); for (let q = 0; q < ml * K; q++) { const k = q / (ml * K); R(X0 + mx * K + Math.round(sw * k), Y0 + my * K + q, 3 - Math.round(k * 2), 1, q % 3 ? mossC : mossD); } }
  // rags tied on it
  for (const [rx, ry, c] of [[4, -17, '#7a2a20'], [24, -20, '#d8d2c0'], [17, -12, '#c9a21e'], [8, -9, '#4a6a8a']]) { const sw = Math.round(Math.sin(T * 2 + rx) * (1 + gust * 3)); R(X0 + rx * K, Y0 + ry * K, 3, 4, c); R(X0 + rx * K + Math.round(sw / 2), Y0 + ry * K + 4, 2, 6, c); R(X0 + rx * K + sw, Y0 + ry * K + 10, 2, 4, shade(c, 0.8)); }
  // a hollow in the trunk; and, in the roots, the skull
  M(13, -6, 2, 3, '#1c1410'); if (lit && Math.sin(T * 0.9) > 0) { R(X0 + 13 * K + 2, Y0 - 6 * K + 4, 2, 2, '#e8d040'); R(X0 + 14 * K + 2, Y0 - 5 * K + 2, 2, 2, '#e8d040'); }
  { const sx = X0 + 8 * K, sy = Y0 + 8 * K; R(sx, sy, 12, 9, '#efe8d8'); R(sx, sy, 12, 1, '#ffffff'); R(sx + 10, sy + 4, 7, 5, '#efe8d8'); R(sx + 3, sy + 3, 3, 3, '#2a1c14'); R(sx + 12, sy + 8, 4, 1, '#c8c0a8'); if (lit && Math.sin(T * 0.9 + 1) > 0) R(sx + 4, sy + 4, 1, 1, '#e8d040'); }
  // crows in it, by day
  if (night < 0.6) landFaint(E, landBy(night, 0.6), () => { [[X0 + 1 * K, Y0 - 18 * K], [X0 + 24 * K, Y0 - 21 * K]].forEach(([cx, cy], i) => { if (nearTo(300, 178, 60) && i === 0) return; const dn = (Math.sin(T * 1.2 + i * 2) > 0.7) ? 2 : 0; R(cx, cy - 5, 7, 4, '#1c1310'); R(cx + 6, cy - 7 + dn, 3, 3, '#1c1310'); R(cx + 9, cy - 6 + dn, 2, 1, '#5a5048'); R(cx - 2, cy - 4, 3, 1, '#1c1310'); }); });
  // ---- under the roots: the man in the peat, as the child has left him ----
  const BX = 326, BY = 166;
  landBlob(R, BX + 32, BY - 3, 40, 6, peat); R(BX - 2, BY - 8, 64, 1, peatL);
  if (f.torc && !asWas) { landBlob(R, BX + 32, BY - 2, 34, 5, '#1a1410'); landBlob(R, BX + 30, BY - 1, 24, 2, water); for (const hx of [BX - 14, BX + 70]) { landBlob(R, hx, BY - 4, 9, 4, peatL); R(hx - 6, BY - 8, 8, 1, '#5e5038'); } R(BX + 58, BY - 7, 10, 3, '#8a6a8a'); R(BX + 58, BY - 7, 10, 1, '#6a4a6a'); }      // (dug open, and left; and her blanket trodden into the edge of it)
  else if (lies) {
    if (f.kept && !asWas) { landBlob(R, BX + 28, BY - 6, 30, 4, peatL); R(BX + 2, BY - 9, 50, 1, '#5e5038'); }                                                              // (peat over him again)
    else { R(BX + 2, BY - 11, 48, 8, '#8a6a8a'); R(BX + 2, BY - 11, 48, 1, '#a88aa8'); for (let q = 0; q < 6; q++) R(BX + 6 + q * 8, BY - 10, 3, 7, '#6a4a6a'); R(BX + 2, BY - 4, 48, 1, '#5a3a5a'); if (f.open || asWas) R(BX + 16, BY - 13, 5, 3, '#c9a21e'); }      // the child's blanket: and, where it has rubbed, gold
    R(BX + 50, BY - 12, 9, 8, '#3a2a1c'); R(BX + 50, BY - 12, 9, 2, '#8a3a1e'); R(BX + 51, BY - 6, 7, 3, '#a8451e'); R(BX + 56, BY - 9, 1, 1, '#1c1310'); R(BX + 49, BY - 8, 2, 2, '#c9b890');      // his head: dark as the oak, the red of his hair and his beard, and the cord at his neck
    R(BX + 64, BY - 6, 8, 4, '#b8703c'); R(BX + 64, BY - 6, 8, 1, '#f4f0e8');                                                                                     // the bowl of milk
  }
  // ---- the grave on the dry rise, and the wooden horse on it ----
  if (f.buried && digging && digU >= 3 && digU < 9) { R(476, 162, 36, 5, '#1a1410'); R(476, 162, 36, 1, peatL); landBlob(R, 524, 162, 10, 4, peatL); }
  if (grave) { landBlob(R, 494, 163, 22, 6, '#4a3e2c'); R(476, 158, 34, 1, '#5e5038'); R(490, 150, 9, 4, '#c9a763'); R(497, 146, 3, 5, '#c9a763'); R(499, 145, 3, 3, '#c9a763'); R(490, 154, 2, 4, '#8a6a34'); R(496, 154, 2, 4, '#8a6a34'); R(488, 149, 2, 3, '#8a6a34'); }
  // peat cut and stacked, and a fire of it
  if (cutDone) { for (let q = 0; q < 9; q++) { const bx = 130 + (q % 4) * 9 + (q > 3 ? 4 : 0), by = 166 - Math.floor(q / 4) * 5; R(bx, by - 5, 8, 5, q % 2 ? peat : peatL); R(bx, by - 5, 8, 1, '#5e5038'); } R(178, 162, 26, 4, '#1a1410'); }
  // the mist that lies on it: thick at either end of the day, and going over slowly; and after dark the lights that are not lamps
  landMist(E, 128, 34);
  if (night > 0.5) landFaint(E, landAfter(night, 0.5), () => { for (let q = 0; q < 4; q++) { const lx = 90 + q * 130 + Math.round(Math.sin(T * 0.23 + q * 2.1) * 30), ly = 142 + (q % 2) * 8 + Math.round(Math.sin(T * 0.6 + q) * 3); if (Math.sin(T * 0.4 + q * 1.7) > -0.2) { R(lx, ly, 2, 2, '#d8f0b0'); E.glow(lx + 1, ly + 1, 9); } } });
  // ---- the firm ground ----
  R(0, 168, 590, 22, mud); landFringe(E, 168, mudD, 4, true); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 171 + Math.round(wildHash(i, 8, 18) * 17), 3 + (i % 3) * 2, 1, i % 3 ? mudD : mudL);
  E.bare(() => { for (let i = 0; i < 20; i++) { const tx = (i * 211 + 60) % 580, ty = 172 + (i * 7) % 14; R(tx, ty, 6, 2, mudD); R(tx, ty - 1, 5, 1, sedge); R(tx + 1, ty - 3, 1, 2, sedgeL); R(tx + 4, ty - 2, 1, 1, sedge); } });
  landFoot(E, 168);
  for (let q = 0; q < 8; q++) { const px = 240 + q * 30; R(px, 177 + (q % 2) * 3, 24, 2, '#8a7a4a'); R(px, 177 + (q % 2) * 3, 24, 1, '#a8965a'); }                                              // the reeds she gave you, laid over the soft of it
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // Uisca, of an evening, sat by his head
  if (f.here && dusk && night < 0.95) people.push([166, () => landFaint(E, Math.min(landAfter(night, 0.25), landBy(night, 0.95)), () => { const x = BX + 78, y = 166, rock = Math.round(Math.sin(T * 0.8) * 1); R(x - 2, y - 10, 6, 10, '#8a9a6a'); R(x - 2 + rock, y - 15, 4, 5, '#c9966c'); R(x - 2 + rock, y - 16, 4, 2, '#8a3a1e'); R(x - 6, y - 2, 6, 2, '#c9966c'); R(x - 5, y - 7, 4, 2, '#c9966c'); })]);
  if (cutDone) people.push([180, () => { for (let q = 0; q < 7; q++) { const an = q / 7 * Math.PI * 2; R(Math.round(240 + Math.cos(an) * 8), Math.round(180 + Math.sin(an) * 3), 3, 2, '#6a655c'); } R(234, 179, 13, 2, peat); R(237, 177, 7, 2, peatL); E.flame(240, 179, 4); E.fire(240, 175, lit ? 20 : 9); for (let q = 0; q < 3; q++) { const u = (T * 0.15 + q * 0.33) % 1; ctx.globalAlpha = 0.3 * (1 - u); R(238 + Math.sin(u * 5 + q) * 3, 172 - u * 30, 3 + u * 4, 3, '#b8b4ac'); } ctx.globalAlpha = 1; }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([167, () => { const up = (Math.sin(T * 0.6) > 0.4) ? 2 : 0; landBlob(R, 296, 160 - up, 20, 6 + up, '#2a2a26'); R(280, 154 - up, 8, 7, '#2a2a26'); R(279, 152 - up, 2, 3, '#2a2a26'); R(285, 152 - up, 2, 3, '#2a2a26'); R(281, 157 - up, 2, 1, '#e8d040'); R(285, 157 - up, 2, 1, '#e8d040'); R(276, 159 - up, 5, 2, '#2a2a26'); }]);      // what has its den in the roots
    else people.push([179, () => { E.P(568, 179, -1, Object.assign({ item: 'staff' }, townsman(4))); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [40, 182], lanista: [100, 182],
    pose: (x, y, d, look) => { const dig = digging || ending || (cutting && !f.buried), dn = dig && Math.sin(T * 4 + x) > 0; E.P(x, y, d, Object.assign(dig ? landSpade(dn) : { face: 'down' }, look)); if (dn) R(x + (d > 0 ? 10 : -12), y - 8, 3, 2, peatL); },      // (digging, or cutting; or stood at the grave, their heads down)
    at: [[80, 181], [62, 187], [44, 181], [26, 188], [90, 189], [12, 184], [70, 174], [52, 173]], rest: null }));
  E.byDepth(people);
  // bulrushes this side of everything, at either end of the firm ground
  E.at(190, () => { for (let i = 0; i < 14; i++) { const bx = i % 2 === 0 ? 2 + (i * 7) % 40 : 550 + (i * 5) % 38, bh = 16 + (i * 5) % 14, sw = Math.round(Math.sin(T * 1.2 + i) * (0.5 + gust * 3)); for (let q = 0; q < bh; q++) R(bx + Math.round(sw * q / bh), 190 - q, 1, 1, i % 3 ? '#4f6a3a' : '#3f5a32'); if (i % 3 !== 2) { R(bx + sw - 1, 190 - bh - 5, 3, 6, '#4a3424'); R(bx + sw, 190 - bh - 7, 1, 2, '#6a7a4a'); } else R(bx + sw + 1, 190 - bh, 2, 1, '#6f8a4a'); } });
  landShown(E, BOGOAK.name, f);
} };

// =====================================================================================================
// THE BROKEN AQUEDUCT
// Across the fields: three piers still carrying two arches and a length of the channel, with the water running in
// it yet; then the break, where it falls out of the end into a pool it has made; a stub of a fourth pier, and the
// rest of it lying in the grass. Ivy on it, and a goatherd bringing his goats through under. Strabo the surveyor
// walks along it with his levelling-staff, muttering numbers. If he gets his number it is pegged out for repair,
// and the masons come.
// =====================================================================================================
const AQUEDUCT = { name: $t('lands.AQUEDUCT.name.the_broken_aqueduct') };
const AQUA_FILL = [[352, 176, 1], [336, 184, 1], [404, 176, -1], [418, 184, -1], [368, 188, 1], [392, 188, -1], [322, 178, 1], [432, 178, -1]];      // (where at the pool each man fills his skin)
const AQUA_FIRE = [[252, 178, 1], [264, 187, 1], [238, 187, 1], [312, 178, -1], [300, 187, -1], [326, 187, -1], [226, 179, 1], [338, 179, -1]];      // (and where each sits at the masons' fire)
function aquaFacts() {
  const { t, end, sites } = landStory(AQUEDUCT.name, 'surveyor');
  return { t, end, open: !t.done, found: end === 'found', guessed: end === 'guessed', shared: end === 'shared', pegged: end === 'found' || end === 'guessed', used: landUsed(AQUEDUCT.name),
    ...landFolk(sites) };
}
LAND_SCENES[AQUEDUCT.name] = { key: 'land_aqueduct', facts: aquaFacts,
  // the grass under it
  walk: { top: 150, foot: 188, start: [80, 181],
    rest: f => (f.used ? (f.found ? AQUA_FIRE : AQUA_FILL) : null) },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_man_with_the'), box: [196, 128, 222, 168], at: [186, 176], mark: [209, 118], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [548, 128] : [560, 132], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'strabo', name: $t('lands.spots.name.strabo_the_surveyor'), box: [196, 128, 222, 168], look: f.found ? $t('lands.spots.look.he_has_his_number_and_a_letter') : f.guessed ? $t('lands.spots.look.he_checked_it_three_ways_he_goes') : f.shared ? $t('lands.spots.look.he_thanked_you_politely_he_is') : $t('lands.spots.look.fifty_eight_thin_and_a_year_here') });
    out.push({ id: 'channel', name: $t('lands.spots.name.the_channel'), box: [150, 12, 346, 34], look: $t('lands.spots.look.water_still_runs_in_what_is_left') });
    out.push({ id: 'leak', name: $t('lands.spots.name.the_leak'), box: [344, 36, 366, 150], at: [378, 176], look: $t('lands.spots.look.it_comes_out_of_the_broken_end') });
    out.push({ id: 'fallen', name: $t('lands.spots.name.where_the_rest_of_it_lies'), box: [440, 142, 510, 166], look: f.pegged ? $t('lands.spots.look.the_masons_have_numbered_every') : $t('lands.spots.look.squared_stone_in_the_grass_as_it') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_aqueduct = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = aquaFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const grass = ['#7fa84a', '#8aa048', '#8f8a46', '#7d7e5a'][SE], grassD = shade(grass, 0.82), grassL = shade(grass, 1.15), S1 = '#c9c2ae', SL = '#e4dfcd', SD = '#a39a84', S2 = '#d8d2c0', S3 = '#b5ad9c', SDD = '#8f8676', ivy = SE === 3 ? '#5a6a44' : '#5f8f3a', wat = '#6fa8c8', watL = '#9ccbe8', wood = '#6b4f2c', woodL = '#94703f';
  const { scn, me, nearTo } = landHere(AQUEDUCT.name);
  const day = night < 0.5, lit = night > 0.4;
  // ---- the fields ----
  R(0, 122, 590, 68, grass);
  for (let i = 0, x = 0; x < 590; i++) { const w = 50 + (i * 41) % 46; R(x, 122, w, 8, [['#9cae52', '#d2b95a', '#a08a4a', '#8a8062'], ['#8fb04e', '#c9b45a', '#8a6a48', '#75705a'], ['#a8b85a', '#b8a04a', '#94804a', '#6e6654']][i % 3][SE]); R(x, 122, 1, 8, 'rgba(40,30,10,.18)'); x += w; }
  for (let i = 0; i < 44; i++) { const gx = (i * 197 + 5) % 586, gy = 136 + Math.round(wildHash(i, 9, 28) * 27), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, grassD); R(gx + 2 + sw, gy - 5, 1, 6, grassL); }
  // (more of it, a long way off, going on to the hills)
  for (let q = 0; q < 5; q++) { const ax = 12 + q * 22; R(ax, 112, 3, 12, S3); R(ax, 110, 25, 3, S3); R(ax + 4, 113, 16, 2, 'rgba(60,50,30,.2)'); }
  landLea(E, 132, 166, { seed: 31 });
  landAir(E, 122, { to: 166 });
  E.wet(122);
  landSnow(E, 122, 68);
  // ---- the aqueduct, as it stands on the map: three piers, two arches, the channel; a stub; and what fell ----
  const KX = 7, KY = 5, X0 = 150, Y0 = 114, PW = 28, FOOT = 164;
  R(X0 - 8, FOOT, 320, 3, 'rgba(0,0,0,.2)'); for (const px of [0, 12, 24]) landCast(E, X0 + px * KX, FOOT, PW, 130); landCast(E, X0 + 36 * KX, FOOT, PW, 30);
  const pier = (px, top) => { const x = X0 + px * KX, y = Y0 + top * KY; E.stands(FOOT); R(x, y, PW, FOOT - y, S1); R(sun > 0 ? x : x + PW - 5, y, 5, FOOT - y, SL); R(sun > 0 ? x + PW - 6 : x, y, 6, FOOT - y, SD); for (let q = y + 10; q < FOOT - 4; q += 10) { R(x, q, PW, 1, S3); R(x + 8 + ((q / 10) % 2) * 8, q - 9, 1, 9, 'rgba(120,110,90,.3)'); } R(x - 3, FOOT - 5, PW + 6, 5, S3); R(x - 3, FOOT - 5, PW + 6, 1, SL); E.stands(); return [x, y]; };
  pier(0, -16); pier(12, -16); pier(24, -16);
  for (const px of [0, 12, 24]) { const x = X0 + px * KX; R(x - 3, 62, PW + 6, 4, SL); R(x - 3, 66, PW + 6, 1, SD); }                                            // the impost of each
  // the arches, in shade underneath
  for (const ax of [4, 16]) { const x0 = X0 + ax * KX, w = 8 * KX, cy = 62, H = 28; for (let q = 0; q < H; q++) { const k = (q + 1) / H, half = Math.min(w / 2 - 1, Math.round((w / 2) * Math.sqrt(1 - Math.pow(1 - k, 2)))), lw = Math.max(0, w / 2 - half); R(x0, cy - H + q, lw, 1, S1); R(x0 + w - lw, cy - H + q, lw, 1, S1); R(x0 + Math.max(0, lw - 5), cy - H + q, Math.min(5, lw), 1, SDD); R(x0 + w - lw, cy - H + q, Math.min(5, lw), 1, SDD); }
    R(x0 + w / 2 - 4, cy - H, 8, 5, SL); }
  // the channel, and the water still running in it
  R(X0, Y0 - 20 * KY, 28 * KX, 4 * KY, S2); R(X0, Y0 - 20 * KY, 28 * KX, 2, '#f0e8d6'); R(X0, Y0 - 16 * KY - 2, 28 * KX, 2, SD); for (let q = 0; q < 14; q++) R(X0 + 6 + q * 14, Y0 - 20 * KY + 4, 1, 12, 'rgba(120,110,90,.3)');
  R(X0 - 2, Y0 - 21 * KY, 28 * KX + 2, 3, '#f8f4ea'); R(X0 + 4, Y0 - 21 * KY + 3, 28 * KX - 4, 2, wat); for (let q = 0; q < 6; q++) { const u = (T * 0.25 + q / 6) % 1; R(Math.round(X0 + 6 + u * (28 * KX - 20)), Y0 - 21 * KY + 3, 10, 1, watL); }
  R(X0 + 28 * KX, Y0 - 19 * KY, 16, 8, S1); R(X0 + 28 * KX, Y0 - 19 * KY, 16, 1, SL); R(X0 + 28 * KX + 12, Y0 - 19 * KY + 6, 8, 6, S3);                                                 // the broken end of it, jagged
  // the stub of the fourth, and where the rest lies
  pier(36, -4);
  for (const [bx, by, bw] of [[31, 3, 5], [35, 6, 6], [42, 5, 4], [45, 8, 5], [30, 8, 3], [48, 4, 4]]) { const x = X0 + bx * KX, y = Y0 + by * KY - 6; E.stands(y + 14); R(x, y, bw * KX, 14, S1); R(x, y, bw * KX, 2, SL); R(x + bw * KX - 4, y + 2, 4, 12, SD); R(x - 1, y + 14, bw * KX + 3, 1, 'rgba(0,0,0,.2)'); if (f.pegged) { R(x + 4, y + 5, 4, 1, '#a8261c'); R(x + 5, y + 4, 1, 4, '#a8261c'); } E.stands(); }
  // ivy; and grass on the top of it
  for (let q = 0; q < 16; q++) { const iy = Y0 - 12 * KY + q * 5; R(X0 + 25 * KX + (q % 3) * 3, iy, 8 - (q % 3) * 2, 5, ivy); R(X0 + 25 * KX + (q % 3) * 3, iy, 3, 1, shade(ivy, 1.25)); } for (let q = 0; q < 6; q++) R(X0 + 26 * KX + (q % 2) * 4, Y0 - 16 * KY + q * 3, 4, 4, ivy);
  for (let q = 0; q < 6; q++) R(X0 + 1 * KX + (q % 2) * 3, Y0 - 2 * KY + q * 5, 4, 5, ivy); R(X0 + 37 * KX, Y0 - 6 * KY, 12, 10, shade(ivy, 1.15));
  for (const gx of [2, 20, 9]) { R(X0 + gx * KX, Y0 - 21 * KY - 3, 20, 3, '#6f9a48'); R(X0 + gx * KX + 4, Y0 - 21 * KY - 5, 2, 3, '#86b058'); }
  // the leak: out of the end and down; and the pool it has made
  const LX = X0 + 29 * KX + 4, LT = Y0 - 19 * KY + 4;
  E.stands(160); R(LX, LT, 4, 160 - LT, watL); R(LX + 1, LT, 2, 160 - LT, '#d8ecf6'); for (let q = 0; q < 7; q++) { const u = (T * 0.9 + q / 7) % 1; R(LX - 1 + (q % 3), Math.round(LT + u * (158 - LT)), 2, 5, '#ffffff'); } E.stands();      // (whoever is beyond the pool is behind the falling water)
  E.shut(340, 159, 407, 166);                      // (the pool is water: nobody stands in it)
  E.bare(() => { landBlob(R, LX + 16, 163, 40, 6, '#5a9cc6'); R(LX - 14, 160, 56, 1, '#b4d6ea'); landBlob(R, LX + 16, 164, 30, 3, wat); E.water(LX - 24, 157, 80, 12, { round: true }); { for (let q = 0; q < 2; q++) { const u = (T * 0.6 + q * 0.5) % 1; ctx.globalAlpha = 0.6 * (1 - u); R(LX + 2 - u * 16, 161 + q * 2, 8 + u * 32, 1, '#e6f3fa'); } ctx.globalAlpha = 1; const sp = Math.sin(T * 9) > 0 ? 2 : 0; R(LX - 3 - sp, 157, 2, 2, '#e6f3fa'); R(LX + 5 + sp, 157, 2, 2, '#e6f3fa'); } });
  // marked out for repair: the masons' pegs, with a rag on each, and a line run between them
  if (f.pegged) { for (let q = 0; q < 9; q++) { const px = 124 + q * 52; E.stands(168); R(px, 158, 2, 10, wood); R(px + 2, 158 + ((Math.sin(T * 5 + q) > 0) ? 1 : 0), 4, 2, '#c23b2e'); } E.stands(); R(124, 160, 420, 1, 'rgba(232,226,210,.5)'); }
  // and, if the number was a true one, their scaffold on the stub
  if (f.found) { const sx = X0 + 36 * KX; E.stands(FOOT); for (const px of [-10, PW + 6]) R(sx + px, 96, 3, 68, wood); for (const py of [108, 132]) { R(sx - 12, py, PW + 24, 3, woodL); R(sx - 12, py + 3, PW + 24, 1, wood); } landLimb(R, sx - 8, 164, sx + PW + 6, 110, 2, 2, wood, 0, 0); R(sx - 14, 132, 1, 32, wood); for (let q = 0; q < 7; q++) R(sx - 16, 136 + q * 4, 5, 1, woodL); R(sx + 4, 104, 20, 6, S2); R(sx + 4, 104, 20, 1, SL); E.stands(); }
  // ---- the grass under it ----
  R(0, 166, 590, 24, grass); landFringe(E, 166, grassD, 4); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 169 + Math.round(wildHash(i, 8, 20) * 19), 3, 1, i % 3 ? grassD : grassL);
  E.bare(() => landBlob(R, 300, 178, 180, 6, shade(grass, 0.93)));
  landFoot(E, 166);
  E.wetOn(166);
  if (E.snow > 0.03) { landSnow(E, 166, 24); ctx.globalAlpha = 0.72 * E.snow; R(X0 - 2, Y0 - 21 * KY - 2, 28 * KX + 2, 3, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], st = { tunic: '#8a8a7a', skin: '#c9a080', hair: '#b8b4ac' };
  // Strabo: along under it with his staff, sighting; he stops for whoever comes up to him
  people.push([168, () => { const near = nearTo(209, 176, 80), u = (T * 0.025) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, walk = (!near && !f.tale) && !lit, sx = walk ? Math.round(180 + tri * 130) : 209, d = near ? (me.x > sx ? 1 : -1) : walk ? (u < 0.5 ? 1 : -1) : 1, sight = (!walk && !near) && Math.sin(T * 0.7) > 0;
    E.P(sx, 168, d, Object.assign({ moving: walk, walk: T * 5, hand: [5, sight ? -33 : -24], on: (P, A) => { P(7, -44, 2, 44, '#c9a05a'); for (let q = 0; q < 7; q++) A(7, -40 + q * 6, 2, 1, q % 2 ? '#a8261c' : '#1c1310'); P(5, -44, 6, 2, '#c9a05a'); if (!lit) P(-9, -20, 4, 6, '#e8dcc0'); } }, st)); if (lit) { const lx = sx - d * 9 - (d > 0 ? 5 : 0); R(lx + 2, 142, 1, 5, '#3a3f48'); R(lx, 147, 6, 7, '#f5c04a'); R(lx, 147, 6, 1, '#3a3f48'); R(lx, 153, 6, 1, '#3a3f48'); E.fire(lx + 3, 150, 20); } }]);      // (his tablet; or, after dark, a lantern to read the staff by)
  // a goatherd, bringing his goats through under it
  if (!f.found && landSetOut(E, ((T * 0.012) % 1) / 0.012, 0.5)) people.push([167, () => { const u = (T * 0.012) % 1, gx = Math.round(-30 + u * 660), d = 1; E.P(gx, 167, d, { tunic: '#8a7a5a', skin: '#b8865c', hair: '#6a4a2a', moving: true, walk: T * 5, item: 'staff' }); for (let q = 0; q < 3; q++) E.animal('goat', gx - 26 - q * 21, 166 + (q % 2) * 2, d, { c: q === 1 ? '#8a7a66' : '#e8e2d2', seed: q, moving: true, walk: T * 7 + q * 2 }); }, { open: true }]);      // (they are passing through, and are walked among)
  // the masons: one on the scaffold, one squaring a block; and their cook-fire under the arch
  if (f.found && day) { people.push([FOOT + 0.5, () => landFaint(E, landBy(night, 0.5), () => { E.P(X0 + 36 * KX + 28, 108, -1, { tunic: '#7a6a4a', skin: TOWN_SKINS[1], hair: '#2a1c14', item: 'hammer', swing: (T * 0.64) % 1, hit: [9, -14], tap: true }); })]);
    people.push([167.5, () => landFaint(E, landBy(night, 0.5), () => { const sw = (T * 0.7 + 0.4) % 1, hit = sw >= 0.5 && sw < 0.72; E.P(456, 167, 1, { tunic: '#8a5a3a', skin: TOWN_SKINS[2], hair: '#6a4a2a', item: 'hammer', swing: sw, hit: [11, -19], tap: true }); if (hit) { R(470, 146, 2, 1, '#ffffff'); R(464, 143, 2, 1, SL); } })]); }
  if (f.found) people.push([182, () => { for (let q = 0; q < 8; q++) { const an = q / 8 * Math.PI * 2; R(Math.round(282 + Math.cos(an) * 9), Math.round(180 + Math.sin(an) * 3), 3, 2, SDD); } R(276, 179, 13, 2, '#3a2a1c'); for (const tx of [273, 291]) R(tx, 160, 1, 20, wood); R(273, 160, 19, 1, wood); R(282, 161, 1, 8, '#3a3f48'); R(277, 168, 11, 8, '#3a3f48'); R(276, 167, 13, 1, '#5a5f68'); E.flame(282, 180, 5); E.fire(282, 175, lit ? 22 : 10); }, { deep: 5 }]);      // (the ring of stones, as far back as it goes)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[544, 176], [562, 184], [580, 176]])]);
    else people.push([178, () => { E.P(560, 178, -1, townsman(6)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [28, 181], lanista: [80, 181],
    at: [[60, 180], [44, 187], [28, 181], [12, 188], [70, 189], [4, 184], [52, 173], [36, 172]], rest: f.used ? (f.found ? AQUA_FIRE : AQUA_FILL) : null, sit: true,
    holds: () => (f.found ? { hand: [3, -14], on: P => P(4, -15, 4, 2, '#b8703c') } : { hand: [4, -16], on: (P, A) => { P(4, -14, 6, 8, '#8a6a4a'); A(4, -14, 6, 1, '#a8834a'); P(6, -16, 2, 2, '#5a4326'); } }) }));      // (a skin, held under to fill)
  E.byDepth(people);
  landShown(E, AQUEDUCT.name, f);
} };

// =====================================================================================================
// THE GREAT WATERFALL
// In the High Fells: a mountain of its own, and the water coming down its face in two leaps, out of a cleft it has
// cut: the upper one narrow, a shelf, and then the lower, broader, into the pool it has dug at the foot. It is
// stood under, at the foot of the grey rock, with the pines either side. Behind the lower leap there is a dry cave.
// The men who built the aqueduct cut a mark in its back wall. It is also in use: there is a man sat on a rock by
// the pool who is not fishing.
// =====================================================================================================
const WATERFALL = { name: $t('lands.WATERFALL.name.the_great_waterfall') };
const FALL_STAND = [[286, 170, 1], [300, 174, 1], [316, 170, -1], [330, 174, -1], [272, 174, 1], [344, 172, -1], [308, 178, 1], [258, 172, 1]];      // (where under it each man stands)
function fallFacts() {
  const { t, end, sites } = landStory(WATERFALL.name, 'surveyor');
  return { t, end, open: !t.done, found: end === 'found', guessed: end === 'guessed', shared: end === 'shared', smug: !t.done || end === 'shared' || end === 'guessed', used: landUsed(WATERFALL.name),
    ...landFolk(sites) };
}
LAND_SCENES[WATERFALL.name] = { key: 'land_fall', facts: fallFacts,
  // the wet rock and shingle at the edge of the pool
  walk: { top: 168, foot: 188, start: [80, 181],
    rest(f) { const sc = landOn(), now = sceneClock(); if (!sc) return null;
      return sc.underT !== undefined && (sc.underEnd === undefined || now < sc.underEnd) ? FALL_STAND : null; } },
  spots(f) {
    const out = [];
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.go_in_behind_the_fall'), box: [252, 104, 282, 160], at: [262, 172], mark: [266, 96], go: () => landMeet(f.tale) });
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [500, 134, 590, 188] : [536, 138, 560, 182], at: f.errand.kind === 'errand_fight' ? [486, 182] : [524, 182], mark: f.errand.kind === 'errand_fight' ? [534, 128] : [548, 132], go: () => landMeet(f.errand) });
    if (!f.tale) out.push({ id: 'cave', name: $t('lands.spots.name.the_cave_behind_the_fall'), box: [252, 104, 282, 160], at: [262, 172], look: f.found ? $t('lands.spots.look.dry_and_empty_now_but_for_a_ring') : f.smug ? $t('lands.spots.look.there_is_a_way_in_at_the_side') : $t('lands.spots.look.there_is_a_way_in_at_the_side_2') });
    if (f.smug) out.push({ id: 'man', name: $t('lands.spots.name.a_man_on_a_rock'), box: [404, 132, 430, 166], at: [392, 176], look: $t('lands.spots.look.he_has_a_line_in_the_water_with') });
    out.push({ id: 'fall', name: $t('lands.spots.name.the_fall'), box: [286, 0, 328, 100], look: $t('lands.spots.look.out_of_a_cleft_under_the_snow') });
    out.push({ id: 'pool', name: $t('lands.spots.name.the_pool'), box: [330, 150, 400, 168], at: [366, 176], look: $t('lands.spots.look.green_where_it_is_deep_and_white') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_fall = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = fallFacts(), night = sky.night, gust = wx.gust || 0;
  const BLK = '#2f343c', W1 = '#9ccbe8', W2 = '#d8ecf6', W3 = '#7fb6d8', jg = (i, k) => wildHash(i, 41, 4200 + k);
  const { scn, me } = landHere(WATERFALL.name);
  // what the place remembers while it is looked at: the fall just to be stood under (underT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.underT = T; scn.underEnd = undefined; } if (scn.underT !== undefined && scn.underEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.underT > 9) scn.underEnd = T + 8; } }
  if (scn) scn.usedWas = !!f.used;
  const lit = night > 0.4, day = (1 - night) * (1 - (wx.over || 0) * 0.7), SE = E.season, sun = sceneSun;
  const ROCK = LAND_ROCK, KNEE = ['#cbc6b2', '#a7a294', '#7d8082', '#575e6a', '#3b414c'], HAZE = '#c4ced8', FAR = ROCK.map(c => mixHex(c, HAZE, 0.62)), MIDR = ROCK.map(c => mixHex(c, HAZE, 0.34));
  const moss = ['#6f8f4a', '#8a8a44', '#8a7a40', '#6a705a'][SE], mossL = shade(moss, 1.2), CX = 306;
  // ---- the fells a long way off; the mountain itself, its shoulders and the two walls of the face the water comes down between; and its knees, either side of the fall ----
  landKept(E, 'fall|' + SE + '|' + sun, 0, 168, R => {
    landRib(R, 62, 34, 150, 2, 240, FAR, 4301, sun, { pow: 1.12, snow: 52, snowRun: 22, cracks: 0.6, ledges: 0, ridge: 0.2 });
    landRib(R, 548, 44, 150, 2, 220, FAR, 4302, sun, { pow: 1.12, snow: 60, snowRun: 20, cracks: 0.6, ledges: 0, ridge: 0.16 });
    landRib(R, 150, 22, 168, 3, 280, MIDR, 4303, sun, { lean: -0.2, pow: 1.1, snow: 40, snowRun: 26, ledges: 0.5 });
    landRib(R, 462, 30, 168, 3, 280, MIDR, 4304, sun, { lean: 0.2, pow: 1.1, snow: 46, snowRun: 24, ledges: 0.5 });
    landRib(R, 204, 46, 168, 6, 120, MIDR.map((c, i) => mixHex(c, ROCK[i], 0.5)), 4313, sun, { lean: -0.3, pow: 1.1, ridge: 0.2 }); landRib(R, 412, 54, 168, 6, 120, MIDR.map((c, i) => mixHex(c, ROCK[i], 0.5)), 4314, sun, { lean: 0.3, pow: 1.1, ridge: 0.2 });
    landRib(R, 236, -36, 168, 96, 236, ROCK, 4305, sun, { lean: -0.16, pow: 1.4, snow: 24, snowRun: 30, ridge: 0.1 });
    landRib(R, 376, -36, 168, 96, 236, ROCK, 4306, sun, { lean: 0.16, pow: 1.4, snow: 20, snowRun: 26, ridge: 0.1 });
    for (let q = 0; q < 44; q++) R(204 + Math.floor(q / 7), 22 + q, 2, 1, '#b4d6ea');                                             // a thread of meltwater down the lit wall
    landRib(R, 52, 112, 168, 22, 150, KNEE, 4309, sun, { pow: 1.1, rough: 1.6 }); landRib(R, 104, 90, 168, 34, 200, KNEE, 4307, sun, { lean: -0.06, pow: 1.3, ridge: 0.2, cracks: 1.3, rough: 1.6 }); landRib(R, 168, 124, 168, 20, 110, KNEE, 4310, sun, { pow: 1.1, rough: 1.4 });
    landRib(R, 548, 100, 168, 24, 150, KNEE, 4311, sun, { pow: 1.1, rough: 1.6 }); landRib(R, 496, 76, 168, 38, 210, KNEE, 4308, sun, { lean: 0.06, pow: 1.3, ridge: 0.04, cracks: 1.3, rough: 1.6 }); landRib(R, 424, 118, 168, 20, 120, KNEE, 4312, sun, { pow: 1.1, rough: 1.4 });
    // (turf on the heads of the knees and along their ledges, and scree lying in the gullies at their feet)
    for (const [gx, gy, gw] of [[86, 89, 36], [476, 75, 40], [40, 111, 24], [157, 123, 22], [535, 99, 26], [413, 117, 22]]) { R(gx, gy, gw, 2, moss); R(gx + 2, gy - 1, gw - 5, 1, mossL); for (let q = 0; q < gw; q += 3) R(gx + q, gy + 2, 1, 1 + ((q * 7) % 3), moss); }
    for (const [sx, sw] of [[18, 40], [168, 30], [398, 28], [546, 40]]) for (let q = 0; q < 14; q++) { const w = Math.round(sw * (q + 1) / 14); R(sx + (sw >> 1) - (w >> 1), 152 + q, w, 1, q % 3 ? '#8b8d90' : '#a9a69c'); }
  });
  const PN = [['#17301f', '#24452c', '#3a6442'], ['#1d3a26', '#2d5236', '#44704a'], ['#2f4f44', '#46685a', '#6a8a78']], sway = (x, h) => Math.sin(T * 1.1 + x) * gust * h * 0.09;
  for (const [px, py, ph, k] of [[50, 112, 22, 1], [168, 124, 18, 1], [548, 100, 24, 1], [424, 118, 20, 1], [94, 90, 30, 1], [112, 91, 22, 1], [102, 91, 16, 1], [488, 76, 30, 1], [506, 77, 24, 1], [497, 77, 16, 1], [20, 152, 34, 0], [186, 154, 30, 0], [214, 161, 24, 0], [404, 159, 24, 0], [440, 152, 32, 0], [574, 152, 36, 0], [4, 158, 24, 0], [556, 160, 22, 0]]) landPine(R, px, py, ph, PN[k], sun, sway(px, ph), E.snow > 0.3);
  // ---- the cleft the water has cut: dark rock, wet, with moss where the spray keeps it; all the way down ----
  for (let q = 0; q < 166; q++) { const wd = 48 + (q > 82 ? 14 : 0) + (q % 12 === 0 ? 4 : 0) + Math.round((jg(q, 20) - 0.5) * 4), xa = CX - (wd >> 1); R(xa, q, wd, 1, '#3c424e'); R(sun > 0 ? xa + wd - 7 : xa, q, 7, 1, q % 5 === 2 ? '#6a727e' : '#565e6a'); R(sun > 0 ? xa : xa + wd - 4, q, 4, 1, '#2c3038');
    if (q % 12 === 0) { R(xa + 2, q, wd - 4, 1, '#7d8692'); R(xa + 2, q + 1, wd - 4, 1, '#262a32'); }
    if (q > 40 && jg(q, 21) > 0.55) R(xa + 1 + Math.floor(jg(q, 22) * 9), q, 2 + Math.floor(jg(q, 23) * 3), 1, q % 2 ? moss : shade(moss, 0.78)); if (q > 40 && jg(q, 24) > 0.55) R(xa + wd - 12 + Math.floor(jg(q, 25) * 9), q, 2 + Math.floor(jg(q, 26) * 3), 1, q % 2 ? moss : shade(moss, 0.78)); }
  // the cave behind the lower leap; and, when it is in use, the fire in it
  for (let q = 0; q < 58; q++) { const t = 1 - q / 58, half = Math.round(44 * Math.sqrt(1 - Math.pow(t, 2.6)) + (jg(q, 27) - 0.5) * 3), y = 104 + q; R(CX - 4 - half, y, half * 2, 1, BLK); if (half > 6) R(CX - half, y, half * 2 - 8, 1, '#1c2026'); R(CX - 5 - half, y, 2, 1, sun > 0 ? '#3a3f48' : '#6a727e'); }
  if (f.smug) { const k = 0.5 + 0.3 * Math.sin(T * 7) * Math.sin(T * 3.3); ctx.globalAlpha = (lit ? 0.5 : 0.22) * k; landBlob(R, CX, 146, 24, 14, '#e8762a'); landBlob(R, CX, 150, 12, 7, '#f5c04a'); ctx.globalAlpha = 1; }
  if (f.found) { R(CX - 8, 132, 16, 1, '#b8c0c8'); R(CX - 3, 136, 2, 5, '#b8c0c8'); R(CX + 2, 136, 4, 1, '#b8c0c8'); R(CX + 2, 136, 1, 5, '#b8c0c8'); R(CX + 2, 140, 4, 1, '#b8c0c8'); }      // (the mark, on the back wall: a line, and a number)
  // the upper leap, narrow, out of the cleft's mouth: the water in strands, white where it is beaten and falling all the time
  const leap = (x0, w, y0, y1, ph) => {
    for (let y = y0; y < y1; y++) { const k = (y - y0) / (y1 - y0), e = Math.round((jg(y >> 1, 30 + (w & 7)) - 0.5) * 2 + k * 1.5), xa = x0 - e, ww = w + e * 2; R(xa, y, ww, 1, W1); R(xa + Math.round(ww * 0.22), y, Math.round(ww * 0.34), 1, W2); R(xa + ww - Math.max(2, Math.round(ww * 0.16)), y, Math.max(2, Math.round(ww * 0.16)), 1, W3); R(xa, y, 1, 1, W3); }
    for (let q = 0; q < Math.round(w * 0.5); q++) { const sx = x0 + 1 + (q * 7) % (w - 2); R(sx, y0, 1, y1 - y0, q % 3 ? 'rgba(255,255,255,.3)' : 'rgba(84,140,180,.3)'); }
    for (let q = 0; q < Math.round(w * 0.9); q++) { const u = (T * 1.3 + q / (w * 0.9) + ph + jg(q, 31) * 0.3) % 1; R(x0 + 1 + (q * 7) % (w - 2), Math.round(y0 + u * u * (y1 - y0 - 8)), q % 4 ? 2 : 1, 5 + Math.round(u * 5), q % 2 ? '#ffffff' : W2); } };
  leap(CX - 8, 16, 0, 88, 0);
  // the shelf, and the water white on it
  R(CX - 33, 89, 66, 6, '#666e7c'); R(CX - 33, 89, 66, 1, '#909196'); R(CX - 31, 95, 62, 3, '#2c3038'); R(sun > 0 ? CX + 18 : CX - 33, 90, 15, 5, '#7d8692'); R(CX - 32, 88, 9, 1, moss); R(CX + 22, 88, 10, 1, moss);
  landBlob(R, CX, 88, 19, 5, '#e6f3fa'); landBlob(R, CX - 1, 85, 12, 3, '#ffffff'); for (let q = 0; q < 7; q++) { const u = (T * 0.8 + q / 7) % 1; ctx.globalAlpha = 0.6 * (1 - u); landBlob(R, Math.round(CX - 18 + q * 6 + Math.sin(q) * 3), Math.round(84 - u * 12), 3, 2, '#ffffff'); } ctx.globalAlpha = 1;
  // then the lower leap, broader, with the dark of the cave showing through it at the edges
  leap(CX - 21, 42, 92, 160, 0.4); ctx.globalAlpha = 0.2; R(CX - 21, 110, 42, 50, '#1c2026'); ctx.globalAlpha = 1; if (f.smug) { ctx.globalAlpha = 0.14 + 0.06 * Math.sin(T * 5); R(CX - 14, 132, 28, 26, '#f5c04a'); ctx.globalAlpha = 1; }
  // ---- the pool it has dug at the foot, the rocks round it, and where it runs away ----
  landBlob(R, CX + 6, 162, 112, 7, '#2f7474'); landBlob(R, CX + 6, 162, 104, 6, '#3f8a8a'); landBlob(R, CX + 6, 162, 88, 5, '#5aa6a6'); landBlob(R, CX + 4, 161, 60, 3, '#74bcb6'); E.water(CX - 106, 155, 224, 14, { round: true });
  R(CX + 80, 162, 220, 5, '#5aa6a6'); E.water(CX + 80, 162, 220, 5); R(CX + 80, 162, 220, 1, '#9fd8d0'); R(CX + 80, 166, 220, 1, '#3f8a8a');
  landBlob(R, CX, 160, 46, 4, '#cfe8f0'); landBlob(R, CX, 159, 34, 3, '#f4fbfd');
  for (let q = 0; q < 3; q++) { const u = (T * 0.6 + q * 0.33) % 1; ctx.globalAlpha = 0.6 * (1 - u); R(Math.round(CX - 30 - u * 50), 160 + q, Math.round(60 + u * 100), 1, '#e6f3fa'); } ctx.globalAlpha = 1; for (let q = 0; q < 8; q++) { const u = (T * 0.3 + q * 0.125) % 1; R(Math.round(CX + 90 + u * 200), 163 + (q % 3), 8, 1, '#dff4f0'); }
  for (const [rx, ry, rw] of [[216, 164, 16], [236, 158, 10], [394, 158, 12], [418, 164, 16], [200, 158, 8], [444, 160, 9]]) { const rh = Math.round(rw * 0.55); E.stands(Math.min(166, ry + rh + 1)); landRock(R, rx, ry + rh + 1, rw * 2, rh * 2 + 1, KNEE, rx, sun); if (rw > 9) { R(rx - (sun > 0 ? rw - 4 : 2), ry - rh, rw - 3, 1, moss); R(rx - (sun > 0 ? rw - 6 : 0), ry - rh - 1, 4, 1, mossL); } E.stands(); }      // (the shingle is laid over the foot of the big ones: they stand where it begins, and whoever is on it is before them)
  // the spray, standing off it; and, when the sun is on it, a bow in the spray
  for (let q = 0; q < 13; q++) { const u = (T * 0.22 + q / 13) % 1, r = 8 + Math.round(u * 10), mx = Math.round(CX - 60 + q * 10 + Math.sin(u * 5 + q) * 8), my = Math.round(157 - u * 46); ctx.globalAlpha = 0.09 * (1 - u); landBlob(R, mx, my, r, Math.round(r * 0.6), '#ffffff'); landBlob(R, mx, my, Math.round(r * 0.6), Math.round(r * 0.34), '#ffffff'); } ctx.globalAlpha = 1;
  if (day > 0.6 && sky.sun) { const cols = ['#e86a6a', '#e8b45a', '#e8e06a', '#7ac87a', '#6aa8e8', '#9a7ad8']; for (let c = 0; c < 6; c++) for (let a = 0.2; a < 2.94; a += 0.025) { ctx.globalAlpha = 0.13 * Math.sin((a - 0.2) / 2.74 * Math.PI); R(Math.round(CX + Math.cos(a) * (96 - c * 2)), Math.round(164 - Math.sin(a) * (58 - c * 2)), 3, 2, cols[c]); } ctx.globalAlpha = 1; }
  // an eagle, a long way up
  if (night < 0.4 && !(wx.rain > 0.3)) landFaint(E, landBy(night, 0.4), () => { { const ex = 110 + (Math.round(Math.sin(T * 0.12) * 60)), ey = 30 + (Math.round(Math.cos(T * 0.24) * 8)), tl = (Math.sin(T * 0.24) > 0) ? 1 : 0; R(ex, ey, 4, 2, '#3a2a1c'); R(ex - 6, ey - tl, 6, 1, '#3a2a1c'); R(ex + 4, ey + tl - 1, 6, 1, '#3a2a1c'); R(ex + 3, ey, 2, 1, '#e8e2d2'); } });
  // ---- the wet rock and shingle at the edge: stones of every size, dark where the water has been, and what grows between them ----
  E.bare(() => { landShingle(E, 166, 24, '#70757c', ['#8b9096', '#a9a69c', '#5b626e', '#9a9488']); landFringe(E, 166, '#565e6a', 5);
    for (let i = 0; i < 26; i++) R(204 + (i * 67) % 220, 167 + (i * 5) % 6, 8 + (i % 4) * 3, 1, i % 2 ? 'rgba(210,232,238,.3)' : 'rgba(30,40,50,.25)'); });      // (wet, and shining, where the pool laps it)
  for (let i = 0; i < 16; i++) { const gx = (i * 173 + 12) % 580; if (gx > 180 && gx < 440) continue; const sw = Math.round(Math.sin(T * 1.4 + i) * (0.5 + gust * 2)); R(gx, 164, 1, 5, shade(moss, 0.8)); R(gx + 2 + sw, 161, 1, 8, mossL); R(gx + 4, 163, 1, 6, moss); }
  E.wetOn(166);
  if (E.snow > 0.03) landSnow(E, 166, 24);
  // ---- whoever is here ----
  const people = [];
  // the man on the rock, who is not fishing: he turns to watch whoever goes near the fall
  if (f.smug && night < 0.9) people.push([166.5, () => landFaint(E, landBy(night, 0.9), () => { const d = me && me.x < 400 ? -1 : 1; landSitter(R, 418, 152, d, { tunic: '#5a5a4a', skin: TOWN_SKINS[2], hair: '#1e1612', turn: false, hand: [4, -11], on: (P, A) => { P(6, -30, 1, 22, '#8a6a3a'); A(7, -30, 1, 40, 'rgba(232,226,210,.5)'); } }); R(418 - d * 9 - (d > 0 ? 2 : 0), 144, 3, 14, '#5a4326'); R(418 - d * 10 - (d > 0 ? 3 : 0), 142, 5, 4, '#5a4326'); })]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => E.animal('bear', 542, 186, -1, { seed: 2, low: Math.sin(T * 0.6) > 0.4 ? 0 : 7, deep: 8 })]);      // what comes down to the pool to drink: a bear (as far back as it is thick)
    else people.push([178, () => { E.P(548, 178, -1, Object.assign({ item: 'staff' }, townsman(1))); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [28, 181], lanista: [80, 181],
    pose: (x, y, d, look) => { const sh = Math.round(Math.sin(T * 14 + x) * 0.6); E.P(x + sh, y, d, landBare(look, { hand: [4, -36], far: [-6, -36] }));      // (stripped to a cloth, his arms up in it)
      for (let q = 0; q < 4; q++) { const u = (T * 2 + q / 4 + x) % 1; R(x - 5 + q * 3, Math.round(y - 44 + u * 40), 1, 6, 'rgba(255,255,255,.8)'); } R(x - 7, y - 1, 14, 2, 'rgba(230,243,250,.8)'); },      // (and the water coming down over him, which he is seen through)
    at: [[60, 180], [44, 187], [28, 181], [12, 188], [70, 189], [4, 184], [52, 173], [36, 172]], rest: null }));
  E.byDepth(people);
  landShown(E, WATERFALL.name, f);
} };

// =====================================================================================================
// THE WHITE TEMPLE
// In the Quarry Hills, of their stone: three steps, six fluted columns across the front with the porch in shade
// behind them and the bronze doors; figures in the gable, a red roof, and gold at its three corners; a figure on a
// plinth to either side of the steps; cypresses; and before the steps the altar, with the fire on it. The priests
// bless a school for a price: fire and laurel, the men stood in two rows before the altar.
// =====================================================================================================
const WHITETEMPLE = { name: $t('lands.WHITETEMPLE.name.the_white_temple') };
const WHITE_ROW = [[232, 176, 1], [250, 184, 1], [214, 184, 1], [358, 176, -1], [340, 184, -1], [376, 184, -1], [196, 177, 1], [394, 177, -1]];      // (where before the altar each man stands to be blessed)
function whiteFacts() {
  const { end, sites } = landStory(WHITETEMPLE.name, 'brennus'), S = G.dynasty && G.dynasty.saga;
  return { used: landUsed(WHITETEMPLE.name), home: end === 'home' || (!!S && S.brennus === 'home'), known: !!end || (!!S && S.ch >= 5), ...landFolk(sites) };      // (how his story ended, or how it stands for the family when an heir has another province: home, Brennus has gone home to the school; known, he has been found)
}
// The old man who sweeps the steps (Brennus, of the main story: saga.js), or the servant who sweeps them once he has
// gone home with the school. He sweeps the bottom step from one lamp to the next and back, slowly; and when the school
// comes near he stops and turns to its tread, as a blind man does.
function whiteSweeper(f, T, me) {
  const c = (T * 0.04) % 1, x = c < 0.4 ? 384 : c < 0.5 ? 384 + (c - 0.4) / 0.1 * 44 : c < 0.9 ? 428 : 428 - (c - 0.9) / 0.1 * 44, moving = (c >= 0.4 && c < 0.5) || c >= 0.9;
  const near = !f.home && !!me && Math.hypot(me.x - x, (me.y - 172) * 1.5) < 90;
  return { x: Math.round(x), y: 162, d: near ? (me.x > x ? 1 : -1) : moving ? (c < 0.5 ? 1 : -1) : -1, moving: moving && !near, sweep: !moving && !near && Math.sin(T * 2.4) > 0 };
}
LAND_SCENES[WHITETEMPLE.name] = { key: 'land_whitetemple', facts: whiteFacts,
  // the paving before the steps
  walk: { top: 164, foot: 188, start: [80, 182],
    rest() { const sc = landOn(), now = sceneClock(); return sc && sc.blessT !== undefined && (sc.blessEnd === undefined || now < sc.blessEnd) ? WHITE_ROW : null; } },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [540, 138, 576, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [528, 182], mark: f.errand.kind === 'errand_fight' ? [548, 128] : [558, 130], go: () => landMeet(f.errand) });
    { const w = whiteSweeper(f, sceneClock(), landHere(WHITETEMPLE.name).me), box = [w.x - 10, 124, w.x + 10, 164];
      if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_old_man'), box, at: [w.x, 172], mark: [w.x, 118], go: () => landMeet(f.tale) });
      else out.push({ id: 'sweeper', name: f.home ? $t('lands.spots.name.the_servant_on_the_steps') : f.known ? $t('lands.spots.name.brennus') : $t('lands.spots.name.the_old_man_on_the_steps'), box, look: f.home ? $t('lands.spots.look.a_boy_of_the_temple_sweeping') : f.known ? $t('lands.spots.look.brennus_still_sweeps_the_steps') : $t('lands.spots.look.an_old_man_in_the_grey_of_the') }); }
    out.push({ id: 'priest', name: $t('lands.spots.name.the_priest'), box: [318, 122, 342, 152], at: [356, 176], look: $t('lands.spots.look.white_wool_and_a_wreath_he_has') });
    out.push({ id: 'altar', name: $t('lands.spots.name.the_altar'), box: [276, 146, 314, 168], at: [262, 176], look: $t('lands.spots.look.the_fire_on_it_has_not_been_out') });
    out.push({ id: 'doors', name: $t('lands.spots.name.the_bronze_doors'), box: [278, 86, 312, 136], look: $t('lands.spots.look.shut_except_at_the_festival_they') });
    out.push({ id: 'gable', name: $t('lands.spots.name.the_figures_in_the_gable'), box: [232, 30, 358, 56], look: $t('lands.spots.look.a_god_between_two_victories_and') });
    out.push({ id: 'figures', name: $t('lands.spots.name.the_figures_by_the_steps'), box: [118, 96, 146, 152], look: $t('lands.spots.look.a_magistrate_to_the_left_who') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_whitetemple = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = whiteFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const turf = ['#a9a070', '#b0a468', '#a8965e', '#989070'][SE], turfL = '#c3ba8c', W0 = '#ffffff', W1 = '#f8f6ee', W2 = '#f0ece0', W3 = '#e8e4d8', W4 = '#e0dccf', W5 = '#cfc9b8', W6 = '#c4bfae', gold = '#e8b545', tile = '#b5522e';
  const { scn, me, nearTo } = landHere(WHITETEMPLE.name);
  // what the place remembers while it is looked at: a blessing just paid for (blessT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.blessT = T; scn.blessEnd = undefined; } if (scn.blessT !== undefined && scn.blessEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.blessT > 9) scn.blessEnd = T + 9; } }
  if (scn) scn.usedWas = !!f.used;
  const blessing = !!scn && scn.blessT !== undefined && (scn.blessEnd === undefined || T < scn.blessEnd), rite = blessing && scn.blessEnd !== undefined, lit = night > 0.4, fl = Math.sin(T * 9) > 0 ? 1 : 0;
  // ---- the hills ----
  R(0, 122, 590, 68, turf);
  for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * 0.013 + 0.5) * 7 + Math.sin(x * 0.05) * 2); landRise(E, x, 122 + h - 8, 11, turfL, shade(turfL, 1.1)); }
  for (let q = 0; q < 10; q++) { const bx = (q * 167 + 30) % 570, by = 128 + (q * 19) % 22; if (bx > 100 && bx < 490) continue; R(bx, by, 6, 3, q % 2 ? '#d2cbb6' : '#b3ac98'); R(bx, by, 4, 1, '#e8e4d8'); }
  landAir(E, 122, { to: 166 });
  E.wet(122);
  landSnow(E, 122, 68);
  // cypresses either side
  const cyp = (x, foot, h) => { E.stands(foot + 4); for (let q = 0; q < h; q++) { const w = Math.max(1, Math.round(7 * Math.sin((q / h) * Math.PI * 0.9 + 0.25))), sw = Math.round(Math.sin(T * 1.1 + x + q * 0.1) * gust * 2 * (1 - q / h)); R(x - w + sw, foot - q, w * 2, 1, '#2f5a36'); R(x - w + sw, foot - q, 1, 1, sun > 0 ? '#4a7a48' : '#22442a'); R(x + w - 1 + sw, foot - q, 1, 1, sun > 0 ? '#22442a' : '#4a7a48'); } R(x - 1, foot, 2, 4, '#4a3320'); E.stands(); };      // (each stands where its trunk comes down: the nearer two on the back of the paving)
  cyp(96, 162, 96); cyp(494, 162, 92); cyp(60, 160, 60); cyp(532, 160, 64);
  // ---- the temple, as it stands on the map ----
  const KX = 8, KY = 4, X0 = 151, Y0 = 124, M = (mx, my, mw, mh, c) => R(X0 + mx * KX, Y0 + my * KY, mw * KX, mh * KY, c);
  R(X0 - 3 * KX, 164, 46 * KX, 3, 'rgba(0,0,0,.2)');
  for (let q = 0; q < 3; q++) { M(-2 + q * 2, 8 - q * 2, 40 - q * 4, 2, q % 2 ? W4 : W2); M(-2 + q * 2, 8 - q * 2, 40 - q * 4, 0.5, W0); R(X0 + (-2 + q * 2) * KX, Y0 + (10 - q * 2) * KY - 1, (40 - q * 4) * KX, 1, W6); }      // three steps
  M(4, -12, 28, 16, W3); M(8, -10, 20, 14, W5); M(8, -10, 20, 2, 'rgba(60,54,40,.22)');                                                                           // the wall of it, and the porch in shade
  // the bronze doors
  M(16, -6, 5, 10, '#3a2a1c'); M(16, -6, 5, 0.5, '#b98a34'); R(X0 + 16 * KX, Y0 - 6 * KY, 2, 40, '#b98a34'); R(X0 + 21 * KX - 2, Y0 - 6 * KY, 2, 40, '#8a6a2a'); R(X0 + 18 * KX + 3, Y0 - 5 * KY, 2, 36, '#5a3a22');
  for (const dx of [16.5, 19]) for (const dy of [-5, -2.4, 0.4]) { R(X0 + dx * KX, Y0 + dy * KY, 14, 9, '#4f8a72'); R(X0 + dx * KX, Y0 + dy * KY, 14, 1, '#6aa88c'); } R(X0 + 17 * KX + 5, Y0 - 2 * KY + 6, 3, 3, gold); R(X0 + 19 * KX + 1, Y0 - 2 * KY + 6, 3, 3, gold);
  if (lit) { ctx.globalAlpha = 0.35; M(16, -6, 5, 10, '#e8a040'); ctx.globalAlpha = 1; }
  // six columns, each on its base, with its flutes
  for (let q = 0; q < 6; q++) { const cx = X0 + (4 + q * 5 + (q > 2 ? 1 : 0)) * KX; R(cx, Y0 - 12 * KY, 3 * KX, 16 * KY, W1); R(cx, Y0 - 12 * KY, 3, 16 * KY, W0); R(cx + 2 * KX, Y0 - 12 * KY, KX, 16 * KY, W6); for (const fx of [7, 12, 17]) R(cx + fx, Y0 - 12 * KY + 4, 1, 16 * KY - 8, W4);
    R(cx - 4, Y0 - 13 * KY, 3 * KX + 8, KY, W4); R(cx - 4, Y0 - 13 * KY, 3 * KX + 8, 1, W0); R(cx - 4, Y0 + 3 * KY, 3 * KX + 8, KY, W4); R(cx - 4, Y0 + 3 * KY, 3 * KX + 8, 1, W0); }
  // the entablature, and the gable: its red roof, the figures in it, and gold at the three corners
  M(2, -16, 32, 3, W2); M(2, -16, 32, 0.5, W0); M(2, -14, 32, 0.4, W6); R(X0 + 2 * KX, Y0 - 13 * KY - 2, 32 * KX, 2, W6); for (let q = 0; q < 16; q++) R(X0 + 2 * KX + 6 + q * 16, Y0 - 15 * KY, 2, 5, W5);
  for (let q = 0; q < 7 * KY; q++) { const k = q / (7 * KY), half = Math.round(14 * KX * (1 - k)); R(X0 + 18 * KX - half, Y0 - 17 * KY - q + KY - 1, half * 2, 1, q < 3 ? W4 : W2); R(X0 + 18 * KX - half, Y0 - 17 * KY - q + KY - 1, 5, 1, tile); R(X0 + 18 * KX + half - 5, Y0 - 17 * KY - q + KY - 1, 5, 1, '#8a3a1e'); }
  { const gx = X0 + 18 * KX, gy = Y0 - 16 * KY - 2; R(gx - 3, gy - 18, 6, 18, W3); R(gx - 2, gy - 23, 4, 5, W3); R(gx - 3, gy - 18, 1, 18, W0); R(gx - 8, gy - 14, 5, 2, W3); R(gx + 3, gy - 14, 5, 2, W3);                      // the god
    for (const s of [-1, 1]) { R(gx + s * 26 - 3, gy - 12, 5, 12, W3); R(gx + s * 26 - 2, gy - 16, 3, 4, W3); R(gx + s * 26 + s * 3 - (s < 0 ? 5 : 0), gy - 13, 6, 2, W4); R(gx + s * 26 - s * 5 - (s > 0 ? 6 : 0), gy - 15, 7, 6, W4);      // two victories, winged
      R(gx + s * 58 - 8, gy - 4, 16, 4, W3); R(gx + s * 58 + s * 8 - 2, gy - 7, 4, 4, W3); R(gx + s * 58 - 8, gy - 4, 16, 1, W0); } }                                                                                    // and a fallen man at either end
  R(X0 + 18 * KX - 5, Y0 - 25 * KY + 2, 10, 10, gold); R(X0 + 18 * KX - 2, Y0 - 25 * KY - 4, 4, 6, gold); R(X0 + 2 * KX - 4, Y0 - 18 * KY, 12, 8, gold); R(X0 + 33 * KX, Y0 - 18 * KY, 12, 8, gold); R(X0 + 18 * KX - 5, Y0 - 25 * KY + 2, 3, 10, '#f8d880');
  // a figure on a plinth to either side of the steps
  for (const sx of [-4, 37]) { const px = X0 + sx * KX; E.stands(164); R(px - 2, 136, 4 * KX + 4, 28, W4); R(px - 2, 136, 4 * KX + 4, 2, W0); R(px + 4 * KX - 4, 138, 6, 26, W6); R(px + 8, 98, 16, 38, W2); R(px + 8, 98, 3, 38, W0); R(px + 20, 100, 4, 36, W6); R(px + 10, 86, 12, 12, W1); R(px + 10, 86, 12, 2, W0); R(px + (sx < 0 ? 24 : 2), 106, 6, 4, W2); if (sx > 0) { R(px + 2, 96, 2, 24, W4); } else R(px + 26, 104, 6, 10, W4); } E.stands();      // (each at the foot of the steps: the priest on the porch is behind them)
  // ---- the paving, and lamps along the way up ----
  R(0, 166, 590, 24, '#e0d8c2'); landFringe(E, 166, '#cfc7ae', 5); for (let x = 0; x < 590; x += 30) R(x + ((x / 30) % 2) * 15, 166, 1, 24, 'rgba(120,110,80,.22)'); for (const py of [174, 182]) R(0, py, 590, 1, 'rgba(120,110,80,.2)');
  for (const lx of [170, 222, 368, 420]) { R(lx - 3, 164, 8, 2, 'rgba(0,0,0,.2)'); E.stands(164); R(lx, 138, 3, 26, W2); R(lx, 138, 1, 26, W0); R(lx - 2, 162, 7, 2, '#d8d4c6'); R(lx - 1, 132, 5, 6, gold); R(lx, 130, 3, 2, gold); if (lit) { E.flame(lx + 1, 132, 4); E.fire(lx + 1, 128, 14); } E.stands(); }
  landFoot(E, 166);
  E.wetOn(166);
  if (E.snow > 0.03) { landSnow(E, 166, 24); ctx.globalAlpha = 0.72 * E.snow; ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], pr = { tunic: '#f1ead8', skin: '#c9a080', hair: '#8a8a8a' };
  // the altar before the steps, and the fire on it: it leaps when laurel goes on
  people.push([171, () => { R(276, 150, 38, 20, W4); R(276, 150, 38, 2, W0); R(308, 152, 6, 18, W6); R(272, 146, 46, 5, W2); R(272, 146, 46, 1, W0); R(280, 156, 30, 1, W6); R(284, 160, 22, 5, '#7a2a20'); R(284, 160, 22, 1, '#a83a2c');
    const h = rite ? 12 : 4; R(290, 146 - h - fl, 10, h + fl, '#f5c04a'); R(293, 146 - Math.round(h * 0.6), 4, Math.round(h * 0.6), '#fff0b0'); E.flame(295, 146, rite ? 12 : 5); E.fire(295, 138, lit ? 30 : 14); for (let q = 0; q < (rite ? 7 : 3); q++) { const u = (T * 0.2 + q / (rite ? 7 : 3)) % 1; ctx.globalAlpha = (rite ? 0.5 : 0.3) * (1 - u); R(293 + Math.sin(u * 5 + q) * 5 + u * gust * 30, 136 - u * 50, 4 + u * 7, 4, rite ? '#d8e0c8' : '#d8d4cc'); } ctx.globalAlpha = 1; }, { deep: 7 }]);      // (a block of stone, back to the foot of the steps: nobody goes between)
  // the priest: along the porch; or at the altar, his arms up, a branch of laurel in his hand
  people.push([blessing ? 169 : 153, () => { const wreath = (P, A) => { P(-4, -38, 9, 2, '#5a8a46'); A(-4, -38, 9, 1, '#7aa85e'); A(-2, -37, 1, 1, '#3f6a30'); A(2, -37, 1, 1, '#3f6a30'); };
    if (blessing) { const up = rite ? Math.round(Math.sin(T * 1.5) * 2) : 0; E.P(330, 169, -1, Object.assign(rite ? { hand: [4, -36 - up], far: [-6, -36 + up], on: (P, A) => { wreath(P, A); P(5, -45 - up, 1, 9, '#3f6a30'); [[3, -46], [6, -45], [3, -43], [6, -42], [3, -40], [6, -39]].forEach(([lx, ly]) => { P(lx, ly - up, 2, 2, '#5a8a46'); A(lx, ly - up, 2, 1, '#7aa85a'); }); } } : { on: wreath }, pr)); return; }      // (at the rite his arms are up, and the branch of laurel is in his hand: its stem, and its leaves by turns either side)
    const u = (T * 0.02) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, near = nearTo(330, 176, 70), px = near ? 330 : Math.round(196 + tri * 250); E.P(px, 152, near ? (me.x > px ? 1 : -1) : u < 0.5 ? 1 : -1, Object.assign({ moving: !near, walk: T * 5, on: wreath }, pr)); }]);
  // the old man on the bottom step with his broom, one eye white; or, once he has gone to the school, a boy of the temple
  { const w = whiteSweeper(f, T, me), old = !f.home;
    people.push([w.y, () => E.P(w.x, w.y, w.d, { item: 'broom', staff: 1, sweep: w.sweep, moving: w.moving, walk: T * 3, tunic: '#8d897c', skin: old ? '#b98a64' : '#d0a07a', hair: old ? '#dedad0' : '#3a2a1c', face: old && !w.moving ? 'down' : undefined,
      on: old ? (P, A) => A(1, w.moving ? -33 : -32, 1, 1, '#e6e4da') : null })]); }      // (his white eye, where his eye is as his head is bowed or up)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[544, 177], [562, 185], [580, 177]])]);
    else people.push([179, () => { E.P(550, 179, -1, Object.assign({ item: 'staff' }, townsman(1))); E.P(566, 178, -1, townsman(5)); }]);      // pilgrims, or somebody with an offering to be carried in
  }
  people.push(...landParty(E, { from: 0, mule: [28, 182], lanista: [80, 182],
    pose: (x, y, d, look) => E.P(x, y, d, Object.assign({ face: 'down', laurel: !!rite }, look)),      // (their heads down; and, when it is done, laurel on each)
    at: [[60, 181], [44, 187], [28, 181], [12, 188], [70, 189], [4, 184], [52, 174], [36, 173]], rest: null }));
  E.byDepth(people);
  landShown(E, WHITETEMPLE.name, f);
} };

// =====================================================================================================
// THE NEEDLE
// On the Barrow Downs: one stone, as slender as a spear and four times the height of a man, on two steps, with
// gold at its tip. It is cut all over with the marks of those who have come to it, to the height a man can reach;
// lichen low down; ribbons tied round it by those who came asking, and a lamp, a jar and coins at its foot. An old
// man walks up and down before it, working up to his question. A school may cut its own mark, higher than the rest.
// =====================================================================================================
const NEEDLE = { name: $t('lands.NEEDLE.name.the_needle') };
const NEEDLE_CUT = [[322, 170, -1], [323, 170, -1], [360, 176, -1], [380, 182, -1], [400, 176, -1], [348, 186, -1], [420, 182, -1], [368, 172, -1]];      // (one man stood against it, one on his shoulders, and the rest to watch)
function needleFacts() {
  const sites = landSites(NEEDLE.name), u = (wildMap().used || {})[NEEDLE.name];
  return { used: u === G.day, marked: u !== undefined, ...landFolk(sites) };
}
LAND_SCENES[NEEDLE.name] = { key: 'land_needle', facts: needleFacts,
  // the turf before its steps
  walk: { top: 150, foot: 188, start: [100, 182],
    rest() { const sc = landOn(), now = sceneClock(); return sc && sc.cutT !== undefined && (sc.cutEnd === undefined || now < sc.cutEnd) ? NEEDLE_CUT : null; } },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [548, 128] : [560, 132], go: () => landMeet(f.errand) });
    out.push({ id: 'marks', name: $t('lands.spots.name.what_is_cut_on_it'), box: [288, 70, 312, 148], at: [272, 176], look: f.marked ? $t('lands.spots.look.names_ships_a_hand_a_great_many') : $t('lands.spots.look.names_ships_a_hand_a_great_many_2') });
    out.push({ id: 'tip', name: $t('lands.spots.name.the_tip_of_it'), box: [290, 10, 310, 40], look: $t('lands.spots.look.gold_or_gilt_nobody_has_been_up') });
    out.push({ id: 'foot', name: $t('lands.spots.name.what_is_left_at_its_foot'), box: [258, 152, 342, 168], at: [300, 178], look: $t('lands.spots.look.a_lamp_a_jar_flowers_and_a_coin') });
    out.push({ id: 'oldman', name: $t('lands.spots.name.an_old_man'), box: [400, 128, 470, 168], at: [400, 178], look: $t('lands.spots.look.he_has_come_to_ask_it_something') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_needle = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = needleFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const turf = ['#86a04c', '#8e9a48', '#92884a', '#7e805c'][SE], turfD = shade(turf, 0.82), turfL = shade(turf, 1.14), S1 = '#a8a290', SL = '#cfc9b6', SD = '#6d6858', S2 = '#b8b2a0', S3 = '#8f8876', gold = '#e8b545';
  const { scn, me, nearTo } = landHere(NEEDLE.name);
  // what the place remembers while it is looked at: the school's mark just to be cut (cutT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.cutT = T; scn.cutEnd = undefined; } if (scn.cutT !== undefined && scn.cutEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.cutT > 9) scn.cutEnd = T + 8; } }
  if (scn) scn.usedWas = !!f.used;
  const cutting = !!scn && scn.cutT !== undefined && (scn.cutEnd === undefined || T < scn.cutEnd), atIt = cutting && scn.cutEnd !== undefined, cutK = atIt ? clamp(1 - (scn.cutEnd - T) / 8, 0, 1) : cutting ? 0 : 1, lit = night > 0.4, fl = Math.sin(T * 9) > 0 ? 1 : 0;
  // ---- the downs ----
  landDowns(E, turf, { seed: 7, to: 166, clear: [230, 370, 146] });
  E.bare(() => { landBlob(R, 440, 122, 42, 7, landWhite(E, turfD)); landBlob(R, 440 - sun * 3, 121, 36, 5, landWhite(E, turf)); R(412, 115, 56, 1, landWhite(E, turfL)); });                                  // a barrow on the skyline
  for (let i = 0; i < 30; i++) { const gx = (i * 197 + 5) % 586, gy = 136 + Math.round(wildHash(i, 9, 28) * 27), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 4, 1, 5, turfD); R(gx + 2 + sw, gy - 6, 1, 7, turfL); }
  landAir(E, 122, { to: 166 });
  E.wet(122);
  landSnow(E, 122, 68);
  landThorn(E, 522, 149, 38, -7);      // a thorn, bent the way the wind goes
  // ---- the steps it stands on, and the stone ----
  const CX = 300, TOP = 26;
  R(256, 166, 92, 3, 'rgba(0,0,0,.2)');
  E.stands(166, { deep: 16 });                     // (the steps go back as far as the ground does: nobody is behind it)
  R(258, 158, 84, 9, S3); R(258, 158, 84, 2, '#c4beaa'); R(sun > 0 ? 332 : 258, 160, 10, 7, SD); for (const jx of [280, 300, 322]) R(jx, 160, 1, 7, SD); R(270, 150, 60, 8, S1); R(270, 150, 60, 2, SL); R(sun > 0 ? 322 : 270, 152, 8, 6, SD); R(299, 152, 1, 6, S3); for (let q = 0; q < 9; q++) R(259 + (q * 37) % 80, 165 - (q % 3), 1, 2 + (q % 2), q % 2 ? '#6f8a44' : '#8aa04a');
  // (seen a little from one side: the face the sun is on, and the one beside it in its own shade, with the edge between them)
  for (let q = 0; q < 150 - TOP; q++) { const k = q / (150 - TOP), w = Math.round(13 + k * 13), x = CX - Math.round(w / 2), e = Math.round(w * 0.58); R(sun > 0 ? x : x + w - e, TOP + q, e, 1, S2); R(sun > 0 ? x + e : x, TOP + q, w - e, 1, S3); R(sun > 0 ? x + e - 1 : x + w - e, TOP + q, 1, 1, SL); R(sun > 0 ? x : x + w - 1, TOP + q, 1, 1, SL); R(sun > 0 ? x + w - 1 : x, TOP + q, 1, 1, SD); }
  for (let q = 0; q < 13; q++) { const w = 1 + q, x = CX - Math.round(w / 2), e = Math.round(w * 0.58); R(sun > 0 ? x : x + w - e, TOP - 13 + q, e, 1, q < 8 ? gold : S2); R(sun > 0 ? x + e : x, TOP - 13 + q, w - e, 1, q < 8 ? '#b8862a' : S3); } R(CX - (sun > 0 ? 1 : 0), TOP - 12, 1, 3, '#fff2c0');      // gold at its tip
  // what is cut on it: thick to the height a man can reach, and above that nothing; unless the school has been
  for (let q = 0; q < 46; q++) { const hy = 70 + Math.round(wildHash(q, 1, 4301) * 76), hx = CX - 7 + Math.round(wildHash(q, 2, 4302) * 12), kind = q % 5; if (kind === 0) { R(hx, hy, 4, 1, SD); R(hx + 1, hy + 1, 1, 3, SD); } else if (kind === 1) { R(hx, hy, 1, 4, SD); R(hx + 2, hy, 1, 4, SD); } else if (kind === 2) { R(hx, hy, 3, 3, SD); R(hx + 1, hy + 1, 1, 1, S1); } else R(hx, hy, 2 + (q % 3), 1, '#857f70'); }
  for (let q = 0; q < 5; q++) R(CX - 4 + (q % 2) * 3, 46 + q * 5, 3, 1, 'rgba(109,104,88,.35)');
  if (f.marked && cutK > 0) { const my = 58; ctx.globalAlpha = cutK; R(CX - 5, my, 10, 1, '#e8e2d0'); R(CX - 5, my, 1, 7, '#e8e2d0'); R(CX + 4, my, 1, 7, '#e8e2d0'); R(CX - 5, my + 6, 10, 1, '#e8e2d0'); R(CX - 1, my + 2, 2, 3, '#e8e2d0'); ctx.globalAlpha = 1; }      // (pale, where it is new)
  for (let q = 0; q < 16; q++) R(CX - 10 + Math.round(wildHash(q, 3, 4303) * 18), 118 + Math.round(wildHash(q, 4, 4304) * 30), 2 + (q % 3), 1 + (q % 2), q % 2 ? '#8aa04a' : '#c9a23a');      // lichen, low down
  // ribbons tied round it by those who came asking
  for (const [ry, c, d] of [[112, '#c23b2e', 1], [96, '#f1ead8', -1], [126, '#4a6a8a', 1]]) { const wv = Math.round(Math.sin(T * 2.4 + ry) * (1 + gust * 3)), w = 20 + Math.round((ry - TOP) / 124 * 4); R(CX - Math.round(w / 2) - 1, ry, w + 2, 2, c); R(d > 0 ? CX + Math.round(w / 2) : CX - Math.round(w / 2) - 6 - wv, ry + 1, 6 + wv, 2, c); R(d > 0 ? CX + Math.round(w / 2) + 4 + wv : CX - Math.round(w / 2) - 6 - wv, ry + 3, 2, 5 + wv, shade(c, 0.85)); }
  // at its foot: the lamp, a jar, flowers, coins
  R(294, 146, 7, 4, '#8a6a3a'); R(296, 144 - fl, 3, 2 + fl, lit ? '#f5c04a' : '#c9a21e'); if (lit) E.fire(297, 142, 16);
  R(264, 148, 9, 10, '#b8703c'); R(264, 148, 9, 1, '#d08a54'); R(266, 146, 5, 2, '#8a5028'); R(326, 155, 5, 3, '#c23b2e'); R(312, 156, 3, 2, '#f2e6a0'); R(318, 155, 2, 2, '#e8a0c0'); for (const cx of [282, 288, 306, 336]) R(cx, 157 + (cx % 2) * 6, 2, 1, gold);
  E.stands();
  // ---- the turf before it ----
  landTurf(E, 166, turf);
  E.bare(() => { landCast(E, 288, 166, 24, 130); for (let i = 0; i < 52; i++) { const k = i / 52, px = Math.round(k * 236), py = Math.round(185 - k * 9 - Math.sin(k * Math.PI) * 3); R(px, py, 7, 3, 'rgba(168,152,104,.6)'); if (i % 3 === 0) R(px + 1, py + 3, 4, 1, 'rgba(90,80,50,.25)'); }      // (the way to it, worn by those who come)
    landBlob(R, 300, 176, 96, 8, mixHex(turf, '#a89868', 0.45)); landBlob(R, 300, 176, 78, 5, '#a89868'); for (let i = 0; i < 30; i++) R(220 + (i * 53) % 160, 171 + (i * 31) % 11, 3, 1, i % 2 ? '#94845a' : '#b8a878'); });      // (where the turf is worn by those who come)
  E.wetOn(166);
  if (E.snow > 0.03) { landSnow(E, 166, 24); ctx.globalAlpha = 0.72 * E.snow; R(260, 156, 80, 2, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // the old man who has come to ask: up and down, and stopping to look at it
  if (night < 0.7 && !cutting) people.push([169, () => { const u = (T * 0.03) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, near = nearTo(430, 178, 70), stop = Math.sin(T * 0.4) > 0.6, go = landGo(E, night, 0.7, near ? 430 : Math.round(404 + tri * 60)), ox = Math.round(go.x0 + (626 - go.x0) * go.k), d = go.k ? (go.out ? 1 : -1) : near ? (me.x > ox ? 1 : -1) : stop ? -1 : u < 0.5 ? 1 : -1; E.P(ox, 169, d, { tunic: '#d8c9a0', skin: '#c9a080', hair: '#8a8a8a', moving: go.k ? true : (!near && !stop), walk: T * 4, item: 'staff' }); }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { E.P(540, 177, -1, { tunic: '#a8261c', skin: TOWN_SKINS[1], hair: '#2a1c14', item: 'sword', on: soldierKit({ steel: '#c9a21e' }) }); E.P(562, 185, -1, { tunic: '#5a3a2a', skin: TOWN_SKINS[0], hair: '#3a2a1c', item: 'staff' }); E.P(580, 177, -1, { tunic: '#4a4a4a', skin: TOWN_SKINS[2], hair: '#1e1612', item: 'sword' }); }]);      // somebody's champion, come to be fought here
    else people.push([179, () => { E.P(560, 179, -1, townsman(2)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [40, 182], lanista: [100, 182],
    pose: (x, y, d, look) => { if (x === 323) { const hit = atIt && Math.sin(T * 5) > 0.2 ? 2 : 0; E.P(322, y - 37, d, Object.assign({ aloft: true, hand: [8 + hit, -38], on: P => P(10 + hit, -40, 4, 3, '#8f8a84') }, look)); if (hit) { R(303, y - 37 - 38, 2, 2, '#e8e2d0'); R(301, y - 37 - 34, 1, 1, '#e8e2d0'); } return; }      // (the one on his shoulders, with the chisel)
      E.P(x, y, d, Object.assign(x === 322 ? { hand: [5, -38], far: [-5, -38] } : Math.sin(T * 0.8 + x) > 0.5 ? { hand: [7, -32], face: 'up' } : {}, look)); },      // (the one who holds him up; and the rest, pointing)
    at: [[80, 181], [62, 187], [44, 181], [26, 188], [90, 189], [12, 184], [70, 174], [52, 173]], rest: null }));
  E.byDepth(people);
  landShown(E, NEEDLE.name, f);
} };

// =====================================================================================================
// THE UNFINISHED COLUMNS
// In the Quarry Hills: ordered for a temple that was never paid for. Three shafts of white marble lie where they
// stopped, on the rollers they were moving on; one was stood up, fluted, with the block left rough on it for the
// capital; and one is still in the bed of the rock, uncut. A mallet lies on a block, among the chips. One mason is
// still at it. The drums are the right height to throw a man over. And on the nearest of the fallen shafts a man stands
// with his arms folded: Statius, whom nobody has put on his back (the story 'column', in wilds.js). He is there until
// a man of the school beats him, and then he is in the school.
// =====================================================================================================
const COLUMNS = { name: $t('lands.COLUMNS.name.the_unfinished_columns') };
const COL_PAIRS = [[172, 178, 1], [190, 178, -1], [258, 185, 1], [276, 185, -1], [344, 178, 1], [362, 178, -1], [214, 187, 1], [232, 187, -1]];      // (who wrestles whom, and where)
function columnsFacts() {
  const sites = landSites(COLUMNS.name);
  const t = (wildMap().tales || {}).column || { step: 0 };
  return { used: landUsed(COLUMNS.name), ...landFolk(sites), t, stands: !t.done || t.end === 'stands' };
}
const COL_MAN = [306, 149];      // where Statius stands: on the top of the front shaft
LAND_SCENES[COLUMNS.name] = { key: 'land_columns', facts: columnsFacts,
  // the white ground before them
  walk: { top: 158, foot: 189, start: [80, 182],
    rest() { const sc = landOn(), now = sceneClock(); return sc && sc.wrestT !== undefined && (sc.wrestEnd === undefined || now < sc.wrestEnd) ? COL_PAIRS : null; } },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [60, 96, 150, 130] : [462, 132, 486, 172], at: f.errand.kind === 'errand_fight' ? [110, 178] : [446, 180], mark: f.errand.kind === 'errand_fight' ? [104, 88] : [474, 124], go: () => landMeet(f.errand) });
    if (f.stands) { const [sx, sy] = COL_MAN, who = f.t.step || f.t.tries || f.t.done ? $t('lands.spots.who.statius') : $t('lands.spots.who.the_man_on_the_column'), box = [sx - 13, sy - 42, sx + 13, sy + 1];
      if (f.tale) out.push({ id: 'tale', name: who === 'Statius' ? $t('lands.spots.name.speak_to_statius') : who, box, at: [sx - 26, 178], mark: [sx, sy - 46], go: () => landMeet(f.tale) });
      else out.push({ id: 'statius', name: who, box, at: [sx - 26, 178], look: f.t.done ? $t('lands.spots.look.on_the_shaft_his_arms_folded_he') : f.t.step ? $t('lands.spots.look.he_has_not_moved_he_is_looking') : $t('lands.spots.look.he_has_not_moved_he_looks_your') }); }
    out.push({ id: 'mason', name: $t('lands.spots.name.the_mason'), box: [536, 130, 562, 170], at: [522, 180], look: $t('lands.spots.look.he_was_the_youngest_of_forty') });
    out.push({ id: 'stood', name: $t('lands.spots.name.the_one_they_stood_up'), box: [428, 24, 466, 130], look: $t('lands.spots.look.to_see_how_it_would_look_fluted') });
    out.push({ id: 'shafts', name: $t('lands.spots.name.the_ones_that_lie'), box: [150, 126, 420, 148], at: [300, 178], look: $t('lands.spots.look.on_their_rollers_where_they') });
    out.push({ id: 'bed', name: $t('lands.spots.name.the_bed_of_the_rock'), box: [56, 98, 240, 124], look: $t('lands.spots.look.one_more_marked_out_and_half') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_columns = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = columnsFacts(), SE = E.season, night = sky.night;
  const turf = ['#a9a070', '#b0a468', '#a8965e', '#989070'][SE], turfL = '#c3ba8c', M0 = '#ffffff', M1 = '#f8f6ee', M2 = '#e8e4d8', M3 = '#d8d4c6', M4 = '#c4bfae', M5 = '#b8b2a0', Q1 = '#e2d9c0', Q2 = '#cfc5a8', Q3 = '#b9ae90', Q4 = '#9c9278', wood = '#6b4f2c', woodL = '#94703f';
  const { scn, me, nearTo } = landHere(COLUMNS.name);
  // what the place remembers while it is looked at: wrestling just begun (wrestT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.wrestT = T; scn.wrestEnd = undefined; } if (scn.wrestT !== undefined && scn.wrestEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.wrestT > 9) scn.wrestEnd = T + 10; } }
  if (scn) scn.usedWas = !!f.used;
  const day = night < 0.5;
  // ---- the hills, and the bed of rock with one still lying in it uncut ----
  R(0, 122, 590, 68, turf);
  for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * 0.013 + 0.5) * 7 + Math.sin(x * 0.05) * 2); landRise(E, x, 122 + h - 8, 11, turfL, shade(turfL, 1.1)); }
  for (let q = 0; q < 10; q++) { const bx = (q * 167 + 30) % 570, by = 128 + (q * 19) % 22; if (bx > 40 && bx < 480) continue; R(bx, by, 6, 3, q % 2 ? '#d2cbb6' : '#b3ac98'); R(bx, by, 4, 1, '#e8e4d8'); }
  landLea(E, 132, 170, { seed: 53, flowers: false });
  landAir(E, 122, { to: 170 });
  E.wet(122);
  landSnow(E, 122, 68);
  R(52, 96, 196, 34, Q2); R(52, 96, 196, 2, '#f1ead6'); R(52, 128, 196, 2, Q4); R(220, 98, 28, 30, Q3); for (let q = 0; q < 7; q++) R(64 + q * 28, 98, 1, 30, Q3); for (let q = 0; q < 12; q++) R(58 + (q * 37) % 180, 102 + (q * 11) % 22, 8, 1, q % 2 ? '#f1ead6' : Q3);
  R(84, 106, 132, 16, Q1); R(84, 106, 132, 2, M0); R(84, 120, 132, 2, Q3); for (let q = 0; q < 5; q++) R(104 + q * 24, 106, 1, 16, Q3); R(80, 104, 4, 20, Q4); R(216, 104, 4, 20, Q4); for (const wx2 of [96, 150, 200]) { R(wx2, 100, 3, 8, '#5a5a5a'); R(wx2, 100, 3, 1, '#8a8a8a'); }      // (marked out, half freed, and the wedges in)
  landBlob(R, 300, 166, 220, 6, 'rgba(232,226,208,.5)');
  // ---- the shafts that lie: each a round of marble, the light along the top of it, and its joints ----
  const shaft = (x, y, l, d) => { R(x - 2, y + d, l + 6, 2, 'rgba(0,0,0,.2)'); for (let q = 0; q < d; q++) { const k = q / (d - 1), c = k < 0.12 ? M0 : k < 0.3 ? M1 : k < 0.6 ? M2 : k < 0.82 ? M3 : M5; R(x, y + q, l, 1, c); } for (let q = 18; q < l; q += 34) { R(x + q, y, 1, d, M5); R(x + q + 1, y + 2, 1, d - 4, M1); } R(x - 3, y + 2, 3, d - 4, M4); R(x + l, y + 2, 3, d - 4, M5); landBlob(R, x + l + 1, y + Math.round(d / 2), 2, Math.round(d / 2) - 1, M3);
    for (let q = 0; q < 9; q++) R(x + 8 + (q * 41) % (l - 16), y + 4 + (q * 5) % (d - 8), 6, 1, 'rgba(184,178,160,.5)'); };
  const roller = (x, y) => { R(x, y, 14, 4, wood); R(x, y, 14, 1, woodL); R(x + 12, y + 1, 2, 3, '#4a3620'); };
  shaft(270, 122, 150, 16); shaft(150, 134, 190, 18); for (const rx of [180, 250, 310]) roller(rx, 152);
  // ---- the one they stood up: its flutes, and the block left rough for the capital ----
  R(424, 164, 46, 3, 'rgba(0,0,0,.2)'); landCast(E, 432, 164, 30, 150);
  E.stands(164, { deep: 6 });                      // (its base, back to where the ground begins)
  R(428, 156, 38, 8, M3); R(428, 156, 38, 2, M1); R(460, 158, 6, 6, M5);
  for (let q = 0; q < 118; q++) { const w = 26 + (q < 8 ? 2 : 0), x = 447 - Math.round(w / 2); R(x, 38 + q, w, 1, M2); R(x, 38 + q, 3, 1, M1); R(x + w - 6, 38 + q, 6, 1, M5); } for (const fx of [439, 444, 449, 454]) R(fx, 42, 1, 112, M4); for (const fx of [441, 446, 451]) R(fx, 42, 1, 112, M1);
  R(428, 22, 38, 16, M2); R(428, 22, 38, 2, M0); R(458, 24, 8, 14, M5); for (let q = 0; q < 9; q++) R(430 + (q * 13) % 32, 25 + (q * 7) % 11, 4, 2, q % 2 ? M4 : M1); R(426, 26, 3, 8, M3); R(466, 30, 3, 6, M5);
  E.stands();
  // the front shaft, on its rollers (it lies across the back of the ground, and nobody is behind it; each roller stands before it)
  E.stands(168, { deep: 10 }); shaft(196, 148, 226, 20); for (const rx of [216, 290, 364]) { E.stands(172); roller(rx, 168); } E.stands();
  // a block, a mallet left on it, and chips
  R(488, 165, 46, 2, 'rgba(0,0,0,.2)'); E.stands(165, { deep: 7 }); R(490, 146, 42, 19, M2); R(490, 146, 42, 2, M0); R(524, 148, 8, 17, M5); R(498, 140, 8, 6, '#8f8a84'); R(498, 140, 8, 1, '#b8b4ac'); R(505, 142, 14, 2, wood); E.stands();
  E.bare(() => { for (let q = 0; q < 34; q++) { const cx = 150 + Math.round(wildHash(q, 1, 4401) * 400), cy = 166 + Math.round(wildHash(q, 2, 4402) * 5); R(cx, cy, 2 + (q % 3), 1 + (q % 2), q % 2 ? M1 : M4); } });
  // ---- the white ground ----
  R(0, 170, 590, 20, '#ddd5bd'); landFringe(E, 170, '#cfc7ae', 5); for (let i = 0; i < 130; i++) R((i * 97 + 13) % 588, 172 + Math.round(wildHash(i, 8, 17) * 16), 3, 1, i % 3 ? '#cfc7ae' : M1);
  landFoot(E, 170);
  E.wetOn(170);
  if (E.snow > 0.03) { landSnow(E, 170, 20); ctx.globalAlpha = 0.72 * E.snow; ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // after dark he is sat by a small fire of his own, his back to the block
  if (night > 0.3) people.push([171, () => landFaint(E, landAfter(night, 0.3), () => { landSitter(R, 549, 170, -1, { staff: 1, tunic: '#7a6a4a', skin: TOWN_SKINS[1], hair: '#8a8478', turn: false }); for (let q = 0; q < 6; q++) { const an = q / 6 * Math.PI * 2; R(Math.round(526 + Math.cos(an) * 6), Math.round(170 + Math.sin(an) * 2), 3, 2, '#8a8474'); } R(522, 169, 9, 2, '#3a2a1c'); E.flame(526, 170, 5); E.fire(526, 166, 22); })]);
  // one mason still at it: his chisel, his mallet, and the dust of it
  if (day) people.push([170, () => landFaint(E, landBy(night, 0.5), () => { const near = nearTo(549, 180, 60), sw = (T * 0.7) % 1, hit = !near && sw >= 0.5 && sw < 0.72; E.P(549, 170, near && me.x > 549 ? 1 : -1, Object.assign({ staff: 1, tunic: '#7a6a4a', skin: TOWN_SKINS[1], hair: '#8a8478' }, near ? {} : { item: 'hammer', swing: sw, hit: [9, -14], tongs: 17, tap: true })); if (!near) { if (hit) { R(531, 152, 2, 2, M0); R(527, 155, 1, 1, M1); } for (let q = 0; q < 2; q++) { const u = (T * 0.2 + q / 2) % 1; ctx.globalAlpha = 0.3 * (1 - u); R(528 + q * 4 + Math.sin(u * 4) * 2, 150 - u * 16, 4, 3, '#f4f0e4'); } ctx.globalAlpha = 1; } })]);
  // Statius, on the front shaft: his arms folded, turning only his head to whoever comes
  if (f.stands) people.push([168.5, () => { const [sx, sy] = COL_MAN, d = me && me.x < sx - 4 ? -1 : 1; R(sx - 6, sy, 12, 1, 'rgba(0,0,0,.22)'); E.P(sx, sy, d, Object.assign({ staff: 1, tunic: '#b9b2a2', on: (P, A) => { A(-4, -22, 8, 2, COLUMN_LOOK.skin); A(-4, -20, 8, 1, shade(COLUMN_LOOK.skin, 0.8)); } }, COLUMN_LOOK)); }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([131, () => { E.P(86, 128, 1, { tunic: '#4a4a4a', skin: TOWN_SKINS[2], hair: '#1e1612', item: 'sword' }); E.P(110, 130, 1, { tunic: '#5a3a2a', skin: TOWN_SKINS[0], hair: '#3a2a1c', item: 'staff' }); E.P(134, 128, 1, { tunic: '#6a5a3a', skin: TOWN_SKINS[1], hair: '#2a1c14', item: 'sword' }); }]);      // men up on the bed of the rock, who have been watching the road
    else people.push([171, () => { E.P(474, 171, -1, Object.assign(townsman(3), landTablet())); }]);
  }
  // the school: and, wrestling, each man with his hands on another, one of each pair going over
  people.push(...landParty(E, { from: 0, mule: [28, 182], lanista: [80, 182],
    pose: (x, y, d, look) => { const pair = Math.floor(COL_PAIRS.findIndex(p => p[0] === x && p[1] === y) / 2), ph = T * 1.3 + pair * 2.1, s = Math.sin(ph), win = (Math.floor(ph / Math.PI) + pair) % 2 === 0 ? 1 : -1, losing = d !== win, thrown = losing && Math.abs(s) > 0.75;
      if (thrown) { landLier(R, x + d * 2, y, -d, look); return; }      // (over, and on his back)
      const lean = Math.round(s * 2) * d; E.P(x + d * 3 + lean, y, d, Object.assign(!losing && Math.abs(s) > 0.75 ? { face: 'down' } : { hand: [9, -27], far: [9, -22] }, look)); },      // (both hands on the other; and, once he is down, stood over him)
    at: [[60, 181], [44, 187], [28, 181], [12, 188], [70, 189], [4, 184], [52, 176], [36, 175]], rest: null }));
  E.byDepth(people);
  landShown(E, COLUMNS.name, f);
} };

// =====================================================================================================
// THE FALLEN COLOSSUS
// In the Long Meadows: an emperor, some say. The head stands in the grass to its chin, as big as a hut: the curls
// of its hair, a brow, a nose, the line of a mouth, and a crack through all of it. A length of the robe lies
// beside it with its folds, and a hand, the fingers as long as a man; and at the far end the plinth it stood on,
// with its feet still on it. Lichen, grass coming over it, sheep grazing round, a lizard on its brow. A school
// can drill for a day between the fingers. It puts things in proportion.
// =====================================================================================================
const COLOSSUS = { name: $t('lands.COLOSSUS.name.the_fallen_colossus') };
const COLOSSUS_DRILL = [[224, 178, 1], [246, 178, -1], [300, 185, 1], [322, 185, -1], [372, 178, 1], [394, 178, -1], [262, 188, 1], [284, 188, -1]];      // (who drills against whom, and where)
function colossusFacts() {
  const sites = landSites(COLOSSUS.name), S = G.dynasty && G.dynasty.saga;
  return { used: landUsed(COLOSSUS.name), vault: sites.find(s => s.kind === 'vault') || null, dug: !!S && S.ch >= 10, ...landFolk(sites) };      // (vault: the way down to the cellar under it, of the main story, saga.js; dug: it has been dug open)
}
LAND_SCENES[COLOSSUS.name] = { key: 'land_colossus', facts: colossusFacts,
  // the grass before it
  walk: { top: 154, foot: 189, start: [40, 182],
    rest() { const sc = landOn(), now = sceneClock(); return sc && sc.drillT !== undefined && (sc.drillEnd === undefined || now < sc.drillEnd) ? COLOSSUS_DRILL : null; } },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [470, 130, 560, 168] : [520, 130, 544, 170], at: f.errand.kind === 'errand_fight' ? [456, 180] : [508, 180], mark: f.errand.kind === 'errand_fight' ? [514, 122] : [532, 122], go: () => landMeet(f.errand) });
    out.push({ id: 'head', name: $t('lands.spots.name.the_head'), box: [72, 52, 200, 150], at: [136, 178], look: $t('lands.spots.look.an_emperor_some_say_which_one') });
    if (f.vault) out.push({ id: 'vault', name: $t('lands.spots.name.the_way_down_between_the_fingers'), box: [380, 140, 426, 166], at: [402, 178], mark: [404, 132], go: () => landMeet(f.vault) });
    else if (f.dug) out.push({ id: 'dug', name: $t('lands.spots.name.the_hole_between_the_fingers'), box: [380, 146, 426, 166], at: [402, 178], look: $t('lands.spots.look.where_glycon_buried_his_account') });
    out.push({ id: 'hand', name: $t('lands.spots.name.the_hand'), box: [352, 112, 420, 166], at: [386, 178], look: $t('lands.spots.look.open_palm_up_as_if_it_had_been') });
    out.push({ id: 'robe', name: $t('lands.spots.name.the_folds_of_the_robe'), box: [244, 108, 350, 166], at: [296, 178], look: $t('lands.spots.look.cut_to_look_like_wool_and_the') });
    out.push({ id: 'feet', name: $t('lands.spots.name.its_feet_still_on_the_plinth'), box: [452, 54, 560, 110], look: $t('lands.spots.look.sandalled_to_the_ankle_and_above') });
    out.push({ id: 'shin', name: $t('lands.spots.name.a_length_of_the_shin'), box: [404, 140, 450, 168], at: [426, 178], look: $t('lands.spots.look.hollow_and_green_inside_the_legs') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_colossus = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = colossusFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const grass = ['#86b050', '#8ea84a', '#96924a', '#80845c'][SE], grassD = shade(grass, 0.82), grassL = shade(grass, 1.15), S1 = '#c9c3ae', SL = '#e4dfcd', S2 = '#d8d2c0', S3 = '#b5af9b', S4 = '#a8a290', S5 = '#8f8a78', SD = '#6d6858', LI = ['#9aa85a', '#c9b860', '#7a8a4a'], gr = '#6f9a48';
  const { scn, me, nearTo } = landHere(COLOSSUS.name);
  // what the place remembers while it is looked at: a day's drill just begun (drillT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.drillT = T; scn.drillEnd = undefined; } if (scn.drillT !== undefined && scn.drillEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.drillT > 9) scn.drillEnd = T + 12; } }
  if (scn) scn.usedWas = !!f.used;
  const drilling = !!scn && scn.drillT !== undefined && (scn.drillEnd === undefined || T < scn.drillEnd), day = night < 0.5;
  // ---- the meadows ----
  R(0, 122, 590, 68, grass);
  for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * 0.015) * 3); R(x, 122 + h - 3, 4, 5, grassL); }
  for (let i = 0; i < 60; i++) { const gx = (i * 197 + 5) % 586, gy = 130 + Math.round(wildHash(i, 9, 34) * 33), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, grassD); R(gx + 2 + sw, gy - 5, 1, 6, grassL); }
  if (SE !== 3) for (let i = 0; i < 90; i++) { const fx = Math.round(wildHash(i, 1, 4501) * 586), fy = 128 + Math.round(wildHash(i, 2, 4502) * 36); R(fx, fy, 2, 2, ['#f2e6a0', '#f4f4f0', '#e8a0c0'][i % 3]); }
  landAir(E, 122, { to: 168 });
  E.wet(122);
  landSnow(E, 122, 68);
  // ---- the plinth it stood on, and its feet, still on it ----
  // (each piece of it stands at its own foot and goes back as far as the ground does: nobody is behind any of them)
  R(446, 164, 136, 3, 'rgba(0,0,0,.2)'); E.stands(164, { deep: 10 }); R(450, 108, 126, 56, S3); R(450, 108, 126, 3, SL); R(558, 110, 18, 54, S5); R(444, 156, 138, 8, S4); R(444, 156, 138, 2, S2); R(446, 104, 134, 5, S2); R(446, 104, 134, 1, SL);
  R(472, 126, 78, 22, S4); for (let q = 0; q < 9; q++) R(476 + q * 8, 130 + (q % 3) * 5, 5, 2, S5);                                                                 // (where what was written has been cut away)
  for (const [fx, fh] of [[464, 46], [512, 32]]) { R(fx, 104 - fh, 34, fh, S1); R(fx, 104 - fh, 5, fh, SL); R(fx + 26, 104 - fh, 8, fh, S5); R(fx - 4, 92, 46, 12, S1); R(fx - 4, 92, 46, 2, SL); R(fx - 4, 102, 46, 2, S5); for (let q = 0; q < 4; q++) R(fx - 2 + q * 5, 96, 1, 8, S5); R(fx, 104 - fh, 34, 3, S5); for (let q = 0; q < 3; q++) R(fx, 86 - q * 9, 34, 2, S4); }      // sandalled, to the ankle; and above that, the break
  // ---- the head, in the grass to its chin ----
  const HX = 72, HY = 52, HW = 128, HH = 112;
  R(HX - 4, 164, HW + 14, 3, 'rgba(0,0,0,.22)'); E.stands(164, { deep: 10 });
  for (let q = 0; q < HH; q++) { const k = q / HH, inset = Math.round(k < 0.14 ? (0.14 - k) * 120 : k > 0.8 ? (k - 0.8) * 70 : 0); R(HX + inset, HY + q, HW - inset * 2, 1, S1); R(HX + inset, HY + q, 8, 1, SL); R(HX + HW - inset - 22, HY + q, 22, 1, S3); R(HX + HW - inset - 8, HY + q, 8, 1, S5); }
  R(HX + 12, HY - 4, HW - 24, 16, S3); R(HX + 16, HY - 6, HW - 32, 3, S2); landBlob(R, HX + 10, HY + 10, 10, 12, S3); landBlob(R, HX + HW - 10, HY + 10, 10, 12, S5); for (let q = 0; q < 9; q++) { const cx = HX + 6 + q * 14; landBlob(R, cx + 6, HY + 4 + (q % 2) * 4, 9, 8, q % 2 ? S3 : S4); R(cx, HY - 2 + (q % 2) * 4, 12, 2, S2); R(cx + 4, HY + 4 + (q % 2) * 4, 4, 4, S5); } R(HX + 2, HY + 14, HW - 4, 3, S3);      // the curls of its hair
  R(HX + 18, HY + 30, 84, 6, S5); R(HX + 18, HY + 28, 84, 2, SL);                                                                                                // the brow
  for (const ex of [28, 76]) { R(HX + ex, HY + 38, 24, 9, SD); R(HX + ex, HY + 38, 24, 2, '#4a463c'); R(HX + ex + 2, HY + 46, 20, 2, S2); R(HX + ex + 8, HY + 40, 8, 5, S5); }      // the eyes: and nothing in them
  R(HX + 56, HY + 36, 14, 34, S3); R(HX + 56, HY + 36, 3, 34, SL); R(HX + 66, HY + 38, 4, 32, S5); R(HX + 50, HY + 68, 26, 5, S5); R(HX + 52, HY + 66, 22, 2, S2);      // the nose
  R(HX + 36, HY + 84, 54, 4, SD); R(HX + 40, HY + 88, 46, 2, S2); R(HX + 44, HY + 94, 38, 3, S4);                                                                 // the line of the mouth
  for (let q = 0; q < 86; q++) { const cx = HX + 82 + Math.round(Math.sin(q * 0.23) * 4) + Math.round(q * 0.16); R(cx, HY + 8 + q, 2 + (q % 9 === 0 ? 2 : 0), 1, '#3a362c'); if (q % 13 === 0) R(cx + 2, HY + 8 + q, 6, 1, '#3a362c'); }      // a crack through the face
  for (let q = 0; q < 40; q++) { const lx = HX + 4 + Math.round(wildHash(q, 3, 4503) * (HW - 12)), ly = HY + 6 + Math.round(wildHash(q, 4, 4504) * (HH - 12)); R(lx, ly, 3 + (q % 3) * 2, 2, SE === 3 ? '#8a8a6a' : LI[q % 3]); }      // lichen
  // a lizard on its brow, that goes into the crack
  if (day && SE !== 3 && !(wx.rain > 0.3)) landFaint(E, landBy(night, 0.5), () => { { const lz = Math.floor(T * 0.4) % 3, hid = nearTo(136, 178, 50); if (!hid) { R(HX + 22 + lz * 14, HY + 25, 8, 2, '#5f8f3a'); R(HX + 30 + lz * 14, HY + 24, 3, 2, '#7aa84a'); R(HX + 18 + lz * 14, HY + 26, 4, 1, '#5f8f3a'); } } });
  // ---- a drum of the neck; the folds of the robe; and the hand ----
  R(212, 165, 34, 2, 'rgba(0,0,0,.2)'); E.stands(165, { deep: 11 }); R(214, 136, 30, 29, S1); R(214, 136, 30, 3, SL); R(236, 139, 8, 26, S5); for (let q = 0; q < 3; q++) R(216, 144 + q * 7, 26, 1, S4);
  R(248, 165, 180, 3, 'rgba(0,0,0,.2)'); E.stands(166, { deep: 12 }); R(250, 112, 106, 54, S1); R(250, 112, 106, 3, SL); R(250, 162, 106, 4, S5);
  for (let q = 0; q < 8; q++) { const fx = 256 + q * 13, bend = Math.round(Math.sin(q * 0.9) * 4); for (let r = 0; r < 46; r += 2) R(fx + Math.round(Math.sin(r * 0.08 + q) * 3) + bend, 116 + r, 3, 2, S5); for (let r = 0; r < 46; r += 2) R(fx + 3 + Math.round(Math.sin(r * 0.08 + q) * 3) + bend, 116 + r, 2, 2, S2); }      // the folds, cut to look like wool
  R(352, 126, 28, 40, S1); R(352, 126, 28, 3, SL); R(352, 126, 4, 40, S2);                                                                                         // the palm
  for (let q = 0; q < 4; q++) { const fy = 126 + q * 10, fl = 44 - Math.abs(q - 1) * 6; R(380, fy, fl, 8, S1); R(380, fy, fl, 2, SL); R(380, fy + 6, fl, 2, S5); R(380 + Math.round(fl * 0.45), fy, 1, 8, S4); R(380 + Math.round(fl * 0.75), fy, 1, 8, S4); R(380 + fl - 5, fy + 1, 5, 4, S2); } R(356, 116, 22, 10, S1); R(356, 116, 22, 2, SL); R(372, 110, 8, 8, S3);      // the fingers, each as long as a man; and the thumb
  if (f.dug) { R(382, 152, 34, 4, '#1a1612'); R(384, 151, 28, 1, '#2e2a24'); R(386, 156, 24, 1, '#3a342c'); R(382, 152, 1, 4, S5); R(388, 153, 6, 1, '#3a342c'); }      // (the hole dug down between two of them, to the stair under the statue: saga.js)
  for (let q = 0; q < 26; q++) { const lx = 252 + Math.round(wildHash(q, 5, 4505) * 164), ly = 116 + Math.round(wildHash(q, 6, 4506) * 44); R(lx, ly, 3 + (q % 3) * 2, 2, SE === 3 ? '#8a8a6a' : LI[q % 3]); }
  // a length of the shin, hollow, and green inside
  R(404, 166, 48, 2, 'rgba(0,0,0,.2)'); E.stands(166, { deep: 12 }); R(406, 144, 44, 22, S1); R(406, 144, 44, 3, SL); R(406, 163, 44, 3, S5); landBlob(R, 450, 155, 6, 10, S3); landBlob(R, 451, 155, 4, 7, '#3a5a4a'); landBlob(R, 452, 156, 2, 4, '#1c2a24'); E.stands();
  // the grass coming over all of it (before whoever is behind it, and walked through)
  E.stands(167, { open: true }); for (const [gx, gw] of [[76, 26], [150, 30], [216, 22], [262, 40], [330, 30], [410, 26], [452, 36], [540, 30]]) for (let q = 0; q < gw; q += 3) { const sw = Math.round(Math.sin(T * 1.5 + gx + q) * (0.4 + gust * 2)); R(gx + q, 160 - (q % 5), 1, 7 + (q % 5), SE === 3 ? '#8a8a5a' : gr); R(gx + q + 1 + sw, 157 - (q % 4), 1, 9, SE === 3 ? '#a0a070' : '#86b058'); } E.stands();
  // butterflies
  if ((day && SE !== 3) && !(wx.rain > 0.3)) landFaint(E, landBy(night, 0.5), () => { for (let q = 0; q < 2; q++) { const an = T * 1.6 + q * 3, bx = 300 + Math.cos(an * 0.5) * 60, by = 100 + Math.sin(an * 0.7) * 16, fl = Math.sin(T * 12 + q) > 0; R(bx, by, 1, 2, '#3a2a1c'); R(bx - (fl ? 2 : 1), by, fl ? 2 : 1, 2, q ? '#f4f4f0' : '#e8c040'); R(bx + 1, by, fl ? 2 : 1, 2, q ? '#f4f4f0' : '#e8c040'); } });
  // ---- the grass before it ----
  R(0, 168, 590, 22, grass); landFringe(E, 168, grassD, 4); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 171 + Math.round(wildHash(i, 8, 18) * 17), 3, 1, i % 3 ? grassD : grassL);
  if (drilling || f.used) E.bare(() => landBlob(R, 310, 180, 110, 6, shade(grass, 0.88)));      // (the grass trodden by the drill)
  if (f.dug) E.bare(() => { landBlob(R, 404, 172, 24, 4, '#6a5a44'); landBlob(R, 402, 171, 16, 3, '#85725a'); landBlob(R, 400, 170, 8, 1, '#9a8668'); for (let q = 0; q < 6; q++) R(390 + q * 5, 172 + (q % 2), 2, 1, '#4a3c2c'); });      // (the spoil thrown out of it)
  landFoot(E, 168);
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; R(HX + 16, HY - 4, HW - 32, 4, '#eef3f9'); R(446, 102, 134, 3, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // sheep grazing round it: out of the way, when there is drilling
  if (day && !drilling) [[250, 178, 1], [424, 184, -1], [540, 176, -1]].forEach(([sx, sy, d], i) => people.push([sy, () => landFaint(E, landBy(night, 0.5), () => { const off = nearTo(sx, sy, 24); E.animal('sheep', off ? sx + d * 14 : sx, sy, d, { seed: i + 30, graze: !off && landGrazes(T, i + 30), open: true }); }), { open: true }]));      // (they start out of his way, and are walked among)
  else if (day) people.push([150, () => landFaint(E, landBy(night, 0.5), () => { E.animal('sheep', 566, 150, -1, { seed: 31, graze: landGrazes(T, 31) }); E.animal('sheep', 546, 146, 1, { seed: 32, graze: landGrazes(T, 32) }); })]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([169, () => landBand(E, [[486, 168], [512, 169], [538, 168]])]);
    else people.push([169, () => { E.P(532, 169, -1, townsman(4)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [10, 182], lanista: [40, 182],
    pose: (x, y, d, look) => landSpar(E, x, y, d, look, x * 0.37),      // (at their drill, in pairs)
    at: [[26, 181], [14, 187], [4, 181], [34, 188], [20, 175], [8, 174], [44, 189], [2, 188]], rest: null }));
  E.byDepth(people);
  landShown(E, COLOSSUS.name, f);
} };

// =====================================================================================================
// THE BARROW OF KINGS
// On the Barrow Downs: a hill that was made. It rises out of the down in the down's own greens, in bands, with
// daisies on it and one stone set up on its crown; a kerb of stones round its foot; and in the face of it the door:
// two door-stones and a lintel, cut all over, and the dark between them. Flags are laid up to it, and jars left.
// Four stones stand along the way in. Whoever lies here was buried with his horses. A warden keeps it, and after
// dark there is a light in the door that is not a lamp. It does no harm to be civil: wine is poured.
// =====================================================================================================
const BARROW = { name: $t('lands.BARROW.name.the_barrow_of_kings') };
const BARROW_STAND = [[278, 172, 1], [232, 178, 1], [250, 186, 1], [214, 186, 1], [352, 178, -1], [370, 186, -1], [334, 186, -1], [388, 179, -1]];      // (one man at the door with the jar, and the rest stood back either side)
function barrowFacts() {
  const sites = landSites(BARROW.name);
  return { used: landUsed(BARROW.name), ...landFolk(sites) };
}
LAND_SCENES[BARROW.name] = { key: 'land_barrow', facts: barrowFacts,
  // the forecourt, worn pale
  walk: { top: 156, foot: 189, start: [70, 182],
    rest() { const sc = landOn(), now = sceneClock(); return sc && sc.pourT !== undefined && (sc.pourEnd === undefined || now < sc.pourEnd) ? BARROW_STAND : null; } },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [500, 132, 590, 189] : [542, 138, 566, 182], at: f.errand.kind === 'errand_fight' ? [486, 182] : [530, 182], mark: f.errand.kind === 'errand_fight' ? [540, 124] : [554, 132], go: () => landMeet(f.errand) });
    out.push({ id: 'door', name: $t('lands.spots.name.the_door'), box: [276, 116, 324, 166], at: [300, 176], look: $t('lands.spots.look.two_stones_and_a_lintel_cut_with') });
    out.push({ id: 'crown', name: $t('lands.spots.name.the_stone_on_the_crown'), box: [290, 26, 310, 56], look: $t('lands.spots.look.one_stone_set_up_where_the_whole') });
    out.push({ id: 'warden', name: $t('lands.spots.name.the_warden'), box: [150, 130, 200, 170], at: [176, 180], look: $t('lands.spots.look.his_people_have_kept_it_since') });
    out.push({ id: 'jars', name: $t('lands.spots.name.what_is_left_at_the_door'), box: [252, 152, 276, 168], at: [262, 176], look: $t('lands.spots.look.jars_with_the_wine_long_dried_in') });
    out.push({ id: 'way', name: $t('lands.spots.name.the_stones_along_the_way_in'), box: [90, 136, 150, 168], at: [120, 180], look: $t('lands.spots.look.four_of_them_two_and_two_each') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_barrow = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = barrowFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const turf = ['#86a04c', '#8e9a48', '#92884a', '#7e805c'][SE], turfD = shade(turf, 0.82), turfL = shade(turf, 1.14), G1 = ['#6c9246', '#74903f', '#8a8440', '#70745a'][SE], G2 = ['#648a40', '#6c883a', '#827c3a', '#686c52'][SE], GL = ['#86ac58', '#8eaa52', '#a49c52', '#868a6c'][SE], GD = ['#4f7434', '#557230', '#686230', '#525642'][SE], S1 = '#a8a290', SL = '#cfc9b6', SD = '#6d6858', S2 = '#b8b2a0', S3 = '#8f8876';
  const { scn, me, nearTo } = landHere(BARROW.name);
  // what the place remembers while it is looked at: wine just to be poured (pourT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.pourT = T; scn.pourEnd = undefined; } if (scn.pourT !== undefined && scn.pourEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.pourT > 9) scn.pourEnd = T + 8; } }
  if (scn) scn.usedWas = !!f.used;
  const pouring = !!scn && scn.pourT !== undefined && (scn.pourEnd === undefined || T < scn.pourEnd), atIt = pouring && scn.pourEnd !== undefined, lit = night > 0.45, pu = 0.5 + 0.5 * Math.sin(T * 1.2);
  // ---- the downs ----
  R(0, 122, 590, 68, turf);
  for (let b = 0; b < 3; b++) { const by = 126 + b * 8; for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * 0.018 + b * 2.4) * 3); R(x, by + h, 4, 1, b % 2 ? turfD : turfL); } }
  for (const [bx, bw] of [[60, 30], [540, 26]]) { landBlob(R, bx, 124, bw, 5, landWhite(E, turfD)); R(bx - bw + 8, 120, bw * 1.4, 1, landWhite(E, turfL)); }                                    // lesser barrows, on the skyline
  landAir(E, 122, { to: 168 });
  E.wet(122);
  landSnow(E, 122, 68);
  // ---- the whole hill of it ----
  const CX = 300, RX = 236, RY = 118, FOOT = 164;
  E.stands(FOOT, { deep: 8 });      // (the hill fills the back of the ground from its foot: nobody stands in it, nor in at its door)
  R(CX - RX - 8, FOOT, RX * 2 + 16, 3, 'rgba(0,0,0,.18)');
  for (let dy = -RY; dy <= 0; dy++) { const w = Math.round(RX * Math.sqrt(1 - (dy * dy) / (RY * RY))), jl = Math.round(wildHash(dy + 200, 1, 4601) * 4), jr = Math.round(wildHash(dy + 200, 2, 4602) * 4), y = FOOT + dy;
    const k = -dy / RY, lw = Math.round(w * (0.3 + 0.34 * k) + (wildHash(dy + 300, 5, 4605) - 0.5) * 8), dw = Math.max(1, Math.round(w * (0.3 - 0.1 * k) + (wildHash(dy + 300, 6, 4606) - 0.5) * 8)), mw = Math.max(1, Math.round(w * 0.16 + (wildHash(dy + 300, 7, 4607) - 0.5) * 8));
    R(CX - w - jl, y, w * 2 + jl + jr, 1, G1); if (dy < -12) R(sun > 0 ? CX - w + 5 : CX + w - 5 - lw, y, lw, 1, GL);      // the light on the side the sun is, wider toward the crown: its edge ragged, as grass is
    R(sun > 0 ? CX + w - dw - mw : CX - w - jl + dw, y, mw, 1, G2); R(sun > 0 ? CX + w - dw : CX - w - jl, y, dw + (sun > 0 ? jr : jl), 1, GD); }      // and the shade down its far shoulder, going into it by a tone between
  for (let q = 0; q < 170; q++) { const a = wildHash(q, 5, 4608) * Math.PI, rr = Math.sqrt(wildHash(q, 6, 4609)), fx = Math.round(CX + Math.cos(a) * RX * rr * 0.95), fy = Math.round(FOOT - Math.sin(a) * RY * rr * 0.95); R(fx, fy, 2 + (q % 3), 1, q % 2 ? 'rgba(30,50,16,.2)' : 'rgba(240,250,190,.16)'); }      // the grass of it, lighter and darker
  for (let q = 0; q < 110; q++) { const a = wildHash(q, 3, 4603) * Math.PI, rr = Math.sqrt(wildHash(q, 4, 4604)), fx = Math.round(CX + Math.cos(a) * RX * rr * 0.94), fy = Math.round(FOOT - Math.sin(a) * RY * rr * 0.94); if (Math.abs(fx - CX) < 40 && fy > 108) continue; R(fx, fy, 2, 2, SE > 1 ? GL : q % 3 ? '#f4f4f0' : '#f2e6a0'); if (SE < 2 && q % 3 === 0) R(fx, fy, 1, 1, '#e8c040'); }      // daisies on it (while there are any: after them only the paler tufts)
  for (let q = 0; q < 26; q++) { const gx = CX - RX + 20 + q * 17, sw = Math.round(Math.sin(T * 1.4 + q) * (0.5 + gust * 2)), top = FOOT - Math.round(RY * Math.sqrt(Math.max(0, 1 - Math.pow((gx - CX) / RX, 2)))); R(gx + sw, top - 4, 1, 5, GL); }
  if (E.snow > 0.03) { ctx.globalAlpha = 0.72 * E.snow; for (let dy = -RY; dy <= 0; dy++) { const w = Math.round(RX * Math.sqrt(1 - (dy * dy) / (RY * RY))); R(CX - w, FOOT + dy, w * 2, 1, '#eef3f9'); R(sun > 0 ? CX + w - Math.max(1, Math.round(w * 0.3)) : CX - w, FOOT + dy, Math.max(1, Math.round(w * 0.3)), 1, 'rgba(150,170,200,.35)'); } ctx.globalAlpha = 1; }      // (the whole hill of it white, and blue down its far shoulder)
  // one stone set up on the crown of it
  R(292, 28, 16, 22, S1); R(292, 28, 3, 22, SL); R(303, 30, 5, 20, SD); R(294, 24, 12, 4, S1); R(296, 22, 8, 2, SE === 3 ? '#7a8060' : '#8aa04a'); R(290, 50, 22, 2, 'rgba(0,0,0,.2)');
  // the kerb of stones round its foot
  for (let q = 0; q < 40; q++) { const kx = CX - RX + 4 + q * 12; if (kx > 236 && kx < 356) continue; R(kx, 158 + (q % 2), 10, 7 - (q % 2), q % 2 ? S1 : S2); R(kx, 158 + (q % 2), 10, 1, SL); R(kx + 8, 159 + (q % 2), 2, 5, SD); }
  // ---- the door: two door-stones and a lintel, and what is cut on them ----
  R(266, 108, 68, 14, S1); R(266, 108, 68, 2, SL); R(266, 120, 68, 2, SD); R(326, 110, 8, 12, S3);                                                              // the lintel
  for (const [dx, sh] of [[268, 0], [318, 1]]) { R(dx, 122, 14, 42, sh ? S3 : S1); R(dx, 122, 3, 42, SL); R(dx + 10, 122, 4, 42, SD); }
  R(282, 122, 36, 42, '#14110e'); R(282, 122, 36, 3, '#000000');
  if (lit) { ctx.globalAlpha = 0.3 + pu * 0.4; R(284, 126, 32, 38, '#a8c8ff'); ctx.globalAlpha = 0.06 + pu * 0.06; landBlob(R, 300, 150, 70, 30, '#96beff'); ctx.globalAlpha = 1; }      // (after dark: a light in it that is not a lamp)
  for (let q = 0; q < 5; q++) { const hx = 272 + q * 12; R(hx, 112, 6, 3, SD); R(hx + 5, 111, 2, 2, SD); R(hx + 1, 115, 1, 3, SD); R(hx + 4, 115, 1, 3, SD); }                // running horses, on the lintel
  for (const dx of [271, 321]) for (let q = 0; q < 4; q++) { R(dx, 128 + q * 9, 7, 1, SD); R(dx, 134 + q * 9, 7, 1, SD); R(dx, 128 + q * 9, 1, 7, SD); R(dx + 6, 128 + q * 9, 1, 7, SD); R(dx + 3, 131 + q * 9, 1, 1, SD); }      // rings, down the door-stones
  for (let q = 0; q < 10; q++) R(270 + (q * 13) % 60, 110 + (q * 7) % 50, 3, 2, SE === 3 ? '#7a8060' : q % 2 ? '#8aa04a' : '#c9a23a');
  E.stands();
  // flags laid up to the door, and jars left there
  E.bare(() => { for (const [sx, sy, sw] of [[282, 164, 36], [276, 168, 48]]) { R(sx, sy, sw, 3, S2); R(sx, sy, sw, 1, '#d8d2c0'); for (let q = 12; q < sw; q += 12) R(sx + q, sy, 1, 3, S3); } });
  E.stands(164); for (const jx of [254, 264, 336]) { R(jx, 155, 8, 10, '#b8703c'); R(jx, 155, 2, 10, '#d08a54'); R(jx + 2, 152, 4, 3, '#8a5028'); } R(344, 160, 9, 5, '#b8703c'); R(352, 161, 3, 3, '#8a5028'); E.stands();
  // ---- the forecourt, and the four stones along the way in ----
  R(0, 168, 590, 22, turf); landFringe(E, 168, turfD, 4); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 171 + Math.round(wildHash(i, 8, 18) * 17), 3, 1, i % 3 ? turfD : turfL);
  landBlob(R, 290, 178, 200, 7, 'rgba(196,188,166,.5)');
  if (scn && scn.pourT !== undefined && (atIt || !pouring)) { landBlob(R, 300, 169, 12, 2, '#5a1a2a'); R(292, 168, 12, 1, '#7a2a3a'); }                                // (wine, on the threshold)
  landFoot(E, 168);
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; for (let dy = -RY; dy <= -RY + 40; dy++) { const w = Math.round(RX * Math.sqrt(1 - (dy * dy) / (RY * RY))); R(CX - w, FOOT + dy, w * 2, 1, '#eef3f9'); } ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  for (const [sx, sy] of [[98, 166], [136, 164], [108, 186], [150, 187]]) people.push([sy, () => { R(sx - 3, sy, 16, 2, 'rgba(0,0,0,.2)'); R(sx, sy - 30, 10, 30, S1); R(sx, sy - 30, 2, 30, SL); R(sx + 7, sy - 28, 3, 28, SD); R(sx + 1, sy - 32, 8, 2, S1); R(sx + 2, sy - 20, 5, 3, SD); R(sx + 6, sy - 21, 2, 2, SD); R(sx + 2, sy - 17, 1, 3, SD); R(sx + 5, sy - 17, 1, 3, SD); }]);      // (a horse cut on each, running in)
  // the warden: up and down before it; he comes and stands between the school and the door
  if (night < 0.8) people.push([171, () => { const near = nearTo(300, 176, 70), u = (T * 0.02) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, go = landGo(E, pouring ? 0 : night, 0.8, pouring ? 196 : near ? 262 : Math.round(160 + tri * 60)), wxp = Math.round(go.x0 + (-36 - go.x0) * go.k), d = go.k ? (go.out ? -1 : 1) : pouring ? 1 : near ? (me.x > wxp ? 1 : -1) : u < 0.5 ? 1 : -1; E.P(wxp, 171, d, { tunic: '#5a4a6a', skin: '#c9a080', hair: '#c9c2b2', moving: go.k ? true : (!near && !pouring), walk: T * 4, item: 'staff', on: (P, A) => { P(-4, -28, 9, 3, '#3a2e4a'); A(-4, -26, 9, 1, '#2a2036'); } }); }]);
  // and, after dark, somebody who is not there by day
  if (lit) people.push([166, () => { const u = (T * 0.05) % 2, k = u < 1 ? u : 2 - u, gx = Math.round(120 + k * 360), gy = 166 + Math.round(Math.sin(T * 0.7) * 2); ctx.globalAlpha = (0.22 + 0.14 * Math.sin(T * 1.7)) * landAfter(night, 0.45); R(gx - 2, gy - 36, 6, 6, '#dfeaff'); R(gx - 4, gy - 30, 10, 16, '#cfe0ff'); R(gx - 3, gy - 14, 8, 8, '#b8ccf0'); R(gx - 2, gy - 6, 5, 6, '#a8bce0'); ctx.globalAlpha = 1; }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { for (let q = 0; q < 3; q++) { const fx = 524 + q * 22, fy = 177 + (q % 2) * 8; E.P(fx, fy, -1, { tunic: ['#5a4a6a', '#4a5a4a', '#6a4a3a'][q], skin: TOWN_SKINS[q], hair: '#c9a05a', item: q % 2 ? 'staff' : 'sword', on: (P, A) => { P(3, -26, 5, 14, '#3a5a8a'); A(3, -26, 1, 14, '#2a4468'); A(4, -26, 4, 1, '#5478aa'); A(4, -21, 3, 3, '#c9c2ae'); } }); } }]);      // the tribes who guard it, and will fight to keep it shut
    else people.push([179, () => { E.P(554, 179, -1, Object.assign({ item: 'staff' }, townsman(6))); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [22, 182], lanista: [70, 182],
    pose: (x, y, d, look) => { if (x !== 278) { E.P(x, y, d, Object.assign({ face: 'down' }, look)); return; } E.P(x, y, d, Object.assign({ hand: [6, -20], far: [9, -19], on: (P, A, arm) => { P(5, -28, 8, 9, '#b8703c'); A(5, -28, 8, 1, '#d08a54'); if (atIt) P(12, -22, 2, 2, '#b8703c'); arm(6, -20); } }, look)); if (atIt) for (let q = 0; q < 4; q++) { const u = (T * 2 + q / 4) % 1; R(x + 14 + q, Math.round(y - 20 + u * 18), 1, 4, '#7a2a3a'); } },      // (the jar tipped at the threshold; and the rest with their heads down)
    at: [[52, 181], [36, 187], [20, 181], [6, 188], [60, 189], [28, 175], [44, 174], [12, 176]], rest: null }));
  E.byDepth(people);
  landShown(E, BARROW.name, f);
} };

// =====================================================================================================
// AN OLD BATTLEFIELD
// In the Long Meadows: the plough still turns up iron. Spears stand in it at every angle, their shafts grey;
// shields lie half in the ground, a helmet, bones, a chariot wheel sunk to the axle, and what is left of a standard
// on its pole. Behind is the mound they were all put under, with a cairn on it and a marker. Poppies. Crows. A school
// can spend a day turning the furrows for what the plough has missed, and is not much the happier for it.
// =====================================================================================================
const BATTLEFIELD = { name: $t('lands.BATTLEFIELD.name.an_old_battlefield') };
const BATTLE_GLEAN = [[150, 176, 1], [206, 184, -1], [262, 176, 1], [318, 184, -1], [374, 176, 1], [430, 184, -1], [178, 188, 1], [346, 188, -1]];      // (where each man turns the furrows)
function battleFacts() {
  const sites = landSites(BATTLEFIELD.name);
  return { used: landUsed(BATTLEFIELD.name), ...landFolk(sites) };
}
LAND_SCENES[BATTLEFIELD.name] = { key: 'land_battle', facts: battleFacts,
  // the furrows along the near side of it
  walk: { top: 150, foot: 189, start: [70, 182],
    rest() { const sc = landOn(), now = sceneClock(); return sc && sc.gleanT !== undefined && (sc.gleanEnd === undefined || now < sc.gleanEnd) ? BATTLE_GLEAN : null; } },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [506, 132, 590, 189] : [544, 138, 568, 182], at: f.errand.kind === 'errand_fight' ? [492, 182] : [532, 182], mark: f.errand.kind === 'errand_fight' ? [544, 124] : [556, 132], go: () => landMeet(f.errand) });
    out.push({ id: 'standard', name: $t('lands.spots.name.what_is_left_of_a_standard'), box: [66, 60, 102, 120], at: [84, 178], look: $t('lands.spots.look.a_pole_a_gilt_knob_and_a_rag_of') });
    out.push({ id: 'mound', name: $t('lands.spots.name.the_mound'), box: [220, 84, 380, 124], look: $t('lands.spots.look.they_were_all_put_under_it_both') });
    out.push({ id: 'spears', name: $t('lands.spots.name.the_spears'), box: [150, 110, 440, 150], at: [300, 178], look: $t('lands.spots.look.standing_where_they_were_stuck') });
    out.push({ id: 'wheel', name: $t('lands.spots.name.a_chariot_wheel'), box: [470, 130, 520, 168], at: [494, 178], look: $t('lands.spots.look.sunk_to_the_axle_nobody_on') });
    out.push({ id: 'furrows', name: $t('lands.spots.name.the_furrows'), box: [120, 170, 460, 178], at: [290, 182], look: $t('lands.spots.look.the_plough_still_turns_up_iron') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_battle = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = battleFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const grass = ['#86b050', '#8ea84a', '#96924a', '#80845c'][SE], grassD = shade(grass, 0.82), grassL = shade(grass, 1.15), wood = '#6b4f2c', grey = '#8a8474', iron = '#c1c7cc', rust = '#8f6a4a', bone = '#e8e2d2', S1 = '#a8a290', SL = '#cfc9b6', S2 = '#b8b2a0', pop = ['#c23b2e', '#d8382a'];
  const { scn, me, nearTo } = landHere(BATTLEFIELD.name);
  // what the place remembers while it is looked at: a day's gleaning just begun (gleanT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.gleanT = T; scn.gleanEnd = undefined; } if (scn.gleanT !== undefined && scn.gleanEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.gleanT > 9) scn.gleanEnd = T + 12; } }
  if (scn) scn.usedWas = !!f.used;
  const gleaning = !!scn && scn.gleanT !== undefined && (scn.gleanEnd === undefined || T < scn.gleanEnd), lit = night > 0.45, day = night < 0.55;
  // ---- the meadows ----
  R(0, 122, 590, 68, grass);
  for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * 0.015) * 3); R(x, 122 + h - 3, 4, 5, grassL); }
  for (let i = 0; i < 60; i++) { const gx = (i * 197 + 5) % 586, gy = 130 + Math.round(wildHash(i, 9, 34) * 33), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, grassD); R(gx + 2 + sw, gy - 5, 1, 6, grassL); }
  landAir(E, 122, { to: 168 });
  E.wet(122);
  landSnow(E, 122, 68);
  // ---- the mound they were all put under, the cairn on it, and a marker ----
  for (let dy = -38; dy <= 0; dy++) { const w = Math.round(96 * Math.sqrt(1 - (dy * dy) / 1444)); R(300 - w, 128 + dy, w * 2, 1, dy % 3 === 0 ? ['#6a9a44', '#70923f', '#807c3e', '#6c7052'][SE] : ['#74a44c', '#7a9c46', '#8a8644', '#74785a'][SE]); if (dy < -10) R(300 - w + 6, 128 + dy, Math.round(w * 0.8), 1, ['#8aba5c', '#90b056', '#a09a54', '#888c6c'][SE]); R(300 + w - Math.max(1, Math.round(w * 0.3)), 128 + dy, Math.max(1, Math.round(w * 0.3)), 1, ['#557f38', '#5a7834', '#666030', '#565a42'][SE]); }      // (its turf turns with the year, as the meadow's does) R(204, 128, 192, 2, 'rgba(0,0,0,.2)');
  if (E.snow > 0.03) { ctx.globalAlpha = 0.72 * E.snow; for (let dy = -38; dy <= 0; dy++) { const w = Math.round(96 * Math.sqrt(1 - (dy * dy) / 1444)); R(300 - w, 128 + dy, w * 2, 1, '#eef3f9'); R(300 + w - Math.max(1, Math.round(w * 0.3)), 128 + dy, Math.max(1, Math.round(w * 0.3)), 1, 'rgba(150,170,200,.35)'); } ctx.globalAlpha = 1; }
  for (let q = 0; q < 9; q++) { const cx = 282 + (q % 5) * 8 - (q > 4 ? -4 : 0), cy = 90 - Math.floor(q / 5) * 7; R(cx, cy, 9, 8, q % 2 ? S1 : S2); R(cx, cy, 9, 1, SL); } R(299, 64, 3, 20, '#5a4326'); R(299, 64, 1, 20, '#7a6040'); R(294, 56, 13, 4, '#b98a34'); R(293, 60, 15, 3, '#d8b060'); R(293, 63, 15, 1, '#8a6a2a'); R(296, 59, 3, 5, '#b98a34'); R(301, 59, 3, 5, '#b98a34'); R(298, 52, 5, 4, '#8a2a20');      // (a stake with a centurion's helmet on it, and its crest)
  if (SE < 2) for (let q = 0; q < 30; q++) { const a = wildHash(q, 1, 4701) * Math.PI, rr = Math.sqrt(wildHash(q, 2, 4702)); R(Math.round(300 + Math.cos(a) * 90 * rr), Math.round(128 - Math.sin(a) * 34 * rr), 2, 2, q % 3 ? pop[q % 2] : '#f4f4f0'); }
  // ---- the field: the ground trodden dark, and what lies in it ----
  // Everything on it is set down by its foot, and so is painted far to near with the people (the list `field`, with `people`
  // below): the further up the meadow, the smaller and the paler (kAt, hz), and the nearer, the larger and the sharper.
  landBlob(R, 300, 152, 240, 14, 'rgba(90,70,40,.16)'); landBlob(R, 190, 158, 80, 7, 'rgba(90,70,40,.12)'); landBlob(R, 420, 156, 90, 8, 'rgba(90,70,40,.12)'); landBlob(R, 300, 164, 150, 4, 'rgba(70,50,28,.14)');
  for (let q = 0; q < 26; q++) { const tx = 110 + Math.round(wildHash(q, 5, 4711) * 380), ty = 140 + Math.round(wildHash(q, 6, 4712) * 26); R(tx, ty, 5, 1, 'rgba(70,52,30,.22)'); R(tx + 1, ty + 1, 3, 1, 'rgba(70,52,30,.14)'); }      // (the ground trodden and cut up: ruts, and the stains of what was spilt)
  for (const [sx, sy, w] of [[236, 150, 12], [340, 158, 14], [160, 164, 9], [412, 148, 10]]) { R(sx, sy, w, 2, 'rgba(70,24,18,.2)'); R(sx + 2, sy + 2, w - 4, 1, 'rgba(70,24,18,.14)'); }
  const kAt = y => Math.min(1.15, Math.max(0.55, 0.55 + (y - 128) / 40 * 0.6)), hz = (c, k) => k >= 1 ? c : mixHex(c, '#9fb59a', (1 - k) * 0.6), sz = (v, k) => Math.max(1, Math.round(v * k));
  const field = [];
  // spears, standing where they were stuck (and a few thrown down)
  for (const [sx, sy, l, lean] of [[132, 140, 40, -0.3], [176, 144, 44, 0.25], [222, 138, 50, 0.15], [262, 146, 42, -0.3], [318, 140, 56, 0.1], [352, 146, 46, 0.3], [394, 140, 52, -0.2], [432, 146, 40, 0.3], [466, 142, 48, -0.1], [156, 164, 46, 0.3], [198, 160, 58, -0.2], [246, 166, 40, 0.35], [286, 158, 62, 0.1], [330, 164, 44, -0.35], [372, 160, 54, 0.25], [414, 166, 38, -0.15], [448, 162, 50, 0.3], [128, 158, 36, -0.3]]) field.push([sy + 1, () => {
    const k = kAt(sy), L = sz(l, k), w = k > 0.8 ? 2 : 1, ir = hz(iron, k), ru = hz(rust, k), gr = hz(grey, k);
    landCast(E, sx - 1, sy + 1, 2, L * 0.9, k);
    for (let q = 0; q < L; q++) R(sx + Math.round(q * lean), sy - q, w, 1, q % 7 === 0 ? hz('#6a6458', k) : gr);
    const tx = sx + Math.round(L * lean), ty = sy - L, hw = k > 0.8 ? 4 : 3, hh = sz(7, k);
    R(tx - 1, ty - hh, hw, hh, ru); R(tx, ty - hh - 3, 2, 4, ru); R(tx, ty - hh, 1, hh, ir); R(sx - 2, sy, sz(6, k), 2, 'rgba(0,0,0,.2)');
  }]);
  // pila thrown down, an arrow or two stuck in the turf, and a few arrows lying together
  for (const [ax, ay] of [[226, 160], [392, 158], [304, 164], [188, 146], [456, 150]]) field.push([ay, () => { const k = kAt(ay); R(ax, ay - sz(10, k), 1, sz(10, k), hz(grey, k)); R(ax - 1, ay - sz(12, k), 3, sz(3, k), hz(bone, k)); }, { open: true }]);
  for (const [px, py, d] of [[246, 170, 1], [388, 168, -1]]) field.push([py, () => { const k = kAt(py); landLimb(R, px, py, px + d * sz(26, k), py - sz(5, k), 1, 1, hz(grey, k), 0, 0); R(px + d * sz(26, k) - 1, py - sz(5, k) - 1, 3, 2, hz(iron, k)); landLimb(R, px + 2, py + 2, px + d * 20, py - 2, 1, 1, hz('#5a4326', k), 0, 0); }, { open: true }]);
  // shields, half in the ground (the far ones smaller); a helmet; bones
  for (const [sx, sy, c0, c1, c2, boss] of [[182, 166, '#8a2a20', '#a83a2c', '#6a1c16', '#c9a21e'], [352, 164, '#2f5a8a', '#4a7aaa', '#1f3a5a', '#c9c2ae'], [240, 144, '#8a2a20', '#a83a2c', '#6a1c16', '#c9a21e'], [404, 142, '#2f5a8a', '#4a7aaa', '#1f3a5a', '#c9c2ae']]) field.push([sy, () => {
    const k = kAt(sy), w = sz(22, k), h = sz(16, k), x0 = sx, y0 = sy - h; landCast(E, x0, sy, w, h, k);
    R(x0, y0, w, h, hz(c0, k)); R(x0, y0, w, sz(2, k), hz(c1, k)); R(x0 + w - sz(4, k), y0 + 2, sz(4, k), h - 2, hz(c2, k)); R(x0 + 2, y0 + sz(5, k), w - 4, 1, hz(c2, k));
    landBlob(R, x0 + Math.round(w / 2) - 1, y0 + Math.round(h / 2) - 1, sz(4, k), sz(4, k), hz(boss, k)); R(x0 - 2, sy - 2, w + 4, sz(3, k), hz(grassD, k));
  }]);
  field.push([163, () => { const k = kAt(163); landCast(E, 260, 163, 16, 8, k); R(262, 156, 12, 8, '#b98a34'); R(262, 156, 12, 2, '#d8b060'); R(260, 162, 16, 2, '#8a6a2a'); R(266, 152, 4, 4, '#b98a34'); R(264, 160, 3, 2, '#2a1c14'); }, { open: true }]);      // (a helmet, stepped over, like the skull)
  field.push([158, () => { const k = kAt(158); landCast(E, 118, 158, 12, 7, k); R(118, 152, 12, 6, '#8f6a4a'); R(118, 152, 12, 1, '#b08a60'); R(120, 154, 3, 3, '#2a1c14'); R(126, 150, 3, 3, '#8f6a4a'); }, { open: true }]);      // (a second helmet, dented, further up the field)
  for (const [bx, by, bw] of [[218, 163, 12], [296, 166, 9], [404, 162, 14], [166, 166, 8], [436, 166, 10], [150, 148, 8], [346, 142, 9], [480, 154, 8]]) field.push([by, () => { const k = kAt(by), b = hz(bone, k), w2 = sz(bw, k); R(bx, by, w2, 2, b); R(bx - 1, by - 1, 3, sz(4, k), b); R(bx + w2 - 2, by - 1, 3, sz(4, k), b); }, { open: true }]);      // (the bones lie in the grass, and are stepped over)
  field.push([166, () => { landBlob(R, 322, 163, 5, 4, bone); R(319, 162, 2, 2, '#2a1c14'); R(323, 162, 2, 2, '#2a1c14'); R(320, 166, 5, 1, '#c8c0a8'); }, { open: true }]);      // a skull
  field.push([150, () => { const k = kAt(150); for (let q = -3; q <= 3; q++) { const h = sz(5 - Math.abs(q) * 0.6, k); R(272 + q * 3, 149 - h, 1, h, hz(bone, k)); } R(270, 149, 20, 1, hz(bone, k)); }, { open: true }]);      // ribs, standing out of the grass
  field.push([168, () => { R(204, 166, 20, 2, '#8a2a20'); R(206, 164, 8, 2, '#a83a2c'); R(214, 168, 6, 1, '#6a1c16'); }, { open: true }]);      // a rag of red cloth
  // a standard, what is left of it
  field.push([165, () => { const px = 84, wv = Math.round(Math.sin(T * 2.2) * (1 + gust * 3)); R(px - 3, 164, 10, 2, 'rgba(0,0,0,.2)'); for (let q = 0; q < 100; q++) R(px + Math.round(q * 0.06), 164 - q, 2, 1, '#5a4326'); R(px + 5, 60, 4, 5, '#b98a34'); R(px + 6, 57, 2, 3, '#d8b060'); for (let r = 0; r < 14; r++) { const tw = 22 + wv - (r > 9 ? (r - 9) * 3 : 0) - (r % 5 === 3 ? 2 : 0); R(px + 8, 68 + r, tw, 1, r < 2 ? '#a83a2c' : '#8a2a20'); } for (let r = 0; r < 8; r++) R(px + 8, 82 + r, Math.max(2, 14 + wv - r * 2 + (r % 3 === 1 ? 1 : 0)), 1, '#8a2a20'); R(px + 20 + wv, 78, 8, 4, '#6a1c16'); R(px + 8, 90, 6, 6 + wv, '#6a1c16'); R(px + 10, 72, 9, 5, '#c9a21e'); R(px + 12, 74, 5, 1, '#8a2a20'); }]);
  // a chariot wheel, sunk to the axle: only the upper rim and its spokes stand out of the ground, and the grass grows over the rest
  field.push([162, () => { const cx = 494, cy = 160; landCast(E, cx - 16, cy + 2, 32, 12, 1);
    for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2, rx = Math.round(cx + Math.cos(t) * 18), ry = Math.round(cy + Math.sin(t) * 18); if (ry > cy + 6) continue; R(rx - 1, ry - 1, 3, 3, wood); R(rx, ry - 1, 1, 1, '#8f7a5a'); }
    for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4 + 0.2, sy = Math.sin(a); if (sy > 0.4) continue; landLimb(R, cx, cy, Math.round(cx + Math.cos(a) * 17), Math.round(cy + sy * 17), 2, 2, '#8f7a5a', 0, 0); }
    landBlob(R, cx, cy, 4, 4, '#3a2a1c'); R(cx - 30, cy, 12, 3, wood); for (let q = 0; q < 14; q++) { const gx = cx - 22 + q * 3; R(gx, cy + 4 + (q % 3), 1, 4, q % 2 ? grassD : grassL); } }, { deep: 3 }]);
  // poppies
  if (SE !== 3) for (let i = 0; i < 90; i++) { const fx = 100 + Math.round(wildHash(i, 3, 4703) * 400), fy = 134 + Math.round(wildHash(i, 4, 4704) * 32), sw = Math.round(Math.sin(T * 1.5 + i) * (0.5 + gust * 2)); field.push([fy + 4, () => { const k = kAt(fy); R(fx, fy, 1, sz(4, k), '#5a8a46'); R(fx - 1 + sw, fy - sz(3, k), sz(3, k), sz(3, k), hz(pop[i % 2], k)); if (k > 0.8) R(fx + sw, fy - 2, 1, 1, '#2a1c14'); }, { open: true }]); }
  // crows: at it, till a man comes near
  if (day) [[236, 150], [330, 146], [418, 154], [180, 142]].forEach(([cx, cy], i) => { if (gleaning || nearTo(cx, 178, 54)) { field.push([cy + 30, () => { const u = (T * 0.4 + i * 0.25) % 1; R(cx + u * 60, cy - 20 - u * 50, 5, 1, '#1c1310'); R(cx + 2 + u * 60, cy - 21 - u * 50 + (Math.sin(T * 14 + i) > 0 ? 1 : -1), 2, 1, '#1c1310'); }, { open: true }]); return; } const peck = (Math.sin(T * 3 + i * 2) > 0.4) ? 2 : 0; field.push([cy, () => { R(cx, cy - 5, 7, 4, '#1c1310'); R(cx + 6, cy - 7 + peck, 3, 3, '#1c1310'); R(cx + 9, cy - 6 + peck, 2, 1, '#5a5048'); R(cx - 2, cy - 4, 3, 1, '#1c1310'); }, { open: true }]); });
  // ---- the furrows ----
  R(0, 168, 590, 22, '#7a6240'); landFringe(E, 168, grassD, 4); for (let r = 0; r < 5; r++) { R(0, 171 + r * 4, 590, 2, r % 2 ? '#6a5436' : '#8a7048'); R(0, 171 + r * 4, 590, 1, '#94784e'); } for (let i = 0; i < 40; i++) R((i * 97 + 13) % 588, 172 + Math.round(wildHash(i, 8, 16) * 15), 2, 1, i % 4 === 0 ? iron : '#5a4630');
  landFoot(E, 168);
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // after dark, somebody who is not there by day
  if (lit) people.push([160, () => { const u = (T * 0.05) % 2, k = u < 1 ? u : 2 - u, gx = Math.round(140 + k * 320), gy = 162 + Math.round(Math.sin(T * 0.7) * 2); ctx.globalAlpha = (0.22 + 0.14 * Math.sin(T * 1.7)) * landAfter(night, 0.45); R(gx - 2, gy - 36, 6, 6, '#dfeaff'); R(gx - 4, gy - 30, 10, 16, '#cfe0ff'); R(gx - 3, gy - 14, 8, 8, '#b8ccf0'); R(gx - 2, gy - 6, 5, 6, '#a8bce0'); R(gx + 6, gy - 44, 1, 40, '#cfe0ff'); ctx.globalAlpha = 1; }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[530, 177], [552, 185], [574, 177]])]);
    else people.push([179, () => { E.P(556, 179, -1, townsman(2)); R(564, 173, 12, 5, '#e8e2d2'); R(564, 173, 12, 1, '#f8f4ea'); }]);      // somebody with a thing to be buried here
  }
  people.push(...landParty(E, { from: 0, mule: [22, 182], lanista: [70, 182],
    pose: (x, y, d, look) => { const u = (T * 0.22 + x * 0.013) % 1, found = u > 0.78, pk = !found && Math.sin(T * 3 + x) > 0;
      E.P(x, y, d, Object.assign(found ? { hand: [5, -35], face: 'up', on: (P, A) => { P(5, -39, 4, 4, rust); A(6, -39, 1, 1, '#ffffff'); } } : landStick(pk, wood), look));      // (something held up to the light; or the furrow turned with a stick)
      if (pk) R(x + (d > 0 ? 8 : -10), y - 3, 2, 2, '#94784e'); },
    at: [[52, 181], [36, 187], [20, 181], [6, 188], [60, 189], [28, 175], [44, 174], [12, 176]], rest: null }));
  E.byDepth(people.concat(field));
  landShown(E, BATTLEFIELD.name, f);
} };

// =====================================================================================================
// THE EAGLE ROCK
// In the High Fells: a pinnacle of grey rock standing off its outcrop, lit on one side and dark on the other, in
// ledges, with a lesser crag beside it. On the top is a nest of sticks, and the rock is white below it. A pair
// nests here every spring: one sits, and one goes round on the wind. A pine or two holds on; there is turf on the
// ledges, a little snow, scree at the foot, and what the eagles have dropped. And a goat, where no goat should be
// able to stand. It is a hard hour up, and half the province is laid out at the top.
// =====================================================================================================
const EAGLEROCK = { name: $t('lands.EAGLEROCK.name.the_eagle_rock') };
const EAGLE_WATCH = [[330, 172, -1], [366, 178, -1], [386, 186, -1], [406, 178, -1], [352, 187, -1], [426, 186, -1], [372, 173, -1], [444, 179, -1]];      // (the one who goes up it, and the rest, who watch)
function eagleFacts() {
  const sites = landSites(EAGLEROCK.name);
  return { used: landUsed(EAGLEROCK.name), ...landFolk(sites) };
}
LAND_SCENES[EAGLEROCK.name] = { key: 'land_eagle', facts: eagleFacts,
  // the scree at its foot
  walk: { top: 164, foot: 189, start: [80, 182],
    rest() { const sc = landOn(), now = sceneClock(); return sc && sc.climbT !== undefined && (sc.climbEnd === undefined || now < sc.climbEnd) ? EAGLE_WATCH : null; } },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [506, 132, 590, 189] : [544, 138, 568, 182], at: f.errand.kind === 'errand_fight' ? [492, 182] : [532, 182], mark: f.errand.kind === 'errand_fight' ? [544, 124] : [556, 132], go: () => landMeet(f.errand) });
    out.push({ id: 'nest', name: $t('lands.spots.name.the_nest'), box: [280, 8, 322, 34], look: $t('lands.spots.look.sticks_as_thick_as_a_wrist_a') });
    out.push({ id: 'rock', name: $t('lands.spots.name.the_rock'), box: [276, 60, 326, 150], at: [300, 178], look: $t('lands.spots.look.ledge_above_ledge_and_the_cracks') });
    out.push({ id: 'goat', name: $t('lands.spots.name.a_goat'), box: [356, 78, 384, 100], look: $t('lands.spots.look.where_no_goat_should_be_able_to') });
    out.push({ id: 'bones', name: $t('lands.spots.name.what_the_eagles_dropped'), box: [236, 154, 280, 170], at: [258, 178], look: $t('lands.spots.look.hares_mostly_and_a_lamb_or_two') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_eagle = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, f = eagleFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const turf = ['#8a9a5e', '#8e9658', '#8e8a56', '#80826a'][SE], turfD = shade(turf, 0.82), turfL = shade(turf, 1.14);
  const { scn } = landHere(EAGLEROCK.name);
  // what the place remembers while it is looked at: the climb just begun (climbT)
  if (scn) { if (scn.usedWas === false && f.used) { scn.climbT = T; scn.climbEnd = undefined; } if (scn.climbT !== undefined && scn.climbEnd === undefined) { const ms = Object.values((scn.party || {}).men || {}); if ((ms.length && ms.every(m => m.pose)) || T - scn.climbT > 9) scn.climbEnd = T + 13; } }
  if (scn) scn.usedWas = !!f.used;
  const climbing = !!scn && scn.climbT !== undefined && (scn.climbEnd === undefined || T < scn.climbEnd), cu = climbing && scn.climbEnd !== undefined ? 13 - (scn.climbEnd - T) : -1;
  const upK = cu < 0 ? 0 : cu < 5 ? cu / 5 : cu < 9 ? 1 : Math.max(0, 1 - (cu - 9) / 4), atTop = cu >= 5 && cu < 9, day = night < 0.5;
  // ---- the fells: peaks a long way off, the high ground between, and spurs of rock either side ----
  const sun = sceneSun, HAZE = '#c4ced8', FAR = LAND_ROCK.map(c => mixHex(c, HAZE, 0.66)), MIDR = LAND_ROCK.map(c => mixHex(c, HAZE, 0.3)), heath = ['#8c7a9a', '#a07aa8', '#8a6a5a', '#7a7468'][SE];
  landKept(E, 'eagle-far|' + SE + '|' + sun, 0, 124, R => {
    landRib(R, 96, 52, 124, 2, 230, FAR, 4821, sun, { pow: 1.1, snow: 66, snowRun: 18, cracks: 0.6, ledges: 0, ridge: 0.2 });
    landRib(R, 486, 60, 124, 2, 210, FAR, 4822, sun, { pow: 1.1, snow: 72, snowRun: 16, cracks: 0.6, ledges: 0, ridge: 0.16 });
    landRib(R, 212, 74, 124, 2, 150, FAR, 4823, sun, { pow: 1.1, snow: 82, snowRun: 12, cracks: 0.5, ledges: 0 });
    landRib(R, 574, 80, 124, 2, 130, FAR, 4824, sun, { pow: 1.1, snow: 88, snowRun: 10, cracks: 0.5, ledges: 0 });
  });
  E.bare(() => { R(0, 122, 590, 68, turf);
    for (let b = 0; b < 4; b++) for (let x = 0; x < 590; x += 4) { const h = Math.round(Math.sin(x * (0.012 + b * 0.004) + 2 + b * 1.7) * (6 - b) + Math.sin(x * 0.05 + b) * 2), by = 122 + b * 11; R(x, by + h - 5, 4, 9 - b, b % 2 ? turf : turfL); R(x, by + h - 5, 4, 1, shade(turf, 1.25 - b * 0.04)); if (b && (x >> 2) % 3 === 0) R(x, by + h + 4 - b, 4, 2, turfD); }      // (the swell of it, fold behind fold)
    for (let i = 0; i < 26; i++) { const hx = (i * 211 + 30) % 580, hy = 128 + (i * 37) % 34; if (hx > 150 && hx < 470 && hy > 140) continue; landBlob(R, hx, hy, 7 + (i % 4) * 3, 2, i % 3 ? heath : shade(heath, 0.84)); R(hx - 4, hy - 2, 6, 1, shade(heath, 1.16)); }      // heather, in the hollows
    for (let i = 0; i < 18; i++) { const rx = (i * 173 + 60) % 584, ry = 130 + (i * 41) % 32; if (rx > 150 && rx < 470) continue; R(rx, ry, 4 + (i % 3) * 2, 2, LAND_ROCK[2]); R(rx, ry - 1, 3 + (i % 3) * 2, 1, LAND_ROCK[0]); R(rx + 1, ry + 2, 4 + (i % 3) * 2, 1, 'rgba(0,0,0,.18)'); } });      // and stones lying out on it
  landKept(E, 'eagle-spur|' + SE + '|' + sun, 80, 60, R => {
    landRib(R, 34, 98, 138, 10, 130, MIDR, 4825, sun, { pow: 1.2, rough: 1.5, ridge: 0.2 }); landRib(R, 562, 92, 138, 10, 120, MIDR, 4826, sun, { pow: 1.2, rough: 1.5, ridge: 0.1 });
    for (const [gx, gy, gw] of [[28, 97, 14], [556, 91, 14]]) { R(gx, gy, gw, 2, turfD); R(gx + 2, gy - 1, gw - 5, 1, turf); } });
  for (let i = 0; i < 40; i++) { const gx = (i * 197 + 5) % 586, gy = 134 + Math.round(wildHash(i, 9, 28) * 27), sw = Math.round(Math.sin(T * 1.6 + i) * (0.5 + gust * 2)); R(gx, gy - 3, 1, 4, turfD); R(gx + 2 + sw, gy - 5, 1, 6, turfL); }
  landAir(E, 122, { far: 12, to: 168 });
  E.wet(122);
  landSnow(E, 122, 68);
  // ---- the whole outcrop the pinnacle stands on, the lesser crag beside it, and the pinnacle: lit on the side the sun is, dark on the other, in ledges ----
  const PX = 300, PT = 30, PF = 150, PN = ['#1d3a26', '#2d5236', '#44704a'];
  landCast(E, 150, 166, 320, 46);
  landKept(E, 'eagle|' + SE + '|' + sun, 0, 168, R => {
    landRib(R, 212, 118, 167, 16, 150, LAND_ROCK, 4801, sun, { lean: 0.06, pow: 1.15, rough: 1.5 }); landRib(R, 410, 108, 167, 14, 150, LAND_ROCK, 4802, sun, { lean: -0.06, pow: 1.15, rough: 1.5 });
    landRib(R, 372, 62, 152, 7, 66, LAND_ROCK, 4803, sun, { lean: 0.04, rough: 1.2, cracks: 1.4 });
    landRib(R, 300, 96, 167, 56, 240, LAND_ROCK, 4804, sun, { pow: 1.2, rough: 1.5, cracks: 1.3 });
    landRib(R, PX, PT, PF + 2, 18, 78, LAND_ROCK, 4805, sun, { rough: 0.8, cracks: 1.6, ledges: 3, ridge: 0.06 });
    for (let q = 0; q < 6; q++) R(PX - 3 + (q % 2) * 5, PT + 30 + q * 18, 1, 12, LAND_ROCK[4]);
    R(358, 96, 26, 2, LAND_ROCK[0]); R(360, 98, 24, 2, LAND_ROCK[4]);      // (the ledge the goat is on)
    // turf on the ledges, and a little snow
    for (const [gx, gy, gw] of [[238, 131, 16], [330, 98, 14], [190, 139, 14], [424, 127, 16], [403, 107, 14], [204, 117, 14], [352, 132, 12]]) { R(gx, gy, gw, 2, '#7c9462'); R(gx + 2, gy - 2, gw - 4, 2, '#96ae78'); for (let q = 1; q < gw; q += 3) R(gx + q, gy + 2, 1, 1 + (q % 2), '#7c9462'); }
    for (const [sx, sy, sw] of [[291, 46, 8], [369, 62, 6], [208, 118, 8], [296, 96, 12]]) { R(sx, sy, sw, 2, '#f4f6fa'); R(sx + 1, sy + 2, sw - 3, 1, '#c6d0de'); }
    // the white below the nest
    R(PX - 4, PT, 2, 30, '#e8e2d2'); R(PX - 7, PT + 22, 2, 14, '#e8e2d2'); R(PX + 3, PT + 4, 2, 16, '#d8d2c2');
  });
  E.stands(166);      // (the rock comes down to the back of the ground: nobody stands in the foot of it)
  for (let x = 144; x < 476; x += 4) { const h = 2 + Math.round(wildHash(x, 3, 4806) * 3); R(x, 167 - h, 4, h, x % 12 ? LAND_ROCK[3] : LAND_ROCK[2]); R(x, 167 - h, 4, 1, LAND_ROCK[1]); }      // (the last of it, broken small)
  E.stands();
  const sway = (x, h) => Math.sin(T * 1.2 + x) * gust * h * 0.09;
  for (const [px, py, ph] of [[246, 131, 22], [338, 98, 18], [432, 127, 24], [196, 139, 20], [410, 107, 14]]) landPine(R, px, py, ph, PN, sun, sway(px, ph), E.snow > 0.3);
  // the sticks of the nest
  R(PX - 16, PT - 6, 34, 7, '#5e4426'); R(PX - 13, PT - 9, 28, 4, '#6b4f2c'); for (let q = 0; q < 9; q++) { R(PX - 18 + q * 4, PT - 8 + (q % 3), 6, 1, q % 2 ? '#8a6a3a' : '#4a3620'); } R(PX - 20, PT - 7, 5, 2, '#8a6a3a'); R(PX + 16, PT - 8, 5, 2, '#8a6a3a'); R(PX - 14, PT, 30, 1, '#3a2a18');
  E.stands();
  const flown = atTop || (cu > 2 && cu < 11);
  if (!flown && night < 0.9) landFaint(E, landBy(night, 0.9), () => { { const tn = (Math.sin(T * 0.7) > 0.6) ? 1 : 0; R(PX - 4, PT - 18, 9, 10, '#4a3a2a'); R(PX - 4, PT - 18, 2, 10, '#6a5438'); R(PX - 2 + tn * 2, PT - 24, 6, 6, '#e8e2d2'); R(PX + 4 + tn * 2, PT - 22, 3, 2, '#e3b04a'); R(PX + tn * 2, PT - 22, 1, 1, '#1c1310'); R(PX - 7, PT - 12, 4, 5, '#3a2e22'); } });
  // the other, going round on the wind; both of them, when somebody comes up their rock
  for (let b = 0; b < (flown ? 2 : 1); b++) if (night < 0.6 && !(wx.rain > 0.4)) landFaint(E, landBy(night, 0.6), () => { { const a = (T * (flown ? 0.9 : 0.25)) + b * Math.PI, ex = Math.round(PX + Math.cos(a) * (flown ? 70 : 150)), ey = Math.round((flown ? 34 : 50) + Math.sin(a * 2) * 10 + b * 8), tl = Math.sin(a) > 0 ? 1 : -1; R(ex - 3, ey, 7, 3, '#4a3a2a'); R(ex - 12, ey - 1 - tl, 9, 2, '#4a3a2a'); R(ex + 4, ey - 1 + tl, 9, 2, '#4a3a2a'); R(ex + (Math.cos(a) < 0 ? 3 : -5), ey, 3, 2, '#e8e2d2'); R(ex - 14, ey - 2 - tl, 3, 1, '#2a1e16'); R(ex + 12, ey - 2 + tl, 3, 1, '#2a1e16'); } });
  // a goat, where no goat should be able to stand
  if (day) E.animal('goat', 372, 96, 1, { c: '#e8e2d2', seed: 5, graze: Math.sin(T * 0.6) > 0, foot: 166 });
  // ---- scree at the foot, and what the eagles dropped ----
  E.bare(() => { landShingle(E, 168, 22, '#7c8087', ['#8b9096', '#a9a69c', '#5b626e', '#9a9488']); landFringe(E, 168, LAND_ROCK[3], 5); });
  landCast(E, 262, 168, 76, 120, 0.8);
  for (const [rx, ry, rw] of [[160, 166, 12], [226, 168, 8], [440, 166, 14], [486, 168, 9], [120, 168, 7]]) { const rh = Math.round(rw * 0.5); E.stands(ry + rh - 1); landRock(R, rx, ry + rh - 1, rw * 2, rh * 2, LAND_ROCK, rx, sun); }      // (each of the bigger stones stands on the last row of it)
  E.stands();
  E.bare(() => { for (const [bx, by, bw] of [[240, 166, 10], [262, 168, 8], [252, 162, 6]]) { R(bx, by, bw, 2, '#efe8d8'); R(bx - 1, by - 1, 3, 4, '#efe8d8'); R(bx + bw - 2, by - 1, 3, 4, '#efe8d8'); } landBlob(R, 272, 164, 4, 3, '#efe8d8'); R(270, 163, 2, 2, '#2a1c14'); R(266, 166, 5, 1, '#8a3a2e'); });      // (they lie among the stones, and are stepped over)
  E.stands(170, { open: true }); for (let i = 0; i < 10; i++) { const gx = (i * 173 + 12) % 580, sw = Math.round(Math.sin(T * 1.4 + i) * (0.5 + gust * 2)); R(gx, 166, 1, 5, '#6a7a4a'); R(gx + 2 + sw, 163, 1, 8, '#8a9a5a'); } E.stands();      // (tufts of grass: walked through)
  E.wetOn(168);
  if (E.snow > 0.03) landSnow(E, 168, 22);
  // ---- whoever is here ----
  const people = [];
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { for (let q = 0; q < 3; q++) E.animal('wolf', 530 + q * 20, 177 + (q % 2) * 8, -1, { seed: q + 1, low: Math.sin(T * 0.7 + q * 2) > 0.5 ? 6 : 0 }); }]);      // wolves, denned in the outcrop
    else people.push([179, () => { E.P(556, 179, -1, Object.assign({ item: 'staff' }, townsman(4))); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [28, 182], lanista: [80, 182],
    pose: (x, y, d, look) => { if (x === 330) { const cy = Math.round(y - upK * (y - PT - 4)), cx = Math.round(330 - upK * 22 + Math.sin(upK * 18) * 5), going = cu >= 0 && !atTop && upK > 0 && upK < 1, rch = going && Math.sin(T * 6) > 0;
        if (cu < 0 || upK <= 0) { E.P(x, y, d, Object.assign({ hand: [9, -32], face: 'up' }, look)); return; }                                                                // (looking up at it, a hand on the rock)
        if (atTop) { E.P(cx, cy, 1, Object.assign({ hand: [3, -35] }, look)); return; }                                                                             // (at the top, a hand over his eyes)
        E.P(cx, cy, d, Object.assign({ moving: true, walk: T * 6, aloft: true, face: 'up', hand: [4, -40 - (rch ? 3 : 0)], far: [-6, -38 + (rch ? 3 : 0)] }, look)); return; }      // (going up, or coming down: hand over hand)
      E.P(x, y, d, Object.assign(cu >= 0 ? { hand: [10, -35], face: 'up' } : {}, look)); },      // (the rest, pointing)
    at: [[60, 181], [44, 187], [28, 181], [12, 188], [70, 189], [4, 184], [52, 175], [36, 174]], rest: null }));
  E.byDepth(people);
  landShown(E, EAGLEROCK.name, f);
} };

// =====================================================================================================
// THE CAUSEWAY
// In Blackmere: stones set on piles across black water, bank to bank, none of them quite level with the next;
// posts, and a rope from one to the next; a lamp on a pole at the far end, lit at dusk, and a rag on a pole at
// this. A punt is tied under it. Somebody is always crossing. Keep to the stones. Men have not. It is looked at
// from the bank, where the school can set its eel-lines.
// =====================================================================================================
const CAUSEWAY = { name: $t('lands.CAUSEWAY.name.the_causeway') };
const CAUSEWAY_LINES = [[188, 173, 1], [236, 174, 1], [284, 173, 1], [332, 174, 1], [380, 173, 1], [428, 174, 1], [140, 174, 1], [476, 173, 1]];      // (where along the bank each man sits to his line)
function causewayFacts() {
  const sites = landSites(CAUSEWAY.name);
  return { used: landUsed(CAUSEWAY.name), ...landFolk(sites) };
}
LAND_SCENES[CAUSEWAY.name] = { key: 'land_causeway', facts: causewayFacts,
  // the bank
  walk: { top: 172, foot: 189, start: [70, 182],
    rest: f => (f.used ? CAUSEWAY_LINES : null) },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 189] : [548, 140, 572, 184], at: f.errand.kind === 'errand_fight' ? [506, 182] : [536, 183], mark: f.errand.kind === 'errand_fight' ? [548, 126] : [560, 134], go: () => landMeet(f.errand) });
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.the_greek_and_the_men_who_have'), box: [404, 140, 476, 188], at: [392, 182], mark: [452, 132], go: () => landMeet(f.tale) });
    out.push({ id: 'stones', name: $t('lands.spots.name.the_stones'), box: [150, 132, 440, 150], at: [296, 178], look: $t('lands.spots.look.each_on_four_piles_and_no_two_at') });
    out.push({ id: 'lamp', name: $t('lands.spots.name.the_lamp_at_the_far_end'), box: [520, 92, 546, 132], look: $t('lands.spots.look.lit_at_dusk_by_whoever_crosses') });
    out.push({ id: 'punt', name: $t('lands.spots.name.the_punt'), box: [226, 152, 300, 166], at: [262, 178], look: $t('lands.spots.look.tied_under_the_fourth_stone_and') });
    out.push({ id: 'rag', name: $t('lands.spots.name.the_rag_on_the_pole'), box: [56, 96, 86, 126], at: [72, 180], look: $t('lands.spots.look.red_so_that_the_end_of_it_can_be') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_causeway = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = causewayFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const frozen = SE === 3, water = frozen ? '#7e949c' : '#2e4842', waterL = frozen ? '#8ea4ac' : '#3d5a52', waterH = frozen ? '#c8d8de' : '#587a78', ST1 = '#9a8866', ST2 = '#a89878', STL = '#c4b490', pile = '#4a4038', rope = '#8a7a5a', mud = '#5a6444', mudD = '#48523a', mudL = '#6c7650', reed = SE >= 2 ? '#8a7a4a' : '#6a7a3a', reedL = SE >= 2 ? '#a8965a' : '#8a9a4a';
  const lit = night > 0.35, fl = Math.sin(T * 9) > 0 ? 1 : 0, sun = sceneSun, moss = SE === 3 ? '#6a7052' : '#6a8a4a', mossL = shade(moss, 1.22);
  // ---- the marsh ----
  landCarr(E, 4901);
  for (const [tx, th] of [[206, 15], [318, 11], [404, 17]]) { const c = SE === 3 ? '#7a8480' : '#66786a'; R(tx, 125 - th, 2, th, c); landLimb(R, tx, 125 - Math.round(th * 0.7), tx - 5, 123 - th, 1, 1, c, c, c); landLimb(R, tx + 1, 125 - Math.round(th * 0.55), tx + 6, 127 - th, 1, 1, c, c, c); }      // dead trees standing far out in it
  R(0, 122, 590, 48, water); for (let y = 124; y < 170; y += 5) R(0, y, 590, 1, waterL);
  landMere(E, 122, 170, frozen);
  if (!frozen) E.water(0, 123, 590, 47, { k: 0.6, far: true });
  for (let i = 0; i < 44; i++) { const u = frozen ? 0.5 : (T * 0.03 + i * 0.17) % 1, x = (i * 97 + 13) % 580, y = 126 + Math.round(wildHash(i, 8, 42) * 41); ctx.globalAlpha = 0.5 * Math.sin(u * Math.PI); R(x, y, 6 + (i % 3) * 4, 1, waterH); } ctx.globalAlpha = 1; if (!frozen) landRainRings(E, 26, 5320, 4, 126, 582, 42);
  for (let y = 0; y < 3; y++) { const ma = 0.16 + (0.05 * Math.sin(T * 0.3 + y)); ctx.globalAlpha = ma * (1 - 0.7 * gust); R(0, 116 + y * 5, 590, 6, '#c8d4cc'); if (gust > 0.05) { const run = sceneRun('gust', T, gust) * 34; ctx.globalAlpha = ma * 0.6 * gust; for (let k = 0; k < 5; k++) R(Math.round((k * 131 + y * 47 + run * (1 + y * 0.2)) % 680) - 80, 116 + y * 5 + (k % 2), 50 + (k % 3) * 18, 4, '#c8d4cc'); } } ctx.globalAlpha = 1;
  landMist(E, 130, 30);
  // the banks it runs between
  { const bk = ['#6a8a52', '#6f8a4c', '#857f4a', '#6c7058'][SE], bkL = ['#84a468', '#8aa462', '#a09a5e', '#868a70'][SE]; const bkD = shade(bk, 0.72);
    for (const [bx, by, bw] of [[44, 150, 50], [556, 148, 44]]) { landBlob(R, bx, by + 2, bw + 2, 8, bkD); landBlob(R, bx, by, bw, 8, bk); landBlob(R, bx - sun * 6, by - 3, Math.round(bw * 0.7), 3, bkL); for (let i = 0; i < 12; i++) { const gx = bx - bw + 8 + (i * 37) % (bw * 2 - 16); R(gx, by - 9 + (i % 3), 1, 3, bkL); R(gx + 2, by - 8 + (i % 3), 1, 2, bkD); } }
    if (E.snow > 0.03) { ctx.globalAlpha = 0.72 * E.snow; landBlob(R, 44, 150, 50, 8, '#eef3f9'); landBlob(R, 556, 148, 44, 8, '#eef3f9'); ctx.globalAlpha = 1; } }      // (their turf turns with the year, and snow lies on them)
  // an alder on either bank, leaning out over the water
  { const al = SE === 3 ? ['#3a3228', '#3a3228', '#3a3228'] : SE === 2 ? ['#6a5a2a', '#8a7a34', '#b09a44'] : ['#2f5234', '#41703e', '#5c9250'], sw = Math.sin(T * 0.9) * (0.6 + gust * 3);
    landTree(R, 22, 147, 62, al, sun, sw + 2, { trunk: 0.44, wide: 0.34, round: 0.7, bare: SE === 3, bark: '#3a3228' }); landTree(R, 570, 145, 70, al, sun, sw - 3, { trunk: 0.46, wide: 0.32, round: 0.7, bare: SE === 3, bark: '#3a3228' }); }
  // ---- the causeway, as it is on the map: stones on piles, none level with the next ----
  const N = 23, sx = q => 92 + q * 19, sy = q => 142 + Math.round(Math.sin(q * 0.9) * 4);
  for (let q = 0; q < N; q++) { const x = sx(q), y = sy(q); for (let r = 0; r < 10; r++) { const wv = frozen ? 0 : Math.round(Math.sin(T * 1.2 + r * 0.8 + q) * 1.5); R(x + 2 + wv, 158 + r, 12, 1, `rgba(154,136,102,${(0.2 * (1 - r / 10)).toFixed(3)})`); } }      // (and again in the water)
  for (let q = 0; q < N; q++) { const x = sx(q), y = sy(q), hgt = 7 + (q * 7) % 3;
    R(x + 2, y + hgt - 1, 2, 161 - y - hgt, pile); R(x + 11, y + hgt - 1, 2, 161 - y - hgt, '#3a322a'); R(x + 3, y + hgt + 3 + (q % 3), 9, 1, '#3a322a'); R(x + 1, 158, 5, 1, waterH); R(x + 10, 158, 5, 1, waterH);      // its piles, and the tie between them
    R(x, y, 16, hgt, q % 3 ? ST1 : ST2); R(x, y, 16, 2, STL); R(sun > 0 ? x : x + 8, y, 8, 1, '#d8caa6'); R(sun > 0 ? x + 13 : x, y + 2, 3, hgt - 2, '#7a6a4a'); R(x, y + hgt - 1, 16, 1, '#6a5a3a');
    if (q % 4 === 1) R(x + 3, y + 3, 6, 1, 'rgba(60,50,30,.3)'); if (q % 4 === 3) { R(x + 9, y + 2, 1, 3, 'rgba(60,50,30,.35)'); R(x + 8, y + 5, 1, 2, 'rgba(60,50,30,.35)'); }
    if (q % 5 === 2 || q % 7 === 4) { R(x + 2 + (q % 3) * 3, y - 1, 5, 2, moss); R(x + 3 + (q % 3) * 3, y - 2, 2, 1, mossL); }
    if (q % 3 === 0) R(x + (q % 2 ? 1 : 12), y + hgt - 3, 3, 2, 'rgba(70,90,50,.5)'); }      // (moss on some, and green where the wet stands on it)
  // posts, and the rope from one to the next
  for (let q = 0; q < N; q += 2) { const x = sx(q) + 7, y = sy(q); R(x, y - 18, 2, 18, pile); R(x, y - 19, 2, 1, '#7a6a52'); if (q + 2 < N) { const x2 = sx(q + 2) + 7, y2 = sy(q + 2); for (let k = 0; k <= 12; k++) { const u = k / 12; R(Math.round(x + (x2 - x) * u), Math.round(y - 16 + (y2 - y) * u + Math.sin(u * Math.PI) * 4), 3, 1, rope); } } }
  // a rag on a pole at this end, and the lamp on its pole at the far
  { const wv = frozen ? 0 : Math.round(Math.sin(T * 2.3) * (1 + gust * 3)); R(70, 98, 2, 52, pile); R(72, 100, 10 + wv, 4, '#7a2a20'); R(72, 104, 7 + wv, 4, '#8a3428'); R(72, 108, 4, 3, '#7a2a20'); }
  R(530, 96, 2, 50, pile); R(524, 96, 14, 2, pile); R(526, 98, 8, 9, lit ? '#f5c04a' : '#c9c0aa'); R(526, 98, 8, 1, '#4a4038'); R(526, 106, 8, 1, '#4a4038'); if (lit) { R(528, 100 - fl, 4, 5 + fl, '#fff0b0'); E.fire(530, 102, 28); for (let r = 0; r < 6; r++) R(524 + (r % 2) * 2, 160 + r, 10, 1, `rgba(245,192,74,${(0.3 * (1 - r / 6)).toFixed(3)})`); }
  // a punt tied under it
  { const bob = Math.round(Math.sin(T * 1.1) * 1); R(228, 160 + bob, 70, 2, 'rgba(20,30,26,.5)'); R(230, 154 + bob, 66, 6, '#3a322a'); R(230, 154 + bob, 66, 1, '#5a4a3a'); R(226, 153 + bob, 6, 4, '#3a322a'); R(294, 152 + bob, 6, 5, '#3a322a'); R(234, 156 + bob, 58, 2, '#241e18'); R(250, 140 + bob, 1, 16, rope); R(262, 150 + bob, 30, 2, rope); }
  // what the marsh has kept: a hat, by the third stone
  { const hb = Math.round(Math.sin(T * 0.9 + 2) * 1); R(162, 160 + hb, 12, 2, '#8a7a52'); R(165, 157 + hb, 6, 3, '#a89a70'); }
  // reeds; lily leaves; and a heron, which does not move for anybody on the bank
  for (let i = 0; i < 70; i++) { const u = wildHash(i, 4, 4902), x = Math.round(u * 588), y = i % 3 ? 170 + (i % 3) : 150 + (i * 7) % 16, lean = Math.round(Math.sin(T * 1.2 + i) * (0.6 + gust * 2)); if (i % 3 !== 0 || x < 86 || x > 520) { R(x, y - 7, 1, 8, reed); R(x + 2 + lean, y - 10, 1, 11, reedL); if (i % 4 === 0) R(x + 2 + lean, y - 12, 1, 3, '#5a4326'); } }
  for (const [cx, cy, n] of [[124, 168, 9], [352, 169, 11], [452, 168, 8], [508, 166, 7], [206, 169, 6]]) for (let i = 0; i < n; i++) { const x = cx + Math.round((wildHash(i, cx, 4903) - 0.5) * 26), hgt = 9 + Math.round(wildHash(i, cx, 4904) * 9), lean = Math.round(Math.sin(T * 1.2 + i + cx) * (0.6 + gust * 2.4)); for (let q = 0; q < hgt; q += 3) R(x + Math.round(lean * q / hgt), cy - q - 2, 1, 3, i % 2 ? reed : reedL); if (i % 3 === 0) R(x + lean - 1, cy - hgt - 4, 3, 5, '#5a4326'); else R(x + lean, cy - hgt - 1, 1, 2, reedL); }      // and where they stand thick, with their heads
  if (!frozen) [[330, 164], [396, 160], [118, 164], [470, 166]].forEach(([px, py]) => { landBlob(R, px, py, 6, 2, '#4a7a4a'); R(px - 1, py - 1, 3, 1, '#6a9a5a'); });
  if (night < 0.7) landFaint(E, landBy(night, 0.7), () => { { const dip = (Math.sin(T * 0.5) > 0.85) ? 4 : 0, ex = 486, ey = 162; R(ex, ey - 11, 1, 11, '#8a929c'); R(ex + 3, ey - 11, 1, 11, '#8a929c'); R(ex - 3, ey - 17, 10, 6, '#a2aab4'); R(ex - 3, ey - 17, 10, 1, '#c8ced6'); R(ex + 5, ey - 24 + dip, 2, 8, '#a2aab4'); R(ex + 6, ey - 26 + dip, 4, 3, '#c8ced6'); R(ex + 10, ey - 25 + dip, 5, 1, '#e3b04a'); R(ex + 6, ey - 27 + dip, 3, 1, '#1c1310'); R(ex - 4, ey, 12, 1, waterH); } });
  // lights over the water, after dark
  if (night > 0.6) landFaint(E, landAfter(night, 0.6), () => { for (let q = 0; q < 3; q++) { const lx = 160 + q * 130 + Math.sin(T * 0.4 + q * 2) * 30, ly = 128 + Math.cos(T * 0.3 + q) * 6; if (Math.sin(T * 1.7 + q * 2.4) > -0.3) { R(lx, ly, 3, 3, '#d8fff0'); R(lx - 1, ly + 1, 5, 1, '#b8f0d8'); } } });
  // ---- the bank ----
  R(0, 168, 590, 22, mud); landFringe(E, 168, mudD, 4, true); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 172 + Math.round(wildHash(i, 8, 17) * 16), 3 + (i % 3) * 2, 1, i % 3 ? mudD : mudL);
  E.bare(() => { for (let i = 0; i < 20; i++) { const tx = (i * 211 + 60) % 580, ty = 173 + (i * 7) % 14; R(tx, ty, 6, 2, mudD); R(tx, ty - 1, 5, 1, reed); R(tx + 1, ty - 3, 1, 2, reedL); R(tx + 4, ty - 2, 1, 1, reed); } });
  landFoot(E, 168);
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 170, 20); ctx.globalAlpha = 0.72 * E.snow; ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // somebody crossing: stone to stone, a hand on the rope
  if (night < 0.85) people.push([150, () => { const u = (T * 0.02) % 2, k = u < 1 ? u : 2 - u, go = landGo(E, night, 0.85, k * (N - 1)), ex = go.home < (N - 1) / 2 ? -6 : N + 4, fq = go.x0 + (ex - go.x0) * go.k, q0 = Math.floor(fq), fr = fq - q0, on = q => clamp(q, 0, N - 1), px = Math.round(sx(fq) + 8), py = Math.round(sy(on(q0)) + (sy(on(q0 + 1)) - sy(on(q0))) * fr - (fq > 0 && fq < N - 1 ? Math.sin(fr * Math.PI) * 3 : 0)), d = go.k ? ((ex > go.x0) === go.out ? 1 : -1) : u < 1 ? 1 : -1; E.P(px, py, d, { tunic: '#7a6a4a', skin: '#b8865c', hair: '#3a2a1c', moving: true, walk: T * 6, on: (P, A) => { P(-7, -28, 5, 10, '#8a7a5a'); A(-7, -28, 5, 1, '#a89a70'); A(-7, -19, 5, 1, '#6a5c40'); } }); if (lit) { R(px + d * 6 - (d < 0 ? 2 : 0), py - 24, 3, 4, '#f5c04a'); E.fire(px + d * 7, py - 22, 12); } }]);      // (a pack on his back; and, after dark, a light)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => landBand(E, [[544, 178], [562, 186], [580, 178]])]);      // men who take a toll that nobody set
    else people.push([180, () => { E.P(560, 180, -1, townsman(0)); }]);
  }
  // Glycon, of the main story (saga.js), held between two of Senator Aquila's men in his blue, and Vettius before them with the writ
  if (f.tale) { const blue = '#2f6db8', pull = Math.sin(T * 2.2) > 0.6 ? 1 : 0;
    people.push([180, () => E.P(452, 180, -1, { staff: 1, tunic: '#7d8a6a', skin: '#d9ae86', hair: '#c9c4b8', item: 'bag', face: 'up', hand: [-6, -20], far: [5, -20] })],      // (his arms held out by the men either side)
      [184, () => E.P(438, 184 - pull, 1, { staff: 1, tunic: blue, skin: '#c48a5e', hair: '#2a1c14', hand: [6, -21] })], [178, () => E.P(468, 178, -1, { staff: 1, tunic: blue, skin: '#b8805a', hair: '#3a2a1c', hand: [-6, -21] })],
      [182, () => E.P(414, 182, -1, { staff: 1, tunic: blue, skin: '#a8724e', hair: '#1e1612', item: 'scroll', cloak: '#1d4577' })]); }      // (Vettius, with the Senator's writ)
  // the school; and, sat to their lines, a float out on the black water for each
  people.push(...landParty(E, { from: 0, mule: [22, 182], lanista: [70, 182],
    at: [[52, 181], [36, 187], [20, 181], [6, 188], [60, 189], [28, 177], [44, 176], [12, 178]], rest: f.used ? CAUSEWAY_LINES : null, sit: true,
    holds: (x, y) => { const bite = Math.sin(T * 0.7 + x * 0.05) > 0.9, fy = 163 + (bite ? 2 : Math.round(Math.sin(T * 1.5 + x) * 0.6)) - y; return { hand: [3, -15], on: (P, A) => { P(4, -30, 1, 16, '#8a6a3a'); for (let k = 1; k <= 10; k++) A(Math.round(4 + k * 1.6), Math.round(-30 + (fy + 30) * (k / 10) * (k / 10)), 1, 1, 'rgba(232,226,210,.6)'); P(19, fy, 3, 2, bite ? '#e8e2d2' : '#c23b2e'); if (bite) A(14, fy + 2, 12, 1, 'rgba(200,212,204,.9)'); } }; } }));
  E.byDepth(people);
  landShown(E, CAUSEWAY.name, f);
} };

// =====================================================================================================
// THE CHARCOAL BURNERS
// In Greywood, in a clearing they have felled themselves: black ground, the cordwood stacked ready, and the clamp:
// a hill of it under turf, with the fire showing in its vents and the smoke going up from its crown. They watch it
// day and night. Their hut, the sacks of what they make, an axe in a stump, a rake. Black men, black dogs, and the
// best-kept fire in the forest, which a school may sit at.
// =====================================================================================================
const CHARCOAL = { name: $t('lands.CHARCOAL.name.the_charcoal_burners') };
const CHARCOAL_SEATS = [[358, 178, 1], [370, 187, 1], [344, 187, 1], [424, 178, -1], [412, 187, -1], [438, 187, -1], [332, 178, 1], [450, 178, -1]];      // (where at their fire each man sits)
function charcoalFacts() {
  const sites = landSites(CHARCOAL.name), w = widowerTale();
  return { miller: !!w && !w.done && w.step === 2, used: landUsed(CHARCOAL.name), ...landFolk(sites) };
}
LAND_SCENES[CHARCOAL.name] = { key: 'land_charcoal', facts: charcoalFacts,
  // the black ground before the clamp
  walk: { top: 152, foot: 189, start: [70, 182],
    rest: f => (f.used ? CHARCOAL_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [526, 122, 590, 162] : [552, 138, 576, 182], at: f.errand.kind === 'errand_fight' ? [508, 180] : [540, 182], mark: f.errand.kind === 'errand_fight' ? [560, 114] : [564, 132], go: () => landMeet(f.errand) });
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_the_old_burner_by_the'), box: [360, 148, 384, 174], at: [352, 180], mark: [372, 142], go: () => landMeet(f.tale) });
    if (f.miller) out.push({ id: 'gnaeus', name: $t('lands.spots.name.gnaeus_the_miller'), box: [277, 142, 303, 184], look: $t('lands.spots.look.gnaeus_with_his_hand_on') });
    out.push({ id: 'clamp', name: $t('lands.spots.name.the_clamp'), box: [196, 96, 318, 150], at: [258, 178], look: $t('lands.spots.look.a_stack_of_cordwood_the_height') });
    out.push({ id: 'burner', name: $t('lands.spots.name.the_burner_with_the_rake'), box: [316, 130, 350, 170], at: [306, 180], look: $t('lands.spots.look.black_to_the_eyes_where_the_turf') });
    out.push({ id: 'wood', name: $t('lands.spots.name.the_cordwood'), box: [70, 128, 162, 166], at: [116, 178], look: $t('lands.spots.look.oak_and_beech_cut_to_a_length') });
    out.push({ id: 'sacks', name: $t('lands.spots.name.the_sacks'), box: [488, 140, 536, 168], at: [512, 180], look: $t('lands.spots.look.what_they_make_light_as_bread') });
    out.push({ id: 'dog', name: $t('lands.spots.name.a_black_dog'), box: [396, 154, 430, 170], at: [414, 180], look: $t('lands.spots.look.it_was_not_black_when_it_was') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_charcoal = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = charcoalFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const grass = ['#6f8f48', '#778a44', '#7e7a44', '#6e7254'][SE], C1 = '#3a342c', C2 = '#4a443a', C3 = '#2a2620', C4 = '#241f1a', turfC = SE === 3 ? '#5a5a44' : '#5a6a3a', wood = '#7a5a34', woodL = '#94703f', woodD = '#5e4426', cut = '#c9a763', ember = '#e2702a';
  const { scn, me, nearTo } = landHere(CHARCOAL.name);
  const lit = night > 0.4, fl = Math.sin(T * 9) > 0 ? 1 : 0;
  // ---- Greywood, and the clearing felled in it ----
  landGreywood(E, { h: 36, key: 'charcoal', skip: (tx, i) => tx > 150 && tx < 440 && i % 2 === 1 });
  landGlade(E, grass, { clear: [0, 590] });
  for (const [sx, sy] of [[60, 134], [130, 128], [352, 130], [440, 134], [520, 128], [300, 126], [200, 132]]) { R(sx, sy, 10, 6, woodD); R(sx, sy, 10, 2, cut); R(sx + 3, sy + 1, 4, 1, woodL); R(sx - 1, sy + 6, 12, 1, 'rgba(0,0,0,.2)'); }      // stumps
  landAir(E, 124, { far: 0 });
  E.wet(124);
  landSnow(E, 124, 66);
  landBlob(R, 290, 160, 250, 12, 'rgba(30,26,22,.42)'); landBlob(R, 260, 164, 150, 6, 'rgba(20,18,14,.4)');                                                       // black ground
  // ---- the cordwood, stacked ready; an axe in a stump ----
  for (const [lx, ly, n] of [[72, 164, 5], [118, 164, 4]]) { E.stands(ly, { deep: 6 }); for (let r = 0; r < n; r++) { R(lx, ly - 7 - r * 7, 42, 7, r % 2 ? wood : '#6e5030'); R(lx, ly - 7 - r * 7, 42, 1, woodL); for (let q = 0; q < 42; q += 7) { R(lx + q + 1, ly - 6 - r * 7, 5, 5, cut); R(lx + q + 3, ly - 4 - r * 7, 1, 1, woodD); } } } E.stands(); R(70, 164, 92, 2, 'rgba(0,0,0,.2)');      // (each stack goes back by the length of its logs)
  E.stands(164); R(168, 154, 16, 10, woodD); R(168, 154, 16, 2, cut); R(176, 134, 2, 20, '#6b4f2c'); R(172, 132, 8, 5, '#8f8a84'); R(172, 132, 8, 1, '#c1c7cc'); E.stands();
  // ---- the clamp: a hill of it under turf, the vents with the fire showing, and the smoke from its crown ----
  const CX = 258, RXc = 66, RYc = 66;
  R(CX - RXc - 6, 164, RXc * 2 + 14, 3, 'rgba(0,0,0,.25)'); landCast(E, CX - RXc + 8, 164, RXc * 2 - 16, 60);
  E.stands(164, { deep: 12 });      // (it fills the back of the ground from its foot: nobody stands in it)
  for (let dy = -RYc; dy <= 0; dy++) { const w = Math.round(RXc * Math.pow(1 - (dy * dy) / (RYc * RYc), 0.42)), y = 164 + dy; R(CX - w, y, w * 2, 1, dy % 5 === 0 ? C3 : C1); R(CX - w, y, Math.max(2, Math.round(w * 0.22)), 1, C2); R(CX + w - Math.max(2, Math.round(w * 0.3)), y, Math.max(2, Math.round(w * 0.3)), 1, C4); }
  for (let q = 0; q < 60; q++) { const a = wildHash(q, 1, 5001) * Math.PI, rr = Math.sqrt(wildHash(q, 2, 5002)), tx = Math.round(CX + Math.cos(a) * RXc * rr * 0.9), ty = Math.round(164 - Math.sin(a) * RYc * rr * 0.92); R(tx, ty, 5 + (q % 3) * 3, 2, [C2, C3, turfC][q % 3]); }      // the turf it is clamped under
  R(CX - 16, 96, 32, 4, '#5a5348'); R(CX - 8, 94, 16, 2, '#8a8478');
  for (const [vx, vy] of [[214, 146], [242, 154], [276, 150], [300, 142], [228, 124], [286, 122], [256, 136]]) { R(vx, vy, 5, 4, C4); R(vx + 1, vy + 1, 3, 2, fl ? '#f5c04a' : ember); if (lit) { ctx.globalAlpha = 0.25; landBlob(R, vx + 2, vy + 2, 7, 5, ember); ctx.globalAlpha = 1; } }      // the vents
  E.stands();
  for (let q = 0; q < 9; q++) { const u = (T * 0.1 + q / 9) % 1; ctx.globalAlpha = 0.5 * (1 - u); R(Math.round(CX - 4 + Math.sin(u * 5 + q) * 6 + u * gust * 60), Math.round(92 - u * 80), 6 + Math.round(u * 12), 5 + Math.round(u * 4), q % 3 ? '#c8c8c8' : '#a8a8a4'); } ctx.globalAlpha = 1;
  if (lit) E.fire(CX, 140, 40);
  // a ladder laid up it, a shovel, and a heap of turf ready
  E.stands(164); landLimb(R, 322, 164, 300, 110, 2, 2, woodD, 0, 0); landLimb(R, 332, 164, 310, 110, 2, 2, woodD, 0, 0); for (let q = 0; q < 6; q++) R(319 - q * 4, 156 - q * 8, 12, 1, wood);
  E.stands(165); landBlob(R, 196, 162, 12, 4, turfC); R(186, 158, 16, 1, shade(turfC, 1.2)); E.stands();
  // ---- their hut, and the sacks of what they make ----
  R(444, 164, 62, 2, 'rgba(0,0,0,.2)'); E.stands(164, { deep: 12 }); R(448, 132, 54, 32, '#7a6a4a'); R(448, 132, 4, 32, '#94845c'); R(494, 132, 8, 32, 'rgba(30,20,10,.2)'); for (let q = 0; q < 14; q++) R(442 + q, 132 - q, 66 - q * 2, 1, q % 2 ? '#5e4c3a' : '#6e5c48'); R(442, 132, 66, 2, '#4a3c2e'); R(466, 142, 14, 22, '#2a1c14'); R(464, 140, 18, 2, woodD); if (lit) { ctx.globalAlpha = 0.5; R(468, 144, 10, 20, '#f0c060'); ctx.globalAlpha = 1; }      // (the hut goes back as far as the ground does; the sacks beside it by less)
  E.stands(164, { deep: 5 }); for (const [sx, sy] of [[490, 164], [506, 164], [522, 164], [498, 152], [514, 153]]) { R(sx, sy - 12, 14, 12, C3); R(sx, sy - 12, 14, 2, C2); R(sx + 10, sy - 10, 4, 10, C4); R(sx + 4, sy - 15, 5, 3, '#6a5a3a'); } E.stands(164); R(540, 132, 2, 32, '#6b4f2c'); R(534, 130, 14, 3, '#8f8a84'); E.stands();      // (and a rake)
  // ---- the black ground before it ----
  R(0, 168, 590, 22, '#4a4438'); landFringe(E, 168, '#3a342c', 5); for (let i = 0; i < 140; i++) R((i * 97 + 13) % 588, 171 + Math.round(wildHash(i, 8, 18) * 17), 3, 1, i % 3 ? '#3a342c' : i % 2 ? '#5a5448' : C3);
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], sooty = { tunic: '#3a342c', skin: '#5a4a3e', hair: '#1c1612' };
  // the burner with the rake: round the clamp, stopping where it smokes
  people.push([168, () => { const near = nearTo(336, 180, 60), u = (T * 0.03) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, bx = near ? 336 : Math.round(332 + tri * 26), d = near ? (me.x > bx ? 1 : -1) : -1, work = !near && Math.sin(T * 2.4) > 0; E.P(bx, 168, d, Object.assign({ moving: false, hand: [3, work ? -20 : -23], on: (P, A) => { const y = work ? -19 : -22; P(5, y, 18, 1, '#6b4f2c'); P(22, y - 2, 4, 6, '#8f8a84'); A(22, y - 2, 4, 1, '#b4aea6'); A(1, -33, 1, 1, '#e8e2d2'); } }, sooty)); }]);      // (and the whites of his eyes)
  if (scn && f.miller) scn.millerWas = true;
  if (f.miller || (scn && scn.millerWas)) people.push([183, () => E.P(290, 183, 1, { staff: 1, tunic: '#b8a888', skin: '#c9966c', hair: '#8a8a8a', face: f.miller ? 'down' : undefined })]);      // the miller, come to settle what he owes (TALES.widower)
  // their fire, and the one who sits at it; and a black dog
  people.push([181, () => { for (let q = 0; q < 8; q++) { const an = q / 8 * Math.PI * 2; R(Math.round(391 + Math.cos(an) * 9), Math.round(180 + Math.sin(an) * 3), 3, 2, '#6a655c'); } R(385, 179, 13, 2, C3); R(388, 177, 7, 2, woodD); for (const tx of [382, 400]) R(tx, 160, 1, 20, woodD); R(382, 160, 19, 1, woodD); R(391, 161, 1, 8, '#3a3f48'); R(386, 168, 11, 8, '#3a3f48'); R(385, 167, 13, 1, '#5a5f68'); E.flame(391, 180, 6); E.fire(391, 175, lit ? 26 : 12); }]);
  if (!f.used || f.tale) people.push([172, () => landSitter(R, 372, 172, 1, Object.assign({ turn: false }, sooty))]);      // (old Carbo, when there is a story to be had of him: he keeps his place by the fire whoever sits down at it)
  people.push([169, () => { const up = nearTo(414, 180, 40); E.animal('hound', 414, 169, -1, up ? { c: C3, seed: 3, wag: true } : { c: C3, seed: 3, lie: true, up: Math.sin(T * 0.4) > 0.7 }); }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([160, () => { for (let q = 0; q < 3; q++) E.animal('wolf', 554 + q * 16, 150 + (q % 2) * 8, -1, { seed: q + 1, low: Math.sin(T * 0.7 + q * 2) > 0.5 ? 6 : 0 }); }]);      // wolves, at the edge of the trees
    else people.push([179, () => { E.P(564, 179, -1, townsman(5)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [22, 182], lanista: [70, 182],
    at: [[52, 181], [36, 187], [20, 181], [6, 188], [60, 189], [28, 175], [44, 174], [12, 176]], rest: f.used ? CHARCOAL_SEATS : null, sit: true,
    holds: (x, y, d, look) => (Math.sin(T * 1.2 + x) > 0.4 ? { hand: [6, -17], on: P => P(7, -19, 2, 2, shade(look.skin, 0.76)) } : null) }));
  E.byDepth(people);
  landShown(E, CHARCOAL.name, f);
} };

// =====================================================================================================
// THE HUNTERS' LODGE
// In Greywood: a house of logs, the ends of them showing at each corner, under a roof of split shingle with a stone
// chimney; the spread of a stag's antlers over the door, and a boar on the wall. A hide is stretched on a frame at
// one end, and at the other the game is hung up out of reach. A dog is asleep by the door, and a hunter is about
// the yard. Boar on the wall, and room for a dozen. They sell venison, hung a week. They will not sell the liver.
// =====================================================================================================
const LODGE = { name: $t('lands.LODGE.name.the_hunters_lodge') };
const LODGE_SEATS = [[436, 178, 1], [448, 187, 1], [422, 187, 1], [502, 178, -1], [490, 187, -1], [516, 187, -1], [410, 179, 1], [528, 179, -1]];      // (where at the fire in the yard each man sits)
function lodgeFacts() {
  const sites = landSites(LODGE.name);
  return { used: landUsed(LODGE.name), ...landFolk(sites) };
}
LAND_SCENES[LODGE.name] = { key: 'land_lodge', facts: lodgeFacts,
  // the yard, trodden
  walk: { top: 152, foot: 189, start: [60, 182],
    rest: f => (f.used ? LODGE_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [526, 122, 590, 164] : [548, 138, 572, 182], at: f.errand.kind === 'errand_fight' ? [508, 180] : [536, 182], mark: f.errand.kind === 'errand_fight' ? [560, 114] : [560, 132], go: () => landMeet(f.errand) });
    out.push({ id: 'hunter', name: $t('lands.spots.name.a_hunter'), box: [520, 128, 548, 170], at: [506, 180], look: $t('lands.spots.look.green_wool_a_bow_he_has_not') });
    out.push({ id: 'door', name: $t('lands.spots.name.over_the_door'), box: [262, 96, 322, 122], at: [292, 178], look: $t('lands.spots.look.the_spread_of_a_stags_antlers') });
    out.push({ id: 'game', name: $t('lands.spots.name.the_game_hung_up'), box: [416, 84, 480, 140], at: [448, 178], look: $t('lands.spots.look.a_roe_two_hares_and_a_brace_of') });
    out.push({ id: 'hide', name: $t('lands.spots.name.a_hide_on_a_frame'), box: [100, 104, 160, 162], at: [130, 178], look: $t('lands.spots.look.a_red_deers_scraped_and_laced') });
    out.push({ id: 'dog', name: $t('lands.spots.name.a_dog_asleep'), box: [318, 156, 350, 170], at: [334, 180], look: $t('lands.spots.look.it_hunts_in_its_sleep_its_legs') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_lodge = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = lodgeFacts(), SE = E.season, night = sky.night, gust = wx.gust || 0;
  const grass = ['#6f8f48', '#778a44', '#7e7a44', '#6e7254'][SE], L1 = '#7a5a34', L2 = '#5e4426', LL = '#94703f', LE = '#b8904f', RF = '#5a4a3a', RFL = '#7a6a52', RFD = '#4a3c2e', pole = '#6b4f2c', bone = '#e8e2d2';
  const { scn, me, nearTo } = landHere(LODGE.name);
  // what the place remembers while it is looked at: game just bought (gameT)
  if (scn && scn.usedWas === false && f.used) scn.gameT = T;
  if (scn) scn.usedWas = !!f.used;
  const gameU = scn && scn.gameT !== undefined ? T - scn.gameT : 99, lit = night > 0.4;
  // ---- Greywood, and the glade the lodge stands in ----
  landGreywood(E, { h: 40, key: 'lodge' });
  landGlade(E, grass, { clear: [90, 500] });
  landBlob(R, 300, 164, 240, 6, 'rgba(150,126,82,.42)');
  landAir(E, 124, { far: 0 });
  E.wet(124);
  landSnow(E, 124, 66);
  // ---- a hide stretched on a frame ----
  E.stands(164); R(102, 106, 3, 58, pole); R(156, 106, 3, 58, pole); R(102, 106, 57, 3, pole); R(102, 154, 57, 2, pole);
  { R(114, 116, 34, 34, '#b8905a'); R(114, 116, 34, 2, '#d0a870'); R(110, 112, 8, 8, '#b8905a'); R(144, 112, 8, 8, '#b8905a'); R(110, 146, 8, 8, '#b8905a'); R(144, 146, 8, 8, '#b8905a'); R(122, 124, 18, 18, '#a07848'); for (const [hx, hy] of [[106, 110], [152, 110], [106, 152], [152, 152], [130, 108], [130, 154]]) R(hx, hy, 4, 1, '#e8dcc0'); } E.stands();
  // ---- the lodge ----
  const X0 = 196, X1 = 392, WT = 98;
  R(X0 - 6, 164, X1 - X0 + 14, 3, 'rgba(0,0,0,.22)'); landCast(E, X0, 164, X1 - X0, 74); landCast(E, 102, 164, 57, 56, 0.7); landCast(E, 418, 164, 62, 76, 0.5);
  E.stands(164, { deep: 12 });      // (the house goes back as far as the ground does: nobody stands in it)
  for (let r = 0; r < 11; r++) { const y = WT + r * 6; R(X0, y, X1 - X0, 6, r % 2 ? L1 : '#6e5030'); R(X0, y, X1 - X0, 1, LL); R(X0, y + 5, X1 - X0, 1, L2); for (let q = 0; q < 8; q++) R(X0 + 14 + q * 24 + (r % 2) * 9, y + 2, 8, 1, 'rgba(60,40,20,.25)'); }
  R(X1 - 16, WT, 16, 66, 'rgba(30,20,10,.18)');
  for (const cx of [X0 - 4, X1 - 4]) for (let r = 0; r < 11; r++) { R(cx, WT + r * 6, 8, 5, LL); R(cx, WT + r * 6, 8, 1, LE); R(cx + 2, WT + r * 6 + 2, 3, 2, L2); }      // the ends of the logs at each corner
  for (let q = 0; q < 34; q++) { const k = q / 34, half = Math.round((X1 - X0) / 2 + 14 - k * 30); R((X0 + X1) / 2 - half, WT - q, half * 2, 1, q % 4 === 0 ? RFD : RF); if (q % 4 === 1) for (let s = 0; s < half * 2; s += 10) R((X0 + X1) / 2 - half + s + (q % 8 ? 5 : 0), WT - q, 1, 3, RFD); } R(X0 - 14, WT, X1 - X0 + 28, 2, RFD); R((X0 + X1) / 2 - 86, WT - 34, 172, 2, RFL);
  // the stone chimney, and its smoke
  R(344, 48, 20, 30, '#8f8a84'); R(344, 48, 4, 30, '#b5aea4'); R(358, 50, 6, 28, '#6a665e'); R(342, 46, 24, 3, '#77736a'); for (let q = 0; q < 4; q++) R(346 + (q % 2) * 8, 54 + q * 6, 8, 1, '#6a665e');
  for (let q = 0; q < 6; q++) { const u = (T * 0.13 + q / 6) % 1; ctx.globalAlpha = 0.4 * (1 - u); R(Math.round(350 + Math.sin(u * 5 + q) * 4 + u * gust * 40), Math.round(44 - u * 44), 5 + Math.round(u * 7), 4, '#d8d4cc'); } ctx.globalAlpha = 1;
  // the door, and the spread of the antlers over it; a window; and the boar on the wall
  R(278, 122, 28, 42, '#2a1c14'); R(276, 120, 32, 2, L2); R(276, 120, 2, 44, L2); R(306, 120, 2, 44, L2); R(291, 122, 2, 42, '#4a3320'); if (lit) { ctx.globalAlpha = 0.55; R(280, 124, 24, 40, '#e8a040'); ctx.globalAlpha = 1; E.glow(292, 144, 18); }
  { const ax = 292, ay = 116; R(ax - 4, ay - 4, 9, 6, bone); R(ax - 2, ay + 2, 5, 3, '#c8c0a8'); for (const s of [-1, 1]) { landLimb(R, ax + s * 3, ay - 3, ax + s * 26, ay - 16, 2, 1, bone, 0, 0); for (let q = 1; q < 5; q++) landLimb(R, ax + s * (3 + q * 5), ay - 3 - Math.round(q * 2.8), ax + s * (2 + q * 5), ay - 12 - Math.round(q * 2.8), 1, 1, bone, 0, 0); } }
  R(328, 126, 26, 20, lit ? '#f5c04a' : '#2a1c14'); R(326, 124, 30, 2, LL); R(326, 146, 30, 2, LL); R(340, 126, 2, 20, LL); R(328, 135, 26, 1, LL);
  { const bx = 224, by = 118; R(bx - 2, by - 4, 30, 26, '#5a4326'); R(bx - 2, by - 4, 30, 2, LL); landBlob(R, bx + 12, by + 8, 11, 9, '#3a2e26'); R(bx + 4, by + 8, 16, 10, '#3a2e26'); R(bx + 6, by + 16, 12, 5, '#4a3a30'); R(bx + 8, by + 19, 2, 1, '#1c1310'); R(bx + 14, by + 19, 2, 1, '#1c1310'); R(bx + 4, by + 14, 2, 6, bone); R(bx + 18, by + 14, 2, 6, bone); R(bx + 6, by + 6, 2, 2, '#e8c040'); R(bx + 16, by + 6, 2, 2, '#e8c040'); R(bx + 1, by - 1, 4, 5, '#3a2e26'); R(bx + 19, by - 1, 4, 5, '#3a2e26'); }
  R(246, 150, 22, 14, L2); R(246, 150, 22, 2, LL); R(250, 146, 14, 4, '#3a3f48'); E.stands();                                                                   // a bench by the door, and a pot on it
  // ---- the game, hung up out of reach ----
  E.stands(164); R(420, 86, 3, 78, pole); R(474, 86, 3, 78, pole); R(416, 86, 66, 3, pole);
  const sg = Math.round(Math.sin(T * 0.9) * 1), hung = !(f.used && gameU > 1.2);
  if (hung) { R(432 + sg, 89, 1, 6, '#c9b890'); R(426 + sg, 95, 14, 26, '#8a6a4a'); R(426 + sg, 95, 3, 26, '#a8834a'); R(424 + sg, 120, 6, 12, '#8a6a4a'); R(436 + sg, 120, 5, 14, '#8a6a4a'); R(428 + sg, 132, 2, 6, '#3a2a1c'); R(438 + sg, 134, 2, 6, '#3a2a1c'); R(430 + sg, 92, 6, 5, '#8a6a4a'); R(432 + sg, 100, 6, 10, '#d8c8a8'); }      // a roe
  else R(432, 89, 1, 8, '#c9b890');
  for (const [hx, c] of [[450, '#b8a890'], [460, '#a89878']]) { R(hx - sg, 89, 1, 5, '#c9b890'); R(hx - 2 - sg, 94, 6, 16, c); R(hx - 2 - sg, 94, 2, 16, shade(c, 1.15)); R(hx - 3 - sg, 108, 3, 8, c); R(hx + 2 - sg, 108, 3, 9, c); }      // two hares
  R(468 + sg, 89, 1, 4, '#c9b890'); R(466 + sg, 93, 5, 9, '#5a6a4a'); R(467 + sg, 102, 2, 12, '#8a5a3a'); R(469 + sg, 102, 2, 10, '#6a4a2a'); E.stands();                                // and something with a long tail
  // ---- the yard ----
  R(0, 168, 590, 22, '#8a7a56'); landFringe(E, 168, shade(grass, 0.8), 5); for (let i = 0; i < 130; i++) R((i * 97 + 13) % 588, 171 + Math.round(wildHash(i, 8, 18) * 17), 3, 1, i % 3 ? '#786a48' : '#9c8c66');
  E.stands(170, { open: true }); for (let i = 0; i < 12; i++) { const gx = (i * 173 + 12) % 580, sw = Math.round(Math.sin(T * 1.4 + i) * (0.5 + gust * 2)); if (gx > 180 && gx < 540) continue; R(gx, 166, 1, 5, '#5a7a3a'); R(gx + 2 + sw, 163, 1, 8, '#7a9a4a'); } E.stands();      // (tufts of grass: walked through)
  E.wetOn(168);
  if (E.snow > 0.03) { landSnow(E, 168, 22); ctx.globalAlpha = 0.72 * E.snow; for (let q = 0; q < 10; q++) R((X0 + X1) / 2 - 84 + q * 3, WT - 34 + q, 168 - q * 6 + 40, 1, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], hu = { tunic: '#5a6a3a', skin: '#b8865c', hair: '#6a4a2a' };
  // a dog asleep by the door: its tail going, and its legs; up, for whoever comes near
  people.push([169, () => { const up = nearTo(334, 180, 44); E.animal('hound', 334, 169, up && me.x > 334 ? 1 : -1, up ? { c: '#4e3e2c', seed: 4, wag: true } : { c: '#4e3e2c', seed: 4, lie: true, wag: Math.sin(T * 0.5) > 0.6 }); }]);      // (asleep, its tail goes now and then: it is after something)
  // a hunter about the yard, his bow in his hand; he cuts down the roe, when it is bought
  people.push([170, () => { const near = nearTo(534, 180, 60), fetch = f.used && gameU < 5, u = (T * 0.03) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2;
    if (fetch) { const k = gameU < 1.2 ? 0 : (gameU - 1.2) / 3.8, hx = Math.round(446 + k * 22), hy = 170; E.P(hx, hy, 1, Object.assign({ moving: k > 0, walk: T * 8 }, hu)); if (gameU < 1.2) R(hx - 2, hy - 46, 2, 12, hu.skin); else { R(hx + 4, hy - 30, 12, 9, '#8a6a4a'); R(hx + 4, hy - 30, 12, 1, '#a8834a'); } return; }
    const hx = near ? 534 : Math.round(520 + tri * 44), d = near ? (me.x > hx ? 1 : -1) : u < 0.5 ? 1 : -1; E.P(hx, 170, d, Object.assign({ moving: !near, walk: T * 5, on: (P, A) => { for (let q = 0; q < 26; q++) P(-7 - Math.round(Math.sin((q / 26) * Math.PI) * 4), -32 + q, 1, 1, pole); A(-7, -32, 1, 26, 'rgba(232,226,210,.5)'); P(-5, -30, 3, 12, '#6a4a2a'); A(-5, -30, 1, 12, '#4f3620'); P(-4, -34, 1, 4, bone); } }, hu)); }]);      // (and his quiver)
  // the fire in the yard, and what is turning over it
  people.push([181, () => { for (let q = 0; q < 8; q++) { const an = q / 8 * Math.PI * 2; R(Math.round(469 + Math.cos(an) * 9), Math.round(180 + Math.sin(an) * 3), 3, 2, '#6a655c'); } R(463, 179, 13, 2, '#3a2a1c'); R(466, 177, 7, 2, L2);
    if (f.used) { for (const tx of [458, 480]) { R(tx, 160, 1, 20, pole); R(tx - 1, 159, 3, 2, pole); } R(456, 164, 28, 1, '#3a3f48'); if (gameU > 5) { const tn = (Math.sin(T * 1.5) > 0) ? 1 : 0; R(463, 160 + tn, 14, 7 - tn, '#8a4a3a'); R(463, 160 + tn, 14, 1, '#a85a48'); R(477, 162, 4, 3, '#7a3a2a'); } E.flame(469, 180, 7); E.fire(469, 174, lit ? 28 : 13); for (let q = 0; q < 3; q++) { const uu = (T * 0.3 + q * 0.33) % 1; ctx.globalAlpha = 0.35 * (1 - uu); R(467 + q * 2 + Math.sin(uu * 6 + q) * 2, 156 - uu * 20, 3, 3, '#e8e4dc'); } ctx.globalAlpha = 1; } }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([162, () => { for (let q = 0; q < 3; q++) E.animal('wolf', 546 + q * 18, 152 + (q % 2) * 8, -1, { seed: q + 1, low: Math.sin(T * 0.7 + q * 2) > 0.5 ? 6 : 0 }); }]);      // wolves, at the edge of the trees
    else people.push([179, () => { E.P(560, 179, -1, townsman(3)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [16, 182], lanista: [60, 182],
    at: [[44, 181], [28, 187], [12, 181], [4, 188], [52, 189], [20, 175], [36, 174], [8, 176]], rest: f.used ? LODGE_SEATS : null, sit: true,
    holds: () => (gameU > 6 ? { hand: [3, -13], on: (P, A) => { P(4, -20, 1, 7, '#8d9094'); P(3, -23, 4, 4, '#8a4a3a'); A(3, -23, 4, 1, '#a85a48'); } } : null) }));      // (a piece of it on the point of a knife)
  E.byDepth(people);
  landShown(E, LODGE.name, f);
} };

// =====================================================================================================
// THE SILVER MINE
// In the High Fells: the rock of the hill cut back to a face, and in the foot of it the mouth of the mine, propped with
// timber, a lamp hung inside it and the dark going on behind. The condemned carry the ore out in baskets, along a
// track of planks to the spoil heap, and two more turn the windlass over the shaft. A guard walks up and down with a
// whip, and Bassus the overseer keeps his ledger at a table before his hut. Draco ran from here (the story 'runaway',
// in wilds.js); if he is brought back in chains, he is the one at the near end of the windlass from then on.
// =====================================================================================================
const MINE = { name: $t('lands.MINE.name.the_silver_mine') };
const MINE_WATCH = [[214, 176, 1], [228, 184, 1], [200, 184, 1], [242, 178, 1], [186, 177, 1], [256, 185, 1], [172, 185, 1], [270, 177, 1]];      // (where each man stands to see the condemned come up)
function mineFacts() {
  const { t, end, sites } = landStory(MINE.name, 'runaway');
  return { t, end, chained: end === 'chained', sworn: end === 'sworn', sailed: end === 'sailed', used: landUsed(MINE.name), ...landFolk(sites) };
}
LAND_SCENES[MINE.name] = { key: 'land_mine', facts: mineFacts,
  // the trodden ground below the face
  walk: { top: 158, foot: 188, start: [96, 182],
    rest: f => (f.used ? MINE_WATCH : null) },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [552, 138, 576, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [540, 182], mark: f.errand.kind === 'errand_fight' ? [552, 128] : [564, 132], go: () => landMeet(f.errand) });
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_bassus_the_overseer'), box: [422, 138, 446, 168], at: [412, 176], mark: [434, 132], go: () => landMeet(f.tale) });
    else out.push({ id: 'bassus', name: $t('lands.spots.name.bassus_the_overseer'), box: [422, 138, 446, 168], at: [412, 176], look: f.sworn ? $t('lands.spots.look.he_looks_up_from_his_ledger_at') : f.chained ? $t('lands.spots.look.he_nods_to_you_as_to_a_man_who') : f.sailed ? $t('lands.spots.look.he_has_written_draco_down_as') : $t('lands.spots.look.a_heavy_man_with_a_thumb_black') });
    out.push({ id: 'mouth', name: $t('lands.spots.name.the_mouth_of_the_mine'), box: [234, 112, 282, 160], at: [258, 172], look: $t('lands.spots.look.timber_black_with_the_smoke_of') });
    out.push({ id: 'heap', name: $t('lands.spots.name.the_spoil_heap'), box: [318, 124, 410, 160], at: [364, 172], look: $t('lands.spots.look.all_that_is_not_silver_carried') });
    out.push({ id: 'windlass', name: $t('lands.spots.name.the_windlass'), box: [140, 112, 196, 162], at: [168, 174], look: f.chained ? $t('lands.spots.look.two_men_turn_it_to_raise_the') : $t('lands.spots.look.two_men_turn_it_to_raise_the_2') });
    out.push({ id: 'condemned', name: $t('lands.spots.name.the_condemned'), box: [284, 132, 318, 168], at: [300, 176], look: $t('lands.spots.look.thieves_killers_christians_and') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_mine = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = mineFacts(), SE = E.season, sun = sceneSun, night = sky.night;
  const turf = ['#8a9a5a', '#93945a', '#8f8652', '#84836a'][SE], turfD = shade(turf, 0.8), turfL = shade(turf, 1.15), rockD = '#646c78', rockM = '#8a929c', rockL = '#c4cad2';
  const tim = '#5a4326', timL = '#7a5a34', timD = '#3e2e1c', spoil = '#8f8a84', spoilL = '#aaa59c', spoilD = '#6d6862';
  const { scn, me, nearTo } = landHere(MINE.name);
  const lit = night > 0.35, fl = Math.sin(T * 9) > 0 ? 1 : 0;
  // ---- the fells behind: rock standing up out of the turf (it does not move, and is kept as a picture) ----
  landKept(E, 'mine|' + sun + '|' + (E.snow > 0.3), 30, 94, R => { const o = y => ({ cracks: 0.8, ledges: 0.8, snow: E.snow > 0.3 ? y + 5 : undefined, snowRun: 10 });
    landRib(R, 30, 66, 122, 26, 130, LAND_ROCK, 4911, sun, o(66)); landRib(R, 110, 84, 122, 16, 90, LAND_ROCK, 4912, sun, o(84));
    landRib(R, 258, 44, 122, 40, 250, LAND_ROCK, 4913, sun, o(44));
    landRib(R, 470, 74, 122, 20, 120, LAND_ROCK, 4914, sun, o(74)); landRib(R, 556, 52, 122, 30, 150, LAND_ROCK, 4915, sun, o(52)); });
  for (const [bx, by, r] of [[40, 96, 7], [132, 100, 6], [492, 92, 8], [560, 84, 6]]) { const c = SE === 3 ? '#4a5a48' : '#3f5a3a'; landBlob(R, bx, by, r, Math.round(r * 0.7), c); landBlob(R, bx - sun * 2, by - 2, Math.round(r * 0.5), Math.max(1, Math.round(r * 0.3)), shade(c, 1.25)); R(bx, by + Math.round(r * 0.6), 1, 3, '#3a2a1c'); }      // juniper, where it can get a root in
  // ---- the ground: thin turf, and the stone coming through it ----
  E.bare(() => { R(0, 122, 590, 68, turf); R(0, 122, 590, 2, 'rgba(30,30,30,.25)');
    for (let i = 0; i < 180; i++) { const gx = (i * 97 + 13) % 588, gy = 126 + Math.round(wildHash(i, 8, 4931) * 30); R(gx, gy, 1, 2, i % 3 ? turfD : turfL); }
    for (let i = 0; i < 16; i++) { const bx = Math.round(wildHash(i, 1, 4932) * 580), by = Math.round(128 + wildHash(i, 2, 4933) * 26), w = 5 + (i % 4) * 3; if (bx > 130 && bx < 420) continue; R(bx, by - 3, w, 4, rockM); R(bx, by - 3, w, 1, rockL); R(sun > 0 ? bx + w - 2 : bx, by - 2, 2, 3, rockD); R(bx - 1, by + 1, w + 2, 1, 'rgba(0,0,0,.16)'); } });
  landAir(E, 122, { to: 160 });
  E.wet(122);
  landSnow(E, 122, 38);
  // ---- the face of the hill, cut back, and the mouth of the mine in its foot ----
  landKept(E, 'mineface|' + sun + '|' + (E.snow > 0.3), 84, 78, R => landRib(R, 258, 86, 161, 64, 170, LAND_ROCK, 4940, sun, { cracks: 1.2, ledges: 0.7, pow: 1.4, ridge: 0.3, snow: E.snow > 0.3 ? 92 : undefined, snowRun: 8 }));      // (it is kept as a picture: it does not move)
  E.shut(176, 150, 342, 161);      // (and nobody walks into the hill)
  R(180, 160, 156, 3, 'rgba(0,0,0,.22)');
  E.stands(160, { deep: 20 });      // (the mouth goes back into the hill: nobody walks behind it)
  for (let q = 0; q < 5; q++) R(232 + q * 12, 106 + (q % 2) * 3, 1, 8 + (q * 5) % 7, 'rgba(60,56,48,.35)');                                                    // the marks of the picks round it, where it was cut
  // the mouth: its dark, the lamp hung inside, and the frame of timbers that holds the hill off it
  R(238, 118, 40, 42, '#120d0a'); R(242, 122, 32, 38, '#1c1410'); R(248, 128, 20, 32, '#251a14');
  ctx.globalAlpha = lit ? 0.5 : 0.16 + fl * 0.04; R(244, 130, 28, 30, '#c0782a'); ctx.globalAlpha = 1;      // (the lamp's light on the walls of it)
  R(257, 122, 1, 8, '#3a3a3a'); R(254, 130, 7, 4, '#8a6a3a'); R(255, 131, 5, 2, fl ? '#f5c04a' : '#e2a02a'); E.flame(257, 130, 3); E.fire(257, 134, lit ? 30 : 12);
  R(234, 112, 48, 6, timL); R(234, 112, 48, 1, '#94703f'); R(234, 117, 48, 1, timD); for (const px of [234, 276]) { R(px, 118, 6, 42, tim); R(px, 118, 2, 42, timL); R(px + 5, 118, 1, 42, timD); }      // its posts and its cap
  R(240, 158, 36, 2, '#4a3a2a');                                                                                                                         // its sill
  // the hut of the overseer, on the right, with its own wall of the hill behind it
  R(452, 160, 66, 2, 'rgba(0,0,0,.2)'); landCast(E, 456, 160, 58, 34);
  E.stands(160, { deep: 14 });
  R(456, 130, 58, 30, '#8a7a5e'); R(456, 130, 4, 30, '#a8987a'); R(506, 130, 8, 30, 'rgba(30,20,10,.22)'); for (let q = 0; q < 6; q++) R(456, 134 + q * 5, 58, 1, 'rgba(60,46,30,.3)');
  for (let q = 0; q < 10; q++) R(450 + q, 130 - q, 70 - q * 2, 1, q % 2 ? '#6a6052' : '#7a705e'); R(450, 130, 70, 2, '#4a4236');
  R(470, 140, 14, 20, '#2a1c14'); R(468, 138, 18, 2, timD); if (lit) { ctx.globalAlpha = 0.5; R(472, 142, 10, 18, '#f0c060'); ctx.globalAlpha = 1; E.glow(477, 150, 14); }
  R(494, 140, 8, 6, '#2a1c14'); R(494, 140, 8, 1, timL);
  E.stands();
  // the table before it, and his ledger on it
  E.stands(164); R(426, 150, 26, 3, timL); R(426, 150, 26, 1, '#94703f'); R(428, 153, 2, 11, tim); R(448, 153, 2, 11, tim); R(432, 147, 12, 3, '#e8dcc0'); R(432, 147, 12, 1, '#f8f0dc'); R(437, 147, 1, 3, '#b5aa94'); R(446, 146, 3, 4, '#3a3a3a'); E.stands();
  // ---- the spoil heap, grey, and nothing growing on it ----
  R(322, 160, 92, 2, 'rgba(0,0,0,.2)');
  E.stands(160, { deep: 12 });
  for (let dy = -30; dy <= 0; dy++) { const k = -dy / 30, w = Math.round(48 * Math.pow(1 - k, 0.9) + 4 + (wildHash(dy, 3, 4953) - 0.5) * 3), cx = 362 - Math.round(k * 10), y = 160 + dy, lw = Math.max(2, Math.round(w * 0.6)); R(cx - w, y, w * 2, 1, spoil); R(sun > 0 ? cx - w : cx + w - lw, y, lw, 1, spoilL); R(sun > 0 ? cx + w - 4 : cx - w, y, 4, 1, spoilD); }      // (tipped from the end of the planks, it runs down further on the far side)
  for (let q = 0; q < 70; q++) { const a = wildHash(q, 1, 4951) * Math.PI, rr = Math.sqrt(wildHash(q, 2, 4952)), sx = Math.round(360 + Math.cos(a) * 46 * rr), sy = Math.round(160 - Math.sin(a) * 28 * rr * (1 - Math.abs(Math.cos(a)) * 0.4)); R(sx, sy, 2 + (q % 3), 1 + (q % 2), [spoilL, spoilD, '#7a756e', '#b8b2a8', '#9a8a6a'][q % 5]); }
  for (let q = 0; q < 6; q++) { const sx = 312 + (q * 37) % 104, sy = 157 + (q % 3); R(sx, sy, 4, 3, spoilD); R(sx, sy, 4, 1, spoilL); }      // what has rolled to the foot of it
  E.stands();
  // ---- the windlass over the shaft, on the left ----
  const drum = T * 1.6;
  E.stands(162); E.shut(150, 160, 188, 168);      // (the shaft is open under it: nobody stands in it)
  E.bare(() => { landBlob(R, 168, 164, 16, 3, '#1c1612'); R(152, 162, 32, 1, '#5a4a3a'); });
  for (const px of [146, 186]) { R(px, 122, 4, 40, tim); R(px, 122, 1, 40, timL); R(px + 3, 122, 1, 40, timD); }
  R(150, 128, 36, 6, timL); R(150, 128, 36, 1, '#94703f'); for (let q = 0; q < 4; q++) R(150 + Math.round(((drum * 6 + q * 9) % 36)), 128, 1, 6, timD);      // the drum, turning
  R(167, 134, 1, 28, '#c9b890'); { const by = 150 + Math.round(Math.sin(drum * 0.35) * 10); R(163, by, 9, 7, timL); R(163, by, 9, 1, '#94703f'); R(164, by + 1, 7, 2, '#6a8aa0'); }      // the rope, and a bucket on it, coming up and going down
  E.stands();
  // ---- the track of planks from the mouth to the heap ----
  E.bare(() => { for (let q = 0; q < 18; q++) { const px = 262 + q * 5, py = 160 + Math.round(q * 0.4); R(px, py, 4, 3, q % 2 ? timL : tim); R(px, py, 4, 1, '#94703f'); } });
  // ---- the near ground: trodden, and grey with the dust ----
  E.bare(() => { R(0, 162, 590, 28, turf); landFringe(E, 162, turfD, 4); for (let i = 0; i < 120; i++) R((i * 97 + 13) % 588, 165 + Math.round(wildHash(i, 8, 4961) * 23), 3, 1, i % 3 ? turfD : turfL);
    landBlob(R, 300, 172, 150, 9, 'rgba(150,146,138,.55)'); landBlob(R, 300, 172, 110, 6, 'rgba(160,156,148,.6)'); for (let i = 0; i < 40; i++) R(160 + (i * 53) % 290, 165 + (i * 31) % 16, 2 + (i % 2), 1, i % 2 ? spoilD : spoilL); });
  landFoot(E, 162);
  E.wetOn(162);
  if (E.snow > 0.03) { landSnow(E, 162, 28); ctx.globalAlpha = 0.72 * E.snow; R(204, 96, 100, 2, '#eef3f9'); R(450, 120, 70, 2, '#eef3f9'); R(340, 128, 52, 2, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [], grey = { tunic: '#8a8680', skin: '#a8968a', hair: '#4a4440', staff: 1 }, chain = P => P(-3, -2, 7, 1, '#4a4a4a');      // (grey with the dust; and the chain from ankle to ankle, which is of him)
  // the condemned, carrying the ore out a basket at a time: full to the heap, and back empty to the mouth
  for (let i = 0; i < 3; i++) { const u = (T * 0.035 + i / 3) % 1, out = u < 0.5, k = out ? u * 2 : 2 - u * 2, x = Math.round(264 + k * 82), y = 164 + Math.round(k * 2) + (i % 2) * 2;
    people.push([y, () => E.P(x, y, out ? 1 : -1, Object.assign({}, grey, { skin: ['#a8968a', '#8a7462', '#b8a08c'][i], moving: true, walk: T * 6 + i, hand: out ? [2, -34] : undefined, on: (P, A) => { chain(P); if (out) { P(-1, -40, 8, 5, '#7a6a4a'); A(-1, -40, 8, 1, '#94845c'); P(1, -42, 6, 2, spoilL); } else { P(5, -16, 6, 5, '#7a6a4a'); A(5, -16, 6, 1, '#94845c'); } } })) ]); }      // (full on his shoulder, or empty in his hand)
  // two at the windlass, one at each end of it, turning; Draco at the near end, once he has been brought back
  for (const [wx0, d, who] of [[140, 1, 0], [196, -1, 1]]) people.push([164, () => { const c = Math.round(Math.sin(drum + who * Math.PI) * 3); E.P(wx0, 164, d, Object.assign({}, grey, who === 0 && f.chained ? { skin: '#b89070', hair: '#5a5048' } : { skin: who ? '#9a8070' : '#a8968a' }, { hand: [6, -30 + c], far: [6, -28 - c], on: chain })); }]);
  // the guard, up and down before the mouth with his whip
  people.push([170, () => { const u = (T * 0.025) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, near = nearTo(300, 176, 50), gx = near ? 300 : Math.round(286 + tri * 30), d = near ? (me.x > gx ? 1 : -1) : u < 0.5 ? 1 : -1;
    E.P(gx, 170, d, { staff: 1, tunic: '#6a3a2a', skin: TOWN_SKINS[2], hair: '#1e1612', moving: !near, walk: T * 4, hand: [5, -24], on: (P, A) => { soldierKit({ steel: '#7a7a7a' })(P, A); for (let q = 0; q < 9; q++) A(6 + Math.round(q * 0.4), -23 + q * 2, 1, 2, 'rgba(58,42,28,.94)'); } }); }]);      // (its lash hangs from his hand)
  // Bassus, at his table with his ledger, or come round it to whoever has come up to him
  people.push([168, () => { const near = nearTo(434, 176, 46), d = near ? (me.x > 434 ? 1 : -1) : -1, write = !near && Math.sin(T * 1.1) > -0.3; E.P(434, 168, d, { staff: 1, tunic: '#6a5a4a', skin: '#c9966c', hair: '#3a3028', hand: write ? [7, -22] : [5, -28], on: (P, A) => { A(-3, -23, 7, 1, '#3a2a1c'); if (write) P(8, -24, 1, 3, '#d8d2c0'); } }); }]);      // (a heavy man: his belt is well round him)
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { landBand(E, [[536, 176], [558, 184], [578, 176]]); }]);
    else people.push([179, () => { E.P(564, 179, -1, townsman(3)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [36, 182], lanista: [96, 182],
    pose: (x, y, d, look) => E.P(x, y, d, Object.assign(Math.sin(T * 0.7 + x) > 0.6 ? { hand: [5, -30], face: 'down' } : {}, look)),      // (they stand and watch; now and then one rubs his neck)
    at: [[76, 181], [60, 187], [44, 181], [28, 188], [84, 189], [12, 184], [68, 174], [50, 173]], rest: f.used ? MINE_WATCH : null }));
  E.byDepth(people);
  landShown(E, MINE.name, f);
} };

// =====================================================================================================
// THE POSTING STATION
// In the Long Meadows, where the road goes through: a house of the state's post, for its couriers and for whoever
// else can pay. Two storeys under red tile, a colonnade along the front of it with a bench in its shade, the sign of
// the cup over the door, and the bath house chimney smoking behind. A wall and a gate to the yard, the stable with the
// horses kept fresh for the post, a trough before it, and a cart in from the coast. The milestone by the road says how
// far it is to the town. The innkeeper is in his doorway, and a courier's horse is walked up and down to keep it warm.
// =====================================================================================================
const STATION = { name: $t('lands.STATION.name.the_posting_station') };
const STATION_SEATS = [[196, 170, 1], [210, 178, 1], [224, 170, 1], [238, 178, 1], [292, 170, -1], [306, 178, -1], [320, 170, -1], [334, 178, -1]];      // (where under the colonnade each man sits with his cup)
function stationFacts() {
  const sites = landSites(STATION.name);
  return { used: landUsed(STATION.name), ...landFolk(sites) };
}
LAND_SCENES[STATION.name] = { key: 'land_station', facts: stationFacts,
  // the road before the house, and the verge either side of it
  walk: { top: 160, foot: 188, start: [96, 182],
    rest: f => (f.used ? STATION_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 134, 590, 188] : [556, 138, 580, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [544, 182], mark: f.errand.kind === 'errand_fight' ? [552, 128] : [568, 132], go: () => landMeet(f.errand) });
    out.push({ id: 'keeper', name: $t('lands.spots.name.the_innkeeper'), box: [252, 126, 276, 162], at: [264, 172], look: f.used ? $t('lands.spots.look.he_has_your_money_and_he_is') : $t('lands.spots.look.he_keeps_the_house_for_the_state') });
    out.push({ id: 'house', name: $t('lands.spots.name.the_house'), box: [168, 88, 356, 126], look: $t('lands.spots.look.beds_upstairs_a_long_room_below') });
    out.push({ id: 'stone', name: $t('lands.spots.name.the_milestone'), box: [134, 136, 150, 168], at: [142, 176], look: $t('lands.spots.look.a_drum_of_white_stone_with_the') });
    out.push({ id: 'stable', name: $t('lands.spots.name.the_stable'), box: [388, 118, 474, 162], at: [430, 174], look: $t('lands.spots.look.horses_for_the_post_kept_fed_and') });
    out.push({ id: 'courier', name: $t('lands.spots.name.the_couriers_horse'), box: [482, 140, 530, 176], at: [500, 182], look: $t('lands.spots.look.walked_up_and_down_by_the_stable') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_station = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = stationFacts(), SE = E.season, sun = sceneSun, night = sky.night, gust = wx.gust || 0;
  const grass = ['#7fa24a', '#8c9a46', '#8d8644', '#7d7c58'][SE], grassD = shade(grass, 0.8), grassL = shade(grass, 1.16), road = '#b8ab8a', roadD = '#9c8f70', roadL = '#cfc3a4';
  const wall = '#e2d4b4', wallL = '#f4ead0', wallD = '#c4b494', tile = '#b5522e', tileL = '#d06a3e', tileD = '#963f22', tim = '#6b4f2c', timL = '#8a6a3a', timD = '#4a3420';
  const { scn, me, nearTo } = landHere(STATION.name);
  const lit = night > 0.35;
  // ---- the meadows going back, a line of trees along a field wall, and poplars ----
  E.bare(() => { R(0, 122, 590, 68, grass);
    for (let i = 0, x = 0; x < 590; i++) { const w = 46 + (i * 37) % 50; R(x, 122, w, 8, [['#9cae52', '#b9a94e', '#a08a4a', '#8a8062'], ['#6f9440', '#d2b95a', '#7a6a44', '#75705a'], ['#8a6a48', '#8a9a46', '#8a6a48', '#6e6654']][i % 3][SE]); R(x, 122, 1, 8, 'rgba(40,30,10,.18)'); x += w; }
    for (let x = 0; x < 590; x += 3) { const h = wildHash(x, 2, 5101); R(x, 119 - Math.round(h * 3), 3, 4 + Math.round(h * 3), SE === 3 ? '#5a5a48' : SE === 2 ? '#6a6a34' : '#4a6a36'); } });
  for (const [px, h] of [[40, 40], [58, 34], [520, 44], [540, 38], [560, 42]]) { const c = SE === 3 ? '#4a5038' : '#3a5a30', cl = shade(c, 1.3); R(px, 120, 1, 3, '#4a3a26'); for (let q = 0; q < h; q++) { const w = Math.max(1, Math.round(4 * Math.sin((q / h) * Math.PI * 0.9 + 0.2))); R(px - w, 120 - q, w * 2 + 1, 1, c); if (q % 3 === 0) R(sun > 0 ? px - w : px + w - 1, 120 - q, 2, 1, cl); } }      // poplars, along the field walls
  landLea(E, 130, 190, { seed: 61, flowers: false });
  for (let i = 0; i < 160; i++) { const gx = (i * 97 + 13) % 588, gy = 132 + Math.round(wildHash(i, 8, 5102) * 28); R(gx, gy - 1, 1, 2 + (i % 7 === 0 ? 1 : 0), i % 3 ? grassD : grassL); }
  landAir(E, 122, { to: 162 });
  E.wet(122);
  landSnow(E, 122, 40);
  // ---- the bath house chimney behind, and its smoke ----
  E.stands(158, { deep: 16 });
  R(322, 80, 10, 24, '#b8ab94'); R(322, 80, 10, 1, '#d8cdb6'); R(sun > 0 ? 330 : 322, 80, 2, 24, '#9a8e78'); R(321, 78, 12, 2, '#8f8676');
  E.stands();
  for (let q = 0; q < 6; q++) { const u = (T * 0.12 + q / 6) % 1; ctx.globalAlpha = 0.4 * (1 - u); R(Math.round(324 + Math.sin(u * 5 + q) * 3 + u * gust * 40), Math.round(74 - u * 46), 4 + Math.round(u * 8), 3 + Math.round(u * 3), '#d8d4cc'); } ctx.globalAlpha = 1;
  E.heat(322, 60, 10, 20, 0.4);
  // ---- the house: two storeys under red tile ----
  const X0 = 170, X1 = 354, W = X1 - X0;
  R(X0 - 4, 158, W + 8, 3, 'rgba(0,0,0,.22)'); landCast(E, X0, 158, W, 70);
  E.stands(158, { deep: 16 });      // (it goes back as far as the ground does)
  R(X0, 98, W, 60, wall); R(X0, 98, W, 1, wallL); R(sun > 0 ? X1 - 4 : X0, 98, 4, 60, wallD); R(sun > 0 ? X0 : X1 - 2, 98, 2, 60, wallL);
  for (let q = 0; q < 14; q++) R(X0 + 6 + (q * 41) % (W - 14), 100 + (q * 17) % 54, 6 + (q % 3) * 4, 1, 'rgba(120,100,70,.14)');      // where the plaster has been patched
  R(X0, 126, W, 2, wallD);                                                                                                          // the floor of the upper storey
  for (const wx0 of [184, 214, 244, 280, 310, 334]) { R(wx0, 106, 8, 10, '#3a2a1c'); R(wx0 - 2, 105, 12, 1, wallD); R(wx0 - 3, 106, 3, 10, '#6a5034'); R(wx0 + 8, 106, 3, 10, '#6a5034'); if (lit && (wx0 * 7) % 3) { ctx.globalAlpha = 0.6; R(wx0 + 1, 107, 6, 8, '#f0c060'); ctx.globalAlpha = 1; E.glow(wx0 + 4, 111, 10); } }      // the windows of the bedrooms, their shutters open
  R(X0 - 6, 92, W + 12, 6, tile); R(X0 - 6, 92, W + 12, 1, tileL); for (let q = 0; q < W + 12; q += 4) R(X0 - 6 + q, 92, 1, 6, tileD); R(X0 - 6, 97, W + 12, 1, 'rgba(30,14,8,.35)');      // the roof, seen from below its eaves
  for (let q = 0; q < 8; q++) R(X0 - 4 + q * 2, 84 + q, W + 8 - q * 4, 1, q % 2 ? tile : tileD); R(X0 + 12, 84, W - 24, 1, tileL);      // and the slope of it going back
  // the door, with the sign of the cup over it, and the lamp
  R(256, 136, 18, 22, '#2a1c14'); R(254, 134, 22, 2, timD); R(254, 134, 2, 24, timD); R(274, 134, 2, 24, timD); if (lit) { ctx.globalAlpha = 0.55; R(258, 138, 14, 20, '#f0c060'); ctx.globalAlpha = 1; }
  R(278, 140, 1, 6, '#3a3a3a'); R(276, 146, 5, 5, '#3a3a3a'); R(277, 147, 3, 3, lit ? '#f5c04a' : '#8a6a3a'); if (lit) { E.flame(278, 147, 3); E.fire(278, 150, 26); }
  for (const dx0 of [196, 318]) { R(dx0, 136, 12, 10, '#3a2a1c'); R(dx0 - 1, 135, 14, 1, wallD); if (lit) { ctx.globalAlpha = 0.5; R(dx0 + 1, 137, 10, 8, '#f0c060'); ctx.globalAlpha = 1; } }      // the windows of the long room
  E.stands();
  // the colonnade along the front: its pent roof on posts, the bench in its shade, and the sign
  E.stands(160, { deep: 2 });
  R(X0 - 2, 126, W + 4, 4, tile); R(X0 - 2, 126, W + 4, 1, tileL); for (let q = 0; q < W + 4; q += 4) R(X0 - 2 + q, 126, 1, 4, tileD); R(X0 - 2, 130, W + 4, 1, timD);
  for (const px of [174, 208, 242, 286, 320, 350]) { R(px, 131, 4, 29, wallL); R(px, 131, 1, 29, '#fff8e8'); R(px + 3, 131, 1, 29, wallD); R(px - 1, 131, 6, 2, wallD); R(px - 1, 158, 6, 2, wallD); }
  R(258, 118, 14, 8, timL); R(258, 118, 14, 1, '#a8834a'); R(262, 120, 6, 4, '#e8b545'); R(263, 119, 4, 1, '#e8b545'); R(264, 124, 2, 1, '#e8b545');      // the sign: a gold cup on a board
  E.stands();
  E.stands(164); R(214, 156, 30, 2, timL); R(214, 156, 30, 1, '#a8834a'); R(216, 158, 2, 6, tim); R(240, 158, 2, 6, tim); E.stands();      // the bench
  // ---- the yard wall and its gate; the stable; the trough ----
  E.stands(160, { deep: 16 });
  R(354, 136, 34, 24, wallD); R(354, 136, 34, 2, wallL); R(362, 142, 18, 18, '#4a3a2a'); R(361, 141, 20, 1, wallL); for (let q = 0; q < 4; q++) R(363 + q * 5, 143, 1, 17, '#6a5234');      // the gate, shut
  R(388, 158, 90, 2, 'rgba(0,0,0,.2)'); R(392, 122, 80, 36, shade(timL, 0.62)); for (let q = 0; q < 16; q++) R(392 + q * 5, 122, 1, 36, shade(tim, 0.6));      // the stable: its back wall in the shade of its roof
  R(386, 114, 92, 3, '#7a6a52'); R(386, 117, 92, 5, '#5a4a3a'); R(386, 122, 92, 1, 'rgba(20,14,10,.4)');
  for (let q = 0; q < 8; q++) R(396 + q * 9, 155 + (q % 2), 6, 2, '#d8c070');      // straw
  E.animal('horse', 406, 157, 1, { c: '#8a6a4a', seed: 11, graze: Math.sin(T * 0.4) > 0.5 }); E.animal('horse', 458, 157, -1, { c: '#3a2a20', seed: 12, graze: Math.sin(T * 0.37 + 2) > 0.6 });
  for (const px of [388, 430, 472]) { R(px, 120, 3, 38, tim); R(px, 120, 1, 38, timL); }
  E.stands();
  E.stands(168); R(400, 160, 34, 8, '#a8a298'); R(400, 160, 34, 1, '#cfc9b6'); R(402, 161, 30, 3, '#4a6a8a'); R(402, 161, 30, 1, '#8ab8d0'); R(sun > 0 ? 430 : 400, 162, 4, 6, '#85817a'); E.stands();      // the trough
  E.water(402, 161, 30, 3);
  // the cart in from the coast, its shafts down
  E.stands(166, { deep: 6 }); R(492, 146, 40, 12, timL); R(492, 146, 40, 1, '#a8834a'); for (let q = 0; q < 40; q += 8) R(492 + q, 147, 1, 11, timD); R(498, 140, 10, 6, '#b8703c'); R(510, 141, 8, 5, '#c9b890'); R(520, 140, 9, 6, '#b8703c');      // jars and a sack in it
  for (const [wx0, wy] of [[502, 158], [524, 158]]) { landBlob(R, wx0, wy, 6, 6, timD); landBlob(R, wx0, wy, 4, 4, tim); R(wx0 - 1, wy - 1, 2, 2, timD); }
  R(532, 156, 30, 2, timD); R(560, 156, 2, 10, timD); E.stands();
  // ---- the milestone by the road ----
  E.stands(168); R(136, 138, 12, 30, '#d8d2c0'); R(136, 138, 12, 2, '#f0e8d6'); R(sun > 0 ? 145 : 136, 140, 3, 28, '#b5aa94'); R(135, 166, 14, 2, '#b5aa94'); for (const [lx, ly, lw] of [[138, 146, 8], [139, 150, 6], [138, 156, 7]]) R(lx, ly, lw, 1, '#8f8876'); E.stands();
  // ---- the road: paved, worn, and the verge before it ----
  E.bare(() => { R(0, 162, 590, 28, grass); landFringe(E, 162, grassD, 4);
    for (let y = 168; y < 184; y++) { R(0, y, 590, 1, y % 4 === 0 ? roadD : road); if (y % 4 === 0) for (let x = (y % 8) * 3; x < 590; x += 14) R(x, y + 1, 1, 3, 'rgba(60,50,30,.2)'); } R(0, 168, 590, 1, roadL); R(0, 184, 590, 1, 'rgba(60,50,30,.25)');
    for (const ry of [172, 179]) R(0, ry, 590, 1, 'rgba(60,50,30,.14)');      // two ruts worn in it
    for (let i = 0; i < 80; i++) R((i * 97 + 13) % 588, 163 + Math.round(wildHash(i, 8, 5103) * 4) + (i % 2 ? 22 : 0), 3, 1, i % 3 ? grassD : grassL);
    for (let i = 0; i < 6; i++) { const dx = 60 + i * 93, dy = 173 + (i % 3) * 3; R(dx, dy, 3, 2, '#6a5a3a'); } });      // what the horses leave
  E.wetOn(162);
  if (E.snow > 0.03) { landSnow(E, 162, 28); ctx.globalAlpha = 0.72 * E.snow; R(X0 - 6, 84, W + 12, 3, '#eef3f9'); R(X0 - 2, 125, W + 4, 2, '#eef3f9'); R(386, 112, 92, 2, '#eef3f9'); ctx.globalAlpha = 1; }
  // ---- whoever is here ----
  const people = [];
  // the innkeeper in his doorway, come out to whoever comes up to him
  people.push([162, () => { const near = nearTo(264, 172, 50), d = near ? (me.x > 264 ? 1 : -1) : 1; E.P(264, 162, d, { staff: 1, tunic: '#a8834a', skin: '#c9966c', hair: '#6a6a6a', apron: '#f1ead8', hand: near ? [6, -28] : undefined }); }]);
  // a traveller on the bench, his cup in his hand
  if (!f.used) people.push([164, () => landSitter(R, 226, 164, 1, { tunic: '#4a6a8a', skin: TOWN_SKINS[1], hair: '#2a1c14', hand: [6, -17], on: P => P(7, -19, 2, 3, '#b8703c') })]);
  // the stable boy, walking the courier's horse up and down to keep it warm
  people.push([176, () => { const u = (T * 0.02) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2, near = nearTo(500, 182, 40), hx = near ? 500 : Math.round(470 + tri * 70), d = near ? -1 : u < 0.5 ? 1 : -1;
    E.animal('horse', hx + d * 12, 176, d, { c: '#5a3a2a', seed: 13, moving: !near, walk: T * 4, load: 'cloth' }); E.P(hx - d * 6, 177, d, { staff: 1, tunic: '#8a7a5a', skin: TOWN_SKINS[0], hair: '#6a4a2a', moving: !near, walk: T * 4, hand: [8, -24] }); }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { landBand(E, [[536, 178], [558, 186], [578, 178]]); }]);
    else people.push([179, () => { E.P(568, 179, -1, townsman(6)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [36, 182], lanista: [96, 182],
    at: [[76, 181], [60, 187], [44, 181], [28, 188], [84, 189], [12, 184], [68, 174], [50, 173]], rest: f.used ? STATION_SEATS : null, sit: true,
    holds: (x, y, d, look) => (Math.sin(T * 1.2 + x) > 0 ? { hand: [6, -17], on: P => P(7, -19, 2, 3, '#b8703c') } : null) }));      // (a cup of the innkeeper's wine)
  E.byDepth(people);
  landShown(E, STATION.name, f);
} };

// =====================================================================================================
// THE SMUGGLERS' COVE
// On the south shore: a shoulder of the cliff come down to the beach, and in the foot of it a cave that goes further
// back than anybody has been. What comes ashore here pays no duty in the town: casks and jars stacked in the cave
// mouth, a boat drawn up on the shingle, another lying off with her sail furled, and a lantern on a pole to bring her
// in. Their master sits on a cask and does business. Draco, run from the silver mine, is found here bargaining for a
// passage (the story 'runaway', in wilds.js); if his passage was paid, there is one boat fewer on the beach.
// =====================================================================================================
const COVE = { name: $t('lands.COVE.name.the_smugglers_cove') };
const COVE_SEATS = [[300, 176, -1], [314, 184, -1], [286, 184, 1], [328, 176, -1], [272, 176, 1], [342, 184, -1], [258, 184, 1], [356, 176, -1]];      // (round the master's casks, each with a cup)
const COVE_SAND = ['#efe0c0', '#d4bf98', '#b09a78', '#8a7660', '#5e5040'];      // the cliff: a soft yellow stone the sea has cut
function coveFacts() {
  const { t, end, sites } = landStory(COVE.name, 'runaway');
  return { t, end, draco: !t.done && t.step === 1, sailed: end === 'sailed', chained: end === 'chained', used: landUsed(COVE.name), ...landFolk(sites) };
}
LAND_SCENES[COVE.name] = { key: 'land_cove', facts: coveFacts,
  // the shingle below the cliff
  walk: { top: 160, foot: 188, start: [96, 182],
    rest: f => (f.used ? COVE_SEATS : null) },
  spots(f) {
    const out = [];
    if (f.errand) out.push({ id: 'errand', name: f.errand.name, box: f.errand.kind === 'errand_fight' ? [520, 140, 590, 188] : [556, 140, 580, 182], at: f.errand.kind === 'errand_fight' ? [506, 182] : [544, 182], mark: f.errand.kind === 'errand_fight' ? [552, 132] : [568, 134], go: () => landMeet(f.errand) });
    if (f.tale) out.push({ id: 'tale', name: $t('lands.spots.name.speak_to_draco'), box: [452, 140, 480, 170], at: [440, 178], mark: [466, 132], go: () => landMeet(f.tale) });
    out.push({ id: 'master', name: $t('lands.spots.name.the_smugglers_master'), box: [304, 136, 330, 166], at: [318, 176], look: f.chained ? $t('lands.spots.look.he_does_business_with_you') : f.sailed ? $t('lands.spots.look.he_raises_his_cup_to_you_draco') : $t('lands.spots.look.he_sits_on_a_cask_with_his_cup') });
    out.push({ id: 'cave', name: $t('lands.spots.name.the_cave'), box: [196, 112, 258, 160], at: [228, 172], look: $t('lands.spots.look.it_goes_back_further_than_the') });
    out.push({ id: 'casks', name: $t('lands.spots.name.the_casks'), box: [258, 140, 300, 162], at: [280, 172], look: $t('lands.spots.look.campanian_wine_spanish_oil_and') });
    out.push({ id: 'boat', name: $t('lands.spots.name.the_boat_lying_off'), box: [470, 96, 530, 124], look: $t('lands.spots.look.she_lies_off_with_her_sail') });
    out.push(landWayOut());
    return out;
  } };
PLACE_SCENES.land_cove = { wild: true, draw(E) {
  const { R, T, sky, wx } = E, ctx = E.ctx(), f = coveFacts(), sun = sceneSun, night = sky.night, gust = wx.gust || 0, rough = Math.min(1, gust + (wx.rain || 0) * 0.6);
  const sand = '#d8c9a0', sandD = '#bca87a', sandL = '#eadcb4', sea = '#3d6d92', timD = '#4a3a28', timL = '#8f7a58';
  const { scn, me, nearTo } = landHere(COVE.name);
  const lit = night > 0.35, fl = Math.sin(T * 9) > 0 ? 1 : 0;
  // ---- the sea, and the boat lying off ----
  R(0, 100, 590, 40, sea); R(0, 100, 590, 1, '#8ab8d0'); E.water(0, 101, 590, 37, { far: true }); landGlitter(E, 101, 37); for (let y = 104; y < 138; y += 4) R(0, y, 590, 1, 'rgba(111,156,184,.5)');
  for (let i = 0; i < 30; i++) { const u = (T * (0.05 + rough * 0.05) + i * 0.19) % 1; ctx.globalAlpha = 0.7 * Math.sin(u * Math.PI); R(300 + (i * 97 + 11) % 290, 104 + (i * 5) % 32, 8 + (i % 3) * 5, 1, '#cfe6f0'); } ctx.globalAlpha = 1;
  { const bx = 500, by = 116, bob = Math.round(Math.sin(T * 1.1 + sceneRun('gust', T, gust)) * (1 + rough * 1.5)); R(bx - 22, by + bob, 46, 5, timD); R(bx - 22, by + bob, 46, 1, timL); R(bx - 25, by - 3 + bob, 5, 5, timD); R(bx + 22, by - 3 + bob, 4, 4, timD); R(bx, by - 26 + bob, 2, 26, timD); R(bx - 12, by - 22 + bob, 26, 2, timL); R(bx - 10, by - 21 + bob, 22, 3, '#d8cdb4'); R(bx - 24, by + 5 + bob, 50, 1, 'rgba(207,230,240,.5)');      // her sail furled along the yard
    if (lit) { R(bx + 18, by - 6 + bob, 2, 2, fl ? '#f5c04a' : '#e2a02a'); E.glow(bx + 19, by - 5 + bob, 8); } }      // (and her own light, answering)
  // the surf, and the shingle
  { const s = Math.sin(T * 0.7 + sceneRun('gust', T, gust) * 0.9) * (2 + rough * 3), sh = 3 + Math.round(rough * 2); R(0, 138 + Math.round(s), 590, sh, '#e8f0ec'); R(0, 138 + sh + Math.round(s), 590, 1, 'rgba(232,240,236,.5)'); }
  E.bare(() => { R(0, 142, 590, 48, sand); for (let i = 0; i < 220; i++) { const px = (i * 89 + 7) % 588, py = 144 + Math.round(wildHash(i, 7, 5201) * 43); R(px, py, 2 + (i % 3), 1 + (i % 5 === 0 ? 1 : 0), [sandD, sandL, '#a89878', '#8a8474'][i % 4]); }
    for (let i = 0; i < 10; i++) { const wxx = 300 + (i * 157 + 20) % 280; R(wxx, 144 + (i % 3), 10 + (i % 4) * 4, 1, '#4a5a3a'); } });      // weed along the tide line
  landFoot(E, 143);
  E.wet(143);
  landSnow(E, 143, 47);
  // ---- the cliff, come down to the beach, and the cave in the foot of it (kept as a picture: it does not move) ----
  landKept(E, 'cove|' + sun + '|' + (E.snow > 0.3), 20, 142, R => { const o = y => ({ cracks: 1, ledges: 1.2, pow: 1.5, snow: E.snow > 0.3 ? y + 4 : undefined, snowRun: 8 });
    landRib(R, 60, 24, 161, 60, 170, COVE_SAND, 5211, sun, o(24)); landRib(R, 200, 40, 161, 70, 210, COVE_SAND, 5212, sun, o(40)); landRib(R, 316, 92, 161, 20, 70, COVE_SAND, 5213, sun, o(92));
    for (let q = 0; q < 6; q++) R(10 + q * 52, 150 + (q % 2) * 3, 24, 1, 'rgba(60,80,60,.35)'); });      // (the green the sea leaves on it, where the tide comes)
  E.shut(0, 150, 346, 161);      // (and nobody walks into it)
  R(0, 160, 350, 3, 'rgba(0,0,0,.2)');
  E.stands(160, { deep: 20 });      // (the cave goes back into the cliff: nobody walks behind it)
  for (let y = 112; y < 160; y++) { const k = (y - 112) / 48, w = Math.round(30 * Math.sqrt(Math.min(1, k * 2.2))), cx = 227; if (w < 1) continue; R(cx - w, y, w * 2, 1, '#1c1612'); if (w > 4) R(cx - w + 3, y, w * 2 - 6, 1, '#120d0a'); }      // the mouth of the cave
  if (lit) { ctx.globalAlpha = 0.4; landBlob(R, 236, 152, 14, 6, '#c0782a'); ctx.globalAlpha = 1; }      // (by night, the light of a lantern a little way in)
  E.stands();
  // the casks and the jars, stacked in the mouth of it
  E.stands(162, { deep: 6 });
  for (const [kx, ky] of [[262, 162], [276, 162], [290, 162], [269, 151], [283, 151]]) { R(kx, ky - 11, 12, 11, '#7a5a34'); R(kx, ky - 11, 12, 1, '#94703f'); R(kx, ky - 8, 12, 1, '#3a2a1c'); R(kx, ky - 3, 12, 1, '#3a2a1c'); R(sun > 0 ? kx + 9 : kx, ky - 10, 3, 9, '#5e4426'); }
  for (const [jx, jy] of [[200, 162], [208, 163], [190, 163]]) { R(jx, jy - 10, 6, 9, '#b8703c'); R(jx + 1, jy - 12, 4, 2, '#a05e30'); R(jx + 2, jy - 1, 2, 1, '#a05e30'); R(jx, jy - 10, 2, 8, '#d08a54'); }
  E.stands();
  // the lantern on its pole, to bring the boat in
  E.stands(164); R(306, 120, 2, 44, timD); R(306, 120, 8, 1, timD); R(312, 121, 1, 3, '#3a3a3a'); R(310, 124, 5, 6, '#3a3a3a'); R(311, 125, 3, 4, lit ? (fl ? '#f5c04a' : '#e2a02a') : '#5a4a3a'); if (lit) { E.flame(312, 126, 3); E.fire(312, 128, 34); } E.stands();
  // ---- the boats on the beach: one drawn up, and one keel up (two drawn up, before Draco's passage was paid) ----
  const boat = (x, y, c) => { E.stands(y + 1, { deep: 6 }); R(x - 2, y + 1, 50, 2, 'rgba(0,0,0,.2)'); R(x, y - 8, 46, 8, c); R(x, y - 8, 46, 1, shade(c, 1.25)); R(x + 2, y - 1, 42, 1, timD); R(x - 3, y - 10, 5, 5, c); R(x + 44, y - 10, 5, 5, c); for (let q = 6; q < 44; q += 8) R(x + q, y - 7, 1, 6, 'rgba(20,14,10,.3)'); R(x + 21, y - 30, 2, 22, timD); R(x + 8, y - 11, 30, 1, timL); R(x - 6, y - 2, 4, 5, timD); E.stands(); };
  if (!f.sailed) boat(368, 160, '#5a6a6a');
  boat(396, 168, '#7a5a3a');
  E.stands(169, { deep: 6 }); for (let q = 0; q < 8; q++) R(448 + q * 2, 168 - q, 40 - q * 4, 1, q % 2 ? '#6a6a5a' : '#5a5a4a'); R(452, 160, 32, 1, timD); R(446, 168, 44, 2, 'rgba(0,0,0,.2)'); E.stands();      // keel up, for her seams
  // nets over a rock, and a coil of rope
  E.stands(166); landRock(R, 540, 166, 26, 10, ['#cfc6b0', '#a89e88', '#8a8270', '#6a6456', '#4a4640'], 5221, sun); for (let q = 0; q < 12; q++) R(530 + q * 2, 157 + (q % 3), 1, 6, 'rgba(120,110,90,.7)'); E.stands();
  E.bare(() => { landBlob(R, 352, 174, 6, 2, '#8a7a5a'); landBlob(R, 352, 174, 3, 1, '#6a5a3a'); });
  E.wetOn(143);
  if (E.snow > 0.03) { landSnow(E, 160, 28); }
  // ---- whoever is here ----
  const people = [], salt = { staff: 1, tunic: '#4a5a6a', skin: '#b07a5a', hair: '#2a1c14' };
  // the master, on a cask with his cup, turned to whoever comes up to him
  if (!f.used) people.push([166, () => { const near = nearTo(318, 176, 50); landSitter(R, 318, 166, near && me.x > 318 ? 1 : -1, { tunic: '#7a2a2a', skin: '#b07a5a', hair: '#3a2a1c', hand: [6, -17], on: (P, A) => { P(7, -19, 2, 3, '#b8703c'); P(-3, -36, 6, 3, '#a8261c'); A(-3, -36, 6, 1, '#c8402e'); } }); }]);      // (and his red cap)
  else people.push([166, () => landSitter(R, 300, 166, 1, { tunic: '#7a2a2a', skin: '#b07a5a', hair: '#3a2a1c', hand: [6, -17], on: (P, A) => { P(7, -19, 2, 3, '#b8703c'); P(-3, -36, 6, 3, '#a8261c'); A(-3, -36, 6, 1, '#c8402e'); } })]);      // (sat down among the school)
  // one of his men, rolling a cask up from the boat to the cave, and walking back for the next
  people.push([170, () => { const u = (T * 0.03) % 1, up = u < 0.5, k = up ? u * 2 : 2 - u * 2, x = Math.round(390 - k * 80), y = 170; E.P(x, y, up ? -1 : 1, Object.assign({}, salt, { moving: true, walk: T * 5, hand: up ? [7, -10] : undefined, on: up ? (P, A) => { P(8, -9, 9, 9, '#7a5a34'); A(8, -9, 9, 1, '#94703f'); A(10 + Math.round(T * 6) % 5, -8, 1, 8, '#3a2a1c'); } : undefined })); }]);      // (the cask before him as he goes up, his hands on it)
  // Draco, on the upturned boat, his ankles raw from the iron
  if (f.draco) people.push([168, () => { const near = nearTo(466, 178, 50); landSitter(R, 466, 162, near && me.x < 466 ? -1 : 1, { tunic: '#8a8680', skin: '#b89070', hair: '#5a5048', on: (P, A) => { A(-3, -2, 2, 1, '#a8402e'); A(2, -2, 2, 1, '#a8402e'); } }); }]);
  if (f.errand && !landWaiting(E, people, f.errand)) {
    if (f.errand.kind === 'errand_fight') people.push([182, () => { landBand(E, [[536, 178], [558, 186], [578, 178]]); }]);
    else people.push([179, () => { E.P(568, 179, -1, townsman(4)); }]);
  }
  people.push(...landParty(E, { from: 0, mule: [36, 182], lanista: [96, 182],
    at: [[76, 181], [60, 187], [44, 181], [28, 188], [84, 189], [12, 184], [68, 174], [50, 173]], rest: f.used ? COVE_SEATS : null, sit: true,
    holds: (x, y, d, look) => (Math.sin(T * 1.2 + x) > 0 ? { hand: [6, -17], on: P => P(7, -19, 2, 3, '#b8703c') } : null) }));      // (wine that paid no duty)
  E.byDepth(people);
  landShown(E, COVE.name, f);
} };

// =====================================================================================================
// WHOEVER A QUEST HAS WAITING AT A PLACE
// A quest that ends at a landmark says what is there (ERRANDS, in wilds.js: its `at`), and that is what is painted:
// the wolves and the big one that leads them; the one great beast, boar or bear or lion as the country has it;
// robbers round their fire; slavers, and their prisoners tied in a line; a swordsman with his followers and the farm
// people come to watch; deserters with a ram half built; or, where there is no fight in it, the soldiers glad to see
// the supplies, the pilgrims who sang all the way, the dead to be buried, the plant to be found. Each place still says
// where in its picture this stands (its `errand` spot), and paints its own if the quest is one only that place has
// (a thing in the marsh, a den in the roots) or if nothing here knows what the quest is.
// =====================================================================================================
// A fire on the ground, with stones round it.
function landCampfire(E, x, y) {
  const R = E.R; for (let q = 0; q < 7; q++) { const an = q / 7 * Math.PI * 2; R(Math.round(x + Math.cos(an) * 7), Math.round(y + Math.sin(an) * 2), 3, 2, '#6a655c'); }
  R(x - 5, y - 1, 10, 2, '#3a2a1c'); R(x - 3, y - 3, 6, 2, '#5a3a22'); E.flame(x, y - 1, 5); E.fire(x, y - 5, E.night > 0.4 ? 22 : 10);
}
// What the quest waiting here is: its kind, and who or what it has put here. Null if nothing here can say.
function landQuestHere(site) {
  if (!site || typeof errandById !== 'function' || typeof site.errand !== 'number') return null;
  const q = errandById(site.errand), T = q && ERRANDS[q.tpl]; if (!T) return null;
  const type = String(site.kind || '').replace('errand_', ''), own = /^relic_/.test(q.tpl);
  let what = q.tpl;
  if (own) what = type === 'fight' ? null : 'glint';                                    // (a place's own piece: a guarded one the place paints itself; an unguarded one is a thing to be found)
  else if (q.tpl === 'beastking' || q.tpl === 'wolfden') what = 'beast';
  else if (q.tpl === 'rescue') what = type === 'fight' ? 'slavers' : 'witness';
  else if (q.tpl === 'strayed') what = type === 'fight' ? 'boyband' : 'girl';
  return what ? { q, T, type, what, tier: q.tier || 1, kind: typeof greatKind === 'function' ? greatKind(q.tier || 1) : 'boar' } : null;
}
// Painted, into the list of who is in the picture. True if it was: and then the place paints nobody of its own for it.
function landWaiting(E, people, site) {
  const Q = landQuestHere(site), L = Q && Object.values(LAND_SCENES).find(l => l.key === E.key), spot = L && L.spots(L.facts()).find(s => s.id === 'errand');
  if (!spot || (Q.what === 'siege' && E.key === 'land_fort')) return false;      // (the fort, besieged, is seen from inside it: its gate barred. That is the fort's to paint)
  const { R, T } = E, ctx = E.ctx(), [x0, y0, x1, y1] = spot.box, wide = x1 - x0, base = y1 > 170 ? Math.min(184, y1 - 6) : y1 - 2, cx = Math.round((x0 + x1) / 2), d = cx > 295 ? -1 : 1, t = Q.tier;
  const two = y1 > 170 && wide >= 50, row = i => base - (two ? (i % 2 ? 0 : 8) : 0);                                   // (two rows of them where there is the depth for it)
  const slots = n => { const m = Math.max(1, Math.min(n, Math.floor((wide - 8) / 15))), out = []; for (let i = 0; i < m; i++) out.push([Math.round(x0 + 10 + (m === 1 ? (wide - 20) / 2 : i * (wide - 20) / (m - 1))), row(i)]); return d < 0 ? out : out.reverse(); };      // nearest the school first
  const put = (y, fn) => people.push([y, fn]);
  // (One of them: what he wears, where his hand is and what else is of him are said as he is asked for, as the painter
  // takes them: nothing is painted over him afterwards. staff: the scene knows him for a man.)
  const man = (x, y, o) => E.P(x, y, o.d || d, { tunic: o.tunic, skin: o.skin || TOWN_SKINS[(x >> 2) % 4], hair: o.hair || '#2a1c14', item: o.item, moving: !!o.moving, walk: o.walk || 0, staff: o.staff, cloak: o.cloak, hand: o.hand, on: o.on });
  const rough = ['#4a4a4a', '#5a3a2a', '#6a5a3a', '#4a5a4a', '#5a4a3a'];
  const scarf = (P, A) => { P(-3, -29, 6, 2, '#a8261c'); A(-3, -29, 6, 1, '#c8402e'); P(-5, -28, 2, 5, '#a8261c'); A(-5, -28, 1, 5, '#8a1c14'); };      // a red scarf: round his neck and up to his chin, its end down his back
  const whip = (P, A) => { for (let q = 0; q < 10; q++) A(5 + q, -24 + Math.round(Math.sin(q * 0.7 + T * 3) * 2) + q, 1, 1, 'rgba(58,42,28,.94)'); };      // a whip in his hand: its lash is a thread, and hangs off him
  switch (Q.what) {
    case 'wolves': { const ps = slots(2 + Math.min(3, t)); ps.forEach(([x, y], i) => put(y, () => E.animal('wolf', x, y, d, i === 0 ? { c: '#2a2622', big: true, seed: 7 } : { seed: i, low: Math.sin(T * 0.7 + i * 2) > 0.5 ? 6 : 0 })));      // the big one, black, with the marks of what he has killed
      put(base - 12, () => { for (let q = 0; q < 4; q++) { const bx = x0 + 6 + (q * 17) % Math.max(10, wide - 12), by = base - 2 + (q % 2) * 4; R(bx, by, 7, 1, '#efe8d8'); R(bx - 1, by - 1, 2, 3, '#efe8d8'); R(bx + 6, by - 1, 2, 3, '#efe8d8'); } landBlob(R, cx, base + 1, Math.round(wide / 2) - 4, 3, 'rgba(70,50,30,.3)'); }); return true; }      // the ground torn up, and bones in the grass
    case 'beast': { put(base, () => E.animal(Q.kind, cx, base, d, { big: true, seed: 9, up: Q.kind === 'bear' && Math.sin(T * 0.3) > 0.75 }));      // (a bear gets up on its hind legs now and then, to see)
      if (Q.q.tpl === 'wolfden') put(base - 20, () => { for (const [bx, by] of [[x0 + 8, base - 2], [x1 - 14, base + 2]]) { R(bx, by, 8, 1, '#efe8d8'); R(bx + 2, by - 2, 4, 2, '#8a8478'); } });      // (what is left of the wolves it drove out)
      else if (t >= 3 && wide >= 60) put(base - 8, () => E.animal(Q.kind, cx - d * 30, base - 8, d, { seed: 4 }));
      return true; }
    case 'bandits': { const ps = slots(Math.min(4, 2 + t)), fx = cx + d * 2, fy = base - 3; put(fy + 0.5, () => { landCampfire(E, fx, fy); for (const sx of [fx - 14, fx + 12]) { R(sx, fy - 6, 8, 7, '#c9b48a'); R(sx, fy - 6, 8, 1, '#e0cfa6'); R(sx + 2, fy - 8, 4, 2, '#8a6a3a'); } });      // their fire, and what they have taken
      ps.forEach(([x, y], i) => put(y, () => { man(x, y, { tunic: i === 0 ? '#7a2a20' : rough[i % 5], item: i % 2 ? 'staff' : 'sword', skin: TOWN_SKINS[(i + 1) % 4], on: i === 0 ? scarf : undefined }); })); return true; }      // (their leader: a red scarf)
    case 'paymaster': slots(Math.min(4, 2 + t)).forEach(([x, y], i) => put(y, () => man(x, y, i === 0 ? { tunic: '#3a3a5a', item: 'sword', skin: TOWN_SKINS[1], hair: '#3a2a1c', cloak: '#2a2a4a', on: (P, A) => A(-5, -14, 3, 1, '#c9a21e') }
      : { tunic: ['#5a5a6a', '#4a4a5a', '#6a6a7a', '#5a5a6a', '#4a4a5a'][i % 5], item: i % 2 ? 'staff' : 'sword', skin: TOWN_SKINS[(i + 1) % 4], hair: i % 3 ? '#2a1c14' : '#3a2a1c', on: (P, A) => shieldOn(P, A, '#6a6a7a') })));      // armed men, too many of them and too well kept, each behind his shield; and the one who pays them, in a good cloak with gold at its hem
      put(base + 1, () => { const bx = cx - d * 4; R(bx - 7, base - 7, 14, 8, '#5a4326'); R(bx - 7, base - 7, 14, 1, '#8a6a3a'); R(bx - 7, base - 4, 14, 1, '#3a3f48'); R(bx - 1, base - 5, 2, 3, '#c9a21e'); }); return true;      // his chest
    case 'champion': { const ps = slots(3); ps.forEach(([x, y], i) => put(y, () => { if (i === 0) man(x, y, { tunic: '#a8261c', item: 'sword', skin: TOWN_SKINS[1], on: soldierKit({ steel: '#c9a21e', knob: '#a8261c', shield: '#c9a21e' }) }); else man(x, y, { tunic: i === 1 ? '#5a3a2a' : '#4a4a4a', item: 'staff', skin: TOWN_SKINS[i % 4] }); }));      // the swordsman, in a gilded helmet with a red crest and behind a gilded shield, and his followers
      for (let i = 0; i < 3; i++) { const fx = d < 0 ? x1 - 4 - i * 9 : x0 + 4 + i * 9, fy = base - 22 - (i % 2) * 3; put(fy, () => { man(fx, fy, { tunic: TOWN_TUNICS[(i * 2 + 1) % 9], skin: TOWN_SKINS[i % 4], hair: i % 2 ? '#6a4a2a' : '#2a1c14', hand: Math.sin(T * 2 + i * 2) > 0.7 ? [4, -37] : undefined }); }); }      // and the people of the farms, come to watch, one or another with a hand up
      return true; }
    case 'slavers': case 'slavemart': { const ps = slots(Math.min(4, 2 + (Q.what === 'slavemart' ? t : Math.max(0, t - 1)))); ps.forEach(([x, y], i) => put(y, () => { man(x, y, { tunic: i === 0 ? '#2a4a4a' : ['#3a5a5a', '#4a4a3a', '#3a4a4a', '#5a5a4a'][i % 4], item: i === 0 ? undefined : i % 2 ? 'staff' : 'sword', staff: 1, skin: TOWN_SKINS[(i + 2) % 4], hand: i === 0 ? [3, -24] : undefined, on: i === 0 ? whip : undefined }); }));      // the one with the whip
      // their prisoners, tied in a line at the neck: the rope is round the neck of each, and goes back from him to the next
      const px = d < 0 ? x1 - 6 : x0 + 6, py = base - (two ? 18 : 22); put(py, () => { for (let i = 0; i < 3; i++) { const hx = px - d * i * 9; landSitter(R, hx, py, d, { tunic: ['#c9c2b2', '#b8a888', '#d8cdb6'][i], skin: TOWN_SKINS[i % 4], hair: i % 2 ? '#2a1c14' : '#6a4a2a', turn: false, on: (P, A) => { A(-4, -19, 6, 1, '#8a7a5a'); if (i < 2) P(-7, -19, 3, 1, '#8a7a5a'); } }); } });
      if (Q.what === 'slavemart') put(py - 1, () => { const ex = Math.min(px, px - d * 18) - 8; for (let q = 0; q < 6; q++) R(ex + q * 6, py - 26, 2, 28, '#5a4326'); R(ex - 1, py - 26, 34, 2, '#6b4f2c'); R(ex - 1, py - 12, 34, 2, '#6b4f2c'); });      // (the pen they are kept in)
      else put(base - 2.5, () => landCampfire(E, cx - d * 6, base - 3));
      return true; }
    case 'boyband': { const ps = slots(Math.min(4, 2 + t)); put(base - 2.5, () => landCampfire(E, cx + d * 2, base - 3)); ps.forEach(([x, y], i) => put(y, () => { if (i === ps.length - 1) { landSoldier(E, x, y, d, { skin: TOWN_SKINS[3], hand: [4, -24], on: P => { P(6, -44, 1, 44, '#8a6a3a'); P(6, -47, 1, 4, '#c1c7cc'); } }); } else man(x, y, { tunic: rough[i % 5], item: i % 2 ? 'staff' : 'sword', skin: TOWN_SKINS[(i + 1) % 4] }); })); return true; }      // outlaws round a fire, and the boy still in his soldier's tunic, holding a spear he does not know how to use
    case 'siege': { const ps = slots(Math.min(4, 2 + t)); ps.forEach(([x, y], i) => put(y, () => { landSoldier(E, x, y, d, { skin: TOWN_SKINS[i % 4], shield: i % 2 === 0, item: i % 2 ? 'sword' : undefined, on: (P, A) => { A(-4, -22, 7, 2, '#5a4a3a'); A(-4, -22, 7, 1, '#6e5c48'); } }); }));      // deserters: the army's red, gone ragged, a rag tied across it
      put(base - 20, () => { const rx = cx - 16, ry = base - 22; for (const lx of [rx, rx + 30]) { landLimb(R, lx, ry + 20, lx + 4, ry - 6, 2, 2, '#5a4326', 0, 0); landLimb(R, lx + 8, ry + 20, lx + 4, ry - 6, 2, 2, '#5a4326', 0, 0); } R(rx - 6, ry + 6, 46, 5, '#7a5a34'); R(rx - 6, ry + 6, 46, 1, '#94703f'); R(rx - 10, ry + 5, 6, 7, '#8d9094'); R(rx + 3, ry - 4, 1, 10, '#c9b890'); R(rx + 33, ry - 4, 1, 10, '#c9b890'); }); return true; }      // and the ram, half built
    case 'supplies': slots(2).forEach(([x, y], i) => put(y, () => { landSoldier(E, x, y, d, { skin: TOWN_SKINS[i + 1], hand: Math.sin(T * 3 + i * 2) > 0 ? [4, -38] : undefined }); })); put(base + 1, () => { E.crate(cx - d * 14 - 6, base, 12, 9); }); return true;      // soldiers, glad to see you, and an empty crate
    case 'pilgrims': slots(Math.min(4, Math.max(2, Math.floor(wide / 12)))).forEach(([x, y], i) => put(y, () => { const mouth = Math.sin(T * 2.4 + i * 1.7) > 0 ? (P, A) => A(2, -30, 1, 1, '#3a2a1c') : undefined; if (i % 2) landLady(E, x, y, d, { tunic: ['#c9c2b2', '#b8a888', '#d8cdb6'][i % 3], hair: '#6a4a2a', shawl: '#8a8a7a', on: mouth }); else man(x, y, { tunic: ['#c9c2b2', '#b8a888', '#d8cdb6'][i % 3], item: 'staff', hair: i ? '#c9c2b2' : '#6a4a2a', on: mouth }); })); return true;      // the pilgrims who came with you, still singing
    case 'offering': put(base, () => { R(cx - 9, base - 9, 18, 9, '#b8b2a0'); R(cx - 11, base - 12, 22, 4, '#cfc9b6'); R(cx - 11, base - 12, 22, 1, '#e8e2d2'); R(cx - 4, base - 15, 8, 3, '#b8703c'); R(cx - 4, base - 15, 8, 1, '#d08a54'); for (let q = 0; q < 2; q++) { const u = (T * 0.3 + q * 0.5) % 1; ctx.globalAlpha = 0.35 * (1 - u); R(cx - 1 + Math.sin(u * 5 + q) * 2, base - 18 - u * 14, 2, 3, '#d8d4cc'); } ctx.globalAlpha = 1; }); return true;      // a small altar, with a bowl on it, and the last of somebody's incense
    case 'survey': put(base, () => { man(cx - d * 6, base, { tunic: '#8a8a7a', hair: '#6a4a2a' }); const gx = cx + d * 8; R(gx, base - 34, 1, 34, '#c9a05a'); R(gx - 8, base - 34, 17, 1, '#c9a05a'); for (const px of [-8, 8]) { R(gx + px, base - 34, 1, 8, 'rgba(232,226,210,.6)'); R(gx + px - 1, base - 26, 3, 3, '#8d9094'); } R(cx - d * 18 - 5, base - 6, 10, 6, '#7a5a34'); R(cx - d * 18 - 5, base - 6, 10, 1, '#94703f'); }); return true;      // the surveyor's assistant, his cross-staff with its plumb lines set up, and his box
    case 'burial': put(base, () => { for (let i = 0; i < 3; i++) { const bx = x0 + 2 + i * Math.max(12, Math.floor((wide - 6) / 3)); R(bx, base - 4, 12, 4, '#d8d2c0'); R(bx, base - 4, 12, 1, '#eee8d8'); R(bx + 4, base - 4, 1, 4, '#b8b2a0'); R(bx + 11, base - 5, 3, 3, '#d8d2c0'); } R(cx + d * 14, base - 22, 1, 22, '#7a5a2a'); R(cx + d * 14 - 1, base - 3, 4, 4, '#8d9094'); }); return true;      // the dead, wrapped and laid in a row; and a spade
    case 'heirloom': case 'buried': case 'glint': put(base, () => { landBlob(R, cx, base, 9, 2, '#6a5236'); R(cx - 7, base - 2, 6, 1, '#8a6a48'); if (Q.what === 'buried') { R(cx + 8, base - 12, 1, 12, '#7a5a2a'); R(cx + 6, base - 12, 5, 1, '#7a5a2a'); } if (Math.sin(T * 1.3) > 0.8) { R(cx, base - 2, 1, 1, '#ffffff'); R(cx - 1, base - 2, 3, 1, 'rgba(255,255,255,.5)'); } }); return true;      // ground that has been turned, and now and then something catching the light in it
    case 'simples': put(base, () => { for (let i = 0; i < 4; i++) { const hx = x0 + 3 + i * Math.max(5, Math.floor((wide - 6) / 4)), hy = base - (i % 2); R(hx, hy - 2, 5, 2, '#8a9a8a'); R(hx + 1, hy - 3, 1, 1, '#a8b8a8'); R(hx + 3, hy - 3, 1, 1, '#a8b8a8'); R(hx + 2, hy, 1, 1, '#5a6a5a'); } }); return true;      // the plant in the picture: grey, toothed, close to the ground
    case 'ledger': put(base, () => { R(cx - 9, base - 7, 14, 7, '#5a4326'); R(cx - 9, base - 7, 14, 1, '#8a6a3a'); R(cx - 11, base - 12, 14, 5, '#6b4f2c'); R(cx - 11, base - 12, 14, 1, '#94703f'); R(cx - 3, base - 5, 2, 3, '#3a3f48'); R(cx + 8, base - 9, 9, 2, '#7a5a34'); R(cx + 15, base - 9, 2, 9, '#7a5a34'); for (const [px, py] of [[cx - 20, base - 1], [cx + 10, base + 1], [cx - 14, base + 2], [cx + 20, base - 2], [cx - 2, base + 3]]) { R(px, py, 4, 3, '#f2ecd8'); R(px, py, 4, 1, '#ffffff'); R(px + 1, py + 1, 2, 1, '#8a8474'); } }); return true;      // the agent's strongbox, forced, its lid thrown back; a stool kicked over; and his papers all over the ground
    case 'honey': put(base, () => { R(cx - 7, base - 6, 14, 6, '#7a5a34'); R(cx - 7, base - 6, 14, 1, '#94703f'); R(cx - 5, base - 6, 1, 6, '#5e4426'); R(cx - 4, base - 15, 8, 9, '#b8703c'); R(cx - 4, base - 15, 8, 1, '#d08a54'); R(cx - 4, base - 15, 1, 9, '#8a5028'); R(cx - 5, base - 18, 10, 3, '#e8e2d2'); R(cx - 5, base - 16, 10, 1, '#8a6a3a'); R(cx + 5, base - 8, 3, 2, '#e8b545'); }); return true;      // a jar on a block by the hut, a cloth tied over its mouth, and a piece of the comb beside it
    case 'witness': put(base, () => { landLady(E, cx, base, d, { tunic: '#6a5a6a', hair: '#d8d4cc', skin: '#c9a080', shawl: '#4a4a5a', hand: [3, -22], on: (P, A) => { P(5, -27, 1, 27, '#6b4f2c'); A(5, -27, 1, 1, '#8a6a48'); } }); }); return true;      // an old woman, who saw it, on her stick
    case 'girl': put(base, () => { landLady(E, cx - d * 8, base, d, { tunic: '#b8a070', hair: '#2a1c14', item: 'jar' }); }); return true;      // a girl carrying water: the jar on her head, and a hand up to it (she stands to one side of the middle, where the mark of the quest would be over her jar)
    default: return false;
  }
}
// Each place's ground knows the key its picture is painted by, and the painter knows the ground by that key: what stands on it is kept under that (placeSolid, in places.js).
for (const L of Object.values(LAND_SCENES)) if (L.walk) { L.walk.key = L.key; placeWalks[L.key] = L.walk; }
