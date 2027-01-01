'use strict';
// Static game data: fighting styles, origins, traits, gear, facilities.

// Three skills. Each beats one of the others (see abilities.js): Strength beats Agility, Agility beats Skill, Skill beats Strength.
const STATS = ['str', 'agi', 'skl'];
// How high a skill can be trained. A man who is made (bought, hired, met in the arena) is made no better than MADE_CAP
// in any one skill unless he is made greater than any such man could be: see madeCap, in sim.js.
const STAT_CAP = 30, MADE_CAP = 20;
const STAT_NAMES = { str: $t('data.STAT_NAMES.str.strength'), agi: $t('data.STAT_NAMES.agi.agility'), skl: $t('data.STAT_NAMES.skl.skill') };

// The five ways of fighting, each with a weapon of its own pace. Two blades strike the quickest and the shortest and lightest
// blows, the spear the slowest, the furthest and the heaviest; the sica, the gladius and the trident lie between, in that order
// (atkTime is the seconds between his blows, reach how far off he hits, dmg the weight of a blow before his Strength).
// keep: how near, as a share of his reach, a man fighting for himself lets another come before he steps back (combat.js).
// (tools/duels.js, 150 fights each way of every pairing: each style wins 43 to 55 in a hundred at budgets of 22, 40, 60 and 72,
// the most any enemy is made with. A spear that reached 30 won as many duels, but made the campaign two points easier, its fights
// with beasts above all; at 26 it is as hard as it was. The spear's shield was 0.18 until a shield's block stopped growing as
// fast with Skill (makeFighter, combat.js): at 0.21 he is where he was below 50, and no longer falls behind above it.)
const CLASSES = {
  murmillo: {
    name: $t('data.CLASSES.murmillo.murmillo'), desc: $t('data.CLASSES.murmillo.short_sword_and_a_great_shield_a'),
    reach: 15, dmg: 9.5, speed: 0.95, atkTime: 1.07, block: 0.26, dodge: 0.04, armor: 1.7,
    shield: 'big', weapon: 'gladius', helm: 'crest', bias: { str: 3, agi: 1, skl: 2 },
  },
  thraex: {
    name: $t('data.CLASSES.thraex.thraex'), desc: $t('data.CLASSES.thraex.curved_blade_and_a_small_shield'),
    reach: 14, dmg: 8.1, speed: 1.05, atkTime: 0.85, block: 0.15, dodge: 0.10, crit: 0.10, armor: 1,
    shield: 'small', weapon: 'sica', helm: 'griffin', bias: { str: 3, agi: 2, skl: 3 },
  },
  retiarius: {
    name: $t('data.CLASSES.retiarius.retiarius'), desc: $t('data.CLASSES.retiarius.trident_and_net_quick_and'),
    reach: 22, dmg: 11, speed: 1.2, atkTime: 1.1, block: 0, dodge: 0.23, armor: 0,
    shield: null, weapon: 'trident', helm: null, net: true, keep: 0.7, bias: { str: 2, agi: 3, skl: 3 },
  },
  hoplomachus: {
    name: $t('data.CLASSES.hoplomachus.hoplomachus'), desc: $t('data.CLASSES.hoplomachus.long_spear_and_round_shield_slow'),
    reach: 26, dmg: 13, speed: 1.0, atkTime: 1.5, block: 0.21, dodge: 0.08, armor: 1,
    shield: 'small', weapon: 'spear', helm: 'plume', keep: 0.6, bias: { str: 2, agi: 2, skl: 3 },
  },
  dimachaerus: {
    name: $t('data.CLASSES.dimachaerus.dimachaerus'), desc: $t('data.CLASSES.dimachaerus.two_short_blades_and_no_shield'),
    reach: 13, dmg: 5.6, speed: 1.1, atkTime: 0.4, block: 0, dodge: 0.21, armor: 0,
    shield: null, weapon: 'twin', helm: 'band', bias: { str: 3, agi: 3, skl: 1 },
  },
};

