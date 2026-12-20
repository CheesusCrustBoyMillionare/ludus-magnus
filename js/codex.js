'use strict';
// The encyclopedia: a page for everything the game has a name for (a skill, a way of fighting, an ability, a trait, a
// grade of steel, a building, a festival, a beast, a patron, a rival house, a contract, a kind of place), written out
// of the game's own tables, so that a page cannot say other than the rules do. This script is the pages only, as
// words: the window that shows them, their pictures and the search are in main.js (codexModal).
//
// An entry: id (its own name, which a link to it carries), sec (the section it is filed in, CODEX_SECTIONS), group
// (the heading it stands under in that section's list), name, tag (a few words on what kind of thing it is), pic (what
// is painted beside it, if anything: main.js paints it), html (the page) and words (all it says, in small letters, for
// the search). Nothing here needs a page, so the tests read every entry in Node.

const CODEX_SECTIONS = [['trade', $t('codex.CODEX_SECTIONS.the_trade')], ['styles', $t('codex.CODEX_SECTIONS.fighting_styles')], ['abil', $t('codex.CODEX_SECTIONS.abilities')], ['traits', $t('codex.CODEX_SECTIONS.traits')], ['gear', $t('codex.CODEX_SECTIONS.gear')],
  ['school', $t('codex.CODEX_SECTIONS.the_school')], ['arena', $t('codex.CODEX_SECTIONS.the_arena')], ['town', $t('codex.CODEX_SECTIONS.the_town')], ['prov', $t('codex.CODEX_SECTIONS.the_province')], ['house', $t('codex.CODEX_SECTIONS.the_house')]];

// A link to another page: a button, which the window answers (codexgo, main.js).
const codexLink = (id, label) => `<button class="clink" data-act="codexgo" data-v="${id}">${label}</button>`;
// A table of two columns: what, and how much.
const codexRows = rows => { const r = rows.filter(Boolean); return r.length ? `<table class="ctab">${r.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>` : ''; };
const codexNum = v => String(+(+v).toFixed(2));

// What an ability does, in numbers: a line for each thing its effect names (the list is at the top of abilities.js).
function codexFx(x) {
  const out = [], b = x.buff;
  if (x.mult) out.push(x.n ? $t('codex.codexFx.n_blows_each_at_pc_of_his_usual', { n: x.n, pc: pc(x.mult) }) : $t('codex.codexFx.a_blow_at_pc_of_his_usual_damage', { pc: pc(x.mult) }));
  if (x.lunge) out.push($t('codex.codexFx.he_comes_from_far_off_to_do_it'));
  if (x.back) out.push($t('codex.codexFx.he_steps_away_first'));
  if (x.aoe) out.push($t('codex.codexFx.strikes_every_foe_close_by_his'));
  if (x.stun) out.push($t('codex.codexFx.stuns_for_codexnum_seconds', { codexNum: codexNum(x.stun) }));
  if (x.kb) out.push($t('codex.codexFx.throws_the_foe_back'));
  if (x.net) out.push($t('codex.codexFx.snares_the_foe_for_codexnum', { codexNum: codexNum(x.net) }));
  if (x.bleed) out.push($t('codex.codexFx.opens_a_vein_the_foe_bleeds'));
  if (x.ham) out.push($t('codex.codexFx.cuts_the_leg_the_foe_is'));
  if (x.weak) out.push($t('codex.codexFx.the_foe_hits_pc_softer_for', { pc: pc(x.weak.amt), codexNum: codexNum(x.weak.t) }));
  if (x.expose) out.push($t('codex.codexFx.leaves_the_foe_exposed_for', { codexNum: codexNum(x.expose) }));
  if (x.pierce) out.push($t('codex.codexFx.ignores_armour'));
  if (x.unblockable) out.push($t('codex.codexFx.cannot_be_blocked'));
  if (x.nodge) out.push($t('codex.codexFx.cannot_be_dodged_and_does_not'));
  if (x.crit) out.push($t('codex.codexFx.always_a_critical_hit'));
  if (x.exec) out.push($t('codex.codexFx.codexnum_times_as_hard_on_a_foe', { codexNum: codexNum(x.exec) }));
  if (x.vs) for (const s in x.vs) out.push($t('codex.codexFx.codexnum_times_as_hard_on_a_foe_2', { codexNum: codexNum(x.vs[s]), VS_NAMES: VS_NAMES[s] }));
  if (x.heal) out.push($t('codex.codexFx.gives_him_back_pc_of_his_health', { pc: pc(x.heal) }));
  if (x.cleanse) out.push($t('codex.codexFx.shakes_off_bleeding_nets_and'));
  if (b) {
    const parts = [];
    if (b.dodge) parts.push($t('codex.codexFx.dodges_pc_more', { pc: pc(b.dodge) }));
    if (b.block) parts.push($t('codex.codexFx.blocks_pc_more', { pc: pc(b.block) }));
    if (b.dr) parts.push($t('codex.codexFx.takes_pc_less_damage', { pc: pc(b.dr) }));
    if (b.dmg) parts.push($t('codex.codexFx.hits_pc_harder', { pc: pc(b.dmg) }));
    if (b.haste) parts.push($t('codex.codexFx.strikes_pc_faster', { pc: pc(1 - b.haste) }));
    out.push($t('codex.codexFx.for_codexnum_seconds_he_join', { codexNum: codexNum(b.t), join: parts.join(', ') }));
  }
  return out;
}

// What a point of a skill is worth on the sand: the same man is made twice, the second with five more of it, and
// what differs is shared out over the five. So the page says what the fight will do, whatever the fight is changed to.
function codexSkillGain(s) {
  try {
    const man = () => ({ id: 0, name: '', cls: 'murmillo', stats: { str: 8, agi: 8, skl: 8 }, traits: [], hp: 1, fatigue: 0, morale: 60, injury: 0, weapon: 0, armor: 0, gear: null });
    const a = man(), b = man(); b.stats[s] += 5;
    const A = makeFighter(a, 0, 0, 1), B = makeFighter(b, 0, 0, 1), out = [], d = k => (B[k] - A[k]) / 5, some = v => Math.abs(v) > 1e-6;
    if (some(d('dmg'))) out.push($t('codex.codexSkillGain.codexnum_more_damage_on_every', { codexNum: codexNum(d('dmg')) }));
    if (some(d('atkTime'))) out.push($t('codex.codexSkillGain.his_blows_come_tofixed_sooner', { toFixed: (-d('atkTime') / A.atkTime * 100).toFixed(1) }));
    if (some(d('dodge'))) out.push($t('codex.codexSkillGain.tofixed_more_dodge', { toFixed: (d('dodge') * 100).toFixed(2) }));
    if (some(d('block'))) out.push($t('codex.codexSkillGain.tofixed_more_block_behind_a', { toFixed: (d('block') * 100).toFixed(2) }));
    if (some(d('acc'))) out.push($t('codex.codexSkillGain.tofixed_more_of_his_blows_land', { toFixed: (d('acc') * 100).toFixed(2) }));
    if (some(d('crit'))) out.push($t('codex.codexSkillGain.tofixed_more_critical_hits', { toFixed: (d('crit') * 100).toFixed(2) }));
    if (s === 'str') out.push($t('codex.codexSkillGain.codexhealth_more_health_as_a', { codexHealth: codexHealth() }));
    return out;
  } catch (e) { return []; }
}

