'use strict';
// Fighting styles and abilities.
//
// A man has three skills. Whichever is highest is his style, and styles beat one another in a ring:
// Strength beats Agility, Agility beats Skill, Skill beats Strength. Against the style his own beats,
// a man deals a tenth more and takes a tenth less.
//
// Each skill teaches an ability at 5, at 10, at 16, at 22 and at 28, and what it teaches depends on how he
// fights: fifteen for each of the five fighting styles, seventy-five in all. He carries five into a fight
// (ABILITY_CARRY). As he fights, a charge builds (slowly by itself, faster with every blow given or taken);
// when it is full he uses one of the five, and chooses which for himself. The man the player is fighting as
// (B.me, in combat.js) is the exception: he holds his charge until he is told which, and may hold it as long as
// the player likes. (The last two of each skill lie past twenty, where only a man trained in the school goes, or
// one of the Emperor's own.)

const ABILITY_AT = [5, 10, 16, 22, 28], ABILITY_CARRY = 5;
const STYLE_BEATS = { str: 'agi', agi: 'skl', skl: 'str' };
const STYLE_EDGE = 0.1;

// What an ability does (fx):
//   mult     a blow at this many times his usual damage        n      that many blows
//   aoe      strikes every foe within this distance of his man  lunge  comes from far off to do it
//   stun, kb seconds stunned, how far thrown back               bleed, ham   opens a vein, cuts the leg
//   pierce   ignores armour      unblockable, nodge   cannot be blocked, cannot be dodged or missed
//   crit     always a telling blow                              exec   multiplies again if the foe is below 40% health
//   net      snares for this many seconds (may miss)            weak   { amt, t } foe hits softer for t seconds
//   expose   foe is open for this many seconds                  back   he steps away first
//   heal     gets back this share of his health                 cleanse  shakes off bleeding, snares and weakness
//   buff     { t, dodge, block, dr, dmg, haste } for t seconds: more dodging and blocking, damage taken cut by dr,
//            damage dealt raised by dmg, and haste below 1 makes his blows come quicker
//   vs       { net | reel | bleed | ham | weak: m }  the blow is multiplied by m against a foe in that state
//
// Setting a man up, and making him pay for it. Some abilities leave a foe in a state: in the net, reeling (stunned or
// thrown back hard by an ability: REEL_TIME seconds, longer than the stun itself), bleeding, hamstrung, weakened. Others
// (vs) hit harder against a man in one of those states, however he came to be in it: by this man's hand, a friend's,
// or the luck of an ordinary blow. And a man who carries both halves sees his own opening: when his ability puts a
// foe into a state that another ability he carries is waiting for, his charge starts again at SETUP_CHARGE, so the
// second comes while the first still holds.
const REEL_TIME = 6, SETUP_CHARGE = 70;
// How much of what is written against a payoff is given (1 is all of it), and how much a man choosing for himself leans
// towards an ability that pays just now, and towards one that sets up another he carries. He does not lean towards
// setting up at all: a man uses little more than one ability in a fight, and one spent on making ready is mostly one
// wasted. (Over 1,440 campaigns the careful player won 85% with a lean of 1.5 and 88% with none.) What sets up is
// still said to the player who is choosing, and not counted for or against it.
// The one exception is the net: a netman who carries the thrust for it throws the net first, as his trade is. (Without
// that lean a Retiarius of no great training won 42 fights in a hundred, and with it 45.)
const VS_SCALE = 1, AI_PAY = 3, AI_SET = 0, AI_NET = 1.5;
const VS_NAMES = { net: $t('abilities.VS_NAMES.net.in_the_net'), reel: 'reeling', bleed: 'bleeding', ham: 'hamstrung', weak: 'weakened' };
const VS_SAY = { net: $t('abilities.VS_SAY.net.caught_in_the_net'), reel: $t('abilities.VS_SAY.reel.caught_reeling'), bleed: $t('abilities.VS_SAY.bleed.into_the_wound'), ham: $t('abilities.VS_SAY.ham.cannot_get_clear'), weak: $t('abilities.VS_SAY.weak.through_his_guard') };
// Which of those states a foe is in.
const foeStates = o => ({ net: o.snare > 0, reel: o.reel > 0, bleed: o.bleed > 0, ham: !!o.hamstrung, weak: o.weakT > 0 });
// Which of them an ability can leave a man in.
const leavesIn = x => ({ net: !!x.net, reel: (x.stun || 0) >= 0.5 || (x.kb || 0) >= 60, bleed: !!x.bleed, ham: !!x.ham, weak: !!x.weak });
// What a blow of this ability is multiplied by against this foe, and for which state (the best of them, if several).
function vsEdge(x, o) {
  let m = 1, k = null;
  if (x.vs && o) { const st = foeStates(o); for (const s in x.vs) { const v = 1 + (x.vs[s] - 1) * VS_SCALE; if (st[s] && v > m) { m = v; k = s; } } }
  return { m, k };
}
// The ability he carries, other than this one, that is waiting for a state this one can leave a man in (and that the man is not in already).
function setsUp(f, a, o) {
  const can = leavesIn(a.fx), st = o ? foeStates(o) : {};
  for (const b of f.abl) if (b !== a && b.fx.vs) for (const s in b.fx.vs) if (can[s] && !st[s]) return { ab: b, k: s };
  return null;
}
// He has just put a foe into a state another of his abilities is waiting for: he sees it, and his charge starts high.
function seesOpening(B, f, ab, o, was) {
  if (out(f) || out(o) || f.g.beast) return false;
  const now = foeStates(o);
  for (const b of f.abl) if (b !== ab && b.fx.vs) for (const s in b.fx.vs) if (now[s] && !was[s]) {
    if (f.charge < SETUP_CHARGE) f.charge = SETUP_CHARGE;
    fxText(B, f, $t('abilities.seesOpening.sees_his_opening'), '#ffd24a');
    return true;
  }
  return false;
}
const ABILITIES = {
  murmillo: {
    str: [
      { name: $t('abilities.ABILITIES.murmillo.shield_bash'), desc: $t('abilities.ABILITIES.murmillo.slams_his_shield_into_a_foe'), look: 'bash', fx: { mult: 0.5, stun: 1.1, kb: 70 } },
      { name: $t('abilities.ABILITIES.murmillo.overhand_chop'), desc: $t('abilities.ABILITIES.murmillo.a_blow_from_above_with_his_whole'), fx: { mult: 1.75, kb: 50, vs: { reel: 1.5 } } },
      { name: $t('abilities.ABILITIES.murmillo.break_the_line'), desc: $t('abilities.ABILITIES.murmillo.drives_into_the_press_strikes'), look: 'ram', fx: { mult: 1.25, aoe: 28, stun: 0.6, kb: 60 } },
      { name: $t('abilities.ABILITIES.murmillo.bulls_weight'), desc: $t('abilities.ABILITIES.murmillo.drives_his_whole_armoured_weight'), look: 'bash', fx: { mult: 1.9, stun: 0.8, kb: 75 } },
      { name: $t('abilities.ABILITIES.murmillo.wreck_the_line'), desc: $t('abilities.ABILITIES.murmillo.goes_through_the_press_like_a'), look: 'ram', fx: { mult: 1.6, aoe: 30, stun: 1.0, kb: 75 } },
    ],
    agi: [
      { name: $t('abilities.ABILITIES.murmillo.shield_rush'), desc: $t('abilities.ABILITIES.murmillo.crosses_the_sand_at_a_run_and'), look: 'bash', fx: { mult: 1.0, lunge: true, kb: 65, stun: 0.3 } },
      { name: $t('abilities.ABILITIES.murmillo.light_feet'), desc: $t('abilities.ABILITIES.murmillo.for_five_seconds_he_is_much'), fx: { buff: { t: 5, dodge: 0.25, haste: 0.85 } } },
      { name: $t('abilities.ABILITIES.murmillo.second_wind'), desc: $t('abilities.ABILITIES.murmillo.recovers_nearly_a_fifth_of_his'), fx: { heal: 0.18, cleanse: true } },
      { name: $t('abilities.ABILITIES.murmillo.turn_the_flank'), desc: $t('abilities.ABILITIES.murmillo.runs_round_his_guard_and_strikes'), look: 'flank', fx: { mult: 1.4, lunge: true, expose: 4 } },
      { name: $t('abilities.ABILITIES.murmillo.third_wind'), desc: $t('abilities.ABILITIES.murmillo.recovers_a_quarter_of_his_health'), fx: { heal: 0.25, cleanse: true, buff: { t: 6, haste: 0.8, dodge: 0.15 } } },
    ],
    skl: [
      { name: $t('abilities.ABILITIES.murmillo.shield_wall'), desc: $t('abilities.ABILITIES.murmillo.for_six_seconds_he_blocks_far'), fx: { buff: { t: 6, block: 0.3, dr: 0.25 } } },
      { name: 'Counter-guard', desc: $t('abilities.ABILITIES.murmillo.for_six_seconds_he_blocks_more'), fx: { buff: { t: 6, block: 0.2, dmg: 0.25 } } },
      { name: $t('abilities.ABILITIES.murmillo.find_the_gap'), desc: $t('abilities.ABILITIES.murmillo.a_thrust_that_ignores_shield_and'), fx: { mult: 1.6, pierce: true, unblockable: true, expose: 4 } },
      { name: $t('abilities.ABILITIES.murmillo.iron_wall'), desc: $t('abilities.ABILITIES.murmillo.for_seven_seconds_he_blocks_far'), fx: { buff: { t: 7, block: 0.35, dr: 0.3, dmg: 0.15 } } },
      { name: $t('abilities.ABILITIES.murmillo.under_the_rim'), desc: $t('abilities.ABILITIES.murmillo.a_thrust_under_the_shield_rim'), fx: { mult: 1.5, pierce: true, unblockable: true, crit: true, expose: 4, vs: { reel: 1.4 } } },
    ],
  },
  thraex: {
    str: [
      { name: $t('abilities.ABILITIES.thraex.hacking_blow'), desc: $t('abilities.ABILITIES.thraex.a_heavy_downward_cut_harder_on_a'), fx: { mult: 1.5, kb: 45, vs: { ham: 1.4 } } },
      { name: $t('abilities.ABILITIES.thraex.sunder'), desc: $t('abilities.ABILITIES.thraex.cuts_through_armour_and_numbs'), fx: { mult: 1.3, pierce: true, weak: { amt: 0.25, t: 6 } } },
      { name: $t('abilities.ABILITIES.thraex.executioner'), desc: $t('abilities.ABILITIES.thraex.a_killing_stroke_that_hits_far'), fx: { mult: 1.9, exec: 1.5 } },
      { name: $t('abilities.ABILITIES.thraex.cleave_the_guard'), desc: $t('abilities.ABILITIES.thraex.cuts_through_shield_and_armour'), fx: { mult: 1.7, pierce: true, unblockable: true, weak: { amt: 0.3, t: 6 } } },
      { name: $t('abilities.ABILITIES.thraex.headsman'), desc: $t('abilities.ABILITIES.thraex.the_stroke_that_ends_it_through'), fx: { mult: 2.2, pierce: true, exec: 1.6 } },
    ],
    agi: [
      { name: $t('abilities.ABILITIES.thraex.quick_cut'), desc: $t('abilities.ABILITIES.thraex.two_fast_cuts_harder_on_a_man'), fx: { mult: 0.75, n: 2, vs: { bleed: 1.35 } } },
      { name: $t('abilities.ABILITIES.thraex.dancing_blade'), desc: $t('abilities.ABILITIES.thraex.for_six_seconds_he_dodges_more'), fx: { buff: { t: 6, dodge: 0.2, haste: 0.8 } } },
      { name: $t('abilities.ABILITIES.thraex.whirl'), desc: $t('abilities.ABILITIES.thraex.a_spinning_cut_at_every_foe_in'), fx: { mult: 1.1, aoe: 26, bleed: true } },
      { name: $t('abilities.ABILITIES.thraex.reaping_cut'), desc: $t('abilities.ABILITIES.thraex.two_spinning_cuts_at_every_foe'), fx: { mult: 1.0, n: 2, aoe: 26, bleed: true } },
      { name: $t('abilities.ABILITIES.thraex.blade_dancer'), desc: $t('abilities.ABILITIES.thraex.for_eight_seconds_he_dodges_far'), fx: { buff: { t: 8, dodge: 0.25, haste: 0.7, dmg: 0.15 } } },
    ],
    skl: [
      { name: $t('abilities.ABILITIES.thraex.hooking_cut'), desc: $t('abilities.ABILITIES.thraex.reaches_round_shield_and_armour'), fx: { mult: 0.95, unblockable: true, pierce: true, bleed: true } },
      { name: $t('abilities.ABILITIES.thraex.hamstring'), desc: $t('abilities.ABILITIES.thraex.cuts_the_leg_the_foe_is_slowed'), look: 'low', fx: { mult: 0.7, ham: true } },
      { name: $t('abilities.ABILITIES.thraex.open_the_vein'), desc: $t('abilities.ABILITIES.thraex.cannot_be_blocked_or_dodged'), fx: { mult: 1.25, unblockable: true, nodge: true, pierce: true, bleed: 2 } },
      { name: $t('abilities.ABILITIES.thraex.cripple'), desc: $t('abilities.ABILITIES.thraex.cannot_be_blocked_cuts_the_leg'), look: 'low', fx: { mult: 1.1, unblockable: true, ham: true, bleed: true } },
      { name: $t('abilities.ABILITIES.thraex.bleed_him_white'), desc: $t('abilities.ABILITIES.thraex.two_cuts_that_cannot_be_blocked'), fx: { mult: 1.0, n: 2, unblockable: true, nodge: true, pierce: true, bleed: 2 } },
    ],
  },
  retiarius: {
    str: [
      { name: $t('abilities.ABILITIES.retiarius.trident_thrust'), desc: $t('abilities.ABILITIES.retiarius.all_three_points_driven_home'), fx: { mult: 1.5, kb: 55, vs: { net: 1.5 } } },
      { name: $t('abilities.ABILITIES.retiarius.pin'), desc: $t('abilities.ABILITIES.retiarius.pins_the_foe_where_he_stands_2'), fx: { mult: 1.1, pierce: true, stun: 0.8 } },
      { name: $t('abilities.ABILITIES.retiarius.gaff'), desc: $t('abilities.ABILITIES.retiarius.hooks_and_tears_a_heavy_wound'), look: 'hook', fx: { mult: 1.8, pierce: true, bleed: true, kb: 70, vs: { net: 1.15 } } },
      { name: $t('abilities.ABILITIES.retiarius.spit'), desc: $t('abilities.ABILITIES.retiarius.runs_him_through_and_holds_him'), fx: { mult: 1.6, pierce: true, stun: 1.3, bleed: true } },
      { name: $t('abilities.ABILITIES.retiarius.fishermans_haul'), desc: $t('abilities.ABILITIES.retiarius.hooks_deep_and_tears_free_a'), look: 'hook', fx: { mult: 2.5, pierce: true, bleed: true, kb: 80, exec: 1.3 } },
    ],
    agi: [
      { name: $t('abilities.ABILITIES.retiarius.slip_away'), desc: $t('abilities.ABILITIES.retiarius.skips_out_of_reach_and_for_five'), fx: { back: true, buff: { t: 5, dodge: 0.3 } } },
      { name: $t('abilities.ABILITIES.retiarius.net_sweep'), desc: $t('abilities.ABILITIES.retiarius.swings_the_net_low_through_every'), look: 'netsweep', fx: { mult: 0.3, aoe: 28, net: 2 } },
      { name: $t('abilities.ABILITIES.retiarius.dance_of_the_tide'), desc: $t('abilities.ABILITIES.retiarius.for_seven_seconds_his_blows_come'), fx: { buff: { t: 7, haste: 0.7, dodge: 0.15 } } },
      { name: $t('abilities.ABILITIES.retiarius.riptide'), desc: $t('abilities.ABILITIES.retiarius.skips_out_of_reach_and_for_six'), fx: { back: true, buff: { t: 6, dodge: 0.3, haste: 0.8 } } },
      { name: $t('abilities.ABILITIES.retiarius.drowning_net'), desc: $t('abilities.ABILITIES.retiarius.swings_the_net_hard_through'), look: 'netsweep', fx: { mult: 0.6, aoe: 30, net: 3, weak: { amt: 0.25, t: 5 } } },
    ],
    skl: [
      { name: $t('abilities.ABILITIES.retiarius.cast_net'), desc: $t('abilities.ABILITIES.retiarius.nets_a_foe_for_three_and_a_half'), fx: { net: 3.5 } },
      { name: $t('abilities.ABILITIES.retiarius.tangle'), desc: $t('abilities.ABILITIES.retiarius.a_net_that_also_tangles_the'), fx: { net: 3, weak: { amt: 0.3, t: 5 } } },
      { name: $t('abilities.ABILITIES.retiarius.drag_down'), desc: $t('abilities.ABILITIES.retiarius.nets_him_for_two_seconds_jerks'), look: 'haul', fx: { net: 2, mult: 1.0, stun: 0.4 } },
      { name: $t('abilities.ABILITIES.retiarius.weighted_cast'), desc: $t('abilities.ABILITIES.retiarius.nets_a_foe_for_four_and_a_half'), fx: { net: 4.5, weak: { amt: 0.35, t: 6 } } },
      { name: $t('abilities.ABILITIES.retiarius.land_the_catch'), desc: $t('abilities.ABILITIES.retiarius.nets_him_hauls_him_down_and'), look: 'haulDown', fx: { net: 4, mult: 2.2, pierce: true, stun: 1.0 } },
    ],
  },
  hoplomachus: {
    str: [
      { name: $t('abilities.ABILITIES.hoplomachus.driving_thrust'), desc: $t('abilities.ABILITIES.hoplomachus.the_spear_with_his_shoulder'), fx: { mult: 1.5, kb: 60, vs: { reel: 1.5 } } },
      { name: $t('abilities.ABILITIES.hoplomachus.shield_slam'), desc: $t('abilities.ABILITIES.hoplomachus.the_round_shield_in_the_face'), look: 'bash', fx: { mult: 0.6, stun: 1.0, kb: 65 } },
      { name: $t('abilities.ABILITIES.hoplomachus.impale'), desc: $t('abilities.ABILITIES.hoplomachus.through_armour_and_it_bleeds'), fx: { mult: 2.2, pierce: true, bleed: true } },
      { name: $t('abilities.ABILITIES.hoplomachus.shield_and_spear'), desc: $t('abilities.ABILITIES.hoplomachus.the_shield_in_his_face_and_the'), look: 'bashthrust', fx: { mult: 1.9, stun: 1.0, kb: 70 } },
      { name: $t('abilities.ABILITIES.hoplomachus.skewer'), desc: $t('abilities.ABILITIES.hoplomachus.clean_through_armour_and_out_the'), fx: { mult: 2.3, pierce: true, bleed: 2 } },
    ],
    agi: [
      { name: $t('abilities.ABILITIES.hoplomachus.spear_lunge'), desc: $t('abilities.ABILITIES.hoplomachus.a_running_thrust_launched_from'), fx: { mult: 1.5, lunge: true, kb: 60 } },
      { name: $t('abilities.ABILITIES.hoplomachus.keep_away'), desc: $t('abilities.ABILITIES.hoplomachus.sweeps_the_shaft_through'), fx: { mult: 0.6, aoe: 24, kb: 85 } },
      { name: $t('abilities.ABILITIES.hoplomachus.phalanx_step'), desc: $t('abilities.ABILITIES.hoplomachus.lunges_and_for_five_seconds'), fx: { mult: 1.3, lunge: true, buff: { t: 5, dodge: 0.2 } } },
      { name: $t('abilities.ABILITIES.hoplomachus.clear_the_ground'), desc: $t('abilities.ABILITIES.hoplomachus.sweeps_the_shaft_hard_through'), fx: { mult: 1.0, aoe: 28, stun: 0.5, kb: 90 } },
      { name: $t('abilities.ABILITIES.hoplomachus.charge_of_the_phalanx'), desc: $t('abilities.ABILITIES.hoplomachus.a_running_thrust_from_far_off'), fx: { mult: 1.9, lunge: true, stun: 0.6, buff: { t: 6, dodge: 0.25 } } },
    ],
    skl: [
      { name: $t('abilities.ABILITIES.hoplomachus.measured_thrust'), desc: $t('abilities.ABILITIES.hoplomachus.placed_not_thrown_it_cannot_be'), fx: { mult: 1.2, unblockable: true, nodge: true, vs: { bleed: 1.35 } } },
      { name: $t('abilities.ABILITIES.hoplomachus.set_spear'), desc: $t('abilities.ABILITIES.hoplomachus.for_six_seconds_he_takes_20_less'), fx: { buff: { t: 6, dr: 0.2, dmg: 0.2 } } },
      { name: 'Heart-seeker', desc: $t('abilities.ABILITIES.hoplomachus.always_a_critical_hit_and_it'), fx: { mult: 1.65, pierce: true, crit: true, vs: { reel: 1.4 } } },
      { name: $t('abilities.ABILITIES.hoplomachus.braced_spear'), desc: $t('abilities.ABILITIES.hoplomachus.for_seven_seconds_he_takes_25'), fx: { buff: { t: 7, dr: 0.25, dmg: 0.3 } } },
      { name: $t('abilities.ABILITIES.hoplomachus.eye_of_the_needle'), desc: $t('abilities.ABILITIES.hoplomachus.placed_exactly_where_he_chose'), fx: { mult: 1.6, pierce: true, crit: true, unblockable: true, nodge: true } },
    ],
  },
  dimachaerus: {
    str: [
      { name: $t('abilities.ABILITIES.dimachaerus.twin_cleave'), desc: $t('abilities.ABILITIES.dimachaerus.both_blades_one_after_the_other'), fx: { mult: 0.98, n: 2, vs: { bleed: 1.35 } } },
      { name: $t('abilities.ABILITIES.dimachaerus.butchers_cross'), desc: $t('abilities.ABILITIES.dimachaerus.a_crossing_cut_that_opens_a_vein'), look: 'cross', fx: { mult: 1.8, bleed: true } },
      { name: $t('abilities.ABILITIES.dimachaerus.frenzy'), desc: $t('abilities.ABILITIES.dimachaerus.for_seven_seconds_he_hits_35'), fx: { buff: { t: 7, dmg: 0.35, dr: -0.15 } } },
      { name: $t('abilities.ABILITIES.dimachaerus.shearing_cross'), desc: $t('abilities.ABILITIES.dimachaerus.two_crossing_cuts_through_armour'), fx: { mult: 1.4, n: 2, bleed: true, pierce: true } },
      { name: $t('abilities.ABILITIES.dimachaerus.blood_rage'), desc: $t('abilities.ABILITIES.dimachaerus.for_eight_seconds_he_hits_60'), fx: { buff: { t: 8, dmg: 0.6, haste: 0.8, dr: -0.15 } } },
    ],
    agi: [
      { name: $t('abilities.ABILITIES.dimachaerus.flurry'), desc: $t('abilities.ABILITIES.dimachaerus.three_cuts_in_the_time_of_one'), fx: { mult: 0.72, n: 3 } },
      { name: $t('abilities.ABILITIES.dimachaerus.blade_storm'), desc: $t('abilities.ABILITIES.dimachaerus.five_cuts_faster_than_the_eye'), fx: { mult: 0.66, n: 5, vs: { net: 1.3 } } },
      { name: $t('abilities.ABILITIES.dimachaerus.whirlwind'), desc: $t('abilities.ABILITIES.dimachaerus.two_cuts_at_every_foe_within'), fx: { mult: 0.8, n: 2, aoe: 26 } },
      { name: $t('abilities.ABILITIES.dimachaerus.steel_rain'), desc: $t('abilities.ABILITIES.dimachaerus.six_cuts_each_on_the_heels_of_2'), fx: { mult: 0.85, n: 6, pierce: true } },
      { name: $t('abilities.ABILITIES.dimachaerus.cyclone'), desc: $t('abilities.ABILITIES.dimachaerus.three_cuts_at_every_foe_within'), fx: { mult: 1.0, n: 3, aoe: 28 } },
    ],
    skl: [
      { name: $t('abilities.ABILITIES.dimachaerus.feint_and_cut'), desc: $t('abilities.ABILITIES.dimachaerus.the_false_blade_draws_the_guard'), fx: { mult: 1.2, unblockable: true, nodge: true, vs: { reel: 1.5 } } },
      { name: $t('abilities.ABILITIES.dimachaerus.crossed_blades'), desc: $t('abilities.ABILITIES.dimachaerus.for_five_seconds_he_parries_like'), fx: { buff: { t: 5, block: 0.28, dodge: 0.1 } } },
      { name: $t('abilities.ABILITIES.dimachaerus.thousand_cuts'), desc: $t('abilities.ABILITIES.dimachaerus.four_cuts_through_armour_every'), fx: { mult: 0.7, n: 4, pierce: true, bleed: true } },
      { name: $t('abilities.ABILITIES.dimachaerus.double_feint'), desc: $t('abilities.ABILITIES.dimachaerus.two_cuts_each_behind_a_false_one'), fx: { mult: 1.2, n: 2, unblockable: true, nodge: true } },
      { name: $t('abilities.ABILITIES.dimachaerus.flayer'), desc: $t('abilities.ABILITIES.dimachaerus.six_cuts_through_armour_every'), fx: { mult: 0.8, n: 6, pierce: true, bleed: true } },
    ],
  },
};
// What a man with no ability yet does with a full charge, and what the beasts do.
const BLOW = { id: 'blow', name: $t('abilities.BLOW.name.heavy_blow'), desc: $t('abilities.BLOW.desc.puts_his_whole_weight_behind_one'), skill: null, tier: 0, fx: { mult: 1.5, kb: 45 } };
const BEAST_MOVES = {
  boar: { id: 'boar', name: $t('abilities.BEAST_MOVES.boar.charge'), fx: { mult: 1.35, lunge: true, stun: 0.5, kb: 65 } },
  wolf: { id: 'wolf', name: $t('abilities.BEAST_MOVES.wolf.savage'), fx: { mult: 0.8, n: 2, bleed: true } },
  lion: { id: 'lion', name: $t('abilities.BEAST_MOVES.lion.pounce'), fx: { mult: 1.4, lunge: true, kb: 60 } },
  bear: { id: 'bear', name: $t('abilities.BEAST_MOVES.bear.maul'), fx: { mult: 1.6, stun: 0.5, kb: 55 } },
};
// every ability knows its own name: 'murmillo.str0' is a Murmillo's first Strength ability
for (const cls in ABILITIES) for (const sk in ABILITIES[cls]) ABILITIES[cls][sk].forEach((a, i) => Object.assign(a, { id: `${cls}.${sk}${i}`, cls, skill: sk, tier: i, at: ABILITY_AT[i] }));
function abilityById(id) {
  if (id === 'blow') return BLOW;
  const m = /^(\w+)\.(str|agi|skl)(\d)$/.exec(id || '');
  return m && ABILITIES[m[1]] ? ABILITIES[m[1]][m[2]][+m[3]] || null : null;
}

