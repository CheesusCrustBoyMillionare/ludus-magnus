'use strict';
// The main story: what the uncle owed. Thirty-one years ago the old Emperor sent for the uncle's school, and on the
// morning of the final its champion, Brennus the Gaul, did not walk out. Rome never sent again, the school sank, and
// when the uncle (Mamercus) was burned, the only men at his pyre were the three he owed: the steward of Senator Aquila
// with the note of his debts, the master of the Grain Guild, who had fought for him, and Charun of the Sons of Dis.
// The story is told in four acts, one to each arena. Rules only: the record house shows where it stands (main.js).
//
// G.dynasty.saga  what the family has learned and decided, kept for an heir as the eagle's trail is:
//   ch     how far it has been told (0: nothing yet): the number of the last chapter, and 7 once the Senator's money,
//          the second half of the sixth, has been answered
//   at     the week it was told
//   said   the answer given in each chapter, by its id
//   note   the uncle's note of debt: its sum, and whether it is owed, paid or voided
//   sword  where Brennus's wooden sword is: 'yard', 'man' (with the id of the man who has it) or 'sold'
//   clues  what has been found out besides, by name
//   told   what the record house and the journal show, one line to each answer: { ch, d, t, id } (id: the chapter it
//          was told in, sagaTitle)
//   brennus  'home' once Brennus has come home to the school (murmillones train faster: trainRate, sim.js)
//   hid      the eel-men were paid to hide Glycon until the school came
//   glycon   'found' (the school has him) or 'taken' (it left him to Aquila's men)
//   witness  where Glycon is kept, the living half of the proof: 'school' (he is the medicus), 'temple' or 'guild'
//   writ     the written half: 'tablets' (Glycon's account beside the Guild's copy of the wager tablets), 'account'
//            (the account alone) or 'burned'; 'sold' once Aquila has bought it
//   offer    the Senator's offer at his table: 'open', 'taken' or 'refused'; stakes: the bout he calls is for more
//   path     how the note was settled (SAGA_PATHS); name: the uncle's name is back in the roll; aquila: 'dead'
//   steel    Aquila's armourers sell at cost (buyPrice, sim.js); boon, boonAt: the Emperor's boon, and when it was given
//   gen      the generation of the house Phileros last brought the note to
//   bought   the Senator's money was taken

// The sum Senator Aquila holds against the house, payable on the day the school is next summoned to Rome.
const SAGA_NOTE = 6000;
const newSaga = () => ({ ch: 0, at: 0, said: {}, note: { sum: SAGA_NOTE, state: 'owed' }, sword: null, clues: [], told: [] });
const sagaOf = () => G.dynasty.saga || (G.dynasty.saga = newSaga());
// The chapter told, its answer kept, and its line written in the record house.
function sagaTell(id, ch, answer, line) {
  const S = sagaOf();
  if (id === 'sagaPyre' && S.sword === 'sold') S.sword = 'yard';
  S.ch = ch; S.at = G.day; S.said[id] = answer;
  S.told.push({ ch, d: G.day, t: line, id });
  log($t('saga.sagaTell.what_the_uncle_owed_line', { line }), 'gold');
}
// Who speaks in the story and is nobody else's: his name, the house whose colours he wears (or his own, col and colD), and what is said of him
// under his face. (His face is in FOLK_SAGA, art.js.)
const SAGA_PEOPLE = {
  phileros: { name: $t('saga.SAGA_PEOPLE.phileros.phileros'), house: 'aquila', note: $t('saga.SAGA_PEOPLE.phileros.steward_to_senator_aquila') },
  brennus: { name: $t('saga.SAGA_PEOPLE.brennus.brennus_the_gaul'), col: '#8a6a3a', colD: '#58401f', note: $t('saga.SAGA_PEOPLE.brennus.champion_of_your_uncles_school') },      // (nobody's man now either)
  glycon: { name: $t('saga.SAGA_PEOPLE.glycon.glycon'), col: '#7d8a6a', colD: '#4e5a40', note: $t('saga.SAGA_PEOPLE.glycon.physician_once_of_house_aquila') },      // (nobody's man now: the colours are his own)
};
const sagaClue = k => { const S = sagaOf(); if (!S.clues.includes(k)) S.clues.push(k); };

// The chapters, in order. Each says when it may be told (when: the story as it stands, and the week), and is an event
// raised by sagaTick, never drawn by chance. Act I is the village pits; the acts after it wait for their arenas.
const SAGA = [
  // The rider from Rome, whenever he comes: the note falls due on the day the school is summoned, if it is still owed.
  { id: 'sagaRider', when: S => S.ch >= 1 && S.note.state === 'owed' && G.fame >= FINAL_FAME },
  // An heir: Phileros comes to the new gate with the note, which follows the name.
  { id: 'sagaHeirNote', when: S => S.ch >= 1 && S.note.state === 'owed' && G.dynasty.gen > (S.gen || 1) && G.day >= 3 },
  { id: 'sagaScroll', when: S => S.ch === 0 && G.tally.wins + G.tally.losses > 0 },
  { id: 'sagaStrongbox', when: S => S.ch === 1 && G.day >= S.at + 3 },
  { id: 'sagaPyre', when: S => S.ch === 2 && G.day >= S.at + 4 && (G.patrons.guild >= 20 || G.day >= S.at + 26) },
  // Act II, once the school's fame has opened the provincial arena: Charun at the tavern sends the school to the white
  // temple, where Brennus is (a story of the place, TALES.brennus, open while the chapter stands at 4); then the feast,
  // and the Senator's money.
  { id: 'sagaDis', when: S => S.ch === 3 && tier() >= 1 && G.day >= S.at + 2 },
  { id: 'sagaFeast', when: S => S.ch === 5 && G.day >= S.at + 2 },
  { id: 'sagaBribe', when: S => S.ch === 6 && G.day >= S.at + 1 },
  // Act III, once the school is known in the city: word of Glycon from the Blackmere, and the school goes for him (a
  // story of the place at the causeway, TALES.glycon, open while the chapter stands at 8); where Glycon is kept; the
  // cellar under the fallen colossus (a place with a way through it, open while the chapter stands at 10); and what is
  // done with the account found there. Aquila's men come for the school all the while (sagaPress).
  { id: 'sagaMarsh', when: S => S.ch === 7 && tier() >= 2 && G.day >= S.at + 2 },
  { id: 'sagaGlycon', when: S => S.ch === 9 && G.day >= S.at + 1 },
  { id: 'sagaAccount', when: S => S.ch === 11 && G.day >= S.at + 1 },
  // Act IV, once the Great Arena is open: the Senator's own table; and the reckoning, asked again every eight weeks
  // until it is settled or the rider from Rome comes first. The reckoning is asked only when the note can be settled
  // some way (an answer other than the last, which puts it off, can be given): with nothing to choose it waits.
  { id: 'sagaTable', when: S => S.ch === 12 && tier() >= 3 && G.day >= S.at + 2 },
  { id: 'sagaReckon', when: S => S.ch === 13 && G.day >= S.at + (S.said.sagaReckon ? 8 : 2) && EVENTS.sagaReckon.opts.slice(0, -1).some(o => o.ok({})) },
];
// Called at the end of each week (endDay, sim.js): the next chapter, if its moment has come and the school is at home
// with nothing else waiting on it.
function sagaTick() {
  if (!G.over && !G.ruin) sagaPurse();
  if (G.over || G.ruin || G.won || G.field || G.pendingEvent || isGamesDay()) return false;
  const S = sagaOf(), C = SAGA.find(c => c.when(S));
  if (!C) return sagaPressing(S) && chance(SAGA_PRESS_ODDS) && sagaPress();
  raiseEvent(C.id, EVENTS[C.id].make());
  return true;
}
// ---- 7. Aquila moves ----
// While the third act lasts (and from the Senator's money on, if it was sent back), the Senator's men come for the
// school now and then as a rival house's do, and in his house's colours: a spy, lies in the taverns, poison, fire.
// They are the events a feud brings (sim.js), raised for House Aquila whatever the feuds stand at.
const SAGA_PRESS = ['spy', 'slander', 'poison', 'arson'], SAGA_PRESS_ODDS = 0.05;
const sagaPressing = S => S.note.state === 'owed' && (S.ch >= 8 ? S.ch < 12 : S.ch === 7 && S.said.sagaBribe !== 'took');
function sagaPress() {
  const ids = SAGA_PRESS.filter(id => EVENTS[id] && ((id !== 'spy' && id !== 'poison') || fit().length > 0));
  if (!ids.length) return false;
  const id = pick(ids);
  raiseEvent(id, Object.assign(EVENTS[id].make(), { h: 'aquila' }));
  return true;
}
// The man of the school who stands highest, to be given something.
const sagaBest = () => G.roster.filter(g => !g.away).sort((a, b) => rating(b) - rating(a) || a.id - b.id)[0] || null;