// A visiting house can say the skin of a man's people in one bit, and his hair by its place
// on their list. Keep those colours in order. The other shades travel as the colours themselves.
const ORIGINS = [
  { name: $t('data.ORIGINS.name.gaul'), skin: '#e3b48f', hair: ['#b5842d', '#7a4a1e', '#c9a24a'],
    moreSkin: ['#efc7a2', '#d89b78', '#be8363'], moreHair: ['#984526', '#40261e'],
    names: [$t('data.ORIGINS.names.brennos'), $t('data.ORIGINS.names.ambiorix'), $t('data.ORIGINS.names.dumnac'), $t('data.ORIGINS.names.vercas'), $t('data.ORIGINS.names.lugos'), $t('data.ORIGINS.names.segomar'), $t('data.ORIGINS.names.taran'), $t('data.ORIGINS.names.catuvel')] },
  { name: $t('data.ORIGINS.name.thrace'), skin: '#d9a57c', hair: ['#3a2a1c', '#5a3a22', '#1e1612'],
    moreSkin: ['#e6b792', '#bf8663', '#9f6349'], moreHair: ['#773929', '#70502b'],
    names: [$t('data.ORIGINS.names.rhesos'), $t('data.ORIGINS.names.sitalkes'), $t('data.ORIGINS.names.dromos'), $t('data.ORIGINS.names.kotys'), $t('data.ORIGINS.names.bithus'), $t('data.ORIGINS.names.zalmos'), $t('data.ORIGINS.names.teres'), $t('data.ORIGINS.names.mukas')] },
  { name: $t('data.ORIGINS.name.numidia'), skin: '#8a5a3a', hair: ['#15100d', '#241812'],
    moreSkin: ['#b67a50', '#704331', '#62392e'], moreHair: ['#361c27', '#402210', '#232331'],
    names: [$t('data.ORIGINS.names.juba'), $t('data.ORIGINS.names.massin'), $t('data.ORIGINS.names.gauda'), $t('data.ORIGINS.names.tacfar'), $t('data.ORIGINS.names.adher'), $t('data.ORIGINS.names.micip'), $t('data.ORIGINS.names.zelal'), $t('data.ORIGINS.names.narava')] },
  { name: $t('data.ORIGINS.name.germania'), skin: '#ebc3a0', hair: ['#d2b25a', '#b88a3a', '#8a5a2a'],
    moreSkin: ['#f3d1af', '#d7ab87', '#ba866c'], moreHair: ['#ecd278', '#523125'],
    names: [$t('data.ORIGINS.names.arnulf'), $t('data.ORIGINS.names.segest'), $t('data.ORIGINS.names.ingmar'), $t('data.ORIGINS.names.gund'), $t('data.ORIGINS.names.maro'), $t('data.ORIGINS.names.catual'), $t('data.ORIGINS.names.ermin'), $t('data.ORIGINS.names.wulfar')] },
  { name: $t('data.ORIGINS.name.hispania'), skin: '#c9966c', hair: ['#2a1c14', '#3c2a1c'],
    moreSkin: ['#dfb288', '#b47a52', '#965a3c'], moreHair: ['#67422d', '#77301b', '#201c23'],
    names: [$t('data.ORIGINS.names.indibil'), $t('data.ORIGINS.names.viriat'), $t('data.ORIGINS.names.corbis'), $t('data.ORIGINS.names.orsua'), $t('data.ORIGINS.names.tautal'), $t('data.ORIGINS.names.luxin'), $t('data.ORIGINS.names.caro'), $t('data.ORIGINS.names.besadin')] },
  { name: $t('data.ORIGINS.name.greece'), skin: '#d6a47a', hair: ['#2a1c14', '#4a3320', '#1a1410'],
    moreSkin: ['#e5bc93', '#bf875d', '#9f6446'], moreHair: ['#783625', '#70502a'],
    names: [$t('data.ORIGINS.names.nikandros'), $t('data.ORIGINS.names.phaidon'), $t('data.ORIGINS.names.lykos'), $t('data.ORIGINS.names.damon'), $t('data.ORIGINS.names.kleitos'), $t('data.ORIGINS.names.xanthos'), $t('data.ORIGINS.names.theron'), $t('data.ORIGINS.names.ajax')] },
  { name: $t('data.ORIGINS.name.britannia'), skin: '#ecc6a6', hair: ['#a8452a', '#7a3a1e', '#c56a32'],
    moreSkin: ['#f3d0b5', '#dba886', '#bf8765'], moreHair: ['#543222', '#dda446'],
    names: [$t('data.ORIGINS.names.cadoc'), $t('data.ORIGINS.names.brannoc'), $t('data.ORIGINS.names.tasgo'), $t('data.ORIGINS.names.cunobel'), $t('data.ORIGINS.names.addomar'), $t('data.ORIGINS.names.togod'), $t('data.ORIGINS.names.venut'), $t('data.ORIGINS.names.dubnov')] },
  { name: $t('data.ORIGINS.name.syria'), skin: '#b98660', hair: ['#18120e', '#2a1e16'],
    moreSkin: ['#dca778', '#a9714b', '#91553c'], moreHair: ['#573025', '#412924', '#201d2b'],
    names: [$t('data.ORIGINS.names.barates'), $t('data.ORIGINS.names.malchos'), $t('data.ORIGINS.names.zabdas'), $t('data.ORIGINS.names.hairan'), $t('data.ORIGINS.names.iamlik'), $t('data.ORIGINS.names.sohaem'), $t('data.ORIGINS.names.azizos'), $t('data.ORIGINS.names.bolan')] },
];