// Everything he has learned so far, best first.
function abilitiesKnown(g) {
  if (g.beast || !ABILITIES[g.cls]) return [];
  const out = [];
  for (const sk of STATS) ABILITIES[g.cls][sk].forEach(a => { if (g.stats[sk] >= a.at) out.push(a); });
  return out.sort((a, b) => b.tier - a.tier || g.stats[b.skill] - g.stats[a.skill]);
}
// The five he carries into a fight: the ones chosen for him, filled out with the best of the rest.
function abilitiesOf(g) {
  if (g.beast) return [BEAST_MOVES[g.cls] || BLOW];
  const known = abilitiesKnown(g);
  if (!known.length) return [BLOW];
  const picked = (g.abil || []).map(abilityById).filter(a => a && known.includes(a)).slice(0, ABILITY_CARRY);
  for (const a of known) { if (picked.length >= ABILITY_CARRY) break; if (!picked.includes(a)) picked.push(a); }
  return picked;
}
// Change what he carries. Only matters once he knows more than five: an ability he carries is put down
// for the best one he does not, and one he does not carry takes the place of the last.
function toggleAbility(g, id) {
  const a = abilityById(id), known = abilitiesKnown(g);
  if (!a || !known.includes(a) || known.length <= ABILITY_CARRY) return false;
  let cur = abilitiesOf(g).map(x => x.id);
  if (cur.includes(id)) { const spare = known.find(k => !cur.includes(k.id)); cur = cur.filter(x => x !== id); if (spare) cur.push(spare.id); }
  else cur = cur.slice(0, ABILITY_CARRY - 1).concat(id);
  g.abil = cur;
  return true;
}
// ---------- mastery, and the one ability a man is known for ----------
// An ability grows with use. Every time he uses it in a fight, and now and then when he spars, it counts; at 3, 8 and
// 15 uses it is Practised, Honed, Mastered, and each of those makes it 7% stronger: more damage, longer stuns, nets,
// guards and furies, more health back.
const MAST_AT = [3, 8, 15], MAST_NAMES = ['', $t('abilities.MAST_NAMES.practised'), $t('abilities.MAST_NAMES.honed'), $t('abilities.MAST_NAMES.mastered')], MAST_STEP = 0.07;
const masteryUses = (g, id) => (g && g.mast && g.mast[id]) || 0;
const masteryRank = (g, id) => { const u = masteryUses(g, id); return u >= MAST_AT[2] ? 3 : u >= MAST_AT[1] ? 2 : u >= MAST_AT[0] ? 1 : 0; };
// What the ability does in this man's hands: its plain effect, scaled by how well he has it.
function abilityFx(g, ab) {
  const r = g && !g.beast && ab.cls ? masteryRank(g, ab.id) : 0, weighted = !!ab.fx.net && !!g && !g.beast && g.traits.includes('longnet');
  if (!r && !weighted) return ab.fx;
  const k = 1 + MAST_STEP * r, x = Object.assign({}, ab.fx), r1 = v => Math.round(v * 10) / 10;
  if (weighted) x.net = x.net * 1.25;
  if (x.mult) x.mult = x.mult * k;
  if (x.stun) x.stun = r1(x.stun * k);
  if (x.net) x.net = r1(x.net * k);
  if (x.heal) x.heal = x.heal * k;
  if (x.expose) x.expose = r1(x.expose * k);
  if (x.weak) x.weak = { amt: x.weak.amt, t: r1(x.weak.t * k) };
  if (x.buff) x.buff = Object.assign({}, x.buff, { t: r1(x.buff.t * k) });
  return x;
}
// One more use of it. Returns the new rank if that use carried him up to one, and 0 otherwise.
function practise(g, id) {
  const a = abilityById(id);
  if (!g || g.beast || !a || !a.cls) return 0;
  const before = masteryRank(g, id);
  g.mast = g.mast || {}; g.mast[id] = (g.mast[id] || 0) + (g.traits.includes('quickstudy') ? 2 : 1);
  const after = masteryRank(g, id);
  return after > before ? after : 0;
}
// How long a net holds this man: a third less if his will is iron.
const netHold = (o, t) => t * (o.g.traits.includes('ironwill') ? 0.67 : 1);
// His signature: one of the five he carries, chosen for him. After he uses it his charge starts again at 30, not nothing.
const SIG_CHARGE = 30;
const signatureOf = g => { const a = g && !g.beast && g.sig ? abilityById(g.sig) : null; return a && abilitiesOf(g).includes(a) ? a : null; };
function setSignature(g, id) {
  const a = abilityById(id);
  if (!g || !a || !a.cls || !abilitiesOf(g).includes(a)) return false;
  g.sig = g.sig === id ? null : id;
  return true;
}