addEvents({
  // ---- 1. the man with the scroll ----
  sagaScroll: { title: $t('saga.sagaScroll.title.the_man_with_the_scroll'), speaks: 'saga:phileros', can: () => true, make: () => ({}),
    text: () => `${$t('saga.sagaScroll.text.a_neat_man_in_a_blue_cloak_is', { toLocaleString: SAGA_NOTE.toLocaleString('en') })}`,
    opts: [
      { label: () => $t('saga.sagaScroll.opts.put_your_mark_beside_your_uncles'), run: () => {
        sagaTell('sagaScroll', 1, 'mark', $t('saga.sagaScroll.opts.phileros_steward_to_senator'));
        return $t('saga.sagaScroll.opts.you_sign_it_phileros_dusts_the'); } },
      { label: () => $t('saga.sagaScroll.opts.ask_why_a_debt_is_written_to'), run: () => {
        sagaClue('why');
        sagaTell('sagaScroll', 1, 'asked', $t('saga.sagaScroll.opts.phileros_brought_my_uncles_note'));
        return $t('saga.sagaScroll.opts.phileros_looks_at_you_for_a_long'); } },
      { label: () => $t('saga.sagaScroll.opts.show_him_the_gate_feud_with'), run: () => {
        feud(houseOf('aquila'), 10);
        sagaTell('sagaScroll', 1, 'gate', $t('saga.sagaScroll.opts.phileros_steward_to_senator_2'));
        return $t('saga.sagaScroll.opts.you_tell_him_to_take_his_scroll'); } },
    ] },
  // ---- 2. the strongbox ----
  sagaStrongbox: { title: $t('saga.sagaStrongbox.title.your_uncles_strongbox'), can: () => true, make: () => ({}),
    text: () => `${$t('saga.sagaStrongbox.text.clearing_out_the_back_room_of')}`,
    opts: [
      { label: () => $t('saga.sagaStrongbox.opts.hang_the_wooden_sword_in_the'), run: () => {
        const S = sagaOf(); S.sword = 'yard';
        G.roster.forEach(g => evMor(g, 4));
        sagaTell('sagaStrongbox', 2, 'yard', $t('saga.sagaStrongbox.opts.in_my_uncles_strongbox_his'));
        return $t('saga.sagaStrongbox.opts.you_hang_the_wooden_sword_on_the'); } },
      { label: () => { const g = sagaBest(); return g ? $t('saga.sagaStrongbox.opts.give_it_to_name_morale_skill', { name: g.name }) : $t('saga.sagaStrongbox.opts.give_it_to_your_best_man'); }, ok: () => !!sagaBest(), run: () => {
        const S = sagaOf(), g = sagaBest();
        S.sword = 'man'; S.swordMan = g.id;
        evMor(g, 15); addProg(g, 'skl', 2);
        sagaTell('sagaStrongbox', 2, 'man', $t('saga.sagaStrongbox.opts.in_my_uncles_strongbox_his_2', { name: g.name }));
        return `${$t('saga.sagaStrongbox.opts.you_give_the_wooden_sword_to', { name: g.name })}`; } },
      { label: () => $t('saga.sagaStrongbox.opts.sell_it_to_a_dealer_in_old_arena'), run: () => {
        const S = sagaOf(); S.sword = 'sold';
        G.denarii += 40;
        sagaTell('sagaStrongbox', 2, 'sold', $t('saga.sagaStrongbox.opts.in_my_uncles_strongbox_his_3'));
        return `${$t('saga.sagaStrongbox.opts.a_dealer_in_the_market_gives_you')}`; } },
    ] },
  // ---- 3. who came to the pyre ----
  // (a sword that was sold is brought back, whatever the answer, and hangs in the yard)
  sagaPyre: { title: $t('saga.sagaPyre.title.who_came_to_the_pyre'), speaks: 'patron:guild', can: () => true, make: () => ({}),
    text: () => {
      const S = sagaOf();
      return $t('saga.sagaPyre.text.in_the_court_of_the_temple_the', { v: S.sword === 'sold' ? $t('saga.sagaPyre.text.he_takes_something_wrapped_in') : S.sword ? $t('saga.sagaPyre.text.i_hear_you_found_brennuss_sword') : '' });
    },
    opts: [
      { label: () => $t('saga.sagaPyre.opts.press_him_for_the_rest_guild'), run: () => {
        sagaClue('feast'); favor('guild', -5);
        sagaTell('sagaPyre', 3, 'pressed', $t('saga.sagaPyre.opts.the_master_of_the_grain_guild'));
        return $t('saga.sagaPyre.opts.you_keep_at_him_at_last_angrily'); } },
      { label: () => $t('saga.sagaPyre.opts.let_him_be_guild_favour_5'), run: () => {
        favor('guild', 5);
        sagaTell('sagaPyre', 3, 'spared', $t('saga.sagaPyre.opts.the_master_of_the_grain_guild_2'));
        return $t('saga.sagaPyre.opts.not_here_you_say_and_he_lets_out'); } },
      { label: () => $t('saga.sagaPyre.opts.pay_the_clerk_of_the_record'), ok: () => G.denarii >= 60, run: () => {
        G.denarii -= 60; sagaClue('charun');
        sagaTell('sagaPyre', 3, 'copy', $t('saga.sagaPyre.opts.my_uncles_champion_was_brennus'));
        return `${$t('saga.sagaPyre.opts.the_master_of_the_guild_will_say')}`; } },
    ] },
  // ---- 4. what the god below was owed ----
  sagaDis: { title: $t('saga.sagaDis.title.what_the_god_below_was_owed'), speaks: 'house:dis', can: () => true, make: () => ({}),
    text: () => `${$t('saga.sagaDis.text.the_tavern_goes_quiet_when')}`,
    opts: [
      { label: () => $t('saga.sagaDis.opts.let_the_sons_of_dis_call_you_out'), run: () => {
        const H = houseOf('dis'); H.grudge = Math.max(H.grudge, 45);
        sagaSent('sand');
        return `${$t('saga.sagaDis.opts.the_sand_then_says_charun_and_he')}`; } },
      { label: () => $t('saga.sagaDis.opts.pay_the_god_below_200_denarii'), ok: () => G.denarii >= 200, run: () => {
        G.denarii -= 200; sagaSent('paid');
        return `${$t('saga.sagaDis.opts.you_count_out_the_coins_charun')}`; } },
      { label: () => $t('saga.sagaDis.opts.ask_the_priestess_of_nemesis'), run: () => {
        favor('temple', 3); sagaSent('temple');
        return `${$t('saga.sagaDis.opts.you_leave_charun_at_his_table')}`; } },
    ] },
  // ---- 6. the feast ----
  sagaFeast: { title: $t('saga.sagaFeast.title.the_feast_before_the_final'), speaks: 'patron:guild', can: () => true, make: () => ({}),
    text: () => {
      const S = sagaOf(), seen = S.said.sagaTemple === 'home' ? $t('saga.sagaFeast.text.you_brought_brennus_home_i_went') : $t('saga.sagaFeast.text.you_have_been_to_the_white');
      return `${$t('saga.sagaFeast.text.the_master_of_the_grain_guild', { seen })}`;
    },
    opts: [
      { label: () => $t('saga.sagaFeast.opts.ask_where_glycon_went'), run: () => {
        sagaClue('blackmere');
        sagaTell('sagaFeast', 6, 'where', $t('saga.sagaFeast.opts.the_night_before_the_final_young'));
        return $t('saga.sagaFeast.opts.nobody_has_seen_him_he_says'); } },
      { label: () => $t('saga.sagaFeast.opts.ask_why_he_kept_quiet_for_thirty'), run: () => {
        favor('guild', 3);
        sagaTell('sagaFeast', 6, 'why', $t('saga.sagaFeast.opts.the_night_before_the_final_young_2'));
        return $t('saga.sagaFeast.opts.because_half_the_grain_i_sell'); } },
      { label: () => $t('saga.sagaFeast.opts.ask_him_to_say_it_before_the'), run: () => {
        favor('guild', -3); sagaClue('witness');
        sagaTell('sagaFeast', 6, 'magistrate', $t('saga.sagaFeast.opts.the_night_before_the_final_young_3'));
        return $t('saga.sagaFeast.opts.before_the_magistrate_he_laughs'); } },
    ] },
  // ---- 6, its second half: the Senator's money ----
  sagaBribe: { title: $t('saga.sagaBribe.title.a_gift_from_the_senator'), speaks: 'saga:phileros', can: () => true, make: () => ({}),
    text: () => `${$t('saga.sagaBribe.text.phileros_is_at_your_gate_again')}`,
    opts: [
      { label: () => $t('saga.sagaBribe.opts.take_the_money_1_000_denarii'), run: () => {
        const S = sagaOf(); S.bought = true; G.denarii += 1000; feud(houseOf('aquila'), -10);
        sagaTell('sagaBribe', 7, 'took', $t('saga.sagaBribe.opts.phileros_brought_1_000_denarii'));
        return `${$t('saga.sagaBribe.opts.the_slaves_set_the_strongbox')}`; } },
      { label: () => $t('saga.sagaBribe.opts.refuse_it'), run: () => {
        sagaTell('sagaBribe', 7, 'refused', $t('saga.sagaBribe.opts.phileros_brought_1_000_denarii_2'));
        return $t('saga.sagaBribe.opts.you_tell_him_the_school_is_not'); } },
      { label: () => $t('saga.sagaBribe.opts.refuse_it_in_the_forum_where'), run: () => {
        G.fame += 15; feud(houseOf('aquila'), 20);
        sagaTell('sagaBribe', 7, 'forum', $t('saga.sagaBribe.opts.phileros_brought_1_000_denarii_3'));
        return $t('saga.sagaBribe.opts.you_walk_phileros_and_his'); } },
    ] },
}, { auto: true, saga: true });

