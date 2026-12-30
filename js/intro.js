'use strict';
// The opening: what is shown when a new house is founded, before its first day (intro, in main.js), and again from
// the menu whenever it is asked for. Five pictures and a line or two under each: the uncle's pyre, the letter, the
// road, the gate of the school in the rain, and the yard the next morning with the two men who came with it.
// Each picture is a place like any place of the town (PLACE_SCENES, drawn by drawPlace: its sky, its hills, the light
// of its hour and its weather), and the last is the yard itself, as it stands. The hour and the weather of each are
// pinned while it is shown (yardForce, in yard.js). Nothing here changes the game: it can be skipped at any moment.

let cine = null;      // the opening, while it is on the screen: which picture, since when, and what to do when it is over
const cineOn = () => !!cine;
// How long the picture now showing has been up, in seconds: what walks in it walks by this.
const cineU = () => !cine ? 30 : Math.max(0, performance.now() / 1000 - cine.t0);

// The two men who came with the school, if they can still be told from the rest.
function cineFounders() {
  return G.dynasty.gen === 1 ? G.roster.filter(g => (g.story || []).some(s => s.t === $t('sim.newGame.came_to_you_with_the_ludus'))) : [];
}

function cineMen() {
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w.toLowerCase();
  const men = cineFounders();
  if (men.length < 2) return $t('intro.cineMen.two_men_were_still_there_since');
  return $t('intro.cineMen.two_men_were_still_there_since_2', { name: men[0].name, an: an(CLASSES[men[0].cls].name), name2: men[1].name, an2: an(CLASSES[men[1].cls].name) });
}

// Each picture: the place painted, the hour and the weather it is pinned at, what it is (for whoever cannot see it),
// and the line under it. same: the picture before it stays, and only the line changes. title: the name of the game over it.
const CINE_OPENING = [
  { key: 'cine_pyre', force: { u: 0.675, weather: 'clear' }, alt: $t('intro.CINE_OPENING.alt.a_pyre_burning_on_a_hill_outside'),
    text: () => $t('intro.CINE_OPENING.text.your_uncle_kept_a_school_of') },
  { key: 'cine_letter', force: { u: 0.32, weather: 'clear' }, alt: $t('intro.CINE_OPENING.alt.a_counting_room_a_dusty'),
    text: () => $t('intro.CINE_OPENING.text.he_had_no_son_the_letter_that', { v: G.dynasty.gen === 1 && G.day === 1 ? G.denarii : 500 }) },
  { key: 'cine_road', force: { u: 0.42, weather: 'wind' }, alt: $t('intro.CINE_OPENING.alt.a_paved_road_through_dry_country'),
    text: () => $t('intro.CINE_OPENING.text.it_was_six_days_on_the_road_and') },
  { key: 'cine_gate', force: { u: 0.625, weather: 'rain' }, alt: $t('intro.CINE_OPENING.alt.the_wall_of_the_school_in_the'),
    text: () => $t('intro.CINE_OPENING.text.this_is_what_it_was_worth_the') },
  { key: 'ludus', force: { u: 0.035, weather: 'clear' }, alt: $t('intro.CINE_OPENING.alt.the_yard_of_the_school_early_the'),
    text: cineMen },
  { key: 'ludus', same: true, title: true, force: { u: 0.035, weather: 'clear' }, alt: $t('intro.CINE_OPENING.alt.the_yard_of_the_school_early_the'),
    text: () => $t('intro.CINE_OPENING.text.there_are_games_once_a_season') },
];

// The first sight of the arena: shown the first time the lanista of a new house goes in at its door (cineFirst), as it
// stood that day, whatever it has grown to since. pose: what is made to seem so while a picture is painted, and put
// back at once (the fame of the school, which is what the arena is built by; and a games week).
const CINE_ARENA = [
  { key: 'arena', force: { u: 0.2, weather: 'clear' }, pose: { fame: 0 }, alt: $t('intro.CINE_ARENA.alt.the_arena_from_the_street_a'),
    text: () => $t('intro.CINE_ARENA.text.the_town_calls_it_the_arena_it') },
  { key: 'cine_pit', force: { u: 0.1, weather: 'clear' }, alt: $t('intro.CINE_ARENA.alt.inside_it_early_the_sand_empty'),
    text: () => $t('intro.CINE_ARENA.text.twelve_weeks_in_thirteen_there') },
  { key: 'cine_pit_full', force: { u: 0.34, weather: 'clear' }, alt: $t('intro.CINE_ARENA.alt.the_same_pit_on_a_games_week'),
    text: () => $t('intro.CINE_ARENA.text.on_the_thirteenth_once_a_season') },
  { key: 'arena', force: { u: 0.6, weather: 'clear' }, pose: { fame: FINAL_FAME, games: true }, alt: $t('intro.CINE_ARENA.alt.a_great_arena_of_white_stone'),
    text: () => $t('intro.CINE_ARENA.text.there_are_greater_arenas_in') },
];
// The Emperor sends for the school: shown when its fame first reaches what brings his games (cineFirst). It is the
// opening again, the other way about: the gate, which shuts now; a letter; the same road, back up it; and what is at the end of it.
const cineMarchers = () => G.roster.filter(g => !g.away);
const CINE_SUMMONS = [
  { key: 'cine_gate_shut', force: { u: 0.688, weather: 'clear' }, alt: $t('intro.CINE_SUMMONS.alt.the_gate_of_the_school_at_dusk'),
    text: () => $t('intro.CINE_SUMMONS.text.a_rider_came_to_the_gate_at_dusk') },
  { key: 'cine_letter_rome', force: { u: 0.695, weather: 'clear' }, alt: $t('intro.CINE_SUMMONS.alt.your_counting_room_by_lamplight'),
    text: () => $t('intro.CINE_SUMMONS.text.the_letter_was_four_lines_long') },
  { key: 'cine_road_back', force: { u: 0.3, weather: 'clear' }, alt: $t('intro.CINE_SUMMONS.alt.the_same_paved_road_walked_the'),
    text: () => { const n = cineMarchers().length; return $t('intro.CINE_SUMMONS.text.it_is_six_days_by_the_same_road', { v: n === 1 ? $t('intro.CINE_SUMMONS.text.one_man') : n > 1 ? $t('intro.CINE_SUMMONS.text.v_men', { v: ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || n }) : $t('intro.CINE_SUMMONS.text.a_school') }); } },
  { key: 'arena', force: { u: 0.36, weather: 'clear' }, pose: { fame: FINAL_FAME, games: true }, alt: $t('intro.CINE_SUMMONS.alt.the_great_arena_four_storeys_of'),
    text: () => $t('intro.CINE_SUMMONS.text.the_great_arena_holds_fifty') },
  { key: 'arena', same: true, force: { u: 0.36, weather: 'clear' }, pose: { fame: FINAL_FAME, games: true }, alt: $t('intro.CINE_SUMMONS.alt.the_great_arena_four_storeys_of'),
    text: () => $t('intro.CINE_SUMMONS.text.his_games_are_fought_on_a_games') },
];
// The fall of the house, and the heir: shown when the heir begins (ruinstart, in main.js), between the succession and
// the first notice of the new house. What it tells is what happened: how the house fell (the creditors, or the cells
// empty), and the man who was got out, if one was. Those are kept with the family (G.dynasty.fell) when it happens, so
// that it can be shown again; an older save that fell before this was written is told the commoner story.
function cineFallList() {
  const D = G.dynasty || {}, F = D.fell || {}, empty = F.why === 'empty' || F.why === 'field', out = [];      // (a house whose lanista did not come back from the province is shut up as an empty one is)
  if (F.man) out.push({ key: 'cine_postern', force: { u: 0.84, weather: 'clear' }, alt: $t('intro.cineFallList.alt.the_back_wall_of_the_school_by'),
    text: () => $t('intro.cineFallList.text.v_one_man_went_out_by_the', { v: empty ? $t('intro.cineFallList.text.before_the_gate_was_chained') : $t('intro.cineFallList.text.the_night_before_they_came'), man: F.man }) });
  out.push(empty
    ? { key: 'cine_gate_empty', force: { u: 0.61, weather: 'wind' }, alt: $t('intro.cineFallList.alt.the_gate_of_the_school_chained'),
      text: () => $t('intro.cineFallList.text.there_was_nobody_left_in_the') }
    : { key: 'cine_gate_debt', force: { u: 0.035, weather: 'clear' }, alt: $t('intro.cineFallList.alt.the_gate_of_the_school_at_dawn'),
      text: () => $t('intro.cineFallList.text.they_came_at_dawn_with_soldiers') });
  out.push({ key: 'cine_road', force: { u: 0.5, weather: 'cloud' }, alt: $t('intro.cineFallList.alt.the_paved_road_again_and_one'),
    text: () => $t('intro.cineFallList.text.a_house_is_more_than_its_walls') });
  out.push({ key: 'ludus', force: { u: 0.035, weather: 'clear' }, alt: $t('intro.cineFallList.alt.a_yard_early_in_the_morning_the'),
    text: () => $t('intro.cineFallList.text.you_are_the_ordinal_of_your', { ordinal: ordinal(Math.max(2, D.gen || 2)) }) });
  return out;
}
// The first man the house loses: shown once, when the lanista is next in the town with nothing else before him
// (cineFirst). Who he was is kept with the family when it happens (G.dynasty.lost), so that it can be shown again
// when the school is another school: his name, what he fought as, what he had won, who killed him and when, and how
// many of his fellows were there to burn him.
const cineLost = () => (G.dynasty && G.dynasty.lost) || { name: $t('intro.cineLost.name.he'), cls: 'murmillo', wins: 0, day: 1, by: '', n: 1 };
function cineLossList() {
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w.toLowerCase(), F = cineLost(), cls = CLASSES[F.cls] ? CLASSES[F.cls].name : 'gladiator';
  const won = F.wins > 1 ? $t('intro.cineLossList.won.wins_victories', { wins: F.wins }) : F.wins === 1 ? $t('intro.cineLossList.won.one_victory') : $t('intro.cineLossList.won.no_victory_yet');
  return [
    { key: 'cine_cell', force: { u: 0.8, weather: 'clear' }, alt: F.n > 0 ? $t('intro.cineLossList.alt.a_cell_in_the_barracks_by_night') : $t('intro.cineLossList.alt.moonlight_falls_across_an_empty'),
      text: () => $t('intro.cineLossList.text.that_night_name_s_cell_was_empty', { name: F.name }) },
    { key: 'cine_pyre_school', force: { u: 0.675, weather: 'clear' }, alt: F.n > 0 ? $t('intro.cineLossList.alt.a_pyre_burning_outside_the_town') : $t('intro.cineLossList.alt.at_dusk_you_stand_alone_with_a'),
      text: () => F.n > 0 ? $t('intro.cineLossList.text.the_school_burned_him_outside') : $t('intro.cineLossList.text.you_burned_him_outside_the_walls') },
    { key: 'ludus', force: { u: 0.04, weather: 'clear' }, alt: $t('intro.CINE_OPENING.alt.the_yard_of_the_school_early_the'),
      text: () => F.n > 0 ? $t('intro.cineLossList.text.in_the_morning_the_others') : $t('intro.cineLossList.text.in_the_morning_the_yard_was') },
    { key: 'ludus', same: true, force: { u: 0.04, weather: 'clear' }, alt: $t('intro.CINE_OPENING.alt.the_yard_of_the_school_early_the'),
      text: () => $t('intro.cineLossList.text.name_an_won_and_v_on_week_day', { name: F.name, an: an(cls), won, v: F.by ? $t('intro.cineLossList.text.killed_by_by', { by: F.by }) : $t('intro.cineLossList.text.lost_a_long_way_from_the_sand'), day: F.day }) },
  ];
}
// Every run of pictures there is: what it is called, what the button that ends it says, and its pictures.
const CINES = {
  opening: { name: $t('intro.CINES.opening.how_the_school_came_to_you'), end: $t('intro.CINES.opening.open_the_gates'), list: CINE_OPENING },
  arena: { name: $t('intro.CINES.arena.the_first_sight_of_the_arena'), end: $t('intro.CINES.arena.to_the_arena'), list: CINE_ARENA },
  summons: { name: $t('intro.CINES.summons.the_emperor_sends_for_you'), end: $t('intro.CINES.summons.make_ready'), list: CINE_SUMMONS },
  loss: { name: $t('intro.CINES.loss.the_first_man_you_lost'), end: $t('intro.CINES.loss.go_on'), list: cineLossList },
  fall: { name: $t('intro.CINES.fall.the_fall_of_the_house'), end: $t('intro.CINES.fall.begin_again'), list: cineFallList },      // (its pictures are chosen when it is shown)
};
// The first time the lanista of a new house stands at the arena, he is shown it (called whenever the screen is laid
// out: render, in main.js). Once for a house and all its heirs; and a house that has already fought there has seen it.
let cineKnown = null;      // the game last looked at here: one just opened that already has its dead is not shown the first of them now
function cineFirst() {
  if (typeof G === 'undefined' || !G) return;
  if (cineKnown !== G) { cineKnown = G; if ((G.fallen || []).length && !G.mourned) G.mourned = true; }
  if (cine || G.field || G.over || G.ruin || fight || modalQueue.length || (typeof titleOn === 'function' && titleOn())) return;      // (and not while the main menu is up: main.js)
  const D = G.dynasty, seen = D.cines || (D.cines = {});
  // the first man lost: once for a house
  if ((G.fallen || []).length && !G.mourned) {
    const f = G.fallen[0];
    G.mourned = true; seen.loss = 1; D.lost = { name: f.name, cls: f.cls, wins: f.wins || 0, day: f.day, by: f.by || '', n: G.roster.filter(g => !g.away).length };
    save(); cinePlay('loss'); return;
  }
  // the summons: once for each house that earns it (an heir's house earns its own), and not again if it is withdrawn and comes a second time
  if (G.fame >= FINAL_FAME && !G.won && !G.summoned) { G.summoned = true; seen.summons = 1; save(); cinePlay('summons'); return; }
  if (ui.tab !== 'arena' || seen.arena) return;
  seen.arena = 1;
  if (D.gen > 1 || G.tally.wins + G.tally.losses > 0) return;
  save(); cinePlay('arena');
}

// ---------- what the painters share ----------
// You: the pale tunic and the purple stripe the lanista wears in every picture of the town, and on the road a cloak over it.
function cineYou(E, x, y, d, o) {
  x = Math.round(x); y = Math.round(y); o = o || {};
  E.P(x, y, d, Object.assign({ tunic: '#f1ead8', hair: '#4a3320', item: 'lanista', stripe: '#7a2a8a' }, o, { cloak: o.cloak ? '#6a5238' : null }));
}
// Open ground from the foot of the hills down: dry grass, lighter where the light lies along it.
function cineGround(E, c) {
  const R = E.R;
  R(0, 120, 590, 70, c);
  for (let y = 120; y < 128; y++) { E.ctx().globalAlpha = (128 - y) / 9; R(0, y, 590, 1, shade(c, 1.16)); } E.ctx().globalAlpha = 1;
  for (let i = 0; i < 120; i++) R((i * 97) % 586, 124 + (i * 53) % 64, 3 + (i % 3) * 2, 1, i % 3 ? 'rgba(50,44,16,.16)' : 'rgba(255,244,200,.12)');
  for (let i = 0; i < 46; i++) { const x = (i * 131 + 17) % 586, y = 126 + (i * 37) % 60; R(x, y - 2, 1, 3, shade(c, 0.74)); R(x + 1, y - 1, 1, 2, shade(c, 1.2)); }
}

// ---------- the pyre ----------
// The last light catches the roofs behind the wall and the tops of the arches across the valley.
function cineHill(E) {
  const { R, T } = E;
  E.bare(() => {
    R(0, 116, 590, 74, '#947451');
    for (let i = 0; i < 12; i++) {
      const x = 390 + 17 * i, y = 97 - Math.floor(i / 3);
      R(x, y, 17, 3, '#866556'); R(x, y, 17, 1, '#efb774'); R(x, y + 3, 4, 20, '#805f53'); R(x + 3, y + 3, 1, 20, '#c48c65');
      for (let q = 0; q < 3; q++) { R(x + 4, y + 3 + q, 3 - q, 1, '#805f53'); R(x + 14 + q, y + 3 + q, 3 - q, 1, '#805f53'); }
    }
    for (let x = 0; x < 590; x += 4) {
      const y = Math.round(109 + Math.sin(x * 0.047) * 4 + Math.sin(x * 0.019) * 5);
      R(x, y, 4, 125 - y, '#676159');
      if (x % 12) {
        const h = 2 + x * 3 % 7;
        R(x + 1, y - h, 2, h, '#545651'); R(x - 1, y - h + 2, 5, 3, '#585949');
        R(x + 2, y - h + 1, 1, 3, '#987a4f');
      }
    }
    for (let i = 0; i < 29; i++) {
      const x = 12 + i * 6, y = 94 + (i * 13) % 11 + Math.abs(i - 13) / 2;
      R(x, y, 9, 11, '#bc8963'); R(x, y, 3, 11, '#875849'); R(x - 1, y - 1, 11, 3, '#914530'); R(x, y - 1, 10, 1, '#e28950');
      R(x + 6, y + 3, 1, 2, i % 5 ? '#5d4340' : '#ffe5a4');
    }
    // A temple on the ridge and the square towers of the gate.
    R(78, 86, 30, 11, '#784b3b');
    for (let x = 79; x < 109; x += 5) { R(x, 86, 3, 11, '#c49467'); R(x + 2, 86, 1, 11, '#ffe1a0'); }
    for (let j = 0; j < 6; j++) R(76 + j * 3, 85 - j, 34 - j * 6, 1, j ? '#9e533a' : '#ffcb84');
    R(6, 106, 180, 14, '#b58d6c'); R(6, 106, 180, 1, '#f8c785'); R(6, 108, 180, 2, '#996847');
    for (let x = 6; x < 186; x += 5) R(x, 104, 3, 2, '#c9986a');
    for (const x of [43, 109, 131, 168]) {
      R(x, 99, 10, 21, '#97674e'); R(x + 6, 99, 4, 21, '#d7a06b'); R(x - 1, 98, 12, 3, '#814538');
      R(x, 97, 10, 1, '#f8aa68'); R(x + 3, 103, 2, 3, '#4b3532'); R(x + 7, 103, 1, 3, '#ffe69a');
    }
    R(120, 111, 10, 9, '#553738'); R(122, 109, 6, 2, '#553738'); R(121, 113, 1, 3, '#ffbd61');
    // A fold of grass hides the foot of the wall. The pale road to the tombs climbs it twice.
    R(0, 117, 590, 73, '#777044');
    for (let x = 0; x < 590; x += 3) {
      const y = 121 + Math.round(Math.sin(x * 0.025) * 4 + Math.cos(x * 0.018) * 3);
      R(x, y, 3, 138 - y, '#665e38');
      if (x % 12) R(x, y - x % 4, 3, 5, x % 5 ? '#726736' : '#887638');
      if (x % 9) R(x, y + x % 3, 2, 1, '#ad914b');
    }
    for (let j = 0; j < 11; j++) R(121 - j * 2, 117 + j, 9 + j, 1, '#c79a65');
    R(0, 138, 590, 52, '#705632');
    for (let j = 0; j < 62; j++) {
      const x = 106 + Math.round(26 * Math.sin(j / 11)) + j * 2;
      R(x + (j * 47 % 5), 128 + j, 20 + j * 2, 1, j % 5 ? '#ad7b4e' : '#996d44');
    }
    for (let dy = -17; dy <= 17; dy++) {
      const w = Math.round(Math.sqrt(1 - dy * dy / 320) * 186);
      R(303 - w, 162 + dy, w * 2, 1, '#93643f');
    }
    for (let i = 1; i < 192; i++) {
      const x = (i * 137 + i * i * 5) % 588, y = 126 + (i * 47) % 64;
      R(x, y, 2 + i % 9, 1, i % 3 ? 'rgba(53,30,24,.23)' : 'rgba(255,202,117,.27)');
    }
    sceneGlow(E.ctx(), 518, 91, 94, '255,161,73', 0.24);
  });
  // On the nearer ridge the road runs between low courses of broken stone.
  for (const [left, right, foot] of [[0, 90, 150], [148, 201, 142], [434, 517, 147], [524, 590, 153]]) {
    E.stands(foot);
    for (let x = left; x < right; x += 9) {
      const n = (x * 11) % 5;
      R(x, foot, 9, 1, 'rgba(38,26,15,.25)');
      for (let j = 0; j < (n === 1 ? 1 : 2); j++) {
        const u = x - (j ? 3 : 0), y = foot - (j + 1) * 4;
        R(u, y, 9, 4, '#513e34'); R(u + 1, y, 8, 3, n % 2 ? '#90745a' : '#7b6250');
        R(u + 1, y, 7, 1, '#cda574'); R(u + 5, y + 2, 2, 1, '#625345');
      }
    }
    E.stands();
  }
  // The dark cypresses stand in pairs on the road. Only their tips go with the smoke.
  for (const [x, y, h] of [[62, 125, 28], [161, 128, 38], [206, 130, 46], [217, 128, 32], [480, 127, 30], [551, 132, 49], [574, 137, 75], [27, 140, 57], [10, 144, 85]]) {
    E.stands(y);
    R(x - 1, y - 10, 3, 10, '#402c22');
    for (let i = 0; i < h; i += 2) {
      const w = Math.round(1 + h * 0.092 * Math.sin(Math.PI * Math.pow((i + 1) / h, 1.18))) + ((i + x) % 5 === 0 ? 1 : 0);
      const u = x - Math.round((1.5 + Math.sin(T * 2 + x)) * Math.pow(i / h, 3));
      R(u - w, y - 6 - i, w * 2, 3, h > 45 ? '#283630' : '#41513b');
      R(u - w, y - 6 - i, w + i % 3 - 1, 3, h > 45 ? '#222427' : '#313d31');
      R(u + w - 2, y - 6 - i, 2, 2, (x + i) % 7 ? '#596335' : '#c39042');
    }
    E.stands();
  }
  for (const [x, y, h] of [[39, 136, 19], [75, 133, 14], [135, 130, 11], [178, 134, 16], [455, 135, 15], [503, 138, 20], [530, 139, 13]]) {
    E.stands(y);
    R(x - 4, y - h, 9, h, '#b99d7d'); R(x - 4, y - h, 2, h, '#806553'); R(x + 4, y - h, 1, h, '#fbc486');
    R(x - 5, y - h - 1, 11, 2, '#dcc09a'); R(x - 3, y - h - 2, 7, 1, '#e5cba0');
    R(x - 1, y - h + 3, 4, 1, '#815849'); R(x - 1, y - h + 5, 3, 1, '#815849');
    R(x - 6, y - 2, 13, 3, '#7e6551'); R(x - 6, y - 2, 13, 1, '#cbab86');
    E.stands();
  }
}

// The grass lies low where the men have walked. Above the road the seed heads bend to the left.
function cineHillGrass(E) {
  const { R, T } = E;
  for (let i = 0; i < 110; i++) {
    const x = (i * 127 + i * i * 3 + Math.floor(i / 7) * 41) % 590, y = 132 + (i * 37 + (i % 3) * 13) % 58;
    if ((x > 204 && x < 448 && y < 183) || (x < 95 && y < 151) || (x >= 434 && y < 154) || (x >= 148 && x < 201 && y < 143)) continue;
    const near = y > 178, high = x < 92 || x > 490, h = 2 + i % (high ? 9 : 4) + (near ? 3 : 0);
    const drift = Math.round((0.16 + 0.11 * Math.sin(T * 2.6 + x / 21 + y * 0.05)) * h);
    E.stands(y, { open: true });
    R(x - 5, y, 12, 1, 'rgba(42,26,19,.33)');
    for (let j = -2; j <= 2; j++) {
      const k = Math.ceil(h * (1 - Math.abs(j) * 0.25)), tip = x + j * 2 - drift, c = near ? '#29251d' : '#464323';
      R(x + j, y - k, 1, k, c); R(Math.min(tip, x + j), y - k, Math.abs(tip - x - j) + 1, 1, c);
      R(tip, y - k - 2, 1, 3, j & 1 ? c : near ? '#846331' : '#c99749');
      if (j === 0 && i % 5 === 0) R(tip - 1, y - k - 3, 2, 2, '#f3d495');
    }
    E.stands();
  }
  for (const [x, y, w] of [[68, 162, 18], [103, 169, 7], [218, 187, 13], [241, 189, 6], [465, 166, 8], [482, 173, 14], [510, 181, 7], [544, 187, 21]]) {
    E.stands(y);
    R(x - 3, y, w + 5, 1, '#503a28'); R(x, y - 3, w, 4, '#635044'); R(x + 2, y - 4, w - 4, 2, '#98806a');
    R(x + 2, y - 3, 3, 2, '#806254'); R(x + w - 5, y - 4, 3, 1, '#d9a362'); E.stands();
  }
}

// The wind carries the ash towards the town. As the smoke rises its folds open out, dark below, pink along the sunward edge.
function cinePyreSmoke(E, grow) {
  const { R, T } = E, ctx = E.ctx();
  E.air(() => {
    for (let i = 0; i < 24; i++) {
      const p = (T * 0.085 + i / 24) % 1, w = Math.round(6 + 16 * p + 2 * Math.sin(i * 3.4 + p * 13));
      const x = Math.round(300 - 117 * p * p - p * 12 + (5 + 16 * p) * Math.sin(i * 1.83 + p * 5));
      const y = Math.round(129 - p * 114 - 6 * grow);
      ctx.globalAlpha = grow * 0.41 * Math.min(1, p * 10) * (1 - p * p);
      const c = i % 3 ? '#382c33' : '#5c4750';
      R(x - w, y - 2, w * 2, 5, c);
      R(x - w + 2, y - 5, w * 2 - 4, 3, c);
      R(x - w + 3, y + 3, w * 2 - 6, 2, c);
      R(x - (w >> 1), y - 7, w, 2, c);
      R(x + (w >> 1), y - 5, w >> 1, 1, '#d89373');
    }
    for (let i = 0; i < 32; i++) {
      const p = (i / 32 + T * (0.21 + i % 4 * 0.04)) % 1;
      const x = 300 + (i * 37 % 47) - 23 - p * p * 46 + Math.sin(i * 3 + p * 8) * 4;
      ctx.globalAlpha = grow * (1 - p * p);
      R(x, 136 - p * (38 + i % 6 * 6), 1, i % 5 ? 1 : 2, i % 3 ? '#ffba4e' : '#fff3af');
    }
    ctx.globalAlpha = 1;
  });
}

// The bier stands clear of the flames at first. Fire takes the brushwood in the gaps and climbs up the back of the pile.
function cinePyre(E, school) {
  const { R, T } = E, ctx = E.ctx(), grow = clamp(0.26 + cineU() / 7, 0.26, 1);
  E.bare(() => {
    for (let j = -6; j <= 6; j++) {
      const w = Math.round(62 * Math.sqrt(1 - j * j / 39));
      R(300 - w, 164 + j, w * 2, 1, '#503124');
    }
    scenePool(ctx, 300, 164, 125, '255,145,47', 0.48 * grow);
    for (let i = 0; i < 36; i++) R(247 + i * 37 % 106, 162 + i * 11 % 9, i % 4 + 1, 1, i % 3 ? '#37241e' : '#f69232');
  });
  cinePyreSmoke(E, grow);
  E.stands(165, { deep: 8 });
  // Broad tongues behind the shroud, narrower and paler as they curl up in the wind.
  for (let i = -4; i <= 4; i++) {
    const x = 301 + 7 * i, h = Math.round(6 + grow * (39 - 5 * Math.abs(i) + 5 * Math.sin(5 * T + i * 2)));
    for (let j = 0; j < h; j += 2) {
      const p = j / h, w = Math.ceil(6 * (1 - p)), dx = Math.round(-p * p * 9 + Math.sin(j / 5 - 6 * T + i) * 3 * p);
      R(x + dx - w, 141 - j, w * 2, 2, p > 0.68 ? '#ef5e20' : '#ff9925');
      if (w > 2) R(x + dx - w + 2, 141 - j, w * 2 - 4, 2, p > 0.34 ? '#ffcf43' : '#fff0a3');
    }
  }
  E.heat(296, 141, 64, 83, grow);
  // The split faces of the logs, a cross course, and the coals below.
  R(266, 140, 68, 24, '#301b19');
  for (let i = 0; i < 29; i++) R(267 + (i * 37) % 64, 141 + i * 7 % 22, 3, 2, i % 3 ? '#ae3517' : '#ff9b22');
  for (let i = 0; i < 3; i++) {
    const x = 263 + i * 3, y = 160 - i * 9, w = 74 - i * 6;
    R(x - 1, y, w + 2, 5, '#301c18'); R(x, y, w, 3, '#70351d'); R(x, y, w, 1, '#c0672b');
    for (let j = 0; j < 7; j++) {
      const u = x + 2 + j * (11 - i);
      R(u, y + 1 + j % 2, 4 + j % 3, 1, j % 3 ? '#472018' : '#f78121');
      if (i === 2) continue;
      R(u, y - 4, 6, 5, '#3c2119'); R(u + 1, y - 5, 4, 5, '#84421e'); R(u + 1, y - 4, 4, 3, '#d48339');
      R(u + 2, y - 3, 2, 2, '#8c3c18'); R(u + 1, y - 5, 4, 1, '#f79a3f');
      if (j < 6 && j % 2 === i) E.flame(u + 7, y - 1, (6 + j) * grow);
    }
  }
  R(266, 138, 68, 4, '#54261b'); R(266, 138, 68, 1, '#da8943'); R(268, 140, 64, 1, '#a55023');
  // The school's cloth is indigo, the uncle's wine-red. The winding sheet rises over the knees, chest and brow.
  R(275, 137, 50, 6, school ? '#34496c' : '#932933'); R(275, 141, 50, 1, '#f1ac43');
  for (let x = 276; x < 324; x += 5) { R(x, 138, 2, 3, school ? '#252942' : '#631d29'); R(x, 143, 1, 2, '#c9712f'); }
  R(275, 134, 50, 4, '#af9785'); R(275, 132, 6, 4, '#e1c8a9'); R(281, 133, 12, 3, '#e7d1af');
  R(290, 132, 25, 4, '#e6ceb4'); R(300, 130, 13, 4, '#f3ddbc'); R(315, 129, 8, 7, '#ebd4b9');
  R(316, 128, 6, 1, '#fff1c8'); R(324, 132, 2, 6, '#b79985'); R(315, 130, 1, 5, '#b39583');
  for (const [x, y] of [[279, 133], [287, 134], [294, 133], [305, 131], [312, 132], [320, 130]]) {
    R(x, y, 1, 2, '#fff5db'); R(x - 1, y + 2, 2, 2, '#c5aa90'); R(x - 2, y + 4, 2, 1, '#987268');
  }
  // A laurel bough on the breast, the leaves still green.
  for (let i = 0; i < 6; i++) { const x = 297 + i * 2, y = 132 - (i >> 1); R(x, y, 2, 1, '#7e6836'); R(x + 1, y - 2, 2, 2, i % 2 ? '#6d8134' : '#95a343'); }
  if (school) {
    // A last fold of blue cloth falls over the logs. The fire reaches its edges from either side.
    R(293, 137, 14, 13, '#293658'); R(295, 137, 4, 12, '#405782'); R(303, 137, 2, 12, '#4f6389');
    R(293, 148, 14, 1, '#efb84f');
    for (let j = 0; j < 7; j++) { R(296 + j, 139 + j, 2, 1, '#ffcb67'); R(302 - j, 139 + j, 2, 1, '#edb74a'); }
    for (const x of [268, 288, 312, 332]) E.flame(x, 158, (x === 288 || x === 312 ? 16 : 22) * grow);
  }
  for (const x of [271, 283, 307, 329]) E.flame(x, 144, (x === 283 ? 20 : 13) * grow);
  E.stands();
  E.fire(300, 138, 99 * grow); sceneGlow(ctx, 300, 131, 85, '255,117,35', 0.27 * grow);
}