// The next thing each skill will teach him, for the dossier.
function abilityNext(g, sk) { return g.beast || !ABILITIES[g.cls] ? null : ABILITIES[g.cls][sk].find(a => g.stats[sk] < a.at) || null; }

// His style: the skill that stands clear above the other two, or none if two are level.
function styleOf(g) {
  if (!g || g.beast || !g.stats) return null;
  const s = g.stats, top = STATS.slice().sort((a, b) => s[b] - s[a]);
  return s[top[0]] > s[top[1]] ? top[0] : null;
}
// What a blow from a to d is multiplied by, for their styles.
function styleEdge(a, d) {
  if (!a || !d) return 1;
  return STYLE_BEATS[a] === d ? 1 + STYLE_EDGE : STYLE_BEATS[d] === a ? 1 - STYLE_EDGE : 1;
}

// ---------- in the fight ----------

// (CHARGE_RATE: everything that fills a charge fills it this many times as fast as it was first set down to.)
const CHARGE_RATE = 2;
function chargeUp(f, n) { if (!out(f)) f.charge = Math.min(100, f.charge + n * f.chargeRate * CHARGE_RATE); }

// The look of one blow of an ability landing.
function abilityHit(B, f, o, x, res) {
  const size = clamp((x.mult || 0.6) * (x.n ? 0.8 : 1), 0.5, 2.2), col = x.bleed ? '#ff9a8a' : x.pierce ? '#cfe6ff' : '#fff0c0';
  vfx(B, { k: 'arc', x: o.x, y: o.y, dir: f.facing, size, col, col2: x.bleed ? '#c22a1e' : '#e0aa3e', dur: 0.22 + size * 0.06 });
  if (res === 'hit' && (x.mult || 0) >= 1.5) { vfx(B, { k: 'flash', under: true, x: o.x, y: o.y, col: '#fff6d8', dur: 0.25 }); B.shake = Math.max(B.shake, 2.4); }
  if (x.stun && res !== 'miss' && res !== 'dodge') { vfx(B, { k: 'ring', under: true, x: o.x, y: o.y, r: 10, col: '#ffe27a', dur: 0.3 }); snd(B, 'stun', 1, o); }
  const landed = res !== 'miss' && res !== 'dodge' && res !== 'block';
  if (!landed) return;
  if (x.bleed) vfx(B, { k: 'spray', x: o.x, y: o.y, dir: f.facing, dur: 0.5 });
  if (x.pierce) vfx(B, { k: 'pierce', x: o.x, y: o.y, dir: f.facing, col: '#cfe6ff', dur: 0.32 });
  if (x.unblockable && !x.pierce) vfx(B, { k: 'shards', x: o.x, y: o.y, dur: 0.45 });
  if (x.exec && o.hp < o.maxHp * 0.4) vfx(B, { k: 'slashx', x: o.x, y: o.y, dur: 0.5 });
  else if (x.crit || (x.mult || 0) >= 1.8) vfx(B, { k: 'burst', x: o.x, y: o.y, col: '#ffe27a', size: 1.1, dur: 0.38 });
  if (x.ham) vfx(B, { k: 'legcut', x: o.x, y: o.y, dir: f.facing, dur: 0.45 });
}
function abilityStrike(B, f, foes, x) {
  const hit = [];
  for (const o of foes) {
    if (out(o)) continue;
    const an = answerOf(f, o);                 // he saw it coming, and had an answer to it
    if (an && an.kind === 'slip' && an.ok) {
      if (!an.said) { an.said = true; fxText(B, o, $t('abilities.abilityStrike.slips_it'), '#cfe0ff', 'strong'); snd(B, 'dodge', 1, o); B.exc += 0.03 * o.show; if (f.ablEntry) f.ablEntry.str = $t('abilities.abilityStrike.base_name_slips_it', { base: f.ablEntry.base, name: o.g.name }); }
      abilityHit(B, f, o, x, 'dodge'); continue;
    }
    if (an && an.kind === 'slip' && !an.said) { an.said = true; fxText(B, o, $t('abilities.abilityStrike.too_slow'), '#cfc6b4'); }
    const turn = !!an && an.kind === 'turn', br = turn || (!!an && an.kind === 'brace');
    const e = vsEdge(x, o);                    // read before the blow lands: an ability never pays for what it has itself just done
    if (f.ablEntry && (e.k || br)) f.ablEntry.tail = (e.k ? ', ' + VS_NAMES[e.k] : '') + (turn ? ', turned' : br ? ', braced' : '');      // the telling says what he was made to pay for
    const res = resolveAttack(B, f, o, { mult: x.mult * (x.exec && o.hp < o.maxHp * 0.4 ? x.exec : 1) * e.m * (br ? BRACE_DMG : 1), unblockable: x.unblockable, pierce: x.pierce, bleed: x.bleed, stun: br ? 0 : x.stun, kb: br ? 12 : x.kb, nodge: x.nodge, crit: x.crit, ham: x.ham, ability: true });
    abilityHit(B, f, o, x, res);
    const landed = res !== 'miss' && res !== 'dodge';
    if (e.k && landed) {                         // he was set up, and has paid for it
      f.paid = (f.paid || 0) + 1; B.exc += 0.04 * f.show;
      if (!f.paidSaid) { f.paidSaid = true; fxText(B, o, VS_SAY[e.k], '#ffd24a', 'strong'); vfx(B, { k: 'burst', x: o.x, y: o.y, col: '#ffd24a', size: 1.3, dur: 0.4 }); }
    }
    if (landed && !br && !out(o) && leavesIn(x).reel) o.reel = Math.max(o.reel || 0, REEL_TIME * (1 - (o.stunRes || 0)));
    if (!out(o) && landed) hit.push(o);
  }
  f.atkAnim = 1; f.slash = 0.16;
  return hit;
}
// An ability of several blows lands them one after another, a beat apart; a stun breaks it off.
function comboStep(B, f, dt) {
  const c = f.combo;
  c.t -= dt;
  if (c.t > 0) return;
  c.foes = c.foes.filter(o => !out(o));
  if (!c.foes.length) { f.combo = null; return; }
  f.facing = c.foes[0].x >= f.x ? 1 : -1;
  abilityStrike(B, f, c.foes, c.x);
  if (c.x.aoe) vfx(B, { k: 'ring', under: true, x: f.x, y: f.y, r: c.x.aoe, r0: 6, col: '#ead2a0', dur: 0.3, a: 0.6 });
  if (--c.left <= 0) { f.combo = null; f.cd = f.atkTime * ABIL_RECOVER; } else c.t = 0.13;
}