// Chapter 4 told: the white temple is marked, and the story of the place there stands open.
function sagaSent(answer) {
  sagaTell('sagaDis', 4, answer, answer === 'temple' ? $t('saga.sagaSent.the_priestess_of_nemesis_says') : $t('saga.sagaSent.charun_priest_of_dis_came_for'));
  if (typeof wildMark === 'function') wildMark('t_brennus', 'tale');
}

// ---- 5. the white temple: a story of the place, open only while the main story stands at its fourth chapter ----
// (saga: the chapter it stands open at, so that taleSites (wilds.js) shows it then and at no other time.)
TALES.brennus = { name: $t('saga.name.the_man_on_the_temple_steps'), saga: 4,
  lore: { vigil: { 'The white temple': $t('saga.lore.vigil.brennus_still_sweeps_the_steps') },
    home: { 'The white temple': $t('saga.lore.home.somebody_else_sweeps_the_steps') },
    asked: { 'The white temple': $t('saga.lore.asked.brennus_sweeps_the_steps_and') } },
  steps: [
    { mark: $t('saga.steps.mark.the_white_temple'), who: $t('saga.steps.who.an_old_man_sweeping_the_steps'), title: $t('saga.name.the_man_on_the_temple_steps'),
      text: () => `${$t('saga.steps.text.an_old_man_in_the_grey_of_the')}`,
      opts: [
        { label: () => $t('saga.steps.opts.keep_a_weeks_vigil_with_him_at'), go: 'end', run: t => {
          t.end = 'vigil'; taleTire(8); favor('temple', 8); sagaClue('cup');
          sagaTell('sagaTemple', 5, 'vigil', $t('saga.steps.opts.brennus_is_alive_half_blind_and'));
          return $t('saga.steps.opts.your_men_sit_with_him_before_the'); } },
        { label: () => $t('saga.steps.opts.ask_him_to_come_home_to_the'), ok: () => G.patrons.temple >= 30, go: 'end', run: t => {
          t.end = 'home'; const S = sagaOf(); S.brennus = 'home';
          sagaTell('sagaTemple', 5, 'home', $t('saga.steps.opts.brennus_is_alive_half_blind_and_2'));
          return `${$t('saga.steps.opts.the_priest_asks_the_goddess_and')}`; } },
        { label: () => $t('saga.steps.opts.ask_the_priest_what_the_goddess'), go: 'end', run: t => {
          t.end = 'asked'; sagaClue('name');
          sagaTell('sagaTemple', 5, 'asked', $t('saga.steps.opts.brennus_is_alive_half_blind_and_3'));
          return $t('saga.steps.opts.nemesis_keeps_accounts_the'); } },
      ] },
  ] };