// The health a point of any skill is worth: two men twenty points apart, so that the rounding of a man's health is lost.
function codexHealth() {
  const man = n => ({ cls: 'murmillo', stats: { str: n, agi: 2, skl: 2 }, traits: [] });
  return ((maxHp(man(22)) - maxHp(man(2))) / 20).toFixed(1);
}

// The states a man can be put in on the sand: its mark (drawMark, combat.js), its name, what it does to him, and which
// abilities leave a man so. (Reeling has no mark of its own; an arm is wounded by a blow and by no ability.)
const CODEX_STATES = [
  ['bleed', $t('codex.CODEX_STATES.bleeding'), $t('codex.CODEX_STATES.loses_health_as_he_fights'), x => !!x.bleed, $t('codex.CODEX_STATES.a_thrust_from_the_man_you_fight')],
  ['ham', $t('codex.CODEX_STATES.hamstrung'), $t('codex.CODEX_STATES.slowed_and_dodges_half_as_well'), x => !!x.ham, $t('codex.CODEX_STATES.a_low_cut_from_the_man_you_fight')],
  ['arm', $t('codex.CODEX_STATES.arm_wounded'), $t('codex.CODEX_STATES.hits_softer'), null, $t('codex.CODEX_STATES.a_rising_cut_from_the_man_you')],
  ['net', $t('codex.CODEX_STATES.netted'), $t('codex.CODEX_STATES.cannot_dodge_or_block'), x => !!x.net, ''],
  ['stun', $t('codex.CODEX_STATES.stunned'), $t('codex.CODEX_STATES.cannot_act'), x => !!x.stun, $t('codex.CODEX_STATES.an_overhead_blow_from_the_man')],
  ['reel', $t('codex.CODEX_STATES.reeling'), '', x => leavesIn(x).reel, ''],
  ['weak', $t('codex.CODEX_STATES.weakened'), $t('codex.CODEX_STATES.hits_softer_for_a_time'), x => !!x.weak, $t('codex.CODEX_STATES.a_cut_to_the_body_from_the_man')],
  ['open', $t('codex.CODEX_STATES.exposed'), $t('codex.CODEX_STATES.every_blow_on_him_lands_harder'), x => !!x.expose, $t('codex.CODEX_STATES.a_backhand_from_the_man_you')],
  ['buff', $t('codex.CODEX_STATES.roused'), $t('codex.CODEX_STATES.guarding_hasty_or_in_a_fury_an'), x => !!x.buff, ''],
];

