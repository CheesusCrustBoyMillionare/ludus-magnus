'use strict';
// Game state and the management simulation: roster, days, economy, bouts, events.

const SAVE_KEY = 'ludus-magnus-save-v1';
let G = null;

const rand = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- saving ----------
// The game autosaves to the current slot after every action. Each slot also keeps one
// backup, taken on the morning of the most recent games week.

const SLOT_COUNT = 5;
const CURRENT_KEY = 'ludus-magnus-current';
const slotKey = n => 'ludus-magnus-slot-' + n;
// Where campaigns are kept: the browser's storage, or Steam's while the game is played from Steam (steamStore, in steam.js).
const saveStore = () => (typeof steamStore !== 'undefined' && steamStore) || localStorage;
let slot = 1;

// The house falls when the cells are empty and no man on the block can be paid for (it passes to an heir: see beginRuin). A block with nobody on it is
// not that: the dealer brings more on the next games week, and a full purse will buy them.
const houseEmpty = () => !G.roster.length && G.market.length > 0 && G.denarii < Math.min(...G.market.map(m => m.price));
// When the campaign last could not be written (the storage full or refused), or 0 while every write goes through. The
// interface says so for as long as it lasts (unsavedPaint, in main.js), and the campaign's savedAt stays the time of the
// last write that went through.
let saveFailed = 0;
// Writes the campaign into its slot, and says whether it was written.
function save() {
  if (!slot) return false;      // (a house that stands in no slot: unbegunHouse)
  const was = G.savedAt, failed = saveFailed;
  try {
    G.savedAt = Date.now();
    saveStore().setItem(slotKey(slot), JSON.stringify(G));
    saveFailed = 0;
  } catch (e) { G.savedAt = was; saveFailed = saveFailed || Date.now(); }
  if (!saveFailed) try { saveStore().setItem(CURRENT_KEY, String(slot)); } catch (e) { /* the campaign is kept: only which was last played is not */ }
  if (!failed !== !saveFailed && typeof unsavedPaint === 'function') unsavedPaint();
  return !saveFailed;
}

function readSlot(n, backup) {
  try {
    const s = saveStore().getItem(slotKey(n) + (backup ? '-backup' : ''));
    const d = s ? JSON.parse(s) : null;
    return d && Array.isArray(d.roster) && typeof d.day === 'number' ? d : null;
  } catch (e) { return null; }
}

// What a fame on the scale the arenas once had (FAME_WAS, in data.js) is on the scale they have now: as far through its
// arena as it was, and as far past the summons.
function fameNow(f) {
  const was = FAME_WAS, now = TIERS.map(x => x.fame).concat(FINAL_FAME), last = was.length - 1;
  f = Math.max(0, +f || 0);
  if (f >= was[last]) return now[last] + (f - was[last]);
  let i = 0; while (f >= was[i + 1]) i++;
  return Math.round(now[i] + (f - was[i]) / (was[i + 1] - was[i]) * (now[i + 1] - now[i]));
}

function slotInfo(n, backup) {
  const d = readSlot(n, backup);
  if (!d) return null;
  if (!d.fame2) d.fame = fameNow(d.fame);      // a save not opened since the scale was changed, shown as it will be
  let t = 0;
  TIERS.forEach((x, i) => { if (d.fame >= x.fame) t = i; });
  const sum = g => g && g.stats ? Object.values(g.stats).reduce((a, b) => a + (+b || 0), 0) : 0;
  const men = d.roster.slice().sort((a, b) => sum(b) - sum(a));      // the strongest first, whose faces the saves window shows
  return { day: d.day, fame: d.fame, denarii: d.denarii, roster: d.roster.length, savedAt: d.savedAt || 0, won: !!d.won, over: !!d.over, tier: TIERS[t].name, gen: d.dynasty ? d.dynasty.gen : 1,
    label: typeof d.label === 'string' ? d.label : '', wins: d.tally ? d.tally.wins : 0, losses: d.tally ? d.tally.losses : 0, men: men.slice(0, 5), powers: men.slice(0, 5).map(sum),
    size: JSON.stringify(d).length };
}

// Which campaign could not be opened, if one could not: the main menu says so.
let loadFailed = 0;
// A campaign is opened: upgraded to the game as it is now, and kept again. One whose upgrade fails (a script of the
// game that has not arrived, or a save the upgrade cannot read) is not gone on with: the game and the slot in use go
// back to what they were, so that nothing is saved over it, and it stays in its slot exactly as it was kept.
function loadSlot(n, backup) {
  const d = readSlot(n, backup);
  if (!d) return false;
  const was = G, wasSlot = slot;
  try { G = d; slot = n; migrate(); }
  catch (e) { G = was; slot = wasSlot; loadFailed = n; if (typeof console !== 'undefined') console.error(e); return false; }
  if (loadFailed === n) loadFailed = 0;
  if (typeof steamDeeds === 'function') steamDeeds(Object.keys(G.deeds || {}));      // (deeds done before the game was on Steam, or on another computer)
  save();
  return true;
}

// Called once at start-up. Returns false when there is nothing to load.
function load() {
  try {
    const legacy = saveStore().getItem(SAVE_KEY);            // the single save from before slots existed
    if (legacy && !saveStore().getItem(slotKey(1))) saveStore().setItem(slotKey(1), legacy);
    if (legacy) saveStore().removeItem(SAVE_KEY);
    let n = +saveStore().getItem(CURRENT_KEY) || 0;
    if (!readSlot(n)) { n = 0; for (let i = 1; i <= SLOT_COUNT && !n; i++) if (readSlot(i)) n = i; }
    return n ? loadSlot(n) : false;
  } catch (e) { return false; }
}
// With no campaign to show, a house is founded only so that there is something behind the main menu: it is kept
// nowhere until it is begun. It stands in a slot that holds nothing, not even a backup, so that beginning it can never
// write over a campaign that is kept, whether or not that one could be opened; with no such slot it stands in none
// (slot 0, which save does not write). Which campaign was last played is left as it was, to be tried again next time.
function unbegunHouse() {
  let cur = null, free = 0;
  try {
    cur = saveStore().getItem(CURRENT_KEY);
    for (let n = SLOT_COUNT; n >= 1; n--) if (saveStore().getItem(slotKey(n)) === null && saveStore().getItem(slotKey(n) + '-backup') === null) free = n;
  } catch (e) { free = 1; }      // (nothing can be kept at all: nothing can be written over either)
  slot = free;
  newGame();
  if (free) deleteSlot(free);
  try { if (cur === null) saveStore().removeItem(CURRENT_KEY); else saveStore().setItem(CURRENT_KEY, cur); } catch (e) { /* unavailable */ }
}

// A name of your own for a save, so five campaigns can be told apart.
function nameSlot(n, label) {
  label = String(label || '').replace(/[<>&"]/g, '').trim().slice(0, 28);
  if (n === slot && G) { G.label = label; save(); return true; }
  const d = readSlot(n);
  if (!d) return false;
  d.label = label;
  try { saveStore().setItem(slotKey(n), JSON.stringify(d)); return true; } catch (e) { return false; }
}
// The game being played is copied into another slot, and that slot's backup, of the campaign it held before, goes with
// what it held. A copy that cannot be written leaves the slot and its backup as they were.
function copyToSlot(n) {
  try { saveStore().setItem(slotKey(n), JSON.stringify(G)); } catch (e) { return false; }
  try { saveStore().removeItem(slotKey(n) + '-backup'); } catch (e) { /* unavailable */ }
  return true;
}
function backupSlot() { if (!slot) return; try { saveStore().setItem(slotKey(slot) + '-backup', JSON.stringify(G)); } catch (e) { /* full */ } }
function deleteSlot(n) { try { saveStore().removeItem(slotKey(n)); saveStore().removeItem(slotKey(n) + '-backup'); } catch (e) { /* unavailable */ } }
// A campaign that is not being played is put back to its backup. Says whether it was: not without a backup, nor when
// there is no room to keep it.
function restoreSlot(n) {
  const d = readSlot(n, true);
  if (!d) return false;
  try { saveStore().setItem(slotKey(n), JSON.stringify(d)); return true; } catch (e) { return false; }
}
// Whether a slot's backup holds a game other than the one in the slot, whenever each was written: going back to it is
// offered only then, in the same week as much as in another.
function backupDiffers(n) {
  const d = readSlot(n), b = readSlot(n, true);
  if (!d || !b) return false;
  delete d.savedAt; delete b.savedAt;
  return JSON.stringify(d) !== JSON.stringify(b);
}

// Puts a save file's contents into a slot. Returns an error message, or null if it worked.
function importSave(text, n) {
  let d;
  try { d = JSON.parse(text); } catch (e) { return $t('sim.importSave.that_file_is_not_a_ludus_magnus'); }
  if (!d || typeof d !== 'object' || !Array.isArray(d.roster) || typeof d.day !== 'number' || typeof d.denarii !== 'number' || !Array.isArray(d.log)) {
    return $t('sim.importSave.that_file_is_not_a_ludus_magnus_2');
  }
  try { saveStore().setItem(slotKey(n), JSON.stringify(d)); saveStore().removeItem(slotKey(n) + '-backup'); }
  catch (e) { return $t('sim.importSave.there_is_no_room_left_to_store'); }
  return null;
}

// What an entry in the chronicle is about, judged from its words: the sand, the road, the house or the men.
const LOG_TOPICS = {
  sand: /victory|defeat|\bbout|games|arena|crowd|champion|tournament|\btitle|wager|laurel|spared|called (you|them) out|auction/i,
  road: /contract|province|\bwild|quest|bounty|journey|fountain|\broad\b|\bcamp\b|march|region|eagle|done:|driven off|gold coin/i,
  house: /taken on as|dismissed|raised:|bought|\bsold\b|forge|smith|reforge|commission|improved|market|dealer|gift|favour|magistrate|guild|temple|priests|denarii short|\bdebt|word is sent|regimen|asked of/i,
  men: /rank of|perk|learned|\bdied|\bdies|did not come back|friends|bad blood|\bvow|sworn|freed|waiting for you|finished what he set out|rises to|sparring/i,
};
const logTopic = (e, topic) => !LOG_TOPICS[topic] || LOG_TOPICS[topic].test(String(e.t).replace(/<[^>]+>/g, ''));
// The chronicle as plain words, newest day first, for copying out of the game.
function logText(entries) {
  const out = []; let day = null;
  for (const e of entries.slice().reverse()) { if (e.d !== day) { day = e.d; out.push($t('sim.logText.v_week_d', { v: out.length ? '\n' : '', d: e.d })); } out.push('  ' + (e.k === 'gold' ? '* ' : e.k === 'bad' ? '- ' : '  ') + String(e.t).replace(/<[^>]+>/g, '').replace(/&mdash;/g, '-').replace(/&middot;/g, '.').replace(/&[a-z]+;/g, ' ')); }
  return out.join('\n');
}
function log(text, kind) {
  G.log.push({ d: G.day, t: text, k: kind || '' });
  if (G.log.length > 400) G.log.shift();
}

// ---------- the annals: deeds, records, and the years ----------
// A deed is done once and stays done. Each is worth a point of legacy to the heir, if it comes to that.
// at() gives [how far, how far it must go] for the deeds that are counted towards.
const mapOf = () => (G.dynasty && G.dynasty.map) || {};
const DEEDS = [
  { id: 'win1', name: $t('sim.DEEDS.name.first_blood'), what: $t('sim.DEEDS.what.win_a_bout'), at: () => [G.tally.wins, 1] },
  { id: 'win10', name: $t('sim.DEEDS.name.a_name_in_the_pits'), what: 'Win 10 bouts.', at: () => [G.tally.wins, 10] },
  { id: 'win50', name: $t('sim.DEEDS.name.a_house_to_be_feared'), what: 'Win 50 bouts.', at: () => [G.tally.wins, 50] },
  { id: 'win100', name: $t('sim.DEEDS.name.a_hundred_victories'), what: 'Win 100 bouts.', at: () => [G.tally.wins, 100] },
  { id: 'run5', name: $t('sim.DEEDS.name.five_on_the_run'), what: $t('sim.DEEDS.what.win_5_bouts_in_a_row'), at: () => [G.bestStreak || 0, 5] },
  { id: 'run10', name: $t('sim.DEEDS.name.unbeaten'), what: $t('sim.DEEDS.what.win_10_bouts_in_a_row'), at: () => [G.bestStreak || 0, 10] },
  { id: 'sweep', name: $t('sim.DEEDS.name.the_day_is_yours'), what: $t('sim.DEEDS.what.fight_and_win_every_bout_on_a'), at: () => [G.sweeps || 0, 1] },
  { id: 'tier1', name: $t('sim.DEEDS.name.out_of_the_pits'), what: $t('sim.DEEDS.what.reach_the_name', { name: TIERS[1].name }), done: () => tier() >= 1 },
  { id: 'tier2', name: $t('sim.DEEDS.name.the_city_knows_you'), what: $t('sim.DEEDS.what.reach_the_name', { name: TIERS[2].name }), done: () => tier() >= 2 },
  { id: 'tier3', name: $t('sim.DEEDS.name.the_great_arena'), what: `Reach ${TIERS[3].name}.`, done: () => tier() >= 3 },
  { id: 'emperor', name: $t('sim.DEEDS.name.before_the_emperor'), what: $t('sim.DEEDS.what.win_the_emperors_games'), done: () => !!G.won },
  { id: 'title', name: $t('sim.DEEDS.name.champion_of_the_arena'), what: $t('sim.DEEDS.what.a_man_of_yours_takes_the'), done: () => !!G.title && G.title.house === null },
  { id: 'title3', name: $t('sim.DEEDS.name.none_can_take_it'), what: $t('sim.DEEDS.what.defend_the_championship_three'), at: () => [G.title && G.title.house === null ? G.title.defences : 0, 3] },
  { id: 'laurel', name: $t('sim.DEEDS.name.the_laurel'), what: $t('sim.DEEDS.what.a_man_of_yours_wins_the_laurel'), done: () => (G.laurels || []).some(x => !x.hid) },
  { id: 'crown1', name: $t('sim.DEEDS.name.victor_of_a_festival'), what: $t('sim.DEEDS.what.win_a_festival_crown'), at: () => [trophies(), 1] },
  { id: 'crown3', name: $t('sim.DEEDS.name.three_crowns'), what: $t('sim.DEEDS.what.win_three_festival_crowns'), at: () => [trophies(), 3] },
  { id: 'first', name: $t('sim.DEEDS.name.first_among_the_schools'), what: $t('sim.DEEDS.what.stand_above_every_rival_house_in'), done: () => G.fame > 0 && G.houses.every(H => H.prestige < G.fame) },
  { id: 'primus', name: $t('sim.DEEDS.name.a_man_at_the_top'), what: $t('sim.DEEDS.what.a_fighter_of_yours_reaches_the', { name: RANKS[4].name }), done: () => G.roster.some(g => g.rank >= 4) },
  { id: 'killer', name: $t('sim.DEEDS.name.a_killer_in_the_house'), what: $t('sim.DEEDS.what.a_fighter_of_yours_has_five'), at: () => [Math.max(0, ...G.roster.map(g => g.kills || 0)), 5] },
  { id: 'freed', name: $t('sim.DEEDS.name.the_wooden_sword'), what: $t('sim.DEEDS.what.give_a_fighter_his_freedom'), done: () => (G.alumni || []).some(x => x.why === 'freed') },
  { id: 'cells', name: $t('sim.DEEDS.name.a_full_barracks'), what: $t('sim.DEEDS.what.keep_nine_fighters_at_once'), at: () => [G.roster.length, 9] },
  { id: 'staff', name: $t('sim.DEEDS.name.a_full_household'), what: $t('sim.DEEDS.what.fill_every_post'), at: () => [Object.keys(G.staff).length, Object.keys(STAFF_ROLES).length] },
  { id: 'built', name: $t('sim.DEEDS.name.nothing_left_to_build'), what: $t('sim.DEEDS.what.improve_every_building_as_far_as'), at: () => [Object.keys(FACILITIES).filter(k => (G.fac[k] || 0) >= facMax(k)).length, Object.keys(FACILITIES).length] },
  { id: 'forge', name: $t('sim.DEEDS.name.an_imperial_forge'), what: $t('sim.DEEDS.what.improve_the_forge_as_far_as_it'), at: () => [G.smith.level, 4] },
  { id: 'harness', name: $t('sim.DEEDS.name.a_matched_harness'), what: $t('sim.DEEDS.what.arm_a_man_in_five_pieces_of_one'), done: () => G.roster.some(g => g.gear && gearStats(g).full === 2) },
  { id: 'rich', name: $t('sim.DEEDS.name.a_heavy_purse'), what: 'Hold 2,000 denarii.', at: () => [Math.max(0, G.denarii), 2000] },
  { id: 'patron', name: $t('sim.DEEDS.name.a_friend_in_high_places'), what: $t('sim.DEEDS.what.reach_80_favour_with_a_patron'), at: () => [Math.round(Math.max(...Object.values(G.patrons))), 80] },
  { id: 'work', name: $t('sim.DEEDS.name.first_choice'), what: $t('sim.DEEDS.what.earn_the_best_name_for_work_on'), at: () => [Math.round(workRep()), 85] },
  { id: 'sites', name: $t('sim.DEEDS.name.a_walker_of_the_province'), what: $t('sim.DEEDS.what.deal_with_ten_places_out_in_the'), at: () => [mapOf().cleared || 0, 10] },
  { id: 'bounty', name: $t('sim.DEEDS.name.the_magistrates_hunter'), what: $t('sim.DEEDS.what.take_three_bounties'), at: () => [mapOf().bounties || 0, 3] },
  { id: 'safe', name: $t('sim.DEEDS.name.safe_roads'), what: $t('sim.DEEDS.what.make_a_region_of_the_province'), at: () => [safeRegions().length, 1] },
  { id: 'eagle', name: $t('sim.DEEDS.name.the_eagle_of_the_seventeenth'), what: $t('sim.DEEDS.what.find_the_lost_eagle'), done: () => (mapOf().story || 0) >= 5 },
];
const deedDone = D => { try { if (D.done) return !!D.done(); const [a, b] = D.at(); return a >= b; } catch (e) { return false; } };
const deedCount = () => Object.keys(G.deeds || {}).length;
// Marks whatever has just been achieved. The lines of a report can be handed in to carry the news.
function checkDeeds(lines) {
  const got = [];
  G.deeds = G.deeds || {};
  for (const D of DEEDS) {
    if (G.deeds[D.id] || !deedDone(D)) continue;
    G.deeds[D.id] = G.day; got.push(D);
    log($t('sim.checkDeeds.a_deed_for_the_annals_name', { name: D.name }), 'gold');
    if (lines) lines.push(`<span class="gold">${$t('sim.checkDeeds.a_deed_for_the_annals_name_2', { name: D.name })}</span>`);
  }
  if (got.length && typeof steamDeeds === 'function') steamDeeds(got.map(D => D.id));
  return got;
}
// The best the house has done at one thing or another. `more`: a bigger figure beats the old one.
function setRecord(k, v, who, vs, more) {
  const R = G.records = G.records || {};
  if (!(v > 0) || (R[k] && (more ? v <= R[k].v : v >= R[k].v))) return false;
  R[k] = { v, who, vs: vs || '', day: G.day };
  return true;
}

// ---------- gladiators ----------

// A name nobody in your ludus or the market already answers to, where the origin has one to spare.
function freshName(origin) {
  const used = new Set((G.roster || []).concat(G.market || []).map(g => g.name));
  const free = origin.names.filter(n => !used.has(n));
  return pick(free.length ? free : origin.names);
}

// A fighter takes both his colours when he is made. One draw covers every pairing, so choosing
// his skin as well as his hair leaves the next throw of the dice where it was.
function originLook(o, roll = Math.random()) {
  const skins = [o.skin].concat(o.moreSkin || []), hair = o.hair.concat(o.moreHair || []);
  const i = Math.floor(roll * (skins.length * hair.length));
  return { skin: skins[Math.floor(i / hair.length)], hair: hair[i % hair.length] };
}

// The most any one skill of a man made with this budget can be. Up to three times MADE_CAP it is MADE_CAP, as it always
// was, so that the men of the arenas are spread across their skills as they were; a greater man (the Emperor's own) has
// room above it, a little more than an even share, and never more than a skill can be.
const madeCap = budget => budget <= MADE_CAP * 3 ? MADE_CAP : Math.min(STAT_CAP, MADE_CAP + Math.ceil((budget - MADE_CAP * 3) / 3) + 2);
function makeGladiator(budget, o) {
  o = o || {};
  const cls = o.cls || pick(Object.keys(CLASSES));
  const origin = pick(ORIGINS);
  const stats = { str: 2, agi: 2, skl: 2 };
  const bias = CLASSES[cls].bias;
  const bag = [];
  STATS.forEach(s => { for (let i = 0; i < bias[s]; i++) bag.push(s); });
  const top = madeCap(budget);
  let pts = Math.max(0, Math.min(STAT_CAP * 3, Math.round(budget)) - 6), guard = 0;       // the budget is the sum of his three skills
  while (pts > 0 && guard++ < 2000) {
    const s = pick(bag);
    if (stats[s] < top) { stats[s]++; pts--; }
  }
  const traits = [];
  const keys = Object.keys(TRAITS).filter(k => !TRAITS[k].special);
  const n = (chance(0.55) ? 1 : 0) + (chance(0.25) ? 1 : 0);
  while (traits.length < n) { const t = pick(keys); if (!traits.includes(t)) traits.push(t); }
  const g = {
    id: ++G.nextId, name: freshName(origin), origin: origin.name, cls, stats,
    prog: { str: 0, agi: 0, skl: 0 },
    pot: { str: rand(0.7, 1.4), agi: rand(0.7, 1.4), skl: rand(0.7, 1.4) },
    traits, hp: 0, fatigue: 0, morale: 60, injury: 0,
    activity: 'rest', weapon: o.weapon || 0, armor: o.armor || 0, gear: null,
    wins: 0, losses: 0, kills: 0, fame: 0, foughtDay: -1,
    story: [], wish: null, lostTo: null, promise: null, scars: [],
    xp: 0, rank: 0, perkPending: 0, perkOffer: null, abil: [],
    look: originLook(origin),
  };
  g.hp = maxHp(g);
  return g;
}

function maxHp(g) {
  return Math.round((60 + statSum(g) * 2.3) * (g.traits.includes('ironhide') ? 1.15 : 1) * (g.traits.includes('heirblood') ? 1.08 : 1) * (g.beast ? BEASTS[g.cls].hpMult : 1));
}
function statSum(g) { return g.stats.str + g.stats.agi + g.stats.skl; }
// What his face and bearing are drawn from. It is his number, unless he came from another game (a visiting house: see admitHouse) and has kept the one he had there.
const faceSeed = g => (g.face !== undefined ? g.face : g.id) * 7919 % 97;
// The two ratings shown for every fighter: power is what he is, potential is how fast he will become more.
const rating = statSum;
function potential(g) { return Math.round((g.pot.str + g.pot.agi + g.pot.skl) * 10); }
function power(g) {
  const s = g.stats;
  const traits = g.traits.reduce((n, t) => n + (TRAITS[t].good ? 1 : -1), 0);
  return (s.str * 1.06 + s.agi + s.skl) * gearPower(g) * (1 + 0.05 * traits)
    * (0.94 + g.morale / 1000) * (0.6 + 0.4 * g.hp / maxHp(g)) * (g.beast ? BEASTS[g.cls].pw : 1);
}
function talent(g) { return (g.pot.str + g.pot.agi + g.pot.skl) / 3; }
function value(g) {
  // proven fighters cost far more than raw stock
  let v = Math.pow(statSum(g), 1.6) * 0.85 * (0.6 + 0.4 * talent(g)) * (1 + Math.max(0, statSum(g) - 30) * 0.04);
  return Math.round(v / 5) * 5;
}
function stars(p) { return clamp(Math.round((p - 0.7) / 0.7 * 4) + 1, 1, 5); }
function byId(id) { return G.roster.find(g => g.id === +id); }
function canFight(g) { return g.injury <= 0 && !g.away && g.foughtDay !== G.day; }

// ---------- staff, patrons, ranks ----------

function staffLvl(role) { return G.staff[role] ? G.staff[role].skill : 0; }
const facLvl = k => (G.fac && G.fac[k]) || 0;
const regimen = () => REGIMENS[G.regimen === undefined ? 1 : G.regimen] || REGIMENS[1];
// Where morale settles on a given ration: the cook, the Temple, the shrine and how hard the men are worked all count.
const moraleBase = i => RATIONS[i].morale + 5 * staffLvl('cook') + G.patrons.temple / 10 + 3 * facLvl('shrine') + regimen().morale;
function wages() { return Object.values(G.staff).reduce((s, x) => s + x.wage, 0); }
function stipend() { return Math.round(G.patrons.guild / 10 * (1 + tier())) + (typeof safeRegions === 'function' ? SAFE_TOLL * safeRegions().length : 0); }
function favor(k, d) { G.patrons[k] = clamp(G.patrons[k] + d, 0, 100); if (d > 0 && G.patrons[k] >= HONOUR_AT) honour(k); }
// The first time a patron comes to trust the house (60 favour) it is marked, once, with a gift of the patron's own kind:
// a blade from the Magistrate's armoury, a purse from the Guild, the priests' hands on every man from the Temple.
const HONOUR_AT = 60;
const HONOURS = {
  magistrate: $t('sim.HONOURS.magistrate.a_blade_from_his_own_armoury'), guild: $t('sim.HONOURS.guild.a_purse_counted_out_in_public'), temple: $t('sim.HONOURS.temple.every_man_blessed_and_made_whole'),
};
function honour(k) {
  if (!HONOURS[k] || (G.honoured = G.honoured || {})[k]) return false;
  G.honoured[k] = G.day;
  if (k === 'magistrate') {
    const best = G.roster.slice().sort((a, b) => statSum(b) - statSum(a))[0], it = makeItem('weapon', clamp(tier() + 2, 2, 6), best ? best.cls : Object.keys(CLASSES)[0]);
    it.mw = true; G.armoury.push(it);
    log($t('sim.honour.the_magistrate_lets_it_be_known', { itemName: itemName(it) }), 'gold');
  } else if (k === 'guild') {
    const n = 100 * (1 + tier()); G.denarii += n;
    log($t('sim.honour.the_guild_votes_your_house_its', { n }), 'gold');
  } else {
    G.roster.forEach(g => { g.morale = 100; if (!g.away) { g.injury = Math.max(0, g.injury - 2); g.hp = maxHp(g); } });
    log($t('sim.honour.the_priests_of_nemesis_come'), 'gold');
  }
  return true;
}
function mercyBonus() { return 0.04 * G.fac.infirmary + 0.03 * staffLvl('medicus') + 0.02 * facLvl('shrine') + G.patrons.temple * 0.001 - (G.rigged && G.rigged >= G.day ? 0.15 : 0) + (G.blessed && G.blessed >= G.day ? 0.1 : 0); }
// ---- what may be asked of a patron, and what a patron may ask of you ----
// A petition spends favour for something now. One may be put to each patron between one games and the next, and only
// by a house he knows well enough to listen to.
const nextGames = () => { for (let d = G.day + 1; ; d++) if (gamesOn(d)) return d; };      // the next day there are games, after this week
const nextMarket = () => G.day + (MARKET_EVERY - G.day % MARKET_EVERY);                    // the next market week, after this week
const hottestHouse = () => G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0];
const PETITIONS = {
  magistrate: [
    { id: 'card', name: $t('sim.PETITIONS.magistrate.a_richer_card'), cost: 10, need: 35, desc: $t('sim.PETITIONS.magistrate.every_purse_at_the_next_games_is'),
      run: () => { G.richCard = nextGames(); return $t('sim.PETITIONS.magistrate.he_has_a_word_with_the_men_who'); } },
    { id: 'fine', name: $t('sim.PETITIONS.magistrate.have_a_rival_fined'), cost: 12, need: 40, desc: $t('sim.PETITIONS.magistrate.the_house_you_have_the_worst'),
      block: () => hottestHouse().grudge >= 15 ? '' : $t('sim.PETITIONS.magistrate.you_have_no_quarrel_worth'),
      run: () => { const H = hottestHouse(); H.prestige = Math.max(0, H.prestige - 25); feud(H, 8); return $t('sim.PETITIONS.magistrate.name_is_found_to_have_broken', { name: houseDef(H.id).name }); } },
    { id: 'levy', name: $t('sim.PETITIONS.magistrate.the_pick_of_the_prisoners'), cost: 15, need: 60, desc: $t('sim.PETITIONS.magistrate.a_prisoner_of_war_better_than'),
      block: () => (G.market || []).some(m => m.levy) ? $t('sim.PETITIONS.magistrate.the_man_he_sent_is_at_the_market') : '',
      run: () => { const g = makeGladiator(18 + tier() * 8 + rint(8, 11)); g.gear = emptyGear(); g.bg = 'captive'; BACKGROUNDS.captive.make(g); g.hp = maxHp(g); g.levy = true; g.price = Math.max(5, round5(marketPrice(g) * 0.5)); G.market.unshift(g);
        return $t('sim.PETITIONS.magistrate.a_file_of_prisoners_goes_through', { name: g.name, origin: g.origin, name2: CLASSES[g.cls].name, price: g.price }); } },
  ],
  guild: [
    { id: 'advance', name: $t('sim.PETITIONS.guild.an_advance'), cost: 8, need: 20, desc: () => $t('sim.PETITIONS.guild.guildadvance_denarii_now_against', { guildAdvance: guildAdvance() }),
      run: () => { const n = guildAdvance(); G.denarii += n; return $t('sim.PETITIONS.guild.a_clerk_counts_n_denarii_onto', { n }); } },
    { id: 'grain', name: $t('sim.PETITIONS.guild.grain_at_their_cost'), cost: 10, need: 35, desc: $t('sim.PETITIONS.guild.your_men_eat_for_nothing_until'),
      run: () => { G.grainUntil = nextMarket(); return $t('sim.PETITIONS.guild.their_carts_will_stop_at_your'); } },
    { id: 'book', name: $t('sim.PETITIONS.guild.their_book_behind_your_men'), cost: 14, need: 60, desc: $t('sim.PETITIONS.guild.at_the_next_games_every_wager'),
      run: () => { G.bookUntil = nextGames(); return $t('sim.PETITIONS.guild.the_men_who_make_the_odds_are'); } },
  ],
  temple: [
    { id: 'blessing', name: $t('sim.PETITIONS.temple.a_blessing_on_the_school'), cost: 10, need: 20, desc: $t('sim.PETITIONS.temple.every_mans_morale_15_and_the'),
      run: () => { G.roster.forEach(g => { g.morale = clamp(g.morale + 15, 0, 100); }); G.blessed = nextGames(); return $t('sim.PETITIONS.temple.the_priests_come_with_fire_and'); } },
    { id: 'heal', name: $t('sim.PETITIONS.temple.the_priests_care'), cost: 12, need: 35, desc: $t('sim.PETITIONS.temple.every_wound_mends_two_weeks'),
      block: () => G.roster.some(g => !g.away && (g.injury > 0 || g.hp < maxHp(g))) ? '' : $t('sim.PETITIONS.temple.nobody_here_needs_it'),
      run: () => { G.roster.forEach(g => { if (g.away) return; g.injury = Math.max(0, g.injury - 2); g.hp = maxHp(g); }); return $t('sim.PETITIONS.temple.the_temple_keeps_men_who_know'); } },
    { id: 'oracle', name: $t('sim.PETITIONS.temple.the_oracle_names_a_champion'), cost: 18, need: 60, desc: $t('sim.PETITIONS.temple.your_best_man_who_does_not'),
      block: () => oracleMan() ? '' : $t('sim.PETITIONS.temple.every_man_you_have_is_already'),
      run: () => { const g = oracleMan(); g.traits.push('blessed'); g.morale = 100; addStory(g, $t('sim.PETITIONS.temple.named_by_the_oracle_of_nemesis')); return `${$t('sim.PETITIONS.temple.the_lot_is_cast_three_times_and', { name: g.name })}`; } },
  ],
};
const guildAdvance = () => 60 + tier() * 60 + stipend() * 3;
const oracleMan = () => G.roster.filter(g => !g.traits.includes('blessed')).sort((a, b) => statSum(b) - statSum(a))[0] || null;
// Why a petition cannot be put just now, or nothing if it can.
function petitionBlock(k, P) {
  if ((G.petitioned || {})[k] === dealCycle()) return $t('sim.petitionBlock.you_have_asked_something_of_them');
  if (G.patrons[k] < P.need) return $t('sim.petitionBlock.they_do_not_know_you_well_enough', { need: P.need });
  return P.block ? P.block() : '';
}
function petition(k, id) {
  const P = (PETITIONS[k] || []).find(x => x.id === id);
  if (!P) return { ok: false, text: '' };
  const why = petitionBlock(k, P);
  if (why) return { ok: false, text: why };
  (G.petitioned = G.petitioned || {})[k] = dealCycle();
  const text = P.run();                         // what it gives is reckoned before the favour is spent
  favor(k, -P.cost);
  log($t('sim.petition.asked_of_name_name2_favour_cost', { name: PATRONS[k].name, name2: P.name.toLowerCase(), cost: P.cost }));
  return { ok: true, text };
}
// A patron sometimes wants something of you: asked on the morning of the games, and settled by the morning of the next.
function genRequest() {
  const old = G.request;
  if (old && !old.done) { favor(old.patron, -4); log($t('sim.genRequest.name_asked_something_of_you_and', { name: PATRONS[old.patron].name }), 'bad'); }
  G.request = null;
  if (G.field || !G.roster.length || !chance(0.65)) return;
  const k = pick(Object.keys(PATRONS)), t = tier();
  G.request = k === 'magistrate' ? { patron: k, type: 'wins', need: 2, got: 0, day: G.day, favor: 8, pay: round5(PURSE[t] * 0.5) }
    : k === 'guild' ? (chance(0.5) ? { patron: k, type: 'show', day: G.day, favor: 8, pay: round5(PURSE[t] * 0.6) } : { patron: k, type: 'stake', need: round5(20 + 30 * t), day: G.day, favor: 8, pay: round5(PURSE[t] * 0.4) })
    : { patron: k, type: 'tithe', cost: 30 + t * 30, day: G.day, favor: 9, pay: 0 };
  log($t('sim.genRequest.name_asks_something_of_you', { name: PATRONS[k].name, requestText: requestText(G.request) }), 'gold');
}
function requestText(r) {
  return r.type === 'wins' ? $t('sim.requestText.win_need_bouts_at_this_weeks', { need: r.need }) : r.type === 'show' ? $t('sim.requestText.win_a_bout_this_week_that_has')
    : r.type === 'stake' ? $t('sim.requestText.put_need_denarii_or_more_on_a', { need: r.need })
    : $t('sim.requestText.an_offering_of_cost_denarii', { cost: r.cost });
}
function fulfilRequest(lines) {
  const r = G.request; if (!r || r.done) return;
  r.done = true; favor(r.patron, r.favor); G.denarii += r.pay;
  const say = $t('sim.fulfilRequest.say.name_had_what_was_asked_favour', { name: PATRONS[r.patron].name, favor: r.favor, v: r.pay ? $t('sim.fulfilRequest.say.and_pay_denarii', { pay: r.pay }) : '' });
  log(say, 'gold'); if (lines) lines.push(`<span class="gold">${say}</span>`);
}
function payTithe() {
  const r = G.request;
  if (!r || r.done || r.type !== 'tithe' || G.denarii < r.cost) return false;
  G.denarii -= r.cost; fulfilRequest(); return true;
}

function giftCost(k) { return Math.round((40 + 25 * G.gifts[k]) * (1 + tier() * 0.5) / 5) * 5; }

// ---- the household: men who stay are worth more than men who are bought ----
// A man who has served long enough can be raised a grade, for less than a new man of that grade would cost to hire,
// and whatever the hiring hall has to offer this season. Fifteen days as a journeyman, thirty as a seasoned man.
const raiseDays = st => 15 * st.skill;
const servedDays = st => Math.max(0, G.day - (st.since || 1));
const raiseCost = st => 25 * (st.skill + 1) * (st.skill + 1);
function raiseBlock(role) {
  const st = G.staff[role];
  if (!st) return $t('sim.raiseBlock.the_post_is_vacant');
  if (st.skill >= staffMax(role)) return st.skill > 3 ? $t('sim.raiseBlock.there_is_no_grade_above_his') : $t('sim.raiseBlock.he_is_a_master_of_his_trade');
  if (servedDays(st) < raiseDays(st)) return $t('sim.raiseBlock.he_has_served_serveddays_of_the', { servedDays: servedDays(st), raiseDays: raiseDays(st) });
  if (G.denarii < raiseCost(st)) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: raiseCost(st) - G.denarii });
  return '';
}
function raiseStaff(role) {
  if (raiseBlock(role)) return false;
  const st = G.staff[role];
  G.denarii -= raiseCost(st); st.skill++; st.since = G.day;
  if (st.wage) st.wage = 1 + 2 * st.skill;                 // a man who serves the family for nothing goes on doing so
  log($t('sim.raiseStaff.name_the_name2_is_raised_he_is_a', { name: st.name, name2: STAFF_ROLES[role].name.toLowerCase(), STAFF_GRADES: STAFF_GRADES[st.skill].toLowerCase() }), 'gold');
  return true;
}
// Word can be sent round the taverns for a man of one trade: he will be in the hall at the next games, and a good one.
const seekCost = () => 15 + tier() * 10;
function seekBlock(role) {
  if (!STAFF_ROLES[role]) return $t('sim.seekBlock.there_is_no_such_post');
  if (G.hireOrder) return $t('sim.seekBlock.word_is_out_already_for_a_name', { name: STAFF_ROLES[G.hireOrder].name.toLowerCase() });
  if (G.denarii < seekCost()) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: seekCost() - G.denarii });
  return '';
}
function seekStaff(role) {
  if (seekBlock(role)) return false;
  G.denarii -= seekCost(); G.hireOrder = role;
  log($t('sim.seekStaff.word_is_sent_round_the_taverns', { name: STAFF_ROLES[role].name.toLowerCase() }));
  return true;
}
// What the house most lacks, in the steward's opinion: the first vacant post in the order that matters.
const STAFF_NEED = [['doctore', $t('sim.STAFF_NEED.nobody_is_teaching_the_men_and')], ['medicus', $t('sim.STAFF_NEED.wounds_heal_slowly_and_more_of')], ['cook', $t('sim.STAFF_NEED.the_food_is_poor_and_morale')],
  ['unctor', $t('sim.STAFF_NEED.the_men_shake_off_fatigue_more')], ['scout', $t('sim.STAFF_NEED.we_cannot_see_a_recruits_talent')], ['dispensator', $t('sim.STAFF_NEED.food_and_wages_cost_more_than')], ['faber', $t('sim.STAFF_NEED.nobody_is_looking_after_the')]];
