'use strict';
// Mods: gladiators, origins, events and portraits that players make for themselves. A mod is plain data (JSON and PNG
// pictures, never a script), so it can be passed from hand to hand with no harm in it. It is a folder: mod.json says
// what the mod is and may hold everything else, and gladiators.json, events.json and origins.json may hold the rest,
// beside the pictures they name. modding/README.md is the guide for those who make them.
// Where mods come from: the exe reads the folders of its mods folders and writes them into the page before any script
// runs (window.modsSaid: desktop/Program.cs; tools/serve.js does the same with --mods), and a browser keeps the mods the
// player has added in the Mods window (MODS_KEY in its storage). Each one is read here as the page loads and laid into
// the tables of the rules (ORIGINS, EVENTS, and MOD_MEN for the market) before any campaign is opened. A mod turned on
// or off, added or taken away, takes effect the next time the page is loaded. Whatever is wrong with a mod is written
// down against it (problems) and that part of it left out: a broken mod never stops the game.

const MODS_KEY = 'ludus-magnus-mods', MODS_OFF_KEY = 'ludus-magnus-mods-off';
// The files of a mod that are read, besides its pictures; and how much of anything a mod may have.
const MOD_FILES = ['mod.json', 'gladiators.json', 'events.json', 'origins.json'];
const MOD_LIMIT = { pic: 256 * 1024, kept: 2 * 1024 * 1024, men: 60, events: 60, origins: 16, opts: 4, text: 1200, problems: 40 };
// Who speaks in an event, and the picture over it, as a mod may name them (eventPeople and eventScene in main.js).
const MOD_SCENES = ['ludus', 'market', 'smith', 'facilities', 'patrons', 'arena', 'rivals'];
const MOD_SPEAKS = ['house', 'patron:magistrate', 'patron:guild', 'patron:temple'];
// What an answer to an event of a mod can do. "man…" is done to the man the event is about.
const MOD_EFFECTS = ['denarii', 'fame', 'morale', 'fatigue', 'favour', 'feud', 'manMorale', 'manFatigue', 'manXp', 'manFame', 'manInjury', 'manTrain', 'manTrait', 'story', 'recruit'];
const MODS = [];          // every mod found, on or off: what it is, where it came from, what it holds and what is wrong with it
const MOD_MEN = [];       // the hand-made gladiators of the mods that are on: { key, d } (d: as the mod says him, checked)
const MOD_ART = {};       // their portraits by the same key: { pic, bare } (pictures, on a page)