// The torch bearer and, standing apart, the three who are owed. One looks down at his account, another back over his shoulder.
function cineCreditors(E) {
  E.P(235, 170, 1, { tunic: '#594539', hair: '#968679', skin: '#c9966c', staff: 1, face: 'down', cloak: '#472e27',
    hand: [7, -23], held: { to: [13, -37], c: '#b67c43' },
    on: (P, A) => { P(12, -39, 4, 5, '#70361d'); A(12, -37, 4, 1, '#e7a250'); P(8, -22, 1, 3, '#9a6438'); } });
  E.flame(249, 131, 9); E.fire(249, 130, 25);
  cineClaimants(E, 372, 172);
}

function cineClaimants(E, x, y) {
  const { T } = E, read = Math.sin(T * 0.94) > -0.34, lift = read ? -25 : -21;
  E.P(x, y, -1, { tunic: '#858341', hair: '#2a1c14', cloak: '#59392a', item: 'scroll', face: read ? 'down' : 'up',
    hand: [5, lift + 5], far: [14, lift + 4], on: (P, A) => {
      P(6, lift, 11, 6, '#efd29b'); P(5, lift - 1, 13, 2, '#fff0c7'); P(6, lift + 5, 12, 2, '#d3a46b');
      A(7, lift + 2, 7, 1, '#916047'); A(9, lift + 4, 5, 1, '#a77650'); A(6, lift, 1, 6, '#be8d5b');
      P(14, lift + 6, 2, 3, '#a62618'); A(15, lift + 6, 1, 1, '#ff7851');
    } });
  E.P(x + 42, y - 4, -1, { tunic: '#754a78', stripe: '#e3ba77', cloak: '#56324c', skin: '#e3b48f', hair: '#2a1c14', item: 'lanista', turn: Math.sin(T * 0.73) < -0.73, hand: [3, -22] });
  E.P(x + 21, y + 6, -1, { tunic: '#526c89', skin: '#c9966c', hair: '#6a4a2a', item: 'bag', hand: [1, -24], face: 'down' });
}

PLACE_SCENES.cine_pyre = { wild: true, draw(E) {
  cineHill(E);
  cineHillGrass(E);
  cinePyre(E, false);
  cineCreditors(E);
} };

// From the road outside the walls you can see the upper seats of the arena over the town.
function cineBurialGround(E) {
  const { R } = E;
  E.bare(() => {
    R(0, 117, 590, 73, '#786743');
    for (let i = 0; i < 40; i++) {
      const x = 173 + 11 * i, y = 106 + i * 13 % 7;
      R(x, y, 13, 12, i % 3 ? '#a58069' : '#b8916b'); R(x, y, 4, 12, '#866255');
      R(x - 1, y - 2, 14, 3, '#954a39'); R(x, y - 3, 12, 1, '#e6935d');
      R(x + 7, y + 2, 2, 3, i % 4 ? '#734a3b' : '#ffd478');
    }
    for (let i = 0; i < 13; i++) {
      const x = 373 + i * 8, y = 79 + Math.round(Math.pow((i - 6) / 3, 2));
      R(x, y, 8, 34, i < 3 ? '#856257' : '#c19069');
      for (let j = y; j < 106; j += 11) {
        R(x, j, 8, 2, '#835748'); R(x, j, 8, 1, '#f4c285');
        R(x + 2, j + 5, 5, 6, '#684546'); R(x + 3, j + 4, 3, 1, '#684546'); R(x, j + 3, 1, 8, '#edb278');
      }
    }
    R(166, 111, 424, 10, '#927561'); R(166, 111, 424, 1, '#e2b17c');
    for (let x = 166; x < 590; x += 6) R(x, 109, 3, 2, '#ba9070');
    for (let x = 189; x < 590; x += 53) {
      R(x, 102, 10, 19, '#a4826a'); R(x, 102, 4, 19, '#795646'); R(x - 1, 100, 12, 3, '#a95636');
      R(x, 100, 11, 1, '#e99c5a'); R(x + 6, 106, 1, 3, '#604038');
    }
    sceneGlow(E.ctx(), 515, 96, 89, '255,172,73', 0.23);
    for (let x = 0; x < 590; x += 4) {
      const y = Math.round(119 + 2 * Math.sin(x * 0.076) + Math.sin(x * 0.19));
      R(x, y, 4, 140 - y, '#5b5431'); R(x + 1, y - x % 3, 3, 3, '#796733');
    }
    // A paved road leads from the doors to the blackened ground.
    R(0, 140, 590, 50, '#62482f');
    for (let y = 132, h = 3; y < 190; y += h, h++) {
      const w = h * 4;
      for (let x = y % 3 * 8 - w; x < 590; x += w) {
        R(x, y, w - 1, h - 1, ((x + y) % 5 < 2) ? '#957b5c' : '#887052');
        R(x + 2, y, w - 5, 1, '#b28b60'); R(x + w - 5, y + 1, 3, 1, 'rgba(62,40,30,.34)');
        if ((x + h) % 3) R(x + 3 + h % 4, y + 1, w >> 2, 1, 'rgba(248,191,126,.16)');
      }
    }
    for (let y = 134; y < 190; y += 2) {
      const reach = Math.round((y - 134) * 1.8 + 12 * Math.sin(y * 0.31));
      R(0, y, 41 + reach, 2, '#514323'); R(564 - reach, y, 26 + reach, 2, '#514323');
      for (let i = 0; i < 5; i++) {
        const x = (i * 17 + y * 11) % (35 + reach);
        R(x, y - i % 4, i + 1, 4, i % 2 ? '#6a602d' : '#413921');
        R(589 - x, y - i % 3, 2, 3, i % 2 ? '#65562d' : '#3c3621');
      }
    }
    for (let i = 0; i < 85; i++) {
      const x = (i * 101 + 28) % 590, y = 134 + i * 31 % 56;
      R(x, y, i % 4 + 1, 1, i % 3 ? '#644831' : '#b08d66');
    }
    for (let j = -12; j <= 12; j++) {
      const w = Math.round(Math.sqrt(1 - j * j / 158) * 88);
      R(300 - w, 163 + j, 2 * w, 1, Math.abs(j) > 9 ? '#72503b' : '#5b3929');
    }
  });
  for (const [x, h] of [[177, 54], [191, 34], [252, 23], [483, 38], [554, 45], [570, 67], [583, 52]]) {
    E.stands(130); E.cypress(x, 130, h); E.stands();
  }
  // Oil burns in the two bowls that mark the edge of the paving.
  for (const x of [87, 509]) {
    E.stands(176);
    R(x - 11, 175, 22, 2, 'rgba(37,19,12,.38)');
    R(x - 7, 171, 14, 5, '#88705a'); R(x - 6, 171, 12, 1, '#c69b67');
    R(x - 5, 159, 10, 12, '#997657'); R(x - 5, 159, 3, 12, '#6c503e'); R(x + 4, 159, 1, 12, '#c79b6f');
    R(x - 7, 157, 14, 4, '#764e37'); R(x - 7, 157, 14, 1, '#d09853');
    R(x - 4, 154, 8, 3, '#804121'); R(x - 6, 152, 12, 3, '#b16a2f'); R(x - 5, 152, 10, 1, '#ffb54c');
    E.flame(x, 153, 7); E.fire(x, 153, 26); E.stands();
  }
  // Beside the older graves a garland hangs between the lamps.
  for (const [x, h] of [[204, 21], [224, 17], [493, 20], [515, 29], [538, 17]]) {
    E.stands(135);
    R(x - 6, 135 - h, 13, h, '#bfaa8e'); R(x - 6, 135 - h, 3, h, '#847261'); R(x + 5, 135 - h, 2, h, '#e3c18c');
    R(x - 7, 133 - h, 15, 3, '#d5b98a'); R(x - 5, 132 - h, 11, 1, '#fae0a6');
    R(x - 2, 139 - h, 5, 1, '#886648'); R(x - 2, 141 - h, 4, 1, '#886648');
    R(x - 8, 132, 17, 3, '#8a735c'); R(x - 8, 132, 17, 1, '#d5b583');
    E.stands();
  }
  E.stands(136);
  for (let i = 0; i <= 44; i++) {
    const y = 115 + Math.round(7 * Math.sin(i * Math.PI / 44));
    R(493 + i, y, 1, 2, i % 3 ? '#354226' : '#748239');
    if (i % 4 === 0) R(493 + i, y + 1, 2, 2, i % 8 ? '#c34829' : '#f0d080');
  }
  E.stands();
  for (const x of [493, 537]) { E.stands(135); R(x - 3, 113, 7, 2, '#8e5032'); E.flame(x, 113, 4); E.fire(x, 113, 15); E.stands(); }
}

// The school seen from the burial ground. Its gate has been shut for the evening, and its two colours hang low.
function cineSchoolWall(E) {
  const { R, T } = E;
  E.stands(134);
  R(0, 49, 122, 33, '#c69e76'); R(0, 49, 122, 5, '#85573f');
  E.tiles(-4, 40, 129, 10);
  for (let x = 7; x < 122; x += 24) {
    R(x - 2, 56, 14, 14, '#e8c897'); R(x, 57, 10, 12, '#422e2b');
    R(x + 1, 59, 8, 9, x === 31 || x === 103 ? '#f8ad50' : '#604444');
    for (let j = 2; j < 10; j += 3) R(x + j, 58, 1, 11, '#382728');
    R(x - 2, 69, 14, 2, '#865c43');
  }
  R(0, 78, 170, 56, '#c9ae86'); R(0, 83, 170, 3, '#a78a69');
  R(0, 117, 170, 16, '#983826'); R(0, 117, 170, 1, '#e17a48'); R(0, 130, 170, 4, '#80614c');
  E.tiles(0, 76, 173, 6);
  for (let i = 0; i < 48; i++) R(i * 41 % 163, 86 + i * 17 % 43, 1 + i % 5, 1, i % 4 ? 'rgba(86,46,30,.14)' : 'rgba(244,217,164,.36)');
  for (const x of [9, 57, 118, 158]) {
    R(x - 1, 81, 9, 53, '#90654d'); R(x, 81, 8, 50, '#d6b792'); R(x + 6, 81, 2, 51, '#efce96');
    R(x - 2, 80, 12, 4, '#e9c593'); R(x - 2, 129, 12, 5, '#90715c'); R(x - 2, 129, 12, 1, '#e9c593');
  }
  // The double doors and their bronze rings, under the board the heir first saw from the road.
  R(58, 58, 68, 26, '#d9b98c'); E.tiles(54, 53, 76, 6);
  R(65, 63, 54, 15, '#8d5336'); R(66, 64, 52, 13, '#482d23'); R(65, 63, 54, 1, '#ffc373');
  if (typeof provText === 'function') provText(E.ctx(), 'LVDVS', 92 - Math.round(provTextW('LVDVS') / 2), 67, '#ffe095');
  R(66, 82, 52, 52, '#3e2a22');
  for (let x = 68; x < 116; x += 6) { R(x, 84, 5, 48, '#77442a'); R(x + 4, 84, 1, 48, '#925f38'); }
  R(91, 83, 2, 51, '#281d1b');
  for (const y of [90, 120]) {
    R(66, y, 52, 4, '#393235'); R(66, y, 52, 1, '#726058');
    for (let x = 69; x < 116; x += 6) R(x, y + 1, 1, 1, '#d6ab6a');
  }
  for (const x of [86, 97]) {
    R(x - 2, 103, 5, 5, '#bf8133'); R(x - 1, 104, 3, 3, '#4e3524'); R(x - 2, 103, 5, 1, '#ffcc69');
  }
  for (const x of [38, 142]) {
    R(x - 10, 85, 21, 2, '#5d3527');
    for (let j = 0; j < 29; j++) {
      const u = x - Math.round(j * (0.065 + 0.045 * Math.sin(T * 2.6 - j * 0.18 + x)));
      R(u - 7, 87 + j, 14, 1, '#8e2025'); R(u - 7, 87 + j, 3, 1, '#591c24'); R(u + 5, 87 + j, 1, 1, '#cc5530');
      if (j === 25 || j === 27) R(u - 6, 87 + j, 12, 1, '#edb754');
      if (j >= 7 && j <= 16) {
        const d = Math.round((j - 7) * 0.8) - 4;
        R(u - d - 1, 87 + j, 2, 1, '#ebac4d'); R(u + d - 1, 87 + j, 2, 1, '#ffdb84');
      }
    }
  }
  E.stands();
  for (const x of [60, 124]) {
    E.stands(135); R(x - 1, 101, 3, 11, '#48312a'); R(x - 3, 99, 7, 3, '#6a3c21'); R(x - 3, 99, 7, 1, '#e7ab5a');
    E.flame(x, 99, 7); E.fire(x, 98, 26); E.stands();
  }
}

// The same weapons lie by the bed and at the foot of the bier, by the style kept with the account of his loss.
function cineArms(E, cls, inCell) {
  const x = inCell ? 389 : 345, y = inCell ? 153 : 179;
  const { R } = E, style = CLASSES[cls] || CLASSES.murmillo;
  E.stands(y);
  R(x - 15, y - 1, 29, 2, 'rgba(29,14,11,.5)');
  // His weapons lean on a low trestle.
  for (const u of [x - 9, x + 7]) { R(u, y - 12, 2, 12, '#40271e'); R(u, y - 12, 1, 11, '#876043'); }
  R(x - 11, y - 13, 22, 3, '#46261a'); R(x - 11, y - 13, 22, 1, '#c88c59');
  R(x - 7, y - 12, 14, 10, '#412330'); R(x - 7, y - 4, 14, 1, '#b5804b');
  if (style.weapon === 'trident' || style.weapon === 'spear') {
    R(x, y - 27, 2, 27, '#432619'); R(x, y - 25, 1, 24, '#bc7238');
    R(x - 1, y - 26, 4, 2, '#e5ad4b'); R(x, y - 34, 2, 8, '#d7cfad');
    if (style.weapon === 'trident') {
      for (const u of [x - 4, x + 4]) { R(u, y - 33, 2, 6, '#ada598'); R(u, y - 34, 1, 5, '#fff1bf'); }
      R(x - 4, y - 28, 10, 2, '#948783'); R(x - 4, y - 28, 10, 1, '#ffd78f');
      // In the cell the net hangs above the trident. At the pyre it lies in a heap with its weights along the edge.
      if (!inCell) for (let i = 0; i < 15; i++) {
        const u = x - 10 + i, h = 3 + Math.round(5 * Math.sin(i / 14 * Math.PI));
        R(u, y - h, 1, h, '#6b4828');
        for (let j = 1; j <= h; j++) if ((i + j) % 4 === 0 || (i - j) % 4 === 0) R(u, y - j, 1, 1, '#dba866');
        if (i % 4 === 0) R(u, y - 2, 2, 2, '#898184');
      }
    } else {
      R(x - 1, y - 32, 4, 5, '#9e9993'); R(x - 1, y - 32, 2, 5, '#fbe4ad');
    }
  } else {
    for (const d of style.weapon === 'twin' ? [-1, 1] : [1]) {
      const blade = style.shield ? x - 6 : x;
      for (let i = 0; i < 18; i++) {
        const u = blade + d * (6 - Math.floor(i * 0.65)) + (style.weapon === 'sica' && i < 6 ? 6 - i : 0);
        R(u, y - i - 1, 3, 1, '#8e8e97'); R(u, y - i - 1, 1, 1, '#fff0bc');
      }
      const u = blade - d * 6;
      R(u - 3, y - 19, 9, 2, '#e5a338'); R(u, y - 24, 2, 5, '#55281d'); R(u - 1, y - 25, 4, 2, '#ffc566');
    }
  }
  if (style.shield) {
    const big = style.shield === 'big', u = x + 5, h = big ? 19 : 13;
    for (let i = 0; i < h; i++) {
      const w = big ? (i === 0 || i === h - 1 ? 5 : 6) : Math.round(Math.sqrt(40 - (i - 6) ** 2));
      R(u - w, y - h + i, w * 2, 1, i < 2 ? '#ffcf6b' : '#a37739');
      if (i > 0 && i < h - 1) R(u - w + 1, y - h + i, 2 * w - 2, 1, i % 4 ? '#922e1e' : '#762219');
    }
    const v = y - (h >> 1);
    R(u - 4, v - 1, 8, 1, '#f6ad38'); R(u - 2, v - 3, 4, 5, '#b57e37'); R(u - 2, v - 3, 3, 2, '#ffd977');
  }
  E.stands();
}

// The lanista brings the torch himself. The men who could stand that evening gather on either side,
// the first with a wreath, the others with bowed heads or a hand to the breast.
function cineMourners(E, n) {
  const { T } = E;
  cineYou(E, 236, 174, 1, { cloak: true, face: 'down', hand: [7, -23], held: { to: [13, -36], c: '#b97938' },
    on: (P, A) => { P(12, -38, 4, 5, '#743e24'); A(12, -36, 4, 1, '#eaa446'); P(8, -22, 1, 4, '#8e552d'); } });
  E.flame(250, 136, 10); E.fire(250, 136, 29);
  const places = [[367, 167], [387, 177], [215, 166], [405, 165], [195, 176], [423, 177], [176, 166], [443, 167], [155, 177]];
  const tunics = ['#803a28', '#385274', '#466357', '#7a5341', '#673554', '#916337', '#6d7336', '#293f5d', '#884436'];
  for (let i = 0; i < Math.min(n, places.length); i++) {
    const [x, y] = places[i], bow = Math.sin(T * 0.74 + i * 2.8) < 0.68;
    const o = { staff: 1, tunic: tunics[i], skin: TOWN_SKINS[i * 3 % 4], hair: i % 3 ? '#2a1c14' : '#70431f',
      cloak: i % 3 === 1 ? '#493434' : null, face: bow ? 'down' : 'up', shut: bow && i % 2 === 0 };
    if (i === 0) {
      o.hand = [6, -22]; o.far = [10, -22];
      o.on = P => {
        for (let j = 0; j < 14; j++) {
          const a = j * Math.PI / 7;
          P(8 + Math.round(4 * Math.cos(a)), -18 + Math.round(4 * Math.sin(a)), 2, 2, j % 3 ? '#6f8836' : '#b2b84e');
        }
        P(7, -15, 2, 4, '#d34829'); P(10, -15, 1, 3, '#ed9347');
      };
    } else if (i % 3) o.hand = [i % 2, -24];
    E.P(x, y, x < 300 ? 1 : -1, o);
  }
}

function cineSchoolPyre(E) {
  const F = cineLost();
  cineBurialGround(E);
  cineSchoolWall(E);
  cinePyre(E, true);
  // Two small offerings at his feet, and petals on the paving before him.
  E.bare(() => {
    for (let i = 0; i < 30; i++) E.R(262 + (i * 29) % 68, 171 + (i * 17) % 13, 1 + i % 2, 1, i % 3 ? '#a83021' : '#ffd392');
  });
  E.stands(177); E.amphora(260, 177, '#bc6132'); E.stands();
  E.stands(180);
  E.R(263, 175, 11, 3, '#975124'); E.R(265, 178, 7, 2, '#66301c'); E.R(263, 175, 11, 1, '#e7ac57');
  for (let i = 0; i < 10; i++) E.R(263 + i, 172 + (i * 5) % 3, 2, 2, ['#8b9935', '#f2d476', '#be2b1c'][i % 3]);
  E.stands();
  cineArms(E, F.cls);
  cineMourners(E, F.n);
}
PLACE_SCENES.cine_pyre_school = { wild: true, draw: cineSchoolPyre };

// ---------- the cell ----------
// What is left of the old red wash, the rafters, and the chest at the dark end of the cell.
function cineCellWall(E) {
  const { R } = E;
  R(0, 16, 590, 93, '#797487'); R(0, 109, 590, 33, '#753c3e');
  R(0, 106, 590, 2, '#ba8960'); R(0, 111, 590, 1, '#ab6a4e'); R(0, 134, 590, 8, '#46333b');
  // Where the plaster has fallen, the courses of stone show through.
  for (const [x, y, w] of [[20, 73, 59], [100, 24, 68], [151, 114, 27], [152, 79, 23], [304, 28, 58], [408, 112, 33], [532, 84, 38]]) {
    for (let j = 0; j < 4; j++) {
      const u = x + (j % 2) * 7, v = y + j * 6, n = Math.ceil((w - j * 6) / 14);
      R(u - 2, v - 1, n * 14 + 3, 7, '#413746');
      R(u - 4, v + 2, 2, 4, '#62586a'); R(u + n * 14, v, 4, 2, '#9891a1');
      for (let k = 0; k < n; k++) {
        const a = u + k * 14;
        R(a, v, 13, 5, (k + j) % 3 ? '#635969' : '#5a5364'); R(a, v, 12, 1, '#8e8190');
      }
    }
  }
  for (let i = 0; i < 152; i++) {
    const x = (i * 137) % 578, y = 22 + (i * 43) % 113;
    R(x, y, 2 + i % 11, 1 + i % 3, i % 3 ? 'rgba(34,21,33,.11)' : 'rgba(235,214,196,.1)');
  }
  for (let i = 0; i < 6; i++) R(0, 20, 590, 9 + i * 6, 'rgba(16,11,25,.08)');
  R(0, 0, 590, 18, '#281e2a'); R(0, 18, 590, 4, '#47313a');
  for (let i = 0; i < 9; i++) {
    const x = 23 + i * 66;
    R(x, 0, 15, 27, '#1e1925'); R(x + 1, 0, 11, 25, '#48313a'); R(x + 2, 23, 9, 2, '#624747');
    R(x + 2, 18, 2, 3, '#251927'); R(x + 9, 18, 2, 3, '#251927');
  }
  for (const x of [0, 136, 430, 534]) {
    R(x - 8, 22, 33, 120, 'rgba(23,16,34,.24)'); R(x, 14, 14, 128, '#312531');
    R(x + 2, 17, 9, 120, '#563b3e'); R(x + 3, 32, 2, 89, '#704e47');
    for (const y of [23, 125]) {
      R(x - 4, y, 22, 7, '#302837'); R(x - 3, y, 20, 2, '#97705a');
      for (const a of [1, 11]) R(x + a, y + 3, 2, 2, '#ad8a62');
    }
  }
  for (let x = 0; x < 18; x++) {
    const w = 8 + 8 * x;
    R(0, 18, w, 124, 'rgba(16,15,34,.055)'); R(590 - w, 18, w, 124, 'rgba(27,11,25,.04)');
  }
  E.floor(142, '#565365', 'rgba(23,15,28,.4)');
  E.bare(() => {
    R(0, 142, 590, 9, 'rgba(15,14,35,.27)');
    for (let i = 0; i < 80; i++) R((71 * i) % 581, 147 + i * 11 % 42, 2 + i % 6, 1, 'rgba(201,184,164,.13)');
    R(0, 142, 147, 48, 'rgba(11,11,26,.29)'); R(545, 142, 45, 48, 'rgba(11,11,26,.29)');
  });
  // A travelling cloak on a peg, its hem touching the lid of the chest.
  R(56, 60, 58, 6, '#3e2a32'); R(56, 60, 58, 1, '#926955');
  for (const x of [65, 81, 97]) { R(x, 62, 4, 6, '#261e28'); R(x, 61, 3, 4, '#a07650'); }
  for (let y = 0; y < 62; y++) {
    const w = Math.min(16, 2 + Math.floor(y / 2)) + Math.round(2 * Math.sin(y * 0.15));
    R(85 - w, 66 + y, w * 2, 1, '#2f202e'); R(81 - w, 64 + y, w * 2, 1, '#663041');
    R(81 - w, 64 + y, 3, 1, '#472135'); R(79 + w, 64 + y, 2, 1, '#b9624b');
    if (w > 8) R(80 - (w >> 1), 64 + y, 4, 1, '#432137');
  }
  R(80, 67, 4, 4, '#eda844'); R(81, 67, 2, 2, '#ffdc97');
  for (let i = 0; i < 28; i++) {
    const x = 81 + Math.round(0.22 * i);
    R(x, 73 + i, 2, 1, '#a54e3f'); R(x + 2, 73 + i, 1, 1, '#382036');
  }
  R(65, 120, 32, 2, '#b2824b'); R(65, 124, 32, 1, '#d9a468');
  for (let i = 0; i < 5; i++) { R(68 + i * 6, 116, 2, 2, '#eaae60'); R(67 + i * 6, 118, 4, 1, '#c4884c'); }
  E.stands(151);
  R(41, 150, 79, 3, '#221d2a'); R(47, 126, 66, 25, '#332430');
  for (let y = 127; y < 150; y += 6) R(48, y, 64, 5, '#68463b');
  R(45, 125, 70, 2, '#92634c'); R(45, 131, 70, 2, '#211b2b');
  for (const x of [53, 102]) {
    R(x, 125, 5, 26, '#2a2734'); R(x, 125, 1, 26, '#665564');
    for (const y of [127, 136, 145]) R(x + 2, y, 1, 2, '#d7a96a');
  }
  R(76, 130, 8, 7, '#b48a51'); R(79, 132, 2, 4, '#432831'); E.stands();
  E.stands(158); E.amphora(119, 158, '#965445'); E.stands();
}

// The bars cut the light into stripes. A few motes catch it above the bed.
function cineCellWindow(E) {
  const { R, T } = E;
  R(185, 29, 89, 48, '#41394b'); R(188, 30, 83, 43, '#28283f');
  R(193, 33, 72, 38, '#344785'); R(193, 55, 72, 16, '#566699');
  R(191, 33, 2, 38, '#6675ad'); R(265, 33, 2, 38, '#9baedd');
  for (let i = 0; i < 17; i++) R(194 + (i * 37) % 70, 34 + i * 13 % 19, 1, 1, '#e4eaff');
  for (let j = -5; j <= 5; j++) {
    const w = Math.round(Math.sqrt(28 - j * j));
    R(214 - w, 44 + j, w * 2 + 1, 1, '#fffeed');
  }
  for (let i = 0; i < 4; i++) {
    const x = 195 + Math.round(3 * Math.sin(T * 0.28)) + 14 * i;
    R(Math.max(193, x), 53 - i * 2, 16, 2, 'rgba(158,191,246,.34)'); R(x + 5, 52 - i * 2, 7, 1, '#677fb5');
  }
  for (let i = 0; i < 4; i++) {
    const x = 193 + i * 17, h = [8, 4, 7, 6][i];
    R(x, 71 - h, 21, h, '#222440'); R(x + 4, 69 - h, 13, 2, '#222440');
    R(x + 7, 73 - h, 2, 2, '#ffa35d');
  }
  for (let j = 0; j < 18; j++) R(252 - (j >> 2), 51 + j, 1 + 2 * (j >> 2), 1, '#191c36');
  E.shaft([[193, 71], [265, 71], [342, 181], [227, 181]]);
  for (let i = 1; i < 5; i++) {
    const x = 193 + i * 15;
    R(x - 3, 33, 3, 38, '#151a2c'); R(x - 1, 33, 1, 38, '#465381');
    for (let j = 0; j < 24; j++) R(x - 2 + (7 + 2 * i) * j / 24, 80 + j * 2, 3 + (j >> 3), 2, 'rgba(27,29,63,.16)');
  }
  R(184, 71, 90, 3, '#a8b0ce'); R(181, 74, 96, 4, '#686a87'); R(181, 78, 96, 2, '#393044');
  E.bare(() => {
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 14; j++) R(216 + i * 23 + j, 168 + j, 18, 1, 'rgba(171,196,255,.16)');
    }
  });
  for (let i = 0; i < 24; i++) {
    const q = (0.023 * T + 0.37 * i) % 1, x = 201 + (i * 19) % 64 + 45 * q;
    R(x + 4 * Math.sin(T * 0.6 + i), 80 + q * 48, 1, 1, Math.sin(i + T) > 0 ? '#c2d3f9' : '#9497b8');
  }
}

// The little table, his drinking bowl, and the pair of sandals set under the bed.
function cineCellBed(E) {
  const { R } = E;
  E.bare(() => {
    R(163, 147, 205, 17, 'rgba(18,13,31,.38)'); R(176, 162, 168, 5, 'rgba(16,12,31,.44)');
    R(190, 165, 145, 3, 'rgba(16,12,31,.27)');
  });
  E.stands(162);
  for (const x of [153, 174]) {
    R(x, 144, 4, 18, '#352433'); R(x + 2, 145, 1, 17, '#ae7650');
  }
  R(149, 140, 33, 5, '#633939'); R(149, 140, 33, 1, '#dc9d65'); R(155, 155, 21, 2, '#715048');
  R(158, 133, 15, 4, '#a65b3d'); R(156, 132, 19, 2, '#f1b774'); R(160, 137, 11, 3, '#773932');
  R(161, 134, 3, 2, '#ce8250'); R(161, 139, 9, 1, '#dc9d65'); E.stands();
  // The straw shows between the ropes. The linen is drawn tight over it.
  E.stands(165);
  R(189, 137, 145, 12, '#82573b'); R(190, 138, 143, 5, '#d19b57');
  for (let i = 0; i < 23; i++) {
    const x = 194 + 6 * i;
    R(x, 142, 3, 5 + i % 3, i % 2 ? '#be8547' : '#e9bc70');
    if (i % 2) { R(x, 141, 2, 8, '#503539'); R(x, 145, 1, 3, '#a58365'); }
  }
  R(187, 148, 149, 7, '#452a30'); R(187, 148, 149, 2, '#bb7c52'); R(187, 150, 149, 3, '#87503d');
  R(191, 131, 141, 10, '#a1968e'); R(193, 129, 137, 7, '#e9dfc8'); R(196, 128, 131, 2, '#fff4d9');
  R(194, 136, 136, 2, '#c4c2bf'); R(194, 139, 136, 1, '#645e73');
  for (const x of [208, 223, 245, 261, 268]) {
    R(x, 135, 2, 5, '#948c93'); R(x + 2, 134, 3, 4, '#ded6cd');
  }
  R(195, 121, 38, 7, '#b7abb1'); R(198, 119, 32, 6, '#dedad1'); R(201, 118, 26, 2, '#faf1dd');
  R(202, 122, 1, 4, '#9d949e'); R(227, 120, 2, 4, '#b8b3b3');
  // A red wool blanket, folded twice with the woven border out.
  R(277, 116, 48, 13, '#692038'); R(279, 114, 44, 2, '#fc9171');
  for (const y of [116, 121, 125]) {
    R(278, y, 46, 3, '#bf3839'); R(278, y, 45, 1, '#f2614b'); R(281, y + 2, 40, 1, '#99223b');
    for (const x of [281, 318]) { R(x, y, 3, 3, '#ffd37a'); R(x + 4, y, 1, 3, '#f6a955'); }
  }
  R(286, 122, 29, 22, '#991e36'); R(288, 122, 25, 18, '#cc4140');
  for (const y of [124, 137, 139]) R(287, y, 27, 1, '#ffc46e');
  for (let i = 0; i < 3; i++) for (let j = -3; j <= 3; j++) {
    const w = 3 - Math.abs(j);
    R(292 + i * 8 - w, 131 + j, 1 + 2 * w, 1, '#fbc666');
    if (w > 1) R(294 + i * 8 - w, 131 + j, 2 * w - 3, 1, '#ae3040');
  }
  for (let x = 287; x <= 313; x += 3) R(x, 143, 1, 3 + (x % 2), '#f4ac62');
  for (const x of [186, 330]) {
    const y = x === 186 ? 112 : 125;
    R(x, y, 7, 165 - y, '#3a2631'); R(x + 1, y, 4, 164 - y, '#90543b');
    R(x + 1, y, 1, 164 - y, '#e19c60'); R(x - 1, y - 2, 9, 4, '#a86342'); R(x, y - 3, 7, 2, '#eaa460');
    R(x, 149, 7, 6, '#53383d'); R(x + 2, 150, 3, 3, '#e3b66d'); R(x - 1, 162, 9, 3, '#5a3834');
  }
  E.stands();
  for (const [x, y] of [[229, 163], [248, 165]]) {
    E.stands(y);
    R(x, y - 2, 16, 3, '#291d2b'); R(x + 1, y - 3, 14, 2, '#a56339'); R(x + 2, y - 3, 11, 1, '#e5af6d');
    R(x + 1, y - 7, 2, 5, '#764130'); R(x + 3, y - 6, 3, 2, '#ba7142');
    for (let i = 0; i < 4; i++) { R(x + 5 + i, y - 3 - i, 2, 2, '#cc8545'); R(x + 8 + i, y - 6 + i, 2, 2, '#e4b16a'); }
    E.stands();
  }
}