// ---- 8. the man in the marsh ----
// The Senator's hired men at the causeway: a leader of a grade above the country there, and his men (fewer if the
// school paid the eel-boy to hide Glycon until it came).
const glyconTier = id => clamp(taleTier(id) + 1, 2, 5);
const glyconFoes = id => { const t = glyconTier(id); return [questBoss(t, $t('saga.glyconFoes.vettius'), { boost: 2 })].concat(wildMen(t, Math.max(1, wildCount(t) - (sagaOf().hid ? 3 : 2)))); };
// Glycon is with the school, or Aquila's men have him: the chapter is told, and what comes next is marked.
function glyconOut(end, line) {
  const S = sagaOf(); S.glycon = end === 'left' ? 'taken' : 'found';
  sagaTell('sagaCauseway', end === 'left' ? 10 : 9, end, line);
  if (end === 'left' && typeof wildMark === 'function') wildMark('vault', 'tale');
}
TALES.glycon = { name: $t('saga.name.the_man_in_the_marsh'), saga: 8,
  lore: { saved: { 'The causeway': $t('saga.lore.saved.there_is_a_hurdle_nailed_across') },
    bought: { 'The causeway': $t('saga.lore.bought.the_greeks_hut_stands_empty_the') },
    left: { 'The causeway': $t('saga.lore.left.the_greeks_hut_has_been_burned') } },
  steps: [
    { mark: $t('saga.steps.mark.the_causeway'), danger: true, who: $t('saga.steps.who.a_greek_and_the_men_who_have'), title: $t('saga.name.the_man_in_the_marsh'),
      text: (t, id, c) => `${$t('saga.steps.text.past_the_last_stone_of_the', { skulls: skulls(glyconTier(id)), sizeUp: sizeUp(c, () => glyconFoes(id)) })}`,
      opts: [
        { label: () => $t('saga.steps.opts.fight_them_for_him'), ok: canFightNow, go: 'end', run: (t, id) => wildFight($t('saga.steps.opts.aquilas_men_at_the_causeway'), glyconFoes(id), 'camp', 'tale', { tier: glyconTier(id), day: true }),
          won: t => { t.end = 'saved'; glyconOut('saved', $t('saga.steps.opts.aquilas_men_came_for_the_greek'));
            return $t('saga.steps.opts.vettius_goes_into_the_marsh_with'); },
          lost: t => { t.wait = G.day + 6; return `<span class="dim">${$t('saga.steps.opts.aquilas_men_drive_you_back_onto')}</span>`; } },
        { label: (t, id) => $t('saga.steps.opts.pay_the_hired_men_more_than_the', { v: 100 * glyconTier(id) }), ok: (t, id) => G.denarii >= 100 * glyconTier(id), go: 'end', run: (t, id) => {
          t.end = 'bought'; G.denarii -= 100 * glyconTier(id);
          glyconOut('bought', $t('saga.steps.opts.aquilas_men_came_for_the_greek_2'));
          return $t('saga.steps.opts.vettius_counts_it_twice_the'); } },
        { label: () => $t('saga.steps.opts.leave_him_to_them_no_witness'), go: 'end', run: t => {
          t.end = 'left';
          glyconOut('left', $t('saga.steps.opts.aquilas_men_took_the_greek_past'));
          return `${$t('saga.steps.opts.you_stand_aside_vettius_nods_to')}`; } },
      ] },
  ] };