function codexEntries() {
  const out = [], link = codexLink, rows = codexRows, p = t => `<p>${t}</p>`, h = t => `<h4>${t}</h4>`;
  const add = (sec, group, id, name, tag, html, pic) => out.push({ id, sec, group, name, tag, html, pic: pic || null });
  const classes = Object.keys(CLASSES), abilsOf = k => STATS.flatMap(s => ABILITIES[k][s]);
  const abLink = a => link('abil.' + a.id, a.name), trLink = t => link('trait.' + t, TRAITS[t].name), clLink = k => link('style.' + k, CLASSES[k].name), skLink = s => link('skill.' + s, STAT_NAMES[s]);
  const list = a => a.join(', '), den = n => $t('codex.codexEntries.den.tolocalestring_denarii', { toLocaleString: (+n).toLocaleString('en') });
  // the abilities of every way of fighting that pass a test, a row to each way of fighting
  const byClass = test => classes.map(k => { const l = abilsOf(k).filter(a => test(a.fx)); return l.length ? [clLink(k), list(l.map(abLink))] : null; });

  // ---------- the trade ----------
  for (const s of STATS) {
    const beats = STYLE_BEATS[s], loses = STATS.find(k => STYLE_BEATS[k] === s), gain = codexSkillGain(s);
    add('trade', $t('codex.codexEntries.the_three_skills'), 'skill.' + s, STAT_NAMES[s], $t('codex.codexEntries.a_skill'),
      p({ str: $t('codex.codexEntries.str.the_weight_of_a_blow'), agi: $t('codex.codexEntries.agi.the_speed_of_a_blow_and_of_his'), skl: $t('codex.codexEntries.skl.his_aim_and_his_guard') }[s]) + rows([
        gain.length ? [$t('codex.codexEntries.each_point'), list(gain) + '.'] : null,
        [$t('codex.codexEntries.as_a_style'), $t('codex.codexEntries.a_man_whose_highest_skill_this', { skLink: skLink(beats), pc: pc(STYLE_EDGE), pc2: pc(STYLE_EDGE), skLink2: skLink(loses), link: link('trade.style', $t('codex.codexEntries.style')) })],
        [$t('codex.codexEntries.it_teaches'), $t('codex.codexEntries.an_ability_at_list_a_different', { list: list(ABILITY_AT.map(String)), link: link('trade.abilities', $t('codex.codexEntries.abilities_and_the_charge')) })],
        [$t('codex.codexEntries.how_high'), $t('codex.codexEntries.a_skill_is_trained_as_high_as', { STAT_CAP, MADE_CAP })],
      ]), { ic: s });
  }
  add('trade', $t('codex.codexEntries.the_three_skills'), 'trade.style', $t('codex.codexEntries.style'), $t('codex.codexEntries.how_the_skills_beat_one_another'),
    p($t('codex.codexEntries.a_mans_highest_skill_is_his', { list: list(STATS.map(s => $t('codex.codexEntries.sklink_beats_sklink2', { skLink: skLink(s), skLink2: skLink(STYLE_BEATS[s]) }))) }))
    + p($t('codex.codexEntries.against_the_style_his_own_beats', { pc: pc(STYLE_EDGE), pc2: pc(STYLE_EDGE) })));
  add('trade', $t('codex.codexEntries.the_three_skills'), 'trade.power', $t('codex.codexEntries.power_and_might'), $t('codex.codexEntries.how_a_man_is_measured'),
    p(`${$t('codex.codexEntries.power_is_his_three_skills_added', { codexHealth: codexHealth() })}`)
    + p(`${$t('codex.codexEntries.might_is_how_dangerous_he_is')}`));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.ranks', $t('codex.codexEntries.ranks'), $t('codex.codexEntries.what_the_arena_makes_of_him'),
    p($t('codex.codexEntries.fights_give_experience_and', { link: link('trade.perks', 'perk') }))
    + rows(RANKS.map((r, i) => [r.name, i ? $t('codex.codexEntries.xp_experience', { xp: r.xp }) : $t('codex.codexEntries.as_he_arrives')]))
    + p($t('codex.codexEntries.a_name_or_better_can_teach_men', { name: RANKS[TEACH_RANK].name, name2: RANKS[2].name })));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.perks', $t('codex.codexEntries.perks_and_traits'), $t('codex.codexEntries.what_he_is_and_what_he_becomes'),
    p($t('codex.codexEntries.the_traits_a_man_arrives_with'))
    + p(`${$t('codex.codexEntries.every_trait_there_is_has_a_page', { link: link('trait.brute', 'perks'), link2: link('trait.lazy', 'flaws'), link3: link('trait.testudo', 'crafts'), link4: link('trait.laureate', 'earned') })}`));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.potential', $t('codex.codexEntries.potential'), $t('codex.codexEntries.how_fast_he_learns'),
    p($t('codex.codexEntries.the_stars_beside_a_skill_are_how'))
    + p($t('codex.codexEntries.a_link_shows_a_recruits', { link: link('staff.scout', 'scout') })));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.fatigue', $t('codex.codexEntries.fatigue'), $t('codex.codexEntries.what_training_costs_him'),
    p($t('codex.codexEntries.training_tires_him_a_tired_man'))
    + p($t('codex.codexEntries.the_link_and_an_link2_shed_it', { link: link('fac.baths', 'baths'), link2: link('staff.unctor', 'unctor'), link3: link('regimen.0', 'regimen') })));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.morale', $t('codex.codexEntries.morale'), $t('codex.codexEntries.his_spirits'),
    p($t('codex.codexEntries.low_morale_makes_a_man_worse_at'))
    + p($t('codex.codexEntries.where_it_settles_is_a_matter_of', { link: link('ration.0', 'rations'), link2: link('regimen.0', 'regimen'), link3: link('fac.shrine', 'shrine'), link4: link('staff.cook', 'cook'), link5: link('patron.temple', $t('codex.codexEntries.temple')) })));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.wounds', $t('codex.codexEntries.wounds_and_death'), $t('codex.codexEntries.what_the_sand_takes'),
    p($t('codex.codexEntries.wounds_keep_a_man_out_for_weeks', { link: link('fac.infirmary', 'infirmary'), link2: link('staff.medicus', 'medicus') }))
    + p($t('codex.codexEntries.a_man_is_beaten_when_he_goes')));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.bonds', $t('codex.codexEntries.bonds'), $t('codex.codexEntries.friends_and_rivals'),
    p($t('codex.codexEntries.men_make_friends_and_rivals_a')));
  add('trade', $t('codex.codexEntries.a_man'), 'trade.freedom', $t('codex.codexEntries.freedom'), $t('codex.codexEntries.the_wooden_sword'),
    p($t('codex.codexEntries.after_eight_victories_you_may')));
  add('trade', $t('codex.codexEntries.on_the_sand'), 'trade.abilities', $t('codex.codexEntries.abilities_and_the_charge'), $t('codex.codexEntries.what_a_full_charge_buys'),
    p($t('codex.codexEntries.each_skill_teaches_an_ability_at', { list: list(ABILITY_AT.map(String)), ABILITY_CARRY }))
    + p($t('codex.codexEntries.as_he_fights_a_charge_builds', { link: link('abil.blow', BLOW.name) }))
    + rows(classes.map(k => [clLink(k), $t('codex.codexEntries.list_and_twelve_more', { list: list(abilsOf(k).filter(a => a.tier === 0).map(abLink)) })])));
  add('trade', $t('codex.codexEntries.on_the_sand'), 'trade.mastery', $t('codex.codexEntries.mastery'), $t('codex.codexEntries.an_ability_grows_with_use'),
    p($t('codex.codexEntries.every_time_he_uses_an_ability_in', { list: list(MAST_AT.map(String)), list2: list(MAST_NAMES.slice(1)), pc: pc(MAST_STEP) }))
    + p($t('codex.codexEntries.a_trlink_learns_it_in_half_the', { trLink: trLink('quickstudy') })));
  add('trade', $t('codex.codexEntries.on_the_sand'), 'trade.setup', $t('codex.codexEntries.setting_a_man_up'), $t('codex.codexEntries.one_ability_opens_the_way_for'),
    p($t('codex.codexEntries.some_abilities_leave_a_foe_in_a', { list: list(Object.keys(VS_NAMES).map(s => link('state.' + s, VS_NAMES[s]))) }))
    + p($t('codex.codexEntries.a_man_who_carries_both_halves', { SETUP_CHARGE })));
  for (const [k, name, what, test, hand] of CODEX_STATES) {
    const left = test ? rows(byClass(test)) : '', paid = VS_NAMES[k] ? rows(byClass(x => !!(x.vs && x.vs[k]))) : '';
    add('trade', $t('codex.codexEntries.states_on_the_sand'), 'state.' + k, name, $t('codex.codexEntries.a_state_a_man_is_put_in'),
      p(k === 'reel' ? $t('codex.codexEntries.stunned_or_thrown_back_hard_by', { REEL_TIME }) : what) + (hand ? p(hand) : '')
      + (left ? h(k === 'buff' ? $t('codex.codexEntries.abilities_that_rouse_him') : $t('codex.codexEntries.abilities_that_leave_a_man_so')) + left : '') + (paid ? h($t('codex.codexEntries.abilities_that_hit_harder_on_a')) + paid : ''), k === 'reel' ? null : { mark: k });
  }
  add('trade', $t('codex.codexEntries.the_year'), 'trade.calendar', $t('codex.codexEntries.the_calendar'), $t('codex.codexEntries.weeks_markets_games'),
    p($t('codex.codexEntries.nothing_happens_until_you_end'))
    + rows([
      [$t('codex.codexEntries.every_ordinal_week', { ordinal: ordinal(MARKET_EVERY) }), $t('codex.codexEntries.market_week_the_market_the_smith')],
      [$t('codex.codexEntries.every_ordinal_week', { ordinal: ordinal(GAMES_EVERY) }), $t('codex.codexEntries.games_at_the_link_once_a_season', { link: link('tier.0', 'arena') })],
      [$t('codex.codexEntries.every_festival_every_weeks', { FESTIVAL_EVERY }), $t('codex.codexEntries.the_games_are_a_link', { link: link('fest.hunt', 'festival') })],
      [$t('codex.codexEntries.the_year'), $t('codex.codexEntries.length_seasons_of_season_weeks', { length: SEASONS.length, SEASON, SEASONS: SEASONS[0].toLowerCase() })],
      [$t('codex.codexEntries.a_greater_arena'), $t('codex.codexEntries.each_time_the_schools_fame', { MONTH })],
    ]));

  // ---------- the ways of fighting ----------
  for (const k of classes) {
    const c = CLASSES[k], craft = Object.keys(TRAITS).find(t => TRAITS[t].cls === k), share = STATS.reduce((n, s) => n + c.bias[s], 0);
    add('styles', $t('codex.codexEntries.the_five'), 'style.' + k, c.name, $t('codex.codexEntries.a_way_of_fighting'),
      p(c.desc) + rows([
        [$t('codex.codexEntries.weapon'), `${link('slot.weapon', WEAPON_NAMES[k])}${c.net ? $t('codex.codexEntries.and_a_net') : ''}`],
        [$t('codex.codexEntries.armour_he_wears'), list(STYLE_KIT[k].map(sl => link('slot.' + sl, SLOT_INFO[sl].piece)))],
        [$t('codex.codexEntries.shield'), c.shield === 'big' ? $t('codex.codexEntries.a_great_shield') : c.shield ? $t('codex.codexEntries.a_small_shield') : $t('codex.codexEntries.none_he_cannot_block')],
        [$t('codex.codexEntries.damage_a_blow'), codexNum(c.dmg)], [$t('codex.codexEntries.seconds_between_blows'), codexNum(c.atkTime)], [$t('codex.codexEntries.reach'), codexNum(c.reach)], [$t('codex.codexEntries.speed_on_the_sand'), '&times;' + codexNum(c.speed)],
        ['Block', pc(c.block)], [$t('codex.codexEntries.dodge'), pc(c.dodge)], [$t('codex.codexEntries.critical_hits'), pc(c.crit || 0.05)], [$t('codex.codexEntries.armour'), $t('codex.codexEntries.codexnum_off_every_blow', { codexNum: codexNum(c.armor) })],
      ]) + p(`<small>${$t('codex.codexEntries.these_are_what_the_way_of')}</small>`)
      + rows([
        [$t('codex.codexEntries.a_new_man'), $t('codex.codexEntries.of_every_share_points_he_is_made', { share, list: list(STATS.map(s => `${c.bias[s]} to ${STAT_NAMES[s]}`)) })],
        craft ? [$t('codex.codexEntries.its_craft'), `${trLink(craft)}: ${TRAITS[craft].desc.replace(/^[^:]*: /, '')}`] : null,
      ]) + h($t('codex.codexEntries.what_it_teaches')) + rows(STATS.map(s => [skLink(s), list(ABILITIES[k][s].map(a => `${abLink(a)} <small>${a.at}</small>`))])), { fig: k });
  }

  // ---------- abilities ----------
  for (const k of classes) for (const s of STATS) for (const a of ABILITIES[k][s]) {
    const leaves = leavesIn(a.fx), others = abilsOf(k).filter(o => o !== a);
    const opens = others.filter(o => o.fx.vs && Object.keys(o.fx.vs).some(st => leaves[st])), after = a.fx.vs ? others.filter(o => Object.keys(a.fx.vs).some(st => leavesIn(o.fx)[st])) : [];
    add('abil', CLASSES[k].name, 'abil.' + a.id, a.name, `${CLASSES[k].name}, ${STAT_NAMES[s]} ${a.at}`,
      p(a.desc) + rows([
        [$t('codex.codexEntries.learned'), $t('codex.codexEntries.by_a_cllink_when_his_sklink', { clLink: clLink(k), skLink: skLink(s), at: a.at })],
        [$t('codex.codexEntries.in_numbers'), codexFx(a.fx).join('. ') + '.'],
        opens.length ? [$t('codex.codexEntries.it_opens_the_way_for'), list(opens.map(abLink))] : null,
        after.length ? [$t('codex.codexEntries.it_is_best_after'), list(after.map(abLink))] : null,
      ]) + p(`<small>${$t('codex.codexEntries.as_it_is_first_learned_link', { link: link('trade.mastery', 'mastery') })}</small>`), { ic: s });
  }
  add('abil', $t('codex.codexEntries.any_man'), 'abil.blow', BLOW.name, $t('codex.codexEntries.before_he_has_learned_an_ability'),
    p(BLOW.desc) + rows([[$t('codex.codexEntries.used'), $t('codex.codexEntries.by_a_man_with_a_full_charge_and', { ABILITY_AT: ABILITY_AT[0] })], [$t('codex.codexEntries.in_numbers'), codexFx(BLOW.fx).join('. ') + '.']]));

  // ---------- traits ----------
  const jobsWith = (key, t) => Object.keys(CONTRACTS).filter(j => (CONTRACTS[j][key] || []).includes(t)).map(j => link('job.' + j, CONTRACTS[j].name));
  for (const t in TRAITS) {
    const T = TRAITS[t], kind = typeof PERK_KIND !== 'undefined' && PERK_KIND[t], suits = typeof PERK_SUITS !== 'undefined' ? STATS.filter(s => PERK_SUITS[s].includes(t)) : [];
    const taught = Object.keys(CONTRACTS).filter(j => CONTRACTS[j].trait === t).map(j => link('job.' + j, CONTRACTS[j].name)), bg = Object.keys(BACKGROUNDS).filter(b => String(BACKGROUNDS[b].make || '').includes(`traits.push('${t}')`)).map(b => link('bg.' + b, BACKGROUNDS[b].name));      // (what a man's past gives him is written in what makes him)
    const group = T.cls ? $t('codex.codexEntries.group.crafts') : T.special ? $t('codex.codexEntries.group.earned') : T.good ? $t('codex.codexEntries.group.perks') : $t('codex.codexEntries.group.flaws');
    const how = T.cls ? $t('codex.codexEntries.how.offered_as_a_perk_only_to_a', { clLink: clLink(T.cls), name: RANKS[2].name })
      : T.special ? (taught.length ? $t('codex.codexEntries.how.it_may_be_learned_on_a_contract', { list: list(taught) }) : $t('codex.codexEntries.how.it_is_not_chosen_it_comes_of'))
        : T.good ? $t('codex.codexEntries.how.a_man_may_arrive_with_it_or_be', { link: link('trade.perks', 'perk') }) : $t('codex.codexEntries.how.a_man_arrives_with_it_and_it_is');
    const likes = jobsWith('likes', t), hates = jobsWith('hates', t);
    add('traits', group, 'trait.' + t, T.name, T.cls ? $t('codex.codexEntries.the_name_s_craft', { name: CLASSES[T.cls].name }) : T.special ? $t('codex.codexEntries.group.earned') : T.good ? (kind ? $t('codex.codexEntries.perk_kind', { kind: kind.toLowerCase() }) : $t('codex.codexEntries.perk')) : $t('codex.codexEntries.flaw'),
      p(T.desc) + rows([
        [$t('codex.codexEntries.how_it_is_come_by'), how + (bg.length ? $t('codex.codexEntries.some_men_are_sold_with_it_list', { list: list(bg) }) : '')],
        suits.length ? [$t('codex.codexEntries.suits'), $t('codex.codexEntries.a_man_of_list', { list: list(suits.map(skLink)) })] : null,
        likes.length ? [$t('codex.codexEntries.wanted_for'), list(likes)] : null,
        hates.length ? [$t('codex.codexEntries.unwanted_for'), list(hates)] : null,
      ]));
  }

  // ---------- gear ----------
  RARITY.forEach((r, i) => {
    const smiths = SMITH_NAMES.map((n, l) => SMITH_ODDS[l][i] ? $t('codex.codexEntries.smiths.n_smith_odds_in_100', { n, SMITH_ODDS: SMITH_ODDS[l][i] }) : '').filter(Boolean);
    add('gear', $t('codex.codexEntries.grades_of_steel'), 'grade.' + i, `${r}: ${MATERIAL[i]}`, $t('codex.codexEntries.a_grade_of_steel'),
      p($t('codex.codexEntries.every_piece_has_a_grade_from', { RARITY: RARITY[0], MATERIAL: MATERIAL[0].toLowerCase(), RARITY2: RARITY[RARITY.length - 1], MATERIAL2: MATERIAL[MATERIAL.length - 1].toLowerCase(), ordinal: ordinal(i + 1), length: RARITY.length })) + rows([
        [$t('codex.codexEntries.a_weapon_of_it'), $t('codex.codexEntries.pc_more_damage_on_every_blow', { pc: pc(WEAPON_EDGE[i]) })],
        [$t('codex.codexEntries.a_full_set_of_armour'), $t('codex.codexEntries.pc_off_every_blow_shared_among', { pc: pc(ARMOR_WARD[i]) })],
        [$t('codex.codexEntries.price'), $t('codex.codexEntries.about_den_for_a_cuirass_other', { den: den(ITEM_PRICE[i]) })],
        [$t('codex.codexEntries.on_the_racks_of'), smiths.length ? list(smiths) : $t('codex.codexEntries.no_smith_it_is_found_won_or_made')],
      ]), { item: { slot: 'chest', r: i } });
  });
  for (const k of SLOTS) {
    const S = SLOT_INFO[k], wpn = k === 'weapon';
    add('gear', $t('codex.codexEntries.pieces'), 'slot.' + k, wpn ? $t('codex.codexEntries.weapon') : `${S.name}: the ${S.piece}`, wpn ? $t('codex.codexEntries.what_he_strikes_with') : $t('codex.codexEntries.a_piece_of_armour'),
      (wpn ? p($t('codex.codexEntries.a_weapon_adds_damage_to_every')) + rows(classes.map(c => [clLink(c), WEAPON_NAMES[c]]))
        : p($t('codex.codexEntries.armour_takes_damage_off_every')) + rows([[$t('codex.codexEntries.protection'), $t('codex.codexEntries.pc_of_what_a_full_set_of_its', { pc: pc(S.share) })],
          [$t('codex.codexEntries.worn_by'), list(classes.filter(c => wears(c, k)).map(clLink))]]))
      + rows([[$t('codex.codexEntries.price'), $t('codex.codexEntries.codexnum_times_the_price_of_its', { codexNum: codexNum(S.price), link: link('grade.3', 'grade') })], [$t('codex.codexEntries.fittings'), list(Object.keys(FITS).filter(f => FITS[f].weapon === wpn).map(f => link('fit.' + f, FITS[f].name)))]]),
      { item: { slot: k, r: 3, cls: wpn ? classes[0] : '' } });
  }
  add('gear', $t('codex.codexEntries.the_forge'), 'gear.smith', $t('codex.codexEntries.the_blacksmith'), $t('codex.codexEntries.who_makes_it'),
    p($t('codex.codexEntries.the_forge_is_improved_for_better'))
    + rows(SMITH_NAMES.map((n, l) => [n, `${l ? $t('codex.codexEntries.den_to_reach', { den: den(SMITH_COST[l - 1]) }) : ''}Stocks ${list(RARITY.filter((r, i) => SMITH_ODDS[l][i]).map(r => link('grade.' + RARITY.indexOf(r), r)))}.`])));
  add('gear', $t('codex.codexEntries.the_forge'), 'gear.master', 'Master-wrought', $t('codex.codexEntries.better_than_the_smith_meant'),
    p($t('codex.codexEntries.now_and_then_a_piece_that_is'))
    + rows([[$t('codex.codexEntries.a_weapon'), $t('codex.codexEntries.a_further_codexnum_damage_on', { codexNum: pc(MASTER_EDGE) })], [$t('codex.codexEntries.armour'), $t('codex.codexEntries.pc_more_protection', { pc: pc(MASTER_ARMOR - 1) })], [$t('codex.codexEntries.price'), $t('codex.codexEntries.a_quarter_more')]]));
  for (const f in FITS) add('gear', $t('codex.codexEntries.fittings'), 'fit.' + f, FITS[f].name, FITS[f].weapon ? $t('codex.codexEntries.a_fitting_for_a_weapon') : $t('codex.codexEntries.a_fitting_for_armour'),
    p(FITS[f].what) + rows([[$t('codex.codexEntries.where'), $t('codex.codexEntries.done_at_the_link_once_the_forge', { link: link('gear.smith', 'blacksmith') })], [$t('codex.codexEntries.one_to_a_piece'), $t('codex.codexEntries.a_piece_that_has_been_worked_on')]]));
  {
    // the unique pieces: each is named once the house has found it, and not before
    let have = []; try { have = (wildMap().relics || []).filter(r => RELICS[r]); } catch (e) { /* no house yet */ }
    add('gear', $t('codex.codexEntries.unique_pieces'), 'gear.relics', $t('codex.codexEntries.unique_pieces'), $t('codex.codexEntries.one_of_each_and_no_smith_can'),
      p($t('codex.codexEntries.out_in_the_province_there_are'))
      + rows([[$t('codex.codexEntries.found_by_this_house'), $t('codex.codexEntries.length_of_length2', { length: have.length, length2: Object.keys(RELICS).length })], have.length ? [$t('codex.codexEntries.they_are'), list(have.map(r => link('relic.' + r, RELICS[r].name)))] : null]));
    for (const r of have) add('gear', $t('codex.codexEntries.unique_pieces'), 'relic.' + r, RELICS[r].name, $t('codex.codexEntries.unique_name_grade_rarity', { name: SLOT_INFO[RELICS[r].slot].name.toLowerCase(), RARITY: RARITY[RELICS[r].r] }),
      p(RELICS[r].note) + rows([[$t('codex.codexEntries.worn'), RELICS[r].slot === 'weapon' ? $t('codex.codexEntries.as_a_weapon') : $t('codex.codexEntries.as_the_piece', { piece: SLOT_INFO[RELICS[r].slot].piece })], [$t('codex.codexEntries.grade'), link('grade.' + RELICS[r].r, `${RARITY[RELICS[r].r]}: ${MATERIAL[RELICS[r].r]}`)]]),
      { item: { slot: RELICS[r].slot, r: RELICS[r].r, cls: RELICS[r].slot === 'weapon' ? classes[0] : '', relic: r } });
  }

  // ---------- the school ----------
  for (const k in FACILITIES) {
    const F = FACILITIES[k], lv = []; for (let l = 0; l <= facMax(k); l++) lv.push([l ? `${$t('codex.codexEntries.level_l_den', { l, den: den(FAC_COST[l - 1]) })}` : $t('codex.codexEntries.unbuilt'), F.effect(l) + '.']);
    add('school', $t('codex.codexEntries.buildings'), 'fac.' + k, F.name, $t('codex.codexEntries.a_building_of_the_school'), p(F.desc) + rows(lv));
  }
  for (const k in STAFF_ROLES) {
    const R = STAFF_ROLES[k], lv = [];
    for (let s = 1; s <= staffMax(k); s++) lv.push([STAFF_GRADES[s], R.desc(s) + (s < staffMax(k) ? ` <small>${$t('codex.codexEntries.raised_to_staff_grades_after', { STAFF_GRADES: STAFF_GRADES[s + 1].toLowerCase(), raiseDays: raiseDays({ skill: s }), den: den(raiseCost({ skill: s })) })}</small>` : '')]);
    add('school', $t('codex.codexEntries.staff'), 'staff.' + k, R.name, $t('codex.codexEntries.one_of_the_household'), p($t('codex.codexEntries.staff_are_paid_by_the_week_a_man')) + rows(lv));
  }
  REGIMENS.forEach((R, i) => add('school', $t('codex.codexEntries.regimen'), 'regimen.' + i, R.name, $t('codex.codexEntries.how_hard_the_men_are_worked'),
    p(R.what) + rows([[$t('codex.codexEntries.training'), R.rate === 1 ? $t('codex.codexEntries.at_the_usual_speed') : `${pc(Math.abs(R.rate - 1))} ${R.rate > 1 ? 'faster' : 'slower'}`], [$t('codex.codexEntries.fatigue'), R.tire === 1 ? $t('codex.codexEntries.as_usual') : $t('codex.codexEntries.pc_v_from_a_week_of_drill', { pc: pc(Math.abs(R.tire - 1)), v: R.tire > 1 ? $t('codex.codexEntries.more') : $t('codex.codexEntries.less') })], [$t('codex.codexEntries.morale'), R.morale ? $t('codex.codexEntries.settles_morale_v', { morale: Math.abs(R.morale), v: R.morale > 0 ? $t('codex.codexEntries.higher') : $t('codex.codexEntries.lower') }) : $t('codex.codexEntries.as_it_would_be')]])));
  RATIONS.forEach((R, i) => add('school', $t('codex.codexEntries.rations'), 'ration.' + i, R.name, $t('codex.codexEntries.what_the_men_are_fed'),
    rows([[$t('codex.codexEntries.cost'), $t('codex.codexEntries.den_a_man_each_week', { den: den(R.cost) })], [$t('codex.codexEntries.morale'), $t('codex.codexEntries.settles_towards_morale', { morale: R.morale })]]) + p($t('codex.codexEntries.the_link_and_a_link2_make_food', { link: link('fac.stores', 'granary'), link2: link('staff.dispensator', 'dispensator') }))));

  // ---------- the arena ----------
  TIERS.forEach((T, i) => add('arena', $t('codex.codexEntries.arenas'), 'tier.' + i, T.name, $t('codex.codexEntries.an_arena'),
    rows([[$t('codex.codexEntries.reached_at'), T.fame ? $t('codex.codexEntries.fame_fame', { fame: T.fame }) : $t('codex.codexEntries.the_start')], [$t('codex.codexEntries.after_it'), TIERS[i + 1] ? $t('codex.codexEntries.link_at_fame_fame', { link: link('tier.' + (i + 1), TIERS[i + 1].name), fame: TIERS[i + 1].fame }) : $t('codex.codexEntries.link_at_final_fame_fame', { link: link('arena.final', $t('codex.codexEntries.the_emperors_games')), FINAL_FAME })]])
    + p($t('codex.codexEntries.win_bouts_for_purses_and_fame', { MONTH }))
    + (TIERS[i + 1] ? p($t('codex.codexEntries.the_men_of_the_other_houses_here', { name: TIERS[i + 1].name })) : '')));
  add('arena', $t('codex.codexEntries.arenas'), 'arena.final', $t('codex.codexEntries.the_emperors_games'), $t('codex.codexEntries.what_the_school_is_for'),
    p($t('codex.codexEntries.at_final_fame_fame_the_emperor', { FINAL_FAME }))
    + p($t('codex.codexEntries.to_be_beaten_before_him_is_not', { FINAL_LOSS, FINAL_WAIT })));
  for (const k in FESTIVALS) add('arena', $t('codex.codexEntries.festivals'), 'fest.' + k, FESTIVALS[k].name, $t('codex.codexEntries.a_festival'),
    p(FESTIVALS[k].blurb) + rows([
      [$t('codex.codexEntries.its_crown'), FEST_CROWN[k] ? $t('codex.codexEntries.win_v_on_the_day_and_the_house', { v: FEST_CROWN[k] === 1 ? $t('codex.codexEntries.its_bout') : $t('codex.codexEntries.fest_crown_of_its_bouts', { FEST_CROWN: FEST_CROWN[k] }) }) : $t('codex.codexEntries.the_crown_is_the_laurel_itself')],
      [$t('codex.codexEntries.sponsoring_it'), $t('codex.codexEntries.sponsor_a_festival_in_its_last')],
    ]));
  for (const k in BEASTS) {
    const b = BEASTS[k], mv = BEAST_MOVES[k];
    add('arena', $t('codex.codexEntries.beasts'), 'beast.' + k, b.name, $t('codex.codexEntries.a_beast'),
      p($t('codex.codexEntries.beasts_never_yield_and_never')) + rows([
        [$t('codex.codexEntries.it_fights_with'), b.weapon], [$t('codex.codexEntries.damage_a_blow'), codexNum(b.dmg)], [$t('codex.codexEntries.seconds_between_blows'), codexNum(b.atkTime)], [$t('codex.codexEntries.speed_on_the_sand'), '&times;' + codexNum(b.speed)],
        [$t('codex.codexEntries.dodge'), pc(b.dodge)], b.armor ? [$t('codex.codexEntries.hide'), $t('codex.codexEntries.codexnum_off_every_blow', { codexNum: codexNum(b.armor) })] : null, b.hpMult !== 1 ? [$t('codex.codexEntries.health'), $t('codex.codexEntries.pc_more_than_a_man_of_the_same', { pc: pc(b.hpMult - 1) })] : null,
        mv ? [$t('codex.codexEntries.with_a_full_charge'), `<b>${mv.name}</b>: ${list(codexFx(mv.fx)).toLowerCase()}.`] : [$t('codex.codexEntries.with_a_full_charge'), `A ${BLOW.name.toLowerCase()}: ${list(codexFx(BLOW.fx)).toLowerCase()}.`],
        [$t('codex.codexEntries.against_it'), $t('codex.codexEntries.a_trlink_deals_a_fifth_more', { trLink: trLink('beastslayer') })],
      ]), { fig: k });
  }
  for (const k in WAGER_KINDS) add('arena', $t('codex.codexEntries.wagers'), 'wager.' + k, WAGER_KINDS[k].name, $t('codex.codexEntries.a_way_to_bet'), p(WAGER_KINDS[k].what) + p($t('codex.codexEntries.the_odds_are_worked_out_from_the', { link: link('trade.power', 'might') })));

  // ---------- the town ----------
  if (typeof PLACES !== 'undefined' && typeof PLACE_INFO !== 'undefined') {
    const said = k => { const t = PLACE_INFO[k] || '', s = t.slice(t.indexOf(':') + 2).toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1) + '.'; };
    for (const P of PLACES) add('town', $t('codex.codexEntries.places'), 'place.' + P.key, P.name, $t('codex.codexEntries.a_place_inside_the_walls'), p(said(P.key)));
    for (const P of OUT_PLACES) add('town', $t('codex.codexEntries.places'), 'place.' + P.key, P.name, $t('codex.codexEntries.a_place_outside_the_east_gate'), p(said(P.key)) + p($t('codex.codexEntries.it_is_what_a_bowshot_from_the', { what: P.what })));
  }
  for (const k in PATRONS) {
    let now = ''; try { now = PATRONS[k].perk(G.patrons[k]); } catch (e) { /* no house yet */ }
    add('town', $t('codex.codexEntries.patrons'), 'patron.' + k, PATRONS[k].name, $t('codex.codexEntries.a_patron'),
      p(PATRONS[k].desc) + rows([now ? [$t('codex.codexEntries.for_this_house_now'), now + '.'] : null, [$t('codex.codexEntries.favour'), $t('codex.codexEntries.gifts_and_the_right_choices_in')],
        [$t('codex.codexEntries.work_it_offers'), list(Object.keys(CONTRACTS).filter(j => CONTRACTS[j].patron === k).map(j => link('job.' + j, CONTRACTS[j].name)))]]));
  }
  for (const H of HOUSES) add('town', $t('codex.codexEntries.rival_houses'), 'house.' + H.id, H.name, $t('codex.codexEntries.a_rival_school'),
    p(H.blurb) + rows([[$t('codex.codexEntries.its_lanista'), H.lanista]]) + p($t('codex.codexEntries.a_feud_grows_when_you_kill_a')), { house: H.id });
  for (const j in CONTRACTS) {
    const C = CONTRACTS[j];
    add('town', $t('codex.codexEntries.contracts'), 'job.' + j, C.name, $t('codex.codexEntries.paid_work_away_from_the_ludus'),
      rows([
        [$t('codex.codexEntries.for'), link('patron.' + C.patron, PATRONS[C.patron].name)],
        [$t('codex.codexEntries.offered'), C.tier ? $t('codex.codexEntries.once_the_school_has_reached_the', { link: link('tier.' + C.tier, TIERS[C.tier].name) }) : $t('codex.codexEntries.from_the_start')],
        [$t('codex.codexEntries.men'), String(C.size)], [$t('codex.codexEntries.weeks_away'), `${C.days[0]} to ${C.days[1]}${C.travel ? $t('codex.codexEntries.on_the_road') : ''}`], [$t('codex.codexEntries.danger'), DANGER_WORD(C.danger)],
        C.cls.length ? [$t('codex.codexEntries.suits'), list(C.cls.map(clLink))] : null,
        C.likes.length ? [$t('codex.codexEntries.better_done_by'), list(C.likes.map(trLink))] : null,
        C.hates.length ? [$t('codex.codexEntries.worse_done_by'), list(C.hates.map(trLink))] : null,
        C.trait ? [$t('codex.codexEntries.a_man_may_come_home'), trLink(C.trait)] : null,
      ]) + p($t('codex.codexEntries.a_man_you_send_is_away_until_the')));
  }
  for (const b in BACKGROUNDS) {
    const B = BACKGROUNDS[b]; if (!B.name) continue;
    const brings = Object.keys(TRAITS).filter(t => String(B.make || '').includes(`traits.push('${t}')`));      // (what his past gives him is written in what makes him)
    add('town', $t('codex.codexEntries.men_for_sale'), 'bg.' + b, B.name, $t('codex.codexEntries.where_a_man_came_from'), p(B.desc) + rows([brings.length ? [$t('codex.codexEntries.he_comes_with'), list(brings.map(trLink))] : null, B.price ? [$t('codex.codexEntries.price'), $t('codex.codexEntries.pc_v_than_another_man_of_his', { pc: pc(Math.abs(B.price - 1)), v: B.price > 1 ? $t('codex.codexEntries.dearer') : $t('codex.codexEntries.cheaper') })] : null]));
  }
  add('town', $t('codex.codexEntries.men_for_sale'), 'town.origins', $t('codex.codexEntries.the_lands_men_come_from'), $t('codex.codexEntries.eight_of_them'),
    p($t('codex.codexEntries.the_men_of_the_market_are', { list: list(ORIGINS.map(o => o.name)) })));

  // ---------- the province ----------
  add('prov', $t('codex.codexEntries.the_land'), 'prov.regions', $t('codex.codexEntries.the_countries_of_the_province'), $t('codex.codexEntries.length_of_them', { length: WILD_REGIONS.length }),
    p(list(WILD_REGIONS.map(r => r.name)) + '.')
    + p($t('codex.codexEntries.when_no_lair_and_no_outlaw_camp', { den: den(SAFE_TOLL) })));
  add('prov', $t('codex.codexEntries.the_land'), 'prov.march', $t('codex.codexEntries.the_march'), $t('codex.codexEntries.time_on_the_road'),
    p($t('codex.codexEntries.weeks_pass_as_you_march_every'))
    + p($t('codex.codexEntries.link_let_the_column_go_further', { link: link('fac.stables', $t('codex.codexEntries.stables')), link2: link('fac.eagle', 'eagle'), GAMES_EVERY })));
  for (const k of ['lair', 'camp', 'ruin']) {
    add('prov', $t('codex.codexEntries.places'), 'site.' + k, PLACE_TITLE[k], $t('codex.codexEntries.a_place_of_several_rooms'),
      p($t('codex.codexEntries.by_its_skulls_one_to_five_list', { list: list(SITE_NAMES[k]) }))
      + rows(PLACE_NODES.map(([a, b], i) => [`${i + 1} skull${i ? 's' : ''}`, $t('codex.codexEntries.a_to_b_rooms_the_mouth_and_the', { a, b })]))
      + p(`See ${link('prov.inside', $t('codex.codexEntries.inside_a_place'))}.`));
  }
  add('prov', $t('codex.codexEntries.places'), 'prov.inside', $t('codex.codexEntries.inside_a_place'), $t('codex.codexEntries.rooms_openings_the_heart'),
    p($t('codex.codexEntries.a_lair_a_camp_or_a_ruin_is'))
    + p($t('codex.codexEntries.the_chart_of_a_place_shows_only')));
  add('prov', $t('codex.codexEntries.places'), 'prov.quiet', $t('codex.codexEntries.quiet_places'), $t('codex.codexEntries.where_nobody_bars_the_way'),
    p(list(Object.keys(SITE_NAMES).filter(k => !Array.isArray(SITE_NAMES[k])).map(k => SITE_NAMES[k])) + '.') + p($t('codex.codexEntries.nothing_there_has_to_be_fought')));
  add('prov', $t('codex.codexEntries.places'), 'prov.landmarks', $t('codex.codexEntries.landmarks'), $t('codex.codexEntries.length_of_them', { length: LANDMARKS.length }),
    p($t('codex.codexEntries.the_landmarks_of_the_province'))
    + p(list(LANDMARKS) + '.'));
  add('prov', $t('codex.codexEntries.places'), 'prov.fights', $t('codex.codexEntries.fights_in_the_wild'), $t('codex.codexEntries.no_crowd_and_no_mercy'),
    p($t('codex.codexEntries.whether_a_man_who_goes_down'))
    + p($t('codex.codexEntries.a_trlink_hits_harder_in_any', { trLink: trLink('reaver'), trLink2: trLink('gravewise') })));

  // ---------- the house ----------
  add('house', $t('codex.codexEntries.the_family'), 'house.debt', $t('codex.codexEntries.debt_and_heirs'), $t('codex.codexEntries.how_a_house_falls_and_goes_on'),
    p($t('codex.codexEntries.when_your_money_falls_below_zero', { GRACE_DAYS }))
    + p($t('codex.codexEntries.that_is_not_the_end_an_heir', { link: link('legacy.purse', $t('codex.codexEntries.what_they_buy')), link2: link('boon.doctore', 'boon') })));
  for (const k in LEGACY_TREE) {
    const L = LEGACY_TREE[k];
    add('house', $t('codex.codexEntries.bought_with_legacy'), 'legacy.' + k, L.name, $t('codex.codexEntries.bought_at_a_succession'), rows(L.cost.map((c, i) => [`${$t('codex.codexEntries.v_c_points', { v: L.cost.length > 1 ? $t('codex.codexEntries.level_v', { v: i + 1 }) : '', c })}`, L.desc(i + 1)])));
  }
  for (const k in BOONS) add('house', $t('codex.codexEntries.boons_of_the_ordinal_rank', { ordinal: ordinal(BOONS[k].tier) }), 'boon.' + k, BOONS[k].name, $t('codex.codexEntries.a_boon_kept_for_good'),
    p(BOONS[k].desc) + p($t('codex.codexEntries.one_of_three_is_offered_at_each')));

  for (const e of out) e.words = (e.name + ' ' + e.tag + ' ' + e.group + ' ' + e.html.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ')).toLowerCase().replace(/\s+/g, ' ');
  return out;
}