// He scratched his victories in fives in the plaster beside the window.
function cineCellWins(R, wins) {
  for (let i = 0; i < Math.min(40, wins); i++) {
    const g = Math.floor(i / 5), k = i % 5, x = 286 + (g % 4) * 16, y = 77 + Math.floor(g / 4) * 14;
    if (k < 4) {
      R(x + k * 3 + 1, y + 1, 1, 9, '#cbbba8'); R(x + k * 3, y + k % 2, 1, 9, '#352839');
    } else for (let q = 0; q < 14; q++) {
      const v = y + 7 - Math.floor(q / 2);
      R(x - 2 + q, v + 1, 1, 1, '#cbbba8'); R(x - 2 + q, v, 1, 1, '#352839');
    }
  }
}

// What he hung up after training. A net hangs in the helmet's place for the man who fought with one.
function cineCellKit(E, cls) {
  const { R } = E, style = CLASSES[cls] || CLASSES.murmillo;
  R(354, 74, 66, 36, 'rgba(39,26,41,.16)');
  R(357, 68, 64, 8, '#332536'); R(355, 66, 64, 7, '#714335'); R(355, 66, 64, 1, '#b48558');
  for (const x of [363, 384, 405]) {
    R(x, 69, 4, 7, '#33212d'); R(x, 68, 3, 4, '#e2ab5d');
  }
  for (const x of [363, 410]) {
    R(x, 72, 5, 38, '#412430'); R(x + 1, 73, 3, 36, '#9d563e');
    for (let y = 78; y < 103; y += 6) R(x + 2, y, 1, 2, '#efb566');
    R(x - 1, 102, 7, 6, '#cf9549'); R(x, 103, 5, 4, '#43232e');
  }
  if (style.net) {
    for (let i = -14; i <= 14; i++) {
      const v = 75 + Math.abs(i) * 2;
      for (let j = v; j < 110; j++) if ((j + i) % 6 === 0 || (j - i) % 6 === 0) R(386 + i, j, 1, 1, '#f6c67d');
      if (i % 4 === 0) R(385 + i, 110 - Math.abs(i) % 3, 3, 3, '#494053');
    }
  } else if (style.helm === 'band') {
    for (let i = 0; i < 18; i++) {
      const w = 2 + Math.round(5 * Math.sin(Math.PI * i / 18));
      R(385 - w, 73 + i, 3, 1, '#b8303b'); R(385 + w, 73 + i, 3, 1, '#f25341');
    }
    R(383, 89, 7, 4, '#efb154'); R(383, 93, 3, 14, '#8d2034'); R(389, 93, 3, 10, '#d54032');
  } else {
    // A bronze faceguard with a narrow slit under the brim.
    R(385, 72, 3, 11, '#543536');
    for (let j = 0; j < 8; j++) {
      const w = Math.round(Math.sqrt(64 - (7 - j) ** 2));
      R(386 - w, 83 + j, 2 * w, 1, '#85542c'); R(386 - w, 83 + j, w + 2, 1, '#d3923e'); R(385 - (w >> 1), 83 + j, 2, 1, '#ffefa7');
    }
    R(377, 90, 19, 2, '#583535'); R(377, 90, 19, 1, '#facc66'); R(381, 92, 12, 8, '#a86631');
    R(380, 92, 10, 2, '#291f29'); R(385, 92, 1, 5, '#ffde82');
    for (let x = 381; x < 392; x += 2) R(x, 95, 1, 5, '#ffbc57');
    R(382, 100, 9, 1, '#6c4541'); R(382, 95, 1, 4, '#fff5ad'); R(391, 94, 2, 6, '#72412e');
    const w = style.helm === 'crest' ? 9 : style.helm === 'plume' ? 3 : 6;
    R(385 - w, 78, 2 * w, 4, '#a02733'); R(388 - w, 77, 2 * w - 1, 2, '#ee6444'); R(384, 80, 4, 4, '#ecb653');
    for (let x = 388 - w; x < 387 + w; x += 3) R(x, 76, 1, 4, '#ffae67');
  }
  cineArms(E, cls, true);
}

// The passage beyond the arch is lit all night. Its lamp throws a long patch of light across the flags.
function cineCellDoor(E) {
  const { R } = E;
  for (let j = 0; j < 38; j++) {
    const w = Math.round(Math.sqrt(38 * 38 - (37 - j) ** 2));
    R(491 - w, 31 + j, w * 2, 1, '#b5845a');
    if (j >= 8) {
      const v = Math.round(Math.sqrt(30 * 30 - (37 - j) ** 2));
      R(491 - v, 31 + j, 2 * v, 1, '#542634');
    }
  }
  for (let j = 0; j < 13; j++) {
    const a = Math.PI * j / 12;
    for (let r = 30; r <= 38; r++) R(491 + Math.cos(a) * r, 68 - Math.sin(a) * r, 1, 1, '#49333b');
  }
  R(486, 29, 10, 12, '#e1a869'); R(486, 29, 10, 2, '#ffda8d');
  for (let j = 0; j < 29; j++) {
    const w = Math.round(Math.sqrt(841 - (28 - j) ** 2));
    R(491 - w, 40 + j, 2 * w, 1, j % 6 === 4 ? '#623127' : '#8a4630');
  }
  R(461, 69, 60, 73, '#b56736'); E.brick(461, 69, 60, 60, 'rgba(74,34,21,.24)');
  R(461, 128, 60, 14, '#e3994e'); R(461, 128, 60, 1, '#7e4126');
  for (const y of [131, 136, 141]) R(461, y, 60, 1, '#ac5b35');
  R(463, 69, 50, 2, '#774031'); R(464, 71, 47, 1, '#dc8442');
  R(461, 69, 19, 59, '#622f29'); R(463, 77, 13, 51, '#361f2c'); R(464, 78, 1, 49, '#d2843f');
  R(512, 65, 9, 77, '#583030'); R(512, 67, 1, 73, '#f9ab56');
  for (const x of [453, 521]) {
    R(x, 68, 8, 74, '#633a35');
    for (let j = 0; j < 6; j++) {
      const y = 69 + 12 * j;
      R(x, y, 8, 11, j % 2 ? '#a36c47' : '#9a6044'); R(x, y, 8, 1, '#ce9161');
      R(x === 453 ? x + 6 : x, y, 2, 11, '#e6a367');
    }
    for (const y of [66, 136]) { R(x - 3, y, 14, 5, '#704336'); R(x - 3, y, 14, 2, '#f1ad63'); }
  }
  R(496, 41, 1, 47, '#281f2a'); R(506, 44, 1, 44, '#281f2a');
  R(494, 87, 15, 3, '#592d23'); R(496, 90, 11, 2, '#753e24'); R(495, 87, 13, 1, '#ffd266'); R(500, 92, 3, 4, '#d49442');
  E.lamp(501, 87); E.fire(501, 84, 64);
  E.bare(() => {
    for (let y = 0; y < 48; y++) R(461 - y * 1.7, 142 + y, 59 + Math.round(y * 2.1), 1, 'rgba(250,152,64,.29)');
    R(459, 142, 64, 2, '#ffbd69');
  });
}

PLACE_SCENES.cine_cell = { indoor: true, floor: 142, draw(E) {
  const F = cineLost();
  cineCellWall(E);
  cineCellWindow(E);
  cineCellWins(E.R, F.wins);
  cineCellDoor(E);
  cineCellKit(E, F.cls);
  cineCellBed(E);
  // One of his fellows has stopped in the doorway. A little while passes before he bows his head.
  if (F.n > 0) {
    const lift = clamp((cineU() - 1.4) / 0.8, 0, 1), bowed = lift > 0.7;
    E.P(483, 154, -1, { staff: 1, tunic: '#793e36', skin: '#d8a373', hair: '#2a1c14', cloak: '#4f3640',
      face: bowed ? 'down' : 'up', shut: bowed, hand: [5 + Math.round(3 * Math.sin(lift * Math.PI)), -14 - Math.round(10 * lift)] });
  }
} };

// ---------- the letter ----------
// The two counting rooms have limewash above a red dado, heavy beams and a carpet under the table.
function cineCountingRoom(E, emblem = cineBalance) {
  const { R } = E;
  R(0, 0, 590, 142, '#dfb47e'); R(0, 103, 590, 39, '#a84532');
  for (let i = 0; i < 135; i++) {
    const x = i * 137 % 570, y = 22 + i * 41 % 117;
    R(x, y, 5 + i % 14, 1 + i % 3, i % 3 ? 'rgba(98,49,24,.07)' : 'rgba(255,242,192,.14)');
  }
  for (let x = 5; x < 580; x += 46) {
    R(x, 108, 41, 26, '#843127'); R(x + 1, 109, 39, 24, '#b74e36'); R(x + 2, 110, 37, 22, '#94382b');
    if (x > 220 && x < 370) continue;
    R(x + 17, 120, 7, 2, '#e8954b'); R(x + 19, 118, 3, 6, '#e8954b');
  }
  R(0, 99, 590, 5, '#743833'); R(0, 100, 590, 2, '#edba60'); R(0, 104, 590, 1, '#ffd58a');
  R(0, 135, 590, 7, '#5d3029'); R(0, 135, 590, 2, '#c97942');
  emblem(R);
  for (let j = 0; j < 6; j++) R(0, 17, 590, 5 + 6 * j, 'rgba(37,15,13,.06)');
  R(0, 0, 590, 16, '#482824'); R(0, 16, 590, 6, '#7b4026'); R(0, 18, 590, 1, '#bc7140');
  for (let x = 9; x < 590; x += 47) {
    R(x, 0, 13, 24, '#412122'); R(x + 1, 0, 10, 22, '#794229'); R(x + 1, 18, 10, 2, '#b56337'); R(x + 5, 13, 2, 2, '#d59851');
  }
  for (const x of [5, 91, 215, 365, 502, 573]) {
    R(x - 3, 22, 18, 120, 'rgba(59,22,12,.25)'); R(x, 22, 10, 120, '#703b2a'); R(x + 1, 23, 7, 114, '#9c5732');
    R(x + 1, 24, 2, 110, '#bc7540');
    for (const y of [22, 131]) {
      R(x - 3, y, 16, 7, '#4d2624'); R(x - 3, y, 16, 2, '#d98944');
      for (const a of [x, x + 8]) R(a, y + 3, 2, 2, '#e6a552');
    }
  }
  E.floor(142, '#956443', 'rgba(48,21,12,.42)', 'boards');
  E.bare(() => {
    for (let i = 0; i < 90; i++) R(i * 127 % 570, 145 + i * 13 % 44, 3 + i % 13, 1, i % 2 ? 'rgba(43,19,11,.16)' : 'rgba(255,210,137,.18)');
    R(0, 142, 590, 8, 'rgba(57,24,18,.19)');
    // A narrow carpet under the table.
    for (let j = 0; j < 26; j++) {
      const w = 78 + Math.floor(j * 0.64);
      R(294 - w, 151 + j, 2 * w, 1, j % 5 === 0 ? '#8c352c' : '#a9422e');
      for (const d of [-1, 1]) R(293 + d * (w - 4), 151 + j, 2, 1, '#df9050');
    }
    R(206, 170, 176, 1, '#ffd080'); R(204, 174, 180, 1, '#ffd080');
    for (let x = 202; x < 387; x += 4) R(x, 177, 2, 2 + x % 3, '#d79e5f');
  });
}


function cineBalance(R) {
  // The dark panel and the two pans hanging from their chains.
  R(228, 17, 134, 83, '#6d3b31'); R(231, 17, 128, 81, '#204448'); R(235, 22, 120, 72, '#cb9346'); R(236, 23, 118, 70, '#275254');
  for (const x of [240, 349]) for (const y of [30, 87]) {
    R(x - 2, y, 5, 1, '#efbf6b'); R(x, y - 2, 1, 5, '#efbf6b');
    R(x - 2, y - 2, 1, 1, '#e8a346'); R(x + 2, y + 2, 1, 1, '#e8a346');
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const x = 295 + d * (15 + i * 4), y = 83 - Math.floor(i * i / 5);
      R(x - 2, y, 5, 1, '#9b883e');
      R(x, y - 3, 2, 3, '#e5b450'); R(x - d, y - 4, 2, 2, '#f6c767');
      R(x + 2 * d, y + 1, 3, 2, '#be8f37');
    }
  }
  R(294, 39, 3, 36, '#b17a35'); R(294, 38, 1, 36, '#ffde79'); R(293, 36, 5, 4, '#ffce62');
  R(267, 46, 57, 3, '#8f5b2b'); R(267, 46, 57, 1, '#ffdc7a'); R(292, 44, 7, 6, '#ebb450');
  R(294, 45, 3, 3, '#fff0a4'); R(293, 54, 5, 3, '#ffc858'); R(293, 68, 5, 2, '#ffcf52'); R(289, 74, 13, 3, '#e4a243'); R(285, 77, 21, 1, '#ffe08a');
  for (const x of [270, 320]) {
    R(x - 1, 44, 3, 6, '#e7a751');
    for (let j = 0; j < 15; j++) for (const d of [-1, 1]) R(x + d * Math.round(j * 0.65), 49 + j, 1, 1, '#f6c96f');
    for (let j = 0; j < 6; j++) R(x - 11 + j * 2, 64 + j, 23 - j * 4, 1, j === 0 ? '#fff09a' : j < 3 ? '#e6a548' : '#b17132');
  }
}

// Through the door where the messenger came in, and the shutters over the rooftops.
function cineCountingStreet(E) {
  const { R, T } = E;
  R(24, 40, 58, 102, '#492621'); R(29, 44, 48, 98, '#b7dded'); R(29, 74, 48, 62, '#ffe0a0');
  R(29, 107, 48, 35, '#bc8155'); R(29, 110, 48, 32, '#ebc18a');
  for (let i = 0; i < 9; i++) R(30 + i * 19 % 31, 112 + i * 7 % 29, 15, 1, '#c08d60');
  R(30, 84, 34, 23, '#d7905c'); E.tiles(29, 79, 36, 6);
  R(37, 88, 11, 19, '#643728'); R(54, 90, 6, 7, '#824127'); R(57, 90, 1, 7, '#e7ba74');
  for (let i = 0; i < 9; i++) R(31 + i * 4, 78 + (i % 2), 3, 2, '#ffb267');
  R(30, 66, 34, 2, '#fff4cc'); R(39, 64, 11, 2, '#fff4cc');
  for (let j = 0; j < 24; j++) {
    const w = 1 + (j >> 3);
    R(57 - w, 55 + j, w * 2, 1, '#546c43'); R(57 - w, 55 + j, w, 1, '#829543');
  }
  R(64, 45, 13, 97, '#764129'); R(64, 45, 2, 97, '#c78045');
  for (const y of [58, 123]) { R(64, y, 13, 4, '#442725'); R(66, y + 1, 2, 2, '#d89d4e'); }
  R(66, 93, 5, 6, '#d69339'); R(67, 94, 3, 4, '#623126');
  R(21, 35, 64, 7, '#74402d'); R(21, 35, 64, 2, '#d38f57');
  E.bare(() => { R(24, 141, 58, 3, '#f5c385'); R(22, 144, 62, 2, '#99613f'); });
  E.shaft([[29, 83], [64, 83], [166, 187], [64, 187]]);
  // A cypress, the hills and a little of the roof below the window.
  R(395, 33, 87, 59, '#552d26'); R(399, 36, 79, 53, '#86c7df'); R(399, 57, 79, 32, '#bbdde1');
  for (let i = 0; i < 3; i++) {
    const x = 406 + i * 21 + Math.round(5 * Math.sin(T * 0.24)), y = 47 + i * 3;
    R(x, y, 18, 2, '#fff5d9'); R(x + 5, y - 2, 7, 2, '#fff5d9');
  }
  for (let j = 0; j < 79; j++) {
    const h = 19 + Math.round(4 * Math.sin(j / 10) + 2 * Math.cos(j / 4));
    R(399 + j, 89 - h, 1, h, '#879a88');
  }
  for (let i = 0; i < 6; i++) {
    const x = 399 + i * 13, y = 74 + i * 3 % 7;
    R(x, y, 12, 89 - y, i % 2 ? '#b6704e' : '#ebc383'); R(x, y, 12, 2, '#a4452b'); R(x + 2, y - 1, 8, 1, '#d56935');
    R(x + 3, y + 5, 2, 3, '#763e31'); R(x + 8, y + 5, 2, 3, '#763e31');
  }
  for (const x of [410, 458]) {
    const h = x === 410 ? 37 : 29;
    for (let j = 0; j < h; j++) {
      const w = 1 + Math.floor(4 * Math.sin(j / h * 2.8)), dx = j < 12 ? Math.round(Math.sin(T * 1.2 + x)) : 0;
      R(x + dx - w, 89 - h + j, 2 * w, 1, '#315345'); R(x + dx - w, 89 - h + j, w - j % 2 + 1, 1, '#648242');
    }
  }
  R(437, 36, 3, 53, '#693620'); R(437, 36, 1, 53, '#efa350');
  for (const x of [381, 482]) {
    R(x, 34, 14, 56, '#693321');
    for (let j = 0; j < 3; j++) R(x + 1 + j * 4, 35, 3, 54, '#a4582f');
    for (const y of [40, 78]) { R(x, y, 14, 4, '#50302a'); R(x + 5, y + 1, 2, 2, '#dfa956'); }
  }
  R(391, 89, 95, 5, '#8c462a'); R(391, 89, 95, 2, '#ffc572'); R(396, 94, 86, 3, 'rgba(74,32,21,.28)');
  E.shaft([[399, 89], [478, 89], [362, 181], [239, 181]]);
}


// The rolls of the accounts have coloured ties to tell them apart.
function cineAccounts(E, school) {
  const { R } = E;
  const roll = (x, y, w, tie) => {
    R(x, y, w, 5, '#ac7340'); R(x, y, w, 3, '#f8d892'); R(x + 1, y, w - 2, 1, '#fff3be');
    R(x + 1, y + 1, 2, 2, '#805234'); R(x + (w >> 1), y, 2, 5, tie);
  };
  E.stands(150);
  R(107, 147, 105, 5, 'rgba(46,21,19,.36)'); R(109, 39, 98, 111, '#552d26'); R(111, 42, 94, 101, '#301f22');
  for (let i = 0; i < 5; i++) R(111 + i * 23, 42, 2, 99, '#97502e');
  for (let j = 0; j < 5; j++) {
    const y = 41 + j * 20;
    for (let i = 0; i < 4; i++) {
      const x = 114 + i * 23, n = Math.floor(wildHash(i, j, school ? 4402 : 4401) * 4);
      for (let k = 0; k < n; k++) roll(x + ((j + k) % 2), y + 12 - k * 5, 14 + (i + k) % 4, ['#b53929', '#448381', '#81547a'][(i + j) % 3]);
    }
    R(109, y + 17, 98, 3, '#8d4328'); R(109, y + 17, 98, 1, '#d18a49');
  }
  for (const y of [35, 98, 138]) {
    R(106, y, 104, 5, '#653123'); R(106, y, 104, 2, '#bf7841');
    for (const x of [110, 202]) R(x, y + 2, 3, 3, '#e7a549');
  }
  E.stands();
  if (school) { cinePrizes(E); return; }
  // A low coffer, writing tablets and rolls waiting to be put away.
  E.stands(150);
  R(399, 148, 81, 4, 'rgba(46,21,19,.35)'); R(403, 125, 72, 25, '#472023');
  for (const y of [125, 131, 137, 143]) R(404, y, 70, 5, '#90472c');
  R(401, 123, 76, 4, '#613323'); R(401, 123, 76, 1, '#d59046');
  for (const x of [410, 463]) {
    R(x, 123, 5, 27, '#53312c'); R(x, 123, 1, 27, '#cb8641');
    for (const y of [125, 133, 145]) R(x + 2, y, 2, 2, '#f4be66');
  }
  R(435, 129, 8, 8, '#eeb255'); R(438, 131, 2, 4, '#663624');
  for (let i = 0; i < 3; i++) roll(411 + i * 2, 118 - i * 5, 23, '#943636');
  R(444, 119, 22, 4, '#44272a'); R(446, 116, 22, 3, '#bf6c36'); R(446, 116, 22, 1, '#efae60');
  E.stands();
  for (const x of [485, 496, 524]) {
    const y = x === 496 ? 155 : 149;
    E.stands(y); E.amphora(x, y, x === 485 ? '#a9472c' : '#c57239'); E.stands();
  }
  // A little olive in a pot set up in the light.
  R(521, 85, 43, 6, '#603329'); R(521, 85, 43, 2, '#c17a43');
  for (const x of [525, 554]) { R(x, 91, 5, 7, '#75382a'); R(x, 91, 1, 7, '#a24f2b'); }
  for (let i = 0; i < 7; i++) {
    const d = i - 3;
    for (let j = 0; j < 15; j++) {
      const x = 542 + Math.round(d * (0.4 + j * 0.43)), y = 72 - j - Math.max(0, j - 5) * (3 - Math.abs(d)) * 0.25;
      R(x, y, 2, 2, '#665025');
      if (j % 3 === 2) {
        const a = j % 2 ? -1 : 1;
        R(x + a, y - 1, 3, 2, '#43522c'); R(x + 2 * a, y - 2, 3, 2, (i + j) % 3 ? '#75863b' : '#9a9e4a');
      }
    }
  }
  R(530, 69, 26, 4, '#853a24'); R(532, 73, 22, 8, '#bc4e2c'); R(534, 81, 18, 4, '#873726');
  R(530, 69, 26, 1, '#ee8741'); R(532, 76, 22, 2, '#fec477'); R(535, 73, 3, 8, 'rgba(255,194,122,.38)');
  E.stands(163);
  R(352, 162, 24, 2, 'rgba(54,23,16,.4)');
  for (const x of [355, 370]) { R(x, 150, 3, 13, '#5e3224'); R(x, 150, 1, 12, '#bd7640'); }
  R(357, 158, 14, 2, '#723c25'); R(352, 148, 24, 4, '#7a3927'); R(352, 148, 24, 1, '#d48c45');
  E.stands();
}


// The same table is laid for the business of each letter.
function cineWritingTable(E, lay) {
  const { R } = E;
  E.bare(() => { R(250, 163, 88, 7, 'rgba(48,16,13,.34)'); R(254, 169, 80, 2, 'rgba(47,15,14,.29)'); });
  E.stands(169);
  R(260, 161, 69, 3, '#51251e'); R(260, 161, 69, 1, '#ab5629');
  for (const x of [257, 324]) {
    R(x, 149, 6, 20, '#46221e'); R(x + 1, 151, 3, 16, '#a85527'); R(x + 1, 152, 1, 14, '#f29644');
    for (const y of [153, 166]) { R(x - 1, y, 8, 3, '#71321d'); R(x - 1, y, 8, 1, '#edac52'); }
  }
  R(253, 145, 81, 7, '#59241c'); R(253, 145, 81, 2, '#e89645'); R(253, 148, 81, 2, '#a14522');
  R(276, 145, 35, 19, '#562038'); R(276, 145, 35, 2, '#a14759');
  for (const y of [149, 158, 160]) R(277, y, 33, 1, '#f6ae53');
  for (let x = 280; x < 311; x += 7) {
    R(x - 2, 153, 5, 1, '#ffca5e'); R(x - 1, 152, 3, 3, '#e58a40'); R(x, 151, 1, 5, '#ffda7c');
    R(x - 1, 164, 2, 2, '#faca6a');
  }
  lay(R);
  E.stands();
}

// One more denarius comes to rest every count. He puts them in two piles beside the purse.
function cinePurse(R, coins) {
  // The open mouth of the leather purse, the drawstring hanging over its side.
  R(271, 144, 20, 1, '#502225');
  for (let j = 0; j < 12; j++) {
    const w = 5 + Math.round(5 * Math.sin(j / 12 * 2.8));
    R(280 - w, 133 + j, 2 * w, 1, '#69261b'); R(281 - w, 133 + j, w + 4, 1, j < 10 ? '#bd5826' : '#83301a');
    if (j < 9) R(283 - w, 133 + j, 2, 1, '#ed8a37');
  }
  R(278, 134, 1, 4, '#813118'); R(282, 134, 1, 3, '#813118');
  R(274, 129, 12, 5, '#6e2b20'); R(272, 128, 16, 3, '#dd8138'); R(274, 128, 12, 2, '#522221');
  R(276, 128, 4, 1, '#ffcc44'); R(281, 127, 3, 2, '#ffed7a');
  R(273, 132, 15, 2, '#efb148'); R(287, 131, 3, 3, '#ffd873'); R(289, 134, 1, 6, '#f8ac35');
  R(286, 133, 1, 5, '#ffe082'); R(288, 139, 3, 2, '#fcbd39');
  for (let i = 0; i < coins; i++) {
    const x = 255 + (i % 2) * 7, y = 143 - Math.floor(i / 2) * 2;
    R(x, y, 6, 2, '#a04b18'); R(x, y, 6, 1, '#ffcf39'); R(x + 1, y, 2, 1, '#fff9a9');
  }
  // A wax tablet, stylus and the two halves of the broken seal.
  R(296, 142, 16, 3, '#4b2219'); R(297, 141, 15, 2, '#bf8648'); R(299, 141, 11, 1, '#612923');
  for (let i = 0; i < 11; i++) R(299 + i, 140 - Math.floor(i / 4), 1, 1, '#f7cf79');
  R(314, 142, 3, 3, '#9a211f'); R(318, 143, 2, 2, '#c02b1a'); R(314, 142, 2, 1, '#ff6544');
}

// His other hand holds the change. Once the last coin is down he looks up and waits.
function cineMessenger(E, u) {
  const beat = 1.4, count = Math.min(5, u / beat), laid = Math.floor(count), f = count - laid;
  const reach = clamp((f - 0.28) / 0.72, 0, 1), back = clamp(f / 0.28, 0, 1);
  const pile = n => [9 + 7 * (n % 2), -27 - Math.floor(n / 2) * 2];
  const [x0, y0] = pile(Math.max(0, laid - 1)), [x1, y1] = pile(laid);
  const done = clamp((u - 5 * beat) * 1.5, 0, 1), to = laid === 5 ? done : back;
  const x = Math.round(x0 + ((laid === 5 ? 3 : 5) - x0) * to + (x1 - 5) * reach);
  const y = Math.round(y0 + ((laid === 5 ? -15 : -24) - y0) * to + (y1 + 24) * reach - 4 * Math.sin(Math.PI * reach));
  E.P(247, 166, 1, { tunic: '#946240', cloak: '#733822', skin: '#bb7443', hair: '#372021', item: 'bag',
    face: done > 0.7 ? 'up' : 'down', hand: [x, y], far: [6, -23 + Math.round(done * 7)],
    on: (P, A) => {
      // The leather flap of the satchel and the dust on his hem.
      P(-8, -23, 5, 10, '#602920'); A(-8, -23, 5, 4, '#c1783f'); A(-6, -20, 1, 2, '#ffce56');
      P(-4, -12, 8, 2, '#bc8252'); A(-3, -12, 2, 1, '#dba671'); A(2, -11, 2, 1, '#e0ad72');
      if (laid < 5 && f >= 0.28) { P(x - 1, y + 2, 4, 2, '#c16b1c'); A(x - 1, y + 2, 4, 1, '#ffe650'); }
    } });
  return 2 + laid;
}

// The letter unrolls between his hands. The first has a red cord, the summons the Emperor's purple.
function cineRead(E, u, imperial) {
  // Four lines, then he lifts his eyes from the summons to the rider.
  const look = imperial ? clamp((u - 4.5) / 0.8, 0, 1) : 0;
  const open = clamp((u - 0.25) / 1.6, 0, 1), h = 3 + Math.round(8 * open), top = -28 - Math.round(6 * open) + Math.round(2 * look), bottom = top + h;
  cineYou(E, imperial ? 245 : 341, imperial ? 170 : 166, imperial ? 1 : -1, { face: look > 0.5 ? 'up' : 'down', hand: [7, bottom], far: [14, top],
    on: (P, A) => {
      P(7, top, 12, h + 1, '#ffe8ab'); A(7, top, 1, h, '#dba468');
      for (let j = 2; j < h - 1; j += 2) A(9, top + j, j === 2 ? 5 : 8 - j % 3, 1, imperial ? '#542536' : '#996034');
      for (const y of [top, bottom]) { P(6, y, 14, 2, '#d29d5c'); A(6, y, 14, 1, '#fff6cc'); A(18, y, 1, 2, '#af7442'); }
      if (imperial) {
        A(8, top, 10, 1, '#8c3071'); A(10, bottom, 7, 1, '#94336c');
        P(16, bottom + 2, 2, 3, '#7a3a8e'); P(15, bottom + 4, 4, 3, '#c41f1e'); A(16, bottom + 4, 2, 1, '#ff884e');
      } else { P(15, bottom + 2, 1, 2, '#ac241c'); P(16, bottom + 3, 2, 1, '#e93f29'); }
      P(6, bottom, 3, 2, '#de955e'); A(6, bottom, 2, 1, '#ffbe7c');
    } });
}

function cineLetter(E) {
  const u = cineU();
  cineCountingRoom(E);
  cineCountingStreet(E);
  cineAccounts(E);
  const coins = cineMessenger(E, u);
  cineWritingTable(E, R => cinePurse(R, coins));
  cineRead(E, u);
}
PLACE_SCENES.cine_letter = { indoor: true, floor: 142, draw: cineLetter };

// In the school the colours hang in the place of the balance. A pair of blades lies in a wreath of gold.
function cineSchoolColours(R) {
  R(247, 22, 101, 80, 'rgba(35,14,26,.38)');
  R(239, 26, 112, 4, '#5d3323'); R(238, 26, 114, 1, '#f6c46c');
  for (const x of [236, 348]) { R(x, 25, 6, 6, '#c57e32'); R(x + 1, 25, 3, 3, '#ffdb82'); }
  for (let i = 0; i < 9; i++) R(251 + 10 * i, 25, 7, 11, '#8a2a20');
  for (let i = -46; i <= 46; i++) {
    const h = 81 - Math.floor(Math.abs(i) * 0.35), x = 295 + i;
    R(x, 31, 1, h, Math.abs(i) % 23 < 5 ? '#922238' : '#ab2936');
    R(x, 30 + h, 1, 2, '#f2ad45'); R(x, 26 + h, 1, 1, '#f2ad45');
    if (i % 4 === 0) R(x, 32 + h, 1, 3, '#ffcb65');
  }
  R(249, 34, 93, 2, '#edac4a');
  for (const d of [-1, 1]) {
    R(294 + d * 42, 37, 2, 54, '#f4b455');
    for (let i = 0; i < 12; i++) {
      const a = i * 0.18 + 0.09, x = 295 + d * Math.round(35 * Math.sin(a)), y = 65 + Math.round(28 * Math.cos(a));
      R(x - 2, y, 5, 2, '#c17e26'); R(x - 1, y - 3, 2, 4, '#ffd16a');
      R(x + d * 3 - 1, y + 1, 3, 2, '#ffbe4d'); R(x + d * 4 - 1, y, 2, 2, '#ffe992');
    }
    for (let j = -21; j <= 18; j++) {
      const x = 295 + d * j, y = 63 + j, w = Math.min(3, j + 21);
      if (j < 10) {
        R(x - w, y, w * 2 + 1, 1, '#c68b42'); R(x - w, y, w + 1, 1, '#ffe8a0');
      } else R(x - 1, y, 3, 1, j % 3 ? '#f5b34a' : '#81391e');
    }
    for (let i = -5; i <= 5; i++) R(294 + d * (10 + i), 73 - i, 3, 2, '#ffcc63');
    R(293 + d * 18, 79, 5, 5, '#e89d36'); R(294 + d * 18, 79, 3, 2, '#fff7a5');
  }
}