// ---- 9. where Glycon is kept, and what he hid ----
// The doctor's post filled by Glycon himself: a master of it, at a master's wage.
const SAGA_MEDICUS = { name: $t('saga.SAGA_PEOPLE.glycon.glycon'), skill: 3, wage: 7, saga: 'glycon' };
// Where Glycon is kept: the chapter is told, and the cellar under the colossus is marked.
function glyconKept(answer, line) {
  sagaOf().witness = answer;
  sagaTell('sagaGlycon', 10, answer, line);
  if (typeof wildMark === 'function') wildMark('vault', 'tale');
}
addEvents({
  // ---- 8. word from the Blackmere ----
  sagaMarsh: { title: $t('saga.sagaMarsh.title.word_from_the_blackmere'), can: () => true, make: () => ({}),
    text: () => $t('saga.sagaMarsh.text.a_boy_from_the_eel_men_of_the', { v: sagaOf().clues.includes('blackmere') ? $t('saga.sagaMarsh.text.it_is_the_greek_the_guild_master') : '' }),
    opts: [
      { label: () => $t('saga.sagaMarsh.opts.send_the_boy_home_you_are_coming'), run: () => { sagaOut('sent', $t('saga.sagaMarsh.opts.a_boy_came_from_the_blackmere')); return $t('saga.sagaMarsh.opts.the_boy_eats_everything_your'); } },
      { label: () => $t('saga.sagaMarsh.opts.pay_the_boy_to_hide_the_greek'), ok: () => G.denarii >= 40, run: () => { G.denarii -= 40; sagaOf().hid = true; sagaOut('hid', $t('saga.sagaMarsh.opts.a_boy_came_from_the_blackmere_2')); return $t('saga.sagaMarsh.opts.the_boy_bites_each_coin_the_eel'); } },
      { label: () => $t('saga.sagaMarsh.opts.ask_the_guild_master_what_he'), run: () => { favor('guild', 2); sagaClue('blackmere'); sagaOut('guild', $t('saga.sagaMarsh.opts.a_boy_came_from_the_blackmere_3')); return $t('saga.sagaMarsh.opts.the_guild_master_hears_you_out'); } },
    ] },
  // ---- 9. Glycon ----
  sagaGlycon: { title: $t('saga.sagaGlycon.title.what_was_in_the_cup'), speaks: 'saga:glycon', can: () => true, make: () => ({}),
    text: () => `${$t('saga.sagaGlycon.text.glycon_will_not_sit_down_until')}`,
    opts: [
      { label: () => G.staff.medicus && G.staff.medicus.saga !== 'glycon' ? $t('saga.sagaGlycon.opts.keep_him_at_the_school_as_your', { name: G.staff.medicus.name }) : $t('saga.sagaGlycon.opts.keep_him_at_the_school_as_your_2'), run: () => {
        const was = G.staff.medicus; G.staff.medicus = Object.assign({ since: G.day }, SAGA_MEDICUS);
        glyconKept('school', $t('saga.sagaGlycon.opts.glycon_told_me_everything_young'));
        return `${$t('saga.sagaGlycon.opts.v_glycon_moves_into_the', { v: was && was.saga !== 'glycon' ? $t('saga.sagaGlycon.opts.name_packs_his_things_with_a', { name: was.name }) : '' })}`; } },
      { label: () => $t('saga.sagaGlycon.opts.lodge_him_with_the_temple_of'), run: () => {
        favor('temple', 6);
        glyconKept('temple', $t('saga.sagaGlycon.opts.glycon_told_me_everything_young_2'));
        return $t('saga.sagaGlycon.opts.the_priestess_takes_him_in'); } },
      { label: () => $t('saga.sagaGlycon.opts.send_him_to_the_guild_master'), run: () => {
        favor('guild', 6);
        glyconKept('guild', $t('saga.sagaGlycon.opts.glycon_told_me_everything_young_3'));
        return $t('saga.sagaGlycon.opts.the_two_old_men_look_at_each'); } },
    ] },
  // ---- 9, what was found under the hand ----
  sagaAccount: { title: $t('saga.sagaAccount.title.the_account_in_lead'), can: () => true, make: () => ({}),
    text: () => $t('saga.sagaAccount.text.the_lead_box_from_under_the'),
    opts: [
      { label: () => $t('saga.sagaAccount.opts.take_it_to_the_guild_master_to'), ok: () => G.patrons.guild >= 50, run: () => {
        sagaOf().writ = 'tablets';
        sagaTell('sagaAccount', 12, 'tablets', $t('saga.sagaAccount.opts.glycons_account_was_under_the'));
        return `${$t('saga.sagaAccount.opts.the_guild_master_reads_it')}`; } },
      { label: () => $t('saga.sagaAccount.opts.keep_it_in_your_own_strongbox'), run: () => {
        sagaOf().writ = 'account';
        sagaTell('sagaAccount', 12, 'account', $t('saga.sagaAccount.opts.glycons_account_was_under_the_2'));
        return `${$t('saga.sagaAccount.opts.it_goes_into_your_uncles')}`; } },
      { label: () => $t('saga.sagaAccount.opts.burn_it_and_let_the_senator_hear'), run: () => {
        sagaOf().writ = 'burned'; feud(houseOf('aquila'), -20);
        sagaTell('sagaAccount', 12, 'burned', $t('saga.sagaAccount.opts.glycons_account_was_under_the_3'));
        return $t('saga.sagaAccount.opts.it_burns_slowly_lead_sealed'); } },
    ] },
}, { auto: true, saga: true });
// Chapter 8 told: the causeway is marked, and the story of the place there stands open.
function sagaOut(answer, line) {
  sagaTell('sagaMarsh', 8, answer, line);
  if (typeof wildMark === 'function') wildMark('t_glycon', 'tale');
}

// ---- 9. the cellar under the fallen colossus: a place with a way through it ----
// It stands at the colossus while the chapter stands at 10 (and is listed after, once broken open, as a place that is
// done): the gap between the fingers, the stair, where Aquila's lookouts wait, and the cellar, where Vettius's men are
// digging for the account. Its rooms are a ruin's, and the cellar is a room of its own (room_vault, rooms.js).
const SAGA_VAULT = $t('saga.SAGA_VAULT.the_fallen_colossus');
function sagaSites() {
  const S = typeof G !== 'undefined' && G && G.dynasty && G.dynasty.saga, p = S && (S.ch === 10 || wildMap().done.vault) && landmarkAt(SAGA_VAULT);
  return p ? [{ id: 'vault', kind: 'vault', x: p.x, y: p.y, tier: clamp(wildTier(p.x, p.y) + 1, 3, 5), name: $t('saga.sagaSites.name.the_cellar_under_the_colossus'), fixed: true }] : [];
}
const vaultTier = () => { const s = sagaSites()[0]; return s ? s.tier : 3; };
PLACE_KIND.vault = 'vault';
PLACE_TITLE.vault = $t('saga.sagaSites.name.the_cellar_under_the_colossus');
SITE_EVENT.vault = 'wPlace';
PLACE_MADE.vault = { like: 'ruin', ground: 'ruin', look: [0, 1, 0],
  to: [[1], [2], []], way: [[$t('saga.way.the_gap_between_the_fingers')], [$t('saga.way.the_stair_down')], []], row: [0, 0, 0],
  nodes: [
    { k: 'mouth', mouth: $t('saga.nodes.mouth.the_great_hand_of_the_colossus') },
    { k: 'fight', fight: $t('saga.nodes.fight.halfway_down_the_stair_three_of'), on: $t('saga.nodes.on.the_stair_goes_on_down_into_the'), foes: () => wildMen(vaultTier(), 3) },
    { k: 'heart', heart: $t('saga.nodes.heart.a_cellar_with_a_barrel_roof_dry'),
      foes: () => { const t = vaultTier(); return [questBoss(t, $t('saga.nodes.foes.septimus'), { boost: 3 })].concat(wildMen(t, Math.max(2, wildCount(t) - 2))); } },
  ] };
// The heart of it won: the account is the school's, and the next chapter is what is done with it.
PLACE_PRIZE.vault = s => {
  siteFinish(s.id);
  sagaTell('sagaVault', 11, 'found', $t('saga.top.glycons_account_was_under_the'));
  const c = round5(coinFor(30, s.tier)); G.denarii += c;
  return [`${$t('saga.top.the_lead_box_is_sealed_and_heavy')}`, `${$t('saga.top.aquilas_men_were_well_paid_their', { c })}`];
};