const staffLack = () => STAFF_NEED.find(([k]) => !G.staff[k]) || null;
function genHires() {
  const maxS = clamp(1 + tier(), 1, 3), sought = G.hireOrder && STAFF_ROLES[G.hireOrder] ? G.hireOrder : null;
  const roles = (sought ? [sought] : []).concat(Object.keys(STAFF_ROLES).filter(k => k !== sought).sort(() => Math.random() - 0.5)).slice(0, 4);
  G.hireOrder = null;
  G.hires = roles.map(role => {
    const skill = role === sought ? maxS : rint(1, maxS);
    return { id: ++G.nextId, role, skill, name: pick(STAFF_NAMES), fee: 40 * skill * skill + rint(0, 4) * 5, wage: 1 + 2 * skill, sought: role === sought || undefined };
  });
}

function checkRank(g) {
  let up = false;
  while (g.rank < RANKS.length - 1 && g.xp >= RANKS[g.rank + 1].xp) { g.rank++; g.perkPending++; up = true; }
  return up;
}
// A perk a man can be taught: the common ones, and the craft of his own way of fighting once he is a Veteranus.
const perkLearnable = t => !!TRAITS[t] && TRAITS[t].good && (!TRAITS[t].special || !!TRAITS[t].cls);
const classPerk = g => Object.keys(TRAITS).find(t => TRAITS[t].cls === g.cls) || null;
function perkPool(g) {
  return Object.keys(TRAITS).filter(t => TRAITS[t].good && !g.traits.includes(t) && (TRAITS[t].cls ? TRAITS[t].cls === g.cls && g.rank >= 2 : !TRAITS[t].special));
}
function perkOffer(g) {
  if (!g.perkOffer) {
    const pool = perkPool(g).sort(() => Math.random() - 0.5), own = classPerk(g);
    // a Primus Palus is always shown the craft of his own style, if he has not got it
    if (g.rank >= 3 && own && pool.includes(own)) { pool.splice(pool.indexOf(own), 1); pool.unshift(own); }
    g.perkOffer = pool.slice(0, 3);
  }
  return g.perkOffer;
}
// Another three, for a price: once for each perk he has to choose.
const perkRerollCost = g => 30 + 30 * g.rank;
function perkRerollBlock(g) {
  if (g.perkPending <= 0) return $t('sim.perkRerollBlock.he_has_nothing_to_choose');
  if (g.perkRerolled) return $t('sim.perkRerollBlock.you_have_asked_once_already_for');
  if (perkPool(g).length <= 3) return $t('sim.perkRerollBlock.there_is_nothing_else_left_to');
  if (G.denarii < perkRerollCost(g)) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: perkRerollCost(g) - G.denarii });
  return '';
}
function rerollPerk(g) {
  if (perkRerollBlock(g)) return false;
  const old = perkOffer(g), rest = perkPool(g).filter(t => !old.includes(t)).sort(() => Math.random() - 0.5);
  G.denarii -= perkRerollCost(g);
  g.perkOffer = rest.concat(old.slice().sort(() => Math.random() - 0.5)).slice(0, 3);
  g.perkRerolled = true;
  return true;
}
// Unlearning: a perk he was taught is drilled out of him, and he chooses again. It costs, and once between games is all a man can stand.
const forgetCost = g => 100 + 50 * g.rank;
function forgetBlock(g, t) {
  if (!g.traits.includes(t) || !perkLearnable(t)) return $t('sim.forgetBlock.that_is_not_something_he_was');
  if (G.forgot === dealCycle()) return $t('sim.forgetBlock.one_man_has_been_set_to_unlearn');
  if (G.denarii < forgetCost(g)) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: forgetCost(g) - G.denarii });
  return '';
}
function forgetPerk(g, t) {
  if (forgetBlock(g, t)) return false;
  G.denarii -= forgetCost(g); G.forgot = dealCycle();
  g.traits = g.traits.filter(x => x !== t); g.perkPending++; g.perkOffer = null; g.perkRerolled = false;
  g.hp = Math.min(g.hp, maxHp(g));
  addStory(g, `Unlearned: ${TRAITS[t].name}.`);
  log($t('sim.forgetPerk.name_is_drilled_out_of_an_old', { name: g.name, name2: TRAITS[t].name }));
  return true;
}
function choosePerk(g, t) {
  if (g.perkPending <= 0 || !perkOffer(g).includes(t)) return;
  g.traits.push(t); g.perkPending--; g.perkOffer = null; g.perkRerolled = false;
  addStory(g, `Learned: ${TRAITS[t].name}.`);
  log(`${g.name} the ${RANKS[g.rank].name} learns: ${TRAITS[t].name}.`, 'gold');
}

// Endurance is gone: a fighter from an older save has its points shared out among the three skills that remain,
// lowest first, and whatever he was doing to train it becomes rest.
function fixSkills(g) {
  if (!g || !g.stats || g.stats.end === undefined) return;
  let pts = g.stats.end;
  delete g.stats.end;
  for (let guard = 0; pts > 0 && guard < 200; guard++) { const k = STATS.filter(s => g.stats[s] < MADE_CAP).sort((a, b) => g.stats[a] - g.stats[b])[0]; if (!k) break; g.stats[k]++; pts--; }
  if (g.prog) delete g.prog.end;
  if (g.pot) delete g.pot.end;
  if (g.activity === 'end') g.activity = 'rest';
  if (!g.abil) g.abil = [];
  g.hp = Math.min(g.hp || 1, maxHp(g));
}

// One tutorial, from safe practice to the first games. A fight in progress resumes at the choice to fight or watch.
const TUT = { pick: 0, practice: 1, train: 2, games: 3, arena: 4 };
function tutorialState(on) { return { v: 6, on, step: TUT.pick, id: null }; }

// bring a save from an earlier version up to date
function migrate() {
  G.staff = G.staff || {};
  if (!G.fame2) { G.fame2 = 1; G.fame = fameNow(G.fame); (G.annals || []).forEach(a => { a.f = fameNow(a.f); }); }      // a save from when the arenas were opened by a fifth of the fame or less
  if (!G.shuts) {      // a save from when the arena was shut every other month: those months stand as they were, the one it is in ends tonight, and no arena it has already reached is built again
    G.shuts = []; for (let a = MONTH + 1; a <= G.day; a += MONTH * 2) G.shuts.push([a, Math.min(a + MONTH, G.day + 1)]);
    G.arenaBuilt = tier();
  }
  if (!G.cal13) { G.cal13 = 1; for (const H of G.houses || []) for (const g of H.roster || []) delete g.outUntil; }      // a save from when the games were every fifth week: nobody is kept from them by that count
  if (G.festival && (!gamesOn(G.festival.day) || gamesNo(G.festival.day) % FEST_GAMES)) { G.festQueue = null; scheduleFestival(); }      // a festival promised for a day on which, now, there are no games
  for (const k in FACILITIES) if (G.fac[k] === undefined) G.fac[k] = 0;      // buildings added since this save was made
  if (G.regimen === undefined) G.regimen = 1;
  G.hires = G.hires || [];
  G.patrons = G.patrons || { magistrate: 20, guild: 10, temple: 10 };
  G.gifts = G.gifts || { magistrate: 0, guild: 0, temple: 0 };
  if (G.autoRest === undefined) G.autoRest = true;
  if (G.fix === undefined) G.fix = null;
  G.visitors = G.visitors || [];
  G.modSeen = G.modSeen || {};      // a save from before there were mods
  // A save from when a man had a standing order and a plan for the fight: he has neither, and a man of the butchers', whose
  // order set him on the wounded, is bloodthirsty as theirs are now (makeRival).
  const unorder = g => {
    if (!g || (g.tactic === undefined && g.plan === undefined)) return;
    const H = g.house && houseDef(g.house);
    if (H && H.trait === 'butchers' && Array.isArray(g.traits) && !g.traits.includes('bloodthirsty')) g.traits.push('bloodthirsty');
    delete g.tactic; delete g.plan;
  };
  const fixG = g => {
    fixSkills(g);
    unorder(g);
    if (g && g.xp === undefined) { g.xp = g.wins * 5 + g.losses * 2 + g.kills; g.rank = 0; g.perkPending = 0; g.perkOffer = null; checkRank(g); }
  };
  G.roster.forEach(fixG); G.market.forEach(fixG);
  (G.bouts || []).forEach(b => (b.enemies || []).forEach(fixG));
  if (!G.houses) initHouses();
  G.houses.forEach(H => H.roster.forEach(g => { fixSkills(g); unorder(g); }));
  if (G.tourney && G.tourney.bout) (G.tourney.bout.enemies || []).forEach(g => { fixSkills(g); unorder(g); });
  (G.eventQueue || []).concat(G.pendingEvent || []).forEach(e => { if (e && e.c && e.c.g && typeof e.c.g === 'object') { fixSkills(e.c.g); unorder(e.c.g); } });
  if (G.field && G.field.fight) (G.field.fight.foes || []).forEach(g => { fixSkills(g); unorder(g); });
  if (G.tourney === undefined) G.tourney = null;
  if (!G.bonds) G.bonds = [];
  if (!G.road && typeof newRoad === 'function') G.road = newRoad();      // a save from before the road remembered whom the school had met on it
  if (G.road && Array.isArray(G.road.met)) G.road.met = {};      // (nor when, which it once kept as a bare list of names)
  if (!G.armoury) G.armoury = [];
  if (!G.dynasty) G.dynasty = newDynasty();
  if (!G.dynasty.saga && typeof newSaga === 'function') G.dynasty.saga = newSaga();      // a save from before the main story: it begins at its first chapter
  if (G.dynasty.saga && typeof sagaToldId === 'function') { const S = G.dynasty.saga; S.told.forEach((x, i) => { if (!x.id) x.id = sagaToldId(x, S, i); }); }      // a save from before the journal: each line is given the chapter it was told in
  if (!G.questsPast) {      // a save from before the journal's list of quests done: the stories of the province already told are on it
    G.questsPast = [];
    const B = G.dynasty.map && G.dynasty.map.tales;
    if (B && typeof TALES !== 'undefined') Object.keys(B).filter(id => TALES[id] && typeof B[id].done === 'number').sort((a, b) => B[a].done - B[b].done).forEach(id => G.questsPast.push({ k: 'tale', t: TALES[id].name, who: TALES[id].steps[0].who || '', end: 'done', d: B[id].done, pay: 0 }));
  }
  if (!G.tally) G.tally = { wins: G.roster.reduce((n, g) => n + g.wins, 0), losses: 0 };
  if (G.over === 'debt' || G.over === 'empty') { const why = G.over; G.over = false; if (!G.ruin) beginRuin(why); }       // an old save that ended in debt, or with its cells empty, now passes to an heir
  // saves from before the blacksmith: turn each fighter's old weapon and armour level into real pieces
  G.roster.concat(G.market).forEach(g => {
    if (g.gear) return;
    g.gear = emptyGear();
    if (g.weapon > 0) g.gear.weapon = makeItem('weapon', [0, 2, 4, 5][g.weapon], g.cls);
    if (g.armor > 0) STYLE_KIT[g.cls].forEach(slot => { g.gear[slot] = makeItem(slot, [0, 2, 3, 5][g.armor]); });
    g.weapon = 0; g.armor = 0;
  });
  // saves from before each style wore only its own pieces (STYLE_KIT): what one of yours wears that his style does not goes back
  // to the armoury, and a man for sale is offered without it
  G.roster.concat(G.market).forEach(g => ARMOR_SLOTS.forEach(sl => {
    if (!g.gear || !g.gear[sl] || wears(g.cls, sl)) return;
    if (G.roster.includes(g)) G.armoury.push(g.gear[sl]);
    g.gear[sl] = null;
  }));
  if (!G.smith) { G.smith = { level: 0, stock: [] }; genSmith(); }
  G.roster.forEach(g => { if (!g.scars) { g.scars = []; for (let i = 0; i < Math.min(3, g.losses); i++) g.scars.push({ k: i ? 'cut' : 'deep', p: (g.id + i * 2) % 6 }); } });
  G.roster.concat(G.market).forEach(g => { if (!g.story) { g.story = []; g.wish = null; g.lostTo = null; g.promise = null; } });
  if (!G.tut || G.tut.v !== 6) {
    const old = G.tut || {}, lesson = old.lesson;
    const t = G.tut = tutorialState(false);
    if (lesson) {
      t.on = true;
      if (lesson.id) { t.id = lesson.id; t.step = lesson.train ? TUT.train : TUT.practice; }
    } else if (old.on) {
      // Both old tours led to the games. Anyone already at the bout list has finished the new tutorial.
      const atBouts = old.short ? 4 : ({ 2: 23, 3: 24, 4: 26, 5: 25 })[old.v] || 18;
      if ((old.step || 0) < atBouts) { t.on = true; t.step = TUT.games; }
    }
  }
  if (!G.festival) scheduleFestival();
  if (G.pendingEvent && G.pendingEvent.c && typeof G.pendingEvent.c.g === 'object') fixG(G.pendingEvent.c.g);
  if (!G.hires.length && !Object.keys(G.staff).length) genHires();
  if (!G.jobs) G.jobs = [];
  if (!G.reports) G.reports = [];
  for (const r of G.reports) if (r.result === undefined) r.result = null;      // older reports kept only the title and prose
  if (!G.eventQueue) G.eventQueue = [];
  if (!G.contracts) { G.contracts = []; genContracts(); }
  // journeys are places on the map now: anyone who was away on one alone is brought home, and his place marked
  if (G.field === undefined) G.field = null;
  if (G.field && typeof wildUnstick === 'function') wildUnstick();
  if (typeof placeUpgrade === 'function') placeUpgrade();      // a lair, a camp or a ruin was one pop-up once: it has a way through it now (wilds.js)
  G.jobs = G.jobs.filter(J => J.kind !== 'quest');
  G.roster.forEach(g => { if (g.away && !G.jobs.some(J => J.id === g.away)) g.away = null; if (g.quest && QUESTS[g.quest.id] && (!QUESTS[g.quest.id].marks || g.quest.x != null)) wildMark(questMarkId(g), 'journey'); else if (g.quest) g.quest = null; });
  wildMap();
}

// What a skill must be worked to rise by one. It grows with the skill as far as MADE_CAP and no further: the last ten
// are each as hard as the twentieth was, and no harder.
const needProg = s => 1.2 + Math.min(s, MADE_CAP) * 0.35;
function addProg(g, stat, amt) {
  let up = false;
  if (g.stats[stat] >= STAT_CAP) return false;
  g.prog[stat] += amt;
  while (g.stats[stat] < STAT_CAP && g.prog[stat] >= needProg(g.stats[stat])) {
    g.prog[stat] -= needProg(g.stats[stat]);
    g.stats[stat]++;
    up = true;
  }
  return up;
}

// ---------- world ----------

function tier() {
  let t = 0;
  TIERS.forEach((x, i) => { if (G.fame >= x.fame) t = i; });
  return t;
}
function capacity() { return 3 + 2 * G.fac.barracks; }
// The calendar. There are games every thirteenth week (and a market every fifth), except while the arena is shut to be rebuilt: when the school's fame
// reaches a greater arena (TIERS), the old one is shut from the next day for a month while the new is raised. G.shuts
// lists every time it has been shut, each as [the first day shut, the day it opens]; G.arenaBuilt is the greatest
// arena that has been raised, so that fame lost and won back does not shut it twice.
const shutSpan = d => (G.shuts || []).find(s => d >= s[0] && d < s[1]);
const arenaOpenOn = d => !shutSpan(d);                                            // is the arena open on this day?
const gamesOn = d => d > 0 && d % GAMES_EVERY === 0 && arenaOpenOn(d);            // are there games on this day?
const arenaShut = () => !arenaOpenOn(G.day);                                      // this week
const isMarketDay = () => G.day % MARKET_EVERY === 0;
const daysToMarket = () => isMarketDay() ? 0 : MARKET_EVERY - (G.day % MARKET_EVERY);
function isGamesDay() { return gamesOn(G.day); }
function daysToGames() { for (let n = 0; n <= MONTH * 4; n++) if (gamesOn(G.day + n)) return n; return 0; }
// Games weeks are numbered from the first: how many there have been by a given day, and the day the nth falls on (those
// to come are counted as the calendar stands this week).
const fifths = (a, b) => Math.max(0, Math.floor(b / GAMES_EVERY) - Math.floor((a - 1) / GAMES_EVERY));      // the weeks games fall on, from a to b, both counted
const gamesNo = d => (G.shuts || []).reduce((n, s) => n - fifths(s[0], Math.min(s[1] - 1, d)), Math.max(0, Math.floor(d / GAMES_EVERY)));
const gamesDayNo = n => { let d = 0; for (let k = 0; k < n;) { d += GAMES_EVERY; if (gamesOn(d)) k++; } return d; };
// The day the arena opens again, while it is shut (or is to be shut next week).
const arenaOpens = () => { const s = shutSpan(G.day) || shutSpan(G.day + 1); return s ? s[1] : G.day; };
// The school has made its name at a greater arena: the old one is shut from next week while the new is built. (This week's
// games, if there are any, are fought out.) If it is shut already, the work runs a month from now. Whatever was promised
// for the next games is kept for the first games after it, and the festivals are put back. Looked to at the end of every
// day, and by the screen whenever it is drawn, so that it is seen the moment the fame is won. True if it has just shut.
function arenaHold() {
  if (!G || G.over) return false;
  if (G.arenaBuilt === undefined) G.arenaBuilt = tier();
  const t = tier();
  if (t <= G.arenaBuilt) return false;
  G.arenaBuilt = t; G.shuts = G.shuts || [];
  const from = G.day + 1, last = G.shuts[G.shuts.length - 1];
  if (last && last[1] >= from) last[1] = from + MONTH; else G.shuts.push([from, from + MONTH]);
  for (const k of ['richCard', 'bookUntil', 'blessed']) if (G[k] > G.day) G[k] = nextGames();
  if (G.festival && G.festival.day > G.day) { G.festQueue = null; scheduleFestival(); }
  log($t('sim.arenaHold.the_school_has_outgrown_its', { MONTH, name: TIERS[t].name, nextGames: nextGames() }), 'gold');
  return true;
}
// The wait while the arena is shut (or is to be shut next week): the days left until it opens, the day of the first
// games after that, and what the wait will cost at this week's rate (food and wages less the stipend, for every day from
// next week to those games). Used on the arena page while it is closed or about to close.
function shutAhead() {
  if (!shutSpan(G.day) && !shutSpan(G.day + 1)) return null;
  const opens = arenaOpens(), back = nextGames(), days = back - G.day;
  return { left: opens - G.day, back, days, cost: Math.max(0, upkeep() - stipend()) * days };
}
// The seasons, three months to each, for the look of the town and nothing else: the year begins in spring.
const SEASONS = [$t('sim.SEASONS.spring'), $t('sim.SEASONS.summer'), $t('sim.SEASONS.autumn'), $t('sim.SEASONS.winter')];
const seasonNo = d => Math.floor(((Math.max(1, d) - 1) % (SEASON * 4)) / SEASON);
function foodCost(ration = G.ration) { return G.grainUntil && G.grainUntil > G.day ? 0 : Math.round(G.roster.filter(g => !g.away).length * Math.max(1, RATIONS[ration].cost - (boon('grain') ? 1 : 0)) * (1 - 0.1 * facLvl('stores'))); }
// What the dispensator saves on the day's outgoings.
function thrift() { return Math.round((foodCost() + wages()) * 0.06 * staffLvl('dispensator')); }
function upkeep() { return foodCost() + wages() - thrift(); }

// ---------- the dynasty: ruin, heirs and what the family keeps ----------

function newDynasty() { return { gen: 1, points: 0, tree: {}, boons: [], history: [], saga: typeof newSaga === 'function' ? newSaga() : null }; }      // (saga: the main story, saga.js)
const boon = b => !!(G && G.dynasty && G.dynasty.boons.includes(b));
const legacyLevel = k => (G && G.dynasty && G.dynasty.tree[k]) || 0;
function graceDays() { return GRACE_DAYS + 2 * legacyLevel('credit'); }

// Every fighter who joins a house with the right blood gains from it.
function welcome(g) {
  if (!g.gear) g.gear = emptyGear();
  if (boon('heirblood') && !g.traits.includes('heirblood')) { g.traits.push('heirblood'); g.hp = maxHp(g); }
  if (G.dynasty.map && G.dynasty.map.eagle === 'kept' && !g.traits.includes('eaglesworn')) g.traits.push('eaglesworn');      // the eagle over the gate
  if (g.mod && G.modSeen) G.modSeen[g.mod] = G.day;      // a man of a mod comes to the market no more once he has joined (mods.js)
  return g;
}

// A new ludus. With no arguments it founds a new dynasty; an heir passes the family's dynasty,
// and may bring one fighter smuggled out of the fallen house.
function newGame(dynasty, carried) {
  const D = dynasty || newDynasty(), lv = k => D.tree[k] || 0, has = b => D.boons.includes(b);
  G = {
    v: 1, day: 1, denarii: 500 + 50 * lv('purse'), fame: 125 * lv('name'), nextId: 0, debtDays: 0,
    roster: [], market: [], bouts: null, log: [],
    fac: { barracks: lv('cells'), ground: lv('yard'), infirmary: 0, baths: 0, shrine: 0, stores: 0, stables: 0, eagle: 0 }, regimen: 1,
    ration: 1, pendingEvent: null, won: false, over: false, fallen: [],
    staff: {}, hires: [], autoRest: true, fix: null, tourney: null, festival: null, tut: tutorialState(false), bonds: [], road: typeof newRoad === 'function' ? newRoad() : null,
    armoury: [], smith: { level: lv('forge'), stock: [] }, contracts: [], jobs: [], reports: [], eventQueue: [],
    patrons: { magistrate: 20 + (has('magistrate') ? 20 : 0), guild: 10 + (has('guild') ? 20 : 0), temple: 10 + (has('temple') ? 20 : 0) },
    gifts: { magistrate: 0, guild: 0, temple: 0 },
    dynasty: D, tally: { wins: 0, losses: 0 }, ruin: null, field: null, visitors: [], shuts: [],
    fame2: 1,      // (its fame is on the scale of the arenas as they are now: FAME_WAS, in data.js)
    cal13: 1,      // (its games are counted by the year as it is now: only a save from before that has its count thrown away, in migrate)
    modSeen: {},   // the men of the mods who have joined the school, and the events of the mods that come once, that have come (mods.js)
    questsPast: [],      // the quests finished with, for the journal (questPast, wilds.js)
  };
  G.arenaBuilt = tier();
  const budget = 2 * lv('blood');
  // each of the first men is of a type none of the others is (the types run to more than three)
  const startMan = b => { const free = Object.keys(CLASSES).filter(c => !G.roster.some(r => r.cls === c)); G.roster.push(makeGladiator(b + budget, { cls: pick(free) })); };
  startMan(23);
  startMan(21);   // made after the first so he cannot share the first man's name
  if (has('third')) startMan(20);
  if (typeof modStart === 'function') modStart();      // and the men a mod sends to the school at its beginning (mods.js)
  G.roster.forEach(g => { welcome(g); addStory(g, D.gen > 1 ? $t('sim.newGame.bought_by_the_heir_to_begin') : $t('sim.newGame.came_to_you_with_the_ludus')); });
  const first = G.roster[0];
  if (has('veteran')) { first.xp = RANKS[1].xp; checkRank(first); }
  if (has('panoply')) { first.gear.weapon = makeItem('weapon', 4, first.cls); const sl = STYLE_KIT[first.cls][0]; first.gear[sl] = makeItem(sl, 4); }
  else if (has('blade')) first.gear.weapon = makeItem('weapon', 3, first.cls);
  if (has('doctore')) G.staff.doctore = { name: $t('sim.newGame.name.old_pick', { pick: pick(STAFF_NAMES) }), skill: 1, wage: 0 };
  if (has('cook')) G.staff.cook = { name: pick(STAFF_NAMES), skill: 1, wage: 0 };
  if (has('scout')) G.staff.scout = { name: pick(STAFF_NAMES), skill: 1, wage: 0 };
  if (has('medicus')) G.staff.medicus = { name: pick(STAFF_NAMES), skill: 2, wage: 0 };
  if (carried) {          // the man smuggled out arrives older and with nothing but his skill
    const g = carried;
    g.id = ++G.nextId;
    STATS.forEach(k => { g.stats[k] = Math.max(2, Math.round(g.stats[k] * 0.8)); g.prog[k] = 0; });
    Object.assign(g, { gear: emptyGear(), weapon: 0, armor: 0, fatigue: 0, injury: 0, morale: 55, activity: 'rest', foughtDay: -1,
      wish: null, lostTo: null, promise: null, askedFree: false, perkOffer: null, away: null, quest: null });
    g.traits = g.traits.filter(t => t !== 'embittered');
    welcome(g); g.hp = maxHp(g);
    addStory(g, $t('sim.newGame.smuggled_out_of_the_fallen_ludus'));
    G.roster.push(g);
  }
  initHouses(); genMarket(); genHires(); genSmith(); genContracts(); scheduleFestival();
  log(D.gen > 1
    ? $t('sim.newGame.the_old_ludus_is_gone_you_are', { ordinal: ordinal(D.gen), denarii: G.denarii })
    : $t('sim.newGame.you_inherit_a_crumbling_ludus'), 'gold');
  save();
}
function ordinal(n) { return ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n] || $t('sim.ordinal.n_th', { n }); }

// What a fallen house is worth to those who come after it. (A hundred of its fame to the point: it was twenty, when the
// arenas were opened by a fifth of the fame.)
function legacyScore() { return Math.floor(G.fame / 100) + Math.floor(G.day / 10) + G.tally.wins + 5 * tier() + deedCount(); }

function rollBoons(score) {
  const pool = Object.keys(BOONS).filter(b => !G.dynasty.boons.includes(b));
  const want = score < 30 ? [1, 1, 2] : score < 70 ? [1, 2, 2] : [2, 2, 3], out = [];
  for (const t of want) {
    let c = pool.filter(b => BOONS[b].tier === t && !out.includes(b));
    if (!c.length) c = pool.filter(b => !out.includes(b));
    if (c.length) out.push(pick(c));
  }
  return out;
}

// The house falls: the creditors take a ludus that stays in debt, and one with empty cells and a purse that cannot fill
// them is shut up ('empty'); and one whose lanista marched out into the province and lost every man he had with him
// does not see him again ('field': applyWildResult, in wilds.js). Either way the game pauses on the succession until an heir is named. (An empty school
// used to be the end of the campaign, the only one there was: about 7 careful campaigns in 100 stopped dead there.)
function beginRuin(why) {
  if (G.ruin) return;
  const empty = why === 'empty', field = why === 'field';
  const D = G.dynasty, earned = legacyScore();
  D.points += earned;
  D.history.push({ gen: D.gen, days: G.day, fame: G.fame, wins: G.tally.wins, tier: TIERS[tier()].name, earned });
  G.ruin = { step: 0, earned, offers: rollBoons(earned), fighter: null, boon: null, why: empty ? 'empty' : field ? 'field' : 'debt' };
  G.pendingEvent = null; G.eventQueue = [];
  log(field ? $t('sim.beginRuin.every_man_who_marched_out_with') : empty ? $t('sim.beginRuin.the_cells_are_empty_and_the') : $t('sim.beginRuin.the_creditors_come_with_soldiers'), 'bad');
}
function ruinFighter(id) { if (G.ruin) G.ruin.fighter = id && byId(id) ? +id : null; }
function ruinBoon(id) { if (G.ruin && G.ruin.offers.includes(id)) G.ruin.boon = id; }
function legacyCost(k) { const l = G.dynasty.tree[k] || 0; return l < LEGACY_TREE[k].cost.length ? LEGACY_TREE[k].cost[l] : null; }
function buyLegacy(k) {
  const D = G.dynasty, c = legacyCost(k);
  if (c === null || D.points < c) return false;
  D.points -= c; D.tree[k] = (D.tree[k] || 0) + 1;
  return true;
}
function startHeir() {
  const R = G.ruin, D = G.dynasty;
  if (!R) return false;
  if (R.boon && !D.boons.includes(R.boon)) D.boons.push(R.boon);
  D.gen++;
  const g = R.fighter ? byId(R.fighter) : null, guests = G.visitors || [], carried = g ? JSON.parse(JSON.stringify(g)) : null;
  // The new house counts its weeks from the first again. What the family keeps was written down on the old house's
  // count (when a chapter of the story was told, when a place was last used, how long a story waits), so it is moved
  // onto the new count: what was to wait six more weeks still waits six, and nothing waits out the old house's years.
  const shift = G.day - 1;
  if (carried && carried.questAsk) carried.questAsk -= shift;
  newGame(D, carried);
  if (typeof wildHeir === 'function') wildHeir(shift);      // (the province: wilds.js)
  if (typeof sagaHeir === 'function') sagaHeir(shift);      // (the story, and whoever the family brought home comes with the new house: saga.js)
  if (guests.length) {                      // the houses that visited the old ludus know the way to the new one
    G.visitors = guests;
    for (const X of guests) { X.last = 0; for (const m of X.men) { m.id = ++G.nextId; SLOTS.forEach(k => { if (m.gear[k]) m.gear[k].id = ++G.nextId; }); } }
    save();
  }
  return true;
}

// ---- the slave market ----
// Where a man on the block came from. w: how common. price: what it does to the asking price.
const BACKGROUNDS = {
  plain:    { name: '', w: 4, desc: '' },
  captive:  { name: $t('sim.BACKGROUNDS.captive.prisoner_of_war'), w: 3, desc: $t('sim.BACKGROUNDS.captive.taken_in_arms_on_the_frontier_he'), make: g => growStats(g, 2) },
  convict:  { name: $t('sim.BACKGROUNDS.convict.condemned_man'), w: 2, price: 0.7, desc: $t('sim.BACKGROUNDS.convict.sold_to_the_sword_by_a_court'), make: g => { g.morale = 35; } },
  farmboy:  { name: $t('sim.BACKGROUNDS.farmboy.farm_boy'), w: 3, desc: $t('sim.BACKGROUNDS.farmboy.he_has_never_held_a_sword_but_he'),
    make: g => { let n = 3, guard = 0; while (n > 0 && guard++ < 50) { const k = pick(STATS); if (g.stats[k] > 2) { g.stats[k]--; n--; } } STATS.forEach(k => { g.pot[k] = Math.min(1.4, g.pot[k] + 0.22); }); } },
  veteran:  { name: $t('sim.BACKGROUNDS.veteran.old_soldier'), w: 1, desc: $t('sim.BACKGROUNDS.veteran.twenty_years_under_the_eagles_he'),
    make: g => { g.stats.skl = Math.min(STAT_CAP, g.stats.skl + 2); STATS.forEach(k => { g.pot[k] = Math.max(0.7, g.pot[k] - 0.18); }); if (!g.traits.includes('disciplined')) g.traits.push('disciplined'); g.traits = g.traits.filter(t => t !== 'lazy'); } },
  fallen:   { name: $t('sim.BACKGROUNDS.fallen.from_a_fallen_school'), w: 1, price: 1.1, desc: $t('sim.BACKGROUNDS.fallen.his_last_lanista_went_bankrupt'),
    make: g => { g.wins = rint(2, 5); g.losses = rint(0, 2); g.kills = rint(0, 1); g.xp = g.wins * 5 + g.losses * 2; checkRank(g);
      while (g.perkPending > 0) { const sp = Object.keys(TRAITS).filter(k => TRAITS[k].good && !TRAITS[k].special && !g.traits.includes(k)); if (sp.length) g.traits.push(pick(sp)); g.perkPending--; } g.fame = g.wins * 2; } },
  freeborn: { name: $t('sim.BACKGROUNDS.freeborn.a_free_man'), w: 1, price: 1.1, desc: $t('sim.BACKGROUNDS.freeborn.he_sold_himself_to_clear_a_debt'), make: g => { g.morale = 80; } },
  hunter:   { name: $t('sim.BACKGROUNDS.hunter.hill_hunter'), w: 2, desc: $t('sim.BACKGROUNDS.hunter.he_has_stood_in_front_of_a_boar'),
    make: g => { g.stats.agi = Math.min(STAT_CAP, g.stats.agi + 1); if (!g.traits.includes('beastslayer')) g.traits.push('beastslayer'); } },
  pitman:   { name: $t('sim.BACKGROUNDS.pitman.tavern_pit_fighter'), w: 1, price: 1.05, desc: $t('sim.BACKGROUNDS.pitman.he_has_fought_for_coppers_behind'),
    make: g => { g.stats.str = Math.min(STAT_CAP, g.stats.str + 1); if (!g.traits.includes('pitfighter')) g.traits.push('pitfighter'); STATS.forEach(k => { g.pot[k] = Math.max(0.7, g.pot[k] - 0.08); }); g.wins = rint(1, 3); g.xp = g.wins * 5; checkRank(g); while (g.perkPending > 0) { const sp = Object.keys(TRAITS).filter(k => TRAITS[k].good && !TRAITS[k].special && !g.traits.includes(k)); if (sp.length) g.traits.push(pick(sp)); g.perkPending--; } } },
  pirate:   { name: $t('sim.BACKGROUNDS.pirate.off_a_taken_ship'), w: 2, desc: $t('sim.BACKGROUNDS.pirate.a_pirate_pulled_out_of_the_water'),
    make: g => { g.stats.agi = Math.min(STAT_CAP, g.stats.agi + 2); if (!g.traits.includes('travelled')) g.traits.push('travelled'); g.morale = 45; } },
  deserter: { name: $t('sim.BACKGROUNDS.deserter.legion_deserter'), w: 1, price: 0.7, desc: $t('sim.BACKGROUNDS.deserter.he_was_drilled_by_the_best_army'),
    make: g => { g.stats.skl = Math.min(STAT_CAP, g.stats.skl + 2); if (!g.traits.includes('embittered')) g.traits.push('embittered'); g.morale = 40; } },
  gentleman: { name: $t('sim.BACKGROUNDS.gentleman.a_ruined_gentleman'), w: 1, price: 1.15, desc: $t('sim.BACKGROUNDS.gentleman.he_had_a_fencing_master_once_and'),
    make: g => { g.stats.skl = Math.min(STAT_CAP, g.stats.skl + 1); if (!g.traits.includes('showy')) g.traits.push('showy'); g.pot.skl = Math.min(1.4, g.pot.skl + 0.12); g.morale = 55; } },
};
function giveBackground(g) {
  const bag = []; for (const k in BACKGROUNDS) for (let i = 0; i < BACKGROUNDS[k].w; i++) bag.push(k);
  g.bg = pick(bag);
  const B = BACKGROUNDS[g.bg]; if (B.make) B.make(g);
  g.hp = maxHp(g);
}
// What the dealer thinks of your custom. Every man bought or sold through him counts; it never goes down.
// Known to him: he hears you out when you haggle. A good customer: he brings one more man to every market. An old
// friend: he pays six parts in ten for a man instead of five, and will say how far the other house means to bid.
const DEALER_RANKS = [[15, $t('sim.DEALER_RANKS.an_old_friend')], [8, $t('sim.DEALER_RANKS.a_good_customer')], [3, $t('sim.DEALER_RANKS.known_to_him')], [0, $t('sim.DEALER_RANKS.a_stranger')]];
const dealer = () => G.dealer || 0;
const dealerWord = n => DEALER_RANKS.find(x => n >= x[0])[1];
const dealerNext = n => { const up = DEALER_RANKS.slice().reverse().find(x => x[0] > n); return up ? up[0] - n : 0; };
function dealerMove(d) { G.dealer = Math.max(0, dealer() + d); }
const sellPrice = g => Math.round(value(g) * (dealer() >= 15 ? 0.6 : 0.5));