const TRAITS = {
  brute:       { name: $t('data.TRAITS.brute.brute'),       good: true,  desc: $t('data.TRAITS.brute.12_damage_slightly_easier_to_hit') },
  quick:       { name: $t('data.TRAITS.quick.quick_hands'), good: true,  desc: 'Attacks 10% faster.' },
  ironhide:    { name: $t('data.TRAITS.ironhide.ironhide'),    good: true,  desc: '+15% health.' },
  showy:       { name: $t('data.TRAITS.showy.showman'),     good: true,  desc: $t('data.TRAITS.showy.every_blow_thrills_the_crowd') },
  keen:        { name: $t('data.TRAITS.keen.keen_eye'),    good: true,  desc: $t('data.TRAITS.keen.6_chance_of_a_critical_hit') },
  disciplined: { name: $t('data.TRAITS.disciplined.disciplined'), good: true,  desc: 'Trains 20% faster.' },
  tireless:    { name: $t('data.TRAITS.tireless.tireless'),    good: true,  desc: $t('data.TRAITS.tireless.training_tires_him_30_less') },
  bloodthirsty:{ name: $t('data.TRAITS.bloodthirsty.bloodthirsty'),good: true,  desc: $t('data.TRAITS.bloodthirsty.15_damage_against_wounded_foes') },
  lionheart:   { name: $t('data.TRAITS.lionheart.lionheart'),   good: true,  desc: $t('data.TRAITS.lionheart.20_damage_when_badly_hurt') },
  lazy:        { name: $t('data.TRAITS.lazy.lazy'),        good: false, desc: 'Trains 20% slower.' },
  frail:       { name: $t('data.TRAITS.frail.frail'),       good: false, desc: $t('data.TRAITS.frail.injuries_take_50_longer_to_heal') },
  nervous:     { name: $t('data.TRAITS.nervous.nervous'),     good: false, desc: $t('data.TRAITS.nervous.5_accuracy_before_a_crowd') },
  guarded:     { name: $t('data.TRAITS.guarded.guarded'),     good: true,  desc: $t('data.TRAITS.guarded.5_to_dodge_and_block') },
  ironlungs:   { name: $t('data.TRAITS.ironlungs.iron_lungs'),  good: true,  desc: $t('data.TRAITS.ironlungs.his_charge_fills_25_faster_so_he') },
  thickskin:   { name: $t('data.TRAITS.thickskin.thick_skin'),  good: true,  desc: $t('data.TRAITS.thickskin.shrugs_2_damage_off_every_blow') },
  killer:      { name: $t('data.TRAITS.killer.killer_instinct'), good: true, desc: $t('data.TRAITS.killer.his_critical_hits_do_far_more') },
  steady:      { name: $t('data.TRAITS.steady.steady'),      good: true,  desc: $t('data.TRAITS.steady.morale_never_falls_below_half') },
  duelist:     { name: $t('data.TRAITS.duelist.duelist'),     good: true,  desc: $t('data.TRAITS.duelist.10_damage_and_4_dodge_when_he') },
  shieldmate:  { name: $t('data.TRAITS.shieldmate.shoulder_to_shoulder'), good: true, desc: $t('data.TRAITS.shieldmate.8_damage_and_takes_8_less_when') },
  opener:      { name: $t('data.TRAITS.opener.first_to_strike'), good: true, desc: $t('data.TRAITS.opener.begins_every_fight_with_his') },
  finisher:    { name: $t('data.TRAITS.finisher.finisher'),    good: true,  desc: $t('data.TRAITS.finisher.25_damage_against_a_foe_below_a') },
  fleet:       { name: $t('data.TRAITS.fleet.fleet_of_foot'), good: true, desc: $t('data.TRAITS.fleet.moves_15_faster_and_dodges_3') },
  ironwill:    { name: $t('data.TRAITS.ironwill.iron_will'),   good: true,  desc: $t('data.TRAITS.ironwill.stuns_are_30_shorter_and_nets') },
  mender:      { name: $t('data.TRAITS.mender.quick_to_mend'), good: true, desc: $t('data.TRAITS.mender.a_week_of_rest_restores_30_more') },
  quickstudy:  { name: $t('data.TRAITS.quickstudy.quick_study'), good: true,  desc: $t('data.TRAITS.quickstudy.every_use_of_an_ability_counts') },
  teacher:     { name: $t('data.TRAITS.teacher.born_teacher'), good: true, desc: $t('data.TRAITS.teacher.when_he_teaches_his_pupils_learn') },
  darling:     { name: $t('data.TRAITS.darling.the_crowds_darling'), good: true, desc: $t('data.TRAITS.darling.a_bout_he_helps_to_win_earns_20') },
  // one for each way of fighting: offered only to a man who fights that way, from Veteranus up
  testudo:     { name: $t('data.TRAITS.testudo.tortoise'),    good: true, special: true, cls: 'murmillo', desc: $t('data.TRAITS.testudo.the_murmillos_craft_8_block_and') },
  undershield: { name: $t('data.TRAITS.undershield.under_the_shield'), good: true, special: true, cls: 'thraex', desc: $t('data.TRAITS.undershield.the_thraexs_craft_his_blows_are') },
  longnet:     { name: $t('data.TRAITS.longnet.weighted_net'), good: true, special: true, cls: 'retiarius', desc: $t('data.TRAITS.longnet.the_retiariuss_craft_his_nets') },
  longreach:   { name: $t('data.TRAITS.longreach.the_long_spear'), good: true, special: true, cls: 'hoplomachus', desc: $t('data.TRAITS.longreach.the_hoplomachuss_craft_he') },
  twinfury:    { name: $t('data.TRAITS.twinfury.twin_fury'),   good: true, special: true, cls: 'dimachaerus', desc: $t('data.TRAITS.twinfury.the_dimachaeruss_craft_attacks_8') },
  laureate:    { name: $t('data.TRAITS.laureate.laureate'),    good: true,  special: true, desc: $t('data.TRAITS.laureate.a_tournament_champion_the_crowd') },
  heirblood:   { name: $t('data.TRAITS.heirblood.blood_of_the_house'), good: true, special: true, desc: $t('data.TRAITS.heirblood.8_health_the_family_has_always') },
  embittered:  { name: $t('data.TRAITS.embittered.embittered'),  good: false, special: true, desc: $t('data.TRAITS.embittered.was_promised_his_freedom_and') },
  // earned away from the ludus, on contracts
  beastslayer: { name: 'Beast-slayer', good: true, special: true, desc: $t('data.TRAITS.beastslayer.has_hunted_in_the_wild_20_damage') },
  travelled:   { name: 'Well-travelled', good: true, special: true, desc: $t('data.TRAITS.travelled.knows_the_roads_and_the_people') },
  watchful:    { name: $t('data.TRAITS.watchful.bodyguards_eye'), good: true, special: true, desc: $t('data.TRAITS.watchful.sees_the_blow_before_it_starts_3') },
  pitfighter:  { name: 'Pit-fighter',  good: true, special: true, desc: $t('data.TRAITS.pitfighter.learned_in_tavern_pits_where') },
  drillmaster: { name: $t('data.TRAITS.drillmaster.drillmaster'),  good: true, special: true, desc: $t('data.TRAITS.drillmaster.teaching_it_taught_him_every') },
  blessed:     { name: $t('data.TRAITS.blessed.favoured_of_nemesis'), good: true, special: true, desc: $t('data.TRAITS.blessed.the_crowd_has_heard_the_goddess') },
  // earned by finishing a journey of his own
  atpeace:     { name: $t('data.TRAITS.atpeace.at_peace'),     good: true, special: true, desc: $t('data.TRAITS.atpeace.the_thing_that_ate_at_him_is') },
  bloodoath:   { name: $t('data.TRAITS.bloodoath.blood_debt_paid'), good: true, special: true, desc: $t('data.TRAITS.bloodoath.he_has_killed_the_men_he_lived') },
  twoshares:   { name: $t('data.TRAITS.twoshares.fights_for_two'), good: true, special: true, desc: $t('data.TRAITS.twoshares.wears_a_dead_mans_chain_on_his') },
  provider:    { name: $t('data.TRAITS.provider.somebody_waiting'), good: true, special: true, desc: $t('data.TRAITS.provider.a_child_eats_by_what_he_wins_3') },
  oldschool:   { name: $t('data.TRAITS.oldschool.old_school'),   good: true, special: true, desc: $t('data.TRAITS.oldschool.taught_by_a_master_of_the_old') },
  // earned out in the province
  gravewise:   { name: 'Grave-wise',   good: true, special: true, desc: $t('data.TRAITS.gravewise.knows_where_the_dead_kept_their') },
  reaver:      { name: 'Outlaw-hunter', good: true, special: true, desc: $t('data.TRAITS.reaver.has_fought_where_there_is_no') },
  eaglesworn:  { name: 'Eagle-sworn',  good: true, special: true, desc: $t('data.TRAITS.eaglesworn.trains_under_the_eagle_of_the') },
  // brought by one man only, out of a story of the province
  rooted:      { name: $t('data.TRAITS.rooted.never_thrown'), good: true, special: true, desc: $t('data.TRAITS.rooted.thirty_years_of_standing_where_a') },
};

