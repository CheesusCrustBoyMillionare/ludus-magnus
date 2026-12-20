'use strict';
// The mod maker: a mod made in a window of the game (makerModal in main.js) instead of written by hand. It holds the mod
// as its files will say it (a draft: what mod.json says, the three lists of gladiators.json, origins.json and
// events.json, and the pictures by their paths), so that what is made is a mod like any other: it is checked as the
// game reads every mod (readMod), kept in the browser as the Mods window keeps one, or saved as a .zip of its folder
// for the mods folder of the desktop game or for handing on. A mod already made can be opened in it again.
// Nothing here needs a page: the window paints, asks and saves; this makes, changes and writes out the draft.

const MAKER_KEY = 'ludus-magnus-mod-draft';      // the draft as it was left, kept in the browser between visits
// The lists of a mod, by the key the draft and mod.json give them and the file they are kept in.
const MAKER_LISTS = [['gladiators', 'gladiators.json'], ['origins', 'origins.json'], ['events', 'events.json']];

// A mod with nothing in it yet.
function makerBlank() {
  return { head: { id: 'my-mod', name: $t('modmaker.makerBlank.head.my_mod'), version: '1.0', author: '', about: '' }, gladiators: [], origins: [], events: [], pics: {} };
}
const makerCopy = v => JSON.parse(JSON.stringify(v));