// ---- what the lanista does with his own hand ----
// Each of these is the whole of a rule: it says whether the thing may be done, does it, and writes it in the log. The
// interface adds only its sounds and its screen (ACTIONS in main.js), so whoever plays the game without a page does
// what the player does and no less.
// A man of the school is sold to the dealer, who knows you the better for it. Returns what he paid.
function sellMan(g) {
  const p = sellPrice(g);
  G.denarii += p; G.roster = G.roster.filter(x => x !== g); departed(g, 'sold'); dealerMove(1);
  log($t('sim.sellMan.name_is_sold_for_p_denarii', { name: g.name, p }));
  return p;
}
// Why a man on the block cannot be bought as things stand ('' if he can).
function buyBlock(m) {
  return G.roster.length >= capacity() ? $t('sim.buyBlock.no_cell_free_build_more_barracks') : G.denarii < m.price ? $t('sim.raiseBlock.you_are_v_denarii_short', { v: m.price - G.denarii }) : '';
}
// A man on the block is bought and comes into the school. Says whether he was.
function buyMan(g) {
  if (!g || buyBlock(g)) return false;
  G.denarii -= g.price; addStory(g, $t('sim.buyMan.bought_at_market_for_price', { price: g.price })); delete g.price; delete g.tried; delete g.levy; dealerMove(2);
  G.market = G.market.filter(m => m !== g); G.roster.push(welcome(g));
  log($t('sim.buyMan.name_the_name2_is_bought_at', { name: g.name, name2: CLASSES[g.cls].name }));
  return true;
}
// The wooden sword. A man who has won this many times may be given it for the asking; one who was promised it has it
// when the promise falls due, whatever he has won. He leaves for good, the city hears of it, and every man left in
// the yard is the better for having seen it. Returns the fame of it (whoever gives it says so in the log).
const FREE_WINS = 8, FREE_MORALE = 20, FREE_FRIEND = 10;
const canFree = g => g.wins >= FREE_WINS;
const freeFame = g => 40 + g.wins * 5;
// Keep the names and starting morale for the ceremony. Leaving the school dissolves the bonds.
function freedomWitnesses(g) {
  return G.roster.filter(x => x !== g).map(man => {
    const bond = bondBetween(g, man), friend = !!bond && bond.type === 'friend';
    return { man, friend, before: man.morale, after: clamp(man.morale + FREE_MORALE + (friend ? FREE_FRIEND : 0), 0, 100) };
  });
}
function freeMan(g) {
  const gain = freeFame(g);
  G.roster = G.roster.filter(x => x !== g); departed(g, 'freed');
  G.fame += gain;
  G.roster.forEach(x => { x.morale = clamp(x.morale + FREE_MORALE, 0, 100); });
  return gain;
}
// What a building must have standing before it can be begun ('' if nothing).
const facNeed = k => k === 'eagle' && (G.fac.stables || 0) < 1 ? $t('sim.facNeed.build_the_stables_first_a_bird') : '';
// A building of the school is raised a level. Says whether it was.
function buildUp(k) {
  const l = G.fac[k] || 0;
  if (l >= facMax(k) || G.denarii < FAC_COST[l] || facNeed(k)) return false;
  G.denarii -= FAC_COST[l]; G.fac[k] = l + 1;
  (G.works = G.works || {})[k] = G.day;      // it stands in scaffolding until the week is ended (worksTick in yard.js)
  log($t('sim.buildUp.name_improved_to_level_fac', { name: FACILITIES[k].name, fac: G.fac[k] }), 'gold');
  return true;
}
// One of those looking for a place (G.hires) is taken on, in the place of whoever held the post. Says whether he was.
function hireStaff(h) {
  if (!h || G.denarii < h.fee) return false;
  G.denarii -= h.fee;
  G.staff[h.role] = { name: h.name, skill: h.skill, wage: h.wage, since: G.day };
  G.hires = G.hires.filter(x => x !== h);
  log($t('sim.hireStaff.name_is_taken_on_as_name2', { name: h.name, name2: STAFF_ROLES[h.role].name.toLowerCase() }));
  return true;
}
// Whoever holds a post is sent away: the fee paid for him does not come back. Says whether there was anybody.
function dismissStaff(role) {
  const s = G.staff[role]; if (!s) return false;
  delete G.staff[role];
  log($t('sim.dismissStaff.name_the_name2_is_dismissed', { name: s.name, name2: STAFF_ROLES[role].name.toLowerCase() }));
  return true;
}
// A gift is sent to one of the powers of the town, each dearer than the last. Says whether it was.
function sendGift(k) {
  const c = giftCost(k);
  if (G.denarii < c || G.patrons[k] >= 100) return false;
  G.denarii -= c; G.gifts[k]++; favor(k, 10);
  log($t('sim.sendGift.a_gift_worth_c_denarii_is_sent', { c, name: PATRONS[k].name }));
  return true;
}
// A man on the block can be tried before he is bought: a wooden sword, the dealer's own bruiser, and your doctore
// watching. It shows how quickly he will learn each skill, which a house with no scout cannot otherwise see.
const tryCost = () => 5 + tier() * 5;
function tryMan(m) {
  if (!m || m.tried || G.denarii < tryCost()) return null;
  G.denarii -= tryCost(); m.tried = true;
  const by = STATS.slice().sort((a, b) => m.pot[b] - m.pot[a]), best = by[0], worst = by[by.length - 1];
  const quick = stars(m.pot[best]) >= 4, slow = stars(m.pot[worst]) <= 2, all = STATS.reduce((n, k) => n + m.pot[k], 0) / STATS.length;
  const said = [quick ? $t('sim.tryMan.said.he_takes_to_stat_names_as_if_he', { STAT_NAMES: STAT_NAMES[best].toLowerCase() }) : $t('sim.tryMan.said.there_is_nothing_in_him_that', { STAT_NAMES: STAT_NAMES[best].toLowerCase() })];
  if (slow && worst !== best) said.push($t('sim.tryMan.his_stat_names_will_be_slow_work', { STAT_NAMES: STAT_NAMES[worst].toLowerCase() }));
  said.push(all >= 1.15 ? $t('sim.tryMan.your_doctore_says_buy_him_before') : all >= 0.95 ? $t('sim.tryMan.your_doctore_says_he_will_do') : $t('sim.tryMan.your_doctore_says_he_is_what_he'));
  return { ok: all >= 0.95, text: said.join(' ') };
}
function marketPrice(g) {
  const scout = staffLvl('scout'), B = BACKGROUNDS[g.bg] || BACKGROUNDS.plain;
  return Math.max(5, Math.round((value(g) * rand(1.0, 1.25) * (B.price || 1) + (g.gear && g.gear.weapon ? itemPrice(g.gear.weapon) * 0.6 : 0)) * (scout >= 3 ? 0.9 : 1) / 5) * 5);
}
function genMarket() {
  const t = tier(), scout = staffLvl('scout');
  const kept = (G.market || []).filter(m => m.held);       // a man you paid the dealer to hold stays one more turn
  kept.forEach(m => { m.held = false; m.kept = true; });
  G.market = [];
  for (let i = 0; i < (scout >= 2 ? 5 : 4) + (dealer() >= 8 ? 1 : 0); i++) {
    const order = i === 0 && G.marketOrder && CLASSES[G.marketOrder] ? G.marketOrder : null;        // the kind of man you sent for
    const g = makeGladiator(18 + t * 8 + rint(-3, 6) + (order ? 2 : 0), order ? { cls: order } : null);
    g.gear = emptyGear();
    if (chance(0.3)) g.gear.weapon = makeItem('weapon', clamp(t + rint(0, 1), 0, 6), g.cls);   // some come with their own blade
    giveBackground(g);
    if (order) g.ordered = true;
    g.price = marketPrice(g);
    G.market.push(g);
  }
  G.marketOrder = null;
  if (festToday('triumph')) G.market.forEach(m => { m.price = Math.max(5, round5(m.price * 0.8)); m.spoils = true; });      // the general's prisoners flood the block
  G.market = kept.concat(G.market);
  if (typeof modMarket === 'function') modMarket();      // now and then a man of a mod stands on the block (mods.js)
  // now and then the dealer has one man too good for the block, and sells him to whoever bids highest
  G.auction = null;
  if (G.day > 1 && chance(0.35)) {
    const g = makeGladiator(18 + t * 8 + rint(8, 12)); g.gear = emptyGear();
    g.gear.weapon = makeItem('weapon', clamp(t + 1, 0, 6), g.cls);
    g.bg = pick(['captive', 'fallen', 'veteran']); if (BACKGROUNDS[g.bg].make) BACKGROUNDS[g.bg].make(g); g.hp = maxHp(g);
    const v = Math.round((value(g) + itemPrice(g.gear.weapon) * 0.6) / 5) * 5;
    G.auction = { g, h: pick(G.houses).id, worth: v, cap: Math.round(v * rand(0.95, 1.45) / 5) * 5, done: false, won: false };
  }
}
// What may be done about a man on the block besides buying him.
function haggleChance() { return clamp(0.35 + 0.12 * staffLvl('scout') + G.patrons.guild / 400 + (dealer() >= 3 ? 0.1 : 0), 0.1, 0.85); }
function haggle(m) {
  if (!m || m.haggled) return null;
  m.haggled = true;
  if (chance(haggleChance())) { const was = m.price; m.price = Math.max(5, Math.round(m.price * 0.85 / 5) * 5); return { ok: true, text: $t('sim.haggle.text.the_dealer_swears_you_are', { v: was - m.price }) }; }
  m.price = Math.round(m.price * 1.05 / 5) * 5;
  return { ok: false, text: $t('sim.haggle.text.the_dealer_is_insulted_or_says') };
}
const holdCost = m => Math.max(5, Math.round(m.price * 0.1 / 5) * 5);
function holdMan(m) {
  if (!m || m.held || m.kept || G.denarii < holdCost(m)) return false;
  const c = holdCost(m); G.denarii -= c; m.price -= c; m.held = true;
  return true;
}
const orderCost = () => 20 + tier() * 15;
function orderMan(cls) {
  if (!CLASSES[cls] || G.marketOrder || G.denarii < orderCost()) return false;
  G.denarii -= orderCost(); G.marketOrder = cls;
  log($t('sim.orderMan.the_dealer_is_paid_to_bring_a', { name: CLASSES[cls].name }));
  return true;
}
const auctionBids = A => [1, 1.25, 1.5].map(k => Math.round(A.worth * k / 5) * 5);
function auctionBlock(amount) {
  const A = G.auction;
  if (!A || A.done) return $t('sim.auctionBlock.the_lot_is_sold');
  if (G.roster.length >= capacity()) return $t('sim.buyBlock.no_cell_free_build_more_barracks');
  if (G.denarii < amount) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: amount - G.denarii });
  return '';
}
function auctionBid(amount) {
  const A = G.auction;
  if (auctionBlock(amount)) return null;
  A.done = true; A.bid = amount;
  const g = A.g, H = houseOf(A.h), def = houseDef(A.h);
  if (amount >= A.cap) {
    A.won = true; G.denarii -= amount; dealerMove(2);
    addStory(g, $t('sim.auctionBid.won_at_auction_for_amount', { amount, name: def.name }));
    G.roster.push(welcome(g)); feud(H, 4);
    log($t('sim.auctionBid.name_the_name2_is_won_at_auction', { name: g.name, name2: CLASSES[g.cls].name, amount }), 'gold');
    return { ok: true, text: $t('sim.auctionBid.text.lanista_shakes_his_head_and', { lanista: def.lanista, name: g.name, amount }) };
  }
  g.gear = null; g.weapon = clamp(tier(), 0, 3); g.armor = clamp(tier() - 1, 0, 3);
  g.house = H.id; g.vs = { w: 0, l: 0 }; g.slew = []; g.hp = maxHp(g);
  H.roster.push(g);
  log($t('sim.auctionBid.name_goes_to_name2_at_auction', { name: g.name, name2: def.name }), 'bad');
  return { ok: false, text: $t('sim.auctionBid.text.lanista_tops_you_without_looking', { lanista: def.lanista, name: g.name, name2: def.name, cap: A.cap }) };
}

const ENEMY_BUDGET = [20, 30, 43, 55];
// What the men of the arena the school fights in are worth today. They are the better as its name grows there: worth what
// the arena's men are when it comes to it, and what the next arena's are by the time its fame opens that one, so that a
// school which stays some years at an arena is not left with nobody there to fight. The men of the greatest arena are
// what they are, and so are those of an arena the school is not at.
function rivalBudget(t) {
  const a = ENEMY_BUDGET[t], b = ENEMY_BUDGET[t + 1];
  if (!b || t !== tier()) return a;
  return a + (b - a) * clamp((G.fame - TIERS[t].fame) / (TIERS[t + 1].fame - TIERS[t].fame), 0, 1);
}
const RIVAL_PEAK = 66;        // what the best man of a rival house trains to at the greatest arena: above its other men, below the Emperor's
const FINAL_BUDGET = 72;      // the Emperor's champions: more than any man of the arenas (three times MADE_CAP), now that a skill can be trained past twenty
const ENEMY_PERKS = [0, 1, 1, 2, 3];
// What a bout is worth at each arena. The games are a season apart (GAMES_EVERY), where they were every fifth week, and
// a day of them is worth more: thirteen fifths of the fame, and about three and a half times the purse (what it took,
// played out by tools/autoplay.js, for a careful school to win the campaign about as often as it did).
// (The first three were 240, 475 and 615, when a school was two to four days of games at each of those arenas. It is
// some seven now, and each day of them pays less, so that the campaign is as hard won as it was.)
const PURSE = [215, 330, 500, 800];
// What a contract's pay is reckoned from (jobs.js), and a quest's and a bounty's (wilds.js). It was the purse, until the
// arena came to be open the year round and the purses of the two greater arenas were cut to answer it: the work pays
// what it always paid, whatever the games now pay.
const WORK_BASE = [70, 140, 240, 340];
const FAME = [26, 47, 73, 104];
const DIFF = {
  easy: { name: $t('sim.DIFF.easy.favoured'), stat: 0.85, purse: 0.7, fame: 0.7 },
  even: { name: $t('sim.DIFF.even.even_match'), stat: 1.0, purse: 1.0, fame: 1.0 },
  hard: { name: $t('sim.DIFF.hard.underdog'), stat: 1.18, purse: 1.4, fame: 1.4 },
};

// rival fighters get better gear, perks and spirits in the greater arenas
function makeEnemy(budget, t, o) {
  const g = makeGladiator(budget + rint(-1, 1), {
    cls: o && o.cls,
    weapon: clamp(t + rint(-1, 0), 0, 3), armor: clamp(t + rint(-1, 0), 0, 3),
  });
  const perks = Object.keys(TRAITS).filter(k => TRAITS[k].good && !TRAITS[k].special && !g.traits.includes(k)).sort(() => Math.random() - 0.5);
  g.traits.push(...perks.slice(0, ENEMY_PERKS[t]));
  g.rank = clamp(t, 0, RANKS.length - 1);
  g.morale = 60 + t * 6;
  g.hp = maxHp(g);
  return g;
}

// ---------- rival houses ----------

const houseDef = id => HOUSES.find(h => h.id === id);
const houseOf = id => G.houses.find(h => h.id === id);
const feud = (H, d) => { H.grudge = clamp(H.grudge + d, 0, 100); };
// how a house has fared lately, against anyone: its last five results
const houseForm = (H, r) => { (H.form = H.form || []).push(r); if (H.form.length > 5) H.form.shift(); };

// ---- dealings ----
// Once between each games you may have one dealing with each house: mend the quarrel with a gift, call their champion
// out, buy one of their men from under them, or do them harm in the dark.
const dealCycle = () => Math.floor(G.day / MARKET_EVERY);
const gamesCycle = () => Math.floor(G.day / GAMES_EVERY);      // which games a man is kept from (outUntil)
// A house you have no quarrel with will let your men train against theirs for a fee: a day at what that house does
// best. What each teaches follows its way of fighting.
const SPAR_FEUD = 25, SPAR_STAT = { butchers: 'str', savage: 'str', quick: 'agi', fanatics: 'skl', wealthy: 'skl' };
const sparStat = H => SPAR_STAT[houseDef(H.id).trait] || 'skl';
const houseChampion = H => H.roster.slice().sort((a, b) => statSum(b) - statSum(a))[0] || null;
function dealCost(kind, g) {
  const t = tier();
  return kind === 'gift' ? 40 + t * 40 : kind === 'spar' ? 25 + t * 25 : kind === 'sabotage' ? 60 + t * 50 : kind === 'buy' && g ? Math.round(value(g) * 1.6 / 5) * 5 : 0;
}
// Why a dealing cannot be had just now, or nothing if it can.
function dealBlock(H, kind, g) {
  if (H.dealt === dealCycle()) return $t('sim.dealBlock.you_have_already_dealt_with_this');
  const cost = dealCost(kind, g);
  if (kind === 'gift' && H.grudge <= 0) return $t('sim.dealBlock.there_is_no_quarrel_to_mend');
  if (kind === 'spar') {
    if (H.grudge >= SPAR_FEUD) return $t('sim.dealBlock.there_is_too_much_bad_blood');
    if (!G.roster.some(x => !x.away && x.injury <= 0)) return $t('sim.dealBlock.you_have_nobody_fit_to_send');
  }
  if (kind === 'challenge') {
    if (H.called) return $t('sim.dealBlock.you_have_called_them_out_already');
    if (!G.roster.some(x => !x.away && x.injury <= 0)) return $t('sim.dealBlock.you_have_no_fit_man_to_back_the');
  }
  if (kind === 'buy') {
    if (!g || !H.roster.includes(g)) return $t('sim.dealBlock.he_is_not_theirs_to_sell');
    if (g === houseChampion(H)) return $t('sim.dealBlock.no_house_sells_its_champion');
    if (H.roster.length <= 3) return $t('sim.dealBlock.they_have_too_few_men_to_part');
    if (G.roster.length >= capacity()) return $t('sim.dealBlock.you_have_no_cell_free');
    if ((G.bouts || []).some(b => !b.done && b.enemyIds && b.enemyIds.includes(g.id))) return $t('sim.dealBlock.he_is_on_this_weeks_card');
    if (G.tourney && G.tourney.state !== 'done') return $t('sim.dealBlock.not_while_the_tournament_is');
    if (isWanted(g)) return $t('sim.dealBlock.one_of_your_own_men_has_business');
  }
  if (cost > G.denarii) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: cost - G.denarii });
  return '';
}
// A man of another house becomes one of yours: his kit is turned into pieces, and what tied him to them is cut.
function takeRival(g) {
  const H = g.house && houseOf(g.house), from = H ? houseDef(H.id).name : $t('sim.takeRival.from.another_house');
  if (H) H.roster = H.roster.filter(x => x !== g);
  const w = g.weapon || 0, a = g.armor || 0;
  delete g.house; delete g.vs; delete g.slew; delete g.exYours; delete g.outUntil;
  g.gear = null; welcome(g);
  if (w > 0) g.gear.weapon = makeItem('weapon', clamp(w, 0, 6), g.cls);
  if (a > 0) g.gear[STYLE_KIT[g.cls][0]] = makeItem(STYLE_KIT[g.cls][0], clamp(a, 0, 6));      // (the first piece his style wears)
  g.weapon = 0; g.armor = 0; g.activity = 'rest'; g.foughtDay = -1; g.kills = g.kills || 0; g.fame = g.fame || 0;
  g.xp = Math.max(g.xp || 0, RANKS[g.rank || 0].xp); g.perkPending = 0; g.perkOffer = null;
  g.wish = null; g.lostTo = null; g.promise = null; g.story = []; g.hp = maxHp(g); g.injury = 0; g.fatigue = 0; g.morale = 55;
  G.roster.push(g); addStory(g, $t('sim.takeRival.came_over_from_from', { from }));
  return g;
}
function houseDeal(H, kind, gid) {
  const g = gid ? H.roster.find(x => x.id === gid) : null, why = dealBlock(H, kind, g), def = houseDef(H.id), cost = dealCost(kind, g);
  if (why) return { ok: false, text: why };
  H.dealt = dealCycle();
  if (kind === 'gift') {
    G.denarii -= cost; feud(H, -20);
    log($t('sim.houseDeal.a_gift_to_name_the_feud_eases', { name: def.name }));
    return { ok: true, text: $t('sim.houseDeal.text.wine_and_a_pair_of_good_hounds', { lanista: def.lanista }) };
  }
  if (kind === 'spar') {
    const st = sparStat(H), men = G.roster.filter(x => !x.away && x.injury <= 0); G.denarii -= cost;
    men.forEach(x => { addProg(x, st, 1.5 * x.pot[st]); x.fatigue = clamp(x.fatigue + 15, 0, 100); });
    log($t('sim.houseDeal.your_men_train_a_week_against', { name: def.name }));
    return { ok: true, text: $t('sim.houseDeal.text.lanista_opens_the_yard_to_you', { lanista: def.lanista, v: men.length === 1 ? $t('sim.houseDeal.text.name_comes', { name: men[0].name }) : $t('sim.houseDeal.text.your_men_come'), STAT_NAMES: STAT_NAMES[st].toLowerCase() }) };
  }
  if (kind === 'challenge') {
    H.called = true; feud(H, 10);
    log($t('sim.houseDeal.you_have_called_out_name_their', { name: def.name }), 'gold');
    return { ok: true, text: $t('sim.houseDeal.text.your_herald_reads_it_in_the', { name: def.name }) };
  }
  if (kind === 'buy') {
    G.denarii -= cost; feud(H, 8); takeRival(g);
    log($t('sim.houseDeal.name_is_bought_out_of_name2_for', { name: g.name, name2: def.name, cost }), 'gold');
    return { ok: true, text: $t('sim.houseDeal.text.lanista_takes_the_money_with_a', { lanista: def.lanista, name: g.name }) };
  }
  G.denarii -= cost;                           // sabotage
  if (chance(0.65)) {
    const c = houseChampion(H); H.prestige = Math.max(0, H.prestige - (20 + tier() * 10));
    if (c) c.outUntil = gamesCycle() + 1;
    return { ok: true, text: $t('sim.houseDeal.text.something_in_the_stew_a_cut', { v: c ? $t('sim.houseDeal.text.name_their_best_man_will_not', { name: c.name }) : 'T', name: def.name }) };
  }
  favor('magistrate', -10); feud(H, 25); G.fame = Math.max(0, G.fame - 5);
  log($t('sim.houseDeal.your_man_was_caught_in_name_s', { name: def.name }), 'bad');
  return { ok: false, done: true, text: $t('sim.houseDeal.text.your_man_is_caught_with_his_hand', { name: def.name }) };
}

// ---- the tavern ----
// The Crossed Swords is where the other houses' men drink. Three things are to be had there besides news: a book is kept
// on the bouts the houses fight among themselves, there is a dice game in the corner, and once between games the
// school's own men can be stood a night of it. The book and the dice both keep a little for themselves.
const BOOK_CUT = 0.9, BOOK_STAKES = [10, 25, 50], DICE_STAKES = [5, 15, 40], DICE_THROWS = 3, NIGHT_HEAD = 8;
const tavern = () => G.tavern || (G.tavern = {});
const tavernStake = s => s * (1 + tier());
// The chance the first house's champion beats the second's, when the houses meet each other.
const pairOdds = (A, B) => { const a = houseChampion(A), b = houseChampion(B); return a && b ? clamp(0.5 + (statSum(a) - statSum(b)) * 0.03 + (A.prestige - B.prestige) / 2000, 0.2, 0.8) : 0.5; };
// Who meets whom at the next games: two pairs, drawn as soon as the last games are over, so the town can argue about it.
function drawHouseCard() {
  const order = G.houses.slice().sort(() => Math.random() - 0.5), pairs = [];
  for (let i = 0; i + 1 < order.length; i += 2) pairs.push([order[i].id, order[i + 1].id]);
  G.houseCard = pairs;
}
function houseCard() {
  if (!G.houseCard || !G.houseCard.length || !G.houseCard.every(p => p.every(houseOf))) drawHouseCard();
  return G.houseCard.map(([a, b]) => ({ A: houseOf(a), B: houseOf(b) }));
}
// What the book pays on a house, for each denarius staked and the stake back with it: fair odds, less its tenth.
const bookPrice = p => Math.max(1.1, Math.round(BOOK_CUT / p * 20) / 20);
const bookQuote = (A, B) => { const p = pairOdds(A, B); return { p, a: bookPrice(p), b: bookPrice(1 - p) }; };
function bookBlock(stake) {
  if (tavern().bet) return $t('sim.bookBlock.you_have_already_placed_a_bet');
  if (stake > G.denarii) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: stake - G.denarii });
  return '';
}
function bookBet(hid, stake) {
  const pr = houseCard().find(p => p.A.id === hid || p.B.id === hid);
  if (!pr) return { ok: false, text: $t('sim.bookBet.text.that_house_does_not_fight') };
  const why = bookBlock(stake); if (why) return { ok: false, text: why };
  const q = bookQuote(pr.A, pr.B), mine = pr.A.id === hid, vs = mine ? pr.B : pr.A, price = mine ? q.a : q.b;
  G.denarii -= stake; tavern().bet = { on: hid, vs: vs.id, stake, price };
  log($t('sim.bookBet.stake_denarii_laid_on_name', { stake, name: houseDef(hid).name, name2: houseDef(vs.id).name }));
  return { ok: true, text: $t('sim.bookBet.text.he_scratches_it_into_the_wax', { stake, name: houseDef(hid).name, v: Math.round(stake * price) }) };
}
// A bout between two houses is over (or, with nobody named, the games are): the book pays, keeps, or hands back.
function bookSettle(W, L) {
  const t = tavern(), bet = t.bet; if (!bet) return;
  if (!W) { G.denarii += bet.stake; delete t.bet; t.last = { day: G.day, on: bet.on, vs: bet.vs, stake: bet.stake, pay: bet.stake, off: true }; return; }
  if (!((bet.on === W.id && bet.vs === L.id) || (bet.on === L.id && bet.vs === W.id))) return;
  const win = bet.on === W.id, pay = win ? Math.round(bet.stake * bet.price) : 0;
  G.denarii += pay; delete t.bet;
  t.last = { day: G.day, on: bet.on, vs: bet.vs, stake: bet.stake, pay, win };
  log(win ? $t('sim.bookSettle.name_beat_name2_and_the_book_at', { name: houseDef(W.id).name, name2: houseDef(L.id).name, pay }) : $t('sim.bookSettle.name_lost_to_name2_and_your', { name: houseDef(L.id).name, name2: houseDef(W.id).name, stake: bet.stake }), win ? 'gold' : 'bad');
}
// Dice: three each, the higher throw takes the stake, and a tied throw is the table's. Three sixes is the Venus, and is paid double.
const diceLeft = () => { const t = tavern(); return t.diceDay === G.day ? Math.max(0, DICE_THROWS - (t.dice || 0)) : DICE_THROWS; };
function diceBlock(stake) {
  if (diceLeft() <= 0) return $t('sim.diceBlock.the_table_has_had_enough_of_you');
  if (stake > G.denarii) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: stake - G.denarii });
  return '';
}
function tavernDice(stake) {
  const why = diceBlock(stake); if (why) return { ok: false, text: why };
  const t = tavern(), roll = () => [rint(1, 6), rint(1, 6), rint(1, 6)], sum = a => a[0] + a[1] + a[2];
  if (t.diceDay !== G.day) { t.diceDay = G.day; t.dice = 0; }
  t.dice++;
  const mine = roll(), theirs = roll(), win = sum(mine) > sum(theirs), venus = win && sum(mine) === 18, gain = win ? stake * (venus ? 2 : 1) : -stake;
  G.denarii += gain;
  return { ok: true, mine, theirs, win, venus, tie: sum(mine) === sum(theirs), stake, gain };
}
// A night at the tavern for every fit man at home, once between one games and the next: it lifts them and it tires them,
// and now and then something comes of it.
const nightMen = () => G.roster.filter(g => !g.away && g.injury <= 0);
const nightCost = () => nightMen().length * (NIGHT_HEAD + 4 * tier());
function nightBlock() {
  if (tavern().night === dealCycle()) return $t('sim.nightBlock.they_have_already_had_their');
  if (G.field) return $t('sim.nightBlock.the_school_is_on_the_road');
  if (!nightMen().length) return $t('sim.dealBlock.you_have_nobody_fit_to_send');
  if (nightCost() > G.denarii) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: nightCost() - G.denarii });
  return '';
}
function tavernNight() {
  const why = nightBlock(); if (why) return { ok: false, text: why };
  const men = nightMen().sort(() => Math.random() - 0.5), t = tavern(), r = Math.random();
  G.denarii -= nightCost(); t.night = dealCycle(); t.nightDay = G.day;
  men.forEach(g => { g.morale = clamp(g.morale + 10, 0, 100); g.fatigue = clamp(g.fatigue + 8, 0, 100); });
  let text = $t('sim.tavernNight.text.v_home_after_the_lamps_are_out', { v: men.length === 1 ? $t('sim.houseDeal.text.name_comes', { name: men[0].name }) : $t('sim.tavernNight.text.they_come'), v2: men.length === 1 ? $t('sim.tavernNight.text.he') : $t('sim.tavernNight.text.they') }), kind = 'plain';
  if (r < 0.2 && men.length >= 2) {
    let pair = null; for (let i = 0; i < men.length && !pair; i++) for (let j = i + 1; j < men.length; j++) if (canBond(men[i], men[j])) { pair = [men[i], men[j]]; break; }
    if (pair && makeBond(pair[0], pair[1], 'friend')) { kind = 'friends'; text += ` ${$t('sim.tavernNight.name_and_name2_carried_each', { name: pair[0].name, name2: pair[1].name })}`; }
  } else if (r < 0.4) {
    const hot = hottestHouse(), H = hot && hot.grudge > 0 ? hot : pick(G.houses), g = men[0];
    feud(H, 6); g.injury = Math.max(g.injury, 1); kind = 'brawl';
    text += ` ${$t('sim.tavernNight.there_were_men_of_name_at_the', { name: houseDef(H.id).name, name2: g.name })}`;
    addStory(g, $t('sim.tavernNight.fought_men_of_name_across_a', { name: houseDef(H.id).name }));
  } else if (r < 0.58) {
    men.forEach(g => addProg(g, 'skl', 0.5 * g.pot.skl)); kind = 'veteran';
    text += $t('sim.tavernNight.the_old_man_with_the_wooden');
  }
  log($t('sim.tavernNight.the_men_are_stood_a_night_at_the'));
  return { ok: true, text, kind, men: men.length };
}

function makeRival(H, budget, t) {
  const def = houseDef(H.id);
  // a house speciality is paid for with slightly rawer recruits
  const handicap = def.trait === 'savage' || def.trait === 'fanatics' || def.trait === 'wealthy' ? 0.94 : 1;
  const g = makeEnemy(budget * handicap, t, def.trait === 'quick' ? { cls: pick(['retiarius', 'dimachaerus', 'thraex']) } : null);
  if (def.trait === 'savage' && !g.traits.includes('brute')) g.traits.push('brute');
  if (def.trait === 'fanatics') { if (!g.traits.includes('lionheart')) g.traits.push('lionheart'); g.morale = 90; }
  if (def.trait === 'butchers' && !g.traits.includes('bloodthirsty')) g.traits.push('bloodthirsty');
  if (def.trait === 'wealthy') g.weapon = Math.min(3, g.weapon + 1);
  g.house = H.id; g.vs = { w: 0, l: 0 }; g.slew = [];
  g.wins = rint(0, 2 + t * 2); g.losses = rint(0, 1 + t);
  return g;
}

function initHouses() {
  G.houses = HOUSES.map(h => ({ id: h.id, prestige: h.start, grudge: 0, won: 0, lost: 0, roster: [] }));
  for (const H of G.houses) for (let i = 0; i < 3; i++) H.roster.push(makeRival(H, rivalBudget(tier()) * rand(0.8, 1.0), tier()));
}

function growStats(g, n, cap) {
  const bias = CLASSES[g.cls].bias, bag = [];
  STATS.forEach(k => { for (let i = 0; i < bias[k]; i++) bag.push(k); });
  let guard = 0;
  while (n > 0 && guard++ < 200) { const k = pick(bag); if (g.stats[k] < (cap || MADE_CAP)) { g.stats[k]++; n--; } }
}

// The other houses have fortunes of their own. Now and then, between one games and the next, one of them does something
// the town talks about: buys a champion, falls out with another house, wins the Magistrate's ear, or loses a week to
// fever. It moves their renown, and sometimes the strength of what they put on the sand.
function houseMove() {
  if (!chance(0.4) || G.houses.length < 2) return null;
  const t = tier(), H = pick(G.houses), r = Math.random(); let text;
  if (r < 0.3 && H.roster.length < 5) {
    const g = makeRival(H, rivalBudget(t) * rand(1.05, 1.15), t); g.wins += rint(3, 6); g.rank = Math.max(g.rank || 0, clamp(t, 0, RANKS.length - 1)); H.roster.push(g); H.prestige += 6;
    text = $t('sim.houseMove.has_bought_a_new_man_out_of_a', { name: g.name, name2: CLASSES[g.cls].name, wins: g.wins });
  } else if (r < 0.55) {
    const O = pick(G.houses.filter(x => x !== H)); H.prestige = Math.max(0, H.prestige - 6); O.prestige = Math.max(0, O.prestige - 6);
    text = $t('sim.houseMove.and_name_came_to_blows_in_the', { name: houseDef(O.id).name });
  } else if (r < 0.8) {
    H.prestige += 12;
    text = $t('sim.houseMove.gave_the_magistrate_a_dinner_the');
  } else {
    H.prestige = Math.max(0, H.prestige - 12); const c0 = houseChampion(H), c = c0 && !isWanted(c0) ? c0 : null; if (c) c.outUntil = gamesCycle() + 1;      // a man one of yours has sworn to meet is never kept from the sand by it
    text = $t('sim.houseMove.has_fever_in_its_barracks_and', { v: c ? $t('sim.houseMove.name_their_best_man_will_not', { name: c.name }) : '' });
  }
  const move = { d: G.day, h: H.id, text };
  G.rivalMoves = (G.rivalMoves || []).concat(move).slice(-6);
  return move;
}
// Between games the rival schools train, fight each other and replace their dead.
function houseTick() {
  const t = tier(), target = rivalBudget(t);
  // At the greatest arena the best man of each house does not stop where the rest do: he trains on to RIVAL_PEAK, and
  // may take a skill past twenty, as the best of the player's school will. It is he who holds or contests the
  // championship, and he a feud is settled with.
  const peak = H => (t >= TIERS.length - 1 ? houseChampion(H) : null);
  for (const H of G.houses) H.was = H.prestige;             // where each stood before this games: the table shows who is rising
  // the houses meet each other too: two pairs at each games, and the better champion more often wins
  {
    const news = [];
    for (const { A, B } of houseCard()) {         // as it was posted in the tavern (see below), where money may have been laid on it
      const a = houseChampion(A), b = houseChampion(B);
      if (!a || !b) continue;
      const pA = pairOdds(A, B), W = chance(pA) ? A : B, L = W === A ? B : A;
      bookSettle(W, L);
      const gain = Math.round(houseDef(W.id).rate * 0.6);
      W.prestige += gain; L.prestige = Math.max(0, L.prestige - Math.round(gain * 0.5));
      houseForm(W, 'W'); houseForm(L, 'L');
      news.push({ d: G.day, w: W.id, l: L.id, by: (W === A ? a : b).name });
    }
    G.rivalNews = (G.rivalNews || []).concat(news).slice(-8);
    bookSettle(null, null);                     // a stake on a bout that was never fought is handed back
    drawHouseCard();                            // and who meets whom at the games after is chalked up
  }
  houseMove();
  for (const H of G.houses) {
    const def = houseDef(H.id);
    H.prestige += Math.round(def.rate * 0.9 * rand(0.6, 1.4));
    const best = peak(H);
    for (const g of H.roster.slice()) {
      if (chance(0.5)) {
        if (chance(0.6)) g.wins++;
        else {
          g.losses++;
          if (chance(0.08) && !g.slew.length && !g.exYours && !isWanted(g)) {
            H.roster = H.roster.filter(x => x !== g);
            if (g.wins >= 6 || g.vs.w > 0) log($t('sim.houseTick.name_of_name2_wins_times_a', { name: g.name, name2: def.name, wins: g.wins }));
            continue;
          }
        }
      }
      if (g === best && statSum(g) < RIVAL_PEAK) growStats(g, rint(1, 2), madeCap(RIVAL_PEAK));
      else if (statSum(g) < target) growStats(g, rint(1, 2));
      const spare = Object.keys(TRAITS).filter(k => TRAITS[k].good && !TRAITS[k].special && !g.traits.includes(k)).sort(() => Math.random() - 0.5);
      let need = ENEMY_PERKS[t] - g.traits.filter(k => TRAITS[k].good).length;
      while (need-- > 0 && spare.length) g.traits.push(spare.pop());
      const gear = clamp(t - 1, 0, 3);
      g.weapon = Math.max(g.weapon, gear + (def.trait === 'wealthy' ? 1 : 0), 0); g.armor = Math.max(g.armor, gear);
      g.weapon = Math.min(3, g.weapon);
      g.rank = Math.max(g.rank, clamp(t, 0, RANKS.length - 1));
      g.hp = maxHp(g); g.injury = 0; g.fatigue = 0;
    }
    while (H.roster.length < 4) H.roster.push(makeRival(H, target * rand(0.8, 1.0), t));
  }
}

function pickRivals(H, size, budget, t, booked) {
  const picks = H.roster.filter(g => !booked.has(g.id) && statSum(g) >= budget * 0.88 && statSum(g) <= budget * 1.04)
    .sort((a, b) => Math.abs(statSum(a) - budget) - Math.abs(statSum(b) - budget)).slice(0, size);
  while (picks.length < size) { const g = makeRival(H, budget, t); H.roster.push(g); picks.push(g); }
  picks.forEach(g => booked.add(g.id));
  return picks;
}

// ---------- equipment: items, the armoury and the blacksmith ----------

function emptyGear() { return { weapon: null, head: null, chest: null, legs: null, arms: null, shoulders: null }; }
function makeItem(slot, r, cls) { return { id: ++G.nextId, slot, r, cls: slot === 'weapon' ? cls : null }; }
function itemName(it) { return it.relic ? RELICS[it.relic].name : (it.mw ? $t('sim.itemName.master_wrought_material', { MATERIAL: MATERIAL[it.r].toLowerCase() }) : MATERIAL[it.r]) + ' ' + (it.slot === 'weapon' ? WEAPON_NAMES[it.cls] : SLOT_INFO[it.slot].piece) + (it.fit && FITS[it.fit] ? ', ' + FITS[it.fit].name.toLowerCase() : ''); }
function itemPrice(it) { return Math.round(ITEM_PRICE[it.r] * SLOT_INFO[it.slot].price * (it.relic ? 2 : 1) * (it.fit ? 1.3 : 1) * (it.mw ? 1.25 : 1) / 5) * 5; }
// what the blacksmith charges you; selling back is always half the full price
// A preview on a peg must not draw a new map to ask whether the miller is here. Keep the usual order of the dice in play.
function buyPrice(it, preview = false) { return Math.round(itemPrice(it) * (boon('bargain') ? 0.85 : 1) * (it.pride ? 0.8 : 1) * (G.dynasty && G.dynasty.saga && G.dynasty.saga.steel ? 0.8 : 1) * ((!preview || G.dynasty && G.dynasty.map) && typeof taleEnd === 'function' && taleEnd('widower') === 'smith' ? 0.95 : 1) / 5) * 5; }      // (a little less once the miller is at his bellows: TALES.widower, wilds.js)      // (and House Aquila's armourers sell at cost once the note was sold to the Senator: saga.js)      // and the piece he is proudest of goes for a fifth less, to be seen worn
function fits(it, g) { return it.slot === 'weapon' ? it.cls === g.cls : wears(g.cls, it.slot); }
// Whether a man of that style wears that piece of armour (STYLE_KIT). A beast wears nothing.
const wears = (cls, slot) => !!(STYLE_KIT[cls] && STYLE_KIT[cls].includes(slot));
// What grade of kit stands for each of the levels (1 to 3) that the men of the arenas and the rival houses have for theirs.
// (A grade or two better than the numbers they had once came to, so that the kit a careful school buys with the pay of
// its contracts does not win it every campaign.)
const LEVEL_GRADE = [-1, 3, 5, 6];
const pc = v => Math.round(v * 100) + '%';