// ---------- equipment ----------
// Every piece has a rarity from F (worst) to S. A weapon fits one fighting style; a piece of armour fits whoever of the styles
// wears that piece (STYLE_KIT).
const RARITY = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
const MATERIAL = [$t('data.MATERIAL.rusted'), $t('data.MATERIAL.worn'), $t('data.MATERIAL.bronze'), $t('data.MATERIAL.iron'), $t('data.MATERIAL.steel'), $t('data.MATERIAL.gilded'), $t('data.MATERIAL.imperial')];
// What each of those looks like, wherever a piece is painted (its picture at the smith's, a man's portrait, the man on
// the sand): its main colour, its dark, its light, and the colour of its trim.
const ITEM_MAT = [
  { m: '#8a5a3c', d: '#5e3a26', l: '#b07a54', t: '#5e3a26' },   // F rusted
  { m: '#9a9486', d: '#6e685c', l: '#bdb7a8', t: '#6b4526' },   // E worn
  { m: '#c8913c', d: '#8a6226', l: '#e8b860', t: '#7e241c' },   // D bronze
  { m: '#8f979f', d: '#5f666d', l: '#b9c2cb', t: '#7e241c' },   // C iron
  { m: '#c1cad3', d: '#8691a0', l: '#eef3f7', t: '#2f6db8' },   // B steel
  { m: '#e8b545', d: '#a87a26', l: '#fbe08a', t: '#c23b2e' },   // A gilded
  { m: '#dcd0f2', d: '#8a5fc0', l: '#ffffff', t: '#e8b545' },   // S imperial
];
// The pieces out of the old stories (RELICS in wilds.js) that are each of a metal of their own, whatever their grade.
const RELIC_MAT = { crest: 4, cuirass: 4, pelt: 2, greaves: 2, vambrace: 3, tidemask: 2, wolfmantle: 3, colossus: 2, bracers: 3, bogiron: 3, girdle: 0, vinestaff: 3 };
// The bark of the hollow oak and the green of the priestess's wreath, bound with silver wire.
const GROVE_GIRDLE = { m: '#75472e', d: '#583423', c: ITEM_MAT[RELIC_MAT.girdle].m, l: ITEM_MAT[RELIC_MAT.girdle].l, h: ITEM_MAT[4].l, b: ITEM_MAT[4].m, t: '#367053', q: '#81a543', T: '#1c4036', f: '#ccdb75' };
// The iron under the peat is black except where it has been rubbed bright. Its rim is copper.
const BOG_IRON = { m: '#394152', d: '#222432', v: '#58657a', l: ITEM_MAT[RELIC_MAT.bogiron].m, t: '#c57c47', s: '#ffcc89', p: '#12121b' };
// The paint on the quarry-master's iron is that of the cutters' marks on the stone (quarryBlock).
const QUARRY_RED = '#a2412c';
const SLOTS = ['weapon', 'head', 'chest', 'legs', 'arms', 'shoulders'];
const ARMOR_SLOTS = ['head', 'chest', 'legs', 'arms', 'shoulders'];
// The pieces of armour each style wears, as they were worn in the arena: the murmillo, the thraex and the hoplomachus a helmet,
// an arm guard on the sword arm and greaves; the retiarius no helmet, an arm guard and the high guard on his shoulder (the
// galerus); the dimachaerus, who has no shield, a cuirass with his arm guards and greaves. Nobody wears what is not in his.
const STYLE_KIT = {
  murmillo: ['head', 'arms', 'legs'], thraex: ['head', 'arms', 'legs'], hoplomachus: ['head', 'arms', 'legs'],
  retiarius: ['arms', 'shoulders'], dimachaerus: ['chest', 'arms', 'legs'],
};
// price: share of the rarity's base price. share: how much of a full kit's protection this piece carries. Every style's
// kit comes to one whole (head and cuirass are each what the shoulder guard is less the arm guard), so a full kit of a
// grade guards every style alike.
const SLOT_INFO = {
  weapon:    { name: $t('data.SLOT_INFO.weapon.weapon'),    piece: '',          price: 1.3, share: 0 },
  head:      { name: $t('data.SLOT_INFO.head.head'),      piece: 'helm',      price: 0.9, share: 0.4 },
  chest:     { name: $t('data.SLOT_INFO.chest.chest'),     piece: 'cuirass',   price: 0.9, share: 0.4 },
  legs:      { name: $t('data.SLOT_INFO.legs.legs'),      piece: 'greaves',   price: 0.7, share: 0.3 },
  arms:      { name: $t('data.SLOT_INFO.arms.arms'),      piece: $t('data.SLOT_INFO.arms.arm_guard'), price: 0.7, share: 0.3 },
  shoulders: { name: $t('data.SLOT_INFO.shoulders.shoulders'), piece: 'galerus', price: 1.6, share: 0.7 },
};
const WEAPON_NAMES = { murmillo: 'gladius', thraex: 'sica', retiarius: 'trident', hoplomachus: 'spear', dimachaerus: $t('data.WEAPON_NAMES.dimachaerus.twin_blades') };
const ITEM_PRICE = [35, 65, 115, 200, 340, 560, 900];       // by rarity, before the slot's price factor
// What a weapon adds to every blow, as a share of the blow: so a grade of blade is worth as much to two quick light blades as
// to the slow heavy spear. (It was a number added to every blow, until two blades came to strike near three times a second
// and were given more by it than any other style. The shares were first what those numbers came to on a blow of the men
// who fight with each grade, and are a sixth less than that: with contracts paying twice what they did, a careful school
// in kit won every campaign it played, and at these it wins about 95 in a hundred, as it did (tools/autoplay.js).)
const WEAPON_EDGE = [0.07, 0.11, 0.16, 0.2, 0.24, 0.27, 0.31];
// What a full kit takes off every blow, as a share of it: so it is worth as much against two blades as against the spear
// (a sixth less, as the weapons are, than the number it took off came to).
// (It took a number off each blow, until two blades came to strike near three times a second as light as they are, and
// a full kit of the best took off nearly half of each of their blows and a third of the spear's.)
const ARMOR_WARD = [0.05, 0.08, 0.11, 0.14, 0.18, 0.21, 0.25];
const SMITH_NAMES = [$t('data.SMITH_NAMES.village_smith'), $t('data.SMITH_NAMES.journeyman_smith'), $t('data.SMITH_NAMES.armourer'), $t('data.SMITH_NAMES.master_armourer'), $t('data.SMITH_NAMES.imperial_armourer')];
const SMITH_COST = [250, 600, 1200, 2200];                // to reach levels 1 to 4
// chance (out of 100) of each rarity F..S appearing in his stock, by level
const SMITH_ODDS = [
  [50, 35, 15, 0, 0, 0, 0],
  [25, 35, 25, 15, 0, 0, 0],
  [0, 20, 30, 30, 17, 3, 0],
  [0, 0, 15, 30, 30, 20, 5],
  [0, 0, 0, 15, 30, 35, 20],
];