// Where the fight is being watched (B.cutins), an ability is announced before it lands: the fight holds, a band
// crosses the screen with the man's likeness and the ability's name (drawCutIn in combat.js), and only then does
// castNow do the work. Unwatched fights, and a second cast while one is already being announced, go straight through.
// Where the player is fighting with his own hands the band is kept for what concerns his own man, and is short: his
// own abilities, and one that is coming at him which he has no answer to. (One he can answer has its own moment.)
// How long each of the looks an ability may ask for lasts (sprPose and poseOf in combat.js draw them).
const LOOK_DUR = { bash: 0.4, ram: 0.45, bashthrust: 0.6, flank: 0.44, low: 0.38, hook: 0.55, cross: 0.4, haul: 0.7, haulDown: 0.7, netsweep: 0.55 };
function castAbility(B, f, ab) {
  for (const o of B.fighters) if (o.answer && o.answer.from === f) o.answer = null;      // whatever was made ready against his last one is spent
  const t = f.castAt && !out(f.castAt) ? f.castAt : f.target && !out(f.target) ? f.target : null;
  // the player's own man: the moment is held, and he raises his dome against it with his own hand (handWard in combat.js), or does not
  if (t && t.team !== f.team && askCast(B, f, ab, t, abilityFx(f.g, ab))) { f.castAt = t; f.state = 'ready'; f.move = null; return; }
  if (t && t.team !== f.team && answersTo(B, f, t, ab)) {
    if (!answerNow(B, f, ab, t, aiAnswer(B, f, t, ab))) return;
  }
  castGo(B, f, ab);
}
function castGo(B, f, ab) {
  const many = B.fighters.length > 6, t = f.castAt && !out(f.castAt) ? f.castAt : f.target;
  if (!B.cutins || B.cut || (B.hands ? f !== B.me && t !== B.me : many && f.team !== 0)) return castNow(B, f, ab);
  B.cut = { f, ab, t: 0, dur: B.hands ? HAND_CUT : f.team === 0 ? 4.7 : 2.72 };
  B.cut.ts = (B.cut.dur + 1) * 0.45;                                      // when, in the band, he lets the blow go       // your own men get the longer look
  f.charge = 100; f.state = 'ready'; f.move = null;
  snd(B, 'cutin', 1, f, f.g.beast ? 'beast' : '');
}
function castNow(B, f, ab) {
  const x = abilityFx(f.g, ab);
  let t = f.castAt && !out(f.castAt) ? f.castAt : f.target && !out(f.target) ? f.target : null;
  f.castAt = null; f.paidSaid = false;
  if (t && f.target !== t) { f.target = t; f.retarget = 1.5; }
  if (!t) for (const o of B.fighters) if (o.team !== f.team && !out(o) && (!t || Math.hypot(o.x - f.x, o.y - f.y) < Math.hypot(t.x - f.x, t.y - f.y))) t = o;
  f.charge = signatureOf(f.g) === ab ? SIG_CHARGE : 0; f.casts = (f.casts || 0) + 1; f.lastCast = ab.id; f.combo = null;
  { const up = practise(f.g, ab.id);          // it is his a little more each time; now and then it shows
    if (up && f.team === 0) { fxText(B, f, MAST_NAMES[up].toUpperCase() + '!', '#ffd24a', 'strong'); if (typeof log === 'function' && typeof G !== 'undefined' && G && G.roster && G.roster.includes(f.g)) log($t('abilities.castNow.name_has_name2_mast_names_it_is', { name: f.g.name, name2: ab.name, MAST_NAMES: MAST_NAMES[up].toLowerCase(), v: Math.round(MAST_STEP * up * 100) }), 'good'); } }
  if (f.used) f.used[ab.name] = (f.used[ab.name] || 0) + 1;
  // he calls on it: a ring of light at his feet, its name on a ribbon over his head (which takes the place of the
  // last one, if that is still there), and the fight holds its breath
  vfx(B, { k: 'ring', under: true, x: f.x, y: f.y, r: 15, col: '#ffd24a', dur: 0.45, fill: true });
  B.vfx = B.vfx.filter(v => v.k !== 'banner' || v.f !== f);
  vfx(B, { k: 'banner', f, text: ab.name.toUpperCase(), dur: 1.25 });
  B.hitstop = Math.max(B.hitstop, 0.07);
  snd(B, f.g.beast ? 'special' : x.heal ? 'heal' : x.buff && !x.mult ? (x.buff.block || x.buff.dr > 0 ? 'brace' : 'surge') : x.aoe ? 'sweep' : (x.n || 1) > 1 ? 'flurry' : x.back ? 'hop' : x.net && !x.mult ? 'special' : x.lunge || (x.mult || 0) >= 1.7 ? 'leap' : 'thrust', 1, f, f.g.beast ? 'beast' : '');
  f.ablEntry = feed(B, `${f.g.name}: ${ab.name}`, f.team, 'ability'); f.ablEntry.base = f.ablEntry.str;
  B.exc += 0.045 * f.show;
  f.state = 'ready'; f.move = null;
  const pose = (k, dur, o) => { f.pose = Object.assign({ k, t: dur, dur, fx: 0, fy: 0 }, o); };
  if (x.heal) pose('surge', 0.7);
  else if (x.buff && !x.mult) pose(x.buff.block || x.buff.dr > 0 ? 'brace' : 'surge', 0.65);
  if (x.heal) { const h = Math.round(f.maxHp * x.heal); f.hp = Math.min(f.maxHp, f.hp + h); if (f.ablEntry) f.ablEntry.str = `${f.ablEntry.base}: +${h} health`; fxText(B, f, '+' + h, '#9fd070'); vfx(B, { k: 'motes', f, col: '#9fd070', dur: 1.1 }); vfx(B, { k: 'plus', f, col: '#b8e890', dur: 1.2 }); }
  if (x.cleanse) { f.bleed = 0; netFree(B, f); f.weakT = 0; }
  if (x.buff) {
    f.buff = Object.assign({}, x.buff);
    vfx(B, { k: 'motes', f, col: x.buff.dmg > 0 && !(x.buff.dr > 0) && !x.buff.block ? '#ff8a5a' : x.buff.dr > 0 || x.buff.block ? '#8fc0ff' : '#ffe27a', dur: 0.9 });
    f.guard = Math.max(f.guard, x.buff.block ? 0.5 : 0);
    // and a picture of what kind of help it is: a guard set, fury kindled, or quickness
    if (x.buff.block || x.buff.dr > 0) vfx(B, { k: 'shield', f, col: '#8fc0ff', dur: 0.8 });
    if (x.buff.dmg > 0) vfx(B, { k: 'flame', f, dur: 0.9 });
    if (x.buff.haste || x.buff.dodge) vfx(B, { k: 'wind', f, col: '#fff6c0', dur: 0.8 });
  }
  if (!t) return;
  const dx = t.x - f.x, dy = t.y - f.y, dist = Math.hypot(dx, dy) || 0.01, x0 = f.x, y0 = f.y;
  f.facing = dx >= 0 ? 1 : -1;
  if (x.back) { fxDust(B, f.x, f.y, 5); f.x = clamp(f.x - dx / dist * 22, B.field.x0, B.field.x1); f.y = clamp(f.y - dy / dist * 10, B.field.y0, B.field.y1); vfx(B, { k: 'trail', under: true, x: x0, y: y0, x2: f.x, y2: f.y, col: B.col[f.team], dur: 0.35, f }); pose('hop', 0.42, { fx: x0 - f.x, fy: y0 - f.y }); }
  if (!(x.mult || x.net || x.weak)) return;
  // a net with no blow behind it is thrown: it flies, and may miss (as a net swung or hauled may: below)
  if (x.net && !x.mult) {
    const an = answerOf(f, t), hit = !slipped(an) && Math.random() < clamp(0.62 + f.g.stats.skl * 0.012 - t.g.stats.agi * 0.012, 0.25, 0.9);
    B.projs.push({ from: f, to: t, cast: { x: f.x, y: f.y, facing: f.facing }, x: f.x, y: f.y, t: 0, dur: 0.35, hit, snare: x.net, weak: x.weak, ab });
    snd(B, 'net', 1, f); f.atkAnim = 1; pose('throw', 0.42);
    return;
  }
  // close with him: a blow needs reach
  const go = Math.max(0, dist - f.reach * 0.85);
  if (go > 0) {
    fxDust(B, f.x, f.y, x.lunge ? 6 : 3); f.x += dx / dist * go; f.y += dy / dist * go;
    if (go > 5) vfx(B, { k: 'trail', under: true, x: x0, y: y0, x2: f.x, y2: f.y, col: x.lunge ? '#fff0c0' : B.col[f.team], dur: x.lunge ? 0.4 : 0.25, flank: ab.look === 'flank' });
    if (x.lunge) { fxDust(B, f.x, f.y, 4); vfx(B, { k: 'speed', x: x0, y: y0, x2: f.x, y2: f.y, dur: 0.4 }); }
  }
  f.x = clamp(f.x, B.field.x0, B.field.x1); f.y = clamp(f.y, B.field.y0, B.field.y1);      // wherever it took him, he is still on the sand
  // how his body goes into it: what the ability says it looks like (look: a shield driven in, a net hauled, a cut at the leg: LOOK_DUR), or
  // else a spin for a sweep, in and out for a flurry, a leap for a rush or a killing stroke, a thrust for the rest. (By the
  // ability as it is written, so that a blow made harder by practice is still the same blow.)
  {
    const n = x.n || 1, k = ab.look || (x.aoe ? 'spin' : n > 1 ? 'flurry' : ab.fx.lunge || (ab.fx.mult || 0) >= 1.7 ? 'leap' : 'thrust');
    pose(k, LOOK_DUR[k] || (k === 'spin' ? 0.5 + (n - 1) * 0.13 : k === 'flurry' ? 0.22 + n * 0.13 : k === 'leap' ? 0.44 : 0.36), { fx: x0 - f.x, fy: y0 - f.y, n });
    if (k === 'spin') { vfx(B, { k: 'arc', x: f.x, y: f.y, dir: f.facing, size: 1.6, col: '#fff0c0', col2: '#e0aa3e', dur: 0.3 }); vfx(B, { k: 'arc', x: f.x, y: f.y, dir: -f.facing, size: 1.6, col: '#fff0c0', col2: '#e0aa3e', dur: 0.42 }); }
    if (k === 'leap') vfx(B, { k: 'ring', under: true, x: f.x, y: f.y, r: 12, r0: 3, col: '#e8d8b0', dur: 0.35, a: 0.7 });
  }
  const foes = x.aoe ? B.fighters.filter(o => o.team !== f.team && !out(o) && Math.hypot(o.x - t.x, o.y - t.y) <= x.aoe) : [t];
  const was = foeStates(t);
  if (x.aoe) { vfx(B, { k: 'ring', under: true, x: t.x, y: t.y, r: x.aoe, r0: 5, col: '#f2e2b8', dur: 0.4, fill: true, w: 3 }); if ((x.mult || 0) >= 0.5) vfx(B, { k: 'cracks', under: true, x: t.x, y: t.y, r: x.aoe, dur: 0.9 }); }
  // a net swung or hauled, with a blow to follow: it catches by the same odds as one thrown. (When a hauled net caught for
  // certain, a Retiarius of 20 in every skill won 80 duels in a hundred: Drag down held a man still for the Gaff after it.)
  if (x.net) for (const o of foes) {
    const an = answerOf(f, o), got = !slipped(an) && Math.random() < clamp(0.62 + f.g.stats.skl * 0.012 - o.g.stats.agi * 0.012, 0.25, 0.9);
    if (got) { netCatch(B, o, f, x.net); fxText(B, o, 'netted', '#d8c79a'); snd(B, 'net', 1, o); if (o.state === 'windup') { o.state = 'ready'; o.move = null; } }
    else fxText(B, o, $t('abilities.castNow.net_misses'), '#cfc6b4');
  }
  const hit = abilityStrike(B, f, foes, x);
  for (const o of hit) {
    if (x.weak) { o.weakT = x.weak.t; o.weakAmt = x.weak.amt; fxText(B, o, 'weakened', '#c9b458'); vfx(B, { k: 'drip', f: o, col: '#c9b458', dur: 0.9 }); }
    if (x.expose) { o.open = Math.max(o.open, x.expose); vfx(B, { k: 'mark', f: o, col: '#ff6a3a', dur: 0.7 }); }
  }
  seesOpening(B, f, ab, t, was);
  if ((x.n || 1) > 1) f.combo = { foes, left: x.n - 1, t: 0.13, x };
  else f.cd = f.atkTime * ABIL_RECOVER;      // (he is so long coming back from it: combat.js, with the making of a blow)
}