// The rider came in at dusk. The door is barred again and the town is lighting its lamps.
function cineEvening(E) {
  const { R, T } = E;
  R(24, 39, 58, 103, '#371f27'); R(21, 35, 64, 7, '#653424'); R(21, 35, 64, 2, '#dd9049');
  for (let i = 0; i < 7; i++) {
    const x = 29 + i * 7;
    R(x, 45, 6, 95, i % 2 ? '#82432a' : '#74352a'); R(x, 45, 1, 95, '#bd6c37');
    for (let j = 0; j < 4; j++) R(x + 3, 50 + j * 21 + i % 3, 1, 7 + i, '#552523');
  }
  for (const y of [54, 116]) {
    R(28, y, 50, 6, '#382730'); R(28, y, 50, 1, '#86604f');
    for (let x = 30; x < 78; x += 7) R(x, y + 2, 2, 2, '#c79053');
  }
  R(19, 98, 68, 8, '#512926'); R(19, 98, 68, 2, '#d28c48');
  for (const x of [24, 77]) { R(x, 95, 5, 14, '#382632'); R(x + 1, 96, 1, 11, '#a56b41'); }
  R(48, 71, 11, 12, '#492635'); R(51, 73, 5, 6, '#db903e');
  for (let i = 0; i < 20; i++) R(52 + 5 * Math.cos(i * Math.PI / 10), 82 + 6 * Math.sin(i * Math.PI / 10), 2, 2, i < 10 ? '#ca8538' : '#ffe08d');
  E.bare(() => { R(23, 141, 60, 3, '#754134'); R(20, 144, 66, 2, '#482532'); });
  // The evening star above the arena. The last light is caught in the upper seats.
  R(379, 27, 121, 76, '#3a202c'); R(383, 30, 113, 69, '#694133');
  for (let j = 0; j < 6; j++) R(386, 32 + j * 10, 107, 10, ['#415caa', '#936ab5', '#e77798', '#ff8c70', '#ffad61', '#ffe19d'][j]);
  for (let j = 0; j < 12; j++) R(390 + j * 59 % 98, 35 + j * 11 % 16, 1, 1, '#eee2cd');
  R(464, 42, 5, 1, '#ffe6ac'); R(466, 40, 1, 5, '#fff6cd');
  for (let i = 0; i < 4; i++) {
    const x = 397 + i * 19 + Math.round(7 * Math.sin(0.22 * T)), y = 51 + i * 4;
    R(x, y, 21, 1, '#ff997c'); R(x + 4, y - 2, 14, 2, '#b66975');
  }
  for (let j = 0; j < 107; j++) {
    const y = 76 - Math.round(3 * Math.sin(0.17 * j) + 4 * Math.cos(0.08 * j));
    R(386 + j, y, 1, 97 - y, '#66374c');
  }
  for (let i = 0; i < 9; i++) {
    const x = 417 + 5 * i, y = 61 + Math.floor((i - 4) ** 2 / 6);
    R(x, y, 5, 23, '#ae544e'); R(x, y, 5, 1, '#ffcf77');
    for (let j = 0; j < 3; j++) {
      const v = y + 2 + j * 6;
      R(x + 1, v + 1, 3, 4, '#361d3b'); R(x + 2, v, 1, 1, '#361d3b'); R(x + 4, v, 1, 5, '#ffae66');
      if ((i + j * 2) % 4 === 0) R(x + 1, v + 3, 2, 2, '#ffbb4c');
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = 387 + 10 * i, y = 79 + i * 13 % 8;
    R(x, y, 12, 97 - y, '#402840'); R(x - 1, y, 14, 1, '#bd5e4c');
    R(x + 2, y + 3, 2, 3, Math.sin(T * 4 + i) > 0 ? '#ffa944' : '#ffdb7c');
  }
  for (const x of [400, 407, 477]) {
    const h = x === 407 ? 31 : 40;
    for (let j = 0; j < h; j++) {
      const w = Math.floor(3.8 * Math.sin(Math.PI * j / h));
      R(x - w, 97 - h + j, 1 + 2 * w, 1, '#232335');
    }
  }
  R(378, 96, 123, 5, '#68332c'); R(378, 96, 123, 1, '#fda465');
  R(379, 31, 7, 65, '#6e332c'); R(493, 31, 7, 65, '#6e332c');
  for (const x of [384, 492]) {
    const d = x === 384 ? 1 : -1;
    for (let j = 0; j < 65; j++) {
      const w = 5 + Math.round(Math.abs(42 - j) * 0.45);
      R(d > 0 ? x : x - w, 31 + j, w, 1, j > 39 && j < 44 ? '#ffbe49' : '#7b1837');
      R(x + d * (w - 2), 31 + j, 2, 1, '#ce4844');
    }
  }
}


// Three helmets on the bench under the window, and the rider's cloak on a peg.
function cinePrizes(E) {
  const { R } = E;
  E.stands(150);
  R(390, 149, 99, 3, 'rgba(30,11,20,.5)'); R(397, 130, 85, 20, '#381f27');
  for (const x of [398, 426, 454]) {
    R(x, 132, 26, 16, '#82402b'); R(x + 2, 134, 22, 12, '#602e28');
    R(x + 11, 135, 5, 5, '#da873b'); R(x + 12, 136, 3, 3, '#4a2831');
  }
  R(394, 126, 91, 5, '#743529'); R(394, 126, 91, 1, '#ffb457'); R(398, 148, 83, 2, '#a45630');
  for (const x of [413, 440, 467]) {
    const middle = x === 440;
    R(x - 6, 122, 13, 4, '#512525'); R(x - 7, 124, 15, 2, '#cb7839');
    R(x - 5, 116, 11, 7, '#c77935'); R(x - 6, 116, 10, 2, '#321a22');
    for (let j = 0; j < 7; j++) {
      const w = Math.round(Math.sqrt(43 - (6 - j) ** 2));
      R(x - w, 109 + j, w * 2 + 1, 1, '#88462a'); R(x - w, 109 + j, w, 1, '#d58c43');
      R(x - w + 1, 109 + j, 1, 1, '#ffdd81');
    }
    R(x - 8, 115, 16, 1, '#ffcb69'); R(x - 3, 110, 2, 4, '#ffe088');
    for (let i = -5; i < 3; i += 2) R(x + i, 119, 1, 4, '#ffe18b');
    R(x - 2, 106, 4, 4, '#bd7d37'); R(x - 5, 104, 11, 4, middle ? '#b51e38' : '#702039');
    R(x - 4, 103, 11, 2, middle ? '#ff9452' : '#f7703f');
    for (let i = 0; i < 4; i++) R(x - 4 + i * 3, 103, 1, 3, '#8c2335');
  }
  E.stands();
  R(521, 54, 42, 6, '#58252a'); R(521, 54, 42, 1, '#d68a40');
  for (const x of [527, 540, 553]) { R(x, 56, 4, 6, '#43202d'); R(x, 56, 3, 3, '#eda649'); }
  for (let j = 0; j < 71; j++) {
    const w = Math.min(18, 2 + Math.floor(j * 0.45));
    R(543 - w, 62 + j, 2 * w, 1, 'rgba(25,9,24,.34)');
    R(541 - w, 59 + j, 2 * w, 1, '#682768'); R(541 - w, 59 + j, 3, 1, '#df6986');
    if (j > 12) R(541 - Math.floor(w / 2), 59 + j, 2, 1, '#a84080');
    if (w > 6) R(540 + (w >> 1), 59 + j, 4, 1, '#451f56');
  }
  R(539, 61, 5, 5, '#f0ac44'); R(540, 62, 2, 2, '#fff08c');
  for (const y of [121, 124]) R(523, y, 36, 2, '#f9bb49');
  for (let i = 0; i < 5; i++) { R(526 + i * 7, 117, 3, 2, '#ffdb77'); R(527 + i * 7, 116, 1, 4, '#fa9e54'); }
  E.stands(158); E.amphora(506, 158, '#c46b36'); E.stands();
  E.stands(153); E.amphora(515, 153, '#8e4135'); E.stands();
}

// A bronze cup on each post lights the way to the table. An oil lamp stands by the letter.
function cineLetterLamps(E) {
  const { R } = E;
  for (const x of [220, 370]) {
    R(x - 5, 74, 11, 24, '#4e2926'); R(x - 3, 76, 7, 21, '#ae622c');
    R(x - 1, 77, 2, 18, '#efad4e'); R(x - 3, 95, 7, 3, '#713320');
    tavernLamp(E, x, 83, false); E.fire(x, 81, 74);
  }
  E.lamp(287, 129, 169); E.fire(287, 126, 61);
}

// The ivory case, the purple ribbon that bound it, and the wax broken in two.
function cineDispatch(R) {
  R(282, 143, 17, 2, '#54231c'); R(284, 142, 13, 2, '#da8937');
  R(289, 134, 4, 9, '#64321e'); R(290, 134, 1, 9, '#ffcf66');
  R(285, 131, 12, 4, '#a3541c'); R(283, 129, 15, 3, '#de8a22'); R(283, 129, 14, 1, '#fff095');
  R(297, 127, 4, 2, '#ffb731'); R(299, 128, 2, 4, '#d9852c'); R(297, 131, 3, 1, '#e58d29');
  R(302, 139, 25, 6, '#b46e35'); R(302, 139, 25, 4, '#ecd593'); R(303, 139, 23, 1, '#fff7cf');
  for (const x of [301, 325]) { R(x, 138, 3, 7, '#cd7d22'); R(x + 1, 139, 1, 4, '#ffed83'); }
  R(310, 138, 5, 7, '#702048'); R(311, 138, 2, 7, '#a84689');
  R(309, 145, 3, 10, '#7e2154'); R(314, 145, 2, 7, '#a64077'); R(309, 153, 3, 1, '#ffbc54');
  R(271, 141, 5, 4, '#94201a'); R(272, 140, 4, 3, '#eb4222'); R(273, 140, 2, 1, '#ffaf58');
  R(277, 142, 3, 3, '#b62119'); R(278, 142, 2, 1, '#fa7748');
}


const CINE_COURIER = { tunic: '#7a3a8e', skin: '#c9966c', hair: '#2a1c14' };
function cineRiderCase(P, A) {
  P(-7, -23, 5, 10, '#462439'); A(-7, -23, 5, 4, '#974431'); A(-5, -20, 2, 2, '#ffc95c');
  A(-3, -17, 6, 1, '#482127'); A(-1, -18, 2, 2, '#ffcf61');
}

// The rider takes his hand off the case, salutes and waits for the answer.
function cineRider(E, u) {
  const back = clamp((u - 0.6) / 1.2, 0, 1), salute = clamp((u - 1.8) / 0.6, 0, 1), bow = u > 1.7 && u < 3.8;
  const x = Math.round(14 - 9 * back), y = Math.round(-29 + 10 * back - 6 * salute);
  E.P(342, 166, -1, { ...CINE_COURIER, item: 'bag', face: bow ? 'down' : 'up',
    hand: [x, y], shut: bow, on: (P, A) => {
      A(-4, -26, 8, 1, '#e8b545'); A(-4, -11, 8, 1, '#e8b545');
      cineRiderCase(P, A);
    } });
}

function cineImperialLetter(E) {
  const { R } = E, u = cineU();
  cineCountingRoom(E, cineSchoolColours);
  cineAccounts(E, true);
  cineEvening(E);
  // Twilight lies deepest at the sides, away from the lamps.
  E.bare(() => {
    R(0, 0, 590, 190, 'rgba(23,10,45,.27)');
    for (let j = 0; j < 16; j++) {
      const w = 18 + j * 12;
      R(0, 0, w, 190, 'rgba(13,10,39,.032)'); R(590 - w, 0, w, 190, 'rgba(13,10,39,.022)');
    }
  });
  cineWritingTable(E, cineDispatch);
  cineLetterLamps(E);
  cineRead(E, u, true);
  cineRider(E, u);
}
PLACE_SCENES.cine_letter_rome = { indoor: true, floor: 142, draw: cineImperialLetter };

// ---------- the road to the school ----------
// The view wraps on either journey, even after the column has passed the start of the road.
const cineWrap = (n, span) => (n % span + span) % span;

// The aqueduct crosses the saddle below a farm. Out here even its shadow is a long way off.
function cineValley(E, s) {
  const { R } = E;
  E.bare(() => {
    const far = cineWrap(Math.round(s / 12), 720);
    for (let start = -far; start < 590; start += 720) {
      for (let i = 0; i < 18; i++) {
        const x = start + 333 + i * 16, y = 83 - Math.floor(i / 6);
        if (x < -18 || x > 590) continue;
        R(x, y, 16, 5, '#b58c71'); R(x, y, 16, 1, '#f6d49b'); R(x, y + 3, 16, 1, '#936c5e');
        R(x, y + 5, 4, 32, '#966f5d'); R(x + 3, y + 5, 2, 32, '#d4ab80');
        R(x - 1, y + 10, 7, 2, '#bb8d69'); R(x, y + 10, 6, 1, '#ebc288');
        for (let k = 0; k < 4; k++) {
          const w = [4, 2, 1, 1][k];
          R(x + 5, y + 5 + k, w, 1, '#d4ab80'); R(x + 16 - w, y + 5 + k, w, 1, '#976e60');
        }
      }
      for (const x of [start + 333, start + 621]) {
        R(x - 5, 78, 15, 40, '#a67758'); R(x - 1, 78, 10, 40, '#d4a477'); R(x + 7, 78, 2, 40, '#e8c18a');
        R(x - 6, 76, 17, 4, '#915840'); R(x - 5, 76, 16, 1, '#f4c584'); R(x + 2, 83, 3, 6, '#8e604b');
        for (let d = -2; d <= 2; d++) {
          const a = x + d * 7, y = 100 + 2 * d * d;
          R(a - 3, y, 7, 19, '#777e46'); R(a - 3, y, 7, 4, '#acac56');
          R(a, y - 5, 3, 6, '#6a7748'); R(a, y - 7, 2, 3, '#899454');
        }
      }
      // The sunny brow of the hill breaks into strips of stubble and newly turned earth.
      for (let i = 0; i < 180; i++) {
        const x = start + i * 4;
        if (x < -4 || x > 590) continue;
        const y = 102 - Math.round(10 * Math.cos((i - 36) * Math.PI / 90) + 4 * Math.cos(i * Math.PI / 30));
        R(x, y, 4, 125 - y, '#a2a257'); R(x, y, 4, 2, '#d8bd65');
        R(x, y + 4, 4, 5, i < 48 || i > 140 ? '#dcac50' : '#858c49');
        R(x, y + 10, 4, 2, '#c6a250');
        if (i % 3) R(x, y + 6, 3, 1, '#ffe08a');
      }
      // A farm with a tiled roof, a tower for the doves and a line of cypresses.
      const x = start + 122;
      for (const dx of [-18, -12, 28, 52, 57, 65]) {
        const h = 12 + (dx + 18) % 9;
        R(x + dx, 94 - h, 2, h, '#526545'); R(x + dx - 1, 98 - h, 4, h - 6, '#64784c'); R(x + dx + 2, 98 - h, 1, h - 7, '#94a85d');
      }
      for (const [dx, y, w] of [[-7, 84, 31], [15, 80, 13], [25, 87, 22]]) {
        const a = x + dx;
        R(a, y, w, 96 - y, '#ffdb9b'); R(a, y, 5, 96 - y, '#b0774d'); R(a, y, w, 2, '#9d5637');
        R(a - 1, y - 1, w + 2, 2, '#b85132'); R(a + 1, y - 3, w - 2, 2, '#e48144'); R(a + 2, y - 3, w - 4, 1, '#ffb959');
        for (let j = 7; j < w - 1; j += 5) R(a + j, y + 3, 2, 3, '#744e3a');
      }
      for (let i = 0; i < 23; i++) {
        const a = x + 21 + Math.round(19 * Math.sin(i * 0.29));
        R(a, 96 + i, 5 + Math.floor(i / 5), 1, '#ffe299'); R(a, 96 + i, 2, 1, '#d1904d');
      }
      R(x - 14, 95, 70, 3, '#83823e'); R(x - 12, 98, 58, 1, '#f6cf72');
    }
    R(0, 119, 590, 32, '#cc9948');
    for (let i = -1; i < 13; i++) {
      const x = 54 * i - cineWrap(Math.round(s / 4), 54);
      R(x, 118, 54, 8, '#e9bd60'); R(x, 119, 54, 1, '#ffda73');
      for (let j = 0; j < 6; j++) R(x + 4 * j, 120 + j, 13, 1, '#b79143');
    }
    R(0, 127, 590, 19, '#dcaa56'); R(0, 133, 590, 3, '#eec568'); R(0, 140, 590, 8, '#be8f41');
  });
  // Dusty silver olives stand above the terraces, their shade close under them.
  for (let i = 0; i < 11; i++) {
    const x = (i * 71 + 781 - Math.round(s * 0.43) % 781) % 781 - 68, y = 129 + i % 3 * 3;
    if (x < -20 || x > 610) continue;
    E.stands(y);
    R(x - 13, y - 1, 20, 2, '#a17b41'); R(x - 2, y - 9, 3, 9, '#624730'); R(x - 4, y - 7, 7, 2, '#80522c');
    for (const [dx, dy, w] of [[-7, -10, 7], [6, -11, 8], [-1, -14 - i % 3, 8]]) {
      landBlob(R, x + dx, y + dy, w, 5, '#455b45'); landBlob(R, x + dx + 1, y + dy - 2, w - 1, 4, '#798753');
      R(x + dx, y + dy - 5, 5, 2, '#aeba71'); R(x + dx - 3, y + dy - 3, 3, 1, '#c2c986');
    }
    E.stands();
  }
}

// The joints of the three courses are staggered. Two pale tracks have been worn by the carts.
function cinePavers(E, s) {
  const { R } = E;
  E.bare(() => {
    R(0, 149, 590, 28, '#826649'); R(0, 177, 590, 13, '#aa7b38');
    for (let j = 0; j < 5; j++) {
      const y = [149, 153, 160, 167, 174][j], kerb = !j || j === 4, w = kerb ? 15 : 23, h = kerb ? 3 : 6, offset = s + (j % 2) * 11;
      for (let x = -cineWrap(offset, w), i = Math.floor(offset / w); x < 590; x += w, i++) {
        const k = wildHash(i, j, 4410), dip = Math.min(2, Math.floor(k * 3));
        R(x, y, w - 1, h, kerb ? '#c69760' : ['#c9a574', '#d5b384', '#dbbd8f'][dip]);
        R(x + dip, y, w - 2 - dip, 1, kerb ? '#ffe0a0' : '#efd29d');
        R(x + w - 2, y + h - 2, 2, 2, '#a38160');
        if (!kerb && k > 0.45) { R(x + 3, y + 2, dip + 1, 1, '#ae8d66'); R(x + 2, y + 3, 2, 1, '#ffe3af'); }
      }
    }
    for (const y of [156, 169]) { R(0, y, 590, 2, 'rgba(255,245,198,.23)'); R(0, y + 2, 590, 1, 'rgba(111,72,39,.14)'); }
    for (let i = 0; i < 74; i++) {
      const x = (i * 19 + 1406 - s % 1406) % 1406 - 25;
      R(x, 139 + i * 7 % 10, 5 + i % 12, 1, i % 2 ? '#f3bd57' : '#97733a');
      R(x + 4, 178 + i * 5 % 11, 10, 2, i % 3 ? '#ca9240' : '#90672d');
    }
  });
}

// The long bare trunks and spreading crowns of the stone pines beside the road.
function cineStonePine(E, x, h) {
  const { R } = E, y = 147 - h, sway = Math.round((E.wx.gust || 0) * (2 + Math.sin(E.T * 2)));
  E.bare(() => {
    for (let i = 0; i < 7; i++) {
      const a = x - 47 + Math.round(4 * Math.sin(i * 2)), y0 = 150 + i * 4;
      R(a, y0, 61 + i % 4 * 3, 4, 'rgba(62,39,44,.19)');
      R(a - 7, y0 + i % 3, 6, 2, 'rgba(62,39,44,.12)');
    }
  });
  E.stands(147);
  R(x - 38, 145, 52, 3, '#956d39'); R(x - 6, 144, 13, 3, '#614227');
  R(x - 3, y, 7, h, '#523528'); R(x + 1, y, 3, h, '#93603b'); R(x + 3, y + 10, 1, h - 13, '#e5a14e');
  for (let j = 0; j < 8; j++) R(x - 1, y + j * 7, 2, 4, '#6e4229');
  for (const d of [-1, 1]) {
    for (let j = 0; j < 16; j++) {
      const bx = x + j * d, by = y + 19 - j - (d === 1 ? 5 : 0);
      R(bx - 2, by, 5, 7, '#523528'); R(bx + 1, by, 2, 4, '#995f36');
      if (j > 7) R(bx + d * (j - 7), by + 3, 3, 4, '#523528');
    }
  }
  for (const [dx, dy, w, r] of [[-24, 1, 17, 8], [24, -2, 18, 9], [-6, 0, 23, 12], [-15, -9, 19, 9], [15, -11, 20, 8], [2, -13, 18, 9]]) {
    const a = x + dx + sway, b = y + dy;
    landBlob(R, a, b, w, r, '#283f36'); landBlob(R, a + 1, b - 3, w, r - 1, '#3e603b');
    landBlob(R, a + 3, b - 6, w - 3, r - 3, '#67833e'); landBlob(R, a + 5, b - 9, w - 7, 3, '#91a449');
    for (let j = 0; j < 5; j++) {
      const q = a - w + 4 + j * 6;
      R(q, b - 6 - j % 3, 4, 2, '#506e36'); R(q + 3, b - 10 + j % 2, 3, 1, '#bbc15a');
    }
  }
  E.stands();
}

// Low walls in the stubble, a garland on a roadside tomb and the stones that count the miles.
function cineWayside(E, s) {
  const { R } = E;
  const at = x => (x + 1440 - s % 1440) % 1440 - 70;
  for (const a of [183, 503, 774, 961, 1263]) {
    const x = at(a);
    if (x > 650) continue;
    E.stands(143);
    for (let r = 0; r < 3; r++) for (let i = r; i < 11 - r; i++) {
      const bx = x - 55 + i * 10 + r % 2 * 4, y = 140 - r * 3;
      R(bx, y, 10, 3, '#815738'); R(bx + 1, y, 9, 2, (a + i + r) % 3 ? '#bf8e58' : '#d1a66f'); R(bx + 2, y, 7, 1, '#f3cc87');
    }
    E.stands();
  }
  for (const a of [78, 246, 520, 535, 878, 1031, 1216, 1405]) {
    const x = at(a);
    if (x > 600) continue;
    E.stands(146); E.cypress(x, 146, 38 + a % 28); E.stands();
  }
  for (const a of [165, 741, 1148]) {
    const x = at(a);
    if (x <= 650) cineStonePine(E, x, 72 + a % 17);
  }
  const x = at(582);
  if (x < 616) {
    E.stands(148);
    R(x - 33, 146, 54, 3, '#865b36'); R(x - 20, 112, 40, 34, '#956149'); R(x - 13, 113, 33, 33, '#efbe82');
    R(x - 14, 113, 34, 6, '#bd834f'); R(x - 16, 119, 17, 15, '#d69c60');
    for (let j = 0; j < 10; j++) {
      const w = 2 + j * 2;
      R(x - w, 102 + j, 2 * w, 1, '#ba7149'); R(x - w + 5, 102 + j, 2 * w - 3, 1, '#f3c47e');
      R(x + w, 102 + j, 4, 1, '#ffe5a2');
    }
    R(x - 23, 112, 47, 4, '#a16f4c'); R(x - 22, 112, 46, 2, '#ffe2a5');
    R(x - 22, 144, 45, 4, '#a56a42'); R(x - 22, 144, 45, 1, '#ffda94'); R(x - 23, 147, 47, 1, '#e7b470');
    for (const dx of [-13, 13]) {
      R(x + dx, 117, 4, 27, '#ffe1a1'); R(x + dx - 1, 117, 2, 27, '#b48457'); R(x + dx - 2, 118, 8, 2, '#ffe6ab'); R(x + dx - 2, 141, 8, 3, '#ffe6ab');
    }
    R(x - 4, 126, 12, 18, '#72402f'); R(x - 2, 128, 10, 16, '#432f28');
    for (let j = 0; j < 23; j++) {
      const y = 119 + Math.round(5 * Math.sin(j / 22 * Math.PI));
      R(x - 9 + j, y, 1, 2, '#60652e'); if (j % 4 === 1) R(x - 9 + j, y + 1, 2, 2, '#c03f24');
    }
    E.amphora(x + 9, 146);
    E.stands();
  }
  for (const a of [273, 700, 1004, 1362]) {
    const x = at(a);
    if (x > 602) continue;
    E.stands(149);
    R(x - 13, 148, 18, 2, '#96602d'); R(x - 6, 146, 13, 3, '#ad7d51');
    R(x - 4, 125, 9, 22, '#a37756'); R(x - 2, 125, 6, 21, '#ecd097'); R(x + 3, 125, 2, 19, '#fff0b2');
    R(x - 3, 124, 7, 2, '#fff0b2'); R(x - 2, 130, 5, 1, '#9e7247');
    for (let j = 0; j < a % 3 + 1; j++) R(x - 2 + j * 2, 133, 1, 4, '#825032');
    E.stands();
  }
}

// Dry grass leans in the wind. Red poppies show along the near edge of the paving.
function cineVerge(E, travel, near) {
  const { R, T } = E, s = Math.round(travel * (near ? 1.36 : 1)), y = near ? 189 : 150;
  E.stands(y, { open: true });
  for (let i = 0; i < 46; i++) {
    const x = (i * 24 + i * 7 % 13 + 1104 - s % 1104) % 1104 - 18;
    if (x > 600) continue;
    const base = y - i % 4, g = Math.round((E.wx.gust || 0) * (1 + Math.sin(T * 3 + i)));
    R(x - 7, base - 1, 16, 2, near ? '#684b27' : '#91622e');
    for (let j = 0; j < 5; j++) {
      const h = 3 + (i * 3 + j * 7) % (near ? 10 : 5), a = x + j * 2 - 4;
      R(a, base - h + 2, 2, h - 1, j % 2 ? '#74762c' : '#56592c');
      R(a + 1, base - h, 1, h - 2, j % 2 ? '#b7a439' : '#dfae42');
      R(a + 1, base - h, 1 + g, 1, '#f7c75a'); R(a + 1 + g, base - h - 1, 1, 1, '#ffe079');
      if (near && i % 4 === 0 && j % 2) { R(a + g, base - h - 3, 4, 3, '#b13321'); R(a + g + 1, base - h - 3, 3, 2, '#ff5a24'); R(a + g + 1, base - h - 2, 1, 1, '#602921'); }
    }
  }
  E.stands();
}

// All that was yours goes under one pair of straps.
function cinePack(P, A, top) {
  P(-10, top + 2, 19, 4, '#9b3625'); A(-10, top + 4, 18, 1, '#ecac41');
  A(-9, top - 5, 17, 2, '#ffcf7c'); A(-9, top + 1, 17, 1, '#95542e');
  P(-8, top - 10, 15, 5, '#3a5a5b'); A(-7, top - 10, 13, 1, '#97c4a5'); A(-6, top - 8, 10, 1, '#5a8680');
  for (const x of [-5, 3]) {
    A(x, top - 10, 2, 14, '#623724'); A(x + 1, top - 10, 1, 13, '#955129');
    A(x, top - 2, 2, 2, '#ffca65');
  }
  P(-12, top - 1, 5, 6, '#74381e'); P(-11, top - 3, 3, 2, '#d16e2f'); A(-11, top, 4, 3, '#cf6930'); A(-11, top, 2, 1, '#ffd172');
  A(19, top, 3, 1, '#ad5a25'); A(20, top + 1, 3, 1, '#f8b33f');
}

function cineRoadMule(E, travel, x, y, d, lead, moving = true) {
  const mule = x - d * 61, walk = travel * Math.PI / 8;
  E.animal('mule', mule, y + 2, d, { c: '#80513a', load: 'pack', moving, walk: travel * Math.PI / 6,
    on: (P, A, top) => {
      cinePack(P, A, top);
      // The line runs from the halter to his other hand.
      const start = top + 3, len = d * (x - mule) + lead[0] - 22;
      for (let i = 0; i <= len; i++) {
        const u = i / len, sag = Math.sin(u * Math.PI) * (5 + Math.sin(walk));
        P(22 + i, Math.round(start + (lead[1] - 2 - start) * u + sag), 1, 1, '#c48c49');
      }
    } });
  return mule;
}

function cineHoofDust(E, travel, mule, y, d) {
  // Dust kicked up behind the hooves thins as it rises.
  E.air(() => {
    for (let i = 0; i < 7; i++) {
      const p = (travel / 17 + i / 7) % 1;
      E.R(mule - d * (14 + Math.round(p * 24)), y + 1 - Math.round(p * (5 + i % 4)), 2 + Math.round(p * 6), 1 + i % 2, 'rgba(255,222,156,' + (0.78 * (1 - p)).toFixed(2) + ')');
    }
  });
}

function cineTraveller(E, travel, arrival) {
  const walk = travel * Math.PI / 8, stride = Math.floor(travel) % 16, lift = Math.round(3 * Math.max(0, -Math.sin(walk)));
  // The ferrule stays on one stone for half a stride. Then he swings it forward clear of the road.
  const toe = 13 - Math.min(stride, 16 - stride), grip = 8 + Math.round((toe - 9) / 2), hand = -23 - lift;
  const x = arrival ? arrival.x : 305, y = 168, lead = [-12, -17], breeze = Math.round((E.wx.gust || 0) * 3);
  const moving = !arrival || arrival.moving, mule = cineRoadMule(E, travel, x, y, 1, lead, moving);
  cineYou(E, x, y, 1, { moving, walk, face: arrival && arrival.look ? 'up' : undefined, item: 'staff', staff: 1, cloak: true, hand: [grip - 2, hand], far: lead,
    on: (P, A) => {
      // The fold of the cloak blows back over his elbow.
      for (let j = 0; j < 15; j++) {
        const w = 2 + Math.round(j * (3 + breeze) / 14);
        P(-3 - w, -27 + j, w, 1, '#803725'); A(-3 - w, -27 + j, 1, 1, '#bc5831');
        if (j === 13) A(-3 - w, -27 + j, w, 1, '#e99637');
      }
      A(2, -26, 2, 2, '#f6bd49');
      // Let the shaft overlap by a dot at the hem, where his coat lifts as he walks.
      for (let j = -13; j < 23; j++) {
        const a = grip + Math.round((toe - grip) * j / 23);
        P(a, hand + j, 1, hand + j === -11 ? 2 : 1, j < -10 ? '#ea4321' : j === -10 || j === 21 ? '#ffc256' : j === 22 ? '#513529' : '#a26130');
      }
    } });
  if (!arrival) cineHoofDust(E, travel, mule, y, 1);
}

// The cloth hangs in folds, with the blades between two sprays of laurel.
function cineColour(P, A, x, y, sway) {
  for (let j = 0; j < 30; j++) {
    const a = x - 13 + Math.floor(j / 13) + Math.round(sway * j / 30), w = 26 - Math.max(0, j - 24) * 4;
    const left = a + (26 - w) / 2, row = y + j;
    P(left, row, w, 1, j === 1 || j === 23 ? '#efb24a' : '#a21f33');
    A(left, row, 1, 1, '#ffcd60'); A(left + w - 1, row, 1, 1, '#eba73a');
    if (j < 23) { A(a + 1, row, 2, 1, '#791c31'); A(a + 22, row, 2, 1, '#c23432'); }
    if (j >= 4 && j <= 18) {
      for (const d of [-1, 1]) {
        const b = a + 12 + d * (j - 11);
        A(b, row, 2, 1, j < 15 ? '#ffedaa' : '#df8c33');
        if (j === 15) A(b - 2, row, 6, 1, '#ffd65a');
        if (j >= 10 && j % 2 === 0) A(a + 12 + d * 9, row, 2, 1, '#ffce54');
      }
    }
    if (j === 20) A(a + 10, row, 6, 1, '#ffc957');
  }
}

// Years on the school goes up the same road. The crossed swords from the counting room go at the head.
function cineStandard(E, x, y, walk, lead) {
  const t = E.T, sway = Math.round(Math.sin(walk) * 2);
  cineYou(E, x, y, -1, { moving: true, walk, cloak: true, hand: [6, -22], far: lead,
    on: (P, A) => {
      // The cloak and its gold border trail behind him.
      for (let j = 0; j < 16; j++) {
        const w = 3 + Math.round(j * (5 + Math.sin(t * 6)) / 15);
        P(-3 - w, -27 + j, w, 1, '#84203c'); A(-3 - w, -27 + j, 1, 1, '#bf3d38');
        if (j === 14) A(-3 - w, -27 + j, w, 1, '#f4ba54');
      }
      A(2, -26, 2, 2, '#ffdb67');
      // The standard is carried clear of the ground. Two ribbons fly from the crossbar.
      P(8, -79, 2, 71, '#85452a'); A(9, -76, 1, 67, '#e5963e');
      for (const a of [-36, -33, -11]) A(8, a, 2, 2, '#ffe084');
      // A little bronze eagle spreads its wings above the bar.
      for (const d of [-1, 1]) for (let j = 0; j < 6; j++) {
        const a = 9 + d * (2 + j), b = -81 - j;
        P(a, b, 1, 6 - j % 2, '#bc6824'); A(a, b, 1, 3, '#ffc350'); A(a, b, 1, 1, '#fff1ad');
      }
      P(7, -83, 5, 7, '#e9972f'); P(9, -85, 4, 4, '#faca58'); P(12, -84, 3, 2, '#e88b2c');
      A(10, -84, 1, 1, '#704121'); A(8, -81, 2, 3, '#ffe697'); A(7, -77, 5, 1, '#ffe395');
      P(-7, -74, 32, 2, '#cf842a'); A(-6, -74, 30, 1, '#ffe388');
      for (const a of [-7, 22]) { P(a, -75, 3, 4, '#e5963e'); A(a + 1, -75, 2, 2, '#fff2ac'); }
      for (let j = 0; j < 17; j++) {
        const r = Math.round(2 * Math.sin(t * 5 - j * 0.42) * j / 16);
        P(-6 - j, -73 + r + Math.floor(j / 5), 1, 2, '#ab2936');
        P(-6 - j, -71 + r + Math.floor(j / 3), 1, 1, '#f5b349');
      }
      cineColour(P, A, 9, -71, sway);
    } });
}

// The men carry the tools of their own styles. A spear or trident travels points up, with its iron in the light.
function cineMarchKit(P, A, style, glint) {
  const edge = glint ? '#fff7c0' : '#f6bd54';
  // A tied roll over the shoulder and a strap across the breast.
  P(-9, -29, 6, 14, '#7c452a'); A(-9, -27, 5, 9, '#b77a44');
  P(-10, -31, 8, 4, '#c79e66'); A(-9, -31, 6, 1, '#ffe19a'); A(-6, -31, 1, 14, '#62341f');
  for (let j = 0; j < 6; j++) A(-3 + j, -26 + j, 1, 2, '#673820');
  if (style.weapon === 'trident' || style.weapon === 'spear') {
    P(8, -43, 1, 37, '#ad6b32'); A(8, -42, 1, 2, edge); A(8, -9, 1, 2, edge);
    if (style.net) {
      P(5, -44, 7, 2, '#b7914e');
      for (const a of [5, 8, 11]) { P(a, -49, 1, 6, '#c2cfce'); A(a, -49, 1, 2, glint ? '#ffffff' : '#e1ebdd'); }
      P(-10, -24, 8, 12, '#65462c');
      for (let j = 0; j < 10; j++) for (let i = 0; i < 8; i++) {
        if ((i + j) % 4 === 0 || (i - j) % 4 === 0) A(i - 10, j - 24, 1, 1, '#eac986');
      }
      A(-10, -14, 8, 1, '#b88749');
    } else {
      P(7, -48, 3, 5, '#a6b4bb'); P(8, -51, 1, 7, '#e3eeed'); A(9, -46, 1, 3, '#71777e');
      P(5, -41, 3, 2, '#b52b29');
    }
  }
  if (style.shield === 'big') {
    P(0, -27, 10, 18, '#9e3024'); A(1, -26, 7, 16, '#b74529');
    for (const a of [0, 9]) A(a, -27, 1, 18, '#d99743');
    for (const a of [-27, -11]) A(0, a, 10, 2, edge);
    for (let j = 0; j < 3; j++) for (const d of [-1, 1]) A(4 + d * (j + 1), -19 - 2 * j, 2, 3, '#efb441');
    A(4, -24, 2, 12, '#ecab45'); A(2, -20, 6, 5, '#703828'); A(3, -20, 4, 4, '#e2a341'); A(4, -20, 2, 2, edge);
  } else if (style.shield) {
    const c = style.weapon === 'sica' ? '#236862' : '#3a5272';
    for (let j = -6; j <= 6; j++) {
      const n = Math.round(Math.sqrt(40 - j * j));
      P(4 - n, -19 + j, 2 * n + 1, 1, edge);
      if (Math.abs(j) < 6) {
        A(5 - n, -19 + j, 2 * n - 1, 1, c); A(5 - n, -19 + j, 2, 1, '#193847');
        if (j % 3 === 0) A(3 + n, -19 + j, 1, 1, '#f6bd54');
      }
    }
    A(2, -21, 5, 5, '#d68d3b'); A(3, -21, 3, 2, '#ffdf83'); A(2, -17, 5, 1, '#a8622d');
  } else if (style.weapon === 'twin') {
    // Two scabbards, the second hilt just above the first.
    for (const a of [0, 4]) {
      P(a, -21 - a, 2, 14, '#633426'); A(a, -20 - a, 1, 12, '#ae6b32');
      P(a - 1, -18 - a, 4, 1, edge); A(a, -11 - a, 2, 2, '#edb84b');
    }
  }
}

// Whoever is away is missing from the line as well as from the count in the caption.
// The last man holds the lead. With nobody at home the lanista has it again.
function cineCompany(E, travel) {
  const men = cineMarchers(), n = men.length, gap = Math.min(32, Math.floor(440 / Math.max(1, n - 1)));
  const span = n ? 40 + (n - 1) * gap : 0, x = 295 - Math.round((span + 61) / 2);
  const lead = [-12, -17], walk = travel * Math.PI / 8, y = i => i % 2 ? 171 : 165;
  const last = n ? y(n - 1) : 168;
  const mule = cineRoadMule(E, travel, x + span, last, -1, lead);
  cineStandard(E, x, 168, walk, n ? null : lead);
  const colours = ['#972e28', '#36617d', '#577343', '#7a3954', '#b6652a', '#246f69'];
  for (let i = 0; i < n; i++) {
    const g = men[i], style = CLASSES[g.cls], step = walk + 1.3 * (i + 1), pole = style.weapon === 'spear' || style.net;
    const look = marketMan(g, colours[i % colours.length], '#efb24a');
    const foot = y(i), at = x + 40 + i * gap;
    E.P(at, foot, -1, Object.assign(look, {
      moving: true, walk: step, item: 'sack', hand: pole ? [6, -22] : null, far: i === n - 1 ? lead : null,
      on: (P, A) => cineMarchKit(P, A, style, Math.sin(E.T * 3 - i) > 0.96),
    }));
    // A brief puff under the passing foot, carried back down the line.
    const p = (step / Math.PI) % 1;
    E.air(() => E.R(at + 6 + Math.round(9 * p), foot - Math.round(4 * p), 3 + Math.round(3 * p), 1, 'rgba(255,222,156,' + (0.68 * (1 - p)).toFixed(2) + ')'));
  }
  cineHoofDust(E, travel, mule, last, -1);
}

// The same stretch of paving passes the other way on the return journey.
function cineRoad(E, back) {
  const travel = (cine ? cineU() : E.T) * 20;
  const s = back ? 144 - Math.floor(travel) : Math.floor(travel);
  cineValley(E, s);
  cinePavers(E, s);
  cineWayside(E, s);
  cineVerge(E, s, false);
  if (back) cineCompany(E, travel); else cineTraveller(E, travel);
  cineVerge(E, back ? 144 - travel : travel, true);
}
PLACE_SCENES.cine_road = { wild: true, draw(E) { cineRoad(E, false); } };
PLACE_SCENES.cine_road_back = { wild: true, draw(E) { cineRoad(E, true); } };

// ---------- the gate ----------
// Rafters show through the holes. The water which finds its way inside runs down past the shutters.
function cineGateRoof(E, x, y, w, holes, sealed) {
  const { R, T } = E, lip = y + 13;
  R(x, lip, w, 61 - lip, '#baa581'); R(x, lip, w, 5, '#725845');
  for (let i = 5; i < w - 20; i += 26) {
    R(x + i, lip, 3, 60 - lip, '#806049');
    R(x + i + 8, lip + 4, 12, 12, '#493332'); R(x + i + 7, lip + 3, 14, 2, '#634735');
    R(x + i + 9, lip + 6, 10, 8, !sealed && (!holes || i === 57 || i === 135) ? '#ffb249' : '#292534');
    if (!holes && !sealed) { R(x + i + 9, lip + 9, 10, 5, '#ffe897'); E.glow(x + i + 14, lip + 9, 19); }
    for (let j = 11; j < 19; j += 3) R(x + i + j, lip + 5, 1, 10, '#563625');
  }
  R(x - 3, lip, w + 6, 3, '#4b3026');
  E.tiles(x - 4, y, w + 8, 11);
  R(x - 2, y - 2, w + 4, 2, '#873c27'); R(x, y - 2, w, 1, '#efa061');
  if (!holes) return;
  for (const [off, wide] of holes) {
    const a = x + off;
    for (let j = 0; j < wide; j++) {
      const top = y + Math.floor(wildHash(a, j >> 2, 3701) * 5);
      R(a + j, top, 1, lip - top, '#221c26');
      if (j % 7 === 2) { R(a + j, top, 1, lip + 3 - top, '#a17249'); R(a + j - 1, top, 1, lip + 3 - top, '#63412b'); }
    }
    R(a - 2, y + 7, 5, 3, '#a54424'); R(a + wide - 3, y + 5, 4, 2, '#cf7040');
    for (let j = 0; j < 3; j++) {
      const px = a + 3 + j * 4, dy = Math.floor((T * (2 + j * 0.4) + j * 0.29) % 1 * (55 - lip));
      R(px, lip, 2, 57 - lip, 'rgba(30,29,45,.25)'); R(px, lip + dy, 1, 3, '#b5cdda');
    }
  }
}

function cineGateWall(E, state) {
  const { R } = E, sealed = state === 'sealed';
  for (const [x, h] of [[16, 59], [32, 41], [229, 56], [245, 36], [365, 49], [564, 62], [578, 46]]) E.cypress(x, 75, h);
  cineGateRoof(E, 42, 29, 188, state ? null : [[27, 18], [95, 12], [148, 23]], sealed);
  cineGateRoof(E, 356, 24, 196, state ? null : [[37, 21], [116, 14]], sealed);
  if (state) return cineMendedWall(E, sealed);
  // The red paint at the foot of the wall survives in strips between patches of bare brick.
  R(0, 60, 590, 70, '#d2bd98'); R(0, 106, 590, 24, '#a44530'); R(0, 102, 590, 2, '#aa5232');
  for (let i = 0; i < 106; i++) {
    const x = i * 193 % 590;
    R(x, 62, 1 + i % 5, 6 + i * 13 % 41, 'rgba(72,48,38,.14)');
    R(x, 129 - i % 13, 3 + i % 8, 1 + i % 13, 'rgba(38,45,37,.24)');
  }
  for (const [x, y, w] of [[14, 93, 31], [91, 82, 53], [189, 113, 47], [389, 87, 59], [519, 115, 51]]) {
    for (let i = 0; i < 17; i++) R(x + (i >> 2) - (i % 6 < 2 ? 1 : 0), y - i * 2, 1, 3, '#846751');
    for (let j = 0; j < 7; j++) {
      const left = x - Math.round(w * Math.sin(j / 2) / 2) + (j % 2) * 4 + Math.floor(wildHash(x, j, 3711) * 7);
      const n = Math.round(w * Math.sin((j + 1) / 2.5) / 10);
      for (let i = 0; i < n; i++) {
        const a = left + i * 10, b = y + j * 4;
        R(a, b, 10, 4, '#70402e'); R(a, b, 9, 3, ['#a85938', '#bc7149', '#985139'][(i + j + x) % 3]); R(a, b, 7, 1, '#d08a5a');
      }
    }
  }
  R(0, 121, 590, 9, 'rgba(31,39,44,.35)'); R(0, 126, 590, 4, '#4b4942');
  R(0, 60, 590, 6, '#947456'); R(0, 60, 590, 3, '#513932'); E.tiles(0, 55, 590, 5);
  for (const a of [43, 152, 440, 543]) {
    R(a, 61, 13, 69, '#957354'); R(a, 63, 9, 62, '#ddc499'); R(a, 104, 9, 18, '#a94c31');
    R(a - 2, 61, 16, 4, '#73533d'); R(a - 2, 61, 16, 2, '#e0cda7'); R(a - 2, 122, 15, 7, '#6c5443');
  }
  for (const [a, h] of [[13, 38], [30, 20], [145, 24], [165, 12], [222, 17], [402, 14], [457, 36], [472, 19], [567, 47], [583, 20]]) oldIvy(R, a, 56, h, '#5e803d');
  E.eave(0, 242, 61); E.eave(350, 240, 61);
}

// The wind rocks the broken gate. The lower hinge still holds.
function cineBrokenLeaf(E, x, foot, lean, loose) {
  const { R } = E, iron = '#29252b', bright = '#b2a688';
  E.stands(foot);
  for (let i = 0; i < 59; i++) {
    const a = x + Math.round(lean * i / 58), y = foot - i;
    if (i < 54) R(a - 1, y, 32, 1, '#281d20');
    for (let j = 0; j < 5; j++) {
      const b = a + 6 * j;
      if (i > 54 + (loose ? j : 4 - j)) continue;
      if (i >= 54) R(b - 1, y, 7, 1, '#281d20');
      R(b, y, 5, 1, ['#804020', '#97552b', '#693620'][j % 3]); R(b, y, 1, 1, '#bd7542');
      if ((i + 5 * j) % 23 < 12) R(b + 3, y, 1, 1, '#673319');
    }
    if (i > 12 && i < 47) R(a + Math.round((i - 12) * 0.7), y, 5, 1, '#512e20');
    if (i % 36 >= 10 && i % 36 < 15) {
      R(a, y, 30, 1, i % 36 === 14 ? '#676061' : iron);
      if (i % 36 === 12) for (let j = 2; j < 30; j += 6) R(a + j, y, 1, 1, bright);
    }
  }
  const ring = x + Math.round(lean / 2) + (loose ? 6 : 23);
  R(ring - 2, foot - 32, 5, 5, iron); R(ring - 1, foot - 31, 3, 2, '#cc8c3d');
  for (const d of [-1, 1]) R(ring + d * 2, foot - 29, 1, 4, '#d59940');
  R(ring - 1, foot - 26, 3, 1, '#ffcf63');
  if (!loose) { R(257, foot - 14, 10, 5, iron); R(261, foot - 15, 2, 7, bright); }
  E.stands();
}

// The same piers and lintel stand through the years.
function cineGateStone(E) {
  const { R } = E;
  for (const x of [245, 328]) {
    R(x, 56, 17, 74, '#614132');
    for (let i = 0; i < 6; i++) {
      const y = 64 + i * 10;
      R(x, y, 14, 9, '#b49473'); R(x, y, 14, 1, '#ecd4a0'); R(x + 1, y + 1, 10, 7, '#cfb38c');
    }
    R(x - 2, 118, 21, 12, '#755542'); R(x - 2, 118, 21, 2, '#b59776');
    R(x - 2, 60, 21, 6, '#674430'); R(x - 2, 60, 21, 3, '#f3d69a');
  }
  R(242, 39, 106, 21, '#553326'); R(244, 41, 102, 16, '#914029'); R(244, 57, 102, 2, '#d0924d');
  E.tiles(237, 32, 116, 7); E.eave(237, 116, 40);
}

function cineBrokenGate(E) {
  const { R, T } = E;
  // Across the empty yard, a practice post under a lean-to.
  R(260, 60, 70, 70, '#1f1a23'); R(268, 83, 56, 29, '#534040'); R(265, 112, 62, 18, '#514439');
  R(268, 84, 56, 4, '#372a29'); R(313, 88, 10, 14, '#bf642d'); R(317, 88, 2, 14, '#542d1a');
  R(304, 92, 3, 22, '#2c1d1a'); R(305, 93, 1, 20, '#c68143'); R(298, 97, 15, 3, '#3d251e'); R(299, 97, 14, 1, '#a75730');
  cineGateStone(E);
  // One end of the name board has slipped off its nail.
  for (let i = 0; i < 74; i++) {
    const y = 44 - Math.floor(i / 15);
    R(258 + i, y, 1, 17, '#362120'); R(258 + i, y, 1, 1, '#ce8e48'); R(258 + i, y + 14, 1, 1, '#97512b');
  }
  if (typeof provText === 'function') {
    const name = 'LVDVS', k = 2;
    let a = 295 - Math.floor(provTextW(name, 'small', { k }) / 2);
    for (const c of name) {
      provText(E.ctx(), c, a, 47 - Math.floor((a - 258) / 15), '#ffde88', 'small', { k });
      a += provTextW(c, 'small', { k }) + 2;
    }
  }
  R(261, 42, 2, 2, '#251824'); R(326, 42, 2, 2, '#eac378');
  R(257, 81, 8, 4, '#322626'); R(261, 80, 2, 6, '#827876');
  cineBrokenLeaf(E, 262, 130, 9 + Math.sin(T * 1.2) * 1.6 + Math.sin(T * 2.6), false);
  cineBrokenLeaf(E, 355, 133, -12, true);
}

function cineGateStreet(E, lamp) {
  const { R, T } = E;
  E.paving(130, '#737d88', 'rgba(37,32,44,.22)');
  E.bare(() => {
    for (const [x, y, w, h] of [[20, 147, 82, 7], [107, 175, 112, 7], [242, 150, 88, 13], [316, 177, 142, 9], [446, 149, 90, 8]]) {
      for (let j = 0; j < h; j++) {
        const b = Math.round(w / 2 * Math.sqrt(1 - ((j + 0.5) / h * 2 - 1) ** 2)), a = x + w / 2 - b;
        R(a, y + j, b * 2, 1, j === h - 1 ? '#adc5d5' : '#627893');
        R(a + (j * 5) % b, y + j, b, 1, j % 2 ? '#889cb3' : '#758aa4');
        if (lamp >= a + 12 && lamp <= a + b * 2 - 12) {
          const k = Math.round(Math.sin(T * 5 + j * 4) * 4);
          R(lamp + k - 8, y + j, 16, 1, j % 3 ? '#dc8544' : '#e4ad6d'); R(lamp - k - 3, y + j, 6, 1, '#ffe18a');
        }
      }
      for (let j = 0; j < 5; j++) {
        const phase = T * 1.7 + j * 0.37 + x / 27, p = phase % 1, b = 1 + Math.round(p * 5);
        const a = x + 16 + (j * 29 + Math.floor(phase) * 19) % (w - 32);
        for (const d of [-1, 1]) R(a + d * b, y + 2 + j % 4, 2, 1, 'rgba(210,233,250,' + (1 - p).toFixed(2) + ')');
      }
      E.water(x, y, w, h, { round: true, k: 0.4 });
    }
    for (const [x, y] of [[93, 134], [104, 137], [85, 139], [420, 135], [431, 138], [205, 133], [369, 138]]) {
      R(x, y, 8, 2, '#623124'); R(x, y, 6, 1, '#e78241'); R(x + 1, y + 2, 7, 1, '#443e39'); R(x - 3, y + 2, 2, 1, '#aa5734');
    }
  });
  E.stands(135); E.amphora(146, 135, '#a05133'); E.amphora(158, 135, '#be763a'); E.stands();
  // A cart tipped forward on its one remaining wheel.
  E.stands(142);
  R(449, 141, 74, 2, 'rgba(15,16,28,.42)');
  for (let i = 0; i < 74; i++) {
    const x = 449 + i, y = 139 - Math.floor(i / 5);
    R(x, y, 1, 3, '#42281f'); R(x, y, 1, 1, '#b3783f');
    if (i < 22) continue;
    for (let j = 1; j <= 3; j++) { R(x, y - 4 * j, 1, 3, '#834521'); R(x, y - 4 * j, 1, 1, '#c97a3b'); }
    if (i % 24 < 2) R(x, y - 16, 1, 17, '#402726');
  }
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI / 4;
    for (let i = 0; i < 11; i++) R(505 + Math.round(Math.cos(a) * i), 130 + Math.round(Math.sin(a) * i), 2, 2, '#67381e');
  }
  for (let j = 0; j < 64; j++) {
    const a = j * Math.PI / 32, x = 504 + Math.round(Math.cos(a) * 11), y = 129 + Math.round(Math.sin(a) * 11);
    R(x, y, 3, 3, '#322228'); R(x, y, 2, 1, '#c58643');
  }
  R(503, 128, 6, 5, '#392624'); R(504, 129, 4, 3, '#c8a168');
  E.stands();
}