const FACILITIES = {
  barracks:  { name: $t('data.FACILITIES.barracks.barracks'),        desc: $t('data.FACILITIES.barracks.cells_for_your_fighters'), effect: l => $t('data.FACILITIES.barracks.room_for_v_gladiators', { v: 3 + 2 * l }) },
  ground:    { name: $t('data.FACILITIES.ground.training_ground'), desc: $t('data.FACILITIES.ground.posts_weights_and_a_doctore_to'), effect: l => l ? $t('data.FACILITIES.ground.every_man_trains_v_faster', { v: 20 * l }) : $t('data.FACILITIES.ground.bare_sand_no_help_to_training') },
  infirmary: { name: $t('data.FACILITIES.infirmary.infirmary'),       desc: $t('data.FACILITIES.infirmary.a_medicus_clean_linen_sour_wine'), effect: l => l ? $t('data.FACILITIES.infirmary.a_weeks_rest_restores_v_of', { v: 22 + 8 * l, v2: 4 * l }) : $t('data.FACILITIES.infirmary.a_weeks_rest_restores_22_of') },
  baths:     { name: $t('data.FACILITIES.baths.baths'),           desc: $t('data.FACILITIES.baths.hot_water_does_what_the_whip'), effect: l => $t('data.FACILITIES.baths.a_weeks_rest_sheds_v_fatigue_and', { v: 30 + 8 * l, v2: 2 + 2 * l }) },
  shrine:    { name: $t('data.FACILITIES.shrine.shrine'), desc: $t('data.FACILITIES.shrine.an_altar_of_your_own_in_the'), effect: l => l ? $t('data.FACILITIES.shrine.morale_settles_v_higher_and_the', { v: 3 * l, v2: 2 * l }) : $t('data.FACILITIES.shrine.no_shrine_the_men_pray_where') },
  stores:    { name: 'Granary & garden', desc: $t('data.FACILITIES.stores.dry_storage_a_kitchen_garden_a'), effect: l => l ? $t('data.FACILITIES.stores.food_costs_v_less', { v: 10 * l }) : $t('data.FACILITIES.stores.everything_is_bought_at_the_gate') },
  eagle:     { name: $t('data.FACILITIES.eagle.eagle'), desc: $t('data.FACILITIES.eagle.a_hunting_eagle_kept_in_a_mews'), effect: l => l ? $t('data.FACILITIES.eagle.in_the_province_you_see_v', { v: 20 * l, v2: 15 * l }) : $t('data.FACILITIES.eagle.no_bird_the_school_sees_what_a') },
  stables:   { name: 'Stables & carts', desc: $t('data.FACILITIES.stables.mules_a_wagon_and_a_boy_who'), effect: l => l ? $t('data.FACILITIES.stables.in_the_province_the_column_goes', { v: 12 * l }) : $t('data.FACILITIES.stables.the_school_marches_on_its_own') },
};
// How hard the men are worked. rate: how fast they learn. tire: what a day's drill costs them. morale: where spirits settle.
const REGIMENS = [
  { name: $t('data.REGIMENS.name.light'),  rate: 0.85, tire: 0.7, morale: 3,  what: $t('data.REGIMENS.what.short_days_and_long_meals') },
  { name: $t('data.TRAITS.steady.steady'), rate: 1,    tire: 1,   morale: 0,  what: $t('data.REGIMENS.what.the_usual_round') },
  { name: $t('data.REGIMENS.name.hard'),   rate: 1.18, tire: 1.3, morale: -5, what: $t('data.REGIMENS.what.dawn_to_dark_and_the_whip_for') },
];
const FAC_COST = [150, 400, 900, 1800];
// How far each can be improved: three levels, but for the training ground, which has a fourth (it is there that a
// skill is taken past twenty).
const FAC_MAX = { ground: 4 }, facMax = k => FAC_MAX[k] || 3;

