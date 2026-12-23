// Whether what stands in a scene says the same thing to the painter and to the walker. A thing in the picture of a
// place (of the town, a landmark, a room) says where its foot is as it is painted (E.stands, E.at, or its place in a
// list painted in order of depth), and that one saying is both where whoever is behind it is painted behind it and the
// ground nobody walks on (placeSolid in places.js). So what goes wrong is a thing painted with no foot, which is walked
// over, or something painted on somebody who stands nearer than it; and, should the painter and the walker ever be told
// apart again, a foot that can be stood on, or ground that is shut with nothing standing at it. This paints every
// place of the town, every landmark and every room without a page, and lists what it finds. Run from the project folder:
//   node tools/scenes.js             every scene, and how many faults of each kind it has
//   node tools/scenes.js market      the faults of the scenes with that in their names, one to a line, each with the
//                                    lines of the scripts that paint it
//   node tools/scenes.js --campaign  the places of the town in every week of a campaign, where it is else the first forty
// The tests run the same check and fail on any fault: a thing added to a scene is given its foot (or painted in
// E.bare, if it lies flat) until this has nothing to say of it.
// The kinds of fault, each with where in the picture it is (the picture is 590 dots by 190):
//   through   a thing says where its foot is, and a man can stand on that very line, inside it: he walks through it
//   over      a block of colour that says nothing stands on ground he can walk, and he can stand up inside it: he is
//             painted over it though he is behind it. (What lies flat, a rug or a step, is painted in E.bare.)
//   shut      ground he may not stand on, six dots wide or more, with the foot of nothing near it: he cannot go round
//             the back of something. (A thing that says how far back it goes, deep, answers for the ground that far
//             behind its foot, and ground said to be shut with E.shut is answered for.)
//   on        something painted on somebody who stands nearer than it says it does. The brush of a place keeps what it
//             paints after him off him (unless it says a foot as near as his, or he says he is behind what comes next),
//             so this is something painted past the brush. What hangs in the air before him says so (E.air); what he
//             wears or holds is said of him (on, held).
// A landmark is looked at in every state of its story, with each kind of visitor waiting and with the school at rest
// there; a room empty, barred with a find in it, with the column resting, and with its ways out painted, every look
// of them (a room of the tomb with the ways its own node has, its people in it, and its pens open). A place of the town
// is looked at in an ordinary week, and then in the weeks of a campaign the auto-player plays (tools/autoplay.js): who
// stands in one and what is set up in it goes by the week, a queue on a day of games, the lot of an auction, and a
// week nobody painted is a week nobody looked at. What is not looked at: the yard, which
// notes what stands in it as it paints it; any hour, season or weather but one, outside those weeks; what the painter of every place adds
// when the place has painted itself (its cat, its pigeons); and whether the people who walk about a place of the
// town walk through its things.
const fs = require('fs'), path = require('path');
const { drawingGame } = require('./page');