// What one piece does, as numbers. Used for combat, tooltips and comparisons.
function itemStats(it) {
  const k = it.r + 1, z = { edge: 0, ward: 0, dodge: 0, block: 0, speed: 0, stunRes: 0, critRes: 0, bleedRes: 0, hamRes: 0, armRes: 0 };
  if (it.slot === 'weapon') { z.edge = WEAPON_EDGE[it.r] + (it.mw ? MASTER_EDGE : 0); if (it.relic) RELICS[it.relic].add(z); if (it.fit && FITS[it.fit]) FITS[it.fit].add(z); return z; }
  z.ward = ARMOR_WARD[it.r] * SLOT_INFO[it.slot].share * (it.mw ? MASTER_ARMOR : 1);
  z.dodge = -0.006;                                           // every piece is weight to carry
  if (it.slot === 'head') { z.stunRes = 0.07 * k; z.critRes = 0.01 * k; }
  if (it.slot === 'chest') { z.stunRes = 0.05 * k; z.critRes = 0.02 * k; }      // (it guards the vitals of the one man with no helmet to do it: STYLE_KIT)
  if (it.slot === 'legs') { z.hamRes = 0.11 * k; z.speed = 0.01 * k; z.dodge = 0; }
  if (it.slot === 'arms') { z.armRes = 0.11 * k; z.block = 0.006 * k; }
  if (it.slot === 'shoulders') { z.bleedRes = 0.11 * k; z.stunRes = 0.04 * k; }      // (the galerus stands up beside his head, where a retiarius has no helmet: STYLE_KIT)
  if (it.relic) RELICS[it.relic].add(z);                       // a piece out of the old stories (wilds.js)
  if (it.fit && FITS[it.fit]) FITS[it.fit].add(z);             // and what the smith has done to it since
  return z;
}
// A master-wrought piece: now and then the work goes better than the smith himself expected. It can come of a
// commission or a reforging, never off the stall, and the better the forge the oftener. Three in a hundred more on every
// blow for a blade; a tenth more protection for armour. It keeps the mark through any reforging after.
const MASTER_EDGE = 0.03, MASTER_ARMOR = 1.1;
const masterChance = how => (how === 'order' ? 0.1 : 0.06) + 0.04 * G.smith.level;
// How many pieces he will reforge between one games and the next: a master armourer has journeymen to do the rough work.
const reforgeLimit = () => (G.smith.level >= 3 ? 2 : 1);
const reforgesDone = () => (G.smith.reforged === dealCycle() ? G.smith.reforgeN || 1 : 0);
// ---- work the smith will do on a piece you own ----
// A fitting: one to a piece, and for good. weapon: whether it is for blades or for armour.
const FITS = {
  weighted:  { name: $t('sim.FITS.weighted.weighted'), weapon: true,  what: $t('sim.FITS.weighted.0_8_damage_a_blow_but_1_less'), add: z => { z.edge += 0.05; z.dodge -= 0.01; } },
  balanced:  { name: $t('sim.FITS.balanced.balanced'), weapon: true,  what: $t('sim.FITS.balanced.2_block_and_1_dodge_it_comes'), add: z => { z.block += 0.02; z.dodge += 0.01; } },
  studded:   { name: $t('sim.FITS.studded.studded'),  weapon: false, what: $t('sim.FITS.studded.takes_a_sixth_more_off_every'), add: z => { z.ward *= 7 / 6; } },
  padded:    { name: $t('sim.FITS.padded.padded'),   weapon: false, what: $t('sim.FITS.padded.stuns_are_10_shorter_and'), add: z => { z.stunRes += 0.1; z.critRes += 0.02; } },
  quick:     { name: $t('sim.FITS.quick.quick'),    weapon: true,  what: $t('sim.FITS.quick.ground_thin_and_light_in_the'), add: z => { z.speed += 0.03; z.edge -= 0.02; } },
  braced:    { name: $t('sim.FITS.braced.braced'),   weapon: false, what: $t('sim.FITS.braced.splints_at_the_joints_15_more'), add: z => { z.hamRes += 0.15; z.armRes += 0.15; } },
  lined:     { name: $t('sim.FITS.lined.lined'),    weapon: false, what: $t('sim.FITS.lined.oiled_leather_inside_bleeding_is'), add: z => { z.bleedRes += 0.2; } },
  lightened: { name: $t('sim.FITS.lightened.lightened'), weapon: false, what: $t('sim.FITS.lightened.costs_no_dodge_to_wear_and_gives'), add: z => { z.dodge = Math.max(z.dodge, 0) + 0.004; z.ward *= 0.9; } },
};
// The best grade this forge can make.
const forgeMax = () => { let m = 0; SMITH_ODDS[G.smith.level].forEach((v, i) => { if (v > 0) m = i; }); return m; };
// A piece of yours, wherever it is: on the racks or on a man.
function findItem(id) {
  const a = G.armoury.find(x => x.id === +id);
  if (a) return { it: a, g: null };
  for (const g of G.roster) for (const k of SLOTS) if (g.gear && g.gear[k] && g.gear[k].id === +id) return { it: g.gear[k], g };
  return null;
}
// Reforging takes a piece up one grade, for less than the difference in price. One piece between games.
function reforgeCost(it) { return it.r >= 6 ? 0 : Math.max(10, Math.round((itemPrice(Object.assign({}, it, { r: it.r + 1 })) - itemPrice(it)) * 0.9 / 5) * 5); }
function reforgeBlock(it) {
  if (it.relic) return $t('sim.reforgeBlock.it_is_one_of_a_kind_no_smith_can');
  if (it.r >= 6) return $t('sim.reforgeBlock.there_is_no_better_steel');
  if (it.r >= forgeMax()) return $t('sim.reforgeBlock.this_forge_can_make_nothing', { RARITY: RARITY[forgeMax()] });
  if (reforgesDone() >= reforgeLimit()) return reforgeLimit() > 1 ? $t('sim.reforgeBlock.he_has_reforged_two_pieces_since') : $t('sim.reforgeBlock.he_has_reforged_one_piece_since');
  if (G.denarii < reforgeCost(it)) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: reforgeCost(it) - G.denarii });
  return '';
}
function reforge(id) {
  const f = findItem(id);
  if (!f || reforgeBlock(f.it)) return false;
  G.denarii -= reforgeCost(f.it); f.it.r++;
  G.smith.reforgeN = reforgesDone() + 1; G.smith.reforged = dealCycle();
  if (!f.it.mw && chance(masterChance('reforge'))) { f.it.mw = true; log($t('sim.reforge.the_steel_took_the_work_better', { itemName: itemName(f.it) }), 'gold'); }
  else log($t('sim.reforge.the_smith_reforges_a_piece', { itemName: itemName(f.it) }), 'gold');
  return true;
}
function fitCost(it) { return Math.max(15, Math.round(ITEM_PRICE[it.r] * SLOT_INFO[it.slot].price * 0.3 / 5) * 5); }
function fitBlock(it, k) {
  const F = FITS[k];
  if (!F || F.weapon !== (it.slot === 'weapon')) return $t('sim.fitBlock.that_fitting_does_not_go_on_this');
  if (it.relic) return $t('sim.fitBlock.it_is_one_of_a_kind_no_smith_can');
  if (it.fit) return $t('sim.fitBlock.it_has_been_worked_on_already');
  if (G.smith.level < 1) return $t('sim.fitBlock.a_village_smith_cannot_do');
  if (G.denarii < fitCost(it)) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: fitCost(it) - G.denarii });
  return '';
}
function fitItem(id, k) {
  const f = findItem(id);
  if (!f || fitBlock(f.it, k)) return false;
  G.denarii -= fitCost(f.it); f.it.fit = k;
  return true;
}
// A fitting can be struck off again, for half what it cost to put on, and another put in its place.
function stripCost(it) { return Math.max(10, Math.round(fitCost(it) / 2 / 5) * 5); }
function stripBlock(it) {
  if (!it.fit) return $t('sim.stripBlock.it_has_no_fitting_to_remove');
  if (G.denarii < stripCost(it)) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: stripCost(it) - G.denarii });
  return '';
}
function stripFit(id) {
  const f = findItem(id);
  if (!f || stripBlock(f.it)) return false;
  G.denarii -= stripCost(f.it); delete f.it.fit;
  return true;
}
// A commission: a piece of the kind you name, at the best grade the forge makes, ready at the next games.
function orderItemCost(slot) { return Math.round(ITEM_PRICE[forgeMax()] * SLOT_INFO[slot].price * 1.2 / 5) * 5; }
function orderItemBlock(slot) {
  if (G.smith.order) return $t('sim.orderItemBlock.he_is_at_work_on_a_commission_of');
  if (G.denarii < orderItemCost(slot)) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: orderItemCost(slot) - G.denarii });
  return '';
}
function orderItem(slot, cls) {
  if (!SLOT_INFO[slot] || (slot === 'weapon' && !CLASSES[cls]) || orderItemBlock(slot)) return false;
  G.denarii -= orderItemCost(slot); G.smith.order = { slot, cls: slot === 'weapon' ? cls : null, r: forgeMax() };
  return true;
}
// Spare pieces that would better nobody you have, and are not the best of their kind on the racks.
function outclassed() {
  const gain = (x, g) => { const cur = g.gear && g.gear[x.slot]; return fits(x, g) && (!cur || itemStats(x).edge + itemStats(x).ward > itemStats(cur).edge + itemStats(cur).ward + 1e-9); };
  return G.armoury.filter(x => !x.relic && !G.roster.some(g => gain(x, g)) && G.armoury.some(y => y !== x && y.slot === x.slot && y.cls === x.cls && (y.r > x.r || (y.r === x.r && y.id < x.id))));
}
function sellOutclassed() {
  const list = outclassed(); let sum = 0;
  for (const x of list) { sum += Math.round(itemPrice(x) / 2); G.armoury = G.armoury.filter(y => y !== x); }
  G.denarii += sum;
  return { n: list.length, sum };
}
function itemEffect(it) {
  const z = itemStats(it);
  const fitted = (it.fit && FITS[it.fit] ? ` ${FITS[it.fit].name}: ${FITS[it.fit].what}` : '') + (it.mw ? (it.slot === 'weapon' ? $t('sim.itemEffect.fitted.master_wrought_master_dmg_of', { MASTER_DMG: pc(MASTER_EDGE) }) : $t('sim.itemEffect.fitted.master_wrought_10_more')) : '');
  if (it.slot === 'weapon') return $t('sim.itemEffect.v_damage_on_every_blow_only_a', { v: pc(z.edge), name: CLASSES[it.cls].name, fitted });
  const bits = [$t('sim.itemEffect.bits.takes_tofixed_damage_off_every', { pc: pc(z.ward) })];
  if (it.slot === 'head') bits.push($t('sim.itemEffect.stuns_are_pc_shorter', { pc: pc(z.stunRes) }), $t('sim.itemEffect.critical_hits_against_him_pc', { pc: pc(z.critRes) }));
  if (it.slot === 'chest') bits.push($t('sim.itemEffect.stuns_are_pc_shorter', { pc: pc(z.stunRes) }), $t('sim.itemEffect.critical_hits_against_him_pc', { pc: pc(z.critRes) }), $t('sim.itemEffect.the_heaviest_protection_of_any'));
  if (it.slot === 'legs') bits.push($t('sim.itemEffect.pc_chance_to_shrug_off_a', { pc: pc(z.hamRes) }), $t('sim.itemEffect.moves_pc_faster', { pc: pc(z.speed) }));
  if (it.slot === 'arms') bits.push($t('sim.itemEffect.pc_chance_to_shrug_off_an_arm', { pc: pc(z.armRes) }), $t('sim.itemEffect.tofixed_block_with_a_shield', { toFixed: (z.block * 100).toFixed(1) }));
  if (it.slot === 'shoulders') bits.push($t('sim.itemEffect.pc_chance_to_shrug_off_a_2', { pc: pc(z.bleedRes) }), $t('sim.itemEffect.stuns_are_pc_shorter', { pc: pc(z.stunRes) }));
  return bits.join('; ') + '.' + (it.relic ? ' ' + RELICS[it.relic].note : '') + fitted;
}

// Everything a fighter's kit adds up to. Rivals and champions have no individual pieces:
// their single weapon and armour level (0 to 3) stands for the whole kit.
function gearStats(g) {
  const s = { edge: 0, ward: 0, dodge: 0, block: 0, speed: 1, stunRes: 0, critRes: 0, bleedRes: 0, hamRes: 0, armRes: 0 };
  if (g.beast) return s;
  if (!g.gear) {
    const w = clamp(g.weapon || 0, 0, 3), a = clamp(g.armor || 0, 0, 3);
    s.edge = w ? WEAPON_EDGE[LEVEL_GRADE[w]] : 0; s.ward = a ? ARMOR_WARD[LEVEL_GRADE[a]] : 0; s.dodge = -g.armor * 0.015;
    s.stunRes = g.armor * 0.08; s.critRes = g.armor * 0.01; s.bleedRes = s.hamRes = s.armRes = g.armor * 0.1;
    return s;
  }
  for (const slot of SLOTS) {
    const it = g.gear[slot];
    if (!it || !fits(it, g)) continue;
    const z = itemStats(it);
    s.edge += z.edge; s.ward += z.ward; s.dodge += z.dodge; s.block += z.block; s.speed += z.speed;
    s.stunRes += z.stunRes; s.critRes += z.critRes; s.bleedRes += z.bleedRes; s.hamRes += z.hamRes; s.armRes += z.armRes;
  }
  { const worn = (STYLE_KIT[g.cls] || []).map(a => g.gear[a]); if (worn.length && worn.every(Boolean)) { s.ward *= worn.every(x => x.r === worn[0].r) ? 1.14 : 1.08; s.full = worn.every(x => x.r === worn[0].r) ? 2 : 1; } }      // a full harness of his style's pieces, and a matched one
  { const fb = staffLvl('faber'); if (fb && G.roster.includes(g)) { if (g.gear.weapon) s.edge += 0.02 * fb; if (ARMOR_SLOTS.some(a => g.gear[a])) s.ward += 0.015 * fb; } }      // the armourer keeps what your men wear
  return s;
}
function gearPower(g) { const s = gearStats(g); return 1 + 0.07 * (s.edge / 0.13) + 0.07 * (s.ward / 0.1); }
// How the kit shows on a man: 0 to 3 for torso, blade and helmet; flags for the smaller pieces. (What each piece is
// made of, for its colours, is asked of slotMat.)
function gearLook(g) {
  if (g.beast) return { armor: 0, weapon: 0, head: 0, legs: false, arms: false, shoulders: false };
  if (!g.gear) { const on = sl => wears(g.cls, sl) && g.armor >= 1; return { armor: on('chest') ? g.armor : 0, weapon: g.weapon, head: on('head') ? g.armor : 0, legs: on('legs'), arms: on('arms'), shoulders: on('shoulders') }; }      // (a man of the arenas wears his style's pieces, at the level of his kit)
  const x = {}; SLOTS.forEach(sl => { x[sl] = g.gear[sl] && fits(g.gear[sl], g) ? g.gear[sl] : null; });      // (only what he can wear is seen on him)
  const t = it => (it ? (it.r <= 1 ? 1 : it.r <= 3 ? 2 : 3) : 0);
  return { armor: t(x.chest), weapon: t(x.weapon), head: t(x.head), legs: !!x.legs, arms: !!x.arms, shoulders: !!x.shoulders };
}
// The material of whatever fills a slot (ITEM_MAT): the item itself (a piece out of the old stories in the metal of its
// picture, RELIC_MAT), or the old numbered tiers rivals still use. Nothing where the slot is empty. His portrait and the man
// on the sand both ask this, and so are of the same stuff.
function slotMat(g, slot, look) {
  if (g.gear) { const it = g.gear[slot]; return it && fits(it, g) ? ITEM_MAT[it.relic && RELIC_MAT[it.relic] !== undefined ? RELIC_MAT[it.relic] : it.r] : null; }
  const t = slot === 'weapon' ? look.weapon : slot === 'head' ? look.head : slot === 'chest' ? look.armor : look[slot] ? 1 : 0;
  return t ? ITEM_MAT[[0, 2, 3, 4][t]] : null;
}

function equip(g, itemId) {
  const it = G.armoury.find(x => x.id === +itemId);
  if (!it || !g.gear || !fits(it, g)) return false;
  G.armoury = G.armoury.filter(x => x !== it);
  if (g.gear[it.slot]) G.armoury.push(g.gear[it.slot]);
  g.gear[it.slot] = it;
  return true;
}
function unequip(g, slot) {
  if (!g.gear || !g.gear[slot]) return false;
  G.armoury.push(g.gear[slot]); g.gear[slot] = null;
  return true;
}
function stripGear(g) {
  if (!g.gear) return;
  for (const slot of SLOTS) if (g.gear[slot]) { G.armoury.push(g.gear[slot]); g.gear[slot] = null; }
}

// The blacksmith's stock changes every games week. A better smith offers more pieces and rarer ones.
function genSmith() {
  const S = G.smith, odds = SMITH_ODDS[S.level];
  if (S.order) { const it = makeItem(S.order.slot, S.order.r, S.order.cls); if (chance(masterChance('order'))) it.mw = true; G.armoury.push(it); log(it.mw ? $t('sim.genSmith.the_smith_has_finished_your', { itemName: itemName(it) }) : $t('sim.genSmith.the_smith_has_finished_your_2', { itemName: itemName(it) }), 'gold'); S.order = null; }
  const styles = G.roster.map(g => g.cls);
  S.stock = [];
  for (let i = 0; i < 4 + S.level; i++) {
    let roll = Math.random() * 100, r = 0;
    while (r < 6 && roll >= odds[r]) { roll -= odds[r]; r++; }
    // and so does what he has, a weapon or a piece of armour, usually suit a style you field
    const slot = chance(0.3) ? 'weapon' : styles.length && chance(0.75) ? pick(STYLE_KIT[pick(styles)]) : pick(ARMOR_SLOTS);
    const cls = slot === 'weapon' ? (styles.length && chance(0.75) ? pick(styles) : pick(Object.keys(CLASSES))) : null;
    S.stock.push(makeItem(slot, r, cls));
  }
  // one piece on the stall is the one he is proudest of: he lets it go cheap to a house whose men will be seen in it
  if (S.stock.length) { const top = Math.max(...S.stock.map(x => x.r)); pick(S.stock.filter(x => x.r === top)).pride = true; }
}
function buyItem(itemId) {
  const it = G.smith.stock.find(x => x.id === +itemId);
  if (!it || G.denarii < buyPrice(it)) return false;
  G.denarii -= buyPrice(it); delete it.pride;
  G.smith.stock = G.smith.stock.filter(x => x !== it);
  G.armoury.push(it);
  return true;
}
function sellItem(itemId) {
  const it = G.armoury.find(x => x.id === +itemId);
  if (!it) return false;
  G.denarii += Math.round(itemPrice(it) / 2);
  G.armoury = G.armoury.filter(x => x !== it);
  return true;
}
function upgradeSmith() {
  const S = G.smith;
  if (S.level >= SMITH_COST.length || G.denarii < SMITH_COST[S.level]) return false;
  G.denarii -= SMITH_COST[S.level]; S.level++;
  log($t('sim.upgradeSmith.the_forge_is_improved_your_smith', { SMITH_NAMES: SMITH_NAMES[S.level].toLowerCase() }), 'gold');
  return true;
}

// ---------- fighter stories: histories, friendships, rivalries, vows ----------

// A wound that will show on his portrait for good. k: cut, deep, claw or arm; p picks where it falls.
function addScar(g, k) {
  if (!g.scars) g.scars = [];
  if (g.scars.length < 7) g.scars.push({ k, p: rint(0, 5) });
}
function addStory(g, t) {
  if (!g.story) g.story = [];
  g.story.push({ d: G.day, t });
  if (g.story.length > 14) g.story.shift();
}
function bondBetween(a, b) { return G.bonds.find(x => (x.a === a.id && x.b === b.id) || (x.a === b.id && x.b === a.id)) || null; }
function bondsOf(g) {
  return G.bonds.filter(x => x.a === g.id || x.b === g.id)
    .map(x => ({ type: x.type, other: byId(x.a === g.id ? x.b : x.a) })).filter(x => x.other);
}
function canBond(a, b) { return a !== b && !bondBetween(a, b) && bondsOf(a).length < 2 && bondsOf(b).length < 2; }
function makeBond(a, b, type) {
  if (!canBond(a, b)) return false;
  G.bonds.push({ a: a.id, b: b.id, type });
  const t = type === 'friend' ? $t('sim.makeBond.t.became_sworn_friends_with') : $t('sim.makeBond.t.began_a_bitter_rivalry_with');
  addStory(a, t + b.name + '.'); addStory(b, t + a.name + '.');
  return true;
}
function unbondedPair() {
  const r = fit().slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (canBond(r[i], r[j])) return [r[i], r[j]];
  return null;
}

// A fighter leaves the ludus. why: 'dead', 'sold', 'freed' or 'deserted'. Those bound to him feel it.
function departed(g, why, killer) {
  if (why !== 'dead') { (G.alumni = G.alumni || []).push({ name: g.name, cls: g.cls, wins: g.wins || 0, kills: g.kills || 0, day: G.day, why }); if (G.alumni.length > 40) G.alumni.shift(); }      // the roll of those who left alive
  stripGear(g);                       // whatever he wore goes back to the armoury
  for (const b of bondsOf(g)) {
    const o = b.other;
    if (b.type === 'friend' && why === 'dead') {
      o.morale = clamp(o.morale - 20, 0, 100);
      addStory(o, $t('sim.departed.mourned_his_friend_name', { name: g.name }));
      if (killer && killer.house && !o.wish) {
        o.wish = { type: 'avenge', hid: killer.house, gid: killer.id, name: killer.name, for: g.name };
        addStory(o, $t('sim.departed.swore_to_kill_name_of_name2', { name: killer.name, name2: houseDef(killer.house).name }));
      }
    } else if (b.type === 'friend' && why === 'deserted') {
      o.morale = clamp(o.morale - 8, 0, 100); addStory(o, $t('sim.departed.woke_to_find_his_friend_name', { name: g.name }));
    } else if (why === 'deserted') {
      /* nobody else misses him */
    } else if (b.type === 'friend' && why === 'sold') {
      o.morale = clamp(o.morale - 12, 0, 100); addStory(o, $t('sim.departed.watched_his_friend_name_sold', { name: g.name }));
    } else if (b.type === 'friend') {
      o.morale = clamp(o.morale + FREE_FRIEND, 0, 100); addStory(o, $t('sim.departed.saw_his_friend_name_walk_free', { name: g.name }));
    } else if (why === 'dead') {
      o.morale = clamp(o.morale - 5, 0, 100); addStory(o, $t('sim.departed.found_the_yard_too_quiet_without', { name: g.name }));
    }
  }
  G.bonds = G.bonds.filter(x => x.a !== g.id && x.b !== g.id);
}

// The rival fighter a man has vowed to face, if that rival still lives.
function wishTarget(g) {
  if (!g.wish) return null;
  const H = houseOf(g.wish.hid);
  return H ? H.roster.find(x => x.id === g.wish.gid) || null : null;
}
const isWanted = rival => G.roster.some(g => g.wish && g.wish.gid === rival.id);

function checkWishes() {
  for (const g of G.roster) {
    if (g.wish && !wishTarget(g)) {
      addStory(g, $t('sim.checkWishes.heard_that_name_died_by_anothers', { name: g.wish.name }));
      g.morale = clamp(g.morale - 5, 0, 100); g.wish = null;
    }
    if (g.lostTo) { const H = houseOf(g.lostTo.hid); if (!H || !H.roster.some(x => x.id === g.lostTo.gid)) g.lostTo = null; }
  }
}

// Called by the arena when a battle is set up.
function applyStories(B) {
  const mine = B.fighters.filter(f => f.team === 0 && !f.g.beast);
  for (const f of mine) {
    for (const o of mine) {
      if (o === f) continue;
      const b = bondBetween(f.g, o.g);
      if (b && b.type === 'friend') f.dmg *= 1.06;
      if (b && b.type === 'rival') f.acc -= 0.03;
    }
    if (f.g.wish) f.hate = B.fighters.find(x => x.team === 1 && x.g.id === f.g.wish.gid) || null;
  }
}

function storyAfterBout(g, f, foes, win, bout, lines) {
  if (win) {
    if (g.wins === 1) addStory(g, $t('sim.storyAfterBout.won_his_first_bout_against_house', { house: bout.house }));
    for (const x of foes) {
      if (x.fate === 'dead' && x.downedBy === f) addStory(g, x.g.beast ? $t('sim.storyAfterBout.killed_a_name_in_the_hunt', { name: x.g.name.toLowerCase() }) : `Slew ${x.g.name} of ${bout.house}.`);
    }
    const t = g.wish && foes.find(x => x.g.id === g.wish.gid);
    if (t) {
      const blood = g.wish.type === 'avenge';
      addStory(g, blood ? `Avenged ${g.wish.for} against ${t.g.name}.` : $t('sim.storyAfterBout.had_his_rematch_with_name_and', { name: t.g.name }));
      lines.push(`<span class="gold"><b>${g.name}</b> ${blood ? $t('sim.storyAfterBout.has_avenged_for', { for: g.wish.for }) : $t('sim.storyAfterBout.has_his_revenge_on_name', { name: t.g.name })}.</span>`);
      g.morale = clamp(g.morale + 25, 0, 100); g.xp += 3; g.wish = null; g.lostTo = null;
    }
  } else {
    const rivals = foes.filter(x => x.g.house);
    const by = f.downedBy && f.downedBy.g.house ? f.downedBy.g : rivals.length === 1 ? rivals[0].g : null;
    if (by && !g.wish) g.lostTo = { hid: by.house, gid: by.id, name: by.name };
    if (f.fate === 'spared' && f.hp <= 0) addStory(g, bout.hunt ? $t('sim.storyAfterBout.mauled_in_the_hunt_and_dragged') : $t('sim.storyAfterBout.struck_down_by_house_and_spared', { house: bout.house }));
    if (g.wish && foes.some(x => x.g.id === g.wish.gid)) { g.morale = clamp(g.morale - 10, 0, 100); addStory(g, $t('sim.storyAfterBout.failed_against_name_again', { name: g.wish.name })); }
  }
}

// ---------- festivals: hunts, great melees, funeral games, the tournament ----------

const round5 = v => Math.round(v / 5) * 5;

// The festival to come, and the two after it: the town knows its calendar. A festival is every second games week (which is
// every twenty-sixth week while the arena is open, and none at all while it is shut for building), and every other one the tournament.
const FEST_GAMES = FESTIVAL_EVERY / GAMES_EVERY;
function festType(day, prev) {
  if (gamesNo(day) % (FEST_GAMES * 2) === 0) return 'tourney';
  if (gamesNo(day) === FEST_GAMES) return 'hunt';
  return pick(['hunt', 'melee', 'funeral', 'triumph', 'saturnalia', 'mars'].filter(k => k !== prev));
}
function scheduleFestival() {
  const no = Math.floor(gamesNo(G.day) / FEST_GAMES) * FEST_GAMES + FEST_GAMES, day = gamesDayNo(no);
  let q = (G.festQueue || []).filter(x => x.day >= day);
  if (q.length && (q[0].day !== day || q.some((x, i) => x.day !== gamesDayNo(no + i * FEST_GAMES)))) q = [];      // (a calendar from before the arena kept its months is drawn up afresh)
  for (let n = q.length; n < 3; n++) {
    const d = gamesDayNo(no + n * FEST_GAMES), before = q.filter(x => x.type !== 'tourney').slice(-1)[0];
    q.push({ day: d, type: festType(d, before ? before.type : G.festival && G.festival.type) });
  }
  G.festival = { day, type: q[0].type };
  G.festQueue = q.slice(1);
}
// Is this festival being held this week?
const festToday = type => !!G.festival && G.festival.day === G.day && (G.festival.shown || G.festival.type) === type;
// Festival crowns won, of every kind.
const trophies = () => Object.values(G.trophies || {}).reduce((a, b) => a + b, 0);
const trophyBonus = () => Math.min(10, trophies()) * 0.02;
// Put your name on the festival: it costs, the Magistrate notices, and your men's festival bouts earn more fame.
function sponsorCost() { return round5(PURSE[tier()] * 1.5); }
function sponsorBlock() {
  const F = G.festival;
  if (!F || F.day < G.day) return $t('sim.sponsorBlock.there_is_no_festival_to_sponsor');
  if (F.sponsor) return $t('sim.sponsorBlock.your_name_is_on_it_already');
  if (F.day - G.day > 5) return $t('sim.sponsorBlock.it_cannot_be_sponsored_yet_come');
  if (F.day === G.day && (G.bouts || []).some(b => b.done)) return $t('sim.sponsorBlock.the_games_have_begun');
  if (G.denarii < sponsorCost()) return $t('sim.raiseBlock.you_are_v_denarii_short', { v: sponsorCost() - G.denarii });
  return '';
}
function sponsorFestival() {
  if (sponsorBlock()) return false;
  G.denarii -= sponsorCost(); G.festival.sponsor = true; favor('magistrate', 5);
  log($t('sim.sponsorFestival.your_name_is_painted_on_the', { name: FESTIVALS[G.festival.type].name }), 'gold');
  return true;
}
// How many of the festival's bouts must be won for its crown, as the card stands.
function crownNeed() {
  const F = G.festival; if (!F) return 0;
  const type = F.shown || F.type;
  if (type === 'tourney') return 0;
  const n = (G.bouts || []).filter(b => b.fest).length;
  return Math.min(FEST_CROWN[type] || 1, n || FEST_CROWN[type] || 1);
}
// Victor of the festival: a purse, a trophy for the house, and a little more fame from every bout after.
function crownFestival(lines) {
  const F = G.festival, type = F.shown || F.type;
  if (F.crowned) return 0;
  F.crowned = true;
  G.trophies = G.trophies || {}; G.trophies[type] = (G.trophies[type] || 0) + 1;
  const bonus = round5(PURSE[tier()] * 0.8 * (F.sponsor ? 1.5 : 1));
  G.denarii += bonus; favor('magistrate', 4);
  lines.push(`<span class="gold">${$t('sim.crownFestival.your_school_is_named_victor_of', { name: FESTIVALS[type].name, bonus })}</span>`);
  log($t('sim.crownFestival.your_school_is_crowned_victor_of', { name: FESTIVALS[type].name }), 'gold');
  return bonus;
}

// A beast may be greater than any man of the arenas, as the Emperor's own are, but only so far (BEAST_CAP): the great
// beasts of the far country, and nothing nearer.
const BEAST_CAP = 72;
function makeBeast(kind, budget) {
  const b = BEASTS[kind], stats = { str: 2, agi: 2, skl: 2 }, bag = [];
  STATS.forEach(k => { for (let i = 0; i < b.bias[k]; i++) bag.push(k); });
  const sum = Math.min(BEAST_CAP, Math.round(budget * b.budget)), top = madeCap(sum);
  let pts = Math.max(0, sum - 6), guard = 0;
  while (pts > 0 && guard++ < 2000) { const k = pick(bag); if (stats[k] < top) { stats[k]++; pts--; } }
  const g = {
    id: ++G.nextId, name: b.name, origin: $t('sim.makeBeast.g.the_wilds'), cls: kind, beast: true, stats, traits: [],
    hp: 0, fatigue: 0, morale: 60, injury: 0, weapon: 0, armor: 0,
    wins: 0, losses: 0, kills: 0, fame: 0, look: { skin: '#000000', hair: '#000000' },
  };
  g.hp = maxHp(g);
  return g;
}

function addFestival(t, bouts, booked) {
  let type = G.festival.type;
  if ((type === 'melee' || type === 'funeral' || type === 'triumph') && t < 1) type = 'hunt';   // the village pits can only afford animals
  G.festival.shown = type;
  const B0 = rivalBudget(t), fav = 1 + G.patrons.magistrate * 0.003;
  if (type === 'hunt') {
    const hunts = [['easy', ['boar']], ['even', ['lion']], ['hard', ['bear']]];
    if (t >= 1) hunts.push(['even', ['wolf', 'wolf', 'wolf']]);
    if (t >= 2) hunts.push(['hard', ['lion', 'bear']]);
    for (const [diff, kinds] of hunts) {
      const size = kinds.length > 1 ? 2 : 1, D = DIFF[diff];
      bouts.push({
        id: ++G.nextId, size, diff, death: false, done: false, hunt: true, fest: true, house: $t('sim.addFestival.house.the_beast_masters'),
        enemies: kinds.map(k => makeBeast(k, B0)),
        purse: round5(PURSE[t] * D.purse * Math.pow(size, 0.7) * fav),
        fame: Math.round(FAME[t] * D.fame * Math.pow(size, 0.5) * 1.4),
      });
    }
  } else if (type === 'melee') {
    const size = t >= 2 ? 5 : 4, H = pick(G.houses);
    const foes = pickRivals(H, size, B0 * 0.95, t, booked);
    bouts.push({
      id: ++G.nextId, size, diff: 'even', death: false, done: false, melee: true, fest: true, houseId: H.id, house: houseDef(H.id).name,
      enemyIds: foes.map(g => g.id), purse: round5(PURSE[t] * Math.pow(size, 0.7) * 1.3 * fav), fame: Math.round(FAME[t] * Math.pow(size, 0.5) * 1.5),
    });
  } else if (type === 'funeral') {
    for (const b of bouts) {
      if (b.grudge) continue;
      b.death = true; b.funeral = true; b.fest = true; b.purse = round5(b.purse * 1.6); b.fame = Math.round(b.fame * 1.3);
    }
  } else if (type === 'triumph') {
    // prisoners of war, armed and told that the last of them standing may live
    for (const [diff, n] of [['easy', 1], ['even', 1], ['hard', 2]]) {
      const D = DIFF[diff];
      bouts.push({
        id: ++G.nextId, size: n, diff, death: true, done: false, captive: true, fest: true, house: $t('sim.addFestival.house.the_captives_of_the_legion'),
        enemies: Array.from({ length: n }, () => makeEnemy(B0 * D.stat, t)),
        purse: round5(PURSE[t] * D.purse * Math.pow(n, 0.7) * 1.5 * fav), fame: Math.round(FAME[t] * D.fame * Math.pow(n, 0.5) * 1.4),
      });
    }
  } else if (type === 'saturnalia') {
    for (const b of bouts) {
      if (b.grudge || b.final) continue;
      b.death = false; b.fest = true; b.saturn = true; b.fame = Math.round(b.fame * 1.4);
    }
    G.roster.forEach(g => { g.morale = clamp(g.morale + 10, 0, 100); });
  } else if (type === 'mars') {
    // one duel for each way of fighting, and only men who fight that way may enter it
    for (const st of STATS) {
      const H = pick(G.houses), foes = pickRivals(H, 1, B0, t, booked);
      bouts.push({
        id: ++G.nextId, size: 1, diff: 'even', death: false, done: false, style: st, fest: true, houseId: H.id, house: houseDef(H.id).name, enemyIds: foes.map(g => g.id),
        purse: round5(PURSE[t] * 1.5 * fav), fame: Math.round(FAME[t] * 1.6),
      });
    }
  } else if (type === 'tourney') genTourney(t, booked);
}

// --- the Laurel Tournament: eight fighters, single elimination, all in one day ---

const tRival = e => { const H = e && e.hid && houseOf(e.hid); return H ? H.roster.find(g => g.id === e.gid) : null; };
function tourneyPrize(T, r) { return { purse: round5(PURSE[T.t] * [0.8, 1.5, 4][r]), fame: Math.round(FAME[T.t] * [1, 1.5, 5][r]) }; }

function genTourney(t, booked) {
  const pool = [];
  for (const H of G.houses) H.roster.filter(g => !booked.has(g.id)).forEach(g => pool.push({ hid: H.id, g }));
  pool.sort((a, b) => power(b.g) - power(a.g));
  const picks = [], per = {};
  for (const e of pool) {
    if (picks.length >= 7) break;
    if ((per[e.hid] || 0) >= 2) continue;
    per[e.hid] = (per[e.hid] || 0) + 1; picks.push(e);
  }
  while (picks.length < 7) { const H = pick(G.houses), g = makeRival(H, rivalBudget(t), t); H.roster.push(g); picks.push({ hid: H.id, g }); }
  picks.forEach(e => booked.add(e.g.id));
  G.tourney = {
    day: G.day, t, fee: round5(PURSE[t] * 0.5), state: 'open', round: 0, entrant: null, bout: null, log: [], rounds: [], bet: null,
    field: picks.map(e => ({ hid: e.hid, gid: e.g.id, name: e.g.name })), alive: null,
  };
}