// A word of a mod in the language the game is played in (langPick, of the translation, where it is loaded): a plain
// string, or one for each language ({ "en": …, "de": … }).
function modWord(v) {
  if (typeof langPick === 'function' && v && typeof v === 'object') v = langPick(v);
  else if (v && typeof v === 'object') v = v.en !== undefined ? v.en : Object.values(v)[0];
  return typeof v === 'string' ? v.slice(0, MOD_LIMIT.text) : '';
}
// Its text as the page shows it: nothing in it is taken for markup but **bold**.
const modEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const modSlug = s => String(typeof s === 'string' || typeof s === 'number' ? s : '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const modHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const modNum = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;

// ---- where they come from ----
// The mods the player has added in this browser (the Mods window), as they were read from their folders.
function modsKept() {
  try { const v = typeof localStorage !== 'undefined' && JSON.parse(localStorage.getItem(MODS_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function modsOff() {
  try { const v = typeof localStorage !== 'undefined' && JSON.parse(localStorage.getItem(MODS_OFF_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
// Every mod there is to read, each { dir, files: { 'mod.json': text, … }, pics: { 'art/x.png': data URL }, from }.
function modSources() {
  const said = typeof window !== 'undefined' && Array.isArray(window.modsSaid) ? window.modsSaid : [];
  return said.map(m => Object.assign({}, m, { from: 'folder' })).concat(modsKept().map(m => Object.assign({}, m, { from: 'added' })));
}

// ---- reading one ----
// A mod out of its files: what it says it is, and its gladiators, events and origins, each checked. Nothing is laid into
// the game here (modLay does that). Whatever cannot be used is said in problems and left out.
function readMod(src) {
  const M = { id: '', name: '', version: '', author: '', about: '', from: src.from || 'folder', dir: String(src.dir || ''), on: true, problems: [], men: [], events: [], origins: [], pics: {} };
  const say = s => { if (M.problems.length < MOD_LIMIT.problems) M.problems.push(s); };
  const files = src.files && typeof src.files === 'object' ? src.files : {};
  const json = f => {
    if (typeof files[f] !== 'string') return undefined;
    try { return JSON.parse(files[f].replace(/^\uFEFF/, '')); } catch (e) { say(`${f} is not valid JSON: ${e.message}`); return undefined; }
  };
  const head = json('mod.json');
  if (!head || typeof head !== 'object' || Array.isArray(head)) { say(head === undefined ? 'It has no mod.json.' : 'mod.json must hold an object: { "id": …, "name": … }.'); M.id = modSlug(M.dir) || 'mod'; M.name = M.dir || 'A mod'; M.bad = true; return M; }
  M.id = modSlug(head.id) || modSlug(M.dir) || 'mod';
  M.name = modWord(head.name).slice(0, 60) || M.id;
  M.version = String(typeof head.version === 'string' || typeof head.version === 'number' ? head.version : '').slice(0, 20);
  M.author = modWord(head.author).slice(0, 60);
  M.about = modWord(head.about).slice(0, 400);
  if (head.id === undefined) say('mod.json has no "id": the name of its folder is used.');
  // the pictures it brings, by their paths in the folder
  for (const p in src.pics || {}) {
    const url = src.pics[p];
    if (typeof url !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url)) say(`${p} is not a PNG picture.`);
    else if (url.length * 0.75 > MOD_LIMIT.pic) say(`${p} is too big (a portrait is 48 by 56 dots, a few kilobytes).`);
    else M.pics[p.replace(/\\/g, '/').replace(/^\.\//, '')] = url;
  }
  const list = (k, f, max) => {
    const a = head[k] !== undefined ? head[k] : json(f);
    if (a === undefined) return [];
    if (!Array.isArray(a)) { say(`"${k}" must be a list: [ … ].`); return []; }
    if (a.length > max) say(`Only the first ${max} of its ${k} are read.`);
    return a.slice(0, max);
  };
  list('origins', 'origins.json', MOD_LIMIT.origins).forEach((d, i) => { const o = modOrigin(d, s => say(`Origin ${i + 1}: ${s}`)); if (o) M.origins.push(o); });
  const names = new Set(ORIGINS.map(o => o.name).concat(M.origins.map(o => o.name)));
  list('gladiators', 'gladiators.json', MOD_LIMIT.men).forEach((d, i) => {
    const m = modGladiator(d, M, names, s => say(`Gladiator ${d && d.id ? '"' + modSlug(d.id) + '"' : i + 1}: ${s}`));
    if (!m) return;
    if (M.men.some(x => x.id === m.id)) say(`Two gladiators are called "${m.id}": the second is left out.`); else M.men.push(m);
  });
  list('events', 'events.json', MOD_LIMIT.events).forEach((d, i) => {
    const e = modEventDef(d, M, s => say(`Event ${d && d.id ? '"' + modSlug(d.id) + '"' : i + 1}: ${s}`));
    if (!e) return;
    if (M.events.some(x => x.id === e.id)) say(`Two events are called "${e.id}": the second is left out.`); else M.events.push(e);
  });
  if (!M.men.length && !M.events.length && !M.origins.length) say('It adds nothing: no gladiators, events or origins were found in it.');
  return M;
}

// A people the men of the market may come from; or, under the name of one the game has, more names and hair for it.
function modOrigin(d, say) {
  if (!d || typeof d !== 'object') { say('it must be an object.'); return null; }
  const name = typeof cleanName === 'function' ? cleanName(modWord(d.name), 24) : modWord(d.name).slice(0, 24);
  if (!name) { say('it has no "name".'); return null; }
  const names = (Array.isArray(d.names) ? d.names : []).map(n => typeof cleanName === 'function' ? cleanName(modWord(n), VISIT.MAN) : modWord(n)).filter(Boolean).slice(0, 40);
  const hair = (Array.isArray(d.hair) ? d.hair : []).filter(modHex).slice(0, 8);
  if (Array.isArray(d.hair) && hair.length < d.hair.length) say('a hair colour is not written as #rrggbb.');
  const was = ORIGINS.some(o => o.name === name);
  if (!was) {
    if (!modHex(d.skin)) { say('a new origin needs "skin" as #rrggbb.'); return null; }
    if (!hair.length) { say('a new origin needs at least one "hair" colour.'); return null; }
    if (!names.length) { say('a new origin needs "names" for its men.'); return null; }
  } else if (!names.length && !hair.length) { say(`it names ${name}, which the game has, and adds nothing to it.`); return null; }
  return { name, skin: was ? null : d.skin, hair, names };
}

// A hand-made gladiator as the mod says him, checked: what is left unsaid is made as the market makes any man.
function modGladiator(d, M, origins, say) {
  if (!d || typeof d !== 'object') { say('it must be an object.'); return null; }
  const id = modSlug(d.id);
  if (!id) { say('it has no "id".'); return null; }
  const name = typeof cleanName === 'function' ? cleanName(modWord(d.name), VISIT.MAN) : modWord(d.name).slice(0, 20);
  if (!name) { say('it has no "name" (letters, numbers, spaces, dots, dashes; 20 at most).'); return null; }
  const style = typeof d.style === 'string' ? Object.keys(CLASSES).find(k => k === d.style.toLowerCase() || CLASSES[k].name.toLowerCase() === d.style.toLowerCase()) : null;
  if (d.style !== undefined && !style) say(`"style" must be one of ${Object.keys(CLASSES).join(', ')}: one is picked for him.`);
  const m = { id, name, style: style || null, chance: 0.25, week: 1, tier: 0 };
  if (d.origin !== undefined) { const o = modWord(d.origin); if (origins.has(o)) m.origin = o; else say(`there is no origin called "${o}": one is picked for him.`); }
  if (d.stats !== undefined) {
    const s = Array.isArray(d.stats) ? { str: d.stats[0], agi: d.stats[1], skl: d.stats[2] } : d.stats || {};
    if (STATS.every(k => modNum(s[k], 1, STAT_CAP))) m.stats = { str: Math.round(s.str), agi: Math.round(s.agi), skl: Math.round(s.skl) };
    else say(`"stats" must be strength, agility and skill, each from 1 to ${STAT_CAP}: his are rolled.`);
  }
  if (d.potential !== undefined) {
    const p = typeof d.potential === 'number' ? { str: d.potential, agi: d.potential, skl: d.potential } : d.potential || {};
    if (STATS.every(k => modNum(p[k], 1, 5))) m.pot = { str: 0.7 + (p.str - 1) * 0.175, agi: 0.7 + (p.agi - 1) * 0.175, skl: 0.7 + (p.skl - 1) * 0.175 };
    else say('"potential" must be from 1 to 5 stars (one number, or one for each skill).');
  }
  if (d.traits !== undefined) {
    m.traits = [];
    for (const t of Array.isArray(d.traits) ? d.traits : []) {
      if (typeof t === 'string' && TRAITS[t] && !TRAITS[t].special) { if (!m.traits.includes(t)) m.traits.push(t); } else say(`there is no trait "${t}" a man can be born with.`);
    }
  }
  if (d.skin !== undefined) { if (modHex(d.skin)) m.skin = d.skin; else say('"skin" must be #rrggbb.'); }
  if (d.hair !== undefined) { if (modHex(d.hair)) m.hair = d.hair; else say('"hair" must be #rrggbb.'); }
  if (d.face !== undefined) { if (modNum(d.face, 0, 96)) m.face = Math.round(d.face); else say('"face" must be a number from 0 to 96.'); }
  if (d.weapon !== undefined) { if (modNum(d.weapon, 0, RARITY.length - 1)) m.weapon = Math.round(d.weapon); else say(`"weapon" must be its quality, from 0 to ${RARITY.length - 1}.`); }
  if (d.price !== undefined) { if (modNum(d.price, 5, 1e6)) m.price = Math.round(d.price / 5) * 5; else say('"price" must be a number of denarii.'); }
  if (d.chance !== undefined) { if (modNum(d.chance, 0, 1)) m.chance = d.chance; else say('"chance" must be from 0 to 1.'); }
  if (d.week !== undefined) { if (modNum(d.week, 1, 1e4)) m.week = Math.round(d.week); else say('"week" must be a week of the campaign, 1 or more.'); }
  if (d.tier !== undefined) { if (modNum(d.tier, 0, TIERS.length - 1)) m.tier = Math.round(d.tier); else say(`"tier" must be from 0 to ${TIERS.length - 1}.`); }
  if (d.start) m.start = true;
  if (d.story !== undefined) m.story = modWord(d.story).slice(0, 200);
  for (const k of ['portrait', 'portraitBare']) {
    if (d[k] === undefined) continue;
    const p = String(d[k]).replace(/\\/g, '/').replace(/^\.\//, '');
    if (M.pics[p]) m[k] = p; else say(`its ${k} "${p}" is not a PNG picture in the mod's folder (256 KB at most).`);
  }
  return m;
}

// An event of a mod as it says it, checked. Its words are kept as they are written (for the language of the game) and
// its effects as numbers; modEvent makes it into an event of the game.
function modEventDef(d, M, say) {
  if (!d || typeof d !== 'object') { say('it must be an object.'); return null; }
  const id = modSlug(d.id);
  if (!id) { say('it has no "id".'); return null; }
  if (!modWord(d.title) || !modWord(d.text)) { say('it needs a "title" and a "text".'); return null; }
  const e = { id, title: d.title, text: d.text, man: null, house: !!d.house, cost: null, when: {}, chance: 1, once: !!d.once, scene: 'ludus', speaks: '', opts: [] };
  if (d.man !== undefined) { if (['fit', 'home', 'best', 'any'].includes(d.man)) e.man = d.man; else say('"man" must be fit, home, best or any.'); }
  if (d.cost !== undefined) {
    const c = typeof d.cost === 'number' ? [d.cost, 0] : d.cost;
    if (Array.isArray(c) && modNum(c[0], 0, 1e6) && modNum(c[1] || 0, 0, 1e6)) e.cost = [Math.round(c[0]), Math.round(c[1] || 0)]; else say('"cost" must be denarii, or [denarii, more for each tier].');
  }
  if (d.scene !== undefined) { if (MOD_SCENES.includes(d.scene)) e.scene = d.scene; else say(`"scene" must be one of ${MOD_SCENES.join(', ')}.`); }
  if (d.speaks !== undefined) { if (MOD_SPEAKS.includes(d.speaks)) e.speaks = d.speaks; else say(`"speaks" must be one of ${MOD_SPEAKS.join(', ')}.`); }
  if (e.speaks === 'house') e.house = true;
  if (d.chance !== undefined) { if (modNum(d.chance, 0, 1)) e.chance = d.chance; else say('"chance" must be from 0 to 1.'); }
  const w = d.when && typeof d.when === 'object' ? d.when : {};
  for (const k of ['week', 'denarii', 'fame', 'tier', 'men', 'feud']) if (w[k] !== undefined) { if (modNum(w[k], 0, 1e7)) e.when[k] = w[k]; else say(`"when.${k}" must be a number.`); }
  if (w.favour !== undefined) e.when.favour = modFavour(w.favour, say, 'when.favour');
  if (e.when.feud !== undefined) e.house = true;
  const opts = Array.isArray(d.options) ? d.options.slice(0, MOD_LIMIT.opts) : [];
  if (Array.isArray(d.options) && d.options.length > MOD_LIMIT.opts) say(`only its first ${MOD_LIMIT.opts} options are read.`);
  opts.forEach((o, i) => { const x = modOption(o, e, M, s => say(`option ${i + 1}: ${s}`)); if (x) e.opts.push(x); });
  if (!e.opts.length) { say('it needs at least one option in "options".'); return null; }
  return e;
}
function modFavour(v, say, where) {
  const out = {};
  if (!v || typeof v !== 'object') { say(`"${where}" must be { "magistrate": …, "guild": …, "temple": … }.`); return out; }
  for (const k in v) { if (PATRONS[k] && modNum(v[k], -100, 100)) out[k] = v[k]; else say(`"${where}.${k}" is not one of magistrate, guild, temple with a number.`); }
  return out;
}
// One answer: what it costs, what it does, and what is said of it; or, a gamble, what it does if it goes well (odds)
// and if not (otherwise).
function modOption(o, e, M, say) {
  if (!o || typeof o !== 'object' || !modWord(o.label)) { say('it needs a "label".'); return null; }
  const x = { label: o.label, pay: null, fx: modEffects(o.effects, e, M, say), result: o.result || '', odds: null, otherwise: null, summary: o.summary !== false };
  if (o.pay !== undefined) { if (o.pay === 'cost' && e.cost) x.pay = 'cost'; else if (modNum(o.pay, 1, 1e6)) x.pay = Math.round(o.pay); else say('"pay" must be denarii, or "cost" where the event has a cost.'); }
  if (o.odds !== undefined) {
    if (!modNum(o.odds, 0, 1)) say('"odds" must be from 0 to 1.');
    else { x.odds = o.odds; const no = o.otherwise && typeof o.otherwise === 'object' ? o.otherwise : {}; x.otherwise = { fx: modEffects(no.effects, e, M, say), result: no.result || '' }; }
  }
  // (an answer that would cost what cannot be told, or send for a man there is not, is left out: it would not be what it says)
  if (o.pay !== undefined && !x.pay || o.effects && o.effects.recruit !== undefined && !x.fx.recruit) { say('it is left out.'); return null; }
  return x;
}
function modEffects(v, e, M, say) {
  const fx = {};
  if (v === undefined) return fx;
  if (!v || typeof v !== 'object') { say('"effects" must be an object.'); return fx; }
  for (const k in v) {
    const n = v[k];
    if (!MOD_EFFECTS.includes(k)) say(`there is no effect "${k}".`);
    else if (k === 'favour') fx.favour = modFavour(n, say, 'effects.favour');
    else if (k === 'manTrain') { const t = {}; for (const s in n || {}) if (STATS.includes(s) && modNum(n[s], -10, 10)) t[s] = n[s]; else say(`"manTrain.${s}" is not str, agi or skl with a number.`); fx.manTrain = t; }
    else if (k === 'manTrait') { if (typeof n === 'string' && TRAITS[n]) fx.manTrait = n; else say(`there is no trait "${n}".`); }
    else if (k === 'story') fx.story = n;
    else if (k === 'recruit') { const id = modSlug(n); if (M.men.some(m => m.id === id)) fx.recruit = id; else say('"recruit" must be the id of a gladiator of this mod.'); }
    else if (k === 'denarii' && (n === 'cost' || n === '-cost')) { if (e.cost) fx.denarii = n; else say('"denarii": "cost" needs the event to have a cost.'); }
    else if (modNum(n, -1e6, 1e6)) fx[k] = n;
    else say(`"${k}" must be a number.`);
    if (k.startsWith('man') && !e.man) say(`"${k}" needs the event to be about a man ("man": "fit").`);
    if (k === 'feud' && !e.house) say('"feud" needs the event to name a house ("house": true).');
  }
  return fx;
}

// ---- laid into the game ----
// The mods that are on, laid into the tables of the rules: their origins into ORIGINS, their gladiators into MOD_MEN
// for the market (modMarket) and the start of a campaign (modStart), their events into EVENTS, their portraits into
// MOD_ART. Two mods with one id: the second is left out.
function modLay(M) {
  if (MODS.some(x => x.id === M.id && x.on)) { M.on = false; M.clash = true; M.problems.unshift(`Another mod already has the id "${M.id}": this one is left off.`); return; }
  for (const o of M.origins) {
    const was = ORIGINS.find(x => x.name === o.name);
    if (was) { o.names.forEach(n => { if (!was.names.includes(n)) was.names.push(n); }); o.hair.forEach(h => { if (!was.hair.includes(h)) was.hair.push(h); }); }
    else ORIGINS.push({ name: o.name, skin: o.skin, hair: o.hair.slice(), names: o.names.slice(), mod: M.id });
  }
  for (const m of M.men) {
    const key = M.id + '/' + m.id;
    MOD_MEN.push({ key, d: m, mod: M });
    if (m.portrait) MOD_ART[key] = { pic: modPic(M.pics[m.portrait]), bare: m.portraitBare ? modPic(M.pics[m.portraitBare]) : null };
  }
  const lot = {};
  for (const e of M.events) lot[modEventId(M, e)] = modEvent(e, M);
  try { addEvents(lot); } catch (err) { M.problems.push(String(err.message)); }
}
const modEventId = (M, e) => ('mod_' + M.id + '_' + e.id).replace(/-/g, '_');
// A picture of a mod, on a page (nothing without one). When it has come, whatever portraits are on the page are painted again.
function modPic(url) {
  if (!url || typeof Image === 'undefined') return null;
  const p = new Image();
  p.onload = () => { try { if (typeof paintPortraits === 'function' && typeof G !== 'undefined' && G) paintPortraits(); } catch (e) { /* the page is not ready yet: it paints them itself */ } };
  p.src = url;
  return p;
}
// The portrait a mod gave a man, once it can be painted (drawBust, in art.js): bare is his head as it is with his
// helmet struck off, where the mod has one.
function modBust(g, how) {
  const A = MOD_ART[g.art];
  if (!A) return null;
  const p = how && how.bare && A.bare ? A.bare : A.pic;
  return p && p.complete && p.naturalWidth ? p : null;
}

// ---- the gladiators ----
// A hand-made man, made as the market makes any man and then as his mod says him.
function modMan(m) {
  const d = m.d, g = makeGladiator(18 + tier() * 8 + rint(-3, 6), d.style ? { cls: d.style } : null);
  const o = d.origin && ORIGINS.find(x => x.name === d.origin);
  g.name = d.name; g.mod = m.key;
  if (o) { g.origin = o.name; g.look = { skin: o.skin, hair: pick(o.hair) }; }
  if (d.stats) g.stats = Object.assign({}, d.stats);
  if (d.pot) g.pot = Object.assign({}, d.pot);
  if (d.traits) g.traits = d.traits.slice();
  if (d.skin) g.look.skin = d.skin;
  if (d.hair) g.look.hair = d.hair;
  if (d.face !== undefined) g.face = d.face;
  if (d.portrait) g.art = m.key;
  g.gear = emptyGear(); g.bg = 'plain';
  if (d.weapon !== undefined) g.gear.weapon = makeItem('weapon', d.weapon, g.cls);
  if (d.story) addStory(g, modWord(d.story));
  g.hp = maxHp(g);
  return g;
}
const modManFree = m => !G.modSeen[m.key] && !G.roster.concat(G.market).some(g => g.mod === m.key);
// Once a market is made, one of the mods' men may stand on the block in the place of one of the dealer's: each has his
// own chance, from his week and the arena he waits for, until he has joined a school (G.modSeen).
function modMarket() {
  if (!MOD_MEN.length || !G.market.length) return null;
  const can = MOD_MEN.filter(m => modManFree(m) && G.day >= m.d.week && tier() >= m.d.tier && chance(m.d.chance));
  if (!can.length) return null;
  const m = pick(can), g = modMan(m);
  g.price = m.d.price || marketPrice(g);
  G.market[G.market.length - 1] = g;
  return g;
}
// The men of the mods who begin a campaign at the school, as many as there are cells for.
function modStart() {
  for (const m of MOD_MEN) if (m.d.start && G.roster.length < capacity() && modManFree(m)) G.roster.push(modMan(m));
}

// ---- the events ----
// An event of a mod as an event of the game (EVENTS): it can happen when what it asks for is so, picks the man and the
// house it is about, and does what its answers say.
function modEvent(e, M) {
  const seen = () => G.modSeen['event:' + M.id + '/' + e.id];
  const who = () => e.man === 'home' ? (typeof home === 'function' ? home() : G.roster) : e.man === 'any' ? G.roster : fit();
  const houses = () => (G.houses || []).filter(H => e.when.feud === undefined || H.grudge >= e.when.feud);
  const words = (c, v) => {
    const g = c.g !== undefined ? byId(c.g) : null, H = c.h && houseDef(c.h);
    const put = { man: g ? `<b>${modEsc(g.name)}</b>` : 'someone', cost: c.cost, house: H ? H.name : '', lanista: H ? H.lanista : '', school: modEsc(houseName()) };
    return modEsc(modWord(v)).replace(/\{(man|cost|house|lanista|school)\}/g, (all, k) => put[k]);
  };
  const price = (o, c) => o.pay === 'cost' ? c.cost : o.pay || 0;
  const roomFor = o => !o.fx.recruit || G.roster.length < capacity() && MOD_MEN.some(m => m.key === M.id + '/' + o.fx.recruit && modManFree(m));
  return {
    title: modEsc(modWord(e.title)), scene: e.scene, speaks: e.speaks, mod: M.id,
    can: () => {
      const w = e.when;
      if (e.once && seen()) return false;
      if (w.week !== undefined && G.day < w.week || w.denarii !== undefined && G.denarii < w.denarii || w.fame !== undefined && G.fame < w.fame || w.tier !== undefined && tier() < w.tier) return false;
      if (w.men !== undefined && fit().length < w.men) return false;
      for (const k in w.favour || {}) if (G.patrons[k] < w.favour[k]) return false;
      if (e.man && !who().length || e.house && !houses().length) return false;
      return e.chance >= 1 || chance(e.chance);
    },
    make: () => {
      const c = {};
      if (e.man) { const list = who(); c.g = (e.man === 'best' ? evBest(list, evPower) : pick(list)).id; }
      if (e.house) { const list = houses(); c.h = (e.when.feud !== undefined ? evBest(list, H => H.grudge) : pick(list)).id; }
      if (e.cost) c.cost = e.cost[0] + e.cost[1] * tier();
      if (e.once) G.modSeen['event:' + M.id + '/' + e.id] = G.day;
      return c;
    },
    text: c => words(c, e.text),
    opts: e.opts.map(o => ({
      label: c => { const sum = o.summary ? modSum(o, c, price(o, c)) : ''; return words(c, o.label) + (sum ? ` (${sum})` : ''); },
      ok: c => G.denarii >= price(o, c) && roomFor(o),
      run: c => {
        G.denarii -= price(o, c);
        const well = o.odds === null || chance(o.odds), x = well ? o : o.otherwise;
        modDo(x.fx, c, M);
        return words(c, x.result) || (well ? 'It is done.' : 'It goes badly.');
      },
    })),
  };
}
// What an answer does, said in the words the game's own answers use: "40 denarii; morale +5, Temple favour +4".
function modSum(o, c, paid) {
  const first = paid ? `${paid} denarii` : '';
  if (o.odds !== null) return (first ? first + '; ' : '') + 'it may go well or badly';
  const fx = o.fx, out = [], sg = n => (n > 0 ? '+' : '') + n, val = v => v === 'cost' ? c.cost : v === '-cost' ? -c.cost : v;
  if (fx.denarii) out.push(`${sg(val(fx.denarii))} denarii`);
  if (fx.fame) out.push(`fame ${sg(fx.fame)}`);
  if (fx.morale) out.push(`morale ${sg(fx.morale)}`);
  if (fx.manMorale) out.push(`his morale ${sg(fx.manMorale)}`);
  for (const k in fx.favour || {}) out.push(`${k[0].toUpperCase() + k.slice(1)} favour ${sg(fx.favour[k])}`);
  if (fx.feud) out.push(`feud ${sg(fx.feud)}`);
  if (fx.manXp > 0) out.push('experience');
  if (fx.manTrain) out.push(`${Object.keys(fx.manTrain).map(k => STAT_NAMES[k].toLowerCase()).join(' and ')} practice`);
  if (fx.recruit) out.push('he joins the school');
  return first && out.length ? first + '; ' + out.join(', ') : first || out.join(', ');
}
// Does what an answer says, to the school, the man the event is about and the house it names.
function modDo(fx, c, M) {
  const g = c.g !== undefined ? byId(c.g) : null, H = c.h ? houseOf(c.h) : null, n = v => v === 'cost' ? c.cost : v === '-cost' ? -c.cost : v;
  if (fx.denarii) G.denarii += n(fx.denarii);
  if (fx.fame) G.fame = Math.max(0, G.fame + fx.fame);
  if (fx.morale) evAllMor(fx.morale);
  if (fx.fatigue) fit().forEach(x => evTire(x, fx.fatigue));
  for (const k in fx.favour || {}) favor(k, fx.favour[k]);
  if (fx.feud && H) feud(H, fx.feud);
  if (g) {
    if (fx.manMorale) evMor(g, fx.manMorale);
    if (fx.manFatigue) evTire(g, fx.manFatigue);
    if (fx.manXp) g.xp = Math.max(0, (g.xp || 0) + fx.manXp);
    if (fx.manFame) g.fame = Math.max(0, (g.fame || 0) + fx.manFame);
    if (fx.manInjury) g.injury = Math.max(g.injury, Math.round(fx.manInjury));
    for (const k in fx.manTrain || {}) addProg(g, k, fx.manTrain[k]);
    if (fx.manTrait && !g.traits.includes(fx.manTrait)) { g.traits.push(fx.manTrait); g.hp = Math.min(g.hp, maxHp(g)); }
    if (fx.story) addStory(g, modWord(fx.story));
  }
  if (fx.recruit) {
    const m = MOD_MEN.find(x => x.key === M.id + '/' + fx.recruit);
    if (m && modManFree(m) && G.roster.length < capacity()) { const x = modMan(m); G.roster.push(welcome(x)); log(`${x.name} joins the ludus.`); }
  }
}

// ---- as the page loads ----
// Every mod there is is read, and those that are on are laid into the game.
(function modsLoad() {
  const off = modsOff();
  for (const src of modSources()) {
    let M;
    try { M = readMod(src); } catch (e) { M = { id: modSlug(src.dir) || 'mod', name: String(src.dir || 'A mod'), from: src.from, on: false, problems: ['It could not be read: ' + e.message], men: [], events: [], origins: [], pics: {} }; }
    M.on = !M.bad && !off.includes(M.id + ':' + M.from);
    if (M.on) try { modLay(M); } catch (e) { M.on = false; M.problems.push('It could not be laid into the game: ' + e.message); }
    MODS.push(M);
  }
})();