// =====================================================================================================
// ACT IV. THE NOTE FALLS DUE
// The Senator's table, where he offers to burn the note for the proof; the reckoning, which settles the note and the
// uncle's name one of five ways (SAGA_PATHS); the rider from Rome, if it is still owed when the summons comes; and,
// once the Emperor's Games are won, his boon (SAGA_BOONS) and the words of the winning window (sagaEnding, main.js).
// =====================================================================================================
// What the school holds against Aquila: the living half of the proof (Glycon, kept safe), and the written half.
const sagaHalves = S => (S.witness && S.witness !== 'sold' ? 1 : 0) + (S.writ === 'tablets' ? 1 : 0);
const sagaHolds = S => (S.witness && S.witness !== 'sold') || S.writ === 'tablets' || S.writ === 'account';
// The ways the note is settled: what each does (run), the line it leaves in the record house (line), what the house
// knows afterwards (after), and the last words of the winning window (end).
const SAGA_PATHS = {
  justice: { note: 'void',
    run: S => { const H = houseOf('aquila'); H.prestige = Math.floor(H.prestige / 2); H.grudge = 0; favor('guild', 10); favor('magistrate', 5); S.name = true; },
    line: $t('saga.SAGA_PATHS.justice.the_magistrate_heard_glycon_and'),
    after: $t('saga.SAGA_PATHS.justice.the_note_is_void_and_my_uncles'),
    end: $t('saga.SAGA_PATHS.justice.on_the_road_home_you_stop_at_the') },
  nemesis: { note: 'burned',
    run: S => { const H = houseOf('aquila'); H.grudge = 0; G.patrons.temple = 100; favor('magistrate', -10); S.aquila = 'dead'; },
    line: $t('saga.SAGA_PATHS.nemesis.i_gave_what_i_had_to_the'),
    after: $t('saga.SAGA_PATHS.nemesis.aquila_is_dead_and_the_note_is'),
    end: $t('saga.SAGA_PATHS.nemesis.the_priestess_sends_no_message') },
  bargain: { note: 'burned',
    run: S => { const H = houseOf('aquila'); H.grudge = 0; G.denarii += 3000; favor('guild', -15); S.writ = S.writ && S.writ !== 'burned' ? 'sold' : S.writ; if (S.witness && G.staff.medicus && G.staff.medicus.saga === 'glycon') delete G.staff.medicus; if (S.witness) S.witness = 'sold'; if (S.brennus === 'home') S.brennus = 'gone'; S.steel = true; },
    line: $t('saga.SAGA_PATHS.bargain.i_sold_aquila_what_he_wanted'),
    after: $t('saga.SAGA_PATHS.bargain.the_note_is_burned_at_aquilas'),
    end: $t('saga.SAGA_PATHS.bargain.in_the_emperors_box_two_seats') },
  pay: { note: 'paid',
    run: () => { G.denarii -= SAGA_NOTE; },
    line: $t('saga.SAGA_PATHS.pay.the_rider_from_rome_came_and'),
    after: $t('saga.SAGA_PATHS.pay.the_note_is_paid_what_i_know_of'),
    end: $t('saga.SAGA_PATHS.pay.the_note_is_paid_and_the') },
  unpaid: { note: 'taken',
    run: () => { G.denarii -= SAGA_NOTE; },
    line: $t('saga.SAGA_PATHS.unpaid.the_rider_from_rome_came_and'),
    after: $t('saga.SAGA_PATHS.unpaid.the_note_was_called_in_under_the'),
    end: $t('saga.SAGA_PATHS.unpaid.phileros_is_at_the_gate_of_the') },
};
// The note and the uncle's name are settled one way: the chapter is told, and the note is as that way leaves it.
function sagaSettle(path, answer) {
  const S = sagaOf(), P = SAGA_PATHS[path];
  P.run(S); S.path = path; S.note.state = P.note;
  sagaTell(answer || 'sagaReckon', Math.max(S.ch, 14), path, P.line);
  return P;
}
// A called bout from House Aquila fought for higher stakes, once: the Senator's table was refused. (genBouts, sim.js.)
function sagaStakesOnce() { const S = G.dynasty && G.dynasty.saga; if (!S || !S.stakes) return false; delete S.stakes; return true; }
// The Emperor's purse, a year at a time (fifty-two weeks) for as long as the house stands.
const SAGA_PURSE = 1000;
function sagaPurse() {
  const S = G.dynasty && G.dynasty.saga;
  if (!S || S.boon !== 'purse' || G.day <= S.boonAt || (G.day - S.boonAt) % 52) return false;
  G.denarii += SAGA_PURSE; log(`${$t('saga.sagaPurse.the_emperors_purse_comes_from', { SAGA_PURSE })}`, 'gold');
  return true;
}
// The boons the Emperor offers once his Games are won, if the house has gone far enough into the story to want one.
const SAGA_BOONS = {
  name: { label: $t('saga.SAGA_BOONS.name.write_the_old_name'), what: () => $t('saga.SAGA_BOONS.name.your_uncles_school_is_entered_in', { v: sagaOf().path === 'justice' ? 400 : 200 }),
    run: S => { G.fame += S.path === 'justice' ? 400 : 200; S.name = true; log($t('saga.SAGA_BOONS.name.the_emperor_has_my_uncles_school'), 'gold'); } },
  free: { label: $t('saga.SAGA_BOONS.free.free_the_old_man'), ok: S => S.ch >= 5 && S.brennus !== 'gone', what: () => $t('saga.SAGA_BOONS.free.brennus_is_made_a_citizen_of'),
    run: () => { G.roster.forEach(g => { g.morale = clamp(g.morale + 12, 0, 100); }); favor('temple', 10); log($t('saga.SAGA_BOONS.free.brennus_the_gaul_is_a_citizen_of'), 'gold'); } },
  purse: { label: $t('saga.SAGA_BOONS.purse.the_emperors_patronage'), what: () => $t('saga.SAGA_BOONS.purse.a_purse_of_saga_purse_denarii', { SAGA_PURSE }),
    run: S => { S.boonAt = G.day; log($t('saga.SAGA_BOONS.purse.the_emperor_will_send_a_purse'), 'gold'); } },
};
const sagaBoons = () => { const S = sagaOf(); return S.ch >= 3 && !S.boon && G.won ? Object.keys(SAGA_BOONS).filter(k => !SAGA_BOONS[k].ok || SAGA_BOONS[k].ok(S)) : []; };
// The boon is asked for. Says whether it was given.
function sagaBoon(k) {
  const S = sagaOf();
  if (!sagaBoons().includes(k)) return false;
  S.boon = k; SAGA_BOONS[k].run(S);
  return true;
}
// What the winning window says of the house's story: a line for how the note was settled, and the last line.
function sagaEnding() {
  const S = sagaOf();
  if (S.ch < 3) return null;
  const P = SAGA_PATHS[S.path];
  return { said: P ? P.after : $t('saga.sagaEnding.said.the_note_of_debt_is_still_owed'), last: P ? P.end : '', boons: sagaBoons() };
}
// An heir begins: the weeks the story counts from are moved onto the new house's count (shift: the weeks the old
// house stood, startHeir in sim.js), and whoever the family brought home comes with the new house.
function sagaHeir(shift) {
  const S = G.dynasty && G.dynasty.saga;
  if (!S) return;
  if (shift) { S.at -= shift; if (typeof S.boonAt === 'number') S.boonAt -= shift; }
  if (S.witness === 'school') G.staff.medicus = Object.assign({ since: G.day }, SAGA_MEDICUS);
}