// ---------- answering an ability ----------
// An ability aimed at the man the player fights as is held for his dome, as a blow is (askCast in combat.js). A dome
// that meets it turns it: he takes half the hurt of it and keeps his feet (no stun, no throw, no reeling), and a net
// goes by him. It costs him nothing but the doing.
// A man fighting for himself sees an ability coming too, and may spend charge on an answer to it. He may brace: he takes half
// the hurt of it and keeps his feet (no stun, no throw, no reeling). He may slip it: by his Agility against the
// other's Skill he is missed altogether, net and all, or is not. And a man holding a full charge may spend all of it
// to strike first: the ability is broken off, and the man who began it is hit, stunned and left with half his charge.
// A beast answers nothing, nor does a man stunned or in a net.
const ANSWER_COST = 40, BRACE_DMG = 0.5, FIRST_STUN = 0.8, FIRST_LEFT = 50, ANSWER_HEAVY = 0.25;
const HAND_CUT = 1.7;
const answerOf = (f, o) => o.answer && o.answer.from === f ? o.answer : null;
const slipped = an => !!an && (an.kind === 'turn' || (an.kind === 'slip' && an.ok));
const slipChance = (f, t, x) => x.nodge ? 0 : clamp(0.45 + t.g.stats.agi * 0.02 - f.g.stats.skl * 0.012, 0.2, 0.85) * (t.hamstrung ? HAMSTRUNG_DODGE : 1);
// Roughly what it would do to him if he did nothing.
function abilityHurt(f, t, x) {
  if (!x.mult) return 0;
  return Math.max(1, Math.round((f.dmg * x.mult * vsEdge(x, t).m * (x.exec && t.hp < t.maxHp * 0.4 ? x.exec : 1) * styleEdge(f.style, t.style) - (x.pierce ? 0 : t.armor)) * (x.pierce ? 1 : 1 - (t.ward || 0)))) * (x.n || 1);
}
// What he may do about it: each answer, what it costs, and why not where it cannot be done. Nothing at all if none can.
function answersTo(B, f, t, ab) {
  const x = abilityFx(f.g, ab);
  if (!t || out(t) || out(f) || t.g.beast || t.stun > 0 || t.snare > 0 || !(x.mult || x.net)) return null;
  const short = c => t.charge < c, far = Math.hypot(f.x - t.x, f.y - t.y) > t.reach * 1.6;
  const list = [
    { k: 'brace', cost: ANSWER_COST, no: !x.mult ? $t('abilities.answersTo.list.there_is_no_bracing_against_a') : short(ANSWER_COST) ? $t('abilities.answersTo.list.not_enough_charge') : '' },
    { k: 'slip', cost: ANSWER_COST, p: slipChance(f, t, x), no: x.nodge ? $t('abilities.answersTo.list.this_one_cannot_be_dodged') : short(ANSWER_COST) ? $t('abilities.answersTo.list.not_enough_charge') : '' },
    { k: 'first', cost: 100, no: short(100) ? $t('abilities.answersTo.list.needs_a_full_charge_held') : far ? $t('abilities.answersTo.list.he_is_out_of_reach') : '' },
  ];
  return list.some(a => !a.no) ? { x, list, dmg: abilityHurt(f, t, x) } : null;
}
// What a man does about it when nobody is choosing for him: nothing, unless it is a heavy thing.
function aiAnswer(B, f, t, ab) {
  const can = answersTo(B, f, t, ab); if (!can) return 'take';
  const x = can.x, ok = k => { const a = can.list.find(q => q.k === k); return a && !a.no ? a : null; };
  const heavy = can.dmg >= t.hp * 0.5 || can.dmg >= t.maxHp * ANSWER_HEAVY || (x.stun || 0) >= 1 || !!x.net || (x.mult && (x.kb || 0) >= 45 && wallThrow(B, f, t, x.kb));
  if (!heavy) return 'take';
  if (ok('first')) return 'first';
  const s = ok('slip'), b = ok('brace');
  if (s && (s.p >= 0.55 || !b)) return s.p >= 0.35 ? 'slip' : 'take';
  return b ? 'brace' : 'take';
}
// He answers. True if the ability still comes.
function answerNow(B, f, ab, t, kind) {
  const can = answersTo(B, f, t, ab), a = can && can.list.find(q => q.k === kind && !q.no);
  if (!a) return true;
  t.charge -= a.cost; t.answers = (t.answers || 0) + 1; t.facing = f.x >= t.x ? 1 : -1;
  if (kind === 'first') {
    fxText(B, t, $t('abilities.answerNow.strikes_first'), '#ffd24a', 'strong'); vfx(B, { k: 'burst', x: f.x, y: f.y, col: '#ffd24a', size: 1.2, dur: 0.4 });
    feed(B, $t('abilities.answerNow.name_strikes_first_v_never_gets', { name: t.g.name, v: f.g.beast ? $t('abilities.answerNow.the_name', { name: f.c.name.toLowerCase() }) : f.g.name, name2: ab.name }), t.team, 'ability');
    f.castAt = null; f.state = 'ready'; f.move = null; f.broken = (f.broken || 0) + 1;
    resolveAttack(B, t, f, { mult: 1, nodge: true, unblockable: true, stun: FIRST_STUN, kb: 30 }); f.charge = Math.min(f.charge, FIRST_LEFT);
    t.atkAnim = 1; t.slash = 0.16; t.cd = t.atkTime * ABIL_RECOVER; B.exc += 0.06 * t.show;
    return false;
  }
  t.answer = { kind, from: f, ok: kind === 'slip' && Math.random() < a.p };
  if (kind === 'brace') { fxText(B, t, 'braces', '#8fc0ff'); t.guard = Math.max(t.guard, 0.5); vfx(B, { k: 'shield', f: t, col: '#8fc0ff', dur: 0.8 }); snd(B, 'brace', 1, t); }
  return true;
}
// The moment an ability was held for is over (stepMoment in combat.js). Met on his dome, it is turned. If the
// player's hands went out of the fight while it was held, the man answers for himself.
function castAnswered(B, M, held, met) {
  const { f, ab } = M.cast, t = M.d;
  if (out(f)) return;
  if (out(t)) return castGo(B, f, ab);
  if (!held) { if (answerNow(B, f, ab, t, aiAnswer(B, f, t, ab))) castGo(B, f, ab); return; }
  if (met) {
    t.answer = { kind: 'turn', from: f }; t.turned = (t.turned || 0) + 1; t.answers = (t.answers || 0) + 1; t.guard = Math.max(t.guard, 0.5); t.facing = f.x >= t.x ? 1 : -1;
    fxText(B, t, 'turned', '#ffd24a', 'strong'); vfx(B, { k: 'shield', f: t, col: '#8fc0ff', dur: 0.8 }); snd(B, 'brace', 1, t);
  }
  castNow(B, f, ab);      // (he has seen it coming already: no band)
}