const RATIONS = [
  { name: $t('data.RATIONS.name.gruel'),          cost: 2, morale: 35 },
  { name: 'Barley & beans', cost: 4, morale: 60 },
  { name: 'Meat & wine',    cost: 8, morale: 85 },
];

// A school is some seven days of games at each arena before its fame opens the next (played out by tools/autoplay.js). The
// fame it takes was once 100, 300, 700 and 1100, and the first three arenas were left behind in three days of games, two
// and four, with seventeen waited out at the last: a save from then has its fame put on this scale as it is opened
// (FAME_WAS, and migrate in sim.js). The men of an arena are the better as the school's name grows in it (rivalBudget).
const TIERS = [
  { name: $t('data.TIERS.name.village_pits'),      fame: 0 },
  { name: $t('data.TIERS.name.provincial_arena'),  fame: 500 },
  { name: $t('data.TIERS.name.city_amphitheatre'), fame: 2600 },
  { name: $t('data.TIERS.name.the_great_arena'),   fame: 7000 },
];
const FINAL_FAME = 15000;
const FAME_WAS = [0, 100, 300, 700, 1100];      // what opened each arena, and brought the summons, before
// To be beaten before the Emperor is not forgotten: the summons is withdrawn, and has to be earned again. (Without this
// the quickest way to win was to go up for it every games week at any odds: see tools/race.js, the plan finalBold.)
const FINAL_LOSS = 1500, FINAL_WAIT = 20;      // fame lost, and days before Rome will send again
const GAMES_EVERY = 13, MARKET_EVERY = 5;
// There are games every thirteenth week, once a season, unless the arena is shut. It is shut for thirty weeks each time
// the school's fame reaches a greater arena, while that arena is built (see arenaHold, in sim.js). Every fifth week is
// market week (the dealer, the smith, the hiring hall and the board of work all change), whatever the arena is doing.
// (The two went together, every fifth week, until the games were put a season apart.)
const MONTH = 30;                 // the weeks the arena is shut for (the name is from when a turn was a day)
const SEASON = 13;                // weeks to a season: four seasons to a year of fifty-two, beginning in spring (seasonNo, in sim.js)


const RANKS = [
  { name: $t('data.RANKS.name.tiro'), xp: 0 },
  { name: $t('data.RANKS.name.gregarius'), xp: 6 },
  { name: $t('data.RANKS.name.veteranus'), xp: 16 },
  { name: $t('data.RANKS.name.primus_palus'), xp: 32 },
  { name: $t('data.RANKS.name.champion'), xp: 55 },
  { name: $t('data.RANKS.name.invictus'), xp: 85 },
  { name: $t('data.RANKS.name.legend'), xp: 120 },
];

const STAFF_ROLES = {
  doctore: { name: $t('data.STAFF_ROLES.doctore.doctore'), desc: s => $t('data.STAFF_ROLES.doctore.training_v_fighters_may_spar', { v: 15 * s }) },
  medicus: { name: $t('data.STAFF_ROLES.medicus.medicus'), desc: s => $t('data.STAFF_ROLES.medicus.injuries_often_mend_a_week', { v: 15 * s, v2: 3 * s }) },
  cook:    { name: $t('data.STAFF_ROLES.cook.cook'),    desc: s => $t('data.STAFF_ROLES.cook.morale_settles_v_higher_a_weeks', { v: 5 * s, v2: 4 * s }) },
  scout:   { name: $t('data.STAFF_ROLES.scout.scout'),   desc: s => $t('data.STAFF_ROLES.scout.reveals_a_recruits_talent_before', { v: s >= 2 ? $t('data.STAFF_ROLES.scout.finds_an_extra_recruit') : '', v2: s >= 3 ? $t('data.STAFF_ROLES.scout.haggles_prices_down_10') : '' }) },
  unctor:  { name: $t('data.STAFF_ROLES.unctor.unctor'),  desc: s => $t('data.STAFF_ROLES.unctor.a_weeks_rest_sheds_v_more', { v: 5 * s, v2: 6 * s }) },
  dispensator: { name: $t('data.STAFF_ROLES.dispensator.dispensator'), desc: s => $t('data.STAFF_ROLES.dispensator.keeps_the_books_food_and_wages', { v: 6 * s }) },
  faber:   { name: $t('data.SMITH_NAMES.armourer'), desc: s => $t('data.STAFF_ROLES.faber.blades_he_keeps_do_tofixed_more', { toFixed: 2 * s, toFixed2: 1.5 * s }) },
};
const STAFF_GRADES = ['', $t('data.STAFF_GRADES.journeyman'), $t('data.STAFF_GRADES.seasoned'), $t('data.STAFF_GRADES.master'), $t('data.STAFF_GRADES.magister')];
// How far a man can be raised in his post: a master, but for the doctore, who has a grade above it. Nobody of that
// grade is to be hired: he is made in the school, by long service.
const STAFF_MAX = { doctore: 4 }, staffMax = role => STAFF_MAX[role] || 3;
const STAFF_NAMES = [$t('data.STAFF_NAMES.sabinus'), $t('data.STAFF_NAMES.rufus'), $t('data.STAFF_NAMES.felix'), $t('data.STAFF_NAMES.priscus'), $t('data.STAFF_NAMES.macer'), $t('data.STAFF_NAMES.celer'), $t('data.STAFF_NAMES.dama'), $t('data.STAFF_NAMES.hermes'), $t('data.STAFF_NAMES.eros'), $t('data.STAFF_NAMES.niger'), $t('data.STAFF_NAMES.philo'), $t('data.STAFF_NAMES.syrus'), $t('data.STAFF_NAMES.glaucus'), $t('data.STAFF_NAMES.stichus'), $t('data.STAFF_NAMES.onesimus'), $t('data.STAFF_NAMES.tertius')];

