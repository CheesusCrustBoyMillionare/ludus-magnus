'use strict';
// Work and journeys away from the ludus: the patrons' contracts, what happens on the road,
// and the journeys of their own that fighters ask leave for.
//
// G.contracts  offers on the board, replaced every games week
// G.jobs       outings under way; each fighter on one carries g.away = the job's id
// G.reports    what came of an outing, waiting to be shown to the player
// g.quest      a fighter's own journey: { id, since, heard } and, where it ends at a landmark, { mark, x, y, tier }

// ---------- contracts ----------
// days: shortest and longest. w: how much each stat counts. cls / likes / hates: who suits the work.
// danger: 0 (none) to 1. pay: against the going rate. trait: what a man may learn doing it.
const CONTRACTS = {
  bodyguard: {
    name: $t('jobs.CONTRACTS.bodyguard.a_senators_shadow'), patron: 'magistrate', tier: 0, days: [3, 5], size: 1, danger: 0.35, pay: 1.0,
    w: { str: 0.3, agi: 0.2, end: 0.2, skl: 0.3 }, cls: ['murmillo', 'hoplomachus'], likes: ['guarded', 'watchful', 'keen', 'steady'], hates: ['nervous'],
    trait: 'watchful', events: ['bribe', 'insult', 'wound', 'rivals'],
    text: () => $t('jobs.CONTRACTS.bodyguard.a_senator_is_passing_through_on'),
    win: n => $t('jobs.CONTRACTS.bodyguard.n_stood_at_the_senators_shoulder', { n }),
    fail: n => $t('jobs.CONTRACTS.bodyguard.a_cut_purse_got_to_the_senators', { n }),
  },
  caravan: {
    name: $t('jobs.CONTRACTS.caravan.the_grain_road'), patron: 'guild', tier: 0, days: [4, 6], size: 2, danger: 0.5, pay: 1.1, travel: true,
    w: { str: 0.3, agi: 0.3, end: 0.4, skl: 0 }, cls: ['hoplomachus', 'thraex'], likes: ['tireless', 'ironlungs', 'keen', 'travelled'], hates: ['lazy', 'frail'],
    trait: 'travelled', events: ['ambush', 'dice', 'rivals', 'wound', 'homesick'],
    text: c => $t('jobs.CONTRACTS.caravan.the_guild_is_sending_forty_carts', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.caravan.n_brought_every_cart_through_the', { n }),
    fail: n => $t('jobs.CONTRACTS.caravan.three_carts_were_cut_out_of_the', { n }),
  },
  tutor: {
    name: $t('jobs.CONTRACTS.tutor.a_noble_pupil'), patron: 'magistrate', tier: 0, days: [4, 5], size: 1, danger: 0, pay: 0.8,
    w: { str: 0, agi: 0.3, end: 0, skl: 0.7 }, cls: ['thraex', 'dimachaerus'], likes: ['disciplined', 'steady', 'oldschool'], hates: ['lazy', 'brute', 'embittered'],
    trait: 'drillmaster', events: ['insult', 'crowd', 'windfall'],
    text: () => $t('jobs.CONTRACTS.tutor.one_of_the_towns_better_families'),
    win: n => $t('jobs.CONTRACTS.tutor.the_boy_can_hold_a_guard_now_and', { n }),
    fail: n => $t('jobs.CONTRACTS.tutor.the_boy_went_crying_to_his', { n }),
  },
  procession: {
    name: $t('jobs.CONTRACTS.procession.the_goddesss_procession'), patron: 'temple', tier: 0, days: [1, 2], size: 1, danger: 0, pay: 0.6, fame: 2,
    w: { str: 0.3, agi: 0, end: 0.4, skl: 0.3 }, cls: ['murmillo', 'hoplomachus'], likes: ['showy', 'laureate', 'blessed', 'steady'], hates: ['nervous'],
    trait: 'blessed', events: ['crowd', 'insult', 'windfall'],
    text: () => $t('jobs.CONTRACTS.procession.the_priests_of_nemesis_carry_her'),
    win: n => $t('jobs.CONTRACTS.procession.n_walked_before_the_goddess_from', { n }),
    fail: n => $t('jobs.CONTRACTS.procession.n_stumbled_on_the_temple_steps', { n }),
  },
  debts: {
    name: $t('jobs.CONTRACTS.debts.a_debt_to_collect'), patron: 'guild', tier: 0, days: [2, 3], size: 1, danger: 0.3, pay: 1.2,
    w: { str: 0.6, agi: 0, end: 0.4, skl: 0 }, cls: ['murmillo', 'dimachaerus'], likes: ['brute', 'bloodthirsty', 'killer'], hates: ['nervous', 'frail'],
    trait: null, anger: { magistrate: -2 }, events: ['bribe', 'wound', 'rivals'],
    text: () => $t('jobs.CONTRACTS.debts.a_wine_seller_owes_the_guild'),
    win: n => $t('jobs.CONTRACTS.debts.the_wine_seller_found_the_money', { n }),
    fail: n => $t('jobs.CONTRACTS.debts.the_wine_sellers_cousins_were', { n }),
  },
  pitfight: {
    name: $t('jobs.CONTRACTS.pitfight.the_pit_at_the_crossroads'), patron: 'guild', tier: 0, days: [3, 4], size: 1, danger: 0.7, pay: 1.5, travel: true, feud: 5,
    w: { str: 0.4, agi: 0.3, end: 0, skl: 0.3 }, cls: ['dimachaerus', 'thraex'], likes: ['brute', 'killer', 'lionheart', 'bloodthirsty', 'pitfighter'], hates: ['nervous'],
    trait: 'pitfighter', events: ['bribe', 'wound', 'rivals', 'dice'],
    text: c => $t('jobs.CONTRACTS.pitfight.the_guilds_gamblers_run_a_pit', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.pitfight.n_left_the_local_champion_face', { n }),
    fail: n => $t('jobs.CONTRACTS.pitfight.the_local_champion_bit_gouged', { n }),
  },
  granary: {
    name: $t('jobs.CONTRACTS.granary.night_watch_at_the_granary'), patron: 'guild', tier: 0, days: [3, 5], size: 2, danger: 0.3, pay: 0.9,
    w: { str: 0, agi: 0.3, end: 0.4, skl: 0.3 }, cls: ['retiarius', 'hoplomachus'], likes: ['keen', 'watchful', 'steady', 'disciplined'], hates: ['lazy'],
    trait: 'watchful', events: ['bribe', 'dice', 'rivals', 'wound'],
    text: () => $t('jobs.CONTRACTS.granary.someone_has_been_at_the_guilds'),
    win: n => $t('jobs.CONTRACTS.granary.on_the_last_night_n_caught_four', { n }),
    fail: n => $t('jobs.CONTRACTS.granary.the_thieves_came_by_the_river', { n }),
  },
  beasthunt: {
    name: $t('jobs.CONTRACTS.beasthunt.beasts_for_the_games'), patron: 'magistrate', tier: 1, days: [5, 7], size: 2, danger: 0.7, pay: 1.4, travel: true, scar: 'claw',
    w: { str: 0, agi: 0.4, end: 0.3, skl: 0.3 }, cls: ['retiarius', 'hoplomachus'], likes: ['keen', 'quick', 'tireless', 'beastslayer'], hates: ['nervous', 'frail', 'lazy'],
    trait: 'beastslayer', events: ['ambush', 'wound', 'dice', 'homesick'],
    text: c => $t('jobs.CONTRACTS.beasthunt.the_magistrate_needs_animals_for', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.beasthunt.n_came_down_out_of_the_forest', { n }),
    fail: n => $t('jobs.CONTRACTS.beasthunt.the_cages_came_back_empty', { n }),
  },
  escort: {
    name: $t('jobs.CONTRACTS.escort.a_priestess_on_the_road'), patron: 'temple', tier: 1, days: [5, 6], size: 1, danger: 0.4, pay: 1.0, travel: true,
    w: { str: 0, agi: 0.3, end: 0.4, skl: 0.3 }, cls: ['murmillo', 'hoplomachus'], likes: ['guarded', 'steady', 'watchful', 'blessed'], hates: ['bloodthirsty', 'brute'],
    trait: 'watchful', events: ['ambush', 'homesick', 'windfall', 'wound'],
    text: c => $t('jobs.CONTRACTS.escort.a_priestess_of_nemesis_is', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.escort.the_priestess_reached_the_shrine', { n }),
    fail: n => $t('jobs.CONTRACTS.escort.the_offerings_were_stolen_at_an', { n }),
  },
  statue: {
    name: $t('jobs.CONTRACTS.statue.a_sculptors_model'), patron: 'magistrate', tier: 1, days: [3, 4], size: 1, danger: 0, pay: 0.9, fame: 3, glory: true,
    w: { str: 0.5, agi: 0, end: 0.5, skl: 0 }, cls: [], likes: ['showy', 'laureate', 'ironhide'], hates: ['frail', 'nervous'],
    trait: null, events: ['insult', 'crowd', 'windfall'],
    text: () => $t('jobs.CONTRACTS.statue.the_magistrate_is_putting_a'),
    win: n => $t('jobs.CONTRACTS.statue.the_sculptor_has_what_he_needs', { n }),
    fail: n => $t('jobs.CONTRACTS.statue.the_sculptor_threw_down_his', { n }),
  },
  wedding: {
    name: $t('jobs.CONTRACTS.wedding.swords_at_a_wedding'), patron: 'magistrate', tier: 0, days: [1, 2], size: 2, danger: 0.15, pay: 0.9, fame: 2, glory: true,
    w: { str: 0, agi: 0.4, end: 0, skl: 0.6 }, cls: ['thraex', 'dimachaerus'], likes: ['showy', 'laureate', 'disciplined'], hates: ['brute', 'bloodthirsty'],
    trait: null, events: ['crowd', 'insult', 'windfall'],
    text: () => $t('jobs.CONTRACTS.wedding.a_councillor_is_marrying_off_his'),
    win: n => $t('jobs.CONTRACTS.wedding.n_gave_them_a_fight_that_looked', { n }),
    fail: n => $t('jobs.CONTRACTS.wedding.n_forgot_it_was_a_show_there_was', { n }),
  },
  pilgrims: {
    name: $t('jobs.CONTRACTS.pilgrims.pilgrims_on_the_hill_road'), patron: 'temple', tier: 0, days: [3, 4], size: 2, danger: 0.35, pay: 0.9, travel: true,
    w: { str: 0.2, agi: 0.3, end: 0.5, skl: 0 }, cls: ['murmillo', 'hoplomachus'], likes: ['steady', 'tireless', 'watchful', 'blessed'], hates: ['bloodthirsty', 'lazy'],
    trait: 'blessed', events: ['ambush', 'homesick', 'windfall', 'wound'],
    text: c => $t('jobs.CONTRACTS.pilgrims.forty_pilgrims_are_walking_to', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.pilgrims.every_pilgrim_reached_the_shrine', { n }),
    fail: n => $t('jobs.CONTRACTS.pilgrims.the_pilgrims_were_robbed_at_a', { n }),
  },
  treasury: {
    name: $t('jobs.CONTRACTS.treasury.the_temple_treasury'), patron: 'temple', tier: 0, days: [2, 3], size: 1, danger: 0.25, pay: 0.8,
    w: { str: 0, agi: 0.2, end: 0.3, skl: 0.5 }, cls: ['retiarius', 'murmillo'], likes: ['watchful', 'keen', 'steady', 'disciplined'], hates: ['lazy', 'nervous'],
    trait: 'watchful', events: ['bribe', 'dice', 'wound'],
    text: () => $t('jobs.CONTRACTS.treasury.for_the_days_of_the_festival_the'),
    win: n => $t('jobs.CONTRACTS.treasury.n_stood_at_the_inner_door', { n }),
    fail: n => $t('jobs.CONTRACTS.treasury.a_votive_of_solid_silver_walked', { n }),
  },
  exhibition: {
    name: $t('jobs.CONTRACTS.exhibition.an_exhibition_in_the_next_town'), patron: 'guild', tier: 1, days: [3, 4], size: 2, danger: 0.3, pay: 1.1, fame: 3, travel: true, glory: true,
    w: { str: 0.3, agi: 0.3, end: 0, skl: 0.4 }, cls: [], likes: ['showy', 'laureate', 'quick'], hates: ['nervous', 'lazy'],
    trait: null, events: ['crowd', 'rivals', 'dice', 'windfall'],
    text: c => $t('jobs.CONTRACTS.exhibition.a_town_on_the_road_to_land_has_a', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.exhibition.n_filled_a_wooden_arena_three', { n }),
    fail: n => $t('jobs.CONTRACTS.exhibition.the_crowd_had_seen_better_at_a', { n }),
  },
  quarry: {
    name: $t('jobs.CONTRACTS.quarry.order_at_the_quarry'), patron: 'magistrate', tier: 1, days: [4, 6], size: 2, danger: 0.55, pay: 1.2,
    w: { str: 0.6, agi: 0, end: 0.4, skl: 0 }, cls: ['murmillo', 'hoplomachus'], likes: ['brute', 'ironhide', 'thickskin', 'steady'], hates: ['nervous', 'frail'],
    trait: null, anger: { temple: -2 }, events: ['bribe', 'wound', 'insult', 'homesick'],
    text: () => $t('jobs.CONTRACTS.quarry.the_convicts_at_the_towns_quarry'),
    win: n => $t('jobs.CONTRACTS.quarry.n_walked_into_the_quarry_at_dawn', { n }),
    fail: n => $t('jobs.CONTRACTS.quarry.the_convicts_had_hammers_and', { n }),
  },
  relic: {
    name: $t('jobs.CONTRACTS.relic.what_was_taken_from_the_altar'), patron: 'temple', tier: 1, days: [4, 5], size: 1, danger: 0.6, pay: 1.3, travel: true,
    w: { str: 0, agi: 0.4, end: 0.2, skl: 0.4 }, cls: ['thraex', 'retiarius'], likes: ['keen', 'quick', 'watchful', 'travelled'], hates: ['nervous', 'lazy'],
    trait: 'travelled', events: ['ambush', 'bribe', 'wound', 'windfall'],
    text: c => $t('jobs.CONTRACTS.relic.something_has_been_taken_from', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.relic.n_came_home_with_a_bundle_the', { n }),
    fail: n => $t('jobs.CONTRACTS.relic.n_followed_the_thief_for_three', { n }),
  },
  shipguard: {
    name: $t('jobs.CONTRACTS.shipguard.a_hull_for_massilia'), patron: 'guild', tier: 2, days: [6, 8], size: 3, danger: 0.7, pay: 1.5, travel: true, scar: 'cut',
    w: { str: 0.3, agi: 0.4, end: 0.3, skl: 0 }, cls: ['retiarius', 'dimachaerus'], likes: ['tireless', 'ironlungs', 'killer', 'travelled'], hates: ['frail', 'nervous', 'lazy'],
    trait: 'travelled', events: ['ambush', 'dice', 'wound', 'homesick', 'rivals'],
    text: c => $t('jobs.CONTRACTS.shipguard.the_guild_has_a_hull_loading_oil', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.shipguard.two_galleys_came_out_of_a_creek', { n }),
    fail: n => $t('jobs.CONTRACTS.shipguard.the_pirates_took_the_silver_and', { n }),
  },
  drill: {
    name: $t('jobs.CONTRACTS.drill.auxiliaries_to_drill'), patron: 'magistrate', tier: 2, days: [5, 7], size: 2, danger: 0, pay: 1.1, fame: 2,
    w: { str: 0.3, agi: 0, end: 0, skl: 0.7 }, cls: ['murmillo', 'thraex'], likes: ['disciplined', 'drillmaster', 'steady', 'oldschool'], hates: ['lazy', 'embittered', 'brute'],
    trait: 'drillmaster', events: ['insult', 'crowd', 'windfall'],
    text: () => $t('jobs.CONTRACTS.drill.a_cohort_of_raw_auxiliaries_is'),
    win: n => $t('jobs.CONTRACTS.drill.the_cohort_marched_north_in_step', { n }),
    fail: n => $t('jobs.CONTRACTS.drill.n_treated_free_soldiers_like_new', { n }),
  },
  vintage: {
    name: $t('jobs.CONTRACTS.vintage.the_vintage_watch'), patron: 'guild', tier: 0, days: [3, 4], size: 2, danger: 0.3, pay: 0.9,
    w: { str: 0.4, agi: 0.2, end: 0.2, skl: 0.2 }, cls: ['murmillo', 'hoplomachus'], likes: ['watchful', 'steady', 'disciplined', 'tireless'], hates: ['lazy', 'nervous'],
    trait: 'watchful', events: ['bribe', 'dice', 'wound'],
    text: () => $t('jobs.CONTRACTS.vintage.the_grapes_are_in_and_the_must'),
    win: n => $t('jobs.CONTRACTS.vintage.somebody_tried_the_back_wall_on', { n }),
    fail: n => $t('jobs.CONTRACTS.vintage.six_jars_of_the_first_pressing', { n }),
  },
  pyre: {
    name: $t('jobs.CONTRACTS.pyre.blood_for_a_great_mans_pyre'), patron: 'temple', tier: 1, days: [1, 2], size: 2, danger: 0.55, pay: 1.3, fame: 3, glory: true, scar: 'cut',
    w: { str: 0.3, agi: 0.2, end: 0, skl: 0.5 }, cls: ['thraex', 'murmillo', 'dimachaerus'], likes: ['showy', 'steady', 'blessed', 'duelist'], hates: ['nervous', 'embittered'],
    trait: 'blessed', events: ['crowd', 'insult', 'jobOmen'],
    text: () => $t('jobs.CONTRACTS.pyre.a_man_who_was_three_times_chief'),
    win: n => $t('jobs.CONTRACTS.pyre.n_fought_by_firelight_in_front', { n }),
    fail: n => $t('jobs.CONTRACTS.pyre.it_was_clumsy_and_long_and_the', { n }),
  },
  runaway: {
    name: $t('jobs.CONTRACTS.runaway.a_steward_gone_with_the_plate'), patron: 'magistrate', tier: 1, days: [3, 5], size: 1, danger: 0.4, pay: 1.2, travel: true,
    w: { str: 0.2, agi: 0.4, end: 0.2, skl: 0.2 }, cls: ['retiarius', 'thraex'], likes: ['keen', 'travelled', 'tireless', 'watchful'], hates: ['lazy', 'brute'],
    trait: 'travelled', events: ['ambush', 'bribe', 'homesick'],
    text: c => $t('jobs.CONTRACTS.runaway.a_magistrates_steward_has_gone', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.runaway.n_found_them_at_an_inn_two_days', { n }),
    fail: n => $t('jobs.CONTRACTS.runaway.n_followed_the_wrong_cart_for', { n }),
  },
  taxchest: {
    name: $t('jobs.CONTRACTS.taxchest.the_tax_chest'), patron: 'magistrate', tier: 2, days: [4, 6], size: 3, danger: 0.65, pay: 1.4, travel: true, scar: 'cut',
    w: { str: 0.4, agi: 0.2, end: 0.2, skl: 0.2 }, cls: ['murmillo', 'hoplomachus'], likes: ['guarded', 'steady', 'disciplined', 'shieldmate', 'travelled'], hates: ['nervous', 'lazy', 'embittered'],
    trait: 'watchful', events: ['ambush', 'bribe', 'wound', 'rivals'],
    text: c => $t('jobs.CONTRACTS.taxchest.a_years_taxes_for_the_district', { land: c.land }),
    win: n => $t('jobs.CONTRACTS.taxchest.they_were_tried_twice_on_the', { n }),
    fail: n => $t('jobs.CONTRACTS.taxchest.the_cart_went_into_a_ravine_the', { n }),
  },
};

// The weights above were written when there were four skills. What was asked of endurance is asked of the
// others in proportion, so that each contract's weights still add up to one.
for (const k in CONTRACTS) {
  const w = CONTRACTS[k].w, rest = 1 - (w.end || 0);
  delete w.end;
  for (const s of STATS) w[s] = rest > 0 ? (w[s] || 0) / rest : 1 / STATS.length;
}

// The going rate: between a fifth and a quarter of what the same men would win at the games over the same days. Work
// away from the sand keeps a school fed between games; it is not a way to grow rich, or great. (At 0.065, and with
// three to six offers every market week, work paid a school as much as the arena did and no careful player could lose:
// see tools/race.js.)
const JOB_RATE = 0.09;
// What work away from the sand is worth besides the money. It is a living, not a road to glory: a man learns far less
// on somebody's doorstep than at the post or in the arena, and the town talks of it far less than of a bout.
const JOB_XP = 1;                 // to each man who comes home from work done better than was asked (a bout won gives 5); nothing otherwise
const JOB_PROG = 0.08;            // of a day's training in the skill the work leans on, for each day away
const JOB_TRAIT = [0.12, 0.08];   // the chance a man comes home having learned the trade's trait: well suited to the work, or not
const JOB_WELL = 0.1;             // how much over the price is paid for work done better than asked
const contractFame = D => (D.fame ? Math.round(D.fame * (1 + tier() * 0.25)) : 0);
const DANGER_WORD = d => d <= 0 ? $t('jobs.DANGER_WORD.no_danger') : d < 0.4 ? $t('jobs.DANGER_WORD.some_danger') : d < 0.65 ? $t('jobs.DANGER_WORD.dangerous') : $t('jobs.DANGER_WORD.deadly_work');
const jobNeed = (t, diff) => rivalBudget(t) / 4 * diff;
const jobById = id => (G.jobs || []).find(j => j.id === +id) || null;
const jobOf = g => g && g.away ? jobById(g.away) : null;
const home = () => G.roster.filter(g => !g.away);
const inTourney = g => !!(G.tourney && G.tourney.state !== 'done' && G.tourney.entrant === g.id);
const canSend = g => !!g && !g.away && g.injury <= 0 && !inTourney(g);
const namesOf = gs => gs.length < 2 ? (gs[0] ? gs[0].name : 'nobody') : $t('jobs.namesOf.join_and_name', { join: gs.slice(0, -1).map(g => g.name).join(', '), name: gs[gs.length - 1].name });
const jobMen = J => J.ids.map(byId).filter(Boolean);
const jn = J => { const m = J && jobMen(J); return m && m.length ? namesOf(m) : $t('jobs.jn.your_man'); };

// What a contract or a step of a quest asks of a man.
function jobDef(J) { return CONTRACTS[J.type]; }
function jobTitle(J) { return CONTRACTS[J.type].name; }

// How well one man suits a piece of work: a score to set against what it needs, and the reasons.
function aptitude(g, D, land) {
  let base = 0, mult = 1;
  const why = [];
  STATS.forEach(s => { base += (D.w[s] || 0) * g.stats[s]; });
  if ((D.cls || []).includes(g.cls)) { mult += 0.1; why.push($t('jobs.aptitude.a_name_s_work', { name: CLASSES[g.cls].name })); }
  for (const t of (D.likes || [])) if (g.traits.includes(t)) { mult += 0.08; why.push(TRAITS[t].name.toLowerCase()); }
  for (const t of (D.hates || [])) if (g.traits.includes(t)) { mult -= 0.1; why.push($t('jobs.aptitude.but_name', { name: TRAITS[t].name.toLowerCase() })); }
  if (land && g.origin === land) { mult += 0.15; why.push($t('jobs.aptitude.knows_land', { land })); }
  if (g.traits.includes('travelled') && !(D.likes || []).includes('travelled')) { mult += 0.08; why.push('well-travelled'); }
  if (D.glory) { const f = Math.min(0.24, g.wins * 0.03); if (f > 0) { mult += f; why.push($t('jobs.aptitude.a_known_face')); } }
  if (g.morale < 40) why.push($t('jobs.aptitude.but_his_morale_is_low'));
  if (g.fatigue > 60) why.push($t('jobs.aptitude.but_tired'));
  mult *= (0.85 + g.morale / 400) * (1 - Math.max(0, g.fatigue - 50) / 250);
  return { score: base * mult, why };
}

// The chance that these men bring the work off.
function jobOdds(D, need, men, edge, land) {
  if (!men.length) return 0;
  let score = men.reduce((s, g) => s + aptitude(g, D, land).score, 0) / men.length;
  for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) {
    const b = bondBetween(men[i], men[j]);
    if (b) score *= b.type === 'friend' ? 1.08 : 0.9;
  }
  return clamp(0.5 + (score / need - 1) * 0.9, 0.05, 0.95) + (edge || 0);   // what happens on the road can settle it either way
}
const oddsWord = p => p >= 0.75 ? $t('jobs.oddsWord.well_suited') : p >= 0.5 ? $t('jobs.oddsWord.suited') : p >= 0.3 ? $t('jobs.oddsWord.a_risk') : $t('jobs.oddsWord.poorly_suited');
const contractOdds = (c, men) => jobOdds(CONTRACTS[c.type], c.need, men, 0, c.land);

// Would he be away on a games week?
function missesGames(days) {
  for (let d = G.day; d < G.day + days; d++) if (gamesOn(d)) return true;
  return false;
}
// A man who might not come back: broken in spirit, or with a broken promise to remember.
function flightRisk(g) {
  if (g.traits.includes('atpeace') || g.grateful) return false;
  return g.traits.includes('embittered') || g.morale < 25;
}

// What the town thinks of your house's work away from the sand: 0 to 100. Good service raises it, a failure or men
// called home lower it. A house with a name is paid more, and is offered more.
const WORK_NAMES = [[85, $t('jobs.WORK_NAMES.first_choice')], [60, $t('jobs.WORK_NAMES.sought_after')], [35, $t('jobs.WORK_NAMES.reliable')], [12, $t('jobs.WORK_NAMES.tried')], [0, $t('jobs.WORK_NAMES.unknown')]];
const workRep = () => G.workRep || 0;
const workWord = r => WORK_NAMES.find(x => r >= x[0])[1];
const workPay = r => 1 + r * 0.002;
const workOffers = (t, r) => 1 + (r >= 60 ? 1 : 0);      // one offer each market week, and a second for a house that is sought after: work is not always to be had
function workMove(d) { G.workRep = clamp(workRep() + d, 0, 100); }
function makeContract(type, t) {
  const D = CONTRACTS[type], days = rint(D.days[0], D.days[1]), diff = rand(0.85, 1.3);
  return {
    id: ++G.nextId, type, patron: D.patron, days, size: D.size, diff, need: jobNeed(t, diff),
    land: D.travel ? pick(ORIGINS).name : null, asked: false,
    pay: Math.max(5, round5(WORK_BASE[t] * JOB_RATE * days * Math.pow(D.size, 0.85) * D.pay * (0.6 + 0.5 * diff) * workPay(workRep()))),      // never nothing: a day's light work in a village rounds down to it otherwise
    favor: 1 + Math.round(days / 6),
  };
}
// The terms men are sent on. Standard: paid on success. An advance: a third now, a third on success, and the rest
// forgone. Provisioned: a fifth of the pay spent on guides, mules and bribes, for a better chance. Hazard pay, on
// dangerous work only: three-tenths more, but the patron thinks the less of you for asking.
const TERMS = {
  standard: { name: $t('jobs.TERMS.standard.standard'), what: $t('jobs.TERMS.standard.paid_in_full_when_the_work_is') },
  advance: { name: $t('jobs.TERMS.advance.an_advance'), what: $t('jobs.TERMS.advance.you_are_paid_a_third_now_and_a') },
  provision: { name: $t('jobs.TERMS.provision.provisioned'), what: $t('jobs.TERMS.provision.20_of_the_pay_is_spent_now_on') },
  hazard: { name: $t('jobs.TERMS.hazard.hazard_pay'), what: $t('jobs.TERMS.hazard.dangerous_work_only_30_more_pay') },
};
function contractTerms(c, terms) {
  const D = CONTRACTS[c.type];
  if (terms === 'advance') { const third = round5(c.pay / 3); return { now: third, pay: third, favor: c.favor, edge: 0, cost: 0 }; }
  if (terms === 'provision') return { now: 0, pay: c.pay, favor: c.favor, edge: 0.08, cost: round5(c.pay * 0.2) };
  if (terms === 'hazard' && D.danger >= 0.5) return { now: 0, pay: round5(c.pay * 1.3), favor: Math.max(1, Math.round(c.favor / 2)), edge: 0, cost: 0, sour: 1 };
  return { now: 0, pay: c.pay, favor: c.favor, edge: 0, cost: 0 };
}
// Once between games a few coins in the right taverns turn up one more piece of work.
const askAroundCost = () => 20 + tier() * 15;
function askAroundBlock() {
  if (G.askedAround === dealCycle()) return $t('jobs.askAroundBlock.you_have_asked_around_since_the');
  const t = tier();
  if (!Object.keys(CONTRACTS).some(k => CONTRACTS[k].tier <= t && !G.contracts.some(c => c.type === k) && !G.jobs.some(J => J.type === k))) return $t('jobs.askAroundBlock.there_is_no_other_work_to_be_had');
  if (G.denarii < askAroundCost()) return $t('jobs.askAroundBlock.you_are_v_denarii_short', { v: askAroundCost() - G.denarii });
  return '';
}
function askAround() {
  if (askAroundBlock()) return null;
  const t = tier(), types = Object.keys(CONTRACTS).filter(k => CONTRACTS[k].tier <= t && !G.contracts.some(c => c.type === k) && !G.jobs.some(J => J.type === k));
  G.denarii -= askAroundCost(); G.askedAround = dealCycle();
  const c = makeContract(pick(types), t); G.contracts.push(c);
  return c;
}

function genContracts() {
  const t = tier();
  for (const c of (G.contracts || [])) {
    if (!c.asked) continue;
    favor(c.patron, -3);
    log($t('jobs.genContracts.name_asked_a_service_of_you_and', { name: PATRONS[c.patron].name }), 'bad');
  }
  const types = Object.keys(CONTRACTS).filter(k => CONTRACTS[k].tier <= t).sort(() => Math.random() - 0.5).slice(0, workOffers(t, workRep()));
  G.contracts = types.map(type => makeContract(type, t));
  // a patron who thinks well of you sometimes asks for you by name: worth more, and costly to ignore
  const friend = Object.keys(G.patrons).filter(k => G.patrons[k] >= 35 && G.contracts.some(c => c.patron === k));
  if (friend.length && chance(0.5)) {
    const c = pick(G.contracts.filter(x => friend.includes(x.patron)));
    c.asked = true; c.favor = Math.round(c.favor * 1.5);
  }
}

// One event on the road, somewhere in the middle of the work.
function planEvent(J, D, days) {
  J.eventDay = days >= 2 && (D.events || []).length && chance(0.4) ? G.day + rint(1, days - 1) : 0;      // most work passes without a word from the road
}

function sendContract(cid, ids, terms) {
  const c = (G.contracts || []).find(x => x.id === +cid);
  const men = [...new Set(ids.map(Number))].map(byId);
  if (!c || men.length !== c.size || !men.every(canSend)) return false;
  const D = CONTRACTS[c.type], T = contractTerms(c, terms);
  if (T.cost > G.denarii) return false;
  G.denarii += T.now - T.cost; if (T.sour) favor(c.patron, -1);
  const J = { id: ++G.nextId, kind: 'contract', type: c.type, ids: men.map(g => g.id), start: G.day, end: G.day + c.days,
    need: c.need, land: c.land, pay: T.pay, favor: T.favor, patron: c.patron, asked: c.asked, edge: T.edge, terms: TERMS[terms] && !(terms === 'hazard' && !T.sour) ? terms : 'standard' };
  planEvent(J, D, c.days);
  men.forEach(g => { g.away = J.id; });
  G.jobs.push(J);
  G.contracts = G.contracts.filter(x => x !== c);
  log($t('jobs.sendContract.namesof_v_on_contract_for_name', { namesOf: namesOf(men), v: men.length > 1 ? $t('jobs.sendContract.leave') : $t('jobs.sendContract.leaves'), name: PATRONS[c.patron].name, name2: D.name, days: c.days, v2: c.days === 1 ? '' : 's' }));
  save();
  return true;
}

// ---------- coming home ----------

function fieldWound(g, days, scar) {
  g.injury = Math.max(g.injury, Math.round(days * (g.traits.includes('frail') ? 1.5 : 1)));
  g.hp = Math.max(1, Math.round(maxHp(g) * 0.5));
  addScar(g, scar || 'cut');
}
function diesAway(g, where) {
  G.roster = G.roster.filter(x => x !== g);
  departed(g, 'dead');
  G.fallen.push({ name: g.name, cls: g.cls, wins: g.wins, day: G.day, by: '' });
  log($t('jobs.diesAway.name_the_name2_died_where_wins', { name: g.name, name2: CLASSES[g.cls].name, where, wins: g.wins }), 'bad');
  G.roster.forEach(x => { x.morale = clamp(x.morale - 8, 0, 100); });
}
function deserts(g) {
  g.gear = emptyGear();                       // he does not send his kit back
  G.roster = G.roster.filter(x => x !== g);
  departed(g, 'deserted');
  log($t('jobs.deserts.name_did_not_come_back_he_is', { name: g.name }), 'bad');
  G.roster.forEach(x => { x.morale = clamp(x.morale - 4, 0, 100); });
}

// Men who share a road come back changed toward each other.
function roadBonds(men, win, lines) {
  for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) {
    const a = men[i], b = men[j], bond = bondBetween(a, b);
    if (!bond && win && chance(0.3) && makeBond(a, b, 'friend')) lines.push($t('jobs.roadBonds.name_and_name2_shared_a_fire_and', { name: a.name, name2: b.name }));
    else if (!bond && !win && chance(0.25) && makeBond(a, b, 'rival')) lines.push($t('jobs.roadBonds.name_and_name2_each_blame_the', { name: a.name, name2: b.name }));
    else if (bond && bond.type === 'rival' && win && chance(0.3)) {
      bond.type = 'friend';
      addStory(a, $t('jobs.roadBonds.made_his_peace_with_name_on_the', { name: b.name })); addStory(b, $t('jobs.roadBonds.made_his_peace_with_name_on_the', { name: a.name }));
      lines.push($t('jobs.roadBonds.somewhere_on_the_road_name_and', { name: a.name, name2: b.name }));
    } else if (bond && bond.type === 'friend' && !win && chance(0.15)) {
      G.bonds = G.bonds.filter(x => x !== bond);
      addStory(a, $t('jobs.roadBonds.fell_out_with_name', { name: b.name })); addStory(b, $t('jobs.roadBonds.fell_out_with_name', { name: a.name }));
      lines.push($t('jobs.roadBonds.name_and_name2_are_no_longer', { name: a.name, name2: b.name }));
    }
  }
}

// The work is over, one way or another. Settles every man who went and writes the report.
function finishJob(J) {
  G.jobs = G.jobs.filter(x => x !== J);
  const D = jobDef(J), all = jobMen(J);
  all.forEach(g => { g.away = null; });
  if (!all.length) return;
  const title = jobTitle(J), names = namesOf(all), lines = [];
  const p = jobOdds(D, J.need, all, J.edge, J.land);
  const roll = Math.random(), win = !J.abandon && roll < p;
  const well = win && roll < Math.min(p, 0.95) - 0.5;            // men well suited to it sometimes do better than was asked
  const half = !win && !J.abandon && roll < p + 0.12;            // and a near thing is not a whole failure
  const top = STATS.slice().sort((a, b) => (D.w[b] || 0) - (D.w[a] || 0))[0];
  const days = Math.max(1, J.end - J.start);
  const back = [], fled = new Set();
  // Snapshot this job's settlement. Another party can change the same standings this morning.
  const before = { favor: G.patrons[J.patron], fame: G.fame, rep: workRep() };
  let paid = 0;

  for (const g of all) {
    if (J.flight === g.id || (flightRisk(g) && chance(g.traits.includes('embittered') ? 0.35 : 0.25))) {
      lines.push(`<span class="bad">${$t('jobs.finishJob.name_slipped_away_on_the_road', { name: g.name })}</span>`);
      fled.add(g);
      deserts(g);
      continue;
    }
    if (!J.abandon && D.danger > 0 && chance(D.danger * (win ? 0.28 : 0.6))) {
      if (!win && D.danger >= 0.5 && chance(clamp(D.danger * 0.25 - mercyBonus(), 0.02, 0.3))) {
        lines.push(`<span class="bad">${$t('jobs.finishJob.name_did_not_live_to_come_home', { name: g.name })}</span>`);
        diesAway(g, $t('jobs.finishJob.on_contract'));
        continue;
      }
      fieldWound(g, rint(2, 5), D.scar);
      lines.push(`${$t('jobs.finishJob.name_comes_back_wounded_and_will', { name: g.name, injury: g.injury, v: g.injury === 1 ? '' : 's' })}`);
    }
    back.push(g);
  }

  for (const g of back) {
    g.fatigue = clamp(Math.max(g.fatigue * 0.5, 38 + 45 * D.danger), 0, 100);
    g.morale = clamp(g.morale + (J.abandon ? -4 : win ? 6 : -6), g.traits.includes('atpeace') ? 60 : 0, 100);
    if (!J.abandon) {
      if (well) g.xp += JOB_XP;
      addProg(g, top, JOB_PROG * days * g.pot[top]);
    }
  }

  if (J.abandon) {
    lines.unshift($t('jobs.finishJob.names_v_called_home_before_the', { names, v: all.length > 1 ? $t('jobs.finishJob.were') : $t('jobs.finishJob.was') }));
    favor(J.patron, -3); workMove(-4); lines.push($t('jobs.finishJob.recalled', { name: PATRONS[J.patron].name }));
  } else {
    lines.unshift((win ? D.win : D.fail)(names, J));
    if (win) {
      if (well) { const more = Math.max(5, round5(J.pay * JOB_WELL)); J.pay += more; J.favor += 1; lines.push(`<span class="gold">${$t('jobs.finishJob.it_was_better_done_than_was', { more })}</span>`); }
      paid = J.pay;
      G.denarii += paid; favor(J.patron, J.favor); workMove((J.asked ? 6 : 4) + (well ? 1 : 0));
      lines.push($t('jobs.finishJob.paid', { name: PATRONS[J.patron].name, paid }));
      if (D.fame) { const f = contractFame(D); G.fame += f; back.forEach(g => { g.fame += Math.round(f / back.length); }); }
      for (const k in (D.anger || {})) {
        const was = G.patrons[k];
        favor(k, D.anger[k]);
        const loss = was - G.patrons[k], name = PATRONS[k].name;
        lines.push(loss ? $t('jobs.finishJob.anger', { name, loss }) : $t('jobs.finishJob.objects', { name }));
      }
      if (D.feud) { const H = pick(G.houses); feud(H, D.feud); lines.push(`<span class="dim">${$t('jobs.finishJob.name_had_a_man_in_the_same_pit', { name: houseDef(H.id).name })}</span>`); }
      for (const g of back) {
        addStory(g, $t('jobs.finishJob.did_good_service_on_contract', { name: D.name }));
        if (D.trait && !g.traits.includes(D.trait) && chance(p >= 0.75 ? JOB_TRAIT[0] : JOB_TRAIT[1])) {
          g.traits.push(D.trait); addStory(g, `Learned: ${TRAITS[D.trait].name}.`);
          lines.push(`${$t('jobs.finishJob.name_has_learned_something_out', { name: g.name, name2: TRAITS[D.trait].name, desc: TRAITS[D.trait].desc })}`);
        }
      }
    } else if (half) {
      paid = round5(J.pay * 0.5);
      G.denarii += paid; workMove(-2);
      lines.push($t('jobs.finishJob.it_was_not_all_lost_name_pays', { name: PATRONS[J.patron].name, part: paid }));
      back.forEach(g => addStory(g, $t('jobs.finishJob.half_did_the_work_on_contract', { name: D.name })));
    } else {
      const loss = (J.asked || J.bribed ? 6 : 4) + (J.terms === 'advance' ? 2 : 0);
      favor(J.patron, -loss); workMove(-6);
      lines.push($t('jobs.finishJob.unpaid', { name: PATRONS[J.patron].name }));
      back.forEach(g => addStory(g, $t('jobs.finishJob.failed_on_contract_name', { name: D.name })));
      log($t('jobs.finishJob.the_contract_failed_name', { name: D.name }), 'bad');
    }
    if (win || half) {
      const v = back.length === 1 ? $t('jobs.finishJob.returns') : $t('jobs.finishJob.return');
      if (!back.length) log($t('jobs.finishJob.none', { name: D.name, paid }), 'bad');
      else if (win) log($t('jobs.finishJob.names_v_from_contract_name_pay', { names: namesOf(back), v, name: D.name, pay: paid }), 'good');
      else log($t('jobs.finishJob.names_v_from_contract_name_with', { names: namesOf(back), v, name: D.name, part: paid }));
    }
    roadBonds(back, win, lines);
  }
  for (const g of back) {
    if (checkRank(g)) { addStory(g, $t('jobs.finishJob.rose_to_the_rank_of_name', { name: RANKS[g.rank].name })); lines.push(`<span class="gold">${$t('jobs.finishJob.name_rises_to_the_rank_of_name2', { name: g.name, name2: RANKS[g.rank].name })}</span>`); }
  }
  const result = {
    week: G.day, patron: J.patron, terms: J.terms || 'standard',
    outcome: J.abandon ? 'recalled' : well ? 'exceptional' : win ? 'success' : half ? 'partial' : 'failed',
    paid, favor: G.patrons[J.patron] - before.favor, fame: G.fame - before.fame, rep: workRep() - before.rep,
    men: all.map(g => ({
      id: g.id, name: g.name, injury: g.injury, fatigue: Math.round(g.fatigue),
      state: fled.has(g) ? 'deserted' : !back.includes(g) ? 'fallen' : g.injury ? 'wounded' : 'returned',
    })),
  };
  G.reports.push({ title, html: lines.map(l => `<p>${l}</p>`).join(''), result });
}

// Called each morning: road events fall due, and men come home.
function jobsTick() {
  for (const g of home()) {
    if (g.quest && G.day - g.quest.since > 0 && (G.day - g.quest.since) % 15 === 0) {
      g.morale = clamp(g.morale - 8, 0, 100);
      log($t('jobs.jobsTick.name_is_still_waiting_for_you_to', { name: g.name }), 'bad');
    }
  }
  for (const J of G.jobs.slice()) {
    if (G.day >= J.end) { finishJob(J); continue; }
    if (J.eventDay === G.day) {
      const id = fieldEventFor(J);
      if (id) { G.fieldSeen = (G.fieldSeen || []).concat(id).slice(-FIELD_MEMORY); G.fieldLast = G.day; raiseEvent(id, FIELD_EVENTS[id].make(J)); }
    }
  }
  if (!isGamesDay() && chance(0.07) && EVENTS.quest.can()) raiseEvent('quest', EVENTS.quest.make());
}

// Which matter, if any, comes up from this outing this week. Word from the road never comes two days running, however many
// are away; and nothing that has come up lately comes up again until a good many other things have.
const FIELD_GAP = 3, FIELD_MEMORY = 8;
function fieldEventFor(J) {
  if (G.fieldLast && G.day - G.fieldLast < FIELD_GAP) return null;
  const D = jobDef(J), seen = G.fieldSeen || [];
  const ids = (D.events || []).concat(Object.keys(FIELD_EVENTS).filter(id => FIELD_EVENTS[id].fits && FIELD_EVENTS[id].fits(D)))
    .filter((id, i, all) => all.indexOf(id) === i && !seen.includes(id) && FIELD_EVENTS[id].can(J));
  return ids.length ? pick(ids) : null;
}

// ---------- events: more than one may now be waiting ----------

function raiseEvent(id, c) {
  if (G.pendingEvent) G.eventQueue.push({ id, c }); else G.pendingEvent = { id, c };
}
function nextEvent() {
  while (!G.pendingEvent && G.eventQueue.length) {
    const e = G.eventQueue.shift();
    if (EVENTS[e.id]) G.pendingEvent = e;
  }
}

// ---------- what happens on the road ----------
// Each is raised for one outing. c.job is the outing; c.g the man it turns on.

const GONE = $t('jobs.GONE.by_the_time_your_answer_reached');
const fieldCtx = (J, more) => Object.assign({ job: J.id, g: pick(J.ids) }, more || {});
const lowest = J => jobMen(J).sort((a, b) => a.morale - b.morale)[0];
// runs fn with the outing and its men, or says the moment has passed
const onJob = (c, fn) => { const J = jobById(c.job), men = J ? jobMen(J) : []; return J && men.length ? fn(J, men, byId(c.g) || men[0]) : GONE; };
const abandon = J => { J.abandon = true; J.end = G.day + 1; J.eventDay = 0; };

const FIELD_EVENTS = {
  ambush: {
    title: $t('jobs.FIELD_EVENTS.ambush.your_men_are_stopped_on_the_road'),
    can: () => true,
    make: J => fieldCtx(J, { cost: 25 + tier() * 25 }),
    text: c => `${$t('jobs.FIELD_EVENTS.ambush.a_message_arrives_from_the_road', { jn: jn(jobById(c.job)), cost: c.cost, v: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.ambush.them') : $t('jobs.FIELD_EVENTS.ambush.him') })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.ambush.tell_them_to_fight_their_way'), run: c => onJob(c, (J, men, g) => {
        if (chance(clamp(jobOdds(jobDef(J), J.need, men, 0.1, J.land), 0.2, 0.9))) {
          J.edge += 0.1; men.forEach(x => { x.morale = clamp(x.morale + 5, 0, 100); });
          return $t('jobs.FIELD_EVENTS.ambush.the_armed_men_turned_out_to_be', { namesOf: namesOf(men) });
        }
        J.edge -= 0.15; fieldWound(g, rint(2, 4));
        return $t('jobs.FIELD_EVENTS.ambush.more_armed_men_were_hiding', { name: g.name });
      }) },
      { label: c => $t('jobs.FIELD_EVENTS.ambush.pay_what_they_ask_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => onJob(c, () => { G.denarii -= c.cost; return $t('jobs.FIELD_EVENTS.ambush.you_send_the_cost_denarii_and', { cost: c.cost }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.ambush.tell_them_to_go_another_way_a'), run: c => onJob(c, (J, men) => {
        J.end++; men.forEach(x => { x.fatigue = clamp(x.fatigue + 15, 0, 100); });
        return $t('jobs.FIELD_EVENTS.ambush.your_men_go_round_through_the');
      }) },
    ],
  },
  bribe: {
    title: $t('jobs.FIELD_EVENTS.bribe.your_fighter_is_offered_a_bribe'),
    make: J => fieldCtx(J, { pay: 30 + tier() * 30 }),
    text: c => `${$t('jobs.FIELD_EVENTS.bribe.name_sends_you_a_message_from', { name: gn(c.g), pay: c.pay })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.bribe.take_the_bribe_pay_denarii_the', { pay: c.pay }), run: c => onJob(c, J => { G.denarii += c.pay; J.edge -= 0.35; J.bribed = true; return $t('jobs.FIELD_EVENTS.bribe.you_tell_him_to_take_it_and_the', { pay: c.pay }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.bribe.refuse_the_bribe'), run: c => onJob(c, (J, men, g) => { J.edge += 0.05; g.morale = clamp(g.morale + 4, 0, 100); return $t('jobs.FIELD_EVENTS.bribe.name_sends_the_stranger_away_and', { name: g.name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.bribe.take_it_and_warn_his_employer'), run: c => onJob(c, (J, men, g) => {
        if (chance(0.55)) { G.denarii += c.pay; J.edge += 0.15; return $t('jobs.FIELD_EVENTS.bribe.the_employer_is_pleased_to_be', { name: g.name, pay: c.pay }); }
        J.edge -= 0.1; fieldWound(g, rint(2, 3));
        return $t('jobs.FIELD_EVENTS.bribe.the_stranger_found_out_his', { name: g.name });
      }) },
    ],
  },
  insult: {
    title: $t('jobs.FIELD_EVENTS.insult.your_fighter_is_being_treated'),
    make: J => fieldCtx(J),
    text: c => `${$t('jobs.FIELD_EVENTS.insult.you_hear_that_name_s_employer_is', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.insult.tell_him_to_put_up_with_it_his'), run: c => onJob(c, (J, men, g) => { J.edge += 0.08; g.morale = clamp(g.morale - 10, 0, 100); return $t('jobs.FIELD_EVENTS.insult.name_puts_up_with_it_as_you', { name: g.name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.insult.let_him_answer_back_his_morale'), run: c => onJob(c, (J, men, g) => {
        g.morale = clamp(g.morale + 10, 0, 100); J.edge -= 0.2;
        return $t('jobs.FIELD_EVENTS.insult.name_tells_his_employer_what_he', { name: g.name });
      }) },
    ],
  },
  wound: {
    title: $t('jobs.FIELD_EVENTS.wound.your_fighter_is_hurt_on_the_job'),
    can: J => jobDef(J).danger > 0,
    make: J => fieldCtx(J, { cost: 30 + tier() * 20 }),
    text: c => `${$t('jobs.FIELD_EVENTS.wound.name_has_been_cut_across_the', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.wound.pay_the_physician_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => onJob(c, () => { G.denarii -= c.cost; return $t('jobs.FIELD_EVENTS.wound.the_physician_cleans_and_dresses'); }) },
      { label: () => $t('jobs.FIELD_EVENTS.wound.have_him_carry_on_untreated_he'), run: c => onJob(c, (J, men, g) => { J.edge -= 0.1; fieldWound(g, rint(3, 5)); return $t('jobs.FIELD_EVENTS.wound.name_bandages_the_wound_himself', { name: g.name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.wound.call_them_home_the_job_is'), run: c => onJob(c, (J, men, g) => { abandon(J); fieldWound(g, 2); return $t('jobs.FIELD_EVENTS.wound.you_call_your_men_home_the_job'); }) },
    ],
  },
  dice: {
    title: $t('jobs.FIELD_EVENTS.dice.your_men_want_to_gamble'),
    can: () => true,
    make: J => fieldCtx(J, { stake: 20 + tier() * 20 }),
    text: c => `${$t('jobs.FIELD_EVENTS.dice.jn_v_met_some_mule_drivers', { jn: jn(jobById(c.job)), v: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.dice.have') : $t('jobs.FIELD_EVENTS.dice.has'), v2: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.dice.ask') : $t('jobs.FIELD_EVENTS.dice.asks'), stake: c.stake, v3: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.ambush.them') : $t('jobs.FIELD_EVENTS.ambush.him') })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.dice.let_them_play_morale_6_win_or', { stake: c.stake }), run: c => onJob(c, (J, men) => {
        men.forEach(x => { x.morale = clamp(x.morale + 6, 0, 100); });
        if (chance(0.5)) { G.denarii += c.stake; return $t('jobs.FIELD_EVENTS.dice.they_win_you_gain_stake_denarii', { stake: c.stake }); }
        G.denarii -= c.stake; men.forEach(x => { x.fatigue = clamp(x.fatigue + 10, 0, 100); });
        return $t('jobs.FIELD_EVENTS.dice.they_lose_you_are_stake_denarii', { stake: c.stake });
      }) },
      { label: () => $t('jobs.FIELD_EVENTS.dice.forbid_it_morale_5'), run: c => onJob(c, (J, men) => { men.forEach(x => { x.morale = clamp(x.morale - 5, 0, 100); }); J.edge += 0.05; return $t('jobs.FIELD_EVENTS.dice.you_forbid_it_and_they_go_to_bed'); }) },
    ],
  },
  rivals: {
    title: $t('jobs.FIELD_EVENTS.rivals.a_rival_schools_men_insult_yours'),
    can: () => true,
    make: J => fieldCtx(J, { h: pick(G.houses).id }),
    text: c => `${$t('jobs.FIELD_EVENTS.rivals.fighters_from_name_are_in_the', { name: houseDef(c.h).name, jn: jn(jobById(c.job)) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.rivals.tell_them_to_keep_away_morale_3'), run: c => onJob(c, (J, men) => { men.forEach(x => { x.morale = clamp(x.morale - 3, 0, 100); }); return $t('jobs.FIELD_EVENTS.rivals.your_men_avoid_them_as_you'); }) },
      { label: () => $t('jobs.FIELD_EVENTS.rivals.let_them_fight_it_out_risky'), run: c => onJob(c, (J, men, g) => {
        const H = houseOf(c.h);
        if (chance(clamp(0.35 + statSum(g) / (rivalBudget(tier()) * 2.2) * 0.4, 0.3, 0.8))) {
          feud(H, 8); H.prestige = Math.max(0, H.prestige - 5); J.edge += 0.08;
          men.forEach(x => { x.xp++; x.morale = clamp(x.morale + 8, 0, 100); });
          return $t('jobs.FIELD_EVENTS.rivals.your_men_win_the_fight_name', { name: houseDef(c.h).name });
        }
        feud(H, 5); J.edge -= 0.1; fieldWound(g, rint(2, 4));
        return $t('jobs.FIELD_EVENTS.rivals.there_were_more_of_them_than', { name: g.name });
      }) },
    ],
  },
  homesick: {
    title: $t('jobs.FIELD_EVENTS.homesick.a_fighter_may_be_planning_to_run'),
    can: J => jobMen(J).some(g => !g.traits.includes('atpeace')),
    make: J => ({ job: J.id, g: lowest(J).id, cost: 30 + tier() * 30 }),
    text: c => { const g = byId(c.g), J = jobById(c.job); return `${$t('jobs.FIELD_EVENTS.homesick.name_away_on_a_job_has_been', { name: gn(c.g), v: g && J && J.land === g.origin ? $t('jobs.FIELD_EVENTS.homesick.his_home_village_which_is_less') : $t('jobs.FIELD_EVENTS.homesick.the_coast_and_what_a_ships') })}`; },
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.homesick.promise_him_a_bonus_for_coming', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => onJob(c, (J, men, g) => { G.denarii -= c.cost; g.morale = clamp(g.morale + 15, 0, 100); return $t('jobs.FIELD_EVENTS.homesick.you_send_word_that_cost_denarii', { cost: c.cost, name: g.name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.homesick.trust_him_an_unhappy_man_may'), run: c => onJob(c, (J, men, g) => {
        if (g.morale < 45 && !g.grateful && !g.traits.includes('atpeace') && chance(0.6)) { J.flight = g.id; return $t('jobs.FIELD_EVENTS.homesick.you_do_nothing_you_will_find_out'); }
        g.morale = clamp(g.morale + 6, 0, 100);
        return $t('jobs.FIELD_EVENTS.homesick.name_was_only_asking_for_news_of', { name: g.name });
      }) },
      { label: () => $t('jobs.FIELD_EVENTS.homesick.bring_them_all_home_the_job_is'), run: c => onJob(c, J => { abandon(J); return $t('jobs.FIELD_EVENTS.homesick.you_send_your_trainer_to_bring'); }) },
    ],
  },
  windfall: {
    title: $t('jobs.FIELD_EVENTS.windfall.your_fighter_saved_a_child'),
    make: J => fieldCtx(J, { pay: 25 + tier() * 25 }),
    text: c => `${$t('jobs.FIELD_EVENTS.windfall.name_has_saved_his_employers', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.windfall.ask_for_money_pay_denarii', { pay: c.pay }), run: c => onJob(c, () => { G.denarii += c.pay; return $t('jobs.FIELD_EVENTS.windfall.the_family_sends_you_pay_denarii', { pay: c.pay }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.windfall.ask_for_a_piece_of_armour'), run: c => onJob(c, () => {
        const it = makeItem(pick(ARMOR_SLOTS), clamp(tier() + rint(0, 1), 0, 6));
        G.armoury.push(it);
        return $t('jobs.FIELD_EVENTS.windfall.the_family_sends_you_itemname', { itemName: itemName(it).toLowerCase() });
      }) },
      { label: () => $t('jobs.FIELD_EVENTS.windfall.ask_them_to_speak_well_of_you'), run: c => onJob(c, J => { favor(J.patron, 6); J.edge += 0.05; return $t('jobs.FIELD_EVENTS.windfall.the_family_praises_your_school', { name: PATRONS[J.patron].name }); }) },
    ],
  },
  crowd: {
    title: $t('jobs.FIELD_EVENTS.crowd.a_crowd_wants_your_fighter_to'),
    make: J => fieldCtx(J),
    text: c => `${$t('jobs.FIELD_EVENTS.crowd.a_crowd_has_recognised_name_at', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.crowd.let_him_perform_fame_may_annoy'), run: c => onJob(c, (J, men, g) => {
        const f = 2 + tier(); G.fame += f; g.fame += f; g.morale = clamp(g.morale + 6, 0, 100);
        if (!g.traits.includes('showy') && chance(0.4)) { J.edge -= 0.2; return $t('jobs.FIELD_EVENTS.crowd.name_performs_for_the_crowd_and', { name: g.name, f }); }
        return $t('jobs.FIELD_EVENTS.crowd.name_performs_for_the_crowd_and_2', { name: g.name, f });
      }) },
      { label: () => $t('jobs.FIELD_EVENTS.crowd.tell_him_to_keep_working'), run: c => onJob(c, J => { J.edge += 0.06; return $t('jobs.FIELD_EVENTS.crowd.he_goes_on_with_his_work_and_the'); }) },
    ],
  },
  // ---- more from the road. These are not tied to one kind of work: `fits` says which kinds they can come up on. ----
  shortpay: {
    title: $t('jobs.FIELD_EVENTS.shortpay.the_employer_wants_to_pay_partly'), fits: () => true,
    can: J => J.pay > 0,
    make: J => fieldCtx(J),
    text: c => `${$t('jobs.FIELD_EVENTS.shortpay.name_s_employer_says_he_is_short', { name: gn(c.g), name2: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.shortpay.insist_on_coin_as_agreed_favour'), run: c => onJob(c, J => { favor(J.patron, -1); return $t('jobs.FIELD_EVENTS.shortpay.you_insist_on_the_full_fee_in', { name: PATRONS[J.patron].name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.shortpay.take_wine_for_a_fifth_of_the_fee'), run: c => onJob(c, (J, men) => { J.pay = round5(J.pay * 0.8); men.forEach(x => evMor(x, 8)); home().forEach(x => evMor(x, 3)); return $t('jobs.FIELD_EVENTS.shortpay.you_accept_wine_for_a_fifth_of', { pay: J.pay }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.shortpay.let_your_fighter_bargain_for_it'), run: c => onJob(c, (J, men, g) => {
        if (chance(clamp(0.3 + g.stats.skl * 0.025, 0.3, 0.8))) { J.pay = round5(J.pay * 1.1); return $t('jobs.FIELD_EVENTS.shortpay.name_frightens_the_employer_into', { name: g.name, pay: J.pay }); }
        J.edge -= 0.12; return $t('jobs.FIELD_EVENTS.shortpay.name_bargains_badly_the_pay', { name: g.name });
      }) },
    ],
  },
  sickness: {
    title: $t('jobs.FIELD_EVENTS.sickness.your_men_are_sick_from_bad_water'), fits: D => !!D.travel,
    can: () => true,
    make: J => fieldCtx(J, { cost: 20 + tier() * 15 }),
    text: c => `${$t('jobs.FIELD_EVENTS.sickness.jn_drank_from_a_bad_well_on_the', { jn: jn(jobById(c.job)), v: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.dice.have') : $t('jobs.FIELD_EVENTS.dice.has'), cost: c.cost })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.sickness.buy_the_cure_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => onJob(c, () => { G.denarii -= c.cost; return $t('jobs.FIELD_EVENTS.sickness.the_cure_works_by_noon_your_men'); }) },
      { label: () => $t('jobs.FIELD_EVENTS.sickness.rest_for_a_week_home_a_week_late'), run: c => onJob(c, (J, men) => { J.end++; men.forEach(x => { x.fatigue = clamp(x.fatigue - 10, 0, 100); }); return $t('jobs.FIELD_EVENTS.sickness.your_men_rest_for_a_week_until'); }) },
      { label: () => $t('jobs.FIELD_EVENTS.sickness.make_them_go_on_sick_tiring'), run: c => onJob(c, (J, men) => { J.edge -= 0.1; men.forEach(x => { x.fatigue = clamp(x.fatigue + 20, 0, 100); evMor(x, -5); }); return $t('jobs.FIELD_EVENTS.sickness.your_men_travel_on_while_still'); }) },
    ],
  },
  stranger: {
    title: $t('jobs.FIELD_EVENTS.stranger.a_stranger_wants_to_travel_with'), fits: D => !!D.travel,
    can: () => true,
    make: J => fieldCtx(J, { stake: 15 + tier() * 15 }),
    text: c => `${$t('jobs.FIELD_EVENTS.stranger.a_stranger_on_the_road_who_looks', { jn: jn(jobById(c.job)) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.stranger.let_him_come_along_may_help_or'), run: c => onJob(c, (J, men) => {
        if (chance(0.6)) { J.edge += 0.06; men.forEach(x => evMor(x, 3)); return $t('jobs.FIELD_EVENTS.stranger.he_turns_out_to_be_an_honest_old'); }
        G.denarii -= c.stake; return $t('jobs.FIELD_EVENTS.stranger.he_was_a_thief_he_is_gone_before', { stake: c.stake });
      }) },
      { label: () => $t('jobs.FIELD_EVENTS.stranger.send_him_away'), run: c => onJob(c, () => $t('jobs.FIELD_EVENTS.stranger.your_men_send_him_away_you_will')) },
    ],
  },
  sidebout: {
    title: $t('jobs.FIELD_EVENTS.sidebout.an_offer_of_a_private_fight'), fits: D => D.danger > 0 || !!D.glory,
    make: J => fieldCtx(J, { pay: 40 + tier() * 35 }),
    text: c => `${$t('jobs.FIELD_EVENTS.sidebout.a_rich_man_has_seen_name_at_his', { name: gn(c.g), pay: c.pay })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.sidebout.let_him_fight_pay_denarii_if_he', { pay: c.pay }), run: c => onJob(c, (J, men, g) => {
        if (chance(clamp(0.4 + statSum(g) / (rivalBudget(tier()) * 2.2) * 0.4, 0.35, 0.85))) { G.denarii += c.pay; g.xp++; evMor(g, 8); return `${$t('jobs.FIELD_EVENTS.sidebout.name_wins_the_cooks_son_was_big', { name: g.name, pay: c.pay })}`; }
        J.edge -= 0.1; fieldWound(g, rint(2, 3)); return $t('jobs.FIELD_EVENTS.sidebout.name_loses_the_cooks_son_was_an', { name: g.name });
      }) },
      { label: () => $t('jobs.FIELD_EVENTS.sidebout.refuse_he_is_there_to_work_his'), run: c => onJob(c, (J, men, g) => { J.edge += 0.05; evMor(g, -3); return $t('jobs.FIELD_EVENTS.sidebout.name_turns_the_fight_down_he_is', { name: g.name }); }) },
    ],
  },
  admirer: {
    title: $t('jobs.FIELD_EVENTS.admirer.someone_in_the_household_admires'), fits: D => !D.travel,
    make: J => fieldCtx(J, { gift: 25 + tier() * 25 }),
    text: c => `${$t('jobs.FIELD_EVENTS.admirer.someone_in_his_employers', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.admirer.tell_him_to_refuse_politely_his'), run: c => onJob(c, (J, men, g) => { J.edge += 0.05; evMor(g, -5); return $t('jobs.FIELD_EVENTS.admirer.name_sends_the_letter_back', { name: g.name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.admirer.let_him_do_as_he_likes_may_pay'), run: c => onJob(c, (J, men, g) => {
        if (chance(0.6)) { G.denarii += c.gift; evMor(g, 12); return $t('jobs.FIELD_EVENTS.admirer.nobody_finds_out_name_is_very', { name: g.name, gift: c.gift }); }
        J.edge -= 0.3; favor(J.patron, -3); return $t('jobs.FIELD_EVENTS.admirer.the_admirer_was_the_employers', { name: PATRONS[J.patron].name });
      }) },
    ],
  },
  jobThief: {      // (the school has events called thief, omen and brawl of its own: these must not take their names)
    title: $t('jobs.FIELD_EVENTS.jobThief.a_boy_tries_to_rob_your_fighter'), fits: () => true,
    can: () => true,
    make: J => fieldCtx(J),
    text: c => `${$t('jobs.FIELD_EVENTS.jobThief.name_woke_in_the_night_and', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.jobThief.hand_him_to_the_town_watch'), run: c => onJob(c, () => { favor('magistrate', 2); return $t('jobs.FIELD_EVENTS.jobThief.your_fighter_hands_the_boy_over'); }) },
      { label: () => $t('jobs.FIELD_EVENTS.jobThief.let_him_go'), run: c => onJob(c, () => $t('jobs.FIELD_EVENTS.jobThief.your_fighter_lets_the_boy_go_and')) },
      { label: () => $t('jobs.FIELD_EVENTS.jobThief.feed_him_his_morale_5_the_boy'), run: c => onJob(c, (J, men, g) => {
        evMor(g, 5);
        if (chance(0.35)) { J.edge += 0.1; return $t('jobs.FIELD_EVENTS.jobThief.the_boy_eats_hungrily_in_return', { name: g.name }); }
        return $t('jobs.FIELD_EVENTS.jobThief.the_boy_eats_hungrily_and_runs', { name: g.name });
      }) },
    ],
  },
  washout: {
    title: $t('jobs.FIELD_EVENTS.washout.the_bridge_has_been_washed_away'), fits: D => !!D.travel,
    can: () => true,
    make: J => fieldCtx(J, { cost: 15 + tier() * 15 }),
    text: c => `${$t('jobs.FIELD_EVENTS.washout.heavy_rain_has_washed_away_the', { jn: jn(jobById(c.job)), v: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.ambush.them') : $t('jobs.FIELD_EVENTS.ambush.him'), cost: c.cost })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.washout.pay_the_boatman_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => onJob(c, () => { G.denarii -= c.cost; return $t('jobs.FIELD_EVENTS.washout.the_boatman_takes_your_men'); }) },
      { label: () => $t('jobs.FIELD_EVENTS.washout.wade_across_further_upstream'), run: c => onJob(c, (J, men, g) => {
        if (chance(clamp(0.35 + g.stats.agi * 0.03, 0.35, 0.85))) { men.forEach(x => { x.fatigue = clamp(x.fatigue + 10, 0, 100); }); return $t('jobs.FIELD_EVENTS.washout.your_men_wade_across_in_deep'); }
        J.edge -= 0.08; fieldWound(g, rint(1, 3)); return $t('jobs.FIELD_EVENTS.washout.the_current_knocks_name_off_his', { name: g.name });
      }) },
      { label: () => $t('jobs.FIELD_EVENTS.washout.wait_for_the_river_to_go_down'), run: c => onJob(c, J => { J.end++; return $t('jobs.FIELD_EVENTS.washout.your_men_wait_a_week_for_the'); }) },
    ],
  },
  oldfoe: {
    title: $t('jobs.FIELD_EVENTS.oldfoe.a_retired_gladiator_invites_your'), fits: () => true,
    can: () => true,
    make: J => fieldCtx(J),
    text: c => `${$t('jobs.FIELD_EVENTS.oldfoe.the_keeper_of_the_nearest_tavern', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.oldfoe.let_him_drink_with_the_old_man'), run: c => onJob(c, (J, men, g) => { g.xp++; evMor(g, 6); men.forEach(x => { x.fatigue = clamp(x.fatigue + 8, 0, 100); }); return $t('jobs.FIELD_EVENTS.oldfoe.they_drink_and_talk_until_late', { name: g.name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.oldfoe.tell_him_to_refuse_and_keep'), run: c => onJob(c, J => { J.edge += 0.05; return $t('jobs.FIELD_EVENTS.oldfoe.your_fighter_refuses_politely'); }) },
    ],
  },
  jobOmen: {
    title: $t('jobs.FIELD_EVENTS.jobOmen.your_men_have_seen_a_bad_omen'), fits: () => true,
    can: () => true,
    make: J => fieldCtx(J, { cost: 10 + tier() * 5 }),
    text: c => `${$t('jobs.FIELD_EVENTS.jobOmen.an_owl_sat_on_the_roof_in_full', { jn: jn(jobById(c.job)), v: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.ambush.them') : $t('jobs.FIELD_EVENTS.ambush.him') })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.jobOmen.pay_for_a_small_sacrifice_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => onJob(c, (J, men) => { G.denarii -= c.cost; men.forEach(x => evMor(x, 6)); return $t('jobs.FIELD_EVENTS.jobOmen.your_men_sacrifice_a_cockerel_to'); }) },
      { label: () => $t('jobs.FIELD_EVENTS.jobOmen.tell_them_to_ignore_it_may_hurt'), run: c => onJob(c, (J, men) => {
        if (men.some(x => x.traits.includes('blessed')) || chance(0.55)) return $t('jobs.FIELD_EVENTS.jobOmen.by_evening_the_owl_has_gone_and');
        J.edge -= 0.06; men.forEach(x => evMor(x, -8)); return $t('jobs.FIELD_EVENTS.jobOmen.your_men_cannot_stop_worrying');
      }) },
    ],
  },
  staylonger: {
    title: $t('jobs.FIELD_EVENTS.staylonger.the_employer_wants_to_keep_your'), fits: D => !D.travel,
    can: J => J.pay > 0,
    make: J => fieldCtx(J, { more: round5(Math.max(15, (jobById(J.id) || J).pay * 0.35)) }),
    text: c => `${$t('jobs.FIELD_EVENTS.staylonger.the_employer_is_pleased_with_jn', { jn: jn(jobById(c.job)), v: jobMen(jobById(c.job) || { ids: [] }).length > 1 ? $t('jobs.FIELD_EVENTS.ambush.them') : $t('jobs.FIELD_EVENTS.ambush.him'), more: c.more })}`,
    opts: [
      { label: c => $t('jobs.FIELD_EVENTS.staylonger.agree_more_denarii_home_two', { more: c.more }), run: c => onJob(c, J => { J.end += 2; J.pay += c.more; return $t('jobs.FIELD_EVENTS.staylonger.you_agree_your_men_will_come', { pay: J.pay }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.staylonger.refuse'), run: c => onJob(c, () => $t('jobs.FIELD_EVENTS.staylonger.you_refuse_the_employer_is_sorry')) },
    ],
  },
  jobBrawl: {
    title: $t('jobs.FIELD_EVENTS.jobBrawl.drunk_young_men_insult_your'), fits: D => D.danger > 0,
    can: () => true,
    make: J => fieldCtx(J),
    text: c => `${$t('jobs.FIELD_EVENTS.jobBrawl.five_drunk_young_men_of_the_town', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.FIELD_EVENTS.jobBrawl.tell_him_to_walk_away_his_morale'), run: c => onJob(c, (J, men, g) => { evMor(g, -4); return $t('jobs.FIELD_EVENTS.jobBrawl.name_walks_away_which_he_finds', { name: g.name }); }) },
      { label: () => $t('jobs.FIELD_EVENTS.jobBrawl.let_him_fight_them_fame_may'), run: c => onJob(c, (J, men, g) => {
        const f = 1 + tier();
        if (chance(0.7)) { G.fame += f; g.fame += f; evMor(g, 8); return $t('jobs.FIELD_EVENTS.jobBrawl.name_beats_all_five_in_moments', { name: g.name, f }); }
        favor('magistrate', -3); J.edge -= 0.1; return $t('jobs.FIELD_EVENTS.jobBrawl.one_of_the_young_men_is_a_town');
      }) },
    ],
  },
};
// raised only for an outing; asked without one, they answer for the first that is under way (can: what the outing must be for it to come up, if it matters)
for (const id in FIELD_EVENTS) {
  const E = FIELD_EVENTS[id], can = E.can, make = E.make;
  Object.assign(E, { auto: true, field: true,
    can: J => { J = J || G.jobs[0]; return !!J && jobMen(J).length > 0 && (!can || can(J)); },
    make: J => make(J || G.jobs[0]) });
}

// ---------- journeys of their own ----------
// A fighter asks for something that matters to him. Each ends at a place out in the province (see wilds.js),
// where the whole school must walk with him, and in a choice that is yours.
const QUESTS = {
  brother: { name: $t('jobs.QUESTS.brother.a_brother_in_chains'), finale: 'questBrother', where: $t('jobs.QUESTS.brother.the_stone_quarries_at_the_end_of'),
    ask: g => `${$t('jobs.QUESTS.brother.name_has_a_younger_brother_who', { name: g.name, origin: g.origin })}` },
  village: { name: $t('jobs.QUESTS.village.the_men_who_burned_his_village'), finale: 'questVillage', where: $t('jobs.QUESTS.village.the_slavers_camp_south_east_on'),
    ask: g => `${$t('jobs.QUESTS.village.slavers_burned_name_s_village_in', { name: g.name, origin: g.origin })}` },
  shrine: { name: $t('jobs.QUESTS.shrine.a_vow_to_his_gods'), finale: 'questShrine', where: $t('jobs.QUESTS.shrine.the_shrine_on_the_shore_at_the'),
    ask: g => `${$t('jobs.QUESTS.shrine.the_night_before_his_first_fight', { name: g.name })}` },
  master: { name: $t('jobs.QUESTS.master.the_old_master'), finale: 'questMaster', where: $t('jobs.QUESTS.master.the_beekeepers_hut_off_the_north'),
    ask: g => `${$t('jobs.QUESTS.master.thirty_years_ago_a_famous', { name: CLASSES[g.cls].name, name2: g.name })}` },
  // These four end at one of the landmarks of the province, chosen when he asks. A place of that kind is always to be found.
  grave: { name: $t('jobs.QUESTS.grave.a_friend_left_on_the_road'), finale: 'questGrave', where: $t('jobs.QUESTS.grave.a_place_out_in_the_province'), marks: [$t('jobs.QUESTS.grave.an_old_battlefield'), $t('jobs.QUESTS.grave.the_gallows'), $t('jobs.QUESTS.grave.a_burnt_village'), $t('jobs.QUESTS.grave.the_causeway')],
    ask: (g, m) => `${$t('jobs.QUESTS.grave.name_was_brought_to_this', { name: g.name, lower: lower(m) })}`,
    at: g => `${$t('jobs.QUESTS.grave.name_walks_straight_to_the_place', { name: g.name })}`,
    after: g => $t('jobs.QUESTS.grave.name_digs_the_grave_alone_and', { name: g.name }),
    fire: g => $t('jobs.QUESTS.grave.he_was_a_potter_all_the_way_here') },
  beast: { name: $t('jobs.QUESTS.beast.the_beast_that_marked_him'), finale: 'questBeast', where: $t('jobs.QUESTS.grave.a_place_out_in_the_province'), marks: [$t('jobs.QUESTS.beast.the_eagle_rock'), $t('jobs.QUESTS.beast.the_wolf_stone'), $t('jobs.QUESTS.beast.the_giants_table'), $t('jobs.QUESTS.beast.the_great_waterfall'), $t('jobs.QUESTS.beast.the_hot_spring')], bg: 'rock',
    foes: (g, t) => [questBeast(greatKind(Math.max(3, t)), t, $t('jobs.QUESTS.beast.the_one_that_marked_him'), 1.5)].concat(lesser('wolf', t, 1 + Math.floor(t / 2))),
    ask: (g, m) => `${$t('jobs.QUESTS.beast.name_has_four_old_claw_scars', { name: g.name, lower: lower(m) })}`,
    at: g => `${$t('jobs.QUESTS.beast.the_ground_is_covered_in_bones_a', { name: g.name })}`,
    won: g => $t('jobs.QUESTS.beast.the_beast_is_dead_name_sits_down', { name: g.name }),
    fire: g => $t('jobs.QUESTS.beast.i_was_nine_years_old_and_i_ran') },
  child: { name: $t('jobs.QUESTS.child.a_child_he_has_never_seen'), finale: 'questChild', where: $t('jobs.QUESTS.grave.a_place_out_in_the_province'), marks: [$t('jobs.QUESTS.child.the_fishers_huts'), $t('jobs.QUESTS.child.the_mill'), $t('jobs.QUESTS.child.the_huts_on_stilts'), $t('jobs.QUESTS.child.the_shepherds_fold'), $t('jobs.QUESTS.child.the_bee_garden'), $t('jobs.QUESTS.child.the_charcoal_burners')],
    ask: (g, m) => `${$t('jobs.QUESTS.child.a_cart_driver_has_brought_name_a', { name: g.name, lower: lower(m) })}`,
    at: g => `${$t('jobs.QUESTS.child.a_woman_is_hanging_out_washing', { name: g.name })}`,
    after: g => $t('jobs.QUESTS.child.the_school_camps_out_of_sight_of', { name: g.name }),
    fire: g => $t('jobs.QUESTS.child.i_do_not_even_know_whether_it_is') },
  betrayer: { name: $t('jobs.QUESTS.betrayer.the_man_who_sold_him'), finale: 'questBetrayer', where: $t('jobs.QUESTS.grave.a_place_out_in_the_province'), marks: [$t('jobs.QUESTS.betrayer.a_villa_in_its_garden'), $t('jobs.QUESTS.betrayer.the_wine_press'), $t('jobs.QUESTS.child.the_mill'), $t('jobs.QUESTS.betrayer.the_lime_kiln')], bg: 'ruin',
    foes: (g, t) => [questBoss(t, $t('jobs.QUESTS.betrayer.his_cousins_captain'), { traits: ['watchful'] })].concat(wildMen(t, Math.max(2, wildCount(t) - 2))),
    ask: (g, m) => `${$t('jobs.QUESTS.betrayer.name_was_not_captured_in_war_his', { name: g.name, lower: lower(m) })}`,
    at: g => `${$t('jobs.QUESTS.betrayer.the_house_has_a_good_wall_and_a', { name: g.name })}`,
    won: g => $t('jobs.QUESTS.betrayer.the_guards_are_beaten_or_have'),
    fire: g => $t('jobs.QUESTS.betrayer.we_grew_up_together_he_taught_me') },
};
// what the first four say at the fire
Object.assign(QUESTS.brother, { fire: g => $t('jobs.fire.my_brother_is_the_clever_one_he') });
Object.assign(QUESTS.village, { fire: g => $t('jobs.fire.he_wore_a_ring_on_every_finger') });
Object.assign(QUESTS.shrine, { fire: g => $t('jobs.fire.i_did_not_think_the_god_was') });
Object.assign(QUESTS.master, { fire: g => $t('jobs.fire.they_say_he_never_once_lost_his') });

const questDef = g => (g && g.quest && QUESTS[g.quest.id]) || null;
// Where his journey ends, in words: a fixed place, or the landmark that was named when he asked.
function questWhere(g) { const Q = questDef(g); return !Q ? '' : Q.marks && g.quest.mark ? $t('jobs.questWhere.lower_in_wildregion', { lower: lower(g.quest.mark), wildRegion: wildRegion(g.quest.x, g.quest.y) }) : Q.where; }
const questMarkId = g => (QUESTS[g.quest.id].marks ? 'j' + g.id : questPlace(g.quest.id));
// A landmark for a journey of this kind: one about as dangerous as the school can bear, where there will be a fight.
function questSpot(q) {
  const Q = QUESTS[q], spots = (Q.marks || []).map(m => ({ m, p: landmarkAt(m) })).filter(o => o.p).map(o => Object.assign(o, { t: clamp(wildTier(o.p.x, o.p.y), 1, 5) }));
  if (!spots.length) return null;
  const aim = clamp(tier() + 1, 1, 5), near = Math.min(...spots.map(o => Math.abs(o.t - aim))), o = pick(spots.filter(x => Math.abs(x.t - aim) === near));
  return { mark: o.m, x: o.p.x, y: o.p.y, tier: o.t };
}
// The places such journeys make on the map, for as long as they are promised.
const journeySites = () => G.roster.filter(g => questDef(g) && questDef(g).marks && g.quest.x != null)
  .map(g => ({ id: 'j' + g.id, kind: 'errand_journey', x: g.quest.x, y: g.quest.y, tier: questDef(g).foes ? g.quest.tier : 0, name: questDef(g).name, fixed: true, journey: g.id }));

function endQuest(g, how) {
  if (typeof wildMap === 'function' && G.dynasty) delete wildMap().marks['j' + g.id];
  if (typeof questPast === 'function' && g.quest && QUESTS[g.quest.id]) questPast('journey', `${g.name}: ${lower(QUESTS[g.quest.id].name)}`, g.name, how === 'failed' ? 'failed' : 'done');
  g.quest = null; g.questDone = how;
}

// What every finished journey leaves behind: a man who knows what you did for him.
function questReward(g, trait, story) {
  const Q = QUESTS[g.quest.id];
  if (trait && !g.traits.includes(trait)) g.traits.push(trait);
  g.grateful = true; g.morale = 100; g.xp += 3;
  home().forEach(x => { if (x !== g) x.morale = clamp(x.morale + 3, 0, 100); });      // the others have watched to see whether the house keeps its word
  addStory(g, story);
  log($t('jobs.questReward.name_has_finished_what_he_set', { name: g.name, name2: Q.name }), 'gold');
  endQuest(g, g.quest.id);
  if (checkRank(g)) addStory(g, $t('jobs.finishJob.rose_to_the_rank_of_name', { name: RANKS[g.rank].name }));
}
const questMan = (c, fn) => { const g = byId(c.g); return g && g.quest ? fn(g) : $t('jobs.questMan.he_is_no_longer_here_to_ask'); };
const finaleCan = id => () => G.roster.some(g => g.quest && g.quest.id === id);
const finaleMake = id => () => ({ g: G.roster.find(g => g.quest && g.quest.id === id).id, cost: 80 + tier() * 70 });

function makeBrother(g) {
  const b = makeGladiator(Math.max(16, Math.round(statSum(g) * 0.7)));
  const origin = ORIGINS.find(o => o.name === g.origin) || ORIGINS[0];
  b.origin = g.origin; b.look = { skin: g.look.skin, hair: g.look.hair }; b.name = freshName(origin);
  b.morale = 90; b.grateful = true;
  welcome(b); G.roster.push(b);
  addStory(b, $t('jobs.makeBrother.brother_of_name_brought_out_of', { name: g.name }));
  makeBond(g, b, 'friend');
  return b;
}

addEvents(FIELD_EVENTS);
addEvents({
  quest: {
    title: $t('jobs.quest.title.a_fighter_asks_a_favour'),
    auto: true,                      // offered on its own roll, so that it comes round often enough
    can: () => G.roster.some(questReady) && questsFree().length > 0,
    make: () => { const q = pick(questsFree()), sp = QUESTS[q].marks ? questSpot(q) : null; return Object.assign({ g: pick(G.roster.filter(questReady)).id, q }, sp || {}); },
    text: c => { const g = byId(c.g), Q = QUESTS[c.q]; return g ? $t('jobs.quest.text.ask_the_place_is_v_the_whole', { ask: Q.ask(g, c.mark || $t('jobs.quest.text.a_place_you_know')), v: Q.marks && c.mark ? $t('jobs.questWhere.lower_in_wildregion', { lower: lower(c.mark), wildRegion: wildRegion(c.x, c.y) }) : Q.where }) : $t('jobs.quest.text.a_fighter_wants_a_word'); },
    opts: [
      { label: () => $t('jobs.quest.opts.promise_to_take_him_morale_10'), run: c => {
        const g = byId(c.g); if (!g) return $t('jobs.quest.opts.the_moment_has_passed');
        g.quest = { id: c.q, since: G.day }; g.morale = clamp(g.morale + 10, 0, 100);
        if (QUESTS[c.q].marks) { const sp = c.mark ? c : questSpot(c.q); if (!sp) { g.quest = null; return $t('jobs.quest.opts.nobody_can_say_where_the_place'); } Object.assign(g.quest, { mark: sp.mark, x: sp.x, y: sp.y, tier: sp.tier }); }
        wildMark(questMarkId(g), 'journey');
        addStory(g, $t('jobs.quest.opts.was_promised_his_journey_name', { name: QUESTS[c.q].name.toLowerCase() }));
        return $t('jobs.quest.opts.name_trusts_your_promise_the', { name: g.name, questWhere: questWhere(g) });
      } },
      { label: () => $t('jobs.quest.opts.not_now_ask_me_again_later'), run: c => {
        const g = byId(c.g); if (!g) return $t('jobs.quest.opts.the_moment_has_passed');
        g.questAsk = G.day + 20; g.morale = clamp(g.morale - 3, 0, 100);
        return $t('jobs.quest.opts.name_is_disappointed_but_he', { name: g.name });
      } },
      { label: () => $t('jobs.FIELD_EVENTS.staylonger.refuse'), run: c => {
        const g = byId(c.g); if (g) { g.questDone = 'refused'; g.morale = clamp(g.morale - 12, 0, 100); addStory(g, $t('jobs.quest.opts.asked_leave_of_the_house_and_was')); }
        return $t('jobs.quest.opts.he_nods_as_if_he_had_expected');
      } },
    ],
  },
  questBrother: {
    title: $t('jobs.questBrother.title.at_the_quarry'), auto: true, can: finaleCan('brother'), make: finaleMake('brother'),
    text: c => `${$t('jobs.questBrother.text.you_have_found_name_s_brother', { name: gn(c.g), cost: c.cost, name2: gn(c.g) })}`,
    opts: [
      { label: c => $t('jobs.questBrother.opts.buy_him_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost && G.roster.length < capacity(), run: c => questMan(c, g => {
        G.denarii -= c.cost; const b = makeBrother(g);
        questReward(g, 'atpeace', $t('jobs.questBrother.opts.bought_his_brother_out_of_the'));
        return $t('jobs.questBrother.opts.you_pay_and_name_walks_out_of', { name: b.name, name2: g.name });
      }) },
      { label: () => $t('jobs.questBrother.opts.steal_him_over_the_wall_by_night'), ok: () => G.roster.length < capacity(), run: c => questMan(c, g => {
        favor('magistrate', -8);
        if (chance(clamp(0.35 + g.stats.agi * 0.03, 0.35, 0.85))) {
          const b = makeBrother(g);
          questReward(g, 'atpeace', $t('jobs.questBrother.opts.took_his_brother_over_the_quarry'));
          return $t('jobs.questBrother.opts.it_works_name_gets_his_brother', { name: g.name, name2: b.name });
        }
        fieldWound(g, rint(3, 5)); g.morale = clamp(g.morale - 20, 0, 100);
        addStory(g, $t('jobs.questBrother.opts.was_caught_at_the_quarry_wall')); endQuest(g, 'failed');
        return $t('jobs.questBrother.opts.it_fails_the_guard_dogs_caught', { name: g.name });
      }) },
      { label: () => $t('jobs.questBrother.opts.leave_his_brother_there_morale'), run: c => questMan(c, g => {
        g.morale = clamp(g.morale - 25, 0, 100); addStory(g, $t('jobs.questBrother.opts.found_his_brother_in_the')); endQuest(g, 'failed');
        return $t('jobs.questBrother.opts.you_order_name_to_come_home', { name: g.name });
      }) },
    ],
  },
  questVillage: {
    title: $t('jobs.questVillage.title.the_slavers_captain'), auto: true, can: finaleCan('village'), make: finaleMake('village'),
    text: c => `${$t('jobs.questVillage.text.the_slavers_are_beaten_and_name', { name: gn(c.g), name2: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.questVillage.opts.let_him_kill_the_captain'), run: c => questMan(c, g => {
        g.kills++; addScar(g, 'deep');
        questReward(g, 'bloodoath', $t('jobs.questVillage.opts.killed_the_man_who_burned_his'));
        return $t('jobs.questVillage.opts.name_kills_the_captain_with_the', { name: g.name });
      }) },
      { label: () => $t('jobs.questVillage.opts.hand_the_captain_to_the'), run: c => questMan(c, g => {
        const f = 10 + 6 * tier(); G.fame += f; g.fame += f; favor('magistrate', 10);
        questReward(g, 'atpeace', $t('jobs.questVillage.opts.brought_the_man_who_burned_his'));
        return $t('jobs.questVillage.opts.the_magistrate_has_the_captain', { name: g.name, f });
      }) },
      { label: c => $t('jobs.questVillage.opts.take_his_money_and_let_him_go_v', { v: c.cost * 2 }), run: c => questMan(c, g => {
        G.denarii += c.cost * 2; g.morale = clamp(g.morale - 30, 0, 100);
        addStory(g, $t('jobs.questVillage.opts.had_the_man_who_burned_his')); endQuest(g, 'failed');
        return $t('jobs.questVillage.opts.you_take_the_strongbox_and_let', { name: g.name });
      }) },
    ],
  },
  questShrine: {
    title: $t('jobs.questShrine.title.at_the_shrine'), auto: true, can: finaleCan('shrine'), make: finaleMake('shrine'),
    text: c => `${$t('jobs.questShrine.text.the_priests_at_the_shrine_have', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('jobs.questShrine.opts.pay_for_a_full_sacrifice_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => questMan(c, g => {
        G.denarii -= c.cost; favor('temple', 12); home().forEach(x => { x.morale = clamp(x.morale + 5, 0, 100); });
        questReward(g, 'blessed', $t('jobs.questShrine.opts.paid_his_vow_at_the_shrine_with'));
        return $t('jobs.questShrine.opts.a_white_bull_is_sacrificed_in', { name: g.name });
      }) },
      { label: () => $t('jobs.questShrine.opts.let_him_offer_his_hair_and_his'), run: c => questMan(c, g => {
        questReward(g, 'atpeace', $t('jobs.questShrine.opts.paid_his_vow_at_the_shrine_with_2'));
        return $t('jobs.questShrine.opts.name_leaves_his_hair_and_his', { name: g.name });
      }) },
    ],
  },
  questMaster: {
    title: $t('jobs.questMaster.title.the_old_champion'), auto: true, can: finaleCan('master'), make: finaleMake('master'),
    text: c => `${$t('jobs.questMaster.text.you_have_found_the_old_champion', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('jobs.questMaster.opts.pay_his_fee_cost_denarii_skill_2', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => questMan(c, g => {
        G.denarii -= c.cost; g.stats.skl = Math.min(STAT_CAP, g.stats.skl + 2);
        questReward(g, 'oldschool', $t('jobs.questMaster.opts.learned_the_old_style_from_the'));
        return $t('jobs.questMaster.opts.the_old_champion_teaches_name', { name: g.name });
      }) },
      { label: () => $t('jobs.questMaster.opts.have_him_pay_by_cutting_firewood'), run: c => questMan(c, g => {
        g.stats.skl = Math.min(STAT_CAP, g.stats.skl + 1); g.fatigue = 90;
        questReward(g, 'oldschool', $t('jobs.questMaster.opts.learned_the_old_style_and_paid'));
        return $t('jobs.questMaster.opts.name_cuts_firewood_for_a_week', { name: g.name });
      }) },
      { label: c => $t('jobs.questMaster.opts.hire_the_old_champion_as_your', { v: c.cost * 2 }), ok: c => G.denarii >= c.cost * 2 && staffLvl('doctore') < 3, run: c => questMan(c, g => {
        G.denarii -= c.cost * 2; G.staff.doctore = { name: $t('jobs.QUESTS.master.the_old_master'), skill: 3, wage: 5 };
        questReward(g, 'oldschool', $t('jobs.questMaster.opts.brought_the_old_master_down_from'));
        return $t('jobs.questMaster.opts.the_old_champion_rides_down_from', { name: g.name });
      }) },
    ],
  },
  questGrave: {
    title: $t('jobs.questGrave.title.at_the_grave'), auto: true, can: finaleCan('grave'), make: finaleMake('grave'),
    text: c => `${$t('jobs.questGrave.text.the_grave_is_dug_and_filled_name', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('jobs.questGrave.opts.pay_for_funeral_games_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => questMan(c, g => {
        const f = 8 + 5 * tier(); G.denarii -= c.cost; G.fame += f; g.fame += f; home().forEach(x => { x.morale = clamp(x.morale + 6, 0, 100); });
        questReward(g, 'atpeace', $t('jobs.questGrave.opts.buried_the_man_he_was_chained_to'));
        return $t('jobs.questGrave.opts.your_school_holds_funeral_games', { name: g.name, f });
      }) },
      { label: () => $t('jobs.questGrave.opts.a_simple_burial_with_his_name'), run: c => questMan(c, g => {
        questReward(g, 'atpeace', $t('jobs.questGrave.opts.buried_the_man_he_was_chained_to_2'));
        return $t('jobs.questGrave.opts.name_says_his_friends_name_three', { name: g.name });
      }) },
      { label: () => $t('jobs.questGrave.opts.he_keeps_the_chain_and_fights_in'), run: c => questMan(c, g => {
        questReward(g, 'twoshares', $t('jobs.questGrave.opts.buried_the_man_he_was_chained_to_3'));
        return $t('jobs.questGrave.opts.name_winds_the_chain_round_his', { name: g.name });
      }) },
    ],
  },
  questBeast: {
    title: $t('jobs.questBeast.title.the_beasts_hide'), auto: true, can: finaleCan('beast'), make: finaleMake('beast'),
    text: c => `${$t('jobs.questBeast.text.the_beast_that_scarred_name_and', { name: gn(c.g), cost: c.cost, name2: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.questBeast.opts.let_him_keep_it_and_wear_it_in'), run: c => questMan(c, g => {
        const f = 6 + 4 * tier(); G.fame += f; g.fame += f;
        questReward(g, 'beastslayer', $t('jobs.questBeast.opts.killed_the_beast_that_marked_him'));
        return $t('jobs.questBeast.opts.name_wears_the_hide_into_the', { name: g.name, f });
      }) },
      { label: () => $t('jobs.questBeast.opts.give_it_to_the_temple_of_nemesis'), run: c => questMan(c, g => {
        favor('temple', 8);
        questReward(g, 'blessed', $t('jobs.questBeast.opts.killed_the_beast_that_marked_him_2'));
        return $t('jobs.questBeast.opts.the_hide_is_hung_over_the_altar', { name: g.name });
      }) },
      { label: c => $t('jobs.questBeast.opts.sell_it_cost_denarii_morale_20', { cost: c.cost }), run: c => questMan(c, g => {
        G.denarii += c.cost; g.morale = clamp(g.morale - 20, 0, 100);
        addStory(g, $t('jobs.questBeast.opts.killed_the_beast_that_marked_him_3')); endQuest(g, 'failed');
        return $t('jobs.questBeast.opts.you_sell_the_hide_to_the_dealer', { name: g.name });
      }) },
    ],
  },
  questChild: {
    title: $t('jobs.questChild.title.his_daughter'), auto: true, can: finaleCan('child'), make: finaleMake('child'),
    text: c => `${$t('jobs.questChild.text.the_child_is_a_girl_and_name_has', { name: gn(c.g), cost: c.cost, name2: gn(c.g) })}`,
    opts: [
      { label: c => $t('jobs.questChild.opts.buy_them_a_farm_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => questMan(c, g => {
        G.denarii -= c.cost;
        questReward(g, 'atpeace', $t('jobs.questChild.opts.found_his_daughter_and_saw_her'));
        return $t('jobs.questChild.opts.you_buy_them_a_small_farm_with_a', { name: g.name });
      }) },
      { label: () => $t('jobs.questChild.opts.let_him_send_them_his_winnings'), run: c => questMan(c, g => {
        questReward(g, 'provider', $t('jobs.questChild.opts.found_his_daughter_somebody_eats'));
        return $t('jobs.questChild.opts.it_is_arranged_a_cart_driver', { name: g.name });
      }) },
      { label: () => $t('jobs.questChild.opts.he_has_seen_them_march_on_morale'), run: c => questMan(c, g => {
        g.morale = clamp(g.morale - 25, 0, 100); addStory(g, $t('jobs.questChild.opts.stood_at_his_daughters_door_once')); endQuest(g, 'failed');
        return $t('jobs.questChild.opts.you_order_the_school_to_march_on', { name: g.name });
      }) },
    ],
  },
  questBetrayer: {
    title: $t('jobs.questBetrayer.title.his_cousin'), auto: true, can: finaleCan('betrayer'), make: finaleMake('betrayer'),
    text: c => `${$t('jobs.questBetrayer.text.name_has_his_cousin_on_his_knees', { name: gn(c.g), name2: gn(c.g) })}`,
    opts: [
      { label: () => $t('jobs.questBetrayer.opts.let_him_kill_his_cousin'), run: c => questMan(c, g => {
        g.kills++; favor('magistrate', -5);
        questReward(g, 'bloodoath', $t('jobs.questBetrayer.opts.killed_the_cousin_who_sold_him'));
        return $t('jobs.questBetrayer.opts.name_kills_his_cousin_in_the', { name: g.name });
      }) },
      { label: c => $t('jobs.questBetrayer.opts.make_the_cousin_sign_over_all_he', { v: c.cost * 2 }), run: c => questMan(c, g => {
        G.denarii += c.cost * 2;
        questReward(g, null, $t('jobs.questBetrayer.opts.took_back_from_his_cousin_by'));
        return $t('jobs.questBetrayer.opts.the_cousin_signs_over_everything', { name: g.name });
      }) },
      { label: () => $t('jobs.questBetrayer.opts.let_the_cousin_go_publicly'), run: c => questMan(c, g => {
        const f = 5 + 3 * tier(); favor('temple', 6); G.fame += f; g.fame += f;
        questReward(g, 'atpeace', $t('jobs.questBetrayer.opts.had_the_cousin_who_sold_him'));
        return $t('jobs.questBetrayer.opts.name_lets_go_of_him_he_tells_the', { name: g.name, f });
      }) },
    ],
  },
});

function questReady(g) { return !g.away && g.injury <= 0 && !g.quest && !g.questDone && !(g.questAsk > G.day) && (g.rank >= 1 || g.wins >= 3); }
// A journey nobody here has made or been promised, and whose place is still there to go to: the quarry, the camp, the shrine
// and the old man are each visited once, but a landmark can be the end of one journey after another.
function questsFree() {
  return Object.keys(QUESTS).filter(q => !G.roster.some(g => (g.quest && g.quest.id === q) || g.questDone === q)
    && (QUESTS[q].marks ? !!questSpot(q) : !wildMap().done[questPlace(q)]));
}