function cineHandLamp(P, A, hand) {
  P(13, hand, 2, 4, '#613516'); P(10, hand + 3, 8, 7, '#6e3617'); P(9, hand + 9, 10, 2, '#542514');
  A(10, hand + 3, 8, 1, '#ffa52e'); A(11, hand + 4, 6, 5, '#ff9c19'); A(12, hand + 4, 4, 5, '#fff395');
  A(13, hand + 5, 2, 4, '#ffffed'); A(10, hand + 9, 8, 1, '#ffae30');
}

// The two men in the next caption. One steps out with a lamp and holds it up to see who has come.
function cineWelcome(E, u) {
  const men = cineFounders(), man = (i, coat, stripe) => men[i] ? marketMan(men[i], coat, stripe) : { seed: 27 + i, tunic: coat, stripe };
  const step = clamp((u - 2.8) / 1.2, 0, 1), lift = clamp((u - 4) / 0.9, 0, 1);
  const x = 307 - Math.round(22 * step), y = 135 + Math.round(10 * step), hand = -21 - Math.round(10 * lift);
  const lx = x - 14, ly = y + hand + 6;
  cineGateStreet(E, lx);
  cineBrokenGate(E);
  E.P(329, 139, -1, Object.assign(man(1, '#72989b', '#e4be70'), { staff: 1, turn: u < 1.2, face: u > 5 && u < 5.55 ? 'down' : undefined }));
  E.P(x, y, -1, Object.assign(man(0, '#d39b5f', '#992f20'), { staff: 1, moving: step > 0 && step < 1, walk: step * 3 * Math.PI,
    hand: [12, hand], on: (P, A) => cineHandLamp(P, A, hand) }));
  E.fire(lx, ly, 40); E.heat(lx, ly, 6, 13, 0.12);
  sceneGlow(E.ctx(), lx, ly, 37, '255,128,29', 0.65 + 0.04 * Math.sin(E.T * 9));
  sceneGlow(E.ctx(), lx, ly, 11, '255,173,51', 0.82);
}

PLACE_SCENES.cine_gate = { wild: true, draw(E) {
  const u = cineU();
  cineGateWall(E);
  cineWelcome(E, u);
  // Slow down over the last second and come to rest on a planted foot.
  const travel = u < 4.5 ? 32 * u : 160 - 16 * Math.max(0, 5.5 - u) ** 2;
  cineTraveller(E, travel, { x: 82 + Math.round(travel), moving: u < 5.5, look: u > 5.6 && u < 7.2 });
} };

// ---------- the gate, years on ----------
// The same street years later. The standard carried to Rome hangs here between the piers.
function cineMendedWall(E, sealed) {
  const { R, T } = E;
  R(0, 60, 590, 70, '#e5d2b5'); R(0, 103, 590, 27, '#a63334');
  R(0, 101, 590, 1, '#bd533c'); R(0, 107, 590, 1, '#f3b754'); R(0, 122, 590, 8, '#62313a');
  R(0, 123, 590, 2, '#b7734b'); R(0, 128, 590, 2, '#3a2533');
  for (let i = 0; i < 69; i++) {
    const x = 117 * i % 590, y = 69 + 31 * i % 32;
    R(x, y, 3 + i % 8, 1, i % 3 ? 'rgba(112,66,48,.09)' : '#f3dfb8');
  }
  E.tiles(0, 55, 590, 5); R(0, 61, 590, 6, '#8e5e4a'); R(0, 66, 590, 2, '#c59e7b');
  for (let x = 0; x < 590; x += 8) { R(x, 61, 5, 4, '#e6c8a0'); R(x, 61, 4, 2, '#ffebbb'); }
  for (const x of [43, 152, 440, 543]) {
    R(x, 62, 19, 68, 'rgba(66,39,60,.27)'); R(x, 64, 12, 61, '#b99279');
    R(x, 65, 9, 57, '#fff0c9'); R(x + 3, 69, 4, 49, '#dbbb95');
    for (const y of [62, 118]) {
      R(x - 4, y, 20, 7, '#80504a'); R(x - 4, y, 19, 4, '#e2b987'); R(x - 4, y, 16, 2, '#fff2c8');
    }
    R(x - 4, 125, 20, 5, '#51323a'); R(x - 3, 125, 17, 3, '#ac755d');
  }
  for (const x of [97, 201, 389, 493]) {
    if (sealed) {
      for (const d of [-1, 1]) { R(x + d * 15, 69, 3, 4, '#61423d'); R(x + d * 15, 69, 2, 1, '#b58665'); }
      continue;
    }
    const sway = Math.round(2 * Math.sin(T * 1.7 - x * 0.05));
    R(x - 11, 72, 27, 28, 'rgba(61,28,41,.25)');
    R(x - 17, 69, 34, 2, '#703320'); R(x - 17, 69, 34, 1, '#ffc959');
    for (const d of [-1, 1]) { R(x + d * 17 - 2, 68, 4, 4, '#b76c2f'); R(x + d * 17 - 1, 68, 2, 2, '#fff4bb'); }
    cineColour(R, R, x, 71, sway);
  }
}

// The horse passes in and out of the torchlight. The lamps themselves are high enough to clear his rider.
function cineTorch(E, x, cold) {
  const { R, T } = E;
  R(x - 3, 84, 7, 19, '#49303a'); R(x - 2, 85, 5, 17, '#844628'); R(x, 86, 2, 14, '#eca744');
  for (let i = 0; i < 5; i++) {
    R(x - 6 + i, 80 + i, 13 - i * 2, 1, '#462532'); R(x - 5 + i, 80 + i, 3, 1, '#da742a');
  }
  R(x - 7, 78, 15, 2, '#a85b26'); R(x - 7, 78, 15, 1, '#ffdc78'); R(x - 3, 98, 7, 2, '#d99042');
  if (cold) return;
  E.flame(x, 78, 10); E.lamp(x, 78, 130);
  sceneGlow(E.ctx(), x, 76, 49, '255,131,30', 0.48 + 0.05 * Math.sin(9 * T + x));
  scenePool(E.ctx(), x, 138, 48, '255,152,56', 0.38);
}

function cineSchoolStreet(E, sealed) {
  const { R } = E;
  E.paving(130, sealed ? '#a2968b' : '#898495', 'rgba(58,36,58,.18)');
  E.bare(() => {
    R(0, 130, 590, 6, 'rgba(31,19,45,.3)');
    for (let i = 0; i < 3; i++) {
      const x = 252 - i * 5, y = 129 + i * 3;
      R(x, y, 590 - x * 2, 3, '#684651'); R(x, y, 590 - x * 2, 2, '#b29276');
      R(x + 1, y, 588 - x * 2, 1, '#f1bf8d');
      for (let j = x + 17; j < 584 - x; j += 28) R(j, y, 1, 2, '#826162');
    }
  });
  // The wall beyond the pools of torchlight is already in shade.
  if (!sealed) for (let i = 1; i <= 12; i++) {
    const w = 19 * i;
    R(0, 60, w, 130, 'rgba(29,20,70,.024)'); R(590 - w, 60, w, 130, 'rgba(29,20,70,.024)');
  }
  for (const x of [22, 568]) {
    E.stands(134); E.cypress(x, 132, 59);
    R(x - 8, 123, 16, 11, '#7e392f'); R(x - 10, 122, 20, 3, '#cb693e'); R(x - 10, 122, 20, 1, '#eea25b');
    R(x - 8, 129, 16, 2, '#d8914c'); R(x - 5, 125, 3, 8, 'rgba(255,210,129,.27)'); E.stands();
  }
  if (!sealed) for (const x of [234, 356]) {
    E.stands(135); E.amphora(x, 135, '#b95432'); E.stands();
  }
}

// A bronze ring hangs from each lion's mouth. Only the one under the rider's hand moves.
function cineGateRing(R, x, lift) {
  R(x - 4, 93, 9, 8, '#5d2c20'); R(x - 3, 92, 7, 9, '#cc7024');
  R(x - 2, 93, 5, 6, '#ffbe48'); R(x - 1, 93, 3, 2, '#fff0a4');
  for (const d of [-1, 1]) {
    R(x + d * 3, 92, 1, 2, '#ffdd6d'); R(x + d * 2, 95, 1, 1, '#421b19');
    R(x + d * 3 - 1, 100, 3, 7 - lift, '#592919'); R(x + d * 3, 100, 1, 6 - lift, '#ffcf53');
  }
  R(x - 1, 97, 3, 2, '#9f451d'); R(x - 2, 99, 5, 2, '#ed9326');
  R(x - 2, 106 - lift, 5, 3, '#713611'); R(x - 2, 106 - lift, 5, 2, '#ffcc50'); R(x - 1, 106 - lift, 3, 1, '#fffac0');
}

// The same board high over the street at the summons and down on the stones when the school is sold.
function cineSchoolBoard(E, left, top) {
  const { R } = E;
  R(left, top, 80, 19, '#45232b'); R(left + 1, top + 1, 78, 17, '#ea9940'); R(left + 2, top + 2, 76, 15, '#532434');
  if (typeof provText === 'function') {
    const k = 2, a = left + 40 - Math.round(provTextW('LVDVS', 'small', { k }) / 2);
    provText(E.ctx(), 'LVDVS', a, top + 5, '#a74d1e', 'small', { k }); provText(E.ctx(), 'LVDVS', a, top + 4, '#ffe486', 'small', { k });
  }
  for (const x of [left + 9, left + 71]) {
    R(x - 3, top + 8, 7, 3, '#d3792a'); R(x - 1, top + 6, 3, 7, '#f9bb4a'); R(x, top + 8, 1, 2, '#fff6b1');
  }
}

function cineShutDoors(E, lift, bare) {
  const { R } = E;
  cineGateStone(E);
  if (bare) {
    // The plaster kept its colour only where the board sheltered it.
    R(255, 41, 80, 16, '#bc613e'); R(255, 41, 80, 2, '#9d482e');
    for (const x of [264, 326]) {
      R(x - 1, 47, 4, 4, '#813728'); R(x, 48, 2, 5, '#553028'); R(x, 48, 2, 1, '#edaa6a');
    }
  } else cineSchoolBoard(E, 255, 40);
  // The two oak leaves meet along a single dark seam, each strapped and studded with iron.
  E.stands(129);
  R(262, 60, 66, 69, '#281827');
  for (const x of [263, 296]) {
    for (let i = 0; i < 5; i++) {
      const a = x + i * 6;
      R(a, 63, 6, 65, i % 2 ? '#884331' : '#743022'); R(a, 63, 1, 65, '#ac5531'); R(a + 5, 63, 1, 65, '#4e2024');
      for (let j = 0; j < 4; j++) R(a + 2 + j % 2, 64 + j * 16 + (i * 7 + j) % 5, 1, 8, '#5c2922');
    }
    R(x, 61, 31, 9, 'rgba(30,13,28,.46)');
    for (const y of [71, 84, 113, 123]) {
      R(x, y, 31, 5, '#201a26'); R(x, y, 31, 1, '#746163'); R(x, y + 1, 31, 2, '#443341');
      for (let k = 2; k < 30; k += 6) { R(x + k, y + 1, 2, 2, '#c17737'); R(x + k, y + 1, 1, 1, '#ffda83'); }
    }
  }
  for (const x of [262, 327]) for (const y of [70, 112]) {
    R(x - 2, y, 5, 7, '#341d28'); R(x - 1, y, 2, 7, '#a47352'); R(x - 2, y, 5, 1, '#ffc976');
  }
  cineGateRing(R, 286, lift); cineGateRing(R, 304, 0);
  E.stands();
}