addEvents({
  // ---- 10. the Senator's table ----
  sagaTable: { title: $t('saga.sagaTable.title.the_senators_table'), speaks: 'house:aquila', can: () => true, make: () => ({}),
    text: () => { const S = sagaOf(), n = sagaHalves(S);
      return `${$t('saga.sagaTable.text.the_invitation_comes_on_wax_by', { v: S.writ === 'burned' ? $t('saga.sagaTable.text.which_you_were_good_enough_to') : '', v2: n ? '' : $t('saga.sagaTable.text.which_is_not_very_much') })}`; },
    opts: [
      { label: () => $t('saga.sagaTable.opts.hear_him_out_and_leave_the_offer'), run: () => {
        const S = sagaOf(); S.offer = 'open'; const H = houseOf('aquila'); H.grudge = Math.max(H.grudge, 45);
        sagaTell('sagaTable', 13, 'heard', $t('saga.sagaTable.opts.senator_aquila_asked_me_to'));
        return `${$t('saga.sagaTable.opts.take_your_time_says_aquila_not')}`; } },
      { label: () => $t('saga.sagaTable.opts.take_his_offer_now_the_note'), ok: () => sagaHolds(sagaOf()), run: () => {
        sagaOf().offer = 'taken'; sagaSettle('bargain', 'sagaTable');
        return `${$t('saga.sagaTable.opts.aquila_holds_the_note_in_the')}`; } },
      { label: () => $t('saga.sagaTable.opts.refuse_him_at_his_own_table_feud'), run: () => {
        const S = sagaOf(); S.offer = 'refused'; S.stakes = true; houseOf('aquila').grudge = 100;
        sagaTell('sagaTable', 13, 'refused', $t('saga.sagaTable.opts.senator_aquila_asked_me_to_2'));
        return `${$t('saga.sagaTable.opts.you_put_down_your_cup_and_stand')}`; } },
    ] },
  // ---- 11. the reckoning ----
  sagaReckon: { title: $t('saga.sagaReckon.title.the_reckoning'), can: () => true, make: () => ({}),
    text: () => { const S = sagaOf(), w = S.witness && S.witness !== 'sold', t = S.writ === 'tablets', a = S.writ === 'account';
      return $t('saga.sagaReckon.text.the_note_falls_due_the_day_rome', { v: w ? `${$t('saga.sagaReckon.text.glycon_alive_and_willing_to')}` : $t('saga.sagaReckon.text.no_witness'), v2: t ? $t('saga.sagaReckon.text.and_his_account_beside_the_guild') : a ? $t('saga.sagaReckon.text.and_glycons_account_on_its_own') : $t('saga.sagaReckon.text.and_nothing_in_writing'), v3: S.offer === 'open' ? $t('saga.sagaReckon.text.aquilas_offer_still_stands') : $t('saga.sagaReckon.text.aquila_made_his_offer_once') }); },
    opts: [
      { label: () => $t('saga.sagaReckon.opts.take_the_proof_to_the_magistrate'), ok: () => sagaHalves(sagaOf()) === 2 && G.patrons.magistrate >= 50, run: () => { sagaSettle('justice'); return `${$t('saga.sagaReckon.opts.the_magistrate_hears_glycon_out')}`; } },
      { label: () => $t('saga.sagaReckon.opts.give_what_you_hold_to_the'), ok: () => sagaHolds(sagaOf()) && G.patrons.temple >= 40, run: () => { sagaSettle('nemesis'); return `${$t('saga.sagaReckon.opts.the_priestess_takes_it_without')}`; } },
      { label: () => $t('saga.sagaReckon.opts.sell_it_to_aquila_the_note'), ok: () => sagaOf().offer === 'open' && sagaHolds(sagaOf()), run: () => { sagaSettle('bargain'); return `${$t('saga.sagaReckon.opts.aquila_burns_the_note_at_his_own')}`; } },
      { label: () => $t('saga.sagaReckon.opts.not_yet_it_can_wait_ask_again_in'), run: () => { const S = sagaOf(); S.said.sagaReckon = 'wait'; S.at = G.day; return $t('saga.sagaReckon.opts.you_put_it_back_in_the_strongbox'); } },
    ] },
  // ---- the rider from Rome ----
  sagaRider: { title: $t('saga.sagaRider.title.the_rider_from_rome'), speaks: 'saga:phileros', can: () => true, make: () => ({}),
    text: () => `${$t('saga.sagaRider.text.the_emperors_rider_comes_up_the')}`,
    opts: [
      { label: () => $t('saga.sagaRider.opts.pay_it_in_full_tolocalestring', { toLocaleString: SAGA_NOTE.toLocaleString('en') }), ok: () => G.denarii >= SAGA_NOTE, run: () => { sagaRode('pay'); return $t('saga.sagaRider.opts.you_count_it_out_on_the_table_in'); } },
      { label: () => $t('saga.sagaRider.opts.let_them_take_what_there_is_what'), run: () => { sagaRode('unpaid'); return `${$t('saga.sagaRider.opts.the_magistrates_men_empty_the', { v: G.denarii < 0 ? $t('saga.sagaRider.opts.tolocalestring_denarii', { toLocaleString: (-G.denarii).toLocaleString('en') }) : $t('saga.sagaRider.opts.nothing_more'), v2: G.denarii < 0 ? $t('saga.sagaRider.opts.and_gracedays_weeks_to_find_it', { graceDays: graceDays() }) : '' })}`; } },
    ] },
  // ---- an heir: the note follows the name ----
  sagaHeirNote: { title: $t('saga.sagaHeirNote.title.the_note_follows_the_name'), speaks: 'saga:phileros', can: () => true, make: () => ({}),
    text: () => `${$t('saga.sagaHeirNote.text.the_new_house_has_been_open')}`,
    opts: [
      { label: () => $t('saga.sagaHeirNote.opts.put_your_mark_to_it'), run: () => { const S = sagaOf(); S.gen = G.dynasty.gen; return $t('saga.sagaHeirNote.opts.you_sign_phileros_blows_on_the'); } },
      { label: () => $t('saga.sagaScroll.opts.show_him_the_gate_feud_with'), run: () => { const S = sagaOf(); S.gen = G.dynasty.gen; feud(houseOf('aquila'), 10); return $t('saga.sagaHeirNote.opts.phileros_goes_the_note_does_not'); } },
    ] },
}, { auto: true, saga: true });
// The rider has come: the note is paid or taken, and the story is closed if the reckoning had not already closed it.
function sagaRode(path) {
  const S = sagaOf();
  if (!S.path) return sagaSettle(path, 'sagaRider');
  SAGA_PATHS[path].run(S); S.note.state = SAGA_PATHS[path].note;
  sagaTell('sagaRider', Math.max(S.ch, 14), path, SAGA_PATHS[path].line);
  return SAGA_PATHS[path];
}