// What a man chooses for himself when nobody is choosing for him.
function aiPickAbility(B, f) {
  const t = f.target, hurt = f.hp / f.maxHp;
  let best = f.abl[0], bs = -1e9;
  for (const a of f.abl) {
    const x = a.fx;
    let s = (a.tier || 0) + Math.random() * 1.3 + (f.g.sig === a.id ? 0.6 : 0) + (a.cls ? masteryRank(f.g, a.id) * 0.2 : 0);
    if (x.heal) s += hurt < 0.45 ? 4 : hurt < 0.7 ? 0 : -6;
    if (x.buff && !x.mult) { s += f.buff ? -6 : (x.buff.dr > 0 || x.buff.block || x.buff.dodge) && hurt < 0.6 ? 1.5 : 0; }
    if (x.aoe && t) { const n = B.fighters.filter(o => o.team !== f.team && !out(o) && Math.hypot(o.x - t.x, o.y - t.y) <= x.aoe).length; s += n >= 3 ? 3 : n === 2 ? 1.5 : -1.5; }
    if (x.net && t && t.snare > 0) s -= 4;
    if (x.exec && t && t.hp < t.maxHp * 0.4) s += 2.5;
    if (x.ham && t && t.hamstrung) s -= 4;
    if (x.stun && t && t.state === 'windup') s += 1;
    if (x.lunge && t && Math.hypot(t.x - f.x, t.y - f.y) > f.reach * 1.5) s += 1.5;
    if (t && (x.kb || 0) >= 45 && x.mult && wallThrow(B, f, t, x.kb)) s += 2;
    if (x.back && t && backToWall(B, f, t)) s -= 3;
    if (x.vs && t && vsEdge(x, t).k) s += AI_PAY;
    else { const su = t ? setsUp(f, a, t) : null; if (su) s += su.k === 'net' ? AI_NET : AI_SET; }
    if (s > bs) { bs = s; best = a; }
  }
  return best;
}
// What an ability does, in a few short words each, for the player choosing between them.
function abilityTags(a, g) {
  const x = g ? abilityFx(g, a) : a.fx, t = [];
  if (x.mult) t.push($t('abilities.abilityTags.v_v2_damage', { v: Math.round(x.mult * 100), v2: (x.n || 1) > 1 ? ' x' + x.n : '' }));
  if (x.aoe) t.push($t('abilities.abilityTags.all_foes_near'));
  if (x.lunge) t.push($t('abilities.abilityTags.rush'));
  if (x.stun) t.push($t('abilities.abilityTags.stun_stun_s', { stun: x.stun }));
  if ((x.kb || 0) >= 60) t.push($t('abilities.abilityTags.throws_back'));
  if (x.bleed) t.push($t('abilities.abilityTags.bleed'));
  if (x.ham) t.push($t('abilities.ABILITIES.thraex.hamstring'));
  if (x.pierce) t.push($t('abilities.abilityTags.ignores_armour'));
  if (x.unblockable) t.push($t('abilities.abilityTags.unblockable'));
  if (x.nodge) t.push($t('abilities.abilityTags.cannot_be_dodged'));
  if (x.crit) t.push($t('abilities.abilityTags.sure_crit'));
  if (x.exec) t.push($t('abilities.abilityTags.finisher'));
  if (x.vs) for (const s in x.vs) t.push($t('abilities.abilityTags.v_if_vs_names', { v: Math.round((x.vs[s] - 1) * 100), VS_NAMES: VS_NAMES[s] }));
  if (x.net) t.push($t('abilities.abilityTags.net_net_s', { net: x.net }));
  if (x.weak) t.push($t('abilities.abilityTags.weakens'));
  if (x.expose) t.push($t('abilities.abilityTags.exposes'));
  if (x.back) t.push($t('abilities.abilityTags.springs_back'));
  if (x.heal) t.push($t('abilities.abilityTags.heals_v', { v: Math.round(x.heal * 100) }));
  if (x.cleanse) t.push($t('abilities.abilityTags.cleanses'));
  if (x.buff) { const b = x.buff, k = []; if (b.dr > 0) k.push($t('abilities.abilityTags.toughness')); if (b.block) k.push('Block'); if (b.dodge) k.push($t('abilities.abilityTags.dodge')); if (b.dmg > 0) k.push($t('abilities.abilityTags.fury')); if (b.haste) k.push($t('abilities.abilityTags.haste')); t.push(`${k.join(' + ') || $t('abilities.abilityTags.roused')} ${b.t}s`); }
  return t;
}
// How an ability sits with the moment: a score to rank them by, what there is to say for and against it right now,
// and roughly what it would do to the man in front of him. The same things a man weighs when he chooses for himself
// (aiPickAbility), without the dice.
function abilityRead(B, f, a) {
  const t = f.target && !out(f.target) ? f.target : null, x = abilityFx(f.g, a), hurt = f.hp / f.maxHp, notes = [];
  let s = a.tier || 0;
  const say = (v, text, good) => { s += v; notes.push([text, good]); };
  if (x.heal) { if (hurt < 0.45) say(4, $t('abilities.abilityRead.he_is_badly_hurt'), 1); else if (hurt >= 0.7) say(-6, $t('abilities.abilityRead.he_is_barely_hurt'), 0); }
  if (x.buff && !x.mult) { if (f.buff) say(-6, $t('abilities.abilityRead.he_is_already_roused'), 0); else if ((x.buff.dr > 0 || x.buff.block || x.buff.dodge) && hurt < 0.6) say(1.5, $t('abilities.abilityRead.he_could_use_the_guard'), 1); }
  if (x.aoe && t) { const n = B.fighters.filter(o => o.team !== f.team && !out(o) && Math.hypot(o.x - t.x, o.y - t.y) <= x.aoe).length; if (n >= 2) say(n >= 3 ? 3 : 1.5, $t('abilities.abilityRead.n_foes_in_reach_of_it', { n }), 1); else say(-1.5, $t('abilities.abilityRead.only_one_foe_in_reach_of_it'), 0); }
  if (x.net && t && t.snare > 0) say(-4, $t('abilities.abilityRead.he_is_already_netted'), 0);
  if (x.exec && t && t.hp < t.maxHp * 0.4) say(2.5, $t('abilities.abilityRead.he_is_failing_this_hits_far'), 1);
  if (x.ham && t && t.hamstrung) say(-4, $t('abilities.abilityRead.he_is_already_hamstrung'), 0);
  if (x.stun && t && t.state === 'windup') say(1, $t('abilities.abilityRead.breaks_the_blow_he_is_winding_up'), 1);
  if (x.lunge && t && Math.hypot(t.x - f.x, t.y - f.y) > f.reach * 1.5) say(1.5, $t('abilities.abilityRead.closes_the_distance'), 1);
  if (t && (x.kb || 0) >= 45 && x.mult && wallThrow(B, f, t, x.kb)) say(2, $t('abilities.abilityRead.throws_him_against_the_wall_hurt'), 1);
  if (x.back && t && backToWall(B, f, t)) say(-3, $t('abilities.abilityRead.there_is_no_room_behind_him'), 0);
  const e = t ? vsEdge(x, t) : { m: 1, k: null }, sets = t && !e.k ? setsUp(f, a, t) : null;
  if (e.k) say(3, $t('abilities.abilityRead.he_is_vs_names_this_hits_v', { VS_NAMES: VS_NAMES[e.k], v: Math.round((e.m - 1) * 100) }), 1);
  else if (sets) say(sets.k === 'net' ? AI_NET : AI_SET, $t('abilities.abilityRead.sets_him_up_for_name_and_brings', { name: sets.ab.name }), 1);
  let dmg = 0;
  if (x.mult && t) {
    const per = Math.max(1, Math.round((f.dmg * x.mult * e.m * (x.exec && t.hp < t.maxHp * 0.4 ? x.exec : 1) * styleEdge(f.style, t.style) - (x.pierce ? 0 : t.armor)) * (x.pierce ? 1 : 1 - (t.ward || 0))));
    dmg = per * (x.n || 1);
    if (dmg >= t.hp) say(3, $t('abilities.abilityRead.enough_to_put_him_down_if_it'), 1);
  }
  return { score: s, notes, dmg };
}
// ---------- the shout from the sand ----------
// The foes still standing, left to right, for stepping through them (faceNext, in combat.js).
const liveFoes = (B, f) => B.fighters.filter(o => o.team !== f.team && !out(o)).sort((a, b) => a.x - b.x || a.y - b.y);