// The cloak streams out on horseback and falls against the dispatch case when he goes on foot.
function cinePurple(P, A, shoulder, wind) {
  for (let j = 0; j < 14; j++) {
    const w = 2 + Math.round(Math.sin(j * 0.12) * wind), y = shoulder + j;
    P(-3 - w, y, w, 1, '#752574'); A(-3 - w, y, 1, 1, '#ca509f');
    if (w > 5) {
      A(-4 - Math.floor(w / 2), y, 2, 1, '#541c57');
      A(-3 - Math.floor(w / 2), y, 1, 1, '#a04697');
    }
    if (j === 12) A(-3 - w, y, w, 1, '#ffbe4a');
  }
  P(-4, shoulder, 8, 2, '#a34591'); A(-4, shoulder, 8, 1, '#f5b544'); A(2, shoulder, 2, 2, '#ffdd6a');
}

function cineImperialHorse(E, u) {
  // Each stride takes the horse the same distance, including the short steps at the end.
  const travel = u < 2.5 ? u * 60 : 180 - 30 * Math.max(0, 3.5 - u) ** 2;
  const x = 32 + Math.round(travel), riding = u < 3.6, moving = u < 3.5, walk = travel * Math.PI / 8;
  const rider = { ...CINE_COURIER, staff: 1 };
  E.animal('horse', x, 156, 1, { c: '#754631', seed: 3, load: 'cloth', cloth: rider.tunic, moving, walk, rider: riding ? rider : null,
    on: (P, A, top) => {
      // The bit rises when the horse nods. Once he is down the rider leaves the reins over its neck.
      const bit = top - 2 + (!moving && Math.sin(E.T * 1.7 + 3.9) > 0.7 ? 1 : 0);
      for (let j = 0; j <= 17; j++) {
        const p = j / 17, y = Math.round((1 - p) * (riding ? top - 6 : top - 1) + p * bit + Math.sin(p * Math.PI) * (riding ? 3 : 6));
        P(5 + j, y, 1, 1, '#d28b3a');
      }
      P(21, bit - 1, 3, 2, '#d6852d'); A(22, bit - 1, 1, 1, '#fff09a');
      P(-11, top + 1, 5, 7, '#622365'); A(-11, top + 6, 5, 1, '#ffad36'); A(-10, top + 2, 3, 2, '#fbd473');
      if (riding) cinePurple(P, A, top - 13, 4 + 10 * clamp(3.5 - u, 0, 1) + Math.sin(walk));
    } });
  return !riding;
}

function cineKnock(E, u, lift) {
  // He swings down on this side of the saddle, walks clear of the horse, then turns in to the steps.
  const drop = clamp((u - 3.6) / 0.55, 0, 1), step = clamp((u - 4.15) / 1.8, 0, 1);
  const x = 212 + Math.round(drop * 4 + step * 59), y = 142 + Math.round(18 * drop * drop - 25 * Math.max(0, step * 2 - 1));
  const reach = clamp(Math.min(u - 5.95, 7.6 - u) * 5, 0, 1), moving = step > 0 && step < 1;
  const hand = drop < 1 ? [6, -20 - Math.round(6 * drop)] : [4 + Math.round(6 * reach), -18 - Math.round(10 * reach) - lift];
  const draw = () => E.P(x, y, 1, { ...CINE_COURIER, item: 'bag', hand, moving, walk: step * Math.PI * 8,
    face: drop < 1 ? 'down' : u > 7.55 ? 'up' : undefined,
    on: (P, A) => {
      cinePurple(P, A, -26, moving ? 5 : 3);
      A(-4, -11, 8, 1, '#e8b545'); cineRiderCase(P, A);
    } });
  if (drop < 1) E.at(160, draw); else draw();
}

function cineDuskGate(E) {
  const u = cineU(), knock = clamp((u - 6.15) / 0.4, 0, 3);
  // The ring rises three times and falls against the wood. He waits for an answer.
  const lift = Math.round(4 * Math.sin(Math.PI * (knock % 1)) ** 2);
  cineGateWall(E, 'dusk');
  cineSchoolStreet(E);
  cineShutDoors(E, lift);
  cineTorch(E, 252); cineTorch(E, 337);
  const onFoot = cineImperialHorse(E, u);
  if (onFoot) cineKnock(E, u, lift);
}
PLACE_SCENES.cine_gate_shut = { wild: true, draw: cineDuskGate };

// ---------- the creditors at dawn ----------
// A crossbar in two iron shoes. Alternate links of the chain turn edge on. The magistrate's wax
// holds the two ends of the purple cord together over the join in the doors.
function cineBarredGate(E) {
  const { R, T } = E;
  E.stands(129);
  R(255, 84, 80, 10, '#331d21'); R(255, 84, 80, 8, '#87502c'); R(255, 84, 80, 2, '#ce8951');
  R(261, 87, 42, 1, '#a9602c'); R(283, 90, 46, 1, '#66371e');
  for (const x of [259, 325]) {
    R(x, 80, 6, 18, '#302736'); R(x + 1, 80, 3, 17, '#767582'); R(x + 1, 80, 1, 17, '#b6b5ac');
    for (const y of [81, 94]) { R(x + 2, y, 3, 3, '#392a28'); R(x + 2, y, 2, 1, '#ffda86'); }
  }
  for (let j = -8; j <= 8; j++) {
    const x = 295 + j * 4, y = 106 - Math.round(j * j / 4);
    R(x - 3, y - 2, 7, 5, '#28212e');
    if (j % 2) {
      R(x - 3, y - 1, 7, 3, '#66616a'); R(x - 3, y - 1, 7, 1, '#cdc8bc');
    } else {
      R(x - 2, y - 2, 5, 5, '#8d919b'); R(x - 2, y - 2, 4, 1, '#fff4db'); R(x - 1, y - 1, 3, 3, '#251d29');
    }
  }
  for (const d of [-1, 1]) {
    R(293 + d * 2, 107, 4, 14, '#66254c'); R(294 + d * 2, 110, 1, 11, '#a05192');
    R(293 + d * 3, 119, 4, 4, '#68255a'); R(293 + d * 3, 120, 4, 1, '#efb04e');
  }
  for (let j = -7; j <= 7; j++) {
    const w = Math.round(Math.sqrt(51 - j * j));
    R(294 - w, 110 + j, w * 2 + 3, 1, '#541625'); R(295 - w, 109 + j, w * 2 + 1, 1, '#c82324');
    R(295 - w, 109 + j, 2, 1, '#ff5736');
  }
  R(294, 105, 3, 9, '#791120'); R(295, 105, 1, 8, '#ffac51');
  for (const d of [-1, 1]) for (let i = 1; i <= 4; i++) R(295 + d * i, 110 - i, 1, 4, '#fe8235');

  cineSaleNotice(E);
  E.stands();
}

// The notice hangs from one nail. A corner moves even in the still air of the morning.
function cineSaleNotice(E) {
  const { T } = E, sw = sceneSwing(T, 388, E.wx.gust, 0.38);
  const R = sw ? (x, y, w, h, c) => sceneCloth(E.ctx(), x, y, w, h, c, sw, 74) : E.R;
  const curl = Math.round(2 + 1.5 * Math.sin(T * 2.2) + Math.abs(sw) * 11);
  R(375, 76, 32, 36, 'rgba(52,29,35,.4)'); R(373, 74, 32, 34, '#d8aa72');
  R(374, 75, 29, 32, '#fff0c7'); R(373, 74, 32, 2, '#ffe2a1'); R(387, 73, 3, 4, '#43302a');
  R(378, 79, 21, 2, '#922831');
  // Broad strokes on the loose sheet still read as writing when the picture is small.
  if (E.wx.gust) {
    for (let j = 0; j < 3; j++) R(377, 84 + j * 5, 23 - j * 4, 2, '#7a5039');
  } else for (let j = 0; j < 5; j++) R(377, 84 + j * 3, 23 - j * 7 % 9, 1, '#7a5039');
  R(379, 99, 5, 5, '#ac2b24'); R(380, 99, 2, 2, '#ef6934');
  for (let j = 0; j < curl; j++) R(397 + j, 106 - j, 8 - j, 2, '#e3bf87');
}

// By the first light along the wall the brackets are bare, the shutters closed and the braziers cold.
function cineDawn(E) {
  const { R } = E;
  cineGateWall(E, 'sealed');
  cineSchoolStreet(E, true);
  cineShutDoors(E, 0);
  for (const x of [252, 337]) cineTorch(E, x, true);
  R(0, 55, 590, 135, 'rgba(40,41,86,.16)');
  // Low sun reaches the paving through the gaps between the houses across the street.
  E.bare(() => {
    for (let j = 0; j < 30; j++) {
      const y = 130 + j * 2, shift = j * 4;
      R(18 + shift, y, 114, 2, 'rgba(255,198,121,.16)'); R(137 + shift, y, 14, 2, 'rgba(255,209,139,.12)');
      R(353 + shift, y, 81, 2, 'rgba(255,190,120,.13)');
    }
  });
  cineBarredGate(E);
  sceneGlow(E.ctx(), 46, 54, 190, '255,133,52', 0.25);
}

// The three men at the pyre have come to collect. The school's colours lie across the chest.
function cineGoods(E) {
  const { R } = E;
  E.stands(143);
  E.crate(37, 143, 25, 18); E.crate(41, 125, 17, 13); E.amphora(72, 143, '#ab552c');
  for (const x of [44, 54]) { R(x, 112, 2, 13, '#524137'); R(x, 112, 1, 13, '#988468'); }
  E.stands();
  E.stands(158);
  R(45, 157, 47, 2, 'rgba(43,26,31,.35)'); R(46, 137, 40, 21, '#4e2c25');
  for (let j = 0; j < 4; j++) { R(47, 138 + j * 5, 38, 4, '#8a4823'); R(47, 138 + j * 5, 38, 1, '#ca8843'); }
  for (const x of [49, 81]) {
    R(x, 137, 3, 21, '#332933'); R(x, 137, 1, 21, '#827475');
    for (const y of [138, 144, 153]) R(x, y, 2, 1, '#ffcb72');
  }
  R(44, 135, 43, 3, '#633a29'); R(44, 135, 43, 1, '#e6b267');
  R(52, 130, 32, 5, '#862030'); R(52, 130, 32, 1, '#e39237');
  for (const x of [54, 79]) R(x, 130, 2, 5, '#eab952');
  // A folded end hangs down over the clasp.
  R(57, 133, 18, 17, '#a51e30'); R(57, 148, 18, 2, '#f5b652');
  for (let j = -5; j <= 5; j++) for (const d of [-1, 1]) R(65 + d * j, 140 + j, 2, 1, '#ffcf62');
  for (const x of [60, 70]) { R(x, 142, 4, 1, '#ffcd50'); R(x + 1, 144, 2, 2, '#ffea97'); }
  R(63, 150, 6, 5, '#d48e36'); R(65, 151, 2, 3, '#402021');
  E.stands();
  cineClaimants(E, 105, 149);
}

// The ring passes from one hand to the other at the full reach of both arms.
// The two keys are of different lengths. Their teeth still point the same way after he takes them.
function cineHouseKeys(P, A, hand, d) {
  const x = hand[0] + 1, y = hand[1] + 1;
  P(x - 2, y, 4, 1, '#ffed8c'); P(x - 2, y + 4, 4, 1, '#d89129');
  for (const side of [-1, 1]) {
    const a = x + side * 2 - 1, h = side === d ? 8 : 6;
    P(a, y + 1, 2, 3, '#d99022'); A(a + (d < 0 ? 1 : 0), y + 1, 1, 3, '#ffe278');
    P(a, y + 4, 2, h, '#b77921'); A(a + (d < 0 ? 1 : 0), y + 4, 1, h, '#fff7a1');
    for (const j of [1, 3]) P(a + (side > 0 ? 1 : -2), y + h + j, 3, 1, '#ffcf4f');
  }
}

function cineSurrender(E, u) {
  // The magistrate reads out the order, rolls it up and puts out his other hand.
  const roll = clamp((u - 1.1) / 0.8, 0, 1), offer = clamp((u - 1.8) / 0.85, 0, 1);
  const take = clamp((u - 3.05) / 0.95, 0, 1), reach = offer - take, given = u >= 2.85;
  const hold = [9 + Math.round(5 * offer - 10 * take), -19 - Math.round(7 * reach)];
  const receive = [4 + Math.round(10 * offer - 5 * take), -20 - Math.round(6 * reach)];
  cineYou(E, 184, 164, 1, { cloak: true, hand: hold, face: given ? 'down' : undefined,
    on: (P, A) => { if (!given) cineHouseKeys(P, A, hold, 1); } });
  const left = 5 - Math.round(11 * roll), top = -29 + Math.round(10 * roll), h = 12 - Math.round(10 * roll);
  E.P(214, 164, -1, { staff: 1, tunic: '#fff0d2', skin: '#e3b48f', hair: '#8a8478', cloak: '#6b245f',
    hand: receive, far: [left + 7, top + h], face: roll < 1 || take > 0 && take < 1 ? 'down' : undefined,
    on: (P, A) => {
      A(-4, -12, 8, 2, '#79376b'); A(2, -26, 2, 2, '#ffc458');
      for (let i = 0; i < 8; i++) A(i - 4, -19 - i, 1, 3, '#772464');
      P(left, top, 12, h, '#edc98d'); P(left - 1, top, 14, 2, '#fff8c8'); P(left - 1, top + h, 14, 2, '#d29c5a');
      for (let i = 3; i < h - 1; i += 3) A(left + 2, top + i, i === 6 ? 6 : 8, 1, '#854531');
      P(left + 4, top + h, 4, 4, '#af1e28'); A(left + 5, top + h, 2, 1, '#ff6033');
      if (given) cineHouseKeys(P, A, receive, -1);
    } });
}

function cineGuard(E, x, y, d, escort) {
  const kit = soldierKit({ steel: '#b1894b', across: '#bb2225', slung: '#8e1e27' });
  E.P(x, y, d, { tunic: '#9e2423', skin: '#c9966c', hair: '#2a1c14', staff: 1, hand: [7, -22],
    ...escort, on: (P, A) => {
      kit(P, A);
      P(-4, -26, 8, 10, '#57515a'); A(-4, -26, 8, 1, '#ffbf51');
      for (let j = -24; j < -16; j += 3) { A(-3, j, 7, 1, '#a9a2a1'); A(-3, j, 2, 1, '#f6d19a'); }
      A(-4, -17, 8, 1, '#9e5d28'); A(0, -17, 2, 2, '#ffda63');
      P(8, -44, 1, 42, '#8d552d'); A(8, -42, 1, 3, '#e4aa4e');
      P(7, -46, 3, 5, '#6c717d'); P(8, -49, 1, 7, '#e9eee4'); A(7, -45, 1, 3, '#c6cad0');
      if (!escort) shieldOn(P, A, '#b33127');
    } });
}

// By the time this story is told the roster is the heir's. The men on the rope belong to the old house.
// They go in step so both ends of each length of rope rise and fall with the hands that hold it.
function cineLedAway(E, u) {
  const distance = Math.max(0, u - 0.8) * 23, x = 362 + Math.round(distance), walking = distance > 0;
  if (x > 600) return;
  const stride = distance * Math.PI / 8, spacing = 32;
  for (let i = 0; i < 3; i++) {
    const a = x + i * spacing;
    if (a > 600) break;
    E.P(a, 164, 1, { staff: 1, seed: 52 + i, tunic: ['#aa7541', '#74848b', '#8e614b'][i], skin: TOWN_SKINS[(i * 3 + 1) % 4],
      hair: i === 1 ? '#2a1c14' : '#6a4a2a', moving: walking, walk: stride + i * Math.PI,
      face: i === 1 ? 'down' : undefined, turn: i === 0 && u > 1 && u < 3.8, hand: [8, -19], far: i ? [-7, -19] : undefined,
      on: (P, A) => {
        P(7, -20, 3, 4, '#704225'); A(7, -19, 3, 1, '#f3c472');
        for (let j = 9; j <= spacing - 6; j++) {
          const p = (j - 9) / (spacing - 15);
          const y = -18 + Math.round(Math.sin(p * Math.PI) * (3 + Math.sin(stride + i)));
          P(j, y, 1, 1, j % 3 ? '#c2843b' : '#f4c771');
        }
      } });
  }
  const lead = x + 3 * spacing;
  if (lead <= 600) cineGuard(E, lead, 164, 1, { moving: walking, walk: stride, far: [-7, -19], turn: u < 1.4 });
}

function cineDebtGate(E) {
  const u = cineU();
  cineDawn(E);
  cineGuard(E, 251, 139, -1); cineGuard(E, 339, 139, 1);
  cineGoods(E);
  cineSurrender(E, u);
  cineLedAway(E, u);
}
PLACE_SCENES.cine_gate_debt = { wild: true, draw: cineDebtGate };

// ---------- the deserted gate ----------
// The colour was deeper under the standards. A single strip is caught on one of the hooks.
function cineStrippedWall(E) {
  const { R, T, wx } = E;
  for (const x of [97, 201, 389, 493]) {
    R(x - 12, 72, 25, 29, 'rgba(131,73,43,.15)');
    for (let i = 0; i < 8; i++) R(x - 11 + 3 * i, 101, 2, i % 3 + 1, 'rgba(131,73,43,.14)');
  }
  for (const [x, y, h] of [[46, 57, 25], [134, 57, 12], [458, 57, 21], [534, 57, 34]]) oldIvy(R, x, y, h, '#737331');
  // A board over a pair of shutters, nailed down at either end.
  for (const [x, y] of [[51, 48], [181, 48], [417, 43], [495, 43]]) {
    for (let j = 0; j < 6; j++) {
      const a = x + j * 3, b = y + (j >> 1);
      R(a, b, 3, 4, '#4e3230'); R(a, b, 3, 2, '#98613b'); R(a, b, 3, 1, '#da9453');
    }
    R(x + 1, y, 2, 2, '#322629'); R(x + 15, y + 2, 2, 2, '#39282b');
  }
  const sw = sceneSwing(T, 478, wx.gust, 0.63), ctx = E.ctx();
  for (let j = 0; j < 21; j++) {
    const x = 477 + Math.round(Math.sin(j * 0.4 - T * 7) * j * 0.09);
    sceneCloth(ctx, x, 71 + j, j > 16 ? 2 : 4, 1, j === 13 || j === 14 ? '#e7ac51' : '#8e233b', sw, 71);
    if (j > 16 && j < 20) sceneCloth(ctx, x + 3, 71 + j, 1, 1, '#6f1c36', sw, 71);
  }
  R(476, 70, 6, 3, '#802235'); R(478, 70, 2, 1, '#eda353');
}

// The board was set against the wall. The cord is still threaded through one end.
function cineFallenBoard(E) {
  const { R } = E;
  E.bare(() => R(84, 136, 90, 4, 'rgba(48,32,46,.4)'));
  E.stands(138);
  cineSchoolBoard(E, 86, 119);
  R(86, 119, 80, 19, 'rgba(68,43,51,.28)'); R(87, 119, 78, 1, '#d99764');
  for (let j = 0; j < 7; j++) {
    const y = 118 - Math.round(Math.sin(j * Math.PI / 6) * 6);
    R(94 + j, y, 2, 4, '#472a25'); R(94 + j, y, 1, 2, '#cf8a47');
  }
  R(93, 118, 4, 5, '#8d5839'); R(93, 120, 4, 1, '#ebbe68');
  E.stands();
}

// Little drifts against the piers and in the joints of the steps. Dry grass grows through the paving.
function cineUnswept(E) {
  const { R, T, wx } = E;
  E.bare(() => {
    for (const [x, y, w] of [[38, 135, 32], [144, 140, 44], [236, 137, 47], [330, 138, 21], [456, 134, 36], [548, 136, 53]]) {
      for (let j = 0; j < w; j++) {
        const a = x + 17 * j % w - (w >> 1), b = y - j % 5 - Math.round(3 * Math.cos((a - x) * Math.PI / w));
        R(a, b + 2, 5, 1, '#664530'); R(a, b, 4, 2, ['#a24c26', '#cd7628', '#867631'][j % 3]);
        R(a + j % 3, b, 2, 1, j % 2 ? '#f7b844' : '#e28c38');
      }
    }
    for (const [x, y] of [[59, 134], [79, 139], [171, 137], [226, 136], [247, 137], [342, 134], [448, 134], [535, 137], [138, 164], [469, 155]]) {
      const bend = sceneSwing(T, x, wx.gust, 0.48);
      R(x - 7, y, 17, 1, '#635334');
      for (let i = -3; i <= 3; i++) {
        const h = 4 + (x + 73 * i + 240) % 7;
        for (let j = 0; j < h; j++) R(x + i * 2 + Math.round(j * (i / 4 + bend)), y - j, j < h / 2 ? 2 : 1, 1, j < h / 2 ? '#555725' : '#ac933c');
      }
    }
  });
}

// Each leaf travels to the right, turning edge on, with its shadow still on the stone as it lifts.
function cineGateLeaves(E, near) {
  const { R, T, wx } = E;
  if (!wx.gust) return;
  for (let i = near ? 10 : 0; i < (near ? 15 : 10); i++) {
    const t = T * (1.4 + i % 4 * 0.2), turn = Math.sin(t * 4 + i);
    const x = Math.floor((i * 173 + (t + 0.36 * Math.sin(t + i)) * 45) % 626) - 18;
    const floor = (near ? 169 : 140) + i * 7 % 17;
    const lift = Math.round((10 + 6 * (i % 5)) * Math.sin(t + i) ** 4);
    const y = floor - lift, w = 3 + Math.round(Math.abs(turn) * 3), d = turn > 0 ? 1 : -1;
    R(x + (lift >> 2), floor, w, 1, lift > 12 ? 'rgba(60,34,32,.19)' : 'rgba(60,34,32,.39)');
    R(x, y - 1, w, 2, i % 3 ? '#994027' : '#786021');
    R(x + 1, y - 1 - d, w - 2, 2, i % 3 ? '#e27825' : '#d19824');
    R(x + w - 2, y - 1 - d, 2, 1, '#ffd670');
  }
}

function cineEmptyGate(E) {
  const { R, T, wx } = E, u = cineU();
  cineGateWall(E, 'sealed');
  cineStrippedWall(E);
  cineSchoolStreet(E, true);
  cineShutDoors(E, 0, true);
  // Where the torches were, only their sockets. The empty street lies in the shadow of a cloud.
  for (const x of [252, 337]) {
    R(x - 2, 88, 5, 12, '#533839'); R(x - 4, 89, 9, 4, '#302538'); R(x - 3, 89, 7, 1, '#a28873');
  }
  cineFallenBoard(E);
  cineUnswept(E);
  R(0, 55, 590, 135, 'rgba(46,51,85,.15)');
  // A last patch of sunlight moves across the threshold.
  E.bare(() => {
    const edge = 222 + Math.round(22 * Math.sin(T * 0.48));
    for (let j = 0; j < 30; j++) {
      const x = edge + j * 3, y = 130 + j * 2;
      R(x, y, 148, 2, 'rgba(255,229,158,.13)'); R(x - 19, y, 14, 2, 'rgba(255,232,177,.08)');
    }
  });
  cineBarredGate(E);
  cineGateLeaves(E, false);
  // You look up at the place your name used to hang. The wind gets under your cloak.
  const sw = Math.max(0, sceneSwing(T, 354, wx.gust, 0.63));
  cineYou(E, 354, 158, -1, { cloak: true, face: u < 2.8 ? 'up' : u < 3.5 ? undefined : 'down', on: (P, A) => {
    for (let j = 0; j < 15; j++) {
      const fold = Math.round(j * sw), x = -5 - fold, w = 3 + Math.min(fold, j >> 2);
      P(x, j - 25, w, 1, '#6a5238'); A(x, j - 25, 1, 1, '#4e3831');
      if (j === 12) A(x, j - 25, w, 1, '#bc8347');
    }
  } });
  E.air(() => cineGateLeaves(E, true));
}
PLACE_SCENES.cine_gate_empty = { wild: true, draw: cineEmptyGate };

// ---------- the kitchen gate ----------
// The roofs of the cells are dark. At the kitchen the last of the fire is still drawing.
function cineKitchenWall(E) {
  const { R } = E;
  for (const [x, h] of [[18, 57], [46, 39], [105, 45], [328, 56], [351, 44], [438, 49], [568, 56]]) E.cypress(x, 70, h);
  cineGateRoof(E, 52, 39, 103, null, true);
  cineGateRoof(E, 377, 38, 164, null, true);
  R(166, 36, 141, 23, '#b29b82'); R(166, 36, 141, 8, '#61403b');
  for (let x = 171; x < 301; x += 20) {
    R(x, 40, 4, 20, '#694134'); R(x + 1, 46, 1, 14, '#a66539');
    R(x + 7, 47, 9, 7, '#411e24');
    for (let j = 0; j <= 6; j += 3) R(x + 8 + j, 49, 2, 4, x < 200 || x > 253 ? '#714236' : '#ffb33b');
  }
  R(183, 16, 16, 14, '#b2754c'); R(193, 16, 6, 14, '#714032');
  for (let j = 0; j < 3; j++) R(183, 18 + j * 4, 16, 1, '#593331');
  R(181, 14, 20, 4, '#743625'); R(181, 14, 20, 1, '#d28155');
  beaconSmoke(E, 191, 14, 21, 0.92, '#b6acc5');
  E.tiles(160, 26, 153, 13); R(163, 24, 147, 2, '#853b2a'); R(163, 24, 147, 1, '#dc7b4c');
  E.eave(160, 153, 40);
  R(0, 58, 590, 72, '#b69883'); R(0, 58, 590, 8, '#815747');
  R(0, 109, 590, 21, '#943c31'); R(0, 107, 590, 2, '#c97946'); R(0, 125, 590, 6, '#553139');
  for (let i = 0; i < 93; i++) {
    const x = i * 173 % 590;
    R(x, 66, 2 + i % 4, 2 + i * 29 % 34, 'rgba(69,35,40,.1)');
    R(x, 69 + i * 13 % 53, 4 + i % 7, 1, 'rgba(255,220,171,.16)');
  }
  E.tiles(0, 54, 590, 6);
  for (const x of [33, 124, 301, 394, 533]) {
    R(x, 60, 16, 70, '#69453d'); R(x, 62, 11, 61, '#c59974');
    R(x + 1, 67, 3, 53, '#edc490'); R(x - 2, 61, 18, 5, '#926046');
    for (const y of [61, 121]) { R(x - 2, y, 18, 3, '#d8a674'); R(x - 2, y, 16, 1, '#ffdb9a'); }
  }
  for (const x of [75, 344, 444, 483]) {
    R(x - 3, 76, 26, 20, '#805042'); R(x, 78, 20, 16, '#251d28');
    for (let i = 3; i < 20; i += 5) { R(x + i, 78, 2, 16, '#47373c'); R(x + i, 78, 1, 16, '#907c70'); }
    R(x - 4, 94, 28, 4, '#734239'); R(x - 4, 94, 28, 2, '#d7ae7d');
  }
  for (const [x, h] of [[32, 35], [102, 18], [132, 30], [332, 15], [399, 27], [520, 19], [535, 48]]) oldIvy(R, x, 57, h, '#52683b');
}

// The light on the lane is as wide at the threshold as the opening that throws it.
function cineKitchenDoor(E) {
  const { R, T } = E, flicker = Math.sin(7 * T) * Math.sin(3 * T);
  R(197, 74, 60, 57, '#5d352b');
  for (let i = 0; i < 6; i++) {
    const x = 198 + i * 10, y = 70 + Math.abs(5 - 2 * i);
    R(x, y, 9, 10, '#98543c'); R(x, y, 9, 2, '#f4b868');
  }
  for (const x of [198, 246]) for (let i = 0; i < 5; i++) {
    R(x, 81 + i * 10, 10, 9, '#b47143'); R(x, 81 + i * 10, 8, 8, '#d69b57'); R(x, 81 + i * 10, 9, 1, '#faca7d');
  }
  // The hearth and a pot hung over it, seen past the open door.
  R(208, 82, 38, 49, '#8d3c23'); R(211, 85, 34, 45, '#da702a');
  R(215, 88, 30, 30, '#ffb13e'); R(215, 103, 29, 14, '#812d1c');
  R(211, 117, 35, 13, '#f39539'); R(211, 117, 35, 2, '#ffdc6f');
  for (let i = 0; i < 3; i++) E.flame(220 + i * 8, 116, 5 + i);
  R(232, 86, 1, 19, '#583024'); R(227, 102, 12, 7, '#612123'); R(228, 109, 10, 2, '#9b3521');
  R(226, 102, 14, 2, '#351923'); R(228, 105, 2, 3, '#e78137');
  R(213, 85, 33, 3, '#733524'); R(208, 82, 38, 4, '#472427');
  R(209, 128, 37, 3, '#ffde87'); R(205, 131, 44, 3, '#a95429'); R(205, 131, 44, 1, '#ffd067');
  E.stands(133);
  for (let j = 0; j < 5; j++) {
    const x = 246 + j * 5, y = 82 + j;
    R(x, y, 5, 47, '#432029'); R(x + 1, y + 1, 4, 45, '#833b20'); R(x + 1, y, 1, 44, '#c9702c');
    for (const a of [y + 6, y + 37]) { R(x, a, 5, 4, '#31202b'); R(x, a, 5, 1, '#a15831'); R(x + 1, a + 1, 1, 1, '#fac365'); }
  }
  R(260, 108, 5, 6, '#351d20'); R(261, 109, 3, 4, '#cd8437'); R(262, 110, 1, 2, '#4a2425');
  E.stands();
  E.bare(() => {
    for (let i = 0; i < 21; i++) {
      const x = 208 - i, y = 134 + i * 2, w = 38 + 3 * i;
      R(x, y, w, 2, 'rgba(255,155,42,' + ((1 - i / 21) * (0.66 + 0.04 * flicker)).toFixed(3) + ')');
      if (i < 12) R(x + 2, y, 3, 2, 'rgba(255,235,133,.35)');
    }
  });
  E.fire(229, 112, 80); E.glow(227, 108, 49 + 2 * flicker);
  scenePool(E.ctx(), 230, 144, 65, '255,161,51', 0.43);
}