const PATRONS = {
  magistrate: {
    name: $t('data.PATRONS.magistrate.the_magistrate'), desc: $t('data.PATRONS.magistrate.he_stages_the_games_his_favour'),
    perk: f => $t('data.PATRONS.magistrate.purses_v_v2', { v: Math.round(f * 0.3), v2: f >= 60 ? $t('data.PATRONS.magistrate.and_an_extra_bout_at_every_games') : $t('data.PATRONS.magistrate.an_extra_bout_at_60_favour') }),
  },
  guild: {
    name: $t('data.PATRONS.guild.the_grain_guild'), desc: $t('data.PATRONS.guild.merchants_who_like_their_name'),
    perk: () => $t('data.PATRONS.guild.a_stipend_of_stipend_denarii_a', { stipend: stipend() }),
  },
  temple: {
    name: $t('data.PATRONS.temple.the_temple_of_nemesis'), desc: $t('data.PATRONS.temple.gladiators_pray_to_her_so_does'),
    perk: f => $t('data.PATRONS.temple.morale_v_the_fallen_are_spared', { v: Math.round(f / 10), v2: Math.round(f * 0.1) }),
  },
};

// The rival schools. Each has its own colours and its own way of fighting.
const HOUSES = [
  { id: 'corvinus', name: $t('data.HOUSES.name.ludus_corvinus'), lanista: $t('data.HOUSES.lanista.decimus_corvinus'), col: '#6a6c86', colD: '#3a3b52', trait: 'butchers', start: 30, rate: 9,
    blurb: $t('data.HOUSES.blurb.butchers_they_ask_for_bouts_to') },
  { id: 'vespa', name: $t('data.HOUSES.name.ludus_vespa'), lanista: $t('data.HOUSES.lanista.vibia_vespa'), col: '#c9a21e', colD: '#7d6410', trait: 'quick', start: 80, rate: 11,
    blurb: $t('data.HOUSES.blurb.net_men_and_knife_men_fast_light') },
  { id: 'ferox', name: $t('data.HOUSES.name.ludus_ferox'), lanista: $t('data.HOUSES.lanista.titus_ferox'), col: '#3f8a3a', colD: '#255423', trait: 'savage', start: 150, rate: 13,
    blurb: $t('data.HOUSES.blurb.big_men_bought_on_the_northern') },
  { id: 'dis', name: $t('data.HOUSES.name.the_sons_of_dis'), lanista: $t('data.HOUSES.lanista.charun_the_priest'), col: '#8a45ad', colD: '#522569', trait: 'fanatics', start: 250, rate: 15,
    blurb: $t('data.HOUSES.blurb.sworn_to_the_god_below_they_do') },
  { id: 'aquila', name: $t('data.HOUSES.name.house_aquila'), lanista: $t('data.HOUSES.lanista.senator_marcus_aquila'), col: '#2f6db8', colD: '#1d4577', trait: 'wealthy', start: 380, rate: 18,
    blurb: $t('data.HOUSES.blurb.old_money_every_fighter_carries') },
];

// Animals for the beast hunts. They use the same combat numbers as a fighting style.
// A reach is never less than the 12 that two living bodies are kept apart (BODY_GAP, combat.js): with less, a beast walks
// at its man for ever and seldom strikes. The wolf's was 11, and a wolf hardly bit. pw is what a beast's might is counted at
// beside a man of the same skills, for the book and for the strength told outside the walls; it is set from how the
// beast fights (the wolf's was 0.62 while it could not bite, and is 0.82 by the same measure now that it can).
const BEASTS = {
  boar: { name: $t('data.BEASTS.boar.boar'), beast: true, move: 'charge', reach: 12, dmg: 9, speed: 1.2, atkTime: 1.0, block: 0, dodge: 0.06, armor: 1,
          shield: null, weapon: 'tusks', bias: { str: 3, agi: 2, skl: 1 }, hpMult: 1.2, budget: 1.05, pw: 0.82 },
  wolf: { name: $t('data.BEASTS.wolf.wolf'), beast: true, move: null, reach: 12, dmg: 10, speed: 1.35, atkTime: 0.72, block: 0, dodge: 0.16, armor: 0,
          shield: null, weapon: 'bite', bias: { str: 2, agi: 4, skl: 2 }, hpMult: 1.0, budget: 0.95, pw: 0.82 },
  lion: { name: $t('data.BEASTS.lion.lion'), beast: true, move: 'pounce', reach: 13, dmg: 10, speed: 1.25, atkTime: 0.85, block: 0, dodge: 0.12, crit: 0.14, armor: 0,
          shield: null, weapon: 'claws', bias: { str: 3, agi: 3, skl: 2 }, hpMult: 1.1, budget: 1.0, pw: 1.0 },
  bear: { name: $t('data.BEASTS.bear.bear'), beast: true, move: 'maul', reach: 14, dmg: 11, speed: 0.95, atkTime: 1.25, block: 0, dodge: 0.03, armor: 1.5,
          shield: null, weapon: 'claws', bias: { str: 4, agi: 1, skl: 1 }, hpMult: 1.25, budget: 1.1, pw: 1.0 },
};

