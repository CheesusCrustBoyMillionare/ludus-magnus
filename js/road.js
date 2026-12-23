// What stops the column on the road, out in the province: whom it meets, what the land and the season do to it, what
// its own men get up to, and what comes back to it of something it did before. Rules only (no page). An event says for
// itself where and when it may happen, beside its words and its choices:
//
//   on      the land it needs about it, by its name in roadLand; of a list, any one of them will do
//   by      the same, but of a list it needs every one ('road': whatever is told of a road happens beside one)
//   off     land it does not happen in, or a list of such
//   se      the seasons it happens in, as numbers (0 spring, 1 summer, 2 autumn, 3 winter)
//   deep    how far out it begins to happen (one of the five bands of wildTier)
//   near    how far out it still happens: where there are farms and villages, say
//   when    anything else it needs
//   after   it comes of an earlier one: [what was kept of that one (roadKeep), how many weeks must have gone by]
//   odds    how likely it is beside the others that may happen there (ROAD_OFTEN, ROAD_SELDOM; most say nothing)
//   ahead   it does not wait its turn (roadEventId)
//
// `c.tier` is how dangerous the country is, and is in every event without being asked for.

// ---------- where the column is ----------
const ROAD_NEAR = 4;      // how many tiles about the column count as the land it is walking through
const ROAD_SHARE = { wood: [[T_FOREST], 0.2], hill: [[T_HILL], 0.2], marsh: [[T_MARSH], 0.12], shore: [[T_SAND], 0.1], meadow: [[T_MEADOW], 0.2], field: [[T_GRASS, T_MEADOW], 0.5], water: [[T_WATER], 0.04] };      // how much of it must be so
const ROAD_BESIDE = 3;    // and within how many tiles of it a road or a bridge is one it is walking on, or beside
let roadLandKept = null;
// The kinds of land about the column, as { wood: true, ... }: those of ROAD_SHARE (sand lies along the sea and nowhere
// else, so 'shore' is the coast; 'field' is open ground; 'water' is any water, salt or fresh), the 'river', and a 'road'
// or a 'bridge' beside it. (Kept for the spot, since every event asks.)
function roadLand() {
  const F = G.field, tx = Math.floor(F.x / 10), ty = Math.floor(F.y / 10), seed = wildLand();
  if (roadLandKept && roadLandKept.tx === tx && roadLandKept.ty === ty && roadLandKept.seed === seed) return roadLandKept.land;
  const n = {}, land = {}, all = (ROAD_NEAR * 2 + 1) ** 2, flow = wildFlow();
  let river = 0;
  for (let dy = -ROAD_NEAR; dy <= ROAD_NEAR; dy++) for (let dx = -ROAD_NEAR; dx <= ROAD_NEAR; dx++) {
    const k = wildTile((tx + dx) * 10 + 5, (ty + dy) * 10 + 5), beside = Math.max(Math.abs(dx), Math.abs(dy)) <= ROAD_BESIDE;
    n[k] = (n[k] || 0) + 1;
    if (flow.has((ty + dy) * WILD.TW + tx + dx)) river++;
    if (beside && (k === T_ROAD || k === T_BRIDGE)) land.road = true;
    if (beside && k === T_BRIDGE) land.bridge = true;
  }
  for (const k in ROAD_SHARE) if (ROAD_SHARE[k][0].reduce((s, t) => s + (n[t] || 0), 0) / all >= ROAD_SHARE[k][1]) land[k] = true;
  if (river >= 4) land.river = true;
  roadLandKept = { tx, ty, seed, land };
  return land;
}
// Whether the land about the column is what an event asks for.
function roadPlace(E) {
  const land = roadLand(), list = k => k ? [].concat(k) : [], t = roadTier();
  return !(E.deep && t < E.deep) && !(E.near && t > E.near) && (!E.on || list(E.on).some(k => land[k])) && list(E.by).every(k => land[k]) && !list(E.off).some(k => land[k]);
}
const roadTier = () => wildTier(G.field.x, G.field.y);
// Whether an event may happen to the column where it is, on this day.
function roadFits(E) {
  if (!G.field || !fieldParty().length) return false;
  const P = roadPast();
  if (E.se && !E.se.includes(seasonNo(G.day))) return false;
  if (E.after && !(P.kept[E.after[0]] && G.day - P.kept[E.after[0]] >= E.after[1])) return false;
  return roadPlace(E) && (!E.when || !!E.when());
}

// ---------- what is remembered of the road ----------
// met: each thing that has stopped the column, by its name, with the week it last did (d) and the round it was in (n:
// see roadEventId); kept: what may yet come of something, by name, and the week it was done (and what a farmer was
// lent: seedLoan).
const newRoad = () => ({ met: {}, kept: {} });
const roadPast = () => G.road || (G.road = newRoad());
const roadKeep = k => { roadPast().kept[k] = G.day; };

// ---------- what the events below do over and over ----------
const roadMen = d => home().forEach(g => evMor(g, d));                                                      // the spirits of all who march
const roadTire = d => home().forEach(g => evTire(g, d));
const roadHeal = k => home().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * k); });               // (k: how much of his whole health)
const roadHurt = (g, k) => { if (g) g.hp = Math.max(1, g.hp - maxHp(g) * k); };
const roadLame = (g, weeks, scar) => { if (g) { g.injury = Math.max(g.injury, weeks); if (scar) addScar(g, scar); } };
const roadLose = k => { G.field.march = (G.field.march || 0) + marchDay() * k; };                             // part of a week's march is lost (k: how much of it)
const roadSave = k => { G.field.march = Math.max(0, (G.field.march || 0) - marchDay() * k); };
const roadPay = n => { G.denarii -= n; };
const roadCost = (base, step) => base + step * roadTier();
const roadBest = stat => evBest(fieldParty(), g => g.stats[stat]);
// How likely a man is to do a thing that asks for one of his skills, in country as hard as this; and that in a word.
const roadOdds = (g, stat, tier) => clamp(0.5 + (g.stats[stat] - WILD_BUDGET[tier - 1] / 3) * 0.05, 0.25, 0.9);
const roadChance = p => p >= 0.7 ? $t('road.roadChance.he_should_manage_it') : p >= 0.45 ? $t('road.roadChance.it_could_go_either_way') : $t('road.roadChance.he_will_probably_fail');
// Somebody met on the road takes the oath.
function roadJoin(g, morale, how) { welcome(g); g.morale = morale; G.roster.push(g); addStory(g, how); }
// A place of the country not yet found, the nearest there is, is put on the map. Says where; or nothing, if all is found.
const roadUnseen = () => wildSites().filter(s => !siteDone(s) && !s.fixed && !wildMap().seen[s.id] && !wildMap().marks[s.id]).sort((a, b) => Math.hypot(a.x - G.field.x, a.y - G.field.y) - Math.hypot(b.x - G.field.x, b.y - G.field.y))[0] || null;
function roadTold() { const s = roadUnseen(); if (!s) return ''; wildMark(s.id, 'told'); return ` <span class="gold">${$t('road.roadTold.a_new_place_is_marked_on_your', { lower: lower(s.name), wildRegion: wildRegion(s.x, s.y) })}</span>`; }
// Two of the men on the march who are bound to each other so ('rival'); or (null) who are not bound and might be.
function roadPair(type) {
  const F = fieldParty();
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) { const b = bondBetween(F[i], F[j]); if (type ? b && b.type === type : canBond(F[i], F[j])) return [F[i], F[j]]; }
  return null;
}
// The nearest band of outlaws or wolves that roams within reach, or nothing.
const roadBand = kind => ((G.field && G.field.packs) || []).filter(p => p.kind === kind && Math.hypot(p.x - G.field.x, p.y - G.field.y) < 700).sort((a, b) => Math.hypot(a.x - G.field.x, a.y - G.field.y) - Math.hypot(b.x - G.field.x, b.y - G.field.y))[0] || null;
const roadFoes = c => wildMen(c.tier, Math.max(2, wildCount(c.tier) - 2));
// It comes to blows. (won: what winning it brings besides what is taken off them, by its name in ROAD_WON.)
const roadFight = (title, c, ground, won, foes) => wildFight(title, foes || roadFoes(c), ground, 'road', { tier: c.tier, won, g: c.g && c.g.id ? c.g.id : c.g });
const roadDanger = c => `<span class="bad">${skulls(c.tier)}</span>`;
const ROAD_WON = {
  coffle: F => { G.fame += 3; roadMen(8); return [$t('road.ROAD_WON.coffle.you_break_the_chains_and_the')]; },
  farm: F => { G.fame += 4; roadMen(5); return [$t('road.ROAD_WON.farm.you_bring_back_what_was_stolen')]; },
  tied: F => { const n = coinFor(14, F.tier || 1); G.denarii += n; return [`${$t('road.ROAD_WON.tied.the_merchant_they_used_as_bait', { n })}`]; },
  graves: F => { const n = coinFor(20, F.tier || 1); G.denarii += n; favor('temple', 4); return [`${$t('road.ROAD_WON.graves.you_put_the_dead_back_in_their', { n })}`]; },
  cave: F => { roadHeal(0.1); return [$t('road.ROAD_WON.cave.you_sleep_in_the_dry_cave_after')]; },
  pirates: F => { G.fame += 4; favor('guild', 5); return [$t('road.ROAD_WON.pirates.the_ship_puts_out_to_sea_with')]; },
  wolves: F => { roadMen(4); return [$t('road.ROAD_WON.wolves.the_rest_of_the_pack_slinks_away')]; },
  guard: F => { favor('guild', 5); return [$t('road.ROAD_WON.guard.they_had_come_back_for_the_money')]; },
  dog: F => { roadMen(3); return [$t('road.ROAD_WON.dog.the_dog_has_caught_one_of_them')]; },
  brothers: F => { G.fame += 2; return [$t('road.ROAD_WON.brothers.her_brothers_limp_home_she_walks')]; },
};
WILD_WINS.road = F => WILD_WINS.pack(F).concat(ROAD_WON[F.won] ? ROAD_WON[F.won](F) : []);