// The ruts run on past the light. The grass comes right up to the wheels.
function cineKitchenLane(E) {
  const { R } = E;
  E.bare(() => {
    R(0, 131, 590, 38, '#a58160'); R(0, 131, 590, 5, 'rgba(38,23,38,.46)');
    for (const y of [149, 162]) {
      R(0, y, 590, 2, '#76523f'); R(0, y + 2, 590, 1, '#bd9060');
    }
    for (let i = 0; i < 82; i++) {
      const x = i * 137 % 590, y = 135 + (i * 71 % 33);
      R(x, y, 4 + i % 9, 1, i % 3 ? '#805e44' : '#ccac7a');
      R(x, 165 + i % 11, 9, 3 + i % 4, '#74683d');
      const foot = 176 + Math.floor(14 * wildHash(i, 0, 389));
      for (let j = -2; j <= 2; j++) {
        const h = 2 + Math.floor(7 * wildHash(i, j, 397));
        R(x + j, foot - h, 1, h, j > 0 ? '#8e913e' : '#414c31');
        if (j === 1 && i % 3 === 0) R(x, foot - h, 3, 2, '#ffcd7d');
      }
    }
    for (let i = 0; i < 45; i++) {
      const x = 163 * i % 590, y = 149 + i % 2 * 13;
      R(x, y, 5 + i % 8, 1, '#553c38'); R(x, y + 2, 7, 1, '#e0bc80');
    }
  });
  for (const [x, y, h] of [[16, 135, 93], [58, 136, 61], [416, 133, 68], [518, 136, 95], [552, 135, 71], [578, 139, 113]]) {
    E.stands(y); E.cypress(x, y, h); E.stands();
  }
  E.stands(136); E.crate(86, 136, 30, 20); E.crate(88, 116, 20, 14); E.stands();
  E.stands(139); E.barrel(132, 139); E.barrel(153, 139); E.amphora(168, 139, '#bf6631'); E.stands();
  // The kitchen's winter wood under a lean-to.
  E.stands(135);
  R(302, 102, 77, 33, '#37242a');
  for (let j = 0; j < 4; j++) for (let i = 0; i < 9 - j; i++) {
    const x = 308 + j * 3 + i * 7, y = 128 - j * 6;
    R(x, y + 1, 7, 4, '#7d4529'); R(x + 1, y, 5, 6, '#b1743f');
    R(x + 1, y, 5, 2, '#d29550'); R(x + 2, y + 2, 3, 2, '#824022');
  }
  for (const x of [302, 373]) { R(x, 102, 6, 33, '#543022'); R(x, 102, 2, 33, '#99532d'); }
  E.tiles(298, 97, 84, 6); E.stands();
  E.stands(138); E.crate(277, 138, 23, 16); E.stands();
  E.stands(139); E.amphora(288, 139, '#af5629'); E.stands();
}

function cineKitchenLantern(E, u) {
  const raise = clamp(u / 0.8, 0, 1) - clamp((u - 7.8) / 1.1, 0, 1);
  const hand = -19 - Math.round(14 * raise), lx = 199, ly = 147 + hand + 6;
  cineYou(E, 185, 147, 1, { cloak: true, hand: [12, hand], face: u > 10 ? 'down' : undefined, on: (P, A) => cineHandLamp(P, A, hand) });
  E.fire(lx, ly, 46); E.heat(lx, ly, 6, 13, 0.12); E.glow(lx, ly, 28);
  sceneGlow(E.ctx(), lx, ly, 15, '255,164,46', 0.84);
  scenePool(E.ctx(), lx, 149, 37, '255,165,59', 0.32);
}

// The rim rolls one radius along the track for each radian the spokes turn.
function cineCartWheel(R, x, y, travel) {
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI / 4 + travel / 11;
    for (let i = 2; i <= 10; i++) {
      const px = x + Math.round(Math.cos(a) * i), py = y + Math.round(Math.sin(a) * i);
      R(px, py, 2, 2, '#50261d'); R(px, py, 1, 1, '#efae5f');
    }
  }
  for (let j = 0; j < 64; j++) {
    const a = j * Math.PI / 32, px = x + Math.round(Math.cos(a) * 10), py = y + Math.round(Math.sin(a) * 10);
    R(px - 1, py - 1, 3, 3, '#291e28'); R(px, py, 2, 2, '#efa552');
  }
  R(x - 3, y - 3, 7, 7, '#422430'); R(x - 2, y - 2, 5, 5, '#ae5e26'); R(x - 1, y - 2, 3, 2, '#ffda80');
  R(x - 1, y, 3, 2, '#633121');
}

// The saved man arrives with the heir. On a later replay he may have left the roster.
function cineFugitive(E, x, y, walk, moving, seated, climbing) {
  const fell = G.dynasty && G.dynasty.fell, g = fell && G.roster.find(m => m.name === fell.man && (m.story || []).some(s => s.t === $t('sim.newGame.smuggled_out_of_the_fallen_ludus')));
  const man = g ? marketMan(g, '#68839a') : { seed: 27, tunic: '#68839a', skin: '#c9966c', hair: '#2a1c14' };
  E.P(x, y, 1, { ...man, staff: 1, moving, walk, aloft: climbing || seated, behind: climbing || seated,
    face: climbing ? 'down' : undefined, sit: seated, cup: false, hand: seated ? [12, -19] : climbing ? [9, -22] : undefined,
    on: (P, A) => {
      // A change of clothes knotted into a roll, carried over the far shoulder.
      P(-10, -29, 8, 12, '#dca558'); P(-9, -31, 6, 2, '#ffd683'); P(-9, -18, 6, 2, '#94522b');
      A(-10, -28, 2, 11, '#ffdc89'); A(-5, -28, 2, 11, '#9b5830');
      for (const h of [-27, -20]) { A(-10, h, 8, 2, '#69412c'); A(-10, h, 4, 1, '#ca7836'); }
      P(-5, -27, 5, 2, '#a44c27'); A(-4, -27, 3, 1, '#ffe296');
    } });
}

// He steps onto the tailboard and takes the reins before the mule begins to pull.
function cineKitchenCart(E, u) {
  const { R } = E, cross = clamp((u - 0.8) / 4.2, 0, 1), climb = clamp((u - 5) / 1.4, 0, 1);
  const time = Math.max(0, u - 6.9), travel = 46 * (time < 1 ? time * time / 2 : time - 0.5);
  const x = 368 + Math.round(travel), y = 162;
  if (x > 602) return;
  const seated = climb === 1, moving = travel > 0;
  const mx = x - 142 + Math.round(cross * 134 + climb * 53);
  // His feet clear the tailboard. As he sits his shoulders sink six dots, as far as the seated figure's.
  const rise = Math.round(13 * clamp((climb - 0.06) * 2.8, 0, 1)), sink = seated ? 0 : Math.round(6 * clamp((climb - 0.8) * 5, 0, 1));
  const my = 134 + Math.round(23 * Math.min(1, cross * 2)) - rise + sink;
  E.bare(() => R(x - 3, y - 1, 78, 3, 'rgba(21,12,33,.45)'));
  cineFugitive(E, mx, my, (mx - 226) * Math.PI / 10, cross > 0 && !seated, seated, climb > 0 && !seated);
  E.stands(y);
  R(x - 4, y - 17, 73, 5, '#412325'); R(x - 4, y - 17, 73, 2, '#d48541');
  for (let j = 0; j < 3; j++) {
    const a = y - 30 + j * 5;
    R(x, a, 63, 5, '#562716'); R(x + 1, a, 61, 4, '#a45a2e'); R(x + 1, a, 61, 1, '#efab5a');
  }
  for (const i of [2, 31, 57]) {
    R(x + i, y - 33, 4, 18, '#40212a'); R(x + i, y - 33, 2, 16, '#985331');
    for (const j of [29, 20]) R(x + i + 1, y - j, 2, 2, '#d8bc83');
  }
  for (const i of [13, 50]) cineCartWheel(R, x + i, y - 11, travel);
  // A hooded light on the front post passes the trees with him.
  R(x + 56, y - 28, 6, 8, '#542126'); R(x + 57, y - 27, 4, 6, '#ffbf46');
  R(x + 58, y - 27, 2, 5, '#fff4a6'); R(x + 55, y - 29, 8, 2, '#782a19');
  R(x + 56, y - 29, 6, 1, '#ffa933'); R(x + 55, y - 21, 8, 2, '#be6825');
  E.glow(x + 59, y - 24, 32); E.fire(x + 59, y - 24, 44);
  E.heat(x + 59, y - 28, 5, 9, 0.09);
  E.stands();
  const mule = x + 91;
  if (mule > 644) return;
  E.animal('mule', mule, y, 1, { c: '#b58d64', seed: 6, load: 'harness', moving, walk: travel * Math.PI / 8,
    on: (P, A, top) => {
      // The shaft meets the traces at his flank. The slack in the reins comes out as the cart moves.
      for (let j = -29; j < -10; j++) {
        const h = -16 + Math.round((j + 29) * (top + 22) / 18);
        P(j, h, 1, 3, '#713c22'); A(j, h, 1, 1, '#ecaf62');
      }
      if (seated) for (let j = -33; j <= 19; j++) {
        const k = (j + 33) / 52, sag = (9 - Math.min(1, time) * 5) * Math.sin(k * Math.PI);
        P(j, Math.round(-37 + k * (top + 39) + sag), 1, 1, '#d5a65d');
      }
    } });
  if (moving) cineHoofDust(E, travel, mule, y, 1);
}

PLACE_SCENES.cine_postern = { wild: true, lit: true, draw(E) {
  const u = cineU();
  cineGround(E, '#68683d');
  cineKitchenWall(E);
  cineKitchenLane(E);
  cineKitchenDoor(E);
  cineKitchenLantern(E, u);
  cineKitchenCart(E, u);
} };

// ---------- the pit, from inside it ----------
const CINE_PIT_POLES = [47, 150, 236, 349, 438, 542];

// The same planks in both pictures. The gaps are for the two stairways.
function cinePitBank(r) {
  const y = 74 - r * 12, x0 = 10 + r * 11, w = 590 - x0 * 2;
  const width = 10 - r, left = 145 + 3 * r, right = 590 - left;
  return { y, x0, w, width, left, right, spans: [[x0, left - width], [left + width, right - width], [right + width, x0 + w]] };
}

// Four terraces cut into the bank. The two stairways widen as they come down towards the sand.
function cinePitBenches(E) {
  const { R, T } = E;
  for (const [x, h] of [[8, 64], [25, 45], [105, 69], [380, 62], [564, 46], [579, 60]]) E.cypress(x, 84, h);
  for (let r = 3; r >= 0; r--) {
    const { y, x0, w, width, left, right, spans } = cinePitBank(r);
    R(x0, y + 2, w, 15, '#776035'); R(x0, y + 2, w, 7, '#8c9042');
    R(x0, y + 9, w, 2, '#bb9a4e'); R(x0, y + 11, w, 4, '#533126');
    for (let j = 0; j < 90; j++) {
      const x = x0 + j * 113 % (w - 4), h = 1 + (j + r) % 4;
      R(x, y + 10 - h, 2, h, j % 3 ? '#726d2e' : '#dcc15d');
    }
    for (const [a, b] of spans) {
      // The planks meet over the trestles. The pegs catch the first light along the rim.
      R(a, y + 1, b - a, 6, 'rgba(50,26,23,.38)');
      for (let x = a + 3; x < b; x += 28) {
        R(x, y, 4, 11, '#482820'); R(x, y + 4, 1, 6, '#925433');
        if (x + 6 < b) for (let j = 0; j < 5; j++) R(x + 3 + j, y + 7 - j, 2, 2, '#64341e');
      }
      for (let x = a; x < b; x += 28) {
        const n = Math.min(28, b - x);
        R(x, y, n, 5, '#49231c'); R(x, y, Math.max(1, n - 1), 3, x % 3 ? '#ad6033' : '#c17a40');
        R(x, y, Math.max(1, n - 1), 1, '#ffd486'); if (n > 4) R(x + 2, y + 1, 2, 1, '#5d2a1b');
        if (n > 5) R(x + 5, y + 2, Math.min(n - 5, 8), 1, '#844021');
      }
      for (const x of [a, b - 3]) {
        R(x, y - 5, 3, 16, '#4b281c'); R(x, y - 5, 1, 14, '#b06738');
        R(x - 1, y - 6, 5, 2, '#723b25'); R(x - 1, y - 6, 4, 1, '#ffc676');
      }
    }
    for (const x of [left, right]) {
      R(x - width, y, width * 2, 12, '#4f2c20');
      for (let i = 0; i < 3; i++) {
        R(x - width + 1, y + i * 4, width * 2 - 2, 3, '#9e6540'); R(x - width + 1, y + i * 4, width * 2 - 2, 1, '#e99f5b');
      }
    }
  }
  // There is no bunting between the six poles until the games.
  for (const [i, x] of CINE_PIT_POLES.entries()) {
    const colour = ['#b02f28', '#df972d', '#295493'][i % 3], gust = E.wx.gust || 0;
    R(x, 13, 2, 27, '#543126'); R(x, 14, 1, 26, '#b8783b');
    R(x - 1, 12, 4, 3, '#89462d'); R(x, 11, 2, 3, '#ffcf57');
    for (let j = 0; j < 17; j++) {
      const top = 16 + Math.round((1 + gust * 2) * Math.sin(T * 3.6 + i - j * 0.43) * j / 12);
      const h = j > 12 ? 21 - j : 9;
      R(x + j + 2, top, 1, h, colour); R(x + j + 2, top, 1, 1, '#ffd97e');
      R(x + j + 2, top + h - 1, 1, 1, 'rgba(65,19,23,.38)');
    }
  }
}

// The empty chair over the entrance. The valance lifts one scallop after another.
function cinePitShelter(E, bout) {
  const { R, T } = E;
  R(262, 44, 66, 40, '#37202b'); R(266, 54, 58, 18, '#50282a');
  for (const x of [261, 324]) {
    R(x, 40, 5, 40, '#56271c'); R(x, 41, 2, 39, '#c37233');
    for (const y of [48, 51, 69]) R(x - 1, y, 7, 2, '#eda346');
  }
  R(286, 50, 18, 17, '#ad5626'); R(288, 52, 14, 14, '#931c2c');
  R(287, 50, 16, 2, '#fac451'); R(289, 53, 12, 1, '#d4462d');
  R(285, 63, 20, 3, '#eeaa34'); R(286, 63, 18, 1, '#ffd784');
  for (const x of [284, 303]) {
    R(x, 58, 3, 12, '#b35b23'); R(x - 1, 57, 5, 3, '#ffbd42'); R(x, 57, 2, 1, '#fff5bd');
  }
  if (bout) cineGamesBox(E, bout);
  R(264, 69, 62, 11, '#61321f');
  for (let x = 267; x < 325; x += 6) { R(x, 68, 3, 11, '#90502a'); R(x, 69, 1, 10, '#e18738'); }
  R(259, 67, 72, 4, '#733423'); R(259, 67, 72, 1, '#ffbf5d');
  for (let i = 0; i < 11; i++) {
    const x = 251 + i * 8, red = i % 2 === 0, c = red ? '#bd2925' : '#ffdfa3', edge = red ? '#83202a' : '#e59851';
    const h = 4 + Math.round(Math.sin(T * 2.7 - i * 0.6));
    R(x, 34, 8, 10, c); R(x, 34, 8, 2, red ? '#fc6841' : '#fff8d0'); R(x, 42, 8, 2, edge);
    R(x + 1, 44, 6, h, edge); R(x + 2, 44, 4, h + 1, c); R(x + 2, 43 + h, 4, 1, '#f9ac3d');
  }
}

// The split logs are bound to the rails. The birds have the pick of the posts before the crowd comes.
function cinePitRail(E, full) {
  const { R, T } = E;
  for (let x = 0; x < 590; x += 6) {
    if (x >= 258 && x <= 330) continue;
    const y = 88 + x * 7 % 5;
    R(x + 1, y, 1, 5 + x % 13, '#b9703b'); R(x + 3, 102 + x % 7, 1, 2 + x % 4, '#603523');
    R(x + 1, 120 - x % 5, 3, 4 + x % 5, 'rgba(39,15,24,.15)');
  }
  for (let x = 10; x < 590; x += 36) {
    if (x >= 258 && x <= 330) continue;
    R(x, 80, 6, 44, '#43231e'); R(x + 1, 80, 4, 42, '#793a23'); R(x + 1, 80, 1, 40, '#d68749');
    R(x - 1, 79, 8, 3, '#864125'); R(x - 1, 79, 8, 1, '#ffbe65');
    for (const y of [94, 110]) {
      R(x - 1, y, 8, 6, '#52241a');
      for (let i = 0; i < 4; i++) R(x - 1 + i * 2, y + i, 2, 2, '#de9956');
      R(x - 1, y + 4, 8, 1, '#f8bd68');
    }
  }
  for (const x of [264, 319]) {
    R(x, 72, 1, 50, '#df8b47'); R(x + 2, 75, 2, 4, '#4b251d');
    for (const y of [81, 106, 118]) { R(x, y, 6, 3, '#472325'); R(x + 1, y, 3, 2, '#d5833a'); }
  }
  if (!full) for (const [i, x] of [85, 445, 481].entries()) battleCrow(R, T, x, 78, i, false);
}

function cinePitTools(E) {
  const { R } = E;
  E.bare(() => {
    R(548, 148, 22, 2, 'rgba(74,37,24,.31)');
    R(53, 153, 26, 3, 'rgba(68,29,26,.25)'); R(477, 149, 61, 4, 'rgba(68,29,26,.28)');
    for (let j = 0; j < 12; j++) {
      R(65 + j * 4, 155 + j, 7, 1, 'rgba(71,35,36,.28)');
      R(492 + j * 3, 152 + j, 30 - 2 * j, 1, 'rgba(71,35,36,.21)');
    }
  });
  E.stands(155); drillPost((x, y, w, h, c) => R(x + 65, y + 155, w, h, c), 1); E.stands();
  // Fresh sand in the barrow and a little of it spilled over the lip.
  E.stands(152);
  R(477, 140, 60, 3, '#5f2a20'); R(477, 140, 60, 1, '#d78949'); R(533, 142, 4, 3, '#7d3c2a');
  for (let j = 0; j < 3; j++) {
    R(478 + j * 2, 129 + j * 4, 39 - j * 4, 4, '#5c2b21'); R(479 + j * 2, 129 + j * 4, 37 - j * 4, 3, '#ba6733');
    R(479 + j * 2, 129 + j * 4, 37 - j * 4, 1, '#f9b666');
    R(480 + j * 4, 127 - j * 2, 34 - j * 8, 2, j === 2 ? '#fff3ac' : '#ffd977');
  }
  for (const x of [485, 507]) { R(x, 129, 3, 13, '#64351e'); R(x, 130, 1, 10, '#e2a251'); }
  R(508, 142, 3, 10, '#5f3625'); R(508, 142, 1, 9, '#a15c2d');
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 4;
    for (let i = -6; i <= 6; i++) R(485 + Math.round(Math.cos(a) * i), 145 + Math.round(Math.sin(a) * i), 1, 1, '#612a1b');
  }
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20, x = 485 + Math.round(Math.cos(a) * 6), y = 145 + Math.round(Math.sin(a) * 6);
    R(x - 1, y - 1, 3, 3, '#431d19'); R(x, y, 1, 1, '#ed9d52');
  }
  R(483, 143, 5, 5, '#542618'); R(484, 144, 3, 2, '#ffbf6a'); E.stands();
  E.stands(149);
  R(552, 139, 13, 10, '#613022'); R(553, 140, 10, 8, '#a45b2f');
  for (const y of [139, 146]) { R(551, y, 15, 2, '#3c3440'); R(552, y, 10, 1, '#b8b0a0'); }
  R(553, 136, 2, 5, '#54433d'); R(562, 136, 2, 5, '#54433d'); R(554, 135, 9, 2, '#6e4930'); E.stands();
  E.bare(() => {
    for (let i = 0; i < 26; i++) R(464 + i * 13 % 22, 151 + i % 5, 3, 1, i % 3 ? '#ffe08c' : '#ba8543');
  });
}

// He works backwards and changes rows at either end. He lifts the rake before he turns.
function cinePitPass(u) {
  const phase = (u + 3) % 36, t = phase % 18, d = phase < 18 ? -1 : 1;
  const step = clamp((t - 1) / 16, 0, 1), lift = Math.max(0, 1 - t, t - 17);
  const x = Math.round(d < 0 ? 136 + step * 316 : 452 - step * 316);
  const y = Math.round(161 + d * (10 - 10 * lift));
  const pull = Math.sin(2 * Math.PI * step * 12);
  const tip = 23 + Math.round(3 * pull - 17 * lift);
  return { x, y, d, t, step, tip, lift, head: x + d * tip - Number(d < 0) };
}

// Five teeth. The streak behind each ends right at the wood, even on the return journey.
// The older cuts are darker where the morning light no longer reaches their edges.
function cinePitFurrows(E, pass) {
  const { R } = E, { d, t, step, head } = pass;
  E.bare(() => {
    for (const side of [-1, 1]) {
      const here = d === side, y = 161 + side * 10;
      if (here && step === 0) continue;
      const end = here && step < 1 ? head : (side < 0 ? 428 : 159);
      const strength = here ? 1 : 1 - clamp((t - 1) / 15, 0, 1);
      if (!strength) continue;
      const light = 'rgba(255,240,161,' + (0.66 * strength).toFixed(3) + ')';
      const dark = 'rgba(124,58,27,' + (0.52 * strength).toFixed(3) + ')';
      for (let i = -2; i <= 2; i++) {
        const a = (side < 0 ? 112 : end) - i * side, b = (side < 0 ? end : 475) - i * side;
        if (b <= a) continue;
        R(a, y + i * 3 + 1, b - a, 1, dark); R(a, y + i * 3 + 2, b - a, 1, light);
      }
    }
  });
}

function cinePitKeeper(E, pass) {
  const { R, T } = E, { x, y, d, t, step, lift, tip, head } = pass;
  const high = -2 - Math.round(lift * 11), moving = t > 1 && t < 17;
  const shaft = h => Math.round(4 + (h + 29) * (tip - 4) / (high + 29));
  const hand = [shaft(-22), -22], far = [shaft(-15), -15];
  E.bare(() => {
    R(head - 4 + Math.round(lift * 10), y + 1, 9, 2, 'rgba(73,33,26,.2)');
    for (let j = 0; j < 13; j++) R(x + j * 3, y + Math.floor(j / 2), 5, j > 4 ? 3 : 2, 'rgba(71,35,36,.18)');
    if (moving) for (let j = 0; j < 13; j++) {
      const p = (T * 1.6 + j / 13) % 1, a = head + Math.round(d * p * 7);
      R(a, y - 6 + (j * 5 % 14) - Math.round(4 * Math.sin(p * Math.PI)), 2, 1, j % 3 ? '#ffd679' : '#a9642c');
    }
  });
  E.P(x, y, d, { tunic: '#54768e', skin: '#c78d5f', hair: '#75615c', staff: 1, hand, far,
    face: lift > 0.45 ? undefined : 'down', moving, walk: -step * 32 * Math.PI,
    on: (P, A) => {
      // A folded cloth round his brow, and the patched hem of his tunic.
      P(-5, -35, 9, 2, '#ebc183'); A(-4, -35, 7, 1, '#fff2b2'); P(-6, -34, 2, 4, '#c88f56');
      P(-4, -13, 8, 2, '#28425a'); A(-3, -13, 3, 1, '#f6b553');
      for (let h = -29; h <= high; h++) {
        const a = shaft(h);
        P(a, h, 2, 1, '#8e4827'); A(a, h, 1, 1, '#ffca71');
      }
      for (const [a, h] of [hand, far]) { P(a, h, 3, 2, '#d08a56'); A(a, h, 2, 1, '#ffd796'); }
      for (let i = -2; i <= 2; i++) {
        const a = tip - i, h = high + i * 3;
        P(a, h, 3, 3, '#813517'); A(a, h, 2, 1, '#f2a844');
        P(a, h + 2, 1, 2, '#513023'); P(a + 2, h + 2, 1, 1, '#b66830');
      }
    } });
}

function cineEmptyPit(E, u) {
  const { R, T } = E, pass = cinePitPass(u);
  // Low light across the bank and the long shadows of the gate posts.
  E.bare(() => {
    for (let i = 0; i < 14; i++) {
      R(0, 124 + i, 590, 1, 'rgba(78,39,47,' + (0.26 - 0.016 * i).toFixed(3) + ')');
      for (const x of [262, 314]) R(x + i * 3, 124 + i, 15, 1, 'rgba(62,29,37,.18)');
    }
    for (let j = 0; j < 22; j++) {
      const x = 84 + j * 6, y = 124 + j * 3;
      R(x, y, 149, 3, 'rgba(255,222,135,.15)'); R(x - 22, y, 14, 3, 'rgba(255,232,145,.11)');
    }
    for (let i = 0; i < 160; i++) {
      const x = i * 139 % 590, y = 130 + Math.floor(58 * wildHash(i, 0, 4021));
      R(x, y, 2 + i % 4, 1, i % 3 ? 'rgba(96,49,22,.27)' : '#ffedaf');
    }
    for (const y of [137, 141, 184, 189]) R(0, y, 590, 1, 'rgba(139,76,35,.19)');
  });
  cinePitFurrows(E, pass);
  cinePitTools(E);
  sceneGlow(E.ctx(), 34, 38, 188, '255,165,65', 0.31 + Math.sin(T * 0.54) * 0.03);
  cinePitKeeper(E, pass);
}

// Each family keeps its seat when the picture is played again. Paint the seated crowd once, in the same
// cells the fight uses for those on their feet, so no seated head stays behind when its owner gets up.
let cinePitSeats = null;
function cineGamesSeats() {
  if (cinePitSeats) return cinePitSeats;
  const B = { theme: THEMES[0], crowd: [] }, hair = ['#34231f', '#19151a', '#9d582e', '#d8ae63', '#604332', '#c9c2b2'];
  for (let r = 3; r >= 0; r--) {
    const { y, spans } = cinePitBank(r);
    for (const [a, b] of spans) for (let x = a + 4; x <= b - 7; x += 6) {
      if (x > 247 && x < 342) continue;      // the box over the gate
      const n = i => wildHash(x, r, 811 + i), cloth = n(1) < 0.22 ? (x < 295 ? '#ff5440' : '#84ceff') : null;
      const p = { x: Math.round(x * 426 / 590), y: y + 3, row: 3 - r, skin0: TOWN_SKINS[Math.floor(4 * n(2))], hair0: hair[Math.floor(6 * n(3))],
        cloth, arms: !cloth && n(4) < 0.35, delay: n(5) * 0.35 + r * 0.06, ph: n(6), side: x < 295 ? 1 : -1 };
      crowdSeat(B, p, n(7), n(8));
      if (cloth && p.garb === 'tunic') p.col0 = p.side > 0 ? '#d74334' : '#3986c6';
      crowdTones(B, p);
      p.x = x; B.crowd.push(p);
    }
  }
  const seated = Object.assign(document.createElement('canvas'), { width: CROWD_CELL * 11, height: Math.ceil(B.crowd.length / CROWD_CELL) * 15 });
  const ctx = seated.getContext('2d');
  B.crowd.forEach((p, i) => {
    p.cx = (i % CROWD_CELL) * 11; p.cy = Math.floor(i / CROWD_CELL) * 15;
    ctx.setTransform(1, 0, 0, 1, p.cx - p.x + 3, p.cy - p.y + 15);
    drawSpectator(ctx, p, 0, '', 0);
  });
  cinePitSeats = { crowd: B.crowd, seated, wave: [crowdPose(B, 'wave0'), crowdPose(B, 'wave1')], cheer: [crowdPose(B, 'cheer0'), crowdPose(B, 'cheer1')] };
  return cinePitSeats;
}

// The nearer rows are up first. Those whose man caught the blow wave their colours longest.
function cineGamesBenches(E, bout) {
  const { R, T } = E, ctx = E.ctx(), seats = cineGamesSeats();
  for (const p of seats.crowd) {
    const t = bout.t - p.delay, home = p.side === -bout.d, a = Math.floor((bout.u + p.ph) * 5) & 1;
    const up = t > 0 && t < (home ? 1.35 : 0.75) - p.ph * 0.4;
    const stir = Math.sin(T * 2.1 + p.ph * 45 + p.x * 0.02) > (p.cloth ? 0.80 : 0.98);
    const sheet = up && (home || p.ph < 0.54) ? (p.cloth || p.arms ? seats.wave[a] : seats.cheer[a]) : stir ? seats.wave[a] : seats.seated;
    ctx.drawImage(sheet, p.cx, p.cy, 11, 15, p.x - 3, p.y - 15, 11, 15);
  }
  // Strings of fifteen pennants between the six poles, above the highest row.
  const poles = CINE_PIT_POLES;
  for (let i = 0; i < 5; i++) for (let q = 1; q < 16; q++) {
    const a = poles[i], span = poles[i + 1] - a, x = Math.round(a + span * q / 16), y = 20 + Math.round(5 * Math.sin(Math.PI * q / 16));
    const sway = Math.round(Math.sin(T * 3.2 - q * 0.7 + i) * (0.8 + (E.wx.gust || 0)));
    const c = ['#c23b2e', '#f1ead8', '#e3b04a', '#2f6db8'][(i * 3 + q) % 4];
    if (q === 1) R(a + 1, y, 5, 1, '#472921');
    if (q === 15) R(poles[i + 1] - 4, y, 5, 1, '#472921');
    R(x - 4, y, 9, 1, '#472921'); R(x - 2, y + 1, 5, 2, c); R(x - 1 + sway, y + 3, 3, 1, c); R(x + sway, y + 4, 1, 1, c);
  }
  // Flowers thrown up over the cheering section fall back to the benches.
  for (const p of seats.crowd) {
    if (p.side === bout.d || p.ph > 0.14) continue;
    const t = (bout.t - 0.16 - p.delay) / 0.96;
    if (t < 0 || t > 1) continue;
    const x = p.x + Math.round(14 * p.side * t), y = p.y - 9 - Math.round(4 * t * (1 - t) * (12 + p.ph * 54));
    R(x - 1, y, 4, 2, p.ph < 0.06 ? '#be243b' : '#fff0aa'); R(x, y - 1, 2, 4, p.ph < 0.06 ? '#ff725d' : '#ffc330'); R(x, y, 1, 1, '#fffce1');
  }
}

// The giver of the games leans out over his rail as the blades come down.
function cineGamesBox(E, bout) {
  const Q = [], ctx = E.ctx(), pal = Object.assign({ h: '#6a4a3a', H: '#a17651', b: '#6e4d39', w: '#7c9d39', W: '#e4da66',
    n: '#fff5de', T: '#fbf0ca', t: '#ddc8a1', u: '#c59f78', U: '#976b5c', p: '#823052' }, SHOW_SKIN);
  const rise = Math.round(3 * clamp(Math.min((bout.t + 0.35) * 5, (1.1 - bout.t) * 3), 0, 1));
  const guard = Object.assign({ r: '#b03023', R: '#ed5632', G: '#d7aa41', g: '#fff1ad', B: '#8d602a', C: '#a88b4e', c: '#f3d076', D: '#745334', b: '#57301f', y: '#ffdb68', t: '#912821', T: '#da4129' }, SHOW_SKIN);
  for (const x of [269, 313]) {
    showFig(Q, SHOW_FIG.guard, x, 49, guard, x > 295);
    const pole = x > 295 ? x + 9 : x - 2;
    Q.push(pole, 51, 1, 18, '#cc8945', pole, 48, 1, 4, '#fff7c0', pole - 1, 50, 3, 2, '#ded6c3');
  }
  showFig(Q, SHOW_FIG.toga, 288, 60 - rise, pal, false);
  showFig(Q, SHOW_FIG.front, 292, 52 - rise, pal, false);
  Q.push(287, 65 - rise, 3, 3, pal.s, 300, 65 - rise, 3, 3, pal.s);
  showLay(ctx, Q);
}

// The two visiting schools use the same kit and the same blows as a bout on this sand.
// The two men circle between exchanges. Each of them has his two strokes in the course of a turn.
const CINE_PAIR = [
  { id: 71, cls: 'murmillo', armor: 1, weapon: 2, look: { skin: '#b97649', hair: '#251417' } },
  { id: 83, cls: 'thraex', armor: 2, weapon: 2, look: { skin: '#e2a678', hair: '#75381c' } },
];
function cinePitBout(age) {
  const u = age % 16, t = Math.round((u % 4 - 2.2) * 1000) / 1000, side = Math.floor(u / 4) % 2, d = side ? -1 : 1;
  const swing = Math.floor(u / 8), stroke = SWINGS[CINE_PAIR[side].cls][swing], a = (u - 0.2) * Math.PI / 4;
  const step = poseEase((t + 0.95) / 0.95) * poseEase((1.28 - t) / 1.05);
  const centre = 295 + 25 * Math.sin(a), space = 62 + (TITLE_REACH[stroke] - 62) * step;
  const left = Math.round(centre + d * step * 4 - space / 2), right = left + Math.round(space);
  const turn = Math.round(4 * Math.cos(a) * (1 - step));
  return { u, t, d, swing, stroke, left, right, turn, centre, y: 173 };
}