// Where the story stands, for the record house and the journal: each chapter's line, oldest first (with its title and
// the act it belongs to), and what is waited for now.
function sagaJournal() {
  const S = sagaOf();
  if (!S.ch) return null;
  const next = S.ch === 1 ? $t('saga.sagaJournal.next.somewhere_in_the_house_there')
    : S.ch === 2 ? $t('saga.sagaJournal.next.the_master_of_the_grain_guild')
    : S.ch === 3 ? $t('saga.sagaJournal.next.the_rest_of_it_will_have_to_wait')
    : S.ch === 4 ? $t('saga.sagaJournal.next.brennus_is_at_the_white_temple')
    : S.ch === 5 ? $t('saga.sagaJournal.next.the_master_of_the_grain_guild_2')
    : S.ch === 6 ? $t('saga.sagaJournal.next.aquila_will_have_heard_by_now')
    : S.ch === 7 ? $t('saga.sagaJournal.next.to_take_this_to_the_magistrate_i')
    : S.ch === 8 ? $t('saga.sagaJournal.next.a_greek_who_sets_bones_lives')
    : S.ch === 9 ? $t('saga.sagaJournal.next.glycon_is_with_us_he_has_not_yet')
    : S.ch === 10 ? $t('saga.sagaJournal.next.glycons_account_is_buried_under')
    : S.ch === 11 ? $t('saga.sagaJournal.next.glycons_account_is_on_my_table_i')
    : S.ch === 12 ? $t('saga.sagaJournal.next.aquila_will_not_wait_for_the')
    : S.ch === 13 ? $t('saga.sagaJournal.next.the_note_falls_due_when_rome')
    : SAGA_PATHS[S.path] ? SAGA_PATHS[S.path].after : $t('saga.sagaJournal.next.the_note_is_settled');
  return { lines: S.told.map(x => ({ d: x.d, t: x.t, ch: x.ch, title: sagaTitle(x), act: sagaAct(x.ch) })), next, note: S.note, act: sagaAct(S.ch), done: !!S.path };
}

// The four acts, one to each arena, as the journal shows them (main.js): the arena each waits for (tier), the first
// chapter that is its own, and its name, which is not shown before it has begun.
const SAGA_ACTS = [
  { tier: 0, from: 1, name: $t('saga.SAGA_ACTS.name.the_note') },
  { tier: 1, from: 4, name: $t('saga.SAGA_ACTS.name.the_champion_who_did_not_walk') },
  { tier: 2, from: 8, name: $t('saga.SAGA_ACTS.name.the_physicians_account') },
  { tier: 3, from: 13, name: $t('saga.sagaReckon.title.the_reckoning') },
];
const sagaAct = ch => SAGA_ACTS.reduce((a, A, i) => ch >= A.from ? i : a, 0);
// The chapter a line was told in, by its number, for a line written down before the lines said so (migrate, sim.js).
// The tenth is the causeway if Glycon was left there; the fourteenth is the reckoning, and the rider's after it.
function sagaToldId(x, S, i) {
  const ids = [null, 'sagaScroll', 'sagaStrongbox', 'sagaPyre', 'sagaDis', 'sagaTemple', 'sagaFeast', 'sagaBribe', 'sagaMarsh', 'sagaCauseway', S.glycon === 'taken' ? 'sagaCauseway' : 'sagaGlycon', 'sagaVault', 'sagaAccount', 'sagaTable'];
  if (x.ch < ids.length) return ids[x.ch];
  return S.said.sagaReckon && S.said.sagaReckon !== 'wait' && !S.told.slice(0, i).some(y => y.ch >= 14) ? 'sagaReckon' : 'sagaRider';
}
// The title of a chapter told: its event's, or the story's of the place it was met at.
function sagaTitle(x) {
  const id = x.id || '', E = typeof EVENTS !== 'undefined' && EVENTS[id], T = typeof TALES !== 'undefined' && TALES;
  if (E && E.title) return typeof E.title === 'function' ? E.title({}) : E.title;
  if (id === 'sagaTemple' && T && T.brennus) return T.brennus.name;
  if (id === 'sagaCauseway' && T && T.glycon) return T.glycon.name;
  if (id === 'sagaVault') return SAGA_VAULT;
  return '';
}
// Those the story has brought to the school's door, as the journal shows them, each from the chapter he comes into it:
// whose face (as a page asks for one: folkSaid, main.js), his name, and what the house knows of him.
const SAGA_CAST = [
  { ch: 1, folk: 'saga:phileros', name: () => SAGA_PEOPLE.phileros.name, note: () => $t('saga.SAGA_CAST.note.steward_to_senator_aquila_he') },
  { ch: 1, folk: 'house:aquila', name: () => houseDef('aquila').lanista, note: () => $t('saga.SAGA_CAST.note.he_holds_your_uncles_note_of', { toLocaleString: sagaOf().note.sum.toLocaleString('en') }) },
  { ch: 3, folk: 'patron:guild', name: () => $t('saga.SAGA_CAST.name.the_master_of_the_grain_guild'), note: () => $t('saga.SAGA_CAST.note.he_fought_for_your_uncle_once') },
  { ch: 3, folk: 'saga:brennus', name: () => SAGA_PEOPLE.brennus.name, note: () => $t('saga.SAGA_CAST.note.your_uncles_champion_on_the') },
  { ch: 4, folk: 'house:dis', name: () => houseDef('dis').lanista, note: () => $t('saga.SAGA_CAST.note.priest_of_the_god_below_of_the') },
  { ch: 8, folk: 'saga:glycon', name: () => SAGA_PEOPLE.glycon.name, note: () => $t('saga.SAGA_CAST.note.note_a_greek_who_sets_bones', { note: SAGA_PEOPLE.glycon.note }) },
];
const sagaCast = () => { const S = sagaOf(); return SAGA_CAST.filter(c => S.ch >= c.ch); };