// This is run inside the game (tools/page.js), and so can use nothing that is declared out here.
function sceneAudit(asked) {
  const want = asked.want;
  const random = Math.random; let seed = 20261214;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;      // (the same game and the same pictures every time)
  try {
    newGame(); wildMap(); G.field = { x: WILD.TOWN.x + 26, y: WILD.TOWN.y, armed: false, walked: 0, next: 900, at: null, door: null, far: false, fight: null, days: 0, packs: [] }; wildPacks();
    const cv = document.createElement('canvas'); cv.width = 1180; cv.height = 380; cv.offsetWidth = 1180;
    // Every solid block of colour a place paints is noted, with what the place had said of it by then: its foot and
    // how it said it (mode: 'stands', 'at', 'list' for one of a list painted in order of depth, 'through', or 'none'),
    // which thing it is part of, and whether it is part of somebody (who), of the school that has walked in (party), or
    // of the ground (bare).
    const can = Object.getPrototypeOf(cv.getContext('2d')), fill0 = can.fillRect;
    // Where a block is painted from, for a scene that was asked for by name: the nearest line of the scripts that is
    // not the painter's own, and the line of the scene's own picture that led to it (as 'lands.js 633', or 'lands.js 201 < 633').
    let locate = false;
    const here = () => {
      const was = Error.stackTraceLimit; Error.stackTraceLimit = 40; const st = new Error().stack.split('\n'); Error.stackTraceLimit = was;
      const fr = []; for (const l of st) { const m = l.match(/at (?:(\S+) \()?(\w+)\.js:(\d+):\d+/); if (m) fr.push({ fn: m[1] || '', file: m[2], line: +m[3] }); }
      const own = fr.filter(f => f.file !== 'places'), a = own[0] || fr[1] || fr[0], top = fr.find(f => /(^|\.)draw$/.test(f.fn));
      return a ? a.file + '.js ' + a.line + (top && (top.line !== a.line || top.file !== a.file) ? ' < ' + top.line : '') : '';
    };
    let rec = null, folk = null, said = null, live = false, foot = 0, mode = 'none', open = false, deep = 0, baseFoot = 0, baseMode = 'none', baseOpen = false, baseDeep = 0, thing = 0, who = 0, party = 0, bare = 0, seq = 0;
    // Whoever is painted is written down dot for dot (own: which of them each dot is), unless he says he is behind
    // what the place goes on to paint. A solid block painted afterwards on a dot of his is written against him unless
    // it says a foot as near as he stands (placeDepth has his), or is in the air: said to be (E.air), a flame
    // (E.flame), or what the wind carries along the ground (sceneLitter).
    const own = new Uint16Array(590 * 190); let bodies = null, cur = 0, air = 0, thru = 0, when = 7;
    const body = (c, x, y, o) => (rec && live && c && c.canvas === placeLayer && !(o && o.behind) ? bodies.push({ x: Math.round(x), y: Math.round(y), n: 0, src: '' }) : 0);
    const laid = (x, y, w, h) => {
      const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(590, Math.ceil(x + w)), y0 = Math.max(0, Math.floor(y)), y1 = Math.min(190, Math.ceil(y + h));
      if (who > 0) { for (let yy = y0; yy < y1; yy++) own.fill(cur, yy * 590 + x0, yy * 590 + x1); return; }
      if (air > 0) return;
      const f = foot > 0 ? foot : mode === 'through' ? thru : 0; let n = 0, b = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0, r = yy * 590; xx < x1; xx++) { const o = own[r + xx]; if (!o) continue; own[r + xx] = 0; if (f < placeDepth[r + xx]) { n++; b = o; } }
      if (n) { const B = bodies[b - 1]; B.n += n; if (locate && !B.src) B.src = here(); }
    };
    can.fillRect = function (x, y, w, h) {
      if (rec && live && this.canvas === placeLayer && w > 0 && h > 0) { const st = this.fillStyle;
        if (typeof st === 'string' && (st[0] === '#' || st[3] === '(') && this.globalAlpha > 0.9) { laid(x, y, w, h); rec.push({ x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h), foot, mode, open, deep, thing, who: who > 0, party: party > 0, bare: bare > 0, seq: seq++, src: locate ? here() : '' }); } }
      return fill0.call(this, x, y, w, h);
    };
    const person0 = yardPerson, animal0 = yardAnimal, party0 = landParty, litter0 = sceneLitter, sites0 = landSites;
    sceneLitter = function () { air++; try { return litter0.apply(this, arguments); } finally { air--; } };
    yardPerson = function (c, x, y, d, o) { if (rec && c && c.canvas === placeLayer && !party) folk.push({ x, y, w: 6, h: 38, deep: 0 }); if (!who) cur = body(c, x, y, o); who++; try { return person0.apply(this, arguments); } finally { who--; } };
    // (An animal is somebody too: as wide as its body is long, as near as the foot of what it is up on, if it says
    // one, and in the way as far back as it says.)
    yardAnimal = function (c, kind, x, y, d, o) {
      if (rec && live && c && c.canvas === placeLayer && !party && !(o && (o.lightOnly || o.cut))) { const K = BEAST_ART[kind] || ANIMALS[kind]; folk.push({ x, y: (o && o.foot) || y, w: (K.bw >> 1) + 8, h: (K.lh || 0) + (K.bh || 8) + 12, deep: (o && o.deep) || 0 }); }
      if (!who) cur = o && (o.lightOnly || o.cut) ? 0 : body(c, x, y, o);
      who++; try { return animal0.apply(this, arguments); } finally { who--; } };
    landParty = function () { return party0.apply(this, arguments).map(it => { const own = it.slice(); own[1] = () => { party++; try { return it[1](); } finally { party--; } }; return own; }); };
    const within = (y, m, f, o) => { const was = [foot, mode, open, deep, baseFoot, baseMode, baseOpen, baseDeep]; foot = baseFoot = y > 0 ? Math.round(y) : 0; mode = baseMode = m; open = baseOpen = !!(o && o.open); deep = baseDeep = (o && o.deep) || 0; thing++; try { return f(); } finally { [foot, mode, open, deep, baseFoot, baseMode, baseOpen, baseDeep] = was; } };
    const paint = tab => {
      const scene = PLACE_SCENES[tab], draw = scene.draw;
      locate = !!(want && want.some(w => tab.toLowerCase().includes(w)));
      rec = []; folk = []; said = []; bodies = []; own.fill(0); cur = 0; air = 0; thru = 0; foot = baseFoot = 0; mode = baseMode = 'none'; open = baseOpen = false; deep = baseDeep = 0; seq = 0;
      scene.draw = function (E) {
        const stands = E.stands, through = E.through, at = E.at, byDepth = E.byDepth, bareOf = E.bare, shutOf = E.shut, airOf = E.air, flameOf = E.flame;
        E.stands = (y, o) => { if (y > 0) { foot = Math.round(y); mode = 'stands'; open = !!(o && o.open); deep = (o && o.deep) || 0; thing++; } else { foot = baseFoot; mode = baseMode; open = baseOpen; deep = baseDeep; } return stands(y, o); };
        E.through = () => { if (foot > 0) thru = foot; foot = -1; mode = 'through'; return through(); };
        E.at = (y, f, o) => at(y, () => within(y, 'at', f, o), o);
        E.byDepth = list => { foot = baseFoot = 0; mode = baseMode = 'none'; return byDepth(list.map(p => [p[0], () => within(p[0], 'list', p[1], p[2]), p[2]])); };
        E.bare = f => { bare++; try { return bareOf(f); } finally { bare--; } };
        E.air = f => { air++; bare++; try { return airOf(f); } finally { air--; bare--; } };      // (and what hangs in the air stands on nobody's ground)
        E.flame = function () { air++; try { return flameOf.apply(this, arguments); } finally { air--; } };
        E.shut = (x0, y0, x1, y1) => { said.push([x0, y0, x1, y1]); return shutOf(x0, y0, x1, y1); };
        live = true; try { return draw.call(this, E); } finally { live = false; }      // (what the painter of every place adds when the place is done, its cat and its pigeons, is not the place's to answer for)
      };
      try { drawPlace(cv, when, tab); } finally { scene.draw = draw; }
      const got = { rec, folk, said, bodies }; rec = folk = said = bodies = null; return got;
    };
    const touch = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
    // Blocks that touch one another, as one thing: each with the box it fills.
    const lumps = rects => {
      const rs = rects.slice().sort((a, b) => a.x - b.x), par = rs.map((_, i) => i), top = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length && rs[j].x <= rs[i].x + rs[i].w; j++) if (touch(rs[i], rs[j])) par[top(i)] = top(j);
      const by = {}; rs.forEach((r, i) => { (by[top(i)] = by[top(i)] || []).push(r); });
      return Object.values(by).map(g => ({ rs: g, x0: Math.min(...g.map(r => r.x)), x1: Math.max(...g.map(r => r.x + r.w)), y0: Math.min(...g.map(r => r.y)), y1: Math.max(...g.map(r => r.y + r.h)) }));
    };

    // One scene: blocked says whether a man may not stand at x, y; his ground is from top down to low. (again: the
    // pictures of each place that have been looked at already, by the things in them. A place that paints nothing it
    // had not before is looked at only for whoever is painted over.)
    function faults(tab, blocked, top, low, again) {
      const { rec, folk, said, bodies } = paint(tab), out = [], X0 = 14, X1 = 576;
      for (const B of bodies) if (B.n) out.push({ kind: 'on', at: 'whoever is at ' + B.x + ',' + B.y, note: B.n + ' dots of him are painted over by what neither says a foot as near as his nor is in the air' + (B.src ? '; painted at ' + B.src : '') });
      if (again) { let sig = 0; for (const r of rec) if (!r.who && !r.party && r.h >= 3 && r.w >= 2) sig = (Math.imul(sig, 31) + r.x * 7 + r.y * 131 + r.w * 1009 + r.h * 10007 + r.foot * 100003) | 0;
        const had = again[tab] || (again[tab] = new Set()); if (had.has(sig)) return out; had.add(sig); }
      const shut = new Uint8Array(590 * 190), near = new Uint8Array(590 * 190);
      for (let y = top; y <= low; y++) for (let x = X0; x <= X1; x++) if (blocked(x, y)) shut[y * 590 + x] = 1;
      const free = (x, y) => x >= X0 && x <= X1 && y >= top && y <= low && !shut[y * 590 + x];
      const by = (x0, x1, f, back) => { for (let y = Math.max(top, f - Math.max(8, (back || 0) + 2)); y <= Math.min(low, f + 2); y++) near.fill(1, y * 590 + Math.max(0, x0 - 7), y * 590 + Math.min(590, x1 + 7)); };      // (the ground at the foot of something, and as far back as it says it goes)
      for (const b of said) by(b[0], b[2], b[3], b[3] - b[1]);      // (and ground the place says is shut: water, a bed of herbs)
      // ---- what says where its foot is
      const things = {};
      for (const r of rec) if (!r.who && !r.party && r.foot > 0 && r.mode !== 'through') (things[r.thing] = things[r.thing] || []).push(r);
      for (const id in things) {
        const rs = things[id], f = rs[0].foot, told = rs[0].mode !== 'list';
        const base = rs.filter(r => r.y + r.h >= f - 4 && r.y + r.h <= f + 3); if (!base.length) continue;      // (what does not come down to its foot stands on something else, which answers for the ground)
        const x0 = Math.min(...base.map(r => r.x)), x1 = Math.max(...base.map(r => r.x + r.w));
        by(Math.min(...rs.map(r => r.x)), Math.max(...rs.map(r => r.x + r.w)), f, rs[0].deep);      // (the ground at its foot is accounted for as far as the thing is wide, not only where it comes down)
        if (!told || rs[0].open || f < top || f > low) continue;      // (what says it is walked through is taken at its word)
        let n = 0, open = 0;
        for (let x = Math.max(X0, x0); x < Math.min(X1 + 1, x1); x++) { const rows = [f - 1, f - 2].filter(y => y >= top && y <= low); if (!rows.length) continue; n++; if (rows.every(y => free(x, y))) open++; }
        if (open >= 4 && open * 4 >= n) out.push({ kind: 'through', at: `foot ${f}, x ${x0} to ${x1}`, note: `${open} of the ${n} dots of its foot can be stood on; it is ${f - Math.min(...rs.map(r => r.y))} high` });
      }
      // (whoever stands still in the place shuts the ground at his feet: who is there changes with the game, so it is taken as accounted for)
      for (const p of folk) for (let y = Math.max(top, p.y - Math.max(8, p.deep + 2)); y <= Math.min(low, p.y + 2); y++) near.fill(1, y * 590 + Math.max(0, p.x - p.w - 5), y * 590 + Math.min(590, p.x + p.w + 6));
      // (and the school's mule, which stands where the place puts it and is gone round like anything of the place's own)
      const ours = {}; for (const r of rec) if (r.party && !r.bare && r.foot > 0) (ours[r.thing] = ours[r.thing] || []).push(r);
      for (const id in ours) { const rs = ours[id]; by(Math.min(...rs.map(r => r.x)), Math.max(...rs.map(r => r.x + r.w)), rs[0].foot, rs[0].deep); }
      // ---- what says nothing: every block of some height that is not the ground, and has not had the ground painted over it since
      const ground = rec.filter(r => r.w >= 500);
      const mute = rec.filter(r => !r.who && !r.party && !r.bare && r.mode === 'none' && r.h >= 4 && r.w < 500 && r.y + r.h > top
        && !ground.some(g => g.seq > r.seq && g.x <= r.x && g.x + g.w >= r.x + r.w && g.y <= Math.max(r.y, top) && g.y + g.h >= r.y + r.h));
      // (a lump of them one dot wide is taken for a mark on the ground, the joint between two boards: it is neither a thing nor the foot of one)
      for (const g of lumps(mute)) if (g.x1 - g.x0 > 1) for (const r of g.rs) if (r.y + r.h >= g.y1 - 4) by(r.x, r.x + r.w, g.y1);
      // What stands up is what is painted six dots high or more without a gap, whether in one block or a row at a time
      // (a trunk, a rock): so every dot such paint covers is written down (cover), and each stretch of it down a
      // column that is six high or more is part of something standing (tall). A tuft or a pebble is not.
      const cover = new Uint8Array(590 * 190), tall = new Uint8Array(590 * 190);
      const up = rec.filter(r => !r.who && !r.party && !r.bare && r.mode === 'none' && r.w < 500 && !ground.some(g => g.seq > r.seq && g.x <= r.x && g.x + g.w >= r.x + r.w && g.y <= Math.max(r.y, top) && g.y + g.h >= r.y + r.h));
      for (const r of up)
        { const x0 = Math.max(0, r.x), x1 = Math.min(590, r.x + r.w); if (x1 > x0) for (let y = Math.max(0, r.y); y < Math.min(190, r.y + r.h); y++) cover.fill(1, y * 590 + x0, y * 590 + x1); }      // (what is painted wholly off the side of the picture covers none of it)
      for (let x = X0; x <= X1; x++) for (let y = 0; y < 190;) { if (!cover[y * 590 + x]) { y++; continue; } let e = y; while (e < 190 && cover[e * 590 + x]) e++; if (e - y >= 6) for (let k = y; k < e; k++) tall[k * 590 + x] = 1; y = e; }
      const done = new Uint8Array(590 * 190);
      for (let y = 0; y < 190; y++) for (let x = X0; x <= X1; x++) { const c = y * 590 + x; if (!tall[c] || done[c]) continue;
        const q = [c], cells = []; done[c] = 1; let x0 = x, x1 = x, y0 = y, y1 = y;
        while (q.length) { const d = q.pop(), dx = d % 590, dy = (d - dx) / 590; cells.push(d); if (dx < x0) x0 = dx; if (dx > x1) x1 = dx; if (dy < y0) y0 = dy; if (dy > y1) y1 = dy;
          for (const e of [d - 1, d + 1, d - 590, d + 590]) { const ex = e % 590, ey = (e - ex) / 590; if (ex < X0 || ex > X1 || ey < 0 || ey > 189 || !tall[e] || done[e]) continue; done[e] = 1; q.push(e); } }
        if (x1 - x0 < 2 || y1 + 1 <= top + 3 || y1 + 1 > low + 2) continue;      // (a line; or something that stands behind the ground, or before it)
        // he can stand inside it: on a dot of it with four more of it under his feet, and on more than one line of it (a single line is the top edge of something that answers for the ground under it)
        let n = 0, sx0 = 590, sx1 = 0, sy0 = 190, sy1 = 0; const lines = new Set(); for (const d of cells) { const dx = d % 590, dy = (d - dx) / 590; if (dy >= top && free(dx, dy) && dy + 4 < 190 && tall[d + 590 * 4] && tall[d + 590] && tall[d + 590 * 2] && tall[d + 590 * 3]) { n++; lines.add(dy); if (dx < sx0) sx0 = dx; if (dx > sx1) sx1 = dx; if (dy < sy0) sy0 = dy; if (dy > sy1) sy1 = dy; } }
        // (and the lines that paint the most of it where he can stand, for a scene asked for by name)
        const from = {}; if (locate && n >= 4) for (const r of up) if (r.src) { const a = Math.max(0, Math.min(r.x + r.w, sx1 + 1) - Math.max(r.x, sx0)) * Math.max(0, Math.min(r.y + r.h, sy1 + 5) - Math.max(r.y, sy0)); if (a > 0) from[r.src] = (from[r.src] || 0) + a; }
        const lead = Object.keys(from).sort((p, q) => from[q] - from[p]).slice(0, 4);
        if (n >= 4 && lines.size >= 2) out.push({ kind: 'over', at: `${x0},${y0} to ${x1 + 1},${y1 + 1}`, note: 'he can stand inside it, and is painted over it: ' + n + ' dots of it, from ' + sx0 + ',' + sy0 + ' to ' + (sx1 + 1) + ',' + (sy1 + 1) + (lead.length ? '; painted at ' + lead.join(', ') : '') }); }
      // ---- ground that is shut, with the foot of nothing near it
      const seen = new Uint8Array(590 * 190);
      for (let y = top; y <= low; y++) for (let x = X0; x <= X1; x++) { const c = y * 590 + x; if (!shut[c] || near[c] || seen[c]) continue;
        const q = [c]; seen[c] = 1; let n = 0, x0 = x, x1 = x, y0 = y, y1 = y;
        while (q.length) { const d = q.pop(), dx = d % 590, dy = (d - dx) / 590; n++; if (dx < x0) x0 = dx; if (dx > x1) x1 = dx; if (dy < y0) y0 = dy; if (dy > y1) y1 = dy;
          for (const e of [d - 1, d + 1, d - 590, d + 590]) { const ex = e % 590, ey = (e - ex) / 590; if (ex < X0 || ex > X1 || ey < top || ey > low || !shut[e] || near[e] || seen[e]) continue; seen[e] = 1; q.push(e); } }
        if (n >= 30 && x1 - x0 >= 5 && y1 - y0 >= 3) out.push({ kind: 'shut', at: `${x0},${y0} to ${x1 + 1},${y1 + 1}`, note: n + ' dots of ground' }); }
      return out;
    }

    const all = {};
    yardForce = { weather: 'clear', u: 0.4 };
    G.fac.stores = 3; G.jobs = [{}, {}];                // (the granary and what goes with it are built, and two contracts are out: what a school has by its second year)
    for (const tab of Object.keys(GUEST)) { const o = GUEST[tab](); let rects = null;
      all[tab] = faults(tab, (x, y) => guestIn(rects || (rects = guestRects(tab)), x, y), guestTop(tab, o), GUEST_FOOT); }
    G.jobs = [];
    // A landmark is looked at in every state of its story (not begun, at each step of it, and after each way it can end),
    // with nobody waiting there; and, with its story not begun, with whoever each kind of quest puts there, and with the
    // school resting there. (Who waits is put there for the purpose: to ask who is lays out the whole country to find
    // where the place stands, which is ten seconds.) A fault is written down once, with the first state it was found in.
    const taleOf = {}, endsOf = {};
    for (const id in TALES) { const t = TALES[id], ends = new Set(); for (const st of t.steps) { if (st.mark && !taleOf[st.mark]) taleOf[st.mark] = id; for (const o of st.opts || []) for (const fn of [o.run, o.won, o.lost]) if (fn) for (const m of fn.toString().matchAll(/t\.end = (?:[^;']*\? )?'(\w+)'(?: : '(\w+)')?/g)) { ends.add(m[1]); if (m[2]) ends.add(m[2]); } } for (const k in (t.lore || {})) ends.add(k); endsOf[id] = [...ends]; }
    const M = wildMap(), day0 = G.day; M.tales = M.tales || {}; M.used = M.used || {};
    let waits = [];
    landSites = () => waits;
    const merge = (key, list, state) => { const had = all[key] || (all[key] = []), seen = new Set(had.map(f => f.kind + ' ' + f.at)); for (const f of list) if (!seen.has(f.kind + ' ' + f.at)) { seen.add(f.kind + ' ' + f.at); had.push(state ? Object.assign(f, { note: f.note + ' (' + state + ')' }) : f); } };
    for (const name of Object.keys(LAND_SCENES)) { const L = LAND_SCENES[name], W = L.walk, id = taleOf[name], states = [[null, null, false]];
      if (id) { for (const tale of [{ step: 0 }, { step: 1 }, { step: 1, help: true, asked: true, paid: true, proof: true, seen: true, child: true, tasted: true, bought: true }, { step: 2 }]) states.push([tale, null, false]); for (const e of endsOf[id]) states.push([{ step: 2, done: day0, end: e }, null, false]); }
      // (and with a story that follows on another standing there: what is written down of both, at each step of the second and after each of its ends)
      for (const next in TALES) { const T = TALES[next]; if (T.after && T.steps.some(S => S.mark === name)) for (const st of T.steps.map((S, step) => ({ step, grave: true })).concat(Object.keys(T.lore).map(end => ({ step: 3, done: day0, end, grave: true })))) states.push([{ step: 0, then: { [T.after.tale]: { step: 2, done: day0, end: T.after.end }, [next]: st } }, null, false]); }
      for (const wait of ['tale', 'errand_fetch', 'errand_fight', 'errand_give']) states.push([null, wait, false]);
      states.push([null, null, true]);
      for (const [tale, wait, used] of states) { let B = null;
        if (id) { if (tale) M.tales[id] = JSON.parse(JSON.stringify(tale)); else delete M.tales[id]; } for (const next in TALES) if (TALES[next].after) delete M.tales[next]; if (tale && tale.then) Object.assign(M.tales, JSON.parse(JSON.stringify(tale.then)));
        if (used) M.used[name] = G.day; else delete M.used[name];
        waits = wait === 'tale' ? [{ kind: 'tale', name: 'Somebody', x: 0, y: 0 }] : wait ? [{ kind: wait, errand: true, name: 'Somebody waiting', x: 0, y: 0 }] : [];
        yardForce = { weather: 'clear', u: 0.3 };
        prov.scene = { name, t0: performance.now() - 5000, told: null, look: '', hover: null };      // (walked about, as wildEnter puts the school there)
        for (let i = 0; i < 6; i++) landStep(0.05);
        merge(L.key, faults(L.key, (x, y) => landIn(W, B || (B = landBlocks(W)), x, y), W.top, W.foot), (tale ? 'story at ' + (tale.then ? JSON.stringify(tale.then) : tale.end || 'step ' + tale.step + (tale.help ? ', helped' : '')) : '') + (wait ? 'with ' + wait + ' waiting' : '') + (used ? 'the school resting' : '')); }
      if (id) delete M.tales[id]; for (const next in TALES) if (TALES[next].after) delete M.tales[next]; delete M.used[name]; }
    prov.scene = null; waits = [];
    // A room is looked at as it is seen from outside, with nobody in it; with everything that can bar the way stood in
    // it, and a find; with the column resting at its fire; and, if ways lead on out of it, with every look of opening
    // its kind of place has, three at a time (from another look on in each room, so that a look is seen in more than
    // one of the three openings). In the tomb of the hill-king every node is a room of its own, whose openings are
    // painted for the ways that node has: each is looked at with those, with the boy at the pens and the old man in
    // the hall, and with the pens open.
    const view0 = roomView, nth = {}; let view = null;
    roomView = () => view;
    try {
      for (const key of Object.keys(ROOMS)) { const W = ROOMS[key].walk, bare = roomShown(key), set = ROOMS[key].set, tomb = set === 'tomb' ? { kind: 'barrow' } : null;
        for (const [V, state] of [[null, ''], [Object.assign({}, bare, { node: 'find', foes: ['chief', 'man', 'wolf', 'boar', 'man', 'bear', 'lion', 'man'] }, tomb, tomb && { met: false }), 'barred, and a find'], [Object.assign({}, bare, { live: true, node: 'rest' }, tomb), 'the column resting']]) { let B = null;
          view = V; merge(key, faults(key, (x, y) => landIn(W, B || (B = landBlocks(W)), x, y), W.top, W.foot), state); }
        if (!/_(mouth|\d+)$/.test(key)) continue;      // (the last room of a place is not gone on from)
        const ways = list => list.map((look, q) => ({ i: q + 1, slot: q, to: q + 1, name: look, look })).filter(w => w.look), sets = [];
        if (tomb) { const made = PLACE_MADE.barrow, names = made.way[key === 'room_tomb_mouth' ? 0 : made.look.indexOf(+key.slice(10), 1)], slots = (ROOMS[key].slots || ROOM_SLOTS)[names.length], three = ['', '', '']; names.forEach((name, j) => { three[slots[j]] = roomWayLook(set, name); }); sets.push(three); }
        else { const looks = Object.keys(ROOM_WAY_SIZE[set]), from = nth[set] = (nth[set] || 0) + 1; for (let g = 0; g < looks.length; g += 3) sets.push([0, 1, 2].map(q => looks[(g + q + from) % looks.length])); }
        for (const three of sets) { let B = null;
          view = Object.assign({}, bare, { ways: ways(three) }, tomb, tomb && { lions: false }); merge(key, faults(key, (x, y) => landIn(W, B || (B = landBlocks(W)), x, y), W.top, W.foot), 'its ways out: ' + three.filter(Boolean).join(', ')); } }
    } finally { roomView = view0; }
    // The places of the town once more, in the weeks of a campaign: every place before the business of each week, and
    // after the fights on a day of games, at an hour, in a weather and at a moment that go round.
    let looks = 0;
    if (asked.weeks > 0) {
      landSites = sites0;
      const HOURS = [0.4, 0.92, 0.75, 0.3, 0.6], SKIES = ['clear', 'rain', 'clear', 'snow', 'clear', 'storm', 'fog'], had = {}, spend0 = botSpend, end0 = endDay, DONE = {}; let weeks = 0;
      const look = what => { const was = yardForce, u = HOURS[looks % 5], weather = SKIES[looks % 7]; when = 7 + (looks % 12) * 3.7; looks++; yardForce = { weather, u };
        const state = 'day ' + G.day + ' of a campaign' + what + ', the hour ' + u + ', ' + weather + (isGamesDay() ? ', games' : '') + (G.festival ? ', the festival ' + G.festival.type + ' on day ' + G.festival.day : '') + (G.auction && !G.auction.done ? ', an auction' : '');
        try { for (const tab of Object.keys(GUEST)) { const g = GUEST[tab](); let rects = null; merge(tab, faults(tab, (x, y) => guestIn(rects || (rects = guestRects(tab)), x, y), guestTop(tab, g), GUEST_FOOT, had), state); } }
        finally { yardForce = was; when = 7; } };
      botSpend = function () { if (weeks++ >= asked.weeks) throw DONE; look(''); return spend0.apply(this, arguments); };
      endDay = function () { if (isGamesDay()) look(', after its games'); return end0.apply(this, arguments); };
      try { playRun(); } catch (e) { if (e !== DONE) throw e; } finally { botSpend = spend0; endDay = end0; }
    }
    return JSON.stringify({ all, looks });
  } finally { Math.random = random; }
}

// The scenes asked for by name, when this is run by hand: they are also told which lines of the scripts paint what is found in them.
const named = () => (require.main === module ? process.argv.slice(2).filter(a => a[0] !== '-').map(a => a.toLowerCase()) : []);
// The faults of every scene: { scene: ['kind where', ...] }, and what there is to say of each ({ 'scene: kind where': note });
// and how many times the town was looked at in the campaign (weeks: for how many of its weeks, forty if nothing is said).
// The auto-player is handed in as it is written in its own tool, between the first line of it and its report.
function sceneFaults(o) {
  const bot = fs.readFileSync(path.join(__dirname, 'autoplay.js'), 'utf8'), a = bot.indexOf('\nslot = 0;'), b = bot.indexOf('\nconst runs = []');
  if (a < 0 || b < a) throw new Error('the auto-player is not written as it was: tools/autoplay.js');
  const weeks = o && o.weeks !== undefined ? o.weeks : 40;
  const { all, looks } = JSON.parse(drawingGame({ quick: true, helpers: 'const SKILL = "good", RUNS = 1;' + bot.slice(a, b) })(sceneAudit, { want: named(), weeks })), found = {}, notes = {};
  for (const tab of Object.keys(all).sort()) {
    found[tab] = [...new Set(all[tab].map(f => f.kind + ' ' + f.at))].sort();
    for (const f of all[tab]) notes[tab + ': ' + f.kind + ' ' + f.at] = f.note;
  }
  return { found, notes, looks };
}
module.exports = { sceneFaults };

if (require.main === module) {
  const want = named(), { found, notes } = sceneFaults({ weeks: process.argv.includes('--campaign') ? 1e9 : 40 });
  const KINDS = ['through', 'over', 'shut', 'on'], pad = (s, n) => String(s).padEnd(n);
  const tabs = Object.keys(found).filter(tab => !want.length || want.some(w => tab.toLowerCase().includes(w)));
  if (want.length) for (const tab of tabs) {
    console.log(tab + (found[tab].length ? '' : ': nothing'));
    for (const f of found[tab]) console.log('  ' + pad(f, 40) + notes[tab + ': ' + f]);
  } else {
    console.log(pad('scene', 20) + KINDS.map(k => pad(k, 9)).join(''));
    for (const tab of tabs) console.log(pad(tab, 20) + KINDS.map(k => pad(found[tab].filter(f => f.startsWith(k + ' ')).length || '.', 9)).join(''));
    const every = tabs.flatMap(tab => found[tab]);
    console.log(pad(tabs.length + ' scenes', 20) + KINDS.map(k => pad(every.filter(f => f.startsWith(k + ' ')).length, 9)).join(''));
  }
  if (tabs.some(tab => found[tab].length)) process.exitCode = 1;
}