// The draw as it would stand: strongest first in the field, the favourite in the far half from your man.
function tourneyDraw(T) { const f = T.field; return [{ you: true }, f[6], f[3], f[4], f[1], f[5], f[2], f[0]]; }
const tSnap = e => e.you ? { you: true } : { hid: e.hid, gid: e.gid, name: e.name };
const tKey = e => e.you ? 'you' : String(e.gid);
// What the bookmakers think of each man's chance of the laurel, and what they pay on him.
function tourneyOdds(T) {
  const me = T.entrant ? byId(T.entrant) : null, list = T.field.map(e => ({ key: tKey(e), name: e.name, g: tRival(e) })).filter(x => x.g);
  if (me) list.push({ key: 'you', name: me.name, g: me });
  const sum = list.reduce((n, x) => n + Math.pow(power(x.g), 4), 0) || 1, out = {};
  for (const x of list) { const pr = Math.pow(power(x.g), 4) / sum; out[x.key] = { name: x.name, p: pr, pay: Math.round(clamp(0.8 / pr, 1.3, 20) * 10) / 10 }; }
  return out;
}
// One bet on who takes the laurel, laid before the first round is fought.
function tourneyBetBlock(key, stake) {
  const T = G.tourney;
  if (!T || T.state === 'done') return $t('sim.tourneyBetBlock.the_lists_are_closed');
  if (T.bet) return $t('sim.tourneyBetBlock.you_have_laid_your_bet');
  if (T.round > 0) return $t('sim.tourneyBetBlock.the_bookmakers_took_their_last');
  if (!tourneyOdds(T)[key]) return key === 'you' ? $t('sim.tourneyBetBlock.enter_a_man_first') : $t('sim.tourneyBetBlock.he_is_not_in_the_lists');
  if (!(stake > 0) || G.denarii < stake) return $t('sim.tourneyBetBlock.you_have_not_the_coin');
  return '';
}
function tourneyBet(key, stake) {
  key = String(key); stake = +stake;
  if (tourneyBetBlock(key, stake)) return false;
  const o = tourneyOdds(G.tourney)[key];
  G.denarii -= stake; G.tourney.bet = { key, name: o.name, stake, pay: o.pay };
  return true;
}
function settleTourneyBet(winnerKey) {
  const T = G.tourney, b = T && T.bet;
  if (!b || b.settled) return;
  b.settled = true; b.won = b.key === String(winnerKey);
  if (b.won) { b.gain = Math.round(b.stake * b.pay); G.denarii += b.gain; }
  const line = b.won ? $t('sim.settleTourneyBet.line.your_bet_on_name_comes_home_gain', { name: b.name, gain: b.gain }) : $t('sim.settleTourneyBet.line.your_stake_denarii_on_name_are', { stake: b.stake, name: b.name });
  T.log.push(line); log(line, b.won ? 'gold' : 'bad');
}
function laurelWon(name, hid, gid) { (G.laurels = G.laurels || []).push({ day: G.day, name, hid: hid || null, gid: gid || null }); if (G.laurels.length > 12) G.laurels.shift(); }
// Between rounds there is time for one thing.
const TENDS = {
  surgeon: { name: $t('sim.TENDS.surgeon.the_surgeon'), what: $t('sim.TENDS.surgeon.he_is_stitched_and_bound_a') },
  whet:    { name: $t('sim.TENDS.whet.the_armourer'), what: $t('sim.TENDS.whet.his_blade_is_ground_and_his') },
  wine:    { name: $t('sim.TENDS.wine.wine_and_a_word'), what: $t('sim.TENDS.wine.you_sit_with_him_his_morale') },
};
function tendBlock() {
  const T = G.tourney;
  return !T || T.state !== 'running' || !T.bout || T.round === 0 ? $t('sim.tendBlock.there_is_nothing_to_tend') : T.tended ? $t('sim.tendBlock.there_was_time_for_one_thing_and') : '';
}
function tendChampion(kind) {
  const T = G.tourney, g = T && byId(T.entrant);
  if (tendBlock() || !g || !TENDS[kind]) return false;
  if (kind === 'surgeon') g.hp = Math.min(maxHp(g), g.hp + (maxHp(g) - g.hp) * 0.3);
  if (kind === 'whet') g.whet = true;
  if (kind === 'wine') { g.morale = clamp(g.morale + 30, 0, 100); g.fatigue = clamp(g.fatigue - 30, 0, 100); }
  T.tended = kind;
  return true;
}
// Watch from the stands: the tournament is fought out without a man of yours in it.
function watchTourney() {
  const T = G.tourney;
  if (!T || T.state !== 'open') return false;
  finishTourneyOffscreen();
  return true;
}

function enterTourney(gid) {
  const T = G.tourney, g = byId(gid);
  if (!T || T.state !== 'open' || !g || !canFight(g) || G.denarii < T.fee) return false;
  G.denarii -= T.fee; T.entrant = g.id; T.state = 'running';
  g.foughtDay = G.day;                     // he is kept out of the ordinary bouts
  tFresh(T);
  T.alive = tourneyDraw(T); T.rounds = [T.alive.map(tSnap)];
  log($t('sim.enterTourney.name_is_entered_in_the_laurel', { name: g.name }), 'gold');
  nextTourneyBout();
  save();
  return true;
}

function nextTourneyBout() {
  const T = G.tourney, opp = T.alive[1], pz = tourneyPrize(T, T.round);
  T.bout = {
    id: ++G.nextId, size: 1, diff: 'even', death: false, done: false, tourney: true, round: T.round,
    houseId: opp.hid, house: houseDef(opp.hid).name, enemyIds: [opp.gid], purse: pz.purse, fame: pz.fame,
  };
}

// A man in the lists carries what each round cost him into the next, as yours does. How much of himself he has left:
const tHealth = g => g ? clamp(g.hp / maxHp(g), 0, 1) : 1;
// what he is worth in a fight as he stands: a hurt, tired man is less than his name
const tPower = g => power(g) * (0.55 + 0.45 * tHealth(g)) * (1 - clamp(g.fatigue || 0, 0, 100) / 400);
// What winning cost him. The nearer the other man was to his match, the more of him it took; nobody wins a round
// of the Laurel without a mark, and nobody who won it was carried out.
function tWear(g, foePower) {
  if (!g) return;
  const share = foePower / (tPower(g) + foePower), took = clamp(share * rand(0.7, 1.5), 0.08, 0.8) * maxHp(g);
  g.hp = Math.max(Math.round(maxHp(g) * 0.12), Math.round(g.hp - took));
  g.fatigue = clamp((g.fatigue || 0) + 18 + share * 20, 0, 100);
}
// Between rounds every house does for its man what you do for yours: wine and a bandage (35% of what he has lost
// comes back), and time for one thing more, the surgeon if he is hurt and a rest if he is not.
function tMend(g) {
  if (!g) return;
  const mh = maxHp(g);
  g.hp = Math.min(mh, Math.round(g.hp + (mh - g.hp) * 0.35));
  if (g.hp < mh * 0.8) g.hp = Math.min(mh, Math.round(g.hp + (mh - g.hp) * 0.3)); else g.fatigue = clamp((g.fatigue || 0) - 30, 0, 100);
}
// Everybody comes to the first round whole.
function tFresh(T) { for (const e of T.field) { const g = tRival(e); if (g) { g.hp = maxHp(g); g.fatigue = 0; } } }
function simMatch(a, b) {
  const ga = tRival(a), gb = tRival(b);
  if (!ga) return b;
  if (!gb) return a;
  const ea = tPower(ga), eb = tPower(gb), pa = Math.pow(ea, 4), pb = Math.pow(eb, 4);
  const aWins = Math.random() < pa / (pa + pb);
  (aWins ? ga : gb).wins++; (aWins ? gb : ga).losses++;
  tWear(aWins ? ga : gb, aWins ? eb : ea);
  return aWins ? a : b;
}

function advanceTourney(win, lines) {
  const T = G.tourney, me = byId(T.entrant), rn = ROUND_NAMES[T.round];
  const next = [win ? { you: true } : T.alive[1]];
  if (!win) tWear(tRival(T.alive[1]), me ? power(me) : 0);      // the man who beat yours did not do it for nothing
  for (let i = 2; i + 1 < T.alive.length; i += 2) next.push(simMatch(T.alive[i], T.alive[i + 1]));
  if (next.length > 1) for (const e of next) if (!e.you) tMend(tRival(e));      // and then the same short rest for every man still in it
  const others = next.slice(1).map(e => e.name).join(', ');
  T.log.push(`${rn}: ${!win ? $t('sim.advanceTourney.your_man_is_out') : next.length === 1 ? $t('sim.advanceTourney.your_man_wins_it') : $t('sim.advanceTourney.your_man_goes_through')}${others ? $t('sim.advanceTourney.also_through_others', { others }) : ''}.`);
  T.alive = next; T.round++; T.bout = null; T.tended = false;
  (T.rounds = T.rounds || []).push(next.map(tSnap));
  if (me) delete me.whet;
  if (!win) { finishTourneyOffscreen(); return; }
  if (next.length === 1) {
    T.state = 'done'; T.champion = 'you';
    if (me && !me.traits.includes('laureate')) me.traits.push('laureate');
    if (me) addStory(me, $t('sim.advanceTourney.won_the_laurel_tournament'));
    favor('magistrate', 10);
    lines.push(`<span class="gold">${$t('sim.advanceTourney.v_wins_the_laurel_tournament_and', { v: me ? me.name : $t('sim.advanceTourney.your_man') })}</span>`);
    if (G.festival && G.festival.day === G.day) crownFestival(lines);
    log($t('sim.advanceTourney.v_wins_the_laurel_tournament', { v: me ? me.name : $t('sim.advanceTourney.your_man') }), 'gold');
    laurelWon(me ? me.name : $t('sim.advanceTourney.your_man'), null, me ? me.id : null); settleTourneyBet('you');
    return;
  }
  if (me) { me.hp = Math.min(maxHp(me), me.hp + (maxHp(me) - me.hp) * 0.35); me.injury = 0; }   // a little wine and a bandage between rounds
  nextTourneyBout();
  { const og = tRival(T.alive[1]), hl = Math.round(tHealth(og) * 100); if (og) { T.log.push($t('sim.advanceTourney.name_comes_to_the_round_names_v', { name: T.alive[1].name, ROUND_NAMES: ROUND_NAMES[T.round].toLowerCase(), v: hl >= 95 ? $t('sim.advanceTourney.almost_untouched') : hl >= 75 ? $t('sim.advanceTourney.marked_but_strong') : hl >= 50 ? $t('sim.advanceTourney.carrying_wounds') : $t('sim.advanceTourney.badly_hurt'), hl })); lines.push(`${$t('sim.advanceTourney.your_man_meets_name_next_who_is', { name: T.alive[1].name, v: hl >= 95 ? $t('sim.advanceTourney.almost_untouched') : hl >= 75 ? $t('sim.advanceTourney.marked_but_strong') : hl >= 50 ? $t('sim.advanceTourney.carrying_wounds') : $t('sim.advanceTourney.badly_hurt'), hl })}`); } }
}

// Plays out whatever is left of the tournament without the player.
function finishTourneyOffscreen() {
  const T = G.tourney;
  if (!T.alive) tFresh(T);
  let alive = (T.alive || T.field).filter(e => !e.you);
  T.rounds = T.rounds || [];
  if (!T.rounds.length) T.rounds.push(alive.map(tSnap));
  while (alive.length > 1) {
    const nx = [];
    for (let i = 0; i + 1 < alive.length; i += 2) nx.push(simMatch(alive[i], alive[i + 1]));
    if (alive.length % 2) nx.push(alive[alive.length - 1]);
    alive = nx; T.rounds.push(alive.map(tSnap));
    if (alive.length > 1) alive.forEach(e => tMend(tRival(e)));
  }
  const c = alive[0];
  T.state = 'done'; T.bout = null; T.champion = c.name; T.championHouse = c.hid; T.championGid = c.gid;
  laurelWon(c.name, c.hid, c.gid); settleTourneyBet(c.gid);
  houseOf(c.hid).prestige += 25;
  T.log.push($t('sim.finishTourneyOffscreen.name_of_name2_takes_the_laurel', { name: c.name, name2: houseDef(c.hid).name }));
  log($t('sim.finishTourneyOffscreen.name_of_name2_wins_the_laurel', { name: c.name, name2: houseDef(c.hid).name }), 'gold');
}

// ---------- the arena: the championship, wagers, stakes, the day's laurels ----------
// Who may be sent to this bout: some are for novices only, and a title is defended by the man who holds it.
// What the bout is called on the card.
const boutTitle = b => b.final ? $t('sim.boutTitle.the_emperors_games') : b.visit ? $t('sim.boutTitle.visitors_name', { name: DIFF[b.diff].name }) : b.captive ? $t('sim.boutTitle.captives_name', { name: DIFF[b.diff].name }) : b.style ? $t('sim.boutTitle.games_of_mars_stat_names', { STAT_NAMES: STAT_NAMES[b.style] }) : b.defence ? $t('sim.boutTitle.title_defence') : b.title ? $t('sim.boutTitle.the_championship') : b.novice ? $t('sim.boutTitle.novices_duel') : b.grudge ? $t('sim.boutTitle.grudge_match') : b.called ? $t('sim.boutTitle.your_challenge') : b.vow ? $t('sim.boutTitle.a_vow_to_settle') : b.hunt ? $t('sim.boutTitle.beast_hunt_name', { name: DIFF[b.diff].name }) : b.melee ? $t('sim.boutTitle.the_great_melee')
  : [$t('sim.boutTitle.duel'), $t('sim.boutTitle.pairs'), $t('sim.boutTitle.melee'), $t('sim.boutTitle.melee'), $t('sim.boutTitle.melee')][b.size - 1] + ' &middot; ' + DIFF[b.diff].name;

// The men who give the best chance in this bout, of those fit to fight this week and not spoken for: every team is tried.
// Where two teams stand within a hair of each other, the lighter one goes, and the better men are kept for elsewhere.
// (book: what each man weighs, kept for as long as the search lasts: the same few men are weighed in hundreds of teams.
// A search of several bouts hands the one book to each: cardPlan.)
function bestTeamOf(b, taken, book) {
  const avail = G.roster.filter(g => boutFit(b, g) && !(taken && taken.includes(g.id))), foes = boutEnemies(b);
  if (avail.length < b.size) return null;
  book = book || new Map();
  for (const g of avail.concat(foes)) if (!book.has(g)) book.set(g, oddsWeight(g));
  const all = [];
  const go = (from, team) => {
    if (team.length === b.size) { all.push({ men: team.slice(), p: winOdds(team, foes, book).p }); return; }
    for (let k = from; k < avail.length; k++) { team.push(avail[k]); go(k + 1, team); team.pop(); }
  };
  go(0, []);
  let best = all[0];
  for (const t of all) if (t.p > best.p) best = t;
  if (taken) {
    const wt = t => t.men.reduce((n, g) => n + book.get(g).pw, 0);
    const top = best.p;
    for (const t of all) if (t.p >= top - 0.02 && wt(t) < wt(best)) best = t;
  }
  return best;
}
// A whole card, filled: the hardest bouts get first call on the men, nobody is sent twice,
// and a bout the school would most likely lose is left for the master to judge.
const CARD_FLOOR = 0.3;
function cardPlan() {
  const left = (G.bouts || []).filter(b => !b.done), book = new Map();
  const might = new Map(left.map(b => [b, boutEnemies(b).reduce((n, e) => n + power(e), 0)])), foeMight = b => might.get(b);
  const first = (x, y) => (y.defence ? 1 : 0) - (x.defence ? 1 : 0) || ((y.novice || y.style ? 1 : 0) - (x.novice || x.style ? 1 : 0));
  const tryOrder = by => {
    const taken = [], plan = {}, skipped = []; let worth = 0;
    for (const b of left.slice().sort((x, y) => first(x, y) || by(x, y))) {
      const t = bestTeamOf(b, taken, book);
      if (!t || (t.p < CARD_FLOOR && !b.defence)) { skipped.push(b.id); continue; }
      plan[b.id] = t.men.map(g => g.id); t.men.forEach(g => taken.push(g.id));
      worth += t.p * (b.purse + b.fame * 5) - (1 - t.p) * (b.death || b.hunt ? b.purse : 0);
    }
    return { plan, skipped, worth };
  };
  // three ways of dealing the men out, and whichever promises the most is kept
  const tries = [tryOrder((x, y) => foeMight(y) - foeMight(x)), tryOrder((x, y) => foeMight(x) - foeMight(y)), tryOrder((x, y) => y.purse + y.fame * 5 - x.purse - x.fame * 5)];
  return tries.reduce((best, t) => t.worth > best.worth + 1e-9 ? t : best);
}
// What the games week came to, kept once the arena empties.
function closeCard() {
  const fought = (G.bouts || []).filter(b => b.res);
  if (!G.bouts || !G.bouts.length) return;
  const rows = fought.map(b => Object.assign({ t: boutTitle(b), house: b.house, houseId: b.houseId || b.visitId || null, death: !!(b.death || b.hunt) }, b.res));
  (G.cardLog = G.cardLog || []).unshift({ day: G.day, arena: TIERS[tier()].name, rows, passed: G.bouts.length - fought.length, away: !!G.field });
  if (G.cardLog.length > 6) G.cardLog.length = 6;
}
const cardSum = rows => rows.reduce((s, r) => { s.w += r.win ? 1 : 0; s.l += r.win ? 0 : 1; s.purse += r.purse; s.fame += r.fame; s.bet += r.bet || 0; s.dead += (r.dead || []).length; return s; }, { w: 0, l: 0, purse: 0, fame: 0, bet: 0, dead: 0 });

function boutFit(b, g) { return canFight(g) && (!b.novice || g.rank <= 1) && (!b.only || g.id === b.only) && (!b.style || styleOf(g) === b.style); }
// Three ways to bet on your own side. The harder the thing, the more the bookmakers pay.
const WAGER_KINDS = {
  win:   { name: $t('sim.WAGER_KINDS.win.to_win'), mult: 1, what: $t('sim.WAGER_KINDS.win.your_side_wins_however_it_comes') },
  clean: { name: $t('sim.WAGER_KINDS.clean.barely_touched'), mult: 1.6, what: $t('sim.WAGER_KINDS.clean.your_side_wins_with_every_man_of') },
  swift: { name: $t('sim.WAGER_KINDS.swift.swiftly'), mult: 1.8, what: $t('sim.WAGER_KINDS.swift.your_side_wins_inside_12_seconds') },
};
const SWIFT_TIME = 12;
// The price shown on the card includes the same favours as the money paid at the end.
function wagerReturn(wager, pay, kind) {
  return Math.round(wager * pay * (WAGER_KINDS[kind] || WAGER_KINDS.win).mult * (G.patrons.guild >= 80 ? 1.2 : 1) * (G.bookUntil && G.bookUntil >= G.day ? 1.5 : 1));
}
function wagerWon(kind, B, win) {
  if (!win) return false;
  if (kind === 'clean') return B.fighters.filter(f => f.team === 0).every(f => !f.fate && f.hp >= f.maxHp / 3);
  if (kind === 'swift') return !B.decision && B.time <= SWIFT_TIME;
  return true;
}
// The man who holds the championship, if he is still where he was.
function titleHolder() {
  const T = G.title; if (!T) return null;
  if (T.house === null) return G.roster.find(g => g.id === T.gid) || null;
  const H = houseOf(T.house);
  return (H && H.roster.find(g => g.id === T.gid)) || null;
}
const titleYours = () => !!G.title && G.title.house === null && !!titleHolder();
// From the amphitheatre up there is a champion. A rival who holds it can be challenged each games week;
// if your man holds it, the best of the others comes for it each games week, and only he may answer.
function titleBout(t, bouts, booked) {
  if (t < 1) return;
  const strongest = () => { let best = null; for (const H of G.houses) for (const g of H.roster) if (!booked.has(g.id) && (!best || statSum(g) > statSum(best.g))) best = { g, H }; return best; };
  if (!G.title || !titleHolder()) {
    const s = strongest(), was = G.title;
    if (!s) { G.title = null; return; }
    G.title = { house: s.H.id, gid: s.g.id, name: s.g.name, defences: 0 };
    if (was) log($t('sim.titleBout.the_championship_stands_empty', { name: s.g.name, name2: houseDef(s.H.id).name }), 'gold');
  }
  const T = G.title;
  if (T.house !== null) {
    const c = titleHolder();
    if (booked.has(c.id)) return;                 // he is answering a challenge or a grudge this week
    booked.add(c.id);
    bouts.push({ id: ++G.nextId, size: 1, diff: 'hard', death: false, title: true, done: false, houseId: T.house, house: houseDef(T.house).name, enemyIds: [c.id],
      purse: round5(PURSE[t] * 2.2), fame: Math.round(FAME[t] * 2.2) });
  } else {
    const s = strongest(); if (!s) return;
    booked.add(s.g.id);
    bouts.push({ id: ++G.nextId, size: 1, diff: 'hard', death: false, title: true, defence: true, only: T.gid, done: false, houseId: s.H.id, house: houseDef(s.H.id).name, enemyIds: [s.g.id],
      purse: round5(PURSE[t] * (1.5 + 0.25 * Math.min(T.defences, 6))), fame: Math.round(FAME[t] * 1.8) });
  }
}
// Offer to fight a bout without quarter: richer, louder, and somebody may not walk out.
function stakesBlock(b) {
  if (b.done) return $t('sim.stakesBlock.it_has_been_fought');
  if (b.death) return $t('sim.stakesBlock.it_is_to_the_death_already');
  if (b.saturn) return $t('sim.stakesBlock.nobody_dies_on_saturnalia');
  if (b.hunt || b.final || b.tourney || b.melee || b.novice || b.style || !b.houseId) return $t('sim.stakesBlock.this_bout_cannot_be_made_a_fight');
  if (tier() < 1) return $t('sim.stakesBlock.the_village_pits_do_not_fight_to');
  return '';
}
function raiseStakes(id) {
  const b = (G.bouts || []).find(x => x.id === +id);
  if (!b || stakesBlock(b)) return false;
  b.death = true; b.raised = true; b.purse = round5(b.purse * 1.3); b.fame = Math.round(b.fame * 1.4);
  feud(houseOf(b.houseId), 4);
  return true;
}
// The best in the province, yours and theirs, as the town reckons them.
const rankScore = g => statSum(g) + (g.wins || 0) * 1.5 - (g.losses || 0) * 0.5;
function arenaRanks(n) {
  const all = G.roster.map(g => ({ g, h: null }));
  for (const H of G.houses) for (const g of H.roster) all.push({ g, h: H.id });
  return all.sort((a, b) => rankScore(b.g) - rankScore(a.g)).slice(0, n);
}
// What a run of victories adds to the fame of the next.
const streakBonus = () => Math.min(G.streak || 0, 10) * 0.02;

function boutEnemies(b) {
  if (b.enemies) return b.enemies;
  if (b.visitId) { const X = visitorOf(b.visitId); return X ? b.enemyIds.map(id => X.men.find(g => g.id === id)).filter(Boolean) : []; }
  const H = houseOf(b.houseId);
  return b.enemyIds.map(id => H.roster.find(g => g.id === id)).filter(Boolean);
}

function genBouts() {
  const t = tier(), bouts = [], booked = new Set();
  houseTick();
  const sizes = t === 0 ? [1, 1, 1] : t === 1 ? [1, 1, 2] : t === 2 ? [1, 2, 2, 3] : [1, 2, 3, 3];
  if (G.patrons.magistrate >= 60) sizes.push(t >= 1 ? 2 : 1);
  const diffs = ['easy', 'even', 'hard', 'even', 'hard'];
  for (const H of G.houses) for (const g of H.roster) if (g.outUntil !== undefined) { if (g.outUntil >= gamesCycle()) booked.add(g.id); else delete g.outUntil; }
  // a house you have called out sends its best man to answer
  for (const H of G.houses) {
    if (!H.called) continue;
    H.called = false;
    const c = H.roster.filter(g => !booked.has(g.id)).sort((a, b) => statSum(b) - statSum(a))[0];
    if (!c) continue;
    booked.add(c.id);
    bouts.push({
      id: ++G.nextId, size: 1, diff: 'hard', death: false, called: true, done: false,
      houseId: H.id, house: houseDef(H.id).name, enemyIds: [c.id],
      purse: Math.round(PURSE[t] * 2 / 5) * 5, fame: FAME[t] * 2,
    });
  }
  // a house with a serious feud sends its best man to call you out
  const foe = G.houses.filter(H => H.grudge >= 40).sort((a, b) => b.grudge - a.grudge)[0];
  const champ = foe && foe.roster.filter(g => !booked.has(g.id)).sort((a, b) => statSum(b) - statSum(a))[0];
  if (champ) {
    booked.add(champ.id);
    const high = foe.id === 'aquila' && typeof sagaStakesOnce === 'function' && sagaStakesOnce() ? 2 : 1;      // (the Senator's table was refused: his man calls yours for twice the stakes, saga.js)
    bouts.push({
      id: ++G.nextId, size: 1, diff: 'hard', death: t >= 1, grudge: true, done: false,
      houseId: foe.id, house: houseDef(foe.id).name, enemyIds: [champ.id],
      purse: Math.round(PURSE[t] * 2 * high / 5) * 5, fame: FAME[t] * 2 * high,
    });
  }
  // a man with a vow gets his chance: the rival he wants is put on the card
  for (const g of G.roster) {
    const r = wishTarget(g);
    if (!r || booked.has(r.id) || g.injury > 0 || g.away || !chance(0.6)) continue;
    booked.add(r.id);
    bouts.push({
      id: ++G.nextId, size: 1, diff: 'even', death: g.wish.type === 'avenge' && t >= 1, vow: g.id, done: false,
      houseId: r.house, house: houseDef(r.house).name, enemyIds: [r.id], purse: round5(PURSE[t] * 1.2), fame: Math.round(FAME[t] * 1.3),
    });
  }
  const order = G.houses.slice().sort(() => Math.random() - 0.5);
  sizes.forEach((size, i) => {
    const diff = diffs[i], D = DIFF[diff];
    const H = order[i % order.length], def = houseDef(H.id);
    const death = t >= 1 && chance(def.trait === 'butchers' ? 0.35 : 0.15);
    const foes = pickRivals(H, size, rivalBudget(t) * D.stat, t, booked);
    bouts.push({
      id: ++G.nextId, size, diff, death, done: false, houseId: H.id, house: def.name, enemyIds: foes.map(g => g.id),
      purse: Math.round(PURSE[t] * D.purse * Math.pow(size, 0.7) * (death ? 1.3 : 1) * (1 + G.patrons.magistrate * 0.003) / 5) * 5,
      fame: Math.round(FAME[t] * D.fame * Math.pow(size, 0.5) * (death ? 1.4 : 1) * (H.prestige > G.fame ? 1.15 : 1)),
    });
  });
  titleBout(t, bouts, booked);
  if (t >= 1) {                                   // a bout kept for the new men, against men of their own weight
    const H = order[sizes.length % order.length], foes = pickRivals(H, 1, ENEMY_BUDGET[t - 1] * 0.92, t - 1, booked);
    bouts.push({ id: ++G.nextId, size: 1, diff: 'even', death: false, novice: true, done: false, houseId: H.id, house: houseDef(H.id).name, enemyIds: foes.map(g => g.id),
      purse: round5(PURSE[t] * 0.55), fame: Math.round(FAME[t] * 0.55) });
  }
  if (G.festival && G.festival.day === G.day) addFestival(t, bouts, booked);
  visitBout(t, bouts);
  for (const H of G.houses) {
    while (H.roster.length > 7) {
      const drop = H.roster.filter(g => !booked.has(g.id) && !g.slew.length && !g.exYours && !isWanted(g)).sort((a, b) => statSum(a) - statSum(b))[0];
      if (!drop) break;
      H.roster = H.roster.filter(g => g !== drop);
    }
  }
  if (G.fame >= FINAL_FAME && !G.won && !(G.finalBar > G.day)) {
    const enemies = [];
    for (let k = 0; k < 3; k++) { const e = makeEnemy(FINAL_BUDGET, 4); e.imperial = true; enemies.push(e); }      // marked, so the book knows whose men they are
    bouts.unshift({
      id: ++G.nextId, size: 3, diff: 'hard', death: false, enemies, done: false, final: true,
      house: $t('sim.genBouts.house.the_emperors_champions'), purse: 3000, fame: 300,
    });
  }
  if (G.richCard && G.richCard >= G.day) bouts.forEach(b => { if (!b.final) b.purse = round5(b.purse * 1.5); });      // the Magistrate was asked for a richer card
  G.bouts = bouts;
}

const ODDS_POWER = { duel: 5, team: 10, final: 10.5 };
// What the bookmakers weigh a man by: his power, and the style he fights in.
const oddsWeight = g => ({ pw: power(g), st: styleOf(g) });
// (book: the weights of these men, if whoever asks has them already: bestTeamOf)
function winOdds(mine, foes, book) {
  const weigh = book ? g => book.get(g) : oddsWeight, wm = mine.map(weigh), wf = foes.map(weigh);
  let a = wm.reduce((s, w) => s + w.pw, 0);
  const b = wf.reduce((s, w) => s + w.pw, 0);
  if (!a) return { p: 0, pay: 0 };
  // the bookmakers know which style beats which: each of your men is weighed against the men he will face
  let edge = 0, n = 0;
  for (const g of wm) for (const f of wf) { edge += Math.log(styleEdge(g.st, f.st) / styleEdge(f.st, g.st)); n++; }
  if (n) a *= Math.exp(edge / n * 0.5);
  // How surely the stronger side wins depends on how many are fighting. In a duel a weaker man often gets his blow in; with
  // two or three a side the first man down leaves the rest outnumbered, and a small edge is nearly the whole of it. The
  // Emperor's men are surest of all. (Measured over some thousands of bouts, tools/race.js: with one power for every
  // size, a three-a-side bout the book called even was won two times in three, and the final three in four.)
  const imperial = foes.some(f => f.imperial), k = imperial ? ODDS_POWER.final : Math.max(mine.length, foes.length) >= 2 ? ODDS_POWER.team : ODDS_POWER.duel;
  a *= imperial ? 1.03 : k === ODDS_POWER.duel ? 0.95 : 1;      // and what is left over when the slope is right: the final a shade kinder than its numbers, a duel a shade harder
  const p = Math.pow(a, k) / (Math.pow(a, k) + Math.pow(b, k));
  return { p, pay: Math.round(clamp(0.9 / p, 1.1, 6) * (festToday('saturnalia') ? 1.25 : 1) * 10) / 10 };
}

// ---------- day cycle ----------

// How much a day's drilling moves him, before his talent for the skill: the ground, the doctore, his nature, his state.
function trainRate(g) {
  const masters = G.roster.filter(x => !x.away && x.traits.includes('drillmaster')).length;
  let m = (1 + 0.2 * G.fac.ground) * (1 + 0.15 * staffLvl('doctore'));
  if (g.traits.includes('disciplined')) m *= 1.2;
  if (g.traits.includes('lazy')) m *= 0.8;
  if (g.traits.includes('embittered')) m *= 0.7;
  if (g.traits.includes('eaglesworn')) m *= 1.05;
  if (g.cls === 'murmillo' && G.dynasty && G.dynasty.saga && G.dynasty.saga.brennus === 'home') m *= 1.1;      // Brennus, who fought with the big shield, watches from the yard (saga.js)
  m *= 1 + 0.05 * (masters - (g.traits.includes('drillmaster') ? 1 : 0));
  if (bondsOf(g).some(b => b.type === 'rival')) m *= 1.1;      // nothing drives a man like someone to outdo
  return m * regimen().rate * (1 - g.fatigue / 160) * (0.75 + g.morale / 250);
}
// ---- teaching, sparring partners, the doctore's own judgement, and days when it all comes right ----
const TEACH_RANK = 2;                 // a Veteranus or better may be set to teach
const canTeach = g => g.rank >= TEACH_RANK;
// The men teaching this week: here, whole, and of the rank for it.
const teachers = () => G.roster.filter(t => !t.away && t.injury <= 0 && t.activity === 'teach' && canTeach(t));
// What a teacher adds to one man's work on one skill: nothing unless he is clearly the better at it. Only the best teacher counts.
function teachBonus(g, st) {
  let best = 0;
  for (const t of teachers()) if (t !== g && t.stats[st] >= g.stats[st] + 2) best = Math.max(best, 0.2 + 0.05 * t.rank + (t.traits.includes('teacher') ? 0.15 : 0));
  return best;
}
// Sparring is worth more against a better man, and less against the air.
function sparBonus(g) {
  const others = G.roster.filter(o => o !== g && !o.away && o.injury <= 0 && o.activity === 'spar' && !(G.autoRest && o.fatigue > 75));
  if (!others.length) return 0.85;
  return others.some(o => statSum(o) > statSum(g)) ? 1.15 : 1;
}
// The chance that this week is one of the days when everything comes right: better in good spirits, none in poor.
const breakChance = g => g.morale < 50 ? 0 : 0.03 + 0.04 * (g.morale - 50) / 50;
// What the doctore would set a man to this week, if it were left to him: rest when he needs it and before the games,
// otherwise the skill he learns fastest that still has room to grow.
function doctorePick(g) {
  if (g.injury > 0) return 'rest';
  if (g.fatigue > 60 || g.hp < maxHp(g) * 0.7) return 'rest';
  if (daysToGames() === 1 && (g.fatigue > 25 || g.hp < maxHp(g) * 0.9)) return 'rest';
  const open = STATS.filter(k => g.stats[k] < STAT_CAP);
  if (!open.length) return canTeach(g) ? 'teach' : 'rest';
  const sorted = open.slice().sort((a, b) => g.pot[b] - g.pot[a] || g.stats[a] - g.stats[b]);
  if (open.length === 3 && g.pot[sorted[0]] - g.pot[sorted[2]] < 0.15) return 'spar';      // no skill comes easier than another: work them all
  return sorted[0];
}
// How a man's week leaves him, wherever he spent it (in the school: endDay; out in the country: wildDayFor in wilds.js):
// his spirits come three points nearer to what the house's table and its comforts keep them at (less: so much the
// lower away from them), never below half for a steady man nor below sixty for one at peace, and his weariness and
// his wounds are kept within what a man can be.
function weekSettles(g, less) {
  const target = Math.min(100, moraleBase(G.ration) - less);
  g.morale += clamp(target - g.morale, -3, 3);
  g.fatigue = clamp(g.fatigue, 0, 100);
  g.morale = clamp(g.morale, g.traits.includes('atpeace') ? 60 : g.traits.includes('steady') ? 50 : 0, 100);
  g.hp = clamp(g.hp, 1, maxHp(g));
}
// Men left to the doctore are given their day's work. Without a doctore nobody is.
function doctoreRound() {
  for (const g of G.roster) {
    if (!g.auto) continue;
    if (!staffLvl('doctore')) { g.auto = false; continue; }
    if (!g.away) g.activity = doctorePick(g);
  }
}
// What a day's drilling costs him in fatigue.
function trainTire(g, spar) { return (13 - statSum(g) * 0.07) * (g.traits.includes('tireless') ? 0.7 : 1) * (spar ? 0.7 : 1) * regimen().tire * (1 - 0.06 * staffLvl('unctor')); }
// What a day's rest gives back: [health, fatigue shed].
function restGain(g) { const m = g.traits.includes('mender'); return [maxHp(g) * (0.22 + 0.08 * G.fac.infirmary + 0.04 * staffLvl('cook')) * (m ? 1.3 : 1), (30 + 8 * G.fac.baths + 5 * staffLvl('unctor')) * (m ? 1.2 : 1)]; }

function endDay() {
  const F = G.fac;
  for (const g of G.roster) {
    if (g.away) continue;             // men out on contract or on the road are not in the yard
    if (G.field) { wildDayFor(g); continue; }      // the whole school is out in the country (wilds.js)
    const mh = maxHp(g);
    if (g.activity === 'spar' && !staffLvl('doctore')) g.activity = 'rest';
    if (g.activity === 'teach' && !canTeach(g)) g.activity = 'rest';
    const tiredOut = G.autoRest && g.fatigue > 75;
    const resting = g.injury > 0 || g.activity === 'rest' || tiredOut;
    if (g.injury > 0) {
      g.injury -= 1;
      if (chance(0.25 * F.infirmary + 0.15 * staffLvl('medicus'))) g.injury -= 1;
      if (g.injury <= 0) { g.injury = 0; log($t('sim.endDay.name_is_fit_to_train_again', { name: g.name })); }
    }
    if (resting) {
      const [heal, shed] = restGain(g);
      g.fatigue -= shed;
      g.hp += heal;
      g.morale += 2 + 2 * F.baths;
    } else if (g.activity === 'teach') {         // he walks the line with a stick: no drill of his own, little weariness, and some pride in it
      g.fatigue += 3; g.hp += mh * 0.08; g.morale += 2;
    } else {
      const spar = g.activity === 'spar';
      let m = trainRate(g) * (spar ? sparBonus(g) : 1);
      if (chance(breakChance(g))) { m *= 2.5; g.morale = clamp(g.morale + 4, 0, 100); log($t('sim.endDay.name_has_a_week_when_everything', { name: g.name }), 'good'); }
      for (const st of (spar ? STATS : [g.activity])) {
        if (addProg(g, st, m * g.pot[st] * (spar ? 0.32 : 1) * (1 + teachBonus(g, st)))) log($t('sim.endDay.name_s_stat_names_rises_to_stats', { name: g.name, STAT_NAMES: STAT_NAMES[st].toLowerCase(), stats: g.stats[st] }), 'good');
      }
      if (spar && chance(0.25)) {              // sparring is where a man works at what he knows
        const ab = pick(abilitiesOf(g).filter(a => a.cls));
        if (ab) { const up = practise(g, ab.id); if (up) log(`${g.name}, sparring, has ${ab.name} ${MAST_NAMES[up].toLowerCase()}.`, 'good'); }
      }
      g.fatigue += trainTire(g, spar);
      g.hp += mh * 0.06;
      if (g.fatigue > 75 && chance(0.12)) {
        g.injury = Math.round(rint(2, 4) * (g.traits.includes('frail') ? 1.5 : 1));
        log($t('sim.endDay.name_worked_past_exhaustion', { name: g.name, injury: g.injury, v: g.injury === 1 ? "" : "s" }), 'bad');
      }
    }
    weekSettles(g, 0);
  }

  if (!G.field) {                             // men who cross swords every day come to like or to hate each other
    const sp = G.roster.filter(g => !g.away && g.injury <= 0 && g.activity === 'spar');
    if (sp.length >= 2 && chance(0.03 * (sp.length - 1))) {
      const a = pick(sp), b = pick(sp.filter(x => x !== a)), type = chance(0.5) ? 'friend' : 'rival';
      if (b && makeBond(a, b, type)) log(type === 'friend' ? $t('sim.endDay.name_and_name2_sparring_week', { name: a.name, name2: b.name }) : $t('sim.endDay.name_and_name2_have_stopped', { name: a.name, name2: b.name }), type === 'friend' ? 'good' : '');
    }
  }
  G.denarii += stipend() - upkeep();
  (G.purseLog = G.purseLog || []).push(G.denarii); if (G.purseLog.length > 30) G.purseLog.shift();
  (G.dayPurse = G.dayPurse || {})[G.day] = G.denarii; delete G.dayPurse[G.day - 60];      // and by its day, so the chronicle can say what each day cost or brought      // the purse, day by day, for the ledger
  if (G.denarii < 0) {
    G.debtDays++;
    G.roster.forEach(g => { g.morale = clamp(g.morale - 5, 0, 100); });
    log($t('sim.endDay.the_ludus_is_in_debt_week', { debtDays: G.debtDays, graceDays: graceDays() }), 'bad');
    if (G.debtDays >= graceDays()) beginRuin();
  } else G.debtDays = 0;

  if (G.tourney && G.tourney.state !== 'done') finishTourneyOffscreen();
  const ducked = (G.bouts || []).find(b => (b.grudge || b.called) && !b.done);
  if (ducked) {
    favor('magistrate', -5);
    G.roster.forEach(g => { g.morale = clamp(g.morale - 6, 0, 100); });
    if (ducked.called) G.fame = Math.max(0, G.fame - 5);
    log(ducked.called ? $t('sim.endDay.you_called_out_house_and_did_not', { house: ducked.house }) : $t('sim.endDay.you_left_house_s_challenge', { house: ducked.house }), 'bad');
  }
  const lapsed = (G.bouts || []).find(b => b.defence && !b.done);
  if (lapsed && G.title && G.title.house === null) {
    const foe = boutEnemies(lapsed)[0], was = G.title.name;
    G.title = foe ? { house: lapsed.houseId, gid: foe.id, name: foe.name, defences: 0 } : null;
    G.fame = Math.max(0, G.fame - 5);
    log($t('sim.endDay.was_did_not_appear_to_defend_the', { was, v: foe ? $t('sim.endDay.it_passes_to_name_of_house', { name: foe.name, house: lapsed.house }) : $t('sim.endDay.it_stands_empty') }), 'bad');
  }
  if (typeof honeyAsk === 'function') honeyAsk();      // (the Magistrate, if the school fought its first games and never came out at the arena's door: wilds.js)
  closeCard();
  arenaHold();
  G.day++;
  if (G.festival.day < G.day) scheduleFestival();
  if (typeof rollAsks === 'function') rollAsks();      // somebody new at the fountain, perhaps (wilds.js)
  if (typeof talesAge === 'function') talesAge();      // and what the years have done to a story of the province (wilds.js)
  if (G.festival.day - G.day === 5) log($t('sim.endDay.heralds_cry_it_through_the_town', { name: FESTIVALS[G.festival.type].name }), 'gold');
  // Every fifth week is market week; every thirteenth, unless the arena is shut for building, a games week.
  if (isMarketDay()) for (const k in G.patrons) G.patrons[k] = Math.max(0, G.patrons[k] - 1);
  if (isGamesDay()) { genRequest(); genBouts(); checkWishes(); } else { G.bouts = null; G.tourney = null; }
  if (isMarketDay()) {
    genMarket(); genHires(); genSmith(); genContracts(); postBounty();
    (G.annals = G.annals || []).push({ d: G.day, f: G.fame, c: G.denarii, w: G.tally.wins, l: G.tally.losses }); if (G.annals.length > 80) G.annals.shift();      // where the house stood, each market week
    if (!isGamesDay()) log(arenaShut() ? $t('sim.endDay.market_week_the_arena_is_shut') : $t('sim.endDay.market_week_there_is_fresh_stock'), 'gold');
  }
  if (isGamesDay()) log(G.field ? $t('sim.endDay.games_are_held_this_week_at_the', { name: TIERS[tier()].name }) : $t('sim.endDay.games_are_held_this_week_at_the_2', { name: TIERS[tier()].name, v: isMarketDay() ? $t('sim.endDay.fresh_stock_at_the_market') : '' }), G.field ? 'bad' : 'gold');
  if ((G.shuts || []).some(s => s[1] === G.day)) log($t('sim.endDay.the_scaffolding_is_down_and_the', { name: TIERS[tier()].name }), 'gold');

  if (houseEmpty()) beginRuin('empty');
  if (!G.over && !G.ruin) jobsTick();
  if (typeof sagaTick === 'function') sagaTick();      // the next chapter of the main story, if its week has come (saga.js)
  if (!G.over && !G.ruin && !isGamesDay() && !G.field && chance(0.13)) rollEvent();      // something happens at the school about one week in eight
  if (!G.over && !G.ruin) checkDeeds();
  doctoreRound();
  if (isMarketDay()) backupSlot();
  save();
}