const FESTIVAL_EVERY = 26;      // every second games
const FESTIVALS = {
  hunt:    { name: $t('data.FESTIVALS.hunt.the_beast_hunt'), blurb: $t('data.FESTIVALS.hunt.animals_from_across_the_empire') },
  melee:   { name: $t('data.FESTIVALS.melee.the_great_melee'), blurb: $t('data.FESTIVALS.melee.a_battle_restaged_with_live') },
  funeral: { name: $t('data.FESTIVALS.funeral.funeral_games'), blurb: $t('data.FESTIVALS.funeral.a_great_man_is_dead_and_his') },
  tourney: { name: $t('data.FESTIVALS.tourney.the_laurel_tournament'), blurb: $t('data.FESTIVALS.tourney.eight_fighters_three_rounds_one') },
  triumph: { name: $t('data.FESTIVALS.triumph.a_triumph'), blurb: $t('data.FESTIVALS.triumph.a_general_is_home_from_the') },
  saturnalia: { name: $t('data.FESTIVALS.saturnalia.saturnalia'), blurb: $t('data.FESTIVALS.saturnalia.the_world_is_turned_upside_down') },
  mars: { name: $t('data.FESTIVALS.mars.the_games_of_mars'), blurb: $t('data.FESTIVALS.mars.three_rich_duels_each_open_to') },
};
// What must be won on the day to be crowned victor of each festival.
const FEST_CROWN = { hunt: 3, melee: 1, funeral: 3, tourney: 0, triumph: 2, saturnalia: 3, mars: 2 };
const ROUND_NAMES = ['Quarter-final', 'Semi-final', $t('data.ROUND_NAMES.final')];

// ---------- the dynasty ----------
// When debt takes the ludus, an heir begins again. What the family keeps comes in two kinds.

// Bought with legacy points at each succession. cost[i] is the price of level i + 1.
const LEGACY_TREE = {
  purse:  { name: $t('data.LEGACY_TREE.purse.the_family_silver'),     cost: [15, 25, 40], desc: l => $t('data.LEGACY_TREE.purse.begin_with_v_more_denarii', { v: 50 * l }) },
  blood:  { name: $t('data.LEGACY_TREE.blood.good_stock'),            cost: [15, 30, 45], desc: l => $t('data.LEGACY_TREE.blood.your_first_fighters_begin_with_v', { v: 2 * l }) },
  name:   { name: $t('data.LEGACY_TREE.name.the_family_name'),       cost: [20, 40],     desc: l => $t('data.LEGACY_TREE.name.begin_with_v_fame', { v: 125 * l }) },
  credit: { name: $t('data.LEGACY_TREE.credit.a_patient_creditor'),    cost: [15, 30],     desc: l => $t('data.LEGACY_TREE.credit.v_more_weeks_of_grace_when_in', { v: 2 * l }) },
  cells:  { name: $t('data.LEGACY_TREE.cells.deeds_to_the_cells'),    cost: [30],         desc: () => $t('data.LEGACY_TREE.cells.the_barracks_begin_one_level') },
  yard:   { name: $t('data.LEGACY_TREE.yard.the_old_training_yard'), cost: [30],         desc: () => $t('data.LEGACY_TREE.yard.the_training_ground_begins_one') },
  forge:  { name: $t('data.LEGACY_TREE.forge.the_family_smith'),      cost: [35],         desc: () => $t('data.LEGACY_TREE.forge.the_blacksmith_begins_one_level') },
};

// One of three is offered at each succession and kept for good. Higher tiers are offered to houses that got further.
const BOONS = {
  doctore:   { tier: 1, name: $t('data.BOONS.doctore.the_old_doctore'),        desc: $t('data.BOONS.doctore.he_trained_your_fathers_men_and') },
  cook:      { tier: 1, name: $t('data.BOONS.cook.the_family_cook'),        desc: $t('data.BOONS.cook.a_journeyman_cook_from_the_first') },
  magistrate:{ tier: 1, name: $t('data.BOONS.magistrate.a_friend_at_the_forum'),  desc: $t('data.BOONS.magistrate.the_magistrate_remembers_the') },
  guild:     { tier: 1, name: $t('data.BOONS.guild.an_old_partnership'),     desc: $t('data.BOONS.guild.the_grain_guild_remembers_the') },
  temple:    { tier: 1, name: $t('data.BOONS.temple.a_family_altar'),         desc: $t('data.BOONS.temple.the_temple_remembers_the_family') },
  grain:     { tier: 1, name: $t('data.BOONS.grain.a_standing_grain_order'), desc: $t('data.BOONS.grain.rations_cost_one_denarius_less') },
  blade:     { tier: 1, name: $t('data.BOONS.blade.an_heirloom_blade'),      desc: $t('data.BOONS.blade.your_first_fighter_begins_with_a') },
  scout:     { tier: 2, name: $t('data.BOONS.scout.the_familys_eye'),      desc: $t('data.BOONS.scout.a_journeyman_scout_from_the') },
  veteran:   { tier: 2, name: $t('data.BOONS.veteran.a_proven_man'),           desc: $t('data.BOONS.veteran.your_first_fighter_begins_one') },
  bargain:   { tier: 2, name: $t('data.BOONS.bargain.the_smith_owes_a_debt'),  desc: $t('data.BOONS.bargain.everything_at_the_blacksmith') },
  crowd:     { tier: 2, name: $t('data.BOONS.crowd.a_name_they_know'),       desc: $t('data.BOONS.crowd.every_victory_earns_10_more_fame') },
  third:     { tier: 2, name: $t('data.BOONS.third.a_cousins_fighter'),    desc: $t('data.BOONS.third.begin_with_three_fighters_not') },
  medicus:   { tier: 3, name: $t('data.BOONS.medicus.the_family_physician'),   desc: $t('data.BOONS.medicus.a_seasoned_medicus_from_the') },
  laurel:    { tier: 3, name: $t('data.BOONS.laurel.old_glory'),              desc: $t('data.BOONS.laurel.every_purse_you_win_is_10_richer') },
  heirblood: { tier: 3, name: $t('data.TRAITS.heirblood.blood_of_the_house'),     desc: $t('data.BOONS.heirblood.every_fighter_who_joins_your') },
  panoply:   { tier: 3, name: $t('data.BOONS.panoply.the_ancestral_panoply'),  desc: $t('data.BOONS.panoply.begin_with_a_b_grade_weapon_for') },
};
const GRACE_DAYS = 3;