function cinePitFight(E, bout) {
  const { R } = E, { u, t, d, swing, stroke, left, right, turn } = bout;
  const at = s => {
    const x = s > 0 ? left : right, y = bout.y + turn * s, attacking = d === s;
    const moving = t < -0.48 || t > 0.63, windup = attacking && t >= -0.82 && t < 0;
    const advancing = Math.abs(t) < 1.25 ? attacking && t < 0 : Math.cos((u - 0.2) * Math.PI / 4) * s > 0;
    const g = CINE_PAIR[s > 0 ? 0 : 1];
    const sp = { x, y, g, facing: s, team: s > 0 ? 0 : 1, clock: E.T + g.id, engaged: 1,
      col: s > 0 ? '#bd2f28' : '#2463ad', colD: s > 0 ? '#711e27' : '#142e65',
      shadow: { sil: true, len: 6, dir: sceneSun, a: 0.32 }, moving, back: !advancing,
      ph: (x - 295) * s * Math.PI / 6, amp: 3.1, swing, windup, windP: windup ? 1 + t / 0.82 : 0,
      atkAnim: attacking && t >= 0 ? clamp(1 - t / 0.72, 0, 1) : 0,
      guarding: !attacking && t > -0.46 && t < 0.73, guard: !attacking && t >= 0 ? Math.max(0, GUARD_JOLT - t) : 0 };
    E.at(y, () => drawSprite(E.ctx(), sp));
    // A scuff at the hind foot on the way in and a kick of dust when a shield takes the weight.
    const dust = moving ? (u * 2 + (s > 0 ? 0 : 0.5)) % 1 : (t + (attacking ? 0.26 : 0)) * 2.1;
    if (dust >= 0 && dust < 1) E.air(() => {
      for (let i = 0; i < 7; i++) {
        const f = dust * (1 + i % 3 * 0.12);
        if (f >= 1) continue;
        R(x - s * Math.round(5 + f * (6 + i * 2)), y - Math.round((3 + i % 4) * 4 * f * (1 - f)) + i % 3, f < 0.5 ? 3 : 1, 1, i % 2 ? '#fff0ad' : '#ca8a46');
      }
    });
  };
  at(turn > 0 ? -1 : 1); at(turn > 0 ? 1 : -1);
  if (t >= 0 && t < 0.32) E.air(() => {
    const x = (d > 0 ? right : left) - d * 14, y = bout.y - YARD_HIT[stroke], f = t / 0.32;
    if (f < 0.4) { R(x - 4, y, 9, 1, '#ffffe3'); R(x, y - 5, 1, 11, '#ffffe3'); R(x - 1, y - 1, 3, 3, '#fffcc7'); }
    for (let i = 0; i < 9; i++) {
      const a = 0.22 + i * 0.54, r = 3 + f * (9 + (i * 7 % 13));
      R(x - d * Math.round(r * Math.sin(a)), y + Math.round(10 * f * f + r * Math.cos(a)), f < 0.6 ? 2 : 1, 1, i % 3 ? '#fff5b8' : '#ffac31');
    }
  });
}

// The colours over the two ends of the fence. A gilt boss and a spray of laurel on each hanging.
function cinePitColours(E) {
  const { R, T } = E;
  for (const [x, c, dark, lit] of [[49, '#ad2530', '#721729', '#de4530'], [121, '#ad2530', '#721729', '#de4530'],
    [481, '#234e89', '#112d57', '#367acc'], [553, '#234e89', '#112d57', '#367acc']]) {
    R(x - 17, 87, 34, 3, '#3e1f20'); R(x - 16, 87, 32, 1, '#f6bd53');
    for (let i = -13; i <= 13; i++) {
      const height = 30 - Math.floor(Math.abs(i) * 0.52) + Math.round(Math.sin(T * 3 - i / 6 + x));
      R(x + i, 89, 1, height, Math.abs(i) === 12 ? '#ffd265' : Math.abs(i) === 13 || i === 6 ? dark : i === -8 || i === 7 ? lit : c);
      R(x + i, 87 + height, 1, 2, '#e6a43e');
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const a = i * 0.26, bx = x + s * Math.round(8 * Math.cos(a)), by = 100 + Math.round(9 * Math.sin(a));
      R(bx, by, 1, 3, '#b5712e'); R(bx + s, by - 1, 2, 2, '#ffdf72');
    }
    R(x - 4, 98, 9, 5, '#cd8228'); R(x - 2, 96, 5, 9, '#ffcc4c'); R(x - 3, 97, 7, 7, '#efad36'); R(x - 2, 97, 3, 2, '#fff1a1');
  }
  for (const x of [14, 337]) sceneBunting(E.ctx(), T, x, x + 239, 79, E.wx);
}

function cinePackedPit(E, bout) {
  const { R } = E;
  E.bare(() => {
    // A worn oval in the sand, crossed by the heel marks of earlier pairs.
    for (let i = -23; i <= 23; i++) {
      const w = Math.round(Math.sqrt(1 - i * i / 576) * 158);
      R(295 - w, 163 + i, w * 2, 1, 'rgba(255,232,145,.29)');
      for (const d of [-1, 1]) R(295 + d * w, 163 + i, 4, 1, 'rgba(140,72,33,.24)');
    }
    for (let i = 0; i < 220; i++) {
      const x = 8 + Math.floor(wildHash(i, 0, 941) * 570), y = 130 + Math.floor(56 * wildHash(i, 1, 941));
      R(x, y, 2 + i % 5, 1, i % 3 ? 'rgba(113,56,23,.26)' : '#ffedab');
      if (i % 8 === 0) R(x + 2, y + 1, 5, 1, '#f7d48e');
    }
  });
  // The water carrier, the two bearers and the empty litter by the gate.
  E.P(231, 133, 1, { tunic: '#818d95', staff: 1, hair: '#2a1c14', skin: TOWN_SKINS[2], item: 'jar' });
  E.P(382, 133, -1, { tunic: '#4a4038', staff: 1, hair: '#1c1410', skin: TOWN_SKINS[1], hand: [6, -20], on: (P, A) => {
    P(7, -35, 2, 35, '#6d442b'); A(7, -35, 1, 35, '#bd9159');
    P(7, -37, 6, 3, '#616270'); P(12, -36, 2, 5, '#616270'); A(8, -37, 5, 1, '#e5e5dc');
  } });
  E.P(401, 136, -1, { tunic: '#493438', staff: 1, hair: '#2a1c14', skin: TOWN_SKINS[3] });
  E.at(137, () => {
    R(409, 136, 54, 2, 'rgba(0,0,0,.23)'); R(408, 131, 55, 3, '#542c1a'); R(409, 131, 53, 1, '#b16f39');
    R(415, 127, 40, 5, '#ae906d'); R(416, 127, 39, 3, '#fff0ca');
    for (const x of [415, 452]) { R(x, 131, 3, 6, '#693826'); R(x, 127, 2, 5, '#b98765'); }
  });
  // The referee follows the pair and raises his rod when a blow lands.
  const lift = Math.round(8 * poseEase(1 - Math.abs(bout.t - 0.12) / 0.6));
  E.P(Math.round(164 + (bout.centre - 295) * 0.68), 161, 1, { staff: 1, tunic: '#f1ead8', stripe: '#7a3046', hair: '#978476', hand: [6, -19 - lift], moving: Math.abs(bout.t) > 0.65, walk: bout.centre * 0.44,
    held: { to: [10 + lift * 2, -2 - lift * 3], c: '#703919', tip: '#e1af52' } });
  cinePitFight(E, bout);
}

function cinePit(E, full) {
  const { R } = E, u = cineU(), bout = full ? cinePitBout(u) : null;
  const sunlit = E.sky.sun && E.night < 0.3 && !(E.wx.over > 0.6);
  const W = { c: '#935433', d: '#4b2920', l: '#de8946' };
  cinePitBenches(E);
  if (full) cineGamesBenches(E, bout);
  cinePitShelter(E, bout);
  // the fence, the length of the far side: split logs, each cut to a point, pegged to two rails
  for (let x = 0; x < 590; x += 6) { const hgt = 38 + ((x * 7) % 5) - (x % 18 === 0 ? 3 : 0), c = (x / 6) % 3 ? W.c : shade(W.c, 0.9); R(x, 124 - hgt, 6, hgt, c); R(x, 124 - hgt, 1, hgt, W.l); R(x + 5, 124 - hgt, 1, hgt, W.d); R(x + 1, 122 - hgt, 4, 2, c); R(x + 2, 120 - hgt, 2, 2, c); if ((x * 13) % 7 === 0) R(x + 2, 124 - hgt + 12 + (x % 11), 2, 3, W.d);
    if (sunlit) { R(x + 2, 120 - hgt, 2, 1, 'rgba(255,240,200,.55)'); R(x + (sceneSun > 0 ? 1 : 4), 122 - hgt, 1, 3, 'rgba(255,240,200,.3)'); } }
  R(0, 96, 590, 3, W.d); R(0, 96, 590, 1, W.l); R(0, 112, 590, 3, W.d); R(0, 112, 590, 1, W.l);
  // the way in: a tower of logs at either side of it and a beam across, as it stands to the street, with the bars drawn
  // up into the beam and the ox skull nailed over it
  for (const x0 of [262, 314]) { for (let x = x0; x < x0 + 14; x += 7) { const h = 52 + ((x * 3) % 4); R(x, 124 - h, 7, h, (x / 7) % 2 ? W.c : shade(W.c, 0.9)); R(x, 124 - h, 1, h, W.l); R(x + 6, 124 - h, 1, h, W.d); R(x + 1, 122 - h, 5, 2, W.c); R(x + 2, 120 - h, 3, 2, W.c); } R(x0 - 1, 90, 16, 2, W.d); R(x0 - 1, 106, 16, 2, W.d); R(x0 - 1, 118, 16, 2, W.d); }
  R(276, 88, 38, 36, '#120c0a'); R(280, 96, 30, 28, '#1c1410'); R(284, 104, 22, 20, '#2a1c14'); for (let x = 278; x < 314; x += 5) { R(x, 88, 1, 7, '#3a342e'); R(x, 95, 1, 1, '#8d9094'); }
  R(258, 80, 74, 8, W.d); R(258, 80, 74, 1, W.l); R(258, 87, 74, 1, '#3a2a1c');
  { const bone = '#e8e2d2', boneD = '#c4bca6', horn = '#d2c8aa', hole = '#1c1410';
    R(283, 81, 7, 2, horn); R(282, 80, 3, 2, horn); R(282, 80, 1, 1, '#8a7a5a'); R(284, 83, 5, 1, boneD); R(300, 81, 7, 2, horn); R(305, 80, 3, 2, horn); R(307, 80, 1, 1, '#8a7a5a'); R(301, 83, 5, 1, boneD);
    R(290, 80, 10, 1, '#f4efe2'); R(289, 81, 12, 5, bone); R(290, 86, 10, 3, bone); R(292, 89, 6, 4, bone); R(293, 93, 4, 2, bone); R(294, 82, 2, 9, '#f4efe2'); R(289, 85, 1, 1, boneD); R(300, 85, 1, 1, boneD); R(299, 86, 1, 3, boneD); R(297, 89, 1, 4, boneD);
    R(290, 83, 3, 2, hole); R(297, 83, 3, 2, hole); R(291, 85, 1, 1, hole); R(298, 85, 1, 1, hole); R(293, 93, 1, 1, hole); R(295, 93, 1, 1, hole); }
  cinePitRail(E, full);
  if (full) cinePitColours(E);
  // the sand: raked in long rows when nobody has been on it, and never quite clean
  R(0, 124, 590, 66, '#d6bc86'); R(0, 124, 590, 3, 'rgba(60,40,14,.28)'); R(0, 127, 590, 4, 'rgba(60,40,14,.10)');
  if (sunlit) { const len = 3 + Math.round(sceneLow * 14); for (let r = 0; r < len; r++) R(0, 124 + r, 590, 1, `rgba(40,24,8,${(0.13 * (1 - r / len)).toFixed(3)})`); }      // the fence's own shadow along the foot of it, deeper as the sun goes down
  for (let i = 0; i < 90; i++) R((i * 97) % 586, 130 + (i * 53) % 58, 3 + (i % 3) * 2, 1, i % 3 ? 'rgba(120,90,40,.16)' : 'rgba(255,246,214,.2)');
  for (const [sx, sy, sw] of [[190, 150, 22], [372, 166, 30], [318, 140, 14], [96, 172, 18]]) for (let dy = -2; dy <= 2; dy++) { const w = Math.round(sw * Math.sqrt(1 - (dy * dy) / 6)); R(sx - w, sy + dy, w * 2, 1, 'rgba(110,40,24,.2)'); }      // what the rake does not get out
  for (let y = 126; y < 150; y += 2) { const half = Math.round(18 + (y - 126) * 0.7); R(295 - half, y, half * 2, 2, 'rgba(255,244,214,.08)'); }      // trodden pale where they all come in
  // a brazier at either side of the way in (lit on a games week), and a rack of spare spears against the fence
  for (const x of [250, 340]) E.at(131, () => { R(x - 6, 130, 13, 2, 'rgba(0,0,0,.22)'); R(x - 4, 113, 1, 18, '#3a342e'); R(x + 4, 113, 1, 18, '#3a342e'); R(x, 115, 1, 16, '#2a2420'); R(x - 5, 121, 11, 1, '#3a342e'); R(x - 6, 108, 13, 5, '#4a423a'); R(x - 6, 108, 13, 1, '#6a6058'); for (let i = 0; i < 4; i++) R(x - 4 + i * 3, 107, 2, 1, full && i % 2 ? '#c8421c' : '#2a1410'); if (full) E.flame(x, 107, 7, '#f08a3a'); });
  E.stands(126);
  R(196, 104, 2, 22, '#4a3520'); R(224, 104, 2, 22, '#4a3520'); R(196, 108, 30, 2, W.d); R(196, 108, 30, 1, W.l); for (let i = 0; i < (full ? 2 : 4); i++) { const x = 201 + i * 6; R(x, 92, 1, 34, '#8a6a3a'); R(x, 89, 1, 3, '#c1c7cc'); R(x - 1, 91, 3, 1, '#8d9094'); }
  E.stands();
  if (full) cinePackedPit(E, bout); else cineEmptyPit(E, u);
}
PLACE_SCENES.cine_pit = { wild: true, draw(E) { cinePit(E, false); } };
PLACE_SCENES.cine_pit_full = { wild: true, draw(E) { cinePit(E, true); } };

// The five small pictures in the replay menu and at the head of a story. As on the road, the stripe
// tells you which is the lanista. His companions are the ones the story can still name.
const CINE_SKIES = {
  opening: ['#795779', '#efa16b', '#ffdb84', '#91462e', '#55282a', '#4e3826'],
  arena: ['#518db3', '#86c6dc', '#fff1b3', '#91562c', '#643223', '#936333'],
  summons: ['#57467d', '#d46768', '#ffbd69', '#8c4553', '#543147', '#54252e'],
  loss: ['#151534', '#28325b', '#576288', '#343250', '#231e35', '#201924'],
  fall: ['#273646', '#718293', '#dfccc2', '#665652', '#382e36', '#42333a'],
};
function cineMiniature(cv, key) {
  const scale = dotFit(cv, 96, 48), ctx = cv.getContext('2d'), sky = CINE_SKIES[key];
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const moon = key === 'loss', night = moon || key === 'fall', road = key === 'summons';
  for (let y = 0; y < 32; y += 2) R(0, y, 96, 2, mixHex(sky[y < 16 ? 0 : 1], sky[y < 16 ? 1 : 2], (y % 16) / 16));
  const sun = road ? 28 : 33;
  for (let y = -5; y <= 5; y++) {
    const w = Math.round(Math.sqrt(28 - y * y));
    R(sun - w, 10 + y, w * 2, 1, night ? '#f6efce' : '#fff7a9');
  }
  if (moon) {
    for (let i = 0; i < 23; i++) R(i * 37 % 96, (i * 13 + 3) % 21, 1, 1, i % 3 ? '#8996c7' : '#fff1bb');
  } else for (const [x, y] of [[4, 10], [28, 13], [67, 5], [80, 17]]) {
    R(x, y, 19, 1, sky[2]); R(x + 5, y - 2, 9, 2, sky[2]); R(x + 12, y + 2, 13, 1, sky[1]);
  }
  for (let i = 0; i < 48; i++) {
    const y = 23 + Math.round(2 * Math.sin(i / 3) + 4 * Math.sin(i / 7));
    R(i * 2, y, 2, 38 - y, sky[3]); R(i * 2, 29 + i % 3, 2, 9, sky[4]);
  }
  R(0, 36, 96, 12, sky[5]);
  for (let i = 0; i < 32; i++) R(i * 23 % 96, 37 + i * 7 % 11, 2 + i % 4, 1, i % 3 ? sky[4] : sky[3]);
  for (const x of [3, 7, 88, 93]) {
    const h = x % 2 ? 28 : 21;
    R(x, 38 - h, 1, h, '#251f24'); R(x - 1, 41 - h, 3, h - 8, '#28262a'); R(x - 2, 46 - h, 5, h - 14, night ? '#19192a' : '#313523');
  }
  // The rail, the road to Rome, the pyre, or the roof over the school gate.
  if (key === 'arena') {
    for (let i = 0; i < 24; i++) {
      const x = 4 * i;
      R(x, 22, 4, 16, '#5a2c20'); R(x, 21, 3, 15, '#a45631'); R(x + 1, 20, 1, 13, '#dc8641');
      if (i % 2) R(x, 14 + i % 4, 3, 4, i % 3 ? '#392020' : '#fce2ba');
    }
    R(0, 26, 96, 2, '#67321b'); R(0, 32, 96, 2, '#67321b');
    for (let i = 0; i < 11; i++) {
      const y = 5 + Math.round(4 * Math.sin(Math.PI * i / 10)), x = 1 + i * 9;
      R(x - 4, y, 10, 1, '#55322d'); R(x - 2, y + 1, 5, 3, i % 2 ? '#a82726' : '#255392'); R(x - 1, y + 4, 3, 1, '#ffcd62');
    }
    for (const [team, g] of CINE_PAIR.entries()) drawSprite(ctx, { x: team ? 68 : 28, y: 45, g, team, facing: team ? -1 : 1, clock: 3, engaged: 1, guarding: !!team, atkAnim: team ? 0 : 1 });
    return;
  }
  if (road) {
    for (let x = -2; x < 96; x += 12) {
      R(x, 18, 12, 3, '#553045'); R(x, 17, 12, 1, '#ffd184'); R(x, 21, 3, 13, '#593048'); R(x - 2, 21, 7, 2, '#593048');
    }
    R(0, 37, 96, 2, '#ae6453'); R(0, 39, 96, 6, '#d69763');
    for (let i = 0; i < 9; i++) R(11 * i, 41, 9, 1, '#f7c27f');
    R(32, 4, 2, 36, '#572320'); R(29, 4, 9, 2, '#f9c655'); R(33, 6, 14, 12, '#8a1732'); R(34, 7, 12, 1, '#eb4d35');
    R(34, 17, 13, 2, '#f8c14a'); R(37, 10, 7, 2, '#ffda57'); R(39, 9, 3, 6, '#ffe07a');
  } else if (moon) {
    for (let i = 0; i < 4; i++) {
      R(30 + i, 38 - i * 3, 29 - i * 2, 3, '#572324'); R(30 + i, 38 - i * 3, 28 - i * 2, 1, '#ef622c');
    }
    for (let i = 0; i < 11; i++) {
      const x = 34 + i * 2, h = 6 + i * 7 % 11 + (i === 5 ? 7 : 0);
      R(x, 32 - h, 3, h, '#ef4b20'); R(x, 36 - h, 2, h - 3, '#ff9a28'); R(x, 33 - (h >> 1), 2, h >> 1, '#fff189');
      R(x + 1, 27 - h, 1, 2, '#ffad43');
    }
    R(29, 41, 32, 1, '#9f4829'); R(33, 43, 25, 1, '#6f3126');
  } else {
    R(0, 24, 96, 14, sky[3]); R(26, 18, 43, 22, sky[4]); R(31, 20, 33, 20, '#241721');
    for (let i = 0; i < 4; i++) {
      R(20 + i * 3, 18 - i * 2, 55 - i * 6, 2, i % 2 ? sky[4] : sky[3]);
      R(19 + i * 3, 17 - i * 2, 57 - i * 6, 1, night ? '#978176' : '#ffad51');
    }
    if (night) {
      for (let i = 0; i < 6; i++) R(32 + i * 5, 21, 4, 18, '#664337');
      for (let i = 0; i < 15; i++) R(32 + i * 2, 25 + Math.round(5 * Math.sin(Math.PI * i / 14)), 2, 2, i % 2 ? '#c4b6a8' : '#817677');
      R(44, 29, 6, 6, '#cb8130'); R(46, 30, 2, 3, '#261925');
    } else {
      R(38, 22, 19, 18, '#e59b45'); R(39, 23, 17, 12, '#ffd578'); R(39, 30, 17, 6, '#b56428');
      for (let i = 0; i < 9; i++) R(38 - i * 2, 36 + i, 19 + i * 4, 1, '#d7994c');
    }
  }
  const E = { P: (x, y, d, o) => yardPerson(ctx, x, y, d, { aloft: true, ...o }) };
  const bodies = sceneBodies, cold = sceneCold;
  try {
    sceneBodies = null; sceneCold = false;
    cineYou(E, road ? 20 : 17, 46, 1, { cloak: road || night, face: moon ? 'down' : undefined, moving: road, walk: 1.2 });
    if (key === 'fall') {
      if (G.dynasty.fell && G.dynasty.fell.man) cineFugitive(E, 77, 45, 1.2, true, false, false);
      return;
    }
    const men = road ? cineMarchers() : moon ? [] : cineFounders();
    const count = road ? Math.min(2, men.length) : moon ? Math.min(2, cineLost().n) : 2;
    for (let i = 0; i < count; i++) {
      const g = men[i], coat = moon ? '#685164' : i ? '#487b97' : '#b3442e';
      const o = g ? marketMan(g, coat, '#edb45c') : { seed: 27 + i, tunic: coat };
      E.P(67 + i * 17, 44 + i * 2, road ? 1 : -1, { ...o, staff: 1, face: moon ? 'down' : undefined, moving: road, walk: 1.5 + i * 2.8, item: road ? 'sack' : null });
    }
  } finally { sceneBodies = bodies; sceneCold = cold; }
}

// ---------- showing it ----------
const CINE_FADE = 520, CINE_LINE = 160;      // the whole change in milliseconds, and the part for the outgoing caption

function cineFit() {
  if (!cine) return;
  if (cine.mini && cine.mini.clientWidth && cine.width !== cine.mini.clientWidth) {
    cineMiniature(cine.mini, cine.name); cine.width = cine.mini.clientWidth;
  }
  const cv = cine.cv, w = cv.getBoundingClientRect().width * (window.devicePixelRatio || 1);
  if (!(w > 8)) return;
  const k = Math.max(2, Math.min(6, Math.ceil(w / 590 - 0.04)));
  if (cv.width !== 590 * k) { cv.width = 590 * k; cv.height = 190 * k; }
}
function cinePaint(T) {
  const sc = cine.list[cine.i], cv = cine.cv, P = sc.pose, keep = P ? { fame: G.fame, won: G.won, shuts: G.shuts, day: G.day } : null;
  yardForce = sc.force;
  try {
    if (P) { G.fame = P.fame; G.won = false; G.shuts = []; if (P.games) G.day += daysToGames(); }      // (what the picture is to show, for as long as it takes to paint)
    if (sc.key === 'ludus') drawYard(cv, T); else drawPlace(cv, T, sc.key);
    if (typeof sceneShade === 'function') sceneShade(cv, cv.width / 590, true);      // (and the graphics card goes over it, as over the same place in the game: shade.js)
  } finally { if (keep) Object.assign(G, keep); }
}
function cineFrame(ts) {
  if (!cine) return;
  cine.raf = requestAnimationFrame(cineFrame);
  if (ts - cine.last < 30) return;
  cineFit();
  cine.last = ts;
  try {
    cinePaint(ts / 1000);
    const c = cine;
    if (!c.prev.hidden && !c.ending) {
      const f = (ts - c.t0 * 1000) / (CINE_FADE - CINE_LINE);
      c.prev.style.opacity = String(1 - poseEase(f));
      if (f >= 1) {
        c.prev.hidden = true; c.prev.width = c.prev.height = 1;
        c.busy = false;
      }
    }
  } catch (e) { console.error(e); cineEnd(true); }      // a picture that cannot be painted does not keep anybody from the game
}
// The count follows the caption. Two consecutive lines can belong to the same picture.
function cineWrite() {
  const { list, i, el, replay, end } = cine, sc = list[i], last = i === list.length - 1;
  const back = el.querySelector('[data-act=cineback]'), skip = el.querySelector('[data-act=cineskip]'), go = el.querySelector('[data-act=cinenext].primary');
  el.querySelector('#cineText').textContent = sc.text();
  el.querySelector('.cinestage').setAttribute('aria-label', sc.alt);
  el.querySelector('.cinetitle').classList.toggle('on', !!sc.title);
  el.querySelector('.cinepips').innerHTML = list.map((_, n) => `<i class="${n === i ? 'on' : n < i ? 'done' : ''}"></i>`).join('');
  el.querySelector('#cineCount').textContent = $t('intro.player.count', { at: i + 1, total: list.length });
  el.querySelector('.cineverb').textContent = last ? (replay ? $t('intro.cineWrite.back_to_the_game') : end) : $t('intro.cineWrite.continue');
  // Left and Right work from any button. Don't strand focus on a hidden Skip or a disabled Back.
  if ((last && document.activeElement === skip) || (!i && document.activeElement === back)) go.focus({ preventScroll: true });
  skip.hidden = last;
  back.disabled = i === 0;
}
// Let the caption go first. Between different places the last painted frame lies over the next
// picture as it begins to move. Two lines on the same view keep a single, uninterrupted clock.
function cineGo(i) {
  const c = cine;
  if (!c || c.busy || i < 0 || i === c.i) return;
  const L = c.list;
  if (i >= L.length) return cineEnd();
  const same = L[i].key === L[c.i].key && (L[i].same || L[c.i].same);
  const swap = () => {
    if (cine !== c || c.ending) return;
    const now = performance.now() / 1000;
    if (!same && !c.still) {
      const prev = c.prev;
      prev.width = c.cv.width; prev.height = c.cv.height;
      prev.getContext('2d').drawImage(c.cv, 0, 0);
      prev.style.opacity = '1'; prev.hidden = false;
    }
    c.i = i;
    if (!same) c.t0 = now;
    cineWrite();
    if (!same) {
      try { cinePaint(now); } catch (e) { console.error(e); cineEnd(true); return; }
    }
    c.el.classList.remove('dark', 'turn');
    if (same || c.still) c.busy = false;
  };
  c.busy = true;
  if (c.still) return swap();
  c.el.classList.add('turn');
  setTimeout(swap, CINE_LINE);
}
function cinePlay(name, done, replay) {
  const C = CINES[name];
  if (!C || cine || typeof document === 'undefined' || typeof PLACE_SCENES === 'undefined' || typeof drawPlace !== 'function') { if (done) done(); return; }
  const el = document.createElement('div'), still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.id = 'cine'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', C.name);
  el.className = 'dark'; el.style.setProperty('--cine-line', CINE_LINE + 'ms');
  el.innerHTML = `<div class="cinebook">
    <header class="cinehead">
      <span class="cinekind"><canvas class="cinepic" width="96" height="48" aria-hidden="true"></canvas>${replay ? $t('intro.player.replay') : $t('intro.player.story')}</span>
      <h2>${C.name}</h2>
      <button data-act="cineskip" aria-keyshortcuts="Escape">${replay ? $t('intro.player.end_replay') : $t('intro.player.skip')}<span class="k" aria-hidden="true">Esc</span></button>
    </header>
    <div class="cinestage" data-act="cinenext" data-a11y="1" role="img">
      <canvas id="cineCanvas" width="1180" height="380" aria-hidden="true"></canvas>
      <canvas id="cinePrev" width="1" height="1" aria-hidden="true" hidden></canvas>
      <div class="cinetitle" aria-hidden="true">${$t('intro.cinePlay.ludus_magnus')}</div>
      <div class="cineshade"></div>
    </div>
    <div class="cinelines"><p id="cineText" aria-live="polite" aria-atomic="true"></p></div>
    <div class="cinebar">
      <button data-act="cineback" aria-keyshortcuts="ArrowLeft"><span class="k" aria-hidden="true">←</span>${$t('intro.cinePlay.back')}</button>
      <div class="cineprogress"><span class="cinepips" aria-hidden="true"></span><span id="cineCount"></span></div>
      <button class="primary" data-act="cinenext" aria-keyshortcuts="Enter Space ArrowRight" aria-describedby="cineCount"><span class="cineverb"></span><span class="k" aria-hidden="true">Enter</span></button>
    </div>
  </div>`;
  document.body.appendChild(el);
  cine = { name, mini: el.querySelector('.cinepic'), prev: el.querySelector('#cinePrev'), list: typeof C.list === 'function' ? C.list() : C.list, end: C.end, el, cv: el.querySelector('#cineCanvas'), i: 0, t0: performance.now() / 1000, done: done || null, replay: !!replay, last: 0, busy: false, still, raf: 0, was: yardForce };
  // All the lines share a cell. Reserve the height of the longest even when the screen turns.
  const lines = el.querySelector('.cinelines');
  for (const sc of cine.list) {
    const measure = document.createElement('span');
    measure.setAttribute('aria-hidden', 'true'); measure.textContent = sc.text(); lines.appendChild(measure);
  }
  cine.prev.hidden = true;
  cineWrite(); cineFit();
  cine.raf = requestAnimationFrame(cineFrame);
  requestAnimationFrame(() => requestAnimationFrame(() => { if (cine && cine.el === el && !cine.busy) el.classList.remove('dark'); }));
  el.querySelector('[data-act=cinenext].primary').focus({ preventScroll: true });
}
// Over, or skipped: the dark comes down, the game is put back as it was under it, and the dark lifts.
function cineEnd(now) {
  if (!cine || cine.ending) return;
  const c = cine, el = c.el; c.ending = true; c.busy = true;
  const finish = () => {
    cancelAnimationFrame(c.raf); cine = null; yardForce = c.was || null;
    el.inert = true; el.classList.add('gone');
    setTimeout(() => {
      el.remove();
      // A replay has closed its picker. Wait until the page underneath is no longer inert.
      if (c.replay) requestAnimationFrame(() => {
        if (cine || document.activeElement !== document.body) return;
        const menu = [...document.querySelectorAll('[data-act=menu]')].find(b => b.offsetWidth);
        if (menu) menu.focus({ preventScroll: true });
      });
    }, now || c.still ? 0 : 700);
    if (typeof startYard === 'function') startYard();
    if (c.done) c.done();
  };
  if (now || c.still) { finish(); return; }
  el.classList.add('dark', 'out');
  setTimeout(finish, CINE_FADE);
}

// While it is up the keys are its own: Enter, Space and Right go on, Left goes back, Escape skips, Tab goes round its
// buttons, and nothing reaches the game under it.
if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
  if (!cine) return;
  if (e.ctrlKey || e.altKey || e.metaKey) { e.stopImmediatePropagation(); return; }
  const at = document.activeElement, onBtn = !!at && at.tagName === 'BUTTON' && cine.el.contains(at);
  if (e.key === 'Tab') {
    const btns = [...cine.el.querySelectorAll('button:not(:disabled):not([hidden])')], i = btns.indexOf(at);
    e.preventDefault(); e.stopImmediatePropagation();
    const next = e.shiftKey ? (i <= 0 ? btns.length - 1 : i - 1) : (i + 1) % btns.length;
    if (btns.length) btns[next].focus();
    return;
  }
  e.stopImmediatePropagation();      // (this file is read before main.js, so this is heard first: not even the menu's Escape, which listens where this does, hears it)
  if (e.repeat || cine.ending) { e.preventDefault(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && onBtn) return;      // the button he is on takes it
  if (e.key === 'Escape') { e.preventDefault(); cineEnd(); }
  else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); cineGo(cine.i + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); cineGo(cine.i - 1); }
}, true);