// ---------- visiting houses ----------
// A friend's school, brought in by a code made in their own game: their best men as they stood that day. A visiting
// house sends men to your games on a bout of its own, but it has no renown, no feud and no dealings: it is a likeness
// of another player's house, and nothing done to it here reaches the game it came from.
//
// G.visitors              { id, uid, name, col, colD, day, fame, men, slain, won, lost, last }: won and lost are theirs against you
// G.dynasty.uid, .house   what this family's own codes are signed with, and the name its house goes by abroad
//
// A code is 'LM2.', the house packed into bits and written in the web-safe base64, and a closing full stop (houseCode
// says what is in it). The first codes, 'LM1', were the house as JSON, and are still read. Everything read out of either is
// checked against the game's own tables and built again from nothing: a code may come from anywhere, and names are shown on the page.

const VISIT = { HOUSES: 6, MEN: 8, NAME: 28, MAN: 20, CODE: 24000 };
const VISIT_COLS = [['#2f9a94', '#1b5c58'], ['#c8742e', '#7a441a'], ['#c2578f', '#763456'], ['#8f9a3a', '#565d22'], ['#5f86c9', '#36507c'], ['#a08a6a', '#62543f']];
const SCAR_KINDS = ['cut', 'deep', 'claw', 'arm'];
// The lists a code's numbers are read against. A code says 'trait 18', not 'shieldmate', so these lists are part of the
// format and are FROZEN: a new trait, class, origin, fitting or relic goes on the END of its list, and nothing is
// ever taken out or moved, or every code already made would be read wrong. (The tests hold a code from the first day, to prove it.)
const CODE_LISTS = {
  trait: ['brute', 'quick', 'ironhide', 'showy', 'keen', 'disciplined', 'tireless', 'bloodthirsty', 'lionheart', 'lazy', 'frail', 'nervous', 'guarded', 'ironlungs', 'thickskin', 'killer', 'steady',
    'duelist', 'shieldmate', 'opener', 'finisher', 'fleet', 'ironwill', 'mender', 'quickstudy', 'teacher', 'darling', 'testudo', 'undershield', 'longnet', 'longreach', 'twinfury', 'laureate',
    'heirblood', 'embittered', 'beastslayer', 'travelled', 'watchful', 'pitfighter', 'drillmaster', 'blessed', 'atpeace', 'bloodoath', 'twoshares', 'provider', 'oldschool', 'gravewise', 'reaver', 'eaglesworn', 'rooted'],
  cls: ['murmillo', 'thraex', 'retiarius', 'hoplomachus', 'dimachaerus'],
  origin: [$t('sim.CODE_LISTS.origin.gaul'), $t('sim.CODE_LISTS.origin.thrace'), $t('sim.CODE_LISTS.origin.numidia'), $t('sim.CODE_LISTS.origin.germania'), $t('sim.CODE_LISTS.origin.hispania'), $t('sim.CODE_LISTS.origin.greece'), $t('sim.CODE_LISTS.origin.britannia'), $t('sim.CODE_LISTS.origin.syria')],
  fit: ['weighted', 'balanced', 'studded', 'padded', 'quick', 'braced', 'lined', 'lightened'],
  relic: ['crest', 'cuirass', 'pelt', 'greaves', 'vambrace', 'kingsblade', 'tidemask', 'wolfmantle', 'colossus', 'cutlass', 'oldhelm', 'eaglecrest', 'bracers', 'bogiron', 'girdle', 'gladius', 'vinestaff'],
  scar: SCAR_KINDS,
};
const CODE_UID = 'abcdefghijklmnopqrstuvwxyz0123456789';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const whole = (v, a, b) => clamp(Math.round(+v) || 0, a, b);
// A name fit to be shown: letters, figures, spaces and a little punctuation, and no more of it than there is room for.
const cleanName = (s, max) => Array.from((typeof s === 'string' ? s : '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim();

// Text to bytes and back, and bytes to base64 and back (written out here because the rules also run where a browser's own are not to be had).
function textBytes(s) {
  const by = [];
  try { encodeURIComponent(s).replace(/%([0-9A-F]{2})|[^%]/g, (m, h) => { by.push(h ? parseInt(h, 16) : m.charCodeAt(0)); return ''; }); } catch (e) { return []; }
  return by;
}
function bytesText(by) { try { return decodeURIComponent(by.map(b => '%' + (b < 16 ? '0' : '') + b.toString(16)).join('')); } catch (e) { return null; } }
function packBytes(by) {
  let out = '';
  for (let i = 0; i < by.length; i += 3) {
    const n = by[i] << 16 | (by[i + 1] || 0) << 8 | (by[i + 2] || 0);
    out += B64[n >> 18] + B64[n >> 12 & 63] + (i + 1 < by.length ? B64[n >> 6 & 63] : '') + (i + 2 < by.length ? B64[n & 63] : '');
  }
  return out;
}
function unpackBytes(c) {
  const by = [];
  for (let i = 0; i < c.length; i += 4) {
    const left = c.length - i, v = [0, 1, 2, 3].map(k => k < left ? B64.indexOf(c[i + k]) : 0);
    if (v.includes(-1) || left === 1) return null;
    const n = v[0] << 18 | v[1] << 12 | v[2] << 6 | v[3];
    by.push(...[n >> 16 & 255, n >> 8 & 255, n & 255].slice(0, Math.min(3, left - 1)));
  }
  return by;
}
const packText = s => packBytes(textBytes(s));
const unpackText = c => { const by = unpackBytes(c); return by ? bytesText(by) : null; };

// Numbers written end to end, each in only as many bits as it needs. num() is for a number of no fixed size (a day, a
// tally of wins): four bits at a time, each four behind a bit that says whether more follow.
function bitWriter() {
  const by = [];
  let n = 0;
  const put = (v, bits) => { for (let i = bits - 1; i >= 0; i--) { if (n % 8 === 0) by.push(0); if (v >> i & 1) by[by.length - 1] |= 128 >> n % 8; n++; } };
  return { by, put,
    num(v) { v = Math.max(0, Math.floor(+v) || 0); do { put(v >= 16 ? 1 : 0, 1); put(v % 16, 4); v = Math.floor(v / 16); } while (v > 0); },
    text(s, bits) { const t = textBytes(s); put(t.length, bits); t.forEach(b => put(b, 8)); } };
}
// over: more was asked for than was there, which is to say the code is cut short or is not what it claims to be.
function bitReader(by) {
  let n = 0;
  const R = { over: false,
    get(bits) { let v = 0; for (let i = 0; i < bits; i++) { const b = by[n >> 3]; if (b === undefined) R.over = true; v = v << 1 | (b >> (7 - n % 8) & 1); n++; } return v; },
    num() { let v = 0, m = 1, more = 1; while (more && m < 1e9 && !R.over) { more = R.get(1); v += R.get(4) * m; m *= 16; } return v; },
    text(bits) { const t = []; for (let i = R.get(bits); i > 0 && !R.over; i--) t.push(R.get(8)); return bytesText(t) || ''; } };
  return R;
}
// Two bytes that depend on every byte before them, put on the end of a code: one wrong character anywhere and they no longer agree.
const codeSum = by => { let h = 7; for (const x of by) h = (h * 31 + x + 1) % 65536; return [h >> 8, h & 255]; };

const visitorOf = id => (G.visitors || []).find(x => x.id === id) || null;
// The name your house goes by in another player's game: one you have given it, or else the campaign's.
function houseName() { return G.dynasty.house || cleanName(G.label, VISIT.NAME) || $t('sim.houseName.a_distant_ludus'); }
function nameHouse(s) { G.dynasty.house = cleanName(s, VISIT.NAME); save(); }
// The men a code carries: the best the house has, whatever state they are in this week. They arrive rested and whole.
const codeMen = () => G.roster.slice().sort((a, b) => statSum(b) - statSum(a) || a.id - b.id).slice(0, VISIT.MEN);
// Your house as a code, or nothing if there is nobody to send. What is written, and in how many bits, is the format:
// unpackHouse reads it back in the same order, and neither may change without the other and a new number after 'LM'.
// (men: the men it carries, where they are not the best of the house: the one a player brings to a match, net.js.)
function houseCode(men) {
  const D = G.dynasty;
  men = men || codeMen();
  if (!men.length) return '';
  if (!D.uid) { D.uid = ''; while (D.uid.length < 8) D.uid += pick(CODE_UID.split('')); save(); }
  const L = CODE_LISTS, W = bitWriter(), at = (list, k) => Math.max(0, list.indexOf(k)), hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  // an ability is which skill it belongs to and which of that skill's it is: the class is the man's own
  const ability = (g, id) => { const m = typeof id === 'string' && id.indexOf(g.cls + '.') === 0 ? /^(str|agi|skl)(\d)$/.exec(id.slice(g.cls.length + 1)) : null; return m ? STATS.indexOf(m[1]) << 4 | +m[2] : -1; };
  W.put(D.uid.length, 4); for (const c of D.uid) W.put(at(CODE_UID.split(''), c), 6);
  W.text(houseName(), 7); W.num(G.day); W.num(G.fame); W.put(men.length, 4);
  for (const g of men) {
    const look = g.look || {}, org = ORIGINS.find(o => o.name === g.origin), hair = org ? org.hair.indexOf(look.hair) : -1;
    W.text(cleanName(g.name, VISIT.MAN), 7); W.put(at(L.origin, g.origin), 4); W.put(at(L.cls, g.cls), 4);
    STATS.forEach(k => W.put(whole(g.stats[k], 0, 31), 5));
    const traits = g.traits.filter(t => L.trait.includes(t)).slice(0, 15);
    W.put(traits.length, 4); traits.forEach(t => W.put(L.trait.indexOf(t), 7));
    W.put(0, 3); W.put(whole(g.rank, 0, 7), 3);      // (the first three were his standing order, while men had one: a code keeps the room for it)
    W.num(g.wins); W.num(g.losses); W.num(g.kills); W.put((g.face !== undefined ? g.face : g.id) % 97, 7);
    // his colouring: a bit to say it is his people's own, or else the colour itself
    if (!hex(look.skin) || (org && org.skin === look.skin)) W.put(1, 1); else { W.put(0, 1); W.put(parseInt(look.skin.slice(1), 16), 24); }
    if (hair >= 0 && hair < 8 || !hex(look.hair)) { W.put(1, 1); W.put(Math.max(0, hair), 3); } else { W.put(0, 1); W.put(parseInt(look.hair.slice(1), 16), 24); }
    SLOTS.forEach(sl => {
      const it = g.gear && g.gear[sl];
      if (!it) { W.put(0, 1); return; }
      const fit = L.fit.indexOf(it.fit), relic = L.relic.indexOf(it.relic);
      W.put(1, 1); W.put(whole(it.r, 0, 7), 3); W.put(it.mw ? 1 : 0, 1);
      W.put(fit >= 0 ? 1 : 0, 1); if (fit >= 0) W.put(fit, 4);
      W.put(relic >= 0 ? 1 : 0, 1); if (relic >= 0) W.put(relic, 6);
    });
    const abil = (g.abil || []).map(id => ability(g, id)).filter(a => a >= 0).slice(0, ABILITY_CARRY), sig = ability(g, g.sig);
    W.put(abil.length, 3); abil.forEach(a => W.put(a, 6));
    W.put(sig >= 0 ? 1 : 0, 1); if (sig >= 0) W.put(sig, 6);
    const mast = Object.keys(g.mast || {}).map(id => [ability(g, id), g.mast[id]]).filter(x => x[0] >= 0 && x[1] > 0).slice(0, 31);
    W.put(mast.length, 5); mast.forEach(x => { W.put(x[0], 6); W.num(Math.min(x[1], 999)); });
    const scars = (g.scars || []).filter(s => L.scar.includes(s.k)).slice(0, 7);
    W.put(scars.length, 3); scars.forEach(s => { W.put(L.scar.indexOf(s.k), 2); W.put(whole(s.p, 0, 7), 3); });
  }
  return 'LM2.' + packBytes(W.by.concat(codeSum(W.by))) + '.';
}
// The bytes of a code back into a house, in the plain shape readHouseCode checks (which is the shape the first codes,
// 'LM1', carried as they were). Nothing here is trusted: a number that points off the end of a list comes out as nothing, and readMan deals with it.
function unpackHouse(by) {
  if (by.length < 3) return null;
  const body = by.slice(0, -2), sum = codeSum(body);
  if (sum[0] !== by[by.length - 2] || sum[1] !== by[by.length - 1]) return null;
  const R = bitReader(body), L = CODE_LISTS, many = (bits, f) => { const out = []; for (let i = R.get(bits); i > 0 && !R.over; i--) out.push(f()); return out; };
  const colour = () => '#' + ('00000' + R.get(24).toString(16)).slice(-6), ability = () => { const a = R.get(6); return STATS[a >> 4] + (a & 15); };
  const d = { v: 2, u: many(4, () => CODE_UID[R.get(6)] || '?').join(''), h: R.text(7), d: R.num(), f: R.num() };
  d.m = many(4, () => {
    const o = { n: R.text(7), o: L.origin[R.get(4)], c: L.cls[R.get(4)], s: STATS.map(() => R.get(5)), t: many(4, () => L.trait[R.get(7)]), r: (R.get(3), R.get(3)), w: R.num(), l: R.num(), k: R.num(), f: R.get(7) };
    const org = ORIGINS.find(x => x.name === o.o) || ORIGINS[0];
    o.sk = R.get(1) ? org.skin : colour();
    o.h = R.get(1) ? org.hair[R.get(3)] : colour();
    o.g = SLOTS.map(() => {
      if (!R.get(1)) return null;
      const r = R.get(3), mw = R.get(1), fit = R.get(1) ? L.fit[R.get(4)] : 0, relic = R.get(1) ? L.relic[R.get(6)] : 0;
      return [r, mw, fit || 0, relic || 0];
    });
    o.a = many(3, ability); o.sg = R.get(1) ? ability() : null;
    o.m = {}; many(5, () => { const a = ability(); o.m[a] = R.num(); });
    o.sc = many(3, () => [L.scar[R.get(2)], R.get(3)]);
    return o;
  });
  return R.over ? null : d;
}

// One man out of a code, or nothing if he cannot be made sense of.
function readMan(o) {
  if (!o || typeof o !== 'object' || !own(CLASSES, o.c) || !Array.isArray(o.s)) return null;
  const cls = o.c, name = cleanName(o.n, VISIT.MAN);
  if (!name) return null;
  const origin = ORIGINS.find(x => x.name === o.o) || ORIGINS[0], hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const stats = {};
  STATS.forEach((k, i) => { stats[k] = whole(o.s[i], 1, STAT_CAP); });
  const gear = emptyGear();
  if (Array.isArray(o.g)) SLOTS.forEach((sl, i) => {
    const x = o.g[i];
    if (x === null || x === undefined) return;
    const a = Array.isArray(x) ? x : [x];
    const relic = own(RELICS, a[3]) && RELICS[a[3]].slot === sl ? a[3] : null, fit = own(FITS, a[2]) && !!FITS[a[2]].weapon === (sl === 'weapon') ? a[2] : null;
    const it = makeItem(sl, relic ? RELICS[relic].r : whole(a[0], 0, RARITY.length - 1), cls);
    if (relic) it.relic = relic;
    if (fit) it.fit = fit;
    if (a[1]) it.mw = true;
    gear[sl] = it;
  });
  const ability = x => typeof x === 'string' && abilityById(cls + '.' + x) ? cls + '.' + x : null, mast = {};
  if (o.m && typeof o.m === 'object') Object.keys(o.m).slice(0, 40).forEach(k => { const id = ability(k); if (id) mast[id] = whole(o.m[k], 0, 999); });
  const g = {
    id: ++G.nextId, name, origin: origin.name, cls, stats, prog: { str: 0, agi: 0, skl: 0 }, pot: { str: 1, agi: 1, skl: 1 },
    traits: (Array.isArray(o.t) ? o.t : []).filter((t, i, all) => own(TRAITS, t) && all.indexOf(t) === i).slice(0, 12),
    hp: 0, fatigue: 0, morale: 70, injury: 0, activity: 'rest', weapon: 0, armor: 0, gear,
    wins: whole(o.w, 0, 9999), losses: whole(o.l, 0, 9999), kills: whole(o.k, 0, 9999), fame: 0, foughtDay: -1,
    story: [], wish: null, lostTo: null, promise: null,
    scars: (Array.isArray(o.sc) ? o.sc : []).filter(s => Array.isArray(s) && SCAR_KINDS.includes(s[0])).slice(0, 7).map(s => ({ k: s[0], p: whole(s[1], 0, 5) })),
    xp: 0, rank: whole(o.r, 0, RANKS.length - 1), perkPending: 0, perkOffer: null,
    abil: (Array.isArray(o.a) ? o.a : []).map(ability).filter(Boolean).slice(0, ABILITY_CARRY), sig: ability(o.sg), mast,
    look: { skin: hex(o.sk) ? o.sk : origin.skin, hair: hex(o.h) ? o.h : origin.hair[0] },
    face: whole(o.f, 0, 96), vs: { w: 0, l: 0 }, slew: [],
  };
  g.hp = maxHp(g);
  return g;
}

// Reads a pasted code: { ok, house } or { ok: false, text } saying what is wrong with it. Changes nothing.
function readHouseCode(text) {
  const bad = why => ({ ok: false, text: why }), raw = typeof text === 'string' ? text.trim() : '';
  if (!raw) return bad($t('sim.readHouseCode.paste_a_code_here_first'));
  if (raw.length > VISIT.CODE) return bad($t('sim.readHouseCode.that_is_far_too_long_to_be_a'));
  const head = /LM(\d+)\./.exec(raw), m = /LM\d+\.([A-Za-z0-9_\-\s]+)\./.exec(raw);
  if (!head) return bad($t('sim.readHouseCode.that_is_not_a_house_code_a_code'));
  if (head[1] !== '1' && head[1] !== '2') return bad($t('sim.readHouseCode.that_code_was_made_by_a_newer'));
  const lost = $t('sim.readHouseCode.lost.the_code_is_damaged_some_of_it');
  if (!m) return bad(lost);
  const body = m[1].replace(/\s+/g, ''), by = head[1] === '2' ? unpackBytes(body) : null;
  let d = null;
  if (head[1] === '2') d = by ? unpackHouse(by) : null;
  else try { d = JSON.parse(unpackText(body)); } catch (e) { d = null; }
  if (!d || typeof d !== 'object' || !Array.isArray(d.m) || typeof d.u !== 'string' || !/^[a-z0-9]{6,12}$/.test(d.u)) return bad(lost);
  const men = d.m.slice(0, VISIT.MEN).map(readMan).filter(Boolean);
  if (!men.length) return bad($t('sim.readHouseCode.there_is_nobody_in_that_code'));
  return { ok: true, house: { uid: d.u, name: cleanName(d.h, VISIT.NAME) || $t('sim.houseName.a_distant_ludus'), day: whole(d.d, 1, 99999), fame: whole(d.f, 0, 99999), men } };
}

// A bout against a visiting house that has not been fought comes off the card when the house changes or goes.
function dropVisitBouts(id) { if (G.bouts) G.bouts = G.bouts.filter(b => b.done || b.visitId !== id); }

// Brings the house in a code to town. A house that is here already is replaced by the new likeness of it, and keeps its record against you.
function admitHouse(text) {
  const r = readHouseCode(text);
  if (!r.ok) return r;
  const h = r.house, id = 'visit-' + h.uid, old = visitorOf(id), n = h.men.length;
  if (!old && G.visitors.length >= VISIT.HOUSES) return { ok: false, text: $t('sim.admitHouse.text.the_town_has_lodgings_for_houses', { HOUSES: VISIT.HOUSES }) };
  dropVisitBouts(id);
  const taken = G.visitors.map(x => x.col), free = VISIT_COLS.filter(c => !taken.includes(c[0])), col = old ? [old.col, old.colD] : (free.length ? free : VISIT_COLS)[0];
  const X = { id, uid: h.uid, name: h.name, col: col[0], colD: col[1], day: h.day, fame: h.fame, men: h.men,
    slain: old ? old.slain : [], won: old ? old.won : 0, lost: old ? old.lost : 0, last: old ? old.last : 0 };
  if (old) G.visitors[G.visitors.indexOf(old)] = X; else G.visitors.push(X);
  const text2 = old ? $t('sim.admitHouse.text2.name_comes_to_town_again_n_v_as', { name: X.name, n, v: n === 1 ? $t('sim.admitHouse.text2.man') : $t('sim.admitHouse.text2.men'), day: X.day })
    : $t('sim.admitHouse.text2.name_has_taken_lodgings_in_the', { name: X.name, n, v: n === 1 ? $t('sim.admitHouse.text2.man') : $t('sim.admitHouse.text2.men'), day: X.day });
  log(text2);
  save();
  return { ok: true, id, text: text2 };
}
function dismissVisitor(id) {
  const X = visitorOf(id);
  if (!X) return false;
  dropVisitBouts(id);
  G.visitors = G.visitors.filter(x => x !== X);
  log($t('sim.dismissVisitor.name_has_gone_home_to_its_own', { name: X.name }));
  save();
  return true;
}

// One bout on every card is kept for a visiting house, when one has men to send: the house that has waited longest.
// Its men come as they are, so the bout is called what it is (favoured, even, underdog) by how they measure against the
// arena's usual run of men, and it pays by the same measure: a house of boys is worth little, and one of champions a great deal.
function visitBout(t, bouts) {
  const X = (G.visitors || []).filter(x => x.men.length).sort((a, b) => (a.last || 0) - (b.last || 0))[0];
  if (!X) return;
  const want = rivalBudget(t), size = Math.min(X.men.length, t === 0 ? 1 : rint(1, t === 1 ? 2 : 3));
  const men = X.men.map(g => ({ g, d: Math.abs(statSum(g) - want) + rand(0, 5) })).sort((a, b) => a.d - b.d).slice(0, size).map(x => x.g);
  const r = men.reduce((n, g) => n + statSum(g), 0) / size / want;
  const diff = r < 0.92 ? 'easy' : r <= 1.09 ? 'even' : 'hard', D = DIFF[diff], k = clamp(r / D.stat, 0.5, 1.5);
  X.last = G.day;
  bouts.push({ id: ++G.nextId, size, diff, death: false, visit: true, done: false, visitId: X.id, house: X.name, enemyIds: men.map(g => g.id),
    purse: round5(PURSE[t] * D.purse * k * Math.pow(size, 0.7)), fame: Math.round(FAME[t] * D.fame * k * Math.pow(size, 0.5)) });
}

// ---------- bout resolution ----------

function applyBoutResult(bout, B, wager, pay, kind) {
  const mine = B.fighters.filter(f => f.team === 0), foes = B.fighters.filter(f => f.team === 1);
  const win = B.winner === 0;
  const avgExc = B.time > 0 ? B.excSum / B.time : 0;
  const lines = [];
  const H = bout.houseId ? houseOf(bout.houseId) : null, X = bout.visitId ? visitorOf(bout.visitId) : null;
  let kills = 0;

  for (const f of foes) {
    if (!f.fate) continue;
    if (f.fate === 'dead') {
      kills++;
      if (H) { H.roster = H.roster.filter(x => x !== f.g); feud(H, 12); }
      if (X) { X.men = X.men.filter(x => x !== f.g); X.slain.push(f.g.name); }
      if (f.downedBy && f.downedBy.team === 0) { f.downedBy.g.kills++; f.downedBy.g.xp++; }
      lines.push(f.g.beast ? `<span class="dim">${$t('sim.applyBoutResult.the_name_is_slain', { name: f.g.name.toLowerCase() })}</span>` : `<span class="dim">${$t('sim.applyBoutResult.name_of_house_is_slain', { name: f.g.name, house: bout.house })}</span>`);
    } else lines.push(`<span class="dim">${$t('sim.applyBoutResult.the_crowd_spares_name', { name: f.g.name })}</span>`);
  }

  const dead = [];
  for (const f of mine) {
    const g = f.g;
    g.foughtDay = G.day;
    g.fatigue = clamp(g.fatigue + 20, 0, 100);
    STATS.forEach(s => addProg(g, s, win ? 1.0 : 0.6));
    g.xp += win ? 5 : 2;
    if (f.fate) {
      if (f.fate === 'dead') {
        dead.push(g);
        g.killedBy = f.downedBy ? f.downedBy.g : null;
        if (f.downedBy && f.downedBy.g.slew) f.downedBy.g.slew.push(g.name);
        if (H) feud(H, 5);
        lines.push(`<span class="bad">${$t('sim.applyBoutResult.name_dies_on_the_sand', { name: g.name })}</span>`);
        continue;
      }
      if (f.hp > 0) {
        g.hp = Math.max(1, Math.round(f.hp));
        g.injury = rint(1, 3); addScar(g, 'cut');
        lines.push(`${$t('sim.applyBoutResult.name_yields_and_the_crowd_lets', { name: g.name, injury: g.injury, v: g.injury === 1 ? "" : "s" })}`);
      } else {
      g.hp = Math.max(1, Math.round(maxHp(g) * 0.1));
      g.injury = Math.max(1, Math.round(rint(3, 7) * (g.traits.includes('frail') ? 1.5 : 1)) - G.fac.infirmary); addScar(g, bout.hunt ? 'claw' : 'deep');
      lines.push(`${$t('sim.applyBoutResult.name_v_wounded_for_injury_week', { name: g.name, v: bout.hunt ? $t('sim.applyBoutResult.is_dragged_clear_by_the_handlers') : $t('sim.applyBoutResult.falls_but_the_crowd_grants_mercy'), injury: g.injury, v2: g.injury === 1 ? "" : "s" })}`);
      }
    } else {
      g.hp = Math.max(1, Math.round(f.hp));
      if (f.hamstrung || f.armWound) {
        g.injury = rint(1, 2); addScar(g, f.armWound ? 'arm' : 'cut');
        lines.push(`${$t('sim.applyBoutResult.name_carries_a_wound_out_of_the', { name: g.name, injury: g.injury, v: g.injury === 1 ? "" : "s" })}`);
      }
    }
    if (win) { g.wins++; g.morale = clamp(g.morale + 10, 0, 100); }
    else { g.losses++; g.morale = clamp(g.morale - 8, 0, 100); }
    storyAfterBout(g, f, foes, win, bout, lines);
  }
  for (const g of dead) {
    G.roster = G.roster.filter(x => x !== g);
    const k = g.killedBy; delete g.killedBy;
    departed(g, 'dead', k);
    G.fallen.push({ name: g.name, cls: g.cls, wins: g.wins, day: G.day, by: k ? (k.beast ? 'a ' + k.name.toLowerCase() : $t('sim.applyBoutResult.by.name_of_house', { name: k.name, house: bout.house })) : '' });
    log($t('sim.applyBoutResult.name_the_name2_died_in_the_arena', { name: g.name, name2: CLASSES[g.cls].name, wins: g.wins }), 'bad');
  }
  if (dead.length) G.roster.forEach(g => { g.morale = clamp(g.morale - 10, 0, 100); });

  for (const f of mine) {
    if (G.roster.includes(f.g) && checkRank(f.g) && (addStory(f.g, $t('sim.applyBoutResult.rose_to_the_rank_of_name', { name: RANKS[f.g.rank].name })), true)) lines.push(`<span class="gold">${$t('sim.applyBoutResult.name_rises_to_the_rank_of_name2', { name: f.g.name, name2: RANKS[f.g.rank].name })}</span>`);
  }

  let purse = 0, fameGain = 0, wagerGain = 0;
  if (win) G.tally.wins++; else G.tally.losses++;
  if (win) {
    purse = boon('laurel') ? Math.round(bout.purse * 1.1 / 5) * 5 : bout.purse;
    fameGain = Math.round((bout.fame * (0.8 + 0.7 * avgExc) + kills * 2) * (boon('crowd') ? 1.1 : 1) * (G.patrons.magistrate >= 80 ? 1.1 : 1) * (1 + streakBonus()) * (titleYours() ? 1.1 : 1) * (1 + trophyBonus()) * (1 + 0.2 * mine.filter(f => f.g.traits.includes('darling')).length / Math.max(1, mine.length)) * ((bout.fest || bout.tourney) && G.festival && G.festival.sponsor && G.festival.day === G.day ? 1.25 : 1));
    mine.forEach(f => { f.g.fame += Math.round(fameGain / mine.length); });
    if (wager && wagerWon(kind, B, win)) wagerGain = wagerReturn(wager, pay, kind);
    log($t('sim.applyBoutResult.victory_over_house_purse_denarii', { house: bout.house, purse, fameGain }), 'good');
  } else {
    purse = bout.death ? 0 : Math.round(bout.purse * 0.15 / 5) * 5;
    log($t('sim.applyBoutResult.defeat_at_the_hands_of_house', { house: bout.house }), 'bad');
  }
  if (X) { if (win) X.lost++; else X.won++; }
  if (H || X) for (const f of foes) { if (!f.g.vs) continue; if (win) { f.g.vs.l++; f.g.losses++; } else { f.g.vs.w++; f.g.wins++; } }
  if (H) {
    if (win) { H.lost++; feud(H, 3); H.prestige = Math.max(0, H.prestige - 4); houseForm(H, 'L'); } else { H.won++; H.prestige += 8; houseForm(H, 'W'); }
    if (bout.called) {                        // you called them out: more is staked on it than a purse
      if (win) { H.prestige = Math.max(0, H.prestige - 12); lines.push($t('sim.applyBoutResult.you_called_house_out_and_made_it', { house: bout.house })); }
      else { H.prestige += 10; G.roster.forEach(g => { g.morale = clamp(g.morale - 4, 0, 100); }); lines.push(`<span class="bad">${$t('sim.applyBoutResult.you_called_house_out_and_lost', { house: bout.house })}</span>`); }
    }
    if (bout.grudge) { feud(H, -30); lines.push(win ? $t('sim.applyBoutResult.the_feud_with_house_cools_for', { house: bout.house }) : $t('sim.applyBoutResult.house_consider_the_debt_paid', { house: bout.house })); }
  }
  if (win && mine.length > 1 && chance(0.3)) {             // men who win side by side sometimes become friends
    const alive = mine.map(f => f.g).filter(g => G.roster.includes(g));
    pairs: for (const a of alive) for (const b of alive) {
      if (a !== b && makeBond(a, b, 'friend')) { lines.push($t('sim.applyBoutResult.name_and_name2_fought_back_to', { name: a.name, name2: b.name })); break pairs; }
    }
  }
  for (const f of mine) {                                    // a promise of freedom falls due
    const g = f.g;
    if (win && G.roster.includes(g) && g.promise && g.wins >= g.promise.at && !G.pendingEvent) G.pendingEvent = { id: 'promiseDue', c: { g: g.id } };
  }
  if (win) { favor('magistrate', bout.death ? 2 : 1); if (avgExc > 0.4) favor('guild', 2); }
  if (G.patrons.temple >= 80) mine.forEach(f => { if (G.roster.includes(f.g) && f.g.injury > 1) f.g.injury--; });       // the temple's own surgeons
  { const r = G.request;
    if (r && !r.done && r.day === G.day && win) {
      if (r.type === 'wins') { r.got++; if (r.got >= r.need) fulfilRequest(lines); }
      else if (r.type === 'show' && avgExc >= 0.45) fulfilRequest(lines);
      else if (r.type === 'stake' && wager >= r.need && wagerGain > 0) fulfilRequest(lines);
    } }
  if (G.fix) {
    if (!win) { purse += G.fix.pay; favor('guild', 8); lines.push($t('sim.applyBoutResult.as_agreed_pay_denarii_change', { pay: G.fix.pay })); }
    else { favor('guild', -15); lines.push(`<span class="bad">${$t('sim.applyBoutResult.the_guild_men_who_paid_for_your')}</span>`); }
    G.fix = null;
  }
  // a run of victories, and what it is worth
  if (win) { G.streak = (G.streak || 0) + 1; G.bestStreak = Math.max(G.bestStreak || 0, G.streak); }
  else { if ((G.streak || 0) >= 3) lines.push(`<span class="dim">${$t('sim.applyBoutResult.a_run_of_streak_victories_ends', { streak: G.streak })}</span>`); G.streak = 0; }
  // the championship changes hands, or does not
  if (bout.title && mine.length && foes.length) {
    const man = mine[0].g, foe = foes[0].g;
    if (win && !bout.defence) {
      G.title = { house: null, gid: man.id, name: man.name, defences: 0 };
      if (G.roster.includes(man)) addStory(man, $t('sim.applyBoutResult.took_the_championship_of_the'));
      favor('magistrate', 3);
      lines.push(`<span class="gold">${$t('sim.applyBoutResult.name_is_champion_of_the_arena', { name: man.name })}</span>`);
    } else if (win) {
      G.title.defences++;
      lines.push(`<span class="gold">${$t('sim.applyBoutResult.name_keeps_the_championship', { name: man.name, defences: G.title.defences, v: G.title.defences === 1 ? '' : 's' })}</span>`);
    } else if (bout.defence) {
      G.title = H && H.roster.includes(foe) ? { house: H.id, gid: foe.id, name: foe.name, defences: 0 } : null;
      lines.push(`<span class="bad">${$t('sim.applyBoutResult.the_championship_goes_to_name_of', { name: foe.name, house: bout.house })}</span>`);
    } else if (G.title) G.title.defences++;
  }
  // the festival's own bouts count towards its crown
  if (win && bout.fest && G.festival && G.festival.day === G.day && !G.festival.crowned) {
    G.festival.won = (G.festival.won || 0) + 1;
    if (G.festival.won >= crownNeed()) crownFestival(lines);
  }
  // every bout on the card fought and won: the day is yours
  let sweep = 0;
  if (G.bouts && G.bouts.includes(bout)) {
    const R = G.dayRec && G.dayRec.day === G.day ? G.dayRec : (G.dayRec = { day: G.day, w: 0, l: 0 });
    if (win) R.w++; else R.l++;
    if (win && !R.l && R.w >= 3 && G.bouts.every(b => b.done || b === bout)) {
      sweep = round5(PURSE[tier()] * 0.6); purse += sweep; G.sweeps = (G.sweeps || 0) + 1; fameGain += Math.round(FAME[tier()] * 0.5); favor('magistrate', 2);
      lines.push(`<span class="gold">${$t('sim.applyBoutResult.every_bout_on_the_card_fought', { sweep })}</span>`);
    }
  }
  G.denarii += purse + wagerGain;
  G.fame += fameGain;
  bout.done = true;
  bout.res = { win, purse, fame: fameGain, bet: wager ? wagerGain - wager : 0, men: mine.map(f => f.g.name), dead: dead.map(g => g.name), kills, exc: Math.round(avgExc * 100) };
  if (bout.tourney) advanceTourney(win, lines);
  if (bout.final && win) G.won = true;
  if (bout.final && !win) { const drop = Math.min(G.fame, FINAL_LOSS); G.fame -= drop; G.finalBar = G.day + FINAL_WAIT; lines.push(`<span class="bad">${$t('sim.applyBoutResult.beaten_before_the_emperor_rome', { drop, FINAL_WAIT })}</span>`); log($t('sim.applyBoutResult.beaten_at_the_emperors_games', { drop, FINAL_WAIT }), 'bad'); }
  if (win) {                                  // what goes in the book of records
    const who = mine.map(f => f.g.name).join(' & ');
    setRecord('purse', purse, who, bout.house, true); setRecord('fame', fameGain, who, bout.house, true); setRecord('wager', wagerGain, who, bout.house, true);
    setRecord('crowd', Math.round(avgExc * 100), who, bout.house, true); setRecord('long', Math.round(B.time), who, bout.house, true);
    if (!B.decision) setRecord('quick', Math.round(B.time * 10) / 10, who, bout.house, false);
  }
  checkDeeds(lines);
  if (houseEmpty()) beginRuin('empty');
  save();
  return { win, lines, purse, fameGain, wager, wagerGain, avgExc, sweep, kind: kind || 'win' };
}

// ---------- random events ----------

const fit = () => G.roster.filter(g => g.injury <= 0 && !g.away);
const gn = id => { const g = byId(id); return g ? g.name : 'someone'; };
// small things the events below do over and over
const evMor = (g, d) => { if (g) g.morale = clamp(g.morale + d, 0, 100); };
const evAllMor = d => G.roster.forEach(g => evMor(g, d));
const evTire = (g, d) => { if (g) g.fatigue = clamp(g.fatigue + d, 0, 100); };
const evDays = n => `${n} week${n === 1 ? '' : 's'}`;
const evBest = (list, f) => list.slice().sort((a, b) => f(b) - f(a))[0];
const evPower = g => g.stats.str + g.stats.agi + g.stats.skl;

const EVENTS = {
  feast: {
    title: $t('sim.EVENTS.feast.a_magistrates_banquet'),
    can: () => fit().length > 0,
    make: () => ({ g: pick(fit()).id, pay: 50 + tier() * 40 }),
    text: c => `${$t('sim.EVENTS.feast.a_magistrate_wants_to_hire_name', { name: gn(c.g), pay: c.pay })}`,
    opts: [
      { label: c => $t('sim.EVENTS.feast.send_him_pay_denarii_very_tiring', { pay: c.pay }), run: c => { const g = byId(c.g); G.denarii += c.pay; if (g) g.fatigue = clamp(g.fatigue + 35, 0, 100); return $t('sim.EVENTS.feast.name_comes_back_at_dawn', { name: gn(c.g), pay: c.pay }); } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.feast.you_refuse_the_magistrates') },
    ],
  },
  trainer: {
    title: $t('sim.EVENTS.trainer.a_retired_champion'),
    can: () => fit().length > 0 && G.denarii >= 60,
    make: () => ({ g: pick(fit()).id, cost: 60 + tier() * 30 }),
    text: c => `${$t('sim.EVENTS.trainer.a_retired_gladiator_who_won_his', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('sim.EVENTS.trainer.pay_cost_denarii_skill_1', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const g = byId(c.g); G.denarii -= c.cost; if (g && g.stats.skl < STAT_CAP) g.stats.skl++; return $t('sim.EVENTS.trainer.after_a_day_of_his_training_name', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.trainer.send_him_away'), run: () => $t('sim.EVENTS.trainer.he_shrugs_and_goes_off_to_offer') },
    ],
  },
  fever: {
    title: $t('sim.EVENTS.fever.fever_in_the_barracks'),
    can: () => G.roster.length >= 2,
    make: () => ({ cost: 20 + 12 * G.roster.length }),
    text: c => $t('sim.EVENTS.fever.two_of_your_men_have_woken_with', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.fever.pay_the_physician_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.fever.the_physician_gives_the_men'); } },
      { label: () => $t('sim.EVENTS.fever.do_nothing_men_may_fall_sick'), run: () => {
        const sick = fit().filter(() => chance(0.4));
        sick.forEach(g => { g.injury = rint(2, 4); });
        return sick.length ? $t('sim.EVENTS.fever.the_fever_spreads_join_v_too', { join: sick.map(g => g.name).join(', '), v: sick.length > 1 ? $t('sim.EVENTS.fever.are') : $t('sim.EVENTS.fever.is') }) : $t('sim.EVENTS.fever.you_are_lucky_the_fever_passes');
      } },
    ],
  },
  brawl: {
    title: $t('sim.EVENTS.brawl.a_fight_in_the_mess_hall'),
    can: () => fit().length >= 2,
    make: () => { const f = fit().slice().sort(() => Math.random() - 0.5); return { a: f[0].id, b: f[1].id }; },
    text: c => `${$t('sim.EVENTS.brawl.name_and_name2_have_had_a_fist', { name: gn(c.a), name2: gn(c.b) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.brawl.whip_them_both_morale_12_each'), run: c => { [c.a, c.b].forEach(id => { const g = byId(id); if (g) g.morale = clamp(g.morale - 12, 0, 100); }); return $t('sim.EVENTS.brawl.both_men_are_whipped_and_there'); } },
      { label: () => $t('sim.EVENTS.brawl.let_them_fight_it_out_may_end'), run: c => {
        if (chance(0.5)) { const g = byId(chance(0.5) ? c.a : c.b); if (g) { g.injury = rint(2, 3); const a = byId(c.a), b = byId(c.b); if (a && b) makeBond(a, b, 'rival'); return $t('sim.EVENTS.brawl.the_fight_ends_badly_name_has_a', { name: g.name, injury: g.injury, v: g.injury === 1 ? "" : "s" }); } }
        [c.a, c.b].forEach(id => { const g = byId(id); if (g) g.morale = clamp(g.morale + 8, 0, 100); });
        const a = byId(c.a), b = byId(c.b); if (a && b) makeBond(a, b, 'friend');
        return $t('sim.EVENTS.brawl.they_fight_until_both_are_tired');
      } },
    ],
  },
  volunteer: {
    title: $t('sim.EVENTS.volunteer.a_volunteer_at_the_gate'),
    can: () => G.roster.length < capacity(),
    make: () => ({ fee: 40 + tier() * 40, g: makeGladiator(19 + tier() * 8 + rint(0, 5)) }),
    text: c => `${$t('sim.EVENTS.volunteer.name_of_origin_is_a_free_man', { name: c.g.name, origin: c.g.origin, name2: CLASSES[c.g.cls].name, fee: c.fee })}`,
    opts: [
      { label: c => $t('sim.EVENTS.volunteer.pay_his_debts_and_take_him_fee', { fee: c.fee }), ok: c => G.denarii >= c.fee && G.roster.length < capacity(), run: c => { G.denarii -= c.fee; welcome(c.g); G.roster.push(c.g); if (!c.g.story) c.g.story = []; addStory(c.g, $t('sim.EVENTS.volunteer.a_free_man_who_swore_the_oath_to')); return $t('sim.EVENTS.volunteer.you_pay_his_debts_name_swears', { name: c.g.name }); } },
      { label: () => $t('sim.EVENTS.volunteer.turn_him_away'), run: () => $t('sim.EVENTS.volunteer.you_turn_him_away_and_he_walks') },
    ],
  },
  gift: {
    title: $t('sim.EVENTS.gift.a_gift_of_wine'),
    can: () => G.roster.some(g => g.wins > 0),
    make: () => ({ g: pick(G.roster.filter(g => g.wins > 0)).id, sell: 30 + tier() * 25 }),
    text: c => `${$t('sim.EVENTS.gift.a_large_jar_of_expensive_wine', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.gift.share_it_among_the_men_morale_10'), run: () => { G.roster.forEach(g => { g.morale = clamp(g.morale + 10, 0, 100); }); return $t('sim.EVENTS.gift.the_men_drink_it_together_and'); } },
      { label: c => $t('sim.EVENTS.gift.sell_it_sell_denarii', { sell: c.sell }), run: c => { G.denarii += c.sell; return $t('sim.EVENTS.gift.you_sell_the_wine_for_sell', { sell: c.sell }); } },
    ],
  },
  merchant: {
    title: $t('sim.EVENTS.merchant.the_grain_merchant_cheats_you'),
    can: () => G.roster.length > 0,
    make: () => ({ loss: 20 + tier() * 15 }),
    text: c => $t('sim.EVENTS.merchant.the_grain_merchant_has_delivered', { loss: c.loss }),
    opts: [
      { label: c => $t('sim.EVENTS.merchant.buy_the_missing_grain_loss', { loss: c.loss }), run: c => { G.denarii -= c.loss; return $t('sim.EVENTS.merchant.you_pay_loss_denarii_for_the', { loss: c.loss }); } },
      { label: () => $t('sim.EVENTS.merchant.send_your_biggest_man_to'), run: c => {
        if (chance(0.55)) { G.denarii += c.loss; return $t('sim.EVENTS.merchant.the_merchant_is_frightened_he', { loss: c.loss }); }
        G.denarii -= c.loss * 2; return $t('sim.EVENTS.merchant.the_merchant_complains_to_his', { v: c.loss * 2 });
      } },
    ],
  },
  dinner: {
    title: $t('sim.EVENTS.dinner.the_magistrates_dinner'),
    can: () => G.denarii >= 30,
    make: () => ({ cost: 30 + tier() * 30 }),
    text: c => $t('sim.EVENTS.dinner.the_magistrate_is_giving_a', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.dinner.go_and_bring_a_gift_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; favor('magistrate', 10); return $t('sim.EVENTS.dinner.the_magistrate_is_pleased_with'); } },
      { label: () => $t('sim.EVENTS.dinner.stay_at_home_magistrate_favour_6'), run: () => { favor('magistrate', -6); return $t('sim.EVENTS.dinner.you_stay_at_home_and_the'); } },
    ],
  },
  fix: {
    title: $t('sim.EVENTS.fix.an_offer_to_lose_on_purpose'),
    can: () => !G.fix && fit().length > 0 && daysToGames() <= 3,
    make: () => ({ pay: 80 + tier() * 90 }),
    text: c => $t('sim.EVENTS.fix.a_man_who_works_for_the_grain', { pay: c.pay }),
    opts: [
      { label: c => $t('sim.EVENTS.fix.agree_to_lose_your_next_bout_pay', { pay: c.pay }), run: c => { G.fix = { pay: c.pay }; return $t('sim.EVENTS.fix.you_agree_if_your_school_loses', { pay: c.pay }); } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.fix.you_refuse_he_shrugs_and_goes_to') },
    ],
  },
  vigil: {
    title: $t('sim.EVENTS.vigil.the_priests_of_nemesis'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 25 + tier() * 20 }),
    text: c => $t('sim.EVENTS.vigil.priests_of_nemesis_the_goddess', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.vigil.make_the_offering_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; favor('temple', 10); G.roster.forEach(g => { g.morale = clamp(g.morale + 5, 0, 100); }); return $t('sim.EVENTS.vigil.you_pay_and_the_priests_bless'); } },
      { label: () => $t('sim.EVENTS.vigil.send_them_away_temple_favour_5'), run: () => { favor('temple', -5); G.roster.forEach(g => { g.morale = clamp(g.morale - 4, 0, 100); }); return $t('sim.EVENTS.vigil.you_send_the_priests_away_with'); } },
    ],
  },
  sponsor: {
    title: $t('sim.EVENTS.sponsor.the_guild_wants_its_mark_on_your'),
    can: () => G.roster.some(g => g.wins > 0),
    make: () => ({ g: pick(G.roster.filter(g => g.wins > 0)).id, pay: 40 + tier() * 40 }),
    text: c => `${$t('sim.EVENTS.sponsor.the_grain_guild_offers_pay', { pay: c.pay, name: gn(c.g) })}`,
    opts: [
      { label: c => $t('sim.EVENTS.sponsor.accept_pay_denarii_guild_favour', { pay: c.pay }), run: c => { G.denarii += c.pay; favor('guild', 8); favor('magistrate', -4); return $t('sim.EVENTS.sponsor.the_guilds_symbol_is_painted_on', { pay: c.pay }); } },
      { label: () => $t('sim.EVENTS.sponsor.refuse_guild_favour_3'), run: () => { favor('guild', -3); return $t('sim.EVENTS.sponsor.you_refuse_and_the_guild_takes'); } },
    ],
  },
  poach: {
    title: $t('sim.EVENTS.poach.a_rival_wants_to_buy_your'),
    can: () => G.roster.length > 2 && fit().some(g => g.wins >= 2),
    make: () => { const g = pick(fit().filter(x => x.wins >= 2)); return { g: g.id, h: pick(G.houses).id, pay: Math.round(value(g) * 1.3 / 5) * 5 }; },
    text: c => `${$t('sim.EVENTS.poach.lanista_of_name_has_watched', { lanista: houseDef(c.h).lanista, name: houseDef(c.h).name, name2: gn(c.g), pay: c.pay })}`,
    opts: [
      { label: c => $t('sim.EVENTS.poach.sell_him_pay_denarii_morale_5', { pay: c.pay }), run: c => {
        const g = byId(c.g); if (!g) return $t('sim.EVENTS.poach.the_deal_falls_through');
        G.roster = G.roster.filter(x => x !== g); G.denarii += c.pay; departed(g, 'sold');
        g.wish = null; g.promise = null; g.lostTo = null;
        g.gear = null; g.weapon = clamp(tier() - 1, 0, 3); g.armor = clamp(tier() - 1, 0, 3);   // his new house kits him out
        g.house = c.h; g.vs = { w: 0, l: 0 }; g.slew = []; g.exYours = true; g.hp = maxHp(g); g.fatigue = 0; g.activity = 'rest';
        houseOf(c.h).roster.push(g);
        G.roster.forEach(x => { x.morale = clamp(x.morale - 5, 0, 100); });
        return $t('sim.EVENTS.poach.you_sell_name_for_pay_denarii', { name: g.name, pay: c.pay, name2: houseDef(c.h).name });
      } },
      { label: () => $t('sim.EVENTS.poach.refuse_feud_5'), run: c => { feud(houseOf(c.h), 5); return $t('sim.EVENTS.poach.you_refuse_name_takes_it_as_an', { name: houseDef(c.h).name }); } },
    ],
  },
  poison: {
    title: $t('sim.EVENTS.poison.a_fighter_has_been_poisoned'),
    can: () => fit().length > 0 && G.houses.some(H => H.grudge >= 30),
    make: () => ({ g: pick(fit()).id, h: G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0].id, cost: 30 + tier() * 25 }),
    text: c => `${$t('sim.EVENTS.poison.name_is_suddenly_very_sick_it', { name: gn(c.g), name2: houseDef(c.h).name })}`,
    opts: [
      { label: c => $t('sim.EVENTS.poison.pay_a_physician_cost_denarii_out', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; const g = byId(c.g); if (g) g.injury = 1; return $t('sim.EVENTS.poison.the_physician_treats_him_he_will'); } },
      { label: () => $t('sim.EVENTS.poison.leave_him_to_recover_alone_out_3'), run: c => { const g = byId(c.g); if (!g) return $t('sim.EVENTS.poison.it_passes'); g.injury = rint(3, 5); return $t('sim.EVENTS.poison.he_recovers_slowly_without_a', { injury: g.injury }); } },
      { label: () => $t('sim.EVENTS.poison.accuse_them_to_the_magistrate'), ok: () => G.patrons.magistrate >= 40, run: c => {
        const H = houseOf(c.h); H.prestige = Math.max(0, H.prestige - 30); feud(H, 10); favor('magistrate', -5);
        const g = byId(c.g); if (g) g.injury = 2;
        return $t('sim.EVENTS.poison.the_magistrate_believes_you_he', { name: houseDef(c.h).name });
      } },
    ],
  },
  truce: {
    title: $t('sim.EVENTS.truce.a_rival_offers_peace'),
    can: () => G.houses.some(H => H.grudge >= 25),
    make: () => ({ h: G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0].id, cost: 40 + tier() * 40 }),
    text: c => $t('sim.EVENTS.truce.lanista_of_name_sends_you_a', { lanista: houseDef(c.h).lanista, name: houseDef(c.h).name, cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.truce.send_the_gift_cost_denarii_feud', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; feud(houseOf(c.h), -30); return $t('sim.EVENTS.truce.you_send_the_gift_and_they_send'); } },
      { label: () => $t('sim.EVENTS.truce.send_nothing'), run: () => $t('sim.EVENTS.truce.you_send_their_messenger_home') },
    ],
  },
  kinship: {
    title: $t('sim.EVENTS.kinship.two_fighters_are_becoming'),
    can: () => !!unbondedPair(),
    make: () => { const p = unbondedPair(); return { a: p[0].id, b: p[1].id }; },
    text: c => `${$t('sim.EVENTS.kinship.name_and_name2_have_started', { name: gn(c.a), name2: gn(c.b) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.kinship.let_them_be_friends'), run: c => { const a = byId(c.a), b = byId(c.b); return a && b && makeBond(a, b, 'friend') ? $t('sim.EVENTS.kinship.name_and_name2_are_now_friends', { name: a.name, name2: b.name }) : $t('sim.EVENTS.kinship.in_the_end_nothing_comes_of_it'); } },
      { label: () => $t('sim.EVENTS.kinship.keep_them_apart_morale_4_each'), run: c => { [c.a, c.b].forEach(id => { const g = byId(id); if (g) g.morale = clamp(g.morale - 4, 0, 100); }); return $t('sim.EVENTS.kinship.you_give_them_separate_cells_and'); } },
    ],
  },
  rivalry: {
    title: $t('sim.EVENTS.rivalry.two_fighters_are_falling_out'),
    can: () => !!unbondedPair(),
    make: () => { const p = unbondedPair(); return { a: p[0].id, b: p[1].id }; },
    text: c => `${$t('sim.EVENTS.rivalry.name_has_been_telling_everyone', { name: gn(c.a), name2: gn(c.b), name3: gn(c.b) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.rivalry.let_them_be_rivals'), run: c => { const a = byId(c.a), b = byId(c.b); return a && b && makeBond(a, b, 'rival') ? $t('sim.EVENTS.rivalry.the_two_men_are_now_rivals_they') : $t('sim.EVENTS.rivalry.the_quarrel_is_forgotten_after_a'); } },
      { label: () => $t('sim.EVENTS.rivalry.make_them_shake_hands_may_make'), run: c => {
        const a = byId(c.a), b = byId(c.b);
        if (a && b && chance(0.5) && makeBond(a, b, 'friend')) return $t('sim.EVENTS.rivalry.to_everyones_surprise_it_works');
        [a, b].forEach(g => { if (g) g.morale = clamp(g.morale - 4, 0, 100); });
        return $t('sim.EVENTS.rivalry.they_shake_hands_but_neither_of');
      } },
    ],
  },
  rematch: {
    title: $t('sim.EVENTS.rematch.a_fighter_wants_a_rematch'),
    can: () => fit().some(g => g.lostTo && !g.wish),
    make: () => ({ g: pick(fit().filter(x => x.lostTo && !x.wish)).id }),
    text: c => { const g = byId(c.g), L = g && g.lostTo; return L ? `${$t('sim.EVENTS.rematch.name_cannot_forget_being_beaten', { name: g.name, name2: L.name, name3: houseDef(L.hid).name })}` : $t('sim.EVENTS.rematch.a_fighter_cannot_forget_an_old'); },
    opts: [
      { label: () => $t('sim.EVENTS.rematch.promise_him_the_rematch_morale_8'), run: c => {
        const g = byId(c.g); if (!g || !g.lostTo) return $t('sim.EVENTS.rematch.the_moment_has_passed');
        g.wish = { type: 'rematch', hid: g.lostTo.hid, gid: g.lostTo.gid, name: g.lostTo.name };
        g.morale = clamp(g.morale + 8, 0, 100); addStory(g, $t('sim.EVENTS.rematch.vowed_to_face_name_again', { name: g.wish.name }));
        return $t('sim.EVENTS.rematch.you_promise_it_name_will_get_his', { name: g.name, name2: g.wish.name });
      } },
      { label: () => $t('sim.EVENTS.rematch.tell_him_to_forget_it_morale_8'), run: c => { const g = byId(c.g); if (g) { g.lostTo = null; g.morale = clamp(g.morale - 8, 0, 100); } return $t('sim.EVENTS.rematch.he_accepts_it_but_he_is_unhappy'); } },
    ],
  },
  freedom: {
    title: $t('sim.EVENTS.freedom.a_fighter_asks_about_his_freedom'),
    can: () => G.roster.length > 2 && home().some(g => g.wins >= 6 && g.rank >= 2 && !g.promise && !g.askedFree),
    make: () => ({ g: pick(home().filter(x => x.wins >= 6 && x.rank >= 2 && !x.promise && !x.askedFree)).id, more: 3 }),
    text: c => { const g = byId(c.g); return `${$t('sim.EVENTS.freedom.name_asks_to_speak_with_you', { name: gn(c.g), v: g ? g.wins : $t('sim.EVENTS.freedom.many') })}`; },
    opts: [
      { label: c => $t('sim.EVENTS.freedom.promise_to_free_him_after_more', { more: c.more }), run: c => {
        const g = byId(c.g); if (!g) return $t('sim.EVENTS.rematch.the_moment_has_passed');
        g.promise = { at: g.wins + c.more }; g.askedFree = true; g.morale = clamp(g.morale + 15, 0, 100);
        addStory(g, $t('sim.EVENTS.freedom.was_promised_his_freedom_after', { more: c.more }));
        return $t('sim.EVENTS.freedom.you_promise_to_free_name_after', { name: g.name, more: c.more });
      } },
      { label: () => $t('sim.EVENTS.freedom.promise_nothing_morale_10'), run: c => { const g = byId(c.g); if (g) { g.askedFree = true; g.morale = clamp(g.morale - 10, 0, 100); } return $t('sim.EVENTS.freedom.you_promise_him_nothing_he_says'); } },
    ],
  },
  promiseDue: {
    title: $t('sim.EVENTS.promiseDue.time_to_keep_your_promise'),
    auto: true,                      // raised when the victories are won, never at random
    can: () => G.roster.some(g => g.promise && g.wins >= g.promise.at),
    make: () => ({ g: G.roster.find(g => g.promise && g.wins >= g.promise.at).id }),
    text: c => `${$t('sim.EVENTS.promiseDue.name_has_won_all_the_fights_you', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.promiseDue.free_him_you_lose_him_fame'), run: c => {
        const g = byId(c.g); if (!g) return $t('sim.EVENTS.promiseDue.he_is_gone');
        const gain = freeMan(g);
        log($t('sim.EVENTS.promiseDue.name_is_given_the_wooden_sword', { name: g.name, gain }), 'gold');
        return $t('sim.EVENTS.promiseDue.you_give_name_the_wooden_sword', { name: g.name, gain });
      } },
      { label: () => $t('sim.EVENTS.promiseDue.break_your_promise_you_keep_him'), run: c => {
        const g = byId(c.g); if (!g) return $t('sim.EVENTS.promiseDue.he_is_gone');
        g.promise = null; g.morale = 5;
        if (!g.traits.includes('embittered')) g.traits.push('embittered');
        addStory(g, $t('sim.EVENTS.promiseDue.was_promised_his_freedom_and'));
        G.roster.forEach(x => { if (x !== g) x.morale = clamp(x.morale - 12, 0, 100); });
        return $t('sim.EVENTS.promiseDue.you_refuse_to_free_him_name_goes', { name: g.name });
      } },
    ],
  },
  leave: {
    title: $t('sim.EVENTS.leave.a_fighter_asks_for_a_night_off'),
    can: () => fit().length > 0 && daysToGames() >= 2,
    make: () => ({ g: pick(fit()).id }),
    text: c => `${$t('sim.EVENTS.leave.name_asks_you_to_let_him_spend_a', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.leave.let_him_go_morale_15_he_may_come'), run: c => {
        const g = byId(c.g); if (!g) return $t('sim.EVENTS.leave.he_thinks_better_of_it');
        g.morale = clamp(g.morale + 15, 0, 100);
        if (chance(0.4)) { g.fatigue = clamp(g.fatigue + 25, 0, 100); return $t('sim.EVENTS.leave.name_comes_back_at_dawn_happy', { name: g.name }); }
        return $t('sim.EVENTS.leave.name_comes_back_in_good_time', { name: g.name });
      } },
      { label: () => $t('sim.EVENTS.leave.refuse_morale_6'), run: c => { const g = byId(c.g); if (g) g.morale = clamp(g.morale - 6, 0, 100); return $t('sim.EVENTS.leave.you_refuse_and_he_goes_back_to'); } },
    ],
  },

  // ---- what a feud brings to your door ----
  slander: {
    title: $t('sim.EVENTS.slander.a_rival_is_spreading_lies_about'),
    can: () => G.houses.some(H => H.grudge >= 25),
    make: () => ({ h: G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0].id, cost: 30 + tier() * 30 }),
    text: c => $t('sim.EVENTS.slander.lanista_of_name_is_paying_men_to', { lanista: houseDef(c.h).lanista, name: houseDef(c.h).name }),
    opts: [
      { label: c => $t('sim.EVENTS.slander.pay_to_spread_stories_about_them', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; const H = houseOf(c.h); H.prestige = Math.max(0, H.prestige - 12); feud(H, 6); return $t('sim.EVENTS.slander.you_pay_men_to_spread_stories', { name: houseDef(c.h).name }); } },
      { label: () => $t('sim.EVENTS.slander.challenge_their_champion_fame_2'), ok: c => !houseOf(c.h).called, run: c => { const H = houseOf(c.h); H.called = true; feud(H, 8); G.fame += 2; return $t('sim.EVENTS.slander.you_challenge_them_publicly'); } },
      { label: () => $t('sim.EVENTS.slander.ignore_it_lose_fame'), run: () => { const f = 4 + tier() * 2; G.fame = Math.max(0, G.fame - f); return $t('sim.EVENTS.slander.you_do_nothing_the_talk_dies', { f }); } },
    ],
  },
  editorsEar: {
    title: $t('sim.EVENTS.editorsEar.a_rival_has_bribed_the_games'),
    can: () => fit().length > 0 && daysToGames() <= 3 && G.houses.some(H => H.grudge >= 40),
    make: () => ({ h: G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0].id, cost: 50 + tier() * 50 }),
    text: c => $t('sim.EVENTS.editorsEar.your_steward_has_learned_that', { name: houseDef(c.h).name }),
    opts: [
      { label: c => $t('sim.EVENTS.editorsEar.pay_the_official_more_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.editorsEar.the_official_takes_your_money_as'); } },
      { label: () => $t('sim.EVENTS.editorsEar.report_it_to_the_magistrate'), ok: () => G.patrons.magistrate >= 40, run: c => { const H = houseOf(c.h); H.prestige = Math.max(0, H.prestige - 20); feud(H, 10); favor('magistrate', -3); return $t('sim.EVENTS.editorsEar.the_official_is_whipped_and_name', { name: houseDef(c.h).name }); } },
      { label: () => $t('sim.EVENTS.editorsEar.do_nothing_your_men_spared_less'), run: () => { G.rigged = G.day + daysToGames(); return $t('sim.EVENTS.editorsEar.you_do_nothing_at_the_next_games'); } },
    ],
  },
  arson: {
    title: $t('sim.EVENTS.arson.a_rival_has_set_fire_to_your'),
    can: () => G.houses.some(H => H.grudge >= 45),
    make: () => ({ h: G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0].id, cost: 50 + tier() * 40 }),
    text: c => $t('sim.EVENTS.arson.someone_set_fire_to_your', { name: houseDef(c.h).name }),
    opts: [
      { label: c => $t('sim.EVENTS.arson.rebuild_it_properly_and_take_no', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.arson.you_pay_to_rebuild_the_store_and'); } },
      { label: c => $t('sim.EVENTS.arson.burn_their_stable_in_revenge_v', { v: Math.round(c.cost / 2) }), run: c => {
        const H = houseOf(c.h); G.denarii -= Math.round(c.cost / 2); feud(H, 20); H.prestige = Math.max(0, H.prestige - 20); evAllMor(5);
        if (chance(0.3)) { favor('magistrate', -8); return $t('sim.EVENTS.arson.two_nights_later_their_stable'); }
        return $t('sim.EVENTS.arson.two_nights_later_their_stable_2');
      } },
      { label: c => $t('sim.EVENTS.arson.make_cheap_repairs_v_denarii', { v: Math.round(c.cost / 3) }), run: c => { G.denarii -= Math.round(c.cost / 3); evAllMor(-5); return $t('sim.EVENTS.arson.your_men_patch_the_store_as_well'); } },
    ],
  },
  defector: {
    title: $t('sim.EVENTS.defector.a_rivals_fighter_wants_to_join'),
    can: () => G.houses.some(H => H.roster.length >= 3),
    make: () => { const H = pick(G.houses.filter(X => X.roster.length >= 3)), g = H.roster.slice().sort((a, b) => statSum(a) - statSum(b))[0]; return { h: H.id, r: g.id, pay: Math.round(value(g) * 0.5 / 5) * 5 }; },
    text: c => { const g = houseOf(c.h).roster.find(x => x.id === c.r); return g ? `${$t('sim.EVENTS.defector.name_a_name2_who_fights_for', { name: g.name, name2: CLASSES[g.cls].name, name3: houseDef(c.h).name, lanista: houseDef(c.h).lanista })}` : $t('sim.EVENTS.defector.there_was_a_man_at_the_back_gate'); },
    opts: [
      { label: () => $t('sim.EVENTS.defector.take_him_in_feud_15'), ok: c => G.roster.length < capacity() && !!houseOf(c.h).roster.find(x => x.id === c.r), run: c => { const H = houseOf(c.h), g = H.roster.find(x => x.id === c.r); takeRival(g); feud(H, 15); return $t('sim.EVENTS.defector.name_joins_your_school_name2', { name: g.name, name2: houseDef(c.h).name }); } },
      { label: c => $t('sim.EVENTS.defector.sell_him_back_to_them_pay', { pay: c.pay }), run: c => { G.denarii += c.pay; feud(houseOf(c.h), -5); evAllMor(-3); return $t('sim.EVENTS.defector.lanista_pays_you_pay_denarii_to', { lanista: houseDef(c.h).lanista, pay: c.pay }); } },
      { label: () => $t('sim.EVENTS.defector.send_him_back_for_nothing_feud'), run: c => { feud(houseOf(c.h), -10); return $t('sim.EVENTS.defector.two_of_your_men_walk_him_back_to', { lanista: houseDef(c.h).lanista }); } },
    ],
  },

  // ---- the yard and the barracks ----
  roof: {
    title: $t('sim.EVENTS.roof.the_barracks_roof_is_leaking'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 35 + tier() * 30 }),
    text: c => $t('sim.EVENTS.roof.last_nights_storm_blew_tiles_off', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.roof.pay_the_roofer_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.roof.the_roofer_fixes_it_the_same_day'); } },
      { label: () => $t('sim.EVENTS.roof.have_the_men_fix_it_tiring'), run: () => { fit().forEach(g => evTire(g, 14)); evAllMor(-2); return $t('sim.EVENTS.roof.your_men_spend_a_day_on_the_roof'); } },
      { label: () => $t('sim.EVENTS.roof.leave_it_morale_7_men_may_fall'), run: () => {
        evAllMor(-7); const sick = fit().filter(() => chance(0.25)).slice(0, 2); sick.forEach(g => { g.injury = rint(1, 3); });
        return sick.length ? $t('sim.EVENTS.roof.the_men_sleep_in_wet_beds_morale', { join: sick.map(g => g.name).join(' and '), v: sick.length > 1 ? $t('sim.EVENTS.roof.fall') : $t('sim.EVENTS.roof.falls') }) : $t('sim.EVENTS.roof.the_men_sleep_in_wet_beds_and');
      } },
    ],
  },
  rats: {
    title: $t('sim.EVENTS.rats.rats_in_the_grain_store'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 20 + tier() * 15 }),
    text: c => $t('sim.EVENTS.rats.the_cook_has_found_rats_in_the', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.rats.hire_the_rat_catcher_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.rats.the_rat_catcher_and_his_dogs'); } },
      { label: () => $t('sim.EVENTS.rats.have_the_men_hunt_them_morale_4'), run: () => { evAllMor(4); fit().forEach(g => evTire(g, 6)); return $t('sim.EVENTS.rats.the_men_make_a_contest_of_it_and'); } },
      { label: () => $t('sim.EVENTS.rats.ignore_it_may_cost_more_later'), run: c => { if (chance(0.65)) { G.denarii -= c.cost * 2; return $t('sim.EVENTS.rats.within_a_week_the_rats_have', { v: c.cost * 2 }); } return $t('sim.EVENTS.rats.you_are_lucky_a_stray_cat_moves'); } },
    ],
  },
  rain: {
    title: $t('sim.EVENTS.rain.a_week_of_rain'),
    can: () => fit().length > 0,
    make: () => ({}),
    text: () => $t('sim.EVENTS.rain.it_has_rained_for_four_days_and'),
    opts: [
      { label: () => $t('sim.EVENTS.rain.train_in_the_mud_agility'), run: () => {
        fit().forEach(g => { addProg(g, 'agi', 1.2); evTire(g, 8); });
        const g = chance(0.3) ? pick(fit()) : null; if (g) { g.injury = rint(1, 2); return $t('sim.EVENTS.rain.the_men_train_in_the_mud_which', { name: g.name, evDays: evDays(g.injury) }); }
        return $t('sim.EVENTS.rain.the_men_train_in_the_mud_which_2');
      } },
      { label: () => $t('sim.EVENTS.rain.rest_them_indoors_much_less'), run: () => { fit().forEach(g => evTire(g, -18)); evAllMor(-2); return $t('sim.EVENTS.rain.the_men_stay_indoors_and_rest'); } },
      { label: () => $t('sim.EVENTS.rain.give_them_a_day_of_dice_and_wine'), run: () => { evAllMor(7); fit().forEach(g => evTire(g, -6)); return $t('sim.EVENTS.rain.the_men_spend_the_day_drinking'); } },
    ],
  },
  heat: {
    title: $t('sim.EVENTS.heat.a_week_of_great_heat'),
    can: () => fit().length > 0,
    make: () => ({ cost: 15 + tier() * 10 }),
    text: c => $t('sim.EVENTS.heat.it_has_been_extremely_hot_for_a', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.heat.buy_shade_and_cold_water_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; fit().forEach(g => evTire(g, -12)); evAllMor(4); return $t('sim.EVENTS.heat.the_men_train_in_the_shade_with'); } },
      { label: () => $t('sim.EVENTS.heat.train_in_the_heat_anyway'), run: () => {
        fit().forEach(g => { addProg(g, 'str', 1); evTire(g, 15); });
        const g = chance(0.35) ? pick(fit()) : null; if (g) { g.injury = rint(1, 2); evMor(g, -6); return $t('sim.EVENTS.heat.the_men_train_in_the_heat_which', { name: g.name, evDays: evDays(g.injury) }); }
        return $t('sim.EVENTS.heat.the_men_train_in_the_heat_which_2');
      } },
      { label: () => $t('sim.EVENTS.heat.train_only_at_dawn_and_dusk_a'), run: () => { fit().forEach(g => evTire(g, -5)); return $t('sim.EVENTS.heat.the_men_train_in_the_cool_of_the'); } },
    ],
  },
  diceGame: {
    title: $t('sim.EVENTS.diceGame.gambling_in_the_barracks'),
    can: () => home().length >= 2,
    make: () => { const f = home().slice().sort(() => Math.random() - 0.5); return { a: f[0].id, b: f[1].id }; },
    text: c => `${$t('sim.EVENTS.diceGame.the_night_guard_reports_that_the', { name: gn(c.a), name2: gn(c.b) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.diceGame.forbid_it_morale_5'), run: () => { evAllMor(-5); return $t('sim.EVENTS.diceGame.you_take_away_the_dice_the_men'); } },
      { label: () => $t('sim.EVENTS.diceGame.allow_it_the_two_men_may_become'), run: c => {
        const a = byId(c.a), b = byId(c.b); evMor(a, 8); evMor(b, -8);
        if (a && b && chance(0.4) && makeBond(a, b, 'rival')) return $t('sim.EVENTS.diceGame.name_is_sure_that_name2_cheated', { name: b.name, name2: a.name });
        return $t('sim.EVENTS.diceGame.the_game_goes_on_name_is_pleased', { name: gn(c.a), name2: gn(c.b) });
      } },
      { label: () => $t('sim.EVENTS.diceGame.allow_it_and_take_a_share_coin'), run: () => { const cut = 10 + 5 * home().length; G.denarii += cut; evAllMor(-3); return $t('sim.EVENTS.diceGame.you_let_the_game_go_on_and_take', { cut }); } },
    ],
  },
  stray: {
    title: $t('sim.EVENTS.stray.a_stray_dog'),
    can: () => G.roster.length > 0,
    make: () => ({}),
    text: () => $t('sim.EVENTS.stray.a_hungry_stray_dog_has_started'),
    opts: [
      { label: () => $t('sim.EVENTS.stray.let_them_keep_it_5_denarii'), run: () => { evAllMor(6); G.denarii -= 5; return $t('sim.EVENTS.stray.the_men_keep_the_dog_and_it'); } },
      { label: () => $t('sim.EVENTS.stray.drive_it_away_morale_4'), run: () => { evAllMor(-4); return $t('sim.EVENTS.stray.you_have_the_dog_driven_away_the'); } },
    ],
  },
  mentor: {
    title: $t('sim.EVENTS.mentor.a_veteran_offers_to_teach'),
    can: () => home().length >= 2,
    make: () => { const h = home(), old = evBest(h, g => g.wins * 3 + evPower(g)), young = evBest(h.filter(g => g !== old), g => -evPower(g)); return { a: old.id, b: young.id, s: evBest(STATS, k => old.stats[k]) }; },
    text: c => `${$t('sim.EVENTS.mentor.name_your_most_experienced', { name: gn(c.a), name2: gn(c.b) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.mentor.let_him_teach_a_stat_1_for_the'), run: c => {
        const a = byId(c.a), b = byId(c.b); if (!a || !b) return $t('sim.EVENTS.mentor.nothing_comes_of_it');
        const up = b.stats[c.s] < STAT_CAP; if (up) b.stats[c.s]++; evTire(a, 18); evTire(b, 18);
        const friends = makeBond(a, b, 'friend');
        return $t('sim.EVENTS.mentor.name_trains_name2_hard_for_a', { name: a.name, name2: b.name, v: up ? $t('sim.EVENTS.mentor.name_gains_stat_names_1', { name: b.name, STAT_NAMES: STAT_NAMES[c.s] }) : $t('sim.EVENTS.mentor.name_had_nothing_left_to_learn', { name: b.name }), v2: friends ? $t('sim.EVENTS.mentor.the_two_men_are_now_friends') : '' });
      } },
      { label: () => $t('sim.EVENTS.mentor.refuse_training_is_the_trainers'), run: c => { evMor(byId(c.a), -6); return $t('sim.EVENTS.mentor.you_refuse_name_shrugs_and_goes', { name: gn(c.a) }); } },
    ],
  },
  runaway: {
    title: $t('sim.EVENTS.runaway.a_fighter_tried_to_escape'),
    can: () => home().length > 2,
    make: () => ({ g: evBest(home(), g => -g.morale).id, cost: 25 + tier() * 15 }),
    text: c => `${$t('sim.EVENTS.runaway.the_night_guard_caught_name', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.runaway.whip_him_in_front_of_the_others'), run: c => { const g = byId(c.g); evMor(g, -12); evTire(g, 15); G.roster.forEach(x => { if (x !== g) evMor(x, -3); }); return $t('sim.EVENTS.runaway.he_is_whipped_in_front_of_the'); } },
      { label: () => $t('sim.EVENTS.runaway.talk_to_him_morale_20_or_he_may'), run: c => {
        const g = byId(c.g); if (!g) return $t('sim.EVENTS.promiseDue.he_is_gone');
        if (chance(0.7)) { evMor(g, 20); addStory(g, $t('sim.EVENTS.runaway.tried_the_wall_and_was_talked')); return $t('sim.EVENTS.runaway.slowly_he_tells_you_about_it_a', { name: g.name }); }
        G.roster = G.roster.filter(x => x !== g); departed(g, 'deserted'); log($t('sim.EVENTS.runaway.name_deserted_in_the_night', { name: g.name }), 'bad');
        return $t('sim.EVENTS.runaway.he_listens_to_you_and_nods_but', { name: g.name });
      } },
      { label: c => $t('sim.EVENTS.runaway.pay_for_more_guards_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; evMor(byId(c.g), -5); return $t('sim.EVENTS.runaway.you_pay_for_two_more_guards_on'); } },
    ],
  },
  nightmare: {
    title: $t('sim.EVENTS.nightmare.a_fighter_dreams_of_his_death'),
    can: () => fit().length > 0,
    make: () => ({ g: pick(fit()).id, cost: 20 + tier() * 15 }),
    text: c => `${$t('sim.EVENTS.nightmare.name_woke_the_whole_barracks', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('sim.EVENTS.nightmare.pay_for_a_sacrifice_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; evMor(byId(c.g), 12); favor('temple', 4); return $t('sim.EVENTS.nightmare.a_priest_makes_a_sacrifice_to'); } },
      { label: () => $t('sim.EVENTS.nightmare.tell_him_to_forget_it_morale_9'), run: c => { const g = byId(c.g); evMor(g, -9); if (g && chance(0.25) && !g.traits.includes('nervous') && g.traits.length < 4) { g.traits.push('nervous'); return $t('sim.EVENTS.nightmare.name_says_no_more_about_it_but', { name: g.name }); } return $t('sim.EVENTS.nightmare.name_says_no_more_about_it_but_2', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.nightmare.give_him_a_week_of_rest_morale_6'), run: c => { const g = byId(c.g); evMor(g, 6); evTire(g, -20); if (g) g.activity = 'rest'; return $t('sim.EVENTS.nightmare.he_rests_for_the_day_and_by'); } },
    ],
  },
  meat: {
    title: $t('sim.EVENTS.meat.the_meat_has_gone_bad'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 20 + 6 * G.roster.length }),
    text: c => $t('sim.EVENTS.meat.the_pork_delivered_this_morning', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.meat.throw_it_out_and_buy_fresh_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.meat.you_throw_the_bad_pork_away_and'); } },
      { label: () => $t('sim.EVENTS.meat.cook_it_thoroughly_and_serve_it'), run: () => {
        if (chance(0.45)) { const sick = fit().filter(() => chance(0.5)); sick.forEach(g => { g.injury = Math.max(g.injury, 1); evTire(g, 20); }); evAllMor(-6); return sick.length ? $t('sim.EVENTS.meat.the_meat_makes_the_men_sick_join', { join: sick.map(g => g.name).join(', ') }) : $t('sim.EVENTS.meat.the_meat_upsets_the_mens'); }
        return $t('sim.EVENTS.meat.you_are_lucky_nobody_notices');
      } },
      { label: () => $t('sim.EVENTS.meat.give_them_no_meat_this_week'), run: () => { evAllMor(-4); return $t('sim.EVENTS.meat.the_men_eat_barley_and_beans_all'); } },
    ],
  },
  dig: {
    title: $t('sim.EVENTS.dig.something_buried_under_the_yard'),
    can: () => G.roster.length > 0,
    make: () => { const g = pick(G.roster), slot = pick(SLOTS), r = clamp(tier() + rint(2, 3), 2, 5), it = { slot, r, cls: g.cls }; return { slot, r, cls: g.cls, sell: Math.max(20, Math.round(itemPrice(it) * 0.5 / 5) * 5) }; },
    text: c => $t('sim.EVENTS.dig.men_digging_a_new_latrine_have', { itemName: itemName(c) }),
    opts: [
      { label: () => $t('sim.EVENTS.dig.keep_it_for_your_fighters'), run: c => { const it = makeItem(c.slot, c.r, c.cls); G.armoury.push(it); return $t('sim.EVENTS.dig.you_clean_it_and_add_it_to_your', { itemName: itemName(it) }); } },
      { label: c => $t('sim.EVENTS.gift.sell_it_sell_denarii', { sell: c.sell }), run: c => { G.denarii += c.sell; return $t('sim.EVENTS.dig.a_collector_in_town_buys_it_for', { sell: c.sell }); } },
      { label: () => $t('sim.EVENTS.dig.give_it_to_the_temple_temple'), run: () => { favor('temple', 9); evAllMor(4); return $t('sim.EVENTS.dig.you_give_it_to_the_temple_of'); } },
    ],
  },
  tremor: {
    title: $t('sim.EVENTS.tremor.an_earthquake_damages_the_school'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 30 + tier() * 25 }),
    text: c => $t('sim.EVENTS.tremor.a_small_earthquake_in_the_night', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.tremor.repair_everything_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.tremor.you_pay_for_the_repairs_and'); } },
      { label: c => $t('sim.EVENTS.tremor.repair_and_sacrifice_to_vulcan_v', { v: c.cost + 20 }), ok: c => G.denarii >= c.cost + 20, run: c => { G.denarii -= c.cost + 20; evAllMor(6); favor('temple', 5); return $t('sim.EVENTS.tremor.you_pay_for_the_repairs_and_for'); } },
      { label: () => $t('sim.EVENTS.tremor.repair_nothing_morale_6_a_little'), run: () => { evAllMor(-6); fit().forEach(g => evTire(g, 5)); return $t('sim.EVENTS.tremor.you_repair_nothing_the_men_have'); } },
    ],
  },

  // ---- the town ----
  foundersDay: {
    title: $t('sim.EVENTS.foundersDay.the_town_asks_for_gladiators_in'),
    can: () => fit().length > 0,
    make: () => ({ g: evBest(fit(), g => g.wins * 3 + evPower(g)).id }),
    text: c => `${$t('sim.EVENTS.foundersDay.next_week_the_town_holds_a', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.foundersDay.send_every_fit_man_most_fame'), run: () => { const f = 4 + fit().length * 2; fit().forEach(g => evTire(g, 12)); G.fame += f; favor('magistrate', 6); return $t('sim.EVENTS.foundersDay.all_your_fit_men_march_in_the', { f }); } },
      { label: c => $t('sim.EVENTS.foundersDay.send_only_name_fame_4_magistrate', { name: gn(c.g) }), run: c => { const g = byId(c.g); evTire(g, 12); evMor(g, 6); if (g) g.fame = (g.fame || 0) + 4; G.fame += 4; favor('magistrate', 3); return $t('sim.EVENTS.foundersDay.name_marches_in_the_parade_and', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.foundersDay.refuse_magistrate_favour_4'), run: () => { favor('magistrate', -4); return $t('sim.EVENTS.foundersDay.you_refuse_and_the_council_asks'); } },
    ],
  },
  graffiti: {
    title: $t('sim.EVENTS.graffiti.a_fighters_name_painted_on_the'),
    can: () => G.roster.some(g => g.wins > 0),
    make: () => ({ g: pick(G.roster.filter(g => g.wins > 0)).id, cost: 20 + tier() * 20 }),
    text: c => `${$t('sim.EVENTS.graffiti.admirers_have_been_painting_name', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('sim.EVENTS.graffiti.pay_for_more_of_it_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; const g = byId(c.g); if (g) g.fame = (g.fame || 0) + 8; G.fame += 8; favor('magistrate', -3); return $t('sim.EVENTS.graffiti.you_pay_the_painters_to_do_more'); } },
      { label: () => $t('sim.EVENTS.graffiti.leave_it_alone_fame_3_his_morale'), run: c => { const g = byId(c.g); evMor(g, 8); if (g) g.fame = (g.fame || 0) + 3; G.fame += 3; return $t('sim.EVENTS.graffiti.you_leave_the_writing_where_it', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.graffiti.have_it_cleaned_off_magistrate'), run: c => { favor('magistrate', 5); evMor(byId(c.g), -5); return $t('sim.EVENTS.graffiti.you_have_your_slaves_scrub_the'); } },
    ],
  },
  poet: {
    title: $t('sim.EVENTS.poet.a_poet_offers_to_praise_your'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 30 + tier() * 30 }),
    text: c => $t('sim.EVENTS.poet.a_poor_greek_poet_offers_to', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.poet.pay_for_the_poem_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; const f = 8 + tier() * 4; G.fame += f; return $t('sim.EVENTS.poet.he_recites_the_poem_in_the_town', { f }); } },
      { label: () => $t('sim.EVENTS.poet.give_him_dinner_instead_may'), run: () => { if (chance(0.5)) { G.fame += 3; return $t('sim.EVENTS.poet.he_eats_a_great_deal_and_writes'); } return $t('sim.EVENTS.poet.he_eats_a_great_deal_writes'); } },
      { label: () => $t('sim.EVENTS.poet.send_him_away_may_cost_a_little'), run: () => chance(0.3) ? (G.fame = Math.max(0, G.fame - 2), $t('sim.EVENTS.poet.he_takes_his_revenge_his_next')) : $t('sim.EVENTS.poet.he_bows_politely_and_goes_to_try') },
    ],
  },
  sculptor: {
    title: $t('sim.EVENTS.sculptor.a_sculptor_wants_a_model'),
    can: () => G.roster.some(g => g.wins >= 2),
    make: () => ({ g: evBest(G.roster.filter(g => g.wins >= 2), g => g.wins).id, fee: 40 + tier() * 40 }),
    text: c => `${$t('sim.EVENTS.sculptor.the_town_has_ordered_a_bronze', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('sim.EVENTS.sculptor.lend_him_for_free_fame_6'), run: c => { const g = byId(c.g); evTire(g, 10); evMor(g, 10); if (g) { g.fame = (g.fame || 0) + 6; addStory(g, $t('sim.EVENTS.sculptor.stood_for_a_bronze_in_the_forum')); } G.fame += 6; favor('magistrate', 3); return $t('sim.EVENTS.sculptor.he_poses_for_the_statue_which'); } },
      { label: c => $t('sim.EVENTS.sculptor.charge_for_his_time_fee_denarii', { fee: c.fee }), run: c => { G.denarii += c.fee; evTire(byId(c.g), 10); G.fame += 2; return $t('sim.EVENTS.sculptor.the_sculptor_pays_you_fee', { fee: c.fee }); } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.sculptor.you_refuse_and_the_sculptor') },
    ],
  },
  admirers: {
    title: $t('sim.EVENTS.admirers.admirers_at_the_gate'),
    can: () => fit().some(g => g.wins > 0),
    make: () => ({ g: evBest(fit().filter(g => g.wins > 0), g => g.wins).id, pay: 25 + tier() * 25 }),
    text: c => `${$t('sim.EVENTS.admirers.since_the_last_games_people_have', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('sim.EVENTS.admirers.charge_them_to_watch_him_train', { pay: c.pay }), run: c => { G.denarii += c.pay; const g = byId(c.g); evTire(g, 8); evMor(g, 4); return $t('sim.EVENTS.admirers.the_crowd_pays_to_watch_him', { pay: c.pay }); } },
      { label: () => $t('sim.EVENTS.admirers.send_him_out_to_meet_them_fame_5'), run: c => { const g = byId(c.g); evMor(g, 10); if (g) g.fame = (g.fame || 0) + 5; G.fame += 5; return $t('sim.EVENTS.admirers.name_goes_out_to_greet_his', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.admirers.send_them_away_fame_2'), run: () => { G.fame = Math.max(0, G.fame - 2); return $t('sim.EVENTS.admirers.you_have_the_crowd_sent_away'); } },
    ],
  },
  widow: {
    title: $t('sim.EVENTS.widow.a_rich_widow_invites_a_fighter'),
    can: () => fit().some(g => g.wins > 0),
    make: () => ({ g: pick(fit().filter(g => g.wins > 0)).id, pay: 60 + tier() * 50 }),
    text: c => `${$t('sim.EVENTS.widow.a_rich_widow_of_the_town_has', { name: gn(c.g), pay: c.pay })}`,
    opts: [
      { label: c => $t('sim.EVENTS.widow.send_him_pay_denarii_tiring_his', { pay: c.pay }), run: c => {
        const g = byId(c.g); G.denarii += c.pay; evTire(g, 15);
        if (chance(0.5)) { evMor(g, 12); return $t('sim.EVENTS.widow.name_comes_back_at_dawn_tired', { name: gn(c.g), pay: c.pay }); }
        evMor(g, -8); return $t('sim.EVENTS.widow.name_comes_back_at_dawn_tired_2', { name: gn(c.g), pay: c.pay });
      } },
      { label: c => $t('sim.EVENTS.widow.ask_for_twice_as_much_v_denarii', { v: c.pay * 2 }), run: c => { if (chance(0.5)) { G.denarii += c.pay * 2; evTire(byId(c.g), 15); return $t('sim.EVENTS.widow.she_agrees_to_the_higher_price', { v: c.pay * 2 }); } return $t('sim.EVENTS.widow.she_will_not_pay_that_much_and'); } },
      { label: () => $t('sim.EVENTS.widow.refuse_his_morale_5'), run: c => { evMor(byId(c.g), 5); return $t('sim.EVENTS.widow.you_refuse_and_her_servant'); } },
    ],
  },
  noble: {
    title: $t('sim.EVENTS.noble.a_senators_son_wants_to_train'),
    can: () => fit().length > 0,
    make: () => ({ g: pick(fit()).id, pay: 50 + tier() * 50 }),
    text: c => `${$t('sim.EVENTS.noble.a_senators_son_nineteen_years', { pay: c.pay, name: gn(c.g) })}`,
    opts: [
      { label: c => $t('sim.EVENTS.noble.let_him_have_a_real_practice', { pay: c.pay }), run: c => {
        G.denarii += c.pay;
        if (chance(0.35)) { favor('magistrate', -10); return $t('sim.EVENTS.noble.name_hits_the_boy_too_hard_and', { name: gn(c.g), pay: c.pay }); }
        favor('magistrate', 4); return $t('sim.EVENTS.noble.the_boy_goes_home_with_a_few', { pay: c.pay });
      } },
      { label: c => $t('sim.EVENTS.noble.have_your_fighter_let_him_win_v', { v: Math.round(c.pay / 2) }), run: c => { G.denarii += Math.round(c.pay / 2); evMor(byId(c.g), -5); return $t('sim.EVENTS.noble.name_lets_the_boy_win_three', { name: gn(c.g), v: Math.round(c.pay / 2) }); } },
      { label: () => $t('sim.EVENTS.noble.refuse_magistrate_favour_2'), run: () => { favor('magistrate', -2); return $t('sim.EVENTS.noble.you_refuse_and_he_insults_you_on'); } },
    ],
  },
  tax: {
    title: $t('sim.EVENTS.tax.the_tax_collector'),
    can: () => G.denarii >= 40,
    make: () => ({ cost: Math.round((40 + tier() * 40 + G.denarii * 0.05) / 5) * 5 }),
    text: c => $t('sim.EVENTS.tax.the_towns_tax_collector_has_gone', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.tax.pay_the_tax_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; return $t('sim.EVENTS.tax.you_pay_the_cost_denarii_and_he', { cost: c.cost }); } },
      { label: c => $t('sim.EVENTS.tax.bribe_him_instead_v_denarii', { v: Math.round(c.cost / 3) }), ok: c => G.denarii >= Math.round(c.cost / 3), run: c => {
        if (chance(0.65)) { G.denarii -= Math.round(c.cost / 3); return $t('sim.EVENTS.tax.he_takes_the_bribe_of_v_denarii', { v: Math.round(c.cost / 3) }); }
        G.denarii -= c.cost * 2; favor('magistrate', -6); return $t('sim.EVENTS.tax.he_turns_out_to_be_honest_and', { v: c.cost * 2 });
      } },
      { label: () => $t('sim.EVENTS.tax.ask_the_magistrate_to_cancel_it'), run: c => {
        if (G.patrons.magistrate >= 40) { favor('magistrate', -5); return $t('sim.EVENTS.tax.the_magistrate_cancels_the_tax'); }
        G.denarii -= Math.round(c.cost * 1.5 / 5) * 5; return $t('sim.EVENTS.tax.the_magistrate_does_not_think', { v: Math.round(c.cost * 1.5 / 5) * 5 });
      } },
    ],
  },
  coins: {
    title: $t('sim.EVENTS.coins.you_were_paid_in_bad_coin'),
    can: () => G.roster.length > 0,
    make: () => ({ loss: 25 + tier() * 25 }),
    text: c => $t('sim.EVENTS.coins.your_steward_has_weighed_the', { loss: c.loss }),
    opts: [
      { label: () => $t('sim.EVENTS.coins.complain_to_the_magistrate'), run: c => { favor('magistrate', -4); if (chance(0.6)) { G.denarii += c.loss; return $t('sim.EVENTS.coins.the_magistrate_pays_you_the', { loss: c.loss }); } return $t('sim.EVENTS.coins.the_magistrate_refuses_to'); } },
      { label: () => $t('sim.EVENTS.coins.spend_the_bad_coins_in_the'), run: c => { if (chance(0.7)) return $t('sim.EVENTS.coins.you_spend_the_bad_coins_in_the'); G.denarii -= c.loss; favor('guild', -6); return $t('sim.EVENTS.coins.a_guild_money_changer_spots_the', { loss: c.loss }); } },
      { label: c => $t('sim.EVENTS.coins.accept_the_loss_loss_denarii', { loss: c.loss }), run: c => { G.denarii -= c.loss; return $t('sim.EVENTS.coins.you_accept_the_loss_of_loss', { loss: c.loss }); } },
    ],
  },
  cargo: {
    title: $t('sim.EVENTS.cargo.a_chance_to_invest_in_a_ship'),
    can: () => G.denarii >= 80,
    make: () => ({ cost: 60 + tier() * 60 }),
    text: c => $t('sim.EVENTS.cargo.a_guild_ship_owner_is_sending_a', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.cargo.buy_the_share_cost_denarii_guild', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => {
        G.denarii -= c.cost; favor('guild', 3); const r = Math.random();
        if (r < 0.45) { G.denarii += c.cost * 2; return $t('sim.EVENTS.cargo.the_voyage_goes_well_and_the', { v: c.cost * 2 }); }
        if (r < 0.75) { G.denarii += c.cost; return $t('sim.EVENTS.cargo.the_voyage_is_slow_and_the_wine', { cost: c.cost }); }
        return $t('sim.EVENTS.cargo.the_ship_is_lost_at_sea_and_you', { cost: c.cost });
      } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.cargo.you_refuse_and_he_sells_the') },
    ],
  },
  fugitive: {
    title: $t('sim.EVENTS.fugitive.a_runaway_slave_is_hiding_in'),
    can: () => G.roster.length > 0,
    make: () => ({ reward: 40 + tier() * 30, g: makeGladiator(15 + tier() * 6 + rint(0, 4)) }),
    text: c => `${$t('sim.EVENTS.fugitive.your_stable_boy_has_found_a', { name: c.g.name, reward: c.reward })}`,
    opts: [
      { label: () => $t('sim.EVENTS.fugitive.take_him_in_as_a_fighter_free'), ok: () => G.roster.length < capacity(), run: c => {
        welcome(c.g); G.roster.push(c.g); if (!c.g.story) c.g.story = []; addStory(c.g, $t('sim.EVENTS.fugitive.a_runaway_hidden_in_the_ludus')); evMor(c.g, 20);
        if (chance(0.3)) { favor('magistrate', -8); return $t('sim.EVENTS.fugitive.name_joins_your_school_under_a', { name: c.g.name }); }
        return $t('sim.EVENTS.fugitive.name_joins_your_school_under_a_2', { name: c.g.name });
      } },
      { label: c => $t('sim.EVENTS.fugitive.hand_him_back_for_the_reward', { reward: c.reward }), run: c => { G.denarii += c.reward; evAllMor(-5); return $t('sim.EVENTS.fugitive.you_hand_him_back_to_his_owner', { reward: c.reward }); } },
      { label: () => $t('sim.EVENTS.fugitive.give_him_food_and_let_him_go'), run: () => { evAllMor(3); return $t('sim.EVENTS.fugitive.you_give_him_bread_and_let_him'); } },
    ],
  },

  // ---- visitors with something to sell ----
  smithCart: {
    title: $t('sim.EVENTS.smithCart.the_travelling_smith'),
    can: () => G.roster.length > 0,
    make: () => { const g = pick(G.roster), slot = pick(SLOTS), r = clamp(tier() + rint(2, 3), 2, 6), it = { slot, r, cls: g.cls }; return { slot, r, cls: g.cls, price: Math.max(25, Math.round(itemPrice(it) * 0.7 / 5) * 5) }; },      // a third under what the town's smith would ask
    text: c => $t('sim.EVENTS.smithCart.a_travelling_smith_has_stopped', { itemName: itemName(c), price: c.price }),
    opts: [
      { label: c => $t('sim.EVENTS.smithCart.buy_it_price_denarii', { price: c.price }), ok: c => G.denarii >= c.price, run: c => { G.denarii -= c.price; const it = makeItem(c.slot, c.r, c.cls); G.armoury.push(it); return $t('sim.EVENTS.smithCart.you_buy_it_and_it_goes_into_your', { itemName: itemName(it) }); } },
      { label: c => $t('sim.EVENTS.smithCart.offer_only_v_denarii_he_may', { v: Math.round(c.price * 0.6) }), ok: c => G.denarii >= Math.round(c.price * 0.6), run: c => {
        if (chance(0.45)) { G.denarii -= Math.round(c.price * 0.6); const it = makeItem(c.slot, c.r, c.cls); G.armoury.push(it); return $t('sim.EVENTS.smithCart.he_grumbles_but_accepts_your', { itemName: itemName(it) }); }
        return $t('sim.EVENTS.smithCart.he_laughs_at_your_offer_and');
      } },
      { label: () => $t('sim.EVENTS.smithCart.buy_nothing'), run: () => $t('sim.EVENTS.smithCart.you_buy_nothing_and_he_drives_on') },
    ],
  },
  healer: {
    title: $t('sim.EVENTS.healer.a_skilled_physician_is_passing'),
    can: () => G.roster.length > 0,
    make: () => ({ g: evBest(G.roster, g => g.injury * 20 + g.fatigue + (maxHp(g) - g.hp)).id, cost: 35 + tier() * 30 }),
    text: c => `${$t('sim.EVENTS.healer.a_greek_physician_who_has', { cost: c.cost, name: gn(c.g) })}`,
    opts: [
      { label: c => $t('sim.EVENTS.healer.have_him_treat_that_one_man_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const g = byId(c.g); G.denarii -= c.cost; if (g) { g.injury = 0; g.hp = maxHp(g); g.fatigue = clamp(g.fatigue - 40, 0, 100); } return $t('sim.EVENTS.healer.the_physician_treats_name_for_a', { name: gn(c.g) }); } },
      { label: c => $t('sim.EVENTS.healer.have_him_treat_everyone_v', { v: c.cost * 2 }), ok: c => G.denarii >= c.cost * 2, run: c => { G.denarii -= c.cost * 2; G.roster.forEach(g => { g.injury = Math.max(0, g.injury - 2); g.fatigue = clamp(g.fatigue - 20, 0, 100); g.hp = Math.min(maxHp(g), g.hp + Math.round(maxHp(g) * 0.3)); }); return $t('sim.EVENTS.healer.the_physician_treats_every_man'); } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.healer.you_refuse_and_he_travels_on') },
    ],
  },
  masseur: {
    title: $t('sim.EVENTS.masseur.masseurs_for_hire'),
    can: () => fit().length > 0,
    make: () => ({ cost: 12 * Math.max(1, fit().length) + tier() * 10 }),
    text: c => $t('sim.EVENTS.masseur.the_town_bath_house_is_closed', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.masseur.hire_them_cost_denarii_much_less', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; G.roster.forEach(g => evTire(g, -30)); evAllMor(5); return $t('sim.EVENTS.masseur.the_masseurs_work_on_every_man'); } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.masseur.you_refuse_and_they_go_to') },
    ],
  },
  tout: {
    title: $t('sim.EVENTS.tout.a_man_selling_information'),
    can: () => fit().length > 0 && daysToGames() <= 3,
    make: () => ({ cost: 30 + tier() * 30 }),
    text: c => $t('sim.EVENTS.tout.a_man_who_drinks_with_the', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.tout.pay_him_cost_denarii_usually', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => {
        G.denarii -= c.cost;
        if (chance(0.75)) { fit().forEach(g => { addProg(g, 'skl', 1.5); evMor(g, 4); }); return $t('sim.EVENTS.tout.his_information_is_good_your'); }
        return $t('sim.EVENTS.tout.his_information_is_worthless');
      } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.tout.you_refuse_and_he_goes_to_sell') },
    ],
  },
  hound: {
    title: $t('sim.EVENTS.hound.a_fierce_dog_for_sale'),
    can: () => fit().length > 0,
    make: () => ({ cost: 40 + tier() * 30 }),
    text: c => $t('sim.EVENTS.hound.an_animal_dealer_has_a_big', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.hound.buy_the_dog_cost_denarii_agility', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => {
        G.denarii -= c.cost; fit().forEach(g => addProg(g, 'agi', 1.5));
        const g = chance(0.25) ? pick(fit()) : null; if (g) { g.injury = 1; addScar(g, 'claw'); return $t('sim.EVENTS.hound.dodging_the_dog_is_good_agility', { name: g.name }); }
        return $t('sim.EVENTS.hound.dodging_the_dog_is_good_agility_2');
      } },
      { label: () => $t('sim.EVENTS.feast.refuse'), run: () => $t('sim.EVENTS.hound.you_refuse_and_the_dealer_sells') },
    ],
  },
  veteran: {
    title: $t('sim.EVENTS.veteran.a_retired_gladiator_asks_for_a'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 15 + tier() * 10 }),
    text: c => $t('sim.EVENTS.veteran.a_one_eyed_old_gladiator_long', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.veteran.take_him_in_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; G.roster.forEach(g => { g.xp = (g.xp || 0) + 1; }); evAllMor(4); return $t('sim.EVENTS.veteran.you_take_him_in_in_the_evenings'); } },
      { label: () => $t('sim.EVENTS.veteran.turn_him_away_morale_3'), run: () => { evAllMor(-3); return $t('sim.EVENTS.veteran.you_turn_him_away_your_men_saw'); } },
    ],
  },

  // ---- the gods, and the men who speak for them ----
  omen: {
    title: $t('sim.EVENTS.omen.the_men_have_seen_an_omen'),
    can: () => G.roster.length > 0,
    make: () => ({ cost: 20 + tier() * 20, good: chance(0.5) }),
    text: c => $t('sim.EVENTS.omen.v_the_men_have_stopped_training', { v: c.good ? $t('sim.EVENTS.omen.an_eagle_circled_the_yard_three') : $t('sim.EVENTS.omen.crows_have_been_sitting_on_the') }),
    opts: [
      { label: c => $t('sim.EVENTS.omen.pay_a_priest_to_explain_it_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; evAllMor(9); favor('temple', 4); return $t('sim.EVENTS.omen.v_the_men_believe_him_morale_9', { v: c.good ? $t('sim.EVENTS.omen.the_priest_says_at_once_that_it') : $t('sim.EVENTS.omen.the_priest_studies_it_for_a_long') }); } },
      { label: c => c.good ? $t('sim.EVENTS.omen.tell_them_yourself_that_it_is_a') : $t('sim.EVENTS.omen.tell_them_yourself_what_it_means'), run: c => { if (c.good || chance(0.5)) { evAllMor(5); return $t('sim.EVENTS.omen.you_tell_the_men_it_means_the'); } evAllMor(-6); return $t('sim.EVENTS.omen.you_tell_the_men_it_means'); } },
      { label: c => $t('sim.EVENTS.omen.order_them_back_to_training', { v: c.good ? -2 : -5 }), run: c => { evAllMor(c.good ? -2 : -5); return $t('sim.EVENTS.omen.you_order_the_men_back_to', { v: c.good ? -2 : -5 }); } },
    ],
  },
  rites: {
    title: $t('sim.EVENTS.rites.the_feast_of_hercules'),
    can: () => fit().length > 0,
    make: () => ({ cost: 45 + tier() * 35 }),
    text: c => $t('sim.EVENTS.rites.next_week_is_the_feast_of', { cost: c.cost }),
    opts: [
      { label: c => $t('sim.EVENTS.rites.buy_the_bull_and_give_them_the', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; evAllMor(13); favor('temple', 8); fit().forEach(g => evTire(g, -10)); return $t('sim.EVENTS.rites.you_buy_the_bull_the_men'); } },
      { label: () => $t('sim.EVENTS.rites.give_them_the_day_off_but_no'), run: () => { evAllMor(6); favor('temple', 2); return $t('sim.EVENTS.rites.you_give_the_men_the_day_off_and'); } },
      { label: () => $t('sim.EVENTS.rites.make_them_train_as_usual_morale'), run: () => { evAllMor(-7); favor('temple', -3); return $t('sim.EVENTS.rites.you_make_the_men_train_as_usual'); } },
    ],
  },
  letter: {
    title: $t('sim.EVENTS.letter.a_fighters_family_is_in_debt'),
    can: () => home().length > 0,
    make: () => { const g = pick(home()); return { g: g.id, cost: 40 + tier() * 30 }; },
    text: c => { const g = byId(c.g); return `${$t('sim.EVENTS.letter.a_trader_has_brought_name_a', { name: gn(c.g), v: g ? g.origin : $t('sim.EVENTS.letter.the_provinces'), cost: c.cost })}`; },
    opts: [
      { label: c => $t('sim.EVENTS.letter.pay_the_debt_for_him_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const g = byId(c.g); G.denarii -= c.cost; evMor(g, 25); if (g) addStory(g, $t('sim.EVENTS.letter.his_familys_debt_was_paid_by_the')); G.roster.forEach(x => { if (x !== g) evMor(x, 3); }); return $t('sim.EVENTS.letter.you_pay_his_familys_debt_name_is', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.letter.promise_to_pay_it_from_his_next'), run: c => { evMor(byId(c.g), 8); return $t('sim.EVENTS.letter.you_promise_that_his_next', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.letter.refuse_his_morale_15'), run: c => { evMor(byId(c.g), -15); return $t('sim.EVENTS.letter.you_refuse_name_puts_the_letter', { name: gn(c.g) }); } },
    ],
  },
  thief: {
    title: $t('sim.EVENTS.thief.a_boy_caught_stealing_bread'),
    can: () => G.roster.length > 0,
    make: () => ({}),
    text: () => $t('sim.EVENTS.thief.the_cook_has_caught_a_street_boy'),
    opts: [
      { label: () => $t('sim.EVENTS.thief.give_him_work_in_the_kitchen_may'), run: () => {
        if (chance(0.65)) { evAllMor(4); return $t('sim.EVENTS.thief.the_boy_works_hard_in_the'); }
        const loss = 15 + tier() * 15; G.denarii -= loss; return $t('sim.EVENTS.thief.the_boy_works_for_a_week_and', { loss });
      } },
      { label: () => $t('sim.EVENTS.thief.hand_him_to_the_town_watch'), run: () => { favor('magistrate', 2); evAllMor(-2); return $t('sim.EVENTS.thief.you_hand_the_boy_over_to_the'); } },
      { label: () => $t('sim.EVENTS.thief.let_him_go_with_the_bread_morale'), run: () => { evAllMor(2); return $t('sim.EVENTS.thief.you_let_him_keep_the_loaf_and_he'); } },
    ],
  },

  // ---- the other houses ----
  sparring: {
    title: $t('sim.EVENTS.sparring.a_rival_proposes_a_practice'),
    can: () => fit().length > 0 && G.denarii >= 40,
    make: () => { const g = evBest(fit(), evPower), H = pick(G.houses); return { g: g.id, h: H.id, stake: 40 + tier() * 40 }; },
    text: c => `${$t('sim.EVENTS.sparring.lanista_of_name_proposes_a', { lanista: houseDef(c.h).lanista, name: houseDef(c.h).name, name2: gn(c.g), stake: c.stake })}`,
    opts: [
      { label: c => $t('sim.EVENTS.sparring.accept_win_or_lose_stake_denarii', { stake: c.stake }), ok: c => G.denarii >= c.stake, run: c => {
        const g = byId(c.g); if (!g) return $t('sim.EVENTS.sparring.it_comes_to_nothing');
        const p = clamp(0.5 + (evPower(g) - (22 + tier() * 9)) * 0.03, 0.2, 0.85); evTire(g, 12);
        if (chance(p)) { G.denarii += c.stake; evMor(g, 10); g.xp = (g.xp || 0) + 1; feud(houseOf(c.h), 3); return $t('sim.EVENTS.sparring.name_wins_the_match_easily_you', { name: g.name, stake: c.stake, lanista: houseDef(c.h).lanista }); }
        G.denarii -= c.stake; evMor(g, -8); return $t('sim.EVENTS.sparring.name_loses_the_match_you_lose', { name: g.name, stake: c.stake });
      } },
      { label: () => $t('sim.EVENTS.sparring.refuse_feud_2'), run: c => { feud(houseOf(c.h), 2); return $t('sim.EVENTS.sparring.you_refuse_and_he_tells_the_town'); } },
    ],
  },
  boast: {
    title: $t('sim.EVENTS.boast.a_fighter_has_insulted_another'),
    can: () => fit().length > 0,
    make: () => ({ g: pick(fit()).id, h: pick(G.houses).id }),
    text: c => `${$t('sim.EVENTS.boast.on_his_last_night_in_town_name', { name: gn(c.g), name2: houseDef(c.h).name, lanista: houseDef(c.h).lanista })}`,
    opts: [
      { label: () => $t('sim.EVENTS.boast.back_him_up_fame_3_his_morale_10'), run: c => { const g = byId(c.g); evMor(g, 10); if (g) g.fame = (g.fame || 0) + 3; G.fame += 3; feud(houseOf(c.h), 8); return $t('sim.EVENTS.boast.you_say_that_he_meant_every_word', { name: houseDef(c.h).name }); } },
      { label: () => $t('sim.EVENTS.boast.make_him_apologise_his_morale_10'), run: c => { evMor(byId(c.g), -10); feud(houseOf(c.h), -6); return $t('sim.EVENTS.boast.you_make_name_apologise_which_he', { name: gn(c.g) }); } },
      { label: () => $t('sim.EVENTS.boast.say_he_was_only_drunk_nothing'), run: () => $t('sim.EVENTS.boast.you_say_he_was_only_drunk_nobody') },
    ],
  },
  spy: {
    title: $t('sim.EVENTS.spy.a_rivals_spy_is_watching_your'),
    can: () => fit().length > 0 && G.houses.some(H => H.grudge >= 15),
    make: () => ({ h: G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0].id, pay: 30 + tier() * 30 }),
    text: c => $t('sim.EVENTS.spy.your_gate_keeper_has_caught_a', { name: houseDef(c.h).name }),
    opts: [
      { label: () => $t('sim.EVENTS.spy.beat_him_and_send_him_back'), run: c => { feud(houseOf(c.h), 8); evAllMor(5); return $t('sim.EVENTS.spy.your_men_beat_him_and_send_him'); } },
      { label: () => $t('sim.EVENTS.spy.let_him_watch_and_show_him_the'), run: c => { fit().forEach(g => evMor(g, 3)); const H = houseOf(c.h); H.prestige = Math.max(0, H.prestige - 10); return $t('sim.EVENTS.spy.for_a_week_your_men_train_badly', { name: houseDef(c.h).name }); } },
      { label: c => $t('sim.EVENTS.spy.pay_him_to_spy_for_you_instead', { pay: c.pay }), ok: c => G.denarii >= c.pay, run: c => { G.denarii -= c.pay; fit().forEach(g => addProg(g, 'skl', 1)); feud(houseOf(c.h), -3); return $t('sim.EVENTS.spy.you_pay_him_and_now_he_reports', { name: houseDef(c.h).name }); } },
    ],
  },
};
// The events of the school are written above. Those of a contract, of the roads, of the province and of the town are
// written in the scripts of the things they belong to, and each lot is put into the one table through this (flags: what
// every one of the lot is besides, as auto: never drawn by chance). A name given twice would quietly put one event in
// the place of another, so it is refused as the game is loaded.
function addEvents(more, flags) {
  for (const id in more) {
    if (EVENTS[id]) throw new Error($t('sim.addEvents.two_events_are_called') + id);
    EVENTS[id] = flags ? Object.assign(more[id], flags) : more[id];
  }
}

function rollEvent() {
  if (G.pendingEvent) return;       // something from the road already wants an answer this week
  const all = Object.keys(EVENTS).filter(id => !EVENTS[id].auto && EVENTS[id].can());
  if (!all.length) return;
  const seen = G.recentEvents || (G.recentEvents = []), fresh = all.filter(id => !seen.includes(id));      // nothing comes round again until a dozen other things have
  const id = pick(fresh.length ? fresh : all);
  seen.push(id); if (seen.length > 12) seen.shift();
  G.pendingEvent = { id, c: EVENTS[id].make() };
}