// A mod's files (as the exe reads its folder, or the Mods window keeps it) as a draft. What says the same thing in two
// ways (stats as a list, potential as one number) is said in the one way the window edits; a file that cannot be read
// is named in lost, and the draft is made without it.
function makerDraft(src) {
  const files = src && src.files && typeof src.files === 'object' ? src.files : {}, lost = [];
  const json = f => {
    if (typeof files[f] !== 'string') return undefined;
    try { return JSON.parse(files[f].replace(/^\uFEFF/, '')); } catch (e) { lost.push(f); return undefined; }
  };
  const h = json('mod.json'), head = h && typeof h === 'object' && !Array.isArray(h) ? h : {};
  const D = makerBlank();
  D.head = {};
  for (const k in head) if (!MAKER_LISTS.some(([l]) => l === k)) D.head[k] = makerCopy(head[k]);
  if (D.head.id === undefined) D.head.id = modSlug(src && src.dir) || 'my-mod';
  for (const [k, f] of MAKER_LISTS) {
    const a = head[k] !== undefined ? head[k] : json(f);
    D[k] = Array.isArray(a) ? makerCopy(a).filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
  }
  for (const g of D.gladiators) {
    if (Array.isArray(g.stats)) g.stats = { str: g.stats[0], agi: g.stats[1], skl: g.stats[2] };
    if (typeof g.potential === 'number') g.potential = { str: g.potential, agi: g.potential, skl: g.potential };
  }
  for (const e of D.events) if (typeof e.cost === 'number') e.cost = [e.cost, 0];
  for (const p in src && src.pics || {}) if (typeof src.pics[p] === 'string') D.pics[p.replace(/\\/g, '/').replace(/^\.\//, '')] = src.pics[p];
  if (lost.length) D.lost = lost;
  return D;
}

// The draft as the files of its folder, as the exe would read them: only the lists that have something in them, and
// only the pictures a gladiator still names.
function makerSource(D) {
  const files = { 'mod.json': JSON.stringify(D.head, null, 2) + '\n' };
  for (const [k, f] of MAKER_LISTS) if (D[k].length) files[f] = JSON.stringify(D[k], null, 2) + '\n';
  const pics = {};
  for (const g of D.gladiators) for (const p of [g.portrait, g.portraitBare]) if (typeof p === 'string' && D.pics[p]) pics[p] = D.pics[p];
  return { dir: modSlug(D.head.id) || 'mod', files, pics };
}
// The draft read as the game reads a mod: what it adds, and what is wrong with it.
const makerRead = D => readMod(Object.assign({ from: 'added' }, makerSource(D)));

// ---- changing it ----
// What is at a path of the draft ('gladiators.0.stats.str'). A word given in several languages is shown in English.
function makerGet(D, path) {
  let v = D;
  for (const k of path.split('.')) { if (v === null || typeof v !== 'object') return undefined; v = v[k]; }
  return v && typeof v === 'object' && !Array.isArray(v) && typeof v.en === 'string' ? v.en : v;
}
// A value put at a path. Nothing (undefined) takes the key away, and an object left with nothing in it goes too, so the
// files say only what was said. A word given in several languages keeps the others when its English is changed.
function makerSet(D, path, v) {
  const ks = path.split('.'), trail = [D];
  let o = D;
  ks.slice(0, -1).forEach((k, i) => {
    if (o[k] === null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {};
    o = o[k]; trail.push(o);
  });
  const last = ks[ks.length - 1], was = o[last];
  if (was && typeof was === 'object' && !Array.isArray(was) && typeof was.en === 'string' && typeof v === 'string') was.en = v;
  else if (v === undefined) { if (Array.isArray(o)) o.splice(+last, 1); else delete o[last]; }
  else o[last] = v;
  for (let i = trail.length - 1; i > 0; i--) {
    const x = trail[i], up = trail[i - 1], k = ks[i - 1];
    if (!Array.isArray(x) && !Object.keys(x).length && !Array.isArray(up) && i > 1) delete up[k];
  }
}
// A name for a new thing of a list that nothing else of the list has: the word, and a number after it if need be.
function makerFreeId(list, word) {
  const has = new Set(list.map(x => x.id));
  for (let n = 1; ; n++) { const id = n === 1 ? word : word + '-' + n; if (!has.has(id)) return id; }
}
// A new gladiator, origin or event, filled in so that it is a working one to change; it is put at the end of its list,
// and its place there is given back.
function makerAdd(D, kind) {
  const L = D[kind];
  if (kind === 'gladiators') {
    const o = ORIGINS[L.length % ORIGINS.length], name = o.names[(L.length * 5) % o.names.length];
    L.push({ id: makerFreeId(L, modSlug(name) || 'gladiator'), name, style: Object.keys(CLASSES)[L.length % Object.keys(CLASSES).length], origin: o.name,
      stats: { str: 8, agi: 7, skl: 6 }, potential: { str: 3, agi: 3, skl: 3 }, traits: [], face: (L.length * 37 + 11) % 97, chance: 0.25, week: 1 });
  } else if (kind === 'origins') {
    L.push({ name: makerFreeId(L.map(o => ({ id: o.name })), $t('modmaker.makerAdd.name.newland')), skin: '#c89a74', hair: ['#3a2618'], names: [] });
  } else {
    L.push({ id: makerFreeId(L, 'event'), title: $t('modmaker.makerAdd.title.something_at_the_gate'), text: 'Someone is at the gate of {school}.', scene: 'ludus',
      options: [{ label: $t('modmaker.makerAdd.options.let_him_in'), effects: { morale: 2 }, result: $t('modmaker.makerAdd.options.he_brings_news_of_the_town') }, { label: $t('modmaker.makerAdd.options.send_him_away'), result: $t('modmaker.makerAdd.options.he_goes') }] });
  }
  return L.length - 1;
}
// An answer more for an event (up to four), or the one asked for taken away.
function makerOption(D, ev, drop) {
  const O = D.events[ev] && D.events[ev].options;
  if (!Array.isArray(O)) return;
  if (drop !== undefined) O.splice(drop, 1);
  else if (O.length < MOD_LIMIT.opts) O.push({ label: $t('modmaker.makerOption.label.another_answer'), result: '' });
}

// ---- the folder as one file ----
// The files of a mod (makerSource) as a .zip of its folder, the files stored as they are: the folder unpacked into the
// mods folder is the mod. (A zip of stored files needs nothing but a checksum, which is worked out here.)
const MAKER_CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
function makerCrc(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = MAKER_CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function makerZip(src, when) {
  const utf = s => new TextEncoder().encode(s);
  const bytes = url => { const s = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  const items = Object.keys(src.files).map(f => [f, utf(src.files[f])]).concat(Object.keys(src.pics).map(p => [p, bytes(src.pics[p])]));
  const t = when || new Date(), time = (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1), date = ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate();
  const parts = [], dir = [];
  let at = 0;
  const head = (n, sig) => { const b = new DataView(new ArrayBuffer(n)); b.setUint32(0, sig, true); return b; };
  for (const [p, data] of items) {
    const name = utf(src.dir + '/' + p), crc = makerCrc(data);
    const L = head(30, 0x04034b50);
    L.setUint16(4, 20, true); L.setUint16(6, 0x0800, true); L.setUint16(8, 0, true); L.setUint16(10, time, true); L.setUint16(12, date, true);
    L.setUint32(14, crc, true); L.setUint32(18, data.length, true); L.setUint32(22, data.length, true); L.setUint16(26, name.length, true); L.setUint16(28, 0, true);
    const C = head(46, 0x02014b50);
    C.setUint16(4, 20, true); C.setUint16(6, 20, true); C.setUint16(8, 0x0800, true); C.setUint16(10, 0, true); C.setUint16(12, time, true); C.setUint16(14, date, true);
    C.setUint32(16, crc, true); C.setUint32(20, data.length, true); C.setUint32(24, data.length, true); C.setUint16(28, name.length, true); C.setUint32(42, at, true);
    parts.push(new Uint8Array(L.buffer), name, data); dir.push(new Uint8Array(C.buffer), name);
    at += 30 + name.length + data.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0), E = head(22, 0x06054b50);
  E.setUint16(8, items.length, true); E.setUint16(10, items.length, true); E.setUint32(12, size, true); E.setUint32(16, at, true);
  const all = parts.concat(dir, [new Uint8Array(E.buffer)]), out = new Uint8Array(at + size + 22);
  let o = 0;
  for (const b of all) { out.set(b, o); o += b.length; }
  return out;
}