// How likely an event is to be the one, beside the others that may happen where the column is.
const ROAD_OFTEN = 6, ROAD_ODDS = 3, ROAD_SELDOM = 1;
const ROAD_EVENTS = {
  // ---- whom you may meet on any road ----
  wPedlar: {
    title: $t('road.ROAD_EVENTS.wPedlar.a_pedlar_on_the_road'), by: 'road', odds: ROAD_OFTEN, make: () => ({ cost: 25 + 15 * wildTier(G.field.x, G.field.y) }),
    text: c => $t('road.ROAD_EVENTS.wPedlar.a_pedlar_with_a_loaded_mule_has'),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wPedlar.buy_ointment_for_every_man_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { G.denarii -= c.cost; fieldParty().forEach(g => { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.25); }); return $t('road.ROAD_EVENTS.wPedlar.the_ointment_smells_terrible_but'); } },
      { label: c => $t('road.ROAD_EVENTS.wPedlar.buy_a_lucky_charm_v_denarii', { v: Math.round(c.cost / 2) }), ok: c => G.denarii >= Math.round(c.cost / 2), run: c => { G.denarii -= Math.round(c.cost / 2); fieldParty().forEach(g => evMor(g, 6)); return $t('road.ROAD_EVENTS.wPedlar.you_buy_a_bronze_charm_for_luck'); } },
      { label: () => $t('wilds.WILD_EVENTS.wMerchant.buy_nothing'), run: () => $t('road.ROAD_EVENTS.wPedlar.you_buy_nothing_and_march_on') },
    ],
  },
  wTraveller: {
    title: $t('road.ROAD_EVENTS.wTraveller.a_travelling_pedlar'), by: 'road', odds: ROAD_OFTEN, make: () => ({ sid: (wildSites().filter(s => !siteDone(s) && !s.fixed && !wildMap().seen[s.id]).sort((a, b) => Math.hypot(a.x - G.field.x, a.y - G.field.y) - Math.hypot(b.x - G.field.x, b.y - G.field.y))[0] || { id: null }).id, cost: 15 }),
    text: c => $t('road.ROAD_EVENTS.wTraveller.you_meet_a_pedlar_travelling_the', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wTraveller.pay_him_cost_denarii_a_new_place', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const s = siteById(c.sid); G.denarii -= c.cost; if (!s) return $t('road.ROAD_EVENTS.wTraveller.you_pay_him_but_he_has_nothing'); wildMark(s.id, 'told'); return `${$t('road.ROAD_EVENTS.wTraveller.he_tells_you_where_to_find_name', { name: s.name.toLowerCase(), wildRegion: wildRegion(s.x, s.y) })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wTraveller.share_a_meal_with_him_and_ask'), run: () => { G.roster.forEach(g => { if (!g.away) g.morale = clamp(g.morale + 2, 0, 100); }); return $t('road.ROAD_EVENTS.wTraveller.you_share_your_food_with_him_and'); } },
    ],
  },
  wFind: {
    title: $t('road.ROAD_EVENTS.wFind.an_abandoned_cart'), by: 'road', odds: ROAD_OFTEN, make: () => ({ coin: round5(12 * wildTier(G.field.x, G.field.y) * rand(0.8, 1.6)) }),
    text: () => $t('road.ROAD_EVENTS.wFind.an_abandoned_cart_lies_on_its'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wFind.have_your_men_search_it'), run: c => { G.denarii += c.coin; return `${$t('road.ROAD_EVENTS.wFind.your_men_find_a_hidden', { coin: c.coin })}`; } },
    ],
  },
  wStorm: {
    title: $t('road.ROAD_EVENTS.wStorm.a_storm_is_coming'), odds: ROAD_OFTEN, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wStorm.a_heavy_storm_is_coming_in_from'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wStorm.take_shelter_loses_the_rest_of'), run: () => { aDay(); fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue - 10, 0, 100); }); return $t('road.ROAD_EVENTS.wStorm.you_wait_out_the_storm_under'); } },
      { label: () => $t('road.ROAD_EVENTS.wStorm.march_through_it_no_time_lost'), run: () => { fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue + 14, 0, 100); evMor(g, -3); }); return $t('road.ROAD_EVENTS.wStorm.you_march_on_through_the_storm'); } },
    ],
  },
  wShepherdBoy: {
    title: $t('road.ROAD_EVENTS.wShepherdBoy.a_boy_offers_to_show_you_a_short'), on: ['hill', 'meadow', 'field'], by: 'road', make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wShepherdBoy.a_shepherd_boy_has_been_watching'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wShepherdBoy.pay_him_five_denarii_usually'), ok: () => G.denarii >= 5, run: () => { G.denarii -= 5; if (chance(0.8)) { G.field.march = Math.max(0, (G.field.march || 0) - marchDay() * 0.4); return $t('road.ROAD_EVENTS.wShepherdBoy.the_short_cut_is_real_and_better'); } fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue + 8, 0, 100); }); return $t('road.ROAD_EVENTS.wShepherdBoy.the_path_ends_at_a_marsh_and_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wShepherdBoy.stay_on_the_road'), run: () => $t('road.ROAD_EVENTS.wShepherdBoy.you_stay_on_the_road_and_the_boy') },
    ],
  },
  wDeadMule: {
    title: $t('road.ROAD_EVENTS.wDeadMule.an_abandoned_cart_with_its_load'), by: 'road', odds: ROAD_OFTEN, make: () => ({ tier: wildTier(G.field.x, G.field.y) }),
    text: () => $t('road.ROAD_EVENTS.wDeadMule.a_cart_stands_in_the_road_with'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wDeadMule.take_the_load_coin_it_may_be_a'), run: c => { if (chance(0.3) && canFightNow()) return wildFight($t('road.ROAD_EVENTS.wDeadMule.the_men_who_left_the_cart'), wildMen(c.tier, Math.max(2, wildCount(c.tier) - 2)), 'camp', 'ambush', { tier: c.tier }); const n = coinFor(18, c.tier); G.denarii += n; return `${$t('road.ROAD_EVENTS.wDeadMule.the_load_is_jars_of_oil_you_sell', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wDeadMule.find_the_driver_and_bury_him'), run: () => { fieldParty().forEach(g => evMor(g, 4)); G.fame += 1; return $t('road.ROAD_EVENTS.wDeadMule.you_find_the_driver_dead_in_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wDeadMule.leave_it_alone'), run: () => $t('road.ROAD_EVENTS.wDeadMule.you_leave_the_cart_alone_and') },
    ],
  },
  wOldSoldier: {
    title: $t('road.ROAD_EVENTS.wOldSoldier.an_old_soldier_offers_advice'), by: 'road', make: () => ({ g: pick(fieldParty()).id }),
    text: c => `${$t('road.ROAD_EVENTS.wOldSoldier.an_old_soldier_is_sitting_by_the', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wOldSoldier.stop_and_let_him_teach_loses_the'), run: c => { const g = byId(c.g); aDay(); if (g) addProg(g, 'skl', 2); return $t('road.ROAD_EVENTS.wOldSoldier.the_lesson_takes_the_rest_of_the', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wOldSoldier.give_him_some_bread_and_march_on'), run: () => { fieldParty().forEach(g => evMor(g, 2)); return $t('road.ROAD_EVENTS.wOldSoldier.you_give_the_old_man_some_bread'); } },
    ],
  },
  wWedding: {
    title: $t('road.ROAD_EVENTS.wWedding.a_village_wedding'), on: 'field', by: 'road', near: 4, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wWedding.a_village_on_your_road_is'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wWedding.stay_for_the_feast_loses_the'), run: () => { aDay(); fieldParty().forEach(g => { evMor(g, 10); g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.1); }); return $t('road.ROAD_EVENTS.wWedding.your_men_eat_drink_and_dance_for'); } },
      { label: () => $t('road.ROAD_EVENTS.wWedding.have_one_drink_and_march_on'), run: () => { fieldParty().forEach(g => evMor(g, 3)); return $t('road.ROAD_EVENTS.wWedding.your_men_have_one_cup_of_wine'); } },
    ],
  },
  wSpring: {
    title: $t('road.ROAD_EVENTS.wSpring.a_spring_of_clean_water'), on: ['hill', 'wood'], odds: ROAD_OFTEN, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wSpring.a_spring_of_cold_clean_water'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wSpring.stop_to_drink_and_wash_less'), run: () => { fieldParty().forEach(g => { g.fatigue = clamp(g.fatigue - 12, 0, 100); g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.08); }); return $t('road.ROAD_EVENTS.wSpring.your_men_stop_to_drink_wash_and'); } },
      { label: () => $t('road.ROAD_EVENTS.wSpring.march_on_without_stopping'), run: () => $t('road.ROAD_EVENTS.wSpring.you_take_a_quick_drink_and_march') },
    ],
  },
  wToll: {
    title: $t('road.ROAD_EVENTS.wToll.men_demand_a_toll_at_a_bridge'), by: ['road', 'bridge'], odds: ROAD_OFTEN, make: () => ({ toll: 15 + 10 * wildTier(G.field.x, G.field.y), tier: wildTier(G.field.x, G.field.y) }),
    text: c => `${$t('road.ROAD_EVENTS.wToll.a_chain_has_been_stretched', { toll: c.toll })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wToll.pay_the_toll_toll_denarii', { toll: c.toll }), ok: c => G.denarii >= c.toll, run: c => { G.denarii -= c.toll; return $t('road.ROAD_EVENTS.wToll.you_pay_the_toll_denarii_and', { toll: c.toll }); } },
      { label: () => $t('road.ROAD_EVENTS.wToll.refuse_and_threaten_them_they'), run: c => { if (chance(0.6)) { fieldParty().forEach(g => evMor(g, 4)); return $t('road.ROAD_EVENTS.wToll.the_four_men_look_at_your'); } return wildFight($t('road.ROAD_EVENTS.wToll.the_toll_men'), wildMen(c.tier, Math.max(2, wildCount(c.tier) - 2)), 'camp', 'ambush', { tier: c.tier }); } },
    ],
  },
  wLetter: {
    title: $t('road.ROAD_EVENTS.wLetter.a_soldier_with_a_letter'), by: 'road', odds: ROAD_SELDOM, make: () => ({ bad: chance(0.5) }),
    text: () => $t('road.ROAD_EVENTS.wLetter.a_young_soldier_is_walking_home'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wLetter.read_it_to_him_exactly_as_it_is'), run: c => { if (c.bad) { roadMen(-2); favor('magistrate', 3); return $t('road.ROAD_EVENTS.wLetter.the_letter_says_that_his_mother'); } roadMen(5); return $t('road.ROAD_EVENTS.wLetter.the_letter_says_that_he_has_a'); } },
      { label: () => $t('road.ROAD_EVENTS.wLetter.read_it_first_and_soften_it_if'), run: c => { roadMen(2); return c.bad ? $t('road.ROAD_EVENTS.wLetter.the_letter_says_that_his_mother_2') : $t('road.ROAD_EVENTS.wLetter.the_letter_says_that_he_has_a_2'); } },
      { label: () => $t('road.ROAD_EVENTS.wLetter.tell_him_you_are_in_a_hurry'), run: () => $t('road.ROAD_EVENTS.wLetter.he_folds_the_letter_up_again_and') },
    ],
  },
  wFuneral: {
    title: $t('road.ROAD_EVENTS.wFuneral.a_funeral_on_the_road'), on: 'field', by: 'road', near: 3, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wFuneral.a_funeral_is_coming_slowly'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wFuneral.have_your_men_carry_the_bier'), run: () => { roadTire(6); favor('temple', 5); G.fame += 1; return $t('road.ROAD_EVENTS.wFuneral.six_gladiators_carry_a_miller_to'); } },
      { label: () => $t('road.ROAD_EVENTS.wFuneral.stand_aside_with_your_heads_bare'), run: () => { roadLose(0.15); roadMen(2); return $t('road.ROAD_EVENTS.wFuneral.you_stand_aside_until_the_last'); } },
      { label: () => $t('road.ROAD_EVENTS.wFuneral.push_past_them_temple_favour_4'), run: () => { favor('temple', -4); roadMen(-3); return $t('road.ROAD_EVENTS.wFuneral.you_push_past_one_of_the_old_men'); } },
    ],
  },
  wPlayers: {
    title: $t('road.ROAD_EVENTS.wPlayers.a_company_of_actors'), off: 'shore', odds: ROAD_SELDOM, make: () => { const g = evBest(fieldParty(), x => x.wins * 3 + evPower(x)); return { g: g.id, cost: 20 + 10 * tier() }; },
    text: c => `${$t('road.ROAD_EVENTS.wPlayers.a_company_of_travelling_actors', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wPlayers.pay_for_the_play_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); G.fame += 5; evMor(byId(c.g), 8); return $t('road.ROAD_EVENTS.wPlayers.they_act_the_first_scene_that', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wPlayers.have_your_men_show_them_how_to'), run: () => { roadTire(5); G.fame += 2; return $t('road.ROAD_EVENTS.wPlayers.your_men_spend_the_evening'); } },
      { label: () => $t('road.ROAD_EVENTS.wPlayers.enjoy_their_company_and_pay'), run: () => { roadMen(2); return $t('road.ROAD_EVENTS.wPlayers.they_sing_for_their_supper_and'); } },
    ],
  },
  wTaxCart: {
    title: $t('road.ROAD_EVENTS.wTaxCart.the_tax_cart_is_stuck'), by: 'road', near: 4, make: () => ({ pay: roadCost(10, 6) }),
    text: () => $t('road.ROAD_EVENTS.wTaxCart.the_magistrates_tax_collector'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wTaxCart.pull_it_out_for_him_tiring'), run: () => { roadTire(8); favor('magistrate', 5); return $t('road.ROAD_EVENTS.wTaxCart.your_men_lift_the_cart_out'); } },
      { label: c => $t('road.ROAD_EVENTS.wTaxCart.pull_it_out_for_pay_denarii', { pay: c.pay }), run: c => { roadTire(8); G.denarii += c.pay; return $t('road.ROAD_EVENTS.wTaxCart.he_pays_pay_denarii_out_of_his', { pay: c.pay }); } },
      { label: () => $t('road.ROAD_EVENTS.wTaxCart.wish_him_a_good_day_morale_4'), run: () => { roadMen(4); favor('magistrate', -3); return $t('road.ROAD_EVENTS.wTaxCart.you_wish_him_a_good_day_and'); } },
    ],
  },
  wCoffle: {
    title: $t('road.ROAD_EVENTS.wCoffle.a_slave_dealer_on_the_road'), by: 'road', off: 'shore', make: () => { const t = roadTier(); return { g: makeGladiator(WILD_RECRUIT[t - 1]), fee: 60 + 45 * t }; },
    text: c => `${$t('road.ROAD_EVENTS.wCoffle.a_dealer_is_driving_twenty', { sizeUp: sizeUp(c, () => roadFoes(c)), roadDanger: roadDanger(c), name: c.g.name, origin: c.g.origin, name2: CLASSES[c.g.cls].name, fee: c.fee })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wCoffle.buy_him_fee_denarii_he_joins', { fee: c.fee }), ok: c => G.denarii >= c.fee && G.roster.length < capacity(), run: c => { roadPay(c.fee); roadJoin(c.g, 60, $t('road.ROAD_EVENTS.wCoffle.was_bought_out_of_a_slave')); return $t('road.ROAD_EVENTS.wCoffle.you_pay_and_the_dealer_strikes', { name: c.g.name }); } },
      { label: () => $t('road.ROAD_EVENTS.wCoffle.free_all_of_them_you_will_have'), ok: canFightNow, run: c => roadFight($t('road.ROAD_EVENTS.wCoffle.the_slave_dealers_guards'), { tier: c.tier }, 'camp', 'coffle') },
      { label: () => $t('road.ROAD_EVENTS.wCoffle.walk_on_morale_3'), run: () => { roadMen(-3); return $t('road.ROAD_EVENTS.wCoffle.you_walk_on_it_takes_a_long_time'); } },
    ],
  },
  wShells: {
    title: $t('road.ROAD_EVENTS.wShells.a_man_with_three_cups'), by: 'road', near: 4, make: () => ({ bet: roadCost(10, 10), g: roadBest('skl').id }),
    text: c => `${$t('road.ROAD_EVENTS.wShells.a_cheerful_man_has_set_up_a', { bet: c.bet, name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wShells.play_bet_denarii_double_or', { bet: c.bet }), ok: c => G.denarii >= c.bet, run: c => { if (chance(0.4)) { G.denarii += c.bet; return $t('road.ROAD_EVENTS.wShells.you_point_to_the_middle_cup_and', { bet: c.bet }); } roadPay(c.bet); return $t('road.ROAD_EVENTS.wShells.you_point_to_the_middle_cup_and_2', { bet: c.bet }); } },
      { label: c => $t('road.ROAD_EVENTS.wShells.let_name_play_for_you_bet', { name: gn(c.g), bet: c.bet }), ok: c => G.denarii >= c.bet, run: c => { const g = byId(c.g); if (g && chance(roadOdds(g, 'skl', c.tier))) { G.denarii += c.bet; evMor(g, 5); return $t('road.ROAD_EVENTS.wShells.name_does_not_point_at_a_cup_he', { name: gn(c.g), bet: c.bet }); } roadPay(c.bet); return $t('road.ROAD_EVENTS.wShells.name_was_sure_of_it_and_he_was', { name: gn(c.g), bet: c.bet }); } },
      { label: () => $t('road.ROAD_EVENTS.wShells.keep_your_money'), run: () => $t('road.ROAD_EVENTS.wShells.you_keep_your_money_the_man_bows') },
    ],
  },
  wSurgeon: {
    title: $t('road.ROAD_EVENTS.wSurgeon.an_army_surgeon_slightly_drunk'), by: 'road', odds: ROAD_OFTEN, when: () => home().some(g => g.injury >= 2), make: () => { const g = evBest(home(), x => x.injury); return { g: g.id, cost: roadCost(10, 10) }; },
    text: c => `${$t('road.ROAD_EVENTS.wSurgeon.an_old_army_surgeon_is_sleeping', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wSurgeon.let_him_try_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const g = byId(c.g); roadPay(c.cost); if (!g) return $t('road.ROAD_EVENTS.wSurgeon.there_is_nobody_here_for_him_to'); if (chance(0.75)) { g.injury = Math.max(1, g.injury - 2); evMor(g, 4); return $t('road.ROAD_EVENTS.wSurgeon.as_soon_as_he_picks_up_the', { name: g.name }); } g.injury += 1; evMor(g, -6); return $t('road.ROAD_EVENTS.wSurgeon.his_hands_do_not_stop_shaking', { name: g.name }); } },
      { label: () => $t('road.ROAD_EVENTS.wSurgeon.buy_him_another_drink_and_ask'), ok: () => G.denarii >= 3, run: () => { roadPay(3); roadHeal(0.06); return $t('road.ROAD_EVENTS.wSurgeon.his_advice_is_to_boil_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wSurgeon.let_him_sleep'), run: () => $t('road.ROAD_EVENTS.wSurgeon.you_leave_him_under_his_cart_and') },
    ],
  },
  wPhilosopher: {
    title: $t('road.ROAD_EVENTS.wPhilosopher.a_philosopher_going_your_way'), odds: ROAD_SELDOM, make: () => ({ g: pick(fieldParty()).id }),
    text: c => `${$t('road.ROAD_EVENTS.wPhilosopher.a_philosopher_with_bare_feet_has', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wPhilosopher.let_him_talk_it_may_lift_them_or'), run: c => { if (chance(0.65)) { roadMen(6); return $t('road.ROAD_EVENTS.wPhilosopher.he_talks_until_dark_by_then_your'); } roadMen(-4); evMor(byId(c.g), -4); return $t('road.ROAD_EVENTS.wPhilosopher.he_talks_until_dark_by_then_name', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wPhilosopher.argue_with_him_yourself_fame_2'), run: () => { G.fame += 2; return $t('road.ROAD_EVENTS.wPhilosopher.you_argue_with_him_for_nine'); } },
      { label: () => $t('road.ROAD_EVENTS.wPhilosopher.give_him_a_pair_of_sandals_and'), run: () => { roadMen(1); return $t('road.ROAD_EVENTS.wPhilosopher.he_thanks_you_for_the_sandals'); } },
    ],
  },
  wWoodenSword: {
    title: $t('road.ROAD_EVENTS.wWoodenSword.a_man_with_a_wooden_sword'), by: 'road', odds: ROAD_SELDOM, make: () => { const g = evBest(fieldParty(), evPower), p = roadOdds(g, 'skl', roadTier()); return { g: g.id, p, cost: roadCost(5, 5) }; },
    text: c => `${$t('road.ROAD_EVENTS.wWoodenSword.a_grey_haired_man_is_waiting_at', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wWoodenSword.accept_roadchance', { roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); if (!g) return $t('road.ROAD_EVENTS.wWoodenSword.he_waits_a_while_and_then_he'); evTire(g, 10); addProg(g, 'skl', 1.2); if (chance(c.p)) { G.fame += 3; evMor(g, 8); return $t('road.ROAD_EVENTS.wWoodenSword.name_beats_him_but_it_takes_a', { name: g.name }); } evMor(g, -5); return $t('road.ROAD_EVENTS.wWoodenSword.the_old_man_has_still_got_it', { name: g.name }); } },
      { label: c => $t('road.ROAD_EVENTS.wWoodenSword.buy_him_a_meal_instead_and', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); fieldParty().forEach(g => addProg(g, 'skl', 0.4)); return $t('road.ROAD_EVENTS.wWoodenSword.he_fought_sixty_one_times_and_he'); } },
      { label: () => $t('road.ROAD_EVENTS.wWoodenSword.refuse_politely'), run: () => $t('road.ROAD_EVENTS.wWoodenSword.you_refuse_and_he_nods_as_if_he') },
    ],
  },
  wLostChild: {
    title: $t('road.ROAD_EVENTS.wLostChild.a_lost_child'), by: 'road', near: 3, odds: ROAD_SELDOM, make: () => ({ g: pick(fieldParty()).id }),
    text: c => `${$t('road.ROAD_EVENTS.wLostChild.a_small_girl_is_sitting_on_a', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wLostChild.take_her_home_loses_nearly_half'), run: c => { roadLose(0.4); roadMen(6); G.fame += 3; return $t('road.ROAD_EVENTS.wLostChild.she_rides_on_name_s_shoulders', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wLostChild.take_her_to_the_next_farm_loses'), run: () => { roadLose(0.12); roadMen(2); return $t('road.ROAD_EVENTS.wLostChild.the_farmers_wife_knows_whose_she'); } },
      { label: () => $t('road.ROAD_EVENTS.wLostChild.leave_her_some_bread_and_march'), run: c => { roadMen(-5); evMor(byId(c.g), -3); return $t('road.ROAD_EVENTS.wLostChild.you_leave_her_some_bread_name', { name: gn(c.g) }); } },
    ],
  },
  wBride: {
    title: $t('road.ROAD_EVENTS.wBride.a_bride_running_away'), on: 'wood', by: 'road', make: () => ({}),
    text: c => $t('road.ROAD_EVENTS.wBride.a_girl_in_a_wedding_veil_runs', { roadDanger: roadDanger(c) }),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wBride.say_that_you_have_seen_nobody'), run: c => { if (chance(0.65)) { roadMen(4); G.fame += 1; return $t('road.ROAD_EVENTS.wBride.they_believe_you_or_they_count'); } return roadFight($t('road.ROAD_EVENTS.wBride.the_brothers_of_the_bride'), c, 'forest', 'brothers'); } },
      { label: () => $t('road.ROAD_EVENTS.wBride.point_at_the_cart_they_pay_you'), run: c => { const n = coinFor(8, c.tier); G.denarii += n; roadMen(-4); return `${$t('road.ROAD_EVENTS.wBride.they_lift_her_out_and_give_you_n', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wBride.tell_her_to_go_out_and_talk_to'), run: () => { if (chance(0.5)) { roadMen(3); return $t('road.ROAD_EVENTS.wBride.she_does_for_an_hour_and_very'); } return $t('road.ROAD_EVENTS.wBride.she_does_they_listen_to_her_and'); } },
    ],
  },
  wBoundary: {
    title: $t('road.ROAD_EVENTS.wBoundary.two_farmers_and_a_stone'), on: 'field', near: 3, odds: ROAD_SELDOM, make: () => { const g = roadBest('str'); return { g: g.id, bribe: roadCost(8, 6) }; },
    text: () => $t('road.ROAD_EVENTS.wBoundary.two_farmers_are_shouting_at_each'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wBoundary.hear_them_both_out_and_judge'), run: () => { roadLose(0.12); if (chance(0.6)) { G.fame += 2; favor('magistrate', 2); return $t('road.ROAD_EVENTS.wBoundary.you_find_the_old_hole_in_the'); } return $t('road.ROAD_EVENTS.wBoundary.you_find_in_favour_of_the_man_on'); } },
      { label: c => $t('road.ROAD_EVENTS.wBoundary.judge_for_the_man_who_is_holding', { bribe: c.bribe }), run: c => { G.denarii += c.bribe; G.fame = Math.max(0, G.fame - 1); return $t('road.ROAD_EVENTS.wBoundary.you_take_the_bribe_denarii_and', { bribe: c.bribe }); } },
      { label: c => $t('road.ROAD_EVENTS.wBoundary.have_name_pick_up_the_stone_and', { name: gn(c.g) }), run: c => { roadMen(4); addProg(byId(c.g) || fieldParty()[0], 'str', 0.6); return $t('road.ROAD_EVENTS.wBoundary.name_pulls_up_the_stone_carries', { name: gn(c.g) }); } },
    ],
  },
  wCourier: {
    title: $t('road.ROAD_EVENTS.wCourier.the_emperors_courier'), by: 'road', odds: ROAD_SELDOM, make: () => ({ cost: roadCost(20, 10), g: roadBest('agi').id }),
    text: c => $t('road.ROAD_EVENTS.wCourier.an_imperial_courier_is_standing', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wCourier.give_him_a_mule_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); favor('magistrate', 7); return $t('road.ROAD_EVENTS.wCourier.he_is_gone_before_you_have'); } },
      { label: c => $t('road.ROAD_EVENTS.wCourier.send_name_to_run_with_the', { name: gn(c.g) }), run: c => { evTire(byId(c.g), 22); addProg(byId(c.g) || fieldParty()[0], 'agi', 0.8); favor('magistrate', 4); return $t('road.ROAD_EVENTS.wCourier.name_runs_all_night_and_catches', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wCourier.tell_him_that_you_need_all_your'), run: () => $t('road.ROAD_EVENTS.wCourier.he_looks_at_your_mules_and_then') },
    ],
  },
  wBeggars: {
    title: $t('road.ROAD_EVENTS.wBeggars.people_who_have_nothing'), by: 'road', near: 4, make: () => ({ cost: 5 + 5 * tier() }),
    text: c => $t('road.ROAD_EVENTS.wBeggars.a_family_of_beggars_is_sitting', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBeggars.feed_them_all_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadMen(3); favor('temple', 3); return $t('road.ROAD_EVENTS.wBeggars.they_eat_slowly_like_people_who'); } },
      { label: () => $t('road.ROAD_EVENTS.wBeggars.ask_them_what_they_have_seen_on'), run: () => { const t = chance(0.5) ? roadTold() : ''; return $t('road.ROAD_EVENTS.wBeggars.people_who_sit_by_a_road_see', { v: t || $t('road.ROAD_EVENTS.wBeggars.but_today_they_have_seen_only') }); } },
      { label: () => $t('road.ROAD_EVENTS.wBeggars.walk_round_them_morale_1'), run: () => { roadMen(-1); return $t('road.ROAD_EVENTS.wBeggars.you_walk_round_them_as_everybody'); } },
    ],
  },
  wGrainCarts: {
    title: $t('road.ROAD_EVENTS.wGrainCarts.the_guilds_grain_has_stopped'), by: 'road', near: 4, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wGrainCarts.four_carts_of_the_grain_guild'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wGrainCarts.lift_the_cart_and_mend_the_axle'), run: () => { roadTire(8); favor('guild', 6); return $t('road.ROAD_EVENTS.wGrainCarts.your_men_hold_the_cart_up_while'); } },
      { label: () => $t('road.ROAD_EVENTS.wGrainCarts.take_a_few_sacks_while_nobody_is'), run: c => { const n = coinFor(16, c.tier); G.denarii += n; favor('guild', -7); return `${$t('road.ROAD_EVENTS.wGrainCarts.you_sell_the_grain_at_the_next', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wGrainCarts.walk_round_them'), run: () => $t('road.ROAD_EVENTS.wGrainCarts.you_walk_round_the_carts_and') },
    ],
  },
  wBundle: {
    title: $t('road.ROAD_EVENTS.wBundle.something_long_wrapped_in'), by: 'road', make: () => ({ cost: roadCost(20, 25) }),
    text: c => $t('road.ROAD_EVENTS.wBundle.a_nervous_man_wants_to_sell_you', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBundle.buy_it_unseen_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); const r = clamp(c.tier + pick([-1, -1, 0, 1, 1, 2]), 0, 6), it = makeItem(pick(SLOTS), r, pick(G.roster).cls); G.armoury.push(it); return `${$t('road.ROAD_EVENTS.wBundle.you_unwrap_it_when_he_has_gone', { itemName: itemName(it), RARITY: RARITY[r], v: r <= c.tier - 1 ? $t('road.ROAD_EVENTS.wBundle.you_have_been_cheated') : r > c.tier ? $t('road.ROAD_EVENTS.wBundle.it_is_worth_more_than_you_paid') : $t('road.ROAD_EVENTS.wBundle.it_is_worth_about_what_you_paid') })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wBundle.ask_him_loudly_whose_it_is'), run: () => { favor('magistrate', 2); return $t('road.ROAD_EVENTS.wBundle.he_drops_the_bundle_and_runs_you'); } },
      { label: () => $t('road.ROAD_EVENTS.wBundle.send_him_away'), run: () => $t('road.ROAD_EVENTS.wBundle.you_send_him_away_and_he_tries') },
    ],
  },
  wBoysPlay: {
    title: $t('road.ROAD_EVENTS.wBoysPlay.two_boys_playing_gladiators'), by: 'road', near: 3, odds: ROAD_SELDOM, when: () => fieldParty().some(g => g.wins >= 3), make: () => ({ g: evBest(fieldParty(), x => x.wins).id }),
    text: c => `${$t('road.ROAD_EVENTS.wBoysPlay.two_boys_are_fighting_in_the', { name: gn(c.g), name2: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBoysPlay.send_name_over_to_show_them_how', { name: gn(c.g) }), run: c => { evMor(byId(c.g), 12); G.fame += 2; return $t('road.ROAD_EVENTS.wBoysPlay.name_picks_up_the_pot_lid_and', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wBoysPlay.tell_them_that_they_are_both_him'), run: () => { roadMen(3); return $t('road.ROAD_EVENTS.wBoysPlay.they_think_about_it_and_decide'); } },
    ],
  },
  wReader: {
    title: $t('road.ROAD_EVENTS.wReader.a_woman_who_reads_the_future'), odds: ROAD_SELDOM, make: () => ({ g: evBest(fieldParty(), x => -x.morale).id, cost: roadCost(5, 4) }),
    text: c => `${$t('road.ROAD_EVENTS.wReader.an_old_woman_offers_to_read_the', { cost: c.cost, name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wReader.pay_for_him_to_hear_it_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { if (chance(0.7)) { roadPay(c.cost); evMor(byId(c.g), 16); return $t('road.ROAD_EVENTS.wReader.she_looks_into_the_bowl_for_a', { name: gn(c.g) }); } evMor(byId(c.g), -8); return $t('road.ROAD_EVENTS.wReader.she_looks_into_the_bowl_and', { name: gn(c.g) }); } },
      { label: c => $t('road.ROAD_EVENTS.wReader.slip_her_v_denarii_to_say', { v: c.cost * 2 }), ok: c => G.denarii >= c.cost * 2, run: c => { roadPay(c.cost * 2); evMor(byId(c.g), 10); return $t('road.ROAD_EVENTS.wReader.she_tells_name_that_he_will_be_a', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wReader.say_that_you_would_rather_not'), run: () => $t('road.ROAD_EVENTS.wReader.very_wise_she_says_and_drinks') },
    ],
  },
  wRivalWell: {
    title: $t('road.ROAD_EVENTS.wRivalWell.another_school_at_the_well'), by: 'road', off: 'marsh', when: () => G.houses.some(H => H.roster.length), make: () => { const H = pick(G.houses.filter(h => h.roster.length)), r = pick(H.roster), g = evBest(fieldParty(), evPower); return { h: H.id, r: r.id, g: g.id, p: clamp(0.5 + (evPower(g) - evPower(r)) * 0.02, 0.2, 0.85) }; },
    text: c => `${$t('road.ROAD_EVENTS.wRivalWell.there_are_men_at_the_well', { name: houseDef(c.h).name })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wRivalWell.share_your_fire_with_them_feud_6'), run: c => { feud(houseOf(c.h), -6); roadMen(2); return $t('road.ROAD_EVENTS.wRivalWell.they_are_tired_men_a_long_way', { name: houseDef(c.h).name }); } },
      { label: c => $t('road.ROAD_EVENTS.wRivalWell.offer_them_a_bout_with_blunt', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); if (!g) return $t('road.ROAD_EVENTS.wRivalWell.nobody_is_in_the_mood_for_it'); evTire(g, 10); addProg(g, 'skl', 0.8); if (chance(c.p)) { G.fame += 3; evMor(g, 8); feud(houseOf(c.h), 2); return $t('road.ROAD_EVENTS.wRivalWell.name_wins_and_both_schools_cheer', { name: g.name }); } evMor(g, -6); feud(houseOf(c.h), -2); return $t('road.ROAD_EVENTS.wRivalWell.name_loses_and_has_to_carry', { name: g.name }); } },
      { label: () => $t('road.ROAD_EVENTS.wRivalWell.tell_them_to_wait_their_turn'), run: c => { roadMen(5); feud(houseOf(c.h), 6); return $t('road.ROAD_EVENTS.wRivalWell.there_are_more_of_you_and_they', { name: houseDef(c.h).name }); } },
    ],
  },
  wRivalCart: {
    title: $t('road.ROAD_EVENTS.wRivalCart.a_lanista_in_a_ditch'), by: 'road', odds: ROAD_SELDOM, speaks: 'house', make: () => ({ h: pick(G.houses).id }),
    text: c => `${$t('road.ROAD_EVENTS.wRivalCart.the_travelling_carriage_of_name', { name: houseDef(c.h).name, lanista: houseDef(c.h).lanista })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wRivalCart.set_the_carriage_back_on_its'), run: c => { roadTire(6); feud(houseOf(c.h), -12); return $t('road.ROAD_EVENTS.wRivalCart.your_men_lift_it_out_and_find', { lanista: houseDef(c.h).lanista, name: houseDef(c.h).name }); } },
      { label: () => $t('road.ROAD_EVENTS.wRivalCart.help_pick_up_the_money_and_keep'), run: c => { const n = coinFor(18, c.tier); G.denarii += n; feud(houseOf(c.h), 10); return `${$t('road.ROAD_EVENTS.wRivalCart.you_are_very_helpful_and_you', { n, lanista: houseDef(c.h).lanista, name: houseDef(c.h).name })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wRivalCart.wave_as_you_go_by_morale_6_feud'), run: c => { roadMen(6); feud(houseOf(c.h), 4); return $t('road.ROAD_EVENTS.wRivalCart.every_one_of_your_men_waves_it', { name: houseDef(c.h).name }); } },
    ],
  },
  wPatrol: {
    title: $t('road.ROAD_EVENTS.wPatrol.a_patrol_of_soldiers'), odds: ROAD_OFTEN, when: () => !!roadBand('patrol'), make: () => ({ pack: roadBand('patrol').id, pay: roadCost(10, 8) }),
    text: c => $t('road.ROAD_EVENTS.wPatrol.a_centurion_and_thirty_tired', { pay: c.pay }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wPatrol.tell_him_where_they_are_pay', { pay: c.pay }), run: c => { G.denarii += c.pay; G.field.packs = G.field.packs.filter(p => p.id !== c.pack); favor('magistrate', 2); return $t('road.ROAD_EVENTS.wPatrol.he_pays_you_pay_denarii_before', { pay: c.pay }); } },
      { label: () => $t('road.ROAD_EVENTS.wPatrol.say_that_you_will_deal_with_them'), run: () => { roadMen(3); return $t('road.ROAD_EVENTS.wPatrol.the_centurion_looks_along_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wPatrol.say_that_you_have_seen_nothing'), run: () => $t('road.ROAD_EVENTS.wPatrol.he_has_heard_that_answer_all') },
    ],
  },
  wMapSeller: {
    title: $t('road.ROAD_EVENTS.wMapSeller.a_man_who_sells_maps'), by: 'road', when: () => !!roadUnseen(), make: () => ({ cost: roadCost(15, 10), real: chance(0.7) }),
    text: c => $t('road.ROAD_EVENTS.wMapSeller.a_man_at_the_roadside_has_a_tray', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wMapSeller.buy_it_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); if (!c.real) { roadMen(1); return $t('road.ROAD_EVENTS.wMapSeller.the_first_thing_it_shows_is_a'); } return $t('road.ROAD_EVENTS.wMapSeller.it_is_a_good_map_once_you_turn', { roadTold: roadTold(), roadTold2: roadTold() }); } },
      { label: () => $t('road.ROAD_EVENTS.wMapSeller.ask_him_which_way_north_is'), run: c => c.real ? $t('road.ROAD_EVENTS.wMapSeller.he_points_without_looking_up_he') : $t('road.ROAD_EVENTS.wMapSeller.he_looks_at_the_sun_for_some') },
    ],
  },

  // ---- the wood ----
  wCharcoal: {
    title: $t('road.ROAD_EVENTS.wCharcoal.the_charcoal_burners'), on: 'wood', make: () => ({ pay: roadCost(16, 12) }),
    text: c => $t('road.ROAD_EVENTS.wCharcoal.smoke_is_rising_from_a_clearing', { pay: c.pay }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wCharcoal.work_for_them_loses_the_rest_of', { pay: c.pay }), run: c => { aDay(); G.denarii += c.pay; fieldParty().forEach(g => addProg(g, 'str', 0.8)); return $t('road.ROAD_EVENTS.wCharcoal.your_men_cut_wood_until_they_are', { pay: c.pay }); } },
      { label: () => $t('road.ROAD_EVENTS.wCharcoal.ask_them_who_comes_through_here'), run: () => $t('road.ROAD_EVENTS.wCharcoal.they_see_everybody_because', { v: roadTold() || $t('road.ROAD_EVENTS.wCharcoal.but_they_can_tell_you_nothing') }) },
      { label: () => $t('road.ROAD_EVENTS.wCharcoal.march_on'), run: () => $t('road.ROAD_EVENTS.wCharcoal.you_march_on_and_smell_of_smoke') },
    ],
  },
  wBees: {
    title: $t('road.ROAD_EVENTS.wBees.honey_in_a_hollow_tree'), on: 'wood', se: [0, 1, 2], make: () => { const g = roadBest('agi'); return { g: g.id, p: roadOdds(g, 'agi', roadTier()) }; },
    text: c => `${$t('road.ROAD_EVENTS.wBees.wild_bees_have_filled_a_hollow', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBees.let_name_climb_up_for_it', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); if (chance(c.p)) { roadHeal(0.12); roadMen(4); return $t('road.ROAD_EVENTS.wBees.he_comes_down_with_both_arms'); } roadHurt(g, 0.18); roadMen(2); return $t('road.ROAD_EVENTS.wBees.it_turns_out_that_he_was_not', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wBees.smoke_them_out_properly_loses_a'), run: () => { roadLose(0.15); roadHeal(0.08); roadMen(2); return $t('road.ROAD_EVENTS.wBees.it_takes_most_of_a_morning_but'); } },
      { label: () => $t('road.ROAD_EVENTS.wBees.leave_the_bees_alone'), run: () => $t('road.ROAD_EVENTS.wBees.you_leave_them_alone_your_men') },
    ],
  },
  wSnare: {
    title: $t('road.ROAD_EVENTS.wSnare.a_wolf_in_a_snare'), on: ['wood', 'hill'], make: () => ({ g: pick(fieldParty()).id }),
    text: c => `${$t('road.ROAD_EVENTS.wSnare.a_young_wolf_is_caught_by_the', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wSnare.let_name_cut_it_loose_he_may_be', { name: gn(c.g) }), run: c => { const g = byId(c.g); evMor(g, 10); roadMen(2); if (chance(0.3)) { roadHurt(g, 0.15); return $t('road.ROAD_EVENTS.wSnare.it_bites_him_to_the_bone_and', { name: gn(c.g) }); } return $t('road.ROAD_EVENTS.wSnare.it_lies_still_while_he_cuts_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wSnare.kill_it_for_the_pelt_coin'), run: c => { const n = coinFor(7, c.tier); G.denarii += n; return `${$t('road.ROAD_EVENTS.wSnare.it_is_quick_you_sell_the_pelt_at', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wSnare.it_is_the_hunters_wolf_leave_it'), run: () => $t('road.ROAD_EVENTS.wSnare.you_leave_it_where_it_is_it') },
    ],
  },
  wStag: {
    title: $t('road.ROAD_EVENTS.wStag.a_stag_on_the_path'), on: ['wood', 'meadow'], odds: ROAD_OFTEN, make: () => { const g = roadBest('agi'); return { g: g.id, p: roadOdds(g, 'agi', roadTier()) }; },
    text: c => `${$t('road.ROAD_EVENTS.wStag.a_great_stag_is_standing_in_the', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wStag.send_name_after_it_roadchance', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); evTire(g, 8); if (chance(c.p)) { roadHeal(0.12); roadMen(5); evMor(g, 4); return $t('road.ROAD_EVENTS.wStag.he_gets_within_ten_steps_of_it', { name: gn(c.g) }); } evMor(g, -3); return $t('road.ROAD_EVENTS.wStag.he_steps_on_a_stick_the_stag'); } },
      { label: () => $t('road.ROAD_EVENTS.wStag.send_everybody_after_it_tiring'), run: () => { roadTire(9); if (chance(0.7)) { roadHeal(0.1); roadMen(3); return $t('road.ROAD_EVENTS.wStag.there_is_a_great_deal_of'); } return $t('road.ROAD_EVENTS.wStag.there_is_a_great_deal_of_2'); } },
      { label: () => $t('road.ROAD_EVENTS.wStag.let_it_go_temple_favour_2'), run: () => { favor('temple', 2); return $t('road.ROAD_EVENTS.wStag.nobody_moves_until_it_has_walked'); } },
    ],
  },
  wOfferings: {
    title: $t('road.ROAD_EVENTS.wOfferings.a_tree_hung_with_offerings'), on: ['wood', 'meadow'], by: 'road', make: () => ({ cost: roadCost(5, 5) }),
    text: () => $t('road.ROAD_EVENTS.wOfferings.an_old_oak_stands_alone_in_the'),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wOfferings.hang_up_an_offering_of_your_own', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadMen(5); favor('temple', 3); return $t('road.ROAD_EVENTS.wOfferings.each_man_ties_something_to_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wOfferings.pick_the_coins_coin_morale_7'), run: c => { const n = coinFor(18, c.tier); G.denarii += n; roadMen(-7); favor('temple', -6); return `${$t('road.ROAD_EVENTS.wOfferings.you_take_down_n_denarii_in_small', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wOfferings.go_round_it_as_the_road_does'), run: () => $t('road.ROAD_EVENTS.wOfferings.you_go_round_it_most_of_your_men') },
    ],
  },
  wLostWood: {
    title: $t('road.ROAD_EVENTS.wLostWood.lost_among_the_trees'), on: 'wood', off: 'road', deep: 2, make: () => { const g = roadBest('agi'); return { g: g.id, p: roadOdds(g, 'agi', roadTier()) }; },
    text: () => $t('road.ROAD_EVENTS.wLostWood.you_have_passed_the_same_fallen'),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wLostWood.send_name_up_the_tallest_tree', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); if (chance(c.p)) { evMor(g, 5); return $t('road.ROAD_EVENTS.wLostWood.name_shouts_down_that_he_can_see', { name: gn(c.g), roadTold: roadTold() }); } roadLame(g, 1); roadLose(0.2); return $t('road.ROAD_EVENTS.wLostWood.he_can_see_the_road_from_up', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wLostWood.follow_the_stream_downhill_loses'), run: () => { roadLose(0.4); return $t('road.ROAD_EVENTS.wLostWood.streams_always_come_out'); } },
      { label: () => $t('road.ROAD_EVENTS.wLostWood.march_straight_on_through_the'), run: () => { roadTire(15); return $t('road.ROAD_EVENTS.wLostWood.you_walk_in_a_straight_line_all'); } },
    ],
  },
  wTied: {
    title: $t('road.ROAD_EVENTS.wTied.a_man_tied_to_a_tree'), on: 'wood', deep: 2, make: () => ({ trap: chance(0.45) }),
    text: c => $t('road.ROAD_EVENTS.wTied.a_fat_man_in_good_clothes_is', { roadDanger: roadDanger(c) }),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wTied.cut_him_loose_at_once'), run: c => { if (c.trap && canFightNow()) return roadFight($t('road.ROAD_EVENTS.wTied.the_men_behind_the_trees'), c, 'forest', 'tied'); const n = coinFor(16, c.tier); G.denarii += n; return `${$t('road.ROAD_EVENTS.wTied.he_was_looking_to_see_if_they', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wTied.search_the_trees_first_loses_a'), run: c => { roadLose(0.15); const n = coinFor(12, c.tier); G.denarii += n; return c.trap ? `${$t('road.ROAD_EVENTS.wTied.there_were_men_waiting_now_there', { n })}` : `${$t('road.ROAD_EVENTS.wTied.there_is_nobody_there_the', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wTied.leave_him_and_tell_the_next'), run: () => { roadMen(-2); return $t('road.ROAD_EVENTS.wTied.you_can_hear_him_shouting_for_a'); } },
    ],
  },

  // ---- the hills ----
  wRockfall: {
    title: $t('road.ROAD_EVENTS.wRockfall.rocks_across_the_road'), on: 'hill', by: 'road', make: () => { const g = pick(fieldParty()); return { g: g.id }; },
    text: () => $t('road.ROAD_EVENTS.wRockfall.part_of_the_hillside_has_come'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wRockfall.clear_the_road_loses_half_a_week'), run: () => { roadLose(0.5); fieldParty().forEach(g => addProg(g, 'str', 0.9)); favor('guild', 4); G.fame += 2; return $t('road.ROAD_EVENTS.wRockfall.it_takes_your_men_half_a_week'); } },
      { label: () => $t('road.ROAD_EVENTS.wRockfall.climb_over_it_somebody_may_be'), run: c => { if (chance(0.3)) { const g = byId(c.g); roadLame(g, 1); return $t('road.ROAD_EVENTS.wRockfall.the_rocks_move_while_you_are_on', { name: gn(c.g) }); } return $t('road.ROAD_EVENTS.wRockfall.you_climb_over_it_with_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wRockfall.go_round_by_the_valley_loses_a'), run: () => { roadLose(0.25); return $t('road.ROAD_EVENTS.wRockfall.you_go_down_into_the_valley_and'); } },
    ],
  },
  wBlock: {
    title: $t('road.ROAD_EVENTS.wBlock.the_stonecutters_block'), on: 'hill', make: () => { const g = roadBest('str'); return { g: g.id, p: roadOdds(g, 'str', roadTier()), pay: roadCost(12, 10) }; },
    text: c => `${$t('road.ROAD_EVENTS.wBlock.stonecutters_have_been_trying_to', { name: gn(c.g), pay: c.pay })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBlock.let_name_lift_it_roadchance_he', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); evTire(g, 10); addProg(g || fieldParty()[0], 'str', 1.2); if (chance(c.p)) { G.denarii += c.pay; evMor(g, 6); return $t('road.ROAD_EVENTS.wBlock.he_puts_his_arms_round_it_and', { pay: c.pay }); } roadLame(g, 1); return $t('road.ROAD_EVENTS.wBlock.something_gives_way_and_it_is', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wBlock.show_them_how_to_do_it_with'), run: () => { G.fame += 1; favor('guild', 2); return $t('road.ROAD_EVENTS.wBlock.you_have_it_on_the_sled_in_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wBlock.wish_them_luck'), run: () => $t('road.ROAD_EVENTS.wBlock.you_wish_them_luck_as_you_go') },
    ],
  },
  wCleft: {
    title: $t('road.ROAD_EVENTS.wCleft.a_dog_in_a_crack_in_the_rock'), on: 'hill', make: () => { const g = roadBest('agi'); return { g: g.id, p: roadOdds(g, 'agi', roadTier()) }; },
    text: c => $t('road.ROAD_EVENTS.wCleft.an_old_shepherd_is_lying_on_his'),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wCleft.let_name_down_on_a_rope', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); if (chance(c.p)) { roadMen(5); evMor(g, 5); return $t('road.ROAD_EVENTS.wCleft.name_comes_up_with_the_dog', { name: gn(c.g), name2: gn(c.g), roadTold: roadTold() }); } roadHurt(g, 0.2); return $t('road.ROAD_EVENTS.wCleft.the_rope_slips_and_name_comes', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wCleft.dig_it_out_from_the_side_loses_a'), run: () => { roadLose(0.2); roadMen(3); return $t('road.ROAD_EVENTS.wCleft.you_dig_until_the_crack_is_wide'); } },
      { label: () => $t('road.ROAD_EVENTS.wCleft.march_on_morale_3'), run: () => { roadMen(-3); return $t('road.ROAD_EVENTS.wCleft.the_barking_follows_you_a_long'); } },
    ],
  },
  wCave: {
    title: $t('road.ROAD_EVENTS.wCave.a_dry_cave_for_the_night'), on: 'hill', odds: ROAD_OFTEN, make: () => ({ what: pick(['bear', 'coin', 'coin', 'dry', 'dry', 'dry']) }),
    text: c => $t('road.ROAD_EVENTS.wCave.it_is_getting_dark_it_is', { roadDanger: roadDanger(c) }),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wCave.take_torches_and_see_how_far'), run: c => { if (c.what === 'bear' && canFightNow()) return roadFight($t('road.ROAD_EVENTS.wCave.what_lived_in_the_cave'), c, 'rock', 'cave', wildBeasts(c.tier)); if (c.what === 'coin') { const n = coinFor(15, c.tier); G.denarii += n; return `${$t('road.ROAD_EVENTS.wCave.somebody_hid_here_once_and_did', { n })}`; } roadTire(-10); return $t('road.ROAD_EVENTS.wCave.the_smell_is_bats_and_there_are'); } },
      { label: () => $t('road.ROAD_EVENTS.wCave.sleep_near_the_entrance_with_a'), run: c => { roadTire(-6); if (c.what === 'bear') return $t('road.ROAD_EVENTS.wCave.in_the_night_something_large'); return $t('road.ROAD_EVENTS.wCave.you_keep_dry_and_nothing_happens'); } },
      { label: () => $t('road.ROAD_EVENTS.wCave.camp_outside_in_the_rain_morale'), run: () => { roadMen(-3); return $t('road.ROAD_EVENTS.wCave.it_rains_all_night_your_men_look'); } },
    ],
  },
  wHighPlace: {
    title: $t('road.ROAD_EVENTS.wHighPlace.a_hill_with_a_view'), on: 'hill', by: 'road', odds: ROAD_OFTEN, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wHighPlace.the_hill_beside_the_road_is'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wHighPlace.climb_it_tiring_uncovers_the'), run: () => { roadTire(6); const F = G.field, r = 170; for (let i = 0; i < 8; i++) wildReveal(F.x + Math.cos(i * Math.PI / 4) * r, F.y + Math.sin(i * Math.PI / 4) * r); return `${$t('road.ROAD_EVENTS.wHighPlace.the_whole_country_lies_below_you')}`; } },
      { label: () => $t('road.ROAD_EVENTS.wShepherdBoy.stay_on_the_road'), run: () => $t('road.ROAD_EVENTS.wHighPlace.you_stay_on_the_road_it_goes') },
    ],
  },
  wSnowPass: {
    title: $t('road.ROAD_EVENTS.wSnowPass.the_road_is_full_of_snow'), on: 'hill', by: 'road', se: [3], make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wSnowPass.the_road_ahead_goes_over_a_pass'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wSnowPass.dig_a_way_through_very_tiring'), run: () => { roadTire(17); return $t('road.ROAD_EVENTS.wSnowPass.your_men_dig_all_day_in_turns'); } },
      { label: () => $t('road.ROAD_EVENTS.wSnowPass.camp_and_wait_for_the_wind_to'), run: () => { aDay(); roadTire(-8); roadMen(-2); return $t('road.ROAD_EVENTS.wSnowPass.you_sit_in_the_tents_for_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wSnowPass.send_the_mules_first'), run: () => { if (chance(0.6)) return $t('road.ROAD_EVENTS.wSnowPass.the_mules_know_something_about'); const n = Math.min(Math.max(0, G.denarii), roadCost(10, 8)); roadPay(n); return $t('road.ROAD_EVENTS.wSnowPass.the_first_mule_walks_off_the', { n }); } },
    ],
  },

  // ---- the marsh ----
  wFever: {
    title: $t('road.ROAD_EVENTS.wFever.bad_air'), on: 'marsh', se: [0, 1, 2], odds: ROAD_OFTEN, make: () => ({ g: evBest(fieldParty(), x => -x.hp).id, cost: roadCost(8, 7) }),
    text: c => `${$t('road.ROAD_EVENTS.wFever.the_mist_has_not_lifted_for_two', { name: gn(c.g), cost: c.cost })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wFever.buy_enough_for_everybody_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); return $t('road.ROAD_EVENTS.wFever.it_is_the_worst_thing_that_any', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wFever.camp_on_higher_ground_until_it'), run: () => { roadLose(0.35); roadTire(-6); return $t('road.ROAD_EVENTS.wFever.you_find_a_dry_hill_light_fires'); } },
      { label: () => $t('road.ROAD_EVENTS.wFever.get_out_of_the_marsh_as_fast_as'), run: c => { roadTire(5); if (chance(0.5)) { const n = rint(1, 2); roadLame(byId(c.g), n); return $t('road.ROAD_EVENTS.wFever.by_the_time_you_reach_dry_land', { name: gn(c.g), v: n === 1 ? $t('road.ROAD_EVENTS.wFever.he_will_be_out_for_a_week') : $t('road.ROAD_EVENTS.wFever.he_will_be_out_for_two_weeks') }); } return $t('road.ROAD_EVENTS.wFever.you_are_out_of_it_by_nightfall', { name: gn(c.g) }); } },
    ],
  },
  wEelmen: {
    title: $t('road.ROAD_EVENTS.wEelmen.the_eel_catchers'), on: 'marsh', make: () => ({ cost: roadCost(4, 3) }),
    text: c => $t('road.ROAD_EVENTS.wEelmen.two_men_in_a_flat_boat_come_out', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wEelmen.buy_the_eels_cost_denarii_a', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadHeal(0.08); roadMen(2); return $t('road.ROAD_EVENTS.wEelmen.fried_eels_with_vinegar_some_of'); } },
      { label: () => $t('road.ROAD_EVENTS.wEelmen.pay_them_ten_denarii_to_lead_you'), ok: () => G.denarii >= 10, run: () => { roadPay(10); roadSave(0.35); return $t('road.ROAD_EVENTS.wEelmen.they_lead_you_straight_across'); } },
      { label: () => $t('road.ROAD_EVENTS.wEelmen.wave_to_them_and_march_on'), run: () => $t('road.ROAD_EVENTS.wEelmen.they_do_not_wave_back_the_reeds') },
    ],
  },
  wBogBody: {
    title: $t('road.ROAD_EVENTS.wBogBody.a_man_in_the_peat'), on: 'marsh', odds: ROAD_SELDOM, deep: 2, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wBogBody.one_of_your_men_has_put_his_foot'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wBogBody.take_the_gold_coin_morale_8'), run: c => { const n = coinFor(30, c.tier); G.denarii += n; roadMen(-8); return `${$t('road.ROAD_EVENTS.wBogBody.it_comes_away_easily_a_dealer', { n })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wBogBody.cover_him_up_again_morale_4'), run: () => { roadMen(4); favor('temple', 4); return $t('road.ROAD_EVENTS.wBogBody.you_lay_the_peat_back_over_him'); } },
      { label: () => $t('road.ROAD_EVENTS.wBogBody.tell_the_magistrate_where_he_is'), run: () => { favor('magistrate', 5); return $t('road.ROAD_EVENTS.wBogBody.the_magistrate_collects_such'); } },
    ],
  },
  wSinking: {
    title: $t('road.ROAD_EVENTS.wSinking.a_mule_is_sinking'), on: 'marsh', odds: ROAD_OFTEN, make: () => { const g = roadBest('str'); return { g: g.id, p: roadOdds(g, 'str', roadTier()), load: roadCost(10, 12) }; },
    text: c => `${$t('road.ROAD_EVENTS.wSinking.the_last_mule_has_stepped_off', { load: c.load, name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wSinking.let_name_pull_it_out_by_himself', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); evTire(g, 14); if (chance(c.p)) { evMor(g, 8); return $t('road.ROAD_EVENTS.wSinking.he_pulls_and_the_marsh_pulls_and', { name: gn(c.g) }); } const n = Math.min(Math.max(0, G.denarii), c.load); roadPay(n); return $t('road.ROAD_EVENTS.wSinking.he_gets_the_mule_out_but_not_the', { n }); } },
      { label: () => $t('road.ROAD_EVENTS.wSinking.everybody_on_the_rope_tiring'), run: () => { roadTire(9); return $t('road.ROAD_EVENTS.wSinking.with_everybody_on_the_rope_it'); } },
      { label: c => $t('road.ROAD_EVENTS.wSinking.cut_the_load_loose_and_save_the'), run: c => { const n = Math.min(Math.max(0, G.denarii), c.load); roadPay(n); return $t('road.ROAD_EVENTS.wSinking.the_mule_climbs_out_by_itself_as', { n }); } },
    ],
  },
  wLights: {
    title: $t('road.ROAD_EVENTS.wLights.lights_over_the_marsh'), on: 'marsh', make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wLights.in_the_middle_of_the_night_the'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wLights.follow_them'), run: () => { roadTire(7); if (chance(0.55)) { const t = roadTold(); if (t) return $t('road.ROAD_EVENTS.wLights.they_lead_you_a_long_way_in_the', { t }); } return $t('road.ROAD_EVENTS.wLights.they_lead_you_round_in_a_circle'); } },
      { label: () => $t('road.ROAD_EVENTS.wLights.tell_the_men_that_it_is_only'), run: () => { if (chance(0.5)) { roadMen(2); return $t('road.ROAD_EVENTS.wLights.they_have_never_heard_of_marsh'); } roadMen(-4); return $t('road.ROAD_EVENTS.wLights.they_ask_you_what_marsh_gas_is'); } },
      { label: () => $t('road.ROAD_EVENTS.wLights.pour_out_some_wine_for_them'), run: () => { favor('temple', 2); return $t('road.ROAD_EVENTS.wLights.you_pour_some_wine_on_the_ground'); } },
    ],
  },

  // ---- the shore ----
  wWreck: {
    title: $t('road.ROAD_EVENTS.wWreck.a_wreck_on_the_beach'), on: 'shore', make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wWreck.a_trading_ship_has_broken_her'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wWreck.carry_off_what_you_can_loses'), run: c => { roadLose(0.5); const n = coinFor(20, c.tier); G.denarii += n; let more = ''; if (chance(0.35)) { const it = wildGear(c.tier); more = ` ${$t('road.ROAD_EVENTS.wWreck.in_a_sea_chest_you_find_itemname', { itemName: itemName(it) })}`; } return `${$t('road.ROAD_EVENTS.wWreck.your_men_go_in_and_out_of_the', { n, more })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wWreck.bury_the_sailors_loses_a_little'), run: () => { roadLose(0.2); roadMen(4); favor('temple', 4); return $t('road.ROAD_EVENTS.wWreck.you_put_eleven_men_under_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wWreck.put_up_a_flag_for_the_owners_and'), run: () => { favor('guild', 6); return $t('road.ROAD_EVENTS.wWreck.the_cargo_belonged_to_three'); } },
    ],
  },
  wNets: {
    title: $t('road.ROAD_EVENTS.wNets.a_very_full_net'), on: 'shore', make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wNets.some_fishermen_have_caught_more'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wNets.get_in_and_pull_tiring_strength'), run: () => { roadTire(7); fieldParty().forEach(g => addProg(g, 'str', 0.5)); roadHeal(0.1); roadMen(3); return $t('road.ROAD_EVENTS.wNets.it_takes_all_of_you_to_get_it_up'); } },
      { label: () => $t('road.ROAD_EVENTS.wNets.tell_them_to_let_half_of_it_go'), run: () => $t('road.ROAD_EVENTS.wNets.they_look_at_you_as_if_you_had') },
    ],
  },
  wStrangeShip: {
    title: $t('road.ROAD_EVENTS.wStrangeShip.a_ship_with_no_name'), on: 'shore', deep: 2, make: () => ({ cost: roadCost(25, 30) }),
    text: c => $t('road.ROAD_EVENTS.wStrangeShip.a_long_black_ship_is_lying_in_a', { roadDanger: roadDanger(c), sizeUp: sizeUp(c, () => roadFoes(c)) }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wStrangeShip.see_what_they_are_selling_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); const it = makeItem(pick(SLOTS), clamp(c.tier + 1, 1, 6), pick(G.roster).cls); G.armoury.push(it); return `${$t('road.ROAD_EVENTS.wStrangeShip.it_is_itemname_grade_rarity_and', { itemName: itemName(it), RARITY: RARITY[it.r] })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wStrangeShip.attack_them_while_they_are_on'), ok: canFightNow, run: c => roadFight($t('road.ROAD_EVENTS.wStrangeShip.the_crew_of_the_black_ship'), c, 'rock', 'pirates') },
      { label: () => $t('road.ROAD_EVENTS.wStrangeShip.lie_in_the_grass_count_them_and'), run: () => { favor('magistrate', 5); return $t('road.ROAD_EVENTS.wStrangeShip.you_send_a_man_back_with_the'); } },
    ],
  },
  wSwim: {
    title: $t('road.ROAD_EVENTS.wSwim.the_water_looks_good'), on: ['shore', 'river'], by: 'road', se: [1], make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wSwim.it_is_the_hottest_day_of_the'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wSwim.give_them_the_afternoon_loses_a'), run: () => { roadLose(0.2); roadTire(-16); roadMen(6); return $t('road.ROAD_EVENTS.wSwim.they_run_in_with_their_sandals'); } },
      { label: () => $t('road.ROAD_EVENTS.wSwim.tell_them_they_can_swim_when'), run: () => { roadMen(-4); return $t('road.ROAD_EVENTS.wSwim.you_can_feel_them_all_looking_at'); } },
    ],
  },

  // ---- rivers and bridges ----
  wFlood: {
    title: $t('road.ROAD_EVENTS.wFlood.the_river_is_over_its_banks'), on: 'river', by: 'road', odds: ROAD_OFTEN, se: [0, 2, 3], make: () => { const g = roadBest('agi'); return { g: g.id, p: roadOdds(g, 'agi', roadTier()), cost: roadCost(8, 7) }; },
    text: c => $t('road.ROAD_EVENTS.wFlood.it_has_rained_in_the_hills_and', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wFlood.send_name_across_with_a_rope', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); if (chance(c.p)) { evMor(g, 6); addProg(g || fieldParty()[0], 'agi', 0.6); return $t('road.ROAD_EVENTS.wFlood.he_goes_under_twice_and_comes_up'); } roadHurt(g, 0.25); roadLose(0.2); return $t('road.ROAD_EVENTS.wFlood.the_river_takes_him_half_a_mile'); } },
      { label: c => $t('road.ROAD_EVENTS.wFlood.pay_the_ferryman_for_everybody_v', { v: c.cost * 2 }), ok: c => G.denarii >= c.cost * 2, run: c => { roadPay(c.cost * 2); return $t('road.ROAD_EVENTS.wFlood.it_takes_him_all_day_he_sings_on', { v: c.cost * 2 }); } },
      { label: () => $t('road.ROAD_EVENTS.wFlood.go_upstream_to_the_next_bridge'), run: () => { roadLose(0.4); return $t('road.ROAD_EVENTS.wFlood.the_next_bridge_is_further_than'); } },
    ],
  },
  wDrowning: {
    title: $t('road.ROAD_EVENTS.wDrowning.a_boy_in_the_river'), on: 'river', near: 4, make: () => ({ g: roadBest('agi').id }),
    text: c => `${$t('road.ROAD_EVENTS.wDrowning.there_is_a_scream_from_the_bank', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wDrowning.let_name_go_in_after_him', { name: gn(c.g) }), run: c => { const g = byId(c.g); evMor(g, 12); G.fame += 4; roadMen(3); if (chance(0.3)) { roadLame(g, 1); return $t('road.ROAD_EVENTS.wDrowning.he_brings_the_boy_out_by_the', { name: gn(c.g) }); } return $t('road.ROAD_EVENTS.wDrowning.he_brings_the_boy_out_by_the_2', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wDrowning.throw_a_rope_from_the_bank'), run: () => { if (chance(0.65)) { G.fame += 2; roadMen(2); return $t('road.ROAD_EVENTS.wDrowning.he_catches_it_with_the_third'); } roadMen(-7); return $t('road.ROAD_EVENTS.wDrowning.he_does_not_catch_it_you_find'); } },
    ],
  },
  wWasherwomen: {
    title: $t('road.ROAD_EVENTS.wWasherwomen.the_washerwomen'), on: 'river', near: 4, se: [0, 1, 2], make: () => ({ g: pick(fieldParty()).id }),
    text: c => `${$t('road.ROAD_EVENTS.wWasherwomen.twenty_women_are_washing_clothes', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wWasherwomen.pay_them_8_denarii_morale_5'), ok: () => G.denarii >= 8, run: c => { roadPay(8); roadMen(5); return $t('road.ROAD_EVENTS.wWasherwomen.your_men_stand_in_the_reeds_in', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wWasherwomen.ask_them_for_news_they_will_know'), run: () => $t('road.ROAD_EVENTS.wWasherwomen.they_do_know_everything_and_they', { v: roadTold() || $t('road.ROAD_EVENTS.wWasherwomen.none_of_it_is_any_use_to_you') }) },
      { label: () => $t('road.ROAD_EVENTS.wWasherwomen.march_past_with_dignity'), run: () => $t('road.ROAD_EVENTS.wWasherwomen.you_march_past_with_dignity_they') },
    ],
  },

  // ---- open country ----
  wHerd: {
    title: $t('road.ROAD_EVENTS.wHerd.six_hundred_sheep'), on: ['meadow', 'hill', 'field'], by: 'road', odds: ROAD_OFTEN, make: () => ({ cost: roadCost(8, 4) }),
    text: () => $t('road.ROAD_EVENTS.wHerd.the_road_is_full_of_sheep_from'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wHerd.sit_down_and_wait_loses_a_little'), run: () => { roadLose(0.2); roadTire(-8); return $t('road.ROAD_EVENTS.wHerd.you_sit_on_a_wall_while_six'); } },
      { label: c => $t('road.ROAD_EVENTS.wHerd.buy_one_and_roast_it_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadLose(0.2); roadHeal(0.12); roadMen(4); return $t('road.ROAD_EVENTS.wHerd.you_have_to_wait_anyway_so_you'); } },
      { label: () => $t('road.ROAD_EVENTS.wHerd.walk_straight_through_them'), run: () => { roadTire(6); return $t('road.ROAD_EVENTS.wHerd.it_is_like_wading_through_a_warm'); } },
    ],
  },
  wHarvest: {
    title: $t('road.ROAD_EVENTS.wHarvest.rain_is_coming_and_the_corn_is'), on: 'field', near: 4, se: [1, 2], make: () => ({ pay: roadCost(14, 12) }),
    text: c => $t('road.ROAD_EVENTS.wHarvest.a_farmer_runs_across_his_field', { pay: c.pay }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wHarvest.bring_in_his_harvest_loses_the', { pay: c.pay }), run: c => { aDay(); G.denarii += c.pay; roadMen(4); fieldParty().forEach(g => addProg(g, 'str', 0.5)); return $t('road.ROAD_EVENTS.wHarvest.your_men_work_until_they_can', { pay: c.pay }); } },
      { label: () => $t('road.ROAD_EVENTS.wHarvest.do_it_and_leave_him_his_money'), run: () => { aDay(); roadMen(7); G.fame += 4; return $t('road.ROAD_EVENTS.wHarvest.you_bring_in_all_of_it_before'); } },
      { label: () => $t('road.ROAD_EVENTS.wHarvest.you_have_no_time'), run: () => $t('road.ROAD_EVENTS.wHarvest.you_have_no_time_the_rain_comes') },
    ],
  },
  wBull: {
    title: $t('road.ROAD_EVENTS.wBull.a_bull_in_the_road'), on: ['meadow', 'field'], by: 'road', near: 4, make: () => { const g = roadBest('agi'); return { g: g.id, p: roadOdds(g, 'agi', roadTier()) }; },
    text: c => `${$t('road.ROAD_EVENTS.wBull.a_bull_has_broken_its_rope_and', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBull.let_name_show_them_something', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); evTire(g, 8); if (chance(c.p)) { G.fame += 4; evMor(g, 10); addProg(g || fieldParty()[0], 'agi', 0.6); return $t('road.ROAD_EVENTS.wBull.it_goes_past_him_so_close_that', { name: gn(c.g) }); } roadHurt(g, 0.3); G.fame += 1; return $t('road.ROAD_EVENTS.wBull.the_bull_has_seen_a_cloak_before', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wBull.drive_it_into_its_field_with'), run: () => { roadTire(5); roadMen(1); return $t('road.ROAD_EVENTS.wBull.it_takes_all_of_you_with_poles'); } },
      { label: () => $t('road.ROAD_EVENTS.wBull.give_it_the_road_and_go_through'), run: () => { roadMen(-1); return $t('road.ROAD_EVENTS.wBull.you_go_through_the_ditch_the'); } },
    ],
  },
  wBreaker: {
    title: $t('road.ROAD_EVENTS.wBreaker.a_horse_that_nobody_can_ride'), on: ['meadow', 'field'], near: 4, odds: ROAD_SELDOM, make: () => { const g = roadBest('agi'); return { g: g.id, p: roadOdds(g, 'agi', roadTier()), bet: roadCost(12, 12) }; },
    text: c => $t('road.ROAD_EVENTS.wBreaker.a_horse_breeder_has_a_black', { bet: c.bet }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBreaker.bet_on_name_bet_denarii', { name: gn(c.g), bet: c.bet, roadChance: roadChance(c.p) }), ok: c => G.denarii >= c.bet, run: c => { const g = byId(c.g); if (chance(c.p)) { G.denarii += c.bet; evMor(g, 8); return $t('road.ROAD_EVENTS.wBreaker.the_breeder_counts_slower_and', { bet: c.bet }); } roadPay(c.bet); roadHurt(g, 0.12); return $t('road.ROAD_EVENTS.wBreaker.he_gets_as_far_as_seven_name', { name: gn(c.g), bet: c.bet }); } },
      { label: () => $t('road.ROAD_EVENTS.wBreaker.tell_him_that_the_saddle_is'), run: () => { favor('guild', 3); return $t('road.ROAD_EVENTS.wBreaker.he_lifts_the_saddle_and_finds'); } },
      { label: () => $t('road.ROAD_EVENTS.wBreaker.admire_the_horse_and_march_on'), run: () => $t('road.ROAD_EVENTS.wBreaker.you_admire_the_horse_it_tries_to') },
    ],
  },

  // ---- the time of year ----
  wFlora: {
    title: $t('road.ROAD_EVENTS.wFlora.the_feast_of_flora'), on: 'field', by: 'road', near: 4, se: [0], make: () => ({ g: evBest(fieldParty(), x => x.wins + Math.random()).id }),
    text: c => `${$t('road.ROAD_EVENTS.wFlora.the_next_village_is_covered_in', { name: gn(c.g) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wFlora.let_them_have_him_for_the_day'), run: c => { roadLose(0.2); roadMen(5); evMor(byId(c.g), 7); return $t('road.ROAD_EVENTS.wFlora.he_walks_through_the_village', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wFlora.let_them_all_throw_flowers_at'), run: () => { roadMen(3); return $t('road.ROAD_EVENTS.wFlora.you_march_out_of_the_village'); } },
    ],
  },
  wDryWell: {
    title: $t('road.ROAD_EVENTS.wDryWell.the_wells_are_dry'), off: ['marsh', 'water'], se: [1], make: () => ({ cost: roadCost(6, 5) }),
    text: c => $t('road.ROAD_EVENTS.wDryWell.it_has_not_rained_for_two_months', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wDryWell.pay_for_the_water_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadTire(-5); return $t('road.ROAD_EVENTS.wDryWell.you_pay_and_everybody_drinks_and'); } },
      { label: () => $t('road.ROAD_EVENTS.wDryWell.sleep_through_the_heat_and_march'), run: () => { roadLose(0.15); return $t('road.ROAD_EVENTS.wDryWell.you_lie_under_the_carts_until'); } },
      { label: () => $t('road.ROAD_EVENTS.wDryWell.march_on_to_the_next_well_very'), run: () => { roadTire(14); roadMen(-3); return $t('road.ROAD_EVENTS.wDryWell.it_is_a_long_day_nobody_talks'); } },
    ],
  },
  wVintage: {
    title: $t('road.ROAD_EVENTS.wVintage.the_grape_harvest'), on: ['field', 'hill'], by: 'road', near: 4, se: [2], make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wVintage.the_whole_valley_is_bringing_in'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wVintage.tread_grapes_until_dark_loses_a'), run: () => { roadLose(0.2); roadTire(5); roadMen(8); return $t('road.ROAD_EVENTS.wVintage.your_men_are_purple_to_the_thigh'); } },
      { label: () => $t('road.ROAD_EVENTS.wVintage.buy_a_skin_of_new_wine_6_denarii'), ok: () => G.denarii >= 6, run: () => { roadPay(6); roadMen(4); return $t('road.ROAD_EVENTS.wVintage.it_is_sweet_and_cloudy_and_much'); } },
      { label: () => $t('road.ROAD_EVENTS.wVintage.keep_them_marching_morale_3'), run: () => { roadMen(-3); return $t('road.ROAD_EVENTS.wVintage.you_keep_them_marching_the_girls'); } },
    ],
  },
  wSaturnalia: {
    title: $t('road.ROAD_EVENTS.wSaturnalia.saturnalia_on_the_road'), se: [3], make: () => ({ cost: roadCost(10, 6) }),
    text: () => $t('road.ROAD_EVENTS.wSaturnalia.it_is_saturnalia_when_slaves_sit'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wSaturnalia.put_on_an_apron_and_serve_them'), run: () => { roadLose(0.2); roadMen(11); return $t('road.ROAD_EVENTS.wSaturnalia.you_serve_them_their_porridge'); } },
      { label: c => $t('road.ROAD_EVENTS.wSaturnalia.give_everyone_a_small_present', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadMen(7); return $t('road.ROAD_EVENTS.wSaturnalia.you_find_candles_and_little_clay'); } },
      { label: () => $t('road.ROAD_EVENTS.wSaturnalia.say_that_it_is_a_day_like_any'), run: () => { roadMen(-6); return $t('road.ROAD_EVENTS.wSaturnalia.it_is_a_day_like_any_other_they'); } },
    ],
  },
  wFrozen: {
    title: $t('road.ROAD_EVENTS.wFrozen.a_man_in_the_snow'), by: 'road', se: [3], make: () => ({ rich: chance(0.4) }),
    text: () => $t('road.ROAD_EVENTS.wFrozen.what_looked_like_a_sack_beside'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wFrozen.make_a_fire_and_stay_until_he'), run: c => { roadLose(0.35); roadMen(4); G.fame += 2; if (c.rich) { const n = coinFor(14, c.tier); G.denarii += n; return `${$t('road.ROAD_EVENTS.wFrozen.by_morning_he_can_feel_his_feet', { n })}`; } return $t('road.ROAD_EVENTS.wFrozen.by_morning_he_can_feel_his_feet_2'); } },
      { label: () => $t('road.ROAD_EVENTS.wFrozen.put_him_on_a_mule_and_march_on'), run: () => { roadTire(7); if (chance(0.6)) { G.fame += 1; roadMen(2); return $t('road.ROAD_EVENTS.wFrozen.you_get_him_to_a_farm_just_in'); } roadMen(-3); return $t('road.ROAD_EVENTS.wFrozen.when_you_get_to_the_farm_he_is'); } },
      { label: () => $t('road.ROAD_EVENTS.wFrozen.take_his_cloak_he_does_not_need'), run: () => { roadMen(-8); G.denarii += 12; return $t('road.ROAD_EVENTS.wFrozen.you_sell_the_cloak_for_12'); } },
    ],
  },
  wWinterWolves: {
    title: $t('road.ROAD_EVENTS.wWinterWolves.eyes_round_the_fire'), on: ['wood', 'hill'], se: [3], make: () => ({ cost: roadCost(8, 6) }),
    text: c => $t('road.ROAD_EVENTS.wWinterWolves.the_wolves_are_hungry_this', { roadDanger: roadDanger(c), sizeUp: sizeUp(c, () => wildBeasts(c.tier)) }),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wWinterWolves.go_out_and_fight_them'), ok: canFightNow, run: c => roadFight($t('road.ROAD_EVENTS.wWinterWolves.the_hungry_wolves'), c, 'forest', 'wolves', wildBeasts(c.tier)) },
      { label: () => $t('road.ROAD_EVENTS.wWinterWolves.keep_the_fires_high_all_night'), run: () => { roadTire(13); return $t('road.ROAD_EVENTS.wWinterWolves.you_burn_everything_that_will'); } },
      { label: c => $t('road.ROAD_EVENTS.wWinterWolves.throw_them_the_salt_meat_you', { cost: c.cost }), run: c => { const n = Math.min(Math.max(0, G.denarii), c.cost); roadPay(n); return $t('road.ROAD_EVENTS.wWinterWolves.they_take_it_very_politely_and', { n }); } },
    ],
  },

  // ---- the deep country ----
  wBurntFarm: {
    title: $t('road.ROAD_EVENTS.wBurntFarm.a_farm_still_burning'), on: 'field', deep: 3, make: () => ({ cost: roadCost(10, 8) }),
    text: c => $t('road.ROAD_EVENTS.wBurntFarm.the_roof_has_fallen_in_and_it_is', { roadDanger: roadDanger(c), sizeUp: sizeUp(c, () => roadFoes(c)) }),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wBurntFarm.go_after_them'), ok: canFightNow, run: c => roadFight($t('road.ROAD_EVENTS.wBurntFarm.the_men_who_burned_the_farm'), c, 'camp', 'farm') },
      { label: () => $t('road.ROAD_EVENTS.wBurntFarm.stay_and_put_a_roof_over_them'), run: () => { aDay(); G.fame += 3; roadMen(6); return $t('road.ROAD_EVENTS.wBurntFarm.by_the_end_of_the_week_there_is'); } },
      { label: c => $t('road.ROAD_EVENTS.wBurntFarm.give_her_some_money_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadMen(2); return $t('road.ROAD_EVENTS.wBurntFarm.she_looks_at_the_money_as_if_she'); } },
      { label: () => $t('road.ROAD_EVENTS.wBurntFarm.march_on_morale_5'), run: () => { roadMen(-5); return $t('road.ROAD_EVENTS.wBurntFarm.you_march_on_the_children_watch'); } },
    ],
  },
  wGraveThieves: {
    title: $t('road.ROAD_EVENTS.wGraveThieves.men_with_spades_at_night'), on: 'hill', deep: 3, make: () => ({}),
    text: c => $t('road.ROAD_EVENTS.wGraveThieves.there_is_a_lantern_on_the_hill', { roadDanger: roadDanger(c), sizeUp: sizeUp(c, () => roadFoes(c)) }),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wGraveThieves.attack_them'), ok: canFightNow, run: c => roadFight($t('road.ROAD_EVENTS.wGraveThieves.the_grave_robbers'), c, 'ruin', 'graves') },
      { label: () => $t('road.ROAD_EVENTS.wGraveThieves.moan_loudly_in_the_dark'), run: c => { if (chance(0.6)) { const n = coinFor(10, c.tier); G.denarii += n; roadMen(5); return `${$t('road.ROAD_EVENTS.wGraveThieves.they_leave_the_lantern_the', { n })}`; } roadMen(1); return $t('road.ROAD_EVENTS.wGraveThieves.they_listen_for_a_moment_then'); } },
      { label: () => $t('road.ROAD_EVENTS.wGraveThieves.ask_for_a_share_to_say_nothing'), run: c => { const n = coinFor(18, c.tier); G.denarii += n; roadMen(-5); favor('temple', -5); return `${$t('road.ROAD_EVENTS.wGraveThieves.they_give_you_n_denarii_and_one', { n })}`; } },
    ],
  },
  wChieftain: {
    title: $t('road.ROAD_EVENTS.wChieftain.the_chief_of_the_hill_people'), on: 'hill', by: 'road', deep: 4, make: () => { const g = roadBest('str'); return { g: g.id, p: roadOdds(g, 'str', roadTier()), gift: roadCost(20, 10) }; },
    text: c => $t('road.ROAD_EVENTS.wChieftain.a_chief_with_a_grey_plait_is'),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wChieftain.let_name_wrestle_with_him', { name: gn(c.g), roadChance: roadChance(c.p) }), run: c => { const g = byId(c.g); evTire(g, 14); addProg(g || fieldParty()[0], 'str', 1); if (chance(c.p)) { const it = wildGear(c.tier); G.fame += 5; evMor(g, 10); return `${$t('road.ROAD_EVENTS.wChieftain.they_are_at_it_until_the_sun_has', { name: gn(c.g), itemName: itemName(it) })}`; } roadHurt(g, 0.2); G.fame += 1; return $t('road.ROAD_EVENTS.wChieftain.the_son_picks_him_up_and_puts', { name: gn(c.g) }); } },
      { label: c => $t('road.ROAD_EVENTS.wChieftain.give_the_chief_a_present_fit_for', { gift: c.gift }), ok: c => G.denarii >= c.gift, run: c => { roadPay(c.gift); return $t('road.ROAD_EVENTS.wChieftain.he_accepts_it_as_if_it_were_his', { roadTold: roadTold() }); } },
      { label: () => $t('road.ROAD_EVENTS.wChieftain.go_back_and_round_by_another'), run: () => { roadLose(0.5); return $t('road.ROAD_EVENTS.wChieftain.you_go_back_behind_you_eighty'); } },
    ],
  },
  wDeserters: {
    title: $t('road.ROAD_EVENTS.wDeserters.six_men_without_a_legion'), by: 'road', deep: 2, make: () => { const it = makeItem(pick(SLOTS), clamp(roadTier() + 1, 1, 6), pick(G.roster).cls); return { it, food: Math.round(buyPrice(it) * 0.45 / 5) * 5 + 5 }; },
    text: c => `${$t('road.ROAD_EVENTS.wDeserters.six_men_are_standing_at_the_edge', { itemName: itemName(c.it), RARITY: RARITY[c.it.r], food: c.food })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wDeserters.trade_with_them_food_denarii', { food: c.food }), ok: c => G.denarii >= c.food, run: c => { roadPay(c.food); G.armoury.push(c.it); return $t('road.ROAD_EVENTS.wDeserters.they_eat_it_standing_up_itemname', { itemName: itemName(c.it) }); } },
      { label: () => $t('road.ROAD_EVENTS.wDeserters.give_them_a_meal_and_take'), run: () => { roadMen(4); return $t('road.ROAD_EVENTS.wDeserters.they_try_to_give_you_the_thing', { roadTold: roadTold() }); } },
      { label: () => $t('road.ROAD_EVENTS.wDeserters.tell_the_next_guard_post_where'), run: () => { favor('magistrate', 6); roadMen(-5); return $t('road.ROAD_EVENTS.wDeserters.you_tell_the_guard_post_you_know'); } },
    ],
  },

  // ---- your own men ----
  wCountryman: {
    title: $t('road.ROAD_EVENTS.wCountryman.a_song_from_home'), by: 'road', make: () => { const g = pick(fieldParty()); return { g: g.id, cost: roadCost(8, 5) }; },
    text: c => { const g = byId(c.g); return `${$t('road.ROAD_EVENTS.wCountryman.a_trader_is_mending_his_wheel', { name: gn(c.g), v: g ? g.origin : $t('road.ROAD_EVENTS.wCountryman.his_own_country') })}`; },
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wCountryman.make_camp_here_tonight_and_let'), run: c => { roadLose(0.2); evMor(byId(c.g), 15); return $t('road.ROAD_EVENTS.wCountryman.they_talk_until_the_fire_is_out', { name: gn(c.g) }); } },
      { label: c => $t('road.ROAD_EVENTS.wCountryman.buy_name_something_from_home', { name: gn(c.g), cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); evMor(byId(c.g), 10); return $t('road.ROAD_EVENTS.wCountryman.it_is_only_a_wooden_spoon_with_a', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wCountryman.tell_him_to_keep_up_his_morale_7'), run: c => { evMor(byId(c.g), -7); return $t('road.ROAD_EVENTS.wCountryman.he_keeps_up_he_hums_for_a_mile'); } },
    ],
  },
  wSitDown: {
    title: $t('road.ROAD_EVENTS.wSitDown.your_men_sit_down'), odds: ROAD_OFTEN, when: () => fieldParty().reduce((n, g) => n + g.morale, 0) / fieldParty().length < 50, make: () => ({ g: evBest(fieldParty(), x => -x.morale).id, cost: roadCost(12, 8) }),
    text: c => `${$t('road.ROAD_EVENTS.wSitDown.your_men_have_sat_down_in_the', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wSitDown.sit_down_with_them_and_tell_them'), run: () => { roadLose(0.15); if (chance(0.75)) { roadMen(10); return $t('road.ROAD_EVENTS.wSitDown.you_sit_down_in_the_road_and'); } roadMen(3); return $t('road.ROAD_EVENTS.wSitDown.you_sit_down_in_the_road_and_2'); } },
      { label: c => $t('road.ROAD_EVENTS.wSitDown.open_the_good_wine_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadMen(9); return $t('road.ROAD_EVENTS.wSitDown.it_is_not_an_answer_and'); } },
      { label: c => $t('road.ROAD_EVENTS.wSitDown.take_away_name_s_supper_as_an', { name: gn(c.g) }), run: c => { evMor(byId(c.g), -10); if (chance(0.5)) return $t('road.ROAD_EVENTS.wSitDown.they_get_up_name_does_not_say', { name: gn(c.g) }); roadMen(-5); return $t('road.ROAD_EVENTS.wSitDown.they_get_up_and_that_night_they'); } },
    ],
  },
  wBlisters: {
    title: $t('road.ROAD_EVENTS.wBlisters.worn_out_sandals'), odds: ROAD_OFTEN, when: () => fieldParty().reduce((n, g) => n + g.fatigue, 0) / fieldParty().length > 40, make: () => ({ cost: roadCost(10, 6) }),
    text: c => $t('road.ROAD_EVENTS.wBlisters.your_men_are_leaving_red', { cost: c.cost }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wBlisters.have_them_all_mended_cost', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); roadTire(-16); return $t('road.ROAD_EVENTS.wBlisters.he_works_all_night_with_his'); } },
      { label: () => $t('road.ROAD_EVENTS.wBlisters.rest_for_a_day_with_their_feet'), run: () => { roadLose(0.2); roadTire(-12); return $t('road.ROAD_EVENTS.wBlisters.they_sit_in_a_row_with_their'); } },
      { label: () => $t('road.ROAD_EVENTS.wBlisters.tell_them_about_hannibal_and_the'), run: () => { if (chance(0.5)) { roadMen(3); return $t('road.ROAD_EVENTS.wBlisters.you_tell_it_well_and_by_the_end'); } roadMen(-3); return $t('road.ROAD_EVENTS.wBlisters.one_of_them_asks_what_happened'); } },
    ],
  },
  wLedge: {
    title: $t('road.ROAD_EVENTS.wLedge.a_hand_on_a_wet_rope'), on: 'hill', when: () => !!roadPair(null), make: () => { const [a, b] = roadPair(null) || fieldParty(); return { a: a.id, b: (b || a).id }; },
    text: c => `${$t('road.ROAD_EVENTS.wLedge.the_path_is_wet_and_name_goes', { name: gn(c.a), name2: gn(c.b), name3: gn(c.b) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wLedge.leave_the_two_of_them_to_talk'), run: c => { const a = byId(c.a), b = byId(c.b); evMor(a, 6); evMor(b, 6); if (a && b && a !== b && makeBond(a, b, 'friend')) return `${$t('road.ROAD_EVENTS.wLedge.that_night_they_share_one', { name: a.name, name2: b.name })}`; return $t('road.ROAD_EVENTS.wLedge.they_do_not_talk_about_it_but'); } },
      { label: c => $t('road.ROAD_EVENTS.wLedge.praise_name_in_front_of', { name: gn(c.b) }), run: c => { evMor(byId(c.b), 12); G.fame += 1; return $t('road.ROAD_EVENTS.wLedge.name_says_that_anybody_would', { name: gn(c.b) }); } },
    ],
  },
  wOldQuarrel: {
    title: $t('road.ROAD_EVENTS.wOldQuarrel.an_old_quarrel_and_a_long_road'), when: () => !!roadPair('rival'), make: () => { const [a, b] = roadPair('rival') || fieldParty(); return { a: a.id, b: (b || a).id }; },
    text: c => `${$t('road.ROAD_EVENTS.wOldQuarrel.name_and_name2_have_hated_each', { name: gn(c.a), name2: gn(c.b) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wOldQuarrel.tie_their_packs_together_and'), run: c => { const a = byId(c.a), b = byId(c.b), bond = a && b && bondBetween(a, b); if (bond && chance(0.5)) { bond.type = 'friend'; addStory(a, $t('road.ROAD_EVENTS.wOldQuarrel.made_his_peace_with_name_on_the', { name: b.name })); addStory(b, $t('road.ROAD_EVENTS.wOldQuarrel.made_his_peace_with_name_on_the', { name: a.name })); evMor(a, 6); evMor(b, 6); return `${$t('road.ROAD_EVENTS.wOldQuarrel.for_the_first_mile_they_pull_in', { name: a.name, name2: b.name })}`; } evMor(a, -4); evMor(b, -4); return $t('road.ROAD_EVENTS.wOldQuarrel.they_get_to_camp_an_hour_after'); } },
      { label: () => $t('road.ROAD_EVENTS.wOldQuarrel.let_them_fight_it_out_with_fists'), run: c => { const a = byId(c.a), b = byId(c.b), w = a && b && evPower(b) + rint(-8, 8) > evPower(a) ? b : a, l = w === a ? b : a; roadHurt(a, 0.1); roadHurt(b, 0.1); addProg(w || fieldParty()[0], 'str', 0.8); evMor(w, 7); evMor(l, -5); return $t('road.ROAD_EVENTS.wOldQuarrel.everybody_else_sits_down_to', { v: w ? w.name : $t('road.ROAD_EVENTS.wOldQuarrel.the_bigger_man') }); } },
      { label: () => $t('road.ROAD_EVENTS.wOldQuarrel.put_one_of_them_at_the_front_and'), run: () => $t('road.ROAD_EVENTS.wOldQuarrel.you_put_half_a_mile_between_them') },
    ],
  },
  wNovice: {
    title: $t('road.ROAD_EVENTS.wNovice.the_youngest_man_has_a_question'), when: () => fieldParty().length >= 2 && fieldParty().some(g => g.wins >= 5) && fieldParty().some(g => g.wins <= 1), make: () => { const F = fieldParty(), a = evBest(F, g => -g.wins), b = evBest(F.filter(g => g !== a), g => g.wins) || a; return { a: a.id, b: b.id }; },
    text: c => `${$t('road.ROAD_EVENTS.wNovice.name_has_been_walking_next_to', { name: gn(c.a), name2: gn(c.b) })}`,
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wNovice.give_name_the_evening_off_to', { name: gn(c.b) }), run: c => { const a = byId(c.a); if (a) { addProg(a, 'skl', 1.2); evMor(a, 8); } evMor(byId(c.b), 4); return $t('road.ROAD_EVENTS.wNovice.name_does_not_say_much_but_he', { name: gn(c.b), name2: gn(c.a), name3: gn(c.b) }); } },
      { label: () => $t('road.ROAD_EVENTS.wNovice.answer_him_yourself'), run: c => { if (chance(0.5)) { evMor(byId(c.a), 6); return $t('road.ROAD_EVENTS.wNovice.you_tell_him_that_everybody_is'); } evMor(byId(c.a), -4); return $t('road.ROAD_EVENTS.wNovice.you_tell_him_that_it_is_all_over'); } },
    ],
  },
  wCantKeepUp: {
    title: $t('road.ROAD_EVENTS.wCantKeepUp.one_man_cannot_keep_up'), odds: ROAD_OFTEN, when: () => home().some(g => g.injury > 0), make: () => ({ g: evBest(home(), x => x.injury).id, cost: roadCost(8, 6) }),
    text: c => `${$t('road.ROAD_EVENTS.wCantKeepUp.name_has_been_falling_further', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wCantKeepUp.carry_him_in_turns_tiring_his'), run: c => { roadTire(7); roadMen(3); evMor(byId(c.g), 7); return $t('road.ROAD_EVENTS.wCantKeepUp.they_carry_him_for_the_rest_of', { name: gn(c.g) }); } },
      { label: c => $t('road.ROAD_EVENTS.wCantKeepUp.hire_a_cart_for_him_cost_denarii', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { const g = byId(c.g); roadPay(c.cost); if (g && g.injury > 1) g.injury -= 1; else if (g) { g.hp = Math.min(maxHp(g), g.hp + maxHp(g) * 0.3); } return $t('road.ROAD_EVENTS.wCantKeepUp.he_lies_in_the_straw_and_is', { v: g && g.injury > 0 ? $t('road.ROAD_EVENTS.wCantKeepUp.he_will_be_on_his_feet_sooner') : '' }); } },
      { label: () => $t('road.ROAD_EVENTS.wCantKeepUp.tell_him_that_he_can_keep_up_or'), run: c => { evMor(byId(c.g), -14); return $t('road.ROAD_EVENTS.wCantKeepUp.he_keeps_up_you_do_not_look'); } },
    ],
  },

  // ---- the town and its powers, met out here ----
  wInn: {
    title: $t('road.ROAD_EVENTS.wInn.an_inn_that_knows_your_name'), by: 'road', near: 4, odds: ROAD_SELDOM, when: () => G.fame >= 150, make: () => ({ g: evBest(fieldParty(), x => x.fame || 0).id, cost: roadCost(12, 6) }),
    text: c => `${$t('road.ROAD_EVENTS.wInn.the_wall_of_the_inn_is_painted', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wInn.let_him_give_you_all_beds_for'), run: () => { roadLose(0.15); roadTire(-14); roadHeal(0.08); return $t('road.ROAD_EVENTS.wInn.he_will_not_take_any_money_he'); } },
      { label: c => $t('road.ROAD_EVENTS.wInn.pay_for_wine_for_the_whole_room', { cost: c.cost }), ok: c => G.denarii >= c.cost, run: c => { roadPay(c.cost); G.fame += 5; return $t('road.ROAD_EVENTS.wInn.by_midnight_there_are_people_in'); } },
      { label: c => $t('road.ROAD_EVENTS.wInn.have_name_stand_next_to_his', { name: gn(c.g) }), run: c => { evMor(byId(c.g), 6); G.fame += 1; return $t('road.ROAD_EVENTS.wInn.the_innkeeper_looks_from_one_to'); } },
    ],
  },
  wHuntParty: {
    title: $t('road.ROAD_EVENTS.wHuntParty.the_magistrate_goes_hunting'), on: ['wood', 'hill', 'meadow'], odds: ROAD_SELDOM, speaks: 'patron:magistrate', when: () => G.patrons.magistrate >= 25, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wHuntParty.there_are_horns_and_a_great_many'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wHuntParty.drive_the_game_for_him_loses_a'), run: () => { roadLose(0.2); roadTire(8); favor('magistrate', 8); return $t('road.ROAD_EVENTS.wHuntParty.your_men_walk_through_the_bushes'); } },
      { label: () => $t('road.ROAD_EVENTS.wHuntParty.tell_him_where_the_game_really'), run: () => { if (chance(0.6)) { favor('magistrate', 5); return $t('road.ROAD_EVENTS.wHuntParty.you_point_and_by_pure_good_luck'); } favor('magistrate', -3); return $t('road.ROAD_EVENTS.wHuntParty.you_point_and_he_goes_there_and'); } },
      { label: () => $t('road.ROAD_EVENTS.wHuntParty.let_him_win_a_race_against_one'), run: () => { roadMen(-2); favor('magistrate', 4); return $t('road.ROAD_EVENTS.wHuntParty.it_takes_a_great_deal_of_skill'); } },
    ],
  },
  wGoddess: {
    title: $t('road.ROAD_EVENTS.wGoddess.the_goddess_has_no_mule'), by: 'road', near: 4, odds: ROAD_SELDOM, speaks: 'patron:temple', make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wGoddess.the_priests_of_nemesis_are'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wGoddess.have_your_men_carry_her_to_the'), run: () => { roadTire(10); favor('temple', 8); roadMen(3); return $t('road.ROAD_EVENTS.wGoddess.eight_gladiators_carry_the'); } },
      { label: () => $t('road.ROAD_EVENTS.wGoddess.give_them_one_of_your_mules_25'), ok: () => G.denarii >= 25, run: () => { roadPay(25); favor('temple', 6); return $t('road.ROAD_EVENTS.wGoddess.the_new_mule_does_not_know_that'); } },
      { label: () => $t('road.ROAD_EVENTS.wGoddess.bow_to_her_and_go_round_temple'), run: () => { favor('temple', -2); return $t('road.ROAD_EVENTS.wGoddess.you_bow_and_go_round_you_can'); } },
    ],
  },
  wGuildMan: {
    title: $t('road.ROAD_EVENTS.wGuildMan.a_merchant_without_a_guard'), by: 'road', speaks: 'patron:guild', deep: 2, make: () => ({ pay: roadCost(12, 11) }),
    text: c => $t('road.ROAD_EVENTS.wGuildMan.a_merchant_of_the_grain_guild', { pay: c.pay }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wGuildMan.take_him_along_pay_denarii_you', { pay: c.pay }), run: c => { if (chance(0.3) && canFightNow()) { G.denarii += c.pay; return roadFight($t('road.ROAD_EVENTS.wGuildMan.the_merchants_old_guards'), c, 'camp', 'guard'); } G.denarii += c.pay; favor('guild', 2); return $t('road.ROAD_EVENTS.wGuildMan.he_talks_about_the_price_of', { pay: c.pay }); } },
      { label: () => $t('road.ROAD_EVENTS.wGuildMan.take_him_along_for_nothing_guild'), run: () => { favor('guild', 7); return $t('road.ROAD_EVENTS.wGuildMan.he_is_so_surprised_that_he_stops'); } },
      { label: () => $t('road.ROAD_EVENTS.wGuildMan.tell_him_that_it_is_quite_safe'), run: () => $t('road.ROAD_EVENTS.wGuildMan.you_tell_him_that_it_is_quite') },
    ],
  },

  // ---- what you did comes back to you: each of these four is told in two parts, weeks apart ----
  wRunaway: {
    title: $t('road.ROAD_EVENTS.wRunaway.a_runaway_in_the_baggage'), when: () => !roadPast().kept.runaway, make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wRunaway.there_is_a_boy_of_about_fourteen'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wRunaway.file_off_the_collar_and_give_him'), run: () => { roadKeep('runaway'); roadMen(7); favor('magistrate', -2); return $t('road.ROAD_EVENTS.wRunaway.it_takes_most_of_the_night_to'); } },
      { label: () => $t('road.ROAD_EVENTS.wRunaway.take_him_back_to_his_master_30'), run: () => { G.denarii += 30; roadMen(-9); return $t('road.ROAD_EVENTS.wRunaway.you_are_paid_30_denarii_and_he'); } },
      { label: () => $t('road.ROAD_EVENTS.wRunaway.say_that_you_did_not_see_him'), run: () => $t('road.ROAD_EVENTS.wRunaway.you_put_the_tent_back_over_him') },
    ],
  },
  wRunawayBack: {
    title: $t('road.ROAD_EVENTS.wRunawayBack.somebody_remembers_your_name'), by: 'road', after: ['runaway', 10], make: () => ({}),
    text: () => $t('road.ROAD_EVENTS.wRunawayBack.a_young_man_steps_out_into_the'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wRunawayBack.eat_with_them_loses_a_little'), run: () => { roadLose(0.2); roadHeal(0.2); roadTire(-12); roadMen(8); return $t('road.ROAD_EVENTS.wRunawayBack.they_have_cooked_everything_that'); } },
      { label: () => $t('road.ROAD_EVENTS.wRunawayBack.ask_him_what_he_knows_about_this'), run: () => { const a = roadTold(), b = a && roadTold(); roadMen(4); return $t('road.ROAD_EVENTS.wRunawayBack.a_man_who_has_had_to_hide_knows', { a, b }); } },
    ],
  },
  wSeedCorn: {
    title: $t('road.ROAD_EVENTS.wSeedCorn.a_farmer_who_needs_seed'), on: 'field', near: 4, se: [0, 3], when: () => !roadPast().kept.seed, make: () => ({ loan: roadCost(25, 10) }),
    text: c => $t('road.ROAD_EVENTS.wSeedCorn.a_farmer_has_eaten_his_seed_corn', { loan: c.loan }),
    opts: [
      { label: c => $t('road.ROAD_EVENTS.wSeedCorn.shake_his_hand_and_lend_it_to', { loan: c.loan }), ok: c => G.denarii >= c.loan, run: c => { roadPay(c.loan); roadPast().kept.seedLoan = c.loan; roadKeep('seed'); roadMen(3); return $t('road.ROAD_EVENTS.wSeedCorn.he_holds_your_hand_for_rather_a'); } },
      { label: () => $t('road.ROAD_EVENTS.wSeedCorn.give_him_ten_denarii_and_wish'), ok: () => G.denarii >= 10, run: () => { roadPay(10); roadMen(2); return $t('road.ROAD_EVENTS.wSeedCorn.it_will_buy_a_few_sacks_he'); } },
      { label: () => $t('road.ROAD_EVENTS.wSeedCorn.you_are_not_a_bank'), run: () => $t('road.ROAD_EVENTS.wSeedCorn.you_are_not_a_bank_he_says_that') },
    ],
  },
  wSeedPaid: {
    title: $t('road.ROAD_EVENTS.wSeedPaid.the_farmer_who_shook_your_hand'), by: 'road', after: ['seed', 20], make: () => ({ loan: roadPast().kept.seedLoan || 40, good: chance(0.8) }),
    text: c => c.good ? $t('road.ROAD_EVENTS.wSeedPaid.you_know_the_face_but_not_the') : $t('road.ROAD_EVENTS.wSeedPaid.you_know_the_face_it_is_the'),
    opts: [
      { label: c => c.good ? $t('road.ROAD_EVENTS.wSeedPaid.take_what_he_owes_you_and_what', { v: Math.round(c.loan * 1.6) }) : $t('road.ROAD_EVENTS.wSeedPaid.take_what_he_has_v_denarii', { v: Math.round(c.loan * 0.4) }), run: c => { const n = Math.round(c.loan * (c.good ? 1.6 : 0.4)); G.denarii += n; if (c.good) { roadMen(3); return $t('road.ROAD_EVENTS.wSeedPaid.he_counts_n_denarii_into_your', { n }); } roadMen(-2); return $t('road.ROAD_EVENTS.wSeedPaid.he_gives_you_n_denarii_and_it_is', { n }); } },
      { label: () => $t('road.ROAD_EVENTS.wSeedPaid.tell_him_to_keep_it_morale_6'), run: () => { roadMen(6); G.fame += 5; return $t('road.ROAD_EVENTS.wSeedPaid.he_opens_and_shuts_his_mouth'); } },
    ],
  },
  wPup: {
    title: $t('road.ROAD_EVENTS.wPup.something_is_following_you'), when: () => !roadPast().kept.pup, make: () => ({ g: evBest(fieldParty(), x => evPower(x)).id }),
    text: c => `${$t('road.ROAD_EVENTS.wPup.a_puppy_has_been_following_you', { name: gn(c.g) })}`,
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wPup.say_that_it_can_come_morale_4'), run: c => { roadKeep('pup'); roadMen(4); evMor(byId(c.g), 8); return $t('road.ROAD_EVENTS.wPup.name_says_that_he_does_not_care', { name: gn(c.g) }); } },
      { label: () => $t('road.ROAD_EVENTS.wPup.find_it_a_home_at_the_next_farm'), run: () => { roadMen(1); return $t('road.ROAD_EVENTS.wPup.the_farmers_children_take_it_all'); } },
      { label: () => $t('road.ROAD_EVENTS.wPup.chase_it_away_morale_5'), run: c => { roadMen(-5); evMor(byId(c.g), -5); return $t('road.ROAD_EVENTS.wPup.it_thinks_that_this_is_a_game', { name: gn(c.g) }); } },
    ],
  },
  wPupBarks: {
    title: $t('road.ROAD_EVENTS.wPupBarks.the_dog_hears_something'), after: ['pup', 14], make: () => ({}),
    text: c => $t('road.ROAD_EVENTS.wPupBarks.it_has_grown_into_its_feet', { sizeUp: sizeUp(c, () => wildMen(c.tier, Math.max(2, wildCount(c.tier) - 3))), roadDanger: roadDanger(c) }),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wPupBarks.let_them_come_and_be_ready_for'), ok: canFightNow, run: c => roadFight($t('road.ROAD_EVENTS.wPupBarks.the_men_in_the_dark'), c, 'camp', 'dog', wildMen(c.tier, Math.max(2, wildCount(c.tier) - 3))) },
      { label: () => $t('road.ROAD_EVENTS.wPupBarks.bang_on_your_shields_and_shout'), run: () => { roadMen(5); return $t('road.ROAD_EVENTS.wPupBarks.there_is_a_great_noise_of'); } },
    ],
  },
  wRobberHurt: {
    title: $t('road.ROAD_EVENTS.wRobberHurt.an_outlaw_in_the_ditch'), by: 'road', deep: 2, when: () => !roadPast().kept.robber, make: () => ({ pay: roadCost(15, 5) }),
    text: () => $t('road.ROAD_EVENTS.wRobberHurt.a_man_is_lying_in_the_ditch_with'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wRobberHurt.take_out_the_arrow_and_bind_it'), run: () => { roadLose(0.12); roadKeep('robber'); return $t('road.ROAD_EVENTS.wRobberHurt.he_does_not_make_a_sound_until'); } },
      { label: c => $t('road.ROAD_EVENTS.wRobberHurt.hand_him_to_the_magistrate_pay', { pay: c.pay }), run: c => { G.denarii += c.pay; favor('magistrate', 4); return $t('road.ROAD_EVENTS.wRobberHurt.you_put_him_on_a_mule_and_hand', { pay: c.pay }); } },
      { label: () => $t('road.ROAD_EVENTS.wRobberHurt.leave_him_where_he_is_morale_2'), run: () => { roadMen(-2); return $t('road.ROAD_EVENTS.wRobberHurt.you_leave_him_there_when_you'); } },
    ],
  },
  wRedScarf: {
    title: $t('road.ROAD_EVENTS.wRedScarf.the_men_with_red_scarves'), by: 'road', deep: 2, after: ['robber', 8], make: () => ({}),
    text: c => $t('road.ROAD_EVENTS.wRedScarf.there_are_men_on_both_sides_of'),
    opts: [
      { label: () => $t('road.ROAD_EVENTS.wRedScarf.ask_what_they_have_to_sell'), run: c => { const it = wildGear(c.tier); return `${$t('road.ROAD_EVENTS.wRedScarf.he_will_not_sell_you_anything_he', { itemName: itemName(it) })}`; } },
      { label: () => $t('road.ROAD_EVENTS.wRedScarf.ask_them_to_leave_this_road'), run: () => { const p = roadBand('patrol'); if (p) G.field.packs = G.field.packs.filter(x => x !== p); favor('guild', 6); return $t('road.ROAD_EVENTS.wRedScarf.he_thinks_about_it_and_shrugs_v', { v: p ? $t('road.ROAD_EVENTS.wRedScarf.by_the_next_morning_there_is_one') : '' }); } },
      { label: () => $t('road.ROAD_EVENTS.wRedScarf.ask_one_of_them_if_he_would'), ok: () => G.roster.length < capacity(), run: c => { const g = makeGladiator(WILD_RECRUIT[c.tier - 1]); roadJoin(g, 70, $t('road.ROAD_EVENTS.wRedScarf.used_to_wear_a_red_scarf_and_rob')); return `${$t('road.ROAD_EVENTS.wRedScarf.they_all_laugh_except_for_one', { name: g.name, origin: g.origin, name2: CLASSES[g.cls].name })}`; } },
    ],
  },
};
// Every event of the road is given what the rest of the game asks of an event: whether it can happen (roadFits), and
// how dangerous the country is where it does. One that comes of an earlier one is told once, and that is then forgotten.
for (const E of Object.values(ROAD_EVENTS)) {
  const make = E.make, own = E.can;
  E.can = () => roadFits(E) && (!own || own());
  E.make = () => Object.assign({ tier: roadTier() }, make());
  if (E.after) { E.ahead = true; E.odds = ROAD_OFTEN * 4; }
  if (E.after) for (const o of E.opts) { const run = o.run; o.run = c => { const said = run(c); delete roadPast().kept[E.after[0]]; return said; }; }
}
addEvents(ROAD_EVENTS, { auto: true, wild: true });

// What stops the column on the road, or null where nothing may just now. A thing that has happened does not happen again
// for ROAD_REST weeks, and not before everything else that may happen where the column is has happened too: they go in
// rounds. Of those whose turn it is, the likelier come sooner (odds). A thing met in a country seldom walked is counted
// with the round the rest are in, or it would come again and again until it had caught up with them. Two kinds do not
// wait for a round, being a matter of their own each time (ahead): the end of something begun earlier, and a man with
// something on his mind, alone by the fire.
const ROAD_REST = 10, ROAD_ALL = Object.keys(ROAD_EVENTS).concat('wFireside');
function roadEventId() {
  const met = roadPast().met, round = id => met[id] ? met[id].n : 0;
  const fit = ROAD_ALL.filter(id => EVENTS[id].can()), may = fit.filter(id => !met[id] || G.day - met[id].d >= ROAD_REST);
  const waits = may.filter(id => !EVENTS[id].ahead), now = Math.min(...waits.map(round)), due = may.filter(id => EVENTS[id].ahead || round(id) === now);
  if (!due.length) return null;
  const odds = id => EVENTS[id].odds || ROAD_ODDS;
  let r = Math.random() * due.reduce((s, id) => s + odds(id), 0);
  const id = due.find(x => (r -= odds(x)) < 0) || due[due.length - 1];
  met[id] = { d: G.day, n: EVENTS[id].ahead ? 0 : Math.max(now + 1, ...fit.map(round)) };
  return id;
}
